'use strict';
/* IRON PATROL — input.js */
// ================================================================
// INPUT
// ================================================================
const keys={};
const mouseNDC=new THREE.Vector2();
let firing=false,mouseAiming=!touchMode;
const aimPoint=new THREE.Vector3(0,0,8);
const raycaster=new THREE.Raycaster();
const groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);

// Each thumb owns one pointer until lift or cancellation, even if the
// pointer travels outside the ring. The inner dead zone filters tap jitter.
const touchControls=document.getElementById('touchControls');
const rotatePrompt=document.getElementById('rotatePrompt');
const touchRepair=document.getElementById('touchRepair');
const touchFull=document.getElementById('touchFull');
// Distances are fractions of the pad diameter, independent of pixel density.
// Original keeps the previous fixed center, linear throttle and immediate fire.
const stickProfiles={
  gentle:{dead:.095,reach:.37,curve:1.55,filter:19,straight:.16,turnGain:1.1,fire:.215},
  soft:{dead:.12,reach:.425,curve:1.85,filter:12,straight:.22,turnGain:.75,fire:.25},
  original:{dead:.31*.18,reach:.31,curve:1,filter:0,straight:0,fire:0}
};
const sensitivityControls=document.querySelectorAll('#stickOptions select');
if(touchMode){
  const saved=readSave('sticks');
  for(const control of sensitivityControls){
    const value=saved[control.id];
    if(typeof value==='string' && Object.hasOwn(stickProfiles,value))control.value=value;
    control.addEventListener('change',()=>{
      writeSave('sticks',Object.fromEntries(Array.from(sensitivityControls,s=>[s.id,s.value])));
    });
  }
}
function createStick(id,setting){
  const pad=document.getElementById(id),knob=pad.querySelector('.knob');
  let pointer=null,cx,cy,width,target=0;
  const control=document.getElementById(setting);
  const aim=id==='aimStick';
  const stick={angle:0,power:0,trigger:false,profile:stickProfiles.gentle,reset,update};
  function update(dt){
    if(!stick.power || !stick.profile.filter)return;
    // Filter heading on the shortest arc. Throttle and release stay immediate.
    const next=angLerp(stick.angle,target,1-Math.exp(-stick.profile.filter*dt));
    stick.angle=angDiff(0,next);
  }
  function move(e){
    if(pointer!==e.pointerId)return;
    const x=e.clientX-cx,y=e.clientY-cy;
    const length=Math.hypot(x,y);
    const {dead,reach,curve,filter,fire}=stick.profile;
    const distance=length/width;
    const power=clamp((distance-dead)/(reach-dead),0,1)**curve;
    if(power){
      target=Math.atan2(x,y);
      if(!stick.power || !filter)stick.angle=target;
    }
    stick.power=power;
    // A shorter return threshold avoids rapid toggling at the firing ring.
    stick.trigger=aim && power>0 && distance>=fire*(stick.trigger ? .8 : 1);
    const scale=.31/Math.max(distance,reach);
    knob.style.transform='translate('+x*scale+'px,'+y*scale+'px)';
    pad.classList.toggle('engaged',power>0);
    pad.classList.toggle('shooting',stick.trigger);
  }
  function reset(){
    if(pointer===null)return;
    const previous=pointer;
    pointer=null;
    stick.power=0;stick.trigger=false;
    pad.classList.remove('engaged','held','shooting');
    knob.style.transform='';
    if(pad.hasPointerCapture(previous))pad.releasePointerCapture(previous);
  }
  pad.addEventListener('pointerdown',e=>{
    if(pointer!==null || state.mode!=='play' || state.paused)return;
    e.preventDefault();
    mouseAiming=false;
    const rect=pad.getBoundingClientRect();
    cx=rect.left+rect.width/2;cy=rect.top+rect.height/2;
    width=rect.width;
    stick.profile=stickProfiles[control.value];
    // A thumb resting anywhere on the knob starts neutral. Pressing the
    // outer ring still gives an immediate direction without a drag.
    if(stick.profile.filter && Math.hypot(e.clientX-cx,e.clientY-cy)<=width*.21){
      cx=e.clientX;cy=e.clientY;
    }
    pointer=e.pointerId;
    pad.setPointerCapture(pointer);
    pad.classList.add('held');
    move(e);
  });
  pad.addEventListener('pointermove',move);
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    pad.addEventListener(type,e=>{if(e.pointerId===pointer)reset();});
  }
  return stick;
}
const driveStick=createStick('driveStick','driveSensitivity');
const aimStick=createStick('aimStick','aimSensitivity');

