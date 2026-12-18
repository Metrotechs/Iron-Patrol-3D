'use strict';
// Make local tactical decisions on a staggered clock. Steering, warnings
// and collision checks still run every tick. No path searches per frame.
const battleAI=(()=>{
  function bridge(e){
    for(const p of fronts.bridges){
      if(!p.alive || Math.hypot(e.x-p.x,e.z-p.z)>21 ||
         losBlocked(e.x,e.z,p.x,p.z,p))continue;
      // Watch the approach, not the player's unseen order queue. One
      // gun covers each crossing, and won't drop it on its own column.
      if(enemies.some(o=>o!==e && !o.dead && (o.siege===p ||
        Math.hypot(o.x-p.span.x,o.z-p.span.z)<6)))continue;
      for(const u of squad.units){
        if(!u.alive)continue;
        const {x,z}=u.pos;
        if(Math.hypot(x-p.span.x,z-p.span.z)<12 && !losBlocked(e.x,e.z,x,z))return p;
      }
    }
  }
  function shelter(e,p){
    patrolRoutes.version();
    const away=Math.atan2(e.x-p.x,e.z-p.z),r=e.scale*TANK_R;
    let fallback=null;
    for(const offset of [0,.8,-.8,1.4,-1.4,2,-2]){
      const a=away+offset;
      for(const d of [9,5]){
        const x=e.x+d*Math.sin(a),z=e.z+d*Math.cos(a);
        if(!openPoint(x,z,r) || !patrolRoutes.visible(e,{x,z},r))continue;
        if(losBlocked(x,z,p.x,p.z))return {x,z};
        fallback??={x,z};
      }
    }
    return fallback;
  }
  function regroup(e,goal){
    const until=state.time+3.5;
    e.withdrew=true;
    let count=0;
    for(const o of enemies){
      if(o===e || o.dead || o.boss || o.rivalOrder==='guard' || o.rushUntil>state.time ||
         Math.hypot(e.x-o.x,e.z-o.z)>14)continue;
      o.regroupUntil=until;o.rushUntil=until+4;
      o.maneuver=null;o.siege=null;
      if(++count===2)break;
    }
    e.regroupUntil=until;e.rushUntil=until+4;
    e.maneuver=shelter(e,goal);
    e.siege=null;
  }
  function decide(e,goal,index,dt){
    if(e.boss || e.rivalOrder==='guard' || e.wait>0)return;
    if(e.siege && (!e.siege.alive || Math.hypot(e.x-e.siege.x,e.z-e.siege.z)>23)){e.siege=null;e.routeT=0;}
    if(e.regroupUntil>state.time){
      if(!e.maneuver)e.maneuver=shelter(e,goal);
      return;
    }
    if(e.rushUntil>state.time){e.maneuver=null;return;}
    e.think=(e.think??(index%12)*.045)-dt;
    if(e.think>0)return;
    e.think=.65+(index%5)*.048;
    e.maneuver=null;
    if(e.hp<=e.maxHp*.35 && !e.withdrew){
      regroup(e,goal);
      return;
    }
    e.siege=bridge(e);
    if(e.siege || e.heavy || index%3===0 && e.role!=='rival')return;
    const dx=goal.x-e.x,dz=goal.z-e.z,d=Math.hypot(dx,dz);
    if(d<10 || d>30 || losBlocked(e.x,e.z,goal.x,goal.z,e.target))return;
    // Keep one gun on the direct approach. The wings peel off on opposite
    // sides and only commit to open ground they can reach in a straight run.
    patrolRoutes.version();
    const sign=index%3===2?-1:1;
    for(const side of [sign,-sign]){
      const x=goal.x-(dx*6+side*dz*10)/d,z=goal.z-(dz*6-side*dx*10)/d;
      if(openPoint(x,z,TANK_R*e.scale) && patrolRoutes.visible(e,{x,z},TANK_R*e.scale)){
        e.maneuver={x,z};break;
      }
    }
  }
  return {decide};
})();
