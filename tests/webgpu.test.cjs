'use strict';
const {test,assert,game}=require('./browser.cjs');
const menu='#menu [data-graphics=quality]',pause='#pausedTag [data-graphics=quality]';

async function hardware(t,p){
  const supported=await p.evaluate(async()=>{
    const adapter=await navigator.gpu?.requestAdapter();
    return !!adapter && !adapter.isFallbackAdapter && !adapter.info?.isFallbackAdapter;
  });
  if(!supported)t.skip('No hardware WebGPU adapter on this browser');
  return supported;
}
async function ready(p){
  await p.waitForFunction(()=>gpuFX.active || gpuFX.status==='unavailable');
  assert.deepEqual(await p.evaluate(()=>{
    const output=document.getElementById('gpuFrame');
    return [gpuFX.status,!!output && !output.hidden,output?.width===canvas.width,output?.height===canvas.height,
      graphics.quality,readSave('graphics').quality,...Array.from(document.querySelectorAll('[data-graphics=quality]'),s=>s.value)];
  }),['active',true,true,true,'high','gpu','gpu','gpu']);
}

test('WebGL boots without probing WebGPU and an unsupported saved choice safely restores High',async t=>{
  const p=await game(t);
  await p.addInitScript(()=>{
    window.probes=0;
    Object.defineProperty(navigator,'gpu',{get(){probes++;return undefined;}});
  });
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>[probes,gpuFX.status,!!document.querySelector('#gpuFrame')]),[0,'idle',false]);
  await p.evaluate(()=>writeSave('graphics',{quality:'gpu',weather:'rain'}));
  await p.reload();
  await p.waitForFunction(()=>gpuFX.status==='unavailable');
  assert.deepEqual(await p.evaluate(()=>[graphics,readSave('graphics'),!!document.querySelector('#gpuFrame'),
    ...Array.from(document.querySelectorAll('[data-graphics=quality]'),s=>s.value)]),
    [{quality:'high',weather:'rain'},{quality:'high',weather:'rain'},false,'high','high']);
  assert.match(await p.textContent('#gpuNotice'),/WebGL High/);
  await p.click('#btnStart');
  await p.waitForFunction(()=>state.time>0);
  await p.keyboard.press('p');
  await p.selectOption(pause,'gpu');
  await p.waitForFunction(()=>gpuFX.status==='unavailable');
  await p.click('#resume');
  await p.waitForFunction(time=>state.time>time,await p.evaluate(()=>state.time));
});

test('late adapters, a failed request and a timed-out adapter cannot override the latest preset',async t=>{
  const p=await game(t);
  const result=await p.evaluate(async()=>{
    const select=document.querySelector('#menu [data-graphics=quality]');
    function choose(value){select.value=value;select.dispatchEvent(new Event('change'));}
    let resolve,requests=0,timeOut;
    const pending={requestAdapter:()=>new Promise(done=>{resolve=done;})};
    Object.defineProperty(navigator,'gpu',{value:pending});
    choose('gpu');
    const loading=gpuFX.status;
    choose('low');
    resolve({requestDevice(){requests++;}});
    await Promise.resolve();
    const cancelled=[requests,gpuFX.status,select.value,readSave('graphics').quality];
    pending.requestAdapter=async()=>{throw Error('Adapter unavailable');};
    choose('gpu');
    await Promise.resolve();
    const rejected=[gpuFX.status,select.value];
    pending.requestAdapter=()=>new Promise(done=>{resolve=done;});
    const later=window.setTimeout;
    window.setTimeout=(fn,delay,...args)=>delay===10000?(timeOut=fn,0):later(fn,delay,...args);
    choose('gpu');
    window.setTimeout=later;
    timeOut();
    resolve(null);
    await Promise.resolve();
    return [loading,cancelled,rejected,gpuFX.status,readSave('graphics').quality,document.querySelectorAll('#gpuFrame').length];
  });
  assert.deepEqual(result,['loading',[0,'idle','low','low'],['unavailable','high'],'unavailable','high',0]);
});

