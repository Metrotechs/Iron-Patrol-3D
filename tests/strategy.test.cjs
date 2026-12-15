'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t){
  const page=await game(t);
  await page.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    state.seed=42;startGame();
  });
  return page;
}

test('Each seed supplies a reachable first deposit and clear HQ and rig positions',async t=>{
  const p=await deploy(t);
  const issues=await p.evaluate(()=>{
    const failed=[];
    for(const map of document.querySelectorAll('input[name=arena]')){
      map.checked=true;
      for(const seed of [0,1,42,2026,65535,4294967295]){
        state.seed=seed;startGame();
        const b=strategy.hq;
        const overlaps=obstacles.some(o=>o!==b && Math.abs(o.x-b.x)<o.hw+b.hw && Math.abs(o.z-b.z)<o.hd+b.hd);
        const first=strategy.ore[0],check=strategy.check('extractor',first.x,first.z);
        if(overlaps || strategy.ore.length!==8 || !first.known || check.reason ||
           builders.units.some(u=>!openPoint(u.x,u.z,TANK_R)))failed.push([state.arena,seed,check.reason]);
      }
    }
    return failed;
  });
  assert.deepEqual(issues,[]);
});

test('Placement validates before charging, snaps to deposits and frees recycled sites',async t=>{
  const page=await deploy(t);
  const result=await page.evaluate(()=>{
    const s=strategy,amount=s.credits;
    const invalid=[['plant',0,12],['sentry',0,0],['extractor',0,20],['wall',0,-12],
      ['repair',50,50],['wall',81,81],['hq',20,0],['bad',NaN,0]];
    const blocked=invalid.every(args=>!s.place(...args)) && s.credits===amount;
    const b=s.place('extractor',1,-11);
    const billed=amount-s.credits;
    const duplicate=s.place('extractor',0,-12)===null;
    s.recycle(b);s.recycle(b);
    const clear=s.credits===amount && !b.alive && !obstacles.includes(b) && !b.deposit.owner;
    s.credits=0;
    const denied=!s.place('extractor',0,-12);
    s.update(1);
    return [blocked,b.x,b.z,billed,duplicate,clear,denied,s.credits];
  });
  assert.deepEqual(result,[true,0,-12,80,true,true,true,1]);
});

test('Priority dispatch can bring a later project forward and return to the queue',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const s=strategy;
    const jobs=[s.place('plant',-12,16),s.place('extractor',0,-12),s.place('wall',0,22)];
    s.update(.02);
    const assigned=()=>builders.units.map(r=>jobs.indexOf(r.job)).sort();
    const before=assigned();
    builders.prioritize(jobs[2]);
    const after=assigned();
    for(let i=0;i<900;i++){state.time+=1/30;s.update(1/30);}
    return [before,after,jobs.map(b=>b.progress)];
  });
  assert.deepEqual(result,[[0,1],[0,2],[1,1,1]]);
});

test('Power shortfalls, ore production and armor service respond to construction and damage',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    const s=strategy;
    s.credits=900;
    const mine=s.place('extractor',0,-12),station=s.place('repair',-10,22);
    const lead=squad.units[0];lead.hp=40;
    lead.pos.set(-10,0,28);
    const grid=()=>[s.capacity,s.demand,s.income,mine.powered,station.powered];
    const queued=grid();
    s.work(mine,8);s.work(station,8);
    const short=grid();
    const before=s.credits;
    s.update(1);
    const off=[s.credits-before,lead.hp];
    const plant=s.place('plant',12,26);
    s.work(plant,8);
    const on=grid();
    s.update(1);
    const repaired=lead.hp;
    s.hit(plant,plant.hp);
    s.update(1);
    const cut=[...grid(),lead.hp];
    s.hit(mine,mine.hp);
    const restored=[s.income,s.capacity,s.demand,station.powered,mine.deposit.mesh.visible];
    s.update(1);
    return {queued,short,off,on,repaired,cut,restored,after:lead.hp};
  });
  assert.deepEqual(data,{
    queued:[4,5,1,false,false],short:[4,5,5,true,false],off:[5,40],
    on:[12,5,5,true,true],repaired:46,cut:[4,5,5,true,false,46],restored:[1,4,3,true,true],after:52
  });
});

test('Scouting reveals deposits, a finished outpost shares sight, and loss removes its contacts',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    const s=strategy,unit=squad.units[2],ore=s.ore[2];
    centerCommand(ore.x,ore.z);updateCommandCamera(0,true);s.update(.1);updateHUD();
    const hidden=!ore.known && !s.place('extractor',ore.x,ore.z);
    unit.pos.set(ore.x+7,0,ore.z);
    s.update(.1);updateHUD();
    const discovered=ore.known && ore.mesh.visible;
    const mine=s.place('extractor',ore.x,ore.z);
    unit.pos.set(4.4,0,-2.5);
    const target=spawnEnemy(2,'standard',{x:ore.x-7,z:ore.z});
    updateHUD();
    const unserved=!target.mesh.visible;
    s.work(mine,7);updateHUD();
    const revealed=target.mesh.visible;
    s.hit(mine,200);updateHUD();
    return [hidden,discovered,unserved,revealed,ore.known,target.mesh.visible];
  });
  assert.deepEqual(data,[true,true,true,true,true,false]);
});

test('Strategy saves separately and redeploys without carrying resources or scene objects into other modes',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const s=strategy;
    state.score=427;state.wave=4;state.kills=11;
    s.hit(s.hq,s.hq.hp);
    const loss=[state.mode,readBest('depot','strategy')?.score,readBest('depot',true),readBest('depot')];
    gameOver();
    const cause=document.getElementById('lossCause').textContent;
    const counts=[];
    for(let i=0;i<4;i++){
      startGame();
      s.place('extractor',0,-12);s.place('plant',-10,16);
      s.update(.1);updateHUD();renderView(camera);
      counts.push([renderer.info.memory.geometries,renderer.info.memory.textures,scene.children.length]);
    }
    startGame();
    const start=[s.buildings.length,builders.units.length,s.credits,s.income,s.capacity,s.demand];
    const meshes=[...s.ore,...s.buildings,...builders.units].map(o=>o.mesh);
    document.querySelector('input[value=commander]').checked=true;
    startGame();
    const command=[s.active,squad.active,s.buildings.length,builders.units.length,ARENA,
      meshes.every(m=>!m.parent),!!scene.getObjectByName('Exploration')];
    document.querySelector('input[value=classic]').checked=true;startGame();
    return {loss,cause,counts,start,command,classic:[s.active,squad.active,ARENA,!!scene.getObjectByName('Exploration')]};
  });
  assert.deepEqual(result.loss,['dying',427,null,null]);
  assert.match(result.cause,/Headquarters/);
  assert.deepEqual(result.counts.at(-1),result.counts[1]);
  assert.deepEqual(result.start,[1,2,350,1,4,0]);
  assert.deepEqual(result.command,[false,true,0,0,82,true,true]);
  assert.deepEqual(result.classic,[false,false,55,false]);
});
