'use strict';
// Local presentation only. Each full-detail vehicle keeps four strike sites,
// three surface deposits and one short recoil animation. No simulation RNG.
const battleWear=(()=>{
  function create(){
    return {base:{value:0},coat:new THREE.Vector4(0,0,0,0),
      hits:Array.from({length:4},()=>new THREE.Vector4(0,0,0,0)),
      count:0,lastX:null,lastZ:null,kick:0,heat:0,exhaust:0,pitch:0,bank:0};
  }
  function reset(data){
    const w=data.wear;
    w.coat.set(0,0,0,0);
    for(const hit of w.hits)hit.set(0,0,0,0);
    w.count=w.kick=w.heat=w.exhaust=w.pitch=w.bank=0;
    w.lastX=w.lastZ=null;
    for(const part of data.slide)part.position.z=part.userData.restZ;
  }

  // Use the parent plate's coordinates, including the individual fenders
  // in a batch. Turret marks stay fixed on the turret as it turns.
  function finish(shader,w){
    shader.uniforms.frameBase=w.base;
    shader.uniforms.soiling={value:w.coat};
    shader.uniforms.strikes={value:w.hits};
    shader.uniforms.spatter={value:terrainNoise};
    shader.vertexShader='uniform float frameBase; varying vec3 platePoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        platePoint=position;
        #ifdef USE_INSTANCING
          platePoint=(instanceMatrix*vec4(platePoint,1.)).xyz;
        #endif
        if(modelMatrix[3].y>frameBase+.6)platePoint.y+=1.245;
      `);
    shader.fragmentShader=`
      varying vec3 platePoint;
      uniform sampler2D spatter;
      uniform vec4 soiling,strikes[4];
    `+shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      float dentHeight=0.;
      float gouge=0.;
      if(dot(soiling,vec4(1.))>.002){
        vec2 sampleAt=platePoint.xz+vec2(.81,-.78)*platePoint.y;
        vec3 grit=texture2D(spatter,sampleAt*.34).rgb-.5;
        float grime=clamp(grit.r*1.9+grit.b*2.5+grit.g*.87,-.9,.9);
        // Thin rain streaks run down vertical plates. Track spray builds up
        // above the wheel wells, leaving the upper hull colour readable.
        float skirt=smoothstep(.78,1.29,abs(platePoint.x));
        vec2 streakUV=vec2(platePoint.z+platePoint.x*.81,platePoint.y*.083);
        float streak=texture2D(spatter,streakUV*.68).r-.5;
        float height=platePoint.y-grime*.43-streak*.43-skirt*.16;
        float powder=soiling.x*(1.-smoothstep(.42,1.52,height));
        float clay=soiling.y*(1.-smoothstep(.48,1.29,height));
        float snow=.8*soiling.z*clamp(.72*(1.-smoothstep(.36,.98,height))+
          .83*smoothstep(.15,.82,inverseTransformDirection(normal,viewMatrix).y)*
          smoothstep(-.21,.17,grime),0.,1.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.283,.135),powder*.75);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.070,.025)*(1.+grime),clay*.95);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.87,.94),snow*.92);
        roughnessFactor=mix(roughnessFactor,.91,powder+snow-powder*snow);
        roughnessFactor=mix(roughnessFactor,.44,clay);
        if(soiling.w>0.){
          // A shallow bowl with an uneven bright lip and bare-metal scrapes.
          float pit=2.,scratch=0.,rimLight=0.;
          for(int i=0;i<4;i++){
            vec4 strike=strikes[i];
            if(strike.w<=0.)continue;
            vec3 d=(platePoint-strike.xyz)/strike.w;
            float r=length(d);
            if(r<pit)rimLight=clamp(.49-d.y*1.3+d.x*.35+grit.g*2.,.0,1.);
            pit=min(pit,r);
            float slash=d.y+(.19-.16*float(i))*d.x-.24*d.z;
            float line=abs(slash-.31+grit.r*.29);
            scratch=max(scratch,(1.-smoothstep(.009,.052,line))*
              (1.-smoothstep(.66,1.64,r))*smoothstep(.45,.71,r));
          }
          float r=pit+grime*.21;
          float soot=1.-smoothstep(.46,1.38,r);
          float lip=1.-smoothstep(.016,.112,abs(r-.53));
          float core=1.-smoothstep(.29,.51,r);
          float blister=smoothstep(.5,.6,r)*(1.-smoothstep(.6,.91,r));
          dentHeight=.58*lip-2.1*core;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.057,.026),blister*soiling.w*.54);
          metalnessFactor=mix(metalnessFactor,.12,soot*soiling.w);
          gouge=max(scratch*.58,lip*rimLight)*soiling.w;
          diffuseColor.rgb*=1.-soiling.w*(.59*soot+.406*core);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.50,.39),gouge);
          roughnessFactor=mix(roughnessFactor,.27,gouge);
          metalnessFactor=mix(metalnessFactor,.82,gouge);
        }
      }
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      // Screen-space slope shades the recessed rim without deforming geometry.
      vec2 slope=vec2(dFdx(dentHeight),dFdy(dentHeight));
      normal=normalize(normal+vec3(clamp(slope,-.52,.52)*soiling.w,0.));
    `).replace('#include <output_fragment>',`
      outgoingLight+=vec3(.105,.084,.059)*gouge*(1.-darkSky*.8);
      #include <output_fragment>
    `);
  }

  function hit(actor,source){
    if(!actor.mesh?.userData?.wear || actor.hp<=0)return;
    const p=actor.pos||actor,w=actor.mesh.userData.wear;
    const n=w.count++,top=n%3===1;
    const bearing=Number.isFinite(source?.x) && Number.isFinite(source.z)?
      Math.atan2(source.x-p.x,source.z-p.z):actor.h+n*2.4;
    const angle=bearing-(top?actor.aimH:actor.h);
    const x=Math.sin(angle),z=Math.cos(angle);
    const jitter=Math.sin(n*4.21+.37);
    const a=top?.73:1.35,b=top?.68:1.47;
    const mark=w.hits[n%w.hits.length];
    const y=(top?1.39:.846)+.046*jitter;
    const radius=(top?.24:.276)+.036*Math.cos(n*2.1);
    if(Math.abs(x)*b>Math.abs(z)*a){
      mark.set(Math.sign(x)*a,y,clamp(z*a/Math.abs(x)+jitter*.33,-b*.73,b*.73),radius);
    }else{
      mark.set(clamp(x*b/Math.abs(z)+jitter*.42,-a*.72,a*.72),y,Math.sign(z)*b,radius);
    }
    w.coat.w=1;
    if(actor.mesh.visible){
      const s=actor.mesh.scale.x;
      impacts.spray('metal',p.x+Math.sin(bearing)*s*1.42,y*s,p.z+Math.cos(bearing)*s*1.42,
        Math.sin(bearing),Math.cos(bearing));
    }
  }

  function fire(actor){
    if(!actor?.mesh?.visible || !actor.mesh.userData.wear)return;
    const w=actor.mesh.userData.wear;
    w.kick=.21;
    w.heat=Math.min(1,w.heat+.81);
  }
  function recoil(actor,w,dt){
    if(!w.kick)return;
    const d=actor.mesh.userData;
    w.kick=Math.max(0,w.kick-dt);
    const t=1-w.kick/.21;
    const motion=!settings.reducedShake && !reducedMotion.matches;
    const force=motion?Math.min(1,t*6)*(1-t)**2:0;
    const slide=force*.43;
    for(const part of d.slide)part.position.z=part.userData.restZ-slide;
    if(actor.extras)for(const part of actor.extras.children){
      if(part.userData.restZ!==undefined)part.position.z=part.userData.restZ-slide;
    }
    // Tilt opposite the shot, then settle back on the ordinary suspension.
    const yaw=actor.aimH-actor.h;
    d.chassis.rotation.x=w.pitch-.062*force*Math.cos(yaw);
    d.chassis.rotation.z=w.bank+.062*force*Math.sin(yaw);
  }
  function travel(actor,dt){
    if(!actor.mesh?.userData?.wear || actor.hp<=0)return;
    const p=actor.pos||actor,w=actor.mesh.userData.wear,c=w.coat;
    // Only distance driven adds material. Ignore deployment and network warps.
    const dist=w.lastX===null?0:Math.hypot(p.x-w.lastX,p.z-w.lastZ);
    w.lastX=p.x;w.lastZ=p.z;
    const surface=trailSurface(p.x,p.z);
    const step=dist<2?dist:0;
    c.x=clamp(c.x+step*(surface==='dirt'?.043:-.009)-(raining()?.23:0)*dt,0,1);
    const rain=(raining() || wetRoad.value>.5) && graphics.weather!=='snow';
    const fallingSnow=graphics.weather==='snow' || (state.arena==='arctic' && fronts.intensity>.2);
    const settledSnow=fallingSnow && step<dt*1.15?dt*.045:0;
    const wetMud=step>0 && surface==='mud';
    c.y=clamp(c.y+step*(wetMud?.064:-.014)-(rain && !wetMud?.082:0)*dt,0,1);
    c.z=clamp(c.z+settledSnow+(surface==='snow'?step*.054:-dt*.42),0,1);
    if(actor.hp>=actor.maxHp && c.w>0){
      c.w=Math.max(0,c.w-dt*2);
      if(!c.w){w.count=0;for(const v of w.hits)v.w=0;}
    }
    // Integrate travel so changing throttle cannot jump the exhaust animation.
    w.exhaust=(w.exhaust+.094*step)%1;
    w.heat=Math.max(0,w.heat-.56*dt);
    recoil(actor,w,dt);
  }
  function update(dt){
    for(const u of squad.units)if(u.alive)travel(u,dt);
    for(const e of enemies)if(!e.dead)travel(e,dt);
  }

  // Rebuild from visible actors, never leave an exhaust trail behind a
  // hidden contact. A single batch covers the entire Frontline roster.
  const smoke=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
    ...volumeLight.smokeBlend,map:vaporMap,transparent:true,opacity:.78,depthWrite:false
  }),256);
  smoke.material.onBeforeCompile=shader=>volumeLight.smoke(shader);
  smoke.name='Engine smoke';smoke.frustumCulled=false;smoke.renderOrder=3;
  smoke.count=0;smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  smoke.setColorAt(0,new THREE.Color());
  smoke.instanceColor.setUsage(THREE.DynamicDrawUsage);
  scene.add(smoke);
  const pose=new THREE.Object3D(),tint=new THREE.Color();
  function plume(actor,building){
    if(!actor.mesh?.visible || !(actor.maxHp>0) || actor.hp<=0 || actor.hp>=actor.maxHp*.55 ||
      (building && actor.progress<1))return;
    const p=actor.pos||actor,s=building?1.35:actor.mesh.scale.x;
    const power=1-actor.hp/(actor.maxHp*.55);
    const x=p.x-(building?0:Math.sin(actor.h)*s*1.13);
    const z=p.z-(building?0:Math.cos(actor.h)*s*1.13);
    const count=2+Math.round(qualityLevels[graphics.quality].density*4);
    const time=settings.reducedShake || reducedMotion.matches?0:weatherClock.value;
    const shade=.059-.052*power;
    tint.setRGB(shade,shade*.94,shade*.86);
    for(let i=0;i<count && smoke.count<smoke.instanceMatrix.count;i++){
      const t=(time*.79+i/count+.43)%1;
      const age=t*t;
      const size=s*(.69+power*1.14)*(.75+t)*Math.min(1,(1-t)*5);
      const lag=t*.13;
      pose.position.set(x-age*(raining()?2.7:1.45)-lag*(actor.vel?.x||0),
        actor.mesh.position.y+(building?actor.h:1.05*s)+s*t*(1.66+power*2.22),
        z+age*.67-lag*(actor.vel?.z||0));
      pose.scale.set(size,size,1);pose.updateMatrix();
      smoke.setMatrixAt(smoke.count,pose.matrix);
      smoke.setColorAt(smoke.count++,tint);
    }
  }
  function prepare(view){
    smoke.count=0;
    if(view!==preview && (state.mode==='play'||state.mode==='perk'||state.mode==='dying')){
      pose.quaternion.copy(view.quaternion);
      for(const u of squad.units)if(u.alive)plume(u,false);
      for(const e of enemies)if(!e.dead)plume(e,false);
      if(strategy.active)for(const b of strategy.buildings)plume(b,true);
      if(rival.active)for(const b of rival.buildings){
        if(b.known && recon.nearby(b.x,b.z))plume(b,true);
      }
    }
    if(smoke.count)smoke.instanceMatrix.needsUpdate=smoke.instanceColor.needsUpdate=true;
  }
  // Resolve only already-received shot endpoints, with no extra data on
  // the wire. An absent unit or obscured opponent cannot generate effects.
  function remoteShot({enemy,x,z,tx,tz}){
    function find(units,x,z){
      let closest=null,limit=1.35**2;
      for(const unit of units){
        if(!unit.mesh?.visible || !unit.remote)continue;
        const d=(unit.remote.x-x)**2+(unit.remote.z-z)**2;
        if(d<limit){closest=unit;limit=d;}
      }
      return closest;
    }
    fire(find(enemy?enemies:squad.units,x,z));
    const target=find(enemy?squad.units:enemies,tx,tz);
    if(target)hit(target,{x,z});
    else impacts.spray('metal',tx,1,tz,0,1);
  }
  return {create,finish,reset,fire,hit,update,prepare,remoteShot};
})();
