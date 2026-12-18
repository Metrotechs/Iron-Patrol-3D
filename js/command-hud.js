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
const squadColors=['#c1f653','#7fe3ff','#ffbe61','#ffa4df','#68ffcb','#cab1ff'];
const squadRoster=document.getElementById('squadRoster');
function unitColor(index){return squadColors[index%squadColors.length];}
function onCardPress(button,activate){
  let pressed=null,held=false;
  button.addEventListener('pointerdown',e=>{
    held=false;
    pressed=state.large || e.pointerType==='touch'?e.timeStamp:null;
  });
  button.addEventListener('pointerup',e=>{
    held=pressed!==null && e.timeStamp-pressed>=420;
    pressed=null;
  });
  button.addEventListener('pointercancel',()=>{pressed=null;held=false;});
  button.addEventListener('contextmenu',e=>e.preventDefault());
  button.addEventListener('click',e=>{
    const toggle=e.shiftKey || held;
    held=false;
    if(squad.command && state.mode==='play' && !state.paused)activate(toggle);
  });
}
function createUnitCard(i){
  const button=document.createElement('button');
  button.type='button';
  button.style.setProperty('--unit',unitColor(i));
  button.innerHTML='<b>'+(i+1)+'</b><svg viewBox="0 0 32 24" aria-hidden="true">'+
    '<path d="M4 5h7v14H4zm17 0h7v14h-7zM12 3h8v18h-8z"/><circle cx="16" cy="11" r="6" stroke="#101b21" stroke-width="2"/>'+
    '<path d="M14 11h4V0h-4z"/></svg><span></span><i></i>';
  onCardPress(button,toggle=>{
    const unit=squad.units[i];
    if(!unit?.alive)return;
    const only=squad.selected.size===1 && squad.selected.has(unit);
    selectSquad([unit],toggle);
    if(!toggle && only)centerCommand(unit.pos.x,unit.pos.z);
  });
  squadRoster.append(button);
  unitCards.push({button,hp:button.querySelector('span'),meter:button.querySelector('i')});
}
function syncUnitCards(){
  const count=squad.active?squad.units.length:0;
  if(unitCards.length!==count){
    while(unitCards.length<count)createUnitCard(unitCards.length);
    while(unitCards.length>count)unitCards.pop().button.remove();
    squadRoster.dataset.count=count;
    document.body.classList.toggle('expandedSquad',count>3);
  }
  for(let i=0;i<count;i++){
    const {button}=unitCards[i],unit=squad.units[i];
    if(button.dataset.model===unit.modelType)continue;
    const model=patrolModels[unit.modelType];
    const name=model.detail?model.name+' · '+model.detail:model.name;
    button.dataset.model=unit.modelType;
    button.title=name+' · Unit '+unit.id+' · Select again to center';
    button.setAttribute('aria-label','Select unit '+unit.id+' · '+name);
  }
}
// Groups belong to a player, not to the simulation. Keep vehicle references:
// a replacement from the Factory can reuse the same number between snapshots.
const groupControls=(()=>{
  const pins=[],compact=matchMedia('(max-width: 1279px)'),small=matchMedia('(max-width: 819px)');
  let page=0,groupsOpen=false,focus=null;
  const pageSize=()=>small.matches?4:6;
  const pages=()=>Math.max(1,Math.ceil(unitCards.length/pageSize()));
  const create=(id,title,label)=>{
    const button=document.createElement('button');
    button.type='button';
    button.id=id;
    button.title=title;
    button.setAttribute('aria-label',title);
    button.innerHTML=label;
    return button;
  };
  const toggle=create('showGroups','Switch between groups and units',
    '<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M7 0h10v10H7zM0 11h10v9H0zm14 0h10v9H14z"/></svg><span>Groups</span>');
  const slots=document.createElement('div');
  slots.id='squadGroups';
  slots.setAttribute('role','group');
  slots.setAttribute('aria-label','Saved control groups');
  const back=create('rosterBack','Previous units ([)','‹');
  const next=create('rosterNext','Next units (])','›');
  squadRoster.before(toggle,slots,back);
  squadRoster.after(next);
  function use(pin,assign){
    const {number,members}=pin;
    if(assign){
      if(!squad.selected.size)return;
      pin.members=Array.from(squad.selected);
      sync();
      commandFeedback('Group '+number+' saved',pin.members.length);
    }else if(members.length){
      const centered=matches(members);
      page=Math.floor((members[0].id-1)/pageSize());
      selectSquad(members);
      if(centered)centerSelected();
      commandFeedback('Group '+number,members.length);
    }else{
      feedbackUntil=state.time+1.5;
      hudText(orderHint,'Group '+number+' empty · Shift+'+number+' to save');
    }
  }
  for(let number=1;number<=4;number++){
    const button=create('group'+number,'Group '+number,'<b>G'+number+'</b><span>+</span>');
    const pin={button,number,count:button.querySelector('span'),members:[]};
    onCardPress(button,assign=>use(pin,assign || !pin.members.length));
    slots.append(button);
    pins.push(pin);
  }
  function matches(members){
    return members.length>0 && members.length===squad.selected.size && members.every(u=>squad.selected.has(u));
  }
  function sync(){
    const shown=state.large && squad.command;
    commandDock.classList.toggle('army',!!shown);
    const groups=compact.matches && groupsOpen;
    hudHidden(toggle,!shown || !compact.matches);
    hudHidden(slots,!shown || (compact.matches && !groups));
    hudHidden(back,!shown || groups || pages()<2);
    hudHidden(next,back.hidden);
    hudHidden(squadRoster,!!shown && groups);
    if(!shown){
      for(const card of unitCards)hudHidden(card.button,false);
      return;
    }
    hudText(toggle.querySelector('span'),groups?'Units':'Groups');
    toggle.setAttribute('aria-pressed',String(groups));
    for(const pin of pins){
      pin.members=pin.members.filter(unit=>unit.alive && unit===squad.units[unit.id-1]);
      const count=pin.members.length;
      const label='Group '+pin.number+' · '+(count?count+' assigned · Select again to center':'Tap to assign')+
        ' · Hold or Shift+'+pin.number+' to save';
      pin.button.title=label;
      pin.button.setAttribute('aria-label',label);
      pin.button.setAttribute('aria-pressed',String(matches(pin.members)));
      pin.button.disabled=!count && !squad.selected.size;
      hudText(pin.count,count?'×'+count:'+');
    }
    if(focus!==player){
      focus=player;
      page=Math.floor((player.id-1)/pageSize());
    }
    page=Math.min(page,pages()-1);
    for(let i=0;i<unitCards.length;i++)hudHidden(unitCards[i].button,Math.floor(i/pageSize())!==page);
  }
  function display(delta){
    page=(page+delta+pages())%pages();
    groupsOpen=!delta && !groupsOpen;
    sync();
    feedbackUntil=0;
    showOrderHint();
  }
  toggle.addEventListener('click',()=>display(0));
  back.addEventListener('click',()=>display(-1));
  next.addEventListener('click',()=>display(1));
  function reset(){
    for(const pin of pins)pin.members.length=0;
    focus=null;
    groupsOpen=false;
    page=0;
  }
  function resize(){
    if(!state.large || !squad.command)return;
    focus=null;
    groupsOpen=false;
    sync();
    showOrderHint();
  }
  compact.addEventListener('change',resize);
  small.addEventListener('change',resize);
  function key(e){
    if(baseUI.open)return false;
    if(/^Digit[1-4]$/.test(e.code))use(pins[Number(e.code.slice(-1))-1],e.shiftKey);
    else if(e.code==='BracketLeft' || e.code==='BracketRight')display(e.code==='BracketLeft'?-1:1);
    else return false;
    e.preventDefault();
    return true;
  }
  function hint(){
    if(groupsOpen)return 'Tap + to save · Hold to replace · Tap twice to center';
    const position=pages()>1?'Page '+(page+1)+'/'+pages()+' · ':'';
    return position+(touchMode?'Hold unit to add or remove':'Shift+1–4 to save · 1–4 to recall');
  }
  return {sync,reset,key,hint};
})();
function resetGroups(){groupControls.reset();}

