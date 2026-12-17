'use strict';
/* IRON PATROL — armory.js */
// ================================================================
// ARMORY — nine systems, then five upgrades to a single module
// ================================================================
const ARMORY=[
  {id:'twin',    name:'TWIN CANNON'},    // wave 2  — parallel second barrel
  {id:'mg',      name:'COAX MG'},        // wave 3  — rapid tracer fire
  {id:'heavy',   name:'HEAVY SHELLS'},   // wave 4  — 1.8x cannon damage, big shells
  {id:'side',    name:'SIDE BLASTERS'},  // wave 5  — angled flank shots
  {id:'pierce',  name:'PIERCE ROUNDS'},  // wave 6  — shells punch through 3 tanks
  {id:'mortar',  name:'MORTAR BARRAGE'}, // wave 7  — periodic HE blast shells
  {id:'gatling', name:'GATLING MOUNT'},  // wave 8  — upgraded MG (dmg + rate)
  {id:'quad',    name:'QUAD CANNON'},    // wave 9  — four parallel barrels
  {id:'over',    name:'OVERCHARGE'}      // wave 10 — +30% dmg, faster reloads
];
const ARM_TRK =new THREE.MeshLambertMaterial({color:0x33343a});
const ARM_DK  =new THREE.MeshLambertMaterial({color:0x2f3d28});
const ARM_ACC =new THREE.MeshLambertMaterial({color:0x8fc24e});
const ARM_CRATE=new THREE.MeshLambertMaterial({color:0x7a6a45});

function clearExtras(unit=player){
  if(!unit.extras) return;
  unit.turretMesh.remove(unit.extras);
  disposeObj(unit.extras,[ARM_TRK,ARM_DK,ARM_ACC,ARM_CRATE]);
  unit.extras=null;
}
function ensureExtras(unit){
  if(!unit.extras){
    unit.extras=new THREE.Group();
    unit.turretMesh.add(unit.extras);
  }
  return unit.extras;
}
function sideBarrel(x,len,r){
  const b=new THREE.Mesh(new THREE.CylinderGeometry(r,r*1.15,len,8),ARM_TRK);
  b.rotation.x=Math.PI/2; b.position.set(x,0.02,len/2+0.35); b.castShadow=true;
  return b;
}
function addLoadoutVisual(id,unit){
  if(!unit.turretMesh) return;
  const g=ensureExtras(unit);
  const first=g.children.length;
  if(id==='twin'){ g.add(sideBarrel(-0.34,1.6,0.055)); g.add(sideBarrel(0.34,1.6,0.055)); }
  else if(id==='mg'){
    const box=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.16,0.55),ARM_DK);
    box.position.set(-0.75,0.1,0.5); g.add(box);
    g.add(sideBarrel(-0.75,0.5,0.04));
  }
  else if(id==='heavy'){
    const boost=new THREE.Mesh(new THREE.CylinderGeometry(0.19,0.19,0.3,10),ARM_DK);
    boost.rotation.x=Math.PI/2; boost.position.set(0,0.02,2.05); g.add(boost);
  }
  else if(id==='side'){
    for(const s of [-1,1]){
      const st=sideBarrel(0.8*s,0.8,0.06);
      st.rotation.y=-s*0.3; g.add(st);
      const m=sideBarrel(-0.8*s,0.8,0.06); g.add(m);
    }
  }
  else if(id==='pierce'){
    const collar=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.14,0.18,10),ARM_ACC);
    collar.rotation.x=Math.PI/2; collar.position.set(0,0.02,1.15); g.add(collar);
  }
  else if(id==='mortar'){
    const tube=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.14,1.0,10),ARM_DK);
    tube.position.set(0.55,0.45,-0.35); tube.rotation.x=-0.5; tube.castShadow=true; g.add(tube);
    const base=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.18,0.3),ARM_TRK);
    base.position.set(0.55,0.05,-0.55); g.add(base);
  }
  else if(id==='gatling'){
    g.add(sideBarrel(-0.9,0.6,0.04)); g.add(sideBarrel(-0.6,0.6,0.04));
  }
  else if(id==='quad'){ g.add(sideBarrel(-0.68,1.5,0.05)); g.add(sideBarrel(0.68,1.5,0.05)); }
  else if(id==='over'){
    const mast=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,0.6,6),ARM_TRK);
    mast.position.set(-0.4,0.5,-0.5); g.add(mast);
    const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.09,8,8),
      new THREE.MeshBasicMaterial({color:0xffc23a}));
    beacon.position.set(-0.4,0.82,-0.5); g.add(beacon);
  }
  if(['twin','heavy','quad','pierce'].includes(id)){
    for(const part of g.children.slice(first))part.userData.restZ=part.position.z;
  }
}
const MAX_AP=5;
function updateAPCrate(unit){
  const g=ensureExtras(unit);
  let crate=g.getObjectByName('ap');
  if(!crate){
    crate=new THREE.Mesh(new THREE.BoxGeometry(.34,.25,.36),ARM_CRATE);
    crate.name='ap';
    crate.position.set(.48,.24,-.52);
    crate.castShadow=true;
    g.add(crate);
  }
  crate.scale.x=1+.25*(state.apTier-1);
}

function unlockNextWeapon(n){
  const idx=n-2;
  if(idx>=0 && idx<ARMORY.length){
    const w=ARMORY[idx];
    if(state.loadout.indexOf(w.id)<0){
      state.loadout.push(w.id);
      for(const unit of squad.units)if(unit.alive){
        if(w.id==='over'){unit.dmgMul*=1.3;unit.cdMul*=.9;}
        addLoadoutVisual(w.id,unit);
      }
      sfxArmory();
      return w;
    }
  }
  const tier=Math.min(MAX_AP,idx-ARMORY.length+1);
  if(tier>state.apTier){
    state.apTier=tier;
    for(const unit of squad.units)if(unit.alive){
      unit.dmgMul=1.3*(1+.12*tier);
      unit.cdMul=.9*(1-.04*tier);
      updateAPCrate(unit);
    }
    sfxArmory();
    return {name:'AP-'+state.apTier+' ROUNDS'};
  }
  return null;
}
function loadoutLabel(){
  const names=[];
  for(const w of ARMORY) if(state.loadout.indexOf(w.id)>=0) names.push(w.name);
  if(state.apTier) names.push('AP-'+state.apTier);
  return names.length? names.join(' · ') : 'MAIN GUN';
}

