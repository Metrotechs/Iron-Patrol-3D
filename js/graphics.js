'use strict';
// WebGL quality and atmosphere are presentation settings, independent of the run.
const qualityLevels={
  low:   {name:'Low',   pixels:1280,shadow:0,   density:.25,post:false},
  medium:{name:'Medium',pixels:1920,shadow:1024,density:.5,post:false},
  high:  {name:'High',  pixels:2560,shadow:2048,density:.8,post:true},
  ultra: {name:'Ultra', pixels:3840,shadow:4096,density:1, post:true}
};
const conditions={
  clear:{name:'Daylight',sky:0xc1dcff,ground:0x9d896f,fill:.79,sun:0xffe1b6,key:3.28,angle:[-55,34,23],fog:0xb1c4cf,near:53,far:125},
  rain: {name:'Rain',sky:0xb8d6f3,ground:0x758498,fill:1.02,sun:0xe0eeff,key:1.29,angle:[-54,49,23],fog:0x728b9e,near:34,far:109},
  dust: {name:'Dust storm',sky:0xf9debf,ground:0xb88864,fill:.76,sun:0xffbe75,key:2.55,angle:[-55,29,-22],fog:0xd99e67,near:33,far:86},
  snow: {name:'Snowfall',sky:0xcbe5ff,ground:0xadb9cc,fill:1.09,sun:0xe8f4ff,key:1.8,angle:[-55,39,-18],fog:0xb5c7d9,near:32,far:97},
  night:{name:'Night',sky:0x91a9d4,ground:0x585375,fill:.51,sun:0xa7ceff,key:.81,angle:[25,36,-48],fog:0x243450,near:40,far:123}
};
conditions.cycle={...conditions.clear,name:'Day cycle'};
const graphics={quality:'high',weather:'clear'};

