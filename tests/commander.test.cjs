'use strict';
const {test,assert,game}=require('./browser.cjs');

async function commander(t){
  const p=await game(t);
  await p.evaluate(()=>{
    document.querySelector('input[value=commander]').checked=true;
    state.seed=42;
    startGame();
    waveDelayT=999;
  });
  return p;
}

test('squad orders finish on separate open ground across maps and simulation rates',async t=>{
  const p=await commander(t);
  const result=await p.evaluate(()=>{
    const cases=[];
    for(const [map,fps] of [['depot',30],['yard',60],['random',120]]){
      document.querySelector('input[value="'+map+'"]').checked=true;
      startGame();
      orderSquad(0,-12);
      const goals=squad.units.map(u=>u.order);
      for(let i=0;i<fps*9;i++)updateSquad(1/fps);
      const units=squad.units;
      cases.push([map,units.every((u,i)=>!u.order && openPoint(u.pos.x,u.pos.z,TANK_R) &&
        Math.hypot(u.pos.x-goals[i].x,u.pos.z-goals[i].z)<.6),
        units.every(u=>units.every(v=>u===v || u.pos.distanceTo(v.pos)>=TANK_R*2-.01))]);
    }
    return cases;
  });
  for(const [map,finished,separate] of result)assert.ok(finished && separate,map);
});

test('a moving unit passes a parked teammate and opposing orders can cross',async t=>{
  const p=await commander(t);
  const passes=await p.evaluate(()=>{
    const [a,b,c]=squad.units;
    return [false,true].map(cross=>{
      a.pos.set(0,0,-9);b.pos.set(0,0,0);c.pos.set(5,0,-7);
      a.h=0;b.h=Math.PI;
      selectSquad([a]);orderSquad(0,9);
      selectSquad([b]);orderSquad(0,-11);
      if(!cross)haltSquad();
      for(let i=0;i<480;i++)updateSquad(1/60);
      return [!a.order && a.pos.z>8,!b.order && (cross?b.pos.z< -10:b.pos.length()<.1)];
    });
  });
  assert.deepEqual(passes,[[true,true],[true,true]]);
});

test('taking control cancels only that order and preserves health and progress',async t=>{
  const p=await commander(t);
  const result=await p.evaluate(()=>{
    const [a,b,c]=squad.units;
    b.hp=63;state.score=321;
    orderSquad(0,-12);
    const before=[a.order,b.order,c.order];
    takeControl(b);
    const orders=[a.order===before[0],!b.order,c.order===before[2]];
    for(let i=0;i<90;i++)updateSquad(1/30);
    const moving=[a.pos.z< -10,b.pos.z===-2.5,c.pos.z< -10];
    toggleCommand();takeControl(c);toggleCommand();takeControl(b);
    return [orders,moving,player===b,player.hp,state.score,armorOwner.textContent];
  });
  assert.deepEqual(result,[[true,true,true],[true,true,true],true,63,321,'· UNIT 2']);
});

test('committed boss zones, projectiles and blasts hit the correct teammates after a switch',async t=>{
  const p=await commander(t);
  const result=await p.evaluate(()=>{
    const [a,b,c]=squad.units;
    for(const u of squad.units)u.graceT=0;
    a.pos.set(0,0,0);b.pos.set(-3,0,0);c.pos.set(4,0,-6);
    const e=spawnEnemy(15,'elite',{x:-3,z:10});
    e.target=patrolTarget(e);e.cd=0;
    eliteCycle(e,.01,true);
    takeControl(c);
    const lock=[e.target.id,e.lockX,e.lockZ,patrolTarget(e).id];
    eliteCycle(e,e.boss.windup+.01,true);
    const frost=[a.hp===100-e.dmg,b.hp===100-e.dmg,c.hp===100];
    // C faces +Z. This shell enters the rear armor after the driver switch.
    fireBullet(4,-8,0,24,12,false,{role:'standard'});
    for(let i=0;i<6;i++)updateBullets(1/60);
    const hit=c.hp;
    for(const u of squad.units)u.graceT=0;
    explode(-1.5,0,4,10);
    return [lock,frost,hit,a.hp<100-e.dmg,b.hp===a.hp,c.hp===hit,state.clean];
  });
  assert.deepEqual(result,[[2,-3,0,2],[true,true,true],100-12*1.35,true,true,true,false]);
});

