'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t){
  const p=await game(t);
  await p.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    state.seed=42;startGame();waveDelayT=999;
    strategy.credits=3000;
    window.place=(type,x,z)=>{
      const b=strategy.place(type,x,z);
      if(!b)throw Error(type+' '+strategy.notice);
      strategy.work(b,10);
      return b;
    };
    window.plant=place('plant',-12,16);
    window.factory=place('factory',20,0);
    window.lab=place('lab',-20,0);
    window.unlock=(...ids)=>{
      for(const id of ids){
        if(!industry.start(lab,id))throw Error(id+' '+industry.reason(lab,id));
        industry.tick(lab,15);
      }
    };
  });
  return p;
}

test('All 27 builds have unique IDs and enforce chassis, drive and kit research',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    const id=blueprintId('guardian','bulwark','mender');
    const before=strategy.credits;
    if(industry.start(factory,id) || industry.start(lab,'bulwark') || industry.start(lab,'mender') ||
       industry.start(factory,'__proto__') || industry.start(factory,'bp333') || before!==strategy.credits)
      throw Error('Invalid order changed economy');
    const reasons=[industry.reason(factory,id)];
    unlock('survey','armor','guardian');
    reasons.push(industry.reason(factory,id));
    unlock('sprint','bulwark');
    reasons.push(industry.reason(factory,id));
    unlock('beacon','mender');
    const ids=new Set();
    for(const hull of hulls)for(const drive of Object.keys(drives))for(const kit of Object.keys(kits)){
      const key=blueprintId(hull,drive,kit),credits=strategy.credits;
      ids.add(key);
      if(!industry.start(factory,key))throw Error('Unavailable '+key);
      const job=factory.queue[0];
      if(job.spec.cost!==credits-strategy.credits || !industry.cancel(factory,0) || credits!==strategy.credits)
        throw Error('Incorrect payment or refund');
    }
    const {armor,speed,sight}=patrolModels[id];
    return {reasons,count:ids.size,model:[armor,speed,sight],cost:industry.vehicles[id].cost,
      seconds:industry.vehicles[id].seconds};
  });
  assert.deepEqual(data,{reasons:['Needs Heavy duty','Needs Bulwark','Needs Mender'],count:27,
    model:[190,.7225,27],cost:195,seconds:19});
});

test('A custom order survives edits and power loss, refunds unused work and trains with earned upgrades',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    unlock('survey','armor','sprint','beacon','refining','grid','assembly');
    window.factory=place('factory',12,26);
    const id=blueprintId('scout','sprint','beacon'),before=strategy.credits;
    industry.start(factory,id);industry.tick(factory,4);
    const partial=factory.queue[0].progress;
    // The first factory keeps the remaining HQ power. The second must wait.
    strategy.hit(plant,999);
    const stopped=!factory.powered;
    industry.tick(factory,10);
    const frozen=factory.queue[0].progress;
    const refund=industry.refund(factory.queue[0]);
    industry.cancel(factory,0);
    const paid=before-strategy.credits;
    place('plant',-12,16);
    perkLevels.plating=1;
    baseUI.visit('factory',true,factory);
    document.querySelector('[data-hull=scout]').click();
    document.querySelector('[data-drive=sprint]').click();
    document.querySelector('[data-kit=beacon]').click();
    const preview=['designHP','designSpeed','designSight','designPrice'].map(id=>document.getElementById(id).textContent);
    document.getElementById('orderDesign').click();
    document.querySelector('[data-drive=stock]').click();
    const queued=factory.queue[0].id;
    industry.tick(factory,8);
    const u=squad.units.at(-1);
    baseUI.close();
    u.pos.set(48,0,0);
    return {partial,frozen,stopped,refund,paid,preview,queued:queued===id,trained:u.modelType===id,
      hp:u.maxHp,range:[recon.nearby(91,0),recon.nearby(93,0)],active:industry.living()};
  });
  assert.deepEqual(data,{partial:.5,frozen:.5,stopped:true,refund:60,paid:60,
    preview:['95','154%','44','◆ 120 · 8s'],queued:true,trained:true,hp:95,range:[true,false],active:4});
});

test('Mender restores only living units after five safe seconds in both control modes',async t=>{
  const p=await deploy(t);
  const data=await p.evaluate(()=>{
    unlock('beacon','mender');
    const id=blueprintId('patrol','stock','mender');
    industry.start(factory,id);industry.tick(factory,20);
    const unit=squad.units[3];unit.graceT=0;
    damagePlayer(20,null,unit);
    const hit=unit.damagedAt;
    state.time=hit+4.8;
    damagePlayer(10,null,unit); // protected, so no new delay
    updateSquad(.02);
    const waiting=unit.hp;
    takeControl(unit);
    state.time=hit+5.25;updateSquad(.5);
    const driven=unit.hp;
    toggleCommand();state.time+=.25;updateSquad(.25);
    const ordered=unit.hp;
    unit.hp=unit.maxHp-.25;state.time+=.5;updateSquad(.5);
    const capped=unit.hp;
    unit.graceT=0;damagePlayer(999,null,unit);
    state.time+=10;updateSquad(.05);
    return [waiting,driven,ordered,capped,unit.hp,unit.alive,industry.living()];
  });
  assert.deepEqual(data,[80,80.5,81,100,0,false,3]);
});

test('Favorites survive a reload, ignore invalid saved parts and never grant free research or campaign access',async t=>{
  const p=await deploy(t);
  await p.evaluate(()=>{
    baseUI.visit('factory',true);
    document.querySelector('[data-drive=bulwark]').click();
    document.querySelector('[data-kit=mender]').click();
    document.getElementById('saveDesign').click();
    const saved=readSave('blueprints');
    writeSave('blueprints',{...saved,guardian:'bp011',scout:{armor:9000}});
    writeSave('nightRelay',[{time:20,kills:0}]);
  });
  await p.reload();
  const result=await p.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    state.seed=42;startGame();strategy.credits=3000;
    const b=strategy.place('factory',20,0);
    strategy.work(b,10);baseUI.visit('factory',true);
    const first=[document.getElementById('designHP').textContent,document.getElementById('workStatus').textContent,
      industry.start(b,blueprintId('patrol','bulwark','mender'))];
    const invalid=['guardian','scout'].map(h=>{
      document.querySelector('[data-hull='+h+']').click();
      return document.getElementById('loadDesign').disabled;
    });
    returnToMenu();campaign.launch(1);missionFilm.skip();
    strategy.credits=900;
    let lab=null;
    for(let z=-20;!lab && z<=20;z+=4)for(let x=-20;!lab && x<=20;x+=4)lab=strategy.place('lab',x,z);
    if(!lab)throw Error('Could not place campaign lab');
    strategy.work(lab,10);baseUI.visit('lab',true);
    const legacy=[campaign.index,document.getElementById('workSwitch').hidden,industry.start(lab,'sprint'),
      document.querySelectorAll('[data-project]').length,industry.start(lab,'survey')];
    return {first,invalid,legacy};
  });
  assert.deepEqual(result,{first:['135','Needs Bulwark',false],invalid:[true,true],legacy:[1,true,false,6,true]});
});
