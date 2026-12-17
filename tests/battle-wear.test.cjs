'use strict';
const {test,assert,game}=require('./browser.cjs');

test('only damaging hits mark armor, repairs fade marks and recycled hulls start clean',async t=>{
  const p=await game(t,800,450);
  const r=await p.evaluate(()=>{
    state.seed=42;startGame();
    const w=player.mesh.userData.wear,source={x:6,z:0};
    damagePlayer(10,source);
    const protectedCount=w.count;
    player.graceT=0;
    damagePlayer(player.maxHp*.7,source);
    const smoke=scene.getObjectByName('Engine smoke');
    battleWear.prepare(camera);
    const side=w.hits[0].x,plume=smoke.count;
    player.aimH=Math.PI/2;
    player.graceT=0;damagePlayer(1,source);
    const front=w.hits[1].z;
    player.hp=player.maxHp;
    battleWear.update(.25);
    const fading=w.coat.w;
    battleWear.update(.3);battleWear.prepare(camera);
    const healed=[w.count,w.coat.w,smoke.count];
    const e=spawnEnemy(1,'standard',{x:0,z:12});
    const previous=e.mesh;
    damageEnemy(e,22,source);
    battleWear.prepare(camera);
    const visible=smoke.count;
    previous.visible=false;battleWear.prepare(camera);
    const hidden=smoke.count;
    damageEnemy(e,100,source);
    const next=spawnEnemy(1,'standard',{x:0,z:-12});
    const v=next.mesh.userData.wear;
    return {protectedCount,plume,side,front,fading,healed,visible,hidden,
      reused:next.mesh===previous,clean:[v.count,...v.coat.toArray(),...v.hits.map(h=>h.w)]};
  });
  assert.equal(r.protectedCount,0);
  assert.ok(r.side>1 && r.front>.5 && r.plume>0 && r.visible>0);
  assert.equal(r.hidden,0);
  assert.equal(r.fading,.5);
  assert.deepEqual(r.healed,[0,0,0]);
  assert.ok(r.reused && r.clean.every(n=>n===0));
});

test('dirt, mud and snow accumulate by distance without consuming gameplay randomness',async t=>{
  const p=await game(t,640,360);
  const r=await p.evaluate(()=>{
    startGame();
    const w=player.mesh.userData.wear;
    const random=Math.random;
    try{
      Math.random=()=>{throw Error('simulation RNG used by effects');};
      function drive(distance){
        for(let i=0;i<distance*4;i++){
          player.pos.z+=.25;
          battleWear.update(.02);
        }
        return w.coat.toArray();
      }
      graphics.weather='clear';
      battleWear.update(.1);
      const road=drive(2);
      state.arena='random';player.pos.x=30;battleWear.update(.1);
      const warp=w.coat.x;
      const dust=drive(5);
      graphics.weather='rain';battleWear.update(1);
      const washed=w.coat.toArray(),mud=drive(7);
      graphics.weather='snow';
      const snow=drive(24);
      graphics.weather='clear';battleWear.update(3);
      impacts.blast(0,4,6);impacts.update(.02);
      battleWear.hit(player,{x:-1,z:4});
      return {road,warp,dust,washed,mud,snow,melt:w.coat.z};
    }finally{Math.random=random;}
  });
  assert.deepEqual(r.road,[0,0,0,0]);
  assert.equal(r.warp,0);
  assert.ok(r.dust[0]>.2 && r.dust[1]===0);
  assert.deepEqual(r.washed,[0,0,0,0]);
  assert.ok(r.mud[1]>.4 && r.mud[2]===0);
  assert.equal(r.snow[2],1);
  assert.equal(r.melt,0);
});

