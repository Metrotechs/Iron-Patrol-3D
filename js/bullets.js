'use strict';
/* IRON PATROL — bullets.js */
// ================================================================
// BULLETS
// ================================================================
const bulletGeo=new THREE.SphereGeometry(0.1,6,6);
// Reuse the display meshes only. Each shot retains its own simulation state.
const idleShots=[];
// opts: { size, color, pierce, ttl, mortar }
function fireBullet(x,z,h,speed,dmg,fromPlayer,opts){
  opts=opts||{};
  const size=opts.size||1;
  const tint=opts.color!==undefined?opts.color:(fromPlayer?0xffe084:0xff7046);
  const mesh=idleShots.pop() || new THREE.Mesh(bulletGeo,new THREE.MeshBasicMaterial());
  mesh.material.color.setHex(tint);
  mesh.scale.setScalar(size);
  mesh.position.set(x,1+landscape.at(x,z),z);
  const glow=getSprite();
  glow.position.copy(mesh.position);
  glow.material.map=glowTex;
  glow.visible=true; glow.material.blending=THREE.AdditiveBlending;
  glow.material.color.setHex(fromPlayer?0xffcf60:(opts.color ?? 0xff5a30));
  glow.material.opacity=0.9;
  glow.scale.set(0.55*size,0.55*size,1);
  scene.add(mesh);
  bullets.push({x,z,px:x,pz:z,
    source:{x,z,kind:opts.role || 'standard'},
    vx:Math.sin(h)*speed, vz:Math.cos(h)*speed,
    dmg, fromPlayer, owner:opts.owner || (fromPlayer?player:null), mesh, glow, ttl:opts.ttl||2.4, y:1.0,
    size, pierce:opts.pierce||0, mortar:!!opts.mortar,
    exploded:false, lastE:null});
}
function removeBullet(b){
  scene.remove(b.mesh);
  if(idleShots.length<96)idleShots.push(b.mesh);
  else b.mesh.material.dispose();
  recycleSprite(b.glow);
}
function clearBullets(){
  bullets.forEach(removeBullet);
  bullets.length=0;
}
function updateBullets(dt){
  for(let i=bullets.length-1;i>=0 && player.alive && state.mode==='play';i--){
    const b=bullets[i];
    b.ttl-=dt;
    const steps=Math.ceil((Math.abs(b.vx)+Math.abs(b.vz))*dt/0.4)||1;
    let dead = b.ttl<=0;
    for(let s=0;s<steps && !dead;s++){
      b.px=b.x; b.pz=b.z;
      b.x+=b.vx*dt/steps; b.z+=b.vz*dt/steps;
      // bounds
      if(Math.abs(b.x)>ARENA||Math.abs(b.z)>ARENA){ dead=true; break; }
      // obstacles
      for(const o of obstacles){
        if(!o.alive || !o.block || o.kind==='water' || o===b.owner) continue;
        if(b.x>o.x-o.hw-0.05&&b.x<o.x+o.hw+0.05&&b.z>o.z-o.hd-0.05&&b.z<o.z+o.hd+0.05){
          if(o.barrel){ damageBarrel(o); dead=true; }
          else {
            if(o.kind==='base' && !b.fromPlayer)strategy.hit(o,b.dmg);
            if(o.kind==='rival' && b.fromPlayer)rival.hit(o,b.dmg);
            sfxImpact(b.x,b.z,o.kind==='freight'||o.kind==='building'||o.kind==='base'||o.kind==='rival');
            impacts.strike(o,b.x,b.z,false,b);
            if(o.breakable)fronts.hit(o,b.dmg);
            burst(b.x,b.z,4,0xffd070,4,0.25,'spark',0.5);
            dead=true;
          }
          break;
        }
      }
      if(dead) break;
      // tanks
      if(b.fromPlayer){
        for(const e of enemies){
          if(e.dead||e===b.lastE) continue;
          const rr=TANK_R*e.scale*0.9+b.size*0.12;
          if((b.x-e.x)*(b.x-e.x)+(b.z-e.z)*(b.z-e.z) < rr*rr){
            tracers.glance(b,b.x-e.x,b.z-e.z);
            const bonus=b.owner.kind!=='base' && b.owner.groundSpeed>=4 ? .12*perkLevels.momentum : 0;
            damageEnemy(e,b.dmg*(1+bonus)*tactics.armor(e,b),b.source);
            if(e.dead)tactics.credit(b.owner);
            if(!e.dead)sfxImpact(b.x,b.z,true);
            if(b.mortar && !b.exploded){ b.exploded=true; explode(b.x,b.z,4.5,b.dmg*0.55,1.1,'self'); dead=true; break; }
            if(b.pierce>0){
              b.pierce--; b.lastE=e;
              burst(b.x,b.z,2,0xffe9a0,4,0.2,'spark',0.4);
              continue; // pierce through to the next tank
            }
            dead=true; break;
          }
        }
      }else{
        for(const unit of squad.units){
          if(!unit.alive || unit.graceT>0)continue;
          const dx=b.x-unit.pos.x,dz=b.z-unit.pos.z;
          if(dx*dx+dz*dz<TANK_R*TANK_R){
            tracers.glance(b,dx,dz);
            damagePlayer(b.dmg*tactics.armor(unit,b),b.source,unit);dead=true;
            break;
          }
        }
      }
    }
    if(dead){
      // mortar shells detonate wherever they stop (bounds / range / obstacle)
      if(b.mortar && !b.exploded){ b.exploded=true; explode(b.x,b.z,4.5,b.dmg*0.55,1.0,'self'); }
      tracers.stop(b);
      removeBullet(b);
      bullets.splice(i,1); continue;
    }
    b.mesh.position.set(b.x,b.y+landscape.at(b.x,b.z),b.z);
    b.glow.position.copy(b.mesh.position);
  }
}

