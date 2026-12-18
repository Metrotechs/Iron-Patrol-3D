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
after(async()=>{await browser.close();});

async function deploy(t,width=1280,height=720){
  const touch=height<500;
  const p=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,
    deviceScaleFactor:touch?2:1});
  p.setDefaultTimeout(15000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.after(async()=>{
    await p.close();
    assert.deepEqual(errors,[]);
  });
  await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  assert.ok(await p.isChecked('input[name=patrolMode][value=classic]'));
  for(const selector of ['input[name=patrolMode][value=commander] + span','#btnStart']){
    if(touch)await p.tap(selector);
    else await p.click(selector);
  }
  await p.waitForFunction(()=>state.mode==='play');
  // Keep the first wave out of the input tests. The Depot's central lane is clear.
  await p.evaluate(()=>{waveDelayT=999;});
  assert.deepEqual(await p.evaluate(()=>[squad.active,squad.command,squad.units.length]),[true,true,3]);
  return p;
}

// Project actual hulls and open ground into CSS pixels for real pointer hit tests.
async function targets(p){
  return p.evaluate(()=>{
    const project=v=>{
      v.project(camera);
      return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
    };
    return {units:squad.units.map(u=>project(u.pos.clone().setY(1))),
      destination:project(new THREE.Vector3(0,0,-12))};
  });
}
const selected=p=>p.evaluate(()=>squad.units.flatMap((u,i)=>squad.selected.has(u)?[i+1]:[]));

test('click, Shift and drag select units, then a right click sends the squad down the lane',async t=>{
  const p=await deploy(t);
  const {units,destination}=await targets(p);
  await p.mouse.click(...units[1]);
  assert.deepEqual(await selected(p),[2]);
  await p.keyboard.down('Shift');
  await p.mouse.click(...units[0]);
  await p.keyboard.up('Shift');
  assert.deepEqual(await selected(p),[1,2]);
  await p.keyboard.press('Shift+Digit1');
  assert.deepEqual(await selected(p),[2]);
  const xs=units.map(([x])=>x),ys=units.map(([,y])=>y);
  await p.mouse.move(Math.min(...xs)-32,Math.min(...ys)-32);
  await p.mouse.down();
  await p.mouse.move(Math.max(...xs)+32,Math.max(...ys)+32,{steps:5});
  await p.mouse.up();
  assert.deepEqual(await selected(p),[1,2,3]);
  await p.mouse.click(...destination,{button:'right'});
  await p.waitForFunction(()=>squad.units.every(u=>u.pos.z < -4));
  assert.deepEqual(await p.evaluate(()=>[firing,bullets.length,squad.command]),[false,0,true]);
});

test('pan and zoom stay in Commander, Q drives the chosen unit and releases held controls on return',async t=>{
  const p=await deploy(t);
  const [x,y,pos]=await p.evaluate(()=>[camTarget.x,camera.position.y,squad.units.map(u=>u.pos.toArray())]);
  await p.keyboard.down('d');
  await p.waitForFunction(x=>camTarget.x>x+1,x);
  await p.keyboard.up('d');
  await p.mouse.move(640,360);
  await p.mouse.wheel(0,-250);
  await p.waitForFunction(y=>camera.position.y<y-.5,y);
  assert.deepEqual(await p.evaluate(()=>squad.units.map(u=>u.pos.toArray())),pos);
  await p.keyboard.press('3');
  assert.deepEqual(await selected(p),[3]);
  await p.keyboard.press('f');
  assert.deepEqual(await selected(p),[1,2,3]);
  await p.keyboard.press('2');
  await p.keyboard.press('q');
  assert.deepEqual(await p.evaluate(()=>[squad.command,player===squad.units[1]]),[false,true]);
  await p.keyboard.press('c');
  assert.equal(await p.evaluate(()=>cameraRig.mode),'action');
  await p.keyboard.down('w');
  await p.mouse.down();
  await p.waitForFunction(()=>player.vel.length()>1 && bullets.length>0);
  await p.keyboard.press('q');
  assert.deepEqual(await p.evaluate(()=>[squad.command,!!keys.KeyW,firing]),[true,false,false]);
  await p.mouse.up();
  await p.keyboard.up('w');
  await p.keyboard.press('p');
  const pausedAt=await p.evaluate(()=>state.time);
  await p.keyboard.press('q');
  assert.deepEqual(await p.evaluate(()=>[state.time,state.paused,squad.command]),[pausedAt,true,true]);
  await p.click('#resume');
  await p.keyboard.press('1');
  await p.keyboard.press('q');
  assert.deepEqual(await p.evaluate(()=>[player===squad.units[0],cameraRig.mode,firing]),[true,'action',false]);
});

