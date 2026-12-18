'use strict';
// Everything spent or produced belongs to this run. A small income from HQ
// allows recovery even after the last extractor is lost.
function hqRate(){return state.large?2:1;}
function extractorRate(refined=false){
  return (state.large?3:2)*(refined?3:2);
}
const strategy=(()=>{
  const plans={
    hq:       {name:'HQ',       size:8,h:6, cost:0,  power: 4,hp:540,seconds:0},
    extractor:{name:'Extractor',size:4,h:4, cost:80, power:-2,hp:130,seconds:5},
    plant:    {name:'Plant',    size:6,h:5, cost:95, power: 8,hp:180,seconds:6},
    sentry:   {name:'Sentry',   size:4,h:4, cost:110,power:-3,hp:160,seconds:5,range:19},
    repair:   {name:'Repair',   size:6,h:4, cost:100,power:-3,hp:175,seconds:6,range:10},
    factory:  {name:'Factory',  size:6,h:4.5,cost:105,power:-3,hp:200,seconds:7},
    lab:      {name:'Lab',      size:6,h:4.5,cost:85, power:-2,hp:155,seconds:6},
    helipad:  {name:'Helipad',size:6,h:1,cost:95,power:-2,hp:180,seconds:5,range:6,air:true},
    hangar:   {name:'Drone bay',size:6,h:4,cost:80,power:-2,hp:150,seconds:5,air:true},
    radar:    {name:'Radar',size:4,h:5,cost:70,power:-1,hp:120,seconds:4,range:58,air:true},
    sam:      {name:'SAM',size:4,h:4,cost:100,power:-2,hp:160,seconds:5,range:34,air:true},
    wall:     {name:'Wall',     size:2,h:2, cost:12, power: 0,hp:130,seconds:1.2}
  };
  const buildings=[],ore=[];
  const api={active:false,plans,buildings,ore,hq:null,credits:0,capacity:0,demand:0,income:0,
    revision:0,limit:36,refreshGrid:grid,deploy,reset,update,check,place,work,canRepair,hit,recycle,notify,refund};
  function notify(text){
    api.notice=text;
    api.noticeUntil=state.time+2.8;
  }
  function reset(active=false){
    if(api.active){
      baseUI.close();
      builders.reset();
      for(const b of [...buildings,...ore])baseArt.dispose(b.mesh);
    }
    industry.reset();
    buildings.length=ore.length=0;
    Object.assign(api,{active,hq:null,credits:state.large?700:350,capacity:0,demand:0,income:0,notice:'',noticeUntil:0});
    api.revision++;
    document.body.classList.toggle('strategy',active);
  }
  function grid(){
    let available=campaign.loadout.power,demand=0,income=hqRate();
    for(const b of buildings){
      if(b.progress<1)continue;
      available+=Math.max(0,plans[b.type].power);
      if(b.type==='plant' && industry.has('grid'))available+=4;
    }
    api.capacity=available;
    // Allocate whole loads in completion-independent placement order.
    for(const b of buildings){
      const use=Math.max(0,-plans[b.type].power);
      demand+=use;
      b.powered=b.progress===1 && available>=use;
      if(b.powered){
        available-=use;
        if(b.type==='extractor')income+=extractorRate(industry.has('refining'));
      }
    }
    api.income=income;
    api.demand=demand;
  }
  function create(type,x,z,deposit=null){
    const spec=plans[type],hq=type==='hq';
    const mesh=baseArt.create(type);
    const b={x,z,hw:spec.size/2,hd:spec.size/2,h:spec.h,kind:'base',type,
      pos:new THREE.Vector3(x,0,z),mesh,block:true,alive:true,maxHp:spec.hp,
      hp:hq?spec.hp:spec.hp*.25,progress:hq?1:0,deposit,heading:0,cd:0,
      powered:hq,damagedAt:-Infinity};
    if(industry.facility(b))b.queue=[];
    if(deposit){deposit.owner=b;deposit.mesh.visible=false;}
    mesh.position.copy(b.pos);
    scene.add(mesh);
    scatterProps(x,z,spec.size*.7);
    obstacles.push(b);
    buildings.push(b);
    baseArt.update(mesh,b.progress,b.powered,state.time,false,0);
    grid();api.revision++;
    return b;
  }
  function deploy(){
    const south=state.large && (campaign.dawn || skirmishChosen());
    api.hq=create('hq',0,south?94:12);
    // The first deposit is in the starting lane. Other deposits are anchored
    // in different sectors, with a deterministic search around blocked sites.
    const sites=[[0,-12],[14,16],[-32,32],[36,-34],[-52,-46],[52,52],[-10,62],[8,-62]];
    if(state.large){
      if(south)sites.unshift([-8,96]);
      else sites.push([-8,96]);
      sites.push([8,-96],[-90,0],[90,0],[-48,92],[48,-92],[48,92],[-48,-92],[-90,-40],[90,40]);
    }
    for(const [cx,cz] of sites){
      search:for(let r=0;r<=18;r+=2){
        for(let i=-r;i<=r;i+=2)for(let j=-r;j<=r;j+=2){
          if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
          const x=cx+i,z=cz+j;
          if((state.large && Math.max(Math.abs(x),Math.abs(z))>ARENA-8) || fronts.reserved(x,z,3.2) || !openPoint(x,z,3.2) || ore.some(o=>Math.hypot(o.x-x,o.z-z)<12))continue;
          const mesh=baseArt.create('ore');
          mesh.position.set(x,0,z);
          mesh.visible=false;
          scene.add(mesh);
          scatterProps(x,z,2.5);
          ore.push({x,z,mesh,owner:null,known:recon.nearby(x,z)});
          break search;
        }
      }
    }
    builders.deploy();
    baseUI.sync(true);
    centerCommand(0,api.hq.z-7,state.large?55:touchMode?49:47);
    updateCommandCamera(0,true);
    update(0);
  }
  function check(type,px,pz){
    const spec=plans[type];
    let x=Math.round(px/2)*2,z=Math.round(pz/2)*2;
    const bad=reason=>({x,z,reason});
    if(!api.active || !api.hq?.alive || !Object.hasOwn(plans,type) || type==='hq' || (spec.air && !airWing.active) ||
      !Number.isFinite(x) || !Number.isFinite(z))return bad('Select a plan');
    let deposit=null;
    if(type==='extractor'){
      deposit=ore.find(o=>o.known && Math.hypot(px-o.x,pz-o.z)<=4);
      if(!deposit)return bad('Choose a cyan deposit');
      x=deposit.x;z=deposit.z;
      if(deposit.owner)return bad('Deposit in use');
    }
    const hw=spec.size/2;
    if(buildings.length>=api.limit)return bad('Base limit reached');
    if(Math.max(Math.abs(x),Math.abs(z))+hw>ARENA-5)return bad('Keep inside the perimeter');
    if(!recon.nearby(x,z))return bad('Scout this area first');
    if(ore.some(o=>o!==deposit && Math.abs(o.x-x)<hw+2 && Math.abs(o.z-z)<hw+2))return bad('Reserve ore for extractors');
    if(campaign.dawn && campaign.relays.some(p=>Math.hypot(Math.max(0,Math.abs(p.x-x)-hw),
      Math.max(0,Math.abs(p.z-z)-hw))<6))return bad('Keep tower clear');
    if(fronts.reserved(x,z,hw) || !openPoint(x,z,hw))return bad('Ground blocked');
    const overlaps=(p,r)=>Math.abs(p.x-x)<hw+r && Math.abs(p.z-z)<hw+r;
    if(squad.units.some(u=>u.alive && (overlaps(u.pos,TANK_R) || (u.order && overlaps(u.order,TANK_R)))) ||
       enemies.some(e=>!e.dead && overlaps(e,TANK_R*e.scale)) || pickups.some(p=>overlaps(p,.6)))return bad('Keep site clear');
    if(api.credits<spec.cost)return bad('Need '+(spec.cost-Math.floor(api.credits))+' more ore');
    if(state.duel){
      if([...buildings,...rival.buildings].some(b=>overlaps(b,b.hw)))return bad('Ground blocked');
    }else if(!builders.canPlace({x,z,hw,hd:hw}))return bad('Keep a route for rigs');
    return {x,z,deposit,reason:''};
  }
  function place(type,x,z){
    if(!squad.command || state.mode!=='play'||state.paused)return null;
    const site=check(type,x,z);
    if(site.reason){notify(site.reason);return null;}
    if(state.duel)return online.order({op:'place',type,x:site.x,z:site.z});
    const b=create(type,site.x,site.z,site.deposit);
    api.credits-=plans[type].cost;
    notify(plans[type].name+' queued');
    sfxImpact(b.x,b.z,true);
    return b;
  }
  function canRepair(b){
    return b.alive && b.progress===1 && b.hp<b.maxHp && state.time-b.damagedAt>=3;
  }
  function work(b,dt){
    if(!b?.alive || dt<=0)return;
    if(b.progress<1){
      if(!b.progress)api.revision++;
      const rate=industry.has('assembly')?1.5:1;
      const step=Math.min(1-b.progress,dt*rate/plans[b.type].seconds);
      b.progress+=step;
      b.hp=Math.min(b.maxHp,b.hp+.75*b.maxHp*step);
      if(b.progress>=1){
        b.progress=1;
        b.hp=Math.max(1,Math.round(b.hp));
        grid();api.revision++;
        notify(plans[b.type].name+(b.powered?' ready':' needs power'));
        sfxPickup();
      }
    }else if(canRepair(b))b.hp=Math.min(b.maxHp,b.hp+9*dt);
  }
  function remove(b){
    b.alive=false;
    industry.release(b);
    buildings.splice(buildings.indexOf(b),1);
    const index=obstacles.indexOf(b);
    if(index!==-1)obstacles.splice(index,1);
    if(b.deposit){b.deposit.owner=null;b.deposit.mesh.visible=true;}
    baseArt.dispose(b.mesh);
    grid();api.revision++;
  }
  function hit(b,amount){
    if(!api.active || !b?.alive || state.mode!=='play' || state.paused || !(amount>0))return;
    b.hp=Math.max(0,b.hp-amount);
    state.clean=false;
    if(b===api.hq && state.time-b.damagedAt>=2)notify('HQ under attack');
    b.damagedAt=state.time;
    if(b.hp>0)return;
    demolition.capture(b);
    remove(b);
    baseArt.destroy(b.x,b.z,b.type);
    sfxExplode(b.x,b.z,1.1);
    if(b===api.hq)beginDeath();
    else notify(plans[b.type].name+' lost');
  }
  function refund(b){
    const spec=b.flight && airWing.types[b.flight.id];
    const pending=spec?Math.floor(spec.cost*b.flight.time/spec.seconds):0;
    return pending+Math.floor(plans[b.type].cost*(b.progress===0?1:.5));
  }
  function recycle(b){
    if(!api.active || !squad.command || state.mode!=='play' || state.paused ||
       !b?.alive || b===api.hq || !buildings.includes(b))return;
    if(state.duel)return online.order({op:'recycle',site:b.id});
    const recovered=refund(b);
    remove(b);
    api.credits+=recovered;
    notify('Recycled · +'+recovered+' ore');
  }
  function operate(b,dt){
    if(!b.powered)return false;
    if(industry.facility(b))return industry.tick(b,dt);
    if(b.type==='repair'){
      let working=false;
      for(const u of squad.units){
        if(u.alive && u.hp<u.maxHp && Math.hypot(u.pos.x-b.x,u.pos.z-b.z)<=plans.repair.range){
          u.hp=Math.min(u.maxHp,u.hp+6*dt);
          working=true;
        }
      }
      return working;
    }
    if(b.type!=='sentry')return b.type==='extractor';
    b.cd-=dt;
    let nearest=null,dist=plans.sentry.range;
    for(const e of enemies){
      const d=Math.hypot(e.x-b.x,e.z-b.z);
      if(!e.dead && d<dist && !losBlocked(b.x,b.z,e.x,e.z,b)){dist=d;nearest=e;}
    }
    if(!nearest && rival.active)nearest=rivalInRange(b.x,b.z,dist,b);
    if(!nearest)return false;
    b.heading=Math.atan2(nearest.x-b.x,nearest.z-b.z);
    if(b.cd<=0){
      b.cd=.9;
      fireBullet(b.x,b.z,b.heading,33,14,true,{owner:b,color:0x74faff});
      playEffect('enemy',{x:b.x,z:b.z,volume:.34,rate:1.42});
    }
    return true;
  }
  function update(dt){
    api.credits+=api.income*dt;
    builders.update(dt);
    for(const node of ore){
      if(!node.known && recon.nearby(node.x,node.z))node.known=true;
      node.mesh.visible=node.known && !node.owner;
      if(node.mesh.visible)baseArt.update(node.mesh,1,true,state.time,false,0);
    }
    for(const b of buildings){
      const active=operate(b,dt);
      baseArt.update(b.mesh,b.progress,b.powered,state.time,active,b.heading);
    }
  }
  return api;
})();
