'use strict';
const {test,assert,game}=require('./browser.cjs');

// Pixel comparisons use the same paused frame and real materials, with
// one input changed at a time. Test hooks live only in this page.
async function rig(t){
  const p=await game(t,960,540);
  const hdr=await p.evaluate(()=>{
    if(!supportsHDR)return false;
    state.seed=42;startGame();cancelAnimationFrame(pendingFrame);pendingFrame=null;
    setCameraMode('trackside');
    const gl=renderer.getContext(),render=renderer.render.bind(renderer);
    const shader={uniforms:{},fragmentShader:''};
    surfaceLight.armor(shader);
    const input=shader.uniforms;
    function place(weather='sunset',x=0,z=0,angle=-.42,dx=4.95,dy=2.55,dz=7.2,y=.74){
      applyGraphics('high',weather);
      player.pos.set(x,0,z);player.mesh.position.copy(player.pos);
      player.h=player.aimH=player.mesh.rotation.y=angle;
      player.turretMesh.rotation.y=-.18;
      state.time=weatherClock.value=2;updateWeather(0);
      camera.fov=45;camera.updateProjectionMatrix();
      camTarget.copy(player.pos);camera.position.set(x+dx,dy,z+dz);camera.lookAt(x,y,z);
    }
    function pixels(override){
      const bytes=new Uint8Array(canvas.width*canvas.height*4);
      renderer.render=(s,c)=>{
        const stage=s===scene?'world':renderer.getRenderTarget()?'bloom':'finish';
        const restore=override?.(stage,s.material?.uniforms);
        try{render(s,c);}finally{restore?.();}
      };
      try{
        renderView(camera);
        gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      }finally{renderer.render=render;}
      if(gl.getError())throw Error('WebGL error reading test frame');
      return bytes;
    }
    function difference(a,b,cutoff=3,center=false){
      let count=0;
      for(let i=0;i<a.length;i+=4){
        const x=i/4%canvas.width,y=(i/4-x)/canvas.width;
        if(center && (Math.abs(x/canvas.width-.5)>.14 || Math.abs(y/canvas.height-.47)>.13))continue;
        if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>=cutoff)count++;
      }
      return count;
    }
    function toggle(stage,name,value){
      return (pass,u)=>{
        if(pass!==stage)return;
        const prev=u[name].value;
        u[name].value=value;
        return ()=>{u[name].value=prev;};
      };
    }
    window.lightTest={place,pixels,input,difference,toggle};
    return true;
  });
  if(!hdr){t.skip('No floating-point WebGL target');return;}
  return p;
}

test('local bounce is baked from fixed cover, reused across arenas and independent of units',async t=>{
  const p=await rig(t);if(!p)return;
  const result=await p.evaluate(()=>{
    const {input,place,pixels,difference}=lightTest;
    place('clear');
    const field=input.bounced.value;
    const data=field.image.data,first=data.slice(),version=field.version;
    let shade=255,open=0;
    for(let i=3;i<data.length;i+=4){shade=Math.min(shade,data[i]);open=Math.max(open,data[i]);}
    const lit=pixels();
    const black=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);
    black.needsUpdate=true;
    input.bounced.value=black;
    const unlit=pixels();
    input.bounced.value=field;black.dispose();
    player.pos.set(2,0,3);player.mesh.position.copy(player.pos);
    spawnEnemy(3,'standard',{x:4,z:-6});
    enemies[0].mesh.visible=false;
    renderView(camera);
    const fixed=field.version===version && first.every((v,i)=>v===data[i]);
    state.arena='yard';resetWorld();
    return {fixed,shade,open,rebuilt:field===input.bounced.value && field.version>version &&
      first.some((v,i)=>v!==data[i]),tank:difference(lit,unlit,3,true)};
  });
  t.diagnostic(JSON.stringify(result));
  assert.ok(result.fixed && result.rebuilt && result.shade<150 && result.open===255,JSON.stringify(result));
  assert.ok(result.tank>1000,JSON.stringify(result));
});

