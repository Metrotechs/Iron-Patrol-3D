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

test('Scouting comes from living units, never the camera, and remembers only terrain',async t=>{
  const p=await commander(t);
  const result=await p.evaluate(()=>{
    const memory=scene.getObjectByName('Exploration').material.uniforms.memory.value;
    const alpha=z=>memory.image.getContext('2d').getImageData(2*ARENA,2*(z+ARENA),1,1).data[3];
    const behind=spawnEnemy(1,'standard',{x:21,z:0});
    const ahead=spawnEnemy(1,'standard',{x:0,z:12});
    const far=spawnEnemy(5,'elite',{x:0,z:-68});
    dropPickup(0,-64);
    showCue('Contact',far,10);
    function read(){
      state.time+=.2;updateHUD();drawMinimap();
      return [behind.mesh.visible,ahead.mesh.visible,far.mesh.visible,pickups[0].mesh.visible,
        !elitePanel.hidden,!entryCue.hidden,alpha(-68)];
    }
    const start=read();
    centerCommand(0,-68);updateCommandCamera(0,true);
    const pan=read();
    // Compare the contact's center pixel with and without its marker.
    // Whole-canvas snapshots include small differences in grid antialiasing.
    function hasMarker(){
      const pixel=()=>mm.getImageData(75,Math.floor(75+far.z*150/(ARENA*2+8)),1,1).data;
      const before=pixel();
      far.x=10;drawMinimap();
      const after=pixel();
      far.x=0;
      return before.some((v,i)=>Math.abs(v-after[i])>32);
    }
    const hiddenMarker=hasMarker();
    const scout=squad.units[2];
    scout.pos.set(0,0,-60);
    const revealed=read();
    const visibleMarker=hasMarker();
    scout.alive=false;loseUnit(scout);
    const lost=read();
    startGame();
    return [start,pan,hiddenMarker,visibleMarker,revealed,lost,alpha(-68),alpha(0)];
  });
  const hidden=[false,true,false,false,false,false,0];
  assert.deepEqual(result,[hidden,hidden,false,true,[false,true,true,true,true,true,255],
    [false,true,false,false,false,false,255],0,255]);
});

test('Exploration uploads pause when stationary, throttle while moving and release in Classic',async t=>{
  const p=await commander(t);
  const data=await p.evaluate(()=>{
    const layer=scene.getObjectByName('Exploration');
    const tex=layer.material.uniforms.memory.value;
    let released=0;
    for(const obj of [tex,layer.material,layer.geometry])obj.addEventListener('dispose',()=>released++);
    const initial=tex.version;
    for(let i=0;i<180;i++){
      state.time+=1/60;recon.update();
    }
    const still=tex.version-initial;
    for(let i=0;i<60;i++){
      squad.units[1].pos.z-=.18;
      state.time+=1/60;recon.update();
    }
    const moving=tex.version-initial;
    spawnEnemy(1,'standard',{x:0,z:-50});
    document.querySelector('input[value=classic]').checked=true;startGame();
    const contact=spawnEnemy(1,'standard',{x:0,z:-50});
    return [still,moving,released,!!scene.getObjectByName('Exploration'),ARENA,contact.mesh.visible];
  });
  assert.equal(data[0],0);
  assert.ok(data[1]>=8 && data[1]<=10);
  assert.deepEqual(data.slice(2),[3,false,55,true]);
});

test('Camera changes preserve weather and shared sight across all graphics presets',async t=>{
  const p=await commander(t);
  const failures=await p.evaluate(()=>{
    const failures=[];
    const layer=scene.getObjectByName('Exploration');
    const contact=spawnEnemy(1,'standard',{x:0,z:47});
    for(const [quality,weather] of [['low','dust'],['medium','snow'],['high','rain'],['ultra','night']]){
      applyGraphics(quality,weather);
      const {near,far}=scene.fog;
      function check(mode,overhead){
        updateHUD();renderView(camera);
        if(contact.mesh.visible || layer.visible!==overhead || near!==scene.fog.near ||
           far!==scene.fog.far || renderer.getContext().getError())failures.push([quality,mode]);
      }
      camera.position.y=72;check('command',true);
      takeControl(player);
      for(const mode of cameraModes){
        setCameraMode(mode);resetCamera();
        check(mode,mode==='overhead' || mode==='action');
      }
      toggleCommand();
    }
    return failures;
  });
  assert.deepEqual(failures,[]);
});

test('A long perimeter patrol still brings a trailing contact within sight and defense range',async t=>{
  const p=await commander(t);
  const stats=await p.evaluate(()=>{
    const dt=1/30;
    for(const unit of squad.units)unit.pos.z-=67;
    const contact=spawnEnemy(2,'standard',{x:-65,z:-65});
    contact.speed=3.5;contact.cd=999;
    const stops=[[0,-67],[66,-65],[67,0],[67,66],[0,67],[-67,65],[-67,0],[-67,-67]];
    let spotted=false,approached=false,earlyMax=0;
    for(let i=0;i<stops.length*420;i++){
      if(i%420===0)orderSquad(...stops[(1+i/420)%stops.length]);
      state.time+=dt;
      updateSquad(dt);updateEnemies(dt);recon.update();
      if(i<12*30)earlyMax=Math.max(earlyMax,contact.vel.length());
      if(contact.mesh.visible)spotted=true;
      if(squad.units.some(u=>Math.hypot(u.pos.x-contact.x,u.pos.z-contact.z)<20 &&
        !losBlocked(u.pos.x,u.pos.z,contact.x,contact.z))){
        approached=true;
        updateEnemies(dt);
        break;
      }
    }
    return [spotted,approached,earlyMax<=3.501,contact.travelT===0];
  });
  assert.deepEqual(stats,[true,true,true,true]);
});
