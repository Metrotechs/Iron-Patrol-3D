'use strict';
const {test,assert,game}=require('./browser.cjs');

async function manual(t,width,height,touch){
  const p=await game(t,width,height,touch,{openings:true});
  await p.evaluate(()=>{
    cancelAnimationFrame(pendingFrame);pendingFrame=null;queueFrame=()=>{};
    state.seed=42;
  });
  return p;
}

for(const touch of [false,true])test((touch?'Compact touch':'Desktop')+' renders all eight routes and restores the selected camera',async t=>{
  const p=await manual(t,touch?568:1280,touch?320:720,touch);
  const rows=await p.evaluate(()=>{
    const canSkip=document.getElementById('skipOpening'),opening=document.getElementById('battlefieldOpening');
    const shots=[];
    setCameraMode('trackside');
    for(const arena of Object.keys(arenaNames)){
      document.querySelector('input[name=arena][value='+arena+']').checked=true;
      startGame(true);
      const text=document.getElementById('openingTitle').textContent;
      const rect=canSkip.getBoundingClientRect();
      const first=camera.position.toArray();
      let margin=Infinity;
      for(let i=0;i<8;i++){
        battlefieldOpening.frame(.25);
        const {x,y,z}=camera.position;
        for(const o of obstacles)if(o.alive && o.block && o.kind!=='water' &&
          Math.abs(x-o.x)<o.hw+.5 && Math.abs(z-o.z)<o.hd+.5)margin=Math.min(margin,y-o.h);
      }
      renderView(camera);
      const durationOK=state.mode==='opening' && state.time===0 && state.wave===1 &&
        enemies.length===0 && bullets.length===0 && waveDelayT>0;
      const moved=camera.position.distanceTo(new THREE.Vector3(...first))>1;
      const buttonFits=rect.width>=44 && rect.height>=44 && rect.right<=innerWidth &&
        rect.left>=0 && rect.top>=0 && rect.bottom<innerHeight;
      const positioned=document.activeElement===canSkip;
      battlefieldOpening.frame(.9);
      const resumed=state.mode==='play' && cameraRig.mode==='trackside' && camera.fov===48 &&
        state.time===0 && opening.hidden && !document.body.classList.contains('opening');
      shots.push({arena,text,first,margin,buttonFits,positioned,moved,resumed,durationOK,
        error:renderer.getContext().getError()});
    }
    return shots;
  });
  assert.equal(rows.length,8);
  assert.equal(new Set(rows.map(r=>r.first.join(','))).size,8);
  assert.deepEqual(rows.map(r=>r.text),['Depot 07','Switchyard 12','Random field','Blackwater Port',
    'Ashfall City','Arctic Command','Red Canyon','Neon Foundry']);
  for(const r of rows){
    assert.ok(r.buttonFits && r.positioned && r.moved && r.durationOK && r.resumed,JSON.stringify(r));
    assert.ok(r.margin>=1.5);
    assert.equal(r.error,0);
  }
});

test('Desktop deploy opens by default, keyboard skip consumes the input and the preference persists',async t=>{
  const p=await manual(t,1000,560,false);
  await p.click('#btnStart');
  await p.waitForFunction(()=>battlefieldOpening.active);
  await p.keyboard.down('w');
  await p.keyboard.press('Space');
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.time,!!keys.Space,!!keys.KeyW,firing,
    bullets.length,driveStick.power,aimStick.power]),['play',0,false,false,false,0,0,0]);
  await p.keyboard.up('w');
  await p.keyboard.press('p');
  await p.uncheck('#openingShots');
  await p.reload();
  await p.click('#btnStart');
  assert.deepEqual(await p.evaluate(()=>[settings.openings,state.mode,battlefieldOpening.active]),[false,'play',false]);
});

