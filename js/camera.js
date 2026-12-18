'use strict';
/* IRON PATROL — gameplay cameras. The menu has its own independent preview. */
// Orbit relative to the player, not the turret. Angles are measured from +Z.
// 'ahead' shifts the focus forward along the view without moving the eye.
const cameraViews={
  overhead:{arm:CAM_OFF.z,height:CAM_OFF.y,focus:0,ahead:0,fov:50,lag:1},
  action:  {arm:10,height:22,focus:.55,ahead:1.45,fov:52,lag:.65},
  chase:   {arm:9.4,height:6.6,focus:.85,ahead:3.8,fov:57,lag:.18},
  trackside:{arm:8.5,height:3.15,focus:1.04,ahead:.38,fov:48,lag:.24}
};
const cameraModes=Object.keys(cameraViews);
const cameraRig={mode:'overhead',yaw:0,blend:1,lift:0,ground:0,pace:0};
const shot={...cameraViews.overhead},fromShot={};
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const viewPickers=document.querySelectorAll('[data-camera]');
const cameraToast=document.getElementById('cameraToast');
let viewTimer;

function initCamera(){
  const saved=readSave('camera').mode;
  if(cameraModes.includes(saved))cameraRig.mode=saved;
  for(const select of viewPickers){
    select.value=cameraRig.mode;
    select.addEventListener('change',()=>setCameraMode(select.value));
  }
  document.getElementById('touchCamera').addEventListener('click',cycleCamera);
}
function setCameraMode(mode){
  if(!cameraModes.includes(mode) || mode===cameraRig.mode)return;
  for(const select of viewPickers)select.value=mode;
  writeSave('camera',{mode});
  cameraRig.mode=mode;
  if(state.mode!=='play')return;
  if(state.paused || settings.reducedShake || reducedMotion.matches){
    resetCamera();
    if(state.paused)wakeGame();
  }else{
    Object.assign(fromShot,shot,{yaw:cameraRig.yaw,targetYaw:cameraRig.yaw});
    cameraRig.blend=0;
    cameraMarkers();
  }
}
function cycleCamera(){
  if(state.mode!=='play' || state.paused)return;
  setCameraMode(cameraModes[(cameraModes.indexOf(cameraRig.mode)+1)%cameraModes.length]);
  cameraToast.textContent=viewPickers[0].selectedOptions[0].textContent+' view';
  cameraToast.hidden=false;
  clearTimeout(viewTimer);
  viewTimer=setTimeout(()=>{cameraToast.hidden=true;},1200);
}
function cameraMarkers(){
  // The hull is easy to see at close range. Keep the chevron out of the shot.
  const show=!squad.command && (cameraRig.mode==='action' || cameraRig.mode==='overhead');
  for(const part of player.mesh.children)if(part.userData.isMarker)part.visible=show;
}
function resetCamera(){
  cameraToast.hidden=true;
  cameraMarkers();
  camTarget.copy(player.pos);
  cameraRig.lift=0;
  cameraRig.blend=1;
  updateCamera(0,true);
}

// Check the boom against nearby obstacle footprints. Raise the eye along
// an arc around the tank so even a tall roof directly behind it stays clear
// without zooming way out. The original high view never needs this check.
function cameraClearance(x,z,distance,pitch){
  const slope=Math.tan(pitch);
  let angle=pitch;
  for(const o of obstacles){
    if(!o.alive || o.barrel)continue;
    const dx=o.x-player.pos.x,dz=o.z-player.pos.z;
    const top=o.h+(o.kind==='building'?1.05:.65)-.8;
    // Beyond this distance the sight line is already above the roof.
    const reach=Math.min(distance+1,top/slope+.3);
    if(Math.abs(dx)>o.hw+reach+2 || Math.abs(dz)>o.hd+reach+2)continue;
    // Probe along the boom, widening the margin farther from the pivot.
    // Full clearance over the footprint, gradual lift alongside a corner.
    for(let t=.25;t<=reach;t+=.25){
      const gap=Math.max(Math.abs(dx-x*t)-o.hw,Math.abs(dz-z*t)-o.hd);
      const margin=Math.min(1.6,.72+.24*t);
      if(gap>=.42+margin)continue;
      const weight=clamp(1-(gap-.42)/margin,0,1)*Math.min(1,distance+1-t);
      const required=Math.atan2(top,t);
      if(required<=angle)break;
      angle=Math.max(angle,lerp(pitch,required,weight));
    }
  }
  return angle;
}

