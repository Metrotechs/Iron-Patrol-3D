'use strict';
const {test,assert,game}=require('./browser.cjs');

async function unlock(p){
  await p.evaluate(()=>writeSave('nightRelay',[1,2,3].map(n=>({time:30*n,kills:n}))));
  await p.reload();
}

test('Iron Dawn explains its lock and keeps operation, mission and faction choices distinct',async t=>{
  const p=await game(t);
  await p.click('#campaignPlay');
  assert.ok(await p.isDisabled('#opDawn'));
  assert.match(await p.textContent('#opDawn'),/Finish Night Relay/);
  assert.equal(await p.isVisible('#missionFactions'),false);
  assert.equal(await p.evaluate(()=>campaign.selectOperation(1)),false);
  await unlock(p);
  await p.click('#campaignPlay');
  assert.equal(await p.textContent('#missionTitle'),'Last Broadcast');
  assert.match(await p.textContent('#opDawn'),/Unlocked/);
  await p.click('#opDawn');
  assert.equal(await p.textContent('#missionTitle'),'Cold Rescue');
  assert.equal(await p.isDisabled('[data-mission="1"]'),true);
  assert.equal(await p.isDisabled('[data-mission="2"]'),true);
  assert.match(await p.textContent('#missionBonus'),/Bonus/);
  assert.match(await p.textContent('#missionRank'),/0\/6 medals/);
  await p.click('[data-faction=ironclad]');
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.getAttribute('[data-faction=pathfinders]','aria-pressed'),'true');
  assert.equal(await p.evaluate(()=>readSave('dawnFaction')),'pathfinders');
  await p.click('#opRelay');
  assert.equal(await p.isVisible('#missionRank'),false);
  assert.equal(await p.isVisible('#missionBonus'),false);
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.getAttribute('#opDawn','aria-pressed'),'true');
  await p.reload();
  await p.click('#campaignPlay');
  assert.equal(await p.getAttribute('[data-faction=pathfinders]','aria-pressed'),'true');
  await p.click('#launchMission');
  await p.click('#skipFilm');
  assert.deepEqual(await p.evaluate(()=>[campaign.operation,campaign.index,campaign.faction,campaign.loadout.sight]),
    [1,0,'pathfinders',6]);
});

test('Replays show distinct posters, earned bonuses, medals and rank on landscape touch',async t=>{
  const p=await game(t,568,320,true);
  await unlock(p);
  await p.evaluate(()=>writeSave('ironDawn',[1,2,3].map(n=>({time:42*n,kills:n,medal:n!==2}))));
  await p.reload();
  await p.tap('#campaignPlay');
  assert.equal(await p.textContent('#missionRank strong'),'Captain');
  assert.equal(await p.textContent('#missionRank span'),'5/6 medals');
  assert.equal(await p.locator('#medalBar .earned').count(),5);
  const art=new Set();
  for(let i=0;i<3;i++){
    await p.tap('[data-mission="'+i+'"]');
    assert.match(await p.textContent('#missionBonus'),i===1?/Bonus/:/Earned/);
    assert.equal(await p.textContent('#launchMission span'),'Replay mission');
    art.add(await p.innerHTML('#missionArt'));
  }
  assert.equal(art.size,3);
  await p.tap('[data-faction=pathfinders]');
  await p.tap('[data-faction=ironclad]');
  assert.equal(await p.getAttribute('[data-faction=ironclad]','aria-pressed'),'true');
  await p.tap('#missionClose');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'campaignPlay');
});

test('Both operations fit desktop and landscape screens with safe insets and usable touch targets',async t=>{
  const p=await game(t,844,390,true);
  const sizes=[[480,320,0,0],[568,320,0,0],[568,320,28,12],[640,360,0,0],
    [640,414,48,21],[667,375,20,12],[720,320,30,10],
    [740,360,40,15],[812,375,44,21],[844,390,47,21],[896,414,48,21],[932,430,59,21],
    [960,540,0,0],[1024,768,0,0],[1180,820,0,0],[1280,720,0,0]];
  const problems=[];
  for(const [width,height,side,bottom] of sizes){
    await p.setViewportSize({width,height});
    const issues=await p.evaluate(([side,bottom])=>{
      for(const [k,v] of [['l',side],['r',side],['b',bottom]])document.body.style.setProperty('--safe-'+k,v+'px');
      const board=document.getElementById('missionBoard'),errors=[];
      const check=name=>{
        if(board.scrollHeight>board.clientHeight+1 || board.scrollWidth>board.clientWidth+1)
          errors.push(name+' scroll '+(board.scrollHeight-board.clientHeight)+'px');
        for(const el of board.querySelectorAll('button,#missionGoal,#missionBrief,#missionBonus,#missionMeta,#missionRank')){
          const r=el.getBoundingClientRect();
          if(!r.width || !r.height)continue;
          const button=el.tagName==='BUTTON';
          if((button && (r.width<44 || r.height<44 || !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))) ||
             r.top<0 || r.bottom>innerHeight-bottom+.5 || r.left<side || r.right>innerWidth-side+.5 ||
             el.scrollWidth>el.clientWidth+1)errors.push(name+' '+(el.id||el.textContent));
        }
      };
      campaign.selectOperation(0);
      campaign.records.fill(null);
      missionBoard.show();
      check('locked');
      for(const op of [0,1]){
        campaign.selectOperation(op);
        for(let i=0;i<3;i++){
          campaign.records[i]={time:1000,kills:1,medal:i!==1};
          missionBoard.show(i);
          check(campaign.missions[i].title);
        }
      }
      return errors;
    },[side,bottom]);
    if(issues.length)problems.push(width+'×'+height+' · '+issues.join(', '));
  }
  assert.deepEqual(problems,[]);
});
