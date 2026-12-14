'use strict';
const {test,assert,game}=require('./browser.cjs');

test('camera picks persist, cycle once per press and do not advance a paused run',async t=>{
  const p=await game(t);
  const menu=p.locator('#menu [data-camera]'),pause=p.locator('#pausedTag [data-camera]');
  assert.equal(await menu.inputValue(),'overhead');
  await menu.selectOption('trackside');
  await p.reload();
  assert.equal(await menu.inputValue(),'trackside');
  await p.click('#btnStart');
  await p.evaluate(()=>{waveDelayT=999;state.score=1234;});
  await p.keyboard.down('c');
  await p.keyboard.down('c'); // repeat
  await p.keyboard.up('c');
  await p.waitForFunction(()=>cameraRig.blend===1);
  assert.deepEqual(await p.evaluate(()=>[cameraRig.mode,camera.fov,camera.position.distanceTo(CAM_OFF),
    player.mesh.getObjectByName('heading').visible]),['overhead',50,0,true]);
  await p.keyboard.press('Control+c');
  assert.equal(await menu.inputValue(),'overhead');
  await p.keyboard.press('c');
  await p.waitForFunction(()=>cameraRig.blend===1);
  assert.deepEqual(await p.evaluate(()=>[cameraRig.mode,camera.position.y,state.score]),['action',22,1234]);
  await p.keyboard.press('p');
  const now=await p.evaluate(()=>state.time);
  await p.keyboard.press('c');
  assert.equal(await pause.inputValue(),'action');
  await pause.selectOption('chase');
  assert.equal(await menu.inputValue(),'chase');
  assert.deepEqual(await p.evaluate(()=>[state.time,state.score,state.paused,camera.position.z<0,
    player.mesh.getObjectByName('heading').visible]),[now,1234,true,true,false]);
  await p.check('#lessShake');
  await p.click('#resume');
  await p.keyboard.press('c');
  assert.deepEqual(await p.evaluate(()=>[cameraRig.mode,cameraRig.blend,camera.position.y]),['trackside',1,3.65]);
  await p.evaluate(()=>{player.h=2;startGame();});
  assert.deepEqual(await p.evaluate(()=>[cameraRig.mode,player.h,state.score,camera.position.x>0]),['trackside',0,0,true]);
  await p.evaluate(()=>writeSave('camera',{mode:'constructor'}));
  await p.reload();
  assert.equal(await menu.inputValue(),'overhead');
});

test('mouse aim and sound follow the view, and the camera stays on the hull through a turn',async t=>{
  const p=await game(t);
  const results=await p.evaluate(()=>{
    startGame();
    const checks=[];
    for(const mode of cameraModes){
      setCameraMode(mode);
      player.h=.55;
      resetCamera();
      const yaw=cameraRig.yaw,x=Math.cos(yaw),z=-Math.sin(yaw);
      // Project a point to the right of the hull, then feed that pixel back
      // through the actual input path at two different viewport aspects.
      for(const aspect of [16/9,2.16]){
        camera.aspect=aspect;camera.updateProjectionMatrix();
        const pt=new THREE.Vector3(x*3,mode==='overhead'?0:1,z*3).project(camera);
        setAimCursor((1+pt.x)*innerWidth/2,(1-pt.y)*innerHeight/2);
        computeAim();
        checks.push(Math.hypot(aimPoint.x-3*x,aimPoint.z-3*z)<.001,
          spatialMix(x*10,z*10).pan>.5,spatialMix(-x*10,-z*10).pan<-.5);
      }
      if(mode==='chase' || mode==='trackside'){
        setAimCursor(innerWidth*.8,0);computeAim();
        checks.push(Number.isFinite(aimPoint.length()),aimPoint.x*x+aimPoint.z*z>0);
      }
    }
    player.h=0;
    setCameraMode('action');resetCamera();
    setCameraMode('chase');
    for(let i=0;i<80;i++){
      const previous=cameraRig.yaw;
      player.h=Math.sin(i*.16)*.16;
      player.aimH+=.3;
      updateCamera(1/60);
      checks.push(Math.abs(angDiff(previous,cameraRig.yaw))<.23);
    }
    checks.push(Math.abs(angDiff(cameraRig.yaw,player.h+Math.PI))<.15);
    return checks;
  });
  assert.ok(results.every(Boolean),'bad projection or discontinuity at '+results.indexOf(false));
});

