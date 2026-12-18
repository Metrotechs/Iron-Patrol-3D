'use strict';
/* IRON PATROL — physics.js */
// ================================================================
// COLLISION HELPERS
// ================================================================
function collideCircle(p, r, isEnemy){
  p.x=clamp(p.x,-ARENA+r,ARENA-r);
  p.z=clamp(p.z,-ARENA+r,ARENA-r);
  for(const o of obstacles){
    if(!o.alive||!o.block) continue;
    const cx=clamp(p.x,o.x-o.hw,o.x+o.hw);
    const cz=clamp(p.z,o.z-o.hd,o.z+o.hd);
    let dx=p.x-cx, dz=p.z-cz;
    const d2=dx*dx+dz*dz;
    if(d2 < r*r){
      if(d2>1e-9){
        const d=Math.sqrt(d2), push=(r-d)/d;
        p.x+=dx*push; p.z+=dz*push;
      }else{ // center inside box: push out along min axis
        const ex=o.hw-Math.abs(p.x-o.x)+r, ez=o.hd-Math.abs(p.z-o.z)+r;
        if(ex<ez) p.x += (p.x>o.x?ex:-ex); else p.z += (p.z>o.z?ez:-ez);
      }
    }
  }
}
function openPoint(x,z,r){
  return Math.max(Math.abs(x),Math.abs(z))<ARENA-r &&
    !obstacles.some(o=>o.alive && o.block && Math.abs(x-o.x)<o.hw+r && Math.abs(z-o.z)<o.hd+r);
}
function segmentHitsBox(x0,z0,x1,z1,o,pad=0){
  const hw=o.hw+pad, hd=o.hd+pad;
  let tmin=0,tmax=1; const dx=x1-x0,dz=z1-z0;
  if(Math.abs(dx)<1e-9){ if(x0<o.x-hw||x0>o.x+hw) return false; }
  else{ let t1=(o.x-hw-x0)/dx,t2=(o.x+hw-x0)/dx;
    if(t1>t2){const t=t1;t1=t2;t2=t;} tmin=Math.max(tmin,t1); tmax=Math.min(tmax,t2);
    if(tmin>tmax) return false; }
  if(Math.abs(dz)<1e-9){ if(z0<o.z-hd||z0>o.z+hd) return false; }
  else{ let t1=(o.z-hd-z0)/dz,t2=(o.z+hd-z0)/dz;
    if(t1>t2){const t=t1;t1=t2;t2=t;} tmin=Math.max(tmin,t1); tmax=Math.min(tmax,t2);
    if(tmin>tmax) return false; }
  return true;
}
// A structure at either end of the segment should not block its own sight.
function losBlocked(x0,z0,x1,z1,ignore=null,other=null){
  if(fronts.hidden(x0,z0,x1,z1) || tactics.hidden(x0,z0,x1,z1))return true;
  for(const o of obstacles){
    if(o.kind==='water' || !o.alive || !o.block || o===ignore || o===other) continue;
    if(o.kind==='barrel') continue; // barrels don't block sight
    if(segmentHitsBox(x0,z0,x1,z1,o)) return true;
  }
  return false;
}

// Search obstacle corners only when a straight approach is blocked.
// Keep a little turning room beyond the collision radius at each corner.
function detour(e,goal){
  const r=TANK_R*e.scale;
  const corners=[];
  for(const o of obstacles){
    if(!o.alive || !o.block || o.kind==='wall') continue;
    for(const sx of [-1,1]) for(const sz of [-1,1]){
      const x=o.x+sx*(o.hw+r+.85), z=o.z+sz*(o.hd+r+.85);
      if(openPoint(x,z,r)) corners.push({x,z,cost:Infinity,estimate:Infinity});
    }
  }
  const start={x:e.x,z:e.z,cost:0,estimate:0};
  let current=start;
  while(current){
    current.visited=true;
    const clearTo=q=>!obstacles.some(o=>{
      if(!o.alive || !o.block || o.kind==='wall') return false;
      // Allow departure from a rounded corner or approach to a player close to cover.
      const inside=p=>Math.abs(p.x-o.x)<=o.hw+r && Math.abs(p.z-o.z)<=o.hd+r;
      const pad=inside(current)||inside(q)?0:r;
      return segmentHitsBox(current.x,current.z,q.x,q.z,o,pad);
    });
    if(clearTo(goal)) return current.first || null;
    let next=null;
    for(const q of corners){
      if(q.visited) continue;
      const cost=current.cost+Math.hypot(q.x-current.x,q.z-current.z);
      if(cost<q.cost && clearTo(q)){
        q.cost=cost;
        q.estimate=cost+Math.hypot(q.x-goal.x,q.z-goal.z);
        q.first=current.first || {x:q.x,z:q.z};
      }
      if(q.estimate<(next?.estimate??Infinity)) next=q;
    }
    current=next;
  }
  return null;
}

