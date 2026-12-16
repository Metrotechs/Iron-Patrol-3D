'use strict';
const {test,assert,game}=require('./browser.cjs');

// Run production on the host using the same costs, research times and
// construction limits as live matches. Advance the simulation in batches.
async function designHost(t){
  const p=await game(t);
  await p.evaluate(()=>{
    window.issue=(side,cmd)=>{
      const error=duelSim.order(side,cmd);
      if(error)throw Error(JSON.stringify(cmd)+' → '+error);
    };
    window.advance=seconds=>{
      for(let i=0;i<seconds*4;i++)duelSim.step(.25);
    };
    window.equip=side=>{
      const sign=side?-1:1,z=state.large?94:64;
      for(const [type,x,dz] of [['extractor',-8,2],['plant',6,8],['factory',-6,8]]){
        issue(side,{op:'place',type,x:x*sign,z:(z+dz)*sign});
      }
      advance(20);
      issue(side,{op:'place',type:'lab',x:0,z:(z+10)*sign});
      advance(280);
      const sites=duelSim.snapshot(side).buildings;
      window.train=id=>({op:'start',id,site:sites[3].id});
      window.study=id=>{
        issue(side,{op:'start',id,site:sites[4].id});
        advance(industry.tech[id].seconds);
      };
      window.unlock=()=>Object.keys(industry.tech).forEach(study);
    };
    window.launch=large=>{
      document.querySelector('input[value=strategy]').checked=true;
      document.getElementById('frontline').checked=large;
      state.seed=42;
      resetRun(true,true,'depot');
      duelSim.start();
    };
  });
  return p;
}

test('Older peers keep stock matches and neither side can submit unnegotiated designs',async t=>{
  const p=await designHost(t);
  const gates=await p.evaluate(()=>{
    const results=[];
    let packet;
    peerLink.send=m=>{packet=m;return true;};
    for(const large of [false,true])for(const seat of [0,1]){
      const version=large?2:1;
      for(const designs of [true,'true',undefined]){
        online.prepare(seat,large);
        peerLink.onOpen();
        peerLink.onMessage(seat===0?{type:'joined',version,designs}:
          {type:'room',version,designs,room:{arena:'depot',seed:42,large}});
        if(online.phase!=='waiting' || packet.designs!==(seat===0 || designs===true))throw Error('Capability mismatch');
        results.push(online.designs);
        if(designs===undefined && !seat){
          launch(large);
          equip(1);
          const s=duelSim,snap=s.snapshot(1);
          if(!s.order(1,train(blueprintId('patrol','sprint','stock'))) ||
             !s.order(1,{op:'start',site:snap.buildings[4].id,id:'sprint'}))throw Error('Legacy order accepted');
          issue(1,train('patrol'));
          snap.units[0].kind=blueprintId('patrol','sprint','stock');
          let rejected=false;
          try{duelView.apply(snap,true);}catch{rejected=true;}
          if(!rejected)throw Error('Legacy unit accepted');
          s.stop();
        }
        online.cancel();
      }
    }
    return results;
  });
  assert.deepEqual(gates,Array(4).fill([true,false,false]).flat());
});

test('The host prices every design, enforces all prerequisites and keeps research private',async t=>{
  const p=await designHost(t);
  const trials=await p.evaluate(()=>{
    const s=duelSim,results=[];
    for(const large of [false,true]){
      launch(large);
      const side=large?1:0,view=()=>s.snapshot(side);
      equip(side);
      const id=blueprintId('guardian','bulwark','mender');
      const locked=()=>s.order(side,train(id));
      const errors=[locked()];
      for(const key of ['refining','grid','assembly','survey','armor','guardian'])study(key);
      errors.push(locked());
      for(const key of ['sprint','bulwark','beacon'])study(key);
      errors.push(locked());
      study('mender');
      const balance=view().credits,ids=Object.keys(industry.vehicles).filter(industry.expanded);
      for(const key of ['bp999','constructor',{id},[id]])if(!s.order(side,train(key)))throw Error('Bad ID accepted');
      for(const key of ids){
        issue(side,{...train(key),spec:{cost:0,seconds:0}});
        const row=view(),b=row.buildings[3],job=b.queue[0];
        if(job.id!==key || balance-row.credits!==industry.vehicles[key].cost)throw Error('Invalid price');
        issue(side,{op:'cancel',site:b.id,index:0,token:job.token});
      }
      const refunded=view().credits===balance;
      issue(side,train(id));
      const order=view(),packed=duelWire.unpack(duelWire.pack(order));
      if(JSON.stringify(order)!==JSON.stringify(packed))throw Error('Lost order');
      advance(13);
      const own=view(),u=own.units.at(-1),other=s.snapshot(1-side);
      results.push({errors,count:ids.length,refunded,known:own.tech.length,enemy:other.tech.length,
        unit:[u.kind===id,u.hp,u.maxHp],hidden:!other.foes.length});
      s.stop();
    }
    return results;
  });
  for(const row of trials)assert.deepEqual(row,{
    errors:['Needs Heavy duty','Needs Bulwark','Needs Mender'],count:24,refunded:true,known:10,enemy:0,
    unit:[true,210,210],hidden:true
  });
});

