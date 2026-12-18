'use strict';
// Positions come from the lamp fixtures built with each map. The same four
// local emitters light paint and pavement, without a shadow map per bulb.
const yardLight=(()=>{
  const lamps=[],nearest=Array.from({length:4},()=>new THREE.Vector4());
  const dist=new Float64Array(4);
  const power={value:0};
  const mistTime={value:0};
  let shafts;
  function build(){
    if(!lamps.length){shafts=null;return;}
    // One instanced, depth-tested curtain of illuminated mist per lamp.
    // Its horizontal axis faces the eye while its vertical axis stays upright.
    const material=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
      uniforms:{power,wet:wetRoad,clock:mistTime,grain:{value:terrainNoise}},
      vertexShader:`
        varying vec2 local;
        varying float fade;
        varying vec2 seed;
        void main(){
          vec3 source=instanceMatrix[3].xyz;
          vec3 eye=cameraPosition-source;
          vec3 right=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);
          float d=source.y*(.5-position.y)*1.24-.24*source.y;
          local=vec2(position.x*7.,d);
          seed=source.xz;
          vec3 point=source+right*local.x;
          point.y-=d;
          point.x+=instanceMatrix[0].x*max(d,0.)*.29;
          fade=(1.-smoothstep(22.,66.,length(eye)))*
            smoothstep(.16,.72,length(eye.xz)/max(.1,length(eye)));
          gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
        }`,
      fragmentShader:`
        uniform float power,wet,clock;
        uniform sampler2D grain;
        varying vec2 local;
        varying float fade;
        varying vec2 seed;
        void main(){
          float z=max(local.y,0.);
          float w=.24+z*.67;
          float cone=exp(-2.9*local.x*local.x/(w*w))*
            smoothstep(-.03,.16,local.y)*(1.-smoothstep(.25,4.6,z));
          float mote=texture2D(grain,(seed+local+vec2(-clock*.67,clock*.13))/11.).r;
          float light=cone*(.11+.15*wet)*(.31+1.32*mote);
          float halo=exp(-length(local*vec2(3.2,4.1)))*.96;
          float skirt=exp(-length(local*vec2(1.23,1.56)))*.146;
          // Bring the glow to zero before the billboard boundary, even
          // on short poles silhouetted against the night sky.
          float edge=smoothstep(-.72,-.22,local.y)*(1.-smoothstep(2.7,3.5,abs(local.x)));
          gl_FragColor=vec4(vec3(1.,.51,.16),power*fade*edge*(light+halo+skirt));
          #include <encodings_fragment>
        }`
    });
    material.forceSinglePass=true;
    shafts=partsBatch(workLights,material,lamps,false,new THREE.PlaneGeometry());
    shafts.name='Lamp haze';
    shafts.frustumCulled=false;
  }
  function prepare(view){
    const enabled=qualityLevels[graphics.quality].post && nightLight.value>0;
    mistTime.value=settings.reducedShake || reducedMotion.matches?0:weatherClock.value;
    if(shafts)shafts.visible=enabled;
    power.value=enabled?nightLight.value:0;
    if(!enabled)return;
    // Sort only the four closest lights. Fade the outer edge of each pool
    // before it leaves the list on the long outer roads.
    dist.fill(1e9);
    for(const v of nearest)v.w=0;
    const focus=view===preview?player.pos:camTarget;
    for(const [x,y,z] of lamps){
      const r=(focus.x-x)**2+(focus.z-z)**2;
      if(r>=dist[3])continue;
      let i=3;
      while(i && r<dist[i-1]){
        dist[i]=dist[i-1];nearest[i].copy(nearest[i-1]);i--;
      }
      dist[i]=r;
      nearest[i].set(x,y,z,1-THREE.MathUtils.smoothstep(r,256,900));
    }
  }
  function attach(shader){
    shader.uniforms.yardPower=power;
    shader.uniforms.fixtures={value:nearest};
    shader.fragmentShader='uniform float yardPower;uniform vec4 fixtures[4];\n'+shader.fragmentShader;
  }
  return {lamps,build,prepare,attach};
})();
