'use strict';
const {test,assert,game}=require('./browser.cjs');

test('Sunset survives a landscape reload and changing the light preserves a paused run',async t=>{
  const p=await game(t,844,390,true);
  const field='[data-graphics=weather]';
  await p.selectOption('#menu '+field,'sunset');
  await p.reload();
  await p.waitForFunction(()=>window.__api);
  const light=()=>p.evaluate(()=>[graphics.weather,nightLight.value,workLights.visible,wetRoad.value,
    snowCover.value,drizzle.visible,!!pipeline]);
  assert.deepEqual(await light(),['sunset',.29,true,0,0,false,false]);
  await p.tap('#btnStart');
  await p.waitForFunction(()=>state.time>0);
  await p.tap('#touchPause');
  await p.waitForFunction(()=>state.paused);
  const run=()=>p.evaluate(()=>[state.time,state.seed,player.hp,state.wave,weatherClock.value]);
  const before=await run();
  await p.selectOption('#pausedTag '+field,'clear');
  assert.deepEqual(await light(),['clear',0,false,0,0,false,false]);
  await p.selectOption('#pausedTag '+field,'sunset');
  assert.deepEqual(await run(),before);
  await p.tap('#resume');
  await p.waitForFunction(time=>state.time>time,before[0]);
});

test('hubs follow each belt independently through turns, reversal, wraparound and restart',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(()=>{
    const mesh=player.mesh,d=mesh.userData;
    const snapshot=()=>Array.from(d.wheelTrim.instanceMatrix.array);
    resetTreads(mesh);
    const initial=snapshot();
    animateTreads(mesh,{x:0,z:0},0,.01);
    animateTreads(mesh,{x:0,z:0},.21,.01);
    const turn=d.wheelAngle.slice(),turned=snapshot();
    resetTreads(mesh);
    const drive=distance=>animateTreads(mesh,{x:0,z:distance*mesh.scale.x},0,1);
    drive(perimeter-.01);const a=snapshot();
    drive(.02);const b=snapshot();
    drive(-.02);const c=snapshot();
    resetTreads(mesh);
    const diff=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
    const lamps=d.chassis.children.find(m=>m.isInstancedMesh && m.material.isMeshBasicMaterial && m.count===4);
    return {turn,motion:diff(initial,turned),wrap:diff(a,b),reverse:diff(a,c),reset:diff(initial,snapshot()),
      lamps:Array.from(lamps.instanceColor.array)};
  });
  assert.ok(result.turn[0]>0 && result.turn[0]===-result.turn[1]);
  assert.ok(result.motion>.05 && result.wrap>.001 && result.wrap<.02);
  assert.ok(result.reverse<1e-6 && result.reset===0);
  assert.deepEqual(result.lamps.slice(0,6),[1,1,1,1,1,1]);
  for(const i of [6,9])assert.ok(result.lamps[i]>1 && result.lamps[i+1]<.05);
});

test('the skyline changes real sky pixels in one arena draw and releases its texture on downgrade',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(()=>{
    if(!supportsHDR)return null;
    state.seed=42;startGame();
    applyGraphics('high','sunset');
    camera.position.set(4.95,2.55,7.2);
    camera.lookAt(-.45,.74,1.05);
    const gl=renderer.getContext(),render=renderer.render.bind(renderer);
    let draws=0,sky=null,disposed=0;
    const blank=new THREE.DataTexture(new Uint8Array(4),1,1);
    blank.needsUpdate=true;
    renderer.render=(s,c)=>{
      if(s!==scene)return render(s,c);
      draws++;
      // The sky now renders inside the scene, before transparent exhaust.
      const layer=s.getObjectByName('Distant sky').material.uniforms.skyline;
      sky=layer.value;
      if(draws===2)layer.value=blank;
      render(s,c);
      layer.value=sky;
    };
    function frame(){
      renderView(camera);
      const bytes=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      return bytes;
    }
    const a=frame(),b=frame();
    let top=0,bottom=0;
    for(let i=0;i<a.length;i+=4){
      if(Math.abs(a[i]-b[i])<4)continue;
      if(i<a.length/2)bottom++;else top++;
    }
    renderer.render=render;
    sky.addEventListener('dispose',()=>disposed++);
    applyGraphics('medium','sunset');
    blank.dispose();
    return {draws,top,bottom,disposed,removed:!scene.getObjectByName('Distant sky'),error:gl.getError()};
  });
  if(!result)return t.skip('No floating-point WebGL target');
  assert.ok(result.top>1500 && result.removed,JSON.stringify(result));
  assert.deepEqual([result.draws,result.bottom,result.disposed,result.error],[2,0,1,0]);
});

test('roof vapor follows camera height, graphics, motion preferences and map rebuilds',async t=>{
  const p=await game(t,800,450);
  const view=()=>p.evaluate(()=>{drawMenu();return depotVapor?.visible;});
  const hdr=await p.evaluate(()=>{applyGraphics('high','sunset');return supportsHDR;});
  assert.equal(await view(),hdr);
  await p.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await view(),false);
  await p.emulateMedia({reducedMotion:'no-preference'});
  assert.deepEqual(await p.evaluate(()=>{
    const result=[];
    settings.reducedShake=true;drawMenu();result.push(depotVapor.visible);
    settings.reducedShake=false;
    camera.position.set(0,40,17);renderView(camera);result.push(depotVapor.visible);
    for(const quality of ['low','medium','high','ultra']){
      applyGraphics(quality,'sunset');drawMenu();result.push(depotVapor.visible);
    }
    for(const arena of ['yard','random','depot']){
      state.arena=arena;previewMap(42);result.push(depotVapor.parent===worldGroup?depotVapor.count:0);
    }
    return [...result,renderer.getContext().getError()];
  }),[false,false,false,false,hdr,hdr,0,0,4,0]);
});
