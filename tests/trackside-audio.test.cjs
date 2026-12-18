'use strict';
const {test,assert,game}=require('./browser.cjs');

test('Trackside widens smoothly at speed and projects the same mouse target while the lens moves',async t=>{
  const p=await game(t);
  await p.selectOption('#menu [data-camera]','trackside');
  await p.click('#btnStart');
  const r=await p.evaluate(()=>{
    cancelAnimationFrame(pendingFrame);pendingFrame=null;queueFrame=()=>{};
    waveDelayT=999;
    state.shake=0;resetCamera();
    const rest=[camera.fov,camera.position.y];
    player.vel.set(0,0,8.2);
    let maxStep=0,error=0;
    for(let i=0;i<72;i++){
      const previous=camera.fov;
      player.pos.z+=.045;player.h+=.03;updateCamera(1/60);
      maxStep=Math.max(maxStep,Math.abs(camera.fov-previous));
      const x=player.pos.x+2,z=player.pos.z-4;
      const point=new THREE.Vector3(x,1+cameraRig.ground,z).project(camera);
      setAimCursor((1+point.x)*innerWidth/2,(1-point.y)*innerHeight/2);
      computeAim();
      error=Math.max(error,Math.hypot(aimPoint.x-x,aimPoint.z-z));
    }
    const moving=camera.fov;
    player.vel.set(0,0,0);
    for(let i=0;i<93;i++)updateCamera(1/60);
    const settled=camera.fov;
    settings.reducedShake=true;
    player.vel.set(0,0,8.2);updateCamera(1/60);
    return {rest,moving,settled,maxStep,error,still:camera.fov};
  });
  assert.deepEqual(r.rest,[48,3.15]);
  assert.ok(r.moving>53 && r.moving<54.3 && r.settled<48.04 && r.maxStep<.45,JSON.stringify(r));
  assert.ok(r.error<.001,JSON.stringify(r));
  assert.equal(r.still,48);
});

test('Landscape Trackside drives and fires with two thumbs, pauses audio, and resumes with released sticks',async t=>{
  const p=await game(t,568,320,true);
  await p.selectOption('#menu [data-camera]','trackside');
  await p.tap('#btnStart');
  await p.waitForFunction(()=>state.mode==='play' && soundscape?.active);
  await p.evaluate(()=>{waveDelayT=999;});
  const points=await p.evaluate(()=>['driveStick','aimStick'].map((id,i)=>{
    const r=document.getElementById(id).getBoundingClientRect();
    return {id:i+1,x:r.left+r.width/2,y:r.top+r.height/2};
  }));
  const cdp=await p.context().newCDPSession(p);
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',points);
  points[0].y-=35;points[1].x+=33;
  await touch('touchMove',points);
  await p.waitForFunction(()=>camera.fov>49.2 && player.vel.length()>3 &&
    Math.sin(player.aimH-cameraRig.yaw)>.95 && player.cd>0);
  await touch('touchEnd',[]);
  await cdp.detach();
  await p.tap('#touchPause');
  const paused=await p.evaluate(()=>[state.time,camera.fov,soundscape.active,AU.voices.size,AU.duckUntil]);
  await p.waitForTimeout(110);
  assert.deepEqual(await p.evaluate(()=>[state.time,camera.fov,soundscape.active,AU.voices.size,AU.duckUntil]),
    paused);
  assert.deepEqual(paused.slice(2),[false,0,0]);
  await p.tap('#resume');
  await p.waitForFunction(time=>state.time>time && soundscape.active,paused[0]);
  assert.deepEqual(await p.evaluate(()=>[cameraRig.mode,driveStick.power,aimStick.power]),['trackside',0,0]);
});

test('Rendered spatial audio loses treble at a distance and preserves direction',async t=>{
  const p=await game(t);
  const r=await p.evaluate(async()=>{
    const rate=44100,ctx=new OfflineAudioContext(2,rate*2,rate);
    window.AudioContext=function(){return ctx;};audioInit();
    setCameraMode('trackside');resetCamera();
    const x=Math.cos(cameraRig.yaw),z=-Math.sin(cameraRig.yaw);
    const near=spatialMix(x*14,z*14),far=spatialMix(x*43,z*43);
    playEffect('skip',{x:x*14,z:z*14,travel:true});
    playEffect('skip',{x:x*43,z:z*43,delay:.78,travel:true});
    const audio=await ctx.startRendering();
    function metrics(channel,start){
      const samples=audio.getChannelData(channel);
      let energy=0,treble=0;
      for(let i=Math.ceil(rate*start);i<rate*(start+.33);i++){
        const v=samples[i],diff=v-(samples[i-1]||0);
        energy+=v*v;treble+=diff*diff;
      }
      return [energy,treble/energy];
    }
    return {near,far,left:metrics(0,near.flight),right:metrics(1,near.flight),distance:metrics(1,.78+far.flight)};
  });
  assert.ok(r.right[0]>r.left[0]*4 && r.distance[0]<r.right[0]*.38 && r.distance[0]>0,JSON.stringify(r));
  assert.ok(r.distance[1]<r.right[1]*.75 && r.far.flight>r.near.flight);
});

test('Trackside lifts moving treads, and nearby ordinary hits preserve the boss score duck',async t=>{
  const p=await game(t);
  const r=await p.evaluate(async()=>{
    const ctx=new OfflineAudioContext(2,44100*2,44100);
    window.AudioContext=function(){return ctx;};audioInit();
    state.mode='play';player.vel.z=6;
    updateSoundscape(.05);
    const a=ctx.suspend(.32),b=ctx.suspend(.69),c=ctx.suspend(1.12),done=ctx.startRendering();
    await a;
    const high=soundscape.steel.gain.value;
    setCameraMode('trackside');
    updateSoundscape(.05);await ctx.resume();
    await b;
    const close=soundscape.steel.gain.value;
    sfxExplode(1,0,1.35,'boss');
    const impact=[AU.duckFloor,AU.duckUntil,Array.from(AU.voices).some(v=>v.src.buffer===AU.samples.bossBlast)];
    await ctx.resume();
    await c;
    sfxExplode(1,0,1,'blast');
    const hold=[AU.duckFloor,AU.duckUntil];
    clearSounds();
    const reset=[AU.duckFloor,AU.duckUntil,AU.voices.size,soundscape.active];
    await ctx.resume();await done;
    return {high,close,impact,hold,reset};
  });
  assert.ok(r.close>r.high*1.35,JSON.stringify(r));
  assert.ok(r.impact[0]===.43 && r.impact[1]>1.24 && r.impact[2]);
  assert.deepEqual(r.hold,r.impact.slice(0,2));
  assert.deepEqual(r.reset,[1,0,0,false]);
});
