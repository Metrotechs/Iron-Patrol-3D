'use strict';
const {test,assert,game}=require('./browser.cjs');

test('All nine layouts keep pavement, spawn and collision footprints flat',async t=>{
  const p=await game(t,800,450);
  const summary=await p.evaluate(()=>{
    const peaks=[],sizes=new Set();
    document.querySelector('input[value=strategy]').checked=true;
    for(const [squad,base] of [[false,false],[true,false],[true,true]]){
      frontlineToggle.checked=base;
      for(const arena of ['depot','yard','random']){
        state.seed=42;resetRun(squad,base,arena);
        let highest=0;
        sizes.add(ARENA);
        for(let x=-ARENA;x<ARENA;x++)for(let z=-ARENA;z<ARENA;z++){
          const h=landscape.at(x,z);
          if(h<0 || h>.94 || !Number.isFinite(h))throw Error('Invalid grade');
          if((isPaved(x,z) || Math.hypot(x,z)<5) && h)throw Error('Raised paving or spawn');
          if(Math.abs(landscape.at(x+.5,z)-landscape.at(x-.5,z))>.14 ||
             Math.abs(landscape.at(x,z+.5)-landscape.at(x,z-.5))>.14)throw Error('Too steep');
          highest=Math.max(highest,h);
        }
        for(const o of obstacles)for(const a of [-1,0,1])for(const b of [-1,0,1]){
          if(landscape.at(o.x+a*o.hw,o.z+b*o.hd))throw Error('Raised footprint of '+o.kind);
        }
        peaks.push(highest);
      }
    }
    return [[...sizes],peaks];
  });
  assert.deepEqual(summary[0],[55,82,112]);
  assert.ok(summary[1].every((h,i)=>i<6?h>.27:h>.14 && h<.26));
});

test('The height sampler agrees with ray hits on both terrain triangles and repeats by seed',async t=>{
  const p=await game(t,800,450);
  const samples=await p.evaluate(()=>{
    const ray=new THREE.Raycaster();
    ray.ray.direction.set(0,-1,0);
    return [71,2001,71].map(seed=>{
      state.seed=seed;resetRun(false,false,'random');
      groundMesh.updateMatrixWorld(true);
      const heights=[];
      for(let i=-42;i<=42;i+=7)for(const side of [.21,1.63]){
        const x=i+side,z=26.35-i*.26+side;
        ray.ray.origin.set(x,4,z);
        const h=landscape.at(x,z);
        if(Math.abs(ray.intersectObject(groundMesh)[0].point.y-h)>1e-5)throw Error('Terrain gap');
        heights.push(h);
      }
      return heights;
    });
  });
  assert.deepEqual(samples[0],samples[2]);
  assert.notDeepEqual(samples[0],samples[1]);
});

test('A banked hull, heading arrow, shells and tracking camera follow a hill without changing simulation poses',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(()=>{
    state.seed=42;resetRun(false,false,'random');
    let best=0;
    for(let z=-40;z<=40;z++)for(let x=-40;x<=40;x++){
      const s=Math.abs(landscape.at(x,z+1)-landscape.at(x,z-1));
      if(s>best && landscape.at(x,z)>.21 && openPoint(x,z,2)){
        best=s;player.pos.set(x,0,z);
      }
    }
    const {x,z}=player.pos,h=landscape.at(x,z),root=player.mesh;
    root.position.copy(player.pos);
    root.rotation.set(0,.11,0);
    fireBullet(x,z,0,28,10,true);
    const bullet=bullets.at(-1);
    setCameraMode('action');resetCamera();
    const guide=root.getObjectByName('heading');
    const original=guide.position.clone();
    renderView(camera);
    const up=new THREE.Vector3().setFromMatrixColumn(root.matrixWorld,1);
    const tip=new THREE.Vector3().setFromMatrixPosition(guide.matrixWorld);
    const y=new THREE.Vector3().setFromMatrixPosition(root.matrixWorld).y;
    setCameraMode('trackside');resetCamera();
    const cameraHeight=cameraRig.ground;
    const atRest=()=>root.position.equals(player.pos) && player.pos.y===0 &&
      root.rotation.order==='XYZ' && root.rotation.y===.11 && root.rotation.x===0 &&
      root.rotation.z===0 && guide.position.equals(original);
    const ready=atRest();
    setCameraMode('overhead');resetCamera();
    const render=renderer.render;
    let failed=false;
    try{
      renderer.render=()=>{throw Error('Lost frame');};
      renderView(camera);
    }catch(e){failed=e.message==='Lost frame';}
    finally{renderer.render=render;}
    return [h>.21,Math.abs(y-h)<.12,Math.abs(up.z)>.04,
      tip.y>landscape.at(tip.x,tip.z),cameraHeight>0,cameraRig.ground===0,
      bullet.mesh.position.y===1+h,ready,failed && atRest(),renderer.getContext().getError()];
  });
  assert.deepEqual(result,[true,true,true,true,true,true,true,true,true,0]);
});

