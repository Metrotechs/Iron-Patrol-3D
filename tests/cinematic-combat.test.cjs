'use strict';
const {test,assert,game}=require('./browser.cjs');

// Run the actual frame loop on demand. DOM input, shader compilation,
// device size and the renderer are still handled by the browser.
async function stage(t,width=864,height=486,touch=false){
  const p=await game(t,width,height,touch);
  await p.evaluate(()=>{
    cancelAnimationFrame(pendingFrame);pendingFrame=null;queueFrame=()=>{};
    state.seed=42;startGame();waveDelayT=0;
    clock.getDelta=()=>1/30;
    window.appear=n=>{startWave(n);updateWaves(.51);updateHUD();return enemies[0];};
    window.object=name=>scene.getObjectByName(name);
    window.drawCount=name=>object(name).count;
  });
  return p;
}

test('all four wave openers and kills use the live boss and freeze simulation until the camera returns',async t=>{
  const p=await stage(t);
  const rows=await p.evaluate(()=>{
    const results=[];
    applyGraphics('medium','clear');
    for(const wave of [5,10,15,20,25]){
      startGame();waveDelayT=0;
      const e=appear(wave);
      fireBullet(0,-4,0,12,1,true);
      const b=bullets[0];
      const pool=()=>[idleSprites.length,...particles.map(p=>p.life)];
      const snapshot=()=>[state.time,e.cd,player.graceT,b.x,b.z,b.ttl,player.hp,state.spawnTimer,
        b.vx,b.vz,e.h,e.aimH,e.turret.rotation.y,state.score,cameraRig.mode,...camera.position.toArray(),...camTarget.toArray(),pool()];
      const before=snapshot(),{vx,vz,z}=b;
      const name=document.getElementById('bossName').textContent;
      const hint=document.getElementById('bossHint').textContent;
      let still=false;
      const render=renderer.render;
      renderer.render=(s,view)=>{
        if(s===scene && (b.mesh.visible || b.glow.visible || drawCount('Tracer ribbons')))still=true;
        return render.call(renderer,s,view);
      };
      try{frame(50);showdown.frame(1.46);}finally{renderer.render=render;}
      if(still || !b.mesh.visible || !b.glow.visible)throw Error('Frozen projectile in the close-up');
      const stable=showdown.active && JSON.stringify(before)===JSON.stringify(snapshot());
      // Finished dust must disappear, but watching a shot must not free
      // more sprites than skipping it (new Three.js IDs use Math.random).
      if(!particles.length || particles.some(p=>p.s.visible))throw Error('Stale arrival dust');
      showdown.frame(1);
      const stopped=!showdown.active && document.getElementById('showdown').hidden;
      const turret=e.turret;
      let vertices=0;
      turret.traverseVisible(m=>{
        if(m.isMesh)vertices+=(m.geometry.index || m.geometry.attributes.position).count;
      });
      damageEnemy(e,1e5);
      const score=document.getElementById('bossHint').textContent;
      const broken=object('Thrown turret'),reserved=JSON.stringify(pool());
      frame(100);
      if(broken.geometry.drawRange.count!==vertices)throw Error(name+' lost a turret part');
      const y=broken.position.y;
      showdown.frame(.55);
      const rising=broken.visible && broken.position.y>y && broken.geometry.drawRange.count>1500;
      const retired=e.dead && !e.mesh && enemyModels.some(m=>m.turret===turret) && !enemies.length;
      const frozen=showdown.active && state.time===before[0] && b.ttl===before[5] && reserved===JSON.stringify(pool());
      showdown.frame(1.2);
      frame(140);
      const resumed=!showdown.active && broken.visible && state.time>before[0] && b.ttl<before[5]
        && b.vx===vx && b.vz===vz && Math.abs(b.z-z-vz/30)<1e-6;
      updateTraces(6);
      if(broken.visible)throw Error('Turret outlived the wreck');
      results.push([name,hint===e.boss.hint,stable,stopped,score,rising,retired,frozen,resumed,
        state.score,state.kills,renderer.getContext().getError()]);
    }
    return results;
  });
  for(const [i,name] of ['Foundry King','Switchback','Frost Warden','Tempest','Foundry King'].entries()){
    assert.deepEqual(rows[i],[name,true,true,true,'+1,000 points',true,true,true,true,1000,1,0]);
  }
});

