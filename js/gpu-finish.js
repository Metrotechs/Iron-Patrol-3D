'use strict';
// WebGL has already tone-mapped the scene. Keep the copy and all filtering on
// the GPU. Only the final composite runs at full resolution.
async function createGPUFinish(device,output){
  const context=output.getContext('webgpu');
  if(!context)throw new Error('WebGPU canvas unavailable');
  const format=navigator.gpu.getPreferredCanvasFormat();
  const module=device.createShaderModule({label:'Iron Patrol optics',code:`
    @group(0) @binding(0) var frame: texture_2d<f32>;
    @group(0) @binding(1) var linearClamp: sampler;
    struct Lens { optics: vec4f, sky: vec4f }
    @group(0) @binding(2) var<uniform> lens: Lens;
    @group(0) @binding(3) var reduced: texture_storage_2d<rgba16float,write>;
    @group(0) @binding(4) var nearLight: texture_2d<f32>;
    @group(0) @binding(5) var farLight: texture_2d<f32>;

    fn luma(c: vec3f) -> f32 { return dot(c,vec3f(.2126,.7152,.0722)); }
    fn tap(uv: vec2f) -> vec3f { return textureSampleLevel(frame,linearClamp,uv,0).rgb; }

    // Preserve emissive colors even when their luminance is lower than white.
    // Approximate linear light before spreading it over the darker surroundings.
    fn light(uv: vec2f) -> vec3f {
      let c=tap(uv);
      let energy=max(luma(c),.93*max(c.r,max(c.g,c.b)));
      return c*c*smoothstep(lens.optics.x,lens.optics.x+.24,energy);
    }

    @compute @workgroup_size(8,8)
    fn extract(@builtin(global_invocation_id) id: vec3u) {
      let size=textureDimensions(reduced);
      if(any(id.xy>=size)){return;}
      let pixel=1./vec2f(size);
      let uv=(vec2f(id.xy)+.5)*pixel;
      let a=pixel*.25;
      let b=vec2f(a.x,-a.y);
      let c=light(uv+a)+light(uv-a)+light(uv+b)+light(uv-b);
      // Reserve alpha for small, brilliant sources. Large white surfaces
      // (snow and pale roofs) should not produce a lens streak.
      let hot=max(c.r,max(c.g,c.b))*.25;
      let surround=luma(tap(uv+pixel*2.)+tap(uv-pixel*2.))*.5;
      let isolated=smoothstep(.18,.49,hot-surround*surround);
      textureStore(reduced,id.xy,vec4f(c*.25,isolated));
    }

    // Horizontal and diagonal diffraction on high-energy lights. Run on
    // the two small compute grids, reusing the existing highlight textures.
    fn star(uv:vec2f,offset:vec2f)->vec3f {
      let pair=textureSampleLevel(frame,linearClamp,uv+offset,0);
      let other=textureSampleLevel(frame,linearClamp,uv-offset,0);
      return pair.rgb*pair.a+other.rgb*other.a;
    }
    @compute @workgroup_size(8,8)
    fn diffuse(@builtin(global_invocation_id) id: vec3u) {
      let size=textureDimensions(reduced);
      if(any(id.xy>=size)){return;}
      let uv=(vec2f(id.xy)+.5)/vec2f(size);
      let stepUV=1./vec2f(textureDimensions(frame));
      let x=vec2f(stepUV.x,0.);
      let y=vec2f(0.,stepUV.y);
      let axes=tap(uv+1.6*x)+tap(uv-1.6*x)+tap(uv+1.6*y)+tap(uv-1.6*y);
      let a=(x+y)*1.6;
      let b=(x-y)*1.6;
      let corners=tap(uv+a)+tap(uv-a)+tap(uv+b)+tap(uv-b);
      let halo=tap(uv)*.25+axes*.125+corners*.0625;
      var flare=vec3f(0.);
      for(var i=1;i<=7;i++){
        let d=f32(i);
        let streak=star(uv,x*d*1.65);
        let spike=star(uv,(x+y*1.7)*d*.56)+star(uv,(x-y*1.7)*d*.56);
        flare+=(streak+.26*spike)/(1.+d*.83);
      }
      let energy=textureSampleLevel(frame,linearClamp,uv,0).a;
      textureStore(reduced,id.xy,vec4f(halo+flare*lens.sky.w,energy*.5));
    }

    // Wind and gravity move sparse rain beads down the outer lens. Keep
    // the centre clear. Use the weather clock so the glass freezes on pause.
    fn rainLens(uv:vec2f,aspect:f32) -> vec3f {
      let edge=smoothstep(.27,.49,max(abs(uv.x-.5),abs(uv.y-.5)));
      if(edge==0. || lens.sky.y==0.){return vec3f(0.);}
      let grid=uv*vec2f(aspect,1.)*10.;
      let cell=floor(grid);
      var seed=fract(vec3f(cell.xyx)*vec3f(.1031,.103,.0973));
      seed+=dot(seed,seed.yzx+33.33);
      let random=fract((seed.xxy+seed.yzz)*seed.zyx);
      let age=fract(random.x+lens.sky.x*(.17+random.y*.14));
      let life=smoothstep(.0,.15,age)*(1.-smoothstep(.68,1.,age));
      let offset=vec2f(.5,.39)+(random.yz-.5)*.52+vec2f(-.05,.215)*age*age;
      let d=(fract(grid)-offset)*vec2f(1.,.88)/(.038+random.z*.091);
      let radius=dot(d,d);
      let drop=(1.-smoothstep(.42,1.,radius))*life*edge;
      return vec3f(d*drop,drop);
    }

    @vertex fn fullscreen(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
      return vec4f(select(-1.,3.,id==1u),select(-1.,3.,id==2u),0.,1.);
    }

    @fragment fn composite(@builtin(position) pos: vec4f) -> @location(0) vec4f {
      let uv=pos.xy/vec2f(textureDimensions(frame));
      let pixel=1./vec2f(textureDimensions(frame));
      let x=vec2f(pixel.x,0.);
      let y=vec2f(0.,pixel.y);
      let bead=rainLens(uv,pixel.y/pixel.x);
      let c=textureLoad(frame,vec2i(pos.xy),0).rgb;
      let lum=luma(c);
      let neighbors=vec4f(luma(tap(uv+x)),luma(tap(uv-x)),luma(tap(uv+y)),luma(tap(uv-y)));
      // Recover midtone detail at reduced render scales. Suppress ringing on
      // ink outlines, lettering and bright edges by limiting luma gain.
      let delta=abs(neighbors-lum);
      let edge=max(max(delta.x,delta.y),max(delta.z,delta.w));
      let gain=lens.optics.z*(1.-smoothstep(.09,.34,edge));
      let detail=clamp((lum-dot(neighbors,vec4f(.25)))*gain,-.024,.024);
      let curve=lens.optics.w*(lum-.5)*lum*(1.-lum);
      var base=saturate(c+(detail+curve));
      let near=textureSampleLevel(nearLight,linearClamp,uv,0).rgb;
      let far=textureSampleLevel(farLight,linearClamp,uv,0).rgb;
      if(bead.z>0.){
        let bend=uv+bead.xy*.047*vec2f(pixel.x/pixel.y,1.);
        let refracted=tap(bend)+textureSampleLevel(nearLight,linearClamp,bend,0).rgb;
        let glint=pow(saturate(-bead.x-bead.y+.27),6.);
        base=mix(base,refracted*.86,bead.z*.58)+glint*.42;
      }
      // Cool damp shadows and preserve the warmth of direct light.
      base*=vec3f(1.,1.,1.)+lens.sky.z*(1.-lum)*vec3f(-.087,-.015,.049);
      let glow=lens.optics.y*mix(near,far,.36);
      return vec4f(base+(1.-base)*glow,1.);
    }
  `});
  const compute=entryPoint=>device.createComputePipelineAsync({
    label:entryPoint,layout:'auto',compute:{module,entryPoint}
  });
  const [extract,diffuse,composite]=await Promise.all([
    compute('extract'),compute('diffuse'),device.createRenderPipelineAsync({
      label:'Iron Patrol composite',layout:'auto',vertex:{module,entryPoint:'fullscreen'},
      fragment:{module,entryPoint:'composite',targets:[{format}]}
    })
  ]);
  const sampler=device.createSampler({magFilter:'linear',minFilter:'linear'});
  const params=new Float32Array(8);
  const buffer=device.createBuffer({size:params.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const textures=[];
  let frame,passes,bindings,disposed=false;
  function release(){
    for(const texture of textures)texture.destroy();
    textures.length=0;
    frame=passes=bindings=null;
  }
  function resize(width,height){
    release();
    output.width=width;
    output.height=height;
    context.configure({device,format,alphaMode:'opaque'});
    function image(divisor){
      const texture=device.createTexture({
        size:[Math.ceil(width/divisor),Math.ceil(height/divisor)],
        format:divisor===1?'rgba8unorm':'rgba16float',
        usage:GPUTextureUsage.TEXTURE_BINDING | (divisor===1?
          GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT:GPUTextureUsage.STORAGE_BINDING)
      });
      textures.push(texture);
      return texture;
    }
    frame=image(1);
    const bright=image(4),near=image(8),far=image(16);
    const view=frame.createView(),a=bright.createView(),b=near.createView(),c=far.createView();
    function bind(pipeline,entries){
      return device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries});
    }
    const filter={binding:1,resource:sampler},uniform={binding:2,resource:{buffer}};
    function stage(pipeline,source,destination,target){
      const entries=[{binding:0,resource:source},filter,uniform,{binding:3,resource:destination}];
      return {pipeline,group:bind(pipeline,entries),x:Math.ceil(target.width/8),y:Math.ceil(target.height/8)};
    }
    passes=[stage(extract,view,a,bright),stage(diffuse,a,b,near),stage(diffuse,b,c,far)];
    bindings=bind(composite,[{binding:0,resource:view},filter,uniform,
      {binding:4,resource:b},{binding:5,resource:c}]);
  }
  return {
    draw(source,{night=0,weather,preview=false,scale=1,lens=false,time=0}={}){
      if(disposed)return;
      const {width,height}=source;
      if(!width || !height)return;
      if(frame?.width!==width || frame.height!==height)resize(width,height);
      const snow=weather==='snow';
      params[0]=.68-.12*night+(snow ? .09 : 0);
      params[1]=(.15+.10*night)*(snow ? .48 : 1)*(preview ? 1.12 : 1);
      params[2]=(preview ? .2 : .36)+(1-scale)*.55;
      params[3]=.16-.1*night;
      const wet=weather==='rain' || weather==='storm';
      params[4]=time;
      params[5]=lens && wet?1:0;
      params[6]=wet?1:0;
      params[7]=snow ? .018 : .058+night*.14+(wet ? .084 : 0);
      device.queue.writeBuffer(buffer,0,params);
      device.queue.copyExternalImageToTexture({source},{texture:frame},[width,height]);
      const commands=device.createCommandEncoder();
      const blur=commands.beginComputePass();
      for(const pass of passes){
        blur.setPipeline(pass.pipeline);
        blur.setBindGroup(0,pass.group);
        blur.dispatchWorkgroups(pass.x,pass.y);
      }
      blur.end();
      const finish=commands.beginRenderPass({colorAttachments:[{
        view:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'
      }]});
      finish.setPipeline(composite);
      finish.setBindGroup(0,bindings);
      finish.draw(3);
      finish.end();
      device.queue.submit([commands.finish()]);
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      release();
      buffer.destroy();
      context.unconfigure();
    }
  };
}
