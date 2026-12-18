'use strict';
// Solo simulation only. Ground units and aircraft share sight and damage
// handlers, but aircraft never occupy pathfinding cells or roster slots.
const airWing=(()=>{
  const types={
    falcon:{name:'Falcon',detail:'Fast recon',cost:65,seconds:5,hp:70,speed:18,sight:42},
    viper:{name:'Viper',detail:'Rockets + guns',cost:110,seconds:8,hp:100,speed:13,sight:26,damage:17},
    titan:{name:'Titan',detail:'Heavy gunship',cost:165,seconds:12,hp:185,speed:8,sight:24,damage:31},
    condor:{name:'Condor',detail:'Deploy Patrol',cost:95,seconds:8,hp:130,speed:11,sight:21},
    scout:{name:'Scout',detail:'Recon drone',cost:40,seconds:4,hp:38,speed:15,sight:35,drone:true},
    strike:{name:'Strike',detail:'Attack drone',cost:75,seconds:6,hp:52,speed:14,sight:23,drone:true,damage:12},
    jammer:{name:'Jammer',detail:'Disrupt raids',cost:60,seconds:5,hp:55,speed:12,sight:22,drone:true}
  };
  const aa={name:'Mobile AA',detail:'Patrol + SAM',cost:125,seconds:11};
  const friends=[],hostiles=[],shots=[],falling=[];
  const api={types,aa,friends,hostiles,shots,falling,active:false,reset,start,step,sees,arm,disarm,
    produce,order,request,limit:6};
  let serial=0,raid=0,scout=null,from=null,next=0,previousWave=0;
  const point=o=>o.pos||o;
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const valid=o=>o && !o.dead && o.alive!==false && o.hp>0;
  const playable=()=>tactics.enabled() && state.mode==='play' && !state.paused;
  const ready=()=>playable() && squad.command;
  const site=(b,k)=>b.type===k && b.powered && b.alive;
  function reset(){
    api.active=false;
    airUI.reset();
    for(const u of squad.units){if(u.aa)disarm(u);delete u.nextAA;}
    for(const f of [...friends,...hostiles,...falling])airArt.remove(f);
    for(const m of shots)airArt.recycle(m.mesh);
    airArt.clear();
    shots.length=friends.length=hostiles.length=falling.length=0;
    scout=from=null;
    serial=raid=0;
  }
  function arm(unit){
    if(unit.aa)return;
    unit.aa=baseArt.create('air-aa');
    unit.turretMesh.add(unit.aa);
  }
  function disarm(unit){baseArt.dispose(unit.aa);unit.aa=null;}
  function spawn(kind,p,red=false){
    const spec=types[kind],list=red?hostiles:friends;
    if(list.length>=api.limit)return;
    const f={kind,spec,id:++serial,x:p.x,z:p.z,y:red?9:2,hp:spec.hp,heading:red?0:Math.PI,
      bank:0,pitch:0,red,visible:!red,cd:1,gun:0,flare:0,mode:'Hold',goal:null,
      home:{x:p.x,z:p.z},expires:state.time+44};
    list.push(f);
    airArt.attach(f);
    return f;
  }
  function start(){
    if(!ready() || api.active)return;
    api.active=true;
    const first=spawn(strategy.active?'falcon':'viper',player.pos);
    first.goal={x:clamp(first.x+8,2-ARENA,ARENA-2),z:clamp(first.z-6,2-ARENA,ARENA-2)};
    arm(player);
    next=state.time+22;
    previousWave=rival.active?rival.raids:state.wave;
    return first;
  }
  function sees(x,z){
    return friends.some(f=>f.hp>0 && (x-f.x)**2+(z-f.z)**2<=f.spec.sight**2);
  }
  function request(id){
    const spec=id==='aa'?aa:Object.hasOwn(types,id)?types[id]:null;
    if(!ready() || !api.active || !strategy.active || !spec)return {reason:'Unavailable'};
    const type=id==='aa'?'factory':spec.drone?'hangar':'helipad';
    const sites=strategy.buildings.filter(b=>b.type===type);
    if(!sites.length)return {reason:'Build '+strategy.plans[type].name};
    const b=sites.find(s=>s.powered && !s.flight && (!s.queue || s.queue.length<3));
    if(!b){
      const busy=sites.find(s=>s.powered);
      return {reason:busy?.flight?types[busy.flight.id].name+' · '+Math.ceil(busy.flight.time)+'s':
        busy?'Queue full':sites.some(s=>s.progress===1)?'Add power':'Building'};
    }
    if(id==='aa'){
      const reason=industry.reason(b,'patrol');
      if(reason)return {reason};
    }else if(friends.length+strategy.buildings.filter(s=>s.flight).length>=api.limit)return {reason:'Wing full'};
    if(strategy.credits<spec.cost)return {reason:'Need '+(spec.cost-Math.floor(strategy.credits))+' ore'};
    return {b,spec};
  }
  function produce(id){
    const {b,spec}=request(id);
    if(!b)return false;
    if(id==='aa')return industry.start(b,'patrol',true);
    strategy.credits-=spec.cost;
    b.flight={id,time:spec.seconds};
    strategy.notify(spec.name+' queued');
    return true;
  }
  function order(f,mode,p){
    if(!ready() || !friends.includes(f) || !valid(f))return false;
    if(mode==='Return'){
      p=strategy.active?strategy.buildings.filter(b=>site(b,'helipad')).sort((a,b)=>gap(f,a)-gap(f,b))[0]:player.pos;
      if(!p){strategy.notify('Power a helipad first');return false;}
      if(strategy.active)p=parking(f,p);
    }
    if(mode==='Drop' && (f.kind!=='condor' || strategy.credits<70 || industry.living()+industry.reserved()>=SQUAD_LIMIT)){
      strategy.notify('Drop needs 70 ore and a squad slot');return false;
    }
    if(!p || !Number.isFinite(p.x+p.z))return false;
    f.goal={x:clamp(p.x,2-ARENA,ARENA-2),z:clamp(p.z,2-ARENA,ARENA-2)};
    f.turn=mode==='Patrol' && gap(f,f.goal)>2?{x:f.x,z:f.z}:null;
    f.mode=mode;
    f.mark=mode==='Strike'?closest(f.goal,enemies,9,o=>valid(o) && o.mesh.visible) ||
      closest(f.goal,rival.buildings,9,o=>valid(o) && o.known):null;
    return true;
  }
  function arrive(f){
    if(f.turn){[f.goal,f.turn]=[f.turn,f.goal];return;}
    if(f.mode==='Drop'){
      const p=industry.exitPoint({x:f.goal.x,z:f.goal.z,hw:0});
      if(p && strategy.credits>=70 && industry.living()+industry.reserved()<SQUAD_LIMIT && reinforceSquad('patrol',p.x,p.z)){
        strategy.credits-=70;
        strategy.notify('Patrol deployed');
      }else strategy.notify('Drop blocked · No ore spent');
    }
    f.goal=null;f.mode='Hold';
  }
  function parking(f,b){
    // Separate hover stations around the pad, all inside its repair radius.
    let best=b,clearance=-1;
    for(let i=0;i<6;i++){
      const x=b.x+5.2*Math.sin(i*TAU/6),z=b.z+5.2*Math.cos(i*TAU/6);
      if(Math.max(Math.abs(x),Math.abs(z))>ARENA-2)continue;
      let d=Infinity;
      for(const other of friends)if(other!==f)d=Math.min(d,gap({x,z},other.goal||other));
      if(d>clearance){best={x,z};clearance=d;}
    }
    return best;
  }
  function fly(f,dt){
    if(f.mark){
      if(valid(f.mark) && f.mark.mesh.visible){
        f.goal.x=f.mark.x;f.goal.z=f.mark.z;
      }else f.mark=null;
    }
    const goal=f.goal,dist=goal?gap(f,goal):0;
    const delta=dist>.1?angDiff(f.heading,Math.atan2(goal.x-f.x,goal.z-f.z)):0;
    f.heading+=clamp(delta,-3.4*dt,3.4*dt);
    const speed=Math.min(dist*2.8,f.spec.speed)*Math.max(.08,Math.cos(delta));
    const t=dist?Math.min(1,speed*dt/dist):0;
    if(goal){
      f.x=lerp(f.x,goal.x,t);f.z=lerp(f.z,goal.z,t);
      if(!f.red && !f.mark && dist<.62)arrive(f);
    }
    f.bank=lerp(f.bank,-clamp(delta,-.43,.43),dt*5);
    f.pitch=lerp(f.pitch,speed*.012,dt*4);
    const altitude=(f.spec.drone?10:7)+(f.id%3)*.79+.24*Math.sin(state.time*2+f.id);
    f.y=lerp(f.y,landscape.at(f.x,f.z)+altitude,Math.min(1,dt*3));
  }
  function missile(p,y,target,damage,red,gun=false){
    if(shots.length>=24)return;
    const mesh=airArt.bolt();
    mesh.material.color.setHex(gun?0xffef92:red?0xff632b:0x83ffff);
    mesh.scale.setScalar(gun?.62:1);
    mesh.position.set(p.x,y,p.z);
    shots.push({mesh,x:p.x,z:p.z,target,damage,red,gun,trail:0,time:3});
    playEffect(gun?'enemy':'rocket',{x:p.x,z:p.z,volume:gun?.22:.53,cooldown:gun?.17:.12});
  }
  function impact(m){
    const o=m.target,p=m.mesh.position;
    if(o.spec){
      if(!m.gun && !o.spec.drone && o.flare<=state.time){
        o.flare=state.time+12;
        airArt.puff(o,9,0xffb452,.72,'spark');return;
      }
      o.hp-=m.damage;
      airArt.puff(p,4,0xffbc42,1,'fire');
    }else if(m.red){
      if(o.kind==='base')strategy.hit(o,m.damage);
      else damagePlayer(m.damage,{x:m.x,z:m.z,kind:'air'},o);
    }else if(rival.buildings.includes(o))rival.hit(o,m.damage);
    else damageEnemy(o,m.damage,m);
  }
  const axis=new THREE.Vector3(0,1,0),dir=new THREE.Vector3();
  function track(dt){
    for(let i=shots.length-1;i>=0 && playable();i--){
      const m=shots[i],o=m.target,p=m.mesh.position;
      if(valid(o) && (m.time-=dt)>0){
        const q=point(o),y=o.spec?o.y:landscape.at(q.x,q.z)+1.1;
        dir.set(q.x-p.x,y-p.y,q.z-p.z);
        const d=dir.length(),step=(m.gun?71:35)*dt;
        if(d>step+.22){
          dir.normalize();m.mesh.quaternion.setFromUnitVectors(axis,dir);
          p.addScaledVector(dir,step);
          if(!m.gun && (m.trail-=dt)<=0){airArt.puff(p,1,0xd9dbcb,.57);m.trail=.065;}
          continue;
        }
        impact(m);
      }
      airArt.recycle(m.mesh);shots.splice(i,1);
    }
  }
  function closest(p,list,r,accept=valid){
    let best=null;
    for(const o of list){
      const d=gap(p,point(o));
      if(d<r && accept(o)){best=o;r=d;}
    }
    return best;
  }
  function defense(o,red,range,damage,delay){
    if(o.nextAA>state.time)return;
    const p=point(o),list=red?friends:hostiles;
    const can=f=>valid(f) && (red || f.visible);
    const target=closest(p,list,range,f=>f.spec.damage && can(f)) || closest(p,list,range,can);
    if(!target)return;
    if(o.type==='sam')o.heading=Math.atan2(target.x-p.x,target.z-p.z);
    missile(p,landscape.at(p.x,p.z)+(o.kind?2.6:1.8),target,damage,red);
    o.nextAA=state.time+delay;
  }
  function engage(f,dt){
    if(!f.spec.damage)return;
    f.cd-=dt;f.gun-=dt;
    if(f.cd>0 && (f.kind!=='viper' || f.gun>0))return;
    const target=f.red?f.victim:
      (f.mark && gap(f,f.mark)<21?f.mark:null) ||
      closest(f,hostiles,21,o=>o.visible && valid(o)) ||
      closest(f,enemies,19,o=>valid(o) && o.mesh.visible) ||
      closest(f,rival.buildings,19,o=>valid(o) && o.known);
    if(!valid(target) || gap(f,point(target))>21)return;
    if(f.cd<=0){
      missile(f,f.y,target,f.red?10:f.spec.damage,f.red);
      f.cd=f.red?2.9:1.8;
    }
    if(f.kind==='viper' && f.gun<=0){
      missile(f,f.y,target,f.red?2:4,f.red,true);
      f.gun=.49;
    }
  }
  function supplies(){
    const sites=strategy.buildings.filter(b=>site(b,'extractor'));
    return sites.find(b=>!strategy.buildings.some(s=>site(s,'sam') && gap(b,s)<31)) ||
      sites[0] || squad.units.find(u=>u.alive && !u.aa) || player;
  }
  function warn(text){
    api.alert=text;api.until=state.time+4;
    playEffect('wave',{volume:.35,rate:1.42});
  }
  function raids(){
    const wave=rival.active?rival.raids:state.wave;
    // Synchronize with a ground offensive when possible. A timer also keeps
    // air pressure on isolated bases during a long skirmish.
    if(wave>previousWave){
      previousWave=wave;
      if(!scout && next-state.time<24)next=state.time;
    }
    if(state.time<next)return;
    if(!scout){
      if(hostiles.length>3){next=state.time+4;return;}
      const target=supplies(),p=point(target);
      from={x:(raid%2?-1:1)*(ARENA-4),z:clamp(p.z-26,-ARENA+4,ARENA-4)};
      scout=spawn('scout',from,true);
      scout.victim=target;
      next=state.time+Math.max(8,gap(from,p)/15+2);
      warn('ENEMY SCOUT  /  '+(from.x>0?'EAST':'WEST'));
      return;
    }
    const jammed=valid(scout) && friends.some(f=>f.kind==='jammer' && gap(f,scout)<31);
    if(valid(scout) && !jammed && valid(scout.victim) && gap(scout,point(scout.victim))<32){
      const f=spawn(++raid%3?'viper':'titan',from,true);
      if(f)f.victim=scout.victim;
      if(raid>1){
        const escort=spawn('strike',{x:from.x,z:Math.min(ARENA-2,from.z+3)},true);
        if(escort)escort.victim=scout.victim;
      }
      warn('AIR RAID  /  '+(scout.victim.type==='extractor'?'ORE SITE':'UNIT '+scout.victim.id));
    }else warn(jammed?'SCOUT JAMMED':'RAID AVERTED');
    scout.retreat=true;scout=null;
    next=state.time+32;
  }
  function updateEnemy(f){
    f.visible=recon.nearby(f.x,f.z) || strategy.buildings.some(b=>site(b,'radar') && gap(f,b)<58);
    if(!valid(f.victim) || state.time>=f.expires)f.retreat=true;
    if(f.retreat){f.goal=f.home;return gap(f,f.home)<1;}
    const p=point(f.victim);
    f.goal={x:p.x+(f.home.x>0?1:-1)*(f.kind==='strike'?8:12),z:p.z};
    f.goal.x=clamp(f.goal.x,2-ARENA,ARENA-2);
    return false;
  }
  function crash(f){
    if(f.red){state.kills++;state.score+=f.spec.drone?60:150;}
    if(!f.visible){airArt.remove(f);return;}
    falling.push(f);
    airArt.puff(f,9,0xff7125,1.9,'fire');
    sfxExplode(f.x,f.z,.65);
  }
  function wrecks(dt){
    for(let i=falling.length-1;i>=0;i--){
      const f=falling[i];
      if(!f.wreck){
        f.bank+=dt*4;f.heading+=dt*3;f.y-=dt*10;
        if(f.y<=landscape.at(f.x,f.z)+.46){
          f.y=landscape.at(f.x,f.z)+.46;
          f.wreck=state.time+7;
          baseArt.destroy(f.x,f.z,'wall');
          sfxExplode(f.x,f.z,.84);
          f.rotor.visible=false;
        }
        airArt.pose(f,dt);
      }else if(state.time>f.wreck){
        falling.splice(i,1);airArt.remove(f);
      }
    }
  }
  function step(dt){
    if(!api.active || !playable() || dt<=0)return;
    raids();
    for(const b of strategy.buildings){
      if(!b.powered)continue;
      if(b.flight && (b.flight.time-=dt)<=0){
        const f=spawn(b.flight.id,b);
        b.flight=null;
        f.goal=parking(f,b);
        strategy.notify(f.spec.name+' airborne');
      }
      if(b.type==='helipad')for(const f of friends){
        if(gap(f,b)<=6)f.hp=Math.min(f.spec.hp,f.hp+dt*10);
      }
    }
    for(const list of [friends,hostiles])for(let i=list.length-1;i>=0;i--){
      const f=list[i];
      if(f.red && updateEnemy(f)){list.splice(i,1);airArt.remove(f);continue;}
      fly(f,dt);
      if(!f.retreat && f.mode!=='Return')engage(f,dt);
      airArt.pose(f,dt);
    }
    for(const b of strategy.buildings)if(site(b,'sam'))defense(b,false,34,36,1.25);
    const hasAA=squad.units.some(v=>v.alive && v.aa);
    for(const u of squad.units)if(u.alive){
      if(!strategy.active && u===player)for(const f of friends)
        if(gap(f,u.pos)<6)f.hp=Math.min(f.spec.hp,f.hp+dt*5);
      if(u.aa)defense(u,false,25,23,1.55);
      else if(!hasAA)defense(u,false,17,9,3);
    }
    for(const b of rival.buildings)if(site(b,'sentry') || b===rival.hq)defense(b,true,26,19,2.2);
    for(const e of enemies)if(!e.dead && e.heavy)defense(e,true,21,15,2.9);
    track(dt);
    for(const list of [friends,hostiles])for(let i=list.length-1;i>=0;i--){
      if(!valid(list[i]))crash(list.splice(i,1)[0]);
    }
    wrecks(dt);
    airUI.refresh();
  }
  return api;
})();
