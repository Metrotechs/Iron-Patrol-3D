'use strict';
const {test,assert,game}=require('./browser.cjs');

test('Iron Dawn pads share geometry, charge independently and release each GPU resource once',async t=>{
  const p=await game(t);
  const counts=await p.evaluate(()=>{
    const stage=new THREE.Scene(),view=new THREE.PerspectiveCamera(45,1,.1,130);
    view.position.set(0,44,12);
    view.lookAt(0,0,0);
    stage.add(new THREE.HemisphereLight());
    const memory=()=>[renderer.info.memory.geometries,renderer.info.memory.textures].join(',');
    drawMenu();
    const baseline=memory(),results=[];
    let shared=0;
    finishMap.addEventListener('dispose',()=>shared++);
    for(const index of [0,1,0,1]){
      const points=[{x:-8,z:0,active:true,progress:.5},{x:8,z:0,active:false,progress:0}];
      if(!index)points.push({x:0,z:11,active:false,progress:0});
      dawnArt.create(points,index);
      const pads=scene.getObjectByName('Iron Dawn objectives');
      const [a,b]=pads.children;
      const name=index?'Power tower':'Rescue snowcat';
      const rig=group=>group.getObjectByName(name);
      if(rig(a).children[0].geometry!==rig(b).children[0].geometry)throw Error('Unshared hull');
      if(!index && !pads.getObjectByName('Extraction gate'))throw Error('Missing extraction pad');
      const lights=station=>rig(station).children.find(m=>m.material.isMeshBasicMaterial).material;
      const idle=lights(b).color.clone(),live=lights(a).color.clone();
      if(idle.equals(live))throw Error('Inactive pad lit');
      const charge=a.getObjectByName('Charge'),empty=b.getObjectByName('Charge');
      if(empty.visible || charge.geometry.drawRange.count*2!==charge.geometry.index.count)
        throw Error('Incorrect progress arc');
      const assets=new Set();
      pads.traverse(m=>{
        if(!m.isMesh)return;
        assets.add(m.geometry);
        assets.add(m.material);
        for(const map of [m.material.map,m.material.emissiveMap])if(map && map!==finishMap)assets.add(map);
      });
      for(const asset of assets)asset.addEventListener('dispose',()=>{
        if(!assets.delete(asset))throw Error('Released twice');
      });
      points[0].progress=1;
      points[0].active=false;
      points[1].active=true;
      points[1].progress=.25;
      if(points[2])points[2].progress=1;
      dawnArt.update(.1);
      if(lights(a).color.equals(live) || lights(a).color.equals(lights(b).color) ||
        lights(b).color.equals(idle) || charge.geometry.drawRange.count!==charge.geometry.index.count)
        throw Error('Completion not indicated');
      if(index && !(a.getObjectByName('Induction coil').position.y>b.getObjectByName('Induction coil').position.y))
        throw Error('Coil did not follow progress');
      stage.add(pads);
      renderer.render(stage,view);
      results.push(renderer.info.render.calls);
      dawnArt.clear();dawnArt.clear();
      renderer.render(stage,view);
      if(pads.parent || assets.size || shared || memory()!==baseline || renderer.getContext().getError())
        throw Error('Objective cleanup failed');
    }
    return results;
  });
  assert.deepEqual(counts,[12,10,12,10]);
});

test('Tower animations respect motion preferences while progress remains live',async t=>{
  const p=await game(t,844,390,true);
  for(const motion of ['no-preference','reduce']){
    await p.emulateMedia({reducedMotion:motion});
    const result=await p.evaluate(()=>{
      const a={x:0,z:0,active:true,progress:.2};
      dawnArt.create([a,{...a,x:20}],1);
      const coil=scene.getObjectByName('Induction coil');
      const angle=coil.rotation.z,y=coil.position.y;
      dawnArt.update(.1);
      const moved=coil.rotation.z!==angle;
      const before=coil.rotation.z;
      settings.reducedShake=true;
      a.progress=.7;
      dawnArt.update(.1);
      settings.reducedShake=false;
      dawnArt.clear();
      return [moved,coil.position.y>y,coil.rotation.z===before];
    });
    assert.deepEqual(result,[motion==='no-preference',true,true]);
  }
});
