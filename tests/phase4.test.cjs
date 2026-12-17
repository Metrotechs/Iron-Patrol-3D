'use strict';
const {test,assert,game}=require('./browser.cjs');

async function lose(page,score,wave,kills){
  await page.evaluate(values=>{
    Object.assign(state,values);
    player.graceT=0;
    damagePlayer(999);
  },{score,wave,kills});
  await page.locator('#btnRestart').waitFor();
}
const layout=page=>page.evaluate(()=>obstacles.map(o=>[
  o.kind,o.x,o.z,o.hw,o.hd,o.h,o.alive,o.mesh?.rotation.x,o.mesh?.material?.color?.getHex()
]));

test('map validation, preview, audio-independent replay and fresh terrain on all arenas',async t=>{
  const p=await game(t);
  const seed=p.locator('#mapSeed');
  for(const invalid of ['','1234','ABCDEFGH']){
    await seed.fill(invalid);
    await p.click('#btnStart');
    assert.equal(await p.evaluate(()=>state.mode),'menu');
  }
  for(const arena of ['Depot 07','Switchyard 12','Random field']){
    await p.getByText(arena,{exact:true}).click();
    await seed.fill('00abcde0');
    assert.equal(await seed.inputValue(),'00ABCDE0');
    const initial=await layout(p);
    await p.click('#shuffle');
    assert.notDeepEqual(await layout(p),initial);
    await seed.fill('00abcde0');
    await seed.press('Enter');
    await p.waitForFunction(()=>state.mode==='play');
    assert.deepEqual(await layout(p),initial);
    await p.evaluate(()=>{
      for(let i=0;i<5000;i++)Math.random();
      burst(0,2,40,0xffffff,1,.4,'smoke');
      const drum=obstacles.find(o=>o.barrel);
      if(drum) damageBarrel(drum);
    });
    await lose(p,1250,5,7);
    assert.match(await p.locator('#mapResult').innerText(),/00ABCDE0/);
    await p.click('#btnRestart');
    assert.deepEqual(await layout(p),initial);
    await p.reload();
    assert.equal(await seed.inputValue(),'00ABCDE0');
    assert.match(await p.locator('#bestHeading').textContent(),new RegExp(arena));
    assert.equal(await p.locator('#bestScore').innerText(),'1,250');
    assert.deepEqual(await layout(p),initial);
  }
});

test('Switchyard crossing, flank routes, freight cover and stable redeploy resources',async t=>{
  const p=await game(t);
  await p.getByText('Switchyard 12',{exact:true}).click();
  const result=await p.evaluate(()=>{
    const counts=[],failures=[];
    state.seed=42;Math.random=randomFor(42);
    for(let i=0;i<10;i++){
      startGame();
      renderer.render(scene,camera);
      counts.push({...renderer.info.memory});
    }
    for(let n=-51;n<=51;n++){
      if(!openPoint(n,0,2.2) || !openPoint(0,n,2.2)) failures.push(n);
    }
    const cars=obstacles.filter(o=>o.kind==='freight');
    const blocking=cars.every(o=>!openPoint(o.x,o.z,1) && losBlocked(o.x-5,o.z,o.x+5,o.z));
    let trials=0,longest=0;
    for(const [x,z] of [[51,20],[-51,-20],[12,51],[-12,-51],[28,51],[-28,-51],[51,-12],[-51,12]]){
      for(const role of ['standard','heavy','rival','elite']){
        const e=spawnEnemy(3,role,{x,z});
        let i=0;
        // The elite can stop to charge at up to 34 units. A clear attack
        // from the crossing is also an encounter, even outside 20 units.
        for(;i<1350;i++){
          updateEnemies(1/30);updateParticles(1/30);
          if((Math.hypot(e.x,e.z)<20 || bullets.length) && !losBlocked(e.x,e.z,0,0)) break;
        }
        if(i===1350)failures.push([x,z,role,e.x,e.z]);
        trials++;
        longest=Math.max(i/30,longest);
        scene.remove(e.mesh);disposeObj(e.mesh);enemies.length=0;clearBullets();
      }
    }
    return {counts,failures,trials,longest,blocking,cars:cars.length};
  });
  t.diagnostic(result.trials+' approaches, slowest '+result.longest.toFixed(2)+'s');
  assert.deepEqual(result.failures,[]);
  assert.equal(result.cars,8);
  assert.equal(result.blocking,true);
  for(const count of result.counts)assert.deepEqual(count,result.counts[0]);
});

