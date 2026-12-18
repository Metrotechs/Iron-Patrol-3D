'use strict';
// Reusable surface maps. Generate once so changing arenas never reallocates them.
// The channels hold different scales. The blue height field defines broad
// drainage basins, the red breaks up their edges, the green is aggregate.
function mottledMap(seed){
  const rand=seededVisuals(seed);
  return canvasTexture(512,(g,s)=>{
    for(const n of [8,16,32,64,128,256,512]){
      const tile=document.createElement('canvas');
      tile.width=tile.height=n+2;
      const ctx=tile.getContext('2d');
      const values=Uint8Array.from({length:n*n*3},()=>rand()*256);
      const data=ctx.createImageData(n+2,n+2);
      for(let y=0;y<n+2;y++)for(let x=0;x<n+2;x++){
        const i=(y*(n+2)+x)*4,j=((y%n)*n+x%n)*3;
        data.data[i]=values[j];
        data.data[i+1]=n===512?values[j+1]:(n>=128?values[j]:128);
        data.data[i+2]=n<=32?values[j+2]:128;
        data.data[i+3]=255;
      }
      ctx.putImageData(data,0,0);
      g.globalAlpha=n===8?1:n===512?.35:.205;
      g.drawImage(tile,1,1,n,n,0,0,s,s);
    }
  },1);
}
const terrainNoise=mottledMap(717);
terrainNoise.anisotropy=4;
const wearMap=canvasTexture(512,(g,s)=>{
  const rand=seededVisuals(251);
  g.fillStyle='#efede5';g.fillRect(0,0,s,s);
  // Broad patches of dust and rubbed paint remain visible at gameplay distance.
  for(let i=0;i<92;i++){
    const x=rand()*s,y=rand()*s,r=rand()*60+6;
    const patch=g.createRadialGradient(x,y,0,x,y,r);
    patch.addColorStop(0,i%3?'#3829162c':'#fffedd88');
    patch.addColorStop(1,'#6b563200');
    g.fillStyle=patch;g.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let n=0;n<5000;n++){
    const x=rand()*s,y=rand()*s;
    g.fillStyle=n%4?'#24263226':'#fff4ddaa';
    g.fillRect(x,y,rand()*3,rand()*2);
  }
  for(let n=0;n<95;n++){
    const x=rand()*s,y=rand()*s;
    g.strokeStyle=n%3?'#28202566':'#fffff9cc';
    g.lineWidth=.9+rand()*2.7;
    g.beginPath();g.moveTo(x,y);g.lineTo(x+rand()*45,y+rand()*12);g.stroke();
  }
  for(let i=0;i<300;i++){
    const x=rand()*s,y=rand()**3*32;
    g.fillStyle=i%3?'#43301ccc':'#fffdeb';
    g.fillRect(x,y,rand()*11,rand()*6);
    g.fillRect(x,s-y,rand()*15,rand()*6);
  }
  g.strokeStyle='#4d473da6';g.lineWidth=6;g.strokeRect(0,0,s,s);
  g.strokeStyle='#fffbed';g.lineWidth=3;g.strokeRect(6,6,s-12,s-12);
});
wearMap.encoding=THREE.sRGBEncoding;
wearMap.anisotropy=4;
function enamel(color,metalness=.36,roughness=.53){
  return new THREE.MeshStandardMaterial({color,map:wearMap,metalness,roughness,
    bumpMap:wearMap,bumpScale:.007});
}

