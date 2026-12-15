'use strict';
const {test,assert,game}=require('./browser.cjs');

test('Commander keeps each Classic seed intact and adds eight reachable outer structures',async t=>{
  const p=await game(t);
  const reports=await p.evaluate(()=>{
    function run(mode){
      document.querySelector('input[value='+mode+']').checked=true;
      startGame();
      const footprint=({kind,x,z,hw,hd,h})=>[kind,x,z,hw,hd,h];
      const core=obstacles.filter(o=>!o.sector && o.kind!=='wall').map(footprint);
      const props=timberProps.map(({x,z,hw,hd})=>[x,z,hw,hd]);
      const sector=obstacles.filter(o=>o.sector);
      return {radius:ARENA,core,props,outer:sector.map(footprint),
        valid:sector.every(o=>o.block && o.alive &&
          Math.max(Math.abs(o.x)-o.hw,Math.abs(o.z)-o.hd)>CLASSIC_RADIUS &&
          Math.max(Math.abs(o.x)+o.hw,Math.abs(o.z)+o.hd)<=COMMANDER_RADIUS-10 &&
          !openPoint(o.x,o.z,1) &&
          [o.hw+3,-o.hw-3].every(dx=>openPoint(o.x+dx,o.z,1.5)))};
    }
    const results=[];
    for(const map of ['depot','yard','random']){
      document.querySelector('input[value='+map+']').checked=true;
      for(const seed of [42,0xffffffff]){
        state.seed=seed;
        const classic=run('classic'),expanded=run('commander');
        let clear=true;
        for(const side of [-78,78])for(let i=-78;i<=78;i++){
          if(!openPoint(side,i,2.4)||!openPoint(i,side,2.4))clear=false;
        }
        results.push({map,seed,classic,expanded,clear});
      }
    }
    state.seed=42;
    results.push(run('commander').outer);
    return results;
  });
  const replay=reports.pop();
  for(const {map,seed,classic,expanded,clear} of reports){
    const which=map+' seed '+seed;
    assert.equal(classic.radius,55,which);
    assert.equal(classic.outer.length,0,which);
    assert.equal(expanded.radius,82,which);
    assert.deepEqual(expanded.core,classic.core,which);
    assert.deepEqual(expanded.props,classic.props,which);
    assert.equal(expanded.outer.length,8,which);
    assert.ok(expanded.valid && clear,which);
  }
  const random=reports.filter(r=>r.map==='random');
  assert.deepEqual(replay,random[0].expanded.outer);
  assert.notDeepEqual(replay,random[1].expanded.outer);
});

test('the outer loop, loading pads and rail crossings use their painted surfaces',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    state.seed=42;
    document.querySelector('input[value=commander]').checked=true;
    function deploy(map){
      document.querySelector('input[value='+map+']').checked=true;
      startGame();
    }
    applyGraphics('medium','rain');
    deploy('depot');
    const texture=outerMap;
    const ring=[trailSurface(0,58),trailSurface(37,-67),trailSurface(67,30),
      trailSurface(-67,0),trailSurface(43,77)];
    deploy('yard');
    const crossing=[trailSurface(-63,-68),trailSurface(63,0),trailSurface(28,67),
      trailSurface(-63,45),trailSurface(-11,-76)];
    deploy('random');
    const pads=obstacles.filter(o=>o.sector).every(o=>isPaved(o.x+o.hw+1,o.z));
    const field=trailSurface(0,-67);
    deploy('depot');
    return {ring,crossing,pads,field,reused:outerMap===texture,restored:isPaved(0,-67)};
  });
  assert.deepEqual(result.ring,['pavement','pavement','pavement','pavement','mud']);
  assert.deepEqual(result.crossing,['pavement','pavement','pavement','mud','mud']);
  assert.equal(result.field,'mud');
  assert.ok(result.pads && result.reused && result.restored);
});

test('rain and snow reach distant corners and recenter when switching to Classic',async t=>{
  const p=await game(t,960);
  const result=await p.evaluate(()=>{
    applyGraphics('medium','rain');
    const count=streaks.drawRange.count;
    document.querySelector('input[value=commander]').checked=true;
    startGame();
    const corners=[];
    for(const x of [-64,64])for(const z of [-64,64]){
      camTarget.set(x,0,z);
      updateWeather(1/60);
      let near=0;
      for(let i=0;i<count*3;i+=6){
        if(drops[i]*Math.sign(x)>70 && drops[i+2]*Math.sign(z)>70)near++;
      }
      corners.push(near);
    }
    const same=count===streaks.drawRange.count;
    applyGraphics('medium','snow');
    renderView(camera);
    const center=snowfall.material.uniforms.weatherCenter.value;
    const snow=[center.x,center.y,trailSurface(63,72)];
    document.querySelector('input[value=classic]').checked=true;
    startGame();
    return {same,corners,snow,classic:[center.x,center.y,ARENA],error:renderer.getContext().getError()};
  });
  assert.ok(result.same && result.corners.every(n=>n>0));
  assert.deepEqual(result.snow,[22,22,'snow']);
  assert.deepEqual(result.classic,[0,0,55]);
  assert.equal(result.error,0);
});
