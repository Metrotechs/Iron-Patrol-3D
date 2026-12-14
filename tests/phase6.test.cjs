'use strict';
const {test,assert,game}=require('./browser.cjs');

test('menu player previews each arrangement and hands off to one adaptive score',async t=>{
  const p=await game(t);
  assert.equal(await p.evaluate(()=>AU.ctx),null);
  await p.click('#playTrack');
  await p.waitForFunction(()=>AU.ctx?.state==='running' && bins.some(n=>n>0));
  for(const section of ['menu','patrol','surge','boss']){
    assert.deepEqual(await p.evaluate(()=>[MUS.mode,MUS.section,state.mode,state.wave]),
      ['menu',section,'menu',0]);
    await p.click('#nextTrack');
  }
  await p.click('#prevTrack');
  assert.equal(await p.locator('#trackName').innerText(),'Foundry King');
  await p.click('#menuMute');
  assert.equal(await p.evaluate(()=>AU.master.gain.value),0);
  await p.click('#playTrack');
  await p.click('#playTrack');
  assert.equal(await p.evaluate(()=>AU.master.gain.value),0);
  await p.click('#menuMute');
  await p.locator('#menuVolume').press('ArrowLeft');
  await p.click('#playTrack');
  assert.deepEqual(await p.evaluate(()=>[MUS.mode,MUS.timer,MUS.bus]),['off',null,null]);
  await p.click('#playTrack');
  await p.click('#btnStart');
  await p.waitForFunction(()=>soundscape?.active);
  assert.deepEqual(await p.evaluate(()=>[MUS.mode,MUS.section,MUS.running,settings.music]),
    ['play','patrol',true,70]);
  await p.keyboard.press('p');
  assert.equal(await p.locator('#musicValue').innerText(),'70%');
  await p.locator('#engineLevel').press('Home');
  await p.locator('#ambienceLevel').press('End');
  assert.deepEqual(await p.evaluate(()=>[MUS.paused,MUS.timer,soundscape.active,AU.voices.size]),
    [true,null,false,0]);
  await p.reload();
  await p.click('#btnStart');
  assert.deepEqual(await p.evaluate(()=>mixChannels.map(k=>+AU[k].gain.value.toFixed(2))),[.7,1,0,1]);
});

test('combat, low armor, boss, perk, defeat and restart select the right music',async t=>{
  const p=await game(t);
  await p.click('#btnStart');
  const result=await p.evaluate(()=>{
    const phases=[];
    function downbeat(){
      MUS.nextT=AU.ctx.currentTime+.04;MUS.step=0;
      musicTick();
      phases.push(MUS.section);
    }
    const firstKit=MUS.kit,firstMotor=soundscape.motor;
    waveDelayT=0;
    const enemy=spawnEnemy(1,'standard',{x:2,z:4});
    downbeat();
    player.hp=22;downbeat();
    player.hp=100;
    for(let i=0;i<3;i++)spawnEnemy(2,'standard',{x:4+i*3,z:-5});
    downbeat();
    spawnEnemy(5,'elite',{x:-6,z:1});downbeat();
    startGame();clearWave();downbeat();
    offerPerk();
    const quiet=[MUS.paused,MUS.timer,AU.voices.size,soundscape.active];
    choosePerk('handling');
    const resumed=MUS.running && !MUS.paused && MUS.timer!==null;
    player.graceT=0;damagePlayer(200,enemy);gameOver();
    phases.push(MUS.mode);
    startGame();
    return {phases,quiet,resumed,fresh:[MUS.mode,MUS.section,AU.voices.size,
      MUS.kit===firstKit,soundscape.motor===firstMotor,AU.duck.gain.value]};
  });
  assert.deepEqual(result.phases,['patrol','surge','surge','boss','clear','defeat']);
  assert.deepEqual(result.quiet,[true,null,0,false]);
  assert.ok(result.resumed);
  assert.deepEqual(result.fresh,['play','patrol',0,true,true,1]);
});

