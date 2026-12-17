'use strict';
// Bosses share the normal navigation and visibility rules. Each fifth wave
// advances the roster. Later laps repeat the patterns at a bounded difficulty.
const bosses=[
  {id:'foundry',name:'Foundry King',cue:'Wind-up',hint:'Dodge when the red ring closes',
   hull:0xdf831f,dark:0x452633,accent:0xffbf41,windup:1.2,recovery:2.4,hp:32,damage:24,tone:1},
  {id:'switchback',name:'Switchback',cue:'Sweep',hint:'Three pink pulses sweep across your path',
   hull:0xbc3469,dark:0x442038,accent:0xff659d,windup:1,pulses:3,interval:.28,recovery:1.65,hp:30,damage:14,tone:1.34},
  {id:'warden',name:'Frost Warden',cue:'Frost',hint:'Leave the blue circle before it freezes',
   hull:0x6599af,dark:0x1c435e,accent:0x96f3ff,windup:1.75,recovery:2.35,hp:38,damage:22,tone:.78},
  {id:'tempest',name:'Tempest',cue:'Pulse',hint:'Dodge two rings of violet sparks',
   hull:0x7953b2,dark:0x302047,accent:0xcb98ff,windup:1.45,pulses:2,interval:.62,recovery:2.6,hp:42,damage:15,tone:1.16}
];
function bossFor(wave){
  return bosses[Math.max(0,Math.floor(wave/5)-1)%bosses.length];
}
const frostRadius=4.2;
function buildFrostZone(mesh){
  // The marker belongs to the pooled model, including both of its materials.
  const zone=new THREE.Group();
  zone.visible=false;
  const ice=new THREE.MeshBasicMaterial({color:0x70ebff,transparent:true,opacity:.88,depthWrite:false});
  function ring(inner,outer){
    const band=new THREE.Mesh(new THREE.RingGeometry(inner,outer,48),ice);
    band.rotation.x=-Math.PI/2;
    zone.add(band);
    return band;
  }
  ring(.94,1);
  zone.userData.countdown=ring(.95,1);
  ring(.20,.23);
  const disk=new THREE.Mesh(new THREE.RingGeometry(0,.94,48,6),
    new THREE.MeshBasicMaterial({color:0x1f91e5,transparent:true,opacity:.32,depthWrite:false}));
  disk.rotation.x=-Math.PI/2;
  zone.add(disk);
  zone.userData.disk=disk;
  ice.onBeforeCompile=disk.material.onBeforeCompile=shader=>landscape.drape(shader,true);
  mesh.userData.frost=zone;
  mesh.add(zone);
}
function updateFrostZone(e){
  const zone=e.mesh.userData.frost;
  zone.visible=e.phase==='charge';
  if(!zone.visible)return;
  // Keep the center fixed in world space even as the chassis coasts to rest.
  const dx=e.lockX-e.x,dz=e.lockZ-e.z,s=Math.sin(e.h),c=Math.cos(e.h);
  zone.position.set((dx*c-dz*s)/e.scale,.085,(dx*s+dz*c)/e.scale);
  zone.scale.setScalar(frostRadius/e.scale);
  const remaining=e.phaseT/e.boss.windup;
  zone.userData.countdown.scale.setScalar(remaining);
  zone.userData.disk.material.opacity=.23+.21*(1-remaining);
}
function bossPulse(e,step){
  const {id,accent}=e.boss;
  if(id==='warden'){
    burst(e.lockX,e.lockZ,28,accent,9,.6,'spark',1.3);
    blastLight(e.lockX,e.lockZ,7);
    sfxImpact(e.lockX,e.lockZ,true);
    for(const unit of squad.units){
      if(unit.alive && Math.hypot(unit.pos.x-e.lockX,unit.pos.z-e.lockZ)<=frostRadius &&
         !losBlocked(e.x,e.z,unit.pos.x,unit.pos.z))damagePlayer(e.dmg,{kind:id,x:e.x,z:e.z},unit);
    }
    if(strategy.active)for(const b of strategy.buildings.slice()){
      if(state.mode!=='play')break;
      const dx=Math.max(0,Math.abs(e.lockX-b.x)-b.hw);
      const dz=Math.max(0,Math.abs(e.lockZ-b.z)-b.hd);
      if(b.alive && Math.hypot(dx,dz)<=frostRadius && !losBlocked(e.x,e.z,b.x,b.z,b))strategy.hit(b,e.dmg);
    }
    return;
  }
  const count=id==='tempest'?10:1;
  const offset=id==='switchback'?(step-1)*.255*e.sweep:id==='tempest'?step*Math.PI/count:0;
  const angle=e.aimH+offset;
  for(let i=0;i<count;i++){
    const h=angle+TAU*i/count;
    let mx=e.x+Math.sin(h)*2.4*e.scale,mz=e.z+Math.cos(h)*2.4*e.scale;
    // A pulse must not appear on the far side of cover.
    if(losBlocked(e.x,e.z,mx,mz)){
      if(!strategy.active)continue;
      mx=e.x;mz=e.z;
    }
    fireBullet(mx,mz,h,count>1?13:24,e.dmg,false,
      {role:id==='foundry'?'elite':id,color:accent,size:count>1?2.35:1.85});
  }
  battleWear.fire(e);
  muzzleFlash(e.x+Math.sin(angle)*2.4*e.scale,e.z+Math.cos(angle)*2.4*e.scale,angle);
  sfxEShoot(e);
}
function eliteCycle(e,dt,ready){
  const {id,windup,recovery,accent,pulses=1,interval=0}=e.boss;
  e.phaseT-=dt;
  // Visibility gates the start, never the finish. A committed pattern keeps
  // its announced heading or ground position. Movement and cover still work.
  if(e.phase==='pursuit' && ready && e.cd<=0){
    e.phase='charge';
    e.phaseT=windup;
    const point=(e.target || player).pos;
    e.lockX=point.x;e.lockZ=point.z;
    e.aimH=Math.atan2(e.lockX-e.x,e.lockZ-e.z);
    e.sweep=e.strafe;
    e.step=0;
    sfxWarning(e);
  }else if(e.phase==='charge' && e.phaseT<=0){
    e.phase='salvo';
    e.phaseT+=(pulses-1)*interval;
  }else if(e.phase==='recover' && e.phaseT<=0){
    e.phase='pursuit';
    e.cd=.8;
  }
  if(e.phase==='salvo'){
    if(e.phaseT<=(pulses-1-e.step)*interval){
      // A command handoff must not retarget or cancel a committed pattern.
      if(player.alive && (squad.active || !losBlocked(e.x,e.z,player.pos.x,player.pos.z)))bossPulse(e,e.step);
      if(++e.step===pulses){
        e.phase='recover';
        e.phaseT=recovery;
      }
    }
  }
  if(id==='warden')updateFrostZone(e);
  const charging=e.phase==='charge';
  e.ring.material.color.setHex(charging?0xff4433:e.phase==='recover'?0x49ffee:accent);
  e.ring.scale.setScalar(charging?1+e.phaseT/windup*.78:1);
}
