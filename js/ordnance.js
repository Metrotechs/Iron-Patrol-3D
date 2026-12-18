'use strict';
// The driver may still be drawing the previous frame when a burst changes.
// Three attribute identities give it three GPU buffers per stream. All three
// share the same CPU array, so the simulation writes each instance once.
function combatUpload(mesh,extra){
  function stream(a){
    const next=()=>new THREE.InstancedBufferAttribute(a.array,a.itemSize);
    return [a,next(),next()].map(b=>b.setUsage(THREE.DynamicDrawUsage));
  }
  const matrix=stream(mesh.instanceMatrix);
  const color=mesh.instanceColor && stream(mesh.instanceColor);
  const value=extra && stream(mesh.geometry.getAttribute(extra));
  let frame=0;
  function ready(buffers){
    const a=buffers[frame];
    a.updateRange.count=mesh.count*a.itemSize;
    a.needsUpdate=true;
    return a;
  }
  return ()=>{
    if(!mesh.count)return;
    mesh.instanceMatrix=ready(matrix);
    if(color)mesh.instanceColor=ready(color);
    if(value)mesh.geometry.setAttribute(extra,ready(value));
    frame=(frame+1)%matrix.length;
  };
}

// Blast layers share a fixed set of draws across a chain reaction. All ages and
// trajectories live here, outside weapon range tests and the random drop roll.
const ordnance=(()=>{
  const maxBursts=touchMode?5:10,cap=touchMode?40:96;
  const blasts=[],pieces=[],pose=new THREE.Object3D(),ink=new THREE.Color();
  const random=seededVisuals(2801);

  function batch(name,geo,material,limit,order){
    const mesh=new THREE.InstancedMesh(geo,material,limit);
    mesh.name=name;mesh.renderOrder=order;mesh.frustumCulled=false;
    mesh.count=0;mesh.setColorAt(0,ink);
    scene.add(mesh);
    return mesh;
  }
  function layer(vertexShader,fragmentShader){
    return new THREE.ShaderMaterial({
      ...volumeLight.smokeBlend,transparent:true,depthWrite:false,
      uniforms:{grain:{value:terrainNoise}},
      vertexShader:'varying vec2 disc; varying vec3 phase;\n'+vertexShader,
      fragmentShader:'varying vec2 disc; varying vec3 phase; uniform sampler2D grain;\n'+fragmentShader
    });
  }

  // Billow normals curl the texture back around each edge. Successive
  // layers rise through the fuel-rich lower part and break up into soot.
  const facingQuad=`
    void main(){
      disc=position.xy;
      phase=instanceColor;
      vec4 center=modelViewMatrix*instanceMatrix[3];
      center.xy+=disc*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
      gl_Position=projectionMatrix*center;
    }`;
  const plume=batch('Fireballs',new THREE.PlaneGeometry(2,2),layer(facingQuad,`
    void main(){
      float age=phase.x;
      vec2 p=disc;
      float r=dot(p,p);
      if(r>1.)discard;
      float facing=sqrt(1.-r);
      vec2 roll=p*(.33-.16*facing)+vec2(phase.y,phase.z-age*.34);
      vec2 curl=vec2(texture2D(grain,roll*.74).b,texture2D(grain,roll*.8+.47).b)-.5;
      vec2 eddy=roll+curl*.29;
      float hot=texture2D(grain,eddy*1.23-vec2(.07,age*.18)).b-.5;
      float detail=texture2D(grain,eddy*3.3+hot*.28+age*.14).b-.5;
      float billow=curl.x*2.2+curl.y+hot*1.95+detail*.92;
      float body=.90-r+1.45*billow;
      float opacity=(1.-smoothstep(.82,1.,r))*smoothstep(.02,.57,body)*smoothstep(0.,.06,age)*(1.-smoothstep(.54,1.,age));
      if(opacity<.003)discard;
      // Dark rolling folds surround a brief white ignition core.
      float ember=clamp(.73-age*1.08+.25*facing-.38*r-.16*p.y+1.22*billow,0.,1.);
      vec3 soot=vec3(.037,.029,.032)*(.9+p.y*.42+facing*.4+billow*.65);
      vec3 color=mix(soot,vec3(.58,.037,.006),smoothstep(.13,.40,ember));
      color=mix(color,vec3(1.85,.245,.01),smoothstep(.36,.66,ember));
      color=mix(color,vec3(3.3,1.55,.20),smoothstep(.61,.93,ember));
      color+=vec3(.62,.85,.98)*smoothstep(.9,1.,ember);
      gl_FragColor=vec4(color,opacity);
      #include <encodings_fragment>
    }`),maxBursts*10,2);
  const ripple=layer(`
    void main(){
      phase=instanceColor;
      disc=position.xz;
      vec3 transformed=position;
      #include <project_vertex>
    }`,`
    void main(){
      float r=length(disc);
      vec2 wind=texture2D(grain,disc*(.38+phase.x*.39)+phase.y).br-.5;
      float dust=wind.x*1.8+wind.y;
      float front=1.-r+.12*dust;
      float bow=1.-smoothstep(.005,.033,abs(front-.11));
      float shell=smoothstep(.04,.14,front)*(1.-smoothstep(.15,.44,front));
      float fade=1.-smoothstep(.04,1.,phase.x);
      float alpha=(.48*bow+.36*shell)*fade*clamp(.68+1.75*dust,0.,1.);
      vec3 dirt=mix(vec3(.68,.44,.24),vec3(.81,.91,1.),phase.z);
      vec3 color=dirt*(1.1+bow*.82)+vec3(2.,.66,.09)*fade*fade;
      gl_FragColor=vec4(color,alpha);
      #include <encodings_fragment>
    }`);
  ripple.onBeforeCompile=shader=>landscape.drape(shader);
  const wave=batch('Pressure waves',new THREE.RingGeometry(.44,1,64,4).rotateX(-Math.PI/2),ripple,maxBursts,1);

  // Bent, sheared armor with a raw edge that flashes as it turns.
  const shard=new THREE.BoxGeometry(1,1,1);
  const pos=shard.attributes.position;
  const colors=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    pos.setXYZ(i,x+z*.27,pos.getY(i)+x*z*1.75,z*(1+x*.56));
    const c=i<8?.84:i<12?.22:.073;
    colors.setXYZ(i,c,c*.94,c*.88);
  }
  shard.setAttribute('color',colors);
  shard.computeVertexNormals();
  const metal=batch('Flying armor',shard,new THREE.MeshPhongMaterial({
    vertexColors:true,specular:0xcad4e4,shininess:19
  }),cap,0);
  // Dust from the shock front, the cooling column and small impact puffs
  // share a draw. The third channel selects soot, ground dust or spall.
  const haze=[],hits=[],maxHits=touchMode?5:12;
  const soot=batch('Drifting soot',new THREE.PlaneGeometry(2,2),layer(facingQuad,`
    uniform float visibility;
    void main(){
      float r=dot(disc,disc);
      if(r>=1.)discard;
      float t=phase.x;
      vec2 p=disc*(.22+.11*r)+vec2(phase.y,-.23*t);
      vec2 fold=texture2D(grain,p).br-.5;
      float roll=texture2D(grain,p*1.9+fold*.26+phase.y).b-.5;
      float density=1.-r+fold.x*1.8+roll*1.15+fold.y*.5;
      float alpha=(1.-smoothstep(.58,1.,r))*smoothstep(.01,.85,density);
      float light=.6+.31*disc.y+.24*r+roll*.82+fold.x;
      float dust=step(.5,phase.z);
      vec3 ash=mix(vec3(.083,.079,.084),vec3(.38,.28,.20),dust);
      if(phase.z>1.5)ash=vec3(.41,.43,.46);
      float heat=1.-smoothstep(.0,.32,t);
      vec3 rgb=ash*light+vec3(1.45,.24,.025)*heat*heat*max(.0,.48-disc.y+roll);
      alpha*=smoothstep(0.,.075,t)*(1.-smoothstep(.13,1.,t));
      // Thin out the base of the plume so a burning hull reads through it.
      float base=mix(.48,1.,smoothstep(-.85,.18,disc.y));
      gl_FragColor=vec4(rgb,visibility*alpha*mix(.46*base,.42,dust));
      #include <encodings_fragment>
    }`),maxBursts*11+maxHits,3);
  soot.material.uniforms.visibility={value:1};
  const rubble=batch('Settling rubble',shard.clone(),new THREE.MeshLambertMaterial({
    vertexColors:true,map:wearMap
  }),maxBursts*18,0);
  rubble.receiveShadow=true;
  const batches=[plume,wave,metal,soot,rubble];
  const uploads=batches.map(mesh=>combatUpload(mesh));

  function ignite(x,z,s,kind='blast'){
    if(settings.reducedShake || reducedMotion.matches || (squad.active && !recon.nearby(x,z)))return;
    const density=qualityLevels[graphics.quality].density;
    const big=kind==='boss',building=kind==='structure';
    const size=s*(big?1.32:1);
    const y=landscape.at(x,z),seed=random()*TAU;
    if(blasts.length>=maxBursts)blasts.shift();
    blasts.push({x,y,z,age:0,size,seed,big,building,life:big?1.24:building?1.06:.82});
    if(haze.length>=maxBursts)haze.shift();
    haze.push({x,y,z,size,seed,age:0,building,life:building?6:big?5.5:4.2});
    impacts.spray('ejecta',x,.63*s,z);
    for(let i=0;i<Math.ceil((big?21:building?11:8)*density);i++){
      const theta=seed+i*2.4,speed=(2.7+random()*7.2)*Math.sqrt(size);
      const w=size*(.095+.24*random());
      if(pieces.length>=cap)pieces.shift();
      pieces.push({x,y:y+.66*s,z,vx:Math.sin(theta)*speed,vy:(3.3+random()*6.6)*Math.sqrt(size),
        vz:Math.cos(theta)*speed,w,tilt:random()*TAU,spin:6+random()*11,age:0,rest:0});
    }
  }
  function stamp(mesh,x,y,z,w,h,d){
    pose.position.set(x,y,z);
    pose.scale.set(w,h,d);pose.updateMatrix();
    mesh.setMatrixAt(mesh.count,pose.matrix);
    mesh.setColorAt(mesh.count++,ink);
  }
  function advance(dt){
    for(let i=pieces.length-1;i>=0;i--){
      const b=pieces[i],age=b.age+=dt;
      if(age>=2){pieces.splice(i,1);continue;}
      if(b.rest<2){
        b.x+=b.vx*dt;b.z+=b.vz*dt;
        b.y+=(b.vy-10*dt)*dt;b.vy-=20*dt;
        const ground=.08+landscape.at(b.x,b.z);
        if(b.y<=ground && b.vy<0){
          b.rest++;
          b.y=ground;b.vy*=-.31;b.vx*=.41;b.vz*=.41;
        }
      }
      const t=b.rest===2?0:age*b.spin;
      pose.rotation.set(t,b.tilt+t*.56,t*.48);
      const w=b.w*Math.min(1,(2-age)*2.8),hot=Math.max(0,1-age*1.7);
      ink.setRGB(1+hot*5,1+hot*1.35,1-hot*.66);
      stamp(metal,b.x,b.y,b.z,w,w*.22,w*1.48);
    }
  }
  function impact(x,y,z,nx,nz){
    if(hits.length>=maxHits)hits.shift();
    hits.push({x,y:y+landscape.at(x,z),z,nx,nz,age:0,seed:random()*TAU});
  }
  function aftermath(dt,density){
    soot.material.uniforms.visibility.value=squad.command?.54:1;
    const wind=graphics.weather==='dust'?1.75:raining()?-1:1;
    const detail=touchMode?Math.min(.5,density):density;
    const layers=1+Math.ceil(4*detail),clouds=Math.ceil(6*detail);
    for(let i=hits.length-1;i>=0;i--){
      const b=hits[i],t=(b.age+=dt)/.62;
      if(t>=1){hits.splice(i,1);continue;}
      const w=.23+.66*t;
      ink.setRGB(t,b.seed,2);
      stamp(soot,b.x+b.nx*w,b.y+t*.64,b.z+b.nz*w,w,w,1);
    }
    for(let i=haze.length-1;i>=0;i--){
      const b=haze[i],age=b.age+=dt;
      if(age>=b.life){haze.splice(i,1);continue;}
      const {x,y,z,size:s,seed}=b;
      pose.rotation.set(0,0,0);
      if(age<1.12){
        const t=age/1.12;
        for(let j=0;j<clouds;j++){
          const a=seed+j*TAU/clouds,r=s*(.42+4.4*(1-(1-t)**4));
          ink.setRGB(t,a,graphics.weather==='snow'?2:1);
          stamp(soot,x+r*Math.sin(a),y+s*(.23+.53*t),z+r*Math.cos(a),
            s*(.8+1.9*t),s*(.39+1.03*t),1);
        }
      }
      for(let j=0;j<layers;j++){
        const a=seed+j*2.4,t=(age-j*.14)/(b.life-j*.14);
        if(t<=0)continue;
        const w=s*(1.09+2.42*Math.sqrt(t))*(.92+.17*Math.sin(a));
        const drift=s*(.5+1.2*t);
        ink.setRGB(t,a,0);
        stamp(soot,x+drift*Math.sin(a)+wind*s*4*t*t,
          y+s*(1.08+(5.41+1.51*Math.sin(a))*t),z+drift*Math.cos(a)-2.2*s*t,w,w*1.09,1);
      }
      if(!b.building || age<.34)continue;
      // Scattered bent plates and girders stay low enough to drive over.
      const sink=clamp((age-5),0,1),heat=Math.max(0,1-age/4);
      for(let j=0;j<Math.ceil(18*detail);j++){
        const a=seed+2.4*j,r=s*(.38+.34*(j%6));
        const px=x+r*Math.sin(a),pz=z+r*Math.cos(a);
        const rise=clamp((age-.34-.035*(j%6))*4,0,1);
        const girder=j%3===0;
        pose.rotation.set(.18*Math.sin(a),a*1.7,.35*Math.cos(a));
        ink.setRGB(.42+heat*(girder?.52:3.2),.39+heat*.32,.39);
        stamp(rubble,px,landscape.at(px,pz)+s*(.15*rise-.59*(1-rise+sink)),pz,
          s*(girder?.19:.63+.31*Math.cos(a)),s*(.31+.13*Math.sin(a)),s*(girder?2.18:1.13));
      }
    }
  }
  function radius(b){
    const t=Math.min(1,b.age/.59);
    return b.size*(.78+6.1*t*(2-t));
  }
  function update(dt){
    if(settings.reducedShake || reducedMotion.matches){clear();return;}
    for(const m of batches)m.count=0;
    const density=qualityLevels[graphics.quality].density;
    pose.rotation.set(0,0,0);
    for(let i=blasts.length-1;i>=0;i--){
      const b=blasts[i],age=b.age+=dt;
      const {x,y,z,size:s,seed}=b;
      if(age>=b.life){blasts.splice(i,1);continue;}
      if(age<.59){
        ink.setRGB(age/.59,seed,graphics.weather==='snow'?1:0);
        const r=radius(b);
        stamp(wave,x,(renderer.capabilities.vertexTextures?0:y)+.137,z,r,1,r);
      }
      const n=2+Math.ceil((b.big?8:6)*density);
      for(let j=0;j<n;j++){
        const a=seed+j*2.4,t=(age/b.life-j*.032)/(1-j*.032);
        if(t<0)continue;
        const growth=1-(1-t)**6;
        const w=s*(j===0?1.57:1.12+.35*Math.sin(a))*growth;
        const drift=j===0?0:s*(1.26+.59*Math.cos(a*4))*growth;
        const rise=s*(.61+t*(j===0?2.67:1.75+.91*Math.cos(a)));
        ink.setRGB(t,a,seed);
        stamp(plume,x+drift*Math.sin(a),y+rise,z+drift*Math.cos(a),w,w*(1+t*.45),1);
      }
    }
    aftermath(dt,density);
    advance(dt);
    for(const upload of uploads)upload();
  }
  function clear(){
    blasts.length=pieces.length=haze.length=hits.length=0;
    for(const m of batches)m.count=0;
  }
  return {ignite,impact,update,clear,radius,get latest(){return blasts.at(-1);}};
})();
