'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

async function checkTargets(p){
  const bounds=await p.locator('#touchControls :is(.stick,button):visible').evaluateAll(controls=>
    controls.map(el=>({id:el.id,...el.getBoundingClientRect().toJSON()})));
  const {width,height}=p.viewportSize();
  for(const id of ['driveStick','aimStick','touchCamera','touchPause','touchRepair']){
    assert.ok(bounds.some(b=>b.id===id),id+' is missing');
  }
  for(const [i,a] of bounds.entries()){
    assert.ok(a.width>=40 && a.height>=40 && a.left>=0 && a.right<=width &&
      a.top>=0 && a.bottom<=height,a.id+' must fit on screen');
    for(const b of bounds.slice(i+1)){
      assert.ok(a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top,
        a.id+' overlaps '+b.id);
    }
  }
}

async function driveAndAimInChase(p){
  // At deployment the hull points along +Z. Looking over its back, screen
  // up now means +Z and screen right means -X, opposite the overhead view.
  await p.waitForFunction(()=>Math.cos(cameraRig.yaw)<-.999);
  const contacts=await p.evaluate(()=>['driveStick','aimStick'].map((id,i)=>{
    const r=document.getElementById(id).getBoundingClientRect();
    return {id:i+1,x:r.left+r.width/2,y:r.top+r.height/2};
  }));
  const cdp=await p.context().newCDPSession(p);
  const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',contacts);
  contacts[0].y-=36;
  contacts[1].x+=36;
  await send('touchMove',contacts);
  await p.waitForFunction(()=>player.vel.z>2.5 && Math.sin(player.aimH)<-.9 && player.cd>0);
  // Keep the aim thumb still while turning right. The turret must follow
  // the rotating view, not the original world direction.
  contacts[0].x+=36;
  await send('touchMove',contacts);
  await p.waitForFunction(()=>player.h<-.7 && Math.sin(cameraRig.yaw)>.45 &&
    Math.sin(player.aimH-cameraRig.yaw)>.95);
  await send('touchEnd',[]);
  await cdp.detach();
}

test('compact landscape controls cycle views, steer in Chase and switch while paused',async t=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',
    args:['--mute-audio','--enable-unsafe-swiftshader']});
  const errors=[];
  t.after(async()=>{
    await browser.close();
    assert.deepEqual(errors,[]);
  });
  const p=await browser.newPage({viewport:{width:568,height:320},deviceScaleFactor:2,
    hasTouch:true,isMobile:true});
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  await p.tap('#btnStart');
  await p.waitForFunction(()=>state.mode==='play');
  await p.evaluate(()=>{waveDelayT=999;state.perk='recovery';state.reserve=true;});
  await p.locator('#touchRepair').waitFor();
  await checkTargets(p);
  assert.equal(await p.evaluate(()=>cameraRig.mode),'overhead');
  for(const mode of ['action','chase','trackside','overhead']){
    await p.tap('#touchCamera');
    assert.equal(await p.evaluate(()=>cameraRig.mode),mode);
    if(mode==='chase')await driveAndAimInChase(p);
  }
  await p.tap('#touchPause');
  const paused=await p.evaluate(()=>state.time);
  assert.equal(await p.isVisible('#touchCamera'),false);
  await p.selectOption('#pausedTag [data-camera]','trackside');
  assert.deepEqual(await p.evaluate(()=>[state.paused,state.time,cameraRig.mode]),
    [true,paused,'trackside']);
  await p.tap('#resume');
  await p.waitForFunction(t=>state.time>t,paused);
  assert.deepEqual(await p.evaluate(()=>[cameraRig.mode,driveStick.power,aimStick.power]),
    ['trackside',0,0]);
  await p.tap('#touchCamera');
  assert.equal(await p.evaluate(()=>cameraRig.mode),'overhead');
});
