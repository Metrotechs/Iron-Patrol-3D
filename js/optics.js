'use strict';
// Resolve edges and mirror nearby visible detail before tone mapping. The
// input is the original HDR scene, never the HUD or the previous frame.
const optics=(()=>{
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
      float weight=span/(span+.056);
      // Share coverage between both axes to avoid snapping to a new
      // tangent when a thin diagonal moves by a fraction of a pixel.
      float curvature=abs(n+s+w+e-4.*m)/max(.001,span);
      float dx=abs(e+w-2.*m),dy=abs(n+s-2.*m);
      float corner=clamp(min(dx,dy)/max(span,.001),.0,.5);
      float blend=weight*(.085+.23*min(curvature,2.2)+.185*corner);
      // Weight in linear light, tapering very bright neighbours so
      // lamps don't bleed into a dark hull or a narrow painted stencil.
      vec4 weights=inversesqrt(.044+max(vec4(0.),vec4(luma(cn),luma(cs),luma(cw),luma(ce))));
      vec3 sum=weights.x*cn+weights.y*cs+weights.z*cw+weights.w*ce;
      float center=inversesqrt(.044+max(.0,luma(source)));
      return mix(source*center,.25*sum,blend)/mix(center,dot(weights,vec4(.25)),blend);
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
  return {edges,mirrors,samples};
})();
