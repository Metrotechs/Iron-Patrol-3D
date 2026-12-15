'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t){
  const p=await game(t);
  await p.evaluate(()=>{
    document.querySelector('input[value=skirmish]').checked=true;
    state.seed=42;
    window.deployRedwing=()=>{
      startGame();
      Math.random=randomFor(42);
    };
    window.structure=type=>rival.buildings.find(b=>b.type===type);
    // Isolate the opponent's budget from combat. Advance movement only for
    // the escort check. The gameplay tests exercise both sides together.
    window.advanceRival=(seconds,move=false)=>{
      for(let i=0;i<seconds*30;i++){
        state.time+=1/30;
        rival.update(1/30);
        if(move)updateEnemies(1/30);
      }
    };
  });
  return p;
}

test('Redwing spends normal ore, builds two sites at once and fields a capped garrison',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    deployRedwing();
    const start=[rival.credits,rival.capacity,rival.income,enemies.length,rival.hq.known];
    advanceRival(1);
    const opening=[Math.round(rival.credits),rival.buildings.length,structure('extractor').mesh.visible];
    advanceRival(19);
    const base=[rival.income,rival.capacity,rival.demand,structure('factory').powered,structure('sentry').powered];
    const veterans=enemies.slice();
    advanceRival(24);
    const raid=[rival.raids,enemies.length,veterans.filter(e=>e.rivalOrder==='raid').length,
      veterans.some(e=>e.rivalOrder==='guard')];
    advanceRival(120);
    const overlap=enemies.some(e=>!openPoint(e.x,e.z,TANK_R*e.scale) ||
      enemies.some(o=>o!==e && Math.hypot(o.x-e.x,o.z-e.z)<TANK_R*(e.scale+o.scale)));
    return {start,opening,base,raid,cap:[enemies.length,rival.queued,overlap]};
  });
  assert.deepEqual(result,{start:[350,4,1,3,true],opening:[176,3,false],base:[5,12,8,true,true],
    raid:[1,4,2,true],cap:[6,0,false]});
});

test('A power cut interrupts production until rebuilding restores capacity',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    deployRedwing();
    advanceRival(28);
    const plant=structure('plant'),factory=structure('factory'),job=factory.queue[0];
    const progress=job.progress,budget=rival.credits;
    state.paused=true;
    rival.update(5);
    rival.hit(plant,500);
    const paused=job.progress===progress && plant.alive && rival.credits===budget;
    state.paused=false;
    rival.hit(plant,500);
    advanceRival(8);
    const outage=[rival.capacity,factory.powered,structure('sentry').powered,job.progress===progress,enemies.length];
    advanceRival(28);
    return [paused,outage,rival.capacity,structure('plant')!==plant,factory.powered,
      factory.queue[0]!==job,enemies.length>3,rival.credits>=0];
  });
  assert.deepEqual(result,[true,[4,false,false,true,3],12,true,true,true,true,true]);
});

test('Destroying a factory cancels its order once and rebuilding uses new ore',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    deployRedwing();
    advanceRival(28);
    const old=structure('factory'),back=industry.refund(old.queue[0]),before=rival.credits;
    rival.hit(old,500);
    rival.hit(old,500);
    const released=[rival.credits===before+back,old.queue.length,rival.queued,obstacles.includes(old)];
    advanceRival(10);
    const waiting=enemies.length;
    advanceRival(25);
    return [released,waiting,structure('factory')!==old,structure('factory').powered,enemies.length>waiting];
  });
  assert.deepEqual(result,[[true,0,0,false],3,true,true,true]);
});

test('Redwing claims a second deposit with an escort and a captured mine stays with the player',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    deployRedwing();
    advanceRival(74,true);
    const mines=rival.buildings.filter(b=>b.type==='extractor');
    const income=rival.income;
    const b=mines[0],deposit=b.deposit;
    squad.units[0].pos.set(b.x+6,0,b.z);
    strategy.update(0);
    rival.update(1/30);
    const before=[deposit.known,b.mesh.visible,deposit.owner===b,strategy.place('extractor',b.x,b.z)===null];
    rival.hit(b,500);
    const captured=strategy.place('extractor',b.x,b.z);
    advanceRival(40);
    return [mines.length,income,before,!!captured,deposit.owner===captured,
      rival.buildings.every(other=>other.deposit!==deposit)];
  });
  assert.deepEqual(result,[2,9,[true,true,true,true],true,true,true]);
});

test('Repeated sentry losses leave a recovery window and do not stall the factory',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    deployRedwing();
    advanceRival(150);
    const post=structure('sentry'),tank=squad.units[0];
    rival.hit(post,500);
    tank.pos.set(post.x,0,post.z);
    advanceRival(10);
    const clear=!structure('sentry');
    advanceRival(4);
    const rebuilt=structure('sentry');
    const moved=Math.max(Math.abs(post.x-rebuilt.x),Math.abs(post.z-rebuilt.z))>rebuilt.hw+TANK_R;
    rival.hit(rebuilt,500);
    damageEnemy(enemies[1],999);
    const survivors=enemies.length;
    advanceRival(11);
    const recovered=[!structure('sentry'),enemies.length>survivors];
    advanceRival(8);
    return [clear,moved,recovered,structure('sentry').powered];
  });
  assert.deepEqual(result,[true,true,[true,true],true]);
});

test('A fresh deployment discards Redwing sites, jobs and reservations',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    deployRedwing();
    advanceRival(28);
    const buildings=rival.buildings.slice();
    document.querySelector('input[value=strategy]').checked=true;
    startGame();
    return [rival.active,rival.hq,rival.buildings.length,rival.queued,enemies.length,
      buildings.every(b=>!b.alive && !b.mesh.parent && !obstacles.includes(b) && !b.deposit?.owner)];
  });
  assert.deepEqual(result,[false,null,0,0,0,true]);
});
