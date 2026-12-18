'use strict';
// Each wreck is a transform and a clock. The whole battlefield shares four
// instanced draws, even when all eight wrecks are burning simultaneously.
const wreckage=(()=>{
  const slots=Array.from({length:traces.maxWrecks},()=>new THREE.Group());
  const parts=[
    // x, y, z, width, height, depth, yaw, color
    [0,.19,0,1.85,.35,2.4,.08,0x332b28],
    [-1,.26,.15,.48,.38,2.8,-.18,0x191a1c],
    [1,.16,-.25,.5,.26,2.45,.25,0x232226],
    [-.34,.42,-.3,.96,.46,.91,.7,0x50413b],
    [.44,.41,.25,.32,.14,.8,-.32,0x773721],
    [-.52,.42,.8,.67,.15,.19,.4,0x542821],
    [.34,.47,-.63,.71,.2,.91,.32,0x262425],
    [.65,.39,.74,.59,.19,.34,-.16,0x343232],
    [-.59,.37,.55,.38,.2,.68,.79,0x1a191b],
    [-.14,.45,-1.29,.2,.2,1.4,-.53,0x1f1b1a]
  ];
  const flameMap=canvasTexture(128,g=>{
    // A forked tip and a hot, pale core stay readable at phone scale.
    const ramp=g.createLinearGradient(0,10,0,119);
    ramp.addColorStop(0,'#ff722000');
    ramp.addColorStop(.35,'#ff4f0ac0');
    ramp.addColorStop(.75,'#ff8108');
    ramp.addColorStop(1,'#ffb62b00');
    g.fillStyle=ramp;
    g.beginPath();
    g.moveTo(65,123);
    g.bezierCurveTo(12,120,7,89,27,51);
    g.quadraticCurveTo(27,70,41,77);
    g.bezierCurveTo(26,42,76,36,68,2);
    g.bezierCurveTo(100,35,72,55,88,69);
    g.quadraticCurveTo(101,61,99,40);
    g.bezierCurveTo(130,84,109,115,65,123);
    g.fill();
    g.fillStyle='#ffe976';
    g.beginPath();
    g.moveTo(67,114);
    g.bezierCurveTo(30,113,38,76,59,64);
    g.quadraticCurveTo(60,79,70,76);
    g.quadraticCurveTo(66,60,76,50);
    g.bezierCurveTo(77,78,116,101,67,114);
    g.fill();
  });
  flameMap.encoding=THREE.sRGBEncoding;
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
  const scrap=batch(parts.length,new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),0);
  scrap.castShadow=true;
  const coals=billboards(12,glowTex,1,THREE.AdditiveBlending);
  const flames=billboards(3,flameMap,2);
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
  return {slots,parts,scrap,coals,flames,smoke,batches,fade,random:seededVisuals(4197)};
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
    w.position.y=battlefields.active()?-.18*clamp(age-5,0,1)*s:Math.min(0,5-age)*s;
    const cos=Math.cos(h),sin=Math.sin(h);
    for(const [dx,y,dz,width,height,depth,yaw,color] of parts){
      wreckPose.rotation.set(.1,h+yaw,.12,'YXZ');
      wreckTint.setHex(color);
      stampWreck(scrap,x+s*(dx*cos+dz*sin),w.position.y+y*s,
        z+s*(dz*cos-dx*sin),width*s,height*s,depth*s);
    }

    const fire=damp*clamp((4.4-age)/2.4,0,1);
    if(fire>0){
      const pulse=1+.09*Math.sin(17*age+phase)+.07*Math.sin(28*age-phase);
      const light=fire*pulse*(.18+nightLight.value*.34);
      const radius=s*(5+nightLight.value*2.9)*pulse;
      wreckTint.setRGB(light,light*.19,light*.023);
      wreckPose.rotation.set(-Math.PI/2,0,0);
      stampWreck(coals,x,.09,z,radius,radius);
      wreckTint.setRGB(1.35*fire,.18*fire,.01*fire);
      faceWreckParticle(view,0);
      stampWreck(coals,x,s,z,2.69*s*fire,1.96*s*fire);
      for(let i=0;i<(density<.5?2:3);i++){
        const t=phase+age*(13+2*i)+i*2;
        const dx=i===0?0:i===1?-.47:.47;
        const height=s*fire*(i===0?2.48:1.49)*(1+.19*Math.sin(t));
        const width=s*Math.sqrt(fire)*(i===0?1.64:1.08);
        wreckTint.setRGB(2.9*pulse,1.32*pulse,.68);
        faceWreckParticle(view,.14*Math.cos(.7*t)-.11*breeze);
        stampWreck(flames,x+s*(dx+.07*Math.sin(t)),1.1*s,
          z+s*(i*.18-.33),width,height);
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
      const size=s*(1.97+3.31*t);
      fade.setX(smoke.count,.71*clamp(t*7,0,1)*(1-t*t)*clamp(3.6-born,0,1));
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
