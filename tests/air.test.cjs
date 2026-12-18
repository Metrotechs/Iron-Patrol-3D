'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t,mode='strategy',touch=false,large=false){
  const p=touch?await game(t,568,320,true):await game(t);
  await p.evaluate(({mode,large})=>{
    document.querySelector('input[value='+mode+']').checked=true;
    document.getElementById('frontline').checked=large;
    state.seed=42;startGame();waveDelayT=999;
    window.advanceAir=seconds=>{
      for(let i=0;i<Math.round(seconds*20);i++){state.time+=.05;airWing.step(.05);}
    };
    window.siteFor=type=>{
      for(let r=4;r<29;r+=2)for(let x=-r;x<=r;x+=2)for(let z=-r;z<=r;z+=2){
        if(Math.max(Math.abs(x),Math.abs(z))!==r || strategy.check(type,x,z).reason)continue;
        const b=strategy.place(type,x,z);
        strategy.work(b,30);return b;
      }
      throw Error('No site for '+type);
    };
  },{mode,large});
  return p;
}

test('compact Air Ops supports touch orders, construction, flight view and pause',async t=>{
  const p=await deploy(t,'strategy',true);
  await p.tap('#tacticButton');await p.tap('#airOpen');await p.tap('[data-air=start]');
  for(const tab of ['launch','build','flight']){
    await p.tap('[data-tab='+tab+']');
    assert.ok(await p.locator('#airPanel button:visible').evaluateAll(buttons=>buttons.every(b=>{
      const r=b.getBoundingClientRect();
      return r.x>=0 && r.right<=568 && r.y>=0 && r.bottom<=320 && r.height>=44 && r.width>=44;
    })));
  }
  await p.tap('[data-air=Patrol]');await p.touchscreen.tap(284,155);
  assert.deepEqual(await p.evaluate(()=>[airWing.friends[0].mode,squad.units.some(u=>u.order)]),['Patrol',false]);
  await p.tap('#tacticButton');await p.tap('#airOpen');await p.tap('[data-air=camera]');
  assert.ok(await p.isVisible('#airBack'));
  await p.touchscreen.tap(264,178);
  assert.ok(await p.evaluate(()=>airUI.following && !squad.units.some(u=>u.order)));
  await p.tap('#airBack');
  await p.tap('#tacticButton');await p.tap('#airOpen');await p.tap('[data-tab=build]');
  await p.tap('[data-air=build-helipad]');
  assert.ok(await p.evaluate(()=>baseUI.open && document.getElementById('basePlans').hidden));
  await p.tap('#cancelBuild');
  await p.keyboard.press('v');await p.keyboard.press('p');
  assert.ok(await p.evaluate(()=>state.paused && !document.querySelector('dialog[open]') && !airUI.following));
});

test('air production shares power, ore, loss, repair, factory slots and a six-aircraft limit',async t=>{
  const p=await deploy(t);
  const checks=await p.evaluate(()=>{
    const a=airWing,s=strategy;
    const blocked=!!s.check('helipad',-14,8).reason && !a.produce('titan');
    s.credits=5000;
    const first=a.start(),once=!a.start() && !!player.aa;
    siteFor('plant');
    const pad=siteFor('helipad'),bay=siteFor('hangar'),factory=siteFor('factory');
    const bill=s.credits,started=a.produce('viper') && !a.produce('condor') &&
      a.produce('scout') && a.produce('aa') && industry.reserved()===1 && bill-s.credits===275;
    pad.powered=false;advanceAir(5);
    const paused=pad.flight.time===8 && a.friends.length===2;
    pad.powered=true;
    first.hp=15;a.order(first,'Return');
    industry.tick(factory,12);advanceAir(9);
    const launched=a.friends.length===3 && first.hp===first.spec.hp && squad.units[3]?.aa!=null;
    a.produce('strike');a.produce('condor');advanceAir(9);
    const full=a.produce('jammer') && !a.produce('titan');
    const before=s.credits;
    s.recycle(bay);advanceAir(6);
    const released=s.credits-before===100 && a.friends.length===5 && a.produce('titan');
    s.hit(pad,1000);advanceAir(13);
    return [blocked,once,started,paused,launched,full,released,a.friends.length===5];
  });
  assert.deepEqual(checks,Array(8).fill(true));
});