test('Mender waits for five safe seconds after damage and restores only missing armor',async t=>{
  const p=await designHost(t);
  const hp=await p.evaluate(()=>{
    launch(false);
    equip(0);
    unlock();
    issue(0,train(blueprintId('guardian','stock','mender')));
    advance(13);
    const health=()=>duelSim.snapshot(0).units[3].hp;
    const move=(side,id,z)=>issue(side,{op:'move',ids:[id],x:0,z,formation:'line'});
    const full=health();
    move(0,4,8);
    advance(18);
    move(1,1,-8);
    for(let i=0;i<60 && health()===full;i++)advance(.25);
    move(1,1,-44);
    advance(3);
    const after=health();
    advance(1.75);
    const waiting=health();
    advance(3);
    const active=health();
    advance(2);
    const healed=health();
    advance(60);
    return {full,after,waiting,active,healed,end:health()};
  });
  assert.ok(hp.after>0 && hp.after<hp.full);
  assert.equal(hp.waiting,hp.after);
  assert.ok(hp.active>hp.waiting);
  assert.equal(hp.healed-hp.active,4);
  assert.equal(hp.end,hp.full);
});

test('A landscape guest builds a custom vehicle and its opponent sees the right model in Frontline',async t=>{
  const host=await designHost(t);
  const peer=process.env.PEER_BROWSER && await require('playwright').chromium.launch({
    channel:process.env.PEER_BROWSER,args:['--enable-unsafe-swiftshader','--mute-audio']
  });
  const guest=await (peer || host.context().browser()).newPage({
    viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2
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
    await page.click('label[for=netLocal]');
  });
  await host.check('#duelFrontline');
  await host.click('#netHost');
  await guest.tap('#netJoin');
  for(const [from,to] of [[host,guest],[guest,host]]){
    await from.waitForSelector('#netOut');
    try{await to.fill('#netIn',await from.inputValue('#netOut'));}
    catch{throw Error('Could not relay the private invitation');}
    await to.click('#netSubmit');
  }
  await both(page=>page.click('#netReady'));
  await both(page=>page.waitForFunction(()=>online.phase==='playing' && online.designs));
  await host.evaluate(()=>{equip(1);unlock();});
  await guest.waitForFunction(()=>industry.has('mender') && industry.has('bulwark'));
  assert.equal(await host.evaluate(()=>industry.has('mender')),false);
  for(const selector of ['#showFactory','#workSwitch','[data-hull=guardian]','[data-drive=bulwark]','[data-kit=mender]']){
    await guest.tap(selector);
  }
  assert.equal(await guest.textContent('#designHP'),'210');
  await guest.tap('#orderDesign');
  await host.waitForFunction(()=>duelSim.snapshot(1).buildings[3].queue[0]?.id===blueprintId('guardian','bulwark','mender'));
  await guest.tap('#cancelBuild');
  await host.evaluate(()=>advance(14));
  await guest.waitForFunction(()=>squad.units.length===7);
  assert.deepEqual(await guest.evaluate(()=>{
    const u=squad.units[6];
    return [u.modelType===blueprintId('guardian','bulwark','mender'),u.hp,u.maxHp];
  }),[true,210,210]);
  await guest.evaluate(()=>{selectSquad([squad.units[6]]);orderSquad(0,58);});
  await host.waitForFunction(()=>duelSim.snapshot(1).units[6].goal);
  await host.evaluate(()=>advance(42));
  await host.waitForFunction(()=>enemies.some(e=>e.id===7));
  assert.deepEqual(await host.evaluate(()=>{
    const e=enemies.find(e=>e.id===7);
    return [e.modelType===blueprintId('guardian','bulwark','mender'),e.role,e.scale,!!e.mesh.userData.rivalTrim,
      e.remote.goal,e.remote.route.length,renderer.getContext().getError()];
  }),[true,'heavy',1.1,true,null,0,0]);
  await guest.evaluate(()=>online.resign());
  await both(page=>page.waitForFunction(()=>online.phase==='over'));
  await both(page=>page.click('#btnRestart'));
  await both(async page=>{
    await page.waitForFunction(()=>online.phase==='playing' && state.time>0);
    assert.deepEqual(await page.evaluate(()=>[online.designs,industry.has('mender'),squad.units.length]),[true,false,6]);
  });
});