test('The same thumb or mouse movement keeps its aim when Chase and Trackside climb a hill',async t=>{
  const p=await game(t,844,390,true);
  await p.evaluate(()=>{
    state.seed=42;resetRun(false,false,'random');
    let peak=0;
    for(let x=-38;x<39;x++)for(let z=-38;z<39;z++){
      const y=landscape.at(x,z);
      if(y>peak && openPoint(x,z,2)){peak=y;player.pos.set(x,0,z);}
    }
    function targets(){
      const result=[];
      for(const angle of [-1.14,.73,2.15]){
        mouseAiming=false;aimStick.power=.72;aimStick.angle=angle;
        computeAim();
        result.push(aimPoint.clone());
      }
      aimStick.power=0;mouseAiming=true;
      for(const [x,y] of [[.22,-.45],[-.4,.11],[.17,.97]]){
        mouseNDC.set(x,y);computeAim();
        result.push(aimPoint.clone());
      }
      return result;
    }
    for(const mode of ['chase','trackside']){
      setCameraMode(mode);resetCamera();
      if(cameraRig.ground<.18)throw Error('Expected a hill in '+mode);
      const raised=targets();
      // Drop the camera vertically without changing the zoom or angle.
      camera.position.y-=cameraRig.ground;
      cameraRig.ground=0;camera.updateMatrixWorld();
      targets().forEach((v,i)=>{
        if(!(v.distanceTo(raised[i])<1e-7))throw Error(mode+' aim drift at '+i);
      });
    }
  });
});

test('Road shoulders and rail ballast leave the loading lanes and crossings clear',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    state.seed=42;resetRun(false,false,'depot');
    const paved=trailSurface(0,-23),depot=roads.shoulders.get(yardMap).length;
    resetRun(false,false,'yard');
    const clear=[trailSurface(46,0),trailSurface(46,-23),trailSurface(39,12)];
    applyGraphics('medium','storm');
    const wet=trailSurface(46,-23);
    applyGraphics('medium','snow');
    const winter=trailSurface(46,-23);
    renderView(camera);
    return [paved,depot>500,clear,wet,winter,roads.shoulders.get(railTextures.floor).length>500,
      scene.getObjectByName('Loose ballast').count>200,renderer.getContext().getError()];
  });
  assert.deepEqual(result,['pavement',true,['pavement','dirt','pavement'],'mud','snow',true,true,0]);
});

test('The grass draw follows the camera into the outer lanes and scales with the preset',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(()=>{
    state.seed=42;resetRun(false,false,'depot');
    const grass=scene.getObjectByName('Meadow grass');
    const gravel=scene.getObjectByName('Loose ballast');
    const scrub=scene.getObjectByName('Scrub and tree crowns');
    camera.position.set(39,2.9,-34);camera.lookAt(32,1.3,-40);
    const gl=renderer.getContext();
    function frame(){
      renderView(camera);
      const data=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    }
    applyGraphics('low','clear');renderView(camera);
    const small=[grass.count,gravel.count];
    applyGraphics('high','clear');
    const a=frame(),large=[grass.count,gravel.count];
    grass.visible=false;
    const b=frame();
    grass.visible=true;
    let changed=0;
    for(let i=1;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>5)changed++;
    return [small.every((v,i)=>v>0 && v<large[i]),scrub.count>500,
      large[0]<=grass.instanceMatrix.count,changed>100,gl.getError()];
  });
  assert.deepEqual(result,[true,true,true,true,0]);
});

