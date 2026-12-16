'use strict';
const {test,assert,game}=require('./browser.cjs');

test('Storm persists on a landscape phone and can be changed mid-run without resetting the map',async t=>{
  const p=await game(t,568,320,true);
  const field='[data-graphics=weather]';
  await p.selectOption('#menu '+field,'storm');
  await p.reload();
  await p.waitForFunction(()=>window.__api);
  const effects=()=>p.evaluate(()=>[graphics.weather,drizzle.visible,wetRoad.value,
    nightLight.value,workLights.visible,snowfall.visible,!!pipeline]);
  assert.deepEqual(await effects(),['storm',true,1,1,true,false,false]);
  assert.equal(await p.inputValue('#menu '+field),'storm');
  await p.tap('#btnStart');
  await p.waitForFunction(()=>state.time>0);
  await p.tap('#touchPause');
  await p.waitForFunction(()=>state.paused);
  const snapshot=()=>p.evaluate(()=>[state.time,state.seed,player.hp,state.wave,weatherClock.value]);
  const before=await snapshot();
  await p.selectOption('#pausedTag '+field,'rain');
  assert.deepEqual(await effects(),['rain',true,1,0,false,false,false]);
  await p.selectOption('#pausedTag '+field,'night');
  assert.deepEqual(await effects(),['night',false,0,1,true,false,false]);
  await p.selectOption('#pausedTag '+field,'storm');
  assert.deepEqual(await snapshot(),before);
  await p.tap('#resume');
  await p.waitForFunction(time=>state.time>time,before[0]);
});

test('wet previews invalidate on lighting changes, lamp batches follow the arena and presets',async t=>{
  const p=await game(t,960,540);
  const result=await p.evaluate(()=>{
    const render=renderer.render.bind(renderer);
    let captures=0;
    renderer.render=(s,c)=>{
      if(s===scene && c!==preview && c!==camera)captures++;
      render(s,c);
    };
    const count=[];
    for(const weather of ['rain','storm','rain']){
      applyGraphics('high',weather);
      drawMenu();drawMenu();
      count.push(captures);
    }
    const show=[],maps=[];
    for(const quality of ['low','medium','high','ultra']){
      applyGraphics(quality,'storm');drawMenu();
      show.push(workLights.getObjectByName('Lamp haze').visible);
    }
    for(const arena of ['depot','yard','random','depot']){
      state.arena=arena;
      previewMap(42);
      maps.push([workLights.children.filter(m=>m.name==='Lamp haze').length,
        workLights.getObjectByName('Lamp haze').count,yardLight.lamps.length,
        renderer.getContext().getError()]);
    }
    return {count,show,maps,hdr:supportsHDR};
  });
  assert.deepEqual(result.count,result.hdr?[1,2,3]:[0,0,0]);
  assert.deepEqual(result.show,[false,false,true,true]);
  for(const [batches,instances,lamps,error] of result.maps){
    assert.equal(batches,1);
    assert.equal(instances,lamps);
    assert.ok(lamps>0);
    assert.equal(error,0);
  }
  assert.deepEqual(result.maps[0],result.maps.at(-1));
});

test('the wet-road trace changes driving pixels in a single scene draw and stays out of tactical views',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(()=>{
    if(!supportsHDR)return null;
    state.seed=42;startGame();
    const gl=renderer.getContext(),render=renderer.render.bind(renderer);
    let bypass=false,draws=0;
    const weights=[];
    renderer.render=(s,c)=>{
      if(s===scene)draws++;
      const weight=s.material?.uniforms?.mirrorRoad;
      if(weight && renderer.getRenderTarget()===null){
        weights.push(weight.value);
        if(bypass)weight.value=0;
      }
      render(s,c);
    };
    function frame(skip){
      bypass=skip;
      renderView(camera);
      const bytes=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      return bytes;
    }
    applyGraphics('high','storm');
    camera.position.set(4.95,2.55,7.2);
    camera.lookAt(-.45,.74,1.05);
    updateWeather(0);
    const a=frame(true),b=frame(false);
    let changed=0;
    for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>3)changed++;
    applyGraphics('high','clear');renderView(camera);
    applyGraphics('high','rain');renderView(camera);
    camera.position.set(0,40,17);camera.lookAt(0,0,0);
    renderView(camera);
    return {weights,changed,draws,error:gl.getError()};
  });
  if(!result)return t.skip('No floating-point WebGL target');
  assert.equal(result.error,0);
  assert.equal(result.draws,5);
  assert.deepEqual(result.weights,[1,1,0,1,0]);
  assert.ok(result.changed>1000,JSON.stringify(result));
});

test('WebGPU rain beads refract only the edge of the lens and freeze with the weather clock',async t=>{
  const p=await game(t,800,450);
  const result=await p.evaluate(async()=>{
    const adapter=await navigator.gpu?.requestAdapter();
    if(!adapter)return null;
    const device=await adapter.requestDevice();
    const src=document.createElement('canvas'),out=document.createElement('canvas');
    const copy=document.createElement('canvas');
    src.width=copy.width=640;src.height=copy.height=360;
    const ctx=src.getContext('2d'),view=copy.getContext('2d',{willReadFrequently:true});
    const gradient=ctx.createLinearGradient(0,0,640,360);
    gradient.addColorStop(0,'#486c9a');gradient.addColorStop(1,'#cb8946');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,640,360);
    const finish=await createGPUFinish(device,out);
    function render(lens,time,weather='storm'){
      finish.draw(src,{weather,night:1,lens,time});
      view.drawImage(out,0,0);
      return view.getImageData(0,0,640,360).data;
    }
    function diff(a,b){
      let edge=0,center=0;
      for(let i=0;i<a.length;i+=4){
        if(a[i]===b[i])continue;
        const x=(i/4)%640,y=Math.floor(i/2560);
        if(x>=160 && x<480 && y>=90 && y<270)center++;
        else edge++;
      }
      return [center,edge];
    }
    const base=render(false,1),wet=render(true,1);
    const values=[diff(base,wet),diff(wet,render(true,1)),diff(wet,render(true,2)),
      diff(render(true,2,'clear'),render(false,2,'clear'))];
    finish.dispose();device.destroy();
    return values;
  });
  if(!result)return t.skip('WebGPU unavailable');
  assert.deepEqual(result.map(pair=>pair[0]),[0,0,0,0]);
  assert.ok(result[0][1]>100 && result[2][1]>100,JSON.stringify(result));
  assert.equal(result[1][1]+result[3][1],0);
});
