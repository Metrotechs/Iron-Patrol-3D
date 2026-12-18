'use strict';
// Chamfered profiles use hard edges and per-face UVs for chipped paint.
function plateGeometry(levels){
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
  return geometry;
}
function plating(levels,material){
  const model=new THREE.Mesh(plateGeometry(levels),material);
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
  // Scuffed paint has a dark incision next to a narrow exposed edge.
  // Work on the existing colour/roughness atlas so this costs no extra sample.
  for(let j=0;j<36;j++){
    const dx=rand()*69+11,dy=(rand()-.5)*55,cx=rand()*s,cy=rand()*s;
    for(let k=0;k<5;k++){
      const x=cx+rand()*12,y=cy+rand()*16,t=.14+.86*rand();
      for(let pass=0;pass<2;pass++){
        g.lineWidth=pass?.94:1.8;
        g.strokeStyle=pass?'#fffdeab3':'#281e187c';
        g.beginPath();g.moveTo(x,y+pass);g.lineTo(x+dx*t,y+dy*t+pass);g.stroke();
      }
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
// Broad ambient shadow under the body with two tighter contact patches.
// Keep the contact attached to the tracks through suspension movement.
const treadShade=canvasTexture(128,(g,s)=>{
  const pixels=g.createImageData(s,s);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    const u=Math.abs((x+.5)/s-.5)*4.7,v=((y+.5)/s-.5)*5.6;
    const belly=.85*Math.exp(-((u/1.48)**4+(v/1.76)**4));
    const pad=Math.exp(-(((u-1.08)/.325)**6+(v/1.29)**10));
    const falloff=.56*Math.exp(-(((u-1.08)/.47)**2+(v/1.53)**4));
    pixels.data[(y*s+x)*4+3]=255*(1-(1-belly)*(1-pad)*(1-falloff));
  }
  g.putImageData(pixels,0,0);
});
function vehicleFinish(color,metalness=.26,roughness=.56,wear=null){
  const mat=new THREE.MeshStandardMaterial({color,metalness,roughness,map:finishMap,
    roughnessMap:finishMap,bumpMap:finishMap,bumpScale:.0032});
  if(wear)mat.defines.BATTLE_WEAR=1;
  mat.onBeforeCompile=shader=>{
    yardLight.attach(shader);
    Object.assign(shader.uniforms,{wetCoat:wetRoad,darkSky:nightLight});
    shader.fragmentShader='uniform float wetCoat,darkSky;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        float coat=texture2D(map,vUv).g;
        // Polished corners catch light before a whole face does. Fade
        // small panels out of the effect before the edges can shimmer.
        vec2 edgeUV=min(vUv,1.-vUv);
        vec2 span=max(fwidth(vUv),vec2(.0001));
        vec2 bevel=(1.-smoothstep(vec2(.002),.012+span,edgeUV))*
          (1.-smoothstep(vec2(.04),vec2(.15),span));
        float lip=max(bevel.x,bevel.y)*smoothstep(.42,.91,coat);
        float chip=max(smoothstep(.923,.975,coat),lip*.76);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.255,.218),chip);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=max(.24,roughnessFactor-.18*wetCoat);
      `)
      .replace('#include <output_fragment>',`
        ${surfaceLight.polish}
        if(yardPower>0.){
          vec3 up=inverseTransformDirection(normal,viewMatrix);
          float light=0.;
          for(int i=0;i<4;i++){
            vec3 toBulb=fixtures[i].xyz-world;
            float d2=max(dot(toBulb,toBulb),.01);
            vec3 L=toBulb*inversesqrt(d2);
            float ndl=max(dot(up,L),0.);
            float facing=max(dot(ray,L),0.);
            float shine=.72*pow(facing,mix(13.,45.,wetCoat))+
              1.22*pow(facing,mix(72.,144.,wetCoat));
            float reach=1.-smoothstep(40.,144.,d2);
            light+=fixtures[i].w*reach*ndl*(.18+shine*(.64+wetCoat*1.86))/(1.+d2*.0625);
          }
          outgoingLight+=vec3(1.,.53,.18)*light*yardPower*coat*1.32;
        }
        #include <output_fragment>
      `);
    surfaceLight.armor(shader);
    if(wear)battleWear.finish(shader,wear);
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
  // Split grousers leave a channel down the centre of the belt.
  if(detailed)for(const side of [-1,1])box(side*.12,.045,side*.013,.203,.042,.071);
  else box(0,.04,0,.42,.04,.068);
  if(detailed)for(const side of [-1,1]){
    box(side*.246,.018,0,.052,.071,.162);
    box(side*.276,.006,.056,.035,.058,.074);
    box(side*.29,.005,.056,.01,.027,.036);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return geometry;
}

const headlightGlow=new THREE.SpriteMaterial({map:glowTex,color:0xffe6ae,
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
const headlight=new THREE.Sprite(headlightGlow);
function disposePatrolModel(unit){
  // The headlight sprites share a quad and glow material across the squad.
  disposeObj(unit.mesh,[headlight.geometry,headlight.material]);
}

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
      // A second lip and a recessed centre break up each skirt segment.
      braces.push([side*1.36,.955,z,.049,.047,.45],
        [side*1.395,.715,z,.039,.157,.395,0,0,side*.13]);
      trim.push([side*1.41,.719,z,.04,.108,.34,0,0,side*.13]);
      aluminum.push([side*1.432,.764,z,.012,.014,.279]);
    }
    trim.push([side*1.08,.849,1.22,.57,.087,.47,.17],
      [side*1.08,.747,1.407,.57,.05,.218,.86]);
    for(const k of [-1,1]){
      aluminum.push([side*1.08+k*.19,.896,1.222,.045,.03,.412,.17]);
    }
    // Locking dogs and twin intake grilles in the glacis.
    for(let j=0;j<4;j++){
      const x=side*(.075+.103*j);
      black.push([x,.889,1.387,.079,.041,.255,.403]);
      aluminum.push([x,.903,1.386,.036,.036,.246,.403]);
    }
    // Tail lamp surrounds, rear access panel and hinges.
    black.push([side*.65,.694,-1.644,.29,.134,.039]);
    aluminum.push([side*.65,.764,-1.655,.294,.03,.058]);
    braces.push([side*.41,.63,-1.65,.046,.22,.056]);
    for(let i=0;i<3;i++)black.push([side*.188,.614+i*.049,-1.646,.33,.022,.025]);
    // Split radiator shutters and the rear service step.
    trim.push([side*.374,.879,-1.485,.689,.056,.31,-.46]);
    black.push([side*.374,.902,-1.502,.555,.036,.237,-.46],
      [side*1.093,.634,-1.521,.492,.365,.055,.17]);
    for(let j=-2;j<=2;j++)aluminum.push([side*.374+j*.108,.917,-1.51,.034,.039,.228,-.46]);
    for(const k of [-1,1])brass.push([side*.253,.54+k*.065,-1.702,.047,.046,.113]);
    brass.push([side*.253,.54,-1.764,.05,.19,.044]);
    // Heavy cast rings and lug nuts turn the flat wheels into recessed hubs.
    for(let i=-2;i<=2;i++){
      for(let j=0;j<8;j++){
        const a=j*TAU/8;
        raised.push([side*1.374,.427+.143*Math.sin(a),i*.55+.143*Math.cos(a),.048,.044,j?.038:.092,-a]);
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
    // Banded stowage with a folded lid, clasps and a grab loop.
    straps.push([side*1.071,1.173,-.857,.528,.029,.8],
      [side*1.326,1.113,-.86,.047,.079,.126]);
    aluminum.push([side*1.352,1.119,-.86,.022,.061,.084],
      [side*1.071,1.25,-.858,.212,.026,.046]);
    for(const k of [-1,1])aluminum.push([side*1.071+k*.092,1.227,-.858,.027,.066,.046]);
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
  const wheelTrim=partsBatch(g,steel,raised,false);
  wheelTrim.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const indicator=new THREE.Color(4.1,2.23,.32);
  const silver=new THREE.Color(1.7,1.72,1.76);
  for(let i=0;i<raised.length;i++)wheelTrim.setColorAt(i,i%8?silver:indicator);
  Object.assign(g.userData,{wheelTrim,wheelAngle:[0,0]});
  partsBatch(chassis,vehicleFinish(0x7d7056,.06,.97),canvas);
  partsBatch(chassis,rubber,straps,false);
  // Cast hatch details, grab rails, instrument glass and stenciled stripes.
  const top=[],rim=[],rubberSeal=[],glass=[],stripe=[];
  for(const side of [-1,1]){
    // Spaced cheek armour wraps around the mantlet, clear of unit markings.
    const yaw=side*.55;
    rubberSeal.push([side*.54,-.032,.695,.495,.276,.126,0,yaw]);
    for(const j of [-1,1]){
      top.push([side*(.54+j*.104),-.033,.745-j*.063,.219,.235,.115,.1,yaw]);
      rim.push([side*(.576+j*.104),.024,.792-j*.063,.053,.044,.025,0,yaw]);
    }
    rubberSeal.push([side*.46,.07,-.829,.09,.219,.065]);
    rim.push([side*.46,.072,-.866,.054,.094,.035]);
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
  // Guard rail and spare track shoes across the turret bustle.
  for(let j=-2;j<=2;j++){
    const x=j*.157;
    rubberSeal.push([x,.053,-.868,.139,.204,.057]);
    rim.push([x,.053,-.904,.066,.166,.038],[x,.172,-.877,.116,.032,.044]);
  }
  top.push([0,-.083,-.888,.99,.045,.09]);
  partsBatch(turret,paint,top);
  partsBatch(turret,steel,rim,false);
  partsBatch(turret,rubber,rubberSeal,false);
  const scopeGlass=new THREE.MeshStandardMaterial({color:0x16242a,emissive:0x102932,roughness:.12});
  scopeGlass.defines.USE_UV=1;
  scopeGlass.onBeforeCompile=shader=>surfaceLight.glass(shader,'1.');
  partsBatch(turret,scopeGlass,glass,false);
  for(const side of [-1,1]){
    const light=headlight.clone();
    light.position.set(side*.62,.834,1.625);
    light.scale.set(.67,.47,1);
    chassis.add(light);
    for(let i=0;i<2;i++)stripe.push([side*1.097,.903,1.042+i*.121,.525,.014,.057,.17]);
  }
  return partsBatch(chassis,marking,stripe,false);
}

const tankProfiles={
  hull:[[.29,.78,1.31,.22],[.61,1.06,1.64,.23],[.76,1.02,1.64,.21],[.97,.82,1.25,.13,-.11]],
  turret:[[-.27,.57,.64,.18],[-.18,.84,.78,.27],[.035,.8,.73,.26],[.26,.58,.58,.21,-.03]],
  roof:[[.26,.565,.54,.2,-.03],[.295,.515,.48,.18,-.03]]
};
function makeTank(colors){
  const g=new THREE.Group(),chassis=new THREE.Group(),turret=new THREE.Group();
  const wear=g.userData.wear=battleWear.create();
  const paint=vehicleFinish(colors.hull,.24,.62,wear),dark=vehicleFinish(colors.dark,.32,.57,wear);
  const steel=vehicleFinish(0x585953,.56,.63,wear);
  const rubber=new THREE.MeshStandardMaterial({color:0x2c2c2a,roughness:.91});
  rubber.defines.USE_UV=1;
  rubber.onBeforeCompile=shader=>surfaceLight.rubber(shader);
  const isPlayer=colors===PLAYER_COLS;
  const shadow=groundShade(4.7,5.6);
  shadow.material.map=treadShade;shadow.material.opacity=.96;
  g.add(shadow,chassis);
  chassis.add(plating(tankProfiles.hull,paint));
  const tires=[],hubs=[],panels=[],vents=[],studs=[],lights=[],caps=[];
  for(const side of [-1,1]){
    panels.push([side*1.02,.815,-.13,.55,.13,2.25]);
    vents.push([side*1.08,.43,0,.46,.51,2.35]);
    for(let i=-2;i<=2;i++){
      tires.push([side*1.08,.427,i*.55,.287,.53,.287,0,0,Math.PI/2]);
      hubs.push([side*1.08,.427,i*.55,.19,.56,.19,0,0,Math.PI/2]);
      caps.push([side*1.08,.427,i*.55,.094,.59,.094,0,0,Math.PI/2]);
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
  // Lathed shoulders, a dished steel rim and a stepped dust cap. Both
  // outboard faces use the same profile and all ten wheels share each draw.
  function wheel(parts,mat,profile,sides){
    const ring=profile.map(([r,y])=>new THREE.Vector2(r,y));
    const shape=new THREE.LatheGeometry(ring.slice().reverse().map(p=>new THREE.Vector2(p.x,-p.y)).concat(ring),sides);
    return partsBatch(g,mat,parts,false,shape);
  }
  const wheels=[
    wheel(tires,rubber,[[1,.41],[.955,.493],[.812,.505],[.775,.476],[.68,.476],[.64,.39]],18),
    wheel(hubs,steel,[[1.106,.432],[1.13,.487],[1.05,.509],[.94,.507],[.89,.466],[.46,.466]],18),
    wheel(caps,dark,[[1,.425],[1,.49],[.76,.514],[.68,.53],[0,.53]],10)
  ];
  for(const m of wheels)m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  Object.assign(g.userData,{wheels,lift:new Float32Array(10)});
  partsBatch(chassis,steel,studs,false);
  if(isPlayer)for(const side of [-1,1])lights.push([side*.65,.695,-1.661,.216,.082,.074]);
  const lamps=partsBatch(chassis,new THREE.MeshBasicMaterial({color:isPlayer?new THREE.Color(3,3,1.6):new THREE.Color(1.9,.29,.055)}),lights,false);
  if(isPlayer){
    for(const i of [0,1])lamps.setColorAt(i,new THREE.Color(1,1,1));
    for(const i of [2,3])lamps.setColorAt(i,new THREE.Color(1.2,.016,.004));
  }
  const tracks=new THREE.InstancedMesh(treadGeometry(isPlayer),steel,linkCount*2);
  const tints=[0x878079,0xb7aea0,0x989898,0x9d958b,0xc3bdb5].map(t=>new THREE.Color(t));
  for(let i=0;i<tracks.count;i++)tracks.setColorAt(i,tints[i%tints.length]);
  tracks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tracks.castShadow=isPlayer;tracks.receiveShadow=true;g.add(tracks);
  Object.assign(g.userData,{tracks,chassis,travel:0,turnTravel:0,previousSpeed:0});
  placeLinks(g.userData);

  turret.position.set(0,1.245,-.12);
  turret.add(plating(tankProfiles.turret,dark));
  turret.add(plating(tankProfiles.roof,paint));
  const details=[[0,.04,.65,.54,.34,.46],[0,.05,-.75,.94,.25,.21]];
  for(const side of [-1,1]){
    details.push([side*.69,.04,0,.17,.27,.79,0,0,-side*.29]);
    for(let i=0;i<3;i++)details.push([side*.42,.313,-.2+i*.112,.12,.028,.054]);
  }
  partsBatch(turret,paint,details);
  if(isPlayer){
    const label=new THREE.MeshLambertMaterial({map:stencilMap,transparent:true,depthWrite:false});
    g.userData.livery={paint,dark,label,turret,finish:PLAYER_COLS,layers:[]};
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
  const barrel=cylinder(.088,.122,1.48,steel,0,.03,1.425,Math.PI/2);
  cylinder(.146,.172,.53,dark,0,.03,1.04,Math.PI/2);
  // Turn the brake lip inward. A recessed, unlit liner stays black even
  // with headlights or a low sun aimed straight down the barrel.
  const brake=new THREE.LatheGeometry([[.084,-.15],[.15,-.15],[.16,-.12],
    [.16,.047],[.171,.063],[.171,.129],[.15,.15],[.111,.15],[.102,.138],[.102,.04]]
    .map(([r,y])=>new THREE.Vector2(r,y)),20);
  const muzzleTip=new THREE.Mesh(brake,steel);
  muzzleTip.position.set(0,.03,2.22);
  muzzleTip.rotation.x=Math.PI/2;
  muzzleTip.castShadow=muzzleTip.receiveShadow=true;
  turret.add(muzzleTip);
  const bore=cylinder(.103,.103,.012,new THREE.MeshBasicMaterial({color:0x0a0c0d}),0,.03,2.263,Math.PI/2);
  const slide=g.userData.slide=[barrel,muzzleTip,bore];
  if(isPlayer){
    const collar=cylinder(.17,.17,.075,paint,0,.03,2.16,Math.PI/2);
    slide.push(collar);
    // Reinforcement rings travel with the barrel during recoil.
    const bands=partsBatch(barrel,dark,[
      [0,.2,0,.117,.045,.117],[0,.23,0,.122,.016,.122],
      [0,.525,0,.117,.033,.117],[0,.574,0,.117,.033,.117]
    ],false,new THREE.CylinderGeometry(1,1,1,14));
    bands.name='Barrel bands';
  }
  for(const part of slide)part.userData.restZ=part.position.z;
  if(isPlayer){
    g.userData.livery.stripes=fieldDetails(g,chassis,turret,paint,dark,steel,rubber);
    applyPatrolLivery(g);
  }
  chassis.add(turret);
  return {group:g,turret,barrel,muzzleTip};
}

// Each belt follows two straight sections and two semicircles around the wheels.
const linkCount=30,linkPose=new THREE.Object3D();
const straight=2.2,radius=.315,arc=Math.PI*radius,perimeter=2*(straight+arc);
// Rotate each set of lugs around its own hub in a single existing batch.
const lugPose=new THREE.Object3D();
function rotateHubs(data,bank,side){
  for(let k=0;k<8;k++){
    const a=data.wheelAngle[bank]-k*TAU/8;
    const z=.143*Math.cos(a),y=.427-.143*Math.sin(a);
    lugPose.rotation.x=a;lugPose.scale.set(.048,.044,k?.038:.092);
    for(let i=0;i<5;i++){
      lugPose.position.set(side*1.354,y+data.lift[bank*5+i],(i-2)*.55+z);
      lugPose.updateMatrix();
      data.wheelTrim.setMatrixAt(bank*40+i*8+k,lugPose.matrix);
    }
  }
  data.wheelTrim.instanceMatrix.needsUpdate=true;
}
function placeLinks(data){
  for(let j=0;j<2;j++){
    const side=j?1:-1;
    const offset=data.travel-side*data.turnTravel;
    if(data.wheelTrim)rotateHubs(data,j,side);
    for(let i=0;i<linkCount;i++){
      const s=(i*perimeter/linkCount+offset+perimeter*2)%perimeter;
      let a,y,z;
      if(s<straight){a=0;z=s-1.1;y=radius;}
      else if(s<straight+arc){a=(s-straight)/radius;z=1.1+radius*Math.sin(a);y=radius*Math.cos(a);}
      else if(s<2*straight+arc){a=Math.PI;z=1.1-(s-straight-arc);y=-radius;}
      else{a=Math.PI+(s-2*straight-arc)/radius;z=-1.1+radius*Math.sin(a);y=radius*Math.cos(a);}
      // Interpolate the lower run between moving wheel centres and let
      // the upper run sag slightly between the two end wheels.
      const axle=clamp(z/.55+2,0,4),i0=Math.min(3,Math.floor(axle)),k=j*5+i0;
      const bottom=lerp(data.lift[k],data.lift[k+1],axle-i0);
      const top=lerp(data.lift[j*5],data.lift[j*5+4],axle*.25)-.013*Math.sin(axle*Math.PI/4);
      const lift=lerp(bottom,top,(y/radius+1)*.5);
      linkPose.position.set(side*1.08,.428+y+lift,z);
      linkPose.rotation.x=a;linkPose.updateMatrix();
      data.tracks.setMatrixAt(j*linkCount+i,linkPose.matrix);
    }
  }
  data.tracks.instanceMatrix.needsUpdate=true;
}
// The root already follows the slope. Measure the remaining deviation
// under each wheel in tank space, without changing simulation coordinates.
function conformWheels(mesh){
  const d=mesh.userData;
  if(d.compact)return;
  const scale=mesh.scale.x,h=mesh.rotation.y,s=Math.sin(h),c=Math.cos(h);
  const {x,y,z}=mesh.position;
  if(d.sampleX===x && d.sampleZ===z && d.sampleH===h && d.sampleY===y)return;
  d.sampleX=x;d.sampleZ=z;d.sampleH=h;d.sampleY=y;
  const pitch=Math.tan(mesh.rotation.x),bank=Math.tan(mesh.rotation.z);
  let changed=false;
  for(let i=0;i<10;i++){
    const u=i<5?-1.08:1.08,v=(i%5-2)*.55;
    const terrain=landscape.at(x+scale*(u*c+v*s),z+scale*(v*c-u*s));
    const lift=clamp((terrain-y)/scale-u*bank+v*pitch,-.064,.069);
    if(Math.abs(lift-d.lift[i])<.0006)continue;
    d.lift[i]=lift;
    for(const wheel of d.wheels)wheel.instanceMatrix.array[i*16+13]=.427+lift;
    changed=true;
  }
  if(changed){
    for(const wheel of d.wheels)wheel.instanceMatrix.needsUpdate=true;
    placeLinks(d);
  }
}
function animateTreads(mesh,velocity,heading,dt){
  const data=mesh.userData;
  const speed=velocity.x*Math.sin(heading)+velocity.z*Math.cos(heading);
  const turn=angDiff(data.prevHeading??heading,heading);
  data.prevHeading=heading;
  const advance=speed*dt/mesh.scale.x;
  if(data.wheelTrim){
    for(let j=0;j<2;j++){
      const delta=advance-(j?1:-1)*turn*1.08;
      data.wheelAngle[j]=(data.wheelAngle[j]+delta/.287)%TAU;
    }
  }
  data.travel=(data.travel+advance)%perimeter;
  data.turnTravel=(data.turnTravel+turn*1.08)%perimeter;
  // Long-range hulls draw their belts as a single shape. Keep the odometer
  // running, then restore the current link positions when the model returns.
  if(!data.compact && Math.abs(speed)+Math.abs(turn)>.001)placeLinks(data);
  const body=data.chassis;
  const acceleration=(speed-data.previousSpeed)/Math.max(dt,.001);
  const bounce=Math.sin(data.travel*11)*Math.min(1,Math.abs(speed)/5);
  body.position.y=.014*bounce;
  body.rotation.x=data.wear.pitch=lerp(data.wear.pitch,clamp(-acceleration*.002,-.055,.055)+.007*bounce,1-Math.exp(-9*dt));
  body.rotation.z=data.wear.bank=lerp(data.wear.bank,clamp(-turn*speed*.002/Math.max(dt,.001),-.06,.06),1-Math.exp(-8*dt));
  data.previousSpeed=speed;
}
function resetTreads(mesh){
  const d=mesh.userData;
  if(d.rivalTrim){
    for(const group of d.rivalTrim){
      group.removeFromParent();
      disposeObj(group);
    }
    delete d.rivalTrim;
  }
  battleWear.reset(d);
  d.compact=false;
  d.wheelAngle?.fill(0);
  d.sampleX=undefined;
  d.lift.fill(0);
  for(const wheel of d.wheels){
    for(let i=0;i<10;i++)wheel.instanceMatrix.array[i*16+13]=.427;
    wheel.instanceMatrix.needsUpdate=true;
  }
  d.travel=d.turnTravel=d.previousSpeed=0;d.prevHeading=undefined;
  d.chassis.rotation.set(0,0,0);d.chassis.position.y=0;
  placeLinks(d);
}
const PLAYER_COLS={hull:0x85895e,dark:0x565e43};
const ENEMY_COLS={hull:0xcb593d,dark:0x803b2b};
const HEAVY_COLS={hull:0x788698,dark:0x495569};


// The same two insignia are stamped on both detailed and distant models.
// They replace the existing side numbers and fender paint in Iron Dawn.
const dawnFinishes={
  ironclad:{hull:0xb69954,dark:0x464636,stripe:0xffb545},
  pathfinders:{hull:0x357f88,dark:0x213f50,stripe:0x69f7ff}
};
function patrolFinish(){
  return campaign.dawn?dawnFinishes[campaign.faction]:PLAYER_COLS;
}
function dawnStripes(finish,body,top){
  const wing=finish===dawnFinishes.pathfinders,ink=0x142128;
  const badge=new THREE.ShapeGeometry(new THREE.Shape((wing?
    [[0,8],[4,3],[11,6],[10,1],[2,-2],[5,-6],[0,-10],[-5,-6],[-2,-2],[-10,1],[-11,6],[-4,3]]:
    [[-9,9],[9,9],[9,-3],[0,-10],[-9,-3]]
  ).map(([x,y])=>new THREE.Vector2(x,y))));
  const detail=new THREE.ShapeGeometry(new THREE.Shape((wing?
    [[-5,1],[-4,3],[0,0],[4,3],[5,1],[1,-2],[1,-6],[-1,-6],[-1,-2]]:
    [[-6,6],[-4,6],[-4,-1],[-1,-3],[-1,6],[1,6],[1,-3],[4,-1],[4,6],[6,6],[6,-3],[0,-7],[-6,-3]]
  ).map(([x,y])=>new THREE.Vector2(x,y))));
  for(const side of [-1,1]){
    // Match the slope of both turret cheeks. The inner lines sit just
    // above the coloured stencil so they stay legible in the workshop.
    for(const [shape,color,offset] of [[badge,finish.stripe,.841],[detail,ink,.85]]){
      top(color,shape.clone().scale(.023,.0165,1).rotateY(side*TAU/4).rotateZ(side*.29),
        side*offset,.025,0);
    }
    for(const k of [-1,1]){
      body(finish.stripe,new THREE.BoxGeometry(.53,.021,k>0?.19:.071),
        side*1.097,.913-.034*k,1.14+.11*k,.17);
    }
    for(const j of [-1,0,1]){
      body(finish.stripe,new THREE.BoxGeometry(.032,.24,j?.055:.19),side*1.4,.78,-.04+j*.174);
    }
  }
  // The Scout and Guardian carry their own higher roof panels. Place the
  // patrol crest under those panels to preserve the role silhouettes.
  top(ink,new THREE.CylinderGeometry(.31,.33,.08,12),0,.487,-.08);
  top(finish.stripe,badge.scale(.026,.026,1),0,.531,-.08,-TAU/4);
  top(ink,detail.scale(.026,.026,1),0,.534,-.08,-TAU/4);
}
function applyPatrolLivery(mesh){
  const skin=mesh.userData.livery;
  if(!skin)return;
  const finish=patrolFinish();
  if(skin.finish===finish)return;
  skin.finish=finish;
  skin.paint.color.setHex(finish.hull);
  skin.dark.color.setHex(finish.dark);
  skin.label.visible=skin.stripes.visible=finish===PLAYER_COLS;
  for(const layer of skin.layers){
    layer.removeFromParent();
    disposeObj(layer);
  }
  skin.layers.length=0;
  if(finish===PLAYER_COLS)return;
  const fittings=[mesh.userData.chassis,skin.turret].map(parent=>{
    const layer=new THREE.Group();
    parent.add(layer);
    skin.layers.push(layer);
    return vehicleFittings(layer);
  });
  dawnStripes(finish,fittings[0].glow,fittings[1].glow);
  for(const f of fittings)f.build();
}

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
  const guides=m.group.userData.guides=[];
  for(const outline of [true,false]){
    const mesh=new THREE.Mesh(arrow,outline?new THREE.MeshBasicMaterial({color:0x122015}):lime);
    mesh.rotation.x=-Math.PI/2;
    mesh.position.set(0,outline?0.15:0.18,outline?3.65:3.49);
    if(outline) mesh.scale.setScalar(1.27);
    else mesh.name='heading';
    mesh.userData.isMarker=true;
    guides.push({mesh,y:mesh.position.y,z:mesh.position.z});
    m.group.add(mesh);
  }
}

// Merge the static fittings for each moving parent into a painted mesh and
// a luminous mesh. A model owns both, so normal pool eviction disposes them.
function vehicleFittings(parent){
  const p=new THREE.Vector3(),pose=new THREE.Object3D(),tint=new THREE.Color();
  function batch(lit){
    const points=[],uv=[],colors=[];
    function add(color,shape,x=0,y=0,z=0,rx=0,ry=0,rz=0){
      const {position,uv:tex}=shape.attributes;
      pose.position.set(x,y,z);pose.rotation.set(rx,ry,rz);pose.updateMatrix();
      tint.setHex(color);
      for(let i=0;i<(shape.index || position).count;i++){
        const j=shape.index?shape.index.getX(i):i;
        p.fromBufferAttribute(position,j).applyMatrix4(pose.matrix);
        points.push(p.x,p.y,p.z);
        if(!lit)uv.push(tex.getX(j),tex.getY(j));
        colors.push(tint.r,tint.g,tint.b);
      }
    }
    function build(){
      if(!points.length)return;
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      const finish=lit?new THREE.MeshBasicMaterial():vehicleFinish(0xffffff);
      finish.vertexColors=true;
      if(!lit){
        g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
        g.computeVertexNormals();
      }
      const mesh=new THREE.Mesh(g,finish);
      mesh.castShadow=mesh.receiveShadow=!lit;
      parent.add(mesh);
    }
    return {add,build};
  }
  const paint=batch(false),lights=batch(true);
  return {
    part:paint.add,glow:lights.add,
    build(){paint.build();lights.build();}
  };
}

// The factory variants keep the squad's olive paint and lime markings.
// A color band and high-contrast roof badge identify the role at a distance.
function fitPatrolModel(unit){
  fitVehicleTrim(unit.mesh.userData.chassis,unit.turretMesh,unit.modelType);
}
function fitVehicleTrim(chassis,turret,id,enemy=false){
  if(id==='patrol')return;
  const spec=patrolModels[id],hull=spec.hull || id;
  const body=vehicleFittings(chassis),top=vehicleFittings(turret);
  if(!enemy && hull!=='patrol')patrolTrim(hull,body,top);
  driveTrim(spec.drive,body,enemy);
  kitTrim(spec.kit,top,enemy);
  body.build();top.build();
}
// An opponent might return from the pool with a different design. Attach
// only the removable parts to these mounts, retaining its team colors.
function fitRivalModel(e){
  if(!patrolModels[e.modelType].hull)return;
  const body=new THREE.Group(),top=new THREE.Group();
  e.mesh.userData.chassis.add(body);
  e.turret.add(top);
  e.mesh.userData.rivalTrim=[body,top];
  fitVehicleTrim(body,top,e.modelType,true);
}

// Both full-detail and instanced vehicles use the same part shapes. The
// swept runners and segmented skirts stay visible beside all three hulls.
function driveTrim(drive,body,enemy){
  const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  const dark=0x23283a,white=0xfff4e2;
  if(drive==='sprint'){
    const paint=enemy?0xb93124:0x953eae,glow=enemy?0xff8750:0xff87ec;
    const fin=new THREE.ExtrudeGeometry(new THREE.Shape([
      [-1.14,0],[-.77,.09],[.75,.41],[1.42,.73],[1.19,.03],[.34,-.18],[-.85,-.17]
    ].map(([x,y])=>new THREE.Vector2(x,y))),{depth:.16,bevelEnabled:false});
    fin.translate(0,0,-.08);
    for(const s of [-1,1]){
      const x=s*1.49;
      body.part(dark,box(.26,.34,2.4),x,.77,-.13);
      body.part(paint,fin,x,1.04,-.12,0,Math.PI/2);
      body.glow(glow,box(.179,.036,1.51),x,1.294,-.12,.207);
      body.glow(glow,box(.179,.05,.64),x,1.616,-1.2,.45);
      for(let i=0;i<3;i++){
        const z=-.76-i*.18;
        body.part(dark,box(.024,.23+i*.076,.087),s*1.57,1.19+i*.037,z,-.27);
      }
      for(const z of [-.28,.04,.36]){
        body.part(white,box(.04,.31,.103),s*1.625,.747,z,-.41);
      }
    }
  }else if(drive==='bulwark'){
    const paint=enemy?0xa73522:0x3261b9,glow=enemy?0xff8750:0x7bbcff;
    const pad=plateGeometry([[.41,.151,.29,.069],[.98,.179,.316,.071],[1.18,.107,.28,.065]]);
    for(const s of [-1,1]){
      const x=1.54*s;
      body.part(dark,box(.27,.45,2.62),x,.69,-.055);
      for(let i=0;i<4;i++){
        const z=i*.674-1.06;
        body.part(paint,pad,x,0,z);
        body.part(white,box(.186,.029,.08),x,1.191,z-.18);
        body.part(dark,box(.046,.28,.39),s*1.709,.8,z);
        body.glow(glow,box(.056,.086,.31),s*1.716,.831,z);
      }
    }
  }
}
function kitTrim(kit,top,enemy){
  const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  const dark=0x172536,steel=0x859198;
  if(kit==='beacon'){
    // A tilted signal halo and a cream core above a small yoke.
    const paint=enemy?0xd6451c:0xf99721,light=enemy?0xff8646:0xffec60;
    top.part(dark,box(.76,.23,.34),0,.34,-.82);
    for(const s of [-1,1])top.part(paint,box(.124,.35,.16),s*.31,.55,-.855,0,0,-s*.22);
    top.part(dark,new THREE.TorusGeometry(.4,.097,6,16),0,.894,-.862,-.79);
    top.glow(light,new THREE.TorusGeometry(.397,.046,5,16),0,.957,-.805,-.79);
    top.part(paint,new THREE.CylinderGeometry(.10,.15,.45,8),0,.716,-.85);
    top.glow(0xfff7d1,new THREE.OctahedronGeometry(.137),0,.98,-.85);
  }else if(kit==='mender'){
    const paint=enemy?0xc3422f:0x13986d,light=enemy?0xff8750:0x66ff9c;
    const crate=plateGeometry([[.24,.574,.278,.095],[.64,.574,.278,.095],[.716,.488,.225,.09]]);
    top.part(paint,crate,0,0,-.833);
    for(const s of [-1,1]){
      top.part(dark,box(.114,.34,.55),s*.413,.523,-.835);
      top.part(steel,box(.099,.044,.49),s*.413,.726,-.835);
      top.glow(light,box(.058,.16,.298),s*.579,.511,-.835);
      top.part(dark,box(.17,.24,.29),s*.39,.233,-.803);
    }
    top.glow(0xf0ffe6,box(.4,.035,.145),0,.729,-.83);
    top.glow(0xf0ffe6,box(.145,.035,.4),0,.731,-.83);
  }
}
// Preserve the exact roof badges and silhouette on the distant models too.
function patrolTrim(kind,body,top){
  const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  const dark=0x24313b,white=0xfff6cf;
  if(kind==='scout'){
    const mint=0x38e9da,teal=0x10a395;
    const trim=plateGeometry([[-.06,.23,.73,.12],[.055,.18,.68,.11]]);
    for(const s of [-1,1]){
      const x=1.095*s;
      body.part(teal,trim,x,1.012,.46,.05);
      body.glow(mint,box(.13,.029,1.05),x,1.083,.45,.05);
      for(const z of [-1.05,-.72]){
        body.part(teal,box(.52,.05,.2),x,1.264,z,0,-s*.2);
        body.part(white,box(.51,.029,.048),x,1.294,z,0,-s*.2);
      }
      body.glow(mint,box(.042,.095,1.19),s*1.39,.78,-.04);
    }
    top.part(dark,plateGeometry([[.29,.5,.48,.16,-.04],[.535,.45,.41,.14,-.04]]));
    for(const z of [-.164,.149])for(const s of [-1,1]){
      top.glow(mint,box(.43,.044,.135),s*.165,.559,z,0,s*.51);
    }
    // Slanted radio aerial with a bright, diamond-shaped locator.
    top.part(teal,box(.19,.18,.25),-.66,.28,-.34);
    top.part(dark,new THREE.CylinderGeometry(.023,.045,1.08,6),-.66,.85,-.49,-.25);
    top.glow(mint,new THREE.OctahedronGeometry(.113),-.66,1.4,-.63);
  }else{
    const orange=0xf58824,sun=0xffcc51;
    const tile=plateGeometry([[.72,.344,.432,.095],[1.13,.344,.432,.095],[1.293,.268,.37,.084]]);
    for(const s of [-1,1]){
      const x=1.109*s;
      for(const z of [-.96,-.06,.84]){
        body.part(orange,tile,x,0,z);
        body.part(dark,box(.29,.045,.45),x,1.306,z);
        for(const k of [-1,0,1])body.part(sun,box(.234,.026,.07),x,1.336,z+k*.14);
        body.part(dark,box(.028,.235,.48),s*1.458,.963,z);
        body.glow(sun,box(.032,.087,.42),s*1.466,.983,z);
      }
    }
    top.part(orange,plateGeometry([[.29,.58,.51,.17,-.05],[.54,.49,.42,.13,-.05]]));
    const badge=new THREE.ShapeGeometry(new THREE.Shape(
      [[0,.38],[.36,.27],[.31,-.135],[0,-.35],[-.31,-.135],[-.36,.27]].map(([x,y])=>new THREE.Vector2(x,y))));
    top.part(dark,badge,0,.556,-.05,-Math.PI/2);
    top.glow(white,badge.clone().scale(.75,.75,1),0,.566,-.05,-Math.PI/2);
  }
}

function bossProfile(m,boss){
  const body=vehicleFittings(m.group.userData.chassis),top=vehicleFittings(m.turret);
  const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  const shape=points=>new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  const symbol=points=>new THREE.ShapeGeometry(shape(points));
  const white=0xfff4d9,accent=boss.accent;
  const flat=-Math.PI/2;
  if(boss.id==='foundry'){
    // Cast side skirts, furnace shutters and the six points of the crown.
    const iron=0x422b2a,coal=0x211c23,brass=0xeb952a,edge=0xffce58;
    const skirt=plateGeometry([[-.28,.268,1.14,.12],[-.19,.342,1.24,.16],
      [.116,.342,1.24,.16],[.26,.21,1.09,.09]]);
    const panel=box(.064,.335,.58),bolt=new THREE.CylinderGeometry(.044,.048,.032,6);
    for(const s of [-1,1]){
      body.part(iron,skirt,s*1.205,.843,-.126);
      for(const z of [-.83,-.13,.57]){
        body.part(brass,panel,s*1.552,.823,z);
        for(const d of [-1,1]){
          body.part(edge,bolt,s*1.598,.908,z+.21*d,0,0,Math.PI/2);
          body.part(iron,box(.021,.117,.065),s*1.59,.745,z+.103*d,.45);
        }
        body.part(brass,box(.34,.056,.6),s*1.206,1.123,z);
      }
      body.glow(accent,box(.064,.041,1.963),s*1.477,1.042,-.127);
      body.part(iron,box(.49,.331,.121),s*1.206,.854,1.106);
      for(let i=0;i<3;i++){
        body.glow(i===0?white:accent,box(.342,.047,.058),s*1.206,.954-.096*i,1.17);
      }
      body.part(iron,box(.56,.536,.55),s*1.12,1.064,-1.19);
      body.part(brass,box(.516,.12,.535),s*1.12,1.368,-1.19);
      body.part(coal,new THREE.CylinderGeometry(.188,.19,.044,8),s*1.12,1.443,-1.19);
      body.glow(0xff5723,new THREE.CylinderGeometry(.14,.14,.049,8),s*1.12,1.447,-1.19);
      top.part(brass,box(.065,.196,.66),s*.804,-.045,-.061);
      top.glow(accent,box(.07,.042,.43),s*.814,-.034,-.061);
    }
    body.part(iron,box(1.29,.377,.094),0,.648,1.649);
    for(let i=-4;i<=4;i++){
      body.glow(i%2?0xff5723:accent,box(.069,.26,.032),i*.133,.655,1.705);
    }
    for(const z of [-.092,.092])body.part(coal,box(1.24,.039,.065),0,.644+z,1.726);
    top.part(iron,new THREE.CylinderGeometry(.69,.72,.161,6),0,.366,-.034);
    top.part(brass,new THREE.TorusGeometry(.718,.087,5,6),0,.441,-.034,flat);
    top.glow(accent,new THREE.TorusGeometry(.722,.029,5,6),0,.369,-.034,flat);
    const tooth=new THREE.CylinderGeometry(.078,.167,.27,4);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,x=Math.cos(a)*.714,z=Math.sin(a)*.714-.034;
      top.part(brass,tooth,x,.556,z,0,-a);
      top.glow(edge,box(.108,.038,.108),x,.696,z,0,-a);
    }
    top.glow(white,symbol([[-.34,.19],[-.14,.038],[0,.285],[.14,.038],[.34,.19],
      [.24,-.213],[-.24,-.213]]),0,.451,-.034,flat);
  }else if(boss.id==='switchback'){
    // Swept stabilizers, chevron pinstripes and checked racing stripes.
    const pink=0xf03378,carbon=0x352037;
    const outline=[[0,0],[.73,.34],[1.42,.99],[1.88,1.04],[1.58,.19],[1.12,0]];
    const fin=new THREE.ExtrudeGeometry(shape(outline),
      {depth:.13,bevelThickness:.024,bevelSize:.025,bevelSegments:1});
    fin.translate(0,0,-.065);
    const square=box(.104,.015,.104);
    const deck=plateGeometry([[-.145,.273,1.5,.14],[.075,.295,1.39,.13],[.148,.231,1.3,.09]]);
    for(const s of [-1,1]){
      const yaw=-s*.175;
      body.part(carbon,box(.59,.28,1.98),s*1.184,.86,-.46,0,yaw);
      body.part(pink,deck,s*1.168,1.001,-.13,0,yaw);
      const wingYaw=-s*.275;
      body.part(pink,fin,s*1.136,1.094,-.27,0,Math.PI/2+wingYaw);
      body.glow(accent,box(.046,.09,1.41),s*1.44,.86,-.2,0,yaw);
      body.glow(accent,box(.305,.073,.048),s*1.41,1.05,-1.51,0,yaw);
      for(let k=0;k<2;k++){
        body.part(white,box(.42,.025,.12),s*(1.047+.046*k),1.151,.58-.26*k,0,-s*.43);
        const slash=box(.193,.506,.093).rotateX(-.42).translate(0,.527,-1.292-.216*k);
        body.part(white,slash,s*1.136,1.094,-.27,0,wingYaw);
      }
      for(let j=0;j<4;j++)for(let k=0;k<2;k++){
        const x=(j-1.5)*.104,z=(k-1)*.104;
        body.part((j+k)%2?carbon:white,square,s*1.145+x*Math.cos(yaw)+z*Math.sin(yaw),1.151,z*Math.cos(yaw)-x*Math.sin(yaw),0,yaw);
      }
      for(let i=0;i<2;i++)top.glow(i?accent:white,box(.536,.044,.154),s*.218,.455,.204-i*.32,0,s*.59);
    }
    top.part(carbon,plateGeometry([[.32,.534,.443,.15],[.442,.512,.42,.135]]));
  }else if(boss.id==='warden'){
    // Overlapping glacier plates and an enamel shield on the rotating crown.
    const ice=0xa9dae9,navy=0x163446;
    const guard=plateGeometry([[.71,.396,.47,.12],[1.034,.404,.478,.1],[1.216,.307,.394,.118]]);
    const vent=box(.265,.031,.11);
    for(const s of [-1,1]){
      body.part(navy,plateGeometry([[.43,.315,1.37,.18],[.955,.394,1.465,.17]]),s*1.24,0,-.06);
      for(let i=-1;i<=1;i++){
        const z=i*.976-.06;
        body.part(ice,guard,s*1.26,0,z);
        body.part(navy,box(.37,.04,.64),s*1.26,1.218,z);
        for(let k=-1;k<=1;k++){
          body.glow(accent,vent,s*1.26,1.243,z+.176*k);
        }
        body.part(navy,box(.025,.192,.57),s*1.669,.893,z);
        body.glow(accent,box(.026,.08,.44),s*1.688,.893,z);
      }
      body.part(ice,box(.97,.44,.205),s*.44,.578,1.65,0,s*.235);
      for(const end of [-1,1]){
        body.part(navy,box(.372,.151,.047),s*1.26,.906,end*1.451-.06);
        body.glow(accent,box(.272,.069,.049),s*1.26,.906,end*1.463-.06);
      }
      body.glow(accent,box(.81,.1,.032),s*.453,.62,1.757,0,s*.235);
    }
    top.part(navy,plateGeometry([[.282,.61,.538,.25],[.478,.58,.504,.209]]));
    const shield=[[0,.46],[.447,.318],[.393,-.176],[0,-.465],[-.393,-.176],[-.447,.318]];
    for(const [scale,y,color] of [[1,.486,accent],[.81,.496,navy]]){
      top.glow(color,symbol(shield).scale(scale,scale,1),0,y,0,flat);
    }
    top.glow(white,symbol([[0,.283],[.174,.016],[0,-.246],[-.174,.016]]),0,.505,0,flat);
    const badge=new THREE.ExtrudeGeometry(shape(shield),
      {depth:.19,bevelThickness:.02,bevelSize:.032,bevelSegments:1});
    body.part(navy,badge.scale(.748,.748,1),0,.647,1.733);
    body.glow(accent,symbol(shield).scale(.591,.591,1),0,.647,1.954);
    body.glow(navy,symbol(shield).scale(.457,.457,1),0,.647,1.968);
  }else if(boss.id==='tempest'){
    // Arc pylons flank a tilted luminous halo and its split lightning insignia.
    const violet=0x8143cb,ink=0x2d1b48;
    const base=plateGeometry([[.63,.173,.324,.112],[.919,.337,.471,.21],[1.117,.287,.36,.18]]);
    const coil=new THREE.CylinderGeometry(.215,.245,.225,8);
    const band=new THREE.CylinderGeometry(.186,.195,.104,8);
    const cap=new THREE.CylinderGeometry(.125,.16,.086,8);
    const dot=new THREE.CylinderGeometry(.073,.081,.022,8);
    for(const s of [-1,1]){
      body.part(ink,box(.38,.324,2.26),s*1.33,.754,-.13);
      for(const sign of [-1,1]){
        const z=.978*sign-.07;
        body.part(violet,base,s*1.367,0,z);
        body.part(ink,coil,s*1.367,1.185,z);
        body.glow(accent,band,s*1.367,1.314,z);
        body.part(violet,cap,s*1.367,1.395,z);
        body.glow(white,dot,s*1.367,1.441,z);
      }
      for(let i=-2;i<=2;i++){
        body.part(violet,box(.49,.259,.126),s*1.35,.975,-.07+.195*i);
        if(i<2)body.glow(accent,box(.5,.126,.054),s*1.35,1.009,.027+.195*i);
      }
      top.part(ink,box(.135,.439,.195),s*.74,.414,-.076,0,0,-s*.15);
    }
    top.part(ink,new THREE.CylinderGeometry(.514,.58,.125,12),0,.414,-.08);
    top.part(ink,new THREE.TorusGeometry(.76,.103,6,32),0,.67,-.08,flat+.26);
    top.glow(accent,new THREE.TorusGeometry(.795,.067,6,32),0,.728,-.068,flat+.26);
    const clasp=box(.106,.193,.189).translate(0,.773,0);
    for(let i=0;i<8;i++){
      top.part(violet,clasp,0,.717,-.071,flat+.26,0,(i+.5)*TAU/8);
    }
    top.glow(white,symbol([[-.026,.412],[.281,.412],[.055,.074],[.32,.074],[-.226,-.422],[-.043,-.061],[-.28,-.061]]),0,.492,-.08,flat);
  }
  body.build();top.build();
}

function roleProfile(m,role,boss){
  if(role==='elite' && boss)return bossProfile(m,boss);
  if(role==='standard') return;
  const accent=new THREE.MeshLambertMaterial({color:role==='rival'?0x24d9f7:0x758298});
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
}
