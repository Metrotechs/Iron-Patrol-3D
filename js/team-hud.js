'use strict';
// Shared command keeps each player's selection and signals out of the simulation.
const teamHUD=(()=>{
  const color='#69f7ff',duration=6;
  const selections=new Set(),signals=new Map();
  const pingButton=document.createElement('button');
  pingButton.id='teamPing';
  pingButton.type='button';
  pingButton.hidden=true;
  pingButton.title='Ping your partner · V then click terrain or the map';
  pingButton.setAttribute('aria-label','Ping your partner');
  pingButton.setAttribute('aria-keyshortcuts','V');
  pingButton.setAttribute('aria-pressed','false');
  pingButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22 5 13a8 8 0 1 1 14 0Z"/><circle cx="12" cy="9" r="3"/></svg>Ping<kbd>V</kbd>';
  pingButton.addEventListener('click',toggle);
  commandDock.append(pingButton);
  const guide=mapGuide.textContent,mapTitle=mm.canvas.title;
  let armed=false;
  function setArmed(value){
    if(armed===value)return;
    armed=value;
    feedbackUntil=0;
    document.body.classList.toggle('pinging',armed);
    pingButton.setAttribute('aria-pressed',String(armed));
    hudText(mapGuide,armed?(touchMode?'Tap to ping':'Click to ping'):guide);
    mm.canvas.title=armed?'Send a ping to your partner':mapTitle;
    if(squad.command)showOrderHint();
  }
  function toggle(){
    if(!online.team || !squad.command || baseUI.open || state.paused || state.mode!=='play')return;
    const next=!armed;
    clearCommandGesture();
    setArmed(next);
  }
  function feedback(text){
    feedbackUntil=state.time+1.7;
    hudText(orderHint,text);
  }
  function send({x,z}){
    setArmed(false);
    if(!online.signal(clamp(x,-ARENA,ARENA),clamp(z,-ARENA,ARENA)))feedback('Ping unavailable · Try again');
  }
  function ping(x,z,seat){
    if(!online.team)return;
    // One active signal per teammate. Both clocks freeze with the game.
    signals.set(seat,{x,z,start:state.time});
    mapSample.tick=-1;
    const local=seat===online.seat;
    if(!armed)feedback(local?'Ping sent':'Partner ping · Check the map');
    playEffect('skip',{volume:.26,rate:local?1.2:1.6,cooldown:.15});
  }
  function diamond(g,x,y,size){
    g.beginPath();
    g.moveTo(x,y-size);g.lineTo(x+size,y);g.lineTo(x,y+size);g.lineTo(x-size,y);
    g.closePath();
    g.strokeStyle='#061d27';g.lineWidth=2.5;g.stroke();
    g.fillStyle=color;g.fill();
  }
  function draw(g,X,Z){
    const map=g===mm;
    for(const [seat,point] of signals){
      const age=state.time-point.start;
      if(age>=duration){signals.delete(seat);continue;}
      if(!map && !projectContact(point.x,0,point.z))continue;
      const x=map?X(point.x):(screenPos.x+1)*innerWidth/2;
      const y=map?Z(point.z):(1-screenPos.y)*innerHeight/2;
      const t=age%1,pulse=map?8:16,opacity=Math.min(1,duration-age);
      g.save();
      g.translate(x,y);
      if(!map)g.scale(1,.85);
      g.globalAlpha=opacity*(1-t);
      g.strokeStyle=color;g.lineWidth=3;
      g.beginPath();g.arc(0,0,pulse*(1+t),0,TAU);g.stroke();
      g.globalAlpha=opacity;
      g.beginPath();g.arc(0,0,pulse,0,TAU);
      g.strokeStyle='#061d27';g.lineWidth=4;g.stroke();
      g.strokeStyle=color;g.lineWidth=2;g.stroke();
      diamond(g,0,0,map?4:6);
      if(!map){
        g.fillStyle='#061d27';g.fillRect(-20,-44,40,17);
        g.fillStyle=color;g.font='bold 14px Consolas,monospace';g.textAlign='center';
        g.fillText(seat===online.seat?'YOU':'ALLY',0,-31);
      }
      g.restore();
    }
  }
  function partner(ids){
    selections.clear();
    for(const id of ids){
      const unit=squad.units[id-1];
      if(unit?.alive)selections.add(unit);
    }
  }
  function mark(button,value){
    if(button.classList.contains('partner')===value)return;
    button.classList.toggle('partner',value);
    if(value)button.setAttribute('aria-description','Selected by your partner');
    else button.removeAttribute('aria-description');
  }
  const leave=document.createElement('button'),panel=exitPatrol.parentElement;
  const heading=panel.querySelector('.pauseGrid h3'),originalHeading=heading.textContent;
  leave.id='teamLeave';
  leave.type='button';
  leave.hidden=true;
  exitPatrol.after(leave);
  const label=()=>online.room.mode==='coop'?'Co-op':'2v2';
  function pauseDetails(){
    const leaving=!!leave.dataset.confirm;
    hudText(heading,'Team status');
    hudText(document.getElementById('pauseProgress'),label()+' · '+arenaName()+' · '+matchTime(state.time));
    hudText(document.getElementById('fullGear'),leaving?'LEAVE MATCH?':'SHARED COMMAND');
    hudText(document.getElementById('recentReward'),leaving?'Disconnecting ends the match for everyone.':
      (online.partnerVoted?'Partner voted to resign':online.voted?'You voted to resign':'Both must vote to resign')+' · Resume clears votes');
    hudText(document.getElementById('pauseHit'),leaving?'No one wins. Resume to keep playing.':
      'One army, separate selections. Cyan diamonds mark your partner’s picks. Ping the field or map'+(touchMode?'.':' with V.'));
    if(!panel.contains(document.activeElement))document.getElementById('resume').focus();
  }
  function resetVote(){
    delete exitPatrol.dataset.confirm;
    hudText(exitPatrol,online.voted?'Withdraw vote':'Vote to resign');
  }
  function resetLeave(){
    delete leave.dataset.confirm;
    hudText(leave,'Leave match');
  }
  leave.addEventListener('click',()=>{
    if(!state.paused || !online.team)return;
    if(leave.dataset.confirm)return returnToMenu();
    resetVote();
    leave.dataset.confirm='yes';
    hudText(leave,'Confirm leave');
    pauseDetails();
  });
  function vote(){
    if(leave.dataset.confirm){resetLeave();pauseDetails();}
    if(online.voted || exitPatrol.dataset.confirm){
      resetVote();
      online.resign();
    }else{
      exitPatrol.dataset.confirm='yes';
      hudText(exitPatrol,'Confirm vote');
    }
  }
  function sync(shown){
    const playing=online.team && shown && squad.command;
    hudHidden(pingButton,!playing);
    if(!playing)setArmed(false);
    const paused=online.team && state.paused;
    hudHidden(leave,!paused);
    panel.classList.toggle('teamPause',paused);
    if(!paused)resetLeave();
    if(online.team)resetVote();
  }
  function reset(){
    setArmed(false);
    selections.clear();
    signals.clear();
    for(const {button} of unitCards)mark(button,false);
    pingButton.hidden=leave.hidden=true;
    hudText(heading,originalHeading);
    panel.classList.remove('teamPause');
    resetLeave();
  }
  return {sync,reset,toggle,send,ping,draw,partner,mark,diamond,label,vote,pauseDetails,
    disarm:()=>setArmed(false),selected:unit=>unit.alive && selections.has(unit),
    get armed(){return armed;}};
})();