test('Frontline keeps whole bushes and distributes Low ballast across outer roads and sidings',async t=>{
  const p=await game(t,844,390);
  await p.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    frontlineToggle.checked=true;
    applyGraphics('low','clear');
    const get=name=>scene.getObjectByName(name);
    const crowns=get('Scrub and tree crowns'),roots=get('Underbrush shade'),gravel=get('Loose ballast');
    for(const arena of ['depot','random','yard']){
      state.seed=42;resetRun(true,true,arena);
      renderView(camera);
      if(ARENA!==112 || !roots.count)throw Error('Expected Frontline vegetation');
      const p=new THREE.Matrix4(),q=new THREE.Matrix4();
      // Trees precede the shrubs. The fifth lobe is centred over the root.
      for(let i=1;i<=roots.count;i++){
        roots.getMatrixAt(roots.count-i,p);
        crowns.getMatrixAt(crowns.count-5*i+4,q);
        if(p.elements[12]!==q.elements[12] || p.elements[14]!==q.elements[14]){
          throw Error('Unpaired shrub at '+p.elements[12]+', '+p.elements[14]);
        }
      }
      if(arena==='random')continue;
      const covered=new Set();
      for(let i=0;i<gravel.count;i++){
        gravel.getMatrixAt(i,p);
        const x=p.elements[12],z=p.elements[14];
        if(arena==='depot'){
          if(Math.hypot(x,z)>90)covered.add(Math.sign(x)+','+Math.sign(z));
        }else if(Math.abs(z)>75){
          for(const line of extendedRails)if(Math.abs(x-line)<2.71){
            covered.add(line+','+Math.sign(z));
          }
        }
      }
      if(covered.size!==(arena==='depot'?4:12))throw Error('Missing outer gravel in '+arena);
    }
  });
});

test('Opposing trains, machinery and viaduct stay clear of every playable map size',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(()=>{
    state.seed=42;
    const find=name=>scene.getObjectByName(name);
    const east=find('Eastbound freight'),west=find('Westbound freight');
    const works=find('Industrial perimeter'),bridge=find('Viaduct');
    const matrix=new THREE.Matrix4();
    document.querySelector('input[value=strategy]').checked=true;
    for(const size of [55,82,112]){
      frontlineToggle.checked=size===112;
      resetRun(size>55,size===112,size===82?'yard':'depot');
      if(ARENA!==size)throw Error('Wrong size');
      camera.position.set(0,5,4);camera.lookAt(0,2,-32);camera.updateMatrixWorld();
      const oldRandom=Math.random;
      const before=obstacles.length;
      try{
        Math.random=()=>{throw Error('Simulation RNG used by scenery');};
        outskirts.prepare(camera);
        let prev;
        for(const t of [0,1,2,12,25,39,55,74,125]){
          weatherClock.value=t;freightLine.prepare(camera);
          if(t===1 && !(east.position.x>prev[0] && west.position.x<prev[1]))throw Error('Train stopped');
          prev=[east.position.x,west.position.x];
          for(const item of [east,west,...works.children]){
            const box=new THREE.Box3().setFromObject(item);
            if(box.max.x>=-size && box.min.x<=size && box.max.z>=-size && box.min.z<=size){
              throw Error('In bounds: '+item.name);
            }
          }
          if(!bridge.count || bridge.count>bridge.instanceMatrix.count)throw Error('Bad span count');
          for(let i=0;i<bridge.count;i++){
            bridge.getMatrixAt(i,matrix);
            if(Math.abs(matrix.elements[14])<=size+3)throw Error('Viaduct on battlefield');
          }
        }
      }finally{Math.random=oldRandom;}
      if(obstacles.length!==before)throw Error('Layout changed');
    }
    return [works.children.map(m=>m.name),east.geometry===west.geometry];
  });
  assert.deepEqual(result,[['Power substation','Recovery trucks','Freight crane','Crawler excavator'],true]);
});

test('Landscape touch pauses rail motion and honours both motion settings',async t=>{
  const p=await game(t,844,390,true);
  await p.tap('#btnStart');
  await p.waitForFunction(()=>state.time>.1);
  const train=()=>p.evaluate(()=>scene.getObjectByName('Eastbound freight').position.x);
  const moving=await train();
  await p.waitForFunction(x=>scene.getObjectByName('Eastbound freight').position.x>x+.2,moving);
  await p.tap('#touchPause');
  await p.waitForFunction(()=>state.paused);
  const halted=await train();
  await p.evaluate(()=>renderView(camera));
  assert.equal(await train(),halted);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForFunction(()=>reducedMotion.matches);
  const check=()=>p.evaluate(()=>{
    const frame=t=>{
      weatherClock.value=t;renderView(camera);
      return [scene.getObjectByName('Eastbound freight').position.x,
        scene.getObjectByName('Diesel exhaust').count,meadow.motion.value];
    };
    const a=frame(2),b=frame(3);
    return [a[0]===b[0],b[1],b[2],renderer.getContext().getError()];
  });
  assert.deepEqual(await check(),[true,0,0,0]);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.locator('#lessShake').check({force:true});
  assert.deepEqual(await check(),[true,0,0,0]);
  await p.tap('#resume');
  await p.waitForFunction(()=>!state.paused);
});

