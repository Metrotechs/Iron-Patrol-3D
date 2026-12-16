'use strict';
const {test,assert,game}=require('./browser.cjs');

// Exercise the same limits as a real match. Pay for production and move the
// first batch clear of the factory exits before ordering the next nine.
async function installOrders(page){
  await page.evaluate(()=>{
    window.issue=(side,cmd)=>{
      const reason=duelSim.order(side,cmd);
      if(reason)throw Error(JSON.stringify(cmd)+' → '+reason);
    };
    window.tickDuel=seconds=>{
      for(let j=0;j<seconds*4;j++)duelSim.step(.25);
    };
    window.produceArmies=()=>{
      for(const side of [0,1]){
        const sign=side?-1:1;
        for(const [type,x,z] of [['extractor',-8,96],['plant',8,98],['factory',0,102],
          ['factory',14,86],['factory',-14,86]]){
          issue(side,{op:'place',type,x:x*sign,z:z*sign});
        }
      }
      tickDuel(180);
      for(let batch=0;batch<2;batch++){
        for(const side of [0,1]){
          const buildings=duelSim.snapshot(side).buildings;
          for(const site of buildings.filter(b=>b.type==='factory')){
            for(let i=0;i<3;i++)issue(side,{op:'start',site:site.id,id:'patrol'});
          }
        }
        tickDuel(26);
        if(!batch){
          for(const side of [0,1]){
            const ids=duelSim.snapshot(side).units.slice(6).map(u=>u.id);
            issue(side,{op:'move',ids,x:0,z:side?-64:64,formation:'line'});
          }
          tickDuel(14);
        }
      }
    };
  });
}

test('Frontline mirrors both openings and fits 48 vehicles and their orders in compact updates',async t=>{
  const p=await game(t);
  await installOrders(p);
  const trials=await p.evaluate(()=>{
    const s=duelSim,results=[];
    document.querySelector('#frontline').checked=true;
    document.querySelector('input[value=strategy]').checked=true;
    for(const arena of ['depot','yard','random']){
      state.seed=42;
      resetRun(true,true,arena);
      s.start();
      const opening=[s.snapshot(0),s.snapshot(1)];
      const starts=opening.map(v=>[v.units.length,v.credits,v.income,v.buildings[0].z,v.ore[0].z]);
      const clear=opening.every(v=>v.units.every(u=>openPoint(u.x,u.z,TANK_R)) &&
        openPoint(v.ore[0].x,v.ore[0].z,3.2));
      produceArmies();
      for(const side of [0,1]){
        const own=s.snapshot(side),ids=own.units.map(u=>u.id);
        const full=s.order(side,{op:'start',site:own.buildings[3].id,id:'patrol'});
        const stale=s.order(side,{op:'hold',ids,generations:ids.map(()=>2)});
        const overflow=s.order(side,{op:'hold',ids:[...ids,25]});
        for(const formation of ['line','column','wedge']){
          issue(side,{op:'move',ids,x:112,z:side?-112:112,formation});
          issue(side,{op:'move',ids,x:0,z:0,formation});
        }
        issue(side,{op:'attack',ids,target:own.sites[0].id});
        issue(side,{op:'move',ids,x:0,z:side?-5:5,formation:'line'});
        const moving=s.snapshot(side);
        const unique=new Set(moving.units.map(u=>[u.goal.x,u.goal.z].join())).size;
        const check=view=>{
          const encoded=JSON.stringify(duelWire.pack(view)),raw=JSON.stringify(view);
          return encoded.length<raw.length*.65 && encoded.length<48*1024 &&
            JSON.stringify(duelWire.unpack(JSON.parse(encoded)))===raw;
        };
        results.push({arena,side,starts,clear,full,stale,overflow,unique,income:own.income,packed:check(moving)});
      }
      tickDuel(9);
      for(const side of [0,1]){
        const v=s.snapshot(side);
        if(v.foes.length<=6 || !v.shots.length || v.foes.some(u=>u.goal || u.route.length))throw Error(arena+' visibility');
        if(JSON.stringify(duelWire.unpack(duelWire.pack(v)))!==JSON.stringify(v))throw Error('Duel combat update');
      }
      s.stop();
    }
    return results;
  });
  assert.equal(trials.length,6);
  for(const {arena,side,...outcome} of trials)assert.deepEqual(outcome,{
    starts:[[6,700,2,94,96],[6,700,2,-94,-96]],clear:true,full:'Squad full',stale:'Squad changed',
    overflow:'Select units',unique:24,income:8,packed:true
  },arena+' side '+side);
});

