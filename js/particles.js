'use strict';
/* IRON PATROL — particles.js */
// ================================================================
// PARTICLES
// ================================================================
// Keep both lists so acquisition is constant time even during a large burst.
const spritePool=[],idleSprites=[];
function recycleSprite(s){
  s.visible=false;
  idleSprites.push(s);
}
function getSprite(smoke=false){
  if(idleSprites.length){
    const s=idleSprites.pop();
    s.material.userData.vapor.value=smoke?1:0;
    return s;
  }
  const mat=new THREE.SpriteMaterial({...volumeLight.smokeBlend,map:glowTex,transparent:true,depthWrite:false,fog:false});
  mat.userData.vapor={value:smoke?1:0};
  mat.onBeforeCompile=shader=>volumeLight.smoke(shader,mat.userData.vapor);
  const s=new THREE.Sprite(mat);
  scene.add(s);
  spritePool.push(s);
  return s;
}
function burst(x,z,n,color,speed,life,style,size){
  if(state.large){
    // Reserve room for flashes and projectile glows when many units hit at
    // once. Wrecks and their smoke columns use independent instanced draws.
    const budget=touchMode?108:240;
    n=Math.min(n,budget-particles.length);
  }
  for(let i=0;i<n;i++){
    const s=getSprite(style==='smoke');
    s.visible=true;
    s.material.map=style==='smoke'?vaporMap:glowTex;
    s.material.blending=style==='smoke'?THREE.CustomBlending:
      (style==='fire'||style==='spark')?THREE.AdditiveBlending:THREE.NormalBlending;
    s.material.color.setHex(color);
    if(style==='fire'||style==='spark')s.material.color.multiplyScalar(3.5);
    s.material.opacity=1;
    const a=rnd(0,TAU), sp=rnd(speed*0.3,speed);
    s.position.set(x+rnd(-0.3,0.3),landscape.at(x,z)+rnd(0.3,style==='smoke'?1.2:0.8),z+rnd(-0.3,0.3));
    const sz=(size||1)*rnd(0.5,1.2)*(style==='smoke'?rnd(0.8,1.6):1);
    s.scale.set(sz,sz,1);
    particles.push({
      s, style,
      vx:Math.cos(a)*sp, vz:Math.sin(a)*sp,
      vy: style==='smoke'? rnd(0.8,2) : rnd(1,5),
      grav: style==='spark'?-14:(style==='smoke'?0.5:-2),
      life, maxLife:life,
      grow: style==='smoke'? rnd(0.3,0.7) : 0
    });
  }
}
function muzzleFlash(x,z,h,dirSign){
  const s=getSprite();
  s.visible=true;
  s.material.blending=THREE.AdditiveBlending;
  s.material.map=glowTex;s.material.color.setRGB(6,3.6,1.5); s.material.opacity=1;
  s.position.set(x,1+landscape.at(x,z),z);
  const sz=rnd(1.1,1.6);
  s.scale.set(sz,sz,1);
  particles.push({s,style:'flash',vx:Math.sin(h)*2,vz:Math.cos(h)*2,vy:0,grav:0,life:0.09,maxLife:0.09,grow:6});
}
// Keep the shader light count stable through the first chain reaction.
const blastLights=Array.from({length:3},()=>{
  const light=new THREE.PointLight(0xffa040,0,26,2);
  light.userData={on:false,t:0};
  scene.add(light);
  return light;
});
function blastLight(x,z,intensity){
  const L=blastLights.find(l=>!l.userData.on) ||
    blastLights.reduce((a,b)=>a.userData.t<b.userData.t?a:b);
  L.position.set(x,2.5+landscape.at(x,z),z);
  L.userData.on=true; L.userData.t=0.28; L.userData.i=intensity;
}
function clearEffects(){
  clearTraces();
  ordnance.clear();demolition.clear();tracers.clear();
  heat.t=0;chips.count=fragments.length=0;
  for(const p of particles)recycleSprite(p.s);
  particles.length=0;
  for(const l of blastLights){
    l.userData.on=false;
    l.userData.t=0;
    l.intensity=0;
  }
}
function updateParticles(dt,closeUp=false){
  ordnance.update(dt);demolition.update(dt);tracers.update(dt);
  animateDebris(dt);
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];
    // A close-up can finish a puff early, but keep the sprite reserved
    // until its usual game tick. Creating a new Three.js sprite generates
    // random IDs, which must not change the next round's spread on skip.
    if(closeUp)p.extraAge=(p.extraAge||0)+dt;
    else p.life-=dt;
    if(p.life<=0){
      recycleSprite(p.s);
      particles[i]=particles[particles.length-1];
      particles.pop();
      continue;
    }
    const life=p.life-(p.extraAge||0);
    if(life<=0){p.s.visible=false;continue;}
    p.vy+=p.grav*dt;
    if(state.large && p.style==='smoke'){
      // Turbulence gives off a short wide puff before the plume leans
      // into the wind. Rain and dust follow the burning wrecks' drift.
      const wind=raining()?-1:graphics.weather==='dust'?1.7:1;
      p.vx+=(wind*1.9-p.vx)*dt*1.45;
      p.vz+=(-1.45-p.vz)*dt*1.45;
    }
    p.s.position.x+=p.vx*dt;
    p.s.position.y+=p.vy*dt;
    p.s.position.z+=p.vz*dt;
    if(p.s.position.y<1)p.s.position.y=Math.max(p.s.position.y,.05+landscape.at(p.s.position.x,p.s.position.z));
    const t=life/p.maxLife;
    p.s.material.opacity=p.style==='smoke'?t*.56:t;
    if(p.style==='fire'){
      p.s.material.opacity=t*(settings.reducedShake || reducedMotion.matches?1:.37);
      p.s.material.color.setRGB(4.6*t,2.2*t*t,.58*t*t*t);
      p.s.scale.setScalar(p.s.scale.x+dt*1.4);
    }
    if(p.grow) {
      const g=1+p.grow*(1-t);
      p.s.scale.x*=Math.pow(g,dt*3); p.s.scale.y=p.s.scale.x;
    }
  }
  for(const L of blastLights){
    if(L.userData.on){
      L.userData.t-=dt;
      L.intensity=L.userData.i*Math.max(L.userData.t/0.28,0);
      if(L.userData.t<=0){L.userData.on=false;L.intensity=0;}
    }
  }
}