// Keep the procedural sample scales in metres on all three arenas. The
// field repeats its color tile, while the road maps carry unique markings.
const wetRoad={value:0},nightLight={value:0};
const puddleImage={value:null},puddleProjection={value:new THREE.Matrix4()},puddleActive={value:0};
// Ground and roofs share a world-space sample, so a passing shadow lines
// up at the edge of every building, street and tiling field texture.
function skyShade(shader,roof=false){
  Object.assign(shader.uniforms,{noiseField:{value:terrainNoise},weatherClock,cloudStrength,snowCover,nightLight});
  const varying='varying vec2 skyXZ; varying float skyUp;\n';
  shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    #ifdef USE_INSTANCING
      // The same batch contains both roofs and walls in the outer districts.
      skyXZ=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xz;
      skyUp=normal.y;
    #else
      skyXZ=(modelMatrix*vec4(transformed,1.)).xz;
      skyUp=1.;
    #endif
  `);
  shader.fragmentShader=`
    uniform sampler2D noiseField;
    uniform float weatherClock,cloudStrength,snowCover,nightLight;
    ${varying}
  `+shader.fragmentShader.replace('#include <alphatest_fragment>',`
    #include <alphatest_fragment>
    ${roof?`
      if(snowCover>.5 && skyUp>.5){
        vec3 frost=texture2D(noiseField,skyXZ/16.).rgb-.5;
        float drift=smoothstep(-.17,.14,frost.b+frost.r*.5+frost.g*.17);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.59,.72,.84)+frost.g,.12+.56*drift);
      }
    `:''}
  `).replace('#include <output_fragment>',`
      if(cloudStrength>0.){
        float clouds=texture2D(noiseField,(skyXZ+weatherClock*vec2(1.7,-.58))/134.).b;
        float shade=smoothstep(.46,.65,clouds)*cloudStrength*(1.-nightLight);
        outgoingLight*=1.-shade*vec3(1.,.89,.66);
      }
      #include <output_fragment>
    `);
}
function weatherRoof(material){
  material.onBeforeCompile=shader=>skyShade(shader,true);
  return material;
}

// Shared, mipmapped aggregate. Each chip has an embedded shadow and a broken
// light edge. Draw across tile boundaries so even long camera pans stay seamless.
const stoneGrain=canvasTexture(512,(g,s)=>{
  const rnd=seededVisuals(9081);
  g.fillStyle='#808080';g.fillRect(0,0,s,s);
  for(let i=0;i<8600;i++){
    const x=rnd()*s,y=rnd()*s,r=.65+3.75*rnd()**4,angle=rnd()*Math.PI;
    const depth=.31+rnd()*.58,lit=rnd()>.42;
    for(const dx of [0,x<6?s:x>s-6?-s:null]){
      if(dx===null)continue;
      for(const dy of [0,y<6?s:y>s-6?-s:null]){
        if(dy===null)continue;
        g.globalAlpha=depth;
        g.fillStyle='#141414';g.beginPath();
        g.ellipse(x+dx,y+dy+r*.27,r,r*.7,angle,0,TAU);g.fill();
        g.fillStyle=lit?'#ededed':'#626262';g.beginPath();
        g.ellipse(x+dx,y+dy-r*.21,r*.89,r*.52,angle,0,TAU);g.fill();
      }
    }
  }
},1);
stoneGrain.anisotropy=4;
function terrainMaterial(map,meters,alphaTest=0){
  map.anisotropy=4;
  const field=map===groundTex;
  // Match the Classic texture origin so puddles and snowpacks span both layers.
  const origin=field?0:CLASSIC_RADIUS-meters/2;
  const material=new THREE.MeshStandardMaterial({map,alphaTest,roughness:.88});
  const canyon=state.arena==='canyon',arctic=state.arena==='arctic';
  material.customProgramCacheKey=()=> 'grit-'+meters+'-'+alphaTest+'-'+canyon+'-'+arctic;
  material.onBeforeCompile=shader=>{
    yardLight.attach(shader);
    Object.assign(shader.uniforms,{chipsMap:{value:stoneGrain},snowDrift:frontArt.snow,wetRoad,puddleImage,puddleProjection,puddleActive},battlefieldWear.uniforms);
    shader.fragmentShader=battlefieldWear.surfaceGLSL+
      'uniform sampler2D chipsMap,puddleImage;uniform mat4 puddleProjection;uniform float wetRoad,puddleActive,snowDrift;uniform vec2 surfaceWeather;\n'+shader.fragmentShader
      .replace('#include <alphatest_fragment>',`
        #include <alphatest_fragment>
        ${arctic && !field?'vec3 slab=diffuseColor.rgb;':''}
        vec2 pos=vUv*${meters.toFixed(6)}+vec2(${origin.toFixed(6)});
        vec3 earth=texture2D(noiseField,pos/41.).rgb-.5;
        vec3 grit=texture2D(noiseField,pos/10.7).rgb-.5;
        vec3 dust=texture2D(noiseField,pos/3.6).rgb-.5;
        float chip=0.;
        if(cameraPosition.y<18.){
          chip=(texture2D(chipsMap,pos/${field?'6.8':'3.7'}).r-.48)*
            (1.-smoothstep(11.,18.,cameraPosition.y));
        }
        float height=earth.b+earth.r*.23+grit.b*.32+grit.r*.1+chip*.036;
        float damp=max(wetRoad,surfaceWeather.x*.64);
        float waterLevel=surfaceWeather.x*.077;
        float pool=(1.-smoothstep(-.071+waterLevel,-.053+waterLevel,height))*damp;
        vec4 tread=fieldWearActive>.5?wearAt(skyXZ):vec4(0.);
        float rut=tread.r*(.66+.34*smoothstep(-.12,.13,dust.r));
        float bowl=tread.b*(.69+.31*smoothstep(-.13,.14,grit.b));
        float raised=max(tread.g,tread.a);
        float aggregate=grit.g+earth.g*.52+dust.g*.86;
        float patches=earth.r+grit.r*.54;
        float relief=aggregate*.62+grit.r*.45+dust.r*.4;
        float loose=chip*(1.-pool)*(.69+smoothstep(-.1,.13,grit.b+earth.r)*.63);
        ${field?`
          // In exposed areas shorter grass gives way to sandy, tracked soil.
          float soil=smoothstep(.015,.21,patches+earth.b*.4);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.195,.14,.086),soil*.92);
          diffuseColor.rgb*=vec3(.78,.85,.75);
          ${canyon?'diffuseColor.rgb=mix(vec3(.26,.088,.036),vec3(.62,.31,.119),soil);':''}
          // Short folded patches between clumps give the blades a darker bed.
          float thatch=smoothstep(-.09,.16,dust.r+grit.b+earth.r);
          diffuseColor.rgb*=mix(vec3(.59,.69,.56),vec3(1.13,1.12,1.),max(soil,thatch));
          loose*=.6+soil;
          pool*=.22;
          relief*=1.3;
        `:`
          // Older lanes lose small flakes of paint down to the asphalt.
          float paint=smoothstep(.31,.58,diffuseColor.r);
          loose*=1.-paint*.77;
          float chips=smoothstep(.145,.265,grit.r+dust.g+earth.g*.35);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.058,.061),paint*chips*.82);
          diffuseColor.rgb*=mix(vec3(.68,.71,.76),vec3(1.),paint);
          ${alphaTest?`
            float edge=1.-smoothstep(.52,1.,texture2D(map,vUv,3.).a);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.115,.066),edge*.72);
          `:''}
        `}
        diffuseColor.rgb*=clamp(.98+patches*1.35+grit.b*1.42+relief*1.45,.27,1.85);
        relief+=loose*.39;
        diffuseColor.rgb*=clamp(1.+loose*1.36,.35,1.7);
        float rim=wetRoad*(1.-smoothstep(.005,.044,abs(height+.047)));
        diffuseColor.rgb*=1.-wetRoad*.22-pool*.36-rim*.23;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.71,.56,.41),smoothstep(.065,.18,earth.b+grit.r*.47));
        float snowAmount=max(snowCover,surfaceWeather.y);
        if(snowAmount>.01){
          // Thin windblown slush on worn pavement, deeper drifts in the grass.
          float pack=smoothstep(-.15,.09,height+patches*.32+dust.r*.21);
          float depth=${field?'.58+.41*pack':'(.045+.56*pack)*(1.-paint*.88)'};
          vec3 powder=vec3(.53,.65,.77)+relief*.34+earth.b*.21;
          float drift=max(snowDrift,surfaceWeather.y);
          float packDepth=min(1.,depth+drift*(.1+.33*pack))*snowAmount;
          packDepth*=1.-.68*rut-.27*bowl;
          diffuseColor.rgb=mix(diffuseColor.rgb,powder,packDepth);
          relief*=.64;
        }
        ${arctic && !field?`
          // Clear ice interrupts the snow pack. Keep painted fractures visible.
          float ice=1.-smoothstep(14.6,17.65,length(skyXZ));
          ice=max(ice,1.-smoothstep(9.,10.8,min(length(skyXZ-vec2(42.,-13.)),length(skyXZ+vec2(42.,-13.)))));
          diffuseColor.rgb=mix(diffuseColor.rgb,slab*vec3(.66,.92,1.08),ice);
          pool=max(pool,.67*ice);relief*=1.-.88*ice;
        `:''}
        // Raised shoulders catch light around the darker compressed soil.
        // A broken, granular rim stays visible around cooled impacts.
        relief+=raised*.46-rut*.85-bowl*1.19;
        float charred=smoothstep(.06,.66,tread.b*(1.+.29*grit.r+.32*dust.b));
        vec3 scorched=vec3(.047,.033,.023)+max(0.,dust.g)*.055;
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.42*rut),scorched,charred*.91);
        float rubble=tread.a*(.23+.77*smoothstep(-.095,.118,dust.g+grit.b));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.235,.17,.11),rubble*.57);
        diffuseColor.rgb+=tread.g*(vec3(.066,.039,.019)+snowAmount*vec3(.14,.17,.22))*(.71+.78*dust.g);
        pool=max(pool,damp*rut*.72);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(clamp(.83+patches*.6+loose*.25-.31*damp-rim*.16,.29,.98),.13,pool);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec2 grad=vec2(dFdx(relief),dFdy(relief));
        normal=normalize(normal+vec3(grad*(.84-.78*pool),0.));
        float sheen=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        // A grazing view catches more of the overcast sky on standing water.
        vec3 reflectedSky=mix(vec3(.094,.143,.195),vec3(.46,.59,.69),sheen);
        reflectedSky*=mix(vec3(1.),vec3(.17,.25,.37),nightLight);
        ${field?'':`
          // Stagger small expanding rings across the puddles, in metres.
          float ripple=0.;
          if(damp>.47){
            vec2 cell=skyXZ*1.36;
            vec2 jitter=texture2D(noiseField,(floor(cell)+.5)/64.).rg;
            float age=fract(weatherClock*1.38+jitter.r*17.);
            float radius=length(fract(cell)-.5-(jitter-.5)*.54);
            float ring=radius-age*.35;
            ripple=((1.-smoothstep(.002,.034,abs(ring)))+
              .52*(1.-smoothstep(.002,.021,abs(ring+.067))))*(1.-age);
            // Dark troughs trail the bright rings. Small wind ripples
            // also break up the sky on the direct WebGL path.
            float trough=(1.-smoothstep(.002,.034,abs(ring+.034)))*(1.-age);
            float wave=texture2D(noiseField,pos*vec2(.21,.91)+weatherClock*vec2(.036,-.15)).b-.5;
            reflectedSky*=clamp(.97+wave*2.6-trough*.83,.36,1.46);
            reflectedSky+=ripple*mix(.39,.13,nightLight);
            normal=normalize(normal+vec3((ripple-trough)*.16,wave*.28,0.)*pool);
            // Mirror the bulbs in the road plane. The elongated highlights
            // persist when the real lamp is just outside the camera frustum.
            if(yardPower>0.){
              vec3 world=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
              vec3 eye=normalize(cameraPosition-world);
              vec3 bounce=vec3(-eye.x,eye.y,-eye.z);
              float glint=0.;
              for(int i=0;i<4;i++){
                vec3 delta=fixtures[i].xyz-world;
                float d2=max(.01,dot(delta,delta));
                vec3 l=delta*inversesqrt(d2);
                vec2 mismatch=bounce.xz-l.xz;
                float across=dot(mismatch,vec2(eye.z,-eye.x));
                float along=bounce.y-l.y;
                float blur=.033+.081*(1.-pool)+.095*abs(relief);
                across+=grit.r*.071+ripple*.028+wave*.17;
                float norm=dot(mismatch,mismatch)*.7+
                  across*across/(blur*blur)+along*along*10.;
                glint+=fixtures[i].w*(1.-smoothstep(55.,176.,d2))/(1.+d2*.016)*
                  (exp(-norm*1.7)+.13*exp(-norm*.15));
              }
              totalEmissiveRadiance+=vec3(2.8,1.34,.4)*yardPower*glint*
                (.065+pool*.76+sheen*.5)*clamp(.94+aggregate*2.9,.14,1.66);
            }
          }
          // The same fixtures that reflect in the road also illuminate dry
          // pavement. Modulate the return by paint and aggregate albedo.
          if(yardPower>0.){
            float poolLight=0.;
            for(int i=0;i<4;i++){
              vec3 lamp=fixtures[i].xyz;
              vec2 delta=lamp.xz-skyXZ;
              float radius2=dot(delta,delta)/max(1.,lamp.y*lamp.y);
              poolLight+=fixtures[i].w*exp(-radius2*.83)/(1.+radius2);
            }
            totalEmissiveRadiance+=yardPower*poolLight*vec3(1.,.53,.19)*
              (vec3(.046)+diffuseColor.rgb*2.68)*(1.-pool*.47);
          }
          if(puddleActive>.5){
            vec3 worldPoint=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
            vec4 proj=puddleProjection*vec4(worldPoint,1.);
            vec2 uv=proj.xy/proj.w*.5+.5;
            uv+=vec2(grit.r+earth.g,relief+ripple*.29)*vec2(.015,.049);
            vec3 reflected=texture2D(puddleImage,uv).rgb;
            reflectedSky=mix(reflectedSky,reflected*(.56+sheen)+ripple*.13,.96);
            totalEmissiveRadiance+=.054*(1.-pool)*reflected;
          }
        `}
        totalEmissiveRadiance+=pool*reflectedSky*clamp(.82+3.*grit.b+earth.r,.26,1.26);
        totalEmissiveRadiance+=nightLight*diffuseColor.rgb*vec3(.025,.046,.094);
      `);
    // Dry grass scatters the low sun instead of mirroring it like tarmac.
    if(field)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      reflectedLight.directSpecular*=.14+.43*wetRoad+.25*snowCover;
    `);
    skyShade(shader);
    surfaceLight.terrain(shader);
    // Opaque HDR pavement can use spare alpha for the reflection mask.
    // The mirror preview already has its own projected image.
    if(!field)shader.fragmentShader=shader.fragmentShader.replace('#include <output_fragment>',`
      #include <output_fragment>
      gl_FragColor.a=1.-${arctic?'max(damp,ice)':'damp'}*(1.-puddleActive)*clamp(.15+.7*pool+.33*sheen+.2*relief,.025,.95);
    `);
  };
  return material;
}
// Age the pavement in world units, keeping seed generation independent.
function weatherPavement(g){
  const rand=seededVisuals(571);
  g.save();
  g.globalCompositeOperation='source-atop';
  // Sunken tar repairs, with a slightly raised light-catching seam.
  for(let i=0;i<108;i++){
    const x=rand()*108-54,z=rand()*108-54;
    g.save();g.translate(x,z);g.rotate((rand()-.5)*.06);
    const w=1+rand()*2.4,d=.55+rand()*1.7;
    g.fillStyle='#1c22253a';g.fillRect(0,0,w,d);
    g.lineWidth=.063;g.strokeStyle='#0d171948';g.strokeRect(0,0,w,d);
    g.fillStyle='#d0c7b026';g.fillRect(0,d+.045,w,.051);
    g.restore();
  }
  // Faded pairs of wheel paths run along the main access lane.
  for(const side of [-1,1]){
    g.save();g.scale(side,side);
    for(const x of [1.06,2.77]){
      for(let i=0;i<24;i++){
        const z=rand()*105-54;
        g.lineWidth=.18+rand()*.35;g.strokeStyle='#1216190c';
        const a=x+(rand()-.5)*.34;
        g.beginPath();g.moveTo(a,z);g.lineTo(a+rand()*.44-.22,z+rand()*16+3);g.stroke();
      }
    }
    g.restore();
  }
  for(let n=0;n<215;n++){
    const x=rand()*110-55,z=rand()*110-55;
    g.save();g.translate(x,z);g.rotate(rand()*TAU);
    const radius=.42+rand()*2.2;
    const stain=g.createRadialGradient(0,0,0,0,0,radius);
    stain.addColorStop(0,n%2?'#120f0a6a':'#6b452966');
    stain.addColorStop(1,'#130e0700');
    g.scale(1,.7);
    g.fillStyle=stain;g.fillRect(-radius,-radius,radius*2,radius*2);
    g.strokeStyle='#161a1d88';g.lineWidth=.04+rand()*.05;
    g.beginPath();g.moveTo(0,0);
    let a=0,b=0;
    for(let i=0;i<14;i++){
      a+=rand()*.43;b+=rand()*.48-.24;
      g.lineTo(a,b);
      if(i===5){g.lineTo(a+.23,b-.45);g.lineTo(a+.8,b-.7);g.moveTo(a,b);}
    }
    g.stroke();
    g.restore();
  }
  for(const side of [-1,1]){
    for(let i=-48;i<=48;i+=12){
      const x=side*3.65;
      g.fillStyle='#242726';g.fillRect(x-.22,i-.6,.44,1.2);
      for(let j=-5;j<=5;j++){
        g.fillStyle='#716f63';g.fillRect(x-.2,i+j*.1,.4,.04);
      }
    }
    g.save();g.scale(side,side);
    for(const r of [6.1,7.85]){
      g.lineWidth=.31;g.strokeStyle='#201d1c47';
      g.beginPath();g.arc(8.7,-15,r,.81,3.24);g.stroke();
      g.lineWidth=.055;g.strokeStyle='#e9ddbf23';g.stroke();
    }
    for(const x of [1.34,2.84]){
      g.lineWidth=.24;g.strokeStyle='#10151944';
      g.beginPath();g.moveTo(x,-15);g.bezierCurveTo(x,-10,x-.85,-8,x+.4,-5);g.stroke();
    }
    g.restore();
  }
  g.restore();
}
const stencilMap=canvasTexture(256,(g,s)=>{
  g.fillStyle='#f2e7c8';
  g.font='900 140px monospace';g.textAlign='center';
  g.fillText('07',s/2,173);
  g.globalCompositeOperation='destination-out';
  const rand=seededVisuals(242);
  for(let i=0;i<750;i++)g.fillRect(rand()*s,rand()*s,rand()*7,rand()*4);
});
stencilMap.encoding=THREE.sRGBEncoding;
// A soft, box-shaped shadow holds the footprint down even on Low.
const contactMap=canvasTexture(128,(g,s)=>{
  const pixels=g.createImageData(s,s);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    const u=(x+.5)/64-1,v=(y+.5)/64-1;
    const dist=(u**4+v**4)**.25;
    pixels.data[(y*s+x)*4+3]=Math.round(245*Math.exp(-6.7*dist**4));
  }
  g.putImageData(pixels,0,0);
});
function groundShade(w,d){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),
    new THREE.MeshBasicMaterial({map:contactMap,transparent:true,opacity:.72,depthWrite:false,color:0x100d14}));
  m.rotation.x=-Math.PI/2;m.position.y=.083;
  return m;
}
// Batch small repeated objects by material instead of one draw per component.
function partsBatch(parent,material,parts,cast=true,geometry=new THREE.BoxGeometry()){
  const group=new THREE.InstancedMesh(geometry,material,parts.length);
  const pose=new THREE.Object3D();
  parts.forEach(([x,y,z,w,h,d,rx=0,ry=0,rz=0],i)=>{
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(rx,ry,rz);
    pose.updateMatrix();group.setMatrixAt(i,pose.matrix);
  });
  group.castShadow=cast;group.receiveShadow=true;parent.add(group);
  return group;
}

