'use strict';
// The roster persists through changes of view. "player" is the current focus,
// never a copy of a vehicle or the owner of another vehicle's orders.
function resetSquad(){
  if(!squad.active)return;
  for(const unit of squad.units.slice(1)){
    scene.remove(unit.mesh);
    clearExtras(unit);
    disposeObj(unit.mesh);
  }
  squad.units.length=1;
  squad.selected.clear();
  squad.active=squad.command=false;
  player=leadUnit;
  player.order=null;
  hideSquadMarkers();
}
function deploySquad(){
  squad.active=squad.command=true;
  for(const side of [-1,1]){
    const unit=createPatrolUnit(squad.units.length+1,side*4.4,-2.5);
    if(!openPoint(unit.pos.x,unit.pos.z,TANK_R))unit.pos.set(side*3.4,0,0);
    spawnPlayer(unit);
    unit.graceT=1;
    squad.units.push(unit);
  }
  selectSquad(squad.units);
  setControlMode(true);
}
function selectSquad(units,additive=false){
  if(!squad.command)return;
  if(!additive)squad.selected.clear();
  for(const unit of units){
    if(!unit.alive)continue;
    if(additive && squad.selected.has(unit))squad.selected.delete(unit);
    else squad.selected.add(unit);
  }
  const focus=squad.selected.values().next().value;
  if(focus && focus!==player){
    player=focus;
    state.lastHit=null;
  }
  syncCommandControls();
}
function setControlMode(command){
  clearInput();
  squad.command=command;
  cameraToast.hidden=true;
  for(const unit of squad.units){
    for(const part of unit.mesh.children)if(part.userData.isMarker)part.visible=false;
  }
  setAimCursor(innerWidth/2,innerHeight/2);
  el.cross.style.display=command?'none':'block';
  if(command)resetCommandCamera();
  else resetCamera();
  syncTouchControls();
  updateHUD();
}
function takeControl(unit){
  if(!squad.active || !unit?.alive || state.mode!=='play' || state.paused)return;
  if(unit!==player)state.lastHit=null;
  player=unit;
  unit.order=null;
  unit.cd=Math.min(unit.cd,unit.cdMax*unit.cdMul);
  squad.selected.clear();
  squad.selected.add(unit);
  setControlMode(false);
}
function toggleCommand(){
  if(!squad.active || state.mode!=='play' || state.paused)return;
  if(!squad.command)setControlMode(true);
  else takeControl(squad.selected.values().next().value);
}
function loseUnit(unit){
  unit.order=null;
  squad.selected.delete(unit);
  leaveWreck({x:unit.pos.x,z:unit.pos.z,h:unit.h,scale:1});
  const next=squad.selected.values().next().value || squad.units.find(u=>u.alive);
  if(!next)return false;
  if(unit===player){
    player=next;
    state.lastHit=null;
    squad.selected.add(next);
    setControlMode(true);
  }else syncCommandControls();
  announce('UNIT '+unit.id+' LOST',squad.units.filter(u=>u.alive).length+' left in your squad');
  return true;
}

// Use simulation distances for awareness, independent of who is driving.
// A small bias toward the current contact prevents rapid target switching.
function patrolTarget(e){
  if(e.phase==='charge' || e.phase==='salvo')return e.target?.alive?e.target:player;
  let best=player,rank=Infinity;
  for(const unit of squad.units){
    if(!unit.alive)continue;
    const {x,z}=unit.pos;
    const cost=Math.hypot(e.x-x,e.z-z)+(losBlocked(e.x,e.z,x,z)?10:0)-(e.target===unit?2:0);
    if(cost<rank){rank=cost;best=unit;}
  }
  return best;
}

