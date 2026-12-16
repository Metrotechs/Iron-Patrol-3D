'use strict';
// A flush landing pad and an airborne repeater keep the capture zone
// traversable. Share the pad artwork and batched hull across both relays.
const relayArt=(()=>{
  const nodes=[],maps=[];
  const cyan=new THREE.Color(0x49eaff),lime=new THREE.Color(0xbfff41),off=new THREE.Color(0x829099);
  let root=null,time=0;
  function face(g,size,lit){
    g.translate(size/2,size/2);
    g.scale(size/512,size/512);
    function arc(radius,width,color,start=0,end=TAU){
      g.lineWidth=width;g.strokeStyle=color;
      g.beginPath();g.arc(0,0,radius,start,end);g.stroke();
    }
    if(!lit){
      g.fillStyle='#354651';g.fillRect(-256,-256,512,512);
      arc(221,68,'#18222c');
      arc(203,21,'#667178');
      arc(251,6,'#839395');
      arc(174,4,'#13212b');
      arc(165,2,'#76838b');
      arc(95,9,'#a6b2b1');
      arc(52,86,'#192833');
      for(let i=0;i<32;i++){
        g.rotate(TAU/32);
        g.fillStyle='#17232c';g.fillRect(-2,-218,4,114);
        g.fillStyle=i%4?'#22343d':'#eeb24b';g.fillRect(-8,-210,16,12);
        g.fillStyle='#b8c6c2';g.fillRect(-2,-155,4,9);
      }
      const rand=seededVisuals(166);
      for(let i=0;i<6400;i++){
        g.fillStyle=i%2?'#050a0f38':'#fff2d42a';
        g.fillRect(rand()*512-256,rand()*512-256,1+rand()*6,1+rand()*2);
      }
      return;
    }
    // Radio mast, receiver arcs and four inward-facing chevrons.
    g.fillStyle='white';
    g.beginPath();g.arc(0,-13,13,0,TAU);g.fill();
    for(const r of [35,57])for(const a of [0,Math.PI]){
      g.lineWidth=10;g.strokeStyle='white';
      g.beginPath();g.arc(0,-13,r,a-.77,a+.77);g.stroke();
    }
    for(const s of [-1,1]){
      g.beginPath();g.moveTo(0,-10);g.lineTo(s*20,55);g.stroke();
    }
    g.fillRect(-13,29,26,10);
    for(let i=0;i<4;i++){
      g.rotate(TAU/4);
      g.beginPath();g.moveTo(-28,-148);g.lineTo(0,-127);g.lineTo(28,-148);g.stroke();
    }
    g.shadowBlur=7;g.shadowColor='#fff';
    for(let i=0;i<24;i++)arc(232,13,'white',TAU*i/24+.017,TAU*(i+1)/24-.017);
  }
  function drone(){
    const body=new THREE.Group(),dish=new THREE.Group();
    dish.name='Antenna';
    const hull=vehicleFittings(body),top=vehicleFittings(dish);
    const dark=0x182731,metal=0x657881,gold=0xf7a72e,white=0xffffff;
    hull.part(dark,plateGeometry([[-.31,.58,.84,.24],[0,.85,1.13,.3],[.28,.68,.96,.23]]));
    hull.part(gold,plateGeometry([[.25,.72,1,.24],[.42,.6,.91,.26]]));
    hull.glow(white,new THREE.BoxGeometry(.86,.13,.14),0,.06,1.05);
    hull.glow(white,new THREE.CylinderGeometry(.22,.35,.19,12),0,-.32,0);
    const flat=Math.PI/2;
    for(const s of [-1,1])for(const t of [-1,1]){
      const x=s*1.28,z=t*.94;
      hull.part(metal,new THREE.BoxGeometry(1.12,.2,.36),s*.83,.04,t*.62,0,-s*t*.47);
      hull.part(dark,new THREE.CylinderGeometry(.58,.45,.43,12),x,.03,z);
      hull.part(gold,new THREE.TorusGeometry(.53,.1,5,16),x,.23,z,flat);
      hull.glow(white,new THREE.TorusGeometry(.37,.065,5,16),x,.23,z,flat);
      hull.part(metal,new THREE.CylinderGeometry(.19,.22,.11,8),x,.28,z);
      hull.glow(white,new THREE.CylinderGeometry(.39,.32,.13,12),x,-.22,z);
    }
    hull.part(metal,new THREE.CylinderGeometry(.29,.43,.4,10),0,.55,0);
    hull.build();
    // The ivory reflector turns independently of the stabilised airframe.
    const tilt=.86;
    top.part(dark,new THREE.CylinderGeometry(1.02,.28,.52,16),0,.22,0,tilt);
    top.part(0xfff1ce,new THREE.CylinderGeometry(1.04,1.02,.09,16),0,.415,.228,tilt);
    top.part(metal,new THREE.CylinderGeometry(.06,.11,.76,8),0,.61,.46,tilt);
    top.glow(white,new THREE.OctahedronGeometry(.19),0,.87,.76);
    top.build();
    dish.position.y=.8;
    body.add(dish);
    return body;
  }
  function create(relays){
    clear();
    if(!relays.length)return;
    root=new THREE.Group();
    root.name='Relay pads';
    const metal=canvasTexture(512,(g,s)=>face(g,s,false));
    metal.encoding=THREE.sRGBEncoding;
    const bulbs=canvasTexture(512,(g,s)=>face(g,s,true));
    maps.push(metal,bulbs);
    const pad=new THREE.Mesh(new THREE.CircleGeometry(6,64),new THREE.MeshLambertMaterial({map:metal}));
    pad.receiveShadow=true;
    pad.rotation.x=-Math.PI/2;
    pad.position.y=.049;
    const rig=drone(),flat=new THREE.PlaneGeometry(12,12);
    const cone=new THREE.CylinderGeometry(.21,1.1,1,20,1,true);
    for(const target of relays){
      const station=new THREE.Group(),body=nodes.length?rig.clone():rig;
      station.position.set(target.x,0,target.z);
      const lamp=new THREE.MeshBasicMaterial({map:bulbs,transparent:true,depthWrite:false});
      const light=new THREE.Mesh(flat,lamp);
      light.rotation.x=-Math.PI/2;
      light.position.y=.067;
      const progress=new THREE.Mesh(new THREE.RingGeometry(5.12,5.39,120,1,Math.PI/2),
        new THREE.MeshBasicMaterial({color:lime.clone().multiplyScalar(2)}));
      progress.scale.x=-1;
      progress.rotation.x=-Math.PI/2;progress.position.y=.066;
      const beam=new THREE.Mesh(cone,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false}));
      body.position.z=beam.position.z=-3.9;
      const lights=[];
      body.traverse(m=>{
        if(m.material?.isMeshBasicMaterial){
          if(body!==rig)m.material=m.material.clone();
          lights.push(m.material);
        }
      });
      station.add(pad.clone(),light,progress,beam,body);
      root.add(station);
      nodes.push({target,body,lights,lamp,progress,beam,dish:body.getObjectByName('Antenna')});
    }
    scene.add(root);
    update(0);
  }
  function update(dt){
    if(!settings.reducedShake)time+=dt;
    for(const {target,body,lights,lamp,progress,beam,dish} of nodes){
      const done=target.progress>=1,live=done || target.active;
      const pulse=live ? .5+.5*Math.sin(time*3) : 0;
      lamp.color.copy(done?lime:live?cyan:off).multiplyScalar(live?1.4+pulse:.68);
      for(const m of lights)m.color.copy(lamp.color);
      progress.geometry.setDrawRange(0,Math.round(target.progress*120)*6);
      progress.visible=target.progress>0;
      body.position.y=4.26+.18*Math.sin(time*1.8);
      dish.rotation.y=live?Math.sin(time*.8)*1.6:0;
      beam.visible=live;
      beam.material.color.copy(lamp.color);
      beam.material.opacity=.13+pulse*.08;
      beam.scale.y=body.position.y-.4;
      beam.position.y=beam.scale.y/2+.05;
    }
  }
  function clear(){
    if(root){root.removeFromParent();disposeObj(root);root=null;}
    for(const map of maps)map.dispose();
    nodes.length=maps.length=0;
    time=0;
  }
  return {create,update,clear};
})();
