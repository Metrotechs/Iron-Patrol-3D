'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t){
  const p=await game(t);
  await p.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    state.seed=42;
    startGame();
    waveDelayT=999;
    window.stepBase=frames=>{
      for(let i=0;i<frames;i++){
        state.time+=1/30;
        strategy.update(1/30);
        updateParticles(1/30);
      }
    };
  });
  return p;
}

test('Two construction crews take the oldest orders, work on site, dock and reset',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    const rigs=builders.units;
    const jobs=[strategy.place('extractor',0,-12),strategy.place('extractor',14,16),
      strategy.place('plant',-10,16)];
    stepBase(1);
    const assignment=rigs.map(u=>jobs.indexOf(u.job)).sort();
    const detour=rigs.some(u=>u.route.length>1);
    const start=jobs.map(b=>b.progress);
    stepBase(120);
    const active=rigs.every(u=>u.working && u.mesh.visible && u.beam.visible &&
      u.beam.scale.z>0 && u.job.progress>0 && u.job.progress<1);
    const waiting=jobs[2].progress;
    stepBase(600);
    const built=jobs.every(b=>b.progress===1 && b.hp===b.maxHp);
    const idle=rigs.every(u=>!u.job && !u.working && !u.beam.visible &&
      Math.hypot(u.x-strategy.hq.x,u.z-strategy.hq.z)<10);
    const objects=rigs.flatMap(u=>[u.mesh,u.beam]);
    let disposed=0;
    for(const u of rigs)u.beam.geometry.addEventListener('dispose',()=>disposed++);
    document.querySelector('input[value=classic]').checked=true;
    startGame();
    return {assignment,detour,start,active,waiting,built,idle,disposed,
      cleared:!rigs.length && objects.every(m=>!m.parent)};
  });
  assert.deepEqual(data,{assignment:[0,1],detour:true,start:[0,0,0],active:true,waiting:0,
    built:true,idle:true,disposed:2,cleared:true});
});

test('Construction interrupts a free repair and recycling releases a crew',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const hq=strategy.hq,credits=strategy.credits;
    strategy.hit(hq,90);
    stepBase(75);
    const cooldown=hq.maxHp-hq.hp;
    stepBase(105);
    const recovering=hq.hp>hq.maxHp-90 && hq.hp<hq.maxHp;
    const free=Math.abs(strategy.credits-credits-6*strategy.income)<.001;
    const a=strategy.place('extractor',0,-12);
    const b=strategy.place('extractor',14,16);
    stepBase(1);
    const busy=builders.units.every(u=>u.job===a || u.job===b);
    strategy.recycle(a);
    stepBase(1);
    const resumed=builders.units.some(u=>u.job===hq);
    stepBase(600);
    return [cooldown,recovering,free,busy,resumed,!a.alive,b.progress,hq.hp===hq.maxHp];
  });
  assert.deepEqual(result,[90,true,true,true,true,true,1,true]);
});

test('Placement respects rig occupancy and preserves access after routes change',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const parked=builders.units[0];
    const occupied=strategy.check('wall',parked.x,parked.z).reason;
    const project=strategy.place('extractor',0,-12);
    // A six-unit gap has room for either builder. Placing a wall in the
    // middle would leave two gaps narrower than one construction rig.
    const slab=(ARENA-3)/2;
    const west=addBlocker(-3-slab,-6,slab,1,3,'building',null);
    addBlocker(3+slab,-6,slab,1,3,'building',null);
    const before=strategy.credits;
    const blocked=strategy.place('wall',0,-6)===null && strategy.credits===before;
    stepBase(1);
    west.alive=false;
    const wall=strategy.place('wall',0,-6);
    let clear=true;
    for(let i=0;i<600;i++){
      stepBase(1);
      if(builders.units.some(u=>!openPoint(u.x,u.z,TANK_R-.001)))clear=false;
    }
    return [!!occupied,blocked,wall?.progress,project.progress,clear];
  });
  assert.deepEqual(result,[true,true,1,1,true]);
});
