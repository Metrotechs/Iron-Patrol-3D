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
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  const press=selector=>touch?page.tap(selector):page.click(selector);
  await press('input[value=skirmish]+span');
  await page.fill('#mapSeed','0000002A');
  await press('#btnStart');
  await page.waitForFunction(()=>state.mode==='play' && strategy.active && squad.command && !!rival.hq);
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
  test('Locate Redwing, order an attack, pause and redeploy at '+w+'×'+h,async t=>{
    const p=await deploy(t,w,h),touch=h<500;
    const press=selector=>touch?p.tap(selector):p.click(selector);
    await p.waitForSelector('#findRival');
    assert.equal(await p.isVisible('#launchWave'),false);
    assert.equal(await p.isVisible('#baseWave'),false);
    assert.equal(await p.isVisible('#matchClock'),true);
    assert.equal(await p.textContent('#rivalHP'),'100%');
    assert.deepEqual(await p.evaluate(()=>[waveDelayT,state.spawnQueue,rival.raids,
      recon.nearby(rival.hq.x,rival.hq.z),rival.hq.mesh.visible,enemies.some(e=>e.mesh.visible)]),
      [0,0,0,false,true,false]);
    const issues=await p.evaluate(()=>{
      const issues=[],rects=[];
      for(const e of document.querySelectorAll('#matchClock,#raidStatus,#openBuild,#findRival,#baseStatus,#minimap,#touchPause,#touchFull')){
        const r=e.getBoundingClientRect();
        if(!r.width || !r.height)continue;
        if(e.scrollWidth>e.clientWidth+1 || r.left<0 || r.top<0 || r.bottom>innerHeight || r.right>innerWidth)issues.push(e.id+' clipped');
        if(e.tagName==='BUTTON' && (r.width<44 || r.height<44))issues.push(e.id+' too small');
        for(const other of rects)if(Math.min(r.bottom,other.bottom)-Math.max(r.top,other.top)>1 &&
          Math.min(r.right,other.right)-Math.max(r.left,other.left)>1)issues.push(e.id+' overlap');
        rects.push(r);
      }
      return issues;
    });
    assert.deepEqual(issues,[]);
    await press('#openBuild');
    if(touch)await press('#findRival');
    else await p.keyboard.press('End');
    await p.waitForFunction(()=>!baseUI.open && Math.abs(camTarget.z-rival.hq.z-6)<.2);
    const [x,z]=await p.evaluate(()=>[rival.hq.x,rival.hq.z]);
    await ground(p,x,z,touch);
    await p.waitForFunction(()=>squad.units.every(u=>u.assault===rival.hq));
    if(touch)await press('#touchPause');
    else await p.keyboard.press('p');
    const snapshot=()=>p.evaluate(()=>[state.time,rival.nextRaid,rival.credits,rival.buildings.map(b=>b.progress)]);
    const paused=await snapshot();
    await p.waitForTimeout(130);
    assert.deepEqual(await snapshot(),paused);
    assert.match(await p.innerText('#pauseProgress'),/SKIRMISH [0-9]+:[0-5][0-9]/);
    await press('#resume');
    await press('#commandHalt');
    if(touch)await press('#findHQ');
    else await p.keyboard.press('Home');
    await p.waitForFunction(()=>Math.abs(camTarget.z-strategy.hq.z+5)<.2);
    assert.equal(await p.evaluate(()=>squad.units.some(u=>u.assault)),false);
    await p.evaluate(()=>rival.hit(rival.hq,1000));
    assert.equal((await p.innerText('#over h2')).toLowerCase(),'victory');
    assert.equal(await p.isVisible('#basePanel'),false);
    await press('#btnRestart');
    await p.waitForFunction(()=>rival.active && rival.hq.alive && !state.victory);
    assert.equal(await p.evaluate(()=>rival.raids),0);
  });
}

test('Best skirmish time survives later losses and the other modes keep separate records',async t=>{
  const p=await deploy(t,1280,720);
  const a=await p.evaluate(()=>{
    const win=t=>{startGame();state.time=t;rival.hit(rival.hq,1000);};
    win(72.3);win(62.1);win(91);
    startGame();state.score=3000;
    strategy.hit(strategy.hq,1000);
    gameOver();
    const loss=[state.victory,document.querySelector('#over h2').textContent,
      document.getElementById('lossCause').textContent];
    const saved=readBest('depot','skirmish');
    returnToMenu();
    const best=document.getElementById('bestWave').textContent;
    return [loss,saved.fastest,saved.score,best,readBest('depot','strategy'),readBest('depot',true),readBest('depot')];
  });
  assert.deepEqual(a,[[false,'Defeat','Headquarters destroyed'],63,3000,'1:03',null,null,null]);
  await p.reload();
  await p.click('input[value=skirmish]+span');
  assert.equal(await p.innerText('#bestWave'),'1:03');
  await p.click('input[value=strategy]+span');
  await p.click('#btnStart');
  await p.waitForSelector('#launchWave');
  assert.deepEqual(await p.evaluate(()=>[state.victory,rival.active,!!rival.hq,rival.buildings.length,
    enemies.length,waveDelayT>0,document.getElementById('waveTitle').textContent]),[false,false,false,0,0,true,'WAVE']);
  assert.equal(await p.isVisible('#findRival'),false);
});
