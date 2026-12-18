'use strict';
// WebGL quality and atmosphere are presentation settings, independent of the run.
const qualityLevels={
  low:   {name:'Low',   pixels:1280,shadow:0,   density:.25,post:false},
  medium:{name:'Medium',pixels:1920,shadow:1024,density:.5,post:false},
  high:  {name:'High',  pixels:2560,shadow:2048,density:.8,post:true},
  ultra: {name:'Ultra', pixels:3840,shadow:4096,density:1, post:true}
};
const conditions={
  clear:{name:'Daylight',sky:0xb7d7ff,ground:0xa88268,fill:.83,sun:0xffdfad,key:3.52,angle:[-55,34,23],fog:0xb1c4cf,near:53,far:125},
  rain: {name:'Rain',sky:0xb8d6f3,ground:0x758498,fill:1.02,sun:0xe0eeff,key:1.29,angle:[-54,49,23],fog:0x728b9e,near:34,far:109},
  dust: {name:'Dust storm',sky:0xf9debf,ground:0xb88864,fill:.76,sun:0xffbe75,key:2.55,angle:[-55,29,-22],fog:0xd99e67,near:33,far:86},
  snow: {name:'Snowfall',sky:0xcbe5ff,ground:0xadb9cc,fill:1.09,sun:0xe8f4ff,key:1.8,angle:[-55,39,-18],fog:0xb5c7d9,near:32,far:97},
  night:{name:'Night',sky:0x85a9ed,ground:0x484870,fill:.53,sun:0x9acbff,key:1.04,angle:[25,36,-48],fog:0x243450,near:40,far:123}
};
conditions.sunset={name:'Sunset',sky:0xcacaff,ground:0xb07259,fill:.93,sun:0xffab63,key:4.52,
  angle:[-15,6.1,-55],fog:0xe49778,near:34,far:110};
conditions.cycle={...conditions.clear,name:'Day cycle'};
conditions.storm={...conditions.night,name:'Storm',sky:0x83aff0,ground:0x535471,fill:.58,
  sun:0x8fcaff,key:1.03,fog:0x284566,near:24,far:98};
function raining(){return graphics.weather==='rain' || graphics.weather==='storm';}
const graphics={quality:'high',weather:'clear'};

