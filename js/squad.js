'use strict';
// The roster persists through changes of view. "player" is the current focus,
// never a copy of a vehicle or the owner of another vehicle's orders.
function releaseUnit(unit){
  if(unit.aa)airWing.disarm(unit);
  scene.remove(unit.mesh);
  clearExtras(unit);
  disposePatrolModel(unit);
  // The original lead record is reused when the next run starts. Its old
  // model is gone if the factory has already filled slot one.
  if(unit===leadUnit)unit.mesh=unit.turretMesh=null;
}
function resetSquad(){
  if(!squad.active)return;
  for(const unit of squad.units)if(unit!==leadUnit)releaseUnit(unit);
  squad.units.length=1;
  squad.units[0]=leadUnit;
  leadUnit.hullUpgraded=false;
  squad.selected.clear();
  squad.active=squad.command=false;
  player=leadUnit;
  player.order=player.assault=null;
  hideSquadMarkers();
}
function deploySquad(){
  squad.active=squad.command=true;
  squad.formation='line';
  const south=state.large && (campaign.dawn || skirmishChosen());
  const slots=state.large?[[0,0],[-5,0],[5,0],[0,-5],[-5,-5],[5,-5]]:
    [[0,0],[-4.4,-2.5],[4.4,-2.5]];
  for(const [x,z] of slots.slice(1)){
    const unit=createPatrolUnit(squad.units.length+1,x,z);
    if(!state.large && !openPoint(x,z,TANK_R))unit.pos.set(Math.sign(x)*3.4,0,0);
    spawnPlayer(unit);
    unit.graceT=1;
    squad.units.push(unit);
  }
  if(south)for(const unit of squad.units){
    unit.pos.z+=86;
    unit.mesh.position.copy(unit.pos);
    unit.mesh.rotation.y=unit.h=unit.aimH=Math.PI;
  }
  selectSquad(squad.units);
  setControlMode(true);
}
function applyHullResearch(unit){
  if(!strategy.active || !unit.alive || unit.hullUpgraded || !industry.has('armor'))return;
  unit.hullUpgraded=true;
  unit.hp+=20;
  unit.maxHp+=20;
}
function reinforceSquad(kind,x,z){
  if(!strategy.active || !squad.active || state.mode!=='play' || state.paused ||
     !Object.hasOwn(patrolModels,kind) || !Number.isFinite(x) || !Number.isFinite(z) ||
     !openPoint(x,z,TANK_R))return null;
  const previous=squad.units.find(u=>!u.alive);
  const id=previous?previous.id:squad.units.length+1;
  if(id>SQUAD_LIMIT)return null;
  const unit=createPatrolUnit(id,x,z,kind);
  unit.maxHp+=15*perkLevels.plating+campaign.loadout.hp;
  unit.hp=unit.maxHp;
  applyHullResearch(unit);
  // Keep earned team upgrades. Do not copy damage, cooldowns or orders.
  unit.dmgMul=player.dmgMul;
  unit.cdMul=player.cdMul;
  unit.graceT=1;
  spawnPlayer(unit);
  fitPatrolModel(unit);
  for(const child of unit.mesh.children)if(child.userData.isMarker)child.visible=false;
  for(const key of state.loadout)addLoadoutVisual(key,unit);
  if(state.apTier)updateAPCrate(unit);
  if(previous)releaseUnit(previous);
  squad.units[id-1]=unit;
  syncCommandControls();
  return unit;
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
  if(state.duel)return;
  if(!squad.active || !unit?.alive || state.mode!=='play' || state.paused)return;
  if(unit!==player)state.lastHit=null;
  player=unit;
  unit.order=unit.assault=unit.task=unit.focus=null;
  unit.silent=false;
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
  unit.order=unit.assault=unit.task=unit.focus=null;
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
    const lower=Math.hypot(e.x-x,e.z-z)-(e.target===unit?2:0);
    if(lower>=rank)continue;
    const cost=lower+(losBlocked(e.x,e.z,x,z)?10:0);
    if(cost<rank){rank=cost;best=unit;}
  }
  return best;
}

