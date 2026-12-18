'use strict';
// Sample the same fixed workload at native desktop sizes. No sound or network.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const frames=Number(process.env.FRAMES||180);
assert.ok(Number.isSafeInteger(frames) && frames>0,'FRAMES must be a positive integer');
const fixedStep=process.argv.includes('--fixed-step');
const root=path.resolve(process.env.GAME_DIR||'.');
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage();
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await p.goto(pathToFileURL(path.join(root,'index.html')).href);
    const gpu=process.env.QUALITY==='gpu';
    if(gpu){
      await p.selectOption('#menu [data-graphics=quality]','gpu');
      await p.waitForFunction(()=>gpuFX.active || gpuFX.status==='unavailable');
      assert.ok(await p.evaluate(()=>gpuFX.active),'WebGPU FX unavailable');
    }
    const arena=process.env.ARENA_ID||'depot';
    await p.evaluate(({quality,weather,view,fixedStep,arena,adaptive})=>{
      if(!Object.hasOwn(arenaNames,arena))throw Error('Unsupported ARENA_ID');
      document.querySelector('input[name=arena][value='+arena+']').click();
      weather=weather||graphics.weather;
      if(!Object.hasOwn(qualityLevels,quality) || !Object.hasOwn(conditions,weather)){
        throw new Error('Unsupported QUALITY or WEATHER');
      }
      // Fix the buffer for comparisons unless explicitly profiling adaptation.
      if(!Object.hasOwn(cameraViews,view))throw Error('Unsupported CAMERA');
      setCameraMode(view);
      adaptiveControl.checked=adaptive;
      // Hold the simulated route constant across GPUs. Frame intervals
      // below still use wall time. Record positions for comparison runs.
      if(fixedStep){
        clock.getDelta=()=>1/60;
        const advance=updateSolo;
        let ticks=0;
        window.driveTrace=[];
        updateSolo=dt=>{
          advance(dt);
          if(++ticks%240===0)window.driveTrace.push([ticks,+player.pos.x.toFixed(3),+player.pos.z.toFixed(3)]);
        };
      }
      applyGraphics(quality,weather);
      state.seed=42;
      startGame();waveDelayT=0;
      for(let w=2;w<=30;w++) startWave(w);
      state.spawnTimer=999;
      let seed=99;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      for(const [i,[x,z]] of [[5,10],[-6,-9],[18,6],[-19,2],[11,-13],[-12,13],[-2,17],[4,-17]].entries()){
        let point={x,z};
        if(arena!=='depot'){
          // Snap scripted opponents out of cover on other battlefields.
          for(let d=0;d<=16;d++){
            point={x:Math.sign(x)*Math.max(0,Math.abs(x)-d),z};
            if(openPoint(point.x,z,2.6))break;
          }
          if(!openPoint(point.x,z,2.6))throw Error('Blocked starting point');
        }
        spawnEnemy(30,['elite','rival','heavy','standard','standard','rival','heavy','standard'][i],point);
      }
      state.spawnQueue-=8;state.time=5;
      // Preserve a reproducible workload without removing the update loop.
      player.graceT=999;keys.KeyW=keys.KeyA=keys.Space=true;
      enemies.forEach(e=>e.hp=e.maxHp=1e8);
      el.ann.classList.remove('show');
    },{quality:gpu?'high':process.env.QUALITY||'high',weather:process.env.WEATHER,arena,adaptive:process.argv.includes('--adaptive'),
      view:process.env.CAMERA||'overhead',fixedStep});
    for(const width of (process.env.WIDTHS||'1280,1920,2560').split(',').map(Number)){
      await p.setViewportSize({width,height:width*9/16});
      const report=await p.evaluate(async frames=>{
        const next=()=>new Promise(requestAnimationFrame);
        for(let f=0;f<50;f++)await next();
        let last=performance.now();
        const ms=[],widths=new Set();
        for(let f=0;f<frames;f++){
          if(f%45===0)explode(player.pos.x+4,player.pos.z+5,4,0,1.1);
          await next();
          const t=performance.now();ms.push(t-last);last=t;widths.add(canvas.width);
        }
        const mean=ms.reduce((s,v)=>s+v)/ms.length;
        const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
        return {arena:state.arena,adaptive:adaptiveControl.checked,widths:[...widths],quality:gpuFX.active?'gpu':graphics.quality,camera:cameraRig.mode,weather:graphics.weather,width:innerWidth,buffer:gl.drawingBufferWidth,driver:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
          fps:Math.round(10000/mean)/10,mean:+mean.toFixed(2),p95:+ms.sort((a,b)=>a-b)[Math.ceil(frames*.95)-1].toFixed(2),max:+ms.at(-1).toFixed(2),enemies:enemies.length,
          memory:renderer.info.memory,route:window.driveTrace,glError:gl.getError()};
      },frames);
      console.log(JSON.stringify(report));
      assert.equal(report.arena,arena);
      assert.equal(report.quality,process.env.QUALITY||'high');
      assert.equal(report.glError,0);
      assert.equal(report.enemies,8);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
