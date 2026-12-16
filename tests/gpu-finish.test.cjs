'use strict';
const {test,assert,game}=require('./browser.cjs');

test('GPU finish copies upright WebGL frames, filters light, resizes and releases its resources',async t=>{
  const p=await game(t,960,540);
  const result=await p.evaluate(async()=>{
    const adapter=await navigator.gpu?.requestAdapter();
    if(!adapter)return null;
    const device=await adapter.requestDevice();
    const errors=[];
    device.onuncapturederror=e=>errors.push(e.error.message);
    device.pushErrorScope('validation');
    const sizes=[];
    let live=0;
    const create=device.createTexture.bind(device);
    device.createTexture=desc=>{
      const texture=create(desc),destroy=texture.destroy.bind(texture);
      live++;
      sizes.push([texture.width,texture.height]);
      texture.destroy=()=>{live--;destroy();};
      return texture;
    };
    const output=document.createElement('canvas');
    const source=document.createElement('canvas');
    source.width=259;source.height=131;
    const gl=source.getContext('webgl2',{alpha:false});
    const finish=await createGPUFinish(device,output);
    const copy=document.createElement('canvas');
    copy.width=source.width;copy.height=source.height;
    const ctx=copy.getContext('2d',{willReadFrequently:true});
    function paint(x,y,w,h,r,g,b){
      gl.scissor(x,source.height-y-h,w,h);
      gl.clearColor(r,g,b,1);gl.clear(gl.COLOR_BUFFER_BIT);
    }
    function draw(options){
      finish.draw(source,options);
      ctx.drawImage(output,0,0);
    }
    function rgb(x,y=65){return Array.from(ctx.getImageData(x,y,1,1).data.slice(0,3));}
    function lights(options){
      draw(options);
      return {top:rgb(18,11),bottom:rgb(18,121),dark:rgb(1),halo:rgb(96),edge:rgb(115),core:rgb(128)};
    }
    gl.enable(gl.SCISSOR_TEST);
    paint(0,0,259,131,.1,.1,.1);
    paint(10,0,16,21,0,.15,.45);
    paint(116,49,26,34,1,.6,.2);
    const day=lights({}),night=lights({night:1}),snow=lights({weather:'snow'});
    // A faint ridge should sharpen. A black outline should stay black.
    paint(0,0,259,131,.4,.4,.4);
    paint(128,0,1,131,.48,.48,.48);
    paint(64,0,1,131,0,0,0);
    draw({preview:true});
    const preview=rgb(128);
    draw({scale:.7});
    const ridge=rgb(128),ink=rgb(64),flat=rgb(8);
    const first=sizes.slice(),resizes=[];
    for(const [w,h] of [[1,1],[384,193],[259,131]]){
      source.width=w;source.height=h;
      paint(0,0,w,h,.12,.36,.24);
      draw({});
      resizes.push({w:output.width,h:output.height,pixel:rgb(0,0),live});
    }
    finish.dispose();
    finish.dispose();
    await device.queue.onSubmittedWorkDone();
    const validation=await device.popErrorScope();
    if(validation)errors.push(validation.message);
    device.destroy();
    return {adapter:adapter.info?.architecture,errors,day,night,snow,preview,ridge,ink,flat,first,resizes,live};
  });
  if(!result)return t.skip('WebGPU adapter unavailable');
  const {day,night,snow,preview,ridge,ink,flat,first,resizes,live}=result;
  t.diagnostic('WebGPU adapter '+result.adapter);
  assert.deepEqual(result.errors,[]);
  assert.ok(day.top[2]>105 && day.top[0]<5 && day.bottom[2]<32);
  assert.ok(day.core[0]>250 && day.core[2]<65);
  assert.ok(day.edge[0]>day.halo[0] && day.halo[0]>day.dark[0]);
  assert.ok(day.edge[0]>day.edge[1] && day.edge[1]>day.edge[2]);
  assert.ok(night.edge[0]>day.edge[0] && day.edge[0]>snow.edge[0]);
  assert.ok(ridge[0]>preview[0] && preview[0]>122);
  assert.deepEqual(ink,[0,0,0]);
  assert.equal(new Set(flat).size,1);
  assert.deepEqual(first,[[259,131],[65,33],[33,17],[17,9]]);
  assert.deepEqual(resizes.map(({w,h,live})=>[w,h,live]),[[1,1,4],[384,193,4],[259,131,4]]);
  for(const {pixel:[r,g,b]} of resizes)assert.ok(g>80 && g>b && b>r);
  assert.equal(live,0);
});
