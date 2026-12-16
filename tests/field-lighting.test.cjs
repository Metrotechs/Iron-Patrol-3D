'use strict';
const {test,assert,game}=require('./browser.cjs');

test('paired beams light pavement in a single draw and leave the lighter presets alone',async t=>{
  const page=await game(t,800,450);
  const result=await page.evaluate(()=>{
    document.querySelector('input[value=depot]').checked=true;
    startGame();
    state.paused=true;
    const oldColor=headlamp.color.getHex(),oldRange=headlamp.distance;
    const batch=()=>scene.getObjectByName('Field lighting');
    applyGraphics('medium','night');
    renderView(camera);
    const initial=!!batch();
    applyGraphics('high','rain');
    camera.position.set(0,22,8);
    camera.lookAt(0,0,7);
    statsControl.checked=true;
    renderView(camera);
    const mesh=batch(),gl=renderer.getContext();
    function frame(show){
      mesh.material.visible=show;
      renderView(camera);
      const data=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return {data,calls:renderer.info.render.calls};
    }
    const before=frame(false),after=frame(true);
    const pixel=(x,z)=>{
      const p=new THREE.Vector3(x,.076,z).project(camera);
      const col=Math.floor((p.x+1)*.5*canvas.width),row=Math.floor((p.y+1)*.5*canvas.height);
      const i=4*(row*canvas.width+col);
      return after.data[i]-before.data[i];
    };
    let lit=0;
    for(let i=0;i<before.data.length;i+=4)if(after.data[i]-before.data[i]>5)lit++;
    const left=pixel(-.76,4.1),right=pixel(.76,4.1),gap=pixel(0,4.1),far=pixel(.76,14.7);
    const levels=[];
    for(const quality of ['high','ultra','medium','low']){
      applyGraphics(quality,'night');
      fieldLighting.prepare(camera);
      levels.push([mesh.visible,headlamp.color.getHex()===oldColor && headlamp.distance===oldRange]);
    }
    return {initial,calls:after.calls-before.calls,lit,left,right,gap,far,levels,error:gl.getError()};
  });
  assert.equal(result.initial,false);
  assert.equal(result.calls,1);
  assert.ok(result.lit>500,JSON.stringify(result));
  assert.ok(Math.min(result.left,result.right)>Math.max(result.gap,result.far)+5,JSON.stringify(result));
  assert.deepEqual(result.levels,[[true,false],[true,false],[false,true],[false,true]]);
  assert.equal(result.error,0);
});

test('light follows the selected chassis and clips to walls and known building footprints',async t=>{
  const page=await game(t,800,450);
  const result=await page.evaluate(()=>{
    document.querySelector('input[value=commander]').checked=true;
    startGame();
    applyGraphics('high','cycle');
    state.paused=true;
    const driver=squad.units[1];
    selectSquad([driver]);
    driver.mesh.position.set(2,0,-1);
    driver.mesh.rotation.y=Math.PI/2;
    driver.mesh.userData.chassis.rotation.x=.04;
    driver.turretMesh.rotation.y=.84;
    updateDayCycle(59);
    fieldLighting.prepare(camera);
    const mesh=scene.getObjectByName('Field lighting');
    const {position,profile}=mesh.geometry.attributes;
    function farthest(){
      fieldLighting.prepare(camera);
      let max=-Infinity;
      for(let i=0;i<mesh.geometry.drawRange.count;i++){
        max=Math.max(max,position.getX(mesh.geometry.index.getX(i)));
      }
      return max;
    }
    const lamps=driver.mesh.userData.chassis.children.filter(part=>part.material===headlightGlow);
    const anchors=lamps.map(lamp=>{
      const expected=lamp.getWorldPosition(new THREE.Vector3());
      for(let i=0;i<position.count;i++){
        const distance=new THREE.Vector3().fromBufferAttribute(position,i).distanceTo(expected);
        if(profile.getW(i)===1 && distance<1e-5)return true;
      }
      return false;
    });
    const dusk=profile.getZ(0);
    updateDayCycle(93);
    const clear=farthest(),night=profile.getZ(0);
    const wall={kind:'wall',x:6,z:0,hw:.5,hd:15,alive:true,block:true};
    obstacles.push(wall);
    const blocked=farthest();
    wall.alive=false;
    const opened=farthest();
    state.duel=true;
    rival.buildings.push({kind:'rival',x:6,z:0,hw:1,hd:12,alive:true,known:false});
    const unknown=farthest();
    rival.buildings.at(-1).known=true;
    const structure=farthest();
    rival.buildings.pop();
    state.duel=false;
    updateDayCycle(0);
    fieldLighting.prepare(camera);
    return {anchors,dusk,night,clear,blocked,opened,unknown,structure,daylight:mesh.visible};
  });
  assert.deepEqual(result.anchors,[true,true]);
  assert.ok(result.dusk>0 && result.dusk<result.night);
  assert.ok(result.clear>6 && result.blocked<=5.5 && result.structure<=5,JSON.stringify(result));
  assert.equal(result.opened,result.clear);
  assert.equal(result.unknown,result.clear);
  assert.equal(result.daylight,false);
});

test('explosion light shares the particle clock, respects cover and reuses bounded buffers',async t=>{
  const page=await game(t,800,450);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const result=await page.evaluate(()=>{
    document.querySelector('input[value=commander]').checked=true;
    startGame();
    applyGraphics('high','clear');
    state.paused=true;
    blastLight(1,4,9);
    fieldLighting.prepare(camera);
    const mesh=scene.getObjectByName('Field lighting');
    const {geometry}=mesh,{position,profile}=geometry.attributes;
    const center=[position.getX(0),position.getZ(0)],start=profile.getZ(0);
    fieldLighting.prepare(camera);
    const paused=profile.getZ(0);
    updateParticles(.14);
    fieldLighting.prepare(camera);
    const half=profile.getZ(0);
    updateParticles(.15);
    fieldLighting.prepare(camera);
    const expired=!mesh.visible;
    blastLight(ARENA-4,ARENA-4,11);
    fieldLighting.prepare(camera);
    const hidden=!mesh.visible;
    clearEffects();
    applyGraphics('high','night');
    for(let i=0;i<50;i++){
      blastLight(1,4,10);
      fieldLighting.prepare(camera);
    }
    const full=geometry.drawRange.count===geometry.index.count;
    renderView(camera);
    const shared=mesh.geometry===geometry && position===mesh.geometry.attributes.position;
    startGame();
    const reset=!mesh.visible && !mesh.geometry.drawRange.count;
    applyGraphics('high','clear');
    state.paused=true;
    settings.reducedShake=true;
    blastLight(0,4,10);
    fieldLighting.prepare(camera);
    return {center,start,paused,half,expired,hidden,full,shared,reset,reduced:!mesh.visible};
  });
  assert.deepEqual(result.center,[1,4]);
  assert.equal(result.paused,result.start);
  assert.ok(result.half>0 && result.half<result.start);
  for(const key of ['expired','hidden','full','shared','reset','reduced'])assert.equal(result[key],true,key);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.evaluate(()=>{
    settings.reducedShake=false;
    fieldLighting.prepare(camera);
    return scene.getObjectByName('Field lighting').visible;
  }),false);
});
