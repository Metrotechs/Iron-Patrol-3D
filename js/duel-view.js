'use strict';
// Both browsers draw a side-specific view of the host's match. Objects in
// these arrays belong to the renderer, never to the simulation.
const duelView=(()=>{
  const traces=[];
  const kinds=patrolModels;
  const listed=(obj,id)=>typeof id==='string' && Object.hasOwn(obj,id);
  const project=(obj,id)=>listed(obj,id) && (online.designs || !industry.expanded(id));
  const techLimit=Object.keys(industry.tech).length;
  const finite=n=>Number.isFinite(n) && Math.abs(n)<=1e7;
  const point=p=>p && finite(p.x) && finite(p.z) && Math.max(Math.abs(p.x),Math.abs(p.z))<=ARENA;
  const validId=id=>Number.isSafeInteger(id) && id>0;
  const list=(a,n,check)=>Array.isArray(a) && a.length<=n && a.every(check);
  const distinct=a=>new Set(a.map(x=>x.id)).size===a.length;
  function vehicle(u){
    return point(u) && validId(u.id) && validId(u.generation) && u.id<=SQUAD_LIMIT && project(kinds,u.kind) &&
      finite(u.h) && finite(u.aimH) && finite(u.hp) && finite(u.maxHp) && u.maxHp>0 &&
      (u.goal===null || point(u.goal)) && list(u.route,24,point);
  }
  function structure(b){
    return point(b) && validId(b.id) && listed(strategy.plans,b.type) && finite(b.hp) &&
      finite(b.progress) && b.progress>=0 && b.progress<=1 && finite(b.heading) &&
      typeof b.powered==='boolean' && list(b.queue,industry.facility(b)?3:0,j=>
        j && validId(j.token) && project(industry.catalog(b),j.id) && finite(j.progress) && j.progress>=0 && j.progress<=1);
  }
  function valid(s){
    return s && fronts.valid(s.cover,s.time) && [s.time,s.credits,s.capacity,s.demand,s.income,s.kills].every(finite) &&
      [null,0,1,2].includes(s.winner) && list(s.tech,techLimit,id=>project(industry.tech,id)) &&
      new Set(s.tech).size===s.tech.length &&
      list(s.ore,state.large?18:10,point) && strategy.ore.every(o=>s.ore.some(p=>p.x===o.x && p.z===o.z)) &&
      list(s.units,SQUAD_LIMIT,vehicle) && s.units.length>=(state.large?6:3) &&
      s.units.every((u,i)=>u.id===i+1) && list(s.foes,SQUAD_LIMIT,vehicle) && distinct(s.foes) &&
      [s.buildings,s.sites].every(a=>list(a,strategy.limit,structure) &&
        a.filter(b=>b.type==='hq').length===1) && distinct([...s.buildings,...s.sites]) &&
      list(s.shots,32,f=>point(f) && typeof f.enemy==='boolean' && finite(f.tx) && finite(f.tz) &&
        Math.max(Math.abs(f.tx),Math.abs(f.tz))<=ARENA);
  }
  function structures(items,side,enemy){
    const arr=side.buildings;
    for(let i=arr.length-1;i>=0;i--){
      const b=arr[i];
      if(items.some(item=>item.id===b.id && item.type===b.type))continue;
      b.alive=false;
      if(recon.nearby(b.x,b.z))demolition.capture(b);
      if(enemy)rivalArt.release(b);
      baseArt.dispose(b.mesh);
      arr.splice(i,1);
      strategy.revision++;
      if(recon.nearby(b.x,b.z))baseArt.destroy(b.x,b.z,b.type);
    }
    for(const item of items){
      let b=arr.find(o=>o.id===item.id);
      const {id,type,x,z,hp,progress,powered,heading}=item;
      if(!b){
        const plan=strategy.plans[type],mesh=baseArt.create(type,enemy?rivalArt:undefined);
        b={id,type,x,z,mesh,hw:plan.size/2,hd:plan.size/2,h:plan.h,maxHp:plan.hp,
          kind:enemy?'rival':'base',alive:true,known:true,pos:new THREE.Vector3(x,0,z),damagedAt:-Infinity};
        mesh.position.copy(b.pos);
        if(enemy)rivalArt.decorate(b);
        if(type==='hq')side.hq=b;
        arr.push(b);
        scene.add(mesh);
        scatterProps(x,z,plan.size*.7);
        strategy.revision++;
      }
      if(hp<b.hp){
        if(!enemy && type==='hq' && state.time-b.damagedAt>2)strategy.notify('HQ under attack');
        b.damagedAt=state.time;
      }
      if(!enemy && type!=='hq' && progress===1 && b.progress<1){
        strategy.notify(strategy.plans[type].name+(powered?' ready':' needs power'));
        sfxPickup();
      }
      if(progress!==b.progress && (progress===1 || !b.progress))strategy.revision++;
      Object.assign(b,{hp,progress,powered,heading,alive:hp>0});
      b.queue=item.queue.map(j=>({id:j.id,token:j.token,progress:j.progress,spec:industry.catalog(b)[j.id]}));
    }
  }
  function roster(units,initial){
    let changed=initial;
    for(const row of units){
      let u=squad.units[row.id-1];
      // A factory can reuse a slot between two consecutive frames.
      if(!u || (u.remote && u.remote.generation!==row.generation) ||
         (row.hp>0 && (!u.alive || u.modelType!==row.kind))){
        if(u){
          squad.selected.delete(u);
          releaseUnit(u);
        }
        u=createPatrolUnit(row.id,row.x,row.z,row.kind);
        spawnPlayer(u);
        fitPatrolModel(u);
        squad.units[row.id-1]=u;
        if(!initial){
          strategy.notify(kinds[row.kind].name+' · Unit '+row.id);
          sfxPickup();
        }
        changed=true;
      }
      if(initial || !u.remote){
        u.pos.set(row.x,0,row.z);
        u.h=row.h;u.aimH=row.aimH;
        for(const part of u.mesh.children)if(part.userData.isMarker)part.visible=false;
      }
      if(u.alive && row.hp<=0){
        squad.selected.delete(u);
        ordnance.ignite(row.x,row.z,1);
        battlefieldWear.crater(row.x,row.z,1);
        leaveWreck({x:row.x,z:row.z,h:row.h,scale:1});
        sfxExplode(row.x,row.z,1);
        changed=true;
      }else if(row.hp<u.hp && u===player)hurtFlash();
      u.hp=row.hp;u.maxHp=row.maxHp;u.alive=u.mesh.visible=row.hp>0;
      u.remote=row;
      u.order=row.goal?{x:row.goal.x,z:row.goal.z,route:row.route}:null;
    }
    if(initial)for(const u of squad.units)if(u.alive)squad.selected.add(u);
    if(!player.alive || !squad.units.includes(player)){
      player=squad.selected.values().next().value || squad.units.find(u=>u.alive) || squad.units[0];
      if(player.alive)squad.selected.add(player);
      changed=true;
    }
    if(changed)syncTouchControls();
  }
  function opponents(foes){
    for(let i=enemies.length-1;i>=0;i--){
      const e=enemies[i];
      if(!foes.some(row=>row.id===e.id && row.kind===e.modelType && row.generation===e.remote.generation)){
        recycleEnemyModel(e);
        enemies.splice(i,1);
      }
    }
    for(const row of foes){
      let e=enemies.find(unit=>unit.id===row.id);
      if(!e){
        const hull=kinds[row.kind].hull || row.kind;
        e=spawnEnemy(1,hull==='guardian'?'heavy':'standard',row);
        e.id=row.id;e.modelType=row.kind;e.h=row.h;e.aimH=row.aimH;
        fitRivalModel(e);
        e.scale=hull==='guardian'?1.1:hull==='scout'?.87:1;
        e.mesh.scale.setScalar(e.scale);
        e.mesh.visible=true;
      }
      e.remote=row;e.hp=row.hp;e.maxHp=row.maxHp;
    }
  }
  function apply(s,initial=false){
    if(!valid(s) || (!initial && s.time<state.time))throw new Error('Invalid match update');
    state.time=s.time;state.kills=s.kills;
    fronts.sync(s.cover,s.time);
    if(initial){
      squad.active=squad.command=rival.active=true;
      squad.formation='line';
      squad.selected.clear();
      leadUnit.remote=null;
    }
    for(const k of ['credits','capacity','demand','income'])strategy[k]=s[k];
    industry.syncResearch(s.tech);
    structures(s.buildings,strategy,false);
    structures(s.sites,rival,true);
    for(const {x,z} of s.ore){
      let o=strategy.ore.find(node=>node.x===x && node.z===z);
      if(!o){
        o={x,z,mesh:baseArt.create('ore'),known:true};
        strategy.ore.push(o);
        o.mesh.position.set(x,0,z);
        scene.add(o.mesh);
      }
      o.owner=strategy.buildings.find(b=>b.x===x && b.z===z) || rival.buildings.find(b=>b.x===x && b.z===z);
      o.mesh.visible=!o.owner;
    }
    roster(s.units,initial);
    opponents(s.foes);
    for(const shot of s.shots){
      if(traces.length>=96)break;
      const {x,z,tx,tz,enemy}=shot;
      traces.push({x,z,tx,tz,enemy,life:.16});
      battleWear.remoteShot(shot);
      muzzleFlash(x,z,Math.atan2(tx-x,tz-z));
      burst(tx,tz,4,0xffda80,3,.25,'spark',.5);
      playEffect('enemy',{x,z,volume:enemy?.35:.5,cooldown:.07});
    }
    if(initial){
      const hq=strategy.hq;
      el.cross.style.display='none';
      const near=hq.z-Math.sign(hq.z)*(state.large?8:6);
      centerCommand(hq.x,near,touchMode?49:47);
      updateCommandCamera(0,true);
      frame(0);
      updateHUD();
    }
  }
  function frame(dt){
    const a=1-Math.exp(-25*dt);
    for(const arr of [strategy.buildings,rival.buildings]){
      for(const b of arr){
        baseArt.update(b.mesh,b.progress,b.powered,state.time,b.queue.length>0 || b.type==='extractor',b.heading);
        if(arr===rival.buildings)rivalArt.update(b,dt);
      }
    }
    for(const o of strategy.ore)if(o.mesh.visible)baseArt.update(o.mesh,1,true,state.time,false,0);
    for(const u of squad.units){
      if(!u.alive)continue;
      const r=u.remote,p=u.pos;
      u.vel.set((r.x-p.x)*a,0,(r.z-p.z)*a);
      p.add(u.vel);
      if(dt)u.vel.multiplyScalar(1/dt);
      u.groundSpeed=u.vel.length();
      u.h=angLerp(u.h,r.h,a);u.aimH=angLerp(u.aimH,r.aimH,a);
      syncVehicle(u,dt);
    }
    for(const e of enemies){
      const r=e.remote;
      e.x=lerp(e.x,r.x,a);e.z=lerp(e.z,r.z,a);
      e.h=angLerp(e.h,r.h,a);e.aimH=angLerp(e.aimH,r.aimH,a);
      e.mesh.rotation.y=e.h;e.turret.rotation.y=e.aimH-e.h;
      e.mesh.position.set(e.x,0,e.z);
    }
    for(let i=traces.length-1;i>=0;i--)if((traces[i].life-=dt)<=0)traces.splice(i,1);
    updateSoundscape(dt);
  }
  function draw(g){
    g.save();
    for(const e of enemies){
      if(!e.mesh.visible || !projectContact(e.x,2.7*e.scale,e.z))continue;
      const x=Math.round((1+screenPos.x)*innerWidth/2)-13;
      const y=Math.round((1-screenPos.y)*innerHeight/2)-12;
      g.fillStyle='#160b0adb';g.fillRect(x-2,y-2,30,8);
      g.fillStyle='#ff735c';g.fillRect(x,y,26*clamp(e.hp/e.maxHp,0,1),4);
    }
    if(!tracers.enabled())for(const shot of traces){
      if(!projectContact(shot.x,1,shot.z))continue;
      const x=(1+screenPos.x)*innerWidth/2,y=(1-screenPos.y)*innerHeight/2;
      if(!projectContact(shot.tx,1,shot.tz))continue;
      g.globalAlpha=Math.min(1,shot.life*9);
      g.strokeStyle=shot.enemy?'#ff9370':'#dcff91';
      g.lineWidth=2;
      g.beginPath();g.moveTo(x,y);
      g.lineTo((1+screenPos.x)*innerWidth/2,(1-screenPos.y)*innerHeight/2);
      g.stroke();
    }
    g.restore();
  }
  function clear(){
    traces.length=0;
    leadUnit.remote=null;
    duelSim.stop();
  }
  return {apply,frame,draw,clear,get shots(){return traces;}};
})();
