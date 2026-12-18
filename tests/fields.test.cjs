'use strict';
const {test,assert,game}=require('./browser.cjs');
const fields=['port','ashfall','arctic','canyon','foundry'];
const skies=['rain','sunset','night','dust','night'];

test('all eight map cards fit a short phone, select the right field and preserve the seed',async t=>{
  const page=await game(t,568,320,true);
  await page.fill('#mapSeed','0000002A');
  for(const [i,id] of fields.entries()){
    await page.tap('#allFields');
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('#fieldGrid img')).every(m=>m.naturalWidth>0));
    const fit=await page.evaluate(()=>{
      const buttons=[...document.querySelectorAll('#fieldGrid button')];
      return [buttons.length,buttons.every(b=>{
        const r=b.getBoundingClientRect();
        return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
          r.height>=40 && b.scrollWidth<=b.clientWidth;
      }),document.querySelector('#fieldGrid [aria-pressed=true]').dataset.field];
    });
    assert.deepEqual(fit,[8,true,fields[i-1]||'depot']);
    await page.tap('[data-field='+id+']');
    assert.deepEqual(await page.evaluate(()=>[state.arena,state.seed,graphics.weather,
      document.querySelector('#fieldPicker').open,document.querySelector('#allFields b').textContent===arenaName(),
      document.querySelector('[name=arena]:checked').value,renderer.getContext().getError()]),
      [id,42,skies[i],false,true,id,0]);
  }
  await page.tap('#btnStart');
  await page.waitForFunction(()=>state.time>0 && state.mode==='play');
  assert.deepEqual(await page.evaluate(()=>[state.arena,state.seed,readSave('map').arena]),['foundry',42,'foundry']);
});

test('keyboard picker, remembered sky and personal best stay separate from the old arenas',async t=>{
  const p=await game(t);
  await p.selectOption('#menu [data-graphics=weather]','cycle');
  await p.focus('#allFields');await p.keyboard.press('Enter');
  await p.waitForSelector('#fieldPicker[open]');
  await p.keyboard.press('Escape');await p.waitForSelector('#fieldPicker',{state:'hidden'});
  assert.equal(await p.evaluate(()=>document.activeElement.id),'allFields');
  await p.click('#allFields');await p.click('[data-field=arctic]');
  await p.selectOption('#menu [data-graphics=weather]','snow');
  await p.fill('#mapSeed','000000FF');
  await p.click('#btnStart');
  await p.evaluate(()=>{state.score=2900;state.wave=2;state.kills=6;finishRun();gameOver();});
  await p.reload();await p.waitForFunction(()=>!!window.__api);
  assert.deepEqual(await p.evaluate(()=>[state.arena,state.seed,graphics.weather,snowCover.value,
    menuRecord()?.score,!!menuRecord()?.fastest,readSave('graphics').weather]),['arctic',255,'snow',1,2900,false,'cycle']);
  await p.click('input[value=depot]+span');
  assert.deepEqual(await p.evaluate(()=>[state.arena,graphics.weather,snowCover.value,!!menuRecord(),
    scene.getObjectByName('Freight railway').visible]),['depot','cycle',0,false,true]);
  await p.evaluate(()=>{
    writeSave('sky.arctic',{weather:'constructor'});
    document.querySelector('[value=arctic]').click();
  });
  assert.equal(await p.evaluate(()=>graphics.weather),'night');
});

test('mirrored cover and seed barrels leave driving lanes, spawn belt and boss shots open',async t=>{
  const p=await game(t);
  const counts=await p.evaluate(fields=>{
    const all=[];
    for(const id of fields){
      document.querySelector('input[value='+id+']').checked=true;
      state.seed=42;startGame();
      const objects=()=>obstacles.filter(o=>o.kind!=='wall');
      const layout=()=>objects().map(o=>[o.kind,o.x,o.z,o.hw,o.hd,o.h]);
      const walls=objects().filter(o=>o.district);
      for(const o of objects()){
        if(!objects().some(b=>b.x===-o.x && b.z===-o.z && o.hw===b.hw && o.hd===b.hd))throw Error(id+' symmetry');
        if(openPoint(o.x,o.z,TANK_R))throw Error('Missing cover in '+id);
      }
      for(let n=-51;n<=51;n++){
        for(const [x,z] of [[n,0],[0,n],[n,-51],[n,51],[-51,n],[51,n]]){
          if(!openPoint(x,z,2.3))throw Error(id+' lane '+x+','+z);
        }
      }
      const first=JSON.stringify(layout());
      for(const x of [-51,51])for(const z of [-40,40]){
        if(!patrolRoutes.plan({x,z},{x:0,z:0},2.3)?.length)throw Error(id+' flank');
      }
      startGame();
      if(JSON.stringify(layout())!==first)throw Error(id+' retry');
      state.seed=43;startGame();
      if(JSON.stringify(layout())===first)throw Error(id+' seed ignored');
      waveDelayT=0;startWave(5);state.spawnTimer=.01;updateWaves(.1);
      if(!showdown.active || !enemies[0].boss)throw Error(id+' missing boss');
      showdown.frame(.18);showdown.skip();damageEnemy(enemies[0],1e5);showdown.frame(.2);
      all.push([walls.length,showdown.active,state.score,renderer.getContext().getError()]);
    }
    return all;
  },fields);
  assert.deepEqual(counts,[16,16,12,14,16].map(n=>[n,true,1000,0]));
});