test('stereo mix renders directional effects, attenuation, a bounded peak and true silence',async t=>{
  const p=await game(t);
  const result=await p.evaluate(async()=>{
    // Render actual samples through the entire output chain, including the
    // compressor. Test audio works even with the browser speaker output muted.
    const rate=44100,ctx=new OfflineAudioContext(2,rate*4,rate);
    window.AudioContext=function(){return ctx;};
    audioInit();
    playEffect('enemy',{x:-16,z:0});
    playEffect('enemy',{x:16,z:0,delay:.58});
    playEffect('enemy',{x:16,z:38,delay:1.16});
    for(let i=0;i<60;i++)playEffect('blast',{delay:1.76,priority:true});
    const voices=AU.voices.size;
    AU.master.gain.setValueAtTime(0,2.5);
    const rendered=await ctx.startRendering();
    function rms(ch,from,to){
      const data=rendered.getChannelData(ch);
      let energy=0;
      for(let i=Math.floor(from*rate);i<to*rate;i++)energy+=data[i]**2;
      return Math.sqrt(energy/((to-from)*rate));
    }
    const left=[rms(0,0,.5),rms(1,0,.5)];
    const right=[rms(0,.58,1.08),rms(1,.58,1.08)];
    let peak=0;
    for(const ch of [0,1])for(const v of rendered.getChannelData(ch))peak=Math.max(peak,Math.abs(v));
    return {left,right,peak,voices,far:rms(1,1.16,1.66),muted:rms(0,2.6,3.1)};
  });
  t.diagnostic(JSON.stringify(result));
  assert.ok(result.left[0]>result.left[1]*3 && result.right[1]>result.right[0]*3);
  assert.ok(result.far>0 && result.far<result.right[1]*.55);
  assert.ok(result.peak>.45 && result.peak<.95);
  assert.equal(result.voices,32);
  assert.ok(result.muted<.00001);
});

test('terrain, weather and arena changes reach the soundscape, then pause silences the mix',async t=>{
  const p=await game(t);
  const levels=await p.evaluate(async()=>{
    const ctx=new OfflineAudioContext(2,44100*3,44100);
    window.AudioContext=function(){return ctx;};
    audioInit();
    const s=soundscape;
    // Hold the simulation still while advancing only the Web Audio clock.
    const tick=()=>{
      state.mode='play';updateSoundscape(.03);state.mode='menu';
    };
    player.vel.z=6;tick();
    const before=ctx.suspend(.55);
    const wet=ctx.suspend(1.3);
    const after=ctx.suspend(2.1);
    const rendered=ctx.startRendering();
    await before;
    const dry=[s.steel.gain.value,s.gravel.gain.value,s.depot.gain.value];
    state.arena='random';graphics.weather='rain';s.delay=0;tick();
    const thunder=!!s.rumble;await ctx.resume();
    await wet;
    const rain=[s.steel.gain.value,s.mud.gain.value,s.rain.gain.value];
    state.arena='yard';graphics.weather='night';tick();await ctx.resume();
    await after;
    const yard=[s.yard.gain.value,s.rain.gain.value,!!s.rumble];
    clearSounds();await ctx.resume();
    const data=(await rendered).getChannelData(0);
    const rms=(a,b)=>Math.sqrt(data.slice(a,b).reduce((sum,v)=>sum+v*v,0)/(b-a));
    return {dry,rain,thunder,yard,moving:rms(9000,21000),quiet:rms(110250,130000)};
  });
  t.diagnostic(JSON.stringify(levels));
  assert.ok(levels.dry[0]>levels.dry[1] && levels.dry[2]>.01);
  assert.ok(levels.thunder && levels.rain[1]>levels.rain[0] && levels.rain[2]>.02);
  assert.ok(levels.yard[0]>.01 && levels.yard[1]<.002 && !levels.yard[2]);
  assert.ok(levels.moving>.01 && levels.quiet<.00001);
});

test('unavailable audio and legacy muted-effects settings preserve a playable run',async t=>{
  const p=await game(t);
  await p.evaluate(()=>writeSave('settings',{effects:0,music:45}));
  await p.reload();
  const data=await p.evaluate(()=>{
    window.AudioContext=class {constructor(){throw new Error('Unavailable');}};
    return [settings.music,settings.effects,settings.engine,settings.ambience];
  });
  assert.deepEqual(data,[45,0,0,0]);
  await p.click('#playTrack');
  assert.equal(await p.locator('#trackName').innerText(),'Audio unavailable');
  await p.click('#btnStart');
  await p.waitForFunction(()=>state.time>.1);
  assert.deepEqual(await p.evaluate(()=>[state.mode,AU.ctx,MUS.running]),['play',null,false]);
});
