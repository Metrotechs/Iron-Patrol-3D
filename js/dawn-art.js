'use strict';
// Iron Dawn uses walkable objective pads. Keep models at the north edge
// so the crew or a second squad can occupy the centre of each zone.
const dawnArt=(()=>{
  const graphite=0x18232f,steel=0x596f7d,white=0xfff5dc,orange=0xfa6923,gold=0xffbb27;
  const amber=new THREE.Color(0xffae24),ice=new THREE.Color(0x34e6ff);
  const ready=new THREE.Color(0xbaff41),off=new THREE.Color(0x76899c);
  const nodes=[],maps=[];
  let root=null,clock=0;

  // One enamel texture per mission and a separate emissive stencil per
  // symbol. Neither canvas is redrawn when a light pulses or changes colour.
  function texture(draw){
    const image=canvasTexture(512,g=>{
      g.translate(256,256);
      draw(g);
    });
    maps.push(image);
    return image;
  }
  function arc(g,r,w,color,start=0,end=TAU){
    g.lineWidth=w;
    g.strokeStyle=color;
    g.beginPath();
    g.arc(0,0,r,start,end);
    g.stroke();
  }
  function deck(g){
    const paint=g.createLinearGradient(0,-256,0,256);
    paint.addColorStop(0,'#71848e');paint.addColorStop(.5,'#445966');paint.addColorStop(1,'#22323e');
    g.fillStyle=paint;g.fillRect(-256,-256,512,512);
    for(let y=-210;y<=210;y+=42){
      g.fillStyle='#152332';g.fillRect(-256,y,512,3);
      g.fillStyle='#78909c';g.fillRect(-256,y+3,512,1);
    }
    arc(g,234,46,'#111e2a');arc(g,251,6,'#98b2bd');
    arc(g,191,35,'#253542');arc(g,174,3,'#9fb6ba');
    arc(g,111,12,'#c7ccbf');arc(g,100,7,'#11202b');arc(g,50,100,'#172734');
    for(let i=0;i<48;i++){
      g.rotate(TAU/48);
      g.fillStyle='#090f19';g.fillRect(-12,-165,24,35);
      g.fillStyle='#7b929e';g.fillRect(-9,-162,18,28);
      g.fillStyle='#344755';g.fillRect(-6,-155,12,18);
      if(i%12<6){
        g.fillStyle='#edad3b';
        g.beginPath();g.moveTo(-14,-205);g.lineTo(-1,-205);
        g.lineTo(12,-181);g.lineTo(0,-181);g.fill();
      }else{
        g.fillStyle='#0b1622';g.fillRect(-9,-199,18,11);
      }
      g.fillStyle='#9bacb7';g.fillRect(-5,-249,10,5);
    }
    // Mark the active faction on the two painted rim stripes.
    const stripe=campaign.faction==='pathfinders'?'#2cc9e6':'#ff901d';
    for(let i=0;i<2;i++)arc(g,119,6,stripe,i*Math.PI-.84,i*Math.PI+.84);
    const random=seededVisuals(2004);
    for(let i=0;i<5400;i++){
      g.fillStyle=i%3?'#050a0f35':'#fffbdc42';
      g.fillRect(random()*512-256,random()*512-256,1+random()*6,1+random()*2);
    }
  }
  function stencil(g,type){
    g.fillStyle='#fff';
    for(let i=0;i<32;i++)arc(g,237,9,'white',i*TAU/32+.015,(i+1)*TAU/32-.015);
    for(let i=0;i<4;i++){
      g.rotate(Math.PI/2);
      g.beginPath();g.moveTo(-17,-169);g.lineTo(0,-133);g.lineTo(17,-169);g.fill();
    }
    if(type==='tower'){
      g.beginPath();g.moveTo(13,-76);g.lineTo(-53,8);g.lineTo(-8,8);
      g.lineTo(-25,76);g.lineTo(58,-17);g.lineTo(12,-17);g.lineTo(38,-76);g.fill();
    }else if(type==='home'){
      for(const y of [-21,21]){
        g.beginPath();g.moveTo(-58,y-30);g.lineTo(0,y+5);g.lineTo(58,y-30);
        g.lineTo(58,y-4);g.lineTo(0,y+31);g.lineTo(-58,y-4);g.fill();
      }
    }else{
      arc(g,52,30,'#fff');
      g.globalCompositeOperation='destination-out';
      for(let i=0;i<4;i++){
        g.rotate(Math.PI/2);
        g.fillRect(-10,-76,20,46);
      }
      g.globalCompositeOperation='source-over';
      arc(g,77,5,'#fff');
    }
  }

  // Merge painted parts into one hull and batch all warning lights into
  // another mesh. The second matching objective can reuse both geometries.
  function rig(name,build){
    const group=new THREE.Group(),f=vehicleFittings(group);
    group.name=name;
    const box=(color,w,h,d,x,y,z,rx=0,ry=0,rz=0)=>
      f.part(color,new THREE.BoxGeometry(w,h,d),x,y,z,rx,ry,rz);
    const lamp=(w,h,d,x,y,z)=>f.glow(0xffffff,new THREE.BoxGeometry(w,h,d),x,y,z);
    build(f,box,lamp);
    f.build();
    return group;
  }
  function snowcat(f,box,lamp){
    // Broad tracks and an outrigger step bracket the short, high cab.
    box(graphite,2,.48,3.08,0,.63,0);
    for(const side of [-1,1]){
      const x=side*1.02;
      box(graphite,.57,.82,2.88,x,.48,0);
      for(const z of [-1.29,1.29]){
        box(graphite,.56,.45,.59,x,.42,z,Math.sign(z)*.68);
      }
      for(let i=-3;i<=3;i++){
        box(steel,.59,.09,.14,x,.88,i*.4);
        box(steel,.55,.08,.14,x,.1,i*.4);
      }
      for(let i=-2;i<=2;i++){
        f.part(steel,new THREE.CylinderGeometry(.26,.26,.12,10),side*1.29,.47,i*.54,0,0,TAU/4);
        f.part(gold,new THREE.CylinderGeometry(.12,.12,.13,8),side*1.31,.47,i*.54,0,0,TAU/4);
      }
      box(orange,.6,.14,3.14,x,.99,0);
      box(white,.61,.15,.35,x,1,.58);
      box(steel,.4,.23,.37,x,.81,1.49);
      lamp(.29,.15,.06,x,.81,1.68);
      box(graphite,.1,.72,.1,side*.67,1.64,1.24,-.32);
    }
    // A sloping windscreen, split passenger canopy and insulated cargo bay.
    f.part(orange,plateGeometry([[.82,1,1.48,.15],[1.4,.94,1.46,.15]]));
    f.part(0x175678,plateGeometry([[1.39,.91,.85,.15,.47],[1.99,.79,.69,.1,.38]]));
    box(white,1.87,.14,1.56,0,2.03,.38);
    box(orange,.1,.74,.1,0,1.69,1.22,-.39);
    box(steel,1.57,.32,.85,0,1.55,-.91);
    for(const x of [-.49,.49]){
      box(white,.1,.37,.87,x,1.55,-.91);
      box(graphite,.12,.08,.24,x,1.76,-.92);
    }
    box(graphite,1.27,.15,.38,0,2.16,.59);
    lamp(1.16,.16,.29,0,2.29,.59);
    box(graphite,.052,1.6,.052,-.78,2.12,-1.38);
    lamp(.11,.14,.11,-.78,2.95,-1.38);
    box(steel,1.8,.17,.23,0,.68,1.62);
    for(let i=-2;i<=2;i++)box(graphite,.12,.3,.03,i*.22,1.15,1.47);
  }

  function tower(f,box,lamp){
    f.part(steel,plateGeometry([[.07,1.67,1.22,.36],[.44,1.44,1,.2]]));
    box(graphite,2.3,.67,1.8,0,.65,0);
    for(const side of [-1,1]){
      box(orange,.3,4.6,.46,side*.81,2.98,0,0,0,side*.14);
      box(graphite,.29,4.56,.3,side*.81,2.98,-.31,0,0,side*.14);
      box(steel,.16,1.9,.18,side*1.19,4.47,0,0,0,-side*.81);
      lamp(.58,.19,1.82,side*.71,.72,0);
      for(let i=0;i<4;i++)f.part(i===3?gold:graphite,
        new THREE.CylinderGeometry(.28,.3,.14,10),side*2,5.53+i*.22,0);
      lamp(.23,.81,.23,side*2,5.87,0);
    }
    box(white,4.6,.3,.52,0,5.33,0);
    lamp(3.31,.11,.54,0,5.3,0);
    box(graphite,.64,.81,.6,0,5.87,0);
    lamp(.36,.27,.37,0,6.39,0);
    for(let i=0;i<=4;i++){
      const y=1.28+i*.72;
      f.part(i%2?steel:graphite,new THREE.CylinderGeometry(.58,.65,.31,12),0,y,0);
      f.glow(0xffffff,new THREE.CylinderGeometry(.4,.4,.46,12),0,y+.36,0);
    }
    box(gold,2,.31,.71,0,4.77,0);
  }
  function home(f,box,lamp){
    for(const side of [-1,1])for(const end of [-1,1]){
      const x=side*(end<0?5.4:4.68),z=1.35+end*1.05;
      box(steel,.64,.17,1.86,x,.13,z);
      box(orange,.48,.12,1.72,x,.27,z);
      lamp(.3,.1,1.46,x,.37,z);
    }
  }

  function create(points,missionIndex){
    clear();
    if(!points.length)return;
    root=new THREE.Group();
    root.name='Iron Dawn objectives';
    const power=missionIndex===1;
    const deckMap=texture(deck),pad=new THREE.CircleGeometry(6,64);
    deckMap.encoding=THREE.sRGBEncoding;
    const badge=texture(g=>stencil(g,power?'tower':'rescue'));
    const unit=power?rig('Power tower',tower):rig('Rescue snowcat',snowcat);
    for(const [i,target] of points.entries()){
      const extraction=i===2;
      const station=new THREE.Group();
      station.position.set(target.x,0,target.z);
      const material=new THREE.MeshLambertMaterial({map:deckMap,
        emissiveMap:extraction?texture(g=>stencil(g,'home')):badge});
      const floor=new THREE.Mesh(pad,material);
      floor.rotation.x=-TAU/4;
      floor.position.y=.049;
      floor.receiveShadow=true;
      const progress=new THREE.Mesh(new THREE.RingGeometry(5,5.36,120,1,TAU/4),
        new THREE.MeshBasicMaterial({color:ready.clone().multiplyScalar(2)}));
      progress.name='Charge';
      progress.scale.x=-1;
      progress.rotation.x=-TAU/4;
      progress.position.y=.068;
      const model=extraction?rig('Extraction gate',home):unit.clone();
      if(!extraction){
        model.position.z=-4.2;
        if(!power)model.rotation.y=i?-.4:.4;
      }
      const light=model.children.find(c=>c.material.isMeshBasicMaterial);
      if(i===1)light.material=light.material.clone();
      let loop;
      if(power){
        loop=new THREE.Mesh(new THREE.TorusGeometry(1.28,.082,5,24,TAU*.86),
          new THREE.MeshBasicMaterial());
        loop.name='Induction coil';
        loop.rotation.x=TAU/4;
        model.add(loop);
      }
      station.add(floor,progress,model);
      root.add(station);
      nodes.push({target,material,progress,light:light.material,loop,color:power || extraction?ice:amber});
    }
    scene.add(root);
    update(0);
  }
  function update(dt){
    if(!settings.reducedShake && !reducedMotion.matches)clock+=dt;
    for(const {target,material,progress,light,loop,color} of nodes){
      const done=target.progress>=1,live=done || target.active;
      const pulse=live && !done ? .5+.5*Math.sin(clock*4) : 0;
      light.color.copy(done?ready:live?color:off).multiplyScalar(live?1.6+1.2*pulse:.5);
      material.emissive.copy(light.color);
      progress.geometry.setDrawRange(0,Math.round(target.progress*120)*6);
      progress.visible=target.progress>0;
      if(loop){
        loop.position.y=1.05+3.5*target.progress;
        loop.rotation.z=live && !done?clock*3:0;
        loop.material.color.copy(light.color);
      }
    }
  }
  function clear(){
    if(root){root.removeFromParent();disposeObj(root);root=null;}
    for(const map of maps)map.dispose();
    nodes.length=maps.length=0;
    clock=0;
  }
  return {create,update,clear};
})();
