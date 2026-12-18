'use strict';
// One depth-tested draw for light scattered in the air and reflected off the
// road. All positions are in world metres, before either output pipeline.
const fieldLighting=(()=>{
  const slices=5,beamSteps=48,ringSteps=128,reach=13,beamRows=7,blastRows=4;
  const lampColor=headlamp.color.clone(),lampDistance=headlamp.distance;
  let mesh,position,profile,index,vertices,indices,origin,dx,dz,depth;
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
  function lamps(power){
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
    if(!mesh?.visible)return;
    headlamp.color.copy(lampColor);
    headlamp.distance=lampDistance;
    mesh.visible=false;
    mesh.geometry.setDrawRange(0,0);
  }
  function prepare(view){
    reset();
    if(!qualityLevels[graphics.quality].post)return;
    const power=player.alive && player.mesh?.visible?Math.max(.8*wetRoad.value,nightLight.value**.68):0;
    const flashes=view!==preview && !settings.reducedShake && !reducedMotion.matches;
    if(!power && !(flashes && blastLights.some(l=>l.userData.on)))return;
    if(!mesh)create();
    vertices=indices=0;
    if(power)lamps(power);
    if(flashes)for(const l of blastLights)if(l.userData.on)flash(l);
    mesh.visible=indices>0;
    mesh.material.uniforms.fade.value.set(scene.fog.near,scene.fog.far);
    mesh.geometry.setDrawRange(0,indices);
    position.updateRange.count=vertices*3;
    profile.updateRange.count=vertices*4;
    index.updateRange.count=indices;
    position.needsUpdate=profile.needsUpdate=index.needsUpdate=true;
  }
  return {prepare,reset};
})();
