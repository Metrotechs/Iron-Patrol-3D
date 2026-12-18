'use strict';
const {test,assert,game}=require('./browser.cjs');

test('each wheel follows uneven ground and resets with the links without moving the actor',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(()=>{
    state.seed=42;resetRun(false,false,'random');
    const root=player.mesh,d=root.userData;
    // Pick an open crest with curvature along a track, not a constant slope.
    let best=0;
    for(let z=-40;z<=40;z++)for(let x=-40;x<=40;x++){
      const h=landscape.at(x,z);
      const residual=Math.abs(2*h-landscape.at(x,z+1.1)-landscape.at(x,z-1.1));
      if(residual>best && openPoint(x,z,2)){
        best=residual;
        player.pos.set(x-1.08,0,z);
      }
    }
    root.position.copy(player.pos);root.rotation.set(0,0,0);
    const start=Array.from(d.tracks.instanceMatrix.array);
    landscape.prepare();
    const lifts=Array.from(d.lift);
    const aligned=d.wheels.every(w=>lifts.every((h,i)=>Math.abs(w.instanceMatrix.array[i*16+13]-.427-h)<1e-5));
    const pins=lifts.every((h,i)=>Math.abs(d.wheelTrim.instanceMatrix.array[i*128+13]-.427-h)<1e-5);
    const moved=start.some((v,i)=>Math.abs(v-d.tracks.instanceMatrix.array[i])>.001);
    landscape.restore();
    const stable=root.position.equals(player.pos) && player.pos.y===0;
    const version=d.tracks.instanceMatrix.version;
    landscape.prepare();landscape.restore();
    const cached=d.tracks.instanceMatrix.version===version;
    resetTreads(root);
    const reset=d.lift.every(h=>!h) && start.every((v,i)=>v===d.tracks.instanceMatrix.array[i]);
    return {spread:Math.max(...lifts)-Math.min(...lifts),aligned,pins,moved,stable,cached,reset};
  });
  assert.ok(result.spread>.005 && result.spread<=.134,JSON.stringify(result));
  for(const key of ['aligned','pins','moved','stable','cached','reset'])assert.ok(result[key],key);
});

test('all helicopter kits share canopies and rotor masks until the final release',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    const failures=[];
    for(const id of ['falcon','viper','titan','condor','red-viper','red-titan']){
      const a=baseArt.create('air-'+id),b=baseArt.create('air-'+id);
      for(const name of ['Canopy','Rotor sweep']){
        const part=a.getObjectByName(name),copy=b.getObjectByName(name);
        if(!part || part.geometry!==copy.geometry || part.material!==copy.material)failures.push(id+' / '+name);
      }
      const glass=a.getObjectByName('Canopy'),disc=a.getObjectByName('Rotor sweep');
      if(glass.material.roughness>.2 || disc.parent.name!=='Rotor' ||
        disc.material.depthWrite || !disc.material.transparent)failures.push(id+' / finish');
      let released=0;
      for(const resource of [glass.geometry,glass.material,disc.geometry,disc.material])
        resource.addEventListener('dispose',()=>released++);
      baseArt.dispose(a);
      if(released)failures.push(id+' / early release');
      baseArt.dispose(b);
      if(released!==4)failures.push(id+' / leaked');
    }
    return failures;
  });
  assert.deepEqual(result,[]);
});

test('flight view clears the overhead veil and preserves scouting, controls and weather fog',async t=>{
  const p=await game(t,844,390,true);
  await p.evaluate(()=>{
    document.querySelector('input[value=commander]').checked=true;
    state.seed=42;startGame();waveDelayT=999;
  });
  await p.tap('#tacticButton');await p.tap('#airOpen');await p.tap('[data-air=start]');
  await p.tap('[data-air=camera]');
  const checks=await p.evaluate(()=>{
    const f=airUI.following,fog=scene.fog,grid=scene.getObjectByName('Exploration');
    const e=spawnEnemy(1,'standard',{x:65,z:65});
    recon.update();
    const noContact=!e.mesh.visible && !recon.nearby(e.x,e.z);
    const frames=[];
    for(const q of ['low','medium','high','ultra']){
      applyGraphics(q,'night');
      const near=fog.near,far=fog.far;
      settings.reducedShake=false;
      airArt.pose(f,.04);airUI.cameraView();renderView(camera);
      frames.push(!grid.visible && noContact && !e.mesh.visible && f.trim.visible &&
        f.sweep.visible && f.beam.visible && fog.near===near && fog.far===far && !renderer.getContext().getError());
    }
    settings.reducedShake=true;airArt.pose(f,.01);
    frames.push(!f.sweep.visible);
    settings.reducedShake=false;
    camera.position.set(0,92,0);airArt.pose(f,.04);
    frames.push(!f.sweep.visible && !f.trim.visible && !f.shadow.visible);
    camera.position.set(0,16,0);f.y=3;airArt.pose(f,0);
    const low=f.shadow.material.opacity;
    f.y=10;airArt.pose(f,0);
    frames.push(f.shadow.visible && f.shadow.material.opacity<low);
    airUI.cancel();renderView(camera);
    frames.push(grid.visible && !airUI.following && !e.mesh.visible);
    return frames;
  });
  assert.deepEqual(checks,Array(8).fill(true));
});
