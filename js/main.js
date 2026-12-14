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
  if(state.mode==='play' && !state.paused)togglePause();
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

function frame(timestamp){
  pendingFrame=null;
  if(document.hidden || !rotatePrompt.hidden)return;
  const dt=Math.min(clock.getDelta(),.05);
  if(state.mode==='menu'){
    if(graphics.weather!=='clear'){
      queueFrame();
      if(menuTime!==null && (menuTime+=dt)<1/24)return;
      updateWeather(Math.min(menuTime||0,.08));menuTime=0;
    }
    drawMenu();
    return;
  }
  if(state.paused || state.mode==='perk' || state.mode==='over'){
    renderView(camera);
    return;
  }
  if(state.mode==='play'){
    state.time+=dt;
    if(waveDelayT>0){ waveDelayT-=dt; if(waveDelayT<=0) startWave(1); }
    updatePlayer(dt);
    updateEnemies(dt);
    updateBullets(dt);
    if(player.alive){
      updatePickups(dt);
      updateWaves(dt);
    }
  }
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
    updateParticles(dt);
  }

  // camera follow + shake
  const look=player.pos;
  camTarget.lerp(tmpV.set(look.x,0,look.z), 1-Math.pow(0.001,dt));
  state.shake=state.paused?0:Math.max(0,state.shake-dt*1.8);
  const sh=state.shake*state.shake*(settings.reducedShake ? .1 : 1);
  camera.position.set(
    camTarget.x+CAM_OFF.x+(sh?rnd(-1,1)*sh:0),
    CAM_OFF.y+(sh?rnd(-1,1)*sh*.6:0),
    camTarget.z+CAM_OFF.z+(sh?rnd(-1,1)*sh:0));
  camera.lookAt(camTarget.x,0,camTarget.z);
  camera.updateMatrixWorld();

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
  renderView(camera);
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
buildWorld();
spawnPlayer();
frame();

// debug/test hook
window.__api={state,player,camera,enemies,bullets,obstacles,pickups,startGame,audioInit,spawnEnemy,damageEnemy,damagePlayer,damageBarrel,explode,dropPickup,updatePickups,startWave,gameOver,ARMORY,unlockNextWeapon,loadoutLabel,fireBullet};
