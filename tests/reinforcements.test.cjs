'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t){
  const p=await game(t);
  await p.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    state.seed=42;
    startGame();
    waveDelayT=999;
  });
  return p;
}

test('Strategy cards keep their slot across production, driver loss and replacement',async t=>{
  const p=await deploy(t);
  const initial=await p.evaluate(()=>{
    const first=unitCards[0].button;
    const invalid=reinforceSquad('unknown',0,-8);
    const a=reinforceSquad('scout',-4,-8);
    const b=reinforceSquad('guardian',0,-8);
    const c=reinforceSquad('patrol',4,-8);
    const full=reinforceSquad('patrol',0,-18);
    updateHUD();
    return [invalid,full,a.id,b.id,c.id,player.id,squad.selected.size,
      first===unitCards[0].button,unitCards.map(u=>u.button.dataset.model)];
  });
  assert.deepEqual(initial,[null,null,4,5,6,1,3,true,
    ['patrol','patrol','patrol','scout','guardian','patrol']]);
  await p.keyboard.press('4');
  await p.keyboard.press('Shift+5');
  assert.deepEqual(await p.evaluate(()=>Array.from(squad.selected,u=>u.id)),[4,5]);
  await p.click('#squadRoster button:nth-child(6)');
  await p.keyboard.press('q');
  const handoff=await p.evaluate(()=>{
    const driven=[player.id,squad.command];
    const old=player,button=unitCards[5].button;
    old.graceT=0;
    damagePlayer(999,null,old);
    updateHUD();
    const lost=[squad.command,player.id,button.disabled];
    const newUnit=reinforceSquad('guardian',0,-18);
    updateHUD();
    return [driven,lost,newUnit.id,old.mesh.parent===null,button===unitCards[5].button,
      !button.disabled,button.dataset.model,button.title.includes('Guardian'),player.id];
  });
  assert.deepEqual(handoff,[[6,false],[true,1,true],6,true,true,true,'guardian',true,1]);
  await p.keyboard.press('6');
  await p.keyboard.press('q');
  assert.deepEqual(await p.evaluate(()=>[player.id,squad.command,player.maxHp]),[6,false,155]);
});

test('Research and wave upgrades apply once to reinforcements, including a new unit one',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    strategy.credits=1000;
    const lab=strategy.place('lab',-10,16);
    strategy.work(lab,20);
    for(const id of ['survey','armor']){
      industry.start(lab,id);
      industry.tick(lab,10);
    }
    state.wave=6;offerPerk();choosePerk('plating');
    for(let n=2;n<=12;n++)unlockNextWeapon(n);
    const before=leadUnit.mesh;
    applyHullResearch(leadUnit);
    const hp=leadUnit.hp;
    leadUnit.graceT=0;damagePlayer(999,null,leadUnit);
    const unit=reinforceSquad('guardian',0,-8);
    const scout=reinforceSquad('scout',-4,-8);
    applyHullResearch(unit);
    const stats=[hp,unit.id,unit.hp,unit.maxHp,scout.hp,speedBonus(unit),speedBonus(scout),
      unit.dmgMul>1.3,unit.dmgMul===player.dmgMul,unit.cdMul===player.cdMul,
      unit.extras!==player.extras,!!unit.extras.getObjectByName('ap'),!before.parent];
    takeControl(unit);
    document.querySelector('input[value=commander]').checked=true;startGame();
    const commander=[player===leadUnit,player.hp,player.maxHp,player.hullUpgraded,player.mesh.parent===scene,
      !!player.extras,!!unit.mesh.parent,!!scout.mesh.parent,squad.units.length,unitCards.length,
      reinforceSquad('guardian',0,-8)];
    document.querySelector('input[value=classic]').checked=true;startGame();
    return [stats,commander,squad.units.length,unitCards.length,player.modelType,player.dmgMul,
      document.body.classList.contains('expandedSquad'),reinforceSquad('scout',0,-8)];
  });
  assert.deepEqual(result,[[135,1,190,190,110,.85,1.28,true,true,true,true,true,true],
    [true,100,100,false,true,false,false,false,3,3,null],1,0,'patrol',1,false,null]);
});

