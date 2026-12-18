'use strict';
// Directional light through low mist and smoke. Use the sun's existing
// orthographic depth map, including moving vehicles and animated cover.
const volumeLight=(()=>{
  // Three allocates the shadow target on the first shadow draw and can
  // replace it on a preset change. Read it at upload, never retain the old one.
  const uniforms={
    beamDepth:{get value(){return sun.shadow.map?.texture||null;}},
    beamMatrix:{value:sun.shadow.matrix},
    beamDir:{value:new THREE.Vector3()},beamColor:{value:sun.color},
    beamPower:{value:0},beamSteps:{value:8}
  };
  function prepare(view){
    uniforms.beamDir.value.subVectors(sun.position,sun.target.position).normalize();
    uniforms.beamPower.value=pipeline && sun.castShadow?
      airDepth(view)*THREE.MathUtils.smoothstep(sun.intensity,1.08,3.62):0;
    uniforms.beamSteps.value=graphics.quality==='ultra'?16:8;
  }
  const shadow=`
    #include <packing>
    uniform sampler2D beamDepth;
    uniform mat4 beamMatrix;
    uniform float beamPower;
    float daylightAt(vec3 sunUV){
      // Outside shadow coverage, fade gently back into open air.
      vec3 edge=min(sunUV,1.-sunUV);
      float coverage=smoothstep(.0,.06,min(min(edge.x,edge.y),edge.z));
      float at=unpackRGBAToDepth(texture2D(beamDepth,sunUV.xy));
      return 1.-coverage*smoothstep(.00014,.0016,sunUV.z-at);
    }
  `;
  // The RGB bloom prefilter already visits one fragment per 4 x 4 block.
  // Its spare alpha channel carries the sunlit fraction of the sight line.
  const mist=shadow+`
    uniform sampler2D depthMap,fieldNoise;
    uniform mat4 toWorld,toView;
    uniform float airDepth,drift;
    uniform int beamSteps;
    float sunPath(vec2 uv){
      if(beamPower<=0. || airDepth<=0.)return 0.;
      float depth=40./(400.-textureLod(depthMap,uv,0.).r*399.9);
      if(depth<9.)return 0.;
      vec3 dir=(toView*vec4(uv*2.-1.,1.,1.)).xyz;
      vec3 eye=toWorld[3].xyz;
      vec3 ray=mat3(toWorld)*dir/max(.001,-dir.z);
      // March no farther than the visible surface. A fixed stagger breaks
      // up sampling bands without changing the result on a paused frame.
      float stride=(min(depth,65.)-2.)/float(beamSteps);
      float stagger=fract(dot(mod(gl_FragCoord.xy,4.),vec2(.5,.25)));
      vec3 q=eye+ray*(2.+stride*(.25+.5*stagger));
      vec3 stepWorld=ray*stride;
      vec3 at=(beamMatrix*vec4(q,1.)).xyz;
      vec3 stepSun=mat3(beamMatrix)*stepWorld;
      vec2 wind=drift*vec2(.0021,-.0007);
      float energy=0.;
      for(int i=0;i<beamSteps;i++){
        // Neighbouring rays may have already hit a surface. Sampling
        // a fixed mip avoids undefined gradients along their silhouettes.
        float mist=textureLod(fieldNoise,(q.xz+q.y*vec2(.4,-.23))*.0051+wind,1.5).b;
        // A shallow layer hugs the road beneath a thinner veil aloft.
        // The same samples pick out breaks in both layers behind cover.
        float density=.28+.88*smoothstep(.408,.588,mist);
        density*=.65*(1.-smoothstep(.45,5.3,q.y))+.47*(1.-smoothstep(2.,16.,q.y));
        energy+=daylightAt(at)*density;
        at+=stepSun;
        q+=stepWorld;
      }
      return energy*beamPower/float(beamSteps);
    }
  `;
  const vapor=shadow+`
    uniform vec3 beamDir,beamColor;
    varying vec3 vaporPos;
    vec3 backlight(float opticalDepth,float exposed){
      float toward=max(.0,dot(normalize(vaporPos-cameraPosition),beamDir));
      vec3 sunUV=(beamMatrix*vec4(vaporPos,1.)).xyz;
      float transmittance=exp2(-3.5*opticalDepth);
      float scatter=(.075+.39*pow(toward,5.))*(.51+exposed);
      return beamColor*beamPower*daylightAt(sunUV)*transmittance*scatter;
    }
  `;
  function smoke(shader,active={value:1}){
    Object.assign(shader.uniforms,uniforms,{isVapor:active});
    shader.vertexShader='varying vec3 vaporPos;\n'+shader.vertexShader
      .replace('#include <fog_vertex>',`
        #include <fog_vertex>
        vaporPos=cameraPosition+(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;
      `);
    shader.fragmentShader=vapor+'uniform float isVapor;\n'+shader.fragmentShader
      .replace('#include <output_fragment>',`
        if(beamPower>0. && isVapor>0.){
          vec2 sunward=(mat3(viewMatrix)*beamDir).xy;
          // A second optical-depth sample in the sun's direction reveals
          // a ragged bright rim while dense soot retains its dark core.
          float cover=texture2D(map,vUv+sunward*.21).a;
          float exposed=smoothstep(-.23,.32,dot(vUv-.5,sunward));
          outgoingLight+=backlight(cover,exposed);
        }
        #include <output_fragment>
      `);
  }
  // Keep normal colour blending. Sum the optical thickness above one
  // in HDR alpha so distant haze cannot paint over foreground exhaust.
  const smokeBlend={blending:THREE.CustomBlending,blendSrcAlpha:THREE.OneFactor,
    blendDstAlpha:THREE.OneFactor};
  return {prepare,uniforms,mist,vapor,smoke,smokeBlend};
})();
