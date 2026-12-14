'use strict';
// Chamfered profiles use hard edges and per-face UVs for chipped paint.
function plating(levels,material){
  const points=[],uv=[];
  const rings=levels.map(([y,w,d,c,z=0])=>[
    [-w+c,y,z+d],[w-c,y,z+d],[w,y,z+d-c],[w,y,z-d+c],
    [w-c,y,z-d],[-w+c,y,z-d],[-w,y,z-d+c],[-w,y,z+d-c]
  ]);
  function tri(a,b,c,coords){
    points.push(...a,...b,...c);
    if(coords)uv.push(...coords);
    else for(const p of [a,b,c])uv.push(.5+p[0]*.44,.5+p[2]*.27);
  }
  for(let r=1;r<rings.length;r++){
    const lo=rings[r-1],hi=rings[r];
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      tri(lo[i],lo[j],hi[j],[0,0,1,0,1,1]);tri(lo[i],hi[j],hi[i],[0,0,1,1,0,1]);
    }
  }
  const top=rings.at(-1);
  for(let i=1;i<7;i++){
    tri(top[0],top[i],top[i+1]);
    tri(rings[0][0],rings[0][i+1],rings[0][i]);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  const model=new THREE.Mesh(geometry,material);
  model.castShadow=model.receiveShadow=true;
  return model;
}