test('skip keys, pause, restart, camera choice and the saved Classic opt-out work together',async t=>{
  const p=await stage(t);
  await p.evaluate(()=>{setCameraMode('trackside');appear(5);});
  await p.keyboard.press('c');
  await p.keyboard.press('Space');
  assert.deepEqual(await p.evaluate(()=>[cameraRig.mode,showdown.active,state.paused,!!keys.Space,!!firing]),
    ['trackside',false,false,false,false]);
  await p.evaluate(()=>damageEnemy(enemies[0],1e5));
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>[showdown.active,state.paused,object('Thrown turret').visible]),[false,false,false]);
  await p.evaluate(()=>appear(10));
  await p.keyboard.press('Enter');
  assert.equal(await p.isVisible('#showdown'),false);
  await p.evaluate(()=>damageEnemy(enemies[0],1e5));
  await p.keyboard.press('p');
  assert.deepEqual(await p.evaluate(()=>[state.paused,showdown.active,object('Thrown turret').visible]),[true,false,false]);
  await p.uncheck('#bossShots');
  await p.click('#resume');
  await p.reload();await p.waitForFunction(()=>window.__api);
  assert.deepEqual(await p.evaluate(()=>{
    startGame();waveDelayT=0;startWave(5);updateWaves(.51);updateHUD();
    const open=[settings.bossShots,document.getElementById('bossShots').checked,showdown.active,!elitePanel.hidden];
    damageEnemy(enemies[0],1e5);
    return [...open,showdown.active,state.kills];
  }),[false,false,false,true,false,1]);
});

test('removing a boss releases the next upgrade choice before another frame can run',async t=>{
  const p=await stage(t);
  const result=await p.evaluate(()=>{
    appear(10);
    const active=showdown.active;
    clearEnemyModels();enemies.length=0;
    startWave(12);state.spawnQueue=0;state.waveClearTimer=.01;
    updateWaves(.02);
    return [active,showdown.active,document.body.classList.contains('bossShot'),state.mode];
  });
  assert.deepEqual(result,[true,false,false,'perk']);
  await p.keyboard.press('3');
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.wave,perkLevels.bounty]),['play',13,1]);
});

for(const [width,height] of [[568,320],[844,390]]){
  test('landscape boss controls at '+width+'×'+height+' skip safely, pause on rotation and fit the screen',async t=>{
    const p=await stage(t,width,height,true);
    await p.evaluate(()=>{appear(15);frame(10);});
    const layout=await p.evaluate(()=>{
      const bounds=id=>document.getElementById(id).getBoundingClientRect();
      const boxes=['bossLine','bossName','bossHint','skipBoss','pauseBoss'].map(bounds);
      const fit=boxes.every(b=>b.width>0 && b.y>0 && b.x>=0 && b.right<=innerWidth && b.bottom<=innerHeight);
      const separate=boxes.every((a,i)=>boxes.slice(i+1).every(b=>a.left>=b.right || a.right<=b.left ||
        a.top>=b.bottom || a.bottom<=b.top));
      return [fit,separate,boxes[3].width>=44,boxes[3].height>=44,boxes[4].width>=44,boxes[4].height>=44];
    });
    assert.deepEqual(layout,[true,true,true,true,true,true]);
    await p.tap('#skipBoss');
    assert.deepEqual(await p.evaluate(()=>[showdown.active,!!firing,bullets.length,aimStick.trigger]),[false,false,0,false]);
    await p.evaluate(()=>{damageEnemy(enemies[0],1e5);frame(40);});
    await p.tap('#pauseBoss');
    assert.deepEqual(await p.evaluate(()=>[state.paused,showdown.active]),[true,false]);
    await p.tap('#resume');
    await p.evaluate(()=>{appear(20);frame(90);});
    await p.setViewportSize({width:height,height:width});
    await p.waitForFunction(()=>!rotatePrompt.hidden);
    assert.deepEqual(await p.evaluate(()=>[state.paused,showdown.active]),[true,false]);
    await p.setViewportSize({width,height});
    await p.waitForFunction(()=>rotatePrompt.hidden);
    await p.tap('#resume');
    assert.ok(await p.isVisible('#driveStick'));
    assert.deepEqual(await p.evaluate(()=>[state.paused,showdown.active,renderer.getContext().getError()]),[false,false,0]);
  });
}

