'use strict';
const roleColors={
  standard:ENEMY_COLS, heavy:HEAVY_COLS,
  rival:{hull:0x0aa9bd,dark:0x183b53}
};
// Only cache the render objects. Projectiles and cues can still reference a
// defeated actor, so each spawn needs its own game state and identity.
const enemyModels=[];
// Retain at most one wave's worth of spares. A new run empties the cache.
function enemyModelLimit(){return state.large?FRONTLINE_LIMIT:8;}
function takeEnemyModel(role,boss){
  const i=enemyModels.findIndex(m=>m.role===role && m.boss===boss);
  if(i>=0){
    const [m]=enemyModels.splice(i,1);
    resetTreads(m.mesh);
    m.turret.rotation.y=0;
    if(m.ring){
      m.ring.material.color.setHex(boss.accent);
      if(m.mesh.userData.frost)m.mesh.userData.frost.visible=false;
      m.ring.scale.setScalar(1);
    }
    return m;
  }
  // On a role change, evict the oldest spare before allocating a new model.
  if(enemyModels.length && enemies.length+enemyModels.length>=enemyModelLimit()){
    disposeObj(enemyModels.shift().mesh);
  }
  const elite=role==='elite',rival=role==='rival';
  const m=makeTank(boss || roleColors[role]);
  roleProfile(m,role,boss);
  if(role!=='standard'){
    const stripe=new THREE.MeshBasicMaterial({color:elite?boss.accent:rival?0xa2ffff:0xff5030});
    for(const side of [-1,1]){
      const rail=new THREE.Mesh(new THREE.BoxGeometry(.23,.08,rival?1.9:boss?.id==='foundry'?2.1:2.6),stripe);
      rail.position.set(side*1.04,.84,0);
      m.group.add(rail);
    }
  }
  let ring;
  if(elite){
    ring=new THREE.Mesh(new THREE.RingGeometry(1.65,1.78,48),
      new THREE.MeshBasicMaterial({color:boss.accent,side:THREE.DoubleSide}));
    ring.material.onBeforeCompile=shader=>landscape.drape(shader,true);
    ring.rotation.x=-Math.PI/2;
    ring.position.y=.08;
    m.group.add(ring);
    if(boss.id==='warden')buildFrostZone(m.group);
  }
  return {role,boss,mesh:m.group,turret:m.turret,ring};
}
function recycleEnemyModel(e){
  const {role,boss,mesh,turret,ring}=e;
  scene.remove(mesh);
  if(enemyModels.length<enemyModelLimit())enemyModels.push({role,boss,mesh,turret,ring});
  else disposeObj(mesh);
  e.dead=true;
  e.mesh=e.turret=e.ring=null;
}
function clearEnemyModels(){
  // A replacement encounter can open a choice before the next frame.
  // Release the camera and its input handlers along with the subject.
  showdown.reset();
  for(const e of enemies)recycleEnemyModel(e);
  while(enemyModels.length)disposeObj(enemyModels.pop().mesh);
}