test('Room size is negotiated before Ready, with legacy standard support and strict Frontline limits',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    const received=[],seed=42,arena='depot';
    peerLink.send=()=>true;
    for(const [version,large] of [[1,undefined],[1,false],[1,true],[2,false],[2,'yes'],[2,undefined],[2,true]]){
      lobby.show();
      online.prepare(1);
      peerLink.onMessage({type:'room',version,room:{arena,seed,large}});
      received.push(online.phase==='waiting'?online.room.large:'rejected');
      online.cancel();
    }
    document.querySelector('#frontline').checked=true;
    document.querySelector('input[value=strategy]').checked=true;
    lobby.show();
    const checked=document.querySelector('#duelFrontline').checked;
    lobby.hide();
    resetRun(true,true);
    duelSim.start();
    const raw=duelSim.snapshot(1);
    let rejected=0;
    for(const change of [
      packet=>packet.units.push(...Array(19).fill(packet.units[0])),
      packet=>packet.units[0][10].push(...Array(25).fill([1,2])),
      packet=>packet.units[0][3]=113,
      packet=>packet.shots.push([1,94,96,122,0,true])
    ]){
      const packet=duelWire.pack(raw);
      change(packet);
      try{duelView.apply(duelWire.unpack(packet),true);}
      catch{rejected++;}
    }
    duelSim.stop();
    return {received,checked,rejected};
  });
  assert.deepEqual(result,{received:[false,false,'rejected','rejected','rejected','rejected',true],checked:true,rejected:4});
});

test('Frontline private lobby deploys and controls 24 per side across desktop and landscape touch',async t=>{
  const host=await game(t);
  await installOrders(host);
  const peer=process.env.PEER_BROWSER && await require('playwright').chromium.launch({
    channel:process.env.PEER_BROWSER,args:['--enable-unsafe-swiftshader','--mute-audio']
  });
  const guest=await (peer || host.context().browser()).newPage({
    viewport:{width:568,height:320},isMobile:true,hasTouch:true,deviceScaleFactor:2
  });
  const errors=[];
  guest.on('pageerror',e=>errors.push(e.message));
  guest.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  t.after(async()=>{await guest.close();await peer?.close();assert.deepEqual(errors,[]);});
  await guest.goto(host.url());
  const both=fn=>Promise.all([host,guest].map(fn));
  await host.fill('#mapSeed','0000002A');
  await both(async page=>{
    page.setDefaultTimeout(30000);
    await page.click('#onlinePlay');
    assert.ok(await page.evaluate(()=>lobby.visible &&
      document.getElementById('lobby').scrollHeight<=document.getElementById('lobby').clientHeight+1));
    await page.click('label[for=netLocal]');
  });
  await host.check('#duelFrontline');
  assert.equal(await guest.isChecked('#duelFrontline'),false);
  await host.click('#netHost');
  await guest.tap('#netJoin');
  for(const [from,to] of [[host,guest],[guest,host]]){
    await from.waitForSelector('#netOut');
    // Omit the invitation and reply from test logs, even if a field fails.
    try{await to.fill('#netIn',await from.inputValue('#netOut'));}
    catch{throw Error('Could not relay the private invitation');}
    await to.click('#netSubmit');
  }
  await both(async page=>{
    await page.waitForSelector('#netReady');
    assert.match(await page.textContent('#netKicker'),/Frontline · 24/);
    await page.click('#netReady');
  });
  await both(async page=>{
    await page.waitForFunction(()=>online.phase==='playing' && state.time>0);
    assert.deepEqual(await page.evaluate(()=>[state.large,ARENA,SQUAD_LIMIT,squad.units.length,strategy.income]),
      [true,112,24,6,2]);
  });
  await host.evaluate(()=>produceArmies());
  await both(page=>page.waitForFunction(()=>squad.units.length===24));
  await guest.tap('#commandAll');
  await guest.evaluate(()=>orderSquad(0,-5));
  await guest.waitForFunction(()=>squad.units.every(u=>u.order?.route.length));
  assert.ok(await host.evaluate(()=>duelSim.snapshot(1).units.every(u=>u.goal)));
  await host.click('#commandAll');
  await host.evaluate(()=>{
    orderSquad(0,5);
    tickDuel(8.25);
  });
  await both(async page=>{
    await page.waitForFunction(()=>enemies.length>6);
    assert.equal(await page.evaluate(()=>renderer.getContext().getError()),0);
  });
  await guest.evaluate(()=>online.resign());
  await both(page=>page.waitForFunction(()=>online.phase==='over'));
  await both(page=>page.click('#btnRestart'));
  await both(async page=>{
    await page.waitForFunction(()=>online.phase==='playing' && state.time>0);
    assert.deepEqual(await page.evaluate(()=>[state.large,squad.units.length,strategy.buildings.length]),[true,6,1]);
  });
});
