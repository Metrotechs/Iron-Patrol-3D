'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t){
  const p=await game(t);
  await p.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    state.seed=42;
    startGame();
    waveDelayT=999;
    strategy.credits=3000;
    window.facility=(type,x,z)=>{
      const b=strategy.place(type,x,z);
      if(!b)throw Error(type+' placement failed · '+strategy.check(type,x,z).reason);
      strategy.work(b,10);
      return b;
    };
    window.research=(b,id)=>{
      if(!industry.start(b,id))throw Error(industry.reason(b,id));
      industry.tick(b,20);
    };
    window.plant=facility('plant',-12,16);
    window.factory=facility('factory',20,0);
    window.lab=facility('lab',-20,0);
  });
  return p;
}

test('Factory reservations are shared, cancel once and release on site loss',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    const second=facility('factory',12,26);
    const s=strategy,q=industry,before=s.credits;
    const orders=[q.start(factory,'patrol'),q.start(second,'patrol'),q.start(factory,'patrol'),
      q.start(second,'patrol'),q.start(factory,'scout')];
    const paid=before-s.credits;
    const canceled=[q.cancel(factory,1),q.cancel(factory,1),before-s.credits];
    q.tick(second,4);
    s.hit(second,999);
    const removed=[q.reserved(),before-s.credits,q.start(second,'patrol'),q.cancel(second,0)];
    q.tick(factory,8);
    return {orders,paid,canceled,removed,active:q.living(),pending:q.reserved()};
  });
  assert.deepEqual(data,{orders:[true,true,true,false,false],paid:210,canceled:[true,false,140],
    removed:[1,105,false,false],active:4,pending:0});
});

test('A finished order waits at blocked exits and comes out exactly once after the lane opens',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    const before=strategy.credits;
    const x=factory.x,z=factory.z;
    const walls=[[-5,0,1,4],[5,0,1,4],[0,-5,4,1],[0,5,4,1]].map(([dx,dz,w,h])=>
      addBlocker(x+dx,z+dz,w,h,2,'rock',null));
    industry.start(factory,'patrol');
    industry.tick(factory,9);
    industry.tick(factory,2);
    const blocked=[factory.queue[0]?.progress,industry.living(),industry.reserved()];
    walls[3].alive=false;
    const rig=builders.units[0];
    const saved={x:rig.x,z:rig.z};
    rig.x=x;rig.z=z+5;
    industry.tick(factory,1);
    const waiting=industry.living();
    Object.assign(rig,saved);
    industry.tick(factory,1);
    industry.tick(factory,1);
    const u=squad.units.at(-1);
    return [blocked,waiting,u.id,u.pos.z>z+4,industry.reserved(),before-strategy.credits];
  });
  assert.deepEqual(data,[[1,3,1],3,4,true,0,70]);
});

test('Lab dependencies, parallel research and economic effects apply once per run',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    const second=facility('lab',-12,26);
    const mine=facility('extractor',0,-12);
    const q=industry,s=strategy;
    const actions=[q.start(lab,'assembly'),q.start(lab,'refining'),q.start(lab,'survey'),
      q.start(second,'refining'),q.start(second,'survey')];
    const base=s.income;
    q.tick(lab,8);q.tick(second,8);
    const again=q.start(lab,'refining');
    research(second,'grid');
    research(lab,'assembly');
    const wall=s.place('wall',0,22);
    s.work(wall,.8);
    q.start(factory,'scout');
    q.tick(factory,6);
    const upgrades=[base,s.income,s.capacity,wall.progress,squad.units.at(-1).modelType];
    s.recycle(lab);s.hit(second,999);
    const keep=[q.has('assembly'),q.has('survey'),mine.powered];
    startGame();
    return [actions,again,upgrades,keep,q.has('assembly'),q.has('survey'),s.capacity,s.income];
  });
  assert.deepEqual(data,[[false,true,false,false,true],false,[5,7,16,1,'scout'],[true,true,true],false,false,4,1]);
});

test('Work survives a power cut, freezes at pause and continues while driving',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    const s=strategy,q=industry;
    q.start(lab,'survey');
    s.update(2);
    s.hit(plant,999);
    s.update(2);
    const outage=[lab.powered,lab.queue[0].progress,q.start(lab,'refining')];
    facility('plant',-12,16);
    togglePause();
    const locked=[q.cancel(lab,0),q.start(factory,'patrol')];
    q.tick(lab,8);
    const paused=lab.queue[0].progress;
    togglePause();
    q.start(factory,'patrol');
    takeControl(squad.units[1]);
    const driving=q.start(factory,'patrol');
    for(let i=0;i<250;i++){state.time+=1/30;s.update(1/30);}
    const done=[q.has('survey'),q.living(),player.id,squad.command];
    return [outage,locked,paused,driving,done];
  });
  assert.deepEqual(data,[[false,.25,false],[false,false],.25,false,[true,4,2,false]]);
});

test('Research affects current and future vehicles and is cleared on return to Classic',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    for(const id of ['survey','armor','guardian'])research(lab,id);
    const roster=()=>squad.units.map(u=>[u.modelType,u.maxHp]);
    industry.start(factory,'guardian');
    industry.tick(factory,14);
    const active=roster();
    industry.start(factory,'scout');
    returnToMenu();
    document.querySelector('input[value=classic]').checked=true;startGame();
    return [active,roster(),industry.reserved(),industry.has('guardian'),strategy.buildings.length];
  });
  assert.deepEqual(data,[[['patrol',120],['patrol',120],['patrol',120],['guardian',175]],[['patrol',100]],0,false,0]);
});