test('Strategy and Skirmish openings, resource routes and mirrored private starts fit each map size',async t=>{
  const p=await game(t);
  for(const id of fields){
    const result=await p.evaluate(id=>{
      const report=[];
      document.querySelector('input[value='+id+']').checked=true;
      for(const big of [false,true]){
        frontlineToggle.checked=big;
        for(const mode of ['strategy','skirmish']){
          document.querySelector('input[value='+mode+']').checked=true;
          state.seed=42;startGame();
          const deposit=strategy.ore[0];
          if(!strategy.place('extractor',deposit.x,deposit.z))throw Error(id+' '+mode+' '+strategy.notice);
          for(const u of squad.units){
            if(!openPoint(u.pos.x,u.pos.z,TANK_R))throw Error(id+' blocked tank');
          }
          patrolRoutes.version();
          for(const o of strategy.ore.slice(1)){
            if(!patrolRoutes.plan(player.pos,o,TANK_R)?.length)throw Error(id+' unreachable ore '+o.x+','+o.z);
          }
          orderSquad(0,-40);updateSolo(1/60);updateCamera(.01);renderView(camera);
          report.push([ARENA,strategy.ore.length,squad.units.length,rival.active,renderer.getContext().getError()]);
        }
        resetRun(true,true,id);duelSim.start();
        const [a,b]=[duelSim.snapshot(0),duelSim.snapshot(1)];
        if(a.units.length!==(big?6:3) || a.buildings[0].z!==-b.buildings[0].z)throw Error('Deployment '+id);
        for(const team of [a,b]){
          if(!team.units.every(u=>openPoint(u.x,u.z,TANK_R)) ||
            !openPoint(team.ore[0].x,team.ore[0].z,3.2))throw Error(id+' private opening');
        }
        duelSim.stop();
      }
      return report;
    },id);
    assert.deepEqual(result,[[82,8,3,false,0],[82,8,3,true,0],[112,18,6,false,0],[112,18,6,true,0]],id);
  }
});

test('scenery follows quality, motion and world changes without accumulating GPU resources',async t=>{
  const p=await game(t,960,540);
  const checks=await p.evaluate(fields=>{
    const signature=['Blackwater tide','Street fires','Northern lights','Layered sandstone','Molten steel'];
    const draws=[],memory=[];
    state.seed=42;
    for(let i=0;i<2;i++){
      for(const [k,id] of fields.entries()){
        document.querySelector('input[value='+id+']').click();
        if(!scene.getObjectByName(signature[k]))throw Error('Missing '+id);
        const wanted=graphics.weather;
        for(const q of ['low','high']){
          applyGraphics(q,wanted);updateWeather(.1);drawMenu();
          if(scene.getObjectByName('Freight railway').visible || scene.getObjectByName('Industrial perimeter').visible)
            throw Error('Stray skyline '+id);
          const moving=scene.getObjectByName('Drifting ash')||scene.getObjectByName('Blowing sand');
          if(moving){
            if(!moving.visible)throw Error('No particles');
            settings.reducedShake=true;drawMenu();
            if(moving.visible)throw Error('Motion still enabled');
            settings.reducedShake=false;
          }
          draws.push(renderer.getContext().getError());
        }
      }
      document.querySelector('input[value=depot]').click();
      drawMenu();
      if(signature.some(name=>scene.getObjectByName(name)))throw Error('Leftover field');
      memory.push({...renderer.info.memory});
    }
    return {draws,memory};
  },fields);
  assert.deepEqual(checks.draws,Array(20).fill(0));
  assert.deepEqual(checks.memory[0],checks.memory[1]);
});
