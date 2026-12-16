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
  const crossing={index:2,title:'First Light',lines:[
    'The line has power. All crews accounted for.',
    'The Frostline is open. First train home.'
  ]};
  const rotation=new THREE.Quaternion();
  let epilogue;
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
    if(campaign.operation===1)return dawnScore(i,AU.ctx.currentTime+.03);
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
  // A three-note pickup returns on the last car's departure in G major.
  // Space the entries over each cut so a skip can retire the entire cue.
  function dawnScore(i,t){
    if(mission===crossing){
      const root=i?31:38;
      mVoice(t,root,3,.21,'bass',.12,.27);
      const chord=i?[43,50,55,59,62]:[50,57,60,66];
      chord.forEach((note,n)=>mVoice(t,note,2.97,.1,'strings',.21,.39,n%2?.46:-.46));
      if(!i){
        mLead(t+.14,57,1.18,.12);
        mDrum('steel',t+1.4,.09,1.26);
        mLead(t+1.46,62,.45,.13);
        mLead(t+2,66,1.1,.13);
      }else{
        mCrash(t,.17);
        [67,69,71,74,79].forEach((note,n)=>mLead(t+n*.4,note,n===4?1.57:.34,.12));
      }
      return;
    }
    const m=mission.index;
    const root=[[31,34,38],[38,36,31],[34,31,38]][m][i];
    mStrings(t,root,cut-.38,.13);
    mVoice(t,root,cut-.45,.17,'bass',.14,.27);
    const lead=[[67,69,70],[65,67,69],[62,65,67]][m];
    lead.forEach((note,n)=>{
      const start=t+.22+n*.4,len=n===2?1.31:.32;
      if(m===0)mVoice(start,note,len,.15,'strings',.11,.36,.28);
      else mLead(start,note,len,.118);
    });
    mVoice(t+2.51,root+24,.51,.12,'strings',.07,.32,-.5);
    if(m){
      mDrum('taiko',t,.4,.79);
      mDrum(m===1?'steel':'taiko',t+.83,m===1?.075:.27,.93);
      mDrum('taiko',t+2.5,.3,.72);
    }
    if(i===2)mCrash(t,.115);
  }

  function dawnShot(t){
    if(segment===2){
      // Pull back from the actual deployment, including the southern
      // Frontline start. Finish at the player's precise command view.
      const {x,z}=squad.units[0].pos,u=t*t*(3-2*t);
      if(mission.index===2)orbit(x,z-1,1.5,1.34,17.5,8.2,44);
      else orbit(x,z,1,.54,10,4.1,43);
      camera.position.lerp(landing,u);
      camera.position.y+=7*Math.sin(Math.PI*u);
      camTarget.lerp(center,u);
      camera.fov=lerp(camera.fov,finalFov,u);
      return;
    }
    if(mission.index===0){
      const {x,z}=campaign.relays[segment];
      if(!segment)orbit(x,z-4.2,1.36,.91-.43*t,8.4+1.04*t,1.96+1.45*t,38);
      else orbit(x,z-3.2,1.13,-.81+.51*t,14-4*t,11.6-6*t,47);
    }else if(mission.index===1){
      const {x,z}=campaign.relays[segment];
      if(!segment)orbit(x,z-4.2,3.2,.52-.4*t,15.3-1.4*t,2+4.2*t,49);
      else orbit(x,z-2,2.84,-.49-.33*t,15.8+2.5*t,7+6*t,46);
    }else if(!segment){
      const {x,z}=rival.hq;
      orbit(x,z+2.76,2.4,-.78+.71*t,16.4+1.8*t,12-8*t,45);
    }else{
      const {x,z}=squad.units[0].pos;
      orbit(x,z-2,1.84,Math.PI-.8+t*.66,19-2*t,2+4.7*t,46);
    }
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
      epilogue.mast.rotation.z=.28+1.085*fall*fall;
      epilogue.beacon.color.setHex(fall>=1?0x241b20:0xff472d);
      orbit(x,z,1.24,.48-.79*t,11.5+3*t,10.8-4*t,44);
    }else{
      const {x,z}=strategy.hq;
      orbit(x,z-3,1.6,-.73+.54*t,20+3*t,13+9*t,47);
    }
  }
  // A short stretch of the Frostline sits beyond the battlefield's far
  // plane. Cut to it without replacing the scene, lights or game objects.
  function frostline(){
    const root=new THREE.Group(),train=new THREE.Group();
    root.name='Frostline crossing';
    train.name='Passenger train';
    root.position.x=700;
    root.add(train);
    const ink=0x1d2337,steel=0x485063,silver=0x98a4af,ivory=0xe5e3cd;
    const stripe=campaign.factions.find(f=>f.id===campaign.faction).color;
    const rnd=seededVisuals(182);
    // Batch the fixed bridge and rolling stock separately. A whole train
    // translates as one object, without per-car or per-window draw calls.
    function batch(parent,parts,lit=false,geometry){
      const m=lit?new THREE.MeshBasicMaterial({fog:false}):new THREE.MeshLambertMaterial();
      const mesh=partsBatch(parent,m,parts.map(p=>p.slice(1)),!lit,geometry);
      const c=new THREE.Color();
      parts.forEach(([color],i)=>mesh.setColorAt(i,c.set(color)));
      return mesh;
    }

    const sky=new THREE.SphereGeometry(280,32,32),rgb=[],tone=new THREE.Color();
    const top=new THREE.Color(0x794968),sunset=new THREE.Color(0xff9a57),mist=new THREE.Color(0xffdd99);
    for(let i=0;i<sky.attributes.position.count;i++){
      const y=sky.attributes.position.getY(i);
      tone.copy(mist).lerp(sunset,clamp(y/29,0,1)).lerp(top,clamp((y-27)/68,0,1));
      rgb.push(tone.r,tone.g,tone.b);
    }
    sky.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    root.add(new THREE.Mesh(sky,new THREE.MeshBasicMaterial({vertexColors:true,fog:false,side:THREE.BackSide})));
    const disc=new THREE.Mesh(new THREE.CircleGeometry(13,64),new THREE.MeshBasicMaterial({
      color:new THREE.Color(2,1.34,.64),fog:false
    }));
    disc.position.set(-43,14,-107);
    root.add(disc);
    const clouds=[];
    for(let i=0;i<24;i++)clouds.push([0xffca85,rnd()*275-180,8+rnd()*30,-102,5+24*rnd(),.18+rnd(),1]);
    batch(root,clouds,true);
    // Three hand-colored ranges at different depths. The paired triangles
    // below each ridge give the rocky faces alternating light and shadow.
    const faces=[],colors=[],paint=new THREE.Color(),pines=[];
    function face(a,b,c,color){
      faces.push(...a,...b,...c);
      paint.setHex(color);
      for(let j=0;j<3;j++)colors.push(paint.r,paint.g,paint.b);
    }
    for(const [z,y,sunlit,shade] of [[-87,6,0xd38263,0xbc6967],[-54,-2,0x985568,0x774666],[-28,-9,0x543854,0x382d4d]]){
      let prev;
      for(let x=-230;x<=225;x+=5){
        const h=y+Math.sin(.14*x+z)*3+Math.sin(.28*x-z)*1.5+rnd()*6;
        const peak=[x,h,z+rnd()*5],base=[x+6*rnd(),-30,z+7];
        if(prev){
          const [p,b]=prev;
          face(p,b,peak,h>p[1]?shade:sunlit);
          face(b,base,peak,shade);
          if(h>9){
            const cap=[x-2,h-.4*(h-p[1]),peak[2]+.4*(p[2]-peak[2])+.1];
            face(cap,[x+2,h-3,peak[2]+1.5],peak,0xffca93);
          }
        }
        prev=[peak,base];
        if(z===-28)for(let j=0;j<6;j++)pines.push([shade,x+j*.9,h-5+rnd()*3,z+7,.88,7+rnd()*4,.88]);
      }
    }
    const cliffs=new THREE.BufferGeometry();
    cliffs.setAttribute('position',new THREE.Float32BufferAttribute(faces,3));
    cliffs.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    root.add(new THREE.Mesh(cliffs,new THREE.MeshBasicMaterial({vertexColors:true,fog:false,side:THREE.DoubleSide})));
    batch(root,pines,true,new THREE.ConeGeometry(1,1,4));
    const girders=[[steel,0,-.31,0,208,.55,5.2],[ink,0,-2,0,208,.44,5]];
    const rails=[],lamps=[];
    for(const s of [-1,1]){
      rails.push([silver,0,.095,s*.83,208,.19,.18],[ink,0,-.52,s*2.48,208,.18,.18]);
      for(let x=-96;x<=96;x+=12){
        girders.push([steel,x,-17,s*1.7,1.27,30,1.28],[ink,x,-2.5,s*1.7,3,.9,1.6]);
        for(const d of [-1,1])girders.push([steel,x+d*2.75,-5,s*1.7,.59,8,.7,0,0,-d*.86]);
        for(let j=0;j<4;j++)girders.push([ink,x+j*3,-1.22,s*2.37,.2,2.88,.22,0,0,j%2?.99:-.99]);
        lamps.push([0xffd57b,x,-.14,s*2.62,.86,.15,.1]);
      }
    }
    for(let x=-100;x<100;x++)rails.push([ink,x,.015,0,.3,.09,3.6]);
    batch(root,girders);
    batch(root,rails);
    batch(root,lamps,true);

    const cars=[],wheels=[],windows=[];
    for(let i=0;i<3;i++){
      const x=-i*10.8;
      cars.push([ink,x,.86,0,10.8,.54,2.55],[ivory,x,2,0,10.3,2.11,3],
        [stripe,x,1.52,0,10.34,.59,3.05],[ink,x,2.43,0,10.36,1.02,3.06],
        [steel,x,3.12,0,10.32,.3,3.12],[silver,x,3.37,0,6.2,.24,2.39]);
      for(const s of [-1,1]){
        cars.push([ink,x+s*3.4,.72,0,2.85,.53,2.55]);
        for(const d of [-1,1])wheels.push([0x171823,x+s*3.4+d*.86,.62,0,.43,2.68,.43,Math.PI/2]);
        for(let n=0;n<8;n++)windows.push([i?0xffcf82:0x7993a0,x-4.2+n*1.2,2.43,s*1.54,.92,.66,.06]);
      }
    }
    cars.push([stripe,5.57,1.38,0,.91,.88,2.93],[steel,5.45,2.31,0,.6,1.7,2.92,0,0,.29],
      [ink,5.63,2.44,0,.43,.97,2.7,0,0,.29],[ink,5.74,.85,0,1.05,.24,3.13]);
    cars.push([ink,-.8,3.54,0,3.9,.31,1.9],[steel,4.28,3.33,0,1,.42,.9]);
    for(let x=-2.49;x<=1;x+=.38)cars.push([silver,x,3.7,0,.12,.11,1.7]);
    for(const s of [-1,1]){
      cars.push([steel,3.61,2.01,s*1.54,.17,2.05,.1],[ink,5.73,1.05,s*.88,.94,.14,1.2]);
      windows.push([0x7791a1,5.76,2.41,s*.66,.26,.81,1.16,0,0,.29],
        [0xfff0c0,6.05,1.42,s*.96,.16,.33,.73],[0xffb156,4.83,3.33,s*.22,.19,.28,.26]);
    }
    batch(train,cars);
    batch(train,wheels,false,new THREE.CylinderGeometry(1,1,1,12));
    batch(train,windows,true);

    batch(root,[[ink,-4,2,2.18,.21,4,.22],[steel,-4,.51,2.18,.54,1,.54],
      [ink,-4,3.53,2.18,1.12,2.48,.61],[silver,-4,3.53,2.15,1.21,2.56,.44],
      [ink,-4,4.29,2.82,1.1,.13,.94],[ink,-4,3.25,2.82,1.1,.13,.94]]);
    const lens=batch(root,[[0,-4,3.86,2.54,.4,.23,.4,Math.PI/2],
      [0,-4,2.81,2.54,.4,.23,.4,Math.PI/2]],true,new THREE.CylinderGeometry(1,1,1,20));
    const red=new THREE.Color(3,.06,.01),green=new THREE.Color(.16,2.4,.34),off=new THREE.Color(0x372d34);
    scene.add(root);
    return {root,frame(t){
      const clear=segment===1 || t>.42;
      lens.setColorAt(0,clear?off:red);
      lens.setColorAt(1,clear?green:off);
      lens.instanceColor.needsUpdate=true;
      // Constant rail speed through the cut, from approach to crossing.
      train.position.x=-34+28*(segment+t);
      if(!segment)orbit(root.position.x-4,2.18,3.36,.68-.29*t,7+t*1.4,3.17+.51*t,39);
      else orbit(root.position.x-6+12*t,0,1.8,.47-.36*t,33+11*t,4.5+3.2*t,42);
    }};
  }
  function frame(dt){
    if(!mission)return;
    elapsed+=dt;
    if(elapsed>=cut*mission.lines.length){skip();return;}
    const next=Math.floor(elapsed/cut),p=elapsed/cut-next;
    if(segment!==next){
      // Restore the arrival pose even if a slow frame crossed the cut.
      if(segment===0 && mission.index===0 && campaign.operation===0)opening(1,0);
      caption.textContent=mission.lines[next];
      segment=next;
      score(next);
    }
    for(let i=0;i<3;i++){
      const fill=i<segment?1:i>segment?0:stationary?1:p;
      cues[i].style.transform='scaleX('+fill+')';
    }
    const t=stationary?(segment===0?1:.5):p;
    if(mission===crossing)epilogue.frame(t);
    else if(campaign.operation===1)dawnShot(t);
    else if(mission===outro){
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
    const ending=mission===outro || mission===crossing;
    if(ending){
      epilogue=mission===crossing?frostline():wreckSignal();
      // Freeze the simulation without leaving bright projectiles in midair.
      // Preserve sprite visibility because the pool recycles hidden sprites.
      epilogue.rounds=bullets.slice();
      for(const b of epilogue.rounds){
        b.mesh.layers.disable(0);
        b.glow.layers.disable(0);
      }
    }
    guards=ending?[]:enemies.filter(e=>e.rivalOrder==='guard' && !e.mesh.visible);
    for(const e of guards)e.mesh.visible=true;
    clearInput();
    screen.setAttribute('aria-label',ending?'Mission epilogue':'Mission introduction');
    cues[2].hidden=ending;
    const dawn=campaign.operation===1;
    const faction=dawn && campaign.factions.find(f=>f.id===campaign.faction);
    screen.classList.toggle('dawn',dawn);
    screen.style.setProperty('--accent',dawn?faction.color:'');
    screen.querySelector('small').textContent=dawn?'Operation Iron Dawn · '+faction.name:'Operation Night Relay';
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
    if(epilogue){
      for(const b of epilogue.rounds){
        b.mesh.layers.enable(0);
        b.glow.layers.enable(0);
      }
      epilogue.root.removeFromParent();
      disposeObj(epilogue.root);
      epilogue=null;
    }
    if(campaign.operation===0 && mission.index===0)for(const unit of squad.units){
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
  const ending=onDone=>start(campaign.operation===1?crossing:outro,onDone);
  return {start,ending,frame,stop,skip,get active(){return !!mission;}};
})();
