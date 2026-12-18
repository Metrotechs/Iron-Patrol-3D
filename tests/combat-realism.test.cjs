'use strict';
const {test,assert,game}=require('./browser.cjs');

async function field(t,touch=false){
  const p=await game(t,844,390,touch);
  await p.evaluate(()=>{
    cancelAnimationFrame(pendingFrame);pendingFrame=null;queueFrame=()=>{};
    state.seed=42;startGame();waveDelayT=999;
    window.effect=name=>scene.getObjectByName(name);
    window.tick=dt=>{ordnance.update(dt);impacts.update(dt);updateWreckage(dt);};
    window.counts=()=>['Drifting soot','Settling rubble','Impact fragments'].map(n=>effect(n).count);
  });
  return p;
}

for(const touch of [false,true])test((touch?'Landscape':'Desktop')+' effects survive the flash, stay bounded in a chain reaction and clear on restart',async t=>{
  const p=await field(t,touch);
  const r=await p.evaluate(()=>{
    applyGraphics('ultra','clear');
    const soot=effect('Drifting soot'),rubble=effect('Settling rubble');
    const before=[player.hp,obstacles.length,bullets.length,state.score];
    const original=Math.random;
    let draws=0;
    Math.random=()=>{draws++;return original();};
    let peak,tail,empty,drift,full,bounded;
    try{
      ordnance.ignite(1,2,1,'structure');
      tick(.18);peak=counts();
      tick(2.04);tail=[...counts(),effect('Fireballs').count,effect('Flying armor').count];
      const [x,y]=soot.instanceMatrix.array.slice(12,14);
      tick(.78);drift=soot.instanceMatrix.array[12]>x && soot.instanceMatrix.array[13]>y;
      tick(3.2);empty=counts();
      for(let i=0;i<100;i++){
        ordnance.ignite(i%5,i%3,1,'structure');
        impacts.spray('metal',0,1,0,-1,0);
      }
      tick(.49);full=counts();
      bounded=[soot,rubble,effect('Impact fragments')].every(m=>m.count<=m.instanceMatrix.count);
    }finally{Math.random=original;}
    renderView(camera);
    const after=[player.hp,obstacles.length,bullets.length,state.score];
    startGame();tick(.02);
    return {before,after,draws,peak,tail,empty,drift,full,bounded,reset:counts(),error:renderer.getContext().getError()};
  });
  assert.deepEqual(r.before,r.after);
  assert.equal(r.draws,0);
  assert.ok(r.peak[0]>0 && r.peak[1]===0 && r.peak[2]>0);
  assert.ok(r.drift && r.tail[0]>0 && r.tail[1]>0);
  assert.deepEqual(r.tail.slice(2),[0,0,0]);
  assert.ok(r.bounded && r.full[0]>r.peak[0]);
  assert.equal(r.full[1],touch?45:180);
  assert.deepEqual([r.empty,r.reset,r.error],[[0,0,0],[0,0,0],0]);
});

test('Steel sparks cool and the small contact cloud clears independently of blast smoke',async t=>{
  const p=await field(t);
  const r=await p.evaluate(()=>{
    const chip=effect('Impact fragments');
    impacts.spray('metal',0,1,0,1,0);
    tick(.02);const first=chip.instanceColor.array[1],speed=chip.instanceMatrix.array[12];
    tick(.08);
    const fades=chip.instanceColor.array[1]<first && chip.instanceMatrix.array[12]>speed;
    renderView(camera);
    tick(.4);const end=counts();
    tick(.16);const clear=counts();
    settings.reducedShake=true;
    impacts.spray('metal',1,1,1,1,0);ordnance.ignite(0,0,1,'structure');tick(.13);
    return [fades,end,clear,counts(),renderer.getContext().getError()];
  });
  assert.deepEqual(r,[true,[1,0,0],[0,0,0],[0,0,0],0]);
});

test('A recycled wreck recovers its gun, and the flame field scrolls until reduced motion freezes it',async t=>{
  const p=await field(t);
  const r=await p.evaluate(()=>{
    const {scrap,parts,flames,turretStart}=wreckage;
    const wreck=leaveWreck({x:0,z:1,h:.35,scale:1});
    tick(.18);const phase=flames.instanceColor.array[0];
    wreck.userData.detached=true;tick(.1);
    const detached=scrap.count===turretStart && flames.instanceColor.array[0]>phase;
    settings.reducedShake=true;tick(.05);
    const fixed=flames.instanceColor.array[0]===0;
    tick(6);
    const again=leaveWreck({x:2,z:4,h:1,scale:1});
    tick(.4);renderView(camera);
    return [detached,fixed,again===wreck,!again.userData.detached,scrap.count===parts.length,
      renderer.getContext().getError()];
  });
  assert.deepEqual(r,[true,true,true,true,true,0]);
});

test('An unseen base emits nothing and tactical smoke thins over a visible target',async t=>{
  const p=await field(t);
  const r=await p.evaluate(()=>{
    document.querySelector('input[value=skirmish]').checked=true;startGame();
    const b=rival.buildings.find(o=>!recon.nearby(o.x,o.z));
    const strike=()=>{
      ordnance.ignite(b.x,b.z,1,'structure');
      impacts.spray('metal',b.x,1,b.z,1,0);tick(.1);
    };
    strike();const hidden=counts();
    player.pos.set(b.x,0,b.z);
    squad.command=true;strike();
    const seen=counts(),visibility=effect('Drifting soot').material.uniforms.visibility;
    const highView=visibility.value;
    squad.command=false;tick(0);
    return [hidden,seen[0]>0,seen[2]>0,visibility.value>highView];
  });
  assert.deepEqual(r,[[0,0,0],true,true,true]);
});
