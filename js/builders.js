'use strict';
// Construction vehicles share the squad's clearance graph. Their stops are
// reserved between rigs, but they never turn into blockers for the player.
const builders=(()=>{
  const units=[];
  const radius=TANK_R;
  const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
  const tip=new THREE.Vector3(),end=new THREE.Vector3();
  let preview=null,revision=-1,priority=null;
  const stride=2*COMMANDER_RADIUS+1;
  const cell=(x,z)=>(Math.round(z)+COMMANDER_RADIUS)*stride+Math.round(x)+COMMANDER_RADIUS;
  let access,queue;

  // Stand three units from an open face. Include points beside corners for
  // tightly packed rows, so a neighbor needn't leave the whole face open.
  function stops(b){
    const spots=[];
    for(const side of [-1,1]){
      const x=b.x+side*(b.hw+3),z=b.z+side*(b.hd+3);
      spots.push({x,z:b.z},{x:b.x,z});
      for(const offset of [-1,1]){
        spots.push({x,z:b.z+offset*b.hd},{x:b.x+offset*b.hw,z},
          {x:b.x+side*(b.hw+2),z:b.z+offset*(b.hd+2)});
      }
    }
    return spots;
  }

  // A moving rig may round into a blocked cell along the edge of a wall.
  function rigCell(u){
    for(const x of [Math.floor(u.x),Math.ceil(u.x)]){
      for(const z of [Math.floor(u.z),Math.ceil(u.z)]){
        const index=cell(x,z);
        if(access[index]!==1)return index;
      }
    }
    return -1;
  }

  // A single flood of the proposed layout checks every project, including
  // repairs on older structures. Avoid rebuilding an A* graph for each
  // cursor movement. Cell size is half of a construction grid step.
  function survey(site){
    access.fill(0);
    function block(o){
      const x0=Math.max(0,Math.ceil(COMMANDER_RADIUS+o.x-o.hw-radius));
      const x1=Math.min(stride,Math.floor(COMMANDER_RADIUS+o.x+o.hw+radius)+1);
      const z0=Math.max(0,Math.ceil(COMMANDER_RADIUS+o.z-o.hd-radius));
      const z1=Math.min(stride,Math.floor(COMMANDER_RADIUS+o.z+o.hd+radius)+1);
      for(let z=z0;z<z1;z++)access.fill(1,z*stride+x0,z*stride+x1);
    }
    // Keep the rim impassable, independent of the wall meshes at the edge.
    for(let i=0;i<stride;i++){
      const row=i*stride;
      if(i<2 || i>=stride-2)access.fill(1,row,row+stride);
      else access[row]=access[row+1]=access[row+stride-2]=access[row+stride-1]=1;
    }
    for(const o of obstacles)if(o.block && o.alive)block(o);
    block(site);
    let count=0;
    function visit(index){
      if(access[index]===0){
        access[index]=2;
        queue[count++]=index;
      }
    }
    visit(rigCell(units[0]));
    for(let i=0;i<count;i++){
      const q=queue[i];
      visit(q+stride);visit(q-stride);visit(q+1);visit(q-1);
    }
    const served=b=>stops(b).some(s=>access[cell(s.x,s.z)]===2);
    return served(site) && strategy.buildings.every(b=>!b.alive || served(b));
  }
  function canPlace(site){
    if(!units.length || units.some(u=>Math.abs(u.x-site.x)<site.hw+radius &&
       Math.abs(u.z-site.z)<site.hd+radius))return false;
    const v=patrolRoutes.version();
    if(!preview || v!==preview.v || site.x!==preview.x || site.z!==preview.z ||
       site.hw!==preview.hw || site.hd!==preview.hd || access[rigCell(units[0])]!==2){
      preview={v,x:site.x,z:site.z,hw:site.hw,hd:site.hd,valid:survey(site)};
    }
    return preview.valid && units.every(u=>access[rigCell(u)]===2);
  }
  function reset(){
    for(const u of units){
      baseArt.dispose(u.mesh);
      scene.remove(u.beam);
      disposeObj(u.beam);
    }
    units.length=0;
    priority=null;
    access=queue=preview=null;
    revision=-1;
  }
  function available(b){
    return stops(b).filter(p=>openPoint(p.x,p.z,radius));
  }
  function deploy(){
    reset();
    access=new Uint8Array(stride*stride);
    queue=new Uint16Array(stride*stride);
    const b=strategy.hq;
    // The landing zone reserves this apron beside HQ on every map.
    for(const side of [-1,1]){
      const p={x:b.x+side*3,z:b.z+b.hd+3};
      const mesh=baseArt.create('builder');
      const beam=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),
        new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
      beam.visible=false;
      mesh.position.set(p.x,0,p.z);
      scene.add(mesh,beam);
      baseArt.update(mesh,1,true,state.time,false,Math.PI);
      units.push({x:p.x,z:p.z,h:Math.PI,home:p,job:null,stop:p,route:[],mesh,beam,spark:0,working:false});
    }
  }

  function route(u,job){
    const b=job || strategy.hq;
    const other=units[0]===u?units[1]:units[0];
    const spots=available(b);
    if(!job && openPoint(u.home.x,u.home.z,radius))spots.push(u.home);
    const cost=p=>distance(job?u:u.home,p)+(other.stop && distance(p,other.stop)<3?300:0)+
      (squad.units.some(t=>t.alive && distance(t.pos,p)<3)?15:0);
    spots.sort((a,b)=>cost(a)-cost(b));
    for(const stop of spots){
      const path=patrolRoutes.plan(u,stop,radius);
      if(!path)continue;
      u.stop=stop;
      u.route=distance(u,stop)<.001?[]:path;
      return true;
    }
    return false;
  }
  function dispatch(){
    const v=patrolRoutes.version();
    const jobs=[];
    for(const b of strategy.buildings)if(b.alive && b.progress<1)jobs.push(b);
    for(const b of strategy.buildings)if(strategy.canRepair(b))jobs.push(b);
    if(priority){
      const i=jobs.indexOf(priority);
      if(i<0)priority=null;
      else if(i>0)jobs.unshift(jobs.splice(i,1)[0]);
    }
    jobs.length=Math.min(jobs.length,units.length);
    // A new build takes priority over repairs. Existing assignments stay
    // with the same rig unless preempted or the map invalidates the route.
    let redock=false;
    for(const u of units){
      if(u.job && !jobs.includes(u.job)){
        u.job=null;
        redock=true;
      }
      if(v!==revision){
        u.route=[];u.stop=null;
        if(u.job && !route(u,u.job))u.job=null;
      }
    }
    revision=v;
    for(const b of jobs){
      if(units.some(u=>u.job===b))continue;
      const free=units.filter(u=>!u.job).sort((a,c)=>distance(a,b)-distance(c,b));
      for(const u of free)if(route(u,b)){u.job=b;break;}
    }
    for(const u of units)if(!u.job && (redock || !u.stop))route(u,null);
  }
  function weld(u,dt){
    const b=u.job,repair=b.progress>=1;
    const color=repair?0x7bff9a:0x61dfff;
    const pulse=.5+.5*Math.sin(27*state.time);
    baseArt.tip(u.mesh,tip);
    const sweep=Math.sin(state.time*4)*.75;
    const x=b.x+clamp(u.x-b.x+sweep,-b.hw,b.hw),z=b.z+clamp(u.z-b.z+sweep,-b.hd,b.hd);
    end.set(x,.6+b.progress*1.45,z);
    const beam=u.beam;
    beam.material.color.setHex(color).multiplyScalar(2+pulse);
    beam.position.copy(tip);
    beam.lookAt(end);
    beam.position.lerp(end,.5);
    beam.scale.set(.14+.08*pulse,.14+.08*pulse,tip.distanceTo(end));
    u.spark-=dt;
    if(u.spark<=0){
      burst(x,z,3,color,1.6,.27,'spark',.54);
      u.spark=.16;
    }
    strategy.work(b,dt);
  }
  function update(dt){
    if(!strategy.active || !strategy.hq?.alive || !units.length)return;
    dispatch();
    for(const u of units){
      const p=u.route[0],face=p || u.job || strategy.hq;
      const target=Math.atan2(face.x-u.x,face.z-u.z);
      const turn=angDiff(u.h,target);
      u.h+=clamp(turn,-dt*6,dt*6);
      if(p){
        const d=distance(u,p);
        const step=Math.min(d,dt*10*Math.max(0,Math.cos(turn)));
        if(step>=d){
          u.x=p.x;u.z=p.z;
          u.route.shift();
        }else{
          u.x+=(p.x-u.x)*step/d;
          u.z+=(p.z-u.z)*step/d;
        }
        u.mesh.position.set(u.x,0,u.z);
      }
      u.working=u.beam.visible=!!u.job && !p && Math.abs(turn)<.22;
      baseArt.update(u.mesh,1,true,state.time,u.working,u.h);
      if(u.working)weld(u,dt);
      if(u.job && u.job.progress===1 && u.job.hp>=u.job.maxHp)u.working=u.beam.visible=false;
    }
  }
  function prioritize(b){
    if(!strategy.active || !b?.alive || (b.progress>=1 && !strategy.canRepair(b)))return;
    priority=b;
    dispatch();
  }
  return {units,deploy,reset,canPlace,update,prioritize};
})();
