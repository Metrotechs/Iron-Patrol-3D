'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');
const {installOrders}=require('./frontline-orders.cjs');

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

async function client(t,browser,touch=false){
  // browser.newPage creates a separate context with no shared storage.
  const page=await browser.newPage({
    viewport:touch?{width:844,height:390}:{width:1280,height:720},
    hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1
  });
  page.setDefaultTimeout(60000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);});
  const url=process.env.IRON_PATROL_URL || pathToFileURL(path.resolve(__dirname,'../index.html')).href;
  await page.goto(url);
  page.pressButton=selector=>touch?page.tap(selector):page.click(selector);
  await page.fill('#mapSeed',touch?'00000001':'0000002A');
  await page.pressButton('#onlinePlay');
  await page.pressButton('label[for=netLocal]');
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

async function play(t,teams){
  const pages=await Promise.all([client(t,first),client(t,second,true)]);
  if(teams)pages.push(...await Promise.all([client(t,first),client(t,second,true)]));
  const [host,...guests]=pages;
  const all=fn=>Promise.all(pages.map(fn));
  const wait=fn=>all(page=>page.waitForFunction(fn));
  await host.click(teams?'label[for=netTeams]':'label[for=netCoop]');
  if(teams)await host.check('#duelFrontline');
  await host.click('#netHost');
  for(const [i,guest] of guests.entries()){
    await guest.pressButton('#netJoin');
    if(teams)await host.waitForFunction(n=>document.getElementById('netHeading').textContent==='Invite '+n+' of 3',i+1);
    await relay(host,guest);
    await guest.pressButton('#netSubmit');
    await relay(guest,host);
    await host.click('#netSubmit');
    await guest.waitForSelector('#netReady');
    if(i+1<guests.length)assert.ok(await guest.isDisabled('#netReady'));
  }
  await wait(()=>!document.getElementById('netReady').disabled);
  await all(async(p,i)=>{
    assert.deepEqual(await p.evaluate(()=>[online.seat,online.side,online.room.mode,peerLink.open,
      !document.getElementById('netIn').value,!document.getElementById('netOut').value]),
      [i,i>>1,teams?'teams':'coop',true,true,true]);
  });
  await Promise.all(guests.map(p=>p.pressButton('#netReady')));
  await host.waitForFunction(n=>document.querySelectorAll('#netRoster [data-seat].ready').length===n,guests.length);
  assert.equal(await host.evaluate(()=>online.phase),'waiting');
  await host.click('#netReady');

  async function start(){
    await wait(()=>online.phase==='playing' && state.time>0 && !state.paused);
    await all(async(p,i)=>{
      const picks=teams?[1,3,5]:[1,3];
      const selected=i%2?picks.map(v=>v+1).filter(v=>v<=(teams?6:3)):picks;
      assert.deepEqual(await p.evaluate(()=>[state.seed,state.large,online.team,online.voted,online.partnerVoted,
        squad.units.length,Array.from(squad.selected,u=>u.id),strategy.buildings.length,
        Math.sign(strategy.hq.z),rival.buildings.length,enemies.length]),[42,teams,true,false,false,
        teams?6:3,selected,1,i<2?1:-1,1,0]);
      assert.equal(await p.isVisible('#commandSwitch'),false);
      assert.ok(await p.isVisible('#teamPing'));
    });
  }
  await start();
  return {pages,all,wait,start};
}

