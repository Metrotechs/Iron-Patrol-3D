'use strict';
/* IRON PATROL — hud.js */
// ================================================================
// HUD
// ================================================================
const el={
  hp:document.getElementById('hpfill'),
  wave:document.getElementById('wavenum'),
  foes:document.getElementById('foesleft'),
  score:document.getElementById('scorenum'),
  kills:document.getElementById('killnum'),
  reload:document.getElementById('reloadfill'),
  loadout:document.getElementById('loadoutnames'),
  lblLoadout:document.getElementById('lblLoadout'),
  ann:document.getElementById('announce'),
  annT:document.getElementById('anntitle'),
  annS:document.getElementById('annsub'),
  vig:document.getElementById('vignette'),
  cross:document.getElementById('cross'),
  paused:document.getElementById('pausedTag')
};
// Avoid recreating text nodes and triggering attribute mutations for steady
// values. These reads use the DOM and inline styles, never computed layout.
function hudText(node,value){
  const text=String(value);
  if(node.textContent!==text)node.textContent=text;
}
function hudHidden(node,hidden){
  if(node.hidden!==hidden)node.hidden=hidden;
}
function hudPosition(node,x,y){
  const left=Math.round(x)+'px',top=Math.round(y)+'px';
  if(node.style.left!==left)node.style.left=left;
  if(node.style.top!==top)node.style.top=top;
}
function hudMeter(node,fraction){
  const width=Math.round(fraction*1000)/10+'%';
  if(node.style.width!==width)node.style.width=width;
}
function hudAngle(node,angle){
  const transform='translate(-50%, -50%) rotate('+Math.round(angle*1000)/1000+'rad)';
  if(node.style.transform!==transform)node.style.transform=transform;
}
function announce(t,s){
  el.annT.textContent=t; el.annS.textContent=s||'';
  el.ann.classList.remove('show');
  void el.ann.offsetWidth;
  el.ann.classList.add('show');
}
function hurtFlash(){
  el.vig.classList.remove('hurt');
  void el.vig.offsetWidth;
  el.vig.classList.add('hurt');
}
const mm=document.getElementById('minimap').getContext('2d');
// Sample motion at 15 Hz in game time. A fresh world or a change in contacts
// or pickups updates immediately, even when a restart resets the clock.
const mapSample={ground:-1,tick:-1,enemies:0,pickups:0};
function updateMinimap(){
  const tick=Math.floor(state.time*15);
  const sameItems=mapSample.ground===groundMesh.id && mapSample.enemies===enemies.length &&
    mapSample.pickups===pickups.length && mapSample.lastPickup===pickups.at(-1) &&
    mapSample.mode===cameraRig.mode && mapSample.command===squad.command && mapSample.focus===player;
  if(sameItems && mapSample.tick===tick)return;
  mapSample.tick=tick;
  // A quiet intermission may only change when a barrel disappears.
  let liveBarrels=0;
  if(!enemies.length){
    for(const o of obstacles)if(o.barrel && o.alive)liveBarrels++;
    if(!battlefields.active() && !squad.active && sameItems && mapSample.x===player.pos.x && mapSample.z===player.pos.z &&
       mapSample.h===player.h && mapSample.barrels===liveBarrels && mapSample.yaw===cameraRig.yaw)return;
  }
  mapSample.command=squad.command;mapSample.focus=player;
  mapSample.mode=cameraRig.mode;mapSample.yaw=cameraRig.yaw;
  mapSample.ground=groundMesh.id;
  mapSample.enemies=enemies.length;
  mapSample.pickups=pickups.length;
  mapSample.lastPickup=pickups.at(-1);
  mapSample.x=player.pos.x;mapSample.z=player.pos.z;
  mapSample.h=player.h;mapSample.barrels=liveBarrels;
  drawMinimap();
}
function drawMinimap(){
  const W=150, sc=W/(ARENA*2+8);
  const X=x=>(x+ARENA+4)*sc, Z=z=>(z+ARENA+4)*sc;
  mm.clearRect(0,0,W,W);
  if(squad.active)recon.drawMap(mm,X,Z,sc);
  if(strategy.active)baseUI.map(mm,X,Z,sc);
  for(const o of obstacles){
    if(!o.alive) continue;
    if(o.kind==='wall') continue;
    if(squad.active && (!o.barrel || !recon.nearby(o.x,o.z)))continue;
    mm.fillStyle = o.barrel? '#c05038' : (o.kind==='building'? '#585f6a':'#6a7078');
    mm.fillRect(X(o.x-o.hw),Z(o.z-o.hd),o.hw*2*sc,o.hd*2*sc);
  }
  if(battlefields.active())frontArt.map(mm,X,Z,sc);
  for(const p of pickups){
    if(squad.active && !p.mesh.visible)continue;
    mm.fillStyle='#57d06b';
    mm.fillRect(X(p.x)-2,Z(p.z)-2,4,4);
  }
  for(const e of enemies){
    if(squad.active && !e.mesh.visible)continue;
    mm.fillStyle=e.role==='elite'?bossAccent(e):e.role==='rival'?'#51ecff':e.heavy?'#ff4030':'#e07050';
    mm.beginPath(); mm.arc(X(e.x),Z(e.z),e.heavy?3.4:2.6,0,TAU); mm.fill();
    if(bossAttacking(e)){
      mm.strokeStyle='#fff5cb';
      mm.beginPath();mm.arc(X(e.x),Z(e.z),5.3,0,TAU);mm.stroke();
    }
  }
  if(squad.active){
    drawSquadMap(X,Z,sc);
    if(campaign.active)campaign.map(mm,X,Z);
    if(squad.command)return;
  }
  // Keep the map north-up and show the camera bearing separately from the hull.
  mm.save();
  mm.translate(X(player.pos.x),Z(player.pos.z));
  if(cameraRig.mode!=='overhead'){
    mm.save();
    mm.rotate(-cameraRig.yaw);
    mm.beginPath();
    mm.moveTo(0,0);mm.arc(0,0,16,-Math.PI/2-.62,-Math.PI/2+.62);mm.closePath();
    mm.fillStyle='rgba(164,232,255,.24)';mm.fill();
    mm.strokeStyle='rgba(164,232,255,.7)';mm.stroke();
    mm.restore();
  }
  mm.rotate(Math.PI-player.h);
  mm.fillStyle='#eef5d8';
  mm.beginPath(); mm.moveTo(0,-5); mm.lineTo(3.4,4); mm.lineTo(-3.4,4); mm.closePath(); mm.fill();
  mm.restore();
}
const entryCue=document.getElementById('entryCue');
const elitePanel=document.getElementById('elite');
const eliteName=elitePanel.querySelector('strong');
const eliteState=document.getElementById('eliteState');
const eliteHealth=document.getElementById('eliteHealth');
const perkStatus=document.getElementById('perkStatus');
const warningLayer=document.getElementById('warnings');
function bossAccent(e){
  return '#'+e.boss.accent.toString(16).padStart(6,'0');
}
function bossAttacking(e){
  return e.role==='elite' && (e.phase==='charge' || e.phase==='salvo');
}
function updateBossPanel(e){
  if(elitePanel.dataset.boss!==e.boss.id){
    elitePanel.dataset.boss=e.boss.id;
    hudText(eliteName,e.boss.name.toUpperCase());
    const accent=bossAccent(e);
    elitePanel.style.setProperty('--boss-accent',accent);
    warningLayer.style.setProperty('--boss-accent',accent);
  }
  if(elitePanel.dataset.phase!==e.phase)elitePanel.dataset.phase=e.phase;
  const action=e.phase==='charge'?e.boss.cue.toUpperCase():
    e.phase==='salvo'?'SALVO':e.phase==='recover'?'RECOVERY':'';
  hudText(eliteState,action?action+' '+Math.max(0,e.phaseT).toFixed(1):'PURSUIT');
  hudMeter(eliteHealth,e.hp/e.maxHp);
}
let cue=null;
// Size a world-space marker at the contact's depth in CSS pixels.
function contactPixels(units,depth){
  return units*camera.projectionMatrix.elements[5]*innerHeight/(2*depth);
}
function showCue(label,target,duration){
  cue={target,until:state.time+duration};
  entryCue.textContent=label;
}
function hideCue(){
  cue=null;
  hudHidden(entryCue,true);
}
function updateEncounter(){
  if(cue){
    const q=cue.target;
    if(q.dead || q.alive===false || state.time>=cue.until)hideCue();
    else if(squad.active && !recon.nearby(q.x,q.z,true))hudHidden(entryCue,true);
    else{
      const overhead=cameraRig.mode==='overhead',scale=q.scale || .55;
      const depth=projectContact(q.x,1,overhead?q.z-1.85*scale:q.z);
      hudHidden(entryCue,!depth || Math.abs(screenPos.x)>1 || Math.abs(screenPos.y)>1);
      if(!entryCue.hidden){
        const lift=overhead?0:contactPixels(1.85*scale,depth);
        hudPosition(entryCue,clamp((1+screenPos.x)*innerWidth/2,85,innerWidth-85),
          clamp((1-screenPos.y)*innerHeight/2-12-lift,38,innerHeight-10));
      }
    }
  }
  const boss=state.mode!=='perk' && enemies.find(e=>e.role==='elite' && !e.dead && (!squad.active || e.mesh.visible));
  hudHidden(elitePanel,!boss);
  if(boss)updateBossPanel(boss);
  if(touchMode)hudHidden(touchRepair,!state.reserve || (squad.command && !squad.selected.size));
  let status='';
  if(state.perk==='recovery')status=state.reserve?(touchMode?'RECOVERY · KIT READY':'RECOVERY · R TO REPAIR'):'RECOVERY · KIT EMPTY';
  else if(state.perk==='salvage')status='SALVAGE · STREAK ×'+state.streak+(state.clean?'':' · HIT');
  else if(state.perk==='handling')status='HANDLING · QUICK TURN';
  hudText(perkStatus,status);
}