test('Falcon explores past ground sight, a Viper tracks a moving target, a Condor deploys only once',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const a=airWing,f=a.start();
    const hidden=!recon.nearby(51,0);
    a.order(f,'Fly',{x:51,z:0});advanceAir(5);recon.update();
    const seen=recon.nearby(51,0,true);
    strategy.credits=2000;
    const pad=siteFor('helipad');a.produce('viper');advanceAir(8.1);
    const v=a.friends[1],e=spawnEnemy(1,'standard',{x:15,z:0});
    a.order(v,'Strike',e);e.x=18;advanceAir(4);
    const killed=e.dead && state.kills===1;
    a.produce('condor');advanceAir(8.1);
    const c=a.friends[2],money=strategy.credits;
    a.order(c,'Drop',pad);advanceAir(4);
    const blocked=money===strategy.credits && industry.living()===3;
    a.order(c,'Drop',{x:0,z:22});advanceAir(6);
    return [hidden,seen,killed,blocked,c.mode,industry.living(),money-strategy.credits];
  });
  assert.deepEqual(result,[true,true,true,true,'Hold',4,70]);
});

test('radar tracks a scout without revealing ground armor and jamming breaks the raid',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const a=airWing,f=a.start();
    strategy.credits=2000;
    const radar=siteFor('radar');siteFor('hangar');a.produce('jammer');
    advanceAir(22.1);
    const scout=a.hostiles[0];
    const x=radar.x>0?52:-52;
    scout.x=x;scout.z=radar.z;scout.goal=null;
    f.x=0;f.z=0;
    const tank=spawnEnemy(1,'standard',{x,z:radar.z});
    advanceAir(.05);recon.update();
    const spotted=scout.visible && !tank.mesh.visible;
    radar.powered=false;advanceAir(.05);
    const lost=!scout.visible;
    // Keep the AA tank out of range to isolate electronic countermeasures.
    player.pos.x=-55;
    scout.x=14;scout.z=0;
    const jammer=a.friends.find(v=>v.kind==='jammer');
    a.order(jammer,'Fly',{x:11,z:0});advanceAir(8.2);
    return [spotted,lost,a.alert,a.hostiles.some(h=>h.spec.damage)];
  });
  assert.deepEqual(result,[true,true,'SCOUT JAMMED',false]);
});

test('incoming air strikes damage exposed ore, SAMs draw flares and shoot down attackers',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const a=airWing;
    a.start();strategy.credits=2000;
    const ore=siteFor('extractor');
    player.pos.x=-55;
    advanceAir(31);
    const hostile=a.hostiles.find(f=>f.kind==='viper');
    const targeted=hostile?.victim===ore;
    advanceAir(8);
    const hit=ore.hp<ore.maxHp;
    player.pos.x=0;
    const battery=siteFor('sam');
    advanceAir(2);
    const flares=hostile.flare>0;
    advanceAir(5);
    const down=hostile.hp<=0 && !a.hostiles.includes(hostile) && a.falling.includes(hostile);
    advanceAir(10);
    return [targeted,hit,battery.powered,flares,down,!hostile.mesh.parent,a.shots.length<=24];
  });
  assert.deepEqual(result,Array(7).fill(true));
});

test('Commander opts in, pause freezes flight and reset cleans models and private orders',async t=>{
  const p=await deploy(t,'commander');
  const result=await p.evaluate(()=>{
    const a=airWing;
    advanceAir(45);const quiet=!a.active && !a.hostiles.length;
    const f=a.start();
    advanceAir(3);
    const y=f.y;
    togglePause();a.step(.05);
    const still=f.y===y && !a.order(f,'Fly',{x:30,z:0});
    togglePause();
    resetRun(true,true);duelSim.start();
    const rejected=['helipad','hangar','radar','sam'].every(type=>
      duelSim.order(0,{op:'place',type,x:6,z:72})==='Invalid site');
    duelSim.stop();resetRun();
    return [quiet,f.kind,still,!f.mesh.parent,!f.shadow.parent,!player.aa,!a.start(),rejected];
  });
  assert.deepEqual(result,[true,'viper',true,true,true,true,true,true]);
});

test('Frontline Skirmish can scout Redwing and loses air cover on a fresh match',async t=>{
  const p=await deploy(t,'skirmish',false,true);
  const result=await p.evaluate(()=>{
    const f=airWing.start();
    airWing.order(f,'Fly',rival.hq);advanceAir(10);
    const seen=recon.nearby(rival.hq.x,rival.hq.z);
    const ran=state.large && rival.active && f.flare>0;
    advanceAir(9);
    const lost=f.hp<=0 && !recon.nearby(rival.hq.x,rival.hq.z);
    startGame();
    return [seen,ran,lost,!airWing.active,!airWing.friends.length,!airWing.shots.length,!player.aa];
  });
  assert.deepEqual(result,Array(7).fill(true));
});
