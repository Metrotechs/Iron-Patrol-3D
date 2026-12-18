'use strict';
// Render heights in metres. The authoritative maps, aim planes, scout
// ranges and vehicle positions all stay in the original XZ coordinate system.
const landscape=(()=>{
  // One texel per two metres, centered on the origin. Even Frontline leaves
  // a border of level ground. The same samples drive the mesh and decals.
  const side=128,center=side/2;
  const data=new Uint8Array(side*side*4);
  const heights=new THREE.DataTexture(data,side,side,THREE.RGBAFormat);
  heights.magFilter=heights.minFilter=THREE.LinearFilter;
  const profile=new Float32Array(side*side),scratch=new Float32Array(side*side);
  const smooth=THREE.MathUtils.smoothstep;
  function geometry(){
    // Keep a single flat span outside each wall, all the way to the horizon.
    const n=2*Math.ceil(ARENA/2)+2;
    return new THREE.PlaneGeometry(300,300,n,n);
  }
  function build(){
    const geo=groundMesh.geometry,n=geo.parameters.widthSegments,m=n/2;
    const {position,uv}=geo.attributes;
    const seed=seededVisuals(state.seed^0xd262);
    const a=seed()*TAU,b=seed()*TAU;
    const yard=state.arena==='yard';
    // Bases can be placed in the field. Reserve a shallower grade for
    // their foundations, independent of hidden or yet-to-be-built sites.
    const gain=strategy.active?.26:1;
    profile.fill(0);
    data.fill(0);
    for(let j=1;j<n;j++)for(let i=1;i<n;i++){
      const x=(i-m)*2,z=(j-m)*2;
      const edge=Math.max(Math.abs(x),Math.abs(z));
      if(edge>=ARENA-2 || edge<8 || isPaved(x,z))continue;
      if(yard && !yardVerge(x,z))continue;
      let clearance=ARENA-edge-1;
      for(const o of obstacles){
        const d=Math.max(Math.abs(x-o.x)-o.hw,Math.abs(z-o.z)-o.hd);
        clearance=Math.min(clearance,d);
        if(clearance<=2)break;
      }
      // Leave a full mesh cell flat underneath each footprint. Otherwise
      // the diagonal of the last triangle can cut through a barrel's foot.
      if(clearance<=2)continue;
      const rolls=.46+.32*Math.sin(.193*x+.071*z+a)+.24*Math.cos(.28*z-.073*x+b)
        +.13*Math.sin(.38*x-.25*z+b)+.1*Math.cos(.48*z+a);
      const rise=gain*clamp(rolls,0,.93)*smooth(clearance,2,5.5)*smooth(edge,7,14);
      profile[(center+j-m)*side+center+i-m]=rise;
    }
    // Blend across rows and columns, keeping a level apron around roads.
    for(let k=side;k<profile.length-side;k++){
      scratch[k]=(profile[k-1]+2*profile[k]+profile[k+1])*.25;
    }
    for(let j=1;j<n;j++)for(let i=1;i<n;i++){
      const k=(center+j-m)*side+center+i-m;
      if(!profile[k])continue;
      const x=2*(i-m),z=2*(j-m);
      // No vertex under an overlapping road triangle may pierce pavement.
      if(isPaved(x-2,z) || isPaved(x+2,z) || isPaved(x,z-2) || isPaved(x,z+2) ||
          isPaved(x-2,z-2) || isPaved(x+2,z-2) || isPaved(x-2,z+2) || isPaved(x+2,z+2))continue;
      const hill=(scratch[k-side]+2*scratch[k]+scratch[k+side])*.25;
      data[k*4]=Math.round(255*Math.min(hill,profile[k]+.08));
    }
    // Limit the grade from both sides of every cut. A second softening
    // pass rounds the crest without spreading soil onto the road.
    for(const sign of [1,-1]){
      for(let j=1;j<n;j++)for(let i=1;i<n;i++){
        const k=4*((center+sign*(j-m))*side+center+sign*(i-m));
        data[k]=Math.min(data[k],data[k-sign*4]+57,data[k-sign*side*4]+57);
      }
    }
    for(let i=side;i<profile.length-side;i++){
      scratch[i]=data[4*i]*.5+(data[4*(i-1)]+data[4*(i+1)]+data[4*(i-side)]+data[4*(i+side)])*.125;
    }
    for(let i=0;i<profile.length;i++)if(data[4*i])data[4*i]=Math.round(scratch[i]);
    // Stop the quay at its retaining wall. Leave the sea beyond it open.
    const horizon=state.arena==='port'?ARENA+.5:150;
    const axis=i=>i===0?-horizon:i===n?horizon:2*(i-m);
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const x=axis(i),z=axis(j),k=j*(n+1)+i;
      const y=i && i<n && j && j<n?data[4*((center+j-m)*side+center+i-m)]/255:0;
      position.setXYZ(k,x,-z,y);
      uv.setXY(k,.5+x/300,.5-z/300);
    }
    geo.computeVertexNormals();
    heights.needsUpdate=true;
  }

  function at(x,z){
    if(Math.abs(x)>=ARENA || Math.abs(z)>=ARENA)return 0;
    const u=center+x*.5,v=center+z*.5;
    const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j;
    const k=4*(j*side+i),row=side*4;
    // Match PlaneGeometry's two triangles including the shared diagonal.
    const left=data[k+row],right=data[k+4];
    return (s+t<=1 ? data[k]*(1-s-t)+right*s+left*t :
      data[k+row+4]*(s+t-1)+right*(1-t)+left*(1-s))/255;
  }

  // Keep stamps attached over both tracks, even when the tank is turning.
  function drape(shader,absolute=false){
    if(!renderer.capabilities.vertexTextures)return;
    shader.uniforms.grade={value:heights};
    const project=`
      vec4 mvPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        mvPosition=instanceMatrix*mvPosition;
      #endif
      vec3 point=(modelMatrix*mvPosition).xyz;
      float rise=texture2D(grade,point.xz/${(side*2).toFixed(1)}+${((center+.5)/side).toFixed(9)}).r;
      point.y${absolute?'=.10+':'+='}rise;
      mvPosition=viewMatrix*vec4(point,1.);
      gl_Position=projectionMatrix*mvPosition;
    `;
    shader.vertexShader='uniform sampler2D grade;\n'+shader.vertexShader
      .replace('#include <project_vertex>',project);
  }
  // Sample from the four corners of the contact patch. Leave the spring
  // animation on the chassis and rotate its parent into the ground plane.
  function seat(mesh,heading,halfWidth,halfLength){
    const {x,z}=mesh.position;
    const s=Math.sin(heading),c=Math.cos(heading);
    const dx=c*halfWidth,dz=-s*halfWidth,fx=s*halfLength,fz=c*halfLength;
    const fl=at(x+fx-dx,z+fz-dz),fr=at(x+fx+dx,z+fz+dz);
    const bl=at(x-fx-dx,z-fz-dz),br=at(x-fx+dx,z-fz+dz);
    const pitch=Math.atan2(bl+br-fl-fr,4*halfLength);
    const bank=Math.atan2(fr+br-fl-bl,4*halfWidth);
    mesh.position.y=.25*(fl+fr+bl+br);
    mesh.rotation.set(pitch,heading,bank,'YXZ');
  }
  // The heading arrow sits three metres ahead of the tank. Seat it on
  // that patch of ground, even at a crest where the hull tilts away.
  const tip=new THREE.Object3D(),relative=new THREE.Quaternion();
  const flat=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2);
  function guideArrows(root,guides){
    const h=root.rotation.y,s=root.scale.x;
    tip.position.set(root.position.x+3*s*Math.sin(h),0,root.position.z+3*s*Math.cos(h));
    seat(tip,h,s,.72*s);
    relative.copy(root.quaternion).invert();
    for(const {mesh,y,z} of guides){
      mesh.position.set(0,y*s,(z-3)*s).applyQuaternion(tip.quaternion)
        .add(tip.position).sub(root.position).applyQuaternion(relative).divideScalar(s);
      mesh.quaternion.copy(relative).multiply(tip.quaternion).multiply(flat);
    }
  }
  const tilted=[];
  function vehicle(u){
    const mesh=u.mesh;
    if(!mesh?.visible || !mesh.userData.wear)return;
    seat(mesh,mesh.rotation.y,mesh.scale.x*1.08,mesh.scale.x*1.14);
    conformWheels(mesh);
    mesh.userData.wear.base.value=mesh.position.y;
    tilted.push(mesh);
    const guides=mesh.userData.guides;
    if(guides?.[0].mesh.visible)guideArrows(mesh,guides);
  }
  function prepare(){
    for(const u of squad.units)if(u.alive)vehicle(u);
    if(strategy.active){
      for(const list of [strategy.ore,strategy.buildings,rival.buildings]){
        for(const b of list)if(b.mesh?.visible)b.mesh.position.y=at(b.x,b.z);
      }
    }
    for(const e of enemies)if(!e.dead)vehicle(e);
  }
  function restore(){
    for(const mesh of tilted){
      mesh.position.y=0;
      mesh.rotation.set(0,mesh.rotation.y,0,'XYZ');
      mesh.userData.wear.base.value=0;
      const guides=mesh.userData.guides;
      if(guides?.[0].mesh.visible)for(const a of guides){
        a.mesh.position.set(0,a.y,a.z);
        a.mesh.quaternion.copy(flat);
      }
    }
    tilted.length=0;
  }
  return {at,geometry,build,drape,seat,prepare,restore};
})();
