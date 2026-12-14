'use strict';
/* IRON PATROL — flow.js */
// ================================================================
// GAME FLOW
// ================================================================
function togglePause(){
  if(state.mode!=='play' || (state.paused && !rotatePrompt.hidden)) return;
  clearInput();
  state.paused=!state.paused;
  el.paused.classList.toggle('show',state.paused);
  el.cross.style.display=state.paused?'none':'block';
  document.body.classList.toggle('paused',state.paused);
  syncTouchControls();
  if(state.paused) showPauseDetails();
  else unlockAudio();
  if(state.paused)clearSounds();
  musicPause(state.paused);
  wakeGame();
}
function toggleMute(){
  AU.muted=!AU.muted;
  if(AU.master) AU.master.gain.value=AU.muted?0:0.5;
  syncMute();
  saveSettings();
}
function syncMute(){
  syncDeck();
  document.getElementById('quietMode').checked=AU.muted;
  document.getElementById('muteState').textContent=AU.muted?'Unmute':'Mute';
}
restorePreferences();
syncMute();
document.getElementById('lessShake').checked=settings.reducedShake;
function resetRun(){
  clearSounds();
  musicStop();
  syncDeck();
  state.arena=document.querySelector('input[name="arena"]:checked').value;
  state.perk=null; state.reserve=false; state.streak=0; state.clean=true; state.split=0;
  document.getElementById('perks').classList.remove('show');
  hideCue();
  document.getElementById('menu').classList.remove('show');
  document.getElementById('over').classList.remove('show');
  document.body.classList.add('playing');
  clearInput();
  el.cross.style.display='block';
  setAimCursor(innerWidth/2,innerHeight/2);
  el.vig.classList.remove('hurt','low');
  // reset
  clearEnemyModels();
  enemies.length=0;
  clearBullets();
  for(const p of pickups) scene.remove(p.mesh);
  pickups.length=0;
  clearEffects();
  resetWorld();
  if(!player.mesh) spawnPlayer();
  player.mesh.visible=true;
  resetTreads(player.mesh);
  player.mesh.position.set(0,0,0);player.mesh.rotation.y=player.turretMesh.rotation.y=0;
  player.pos.set(0,0,0); player.vel.set(0,0,0);
  camTarget.copy(player.pos);
  camera.position.copy(CAM_OFF);
  camera.lookAt(camTarget);
  camera.updateMatrixWorld();
  player.h=0; player.aimH=0; player.hp=player.maxHp;
  player.alive=true; player.cd=0; player.dustT=0; player.graceT=1;
  // reset armory: back to the stock main gun
  state.loadout.length=0; state.apTier=0;
  player.dmgMul=1; player.cdMul=1; player.mgT=0; player.mortarT=0;
  clearExtras();
  player.mesh.children.forEach(m=>{if(m.userData.isMarker)m.visible=true;});
  state.mode='play'; state.paused=false;
  syncTouchControls();
  document.body.classList.remove('paused');
  el.paused.classList.remove('show');
  state.lastHit=null;
  state.rewardUntil=0;
  state.score=0; state.kills=0;
  state.wave=1; state.shake=0; state.time=0;
  weatherClock.value=0;
  updateWeather(0);
  state.waveClearTimer=0;
  state.spawnQueue=0; state.spawnTimer=0;
  restoreResolution();
  frameStats.textContent='';
  wakeGame();
  state.dying=0;
}
function startGame(){
  resetRun();
  writeSave('map',{arena:state.arena,seed:state.seed});
  updateHUD();
  announce('DEPLOYING','wave 1 incoming');
  musicStart();
  startWaveAfterDelay();
}
const mapSeed=document.getElementById('mapSeed');
const bestMap=document.getElementById('bestMap');
function arenaName(){
  return arenaNames[state.arena];
}
function showRecords(){
  const best=bests[state.arena];
  document.getElementById('bestHeading').textContent=arenaName()+' · Personal bests';
  document.getElementById('bestScore').textContent=best?.score.toLocaleString('en-US') ?? '—';
  document.getElementById('bestWave').textContent=best?.wave ?? '—';
  document.getElementById('bestKills').textContent=best?.kills ?? '—';
  document.getElementById('firstRun').hidden=!!best;
  bestMap.hidden=!best;
  if(best){
    bestMap.disabled=state.seed===best.seed && mapSeed.validity.valid;
    bestMap.textContent=(bestMap.disabled?'Best score map selected':'Load best score map')+' · '+seedCode(best.seed);
  }
}
function previewMap(seed){
  state.seed=seed;
  mapSeed.value=seedCode(seed);
  showRecords();
  resetWorld();
  drawMenu();
}
mapSeed.value=seedCode(state.seed);
mapSeed.addEventListener('input',()=>{
  if(mapSeed.validity.valid) previewMap(parseInt(mapSeed.value,16));
  else showRecords();
});
bestMap.addEventListener('click',()=>previewMap(bests[state.arena].seed));
document.getElementById('shuffle').addEventListener('click',()=>{
  previewMap(crypto.getRandomValues(new Uint32Array(1))[0]);
});
showRecords();
for(const option of document.querySelectorAll('input[name="arena"]')){
  option.checked=option.value===state.arena;
  option.addEventListener('change',()=>{
    if(state.mode!=='menu' || !option.checked) return;
    state.arena=option.value;
    previewMap(state.seed);
  });
}
let waveDelayT=0;
function startWaveAfterDelay(){ waveDelayT=1.6; }

