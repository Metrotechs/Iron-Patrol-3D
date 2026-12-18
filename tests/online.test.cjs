'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');

let first,second;
before(async()=>{
  const launch=channel=>chromium.launch({channel,args:['--mute-audio','--enable-unsafe-swiftshader']});
  first=await launch(process.env.BROWSER_CHANNEL || 'chrome');
  second=process.env.PEER_BROWSER?await launch(process.env.PEER_BROWSER):first;
});
after(async()=>{
  if(second!==first)await second?.close();
  await first?.close();
});

async function client(t,browser,touch=false,arena=null){
  // browser.newPage creates a separate context with no shared storage.
  const page=await browser.newPage({
    viewport:touch?{width:844,height:390}:{width:1280,height:720},
    hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1
  });
  page.setDefaultTimeout(30000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  const press=selector=>touch?page.tap(selector):page.click(selector);
  await page.fill('#mapSeed',touch?'12345678':'0000002A');
  if(arena){
    await press('#allFields');
    await press('[data-field='+arena+']');
  }else if(touch)await press('input[value=yard]+span');
  await press('#onlinePlay');
  await press('label[for=netLocal]');
  assert.equal(await page.isChecked('#netLocal'),true);
  await press(touch?'#netJoin':'#netHost');
  return page;
}

// Pass codes directly between the two textareas. Leave the system clipboard alone
// and keep private connection details out of the test output, even on failure.
async function relay(from,to){
  await from.waitForSelector('#netOut');
  const code=await from.inputValue('#netOut');
  assert.ok(code.length>0 && code.length<=4096);
  try{await to.fill('#netIn',code);}
  catch{throw new Error('Could not enter a private code');}
}

async function moveSquad(page,z,touch=false){
  const [x,y]=await page.evaluate(z=>{
    projectContact(0,0,z);
    return [(screenPos.x+1)*innerWidth/2,(1-screenPos.y)*innerHeight/2];
  },z);
  if(touch)await page.touchscreen.tap(x,y);
  else await page.mouse.click(x,y);
  await page.waitForFunction(()=>squad.units.every(u=>Math.abs(u.pos.z)<55));
}

test('a guest joins the host battlefield and returns to their own map and sky',async t=>{
  const host=await client(t,first,false,'arctic');
  const guest=await client(t,second,true,'port');
  await relay(host,guest);
  await guest.tap('#netSubmit');
  await relay(guest,host);
  await host.click('#netSubmit');
  await host.click('#netReady');
  await guest.tap('#netReady');
  const both=fn=>Promise.all([host,guest].map(fn));
  await both(page=>page.waitForFunction(()=>state.duel && online.phase==='playing' && state.time>0));
  const layouts=await both(page=>page.evaluate(()=>[state.arena,graphics.weather,snowCover.value,
    state.seed,obstacles.filter(o=>o.district || o.barrel).map(o=>[o.x,o.z,o.kind]),renderer.getContext().getError()]));
  assert.deepEqual(layouts[0],layouts[1]);
  assert.deepEqual(layouts[0].slice(0,4),['arctic','night',1,42]);
  assert.ok(layouts[0][4].length>20);
  assert.equal(layouts[0][5],0);
  // The guest requests a breach. The host alone aims, shoots, and removes cover.
  const slot=await guest.evaluate(()=>{
    const o=fronts.cover.find(o=>o.z===-39);
    orderSquad(o.x,o.z);
    return o.index;
  });
  await both(page=>page.waitForFunction(i=>!fronts.cover[i].alive,slot,{timeout:60000}));
  const cover=await both(page=>page.evaluate(i=>{
    const o=fronts.cover[i];
    return [o.integrity,openPoint(o.x,o.z,TANK_R),Math.round(o.fell*1000)];
  },slot));
  assert.deepEqual(cover[0],cover[1]);
  assert.deepEqual(cover[0].slice(0,2),[0,true]);
  await host.close();
  await guest.waitForFunction(()=>online.phase==='lost' && state.mode==='over');
  await guest.tap('#backMenu');
  await guest.waitForFunction(()=>state.mode==='menu');
  assert.deepEqual(await guest.evaluate(()=>[state.arena,graphics.weather,snowCover.value,state.seed,
    !!scene.getObjectByName('Blackwater tide')]),['port','rain',0,0x12345678,true]);
});

test('Private LAN match between desktop and landscape touch, rematch and return to solo',async t=>{
  const [host,guest]=await Promise.all([client(t,first),client(t,second,true)]);
  const both=fn=>Promise.all([host,guest].map(fn));
  await relay(host,guest);
  await guest.tap('#netSubmit');
  await relay(guest,host);
  await host.click('#netSubmit');
  await both(async page=>{
    await page.waitForSelector('#netReady');
    assert.ok(await page.evaluate(()=>peerLink.open && !document.querySelector('#netIn').value &&
      !document.querySelector('#netOut').value));
  });
  await host.click('#netReady');
  await guest.waitForFunction(()=>document.querySelector('#netOtherState').textContent==='Ready');
  assert.equal(await host.evaluate(()=>online.phase),'waiting');
  await guest.tap('#netReady');

  const checkStart=()=>both(async(page,side)=>{
    await page.waitForFunction(()=>online.phase==='playing' && state.mode==='play' && state.duel && state.time>0);
    assert.deepEqual(await page.evaluate(()=>[online.side,state.arena,state.seed,squad.command,squad.units.length,
      squad.selected.size,strategy.buildings.length,strategy.hq.z,rival.hq.z,enemies.length,strategy.income]),
      [side,'depot',42,true,3,3,1,side?-64:64,side?64:-64,0,1]);
    assert.equal(await page.isVisible('#commandSwitch'),false);
  });
  await checkStart();
  await moveSquad(guest,-45,true);
  await moveSquad(host,45);
  await guest.tap('#openBuild');
  await guest.tap('#placeSite');
  await guest.waitForFunction(()=>strategy.buildings.some(b=>b.type==='extractor'));
  await guest.tap('#touchPause');
  await both(page=>page.waitForFunction(()=>state.paused));
  const clock=()=>both(page=>page.evaluate(()=>[state.time,strategy.credits]));
  const frozen=await clock();
  assert.equal(frozen[0][0],frozen[1][0]);
  assert.ok(frozen[0][1]>frozen[1][1]);
  await host.waitForTimeout(200);
  assert.deepEqual(await clock(),frozen);
  await host.click('#resume');
  await both(page=>page.waitForFunction(()=>!state.paused));
  // A real five-second construction can take longer on software WebGL.
  await guest.waitForFunction(()=>strategy.income===5,null,{timeout:90000});
  assert.deepEqual(await host.evaluate(()=>{
    const opponent=duelSim.snapshot(1);
    return [strategy.income,strategy.buildings.length,rival.buildings.length,opponent.income,
      opponent.units.every(u=>Math.abs(u.z)<55)];
  }),[1,1,1,5,true]);

  await host.keyboard.press('p');
  await both(page=>page.waitForFunction(()=>state.paused));
  await guest.tap('#exitPatrol');
  assert.equal(await guest.getAttribute('#exitPatrol','data-confirm'),'yes');
  await guest.tap('#exitPatrol');
  await both(async(page,side)=>{
    await page.waitForFunction(()=>online.phase==='over' && state.mode==='over');
    assert.equal(await page.evaluate(()=>state.victory),side===0);
    assert.equal(await page.textContent('#over h2'),side?'Defeat':'Victory');
  });
  await guest.tap('#btnRestart');
  await host.waitForFunction(()=>document.querySelector('#recordResult').textContent.includes('ready'));
  assert.equal(await guest.evaluate(()=>online.phase),'over');
  await host.click('#btnRestart');
  await checkStart();

  // Run a complete second round through the same data channel. Advance
  // simulated time on the host so the test needn't wait for a full siege.
  await host.evaluate(()=>{
    const issue=cmd=>{
      const error=duelSim.order(1,cmd);
      if(error)throw Error(error);
    };
    const step=seconds=>{for(let i=0;i<seconds*30;i++)duelSim.step(1/30);};
    for(const [type,x,z] of [['extractor',8,-66],['plant',-6,-72],['factory',6,-72]])
      issue({op:'place',type,x,z});
    step(34);
    const site=duelSim.snapshot(1).buildings.find(b=>b.type==='factory').id;
    for(let i=0;i<3;i++)issue({op:'start',site,id:'patrol'});
    step(25);
  });
  await guest.waitForFunction(()=>squad.units.length===6);
  await guest.tap('#commandAll');
  await guest.tap('#findRival');
  await guest.waitForFunction(()=>Math.abs(camTarget.z-58)<.15);
  const [x,y]=await guest.evaluate(()=>{
    projectContact(rival.hq.x,0,rival.hq.z);
    return [(screenPos.x+1)*innerWidth/2,(1-screenPos.y)*innerHeight/2];
  });
  await guest.touchscreen.tap(x,y);
  await guest.waitForFunction(()=>squad.units.every(u=>u.order?.route.length));
  await host.evaluate(()=>{for(let i=0;i<1200;i++)duelSim.step(1/30);});
  await both(page=>page.waitForFunction(()=>online.phase==='over'));
  assert.deepEqual(await both(page=>page.evaluate(()=>[state.victory,strategy.hq.hp,rival.hq.hp])),
    [[false,0,540],[true,540,0]]);
  assert.equal(await host.textContent('#finalWave'),await guest.textContent('#finalWave'));
  assert.ok(await both(page=>page.evaluate(()=>!skirmishBests.depot)).then(v=>v.every(Boolean)));
  await both(page=>page.click('#btnRestart'));
  await checkStart();

  await guest.close();
  await host.waitForFunction(()=>online.phase==='lost' && state.mode==='over');
  assert.equal(await host.textContent('#over h2'),'Disconnected');
  assert.equal(await host.isVisible('#btnRestart'),false);
  await host.click('#backMenu');
  await host.waitForFunction(()=>state.mode==='menu' && !online.pending && !state.duel && !peerLink.open);
  await host.click('#btnStart');
  await host.waitForFunction(()=>state.mode==='play' && state.time>0);
  assert.ok(await host.evaluate(()=>!squad.active && !rival.active && !strategy.active && !state.duel && !state.paused));
});
