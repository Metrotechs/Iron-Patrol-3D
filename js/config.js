'use strict';
/* IRON PATROL — config.js */
// ---------------- world constants ----------------
// A coarse primary pointer identifies phones and tablets without affecting
// a desktop window resized to phone dimensions.
const touchMode=matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints>0 && !matchMedia('(pointer: fine)').matches);
document.body.classList.toggle('touch',touchMode);
const CLASSIC_RADIUS=55, COMMANDER_RADIUS=82, FRONTLINE_RADIUS=112;
const STANDARD_LIMIT=6, FRONTLINE_LIMIT=24;
let SQUAD_LIMIT=STANDARD_LIMIT;
let ARENA=CLASSIC_RADIUS; // world half-size, chosen before building each map
const TANK_R = 1.35;           // collision radius
const mixChannels=['music','effects','engine','ambience'];
const settings={music:75,effects:100,engine:70,ambience:60,reducedShake:false,bossShots:true,openings:true};
const arenaNames={depot:'Depot 07',yard:'Switchyard 12',random:'Random field',
  port:'Blackwater Port',ashfall:'Ashfall City',arctic:'Arctic Command',canyon:'Red Canyon',foundry:'Neon Foundry'};

// ---------------- game state ----------------
const state = {
  mode: 'menu',                // menu | opening | film | play | perk | dying | over
  duel:false,
  large:false,
  arena: 'depot',
  perk: null,
  reserve: false,
  clean: true,
  streak: 0,
  split: 0,
  lastHit:null,
  rewardUntil:0,
  paused: false,
  wave: 0,
  score: 0,
  kills: 0,
  spawnQueue: 0,
  spawnTimer: 0,
  waveClearTimer: 0,
  shake: 0,
  time: 0,
  loadout: [],                 // weapon systems unlocked (level-up firepower)
  apTier: 0,
  seed: crypto.getRandomValues(new Uint32Array(1))[0],
  dying: 0                     // countdown once the tank is destroyed -> game over
};

const obstacles = [];   // { kind, x, z, hw, hd, h, mesh, block, barrel, alive }
const enemies = [];
const bullets = [];
const pickups = [];
const particles = [];

// Preferences, last solo map, personal bests and campaign progress stay in this browser.
const saveKey='iron-patrol.v1.';
function readSave(key){
  try{
    return JSON.parse(localStorage.getItem(saveKey+key)) || {};
  }catch{
    return {};
  }
}
function writeSave(key,value){
  try{
    localStorage.setItem(saveKey+key,JSON.stringify(value));
    return true;
  }catch{
    for(const note of document.querySelectorAll('.storageWarning')) note.hidden=false;
  }
}
function seedCode(value){
  return value.toString(16).toUpperCase().padStart(8,'0');
}
function validSeed(value){
  return Number.isInteger(value) && value>=0 && value<=0xffffffff;
}
function restorePreferences(){
  const saved=readSave('settings');
  // Older profiles used one effects fader for all non-musical sound.
  for(const name of mixChannels){
    if((name==='engine'||name==='ambience') && saved[name]===undefined && saved.effects===0){
      settings[name]=0;
    }
    const v=saved[name];
    if(Number.isInteger(v) && v>=0 && v<=100 && v%5===0) settings[name]=v;
  }
  settings.reducedShake=saved.reducedShake===true;
  settings.bossShots=saved.bossShots!==false;
  settings.openings=saved.openings!==false;
  AU.muted=saved.muted===true;
  const map=readSave('map');
  if(validSeed(map.seed) && typeof map.arena==='string' && Object.hasOwn(arenaNames,map.arena)){
    state.seed=map.seed;
    state.arena=map.arena;
  }
}
function saveSettings(){
  writeSave('settings',{...settings,muted:AU.muted});
}
function resultKey(arena,command,large=false){
  return (large?'frontline.':'')+(command==='skirmish'?'skirmish.best.':command==='strategy'?'strategy.best.':command?'command.best.':'best.')+arena;
}
function readBest(arena,command=false,large=false){
  const record=readSave(resultKey(arena,command,large));
  if(!validSeed(record.seed) || !['score','wave','kills'].every(k=>
    Number.isSafeInteger(record[k]) && record[k]>=0) || record.wave<1) return null;
  if(command==='skirmish' && (!Number.isSafeInteger(record.fastest) || record.fastest<1))delete record.fastest;
  return record;
}
const bests=Object.fromEntries(Object.keys(arenaNames).map(id=>[id,readBest(id)]));
const commandBests=Object.fromEntries(Object.keys(arenaNames).map(id=>[id,readBest(id,true)]));
const strategyBests=Object.fromEntries(Object.keys(arenaNames).map(id=>[id,readBest(id,'strategy')]));
const skirmishBests=Object.fromEntries(Object.keys(arenaNames).map(id=>[id,readBest(id,'skirmish')]));
const frontlineBests=Object.fromEntries(['strategy','skirmish'].map(mode=>[mode,
  Object.fromEntries(Object.keys(arenaNames).map(id=>[id,readBest(id,mode,true)]))]));
function runBests(){
  if(state.large)return frontlineBests[rival.active?'skirmish':'strategy'];
  return rival.active?skirmishBests:strategy.active?strategyBests:squad.active?commandBests:bests;
}
function saveResult(){
  const mode=rival.active?'skirmish':strategy.active?'strategy':squad.active;
  const records=runBests();
  const {arena,seed,score,wave,kills}=state;
  const previous=records[arena];
  // Another tab may have finished a run since this one started.
  const stored=readBest(arena,mode,state.large);
  const oldScore=Math.max(previous?.score || 0,stored?.score || 0);
  const oldSeed=stored?.score===oldScore?stored.seed:previous?.seed;
  const best=records[arena]={
    score:Math.max(score,oldScore),
    wave:Math.max(wave,previous?.wave || 0,stored?.wave || 0),
    kills:Math.max(kills,previous?.kills || 0,stored?.kills || 0),
    seed:score>oldScore?seed:oldSeed ?? seed
  };
  if(rival.active){
    const fastest=Math.min(previous?.fastest ?? Infinity,stored?.fastest ?? Infinity,
      state.victory?Math.max(1,Math.ceil(state.time)):Infinity);
    if(Number.isFinite(fastest))best.fastest=fastest;
  }
  writeSave(resultKey(arena,mode,state.large),best);
  return score>oldScore;
}
