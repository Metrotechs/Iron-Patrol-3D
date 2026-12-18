'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t,touch=false){
  const p=touch?await game(t,568,320,true):await game(t);
  await p.evaluate(()=>{
    document.querySelector('input[value=commander]').checked=true;
    state.seed=42;startGame();waveDelayT=999;
  });
  return p;
}

test('touch orders fit a compact screen, target the field and cancel on pause',async t=>{
  const p=await deploy(t,true);
  await p.tap('#tacticButton');
  const buttons=await p.locator('#tacticWheel button').evaluateAll(list=>list.map(b=>b.getBoundingClientRect().toJSON()));
  assert.equal(buttons.length,9);
  for(const [i,a] of buttons.entries()){
    assert.ok(a.height>=44 && a.width>=44 && a.x>=0 && a.y>=0 && a.right<=568 && a.bottom<=320);
    for(const b of buttons.slice(i+1))assert.ok(a.bottom<=b.top || b.bottom<=a.top || a.right<=b.left || b.right<=a.left);
  }
  await p.tap('[data-order=patrol]');
  await p.touchscreen.tap(284,86);
  assert.equal(await p.evaluate(()=>squad.units.every(u=>u.task?.op==='patrol')),true);
  await p.tap('#commandHalt');
  assert.equal(await p.evaluate(()=>squad.units.every(u=>!u.order && !u.task)),true);
  await p.tap('#tacticButton');
  await p.tap('[data-order=focus]');
  await p.tap('#touchPause');
  assert.equal(await p.evaluate(()=>tactics.pending),'');
  await p.check('#aimAssist');
  await p.reload();
  await p.waitForFunction(()=>window.__api);
  assert.ok(await p.isChecked('#aimAssist'));
});

test('patrol alternates endpoints, guards follow a driver and stop on loss',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const [u,v]=squad.units;
    const tick=n=>{for(let i=0;i<n;i++){state.time+=1/60;updateSquad(1/60);}};
    selectSquad([u]);
    tactics.command('patrol');tactics.target({x:0,z:-10});
    let there=false,back=false;
    for(let i=0;i<400;i++){
      tick(1);if(u.pos.z< -9)there=true;
      if(there && u.pos.z> -1){back=true;break;}
    }
    haltSquad();
    tactics.command('guard');tactics.target(v.pos,v);
    takeControl(v);v.pos.set(0,0,13);
    tick(260);
    const followed=u.pos.distanceTo(v.pos)<7.2 && u.task.friend===v;
    v.graceT=0;damagePlayer(1000,null,v);tick(3);
    return [there,back,followed,!u.task && !u.order];
  });
  assert.deepEqual(result,[true,true,true,true]);
});

test('perimeter faces outward, fallback repairs only at home and fresh runs clear orders',async t=>{
  const p=await deploy(t);
  await p.keyboard.press('x');
  await p.click('[data-order=ring]');
  const result=await p.evaluate(()=>{
    const tick=n=>{for(let i=0;i<n;i++){state.time+=1/60;updateSquad(1/60);}};
    const shape=squad.formation;
    orderSquad(0,0);tick(360);
    const outward=squad.units.every(u=>!u.order && u.pos.x*Math.sin(u.h)+u.pos.z*Math.cos(u.h)>4);
    selectSquad([player]);player.hp=40;player.pos.set(0,0,-12);player.damagedAt=state.time;
    tactics.command('repair');tick(60);
    const moving=!!player.order && player.hp===40;
    tick(900);
    const healed=player.hp===100 && !player.task;
    tactics.command('silence');tactics.command('smoke');player.crew=3;
    startGame();
    return [shape,outward,moving,healed,!player.silent && !player.crew && !tactics.hidden(0,0,0,10)];
  });
  assert.deepEqual(result,['ring',true,true,true,true]);
});

test('hold fire and focus respect vision, smoke blocks acquisition but shells cross it',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const a=spawnEnemy(1,'standard',{x:0,z:7});
    const b=spawnEnemy(1,'standard',{x:0,z:-10});
    selectSquad([player]);tactics.command('silence');
    for(let i=0;i<60;i++)guardUnit(player,1/60);
    const quiet=!bullets.length;
    b.mesh.visible=false;
    tactics.command('focus');tactics.target(b);
    const unseen=!player.focus;
    b.mesh.visible=true;tactics.target(b);
    for(let i=0;i<40;i++)guardUnit(player,1/60);
    const focused=player.focus===b && bullets.length===1 && bullets[0].vz<0;
    tactics.command('smoke');
    const blocked=losBlocked(0,0,0,7) && !losBlocked(0,0,0,3);
    for(let i=0;i<20;i++)updateBullets(1/60);
    const through=b.hp<b.maxHp && a.hp===a.maxHp;
    state.time+=8;tactics.update();tactics.command('smoke');
    return [quiet,unseen,focused,blocked,through,!losBlocked(0,0,0,7)];
  });
  assert.deepEqual(result,[true,true,true,true,true,true]);
});