test('Co-op shares orders and a Redwing result, rematches and leaves cleanly',async t=>{
  const {pages:[host,guest],all,wait,start}=await play(t,false);
  await guest.tap('#openBuild');
  await guest.tap('#placeSite');
  await wait(()=>strategy.buildings.some(b=>b.type==='extractor'));
  await guest.evaluate(()=>orderSquad(-12,53));
  await wait(()=>!!squad.units[1].order?.route.length || squad.units[1].pos.z<56);
  await host.waitForFunction(()=>teamHUD.selected(squad.units[1]));
  assert.equal(await host.evaluate(()=>squad.selected.has(squad.units[1])),false);
  // Advance only the host clock through a complete AI game. The guest
  // must see the same result and stay connected for a fresh round.
  await host.evaluate(()=>{
    for(let i=0;i<360*30 && duelSim.winner===null;i++){
      teamAI.update(1/30);
      duelSim.step(1/30);
    }
    if(duelSim.winner===null)throw Error('Redwing did not finish the match');
  });
  await wait(()=>online.phase==='over');
  const results=await all(p=>p.evaluate(()=>[state.victory,state.time,strategy.hq.hp]));
  assert.equal(results[0][0],false);
  assert.ok(results[0][1]>45);
  assert.deepEqual(results[0],results[1]);
  await all(p=>p.pressButton('#btnRestart'));
  await start();
  await host.keyboard.press('v');
  assert.ok(await host.evaluate(()=>teamHUD.armed));
  await host.mouse.click(640,360);
  await guest.waitForFunction(()=>document.getElementById('orderHint').textContent.includes('Partner ping'));
  await guest.tap('#touchPause');
  await wait(()=>state.paused);
  // A portrait guest must re-pause the host, but the first pause's
  // vote has expired even though that guest never saw gameplay resume.
  await guest.tap('#exitPatrol');
  await guest.tap('#exitPatrol');
  await host.waitForFunction(()=>online.partnerVoted);
  await guest.waitForFunction(()=>online.voted);
  await guest.setViewportSize({width:390,height:844});
  await guest.waitForFunction(()=>!rotatePrompt.hidden);
  await host.click('#resume');
  await host.waitForFunction(()=>state.paused && !online.partnerVoted);
  await guest.setViewportSize({width:844,height:390});
  await guest.waitForFunction(()=>rotatePrompt.hidden);
  assert.equal(await guest.evaluate(()=>online.voted),false);
  assert.equal(await guest.textContent('#exitPatrol'),'Vote to resign');
  await guest.tap('#teamLeave');
  assert.equal(await guest.getAttribute('#teamLeave','data-confirm'),'yes');
  await guest.tap('#teamLeave');
  await guest.waitForFunction(()=>state.mode==='menu' && !online.pending && !peerLink.open);
  await host.waitForFunction(()=>online.phase==='lost');
  assert.equal(await host.isVisible('#btnRestart'),false);
});

test('Four Frontline commanders share only allied selections, pings, purchases and surrender votes',async t=>{
  const {pages,all,wait,start}=await play(t,true);
  const [host,south,north,partner]=pages;
  await all(p=>p.evaluate(()=>{
    window.markers=[];
    const draw=teamHUD.ping;
    teamHUD.ping=(...args)=>{window.markers.push(args);draw(...args);};
  }));
  await south.evaluate(()=>{selectSquad([squad.units[0]]);online.signal(15,62);});
  await partner.evaluate(()=>{selectSquad([squad.units[2]]);online.signal(-9,-80);});
  await wait(()=>window.markers.length>0);
  await host.waitForFunction(()=>teamHUD.selected(squad.units[0]) && !teamHUD.selected(squad.units[2]));
  await north.waitForFunction(()=>teamHUD.selected(squad.units[2]) && !teamHUD.selected(squad.units[0]));
  await south.evaluate(()=>online.order({op:'place',type:'extractor',x:-8,z:96}));
  await partner.evaluate(()=>online.order({op:'place',type:'plant',x:-8,z:-98}));
  await wait(()=>strategy.buildings.length===2);
  await partner.tap('#touchPause');
  await wait(()=>state.paused);
  const clock=await all(p=>p.evaluate(()=>[state.time,strategy.credits]));
  assert.equal(new Set(clock.map(c=>c[0])).size,1);
  assert.deepEqual(clock[0],clock[1]);
  assert.deepEqual(clock[2],clock[3]);
  await all(async(p,i)=>{
    assert.deepEqual(await p.evaluate(()=>[window.markers,strategy.buildings[1].type,rival.buildings.length]),
      i<2?[[[15,62,1]],'extractor',1]:[[[-9,-80,3]],'plant',1]);
  });
  const vote=async p=>{
    await p.pressButton('#exitPatrol');
    await p.pressButton('#exitPatrol');
  };
  await vote(south);
  await host.waitForFunction(()=>online.partnerVoted);
  assert.deepEqual(await north.evaluate(()=>[online.partnerVoted,online.voted,online.phase]),[false,false,'playing']);
  await south.tap('#exitPatrol');
  await host.waitForFunction(()=>!online.partnerVoted);
  await vote(north);
  await partner.waitForFunction(()=>online.partnerVoted);
  await host.click('#resume');
  await wait(()=>!state.paused && !online.voted && !online.partnerVoted);
  await host.keyboard.press('p');
  await wait(()=>state.paused);
  await vote(partner);
  await north.waitForFunction(()=>online.partnerVoted);
  await vote(north);
  await wait(()=>online.phase==='over');
  assert.deepEqual(await all(p=>p.evaluate(()=>state.victory)),[true,true,false,false]);
  await Promise.all(pages.slice(0,3).map(p=>p.pressButton('#btnRestart')));
  await partner.waitForFunction(()=>document.getElementById('recordResult').textContent.includes('3 of 4'));
  await partner.tap('#btnRestart');
  await start();
  await north.close();
  await Promise.all([host,south,partner].map(async p=>{
    await p.waitForFunction(()=>online.phase==='lost');
    assert.equal(await p.textContent('#over h2'),'Disconnected');
    await p.pressButton('#backMenu');
    await p.waitForFunction(()=>!online.pending && !peerLink.open && state.mode==='menu');
  }));
});

