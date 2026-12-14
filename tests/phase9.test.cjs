'use strict';
const {test,assert,game}=require('./browser.cjs');

test('four bosses rotate through the actual wave opener, model pool and score summary',async t=>{
  const page=await game(t);
  const result=await page.evaluate(()=>{
    state.seed=42;Math.random=randomFor(73);startGame();waveDelayT=0;
    const rows=[],models=[];
    for(let w=5;w<=40;w+=5){
      startWave(w);updateWaves(.51);updateHUD();
      const e=enemies[0];
      recordHit({kind:e.boss.id==='foundry'?'elite':e.boss.id,x:e.x,z:e.z},10);
      const summary=hitSummary();
      if(w>20 && e.mesh!==models[w/5-5])throw Error('Missed pool reuse at '+w);
      if(w<=20)models.push(e.mesh);
      rows.push([e.boss.name,eliteName.innerText,entryCue.textContent,summary.includes(e.boss.name),
        e.phase,e.mesh.userData.frost?.visible || false,e.ring.scale.x]);
      e.cd=0;eliteCycle(e,.01,true);
      damageEnemy(e,1e8);updateHUD();
      if(!elitePanel.hidden)throw Error('Stale boss panel');
    }
    const count=enemyModels.length;
    startGame();
    return {rows,count,unique:new Set(models).size,pool:enemyModels.length};
  });
  const names=['Foundry King','Switchback','Frost Warden','Tempest'];
  assert.deepEqual(result.rows,[...names,...names].map(n=>[n,n.toUpperCase(),n.toUpperCase(),true,'pursuit',false,1]));
  assert.deepEqual([result.count,result.unique,result.pool],[4,4,0]);
});

test('each warned pattern survives a camera change at 30, 60 and 120 Hz',async t=>{
  const page=await game(t);
  const rows=await page.evaluate(()=>{
    const rows=[];
    startGame();waveDelayT=0;obstacles.length=0;
    for(const hz of [30,60,120])for(const wave of [5,10,15,20])for(const mode of cameraModes){
      clearBullets();clearEffects();player.hp=100;player.graceT=0;
      setCameraMode('overhead');resetCamera();
      const e=spawnEnemy(wave,'elite',{x:0,z:11.5});
      e.speed=0;e.cd=0;
      const tick=()=>{updateEnemies(1/hz);updateCamera(1/hz);updateParticles(1/hz);};
      for(let i=0;i<hz*.30;i++)tick();
      if(e.phase!=='pursuit' || bullets.length)throw Error('Skipped the visibility delay');
      for(let i=0;i<hz*.25;i++)tick();
      if(e.phase!=='charge')throw Error('Missing warning');
      setCameraMode(mode);
      const pulses=[];
      let urgent=false;
      for(let i=0;i<3*hz && e.phase!=='recover';i++){
        const before=bullets.length;
        tick();
        if(bullets.length>before)pulses.push(bullets.length-before);
        if(mode==='trackside' && cameraRig.blend===1 && e.phase!=='recover'){
          updateHUD();urgent ||= !edges[0].hidden && edges[0].classList.contains('urgent');
        }
      }
      rows.push({hz,wave,mode,pulses,hp:player.hp,phase:e.phase,urgent});
      damageEnemy(e,1e8);
    }
    return rows;
  });
  assert.equal(rows.length,48);
  for(const r of rows){
    assert.deepEqual(r.pulses,({5:[1],10:[1,1,1],15:[],20:[10,10]})[r.wave],JSON.stringify(r));
    assert.equal(r.hp,r.wave===15?78:100);
    assert.equal(r.phase,'recover');
    if(r.mode==='trackside')assert.ok(r.urgent,JSON.stringify(r));
  }
});

test('unseen bosses cannot initiate attacks, cover still protects and marked ice stays put',async t=>{
  const page=await game(t);
  const rows=await page.evaluate(()=>{
    startGame();waveDelayT=0;player.graceT=0;
    const rows=[];
    for(const w of [5,10,15,20]){
      obstacles.length=0;player.pos.set(0,0,0);
      setCameraMode('chase');resetCamera();
      const e=spawnEnemy(w,'elite',{x:0,z:-12});e.speed=0;e.cd=0;
      const tick=n=>{for(let i=0;i<n;i++){updateEnemies(.025);updateCamera(.025);}};
      tick(80);
      if(e.phase!=='pursuit'||bullets.length||e.visibleTime)throw Error('Unseen boss fired');
      setCameraMode('overhead');resetCamera();tick(20);
      if(e.phase!=='charge')throw Error('Boss never started');
      if(w===15){
        const zone=e.mesh.userData.frost;
        const at=()=>zone.getWorldPosition(new THREE.Vector3());
        const before=at();
        player.pos.x=6;tick(8);
        if(!zone.visible || before.distanceTo(at())>.001 || Math.hypot(before.x,before.z)>.01)
          throw Error('Ice marker moved after lock');
        tick(65);
        if(zone.visible || player.hp!==100)throw Error('Leaving ice failed');
        player.pos.x=0;
        for(let i=0;e.phase!=='charge' && i<220;i++)tick(1);
        if(!zone.visible)throw Error('No second warning');
      }
      obstacles.push({alive:true,block:true,kind:'building',x:0,z:-6,hw:5,hd:1,h:4});
      tick(78);
      rows.push([e.phase,bullets.length,player.hp]);
      damageEnemy(e,1e8);
    }
    return rows;
  });
  assert.deepEqual(rows,Array(4).fill(['recover',0,100]));
});

