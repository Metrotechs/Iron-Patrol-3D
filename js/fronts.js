'use strict';
// The host owns cover and damage. Weather fronts follow the match clock, so
// dropping a packet, changing the graphics preset or pausing cannot reroll one.
const fronts=(()=>{
  const cover=[],zones=[],smoke=[],bridges=[];
  let time=0,intensity=0,pulse=0,storm=0,lastStrike=-1;
  const events={
    port:[[24,25],[0,20],[24,-25],[24,0]],
    ashfall:[[9,7],[24,24],[0,16],[23,-5]],
    arctic:[[9,3],[42,-13],[3,-10],[11,-7]],
    canyon:[[7,14],[26,-12],[22,21],[30,8]],
    foundry:[[8,13],[27,-20],[16,-7],[27,18]]
  };
  function clear(){
    time=intensity=pulse=storm=0;lastStrike=-1;
    cover.length=zones.length=smoke.length=bridges.length=0;
    frontArt.clear();
  }
  function track(o,kind,hp){
    o.breakable=kind;o.integrity=o.strength=hp;o.index=cover.length;
    cover.push(o);
    return o;
  }
  function build(){
    for(const o of obstacles){
      if(!o.district || o.sector || o.kind==='rock')continue;
      track(o,state.arena==='foundry'?'furnace':'structure',state.arena==='ashfall'?48:72);
    }
    // Place new cover before seeded barrels. Reserve both sides of the span.
    for(const s of [-1,1]){
      for(const z of [9,13])track(addBlocker(s*43,s*z,1.45,1.45,3.4,'tank',null,{metal:true}),'fuel',12);
      const x=state.arena==='arctic'||state.arena==='canyon'?12:24;
      track(addBlocker(s*x,-s*8,2.7,.65,1.6,'barricade',null,{metal:true}),'barrier',24);
      if(state.arena==='port'){
        const pier=track(addBlocker(s*20,s*25,.65,3,2,'pier',null,{metal:true}),'bridge',36);
        pier.span={x:s*24,z:s*25,hw:4,hd:3,h:0,kind:'water',block:true,alive:true};
        bridges.push(pier);
      }
    }
  }
  function contains(o,x,z,r=0){
    return Math.abs(x-o.x)<o.hw+r && Math.abs(z-o.z)<o.hd+r;
  }
  const reserved=(x,z,r)=>bridges.some(p=>contains(p.span,x,z,r));
  function target(x,z){
    return cover.find(o=>o.alive && contains(o,x,z,.15));
  }
  function chartChanged(){
    if(squad.active)recon.redraw();
    mapSample.ground=-1;
    for(const e of enemies){e.waypoint=null;e.routeT=0;}
  }
  function close(p){
    if(p.closed)return;
    p.closed=true;obstacles.push(p.span);
    chartChanged();
  }
  function fall(o,at){
    o.alive=o.block=false;o.integrity=0;o.fell=at;
    chartChanged();
    const hot=o.breakable==='fuel'||o.breakable==='furnace';
    if(time-at<.75 && (!hot || state.duel))explode(o.x,o.z,4,0,hot?1.5:.88);
    frontArt.sink();
  }
  // Resolve fuel chains only on the simulation side. Mark a site dead before
  // touching its neighbours so two touching depots cannot recurse forever.
  function hit(o,amount,blast){
    if(!o?.breakable || !o.alive || !(amount>0))return;
    o.integrity=Math.max(0,o.integrity-amount);
    if(o.integrity>0)return;
    fall(o,time);
    if(o.breakable==='fuel'||o.breakable==='furnace'){
      if(blast)blast(o,7,32);
      else explode(o.x,o.z,7,32,1.15,'fuel');
      for(const other of cover)if(other.alive && Math.hypot(other.x-o.x,other.z-o.z)<7)hit(other,32,blast);
    }
  }
  function zone(x,z,r,kind,age){
    zones.push({x,z,r,kind,age});
    if(age>=0 && (kind==='ashfall'||kind==='foundry'||kind==='canyon'))smoke.push({x,z,r});
  }
  function climate(t){
    time=t;
    zones.length=smoke.length=0;
    const arena=state.arena,local=t%54;
    intensity=clamp(Math.min((local-9)/10,(49-local)/12),0,1);
    storm=arena==='port'?intensity:0;
    const n=Math.floor(t/22),age=t%22-14;
    if(age>=-4 && age<8){
      const path=events[arena],[x,z]=path[(n+(state.seed%path.length))%path.length];
      for(const s of [-1,1]){
        const r=arena==='ashfall'||arena==='foundry'?3+clamp(age,0,5)*.9:5;
        zone(s*x,s*z,r,arena,age);
      }
      if(age>=0 && lastStrike!==n){
        lastStrike=n;
        if(age<.5)for(const q of zones){
          if(arena!=='arctic')explode(q.x,q.z,4,0,.83);
          else burst(q.x,q.z,16,0xb4f4ff,6,.55,'spark');
        }
      }
    }
    for(const o of cover){
      if(o.alive)continue;
      const age=t-o.fell;
      if(age>=9)continue;
      if(o.breakable==='fuel'||o.breakable==='furnace'||(arena==='ashfall' && o.district)){
        zone(o.x,o.z,Math.min(7,2.5+age),o.breakable==='furnace'?'foundry':'ashfall',age);
      }else smoke.push({x:o.x,z:o.z,r:4.2});
    }
  }
  function damage(x,z){
    let amount=0;
    for(const q of zones){
      if(q.age<0 || (q.x-x)**2+(q.z-z)**2>q.r*q.r)continue;
      if(q.kind==='port' && q.age>=.75)continue;
      amount=Math.max(amount,q.kind==='port'?12:q.kind==='arctic'?3:5);
    }
    return amount;
  }
  function ice(x,z){
    return state.arena==='arctic' && (x*x+z*z<17*17 || (Math.abs(x)-42)**2+(z+Math.sign(x)*13)**2<100);
  }
  // Smoke obstructs spotting and automatic targeting, never a physical shot.
  function hidden(x,z,u,v){
    if(!cover.length)return false;
    const dx=u-x,dz=v-z,d=dx*dx+dz*dz;
    if(d<16)return false;
    if(intensity && d>(36-intensity*(state.arena==='canyon'||state.arena==='arctic'?23:15))**2)return true;
    for(const p of smoke){
      const f=clamp(((p.x-x)*dx+(p.z-z)*dz)/d,0,1);
      if((x+dx*f-p.x)**2+(z+dz*f-p.z)**2<p.r*p.r)return true;
    }
    return false;
  }
  function avoid(e){
    for(const p of zones){
      const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz);
      if(d>p.r+2 || (p.kind==='port' && p.age>=.75))continue;
      const a=d>.1?Math.atan2(dx,dz):e.h;
      for(const turn of [0,1,-1,2,-2,Math.PI]){
        const x=Math.sin(a+turn),z=Math.cos(a+turn);
        if(openPoint(e.x+x*3,e.z+z*3,TANK_R*(e.scale||1)))return {x,z};
      }
    }
  }
  function step(t,teams,hits){
    if(!cover.length)return;
    climate(t);
    for(const p of bridges){
      if(p.alive || p.closed)continue;
      const on=(u,r=TANK_R)=>contains(p.span,u.x,u.z,r+.2);
      // A damaged span waits until the last vehicle is off the deck.
      if(teams?teams.some(a=>a.units.some(u=>u.hp>0 && on(u))):
        squad.units.some(u=>u.alive && on(u.pos)) || enemies.some(e=>!e.dead && on(e,TANK_R*e.scale)))continue;
      close(p);
    }
    const tick=Math.floor(t*2);
    if(tick<=pulse)return;
    pulse=tick;
    if(!zones.length)return;
    if(teams){
      for(const a of teams)for(const u of a.units)if(u.hp>0){
        const d=damage(u.x,u.z);
        if(d)hits.set(u,(hits.get(u)||0)+d);
      }
    }else{
      for(const u of squad.units)if(u.alive && !u.graceT){
        const d=damage(u.pos.x,u.pos.z);
        if(d)damagePlayer(d,{kind:'hazard',x:u.pos.x,z:u.pos.z},u);
        if(!player.alive)return;
      }
      for(const e of enemies.slice()){
        const d=damage(e.x,e.z);
        if(d)damageEnemy(e,d,{x:e.x,z:e.z,kind:'hazard'});
        if(showdown.active)return;
      }
    }
  }
  // Array slots are stable for each mirrored layout, including rematches.
  function snapshot(){
    return cover.map(o=>o.alive?o.integrity:[Math.round(o.fell*1000),!!o.closed]);
  }
  function valid(rows,t){
    if(!cover.length)return rows===undefined;
    return Array.isArray(rows) && rows.length===cover.length && rows.every((v,i)=>
      typeof v==='number'?Number.isFinite(v) && v>0 && v<=cover[i].integrity:
      Array.isArray(v) && v.length===2 && Number.isSafeInteger(v[0]) && v[0]>=0 &&
      v[0]<=Math.round(t*1000) && (cover[i].alive || v[0]===Math.round(cover[i].fell*1000)) &&
      (!cover[i].closed || v[1]) && typeof v[1]==='boolean' && (!v[1] || !!cover[i].span));
  }
  function sync(rows,t){
    if(!cover.length || online.seat===0)return;
    time=t;
    rows.forEach((v,i)=>{
      const o=cover[i];
      if(typeof v==='number')o.integrity=v;
      else{
        if(o.alive)fall(o,v[0]/1000);
        if(v[1])close(o);
      }
    });
    climate(t);
  }
  return {clear,build,cover,bridges,zones,smoke,reserved,target,hit,hidden,avoid,step,ice,snapshot,valid,sync,
    get time(){return time;},get intensity(){return intensity;},get storm(){return storm;}};
})();