test('rear shots slow tracks, veterans reload faster and Classic stays unchanged',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const a=spawnEnemy(1,'standard',{x:0,z:8});
    a.h=0;
    function shoot(){
      fireBullet(0,6,0,34,12,true);
      for(let i=0;i<5;i++)updateBullets(1/60);
    }
    shoot();
    const rear=[a.maxHp-a.hp,tactics.speed(a)];
    state.time+=3;
    a.h=Math.PI;const before=a.hp;shoot();
    const front=[before-a.hp,tactics.speed(a)];
    for(let i=0;i<3;i++){
      const e=i?spawnEnemy(1,'standard',{x:0,z:8}):a;
      e.hp=1;shoot();
    }
    spawnEnemy(1,'standard',{x:0,z:9});
    player.cd=0;player.aimH=0;guardUnit(player,1/60);
    const veteran=[player.crew,player.cd];
    document.querySelector('input[value=classic]').checked=true;
    startGame();
    const enemy=spawnEnemy(1,'standard',{x:0,z:8});enemy.h=0;shoot();
    return [rear,front,veteran,enemy.maxHp-enemy.hp,!tactics.enabled(),player.crew];
  });
  assert.deepEqual(result,[[12*1.35,.55],[12,1],[3,.82*.85],12,true,0]);
});

test('one tank presses forward while the wings flank, and a wounded tank seeks solid cover',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    // Isolate ground choices from the generated obstacles.
    obstacles.length=0;
    const group=[-1,0,1].map(i=>spawnEnemy(1,'standard',{x:i*4,z:16}));
    const goal=player.pos;
    group.forEach((e,i)=>battleAI.decide(e,goal,i,1));
    const flanks=!group[0].maneuver && group[1].maneuver.x*group[2].maneuver.x<0;
    const e=group[1];e.hp=1;
    obstacles.push({x:4,z:13,hw:1,hd:.8,alive:true,block:true,kind:'building'});
    battleAI.decide(e,goal,1,1);
    const q=e.maneuver;
    return [flanks,!!q && openPoint(q.x,q.z,TANK_R) && losBlocked(q.x,q.z,goal.x,goal.z)];
  });
  assert.deepEqual(result,[true,true]);
});

test('low armor triggers one coordinated withdrawal and return, with no boss diversion',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const a=spawnEnemy(1,'standard',{x:0,z:9});
    const b=spawnEnemy(1,'standard',{x:0,z:13});
    const boss=spawnEnemy(5,'elite',{x:0,z:17});
    a.hp=3;
    updateEnemies(.02);
    const withdrew=!!a.maneuver && a.regroupUntil>state.time && a.regroupUntil===b.regroupUntil && !boss.regroupUntil;
    state.time+=4;updateEnemies(.02);
    const counter=!a.maneuver && !b.maneuver && a.rushUntil>state.time && a.rushUntil===b.rushUntil;
    state.time+=6;updateEnemies(.8);
    return [withdrew,counter,a.regroupUntil<state.time];
  });
  assert.deepEqual(result,[true,true,true]);
});

test('port raider targets a clear approach and destroys a bridge with real shells',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    document.querySelector('[name=arena][value=port]').checked=true;
    startGame();waveDelayT=999;
    const pier=fronts.bridges[1];
    const e=spawnEnemy(1,'standard',{x:20,z:15});
    e.aimH=0;e.cd=0;e.cdMax=.5;
    player.pos.set(24,0,18);
    for(let f=0;f<260;f++){
      state.time+=1/60;fronts.step(state.time);updateEnemies(1/60);updateBullets(1/60);
    }
    return [pier.integrity,!!pier.closed,!e.siege];
  });
  assert.deepEqual(result,[0,true,true]);
});

test('aim assist is opt-in, respects occlusion and leaves off-axis shots alone',async t=>{
  const p=await deploy(t,true);
  const result=await p.evaluate(()=>{
    const e=spawnEnemy(1,'standard',{x:1,z:10});
    const off=assistedHeading(0);aimAssist.checked=true;
    const on=assistedHeading(0),wide=assistedHeading(.5);
    tactics.command('smoke');
    const smoke=assistedHeading(0);
    state.time+=8;tactics.update();e.mesh.visible=false;
    return [off,on>0 && on<.1,wide,smoke,assistedHeading(0)];
  });
  assert.deepEqual(result,[0,true,.5,0,0]);
});