test('personal records track three independent maxima per arena and restore the top scoring map',async t=>{
  const p=await game(t);
  await p.fill('#mapSeed','FFFFFFFF');
  await p.click('#btnStart');
  const first=await layout(p);
  await lose(p,7700,8,18);
  assert.match(await p.locator('#recordResult').innerText(),/New high score/);
  await p.click('#backMenu');
  assert.equal(await p.locator('#bestMap').isDisabled(),true);
  await p.fill('#mapSeed','00000000');
  await p.click('#btnStart');
  await lose(p,6500,9,22);
  assert.match(await p.locator('#recordResult').innerText(),/7,700 pts · Wave 9 · 22 kills/);
  await p.reload();
  assert.equal(await p.inputValue('#mapSeed'),'00000000');
  assert.deepEqual(await p.locator('.bestStats b').allTextContents(),['7,700','9','22']);
  await p.click('#bestMap');
  assert.deepEqual(await layout(p),first);
  await p.getByText('Random field',{exact:true}).click();
  assert.equal(await p.locator('#firstRun').isVisible(),true);
  await p.click('#btnStart');
  await lose(p,350,1,2);
  await p.reload();
  assert.deepEqual(await p.locator('.bestStats b').allTextContents(),['350','1','2']);
  await p.getByText('Depot 07',{exact:true}).click();
  assert.deepEqual(await p.locator('.bestStats b').allTextContents(),['7,700','9','22']);
});

test('settings persist across reload, including zero volume, master mute and actual audio gains',async t=>{
  const p=await game(t);
  await p.click('#btnStart');
  await p.keyboard.press('p');
  await p.locator('#musicLevel').press('Home');
  await p.locator('#effectsLevel').press('ArrowLeft');
  await p.check('#lessShake');
  await p.keyboard.press('m');
  await p.reload();
  await p.click('#btnStart');
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>[
    document.querySelector('#musicValue').value,document.querySelector('#effectsValue').value,
    document.querySelector('#lessShake').checked,document.querySelector('#quietMode').checked,
    AU.master.gain.value,AU.music.gain.value,+AU.effects.gain.value.toFixed(2)
  ]),['0%','95%',true,true,0,0,.95]);
});

test('bad storage data falls back to defaults and blocked storage leaves replay playable',async t=>{
  const p=await game(t);
  await p.evaluate(()=>{
    localStorage.setItem(saveKey+'settings','{"muted":"no","effects":-10,"music":777,"reducedShake":42,"bossShots":"no"}');
    localStorage.setItem(saveKey+'best.depot','{');
    localStorage.setItem(saveKey+'map','{"arena":"junk","seed":-1}');
  });
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>[settings,AU.muted,bests.depot,state.arena]),
    [{music:75,effects:100,engine:70,ambience:60,reducedShake:false,bossShots:true},false,null,'depot']);
  await p.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Denied','SecurityError');}});
  });
  await p.reload();
  await p.click('#btnStart');
  await lose(p,400,2,4);
  assert.equal(await p.locator('#over .storageWarning').isVisible(),true);
  await p.click('#backMenu');
  assert.equal(await p.locator('#bestScore').innerText(),'400');
  await p.click('#btnStart');
  assert.equal(await p.evaluate(()=>state.mode),'play');
});