function beginDeath(){
  musicStop();
  silenceSoundscape();
  const improved=saveResult();
  const best=bests[state.arena];
  document.getElementById('recordResult').textContent=(improved?'New high score!':'Personal bests')+
    ' · '+best.score.toLocaleString('en-US')+' pts · Wave '+best.wave+' · '+best.kills+' kills';
  document.getElementById('mapResult').textContent=arenaName()+' · Seed '+seedCode(state.seed);
  hideCue();
  state.mode='dying';
  syncTouchControls();
  state.dying=1.2;
  clearInput();
  el.cross.style.display='none';
  el.ann.classList.remove('show');
  updateHUD();
}

function gameOver(){
  state.mode='over';
  syncTouchControls();
  state.dying=0;
  document.body.classList.remove('playing');
  el.cross.style.display='none';
  document.getElementById('finalScore').textContent=state.score;
  document.getElementById('finalWave').textContent=state.wave;
  document.getElementById('finalKills').textContent=state.kills;
  document.getElementById('lossCause').textContent=hitSummary();
  document.getElementById('lastSplit').textContent=state.split?'Last five-wave checkpoint · '+state.split+' pts':'';
  document.getElementById('over').classList.add('show');
  document.getElementById('btnRestart').focus();
  musicDefeat();
}

function deploy(){
  unlockAudio();
  startGame();
}
document.getElementById('deployment').addEventListener('submit',event=>{
  event.preventDefault();
  state.seed=parseInt(mapSeed.value,16);
  deploy();
});
document.getElementById('btnRestart').addEventListener('click',deploy);
document.getElementById('resume').addEventListener('click',togglePause);
document.getElementById('quietMode').addEventListener('change',toggleMute);
document.getElementById('lessShake').addEventListener('change',e=>{
  settings.reducedShake=e.target.checked;
  saveSettings();
});
function syncMixLevel(name){
  document.getElementById(name+'Level').value=settings[name];
  document.getElementById(name+'Value').value=settings[name]+'%';
  if(name==='music')syncDeck();
}
function setMixLevel(name,value){
  settings[name]=value;
  syncMixLevel(name);
  applyLevels();
  saveSettings();
}
for(const name of mixChannels){
  syncMixLevel(name);
  const slider=document.getElementById(name+'Level');
  slider.addEventListener('input',()=>setMixLevel(name,slider.valueAsNumber));
}
document.getElementById('backMenu').addEventListener('click',()=>{
  resetRun();
  el.ann.classList.remove('show');
  document.body.classList.remove('playing');
  el.cross.style.display='none';
  state.mode='menu';
  updateWeather(0);
  syncTouchControls();
  showRecords();
  document.getElementById('over').classList.remove('show');
  document.getElementById('menu').classList.add('show');
  document.getElementById('btnStart').focus();
});

const perkPanel=document.getElementById('perks');
const perkButtons=Array.from(perkPanel.querySelectorAll('button'));
function offerPerk(){
  state.mode='perk';
  syncTouchControls();
  clearInput();
  clearBullets();
  clearSounds();
  musicPause(true);
  el.cross.style.display='none';
  el.ann.classList.remove('show');
  document.getElementById('perkResult').textContent='Wave 3 cleared · '+state.score+' pts';
  perkPanel.classList.add('show');
  perkButtons[0].focus();
}
function choosePerk(id){
  if(state.mode!=='perk') return;
  state.perk=id==='skip'?null:id;
  perkPanel.classList.remove('show');
  clearInput();
  setAimCursor(innerWidth/2,innerHeight/2);
  el.cross.style.display='block';
  state.mode='play';
  syncTouchControls();
  unlockAudio();
  musicPause(false);
  startWave(4);
  wakeGame();
  updateHUD();
}
for(const button of perkButtons){
  button.addEventListener('click',()=>choosePerk(button.dataset.perk));
}