test('reduced motion, reduced shake and tactical games bypass the cut without losing combat cues',async t=>{
  const p=await stage(t);
  for(const motion of ['reduce','no-preference']){
    await p.emulateMedia({reducedMotion:motion});
    const result=await p.evaluate(()=>{
      settings.reducedShake=!reducedMotion.matches;
      startGame();waveDelayT=0;
      const e=appear(5);
      const enters=showdown.active;
      const cue=!elitePanel.hidden;
      damageEnemy(e,1e5);
      battleWear.fire(player);updateParticles(.06);renderView(camera);
      return [enters,cue,showdown.active,state.score,drawCount('Fireballs'),drawCount('Pressure waves'),
        drawCount('Flying armor'),drawCount('Tailpipe exhaust'),drawCount('Tracer ribbons'),
        ...thermal.uniforms.hot.value.toArray()];
    });
    assert.deepEqual(result,[false,true,false,1000,0,0,0,0,0,0,0,0]);
  }
  const tactical=await p.evaluate(()=>{
    settings.reducedShake=false;
    return ['commander','strategy'].map(mode=>{
      document.querySelector('input[value='+mode+']').checked=true;
      startGame();waveDelayT=0;
      const e=appear(10);
      const shown=showdown.active;
      damageEnemy(e,1e5);
      return [shown,showdown.active,squad.active,state.score];
    });
  });
  assert.deepEqual(tactical,[[false,false,true,1000],[false,false,true,1000]]);
});

test('fire, expanding pressure, spinning armor and falling debris share bounded pools and one damage event',async t=>{
  const p=await stage(t);
  const r=await p.evaluate(()=>{
    applyGraphics('high','sunset');
    player.graceT=0;
    const health=player.hp;
    const rng=Math.random;
    const counts=()=>['Fireballs','Pressure waves','Flying armor'].map(drawCount);
    const size=()=>object('Pressure waves').instanceMatrix.array[0];
    explode(2,0,4,10,1,'blast');
    const after=player.hp;
    Math.random=()=>{throw Error('Visual effects used the gameplay random stream');};
    ordnance.update(.08);
    const first=counts(),a=size();
    const metal=object('Flying armor').instanceMatrix.array;
    const y=metal[13],rot=metal[0];
    ordnance.update(.18);
    const expands=size()>a && metal[13]>y && metal[0]!==rot;
    for(let i=0;i<80;i++)ordnance.ignite(i%4,i%3,1,i%2?'blast':'structure');
    ordnance.update(.28);
    const budget=counts();
    Math.random=rng;
    renderView(camera);
    ordnance.update(.4);
    const fading=counts();
    ordnance.update(1.5);
    const cleared=counts();
    ordnance.ignite(0,0,1);ordnance.update(.14);startGame();
    return {health,after,first,expands,budget,fading,cleared,reset:counts(),
      error:renderer.getContext().getError()};
  });
  assert.equal(r.after,r.health-7);
  assert.ok(r.first[0]>1 && r.first[1]===1 && r.first[2]>0 && r.expands);
  assert.ok(r.budget[0]<=100 && r.budget[1]===10 && r.budget[2]===96);
  assert.ok(r.fading[0]>0 && r.fading[1]===0 && r.fading[2]>0);
  assert.deepEqual([r.cleared,r.reset,r.error],[[0,0,0],[0,0,0],0]);
});