test('armor reflects nearby cover, the moving railway and visible scene detail without an extra view',async t=>{
  const p=await rig(t);if(!p)return;
  const result=await p.evaluate(()=>{
    const {input,place,pixels,difference,toggle}=lightTest;
    place('storm',0,-5,-.58,4.6,2.1,7.2,.85);
    let views=0;
    const a=pixels(pass=>{if(pass==='world')views++;});
    const off=pixels(toggle('finish','vehicleImage',0));
    const noCover=pixels(pass=>{
      if(pass==='world')for(const tint of input.reflectPaint.value)tint.w=0;
    });
    // Look inland. The nearest train can only reach the tank through
    // the reflected world rays, never through on-screen train pixels.
    place('clear',-5,-48,Math.PI,-2.4,2.43,-4.3,.68);
    const b=pixels(),rail=input.railImage.value.toArray();
    const noRail=pixels(pass=>{
      if(pass==='world')input.railImage.value.set(800,800,rail[2]);
    });
    weatherClock.value+=1;
    renderView(camera);
    const follows=input.railImage.value.x===freightLine.east.position.x && input.railImage.value.x!==rail[0];
    camera.position.y=40;
    let weight;
    pixels((stage,u)=>{if(stage==='finish')weight=u.vehicleImage.value;});
    return {views,weight,tier:input.surfaceTier.value,detail:difference(a,off,3,true),
      cover:difference(a,noCover,3,true),train:difference(b,noRail,2,true),follows};
  });
  t.diagnostic(JSON.stringify(result));
  assert.deepEqual([result.views,result.weight,result.tier,result.follows],[1,0,1,true]);
  assert.ok(result.detail>20 && result.cover>20 && result.train>20,JSON.stringify(result));
});

test('sunlit air uses the current shadow depth and stops at foreground surfaces',async t=>{
  const p=await rig(t);if(!p)return;
  const result=await p.evaluate(()=>{
    const {place,pixels,difference}=lightTest;
    place('sunset',0,-12,.4,2.6,1.47,7.8,1.6);
    const block=new THREE.DataTexture(new Uint8Array(4),1,1);
    const clear=new THREE.DataTexture(new Uint8Array(4).fill(255),1,1);
    block.needsUpdate=clear.needsUpdate=true;
    const replace=texture=>(stage,u)=>{
      if(stage!=='bloom')return;
      const original=u.beamDepth;
      if(original.value!==sun.shadow.map.texture)throw Error('Stale sun texture');
      u.beamDepth={value:texture};
      return ()=>{u.beamDepth=original;};
    };
    const a=pixels(),dark=pixels(replace(block)),bright=pixels(replace(clear)),same=pixels();
    block.dispose();clear.dispose();
    let foreground=0,shadow=0,light=0;
    for(let i=0;i<a.length;i+=4){
      if(a[i]>dark[i]+2)light++;
      if(a[i]<bright[i]-2)shadow++;
      if(i<a.length/6 && Math.abs(bright[i]-dark[i])>=4)foreground++;
    }
    return {light,shadow,foreground,unstable:difference(a,same,1)};
  });
  t.diagnostic(JSON.stringify(result));
  assert.ok(result.shadow>100 && result.light>500,JSON.stringify(result));
  assert.deepEqual([result.foreground,result.unstable],[0,0]);
});

test('sunlight reaches damaged engines and pooled smoke cannot light a reused flash',async t=>{
  const p=await rig(t);if(!p)return;
  const result=await p.evaluate(()=>{
    const {place,pixels,difference}=lightTest;
    place('sunset',0,-12,.4,2.6,1.47,7.8,1.6);
    player.hp=.15*player.maxHp;
    const smoke=scene.getObjectByName('Engine smoke');
    const power=volumeLight.uniforms.beamPower;
    const lit=pixels();
    const unlit=pixels(stage=>{
      if(stage!=='world')return;
      const old=power.value;power.value=0;
      return ()=>{power.value=old;};
    });
    const puffs=smoke.count;
    burst(0,-12,1,0x444444,1,.3,'smoke');
    const puff=particles.at(-1).s;
    const vapor=puff.material.userData.vapor.value;
    clearEffects();muzzleFlash(0,-11,0,1);
    const flash=particles.at(-1).s;
    const reused=puff===flash && !flash.material.userData.vapor.value &&
      flash.material.map===glowTex && flash.material.blending===THREE.AdditiveBlending;
    renderView(camera);
    applyGraphics('medium','sunset');renderView(camera);
    return {puffs,changed:difference(lit,unlit,4),vapor,reused,medium:power.value,
      error:renderer.getContext().getError()};
  });
  t.diagnostic(JSON.stringify(result));
  assert.ok(result.puffs>0 && result.changed>150,JSON.stringify(result));
  assert.deepEqual([result.vapor,result.reused,result.medium,result.error],[1,true,0,0]);
});

