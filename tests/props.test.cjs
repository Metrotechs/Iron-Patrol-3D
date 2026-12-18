'use strict';
const {test,assert,game}=require('./browser.cjs');

test('timber stays off roads and obstacles, and rebuilds independently of gameplay randomness',async t=>{
  const page=await game(t);
  const checks=await page.evaluate(()=>Object.keys(arenaNames).map(arena=>{
    state.arena=arena;
    state.seed=71845;
    resetWorld();
    const layout=()=>JSON.stringify(timberProps);
    const initial=layout(),batch=timberBatch.instanceMatrix;
    const clear=timberProps.every(p=>{
      const x=Math.abs(p.x),z=Math.abs(p.z);
      if(Math.max(x+p.hw,z+p.hd)>46 || Math.min(x-p.hw,z-p.hd)<5)return false;
      if(arena==='yard' && railLines.some(line=>Math.abs(p.x-line)<3.5+p.hw))return false;
      if(arena==='depot' && x-p.hw<26 && z-p.hd<21 && (p.fence || x+p.hw>16 || z+p.hd>10.5))return false;
      return !obstacles.some(o=>Math.abs(o.x-p.x)<o.hw+p.hw && Math.abs(o.z-p.z)<o.hd+p.hd);
    });
    state.seed++;
    rebuildProps();
    const varied=layout()!==initial;
    state.seed--;
    const original=Math.random;
    Math.random=()=>{throw Error('Decorations consumed game randomness');};
    try{rebuildProps();}finally{Math.random=original;}
    return clear && varied && layout()===initial && timberProps.some(p=>p.fence) &&
      timberProps.some(p=>!p.fence) && timberProps.length<=16 &&
      timberBatch.instanceMatrix===batch && timberBatch.count<=batch.count;
  }));
  assert.deepEqual(checks,Array(8).fill(true));
});

test('tank contact and explosions scatter timber once, without changing cover or collisions',async t=>{
  const page=await game(t);
  const result=await page.evaluate(()=>{
    state.seed=493;
    startGame();
    const rail=timberProps.find(p=>p.fence),box=timberProps.find(p=>!p.fence);
    const snapshot=()=>JSON.stringify(obstacles.map(o=>[o.x,o.z,o.hw,o.hd,o.alive]));
    const before=snapshot();
    player.pos.set(rail.x,0,rail.z);
    const clear=()=>openPoint(rail.x,rail.z,TANK_R) &&
      !losBlocked(rail.x-rail.hw,rail.z-rail.hd,rail.x+rail.hw,rail.z+rail.hd);
    const open=clear();
    updateProps(.05);
    const touched=rail.broken && !box.broken;
    const v=rail.boards[0].vx;
    explode(box.x,box.z,2,0);
    updateProps(.05);
    const blasted=box.broken && rail.age===.1 && rail.boards[0].vx===v;
    const intact=timberProps.find(p=>!p.broken);
    enemies.push({x:intact.x,z:intact.z,scale:1});
    updateProps(.05);
    enemies.pop();
    const version=timberBatch.instanceMatrix.version;
    for(let i=0;i<70;i++)updateProps(.05);
    const final=timberBatch.instanceMatrix.version;
    updateProps(.05);
    const settled=final>version && final===timberBatch.instanceMatrix.version &&
      rail.boards.every(b=>timberBatch.instanceMatrix.array[b.i*16+13]<0);
    const unchanged=clear() && before===snapshot();
    startGame();
    const restored=timberProps.every(p=>!p.broken) &&
      timberProps.some(p=>p.x===rail.x && p.z===rail.z);
    return {open,touched,blasted,enemy:intact.broken,settled,unchanged,restored};
  });
  assert.deepEqual(result,{open:true,touched:true,blasted:true,enemy:true,settled:true,unchanged:true,restored:true});
});
