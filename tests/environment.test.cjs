'use strict';
const {test,assert,game}=require('./browser.cjs');

test('snow cover follows the saved condition, quality changes and a paused run',async t=>{
  const p=await game(t);
  await p.locator('#menu [data-graphics="weather"]').selectOption('snow');
  await p.reload();
  await p.waitForFunction(()=>window.__api && weatherClock.value>0);
  assert.deepEqual(await p.evaluate(()=>[graphics.weather,snowfall.visible,snowCover.value,drizzle.visible]),
    ['snow',true,1,false]);
  await p.click('#btnStart');
  const paused=await p.evaluate(()=>{
    const actor={};
    stampTracks(actor,{x:0,z:0},0,1);stampTracks(actor,{x:0,z:1},0,1);
    togglePause();
    return [weatherClock.value,state.time,snowfall.geometry.drawRange.count];
  });
  await p.locator('#pausedTag [data-graphics="quality"]').selectOption('low');
  await p.waitForTimeout(100);
  assert.deepEqual(await p.evaluate(()=>[weatherClock.value,state.time,
    snowfall.geometry.drawRange.count,cloudStrength.value,traces.stamps[0].surface]),
    [paused[0],paused[1],1850,0,'snow']);
  assert.ok(paused[2]>1850);
  await p.locator('#pausedTag [data-graphics="weather"]').selectOption('cycle');
  assert.deepEqual(await p.evaluate(()=>[snowfall.visible,snowCover.value,treadMesh.count,
    state.paused,state.time]),[false,0,0,true,paused[1]]);
  await p.click('#resume');
  await p.waitForFunction(t=>weatherClock.value>t,paused[0]);
  await p.reload();
  await p.waitForFunction(()=>window.__api);
  assert.equal(await p.evaluate(()=>graphics.weather),'cycle');
});

test('the sun orbits smoothly, lamps fade at dusk and a new run starts in daylight',async t=>{
  const p=await game(t);
  const report=await p.evaluate(()=>{
    applyGraphics('medium','cycle');startGame();
    function at(t){
      state.time=t;
      updateWeather(0);
      frameLighting(camera);
      return {fill:hemi.intensity,key:sun.intensity,light:nightLight.value,
        lamps:workLights.visible,beam:headlamp.intensity,fog:scene.fog.color.getHex(),
        position:sun.position.toArray()};
    }
    const day=at(0),dusk=at(59),night=at(89),dawn=at(130),wrap=at(180);
    at(179.99);
    const delta=sun.position.distanceTo(new THREE.Vector3(...day.position));
    at(89);startGame();
    const restart=[state.time,weatherClock.value,nightLight.value,workLights.visible];
    applyGraphics('medium','night');
    const fixed=at(46);
    applyGraphics('medium','clear');
    const clear=at(90);
    return {day,dusk,night,dawn,wrap,delta,restart,fixed,clear};
  });
  const {day,dusk,night,dawn,wrap,delta,restart,fixed,clear}=report;
  assert.deepEqual(day,wrap);
  assert.ok(delta<.1);
  assert.ok(day.key>dusk.key && dusk.key>night.key);
  assert.ok(dusk.light>0 && dusk.light<1 && dawn.light>0 && dawn.light<1);
  assert.ok(night.lamps && night.beam===14 && night.fog===fixed.fog);
  assert.notDeepEqual(day.position,dusk.position);
  assert.deepEqual(restart,[0,0,0,false]);
  assert.ok(!clear.lamps && clear.light===0 && clear.key===day.key);
});

test('moving cloud shadows and snowfall change rendered pixels and preserve all seeded layouts',async t=>{
  const p=await game(t,960);
  const result=await p.evaluate(()=>{
    state.seed=42;
    const gl=renderer.getContext();
    const renderAt=time=>{
      weatherClock.value=time;
      renderView(camera);
      const pixels=new Uint8Array(224*144*4);
      gl.readPixels(64,90,224,144,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    };
    function changed(a,b){
      let n=0;
      for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>2)n++;
      return n;
    }
    const layout=()=>JSON.stringify(obstacles.map(o=>[o.x,o.z,o.kind,o.hw,o.hd]));
    const samples=[];
    for(const arena of ['depot','yard','random']){
      document.querySelector('input[value="'+arena+'"]').checked=true;
      startGame();
      const original=layout();
      applyGraphics('medium','clear');
      const base=renderAt(0),clouds=changed(base,renderAt(13));
      applyGraphics('medium','snow');
      const winter=changed(base,renderAt(0));
      applyGraphics('medium','rain');
      renderAt(2);
      applyGraphics('medium','cycle');
      state.time=95;updateWeather(0);renderAt(3);
      samples.push({arena:state.arena,clouds,winter,intact:layout()===original,error:gl.getError()});
    }
    return samples;
  });
  assert.deepEqual(result.map(r=>r.arena),['depot','yard','random']);
  for(const sample of result){
    assert.ok(sample.clouds>100 && sample.winter>2000,JSON.stringify(sample));
    assert.ok(sample.intact);
    assert.equal(sample.error,0);
  }
});