// A common paint mask keeps the shape of each seam at every detail level.
// The green channel controls roughness, and chips reveal bare metal at edges.
const finishMap=canvasTexture(512,(g,s)=>{
  const rand=seededVisuals(1483);
  g.fillStyle='#dcdad1';g.fillRect(0,0,s,s);
  for(let i=0;i<145;i++){
    const x=rand()*s,y=rand()*s,r=rand()*65+7;
    const stain=g.createRadialGradient(x,y,1,x,y,r);
    stain.addColorStop(0,i%3?'#3b2d263e':'#fffdec8f');
    stain.addColorStop(1,'#5a483900');
    g.fillStyle=stain;g.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let i=0;i<13500;i++){
    const x=rand()*s,y=rand()*s;
    g.fillStyle=i%4?'#35281d39':'#fffffeb9';
    g.fillRect(x,y,rand()*2.8,rand()*3.5);
    if(i%79===0){
      g.strokeStyle=i%2?'#fffffff0':'#30271fc7';g.lineWidth=.5+rand()*1.55;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+rand()*36-18,y+rand()*27);g.stroke();
    }
  }
  for(let edge=0;edge<4;edge++){
    g.translate(s,0);g.rotate(Math.PI/2);
    const grime=g.createLinearGradient(0,0,0,47);
    grime.addColorStop(0,'#110d0a9e');grime.addColorStop(1,'#22180b00');
    g.fillStyle=grime;g.fillRect(0,0,s,47);
    g.fillStyle='#efe5c4';g.fillRect(0,3,s,2);
    for(let i=0;i<250;i++){
      const x=rand()*s,y=rand()**3*24;
      g.fillStyle=i%3?'#634536b7':'#fffefd';g.fillRect(x,y,rand()*11,rand()*4);
    }
  }
});
finishMap.anisotropy=4;
function vehicleFinish(color,metalness=.26,roughness=.56){
  const mat=new THREE.MeshStandardMaterial({color,metalness,roughness,map:finishMap,
    roughnessMap:finishMap,bumpMap:finishMap,bumpScale:.0032});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{wetCoat:wetRoad,darkSky:nightLight});
    shader.fragmentShader='uniform float wetCoat,darkSky;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        float coat=texture2D(map,vUv).g;
        float chip=smoothstep(.923,.975,coat);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.255,.218),chip);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=max(.24,roughnessFactor-.18*wetCoat);
      `)
      .replace('#include <output_fragment>',`
        // Approximate the horizon reflection without capturing six more views.
        vec3 ray=inverseTransformDirection(reflect(-geometry.viewDir,normal),viewMatrix);
        float sky=smoothstep(-.18,.55,ray.y);
        float rim=pow(1.-max(0.,dot(normal,geometry.viewDir)),3.);
        float sheen=(.008+.065*metalness+.08*wetCoat+.37*rim)*(.35+sky);
        outgoingLight+=mix(vec3(.31,.245,.16),vec3(.66,.82,1.),sky)*sheen*
          (1.-.64*darkSky)*coat;
        #include <output_fragment>
      `);
  };
  return mat;
}

// Cast tread pads as a single geometry, including raised ribs and side pins.
// Every link on both belts shares one draw call.
function treadGeometry(detailed){
  const pos=[],uv=[],norm=[];
  const cube=new THREE.BoxGeometry().toNonIndexed();
  function box(x,y,z,w,h,d){
    const attr=cube.attributes;
    for(let i=0;i<attr.position.count;i++){
      const p=attr.position,n=attr.normal;
      pos.push(x+p.getX(i)*w,y+p.getY(i)*h,z+p.getZ(i)*d);
      norm.push(n.getX(i),n.getY(i),n.getZ(i));
      uv.push(attr.uv.getX(i),attr.uv.getY(i));
    }
  }
  box(0,0,0,.54,.067,.188);
  box(0,.04,0,.42,.04,.068);
  if(detailed)for(const side of [-1,1]){
    box(side*.246,.018,0,.052,.071,.162);
    box(side*.276,.006,.041,.026,.048,.063);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return geometry;
}

const headlightGlow=new THREE.SpriteMaterial({map:glowTex,color:0xffe6ae,
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});

// Small fittings on the lead vehicle are batched by finish and parent.
function fieldDetails(g,chassis,turret,paint,dark,steel,rubber){
  const trim=[],braces=[],black=[],aluminum=[],brass=[],raised=[],straps=[],canvas=[];
  const marking=vehicleFinish(0xe0d9bb,.14,.7);
  const copper=vehicleFinish(0xb0804c,.42,.57);
  for(const side of [-1,1]){
    // Individual fender panels, hinges and an outer rub rail.
    for(let i=0;i<5;i++){
      const z=i*.493-1.025;
      trim.push([side*1.356,.775,z,.066,.314,.468,0,0,side*.13]);
      black.push([side*1.369,.607,z,.048,.061,.469]);
      for(const k of [-1,1]){
        aluminum.push([side*1.388,.866,z+k*.157,.047,.053,.053]);
        brass.push([side*1.353,.943,z+k*.125,.085,.073,.064]);
      }
      braces.push([side*1.36,.955,z,.049,.047,.45]);
    }
    trim.push([side*1.08,.849,1.22,.57,.087,.47,.17],
      [side*1.08,.747,1.407,.57,.05,.218,.86]);
    for(const k of [-1,1]){
      aluminum.push([side*1.08+k*.19,.896,1.222,.045,.03,.412,.17]);
    }
    // Heavy cast rings and lug nuts turn the flat wheels into recessed hubs.
    for(let i=-2;i<=2;i++){
      for(let j=0;j<8;j++){
        const a=j*TAU/8;
        raised.push([side*1.369,.427+.15*Math.sin(a),i*.55+.15*Math.cos(a),.042,.033,.035,a]);
      }
    }
    // Warm marker lights behind dark protective slats.
    for(let i=-1;i<=1;i++)black.push([side*.62+i*.086,.8,1.596,.014,.18,.024,.5]);
    for(let i=0;i<5;i++){
      aluminum.push([side*(.193+i*.098),.887,1.323,.031,.023,.04,.42]);
    }
    trim.push([side*.54,1.002,.93,.44,.045,.25]);
    braces.push([side*.54,1.052,.958,.34,.033,.033]);
    for(const k of [-1,1])braces.push([side*.54+k*.155,1.035,.958,.035,.053,.034]);
    black.push([side*.213,.733,1.645,.397,.066,.034]);
    for(const k of [-1,1]){
      brass.push([side*.51+k*.077,.523,1.708,.033,.142,.033]);
    }
    brass.push([side*.51,.458,1.709,.19,.04,.04]);
    // Canvas stowage, webbing, bright buckles.
    canvas.push([side*1.071,1.101,-.857,.51,.235,.79]);
    for(const k of [-1,1]){
      straps.push([side*1.071,1.106,-.857+k*.232,.535,.25,.052]);
      aluminum.push([side*1.124,1.238,-.857+k*.232,.082,.022,.069]);
    }
  }
  partsBatch(chassis,paint,trim);
  partsBatch(chassis,dark,braces,false);
  partsBatch(chassis,rubber,black,false);
  partsBatch(chassis,steel,aluminum,false);
  partsBatch(chassis,copper,brass,false);
  partsBatch(g,steel,raised,false);
  partsBatch(chassis,vehicleFinish(0x7d7056,.06,.97),canvas);
  partsBatch(chassis,rubber,straps,false);
  // Cast hatch details, grab rails, instrument glass and stenciled stripes.
  const top=[],rim=[],rubberSeal=[],glass=[],stripe=[];
  for(const side of [-1,1]){
    for(let i=-2;i<=2;i++)rim.push([side*.815,.121,i*.164,.034,.032,.032]);
    top.push([side*.693,.195,-.016,.039,.044,.756]);
    for(const end of [-1,1])top.push([side*.679,.176,end*.35,.039,.095,.043]);
    rubberSeal.push([side*.392,.337,.297,.235,.11,.189]);
    glass.push([side*.392,.341,.395,.169,.052,.019]);
    top.push([side*.392,.403,.306,.259,.03,.218]);
    for(let i=-2;i<=2;i++)rim.push([side*.328,.383,-.08+i*.07,.027,.048,.027]);
  }
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    rim.push([.266*Math.sin(a),.454,-.08+.266*Math.cos(a),.031,.026,.031,0,a]);
  }
  top.push([0,.513,-.1,.28,.034,.036],[.12,.481,-.1,.035,.074,.035],[-.12,.481,-.1,.035,.074,.035]);
  top.push([0,.243,-.714,1.13,.134,.33]);
  for(let i=0;i<5;i++)rubberSeal.push([-.404+i*.2,.326,-.728,.073,.046,.306]);
  partsBatch(turret,paint,top);
  partsBatch(turret,steel,rim,false);
  partsBatch(turret,rubber,rubberSeal,false);
  partsBatch(turret,new THREE.MeshStandardMaterial({color:0x16242a,emissive:0x375967,roughness:.15}),glass,false);
  for(const side of [-1,1]){
    const light=new THREE.Sprite(headlightGlow);
    light.position.set(side*.62,.834,1.625);
    light.scale.set(.67,.47,1);
    chassis.add(light);
    for(let i=0;i<2;i++)stripe.push([side*1.097,.903,1.042+i*.121,.525,.014,.057,.17]);
  }
  partsBatch(chassis,marking,stripe,false);
}

function makeTank(colors){
  const g=new THREE.Group(),chassis=new THREE.Group(),turret=new THREE.Group();
  const paint=vehicleFinish(colors.hull,.24,.62),dark=vehicleFinish(colors.dark,.32,.57);
  const steel=vehicleFinish(0x585953,.56,.63);
  const rubber=new THREE.MeshStandardMaterial({color:0x1e2124,roughness:.91});
  const isPlayer=colors===PLAYER_COLS;
  g.add(groundShade(4.7,5.6),chassis);
  chassis.add(plating([[.29,.78,1.31,.22],[.61,1.06,1.64,.23],
    [.76,1.02,1.64,.21],[.97,.82,1.25,.13,-.11]],paint));
  const tires=[],hubs=[],panels=[],vents=[],studs=[],lights=[],caps=[];
  for(const side of [-1,1]){
    panels.push([side*1.02,.815,-.13,.55,.13,2.25]);
    vents.push([side*1.08,.43,0,.46,.51,2.35]);
    for(let i=-2;i<=2;i++){
      tires.push([side*1.08,.427,i*.55,.287,.53,.287,0,0,Math.PI/2]);
      hubs.push([side*1.08,.427,i*.55,.19,.56,.19,0,0,Math.PI/2]);
      caps.push([side*1.08,.427,i*.55,.094,.59,.094,0,0,Math.PI/2]);
      studs.push([side*1.08,.427,i*.55,.067,.612,.067,0,0,Math.PI/2]);
      panels.push([side*1.326,.77,i*.46-.1,.064,.22,.41]);
      studs.push([side*1.23,.892,i*.46-.1,.035,.024,.035]);
    }
    vents.push([side*.62,.778,1.46,.39,.21,.19,.5]);
    lights.push([side*.62,.805,1.55,.25,.115,.07,.5]);
    panels.push([side*.49,.989,.87,.48,.068,.47]);
    studs.push([side*.42,.605,1.65,.23,.16,.12],[side*.42,.611,1.717,.092,.082,.04]);
    for(let i=0;i<5;i++)vents.push([side*.985,.892,.18+i*.083,.2,.019,.043]);
    studs.push([side*.58,.971,-1.04,.23,.09,.48]);
    panels.push([side*.98,.975,-.82,.38,.18,.63]);
    for(let i=0;i<3;i++)studs.push([side*.986,1.08,-1.04+i*.22,.39,.04,.045]);
  }
  for(let i=0;i<6;i++)vents.push([0,.984,-1.32+i*.084,.83,.035,.04]);
  vents.push([0,.998,.87,.48,.1,.21],[0,.52,1.62,1.46,.14,.12]);
  partsBatch(chassis,dark,panels);
  partsBatch(chassis,rubber,vents);
  partsBatch(g,rubber,tires,false,new THREE.CylinderGeometry(1,1,1,14));
  partsBatch(g,steel,hubs,false,new THREE.CylinderGeometry(1,1,1,10));
  partsBatch(g,dark,caps,false,new THREE.CylinderGeometry(1,1,1,10));
  partsBatch(chassis,steel,studs,false);
  partsBatch(chassis,new THREE.MeshBasicMaterial({color:isPlayer?new THREE.Color(3,3,1.6):new THREE.Color(1.9,.29,.055)}),lights,false);
  const tracks=new THREE.InstancedMesh(treadGeometry(isPlayer),steel,linkCount*2);
  tracks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tracks.castShadow=isPlayer;tracks.receiveShadow=true;g.add(tracks);
  Object.assign(g.userData,{tracks,chassis,travel:0,turnTravel:0,previousSpeed:0});
  placeLinks(g.userData);

  turret.position.set(0,1.245,-.12);
  turret.add(plating([[-.27,.57,.64,.18],[-.18,.84,.78,.27],[.035,.8,.73,.26],
    [.26,.58,.58,.21,-.03]],dark));
  turret.add(plating([[.26,.565,.54,.2,-.03],[.295,.515,.48,.18,-.03]],paint));
  const details=[[0,.04,.65,.54,.34,.46],[0,.05,-.75,.94,.25,.21]];
  for(const side of [-1,1]){
    details.push([side*.69,.04,0,.17,.27,.79,0,0,-side*.29]);
    for(let i=0;i<3;i++)details.push([side*.42,.313,-.2+i*.112,.12,.028,.054]);
  }
  partsBatch(turret,paint,details);
  if(isPlayer){
    const label=new THREE.MeshLambertMaterial({map:stencilMap,transparent:true,depthWrite:false});
    const face=new THREE.PlaneGeometry(.59,.40);
    for(const side of [-1,1]){
      const mark=new THREE.Mesh(face,label);
      mark.position.set(.817*side,.065,0);
      mark.rotation.set(0,side*Math.PI/2,side*.29,'ZYX');
      turret.add(mark);
    }
  }
  function cylinder(r1,r2,len,mat,x,y,z,axis=0){
    const part=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,len,16),mat);
    part.rotation.x=axis;part.position.set(x,y,z);part.castShadow=part.receiveShadow=true;
    turret.add(part);return part;
  }
  cylinder(.38,.41,.095,steel,0,.325,-.08);
  cylinder(.3,.32,.075,dark,0,.387,-.08);
  cylinder(.058,.069,.16,dark,-.48,.33,-.385);
  cylinder(.012,.024,.46,steel,-.48,.552,-.385);
  if(isPlayer){
    cylinder(.017,.027,.106,rubber,-.48,.766,-.385);
    cylinder(.27,.30,.04,paint,0,.424,-.08);
  }
  const barrel=cylinder(.088,.122,1.63,steel,0,.03,1.5,Math.PI/2);
  cylinder(.146,.172,.53,dark,0,.03,1.04,Math.PI/2);
  const muzzleTip=cylinder(.166,.157,.3,steel,0,.03,2.22,Math.PI/2);
  cylinder(.114,.114,.01,rubber,0,.03,2.375,Math.PI/2);
  if(isPlayer)cylinder(.17,.17,.075,paint,0,.03,2.16,Math.PI/2);
  if(isPlayer)fieldDetails(g,chassis,turret,paint,dark,steel,rubber);
  chassis.add(turret);
  return {group:g,turret,barrel,muzzleTip};
}

// Each belt follows two straight sections and two semicircles around the wheels.
const linkCount=30,linkPose=new THREE.Object3D();
const straight=2.2,radius=.315,arc=Math.PI*radius,perimeter=2*(straight+arc);
function placeLinks(data){
  for(let j=0;j<2;j++){
    const side=j?1:-1;
    const offset=data.travel-side*data.turnTravel;
    for(let i=0;i<linkCount;i++){
      const s=(i*perimeter/linkCount+offset+perimeter*2)%perimeter;
      let a,y,z;
      if(s<straight){a=0;z=s-1.1;y=radius;}
      else if(s<straight+arc){a=(s-straight)/radius;z=1.1+radius*Math.sin(a);y=radius*Math.cos(a);}
      else if(s<2*straight+arc){a=Math.PI;z=1.1-(s-straight-arc);y=-radius;}
      else{a=Math.PI+(s-2*straight-arc)/radius;z=-1.1+radius*Math.sin(a);y=radius*Math.cos(a);}
      linkPose.position.set(side*1.08,.428+y,z);
      linkPose.rotation.x=a;linkPose.updateMatrix();
      data.tracks.setMatrixAt(j*linkCount+i,linkPose.matrix);
    }
  }
  data.tracks.instanceMatrix.needsUpdate=true;
}
function animateTreads(mesh,velocity,heading,dt){
  const data=mesh.userData;
  const speed=velocity.x*Math.sin(heading)+velocity.z*Math.cos(heading);
  const turn=angDiff(data.prevHeading??heading,heading);
  data.prevHeading=heading;
  data.travel=(data.travel+speed*dt/mesh.scale.x)%perimeter;
  data.turnTravel=(data.turnTravel+turn*1.08)%perimeter;
  if(Math.abs(speed)+Math.abs(turn)>.001)placeLinks(data);
  const body=data.chassis;
  const acceleration=(speed-data.previousSpeed)/Math.max(dt,.001);
  const bounce=Math.sin(data.travel*11)*Math.min(1,Math.abs(speed)/5);
  body.position.y=.014*bounce;
  body.rotation.x=lerp(body.rotation.x,clamp(-acceleration*.002,-.055,.055)+.007*bounce,1-Math.exp(-9*dt));
  body.rotation.z=lerp(body.rotation.z,clamp(-turn*speed*.002/Math.max(dt,.001),-.06,.06),1-Math.exp(-8*dt));
  data.previousSpeed=speed;
}
function resetTreads(mesh){
  const d=mesh.userData;
  d.travel=d.turnTravel=d.previousSpeed=0;d.prevHeading=undefined;
  d.chassis.rotation.set(0,0,0);d.chassis.position.y=0;
  placeLinks(d);
}
const PLAYER_COLS={hull:0x85895e,dark:0x565e43};
const ENEMY_COLS={hull:0xcb593d,dark:0x803b2b};
const HEAVY_COLS={hull:0x788698,dark:0x495569};

function identifyPlayer(m){
  const lime=new THREE.MeshBasicMaterial({color:0xbfff41});
  // A thin recognition ring and hull markings stay legible at gameplay scale.
  const ring=new THREE.Mesh(new THREE.RingGeometry(.207,.26,28),lime);
  ring.rotation.x=-Math.PI/2;
  ring.userData.isMarker=true;m.group.add(ring);
  ring.position.set(0,1.696,-.2);
  for(const side of [-1,1]){
    const strip=new THREE.Mesh(new THREE.BoxGeometry(.115,.019,.95),lime);
    strip.position.set(.855*side,.984,.299);
    strip.userData.isMarker=true;m.group.add(strip);
  }
  // A high-contrast two-layer chevron turns with the hull, independent of aim.
  const shape=new THREE.Shape();
  shape.moveTo(0,0);shape.lineTo(-.82,.78);shape.lineTo(-.82,1.18);
  shape.lineTo(0,.6);shape.lineTo(.82,1.18);shape.lineTo(.82,.78);shape.closePath();
  const arrow=new THREE.ShapeGeometry(shape);
  for(const outline of [true,false]){
    const mesh=new THREE.Mesh(arrow,outline?new THREE.MeshBasicMaterial({color:0x122015}):lime);
    mesh.rotation.x=-Math.PI/2;
    mesh.position.set(0,outline?0.15:0.18,outline?3.65:3.49);
    if(outline) mesh.scale.setScalar(1.27);
    else mesh.name='heading';
    mesh.userData.isMarker=true;
    m.group.add(mesh);
  }
}

function roleProfile(m,role){
  if(role==='standard') return;
  const accent=new THREE.MeshLambertMaterial({color:role==='elite'?0xffaa26:role==='rival'?0x24d9f7:0x758298});
  for(const side of [-1,1]){
    if(role==='rival'){
      const fin=new THREE.Mesh(new THREE.ConeGeometry(.39,1.85,4),accent);
      fin.rotation.x=-Math.PI/2;fin.position.set(1.05*side,.8,-1.24);
      m.group.add(fin);
    }else{
      const shoulder=new THREE.Mesh(new THREE.BoxGeometry(.57,.52,1.9),accent);
      shoulder.position.set(1.24*side,.6,-.27);shoulder.castShadow=true;
      m.group.add(shoulder);
    }
  }
  if(role==='elite'){
    const crest=new THREE.Mesh(new THREE.TorusGeometry(.71,.11,5,6),accent);
    crest.rotation.x=Math.PI/2;crest.position.y=.365;m.turret.add(crest);
    for(const side of [-1,1]){
      const wing=new THREE.Mesh(new THREE.BoxGeometry(.47,.45,1.45),accent);
      wing.position.set(1.23*side,1,-1.25);wing.rotation.y=-.43*side;m.group.add(wing);
    }
  }
}
