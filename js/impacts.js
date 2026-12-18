'use strict';
// Permanent marks stay on fixed architecture. A busy battle recycles the
// oldest stamps. Moving units and disposable bases never own wall decals.
const impacts=(()=>{
  const pose=new THREE.Object3D(),tint=new THREE.Color();
  function batch(name,size,geometry,material){
    const mesh=new THREE.InstancedMesh(geometry,material,size);
    mesh.name=name;mesh.count=0;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  function decal(name,capacity,map){
    map.encoding=THREE.sRGBEncoding;
    map.anisotropy=4;
    const mesh=batch(name,capacity,new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
      map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    }));
    mesh.userData.cursor=0;
    return mesh;
  }
  const burns=decal('Shell scars',96,canvasTexture(256,(g,s)=>{
    const rnd=seededVisuals(316);
    // Ragged soot, a chipped metal rim and dark central spall.
    for(let i=0;i<110;i++){
      const a=rnd()*TAU,r=rnd()*92,x=128+Math.cos(a)*r,y=133+Math.sin(a)*r;
      const b=g.createRadialGradient(x,y,0,x,y,17+rnd()*23);
      b.addColorStop(0,'#170f0ae8');b.addColorStop(1,'#231d1900');
      g.fillStyle=b;g.fillRect(x-41,y-41,82,82);
    }
    for(let i=0;i<35;i++){
      const a=rnd()*TAU,r=30+rnd()*82;
      g.strokeStyle=i%5?'#080909d0':'#af958488';g.lineWidth=.8+rnd()*2;
      g.beginPath();g.moveTo(128,135);g.lineTo(128+Math.sin(a)*r,135+Math.cos(a)*r);g.stroke();
    }
    for(const [r,c] of [[45,'#59483c'],[35,'#98785b'],[30,'#171415'],[21,'#06080b']]){
      g.fillStyle=c;g.beginPath();
      for(let i=0;i<27;i++){
        const a=i*TAU/27,w=r*(.65+rnd()*.47);
        g.lineTo(s*.5+w*Math.cos(a),135+w*.85*Math.sin(a));
      }
      g.fill();
    }
  }));
  const panes=decal('Shattered glass',48,canvasTexture(128,(g,s)=>{
    g.fillStyle='#080f14';g.fillRect(0,0,s,s);
    const rnd=seededVisuals(722);
    for(let side=0;side<4;side++){
      for(let x=0;x<s;x+=16){
        g.beginPath();g.moveTo(x,0);g.lineTo(x+8+rnd()*14,rnd()*54);
        g.lineTo(x+16,0);g.fillStyle=rnd()<.42?'#445965':'#1c2e3a';g.fill();
        g.lineWidth=1.8;g.strokeStyle='#a1cbd5';g.stroke();
      }
      g.translate(s,0);g.rotate(Math.PI/2);
    }
  }));
  // Point the narrow end down the trailing -Z axis. A single geometry
  // serves tapered streaks and the thicker, tumbling shards of masonry.
  const flake=new THREE.BoxGeometry(),points=flake.attributes.position;
  for(let i=0;i<points.count;i++){
    const z=points.getZ(i),k=z<0?.21:1;
    points.setXYZ(i,points.getX(i)*k,points.getY(i)*k,z);
  }
  const chip=batch('Impact fragments',180,flake,new THREE.MeshBasicMaterial());
  chip.setColorAt(0,tint);chip.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const pool=Array.from({length:chip.instanceMatrix.count},()=>({life:0}));
  let cursor=0,rnd=seededVisuals(3073);
  const palette={
    metal:[0xffc659,0xffedac,0xff722a],concrete:[0xb9ab95,0x716c63,0x958576],
    dirt:[0x66412e,0x976334,0x996d47],mud:[0x39281d,0x714627,0x543622],
    snow:[0xbdd7de,0xdbeeff,0xa0b8ca],glass:[0x9be4fc,0x76a7b7,0xe8fbff]
  };
  function spray(kind,x,y,z,nx=0,nz=0){
    if((squad.active && !recon.nearby(x,z)) || reducedMotion.matches || settings.reducedShake)return;
    const radial=kind==='ejecta',sparks=radial || kind==='metal',ground=!nx && !nz;
    if(!radial && kind!=='glass' && !ground)ordnance.impact(x,y,z,nx,nz);
    const count=Math.ceil((radial?25:sparks?18:ground?17:8)*qualityLevels[graphics.quality].density);
    for(let i=0;i<count;i++){
      const b=pool[cursor];
      cursor=(cursor+1)%pool.length;
      const angle=rnd()*TAU,spread=radial?7+rnd()*11:(sparks?6:ground?4:2)*rnd(),speed=1+rnd()*(sparks?9:2);
      b.x=x;b.y=y;b.z=z;
      b.dx=Math.sin(angle)*spread+nx*speed;b.dz=Math.cos(angle)*spread+nz*speed;
      b.dy=radial?1+rnd()*11:sparks?rnd()*9-3:rnd()*(ground?6:4)+(ground?2:0);
      b.life=b.duration=sparks?(radial?.29:.17)+rnd()*.27:.52+rnd()*.37;
      b.spin=angle;b.size=sparks?.013+rnd()*.019:.04+rnd()*.068;
      b.tint=palette[radial?'metal':kind][i%3];b.sparks=sparks;b.glass=kind==='glass';
      b.bounced=false;
    }
  }
  function update(dt){
    chip.count=0;
    for(const b of pool){
      if(b.life<=0 || (b.life-=dt)<=0)continue;
      b.dy-=18*dt;b.x+=b.dx*dt;b.y+=b.dy*dt;b.z+=b.dz*dt;
      if(b.y<.09){
        if(b.sparks && b.bounced){b.life=0;continue;}
        b.bounced=true;
        b.y=.09;b.dy*=-.28;b.dx*=.67;b.dz*=.67;
      }
      pose.position.set(b.x,b.y+landscape.at(b.x,b.z),b.z);
      const r=b.size*Math.min(1,b.life*8);
      if(b.sparks){
        pose.rotation.set(-Math.atan2(b.dy,Math.hypot(b.dx,b.dz)),Math.atan2(b.dx,b.dz),0,'YXZ');
        const length=Math.hypot(b.dx,b.dy,b.dz)*.041*Math.min(1,b.life*7);
        pose.scale.set(r,r,length);
      }else{
        pose.rotation.set(b.spin+b.life*9,b.spin*2,b.life*6);
        pose.scale.set(r,r*(b.glass?.12:.75),r*(b.glass?1.72:1.37));
      }
      pose.updateMatrix();chip.setMatrixAt(chip.count,pose.matrix);
      tint.setHex(b.tint);
      if(b.sparks){
        const heat=b.life/b.duration;
        tint.multiplyScalar(1.12+heat*2);
        tint.g*=heat;tint.b*=heat*heat;
      }
      chip.setColorAt(chip.count++,tint);
    }
    if(chip.count)chip.instanceMatrix.needsUpdate=chip.instanceColor.needsUpdate=true;
  }
  function stamp(batch,x,y,z,width,height,yaw,roof=false){
    const i=batch.userData.cursor;
    pose.position.set(x,y,z);
    pose.rotation.set(roof?-Math.PI/2:0,yaw,batch===burns?rnd()*TAU:0,'YXZ');
    pose.scale.set(width,height,1);pose.updateMatrix();
    batch.setMatrixAt(i,pose.matrix);batch.instanceMatrix.needsUpdate=true;
    batch.count=Math.min(batch.count+1,batch.instanceMatrix.count);
    batch.userData.cursor=(i+1)%batch.instanceMatrix.count;
  }
  function strike(o,x,z,blast=false,shot=null){
    if(squad.active && !recon.nearby(x,z))return;
    const dx=x-o.x,dz=z-o.z;
    const side=Math.abs(dx)-o.hw>Math.abs(dz)-o.hd;
    const nx=side?Math.sign(dx)||1:0,nz=side?0:Math.sign(dz)||1;
    const depot=o.kind==='building' && state.arena==='depot' && !o.sector;
    const wagon=o.kind==='freight',steel=o.metal||depot||wagon||o.kind==='base'||o.kind==='rival';
    if(shot && steel)tracers.glance(shot,nx,nz);
    if(!blast)spray(steel?'metal':'concrete',x+nx*.14,1,z+nz*.14,nx,nz);
    if(o.breakable || !['building','wall','freight'].includes(o.kind) || o.sector)return;
    const yaw=Math.atan2(nx,nz);
    const span=(side?o.hd:o.hw)-(wagon?(side?.6:.1):0);
    const size=blast?1.93:.83+rnd()*.52;
    const along=clamp(side?dz:dx,size*.51-span,span-size*.51);
    const edge=(side?o.hw:o.hd)-(wagon?(side?.1:.6):0)+.012;
    const px=o.x+nx*edge+(side?0:along),pz=o.z+nz*edge+(side?along:0);
    stamp(burns,px,wagon?1.62:blast?1.15:.84+rnd()*.39,pz,size,size*.87,yaw);
    if(blast && o.kind==='building'){
      const h=depot?3.37:o.h+.256;
      stamp(burns,px-nx*1.11,h,pz-nz*1.11,1.75,1.75,yaw,true);
    }
    if(depot && side){
      // The three rolling doors each have a row of five small panes.
      const bay=Math.round(along/6.076)*6.076;
      const slot=Math.round((along-bay)/.53125);
      if(Math.abs(slot)<=2){
        const windowZ=bay+slot*.53125;
        stamp(panes,px,1.58,windowZ,.41,.157,yaw);
        spray('glass',px+nx*.14,1.58,windowZ,nx,0);
      }
    }else if(o.kind==='building' && state.arena==='random' && nz===1){
      const paneX=o.x+clamp(Math.round(dx/(o.hw*.54)),-1,1)*o.hw*.54;
      stamp(panes,paneX,o.h*.64,pz+.026,o.hw*.35,.38,0);
      spray('glass',paneX,o.h*.64,pz+.15,0,1);
    }
  }
  function blast(x,z,radius){
    if(squad.active && !recon.nearby(x,z))return;
    const surface=trailSurface(x,z);
    spray(surface==='pavement'?'concrete':surface,x,.18,z);
    for(const o of obstacles){
      if(!o.alive || !o.block || o.sector || (o.kind!=='building' && o.kind!=='freight'))continue;
      const dx=Math.max(0,Math.abs(x-o.x)-o.hw),dz=Math.max(0,Math.abs(z-o.z)-o.hd);
      if(dx*dx+dz*dz<radius*radius)strike(o,x,z,true);
    }
  }
  function clear(){
    for(const mesh of [burns,panes,chip])mesh.count=mesh.userData.cursor=0;
    for(const b of pool)b.life=0;
    cursor=0;rnd=seededVisuals(3073);
  }
  return {spray,strike,blast,update,clear};
})();