test('double click enters direct control, redeploy starts in command and Classic retains its original controls',async t=>{
  const p=await deploy(t);
  const {units}=await targets(p);
  await p.mouse.dblclick(...units[2]);
  assert.deepEqual(await p.evaluate(()=>[squad.command,player===squad.units[2],firing]),[false,true,false]);
  // Exercise the result screen without depending on how long opponents take to win.
  await p.evaluate(()=>gameOver());
  await p.click('#btnRestart');
  await p.waitForFunction(()=>state.mode==='play');
  assert.deepEqual(await p.evaluate(()=>[squad.command,squad.units.length,state.wave]),[true,3,1]);
  await p.evaluate(()=>gameOver());
  await p.click('#backMenu');
  await p.click('input[name=patrolMode][value=classic] + span');
  await p.click('#btnStart');
  await p.waitForFunction(()=>state.mode==='play');
  await p.keyboard.press('q');
  assert.equal(await p.isVisible('#commandSwitch'),false);
  assert.equal(await p.evaluate(()=>squad.active),false);
  await p.mouse.down();
  await p.waitForFunction(()=>firing && bullets.length>0);
  await p.mouse.up();
});

for(const [width,height] of [[568,320],[844,390]]){
  test('landscape squad orders and direct control at '+width+'×'+height,async t=>{
    const p=await deploy(t,width,height);
    const {units}=await targets(p);
    assert.equal(await p.isVisible('#driveStick'),false);
    await p.touchscreen.tap(...units[1]);
    assert.deepEqual(await selected(p),[2]);
    await p.tap('#commandSwitch');
    assert.deepEqual(await p.evaluate(()=>[squad.command,player===squad.units[1]]),[false,true]);
    for(const id of ['driveStick','aimStick','touchCamera','commandSwitch']){
      assert.ok(await p.isVisible('#'+id),id+' missing');
    }
    await p.tap('#touchCamera');
    assert.equal(await p.evaluate(()=>cameraRig.mode),'action');
    await p.tap('#commandSwitch');
    assert.equal(await p.isVisible('#aimStick'),false);
    await p.tap('#commandAll');
    assert.deepEqual(await selected(p),[1,2,3]);
    await p.touchscreen.tap(...(await targets(p)).destination);
    await p.waitForFunction(()=>squad.units.every(u=>u.pos.z < -4));
    await p.tap('#touchPause');
    const frozen=await p.evaluate(()=>[state.time,squad.units.map(u=>u.pos.toArray())]);
    await p.setViewportSize({width:height,height:width});
    await p.locator('#rotatePrompt').waitFor();
    await p.setViewportSize({width,height});
    await p.locator('#resume').waitFor();
    assert.deepEqual(await p.evaluate(()=>[state.time,squad.units.map(u=>u.pos.toArray())]),frozen);
    await p.tap('#resume');
    assert.deepEqual(await p.evaluate(()=>[squad.command,driveStick.power,aimStick.power,bullets.length]),
      [true,0,0,0]);
    assert.deepEqual(await selected(p),[1,2,3]);
  });
}

test('touch pan and pinch move the tactical camera without sending an order',async t=>{
  const p=await deploy(t,844,390);
  const before=await p.evaluate(()=>squad.units.map(u=>u.pos.toArray()));
  const [x,h]=await p.evaluate(()=>[camTarget.x,camera.position.y]);
  const cdp=await p.context().newCDPSession(p);
  const send=(type,xs)=>cdp.send('Input.dispatchTouchEvent',
    {type,touchPoints:xs.map((x,id)=>({x,y:195,id:id+1}))});
  await send('touchStart',[320]);
  await send('touchMove',[385]);
  await send('touchEnd',[]);
  await p.waitForFunction(x=>camTarget.x<x-1,x);
  await send('touchStart',[350,494]);
  await send('touchMove',[305,539]);
  await send('touchEnd',[]);
  await cdp.detach();
  await p.waitForFunction(h=>camera.position.y<h-1,h);
  const at=await p.evaluate(()=>state.time);
  await p.waitForFunction(at=>state.time>at+.6,at);
  assert.deepEqual(await p.evaluate(()=>squad.units.map(u=>u.pos.toArray())),before);
});

test('holding a touch card toggles a teammate and Hold cancels only their orders',async t=>{
  const p=await deploy(t,844,390);
  await p.tap('#squadRoster button:nth-child(2)');
  const box=await p.locator('#squadRoster button:nth-child(3)').boundingBox();
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
    touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]});
  await p.waitForTimeout(550);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
  await p.waitForFunction(()=>squad.selected.size===2);
  assert.deepEqual(await selected(p),[2,3]);
  await p.touchscreen.tap(...(await targets(p)).destination);
  assert.deepEqual(await p.evaluate(()=>squad.units.map(u=>!!u.order)),[false,true,true]);
  await p.tap('#squadRoster button:nth-child(2)');
  await p.tap('#commandHalt');
  assert.deepEqual(await p.evaluate(()=>squad.units.map(u=>!!u.order)),[false,false,true]);
  await p.tap('#touchPause');
  await p.tap('#exitPatrol');
  assert.equal(await p.innerText('#exitPatrol').then(s=>s.toLowerCase()),'confirm exit');
  await p.tap('#exitPatrol');
  assert.equal(await p.isVisible('#btnStart'),true);
});