function spawnEnemy(wave,role,position){
  role=role || (wave>=3 && Math.random()<.25?'heavy':'standard');
  const elite=role==='elite', rival=role==='rival', heavy=elite||role==='heavy';
  const scale=elite?1.55:heavy?1.3:rival?0.85:1;
  if(!position){
    for(let tries=0;tries<40;tries++){
      const side=rndi(0,3), a=rnd(-ARENA+5,ARENA-5), edge=(side%2?1:-1)*(ARENA-4);
      const x=side<2?a:edge, z=side<2?edge:a;
      if(squad.units.some(unit=>unit.alive && Math.hypot(x-unit.pos.x,z-unit.pos.z)<22) || !openPoint(x,z,TANK_R*scale)) continue;
      if(enemies.some(e=>Math.hypot(x-e.x,z-e.z)<TANK_R*(scale+e.scale))) continue;
      // Keep arrivals clear of the base. A ring of outposts at the extreme
      // edge must still leave room for the wave to enter.
      if(strategy.active && strategy.buildings.some(b=>b.alive &&
         Math.hypot(x-b.x,z-b.z)<(tries<30?18:b.hw+4)))continue;
      position={x,z}; break;
    }
    if(!position) return null; // retry the queued entry on a later frame
  }
  const {x,z}=position;
  const boss=elite?bossFor(wave):null;
  const {mesh,turret,ring}=takeEnemyModel(role,boss);
  // Keep late encounters finite once the player's upgrades have topped out.
  const baseHp=26+Math.min(wave,30)*5;
  const focus=strategy.active?strategy.hq:player;
  const heading=Math.atan2(focus.pos.x-x,focus.pos.z-z);
  const e={
    x,z,role,boss,scale,heavy,h:heading,aimH:heading,vel:new THREE.Vector3(),
    hp: elite?baseHp*(wave<=5?16:boss.hp) : heavy?baseHp*2.6:rival?baseHp*.85:baseHp,
    speed: rival?7.3:heavy?rnd(2.6,3.2):rnd(3.4,4.4)+Math.min(wave*.08,1),
    turn:rival?5.8:heavy?1.4:2.1,
    cd:rnd(.8,2), cdMax:heavy?1.9:rnd(1.3,2.1),
    dmg:elite?boss.damage:heavy?20:rival?8:11,
    strafe:Math.random()<.5?-1:1, strafeT:rival?0.7:rnd(1,3),
    waypoint:null, routeT:0, travelT:0, wait:0, visibleTime:0, dustT:0,
    phase:'pursuit', phaseT:0,
    mesh,turret,ring,dead:false
  };
  e.maxHp=e.hp;
  if(elite){
    e.cd=.5;
    if(boss.id==='switchback'){e.speed=6.1;e.turn=4.5;}
    if(boss.id==='warden')e.speed=2.45;
  }
  mesh.visible=!squad.active || recon.nearby(x,z,true);
  mesh.scale.setScalar(scale);
  mesh.rotation.y=heading;
  mesh.position.set(x,0,z);
  scene.add(mesh);
  enemies.push(e);
  if(mesh.visible)burst(x,z,8,0x9aa27a,3,.5,'smoke');
  return e;
}

// Shared by encounters, warnings and visibility checks. Clip in camera space
// before perspective division so contacts behind us cannot project in front.
const screenPos=new THREE.Vector3();
function projectContact(x,y,z,lift=landscape.at(x,z)){
  screenPos.set(x,y+lift,z).applyMatrix4(camera.matrixWorldInverse);
  const depth=-screenPos.z;
  if(depth<=camera.near || depth>=camera.far)return 0;
  screenPos.applyMatrix4(camera.projectionMatrix);
  return depth;
}
// A raider advances on the HQ until a defender or a structure is within
// reach. Changing the selected tank or moving the camera never diverts it.
function strategyTarget(e){
  if(e.phase==='charge' || e.phase==='salvo')return e.target?.alive?e.target:strategy.hq;
  // Guards break off pursuit and regroup when they stray too far from
  // their post. A null target means return to the post without shooting.
  const post=e.rivalOrder==='guard' && e.rally;
  if(post && Math.hypot(e.x-post.x,e.z-post.z)>23)return null;
  let best=post?null:strategy.hq,rank=Infinity,visible;
  for(const group of [squad.units,strategy.buildings]){
    for(const t of group){
      if(!t.alive)continue;
      const {x,z}=t.pos;
      const d=Math.hypot(x-e.x,z-e.z);
      if(d>=23 || (post && Math.hypot(x-post.x,z-post.z)>28))continue;
      const site=t.kind==='base' && t.progress<1;
      // Construction sites have limited sight until the rigs finish.
      if(site && !(visible??=recon.nearby(e.x,e.z,true)))continue;
      const cost=d-(t===e.target?2:0)-(t.kind==='base'?0:3)+(site?12:0);
      if(cost>=rank || losBlocked(e.x,e.z,x,z,t))continue;
      best=t;rank=cost;
    }
  }
  return best;
}

