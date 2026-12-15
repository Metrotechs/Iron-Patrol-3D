'use strict';
// A run opens with a specialty. Every subsequent three-wave interval offers
// a choice from each branch. A capped branch offers a temporary boost instead.
const specialties=[
  {id:'recovery',name:'Recovery',detail:'Bank a kit above 70 armor. '+(touchMode?'Tap Repair':'Press R')+' to restore up to 30 armor.'},
  {id:'handling',name:'Handling',detail:'Turn up to 40% faster at low speed. Full-speed steering stays the same.'},
  {id:'salvage',name:'Salvage',detail:'Earn 150 extra points for a clean wave. Each consecutive clean wave adds 150 more.'}
];
const branches=[
  [
    {id:'plating',name:'Plating',detail:'Gain 15 armor now and raise your maximum by 15.'},
    {id:'guard',name:'Guard',detail:'Stay protected for 0.2 seconds longer after each hit.'},
    {id:'patch',name:'Pit crew',detail:'Restore 12 armor at the start of each of the next 3 waves.'}
  ],
  [
    {id:'turbo',name:'Turbo',detail:'Accelerate and drive 10% faster in both directions.'},
    {id:'magnet',name:'Magnet',detail:'Collect repair kits from 2 meters farther away through open ground.'},
    {id:'sprint',name:'Sprint',detail:'Drive 15% faster for the next 3 waves.'}
  ],
  [
    {id:'bounty',name:'Bounty',detail:'Earn 25 more points for every enemy defeated.'},
    {id:'momentum',name:'Momentum',detail:'Deal 12% more direct damage while traveling at 4 m/s or faster.'},
    {id:'bonus',name:'Jackpot',detail:'Earn 50 extra points per enemy for the next 3 waves.'}
  ]
];
const perkPanel=document.getElementById('perks');
const perkButtons=Array.from(perkPanel.querySelectorAll('button'));
const perkLevels={};
let activeBoost=null,choices=[];
function resetUpgrades(){
  for(const [first,second] of branches)perkLevels[first.id]=perkLevels[second.id]=0;
  activeBoost=null;
  player.maxHp=100;
}
function upgradeSummary(){
  const names=[];
  for(const [a,b] of branches)for(const item of [a,b]){
    const level=perkLevels[item.id];
    if(level)names.push(item.name+(level>1?' II':''));
  }
  if(activeBoost)names.push(activeBoost.name);
  return names.join(' · ');
}
function upgradeChoices(wave){
  if(wave<=3)return specialties;
  const next=(wave/3)%2;
  return branches.map(branch=>{
    for(const i of [next,1-next]){
      if(perkLevels[branch[i].id]<2)return branch[i];
    }
    return branch[2];
  });
}
function offerPerk(){
  if(state.mode!=='play' || !player.alive)return;
  state.mode='perk';
  activeBoost=null;
  choices=upgradeChoices(state.wave);
  const initial=choices===specialties;
  syncTouchControls();
  clearInput();
  clearBullets();
  clearSounds();
  musicPause(true);
  el.cross.style.display='none';
  el.ann.classList.remove('show');
  cameraToast.hidden=true;
  document.getElementById('perkResult').textContent='Wave '+state.wave+' cleared · '+state.score.toLocaleString('en-US')+' pts';
  document.getElementById('perkTitle').textContent=initial?'Choose a perk':'Choose an upgrade';
  document.getElementById('perkNote').textContent=initial?'Keep your perk all run. Choose an upgrade every three waves.':
    'Next up · Wave '+(state.wave+1)+' · '+Math.ceil(player.hp)+' / '+player.maxHp+' armor';
  if(squad.active)document.getElementById('perkNote').textContent=
    'Applies to all surviving tanks · '+squad.units.filter(unit=>unit.alive).length+' in squad';
  choices.forEach((item,i)=>{
    const button=perkButtons[i],level=perkLevels[item.id];
    button.dataset.perk=item.id;
    button.querySelector('strong').textContent=item.name;
    button.querySelector('.detail').textContent=item.detail;
    button.querySelector('small').textContent=initial?'Run perk':level===undefined?'3 waves':level?'Rank II / II':'Rank I / II';
  });
  perkPanel.classList.add('show');
  perkButtons[0].focus({preventScroll:true});
}
function choosePerk(id){
  if(state.mode!=='perk')return;
  const item=choices.find(c=>c.id===id);
  if(!item && id!=='skip')return;
  if(choices===specialties)state.perk=item?.id || null;
  else if(item){
    if(Object.hasOwn(perkLevels,id))perkLevels[id]++;
    else activeBoost=item;
    if(id==='plating'){
      for(const unit of squad.units)if(unit.alive){
        unit.maxHp+=15;
        unit.hp+=15;
      }
    }
  }
  choices=[];
  perkPanel.classList.remove('show');
  clearInput();
  setAimCursor(innerWidth/2,innerHeight/2);
  el.cross.style.display=squad.command?'none':'block';
  state.mode='play';
  syncTouchControls();
  unlockAudio();
  musicPause(false);
  startWave(Math.max(3,state.wave)+1);
  wakeGame();
  updateHUD();
}
for(const button of perkButtons){
  button.addEventListener('click',()=>choosePerk(button.dataset.perk));
}
resetUpgrades();
