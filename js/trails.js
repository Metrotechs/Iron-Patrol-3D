'use strict';
// Read the painted road mask once. Half-metre cells are about one tread wide.
const depotPaving=(()=>{
  const c=document.createElement('canvas');
  c.width=c.height=220;
  const g=c.getContext('2d');
  g.drawImage(yardMap.image,0,0,220,220);
  return g.getImageData(0,0,220,220).data;
})();
// Unpaved embankments outside the last loading lane at Yard 12.
function yardVerge(x,z){
  return Math.abs(x)>41 && Math.abs(x)<54 && Math.abs(z)>6 && Math.abs(z)<54;
}
function isPaved(x,z){
  if(battlefields.active())return battlefields.paved(x,z);
  if(state.arena==='yard' && yardVerge(x,z))return false;
  if(ARENA>CLASSIC_RADIUS && Math.max(Math.abs(x),Math.abs(z))>=CLASSIC_RADIUS){
    if(Math.abs(x)>=ARENA || Math.abs(z)>=ARENA)return false;
    if(state.arena==='yard')return outerCrossings.some(row=>Math.abs(z-row)<4.5) ||
      !extendedRails.some(line=>Math.abs(x-line)<2.7);
    const ix=Math.floor((x+ARENA)*2),iz=Math.floor((z+ARENA)*2);
    return outerPaving[(iz*ARENA*4+ix)*4+3]>127;
  }
  if(state.arena==='depot'){
    return depotPaving[(Math.floor(110+2*z)*220+Math.floor(110+2*x))*4+3]>127;
  }
  return state.arena==='yard' && (Math.abs(z)<4.5 || !railLines.some(line=>Math.abs(x-line)<2.7));
}
function trailSurface(x,z){
  if(graphics.weather==='snow' || (state.arena==='arctic' && !isPaved(x,z)))return 'snow';
  if(isPaved(x,z))return 'pavement';
  return raining()?'mud':'dirt';
}

// Each layer holds a matched pair of 54 cm belts on 2.16 m centres.
const imprints={
  pavement:{row:0,life:13,pad:'#100f10b8',rut:'#14161821',lip:'#cbc3ac28'},
  dirt:{row:1,life:65,pad:'#28190fc7',rut:'#67432573',lip:'#b59462a2'},
  mud:{row:2,life:90,pad:'#160e09e0',rut:'#432514bc',lip:'#966e4db3'},
  snow:{row:3,life:80,pad:'#344b64ae',rut:'#6d899ec4',lip:'#f5ffffe9'}
};
const treadMap=canvasTexture(256,(g,s)=>{
  const rand=seededVisuals(451);
  for(const {row,pad,rut,lip} of Object.values(imprints)){
    for(const x of [36,220]){
      const y=(3-row)*64;
      g.fillStyle=rut;g.fillRect(x-23,y,46,64);
      for(const side of [-1,1]){
        for(let j=0;j<63;j+=3){
          g.fillStyle=side===1?lip:pad;
          g.fillRect(x+side*(23+rand()*3)-2,y+j,2+rand()*5,3);
        }
      }
      for(let j=y+2;j<y+63;j+=16){
        g.fillStyle=pad;g.fillRect(x-22,j,44,11);
        g.fillStyle=lip;g.fillRect(x-18,j+10,36,2);
        g.clearRect(x-14,j+3,28,3);
      }
      for(let j=0;j<110;j++)g.clearRect(x-23+rand()*46,y+rand()*62,2,2);
    }
  }
});
treadMap.encoding=THREE.sRGBEncoding;

