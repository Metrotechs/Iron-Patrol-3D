'use strict';
// Run separately from the quick regression suite. No instrumentation ships in the game.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const live=process.argv.includes('--stress');
const paced=process.argv.includes('--paced');
const lighting=process.argv.includes('--lighting');
const hz=Number(process.env.HZ || 60);
assert.ok([30,60,120].includes(hz));

(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',
    args:['--mute-audio','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{
      if(m.type()==='error') errors.push(m.text());
      if(m.type()==='log') console.log(m.text());
    });
    await p.goto(pathToFileURL(path.join(__dirname,'../index.html')).href);
    const result=await p.evaluate(async({live,hz,paced,lighting})=>{
      const raf=window.requestAnimationFrame;
      // Drain the pending game callback, then drive the real frame function.
      window.requestAnimationFrame=()=>{};
      await new Promise(raf);
      if(lighting){
        setCameraMode('trackside');
        applyGraphics('high','cycle');
        if(!pipeline)throw Error('The lighting profile requires HDR');
      }
      const gl=renderer.getContext();
      const driver=gl.getExtension('WEBGL_debug_renderer_info');
      console.log(JSON.stringify({live,hz,paced,camera:cameraRig.mode,weather:graphics.weather,renderer:driver && gl.getParameter(driver.UNMASKED_RENDERER_WEBGL)}));
      const draw=renderView;
      const reset=()=>{
        state.seed=42;
        startGame();
        draw(camera);
        return {...renderer.info.memory};
      };
      const originalDamage=damagePlayer;
      let damage=0;
      damagePlayer=(amount,source)=>{
        const hp=player.hp=10000;
        originalDamage(amount,source);
        damage+=hp-player.hp;
        player.hp=player.maxHp; // count even lethal hits without ending the fixture
      };
      // Warm shared pickup, bullet, trace and sprite resources before comparison.
      reset();dropPickup(1,1);fireBullet(1,1,0,30,1,true);
      leaveWreck(spawnEnemy(1,'standard',{x:2,z:4}));
      leaveScorch(1,1,1);
      burst(1,1,1,0x555555,1,1,'smoke');
      // Daylight creates the shared field-lighting mesh at the first
      // explosion. Include that persistent resource in the warm baseline.
      blastLight(1,1,9);
      debris(1,1,1);animateDebris(.01);draw(camera);
      if(lighting){
        // The first night makes additional light meshes visible. Warm
        // them before measuring resource counts at the next deployment.
        updateDayCycle(90);
        draw(camera);
      }
      // Three uploads the shared equipment and rolling stock when first
      // visible. Visit both loading docks and the railway before comparing
      // restarts, even if the driving route stays near the middle.
      for(const [x,z] of [[-1,0],[1,0],[0,-1]]){
        camera.position.set(x*18,5,z*18);
        camera.lookAt(x*60,4,z*60);
        draw(camera);
      }
      if(lighting)updateDayCycle(0);
      if(live || paced)audioInit();
      const baseline=reset();
      const layout=()=>obstacles.map(o=>[o.kind,o.x,o.z,o.hw,o.hd]);
      const initial=JSON.stringify(layout());
      console.log(JSON.stringify({seed:state.seed,baseline,objects:obstacles.length}));
      const rounds=[1,5,10,15,20,25,30], rows=[];
      const stats=values=>{
        const a=values.slice().sort((x,y)=>x-y);
        return a.length?[a.reduce((s,v)=>s+v,0)/a.length,a[Math.floor(.95*a.length)]].map(v=>+v.toFixed(3)):null;
      };
      const counts=()=>[enemies.length,bullets.length,pickups.length,particles.length];
      function drive(){
        const pos=player.pos;
        const rank=e=>Math.hypot(e.x-pos.x,e.z-pos.z)+(losBlocked(e.x,e.z,pos.x,pos.z)?100:0);
        const e=enemies.slice().sort((a,b)=>rank(a)-rank(b))[0];
        if(e){
          const lead=Math.min(.65,rank(e)/34);
          const v=new THREE.Vector3(e.x+lead*e.vel.x,0,e.z+lead*e.vel.z);
          if(lighting){
            // Project a point on the same bearing, in front of the lens
            // even when the target is behind the low camera. Trackside
            // aims through the turret plane just like a mouse player.
            v.sub(pos).clampLength(0,2).add(pos);
            v.y=1+cameraRig.ground;
          }
          v.project(camera);
          mouseNDC.set(v.x,v.y);
        }
        keys.Space=!!e;
        keys.KeyW=true;
        keys.KeyA=true;
      }
      const started=performance.now();
      let last=started,report=started,n=0,sim=0,deadline=started;
      if(!live && !paced)clock.getDelta=()=>1/hz;
      else clock.getDelta();
      for(let w=1;live || w<=30;w++){
        const sample=rounds.includes(w);
        if(paced && w!==1 && w!==30)continue;
        if(!live && !sample)continue;
        if(!live){
          // Isolate each checkpoint on the same fresh map and vehicle position.
          reset();
          let seed=42;
          Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
          for(let i=2;i<w;i++)unlockNextWeapon(i);
          waveDelayT=0;startWave(w);
          if(paced){clock.getDelta();deadline=last=performance.now();}
        }
        damage=0;
        let duration=0,solo=0,ticks=0;
        const peak=[0,0,0,0], intervals=[],cpu=[];
        let geometries=0,textures=0;
        while(!state.waveClearTimer){
          const measuring=live || paced || (ticks>=hz*3 && ticks<hz*3+24);
          const render=measuring || ticks%Math.ceil(hz/2)===0;
          renderView=render?draw:()=>{};
          if(render){
            if(paced){
              deadline+=1000/hz;
              do{await new Promise(raf);}while(performance.now()<deadline-.25);
              // Do not chase a missed deadline with a burst of frames.
              if(performance.now()-deadline>1000/hz)deadline=performance.now();
            }else await new Promise(raf);
            const now=performance.now();
            if(measuring && (live || paced || ticks>hz*3))intervals.push(now-last);
            last=now;
            if(live && now-report>=60000){
              console.log(JSON.stringify({elapsed:Math.floor((now-started)/1000),wave:state.wave,sim,frames:n}));
              report=now;
            }
          }
          drive();
          const before=state.time, t=performance.now();
          const final=!state.spawnQueue && enemies.length===1;
          frame();
          if(!render)cpu.push(performance.now()-t);
          const dt=state.time-before;
          if(final)solo+=dt;
          duration+=dt;sim+=dt;ticks++;n++;
          counts().forEach((v,i)=>peak[i]=Math.max(peak[i],v));
          geometries=Math.max(geometries,renderer.info.memory.geometries);
          textures=Math.max(textures,renderer.info.memory.textures);
          if(live && last-started>=1200000) break;
          if(!live && (ticks>120*hz || duration>120)) break;
          if(!player.alive)throw new Error('Profiling fixture died unexpectedly');
        }
        const row={wave:w,seconds:+duration.toFixed(2),last:+solo.toFixed(2),damage:Math.round(damage),
          peak,geometries,textures,meshes:player.extras?.children.length||0,ap:state.apTier,
          cpu:stats(cpu),frame:stats(intervals),remaining:enemies.length+state.spawnQueue};
        rows.push(row);
        console.log(JSON.stringify(row));
        if(live && last-started>=1200000)break;
        if(live){
          while(state.waveClearTimer>0){
            await new Promise(raf);
            keys.KeyA=keys.KeyW=keys.Space=false;
            const before=state.time;
            frame();
            n++;sim+=state.time-before;
          }
          if(state.mode==='perk')choosePerk(w===3?'handling':'skip');
          if(state.wave!==w+1)throw new Error('Wave transition failed');
          last=performance.now();
        }
      }
      renderView=draw;
      const readable=!gear.hidden && gear.scrollWidth<=gear.clientWidth;
      const end=performance.now();
      player.graceT=0;originalDamage(999);
      while(state.mode==='dying'){if(live || paced)await new Promise(raf);frame();}
      document.getElementById('btnRestart').click();
      draw(camera);
      return {elapsed:(end-started)/1000,frames:n,sim,readable,baseline,restart:{...renderer.info.memory},
        glError:gl.getError(),
        sameMap:initial===JSON.stringify(layout()),counts:counts(),hp:player.hp,wave:state.wave,
        errors:window.__errors,unfinished:rows.filter(r=>r.remaining).map(r=>r.wave)};
    },{live,hz,paced,lighting});
    console.log(JSON.stringify(result));
    assert.deepEqual(errors,[]);
    assert.deepEqual(result.errors,[]);
    assert.equal(result.glError,0);
    assert.deepEqual(result.counts,[0,0,0,0]);
    assert.equal(result.hp,100);
    assert.equal(result.wave,1);
    assert.equal(result.sameMap,true);
    assert.equal(result.readable,true);
    assert.deepEqual(result.restart,result.baseline);
    if(live)assert.ok(result.elapsed>=1200);
    else assert.deepEqual(result.unfinished,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
