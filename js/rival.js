'use strict';
// Redwing uses the same ore deposits, footprints, prices and power rules as the
// player's base. Its two simultaneous construction jobs use automatic gantries.
const rival=(()=>{
  const buildings=[];
  const api={active:false,hq:null,buildings,credits:0,capacity:0,demand:0,income:0,
    raids:0,nextRaid:0,get limit(){return SQUAD_LIMIT;},reset,deploy,update,hit,
    get queued(){return buildings.reduce((n,b)=>n+(b.queue?.length || 0),0);}};
  const rebuildAt=new Map();
  let decision=0,expedition=null,produced=0;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const standardPlan=[['plant',1],['factory',1],['sentry',1]];
  const frontlinePlan=[...standardPlan,['plant',2],['factory',2]];
  const count=type=>buildings.filter(b=>b.type===type).length;

  function grid(){
    let power=0;
    for(const b of buildings)if(b.progress===1)power+=Math.max(0,strategy.plans[b.type].power);
    api.capacity=power;
    api.demand=0;
    api.income=api.hq?.alive?hqRate():0;
    for(const b of buildings){
      const load=Math.max(0,-strategy.plans[b.type].power);
      api.demand+=load;
      b.powered=b.progress===1 && load<=power;
      if(b.powered){
        power-=load;
        if(b.type==='extractor')api.income+=extractorRate();
      }
    }
  }
  function place(type,x,z,deposit=null){
    const spec=strategy.plans[type],hq=type==='hq',mesh=baseArt.create(type,rivalArt);
    const b={kind:'rival',type,x,z,hw:spec.size/2,hd:spec.size/2,h:spec.h,
      alive:true,block:true,deposit,pos:new THREE.Vector3(x,0,z),mesh,
      progress:hq?1:0,maxHp:spec.hp,hp:spec.hp*(hq?1:.25),
      powered:hq,known:hq || recon.nearby(x,z),heading:0,cd:.5};
    if(type==='factory')b.queue=[];
    if(deposit){
      deposit.owner=b;
      deposit.mesh.visible=false;
    }
    api.credits-=spec.cost;
    buildings.push(b);
    obstacles.push(b);
    mesh.position.copy(b.pos);
    mesh.visible=b.known;
    rivalArt.decorate(b);
    baseArt.update(mesh,b.progress,b.powered,state.time,false);
    scene.add(mesh);
    scatterProps(x,z,spec.size*.7);
    grid();
    return b;
  }
  function release(b){
    b.alive=false;
    if(b.queue)b.queue.length=0;
    const index=obstacles.indexOf(b);
    if(index!==-1)obstacles.splice(index,1);
    if(b.deposit?.owner===b){
      b.deposit.owner=null;
      b.deposit.mesh.visible=b.deposit.known;
    }
    rivalArt.release(b);
    baseArt.dispose(b.mesh);
  }
  function reset(){
    for(const b of buildings)release(b);
    buildings.length=0;
    expedition=null;
    rebuildAt.clear();
    decision=produced=0;
    Object.assign(api,{active:false,hq:null,credits:0,capacity:0,demand:0,income:0,raids:0,nextRaid:0});
  }
  function hit(b,amount){
    if(!api.active || state.mode!=='play' || state.paused || !b?.alive ||
       !(amount>0) || !buildings.includes(b))return;
    b.hp=Math.max(0,b.hp-amount);
    if(b.hp>0)return;
    if(b.queue?.length)api.credits+=industry.refund(b.queue[0]);
    // Give an attacker a window to occupy the site. Other jobs, including
    // training replacements after a sentry loss, continue in the meantime.
    rebuildAt.set(b.deposit || b.type,state.time+12);
    demolition.capture(b);
    release(b);
    buildings.splice(buildings.indexOf(b),1);
    grid();
    baseArt.destroy(b.x,b.z,b.type);
    sfxExplode(b.x,b.z,1.1);
    state.score+=b===api.hq?1000:100;
    if(b===api.hq)skirmishWin();
    else strategy.notify('Redwing '+strategy.plans[b.type].name+' lost');
  }

  function vacant(x,z,r,deposit=null){
    const overlaps=(p,pad)=>Math.abs(x-p.x)<r+pad && Math.abs(z-p.z)<r+pad;
    return Math.max(Math.abs(x),Math.abs(z))+r<=ARENA-5 && !fronts.reserved(x,z,r) && openPoint(x,z,r+.25) &&
      !strategy.ore.some(o=>o!==deposit && overlaps(o,2)) &&
      !squad.units.some(u=>u.alive && (overlaps(u.pos,TANK_R+3) || u.order && overlaps(u.order,TANK_R))) &&
      !enemies.some(e=>!e.dead && (overlaps(e,TANK_R*e.scale) ||
        e.rivalOrder==='guard' && e.rally && overlaps(e.rally,TANK_R*e.scale))) &&
      !pickups.some(p=>overlaps(p,.6)) && builders.canPlace({x,z,hw:r,hd:r});
  }
  // Starting sites follow the clear north approach shared by all maps.
  // Search nearby cells if terrain or a vehicle blocks the preferred site.
  function locate(type){
    const [cx,dz]={factory:[-12,-4],plant:[12,-8],sentry:[0,12]}[type];
    const homeX=count(type)?-cx:cx;
    const cz=api.hq.z+dz;
    const r=strategy.plans[type].size/2;
    for(let d=0;d<=12;d+=2){
      for(let dx=-d;dx<=d;dx+=2)for(let dz=-d;dz<=d;dz+=2){
        if(Math.max(Math.abs(dx),Math.abs(dz))!==d)continue;
        const x=homeX+dx,z=cz+dz;
        if(vacant(x,z,r))return place(type,x,z);
      }
    }
    return null;
  }
  function planBase(){
    if(buildings.filter(b=>b.progress<1).length>=2)return;
    const mines=buildings.filter(b=>b.type==='extractor').length;
    if(mines<2 && api.credits>=strategy.plans.extractor.cost){
      const site=strategy.ore.find(o=>!o.owner && !(rebuildAt.get(o)>state.time) &&
        (distance(o,api.hq)<=23 ||
        (expedition?.target===o && !expedition.unit.dead && distance(o,expedition.unit)<=20)) && vacant(o.x,o.z,2,o));
      if(site){
        place('extractor',site.x,site.z,site);
        return;
      }
    }
    // A second line on the far side of the base has to pay its own
    // construction and power costs. Keep the standard build order intact.
    for(const [type,amount] of state.large?frontlinePlan:standardPlan){
      if(count(type)>=amount || rebuildAt.get(type)>state.time)continue;
      if(api.credits>=strategy.plans[type].cost)locate(type);
      return;
    }
  }

  function guard(role,point){
    // A fixed strength keeps attrition meaningful regardless of raid count.
    const unit=spawnEnemy(8,role,point);
    unit.rivalOrder='guard';
    unit.rally={x:point.x,z:point.z};
    return unit;
  }
  function deploy(){
    reset();
    api.active=true;
    api.credits=state.large?700:350;
    api.nextRaid=40;
    api.hq=place('hq',0,state.large?-94:-64);
    grid();
    const posts=[[0,6,'heavy'],[-6,8,'standard'],[6,8,'standard']];
    if(state.large)posts.push([-11,13,'standard'],[11,13,'standard'],[0,17,'rival']);
    for(const [x,dz,role] of posts)guard(role,{x,z:api.hq.z+dz});
  }
  function train(){
    const factory=buildings.find(b=>b.type==='factory' && b.powered && !b.queue.length);
    if(!factory || enemies.length+api.queued>=api.limit)return;
    const heavy=(produced+api.queued)%3===2;
    const spec=industry.vehicles[heavy?'guardian':'patrol'];
    if(api.credits<spec.cost)return;
    api.credits-=spec.cost;
    factory.queue.push({role:heavy?'heavy':'standard',spec,progress:0,retry:0});
  }
  function manufacture(b,dt){
    const job=b.queue[0];
    if(!job)return false;
    job.progress=Math.min(1,job.progress+dt/job.spec.seconds);
    if(job.progress<1-1e-8)return true;
    job.progress=1;
    job.retry-=dt;
    if(job.retry>0 || enemies.length>=api.limit)return false;
    job.retry=.5;
    const p=industry.exitPoint(b,TANK_R*(job.role==='heavy'?1.3:1));
    if(!p)return false;
    const unit=guard(job.role,p);
    // Make room at the factory exits for the next patrol. Occupy vacant
    // posts along the approaches without teleporting through terrain.
    if(state.large){
      for(let i=0;i<20;i++){
        const x=5*((i%10)-4.5),z=api.hq.z+19+Math.floor(i/10)*6;
        if(!openPoint(x,z,TANK_R*unit.scale) ||
           enemies.some(e=>e.rivalOrder==='guard' && distance(e.rally,{x,z})<4.5))continue;
        unit.rally={x,z};
        break;
      }
    }
    b.queue.shift();
    produced++;
    return false;
  }
  function dispatch(){
    const guards=enemies.filter(e=>!e.dead && e.rivalOrder==='guard');
    if(expedition && (expedition.unit.dead || expedition.target.owner)){
      expedition.unit.rally=expedition.home;
      expedition=null;
    }
    if(api.nextRaid<=0 && guards.length>=3 && !squad.units.some(u=>u.alive && distance(u.pos,api.hq)<24)){
      // Always leave a garrison. Send real vehicles from the base.
      const reserve=state.large?Math.min(3,Math.floor(guards.length/2)):1;
      const raiders=guards.splice(reserve,Math.min(state.large?8:3,guards.length-reserve));
      for(const e of raiders){
        e.rivalOrder='raid';
        e.target=e.waypoint=null;
        e.routeT=0;
        if(expedition?.unit===e)expedition=null;
      }
      api.nextRaid=state.large?42:30;
      state.wave=++api.raids;
      strategy.notify('Redwing raid · '+raiders.length+' tanks');
    }
    // Escort a second extraction site. Occupying the deposit first or
    // intercepting the escort denies that income.
    if(expedition || !api.raids || guards.length<2 ||
       buildings.filter(b=>b.type==='extractor').length>=2)return;
    const unit=guards.at(-1);
    const targets=strategy.ore.filter(o=>!o.owner && distance(o,api.hq)<66 && distance(o,api.hq)>23)
      .sort((a,b)=>distance(a,api.hq)-distance(b,api.hq));
    for(const target of targets){
      for(const [dx,dz] of [[0,-6],[6,0],[-6,0],[0,6]]){
        const rally={x:target.x+dx,z:target.z+dz};
        if(!openPoint(rally.x,rally.z,TANK_R*unit.scale) || !patrolRoutes.plan(unit,rally,TANK_R*unit.scale))continue;
        expedition={target,unit,home:unit.rally};
        unit.rally=rally;
        return;
      }
    }
  }
  function defend(b,dt){
    b.cd-=dt;
    let nearest=null,range=strategy.plans.sentry.range;
    for(const u of squad.units){
      if(!u.alive)continue;
      const d=distance(b,u.pos);
      if(d<range && !losBlocked(b.x,b.z,u.pos.x,u.pos.z,b)){
        nearest=u.pos;
        range=d;
      }
    }
    if(!nearest)return false;
    b.heading=Math.atan2(nearest.x-b.x,nearest.z-b.z);
    if(b.cd<=0){
      b.cd=.9;
      fireBullet(b.x,b.z,b.heading,33,14,false,{owner:b,role:'sentry',color:0xff6644});
      playEffect('enemy',{x:b.x,z:b.z,volume:.34,rate:1.42});
    }
    return true;
  }
  function update(dt){
    if(!api.active || !api.hq?.alive || !strategy.hq?.alive || state.mode!=='play' || state.paused || !(dt>0))return;
    api.credits+=api.income*dt;
    api.nextRaid=Math.max(0,api.nextRaid-dt);
    decision-=dt;
    if(decision<=0){
      decision=.5;
      planBase();
      train();
      dispatch();
    }
    for(const b of buildings){
      let working=false;
      if(b.progress<1){
        const step=Math.min(1-b.progress,dt/strategy.plans[b.type].seconds);
        b.progress+=step;
        b.hp=Math.min(b.maxHp,b.hp+.75*b.maxHp*step);
        if(b.progress>=1-1e-8){
          b.progress=1;
          b.hp=Math.max(1,Math.round(b.hp));
          grid();
        }
      }else if(b.powered){
        if(b.type==='sentry')working=defend(b,dt);
        else if(b.type==='factory')working=manufacture(b,dt);
        else working=b.type==='extractor';
      }
      if(!b.known && recon.nearby(b.x,b.z))b.known=true;
      b.mesh.visible=b.known;
      baseArt.update(b.mesh,b.progress,b.powered,state.time,working,b.heading);
      rivalArt.update(b,dt);
    }
  }
  return api;
})();
