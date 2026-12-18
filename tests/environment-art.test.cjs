'use strict';
const {test,assert,game}=require('./browser.cjs');

test('Blackwater waves animate on touch, freeze with reduced motion and follow the arena size',async t=>{
  const p=await game(t,720,360,true);
  const result=await p.evaluate(()=>{
    resetRun(false,false,'port');
    applyGraphics('medium','clear');
    camera.position.set(52,5,-8);camera.lookAt(66,0,-10);
    const sea=scene.getObjectByName('Blackwater tide'),gl=renderer.getContext();
    function sample(time){
      weatherClock.value=time;renderView(camera);
      const pixels=new Uint8Array(160*64*4);
      gl.readPixels(canvas.width/2-80,canvas.height/2-32,160,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    }
    function changes(a,b){
      let n=0;
      for(let i=1;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>3)n++;
      return n;
    }
    settings.reducedShake=false;
    const moving=changes(sample(.5),sample(2));
    settings.reducedShake=true;
    const still=changes(sample(4),sample(5));
    const fixed=sea.material.uniforms.time.value;
    resetRun(true,false,'port');renderView(camera);
    const next=scene.getObjectByName('Blackwater tide');
    return [moving>300,still<10,fixed,sea.parent===null,next.material.uniforms.radius.value,gl.getError()];
  });
  assert.deepEqual(result,[true,true,3,true,82,0]);
});

test('Precast panels keep their scale and plants change detail in place across graphics presets',async t=>{
  const p=await game(t,800,450);
  const checks=await p.evaluate(()=>{
    const results=[];
    for(const commander of [false,true]){
      resetRun(commander,false,'random');
      const barriers=worldGroup.children.filter(m=>m.name==='Precast barrier');
      const wrapped=capMap.wrapS===THREE.RepeatWrapping && capMap.wrapT===THREE.RepeatWrapping;
      const scaled=barriers.every(({geometry:g})=>{
        const {uv,normal}=g.attributes;
        for(let i=0;i<uv.count;i++){
          const w=Math.abs(normal.getX(i))>.5?g.parameters.depth:g.parameters.width;
          if(uv.getX(i)>0 && Math.abs(uv.getX(i)*6-w)>.001)return false;
        }
        return true;
      });
      const layers=['Meadow grass','Scrub and tree crowns'].map(n=>scene.getObjectByName(n));
      const footprint=()=>JSON.stringify(obstacles.map(o=>[o.x,o.z,o.hw,o.hd,o.h]));
      const before=footprint();
      camera.position.set(0,5,10);camera.lookAt(0,0,0);
      for(const quality of ['low','high','medium','ultra']){
        applyGraphics(quality,'rain');renderView(camera);
        for(const layer of layers){
          const geo=layer.geometry;
          if(layer!==scene.getObjectByName(layer.name) ||
             (geo.drawRange.count<geo.attributes.position.count)!==(quality==='low'))throw Error(layer.name);
        }
      }
      for(const height of [30,5]){
        camera.position.y=height;renderView(camera);
        if(!layers.every(({geometry:g})=>(g.drawRange.count===g.userData.core)===(height>18)))
          throw Error('Plant detail did not follow zoom');
      }
      results.push([barriers.length,wrapped,scaled,before===footprint(),renderer.getContext().getError()]);
    }
    return results;
  });
  assert.deepEqual(checks,Array(2).fill([4,true,true,true,0]));
});

test('The HDR horizon uses a single repeatable profile and releases it on direct rendering',async t=>{
  const p=await game(t,720,360);
  const result=await p.evaluate(()=>{
    if(!supportsHDR)return null;
    applyGraphics('high','clear');
    const sky=scene.getObjectByName('Distant sky'),u=sky.material.uniforms;
    let releases=0;
    const peaks=u.peaks.value,rows=[];
    peaks.addEventListener('dispose',()=>releases++);
    for(const arena of ['canyon','arctic','depot']){
      resetRun(false,false,arena);applyGraphics('high','clear');renderView(camera);
      rows.push([u.peaks.value===peaks,u.desert.value,u.snowLine.value,renderer.getContext().getError()]);
    }
    applyGraphics('low','clear');applyGraphics('high','clear');
    const next=scene.getObjectByName('Distant sky').material.uniforms.peaks.value;
    return [rows,releases,peaks.image.data.every((v,i)=>v===next.image.data[i]),next.wrapS===THREE.RepeatWrapping];
  });
  if(result===null)return t.skip('HDR unavailable');
  assert.deepEqual(result,[[[true,1,0,0],[true,0,1,0],[true,0,0,0]],1,true,true]);
});
