'use strict';
const {test,assert,game}=require('./browser.cjs');

async function unlocked(t,width=1280,height=720){
  const p=await game(t,width,height,height<500);
  await p.evaluate(()=>{
    const night=Array.from({length:3},(_,i)=>({time:61+i,kills:i}));
    writeSave('nightRelay',night);
    document.querySelector('#campaignPlay').click();
    if(!campaign.selectOperation(1))throw Error('Iron Dawn is locked');
    missionBoard.hide();
  });
  return p;
}

test('A Night Relay victory opens Iron Dawn and old records survive faulty new saves',async t=>{
  const p=await game(t);
  await p.evaluate(()=>{
    writeSave('nightRelay',[{time:44,kills:3},{time:51,kills:7}]);
    writeSave('ironDawn',[{time:0,kills:1,medal:true},{time:5,kills:0,medal:true}]);
    writeSave('dawnFaction','unknown');
  });
  await p.reload();
  await p.click('#campaignPlay');
  assert.equal(await p.isDisabled('#opDawn'),true);
  assert.equal(await p.evaluate(()=>campaign.selectOperation(1)),false);
  await p.click('#launchMission');
  await p.click('#skipFilm');
  await p.evaluate(()=>{rival.hit(rival.hq,1000);missionFilm.skip();});
  assert.match(await p.textContent('#backMenu'),/Iron Dawn/);
  await p.click('#backMenu');
  assert.deepEqual(await p.evaluate(()=>[campaign.operation,campaign.faction,campaign.medals,campaign.unlocked,
    readSave('nightRelay').map(r=>r.kills)]),[1,'ironclad',0,0,[3,7,0]]);
  await p.evaluate(()=>campaign.launch(1));
  assert.equal(await p.isVisible('#missionBoard'),true);
  assert.equal(await p.isDisabled('[data-mission="1"]'),true);
});

test('Both rescues need a hold, the pad requires a return, and replay medals preserve faster times',async t=>{
  const p=await unlocked(t);
  const result=await p.evaluate(()=>{
    function start(){
      campaign.launch(0);missionFilm.skip();
      const [a,b,home]=campaign.relays,[u,v,w]=squad.units;
      const at=(unit,point)=>unit.pos.set(point.x,0,point.z);
      at(u,a);at(v,b);
      campaign.update(1);
      const partial=a.progress;
      at(u,home);campaign.update(.25);
      const reset=a.progress;
      at(u,a);campaign.update(3.1);
      campaign.update(1.5);
      if(state.mode!=='play' || !home.active || home.progress!==0)throw Error('Idle vehicle collected the crews');
      return {u,w,home,partial,reset};
    }
    let {u,w,home,partial,reset}=start();
    w.alive=false;
    state.time=12;
    u.pos.set(0,0,0);campaign.update(1);
    const first=[state.victory,campaign.medals,campaign.records[0].time];
    returnToMenu();
    ({u}=start());
    state.time=42;
    u.pos.set(0,0,0);campaign.update(1);
    const second=[state.victory,campaign.medals,campaign.rank,readSave('ironDawn')[0].time];
    returnToMenu();
    ({u,w}=start());w.alive=false;
    state.time=10;
    u.pos.set(0,0,0);campaign.update(1);
    return [partial,reset,first,second,readSave('ironDawn')[0]];
  });
  assert.deepEqual(result,[1/3,0,[true,1,12],[true,2,'Corporal',12],{time:10,kills:0,medal:true}]);
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>[campaign.operation,campaign.medals,campaign.unlocked]),[1,2,1]);
});

test('A tower loses charge without a Plant or a second unit. Losing HQ resets the attempt',async t=>{
  const p=await unlocked(t,844,390);
  await p.evaluate(()=>{
    campaign.records[0]={time:24,kills:2,medal:true};
    campaign.launch(1);missionFilm.skip();
  });
  await p.tap('#missionTarget');
  assert.equal(await p.getAttribute('[data-plan=plant]','aria-pressed'),'true');
  await p.tap('#placeSite');
  const data=await p.evaluate(()=>{
    baseUI.close();
    const [a,b]=campaign.relays;
    const blocked=strategy.check('wall',a.x,a.z).reason;
    const plant=strategy.buildings.find(b=>b.type==='plant');
    squad.units[0].pos.set(a.x,0,a.z);
    squad.units[1].pos.set(b.x,0,b.z);
    const charge=()=>Math.round(a.progress*12);
    campaign.update(3);
    const empty=charge();
    strategy.work(plant,7);campaign.update(4);
    const full=charge();
    togglePause();campaign.update(5);
    const paused=charge();
    togglePause();
    squad.units[0].pos.set(0,0,0);campaign.update(2);
    const apart=charge();
    squad.units[0].pos.set(a.x,0,a.z);
    strategy.recycle(plant);campaign.update(2);
    const offline=charge();
    strategy.hit(strategy.hq,10);
    state.time+=4;
    strategy.work(strategy.hq,3);
    if(strategy.hq.hp!==strategy.hq.maxHp || ironDawn.bonus(1))throw Error('Repair restored the no-damage medal');
    strategy.hit(strategy.hq,1000);
    campaign.update(30);
    const loss=[state.victory,campaign.medals,campaign.unlocked];
    gameOver();campaign.advance();missionFilm.skip();
    return [blocked,empty,full,paused,apart,offline,loss,campaign.relays[0].progress,
      strategy.credits,strategy.buildings.length];
  });
  assert.deepEqual(data,['Keep tower clear',0,4,4,3,2,[false,2,1],0,430,1]);
});

