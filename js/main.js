'use strict';
/* IRON PATROL — main.js */
// ================================================================
// MAIN LOOP
// ================================================================
// Static views only draw on entry or when settings/viewport change.
// Queue at most one callback, including when a dialog opens inside a frame.
const clock=new THREE.Clock();
let pendingFrame=null,menuTime=null;
function queueFrame(){
  if(pendingFrame===null && !document.hidden && rotatePrompt.hidden)
    pendingFrame=requestAnimationFrame(frame);
}
function wakeGame(){
  resetPacing();
  clock.getDelta();
  menuTime=null;
  queueFrame();
}
function sleepGame(){
  if(state.mode==='opening' || (state.mode==='play' && !state.paused))togglePause();
  else clearInput();
  if(MUS.mode==='menu'){
    musicPause(true);syncDeck();
  }
  if(AU.ctx?.state==='running')AU.ctx.suspend().catch(()=>{});
  if(pendingFrame!==null)cancelAnimationFrame(pendingFrame);
  pendingFrame=null;
}
function restoreGame(){
  if(document.hidden)return;
  if(state.mode==='film' && AU.ctx?.state==='suspended')unlockAudio();
  if(MUS.mode==='menu' && MUS.paused){
    unlockAudio();
    musicPause(false);syncDeck();
  }
  wakeGame();
}
document.addEventListener('visibilitychange',()=>document.hidden?sleepGame():restoreGame());
addEventListener('pagehide',sleepGame);
addEventListener('pageshow',e=>{if(e.persisted)restoreGame();});
canvas.addEventListener('webglcontextrestored',wakeGame);

function updateSolo(dt){
  state.time+=dt;
  if(fronts.cover.length){
    fronts.step(state.time);
    if(!player.alive || showdown.active)return;
  }
  if(waveDelayT>0){ waveDelayT-=dt; if(waveDelayT<=0) startWave(1); }
  if(squad.active){
    tactics.update();
    updateSquad(dt);
  }
  else updatePlayer(dt);
  if(strategy.active)strategy.update(dt);
  if(rival.active)rival.update(dt);
  if(airWing.active)airWing.step(dt);
  updateEnemies(dt);
  updateBullets(dt);
  if(player.alive && state.mode==='play'){
    updatePickups(dt);
    if(campaign.active)campaign.update(dt);
    else if(!rival.active)updateWaves(dt);
  }
}

function frame(timestamp){
  pendingFrame=null;
  if(document.hidden || !rotatePrompt.hidden)return;
  const elapsed=clock.getDelta(),dt=Math.min(elapsed,.05);
  if(state.mode==='menu'){
    if(graphics.weather!=='clear' || (battlefields.active() && !settings.reducedShake && !reducedMotion.matches)){
      queueFrame();
      if(menuTime!==null && (menuTime+=dt)<1/24)return;
      updateWeather(Math.min(menuTime||0,.08));menuTime=0;
    }
    drawMenu();
    return;
  }
  if(state.mode==='opening'){
    // A cold shader or a stalled frame should only advance one small step
    // through the route. Always leave enough time to see and skip the shot.
    battlefieldOpening.frame(Math.min(elapsed,.12));
    renderView(camera);
    queueFrame();
    return;
  }
  if(state.mode==='film'){
    if(campaign.relays.length)(campaign.dawn?dawnArt:relayArt).update(dt);
    missionFilm.frame(dt);
    renderView(camera);
    queueFrame();
    return;
  }
  if(state.paused || state.mode==='perk' || state.mode==='over'){
    renderView(camera);
    return;
  }
  if(showdown.active && showdown.frame(dt)){queueFrame();return;}
  if(state.mode==='play'){
    if(state.duel)online.frame(dt);
    else updateSolo(dt);
  }
  // A final hit can start the signoff in the middle of this frame.
  if(state.mode==='film'){queueFrame();return;}
  // Finish the death animation without advancing gameplay or the score.
  if(state.mode==='dying'){
    if(bullets.length) clearBullets();
    state.dying-=dt;
    if(state.dying<=0) gameOver();
  }
  if(state.mode!=='perk'){
    updateWeather(dt);
    updateProps(dt);
    updateTraces(dt);
    battleWear.update(dt);
    impacts.update(dt);
    updateParticles(dt);
  }

  updateCamera(dt);

  // keep tank synced even outside 'play' (menu idle / post-death)
  if(player.mesh&&player.mesh.visible){
    player.mesh.position.set(player.pos.x,0,player.pos.z);
    player.mesh.rotation.y=player.h;
    player.turretMesh.rotation.y=player.aimH-player.h;
  }

  if(state.mode==='play'){
    sampleFrame(timestamp);
    updateHUD();
  }
  if(!showdown.active || !showdown.frame(0))renderView(camera);
  if(state.mode==='play' || state.mode==='dying')queueFrame();
}

// ---------------- boot ----------------
addEventListener('resize',()=>{
  layoutTouch();
  resizeView();
});
layoutTouch();
camera.aspect=innerWidth/innerHeight;
camera.updateProjectionMatrix();
initGraphics();
initCamera();
buildWorld();
spawnPlayer();
frame();

// debug/test hook
window.__api={state,get player(){return player;},squad,camera,enemies,bullets,obstacles,pickups,startGame,audioInit,spawnEnemy,damageEnemy,damagePlayer,damageBarrel,explode,dropPickup,updatePickups,startWave,gameOver,ARMORY,unlockNextWeapon,loadoutLabel,fireBullet};
