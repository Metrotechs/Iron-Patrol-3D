'use strict';
/* IRON PATROL — player.js */
// ---------------- player ----------------
const patrolModels={
  patrol:{name:'Patrol',armor:100,speed:1,sight:27},
  scout:{name:'Scout',armor:75,speed:1.28,sight:35},
  guardian:{name:'Guardian',armor:155,speed:.85,sight:27}
};
function createPatrolUnit(id,x=0,z=0,modelType='patrol'){
  const model=patrolModels[modelType];
  return {
    id,modelType,hullUpgraded:false,order:null,
    pos:new THREE.Vector3(x,0,z),
    vel:new THREE.Vector3(),
    groundSpeed:0,
    h:0, aimH:0,
    hp:model.armor, maxHp:model.armor,
    cd:0, cdMax:0.26,
    alive:true,
    graceT:0,
    dustT:0,
    mesh:null,
    // armory / firepower
    dmgMul:1,        // global damage multiplier (overcharge, AP tiers)
    cdMul:1,         // global reload multiplier (<1 = faster guns)
    mgT:0,           // coax MG cooldown timer
    mortarT:0,       // mortar barrage cooldown timer
    extras:null      // group of unlocked weapon meshes on the turret
  };
}
const leadUnit=createPatrolUnit(1);
let player=leadUnit;
const squad={active:false,command:false,units:[leadUnit],selected:new Set()};
function spawnPlayer(unit=player){
  const m=makeTank(PLAYER_COLS);
  unit.mesh=m.group;
  unit.turretMesh=m.turret;
  unit.mesh.position.copy(unit.pos);
  scene.add(unit.mesh);
  identifyPlayer(m);
}

function speedBonus(unit=player){
  return patrolModels[unit.modelType].speed*campaign.loadout.speed*(1+.10*perkLevels.turbo+(activeBoost?.id==='sprint' ? .15 : 0));
}

