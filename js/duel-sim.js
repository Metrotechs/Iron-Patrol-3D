'use strict';
// Only the host advances a duel. Order ownership comes from the connection,
// never from a field supplied by the other player. Keep the match state
// independent of each player's selection, camera, frame rate and effects.
const duelSim=(()=>{
  const teams=[],ore=[];
  // Most pairs never come within view. Compare squared ranges before
  // running sight checks, especially with two full Frontline armies.
  const distanceSq=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const living=u=>u.hp>0;
  const coord=n=>Number.isFinite(n) && Math.abs(n)<=ARENA;
  const has=(obj,key)=>typeof key==='string' && key.length<=16 && Object.hasOwn(obj,key);
  const round=n=>Math.round(n*1000)/1000;
  const point=p=>({x:round(p.x),z:round(p.z)});
  let time=0,winner=null,siteID=0,shotID=0,jobID=0;

  function stop(){
    for(const team of teams)for(const b of team.buildings)unlink(b);
    teams.length=ore.length=0;
    time=siteID=shotID=jobID=0;
    winner=null;
  }
  function start(){
    stop();
    // Rotate both openings through 180 degrees. These patches are clear
    // even on seeded Random fields and in the Switchyard sidings.
    const base=state.large?94:64;
    for(const side of [0,1]){
      const sign=side?-1:1;
      const team={side,credits:state.large?700:350,capacity:4,income:0,demand:0,kills:0,tech:new Set(),
        buildings:[],units:[],deposits:new Set(),shots:[],hq:null};
      teams.push(team);
      team.hq=build(team,'hq',0,base*sign);
      for(const dz of state.large?[8,13]:[8]){
        for(const dx of [0,-5,5])spawn(team,'patrol',dx*sign,(base-dz)*sign);
      }
      ore.push({x:-8*sign,z:(base+2)*sign});
    }
    // Only accept paired sites with clear footprints on both sides.
    const sites=[[-34,36],[36,30],[60,-20],[0,12]];
    if(state.large)sites.push([90,0],[-90,40],[-48,92],[48,92]);
    for(const [cx,cz] of sites){
      search:for(let d=0;d<=18;d+=2){
        for(let i=-d;i<=d;i+=2)for(let j=-d;j<=d;j+=2){
          if(Math.max(Math.abs(i),Math.abs(j))!==d)continue;
          const x=cx+i,z=cz+j;
          if(Math.max(Math.abs(x),Math.abs(z))>ARENA-8 || Math.hypot(x,z)<7)continue;
          const pair=[{x,z},{x:-x,z:-z}];
          if(!pair.every(p=>!fronts.reserved(p.x,p.z,3.2) && openPoint(p.x,p.z,3.2) && ore.every(o=>distance(o,p)>=12)))continue;
          ore.push(...pair);
          break search;
        }
      }
    }
    for(const t of teams)scout(t);
  }
  function spawn(t,kind,x,z){
    const old=t.units.find(u=>!living(u)),id=old?old.id:t.units.length+1;
    const maxHp=patrolModels[kind].armor+(t.tech.has('armor')?20:0);
    const h=t.side?0:Math.PI;
    t.units[id-1]={id,generation:old?old.generation+1:1,kind,x,z,h,aimH:h,hp:maxHp,maxHp,damagedAt:-Infinity,cd:.5,goal:null,target:null,route:[]};
  }
  function build(t,type,x,z,deposit){
    const plan=strategy.plans[type],hq=type==='hq';
    const b={id:++siteID,type,x,z,hw:plan.size/2,hd:plan.size/2,h:plan.h,
      kind:'duel',block:true,alive:true,heading:0,cd:.5,progress:hq?1:0,hp:plan.hp*(hq?1:.25),
      known:hq,powered:hq,deposit,queue:[]};
    if(deposit)deposit.owner=b;
    t.credits-=plan.cost;
    t.buildings.push(b);
    obstacles.push(b);
    grid(t);
    return b;
  }
  function unlink(b){
    b.alive=false;
    const index=obstacles.indexOf(b);
    if(index!==-1)obstacles.splice(index,1);
    if(b.deposit)b.deposit.owner=null;
  }
  function remove(t,b){
    if(b===t.hq)return;
    for(const job of b.queue)t.credits+=industry.refund(job);
    unlink(b);
    t.buildings.splice(t.buildings.indexOf(b),1);
    grid(t);
  }
  function grid(t){
    let power=0;
    for(const b of t.buildings)if(b.progress===1){
      power+=Math.max(0,strategy.plans[b.type].power);
      if(b.type==='plant' && t.tech.has('grid'))power+=4;
    }
    t.capacity=power;
    t.demand=0;
    t.income=hqRate();
    for(const b of t.buildings){
      const load=Math.max(0,-strategy.plans[b.type].power);
      t.demand+=load;
      b.powered=b.progress===1 && power>=load;
      if(!b.powered)continue;
      power-=load;
      if(b.type==='extractor')t.income+=extractorRate(t.tech.has('refining'));
    }
  }
  function sees(t,p,cover=false){
    for(const u of t.units)if(living(u) && distanceSq(u,p)<=patrolModels[u.kind].sight**2 &&
      (!cover || !losBlocked(u.x,u.z,p.x,p.z)))return true;
    for(const b of t.buildings){
      const range=b.progress<1?6:b===t.hq?27:23;
      if(b.progress>0 && distanceSq(b,p)<=range*range && (!cover || !losBlocked(b.x,b.z,p.x,p.z,b)))return true;
    }
    return false;
  }
  function scout(t){
    for(const o of ore)if(!t.deposits.has(o) && sees(t,o))t.deposits.add(o);
    // Each site has precisely one opponent. Only that opponent can discover it.
    for(const b of teams[1-t.side].buildings)if(!b.known && sees(t,b))b.known=true;
  }
  function place(t,cmd){
    const type=cmd.type;
    if(!has(strategy.plans,type) || type==='hq' || strategy.plans[type].air || !coord(cmd.x) || !coord(cmd.z))return 'Invalid site';
    const spec=strategy.plans[type],hw=spec.size/2;
    let x=Math.round(cmd.x/2)*2,z=Math.round(cmd.z/2)*2,deposit;
    if(t.buildings.length>=strategy.limit)return 'Base limit reached';
    if(type==='extractor'){
      deposit=ore.find(o=>t.deposits.has(o) && distance(o,cmd)<=4);
      if(!deposit)return 'Choose a cyan deposit';
      if(deposit.owner)return 'Deposit in use';
      x=deposit.x;z=deposit.z;
    }
    if(Math.max(Math.abs(x),Math.abs(z))+hw>ARENA-5)return 'Keep inside the perimeter';
    if(!sees(t,{x,z}))return 'Scout this area first';
    const overlaps=(p,r)=>Math.abs(p.x-x)<hw+r && Math.abs(p.z-z)<hw+r;
    if(ore.some(o=>o!==deposit && overlaps(o,2)))return 'Leave ore deposits free';
    if(fronts.reserved(x,z,hw) || !openPoint(x,z,hw))return 'Ground blocked';
    if(teams.some(side=>side.units.some(u=>living(u) &&
      (overlaps(u,TANK_R) || (side===t && u.goal && overlaps(u.goal,TANK_R))))))return 'Keep site clear';
    if(t.credits<spec.cost)return 'Not enough ore';
    build(t,type,x,z,deposit);
    return '';
  }

  function queue(t,b,id){
    if(!industry.facility(b))return 'Choose a facility';
    const catalog=industry.catalog(b);
    if(!has(catalog,id) || (!online.designs && industry.expanded(id)))return 'Unknown project';
    const spec=catalog[id];
    if(!b.powered)return 'Facility offline';
    const missing=industry.requirement(spec,key=>t.tech.has(key));
    if(missing)return 'Needs '+industry.tech[missing].name;
    if(b.type==='factory'){
      if(b.queue.length>=3)return 'Queue full';
      const total=t.buildings.reduce((n,p)=>n+(p.type==='factory'?p.queue.length:0),t.units.filter(living).length);
      if(total>=SQUAD_LIMIT)return 'Squad full';
    }else{
      if(t.tech.has(id))return 'Researched';
      if(b.queue.length)return 'Lab busy';
      if(t.buildings.some(p=>p.type==='lab' && p.queue[0]?.id===id))return 'In progress';
    }
    if(t.credits<spec.cost)return 'Not enough ore';
    b.queue.push({id,spec,token:++jobID,progress:0,retry:0});
    t.credits-=spec.cost;
    return '';
  }
  function exit(t,b){
    const d=b.hw+TANK_R+.55;
    for(const offset of [0,-2.5,2.5]){
      for(const [dx,dz] of [[offset,d],[d,offset],[-d,offset],[offset,-d]]){
        const dir=t.side?1:-1,p={x:b.x+dx*dir,z:b.z+dz*dir};
        if(!openPoint(p.x,p.z,TANK_R+.12) || losBlocked(b.x,b.z,p.x,p.z,b))continue;
        if(ore.some(o=>distance(o,p)<3.6))continue;
        if(!teams.some(side=>side.units.some(u=>living(u) &&
          (distance(u,p)<3 || (u.goal && distance(u.goal,p)<3)))))return p;
      }
    }
    return null;
  }
  function produce(t,b,dt){
    const job=b.queue[0],factory=b.type==='factory';
    const rate=factory && t.tech.has('assembly')?1.5:1;
    job.progress=Math.min(1,job.progress+dt*rate/job.spec.seconds);
    if(job.progress<1-1e-8)return;
    job.progress=1;
    if(factory){
      job.retry-=dt;
      if(job.retry>0)return;
      const p=exit(t,b);
      if(!p){job.retry=.35;return;}
      spawn(t,job.id,p.x,p.z);
    }else{
      t.tech.add(job.id);
      if(job.id==='armor')for(const u of t.units)if(living(u)){u.hp+=20;u.maxHp+=20;}
      grid(t);
    }
    b.queue.shift();
  }
  function economy(t,dt){
    t.credits=Math.min(99999,t.credits+t.income*dt);
    for(const u of t.units)if(living(u))updateMender(u,dt,time);
    let working=0;
    for(const b of t.buildings){
      if(b.progress<1){
        if(++working>2)continue;
        const spec=strategy.plans[b.type];
        const delta=Math.min(1-b.progress,dt*(t.tech.has('assembly')?1.5:1)/spec.seconds);
        b.progress+=delta;
        b.hp=Math.min(spec.hp,b.hp+.75*delta*spec.hp);
        if(b.progress>=1-1e-8){
          b.progress=1;
          b.hp=Math.max(1,Math.round(b.hp));
          grid(t);
        }
      }else if(b.powered && b.queue.length)produce(t,b,dt);
      else if(b.powered && b.type==='repair'){
        for(const u of t.units)if(living(u) && distance(u,b)<=strategy.plans.repair.range)
          u.hp=Math.min(u.maxHp,u.hp+6*dt);
      }
    }
  }
  function halt(u){
    u.goal=u.target=null;
    u.route.length=0;
  }
  // Compute destinations together before changing any vehicle's current
  // order. A blocked route leaves the entire selection on its last order.
  function maneuver(t,cmd){
    if(!Array.isArray(cmd.ids) || !cmd.ids.length || cmd.ids.length>SQUAD_LIMIT)return 'Select units';
    if(cmd.generations!==undefined &&
       (!Array.isArray(cmd.generations) || cmd.generations.length!==cmd.ids.length))return 'Squad changed';
    const units=[];
    for(const id of cmd.ids){
      if(!Number.isInteger(id) || id<1 || id>t.units.length)return 'Unknown unit';
      const u=t.units[id-1];
      if(!living(u) || units.includes(u))return 'Unit unavailable';
      if(cmd.generations && cmd.generations[units.length]!==u.generation)return 'Squad changed';
      units.push(u);
    }
    if(cmd.op==='hold'){units.forEach(halt);return '';}
    let target=null;
    if(cmd.op==='breach'){
      target=Number.isInteger(cmd.target) && fronts.cover[cmd.target];
      if(!target?.alive)return 'Unknown cover';
    }else if(cmd.op==='attack'){
      target=teams[1-t.side].buildings.find(b=>b.id===cmd.target && b.known);
      if(!target)return 'Unknown target';
    }else if(!coord(cmd.x) || !coord(cmd.z) || !['line','column','wedge'].includes(cmd.formation)){
      return 'Invalid destination';
    }
    const dest=target || cmd,n=units.length;
    const dx=dest.x-units.reduce((sum,u)=>sum+u.x,0)/n;
    const dz=dest.z-units.reduce((sum,u)=>sum+u.z,0)/n;
    const a=Math.hypot(dx,dz)>.01?Math.atan2(dx,dz):units[0].h;
    const reserved=t.units.filter(u=>living(u) && !units.includes(u)).map(u=>u.goal || u);
    const slots=[];
    function accept(x,z){
      if(!openPoint(x,z,TANK_R+.06) || reserved.some(p=>Math.hypot(p.x-x,p.z-z)<3.3))return false;
      if(target && losBlocked(x,z,target.x,target.z,target))return false;
      const slot={x,z};
      slots.push(slot);
      reserved.push(slot);
      return true;
    }
    if(target){
      for(let i=0;i<32 && slots.length<n;i++){
        const bearing=a+Math.PI+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/16;
        for(const r of [15,11,19,7]){
          if(accept(target.x+r*Math.sin(bearing),target.z+r*Math.cos(bearing)))break;
        }
      }
    }else{
      // Preserve standard matches' two-unit wedge across client versions.
      const shape=!state.large && n===2 && cmd.formation==='wedge'?'line':cmd.formation;
      for(const {x,z} of formationPattern(n,cmd.x,cmd.z,a,shape)){
        if(accept(x,z))continue;
        seek:for(let r=1;r<=16;r++)for(let j=0;j<16;j++){
          const bearing=a+j*Math.PI/8;
          if(accept(x+r*Math.sin(bearing),z+r*Math.cos(bearing)))break seek;
        }
      }
    }
    // Fill gaps near the perimeter or a defended HQ. One ideal rank can
    // intersect cover, but a large force can still form up a few rows back.
    if(n>6 && slots.length<n){
      for(let r=7;r<=(target?19:25) && slots.length<n;r+=4){
        for(let i=0;i<32 && slots.length<n;i++){
          const bearing=a+Math.PI+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/16;
          accept(dest.x+r*Math.sin(bearing),dest.z+r*Math.cos(bearing));
        }
      }
    }
    if(slots.length<n)return 'No approach';
    const goals=assignSlots(units,slots);
    const version=patrolRoutes.version();
    const routes=units.map((u,i)=>patrolRoutes.plan(u,goals[i]));
    if(routes.some(path=>!path))return 'No route';
    for(const [i,u] of units.entries()){
      u.target=target;
      u.goal=goals[i];
      u.route=routes[i];
      u.version=version;
    }
    return '';
  }
  function drive(u,dt,version,foes){
    if(!u.goal)return;
    if(u.version!==version){
      u.version=version;
      u.route=patrolRoutes.plan(u,u.goal);
      if(!u.route){u.route=[];halt(u);return;}
    }
    const to=u.route[0],d=distance(to,u);
    const turn=angDiff(u.h,Math.atan2(to.x-u.x,to.z-u.z));
    u.h=angDiff(0,u.h+clamp(turn,-4*dt,4*dt)*(fronts.ice(u.x,u.z)?.78:1));
    const step=dt*7.4*patrolModels[u.kind].speed*Math.max(0,Math.cos(turn));
    // Opposing squads can contest the same location without occupying
    // each other. Resume the route once the opponent moves or falls.
    const next=d<=step+.001?to:{x:u.x+(to.x-u.x)*step/d,z:u.z+(to.z-u.z)*step/d};
    if(foes.some(p=>living(p) && distanceSq(p,next)<4*TANK_R*TANK_R))return;
    u.x=next.x;u.z=next.z;
    if(next===to){
      u.route.shift();
      if(!u.route.length)u.goal=null;
    }
  }
  function aim(t,source,dt,hits){
    const post=source.type==='sentry',other=teams[1-t.side];
    source.cd=Math.max(0,source.cd-dt);
    let rangeSq=(post?strategy.plans.sentry.range:20)**2,target=null;
    const clear=p=>!losBlocked(source.x,source.z,p.x,p.z,source,p);
    const primary=source.target;
    if(primary?.alive && distanceSq(primary,source)<rangeSq && clear(primary))target=primary;
    if(!target)for(const group of [other.units,other.buildings]){
      for(const p of group){
        if(!living(p))continue;
        const d=distanceSq(p,source);
        if(d<rangeSq && clear(p)){target=p;rangeSq=d;}
      }
      if(target)break;
    }
    const heading=target?Math.atan2(target.x-source.x,target.z-source.z):source.h;
    if(post){
      if(target)source.heading=heading;
    }else{
      source.aimH=angDiff(0,angLerp(source.aimH,heading,dt*8));
      if(Math.abs(angDiff(source.aimH,heading))>.13)return;
    }
    if(!target || source.cd>0)return;
    source.cd=post ? .9 : .82;
    hits.set(target,(hits.get(target)||0)+(post?14:12));
    const shot={id:++shotID,...point(source),tx:round(target.x),tz:round(target.z)};
    for(const side of teams){
      if(side.shots.length===32)side.shots.shift();
      side.shots.push({...shot,enemy:side!==t});
    }
  }
  // Collect hits for both sides before applying any. Simultaneous last
  // losses result in a draw even when the host issued the first order.
  function volley(dt){
    const hits=new Map();
    fronts.step(time,teams,hits);
    for(const t of teams){
      for(const u of t.units)if(living(u))aim(t,u,dt,hits);
      for(const b of t.buildings)if(b.type==='sentry' && b.powered)aim(t,b,dt,hits);
    }
    if(!hits.size)return;
    // All guns have fired. Break neutral cover before resolving vehicle hits.
    function blast(o,r,power){
      for(const t of teams)for(const u of t.units)if(living(u)){
        const d=distance(o,u);
        if(d<r)hits.set(u,(hits.get(u)||0)+power*(1-.6*d/r));
      }
    }
    for(const [p,amount] of hits)if(p.breakable)fronts.hit(p,amount,blast);
    for(const [p,amount] of hits){
      if(p.breakable)continue;
      p.hp=Math.max(0,p.hp-amount);
      p.damagedAt=time;
    }
    for(const t of teams){
      for(const u of t.units)if(!living(u) && hits.has(u)){
        halt(u);
        teams[1-t.side].kills++;
      }
      for(const b of t.buildings.slice())if(!living(b))remove(t,b);
      if(!living(t.hq) || !t.units.some(living))winner=winner===null?1-t.side:2;
    }
  }
  function order(side,cmd){
    if((side!==0 && side!==1) || !teams[side] || winner!==null)return 'Match over';
    if(!cmd || typeof cmd!=='object' || Array.isArray(cmd))return 'Invalid order';
    const t=teams[side];
    if(cmd.op==='place')return place(t,cmd);
    if(cmd.op==='move'||cmd.op==='attack'||cmd.op==='breach'||cmd.op==='hold')return maneuver(t,cmd);
    if(!Number.isInteger(cmd.site))return 'Invalid order';
    const b=t.buildings.find(p=>p.id===cmd.site);
    if(!b || b===t.hq)return 'Site unavailable';
    if(cmd.op==='start')return queue(t,b,cmd.id);
    if(cmd.op==='cancel' && Number.isInteger(cmd.index)){
      // A new job may have moved into the displayed slot while the order was in flight.
      if(!Number.isSafeInteger(cmd.token) || b.queue[cmd.index]?.token!==cmd.token)return 'Queue changed';
      t.credits+=industry.refund(b.queue.splice(cmd.index,1)[0]);
      return '';
    }
    if(cmd.op==='recycle'){
      t.credits+=strategy.refund(b);
      remove(t,b);
      return '';
    }
    return 'Invalid order';
  }
  function unit(u,own){
    return {id:u.id,generation:u.generation,kind:u.kind,...point(u),h:round(u.h),aimH:round(u.aimH),hp:round(u.hp),
      maxHp:u.maxHp,goal:own && u.goal?point(u.goal):null,
      route:own?u.route.slice(0,24).map(point):[]};
  }
  function site(b,own){
    return {id:b.id,type:b.type,x:b.x,z:b.z,hp:round(b.hp),progress:b.progress,powered:b.powered,
      heading:round(b.heading),queue:own?b.queue.map(j=>({id:j.id,progress:j.progress,token:j.token})):[]};
  }
  function snapshot(side){
    if((side!==0 && side!==1) || !teams[side])return null;
    const t=teams[side],other=teams[1-side];
    return {time:round(time),...(fronts.cover.length?{cover:fronts.snapshot()}:{}),winner,credits:t.credits,capacity:t.capacity,demand:t.demand,
      income:t.income,kills:t.kills,tech:[...t.tech],ore:[...t.deposits].map(point),
      buildings:t.buildings.map(b=>site(b,true)),units:t.units.map(u=>unit(u,true)),
      foes:other.units.filter(u=>living(u) && sees(t,u,true)).map(u=>unit(u,false)),
      sites:other.buildings.filter(b=>b.known).map(b=>site(b,false)),shots:t.shots.splice(0)};
  }
  function step(dt){
    if(!teams.length || winner!==null || !(dt>0) || !Number.isFinite(dt))return;
    dt=Math.min(dt,.25);
    while(dt>1e-8 && winner===null){
      const slice=Math.min(dt,1/30);
      time+=slice;
      dt-=slice;
      for(const t of teams)economy(t,slice);
      const version=patrolRoutes.version();
      for(const t of teams)for(const u of t.units)if(living(u))drive(u,slice,version,teams[1-t.side].units);
      for(const t of teams)scout(t);
      volley(slice);
    }
  }
  return {start,stop,order,step,snapshot,get winner(){return winner;}};
})();