test('edge filtering reduces high-frequency stair steps while retaining texture and stencil contrast',async t=>{
  const p=await rig(t);if(!p)return;
  const result=await p.evaluate(()=>{
    const {place,pixels,toggle,difference}=lightTest;
    place('clear',-1.3,1.2,-.33,3.2,1.6,3.35,.77);
    function energy(bytes){
      // Large isolated steps carry disproportionately high energy. Total
      // variation also counts gentle texture and catches excessive blur.
      const row=canvas.width*4;
      let fine=0,total=0;
      for(let i=row;i<bytes.length-row;i+=4){
        if(i%row===0 || i%row===row-4)continue;
        const x=bytes[i-4]-bytes[i],y=bytes[i-row]-bytes[i];
        fine+=x*x+y*y;
        total+=Math.abs(x)+Math.abs(y);
      }
      return {fine,total};
    }
    const normal=pixels(),raw=pixels(toggle('finish','edgeResolve',0));
    const a=energy(normal),b=energy(raw);
    return {fine:a.fine/b.fine,detail:a.total/b.total,changed:difference(raw,normal)};
  });
  t.diagnostic(JSON.stringify(result));
  assert.ok(result.fine<.96 && result.detail>.68 && result.changed>1000,JSON.stringify(result));
});

test('a subpixel pan stays closer to a supersampled reference with fewer sharp changes',async t=>{
  const p=await rig(t);if(!p)return;
  const result=await p.evaluate(()=>{
    const {place,pixels,toggle}=lightTest;
    place('clear',-1.3,1.2,-.33,3.2,1.6,3.35,.77);
    const {width,height}=canvas;
    const raw=toggle('finish','edgeResolve',0);
    function capture(x,y,resolve=false){
      camera.setViewOffset(width,height,x,y,width,height);
      const bytes=pixels(resolve?undefined:raw);
      const luma=new Float32Array(width*height);
      for(let i=0,j=0;i<bytes.length;i+=4,j++){
        luma[j]=.2126*bytes[i]+.7152*bytes[i+1]+.0722*bytes[i+2];
      }
      return luma;
    }
    // Average 16 unfiltered renders across one pixel's footprint.
    const reference=new Float32Array(width*height);
    for(let x=0;x<4;x++)for(let y=0;y<4;y++){
      const v=capture((x-1.5)/4,(y-1.5)/4);
      for(let j=0;j<v.length;j++)reference[j]+=v[j]/16;
    }
    function measure(resolve){
      const start=capture(0,0,resolve);
      let error=0,change=0,turn=0,peaks=0;
      for(let j=0;j<start.length;j++)error+=(start[j]-reference[j])**2;
      // Move one pixel along each axis. Count large luma jumps and
      // variation between consecutive changes, including small reversals.
      for(const horizontal of [true,false]){
        let last=start,previous;
        for(let step=1;step<=8;step++){
          const frame=capture(horizontal?step/8:0,horizontal?0:step/8,resolve);
          for(let j=0;j<frame.length;j++){
            const d=frame[j]-last[j];
            change+=d*d;
            if(Math.abs(d)>40)peaks++;
            if(previous)turn+=Math.abs(d-(last[j]-previous[j]));
          }
          previous=last;last=frame;
        }
      }
      return {error,change,turn,peaks};
    }
    const base=measure(false),aa=measure(true);
    return {error:aa.error/base.error,rms:Math.sqrt(aa.change/base.change),
      turn:aa.turn/base.turn,peaks:[base.peaks,aa.peaks]};
  });
  t.diagnostic(JSON.stringify(result));
  assert.ok(result.error<.85 && result.rms<.88 && result.turn<1,JSON.stringify(result));
  assert.ok(result.peaks[1]<result.peaks[0]*.7,JSON.stringify(result));
});

