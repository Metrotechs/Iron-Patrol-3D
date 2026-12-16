'use strict';
const {test,assert,game}=require('./browser.cjs');

async function setup(t,touch=false){
  const p=await game(t,touch?568:1280,touch?320:720,touch);
  await p.evaluate(()=>{
    // Complete the previous operation in this browser context, then stage
    // the first two missions so every camera sequence can be replayed.
    for(let i=0;i<3;i++)campaign.records[i]={time:34,kills:1};
    if(!campaign.selectOperation(1))throw Error('Iron Dawn unavailable');
    for(let i=0;i<2;i++)campaign.records[i]={time:58,kills:1};
    settings.reducedShake=false;
  });
  return p;
}

test('Iron Dawn briefings use moving cameras, faction colors and a score without advancing play',async t=>{
  const p=await setup(t);
  const results=await p.evaluate(()=>{
    const rows=[],film=document.getElementById('missionFilm');
    const frozen=()=>JSON.stringify([state.time,waveDelayT,strategy.credits,rival.nextRaid,
      squad.units.map(u=>u.pos.toArray()),campaign.relays.map(r=>r.progress)]);
    for(let i=0;i<3;i++){
      const side=campaign.factions[i%2];
      campaign.chooseFaction(side.id);
      campaign.launch(i);
      const before=frozen(),captions=[],moved=[];
      const heading=film.querySelector('small').textContent;
      const title=film.querySelector('h2').textContent;
      const tint=film.style.getPropertyValue('--accent');
      const score=MUS.mode;
      for(let shot=0;shot<3;shot++){
        const start=camera.position.clone();
        captions.push(document.getElementById('filmCaption').textContent);
        missionFilm.frame(1.5);
        renderView(camera);
        moved.push(camera.position.distanceTo(start)>.1);
        if(shot<2)missionFilm.frame(1.91);
      }
      const stable=before===frozen();
      missionFilm.frame(2);
      rows.push([heading==='Operation Iron Dawn · '+side.name,title===campaign.missions[i].title,
        tint===side.color,score,moved.every(Boolean),stable,JSON.stringify(captions)===JSON.stringify(campaign.missions[i].lines),
        state.mode,missionFilm.active,renderer.getContext().getError()]);
      returnToMenu();
    }
    return rows;
  });
  for(const row of results)assert.deepEqual(row,[true,true,true,'film',true,true,true,'play',false,0]);
});

test('The Frostline train crosses after victory, then restores the camera and releases the entire set',async t=>{
  const p=await setup(t);
  const result=await p.evaluate(()=>{
    campaign.launch(2);
    missionFilm.skip();
    state.time=97;
    const origin=camera.position.clone(),look=camTarget.clone(),fov=camera.fov;
    rival.hit(rival.hq,10000);
    const set=scene.getObjectByName('Frostline crossing');
    const train=set.getObjectByName('Passenger train');
    const released=new Set(),resources=new Set();
    set.traverse(obj=>{
      if(obj.isInstancedMesh)resources.add(obj);
      if(obj.geometry)resources.add(obj.geometry);
      if(obj.material)resources.add(obj.material);
    });
    for(const item of resources)item.addEventListener('dispose',()=>released.add(item));
    const started=[state.mode,state.victory,readSave('ironDawn')[2].time];
    const approach=train.position.x;
    missionFilm.frame(2);
    renderView(camera);
    const trigger=train.position.x;
    missionFilm.frame(2);
    renderView(camera);
    const caption=document.getElementById('filmCaption').textContent;
    const moving=approach<trigger && trigger<train.position.x;
    missionFilm.frame(3);
    missionFilm.skip();
    const cameraBack=camera.position.equals(origin) && camTarget.equals(look) && camera.fov===fov;
    return [started,moving,caption.includes('Frostline'),state.mode,state.time,cameraBack,
      !set.parent,resources.size>0 && resources.size===released.size,renderer.getContext().getError()];
  });
  assert.deepEqual(result,[['film',true,97],true,true,'over',97,true,true,true,0]);
});

test('Reduced motion holds each shot on landscape touch, skip clears the train and Night Relay keeps its title',async t=>{
  const p=await setup(t,true);
  const clips=await p.evaluate(()=>{
    settings.reducedShake=true;
    campaign.chooseFaction('pathfinders');
    campaign.launch(2);
    const still=()=>{
      const pos=camera.position.clone();
      missionFilm.frame(1.4);
      return camera.position.equals(pos);
    };
    const header=document.querySelector('#missionFilm header');
    const skip=document.getElementById('skipFilm').getBoundingClientRect();
    const fits=header.scrollWidth<=innerWidth && skip.right<=innerWidth && skip.height>=44;
    const frozen=still();
    missionFilm.skip();
    state.time=96;
    rival.hit(rival.hq,10000);
    const train=scene.getObjectByName('Passenger train'),x=train.position.x;
    return [fits,frozen,still(),train.position.x===x];
  });
  assert.deepEqual(clips,[true,true,true,true]);
  await p.tap('#skipFilm');
  assert.deepEqual(await p.evaluate(()=>[state.mode,missionFilm.active,!!scene.getObjectByName('Frostline crossing')]),
    ['over',false,false]);
  await p.tap('#btnRestart');
  await p.evaluate(()=>{
    campaign.selectOperation(0);
    campaign.launch(0);
  });
  assert.equal(await p.textContent('#missionFilm small'),'Operation Night Relay');
  assert.equal(await p.evaluate(()=>document.getElementById('missionFilm').style.getPropertyValue('--accent')),'');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>state.mode),'play');
});
