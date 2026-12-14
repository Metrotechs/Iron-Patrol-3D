'use strict';
const {test, assert, game} = require('./browser.cjs');

test('arena selection, depot lanes and restart after a perk', async t => {
  const p=await game(t);
  await p.getByText('Random field',{exact:true}).click();
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.arena,obstacles.filter(o=>o.kind==='building').length]),['menu','random',12]);
  await p.click('#btnStart');
  assert.deepEqual(await p.evaluate(()=>[state.arena,obstacles.filter(o=>o.kind==='building').length]),['random',12]);
  await p.evaluate(()=>{
    state.perk='recovery';state.reserve=true;state.split=5000;
    player.graceT=0;damagePlayer(999);
  });
  await p.click('#backMenu');
  await p.getByText('Depot 07',{exact:true}).click();
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.arena,obstacles.filter(o=>o.kind==='building').length]),['menu','depot',2]);
  await p.click('#btnStart');
  assert.deepEqual(await p.evaluate(()=>{
    const lanes=[];
    for(let i=-50;i<=50;i++) lanes.push(openPoint(0,i,2));
    for(let x=-16;x<=16;x++) for(const z of [-16,16]) lanes.push(openPoint(x,z,2));
    for(let z=-11;z<=11;z++) for(const x of [-21,21]) lanes.push(openPoint(x,z,2));
    return [state.arena,obstacles.filter(o=>o.kind==='building').length,
      lanes.every(Boolean),state.perk,state.reserve,state.split];
  }),['depot',2,true,null,false,0]);
});

test('full wave progression, actual upgrade ladder, group interaction and checkpoints', async t=>{
  const p=await game(t);
  await p.click('#btnStart');
  const early=await p.evaluate(()=>{
    const original=Math.random;
    Math.random=randomFor(53);
    waveDelayT=0;
    startWave(1);
    window.clearRoster=()=>{
      // Later groups wait for space on the field before entering.
      for(let tick=0;state.spawnQueue && tick<100;tick++){
        if(enemies.length) damageEnemy(enemies[0],99999);
        updateWaves(2);
      }
      if(state.spawnQueue) throw new Error('Stalled roster on wave '+state.wave);
      for(const e of enemies.slice()) damageEnemy(e,99999);
      updateParticles(2);
      updateWaves(.01);
      updateWaves(5);
    };
    updateWaves(.51);
    const result=[enemies.length,state.spawnQueue,entryCue.textContent];
    updateWaves(1.5);
    result.push(enemies.length);
    updateWaves(.5);
    result.push(enemies.length,Math.round(Math.hypot(enemies[1].x,enemies[1].z)));
    clearRoster();
    updateWaves(.51);
    const pair=obstacles.slice(-2);
    result.push(state.wave,loadoutLabel(),entryCue.textContent,enemies.length,state.spawnQueue);
    damageBarrel(pair[0]);
    result.push(pair.every(o=>o.barrel&&!o.alive),enemies.length);
    clearRoster();
    updateWaves(.51);
    result.push(enemies[0].role,entryCue.textContent);
    for(let i=0;i<8 && state.spawnQueue;i++) updateWaves(2);
    result.push(enemies.filter(e=>e.heavy).length);
    clearRoster();
    Math.random=original;
    return result;
  });
  assert.deepEqual(early,[1,3,'CONTACT',1,2,31,2,'TWIN CANNON','CHAIN REACTION',2,3,true,0,'heavy','HEAVY',1]);
  await p.locator('#perks').waitFor();
  const pausedTime=await p.evaluate(()=>state.time);
  await p.keyboard.press('p');
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.time,state.paused]),['perk',pausedTime,false]);
  await p.click('[data-perk="handling"]');
  const late=await p.evaluate(()=>{
    const original=Math.random;
    Math.random=randomFor(91);
    const result=[state.wave,state.perk,state.loadout.length];
    updateWaves(.51);
    const rival=enemies[0], side=rival.strafe;
    for(let i=0;i<24;i++) updateEnemies(1/30);
    result.push(rival.role,rival.strafe===-side);
    clearRoster();
    updateWaves(.51);
    const boss=enemies[0];
    result.push(state.wave,boss.role);
    clearRoster();
    const split=state.split;
    result.push(state.wave,split>0,split===state.score,state.loadout.length);
    for(let wave=6;wave<10;wave++){
      clearRoster();
      if(wave%3===0){
        if(state.mode!=='perk')throw Error('Missing choice on wave '+wave);
        choosePerk('skip');
      }
    }
    updateWaves(.51);
    result.push(state.wave,enemies[0].role);
    clearRoster();
    result.push(state.wave,state.split>split,state.apTier,state.perk);
    Math.random=original;
    return result;
  });
  assert.deepEqual(late,[4,'handling',3,'rival',true,5,'elite',6,true,true,5,10,'elite',11,true,1,'handling']);
});