test('off-focus losses, driver loss, final defeat and personal bests remain consistent',async t=>{
  const p=await commander(t);
  const result=await p.evaluate(()=>{
    const [a,b,c]=squad.units;
    for(const u of squad.units)u.graceT=0;
    state.score=4321;state.wave=7;state.kills=19;
    damagePlayer(200,null,c);updateHUD();
    const hint=orderHint.textContent;
    takeControl(b);damagePlayer(200,null,b);updateHUD();
    const after=[state.mode,squad.command,player===a,squad.selected.size,unitCards[1].button.disabled,
      !commandBests.depot,commandSwitch.textContent.includes('Drive 1')];
    damagePlayer(200,null,a);
    const phase=state.mode;
    gameOver();
    return [hint,after,phase,state.mode,readBest('depot',true),!!readBest('depot')];
  });
  assert.match(result[0],/^2 selected/);
  assert.deepEqual(result[1],['play',true,true,1,true,true,true]);
  assert.deepEqual(result.slice(2,4),['dying','over']);
  assert.equal(result[4].score,4321);
  assert.equal(result[4].wave,7);
  assert.equal(result[4].kills,19);
  assert.equal(result[5],false);
});

test('shared rewards reach surviving units and a repair kit is collected once',async t=>{
  const p=await commander(t);
  const result=await p.evaluate(()=>{
    const [a,b,c]=squad.units;
    b.pos.set(-3.5,0,0);b.hp=42;
    perkLevels.magnet=1;
    dropPickup(-3.5,0);updatePickups(.01);
    const kit=[a.hp,b.hp,state.score,pickups.length];
    state.reserve=true;
    selectSquad([b]);selectSquad([b],true);useReserve();
    const kept=state.reserve;
    selectSquad([b]);useReserve();
    c.graceT=0;damagePlayer(200,null,c);
    state.wave=6;offerPerk();choosePerk('plating');
    for(let n=2;n<=12;n++)unlockNextWeapon(n);
    return [kit,kept,state.reserve,a.hp,b.hp,c.hp,c.maxHp,!c.alive,
      a.extras!==b.extras,a.dmgMul>1.3,b.dmgMul===a.dmgMul,c.dmgMul,el.cross.style.display];
  });
  assert.deepEqual(result,[[100,72,25,0],true,false,115,115,0,100,true,true,true,true,1,'none']);
});

test('automated defenders can finish the opening and resume after choosing a perk',async t=>{
  const p=await commander(t);
  const result=await p.evaluate(()=>{
    Math.random=randomFor(21);startGame();waveDelayT=0;startWave(1);
    const dt=1/30;
    for(let i=0;i<30*120 && state.mode==='play';i++){
      state.time+=dt;
      updateSquad(dt);updateEnemies(dt);updateBullets(dt);
      if(player.alive){updatePickups(dt);updateWaves(dt);}
      updateParticles(dt);
    }
    const before=[state.mode,state.wave,state.kills,commandDock.hidden];
    choosePerk('handling');
    return [before,state.wave,state.mode,state.perk,squad.command,commandDock.hidden];
  });
  assert.deepEqual(result,[['perk',3,15,true],4,'play','handling',true,false]);
});

test('repeated squad resets release extra meshes, controls and restore Classic',async t=>{
  const p=await commander(t);
  const result=await p.evaluate(()=>{
    const counts=[];
    for(let i=0;i<5;i++){
      startGame();
      for(let n=2;n<=15;n++)unlockNextWeapon(n);
      takeControl(squad.units[2]);
      renderView(camera);
      counts.push([renderer.info.memory.geometries,renderer.info.memory.textures,scene.children.length]);
    }
    const extras=squad.units.slice(1);
    togglePause();exitPatrol.click();
    const confirm=state.paused && exitPatrol.dataset.confirm==='yes';
    exitPatrol.click();
    const menu=state.mode;
    document.querySelector('input[value=classic]').checked=true;startGame();
    return [counts,confirm,menu,extras.every(u=>!u.mesh.parent),player===leadUnit,
      squad.units.length,squad.active,squad.command,commandOverlay.hidden,commandDock.hidden,
      !player.extras,player.hp,player.maxHp,state.loadout.length,state.score];
  });
  const [counts,...rest]=result;
  assert.deepEqual(counts[4],counts[1]);
  assert.deepEqual(rest,[true,'menu',true,true,1,false,false,true,true,true,100,100,0,0]);
});
