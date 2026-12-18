'use strict';
// A sustained tactical workload. Give both sides extra health so the same
// 48 vehicles are present from the warm-up through the final sample.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']});
  try{
    const damaged=process.env.DAMAGED==='1',air=process.env.AIR==='1';
    for(const [width,height,quality,touch] of [[1280,720,'high',false],[1920,1080,'high',false],[844,390,'medium',true]]){
      const p=await b.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1});
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
      await p.waitForFunction(()=>window.__api);
      const report=await p.evaluate(async ({q,damaged,air})=>{
        AU.muted=true;
        adaptiveControl.checked=false;
        statsControl.checked=true;
        applyGraphics(q,'clear');
        state.seed=42;Math.random=seededVisuals(179);
        document.querySelector('input[value=strategy]').checked=true;
        document.getElementById('frontline').checked=true;
        startGame();waveDelayT=999;
        for(let i=0;i<24;i++){
          const x=(i%8-3.5)*3.65,z=4.6+Math.floor(i/8)*3.65;
          const unit=squad.units[i] || reinforceSquad(['scout','patrol','guardian'][i%3],x,68+z);
          if(!unit)throw Error('Could not place unit '+i);
          unit.pos.set(x,0,68+z);
          unit.mesh.position.copy(unit.pos);
          unit.h=unit.aimH=Math.PI;
          unit.hp=unit.maxHp=10000;
          unit.cd=i*.03;
          const e=spawnEnemy(2,['standard','rival','heavy'][i%3],{x,z:68-z});
          e.hp=e.maxHp=10000;
        }
        if(damaged){
          // Keep the same current health and combat workload. Start every
          // engine smoking and give the close models four plate impacts.
          for(const u of [...squad.units,...enemies]){
            u.maxHp=30000;
            const p=u.pos||u;
            for(const [x,z] of [[0,1],[1,0],[0,-1],[-1,0]]){
              battleWear.hit(u,{x:p.x+x,z:p.z+z});
            }
          }
        }
        if(air){
          strategy.credits=5000;
          airWing.start();
          let pad;
          for(let z=80;z<100 && !pad;z+=2)for(let x=8;x<26 && !pad;x+=2){
            if(!strategy.check('helipad',x,z).reason)pad=strategy.place('helipad',x,z);
          }
          if(!pad)throw Error('No helipad site');
          strategy.work(pad,10);
          for(const id of ['viper','titan','condor','viper','falcon']){
            if(!airWing.produce(id))throw Error('Aircraft queue rejected '+id);
            // Prime production without advancing combat or the wave timer.
            pad.flight.time=0;
            airWing.step(.01);
          }
          for(const [i,f] of airWing.friends.entries()){
            f.x=i*6-15;f.z=69;
            f.hp=10000;
            airWing.order(f,'Patrol',{x:f.x,z:57});
          }
        }
        selectSquad(squad.units);
        centerCommand(0,68,38);
        updateCommandCamera(0,true);
        const next=()=>new Promise(requestAnimationFrame);
        for(let i=0;i<50;i++)await next();
        const ms=[];
        let calls=0,last=performance.now(),peak=0;
        for(let i=0;i<180;i++){
          if(i%45===0)explode(6,68,4,0,1.1);
          await next();
          const now=performance.now();
          ms.push(now-last);last=now;
          calls+=renderer.info.render.calls;
          peak=Math.max(peak,bullets.length);
        }
        ms.sort((a,b)=>a-b);
        const mean=ms.reduce((a,v)=>a+v)/ms.length;
        const smoke=scene.getObjectByName('Engine smoke');
        return {quality:q,damaged,aircraft:airWing.friends.length,puffs:smoke.count,viewport:innerWidth,buffer:canvas.width,touch:touchMode,units:industry.living(),opponents:enemies.length,
          mean:+mean.toFixed(2),fps:+(1000/mean).toFixed(1),p95:+ms[170].toFixed(2),max:+ms[179].toFixed(2),
          calls:Math.round(calls/180),peakShots:peak,glError:renderer.getContext().getError()};
      },{q:quality,damaged,air});
      console.log(JSON.stringify(report));
      assert.equal(report.glError,0);
      assert.equal(report.aircraft,air?6:0);
      assert.equal(report.units+report.opponents,48);
      assert.ok(report.peakShots>0);
      if(damaged)assert.ok(report.puffs>0 && report.puffs<=256);
      assert.deepEqual(errors,[]);
      await p.close();
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
