'use strict';
const {test,assert,game}=require('./browser.cjs');

async function start(t,mode='skirmish'){
  const p=await game(t);
  await p.evaluate(mode=>{
    document.querySelector('input[value='+mode+']').checked=true;
    document.getElementById('frontline').checked=true;
    state.seed=42;
    Math.random=randomFor(17);
    startGame();
  },mode);
  return p;
}

test('Frontline bases, ore, routes, sight and 24 vehicle attack orders on all three maps',async t=>{
  const p=await start(t);
  const result=await p.evaluate(()=>{
    const data=[];
    for(const arena of ['depot','yard','random']){
      document.querySelector('input[value='+arena+']').checked=true;
      startGame();
      const opening=[ARENA,SQUAD_LIMIT,industry.living(),enemies.length,rival.limit,
        strategy.hq.z,rival.hq.z,strategy.credits,rival.credits,strategy.income,rival.income,strategy.ore.length];
      if(!strategy.ore.every(o=>openPoint(o.x,o.z,2)))throw Error('Blocked deposit on '+arena);
      if(!squad.units.every(u=>openPoint(u.pos.x,u.pos.z,TANK_R)))throw Error('Blocked deployment');
      const site=strategy.place('extractor',-8,96);
      if(!site)throw Error(strategy.notice);
      strategy.work(site,5);
      for(const z of [76,71,65]){
        for(const x of [-14,-9,-4,4,9,14]){
          if(!reinforceSquad('patrol',x,z))throw Error('Blocked reinforcement '+arena+' '+x+','+z);
        }
      }
      if(reinforceSquad('patrol',10,89))throw Error('Exceeded limit');
      selectSquad(squad.units);
      if(orderSquad(NaN,0)!==false)throw Error('Invalid destination');
      for(const name of ['line','column','wedge']){
        setFormation(name);
        for(const x of [-112,112])for(const z of [-112,112]){
          if(!orderSquad(x,z))throw Error('Edge order '+arena+' '+name+' '+x+','+z);
        }
        if(!orderSquad(90,0))throw Error('Failed '+name+' on '+arena);
        for(const u of squad.units){
          const q=u.order;
          if(!q?.route.length || !openPoint(q.x,q.z,TANK_R))throw Error('No route');
          for(const v of squad.units)if(v!==u && Math.hypot(v.order.x-q.x,v.order.z-q.z)<3.2)
            throw Error('Overlapping slots');
        }
      }
      if(!orderAssault(rival.hq) || !squad.units.every(u=>u.assault===rival.hq))throw Error('Assault failed on '+arena);
      const scout=squad.units.at(-1);
      scout.pos.set(-96,0,0);
      state.time+=.2;recon.update();renderView(camera);
      const uniforms=scene.getObjectByName('Exploration').material.uniforms;
      data.push({opening,income:strategy.income,span:uniforms.span.value,last:uniforms.units.value[23].x,
        visible:recon.nearby(-96,0),error:renderer.getContext().getError()});
    }
    return data;
  });
  for(const row of result)assert.deepEqual(row,{opening:[112,24,6,6,24,94,-94,700,700,2,2,18],
    income:8,span:224,last:-96,visible:true,error:0});
});

test('Frontline records, active groups, recon and limits cannot leak to standard battles or campaign',async t=>{
  const p=await start(t);
  const data=await p.evaluate(()=>{
    startGame();
    const map=state.arena;
    const start=[ARENA,SQUAD_LIMIT,industry.living()];
    state.time=47;state.score=221;state.victory=true;saveResult();
    const large=readBest(map,'skirmish',true),old=readBest(map,'skirmish');
    returnToMenu();
    const menu=menuRecord().score;
    campaign.launch(0);
    const film=[state.large,ARENA,SQUAD_LIMIT,squad.units.length];
    returnToMenu();
    document.getElementById('frontline').checked=false;
    startGame();
    const layer=scene.getObjectByName('Exploration');
    updateHUD();renderView(camera);
    return {start,score:large.score,fast:large.fastest,old,menu,film,
      standard:[state.large,ARENA,SQUAD_LIMIT,industry.living(),rival.limit,layer.material.uniforms.span.value,
        layer.material.uniforms.units.value.length,renderer.getContext().getError()]};
  });
  assert.deepEqual(data,{start:[112,24,6],score:221,fast:47,old:null,menu:221,film:[false,82,6,3],
    standard:[false,82,6,3,6,164,6,0]});
});

