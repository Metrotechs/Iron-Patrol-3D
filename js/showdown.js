'use strict';
// Insert a short shot at a real Classic wave boundary. No secondary arena,
// untrusted network poses, gameplay camera edits or simulation ticks.
const showdown=(()=>{
  const layer=document.getElementById('showdown');
  const title=document.getElementById('bossName'),line=document.getElementById('bossLine');
  const detail=document.getElementById('bossHint'),skipButton=document.getElementById('skipBoss');
  const lens=new THREE.PerspectiveCamera(36,1,.1,400);
  const savedTarget=new THREE.Vector3();
  let featured=null,shot=null,landed=null;

  // The live turret goes straight back into the vehicle pool. Bake its
  // visible triangles into one reusable mesh for the throw and landing.
  const finish=vehicleFinish(0xffffff);
  finish.vertexColors=true;
  const debris=new THREE.Mesh(new THREE.BufferGeometry(),finish);
  const inverse=new THREE.Matrix4(),toLocal=new THREE.Matrix4(),point=new THREE.Vector3();
  const tint=new THREE.Color(),pointColor=new THREE.Color();
  debris.name='Thrown turret';debris.visible=false;debris.frustumCulled=false;
  debris.castShadow=debris.receiveShadow=true;
  scene.add(debris);
  function detach(turret,b){
    const geo=debris.geometry;
    if(!geo.attributes.position){
      for(const name of ['position','color','normal','uv']){
        const width=name==='uv'?2:3;
        geo.setAttribute(name,new THREE.BufferAttribute(new Float32Array(width*6144),width)
          .setUsage(THREE.DynamicDrawUsage));
      }
    }
    const {position,color,uv}=geo.attributes;
    let n=0;
    turret.updateWorldMatrix(true,true);
    inverse.copy(turret.matrixWorld).invert();
    turret.traverseVisible(part=>{
      if(!part.isMesh || !part.material.color)return;
      const src=part.geometry.attributes,index=part.geometry.index;
      const length=index?.count ?? src.position.count;
      if(n+length>position.count)return;
      toLocal.multiplyMatrices(inverse,part.matrixWorld);
      for(let i=0;i<length;i++,n++){
        const j=index?index.getX(i):i;
        point.fromBufferAttribute(src.position,j).applyMatrix4(toLocal);
        position.setXYZ(n,point.x,point.y,point.z);
        if(src.uv)uv.copyAt(n,src.uv,j);
        else uv.setXY(n,.5,.5);
        tint.copy(part.material.color);
        if(src.color)tint.multiply(pointColor.fromBufferAttribute(src.color,j));
        color.setXYZ(n,tint.r,tint.g,tint.b);
      }
    });
    geo.setDrawRange(0,n);
    // Luminous strips have no source normals. They cool to lit metal here.
    geo.computeVertexNormals();
    position.needsUpdate=color.needsUpdate=uv.needsUpdate=true;
    debris.visible=!!n;
    // The four turrets have different crowns, antennae and shield heights.
    // Measure the resting pose once so its lowest corner meets the road.
    debris.rotation.set(TAU-.18,b.h+3.7,3.35,'YXZ');
    b.clearance=0;
    for(let i=0;i<n;i++){
      point.fromBufferAttribute(position,i).applyQuaternion(debris.quaternion);
      b.clearance=Math.max(b.clearance,-point.y*b.s);
    }
  }

  // Score a corridor wide enough for the whole orbit, including both
  // ends of the move. Prefer a front quarter. Crane up in a tight corner.
  function chooseAngle(e,down){
    let best=Infinity,angle=e.aimH,lift=0;
    const range=down?14:12;
    const angles=[.72,.39,.98,.12,1.29,1.67,2.06,2.4,2.81];
    for(let i=0;i<angles.length*2;i++){
      const a=e.aimH+(i%2?1:-1)*angles[Math.floor(i/2)];
      const dx=Math.sin(a),dz=Math.cos(a);
      let rise=0;
      for(const o of obstacles){
        if(!o.alive)continue;
        const x=o.x-e.x,z=o.z-e.z;
        if(Math.abs(x)>range+o.hw+2 || Math.abs(z)>range+o.hd+2)continue;
        for(let d=1.6;d<=range;d+=.5){
          const margin=.52+d*.19;
          if(Math.abs(x-d*dx)>o.hw+margin || Math.abs(z-d*dz)>o.hd+margin)continue;
          const h=(o.h||1.5)+(o.kind==='building'?1.12:.54);
          rise=Math.max(rise,(h-1.16)/d);
          break;
        }
      }
      for(const other of [player,...enemies]){
        if(other===e || other.dead)continue;
        const p=other.pos||other,x=p.x-e.x,z=p.z-e.z;
        const d=x*dx+z*dz;
        if(d>1 && d<range && Math.abs(x*dz-z*dx)<1.45+.2*d)rise=Math.max(rise,1.36/d);
      }
      if(Math.max(Math.abs(e.x+dx*range),Math.abs(e.z+dz*range))>ARENA-1)rise=Math.max(rise,.58);
      const cost=rise+i*.026;
      if(cost<best){angle=a;lift=Math.atan(rise);best=cost;}
      if(!rise)break;
    }
    return {angle,lift};
  }
  function enabled(){
    return state.mode==='play' && !state.paused && player.alive && !squad.active && !state.duel &&
      !campaign.active && settings.bossShots && !settings.reducedShake && !reducedMotion.matches;
  }
  function start(e,down,points,wreck){
    const {x,z,boss}=e;
    const {angle,lift}=chooseAngle(e,down);
    shot={actor:down?null:e,down,x,z,wreck,h:e.aimH,s:e.scale,y:landscape.at(x,z),
      age:0,duration:down?1.62:2.1,angle,lift};
    landed=null;debris.visible=false;
    if(down){
      wreck.userData.detached=true;
      detach(e.turret,shot);
    }
    title.textContent=boss.name;
    line.textContent='Wave '+String(state.wave).padStart(2,'0')+'  /  '+(down?'Destroyed':'Boss incoming');
    detail.textContent=down?'+'+points.toLocaleString('en-US')+' points':boss.hint;
    layer.style.setProperty('--boss','#'+boss.accent.toString(16).padStart(6,'0'));
    layer.classList.toggle('defeated',down);
    layer.hidden=false;
    document.body.classList.add('bossShot');
    cameraToast.hidden=true;
    resetPacing();
  }
  function arrive(e){
    if(!enabled())return;
    featured=e;
    start(e,false);
  }
  function defeat(e,points,wreck){
    if(e!==featured)return;
    featured=null;
    if(enabled())start(e,true,points,wreck);
  }
  function skip(){
    if(!shot)return;
    shot=null;debris.visible=false;
    layer.hidden=true;
    document.body.classList.remove('bossShot');
    resetPacing();
  }
  function reset(){
    skip();featured=landed=null;debris.visible=false;
    if(debris.geometry.attributes.position)debris.geometry.dispose();
  }

  function throwTurret(b,t){
    const u=Math.min(1,t/.84),travel=3.96*u;
    const x=b.x+Math.cos(b.angle)*travel,z=b.z-Math.sin(b.angle)*travel;
    const floor=landscape.at(x,z)+b.clearance;
    const y=lerp(b.y+1.84,floor,u)+u*(1-u)*13.8;
    debris.position.set(x,y+.32*Math.sin(Math.PI*clamp((t-.84)/.16,0,1)),z);
    debris.rotation.set(u*TAU-.18*u,b.h+u*3.7,u*3.35,'YXZ');
    debris.scale.setScalar(b.s);
    debris.material.color.setScalar(1-.84*u);
  }
  function settle(){
    if(!landed)return;
    const {wreck,age,y}=landed;
    // A long fight can reuse the oldest wreck slot before it burns out.
    if(!wreck.visible || wreck.userData.age<age){
      landed=null;debris.visible=false;
    }else debris.position.y=y+wreck.position.y*2;
  }
  function frame(dt){
    if(!shot)return false;
    const b=shot;
    if(!enabled() || b.actor?.dead){skip();return false;}
    if((b.age+=dt)>=b.duration){
      skip();
      if(b.down && b.wreck?.visible){
        throwTurret(b,1);
        landed={wreck:b.wreck,y:debris.position.y,age:b.wreck.userData.age};
        debris.visible=true;
      }
      return false;
    }
    const t=b.age/b.duration,ease=1-(1-t)**3;
    const a=b.angle+(b.down?1:-1)*(.38*(t*.46+.54*ease)-.19);
    const tilt=Math.min(1.24,b.lift+(b.down?.135+.11*t:.074+.105*(1-ease)));
    const distance=b.down?10.7+3.15*ease:11.43-1.87*(.54*ease+.46*t);
    const arm=distance*Math.cos(tilt);
    const focusY=b.y+(b.down?1.59+1.01*Math.sin(t*Math.PI):1.32);
    lens.position.set(b.x+Math.sin(a)*arm,focusY+distance*Math.sin(tilt),b.z+Math.cos(a)*arm);
    lens.lookAt(b.x,focusY,b.z);
    const fov=b.down?42:38;
    lens.fov=2*THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(fov/2))*
      Math.max(1,1.62*innerHeight/innerWidth)));
    lens.setViewOffset(innerWidth,innerHeight,-innerWidth*(b.down?.065:.096),0,innerWidth,innerHeight);
    savedTarget.copy(camTarget);
    camTarget.set(b.x,b.y,b.z);
    const turn=b.actor?.turret.rotation.y;
    try{
      if(b.down)throwTurret(b,t);
      else b.actor.turret.rotation.y=turn+.34*(1-ease);
      const step=dt*(b.down?.72:.83);
      updateWeather(step);
      updateParticles(step,true);
      impacts.update(step);
      updateWreckage(step,lens);
      renderView(lens);
    }finally{
      camTarget.copy(savedTarget);
      if(b.actor)b.actor.turret.rotation.y=turn;
    }
    return true;
  }
  skipButton.addEventListener('click',skip);
  document.getElementById('pauseBoss').addEventListener('click',togglePause);
  return {arrive,defeat,frame,settle,reset,skip,get active(){return !!shot;},get subject(){return shot?.actor;}};
})();
