'use strict';
const {test,assert,game}=require('./browser.cjs');

test('The road and both air beams change real night pixels without another scene draw',async t=>{
  const page=await game(t,844,390,true);
  const result=await page.evaluate(()=>{
    if(!supportsHDR)return null;
    state.seed=42;startGame();resetRun(false,false,'depot');
    applyGraphics('high','night');state.paused=true;weatherClock.value=3;
    camera.position.set(1,4.5,15);camera.lookAt(0,1.8,-7);
    const render=renderer.render.bind(renderer),gl=renderer.getContext();
    let scenes=0;
    function pixels(which){
      renderer.render=(sceneOrQuad,view)=>{
        if(sceneOrQuad===scene)scenes++;
        const u=sceneOrQuad.material?.uniforms;
        if(renderer.getRenderTarget() || !u?.coneCount)return render(sceneOrQuad,view);
        const saved=u.coneSources.value;
        u.coneSources.value=saved.map(v=>v.w*which>0?new THREE.Vector4(v.x,v.y,v.z,0):v);
        try{render(sceneOrQuad,view);}finally{u.coneSources.value=saved;}
      };
      try{renderView(camera);}finally{renderer.render=render;}
      const data=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    }
    const both=pixels(0),withoutYard=pixels(1),withoutTank=pixels(-1);
    function changed(frame){
      let count=0;
      for(let i=1;i<both.length;i+=4)if(both[i]-frame[i]>4)count++;
      return count;
    }
    return [scenes,changed(withoutYard),changed(withoutTank),gl.getError()];
  });
  if(!result)return t.skip('No HDR support');
  t.diagnostic(JSON.stringify(result));
  assert.ok(result[1]>300 && result[2]>80);
  assert.equal(result[0],3);
  assert.equal(result[3],0);
});

test('Sweeps follow weather, motion settings and visible cover, and turn off above the battlefield',async t=>{
  const p=await game(t,800,450);
  await p.emulateMedia({reducedMotion:'no-preference'});
  const result=await p.evaluate(()=>{
    if(!supportsHDR)return null;
    state.seed=42;startGame();resetRun(false,false,'depot');
    applyGraphics('high','night');
    const u=fieldLighting.uniforms;
    camera.position.set(0,3,7);camera.lookAt(0,1,0);
    function frame(time){
      weatherClock.value=time;fieldLighting.prepare(camera);
      return u.coneAxes.value[0].clone();
    }
    settings.reducedShake=false;
    const moving=!frame(1).equals(frame(5));
    settings.reducedShake=true;
    const axis=frame(1),frozen=axis.equals(frame(5));
    const source=u.coneSources.value[0];
    const wall={alive:true,block:true,known:false,kind:'rival',hw:.6,hd:.6,h:7,
      x:source.x+axis.x*4,z:source.z+axis.z*4};
    state.duel=true;rival.buildings.push(wall);
    const hidden=frame(2).equals(axis);
    wall.known=true;
    const clipped=frame(2).w<4;
    wall.h=.2;
    const over=frame(2).equals(axis);
    rival.buildings.pop();state.duel=false;
    const counts=[];
    function count(){fieldLighting.prepare(camera);counts.push(u.coneCount.value);}
    count();
    camera.position.y=36;count();camera.position.y=3;
    squad.command=true;count();squad.command=false;
    for(const [q,w] of [['high','clear'],['high','rain'],['medium','night'],['low','storm'],['high','storm']]){
      applyGraphics(q,w);count();
    }
    fieldLighting.reset();counts.push(u.coneCount.value);
    return {moving,frozen,hidden,clipped,over,counts};
  });
  if(!result)return t.skip('No HDR support');
  assert.deepEqual(result,{moving:true,frozen:true,hidden:true,clipped:true,over:true,counts:[4,0,0,0,2,0,0,4,0]});
});

test('A helicopter beam follows its banked lens, freezes with reduced motion and stays hidden with the aircraft',async t=>{
  const p=await game(t,800,450);
  const checks=await p.evaluate(()=>{
    document.querySelector('input[value=commander]').checked=true;
    startGame();waveDelayT=999;
    const f=airWing.start();
    f.y=8;f.bank=.21;f.pitch=.12;f.heading=1.3;
    camera.position.set(6,5,14);camera.lookAt(0,4,0);
    const rows=[];
    for(const q of ['medium','high']){
      applyGraphics(q,'night');weatherClock.value=7;settings.reducedShake=true;
      f.visible=true;airArt.pose(f,0);renderView(camera);
      const lens=f.mesh.localToWorld(new THREE.Vector3(0,-.475,2.076));
      const tip=f.beam.localToWorld(new THREE.Vector3(0,.5,0));
      const aligned=tip.distanceTo(lens)<.001 && f.beam.visible;
      f.visible=false;airArt.pose(f,0);
      rows.push([aligned,f.beam.material.uniforms.phase.value,f.beam.visible,renderer.getContext().getError()]);
    }
    return rows;
  });
  assert.deepEqual(checks,Array(2).fill([true,0,false,0]));
});