test('directional shadow edges broaden with blocker height and stay fixed through sub-texel camera pans',async t=>{
  const p=await rig(t);if(!p)return;
  const result=await p.evaluate(()=>{
    lightTest.place('clear');
    camTarget.set(0,0,0);renderView(camera);
    const original=sun.shadow.matrix.clone(),step=2*sun.shadow.camera.right/sun.shadow.mapSize.x;
    camTarget.x=step*.19;camTarget.z=step*.11;
    renderView(camera);
    const stable=sun.shadow.matrix.equals(original);
    // Isolate two equal-size blockers over the actual ground shadow shader.
    // Both cast shadows but are invisible to the overhead inspection camera.
    const sample=new THREE.Scene(),eye=new THREE.OrthographicCamera(-8,8,4.5,-4.5,.1,80);
    eye.position.set(0,20,0);eye.up.set(0,0,-1);eye.lookAt(0,0,0);
    const key=new THREE.DirectionalLight(0xffffff,2);
    key.castShadow=true;
    key.position.set(0,37,.01);
    key.shadow.mapSize.setScalar(512);
    Object.assign(key.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:1,far:90});
    key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.0002;
    sample.add(key,key.target);
    const mat=new THREE.MeshStandardMaterial({color:0xffffff});
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader='const vec2 skyXZ=vec2(0.);\n'+shader.fragmentShader;
      surfaceLight.terrain(shader);
    };
    const receiver=new THREE.Mesh(new THREE.PlaneGeometry(19,10),mat);
    receiver.rotation.x=-Math.PI/2;receiver.receiveShadow=true;sample.add(receiver);
    for(const side of [-1,1]){
      const part=new THREE.Mesh(new THREE.BoxGeometry(2,.1,2),
        new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}));
      part.position.set(side*3,side<0?.22:7,0);
      part.castShadow=true;sample.add(part);
    }
    sunSpread.value=89*.02*512/20;
    renderer.render(sample,eye);
    const gl=renderer.getContext(),w=canvas.width;
    const row=new Uint8Array(w*4);
    gl.readPixels(0,canvas.height/2,w,1,gl.RGBA,gl.UNSIGNED_BYTE,row);
    const widths=[0,0];
    const low=row[Math.round(w*5/16)*4],high=row[w*2];
    for(let x=0;x<w;x++){
      const intensity=(row[4*x]-low)/(high-low);
      if(intensity>.08 && intensity<.92)widths[Number(x>=w/2)]++;
    }
    return {widths,low,high,stable,error:gl.getError()};
  });
  t.diagnostic(JSON.stringify(result));
  assert.ok(result.stable && !result.error && result.high>result.low+120,JSON.stringify(result));
  assert.ok(result.widths[0]>0 && result.widths[1]>result.widths[0]*1.5,JSON.stringify(result));
});

test('Ultra uses supported color and depth coverage together and releases it on downgrade',async t=>{
  const p=await rig(t);if(!p)return;
  const result=await p.evaluate(()=>{
    const {place,pixels}=lightTest;
    place();
    const gl=renderer.getContext(),counts=type=>gl.getInternalformatParameter(gl.RENDERBUFFER,type,gl.SAMPLES);
    const expected=[4,2].find(n=>counts(gl.RGBA16F).includes(n) && counts(gl.DEPTH_COMPONENT24).includes(n))||0;
    const samples=[],textures=[];
    for(let i=0;i<3;i++){
      for(const quality of ['high','ultra','high']){
        applyGraphics(quality,'sunset');
        pixels(stage=>{if(stage==='world')samples.push(renderer.getRenderTarget().samples);});
      }
      textures.push(renderer.info.memory.textures);
    }
    return {samples,expected,textures};
  });
  t.diagnostic(JSON.stringify(result));
  assert.deepEqual(result.samples,[0,result.expected,0,0,result.expected,0,0,result.expected,0]);
  assert.equal(new Set(result.textures).size,1);
});

