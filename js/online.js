'use strict';
// Frontline sends self-contained snapshots at the normal 10 Hz. Tuple
// rows avoid repeating object keys across 48 vehicles, their paths and
// both bases. Keep validation in duelView identical for both protocols.
const duelWire=(()=>{
  const packPoint=p=>[p.x,p.z];
  const packUnit=u=>[u.id,u.generation,u.kind,u.x,u.z,u.h,u.aimH,u.hp,u.maxHp,
    u.goal && packPoint(u.goal),u.route.map(packPoint)];
  const packSite=b=>[b.id,b.type,b.x,b.z,b.hp,b.progress,b.powered,b.heading,
    b.queue.map(j=>[j.id,j.progress,j.token])];
  function pack(s){
    return {...s,ore:s.ore.map(packPoint),units:s.units.map(packUnit),foes:s.foes.map(packUnit),
      buildings:s.buildings.map(packSite),sites:s.sites.map(packSite),
      shots:s.shots.map(f=>[f.id,f.x,f.z,f.tx,f.tz,f.enemy])};
  }
  function rows(list,max,width,decode){
    if(!Array.isArray(list) || list.length>max)throw new Error('Invalid row count');
    return list.map(r=>{
      if(!Array.isArray(r) || r.length!==width)throw new Error('Invalid match row');
      return decode(r);
    });
  }
  const point=([x,z])=>({x,z});
  function unit([id,generation,kind,x,z,h,aimH,hp,maxHp,goal,path]){
    if(goal!==null && (!Array.isArray(goal) || goal.length!==2))throw new Error('Invalid destination');
    return {id,generation,kind,x,z,h,aimH,hp,maxHp,goal:goal && point(goal),route:rows(path,24,2,point)};
  }
  function site([id,type,x,z,hp,progress,powered,heading,jobs]){
    const queue=rows(jobs,3,3,([id,progress,token])=>({id,progress,token}));
    return {id,type,x,z,hp,progress,powered,heading,queue};
  }
  function unpack(s){
    return {...s,ore:rows(s.ore,18,2,point),units:rows(s.units,SQUAD_LIMIT,11,unit),
      foes:rows(s.foes,SQUAD_LIMIT,11,unit),buildings:rows(s.buildings,strategy.limit,9,site),
      sites:rows(s.sites,strategy.limit,9,site),
      shots:rows(s.shots,32,6,([id,x,z,tx,tz,enemy])=>({id,x,z,tx,tz,enemy}))};
  }
  return {pack,unpack};
})();