test('Four clients and two full 24-vehicle squads, shared orders, visibility, victory',async t=>{
  const {pages,all,wait}=await play(t,true);
  const [host,south,north,partner]=pages;
  // Exercise every squad slot over the same connections, including
  // allied selection messages and snapshots after contact.
  await installOrders(host);
  await host.evaluate(()=>produceArmies());
  await wait(()=>squad.units.length===24);
  await all(async(p,i)=>{
    assert.deepEqual(await p.evaluate(()=>[strategy.buildings.length,rival.buildings.length,
      renderer.getContext().getError(),state.large]),[6,1,0,true]);
  });
  await south.evaluate(()=>{selectSquad(squad.units);orderSquad(0,28);});
  await host.waitForFunction(()=>squad.units.filter(u=>u.order?.route.length).length>=18);
  await host.waitForFunction(()=>squad.units.every(u=>teamHUD.selected(u)));
  await host.evaluate(()=>tickDuel(10));
  await north.evaluate(()=>{selectSquad(squad.units);orderSquad(0,0);});
  await partner.waitForFunction(()=>squad.units.filter(u=>u.order?.route.length).length>=18);
  await partner.waitForFunction(()=>squad.units.every(u=>teamHUD.selected(u)));
  await host.evaluate(()=>tickDuel(6));
  await wait(()=>enemies.length>0);
  await host.keyboard.press('p');
  await wait(()=>state.paused);
  const contact=await all(p=>p.evaluate(()=>[state.time,squad.units.length,enemies.length,strategy.credits,
    squad.units.map(u=>u.hp).join(','),renderer.getContext().getError()]));
  assert.deepEqual(contact[0],contact[1]);
  assert.deepEqual(contact[2],contact[3]);
  assert.ok(contact.every(([time,n,foes,ore,hp,gl])=>time===contact[0][0] && n===24 && foes>0 && gl===0));
  await north.click('#resume');
  await wait(()=>!state.paused);
  await host.evaluate(()=>{
    for(const side of [0,1]){
      const snap=duelSim.snapshot(side);
      const ids=snap.units.filter(u=>u.hp>0).map(u=>u.id);
      issue(side,{op:'attack',ids,target:snap.sites.find(b=>b.type==='hq').id});
    }
    tickDuel(100);
  });
  await wait(()=>online.phase==='over');
  const end=await all(p=>p.evaluate(()=>[state.time,state.victory,document.querySelector('#over h2').textContent]));
  assert.deepEqual(end[0],end[1]);
  assert.deepEqual(end[2],end[3]);
  assert.equal(end[0][0],end[3][0]);
  assert.ok(end[0][2]==='Draw' || end[0][1]!==end[3][1]);
});