test('close views clear walls, warehouses and freight, then settle back at the original distance',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    const cases=[];
    for(const arena of ['depot','yard']){
      document.querySelector('input[value="'+arena+'"]').checked=true;
      startGame();
      const freight=obstacles.find(o=>o.kind==='freight');
      const fixtures=arena==='yard'?[freight]:[obstacles.find(o=>o.kind==='building' && o.x===12 && !o.z),
        obstacles.find(o=>o.kind==='wall' && o.x>0)];
      for(const o of fixtures){
        for(const mode of ['chase','trackside']){
          setCameraMode(mode);
          player.pos.set(o.x-o.hw-TANK_R,0,o.z);
          player.h=-Math.PI/2;
          resetCamera();
          const eye=camera.position;
          const clear=eye.x<=o.x-o.hw || .8+(eye.y-.8)*TANK_R/(eye.x-player.pos.x)>o.h;
          const projected=new THREE.Vector3(player.pos.x,.8,player.pos.z).project(camera);
          const lifted=cameraRig.lift;
          player.pos.set(0,0,0);player.h=0;
          for(let i=0;i<180;i++)updateCamera(1/60);
          cases.push({kind:o.kind,mode,clear,lifted:lifted>.1,center:Math.abs(projected.x)<.3 &&
            Math.abs(projected.y)<.5,settled:Math.abs(camera.position.y-cameraViews[mode].height)<.01});
        }
      }
    }
    return cases;
  });
  assert.equal(result.length,6);
  for(const r of result)assert.ok(r.clear && r.lifted && r.center && r.settled,JSON.stringify(r));
});

test('sweeping past warehouse corners keeps the hull in view without a sudden pitch jump',async t=>{
  const p=await game(t);
  const peak=await p.evaluate(()=>{
    setCameraMode('chase');startGame();
    const before=new THREE.Vector3(),after=new THREE.Vector3();
    let worst=0;
    for(const z of [-9.7,-8,-6,0,8,9.7]){
      player.pos.set(8-TANK_R,0,z);
      player.h=0;resetCamera();
      for(let i=0;i<160;i++){
        camera.getWorldDirection(before);
        player.h-=2.4/60;
        updateCamera(1/60);
        camera.getWorldDirection(after);
        worst=Math.max(worst,before.angleTo(after));
        if(!projectContact(player.pos.x,1,z) || Math.abs(screenPos.x)>.8 || Math.abs(screenPos.y)>.8)
          throw Error('Player outside view at '+z);
      }
    }
    return worst*180/Math.PI;
  });
  assert.ok(peak<12,'maximum step was '+peak+' degrees at 60 Hz');
});

test('rear contacts never mirror into the view or acquire visibility through the camera',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    setCameraMode('chase');startGame();
    const rear=spawnEnemy(1,'standard',{x:0,z:-30});
    rear.wait=1;rear.visibleTime=.5;
    showCue('CONTACT',rear,2);
    updateEnemies(.01);updateHUD();
    const hidden=[rear.visibleTime,nearest.hidden,entryCue.hidden,
      edges.some(e=>!e.hidden && parseFloat(e.style.top)>innerHeight/2)];
    player.h=Math.PI;resetCamera();
    updateEnemies(.01);updateHUD();
    return [hidden,[rear.visibleTime>0,nearest.hidden,entryCue.hidden]];
  });
  assert.deepEqual(result,[[0,true,true,true],[true,false,false]]);
});
