'use strict';
// The match owns all timers. These batches turn a single snapshot into the
// moving skyline, warning paint, rubble, ice fractures and smoke on screen.
const frontArt=(()=>{
  const movers=[],holes=[],towers=[],snow={value:0},clock={value:0};
  const pose=new THREE.Object3D(),tint=new THREE.Color();
  const iron=0x26313c,cream=0xffe6b0,amber=0xffae22,red=0xd63b24;
  let marks,rocks,smoke,flames,bolt,loose,dirty=false;
  function clear(){
    movers.length=holes.length=towers.length=0;
    snow.value=0;dirty=false;
    marks=rocks=smoke=flames=bolt=loose=null;
  }
  function motion(mesh,kind,yaw){
    movers.push({mesh,kind,x:mesh.position.x,z:mesh.position.z,yaw});
  }
  function fuel({box,beam}){
    beam(iron,1.42,0,0,0,0,.4,0,true);
    beam(red,1.28,0,.4,0,0,3.1,0,true);
    for(const y of [.73,2.59])beam(cream,1.31,0,y,0,0,y+.19,0,true);
    beam(iron,1.34,0,3,0,0,3.27,0,true);
    beam(cream,.43,0,3.27,0,0,3.53,0,true);
    for(const s of [-1,1]){
      for(const a of [0,Math.PI/2]){
        const x=1.28*s*Math.sin(a),z=1.28*s*Math.cos(a);
        box(cream,x,1.76,z,1.05,1.05,.08,Math.PI/4,0,a);
        box(red,x*1.05,1.76,z*1.05,.48,.48,.08,Math.PI/4,0,a,1);
      }
      box(iron,s*1.4,1.42,0,.15,2.84,.16);
    }
    box(amber,0,3.65,0,.38,.28,.38,0,0,0,2);
  }
  function barrier({box}){
    box(iron,0,.35,0,5.3,.7,1.24);
    box(amber,0,1,0,5.3,1,.73);
    for(const s of [-1,1]){
      for(let n=-2;n<=2;n++)box(iron,n,1,s*.37,.5,1.13,.05,-.53);
      box(cream,s*2.3,1.58,0,.38,.18,.46,0,0,0,2);
    }
  }
  function deck({box}){
    box(iron,0,.09,0,8,.14,6);
    for(let n=-6;n<=6;n++)box(0x62747e,n*.59,.17,0,.55,.07,5.82);
    for(const s of [-1,1]){
      box(amber,s*3.5,.28,0,.25,.24,6);
      for(let n=-4;n<=4;n++)box(iron,s*3.5,.412,n*.64,.26,.04,.33);
      box(cream,s*2.46,.22,0,.15,.02,6);
      for(let n=0;n<3;n++)box(cream,s*.49,.22,n*1.28-1.28,1.28,.02,.24,0,0,-s*.6);
    }
  }
  function gap({box}){
    box(0x062433,0,.086,0,8,.08,6);
    for(let j=0;j<20;j++)box(j%3?0x175060:0x6da6af,Math.sin(j*7)*2.9,.14,j*.28-2.7,1.2,.04,.116);
    for(const s of [-1,1])for(let j=-3;j<=3;j++)
      box(j%2?iron:amber,j,.28,s*2.82,.78,.24,.48,.19*Math.sin(j*51),.28,j*.05);
  }
  function batch(name,geo,mat,count){
    const obj=new THREE.InstancedMesh(geo,mat,count);
    obj.name=name;obj.count=0;obj.frustumCulled=false;
    worldGroup.add(obj);return obj;
  }
  function makeMarks(){
    const geo=new THREE.PlaneGeometry(1,1,10,10);
    geo.rotateX(-Math.PI/2);
    const mat=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{clock,noiseMap:{value:terrainNoise}},
      vertexShader:`
        varying vec2 st;
        varying vec3 code;
        void main(){
          st=uv*2.-1.;
          code=instanceColor;
          vec3 transformed=position;
          #include <project_vertex>
        }`,
      fragmentShader:`
        varying vec2 st;
        varying vec3 code;
        uniform sampler2D noiseMap;
        uniform float clock;
        void main(){
          float d=length(st);
          if(d>1.)discard;
          float angle=atan(st.y,st.x+.00001);
          float noise=texture2D(noiseMap,st*.37+.5).r;
          float rough=d+.19*(noise-.5);
          float rim=smoothstep(.88,.91,d)*(1.-smoothstep(.97,1.,d));
          float marks=step(.36,fract(angle*3.81972));
          vec3 color;float alpha;
          if(code.x<.5){
            // A crater has a soot-filled centre and a directional lip of dirt.
            color=mix(vec3(.018,.013,.012),vec3(.38,.29,.18),smoothstep(.49,.69,rough)*(.68+.32*st.y));
            alpha=(1.-smoothstep(.65,.97,rough))*(.89+.22*noise);
          }else if(code.x<1.5){
            float ring=1.-smoothstep(.012,.034,abs(d-code.y*.84));
            color=vec3(2.2,.64,.025);
            alpha=.13+rim*(.23+.76*marks)+.71*ring;
          }else if(code.x<2.5){
            float branch=abs(fract(angle*1.59+.85*noise+.32*sin(angle*4.+d*3.)+.1*sin(d*21.))-.5);
            float seam=1.-smoothstep(.012,.049,branch*d);
            color=mix(vec3(.008,.054,.16),vec3(.33,1.2,2.1),seam+rim);
            alpha=.42+.42*seam+.29*rim;
          }else{
            float glow=texture2D(noiseMap,st*.66+vec2(clock*.04,clock*.07)).b;
            color=mix(vec3(.24,.012,.002),vec3(3.,.76,.012),smoothstep(.34,.66,glow+noise*.26));
            if(code.x>3.5)color=mix(vec3(.28,.093,.036),vec3(1.9,.36,.014),rim);
            alpha=(1.-smoothstep(.74,1.,rough))*(.49+.42*glow)+rim;
          }
          gl_FragColor=vec4(color,clamp(alpha,0.,1.));
          #include <encodings_fragment>
        }`
    });
    mat.onBeforeCompile=shader=>landscape.drape(shader);
    const group=batch('Impact rings',geo,mat,64);
    group.setColorAt(0,tint);
    group.renderOrder=1;
    return group;
  }
  function build(){
    for(const o of fronts.cover){
      if(o.district)continue;
      const rig=new THREE.Mesh(outskirts.model(o.breakable==='fuel'?fuel:barrier),outskirts.paint);
      rig.name=o.breakable;rig.position.set(o.x,0,o.z);
      rig.castShadow=rig.receiveShadow=true;worldGroup.add(rig);o.mesh=rig;
      if(o.span){
        rig.rotation.y=Math.PI/2;
        for(const draw of [deck,gap]){
          const m=new THREE.Mesh(outskirts.model(draw),outskirts.paint);
          m.position.set(o.span.x,0,o.span.z);m.receiveShadow=true;
          m.visible=draw===deck;worldGroup.add(m);o[draw.name]=m;
        }
      }
    }
    // Match roof columns to their parent so smoke never floats above a ruin.
    for(const group of worldGroup.children)if(group.name==='Street fires'||group.name==='Smoke columns'){
      for(let i=0;i<group.count;i++){
        const a=group.instanceMatrix.array,k=16*i+12;
        const o=fronts.cover.find(p=>p.x===a[k] && p.z===a[k+2]);
        if(o && a[k+1]>1)towers.push({o,group,k:k+1,y:a[k+1]});
      }
    }
    marks=makeMarks();
    loose=batch('Broken masonry',new THREE.DodecahedronGeometry(1),new THREE.MeshLambertMaterial(),384);
    loose.setColorAt(0,tint);
    const slots=Array.from({length:32},()=>[0,0,0,1]);
    smoke=fieldEffects.stacks(slots,false);flames=fieldEffects.stacks(slots,true);
    smoke.name='Cover smoke';flames.name='Spreading fire';smoke.count=flames.count=0;
    if(state.arena==='canyon')rocks=batch('Rockslide',new THREE.IcosahedronGeometry(1,0),
      new THREE.MeshLambertMaterial({color:0x9c4828,flatShading:true}),40);
    if(state.arena==='port'){
      const geo=new THREE.BufferGeometry(),points=[];
      for(let n=0;n<21;n++){
        const x=Math.sin(n*46)*.7+n*.29,z=Math.sin(n*81)*.46;
        points.push(x,n*2,z,x+.18,n*2,z+.12);
      }
      geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
      const faces=[];
      for(let j=0;j<40;j+=2)faces.push(j,j+1,j+2,j+2,j+1,j+3);
      geo.setIndex(faces);
      bolt=batch('Fork lightning',geo,new THREE.MeshBasicMaterial({color:new THREE.Color(3,6,9),side:THREE.DoubleSide}),2);
    }
  }
  function crater(x,z,scale){
    if(!marks)return;
    if(holes.length===24)holes.shift();
    holes.push({x,z,r:2.25*scale});
  }
  function sink(){dirty=true;}
  function stamp(group,x,y,z,w,h,d,turn=0,tilt=0,color=null){
    if(group.count>=group.instanceMatrix.count)return;
    pose.position.set(x,y,z);pose.rotation.set(tilt,turn,0);pose.scale.set(w,h,d);
    pose.updateMatrix();group.setMatrixAt(group.count,pose.matrix);
    if(color)group.setColorAt(group.count,color);
    group.count++;
  }
  function mark(x,z,r,id,phase=0){
    stamp(marks,x,id?.158:.075,z,2*r,1,2*r,0,0,tint.setRGB(id,phase,0));
  }
  function weather(){
    if(!fronts.cover.length || !battlefields.active())return;
    const strength=fronts.intensity,level=qualityLevels[graphics.quality].density;
    if(state.arena==='arctic'){
      snow.value=clamp((fronts.time-10)/44,0,1);
      snowfall.visible=graphics.weather==='snow'||strength>0;
      snowfall.geometry.setDrawRange(0,Math.floor(flakeCount*level*(graphics.weather==='snow'?1:strength)));
    }
    if(state.arena==='port'){
      drizzle.visible=raining() || strength>0;
      wetRoad.value=raining()?1:strength;
      drizzle.material.opacity=(nightLight.value>.5?.13:.23)+strength*.18;
      streaks.setDrawRange(0,Math.floor(rainCount*level*((raining()?.52:0)+(raining()?.48:1)*strength))*2);
    }
    if(state.arena==='canyon' || state.arena==='arctic'){
      wind.visible=strength>0 || graphics.weather==='dust'||raining()||nightLight.value>.5;
      for(const m of wind.children){
        m.material.color.setHex(state.arena==='canyon'?0xe9be84:0xd7f1ff);
        m.material.opacity=.033+strength*.19;
      }
    }
  }
  function prepare(view){
    if(!marks)return;
    const still=settings.reducedShake || reducedMotion.matches;
    const t=fronts.time,quality=qualityLevels[graphics.quality].density;
    clock.value=still?0:t;
    const force=fronts.intensity;
    if(force){
      const lift=Math.max(0,view.position.y-20);
      scene.fog.near=lerp(scene.fog.near,10+lift,force);
      scene.fog.far=lerp(scene.fog.far,(state.arena==='canyon'||state.arena==='arctic'?46:62)+lift,force);
    }
    const phase=still?0:weatherClock.value;
    for(const {mesh,kind,x,z,yaw} of movers){
      const along=kind==='vessel'?Math.sin(.084*phase+yaw)*16:0;
      const shift=kind==='hoist'?Math.cos(phase*.29+yaw)*8-5:0;
      mesh.position.set(x+Math.cos(yaw)*along+Math.sin(yaw)*shift,
        kind==='oreLift'?Math.sin(phase*.58+x)*4:kind==='vessel'?.19*Math.sin(phase*1.16+yaw):0,
        z-Math.sin(yaw)*along+Math.cos(yaw)*shift);
      const mirror=mesh.userData.mirror;
      if(mirror){mirror.position.copy(mesh.position);mirror.position.y*=-1;}
    }
    if(dirty){surfaceLight.bake();dirty=false;}
    marks.count=smoke.count=flames.count=loose.count=0;
    if(rocks)rocks.count=0;
    if(bolt)bolt.count=0;
    for(const h of holes)mark(h.x,h.z,h.r,0);
    for(const o of fronts.cover){
      const mesh=o.mesh;
      if(o.span){
        o.gap.visible=!!o.closed;o.deck.visible=!o.closed;
        if(!o.alive && !o.closed)mark(o.span.x,o.z,4,1,.45);
      }
      if(o.alive){
        mesh.scale.y=o.integrity<=o.strength*.5?.68:1;
        if(mesh.scale.y<1)stamp(smoke,o.x,o.h*.52,o.z,1.15,1,1);
        continue;
      }
      const age=Math.max(0,t-o.fell),f=still?1:clamp(age/.82,0,1);
      mesh.scale.y=Math.max(.02,(1-f*f)*.68);mesh.visible=f<1;
      mesh.rotation.z=.14*f;
      const near=(view.position.x-o.x)**2+(view.position.z-o.z)**2<38*38;
      const count=near?Math.ceil(12*quality):3;
      for(let j=0;j<count;j++){
        const k=j+o.index*5,dx=.82*o.hw*Math.sin(13*k),dz=.82*o.hd*Math.cos(7*k);
        const arc=near && !still?Math.max(0,1-((age-.38)/.38)**2):0;
        const size=.42+.29*Math.sin(k*3);
        stamp(loose,o.x+dx*f,.095+arc*(1.6+size),o.z+dz*f,size*1.7,.17+arc*.25,size,
          k+f*2,arc*3,tint.setHex(j%2?0x493d39:0x746861));
      }
    }
    for(const {group,k,o,y} of towers){
      const height=Math.max(.18,y*o.mesh.scale.y);
      if(Math.abs(group.instanceMatrix.array[k]-height)>.001){
        group.instanceMatrix.array[k]=height;group.instanceMatrix.needsUpdate=true;
      }
    }
    for(const q of fronts.zones){
      const {x,z,r,kind,age}=q;
      if(age<0){mark(x,z,r,1,1+age/4);continue;}
      if(kind==='port' && age>.75)continue;
      mark(x,z,r,kind==='arctic'||kind==='port'?2:kind==='canyon'?4:3);
      if(kind==='port' && !still && age<.26)stamp(bolt,x,0,z,1,1,1);
      if(kind==='ashfall'||kind==='foundry'){
        for(let j=0;j<Math.ceil(5*quality);j++){
          stamp(flames,x+r*.56*Math.sin(j*4),.12,z+r*.53*Math.cos(j*4),r*.67,1,1);
        }
      }
      if(kind==='canyon'){
        for(let j=0;j<Math.ceil(17*quality);j++){
          const u=still?1:clamp((age-.041*j)/1.1,0,1);
          if(!u)continue;
          const s=.66+.43*Math.sin(j*19);
          const y=7*(1-u*u)+.6*s+Math.abs(Math.sin(12*u))*(1-u);
          stamp(rocks,x+r*Math.sin(j*8)*u*.8,y,z+r*Math.cos(j*4.62)*.67,s,.8*s,s,j+4*u,j-2*u);
        }
      }
    }
    for(const p of fronts.smoke)stamp(smoke,p.x,.03,p.z,p.r*.96,1,1);
    for(const g of [smoke,flames,loose,marks,rocks,bolt])if(g && g.count){
      g.instanceMatrix.needsUpdate=true;
      if(g.instanceColor)g.instanceColor.needsUpdate=true;
    }
  }
  function map(g,X,Z,sc){
    for(const o of fronts.cover){
      if(!o.alive || (squad.active && !recon.nearby(o.x,o.z)))continue;
      g.fillStyle=o.breakable==='fuel'?'#ff5f39':o.district?'#8d9691':'#ffcb45';
      g.fillRect(X(o.x)-o.hw*sc,Z(o.z)-o.hd*sc,Math.max(2,o.hw*2*sc),Math.max(2,o.hd*2*sc));
    }
    for(const p of fronts.bridges)if(p.closed){
      g.fillStyle='#49aece';g.fillRect(X(p.span.x-4),Z(p.z-3),8*sc,6*sc);
    }
    for(const q of fronts.zones){
      if(q.kind==='port' && q.age>.75)continue;
      g.strokeStyle=q.age<0?'#ffd035':'#ff6430';
      g.beginPath();g.arc(X(q.x),Z(q.z),Math.max(3,q.r*sc),0,TAU);g.stroke();
    }
  }
  return {build,prepare,weather,motion,sink,clear,crater,map,snow};
})();
