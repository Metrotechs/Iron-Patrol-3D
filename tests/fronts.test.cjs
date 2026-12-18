'use strict';
const {test,assert,game}=require('./browser.cjs');

test('shells cut a lane through a building, smoke obscures it temporarily and restart restores it',async t=>{
  const page=await game(t);
  const result=await page.evaluate(()=>{
    document.querySelector('[name=arena][value=port]').checked=true;
    state.seed=4;startGame();
    const o=fronts.cover.find(o=>o.x===14 && o.z===13);
    const before=patrolRoutes.version();
    const fire=()=>{
      fireBullet(14,9,0,34,12,true);
      for(let f=0;f<7;f++)updateBullets(1/60);
    };
    for(let n=0;n<3;n++)fire();
    renderView(camera);
    const half=[o.integrity,o.mesh.scale.y,openPoint(14,13,1)];
    for(let n=0;n<3;n++)fire();
    fronts.step(.25);
    const breach=[o.alive,openPoint(14,13,1),before!==patrolRoutes.version(),losBlocked(14,9,14,17)];
    fronts.step(9.1);renderView(camera);
    const after=[o.mesh.visible,losBlocked(14,9,14,17),scene.getObjectByName('Broken masonry').count>0];
    startGame();renderView(camera);
    return [half,breach,after,fronts.cover[o.index].integrity,fronts.smoke.length,renderer.getContext().getError()];
  });
  assert.deepEqual(result,[[36,.68,false],[false,true,true,true],[false,false,true],72,0,0]);
});

test('port spans wait for vehicles, invalidate navigation and prevent construction on the deck',async t=>{
  const page=await game(t);
  const state=await page.evaluate(()=>{
    document.querySelector('[name=arena][value=port]').checked=true;
    startGame();
    const pier=fronts.bridges[1],{x,z}=pier.span;
    player.pos.set(x,0,z);
    fronts.hit(pier,40);fronts.step(1);
    const rev=patrolRoutes.version();
    const whileOccupied=[fronts.reserved(x,z,2),pier.alive,openPoint(x,z,TANK_R),!!pier.closed];
    player.pos.set(0,0,0);fronts.step(1.2);fronts.step(1.3);
    renderView(camera);
    const path=patrolRoutes.plan({x,z:z-6},{x,z:z+6});
    return [whileOccupied,pier.gap.visible,pier.deck.visible,openPoint(x,z,TANK_R),
      patrolRoutes.version()>rev,obstacles.filter(o=>o===pier.span).length,path?.length>1];
  });
  assert.deepEqual(state,[[true,false,true,false],true,false,false,true,1,true]);
});

test('a fuel chain fires once per tank, burns both armies and leaves bounded battle damage',async t=>{
  const page=await game(t);
  const result=await page.evaluate(()=>{
    document.querySelector('[name=arena][value=foundry]').checked=true;
    startGame();
    player.graceT=0;
    player.pos.set(39,0,9);
    spawnEnemy(2,'standard',{x:39,z:13});
    const e=enemies[0];e.hp=200;
    const plant=fronts.target(43,9);
    fronts.hit(plant,12);
    const hp=player.hp,foe=e.hp;
    fronts.hit(plant,12);
    const once=[hp<100,foe<200,hp===player.hp,foe===e.hp,fronts.cover.filter(o=>!o.alive).length];
    player.graceT=0;fronts.step(3);
    const fire=[player.hp<hp,e.hp<foe,fronts.smoke.length>=2];
    const hull=leaveWreck(e);
    for(let n=0;n<50;n++)frontArt.crater(n,0,1);
    updateTraces(32);fronts.step(33);renderView(camera);
    const kept=[hull.visible,scene.getObjectByName('Impact rings').count===26];
    document.querySelector('[value=depot]').checked=true;
    startGame();renderView(camera);
    return [once,fire,kept,!!scene.getObjectByName('Impact rings'),fronts.cover.length,fronts.smoke.length];
  });
  assert.deepEqual(result,[[true,true,true,true,2],[true,true,true],[true,true],false,0,0]);
});