function setFormation(name){
  if(!squad.command || !(formationNames.includes(name) || (name==='ring' && tactics.enabled())))return;
  squad.formation=name;
  syncCommandControls();
}

// Keep the footprint compact for large selections. Additional ranks of
// six trail the lead rank, or form parallel files in column formation.
function formationOffset(i,n,name){
  if(name==='ring'){
    const angle=i*TAU/n,r=n===1?0:Math.max(5,n*.68);
    return {side:r*Math.sin(angle),forward:r*Math.cos(angle)};
  }
  const ranks=Math.ceil(n/6),rank=Math.floor(i/6);
  const width=Math.min(6,n-rank*6),file=i%6-(width-1)/2;
  const row=(ranks-1)/2-rank;
  if(name==='column')return {side:row*4.4,forward:file*3.9};
  if(name==='wedge'){
    if(n===2)return {side:file*3.9*.78,forward:file*3.9*.78};
    // Use the same V for a short final rank, keeping the center clear.
    const lead=n<=6?Math.floor(n*n/4)/n:1.5;
    return {side:file*3.9,forward:row*5.6+(lead-Math.abs(file))*3.6};
  }
  return {side:file*3.9,forward:row*4.4};
}

// Translate the entire rank inside the perimeter before looking for spaces
// around cover. A click in a corner can put half a column outside the map.
function formationPattern(n,x,z,heading,shape){
  const sx=Math.sin(heading),sz=Math.cos(heading);
  const slots=Array.from({length:n},(_,i)=>{
    const {side,forward}=formationOffset(i,n,shape);
    return {x:x+side*sz+forward*sx,z:z-side*sx+forward*sz};
  });
  if(state.large){
    const edge=ARENA-TANK_R-.1;
    for(const axis of ['x','z']){
      const values=slots.map(p=>p[axis]);
      const shift=clamp(0,-edge-Math.min(...values),edge-Math.max(...values));
      for(const p of slots)p[axis]+=shift;
    }
  }
  return slots;
}

// Resolve all slots together to preserve the formation beside a wall.
function formationSlots(units,x,z){
  const n=units.length;
  const dx=x-units.reduce((s,u)=>s+u.pos.x,0)/n;
  const dz=z-units.reduce((s,u)=>s+u.pos.z,0)/n;
  const heading=Math.hypot(dx,dz)>.1?Math.atan2(dx,dz):units[0].h;
  const slots=formationPattern(n,x,z,heading,squad.formation);
  const occupied=squad.units.filter(u=>u.alive && !squad.selected.has(u)).map(u=>u.order || u.pos);
  const fits=p=>openPoint(p.x,p.z,TANK_R+.055) &&
    occupied.every(o=>Math.hypot(o.x-p.x,o.z-p.z)>3.25);
  function nearest(group,limit){
    if(group.every(fits))return group;
    for(let step=1;step<=limit;step++){
      const radius=step*.8;
      for(let j=0;j<step*8;j++){
        const a=heading+j*TAU/(step*8),ox=Math.sin(a)*radius,oz=Math.cos(a)*radius;
        const moved=group.map(p=>({x:p.x+ox,z:p.z+oz}));
        if(moved.every(fits))return moved;
      }
    }
    return null;
  }
  const group=nearest(slots,6);
  if(group)return group;
  // Tight spaces: fit individual positions on nearby free ground.
  const result=[];
  for(const slot of slots){
    const free=nearest([slot],18);
    if(!free)return null;
    result.push(free[0]);occupied.push(free[0]);
  }
  return result;
}