function stickTurn(delta,step){
  if(!step || !driveStick.power)return 0;
  const {filter,straight,turnGain}=driveStick.profile;
  if(!filter)return clamp(delta/step,-1,1);
  // A short sideways drag can request a 90-degree turn. Start the rate
  // at zero at the dead zone and keep the full pivot at the outer ring.
  const limit=driveStick.power**.85;
  if(cameraRig.mode==='chase'){
    // The angle here is sustained steering, including while reversing.
    const bend=clamp((Math.abs(delta)-straight)/(1.15-straight),0,1);
    return Math.sign(delta)*limit*bend**1.75;
  }
  // Fixed views point at a heading. Ease into small corrections without
  // a heading dead zone that would keep the hull from lining up.
  const gain=turnGain*(1+Math.min(1,Math.abs(delta)));
  const correction=delta*(1-Math.exp(-gain*step));
  return clamp(correction/step,-limit,limit);
}

function syncTouchControls(){
  syncCommandControls();
  if(!touchMode)return;
  touchControls.hidden=state.mode!=='play' || state.paused;
  if(!touchControls.hidden)mouseAiming=false;
}
function pauseOnLeave(){
  if(state.mode==='opening' || (touchMode && state.mode==='play' && !state.paused))togglePause();
  else clearInput();
}
function layoutTouch(){
  if(!touchMode)return;
  const portrait=innerHeight>innerWidth;
  if(portrait)pauseOnLeave();
  rotatePrompt.hidden=!portrait;
  for(const panel of document.querySelectorAll('.ovl'))panel.inert=portrait;
  rotatePrompt.querySelector('p').textContent=state.paused?
    'Your run is paused. Turn back and tap Resume.':'Iron Patrol plays in landscape.';
}
if(touchMode){
  document.getElementById('touchPause').addEventListener('click',()=>togglePause());
  touchRepair.addEventListener('click',()=>{
    if(state.mode==='play' && !state.paused)useReserve();
  });
  touchFull.hidden=!document.fullscreenEnabled;
  touchFull.addEventListener('click',async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{
      // Embedded browsers can expose the API but deny the request.
      touchFull.hidden=true;
    }
  });
  document.addEventListener('fullscreenchange',()=>{
    touchFull.setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen');
  });
}

function clearInput(){
  clearCommandGesture();
  driveStick.reset();aimStick.reset();
  for(const k in keys) keys[k]=false;
  firing=false;
}
function setAimCursor(x,y){
  mouseNDC.set(x/innerWidth*2-1,1-y/innerHeight*2);
  el.cross.style.left=x+'px'; el.cross.style.top=y+'px';
}
addEventListener('keydown',e=>{
  if(e.target.id==='mapSeed' || e.target.closest?.('#lobby, #missionBoard, #fieldPicker'))return;
  // Fresh presses only, including after focus, pause or a change of run.
  if(e.repeat){
    if(e.code==='Space'||e.code==='Enter') e.preventDefault();
    return;
  }
  if(e.code==='Space' && e.target.closest?.('#baseDock button'))return;
  if(e.code==='KeyM') return toggleMute();
  if(showdown.active){
    if(e.code==='KeyP')return togglePause();
    if(['Enter','Space','Escape'].includes(e.code)){
      e.preventDefault();
      showdown.skip();
    }
    return;
  }
  if(state.mode==='perk'){
    const option=['Digit1','Digit2','Digit3','Escape'].indexOf(e.code);
    if(option>=0){ e.preventDefault(); perkButtons[option].click(); }
    return;
  }
  if(state.mode!=='play') return; // preserve native menu button activation
  if(!state.paused && (airUI.key(e) || tactics.key(e)))return;
  if(strategy.active && !state.paused && baseUI.key(e))return;
  if(e.code==='KeyP'||e.code==='Escape') return togglePause();
  if(state.paused) return;
  if(campaign.active && e.code==='KeyO' && !e.ctrlKey && !e.metaKey && !e.altKey){
    e.preventDefault();
    campaign.locate();
    return;
  }
  if(squad.active && commandKey(e))return;
  if(e.code==='KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey)return cycleCamera();
  if(e.code==='KeyR') return useReserve();
  if(e.code==='Space'||e.code.startsWith('Arrow')) e.preventDefault();
  keys[e.code]=true;
});
addEventListener('keyup',e=>{ keys[e.code]=false; });
addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse' && e.target===canvas && !squad.command && state.mode==='play' && !state.paused){
    mouseAiming=true;
    setAimCursor(e.clientX,e.clientY);
  }
});
addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch' && e.target===canvas && !squad.command && e.button===0 && state.mode==='play' && !state.paused){
    setAimCursor(e.clientX,e.clientY);
    mouseAiming=true;
    firing=true;
  }
});
addEventListener('pointerup',e=>{if(e.pointerType!=='touch' && e.button===0)firing=false;});
addEventListener('pointercancel',e=>{if(e.pointerType!=='touch')firing=false;});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('blur',pauseOnLeave);

