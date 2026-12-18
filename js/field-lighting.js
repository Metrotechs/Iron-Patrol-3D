'use strict';
// One depth-tested draw for light scattered in the air and reflected off the
// road. All positions are in world metres, before either output pipeline.
const fieldLighting=(()=>{
  const slices=5,beamSteps=48,ringSteps=128,reach=13,beamRows=7,blastRows=4;
  const lampColor=headlamp.color.clone(),lampDistance=headlamp.distance;
  let mesh,position,profile,index,vertices,indices,origin,dx,dz,depth;
  // Two chassis lenses and two nearby security lights. The finish shader
  // integrates their light through visible air using the existing scene depth.
  const sources=Array.from({length:4},()=>new THREE.Vector4());
  const axes=Array.from({length:4},()=>new THREE.Vector4());
  const count={value:0},scratch=new THREE.Vector3();
  const uniforms={coneCount:count,coneSources:{value:sources},coneAxes:{value:axes}};
  const cones=`
    uniform int coneCount;
    uniform vec4 coneSources[4],coneAxes[4];
    vec3 shafts(vec3 delta,vec3 base){
      vec3 eye=toWorld[3].xyz;
      float farT=length(delta);
      vec3 ray=delta/max(.001,farT);
      vec3 light=vec3(0.);
      for(int i=0;i<coneCount;i++){
        vec4 source=coneSources[i],axis=coneAxes[i];
        vec3 q=eye-source.xyz;
        float b=dot(ray,axis.xyz),a=dot(q,axis.xyz);
        float cross2=max(.001,1.-b*b);
        // Closest approach of the sightline to the finite light axis.
        // Fade the chord at the camera and first opaque surface.
        float along=clamp((a-b*dot(q,ray))/cross2,.0,axis.w);
        float t=b*along-dot(q,ray);
        bool patrol=source.w<0.;
        float width=.13+along*(patrol?.145:.137);
        vec3 offset=q+ray*t-axis.xyz*along;
        float d2=dot(offset,offset)/(width*width);
        float halfSpan=width*inversesqrt(cross2+.027);
        if(d2>2.2 || t-halfSpan>farT || t+halfSpan<0.)continue;
        float path=max(.0,min(farT,t+halfSpan)-max(.0,t-halfSpan));
        // A camera inside a beam sees the air ahead, without a bright
        // full-screen veil from the near end of the chord.
        float span=min(1.6,path/(width*2.))*smoothstep(.65,4.3,t);
        float focus=exp(-d2*2.65)*(1.-smoothstep(.46,1.38,d2));
        vec3 p=eye+ray*clamp(t,0.,farT);
        float grain=textureLod(fieldNoise,p.xz*.074+p.y*vec2(.062,-.11)+drift*vec2(.024,-.009),1.6).b;
        float falloff=(1.-smoothstep(.72*axis.w,axis.w,along))/(1.+along*.15);
        float air=focus*span*falloff*clamp(.97+(grain-.5)*3.8,.54,1.38)*
          (patrol?.087+.055*wet:.156+.09*wet);
        // Grazing surfaces catch the edge of the moving pool. The chassis
        // already has slope-following fans for the ground contribution.
        vec3 surface=q+delta;
        float u=dot(surface,axis.xyz);
        vec3 off=surface-axis.xyz*u;
        float r=.13+max(0.,u)*.137;
        float pool=patrol?0.:smoothstep(.4,2.,u)*(1.-smoothstep(axis.w,axis.w+.15,u))*
          (1.-smoothstep(.14,1.,dot(off,off)/(r*r)));
        vec3 tint=patrol?vec3(1.,.81,.49):vec3(.52,.8,1.);
        light+=abs(source.w)*tint*(air+pool*(.075+min(base,vec3(.48))*.79));
      }
      return light;
    }
  `;
  // A descending beam can clear a low wall. Clip its axis against visible
  // cover in three dimensions. Hidden structures never influence the light.
  function limit(items,x,y,z,dir,range){
    const sx=1/(dir.x||1e-8),sz=1/(dir.z||1e-8);
    for(const o of items){
      if(!o.alive || o.block===false || o.known===false || o.kind==='water')continue;
      const tx=(o.x-x)*sx,tz=(o.z-z)*sz;
      const wx=o.hw*Math.abs(sx),wz=o.hd*Math.abs(sz);
      const near=Math.max(0,tx-wx,tz-wz,(y-(o.h??4))/-dir.y);
      if(near<=Math.min(tx+wx,tz+wz))range=Math.min(range,near);
    }
    return range;
  }
  const selected=[null,null],distances=[0,0,0];
  function searchlights(view,fade){
    const strength=fade*THREE.MathUtils.smoothstep(nightLight.value,.32,.92);
    if(!strength)return;
    distances.fill(44*44);selected.fill(null);
    const time=settings.reducedShake || reducedMotion.matches?0:weatherClock.value;
    for(const lamp of yardLight.lamps){
      const [x,,z]=lamp;
      // Opposite corners of the loading court carry the scanning fixtures.
      if(state.arena==='depot' && Math.abs(x)<10 && x*z<0)continue;
      const d=(view.position.x-x)**2+(view.position.z-z)**2;
      if(d>=distances[1]){distances[2]=Math.min(d,distances[2]);continue;}
      distances[2]=distances[1];
      const i=d<distances[0]?0:1;
      if(i===0){distances[1]=distances[0];selected[1]=selected[0];}
      distances[i]=d;selected[i]=lamp;
    }
    for(let i=0;i<2;i++){
      if(!selected[i])break;
      const [x,y,z]=selected[i];
      // Sweep across the two entrances instead of crossing both beams
      // at the player's starting position.
      const gate=state.arena==='depot' && Math.abs(x)<10;
      const yaw=Math.atan2(-x,gate?0:-z)+.49*Math.sin(.47*time+x*.17+z*.052);
      scratch.set(Math.sin(yaw),-.35,Math.cos(yaw)).normalize();
      let range=limit(obstacles,x,y,z,scratch,Math.min(22.,(y+1.4)/-scratch.y));
      if(state.duel){
        range=limit(strategy.buildings,x,y,z,scratch,range);
        range=limit(rival.buildings,x,y,z,scratch,range);
      }
      if(range<.5)continue;
      const n=count.value++;
      // Fade before another fixture takes this slot at a road crossing.
      const weight=THREE.MathUtils.smoothstep(distances[2]-distances[i],0,68);
      sources[n].set(x,y,z,strength*weight*(1-THREE.MathUtils.smoothstep(distances[i],18*18,44*44)));
      axes[n].set(scratch.x,scratch.y,scratch.z,range);
    }
  }
  function create(){
    // Two headlamps plus the existing, fixed pool of explosion lights.
    const rings=blastLights.length;
    // One center per fan, then a strip per row. Only the first row
    // needs a single triangle per sector.
    const capacity=2*(1+beamRows*(beamSteps+1)+slices*(beamSteps+2))+
      rings*(1+blastRows*(ringSteps+1));
    const triangles=2*(2*beamRows-1+slices)*beamSteps+rings*(2*blastRows-1)*ringSteps;
    const geometry=new THREE.BufferGeometry();
    position=new THREE.BufferAttribute(new Float32Array(3*capacity),3).setUsage(THREE.DynamicDrawUsage);
    profile=new THREE.BufferAttribute(new Float32Array(4*capacity),4).setUsage(THREE.DynamicDrawUsage);
    index=new THREE.BufferAttribute(new Uint16Array(3*triangles),1)
      .setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position',position);
    geometry.setAttribute('profile',profile);
    geometry.setIndex(index);
    const material=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      uniforms:{grain:{value:terrainNoise},wet:wetRoad,fade:{value:new THREE.Vector2()}},
      vertexShader:`
        attribute vec4 profile;
        varying vec4 lamp;
        varying vec3 point;
        varying float eyeDepth;
        void main(){
          lamp=profile;
          point=position;
          vec4 eye=modelViewMatrix*vec4(position,1.);
          eyeDepth=-eye.z;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform sampler2D grain;
        uniform vec2 fade;
        uniform float wet;
        varying vec4 lamp;
        varying vec3 point;
        varying float eyeDepth;
        void main(){
          float power=lamp.z*(1.-smoothstep(fade.x,fade.y,eyeDepth));
          vec3 tint=vec3(1.,.77,.41);
          if(lamp.w>1.5){
            float radius=length(lamp.xy);
            float field=1.-smoothstep(.03,1.,radius);
            power*=field*field;
            tint=vec3(1.,.26,.038);
          }else{
            float d=lamp.y;
            float side=abs(lamp.x)/(.42*d+.001);
            float focus=1.-smoothstep(.04,1.,side);
            power*=focus*(.28+.72*exp(-12.*side*side));
            if(lamp.w<.5){
              float field=1.-smoothstep(2.5,${reach}.,d);
              power*=(.26+.12*wet)*smoothstep(.23,2.1,d)*field*field;
            }else{
              float mist=1.-smoothstep(0.,7.,d);
              power*=(.051+.019*wet)*mist*mist*smoothstep(.07,.32,point.y);
            }
          }
          if(abs(lamp.w-1.)>.5){
            vec3 grit=texture2D(grain,point.xz/10.7).rgb-.5;
            power*=clamp(1.+grit.g*1.6+grit.r*1.3+wet*grit.b,.5,1.5);
          }
          gl_FragColor=vec4(tint,power);
          #include <encodings_fragment>
        }`
    });
    mesh=new THREE.Mesh(geometry,material);
    mesh.name='Field lighting';
    mesh.frustumCulled=false;
    mesh.renderOrder=1; // after tracks and scorch marks, below the exploration veil
    scene.add(mesh);
    origin=new THREE.Vector3();
    dx=new Float32Array(ringSteps+1);
    dz=new Float32Array(ringSteps+1);
    depth=new Float32Array(ringSteps+1);
  }
  // Clip rays to solid footprints before building the fan. Widen the
  // silhouette by one angular step so adjacent rays cannot straddle a corner.
  function clip(items,n,radius){
    const {x,z}=origin;
    for(const box of items){
      if(box.kind==='water' || !box.alive || box.block===false || box.known===false)continue;
      const a=box.x-x,b=box.z-z;
      const distance=Math.max(Math.abs(a)-box.hw,Math.abs(b)-box.hd);
      if(distance>=radius*1.12)continue;
      const angularStep=(n===beamSteps?.84:TAU)/n;
      const farCorner=Math.hypot(Math.abs(a)+box.hw,Math.abs(b)+box.hd);
      const pad=.005+Math.max(0,Math.min(distance*.5,angularStep*farCorner,angularStep*radius));
      const w=box.hw+pad,h=box.hd+pad;
      for(let i=0;i<=n;i++){
        const u=1/(dx[i]||1e-9),v=1/(dz[i]||1e-9);
        const near=Math.max(a*u-w*Math.abs(u),b*v-h*Math.abs(v));
        const far=Math.min(a*u+w*Math.abs(u),b*v+h*Math.abs(v));
        if(far>=Math.max(0,near))depth[i]=Math.min(depth[i],Math.max(0,near));
      }
    }
  }
  function cast(n,radius){
    depth.fill(radius,0,n+1);
    clip(obstacles,n,radius);
    // Private matches keep their visible structures in view-side lists.
    if(state.duel){
      clip(strategy.buildings,n,radius);
      clip(rival.buildings,n,radius);
    }
  }
  function fan(n,power,layer,radius){
    const {x,y,z}=origin,base=vertices;
    const mist=layer>0,blast=layer<0,kind=blast?2:mist?1:0;
    // Ground beams and blast pools follow the slope in two-metre strips.
    // Keep the airborne cones straight from the lenses.
    const rows=mist?1:blast?blastRows:beamRows;
    position.setXYZ(vertices,x,mist?y:.076+landscape.at(x,z),z);
    profile.setXYZW(vertices++,0,0,power,kind);
    for(let row=1;row<=rows;row++)for(let i=0;i<=n;i++){
      const d=depth[i]*row/rows,sx=d*dx[i],sz=d*dz[i];
      const h=mist?y+d*(layer*.06-.275):.076+landscape.at(x+sx,z+sz);
      position.setXYZ(vertices,x+sx,h,z+sz);
      profile.setXYZW(vertices,blast?sx/radius:d*.84*(i/n-.5),blast?sz/radius:d,power,kind);
      if(i){
        const inner=row===1?base:vertices-n-1;
        index.array[indices++]=inner;
        index.array[indices++]=vertices-1;
        index.array[indices++]=vertices;
        if(row>1){
          index.array[indices++]=inner;
          index.array[indices++]=inner-1;
          index.array[indices++]=vertices-1;
        }
      }
      vertices++;
    }
  }
  function lamps(power,fade){
    const chassis=player.mesh.userData.chassis;
    chassis.updateWorldMatrix(true,false);
    const sx=Math.sin(player.mesh.rotation.y),sz=Math.cos(player.mesh.rotation.y);
    // The existing center spot still lights nearby vertical faces. Keep its
    // reflection soft so it doesn't wipe out the gap between the two lenses.
    headlamp.color.copy(lampColor).multiplyScalar(.24);
    headlamp.distance=reach;
    for(let side=-1;side<=1;side+=2){
      // Match the lens positions in fieldDetails, including suspension travel.
      origin.set(side*.62,.834,1.625).applyMatrix4(chassis.matrixWorld);
      for(let i=0;i<=beamSteps;i++){
        const slope=(i/beamSteps-.5)*.84+side*.055;
        dx[i]=sx+slope*sz;
        dz[i]=sz-slope*sx;
      }
      cast(beamSteps,reach);
      if(fade){
        // Use the central lobe's shortest ray so the extra scatter stops
        // at solid cover even when an outer ray slips around the corner.
        let range=reach;
        for(let j=beamSteps/2-8;j<=beamSteps/2+8;j++)range=Math.min(range,depth[j]);
        if(range>.4){
          const n=count.value++;
          sources[n].set(origin.x,origin.y,origin.z,-power*fade);
          scratch.set(dx[beamSteps/2],-.089,dz[beamSteps/2]).normalize();
          axes[n].set(scratch.x,scratch.y,scratch.z,range);
        }
      }
      for(let i=0;i<=beamSteps;i++)headlamp.distance=Math.min(headlamp.distance,.3+depth[i]);
      for(let j=0;j<=slices;j++)fan(beamSteps,power,j,reach);
    }
  }
  function flash(light){
    const {x,z}=light.position;
    if(squad.active && !recon.nearby(x,z,true))return;
    origin.copy(light.position);
    const scale=clamp(light.userData.i/9,.5,1.6),radius=5.8*Math.sqrt(scale);
    for(let i=0;i<=ringSteps;i++){
      dx[i]=Math.sin(TAU*i/ringSteps);
      dz[i]=Math.cos(TAU*i/ringSteps);
    }
    cast(ringSteps,radius);
    fan(ringSteps,.57*scale*light.userData.t/.28,-1,radius);
  }
  function reset(){
    count.value=0;
    if(!mesh?.visible)return;
    headlamp.color.copy(lampColor);
    headlamp.distance=lampDistance;
    mesh.visible=false;
    mesh.geometry.setDrawRange(0,0);
  }
  function prepare(view){
    reset();
    if(!qualityLevels[graphics.quality].post)return;
    const fade=pipeline && !squad.command && Math.abs(view.position.x)<240?
      1-THREE.MathUtils.smoothstep(view.position.y,9,18):0;
    if(fade)searchlights(view,fade);
    const power=player.alive && player.mesh?.visible?Math.max(.8*wetRoad.value,nightLight.value**.68):0;
    const flashes=view!==preview && !settings.reducedShake && !reducedMotion.matches;
    if(!power && !(flashes && blastLights.some(l=>l.userData.on)))return;
    if(!mesh)create();
    vertices=indices=0;
    if(power)lamps(power,fade);
    if(flashes)for(const l of blastLights)if(l.userData.on)flash(l);
    mesh.visible=indices>0;
    mesh.material.uniforms.fade.value.set(scene.fog.near,scene.fog.far);
    mesh.geometry.setDrawRange(0,indices);
    position.updateRange.count=vertices*3;
    profile.updateRange.count=vertices*4;
    index.updateRange.count=indices;
    position.needsUpdate=profile.needsUpdate=index.needsUpdate=true;
  }
  return {prepare,reset,uniforms,cones};
})();
