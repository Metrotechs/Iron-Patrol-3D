'use strict';
const {test,assert,game}=require('./browser.cjs');

async function campaign(t){
  const p=await game(t);
  await p.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    state.seed=42;
    startGame();
    Math.random=randomFor(73);
  });
  return p;
}

test('Strategy allows setup before the perimeter waves and preserves boss and upgrade breaks',async t=>{
  const p=await campaign(t);
  const result=await p.evaluate(()=>{
    const setup=waveDelayT>30;
    updateWaves(1);
    const quiet=enemies.length===0;
    waveDelayT=0;
    const roles=[],positions=[];
    for(const wave of [1,2,3,4,5,10,15,20]){
      startWave(wave);
      updateWaves(.51);
      const e=enemies[0];
      roles.push(e.boss?.id || e.role);
      positions.push(Math.max(Math.abs(e.x),Math.abs(e.z)));
      damageEnemy(e,1e6);
    }
    startWave(3);
    state.spawnQueue=0;
    updateWaves(.01);
    const intermission=state.waveClearTimer;
    updateWaves(intermission+.01);
    const offer=state.mode;
    choosePerk('handling');
    return [setup,quiet,roles,positions.every(x=>x===ARENA-4),intermission,offer,state.wave,strategy.active];
  });
  assert.deepEqual(result,[true,true,['standard','standard','heavy','rival',
    'foundry','switchback','warden','tempest'],true,7,'perk',4,true]);
});

test('Base structures intercept hostile shots, protect friendly property and restore routes on destruction',async t=>{
  const p=await campaign(t);
  const checks=await p.evaluate(()=>{
    const wall=strategy.place('wall',0,22);
    strategy.work(wall,2);
    const hq=strategy.hq,version=patrolRoutes.version();
    const e=spawnEnemy(1,'standard',{x:0,z:30});
    e.speed=0;
    e.cd=0;
    e.aimH=Math.PI;
    const target=strategyTarget(e)===wall;
    for(let i=0;i<30;i++){
      updateEnemies(1/30);updateBullets(1/30);
    }
    const intercepted=wall.hp===wall.maxHp-e.dmg && hq.hp===hq.maxHp;
    fireBullet(0,26,Math.PI,24,80,true);
    updateBullets(.4);
    const friendly=wall.hp===wall.maxHp-e.dmg;
    fireBullet(0,26,Math.PI,24,wall.maxHp,false);
    updateBullets(.4);
    const removed=!wall.alive && !obstacles.includes(wall) && patrolRoutes.version()!==version;
    const retarget=strategyTarget(e)===hq;
    squad.units[2].pos.set(0,0,23);
    const intercept=strategyTarget(e)===squad.units[2];
    return [target,intercepted,friendly,removed,retarget,intercept];
  });
  assert.deepEqual(checks,[true,true,true,true,true,true]);
});

test('Powered sentry projectiles leave their own site and award a single shared kill',async t=>{
  const p=await campaign(t);
  const result=await p.evaluate(()=>{
    const b=strategy.place('sentry',0,24);
    strategy.work(b,6);
    const e=spawnEnemy(1,'standard',{x:0,z:34});
    e.speed=0;e.cd=999;
    strategy.update(1/30);
    const owned=bullets.length===1 && bullets[0].owner===b;
    updateBullets(.4);
    const hit=e.hp<e.maxHp && b.hp===b.maxHp;
    for(let i=0;i<90;i++){
      state.time+=1/30;strategy.update(1/30);updateBullets(1/30);
    }
    return [owned,hit,e.dead,state.score,state.kills,enemies.length];
  });
  assert.deepEqual(result,[true,true,true,100,1,0]);
});

test('All four boss warnings can resolve against HQ across control changes and HQ loss ends play',async t=>{
  const p=await campaign(t);
  const result=await p.evaluate(()=>{
    const hq=strategy.hq,rows=[],dt=1/30;
    for(const wave of [5,10,15,20]){
      const e=spawnEnemy(wave,'elite',{x:0,z:30});
      e.cd=0;e.speed=0;
      const initial=hq.hp;
      for(let i=0;i<15;i++)updateEnemies(dt);
      const locked=e.phase==='charge' && e.lockX===hq.x && e.lockZ===hq.z;
      takeControl(squad.units[1]);
      for(let i=0;i<105;i++){updateEnemies(dt);updateBullets(dt);}
      rows.push([locked,hq.hp<initial]);
      toggleCommand();damageEnemy(e,1e6);clearBullets();
    }
    fireBullet(0,22,Math.PI,24,hq.hp+1,false);
    updateBullets(.5);
    const ending=state.mode;
    gameOver();
    const cause=document.getElementById('lossCause').textContent;
    startGame();
    return [rows,ending,cause,strategy.hq!==hq,strategy.hq.hp===strategy.hq.maxHp,enemies.length,bullets.length];
  });
  assert.deepEqual(result,[Array(4).fill([true,true]),'dying','Headquarters destroyed',true,true,0,0]);
});

test('Scaffolds do not expose or draw hidden contacts until the base can see them',async t=>{
  const p=await campaign(t);
  const result=await p.evaluate(()=>{
    const b=strategy.place('sentry',0,30);
    const e=spawnEnemy(1,'standard',{x:0,z:48});
    const covered=()=>[recon.nearby(e.x,e.z,true),strategyTarget(e)===b];
    const fresh=covered();
    strategy.work(b,1);
    const partial=covered();
    strategy.work(b,5);
    return [fresh,partial,covered()];
  });
  assert.deepEqual(result,[[false,false],[false,false],[true,true]]);
});

test('Strategy pathfinding brings all enemy types to a clear approach on each map',async t=>{
  const p=await campaign(t);
  const stalled=await p.evaluate(()=>{
    const stalled=[];
    for(const map of ['depot','yard','random']){
      document.querySelector('input[value='+map+']').checked=true;
      state.seed=42;
      startGame();
      Math.random=randomFor(73);
      const roles=['standard','rival','heavy','elite'];
      for(const role of roles){
        const e=spawnEnemy(5,role);
        e.cd=999;
      }
      for(let tick=0;tick<30*45 && enemies.length;tick++){
        state.time+=1/30;
        updateEnemies(1/30);
        for(const e of enemies.slice())if(e.visibleTime>=.35)damageEnemy(e,1e6);
      }
      for(const e of enemies)stalled.push([map,e.role,e.x,e.z]);
    }
    return stalled;
  });
  assert.deepEqual(stalled,[]);
});
