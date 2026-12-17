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

async function deploy(t,width,height,touch){
  const p=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,
    deviceScaleFactor:touch?2:1});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.after(async()=>{
    await p.close();
    assert.deepEqual(errors,[]);
  });
  await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  if(touch)await p.tap('#btnStart');
  else await p.click('#btnStart');
  await p.waitForFunction(()=>state.mode==='play');
  return p;
}

// Skip the encounter but let the live wave timer decide when to open the panel.
async function offer(p,wave){
  const time=await p.evaluate(n=>{
    // A slow browser may have already spawned the next wave while
    // Playwright inspected the previous choice. Skip that fight too.
    clearEnemyModels();enemies.length=0;clearBullets();
    waveDelayT=0;
    startWave(n);
    state.spawnQueue=0;
    state.waveClearTimer=.02;
    updateWaves(.05);
    return state.time;
  },wave);
  assert.equal(await p.isVisible('#perks'),true,'expected choices after wave '+wave);
  assert.match(await p.innerText('#perkResult'),new RegExp('wave '+wave+'\\b','i'));
  assert.match(await p.innerText('#perkTitle'),wave===3?/perk/i:/upgrade/i);
  assert.equal(await p.locator('#perks .options button:visible').count(),3);
  assert.equal(await p.locator('#perks [data-perk=skip]:visible').count(),1);
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.time]),['perk',time]);
}

// Test the layout before a tap can scroll a clipped choice into view.
async function checkLayout(p,selector,count){
  const boxes=await p.locator(selector).evaluateAll(nodes=>nodes.map(el=>({
    name:el.id||el.innerText,rect:el.getBoundingClientRect().toJSON(),
    fits:el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1,
    readable:el.tagName!=='BUTTON' || (parseFloat(getComputedStyle(el).fontSize)>=12 && el.innerText.trim().length>0)
  })));
  assert.equal(boxes.length,count);
  const {width,height}=p.viewportSize();
  for(const [i,{name,rect:a,fits,readable}] of boxes.entries()){
    assert.ok(a.width && a.height && a.left>=0 && a.top>=0 && a.right<=width &&
      a.bottom<=height && fits && readable,name+' clipped or unreadable');
    for(const {name:other,rect:b} of boxes.slice(i+1)){
      assert.ok(a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top,
        name+' overlaps '+other);
    }
  }
}

for(const [width,height] of [[568,320],[844,390]]){
  test('recurring choices and boss HUD fit '+width+'×'+height+' touch play',async t=>{
    const p=await deploy(t,width,height,true);
    await offer(p,3);
    const panel='#perkResult,#perkTitle,#perkNote,#perks button';
    await checkLayout(p,panel,7);
    await p.tap('[data-perk=handling]');
    await offer(p,6);
    assert.equal(await p.isVisible('#touchControls'),false);
    await checkLayout(p,panel,7);
    assert.match(await p.innerText('#perkNote'),/wave 7/i);
    await p.tap('#perks [data-perk=plating]');
    assert.deepEqual(await p.evaluate(()=>[state.mode,state.wave,state.perk,player.maxHp]),
      ['play',7,'handling',115]);
    assert.equal(await p.isVisible('#driveStick'),true);
    await p.evaluate(()=>{
      startWave(15);
      state.spawnQueue=0;
      spawnEnemy(15,'elite',{x:0,z:-10});
      updateHUD();
      // Measure the banner after its slide-in, before it fades.
      for(const anim of document.getElementById('announce').getAnimations()){
        anim.pause();anim.currentTime=500;
      }
    });
    assert.match(await p.innerText('#elite strong'),/frost warden/i);
    assert.ok((await p.innerText('#eliteState')).trim());
    await checkLayout(p,'#elite strong,#eliteState,#elite .meter',3);
    await checkLayout(p,'#topleft,#elite,#announce,#topright,#minimap',5);
  });
}

test('number keys and Escape resolve successive offers without replacing the first perk',async t=>{
  const p=await deploy(t,1280,720,false);
  const expected={};
  for(const [wave,key,pick] of [[3,'2'],[6,'1','plating'],[9,'2','magnet'],[12,'3','bounty'],[15,'Escape']]){
    if(wave===12)await p.waitForFunction(()=>enemies.length>0);
    await offer(p,wave);
    await p.keyboard.press(key);
    assert.deepEqual(await p.evaluate(()=>[state.mode,state.wave,state.perk]),['play',wave+1,'handling']);
    assert.equal(await p.isVisible('#perks'),false);
    if(pick)expected[pick]=1;
    const levels=await p.evaluate(()=>Object.fromEntries(Object.entries(perkLevels).filter(([,n])=>n)));
    assert.deepEqual(levels,expected);
  }
});
