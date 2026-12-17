'use strict';
// Each roster describes the opening of a wave. The queue fills remaining slots.
const openings=[
  {roles:['standard'], cue:'CONTACT', hint:touchMode?'Left to drive · right to aim & fire':'Move with WASD · aim with the mouse'},
  {roles:['standard','standard'], cue:'CHAIN REACTION', hint:'Red barrels chain together'},
  {roles:['heavy'], cue:'HEAVY', hint:'Heavy incoming'},
  {roles:['rival'], cue:'RIVAL', hint:'Watch the fast rival'}
];
function openingFor(n){
  if(n%5!==0)return openings[n-1];
  const boss=bossFor(n);
  return {roles:['elite'],cue:boss.name.toUpperCase(),hint:boss.hint};
}

// After wave five, stagger arrivals in groups of three. Cycle the lead role
// between groups, with a short breather and a cap on simultaneous opponents.
const formations=[
  ['standard','rival','standard'],
  ['heavy','standard','standard'],
  ['rival','standard','rival'],
  ['standard','heavy','rival']
];
function waveSize(n){
  if(campaign.index===1)return campaign.waveSize(n);
  if(state.large)return Math.min(36,8+n*2);
  return Math.min(16,3+n);
}
function formationRole(n,index){
  const group=Math.floor(index/3);
  return formations[(n+group)%formations.length][index%3];
}

function startWave(n){
  state.wave=n;
  if(activeBoost?.id==='patch')for(const unit of squad.units){
    if(unit.alive)unit.hp=Math.min(unit.hp+12,unit.maxHp);
  }
  state.clean=true;
  state.spawnQueue=waveSize(n);
  state.spawnTimer=0.5;
  state.waveClearTimer=0;
  const next=openingFor(n);
  const upgrade=n>1 ? unlockNextWeapon(n) : null;
  state.rewardUntil=upgrade?state.time+3:0;
  let hint=squad.active && n===1?'Your squad defends automatically':next?.hint;
  if(strategy.active && n<=2)hint=n===1?'Defend the HQ':'Watch the perimeter';
  if(campaign.index===1)hint=n===1?'Watch both crossings':n===2?'Reinforce the east crossing':'Last wave · Hold the yard';
  const message=[upgrade?.name,hint].filter(Boolean).join('  ·  ');
  announce('WAVE '+n,message);
  sfxWave(upgrade);
}

// Prefer an open approach within view. Wave two needs a clear strip for
// two opponents and two linked barrels, even if the player has moved.
function findEntry(pair){
  const p=player.pos;
  let best=null, bestScore=-Infinity;
  for(const distance of [11.5,14,17,20,24,28]){
    for(let i=0;i<24;i++){
      const offset=pair?0:(state.wave%2?1:-1);
      const a=(i+offset)*Math.PI/12, dx=Math.sin(a), dz=Math.cos(a);
      const x=p.x+distance*dx, z=p.z+distance*dz;
      const slot=(forward,side)=>({x:x+dx*forward+dz*side,z:z+dz*forward-dx*side});
      const spots=pair?[slot(1,-3.4),slot(1,3.4)]:[slot(0,0)];
      const drums=pair?[slot(-2,-2.1),slot(-2,2.1)]:[];
      if(!spots.every(q=>openPoint(q.x,q.z,2.4)) || !drums.every(q=>openPoint(q.x,q.z,1))) continue;
      const visible=projectContact(x,1,z)>0 &&
        Math.abs(screenPos.x)<.78 && screenPos.y>-.65 && screenPos.y<.68;
      if(squad.active && [...spots,...drums].some(a=>squad.units.some(unit=>
        unit.alive && Math.hypot(unit.pos.x-a.x,unit.pos.z-a.z)<5)))continue;
      const clear=!losBlocked(x,z,p.x,p.z);
      const score=(visible?10:0)+(clear?6:0)-Math.abs(distance-11.5)*.1;
      if(score>bestScore){ bestScore=score;best={spots,drums}; }
      if(score===16) return best;
    }
  }
  return best;
}
function deployOpening(next){
  const entry=findEntry(state.wave===2);
  if(!entry) return false;
  const drums=entry.drums.map(q=>addBarrel(q.x,q.z));
  const group=next.roles.map((role,i)=>spawnEnemy(state.wave,role,entry.spots[i]));
  for(const e of group) if(e.role!=='elite') e.cd=Math.max(e.cd,1.75);
  if(drums.length){
    for(const e of group) e.wait=1.7;
    showCue(next.cue,drums[0],3.5);
  }else showCue(next.cue,group[0],2);
  if(group[0].role==='elite'){eliteAccent();showdown.arrive(group[0]);}
  state.spawnQueue-=group.length;
  return true;
}