test('each structure sheds its own panels, including moving machinery, independently of disposal and pathing',async t=>{
  const p=await stage(t);
  const result=await p.evaluate(()=>{
    const rows=[];
    const copies=()=>scene.children.filter(o=>o.name==='Collapsing structure' && o.visible);
    applyGraphics('medium','clear');
    for(const type of Object.keys(strategy.plans)){
      const mesh=baseArt.create(type);
      mesh.position.set(2,0,1);scene.add(mesh);
      baseArt.update(mesh,1,true,3,true,.86);
      let count=0;
      mesh.getObjectByName('Hull').traverseVisible(p=>{
        if(p.isMesh)count+=p.geometry.attributes.position.count;
      });
      demolition.capture({mesh,x:2,z:1,kind:'base'});
      baseArt.dispose(mesh);
      const m=copies()[0];
      const complete=!!m && m.geometry.drawRange.count===count && count>0 && m.castShadow
        && !!m.customDepthMaterial && m.geometry.attributes.uv.count>=count;
      const data=m.geometry.attributes;
      const panels=new Set();
      for(let i=0;i<count;i+=3)panels.add(data.pivot.getX(i)+','+data.pivot.getY(i));
      demolition.update(.28);renderView(camera);
      demolition.update(2.2);
      rows.push([type,complete,panels.size>2,!mesh.parent,!copies().length]);
    }
    document.querySelector('input[value=strategy]').checked=true;
    startGame();
    const ore=strategy.ore[0],b=strategy.place('extractor',ore.x,ore.z);
    strategy.work(b,30);strategy.update(0);
    strategy.hit(b,1);
    const intact=!copies().length;
    strategy.hit(b,1e5);
    const lost=[intact,!obstacles.includes(b),!strategy.buildings.includes(b),!b.mesh.parent,
      !!ore.mesh.visible,copies().length];
    startGame();
    const reset=!copies().length;
    const site=strategy.ore[0],obj=strategy.place('extractor',site.x,site.z);
    strategy.recycle(obj);
    return {rows,lost,reset,recycled:copies().length,error:renderer.getContext().getError()};
  });
  assert.deepEqual(result.rows.map(row=>row[0]).sort(),[
    'extractor','factory','hangar','helipad','hq','lab','plant','radar','repair','sam','sentry','wall'
  ]);
  for(const [type,...row] of result.rows)assert.deepEqual(row,[true,true,true,true],type);
  assert.deepEqual(result.lost,[true,true,true,true,true,1]);
  assert.deepEqual([result.reset,result.recycled,result.error],[true,0,0]);
});

test('a hidden Redwing building and a remote vehicle cannot leave a new effect through the fog',async t=>{
  const p=await stage(t);
  const result=await p.evaluate(()=>{
    document.querySelector('input[value=skirmish]').checked=true;startGame();
    const b=rival.buildings.find(o=>!recon.nearby(o.x,o.z));
    const visible=()=>scene.children.filter(o=>o.name==='Collapsing structure' && o.visible).length;
    b.known=true;b.mesh.visible=true;
    demolition.capture(b);ordnance.ignite(b.x,b.z,1);ordnance.update(.1);
    const e=spawnEnemy(1,'standard',{x:b.x,z:b.z});
    e.mesh.visible=false;
    thermal.prepare(camera);
    const hidden=[visible(),drawCount('Fireballs'),drawCount('Tailpipe exhaust')];
    player.pos.set(b.x,0,b.z);
    baseArt.update(b.mesh,1,true,3,true,0);
    demolition.capture(b);ordnance.ignite(b.x,b.z,1);ordnance.update(.15);
    const seen=[visible(),drawCount('Fireballs')>0];
    settings.reducedShake=true;
    updateParticles(.03);
    return [hidden,seen,visible(),drawCount('Fireballs')];
  });
  assert.deepEqual(result,[[0,0,0],[1,true],0,0]);
});

