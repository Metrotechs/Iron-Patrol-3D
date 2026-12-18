'use strict';
// The base kit batches solid panels and lights separately, sharing each design
// between aircraft. Only the rotors, contact shade and beam move independently.
const airArt=(()=>{
  function build(id,{box,shell,drum,hoop,moving,add}){
    const red=id.startsWith('red-'),kind=red?id.slice(4):id;
    const dark=0x15212c,metal=0x556575,white=0xedeacf;
    const stripe=red?0xff5c35:0xc6f74b,body=red?0x993b32:
      ({titan:0x536579,viper:0x527353,condor:0xcf8732,falcon:0x34858b}[kind]||0x88989a);
    const light=new THREE.Color(red?0xff3925:0x62fff5),sides=[-1,1];
    if(kind==='aa'){
      for(const s of sides){
        box(metal,s*.96,.31,-.3,.46,.46,1.8,-.36);
        box(stripe,s*.96,.49,.12,.47,.47,.16,-.36);
        drum(dark,s*.96,.64,.55,.19,.13,.18,8,1.21);
      }
      return;
    }
    const drone=['scout','strike','jammer'].includes(kind);
    if(drone){
      box(dark,0,0,0,2.55,.16,.31);
      shell(body,0,-.25,0,1.1,.64,1.88,.34,.16);
      box(stripe,0,.4,0,.32,.05,1);
      box(light,0,0,.93,.42,.22,.1);
      if(kind==='jammer')hoop(stripe,0,.62,0,.61,.075);
      for(const s of sides){
        hoop(metal,s*1.26,.19,0,.75,.11);
        if(kind==='strike')drum(body,s*.6,-.33,0,.19,1.44,.21,8,Math.PI/2);
      }
      for(const s of sides){
        moving(s>0?'Rotor':'Tail',s*1.26,.18,0);
        box(dark,0,0,0,1.3,.08,.17);
        box(white,0,0,0,.13,.08,1.3);
      }
      return;
    }
    const cargo=kind==='condor',heavy=kind==='titan',armed=heavy||kind==='viper';
    const w=cargo?1.1:heavy?.98:kind==='falcon'?.72:.82;
    const steel=0xa7b2ae,rim=0x343f49,port=0x0a1017;
    // Three offset rings taper the keel, cabin and instrument coaming.
    const length=cargo?2.02:1.59,offset=cargo?-.58:-.15;
    add(plateGeometry([[-.71,w*.61,length*.8,.28,offset],[-.29,w,length,.47,offset],
      [.38,w*.99,length,.43,offset],[.82,w*.72,length-.25,.3,offset-.08]]),body,0,0,0);
    add(plateGeometry([[-.57,.37,.68,.25,1.21],[-.15,w*.88,.95,.35,1.39],
      [.08,w*.93,.96,.34,1.41]]),rim,0,0,0);
    // Splayed windshield, gasket and centre post follow the same rake.
    add(plateGeometry([[.07,w*.96,1.08,.36,1.28],[.83,w*.74,.78,.26,.96]]),'canopy',0,0,0);
    box(body,0,.852,1.07,w*1.25,.064,1.17);
    box(rim,0,.456,2.056,.056,1.034,.058,-.684);
    // Frame the canopy where the windscreen turns into the side panes.
    for(const s of sides){
      box(rim,s*(w*.85-.31),.453,2.055,.045,.998,.057,-.684,0,s*(.22*w-.1));
      box(rim,s*w*.85,.448,1.74,.064,.952,.056,-.577,0,s*w*.236);
    }
    box(stripe,0,.114,2.355,.22,.064,.054);
    drum(dark,0,-.43,1.86,.245,.32,.22,10);
    drum(light,0,-.475,2.076,.115,.064,.09,10,Math.PI/2);
    if(armed){
      drum(metal,0,-.672,2.151,.069,.91,.055,8,Math.PI/2);
      drum(port,0,-.672,2.594,.085,.16,.083,8,Math.PI/2);
    }
    drum(body,0,.313,-2.917,.142,3.17,.409,8,Math.PI/2+.19);
    box(body,0,1.019,-4.31,.164,1.65,.64,-.26);
    box(stripe,0,1.618,-4.477,.172,.183,.66,-.26);
    box(white,0,1.424,-4.421,.173,.068,.659,-.26);
    box(light,0,1.853,-4.51,.114,.08,.18);
    box(body,0,.584,-3.696,2.17,.11,.5);
    const span=heavy?2.47:kind==='falcon'?1.47:2.01;
    for(const s of sides){
      // Rail skids, raked struts, stub wings and engine pods.
      for(const end of sides){
        box(metal,s*w*.82,-.683,end*.91,.107,.76,.124,0,0,s*.44);
        box(rim,s*w*.94,-1.015,end*.91,.18,.087,.216);
      }
      drum(dark,s*w*.94,-1.023,-.12,.073,2.95,.073,8,Math.PI/2);
      drum(steel,s*w*.94,-.946,1.47,.069,.34,.063,8,1.08);
      drum(metal,s*.467,.795,-.61,.346,1.89,.291,12,Math.PI/2);
      drum(body,s*.467,.8,-.625,.367,1.47,.33,12,Math.PI/2);
      drum(rim,s*.467,.795,-1.57,.315,.34,.351,12,Math.PI/2);
      drum(steel,s*.467,.795,-1.728,.308,.088,.305,12,Math.PI/2);
      drum(port,s*.467,.795,-1.778,.253,.028,.253,12,Math.PI/2);
      drum(0x774530,s*.467,.795,-1.797,.146,.024,.146,10,Math.PI/2);
      drum(port,s*.467,.795,-1.813,.111,.017,.111,10,Math.PI/2);
      drum(dark,s*.467,.795,.348,.231,.055,.244,12,Math.PI/2);
      box(stripe,s*w,.016,-.06,.045,.133,2.21);
      box(stripe,s*1.009,.59,-3.698,.165,.132,.509);
      box(s<0?new THREE.Color(0xff4123):light,s*1.092,.595,-3.692,.08,.107,.212);
      if(cargo){
        box(rim,s*w,.238,-.849,.044,.96,2.2);
        box(body,s*(w+.03),.17,-.856,.034,.754,2.12);
        for(let j=0;j<3;j++)box('canopy',s*(w+.05),.359,-.18-j*.68,.046,.317,.514);
        box(stripe,s*(w+.067),-.035,-.86,.033,.09,2.14);
        box(stripe,s*.517,.048,-2.579,.267,.105,.084);
      }else{
        box(body,s*(span+.46)*.5,-.024,-.211,span-.38,.119,.814,0,s*.178,s*.063);
        box(stripe,s*(span-.127),.022,-.33,.226,.13,.773,0,s*.178);
        box(light,s*span,.022,-.286,.116,.13,.27);
        if(armed)for(let j=0;j<(heavy?2:1);j++){
          const x=s*(1.329+j*.701);
          drum(metal,x,-.363,.012,.315,1.87,.32,12,Math.PI/2);
          drum(stripe,x,-.363,.748,.327,.125,.327,12,Math.PI/2);
          drum(dark,x,-.363,.949,.279,.032,.279,12,Math.PI/2);
          drum(dark,x,-.363,-.93,.271,.055,.262,12,Math.PI/2);
          drum(rim,x,-.363,-.969,.174,.043,.171,12,Math.PI/2);
        }
      }
    }
    drum(rim,0,1.004,0,.385,.426,.201);
    drum(steel,0,1.305,0,.114,.376);
    moving('Flight fittings');
    for(let i=0;i<3;i++)drum(i===1?stripe:rim,0,.366+i*.038,-3.19-i*.195,
      .271-i*.017,.079,.274-i*.017,9,Math.PI/2+.19);
    for(const s of sides){
      box(dark,s*w*.907,.306,.622,.054,.591,.089,0,0,s*.24);
      // Reinforced panel joints and fasteners on both engine cowls.
      for(let j=0;j<2;j++){
        const z=-.24-j*.849;
        drum(rim,s*.467,.8,z,.382+j*.014,.053,.379+j*.014,12,Math.PI/2);
        for(let i=0;i<3;i++)box(steel,s*(w+.008),-.103,z+i*.13,.03,.044,.047);
      }
      for(let j=0;j<6;j++){
        const a=j*TAU/6;
        box(metal,s*.467+.211*Math.cos(a),.795+.211*Math.sin(a),-1.809,.045,.032,.044,0,0,a);
      }
      box(steel,s*w,.157,-.065,.037,.046,.241);
      box(dark,s*w,.389,-.229,.023,.045,.51);
      for(let i=0;i<5;i++){
        box(port,s*.465,1.128,-.279-i*.149,.358,.038,.065);
        box(steel,s*.465,.674+i*.065,.383,.333,.024,.026);
      }
      if(armed)for(let j=0;j<(heavy?2:1);j++)for(let k=0;k<7;k++){
        const x=s*(1.329+j*.701)+(k?.177*Math.sin(k*TAU/6):0);
        const y=-.363+(k?.177*Math.cos(k*TAU/6):0);
        drum(steel,x,y,.967,.073,.029,.073,7,Math.PI/2);
        drum(port,x,y,.986,.055,.023,.055,7,Math.PI/2);
      }
      if(!cargo){
        for(let i=0;i<6;i++)box(dark,s*w*.988,.256,-.611-i*.081,.062,.201,.043,-.21);
      }else{
        box(dark,s*.426,.082,-2.604,.787,.067,.049);
        for(let j=0;j<4;j++)box(steel,s*.426,.018-j*.086,-2.624,.714,.029,.023);
      }
    }
    const rotor=moving('Rotor',0,1.511,0);
    drum(metal,0,0,0,.31,.184,.22);
    drum(steel,0,.123,0,.129,.091);
    const r=cargo?3.93:heavy?3.73:3.46;
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      const blade=(c,d,w,len)=>box(c,Math.sin(a)*d,0,Math.cos(a)*d,w,.043,len,0,a);
      blade(steel,.301,.117,.432);
      blade(dark,(r+.4)/2,.189,r-.4);
      blade(stripe,r-.082,.204,.175);
    }
    blur(rotor,r);
    moving('Tail',.2,1.004,-4.277);
    drum(steel,0,0,0,.113,.341,.113,8,0,Math.PI/2);
    box(white,0,0,0,.076,1.54,.104);
    box(dark,0,0,0,.074,.104,1.54);
  }
  // One shared exposure mask. Blade trails rotate with the hub, and the
  // coloured tips travel on a separate arc within the same transparent draw.
  let rotorMap;
  function blur(rotor,r){
    rotorMap??=canvasTexture(256,(g,s)=>{
      const c=s/2;
      g.translate(c,c);
      for(let i=0;i<4;i++){
        g.rotate(Math.PI/2);
        for(let k=0;k<36;k++){
          const a=k*.022;
          g.globalAlpha=.32*(1-k/36)**1.6;
          g.strokeStyle='#121b22';g.lineWidth=c*.765;
          g.beginPath();g.arc(0,0,c*.567,a,a+.024);g.stroke();
          g.strokeStyle='#f8e8b2';g.lineWidth=c*.049;
          g.beginPath();g.arc(0,0,c*.969,a,a+.024);g.stroke();
        }
      }
    });
    const disc=new THREE.Mesh(new THREE.PlaneGeometry(r*2,r*2),new THREE.MeshBasicMaterial({
      transparent:true,depthWrite:false,side:THREE.DoubleSide,map:rotorMap
    }));
    disc.rotation.x=-Math.PI/2;
    disc.name='Rotor sweep';
    rotor.add(disc);
  }
  let footprint;
  function shade(drone){
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(drone?3:5,drone?3:8,4,6),
      new THREE.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false,color:0x100d14}));
    shadow.rotation.x=-Math.PI/2;
    if(!drone){
      footprint??=canvasTexture(128,(g,s)=>{
        g.fillStyle='#000';g.filter='blur(6px)';
        g.beginPath();g.ellipse(64,49,26,34,0,0,TAU);g.fill();
        g.fillRect(16,41,96,15);g.fillRect(58,54,12,61);
        g.fillRect(40,104,48,7);
      });
      shadow.material.map=footprint;
    }
    // Follow the ground even when the nose is over a crest.
    shadow.material.onBeforeCompile=shader=>landscape.drape(shader,true);
    return shadow;
  }
  function attach(f){
    const mesh=baseArt.create('air-'+(f.red?'red-':'')+f.kind);
    const shadow=shade(f.spec.drone);
    // The path through the cone thins at its silhouette. Keep one depth
    // tested draw per visible helicopter, including on direct WebGL.
    const beam=new THREE.Mesh(new THREE.ConeGeometry(2.6,1,24,1,true),
      new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
        uniforms:{wet:wetRoad,night:nightLight,grain:{value:terrainNoise},phase:{value:0}},
        vertexShader:`
          varying vec3 point,edge;
          varying float drop;
          void main(){
            vec4 world=modelMatrix*vec4(position,1.);
            point=world.xyz;
            edge=normalMatrix*normal;
            drop=.5-position.y;
            gl_Position=projectionMatrix*viewMatrix*world;
          }`,
        fragmentShader:`
          uniform float wet,night,phase;
          uniform sampler2D grain;
          varying vec3 point,edge;
          varying float drop;
          void main(){
            vec3 eye=normalize(mat3(viewMatrix)*(cameraPosition-point));
            float chord=max(.0,dot(eye,normalize(edge)));
            float fog=texture2D(grain,(point.xz+point.y*vec2(.3,-.61))*.095+phase*vec2(.03,-.016)).b;
            float air=smoothstep(.0,.82,chord)*(.24+.126*wet)*(.52+fog);
            air*=(1.-smoothstep(.83,1.,drop))/(1.+drop*1.96);
            gl_FragColor=vec4(vec3(.72,.88,1.),night*air);
            #include <encodings_fragment>
          }`
      }));
    Object.assign(f,{mesh,shadow,beam,trim:mesh.getObjectByName('Flight fittings'),
      sweep:mesh.getObjectByName('Rotor sweep'),rotor:mesh.getObjectByName('Rotor'),tail:mesh.getObjectByName('Tail'),dust:0});
    scene.add(mesh,shadow,beam);
    pose(f,0);
  }
  function remove(f){
    baseArt.dispose(f.mesh);
    for(const part of [f.shadow,f.beam]){part.removeFromParent();disposeObj(part);}
  }
  function puff(p,n,color,size,style='smoke'){
    const budget=(touchMode?88:180)-particles.length;
    if(budget<=0)return;
    const first=particles.length;
    burst(p.x,p.z,Math.min(n,budget),color,style==='smoke'?1.6:6,style==='smoke'?.73:.34,style,size);
    for(let i=first;i<particles.length;i++)particles[i].s.position.y+=p.y-landscape.at(p.x,p.z)-.55;
  }
  function pose(f,dt){
    const {mesh,shadow,beam,rotor,tail,x,y,z,heading,bank}=f;
    mesh.visible=f.visible;
    mesh.position.set(x,y,z);
    const distance=camera.position.distanceToSquared(mesh.position);
    const near=f.visible && distance<68*68;
    if(f.trim)f.trim.visible=distance<36*36;
    if(f.sweep)f.sweep.visible=f.hp>0 && distance<45*45 && !settings.reducedShake && !reducedMotion.matches;
    shadow.visible=near;
    beam.visible=near && !f.spec.drone && f.hp>0 && nightLight.value>.32;
    if(!f.visible)return;
    mesh.rotation.set(f.pitch,heading,bank,'YXZ');
    rotor.rotation.y+=dt*23;
    tail.visible=near;
    if(!near)return;
    if(f.spec.drone)tail.rotation.y-=dt*23;
    else tail.rotation.x+=dt*32;
    const h=landscape.at(x,z);
    const height=clamp((y-h)/12,0,1);
    shadow.material.opacity=.77-.49*height;
    shadow.scale.setScalar(.85+height*.44);
    const tailOffset=f.spec.drone?0:.86;
    shadow.position.set(x-tailOffset*Math.sin(heading),h+.1,z-tailOffset*Math.cos(heading));
    shadow.rotation.z=heading+(f.spec.drone?0:Math.PI);
    if(beam.visible){
      // Match the lamp under the cockpit, including pitch and bank.
      beam.position.set(0,-.475,2.076).applyQuaternion(mesh.quaternion).add(mesh.position);
      const ground=landscape.at(beam.position.x,beam.position.z);
      beam.scale.y=Math.max(.01,beam.position.y-ground);
      beam.position.y-=beam.scale.y*.5;
      beam.material.uniforms.phase.value=settings.reducedShake || reducedMotion.matches?0:weatherClock.value;
    }
    if((f.dust-=dt)<=0){
      f.dust=.18;
      if(f.hp<f.spec.hp*.4)puff(f,1,0x373b42,1.4);
      if(!f.spec.drone && y-h<5)puff({x,y:h+.28,z},2,0xc9ae84,2.7);
    }
    if(!f.spec.drone && dt)playEffect('rotors',{x,z,volume:.29,cooldown:.36,rate:f.kind==='titan'?.87:1});
  }
  const pool=[];
  function bolt(){
    const mesh=pool.pop() || new THREE.Mesh(new THREE.CylinderGeometry(.047,.095,1.22,6),
      new THREE.MeshBasicMaterial({color:0xffd56a}));
    scene.add(mesh);return mesh;
  }
  function recycle(mesh){mesh.removeFromParent();pool.push(mesh);}
  function clear(){for(const m of pool)disposeObj(m);pool.length=0;}
  return {build,attach,remove,pose,puff,bolt,recycle,clear};
})();
