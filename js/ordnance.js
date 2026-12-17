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

// Blast layers share three draws across a chain reaction. All ages and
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
  const plume=batch('Fireballs',new THREE.PlaneGeometry(2,2),layer(`
    void main(){
      disc=position.xy;
      phase=instanceColor;
      vec4 center=modelViewMatrix*instanceMatrix[3];
      center.xy+=disc*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
      gl_Position=projectionMatrix*center;
    }`,`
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
      float body=1.-r+.91*billow;
      float opacity=(1.-smoothstep(.82,1.,r))*smoothstep(.02,.57,body)*smoothstep(0.,.06,age)*(1.-smoothstep(.54,1.,age));
      if(opacity<.003)discard;
      float ember=clamp(.97-age*1.31+.2*facing-.24*r-.13*p.y+.93*billow,0.,1.);
      vec3 soot=vec3(.037,.029,.032)*(.9+p.y*.42+facing*.4+billow*.65);
      vec3 color=mix(soot,vec3(.58,.037,.006),smoothstep(.13,.40,ember));
      color=mix(color,vec3(2.75,.38,.018),smoothstep(.36,.66,ember));
      color=mix(color,vec3(4.4,2.42,.46),smoothstep(.61,.93,ember));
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
      float front=1.-r+.043*dust;
      float bow=1.-smoothstep(.005,.033,abs(front-.11));
      float shell=smoothstep(.04,.14,front)*(1.-smoothstep(.15,.44,front));
      float fade=1.-smoothstep(.04,1.,phase.x);
      float alpha=(.52*bow+.41*shell)*fade*clamp(.83+dust,0.,1.);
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
  const batches=[plume,wave,metal];
  const uploads=batches.map(mesh=>combatUpload(mesh));

  function ignite(x,z,s,kind='blast'){
    if(settings.reducedShake || reducedMotion.matches || (squad.active && !recon.nearby(x,z)))return;
    const density=qualityLevels[graphics.quality].density;
    const big=kind==='boss',building=kind==='structure';
    const size=s*(big?1.32:1);
    const y=landscape.at(x,z),seed=random()*TAU;
    if(blasts.length>=maxBursts)blasts.shift();
    blasts.push({x,y,z,age:0,size,seed,big,building,life:big?1.24:building?1.06:.82});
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
        const w=s*(j===0?1.71:1.07+.32*Math.sin(a))*growth;
        const drift=j===0?0:s*(.98+.52*Math.cos(a*4))*growth;
        const rise=s*(.61+t*(j===0?2.67:1.75+.91*Math.cos(a)));
        ink.setRGB(t,a,seed);
        stamp(plume,x+drift*Math.sin(a),y+rise,z+drift*Math.cos(a),w,w*(1+t*.45),1);
      }
    }
    advance(dt);
    for(const upload of uploads)upload();
  }
  function clear(){
    blasts.length=pieces.length=0;
    for(const m of batches)m.count=0;
  }
  return {ignite,update,clear,radius,get latest(){return blasts.at(-1);}};
})();
