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
  // On HDR the pavement receives falloff from the physical fixture
  // positions. Keep the baked pools as the direct renderer's light source.
  glowPool.opacity=(pipeline?(wetRoad.value?.097:.22):(wetRoad.value?.31:.49))*level;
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

// Four soft exhaust plumes share one camera-facing draw. Advection uses
// the same paused clock and noise as the cloud shadows and road puddles.
function roofVapor(){
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{...volumeLight.uniforms,noiseField:{value:terrainNoise},weatherClock,nightLight,wetRoad},
    vertexShader:`
      varying vec2 v;
      varying vec3 vaporPos;
      varying float seed;
      void main(){
        vec3 base=instanceMatrix[3].xyz;
        seed=base.x*.11+base.z*.07;
        v=uv;
        base+=vec3(-uv.y*uv.y*3.1,uv.y*5.,uv.y*.77);
        vec4 p=modelViewMatrix*vec4(base,1.);
        p.x+=position.x*(1.3+uv.y*4.8);
        vaporPos=cameraPosition+(vec4(p.xyz,0.)*viewMatrix).xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:volumeLight.vapor+`
      uniform sampler2D noiseField;
      uniform float weatherClock,nightLight,wetRoad;
      varying vec2 v;
      varying float seed;
      void main(){
        float time=weatherClock*(.28+.15*wetRoad);
        vec2 uv=vec2(v.x*.27,(v.y-time)*.59)+seed;
        float roll=texture2D(noiseField,uv).b-.5;
        float billow=texture2D(noiseField,uv*2.23+time*.07).b-.5;
        float edge=abs(v.x-.5+roll*1.5*v.y)+billow*.56;
        float fade=smoothstep(0.,.06,v.y)*(1.-smoothstep(.18,.98,v.y));
        float density=(1.-smoothstep(.03,.42,edge))*fade*clamp(.33+roll*2.+billow,.0,.6);
        vec3 steam=mix(vec3(.74,.71,.66),vec3(.17,.235,.32),nightLight);
        if(beamPower>0.){
          float exposed=.5+(v.x-.5)*(mat3(viewMatrix)*beamDir).x;
          steam+=backlight(density,exposed)*2.1;
        }
        gl_FragColor=vec4(steam,density);
      }`
  });
  const parts=[];
  for(const x of [-15,15])for(const z of [-6.95,6.95])parts.push([x,4.79,z,1,1,1]);
  return partsBatch(worldGroup,material,parts,false,new THREE.PlaneGeometry()).removeFromParent();
}
// Allocate once alongside the snow. Rebuilding on deployment would also
// consume the simulation's seeded random numbers for Three.js object IDs.
const depotVapor=roofVapor();
