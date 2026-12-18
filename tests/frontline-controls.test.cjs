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

async function deploy(t,width=1280,height=720){
  const touch=height<500;
  const p=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,
    deviceScaleFactor:touch?2:1});
  p.setDefaultTimeout(15000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.after(async()=>{await p.close();assert.deepEqual(errors,[]);});
  await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  for(const selector of ['input[value=skirmish]+span','.frontlineOption','#btnStart']){
    if(touch)await p.tap(selector);
    else await p.click(selector);
  }
  await p.waitForFunction(()=>state.mode==='play' && state.large && squad.command && rival.active);
  assert.equal(await p.evaluate(()=>squad.units.length),6);
  assert.equal(await p.evaluate(()=>{
    for(let z=75;z>=35 && squad.units.length<24;z-=5){
      for(let x=-10;x<=10 && squad.units.length<24;x+=5)reinforceSquad('patrol',x,z);
    }
    selectSquad(squad.units);
    updateHUD();
    return squad.units.length;
  }),24);
  return p;
}
const selection=p=>p.evaluate(()=>Array.from(squad.selected,u=>u.id));
const unit=id=>'#squadRoster button:nth-child('+id+')';

async function layout(p){
  const issues=await p.evaluate(()=>{
    const problems=[],rects=[];
    for(const el of document.querySelectorAll('#commandDock button,#orderHint,#basePanel,#minimap,#touchPause,#touchFull,#touchRepair')){
      const r=el.getBoundingClientRect(),id=el.id||el.textContent;
      if(!r.width || !r.height)continue;
      if(r.left<0 || r.right>innerWidth || r.top<0 || r.bottom>innerHeight)problems.push(id+' clipped');
      if(el.tagName==='BUTTON' && (r.width<44 || r.height<44 || el.scrollWidth>el.clientWidth+1))problems.push(id+' size');
      for(const [other,s] of rects)if(Math.min(s.right,r.right)-Math.max(s.left,r.left)>1 &&
        Math.min(s.bottom,r.bottom)-Math.max(s.top,r.top)>1)problems.push(id+' overlaps '+other);
      rects.push([id,r]);
    }
    return problems;
  });
  assert.deepEqual(issues,[]);
}

test('Control groups persist across pages, formation and driving but never inherit replaced vehicles',async t=>{
  const p=await deploy(t);
  await layout(p);
  await p.click(unit(2));
  await p.keyboard.press('[');
  await p.click(unit(24),{modifiers:['Shift']});
  assert.deepEqual(await selection(p),[2,24]);
  await p.keyboard.press('Shift+1');
  await p.click(unit(21));
  await p.keyboard.press('Shift+4');
  await p.keyboard.press('1');
  assert.deepEqual(await selection(p),[2,24]);
  assert.equal(await p.getAttribute('#group1','aria-pressed'),'true');
  await p.keyboard.press('g');
  await p.keyboard.press('4');
  assert.deepEqual(await selection(p),[21]);
  await p.keyboard.press('q');
  assert.equal(await p.isVisible('#squadGroups'),false);
  await p.keyboard.press('q');
  await p.keyboard.press('1');
  assert.deepEqual(await selection(p),[2,24]);
  assert.equal(await p.evaluate(()=>squad.formation),'column');
  const replaced=await p.evaluate(()=>{
    const old=squad.units[23];
    old.graceT=0;
    damagePlayer(999,null,old);
    return reinforceSquad('scout',old.pos.x,old.pos.z)?.id;
  });
  assert.equal(replaced,24);
  await p.keyboard.press('f');
  assert.equal((await selection(p)).length,24);
  await p.click('#group1');
  assert.deepEqual(await selection(p),[2]);
  await p.keyboard.press(']');
  assert.equal(await p.isVisible(unit(7)),true);
  await p.click('#rosterBack');
  assert.equal(await p.isVisible(unit(2)),true);
  await p.evaluate(()=>{centerCommand(0,0,150);updateCommandCamera(0,true);});
  assert.equal(await p.evaluate(()=>camera.position.y),96);
  await p.keyboard.press('1');
  await p.waitForFunction(()=>Math.abs(camTarget.z-player.pos.z)<.5);
  await p.evaluate(()=>startGame());
  assert.equal(await p.textContent('#group1 span'),'+');
  assert.equal(await p.textContent('#group4 span'),'+');
  await p.evaluate(()=>{document.getElementById('frontline').checked=false;startGame();});
  assert.equal(await p.isVisible('#squadGroups'),false);
  await p.keyboard.press('2');
  assert.deepEqual(await selection(p),[2]);
});

async function hold(p,selector){
  const rect=await p.locator(selector).boundingBox();
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
    touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1}]});
  await p.waitForTimeout(550);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
}

for(const [w,h] of [[844,390],[568,320]]){
  test('Tap, hold, replace and recall a group on a '+w+'×'+h+' landscape phone',async t=>{
    const p=await deploy(t,w,h);
    await p.evaluate(safe=>{
      document.body.style.setProperty('--safe-l',safe+'px');
      document.body.style.setProperty('--safe-r',safe+'px');
      state.reserve=true;
      updateHUD();
    },w===844?48:0);
    await layout(p);
    await p.tap('#showGroups');
    await layout(p);
    await p.tap('#group2');
    assert.equal(await p.textContent('#group2 span'),'×24');
    await p.tap('#showGroups');
    const size=await p.locator('#squadRoster button:visible').count();
    assert.equal(size,w===844?6:4);
    for(let i=1;i<24/size;i++)await p.tap('#rosterNext');
    await p.tap(unit(24));
    await hold(p,unit(23));
    assert.deepEqual(await selection(p),[24,23]);
    await p.tap('#showGroups');
    await hold(p,'#group2');
    assert.equal(await p.textContent('#group2 span'),'×2');
    await p.tap('#commandAll');
    await p.tap('#group2');
    assert.deepEqual(await selection(p),[24,23]);
    await p.tap('#touchPause');
    await p.tap('#resume');
    await p.tap('#showGroups');
    await layout(p);
    assert.equal(await p.isVisible(unit(24)),true);
    await p.tap('#commandSwitch');
    assert.deepEqual(await p.evaluate(()=>[squad.command,player.id]),[false,24]);
  });
}
