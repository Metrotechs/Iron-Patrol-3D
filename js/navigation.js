'use strict';
// Visibility graphs are shared by vehicles of the same size. Compute links
// only when A* visits a corner, then reuse them until cover changes.
const patrolRoutes=(()=>{
  let revision=0,edge=0,boxes=[];
  const graphs=new Map();
  function version(){
    let n=0,dirty=edge!==ARENA;
    for(const o of obstacles){
      if(!o.alive || !o.block || o.kind==='wall')continue;
      if(boxes[n++]!==o)dirty=true;
    }
    if(dirty || n!==boxes.length){
      boxes=obstacles.filter(o=>o.alive && o.block && o.kind!=='wall');
      edge=ARENA;
      graphs.clear();
      revision++;
    }
    return revision;
  }
  function clearance(p,o){
    return Math.max(Math.abs(p.x-o.x)-o.hw,Math.abs(p.z-o.z)-o.hd);
  }
  function visible(a,b,r,cover=boxes){
    for(const o of cover){
      if(!segmentHitsBox(a.x,a.z,b.x,b.z,o,r))continue;
      // A tank touching a rounded corner may need to depart from inside
      // the rectangular clearance margin. Never allow a path through cover.
      const margin=Math.min(clearance(a,o),clearance(b,o));
      if(margin>r+1e-6 || segmentHitsBox(a.x,a.z,b.x,b.z,o,Math.max(0,margin-.001)))return false;
    }
    return true;
  }
  function graph(r,cover){
    const nodes=[];
    for(const o of cover){
      for(const dx of [-1,1])for(const dz of [-1,1]){
        for(const pad of [.65,.06]){
          const x=o.x+dx*(o.hw+r+pad),z=o.z+dz*(o.hd+r+pad);
          if(Math.max(Math.abs(x),Math.abs(z))>=edge-r ||
             cover.some(q=>Math.abs(x-q.x)<=q.hw+r && Math.abs(z-q.z)<=q.hd+r))continue;
          nodes.push({x,z,links:null});
          break;
        }
      }
    }
    return nodes;
  }
  function plan(start,goal,r=TANK_R,parked=[]){
    version();
    const cover=parked.length?boxes.concat(parked):boxes;
    const end={x:goal.x,z:goal.z};
    if(visible(start,end,r,cover))return [end];
    let nodes=parked.length?null:graphs.get(r);
    if(!nodes){
      nodes=graph(r,cover);
      if(!parked.length)graphs.set(r,nodes);
    }
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
    let best=null;
    for(const node of nodes){
      node.closed=false;
      node.cost=Infinity;
      node.parent=null;
      node.left=distance(node,end);
      if(!visible(start,node,r,cover))continue;
      node.cost=distance(start,node);
      node.estimate=node.cost+node.left;
      if(!best || node.estimate<best.estimate)best=node;
    }
    while(best){
      if(visible(best,end,r,cover)){
        const path=[end];
        for(let q=best;q;q=q.parent)path.push({x:q.x,z:q.z});
        return path.reverse();
      }
      best.closed=true;
      if(!best.links){
        best.links=[];
        for(const node of nodes){
          if(node!==best && visible(best,node,r,cover)){
            best.links.push({node,length:distance(best,node)});
          }
        }
      }
      for(const {node,length} of best.links){
        const cost=best.cost+length;
        if(node.closed || cost>=node.cost)continue;
        node.cost=cost;
        node.estimate=cost+node.left;
        node.parent=best;
      }
      best=null;
      for(const node of nodes){
        if(!node.closed && node.cost<Infinity && (!best || node.estimate<best.estimate))best=node;
      }
    }
    return null;
  }
  function waypoint(e,goal){
    const path=plan(e,goal,TANK_R*e.scale);
    return path && path.length>1?path[0]:null;
  }
  return {plan,version,visible,waypoint};
})();
