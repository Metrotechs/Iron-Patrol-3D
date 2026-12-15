'use strict';
const {test,assert,game}=require('./browser.cjs');

test('base models share batches, preserve each footprint and release the last instance',async t=>{
  const p=await game(t);
  const problems=await p.evaluate(()=>{
    const sample=new THREE.Scene(),issues=[];
    sample.add(new THREE.HemisphereLight());
    const view=new THREE.PerspectiveCamera(50,1,.1,100);
    view.position.set(0,17,13);view.lookAt(0,1,0);
    const baseline=renderer.info.memory.geometries;
    const parts=m=>{
      const list=[];
      m.traverse(p=>{if(p.isMesh)list.push(p);});
      return list;
    };
    for(const kind of [...Object.keys(strategy.plans),'ore','builder']){
      const a=baseArt.create(kind),b=baseArt.create(kind);
      sample.add(a,b);
      const partsA=parts(a),partsB=parts(b);
      const released=new Set();
      for(const [i,part] of partsA.entries()){
        if(part.geometry!==partsB[i].geometry || part.material!==partsB[i].material)issues.push([kind,'unshared']);
        part.geometry.addEventListener('dispose',()=>released.add(part.geometry));
      }
      baseArt.update(a,.5,false,1,false,0);
      baseArt.update(b,1,true,1,true,0);
      if(strategy.plans[kind]){
        const body=b.getObjectByName('Hull');
        const {x,z}=new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3());
        const width=strategy.plans[kind].size;
        if(Math.abs(x-width)>.1 || Math.abs(z-width)>.1)issues.push([kind,x,z,width]);
        if(!a.getObjectByName('Gantry').visible || b.getObjectByName('Gantry').visible)issues.push([kind,'progress']);
      }
      renderer.render(sample,view);
      baseArt.dispose(a);
      if(a.parent || released.size)issues.push([kind,'early release']);
      renderer.render(sample,view);
      if(renderer.info.render.calls>6)issues.push([kind,'draw count']);
      baseArt.dispose(b);
      if(b.parent || released.size!==partsB.length)issues.push([kind,'dangling part']);
      if(renderer.info.memory.geometries!==baseline)issues.push([kind,'geometry leak']);
    }
    if(renderer.getContext().getError())issues.push('WebGL');
    return issues;
  });
  assert.deepEqual(problems,[]);
});

test('factory and laboratory machinery run only during powered work',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    const rows=[];
    for(const kind of ['factory','lab']){
      const a=baseArt.create(kind),b=baseArt.create(kind);
      const rotor=a.getObjectByName('Rotor'),scanner=a.getObjectByName('Scanner');
      const tick=(t,powered,working,progress=1)=>{
        baseArt.update(a,progress,powered,t,working);
        return rotor.rotation.y;
      };
      const initial=tick(0,true,false);
      const building=tick(.5,true,true,.6);
      const idle=tick(1,true,false);
      const busy=tick(1.25,true,true);
      const beam=kind==='factory'?scanner.visible:!scanner;
      const stopped=tick(2,false,true);
      const dark=!scanner?.visible;
      const restart=tick(2.25,true,true);
      rows.push([initial===building,initial===idle,busy!==idle,beam,
        stopped===busy,dark,restart!==busy,b.getObjectByName('Rotor').rotation.y===0]);
      baseArt.dispose(a);baseArt.dispose(b);
    }
    return rows;
  });
  assert.deepEqual(result,Array.from({length:2},()=>Array(8).fill(true)));
});

test('Scout and Guardian detailing is batched and released with the unit',async t=>{
  const p=await game(t);
  const problems=await p.evaluate(()=>{
    const issues=[],stage=new THREE.Scene();
    stage.add(new THREE.HemisphereLight());
    const view=new THREE.PerspectiveCamera(45,1,.1,50);
    view.position.set(3,6,5);view.lookAt(0,.8,0);
    const baseline=renderer.info.memory.geometries;
    for(const asset of [headlight.geometry,headlight.material]){
      asset.addEventListener('dispose',()=>issues.push('disposed a shared headlight resource'));
    }
    for(const kind of ['patrol','scout','guardian']){
      const unit=createPatrolUnit(4,0,0,kind);
      spawnPlayer(unit);
      stage.add(unit.mesh);
      renderer.render(stage,view);
      const before=renderer.info.render.calls;
      fitPatrolModel(unit);
      renderer.render(stage,view);
      const extra=renderer.info.render.calls-before;
      if(kind==='patrol'?extra!==0:extra<1 || extra>4)issues.push([kind,'extra draws',extra]);
      stage.remove(unit.mesh);
      disposePatrolModel(unit);
      if(renderer.info.memory.geometries!==baseline)issues.push([kind,'geometry leak']);
    }
    if(renderer.getContext().getError())issues.push('WebGL');
    return issues;
  });
  assert.deepEqual(problems,[]);
});

test('crane tool follows the articulated boom and a structure loss clears its effects',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    const m=baseArt.create('builder');
    m.position.set(-19,0,21);
    const tip=new THREE.Vector3();
    baseArt.update(m,1,true,1,false,Math.PI/2);
    const folded=baseArt.tip(m,tip).clone();
    baseArt.update(m,1,true,2,true,Math.PI/2);
    const extended=baseArt.tip(m,tip).clone();
    baseArt.dispose(m);
    baseArt.destroy(0,0,'plant');
    const blast=particles.length>0 && fragments.length>0 && traces.burns.some(m=>m.visible);
    clearEffects();
    return [extended.x>folded.x+1,Math.abs(extended.z-21)<.01,extended.y>0 && extended.y<folded.y,
      blast,particles.length,fragments.length,traces.burns.some(m=>m.visible)];
  });
  assert.deepEqual(result,[true,true,true,true,0,0,false]);
});
