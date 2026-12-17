'use strict';
// A ribbon joins two world-space endpoints. Expand its width in camera
// space, keeping the core legible at command zoom and occluded by cover.
const tracers=(()=>{
  const streaks=[],cap=touchMode?36:84;
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
    uniforms:{pixel:{value:0}},
    vertexShader:`
      uniform float pixel;
      varying vec3 tint;
      varying vec2 ribbon;
      void main(){
        vec3 a=(modelViewMatrix*vec4(instanceMatrix[0].xyz,1.)).xyz;
        vec3 b=(modelViewMatrix*vec4(instanceMatrix[1].xyz,1.)).xyz;
        float width=instanceMatrix[0].w;
        tint=instanceMatrix[2].xyz;
        ribbon=uv;
        // Clip the segment before finding its projected tangent.
        if(a.z>-.11 && b.z>-.11){gl_Position=vec4(2.,2.,2.,1.);return;}
        if(a.z>-.11)a=mix(a,b,(-.11-a.z)/(b.z-a.z));
        if(b.z>-.11)b=mix(b,a,(-.11-b.z)/(a.z-b.z));
        vec2 tangent=b.xy/(-b.z)-a.xy/(-a.z);
        vec2 side=vec2(-tangent.y,tangent.x)/max(.00001,length(tangent));
        vec3 point=mix(a,b,uv.x);
        point.xy+=side*position.y*max(width,-point.z*pixel)*(.36+.64*uv.x);
        gl_Position=projectionMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying vec2 ribbon;
      void main(){
        float y=abs(ribbon.y*2.-1.);
        float glow=pow(1.-y,2.5),core=1.-smoothstep(.035,.2,y);
        float trail=smoothstep(.0,.85,ribbon.x);
        vec3 color=tint*(.8*glow+2.4*core);
        color+=vec3(.9,.68,.38)*core*ribbon.x*max(max(tint.r,tint.g),tint.b);
        gl_FragColor=vec4(color,trail);
        #include <encodings_fragment>
      }`
  });
  mat.forceSinglePass=true;
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),mat,cap+128);
  mesh.name='Tracer ribbons';mesh.frustumCulled=false;mesh.renderOrder=4;mesh.count=0;
  const upload=combatUpload(mesh);
  scene.add(mesh);
  const data=new THREE.Matrix4(),color=new THREE.Color();
  const enabled=()=>!settings.reducedShake && !reducedMotion.matches;
  function line(x,y,z,tx,ty,tz,width,c,opacity){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    data.set(x,tx,c.r*opacity,0,y,ty,c.g*opacity,0,z,tz,c.b*opacity,0,width,0,0,1);
    mesh.setMatrixAt(mesh.count++,data);
  }
  function glance(b,nx,nz){
    if(!enabled() || b.pierce || b.mortar || (squad.active && !recon.nearby(b.x,b.z)))return;
    const speed=Math.hypot(b.vx,b.vz),length=Math.hypot(nx,nz);
    if(!length || !speed)return;
    nx/=length;nz/=length;
    const dot=nx*b.vx+nz*b.vz;
    if(dot>=0 || -dot>speed*.84)return;
    // The original round ends on contact. Only a hot splinter departs
    // along the reflected vector, with lift and gravity, never extra hits.
    const f=Math.min(speed*.54,24)/speed;
    if(streaks.length>=cap)streaks.shift();
    streaks.push({x:b.x+nx*.07,y:b.y+landscape.at(b.x,b.z),z:b.z+nz*.07,
      vx:(b.vx-2*dot*nx)*f,vz:(b.vz-2*dot*nz)*f,vy:2.8-2*dot/speed,
      age:0,life:.21,width:.157*b.size,color:0xffab43});
  }
  function stop(b){
    if(!enabled() || (squad.active && !recon.nearby(b.x,b.z)))return;
    const duration=span(b);
    if(!duration)return;
    if(streaks.length>=cap)streaks.shift();
    streaks.push({x:b.x,y:b.y+landscape.at(b.x,b.z),z:b.z,vx:b.vx,vz:b.vz,vy:0,
      age:0,life:.084,duration,width:.19*b.size,color:b.mesh.material.color.getHex()});
  }
  function span(b){
    const flight=Math.hypot(b.x-b.source.x,b.z-b.source.z)/Math.max(.001,Math.hypot(b.vx,b.vz));
    return Math.min(flight,b.mortar?.074:.112);
  }
  function update(dt){
    if(!enabled()){clear();return;}
    for(let i=streaks.length-1;i>=0;i--){
      const s=streaks[i];
      if((s.age+=dt)>=s.life)streaks.splice(i,1);
    }
  }
  function prepare(view){
    mesh.count=0;
    if(!enabled() || view===preview || state.mode==='film' || showdown.active)return;
    mat.uniforms.pixel.value=8/(innerHeight*view.projectionMatrix.elements[5]);
    for(const b of bullets){
      if(!b.mesh.visible || (squad.active && !recon.nearby(b.x,b.z)))continue;
      const t=span(b);
      if(t<=.001)continue;
      const x=b.x-b.vx*t,z=b.z-b.vz*t;
      if(squad.active && !recon.nearby(x,z))continue;
      line(x,b.y+landscape.at(x,z),z,b.x,b.mesh.position.y,b.z,.225*b.size,b.mesh.material.color,1);
    }
    if(state.duel)for(const s of duelView.shots){
      color.setHex(s.enemy?0xff592e:0xa8ff61);
      line(s.x,1+landscape.at(s.x,s.z),s.z,s.tx,1+landscape.at(s.tx,s.tz),s.tz,.26,color,Math.min(1,s.life*10));
    }
    for(const s of streaks){
      if(squad.active && !recon.nearby(s.x,s.z))continue;
      const f=1-s.age/s.life;
      const t=s.duration?0:s.age,u=s.duration?-s.duration*f:Math.max(0,t-.087);
      const x=s.x+u*s.vx,z=s.z+u*s.vz;
      line(x,s.duration?1+landscape.at(x,z):s.y+u*(s.vy-8*u),z,
        s.x+t*s.vx,s.y+t*(s.vy-8*t),s.z+t*s.vz,s.width,color.setHex(s.color),f);
    }
    upload();
  }
  function clear(){mesh.count=streaks.length=0;}
  return {glance,stop,update,prepare,clear,enabled};
})();

