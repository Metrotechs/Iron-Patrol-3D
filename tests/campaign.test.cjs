'use strict';
const {test,assert,game}=require('./browser.cjs');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

test('Night Relay opens locked, rejects broken saves and restores a chosen solo map after pause',async t=>{
  const p=await game(t);
  await p.evaluate(()=>writeSave('nightRelay',[{time:-2,kills:1},{time:3,kills:2}]));
  await p.reload();
  await p.click('input[value=yard]+span');
  await p.fill('#mapSeed','FEEDBEEF');
  await p.click('#campaignPlay');
  assert.ok(await p.isDisabled('[data-mission="1"]'));
  assert.ok(await p.isDisabled('[data-mission="2"]'));
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>!missionBoard.visible);
  assert.deepEqual(await p.evaluate(()=>{
    campaign.launch(2);
    return [state.mode,document.activeElement.id,campaign.unlocked];
  }),['menu','campaignPlay',0]);
  await p.click('#campaignPlay');
  await p.click('#launchMission');
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.time,graphics.weather,state.arena,campaign.relays.length]),
    ['film',0,'night','depot',2]);
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>state.mode==='play');
  await p.keyboard.press('p');
  assert.ok(await p.isVisible('#pausedTag'));
  assert.match(await p.textContent('#recentReward'),/relay A/);
  await p.selectOption('#pausedTag [data-graphics=quality]','medium');
  await p.click('#exitPatrol');
  await p.click('#exitPatrol');
  assert.deepEqual(await p.evaluate(()=>[state.mode,state.arena,seedCode(state.seed),campaign.active,
    campaign.relays.length,readSave('graphics').weather,graphics.weather,graphics.quality,missionFilm.active]),
    ['menu','yard','FEEDBEEF',false,0,'clear','clear','medium',false]);
  await p.click('#onlinePlay');
  assert.ok(await p.isVisible('#netHost'));
  await p.click('#netCancel');
  await p.click('#btnStart');
  assert.deepEqual(await p.evaluate(()=>[state.mode,squad.active,arenaName(),campaign.active]),
    ['play',false,'Switchyard 12',false]);
});

test('Timers stay frozen during every intro and the signoff, including reduced motion and a repeated skip',async t=>{
  const p=await game(t);
  const data=await p.evaluate(()=>{
    settings.reducedShake=true;
    const results=[];
    for(let i=0;i<3;i++){
      if(i)campaign.records[i-1]={time:31,kills:1};
      campaign.launch(i);
      const pos=camera.position.clone(),captions=new Set();
      const speed=()=>[state.time,waveDelayT,strategy.credits,rival.nextRaid];
      const before=speed();
      let stationary=true;
      for(let f=0;f<304;f++){
        missionFilm.frame(1/30);
        if(f<94 && camera.position.distanceTo(pos)>.001)stationary=false;
        captions.add(document.querySelector('#filmCaption').textContent);
      }
      const clocks=JSON.stringify(before)===JSON.stringify(speed());
      const active=missionFilm.active;
      while(missionFilm.active)missionFilm.frame(.05);
      missionFilm.skip();
      results.push([active,stationary,clocks,captions.size,state.mode,state.time,graphics.weather]);
      if(i<2)returnToMenu();
    }
    state.time=38;
    rival.hit(rival.hq,10000);
    results.push([state.victory,state.mode,!!readSave('nightRelay')[2],missionFilm.active]);
    for(let f=0;f<160 && missionFilm.active;f++)missionFilm.frame(.05);
    results.push([state.mode,state.time,missionFilm.active,document.body.classList.contains('filming')]);
    return results;
  });
  assert.deepEqual(data,[
    [true,true,true,3,'play',0,'night'],[true,true,true,3,'play',0,'rain'],
    [true,true,true,3,'play',0,'clear'],[true,'film',true,true],['over',38,false,false]
  ]);
});

test('The two relays must be held in order without leaving the circle, then progress survives reload',async t=>{
  const p=await game(t);
  const first=await p.evaluate(()=>{
    campaign.launch(0);missionFilm.skip();
    const [a,b]=campaign.relays;
    const enter=(target,n)=>{
      player.pos.set(target.x,0,target.z);
      for(let i=0;i<n;i++){state.time+=.05;campaign.update(.05);}
    };
    enter(b,80);
    const locked=b.progress;
    enter(a,30);
    const partial=a.progress;
    enter({x:0,z:0},1);
    const reset=a.progress;
    enter(a,61);enter(b,61);
    return [locked,partial,reset,state.mode,campaign.records[0].time,campaign.unlocked,
      commandBests.depot,readSave('map')];
  });
  assert.equal(first[0],0);
  assert.ok(Math.abs(first[1]-.5)<.001);
  assert.deepEqual(first.slice(2,4),[0,'over']);
  assert.deepEqual(first.slice(5),[1,null,{}]);
  await p.reload();
  await p.click('#campaignPlay');
  assert.equal(await p.textContent('#missionTitle'),'Hold the Line');
  await p.click('[data-mission="0"]');
  await p.click('#launchMission');
  await p.keyboard.press('Space');
  await p.evaluate(()=>{
    state.time=99;
    for(const q of campaign.relays){
      player.pos.set(q.x,0,q.z);
      for(let k=0;k<61;k++)campaign.update(.05);
    }
  });
  assert.equal(await p.evaluate(()=>campaign.records[0].time),first[4]);
  await p.click('#backMenu');
  assert.ok(await p.isVisible('#missionBoard'));
  assert.equal(await p.isDisabled('[data-mission="2"]'),true);
});

