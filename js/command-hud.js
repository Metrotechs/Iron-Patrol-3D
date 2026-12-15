'use strict';
// A single screen layer keeps labels readable across camera and device scales.
const armorOwner=document.getElementById('armorOwner');
const commandDock=document.getElementById('commandDock');
const commandSwitch=document.getElementById('commandSwitch');
const commandAll=document.getElementById('commandAll');
const commandHalt=document.getElementById('commandHalt');
const orderHint=document.getElementById('orderHint');
const exitPatrol=document.getElementById('exitPatrol');
const commandOverlay=document.getElementById('commandOverlay');
const markers=commandOverlay.getContext('2d');
const unitCards=[];
let feedbackUntil=0;
const squadColors=['#c1f653','#7fe3ff','#ffbe61'];
for(let i=0;i<3;i++){
  const button=document.createElement('button');
  button.type='button';
  button.style.setProperty('--unit',squadColors[i]);
  button.innerHTML='<b>'+(i+1)+'</b><svg viewBox="0 0 32 24" aria-hidden="true">'+
    '<path d="M4 5h7v14H4zm17 0h7v14h-7zM12 3h8v18h-8z"/><circle cx="16" cy="11" r="6" stroke="#101b21" stroke-width="2"/>'+
    '<path d="M14 11h4V0h-4z"/></svg><span></span><i></i>';
  let pressed=null,held=false;
  button.addEventListener('pointerdown',e=>{
    held=false;
    pressed=e.pointerType==='touch'?performance.now():null;
  });
  button.addEventListener('pointerup',()=>{
    held=pressed!==null && performance.now()-pressed>=420;
    pressed=null;
  });
  button.addEventListener('pointercancel',()=>{pressed=null;held=false;});
  button.addEventListener('contextmenu',e=>e.preventDefault());
  button.addEventListener('click',e=>{
    const unit=squad.units[i];
    if(!unit?.alive || !squad.command)return;
    const only=squad.selected.size===1 && squad.selected.has(unit);
    const toggle=e.shiftKey || held;
    held=false;
    selectSquad([unit],toggle);
    if(!toggle && only)centerCommand(unit.pos.x,unit.pos.z);
  });
  button.title='Select unit '+(i+1)+' · Select again to center';
  button.setAttribute('aria-label','Select unit '+(i+1));
  document.getElementById('squadRoster').append(button);
  unitCards.push({button,hp:button.querySelector('span'),meter:button.querySelector('i')});
}
commandAll.addEventListener('click',()=>selectSquad(squad.units));
commandHalt.addEventListener('click',haltSquad);
commandSwitch.addEventListener('click',toggleCommand);
commandDock.addEventListener('click',()=>document.activeElement?.blur());
exitPatrol.addEventListener('click',()=>{
  if(!state.paused || !squad.active)return;
  if(exitPatrol.dataset.confirm)returnToMenu();
  else{
    exitPatrol.dataset.confirm='yes';
    hudText(exitPatrol,'Confirm exit');
  }
});
function centerSelected(){
  if(!squad.selected.size)return;
  let x=0,z=0;
  for(const unit of squad.selected){x+=unit.pos.x;z+=unit.pos.z;}
  centerCommand(x/squad.selected.size,z/squad.selected.size);
}
function commandKey(e){
  if(e.ctrlKey || e.altKey || e.metaKey)return false;
  const unit=squad.units[Number(e.code.slice(5))-1];
  if(e.code==='KeyQ')toggleCommand();
  else if(!squad.command)return false;
  else if(e.code.startsWith('Digit') && unit?.alive)selectSquad([unit],e.shiftKey);
  else if(e.code==='KeyF')selectSquad(squad.units);
  else if(e.code==='KeyH')haltSquad();
  else if(e.code==='Space')centerSelected();
  else if(e.code!=='KeyC')return false;
  e.preventDefault();
  return true;
}
function hideSquadMarkers(){
  feedbackUntil=0;
  commandOverlay.hidden=commandDock.hidden=true;
}
function syncCommandControls(){
  const shown=squad.active && state.mode==='play' && !state.paused;
  document.body.classList.toggle('squadRun',squad.active);
  document.body.classList.toggle('commanding',squad.command);
  hudHidden(exitPatrol,!squad.active);
  hudHidden(armorOwner,!squad.active);
  if(squad.active)hudText(armorOwner,'· UNIT '+player.id);
  if(!state.paused){
    delete exitPatrol.dataset.confirm;
    hudText(exitPatrol,'Leave patrol');
  }
  hudHidden(commandOverlay,!shown);
  hudHidden(commandDock,!shown);
  if(!shown)return;
  feedbackUntil=0;
  hudText(commandSwitch.querySelector('span'),squad.command?'Drive '+player.id:'Command');
  commandSwitch.disabled=squad.command && !squad.selected.size;
  commandHalt.disabled=!squad.selected.size;
  if(squad.command)showOrderHint();
}
function showOrderHint(){
  const n=squad.selected.size;
  const label=n===1?'Unit '+player.id:n+' selected';
  hudText(orderHint,!n?'Select a unit':label+(touchMode?' · Tap to move · Hold number to group':' · Click to move · Drag to select · Space to center'));
}
function commandFeedback(verb,count){
  if(!count)return;
  feedbackUntil=state.time+1.3;
  hudText(orderHint,verb+' · '+count+(count===1?' unit':' units'));
  playEffect('skip',{volume:.2,rate:verb==='Moving'?1.45:1,cooldown:.1});
}
const mapCanvas=mm.canvas;
mapCanvas.addEventListener('click',e=>{
  if(!squad.command || state.paused || state.mode!=='play')return;
  const area=mapCanvas.getBoundingClientRect();
  centerCommand(((e.clientX-area.left)/area.width-.5)*(ARENA*2+8),
                ((e.clientY-area.top)/area.height-.5)*(ARENA*2+8));
});
function drawSquadMap(X,Z,scale){
  mm.save();
  if(squad.command){
    const half=camera.position.y*Math.tan(camera.fov*Math.PI/360);
    mm.strokeStyle='#e0f9e198';mm.lineWidth=1;
    mm.strokeRect(X(camTarget.x-half*camera.aspect),Z(camTarget.z-half),
      2*half*camera.aspect*scale,2*half*scale);
  }
  for(const unit of squad.units){
    if(!unit.alive || (!squad.command && unit===player))continue;
    mm.fillStyle=squadColors[unit.id-1];
    mm.beginPath();mm.arc(X(unit.pos.x),Z(unit.pos.z),3.5,0,TAU);mm.fill();
    mm.strokeStyle='#0a151b';mm.stroke();
  }
  mm.restore();
}
function paintUnit(unit){
  const {x,z}=unit.pos;
  const d=projectContact(x,0,z);
  if(!d)return;
  const g=markers,w=innerWidth,h=innerHeight;
  const cx=(screenPos.x+1)*w/2,cy=(1-screenPos.y)*h/2;
  const selected=squad.command && squad.selected.has(unit);
  const radius=clamp(1.98*h*camera.projectionMatrix.elements[5]/(2*d),12,86);
  const color=squadColors[unit.id-1];
  if(selected && unit.order){
    const q=unit.order;
    projectContact(q.x,0,q.z);
    const gx=(screenPos.x+1)*w/2,gy=(1-screenPos.y)*h/2;
    g.save();g.strokeStyle=color;g.lineWidth=2;
    g.setLineDash([6,6]);g.lineDashOffset=-state.time*22;
    g.beginPath();g.moveTo(cx,cy);g.lineTo(gx,gy);g.stroke();
    g.setLineDash([]);
    g.beginPath();g.arc(gx,gy,8,0,TAU);g.stroke();
    g.fillStyle=color;g.fillRect(gx-2,gy-2,4,4);
    g.restore();
  }
  if(Math.abs(screenPos.x)>1.2 && !selected)return;
  if(selected){
    g.beginPath();g.arc(cx,cy,radius,0,TAU);
    g.strokeStyle='#0a111bb5';g.lineWidth=5;g.stroke();
    g.strokeStyle=color;g.lineWidth=2.5;g.stroke();
  }
  projectContact(x,2,z);
  const left=Math.round((screenPos.x+1)*w/2),top=Math.round((1-screenPos.y)*h/2)-(squad.command?radius:5);
  g.fillStyle='#0a151bef';g.fillRect(left-17,top-15,34,15);
  g.fillStyle=color;g.font='bold 12px Consolas';g.textAlign='center';
  g.fillText(unit.id,left-10,top-3);
  g.fillStyle='#364443';g.fillRect(left-4,top-10,18,5);
  g.fillStyle=unit.hp<30?'#ff846d':color;
  g.fillRect(left-4,top-10,18*unit.hp/unit.maxHp,5);
}
function updateCommandHUD(){
  if(commandOverlay.hidden)return;
  if(feedbackUntil && state.time>=feedbackUntil){feedbackUntil=0;showOrderHint();}
  const scale=Math.min(devicePixelRatio,1.5);
  const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale);
  if(commandOverlay.width!==w || commandOverlay.height!==h){
    commandOverlay.width=w;commandOverlay.height=h;
    markers.setTransform(scale,0,0,scale,0,0);
  }
  markers.clearRect(0,0,innerWidth,innerHeight);
  for(const unit of squad.units){
    const {button,hp,meter}=unitCards[unit.id-1];
    if(button.disabled===unit.alive)button.disabled=!unit.alive;
    const selected=String(squad.selected.has(unit));
    if(button.getAttribute('aria-pressed')!==selected)button.setAttribute('aria-pressed',selected);
    hudText(hp,unit.alive?Math.ceil(unit.hp):'OUT');
    hudMeter(meter,unit.hp/unit.maxHp);
    if(unit.alive && (squad.command || unit!==player))paintUnit(unit);
  }
}
