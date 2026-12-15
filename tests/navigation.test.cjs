'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t){
  const page=await game(t);
  await page.evaluate(()=>{
    document.querySelector('input[value=commander]').checked=true;
    state.seed=42;
    startGame();
    waveDelayT=999;
  });
  return page;
}

test('formations rotate with travel and change only the next move',async t=>{
  const page=await deploy(t);
  const result=await page.evaluate(()=>{
    const units=squad.units;
    const xs=()=>units.map(u=>u.order.x).sort((a,b)=>a-b);
    const zs=()=>units.map(u=>u.order.z).sort((a,b)=>a-b);
    const spread=values=>Math.round((values.at(-1)-values[0])*10)/10;
    const shape=()=>[spread(xs()),spread(zs())];
    orderSquad(0,-24);
    const line=shape(),original=units.map(u=>u.order);
    setFormation('column');
    const retained=units.every((u,i)=>u.order===original[i]);
    orderSquad(0,-24);
    const column=shape();
    setFormation('wedge');
    orderSquad(0,-24);
    const wedge=shape(),tip=units.find(u=>u.order.z===zs()[0]).order;
    setFormation('line');
    orderSquad(25,-5/3); // horizontal from the squad's centroid
    const lateral=shape();
    selectSquad(units.slice(0,2));
    const old=units[2].order;
    setFormation('column');
    orderSquad(0,22);
    const kept=old===units[2].order;
    startGame();
    return {line,column,wedge,tip:+tip.x.toFixed(4),lateral,retained,kept,reset:squad.formation};
  });
  assert.deepEqual(result,{line:[7.8,0],column:[0,7.8],wedge:[7.8,3.6],tip:0,
    lateral:[0,7.8],retained:true,kept:true,reset:'line'});
});

test('route planning respects cover, dynamic blockers, failed orders and map resets',async t=>{
  const page=await deploy(t);
  const result=await page.evaluate(()=>{
    const unit=squad.units[0];
    selectSquad([unit]);
    orderSquad(25,0);
    let last=unit.pos;
    const bends=unit.order.route.length;
    const clear=unit.order.route.every(q=>{
      const free=patrolRoutes.visible(last,q,TANK_R);
      last=q;
      return free;
    });
    const first=patrolRoutes.waypoint({x:0,z:0,scale:1},{x:25,z:0});
    const repeated=patrolRoutes.waypoint({x:0,z:0,scale:1},{x:25,z:0});
    orderSquad(0,-26);
    const initial=unit.order.route.length;
    const v=patrolRoutes.version();
    const drum=addBarrel(0,-12);
    for(let i=0;i<12;i++)updateSquad(1/30);
    const detoured=unit.order.route.length>1 && patrolRoutes.version()!==v;
    drum.alive=false;
    for(let i=0;i<12;i++)updateSquad(1/30);
    const shortcut=unit.order.route.length;
    const preserved=unit.order;
    // Solid barrier across the whole field. An impossible click must
    // give feedback and leave the last valid command untouched.
    addBlocker(0,15,ARENA,1,3,'building',null);
    const failed=orderSquad(0,35)===false && unit.order===preserved;
    const feedback=orderHint.textContent;
    startGame();
    selectSquad([unit]);
    orderSquad(0,35);
    return {bends,clear,first,repeated,initial,detoured,shortcut,failed,feedback,
      restored:unit.order.route.length};
  });
  assert.ok(result.bends>=3 && result.clear && result.first);
  assert.deepEqual(result.first,result.repeated);
  assert.deepEqual([result.initial,result.detoured,result.shortcut],[1,true,1]);
  assert.ok(result.failed);
  assert.match(result.feedback,/No route/i);
  assert.equal(result.restored,1);
});

test('orders traverse expanded maps without terrain clipping at 30, 60 and 120 Hz',async t=>{
  const page=await deploy(t);
  const failures=await page.evaluate(()=>{
    const failed=[];
    for(const [arena,seed] of [['depot',42],['yard',1],['random',65535]]){
      document.querySelector('input[value="'+arena+'"]').checked=true;
      state.seed=seed;
      startGame();
      for(const [form,fps,x,z] of [
        ['line',30,67,-56],['column',60,-40,-78],['wedge',120,-68,56]
      ]){
        setFormation(form);
        if(!orderSquad(x,z)){
          failed.push([arena,form,'rejected']);
          continue;
        }
        const goals=squad.units.map(u=>u.order);
        let clipped=false;
        for(let step=0;step<fps*36 && squad.units.some(u=>u.order);step++){
          updateSquad(1/fps);
          for(const u of squad.units){
            const p=u.pos;
            if(Math.max(Math.abs(p.x),Math.abs(p.z))>ARENA-TANK_R+.001)clipped=true;
            if(obstacles.some(o=>o.block && o.alive &&
              Math.hypot(Math.max(0,Math.abs(p.x-o.x)-o.hw),Math.max(0,Math.abs(p.z-o.z)-o.hd))<TANK_R-.001))clipped=true;
          }
        }
        for(const [i,u] of squad.units.entries()){
          if(clipped || u.order || Math.hypot(u.pos.x-goals[i].x,u.pos.z-goals[i].z)>.4){
            failed.push([arena,form,fps,u.id,clipped,u.pos.x,u.pos.z,goals[i].x,goals[i].z]);
          }
        }
      }
    }
    return failed;
  });
  assert.deepEqual(failures,[]);
});