const formationButton=document.getElementById('commandFormation');
const formationNames=['line','column','wedge'];
const formationIcons={
  ring:'M12 0l5 6H7zM12 24l5-6H7zM0 12l6-5v10zM24 12l-6-5v10z',
  line:'M4 8l4 8-4-2-4 2zm8 0l4 8-4-2-4 2zm8 0l4 8-4-2-4 2z',
  column:'M12 0l5 8-5-2-5 2zm0 8l5 8-5-2-5 2zm0 8l5 8-5-2-5 2z',
  wedge:'M12 2l5 9-5-2-5 2zM5 12l5 9-5-2-5 2zm14 0l5 9-5-2-5 2z'
};
function cycleFormation(){
  if(!squad.command || state.mode!=='play' || state.paused)return;
  tactics.cancel();
  const index=(formationNames.indexOf(squad.formation)+1)%formationNames.length;
  setFormation(formationNames[index]);
  feedbackUntil=state.time+1.5;
  hudText(orderHint,'Next move · '+squad.formation+' formation');
  playEffect('skip',{volume:.24,rate:1.12+.13*index});
}
formationButton.addEventListener('click',cycleFormation);
commandAll.addEventListener('click',()=>selectSquad(squad.units));
commandHalt.addEventListener('click',haltSquad);
commandSwitch.addEventListener('click',toggleCommand);
commandDock.addEventListener('click',()=>document.activeElement?.blur());
exitPatrol.addEventListener('click',()=>{
  if(!state.paused || !squad.active)return;
  if(state.duel && online.team)return teamHUD.vote();
  if(exitPatrol.dataset.confirm){
    if(state.duel)online.resign();
    else returnToMenu();
  }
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
  else if(state.duel && online.team && e.code==='KeyV' && !baseUI.open)teamHUD.toggle();
  else if(state.large && groupControls.key(e))return true;
  else if(!state.large && e.code.startsWith('Digit') && unit?.alive)selectSquad([unit],e.shiftKey);
  else if(e.code==='KeyF')selectSquad(squad.units);
  else if(e.code==='KeyG')cycleFormation();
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
  tactics.sync();
  airUI.sync();
  syncUnitCards();
  groupControls.sync();
  const shown=squad.active && state.mode==='play' && !state.paused;
  document.body.classList.toggle('squadRun',squad.active);
  document.body.classList.toggle('commanding',squad.command);
  hudHidden(exitPatrol,!squad.active);
  hudHidden(armorOwner,!squad.active);
  if(squad.active)hudText(armorOwner,'· UNIT '+player.id);
  if(!state.paused){
    delete exitPatrol.dataset.confirm;
    hudText(exitPatrol,state.duel?'Resign':campaign.active?'Leave mission':'Leave patrol');
  }
  if(state.duel)teamHUD.sync(shown);
  hudHidden(commandOverlay,!shown);
  hudHidden(commandDock,!shown);
  baseUI.sync(shown && squad.command);
  if(!shown)return;
  feedbackUntil=0;
  hudText(commandSwitch.querySelector('span'),squad.command?'Drive '+player.id:'Command');
  commandSwitch.disabled=squad.command && !squad.selected.size;
  commandHalt.disabled=!squad.selected.size;
  if(squad.command){
    const label=squad.formation;
    hudText(formationButton.querySelector('span'),label);
    formationButton.querySelector('path').setAttribute('d',formationIcons[label]);
    formationButton.setAttribute('aria-label','Formation · '+label+' · Change for the next move');
    showOrderHint();
  }
}
function showOrderHint(){
  if(state.duel && teamHUD.armed)return hudText(orderHint,touchMode?
    'Tap field or map · Ping again to cancel':'Click field or map · Esc to cancel');
  const n=squad.selected.size;
  const name=strategy.active?patrolModels[player.modelType].name:'Unit';
  const label=n===1?name+' '+player.id:n+' selected';
  if(state.large)return hudText(orderHint,label+' · '+groupControls.hint());
  hudText(orderHint,!n?'Select a unit':label+(touchMode?' · Tap to move · Hold number to group':' · Click to move · Drag to select · Space to center'));
}
function commandFeedback(verb,count){
  if(!count)return;
  feedbackUntil=state.time+1.3;
  hudText(orderHint,verb+' · '+count+(count===1?' unit':' units'));
  playEffect('skip',{volume:.2,rate:verb==='Moving'?1.45:1,cooldown:.1});
}
const mapGuide=document.getElementById('mapGuide');
mapGuide.textContent=touchMode?'Hold to move':'Right-click to move';
mm.canvas.title=touchMode?'Tap to pan · Hold to move':'Click to pan · Right-click to move';
function drawSquadMap(X,Z,scale){
  mm.save();
  if(airWing.active)airUI.map(mm,X,Z);
  if(squad.command && !airUI.following){
    // Intersect the four viewport corners with the ground. The far edge is
    // wider than the near one because the tactical view is slightly tilted.
    mm.beginPath();
    for(const x of [0,1]){
      const p=commandGround(x*innerWidth,0);
      mm.lineTo(X(p.x),Z(p.z));
    }
    for(const x of [1,0]){
      const p=commandGround(x*innerWidth,innerHeight);
      mm.lineTo(X(p.x),Z(p.z));
    }
    mm.closePath();
    mm.fillStyle='#cbf8ff0e';mm.fill();
    mm.strokeStyle='#e0f9e1c7';mm.lineWidth=1;mm.stroke();
  }
  for(const unit of squad.units){
    if(!unit.alive || !unit.order)continue;
    const order=unit.order;
    mm.globalAlpha=squad.selected.has(unit)?1:.63;
    mm.strokeStyle=unitColor(unit.id-1);
    mm.lineWidth=1.4;
    mm.beginPath();mm.moveTo(X(unit.pos.x),Z(unit.pos.z));
    for(const q of order.route)mm.lineTo(X(q.x),Z(q.z));
    mm.stroke();
    mm.beginPath();mm.arc(X(order.x),Z(order.z),2,0,TAU);mm.stroke();
  }
  mm.globalAlpha=1;
  for(const unit of squad.units){
    if(!unit.alive || (!squad.command && unit===player))continue;
    mm.fillStyle=unitColor(unit.id-1);
    mm.beginPath();mm.arc(X(unit.pos.x),Z(unit.pos.z),2.7,0,TAU);mm.fill();
    mm.strokeStyle='#0a151b';mm.lineWidth=.9;mm.stroke();
  }
  if(state.duel && online.team)teamHUD.draw(mm,X,Z);
  mm.restore();
}
function paintRoute(unit){
  const color=unitColor(unit.id-1);
  const g=markers;
  g.save();g.strokeStyle=color;g.lineWidth=2;
  g.setLineDash([6,6]);g.lineDashOffset=-state.time*22;
  g.beginPath();
  let x,y;
  function point(p){
    if(!projectContact(p.x,0,p.z))return false;
    x=(screenPos.x+1)*innerWidth/2;
    y=(1-screenPos.y)*innerHeight/2;
    g.lineTo(x,y);
    return true;
  }
  point(unit.pos);
  let endVisible=false;
  for(const q of unit.order.route)endVisible=point(q);
  g.stroke();
  g.setLineDash([]);
  if(endVisible){
    g.beginPath();g.arc(x,y,8,0,TAU);g.stroke();
    g.fillStyle=color;g.fillRect(x-2,y-2,4,4);
  }
  g.restore();
}
function paintUnit(unit){
  const {x,z}=unit.pos;
  const d=projectContact(x,0,z);
  if(!d)return;
  const g=markers,w=innerWidth,h=innerHeight;
  const cx=(screenPos.x+1)*w/2,cy=(1-screenPos.y)*h/2;
  const selected=squad.command && squad.selected.has(unit);
  const radius=clamp(1.98*h*camera.projectionMatrix.elements[5]/(2*d),state.large?5:12,86);
  const color=unitColor(unit.id-1);
  if(state.large && (Math.abs(screenPos.x)>1.2 || Math.abs(screenPos.y)>1.3))return;
  if(Math.abs(screenPos.x)>1.2 && !selected)return;
  if(selected){
    g.beginPath();g.arc(cx,cy,radius,0,TAU);
    g.strokeStyle='#0a111bb5';g.lineWidth=5;g.stroke();
    g.strokeStyle=color;g.lineWidth=state.large?1.8:2.5;g.stroke();
  }
  if(state.duel && teamHUD.selected(unit))teamHUD.diamond(g,cx+.78*radius,cy-.64*radius,radius<11?3:5);
  // Tuck labels against the lower rim of the tank's own ring so a rear
  // vehicle's tag never covers the row of vehicles in front of it.
  if(state.large && squad.command){
    const id=radius>=14,bar=id?24:Math.round(radius*1.5);
    const left=Math.round(cx-bar/2),top=Math.round(cy+radius)-2;
    g.fillStyle='#0a151bef';g.fillRect(left-1,id?top-12:top-1,bar+2,id?16:5);
    if(id){
      g.fillStyle=color;g.font='bold 11px Consolas';g.textAlign='center';
      g.fillText(unit.id,Math.round(cx),top-2);
    }
    g.fillStyle=unit.hp<30?'#ff846d':color;
    g.fillRect(left,top,bar*unit.hp/unit.maxHp,3);
    return;
  }
  projectContact(x,2,z);
  const left=Math.round((screenPos.x+1)*w/2),top=Math.round((1-screenPos.y)*h/2)-(squad.command?radius:5);
  g.fillStyle='#0a151bef';g.fillRect(left-(unit.id>9?22:17),top-15,unit.id>9?39:34,15);
  g.fillStyle=color;g.font='bold 12px Consolas';g.textAlign='center';
  g.fillText(unit.id,left-(unit.id>9?14:10),top-3);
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
  if(strategy.active)baseUI.draw(markers);
  if(state.duel)duelView.draw(markers);
  if(campaign.active)campaign.draw(markers);
  if(squad.command && !baseUI.open)for(const unit of squad.selected)if(unit.order)paintRoute(unit);
  for(const unit of squad.units){
    const {button,hp,meter}=unitCards[unit.id-1];
    if(unit.alive && (squad.command || unit!==player))paintUnit(unit);
    if(state.duel)teamHUD.mark(button,teamHUD.selected(unit));
    if(button.hidden)continue;
    if(button.disabled===unit.alive)button.disabled=!unit.alive;
    const selected=String(squad.selected.has(unit));
    if(button.getAttribute('aria-pressed')!==selected)button.setAttribute('aria-pressed',selected);
    hudText(hp,unit.alive?Math.ceil(unit.hp):'OUT');
    hudMeter(meter,unit.hp/unit.maxHp);
  }
  tactics.draw(markers);
  if(airWing.active)airUI.draw(markers);
  if(state.duel && online.team)teamHUD.draw(markers);
}