// Render illuminated surfaces in linear space. Use the native antialiased canvas
// if half-float attachments are unavailable or a lighter preset is selected.
const supportsHDR=renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
let pipeline=null;
const heat={x:0,z:0,t:0};
function makePipeline(){
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
  target.depthTexture=new THREE.DepthTexture(1,1);
  const coverage=optics.samples();
  const bright=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
  const uniforms={
    ...volumeLight.uniforms,...fieldLighting.uniforms,
    frameMap:{value:target.texture},depthMap:{value:target.depthTexture},
    texel:{value:new THREE.Vector2()},...thermal.uniforms,
    balance:{value:optics.palette()},compact:{value:false},
    traceSteps:{value:12},focus:{value:0},vehicleImage:{value:0},edgeResolve:{value:1},occlusion:{value:0},lightMapFx:{value:bright.texture},
    toWorld:{value:new THREE.Matrix4()},toView:{value:new THREE.Matrix4()},
    clipMap:{value:new THREE.Matrix4()},viewUp:{value:new THREE.Vector3()},
    skyFog:{value:scene.fog.color},skyKey:{value:sun.color},skyDir:volumeLight.uniforms.beamDir,
    peaks:{value:mountainProfile()},snowLine:{value:0},desert:{value:0},
    settled:{value:1},skyline:{value:makeSkyline()},fieldNoise:{value:terrainNoise},clockSky:weatherClock,dusk:nightLight,wet:wetRoad,mirrorRoad:{value:0},airDepth:{value:0},drift:{value:0}
  };
  const quadCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const plane=new THREE.PlaneGeometry(2,2);
  const screen=new THREE.Mesh(plane);
  screen.material.dispose();
  const vertexShader='varying vec2 v; void main(){ v=uv;gl_Position=vec4(position.xy,0.,1.); }';
  function pass(fragmentShader){
    return new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false});
  }
  // Shade the horizon at far depth, after solid objects and before
  // transparent smoke. It now shares coverage, bloom and edge filtering
  // with the rest of the image, without a second view of the world.
  const sky=new THREE.Mesh(plane,new THREE.ShaderMaterial({
    uniforms,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){ v=uv;gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader:`
    varying vec2 v;
    uniform mat4 toWorld,toView;
    uniform vec3 skyFog,skyKey,skyDir;
    uniform sampler2D fieldNoise,skyline,peaks;
    uniform float snowLine,desert;
    uniform float clockSky,dusk,wet,focus,settled;
    // Sample sky in world space, so turning the camera reveals the same
    // horizon and cloud layers. Match the fog at the skyline.
    float warmth(){return smoothstep(.08,.52,skyFog.r-skyFog.b);}
    vec3 skyAt(vec3 ray){
      float h=max(0.,ray.y);
      vec2 wind=clockSky*vec2(.0042,-.0014);
      vec2 uv=ray.xz/(h+.068)*.118;
      float mist=texture2D(fieldNoise,uv+wind).b*.68+
        texture2D(fieldNoise,uv*2.9+wind*1.24).b*.23+
        texture2D(fieldNoise,uv*8.1+wind*1.83).b*.09;
      float clouds=smoothstep(.425-.036*wet,.552,mist);
      float key=max(0.,dot(ray,skyDir));
      vec3 blue=mix(vec3(.054,.282,.726),vec3(.005,.012,.065),dusk);
      vec3 zenith=mix(blue,mix(vec3(.105,.175,.26),vec3(.006,.014,.045),dusk),wet);
      vec3 vault=mix(skyFog,zenith,smoothstep(.0,.252,h));
      vec3 tops=mix(vec3(.82,.91,1.),vec3(.065,.104,.201),dusk);
      vec3 liner=mix(vec3(.34,.45,.58),vec3(.025,.046,.103),dusk);
      vec3 cloud=mix(liner,tops,smoothstep(.45,.71,mist))*(1.-wet*.49);
      float rim=pow(key,18.)*(1.-wet*.58);
      cloud+=skyKey*rim*(1.-clouds)*.58;
      vec2 starGrid=ray.xz/(.155+h)*295.;
      vec2 rnd=texture2D(fieldNoise,(floor(starGrid)+.5)/512.,-10.).rg;
      float stars=step(.675,rnd.g)*(1.-smoothstep(.01,.21,length(fract(starGrid)-.5)));
      vault+=stars*dusk*(1.-wet)*.45;
      float gold=warmth();
      cloud=mix(cloud,vec3(.47,.26,.33)+vec3(1.18,.59,.19)*(rim+.14)*(1.-clouds),gold);
      vec3 sky=mix(vault,cloud,clouds*.86);
      sky+=skyKey*(rim*.39+pow(key,225.)*.93+smoothstep(.99968,.99978,key)*3.)*
        (1.-.86*clouds)*(1.-dusk);
      // A high, cold moon replaces the solar disk through the night.
      // Cloud optical thickness mutes both the lunar halo and its edge.
      float lunar=dusk*dusk*(1.-wet*.83)*(1.-.83*clouds);
      float moon=smoothstep(.99935,.99955,key);
      if(moon*lunar>0.){
        vec2 disk=(ray-skyDir).xy*5.8;
        float basalt=textureLod(fieldNoise,disk,1.).b;
        moon*=1.-.6*smoothstep(.41,.57,basalt);
      }
      sky+=vec3(.46,.73,1.)*lunar*(.16*pow(key,32.)+.49*pow(key,335.)+2.8*moon);
      sky+=skyKey*(1.-dusk)*pow(key,11.)*.29*
        smoothstep(.08,.6,clouds)*(1.-smoothstep(.61,.98,clouds));
      sky=mix(skyFog*1.42,sky,smoothstep(.01,.151,h));
      sky+=gold*skyKey*(rim*.75+pow(key,380.)*2.6+smoothstep(.9994,.9996,key)*9.);
      // Fold the long ridges toward the valley. Slopes change brightness
      // with the key light, while snow gathers on high, sheltered ledges.
      vec2 heading=ray.xz/max(.001,length(ray.xz));
      float bearing=atan(heading.y,heading.x)/6.283185+.5;
      vec3 ridge=texture2D(peaks,vec2(bearing,.5)).rgb;
      vec3 hill=texture2D(fieldNoise,heading*1.91).rgb-.5;
      float high=.031+ridge.r*(.237+snowLine*.063);
      // A saddle above the west quarry leaves room for the sunset.
      high*=1.-.54*desert*smoothstep(.65,.99,dot(heading,vec2(-.263,-.965)));
      float low=.072+hill.b*.21+hill.r*.025+hill.g*.02;
      vec3 air=mix(skyFog,vec3(.42,.68,.93),.15*(1.-dusk));
      vec3 rock=texture2D(fieldNoise,heading*.34+h*vec2(.74,-.49)).rgb-.5;
      float fold=max(0.,high-h);
      vec3 face=texture2D(peaks,vec2(bearing+fold*(.064*rock.r+.013),.5)).rgb;
      float slope=dot(face.gb-.5,vec2(1.47,.64))+rock.r;
      float sunSide=dot(skyDir.xz,vec2(-heading.y,heading.x));
      float light=smoothstep(-.42,.52,skyDir.y*.22-sunSide*slope+
        rock.b*1.46+rock.r*.73-.48*abs(slope));
      vec3 distant=air*mix(vec3(.33,.51,.71),vec3(.72,.42,.29),desert);
      distant+=skyKey*(.17+.16*gold)*light*(1.-.94*dusk);
      float cap=smoothstep(.198-.105*snowLine,.231-.105*snowLine,
        h+rock.b*.31+rock.r*.084-.057*abs(slope));
      vec3 snow=mix(air*vec3(.52,.73,.98),skyKey*.79+air*.35,light*(1.-dusk));
      distant=mix(distant,snow,cap*(1.-desert));
      vec3 closeHill=air*mix(vec3(.23,.41,.54),vec3(.52,.28,.22),desert);
      closeHill*=1.+hill.r*.53+hill.b;
      float haze=.13+wet*.32+.6*(1.-smoothstep(.025,.18,h));
      sky=mix(sky,mix(distant,air,min(.93,haze)),1.-smoothstep(high-.0016,high+.0016,h));
      sky=mix(sky,mix(closeHill,air,haze*.71),1.-smoothstep(low-.002,low+.002,h));
      // Intersect a cylinder beyond the largest arena so the near layer
      // moves relative to the mountains when the player crosses the map.
      vec3 eye=toWorld[3].xyz;
      float b=dot(heading,eye.xz);
      float travel=sqrt(max(0.,b*b+210.*210.-dot(eye.xz,eye.xz)))-b;
      vec2 city=eye.xz+travel*heading;
      float elevation=(eye.y+travel*ray.y/max(.001,length(ray.xz)))/76.;
      vec2 coord=vec2(atan(city.y,city.x)/6.283185+.5,elevation);
      vec4 mask=texture2D(skyline,coord)*settled*smoothstep(-.04,.025,elevation);
      vec3 horizon=mix(air*vec3(.18,.27,.37),air,.18*mask.b+.27*wet);
      horizon+=gold*vec3(.26,.085,.024)*rim;
      sky=mix(sky,horizon,mask.a*.86);
      return sky+mask.g*dusk*vec3(2.4,1.05,.34);
    }
    void main(){
      vec3 direction=(toView*vec4(v*2.-1.,1.,1.)).xyz;
      vec3 light=skyAt(normalize(mat3(toWorld)*direction));
      gl_FragColor=vec4(focus>0.?mix(skyFog,light,.49):light,1.);
    }`
  }));
  sky.name='Distant sky';
  sky.visible=false;
  sky.frustumCulled=false;
  sky.renderOrder=10000;
  scene.add(sky);
  const threshold=pass(volumeLight.mist+`
    varying vec2 v;
    uniform sampler2D frameMap;
    uniform vec2 texel;
    void main(){
      vec2 d=texel*1.4;
      vec3 c=texture2D(frameMap,v+d).rgb+texture2D(frameMap,v-d).rgb+
        texture2D(frameMap,v+vec2(d.x,-d.y)).rgb+texture2D(frameMap,v+vec2(-d.x,d.y)).rgb;
      gl_FragColor=vec4(max(vec3(0.),c*.25-.85),sunPath(v));
    }`);
  const finish=pass(`
    varying vec2 v;
    uniform sampler2D frameMap,lightMapFx,depthMap;
    uniform vec2 texel;
    uniform float occlusion,focus,vehicleImage,edgeResolve;
    uniform bool compact;
    uniform mat4 toWorld,toView,clipMap;
    uniform vec3 viewUp,skyFog,skyKey,skyDir;
    uniform sampler2D fieldNoise;
    uniform float dusk,wet,mirrorRoad,airDepth,drift;
    float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
    float viewZ(vec2 p){return 40./(400.-textureLod(depthMap,p,0.).r*399.9);}
    vec3 viewRay(vec2 p){
      vec3 r=(toView*vec4(p*2.-1.,1.,1.)).xyz;
      return r/max(.001,-r.z);
    }
    ${thermal.warp}
    ${optics.grade}
    ${optics.edges}
    ${optics.mirrors}
    ${fieldLighting.cones}
    float warmth(){return smoothstep(.08,.52,skyFog.r-skyFog.b);}
    void main(){
      vec2 p=refraction(v);
      vec4 scenePixel=texture2D(frameMap,p);
      vec3 c=scenePixel.rgb;
      if(edgeResolve>0.)c=resolveEdge(p,c);
      vec4 bloom=texture2D(lightMapFx,p);
      vec3 glow=bloom.rgb*2.;
      float ao=0.;
      float z=viewZ(p);
      if(vehicleImage>0. || mirrorRoad>0.){
        vec3 origin=viewRay(p)*z;
        vec3 dx=dFdx(origin),dy=dFdy(origin);
        bool road=mirrorRoad>0. && scenePixel.a<.97 && z<38.;
        bool panel=vehicleImage>0. && scenePixel.a>8. && scenePixel.a<9.2 && z<27.;
        if(road || panel){
          // Reject normals reconstructed across a silhouette.
          vec3 n=road?viewUp:cross(dx,dy);
          float size=max(.001,z*texel.y/clipMap[1][1]);
          if(road || (max(abs(dx.z),abs(dy.z))<=size*13. && dot(n,n)>1e-16)){
            float gloss=road?(1.-scenePixel.a)*mirrorRoad:(scenePixel.a-8.)*vehicleImage;
            c=reflectedDetail(origin,normalize(n),c,gloss,road);
          }
        }
      }
      // The playable view always stays in focus. On the title screen
      // only far scenery falls outside the focus distance.
      if(focus>0. && z>focus+1.9){
        float blur=smoothstep(focus+1.9,focus+16.,z)*.008/texel.y;
        vec3 sum=c;
        const int samples=${touchMode?8:16};
        for(int j=1;j<=samples;j++){
          float a=float(j)*2.39996;
          vec2 tap=p+vec2(cos(a),sin(a))*sqrt(float(j)/float(samples))*blur*texel;
          sum+=texture2D(frameMap,tap).rgb;
        }
        c=mix(c,sum/float(samples+1),.94);
        c=mix(c,vec3(.16,.205,.24)*(.25+luma(c)),.41*smoothstep(10.,48.,z));
      }
      float through=scenePixel.a>=8.?1.:exp2(-2.12*max(.0,scenePixel.a-1.));
      if(coneCount>0){
        // Hold contrast on near armor even when a searchlight crosses it.
        float veil=scenePixel.a>=8.?.34:through;
        c+=veil*shafts(mat3(toWorld)*viewRay(p)*z,c);
      }
      if(airDepth>0. && z>14. && z<=395.){
        // Low banks of mist sit in the field rather than following the
        // screen. Keep nearby targets and the command view in clear air.
        vec3 delta=mat3(toWorld)*viewRay(p)*z;
        vec3 world=toWorld[3].xyz+delta;
        float bank=textureLod(fieldNoise,world.xz*.0051+drift*vec2(.0021,-.0007),1.5).b;
        float layer=smoothstep(.39,.58,bank)*(1.-smoothstep(.36,7.6,world.y));
        // Cool shaded distance separates from the rim of warm, sunlit haze.
        float scatter=smoothstep(14.,70.,z)*airDepth*(.18+.09*wet+.33*layer);
        float key=max(0.,dot(normalize(delta),skyDir));
        vec3 mist=skyFog*mix(vec3(.55,.74,1.),vec3(.82,.9,1.12),layer)+
          skyKey*(.23+.47*warmth())*key*key*key*key*(1.-dusk);
        mist+=dusk*layer*vec3(.018,.049,.092);
        c=mix(c,mist,through*scatter*(1.-smoothstep(73.,131.,z)));
      }
      // Touch and top-down views use the four cardinal taps. Double
      // their weight to keep the same light and shadow energy.
      float energy=compact?2.:1.;
      float aoRange=occlusion*(1.-smoothstep(62.,88.,z));
      for(int i=0;i<8;i++){
        if(compact && i>=4)continue;
        float a=float(i%4)*1.570796+(i>=4?.785398:0.);
        vec2 ray=vec2(cos(a),sin(a));
        glow+=textureLod(lightMapFx,p+ray*texel*7.,0.).rgb*energy;
        if(aoRange>0.){
          // Alternate two radii around the full circle. Keep the footprint
          // in world units so contact shadows survive a resolution change.
          float radius=compact?.26:(i<4?.13:.39);
          float reach=clamp(radius*clipMap[1][1]/(2.*max(z,.1)*texel.y),2.,24.);
          float diff=(z-viewZ(p+ray*texel*reach))/radius;
          ao+=smoothstep(.55,1.6,diff)*(1.-smoothstep(4.,10.,diff));
        }
      }
      c=c*(1.-.083*ao*aoRange*energy)+glow*.053;
      if(airDepth>0. && z>9. && bloom.a>0.){
        float facing=max(.0,dot(normalize(mat3(toWorld)*viewRay(p)),skyDir));
        float scatter=.06+(.43+.32*warmth())*pow(facing,8.);
        float range=smoothstep(9.,32.,z)*(1.-.64*smoothstep(68.,206.,z));
        c+=through*skyKey*bloom.a*scatter*range;
      }
      c=film(c);
      float corner=dot(v-.5,v-.5);
      c*=1.-.55*corner*corner-.23*corner;
      gl_FragColor=vec4(pow(c,vec3(.45455)),1.);
    }`);
  // Only the wet preview needs a mirrored scene render. The vehicle and
  // yard stand still here, so reuse one capture across animated weather frames.
  const mirror=new THREE.PerspectiveCamera();
  const reflection=new THREE.WebGLRenderTarget(896,504);
  const direction=new THREE.Vector3();
  let capturedGround=null,capturedWeather=null;
  function capturePuddles(view){
    if(capturedGround===groundMesh && capturedWeather===graphics.weather && mirror.aspect===view.aspect &&
       mirror.view.fullWidth===view.view.fullWidth)return;
    mirror.copy(view);
    mirror.position.y=.07-view.position.y; // pavement is at y=.035
    view.getWorldDirection(direction);
    direction.y*=-1;
    mirror.lookAt(direction.add(mirror.position));
    mirror.projectionMatrix.elements[9]*=-1;
    mirror.updateMatrixWorld();
    puddleProjection.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    // The ground and contact decals are front-sided, invisible from below.
    // Disconnect the sampler during capture to prevent a feedback loop.
    const rainVisible=drizzle.visible,windVisible=wind.visible;
    drizzle.visible=wind.visible=false;
    try{
      renderer.setRenderTarget(reflection);
      renderer.render(scene,mirror);
      capturedGround=groundMesh;
      capturedWeather=graphics.weather;
    }finally{
      drizzle.visible=rainVisible;wind.visible=windVisible;
      renderer.setRenderTarget(null);
    }
  }
  return {
    resize(w,h){
      target.setSize(w,h);
      bright.setSize(Math.ceil(w/4),Math.ceil(h/4));
      uniforms.texel.value.set(1/w,1/h);
    },
    draw(view){
      const close=view===preview;
      if(close && wetRoad.value && state.arena!=='random'){
        capturePuddles(view);
        puddleImage.value=reflection.texture;
        puddleActive.value=1;
      }else capturedGround=null;
      const factor=close && !touchMode?Math.max(1,Math.min(1.6,2560/canvas.width,1440/canvas.height)):1;
      const w=Math.floor(canvas.width*factor),h=Math.floor(canvas.height*factor);
      // Ultra can use multisampled coverage on desktop. Bound the extra
      // storage and let the supersampled menu use its existing resolution.
      const samples=graphics.quality==='ultra' && w*h<=2560*1440 && factor===1?coverage:0;
      if(target.samples!==samples){
        target.dispose();
        target.samples=samples;
      }
      if(target.width!==w || target.height!==h)this.resize(w,h);
      optics.palette();
      uniforms.snowLine.value=state.arena==='arctic'?1:snowCover.value*.65;
      uniforms.desert.value=state.arena==='canyon'?1:0;
      uniforms.settled.value=state.arena==='arctic' || state.arena==='canyon'?0:1;
      uniforms.toWorld.value.copy(view.matrixWorld);
      uniforms.toView.value.copy(view.projectionMatrixInverse);
      uniforms.clipMap.value.copy(view.projectionMatrix);
      uniforms.viewUp.value.set(0,1,0).transformDirection(view.matrixWorldInverse);
      // Keep tactical views and unexplored ground out of the trace.
      uniforms.mirrorRoad.value=(wetRoad.value || state.arena==='arctic') && !close && !squad.command &&
        view.position.y<12?1-THREE.MathUtils.smoothstep(view.position.y,7,12):0;
      uniforms.vehicleImage.value=!squad.command && Math.abs(view.position.x)<240?
        1-THREE.MathUtils.smoothstep(view.position.y,10,18):0;
      uniforms.airDepth.value=airDepth(view);
      uniforms.drift.value=settings.reducedShake || reducedMotion.matches?0:weatherClock.value;
      uniforms.focus.value=close?view.position.length():0;
      renderer.setRenderTarget(target);
      sky.visible=optics.hasHorizon(view);
      uniforms.compact.value=touchMode || (!sky.visible && view.position.y>=20);
      try{renderer.render(scene,view);}
      finally{sky.visible=false;}
      renderer.setRenderTarget(bright);
      screen.material=threshold;
      renderer.render(screen,quadCamera);
      renderer.setRenderTarget(null);
      uniforms.traceSteps.value=graphics.quality==='ultra'?18:touchMode?9:12;
      uniforms.occlusion.value=close || graphics.quality==='ultra'?1:.78;
      screen.material=finish;
      renderer.render(screen,quadCamera);
    },
    dispose(){
      sky.removeFromParent();sky.material.dispose();
      uniforms.skyline.value.dispose();uniforms.peaks.value.dispose();
      reflection.dispose();target.dispose();bright.dispose();plane.dispose();threshold.dispose();finish.dispose();
    }
  };
}
function airDepth(view){
  if(view===preview || (squad.command && !airUI.following) || Math.abs(view.position.x)>400)return 0;
  return 1-THREE.MathUtils.smoothstep(view.position.y,7,20);
}
function renderView(view){
  // Count the whole frame, including shadows and post-processing, rather
  // than just the final full-screen draw.
  if(statsControl.checked){
    renderer.info.autoReset=false;
    renderer.info.reset();
  }
  frameLighting(view);
  volumeLight.prepare(view);
  depotVapor.visible=!!depotVapor.parent && !!pipeline && view.position.y<14 &&
    !settings.reducedShake && !reducedMotion.matches;
  puddleImage.value=null;
  puddleActive.value=0;
  // Keep weather density tied to the ground when zooming the tactical view.
  const {near,far}=scene.fog;
  // The direct WebGL path uses the existing fog blend at no extra pass.
  if(!pipeline)scene.fog.near-=(near-14)*.68*airDepth(view);
  if(squad.active && view===camera)recon.prepare(view.position.y);
  if((squad.command && view===camera) || battlefields.active()){
    const lift=Math.max(0,view.position.y-(battlefields.active()?24:40));
    scene.fog.near+=lift;scene.fog.far+=lift;
  }
  const batch=state.large && squad.active && view===camera;
  try{
    view.updateMatrixWorld();
    landscape.prepare();
    fieldEffects.prepare(view);
    if(battlefields.active())frontArt.prepare(view);
    meadow.prepare(view);
    outskirts.prepare(view);
    freightLine.prepare(view);
    surfaceLight.prepare(view);
    yardLight.prepare(view);
    fieldLighting.prepare(view);
    battleWear.prepare(view);
    tracers.prepare(view);
    thermal.prepare(view);
    shotBatch.prepare(view);
    if(batch)fleet.prepare(view);
    if(pipeline)pipeline.draw(view);
    else optics.direct(view);
    gpuFX.present(view);
  }finally{
    shotBatch.restore();
    if(batch)fleet.restore();
    landscape.restore();
    scene.fog.near=near;scene.fog.far=far;
    renderer.info.autoReset=true;
  }
}
function sizeGraphics(){
  const cap=qualityLevels[graphics.quality].pixels;
  const density=touchMode && !qualityLevels[graphics.quality].post?1.5:2;
  const base=Math.min(devicePixelRatio,density,cap/Math.max(innerWidth,innerHeight*16/9));
  // Three.js floors the buffer dimensions. Avoid losing a whole row to
  // floating point rounding at fractional scales (720 × .7, for example).
  const ratio=base*pacing.scale+(pacing.scale<1?Number.EPSILON:0);
  canvas.style.width=innerWidth+'px';
  canvas.style.height=innerHeight+'px';
  if(canvas.width!==Math.floor(innerWidth*ratio) || canvas.height!==Math.floor(innerHeight*ratio) ||
     renderer.getPixelRatio()!==ratio)renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio);
}
function applyGraphics(quality,weather){
  const level=qualityLevels[quality],sky=conditions[weather];
  if(!Object.hasOwn(qualityLevels,quality) || !Object.hasOwn(conditions,weather))return;
  if(quality!=='high' && gpuFX.status!=='idle')gpuFX.stop();
  graphics.quality=quality;graphics.weather=weather;
  const shadow=Math.min(level.shadow,renderer.capabilities.maxTextureSize);
  if(shadow!==sun.shadow.mapSize.x || !shadow){
    sun.shadow.map?.dispose();sun.shadow.map=null;
    sun.shadow.mapSize.setScalar(shadow||1);
  }
  renderer.shadowMap.enabled=shadow>0;
  sun.castShadow=shadow>0;
  sun.position.set(...sky.angle);
  hemi.color.setHex(sky.sky);hemi.groundColor.setHex(sky.ground);hemi.intensity=sky.fill;
  sun.color.setHex(sky.sun);sun.intensity=sky.key;
  scene.background.setHex(sky.fog);
  scene.fog.color.copy(scene.background);
  scene.fog.near=sky.near;scene.fog.far=sky.far;
  if(level.post && supportsHDR)pipeline??=makePipeline();
  else if(pipeline){pipeline.dispose();pipeline=null;}
  resetPacing(true);
  sizeGraphics();
  setAtmosphere();
  gpuFX.sync();
  for(const input of document.querySelectorAll('[data-graphics="weather"]'))input.value=weather;
}
// Original arenas retain their shared preference. Each new battlefield has
// a first-visit sky and remembers explicit weather choices independently.
function preferredSky(arena=state.arena){
  const map=battlefields.maps[arena];
  const choice=readSave(map?'sky.'+arena:'graphics').weather;
  return typeof choice==='string' && Object.hasOwn(conditions,choice)?choice:map?.sky||'clear';
}
function saveGraphics(){
  let weather=campaign.active?campaign.menuWeather:graphics.weather;
  if(battlefields.active()){
    writeSave('sky.'+state.arena,{weather});
    weather=preferredSky('depot');
  }
  writeSave('graphics',{quality:gpuFX.active?'gpu':graphics.quality,weather});
}
function initGraphics(){
  const saved=readSave('graphics');
  for(const input of document.querySelectorAll('[data-graphics]')){
    const field=input.dataset.graphics;
    const choices=field==='quality'?qualityLevels:conditions;
    for(const [id,choice] of Object.entries(choices))input.add(new Option(choice.name,id));
    if(field==='quality'){
      const option=new Option(touchMode?'WebGPU':'WebGPU FX','gpu');
      option.title='High with WebGPU glow and sharpening';
      input.add(option);
    }
    input.addEventListener('change',()=>{
      const gpu=field==='quality' && input.value==='gpu';
      if(field==='quality' && !gpu)gpuFX.stop();
      const next={...graphics,[field]:gpu?'high':input.value};
      applyGraphics(next.quality,next.weather);
      if(gpu)gpuFX.start();
      if(campaign.active && field==='weather')campaign.weatherChange(input.value);
      saveGraphics();
      wakeGame();
    });
  }
  const quality=saved.quality==='gpu'?'high':saved.quality;
  applyGraphics(typeof quality==='string' && Object.hasOwn(qualityLevels,quality)?quality:touchMode?'medium':'high',
    preferredSky());
  if(saved.quality==='gpu')gpuFX.start(true);
}