test('paired warnings precede damage, weather changes visibility and rendering never advances combat',async t=>{
  const page=await game(t,844,390,true);
  const states=await page.evaluate(()=>{
    const results=[];
    for(const id of ['port','ashfall','arctic','canyon','foundry']){
      document.querySelector('[value='+id+']').checked=true;
      state.seed=4;startGame();player.graceT=0;
      fronts.step(10.5);
      const [a,b]=fronts.zones;
      player.pos.set(a.x,0,a.z);
      fronts.step(12);updateWeather(.05);renderView(camera);
      const before=player.hp;
      fronts.step(14.1);
      updateWeather(.05);renderView(camera);
      const during=player.hp;
      const duck=fronts.avoid({...a,scale:1,h:0});
      settings.reducedShake=true;
      for(let i=0;i<3;i++)renderView(camera);
      const still=fronts.time===14.1 && during===player.hp && !scene.getObjectByName('Fork lightning')?.count;
      settings.reducedShake=false;
      fronts.step(24);updateWeather(.01);
      const peak=fronts.intensity===1 && fronts.hidden(0,0,0,30);
      if(id==='arctic' && (!snowfall.visible || !fronts.ice(0,0) || !frontArt.snow.value))throw Error('snow');
      if(id==='port' && (!drizzle.visible || !wetRoad.value))throw Error('rain');
      fronts.step(52);updateWeather(.01);
      results.push([a.x===-b.x && a.z===-b.z,a.age<0,before===100,during<before,!!duck,
        still,peak,!fronts.hidden(0,0,0,30),renderer.getContext().getError()]);
    }
    return results;
  });
  for(const row of states)assert.deepEqual(row,[true,true,true,true,true,true,true,true,0]);
});

test('a phone commander can tap a barricade and the squad fires through the order',async t=>{
  const page=await game(t,844,390,true);
  const point=await page.evaluate(()=>{
    document.querySelector('[value=commander]').checked=true;
    document.querySelector('[value=arctic]').checked=true;
    startGame();waveDelayT=999;
    centerCommand(12,-8,36);updateCommandCamera(0,true);
    renderView(camera);
    projectContact(12,0,-8);
    return [(1+screenPos.x)*innerWidth/2,(1-screenPos.y)*innerHeight/2];
  });
  await page.touchscreen.tap(...point);
  await page.waitForFunction(()=>!fronts.cover.find(o=>o.x===12 && o.z===-8).alive);
  assert.equal(await page.evaluate(()=>openPoint(12,-8,TANK_R)),true);
});

test('Frontline breach orders validate the target and send complete damage on the wire',async t=>{
  const page=await game(t);
  const result=await page.evaluate(()=>{
    document.querySelector('[value=strategy]').checked=true;
    frontlineToggle.checked=true;state.seed=42;
    resetRun(true,true,'arctic');duelSim.start();
    const o=fronts.target(10,39),cmd={op:'breach',target:o.index,ids:[1,2,3]};
    const invalid=duelSim.order(0,{...cmd,target:999});
    const accepted=duelSim.order(0,cmd);
    for(let i=0;i<100 && o.alive;i++)duelSim.step(.25);
    const a=duelWire.unpack(duelWire.pack(duelSim.snapshot(0))),b=duelSim.snapshot(1);
    const rows=a.cover;
    const checks=[fronts.valid(rows,a.time),fronts.valid(rows.slice(1),a.time),
      fronts.valid(rows.with(o.index,1),a.time),fronts.valid(rows.with(o.index,[-1,false]),a.time),
      fronts.valid(rows.with(o.index,[0,true]),a.time)];
    duelSim.stop();
    return [invalid,accepted,o.alive,JSON.stringify(rows)===JSON.stringify(b.cover),checks,a.units.length];
  });
  assert.deepEqual(result,['Unknown cover','',false,true,[true,false,false,false,false],6]);
});
