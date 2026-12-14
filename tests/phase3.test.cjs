'use strict';
const {test, assert, game}=require('./browser.cjs');

test('independent mixer levels, master mute, pause and redeploy', async t=>{
  const p=await game(t);
  await p.click('#btnStart');
  await p.keyboard.press('p');
  await p.locator('#musicLevel').press('Home');
  await p.locator('#effectsLevel').press('Home');
  await p.locator('#effectsLevel').press('ArrowRight');
  await p.locator('#lessShake').check();
  await p.locator('#quietMode').check();
  assert.deepEqual(await p.evaluate(()=>[AU.master.gain.value,AU.music.gain.value,
    +AU.effects.gain.value.toFixed(2),settings.reducedShake]),[0,0,.05,true]);
  await p.keyboard.press('m');
  assert.equal(await p.locator('#quietMode').isChecked(),false);
  await p.click('#resume');
  await p.evaluate(()=>{player.graceT=0;damagePlayer(200);});
  await p.click('#btnRestart');
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>[AU.master.gain.value,AU.music.gain.value,
    +AU.effects.gain.value.toFixed(2),settings.reducedShake]),[.5,0,.05,true]);
  await p.locator('#musicLevel').press('End');
  await p.locator('#effectsLevel').press('Home');
  await p.keyboard.press('p');
  assert.deepEqual(await p.evaluate(()=>[state.paused,AU.music.gain.value,AU.effects.gain.value]),[false,1,0]);
});

test('wave clear schedules one beat-aligned phrase and respects mute',async t=>{
  const p=await game(t);
  await p.click('#btnStart');
  const result=await p.evaluate(()=>{
    const times=[],lead=mLead;
    mLead=(...args)=>{times.push(args[0]);lead(...args);};
    const anchor=MUS.nextT, beat=musicStepDur()*2;
    waveDelayT=0;
    updateWaves(.01);updateWaves(.01);
    const count=times.length;
    settings.music=0;applyLevels();clearAccent();
    settings.music=75;applyLevels();toggleMute();clearAccent();
    mLead=lead;
    return [count,times.length,...times.map(t=>Math.abs((t-anchor)/beat-Math.round((t-anchor)/beat))<1e-5)];
  });
  assert.deepEqual(result,[4,4,true,true,true,true]);
});

test('bounded traces, animated treads, fading and clearing all residue',async t=>{
  const p=await game(t);
  const results=await p.evaluate(()=>{
    startGame();
    const e=spawnEnemy(1,'rival',{x:3,z:4});
    const travel=player.mesh.userData.travel;
    keys.KeyW=true;
    for(let i=0;i<25;i++) updatePlayer(1/30);
    const moved=player.mesh.userData.travel!==travel && treadMesh.count>0;
    damageEnemy(e,999);
    const wreck=traces.wrecks[0];
    const actual=[moved,wreck.visible,traces.burns[0].visible,obstacles.some(o=>o.mesh===wreck)];
    const dummy={};
    for(let i=0;i<1100;i++) stampTracks(dummy,{x:0,z:i%40},0,1);
    for(let i=0;i<100;i++){leaveWreck(e);leaveScorch(0,i%15,1);}
    updateTraces(.1);
    const size=()=>[treadMesh.count,traces.wrecks.filter(w=>w.visible).length,traces.burns.filter(b=>b.visible).length];
    const limits=size();
    renderer.render(scene,camera);
    const geometries=renderer.info.memory.geometries;
    updateTraces(6.1);
    const early=size();
    updateTraces(20);
    const expiry=[traces.stamps.every(t=>t.age>=12),...size().slice(1)];
    for(let i=0;i<100;i++){leaveWreck(e);leaveScorch(0,i%15,1);}
    renderer.render(scene,camera);
    const stable=geometries===renderer.info.memory.geometries;
    startGame();
    return {actual,limits,early,expiry,stable,reset:size()};
  });
  assert.deepEqual(results,{actual:[true,true,true,false],limits:[320,8,24],early:[320,0,24],
    expiry:[true,0,0],stable:true,reset:[0,0,0]});
});

