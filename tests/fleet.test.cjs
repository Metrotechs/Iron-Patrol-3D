'use strict';
const {test,assert,game}=require('./browser.cjs');

async function frontline(t){
  const page=await game(t);
  await page.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    document.getElementById('frontline').checked=true;
    Math.random=randomFor(17);
    state.seed=42;
    startGame();
    waveDelayT=999;
    statsControl.checked=true;
    if(!state.large)throw Error('Frontline not enabled');
  });
  return page;
}

test('48 visible tanks issue fewer draws and triangles in the same tactical view',async t=>{
  const page=await frontline(t);
  const result=await page.evaluate(()=>{
    // Fixed formations exercise all six render types independent of map cover.
    applyGraphics('high','clear');
    centerCommand(0,0,38);
    updateCommandCamera(0,true);
    for(let i=0;i<24;i++){
      const x=(i%8-3.5)*4,z=(Math.floor(i/8)+1)*4;
      if(i>=squad.units.length){
        const u=createPatrolUnit(i+1,x,z,['patrol','scout','guardian'][i%3]);
        spawnPlayer(u);fitPatrolModel(u);
        for(const part of u.mesh.children)if(part.userData.isMarker)part.visible=false;
        squad.units.push(u);
      }
      const unit=squad.units[i];
      unit.pos.set(x,0,z);
      unit.mesh.position.copy(unit.pos);
      spawnEnemy(2,['standard','heavy','rival'][i%3],{x,z:-z}).mesh.visible=true;
    }
    syncCommandControls();
    const snapshot=view=>{
      renderView(view);
      const {calls,triangles}=renderer.info.render;
      return {calls,triangles};
    };
    const optimized=snapshot(camera);
    const group=scene.getObjectByName('Distant vehicles');
    const contacts=group.children[0].count;
    // Only the live camera batches. The clone sees the same active fog,
    // meshes and light, with no simulation step between the two renders.
    const full=snapshot(camera.clone());
    return {optimized,full,contacts,error:renderer.getContext().getError()};
  });
  t.diagnostic(JSON.stringify(result));
  assert.equal(result.contacts,48);
  assert.ok(result.optimized.calls<result.full.calls*.5);
  assert.ok(result.optimized.triangles<result.full.triangles*.7);
  assert.equal(result.error,0);
});

test('distant hulls and turrets track aim, respect fog, and restore detail for drivers',async t=>{
  const page=await frontline(t);
  const result=await page.evaluate(()=>{
    const [unit]=squad.units;
    unit.h=.74;unit.aimH=2.1;
    unit.pos.set(2,0,4);
    syncVehicle(unit,1/30);
    const enemy=spawnEnemy(4,'heavy',{x:-5,z:-6});
    enemy.mesh.visible=true;
    centerCommand(0,0,45);
    updateCommandCamera(0,true);
    renderView(camera);
    const group=scene.getObjectByName('Distant vehicles');
    const matches=expected=>group.children.some(m=>{
      const actual=new THREE.Matrix4();
      if(!m.count)return false;
      m.getMatrixAt(0,actual);
      return actual.elements.every((n,i)=>Math.abs(n-expected.elements[i])<.0001);
    });
    const first=matches(unit.mesh.userData.chassis.matrixWorld) && matches(unit.turretMesh.matrixWorld);
    const seen=group.children[0].count;
    unit.pos.x+=3;
    unit.aimH+=.93;
    unit.vel.z=4;
    const belt=unit.mesh.userData.tracks.instanceMatrix;
    const version=belt.version;
    syncVehicle(unit,1/30);
    enemy.mesh.visible=false;
    renderView(camera);
    const moved=matches(unit.mesh.userData.chassis.matrixWorld) && matches(unit.turretMesh.matrixWorld);
    const hidden=!enemy.mesh.visible && unit.mesh.visible && !group.visible && group.children[0].count===seen-1;
    const reduced=unit.mesh.userData.compact && belt.version===version;
    centerCommand(-65,50,45);
    updateCommandCamera(0,true);
    renderView(camera);
    const culled=group.children.every(m=>!m.visible && m.count===0);
    centerCommand(unit.pos.x,unit.pos.z,19);
    updateCommandCamera(0,true);
    renderView(camera);
    const close=!unit.mesh.userData.compact;
    const mesh=unit.mesh;
    takeControl(unit);
    renderView(camera);
    const near=unit.mesh===mesh && !mesh.userData.compact && belt.version>version;
    return {first,moved,hidden,reduced,culled,close,near,error:renderer.getContext().getError()};
  });
  assert.deepEqual(result,{first:true,moved:true,hidden:true,reduced:true,culled:true,close:true,near:true,error:0});
});

test('shared batches are released on restart without disposing persistent vehicle materials',async t=>{
  const page=await frontline(t);
  const result=await page.evaluate(()=>{
    let released=0,total=0,shared=0;
    finishMap.addEventListener('dispose',()=>shared++);
    for(let i=0;i<3;i++){
      renderView(camera);
      const group=scene.getObjectByName('Distant vehicles');
      function watch(m){
        total++;
        m.addEventListener('dispose',()=>released++);
      }
      for(const m of group.children)watch(m);
      for(let w=2;w<=6;w++){
        unlockNextWeapon(w);
        renderView(camera);
        watch(group.children.at(-1));
      }
      startGame();
    }
    returnToMenu();
    drawMenu();
    return {released,total,shared,retained:!!scene.getObjectByName('Distant vehicles'),
      visible:player.mesh.visible,compact:!!player.mesh.userData.compact,error:renderer.getContext().getError()};
  });
  assert.ok(result.total>0);
  assert.equal(result.released,result.total);
  assert.equal(result.shared,0);
  assert.ok(!result.retained && result.visible && !result.compact);
  assert.equal(result.error,0);
});
