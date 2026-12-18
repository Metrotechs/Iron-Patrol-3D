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

// A duel still speaks the original v1 or v2 protocol. In team rooms, the
// host owns both sides of the same simulation and assigns each channel a
// fixed seat. South has seats 0 and 1, North has seats 2 and 3.
const online=(()=>{
  const get=id=>document.getElementById(id);
  const restart=get('btnRestart'),back=get('backMenu'),result=get('over');
  const links=createRoomLinks(opened,receive,lost);
  let phase='idle',seat=null,room=null,round=0,designs=false,previousSeed;
  let connected=0,readyMask=0,loaded=0,votes=0,pauseId=0,deadline;
  let accumulator=0,ticks=0;
  const shared=()=>room?.mode==='coop' || room?.mode==='teams';
  const count=()=>room?.mode==='teams'?4:2;
  const full=()=>(1<<count())-1;
  const teamOf=id=>shared()?id>>1:id;
  const version=()=>shared()?3:room.large?2:1;
  const voted=id=>!!(votes & (1<<id));
  const modeName=()=>room.mode==='coop'?'Co-op':shared()?'2v2':'1v1';
  const commanders=Array.from({length:4},()=>({orders:[],selection:[],lastPing:0}));
  let lastSelection='',selectionDelay=0;

  function prepare(position,large=false,mode='duel'){
    links.reset();
    seat=position;
    designs=false;
    phase='linking';
    room=seat===0?{arena:state.arena,seed:parseInt(mapSeed.value,16),large,mode}:null;
    connected=1;
    readyMask=loaded=votes=0;
    links.attach(seat===0?1:0,peerLink);
  }
  function closeLinks(){
    clearTimeout(deadline);
    links.reset();
  }
  function cancel(){
    closeLinks();
    lobby.hide();
    if(state.duel){
      if(shared())teamHUD.reset();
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
    seat=room=null;
    round=connected=readyMask=loaded=votes=0;
  }
  function lost(reason){
    if(phase==='idle' || phase==='lost')return;
    closeLinks();
    phase='lost';
    if(!state.duel)return lobby.fail(reason);
    if(state.mode!=='over')finish(null,reason);
    else get('recordResult').textContent='A player left the match';
    restart.hidden=true;
    back.focus();
  }
  function send(to,type,data={}){
    return links.send(to,{type,round,...data});
  }
  function broadcast(type,data){
    for(let i=1;i<count();i++){
      if((connected & (1<<i)) && !send(i,type,data))return false;
    }
    return true;
  }
  function opened(id){
    if(seat===0)send(id,'room',{version:version(),...(battlefields.maps[room.arena]?{fronts:true}:{}),designs:true,room,seat:id});
  }
  function refreshLobby(){
    const local=!!(readyMask & (1<<seat));
    if(phase==='over'){
      restart.disabled=local;
      restart.textContent=local?'Waiting…':'Rematch ▸';
      const n=readyMask.toString(2).split('1').length-1;
      get('recordResult').textContent=shared()?n+' of '+count()+' ready for a rematch':
        local?'Waiting for opponent':'Opponent ready for a rematch';
    }else if(shared())lobby.roster(room,seat,connected,readyMask);
    else lobby.ready(local,!!(readyMask & (1<<(1-seat))));
  }
  function joinHost(m){
    const next=m.room;
    if(m.type!=='room' || !validSeed(next?.seed) || typeof next.arena!=='string' ||
       !Object.hasOwn(arenaNames,next.arena))return false;
    const duel=(m.version===1 && (next.large===undefined || next.large===false)) ||
      (m.version===2 && next.large===true);
    const teams=m.version===3 && m.designs===true && typeof next.large==='boolean' &&
      ['teams','coop'].includes(next.mode) && Number.isInteger(m.seat) &&
      m.seat>=1 && m.seat<(next.mode==='teams'?4:2);
    if((!duel && !teams) || (battlefields.maps[next.arena] && m.fronts!==true))return false;
    seat=teams?m.seat:1;
    room={arena:next.arena,seed:next.seed,large:next.large===true,mode:teams?next.mode:'duel'};
    designs=m.designs===true;
    links.joined(0);
    connected=teams?1|(1<<seat):full();
    phase='waiting';
    if(send(0,'joined',{version:version(),...(battlefields.maps[room.arena]?{fronts:true}:{}),designs})){
      if(teams)refreshLobby();
      else lobby.connected(room,seat);
    }
    return true;
  }
  function admit(id,m){
    if(m.type!=='joined' || (battlefields.maps[room.arena] && m.fronts!==true) || (m.version!==version() && !(version()===1 && m.version===undefined)) ||
       (shared() && m.designs!==true))return false;
    designs=m.designs===true;
    links.joined(id);
    connected|=1<<id;
    if(!shared()){
      phase='waiting';
      lobby.connected(room,seat);
      return true;
    }
    if(!broadcast('roster',{connected,readyMask}))return true;
    if(connected===full()){
      phase='waiting';
      refreshLobby();
    }else{
      const next=id+1;
      lobby.invite(links.attach(next,createPeerLink()),next);
    }
    return true;
  }
  function ready(){
    if((readyMask & (1<<seat)) || !['waiting','over'].includes(phase) || connected!==full())return;
    unlockAudio();
    markReady(seat);
  }
  function markReady(id){
    readyMask|=1<<id;
    if(shared()){
      if(seat===0){
        if(!broadcast('roster',{connected,readyMask}))return;
      }else if(!send(0,'ready'))return;
    }else if(id===seat && !send(1-seat,'ready'))return;
    refreshLobby();
    if(seat===0 && readyMask===full())load();
  }
  // Take a snapshot only once per side. Reading it drains transient shots,
  // which must be identical for partners even though their cameras differ.
  function sendViews(type){
    const views=[duelSim.snapshot(0)];
    if(room.mode!=='coop')views.push(duelSim.snapshot(1));
    duelView.apply(views[0],type==='start');
    if(shared() && type==='state')partnerSelection(commanders[1].selection);
    const packets=views.map(view=>room.large?duelWire.pack(view):view);
    for(let i=1;i<count();i++){
      const data={snapshot:packets[teamOf(i)]};
      if(shared())data.partner=commanders[i^1].selection;
      if(!send(i,type,data))return false;
    }
    return true;
  }
  function load(snapshot){
    phase='loading';
    deadline=setTimeout(()=>lost('Match setup timed out.'),45000);
    round++;
    readyMask=votes=pauseId=0;
    loaded=1;
    for(const c of commanders){
      c.orders.length=c.selection.length=0;
      c.lastPing=-Infinity;
    }
    lastSelection='';
    selectionDelay=accumulator=ticks=0;
    if(!state.duel)previousSeed=state.seed;
    state.duel=true;
    state.seed=room.seed;
    lobby.hide();
    duelView.clear();
    if(shared())teamHUD.reset();
    resetRun(true,true);
    waveDelayT=0;
    document.body.classList.add('duel','skirmish');
    const name=room.mode==='coop'?'Redwing':'Rival';
    get('rivalLabel').textContent=name;
    get('findRival').title='Center on '+name+' HQ (End)';
    if(seat===0){
      duelSim.start();
      if(room.mode==='coop')teamAI.reset();
      if(!sendViews('start'))return;
    }else{
      // resetRun sets the map and roster limits before decoding.
      duelView.apply(room.large?duelWire.unpack(snapshot):snapshot,true);
    }
    if(shared())selectSquad(squad.units.filter((u,i)=>(i%2)===(seat%2)));
    if(seat!==0)send(0,'loaded');
  }
  function go(){
    clearTimeout(deadline);
    phase='playing';
    musicStart();
    const title=(room.large?'FRONTLINE ':'ONLINE ')+modeName().toUpperCase();
    announce(title,shared()?'Shared HQ · Select any unit · Ping to coordinate':
      designs?'Protect your HQ · Destroy the rival base':'Stock vehicles · Update both browsers for designs');
    wakeGame();
    if(document.hidden || !rotatePrompt.hidden)togglePause();
  }
  function finish(winner,reason){
    const won=state.victory=winner===teamOf(seat);
    const disconnected=winner===null;
    votes=0;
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
    result.querySelector('.sub').textContent=(room.large?'Frontline · ':'Private match · ')+modeName();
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
    const base=winner===teamOf(seat)?rival.hq:strategy.hq;
    finish(winner,winner===2?'Both sides fell together':
      (winner===teamOf(seat)?(room.mode==='coop'?'Redwing':'Rival'):'Your')+(base.hp<=0?' headquarters destroyed':' squad eliminated'));
  }
  function conceded(side){
    const reason=side===teamOf(seat)?(shared()?'Your team resigned':'You resigned'):
      (shared()?'Rival team resigned':'Opponent resigned');
    finish(1-side,reason);
  }
  function concede(side){
    if(broadcast('concede',{playerSide:side}))conceded(side);
  }
  function showVotes(){
    if(!state.paused)return;
    delete exitPatrol.dataset.confirm;
    syncCommandControls();
    showPauseDetails();
  }
  function vote(id,value,at){
    if(!shared())return concede(teamOf(id));
    // A delayed withdrawal must never toggle a vote back on or carry
    // an earlier decision into a new pause.
    if(!state.paused || at!==pauseId || typeof value!=='boolean' || voted(id)===value)return;
    const mask=3<<(id&2);
    votes=value?votes|(1<<id):votes & ~(1<<id);
    if((votes & mask)===mask)return concede(teamOf(id));
    for(const member of [id,id^1]){
      if(!member)showVotes();
      else if(!send(member,'votes',{votes:votes & mask}))return;
    }
  }
  function resign(){
    if(phase!=='playing')return;
    const value=!voted(seat);
    if(seat===0)vote(0,value,pauseId);
    else send(0,'resign',shared()?{value,pauseId}:{});
  }
  function pause(value,at){
    const blocked=!value && (document.hidden || !rotatePrompt.hidden);
    // The host can decline a resume. A guest that needs landscape again
    // has already received the resume, so its old votes must expire.
    if(blocked && seat===0)return requestPause(true);
    if(!value)votes=0;
    if(blocked){
      if(shared())showVotes();
      return requestPause(true);
    }
    if(shared() && value){
      if(seat!==0)pauseId=at;
      else if(!state.paused)pauseId++;
    }
    if(state.paused!==value)setPause();
    if(seat===0)broadcast('paused',{value:state.paused,pauseId});
  }
  function requestPause(value){
    if(seat===0)pause(value);
    else send(0,'pause',{value});
  }
  function togglePause(){
    if(phase==='playing')requestPause(!state.paused);
  }
  function accept(id,cmd){
    const now=performance.now(),times=commanders[id].orders;
    while(times.length && times[0]<now-1000)times.shift();
    if(times.length>=15)return 'Too many orders';
    times.push(now);
    return duelSim.order(teamOf(id),cmd);
  }
  function order(cmd){
    if(phase!=='playing' || state.paused)return false;
    if(seat!==0)return send(0,'order',{cmd});
    const error=accept(0,cmd);
    if(error)strategy.notify(error);
    return !error;
  }
  function units(cmd,label){
    const ids=Array.from(squad.selected,u=>u.id);
    const generations=Array.from(squad.selected,u=>u.remote.generation);
    if(ids.length && order({...cmd,ids,generations}))commandFeedback(label,ids.length);
  }
  // A replacement may reuse the same number. Never highlight it for an old
  // selection. Share only a bounded list of slot and generation pairs.
  function validSelection(rows){
    return Array.isArray(rows) && rows.length<=SQUAD_LIMIT && rows.every(r=>
      Array.isArray(r) && r.length===2 && Number.isInteger(r[0]) && r[0]>0 && r[0]<=SQUAD_LIMIT &&
      Number.isSafeInteger(r[1]) && r[1]>0);
  }
  function partnerSelection(rows){
    if(!validSelection(rows))return;
    teamHUD.partner(rows.filter(([id,generation])=>{
      const u=squad.units[id-1];
      return u?.alive && u.remote.generation===generation;
    }).map(r=>r[0]));
  }
  function publishSelection(){
    const rows=Array.from(squad.selected,u=>[u.id,u.remote.generation]);
    const key=rows.join('|');
    if(key===lastSelection)return;
    lastSelection=key;
    if(seat===0)commanders[0].selection=rows;
    else send(0,'selection',{rows});
  }
  function validPing(x,z){
    return Number.isFinite(x) && Number.isFinite(z) && Math.max(Math.abs(x),Math.abs(z))<=ARENA;
  }
  function pingTeam(id,x,z){
    const now=performance.now();
    if(!validPing(x,z) || now-commanders[id].lastPing<550)return false;
    commanders[id].lastPing=now;
    for(const member of [id,id^1]){
      if(!member)teamHUD.ping(x,z,id);
      else if(!send(member,'marker',{x,z,from:id}))return false;
    }
    return true;
  }
  function signal(x,z){
    if(!shared() || phase!=='playing' || state.paused || !validPing(x,z))return false;
    return seat===0?pingTeam(0,x,z):send(0,'signal',{x,z});
  }
  function frame(dt){
    if(phase!=='playing' || state.paused)return;
    if(shared() && (selectionDelay-=dt)<=0){
      selectionDelay=.1;
      publishSelection();
      if(phase!=='playing')return;
    }
    if(seat===0){
      accumulator+=dt;
      while(accumulator>=1/30 && duelSim.winner===null){
        if(room.mode==='coop')teamAI.update(1/30);
        duelSim.step(1/30);
        accumulator-=1/30;
        ticks++;
      }
      if(ticks>=3 || duelSim.winner!==null){
        ticks%=3;
        if(!sendViews('state'))return;
        if(duelSim.winner!==null)return endBattle(duelSim.winner);
      }
    }
    duelView.frame(dt);
  }
  function receive(id,m){
    if(phase==='linking'){
      if(seat===0 && (connected & (1<<id)))return;
      if(seat===0?admit(id,m):joinHost(m))return;
      return lost('Game versions differ. Close all game tabs and reopen the game.');
    }
    if(phase==='waiting' || phase==='over'){
      if(m.round===round){
        if(m.type==='ready' && (!shared() || seat===0))markReady(id);
        if(m.type==='roster' && shared() && seat!==0){
          if(!Number.isInteger(m.connected) || m.connected<1 || m.connected>full() ||
             (m.connected & connected)!==connected || !Number.isInteger(m.readyMask) ||
             m.readyMask<0 || m.readyMask>full() || (m.readyMask & m.connected)!==m.readyMask)
            return lost('Invalid team roster.');
          connected=m.connected;
          readyMask|=m.readyMask;
          refreshLobby();
        }
      }else if(seat!==0 && m.type==='start' && readyMask===full() && m.round===round+1){
        load(m.snapshot);
      }
      return;
    }
    if(m.round!==round)return;
    if(phase==='loading'){
      if(seat===0 && m.type==='loaded'){
        loaded|=1<<id;
        if(loaded===full() && broadcast('go'))go();
      }
      if(seat!==0 && m.type==='go')go();
      return;
    }
    if(phase!=='playing')return;
    if(seat===0){
      if(m.type==='resign')return vote(id,m.value,m.pauseId);
      if(m.type==='pause' && typeof m.value==='boolean')return pause(m.value);
      // A final selection can cross the pause packet in flight. Keep it
      // for the next snapshot without accepting paused gameplay orders.
      if(shared() && m.type==='selection' && validSelection(m.rows))commanders[id].selection=m.rows;
      if(state.paused)return;
      if(m.type==='order'){
        const error=accept(id,m.cmd);
        if(error)send(id,'rejected',{error});
      }else if(shared() && m.type==='signal')pingTeam(id,m.x,m.z);
    }else{
      if(m.type==='paused' && typeof m.value==='boolean')return pause(m.value,m.pauseId);
      if(m.type==='rejected' && typeof m.error==='string')strategy.notify(m.error.slice(0,50));
      if(m.type==='concede' && [0,1].includes(m.playerSide))return conceded(m.playerSide);
      if(shared() && m.type==='votes' && state.paused && Number.isInteger(m.votes)){
        votes=m.votes & (3<<(seat&2));
        showVotes();
      }
      if(shared() && m.type==='marker' && (m.from===seat || m.from===(seat^1)) && validPing(m.x,m.z))
        teamHUD.ping(m.x,m.z,m.from);
      if(m.type==='state'){
        const snapshot=room.large?duelWire.unpack(m.snapshot):m.snapshot;
        duelView.apply(snapshot);
        if(shared())partnerSelection(m.partner);
        if(snapshot.winner!==null)endBattle(snapshot.winner);
      }
    }
  }
  get('onlinePlay').addEventListener('click',()=>{
    if(state.mode==='menu' && mapSeed.reportValidity())lobby.show();
  });
  return {prepare,cancel,ready,resign,togglePause,order,units,signal,frame,
    get designs(){return phase==='idle' || designs;},
    get seat(){return seat;},get side(){return teamOf(seat);},
    get team(){return state.duel && shared();},
    get voted(){return voted(seat);},get partnerVoted(){return voted(seat^1);},
    get phase(){return phase;},get room(){return room;},
    get pending(){return phase!=='idle' || lobby.visible;},get ping(){return links.ping();}};
})();
