'use strict';
// Both operations use the solo simulation with fixed maps, objectives and
// records. Only completed missions unlock the next chapter.
const campaign=(()=>{
  const nightRelay=[
    {index:0,title:'Dead Air',arena:'depot',seed:0xA7160001,mode:'Commander',
      brief:'Dispatch has lost contact with the night train. Lead three tanks across the depot to restore the radio link.',
      objective:'Hold relay A, then B, with a tank for 3 seconds each.',
      lines:['Depot 07 went silent at dusk.','Two relays still have backup power.',
        'Get a tank inside each ring. Bring us back online.'],
      result:'Both relays are live. The night train is calling from Switchyard 12.'},
    {index:1,title:'Hold the Line',arena:'yard',seed:0xA7160002,mode:'Strategy',
      brief:'Power the stranded train with an extractor on cyan ore. Cover the east and west crossings with sentries.',
      objective:'Clear three waves with your HQ and a powered extractor.',
      lines:['The signal made it to Switchyard 12.','The last train needs power to leave.',
        'Run an extractor. Keep the yard standing.'],
      result:'The train is through. Its cargo will reach your next base in 30 seconds.'},
    {index:2,title:'Last Broadcast',arena:'random',seed:42,mode:'Skirmish',
      brief:'Redwing is jamming the line from the north. The night train brings 180 ore after 30 seconds. Put it to work.',
      objective:'Destroy Redwing HQ. Keep your HQ and one tank alive.',
      lines:['The train is clear. We traced the interference.','Redwing is broadcasting from the northern base.',
        'Bring down their HQ and clear the air.'],
      result:'The interference fades. For the first time in weeks, every station answers.'}
  ];
  const get=id=>document.getElementById(id);
  const goal=get('missionTarget'),meter=get('missionMeter'),label=get('targetName'),hint=get('targetHint');
  // Keep the original three-slot save intact. The second operation has
  // independent bests and optional medals, including on slower replays.
  const pages=[nightRelay,ironDawn.missions],logs=pages.map(list=>list.map(()=>null));
  const relays=[],neutral={hp:0,speed:1,sight:0,ore:0,power:0};
  let operation=0,missions=pages[0],records=logs[0],loadout=neutral;
  let index=-1,previousSeed,previousWeather,restored=0,cleared=false,delivered=false;
  let faction='ironclad',earned=0;
  const validFaction=id=>ironDawn.factions.some(f=>f.id===id);
  const dawnUnlocked=()=>logs[0].every(Boolean);
  const medals=()=>logs[1].reduce((total,r)=>total+(r?r.medal?2:1:0),0);
  const ranks=['Cadet','Corporal','Captain','Marshal'];
  const rewards=['2 medals · +80 ore','4 medals · +2 power','6 medals · +10 HP','All perks earned'];
  function merge(op,stored){
    if(!Array.isArray(stored))return;
    for(let i=0;i<pages[op].length;i++){
      const entry=stored[i];
      if(!entry || !Number.isFinite(entry.time) || entry.time<=0 ||
        !Number.isSafeInteger(entry.kills) || entry.kills<0)break;
      const previous=logs[op][i];
      const best=previous && previous.time<=entry.time?previous:{time:entry.time,kills:entry.kills};
      if(op)best.medal=previous?.medal===true || entry.medal===true;
      logs[op][i]=best;
    }
  }
  function readRecords(){
    merge(0,readSave('nightRelay'));
    if(dawnUnlocked())merge(1,readSave('ironDawn'));
  }
  function selectOperation(n){
    if(index>=0 || state.mode!=='menu' || (n!==0 && n!==1) || (n===1 && !dawnUnlocked()))return false;
    operation=n;
    missions=pages[n];
    records=logs[n];
    return true;
  }
  function chooseFaction(id){
    if(!operation || index>=0 || state.mode!=='menu' || !validFaction(id))return false;
    faction=id;
    writeSave('dawnFaction',id);
    return true;
  }
  readRecords();
  const saved=readSave('dawnFaction');
  if(validFaction(saved))faction=saved;
  if(dawnUnlocked() && (logs[1][0] || validFaction(saved)))selectOperation(1);
  function unlocked(){
    const next=records.indexOf(null);
    return next===-1?missions.length-1:next;
  }
  get('campaignPlay').addEventListener('click',()=>{
    if(state.mode!=='menu' || online.pending)return;
    readRecords();
    missionBoard.show(unlocked());
  });

  function launch(i){
    if(!Number.isInteger(i) || i<0 || i>unlocked() || state.duel || online.pending ||
      !(state.mode==='menu' || (index>=0 && state.mode==='over')))return;
    unlockAudio();
    missionBoard.hide();
    if(index<0){
      previousSeed=state.seed;
      previousWeather=battlefields.active()?preferredSky('depot'):graphics.weather;
    }
    resetObjectives();
    index=i;
    earned=0;
    loadout=operation?ironDawn.loadout(faction,medals()):neutral;
    const mission=missions[i];
    document.body.classList.add('campaign');
    state.seed=mission.seed;
    // Use the three story lighting setups unless the player chose a different
    // condition in the menu. Restore their preference on leaving the campaign.
    const sky=previousWeather==='clear'?[operation?'snow':'night','rain','clear'][i]:previousWeather;
    if(sky!==graphics.weather)applyGraphics(graphics.quality,sky);
    resetRun(true,i!==0,mission.arena);
    waveDelayT=!operation && i===1?25:0;
    deploySquad();
    if(operation){
      for(const unit of squad.units){
        unit.hp+=loadout.hp;
        unit.maxHp+=loadout.hp;
      }
      if(i!==0){
        strategy.deploy();
        strategy.credits+=loadout.ore;
      }
      if(i===2){
        rival.deploy();
        document.body.classList.add('skirmish');
      }
      get('waveTitle').textContent=['CREWS','TOWERS','RAIDS'][i];
      ironDawn.deploy(i,relays);
    }else if(i===0){
      get('waveTitle').textContent='RELAY';
      relays.push({x:-20,z:-32,active:true,progress:0},{x:44,z:-48,active:false,progress:0});
      relayArt.create(relays);
      centerCommand(-5,-9,touchMode?48:51);
    }else{
      strategy.deploy();
      if(i===2){
        get('waveTitle').textContent='RAIDS';
        rival.deploy();
        document.body.classList.add('skirmish');
      }
    }
    updateCommandCamera(0,true);
    state.mode='film';
    el.ann.classList.remove('show');
    syncTouchControls();
    missionFilm.start(mission,begin);
    wakeGame();
  }
  function begin(){
    state.mode='play';
    updateCommandCamera(0,true);
    syncTouchControls();
    goal.hidden=false;
    updateHUD();
    musicStart();
    wakeGame();
  }
  function resetObjectives(){
    goal.hidden=true;
    if(relays.length)(operation?dawnArt:relayArt).clear();
    relays.length=restored=0;
    cleared=delivered=false;
  }
  function leave(){
    missionFilm.stop();
    resetObjectives();
    state.seed=previousSeed;
    index=-1;
    loadout=neutral;
    if(graphics.weather!==previousWeather)applyGraphics(graphics.quality,previousWeather);
    document.body.classList.remove('campaign');
    get('btnRestart').textContent='REDEPLOY ▸';
    get('backMenu').textContent='Change arena or map';
    get('scoreRow').hidden=false;
  }
  function win(){
    if(state.mode!=='play' || !player.alive)return;
    state.victory=true;
    finishRun();
    gameOver();
  }
  function advance(){
    if(state.mode!=='over')return;
    if(!state.victory)return launch(index);
    if(index+1<missions.length)return launch(index+1);
    returnToMenu();
    get('campaignPlay').focus();
  }
  function finish(){
    goal.hidden=true;
    if(!state.victory)return;
    readRecords();
    const before=medals(),best=records[index];
    const improved=!best || state.time<best.time;
    const record=improved?{time:Math.max(.001,state.time),kills:state.kills}:best;
    if(operation)record.medal=best?.medal===true || ironDawn.bonus(index);
    records[index]=record;
    earned=medals()-before;
    if(improved || earned)writeSave(operation?'ironDawn':'nightRelay',records);
  }
  function debrief(){
    const m=missions[index],won=state.victory,final=won && index===missions.length-1;
    const panel=get('over');
    panel.querySelector('.sub').textContent='0'+(index+1)+' / '+m.title;
    panel.querySelector('h2').textContent=final?(operation?'Frostline open':'Signal restored'):won?'Mission clear':'Mission failed';
    get('lossCause').textContent=won?m.result:
      strategy.active && !strategy.hq.alive?'Your HQ fell.':'Your squad was lost.';
    get('scoreRow').hidden=true;
    get('finalWaveTitle').textContent='Time';
    get('finalWave').textContent=matchTime(state.time);
    get('lastSplit').textContent='';
    get('recordResult').textContent=won?'Best '+matchTime(records[index].time)+' · '+
      records.filter(Boolean).length+' / 3 complete':m.objective;
    get('mapResult').textContent=final?'Operation Night Relay complete':won?'Next · '+missions[index+1].title:'';
    if(final && !operation)get('mapResult').textContent='Operation Iron Dawn unlocked';
    if(operation && won){
      get('recordResult').textContent='Best '+matchTime(records[index].time)+' · '+medals()+'/6 medals'+(earned?' (+'+earned+')':'');
      get('mapResult').textContent=final?'Operation Iron Dawn complete':'Next · '+missions[index+1].title;
      get('lastSplit').textContent=ironDawn.bonus(index)?'★ '+m.bonus:'Bonus · '+m.bonus;
    }
    get('btnRestart').textContent=final?'Main menu ▸':won?'Next mission ▸':'Retry ▸';
    get('backMenu').textContent=final && !operation?'Open Iron Dawn':'Mission select';
  }

  // Train crossings give the squad a clear approach to each reported group.
  // If a player builds across an entry lane, try other points on that lane
  // first and fall back to a normal perimeter spawn.
  const approaches=[
    [-47,42,48],
    [42,48,-42,-47],
    [48,-42,-47,42,48]
  ];
  function entry(wave,slot){
    const x=approaches[wave-1][slot];
    for(let n=0;n<=24;n+=4){
      const p={x:x+Math.sign(x)*n,z:0};
      const distant=u=>Math.hypot(u.x-p.x,u.z-p.z);
      if(openPoint(p.x,p.z,2.2) && enemies.every(e=>distant(e)>4) &&
        squad.units.every(u=>!u.alive || distant(u.pos)>15))return p;
    }
  }
  function powered(){return strategy.buildings.some(b=>b.type==='extractor' && b.powered);}
  // Trigger each patrol on approach, so there is time to learn the controls
  // at the start and to regroup between the two relay stations.
  function updateRelays(dt){
    const point=relays[restored];
    let range=Infinity;
    for(const u of squad.units)if(u.alive)range=Math.min(range,Math.hypot(u.pos.x-point.x,u.pos.z-point.z));
    if(range<25 && !point.guarded){
      point.guarded=true;
      const guards=restored===0?[[-29,-40],[-14,-45]]:[[34,-52],[48,-58],[54,-45]];
      for(const [x,z] of guards){
        if(openPoint(x,z,2) && !squad.units.some(u=>u.alive && Math.hypot(u.pos.x-x,u.pos.z-z)<6))
          spawnEnemy(1,'standard',{x,z});
      }
    }
    point.progress=range<=6?Math.min(1,point.progress+dt/3):0;
    if(point.progress>=1){
      point.active=false;
      restored++;
      state.wave=Math.min(2,restored+1);
      state.score+=500;
      sfxPickup();
      if(restored<relays.length){
        relays[restored].active=true;
        announce('RELAY A ONLINE','Follow the signal to B');
      }
    }
    relayArt.update(dt);
    if(restored===relays.length)win();
  }
  function update(dt){
    if(index<0 || state.mode!=='play' || state.paused)return;
    if(operation){
      if(ironDawn.update(index,relays,dt))win();
      return;
    }
    if(index===0)return updateRelays(dt);
    if(index===1){
      // Let a player recover from a last-second power loss without a wave
      // four, a perk screen, or a win while the extractor is offline.
      if(!cleared){
        updateWaves(dt);
        cleared=state.wave===3 && state.waveClearTimer>0 && state.spawnQueue===0 && !enemies.length;
        if(cleared && !powered())announce('TRACKS CLEAR','Power an extractor to send the train');
      }
      if(cleared && powered())win();
    }else if(!delivered && state.time>=30){
      delivered=true;
      strategy.credits+=180;
      strategy.notify('Night train · +180 ore');
      sfxPickup();
      announce('FREIGHT ARRIVED','+180 ore');
    }
  }
  function locate(){
    if(index<0 || state.mode!=='play' || state.paused)return;
    if(!squad.command)setControlMode(true);
    if(!squad.selected.size)selectSquad(squad.units);
    baseUI.close();
    if(operation){
      goal.blur();
      return ironDawn.locate(index,relays);
    }
    if(index===0){
      const p=relays[restored];
      if(p)centerCommand(p.x,p.z,42);
    }else if(index===1){
      if(powered()){
        get('findHQ').click();
        goal.blur();
        return;
      }
      const site=strategy.buildings.find(b=>b.type==='extractor');
      if(!site || site.progress===1){
        get('openBuild').click();
      }else centerCommand(site.x,site.z,44);
    }else get('findRival').click();
    goal.blur();
  }
  goal.addEventListener('click',locate);
  function pauseDetails(){
    const m=missions[index];
    if(operation){
      const side=ironDawn.factions.find(f=>f.id===faction);
      get('pauseProgress').textContent='Iron Dawn · 0'+(index+1)+' / 03 · '+matchTime(state.time);
      get('fullGear').textContent=side.name+' · '+ranks[medals()>>1];
      get('recentReward').textContent=m.objective;
      get('pauseHit').textContent='★ '+m.bonus+' · '+(ironDawn.bonus(index)?'On track':'Missed');
      return;
    }
    get('pauseProgress').textContent='Night Relay · 0'+(index+1)+' / 03 · '+matchTime(state.time);
    get('fullGear').textContent=m.mode+' · '+m.title;
    get('recentReward').textContent=m.objective;
    get('pauseHit').textContent=touchMode?'Tap the objective to find it.':'Press O to find the objective.';
  }
  function hud(){
    if(goal.hidden)return;
    let title,detail,ratio;
    if(operation){
      [title,detail,ratio]=ironDawn.status(index,relays);
    }else if(index===0){
      const p=relays[restored];
      if(!p)return;
      title='Relay '+(restored?'B':'A')+' · '+(restored+1)+'/2';
      detail=p.progress?'Hold '+Math.ceil((1-p.progress)*3)+'s':(touchMode?'Tap to locate':'Locate [O]');
      ratio=p.progress;
    }else if(index===1){
      const hasPower=powered();
      const offline=!hasPower && strategy.buildings.some(b=>b.type==='extractor' && b.progress===1);
      title=hasPower?'Defend HQ':offline?'Add power plant':'Power extractor';
      detail=cleared?'Waves clear':waveDelayT>0?'Wave 1 in '+Math.ceil(waveDelayT)+'s':'Wave '+state.wave+' / 3';
      ratio=(state.wave-1+Number(state.waveClearTimer>0))/3;
    }else{
      title='Destroy red HQ';
      detail=delivered?'Redwing '+Math.ceil(rival.hq.hp/rival.hq.maxHp*100)+'%':'Train in '+Math.ceil(30-state.time)+'s';
      ratio=1-rival.hq.hp/rival.hq.maxHp;
    }
    hudText(label,title);
    hudText(hint,detail);
    hudMeter(meter,ratio);
  }
  function map(g,X,Z){
    g.save();
    for(const p of relays){
      const x=X(p.x),z=Z(p.z);
      g.fillStyle='#08161e';
      g.strokeStyle=p.active?'#66f6ff':p.progress===1?'#c0f151':'#849199';
      g.lineWidth=p.active?2:1;
      g.beginPath();g.arc(x,z,p.active?6:4,0,TAU);g.fill();g.stroke();
      if(!p.active)continue;
      g.fillStyle=g.strokeStyle;
      g.font='bold 9px monospace';g.textAlign='center';
      g.fillText(p.name==='HOME'?'H':p.name || (restored?'B':'A'),x,z+3);
    }
    g.restore();
  }
  function draw(g){
    if(!squad.command)return;
    for(const p of relays)if(p.active)drawPoint(g,p);
  }
  function drawPoint(g,p){
    if(!projectContact(p.x,0,p.z))return;
    const x=(1+screenPos.x)*innerWidth/2,y=(1-screenPos.y)*innerHeight/2;
    g.save();
    g.lineWidth=2;
    g.strokeStyle='#72ebfa';
    g.beginPath();
    for(let i=0;i<=40;i++){
      const theta=i/40*TAU;
      if(projectContact(p.x+6*Math.sin(theta),.1,p.z+6*Math.cos(theta)))
        g.lineTo((1+screenPos.x)*innerWidth/2,(1-screenPos.y)*innerHeight/2);
    }
    g.stroke();
    g.translate(Math.round(x),Math.round(y));
    if(!p.progress && !p.held){
      g.fillStyle='#07141de8';g.fillRect(-39,-10,78,20);
      g.fillStyle='#84f8ff';g.font='bold 12px monospace';g.textAlign='center';
      g.fillText(p.name==='HOME'?'RETURN':'MOVE TO '+(p.name || (restored?'B':'A')),0,4);
    }
    g.restore();
  }
  function counter(){
    if(index===0)return relays.slice(0,2).filter(p=>!p.active).length;
    return relays.filter(p=>p.held).length;
  }
  return {selectOperation,chooseFaction,counter,factions:ironDawn.factions,
    get operation(){return operation;},get dawn(){return operation===1 && index>=0;},
    get dawnUnlocked(){return dawnUnlocked();},get faction(){return faction;},
    get medals(){return medals();},get rank(){return ranks[medals()>>1];},
    get reward(){return rewards[medals()>>1];},get loadout(){return loadout;},
    get records(){return records;},get missions(){return missions;},relays,launch,leave,advance,finish,debrief,pauseDetails,update,hud,locate,map,draw,entry,
    waveSize:n=>approaches[n-1].length,
    weatherChange(value){previousWeather=value;},get menuWeather(){return previousWeather;},
    get unlocked(){return unlocked();},get active(){return index>=0;},get index(){return index;}};
})();