// Solid rounds and the luminous sprites used by shells, sparks, fire and
// muzzle flashes share two draws. Keep the simulation's sprite pool intact.
// Smoke still sorts separately so the sun can light it through the plume.
const shotBatch=(()=>{
  const hidden=[],pose=new THREE.Object3D();
  const alpha=new THREE.InstancedBufferAttribute(new Float32Array(512),1);
  const plate=new THREE.PlaneGeometry();
  plate.setAttribute('intensity',alpha);
  const lamp=new THREE.MeshBasicMaterial({map:glowTex,blending:THREE.AdditiveBlending,
    transparent:true,depthWrite:false,fog:false});
  lamp.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float intensity; varying float power;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n power=intensity;');
    shader.fragmentShader='varying float power;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.a*=power;');
  };
  function pool(geo,mat,count){
    const m=new THREE.InstancedMesh(geo,mat,count);
    m.frustumCulled=false;m.count=0;
    m.setColorAt(0,mat.color);
    scene.add(m);
    return m;
  }
  const dots=pool(plate,lamp,alpha.count);
  const rounds=pool(bulletGeo,new THREE.MeshBasicMaterial(),192);
  function hide(m){
    m.visible=false;
    hidden.push(m);
  }
  function glow(s){
    if(!s.visible || dots.count===alpha.count)return;
    const i=dots.count++;
    pose.position.copy(s.position);pose.scale.copy(s.scale);pose.updateMatrix();
    dots.setMatrixAt(i,pose.matrix);dots.setColorAt(i,s.material.color);
    alpha.setX(i,s.material.opacity);
    hide(s);
  }
  const uploadDots=combatUpload(dots,'intensity'),uploadRounds=combatUpload(rounds);
  function prepare(view){
    if(view===preview || state.mode==='film')return;
    pose.quaternion.copy(view.quaternion);
    for(const b of bullets){
      const m=b.mesh;
      // During a close-up the live rounds are frozen in simulation time.
      if(showdown.active){
        if(m.visible)hide(m);
        if(b.glow.visible)hide(b.glow);
        continue;
      }
      if(!m.visible || !m.layers.test(view.layers) || rounds.count===rounds.instanceMatrix.count)continue;
      m.updateMatrix();
      rounds.setMatrixAt(rounds.count,m.matrix);
      rounds.setColorAt(rounds.count++,m.material.color);
      hide(m);glow(b.glow);
    }
    for(const p of particles)if(p.s.material.blending===THREE.AdditiveBlending)glow(p.s);
    uploadDots();uploadRounds();
  }
  function restore(){
    for(const m of hidden)m.visible=true;
    hidden.length=rounds.count=dots.count=0;
  }
  return {prepare,restore};
})();
