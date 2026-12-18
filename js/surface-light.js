'use strict';
// Static scenery only. The map field and the four local reflection boxes
// never contain units, destructible props, player bases or recon contacts.
const surfaceLight=(()=>{
  const size=256,center=size/2,texels=new Uint8Array(size*size*4);
  const field=new THREE.DataTexture(texels,size,size,THREE.RGBAFormat);
  field.magFilter=field.minFilter=THREE.LinearFilter;
  const walls=[],boxes=[],colors=[],nearest=[];
  for(let i=0;i<4;i++){
    boxes.push(new THREE.Vector4());colors.push(new THREE.Vector4());
  }
  const sky=new THREE.Color(),light=new THREE.Color();
  const rail=new THREE.Vector3(),level={value:0},phase={value:0};
  const uniforms={
    bounced:{value:field},lightDir:volumeLight.uniforms.beamDir,keyTint:{value:light},skyTint:{value:sky},
    surfaceTier:level,reflectBoxes:{value:boxes},reflectPaint:{value:colors},
    railImage:{value:rail},surfaceTime:phase,finishNoise:{value:terrainNoise},
    surfaceNight:nightLight,surfaceRain:wetRoad,surfaceSnow:snowCover
  };
  const solid=new THREE.Color();
  function bake(){
    walls.length=0;
    // One metre per texel. Store the local diffuse return and how much
    // open sky is left. A short falloff avoids a hard rim around cover.
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const x=i-center+.5,z=j-center+.5,k=4*(j*size+i);
      const paved=Math.max(Math.abs(x),Math.abs(z))<ARENA && isPaved(x,z);
      texels[k]=paved?77:99;texels[k+1]=paved?86:92;texels[k+2]=paved?96:52;
      texels[k+3]=255;
    }
    for(const o of obstacles){
      if(!o.alive || !['wall','building','rock','freight'].includes(o.kind))continue;
      const mat=o.mesh?.material;
      if(o.paint)solid.setHex(o.paint);
      else if(o.kind==='rock')solid.setHex(0x777d84);
      else if(o.kind==='wall')solid.setHex(0x90908c);
      else if(o.kind==='freight'){
        const wagon=freightCars.find(([x,z])=>x===o.x && z===o.z);
        solid.setHex([0xb6442c,0x236673,0x986424][wagon?.[2]??0]);
      }else solid.copy((Array.isArray(mat)?mat[2]:mat)?.color || roofMat.color);
      if(o.kind==='building' || o.kind==='freight'){
        walls.push({o,color:solid.clone(),distance:0});
      }
      const radius=Math.min(8,1.9*o.h+.58);
      const x0=Math.max(0,Math.floor(center+o.x-o.hw-radius)),x1=Math.min(size,Math.ceil(center+o.x+o.hw+radius));
      const z0=Math.max(0,Math.floor(center+o.z-o.hd-radius)),z1=Math.min(size,Math.ceil(center+o.z+o.hd+radius));
      for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
        const dx=Math.max(0,Math.abs(i-center+.5-o.x)-o.hw);
        const dz=Math.max(0,Math.abs(j-center+.5-o.z)-o.hd);
        const d=Math.sqrt(dx*dx+dz*dz);
        if(d>=radius)continue;
        const k=4*(j*size+i),f=(1-d/radius)**2;
        const weight=.67*f;
        texels[k]=lerp(texels[k],solid.r*255,weight);
        texels[k+1]=lerp(texels[k+1],solid.g*255,weight);
        texels[k+2]=lerp(texels[k+2],solid.b*255,weight);
        texels[k+3]=Math.max(55,texels[k+3]*(1-.61*f));
      }
    }
    field.needsUpdate=true;
  }

  function prepare(view){
    light.copy(sun.color).multiplyScalar(sun.intensity);
    sky.copy(hemi.color).multiplyScalar(hemi.intensity);
    phase.value=settings.reducedShake || reducedMotion.matches?0:weatherClock.value;
    // The close camera can show off-screen walls and the passing train
    // in paint. Far and command cameras keep the cheaper sky response.
    const flight=view===camera && airUI.following;
    const close=(!squad.command || flight) && view.position.y<18 && Math.abs(view.position.x)<240;
    level.value=graphics.quality==='low'?0:!close || !pipeline?1:graphics.quality==='ultra'?3:2;
    if(level.value<2)return;
    const {east,west}=freightLine;
    rail.set(east.position.x,west.position.x,battlefields.active()?10000:ARENA+10);
    nearest.length=0;
    const focus=flight || camTarget;
    const x=view===preview?0:focus.x,z=view===preview?0:focus.z;
    for(const wall of walls){
      const {o}=wall;
      const dx=Math.max(0,Math.abs(x-o.x)-o.hw),dz=Math.max(0,Math.abs(z-o.z)-o.hd);
      wall.distance=dx*dx+dz*dz;
      if(wall.distance>38*38)continue;
      let i=nearest.length;
      while(i>0 && nearest[i-1].distance>wall.distance)i--;
      if(i<4){
        for(let j=Math.min(nearest.length,3);j>i;j--)nearest[j]=nearest[j-1];
        nearest[i]=wall;
      }
    }
    for(let i=0;i<4;i++){
      const wall=nearest[i];
      if(!wall){colors[i].w=0;continue;}
      const {o,color}=wall;
      boxes[i].set(o.x,o.z,o.hw,o.hd);
      colors[i].set(color.r,color.g,color.b,o.h);
    }
  }
  const irradiance=`
    uniform sampler2D bounced;
    uniform vec3 keyTint,skyTint,lightDir;
    uniform float surfaceTier,surfaceNight,surfaceRain,surfaceSnow;
    vec4 ambientAt(vec3 point){
      if(surfaceTier<0.)return vec4(.21,.19,.16,1.);
      vec4 field=texture2D(bounced,point.xz/256.+.5);
      float open=mix(field.a,1.,smoothstep(.0,4.,point.y));
      vec3 returnLight=mix(field.rgb,vec3(.66,.79,.94),surfaceSnow*.74);
      vec3 day=skyTint*.43+keyTint*(.1+.14*max(.0,lightDir.y));
      return vec4(returnLight*day*(1.-surfaceRain*.22),open);
    }
  `;
  const reflection=irradiance+`
    uniform vec4 reflectBoxes[4],reflectPaint[4];
    uniform vec3 railImage;
    uniform sampler2D finishNoise;
    uniform float surfaceTime;
    // Intersect reflected rays in world space. Boxes are the actual
    // freight and building footprints, so nearby faces exhibit parallax.
    vec3 localImage(vec3 point,vec3 ray,float rough,vec4 ambient){
      float sky=smoothstep(-.09-rough*.37,.095+rough*.45,ray.y);
      float daylight=1.-surfaceNight*.85;
      vec3 skyLight=mix(skyTint*.67,vec3(.12,.365,.69)*daylight,smoothstep(.04,.85,ray.y));
      float facing=max(0.,dot(ray,lightDir));
      skyLight+=keyTint*pow(facing,9.)*.17;
      vec3 dirt=ambient.rgb*(.33+.64*ambient.a);
      vec3 image=mix(dirt,skyLight,sky);
      if(surfaceTier<1.5)return image;
      vec2 cloudUV=ray.xz/(max(.0,ray.y)+.068)*.118+surfaceTime*vec2(.0042,-.0014);
      #if __VERSION__ >= 300
        float cloud=smoothstep(.43,.565,textureLod(finishNoise,cloudUV,1.4+rough*2.).b);
      #else
        float cloud=0.;
      #endif
      image=mix(image,skyTint*vec3(.89,.91,.94),sky*cloud*(.48+.25*surfaceRain));
      // A wide horizon stripe and a tighter key reflection move across the
      // curved paint together. Clouds and roughness soften the highlight.
      float horizon=1.-smoothstep(.0,.13+.21*rough,abs(ray.y-.06));
      image+=skyTint*horizon*(.36+.22*surfaceRain)*ambient.a;
      image+=keyTint*pow(facing,mix(124.,29.,rough))*(.75-.5*rough)*(1.-.66*cloud);
      // A pair of moving, striped silhouettes follows the same locomotive
      // transforms as the detailed train meshes on the elevated line.
      float side=ray.z<0.?-1.:1.;
      float travel=(railImage.z-side*point.z)/max(.001,abs(ray.z));
      float h=point.y+travel*ray.y;
      float offset=side*(point.x+ray.x*travel-(side<0.?railImage.x:railImage.y));
      float blur=.22+rough*rough*travel*.17;
      float track=1.-smoothstep(2.,2.58+blur,abs(h-6.25));
      float car=track*smoothstep(-8.-blur,-7.,offset)*(1.-smoothstep(78.,80.+blur,offset));
      // Blue cab followed by alternating boxcars and silver tankers.
      vec3 box=mix(vec3(.039,.121,.22),vec3(.36,.076,.04),smoothstep(7.-blur,8.+blur,offset));
      float tanker=min(abs(offset-25.5),abs(offset-61.5));
      box=mix(box,vec3(.34,.42,.48),1.-smoothstep(5.-blur,6.+blur,tanker));
      box=mix(box,vec3(.046,.195,.21),1.-smoothstep(4.-blur,6.+blur,abs(offset-37.5)));
      box+=vec3(.32,.21,.052)*(1.-smoothstep(.0,.65+blur,abs(h-5.92)));
      image=mix(image,box*(skyTint+keyTint*.2),car*.79*(1.-smoothstep(42.,105.,travel)));
      vec2 inv=sign(ray.xz+vec2(1e-7))/max(abs(ray.xz),vec2(.0001));
      float nearest=38.;
      for(int i=0;i<4;i++){
        vec4 wall=reflectBoxes[i],paint=reflectPaint[i];
        if(paint.w<=0.)continue;
        vec2 center=(wall.xy-point.xz)*inv;
        vec2 span=wall.zw*abs(inv);
        vec2 front=center-span,back=center+span;
        float d=max(front.x,front.y);
        float exitD=min(back.x,back.y);
        if(d<=.01 || d>exitD || d>=nearest)continue;
        float y=point.y+ray.y*d;
        float fuzz=.085+rough*rough*d*.31;
        float cover=smoothstep(-fuzz,.0,y)*(1.-smoothstep(paint.w-fuzz,paint.w+fuzz,y));
        if(cover<.001)continue;
        nearest=d;
        vec3 panel=(paint.rgb+.042)*(skyTint*.75+keyTint*.125);
        float panes=1.-smoothstep(.0,.25+fuzz,abs(y-paint.w+.39));
        panel+=panes*(vec3(.73,.36,.11)*surfaceNight+skyTint*.17);
        image=mix(image,panel,cover*(1.-smoothstep(19.,38.,d))*.94);
      }
      return image;
    }
  `;
  // The workshop owns a separate model and light rig. Bind its own
  // uniforms when its materials compile so a campaign or weather change
  // cannot tint the preview or put the battlefield in its reflections.
  function studio(key,fill){
    const off={value:0};
    return {lightDir:{value:key.position.clone().normalize()},
      keyTint:{value:key.color.clone().multiplyScalar(key.intensity)},
      skyTint:{value:fill.color.clone().multiplyScalar(fill.intensity)},
      surfaceTier:{value:-1},surfaceTime:off,surfaceRain:off,surfaceNight:off,
      surfaceSnow:off,wetCoat:off,darkSky:off,yardPower:off};
  }
  function bind(shader,code){
    const rig=renderer.getRenderTarget()?.texture.userData.studio;
    Object.assign(shader.uniforms,uniforms,rig);
    shader.fragmentShader=code+shader.fragmentShader;
  }
  function armor(shader){
    bind(shader,reflection);
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        float steel=smoothstep(.37,.54,metalness);
        metalnessFactor=mix(metalnessFactor,.72,chip*.76);
        // Filter the tiny highlights on distant tread links. Keep the
        // narrow, brighter response on brushed steel and rubbed paint.
        float tiny=smoothstep(.021,.18,max(span.x,span.y));
        float grain=texture2D(map,vUv*vec2(.59,3.6)).g-.72;
        roughnessFactor=clamp(roughnessFactor+.043-.079*steel-.092*chip+.28*grain*steel,.21,.95);
        roughnessFactor=max(roughnessFactor,.235+.23*tiny);
      `).replace('#include <output_fragment>',`
        #include <output_fragment>
        // Reserve 8+ for glossy coverage. Wet roads are below one,
        // opaque pixels at one and smoke accumulates above one.
        if(surfaceTier>1.5)gl_FragColor.a=8.+glint;
      `);
  }

  const polish=`
        vec3 world=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
        vec3 normalWS=inverseTransformDirection(normal,viewMatrix);
        // The clear finish fills fine scratches. Keep the base normal for
        // lighting, but smooth its high frequencies in the reflection.
        vec2 bevelSlope=bevel*sign(vUv-.5)/span;
        vec2 turn=vec2(dot(dFdx(vUv),bevelSlope),dot(dFdy(vUv),bevelSlope));
        vec3 coatNormal=normalize(mix(geometryNormal,normal,.29)+vec3(turn*.32,0.));
        vec3 ray=inverseTransformDirection(reflect(-geometry.viewDir,coatNormal),viewMatrix);
        float sky=smoothstep(-.18,.55,ray.y);
        float rim=pow(1.-clamp(dot(normal,geometry.viewDir),0.,1.),4.);
        vec4 ambient=ambientAt(world);
        float floorLight=1.-smoothstep(-.7,.98,normalWS.y);
        // A second, broad return from the soil gives shadowed faces
        // their local colour. Occlusion affects ambient illumination only.
        outgoingLight+=diffuseColor.rgb*ambient.rgb*(.14+.56*floorLight);
        outgoingLight-=reflectedLight.indirectDiffuse*(1.-ambient.a)*.56;
        float dirtHeight=world.y;
        #ifdef BATTLE_WEAR
          dirtHeight=platePoint.y;
        #endif
        float dirt=(1.-smoothstep(.17,.91,dirtHeight+coat*.38-.26))*(1.-wetCoat*.78);
        outgoingLight=mix(outgoingLight,outgoingLight*vec3(.79,.685,.59)+
          vec3(.013,.009,.005)*(1.-.84*darkSky),dirt*.86);
        float fresh=(1.-smoothstep(.26,.88,roughnessFactor))*(1.-.46*dirt);
        float glint=(.054+.137*steel+.103*wetCoat+.63*rim+.13*chip)*(.37+.63*fresh);
        glint*=1.-.44*tiny;
        vec3 response=localImage(world,ray,roughnessFactor,ambient);
        outgoingLight+=response*glint*(.62+.38*coat);
        if(surfaceTier>0.){
          float toward=clamp(dot(normalWS,lightDir)*.72+.31,.0,1.);
          vec3 edgeKey=keyTint*(.074+.074*wetCoat)*toward+skyTint*.063;
          outgoingLight+=edgeKey*rim*(.44+.56*fresh)*ambient.a;
        }
        vec3 edge=mix(vec3(.219,.201,.162),response,.4);
        outgoingLight+=lip*edge*(.47+sky)*(1.-.81*darkSky);
  `;
  function rubber(shader){
    bind(shader,irradiance);
    shader.fragmentShader='uniform sampler2D finishNoise;\n'+shader.fragmentShader
      .replace('#include <output_fragment>',`
        vec3 world=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
        vec4 ambient=ambientAt(world);
        float rim=1.-clamp(dot(geometry.viewDir,normal),0.,1.);
        float grain=texture2D(finishNoise,vUv*1.54).g;
        // Moulded sidewall rings and a satin edge on wet rubber. Vents
        // and straps share the fine grain without the wheel moulding.
        float band=0.,shoulder=0.;
        vec2 p=vUv-.5;
        float r=length(p),aa=fwidth(r)+.002;
        if(tireFace>.5){
          band=(1.-smoothstep(.003,.009+aa,abs(r-.437)))+
            (1.-smoothstep(.002,.006+aa,abs(r-.389)));
          band*=(1.-smoothstep(.017,.081,aa));
          float mould=smoothstep(.31,.389,r)*(1.-smoothstep(.44,.505,r));
          shoulder=mould*(.5+p.y)*(.66+.41*surfaceRain);
        }
        outgoingLight*=(.74+.46*grain+.61*band)*(.67+.33*ambient.a);
        outgoingLight+=ambient.rgb*.019+skyTint*(.0015+.024*band+.037*shoulder+
          rim*rim*(.037+.063*surfaceRain))*(.51+.92*grain);
        #include <output_fragment>
      `);
    shader.vertexShader='varying float tireFace;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        tireFace=0.;
        #ifdef USE_INSTANCING
          tireFace=step(.94,abs(normal.y))*step(.65,abs(normalize(instanceMatrix[1].xyz).x));
        #endif
      `);
    shader.fragmentShader='varying float tireFace;\n'+shader.fragmentShader;
  }

  function glass(shader,mask,uv='vUv'){
    bind(shader,reflection);
    shader.fragmentShader=shader.fragmentShader.replace('#include <output_fragment>',`
        float paneMask=${mask};
        if(paneMask>.001){
          vec3 world=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
          vec3 ray=inverseTransformDirection(reflect(-geometry.viewDir,normal),viewMatrix);
          vec2 glassUV=clamp(${uv},0.,1.);
          vec2 lip=min(glassUV,1.-glassUV);
          float seal=1.-smoothstep(.0,.16,min(lip.x,lip.y));
          // A slight crown bends the horizon across each individual pane.
          ray.y+=(glassUV.y-.5)*(.13+.34*seal);
          ray=normalize(ray);
          float grazing=1.-clamp(dot(normal,geometry.viewDir),.0,1.);
          vec3 image=localImage(world,ray,.13,ambientAt(world));
          float glint=pow(max(.0,dot(ray,lightDir)),220.);
          vec3 paneLight=image*vec3(.38,.67,.81)*(.61+grazing*grazing);
          paneLight+=vec3(.006,.023,.033)+totalEmissiveRadiance*.76;
          paneLight+=keyTint*glint*.63+skyTint*seal*glassUV.y*.074;
          outgoingLight=mix(outgoingLight,outgoingLight*.22+paneLight*(1.-seal*.44),paneMask);
        }
        #include <output_fragment>
        if(surfaceTier>1.5 && paneMask>.6)gl_FragColor.a=8.6;
      `);
  }
  // A blocker next to the receiving surface casts a sharp shadow. As the
  // gap opens, each filter tap samples a wider cone toward the sun. All
  // depths come from the same directional map used by the other materials.
  const penumbra=`
    #include <shadowmap_pars_fragment>
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform float spread;
    float shadowGap(sampler2D atlas,vec3 p,vec2 offset){
      return max(0.,p.z-unpackRGBAToDepth(texture2D(atlas,p.xy+offset)));
    }
    float bilinearCover(sampler2D atlas,vec2 size,vec3 p,vec2 offset){
      vec2 texel=1./size;
      vec2 at=p.xy+offset;
      vec2 blend=fract(at*size-.5);
      at-=blend*texel;
      return mix(mix(texture2DCompare(atlas,at,p.z),
                     texture2DCompare(atlas,at+vec2(texel.x,0.),p.z),blend.x),
                 mix(texture2DCompare(atlas,at+vec2(0.,texel.y),p.z),
                     texture2DCompare(atlas,at+texel,p.z),blend.x),blend.y);
    }
    float groundShadow(sampler2D atlas,vec2 size,float bias,float radius,vec4 coord){
      if(spread<=0.)return getShadow(atlas,size,bias,radius,coord);
      vec3 p=coord.xyz/coord.w;
      if(any(lessThan(p,vec3(0.))) || any(greaterThan(p,vec3(1.))))return 1.;
      p.z+=bias;
      vec2 uv=1./size;
      // Reach the edge of the widest filter before rejecting a lit
      // fragment. Otherwise a long sunset shadow can end in a hard step.
      vec2 probe=uv*4.5;
      float gap=shadowGap(atlas,p,vec2(0.));
      vec4 gaps=vec4(shadowGap(atlas,p,probe),shadowGap(atlas,p,-probe),
        shadowGap(atlas,p,vec2(probe.x,-probe.y)),shadowGap(atlas,p,vec2(-probe.x,probe.y)));
      float hits=dot(step(vec4(.00001),gaps),vec4(1.))+step(.00001,gap);
      if(hits==0.)return bilinearCover(atlas,size,p,vec2(0.));
      float separation=(gap+dot(gaps,vec4(1.)))/hits;
      float width=separation*spread;
      vec2 stepUV=uv*clamp(.81+width,.81,4.9);
      float center=bilinearCover(atlas,size,p,vec2(0.));
      float broad=smoothstep(1.3,2.8,width);
      vec2 inner=stepUV*(1.-.42*broad);
      vec2 a=inner*vec2(.30,.86),b=inner*vec2(.86,-.30);
      float ring=bilinearCover(atlas,size,p,a)+bilinearCover(atlas,size,p,-a)
        +bilinearCover(atlas,size,p,b)+bilinearCover(atlas,size,p,-b);
      float shade=.24*center+.19*ring;
      if(broad>0.){
        vec2 c=stepUV*vec2(.84,.41),d=stepUV*vec2(.41,-.84);
        float outer=bilinearCover(atlas,size,p,c)+bilinearCover(atlas,size,p,-c)
          +bilinearCover(atlas,size,p,d)+bilinearCover(atlas,size,p,-d);
        shade=mix(shade,.25*outer,.41*broad);
      }
      return shade;
    }
    #endif
  `;
  function terrain(shader){
    bind(shader,irradiance);
    shader.uniforms.spread=sunSpread;
    if(renderer.capabilities.isWebGL2){
      const lighting=THREE.ShaderChunk.lights_fragment_begin;
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <shadowmap_pars_fragment>',penumbra)
        .replace('#include <lights_fragment_begin>',lighting.replace('getShadow( directionalShadowMap','groundShadow( directionalShadowMap'));
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <output_fragment>',`
        vec4 ambient=ambientAt(vec3(skyXZ.x,0.,skyXZ.y));
        float cavity=1.-ambient.a;
        outgoingLight+=cavity*(ambient.rgb*diffuseColor.rgb*.49-reflectedLight.indirectDiffuse*.86);
        #include <output_fragment>
      `);
  }
  return {prepare,bake,armor,polish,rubber,glass,terrain,studio};
})();