test('Veteran rewards, faction bonuses and designs stay in Iron Dawn across repeat deployments',async t=>{
  const p=await unlocked(t);
  const stats=await p.evaluate(()=>{
    campaign.records.fill({time:36,kills:3,medal:true});
    const result=[];
    for(const f of ['ironclad','pathfinders']){
      campaign.chooseFaction(f);
      campaign.launch(2);missionFilm.skip();
      if(campaign.chooseFaction('ironclad') || campaign.selectOperation(0))throw Error('Live faction change');
      const site=strategy.ore[0];
      const unit=reinforceSquad('patrol',-8,96);
      const visible=recon.nearby(0,50);
      result.push([state.large,industry.designs(),squad.units[0].maxHp,unit.maxHp,speedBonus(unit),
        visible,strategy.credits,strategy.capacity,site.z]);
      const factory=strategy.place('factory',14,86);
      strategy.work(factory,8);
      baseUI.visit('factory');
      updateHUD();
      const card=id=>document.querySelector('[data-project="'+id+'"] span').textContent;
      const expected=f==='ironclad'?'35 sight · 110 HP':'41 sight · 85 HP';
      if(card('patrol')!=='Balanced · '+player.maxHp+' HP' || card('scout')!==expected)
        throw Error('Incorrect faction stats on factory card '+card('patrol')+' / '+card('scout'));
      returnToMenu();
      if(player.maxHp!==100 || speedBonus()!==1)throw Error('Faction leaked to menu');
    }
    campaign.selectOperation(0);campaign.launch(1);missionFilm.skip();
    result.push([player.maxHp,speedBonus(),strategy.credits,strategy.capacity,industry.designs()]);
    returnToMenu();
    document.querySelector('input[value=strategy]').checked=true;
    startGame();
    result.push([player.maxHp,speedBonus(),strategy.credits,strategy.capacity,industry.designs()]);
    return result;
  });
  assert.deepEqual(stats,[
    [true,true,135,135,1,false,780,6,96],[true,true,110,110,1.15,true,780,6,96],
    [100,1,350,4,false],[100,1,350,4,true]
  ]);
});

for(const faction of ['ironclad','pathfinders']){
  test('Clear all three Iron Dawn missions through normal orders as '+faction,async t=>{
    const p=await unlocked(t);
    const results=await p.evaluate(faction=>{
      AU.muted=true;
      Math.random=randomFor(1);
      const out=[],dt=1/30;
      const play=(seconds,done)=>{
        for(let j=0;j<seconds*30 && state.mode==='play' && !done?.();j++){
          updateSolo(dt);updateParticles(dt);updateTraces(dt);
          if(state.mode==='play'){updateCamera(dt);if(j%4===0)recon.update();}
        }
      };
      campaign.chooseFaction(faction);
      for(let i=0;i<3;i++){
        if(i===0)campaign.launch(0);else campaign.advance();
        missionFilm.skip();
        if(i===0){
          const [a,b,home]=campaign.relays;
          for(const q of [b,a,home]){
            orderSquad(q.x,q.z);
            play(30,()=>!q.active);
          }
        }else if(i===1){
          if(!strategy.place('plant',-10,10))throw Error(strategy.notice);
          for(const [n,q] of campaign.relays.entries()){
            selectSquad(n?[squad.units[2]]:squad.units.slice(0,2));
            orderSquad(q.x,q.z);
          }
          play(55);
        }else{
          const sites=[['extractor',-8,96],['plant',8,98],['factory',-16,100],['factory',14,86]];
          const buildings=sites.map(([type,x,z])=>{
            const site=strategy.place(type,x,z);
            if(!site)throw Error(type+' '+strategy.notice);
            return site;
          });
          for(let j=0;j<80 && squad.units.length<12 && state.mode==='play';j++){
            for(const factory of buildings.slice(2)){
              if(factory.powered && !industry.reason(factory,'patrol'))industry.start(factory,'patrol');
            }
            play(1);
          }
          selectSquad(squad.units);
          orderAssault(rival.hq);
          play(105);
          if(missionFilm.active)missionFilm.skip();
        }
        if(!state.victory)throw Error('Mission '+i+' ended at '+state.time+' in '+state.mode);
        out.push([campaign.index,state.mode,campaign.medals,campaign.rank]);
      }
      return out;
    },faction);
    assert.deepEqual(results,[[0,'over',2,'Corporal'],[1,'over',4,'Captain'],[2,'over',6,'Marshal']]);
    await p.reload();
    assert.deepEqual(await p.evaluate(()=>[campaign.medals,campaign.faction,campaign.unlocked,
      readSave('nightRelay').map(r=>r.time),skirmishBests.random,frontlineBests.skirmish.random]),[6,faction,2,[61,62,63],null,null]);
  });
}