// Only the host runs the simulation. The other player sends orders, never
// balances, positions or results. A round number separates rematches.
const online=(()=>{
  const get=id=>document.getElementById(id);
  const restart=get('btnRestart'),back=get('backMenu'),result=get('over');
  // Standard rooms remain compatible with the original 1v1 protocol.
  const version=()=>room.large?2:1;
  // Both wire formats already send model IDs. Older builds ignore this
  // capability, so only use new IDs when the other peer has opted in.
  let designs=false;
  let phase='idle',side=null,room=null,round=0,local=false,remote=false;
  let heartbeat,lastSeen,started,ping=null,previousSeed;
  let accumulator=0,ticks=0;
  const orders=[[],[]];

  function prepare(seat,large=false){
    side=seat;
    designs=false;
    phase='linking';
    room=side===0?{arena:state.arena,seed:parseInt(mapSeed.value,16),large}:null;
  }
  function cancel(){
    clearInterval(heartbeat);
    peerLink.close();
    lobby.hide();
    if(state.duel){
      duelView.clear();
      state.duel=false;
      state.seed=previousSeed;
      document.body.classList.remove('duel');
      get('rivalLabel').textContent='Redwing';
      get('findRival').title='Center on Redwing HQ (End)';
      get('scoreRow').hidden=false;
      restart.hidden=restart.disabled=false;
      restart.textContent='REDEPLOY ▸';
      back.textContent='Change arena or map';
    }
    phase='idle';
    local=remote=false;
    side=room=ping=null;
    round=0;
  }
  function lost(reason){
    if(phase==='idle' || phase==='lost')return;
    clearInterval(heartbeat);
    peerLink.close();
    phase='lost';
    if(!state.duel)return lobby.fail(reason);
    if(state.mode!=='over')finish(null,reason);
    else get('recordResult').textContent='Opponent left the match';
    restart.hidden=true;
    back.focus();
  }
  function send(type,data={}){
    if(peerLink.send({type,round,...data}))return true;
    lost('The connection was interrupted.');
    return false;
  }
  peerLink.onClose=lost;
  peerLink.onOpen=()=>{
    started=lastSeen=performance.now();
    heartbeat=setInterval(()=>{
      const now=performance.now();
      if((phase==='linking' || phase==='loading') && now-started>30000)lost('Match setup timed out.');
      else if(now-lastSeen>20000)lost('Opponent stopped responding.');
      else send('ping',{at:now});
    },1500);
    if(side===0)send('room',{version:version(),designs:true,room});
  };
  function connected(enabled){
    designs=enabled;
    phase='waiting';
    lobby.connected(room,side);
  }
  function ready(){
    if(local || !['waiting','over'].includes(phase))return;
    unlockAudio();
    local=true;
    if(send('ready'))checkReady();
  }
  function checkReady(){
    if(phase==='waiting')lobby.ready(local,remote);
    else{
      restart.disabled=local;
      restart.textContent=local?'Waiting…':'Rematch ▸';
      get('recordResult').textContent=remote?'Opponent ready for a rematch':'Waiting for opponent';
    }
    if(side===0 && local && remote){
      load();
      sendView('start');
    }
  }
  function sendView(type){
    const snapshot=duelSim.snapshot(1);
    return send(type,{snapshot:room.large?duelWire.pack(snapshot):snapshot});
  }
  function load(snapshot){
    phase='loading';
    started=performance.now();
    round++;
    local=remote=false;
    orders[0].length=orders[1].length=0;
    accumulator=ticks=0;
    if(!state.duel)previousSeed=state.seed;
    state.duel=true;
    state.seed=room.seed;
    lobby.hide();
    duelView.clear();
    resetRun(true,true);
    waveDelayT=0;
    document.body.classList.add('duel','skirmish');
    get('rivalLabel').textContent='Rival';
    get('findRival').title='Center on rival HQ (End)';
    if(side===0){
      duelSim.start();
      snapshot=duelSim.snapshot(0);
    }
    // resetRun sets the roster and map limits before decoding.
    duelView.apply(side===1 && room.large?duelWire.unpack(snapshot):snapshot,true);
  }
  function go(){
    phase='playing';
    musicStart();
    announce(room.large?'FRONTLINE 1v1':'ONLINE 1v1',
      designs?'Protect your HQ · Destroy the rival base':'Stock vehicles · Update both browsers for designs');
    wakeGame();
    if(document.hidden || !rotatePrompt.hidden)togglePause();
  }
  function finish(winner,reason){
    const won=state.victory=winner===side;
    const disconnected=winner===null;
    phase=disconnected?'lost':'over';
    state.mode='over';
    state.paused=false;
    document.body.classList.remove('playing','paused');
    el.paused.classList.remove('show');
    el.ann.classList.remove('show');
    clearInput();
    clearSounds();
    musicStop();
    silenceSoundscape();
    syncTouchControls();
    result.classList.toggle('victory',won);
    result.querySelector('.sub').textContent=room.large?'Frontline · 1v1':'Private match · 1v1';
    result.querySelector('h2').textContent=disconnected?'Disconnected':winner===2?'Draw':won?'Victory':'Defeat';
    get('scoreRow').hidden=true;
    get('finalWaveTitle').textContent='match time';
    get('finalWave').textContent=matchTime(state.time);
    get('finalKills').textContent=state.kills;
    get('lossCause').textContent=reason;
    get('lastSplit').textContent='';
    get('mapResult').textContent=arenaName()+' · Seed '+seedCode(room.seed);
    get('recordResult').textContent=disconnected?'Match ended without a result':'Play again on this map?';
    restart.hidden=disconnected;
    restart.disabled=false;
    restart.textContent='Rematch ▸';
    back.textContent='Return to menu';
    result.classList.add('show');
    (disconnected?back:restart).focus();
    if(won)musicVictory();
    else if(!disconnected && winner!==2)musicDefeat();
  }
  function endBattle(winner){
    const base=winner===side?rival.hq:strategy.hq;
    finish(winner,winner===2?'Both sides fell together':
      (winner===side?'Rival':'Your')+(base.hp<=0?' headquarters destroyed':' squad eliminated'));
  }
  function concede(playerSide){
    if(send('concede',{playerSide}))finish(1-playerSide,playerSide===side?'You resigned':'Opponent resigned');
  }
  function resign(){
    if(phase!=='playing')return;
    if(side===0)concede(0);
    else send('resign');
  }
  function pause(value){
    if(!value && (document.hidden || !rotatePrompt.hidden))return requestPause(true);
    if(state.paused!==value)setPause();
    if(side===0)send('paused',{value:state.paused});
  }
  function requestPause(value){
    if(side===0)pause(value);
    else send('pause',{value});
  }
  function togglePause(){
    if(phase==='playing')requestPause(!state.paused);
  }
  function accept(from,cmd){
    const now=performance.now(),times=orders[from];
    while(times.length && times[0]<now-1000)times.shift();
    if(times.length>=15)return 'Too many orders';
    times.push(now);
    return duelSim.order(from,cmd);
  }
  function order(cmd){
    if(phase!=='playing' || state.paused)return false;
    if(side===1)return send('order',{cmd});
    const error=accept(0,cmd);
    if(error)strategy.notify(error);
    return !error;
  }
  function units(cmd,label){
    const ids=Array.from(squad.selected,u=>u.id);
    const generations=Array.from(squad.selected,u=>u.remote.generation);
    if(ids.length && order({...cmd,ids,generations}))commandFeedback(label,ids.length);
  }
  function frame(dt){
    if(phase!=='playing')return;
    if(side===0){
      accumulator+=dt;
      while(accumulator>=1/30 && duelSim.winner===null){
        duelSim.step(1/30);
        accumulator-=1/30;
        ticks++;
      }
      if(ticks>=3 || duelSim.winner!==null){
        ticks%=3;
        duelView.apply(duelSim.snapshot(0));
        if(!sendView('state'))return;
        if(duelSim.winner!==null)return endBattle(duelSim.winner);
      }
    }
    duelView.frame(dt);
  }
  function receive(m){
    lastSeen=performance.now();
    if(m.type==='ping' && Number.isFinite(m.at))return send('pong',{at:m.at});
    if(m.type==='pong' && Number.isFinite(m.at)){
      ping=Math.max(0,Math.min(9999,Math.round(lastSeen-m.at)));
      return;
    }
    if(phase==='linking'){
      if(side===0 && m.type==='joined' &&
         (m.version===version() || (!room.large && m.version===undefined)))return connected(m.designs===true);
      if(side===1 && m.type==='room' && validSeed(m.room?.seed) &&
         typeof m.room.arena==='string' && Object.hasOwn(arenaNames,m.room.arena) &&
         ((m.version===1 && (m.room.large===undefined || m.room.large===false)) ||
          (m.version===2 && m.room.large===true))){
        room={arena:m.room.arena,seed:m.room.seed,large:m.room.large===true};
        const enabled=m.designs===true;
        if(send('joined',{version:version(),designs:enabled}))connected(enabled);
        return;
      }
      return lost('Game versions differ. Close all game tabs and reopen the game.');
    }
    if(phase==='waiting' || phase==='over'){
      if(m.type==='ready' && m.round===round){
        remote=true;
        checkReady();
      }else if(side===1 && m.type==='start' && local && remote && m.round===round+1){
        load(m.snapshot);
        send('loaded');
      }
      return;
    }
    if(m.round!==round)return;
    if(phase==='loading'){
      if(side===0 && m.type==='loaded' && send('go'))go();
      if(side===1 && m.type==='go')go();
      return;
    }
    if(phase!=='playing')return;
    if(side===0){
      if(m.type==='resign')return concede(1);
      if(m.type==='pause' && typeof m.value==='boolean')return pause(m.value);
      if(m.type==='order' && !state.paused){
        const error=accept(1,m.cmd);
        if(error)send('rejected',{error});
      }
    }else{
      if(m.type==='paused' && typeof m.value==='boolean')return pause(m.value);
      if(m.type==='rejected' && typeof m.error==='string')strategy.notify(m.error.slice(0,50));
      if(m.type==='concede' && [0,1].includes(m.playerSide))
        return finish(1-m.playerSide,m.playerSide===side?'You resigned':'Opponent resigned');
      if(m.type==='state'){
        const snapshot=room.large?duelWire.unpack(m.snapshot):m.snapshot;
        duelView.apply(snapshot);
        if(snapshot.winner!==null)endBattle(snapshot.winner);
      }
    }
  }
  peerLink.onMessage=m=>{
    try{receive(m);}
    catch(error){
      console.error(error);
      lost('Unable to synchronize this match.');
    }
  };
  get('onlinePlay').addEventListener('click',()=>{
    if(state.mode==='menu' && mapSeed.reportValidity())lobby.show();
  });
  return {prepare,cancel,ready,resign,togglePause,order,units,frame,
    get designs(){return phase==='idle' || designs;},
    get side(){return side;},get phase(){return phase;},get room(){return room;},
    get pending(){return phase!=='idle' || lobby.visible;},get ping(){return ping;}};
})();
