'use strict';
const {test,assert,game}=require('./browser.cjs');

test('adaptive resolution ignores spikes, stays bounded and restores at the same aim point',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    applyGraphics('high','clear');
    startGame();
    setAimCursor(770,415);computeAim();
    const initial=aimPoint.clone();
    let now=0;
    function feed(ms,frames){
      for(let i=0;i<frames;i++)sampleFrame(now+=ms);
      return canvas.width;
    }
    const sizes=[canvas.width];
    sampleFrame(0);
    sizes.push(feed(400,1),feed(16,125),feed(25,40),feed(25,40));
    sizes.push(feed(25,480));
    renderView(camera);
    computeAim();
    const scaled=[canvas.height,canvas.clientWidth,canvas.clientHeight,initial.distanceTo(aimPoint),graphics.quality];
    // Start on a sample boundary. At 16 ms, each full window is 63 frames.
    resetPacing();sampleFrame(now);
    sizes.push(feed(16,315),feed(16,63),feed(16,900));
    sizes.push(feed(25,200));
    adaptiveControl.click();
    sizes.push(canvas.width,feed(25,200));
    renderView(camera);
    return {sizes,scaled,error:renderer.getContext().getError()};
  });
  assert.deepEqual(result.scaled,[504,1280,720,0,'high']);
  assert.deepEqual(result.sizes,[1280,1280,1280,1280,1152,896,896,1024,1280,1024,1280,1280]);
  assert.equal(result.error,0);
});

test('sustained 55 FPS lowers scale, a stable 60 Hz display recovers',async t=>{
  const p=await game(t);
  const trace=await p.evaluate(()=>{
    startGame();let t=0;
    sampleFrame(t);
    function sample(hz,n){
      for(let i=0;i<n;i++)sampleFrame(t+=1000/hz);
      return pacing.scale;
    }
    const steps=[sample(55,56),sample(55,56),sample(59,400),sample(60,440)];
    return steps;
  });
  assert.deepEqual(trace,[1,.9,.9,1]);
});

test('static views sleep, wake for weather, resize and resume without advancing paused time',async t=>{
  const p=await game(t);
  await p.evaluate(()=>{
    window.draws=0;
    const draw=renderView;
    renderView=view=>{window.draws++;draw(view);};
  });
  const idle=async()=>{
    await p.waitForFunction(()=>pendingFrame===null);
    const before=await p.evaluate(()=>[draws,state.time]);
    await p.waitForTimeout(150);
    assert.deepEqual(await p.evaluate(()=>[draws,state.time]),before);
    return before;
  };
  assert.deepEqual(await idle(),[0,0]);
  const weather=p.locator('#menu [data-graphics="weather"]');
  await weather.selectOption('rain');
  await p.waitForFunction(()=>draws>=3);
  await weather.selectOption('clear');
  await idle();
  await p.click('#btnStart');
  await p.waitForFunction(()=>state.time>.1);
  await p.keyboard.press('p');
  const [paused,time]=await idle();
  await p.setViewportSize({width:1024,height:640});
  await p.waitForFunction(n=>draws>n,paused);
  const [resized]=await idle();
  await p.locator('#pausedTag [data-graphics="weather"]').selectOption('night');
  await p.waitForFunction(n=>draws>n,resized);
  assert.equal((await idle())[1],time);
  await p.click('#resume');
  await p.waitForFunction(t=>state.time>t,time);
  await p.evaluate(()=>offerPerk());
  await idle();
  await p.click('[data-perk="skip"]');
  await p.waitForFunction(()=>state.wave===4 && pendingFrame!==null);
  await p.evaluate(()=>{player.graceT=0;damagePlayer(200);});
  await p.locator('#over').waitFor();
  await idle();
  await p.click('#btnRestart');
  await p.waitForFunction(()=>state.time>.08);
});

test('performance display counts the scene, persists independently and resets on restart',async t=>{
  const p=await game(t);
  await p.click('#btnStart');
  await p.keyboard.press('F3');
  await p.waitForFunction(()=>frameStats.textContent.includes('draws'));
  assert.match(await p.locator('#frameStats').innerText(),/\d+ FPS · \d+\.\d ms\s+\d+×\d+ · [1-9]\d+ draws/);
  await p.keyboard.press('p');
  await p.uncheck('#adaptiveScale');
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>[adaptiveControl.checked,statsControl.checked]),[false,true]);
  await p.click('#btnStart');
  await p.waitForFunction(()=>frameStats.textContent.includes('1280×720'));
  await p.evaluate(()=>startGame());
  assert.equal(await p.locator('#frameStats').textContent(),'');
  await p.keyboard.press('F3');
  assert.equal(await p.isVisible('#frameStats'),false);
});

test('backgrounding a run clears held input and audio and requires resume',async t=>{
  const p=await game(t);
  await p.click('#btnStart');
  await p.keyboard.down('w');
  await p.waitForFunction(()=>player.vel.length()>.5);
  await p.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));});
  await p.waitForFunction(()=>!AU.ctx || AU.ctx.state==='suspended');
  const paused=await p.evaluate(()=>[state.paused,pendingFrame,keys.KeyW,MUS.timer,state.time]);
  assert.deepEqual(paused.slice(0,4),[true,null,false,null]);
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await p.waitForTimeout(120);
  assert.deepEqual(await p.evaluate(()=>[state.time,pendingFrame]),[paused[4],null]);
  // Resume via a user gesture to re-enable Web Audio.
  await p.click('#resume');
  await p.waitForFunction(t=>state.time>t && (!AU.ctx || AU.ctx.state==='running'),paused[4]);
});
