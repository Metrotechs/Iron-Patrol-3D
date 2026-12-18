'use strict';
const {test,assert,game}=require('./browser.cjs');

async function stage(t,touch=false){
  const page=await game(t,768,432,touch);
  await page.evaluate(()=>{
    cancelAnimationFrame(pendingFrame);pendingFrame=null;queueFrame=()=>{};
    state.seed=42;Math.random=seededVisuals(701);startGame();
    window.aim=()=>{
      camera.position.set(3.5,2.5,6.8);camera.fov=53;
      camera.updateProjectionMatrix();camera.lookAt(0,1.2,-2);
    };
    window.readFrame=()=>{
      const gl=renderer.getContext();
      const image=new Uint8Array(canvas.width*canvas.height*4);
      renderView(camera);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,image);
      if(gl.getError())throw Error('WebGL error');
      return image;
    };
    aim();
  });
  return page;
}

test('Every field preserves highlight and shadow detail on the same close camera',async t=>{
  const p=await stage(t);
  const report=await p.evaluate(()=>{
    const rows=[];
    for(const arena of ['depot','yard','random',...Object.keys(battlefields.maps)]){
      resetRun(false,false,arena);
      applyGraphics('high',battlefields.maps[arena]?.sky || 'clear');
      aim();
      const pixels=readFrame(),histogram=new Uint32Array(256);
      for(let i=0;i<pixels.length;i+=4){
        histogram[Math.round(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])]++;
      }
      const length=pixels.length/4;
      function percentile(p){
        let sum=0;
        return histogram.findIndex(n=>(sum+=n)>=length*p);
      }
      rows.push({arena,low:percentile(.05),mid:percentile(.5),high:percentile(.95),
        clipped:(histogram[0]+histogram[255])/length});
    }
    return rows;
  });
  t.diagnostic(JSON.stringify(report));
  assert.equal(report.length,8);
  for(const r of report){
    assert.ok(r.mid>30 && r.mid<224 && r.high-r.low>44 && r.clipped<.025,JSON.stringify(r));
  }
});

test('The grade follows the live sky, loops smoothly and ignores flashes and camera position',async t=>{
  const p=await stage(t);
  const r=await p.evaluate(()=>{
    applyGraphics('high','cycle');
    const sample=t=>{
      state.time=t;updateWeather(0);return optics.palette().toArray();
    };
    const day=sample(0),night=sample(90),wrap=sample(cycleSeconds);
    const a=sample(58.99),b=sample(59.01);
    blastLight(0,0,15);camera.position.x+=5;renderView(camera);
    const after=optics.palette().toArray();
    return {day,night,wrap,a,b,after};
  });
  assert.deepEqual(r.day,r.wrap);
  assert.ok(r.night[0]>r.day[0]);
  assert.ok(r.a.every((n,i)=>Math.abs(n-r.b[i])<.001));
  assert.deepEqual(r.after,r.b);
});

test('Landscape direct sky fills only the horizon, skips overhead and restores lighting after a failed draw',async t=>{
  const p=await stage(t,true);
  const result=await p.evaluate(()=>{
    applyGraphics('medium','night');
    const before=[hemi.intensity,sun.intensity];
    const image=readFrame(),sky=scene.getObjectByName('Lightweight sky');
    const draw=renderer.render.bind(renderer);
    let draws=0,overhead,failed=false;
    renderer.render=(s,c)=>{draws++;sky.visible=false;draw(s,c);};
    const bare=readFrame();
    let upper=0,lower=0;
    for(let i=0;i<bare.length;i+=4){
      if(Math.abs(bare[i+2]-image[i+2])<4)continue;
      if(i>bare.length*.67)upper++;
      if(i<bare.length*.33)lower++;
    }
    camera.position.set(0,38,5);camera.lookAt(0,0,0);
    renderer.render=(s,c)=>{overhead=sky.visible;draw(s,c);};
    renderView(camera);
    aim();
    renderer.render=()=>{throw Error('interrupted');};
    try{renderView(camera);}catch(e){failed=e.message==='interrupted';}
    renderer.render=draw;
    return {before,after:[hemi.intensity,sun.intensity],draws,upper,lower,overhead,
      failed,hidden:!sky.visible,direct:!pipeline};
  });
  assert.deepEqual(result.before,result.after);
  assert.equal(result.draws,1);
  assert.ok(result.upper>1000 && !result.lower && !result.overhead && result.hidden &&
    result.direct && result.failed,JSON.stringify(result));
});

test('The overhead camera skips the HDR horizon and returns to full filtering near the tank',async t=>{
  const p=await stage(t);
  const r=await p.evaluate(()=>{
    applyGraphics('high','clear');
    if(!pipeline)return null;
    const sky=scene.getObjectByName('Distant sky'),rows=[];
    const draw=renderer.render.bind(renderer);
    renderer.render=(s,c)=>{
      if(s===scene)rows.push([sky.visible,sky.material.uniforms.compact.value]);
      draw(s,c);
    };
    try{
      readFrame();
      camera.position.set(0,38,5);camera.lookAt(0,0,0);readFrame();
      aim();readFrame();
    }finally{renderer.render=draw;}
    return rows;
  });
  if(!r)return t.skip('HDR unavailable');
  assert.deepEqual(r,[[true,false],[false,true],[true,false]]);
});

test('A phone uploads active rain only and switches between direct and HDR without stale sky draws',async t=>{
  const p=await stage(t,true);
  const r=await p.evaluate(()=>{
    const values=[];
    for(const quality of ['low','medium','high','ultra','medium']){
      applyGraphics(quality,'storm');updateWeather(.02);aim();
      const range=streaks.attributes.position.updateRange.count;
      let scenes=0,sky=false;
      const draw=renderer.render.bind(renderer);
      renderer.render=(s,c)=>{
        if(s===scene){scenes++;sky=scene.getObjectByName('Lightweight sky')?.visible;}
        draw(s,c);
      };
      try{readFrame();}finally{renderer.render=draw;}
      values.push([range===streaks.drawRange.count*3,scenes,sky===!pipeline,range]);
    }
    return values;
  });
  for(const row of r)assert.deepEqual(row.slice(0,3),[true,1,true]);
  assert.ok(r[0][3]<r[1][3] && r[1][3]<r[2][3] && r[2][3]<r[3][3]);
  assert.deepEqual(r[1],r[4]);
});