test('Strategy scales waves, training and income while keeping full queues within the cap',async t=>{
  const p=await start(t,'strategy');
  const data=await p.evaluate(()=>{
    startGame();
    waveDelayT=999;
    updateHUD();
    if(document.getElementById('baseStatus').textContent!=='Build on cyan ore')throw Error('Missing ore hint');
    document.getElementById('openBuild').click();
    updateHUD();
    if(!document.querySelector('[data-plan=extractor]').title.startsWith('+6 ore/s'))throw Error('Wrong ore rate');
    baseUI.close();
    const a=strategy.place('extractor',0,-12),b=strategy.place('plant',-12,14);
    if(!a || !b)throw Error('Opening '+strategy.notice);
    for(let i=0;i<500;i++)strategy.update(1/30);
    const factory=strategy.place('factory',20,0);
    if(!factory)throw Error(strategy.notice);
    for(let i=0;i<600;i++)strategy.update(1/30);
    const sites=strategy.ore.length;
    if(!factory.powered)throw Error('Factory has no power');
    if(!industry.start(factory,'patrol'))throw Error('Queue failed');
    for(let i=0;i<260;i++)strategy.update(1/30);
    const trained=industry.living();
    for(let i=0;i<16;i++)reinforceSquad('scout',80+(i%4)*5,50+Math.floor(i/4)*5);
    const queued=industry.start(factory,'patrol');
    return [sites,a.powered,strategy.income,trained,industry.living(),!!queued,
      industry.reserved(),industry.reason(factory,'patrol'),waveSize(1),waveSize(30),extractorRate(true)];
  });
  assert.deepEqual(data,[18,true,8,7,23,true,1,'Squad full',10,36,9]);
});

test('Frontline pooled sprites and shot meshes stay bounded and reusable through repeated bursts',async t=>{
  const p=await start(t,'strategy');
  const data=await p.evaluate(()=>{
    startGame();
    const frames=[];
    for(let pass=0;pass<3;pass++){
      for(let i=0;i<48;i++)fireBullet(0,0,0,1,1,true);
      burst(0,0,500,0x333333,2,.5,'smoke',1);
      frames.push([particles.length,new Set(bullets.map(b=>b.glow)).size,spritePool.length,idleShots.length]);
      clearBullets();updateParticles(.51);
    }
    return {frames,idle:idleShots.length,rest:idleSprites.length,distinct:new Set(idleSprites).size};
  });
  assert.deepEqual(data,{frames:Array(3).fill([240,48,288,0]),idle:48,rest:288,distinct:288});
});

test('Frontline Redwing funds two factories, keeps guards at home and respects shared capacity',async t=>{
  const p=await start(t);
  const result=await p.evaluate(()=>{
    startGame();
    // Exercise the economy with all vehicles alive. The first raid must
    // actually leave, then reserve the next orders against the same limit.
    let first=null,peak=0;
    for(let i=0;i<180*30;i++){
      state.time+=1/30;
      rival.update(1/30);
      updateEnemies(1/30);
      clearBullets();
      updateParticles(1/30);
      peak=Math.max(peak,enemies.length+rival.queued);
      if(!first && rival.raids)first={
        factories:rival.buildings.filter(b=>b.type==='factory' && b.powered).length,
        home:enemies.filter(e=>e.rivalOrder==='guard').length,
        away:enemies.filter(e=>e.rivalOrder==='raid').length
      };
      if(rival.credits<0)throw Error('Unfunded order');
    }
    return {first,raids:rival.raids,peak,total:enemies.length};
  });
  assert.equal(result.first.factories,2);
  assert.ok(result.first.home>=3 && result.first.away>=4 && result.first.away<=8);
  assert.ok(result.raids>=2);
  assert.equal(result.peak,24);
  assert.equal(result.total,24);
});