test('Landscape touch skips with one tap, and rotating during a shot resumes into normal Pause',async t=>{
  const p=await game(t,568,320,true,{openings:true});
  // Slow only the opening clock so rotation and taps are deterministic
  // even on a heavily loaded browser. Let normal play run at full speed.
  await p.evaluate(()=>{
    const delta=clock.getDelta.bind(clock);
    clock.getDelta=()=>battlefieldOpening.active?Math.min(.005,delta()):delta();
  });
  await p.tap('#btnStart');
  await p.locator('#skipOpening').waitFor();
  assert.equal(await p.isVisible('#driveStick'),false);
  await p.tap('#skipOpening');
  await p.waitForFunction(()=>state.mode==='play' && state.time>0);
  assert.equal(await p.isVisible('#driveStick'),true);
  assert.deepEqual(await p.evaluate(()=>[driveStick.power,aimStick.power,!!firing]),[0,0,false]);
  await p.evaluate(()=>{returnToMenu();});
  await p.tap('#btnStart');
  await p.locator('#skipOpening').waitFor();
  await p.setViewportSize({width:320,height:568});
  await p.locator('#rotatePrompt').waitFor();
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.paused,battlefieldOpening.active,state.time]),
    ['play',true,false,0]);
  await p.setViewportSize({width:568,height:320});
  await p.locator('#resume').waitFor();
  await p.tap('#resume');
  await p.waitForFunction(()=>state.time>0 && !state.paused);
  assert.equal(await p.isVisible('#driveStick'),true);
});

test('Reduced motion and campaign or online deployments bypass the solo opening',async t=>{
  const p=await manual(t,1000,620,false);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.click('#btnStart');
  assert.deepEqual(await p.evaluate(()=>[state.mode,battlefieldOpening.active]),['play',false]);
  await p.emulateMedia({reducedMotion:'no-preference'});
  const bypass=await p.evaluate(()=>{
    settings.reducedShake=true;startGame(true);
    const motion=battlefieldOpening.active;
    settings.reducedShake=false;
    state.duel=true;
    const onlineResult=battlefieldOpening.start();
    state.duel=false;
    const active=Object.getOwnPropertyDescriptor(campaign,'active');
    Object.defineProperty(campaign,'active',{value:true,configurable:true});
    const campaignResult=battlefieldOpening.start();
    Object.defineProperty(campaign,'active',active);
    return [motion,onlineResult,campaignResult,document.body.classList.contains('opening')];
  });
  assert.deepEqual(bypass,[false,false,false,false]);
});

test('Frontline opening keeps enemy units shrouded and hands off to the friendly sector',async t=>{
  const p=await manual(t,960,540,false);
  const result=await p.evaluate(()=>{
    document.querySelector('input[value=skirmish]').checked=true;
    document.querySelector('input[value=foundry]').checked=true;
    document.getElementById('frontline').checked=true;
    startGame(true);
    const before=[state.mode,state.time,squad.units.length,enemies.some(e=>e.mesh.visible),
      camera.position.distanceTo(player.pos)<22];
    battlefieldOpening.frame(1);
    renderView(camera);
    const shrouded=enemies.length>0 && enemies.every(e=>!e.mesh.visible);
    battlefieldOpening.skip();
    return {before,shrouded,after:[state.mode,squad.command,Math.abs(camTarget.z-player.pos.z)<12,
      state.time,renderer.getContext().getError()]};
  });
  assert.deepEqual(result.before,['opening',0,6,false,true]);
  assert.equal(result.shrouded,true);
  assert.deepEqual(result.after,['play',true,true,0,0]);
});

test('A long render stall leaves the opening visible and skippable',async t=>{
  const p=await manual(t,844,390,false);
  const r=await p.evaluate(()=>{
    startGame(true);
    clock.getDelta=()=>4;
    frame(performance.now());
    const afterFrame=[state.mode,state.time,battlefieldOpening.active];
    battlefieldOpening.skip();
    return [...afterFrame,state.mode,state.time];
  });
  assert.deepEqual(r,['opening',0,true,'play',0]);
});

test('A normal frame completes the shot before the first wave or movement advances',async t=>{
  const p=await game(t,844,390,true,{openings:true});
  await p.tap('#btnStart');
  await p.locator('#battlefieldOpening').waitFor();
  await p.evaluate(()=>{waveDelayT=.35;});
  assert.equal(await p.evaluate(()=>state.time),0);
  await p.waitForFunction(()=>state.mode==='play' && state.time>.03);
  assert.ok(await p.evaluate(()=>state.wave===1 && !battlefieldOpening.active));
});