test('The yard waits for power after wave three and a lost HQ restarts the same mission',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    campaign.records[0]={time:34,kills:1};
    campaign.launch(1);missionFilm.skip();
    const start=[waveDelayT,graphics.weather,waveSize(1),waveSize(2),waveSize(3)];
    strategy.hit(strategy.hq,1000);
    gameOver();
    return [start,state.victory,campaign.unlocked,campaign.records[1]];
  });
  assert.deepEqual(result,[[25,'rain',3,4,5],false,1,null]);
  await p.click('#btnRestart');
  await p.click('#skipFilm');
  const win=await p.evaluate(()=>{
    waveDelayT=0;
    state.wave=3;state.time=75;
    for(let i=0;i<600;i++)campaign.update(1/30);
    const held=[state.mode,state.wave,state.spawnQueue,campaign.unlocked,industry.living()];
    const o=strategy.ore[0],b=strategy.place('extractor',o.x,o.z);
    strategy.work(b,8);
    campaign.update(.05);
    return [held,state.mode,state.victory,campaign.unlocked,strategyBests.yard];
  });
  assert.deepEqual(win,[['play',3,0,1,3],'over',true,2,null]);
});

test('Freight pays once, the final result survives late damage and solo records remain untouched',async t=>{
  const p=await game(t);
  const data=await p.evaluate(()=>{
    for(let i=0;i<2;i++)campaign.records[i]={time:34,kills:1};
    campaign.launch(2);missionFilm.skip();
    state.time=29.99;campaign.update(.05);
    const before=strategy.credits;
    state.time=30.01;
    for(let i=0;i<90;i++)campaign.update(.05);
    const gain=strategy.credits-before;
    rival.hit(rival.hq,1000);
    strategy.hit(strategy.hq,1000);
    missionFilm.skip();missionFilm.skip();
    return [gain,state.mode,state.victory,strategy.hq.alive,skirmishBests.random,
      campaign.records.map(m=>!!m),document.querySelector('#over h2').textContent];
  });
  assert.deepEqual(data,[180,'over',true,true,null,[true,true,true],'Signal restored']);
  await p.click('#btnRestart');
  assert.deepEqual(await p.evaluate(()=>[state.mode,campaign.active,squad.active,strategy.active,rival.active]),
    ['menu',false,false,false,false]);
  await p.reload();
  await p.click('#campaignPlay');
  assert.equal(await p.textContent('#missionTitle'),'Last Broadcast');
  assert.equal(await p.textContent('#launchMission span'),'Replay mission');
});

for(const [width,height] of [[568,320],[844,390]]){
  test('Campaign touch controls, objective orders and rotation at '+width+'×'+height,async t=>{
    const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',
      args:['--mute-audio','--enable-unsafe-swiftshader']});
    t.after(()=>browser.close());
    const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
    await p.tap('#campaignPlay');
    await p.tap('#launchMission');
    await p.tap('#skipFilm');
    await p.tap('#missionTarget');
    await p.waitForFunction(()=>Math.abs(camTarget.x+20)<.2 && Math.abs(camTarget.z+32)<.2);
    await p.touchscreen.tap(width/2,height/2);
    await p.waitForFunction(()=>squad.units.every(u=>u.order));
    await p.setViewportSize({width:height,height:width});
    await p.waitForFunction(()=>state.paused);
    await p.setViewportSize({width,height});
    await p.tap('#resume');
    await p.waitForFunction(()=>!state.paused);
    assert.ok(await p.evaluate(()=>squad.command && campaign.index===0));
    assert.deepEqual(errors,[]);
  });
}

test('All three missions can be cleared in sequence with normal production, movement and damage',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    AU.muted=true;
    const result=[],dt=1/30;
    function play(seconds,done){
      for(let j=0;j<seconds*30 && state.mode==='play' && !done?.();j++){
        updateSolo(dt);
        updateParticles(dt);updateTraces(dt);
        if(state.mode==='play'){
          updateCamera(dt);
          if(j%4===0)recon.update();
        }
      }
    }
    for(let i=0;i<3;i++){
      Math.random=randomFor(1);
      if(i===0)campaign.launch(0);else campaign.advance();
      if(!missionFilm.active)throw Error('Expected intro '+i);
      missionFilm.skip();
      if(i===0){
        for(const q of campaign.relays){
          orderSquad(q.x,q.z);
          play(30,()=>!q.active);
        }
      }else{
        const {x,z}=strategy.ore[0];
        if(!strategy.place('extractor',x,z))throw Error('Extractor blocked');
        if(i===1){
          strategy.place('plant',-16,10);
          strategy.place('sentry',-6,-6);
          // Use the preparation window to power up before the first crossing.
          play(20);
          if(!strategy.place('sentry',6,-6))throw Error('Second sentry blocked');
          play(145);
        }else{
          strategy.place('plant',-12,14);
          const factory=strategy.place('factory',12,6);
          for(let j=0;j<100 && squad.units.length<6 && state.mode==='play';j++){
            if(factory.powered && !industry.reason(factory,'patrol'))industry.start(factory,'patrol');
            play(1);
          }
          selectSquad(squad.units);
          orderAssault(rival.hq);
          play(80);
          if(missionFilm.active)missionFilm.skip();
        }
      }
      if(!state.victory)throw Error('Mission '+i+' ended at '+state.time+'s in '+state.mode+' with '+state.kills+' kills');
      result.push([campaign.index,state.mode,campaign.unlocked,!!campaign.records[i]]);
    }
    return result;
  });
  assert.deepEqual(result,[[0,'over',1,true],[1,'over',2,true],[2,'over',2,true]]);
});
