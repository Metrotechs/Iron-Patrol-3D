'use strict';
// Each wreck is a transform and a clock. The whole battlefield shares four
// instanced draws, even when all eight wrecks are burning simultaneously.
const wreckage=(()=>{
  const slots=Array.from({length:traces.maxWrecks},()=>new THREE.Group());
  // Offsets in hull space. Loose track shoes trail the front wheels.
  // x, y, z, width, height, depth, yaw, color, pitch, roll
  const parts=[
    [0,.26,0,1.84,.44,2.69,0,0x38383a,.036,-.055],
    [0,.51,0,1.99,.21,2.57,0,0x504744,.06,-.055],
    [0,.46,1.32,1.78,.27,.36,0,0x483832,.47,-.09],
    [-.07,.59,-1.16,1.54,.14,.68,-.06,0x201f21,-.05,.07],
    [0,.63,.07,1.22,.23,1.17,0,0x1d1b1b,0,.08]
  ];
  for(let j=0;j<5;j++)parts.push([0,.697,-.91-.119*j,1.28,.06,.063,-.06,0x62504a,0,.046]);
  for(const side of [-1,1]){
    parts.push([side,.29,-.1,.48,.38,2.52,0,0x18191b,0,0],
      [side,.11,.04,.5,.14,2.85,0,0x252328,0,0],
      [side,.57,-.57,.56,.12,1.67,0,0x504544,side*.11,side*.15],
      [side*1.1,.37,.95,.55,.11,1.21,side*.19,0x57413b,.39,-.11]);
    for(let j=0;j<5;j++){
      const z=j*.53-1.08,tilt=j===4?.21:0;
      parts.push([side*1.21,.284,z,.14,.42,.42,0,0x3f3936,.75+tilt,0],
        [side*1.29,.284,z,.07,.19,.19,0,0x796156,.43+tilt,0]);
    }
    for(let j=0;j<4;j++)parts.push([side*(1.11+j*.12),.08,1.37+j*.23,.44,.085,.2,
      side*(.22+j*.21),0x363434,.11,j*.09]);
  }
  // A dislodged mantlet and drooping gun stay attached unless the boss
  // sequence is already drawing the actual turret in flight.
  const turretStart=parts.length;
  parts.push([-.21,.85,.08,1.62,.51,1.41,.59,0x5c5148,.13,-.23],
    [-.26,1.1,.04,1.32,.09,1.24,.59,0x2a2627,.13,-.23],
    [-.52,1.24,-.06,.64,.12,.57,.31,0x524846,.22,-.31],
    [.18,.82,.66,.66,.33,.57,.59,0x362f2b,.24,-.18],
    [.71,.56,1.48,.19,.19,1.91,.59,0x493d36,.28,0],
    [1.22,.29,2.23,.28,.28,.45,.59,0x242328,.28,0]);
  const armor=new THREE.BoxGeometry(1,1,1,2,1,2);
  const vertices=armor.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getZ(i);
    if(x && z)vertices.setXYZ(i,x*.82,vertices.getY(i),z*.82);
  }
  armor.computeVertexNormals();
  function batch(limit,geometry,material,order){
    const mesh=new THREE.InstancedMesh(geometry,material,traces.maxWrecks*limit);
    mesh.count=0;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0,new THREE.Color());
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.renderOrder=order;
    scene.add(mesh);
    return mesh;
  }
  function billboards(n,map,order,blending=THREE.NormalBlending){
    return batch(n,new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
      map,transparent:true,depthWrite:false,blending
    }),order);
  }
  const scrap=batch(parts.length,armor,new THREE.MeshLambertMaterial({map:wearMap}),0);
  scrap.castShadow=true;
  const coals=billboards(12,glowTex,1,THREE.AdditiveBlending);
  // Sample upward at two speeds. Curling the slower field through the
  // faster one separates the burning fuel into forks and loose tips.
  const flames=batch(3,new THREE.PlaneGeometry(),new THREE.ShaderMaterial({
    ...volumeLight.smokeBlend,transparent:true,depthWrite:false,
    uniforms:{noiseMap:{value:terrainNoise}},
    vertexShader:`
      varying vec2 coord;
      varying vec3 fuel;
      void main(){
        coord=uv;fuel=instanceColor;
        vec3 transformed=position;
        #include <project_vertex>
      }`,
    fragmentShader:`
      varying vec2 coord;
      varying vec3 fuel;
      uniform sampler2D noiseMap;
      void main(){
        float h=coord.y;
        float x=2.*coord.x-1.;
        vec2 p=vec2(x*.14+fuel.y,h*.6-fuel.x*.68);
        vec2 billow=texture2D(noiseMap,p).br-.5;
        float curl=texture2D(noiseMap,p*2.14+billow*.34+vec2(0.,fuel.x*.43)).b-.5;
        float tip=abs(x+billow.x*(.45+h*1.85)+curl*.43);
        float body=.9-tip*.88-h*.95+billow.x*.58+curl*1.38+billow.y*.32;
        float fade=smoothstep(.0,.21,h)*(1.-smoothstep(.76,1.,h))
          *(1.-smoothstep(.65,1.,abs(x)));
        vec3 rgb=mix(vec3(.82,.041,.003),vec3(2.4,.43,.013),smoothstep(.0,.35,body));
        rgb=mix(rgb,vec3(4.,2.28,.49),smoothstep(.32,.66,body));
        gl_FragColor=vec4(rgb,fade*smoothstep(-.1,.16,body)*fuel.z);
        #include <encodings_fragment>
      }`
  }),2);
  const smoke=billboards(8,vaporMap,3);
  Object.assign(smoke.material,volumeLight.smokeBlend);
  // Each puff fades independently without allocating a material per puff.
  const fade=new THREE.InstancedBufferAttribute(new Float32Array(smoke.instanceMatrix.count),1);
  smoke.geometry.setAttribute('puffFade',fade.setUsage(THREE.DynamicDrawUsage));
  smoke.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float puffFade; varying float opacityScale;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nopacityScale=puffFade;');
    shader.fragmentShader='varying float opacityScale;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.a*=opacityScale;');
    volumeLight.smoke(shader);
  };
  const batches=[scrap,coals,flames,smoke];
  return {slots,parts,turretStart,scrap,coals,flames,smoke,batches,fade,random:seededVisuals(4197)};
})();

