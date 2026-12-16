'use strict';
// Render the briefing in the deployed world. Only presentation advances here.
// The final crane arrives at the command camera recorded just before playback.
const missionFilm=(()=>{
  const screen=document.createElement('section');
  screen.id='missionFilm';
  screen.hidden=true;
  screen.setAttribute('aria-label','Mission introduction');
  screen.innerHTML=`
    <header>
      <span id="filmNumber"></span>
      <div><small>Operation Night Relay</small><h2 id="filmTitle"></h2></div>
      <button type="button" id="skipFilm">Skip
        <svg aria-hidden="true" viewBox="0 0 23 16"><path d="M0 0l11 8-11 8zm11 0 11 8-11 8z"/></svg>
      </button>
    </header>
    <footer>
      <div id="filmCues" aria-hidden="true"><i></i><i></i><i></i></div>
      <div id="filmTransmission" aria-hidden="true">
        <svg viewBox="0 0 42 24"><path d="M1 9v6m5-10v14m5-12v10m5-16v22m5-18v14m5-11v8m5-13v18m5-13v8m5-6v4"/></svg>
      </div>
      <p id="filmCaption" role="status" aria-live="polite"></p>
    </footer>`;
  document.body.append(screen);
  const caption=screen.querySelector('#filmCaption'),skipButton=screen.querySelector('#skipFilm');
  const cues=screen.querySelectorAll('#filmCues i');
  const travel=new THREE.Vector3();
  const cut=3.4;
  const outro={index:2,title:'Signoff',lines:['Redwing is off the air.','All stations reporting. Welcome home, Patrol.']};
  const rotation=new THREE.Quaternion();
  let ruins;
  let mission,done,elapsed,segment,stationary;
  const landing=new THREE.Vector3(),center=new THREE.Vector3();
  let finalFov,guards;

  // A short D minor call and response. Each downbeat follows the picture,
  // so a backgrounded phone doesn't queue the rest of the score at once.
  function score(i){
    if(!AU.ctx || AU.muted || !settings.music)return;
    if(MUS.mode!=='film'){
      musicStop();
      MUS.mode=MUS.section='film';
      scoreBus();
    }
    if(mission===outro){
      // Resolve the A dominant from the final briefing into D major.
      const t=AU.ctx.currentTime+.03;
      if(!i){
        mDrum('taiko',t,.38,.71);
        mStrings(t,33,2.94,.12);
        mLead(t+.94,57,.68,.125);
        mLead(t+1.72,61,1.39,.135);
      }else{
        mCrash(t,.14);
        mVoice(t,38,2.78,.22,'bass',.16,.3);
        [50,57,62,66].forEach((note,n)=>mVoice(t,note,2.86,.105,'strings',.28,.41,n%2?.35:-.35));
        [62,66,69,74].forEach((note,n)=>mLead(t+n*.42,note,n===3?1.73:.36,.145));
      }
      return;
    }
    const root=[[38,34,36],[34,36,38],[38,39,33]][mission.index][i];
    const t=AU.ctx.currentTime+.03;
    mDrum('taiko',t,.50,.78);
    mStrings(t,root,cut-.36,.145);
    mVoice(t,root,cut-.25,.2,'bass',.17,.19);
    mLead(t+.32,root+19,.77,.116);
    mLead(t+1.18,root+24,1.46,.15);
    if(i===2)mCrash(t,.15);
    else mDrum('steel',t+2.55,.077,.67);
  }

  function orbit(x,z,y,angle,radius,height,fov){
    camTarget.set(x,y,z);
    camera.position.set(x+radius*Math.sin(angle),height,z+radius*Math.cos(angle));
    camera.fov=fov;
  }
  function opening(t,dt){
    if(mission.index===0){
      // Roll up the central lane. Translate the models, never their game positions.
      const offset=4*(1-t)**2;
      for(const unit of squad.units){
        travel.set(0,0,dt?(unit.pos.z-offset-unit.mesh.position.z)/dt:0);
        unit.mesh.position.z=unit.pos.z-offset;
        if(dt>0)animateTreads(unit.mesh,travel,unit.h,dt);
        unit.turretMesh.rotation.y=.24*Math.sin(Math.PI*t)*(unit.id===2?-1:1);
      }
      orbit(0,-offset,.92,-.72+t*.92,7.9-t*1.6,1.82+1.34*t,42);
    }else if(mission.index===1){
      const {x,z}=strategy.hq;
      orbit(x,z,2.2,.79-.7*t,21-t*4,10.5-5*t,43);
    }else{
      const {x,z}=rival.hq;
      orbit(x,z+5.5,1.68,-.71+.54*t,12.8-2*t,3.4-.9*t,43);
    }
  }
  function reveal(t){
    if(mission.index===0){
      const {x,z}=campaign.relays[0];
      orbit(x,z,1.82,-.32+t*.67,18-4*t,12-6*t,51);
    }else if(mission.index===1){
      const {x,z}=strategy.ore[0];
      orbit(x,z,1.72,Math.PI+.69-t*.71,10-t*1.8,4.41-t*2.45,46);
    }else{
      const {x,z}=rival.hq;
      orbit(x,z,2.71,.70-t*.42,12+t*4,7+t*5,43);
    }
  }
  function crane(t){
    const u=t*t*(3-2*t);
    orbit(0,0,.98,.58,13.4,7.6,43);
    camera.position.lerp(landing,u);
    camera.position.y+=4*Math.sin(Math.PI*u);
    camTarget.lerp(center,u);
    camera.fov=lerp(camera.fov,finalFov,u);
  }
  // A collapsed deck at the actual site, independent of the deleted HQ.
  // The darkened roof still carries the same split-wing insignia.
  function wreckSignal(){
    const root=new THREE.Group();
    const {x,z}=rival.hq;
    root.position.set(x,0,z);
    const box=new THREE.BoxGeometry(),steel=new THREE.MeshLambertMaterial({color:0x343038});
    function part(parent,geometry,material,x,y,z){
      const mesh=new THREE.Mesh(geometry,material);
      mesh.position.set(x,y,z);
      mesh.castShadow=mesh.receiveShadow=true;
      parent.add(mesh);
      return mesh;
    }
    const debris=new THREE.InstancedMesh(box,new THREE.MeshLambertMaterial(),32);
    debris.castShadow=debris.receiveShadow=true;
    root.add(debris);
    const p=new THREE.Object3D(),rnd=seededVisuals(44),color=new THREE.Color();
    const palette=[0x242329,0x3c3840,0x5b1924,0x862534,0x1c2024];
    for(let i=0;i<debris.count;i++){
      const a=i*2.4,d=1.7+2.3*rnd();
      p.position.set(d*Math.sin(a),.14+rnd()*.24,d*Math.cos(a));
      p.scale.set(.55+rnd(),.38+rnd()*.92,.52+rnd()*1.6);
      p.rotation.set(rnd()-.5,a,rnd()-.5);
      p.updateMatrix();
      debris.setMatrixAt(i,p.matrix);
      debris.setColorAt(i,color.setHex(palette[i%palette.length]));
    }
    const roof=new THREE.Group();
    root.add(roof);
    roof.position.set(0,.68,.2);
    roof.rotation.set(.3,-.48,-.1);
    part(roof,box,steel,0,0,0).scale.set(4.65,.53,3.76);
    part(roof,box,new THREE.MeshLambertMaterial({color:0x731425}),0,.3,0).scale.set(4.3,.15,3.44);
    rivalArt.crest((geo,tint)=>{
      part(roof,geo,new THREE.MeshLambertMaterial({color:tint}),0,.39,0).rotation.x=-Math.PI/2;
    },()=>{});
    const mast=new THREE.Group();
    root.add(mast);
    mast.position.set(-1.8,.52,-1.45);
    part(mast,box,steel,0,1.35,0).scale.set(.25,2.7,.25);
    const dish=part(mast,new THREE.CylinderGeometry(1.12,.3,.56,16),steel,0,2.87,0);
    dish.rotation.x=.88;
    part(dish,new THREE.CylinderGeometry(1.1,1.1,.06,16),
      new THREE.MeshLambertMaterial({color:0xafa38f}),0,.29,0);
    part(dish,box,steel,0,.68,0).scale.set(.13,.9,.13);
    const beacon=new THREE.MeshBasicMaterial({color:0xff472d});
    part(dish,box,beacon,0,1.2,0).scale.setScalar(.26);
    scene.add(root);
    return {root,mast,beacon};
  }
  function signoff(t){
    if(segment===0){
      const {x,z}=rival.hq;
      const fall=Math.min(1,t*2.4);
      ruins.mast.rotation.z=.28+1.085*fall*fall;
      ruins.beacon.color.setHex(fall>=1?0x241b20:0xff472d);
      orbit(x,z,1.24,.48-.79*t,11.5+3*t,10.8-4*t,44);
    }else{
      const {x,z}=strategy.hq;
      orbit(x,z-3,1.6,-.73+.54*t,20+3*t,13+9*t,47);
    }
  }
  function frame(dt){
    if(!mission)return;
    elapsed+=dt;
    if(elapsed>=cut*mission.lines.length){skip();return;}
    const next=Math.floor(elapsed/cut),p=elapsed/cut-next;
    if(segment!==next){
      // Restore the arrival pose even if a slow frame crossed the cut.
      if(segment===0 && mission.index===0)opening(1,0);
      caption.textContent=mission.lines[next];
      segment=next;
      score(next);
    }
    for(let i=0;i<3;i++){
      const fill=i<segment?1:i>segment?0:stationary?1:p;
      cues[i].style.transform='scaleX('+fill+')';
    }
    const t=stationary?(segment===0?1:.5):p;
    if(mission===outro){
      signoff(t);
      updateParticles(dt);
    }else if(segment===0)opening(t,stationary?0:dt);
    else if(segment===1)reveal(t);
    else crane(t);
    camera.lookAt(camTarget);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if(!stationary){
      updateWeather(dt);
      if(strategy.hq)baseArt.update(strategy.hq.mesh,1,true,state.time+elapsed,false);
      if(rival.hq?.alive){
        baseArt.update(rival.hq.mesh,1,true,elapsed,false);
        rivalArt.update(rival.hq,dt);
      }
    }
  }
  function start(chapter,onDone){
    stop();
    mission=chapter;
    done=onDone;
    elapsed=0;
    segment=-1;
    stationary=reducedMotion.matches || settings.reducedShake;
    rotation.copy(camera.quaternion);
    landing.copy(camera.position);
    center.copy(camTarget);
    finalFov=camera.fov;
    // The first Redwing shot shows their garrison without marking it as
    // spotted, updating the map, or leaving contacts visible after the cut.
    const ending=mission===outro;
    if(ending){
      ruins=wreckSignal();
      // Freeze the simulation without leaving bright projectiles in midair.
      // Preserve sprite visibility because the pool recycles hidden sprites.
      ruins.rounds=bullets.slice();
      for(const b of ruins.rounds){
        b.mesh.layers.disable(0);
        b.glow.layers.disable(0);
      }
    }
    guards=ending?[]:enemies.filter(e=>e.rivalOrder==='guard' && !e.mesh.visible);
    for(const e of guards)e.mesh.visible=true;
    clearInput();
    screen.setAttribute('aria-label',ending?'Mission epilogue':'Mission introduction');
    cues[2].hidden=ending;
    screen.querySelector('#filmTitle').textContent=chapter.title;
    screen.querySelector('#filmNumber').textContent='0'+(chapter.index+1);
    screen.hidden=false;
    document.body.classList.add('filming');
    skipButton.focus({preventScroll:true});
    frame(0);
  }
  function stop(){
    if(!mission)return;
    if(MUS.mode==='film')musicStop();
    for(const e of guards)if(e.mesh)e.mesh.visible=false;
    guards=null;
    if(ruins){
      for(const b of ruins.rounds){
        b.mesh.layers.enable(0);
        b.glow.layers.enable(0);
      }
      ruins.root.removeFromParent();
      disposeObj(ruins.root);
      ruins=null;
    }
    if(mission.index===0)for(const unit of squad.units){
      unit.mesh.position.copy(unit.pos);
      unit.turretMesh.rotation.y=unit.aimH-unit.h;
      resetTreads(unit.mesh);
    }
    if(strategy.hq)baseArt.update(strategy.hq.mesh,1,true,state.time,false);
    if(rival.hq?.alive)baseArt.update(rival.hq.mesh,1,true,state.time,false);
    camera.position.copy(landing);
    camTarget.copy(center);
    camera.quaternion.copy(rotation);
    camera.fov=finalFov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    mission=done=null;
    clearInput();
    skipButton.blur();
    screen.hidden=true;
    document.body.classList.remove('filming');
  }
  function skip(){
    if(!mission)return;
    const finish=done;
    stop();
    finish();
  }
  skipButton.addEventListener('click',skip);
  addEventListener('keydown',e=>{
    if(!mission || !['Escape','Space','Enter','NumpadEnter'].includes(e.code))return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if(!e.repeat && rotatePrompt.hidden)skip();
  },true);
  const ending=onDone=>start(outro,onDone);
  return {start,ending,frame,stop,skip,get active(){return !!mission;}};
})();
