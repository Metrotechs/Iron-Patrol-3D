'use strict';
// All animated scenery follows the weather clock. No timers, extra simulation
// objects or per-frame random numbers. Reset drops references to the old world.
const fieldEffects=(()=>{
  const time={value:0},grain={value:terrainNoise};
  let curtain=null,particles=null;
  const two=[-1,1];
  function reset(){curtain=particles=null;}
  function prepare(view){
    if(!battlefields.active())return;
    const still=settings.reducedShake || reducedMotion.matches;
    time.value=still?3:weatherClock.value;
    if(curtain){
      curtain.position.copy(view.position);
      curtain.visible=nightLight.value>.15 && !squad.command;
    }
    if(particles){
      particles.visible=!still && !squad.command;
      particles.position.x=view.position.x;particles.position.z=view.position.z;
      particles.geometry.setDrawRange(0,Math.floor(qualityLevels[graphics.quality].density*(state.arena==='canyon'?.46+.54*fronts.intensity:1)*particles.geometry.attributes.position.count));
    }
  }

  // Irregular rings share a footprint. Alternate widths and colour layers
  // leave horizontal rock strata with small ledges and a weathered cap.
  function strata(cliffs,ice,rand){
    const positions=[],colors=[],faces=[];
    const palette=ice?[0x607fa4,0x97b6d7,0xc0e9f7,0x9ebedc,0xe2fbff,0xdbf2ff]:
      [0x713528,0xa24e30,0xd37343,0xa54828,0xdf8751,0xf4aa71];
    const shade=new THREE.Color();
    for(const [x,z,w,d,h] of cliffs){
      const n=12,offset=positions.length/3;
      const wall=Math.max(Math.abs(x),Math.abs(z))>ARENA;
      const rough=Array.from({length:n},()=>.88+.16*rand());
      for(let j=0;j<6;j++){
        const l=[1.08,.92,1,.84,.86,.72][j];
        const rise=[-.13,.3,.38,.75,.84,.96][j];
        for(let i=0;i<n;i++){
          const a=TAU*(i+.5)/n;
          const warp=v=>Math.sign(v)*Math.pow(Math.abs(v),wall?.73:.4+.19*Math.cos(x+z));
          const r=l*rough[i]*(.923+.124*rand());
          positions.push(x+w*warp(Math.cos(a))*r,h*(rise+.081*Math.sin(a*3+x)+rand()*.045),z+d*warp(Math.sin(a))*r);
          shade.setHex(palette[j]).multiplyScalar(.84+.3*rand());
          colors.push(shade.r,shade.g,shade.b);
          if(j){
            const p=offset+j*n+i,q=offset+j*n+(i+1)%n;
            faces.push(p-n,p,q,p-n,q,q-n);
          }
        }
      }
      const top=offset+n*5;
      for(let i=1;i<n-1;i++)faces.push(top,top+i+1,top+i);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setIndex(faces);geo.computeVertexNormals();
    const cliff=new THREE.MeshLambertMaterial({vertexColors:true});
    cliff.onBeforeCompile=shader=>{
      shader.uniforms.stone={value:terrainNoise};
      shader.vertexShader='varying vec3 cliffPoint;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\ncliffPoint=position;');
      shader.fragmentShader='varying vec3 cliffPoint;uniform sampler2D stone;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 st=vec2(cliffPoint.x+.94*cliffPoint.z,cliffPoint.y);
          float seam=texture2D(stone,st*vec2(.017,.21)).b;
          float grit=texture2D(stone,st*.28).r;
          float layer=fract(seam*.86+st.y*.91);
          diffuseColor.rgb*=clamp(.54+.65*grit+.41*(seam-.5)+.18*smoothstep(.01,.18,layer),.48,1.28);
        `);
    };
    const mesh=new THREE.Mesh(geo,cliff);
    mesh.name=ice?'Glacier ridge':'Layered sandstone';mesh.castShadow=mesh.receiveShadow=true;
    worldGroup.add(mesh);
  }
  function sea(){
    const water=new THREE.ShaderMaterial({
      uniforms:{grain,time,night:nightLight,fogColor:{value:scene.fog.color},
        radius:{value:ARENA},lightDir:volumeLight.uniforms.beamDir,key:{value:sun.color}},
      transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 sea;
        void main(){
          vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
          sea=p.xz;gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        uniform sampler2D grain;
        uniform float time,night,radius;
        uniform vec3 fogColor,lightDir,key;
        varying vec2 sea;
        void main(){
          // Crossing swells break up the existing inverted hulls. Keep troughs
          // translucent and catch the sky on the windward side of each crest.
          vec2 uv=sea*vec2(.028,.114);
          vec3 swell=texture2D(grain,uv+time*vec2(.012,-.042)).rgb-.5;
          vec3 chop=texture2D(grain,sea.yx*vec2(.035,.091)+swell.bb*.21-time*vec2(.01,.036)).rgb-.5;
          vec3 fine=texture2D(grain,uv*3.2+time*vec2(-.043,-.109)).rgb-.5;
          vec2 slope=vec2(swell.r+chop.b*1.4,chop.r+swell.b*1.7)+fine.rb*.62;
          vec3 n=normalize(vec3(slope.x,1.,slope.y));
          vec3 eye=normalize(cameraPosition-vec3(sea.x,.03,sea.y));
          float facing=clamp(dot(eye,n),0.,1.);
          float sheen=pow(1.-facing,3.);
          float sunDot=max(0.,dot(reflect(-eye,n),lightDir));
          float haze=smoothstep(47.,149.,distance(cameraPosition.xz,sea));
          float crest=smoothstep(-.07,.19,slope.y+.55*slope.x);
          vec3 surface=mix(vec3(.005,.055,.083),vec3(.038,.263,.29),crest);
          surface=mix(surface,fogColor*vec3(.76,.93,1.),sheen*.83);
          // Resolve all four berths in the same local coordinates as the ship.
          vec2 dock=abs(sea.y)>abs(sea.x)?sea:vec2(sea.y,-sea.x);
          float offshore=abs(dock.y)-radius;
          float along=dock.x*sign(-dock.y);
          vec2 hull=abs(vec2(along-radius*.27,offshore-24.))-vec2(23.,5.1);
          float shore=min(offshore-2.4,length(max(hull,0.)));
          float wash=shore+1.9*swell.r+.17*sin(4.*along+time*2.);
          float foam=(1.-smoothstep(.02,1.24,wash))*smoothstep(-.135,.12,fine.g+chop.r);
          surface=mix(surface,vec3(.61,.84,.83),foam*.83);
          surface*=1.-.76*night;
          surface+=key*(pow(sunDot,160.)*2.2+.28*pow(sunDot,23.));
          float opacity=clamp(.67+crest*.37+foam+fine.r*.74,.31,.99);
          gl_FragColor=vec4(mix(surface,fogColor,haze),mix(opacity,1.,haze));
          #include <encodings_fragment>
        }`
    });
    const r=ARENA+.5,parts=[];
    for(const s of two){
      parts.push([0,.03,s*(r+80),r*2,160,1,-Math.PI/2],[s*(r+80),.03,0,160,2*r+320,1,-Math.PI/2]);
    }
    const mesh=partsBatch(worldGroup,water,parts,false,new THREE.PlaneGeometry());
    mesh.name='Blackwater tide';mesh.renderOrder=-3;
  }
  function aurora(){
    const material=new THREE.ShaderMaterial({
      uniforms:{time,grain,night:nightLight},transparent:true,depthWrite:false,
      blending:THREE.AdditiveBlending,side:THREE.BackSide,
      vertexShader:`
        varying vec3 dir;
        void main(){
          dir=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D grain;
        uniform float time,night;
        varying vec3 dir;
        void main(){
          vec3 r=normalize(dir);
          vec2 p=normalize(r.xz);
          float a=texture2D(grain,p*.48+vec2(time*.011,.03),2.4).b;
          float base=.142+(a-.5)*.33+.038*sin(dot(p,vec2(7.,11.))+time*.15);
          float h=r.y-base;
          vec2 fold=p*1.27+time*vec2(.015,-.014)+h*vec2(.19,.46);
          float ray=.72*texture2D(grain,fold,2.2).b+.28*texture2D(grain,fold*.34,1.).r;
          float band=smoothstep(-.025,.022,h)*(1.-smoothstep(.018,.255,h));
          vec3 color=mix(vec3(.018,.88,.49),vec3(.33,.12,.94),smoothstep(.009,.149,h));
          float second=smoothstep(.07,.09,h)*(1.-smoothstep(.09,.24,h));
          gl_FragColor=vec4(color,(.4*band+.106*second)*night*clamp(ray*5.2-1.75,.12,1.5));
          #include <encodings_fragment>
        }`
    });
    curtain=new THREE.Mesh(new THREE.CylinderGeometry(232,232,340,56,1,true),material);
    curtain.name='Northern lights';curtain.frustumCulled=false;curtain.renderOrder=-5;
    worldGroup.add(curtain);
  }

  function squall(ash,rand){
    const coords=[];
    for(let i=0;i<(ash?1260:1880);i++)coords.push(rand()*74-37,rand()*17,rand()*74-37);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    particles=new THREE.Points(geo,new THREE.ShaderMaterial({
      uniforms:{time,ash:{value:ash?1:0}},transparent:true,depthWrite:false,
      vertexShader:`
        uniform float time,ash;
        varying float strength,ember;
        void main(){
          vec3 p=position;
          float k=fract(position.z*3.711);
          float t=time*(.78+k*.42);
          // Wrap in world space so driving past a flake leaves it behind.
          p.x-=t*mix(12.,1.81,ash);
          p.y=mod(p.y-t*mix(.34,1.96,ash),17.);
          p.z+=sin(t*1.6+position.y)*.6;
          p.xz=mod(p.xz-cameraPosition.xz+37.,74.)-37.;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          strength=smoothstep(.2,2.,p.y)*(1.-smoothstep(11.,16.,p.y))*
            smoothstep(1.,6.,-eye.z)*(1.-smoothstep(28.,37.,length(p.xz)));
          ember=step(.78,k);
          gl_PointSize=clamp(51./max(1.,-eye.z),1.,4.6);
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform float ash;
        varying float strength,ember;
        void main(){
          vec3 tint=mix(vec3(.88,.55,.25),mix(vec3(.41,.36,.35),vec3(3.4,.59,.11),ember),ash);
          float alpha=1.-smoothstep(.17,.5,length(gl_PointCoord-.5));
          gl_FragColor=vec4(tint,alpha*strength*(.57+ember*.26));
          #include <encodings_fragment>
        }`
    }));
    particles.frustumCulled=false;particles.name=ash?'Drifting ash':'Blowing sand';
    worldGroup.add(particles);
  }

  function stacks(points,flame){
    const parts=points.map(([x,y,z,w])=>[x,y,z,w,w,w]);
    const material=new THREE.ShaderMaterial({
      uniforms:{time,grain,hot:{value:flame?1:0}},
      transparent:true,depthWrite:false,side:THREE.DoubleSide,
      vertexShader:`
        uniform float time,hot;
        varying vec2 v;
        varying float seed,fade;
        void main(){
          vec3 p=instanceMatrix[3].xyz;
          float size=instanceMatrix[0].x;
          seed=fract(p.x*.018+p.z*.067)*18.;
          v=uv;
          vec3 eye=cameraPosition-p;
          float drift=(.52+sin(seed+time+uv.y)*.17)*uv.y*uv.y;
          vec3 side=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);
          float h=uv.y*mix(3.4,1.42,hot);
          vec3 up=mix(vec3(0.,1.,0.),vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y),
            .71*smoothstep(.58,.97,normalize(eye).y));
          vec3 q=p+size*(vec3(-drift,0.,0.)+up*h+side*(uv.x-.5)*mix(2.,1.36,hot));
          fade=1.-smoothstep(45.,96.,length(eye));
          gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
        }`,
      fragmentShader:`
        uniform sampler2D grain;
        uniform float time,hot;
        varying vec2 v;
        varying float seed,fade;
        void main(){
          vec2 st=v*vec2(.48,.58)+vec2(seed,-time*(.18+hot*.19));
          float a=texture2D(grain,st*vec2(.72,.42)).b;
          float b=texture2D(grain,st*2.9+time*.09).r;
          float x=abs(v.x-.5+.7*(a-.5));
          float m=clamp(1.-x*2.3,0.,1.)*(1.-smoothstep(.52,1.,v.y));
          float heat=m*(1.-v.y)+1.88*(a-.5)+.73*(b-.5);
          vec3 fire=mix(vec3(2.34,.085,.002),vec3(4.5,1.42,.086),smoothstep(.34,.83,heat));
          vec3 soot=mix(vec3(.018,.013,.023),vec3(.19,.159,.155),a);
          float smoke=clamp(.68+3.2*(a-.5)+1.18*(b-.5),0.,1.)*smoothstep(.0,.24,v.y);
          float alpha=m*mix(smoke,smoothstep(.16,.43,heat)*1.51,hot)*smoothstep(.0,.11,v.y);
          gl_FragColor=vec4(mix(soot,fire,hot),min(1.,alpha)*fade);
          #include <encodings_fragment>
        }`
    });
    material.forceSinglePass=true;
    const group=partsBatch(worldGroup,material,parts,false,new THREE.PlaneGeometry());
    group.name=flame?'Street fires':'Smoke columns';group.frustumCulled=false;
    group.renderOrder=flame?3:2;
    return group;
  }
  function foundry(heat){
    const rails=[],streams=[],halos=[];
    for(const [x,z,hw,hd] of heat){
      const turned=hd>hw,yaw=turned?Math.PI/2:0;
      for(const sign of two){
        const offset=sign*(Math.min(hw,hd)+.88);
        const a=x+(turned?offset:0),b=z+(turned?0:offset);
        const width=1.42*Math.max(hw,hd);
        rails.push([a,.125,b,width+.32,.2,1.96,0,yaw]);
        streams.push([a,.24,b,width,1.5,1,-Math.PI/2,0,yaw]);
        for(let i=-3;i<=3;i++){
          const k=i*width/7;
          rails.push([a+(turned?0:k),.3,b+(turned?k:0),.13,.15,2,0,yaw]);
        }
        halos.push([a,.075,b,14,12,1,-Math.PI/2]);
      }
    }
    partsBatch(worldGroup,new THREE.MeshLambertMaterial({color:0x292438}),rails,false);
    const glow=new THREE.MeshBasicMaterial({map:glowTex,color:0xff531b,transparent:true,
      depthWrite:false,blending:THREE.AdditiveBlending,opacity:.72});
    partsBatch(worldGroup,glow,halos,false,new THREE.PlaneGeometry());
    const mat=new THREE.ShaderMaterial({
      uniforms:{time,grain},
      vertexShader:`
        varying vec2 st;
        void main(){
          st=uv;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D grain;
        uniform float time;
        varying vec2 st;
        void main(){
          vec2 uv=vec2(st.x-.31*time,st.y*.3);
          float heat=texture2D(grain,uv).r+texture2D(grain,uv*2.2+.04*time).b;
          heat-=.23*abs(2.*st.y-1.);
          vec3 color=mix(vec3(1.27,.044,.009),vec3(5.,1.72,.16),smoothstep(.81,1.08,heat));
          gl_FragColor=vec4(color,1.);
          #include <encodings_fragment>
        }`
    });
    partsBatch(worldGroup,mat,streams,false,new THREE.PlaneGeometry()).name='Molten steel';
  }
  function build({fires,vents,ice,heat,cliffs}){
    const rand=seededVisuals(831);
    if(cliffs.length)strata(cliffs,!!ice.length,rand);
    if(ice.length){
      aurora();
      const drifts=[];
      for(const [x,z,w,d] of ice)for(const s of two){
        drifts.push([x+s*w,0,z,1.6,.56+rand()*.48,d,.09,0,.12]);
        drifts.push([x,0,z+s*d,w,.47,1.63,0,.12,.082]);
      }
      partsBatch(worldGroup,new THREE.MeshLambertMaterial({color:0xe2f8ff}),drifts,
        false,new THREE.IcosahedronGeometry(1,1)).name='Snow banks';
    }
    if(fires.length){
      stacks(fires,true);stacks(fires,false);squall(true,rand);
      const glow=new THREE.MeshBasicMaterial({map:glowTex,color:0xff6015,transparent:true,
        depthWrite:false,blending:THREE.AdditiveBlending,opacity:.79});
      partsBatch(worldGroup,glow,fires.map(([x,,z,w])=>[x,.084,z,w*4,w*4,1,-Math.PI/2]),
        false,new THREE.PlaneGeometry());
    }
    if(heat.length){foundry(heat);stacks(vents,false);}
    if(state.arena==='canyon')squall(false,rand);
    if(state.arena==='port')sea();
  }
  return {build,prepare,reset,stacks};
})();