test('Sunset mist changes distant pixels in the same scene draw and leaves the foreground clear',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(()=>{
    if(!supportsHDR)return null;
    state.seed=42;startGame();applyGraphics('high','sunset');
    camera.position.set(0,3.5,7.5);camera.lookAt(0,1,-3);
    const gl=renderer.getContext(),draw=renderer.render;
    let scenes=0;
    function pixels(){
      renderView(camera);
      const data=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    }
    // Compare the same frame with only the composite's mist weight changed.
    renderer.render=function(s,c){
      if(s===scene)scenes++;
      const air=s.material?.uniforms?.airDepth;
      if(air && scenes===2)air.value=0;
      return draw.call(this,s,c);
    };
    try{
      const a=pixels(),b=pixels();
      let changed=0,near=0;
      for(let i=0;i<a.length;i+=4){
        if(Math.abs(a[i]-b[i])<4)continue;
        changed++;
        if(i<a.length/5)near++;
      }
      return {changed,near,scenes,error:gl.getError()};
    }finally{renderer.render=draw;}
  });
  if(!result)return t.skip('No floating-point WebGL target');
  assert.ok(result.changed>1000,JSON.stringify(result));
  assert.deepEqual([result.near,result.scenes,result.error],[0,2,0]);
});

test('Environment buffers survive redeploys and direct rendering restores fog limits',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(()=>{
    applyGraphics('medium','rain');setCameraMode('trackside');
    const get=name=>scene.getObjectByName(name);
    const meshes=['Eastbound freight','Power substation','Scrub and tree crowns','Meadow grass','Loose ballast'].map(get);
    const counts=[];
    for(let lap=0;lap<3;lap++){
      for(const arena of ['random','yard','depot']){
        state.seed=42;resetRun(false,false,arena);
        const near=scene.fog.near,far=scene.fog.far;
        const draw=renderer.render;
        let during;
        try{
          renderer.render=function(...args){during=scene.fog.near;return draw.apply(this,args);};
          renderView(camera);
        }finally{renderer.render=draw;}
        if(airDepth(camera)>.01 && during>=near)throw Error('Direct path lacks haze');
        if(near!==scene.fog.near || far!==scene.fog.far)throw Error('Fog state leaked');
        if(meshes.some(m=>get(m.name)!==m))throw Error('Reallocated batch');
      }
      counts.push([scene.children.length,renderer.info.memory.geometries,renderer.info.memory.textures]);
    }
    resetRun(true,false,'depot');deploySquad();resetCamera();
    return [counts,airDepth(camera),airDepth(preview),renderer.getContext().getError()];
  });
  assert.deepEqual(result[0][2],result[0][1]);
  assert.deepEqual(result.slice(1),[0,0,0]);
});

test('Low on a wide phone centres overhead grass on the ground in view',async t=>{
  const p=await game(t,844,390,true);
  const visible=await p.evaluate(()=>{
    applyGraphics('low','clear');
    state.seed=42;resetRun(false,false,'depot');
    setCameraMode('overhead');
    player.pos.set(-29,0,-32);player.mesh.position.copy(player.pos);resetCamera();
    const gl=renderer.getContext(),grass=scene.getObjectByName('Meadow grass');
    const frame=()=>{
      renderView(camera);
      const d=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,d);
      return d;
    };
    const a=frame();
    grass.visible=false;
    const b=frame(),thirds=[0,0,0];
    for(let i=1;i<a.length;i+=4){
      if(Math.abs(a[i]-b[i])>2)thirds[Math.floor(i*3/a.length)]++;
    }
    return thirds;
  });
  assert.ok(visible.every(n=>n>15),JSON.stringify(visible));
});

test('Direct WebGL 1 draws the railway, snowy hills and warning rings on every preset',async t=>{
  const p=await game(t,844,390,true);
  await p.addInitScript(()=>{
    const context=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:context.call(this,type,...args);
    };
  });
  await p.reload();await p.waitForFunction(()=>window.__api);
  const checks=await p.evaluate(()=>{
    setCameraMode('chase');
    state.seed=42;resetRun(false,false,'depot');
    const e=spawnEnemy(15,'elite',{x:0,z:-17});
    e.phase='charge';e.phaseT=1;e.lockX=12;e.lockZ=-26;
    updateFrostZone(e);
    return Object.keys(qualityLevels).map(q=>{
      applyGraphics(q,'snow');updateWeather(.05);renderView(camera);
      return [renderer.capabilities.isWebGL2,!!pipeline,scene.getObjectByName('Viaduct').count>0,
        e.mesh.userData.frost.visible,renderer.getContext().getError()];
    });
  });
  assert.deepEqual(checks,Array(4).fill([false,false,true,true,0]));
});