test('ribbons end at impact, glancing metal reflects a fading spark and neither can hurt a second target',async t=>{
  const p=await stage(t);
  const r=await p.evaluate(()=>{
    obstacles.length=0;
    const wall={alive:true,block:true,kind:'freight',x:3,z:0,hw:1,hd:6,h:3};
    obstacles.push(wall);
    const target=spawnEnemy(1,'standard',{x:.32,z:3.8});
    const hp=target.hp;
    fireBullet(0,-3,Math.PI/6,40,13,true);
    const mesh=object('Tracer ribbons');
    const read=i=>Array.from(mesh.instanceMatrix.array.slice(i*16,i*16+8));
    updateBullets(.055);tracers.prepare(camera);
    const inFlight=read(0);
    const flight=[mesh.count,bullets.length];
    updateBullets(.07);tracers.update(.03);tracers.prepare(camera);
    const contact=[mesh.count,bullets.length];
    const reflected=read(0);
    renderView(camera);
    tracers.update(.25);tracers.prepare(camera);
    const retired=mesh.count;
    const counts=[];
    for(const opts of [{},{pierce:1},{mortar:true}]){
      fireBullet(0,0,Math.PI/2,32,0,true,opts);
      const b=bullets.at(-1);
      if(b.pierce || b.mortar)b.vz=48;
      tracers.glance(b,-1,0);
      clearBullets();tracers.update(.02);tracers.prepare(camera);counts.push(mesh.count);
    }
    return {flight,contact,aligned:Math.abs(inFlight[0])<.001 && Math.abs(inFlight[2]+3)<.001 &&
      inFlight[4]>1 && inFlight[6]>inFlight[2],
      bounce:reflected[4]<reflected[0] && reflected[5]>reflected[1] && reflected[6]>reflected[2],
      counts,retired,harm:hp-target.hp,error:renderer.getContext().getError()};
  });
  assert.deepEqual(r,{flight:[1,1],contact:[2,0],aligned:true,bounce:true,counts:[0,0,0],retired:0,harm:0,error:0});
});

test('the received shot list drives one depth-tested layer with no duplicate hit simulation',async t=>{
  const p=await stage(t);
  const result=await p.evaluate(()=>{
    const sent=[{enemy:true,x:1,z:-2,tx:4,tz:7,life:.16},{enemy:false,x:3,z:9,tx:1,tz:2,life:.16}];
    state.duel=true;
    const before=JSON.stringify(sent);
    duelView.shots.push(...sent);
    tracers.prepare(camera);
    const n=drawCount('Tracer ribbons');
    settings.reducedShake=true;
    tracers.prepare(camera);
    const fallback=drawCount('Tracer ribbons');
    settings.reducedShake=false;
    duelView.clear();tracers.prepare(camera);
    return [n,fallback,drawCount('Tracer ribbons'),bullets.length,JSON.stringify(sent)===before];
  });
  assert.deepEqual(result,[2,0,0,0,true]);
});

test('the engine and muzzle project from real parts, cool down and refract only in the HDR path',async t=>{
  const p=await stage(t);
  const result=await p.evaluate(()=>{
    camera.position.set(4,2.3,-4.4);camera.lookAt(0,1,0);camera.updateMatrixWorld();
    player.groundSpeed=8;
    battleWear.fire(player);battleWear.update(.04);
    applyGraphics('medium','clear');updateWeather(.41);renderView(camera);
    const direct=[drawCount('Tailpipe exhaust')>0,...thermal.uniforms.hot.value.toArray()];
    const puff=object('Tailpipe exhaust').instanceMatrix.array;
    const rise=puff[13];
    player.groundSpeed=0;
    thermal.prepare(camera);
    if(rise!==puff[13])throw Error('Exhaust jumped on a throttle change');
    player.groundSpeed=8;
    const gl=renderer.getContext(),hot=thermal.uniforms.hot.value;
    function pixels(){
      renderView(camera);
      const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      const data=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    }
    applyGraphics('high','clear');
    const withHeat=pixels();
    const high=hot.toArray(),tip=thermal.uniforms.muzzle.value.x;
    const prepare=thermal.prepare;
    thermal.prepare=view=>{prepare(view);hot.set(0,0,0);};
    const without=pixels();
    thermal.prepare=prepare;
    let difference=0;
    for(let i=0;i<withHeat.length;i+=4){
      if(Math.abs(withHeat[i]-without[i])>2)difference++;
    }
    player.turretMesh.rotation.y=Math.PI/2;
    renderView(camera);
    const follows=Math.abs(thermal.uniforms.muzzle.value.x-tip)>.04;
    battleWear.update(2);renderView(camera);
    const cold=hot.y;
    ordnance.ignite(0,0,1);ordnance.update(.12);
    renderView(camera);const shock=hot.z;
    settings.reducedShake=true;
    renderView(camera);
    const off=[drawCount('Tailpipe exhaust'),...hot.toArray()];
    const e=spawnEnemy(2,'standard',{x:2,z:2});
    battleWear.fire(e);
    const model=e.mesh;
    recycleEnemyModel(e);enemies.splice(enemies.indexOf(e),1);
    const next=spawnEnemy(2,'standard',{x:0,z:0});
    return {direct,high,hdr:!!pipeline,difference,follows,cold,shock,off,
      reused:next.mesh===model,heat:next.mesh.userData.wear.heat,error:gl.getError()};
  });
  assert.deepEqual(result.direct,[true,0,0,0]);
  if(result.hdr){
    assert.ok(result.high[0]>0 && result.high[1]>0 && result.high[2]===0);
    assert.ok(result.difference>20,'No visible refraction: '+result.difference);
    assert.ok(result.follows && result.shock>0);
  }
  assert.deepEqual([result.cold,result.off,result.reused,result.heat,result.error],[0,[0,0,0,0],true,0,0]);
});

