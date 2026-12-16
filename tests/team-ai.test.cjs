'use strict';
const {test,assert,game}=require('./browser.cjs');

async function match(t){
  const page=await game(t);
  await page.evaluate(()=>{
    window.startTeamMatch=(arena,large)=>{
      duelSim.stop();
      state.seed=42;
      document.querySelector('input[value=strategy]').checked=true;
      document.getElementById('frontline').checked=large;
      resetRun(true,true,arena);
      duelSim.start();
      teamAI.reset();
    };
    window.stepTeamMatch=(seconds=1)=>{
      for(let i=0;i<seconds*30 && duelSim.winner===null;i++){
        teamAI.update(1/30);
        duelSim.step(1/30);
      }
    };
    window.players=()=>duelSim.snapshot(0);
    window.redwing=()=>duelSim.snapshot(1);
    window.playerOrder=cmd=>{
      const error=duelSim.order(0,cmd);
      if(error)throw new Error(JSON.stringify(cmd)+' → '+error);
    };
  });
  return page;
}

test('Redwing builds a powered base, researches Beacon and defeats an idle team on each map and scale',async t=>{
  const page=await match(t);
  const matches=await page.evaluate(()=>{
    const rows=[];
    for(const large of [false,true])for(const arena of ['depot','yard','random']){
      startTeamMatch(arena,large);
      const start=players();
      stepTeamMatch(46);
      const opening=redwing(),team=players();
      const raiders=opening.units.filter(u=>u.goal?.z>0).length;
      let beacon=false;
      for(let i=46;i<300 && duelSim.winner===null;i++){
        stepTeamMatch();
        const red=redwing();
        if(red.tech.includes('beacon') && red.units.some(u=>u.kind===blueprintId('patrol','stock','beacon')))beacon=true;
      }
      rows.push({arena,large,beacon,raiders,guards:opening.units.length-raiders,
        sites:opening.buildings.filter(b=>b.powered).map(b=>b.type),income:opening.income,
        rivals:opening.foes.length,seen:team.sites.map(b=>b.type),spent:start.credits+46*start.income-team.credits,
        winner:duelSim.winner,shots:players().shots.length});
    }
    duelSim.stop();
    return rows;
  });
  for(const m of matches){
    const context=JSON.stringify(m);
    for(const site of ['plant','extractor','factory','lab'])assert.ok(m.sites.includes(site),context);
    assert.ok(m.income>2 && Math.abs(m.spent)<.001,context);
    assert.equal(m.rivals,0,context);
    assert.deepEqual(m.seen,['hq'],context);
    assert.ok(m.raiders>=3 && m.guards>=2,context);
    assert.ok(m.beacon,context);
    assert.equal(m.winner,1,context);
    assert.ok(m.shots>0,'AI snapshots must leave player effects intact');
  }
});

test('A team that builds and counters can beat Redwing on all six battlefields',async t=>{
  const page=await match(t);
  const matches=await page.evaluate(()=>{
    const rows=[];
    for(const large of [false,true])for(const arena of ['depot','yard','random']){
      startTeamMatch(arena,large);
      const z=players().buildings[0].z;
      playerOrder({op:'place',type:'extractor',x:-8,z:z+2});
      playerOrder({op:'place',type:'plant',x:6,z:z+8});
      playerOrder({op:'place',type:'factory',x:-6,z:z+8});
      if(large)playerOrder({op:'place',type:'factory',x:14,z:z-5});
      for(let time=0;time<120 && duelSim.winner===null;time++){
        const team=players(),ids=team.units.filter(u=>u.hp>0).map(u=>u.id);
        const factories=team.buildings.filter(b=>b.type==='factory');
        let reserved=ids.length+factories.reduce((n,b)=>n+b.queue.length,0);
        let credits=team.credits;
        const cost=industry.vehicles.patrol.cost;
        for(const b of factories){
          if(!b.powered || b.queue.length===3 || credits<cost || reserved>=SQUAD_LIMIT)continue;
          playerOrder({op:'start',site:b.id,id:'patrol'});
          reserved++;
          credits-=cost;
        }
        if(time===38)playerOrder({op:'move',ids,formation:'line',x:arena==='yard'?-24:24,z:4});
        if(time===48)playerOrder({op:'attack',ids,target:team.sites.find(b=>b.type==='hq').id});
        stepTeamMatch();
      }
      rows.push({arena,large,winner:duelSim.winner,hp:redwing().buildings[0].hp});
    }
    duelSim.stop();
    return rows;
  });
  for(const m of matches){
    assert.equal(m.winner,0,JSON.stringify(m));
    assert.equal(m.hp,0,JSON.stringify(m));
  }
});

test('Redwing reacts to a visible rush, stops at match end and starts fresh on rematch',async t=>{
  const page=await match(t);
  const data=await page.evaluate(()=>{
    startTeamMatch('depot',false);
    playerOrder({op:'attack',ids:[1,2,3],target:players().sites[0].id});
    const snapshot=duelSim.snapshot,order=duelSim.order;
    let reads=0,defended=false;
    // The AI receives only the northern view, twice per simulated second.
    duelSim.snapshot=side=>{
      if(side!==1)throw new Error('Read hidden team state');
      reads++;
      return snapshot(side);
    };
    duelSim.order=(side,cmd)=>{
      if(side!==1)throw new Error('Commanded the players');
      if(cmd.op==='move' && snapshot(side).foes.length)defended=true;
      return order(side,cmd);
    };
    stepTeamMatch(10);
    const openingReads=reads;
    stepTeamMatch(30);
    const before=reads,winner=duelSim.winner;
    teamAI.update(1);
    const after=reads;
    duelSim.snapshot=snapshot;
    duelSim.order=order;
    startTeamMatch('depot',false);
    stepTeamMatch(1);
    const opening=redwing().buildings.map(b=>b.type);
    duelSim.stop();
    return {defended,openingReads,before,after,winner,opening};
  });
  assert.equal(data.openingReads,20);
  assert.ok(data.defended);
  assert.equal(data.winner,1);
  assert.equal(data.before,data.after);
  assert.deepEqual(data.opening,['hq','extractor','plant']);
});