// Fade on simulation time. Even an old impression only needs a matrix upload
// when written, and it stays the same shape while it fades.
const trailTime={value:0};
function trailBatch(map,rows,capacity){
  const tracks=map===treadMap;
  const geo=new THREE.PlaneGeometry(1,1,tracks?4:1);
  geo.setAttribute('trail',new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4)
    .setUsage(THREE.DynamicDrawUsage));
  const mat=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  if(tracks){
    // The third basis vector interpolates the changing belt offsets across
    // the stamp. On tight turns one belt can even move in reverse.
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,pos.getX(i)*pos.getY(i));
    mat.side=THREE.DoubleSide;mat.forceSinglePass=true;
  }
  mat.onBeforeCompile=shader=>{
    shader.uniforms.trailTime=trailTime;
    shader.uniforms.layerHeight={value:1/rows};
    shader.vertexShader=`
      attribute vec4 trail;
      uniform float trailTime,layerHeight;
      varying float coverage;
    `+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vUv.y=(vUv.y+trail.x)*layerHeight;
      coverage=trail.w*(1.-smoothstep(.32,1.,(trailTime-trail.y)*trail.z));
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      if(coverage<=0.) transformed=vec3(0.);
    `);
    if(tracks)landscape.drape(shader);
    shader.fragmentShader='varying float coverage;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.a*=coverage;');
  };
  const mesh=new THREE.InstancedMesh(geo,mat,capacity);
  mesh.count=0;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  return mesh;
}
const treadMesh=trailBatch(treadMap,4,traces.limit);
// Older soft-ground prints get their own ring so a busy wave doesn't erase
// the entire path in seconds. Pavement scuffs wear off much faster.
const settledTracks=trailBatch(treadMap,4,1280);
settledTracks.renderOrder=-2;treadMesh.renderOrder=-1;
let settledCursor=0;
const stampMatrix=new THREE.Matrix4();
function placeImprint(mesh,i,stamp){
  mesh.setMatrixAt(i,stampMatrix);
  const data=mesh.geometry.attributes.trail;
  data.setXYZW(i,imprints[stamp.surface].row,stamp.born,1/stamp.life,stamp.opacity);
  // Only transfer the changed range of each ring, even if several vehicles
  // stamp between draws. Wrapping once naturally expands to the full ring.
  for(const attr of [data,mesh.instanceMatrix]){
    const range=attr.updateRange,start=i*attr.itemSize,end=start+attr.itemSize;
    const previousEnd=range.offset+range.count;
    range.offset=range.count>0?Math.min(start,range.offset):start;
    range.count=Math.max(previousEnd,end)-range.offset;
    attr.needsUpdate=true;
  }
  mesh.count=Math.max(mesh.count,i+1);
}
function stampTracks(actor,p,heading,scale){
  const last=actor.lastTrack;
  if(!last){actor.lastTrack={x:p.x,z:p.z,h:heading};return;}
  const dx=p.x-last.x,dz=p.z-last.z,distance=Math.hypot(dx,dz);
  if(distance<.03*scale)last.h=heading;
  if(distance<.9*scale)return;
  if(distance<2.5*scale){
    const i=traces.cursor;
    let stamp=traces.stamps[i];
    if(!stamp){
      stamp=traces.stamps[i]={get age(){return trailTime.value-this.born;}};
    }else if(stamp.surface!=='pavement' && stamp.age<stamp.life){
      treadMesh.getMatrixAt(i,stampMatrix);
      placeImprint(settledTracks,settledCursor,stamp);
      settledCursor=(settledCursor+1)%settledTracks.instanceMatrix.count;
    }
    const x=(p.x+last.x)*.5,z=(p.z+last.z)*.5;
    const surface=trailSurface(x,z);
    battlefieldWear.track(x,z,dx,dz,heading,scale);
    stamp.surface=surface;stamp.born=trailTime.value;stamp.life=imprints[surface].life;
    stamp.opacity=surface==='pavement'?.48:.87;
    // Join the actual left/right contact points, even during sideways slip.
    const width=3*scale,overlap=1+.04*scale/distance;
    const x0=Math.cos(last.h)*width,x1=Math.cos(heading)*width;
    const z0=-Math.sin(last.h)*width,z1=-Math.sin(heading)*width;
    stampMatrix.set((x0+x1)*.5,dx*overlap,x1-x0,x,
                    0,0,0,.055,
                    (z0+z1)*.5,dz*overlap,z1-z0,z,
                    0,0,0,1);
    placeImprint(treadMesh,i,stamp);
    traces.cursor=(i+1)%traces.limit;
  }
  last.x=p.x;last.z=p.z;last.h=heading;
}

// Billowing dust, snow powder, spray and falling droplets share one draw.
const wakeMap=canvasTexture(256,(g,s)=>{
  g.drawImage(vaporMap.image,0,192,s,64);
  g.fillStyle='white';g.beginPath();g.ellipse(128,160,104,24,0,0,TAU);g.fill();
  // Broken fans of water taper to the contact patch, with fine droplets
  // above the crest. The largest drops travel on their own ballistic arcs.
  const rand=seededVisuals(789);
  for(let i=0;i<165;i++){
    const x=(rand()-.5)*220,y=1+rand()*32;
    g.strokeStyle=i%3?'#ffffff38':'#ffffff80';
    g.lineWidth=1+rand()*3;
    g.beginPath();g.moveTo(128+x,y);
    g.lineTo(128+x*.32,y+rand()*(62-y));g.stroke();
  }
});
const wakeMesh=trailBatch(wakeMap,4,192);
wakeMesh.setColorAt(0,new THREE.Color());
wakeMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
wakeMesh.renderOrder=1;
const wakePool=Array.from({length:wakeMesh.instanceMatrix.count},()=>({}));
const wakePose=new THREE.Object3D(),wakeTint=new THREE.Color();
let wakeRandom=seededVisuals(329),wakeCount=0;
function emitTrail(actor,p,dt,scale){
  actor.dustT-=dt;
  const speed=Math.hypot(actor.vel.x,actor.vel.z);
  if(speed<2 || actor.dustT>0)return;
  const density=qualityLevels[graphics.quality].density;
  const power=Math.min(1,speed/8);
  actor.dustT=(actor===player?.09:.15)/((.48+.52*density)*(.55+.45*power));
  const sin=Math.sin(actor.h),cos=Math.cos(actor.h);
  const dir=actor.vel.x*sin+actor.vel.z*cos<0?-1:1;
  const wet=raining() || Math.max(wetRoad.value,battlefieldWear.uniforms.surfaceWeather.value.x*.64)>.46;
  for(let side=-1;side<=1;side+=2){
    const x=p.x+(side*1.08*cos-dir*1.37*sin)*scale;
    const z=p.z-(side*1.08*sin+dir*1.37*cos)*scale;
    const surface=trailSurface(x,z);
    const mud=surface==='mud',snow=surface==='snow',road=surface==='pavement';
    if(wet && road)battlefieldWear.ripple(x,z,actor.h,power);
    const flecks=wet?Math.ceil(3*density*power):0;
    for(let j=0;j<=flecks && wakeCount<wakePool.length;j++){
      const q=wakePool[wakeCount++];
      const kick=j?3.6:wet?2.5:.8;
      const out=side*(.4+wakeRandom())*kick*power;
      const back=dir*(.6+wakeRandom())*kick*power;
      q.x=x;q.z=z;q.y=.24*scale;
      q.vx=out*cos-back*sin;q.vz=-out*sin-back*cos;
      q.vy=j?1.6+wakeRandom()*2:.28+wakeRandom()*.55;
      q.drop=j>0;q.born=trailTime.value;
      q.spray=wet && !j;
      q.angle=wet?Math.atan2(-q.vx,-q.vz):0;
      q.life=(.8+.4*wakeRandom())*(j?.55:wet?.62:snow?1.25:road?.85:2.55);
      q.size=scale*(.7+power*.48)*(j?.08+wakeRandom()*.09:.96+wakeRandom()*.55);
      q.opacity=power*(j?.95:wet?.68:snow?.38:road?.13:.28);
      q.tint=j && mud?0x5e3d29:wet?0xc4e5fa:snow?0xeffaff:road?0xa69a87:0xc49b65;
    }
  }
}
function updateTrails(dt){
  trailTime.value+=dt;
  const data=wakeMesh.geometry.attributes.trail;
  for(let i=0;i<wakeCount;){
    const q=wakePool[i],age=trailTime.value-q.born;
    q.x+=dt*q.vx;q.z+=dt*q.vz;
    if(q.drop)q.vy-=dt*12;
    q.y+=dt*q.vy;
    if(age>=q.life || q.y<.05){
      wakePool[i]=wakePool[--wakeCount];wakePool[wakeCount]=q;
      continue;
    }
    const size=q.size*(q.drop?1:.7+age*1.28);
    wakePose.position.set(q.x,q.y+landscape.at(q.x,q.z),q.z);
    wakePose.quaternion.copy(camera.quaternion);
    if(q.angle)wakePose.rotateZ(q.angle);
    wakePose.scale.set(size,size*(q.drop?1.5:q.spray?1.22:1),1);
    wakePose.updateMatrix();
    wakeMesh.setMatrixAt(i,wakePose.matrix);
    wakeMesh.setColorAt(i,wakeTint.setHex(q.tint));
    data.setXYZW(i,q.drop?1:q.spray?3:0,q.born,1/q.life,q.opacity);
    i++;
  }
  wakeMesh.count=wakeCount;
  if(wakeCount)data.needsUpdate=wakeMesh.instanceMatrix.needsUpdate=wakeMesh.instanceColor.needsUpdate=true;
}
function resetTrails(){
  traces.stamps.length=traces.cursor=treadMesh.count=0;
  settledTracks.count=settledCursor=trailTime.value=0;
  wakeCount=wakeMesh.count=0;
  wakeRandom=seededVisuals(329);
  for(const unit of squad.units)unit.lastTrack=null;
}