test('The sixth tank scouts beyond standard sight and keeps terrain memory after loss',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    reinforceSquad('patrol',-4,-8);reinforceSquad('guardian',4,-8);
    const contact=spawnEnemy(1,'standard',{x:0,z:-72});
    const uniforms=scene.getObjectByName('Exploration').material.uniforms;
    function read(){
      state.time+=.2;updateHUD();drawMinimap();renderView(camera);
      const ink=uniforms.memory.value.image.getContext('2d').getImageData(2*ARENA,2*(ARENA-72),1,1).data[3];
      return [contact.mesh.visible,ink>0,uniforms.units.value[5].z];
    }
    const scout=reinforceSquad('scout',0,-40),seen=read();
    scout.graceT=0;damagePlayer(999,null,scout);
    const lost=read();
    reinforceSquad('patrol',0,-40);
    return [seen,lost,read(),renderer.getContext().getError()];
  });
  assert.deepEqual(result,[[true,true,35],[false,true,0],[false,true,27],0]);
});

test('Replacing slot one and repeating full deployments release only unit-owned resources',async t=>{
  const p=await deploy(t);
  const counts=await p.evaluate(()=>{
    const counts=[];
    let sharedDisposals=0;
    headlight.geometry.addEventListener('dispose',()=>sharedDisposals++);
    headlight.material.addEventListener('dispose',()=>sharedDisposals++);
    for(let i=0;i<4;i++){
      startGame();
      for(let n=2;n<=12;n++)unlockNextWeapon(n);
      reinforceSquad('guardian',-4,-8);reinforceSquad('scout',0,-8);reinforceSquad('patrol',4,-8);
      player.graceT=0;damagePlayer(999,null,player);
      reinforceSquad('scout',0,0);
      updateHUD();renderView(camera);
      const memory=renderer.info.memory;
      counts.push([memory.geometries,memory.textures,scene.children.length,sharedDisposals,unitCards.length]);
    }
    return counts;
  });
  assert.deepEqual(counts[3],counts[1]);
  assert.deepEqual(counts[3].slice(3),[0,6]);
});

test('A tank can back out between a parked Scout and a corner before resuming its route',async t=>{
  const p=await deploy(t);
  const arrived=await p.evaluate(()=>{
    // The end of a six-unit column on this seed leaves the rear tank
    // touching the corner and its parked teammate at the same time.
    document.querySelector('input[value=random]').checked=true;
    state.seed=188;startGame();
    const scout=reinforceSquad('scout',0,-8),unit=squad.units[2];
    scout.pos.set(-43.05,0,-2.46);
    unit.pos.set(-41.32,0,-4.48);
    unit.h=Math.atan2(-47.21-unit.pos.x,-1.83-unit.pos.z);
    selectSquad([unit]);
    if(!orderSquad(-47.21,-1.83))return false;
    for(let i=0;i<60*12 && unit.order;i++)updateSquad(1/60);
    return !unit.order && Math.hypot(unit.pos.x+47.21,unit.pos.z+1.83)<.4;
  });
  assert.ok(arrived);
});

test('Mixed six-tank formations arrive with six distinct destinations',async t=>{
  const p=await deploy(t);
  const results=await p.evaluate(()=>{
    reinforceSquad('scout',-4,-8);reinforceSquad('guardian',0,-8);reinforceSquad('patrol',4,-8);
    selectSquad(squad.units);
    return [['wedge',0,-68],['column',0,-32],['line',0,-72]].map(([shape,x,z])=>{
      setFormation(shape);
      if(!orderSquad(x,z))return false;
      const goals=squad.units.map(u=>[u.order.x,u.order.z]);
      for(let i=0;i<30*25 && squad.units.some(u=>u.order);i++)updateSquad(1/30);
      return [new Set(goals.map(g=>g.join(','))).size,
        squad.units.filter((u,i)=>!u.order && Math.hypot(u.pos.x-goals[i][0],u.pos.z-goals[i][1])<1).length];
    });
  });
  assert.deepEqual(results,[[6,6],[6,6],[6,6]]);
});
