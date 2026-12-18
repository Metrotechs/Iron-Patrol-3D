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

async function deploy(t,width,height){
  const touch=height<500;
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  const press=selector=>touch?page.tap(selector):page.click(selector);
  await press('input[value=strategy]+span');
  await page.fill('#mapSeed','0000002A');
  await press('#btnStart');
  await page.waitForFunction(()=>state.mode==='play' && strategy.active && squad.command && !!strategy.hq);
  assert.equal(await page.isVisible('#openBuild'),true);
  return page;
}

async function ground(p,x,z,touch=false){
  const [a,b]=await p.evaluate(([x,z])=>{
    projectContact(x,0,z);
    return [(screenPos.x+1)*innerWidth/2,(1-screenPos.y)*innerHeight/2];
  },[x,z]);
  if(touch)await p.touchscreen.tap(a,b);
  else await p.mouse.click(a,b);
}

test('Strategy desktop controls preview, build, inspect and recycle without moving the squad',async t=>{
  const p=await deploy(t,1280,720);
  await p.keyboard.press('b');
  await p.click('[data-plan=plant]');
  await ground(p,0,12);
  await p.waitForFunction(()=>document.querySelector('#buildHint').textContent==='Ground blocked');
  assert.equal(await p.evaluate(()=>strategy.buildings.length),1);
  await ground(p,-12,16);
  await p.waitForFunction(()=>strategy.buildings.length===2 && !baseUI.open);
  assert.equal(await p.evaluate(()=>squad.units.some(u=>u.order)),false);
  await ground(p,-12,16);
  await p.click('#recycleSite');
  assert.equal(await p.innerText('#recycleSite').then(s=>s.toLowerCase()),'confirm');
  await p.click('#recycleSite');
  assert.equal(await p.evaluate(()=>strategy.buildings.length),1);
  await p.keyboard.press('b');
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>[baseUI.open,state.paused]),[false,false]);
  await p.click('#launchWave');
  await p.waitForFunction(()=>waveDelayT<=0 && enemies.length>0);
  await p.keyboard.press('q');
  assert.equal(await p.isVisible('#driverHQ'),true);
  await p.keyboard.press('q');
  await p.keyboard.press('Home');
  await p.waitForFunction(()=>Math.abs(camTarget.z-(strategy.hq.z-5))<.1);
});

for(const [w,h] of [[568,320],[844,390]]){
  test('Strategy landscape placement, pause and driver handoff at '+w+'×'+h,async t=>{
    const p=await deploy(t,w,h);
    await p.tap('#openBuild');
    const issues=await p.evaluate(()=>{
      const issues=[];
      const rects=[];
      const query='#openBuild,#launchWave,#baseDock button,#minimap,#touchPause,#touchFull';
      for(const el of document.querySelectorAll(query)){
        const r=el.getBoundingClientRect(),id=el.id || el.dataset.plan;
        if(!r.width)continue;
        if(r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight)issues.push(id+' clipped');
        if(r.height<44 || r.width<44 || el.scrollWidth>el.clientWidth+1)issues.push(id+' size');
        for(const other of rects)if(Math.min(r.right,other.right)-Math.max(r.left,other.left)>1 &&
          Math.min(r.bottom,other.bottom)-Math.max(r.top,other.top)>1)issues.push(id+' overlap');
        rects.push(r);
      }
      return issues;
    });
    assert.deepEqual(issues,[]);
    assert.equal(await p.evaluate(()=>strategy.buildings.length),1);
    await p.tap('#placeSite');
    await p.waitForFunction(()=>strategy.buildings.length===2 && !baseUI.open);
    await p.tap('#openBuild');
    await p.tap('[data-plan=sentry]');
    await ground(p,0,0,true);
    assert.equal(await p.isDisabled('#placeSite'),true);
    await ground(p,20,0,true);
    assert.equal(await p.isEnabled('#placeSite'),true);
    assert.equal(await p.evaluate(()=>strategy.buildings.length),2);
    await p.tap('#placeSite');
    await p.waitForFunction(()=>strategy.buildings.length===3);
    await p.tap('#openBuild');
    await p.tap('#touchPause');
    assert.equal(await p.isVisible('#baseDock'),false);
    const pause=await p.evaluate(()=>[state.time,strategy.credits,strategy.buildings[1].progress]);
    await p.waitForTimeout(120);
    assert.deepEqual(await p.evaluate(()=>[state.time,strategy.credits,strategy.buildings[1].progress]),pause);
    await p.tap('#resume');
    await p.tap('#commandSwitch');
    assert.equal(await p.isVisible('#basePanel'),false);
    await p.tap('#commandSwitch');
    assert.equal(await p.isVisible('#openBuild'),true);
    assert.deepEqual(await p.evaluate(()=>strategy.buildings.map(b=>b.type)),['hq','extractor','sentry']);
  });
}
