'use strict';
/* IRON PATROL — flow.js */
// ================================================================
// GAME FLOW
// ================================================================
function togglePause(){
  if(battlefieldOpening.active)battlefieldOpening.skip();
  if(state.duel)return online.togglePause();
  setPause();
}
function setPause(){
  if(state.mode!=='play' || (state.paused && !rotatePrompt.hidden)) return;
  showdown.skip();
  clearInput();
  state.paused=!state.paused;
  el.paused.classList.toggle('show',state.paused);
  el.cross.style.display=state.paused || squad.command?'none':'block';
  document.body.classList.toggle('paused',state.paused);
  syncTouchControls();
  if(state.paused){ cameraToast.hidden=true;showPauseDetails(); }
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
document.getElementById('bossShots').checked=settings.bossShots;
document.getElementById('openingShots').checked=settings.openings;
function resetRun(commander=false,base=false,arena=null){
  battlefieldOpening.stop();
  airWing.reset();
  tactics.reset();
  fieldLighting.reset();
  rival.reset();
  fleet.reset();
  resetGroups();
  designer.reset();
  state.large=base && (state.duel?online.room?.large===true:
    campaign.active?campaign.dawn && campaign.index===2:frontlineChosen());
  SQUAD_LIMIT=state.large?FRONTLINE_LIMIT:STANDARD_LIMIT;
  document.body.classList.toggle('frontline',state.large);
  state.victory=false;
  document.body.classList.remove('skirmish');
  document.getElementById('waveTitle').textContent='WAVE';
  strategy.reset(base);
  resetSquad();
  ARENA=state.large?FRONTLINE_RADIUS:commander?COMMANDER_RADIUS:CLASSIC_RADIUS;
  clearSounds();
  musicStop();
  syncDeck();
  const previousField=state.arena;
  state.arena=arena ?? (state.duel?online.room.arena:document.querySelector('input[name="arena"]:checked').value);
  if(!campaign.active && previousField!==state.arena && (battlefields.active() || battlefields.maps[previousField])){
    const sky=preferredSky();
    if(graphics.weather!==sky || previousField==='arctic' || state.arena==='arctic')applyGraphics(graphics.quality,sky);
  }else if(campaign.active && previousField==='arctic')setAtmosphere();
  resetUpgrades();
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
  patrolRoutes.version();
  recon.reset(commander);
  if(!player.mesh) spawnPlayer();
  applyPatrolLivery(player.mesh);
  player.mesh.visible=true;
  resetTreads(player.mesh);
  player.mesh.position.set(0,0,0);player.mesh.rotation.y=player.turretMesh.rotation.y=0;
  player.pos.set(0,0,0); player.vel.set(0,0,0); player.groundSpeed=0;
  player.h=0; player.aimH=0; player.hp=player.maxHp;
  player.alive=true; player.cd=0; player.dustT=0; player.graceT=1;
  // reset armory: back to the stock main gun
  state.loadout.length=0; state.apTier=0;
  player.dmgMul=1; player.cdMul=1; player.mgT=0; player.mortarT=0;
  clearExtras();
  resetCamera();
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
function startGame(withOpening=false){
  const commander=commanderChosen();
  if(state.duel || online.pending || campaign.active || missionBoard.visible)return;
  resetRun(commander,strategyChosen());
  if(commander)deploySquad();
  if(strategy.active)strategy.deploy();
  if(skirmishChosen()){
    waveDelayT=0;
    rival.deploy();
    document.body.classList.add('skirmish');
    document.getElementById('waveTitle').textContent='RAIDS';
  }else startWaveAfterDelay();
  writeSave('map',{arena:state.arena,seed:state.seed});
  updateHUD();
  musicStart();
  if(withOpening && battlefieldOpening.start())return;
  announceDeployment();
}
function announceDeployment(){
  if(rival.active)announce('DESTROY REDWING HQ',touchMode?'Tap Redwing to find the base':'Press End to find the base');
  else if(strategy.active)announce('DEFEND HQ','Build an extractor on cyan ore');
  else if(squad.command)announce('SQUAD READY',touchMode?'Tap ground to move · Double tap a tank to drive':'Click ground to move · Q to drive');
  else announce('DEPLOYING','wave 1 incoming');
}
const mapSeed=document.getElementById('mapSeed');
const bestMap=document.getElementById('bestMap');
function arenaName(){
  return arenaNames[state.arena];
}
function skirmishChosen(){
  return document.querySelector('input[value=skirmish]').checked;
}
function strategyChosen(){
  return skirmishChosen() || document.querySelector('input[value=strategy]').checked;
}
function commanderChosen(){
  return strategyChosen() || document.querySelector('input[value=commander]').checked;
}
const frontlineToggle=document.getElementById('frontline');
function frontlineChosen(){
  return strategyChosen() && frontlineToggle.checked;
}
frontlineToggle.addEventListener('change',showRecords);
function menuRecord(){
  if(frontlineChosen())return frontlineBests[skirmishChosen()?'skirmish':'strategy'][state.arena];
  return (skirmishChosen()?skirmishBests:strategyChosen()?strategyBests:commanderChosen()?commandBests:bests)[state.arena];
}
for(const radio of document.querySelectorAll('input[name=patrolMode]'))radio.addEventListener('change',showRecords);
function matchTime(seconds){
  const t=Math.ceil(seconds);
  return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}
function showRecords(){
  const best=menuRecord();
  document.getElementById('patrolHeading').textContent=frontlineChosen()?'Frontline · 24 tanks':skirmishChosen()?'You vs Redwing':'Endless survival';
  document.getElementById('bestHeading').textContent=arenaName()+(frontlineChosen()?' · Frontline':skirmishChosen()?' · Skirmish bests':strategyChosen()?' · Base bests':commanderChosen()?' · Squad bests':' · Personal bests');
  document.getElementById('bestScore').textContent=best?.score.toLocaleString('en-US') ?? '—';
  document.getElementById('bestWaveTitle').textContent=skirmishChosen()?'Fastest win':'Wave';
  document.getElementById('bestWave').textContent=skirmishChosen()?
    best?.fastest?matchTime(best.fastest):'—':best?.wave ?? '—';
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
bestMap.addEventListener('click',()=>previewMap(menuRecord().seed));
document.getElementById('shuffle').addEventListener('click',()=>{
  previewMap(crypto.getRandomValues(new Uint32Array(1))[0]);
});
showRecords();
for(const option of document.querySelectorAll('input[name="arena"]')){
  option.checked=option.value===state.arena;
  option.addEventListener('change',()=>{
    if(state.mode!=='menu' || !option.checked) return;
    const previous=state.arena;
    state.arena=option.value;
    if(battlefields.active() || battlefields.maps[previous])applyGraphics(graphics.quality,preferredSky());
    fieldPicker.sync();
    previewMap(state.seed);
    wakeGame();
  });
}
let waveDelayT=0;
function startWaveAfterDelay(){ waveDelayT=strategy.active?40:1.6; }

function skirmishWin(){
  if(!rival.active || state.mode!=='play' || !strategy.hq?.alive || rival.hq?.alive)return;
  state.victory=true;
  finishRun();
  if(campaign.active){
    // Progress is saved before playback, even if the player closes the tab.
    state.mode='film';
    syncTouchControls();
    missionFilm.ending(gameOver);
    wakeGame();
  }else gameOver();
}
function beginDeath(){
  if(state.mode!=='play')return;
  state.mode='dying';
  state.dying=1.2;
  syncTouchControls();
  finishRun();
}
function finishRun(){
  showdown.reset();
  musicStop();
  silenceSoundscape();
  hideCue();
  clearInput();
  el.cross.style.display='none';
  el.ann.classList.remove('show');
  updateHUD();
  if(campaign.active)return campaign.finish();
  const improved=saveResult();
  const best=runBests()[state.arena];
  const title=improved?'New high score!':rival.active?'Skirmish bests':strategy.active?'Base bests':squad.active?'Squad bests':'Personal bests';
  const milestone=rival.active?(best.fastest?'Fastest win '+matchTime(best.fastest):'No wins yet'):'Wave '+best.wave;
  document.getElementById('recordResult').textContent=title+' · '+best.score.toLocaleString('en-US')+' pts · '+milestone+' · '+best.kills+' kills';
  document.getElementById('mapResult').textContent=(state.large?'Frontline · ':'')+(rival.active?'Skirmish · ':strategy.active?'Strategy · ':squad.active?'Commander · ':'')+arenaName()+' · Seed '+seedCode(state.seed);
}

function gameOver(){
  battlefieldOpening.stop();
  showdown.reset();
  state.mode='over';
  syncTouchControls();
  state.dying=0;
  document.body.classList.remove('playing');
  el.cross.style.display='none';
  document.getElementById('finalScore').textContent=state.score;
  const won=state.victory;
  const result=document.getElementById('over');
  result.classList.toggle('victory',won);
  result.querySelector('.sub').textContent=rival.active?'Skirmish · Redwing':'Run complete';
  result.querySelector('h2').textContent=won?'Victory':rival.active?'Defeat':'Tank destroyed';
  document.getElementById('finalWaveTitle').textContent=rival.active?'match time':'wave reached';
  document.getElementById('finalWave').textContent=rival.active?matchTime(state.time):state.wave;
  document.getElementById('finalKills').textContent=state.kills;
  document.getElementById('lossCause').textContent=won?'Redwing headquarters destroyed':strategy.active && !strategy.hq.alive?'Headquarters destroyed':rival.active?'Your squad was lost':hitSummary();
  document.getElementById('lastSplit').textContent=rival.active?'Redwing raids · '+rival.raids:state.split?'Last five-wave checkpoint · '+state.split+' pts':'';
  if(campaign.active)campaign.debrief();
  document.getElementById('over').classList.add('show');
  document.getElementById('btnRestart').focus();
  if(won)musicVictory();
  else musicDefeat();
}

function deploy(){
  unlockAudio();
  startGame(true);
}
document.getElementById('deployment').addEventListener('submit',event=>{
  event.preventDefault();
  state.seed=parseInt(mapSeed.value,16);
  deploy();
});
document.getElementById('btnRestart').addEventListener('click',()=>{
  if(state.duel)online.ready();
  else if(campaign.active)campaign.advance();
  else deploy();
});
document.getElementById('resume').addEventListener('click',togglePause);
document.getElementById('quietMode').addEventListener('change',toggleMute);
document.getElementById('lessShake').addEventListener('change',e=>{
  settings.reducedShake=e.target.checked;
  saveSettings();
});
document.getElementById('openingShots').addEventListener('change',e=>{
  settings.openings=e.target.checked;
  saveSettings();
});
document.getElementById('bossShots').addEventListener('change',e=>{
  settings.bossShots=e.target.checked;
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
  const index=campaign.index;
  const next=index===2 && !campaign.operation && state.victory;
  returnToMenu();
  if(next && campaign.selectOperation(1))missionBoard.show();
  else if(index>=0)missionBoard.show(index);
});
function returnToMenu(){
  if(state.duel)online.cancel();
  if(campaign.active)campaign.leave();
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
}