test('a busy fight rotates three GPU buffers per stream without duplicating CPU data or leaving a stale draw',async t=>{
  const p=await stage(t);
  const result=await p.evaluate(()=>{
    applyGraphics('medium','clear');
    camera.position.set(4,2.3,-4.4);camera.lookAt(0,1,0);
    const lamp=scene.children.find(m=>m.isInstancedMesh && m.geometry.attributes.intensity);
    const round=scene.children.find(m=>m.isInstancedMesh && m.geometry===bulletGeo);
    const batches=['Pressure waves','Flying armor','Fireballs','Tracer ribbons','Tailpipe exhaust'].map(object);
    const buffers=()=>[...batches,lamp,round].flatMap(m=>[m.instanceMatrix,m.instanceColor].filter(Boolean))
      .concat(lamp.geometry.attributes.intensity);
    const frames=[];
    ordnance.ignite(0,1,1);
    for(let i=0;i<9;i++){
      if(i%2===0)fireBullet(0,0,0,10,1,true);
      updateBullets(.01);ordnance.update(.01);renderView(camera);
      if(batches.some(m=>!m.count))throw Error('An effect disappeared early');
      frames.push(buffers());
    }
    const recycled=frames[0].every((a,i)=>new Set(frames.map(f=>f[i])).size===3 &&
      frames.every((f,n)=>f[i].array===a.array && f[i]===frames[n%3][i]));
    clearBullets();clearEffects();renderView(camera);
    return [recycled,frames[0].length,...batches.slice(0,4).map(m=>m.count),
      lamp.count,round.count,renderer.getContext().getError()];
  });
  assert.deepEqual(result,[true,13,0,0,0,0,0,0,0]);
});

test('pooled rounds, flashes and sparks batch during rendering and restore their visibility even after a draw fails',async t=>{
  const p=await stage(t);
  const r=await p.evaluate(()=>{
    applyGraphics('medium','clear');
    statsControl.checked=true;
    for(let i=0;i<72;i++)fireBullet(i%12-6,Math.floor(i/12)-3,.14,12,1,true);
    burst(0,0,88,0xffe990,4,.34,'spark',.8);
    muzzleFlash(2,3,0);
    const summary=()=>[bullets.length,particles.length,spritePool.filter(s=>s.visible).length,
      bullets.filter(b=>b.mesh.visible).length];
    const first=summary(),saved=shotBatch.prepare;
    shotBatch.prepare=()=>{};
    renderView(camera);
    const raw=renderer.info.render.calls;
    shotBatch.prepare=saved;
    renderView(camera);
    const grouped=renderer.info.render.calls;
    const rendered=summary();
    const draw=renderer.render;
    renderer.render=()=>{throw Error('Interrupted pass');};
    let caught=false;
    try{renderView(camera);}catch(e){caught=e.message==='Interrupted pass';}
    finally{renderer.render=draw;}
    const restored=summary();
    clearBullets();clearEffects();renderView(camera);
    return {raw,grouped,first,rendered,restored,caught,final:summary(),error:renderer.getContext().getError()};
  });
  assert.ok(r.raw-r.grouped>200,JSON.stringify(r));
  assert.deepEqual(r.rendered,r.first);
  assert.deepEqual(r.restored,r.first);
  assert.deepEqual([r.caught,r.final,r.error],[true,[0,0,0,0],0]);
});