test('touch play avoids extra sample storage and overhead or command views suppress local traces',async t=>{
  const p=await game(t,844,390,true);
  const result=await p.evaluate(()=>{
    state.seed=42;startGame();
    const modes=[touchMode,graphics.quality,!!pipeline];
    applyGraphics('ultra','sunset');
    camera.position.set(2,2,6);camera.lookAt(0,1,0);
    const render=renderer.render.bind(renderer),frames=[];
    renderer.render=(s,c)=>{
      if(s===scene)frames.push([renderer.getRenderTarget()?.samples||0]);
      const u=s.material?.uniforms;
      if(!renderer.getRenderTarget() && u?.vehicleImage)frames.at(-1).push(u.vehicleImage.value,u.beamPower.value);
      render(s,c);
    };
    try{
      renderView(camera);
      squad.command=true;renderView(camera);squad.command=false;
      camera.position.set(0,40,17);camera.lookAt(0,0,0);renderView(camera);
    }finally{renderer.render=render;}
    return {modes,frames,hdr:supportsHDR,error:renderer.getContext().getError()};
  });
  t.diagnostic(JSON.stringify(result));
  assert.deepEqual(result.modes,[true,'medium',false]);
  assert.deepEqual(result.frames,result.hdr?[[0,1,1],[0,0,0],[0,0,0]]:[[0],[0],[0]]);
  assert.equal(result.error,0);
});

test('Ultra falls back to edge filtering when HDR color and depth have no common sample count',async t=>{
  const p=await game(t,800,450);
  await p.addInitScript(()=>{
    const prototype=WebGL2RenderingContext.prototype;
    const get=prototype.getInternalformatParameter;
    prototype.getInternalformatParameter=function(kind,format,name){
      if(kind===this.RENDERBUFFER && name===this.SAMPLES){
        if(format===this.RGBA16F)return new Int32Array([2]);
        if(format===this.DEPTH_COMPONENT24)return new Int32Array([4]);
      }
      return get.call(this,kind,format,name);
    };
  });
  await p.reload();await p.waitForFunction(()=>window.__api);
  const result=await p.evaluate(()=>{
    if(!supportsHDR)return null;
    applyGraphics('ultra','sunset');startGame();
    let samples,resolve;
    const draw=renderer.render.bind(renderer);
    renderer.render=(s,c)=>{
      if(s===scene)samples=renderer.getRenderTarget().samples;
      if(!renderer.getRenderTarget())resolve=s.material.uniforms.edgeResolve.value;
      draw(s,c);
    };
    try{renderView(camera);}finally{renderer.render=draw;}
    return [samples,resolve,renderer.getContext().getError()];
  });
  if(!result)return t.skip('No floating-point WebGL target');
  assert.deepEqual(result,[0,1,0]);
});

test('workshop paint uses its studio light rig across weather and camera changes',async t=>{
  const p=await game(t,960,540);
  const result=await p.evaluate(()=>{
    const card=document.createElement('canvas'),id=blueprintId('scout','sprint','beacon');
    function show(){
      designArt.show(card,id);
      const rgba=card.getContext('2d').getImageData(0,0,card.width,card.height).data;
      designArt.hide();
      return rgba;
    }
    applyGraphics('high','clear');drawMenu();
    const a=show();
    state.seed=42;startGame();applyGraphics('high','storm');
    camera.position.set(3,2,6);camera.lookAt(0,1,0);
    weatherClock.value=42;
    renderView(camera);
    const before=headlightGlow.opacity,b=show();
    let changed=0;
    for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>2)changed++;
    return [changed,headlightGlow.opacity===before,renderer.getContext().getError()];
  });
  assert.deepEqual(result,[0,true,0]);
});
