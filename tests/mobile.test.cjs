'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

let browser;
before(async()=>{
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',
    args:['--mute-audio','--enable-unsafe-swiftshader']});
});
after(async()=>{await browser?.close();});

async function phone(t,width,height){
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,
    hasTouch:true,isMobile:true});
  const errors=[];
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.after(async()=>{
    await p.close();
    assert.deepEqual(errors,[]);
  });
  await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  await p.waitForFunction(()=>window.__api);
  await p.locator('body.touch').waitFor();
  return p;
}

async function deploy(p){
  await p.tap('#btnStart');
  await p.waitForFunction(()=>state.mode==='play');
  // Keep opponents out of these input checks while rendering real frames.
  await p.evaluate(()=>{waveDelayT=999;});
  for(const selector of ['#driveStick','#aimStick','#touchPause']){
    const box=await p.locator(selector).boundingBox();
    const {width,height}=p.viewportSize();
    assert.ok(box && box.width>=40 && box.height>=40 && box.x>=0 && box.y>=0 &&
      box.x+box.width<=width && box.y+box.height<=height,selector+' must fit the phone');
  }
  assert.equal(await p.isVisible('#hint'),false);
  assert.match(await p.evaluate(()=>openings[0].hint),/drive.+aim & fire/i);
}

// Playwright's touchscreen.tap only supports one finger. Dispatch both contacts
// through Chromium so the browser performs hit testing and pointer capture.
async function holdSticks(p){
  const cdp=await p.context().newCDPSession(p);
  const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const contacts=await p.evaluate(()=>['driveStick','aimStick'].map((id,i)=>{
    const r=document.getElementById(id).getBoundingClientRect();
    return {id:i+1,x:r.left+r.width/2,y:r.top+r.height/2};
  }));
  await send('touchStart',contacts);
  contacts[0].y+=36;
  contacts[1].x+=36;
  await send('touchMove',contacts);
  await p.waitForFunction(()=>player.vel.z>2.5 && Math.sin(player.aimH)>.9 && player.cd>0);
  return {
    releaseAim:()=>send('touchEnd',[contacts[1]]),
    async finish(type){
      await send(type,[]);
      await cdp.detach();
    }
  };
}

async function assertIdle(p){
  // Allow normal coasting and one reload period. Any held input should
  // produce another shot or accelerate the vehicle during this interval.
  const start=await p.evaluate(()=>state.time);
  await p.waitForFunction(t=>state.time>t+1,start);
  assert.deepEqual(await p.evaluate(()=>[player.cd,player.vel.length()<2.5]),[0,true]);
}

test('landscape supports simultaneous drive and aim, release, cancel and pause',async t=>{
  const p=await phone(t,844,390);
  await deploy(p);
  const sticks=await holdSticks(p);
  await sticks.releaseAim();
  const start=await p.evaluate(()=>state.time);
  await p.waitForFunction(t=>state.time>t+.5,start);
  assert.deepEqual(await p.evaluate(()=>[player.cd,player.vel.z>4]),[0,true]);
  await sticks.finish('touchEnd');
  await assertIdle(p);
  const next=await holdSticks(p);
  await next.finish('touchCancel');
  await assertIdle(p);
  await p.tap('#touchPause');
  await p.locator('#pausedTag').waitFor();
  const time=await p.evaluate(()=>state.time);
  await p.tap('#quietMode');
  assert.equal(await p.evaluate(()=>state.time),time);
  await p.tap('#resume');
  await assertIdle(p);
});

test('portrait blocks play and rotating a live run requires a deliberate resume',async t=>{
  const p=await phone(t,390,844);
  await p.locator('#rotatePrompt').waitFor();
  await p.setViewportSize({width:844,height:390});
  await p.locator('#rotatePrompt').waitFor({state:'hidden'});
  await deploy(p);
  const sticks=await holdSticks(p);
  await p.setViewportSize({width:390,height:844});
  await p.locator('#rotatePrompt').waitFor();
  await p.waitForFunction(()=>state.paused);
  const time=await p.evaluate(()=>state.time);
  await sticks.finish('touchEnd');
  await p.setViewportSize({width:844,height:390});
  await p.locator('#resume').waitFor();
  assert.deepEqual(await p.evaluate(()=>[state.paused,state.time]),[true,time]);
  await p.tap('#resume');
  await assertIdle(p);
});

