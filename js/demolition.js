'use strict';
// The gameplay footprint disappears immediately. These copies are just the
// baked triangles of the structure that was there, including its paint and
// the current pose of its moving parts. Never keep the source model alive.
const demolition=(()=>{
  const capacity=9216; // The largest industrial kit (Lab) has 8,616 vertices.
  const slots=[],point=new THREE.Vector3(),normal=new THREE.Vector3();
  const basis=new THREE.Matrix3(),bounds=new THREE.Box3(),mid=new THREE.Vector3();
  const shaderCode=`
    uniform float elapsed;
    attribute vec4 pivot;
    attribute vec3 impulse;
    // Rotate a whole panel, including its normals, about the same axis.
    vec3 turnPanel(vec3 v,vec3 axis,float angle){
      float c=cos(angle);
      return v*c+cross(axis,v)*sin(angle)+axis*dot(axis,v)*(1.-c);
    }
  `;
  // Color and shadow passes follow the same trajectory, including when
  // a light tower rolls or a deck tips partly below the ground.
  const motion=`
      float span=length(impulse.xz);
      vec3 axis=vec3(impulse.z,0.,-impulse.x)/max(span,.001);
      // Foundations give way first. Small pieces break loose, heavier
      // decks fall in place, then settle into the scorched footprint.
      float t=max(0.,elapsed-.042*pivot.y);
      float speed=impulse.y;
      float height=max(0.,pivot.y-pivot.w);
      float impact=(speed+sqrt(speed*speed+40.*height))*.05;
      float flight=min(t,impact);
      float roll=flight*span*1.58+smoothstep(impact,impact+.28,t)*.31*span;
  `;
  const movePanel=`
      vec3 transformed=turnPanel(position-pivot.xyz,axis,roll)+pivot.xyz;
      transformed.xz+=impulse.xz*flight;
      transformed.y+=speed*flight-10.*flight*flight;
      transformed.y+=.11*min(1.,span)*sin(3.14159*clamp((t-impact)*5.,0.,1.));
      // Buckle on contact, then settle gradually into the low debris.
      float crush=smoothstep(impact,impact+.31,t);
      transformed.y*=1.-.71*crush;
      transformed.y-=(.4+pivot.w)*smoothstep(1.15,2.08,elapsed);
  `;
  function create(){
    const geo=new THREE.BufferGeometry();
    const mat=enamel(0xffffff,.19,.7);
    mat.vertexColors=true;
    const mesh=new THREE.Mesh(geo,mat),age={value:0};
    mesh.name='Collapsing structure';
    mesh.visible=false;mesh.frustumCulled=false;
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
    mesh.customDepthMaterial.onBeforeCompile=shader=>{
      shader.uniforms.elapsed=age;
      shader.vertexShader=shaderCode+shader.vertexShader.replace('#include <begin_vertex>',motion+movePanel);
    };
    scene.add(mesh);
    mat.onBeforeCompile=shader=>{
      skyShade(shader,true);
      shader.uniforms.elapsed=age;
      shader.vertexShader=shaderCode+shader.vertexShader
        .replace('#include <beginnormal_vertex>',`
          #include <beginnormal_vertex>
          ${motion}
          objectNormal=turnPanel(objectNormal,axis,roll);
        `).replace('#include <begin_vertex>',movePanel)
        .replace('skyUp=1.;','skyUp=objectNormal.y;');
      shader.fragmentShader='uniform float elapsed;\n'+shader.fragmentShader.replace(
        '#include <output_fragment>',`
          outgoingLight*=1.-.86*smoothstep(.08,1.05,elapsed);
          outgoingLight+=vec3(.78,.115,.013)*(1.-smoothstep(.12,1.25,elapsed))
            *(.21+.79*pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.));
          #include <output_fragment>
        `);
    };
    return {mesh,geo,age};
  }
  for(let i=0;i<(touchMode?2:4);i++)slots.push(create());
  function storage(geo){
    if(geo.attributes.pivot)return;
    for(const name of ['position','normal','color','uv','pivot','impulse']){
      const width=name==='pivot'?4:name==='uv'?2:3;
      geo.setAttribute(name,new THREE.BufferAttribute(new Float32Array(width*capacity),width)
        .setUsage(THREE.DynamicDrawUsage));
    }
  }
  function capture(b){
    if(!b.mesh?.visible || settings.reducedShake || reducedMotion.matches ||
        (b.kind==='rival' && !recon.nearby(b.x,b.z)))return;
    const hull=b.mesh.getObjectByName('Hull');
    if(!hull)return;
    const slot=slots.find(s=>!s.mesh.visible) ||
      slots.reduce((a,c)=>a.age.value>c.age.value?a:c);
    const {mesh,geo,age}=slot;
    storage(geo);
    const out=geo.attributes;
    let count=0;
    hull.updateWorldMatrix(true,true);
    hull.traverseVisible(part=>{
      const ends=part.geometry?.userData.panelEnds;
      if(!ends)return;
      const src=part.geometry.attributes;
      basis.getNormalMatrix(part.matrixWorld);
      let start=0;
      for(const end of ends){
        if(count+end-start>capacity)break;
        bounds.makeEmpty();
        const first=count;
        for(let j=start;j<end;j++,count++){
          point.fromBufferAttribute(src.position,j).applyMatrix4(part.matrixWorld);
          point.x-=b.x;point.z-=b.z;
          bounds.expandByPoint(point);
          normal.fromBufferAttribute(src.normal,j).applyNormalMatrix(basis);
          out.position.setXYZ(count,point.x,point.y,point.z);
          out.normal.setXYZ(count,normal.x,normal.y,normal.z);
          out.color.copyAt(count,src.color,j);
          out.uv.copyAt(count,src.uv,j);
        }
        bounds.getCenter(mid);
        const half=(bounds.max.y-bounds.min.y)/2;
        const width=Math.max(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z);
        const seed=Math.sin(first+mid.x*17+mid.z*23);
        const speed=(1.12+.6*seed)/(1+.52*width*width);
        const angle=Math.atan2(mid.x,mid.z)+seed*.6;
        for(let j=first;j<count;j++){
          out.pivot.setXYZW(j,mid.x,mid.y,mid.z,half);
          out.impulse.setXYZ(j,Math.sin(angle)*speed,speed*1.08,Math.cos(angle)*speed);
        }
        start=end;
      }
    });
    for(const a of Object.values(out))a.needsUpdate=true;
    geo.setDrawRange(0,count);
    age.value=0;
    mesh.position.set(b.x,landscape.at(b.x,b.z),b.z);
    mesh.visible=count>0;
  }
  function retire(slot){
    slot.mesh.visible=false;
    slot.geo.dispose();
  }
  function update(dt){
    for(const slot of slots){
      if(!slot.mesh.visible)continue;
      if((slot.age.value+=dt)>2.1 || settings.reducedShake || reducedMotion.matches)retire(slot);
    }
  }
  function clear(){
    for(const slot of slots)if(slot.mesh.visible)retire(slot);
  }
  return {capture,update,clear};
})();