// Bridge the gap between the opening encounter and arrivals from the boundary.
function nextArrival(){
  // Give the tail of a late wave a clear approach instead of a long trip
  // around the warehouses after the rest of its group is gone.
  const tail=state.wave>5 && state.spawnQueue<=2;
  if(!tail && (state.wave>4 || waveSize(state.wave)-state.spawnQueue!==openingFor(state.wave).roles.length)) return;
  const distance=tail?24:31;
  for(let i=0;i<16;i++){
    const angle=((tail?state.wave+state.spawnQueue*5:8)+i)*Math.PI/8;
    const x=player.pos.x+distance*Math.sin(angle), z=player.pos.z+distance*Math.cos(angle);
    if(!openPoint(x,z,2) || losBlocked(x,z,player.pos.x,player.pos.z)) continue;
    if(enemies.some(e=>Math.hypot(e.x-x,e.z-z)<4) || squad.units.some(unit=>
      unit.alive && Math.hypot(unit.pos.x-x,unit.pos.z-z)<6))continue;
    return {x,z};
  }
}

function clearWave(){
  const wave=state.wave;
  let bonus=150+wave*50;
  if(state.perk==='salvage'){
    state.streak=state.clean?state.streak+1:0;
    bonus+=150*state.streak;
  }
  state.score+=bonus;
  let detail='+'+bonus+' pts';
  if(wave%5===0){
    const earned=state.score-state.split;
    state.split=state.score;
    detail='Waves '+(wave-4)+'–'+wave+'  +'+earned+'  ·  Total '+state.score;
  }else if(state.streak) detail+='  ·  Clean streak ×'+state.streak;
  state.waveClearTimer=strategy.active?(wave%5===0?10:7):(wave%5===0?4:3.2);
  announce('WAVE '+wave+' CLEARED',detail);
  hideCue();
  clearAccent();
}

function updateWaves(dt){
  if(!player.alive || waveDelayT>0 || state.mode!=='play') return;
  if(state.spawnQueue>0){
    state.spawnTimer-=dt;
    if(state.spawnTimer>0) return;
    const late=state.wave>5;
    if(late && enemies.length>=(state.large?24:8)) return;
    const index=waveSize(state.wave)-state.spawnQueue;
    const first=index===0;
    const next=first && openingFor(state.wave);
    // Strategy waves approach from the boundary. The close-range tutorial
    // encounters would otherwise appear inside a protected base.
    if(next && !strategy.active && deployOpening(next)){
      state.spawnTimer=state.wave===1?1.9:1.5;
    }else{
      const role=next?next.roles[0]:late?formationRole(state.wave,index):
        state.wave<=4?'standard':(Math.random()<.18?'rival':undefined);
      const entry=campaign.index===1?campaign.entry(state.wave,index):strategy.active?undefined:nextArrival();
      const arrival=spawnEnemy(state.wave,role,entry);
      if(arrival){
        state.spawnQueue--;
        if(arrival.boss){showCue(next.cue,arrival,2);eliteAccent();showdown.arrive(arrival);}
      }
      state.spawnTimer=state.large?(index%4===3?1.7:.3):late?(index%3===2?2.1:.48):state.wave===1?1.05:rnd(.55,1);
    }
  }else if(!enemies.length){
    if(state.waveClearTimer<=0) clearWave();
    else {
      state.waveClearTimer-=dt;
      if(state.waveClearTimer<=0){
        if(state.wave%3===0) offerPerk();
        else startWave(state.wave+1);
      }
    }
  }
}

