'use strict';
// One work queue per facility, with squad slots and research shared by the
// whole base. Neither project progress nor unlocks survive a redeployment.
const industry=(()=>{
  const vehicles={
    patrol:{name:'Patrol',cost:70,seconds:8,detail:'Balanced · 100 HP'},
    scout:{name:'Scout',cost:85,seconds:9,requires:'survey',detail:'Fast · 35 sight'},
    guardian:{name:'Guardian',cost:135,seconds:14,requires:'guardian',detail:'Heavy · 155 HP'}
  };
  registerBlueprints(vehicles);
  const tech={
    refining:{name:'Refining',cost:60,seconds:8,get detail(){return '+'+(state.large?3:2)+' ore/s per site';}},
    grid:{name:'Grid',cost:85,seconds:10,requires:'refining',detail:'+4 per plant'},
    assembly:{name:'Assembly',cost:110,seconds:12,requires:'grid',detail:'Rigs & tanks ×1.5'},
    survey:{name:'Survey',cost:60,seconds:8,detail:'Unlock Scout'},
    armor:{name:'Armor',cost:90,seconds:10,requires:'survey',detail:'+20 HP per tank'},
    guardian:{name:'Heavy duty',cost:125,seconds:12,requires:'armor',detail:'Unlock Guardian'},
    sprint:{name:'Sprint',cost:55,seconds:7,module:true,detail:'Speed +20% · −15 HP'},
    bulwark:{name:'Bulwark',cost:80,seconds:9,module:true,requires:'sprint',detail:'+35 HP · Speed −15%'},
    beacon:{name:'Beacon',cost:60,seconds:7,module:true,detail:'+9 sight range'},
    mender:{name:'Mender',cost:95,seconds:10,module:true,requires:'beacon',detail:'+2 HP/s after 5s safe'}
  };
  const known=new Set();
  const has=id=>known.has(id);
  const expanded=id=>!!(tech[id]?.module || vehicles[id]?.parts);
  const designs=()=>(!campaign.active || campaign.dawn) && (!state.duel || online.designs);
  function requirement(spec,unlocked=has){
    if(spec.parts)return spec.parts.find(id=>!unlocked(id));
    if(spec.requires && !unlocked(spec.requires))return spec.requires;
  }
  const facility=b=>b?.type==='factory' || b?.type==='lab';
  const catalog=b=>b.type==='lab'?tech:vehicles;
  function reset(){known.clear();}
  function syncResearch(ids){
    if(!state.duel)return;
    for(const id of ids)if(!has(id)){
      known.add(id);
      strategy.notify(tech[id].name+' ready');
      sfxPickup();
    }
  }
  function living(){return squad.units.filter(u=>u.alive).length;}
  function reserved(){
    let count=0;
    for(const b of strategy.buildings)if(b.type==='factory')count+=b.queue.length;
    return count;
  }
  function accessible(b){
    return strategy.active && state.mode==='play' && !state.paused && squad.command &&
      facility(b) && b.alive && strategy.buildings.includes(b);
  }
  function researching(id){
    return strategy.buildings.some(b=>b.type==='lab' && b.queue[0]?.id===id);
  }
  function reason(b,id){
    if(!accessible(b) || !Object.hasOwn(catalog(b),id))return 'Unavailable';
    const spec=catalog(b)[id];
    if(b.type==='lab'){
      if(has(id))return 'Researched';
      if(researching(id))return 'In progress';
    }
    if(expanded(id) && !designs())return 'Unavailable';
    const missing=requirement(spec);
    if(missing)return 'Needs '+tech[missing].name;
    if(b.progress<1)return 'Under construction';
    if(!b.powered)return 'Add power';
    if(b.type==='lab'){
      if(b.queue.length)return 'Lab busy';
    }else{
      if(b.queue.length>=3)return 'Queue full';
      if(living()+reserved()>=SQUAD_LIMIT)return 'Squad full';
    }
    if(strategy.credits<spec.cost)return 'Need '+(spec.cost-Math.floor(strategy.credits))+' ore';
    return '';
  }
  function start(b,id,aa=false){
    if(reason(b,id))return false;
    if(state.duel)return online.order({op:'start',site:b.id,id});
    if(aa && (!airWing.active || id!=='patrol'))return false;
    const spec=aa?airWing.aa:catalog(b)[id];
    if(strategy.credits<spec.cost)return false;
    strategy.credits-=spec.cost;
    b.queue.push({id,spec,progress:0,retry:0,aa});
    strategy.notify(spec.name+' queued');
    playEffect('skip',{volume:.25,rate:1.3});
    return true;
  }
  function refund(job){
    // Untouched jobs return the full price. Work already done consumes ore.
    return Math.floor(job.spec.cost*(1-job.progress)+1e-7);
  }
  function cancel(b,index,token=b?.queue?.[index]?.token){
    if(!accessible(b) || !Number.isInteger(index) || !b.queue[index])return false;
    if(state.duel)return online.order({op:'cancel',site:b.id,index,token});
    const [job]=b.queue.splice(index,1);
    const back=refund(job);
    strategy.credits+=back;
    strategy.notify('Canceled · +'+back+' ore');
    return true;
  }
  function release(b){
    if(!facility(b))return;
    for(const job of b.queue)strategy.credits+=refund(job);
    b.queue.length=0;
  }
  // Launch through an open face. Never skip past an obstruction or put
  // the new unit on an incoming teammate's reserved destination.
  function exitPoint(b,radius=TANK_R){
    const clear=(x,z)=>{
      if(!openPoint(x,z,radius+.12) || losBlocked(b.x,b.z,x,z,b))return false;
      const near=(p,r)=>Math.hypot(p.x-x,p.z-z)<radius+r+.25;
      return !squad.units.some(u=>u.alive && (near(u.pos,TANK_R) || (u.order && near(u.order,TANK_R)))) &&
        !enemies.some(e=>!e.dead && near(e,TANK_R*e.scale)) &&
        !builders.units.some(u=>near(u,TANK_R)) && !pickups.some(p=>near(p,.6)) &&
        !strategy.ore.some(o=>near(o,2));
    };
    // A Condor can set a tank down directly under its cargo bay.
    if(b.hw===0 && clear(b.x,b.z))return {x:b.x,z:b.z};
    const d=b.hw+radius+.55;
    for(const shift of [0,-2.5,2.5]){
      for(const [dx,dz] of [[shift,d],[d,shift],[-d,shift],[shift,-d]]){
        const x=b.x+dx,z=b.z+dz;
        if(clear(x,z))return {x,z};
      }
    }
    return null;
  }
  function tick(b,dt){
    const job=b.queue[0];
    if(!job || !b.powered || !dt || state.paused || state.mode!=='play')return false;
    const factory=b.type==='factory';
    const rate=factory && has('assembly')?1.5:1;
    job.progress=Math.min(1,job.progress+dt*rate/job.spec.seconds);
    if(job.progress<1-1e-8)return true;
    job.progress=1;
    if(factory){
      job.retry-=dt;
      if(job.retry>0)return false;
      const p=exitPoint(b);
      const unit=p && reinforceSquad(job.id,p.x,p.z);
      if(!unit){job.retry=.35;return false;}
      if(job.aa)airWing.arm(unit);
      strategy.notify(job.spec.name+' · Unit '+unit.id);
    }else{
      known.add(job.id);
      if(job.id==='armor')for(const u of squad.units)if(u.alive)applyHullResearch(u);
      if(job.id==='refining' || job.id==='grid')strategy.refreshGrid();
      strategy.notify(job.spec.name+' ready');
    }
    b.queue.shift();
    sfxPickup();
    return false;
  }
  return {has,expanded,designs,requirement,reset,syncResearch,facility,catalog,reason,vehicles,tech,start,cancel,refund,release,exitPoint,tick,living,reserved};
})();