// Spread destinations over free ground around the click. Reuse the game's
// existing obstacle-corner detour, with no precomputed routes or formations.
function orderSquad(x,z){
  if(!squad.command || !squad.selected.size || state.mode!=='play' || state.paused)return;
  const pending=Array.from(squad.selected);
  const occupied=squad.units.filter(u=>u.alive && !squad.selected.has(u)).map(u=>u.pos);
  const slots=[];
  const edge=ARENA-TANK_R-.1;
  x=clamp(x,-edge,edge);z=clamp(z,-edge,edge);
  for(let ring=0;ring<=4 && slots.length<pending.length;ring++){
    const count=ring?ring*8:1;
    for(let j=0;j<count && slots.length<pending.length;j++){
      const a=(j%2?Math.PI:0)+Math.floor(j/2)*TAU/count;
      const spot={x:x+Math.cos(a)*ring*3.8,z:z+Math.sin(a)*ring*3.8};
      if(!openPoint(spot.x,spot.z,TANK_R+.04) ||
        occupied.some(q=>Math.hypot(spot.x-q.x,spot.z-q.z)<3.25))continue;
      slots.push(spot);occupied.push(spot);
    }
  }
  // Let trailing units take the closest free stops before the leaders.
  const distanceLeft=u=>Math.hypot(x-u.pos.x,z-u.pos.z);
  pending.sort((a,b)=>distanceLeft(b)-distanceLeft(a));
  for(const unit of pending){
    if(!slots.length)break;
    const distance=q=>Math.hypot(q.x-unit.pos.x,q.z-unit.pos.z);
    slots.sort((a,b)=>distance(a)-distance(b));
    unit.order={...slots.shift(),via:null,check:0};
  }
  commandFeedback('Moving',pending.length);
}
function haltSquad(){
  for(const unit of squad.selected)unit.order=null;
  commandFeedback('Holding',squad.selected.size);
}
// Steer around a stationary teammate or an oncoming unit at close range.
// In a head-on encounter both turn to their own right.
function approachHeading(unit,point){
  const {x,z}=unit.pos;
  const dx=point.x-x,dz=point.z-z;
  const heading=Math.atan2(dx,dz),length=Math.hypot(dx,dz);
  if(length<.1)return heading;
  const sx=dx/length,sz=dz/length;
  let nearest=Math.min(length,5.5),adjusted=heading;
  for(const other of squad.units){
    if(other===unit || !other.alive)continue;
    const ox=other.pos.x-x,oz=other.pos.z-z;
    const ahead=ox*sx+oz*sz,side=ox*sz-oz*sx;
    if(ahead<=0 || ahead>=nearest || Math.abs(side)>=2*TANK_R+.12)continue;
    if(other.order && other.vel.x*sx+other.vel.z*sz>1)continue;
    const shift=side>.05?-3.2:3.2;
    for(const offset of [shift,-shift]){
      const tx=other.pos.x+offset*sz,tz=other.pos.z-offset*sx;
      if(!openPoint(tx,tz,TANK_R))continue;
      adjusted=Math.atan2(tx-x,tz-z);
      nearest=ahead;
      break;
    }
  }
  return adjusted;
}
function driveOrder(unit,dt){
  const p=unit.pos,goal=unit.order;
  const x=p.x,z=p.z;
  let speed=0;
  if(goal){
    const remaining=Math.hypot(goal.x-x,goal.z-z);
    if(remaining<.36)unit.order=null;
    else{
      goal.check-=dt;
      if(goal.via && Math.hypot(goal.via.x-x,goal.via.z-z)<.45){
        goal.via=null;goal.check=0;
      }
      if(goal.check<=0){
        const blocked=obstacles.some(o=>o.alive && o.block && o.kind!=='wall' &&
          segmentHitsBox(x,z,goal.x,goal.z,o,TANK_R));
        goal.via=blocked?detour({x,z,scale:1},goal):null;
        goal.check=.65;
      }
      const point=goal.via || goal;
      const turn=angDiff(unit.h,approachHeading(unit,point));
      const step=dt*(state.perk==='handling'?5.6:4);
      unit.h+=clamp(turn,-step,step);
      speed=Math.min(7.4*speedBonus(),remaining*4)*Math.max(0,Math.cos(turn));
    }
  }
  unit.vel.set(Math.sin(unit.h)*speed,0,Math.cos(unit.h)*speed);
  p.addScaledVector(unit.vel,dt);
  collideCircle(p,TANK_R,false);
  unit.previousX=x;unit.previousZ=z;
}
function guardUnit(unit,dt){
  unit.graceT=Math.max(0,unit.graceT-dt);
  unit.cd=Math.max(0,unit.cd-dt);
  unit.mgT=Math.max(0,unit.mgT-dt);
  unit.mortarT=Math.max(0,unit.mortarT-dt);
  const {x,z}=unit.pos;
  let contact=null,range=20;
  for(const e of enemies){
    const distance=Math.hypot(e.x-x,e.z-z);
    if(distance<range && !losBlocked(x,z,e.x,e.z)){
      contact=e;range=distance;
    }
  }
  const heading=contact?Math.atan2(contact.x-x,contact.z-z):unit.h;
  unit.aimH=angLerp(unit.aimH,heading,dt*8);
  if(!contact || unit.cd>0 || Math.abs(angDiff(unit.aimH,heading))>.13)return;
  // Autonomous units use a slower primary attack. Full output and secondary
  // systems are reserved for the driver's unit.
  const mx=x+Math.sin(unit.aimH)*2.3,mz=z+Math.cos(unit.aimH)*2.3;
  if(losBlocked(x,z,mx,mz))return;
  unit.cd=.82*unit.cdMul;
  const power=(12+state.loadout.length*5)*unit.dmgMul;
  fireBullet(mx,mz,unit.aimH,34,power,true,{owner:unit,color:0xcfff74});
  muzzleFlash(mx,mz,unit.aimH);
  playEffect('enemy',{x,z,volume:.46,rate:1.14});
}
function separateUnit(unit,p,radius,share){
  const dx=unit.pos.x-p.x,dz=unit.pos.z-p.z;
  const d=Math.hypot(dx,dz);
  if(d>=radius)return;
  const push=(radius-d)*share;
  unit.pos.x+=push*(d>0?dx/d:1);
  unit.pos.z+=push*(d>0?dz/d:0);
  collideCircle(unit.pos,TANK_R,false);
}
function updateSquad(dt){
  const driver=squad.command?null:player;
  if(driver)updatePlayer(dt);
  for(const unit of squad.units){
    if(!unit.alive || unit===driver)continue;
    driveOrder(unit,dt);
    for(const e of enemies)separateUnit(unit,e,TANK_R*(1+e.scale),.6);
  }
  for(const unit of squad.units){
    if(!unit.alive)continue;
    for(const other of squad.units){
      if(other===unit || !other.alive)continue;
      if(unit!==driver && !unit.order && (other.order || other===driver))continue;
      separateUnit(unit,other.pos,TANK_R*2,other.order && other!==driver ? .65 : 1);
    }
    if(unit!==driver){
      unit.groundSpeed=dt?Math.hypot(unit.pos.x-unit.previousX,unit.pos.z-unit.previousZ)/dt:0;
      guardUnit(unit,dt);
      syncVehicle(unit,dt);
    }
  }
  if(!driver)updateSoundscape(dt);
}
