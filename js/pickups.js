'use strict';
/* IRON PATROL — pickups.js */
// ================================================================
// PICKUPS
// ================================================================
const pickGeo=new THREE.BoxGeometry(0.75,0.5,0.75);
const pickMat=new THREE.MeshLambertMaterial({color:0x2f9e44,emissive:0x0c3a16});
const crossGeo=new THREE.BoxGeometry(0.5,0.06,0.16);
const crossMat=new THREE.MeshBasicMaterial({color:0xffffff});
const MAX_PICKUPS=12;
function dropPickup(x,z){
  // Leave a recent supply on the field without retaining a whole run of drops.
  if(pickups.length>=MAX_PICKUPS) scene.remove(pickups.shift().mesh);
  const m=new THREE.Mesh(pickGeo,pickMat);
  m.castShadow=true;
  const cross=new THREE.Mesh(crossGeo,crossMat);
  cross.position.y=0.28; m.add(cross);
  const cross2=cross.clone(); cross2.rotation.y=Math.PI/2; m.add(cross2);
  m.position.set(x,.45+landscape.at(x,z),z);
  scene.add(m);
  pickups.push({mesh:m,x,z,t:rnd(0,TAU)});
}
function useReserve(){
  if(squad.command && !squad.selected.size)return;
  if(!state.reserve || player.hp>=player.maxHp || !player.alive) return;
  state.reserve=false;
  player.hp=Math.min(player.hp+30,player.maxHp);
  burst(player.pos.x,player.pos.z,10,0x60e07a,4,.5,'spark',.6);
  sfxPickup();
}
function updatePickups(dt){
  for(let i=pickups.length-1;i>=0;i--){
    const p=pickups[i];
    p.t+=dt;
    p.mesh.rotation.y+=dt*2;
    p.mesh.position.y=landscape.at(p.mesh.position.x,p.mesh.position.z)+.45+Math.sin(p.t*3)*0.12;
    let recipient=null,nearest=Infinity;
    for(const unit of squad.units){
      if(!unit.alive)continue;
      const distance=Math.hypot(p.x-unit.pos.x,p.z-unit.pos.z);
      if(distance>=TANK_R+.6 && (distance>=TANK_R+.6+2*perkLevels.magnet ||
        losBlocked(unit.pos.x,unit.pos.z,p.x,p.z)))continue;
      // Prefer the nearest damaged teammate when pickup ranges overlap.
      const rank=distance+(unit.hp>=unit.maxHp?ARENA:0);
      if(rank<nearest){recipient=unit;nearest=rank;}
    }
    if(!recipient)continue;
    if(state.perk==='recovery' && !state.reserve && recipient.hp>70)state.reserve=true;
    else recipient.hp=Math.min(recipient.hp+30,recipient.maxHp);
    state.score+=25;
    sfxPickup();
    burst(p.x,p.z,10,0x60e07a,4,.5,'spark',.6);
    scene.remove(p.mesh);
    pickups.splice(i,1);
  }
}

