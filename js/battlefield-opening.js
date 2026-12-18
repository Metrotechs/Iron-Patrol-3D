'use strict';
const battlefieldOpening=(()=>{
  // Each route has two eyes and two points of interest, in world coordinates.
  // A slow sweep crosses the landmark before cutting back to the selected view.
  const shots={
    depot:  {eye:[[-8,3.4,11],[-4,2.7,7]],look:[[8,1.9,-9],[0,1,0]],fov:54},
    yard:   {eye:[[5,3.9,19],[3,3.2,11]],look:[[-9,2,-4],[0,1,-3]],fov:53},
    random: {eye:[[16,12,21],[9,7.8,12]],look:[[-5,1,-12],[0,1,0]],fov:51},
    port:   {eye:[[37,5.3,9],[45,4.1,6]],look:[[72,4,-12],[70,4,-20]],fov:57},
    ashfall:{eye:[[5,6,27],[5,4.8,17]],look:[[8,4,-22],[2,2,-18]],fov:55},
    arctic: {eye:[[-6,9.5,26],[-4,4.9,17]],look:[[-3,10,-53],[0,2.1,-29]],fov:61},
    canyon: {eye:[[5,6.1,-24],[2.5,4.4,-15]],look:[[-7,4,23],[-3,2,20]],fov:56},
    foundry:{eye:[[-6,4.9,23],[-4,3.4,14]],look:[[2,4,-22],[1,2,-20]],fov:57}
  };
  const duration=2.85;
  const overlay=document.getElementById('battlefieldOpening');
  const title=document.getElementById('openingTitle');
  const skipButton=document.getElementById('skipOpening');
  const fade=document.getElementById('openingFade');
  const progress=document.getElementById('openingProgress');
  const eye=new THREE.Vector3(),look=new THREE.Vector3();
  const savedCenter=new THREE.Vector3();
  let shot=null,time=0,heightOffset=0;

  function freeHeight(x,y,z){
    let floor=landscape.at(x,z)+1.8;
    for(const obstacle of obstacles){
      if(!obstacle.alive || !obstacle.block || obstacle.kind==='water')continue;
      if(Math.abs(x-obstacle.x)>obstacle.hw+1 || Math.abs(z-obstacle.z)>obstacle.hd+1)continue;
      floor=Math.max(floor,obstacle.h+1.6);
    }
    return Math.max(0,floor-y);
  }

  function compose(){
    // Give the first and last moments a gentler glide. The shadow map
    // follows the foreground and light rays keep the same world direction.
    const t=clamp(time/duration,0,1),ease=t*t*(3-2*t);
    const [from,to]=shot.eye,[first,last]=shot.look;
    eye.set(lerp(from[0],to[0],ease),lerp(from[1],to[1],ease)+heightOffset,lerp(from[2],to[2],ease));
    look.set(lerp(first[0],last[0],ease),lerp(first[1],last[1],ease),lerp(first[2],last[2],ease));
    camTarget.set(eye.x+(look.x-eye.x)*.29,0,eye.z+(look.z-eye.z)*.29);
    camera.position.copy(eye);
    camera.lookAt(look);
    if(camera.fov!==shot.fov){
      camera.fov=shot.fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    fade.style.opacity=String(.88*THREE.MathUtils.smoothstep(t,.90,1));
    progress.style.transform='scaleX('+t+')';
  }

  function start(){
    if(!settings.openings || settings.reducedShake || reducedMotion.matches ||
       state.mode!=='play' || state.paused || state.duel || campaign.active || !rotatePrompt.hidden)return false;
    shot=shots[state.arena];
    if(!shot)return false;
    if(squad.command){
      // Frame the friendly sector in tactics modes, including the south
      // deployment in Frontline. Keep the already established fog of war.
      const {x,z}=player.pos,side=z>35?-1:1;
      const [a,b]=shot.eye,fov=shot.fov;
      const sweep=Math.sign(a[0])||1;
      shot={
        eye:[[x+8*sweep,8.8,z+13*side],[x+5*sweep,5.8,z+8*side]],
        look:[[x+sweep,1.7,z-8*side],[x,1.1,z-2*side]],fov
      };
      recon.update();
    }
    heightOffset=0;
    const [a,b]=shot.eye;
    for(let i=0;i<=12;i++){
      const t=i/12;
      heightOffset=Math.max(heightOffset,freeHeight(lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)));
    }
    time=0;
    savedCenter.copy(camTarget);
    state.mode='opening';
    clearInput();
    syncTouchControls();
    document.body.classList.add('opening');
    for(const part of player.mesh.children)if(part.userData.isMarker)part.visible=false;
    title.textContent=arenaName();
    overlay.hidden=false;
    skipButton.focus({preventScroll:true});
    compose();
    wakeGame();
    return true;
  }

  function stop(){
    if(!shot)return;
    shot=null;
    overlay.hidden=true;
    document.body.classList.remove('opening');
    skipButton.blur();
    clearInput();
  }

  function skip(){
    if(!shot)return;
    stop();
    state.mode='play';
    camTarget.copy(savedCenter);
    resetCamera();
    syncTouchControls();
    updateHUD();
    announceDeployment();
    wakeGame();
  }

  function frame(dt){
    if(!shot)return;
    time+=dt;
    if(time>=duration || reducedMotion.matches || settings.reducedShake)skip();
    else{
      updateWeather(Math.min(dt,.05));
      compose();
    }
  }

  skipButton.addEventListener('click',skip);
  addEventListener('keydown',e=>{
    if(!shot || !['Escape','Enter','NumpadEnter','Space','KeyP'].includes(e.code))return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if(e.repeat || !rotatePrompt.hidden)return;
    if(e.code==='KeyP')togglePause();
    else skip();
  },true);
  return {start,frame,stop,skip,get active(){return !!shot;}};
})();