test('upgrade ranks affect play, respect cover, cap at two and reset on redeploy',async t=>{
  const page=await game(t);
  const data=await page.evaluate(()=>{
    startGame();waveDelayT=0;obstacles.length=0;
    const award=(w,id)=>{
      startWave(w);offerPerk();choosePerk('invalid');
      if(state.mode!=='perk')throw Error('Accepted unknown upgrade');
      choosePerk(id);
      if(state.mode!=='play'||state.wave!==w+1)throw Error('Failed '+id+' at '+w);
    };
    award(3,'handling');
    award(6,'plating');award(9,'guard');
    award(12,'turbo');award(15,'magnet');
    award(18,'bounty');award(21,'momentum');
    const levels={...perkLevels};
    const hp=[player.hp,player.maxHp];
    player.graceT=0;damagePlayer(20);
    const grace=player.graceT;
    const wall={alive:true,block:true,kind:'building',x:1.5,z:0,hw:.25,hd:1,h:4};
    obstacles.push(wall);dropPickup(3,0);updatePickups(.01);
    const blocked=pickups.length;
    obstacles.pop();updatePickups(.01);
    const pulled=player.hp;
    keys.KeyW=true;
    for(let i=0;i<180;i++)updatePlayer(1/60);
    const speed=player.vel.length();keys.KeyW=false;
    const e=spawnEnemy(1,'standard',{x:0,z:-5});
    const hit=()=>{
      const before=e.hp;
      fireBullet(0,-4,Math.PI,30,5,true);
      updateBullets(.02);return +(before-e.hp).toFixed(1);
    };
    const moving=hit();
    obstacles.push({...wall,x:player.pos.x,z:player.pos.z+TANK_R+1,hw:4,hd:1});
    keys.KeyW=true;updatePlayer(1/60);keys.KeyW=false;
    if(player.vel.length()<4)throw Error('Expected the engine to be driving into the wall');
    const blockedHit=hit();
    obstacles.pop();
    player.vel.set(0,0,0);updatePlayer(1/60);
    const stopped=hit();
    const score=state.score;damageEnemy(e,1e8);
    const reward=state.score-score;
    for(const [i,id] of ['plating','guard','turbo','magnet','bounty','momentum'].entries())award(24+3*i,id);
    const capped=[player.maxHp,Object.values(perkLevels),upgradeChoices(42).map(c=>c.id)];
    player.hp=10;award(42,'patch');
    const repairs=[player.hp];
    for(let w=44;w<=45;w++){startWave(w);repairs.push(player.hp);}
    offerPerk();choosePerk('skip');repairs.push(player.hp);
    const topSpeed=()=>{
      player.pos.set(0,0,0);player.vel.set(0,0,0);keys.KeyW=true;
      for(let i=0;i<180;i++)updatePlayer(1/60);
      keys.KeyW=false;
      return +player.vel.length().toFixed(2);
    };
    const points=()=>{
      const before=state.score;
      damageEnemy(spawnEnemy(1,'standard',{x:0,z:-5}),1e8);
      return state.score-before;
    };
    award(48,'sprint');
    const boosted=[topSpeed(),points()];
    award(51,'bonus');
    boosted.push(topSpeed(),points());
    award(54,'skip');
    boosted.push(topSpeed(),points());
    const kept=[state.perk,activeBoost,upgradeSummary().length>0];
    player.hp=.25;startWave(57);offerPerk();
    const lowArmor=document.getElementById('perkNote').textContent;
    choosePerk('skip');
    startGame();
    return {levels,hp,grace,blocked,pulled,speed,moving,blockedHit,stopped,lowArmor,reward,capped,repairs,boosted,kept,
      reset:[player.hp,player.maxHp,state.perk,upgradeSummary(),activeBoost]};
  });
  assert.deepEqual(Object.values(data.levels),Array(6).fill(1));
  assert.deepEqual(data.hp,[115,115]);
  assert.equal(data.grace,.55);
  assert.deepEqual([data.blocked,data.pulled,data.reward],[1,115,125]);
  assert.ok(data.speed>8.2);
  assert.deepEqual([data.moving,data.blockedHit,data.stopped],[5.6,5,5]);
  assert.match(data.lowArmor,/1 \/ 130 armor/);
  assert.deepEqual(data.capped,[130,Array(6).fill(2),['patch','sprint','bonus']]);
  assert.deepEqual(data.repairs,[22,34,46,46]);
  assert.deepEqual(data.boosted,[11.07,150,9.84,200,9.84,150]);
  assert.deepEqual(data.kept,['handling',null,true]);
  assert.deepEqual(data.reset,[100,100,null,'',null]);
});
