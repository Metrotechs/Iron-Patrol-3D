'use strict';
// A single clock drives wind, cloud shadows, snow and puddles. The main loop
// advances it only while the scene is animated, including the menu preview.
const weatherClock={value:0},snowCover={value:0},cloudStrength={value:0};
const cycleSeconds=180,cycleAngle=[0,0,0];
const goldenHour={sky:0xffceaa,ground:0x956360,fill:.85,sun:0xffa35f,key:3.13,fog:0xe2946d,near:39,far:110};
const twilight={sky:0xb4acee,ground:0x755f8e,fill:.72,sun:0xff9398,key:1.38,fog:0x786d97,near:40,far:113};
// Each stop gives the time, sky palette, lamp brightness and elevation.
// The two ends of the orbit meet at the same angle and light levels.
const daylightStops=[
  [0,conditions.clear,0,34],[21,conditions.clear,0,48],
  [46,goldenHour,.12,22],[59,twilight,.63,19],
  [76,conditions.night,1,35],[109,conditions.night,1,40],
  [126,twilight,.72,21],[142,goldenHour,.09,24],[180,conditions.clear,0,34]
].map(([time,s,lamps,height])=>({
  time,lamps,height,fill:s.fill,key:s.key,near:s.near,far:s.far,
  sky:new THREE.Color(s.sky),ground:new THREE.Color(s.ground),
  sun:new THREE.Color(s.sun),fog:new THREE.Color(s.fog)
}));
function yardLights(level){
  nightLight.value=level;
  // Keep one shader variant through each sunrise and sunset.
  headlamp.visible=level>0 || graphics.weather==='cycle';
  workLights.visible=level>0;
  glowPool.opacity=(wetRoad.value?.34:.68)*level;
  lampGlass.color.setRGB(3.1*level,1.9*level,.68*level);
  headlightGlow.opacity=wetRoad.value?.39+.38*level:.09+.69*level;
}
function updateDayCycle(seconds){
  const t=seconds%cycleSeconds;
  let i=1;
  while(daylightStops[i].time<t)i++;
  const a=daylightStops[i-1],b=daylightStops[i];
  const u=THREE.MathUtils.smoothstep(t,a.time,b.time);
  const lerp=THREE.MathUtils.lerp;
  hemi.color.copy(a.sky).lerp(b.sky,u);
  hemi.groundColor.copy(a.ground).lerp(b.ground,u);
  hemi.intensity=lerp(a.fill,b.fill,u);
  sun.color.copy(a.sun).lerp(b.sun,u);
  sun.intensity=lerp(a.key,b.key,u);
  scene.background.copy(a.fog).lerp(b.fog,u);
  scene.fog.color.copy(scene.background);
  scene.fog.near=lerp(a.near,b.near,u);
  scene.fog.far=lerp(a.far,b.far,u);
  const bearing=Math.atan2(23,-55)+TAU*t/cycleSeconds;
  cycleAngle[0]=Math.cos(bearing)*60;
  cycleAngle[1]=lerp(a.height,b.height,u);
  cycleAngle[2]=Math.sin(bearing)*60;
  yardLights(lerp(a.lamps,b.lamps,u));
}

// Flurries use one draw. The GPU moves the flakes from fixed, seeded starting
// positions, so neither a frame nor a restart needs to build a particle list.
const flakeCount=7400;
function makeSnow(){
  const rand=seededVisuals(832);
  const data=new Float32Array(flakeCount*3);
  for(let i=0;i<data.length;i+=3){
    data[i]=rand()*124-62;data[i+1]=rand()*24;data[i+2]=rand()*124-62;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(data,3));
  const mat=new THREE.ShaderMaterial({
    uniforms:{weatherClock,weatherCenter:{value:weatherCenter}},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float weatherClock;
      uniform vec2 weatherCenter;
      varying float opacity;
      void main(){
        float weight=fract(position.x*73.83+position.z*19.7);
        float drift=weatherClock*(.74+.35*weight);
        vec3 p=position;
        p.y=mod(p.y-drift*(2.1+weight),24.);
        p.x=mod(p.x+62.-weatherCenter.x-drift*1.81,124.)-62.+weatherCenter.x+sin(drift*1.6+p.z)*.48;
        p.z=mod(p.z+62.-weatherCenter.y,124.)-62.+weatherCenter.y+cos(drift+p.x)*.54;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((72.+weight*90.)/max(1.,-eye.z),1.8,8.);
        opacity=(.51+.38*weight)*smoothstep(.6,3.,-eye.z)*(1.-smoothstep(44.,80.,-eye.z));
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.93,.97,1.,opacity*(1.-smoothstep(.17,.5,r)));
      }`
  });
  const flakes=new THREE.Points(geo,mat);
  flakes.frustumCulled=false;
  scene.add(flakes);
  return flakes;
}
const snowfall=makeSnow();
