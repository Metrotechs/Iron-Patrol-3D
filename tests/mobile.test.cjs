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
