'use strict';
// Render-only comparison. Run one channel at a time with other tests stopped.
// Optionally point BASELINE_DIR at a stock Phase 20 checkout. WEBGL_ONLY=1
// skips the GPU FX variant. WARMUP and FRAMES control discarded/timed frames.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const channel=process.env.BROWSER_CHANNEL||'chrome';
const viewport={width:1280,height:720};
const warmup=Number(process.env.WARMUP||30), frames=Number(process.env.FRAMES||120);
assert.ok(Number.isSafeInteger(warmup) && warmup>0 && Number.isSafeInteger(frames) && frames>0,
  'WARMUP and FRAMES must be positive integers');
const root=path.resolve(__dirname,'..');
const variants=[];
if(process.env.BASELINE_DIR)variants.push({name:'phase20-high',dir:process.env.BASELINE_DIR,quality:'high'});
variants.push({name:'phase21-high',dir:root,quality:'high'});
if(process.env.WEBGL_ONLY!=='1')variants.push({name:'phase21-gpu',dir:root,quality:'gpu'});

async function measure(browser,{name,dir,quality},frontline){
  const page=await browser.newPage({viewport,deviceScaleFactor:1,offline:true,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  try{
    await page.addInitScript(()=>{
      // Each case uses a new ephemeral profile. Discard even temporary saves.
      Storage.prototype.setItem=()=>{};
      let seed=179;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    });
    await page.goto(pathToFileURL(path.resolve(dir,'index.html')).href);
    await page.waitForFunction(()=>window.__api);
    await page.selectOption('#menu select[data-graphics=quality]',quality,{force:true});
    if(quality==='gpu'){
      await page.waitForFunction(()=>gpuFX.active || gpuFX.status==='unavailable');
    }
    const result=await page.evaluate(async ({frontline,quality,warmup,frames})=>{
      const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
      const driver=ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      const fx=()=>typeof gpuFX==='undefined'?{active:false,status:'absent'}:
        {active:gpuFX.active,status:gpuFX.status,adapter:gpuFX.adapterInfo??null};
      if(quality==='gpu' && !gpuFX.active){
        return {skipped:true,driver,fx:fx(),glError:gl.getError()};
      }

      AU.muted=true;
      adaptiveControl.checked=false;
      statsControl.checked=true; // count all WebGL passes, including shadows
      const weather=document.querySelector('#menu select[data-graphics=weather]');
      weather.value='night';
      weather.dispatchEvent(new Event('change'));
      state.seed=42;
      Math.random=seededVisuals(179);
      document.querySelector(frontline?'input[value=strategy]':'input[value=classic]').checked=true;
      document.getElementById('frontline').checked=frontline;
      startGame();
      // Freeze gameplay before the first tick. Drive only the real render path.
      cancelAnimationFrame(pendingFrame);
      pendingFrame=null;
      if(frontline){
        for(let i=0;i<24;i++){
          const x=(i%8-3.5)*3.65,z=4.6+Math.floor(i/8)*3.65;
          const unit=squad.units[i] || reinforceSquad(['scout','patrol','guardian'][i%3],x,68+z);
          if(!unit)throw Error('Could not place unit '+i);
          unit.pos.set(x,0,68+z);
          unit.mesh.position.copy(unit.pos);
          unit.mesh.rotation.y=unit.h=unit.aimH=Math.PI;
          spawnEnemy(2,['standard','rival','heavy'][i%3],{x,z:68-z});
        }
        selectSquad(squad.units);
        recon.update();
        centerCommand(0,68,38);
      }else{
        for(const [x,z] of [[5,10],[-6,-9],[18,6],[-19,2],[11,-13],[-12,13],[-2,17],[4,-17]]){
          spawnEnemy(2,['standard','rival','heavy'][enemies.length%3],{x,z});
        }
      }
      updateCamera(0,true);
      updateWeather(0);
      updateHUD();
      const next=()=>new Promise(requestAnimationFrame);
      for(let i=0;i<warmup;i++){await next();renderView(camera);}
      const ms=[];
      let calls=0,triangles=0;
      await next();
      let last=performance.now();
      for(let i=0;i<frames;i++){
        renderView(camera);
        calls+=renderer.info.render.calls;
        triangles+=renderer.info.render.triangles;
        await next();
        const now=performance.now();
        ms.push(now-last);last=now;
      }
      if(state.time!==0 || pendingFrame!==null || state.mode!=='play')throw Error('Simulation resumed');
      const workload={arena:state.arena,seed:state.seed,quality:graphics.quality,weather:graphics.weather,
        buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],camera:camera.position.toArray(),fov:camera.fov,
        allies:frontline?industry.living():1,enemies:enemies.length,visibleEnemies:enemies.filter(e=>e.mesh.visible).length};
      const mean=ms.reduce((a,b)=>a+b)/frames;
      ms.sort((a,b)=>a-b);
      const percentile=q=>+ms[Math.ceil(q*frames)-1].toFixed(2);
      return {driver,fx:fx(),workload,meanMs:+mean.toFixed(2),fps:+(1000/mean).toFixed(1),
        p50Ms:percentile(.5),p95Ms:percentile(.95),maxMs:percentile(1),
        glDraws:Math.round(calls/frames),glTriangles:Math.round(triangles/frames),glError:gl.getError()};
    },{frontline,quality,warmup,frames});
    console.log(JSON.stringify({channel,browser:browser.version(),name,scene:frontline?'frontline':'classic',
      warmup,frames,...result,errors}));
    assert.deepEqual(errors,[]);
    assert.equal(result.glError,0);
    if(result.skipped){assert.equal(result.fx.status,'unavailable');return;}
    assert.equal(result.fx.active,quality==='gpu','Renderer changed during sampling');
    assert.equal(result.workload.quality,'high');
    assert.equal(result.workload.weather,'night');
    assert.deepEqual(result.workload.buffer,[viewport.width,viewport.height]);
    assert.equal(result.workload.allies,frontline?24:1);
    assert.equal(result.workload.enemies,frontline?24:8);
    assert.equal(result.workload.visibleEnemies,result.workload.enemies);
    assert.ok(result.glDraws>0 && result.glTriangles>0);
    return result.workload;
  }finally{await page.close();}
}

(async()=>{
  const browser=await chromium.launch({channel,args:['--mute-audio','--enable-unsafe-swiftshader']});
  try{
    for(const frontline of [false,true]){
      let reference;
      for(const variant of variants){
        const workload=await measure(browser,variant,frontline);
        if(!workload)continue;
        if(reference)assert.deepEqual(workload,reference,'Renderer workloads differ');
        else reference=workload;
      }
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
