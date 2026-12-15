'use strict';
const {test,assert,game}=require('./browser.cjs');

// Drive the same host code and real obstacle maps used during a network game.
// Each scenario stays in one browser turn so no render frame can advance it.
async function match(t){
  const page=await game(t);
  await page.evaluate(()=>{
    window.setupDuel=(arena='depot',seed=42)=>{
      duelSim.stop();
      state.seed=seed;
      document.querySelector('input[name=arena][value='+arena+']').checked=true;
      resetRun(true,true);
      duelSim.start();
    };
    window.advanceDuel=seconds=>{
      for(let i=0;i<Math.round(seconds*30);i++)duelSim.step(1/30);
    };
    window.issue=(side,cmd)=>{
      const error=duelSim.order(side,cmd);
      if(error)throw new Error(JSON.stringify(cmd)+' → '+error);
    };
    window.foundation=side=>{
      const sign=side?-1:1;
      for(const [type,x,z] of [['extractor',-8,66],['plant',6,72],['factory',-6,72]])
        issue(side,{op:'place',type,x:x*sign,z:z*sign});
      return duelSim.snapshot(side).buildings[3].id;
    };
  });
  return page;
}

test('Duel openings are mirrored. Invalid and foreign orders leave both players untouched',async t=>{
  const p=await match(t);
  const result=await p.evaluate(()=>{
    setupDuel();
    const s=duelSim,both=()=>[s.snapshot(0),s.snapshot(1)];
    const openings=both().map((v,i)=>({
      base:[v.credits,v.capacity,v.demand,v.income],hq:v.buildings[0].z,
      units:v.units.map(u=>[u.id,u.x||0,u.z]),ore:v.ore,foes:v.foes.length,
      sites:v.sites.map(b=>b.type),side:i
    }));
    const factory=foundation(0);
    advanceDuel(10);
    const before=JSON.stringify(both());
    const copy=s.snapshot(0);
    copy.buildings[0].hp=copy.units[0].hp=copy.ore[0].x=0;
    const move={op:'move',ids:[1],x:0,z:0,formation:'line'};
    const rejected=[
      null,[],{op:'bogus'},{...move,x:NaN},{...move,z:Infinity},{...move,x:200},
      {...move,formation:'circle'},{...move,ids:[1,1]},{...move,ids:[4]},{...move,ids:['1']},
      {op:'attack',ids:[1],target:copy.buildings[0].id},{op:'hold',ids:[]},
      {op:'place',type:'hq',x:0,z:72},{op:'place',type:'plant',x:NaN,z:72},
      {op:'place',type:'__proto__',x:0,z:72},{op:'place',type:'wall',x:0,z:-54},
      {op:'recycle',site:copy.buildings[0].id},{op:'start',site:factory,id:'constructor'}
    ].every(cmd=>Boolean(s.order(0,cmd)));
    const blocked=!!s.order(1,{op:'attack',ids:[1],target:factory}) &&
      !!s.order(1,{op:'recycle',site:factory,side:0}) &&
      !!s.order(1,{op:'start',site:factory,id:'patrol'}) &&
      !!s.order('0',move);
    const unchanged=before===JSON.stringify(both());
    s.stop();
    return {openings,rejected,blocked,unchanged,clean:!s.snapshot(0) && !obstacles.some(b=>b.kind==='duel')};
  });
  for(const [side,v] of result.openings.entries()){
    const sign=side?-1:1;
    assert.deepEqual(v,{base:[350,4,0,1],hq:64*sign,
      units:[[1,0,56*sign],[2,-5*sign,56*sign],[3,5*sign,56*sign]],
      ore:[{x:-8*sign,z:66*sign}],foes:0,sites:['hq'],side});
  }
  assert.ok(result.rejected && result.blocked && result.unchanged && result.clean);
});