// Minimum-cost assignment in O(n³) using the Hungarian algorithm.
// Row and column zero are the sentinel for each new augmenting path.
// The same squared-distance cost discourages crossing both in solo and 1v1.
function assignSlots(units,slots){
  const n=units.length,match=new Int32Array(n+1),prev=new Int32Array(n+1);
  const u=new Float64Array(n+1),v=new Float64Array(n+1);
  const used=new Uint8Array(n+1),slack=new Float64Array(n+1);
  for(let i=1;i<=n;i++){
    match[0]=i;
    let j=0;
    used.fill(0);
    slack.fill(Infinity);
    do{
      used[j]=1;
      const row=match[j],tank=units[row-1],p=tank.pos || tank;
      let delta=Infinity,next=0;
      for(let k=1;k<=n;k++){
        if(used[k])continue;
        const q=slots[k-1];
        const cost=(q.x-p.x)**2+(q.z-p.z)**2-u[row]-v[k];
        if(cost<slack[k]){slack[k]=cost;prev[k]=j;}
        if(slack[k]<delta){delta=slack[k];next=k;}
      }
      for(let k=0;k<=n;k++){
        if(used[k]){u[match[k]]+=delta;v[k]-=delta;}
        else slack[k]-=delta;
      }
      j=next;
    }while(match[j]);
    do{
      match[j]=match[prev[j]];
      j=prev[j];
    }while(j);
  }
  const goals=new Array(n);
  for(let j=1;j<=n;j++)goals[match[j]-1]=slots[j-1];
  return goals;
}
function orderSquad(x,z){
  if(!Number.isFinite(x) || !Number.isFinite(z))return false;
  if(!squad.command || !squad.selected.size || state.mode!=='play' || state.paused)return;
  const cover=fronts.target(x,z);
  if(cover)return orderAssault(cover);
  if(rival.active){
    const site=rival.buildings.find(b=>b.known && Math.abs(b.x-x)<=b.hw && Math.abs(b.z-z)<=b.hd);
    if(site)return orderAssault(site);
  }
  if(state.duel)return online.units({op:'move',x:clamp(x,-ARENA,ARENA),z:clamp(z,-ARENA,ARENA),formation:squad.formation},'Moving');
  const units=Array.from(squad.selected);
  const edge=ARENA-TANK_R-.1;
  const slots=formationSlots(units,clamp(x,-edge,edge),clamp(z,-edge,edge));
  if(!routeSquad(units,slots))return false;
  if(squad.formation==='ring'){
    const cx=slots.reduce((s,p)=>s+p.x,0)/units.length,cz=slots.reduce((s,p)=>s+p.z,0)/units.length;
    for(const u of units)u.task={op:'ring',h:Math.atan2(u.order.x-cx,u.order.z-cz)};
  }
  return true;
}
// Stop on open ground facing the structure. Coming from different sides of
// cover, each tank needs a clear view and its own parking space.
function orderAssault(site){
  const breach=site?.breakable;
  if(!site?.alive || (!breach && (!rival.active || !site.known || !rival.buildings.includes(site))) ||
     !squad.command || !squad.selected.size || state.mode!=='play' || state.paused)return false;
  if(state.duel && breach)return online.units({op:'breach',target:site.index},'Breaking cover');
  if(state.duel)return online.units({op:'attack',target:site.id},'Attacking '+strategy.plans[site.type].name);
  const units=Array.from(squad.selected);
  const occupied=squad.units.filter(u=>u.alive && !squad.selected.has(u)).map(u=>u.order || u.pos);
  const slots=[];
  const centerX=units.reduce((sum,u)=>sum+u.pos.x,0)/units.length;
  const centerZ=units.reduce((sum,u)=>sum+u.pos.z,0)/units.length;
  const bearing=Math.atan2(centerX-site.x,centerZ-site.z);
  const samples=state.large?64:32;
  for(let i=0;i<samples;i++){
    const angle=bearing+Math.ceil(i/2)*(i%2?1:-1)*TAU/samples;
    for(const r of [15,11,19,7]){
      const x=site.x+Math.sin(angle)*r,z=site.z+Math.cos(angle)*r;
      if(!openPoint(x,z,TANK_R+.1) || occupied.some(p=>Math.hypot(p.x-x,p.z-z)<3.6) ||
         losBlocked(x,z,site.x,site.z,site))continue;
      const slot={x,z};
      slots.push(slot);occupied.push(slot);
      if(slots.length===units.length)return routeSquad(units,slots,site);
      break;
    }
  }
  commandFeedback('No approach',units.length);
  return false;
}
function moveOrder(goal,route,version){
  return {x:goal.x,z:goal.z,route,version,check:.32,best:Infinity,stalled:0,retries:0};
}
function routeSquad(units,slots,site=null){
  const goals=slots && assignSlots(units,slots);
  const paths=goals && units.map((u,i)=>patrolRoutes.plan(u.pos,goals[i]));
  if(!paths || paths.some(p=>!p)){
    commandFeedback('No route',units.length);
    return false;
  }
  const version=patrolRoutes.version();
  for(const [i,unit] of units.entries()){
    unit.assault=site;
    unit.task=null;
    if(site){unit.silent=false;unit.focus=null;}
    unit.order=moveOrder(goals[i],paths[i],version);
  }
  commandFeedback(site?.breakable?'Breaking cover':site?'Attacking '+strategy.plans[site.type].name:'Moving',units.length);
  return true;
}
function haltSquad(){
  if(state.duel)return online.units({op:'hold'},'Holding');
  tactics.cancel();
  for(const unit of squad.selected)unit.order=unit.assault=unit.task=unit.focus=null;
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
    if(other===unit || !other.alive || (unit.order.bypass && !other.order))continue;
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
function nextPoint(unit,goal,dt){
  const p=unit.pos,route=goal.route;
  if(Math.hypot(goal.x-p.x,goal.z-p.z)<.34){
    unit.order=null;
    return null;
  }
  const distance=Math.hypot(route[0].x-p.x,route[0].z-p.z);
  goal.check-=dt;
  if(route.length>1 && (distance<.44 || (!goal.bypass && (distance<2.2 || goal.check<=0) &&
    patrolRoutes.visible(p,route[1],TANK_R+.02))))route.shift();
  if(goal.check>0)return route[0];
  goal.check=.32;
  const version=patrolRoutes.version();
  // Count travel remaining along the full path. A tiny loop between two
  // replanned corners must not repeatedly reset the progress watchdog.
  let left=0,from=p;
  for(const q of route){left+=Math.hypot(q.x-from.x,q.z-from.z);from=q;}
  if(left<goal.best-.2){
    goal.best=left;
    goal.stalled=0;
  }else goal.stalled++;
  const stuck=goal.stalled>=4;
  if(!stuck && goal.version===version && patrolRoutes.visible(p,route[0],TANK_R))return route[0];
  const parked=[];
  if(stuck){
    goal.retries++;
    goal.best=Infinity;
    goal.stalled=0;
  }
  if(stuck || goal.bypass){
    for(const other of squad.units){
      if(other.alive && unit!==other && (!other.order || goal.retries>1)){
        parked.push({x:other.pos.x,z:other.pos.z,hw:TANK_R,hd:TANK_R});
      }
    }
  }
  let updated=null;
  if(goal.retries<=3 && openPoint(goal.x,goal.z,TANK_R)){
    updated=patrolRoutes.plan(p,goal,TANK_R,parked);
    if(!updated && strategy.active && stuck && parked.length){
      // A unit touching both cover and a parked teammate can be inside
      // both planning margins. Reverse into the open before detouring.
      const dx=p.x>goal.x?3.25:-3.25,dz=p.z>goal.z?3.25:-3.25;
      for(const [x,z] of [[dx,0],[0,dz],[-dx,0],[0,-dz]]){
        const q={x:p.x+x,z:p.z+z};
        if(!openPoint(q.x,q.z,TANK_R) || !patrolRoutes.visible(p,q,TANK_R) ||
           !patrolRoutes.visible(p,q,TANK_R,parked))continue;
        const path=patrolRoutes.plan(q,goal,TANK_R,parked);
        if(path)updated=[q,...path];
        break;
      }
    }
    goal.bypass=!!updated && parked.length>0;
    // A moving teammate may temporarily seal a narrow entrance.
    if(!updated && parked.length)updated=patrolRoutes.plan(p,goal);
  }
  if(!updated){
    unit.order=unit.assault=unit.task=null;
    if(squad.command)commandFeedback('Route blocked',1);
    return null;
  }
  goal.route=updated;goal.version=version;
  return updated[0];
}
function driveOrder(unit,dt){
  const p=unit.pos,goal=unit.order;
  const x=p.x,z=p.z;
  let speed=0;
  const point=goal && nextPoint(unit,goal,dt);
  if(point){
    const turn=angDiff(unit.h,approachHeading(unit,point));
    const step=dt*(state.perk==='handling'?5.6:4)*(fronts.ice(x,z)?.78:1);
    unit.h+=clamp(turn,-step,step);
    const remaining=Math.hypot(point.x-x,point.z-z);
    speed=Math.min(7.4*speedBonus(unit)*tactics.speed(unit),remaining*5)*Math.max(0,Math.cos(turn));
  }
  unit.vel.set(Math.sin(unit.h)*speed,0,Math.cos(unit.h)*speed);
  p.addScaledVector(unit.vel,dt);
  collideCircle(p,TANK_R,false);
  unit.previousX=x;unit.previousZ=z;
}
function rivalInRange(x,z,range,source=null){
  let nearest=null;
  for(const b of rival.buildings){
    const distance=Math.hypot(b.x-x,b.z-z);
    if(b.alive && distance<range && !losBlocked(x,z,b.x,b.z,b,source)){
      nearest=b;
      range=distance;
    }
  }
  return nearest;
}
function guardUnit(unit,dt){
  unit.graceT=Math.max(0,unit.graceT-dt);
  unit.cd=Math.max(0,unit.cd-dt);
  unit.mgT=Math.max(0,unit.mgT-dt);
  unit.mortarT=Math.max(0,unit.mortarT-dt);
  const {x,z}=unit.pos;
  if(unit.silent)return;
  if(unit.focus?.dead)unit.focus=null;
  let contact=null,range=20;
  for(const e of enemies){
    const distance=Math.hypot(e.x-x,e.z-z);
    if(distance<range && !losBlocked(x,z,e.x,e.z)){
      contact=e;range=distance;
    }
  }
  if(rival.active || unit.assault){
    const b=unit.assault;
    if(b?.alive && Math.hypot(b.x-x,b.z-z)<20 && !losBlocked(x,z,b.x,b.z,b))contact=b;
    else if(!contact)contact=rivalInRange(x,z,range);
    if(b && !b.alive)unit.assault=null;
  }
  const focus=unit.focus;
  if(focus && Math.hypot(focus.x-x,focus.z-z)<20 && !losBlocked(x,z,focus.x,focus.z))contact=focus;
  const heading=contact?Math.atan2(contact.x-x,contact.z-z):unit.h;
  unit.aimH=angLerp(unit.aimH,heading,dt*8);
  if(!contact || unit.cd>0 || Math.abs(angDiff(unit.aimH,heading))>.13)return;
  // Autonomous units use a slower primary attack. Full output and secondary
  // systems are reserved for the driver's unit.
  const mx=x+Math.sin(unit.aimH)*2.3,mz=z+Math.cos(unit.aimH)*2.3;
  if(losBlocked(x,z,mx,mz,contact))return;
  unit.cd=.82*unit.cdMul*(unit.crew>=3?.85:1);
  const power=(12+state.loadout.length*5)*unit.dmgMul;
  fireBullet(mx,mz,unit.aimH,34,power,true,{owner:unit,color:0xcfff74});
  battleWear.fire(unit);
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
    if(unit.task)tactics.step(unit,dt);
    driveOrder(unit,dt);
    for(const e of enemies)separateUnit(unit,e,TANK_R*(1+e.scale),.6);
  }
  for(const unit of squad.units){
    if(!unit.alive)continue;
    updateMender(unit,dt,state.time);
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