// ================================================================
// DAMAGE / DEATH / EXPLOSIONS
// ================================================================
function explode(x,z,radius,dmg,scale=1,kind='blast'){
  ordnance.ignite(x,z,scale,kind);
  leaveScorch(x,z,scale);
  if(battlefields.active())frontArt.crater(x,z,scale);
  impacts.blast(x,z,radius);
  scatterProps(x,z,radius);
  debris(x,z,scale);
  burst(x,z,Math.floor(22*scale),0xffa030,7*scale,0.5,'fire',1.3*scale);
  burst(x,z,Math.floor(14*scale),0xffe9a0,9*scale,0.35,'spark',0.7*scale);
  burst(x,z,Math.floor(12*scale),0x55585c,3*scale,1.1,'smoke',1.6*scale);
  burstLightPass(x,z,scale);
  sfxExplode(x,z,scale,kind);
  const d=Math.hypot(x-player.pos.x,z-player.pos.z);
  state.shake=Math.min(state.shake+0.5*scale*Math.max(0,1-d/24),1.2);
  // damage
  if(dmg>0 && player.alive && state.mode!=='over' && state.mode!=='film'){
    const friendly=rival.active && kind==='self';
    if(!friendly)for(const unit of squad.units){
      if(!unit.alive || unit.graceT>0)continue;
      const distance=Math.hypot(x-unit.pos.x,z-unit.pos.z);
      if(distance<radius)damagePlayer(dmg*(1-distance/radius*.6),{x,z,kind},unit);
    }
    if(!player.alive) return;
    // Measure to the structure's footprint. A blast just outside a large
    // building may be nowhere near its center. Destruction mutates the list.
    if(friendly)for(const b of rival.buildings.slice()){
      const distance=Math.hypot(Math.max(0,Math.abs(x-b.x)-b.hw),Math.max(0,Math.abs(z-b.z)-b.hd));
      if(distance<radius)rival.hit(b,dmg*(1-distance/radius*.6));
      if(state.mode==='over' || state.mode==='film')return;
    }
    for(const e of enemies.slice()){
      if(e.dead) continue;
      const de=Math.hypot(x-e.x,z-e.z);
      if(de<radius) damageEnemy(e,dmg*(1-de/radius*0.6),{x,z});
    }
    for(const o of obstacles){
      if(!player.alive) break;
      if(o.alive && o.breakable && kind!=='fuel'){
        const d=Math.hypot(Math.max(0,Math.abs(o.x-x)-o.hw),Math.max(0,Math.abs(o.z-z)-o.hd));
        if(d<radius)fronts.hit(o,dmg*(1-.6*d/radius));
      }
      if(o.alive&&o.barrel){
        const db=Math.hypot(x-o.x,z-o.z);
        if(db<radius) damageBarrel(o);
      }
    }
  }
}
function burstLightPass(x,z,scale){ blastLight(x,z, 9*scale); }

function damageBarrel(o){
  if(!o.alive) return;
  o.hp-=1;
  if(o.hp<=0){
    o.alive=false;
    if(o.mesh){ worldGroup.remove(o.mesh); o.mesh=null; }
    explode(o.x,o.z,7,60,1.15,'barrel');
  }
}

function damageEnemy(e,dmg,source){
  if(e.dead) return;
  e.hp-=dmg;
  if(dmg>0)battleWear.hit(e,source);
  burst(e.x,e.z,3,0xffcf80,5,0.3,'spark',0.6);
  if(e.hp<=0){
    e.dead=true;
    if(e.warningVoice)fadeEffect(e.warningVoice);
    const wreck=leaveWreck(e);
    explode(e.x,e.z, e.heavy?5:3.6, 0, e.heavy?1.3:1,e.boss?'boss':'blast');
    burst(e.x,e.z,10,0x33363a,4,0.9,'smoke',1.4);
    const points=(e.role==='elite'?1000:e.heavy?250:e.role==='rival'?150:100)+
      25*perkLevels.bounty+(activeBoost?.id==='bonus'?50:0);
    if(e.boss)showdown.defeat(e,points,wreck);
    recycleEnemyModel(e);
    state.kills++;
    state.score+=points;
    if(Math.random()<0.22) dropPickup(e.x,e.z);
    const ix=enemies.indexOf(e);
    if(ix>=0) enemies.splice(ix,1);
  }
}

function damagePlayer(dmg,source,unit=player){
  if(!unit.alive || unit.graceT>0)return;
  if(unit===player)recordHit(source,dmg);
  if(dmg>0)unit.damagedAt=state.time;
  unit.hp=Math.max(0,unit.hp-dmg);
  if(dmg>0)battleWear.hit(unit,source);
  state.clean=false;
  unit.graceT=.35+.2*perkLevels.guard;
  if(unit===player){
    sfxHit(source);
    state.shake=Math.min(state.shake+.35,1.2);
    if(!squad.command)hurtFlash();
  }
  if(unit.hp===0){
    unit.alive=false;
    if(!squad.active || !loseUnit(unit))beginDeath();
    explode(unit.pos.x,unit.pos.z,6,0,1.5);
    burst(unit.pos.x,unit.pos.z,16,0x3a3d42,5,1.4,'smoke',2);
    unit.mesh.visible=false;
  }
}