function updateCamera(dt,snap=false){
  if(squad.command)return updateCommandCamera(dt,snap);
  const rig=cameraRig,view=cameraViews[rig.mode],p=player.pos;
  const track=rig.mode==='trackside',chase=rig.mode==='chase';
  const still=settings.reducedShake || reducedMotion.matches;
  const travel=track && !still ? clamp(player.vel.length()/8.2,0,1) : 0;
  const ease=1-Math.exp(-3.7*dt);
  rig.pace=snap || still ? travel : lerp(rig.pace,travel,ease);
  camTarget.lerp(p,1-Math.exp(-(track && !still?5.4:6.91)*dt));
  const yaw=chase?player.h+Math.PI:track?.69-.22*rig.pace:0;

  // Pull back gently at speed so the tank and the next patch of road fit.
  // All motion falls back to a fixed lens when reduced motion is enabled.
  let blend=1;
  if(rig.blend<1){
    rig.blend=Math.min(1,rig.blend+dt/.46);
    blend=rig.blend*rig.blend*(3-2*rig.blend);
    fromShot.targetYaw+=angDiff(fromShot.targetYaw,yaw);
    rig.yaw=lerp(fromShot.yaw,fromShot.targetYaw,blend);
  }else{
    const follow=chase?13:4;
    rig.yaw=(chase || track) && !snap ? angLerp(rig.yaw,yaw,1-Math.exp(-follow*dt)) : yaw;
  }
  for(const key in view){
    shot[key]=blend<1?lerp(fromShot[key],view[key],blend):view[key];
  }
  if(track){
    const gain=rig.pace*blend;
    shot.fov+=6.2*gain;
    shot.arm+=.77*gain;
    shot.height+=.28*gain;
    shot.ahead+=.95*gain;
  }
  if(camera.fov!==shot.fov){
    camera.fov=shot.fov;
    camera.updateProjectionMatrix();
  }
  const sx=Math.sin(rig.yaw),sz=Math.cos(rig.yaw);
  const cx=lerp(p.x,camTarget.x,shot.lag),cz=lerp(p.z,camTarget.z,shot.lag);
  let arm=shot.arm,height=shot.height,ahead=shot.ahead;
  if(rig.mode!=='overhead' || rig.blend<1){
    const pitch=Math.atan2(height-.8,arm);
    const clearance=cameraClearance(sx,sz,arm,pitch);
    // Rise immediately for safety, then settle gently as the path clears.
    rig.lift=Math.max(0,clearance-pitch,rig.lift*Math.exp(-6*dt));
    if(rig.lift>.001){
      const angle=Math.min(1.55,pitch+rig.lift),radius=Math.hypot(arm,height-.8);
      arm=radius*Math.cos(angle);
      height=.8+radius*Math.sin(angle);
      ahead*=arm/shot.arm;
    }
  }else rig.lift=0;
  if(!snap)state.shake=state.paused?0:Math.max(0,state.shake-dt*1.8);
  const shakeScale=still?.1:track?.43:1;
  const sh=snap?0:state.shake*state.shake*shakeScale*shot.lag;
  // Translate both ends of the camera boom together. Overhead stays level.
  const slope=landscape.at(cx,cz)*(1-THREE.MathUtils.smoothstep(height,7,18));
  // Smooth the rise over a rolling verge. Keep the fast climb
  // from the boom clearance above so walls cannot enter the shot.
  const ground=rig.ground=track && !still && !snap ? lerp(rig.ground,slope,1-Math.exp(-8*dt)) : slope;
  camera.position.set(cx+sx*arm+(sh?rnd(-1,1)*sh:0),
    height+ground+(sh?rnd(-1,1)*sh*.6:0),cz+sz*arm+(sh?rnd(-1,1)*sh:0));
  camera.lookAt(cx-sx*ahead,shot.focus+ground,cz-sz*ahead);
  camera.updateMatrixWorld();
}
