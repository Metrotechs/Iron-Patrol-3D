'use strict';
// Small wind-swept patches and loose ballast use the same buffers on every
// map. Only the grass close enough to see individual blades enters its draw.
const meadow=(()=>{
  const pose=new THREE.Object3D(),tint=new THREE.Color(),wind={value:0},motion={value:1};
  const sunlit={value:new THREE.Color()},range={value:0},eye={value:new THREE.Vector2()};
  const group=new THREE.Group();
  group.name='Roadside vegetation';
  scene.add(group);

  function batch(name,count,geo,material){
    const mesh=new THREE.InstancedMesh(geo,material,count);
    mesh.name=name;mesh.count=0;mesh.frustumCulled=false;
    mesh.setColorAt(0,tint);
    group.add(mesh);
    return mesh;
  }
  function place(mesh,x,y,z,sx,sy,sz,yaw,color,brightness=1){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    pose.position.set(x,y,z);
    pose.scale.set(sx,sy,sz);
    pose.rotation.set(0,yaw,0);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count,pose.matrix);
    mesh.setColorAt(mesh.count++,tint.setHex(color).multiplyScalar(brightness));
  }
  function refresh(mesh){
    mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  }

  function blades(){
    const geo=new THREE.BufferGeometry(),positions=[],colors=[];
    const rnd=seededVisuals(5510);
    for(let i=0;i<11;i++){
      const a=2.4*i,dx=Math.cos(a),dz=Math.sin(a);
      const r=.35*rnd(),w=.043+rnd()*.047,h=(1-r)*(.52+.62*rnd());
      const bend=r+.08+.21*rnd();
      positions.push(dx*r-dz*w,-.09,dz*r+dx*w,dx*r+dz*w,-.09,dz*r-dx*w,dx*bend,h,dz*bend);
      const v=.8+rnd()*.4;
      colors.push(.11,.14,.06,.24,.29,.16,1.36*v,1.21*v,.87*v);
    }
    // Lay a skirt of shorter, splayed leaves under each upright clump.
    // Keep these last so Low can skip them without another instance buffer.
    geo.userData.core=positions.length/3;
    for(let i=0;i<10;i++){
      const a=i*2.4,x=Math.cos(a),z=Math.sin(a),r=.22+rnd()*.58;
      const h=.23+rnd()*.46,w=.068+rnd()*.048;
      positions.push(x*r-z*w,-.08,z*r+x*w,x*r+z*w,-.08,z*r-x*w,x*(r+.39),h,z*(r+.39));
      colors.push(.13,.16,.07,.26,.29,.14,1.28,1.15,.72);
    }
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    return geo;
  }
  const grassMaterial=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  grassMaterial.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{wind,range,sunlit,snowCover,wetRoad,eye,motion},battlefieldWear.uniforms);
    shader.vertexShader=battlefieldWear.surfaceGLSL+
      'uniform float wind,range,snowCover,wetRoad,motion;uniform vec3 sunlit;uniform vec2 eye;uniform vec4 grassBlasts[4];\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 root=instanceMatrix[3].xz;
        float gust=sin(dot(root,vec2(.57,-.22))+wind*(1.8+.69*wetRoad));
        float blade=max(0.,position.y);
        float visible=1.-smoothstep(range*.73,range,distance(root,eye));
        transformed.x-=.29*gust*blade*blade;
        if(fieldWearActive>.5){
          vec4 ground=wearAt(root);
          float pressed=max(ground.r,smoothstep(.12,.7,ground.b));
          transformed.y*=1.-.86*pressed;
          vColor.rgb*=1.-.57*ground.b-.19*pressed;
        }
        if(motion>.5){
          for(int i=0;i<4;i++){
            vec4 b=grassBlasts[i];
            if(b.w<=0.)continue;
            vec2 d=root-b.xy;
            float strength=b.w*(1.-smoothstep(.22,b.z,length(d)));
            vec2 lean=normalize(d+vec2(.001))*.78*strength*blade;
            transformed.x+=dot(normalize(instanceMatrix[0].xz),lean);
            transformed.z+=dot(normalize(instanceMatrix[2].xz),lean);
            transformed.y*=1.-strength*.39;
          }
        }
        transformed.y*=1.-snowCover*.35;
        transformed*=visible;
        vColor.rgb=mix(vColor.rgb,vec3(.38,.46,.51)*(.36+blade),snowCover*.81)*sunlit;
      `);
  };
  const grass=batch('Meadow grass',6200,blades(),grassMaterial);
  grass.instanceColor.setUsage(THREE.DynamicDrawUsage);
  grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pebbles=batch('Loose ballast',3200,new THREE.OctahedronGeometry(1),
    new THREE.MeshLambertMaterial({flatShading:true}));
  pebbles.receiveShadow=true;
  // Each tree and each shrub has five lobes. Reserve whole crowns for
  // every shadow, including the long verges on Frontline.
  const treePairs=52,shrubLimit=440;
  function crown(){
    // Break the polygon silhouette with small sprays following the surface
    // of each lobe. They share its wind, shade, frost and instance transform.
    const geo=new THREE.IcosahedronGeometry(1),points=Array.from(geo.attributes.position.array);
    geo.userData.core=points.length/3;
    const rnd=seededVisuals(711);
    for(let i=0;i<22;i++){
      const a=i*2.4,x=Math.cos(a),z=Math.sin(a),y=rnd()*1.24-.45;
      const r=.78*Math.sqrt(1-y*y),w=.13+rnd()*.14,tip=r+.21+rnd()*.27;
      points.push(x*r-z*w,y-.15,z*r+x*w,x*r+z*w,y-.15,z*r-x*w,
        x*tip,y+.17+rnd()*.34,z*tip);
    }
    geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geo.deleteAttribute('uv');geo.deleteAttribute('normal');geo.computeVertexNormals();
    return geo;
  }
  const bushes=batch('Scrub and tree crowns',5*(treePairs*2+shrubLimit),crown(),
    vegetation(new THREE.MeshLambertMaterial({flatShading:true}),true,true));
  bushes.receiveShadow=true;
  const roots=batch('Underbrush shade',shrubLimit,new THREE.PlaneGeometry(1,1,2,2).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({map:contactMap,transparent:true,opacity:.58,depthWrite:false}));
  roots.material.onBeforeCompile=shader=>landscape.drape(shader);
  const trees=[0x37553a,0x728039,0x416644,0xb87634,0x768635,0x879142,0x446031];
  const scrub=[0x737e3a,0x576c2e,0x83873b,0x42592c,0xa1954f,0x546034];
  const gravel=[0x85725e,0x575349,0xb09a7a,0x908875,0x675540,0xb7a079];

  // Prepack transforms into twelve-metre patches. A moving camera only
  // refreshes the visible instance range when crossing a two-metre cell.
  const patches=[],grid=new Map(),radiusByQuality={low:16,medium:23,high:32,ultra:39};
  let lastX,lastZ,lastRange,lastFacing,stoneCount;
  function tuft(x,z,size,angle,color,light){
    const ix=Math.floor(x/12),iz=Math.floor(z/12),key=ix*32+iz;
    let patch=grid.get(key);
    if(!patch){
      patch={x:ix*12+6,z:iz*12+6,matrices:[],colors:[]};
      patches.push(patch);grid.set(key,patch);
    }
    const spread=size*1.39,c=spread*Math.cos(angle),s=spread*Math.sin(angle);
    patch.matrices.push(c,0,-s,0,0,size,0,0,s,0,c,0,x,landscape.at(x,z),z,1);
    tint.setHex(color).multiplyScalar(light);
    patch.colors.push(tint.r,tint.g,tint.b);
  }
  function prepare(view){
    group.visible=!battlefields.active();
    if(!group.visible)return;
    const q=graphics.quality,r=radiusByQuality[q];
    motion.value=settings.reducedShake || reducedMotion.matches?0:1;
    wind.value=motion.value*weatherClock.value;
    const sunStrength=clamp(sun.intensity*.24,.18,.88);
    sunlit.value.copy(hemi.color).multiplyScalar(.59*hemi.intensity)
      .add(tint.copy(sun.color).multiplyScalar(sunStrength));
    // A high camera can sit a full grass radius behind its target. Fade
    // around the centre of the visible ground as the view tilts overhead.
    const basis=view.matrixWorld.elements;
    const slide=view.position.y*THREE.MathUtils.smoothstep(view.position.y,8,18)/Math.max(.25,basis[9]);
    eye.value.set(view.position.x-basis[8]*slide,view.position.z-basis[10]*slide);
    const x=2*Math.floor(eye.value.x/2),z=2*Math.floor(eye.value.y/2);
    // Reject whole patches behind a low camera. Round its backward axis
    // to avoid streaming thousands of instances for every tiny yaw change.
    const bx=Math.round(basis[8]*8)/8,bz=Math.round(basis[10]*8)/8;
    const facing=view.position.y<9?bx*32+bz:512;
    // Fine leaves and grass tips are subpixel in the high tactical view.
    // Check altitude before reusing a patch, including straight zooms.
    const coarse=q==='low' || view.position.y>18;
    grass.geometry.setDrawRange(0,coarse?grass.geometry.userData.core:Infinity);
    bushes.geometry.setDrawRange(0,coarse?bushes.geometry.userData.core:Infinity);
    if(lastX===x && lastZ===z && lastRange===r && lastFacing===facing)return;
    lastX=x;lastZ=z;lastRange=range.value=r;lastFacing=facing;
    const density=qualityLevels[q].density;
    pebbles.count=Math.round(stoneCount*density);
    bushes.castShadow=q==='high'||q==='ultra';
    grass.count=0;
    let total=0;
    for(const patch of patches){
      patch.near=(patch.x-x)**2+(patch.z-z)**2<=(r+11)**2;
      if(patch.near)total+=patch.count;
    }
    const rate=Math.min(density,(grass.instanceMatrix.count-patches.length)/Math.max(total,1));
    for(const patch of patches){
      if(!patch.near)continue;
      // Pad by the patch radius, eye-cell diagonal and direction error.
      // Keep the density calculation above independent of camera rotation.
      if(view.position.y<9 && (patch.x-x)*bx+(patch.z-z)*bz>17)continue;
      const n=Math.ceil(patch.count*rate);
      if(!n)continue;
      grass.instanceMatrix.array.set(patch.matrices.subarray(0,n*16),grass.count*16);
      grass.instanceColor.array.set(patch.colors.subarray(0,n*3),grass.count*3);
      grass.count+=n;
    }
    if(grass.count){
      grass.instanceMatrix.updateRange.count=grass.count*16;
      grass.instanceColor.updateRange.count=grass.count*3;
      refresh(grass);
    }
  }

  function build(trunks,stalks){
    const rnd=seededVisuals(state.seed^0x7ea3d);
    const pick=list=>list[Math.floor(rnd()*list.length)];
    grid.clear();patches.length=0;lastRange=0;
    bushes.count=roots.count=pebbles.count=0;

    // A few tall, narrow poplars among broad, multi-lobed crowns. Keep
    // trunks beyond the barrier, and leave the viaduct clear on both sides.
    for(const side of [-1,1])for(let i=0;i<treePairs;i++){
      const across=i%2===0;
      const run=(rnd()-.5)*(2*ARENA+29);
      const outside=side*(ARENA+(across?16:14)+rnd()*16);
      const x=across?run:outside,z=across?outside:run;
      if(!across && Math.abs(Math.abs(z)-ARENA-10)<6)continue;
      const poplar=i%4===1,h=4.1+6.8*rnd()+(poplar?1.9:0),color=pick(trees);
      trunks.push([x,h*.33,z,.35,h*.66,.35]);
      for(let j=0;j<5;j++){
        const a=2.4*j+x,spread=j===4?0:h*(poplar?.04:.15);
        const w=h*(poplar?.105:.22)*(.81+.33*rnd());
        const rise=poplar?h*.227:w*.86;
        const y=h*(poplar?.43+j*.112:j===4?.84:.57+.12*rnd());
        place(bushes,x+Math.sin(a)*spread,y,z+Math.cos(a)*spread,
          w,rise,w*.88,a,color,.56+j*.16);
      }
    }
    // Plant in pockets around the perimeter and beside permanent cover.
    // The low centre stays passable and easy to read at driving height.
    function bank(x,z,size){
      if(roots.count>=shrubLimit)return;
      if(Math.abs(x)>ARENA-.45 || Math.abs(z)>ARENA-.45 || isPaved(x,z))return;
      if(state.arena==='yard' && !yardVerge(x,z))return;
      const base=landscape.at(x,z),h=size*(.83+rnd()*.28);
      const color=pick(scrub);
      place(roots,x,.058,z,h*5,1,h*4.3,0,0x36281b);
      for(let i=0;i<5;i++){
        const angle=i*2.4+z,w=h*(.44+.27*rnd());
        const r=i===4?0:h*.58,bx=x+Math.cos(angle)*r,bz=z+Math.sin(angle)*r;
        place(bushes,bx,landscape.at(bx,bz)+h*(i===4?.47:.19),bz,w,w*.88,w*.97,
          angle,color,(i===4?1.2:.66)+rnd()*.24);
      }
      for(let i=0;i<6;i++){
        const a=rnd()*TAU;
        tuft(x+size*Math.cos(a),z+size*Math.sin(a),h*.72,a,color,1.37);
      }
      if(h>.54){
        for(let i=0;i<5;i++){
          const a=rnd()*TAU;
          stalks.push([x+Math.sin(a)*h*.55,base+h*.6,z+Math.cos(a)*h*.55,
            .038,h*(.72+rnd()*.66),.04,.38,a,.19]);
        }
      }
    }
    for(const side of [-1,1]){
      for(let i=-ARENA+3;i<ARENA-3;i+=2.8+rnd()*4.6){
        const outer=side*(ARENA-1.2-rnd());
        bank(i,outer,.55+rnd()*.59);
        bank(outer,i,.58+rnd()*.61);
      }
    }
    for(const o of obstacles){
      if(o.kind!=='rock')continue;
      for(let j=0;j<4;j++){
        const a=j*1.6+o.z;
        bank(o.x+Math.cos(a)*o.hw,o.z+Math.sin(a)*o.hd,.41+rnd()*.42);
      }
    }
    // A common height field keeps shaded ground, blades and shrub roots
    // connected. Leave gaps between clumps to expose soil and tread prints.
    const count=Math.round(ARENA*ARENA*3.2);
    for(let i=0;i<count;i++){
      const x=(rnd()*2-1)*(ARENA-.4),z=(rnd()*2-1)*(ARENA-.4);
      const yard=state.arena==='yard';
      if(yard && !yardVerge(x,z))continue;
      if(isPaved(x,z))continue;
      const patch=Math.sin(x*.45+z*.17)*Math.cos(z*.68-x*.09)+.4*Math.cos(z*.18+x*.095);
      if(patch<-.34 && rnd()<.82)continue;
      const size=.17+rnd()*.26+.087*patch,color=pick(scrub);
      if(i%127===0 && patch>.3)bank(x,z,.31+rnd()*.26);
      const n=patch>.1?3:1;
      for(let j=0;j<n;j++){
        tuft(x+rnd()*.59-.3,z+rnd()*.59-.3,size*(.68+rnd()*.69),rnd()*TAU,color,.87+rnd()*.46);
      }
    }
    // Reservoir sampling with shuffled insertion keeps both the full draw
    // and the smaller Low/Medium prefixes spread across all road edges.
    // Use a separate random stream so the stone budget cannot move plants.
    const stones=[],shuffle=seededVisuals(state.seed^0x2375);
    let candidates=0;
    function ballast(...stone){
      const i=Math.floor(shuffle()*++candidates),limit=pebbles.instanceMatrix.count;
      if(i>=limit)return;
      if(i<stones.length && stones.length<limit)stones.push(stones[i]);
      stones[i]=stone;
    }
    const margins=[];
    if(state.arena==='depot')margins.push(roads.shoulders.get(yardMap));
    if(state.arena==='yard')margins.push(roads.shoulders.get(railTextures.floor));
    if(ARENA>CLASSIC_RADIUS)margins.push(roads.shoulders.get(outerMap));
    for(const edge of margins){
      for(let i=0;i<edge.length;i++){
        const {x,z}=pick(edge);
        const px=x+(rnd()-.5)*2.08,pz=z+(rnd()-.5)*2.08;
        const stone=.04+.132*rnd()**2;
        ballast(px,.032+landscape.at(px,pz),pz,stone,stone*.49,stone*.81,
          rnd()*TAU,pick(gravel));
        for(let j=0;j<2;j++){
          const a=rnd()*TAU,gx=x+1.11*Math.cos(a),gz=z+1.11*Math.sin(a);
          if(isPaved(gx,gz))continue;
          tuft(gx,gz,.18+rnd()*.36,a,pick(scrub),1.14);
          if(i%33===0 && j===1)bank(gx,gz,.25+rnd()*.24);
        }
      }
    }
    if(state.arena==='yard'){
      const lines=ARENA>CLASSIC_RADIUS?extendedRails:railLines;
      for(const x of lines)for(const side of [-1,1]){
        for(let z=1-ARENA;z<ARENA-1;z+=.21){
          if(outerCrossings.some(row=>Math.abs(z-row)<4.65))continue;
          const dx=x+side*(1.75+rnd()*.95),w=.07+rnd()*.13;
          ballast(dx,.042,z,w,w*.59,w*.69,rnd()*TAU,pick(gravel));
          if(rnd()<.28)tuft(x+2.69*side,z,.21+rnd()*.31,rnd()*TAU,pick(scrub),.93);
        }
      }
    }
    for(const stone of stones)place(pebbles,...stone);
    stoneCount=pebbles.count;
    for(const mesh of [bushes,roots,pebbles])refresh(mesh);
    for(const patch of patches){
      patch.matrices=new Float32Array(patch.matrices);
      patch.colors=new Float32Array(patch.colors);
      patch.count=patch.colors.length/3;
    }
  }
  return {build,prepare,motion};
})();