// One icon per unlocked system, even on endless tiers.
const gearPaths={
  twin:'M7 3v18 M17 3v18',
  mg:'M4 20L20 4M4 10l6-6M14 20l6-6',
  heavy:'M12 2 3 7v10l9 5 9-5V7z M3 7l9 6 9-6M12 13v9',
  side:'M9 5 2 12l7 7M15 5l7 7-7 7',
  pierce:'M2 12h20M13 4l9 8-9 8M6 5v14',
  mortar:'M2 20Q12-12 22 20M15 17l7 3 1-7',
  gatling:'M5 3v18M12 3v18M19 3v18',
  quad:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  over:'M14 2 4 14h7l-1 8 10-13h-7z'
};
const gear=document.getElementById('gear');
const gearIcons=document.getElementById('gearIcons');
const tier=document.getElementById('tier');
const healthText=document.getElementById('healthText');
function latestUpgrade(){
  if(state.apTier) return 'AP-'+state.apTier+' ROUNDS';
  const last=state.loadout.at(-1);
  return ARMORY.find(w=>w.id===last)?.name || 'MAIN GUN';
}
let displayedLevel=-1;
function updateLoadout(){
  const level=state.loadout.length+state.apTier;
  if(displayedLevel!==level){
    displayedLevel=level;
    hudText(el.loadout,latestUpgrade());
    hudText(el.lblLoadout,level?'RELOAD':'MAIN GUN');
    hudText(tier,state.apTier?'AP '+state.apTier:'LV '+level);
    gearIcons.replaceChildren();
    for(const w of ARMORY){
      if(!state.loadout.includes(w.id)) continue;
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      const path=document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d',gearPaths[w.id]);
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('aria-label',w.name);
      svg.append(path);gearIcons.append(svg);
    }
  }
  const compact=level>0 && state.time>=state.rewardUntil;
  hudHidden(gear,!compact);
  hudHidden(el.loadout.parentElement,compact);
}
function showPauseDetails(){
  if(campaign.active){
    campaign.pauseDetails();
    document.getElementById('resume').focus();
    return;
  }
  if(state.duel){
    if(online.team)return teamHUD.pauseDetails();
    document.getElementById('pauseProgress').textContent='Online 1v1 · '+arenaName()+' · '+matchTime(state.time);
    document.getElementById('fullGear').textContent='COMMAND VIEW';
    document.getElementById('recentReward').textContent='Both players are paused';
    document.getElementById('pauseHit').textContent='Protect your HQ and one tank. Choose Rival to find the opposing base. Both players can resume.';
    document.getElementById('resume').focus();
    return;
  }
  document.getElementById('pauseProgress').textContent=arenaName()+' · '+seedCode(state.seed)+(rival.active?' / Skirmish '+matchTime(state.time):' / Wave '+state.wave)+' / '+state.score+' pts';
  document.getElementById('fullGear').textContent=state.loadout.length?'MAIN GUN · '+loadoutLabel():'MAIN GUN';
  document.getElementById('recentReward').textContent=[
    state.loadout.length?'Latest · '+latestUpgrade():'Stock loadout',
    state.perk?.toUpperCase(),upgradeSummary()
  ].filter(Boolean).join(' / ');
  document.getElementById('pauseHit').textContent=rival.active?
    'Keep your HQ and a tank alive. Select Redwing to find the enemy base, then select its HQ on the ground to attack.':strategy.active?
    'Protect HQ and keep a tank alive. Build on cyan ore, add a plant for power and park near Repair to restore armor.':
    hitSummary() || 'No damage taken';
  document.getElementById('resume').focus();
}