test('Construction, factory reservations, refunds and power interruptions are host owned',async t=>{
  const p=await match(t);
  const result=await p.evaluate(()=>{
    setupDuel();
    const s=duelSim,site=foundation(0),view=()=>s.snapshot(0);
    advanceDuel(4);
    const building=view().buildings.slice(1).map(b=>b.progress>0);
    advanceDuel(30);
    const v=view(),job={op:'start',site,id:'patrol'};
    for(let i=0;i<3;i++)issue(0,job);
    const full=s.order(0,job),reserved=view().credits;
    const token=view().buildings.find(b=>b.id===site).queue[2].token;
    issue(0,{op:'cancel',site,index:2,token});
    const refund=view().credits-reserved;
    advanceDuel(4);
    issue(0,{op:'recycle',site:v.buildings[2].id});
    advanceDuel(10);
    const paused=view().buildings.find(b=>b.id===site);
    const before=view().credits;
    const cancel={op:'cancel',site,index:0,token:paused.queue[0].token};
    issue(0,cancel);
    const partial=view().credits-before;
    const stale=s.order(0,cancel);
    issue(0,{op:'place',type:'plant',x:6,z:72});
    const next=view().buildings.find(b=>b.id===site).queue[0];
    advanceDuel(7);
    issue(0,job);
    // Allow six seconds for the new plant and eight for the queued Patrol.
    advanceDuel(8);
    const front=()=>view().buildings.find(b=>b.id===site).queue[0]?.token;
    const replacement=front();
    const completed=s.order(0,{...cancel,token:next.token});
    return {building,stale,completed,preserved:replacement>next.token && replacement===front(),
      grid:[v.income,v.capacity,v.demand],full,refund,partial,
      offline:!paused.powered,progress:paused.queue[0].progress,units:view().units.length};
  });
  assert.deepEqual(result.building,[true,true,false]);
  assert.deepEqual(result.grid,[5,12,5]);
  assert.equal(result.full,'Queue full');
  assert.equal(result.stale,'Queue changed');
  assert.equal(result.completed,'Queue changed');
  assert.equal(result.preserved,true);
  assert.equal(result.refund,70);
  assert.equal(result.partial,35);
  assert.ok(result.offline && Math.abs(result.progress-.5)<1e-6);
  assert.equal(result.units,4);
});

test('Both research paths apply to the right player and reset for a new duel',async t=>{
  const p=await match(t);
  const result=await p.evaluate(()=>{
    setupDuel();
    const s=duelSim,site=foundation(0);
    advanceDuel(20);
    issue(0,{op:'place',type:'lab',x:0,z:74});
    advanceDuel(200);
    const lab=s.snapshot(0).buildings[4].id;
    const locked=!!s.order(0,{op:'start',site,id:'scout'}) &&
      !!s.order(0,{op:'start',site:lab,id:'grid'});
    for(const id of ['refining','grid','assembly','survey','armor','guardian']){
      issue(0,{op:'start',site:lab,id});
      advanceDuel(industry.tech[id].seconds);
    }
    const duplicate=!!s.order(0,{op:'start',site:lab,id:'armor'});
    for(const id of ['scout','guardian'])issue(0,{op:'start',site,id});
    advanceDuel(16);
    const v=s.snapshot(0),enemy=s.snapshot(1);
    s.start();
    return {locked,duplicate,tech:v.tech,income:v.income,capacity:v.capacity,
      units:v.units.map(u=>[u.kind,u.hp,u.maxHp]),enemy:enemy.tech,fresh:s.snapshot(0).tech};
  });
  assert.ok(result.locked && result.duplicate);
  assert.deepEqual(result.tech,['refining','grid','assembly','survey','armor','guardian']);
  assert.equal(result.income,7);
  assert.equal(result.capacity,16);
  assert.deepEqual(result.units,[...Array(3).fill(['patrol',120,120]),['scout',95,95],['guardian',175,175]]);
  assert.deepEqual(result.enemy,[]);
  assert.deepEqual(result.fresh,[]);
});

test('Contact reveals units but keeps orders private. Shots drain per viewer and mutual loss draws',async t=>{
  const p=await match(t);
  const result=await p.evaluate(()=>{
    setupDuel();
    const s=duelSim,ids=[1,2,3];
    for(const side of [0,1])issue(side,{op:'move',ids,x:0,z:0,formation:'line'});
    advanceDuel(6.2);
    const sight=s.snapshot(0);
    advanceDuel(2);
    const a=s.snapshot(0),drained=s.snapshot(0).shots.length,b=s.snapshot(1);
    advanceDuel(30);
    const end=s.snapshot(0),refused=!!s.order(0,{op:'hold',ids});
    advanceDuel(10);
    return {
      visible:sight.foes.length,hidden:sight.foes.every(u=>u.goal===null && u.route.length===0),
      moving:sight.units.every(u=>u.goal && u.route.length>0),
      shots:a.shots.length,drained,mirrored:a.shots.every(v=>b.shots.some(w=>v.id===w.id && v.enemy!==w.enemy)),
      separate:a.units.every(u=>b.units.every(v=>Math.hypot(v.x-u.x,v.z-u.z)>=2*TANK_R-.002)),
      winner:s.winner,kills:end.kills,fallen:end.units.map(u=>[u.id,u.hp]),foes:end.foes.length,
      frozen:refused && end.time===s.snapshot(0).time
    };
  });
  assert.equal(result.visible,3);
  assert.ok(result.hidden && result.moving && result.shots>0 && !result.drained && result.mirrored && result.separate);
  assert.equal(result.winner,2);
  assert.equal(result.kills,3);
  assert.deepEqual(result.fallen,[[1,0],[2,0],[3,0]]);
  assert.equal(result.foes,0);
  assert.ok(result.frozen);
});

