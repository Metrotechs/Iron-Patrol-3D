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
    @group(0) @binding(2) var<uniform> optics: vec4f;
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
      return c*c*smoothstep(optics.x,optics.x+.24,energy);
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
      textureStore(reduced,id.xy,vec4f(c*.25,1.));
    }

    // Build a soft halo at two radii with a faint horizontal flare confined
    // to warm light sources. Neutral highlights keep their original tint.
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
      let flare=(tap(uv+3.5*x)+tap(uv-3.5*x)+tap(uv+5.5*x)+tap(uv-5.5*x))*.25;
      let warm=smoothstep(.005,.09,flare.r-flare.b);
      textureStore(reduced,id.xy,vec4f(halo+.18*warm*flare,1.));
    }

    @vertex fn fullscreen(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
      return vec4f(select(-1.,3.,id==1u),select(-1.,3.,id==2u),0.,1.);
    }

    @fragment fn composite(@builtin(position) pos: vec4f) -> @location(0) vec4f {
      let uv=pos.xy/vec2f(textureDimensions(frame));
      let pixel=1./vec2f(textureDimensions(frame));
      let x=vec2f(pixel.x,0.);
      let y=vec2f(0.,pixel.y);
      let c=textureLoad(frame,vec2i(pos.xy),0).rgb;
      let lum=luma(c);
      let neighbors=vec4f(luma(tap(uv+x)),luma(tap(uv-x)),luma(tap(uv+y)),luma(tap(uv-y)));
      // Recover midtone detail at reduced render scales. Suppress ringing on
      // ink outlines, lettering and bright edges by limiting luma gain.
      let delta=abs(neighbors-lum);
      let edge=max(max(delta.x,delta.y),max(delta.z,delta.w));
      let gain=optics.z*(1.-smoothstep(.09,.34,edge));
      let detail=clamp((lum-dot(neighbors,vec4f(.25)))*gain,-.024,.024);
      let curve=optics.w*(lum-.5)*lum*(1.-lum);
      let base=saturate(c+(detail+curve));
      let near=textureSampleLevel(nearLight,linearClamp,uv,0).rgb;
      let far=textureSampleLevel(farLight,linearClamp,uv,0).rgb;
      let glow=optics.y*mix(near,far,.36);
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
  const params=new Float32Array(4);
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
      const entries=[{binding:0,resource:source},filter,{binding:3,resource:destination}];
      if(pipeline===extract)entries.push(uniform);
      return {pipeline,group:bind(pipeline,entries),x:Math.ceil(target.width/8),y:Math.ceil(target.height/8)};
    }
    passes=[stage(extract,view,a,bright),stage(diffuse,a,b,near),stage(diffuse,b,c,far)];
    bindings=bind(composite,[{binding:0,resource:view},filter,uniform,
      {binding:4,resource:b},{binding:5,resource:c}]);
  }
  return {
    draw(source,{night=0,weather,preview=false,scale=1}={}){
      if(disposed)return;
      const {width,height}=source;
      if(!width || !height)return;
      if(frame?.width!==width || frame.height!==height)resize(width,height);
      const snow=weather==='snow';
      params[0]=.68-.12*night+(snow ? .09 : 0);
      params[1]=(.15+.10*night)*(snow ? .48 : 1)*(preview ? 1.12 : 1);
      params[2]=(preview ? .2 : .36)+(1-scale)*.55;
      params[3]=.16-.1*night;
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
