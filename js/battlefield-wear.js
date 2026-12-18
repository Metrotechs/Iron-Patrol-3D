'use strict';
// World-space presentation. Surface channels store the rut, packed shoulder,
// crater bowl and broken rim, independently of navigation and terrain height.
const battlefieldWear=(()=>{
  const span=240;
  const side=touchMode?384:640;
  const resolution=side/span;
  const data=new Uint8Array(side*side*4);
  const map=new THREE.DataTexture(data,side,side,THREE.RGBAFormat);
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  const uniforms={
    fieldWear:{value:map},fieldWearActive:{value:0},
    surfaceWeather:{value:new THREE.Vector2()},
    grassBlasts:{value:Array.from({length:4},()=>new THREE.Vector4())}
  };
  const surfaceGLSL=`
    uniform sampler2D fieldWear;
    uniform float fieldWearActive;
    vec4 wearAt(vec2 point){
      return texture2D(fieldWear,point/${span.toFixed(1)}+.5);
    }
  `;
  let clock=0,nextUpload=0,dirty=false,blastCursor=0,wakeCursor=0;
  let debrisCursor=0;
  let water,stones;
  const pose=new THREE.Object3D(),color=new THREE.Color();
  const wakes=Array.from({length:touchMode?14:28},()=>({age:2}));

  function paint(x,z,r,write){
    const left=Math.max(0,Math.floor((x-r+span*.5)*resolution));
    const right=Math.min(side-1,Math.floor((x+r+span*.5)*resolution));
    const bottom=Math.max(0,Math.floor((z-r+span*.5)*resolution));
    const top=Math.min(side-1,Math.floor((z+r+span*.5)*resolution));
    for(let j=bottom;j<=top;j++){
      const dz=(j+.5)/resolution-span*.5-z;
      for(let i=left;i<=right;i++){
        const dx=(i+.5)/resolution-span*.5-x;
        write((j*side+i)*4,dx,dz);
      }
    }
    dirty=true;
  }

  function track(x,z,dx,dz,heading,scale){
    const length=Math.hypot(dx,dz);
    if(length===0)return;
    const alongX=dx/length,alongZ=dz/length;
    const acrossX=Math.cos(heading),acrossZ=-Math.sin(heading);
    for(const side of [-1,1]){
      const cx=x+acrossX*1.08*scale*side,cz=z+acrossZ*1.08*scale*side;
      if(trailSurface(cx,cz)==='pavement')continue;
      paint(cx,cz,length*.5+.72*scale,(offset,px,pz)=>{
        // Measure to the swept contact patch, including when the hull slips.
        const t=clamp(px*alongX+pz*alongZ,-length*.5,length*.5);
        const r=Math.hypot(px-t*alongX,pz-t*alongZ)/scale;
        const rut=clamp(1-r/.46,0,1),lip=clamp(1-Math.abs(r-.43)/.23,0,1);
        data[offset]=Math.min(255,data[offset]+Math.round(185*rut));
        data[offset+1]=Math.max(data[offset+1],Math.round(190*lip));
      });
    }
  }

  function crater(x,z,scale){
    if(squad.active && !recon.nearby(x,z,true))return;
    const radius=1.46*scale;
    paint(x,z,radius*1.28,(offset,dx,dz)=>{
      const r=Math.hypot(dx,dz)/radius+Math.sin(dx*6.2+dz*4.7)*.067;
      const bowl=clamp((.94-r)*1.58,0,1);
      const rim=clamp(1-Math.abs(r-.83)/.29,0,1);
      data[offset+2]=Math.max(data[offset+2],Math.round(247*bowl));
      data[offset+3]=Math.max(data[offset+3],Math.round(215*rim));
    });
    const gust=uniforms.grassBlasts.value;
    gust[blastCursor].set(x,z,Math.min(radius*4.6,12),1);
    blastCursor=(blastCursor+1)%gust.length;
    scatter(x,z,radius);
    ripple(x,z,0,Math.min(1,scale),radius);
  }

  function makeStones(){
    const geometry=new THREE.IcosahedronGeometry(1,0);
    stones=new THREE.InstancedMesh(geometry,new THREE.MeshLambertMaterial({
      color:0x5c5042,flatShading:true
    }),touchMode?80:144);
    stones.name='Battlefield rubble';stones.count=0;stones.frustumCulled=false;
    stones.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    stones.receiveShadow=true;
    scene.add(stones);
  }

  function scatter(x,z,radius){
    const total=graphics.quality==='low'?2:touchMode?4:6;
    for(let i=0;i<total;i++){
      const a=i*2.4+x*.31+z*.89,r=radius*(.68+.17*(i%4));
      const px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r;
      if(Math.max(Math.abs(px),Math.abs(pz))>=ARENA)continue;
      const size=(.075+.04*(i%4))*Math.min(radius,2.2);
      pose.position.set(px,landscape.at(px,pz)+size*.22+.035,pz);
      pose.rotation.set(a*.76,a,a*.47);
      pose.scale.set(size*1.5,size*.67,size);
      pose.updateMatrix();
      stones.setMatrixAt(debrisCursor,pose.matrix);
      color.setHex(i%2?0xaba197:0x8e7b6c).multiplyScalar(1.72);
      stones.setColorAt(debrisCursor,color);
      stones.count=Math.max(stones.count,debrisCursor+1);
      debrisCursor=(debrisCursor+1)%stones.instanceMatrix.count;
    }
    stones.instanceMatrix.needsUpdate=stones.instanceColor.needsUpdate=true;
  }

  function ripple(x,z,heading,power,radius=.72){
    if(settings.reducedShake || reducedMotion.matches || graphics.weather==='snow')return;
    const wet=Math.max(wetRoad.value,uniforms.surfaceWeather.value.x*.64);
    if(wet<.46 || !isPaved(x,z))return;
    Object.assign(wakes[wakeCursor],{x,z,heading,power:power*wet,radius,age:0});
    wakeCursor=(wakeCursor+1)%wakes.length;
  }

  function makeWater(){
    const geometry=new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2);
    const material=new THREE.ShaderMaterial({
      uniforms:{noise:{value:terrainNoise},surfaceWeather:uniforms.surfaceWeather,wetRoad,nightLight},
      transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 offset,world;
        varying vec3 wave;
        void main(){
          offset=position.xz;wave=instanceColor;
          world=(modelMatrix*instanceMatrix*vec4(position,1.)).xz;
          vec3 transformed=position;
          #include <project_vertex>
        }`,
      fragmentShader:`
        uniform sampler2D noise;
        uniform vec2 surfaceWeather;
        uniform float wetRoad,nightLight;
        varying vec2 offset,world;
        varying vec3 wave;
        void main(){
          float r=length(offset);
          float t=wave.r;
          float grain=texture2D(noise,world*.78).b-.5;
          float front=.31+.52*t;
          float crest=1.-smoothstep(.018,.072,abs(r-front+grain*.13));
          float second=1.-smoothstep(.01,.045,abs(r-front+.19+grain*.1));
          float wet=max(wetRoad,surfaceWeather.x*.64);
          vec2 pos=vec2(world.x,-world.y);
          vec3 earth=texture2D(noise,pos/41.).rgb-.5;
          vec3 grit=texture2D(noise,pos/10.7).rgb-.5;
          float h=earth.b+earth.r*.23+grit.b*.32+grit.r*.1;
          float level=surfaceWeather.x*.077;
          float pool=1.-smoothstep(-.071+level,-.053+level,h);
          float alpha=(crest+.48*second)*(1.-t)*(.21+.79*pool)*wet;
          vec3 tint=mix(vec3(.46,.67,.79),vec3(.19,.31,.47),nightLight);
          gl_FragColor=vec4(tint,alpha*wave.g*.63);
          #include <encodings_fragment>
        }`
    });
    material.onBeforeCompile=shader=>landscape.drape(shader);
    const mesh=new THREE.InstancedMesh(geometry,material,wakes.length);
    mesh.name='Puddle wakes';mesh.frustumCulled=false;mesh.renderOrder=1;
    mesh.count=0;mesh.setColorAt(0,color);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }

  // Drive both old smoke and new ground spray from a slowly changing wind.
  // Use a fixed component for each weather so its prevailing direction reads.
  function wind(){
    const prevailing=graphics.weather==='dust'?1.75:raining()?-1:1;
    return prevailing*(.86+.2*Math.sin(weatherClock.value*.12)+.12*Math.sin(weatherClock.value*.41));
  }

  function update(dt){
    clock+=dt;
    if(dirty && clock>=nextUpload){
      map.needsUpdate=true;
      uniforms.fieldWearActive.value=1;
      nextUpload=clock+(touchMode?.15:.1);
      dirty=false;
    }
    const weather=uniforms.surfaceWeather.value;
    const wet=wetRoad.value>.35 && graphics.weather!=='snow';
    const snow=graphics.weather==='snow' || (state.arena==='arctic' && fronts.intensity>.2);
    weather.x=clamp(weather.x+dt*(wet?.018:snow?-.038:-.009),0,1);
    weather.y=clamp(weather.y+dt*(snow?.016:wet?-.038:-.012),0,1);
    for(const blast of uniforms.grassBlasts.value)blast.w=Math.max(0,blast.w-dt*1.65);
    if(water)water.count=0;
    if(settings.reducedShake || reducedMotion.matches){
      for(const w of wakes)w.age=2;
      return;
    }
    for(const w of wakes){
      w.age+=dt;
      if(w.age>=1.45)continue;
      const t=w.age/1.45,r=w.radius*(.65+1.44*t);
      pose.position.set(w.x,(renderer.capabilities.vertexTextures?0:landscape.at(w.x,w.z))+.084,w.z);
      pose.rotation.set(0,w.heading,0);
      pose.scale.set(r*1.42,1,r);
      pose.updateMatrix();
      water.setMatrixAt(water.count,pose.matrix);
      water.setColorAt(water.count++,color.setRGB(t,w.power,0));
    }
    if(water?.count)water.instanceMatrix.needsUpdate=water.instanceColor.needsUpdate=true;
  }

  function reset(){
    if(!water)water=makeWater();
    if(!stones)makeStones();
    data.fill(0);
    uniforms.fieldWearActive.value=0;
    uniforms.surfaceWeather.value.set(0,0);
    for(const blast of uniforms.grassBlasts.value)blast.set(0,0,0,0);
    for(const w of wakes)w.age=2;
    if(water)water.count=0;
    if(stones)stones.count=0;
    clock=nextUpload=wakeCursor=blastCursor=debrisCursor=0;
    dirty=false;
  }
  return {track,crater,ripple,update,reset,wind,uniforms,surfaceGLSL};
})();