test('Either commander can break the opposing HQ on every battlefield after building a full squad',async t=>{
  const p=await match(t);
  const runs=await p.evaluate(()=>{
    const results=[],s=duelSim;
    for(const arena of ['depot','yard','random']){
      setupDuel(arena);
      for(const side of [0,1]){
        s.start();
        const site=foundation(side);
        advanceDuel(34);
        for(let i=0;i<3;i++)issue(side,{op:'start',site,id:'patrol'});
        advanceDuel(25);
        const view=s.snapshot(side);
        issue(side,{op:'attack',ids:[1,2,3,4,5,6],target:view.sites[0].id});
        advanceDuel(120);
        const victor=s.snapshot(side),vanquished=s.snapshot(1-side);
        s.stop();
        results.push({arena,side,count:view.units.length,winner:victor.winner,loserView:vanquished.winner,
          targetHP:victor.sites[0].hp,ownHP:vanquished.buildings[0].hp,
          clean:!obstacles.some(b=>b.kind==='duel')});
      }
    }
    return results;
  });
  assert.equal(runs.length,6);
  for(const {arena,side,...outcome} of runs){
    assert.deepEqual(outcome,{count:6,winner:side,loserView:side,targetHP:0,ownHP:0,clean:true},arena);
  }
});

test('Sentries defend, repair pads heal and reinforcements reuse fallen slots without revealing queues',async t=>{
  const p=await match(t);
  const result=await p.evaluate(()=>{
    setupDuel();
    const s=duelSim;
    issue(0,{op:'place',type:'factory',x:-6,z:72});
    issue(1,{op:'place',type:'plant',x:-6,z:-72});
    issue(1,{op:'place',type:'sentry',x:4,z:-52});
    issue(1,{op:'place',type:'repair',x:-8,z:-62});
    advanceDuel(160);
    issue(1,{op:'place',type:'factory',x:6,z:-72});
    advanceDuel(10);
    issue(0,{op:'move',ids:[2,3],x:0,z:42,formation:'column'});
    advanceDuel(1);
    issue(0,{op:'hold',ids:[2,3]});
    const held=s.snapshot(0).units.slice(1);
    issue(0,{op:'move',ids:[1],x:0,z:-52,formation:'wedge'});
    advanceDuel(10);
    issue(1,{op:'start',site:s.snapshot(1).buildings[4].id,id:'patrol'});
    advanceDuel(5);
    const a=s.snapshot(0),b=s.snapshot(1);
    const deadRefused=!!s.order(0,{op:'hold',ids:[1]});
    issue(0,{op:'start',site:a.buildings[1].id,id:'patrol'});
    advanceDuel(10);
    const units=s.snapshot(0).units;
    return {
      sentry:a.shots.some(f=>f.enemy && f.x===4 && f.z===-52),
      queues:[a.sites.find(b=>b.type==='factory').queue.length,b.buildings[4].queue.length],
      killed:b.kills===1 && !a.units[0].hp && deadRefused,
      stationary:held.every(u=>!u.goal && units[u.id-1].z===u.z && units[u.id-1].x===u.x),
      restored:b.units[0].hp<100 && s.snapshot(1).units[0].hp===100,
      replaced:units[0].generation!==a.units[0].generation &&
        s.order(0,{op:'hold',ids:[1],generations:[a.units[0].generation]})==='Squad changed',
      roster:units.map(u=>[u.id,u.hp])
    };
  });
  assert.deepEqual(result,{sentry:true,queues:[0,1],killed:true,stationary:true,restored:true,
    replaced:true,roster:[[1,100],[2,100],[3,100]]});
});