// The HQ is solid, so a route to its center could never finish. Approach
// open ground with a view of the base, even if walls enclose the HQ.
function baseApproach(e){
  const hq=strategy.hq,r=TANK_R*e.scale;
  const angle=Math.atan2(e.x-hq.x,e.z-hq.z);
  for(const radius of [11,18,22]){
    for(let i=0;i<16;i++){
      const a=angle+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/8;
      const x=hq.x+Math.sin(a)*radius,z=hq.z+Math.cos(a)*radius;
      if(!openPoint(x,z,r))continue;
      if(!strategy.buildings.some(b=>b.alive && b.progress===1 && Math.hypot(x-b.x,z-b.z)<23 &&
         !losBlocked(x,z,b.x,b.z,b)))continue;
      const path=patrolRoutes.plan(e,{x,z},r);
      if(path)return path[0];
    }
  }
  return null;
}

function updateEnemies(dt){
  const tactical=tactics.enabled();
  let index=-1;
  for(const e of enemies){
    index++;
    if(e.dead) continue;
    const target=strategy.active?strategyTarget(e):squad.active?patrolTarget(e):player;
    const returning=!target;
    if(target && !target.alive)break;
    if(e.target!==target){
      e.target=target;
      e.waypoint=null;
      e.routeT=e.visibleTime=0;
    }
    if(tactical && target)battleAI.decide(e,target.pos,index,dt);
    const goal=e.siege || (returning?e.rally:target.pos);
    const dx=goal.x-e.x, dz=goal.z-e.z;
    const dist=Math.hypot(dx,dz);
    const nx=dx/(dist||1), nz=dz/(dist||1);
    const rival=e.role==='rival', elite=e.role==='elite';
    const blocked=returning || losBlocked(e.x,e.z,goal.x,goal.z,e.siege || target);
    const atPost=returning && dist<=1.4;
    e.routeT-=dt;
    if(e.siege || e.maneuver || atPost || (!blocked && (!squad.active || dist<=23)))e.waypoint=null;
    else if(e.routeT<=0 || (e.waypoint && Math.hypot(e.waypoint.x-e.x,e.waypoint.z-e.z)<.65)){
      if(target?.kind==='base')e.waypoint=baseApproach(e);
      else e.waypoint=squad.active?patrolRoutes.waypoint(e,goal):detour(e,goal);
      e.routeT=.65;
    }
    e.strafeT-=dt;
    if(e.strafeT<=0){
      e.strafeT=rival?rnd(.7,1.1):rnd(1.5,3.5);
      if(rival || Math.random()<.5) e.strafe*=-1;
    }
    let dirX=nx,dirZ=nz;
    const regroup=e.regroupUntil>state.time;
    const waypoint=e.maneuver || e.waypoint;
    if(waypoint){
      const wx=waypoint.x-e.x,wz=waypoint.z-e.z;
      const d=Math.hypot(wx,wz)||1;
      dirX=wx/d; dirZ=wz/d;
    }else if(!regroup && e.rushUntil>state.time && dist>8){
      dirX=nx;dirZ=nz;
    }else if(!blocked && dist<9){
      dirX=-nx; dirZ=-nz;
    }else if(!blocked && dist<=16){
      dirX=-nz*e.strafe; dirZ=nx*e.strafe;
    }
    for(const o of enemies){
      if(o===e || o.dead) continue;
      const ox=e.x-o.x,oz=e.z-o.z,od=Math.hypot(ox,oz);
      if(od<TANK_R*(e.scale+o.scale) && od>.01){ dirX+=ox/od*1.2; dirZ+=oz/od*1.2; }
    }
    const escape=fronts.avoid(e);
    if(escape){dirX=escape.x;dirZ=escape.z;}
    e.wait=Math.max(0,e.wait-dt);
    const dugIn=regroup && (!waypoint || Math.hypot(e.x-waypoint.x,e.z-waypoint.z)<1.2);
    const holding=((atPost || dugIn || (e.siege && !blocked)) && !escape) || e.wait>0 || e.phase!=='pursuit';
    const turn=angDiff(e.h,Math.atan2(dirX,dirZ));
    if(!holding) e.h+=clamp(turn,-e.turn*dt,e.turn*dt);
    // A squad can circle an expanded map faster than a straggler can follow.
    // After a long approach, close the gap and taper back to normal speed
    // by the time the squad's automatic defense can engage.
    const distant=squad.active && dist>20 && !holding;
    e.travelT=distant?e.travelT+dt:0;
    const travel=e.travelT>12?Math.min(1,(e.travelT-12)/4)*Math.min(1,(dist-20)/9):0;
    const pace=(travel?lerp(e.speed,10.5,travel):e.speed)*tactics.speed(e);
    const speed=holding?0:pace*(waypoint || returning || travel?Math.max(0,Math.cos(turn)):1);
    const response=dt*(e.waypoint || rival || holding?7:3)*(fronts.ice(e.x,e.z)?.74:1);
    e.vel.x=lerp(e.vel.x,Math.sin(e.h)*speed,response);
    e.vel.z=lerp(e.vel.z,Math.cos(e.h)*speed,response);
    e.x+=e.vel.x*dt; e.z+=e.vel.z*dt;
    collideCircle(e,TANK_R*e.scale,true);

    const wantAim=returning?e.h:Math.atan2(dx,dz)+rnd(-.05,.05);
    if(e.phase!=='charge' && e.phase!=='salvo') e.aimH=angLerp(e.aimH,wantAim,dt*5);
    e.cd-=dt;
    // Use the last rendered view to give the player a moment to see each rival.
    // Cancel the camera's terrain lift for the original sight test.
    const inView=projectContact(e.mesh.position.x,1,e.mesh.position.z,cameraRig.ground)>0 &&
      Math.abs(screenPos.x)<.96 && Math.abs(screenPos.y)<.96;
    // A squad can see nearby contacts even when the commander pans away.
    const spotted=squad.active?dist<23:inView;
    e.visibleTime=spotted && !blocked?e.visibleTime+dt:0;
    const ready=!returning && !regroup && player.alive && e.wait<=0 && e.visibleTime>=.35 && dist<34 &&
      !losBlocked(e.x,e.z,goal.x,goal.z,e.siege || target);
    if(elite)eliteCycle(e,dt,ready);
    else if(ready && e.cd<=0 && Math.abs(angDiff(e.aimH,wantAim))<.5){
      e.cd=e.cdMax*rnd(.85,1.25);
      const h=e.siege?Math.atan2(dx,dz):e.aimH+rnd(-.045,.045);
      let mx=e.x+Math.sin(h)*2.4*e.scale, mz=e.z+Math.cos(h)*2.4*e.scale;
      // Start before close cover so even a thin wall absorbs the shot.
      if((strategy.active || e.siege) && losBlocked(e.x,e.z,mx,mz)){mx=e.x;mz=e.z;}
      fireBullet(mx,mz,h,24,e.dmg,false,{role:e.role});
      battleWear.fire(e);
      muzzleFlash(mx,mz,h);
      sfxEShoot(e);
    }
    if(e.mesh.visible){
      stampTracks(e,e,e.h,e.scale);
      animateTreads(e.mesh,e.vel,e.h,dt);
      emitTrail(e,e,dt,e.scale);
    }
    e.mesh.position.set(e.x,0,e.z);
    e.mesh.rotation.y=e.h;
    e.turret.rotation.y=e.aimH-e.h;
  }
}

