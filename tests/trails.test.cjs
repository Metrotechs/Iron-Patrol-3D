'use strict';
const {test,assert,game}=require('./browser.cjs');

test('depot and rail surfaces, paired tread prints, fading and persistence',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    startGame();
    state.arena='depot';
    const paved=[isPaved(0,30),isPaved(35,35)];
    state.arena='yard';paved.push(isPaved(11,0),isPaved(11,15),isPaved(0,15));
    // Isolate the paired draw and compare real pixels at both tread centres
    // and between the belts. No dependence on the terrain texture or shadows.
    const target=new THREE.WebGLRenderTarget(128,128);
    const cam=new THREE.OrthographicCamera(-2,2,2,-2,.1,20);
    cam.position.set(0,10,0);cam.up.set(0,0,-1);cam.lookAt(0,0,0);
    cam.layers.set(3);treadMesh.layers.set(3);
    const oldBackground=scene.background;
    scene.background=new THREE.Color('white');
    const pixels=new Uint8Array(128*128*4);
    function print(){
      renderer.setRenderTarget(target);renderer.render(scene,cam);
      renderer.readRenderTargetPixels(target,0,0,128,128,pixels);
      renderer.setRenderTarget(null);
      return [29,64,99].map(x=>{
        for(let y=51;y<76;y++)if(pixels[(y*128+x)*4]<230)return true;
        return false;
      });
    }
    const samples=[];
    for(const [arena,weather] of [['depot','clear'],['random','cycle'],['random','rain'],['yard','snow']]){
      state.arena=arena;graphics.weather=weather;
      resetTrails();
      const a={};
      stampTracks(a,{x:0,z:-.5},0,1);
      stampTracks(a,{x:0,z:.5},0,1);
      stampTracks(a,{x:0,z:10},0,1); // teleport creates no stripe
      const row=[traces.stamps[0].surface,treadMesh.count,print()];
      updateTrails(20);row.push(print());
      updateTrails(90);row.push(print());
      samples.push(row);
    }
    target.dispose();treadMesh.layers.set(0);scene.background=oldBackground;
    return {paved,samples,error:renderer.getContext().getError()};
  });
  const pair=[true,false,true],gone=[false,false,false];
  assert.deepEqual(result,{paved:[true,false,true,false,true],samples:[
    ['pavement',1,pair,gone,gone],['dirt',1,pair,pair,gone],
    ['mud',1,pair,pair,gone],['snow',1,pair,pair,gone]
  ],error:0});
});

test('dust drifts, spray falls, bounded pools pause and clear without gameplay randomness',async t=>{
  const p=await game(t);
  const report=await p.evaluate(()=>{
    startGame();
    state.arena='random';
    const actor={h:0,vel:{x:0,z:0},dustT:0},pos={x:0,z:0};
    const random=Math.random;
    Math.random=()=>{throw new Error('visual effect consumed gameplay randomness');};
    const count=()=>[treadMesh.count,settledTracks.count,wakeMesh.count];
    let dust,spray;
    try{
      emitTrail(actor,pos,.2,1);
      if(wakeCount)throw new Error('idle vehicle emitted dust');
      actor.vel.z=8;
      emitTrail(actor,pos,.2,1);updateTrails(1);
      dust=wakeCount===2 && wakePool[0].x<0 && wakePool[1].x>0 && wakePool[1].z<0;
      updateTrails(3);
      graphics.weather='rain';actor.vel.z=-8;
      emitTrail(actor,pos,1,1);updateTrails(.02);
      spray=wakePool.slice(0,wakeCount).some(q=>q.spray && q.z>0) &&
        wakePool.slice(0,wakeCount).some(q=>q.drop && q.vy>0);
      updateTrails(.9);
      if(wakeCount)throw new Error('wet spray did not settle');
      for(let i=0;i<2200;i++){
        pos.z=i%40;
        stampTracks(actor,pos,0,1);emitTrail(actor,pos,1,1);
      }
      updateTrails(.01);
    }finally{Math.random=random;}
    renderView(camera);
    const peak=count(),clock=trailTime.value;
    togglePause();
    return {dust,spray,peak,clock,error:renderer.getContext().getError()};
  });
  assert.deepEqual(report.peak,[320,1280,192]);
  assert.ok(report.dust && report.spray);
  assert.equal(report.error,0);
  await p.waitForTimeout(90);
  assert.equal(await p.evaluate(()=>trailTime.value),report.clock);
  assert.deepEqual(await p.evaluate(()=>{
    startGame();
    return [treadMesh.count,settledTracks.count,wakeMesh.count,trailTime.value,player.lastTrack];
  }),[0,0,0,0,null]);
});