test('the cannon and twin barrels slide and settle without changing shells, reload or aim',async t=>{
  const p=await game(t,800,450);
  const r=await p.evaluate(()=>{
    startGame();
    state.loadout.push('twin');addLoadoutVisual('twin',player);
    const d=player.mesh.userData,parts=d.slide.concat(player.extras.children);
    const offsets=()=>parts.map(m=>m.userData.restZ-m.position.z);
    keys.Space=true;updatePlayer(1/60);keys.Space=false;
    const snapshot=()=>[player.cd,player.aimH,player.h,player.vel.x,player.vel.z,
      ...bullets.map(b=>[b.x,b.z,b.vx,b.vz,b.dmg])];
    const before=snapshot();
    battleWear.update(.035);
    const kick=offsets(),tilt=Math.hypot(d.chassis.rotation.x-d.wear.pitch,d.chassis.rotation.z-d.wear.bank);
    battleWear.update(.21);
    const returned=offsets(),after=snapshot();
    settings.reducedShake=true;battleWear.fire(player);battleWear.update(.035);
    return {before,kick,tilt,returned,after,reduced:offsets()};
  });
  assert.equal(r.before.length,7);
  assert.deepEqual(r.before,r.after);
  assert.ok(r.kick.length===6 && r.kick.every(n=>n>.28) && r.tilt>.04);
  assert.ok(r.returned.concat(r.reduced).every(n=>n===0));
});

test('live shells break depot glass, fragments expire, stamps are bounded and reset with the map',async t=>{
  const p=await game(t,800,450);
  const r=await p.evaluate(()=>{
    state.seed=42;startGame();
    const wall=obstacles.find(o=>o.kind==='building' && o.x>0);
    const footprint=()=>[wall.x,wall.z,wall.hw,wall.hd,wall.alive,wall.block];
    const before=footprint();
    const batches=['Shell scars','Shattered glass','Impact fragments'].map(n=>scene.getObjectByName(n));
    const counts=()=>batches.map(m=>m.count);
    fireBullet(6,0,Math.PI/2,34,12,true);updateBullets(.08);impacts.update(.03);
    const first=counts(),shots=bullets.length;
    for(let i=0;i<125;i++)impacts.strike(wall,8,0);
    impacts.update(.03);
    const full=counts(),capacity=batches.map(m=>m.instanceMatrix.count);
    impacts.update(1);
    const after=footprint(),rest=counts();
    settings.reducedShake=true;impacts.blast(7,0,3);impacts.update(.02);
    const reduced=counts();
    startGame();
    return {before,after,first,shots,full,capacity,rest,reduced,restart:counts()};
  });
  assert.deepEqual(r.before,r.after);
  assert.equal(r.shots,0);
  assert.ok(r.first[0]===1 && r.first[1]===1 && r.first[2]>0);
  assert.deepEqual(r.full,r.capacity);
  assert.deepEqual(r.rest,[r.full[0],r.full[1],0]);
  assert.equal(r.reduced[2],0);
  assert.deepEqual(r.restart,[0,0,0]);
});

test('armor hits alter real close-up pixels and leave intact tanks and geometry alone',async t=>{
  const p=await game(t,800,450);
  const r=await p.evaluate(()=>{
    state.seed=42;startGame();
    camera.position.set(3.68,2.12,5.28);camera.lookAt(.18,1.01,.33);
    const gl=renderer.getContext();
    function pixels(){
      renderView(camera);
      const rgba=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      return rgba;
    }
    settings.reducedShake=true;
    const initial=pixels(),geometries=renderer.info.memory.geometries;
    for(const [x,z] of [[0,12],[12,2],[12,1],[5,14]])battleWear.hit(player,{x,z});
    const hit=pixels();
    resetTreads(player.mesh);
    const clean=pixels();
    let marked=0,restored=0;
    for(let i=0;i<initial.length;i+=4){
      if(Math.abs(initial[i]-hit[i])>12)marked++;
      if(Math.abs(initial[i]-clean[i])>12)restored++;
    }
    return {marked,restored,allocated:renderer.info.memory.geometries-geometries,error:gl.getError()};
  });
  assert.ok(r.marked>100,JSON.stringify(r));
  assert.equal(r.restored,0);
  assert.equal(r.allocated,0);
  assert.equal(r.error,0);
});