test('small phone can select Recovery, use the stored kit and redeploy',async t=>{
  const p=await phone(t,667,375);
  await deploy(p);
  await p.evaluate(()=>{waveDelayT=0;state.wave=3;offerPerk();});
  await p.tap('[data-perk="recovery"]');
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.wave,state.perk]),['play',4,'recovery']);
  await p.evaluate(()=>{
    state.spawnTimer=999;
    dropPickup(player.pos.x,player.pos.z);
    updatePickups(0);
    player.graceT=0;
    damagePlayer(40);
  });
  await p.tap('#touchRepair');
  assert.deepEqual(await p.evaluate(()=>[player.hp,state.reserve,player.cd]),[90,false,0]);
  await p.evaluate(()=>{player.graceT=0;damagePlayer(100);});
  await p.tap('#btnRestart');
  await p.locator('#driveStick').waitFor();
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.perk,player.hp,player.cd,
    renderer.getContext().getError()]),['play',null,100,0,0]);
});

// Use real touch contacts, including simultaneous off-center thumb landings.
async function thumbs(p){
  const cdp=await p.context().newCDPSession(p);
  const pads=await p.evaluate(()=>['driveStick','aimStick'].map(id=>{
    const r=document.getElementById(id).getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2,width:r.width};
  }));
  return async(type,...points)=>{
    const touchPoints=points.map(([x,y],i)=>({
      id:i+1,x:pads[i].x+x*pads[i].width,y:pads[i].y+y*pads[i].width
    }));
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    // The browser can coalesce moves until the next animation frame.
    if(type==='touchMove')await p.evaluate(()=>new Promise(done=>
      requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    if(!points.length)await cdp.detach();
  };
}

test('resting thumbs stay neutral, light pressure aims without firing and the outer ring retains full speed',async t=>{
  const p=await phone(t,844,390);
  await deploy(p);
  const send=await thumbs(p);
  const controls=()=>p.evaluate(()=>[driveStick.power,aimStick.power,aimStick.trigger]);
  await send('touchStart',[.10,0],[-.11,0]);
  await send('touchMove',[.15,.03],[-.06,.03]);
  assert.deepEqual(await controls(),[0,0,false]);
  await send('touchMove',[.10,.18],[.07,0]);
  await p.waitForFunction(()=>Math.sin(player.aimH)>.99);
  const [drive,aim,trigger]=await controls();
  assert.ok(drive>.1 && drive<.23 && aim>.1 && aim<.23);
  assert.equal(trigger,false);
  assert.deepEqual(await p.evaluate(()=>[player.cd,bullets.length]),[0,0]);
  await send('touchMove',[.10,.41],[.18,0]);
  await p.waitForFunction(()=>player.cd>0);
  assert.equal((await controls())[0],1);
  await send('touchMove',[.10,.41],[.09,0]);
  assert.equal((await controls())[2],true,'small fluctuations do not interrupt held fire');
  await send('touchMove',[.10,.41],[.03,0]);
  assert.equal((await controls())[2],false);
  await send('touchCancel');
  assert.deepEqual(await controls(),[0,0,false]);
});

test('small sideways nudges stay slow while aiming, with full lock still available',async t=>{
  const p=await phone(t,844,390);
  await deploy(p);
  // Sample the actual hull turn from a fresh contact before it can align
  // with the stick in fixed views. Keep the aim thumb below the fire ring.
  const rate=()=>p.evaluate(()=>{
    player.h=cameraRig.mode==='chase'?0:cameraRig.yaw;
    const start=player.h;
    updatePlayer(1/60);
    return (player.h-start)*60*180/Math.PI;
  });
  for(const mode of ['overhead','action','trackside','chase']){
    await p.evaluate(mode=>{setCameraMode(mode);resetCamera();},mode);
    for(const side of [-1,1]){
      const send=await thumbs(p);
      await send('touchStart',[0,0],[0,0]);
      await send('touchMove',[side*.12,0],[.17,0]);
      const sign=mode==='chase'?-side:side;
      const slow=sign*await rate();
      assert.ok(slow>0 && slow<12,mode+' nudge: '+slow);
      assert.ok(await p.evaluate(()=>aimStick.power>0 && !aimStick.trigger));
      await send('touchMove',[side*.4,0],[.17,0]);
      assert.ok(Math.abs(sign*await rate()-2.4*180/Math.PI)<.01,mode+' full turn');
      await send('touchEnd');
      assert.equal(await rate(),0);
    }
  }
});

test('small heading corrections ease in across frame rates and drive presets',async t=>{
  const p=await phone(t,844,390);
  await deploy(p);
  const samples=await p.evaluate(()=>[30,60,120].map(hz=>{
    driveStick.power=1;
    const turns=['gentle','soft','original'].map(setting=>{
      driveStick.profile=stickProfiles[setting];
      const step=2.4/hz;
      const initial=stickTurn(.18,step)*2.4;
      let remaining=.18;
      for(let i=0;i<hz;i++)remaining-=stickTurn(remaining,step)*step;
      return {initial,remaining};
    });
    driveStick.power=0;
    return turns;
  }));
  for(const [gentle,soft,original] of samples){
    assert.ok(gentle.initial>.4 && gentle.initial<.6);
    assert.ok(soft.initial>0 && soft.initial<gentle.initial);
    assert.ok(gentle.remaining>=0 && gentle.remaining<.015);
    assert.ok(soft.remaining>=0 && soft.remaining<.03);
    assert.equal(original.initial,2.4);
  }
});

test('Chase filters tiny drift and steers progressively at 30, 60 and 120 Hz',async t=>{
  const p=await phone(t,568,320);
  await p.selectOption('#menu [data-camera]','chase');
  await deploy(p);
  const send=await thumbs(p);
  await send('touchStart',[0,0]);
  await send('touchMove',[.06,-.4]);
  await p.waitForFunction(()=>player.vel.z>2);
  assert.ok(Math.abs(await p.evaluate(()=>player.h))<.001);
  const curves=await p.evaluate(()=>{
    return [30,60,120].map(hz=>[.05,.3,.6,1.2].map(delta=>{
      const step=2.4/hz;
      return stickTurn(delta,step)*step*hz;
    }));
  });
  for(const [straight,slight,medium,full] of curves){
    assert.equal(straight,0);
    assert.ok(slight>.04 && slight<.13 && medium>slight && medium<full);
    assert.ok(Math.abs(full-2.4)<.001);
  }
  await send('touchMove',[.37,-.21]);
  await p.waitForFunction(()=>player.h<-.25);
  await send('touchEnd');
});

test('independent thumb settings fit a compact pause, persist and safely reject broken saves',async t=>{
  const p=await phone(t,568,320);
  await deploy(p);
  await p.evaluate(()=>{for(let i=2;i<=18;i++)unlockNextWeapon(i);});
  await p.tap('#touchPause');
  const time=await p.evaluate(()=>state.time);
  for(const selector of ['#driveSensitivity','#aimSensitivity','#resume']){
    const box=await p.locator(selector).boundingBox();
    assert.ok(box && box.y>=0 && box.y+box.height<=320,selector);
  }
  await p.selectOption('#driveSensitivity','soft');
  await p.selectOption('#aimSensitivity','original');
  assert.equal(await p.evaluate(()=>state.time),time);
  await p.reload();
  await p.waitForFunction(()=>window.__api);
  await deploy(p);
  const send=await thumbs(p);
  await send('touchStart',[0,0],[0,0]);
  await send('touchMove',[0,.2],[.2,0]);
  const [slow,original,fire]=await p.evaluate(()=>[driveStick.power,aimStick.power,aimStick.trigger]);
  assert.ok(slow>0 && slow<.11);
  assert.ok(Math.abs(original-(.2/.31-.18)/.82)<.04 && fire);
  await send('touchEnd');
  await p.evaluate(()=>writeSave('sticks',{driveSensitivity:'constructor',aimSensitivity:['original']}));
  await p.reload();
  await p.waitForFunction(()=>window.__api);
  for(const id of ['driveSensitivity','aimSensitivity'])assert.equal(await p.inputValue('#'+id),'gentle');
});
