'use strict';
// North-up tactical view. Leave the driver's camera preset and settings intact.
const {centerCommand,resetCommandCamera,updateCommandCamera,clearCommandGesture,commandGround}=(()=>{
  const arm=.22, fov=58, slope=Math.tan(fov*Math.PI/360);
  const goal={x:0,z:0,height:touchMode?37:45};
  const pointers=new Map();
  let lastTap=null;
  const box=document.createElement('div');
  box.id='commandBox';
  box.hidden=true;
  box.style.cssText='position:fixed;pointer-events:none;z-index:9;border:1px solid var(--accent);'+
    'background:#c0f15124;box-shadow:0 0 0 1px #08101388';
  document.body.append(box);

  function enabled(){
    return squad.active && squad.command && state.mode==='play' && !state.paused && !airUI.following && rotatePrompt.hidden;
  }
  function centerCommand(x,z,height){
    if(height!==undefined)goal.height=clamp(height,19,state.large?96:72);
    // Keep enough space past a wall for units along it to clear the corner HUD.
    const wx=Math.max(0,ARENA-goal.height*camera.aspect*.25);
    const wz=ARENA-goal.height*.22;
    goal.x=clamp(x,-wx,wx);
    goal.z=clamp(z,-wz,wz);
  }
  function resetCommandCamera(){
    clearCommandGesture();
    if(state.time===0 && !strategy.active)goal.height=touchMode?37:45;
    centerCommand(player.pos.x,player.pos.z);
    updateCommandCamera(0,true);
  }
  function updateCommandCamera(dt,snap=false){
    if(airUI.cameraView())return;
    const dx=Number(!!(keys.KeyD||keys.ArrowRight))-Number(!!(keys.KeyA||keys.ArrowLeft));
    const dz=Number(!!(keys.KeyS||keys.ArrowDown))-Number(!!(keys.KeyW||keys.ArrowUp));
    const step=goal.height*dt/Math.max(1,Math.hypot(dx,dz));
    centerCommand(goal.x+dx*step,goal.z+dz*step);
    const blend=snap?1:1-Math.exp(-17*dt);
    const height=lerp(camera.position.y,goal.height,blend);
    camTarget.set(lerp(camTarget.x,goal.x,blend),0,lerp(camTarget.z,goal.z,blend));
    cameraRig.yaw=0;
    cameraRig.blend=1;
    cameraRig.lift=cameraRig.ground=0;
    state.shake=Math.max(0,state.shake-dt*1.8);
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    camera.position.set(camTarget.x,height,camTarget.z+arm*height);
    camera.lookAt(camTarget);
    camera.updateMatrixWorld();
  }

  // With a fixed pitch, the ground offset under any pixel scales linearly
  // with eye height. Preserve this point while dragging or changing zoom.
  function offset(x,y,height){
    const nx=(2*x/innerWidth-1)*slope*camera.aspect,ny=(1-2*y/innerHeight)*slope;
    const length=Math.hypot(1,arm),scale=height*length/(1-arm*ny);
    return {x:nx*scale,z:-ny*length*scale};
  }
  function commandGround(x,y){
    const at=offset(x,y,camera.position.y);
    return {x:camTarget.x+at.x,z:camTarget.z+at.z};
  }
  function pan(x,y,toX,toY,height){
    const before=offset(x,y,goal.height);
    goal.height=clamp(height,19,state.large?96:72);
    const after=offset(toX,toY,goal.height);
    centerCommand(goal.x+before.x-after.x,goal.z+before.z-after.z);
  }
  canvas.addEventListener('wheel',e=>{
    if(!enabled() || pointers.size)return;
    e.preventDefault();
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
    pan(e.clientX,e.clientY,e.clientX,e.clientY,goal.height*Math.exp(clamp(pixels*.0013,-1,1)));
  },{passive:false});

  function project(unit){
    const depth=projectContact(unit.pos.x,1,unit.pos.z);
    if(!depth || Math.abs(screenPos.x)>1 || Math.abs(screenPos.y)>1)return null;
    return {x:(1+screenPos.x)*innerWidth/2,y:(1-screenPos.y)*innerHeight/2,
      radius:1.8*innerHeight/(2*depth*slope)};
  }
  function pickUnit(x,y,touch){
    let best=null,near=Infinity;
    for(const unit of squad.units){
      if(!unit.alive)continue;
      const p=project(unit);
      if(!p)continue;
      const d=Math.hypot(p.x-x,p.y-y);
      if(d<near && d<=Math.max(touch?22:13,p.radius)){best=unit;near=d;}
    }
    return best;
  }
  function selectBox(p){
    const left=Math.min(p.x,p.x0),top=Math.min(p.y,p.y0);
    const right=Math.max(p.x,p.x0),bottom=Math.max(p.y,p.y0);
    const inside=squad.units.filter(unit=>{
      const q=unit.alive && project(unit);
      return q && q.x>=left && q.x<=right && q.y>=top && q.y<=bottom;
    });
    if(inside.length)selectSquad(inside,p.shift);
  }
  // Map taps jump to the requested area. Only a deliberate hold or right
  // click sends units, and only after release inside the map.
  const map=document.getElementById('minimap');
  let press=null;
  function cancelMapPress(){
    if(!press)return;
    const id=press.id;
    press=null;
    map.classList.remove('targeting');
    if(map.hasPointerCapture(id))map.releasePointerCapture(id);
  }
  function mapPosition(e){
    const rect=map.getBoundingClientRect(),span=ARENA*2+8;
    const x=(e.clientX-rect.left-map.clientLeft)/map.clientWidth;
    const z=(e.clientY-rect.top-map.clientTop)/map.clientHeight;
    if(x<0 || x>1 || z<0 || z>1)return null;
    return {x:(x-.5)*span,z:(z-.5)*span};
  }
  map.addEventListener('pointerdown',e=>{
    if(!enabled())return;
    e.preventDefault();
    if(press || pointers.size || !e.isPrimary){clearCommandGesture();return;}
    if(e.button!==0 && e.button!==2)return;
    lastTap=null;
    const hold=e.pointerType==='touch';
    press={id:e.pointerId,x:e.clientX,y:e.clientY,hold,time:e.timeStamp,right:e.button===2,drag:false};
    map.setPointerCapture(e.pointerId);
    if(hold && squad.selected.size && !teamHUD.armed)map.classList.add('targeting');
  });
  map.addEventListener('pointermove',e=>{
    if(press?.id!==e.pointerId || !enabled())return;
    if(!press.drag && Math.hypot(e.clientX-press.x,e.clientY-press.y)<8)return;
    press.drag=true;
    map.classList.remove('targeting');
    const point=mapPosition(e);
    if(point && !press.right)centerCommand(point.x,point.z);
  });
  map.addEventListener('pointerup',e=>{
    if(press?.id!==e.pointerId)return;
    const {drag,hold,time,right}=press;
    cancelMapPress();
    if(!enabled() || drag)return;
    const point=mapPosition(e);
    if(!point)return;
    if(teamHUD.armed)return teamHUD.send(point);
    if(airUI.target(point))return;
    if(tactics.pending){
      if(tactics.pending==='patrol')tactics.target(point);
      else centerCommand(point.x,point.z);
      return;
    }
    if(!baseUI.open && (right || (hold && e.timeStamp-time>=420)))orderSquad(point.x,point.z);
    else centerCommand(point.x,point.z);
  });
  for(const type of ['pointercancel','lostpointercapture']){
    map.addEventListener(type,e=>{if(press?.id===e.pointerId)cancelMapPress();});
  }
  function clearCommandGesture(){
    if(state.duel && teamHUD.armed)teamHUD.disarm();
    cancelMapPress();
    for(const id of pointers.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    pointers.clear();
    lastTap=null;
    box.hidden=true;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!enabled())return;
    e.preventDefault();
    if(press){cancelMapPress();return;}
    const touch=e.pointerType==='touch',x=e.clientX,y=e.clientY;
    if(pointers.size && (!touch || pointers.size>=2 || !pointers.values().next().value.touch))return;
    const p={touch,x,y,x0:x,y0:y,button:e.button,shift:e.shiftKey,drag:false,
      unit:e.button===0 && !baseUI.open?pickUnit(x,y,touch):null};
    pointers.set(e.pointerId,p);
    canvas.setPointerCapture(e.pointerId);
    if(pointers.size===2){
      // Neither finger may issue an order when it lifts after a pinch.
      for(const pt of pointers.values())pt.drag=true;
      lastTap=null;
    }
  });
  function move(e,p){
    const x=e.clientX,y=e.clientY;
    if(!p.drag && Math.hypot(p.x0-x,p.y0-y)<(p.touch?9:5))return;
    p.drag=true;
    lastTap=null;
    if(pointers.size===2){
      const [a,b]=pointers.values(),q=p===a?b:a;
      const d0=Math.max(12,Math.hypot(p.x-q.x,p.y-q.y));
      const d1=Math.max(12,Math.hypot(x-q.x,y-q.y));
      pan((p.x+q.x)/2,(p.y+q.y)/2,(x+q.x)/2,(y+q.y)/2,goal.height*d0/d1);
    }else if(p.touch || p.button===1 || baseUI.open || teamHUD.armed){
      pan(p.x,p.y,x,y,goal.height);
    }else if(p.button===0){
      box.hidden=false;
      box.style.left=Math.min(p.x0,x)+'px';
      box.style.top=Math.min(p.y0,y)+'px';
      box.style.width=Math.abs(p.x0-x)+'px';
      box.style.height=Math.abs(p.y0-y)+'px';
    }
    p.x=x;p.y=y;
  }
  canvas.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);
    if(p && enabled())move(e,p);
    else if(baseUI.open && enabled() && e.pointerType==='mouse')baseUI.hover(commandGround(e.clientX,e.clientY));
  });
  canvas.addEventListener('pointerup',e=>{
    const p=pointers.get(e.pointerId);
    if(!p)return;
    if(!enabled()){clearCommandGesture();return;}
    move(e,p);
    pointers.delete(e.pointerId);
    box.hidden=true;
    if(p.drag){
      if(!p.touch && p.button===0 && !airUI.pending && !baseUI.open && !teamHUD.armed)selectBox(p);
      return;
    }
    if(teamHUD.armed && (p.button===0 || p.button===2)){
      lastTap=null;
      return teamHUD.send(commandGround(e.clientX,e.clientY));
    }
    if(airUI.pending && airUI.target(commandGround(e.clientX,e.clientY))){lastTap=null;return;}
    if(tactics.pending && (p.button===0 || p.button===2) && tactics.target(commandGround(e.clientX,e.clientY),p.unit)){
      lastTap=null;
      return;
    }
    if(strategy.active && (baseUI.open || !p.unit) &&
       baseUI.tap(commandGround(e.clientX,e.clientY),p.touch,p.button)){
      lastTap=null;
      return;
    }
    if(p.unit && !p.shift && lastTap?.unit===p.unit && e.timeStamp-lastTap.time<350){
      lastTap=null;
      if(p.unit.alive)takeControl(p.unit);
    }else if(p.unit){
      if(p.unit.alive)selectSquad([p.unit],p.shift);
      lastTap=p.shift?null:{unit:p.unit,time:e.timeStamp};
    }else if(p.button===0 || p.button===2){
      lastTap=null;
      const at=commandGround(e.clientX,e.clientY);
      orderSquad(at.x,at.z);
    }
  });
  for(const type of ['pointercancel','lostpointercapture']){
    canvas.addEventListener(type,e=>{if(pointers.has(e.pointerId))clearCommandGesture();});
  }
  return {centerCommand,resetCommandCamera,updateCommandCamera,clearCommandGesture,commandGround};
})();