test('perk controls, reserve use, handling speed, clean streak, skip and reset', async t=>{
  const p=await game(t);
  const offer=()=>p.evaluate(()=>{
    startGame();waveDelayT=0;state.wave=3;offerPerk();
  });
  await offer();
  await p.keyboard.press('1');
  assert.deepEqual(await p.evaluate(()=>{
    dropPickup(0,0);updatePickups(.01);useReserve();
    const banked=state.reserve;
    player.hp=55;
    return [state.perk,banked,state.score];
  }),['recovery',true,25]);
  await p.keyboard.press('r');
  await p.keyboard.press('r');
  assert.deepEqual(await p.evaluate(()=>[state.reserve,player.hp,state.score]),[false,85,25]);
  await offer();
  await p.keyboard.press('2');
  const rates=await p.evaluate(()=>{
    keys.KeyA=true;
    const rate=speed=>{
      player.vel.set(speed,0,0);player.h=0;updatePlayer(.01);return +player.h.toFixed(4);
    };
    return [rate(0),rate(8)];
  });
  assert.deepEqual(rates,[.0336,.024]);
  await offer();
  await p.keyboard.press('3');
  assert.deepEqual(await p.evaluate(()=>{
    clearWave();
    const first=state.score;
    startWave(5);clearWave();
    const second=state.score-first;
    startWave(6);player.graceT=0;damagePlayer(5);clearWave();
    return [first,second,state.streak,state.score-first-second];
  }),[500,700,0,450]);
  await offer();
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>[state.perk,state.wave,state.mode,state.streak,state.split]),[null,4,'play',0,0]);
});

test('Foundry King accent, wind-up, recovery, health meter and score',async t=>{
  const p=await game(t);
  await p.click('#btnStart');
  const result=await p.evaluate(()=>{
    waveDelayT=0;
    let accents=0;
    const crash=mCrash;
    mCrash=(...args)=>{ accents++;crash(...args); };
    startWave(5);updateWaves(.51);
    mCrash=crash;
    const boss=enemies[0];
    const phases=[accents];
    function step(n){
      for(let i=0;i<n;i++) updateEnemies(1/30);
      updateHUD();
      phases.push(boss.phase,bullets.length,elitePanel.hidden);
    }
    step(18);step(30);step(9);step(60);step(15);
    damageEnemy(boss,boss.hp/2);updateHUD();
    phases.push(eliteHealth.style.width);
    damageEnemy(boss,boss.hp);updateHUD();
    phases.push(elitePanel.hidden,state.score);
    return phases;
  });
  assert.deepEqual(result,[1,'charge',0,false,'charge',0,false,'recover',1,false,
    'recover',1,false,'pursuit',1,false,'50%',true,1000]);
});

test('last opponent finds a way around either depot warehouse',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    const original=Math.random;
    Math.random=randomFor(42);state.seed=42;
    startGame();
    let longest=0, trials=0;
    const failures=[];
    for(const [x,z] of [[30,0],[-30,0],[50,0],[-50,3],[45,8],[26,-6],[-25,4],[24,0]]){
      for(const [px,pz] of [[0,0],[0,3],[0,-3],[3,0]]){
        for(const role of ['standard','heavy','rival','elite']){
          player.pos.set(px,0,pz);
          const e=spawnEnemy(3,role,{x,z});
          let i=0;
          for(;i<30*45;i++){
            updateEnemies(1/30);updateParticles(1/30);
            if(Math.hypot(px-e.x,pz-e.z)<20 && !losBlocked(e.x,e.z,px,pz)) break;
          }
          if(i===1350) failures.push({role,x,z,px,pz});
          longest=Math.max(longest,i/30);
          trials++;
          scene.remove(e.mesh);disposeObj(e.mesh);enemies.length=0;clearBullets();
        }
      }
    }
    Math.random=original;
    return {failures,trials,longest};
  });
  t.diagnostic(result.trials+' approaches, slowest '+result.longest.toFixed(2)+'s');
  assert.deepEqual(result.failures,[]);
});

for(const width of [1280,960]){
  test('opening time with stationary and moving players at '+width+'x720',async t=>{
    const p=await game(t,width);
    const results=await p.evaluate(()=>{
      const original=Math.random;
      const samples=[];
      for(const arena of ['depot','yard','random']){
        document.querySelector('input[value="'+arena+'"]').checked=true;
        for(const moving of [false,true]){
          let early=0,latest=0,unsafe=0;
          for(let seed=1;seed<=50;seed++){
            state.seed=seed;
            Math.random=randomFor(seed);startGame();
            keys.KeyW=moving;
            keys.KeyA=moving && seed%2===0;
            keys.KeyD=moving && seed%3===0;
            const dt=1/30;
            let first=null;
            for(let i=-48;i<180;i++){
              if(i===0){waveDelayT=0;startWave(1);}
              updatePlayer(dt);updateEnemies(dt);updateBullets(dt);updateWaves(dt);updateParticles(dt);
              camTarget.lerp(player.pos,1-Math.pow(.001,dt));
              camera.position.copy(CAM_OFF).add(camTarget);camera.lookAt(camTarget);camera.updateMatrixWorld();
              if(first===null && enemies.some(e=>{
                const v=e.mesh.position.clone().project(camera);
                return Math.abs(v.x)<.95 && Math.abs(v.y)<.95 && !losBlocked(e.x,e.z,player.pos.x,player.pos.z);
              })) first=i*dt;
              if(player.hp<100 && (first===null || first+.35>i*dt)){unsafe++;break;}
            }
            if(first!==null && first<=4) early++;
            latest=Math.max(latest,first || 0);
          }
          samples.push({arena,moving,early,latest,unsafe});
        }
      }
      Math.random=original;return samples;
    });
    for(const s of results){
      t.diagnostic(JSON.stringify(s));
      assert.ok(s.early>=45);
      assert.equal(s.unsafe,0);
    }
  });
}