const aimOrigin=new THREE.Vector3(),mouseHit=new THREE.Vector3();
// The thumb must already be pointing close to a visible target. A little
// pull helps tracking without snapping to a new contact or triggering fire.
const aimAssist=document.getElementById('aimAssist');
aimAssist.checked=readSave('assist').on===true;
aimAssist.addEventListener('change',()=>writeSave('assist',{on:aimAssist.checked}));
function assistedHeading(heading){
  if(!aimAssist.checked || state.duel)return heading;
  const {x,z}=player.pos;
  let best=.16,offset=0;
  for(const e of enemies){
    if(e.dead || !e.mesh.visible || (e.x-x)**2+(e.z-z)**2>30**2)continue;
    const d=angDiff(heading,Math.atan2(e.x-x,e.z-z));
    if(Math.abs(d)>=best || losBlocked(x,z,e.x,e.z) || !projectContact(e.x,1,e.z) ||
       Math.abs(screenPos.x)>1 || Math.abs(screenPos.y)>1)continue;
    best=Math.abs(d);offset=d;
  }
  return heading+offset*.72;
}
function computeAim(){
  const level=cameraRig.ground;
  if(!mouseAiming || aimStick.power){
    // Project the thumb direction onto a horizontal plane at turret height.
    // Keep the last world heading on release even when the camera turns.
    let heading=player.aimH;
    el.cross.style.visibility=aimStick.power?'visible':'hidden';
    if(aimStick.power){
      const dx=Math.sin(aimStick.angle),dy=Math.cos(aimStick.angle);
      aimOrigin.set(player.pos.x,1+level,player.pos.z).applyMatrix4(camera.matrixWorldInverse);
      const tilt=(camera.position.y-1-level)/-aimOrigin.z;
      heading=assistedHeading(cameraRig.yaw+Math.atan2(dx*tilt,dy));
      aimOrigin.applyMatrix4(camera.projectionMatrix);
      const adjusted=heading-cameraRig.yaw;
      const cursor=aimAssist.checked?Math.atan2(Math.sin(adjusted),Math.cos(adjusted)*tilt):aimStick.angle;
      setAimCursor((1+aimOrigin.x)*innerWidth/2+Math.sin(cursor)*innerHeight*.22,
        (1-aimOrigin.y)*innerHeight/2+Math.cos(cursor)*innerHeight*.22);
    }
    aimPoint.set(player.pos.x+10*Math.sin(heading),0,player.pos.z+10*Math.cos(heading));
    return;
  }
  if(touchMode)el.cross.style.visibility='visible';
  raycaster.setFromCamera(mouseNDC,camera);
  const overhead=cameraRig.mode==='overhead' && cameraRig.blend===1;
  groundPlane.constant=overhead?0:-1-level;
  // High cursor positions can be above the horizon in a low view.
  if(!raycaster.ray.intersectPlane(groundPlane,mouseHit))raycaster.ray.at(camera.far,mouseHit);
  aimPoint.x=overhead?clamp(mouseHit.x,-ARENA,ARENA):mouseHit.x;
  aimPoint.z=overhead?clamp(mouseHit.z,-ARENA,ARENA):mouseHit.z;
}

