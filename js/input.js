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
function createStick(id){
  const pad=document.getElementById(id),knob=pad.querySelector('.knob');
  let pointer=null,cx,cy,radius;
  const stick={angle:0,power:0,reset};
  function move(e){
    if(pointer!==e.pointerId)return;
    const x=e.clientX-cx,y=e.clientY-cy;
    const length=Math.hypot(x,y);
    stick.power=clamp((length/radius-.18)/.82,0,1);
    if(stick.power)stick.angle=Math.atan2(x,y);
    const scale=radius/Math.max(length,radius);
    knob.style.transform='translate('+x*scale+'px,'+y*scale+'px)';
    pad.classList.toggle('engaged',stick.power>0);
  }
  function reset(){
    if(pointer===null)return;
    const previous=pointer;
    pointer=null;
    stick.power=0;
    pad.classList.remove('engaged','held');
    knob.style.transform='';
    if(pad.hasPointerCapture(previous))pad.releasePointerCapture(previous);
  }
  pad.addEventListener('pointerdown',e=>{
    if(pointer!==null || state.mode!=='play' || state.paused)return;
    e.preventDefault();
    mouseAiming=false;
    const rect=pad.getBoundingClientRect();
    cx=rect.left+rect.width/2;cy=rect.top+rect.height/2;
    radius=rect.width*.31;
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
const driveStick=createStick('driveStick'),aimStick=createStick('aimStick');

function syncTouchControls(){
  syncCommandControls();
  if(!touchMode)return;
  touchControls.hidden=state.mode!=='play' || state.paused;
  if(!touchControls.hidden)mouseAiming=false;
}
function pauseOnLeave(){
  if(touchMode && state.mode==='play' && !state.paused)togglePause();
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
  if(e.target.id==='mapSeed' || e.target.closest?.('#lobby, #missionBoard'))return;
  // Fresh presses only, including after focus, pause or a change of run.
  if(e.repeat){
    if(e.code==='Space'||e.code==='Enter') e.preventDefault();
    return;
  }
  if(e.code==='Space' && e.target.closest?.('#baseDock button'))return;
  if(e.code==='KeyM') return toggleMute();
  if(state.mode==='perk'){
    const option=['Digit1','Digit2','Digit3','Escape'].indexOf(e.code);
    if(option>=0){ e.preventDefault(); perkButtons[option].click(); }
    return;
  }
  if(state.mode!=='play') return; // preserve native menu button activation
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
function computeAim(){
  if(!mouseAiming || aimStick.power){
    // Project the thumb direction onto a horizontal plane at turret height.
    // Keep the last world heading on release even when the camera turns.
    let heading=player.aimH;
    el.cross.style.visibility=aimStick.power?'visible':'hidden';
    if(aimStick.power){
      const dx=Math.sin(aimStick.angle),dy=Math.cos(aimStick.angle);
      aimOrigin.set(player.pos.x,1,player.pos.z).applyMatrix4(camera.matrixWorldInverse);
      const tilt=(camera.position.y-1)/-aimOrigin.z;
      heading=cameraRig.yaw+Math.atan2(dx*tilt,dy);
      aimOrigin.applyMatrix4(camera.projectionMatrix);
      setAimCursor((1+aimOrigin.x)*innerWidth/2+dx*innerHeight*.22,
        (1-aimOrigin.y)*innerHeight/2+dy*innerHeight*.22);
    }
    aimPoint.set(player.pos.x+10*Math.sin(heading),0,player.pos.z+10*Math.cos(heading));
    return;
  }
  if(touchMode)el.cross.style.visibility='visible';
  raycaster.setFromCamera(mouseNDC,camera);
  const overhead=cameraRig.mode==='overhead' && cameraRig.blend===1;
  groundPlane.constant=overhead?0:-1;
  // High cursor positions can be above the horizon in a low view.
  if(!raycaster.ray.intersectPlane(groundPlane,mouseHit))raycaster.ray.at(camera.far,mouseHit);
  aimPoint.x=overhead?clamp(mouseHit.x,-ARENA,ARENA):mouseHit.x;
  aimPoint.z=overhead?clamp(mouseHit.z,-ARENA,ARENA):mouseHit.z;
}

