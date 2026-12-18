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

for(const [w,h] of [[1280,720],[844,390],[568,320]]){
  test('Build, research, cancel, deploy and take control at '+w+'×'+h,async t=>{
    const p=await deploy(t,w,h),touch=h<500;
    const press=selector=>touch?p.tap(selector):p.click(selector);
    await p.evaluate(()=>{
      waveDelayT=999;
      strategy.credits=1500;
      strategy.work(strategy.place('plant',-12,16),10);
    });
    await press('#openBuild');
    await press('[data-plan=factory]');
    await ground(p,20,0,touch);
    if(touch)await press('#placeSite');
    await p.waitForFunction(()=>strategy.buildings.some(b=>b.type==='factory') && !baseUI.open);
    await p.evaluate(()=>{
      window.factory=strategy.buildings.find(b=>b.type==='factory');
      strategy.work(factory,10);
      window.lab=strategy.place('lab',-20,0);
      strategy.work(lab,10);
      updateHUD();
    });
    if(touch)await press('#showLab');
    else await p.keyboard.press('t');
    assert.equal(await p.getAttribute('[data-project=armor]','aria-disabled'),'true');
    const check=()=>p.evaluate(()=>{
      const problems=[],rects=[];
      for(const el of document.querySelectorAll('#baseDock button,#touchPause,#touchFull,#commandDock button,#basePanel,#minimap')){
        const r=el.getBoundingClientRect(),id=el.id||el.dataset.project||el.dataset.slot||el.textContent;
        if(!r.width || !r.height)continue;
        if(r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight)problems.push(id+' clipped');
        if(el.tagName==='BUTTON' && (r.height<44 || r.width<44 || el.scrollWidth>el.clientWidth+1))problems.push(id+' size');
        for(const other of rects)if(Math.min(r.right,other.right)-Math.max(r.left,other.left)>1 &&
          Math.min(r.bottom,other.bottom)-Math.max(r.top,other.top)>1)problems.push(id+' overlap');
        rects.push(r);
      }
      return problems;
    });
    assert.deepEqual(await check(),[]);
    // Physically tap a locked card. A locator click waits for aria-disabled to clear.
    const r=await p.locator('[data-project=armor]').boundingBox();
    if(touch)await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
    else await p.mouse.click(r.x+r.width/2,r.y+r.height/2);
    assert.equal(await p.evaluate(()=>lab.queue.length),0);
    await press('[data-project=survey]');
    await press('[data-slot="0"]');
    assert.equal(await p.evaluate(()=>lab.queue.length),0);
    await press('[data-project=survey]');
    await p.evaluate(()=>industry.tick(lab,9));
    await p.waitForFunction(()=>document.querySelector('[data-project=survey]').dataset.state==='done');
    if(touch){
      await press('#cancelBuild');
      await press('#showFactory');
    }else await p.keyboard.press('y');
    await press('[data-project=scout]');
    await press('[data-project=patrol]');
    await press('[data-project=patrol]');
    assert.deepEqual(await check(),[]);
    assert.equal(await p.getAttribute('[data-project=scout]','aria-disabled'),'true');
    if(touch){
      await press('#touchPause');
      assert.equal(await p.isVisible('#workshop'),false);
      await press('#resume');
    }else await p.keyboard.press('Escape');
    assert.deepEqual(await p.evaluate(()=>{
      const jobs=factory.queue.map(j=>j.id);
      for(let i=0;i<3;i++)industry.tick(factory,10);
      updateHUD();
      return [jobs,baseUI.open,squad.units.some(u=>u.order),squad.units.length];
    }),[['scout','patrol','patrol'],false,false,6]);
    await p.waitForSelector('#squadRoster button:nth-child(6)');
    assert.deepEqual(await check(),[]);
    if(touch)await press('#squadRoster button:nth-child(4)');
    else await p.keyboard.press('4');
    await press('#commandSwitch');
    assert.deepEqual(await p.evaluate(()=>[squad.command,player.id,player.modelType]),[false,4,'scout']);
  });
}