test('late wave rosters include breaks and respect total and simultaneous limits',async t=>{
  const p=await game(t);
  const rows=await p.evaluate(()=>{
    const rows=[];
    for(const wave of [6,7,10,20,30,300]){
      startGame();waveDelayT=0;startWave(wave);
      const roles=[],waits=[];
      let peak=0;
      for(let i=0;i<80 && state.spawnQueue;i++){
        const before=state.spawnQueue;
        updateWaves(3);
        if(before===state.spawnQueue){
          if(enemies.length===8)damageEnemy(enemies[0],99999);
          continue;
        }
        roles.push(enemies.at(-1).role);
        waits.push(state.spawnTimer);
        peak=Math.max(peak,enemies.length);
      }
      const hp=enemies.find(e=>e.role==='standard')?.hp;
      for(const e of enemies.slice()) damageEnemy(e,99999);
      updateWaves(.01);
      rows.push({wave,roles,waits,peak,hp,cleared:state.waveClearTimer>0});
    }
    return rows;
  });
  for(const r of rows){
    assert.equal(r.roles.length,Math.min(16,r.wave+3));
    assert.equal(r.peak,8);
    assert.equal(r.roles.filter(role=>role==='elite').length,r.wave%5===0?1:0);
    assert.ok(r.roles.includes('rival') && r.roles.includes('heavy'));
    assert.ok(r.waits[2]>2 && r.waits[1]<.6);
    assert.ok(r.cleared);
  }
  assert.notDeepEqual(rows[0].roles.slice(0,3),rows[1].roles.slice(0,3));
  assert.equal(rows.at(-1).hp,rows.at(-2).hp);
});

test('tiers, active pickups and HUD stay bounded through wave 1000',async t=>{
  const p=await game(t,960);
  const result=await p.evaluate(()=>{
    startGame();
    for(let n=2;n<=15;n++) startWave(n);
    for(let i=0;i<12;i++)dropPickup(4,4);
    const snapshot=()=>{
      renderer.render(scene,camera);
      return [state.apTier,player.extras.children.length,player.dmgMul,player.cdMul,
        pickups.length,scene.children.length,renderer.info.memory.geometries];
    };
    const first=snapshot();
    for(let i=16;i<=1000;i++){
      unlockNextWeapon(i);dropPickup(i%30,4);
    }
    startWave(1000);
    state.score=100000000;state.time=1000;updateHUD();
    const result={first,last:snapshot(),label:tier.textContent,icons:gearIcons.children.length,
      fits:!gear.hidden && gear.scrollWidth<=gear.clientWidth,latest:state.rewardUntil};
    startGame();
    return {...result,reset:[state.apTier,player.extras,pickups.length,player.dmgMul,player.cdMul]};
  });
  assert.deepEqual(result.first,result.last);
  assert.deepEqual(result.last.slice(0,5),[5,19,2.08,.9*.8,12]);
  assert.deepEqual([result.label,result.icons,result.fits,result.latest],['AP 5',9,true,0]);
  assert.deepEqual(result.reset,[0,null,0,1,1]);
});

test('30, 60 and 120 Hz agree on continuous cooldowns, movement and restart from idle',async t=>{
  const p=await game(t);
  const rows=await p.evaluate(()=>{
    const fire=fireBullet;
    try{
      return [30,60,120].map(hz=>{
        startGame();keys.KeyW=true;
        for(let i=0;i<4*hz;i++)updatePlayer(1/hz);
        const distance=player.pos.z;
        startGame();
        for(let w=2;w<=15;w++)unlockNextWeapon(w);
        const count=[0,0,0];
        fireBullet=(x,z,h,speed,dmg,own,opts)=>{
          if(speed===34)count[0]++;
          if(opts.size===.6)count[1]++;
          if(opts.mortar)count[2]++;
        };
        const play=seconds=>{
          for(let i=0;i<seconds*hz;i++){updatePlayer(1/hz);updateParticles(1/hz);}
        };
        keys.Space=true;play(10);
        const totals=count.slice();
        keys.Space=false;play(3);keys.Space=true;updatePlayer(1/hz);
        return {distance,totals,afterIdle:count.map((v,i)=>v-totals[i])};
      });
    }finally{fireBullet=fire;}
  });
  t.diagnostic(JSON.stringify(rows));
  for(const row of rows){
    assert.ok(Math.abs(row.distance-28.5)<.15);
    assert.equal(row.totals[0],54*4);
    assert.ok(Math.abs(row.totals[1]-232)<=1);
    assert.equal(row.totals[2],6);
    assert.deepEqual(row.afterIdle,[4,1,1]);
  }
});
