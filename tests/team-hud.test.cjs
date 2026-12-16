'use strict';
const {test,assert,game}=require('./browser.cjs');

// Run the host path with a scripted second peer so the camera, vote and ping
// controls are real. Stop the simulation after the first partner selection.
async function deploy(t,width,height,large=false){
  const p=await game(t,width,height,height<500);
  await p.evaluate(large=>{
    state.arena='depot';
    mapSeed.value='0000002A';
    window.signals=[];
    peerLink.send=m=>{if(m.type==='marker')signals.push(m);return true;};
    online.prepare(0,large,'coop');
    peerLink.onOpen();
    peerLink.onMessage({type:'joined',version:3,designs:true});
    online.ready();
    peerLink.onMessage({type:'ready',round:0});
    peerLink.onMessage({type:'loaded',round:1});
    if(online.phase!=='playing')throw Error('Match setup failed');
    window.receive=m=>peerLink.onMessage({...m,round:1});
    receive({type:'selection',rows:[[2,squad.units[1].remote.generation]]});
    online.frame(.12);
    online.frame=()=>{};
    window.orders=0;
    online.units=()=>orders++;
    updateHUD();
  },large);
  return p;
}

async function layout(p,paused=false){
  const issues=await p.evaluate(paused=>{
    const errors=[],bounds=[];
    const selector=paused?'#resume,#exitPatrol,#teamLeave,#pauseHit,#recentReward,.graphicsControls':
      '#commandDock button,#orderHint,#basePanel,#minimap,#touchPause,#touchFull';
    for(const el of document.querySelectorAll(selector)){
      const name=el.id||el.textContent,box=el.getBoundingClientRect();
      if(!box.width || !box.height)continue;
      if(box.left<0 || box.right>innerWidth || box.top<0 || box.bottom>innerHeight)errors.push(name+' clipped');
      if(el.tagName==='BUTTON' && (box.width<44 || box.height<44 || el.scrollWidth>el.clientWidth+1))errors.push(name+' size');
      for(const [other,r] of bounds)if(Math.min(box.right,r.right)>Math.max(box.left,r.left)+1 &&
        Math.min(box.bottom,r.bottom)>Math.max(box.top,r.top)+1)errors.push(name+' overlaps '+other);
      bounds.push([name,box]);
    }
    return errors;
  },paused);
  assert.deepEqual(issues,[]);
  assert.ok(await p.isVisible(paused?'#teamLeave':'#teamPing'));
}

test('Partner diamonds, desktop world pings, cancellation and match-time fade',async t=>{
  const p=await deploy(t,1280,720);
  await layout(p);
  assert.match(await p.textContent('#raidStatus'),/^Co-op · /);
  assert.equal(await p.locator('#squadRoster button.partner b').textContent(),'2');
  assert.equal(await p.locator('#squadRoster button.partner').getAttribute('aria-pressed'),'false');
  await p.keyboard.press('v');
  assert.equal(await p.getAttribute('#teamPing','aria-pressed'),'true');
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>[state.paused,teamHUD.armed,signals.length]),[false,false,0]);
  await p.keyboard.press('v');
  await p.mouse.click(640,360);
  assert.deepEqual(await p.evaluate(()=>[signals.length,orders,baseUI.open,teamHUD.armed,
    Array.from(squad.selected,u=>u.id)]),[1,0,false,false,[1,3]]);
  assert.deepEqual(await p.evaluate(()=>{
    const g=markers;
    const sample=()=>{
      g.clearRect(0,0,innerWidth,innerHeight);
      teamHUD.draw(g);
      return g.getImageData(g.canvas.width/2,g.canvas.height/2,1,1).data[3];
    };
    const initial=sample();
    state.time+=5.5;
    const fading=sample();
    state.time+=1;
    return [initial,fading>0 && fading<initial,sample()];
  }),[255,true,0]);
  await p.evaluate(()=>{teamHUD.partner([]);updateHUD();});
  assert.equal(await p.locator('#squadRoster button.partner').count(),0);
  await p.keyboard.press('v');
  await p.keyboard.press('p');
  assert.equal(await p.evaluate(()=>teamHUD.armed),false);
  await layout(p,true);
  await p.click('#exitPatrol');
  assert.equal(await p.textContent('#exitPatrol'),'Confirm vote');
  await p.click('#exitPatrol');
  assert.equal(await p.textContent('#exitPatrol'),'Withdraw vote');
  await p.click('#exitPatrol');
  assert.equal(await p.evaluate(()=>online.voted),false);
  await p.evaluate(()=>{
    receive({type:'resign',value:true,pauseId:1});
    receive({type:'resign',value:false,pauseId:1});
    receive({type:'resign',value:false,pauseId:1});
  });
  assert.equal(await p.evaluate(()=>online.partnerVoted),false);
  await p.evaluate(()=>receive({type:'resign',value:true,pauseId:1}));
  assert.match(await p.textContent('#recentReward'),/Partner voted/);
  await p.click('#resume');
  assert.equal(await p.evaluate(()=>online.partnerVoted),false);
  await p.keyboard.press('p');
  await p.evaluate(()=>receive({type:'resign',value:true,pauseId:1}));
  assert.equal(await p.evaluate(()=>online.partnerVoted),false);
});

test('Landscape minimap pings and confirmed team departure at phone widths',async t=>{
  const p=await deploy(t,844,390,true);
  for(const [width,height] of [[844,390],[568,320]]){
    await p.setViewportSize({width,height});
    await layout(p);
    await p.tap('#teamPing');
    await p.tap('#minimap');
    assert.deepEqual(await p.evaluate(()=>[orders,teamHUD.armed]),[0,false]);
    await p.tap('#touchPause');
    await layout(p,true);
    if(width===844){
      assert.deepEqual(await p.evaluate(()=>{
        drawMinimap();
        return [signals.length,...mm.getImageData(75,75,1,1).data];
      }),[1,105,247,255,255]);
      await p.tap('#resume');
    }
  }
  await p.tap('#teamLeave');
  assert.equal(await p.evaluate(()=>online.phase),'playing');
  assert.match(await p.textContent('#recentReward'),/everyone/);
  assert.match(await p.textContent('#pauseHit'),/No one wins/);
  await layout(p,true);
  await p.tap('#teamLeave');
  assert.deepEqual(await p.evaluate(()=>[state.mode,online.phase,teamHUD.armed]),['menu','idle',false]);
  assert.equal(await p.isVisible('#teamPing'),false);
});
