'use strict';
const {test,assert,game}=require('./browser.cjs');

const choose=(page,root,field,value)=>page.locator(root+' [data-graphics="'+field+'"]').selectOption(value);

test('menu and pause share graphics choices, save them and recover from bad data',async t=>{
  const p=await game(t,960);
  for(const width of [960,1280]){
    await p.setViewportSize({width,height:720});
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#menu select,#btnStart')].every(el=>{
      const {left,right,top,bottom}=el.getBoundingClientRect();
      return left>=0 && top>=0 && right<=innerWidth && bottom<=innerHeight && el.clientWidth>=el.scrollWidth;
    })));
  }
  await choose(p,'#menu','quality','medium');
  await choose(p,'#menu','weather','rain');
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>[graphics,drizzle.visible,wetRoad.value,!!pipeline]),
    [{quality:'medium',weather:'rain'},true,1,false]);
  await p.click('#btnStart');
  await p.keyboard.press('p');
  const time=await p.evaluate(()=>state.time);
  await choose(p,'#pausedTag','quality','ultra');
  await choose(p,'#pausedTag','weather','night');
  assert.deepEqual(await p.evaluate(()=>[state.paused,state.time,workLights.visible,headlamp.visible,
    drizzle.visible,wetRoad.value,!!pipeline===supportsHDR]),[true,time,true,true,false,0,true]);
  await p.click('#resume');
  await p.waitForFunction(time=>state.time>time,time);
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>graphics),{quality:'ultra',weather:'night'});
  await p.evaluate(()=>writeSave('graphics',{quality:'constructor',weather:['rain']}));
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>graphics),{quality:'high',weather:'clear'});
});

test('resolution limits, shadow maps, HDR fallback and resource reuse across quality changes',async t=>{
  const p=await game(t);
  await p.setViewportSize({width:1600,height:900});
  const result=await p.evaluate(()=>{
    state.seed=42;
    const counts=[];
    for(let cycle=0;cycle<3;cycle++){
      startGame();
      for(const [quality,weather] of [['low','clear'],['medium','dust'],['ultra','night'],['high','rain']]){
        applyGraphics(quality,weather);
        renderView(camera);
        counts.push([canvas.width,sun.shadow.map?.width||0,
          !!pipeline===(supportsHDR && qualityLevels[quality].post),
          renderer.getRenderTarget()===null,renderer.getContext().getError()]);
      }
      counts.push({...renderer.info.memory});
    }
    return counts;
  });
  assert.deepEqual(result.slice(0,4),[1280,1600,1600,1600].map((width,i)=>
    [width,[0,1024,4096,2048][i],true,true,0]));
  assert.deepEqual(result.slice(0,5),result.slice(5,10));
  assert.deepEqual(result.slice(0,5),result.slice(10));
  await p.addInitScript(()=>{
    const original=WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension=function(name){
      return name==='EXT_color_buffer_float'?null:original.call(this,name);
    };
  });
  await p.reload();
  await p.waitForFunction(()=>window.__api);
  assert.deepEqual(await p.evaluate(()=>{
    startGame();renderView(camera);
    return [supportsHDR,!!pipeline,renderer.getContext().getError(),state.mode];
  }),[false,false,0,'play']);
});

test('wet preview captures refresh with the map and never rerender the scene during play',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    let captures=0;
    const render=renderer.render.bind(renderer);
    renderer.render=(s,c)=>{
      if(s===scene && c!==preview && c!==camera)captures++;
      render(s,c);
    };
    applyGraphics('high','rain');
    drawMenu();updateWeather(.04);drawMenu();
    const repeated=[captures,puddleActive.value];
    previewMap(42);
    const changed=captures;
    state.arena='random';previewMap(42);
    const field=[captures,puddleActive.value];
    state.arena='yard';previewMap(42);
    const yard=captures;
    startGame();renderView(camera);renderView(camera);
    const playing=[captures,puddleActive.value,puddleImage.value===null];
    return [Number(supportsHDR),repeated,changed,field,yard,playing,renderer.getContext().getError()];
  });
  const [hdr]=result;
  assert.deepEqual(result,[hdr,[hdr,hdr],2*hdr,[2*hdr,0],3*hdr,[3*hdr,0,true],0]);
});

test('changing conditions preserves all three layouts, weather pauses and effects expire on reset',async t=>{
  const p=await game(t);
  for(const arena of ['Switchyard 12','Random field','Depot 07']){
    await p.getByText(arena,{exact:true}).click();
    const result=await p.evaluate(()=>{
      const layout=()=>JSON.stringify(obstacles.map(o=>[o.kind,o.x,o.z,o.hw,o.hd]));
      const before=layout();
      applyGraphics('medium','dust');
      const first=wind.children[0].position.x;
      updateWeather(.04);drawMenu();
      const moving=wind.visible && first!==wind.children[0].position.x;
      applyGraphics('high','rain');drawMenu();
      return [layout()===before,moving,renderer.getContext().getError()];
    });
    assert.deepEqual(result,[true,true,0]);
  }
  await p.click('#btnStart');
  const paused=await p.evaluate(()=>{
    const d=player.mesh.userData;
    animateTreads(player.mesh,{x:0,z:5},0,.04);
    for(let i=0;i<16;i++)debris(1,2,1);
    animateDebris(.04);
    togglePause();
    return [d.travel>0,!!d.chassis.rotation.x,chips.count,fragments.length,heat.t>0,drops[1]];
  });
  assert.deepEqual(paused.slice(0,5),[true,true,128,128,true]);
  await p.waitForTimeout(110);
  assert.equal(await p.evaluate(()=>drops[1]),paused[5]);
  assert.deepEqual(await p.evaluate(()=>{
    animateDebris(2);
    const expired=chips.count;
    debris(0,0,1);animateDebris(.05);
    startGame();
    const d=player.mesh.userData;
    return [expired,chips.count,fragments.length,heat.t,d.travel,d.chassis.rotation.x];
  }),[0,0,0,0,0,0]);
});