// Render illuminated surfaces in linear space. Use the native antialiased canvas
// if half-float attachments are unavailable or a lighter preset is selected.
const supportsHDR=renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
let pipeline=null;
const heat={x:0,z:0,t:0};
function makePipeline(){
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
  target.depthTexture=new THREE.DepthTexture(1,1);
  const bright=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
  const uniforms={
    frameMap:{value:target.texture},depthMap:{value:target.depthTexture},
    texel:{value:new THREE.Vector2()},haze:{value:new THREE.Vector3()},
    focus:{value:0},occlusion:{value:0},lightMapFx:{value:bright.texture}
  };
  const quadCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const plane=new THREE.PlaneGeometry(2,2);
  const screen=new THREE.Mesh(plane);
  screen.material.dispose();
  const vertexShader='varying vec2 v; void main(){ v=uv;gl_Position=vec4(position.xy,0.,1.); }';
  function pass(fragmentShader){
    return new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false});
  }
  const threshold=pass(`
    varying vec2 v;
    uniform sampler2D frameMap;
    uniform vec2 texel;
    void main(){
      vec2 d=texel*1.4;
      vec3 c=texture2D(frameMap,v+d).rgb+texture2D(frameMap,v-d).rgb+
        texture2D(frameMap,v+vec2(d.x,-d.y)).rgb+texture2D(frameMap,v+vec2(-d.x,d.y)).rgb;
      gl_FragColor=vec4(max(vec3(0.),c*.25-.85),1.);
    }`);
  const finish=pass(`
    varying vec2 v;
    uniform sampler2D frameMap,lightMapFx,depthMap;
    uniform vec2 texel;
    uniform vec3 haze;
    uniform float occlusion,focus;
    float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
    float viewZ(vec2 p){return 40./(400.-texture2D(depthMap,p).r*399.9);}
    void main(){
      vec2 p=v;
      if(haze.z>0.){
        vec2 delta=(v-haze.xy)*vec2(texel.y/texel.x,1.);
        float r=length(delta);
        p+=delta*.06*sin(r*145.+haze.z*28.)*haze.z*(1.-smoothstep(.03,.19,r));
      }
      vec2 x=vec2(texel.x,0.),y=vec2(0.,texel.y);
      vec3 c=texture2D(frameMap,p).rgb;
      // Blend along high-contrast edges, preserving flat surfaces and markings.
      float n=luma(texture2D(frameMap,p+y).rgb),s=luma(texture2D(frameMap,p-y).rgb);
      float e=luma(texture2D(frameMap,p+x).rgb),w=luma(texture2D(frameMap,p-x).rgb);
      vec2 dir=vec2(n-s,w-e);
      float contrast=length(dir);
      if(contrast>.06){
        vec2 d=texel*dir/contrast*.65;
        c=mix(c,.5*(texture2D(frameMap,p+d).rgb+texture2D(frameMap,p-d).rgb),.65);
      }
      vec3 glow=texture2D(lightMapFx,p).rgb*2.;
      float ao=0.;
      float z=viewZ(p);
      // The playable view always stays in focus. On the title screen
      // only far scenery falls outside the focus distance.
      if(focus>0. && z>focus+1.9){
        float blur=smoothstep(focus+1.9,focus+16.,z)*.008/texel.y;
        vec3 sum=c;
        for(int j=1;j<=16;j++){
          float a=float(j)*2.39996;
          vec2 tap=p+vec2(cos(a),sin(a))*sqrt(float(j)/16.)*blur*texel;
          sum+=texture2D(frameMap,tap).rgb;
        }
        c=mix(c,sum/17.,.94);
        c=mix(c,vec3(.16,.205,.24)*(.25+luma(c)),.41*smoothstep(10.,48.,z));
      }
      for(int i=0;i<8;i++){
        float a=float(i)*.785398;
        vec2 ray=vec2(cos(a),sin(a));
        glow+=texture2D(lightMapFx,p+ray*texel*7.).rgb;
        if(occlusion>0.){
          float scale=focus>0.?.16:1.;
          float diff=(z-viewZ(p+ray*texel*(i<4?5.:9.)))/scale;
          ao+=smoothstep(.15,.54,diff)*(1.-smoothstep(1.7,4.,diff));
        }
      }
      c=c*(1.-.065*ao*occlusion)+glow*.053;
      // Filmic highlight rolloff, gently cool shadows and a soft optical edge.
      c=max(vec3(0.),c*1.09-.008);
      c=c*(1.0+c*.16)/(.90+c);
      c=mix(vec3(luma(c)),c,1.012);
      c+=vec3(.001,.0026,.0042)*(1.-clamp(luma(c)*3.,0.,1.));
      c*=1.-.47*dot(v-.5,v-.5);
      gl_FragColor=vec4(pow(max(c,vec3(0.)),vec3(.45455)),1.);
    }`);
  // Only the rain preview needs a ground reflection. The vehicle and yard
  // stand still here, so reuse one capture across animated weather frames.
  const mirror=new THREE.PerspectiveCamera();
  const reflection=new THREE.WebGLRenderTarget(896,504);
  const direction=new THREE.Vector3();
  let capturedGround=null;
  function capturePuddles(view){
    if(capturedGround===groundMesh && mirror.aspect===view.aspect &&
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
    }finally{
      drizzle.visible=rainVisible;wind.visible=windVisible;
      renderer.setRenderTarget(null);
    }
  }
  const point=new THREE.Vector3();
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
      if(target.width!==w || target.height!==h)this.resize(w,h);
      renderer.setRenderTarget(target);
      renderer.render(scene,view);
      renderer.setRenderTarget(bright);
      screen.material=threshold;
      renderer.render(screen,quadCamera);
      renderer.setRenderTarget(null);
      point.set(heat.x,1,heat.z).applyMatrix4(view.matrixWorldInverse);
      if(heat.t>0 && !settings.reducedShake && point.z < -view.near){
        point.applyMatrix4(view.projectionMatrix);
        uniforms.haze.value.set(.5+point.x*.5,.5+point.y*.5,heat.t*2);
      }else uniforms.haze.value.z=0;
      uniforms.focus.value=close?view.position.length():0;
      uniforms.occlusion.value=close || graphics.quality==='ultra'?1:.54;
      screen.material=finish;
      renderer.render(screen,quadCamera);
    },
    dispose(){
      reflection.dispose();target.dispose();bright.dispose();plane.dispose();threshold.dispose();finish.dispose();
    }
  };
}
function renderView(view){
  // Count the whole frame, including shadows and post-processing, rather
  // than just the final full-screen draw.
  if(statsControl.checked){
    renderer.info.autoReset=false;
    renderer.info.reset();
  }
  frameLighting(view);
  puddleImage.value=null;
  puddleActive.value=0;
  // Keep weather density tied to the ground when zooming the tactical view.
  const {near,far}=scene.fog;
  if(squad.active && view===camera)recon.prepare(view.position.y);
  if(squad.command && view===camera){
    const lift=Math.max(0,camera.position.y-40);
    scene.fog.near+=lift;scene.fog.far+=lift;
  }
  const batch=state.large && squad.active && view===camera;
  try{
    fieldLighting.prepare(view);
    if(batch)fleet.prepare(view);
    if(pipeline)pipeline.draw(view);
    else renderer.render(scene,view);
    gpuFX.present(view);
  }finally{
    if(batch)fleet.restore();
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
function saveGraphics(){
  writeSave('graphics',{quality:gpuFX.active?'gpu':graphics.quality,
    weather:campaign.active?campaign.menuWeather:graphics.weather});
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
    typeof saved.weather==='string' && Object.hasOwn(conditions,saved.weather)?saved.weather:'clear');
  if(saved.quality==='gpu')gpuFX.start(true);
}
