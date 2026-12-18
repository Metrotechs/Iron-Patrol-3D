'use strict';
// In co-op the host plays Redwing's seat. Read the same northern view a
// guest would receive and submit ordinary orders through the shared rules.
const teamAI=(()=>{
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const order=cmd=>duelSim.order(1,cmd)==='';
  const raiders=new Map();
  let decision,nextRaid,nextRally,produced;
  function reset(){
    decision=nextRally=produced=0;
    nextRaid=45;
    raiders.clear();
  }
  // Preferred sites relative to HQ, with alternate pads for rebuilds or
  // blocked ground. Each candidate goes through placement and sight checks.
  const pads={
    plant:[[-6,-8],[-16,-8],[16,-8],[-20,0],[20,0]],
    factory:[[-12,2],[14,4],[6,-8],[-18,6],[18,8]],
    lab:[[0,-10],[6,-8],[16,-6],[-16,-8],[-20,0]],
    sentry:[[0,16],[-10,12],[10,12],[-4,18],[4,18]]
  };
  const research=['refining','beacon','survey','armor','mender','guardian','grid','assembly'];
  function develop(view,hq,units){
    const {buildings,credits,tech}=view;
    const sites=type=>buildings.filter(b=>b.type===type);
    const factories=sites('factory'),mines=sites('extractor');
    const ready=units.length+factories.reduce((n,b)=>n+b.queue.length,0);
    const space=buildings.filter(b=>b.progress<1).length<2;
    function build(type){
      if(!space || credits<strategy.plans[type].cost)return true;
      return pads[type].some(([x,dz])=>order({op:'place',type,x,z:hq.z+dz}));
    }
    function mine(){
      if(!space || credits<strategy.plans.extractor.cost)return true;
      // A raid can reveal an additional deposit. Stay on the northern
      // half, and only expand while friendly units still have vision.
      return view.ore.some(p=>p.z<0 && !mines.some(m=>distance(m,p)<1) &&
        order({op:'place',type:'extractor',x:p.x,z:p.z}));
    }
    const factory=factories.find(b=>b.powered && !b.queue.length);
    function train(){
      // Use the same stock and modular projects as the other commanders.
      // Leave the first replacement cheap after a costly raid.
      let id='patrol';
      if(ready>=(state.large?5:3)){
        if(produced%3===1 && tech.includes('guardian'))id='guardian';
        else if(produced%3===2 && tech.includes('mender'))id=blueprintId('patrol','stock','mender');
        else if(produced%3!==1 && tech.includes('beacon'))id=blueprintId('patrol','stock','beacon');
      }
      if(credits<industry.vehicles[id].cost)return;
      if(order({op:'start',site:factory.id,id}))produced++;
    }
    if(!mines.length && mine())return;
    const plants=sites('plant');
    if(!plants.length && build('plant'))return;
    if(view.capacity<view.demand && plants.every(b=>b.powered) && build('plant'))return;
    if(!factories.length && build('factory'))return;
    if(factory && ready<(state.large?8:5))return train();
    const lab=sites('lab')[0];
    if(!lab && build('lab'))return;
    const project=research.find(id=>!tech.includes(id) && (online.designs || !industry.expanded(id)));
    if(lab?.powered && !lab.queue.length && project &&
       (project==='refining' || ready>=(state.large?10:5))){
      if(credits<industry.tech[project].cost)return;
      if(order({op:'start',site:lab.id,id:project}))return;
    }
    if(!sites('sentry').length && build('sentry'))return;
    if(mines.length===1 && view.ore.length>1 && credits>=strategy.plans.extractor.cost && mine())return;
    if(state.large && factories.length<2 && build('factory'))return;
    if(factory && ready<SQUAD_LIMIT)train();
  }
  function command(view,hq,units){
    // A replacement in a reused squad slot starts at home, even if the
    // previous occupant was already on the other side of the battlefield.
    const guards=units.filter(u=>raiders.get(u.id)!==u.generation);
    const nearest=view.foes.reduce((p,u)=>!p || distance(hq,u)<distance(hq,p)?u:p,null);
    const danger=nearest && distance(hq,nearest)<30;
    const target=view.sites.find(b=>b.type==='hq');
    const reserve=state.large?3:2;
    if(!danger && view.time>=nextRaid && guards.length>=reserve+3){
      // A crowded base may have too few open destinations for a large
      // formation. Try a smaller group before waiting for another path.
      let force=guards.slice(reserve,reserve+(state.large?9:4));
      while(force.length){
        if(order({op:'attack',ids:force.map(u=>u.id),target:target.id})){
          for(const u of force)raiders.set(u.id,u.generation);
          nextRaid=view.time+(state.large?40:35);
          return;
        }
        force=force.slice(0,Math.floor(force.length/2));
      }
      nextRaid=view.time+4;
    }
    if(view.time<nextRally)return;
    nextRally=view.time+4;
    // Construction can invalidate a destination mid-route. Let a stranded
    // column request a new set of slots, even if this is a later raid.
    const stopped=units.filter(u=>raiders.get(u.id)===u.generation && !u.goal && distance(u,target)>20);
    if(stopped.length)order({op:'attack',ids:stopped.map(u=>u.id),target:target.id});
    // Move new arrivals off factory exits. Redirect the garrison only
    // when it can actually see an opponent closing on the base.
    const group=danger?guards:guards.filter(u=>!u.goal &&
      view.buildings.some(b=>b.type==='factory' && distance(b,u)<6.5));
    if(!group.length)return;
    const x=danger?nearest.x*.55:0,z=danger?(nearest.z+hq.z)/2:hq.z+10;
    order({op:'move',ids:group.map(u=>u.id),x,z,formation:'line'});
  }
  function update(dt){
    if(!(dt>0) || duelSim.winner!==null)return;
    decision-=dt;
    if(decision>1e-8)return;
    decision=.5;
    const view=duelSim.snapshot(1);
    if(!view)return;
    const hq=view.buildings.find(b=>b.type==='hq');
    const units=view.units.filter(u=>u.hp>0);
    develop(view,hq,units);
    command(view,hq,units);
    // Avoid incoming strikes even if the opponent is still out of sight.
    for(const u of units){
      const away=fronts.avoid(u);
      if(!away)continue;
      order({op:'move',ids:[u.id],formation:'line',x:u.x+away.x*9,z:u.z+away.z*9});
    }
  }
  reset();
  return {reset,update};
})();
