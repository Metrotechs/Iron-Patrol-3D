'use strict';
const {test,assert,game}=require('./browser.cjs');

test('Redwing variants share their own batches, preserve friendly finishes and release their resources',async t=>{
  const p=await game(t);
  const errors=await p.evaluate(()=>{
    const issues=[],stage=new THREE.Scene(),view=new THREE.PerspectiveCamera(45,1,.1,100);
    stage.add(new THREE.HemisphereLight());
    view.position.set(0,16,12);view.lookAt(0,2,0);
    const memory=()=>[renderer.info.memory.geometries,renderer.info.memory.textures].join(',');
    const hull=mesh=>mesh.getObjectByName('Hull').children.find(n=>n.isMesh);
    for(const type of ['hq','extractor','plant','factory','sentry']){
      const ally=baseArt.create(type);
      stage.add(ally);renderer.render(stage,view);
      const baseline=memory(),paint=hull(ally).geometry.attributes.color.array.slice();
      ally.visible=false;
      const make=()=>{
        const b={mesh:baseArt.create(type,rivalArt),type};
        rivalArt.decorate(b);
        stage.add(b.mesh);
        return b;
      };
      const first=make(),second=make();
      const geometry=hull(first.mesh).geometry;
      if(geometry===hull(ally).geometry || geometry!==hull(second.mesh).geometry)issues.push([type,'batch ownership']);
      if(!geometry.attributes.color.array.some((value,i)=>value!==paint[i]))issues.push([type,'identical paint']);
      baseArt.update(first.mesh,.4,false,1,false);
      baseArt.update(second.mesh,1,true,1,true);
      const bounds=new THREE.Box3().setFromObject(second.mesh.getObjectByName('Hull'));
      const size=strategy.plans[type].size;
      if(bounds.max.x>size/2+.05 || bounds.max.z>size/2+.05 ||
         bounds.min.x<-size/2-.05 || bounds.min.z<-size/2-.05)issues.push([type,'footprint']);
      renderer.render(stage,view);
      let disposed=0;
      geometry.addEventListener('dispose',()=>disposed++);
      rivalArt.release(first);baseArt.dispose(first.mesh);
      if(disposed)issues.push([type,'early disposal']);
      renderer.render(stage,view);
      if(renderer.info.render.calls>6)issues.push([type,'draw budget',renderer.info.render.calls]);
      rivalArt.release(second);baseArt.dispose(second.mesh);
      ally.visible=true;
      renderer.render(stage,view);
      if(disposed!==1 || memory()!==baseline)issues.push([type,'release',disposed,baseline,memory()]);
      if(hull(ally).geometry.attributes.color.array.some((v,i)=>v!==paint[i]))issues.push([type,'altered friendly paint']);
      baseArt.dispose(ally);
    }
    if(renderer.getContext().getError())issues.push('WebGL');
    return issues;
  });
  assert.deepEqual(errors,[]);
});

test('The Redwing pennant stays on its mast, respects reduced motion and detaches once',async t=>{
  const p=await game(t);
  for(const motion of ['no-preference','reduce']){
    await p.emulateMedia({reducedMotion:motion});
    const result=await p.evaluate(()=>{
      const b={type:'hq',mesh:baseArt.create('hq',rivalArt)};
      rivalArt.decorate(b);
      rivalArt.decorate(b);
      const flag=b.mesh.getObjectByName('Redwing standard');
      const {position,uv}=flag.geometry.attributes,initial=position.array.slice();
      rivalArt.update(b,.5);
      let pinned=true;
      for(let i=0;i<position.count;i++)if(uv.getX(i)===0){
        for(let j=0;j<3;j++)if(initial[3*i+j]!==position.array[3*i+j])pinned=false;
      }
      const moved=initial.some((v,i)=>position.array[i]!==v);
      const released=[];
      for(const asset of [flag.geometry,flag.material,flag.material.map]){
        asset.addEventListener('dispose',()=>released.push(asset.type));
      }
      rivalArt.release(b);rivalArt.release(b);
      const detached=!b.mesh.getObjectByName('Redwing standard');
      baseArt.dispose(b.mesh);
      return [pinned,moved,detached,released.length];
    });
    assert.deepEqual(result,[true,motion==='no-preference',true,3]);
  }
});
