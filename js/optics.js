'use strict';
// Resolve edges and mirror nearby visible detail before tone mapping. The
// input is the original HDR scene, never the HUD or the previous frame.
const optics=(()=>{
  // Balance the key against the fill using the live sky, including the
  // intermediate colours of the day cycle. Avoid exposure changes caused
  // by a passing explosion or a zoom over a bright roof.
  const balance=new THREE.Vector4();
  function palette(){
    const fog=scene.fog.color,night=nightLight.value,wet=wetRoad.value;
    const cold=snowCover.value,hot=THREE.MathUtils.smoothstep(fog.r-fog.b,.08,.52);
    const dust=graphics.weather==='dust'?1:0;
    const gain=1.08+.11*wet+.18*night-.09*cold-.13*dust;
    const contrast=.21+.04*wet-.06*night-.04*hot;
    const color=1.14-.075*hot-.055*cold-.04*night;
    const warmth=.085+.04*hot-.064*cold-.05*wet;
    return balance.set(gain,contrast,color,warmth);
  }
  const grade=`
    uniform vec4 balance;
    vec3 film(vec3 c){
      // Roll the highlights off per channel, preserving the hue of
      // saturated signs and keeping some colour in bright muzzle flashes.
      c=max(vec3(0.),c)*balance.x;
      float y=luma(c);
      float shadow=1.-smoothstep(.035,.31,y);
      vec3 cool=vec3(.84,1.02,1.15);
      vec3 warm=vec3(1.+balance.w,1.021,1.-.53*balance.w);
      c*=mix(warm,cool,shadow*.84);
      c=c*(1.+c*.154)/(.92+c);
      y=luma(c);
      // Compress the toe gently. A small blue-black floor keeps the
      // silhouette of the wheels separate from the contact shadow.
      c*=mix(.62,1.,smoothstep(.003,.113,y))*(1.+balance.y*(smoothstep(.04,.58,y)-.46));
      float chroma=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
      float amount=(balance.z-1.)*(1.-smoothstep(.18,.56,chroma));
      c+=amount*(c-vec3(luma(c)));
      c+=vec3(.0012,.0023,.0035)*shadow;
      return max(vec3(0.),c);
    }
  `;
  const edges=`
    float perceptual(vec3 c){
      float intensity=max(.0,luma(c));
      return sqrt(intensity/(intensity+.63));
    }
    vec3 resolveEdge(vec2 p,vec3 source){
      vec2 x=vec2(texel.x,0.),y=vec2(0.,texel.y);
      vec3 cn=texture2D(frameMap,p+y).rgb,cs=texture2D(frameMap,p-y).rgb;
      vec3 cw=texture2D(frameMap,p-x).rgb,ce=texture2D(frameMap,p+x).rgb;
      float m=perceptual(source);
      float n=perceptual(cn),s=perceptual(cs),w=perceptual(cw),e=perceptual(ce);
      float hi=max(m,max(max(n,s),max(e,w)));
      float lo=min(m,min(min(n,s),min(e,w)));
      float span=hi-lo;
      // Leave the low contrast grain in paint and pavement intact.
      // Work in display-like luminance so a lamp and a dark rail can
      // both qualify, even when only a corner of the pixel is covered.
      float threshold=.013+.031*hi;
      if(span<threshold)return source;
      float weight=smoothstep(threshold,threshold+.136,span);
      float curvature=abs(n+s+w+e-4.*m)/span;
      float dx=abs(e+w-2.*m),dy=abs(n+s-2.*m);
      float corner=clamp(min(dx,dy)/span,.0,.5);
      float blend=weight*(.092+.205*min(curvature,2.2)+.196*corner);
      // Taper bright neighbours to keep light from bleeding across edges.
      vec4 weights=inversesqrt(.044+max(vec4(0.),vec4(luma(cn),luma(cs),luma(cw),luma(ce))));
      vec3 sum=weights.x*cn+weights.y*cs+weights.z*cw+weights.w*ce;
      float center=inversesqrt(.044+max(.0,luma(source)));
      vec3 smoothColor=mix(source*center,.25*sum,blend)/mix(center,dot(weights,vec4(.25)),blend);
      // At tactical scale the barrels and rails are often subpixel.
      // Keep the cross filter but skip the two wider samples there.
      if(compact)return smoothColor;
      // Follow shallow stair steps along their tangent. Two bilinear
      // taps include diagonal coverage without a full nine-tap kernel.
      // Avoid extrapolating along isolated dots and one-pixel lines.
      vec2 gradient=vec2(e-w,n-s);
      float slope=dot(gradient,gradient)/(span*span);
      vec2 axis=vec2(-gradient.y,gradient.x)*inversesqrt(max(.0001,dot(gradient,gradient)));
      vec2 offset=axis*texel*1.24;
      vec3 a=textureLod(frameMap,p-offset,0.).rgb;
      vec3 b=textureLod(frameMap,p+offset,0.).rgb;
      vec2 pair=inversesqrt(.044+max(vec2(0.),vec2(luma(a),luma(b))));
      vec3 along=(a*pair.x+b*pair.y)/(pair.x+pair.y);
      float follow=.145*weight*smoothstep(.22,1.15,slope);
      return mix(smoothColor,along,follow);
    }
  `;
  const mirrors=`
    // One trace serves paint, glass and wet roads. All use the same
    // depth buffer and fall back to the material at gaps or screen edges.
    // Explicit LOD avoids implicit neighbour derivatives inside divergent
    // ray steps. Neither of the screen buffers has mip levels.
    uniform int traceSteps;
    vec3 reflectedDetail(vec3 origin,vec3 viewNormal,vec3 base,float gloss,bool road){
      vec3 dir=normalize(reflect(origin,viewNormal));
      if(road){
        if(dir.z>-.05)return base;
        float rough=textureLod(fieldNoise,(toWorld*vec4(origin,1.)).xz*.26,1.).g-.5;
        dir.xy+=rough*vec2(.045,.125);
      }
      vec4 start=clipMap*vec4(origin,1.);
      vec4 stepRay=clipMap*vec4(dir,0.);
      // Step farther out on the ground. Keep the front-to-back walk
      // bounded, including rays reflected toward the camera.
      float lo=road?.03:.065;
      float reach=road?18.9:12.8;
      float stride=1./float(traceSteps);
      for(int i=1;i<=traceSteps;i++){
        float t=float(i)*stride;
        float hi=t*(1.55+t*(reach-1.55));
        vec4 point=start+hi*stepRay;
        if(point.w<.22)break;
        vec2 at=point.xy/point.w*.5+.5;
        if(any(lessThan(at,vec2(.002))) || any(greaterThan(at,vec2(.998))))break;
        if(point.w>=viewZ(at)){
          for(int j=0;j<4;j++){
            float mid=(lo+hi)*.5;
            vec4 hit=start+mid*stepRay;
            vec2 test=hit.xy/hit.w*.5+.5;
            if(hit.w<viewZ(test))lo=mid;
            else{hi=mid;at=test;}
          }
          float gap=-origin.z-hi*dir.z-viewZ(at);
          float edge=min(min(at.x,1.-at.x),min(at.y,1.-at.y));
          float weight=(1.-smoothstep(.18,road?1.1:.68,gap))*smoothstep(.004,.09,edge)
            *(1.-smoothstep(reach*.51,reach,hi))*smoothstep(.06,road?.38:.71,hi);
          vec3 image=textureLod(frameMap,at,0.).rgb;
          if(road){
            float glossy=1.-abs(dot(dir,viewUp));
            // Stretch the return along the projected vertical. Sharp pools
            // retain the reflected edge while damp grit softens the tail.
            vec2 streak=texel*viewUp.xy*(1.2+.67*hi)*(1.-.74*gloss);
            image=.52*image+.24*(textureLod(frameMap,at+streak,0.).rgb+
              textureLod(frameMap,at-streak,0.).rgb);
            return mix(base,min(vec3(3.),image),gloss*weight*(.31+.44*glossy*glossy));
          }
          vec2 spread=texel*(.77+.42*hi)*(1.-gloss);
          image=.5*image+.25*(textureLod(frameMap,at+spread,0.).rgb+textureLod(frameMap,at-spread,0.).rgb);
          return mix(base,min(image,vec3(1.65)),weight*min(.44,gloss*.72));
        }
        lo=hi;
      }
      return base;
    }
  `;

  // The color and depth renderbuffers must resolve at the same sample
  // count. Check both, since support for RGBA16F differs between devices.
  function samples(){
    if(!supportsHDR || touchMode)return 0;
    const gl=renderer.getContext();
    const supported=format=>gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES);
    const color=supported(gl.RGBA16F),depth=supported(gl.DEPTH_COMPONENT24);
    return [4,2].find(n=>color?.includes(n) && depth?.includes(n))||0;
  }
  // Direct WebGL uses the antialiased canvas. Shade only uncovered sky
  // at far depth, with no offscreen buffers, post pass or second camera.
  // The view ray is linear across the triangle until normalization.
  let horizon;
  function hasHorizon(view){
    // Test the two highest clip corners. In overhead views there is no
    // visible sky, so even the full-screen triangle can be skipped.
    const m=view.matrixWorld.elements,p=view.projectionMatrixInverse.elements;
    const top=Math.abs(m[1]*p[0])+Math.abs(m[5]*p[5])+m[1]*p[12]+m[5]*p[13]-m[9];
    return top>=-.08;
  }
  function directSky(view){
    if(!hasHorizon(view) || Math.abs(view.position.x)>400)return;
    if(!horizon){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
      const material=new THREE.ShaderMaterial({
        depthWrite:false,
        uniforms:{
          noiseMap:{value:terrainNoise},fogTint:{value:scene.fog.color},
          skyTime:weatherClock,wet:wetRoad,night:nightLight,keyDir:volumeLight.uniforms.beamDir,
          inverseLens:{value:new THREE.Matrix4()},desert:{value:0},ice:snowCover
        },
        vertexShader:`
          uniform mat4 inverseLens;
          varying vec3 ray;
          void main(){
            vec3 dir=(inverseLens*vec4(position.xy,1.,1.)).xyz;
            ray=(vec4(dir,0.)*viewMatrix).xyz;
            gl_Position=vec4(position.xy,1.,1.);
          }`,
        fragmentShader:`
          uniform vec3 fogTint,keyDir;
          uniform float night,wet,skyTime,desert,ice;
          uniform sampler2D noiseMap;
          varying vec3 ray;
          void main(){
            vec3 d=normalize(ray);
            float h=max(d.y,0.);
            vec2 heading=d.xz/max(.001,length(d.xz));
            float ridge=texture2D(noiseMap,heading*1.27).b;
            float slope=.075+(ridge-.45)*(.49+.25*ice);
            vec2 uv=d.xz*.12/(h+.068)+vec2(.0042,-.0014)*skyTime;
            float mist=.72*texture2D(noiseMap,uv).b+.28*texture2D(noiseMap,uv*2.9).b;
            vec3 blue=mix(vec3(.057,.27,.71),vec3(.006,.013,.055),night);
            blue=mix(blue,fogTint*.5,wet*.73);
            float bright=max(0.,dot(d,keyDir));
            float cloud=smoothstep(.41,.59,mist);
            vec3 sky=mix(blue,fogTint*1.22,cloud*.86);
            sky+=vec3(1.,.87,.67)*pow(bright,38.)*(1.-cloud)*(.68-.57*wet);
            vec3 rock=fogTint*mix(vec3(.57,.68,.82),vec3(.86,.61,.48),desert);
            sky=mix(fogTint,sky,smoothstep(.03,.28,h));
            sky=mix(sky,rock,(1.-smoothstep(slope-.004,slope+.004,h))*smoothstep(.0,.058,h));
            gl_FragColor=vec4(sky,1.);
            #include <encodings_fragment>
          }`
      });
      horizon=new THREE.Mesh(geometry,material);
      horizon.name='Lightweight sky';horizon.frustumCulled=false;
      horizon.renderOrder=10000;scene.add(horizon);
    }
    horizon.material.uniforms.inverseLens.value.copy(view.projectionMatrixInverse);
    horizon.material.uniforms.desert.value=state.arena==='canyon'?1:0;
    horizon.visible=true;
    return horizon;
  }

  function direct(view){
    const sky=directSky(view),fill=hemi.intensity,key=sun.intensity;
    const light=palette();
    // Bake a lighter version of the same exposure into the two lights.
    // Limit key on white roofs and snow, preserve fill on night armor.
    hemi.intensity*=light.x*(.91+.14*nightLight.value);
    sun.intensity*=.94+.66*light.w-.08*snowCover.value;
    try{renderer.render(scene,view);}
    finally{
      hemi.intensity=fill;sun.intensity=key;
      if(sky)sky.visible=false;
    }
  }
  return {edges,mirrors,samples,palette,grade,direct,hasHorizon};
})();
