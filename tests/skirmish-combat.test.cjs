'use strict';
const {test,assert,game}=require('./browser.cjs');

async function deploy(t){
  const p=await game(t);
  await p.evaluate(()=>{
    document.querySelector('input[value=skirmish]').checked=true;
    state.seed=42;
    Math.random=randomFor(73);
    window.noGuards=()=>{
      // Start in the same simulation step as the assertions so another
      // building cannot enter range during a browser frame.
      startGame();
      clearEnemyModels();
      enemies.length=0;
    };
  });
  return p;
}

test('Skirmish projectiles respect ownership and splash reaches the edge of a hostile building',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    noGuards();
    const hq=rival.hq;
    const south=hq.z+hq.hd;
    fireBullet(hq.x,south+5,Math.PI,24,15,false);
    updateBullets(.3);
    const protectedBase=hq.hp===hq.maxHp;
    fireBullet(hq.x,south+5,Math.PI,24,15,true);
    updateBullets(.3);
    const hit=hq.maxHp-hq.hp;
    player.pos.set(hq.x,0,south+3);
    // Face the sentry to test its base damage without a rear armor bonus.
    player.h=Math.PI;
    player.graceT=0;
    const hp=player.hp;
    fireBullet(hq.x,south+4,Math.PI,24,20,true,{mortar:true});
    updateBullets(.3);
    const splash=hq.maxHp-hq.hp-hit;
    const protectedPlayer=hp===player.hp;
    fireBullet(hq.x,hq.z,0,33,14,false,{owner:hq,role:'sentry'});
    updateBullets(.3);
    return [protectedBase,hit,splash>20,protectedPlayer,hp-player.hp];
  });
  assert.deepEqual(result,[true,15,true,true,14]);
});

test('An allied sentry can engage a hostile building unless cover interrupts the shot',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    noGuards();
    const hq=rival.hq;
    player.pos.set(hq.x,0,hq.z+25);
    const sentry=strategy.place('sentry',hq.x,hq.z+14);
    strategy.work(sentry,6);
    const wall=strategy.place('wall',hq.x,hq.z+8);
    strategy.work(wall,2);
    strategy.update(.1);
    const blocked=bullets.length===0;
    strategy.recycle(wall);
    strategy.update(.1);
    const owned=bullets[0]?.owner===sentry;
    updateBullets(.5);
    return [blocked,owned,hq.maxHp-hq.hp];
  });
  assert.deepEqual(result,[true,true,14]);
});

test('A skirmish order uses known targets and gives six tanks separate positions with clear sight',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    startGame();
    for(let i=0;i<60;i++){state.time+=1/30;rival.update(1/30);}
    const hidden=rival.buildings.find(b=>!b.known);
    const rejected=!orderAssault(hidden) && !squad.units.some(u=>u.order);
    for(const x of [-5,0,5])reinforceSquad('patrol',x,-10);
    selectSquad(squad.units);
    const hq=rival.hq,ok=orderSquad(hq.x,hq.z);
    const assigned=squad.units.every(u=>u.assault===hq && u.order &&
      Math.hypot(u.order.x-hq.x,u.order.z-hq.z)<20 && !losBlocked(u.order.x,u.order.z,hq.x,hq.z,hq));
    const unique=new Set(squad.units.map(u=>[u.order.x,u.order.z].join(','))).size;
    haltSquad();
    const halted=squad.units.every(u=>!u.assault && !u.order);
    orderAssault(hq);
    takeControl(player);
    const driving=!player.assault && !player.order;
    startGame();
    return [!!hidden,rejected,ok,assigned,unique,halted,driving,squad.units.every(u=>!u.assault && !u.order)];
  });
  assert.deepEqual(result,[true,true,true,true,6,true,true,true]);
});

test('The garrison stays home until dispatch and every raider finds an approach on all three maps',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    const runs=[],dt=1/30;
    for(const arena of ['depot','yard','random']){
      document.querySelector('input[value='+arena+']').checked=true;
      Math.random=randomFor(42);
      startGame();
      const contacts=new Set();
      let held=false;
      for(let i=0;i<60*30;i++){
        state.time+=dt;
        // Isolate the first dispatch and watch the simulation without resolving damage.
        if(i<41*30)rival.update(dt);
        updateEnemies(dt);
        clearBullets();
        if(i===38*30)held=enemies.every(e=>e.rivalOrder==='guard' && !e.target &&
          Math.hypot(e.rally.x-e.x,e.rally.z-e.z)<2);
        for(const e of enemies)if(e.rivalOrder==='raid' && e.visibleTime>.35)contacts.add(e);
      }
      const raiders=enemies.filter(e=>e.rivalOrder==='raid');
      runs.push([held,rival.raids,raiders.length>=2,raiders.every(e=>contacts.has(e))]);
    }
    return runs;
  });
  assert.deepEqual(result,Array(3).fill([true,1,true,true]));
});

test('The squad can destroy Redwing HQ and incoming projectiles cannot undo victory',async t=>{
  const p=await deploy(t);
  const result=await p.evaluate(()=>{
    noGuards();
    const hq=rival.hq,home=strategy.hq;
    const ordered=orderAssault(hq);
    for(let i=0;i<30*30 && state.mode==='play';i++){
      state.time+=1/30;
      updateSquad(1/30);
      updateBullets(1/30);
    }
    fireBullet(home.x,home.z+8,Math.PI,24,1000,false);
    updateBullets(.5);
    return [ordered,hq.alive,state.mode,state.victory,home.hp===home.maxHp];
  });
  assert.deepEqual(result,[true,false,'over',true,true]);
});
