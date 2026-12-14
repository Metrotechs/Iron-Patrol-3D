'use strict';
const {test,assert,game}=require('./browser.cjs');

test('minimap samples motion in game time and refreshes on contacts, pickups and restart',async t=>{
  const p=await game(t);
  const samples=await p.evaluate(()=>{
    let painted=0;
    const clear=mm.clearRect.bind(mm);
    mm.clearRect=(...args)=>{painted++;clear(...args);};
    startGame();
    const result=[painted];
    for(let i=1;i<=120;i++){
      state.time=i/120;
      updateHUD();
    }
    result.push(painted);
    for(let i=121;i<=240;i++){
      state.time=i/120;
      player.h+=.01;
      updateHUD();
    }
    result.push(painted);
    // No elapsed time. The map must still reflect these changes immediately.
    spawnEnemy(1,'standard',{x:4,z:5});
    updateHUD();result.push(painted);
    dropPickup(0,0);
    updateHUD();result.push(painted);
    updatePickups(0);
    updateHUD();result.push(painted);
    startGame();result.push(painted);
    startGame();result.push(painted);
    return result;
  });
  assert.deepEqual(samples,[1,1,16,17,18,19,20,21]);
});

test('unchanged HUD causes no DOM mutations while live counters and warnings stay responsive',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    startGame();
    const near=spawnEnemy(5,'elite',{x:3,z:-6});
    spawnEnemy(5,'heavy',{x:1,z:34});
    showCue('CONTACT',near,2);
    recordHit({kind:'rival',x:3,z:-4},5);
    updateHUD();
    const before=nearest.style.left;
    const observer=new MutationObserver(()=>{});
    observer.observe(document.body,{childList:true,attributes:true,subtree:true,characterData:true});
    for(let i=0;i<120;i++)updateHUD();
    const mutations=observer.takeRecords().length;
    observer.disconnect();
    state.time+=.01;
    near.x+=1;
    near.hp=near.maxHp/2;
    near.phase='charge';near.phaseT=1.2;
    player.hp=30;
    player.cd=player.cdMax/2;
    state.score=250;state.kills=1;
    updateHUD();
    return [mutations,nearest.style.left!==before,edges[0].hidden,hitArc.hidden,
      entryCue.hidden,eliteHealth.style.width,eliteState.textContent,
      healthText.textContent,el.hp.style.width,el.vig.classList.contains('low'),
      el.reload.style.width,el.score.textContent,el.kills.textContent];
  });
  assert.deepEqual(result,[0,true,false,false,false,'50%','WIND-UP 1.2','30','30%',true,'50%','250','1']);
});