// ================================================================
// PLAYER UPDATE
// ================================================================
function updatePlayer(dt){
  if(!player.alive) return;
  driveStick.update(dt);aimStick.update(dt);
  // driving
  let turn=(keys.KeyA||keys.ArrowLeft?1:0)+(keys.KeyD||keys.ArrowRight?-1:0);
  let thr=(keys.KeyW||keys.ArrowUp?1:0)+(keys.KeyS||keys.ArrowDown?-1:0);
  const handling=state.perk==='handling'?1+.4*Math.max(0,1-player.vel.length()/5):1;
  if(driveStick.power){
    // Steer toward the thumb at the normal turn rate. Reverse for a sharp
    // change of direction instead of waiting for a complete turn.
    // Chase tracks the hull, so up means forward even while the view catches up.
    const heading=cameraRig.mode==='chase' ? player.h+Math.PI+driveStick.angle :
      cameraRig.yaw+driveStick.angle;
    let delta=angDiff(player.h,heading);
    const reverse=Math.abs(delta)>Math.PI*.58;
    if(reverse)delta=angDiff(player.h,heading+Math.PI);
    const step=2.4*handling*dt;
    turn=stickTurn(delta,step);
    thr=driveStick.power*Math.max(0,Math.cos(delta))*(reverse?-1:1);
  }
  player.h+=turn*2.4*handling*dt;
  const fx=Math.sin(player.h), fz=Math.cos(player.h);
  const boost=speedBonus()*tactics.speed(player);
  const accel=(thr>0?14:(thr<0?8:0))*boost;
  player.vel.x+=fx*accel*thr*dt;
  player.vel.z+=fz*accel*thr*dt;
  // friction
  const fr=Math.pow(fronts.ice(player.pos.x,player.pos.z)?.32:.2,dt);
  player.vel.x*=fr; player.vel.z*=fr;
  // clamp speed
  const sp=Math.hypot(player.vel.x,player.vel.z);
  const maxS=8.2*boost;
  if(sp>maxS){ player.vel.x*=maxS/sp; player.vel.z*=maxS/sp; }
  const fromX=player.pos.x,fromZ=player.pos.z;
  player.pos.x+=player.vel.x*dt;
  player.pos.z+=player.vel.z*dt;
  collideCircle(player.pos,TANK_R,false);
  // separation from enemies
  for(const e of enemies){
    const dx=player.pos.x-e.x, dz=player.pos.z-e.z;
    const d=Math.hypot(dx,dz), min=TANK_R+TANK_R*e.scale;
    if(d<min&&d>0.001){ player.pos.x+=dx/d*(min-d)*0.6; player.pos.z+=dz/d*(min-d)*0.6; collideCircle(player.pos,TANK_R,false); }
  }
  // Only real movement counts for Momentum, including when sliding along cover.
  player.groundSpeed=dt>0?Math.hypot(player.pos.x-fromX,player.pos.z-fromZ)/dt:0;
  player.graceT=Math.max(0,player.graceT-dt);

  // turret aim
  computeAim();
  const want=Math.atan2(aimPoint.x-player.pos.x, aimPoint.z-player.pos.z);
  // A short drag gives fine aim. Retain the original mouse response.
  const rate=aimStick.profile.filter;
  const response=aimStick.power && rate ? 1-Math.exp(-dt*(rate*.35+8*aimStick.power)) : dt*14;
  player.aimH=angLerp(player.aimH,want,response);

  // fire — main gun + unlocked armory systems
  const veteran=player.crew>=3?.85:1;
  const trig=firing||keys.Space||(aimStick.trigger && Math.abs(angDiff(player.aimH,want))<.2);
  // Preserve the fraction of a frame past each deadline during continuous
  // fire. Never bank unused time while idle or emit a burst after a stall.
  const tick=t=>t>0 && trig ? t-dt : Math.max(0,t-dt);
  player.cd=tick(player.cd);
  player.mgT=tick(player.mgT);
  player.mortarT=tick(player.mortarT);
  const hasW=id=>state.loadout.indexOf(id)>=0;
  const h=player.aimH;
  if(trig && player.cd<=0){
    player.cd=Math.max(0,player.cd+player.cdMax*player.cdMul*veteran);
    const fX=Math.sin(h), fZ=Math.cos(h);
    const rX=Math.sin(h+Math.PI/2), rZ=Math.cos(h+Math.PI/2);
    const heavy=hasW('heavy');
    const shellDmg=12*player.dmgMul*(heavy?1.8:1);
    // main cannon: 1 shell by default, twin/quad adds parallel barrels
    let offs=[0];
    if(hasW('twin')) offs=[-0.34,0.34];
    if(hasW('quad')) offs=[-0.34,-0.68,0.34,0.68];
    const pierce=hasW('pierce')?3:0;
    for(const off of offs){
      fireBullet(player.pos.x+fX*2.3+rX*off, player.pos.z+fZ*2.3+rZ*off, h+rnd(-0.02,0.02), 34, shellDmg, true,
        {size:heavy?1.5:1, pierce});
    }
    // side blasters: angled shots flanking the main gun
    if(hasW('side')){
      for(const s of [-1,1]){
        const a=h+s*0.3+rnd(-0.03,0.03);
        fireBullet(player.pos.x+fX*2.0+rX*0.85*s, player.pos.z+fZ*2.0+rZ*0.85*s, a, 30, shellDmg*0.7, true, {size:0.85});
      }
    }
    const mx=player.pos.x+fX*2.3, mz=player.pos.z+fZ*2.3;
    battleWear.fire(player);
    muzzleFlash(mx,mz,h);
    burst(mx, mz, 2, 0x8a8f96, 2, 0.5, 'smoke', 0.7);
    sfxShoot();
    if(heavy) state.shake=Math.min(state.shake+0.1,1.2);
    // recoil nudge
    player.vel.x-=Math.sin(player.aimH)*0.6;
    player.vel.z-=Math.cos(player.aimH)*0.6;
  }
  // coax MG: rapid tracer fire on its own timer
  if(hasW('mg') && trig && player.mgT<=0){
    const gat=hasW('gatling');
    player.mgT=Math.max(0,player.mgT+(gat?0.06:0.1)*player.cdMul);
    const fX=Math.sin(h), fZ=Math.cos(h);
    const rX=Math.sin(h+Math.PI/2), rZ=Math.cos(h+Math.PI/2);
    fireBullet(player.pos.x+fX*1.9-rX*0.75, player.pos.z+fZ*1.9-rZ*0.75,
      h+rnd(-0.05,0.05), 30, (gat?5:2)*player.dmgMul, true, {size:0.6, color:gat?0xfff2b0:0xffe9a0});
    sfxMG(gat);
  }
  // mortar barrage: lobbed HE shells that blast everything nearby
  if(hasW('mortar') && trig && player.mortarT<=0){
    player.mortarT=Math.max(0,player.mortarT+2.5*player.cdMul);
    const a=h+rnd(-0.04,0.04);
    fireBullet(player.pos.x+Math.sin(a)*2.2, player.pos.z+Math.cos(a)*2.2, a, 16, 30*player.dmgMul, true,
      {size:2.1, ttl:3.0, color:0xffb347, mortar:true});
    sfxMortar();
  }

  syncVehicle(player,dt);
  updateSoundscape(dt);
}

function syncVehicle(unit,dt){
  // Tracks and displaced material
  stampTracks(unit,unit.pos,unit.h,1);
  animateTreads(unit.mesh,unit.vel,unit.h,dt);
  emitTrail(unit,unit.pos,dt,1);

  // sync mesh
  unit.mesh.position.set(unit.pos.x,0,unit.pos.z);
  unit.mesh.rotation.y=unit.h;
  unit.turretMesh.rotation.y=unit.aimH-unit.h;

}

