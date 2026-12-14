'use strict';
const {test,assert,game}=require('./browser.cjs');

test('wreck flames flicker, embers rise and the last smoke drifts away after the fire dies',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    startGame();
    const {flames,coals,smoke,fade,batches}=wreckage;
    const random=Math.random;
    let draws=0;
    Math.random=()=>{draws++;return random();};
    try{
      leaveWreck({x:3,z:4,h:.7,scale:1});
      const sample=dt=>{
        updateWreckage(dt);
        return {
          shape:Array.from(flames.instanceMatrix.array.slice(0,16)),
          emberY:coals.instanceMatrix.array[2*16+13],
          smokeX:smoke.instanceMatrix.array[12],
          smokeY:smoke.instanceMatrix.array[13],
          opacity:fade.array.slice(0,smoke.count).reduce((a,b)=>a+b,0)
        };
      };
      const before=sample(.06),after=sample(.21);
      const peak=sample(2.2);
      const tail=sample(2.3);
      const smolder=flames.count===0 && coals.count===0 && tail.opacity>0 && tail.opacity<peak.opacity;
      updateWreckage(1.3);
      return {
        flicker:before.shape.some((v,i)=>v!==after.shape[i]),
        rising:after.emberY>before.emberY && after.smokeY>before.smokeY,
        drifting:after.smokeX>before.smokeX,smolder,
        gone:batches.every(m=>!m.count),sprites:particles.length,draws
      };
    }finally{Math.random=random;}
  });
  assert.deepEqual(result,{flicker:true,rising:true,drifting:true,smolder:true,gone:true,sprites:0,draws:0});
});

test('wreck batches stay bounded and respond to quality, rain and night lighting',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    startGame();
    const {coals,flames,batches}=wreckage;
    const counts=()=>batches.map(m=>m.count);
    const render=()=>{
      renderer.render(scene,camera);
      return [renderer.info.render.calls,renderer.info.memory.geometries,renderer.info.memory.textures];
    };
    applyGraphics('low','clear');
    leaveWreck({x:3,z:4,h:.6,scale:1});
    updateWreckage(.8);
    const low=coals.count,day=coals.instanceColor.array[0];
    applyGraphics('medium','night');updateWreckage(0);
    const glows=coals.instanceColor.array[0]>day;
    const dry=flames.instanceMatrix.array[0];
    applyGraphics('medium','rain');updateWreckage(0);
    const damp=flames.instanceMatrix.array[0]<dry;
    applyGraphics('ultra','clear');updateWreckage(0);
    const rich=coals.count>low,one=render();
    for(let i=0;i<32;i++)leaveWreck({x:3+i%5,z:4,h:.2*i,scale:1.55});
    updateWreckage(2.25);
    const many=render();
    const bounded=batches.every(m=>m.isInstancedMesh && m.count>0 && m.count<=m.instanceMatrix.count);
    startGame();
    return {one,many,rich,damp,glows,bounded,reset:counts(),error:renderer.getContext().getError()};
  });
  assert.deepEqual(result.one,result.many);
  assert.ok(result.rich && result.damp && result.glows && result.bounded);
  assert.deepEqual(result.reset,[0,0,0,0]);
  assert.equal(result.error,0);
});