const workLights=new THREE.Group();
const glowPool=new THREE.MeshBasicMaterial({map:glowTex,transparent:true,color:0xffb152,
  blending:THREE.AdditiveBlending,depthWrite:false,opacity:.68});
const lampGlass=new THREE.MeshBasicMaterial({color:new THREE.Color(3.1,1.9,.68)});
// Bend in world space after per-instance rotation. The foot of each blade
// stays put and successive boughs lean together with the same local gust.
function vegetation(material,tree,leaf=false){
  material.customProgramCacheKey=()=>leaf?'wind-leaves':tree?'wind-pine':'wind-grass';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{weatherClock,snowCover,wetRoad,leafField:{value:terrainNoise},windScale:meadow.motion});
    const project=THREE.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix',`
      vec3 root=instanceMatrix[3].xyz;
      float phase=weatherClock*windScale*(1.55+wetRoad*.48)+dot(root.xz,vec2(.29,-.21));
      float gust=sin(phase)+.46*sin(phase*2.17+root.z*.4);
      float flex=${tree?'mvPosition.y*mvPosition.y*.0033':'max(0.,position.y+.5)*.14'};
      mvPosition.xz+=vec2(-1.,.36)*gust*flex*(1.+wetRoad*.45);
      frostLine=position.y;
      leafCoord=mvPosition.xz+mvPosition.y*vec2(.17,-.88);
      mvPosition = modelViewMatrix`);
    shader.vertexShader='uniform float weatherClock,wetRoad,windScale; varying float frostLine; varying vec2 leafCoord;\n'+
      shader.vertexShader.replace('#include <project_vertex>',project);
    shader.fragmentShader='uniform sampler2D leafField; uniform float snowCover; varying float frostLine; varying vec2 leafCoord;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 fleck=texture2D(leafField,leafCoord*${leaf?'.46':'.27'}).rgb-.5;
        float tip=smoothstep(-.53,.85,frostLine+fleck.r*.89);
        diffuseColor.rgb*=vec3(.55,.64,.73)+tip*vec3(.69,.63,.47);
        diffuseColor.rgb*=clamp(1.+fleck.g*2.2+fleck.r*1.5,.38,1.39);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.69,.83),snowCover*smoothstep(-.28,.25,frostLine+fleck.r*1.3));
      `);
  };
  return material;
}
function industrialDetail(){
  const rand=seededVisuals(state.seed^0xbaf36);
  const girder=[],rust=[],olive=[],rubber=[],concrete=[],glass=[],pool=[],yellow=[],foliage=[];
  const forms=[],paints=[];
  workLights.clear();worldGroup.add(workLights);
  yardLight.lamps.length=0;
  // The lights sit on existing structures and beyond the perimeter.
  function lamp(x,y,z,direction){
    girder.push([x,y*.5,z,.12,y,.12],[x+.55*direction,y,z,1.2,.12,.22],[x+direction,y,z,.62,.19,.48]);
    glass.push([x+direction,y-.12,z,.46,.17,.34]);
    yardLight.lamps.push([x+direction,y-.12,z,direction,1,1]);
    pool.push([x+3*direction,.085,z,12,15,1,-Math.PI/2]);
  }
  for(const o of obstacles){
    if(!['building','freight','rock'].includes(o.kind))continue;
    const {x,z,h,hw,hd}=o;
    if(o.grove){
      // A stand of wind-bent pines and low boulders occupies a single
      // marked patch of cover, sharing the perimeter tree and stone draws.
      for(let i=0;i<7;i++){
        const angle=i*2.4,dx=x+Math.cos(angle)*1.8,dz=z+Math.sin(angle)*2.55;
        const height=2.2+rand()*2;
        concrete.push([dx,.47,dz,1.65,1.08,1.74,.24,angle,.1]);
        girder.push([dx,height*.27,dz,.25,height*.54,.25]);
        for(let level=0;level<3;level++){
          const w=height*(.31-level*.07);
          foliage.push([dx,height*(.45+.2*level),dz,w,height*.49,w*.96,0,angle+level]);
        }
      }
      continue;
    }
    if(o.sector){
      // Outer cover uses one tinted batch and the same steel, lamp and trim
      // batches as the central structures. Its contact shadow is baked in.
      const freight=o.kind==='freight',alongX=hw>hd;
      const side=Math.sign(x),end=Math.sign(z),length=Math.max(hw,hd);
      const color=freight?(side===end?0xc4562d:0x35788b):
        state.arena==='depot'?(alongX?0xb4804f:0x38777b):0x7b8061;
      function panel(bx,by,bz,w,height,d,c){
        forms.push([bx,by,bz,w,height,d]);paints.push(c);
      }
      panel(x,h*.5,z,2*hw,h,2*hd,color);
      if(freight){
        rubber.push([x,.42,z,hw*2+.1,.51,hd*2+.12]);
        for(const sign of [-1,1]){
          for(let i=-hd+.45;i<hd;i+=.56){
            girder.push([x+sign*hw,1.93,z+i,.08,2.54,.08]);
          }
          yellow.push([x,.91,z+sign*hd,hw*1.9,.18,.13]);
          girder.push([x,2,z+sign*hd,.16,2.37,.08]);
        }
        for(let i=-hd+.85;i<hd-.45;i+=.76)girder.push([x,h+.02,z+i,hw*1.86,.06,.08]);
      }else{
        panel(x,h+.08,z,hw*2+.15,.16,hd*2+.15,0x57626a);
        for(const sign of [-1,1]){
          // Roller doors, clerestory lamps, safety paint and roof vents.
          const px=alongX?x:x+sign*hw,pz=alongX?z+sign*hd:z;
          girder.push([px,1.32,pz,alongX?3.5:.09,2.64,alongX?.09:3.5]);
          yellow.push([px,2.68,pz,alongX?3.65:.16,.19,alongX?.16:3.65]);
          glass.push([px,3,pz,alongX?2.72:.14,.23,alongX?.14:2.72]);
          const d=(length-2)*sign;
          const bx=x+(alongX?d:0),bz=z+(alongX?0:d);
          concrete.push([bx,h+.31,bz,2.08,.35,2.08]);
          for(let i=-3;i<=3;i++)girder.push([bx+i*.25,h+.5,bz,.12,.05,1.8]);
        }
      }
      if(o.tower){
        // A glazed observation cabin, roof stripes and lit mast give each
        // supply yard a silhouette at both driving and command heights.
        panel(x,h+.86,z,4.3,1.5,3.6,0x20313d);
        panel(x,h+1.71,z,4.9,.18,4.2,0x536871);
        for(const edge of [-1,1]){
          glass.push([x+edge*2.16,h+1.12,z,.07,.56,3.1]);
          glass.push([x,h+1.12,z+edge*1.81,3.75,.56,.07]);
          yellow.push([x,h+1.83,z+edge*.54,3.4,.06,.36,0,.26]);
        }
        girder.push([x+1.9,h+2.92,z,.12,2.4,.12]);
        glass.push([x+1.9,h+4.14,z,.32,.31,.32]);
      }
      lamp(x-side*(hw-.25),h+.91,z+end*(hd-.5),-side);
      continue;
    }
    const shade=groundShade(o.hw*4,o.hd*4);
    shade.position.x=o.x;shade.position.z=o.z;worldGroup.add(shade);
    if(o.kind==='rock')continue;
    if(o.kind==='freight'){
      for(const side of [-1,1]){
        for(let i=-9;i<=9;i++){
          girder.push([x+side*1.91,1.98,z+i*.52,.05,2.25,.065]);
        }
        for(const i of [-4.65,-3.7,3.7,4.65])rubber.push([x+1.75*side,.33,z+i,.46,.6,.79]);
      }
      if(Math.abs(x)>20)lamp(x,h+1.2,z+5,-Math.sign(x));
      continue;
    }
    if(state.arena==='depot'){
      const side=Math.sign(x);
      for(const end of [-1,1]){
        lamp(x-side*3.85,4.8,z+6*end,-side);
        for(let i=-2;i<=2;i++)yellow.push([x+i*1.08,1.8,end*8.59,.16,.19,.05]);
      }
      // Roof service bridge, pipes, coping and a ladder.
      for(let i=-11;i<=11;i++)girder.push([x+side*3.12,3.53,z+i*.58,.64,.08,.095]);
      for(const offset of [-1,1])rust.push([x+side*3.12+offset*.33,3.55,z,.09,.09,13.8]);
      for(let i=0;i<8;i++)girder.push([x-side*2.97,.35+i*.4,8.57,.6,.08,.08]);
    }else{
      // Kit out the scattered workshops with inset loading doors, eaves,
      // lamp housings and louvres in the existing instanced steel batches.
      for(const s of [-1,1]){
        const front=z+s*hd;
        girder.push([x,h-.11,front,hw*2,.18,.17],[x+s*hw,h-.11,z,.17,.18,hd*2]);
        concrete.push([x+s*hw,.29,z,.08,.58,hd*2]);
        rubber.push([x+s*(hw+.026),1.16,z,.09,2.32,hd*1.3],
          [x,h*.64,front,hw*1.8,.57,.084]);
        for(let j=0;j<10;j++)girder.push([x+s*(hw+.091),.15+j*.22,z,.073,.18,hd*1.24]);
        for(const end of [-1,1]){
          const bay=z+end*hd*.68;
          rust.push([x+s*(hw+.068),1.22,bay,.13,2.44,.15]);
          yellow.push([x+s*(hw+.14),.42,bay,.06,.82,.15]);
          girder.push([x+s*(hw-.08),h*.49,z+end*hd,.17,h,.16]);
        }
        rust.push([x,h*.64-.32,front+s*.061,hw*1.82,.092,.17]);
      }
      lamp(x,h+1,z,-1);
      concrete.push([x+.5,h+.34,z,.99,.46,1.35]);
      for(let i=-2;i<=2;i++)girder.push([x+.5,h+.58,z+i*.21,.8,.05,.11]);
      for(let i=-1;i<=1;i++){
        glass.push([x+i*hw*.54,h*.64,z+hd+.057,hw*.35,.38,.04]);
        girder.push([x+i*hw*.54,h*.64,z-hd-.057,hw*.35,.38,.04]);
      }
    }
  }
  if(forms.length){
    const panels=partsBatch(worldGroup,weatherRoof(enamel(0xffffff,.19,.76)),forms);
    for(let i=0;i<forms.length;i++)panels.setColorAt(i,new THREE.Color(paints[i]));
  }
  // The service road, retired vehicles and trees lie outside playable space.
  for(const side of [-1,1]){
    // Cast supports and faded safety tabs break up the long perimeter.
    const wall=side*(ARENA+.01);
    for(let i=-Math.floor(ARENA/8)*8;i<=ARENA;i+=8){
      girder.push([i,1.19,wall,.31,2.38,.16],[wall,1.19,i,.16,2.38,.31]);
      concrete.push([i,.33,wall,.57,.66,.32],[wall,.33,i,.32,.66,.57]);
      for(const y of [1.58,1.96])yellow.push([i,y,wall,.32,.17,.18],[wall,y,i,.18,.17,.32]);
    }
    const edge=16*Math.floor(ARENA/16);
    for(let i=-edge;i<=edge;i+=16){
      lamp(side*(ARENA+1.8),5,i,-side);
      // Rubber bump stops and weathered caps at the service bays.
      const z=side*(ARENA-.09);
      rubber.push([i,.71,z,.72,1.08,.16]);
      rust.push([i,2.41,z,.52,.11,.22]);
    }
    for(let i=0;i<80;i++){
      const a=(rand()-.5)*(2*ARENA+27),b=side*(ARENA+14+rand()*17),x=i%2?a:b,z=i%2?b:a;
      const h=3+rand()*9;
      if(Math.abs(Math.abs(z)-ARENA-10)<4.4)continue;
      girder.push([x,h*.25,z,.42,h*.5,.42]);
      // Offset successive boughs so the outline breaks up against the sky.
      for(let level=0;level<4;level++){
        const w=h*(.255-level*.046);
        foliage.push([x,h*(.39+.17*level),z,w,h*(.48-.038*level),w*.84,0,x+level*1.8]);
      }
    }
  }
  meadow.build(girder,olive);
  for(const [parts,color] of [[girder,0x404449],[rust,0x925940],[olive,0xb3954e],
    [rubber,0x232632],[concrete,0x979894],[yellow,0xffbe41]]){
    if(!parts.length)continue;
    const material=new THREE.MeshLambertMaterial({color});
    if(parts===olive)vegetation(material,false);
    partsBatch(worldGroup,material,parts,parts!==olive,
      parts===olive?new THREE.ConeGeometry(1,1,4,1,true):undefined);
  }
  const bough=new THREE.ConeGeometry(1,1,12,1,true);
  const edge=bough.attributes.position;
  for(let i=0;i<edge.count;i++){
    if(edge.getY(i)>0)continue;
    const r=i%2?.67:1;
    edge.setXYZ(i,edge.getX(i)*r,i%2?-.19:-.5,edge.getZ(i)*r);
  }
  const trees=partsBatch(worldGroup,vegetation(new THREE.MeshLambertMaterial({
    color:0x43583e,flatShading:true,side:THREE.DoubleSide}),true),foliage,true,bough);
  for(let i=0;i<foliage.length;i++){
    trees.setColorAt(i,new THREE.Color().setScalar(.58+.19*(i%4)+.18*Math.sin(i)));
  }
  yardLight.build();
  partsBatch(workLights,lampGlass,glass,false);
  partsBatch(workLights,glowPool,pool,false,new THREE.PlaneGeometry());
  workLights.visible=nightLight.value>0;
}