test('hit direction follows source, ignores grace hits and attributes environmental damage',async t=>{
  const p=await game(t);
  const rows=await p.evaluate(()=>{
    startGame();
    player.graceT=0;
    fireBullet(3,0,-Math.PI/2,24,20,false,{role:'heavy'});
    updateBullets(.1);
    damagePlayer(7,{kind:'rival',x:-3,z:0});
    updateHUD();
    const a=[hitSummary(),hitArc.hidden];
    state.time+=.9;updateHUD();
    a.push(hitArc.hidden);
    player.graceT=0;
    damageBarrel(addBarrel(-3,0));
    a.push(hitSummary());
    player.graceT=0;
    explode(0,0,4,12,1,'self');
    updateHUD();
    a.push(hitSummary(),hitArc.classList.contains('centered'));
    return a;
  });
  assert.match(rows[0],/Heavy · East · −20/);
  assert.deepEqual(rows.slice(1,3),[false,true]);
  assert.match(rows[3],/Barrel explosion · West/);
  assert.match(rows[4],/Own blast/);
  assert.equal(rows[5],true);
});

for(const [width,height] of [[1280,720],[1920,1080]]){
  for(const reduced of [false,true]){
    test(width+'×'+height+' HUD, nearest marker, loadout, hit and loss'+(reduced?' with music off and reduced shake':''),async t=>{
      const p=await game(t,width);
      await p.setViewportSize({width,height});
      await p.click('#btnStart');
      if(reduced){
        await p.keyboard.press('p');
        await p.locator('#musicLevel').press('Home');
        await p.locator('#lessShake').check();
        await p.click('#resume');
      }
      const visible=await p.evaluate(()=>{
        waveDelayT=0;
        for(let n=2;n<=14;n++) startWave(n);
        state.spawnTimer=100;
        const near=spawnEnemy(5,'rival',{x:5,z:4});
        spawnEnemy(5,'elite',{x:-4,z:-11});
        for(const z of [32,-36]) spawnEnemy(3,'heavy',{x:2,z});
        player.h=Math.PI/2;
        player.aimH=0;
        player.graceT=0;
        damagePlayer(12,{x:0,z:-5,kind:'rival'});
        updateHUD();
        const rect=id=>document.getElementById(id).getBoundingClientRect();
        const center=rect('nearest'),v=near.mesh.position.clone().setY(1).project(camera);
        const regions=['announce','topleft','topright','elite','minimap','reload','hint'].map(rect);
        const noOverlap=regions.every((a,i)=>regions.slice(i+1).every(b=>
          a.right<=b.left || a.left>=b.right || a.bottom<=b.top || a.top>=b.bottom));
        const marks=edges.filter(e=>!e.hidden).map(e=>e.getBoundingClientRect());
        return [el.loadout.innerText,healthText.innerText,hitSummary(),marks.length,
          marks.every(r=>r.x>=0 && r.right<=innerWidth && r.y>=0 && r.bottom<=innerHeight),
          Math.abs(center.x+center.width/2-(1+v.x)*innerWidth/2)<2,
          noOverlap,rect('announce').bottom<innerHeight*.35,settings.reducedShake,settings.music];
      });
      assert.deepEqual(visible,['AP-4 ROUNDS','88','Last hit · Rival · North · −12 armor',2,true,true,true,true,reduced,reduced?0:75]);
      await p.waitForFunction(()=>Math.abs(player.mesh.rotation.y-player.h)<.001);
      assert.deepEqual(await p.evaluate(()=>{
        const arrow=player.mesh.getObjectByName('heading');
        const v=arrow.getWorldPosition(new THREE.Vector3());
        state.time+=4;updateHUD();
        return [v.x>player.pos.x+3,Math.abs(v.z-player.pos.z)<.1,gear.hidden,tier.innerText,
          gearIcons.children.length,gear.scrollWidth<=gear.clientWidth,hitArc.hidden];
      }),[true,true,false,'AP 4',9,true,true]);
      await p.keyboard.press('p');
      assert.match(await p.locator('#fullGear').innerText(),/TWIN CANNON.*OVERCHARGE.*AP-4/);
      assert.doesNotMatch(await p.locator('#fullGear').innerText(),/AP-1/);
      assert.match(await p.locator('#recentReward').innerText(),/AP-4 ROUNDS/);
      await p.click('#resume');
      await p.evaluate(()=>{player.graceT=0;damagePlayer(100,{x:0,z:5,kind:'elite'});});
      await p.locator('#over').waitFor();
      assert.match(await p.locator('#lossCause').innerText(),/Foundry King · South/);
      await p.click('#btnRestart');
      assert.deepEqual(await p.evaluate(()=>[state.lastHit,hitArc.hidden,nearest.hidden,
        edges.every(mark=>mark.hidden),settings.reducedShake]),[null,true,true,true,reduced]);
    });
  }
}
