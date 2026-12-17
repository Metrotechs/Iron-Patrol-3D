'use strict';
/* IRON PATROL — props.js */
// All timber shares a single, permanent batch. On impact the same boards
// become flying chips. None of these decorations enter the obstacle list.
const timberProps=[],timberPose=new THREE.Object3D(),timberColor=new THREE.Color();
const timberBatch=new THREE.InstancedMesh(new THREE.BoxGeometry(),
  new THREE.MeshLambertMaterial({map:wearMap}),16*12);
timberBatch.frustumCulled=false;
timberBatch.castShadow=timberBatch.receiveShadow=true;
timberBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(timberBatch);

function rebuildProps(){
  const rand=seededVisuals(state.seed^0x125dc);
  timberProps.length=0;
  timberBatch.count=0;
  function place(x,z,fence,alongZ){
    const hw=fence?(alongZ ? .24 : 2):.75,hd=fence?(alongZ?2:.24):.75;
    if(obstacles.some(o=>Math.abs(x-o.x)<o.hw+hw+.4 && Math.abs(z-o.z)<o.hd+hd+.4))return false;
    if(timberProps.some(p=>Math.abs(x-p.x)<p.hw+hw+1 && Math.abs(z-p.z)<p.hd+hd+1))return false;
    const prop={x,z,hw,hd,fence,boards:[],broken:false};
    timberProps.push(prop);
    function board(dx,y,dz,w,h,d,color,angle=0){
      const i=timberBatch.count++;
      const bx=x+(alongZ?dz:dx),bz=z+(alongZ?-dx:dz);
      const heading=alongZ?Math.PI/2:0;
      timberPose.position.set(bx,0,bz);
      landscape.seat(timberPose,heading,w*.5,d*.5);
      timberPose.position.y+=y;
      timberPose.rotation.y+=angle;
      timberPose.scale.set(w,h,d);
      timberPose.updateMatrix();
      timberBatch.setMatrixAt(i,timberPose.matrix);
      timberBatch.setColorAt(i,timberColor.setHex(color));
      prop.boards.push({i,x:bx,y,z:bz,length:.34+rand()*.52,spin:rand()*14-7,
        speed:2+rand()*3,lift:1.8+rand()*3,yaw:rand()*TAU});
    }
    const edge=rand()<.5?0xe8be7a:0xdba264;
    if(fence){
      // Two low rails with whitewashed tips and short orange reflectors.
      board(0,.38,.1,4,.21,.16,0x8e5835);
      board(0,.86,.1,4,.24,.16,edge);
      for(const side of [-1,1]){
        board(side*1.72,.57,-.09,.27,1.14,.26,0x93592f);
        board(side*1.72,1.19,-.09,.28,.16,.27,0xffedc2);
        board(side*1.37,.86,.1,.35,.25,.17,0xf25b24);
      }
    }else{
      // Recessed panels, corner battens and a diagonal lid brace.
      for(let k=0;k<3;k++)board(0,.21+k*.35,0,1.37,.34,1.37,k===1?0x985734:0xb47542);
      for(const side of [-1,1]){
        for(const end of [-1,1])board(side*.65,.58,end*.65,.2,1.12,.2,edge);
        board(side*.65,1.15,0,.2,.15,1.5,edge);
        board(0,1.15,side*.65,1.1,.15,.2,edge);
      }
      board(0,1.15,0,1.38,.13,.19,edge,Math.PI/4);
    }
    return true;
  }
  // A few boxes on the loading aprons, plus small pockets of timber
  // outside the road loop, centre crossing, rail beds and spawn belt.
  for(const sx of [-1,1])for(const sz of [-1,1]){
    if(state.arena==='depot')place(sx*14.8,sz*9.75,false,sx===sz);
    if(state.arena==='yard')place(sx*6.35,sz*10,false,sx===sz);
    for(let i=0;i<(state.arena==='random'?4:3);i++){
      const alongZ=!!(i%2);
      for(let attempt=0;attempt<32;attempt++){
        const x=sx*(9+rand()*34),z=sz*(9+rand()*34);
        if(!placeClear(x,z,2))continue;
        if(state.arena==='yard' && Math.abs(Math.abs(x)-36)<4)continue;
        if(place(x,z,i<2,alongZ))break;
      }
    }
  }
  timberBatch.instanceMatrix.needsUpdate=timberBatch.instanceColor.needsUpdate=true;
}

function scatterProps(x,z,radius){
  for(const p of timberProps){
    if(p.broken)continue;
    const dx=Math.max(0,Math.abs(x-p.x)-p.hw),dz=Math.max(0,Math.abs(z-p.z)-p.hd);
    if(dx*dx+dz*dz>radius*radius)continue;
    p.broken=true;
    p.age=0;
    for(const b of p.boards){
      const angle=Math.atan2(b.z-z,b.x-x)+Math.sin(b.yaw)*.85;
      b.vx=Math.cos(angle)*b.speed;
      b.vz=Math.sin(angle)*b.speed;
    }
  }
}

function updateProps(dt){
  for(const unit of squad.units)if(unit.alive)scatterProps(unit.pos.x,unit.pos.z,TANK_R);
  for(const e of enemies)if(!e.dead)scatterProps(e.x,e.z,TANK_R*e.scale);
  let changed=false;
  for(const p of timberProps){
    if(!p.broken || p.age>=3)continue;
    p.age+=dt;
    changed=true;
    for(const b of p.boards){
      if(b.y>.11 || b.lift>0){
        b.x+=b.vx*dt;b.z+=b.vz*dt;
        b.lift-=16*dt;
        b.y+=b.lift*dt;
        if(b.y<=.11){
          b.y=.11;
          b.lift=b.lift<-3?-b.lift*.24:0;
          b.vx*=.4;b.vz*=.4;
        }
        b.yaw+=b.spin*dt;
      }
      const size=clamp((3-p.age)*2,.001,1);
      timberPose.position.set(b.x,p.age<3?b.y+landscape.at(b.x,b.z):-5,b.z);
      timberPose.rotation.set(Math.min(1,(b.y-.11)*4)*b.spin*p.age,b.yaw,0);
      timberPose.scale.set(b.length,.1,.13).multiplyScalar(size);
      timberPose.updateMatrix();
      timberBatch.setMatrixAt(b.i,timberPose.matrix);
    }
  }
  if(changed)timberBatch.instanceMatrix.needsUpdate=true;
}
