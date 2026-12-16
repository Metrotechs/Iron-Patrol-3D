'use strict';
const {test,assert,game}=require('./browser.cjs');

test('All 27 design previews are distinct, transparent and release the shared renderer',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    const image=document.createElement('canvas');
    const before=()=>[renderer.info.memory.geometries,renderer.info.memory.textures,
      renderer.getClearColor(new THREE.Color()).getHex(),renderer.getClearAlpha(),renderer.getRenderTarget()===null,
      scene.children.length,player.hp,state.time];
    drawMenu();
    const saved=before(),checksums=new Set();
    let shared=0;
    for(const asset of [headlight.geometry,headlight.material,finishMap]){
      asset.addEventListener('dispose',()=>shared++);
    }
    for(const hull of hulls){
      for(const drive of Object.keys(drives))for(const kit of Object.keys(kits)){
        const id=blueprintId(hull,drive,kit);
        designArt.show(image,id);
        const {width:w,height:h}=image;
        const {data}=image.getContext('2d').getImageData(0,0,w,h);
        let opaque=0,hash=0;
        for(let i=0;i<w*h;i++){
          if(data[i*4+3]<240)continue;
          const x=i%w,y=Math.floor(i/w);
          if(x===0 || x===w-1 || y===0 || y===h-1)throw Error('Clipped '+id);
          opaque++;
          hash=Math.imul(hash,31)+data[i*4]+data[i*4+1]+data[i*4+2];
        }
        if(opaque<w*h*.15 || data[3]!==0)throw Error('Empty or opaque preview '+id);
        checksums.add(hash);
      }
      designArt.hide();
      drawMenu();
      if(JSON.stringify(saved)!==JSON.stringify(before()))throw Error('Renderer state changed '+hull);
    }
    return {designs:checksums.size,shared,error:renderer.getContext().getError()};
  });
  assert.deepEqual(result,{designs:27,shared:0,error:0});
});

test('Frontline batches different designs by part, team and moving parent',async t=>{
  const p=await game(t);
  const comparison=await p.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    document.getElementById('frontline').checked=true;
    state.seed=42;
    startGame();
    statsControl.checked=true;
    centerCommand(0,0,38);
    updateCommandCamera(0,true);
    const ids=Object.keys(patrolModels).filter(id=>patrolModels[id].hull);
    for(const [i,id] of ids.entries()){
      const x=(i%8-3.5)*4,z=(Math.floor(i/8)+1)*4;
      if(i>=squad.units.length){
        const unit=createPatrolUnit(i+1,x,z,id);
        spawnPlayer(unit);
        squad.units.push(unit);
      }
      const u=squad.units[i];
      u.modelType=id;
      u.pos.set(x,0,z);
      u.h=.05*i;
      u.aimH=.1*i;
      fitPatrolModel(u);
      syncVehicle(u,1/30);
      const e=spawnEnemy(1,patrolModels[id].hull==='guardian'?'heavy':'standard',{x,z:-z});
      e.modelType=id;
      fitRivalModel(e);
      e.mesh.visible=true;
    }
    syncCommandControls();
    const frame=view=>{
      renderView(view);
      const {calls,triangles}=renderer.info.render;
      return {calls,triangles};
    };
    const optimized=frame(camera);
    const group=scene.getObjectByName('Distant vehicles');
    const contacts=group.children[0].count;
    // Nine designs share each part per side. Each part uses two draws,
    // one for painted panels and one for the lights.
    const parts=group.children.filter(m=>m.count===9);
    const matches=matrix=>{
      const pose=new THREE.Matrix4();
      return parts.some(m=>{
        for(let i=0;i<m.count;i++){
          m.getMatrixAt(i,pose);
          if(pose.elements.every((v,j)=>Math.abs(v-matrix.elements[j])<.0001))return true;
        }
        return false;
      });
    };
    const u=squad.units.find(u=>u.modelType===blueprintId('scout','sprint','mender'));
    const e=enemies.find(e=>e.modelType===blueprintId('guardian','bulwark','beacon'));
    const aligned=[u.mesh.userData.chassis,u.turretMesh,e.mesh.userData.chassis,e.turret]
      .every(m=>matches(m.matrixWorld));
    const full=frame(camera.clone());
    return {optimized,full,contacts,batches:parts.length,aligned,error:renderer.getContext().getError()};
  });
  t.diagnostic(JSON.stringify(comparison));
  assert.equal(comparison.contacts,48);
  assert.equal(comparison.batches,16);
  assert.equal(comparison.aligned,true);
  assert.ok(comparison.optimized.calls<comparison.full.calls*.5);
  assert.ok(comparison.optimized.triangles<comparison.full.triangles*.7);
  assert.equal(comparison.error,0);
});

test('Reusing an opponent model clears old mounts before a stock vehicle returns',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    startGame();
    const e=spawnEnemy(1,'standard',{x:0,z:-5});
    const mesh=e.mesh,parts=()=>[mesh.userData.chassis.children.length,e.turret.children.length];
    const original=parts();
    e.modelType=blueprintId('scout','sprint','beacon');
    fitRivalModel(e);
    let released=0;
    for(const g of mesh.userData.rivalTrim)for(const m of g.children){
      m.geometry.addEventListener('dispose',()=>released++);
    }
    enemies.splice(enemies.indexOf(e),1);
    recycleEnemyModel(e);
    const next=spawnEnemy(1,'standard',{x:0,z:5});
    next.modelType='patrol';
    fitRivalModel(next);
    return {same:mesh===next.mesh,released,restored:!mesh.userData.rivalTrim &&
      mesh.userData.chassis.children.length===original[0] && next.turret.children.length===original[1]};
  });
  assert.deepEqual(result,{same:true,released:4,restored:true});
});
