'use strict';
const {test,assert,game}=require('./browser.cjs');

// Check actual hit targets, including the pause button above the dock.
async function layout(p,side=0){
  const errors=await p.evaluate(side=>{
    const problems=[];
    for(const b of document.querySelectorAll('#baseDock button,#touchPause,#touchFull,body.touch #basePanel button')){
      const r=b.getBoundingClientRect();
      if(!r.width || !r.height)continue;
      const key=b.id || b.textContent;
      if(r.width<44 || r.height<44 || r.top<0 || r.bottom>innerHeight || r.left<side || r.right>innerWidth-side ||
         b.scrollWidth>b.clientWidth+1 || b.scrollHeight>b.clientHeight+1)problems.push(key+' clipped');
      for(const x of [r.left+3,r.right-3])for(const y of [r.top+3,r.bottom-3]){
        if(!b.contains(document.elementFromPoint(x,y)))problems.push(key+' covered');
      }
    }
    return problems;
  },side);
  assert.deepEqual(errors,[]);
}

for(const [width,height] of [[1280,720],[844,390],[568,320]]){
  test('Design, research, save, train and drive through the workshop at '+width+'×'+height,async t=>{
    const touch=height<500;
    const p=await game(t,width,height,touch);
    const press=selector=>touch?p.tap(selector):p.click(selector);
    await press('input[value=strategy]+span');
    await p.fill('#mapSeed','0000002A');
    await press('#btnStart');
    await p.evaluate(()=>{
      waveDelayT=999;strategy.credits=1600;
      for(const [type,x,z] of [['plant',-12,16],['lab',-20,0],['factory',20,0],['factory',12,26]]){
        const b=strategy.place(type,x,z);
        if(!b)throw Error(type+' '+strategy.notice);
        strategy.work(b,10);
        window[type]=b;
      }
      updateHUD();
    });
    await press('#showFactory');
    await press('#cancelBuild');
    await p.evaluate(()=>baseUI.visit('factory',false,factory));
    await press('#workSwitch');
    await press('[data-drive=sprint]');
    await press('[data-kit=beacon]');
    await layout(p);
    assert.deepEqual(await p.evaluate(()=>['designHP','designSpeed','designSight','designPrice','workStatus']
      .map(id=>document.getElementById(id).textContent)),['85','120%','36','◆ 105 · 11s','Needs Sprint']);
    await press('#saveDesign');
    await press('[data-drive=stock]');
    await press('#loadDesign');
    assert.equal(await p.getAttribute('[data-drive=sprint]','aria-pressed'),'true');
    await press('#orderDesign');
    await layout(p);
    assert.equal(await p.getAttribute('[data-project=bulwark]','aria-disabled'),'true');
    for(const id of ['sprint','beacon']){
      await press('[data-project='+id+']');
      await p.evaluate(()=>{industry.tick(lab,8);updateHUD();});
      assert.equal(await p.getAttribute('[data-project='+id+']','data-state'),'done');
    }
    await press('#backToDesign');
    assert.equal(await p.textContent('#orderDesign'),'+ Build');
    await press('#orderDesign');
    assert.equal(await p.evaluate(()=>factory.queue[0].id), 'bp011');
    await press('#workSwitch');
    await layout(p);
    await press('[data-slot="0"]');
    assert.equal(await p.evaluate(()=>industry.reserved()),0);
    await press('#workSwitch');
    await press('#orderDesign');
    await p.evaluate(()=>{industry.tick(factory,12);updateHUD();});
    await press('#cancelBuild');
    await press('#squadRoster button:nth-child(4)');
    await press('#commandSwitch');
    assert.deepEqual(await p.evaluate(()=>[player.id,player.hp,player.modelType,squad.command]),[4,85,'bp011',false]);
  });
}

test('Workshop controls stay clear of display cutouts, pause and each other in landscape',async t=>{
  const p=await game(t,844,390,true);
  await p.evaluate(()=>{
    document.querySelector('input[value=strategy]').checked=true;
    state.seed=42;startGame();waveDelayT=999;strategy.credits=2000;
    for(const [type,x,z] of [['plant',-12,16],['factory',20,0],['lab',-20,0]]){
      const site=strategy.place(type,x,z);
      if(!site)throw Error(strategy.notice);
      strategy.work(site,10);
    }
  });
  const sizes=[[568,320,0,0],[568,320,28,12],[640,360,0,0],[667,375,20,12],[720,320,30,10],
    [740,360,40,15],[812,375,44,21],[844,390,47,21],[896,414,48,21],[932,430,59,21],
    [960,540,0,0],[1024,768,0,0],[1180,820,0,0]];
  for(const [width,height,side,bottom] of sizes){
    await p.setViewportSize({width,height});
    await p.evaluate(([side,bottom])=>{
      for(const [k,v] of [['l',side],['r',side],['b',bottom]])document.body.style.setProperty('--safe-'+k,v+'px');
    },[side,bottom]);
    for(const choice of [['factory',false],['lab',false],['lab',true],['factory',true]]){
      await p.evaluate(([type,extended])=>{baseUI.visit(type,extended);updateHUD();},choice);
      await layout(p,side);
    }
  }
});