test('hardware FX survives idle menu, save, resize, scaling and pause before switching back to WebGL',async t=>{
  const p=await game(t);
  if(!await hardware(t,p))return;
  await p.selectOption(menu,'gpu');
  await ready(p);
  await p.waitForFunction(()=>pendingFrame===null);
  await p.reload();
  await ready(p);
  await p.setViewportSize({width:1013,height:599});
  await p.waitForFunction(()=>document.querySelector('#gpuFrame').width===1013);
  await p.selectOption('#menu [data-graphics=weather]','night');
  await p.click('#btnStart');
  await p.waitForFunction(()=>state.time>0);
  await p.keyboard.press('p');
  const before=await p.evaluate(()=>[state.time,state.score,state.seed,player.hp]);
  await p.selectOption('#pausedTag [data-graphics=weather]','snow');
  assert.deepEqual(await p.evaluate(()=>{
    pacing.scale=.7;sizeGraphics();renderView(camera);
    const output=document.querySelector('#gpuFrame');
    return [output.width,output.height,getComputedStyle(output).pointerEvents,readSave('graphics').weather];
  }),[709,419,'none','snow']);
  await ready(p);
  await p.selectOption(pause,'high');
  assert.deepEqual(await p.evaluate(()=>[gpuFX.status,document.querySelectorAll('#gpuFrame').length,
    readSave('graphics').quality,[state.time,state.score,state.seed,player.hp]]),['idle',0,'high',before]);
  await p.click('#resume');
  await p.waitForFunction(time=>state.time>time,before[0]);
  await p.reload();
  assert.equal(await p.evaluate(()=>gpuFX.status),'idle');
});

test('landscape touch campaign plays a film and retains its objective when a WebGPU device is lost',async t=>{
  const p=await game(t,667,375,true);
  if(!await hardware(t,p))return;
  await p.evaluate(()=>{
    const get=GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice=async function(...args){
      return window.testDevice=await get.apply(this,args);
    };
  });
  await p.selectOption(menu,'gpu');
  await ready(p);
  await p.tap('#campaignPlay');
  await p.tap('#launchMission');
  await p.waitForFunction(()=>state.mode==='film');
  await ready(p);
  await p.tap('#skipFilm');
  await p.waitForFunction(()=>state.mode==='play' && state.time>0);
  await ready(p);
  const before=await p.evaluate(()=>{
    const snapshot=[state.time,state.seed,player.hp,campaign.index];
    testDevice.destroy();
    return snapshot;
  });
  await p.waitForFunction(()=>gpuFX.status==='unavailable');
  await p.waitForFunction(time=>state.time>time,before[0]);
  assert.deepEqual(await p.evaluate(()=>[state.seed,player.hp,campaign.index,campaign.active,
    document.querySelectorAll('#gpuFrame').length,readSave('graphics').quality]),[...before.slice(1),true,0,'high']);
  await p.tap('#missionTarget');
  await p.tap('#touchPause');
  await p.waitForFunction(()=>state.paused);
  await p.selectOption(pause,'gpu');
  await ready(p);
  await p.tap('#resume');
  await p.waitForFunction(()=>!state.paused && gpuFX.active);
});

test('a failed first copy or pipeline creation returns directly to the original canvas',async t=>{
  const p=await game(t);
  if(!await hardware(t,p))return;
  await p.evaluate(()=>{
    window.originalFinish=createGPUFinish;
    createGPUFinish=async()=>{throw Error('Compilation failed');};
  });
  await p.selectOption(menu,'gpu');
  await p.waitForFunction(()=>gpuFX.status==='unavailable');
  await p.evaluate(()=>{
    createGPUFinish=async()=>({draw(){throw Error('Cannot copy');},dispose(){window.cleaned=true;}});
  });
  await p.selectOption(menu,'gpu');
  await p.waitForFunction(()=>window.cleaned && gpuFX.status==='unavailable');
  assert.deepEqual(await p.evaluate(()=>[readSave('graphics').quality,!!document.querySelector('#gpuFrame'),
    canvas===renderer.domElement,!!canvas.clientWidth]),['high',false,true,true]);
  await p.evaluate(()=>{createGPUFinish=originalFinish;});
  await p.selectOption(menu,'gpu');
  await ready(p);
});
