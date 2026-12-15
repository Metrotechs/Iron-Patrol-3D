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

const layout=async p=>{
  const issues=await p.evaluate(()=>{
    const failures=[];
    const boxes=[];
    const controls='#squadRoster button,#commandAll,#commandFormation,#commandHalt,#commandSwitch';
    const selector=controls+',#orderHint,#topleft,#topright,#minimap,#mapGuide,#elite,#touchPause,#touchFull';
    for(const el of document.querySelectorAll(selector)){
      const name=el.id || el.getAttribute('aria-label'),r=el.getBoundingClientRect();
      if(!r.width || !r.height)continue;
      if(r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight)failures.push(name+' clipped');
      if(el.matches(controls) && (r.height<44 || r.width<44 || el.scrollWidth>el.clientWidth+1))failures.push(name+' size');
      for(const [other,q] of boxes)if(Math.min(r.right,q.right)-Math.max(r.left,q.left)>1 &&
        Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>1)failures.push(name+' overlaps '+other);
      boxes.push([name,r]);
    }
    return failures;
  });
  assert.deepEqual(issues,[]);
};
const destinations=p=>p.evaluate(()=>squad.units.map(u=>u.order && [u.order.x,u.order.z]));
const mapPoint=async (p,x,z)=>p.evaluate(([x,z])=>{
  const m=mm.canvas,box=m.getBoundingClientRect(),span=ARENA*2+8;
  return [box.left+m.clientLeft+m.clientWidth*(.5+x/span),box.top+m.clientTop+m.clientHeight*(.5+z/span)];
},[x,z]);

test('formation controls change the next order and survive a driver handoff',async t=>{
  const p=await deploy(t);
  await layout(p);
  await p.mouse.click(...await mapPoint(p,0,-44),{button:'right'});
  const first=await destinations(p);
  assert.ok(first.every(q=>q && q[1]<-40));
  await p.keyboard.press('g');
  assert.equal(await p.evaluate(()=>squad.formation),'column');
  assert.deepEqual(await destinations(p),first);
  await p.click('#commandFormation');
  assert.equal(await p.evaluate(()=>squad.formation),'wedge');
  await p.keyboard.press('q');
  for(const id of ['commandFormation','mapGuide'])assert.equal(await p.isVisible('#'+id),false);
  await p.keyboard.press('g');
  await p.keyboard.press('q');
  assert.equal(await p.evaluate(()=>squad.formation),'wedge');
  await p.keyboard.press('g');
  assert.equal(await p.evaluate(()=>squad.formation),'line');
});

test('minimap centers and drags the camera without reissuing orders and corners project at maximum zoom',async t=>{
  const p=await deploy(t);
  await p.mouse.click(...await mapPoint(p,28,0),{button:'right'});
  assert.ok(await p.evaluate(()=>squad.units.some(u=>u.order?.route.length>1)));
  const before=await destinations(p);
  await p.mouse.click(...await mapPoint(p,-45,35));
  await p.waitForFunction(()=>camTarget.x< -40 && camTarget.z>30);
  await p.mouse.down();
  await p.mouse.move(...await mapPoint(p,33,-24),{steps:4});
  await p.mouse.up();
  await p.waitForFunction(()=>camTarget.x>30 && camTarget.z< -20);
  await p.mouse.move(640,360);
  await p.mouse.wheel(0,1100);
  await p.waitForFunction(()=>camera.position.y>70);
  assert.deepEqual(await destinations(p),before);
  assert.ok(await p.evaluate(()=>{
    for(const x of [0,innerWidth])for(const y of [0,innerHeight]){
      const q=commandGround(x,y);
      const v=new THREE.Vector3(q.x,0,q.z).project(camera);
      if(Math.abs(v.x-(2*x/innerWidth-1))>1e-6 || Math.abs(v.y-(1-2*y/innerHeight))>1e-6)return false;
    }
    return true;
  }));
});

for(const [width,height] of [[568,320],[844,390]]){
  test('landscape map taps, holds and cancellation at '+width+'×'+height,async t=>{
    const p=await deploy(t,width,height);
    await p.tap('#commandFormation');
    assert.equal(await p.evaluate(()=>squad.formation),'column');
    await layout(p);
    await p.touchscreen.tap(...await mapPoint(p,-36,-27));
    await p.waitForFunction(()=>camTarget.x< -30 && camTarget.z< -20);
    const [x,y]=await mapPoint(p,0,-52);
    const cdp=await p.context().newCDPSession(p);
    const press=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    const end=type=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[]});
    await press();
    await end('touchCancel');
    assert.deepEqual(await destinations(p),[null,null,null]);
    await press();
    await p.waitForTimeout(490);
    await end('touchEnd');
    await cdp.detach();
    const goals=await destinations(p);
    assert.ok(goals.every(q=>q && q[1]< -45 && Math.abs(q[0])<2));
    assert.ok(Math.max(...goals.map(q=>q[1]))-Math.min(...goals.map(q=>q[1]))>7);
    assert.ok(await p.evaluate(()=>camTarget.x< -30 && camTarget.z< -20));
    await p.tap('#touchPause');
    assert.equal(await p.isVisible('#mapGuide'),false);
    await p.tap('#resume');
    assert.deepEqual(await destinations(p),goals);
  });
}