// World marks and wrecks survive their source object but never a restart.
const traces={limit:320, cursor:0, stamps:[], burns:[], wrecks:[], maxBurns:24, maxWrecks:8};
const scorchMap=canvasTexture(128,(g,s)=>{
  const grad=g.createRadialGradient(64,64,8,64,64,62);
  grad.addColorStop(0,'#0d0f0f');grad.addColorStop(.55,'#1d1715ba');grad.addColorStop(1,'#21191100');
  g.fillStyle=grad;g.fillRect(0,0,s,s);
  g.globalCompositeOperation='source-atop';
  for(let i=0;i<450;i++){
    g.fillStyle=i%4?'#08060477':'#79573b99';
    g.fillRect(rnd(0,s),rnd(0,s),rnd(1,6),rnd(1,5));
  }
});
const burnGeo=new THREE.PlaneGeometry(1,1,6,6);
function pooledEffect(pool,limit,make){
  let obj=pool.find(o=>!o.visible);
  if(!obj && pool.length<limit){
    obj=make();
    pool.push(obj);
    scene.add(obj);
  }
  if(!obj) obj=pool.reduce((a,b)=>a.userData.age>b.userData.age?a:b);
  obj.visible=true;
  obj.userData.age=0;
  return obj;
}
function leaveScorch(x,z,scale){
  battlefieldWear.crater(x,z,scale);
  const burn=pooledEffect(traces.burns,traces.maxBurns,()=>{
    const mesh=new THREE.Mesh(burnGeo,new THREE.MeshBasicMaterial({
      map:scorchMap,transparent:true,depthWrite:false
    }));
    mesh.rotation.x=-Math.PI/2;
    mesh.material.onBeforeCompile=shader=>landscape.drape(shader);
    return mesh;
  });
  burn.position.set(x,.067,z);
  burn.scale.setScalar(5.6*scale);
  burn.material.opacity=.86;
}
function leaveWreck(e){
  const wreck=pooledEffect(traces.wrecks,traces.maxWrecks,()=>wreckage.slots[traces.wrecks.length]);
  wreck.position.set(e.x,0,e.z);
  wreck.rotation.y=e.h;
  wreck.scale.setScalar(e.scale);
  wreck.userData.detached=false;
  wreck.userData.phase=wreckage.random()*TAU;
  updateWreckage(0);
  return wreck;
}
function updateTraces(dt){
  updateTrails(dt);
  battlefieldWear.update(dt);
  for(const b of traces.burns){
    if(!b.visible) continue;
    const age=b.userData.age+=dt;
    b.material.opacity=.86*clamp((25-age)/5,0,1);
    if(age>=25) b.visible=false;
  }
  updateWreckage(dt);
  showdown.settle();
}
function clearTraces(){
  resetTrails();
  for(const pool of [traces.burns,traces.wrecks]) for(const obj of pool) obj.visible=false;
  clearWreckage();
}

