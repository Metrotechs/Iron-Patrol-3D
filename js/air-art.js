'use strict';
// The base kit batches solid panels and lights separately, sharing each design
// between aircraft. Only the rotors, contact shade and beam move independently.
const airArt=(()=>{
  function build(id,{box,shell,drum,hoop,moving}){
    const red=id.startsWith('red-'),kind=red?id.slice(4):id;
    const dark=0x15212c,metal=0x556575,glass=0x195271,white=0xedeacf;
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
    const cargo=kind==='condor',heavy=kind==='titan',w=cargo?2.19:heavy?1.93:1.47;
    shell(dark,0,-.64,0,w,.43,3.68,.44,.06);
    shell(body,0,-.28,cargo?-.48:0,w+.15,1.08,cargo?4.55:3.52,.41,.21);
    shell(glass,0,.01,1.26,w-.14,.81,1.78,.35,.29);
    box(metal,0,.39,1.96,.073,1.04,.09,-.41);
    box(light,0,-.19,1.88,.32,.13,.18);
    box(body,0,.32,-2.68,.49,.48,3.16,.18);
    box(stripe,0,1,-4.06,.17,1.57,.76,-.32);
    box(dark,0,.69,-3.53,2.02,.11,.57);
    for(const s of sides){
      box(metal,s*.58,-.73,0,.13,.54,1.51,0,0,s*.25);
      box(dark,s*.67,-1,0,.19,.15,2.86);
      drum(metal,s*.48,.78,-.51,.31,1.77,.31,9,Math.PI/2);
      drum(dark,s*.48,.78,-1.42,.24,.12,.24,8,Math.PI/2);
      box(stripe,s*w*.5,.11,-.4,.11,.22,cargo?2.77:1.42);
      if(cargo){
        for(let j=0;j<3;j++)box(glass,s*1.07,.42,.4-j*.72,.1,.42,.5);
      }else{
        box(body,s*1.23,0,0,heavy?2.39:1.46,.18,.77,0,-s*.21);
        box(light,s*(heavy?2.4:1.94),0,-.13,.15,.15,.35);
        if(kind!=='falcon')for(let j=0;j<(heavy?2:1);j++){
          const x=s*(1.26+j*.64);
          drum(metal,x,-.32,.15,.32,1.84,.32,8,Math.PI/2);
          drum(stripe,x,-.32,1.09,.24,.09,.24,8,Math.PI/2);
        }
      }
    }
    drum(dark,0,1.17,0,.15,.75);
    moving('Rotor',0,1.49,0);
    drum(metal,0,0,0,.34,.23);
    const r=cargo?3.8:3.26;
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      box(dark,Math.sin(a)*r/2,0,Math.cos(a)*r/2,.26,.055,r,0,a);
      box(stripe,Math.sin(a)*r,0,Math.cos(a)*r,.27,.06,.27,0,a);
    }
    moving('Tail',.2,1,-4.06);
    box(white,0,0,0,.08,1.7,.13);
    box(dark,0,0,0,.08,.13,1.7);
  }
  function attach(f){
    const mesh=baseArt.create('air-'+(f.red?'red-':'')+f.kind);
    const shadow=groundShade(f.spec.drone?3:5,f.spec.drone?3:6);
    const beam=new THREE.Mesh(new THREE.ConeGeometry(2.6,1,12,1,true),
      new THREE.MeshBasicMaterial({color:0xffedba,transparent:true,opacity:.095,depthWrite:false,blending:THREE.AdditiveBlending}));
    Object.assign(f,{mesh,shadow,beam,rotor:mesh.getObjectByName('Rotor'),tail:mesh.getObjectByName('Tail'),dust:0});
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
    const near=f.visible && Math.hypot(camera.position.x-x,camera.position.z-z)<68;
    shadow.visible=near;
    beam.visible=near && !f.spec.drone && f.hp>0 && (graphics.weather==='night'||graphics.weather==='storm');
    if(!f.visible)return;
    mesh.position.set(x,y,z);
    mesh.rotation.set(f.pitch,heading,bank,'YXZ');
    rotor.rotation.y+=dt*23;
    tail.visible=near;
    if(!near)return;
    if(f.spec.drone)tail.rotation.y-=dt*23;
    else tail.rotation.x+=dt*32;
    const h=landscape.at(x,z);
    shadow.position.set(x,h+.1,z);
    shadow.rotation.z=heading;
    if(beam.visible){
      beam.position.set(x+Math.sin(heading),h+(y-h)/2,z+Math.cos(heading));
      beam.scale.y=y-h;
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
