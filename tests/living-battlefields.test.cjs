'use strict';
const {test,assert,game}=require('./browser.cjs');

async function stage(t,touch=false){
  const p=await game(t,844,390,touch);
  await p.evaluate(()=>{
    cancelAnimationFrame(pendingFrame);pendingFrame=null;queueFrame=()=>{};
    state.seed=42;Math.random=seededVisuals(2028);
    startGame();
    window.fieldPixel=(x,z)=>{
      const {data,width}=battlefieldWear.uniforms.fieldWear.value.image;
      const i=(Math.floor((z/240+.5)*width)*width+Math.floor((x/240+.5)*width))*4;
      return Array.from(data.slice(i,i+4));
    };
  });
  return p;
}

test('A driven rut and a shell crater shade the ground and survive ten minutes of match time',async t=>{
  const p=await stage(t);
  const r=await p.evaluate(()=>{
    resetRun(false,false,'random');
    applyGraphics('high','snow');
    for(const e of enemies)e.mesh.visible=false;
    player.mesh.visible=false;
    camera.position.set(17,4,28);camera.lookAt(14,0,21);
    const pixel=()=>{
      renderView(camera);
      const gl=renderer.getContext(),rgba=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      return rgba;
    };
    const before=pixel(),height=landscape.at(14.08,22),size=obstacles.length;
    const random=Math.random;
    Math.random=()=>{throw Error('Used gameplay randomness');};
    try{
      const p=new THREE.Vector3(13,0,22);
      player.lastTrack=null;
      stampTracks(player,p,0,1);
      p.z+=1.4;stampTracks(player,p,0,1);
      battlefieldWear.crater(15.1,20.5,1.2);
      battlefieldWear.update(.18);
    }finally{Math.random=random;}
    const after=pixel();
    let changed=0;
    for(let i=0;i<before.length;i+=4)if(Math.abs(before[i]-after[i])>=10)changed++;
    const rut=fieldPixel(14.08,22.7),hole=fieldPixel(15.1,20.5);
    battlefieldWear.update(600);
    const survives=fieldPixel(15.1,20.5);
    const rubble=scene.getObjectByName('Battlefield rubble');
    const physical=[landscape.at(14.08,22)===height,obstacles.length===size];
    startGame();
    return {rut,hole,survives,changed,physical,clear:[fieldPixel(15.1,20.5),rubble.count],
      gl:renderer.getContext().getError()};
  });
  assert.ok(r.rut[0]>25 && r.hole[2]>150 && r.changed>200,JSON.stringify(r));
  assert.deepEqual(r.hole,r.survives);
  assert.deepEqual(r.physical,[true,true]);
  assert.deepEqual(r.clear,[[0,0,0,0],0]);
  assert.equal(r.gl,0);
});

test('Landscape tires create a bounded puddle wake, and rain puddles recede when the sky clears',async t=>{
  const p=await stage(t,true);
  const r=await p.evaluate(()=>{
    applyGraphics('medium','rain');
    const timing=battlefieldWear.uniforms.surfaceWeather.value;
    const initial=timing.x;
    for(let i=0;i<24;i++)battlefieldWear.update(1);
    const wet=timing.x;
    // The paved apron in front of the Depot is an ordinary drive surface.
    const here=Array.from({length:12},(_,i)=>i-6).find(x=>isPaved(x,0));
    player.pos.set(here,0,0);
    player.vel.set(0,0,7);player.dustT=0;
    emitTrail(player,player.pos,.02,1);
    battlefieldWear.ripple(here,0,0,1);
    battlefieldWear.update(.2);
    const wake=scene.getObjectByName('Puddle wakes');
    const first=wake.count;
    for(let i=0;i<100;i++)battlefieldWear.ripple(here,0,0,1);
    battlefieldWear.update(.15);
    const full=wake.count;
    renderView(camera);
    settings.reducedShake=true;battlefieldWear.update(.1);
    const still=wake.count;
    applyGraphics('medium','clear');
    for(let i=0;i<90;i++)battlefieldWear.update(1);
    return [initial,wet,first,full,still,timing.x,renderer.getContext().getError()];
  });
  assert.equal(r[0],0);
  assert.ok(r[1]>.4 && r[2]>0,JSON.stringify(r));
  assert.deepEqual(r.slice(3),[14,0,0,0]);
});

test('Parked armor gathers snow and rain washes mud away, without advancing weather during renders',async t=>{
  const p=await stage(t);
  const r=await p.evaluate(()=>{
    applyGraphics('medium','snow');
    const weather=battlefieldWear.uniforms.surfaceWeather.value;
    const coat=player.mesh.userData.wear.coat;
    for(let i=0;i<120;i++){
      battleWear.update(.1);battlefieldWear.update(.1);
    }
    const packed=[coat.z,weather.y];
    applyGraphics('medium','rain');
    coat.y=.65;
    const stateBefore=weather.toArray();
    renderView(camera);renderView(camera);
    const paused=weather.toArray();
    for(let i=0;i<120;i++){
      battleWear.update(.1);battlefieldWear.update(.1);
    }
    return {packed,stateBefore,paused,wet:[coat.y,weather.x,weather.y],error:renderer.getContext().getError()};
  });
  assert.ok(r.packed[0]>.45 && r.packed[1]>.15,JSON.stringify(r));
  assert.deepEqual(r.stateBefore,r.paused);
  assert.ok(r.wet[0]===0 && r.wet[1]>.2 && r.wet[2]===0);
  assert.equal(r.error,0);
});

test('Fog conceals new enemy craters and exposed grass responds briefly to a blast',async t=>{
  const p=await stage(t);
  const r=await p.evaluate(()=>{
    resetRun(false,false,'random');applyGraphics('high','clear');
    squad.active=true;
    const site={x:ARENA-6,z:ARENA-6};
    battlefieldWear.crater(site.x,site.z,1);battlefieldWear.update(.1);
    const hidden=fieldPixel(site.x,site.z);
    squad.active=false;camera.position.set(11,2.5,14);camera.lookAt(8,0,10);
    battlefieldWear.crater(8,10,1);
    battlefieldWear.update(.07);
    const blasts=battlefieldWear.uniforms.grassBlasts.value;
    const gust=blasts.some(b=>b.w>.85);
    renderView(camera);
    battlefieldWear.update(1);
    return [hidden,gust,blasts.every(b=>!b.w),scene.getObjectByName('Meadow grass').count>0,
      renderer.getContext().getError()];
  });
  assert.deepEqual(r,[[0,0,0,0],true,true,true,0]);
});
