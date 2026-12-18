'use strict';
// Preset weather is cosmetic. Match visibility follows the shared clock in fronts.js.
const weatherRandom=seededVisuals(287);
const rainCount=4800;
const drops=new Float32Array(rainCount*6);
for(let i=0;i<drops.length;i+=6){
  drops[i]=weatherRandom()*120-60;drops[i+1]=weatherRandom()*22;
  drops[i+2]=weatherRandom()*120-60;
}
const streaks=new THREE.BufferGeometry();
streaks.setAttribute('position',new THREE.BufferAttribute(drops,3).setUsage(THREE.DynamicDrawUsage));
const drizzle=new THREE.LineSegments(streaks,new THREE.LineBasicMaterial({
  color:0xb6eaff,transparent:true,opacity:.32,depthWrite:false,blending:THREE.AdditiveBlending
}));
drizzle.frustumCulled=false;scene.add(drizzle);
const vaporMap=canvasTexture(128,(g,s)=>{
  for(let i=0;i<120;i++){
    const a=weatherRandom()*TAU,r=weatherRandom()*42,x=64+r*Math.cos(a),y=64+r*Math.sin(a);
    const grad=g.createRadialGradient(x,y,0,x,y,10+12*weatherRandom());
    grad.addColorStop(0,'#ffffff78');grad.addColorStop(1,'#ffffff00');
    g.fillStyle=grad;g.fillRect(0,0,s,s);
  }
});
const wind=new THREE.Group();
for(let i=0;i<42;i++){
  const material=new THREE.SpriteMaterial({map:vaporMap,depthWrite:false,transparent:true,fog:false});
  const puff=new THREE.Sprite(material);
  puff.position.set(weatherRandom()*120-60,1+weatherRandom()*3,weatherRandom()*120-60);
  puff.scale.set(13+weatherRandom()*23,4+weatherRandom()*8,1);
  material.rotation=weatherRandom()*.36-.18;
  wind.add(puff);
}
scene.add(wind);
const headlamp=new THREE.SpotLight(0xffecb0,9,18,.53,.72,1.6);
scene.add(headlamp,headlamp.target);
function setAtmosphere(){
  const {weather,quality}=graphics;
  const scale=qualityLevels[quality].density;
  const night=weather==='night' || weather==='storm',wet=raining(),dust=weather==='dust';
  wetRoad.value=wet?1:0;
  // A change in snow cover replaces the surface beneath the old prints.
  const snow=weather==='snow' || state.arena==='arctic';
  if(!!snowCover.value!==snow)resetTrails();
  snowCover.value=snow?1:0;
  snowfall.visible=weather==='snow';
  snowfall.geometry.setDrawRange(0,Math.floor(flakeCount*scale));
  yardLights(night?1:weather==='sunset'?.29:0);
  cloudStrength.value=quality==='low' || night?0:wet || dust?.11:.25;
  drizzle.visible=wet;
  drizzle.material.opacity=night?.145:.32;
  streaks.setDrawRange(0,Math.floor(rainCount*scale)*2);
  wind.visible=dust || wet || night;
  wind.children.forEach((m,i)=>{
    m.visible=i<wind.children.length*scale;
    m.material.color.setHex(dust?0xe9be84:0xb3d5ee);
    m.material.opacity=dust?.19:wet?.045:.035;
  });
  updateWeather(0);
}
// Keep the same precipitation density and draw budget in both modes. Wrap
// particles in world space as the camera approaches an expanded map edge.
const weatherCenter=new THREE.Vector2();
function wrapWeather(value,center){
  if(value<center-60)return value+120;
  if(value>center+60)return value-120;
  return value;
}
function updateWeather(dt){
  weatherClock.value+=dt;
  const shift=Math.max(0,ARENA-60);
  weatherCenter.set(clamp(camTarget.x,-shift,shift),clamp(camTarget.z,-shift,shift));
  if(graphics.weather==='cycle'){
    updateDayCycle(state.mode==='menu'?weatherClock.value+43:state.time);
  }
  frontArt.weather();
  if(headlamp.visible){
    const {pos,h}=player;
    const x=Math.sin(h),z=Math.cos(h);
    headlamp.position.set(pos.x+x*1.72,.86+landscape.at(pos.x,pos.z),pos.z+z*1.72);
    const tx=pos.x+x*5.8,tz=pos.z+z*5.8;
    headlamp.target.position.set(tx,landscape.at(tx,tz),tz);
    headlamp.intensity=player.alive?14*nightLight.value:0;
  }
  if(drizzle.visible){
    for(let i=0;i<streaks.drawRange.count*3;i+=6){
      const length=.58+(i%17)*.055;
      drops[i+1]-=dt*(23+length*6);
      if(drops[i+1]<0){drops[i+1]+=22;drops[i]=weatherRandom()*120-60;}
      drops[i]=wrapWeather(drops[i]-dt*8,weatherCenter.x);
      drops[i+2]=wrapWeather(drops[i+2],weatherCenter.y);
      drops[i+3]=drops[i]+length*.28;drops[i+4]=drops[i+1]+length;
      drops[i+5]=drops[i+2]-length*.16;
    }
    // The preset and the storm front each limit the active prefix. Leave
    // inactive drops in GPU memory instead of uploading the entire buffer.
    const position=streaks.attributes.position;
    if(streaks.drawRange.count){
      position.updateRange.count=streaks.drawRange.count*3;
      position.needsUpdate=true;
    }
  }
  if(wind.visible)wind.children.forEach((m,i)=>{
    m.position.x+=dt*(graphics.weather==='dust'?6:1.2)*(1+i%4*.16);
    m.position.x=wrapWeather(m.position.x,weatherCenter.x);
    m.position.z=wrapWeather(m.position.z,weatherCenter.y);
  });
}

const chips=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),
  new THREE.MeshLambertMaterial({color:0x5c4b3e,flatShading:true}),128);
chips.frustumCulled=false;chips.count=0;scene.add(chips);
const fragments=[],chipPose=new THREE.Object3D();
function debris(x,z,scale){
  heat.x=x;heat.z=z;heat.t=.46;
  const rand=weatherRandom;
  const n=Math.ceil(qualityLevels[graphics.quality].density*22);
  for(let i=0;i<n;i++){
    if(fragments.length>=128)fragments.shift();
    const a=rand()*TAU,s=(2+rand()*5)*scale;
    fragments.push({x,y:.9,z,vx:Math.cos(a)*s,vy:2+rand()*7,vz:Math.sin(a)*s,
      size:(.045+.12*rand())*scale,spin:a,t:1.6,hit:false});
  }
}
function animateDebris(dt){
  heat.t=Math.max(0,heat.t-dt);
  chips.count=0;
  for(let i=fragments.length-1;i>=0;i--){
    const f=fragments[i];
    f.t-=dt;
    if(f.t<=0){fragments.splice(i,1);continue;}
    f.x+=f.vx*dt;f.z+=f.vz*dt;
    f.vy-=18*dt;f.y+=f.vy*dt;
    if(f.y<.12){
      f.y=.12;f.vy=f.hit?0:-f.vy*.32;f.hit=true;f.vx*=.4;f.vz*=.4;
    }
    const s=f.size*Math.min(1,f.t*3);
    chipPose.scale.set(s*1.5,s,s*.7);
    chipPose.position.set(f.x,f.y+landscape.at(f.x,f.z),f.z);
    chipPose.rotation.set(f.t*8,f.spin+f.t*10,f.spin);
    chipPose.updateMatrix();chips.setMatrixAt(chips.count++,chipPose.matrix);
  }
  if(chips.count)chips.instanceMatrix.needsUpdate=true;
}
