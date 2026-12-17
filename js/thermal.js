'use strict';
// Engine exhaust works on the direct renderer too. On the HDR path the
// same tailpipe and the recoiling muzzle also refract the scene behind them.
const thermal=(()=>{
  const engine={value:new THREE.Vector4()},muzzle={value:new THREE.Vector4()};
  const pressure={value:new THREE.Vector4()},strength={value:new THREE.Vector3()};
  const uniforms={engine,muzzle,pressure,hot:strength};
  const point=new THREE.Vector3(),tip=new THREE.Vector3(),pose=new THREE.Object3D();
  const vapor=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
    ...volumeLight.smokeBlend,map:vaporMap,color:0x87888a,transparent:true,opacity:.28,depthWrite:false
  }),48);
  vapor.name='Tailpipe exhaust';vapor.frustumCulled=false;vapor.renderOrder=3;
  vapor.count=0;
  const upload=combatUpload(vapor);
  vapor.material.onBeforeCompile=shader=>volumeLight.smoke(shader);
  scene.add(vapor);

  // xy = screen center, z = distance from the camera, w = projected radius.
  function project(view,source,target,radius){
    point.copy(source).applyMatrix4(view.matrixWorldInverse);
    if(point.z>=-.25)return false;
    const z=-point.z,r=.5*radius*view.projectionMatrix.elements[5]/z;
    point.applyMatrix4(view.projectionMatrix);
    if(Math.abs(point.x)>1+2*r/view.aspect || Math.abs(point.y)>1+2*r)return false;
    target.set(.5+point.x*.5,.5+point.y*.5,z,r);
    return true;
  }
  function exhaust(a,view){
    if(!a.mesh?.visible || a.hp<=0 || a.mesh.position.distanceToSquared(view.position)>32*32)return;
    const data=a.mesh.userData;
    const power=Math.min(1,(a.groundSpeed??a.vel.length())*.135);
    const s=a.mesh.scale.x;
    const cold=graphics.weather==='snow';
    // Dense black damage smoke replaces the fine, short grey pulses.
    if(a.hp>=a.maxHp*.55 && vapor.count<vapor.instanceMatrix.count-5){
      const cos=Math.cos(a.h),sin=Math.sin(a.h);
      const n=graphics.quality==='low'?1:3;
      for(const side of [-1,1])for(let j=0;j<n;j++){
        const t=(weatherClock.value*1.45+data.wear.exhaust+j/n+side*.16+1)%1;
        const distance=s*(1.48+t*(.52+power*1.43));
        const size=s*(.37+power*.42+(cold?.37:0))*(.65+t)*Math.sin(Math.PI*t);
        const x=side*s*.66+Math.sin(t*4)*.08;
        pose.position.set(a.mesh.position.x-sin*distance+cos*x,
          a.mesh.position.y+s*(.83+.71*t*t),
          a.mesh.position.z-cos*distance-sin*x);
        pose.scale.set(size,size*.78,1);pose.updateMatrix();
        vapor.setMatrixAt(vapor.count++,pose.matrix);
      }
    }
    if(!pipeline || (a!==player && view===camera))return;
    tip.set(0,1.12,-1.96);
    data.chassis.localToWorld(tip);
    if(project(view,tip,engine.value,s*1.12))strength.value.x=.27+.73*power;
    if(data.wear.heat>0){
      data.slide[1].getWorldPosition(tip);
      tip.y+=.27*s;
      if(project(view,tip,muzzle.value,s*.82))strength.value.y=data.wear.heat;
    }
  }
  function prepare(view){
    vapor.count=0;strength.value.set(0,0,0);
    if(view===preview || squad.command || settings.reducedShake || reducedMotion.matches ||
        (state.mode!=='play' && state.mode!=='dying' && state.mode!=='perk'))return;
    if(view.position.y<18){
      pose.quaternion.copy(view.quaternion);
      if(view===camera){
        for(const u of squad.units)if(u.alive)exhaust(u,view);
        for(const e of enemies)if(!e.dead)exhaust(e,view);
      }else if(showdown.subject)exhaust(showdown.subject,view);
      upload();
    }
    const b=ordnance.latest;
    if(pipeline && b && b.age<.59){
      tip.set(b.x,b.y+.79,b.z);
      if(project(view,tip,pressure.value,ordnance.radius(b)*.89))strength.value.z=1-b.age/.59;
    }
  }
  const warp=`
    uniform vec4 engine,muzzle,pressure;
    uniform vec3 hot;
    vec2 shimmer(vec2 uv,vec4 source,vec2 aspect,float power){
      vec2 p=(uv-source.xy)*aspect/source.w;
      float r=dot(p*vec2(1.,.82),p*vec2(1.,.82));
      if(r>=1. || viewZ(uv)<source.z-.24)return vec2(0.);
      vec2 flow=p*vec2(.28,.17)-drift*vec2(.056,.34);
      vec2 swirl=vec2(textureLod(fieldNoise,flow,1.).b,textureLod(fieldNoise,flow*.7+.38,1.).b)-.5;
      return swirl*min(.033,source.w*.26)*power*(1.-smoothstep(.03,1.,r))/aspect;
    }
    vec2 refraction(vec2 uv){
      vec2 offset=vec2(0.),aspect=vec2(texel.y/texel.x,1.);
      if(hot.x>0.)offset+=shimmer(uv,engine,aspect,hot.x);
      if(hot.y>0.)offset+=shimmer(uv,muzzle,aspect,hot.y);
      if(hot.z>0.){
        vec2 d=(uv-pressure.xy)*aspect;
        float r=length(d)/pressure.w;
        if(r>.68 && r<1.12 && viewZ(uv)>pressure.z*.87){
          float ripple=sin((r-.91)*17.)*(1.-smoothstep(.01,.21,abs(r-.91)));
          offset+=d/aspect*min(.052,.008/pressure.w)*hot.z*ripple;
        }
      }
      return uv+offset;
    }
  `;
  return {uniforms,prepare,warp};
})();
