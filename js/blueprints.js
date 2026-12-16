'use strict';
// Every build has a stable ID. Saves, queues and multiplayer orders refer to
// this catalog, never to mutable equipment or player-supplied statistics.
const hulls=['patrol','scout','guardian'];
const drives={
  stock:{name:'Standard',detail:'Balanced',cost:0,seconds:0,hp:0,speed:1},
  sprint:{name:'Sprint',detail:'+20% speed',cost:15,seconds:1,hp:-15,speed:1.2},
  bulwark:{name:'Bulwark',detail:'+35 HP',cost:25,seconds:2,hp:35,speed:.85}
};
const kits={
  stock:{name:'None',detail:'No extra cost',cost:0,seconds:0,sight:0},
  beacon:{name:'Beacon',detail:'+9 sight',cost:20,seconds:2,sight:9},
  mender:{name:'Mender',detail:'+2 HP/s',cost:35,seconds:3,sight:0}
};
function blueprintId(hull,drive,kit){
  if(!hulls.includes(hull) || !Object.hasOwn(drives,drive) || !Object.hasOwn(kits,kit))return null;
  if(drive==='stock' && kit==='stock')return hull;
  return 'bp'+hulls.indexOf(hull)+Object.keys(drives).indexOf(drive)+Object.keys(kits).indexOf(kit);
}
function registerBlueprints(vehicles){
  for(const hull of hulls){
    const model=patrolModels[hull],base=vehicles[hull];
    for(const [drive,d] of Object.entries(drives))for(const [kit,k] of Object.entries(kits)){
      const id=blueprintId(hull,drive,kit);
      if(id===hull)continue;
      const code=(drive==='stock'?'0':d.name[0])+(kit==='stock'?'0':k.name[0]);
      const name=model.name+' '+code;
      const detail=d.name+' drive · '+(kit==='stock'?'No kit':k.name);
      const parts=[base.requires,drive,kit].filter(part=>part && part!=='stock');
      patrolModels[id]={name,hull,drive,kit,detail,armor:model.armor+d.hp,
        speed:Math.round(model.speed*d.speed*10000)/10000,sight:model.sight+k.sight};
      vehicles[id]={name,detail,parts,cost:base.cost+d.cost+k.cost,seconds:base.seconds+d.seconds+k.seconds};
    }
  }
}
function updateMender(unit,dt,time){
  if(unit.hp<=0 || unit.hp>=unit.maxHp || dt<=0 || patrolModels[unit.modelType || unit.kind].kit!=='mender')return;
  const active=Math.min(dt,Math.max(0,time-(unit.damagedAt ?? -Infinity)-5));
  unit.hp=Math.min(unit.maxHp,unit.hp+2*active);
}