const wreckPose=new THREE.Object3D(),wreckTint=new THREE.Color();
function stampWreck(mesh,x,y,z,width,height,depth=1){
  wreckPose.position.set(x,y+landscape.at(x,z),z);
  wreckPose.scale.set(width,height,depth);
  wreckPose.updateMatrix();
  mesh.setMatrixAt(mesh.count,wreckPose.matrix);
  mesh.setColorAt(mesh.count++,wreckTint);
}
function faceWreckParticle(view,angle){
  wreckPose.quaternion.copy(view.quaternion);
  wreckPose.rotateZ(angle);
}
function clearWreckage(){
  for(const mesh of wreckage.batches)mesh.count=0;
}
function updateWreckage(dt,view=camera){
  clearWreckage();
  const {parts,scrap,coals,flames,smoke,fade}=wreckage;
  const density=qualityLevels[graphics.quality].density;
  const damp=raining()?.72:graphics.weather==='snow'?.84:1;
  const breeze=graphics.weather==='dust'?1.7:raining()?-1:1;
  for(const w of traces.wrecks){
    if(!w.visible)continue;
    const age=w.userData.age+=dt;
    if(age>=6 && !battlefields.active()){w.visible=false;continue;}
    const {x,z}=w.position,s=w.scale.x,h=w.rotation.y,phase=w.userData.phase;
    w.position.y=battlefields.active()?-.18*clamp(age-5,0,1)*s:Math.min(0,5-age)*1.58*s;
    const cos=Math.cos(h),sin=Math.sin(h);
    const clock=settings.reducedShake || reducedMotion.matches?0:age;
    const heat=damp*clamp((4.4-age)/3.4,0,1);
    const end=w.userData.detached?wreckage.turretStart:parts.length;
    for(let j=0;j<end;j++){
      const [dx,y,dz,width,height,depth,yaw,color,pitch,roll]=parts[j];
      wreckPose.rotation.set(pitch,h+yaw,roll,'YXZ');
      wreckTint.setHex(color);
      if(y>.4){
        const glow=heat*(j>=5 && j<10?2.1:.18+.11*Math.sin(j+clock*12));
        wreckTint.r+=glow;wreckTint.g+=glow*.113;
      }
      stampWreck(scrap,x+s*(dx*cos+dz*sin),w.position.y+y*s,
        z+s*(dz*cos-dx*sin),width*s,height*s,depth*s);
    }

    const fire=damp*clamp((4.4-age)/2.4,0,1);
    if(fire>0){
      const pulse=1+.09*Math.sin(17*clock+phase)+.07*Math.sin(28*clock-phase);
      const light=fire*pulse*(.18+nightLight.value*.34);
      const radius=s*(5+nightLight.value*2.9)*pulse;
      wreckTint.setRGB(light,light*.19,light*.023);
      wreckPose.rotation.set(-Math.PI/2,0,0);
      stampWreck(coals,x,.09,z,radius,radius);
      wreckTint.setRGB(1.35*fire,.18*fire,.01*fire);
      faceWreckParticle(view,0);
      stampWreck(coals,x,s,z,2.69*s*fire,1.96*s*fire);
      for(let i=0;i<(density<.5?2:3);i++){
        const t=phase+clock*(13+2*i)+i*2;
        const dx=i===0?0:i===1?-.47:.47;
        const height=s*fire*(i===0?2.83:2.07)*(1+.19*Math.sin(t));
        const width=s*Math.sqrt(fire)*(i===0?1.87:1.28);
        wreckTint.setRGB(clock,phase+i*.36,Math.min(1,fire*2));
        faceWreckParticle(view,.14*Math.cos(.7*t)-.11*breeze);
        stampWreck(flames,x+s*(dx+.07*Math.sin(t)),s*.62+height*.39,
          z+s*(i*.41-.85),width,height);
      }
      for(let i=0;i<Math.ceil(10*density);i++){
        const angle=phase+2.4*i,t=(age*(1+.08*(i%4))+.618*i)%1;
        const drift=breeze*1.47*t*t+(.6+t)*Math.cos(angle);
        const size=s*fire*(1-t*t);
        wreckTint.setRGB(4.5,1.65,.15);
        faceWreckParticle(view,-drift*.35);
        stampWreck(coals,x+s*drift,(.72+t*3.6)*s,z+s*(Math.sin(angle)-1.85*t),
          .25*size,.48*size);
      }
    }

    // Analytic motion makes a long frame or pause skip to the right point
    // in the plume. No emission backlog and no extra gameplay random draws.
    const puffs=3+Math.ceil(5*density),interval=2.4/puffs;
    const recent=Math.floor(age/interval);
    for(let i=0;i<puffs;i++){
      const born=(recent-i)*interval,t=(age-born)/2.4;
      if(born<0 || born>=3.6 || t>=1)continue;
      const drift=breeze*(.33+3.1*t)+.39*Math.sin(phase+8*born+3*t);
      const size=s*(2.34+3.69*t);
      fade.setX(smoke.count,(squad.command?.42:.78)*clamp(t*7,0,1)*(1-t*t)*clamp(3.6-born,0,1));
      const soot=.009+.08*t*t+nightLight.value*.21*t;
      wreckTint.setRGB(soot+.024*fire*(1-t),soot,soot*1.06);
      faceWreckParticle(view,phase+born*3+t);
      stampWreck(smoke,x+s*drift,s*(1.7+t*5),z-s*(.93+1.95*t),size,size);
    }
  }
  if(smoke.count)fade.needsUpdate=true;
  for(const mesh of wreckage.batches)if(mesh.count){
    mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  }
}