test('landscape pause freezes damage effects and reduced motion keeps smoke stationary',async t=>{
  const p=await game(t,568,320,true);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.tap('#btnStart');
  await p.waitForFunction(()=>state.time>0);
  await p.evaluate(()=>{
    waveDelayT=999;
    player.graceT=0;damagePlayer(player.maxHp*.73,{x:0,z:5});
    battleWear.fire(player);impacts.blast(7,0,4);
  });
  await p.waitForFunction(()=>scene.getObjectByName('Engine smoke').count>0);
  const capture=()=>p.evaluate(()=>{
    const smoke=scene.getObjectByName('Engine smoke'),d=player.mesh.userData;
    // Billboards always face the camera. Compare world positions, independent of view rotation.
    const positions=Array.from({length:smoke.count},(_,i)=>
      new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(smoke.instanceMatrix.array,i*16)).toArray());
    return {time:state.time,smoke:positions,
      slide:d.slide.map(m=>m.position.z-m.userData.restZ),chips:scene.getObjectByName('Impact fragments').count,
      marks:d.wear.count,error:renderer.getContext().getError()};
  });
  const playing=await capture();
  await p.tap('#touchPause');await p.waitForFunction(()=>state.paused);
  const paused=await capture();
  assert.deepEqual(playing.smoke,paused.smoke);
  assert.ok(paused.smoke.length>0 && paused.slide.every(x=>x===0));
  assert.deepEqual([paused.chips,paused.marks,paused.error],[0,1,0]);
  await p.setViewportSize({width:844,height:390});
  await p.waitForFunction(()=>innerWidth===844);
  assert.deepEqual(await capture(),paused);
  await p.tap('#resume');await p.waitForFunction(time=>state.time>time,paused.time);
});

test('scouting hides distant smoke, including damage on a known rival HQ',async t=>{
  const p=await game(t,800,450);
  const r=await p.evaluate(()=>{
    document.querySelector('input[value=skirmish]').checked=true;
    state.seed=42;startGame();
    const smoke=scene.getObjectByName('Engine smoke');
    const count=()=>{battleWear.prepare(camera);return smoke.count;};
    const home=strategy.hq,away=rival.hq;
    away.hp=away.maxHp*.2;
    const far=count();
    player.pos.set(away.x+8,0,away.z);
    const near=count();
    away.hp=away.maxHp;
    const restored=count();
    home.hp=home.maxHp*.25;
    const own=count();
    home.progress=.8;
    const unfinished=count();
    return {far,near,restored,own,unfinished};
  });
  assert.ok(r.near>0 && r.own>0);
  assert.deepEqual([r.far,r.restored,r.unfinished],[0,0,0]);
});

test('received shot coordinates drive local recoil and armor marks without writing match data',async t=>{
  const p=await game(t,800,450);
  const r=await p.evaluate(()=>{
    startGame();
    const e=spawnEnemy(1,'standard',{x:3,z:10});
    player.remote=Object.freeze({x:0,z:0});
    e.remote=Object.freeze({x:3,z:10});
    const shot=Object.freeze({enemy:true,x:3,z:10,tx:0,tz:0});
    const health=[player.hp,e.hp];
    battleWear.remoteShot(shot);
    const a=player.mesh.userData.wear,b=e.mesh.userData.wear;
    const first=[a.count,b.kick>0,b.count];
    e.mesh.visible=false;
    battleWear.remoteShot({enemy:false,x:0,z:0,tx:3,tz:10});
    const hidden=b.count;
    e.mesh.visible=true;
    battleWear.remoteShot({enemy:false,x:0,z:0,tx:3,tz:10});
    return {health,first,hidden,second:[a.kick>0,b.count],after:[player.hp,e.hp],shots:bullets.length};
  });
  assert.deepEqual(r.health,r.after);
  assert.deepEqual(r.first,[1,true,0]);
  assert.equal(r.hidden,0);
  assert.deepEqual(r.second,[true,1]);
  assert.equal(r.shots,0);
});
