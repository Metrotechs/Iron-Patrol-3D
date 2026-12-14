'use strict';
const {test,assert,game}=require('./browser.cjs');

test('reused models retain their role and reset pose without reviving a defeated actor',async t=>{
  const page=await game(t);
  const result=await page.evaluate(()=>{
    startGame();
    const roles=['standard','rival','heavy','elite'];
    const originals=roles.map(role=>spawnEnemy(5,role,{x:0,z:8}));
    const models=originals.map(e=>e.mesh);
    const ring=originals[3].ring,baseColor=ring.material.color.clone();
    for(const e of originals){
      e.turret.rotation.y=1;
      animateTreads(e.mesh,{x:0,z:4},0,.04);
      animateTreads(e.mesh,{x:0,z:4},.4,.04);
      e.wait=2;
      e.visibleTime=3;
      e.lastTrack={x:1,z:1};
      e.waypoint={x:1,z:3};
      if(e.ring){
        e.cd=0;
        eliteCycle(e,.01,true);
      }
      damageEnemy(e,99999);
    }
    const detached=models.every(m=>!m.parent);
    const charging=ring.scale.x>1;
    const next=roles.map((role,i)=>spawnEnemy(25,role,{x:i+1,z:-6}));
    for(const old of originals)damageEnemy(old,99999);
    return {
      detached,charging,
      fresh:next.every((e,i)=>e!==originals[i] && !e.dead && e.visibleTime===0 && e.wait===0 &&
        !e.lastTrack && !e.waypoint && e.hp===e.maxHp && e.maxHp>originals[i].maxHp),
      reused:next.every((e,i)=>e.mesh===models[i] && e.mesh.parent===scene && e.mesh.position.x===i+1 &&
        e.mesh.position.z===-6 && e.mesh.rotation.y===e.h && e.turret.rotation.y===0),
      rested:next.every(e=>{
        const d=e.mesh.userData;
        return !d.travel && !d.turnTravel && !d.previousSpeed && d.prevHeading===undefined &&
          !d.chassis.position.y && !d.chassis.rotation.x && !d.chassis.rotation.z;
      }),
      boss:[next[3].phase,next[3].ring===ring,ring.material.color.equals(baseColor),ring.scale.x],
      kills:state.kills
    };
  });
  assert.deepEqual(result,{detached:true,charging:true,fresh:true,reused:true,rested:true,
    boss:['pursuit',true,true,1],kills:4});
});

test('an eight-model budget evicts spares and disposes all models once on restart',async t=>{
  const page=await game(t);
  const result=await page.evaluate(()=>{
    state.seed=42;
    startGame();
    const make=role=>spawnEnemy(10,role,{x:0,z:8});
    let disposed=0,shared=0;
    finishMap.addEventListener('dispose',()=>shared++);
    const models=new Set();
    function watch(e){
      if(!models.has(e.mesh)){
        models.add(e.mesh);
        e.mesh.userData.tracks.geometry.addEventListener('dispose',()=>disposed++);
      }
      return e;
    }
    for(let wave=0;wave<4;wave++){
      const group=Array.from({length:8},()=>watch(make('standard')));
      if(new Set(group.map(e=>e.mesh)).size!==8)throw Error('A model has two active owners');
      for(const e of group)damageEnemy(e,99999);
    }
    const stable=[models.size,disposed];
    watch(make('elite'));
    const replaced=[models.size,disposed];
    renderView(camera);
    startGame();
    renderView(camera);
    return {stable,replaced,disposed,shared,active:enemies.length,
      detached:[...models].every(mesh=>!mesh.parent),error:renderer.getContext().getError()};
  });
  assert.deepEqual(result,{stable:[8,0],replaced:[9,1],disposed:9,shared:0,active:0,detached:true,error:0});
});