const sources={air:'Air strike',standard:'Patrol',heavy:'Heavy',rival:'Rival',elite:'Foundry King',
  hazard:'Battlefield hazard',fuel:'Fuel explosion',barrel:'Barrel explosion',self:'Own blast',blast:'Explosion'};
const compass=['North','Northeast','East','Southeast','South','Southwest','West','Northwest'];
function recordHit(source,dmg){
  const dx=(source?.x??player.pos.x)-player.pos.x;
  const dz=(source?.z??player.pos.z)-player.pos.z;
  const angle=Math.hypot(dx,dz)<.01?null:Math.atan2(dx,-dz);
  state.lastHit={kind:source?.kind || 'blast',angle,loss:Math.ceil(Math.min(player.hp,dmg)),time:state.time};
}
function hitSummary(){
  const hit=state.lastHit;
  if(!hit) return '';
  const from=hit.angle===null?'':(' · '+compass[(Math.round(hit.angle*4/Math.PI)+8)%8]);
  const name=sources[hit.kind] || bosses.find(b=>b.id===hit.kind)?.name || sources.blast;
  return 'Last hit · '+name+from+' · −'+hit.loss+' armor';
}

const nearest=document.getElementById('nearest');
const hitArc=document.getElementById('hitArc');
const edges=Array.from({length:4},()=>{
  const mark=document.createElement('div');
  mark.className='edge';mark.hidden=true;
  warningLayer.append(mark);
  return mark;
});
function updateWarnings(){
  const w=innerWidth,h=innerHeight;
  const {mode,yaw}=cameraRig;
  const hit=state.lastHit;
  hudHidden(hitArc,!hit || state.time-hit.time>.8);
  if(!hitArc.hidden){
    hitArc.classList.toggle('centered',hit.angle===null);
    hudAngle(hitArc,hit.angle===null?0:hit.angle+yaw);
    if((squad.command || mode!=='overhead') && projectContact(player.pos.x,1,player.pos.z)){
      hudPosition(hitArc,(1+screenPos.x)*w/2,(1-screenPos.y)*h/2);
    }else if(hitArc.style.left){
      hitArc.style.left=hitArc.style.top='';
    }
    const opacity=String(Math.round(clamp((.8-state.time+hit.time)*2,0,1)*100)/100);
    if(hitArc.style.opacity!==opacity)hitArc.style.opacity=opacity;
  }
  let closest=null,best=Infinity;
  const outside=[];
  if(player.alive && state.mode!=='perk') for(const e of enemies){
    if(e.dead || (squad.active && !e.mesh.visible))continue;
    const dx=e.x-player.pos.x,dz=e.z-player.pos.z,d=Math.hypot(dx,dz);
    const urgent=bossAttacking(e);
    const depth=projectContact(e.x,1,e.z);
    if(!depth){
      // Behind the lens, use a ground bearing to avoid a mirrored arrow.
      if((urgent || d<42) && d>0)outside.push({x:dx*Math.cos(yaw)-dz*Math.sin(yaw),
        y:dx*Math.sin(yaw)+dz*Math.cos(yaw),d,role:e.role,urgent});
      continue;
    }
    const x=screenPos.x*w/2, y=-screenPos.y*h/2;
    if(Math.abs(x)>w/2-14 || Math.abs(y)>h/2-14){
      if(urgent || d<42) outside.push({x,y,d,role:e.role,urgent});
    }else if(!squad.command && d<best){
      closest={x,y,scale:e.scale,depth};best=d;
    }
  }
  hudHidden(nearest,!closest);
  if(closest){
    hudPosition(nearest,w/2+closest.x,h/2+closest.y);
    const width=mode==='overhead'?h*.102*closest.scale:contactPixels(4*closest.scale,closest.depth);
    const size=Math.round(clamp(width,touchMode?30:44,180))+'px';
    if(nearest.style.width!==size)nearest.style.width=size;
  }
  // Reserve a bearing for an imminent attack before clustering nearby contacts.
  outside.sort((a,b)=>b.urgent-a.urgent || a.d-b.d);
  // Share a marker for nearby bearings. Leave room for the corner HUD.
  const shown=[];
  for(const q of outside){
    if(shown.length===edges.length) break;
    let x,y;
    if(touchMode){
      // Round off the corners occupied by thumbsticks and the mobile HUD.
      const k=1/Math.hypot(q.x/(w*.38),q.y/(h*.34));
      x=w/2+q.x*k;
      y=h/2+q.y*k;
      const gutter=Math.min(w*.32,195);
      if(y>h*.55)x=clamp(x,gutter,w-gutter);
      const inCorner=Math.abs(x-w/2)>w*.2;
      y=Math.max(y,inCorner?Math.min(125,h*.38):elitePanel.hidden?76:Math.min(146,h*.45));
      // Keep the wider attack ring clear of the touch buttons.
      if(q.urgent)y=Math.min(y,h-95);
      if(Math.abs(x-w/2)<76)y=Math.min(y,h-65);
    }else{
      const k=Math.min((w/2-25)/Math.abs(q.x),(h/2-26)/Math.abs(q.y));
      x=w/2+q.x*k; y=h/2+q.y*k;
      if(x<315 && y<190) y=190;
      if(x>w-210 && y<145) y=145;
      if(x>w-210 && y>h-200) y=h-200;
      if(x<355 && y>h-88) y=h-88;
      // The narrow desktop layout offsets the wave banner toward the score.
      const bannerX=w<=1070?w*.56:w/2;
      if(Math.abs(x-bannerX)<246)y=Math.max(y,elitePanel.hidden?112:192);
      if(Math.abs(x-w/2)<112 && y>h-82) y=h-82;
      if(squad.command && Math.abs(x-w/2)<360)y=Math.min(y,h-142);
    }
    if(shown.some(p=>Math.hypot(p.x-x,p.y-y)<44)) continue;
    const mark=edges[shown.length];
    hudHidden(mark,false);
    mark.classList.toggle('urgent',q.urgent);
    if(mark.dataset.role!==q.role)mark.dataset.role=q.role;
    hudPosition(mark,x,y);
    hudAngle(mark,Math.atan2(q.x,-q.y));
    shown.push({x,y});
  }
  for(let i=shown.length;i<edges.length;i++) hudHidden(edges[i],true);
}
const frontLabel=document.getElementById('frontLabel');
const frontNames={ashfall:'FIRE',arctic:'THIN ICE',foundry:'STEEL SPILL',port:'LIGHTNING',canyon:'ROCKSLIDE'};
function frontWarning(){
  if(!showdown.active && state.mode==='play'){
    for(const q of fronts.zones){
      if(q.age>=0 || !projectContact(q.x,.6,q.z) || Math.abs(screenPos.x)>.95 || Math.abs(screenPos.y)>.9)continue;
      hudText(frontLabel,frontNames[q.kind]+'  ·  '+Math.ceil(-q.age)+'s');
      hudPosition(frontLabel,clamp((1+screenPos.x)*innerWidth/2,72,innerWidth-72),
        clamp((1-screenPos.y)*innerHeight/2-28,36,innerHeight-40));
      hudHidden(frontLabel,false);
      return;
    }
  }
  hudHidden(frontLabel,true);
}
let armorPaint='';
function updateHUD(){
  if(squad.active){recon.update();updateCommandHUD();}
  if(campaign.active)campaign.hud();
  updateEncounter();
  updateWarnings();
  frontWarning();
  hudText(healthText,Math.ceil(player.hp));
  hudMeter(el.hp,Math.max(player.hp,0)/player.maxHp);
  const paint=player.hp>50? 'linear-gradient(90deg,#69c33f,#a4e05a)' :
    player.hp>25? 'linear-gradient(90deg,#d8b93a,#e8d35a)':'linear-gradient(90deg,#d84a3a,#e8705a)';
  if(paint!==armorPaint)el.hp.style.background=armorPaint=paint;
  hudText(el.wave,rival.active?rival.raids:campaign.dawn?campaign.counter():state.wave||1);
  hudText(el.foes,enemies.length+state.spawnQueue);
  hudText(el.score,state.score);
  hudText(el.kills,state.kills);
  hudMeter(el.reload,1-clamp(player.cd/(player.cdMax*player.cdMul),0,1));
  updateLoadout();
  el.vig.classList.toggle('low',!squad.command && player.alive&&player.hp<=30);
  updateMinimap();
}

