'use strict';
// The squad shares explored ground. Sight of a moving contact is evaluated
// separately, so terrain memory never displays the live positions of enemies.
const recon=(()=>{
  const range=patrolModels.patrol.sight;
  let side;
  // A single uniform array carries each unit's ground position and sight.
  let positions,lastStamp;
  let layer=null,history=null,terrain=null,stamp=null,nextSample=0;

  let baseSight=null,baseRevision=-1;
  const rigStamps=[new THREE.Vector2(),new THREE.Vector2()];
  function coverage(b){return b.progress<1?6:b===strategy.hq?range:23;}
  const sight=unit=>patrolModels[unit.modelType].sight+campaign.loadout.sight;
  function nearby(x,z,checkCover=false){
    if(airWing.active && airWing.sees(x,z))return true;
    for(const unit of squad.units){
      if(!unit.alive)continue;
      const p=unit.pos,r=sight(unit);
      if((x-p.x)**2+(z-p.z)**2<=r*r &&
         (!checkCover || !losBlocked(p.x,p.z,x,z)))return true;
    }
    if(strategy.active){
      for(const b of strategy.buildings){
        if(!b.progress || (x-b.x)**2+(z-b.z)**2>coverage(b)**2)continue;
        if(!checkCover || !losBlocked(b.x,b.z,x,z,b))return true;
      }
      for(const rig of builders.units){
        if((x-rig.x)**2+(z-rig.z)**2<=14*14 && (!checkCover || !losBlocked(rig.x,rig.z,x,z)))return true;
      }
    }
    return false;
  }
  function canvas2d(width){
    const sheet=document.createElement('canvas');
    sheet.width=sheet.height=width;
    return sheet.getContext('2d');
  }
  // One transparent draw after the world. In the overhead views a fine
  // chart grid makes unexplored ground navigable without revealing cover.
  function buildLayer(){
    side=2*ARENA;
    positions=Array.from({length:SQUAD_LIMIT},()=>new THREE.Vector3(999,999,0));
    lastStamp=positions.map(p=>p.clone());
    history=canvas2d(side*2);
    terrain=canvas2d(300);
    const r=(range+2)*2;
    stamp=canvas2d(r*2);
    const fade=stamp.createRadialGradient(r,r,r-7,r,r,r);
    fade.addColorStop(0,'#fff');fade.addColorStop(1,'#fff0');
    stamp.fillStyle=fade;
    stamp.fillRect(0,0,2*r,2*r);
    const memory=new THREE.CanvasTexture(history.canvas);
    memory.generateMipmaps=false;
    memory.minFilter=THREE.LinearFilter;
    memory.flipY=false;
    const mat=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,depthTest:false,
      uniforms:{facilities:{value:null},hasBase:{value:false},memory:{value:memory},units:{value:positions},span:{value:side},
        topDown:{value:1}},
      vertexShader:`
        varying vec2 ground;
        void main(){
          vec4 point=modelMatrix*vec4(position,1.);
          ground=point.xz;
          gl_Position=projectionMatrix*viewMatrix*point;
        }`,
      fragmentShader:`
        varying vec2 ground;
        uniform sampler2D memory,facilities;
        uniform bool hasBase;
        uniform vec3 units[${SQUAD_LIMIT}];
        uniform float span,topDown;
        void main(){
          float gap=1000.;
          for(int i=0;i<${SQUAD_LIMIT};i++){
            if(i==3 && !hasBase)break;
            gap=min(gap,distance(ground,units[i].xy)-units[i].z);
          }
          if(gap < -4.)discard;
          float veil=smoothstep(-4.,2.,gap);
          vec2 uv=ground/span+.5;
          float edge=max(abs(ground.x),abs(ground.y))-.5*span;
          if(hasBase && edge<0.)veil*=1.-texture2D(facilities,uv).a;
          float seen=texture2D(memory,uv).a*(1.-smoothstep(0.,4.,edge));
          vec2 cell=abs(fract(ground/10.+.5)-.5)*10.;
          float grid=1.-smoothstep(.02,.14,min(cell.x,cell.y));
          float crossMark=1.-smoothstep(.1,.7,max(cell.x,cell.y));
          float ink=grid*(.32+.68*crossMark)*(1.-smoothstep(0.,1.,edge));
          vec3 dark=vec3(.004,.012,.018)+vec3(.026,.061,.074)*ink;
          float strength=mix(1.,.67,seen);
          gl_FragColor=vec4(dark,veil*strength*topDown);
          #include <encodings_fragment>
        }`
    });
    layer=new THREE.Mesh(new THREE.PlaneGeometry(620,620),mat);
    layer.name='Exploration';
    layer.rotation.x=-Math.PI/2;
    layer.position.y=.12;
    layer.renderOrder=1000;
    scene.add(layer);
  }
  // Roads and permanent cover are drawn once per map. A destination-in
  // mask clips this chart to the explored portion in drawMap().
  function buildChart(){
    const g=terrain,k=300/side;
    g.setTransform(k,0,0,k,150,150);
    g.fillStyle='#1b3138';g.fillRect(-ARENA,-ARENA,side,side);
    function line(x,z,x2,z2,width,color){
      g.strokeStyle=color;g.lineWidth=width;
      g.beginPath();g.moveTo(x,z);g.lineTo(x2,z2);g.stroke();
    }
    const road='#3a5358';
    if(battlefields.active())battlefields.chart(g);
    else if(state.arena==='depot'){
      g.lineWidth=6;g.strokeStyle=road;
      g.strokeRect(-67,-67,134,134);g.strokeRect(-21,-16,42,32);
      line(-67,0,67,0,6,road);line(0,-67,0,67,6,road);
    }else if(state.arena==='yard'){
      for(const x of extendedRails)line(x,-ARENA,x,ARENA,2.7,road);
      for(const z of outerCrossings)line(-ARENA,z,ARENA,z,6,road);
    }
    if(state.large){
      for(const road of frontlineRoads){
        for(let i=1;i<road.length;i++)line(...road[i-1],...road[i],7,'#40565a');
      }
    }
    for(const o of obstacles){
      if(o.kind==='wall' || o.barrel || !o.block)continue;
      g.fillStyle=o.kind==='rock'?'#697878':'#85959a';
      g.fillRect(o.x-o.hw,o.z-o.hd,o.hw*2,o.hd*2);
    }
  }
  // Cache the base footprint separately from explored terrain. Stationary
  // structures require no texture uploads while both rigs are parked.
  function refreshBase(sample){
    let dirty=baseRevision!==strategy.revision;
    if(!dirty && !sample)return false;
    for(const [i,rig] of builders.units.entries()){
      if((rigStamps[i].x-rig.x)**2+(rigStamps[i].y-rig.z)**2>=.16)dirty=true;
    }
    if(!dirty && !airWing.active)return false;
    baseRevision=strategy.revision;
    baseSight.clearRect(0,0,side*2,side*2);
    function reveal(p,r){
      const radius=2*(r+2);
      baseSight.drawImage(stamp.canvas,p.x*2+side-radius,p.z*2+side-radius,radius*2,radius*2);
    }
    // The marked objective is charted from the start. Its beacon only
    // opens the terrain overlay. It grants no sight of units or other sites.
    if(rival.hq?.alive){
      baseSight.globalAlpha=.82;
      reveal(rival.hq,9);
      baseSight.globalAlpha=1;
    }
    for(const b of strategy.buildings)if(b.progress>0)reveal(b,coverage(b));
    for(const [i,rig] of builders.units.entries()){
      rigStamps[i].set(rig.x,rig.z);
      reveal(rig,14);
    }
    if(airWing.active)for(const f of airWing.friends)reveal(f,f.spec.sight);
    history.drawImage(baseSight.canvas,0,0);
    layer.material.uniforms.facilities.value.needsUpdate=true;
    return true;
  }
  function reset(active){
    if(baseSight){
      layer.material.uniforms.facilities.value.dispose();
      layer.material.uniforms.facilities.value=null;
      layer.material.uniforms.hasBase.value=false;
      baseSight=null;
    }
    if(!active || side!==2*ARENA){
      if(layer){
        scene.remove(layer);
        layer.geometry.dispose();
        layer.material.uniforms.memory.value.dispose();
        layer.material.dispose();
        layer=history=stamp=terrain=null;
      }
      if(!active)return;
    }
    if(!layer)buildLayer();
    if(strategy.active)enableBaseSight();
    history.clearRect(0,0,side*2,side*2);
    for(const p of positions)p.set(999,999,0);
    for(const p of lastStamp)p.set(999,999,0);
    nextSample=0;
    buildChart();
  }
  function enableBaseSight(){
    baseRevision=-1;
    baseSight=canvas2d(side*2);
    const map=new THREE.CanvasTexture(baseSight.canvas);
    map.generateMipmaps=map.flipY=false;
    map.minFilter=THREE.LinearFilter;
    layer.material.uniforms.facilities.value=map;
    layer.material.uniforms.hasBase.value=true;
  }
  function update(){
    if(airWing.active && !baseSight)enableBaseSight();
    const sample=state.time>=nextSample;
    let changed=baseSight && refreshBase(sample);
    for(const unit of squad.units){
      const i=unit.id-1,p=positions[i];
      if(!unit.alive){p.set(999,999,0);continue;}
      p.set(unit.pos.x,unit.pos.z,sight(unit));
      if(!sample || lastStamp[i].distanceToSquared(p)<.16)continue;
      lastStamp[i].copy(p);
      const r=(p.z+2)*2;
      history.drawImage(stamp.canvas,Math.round(p.x*2)+side-r,Math.round(p.y*2)+side-r,2*r,2*r);
      changed=true;
    }
    if(sample)nextSample=state.time+.1;
    if(changed)layer.material.uniforms.memory.value.needsUpdate=true;
    for(const e of enemies){
      // Once a warning starts, retain its telegraph until the pattern ends.
      e.mesh.visible=state.duel || nearby(e.x,e.z,true) || bossAttacking(e);
    }
    for(const item of pickups)item.mesh.visible=nearby(item.x,item.z);
  }
  function prepare(height){
    if(state.mode==='film'){layer.visible=false;return;}
    // At driving height, use distance fog so the veil has no visible horizon.
    // Visibility of units and minimap contacts always comes from squad sight.
    // A map projected behind the aircraft would paint its grid over the
    // rotor. Flight view uses the same distance haze as a driver's camera.
    const flight=airUI.following;
    const blend=flight?0:squad.command?1:clamp((height-11)/7,0,1);
    layer.visible=blend>0;
    layer.material.uniforms.topDown.value=blend;
    if(blend<1){
      const fog=scene.fog;
      // The flight camera sits twelve units back and above the craft.
      const extra=(flight?flight.spec.sight:sight(player))-range;
      fog.near=lerp(Math.min(fog.near,(flight?24:17)+extra),fog.near,blend);
      fog.far=lerp(Math.min(fog.far,(flight?57:38)+extra),fog.far,blend);
    }
  }
  function drawMap(g,X,Z,k){
    const start=X(-ARENA),w=side*k;
    g.save();
    g.drawImage(terrain.canvas,start,start,w,w);
    g.globalCompositeOperation='destination-in';
    g.drawImage(history.canvas,start,start,w,w);
    g.globalCompositeOperation='destination-over';
    g.fillStyle='#0a1920';g.fillRect(0,0,150,150);
    g.globalCompositeOperation='source-over';
    g.strokeStyle='#92afbb38';g.lineWidth=.6;
    g.beginPath();
    const limit=state.large?100:60;
    for(let a=-limit;a<=limit;a+=20){
      g.moveTo(X(a),start);g.lineTo(X(a),start+w);
      g.moveTo(start,Z(a));g.lineTo(start+w,Z(a));
    }
    g.stroke();g.strokeRect(start,start,w,w);
    g.beginPath();g.rect(start,start,w,w);g.clip();
    g.beginPath();
    for(const unit of squad.units){
      if(!unit.alive)continue;
      const x=X(unit.pos.x),y=Z(unit.pos.z),r=sight(unit)*k;
      g.moveTo(x+r,y);g.arc(x,y,r,0,TAU);
    }
    if(strategy.active){
      for(const b of strategy.buildings)if(b.progress>0){
        const r=coverage(b)*k;
        g.moveTo(X(b.x)+r,Z(b.z));g.arc(X(b.x),Z(b.z),r,0,TAU);
      }
      for(const rig of builders.units){
        g.moveTo(X(rig.x)+14*k,Z(rig.z));g.arc(X(rig.x),Z(rig.z),14*k,0,TAU);
      }
    }
    if(airWing.active)for(const f of airWing.friends){
      const x=X(f.x),y=Z(f.z),r=f.spec.sight*k;
      g.moveTo(x+r,y);g.arc(x,y,r,0,TAU);
    }
    g.fillStyle='#9edbd02b';g.fill();
    g.restore();
  }
  return {reset,update,prepare,nearby,drawMap,range,redraw(){if(terrain)buildChart();}};
})();
