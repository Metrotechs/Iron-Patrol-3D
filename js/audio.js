'use strict';
// One shared graph per tab. The four faders precede the master mute and limiter.
const AU={
  ctx:null,master:null,output:null,duck:null,music:null,effects:null,engine:null,ambience:null,
  muted:false,duckUntil:0,duckFloor:1,voices:new Set(),last:new Map(),samples:null
};
// A private stream keeps audio variation independent from game randomness.
const audioRandom=seededVisuals(4291);
function applyLevels(){
  if(!AU.ctx)return;
  for(const name of mixChannels) AU[name].gain.value=settings[name]/100;
}
function audioInit(){
  if(AU.ctx)return;
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)return;
  try{
    const ctx=AU.ctx=new C();
    AU.master=ctx.createGain();
    AU.master.gain.value=AU.muted?0:.5;
    const comp=ctx.createDynamicsCompressor();
    comp.threshold.value=-13;comp.knee.value=9;comp.ratio.value=4;
    comp.attack.value=.004;comp.release.value=.18;
    // Keep quiet samples linear. Round off peaks from simultaneous blasts.
    const ceiling=AU.output=ctx.createWaveShaper();
    ceiling.curve=Float32Array.from({length:2049},(_,i)=>{
      const x=i/1024-1;
      return Math.abs(x)<=.72?x:Math.sign(x)*(.72+.22*Math.tanh((Math.abs(x)-.72)/.22));
    });
    AU.master.connect(comp).connect(ceiling).connect(ctx.destination);
    for(const name of mixChannels){
      AU[name]=ctx.createGain();
      AU[name].connect(AU.master);
    }
    AU.duck=ctx.createGain();
    AU.duck.connect(AU.music);
    applyLevels();
    AU.samples=buildEffects(ctx);
    initSoundscape();
  }catch(error){
    // A denied or unavailable audio device must never block deployment.
    console.warn('Audio unavailable',error);
    AU.ctx?.close().catch(()=>{});
    AU.ctx=null;
    AU.master=null;
  }
}
function unlockAudio(){
  audioInit();
  if(AU.ctx?.state==='suspended' || AU.ctx?.state==='interrupted')AU.ctx.resume().catch(()=>{});
  return !!AU.ctx;
}
function duckScore(amount,hold){
  const t=AU.ctx.currentTime,g=AU.duck.gain;

  // Repeated softer hits leave an active boss duck alone.
  if(t<AU.duckUntil && amount>AU.duckFloor)return;
  const current=g.value;
  AU.duckFloor=amount;
  AU.duckUntil=Math.max(t+hold,AU.duckUntil);
  if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t);
  else{
    g.cancelScheduledValues(t);
    g.setValueAtTime(current,t);
  }
  g.linearRampToValueAtTime(Math.min(current,amount),t+.023);
  g.setTargetAtTime(1,AU.duckUntil,.125);
}
function fadeEffect(voice){
  if(!AU.voices.has(voice))return;
  const t=AU.ctx.currentTime;
  voice.level.gain.setTargetAtTime(0,t,.004);
  voice.src.stop(t+.024);
}
function clearSounds(){
  if(!AU.ctx)return;
  const t=AU.ctx.currentTime;
  for(const voice of AU.voices)fadeEffect(voice);
  AU.voices.clear();
  AU.last.clear();
  AU.duck.gain.cancelScheduledValues(t);
  AU.duck.gain.value=1;
  AU.duckUntil=0;AU.duckFloor=1;
  silenceSoundscape();
}

// Bake the transients, resonances and tails once. Runtime cost per effect is
// one sample player and its spatial mix, independent of the number of layers.
function buildEffects(ctx){
  const rate=Math.min(44100,ctx.sampleRate),bank={};
  const rand=seededVisuals(743);
  let data;
  function sample(name,duration){
    bank[name]=ctx.createBuffer(1,Math.ceil(duration*rate),rate);
    data=bank[name].getChannelData(0);
  }
  function tone(start,duration,from,to,amp,decay=5,attack=.0015){
    const end=Math.min(data.length,(start+duration)*rate);
    let phase=0;
    for(let i=Math.ceil(start*rate);i<end;i++){
      const t=i/rate-start,u=t/duration;
      phase+=TAU*(to+(from-to)*Math.exp(-7*u))/rate;
      const env=Math.min(1,t/attack,(duration-t)*150)*Math.exp(-decay*u);
      data[i]+=Math.sin(phase)*amp*env;
    }
  }
  function air(start,duration,low,high,amp,decay=5){
    const end=Math.min(data.length,(start+duration)*rate);
    const a=1-Math.exp(-TAU*low/rate),b=1-Math.exp(-TAU*high/rate);
    let l=0,h=0;
    for(let i=Math.ceil(start*rate);i<end;i++){
      const t=i/rate-start,r=rand()*2-1;
      l+=a*(r-l);h+=b*(r-h);
      data[i]+=(h-l)*amp*Math.min(1,t*1800,(duration-t)*150)*Math.exp(-decay*t/duration);
    }
  }
  function clang(at,pitch,level){
    air(at,.048,920,7400,.4*level);
    for(const [k,d,v] of [[1,.18,.23],[1.54,.15,.13],[2.87,.083,.11],[4.19,.06,.06]]){
      tone(at,d,pitch*k*1.035,pitch*k,level*v);
    }
  }
  sample('drive',.58);
  air(0,.09,950,8000,.95);air(.004,.36,100,1950,1.48);
  tone(.003,.31,212,52,.85);tone(.008,.19,349,94,.32);
  air(.062,.51,55,690,1.25);clang(.128,385,.58);clang(.206,296,.32);
  sample('enemy',.43);
  air(0,.22,410,4900,.93);tone(0,.25,271,83,.62);
  air(.035,.39,100,1250,1.13);clang(.08,640,.44);
  sample('burst',.109);
  air(0,.072,780,8000,.54);tone(0,.076,390,114,.4);clang(.028,645,.29);
  sample('lob',.56);
  tone(0,.38,158,46,.76);air(.003,.29,105,2300,1.28);
  tone(.04,.48,374,930,.18,3,.052);
  sample('blast',1.7);
  air(0,.17,200,6400,1.1);air(.012,.72,32,1640,2.03);
  tone(.005,.73,138,35,.84);tone(.09,1.34,67,32,.29);
  air(.13,1.56,42,408,1.89);
  for(let i=0;i<14;i++){
    const t=.08+rand()**2*.87;
    clang(t,280+rand()*1250,(1-t)*(.08+.39*rand()));
  }
  sample('bossBlast',2.05);
  air(0,.23,155,6100,1.35);air(.009,1.14,30,1160,2.21);
  tone(.004,.59,151,48,.92,3.3);tone(.032,1.56,78,34,.55,2.8);
  air(.18,1.82,37,422,1.69);
  clang(.12,277,.68);clang(.235,202,.52);clang(.34,542,.37);
  sample('skip',.33);
  clang(0,855,.71);tone(.013,.294,2430,692,.134);
  sample('thud',.22);
  air(0,.19,220,3700,.91);tone(.002,.18,270,104,.56);
  sample('strike',.56);
  clang(0,377,1.35);clang(.047,553,.67);
  tone(0,.42,198,56,.66);air(.03,.5,90,980,1.18);
  sample('warning',1.2);
  for(let i=0;i<4;i++){
    const t=[0,.4,.73,.99][i];
    const pitch=[294,349,440,554][i];
    tone(t,.205,pitch*.96,pitch,.27,2.2,.009);
    tone(t,.198,pitch*2,pitch*2.01,.12,3,.009);
    clang(t,pitch*1.5,.34);
  }
  sample('pickup',.63);
  for(const [i,n] of [587,880,1175].entries()){
    tone(i*.064,.47,n,n,.27,5,.005);
    tone(i*.064,.21,n*2.01,n*2,.085);
  }
  sample('wave',.8);
  for(const [i,n] of [147,220,294].entries()){
    tone(i*.095,.59,n*.975,n,.22,4,.018);
    tone(i*.095,.32,n*2,n*2,.09);
  }
  sample('unlock',.73);
  clang(0,460,.68);clang(.074,750,.47);
  for(const [i,n] of [294,440,587,880].entries())tone(.09+i*.058,.42,n*.98,n,.23,4,.003);
  sample('rotors',.4);
  for(let i=0;i<6;i++){
    const t=i*.064;
    tone(t,.078,105,45,.32,3);air(t,.066,120,830,.29,3);
  }
  sample('rocket',.62);
  tone(0,.44,310,54,.25,3);air(0,.6,160,5400,.7,4);
  return bank;
}

function spatialMix(x,z){
  const dx=x-player.pos.x,dz=z-player.pos.z;
  let rx=Math.cos(cameraRig.yaw),rz=-Math.sin(cameraRig.yaw);
  if(squad.command){
    const m=camera.matrixWorld.elements,length=Math.hypot(m[0],m[2]);
    if(length){rx=m[0]/length;rz=m[2]/length;}
  }
  const distance=Math.hypot(dx,dz);
  const spread=19+.17*Math.max(0,distance-19);
  const air=clamp((distance-8)/44,0,1);
  return {pan:clamp((dx*rx+dz*rz)/spread,-.93,.93),
    level:1/(1+distance*distance/430),cutoff:13000/(1+11*air*air),
    flight:Math.min(.14,Math.max(0,distance-7)/343)};
}
function playEffect(name,{x,z,rate=1,volume=1,pan=0,delay=0,cooldown=0,priority=false,travel=false}={}){
  if(!AU.ctx||AU.muted||!settings.effects||state.paused)return;
  const ctx=AU.ctx,now=ctx.currentTime;
  if(cooldown && now-(AU.last.get(name)??-1)<cooldown)return;
  let mix=null;
  if(Number.isFinite(x) && Number.isFinite(z)){
    mix=spatialMix(x,z);
    pan=mix.pan;volume*=mix.level;
    if(travel)delay+=mix.flight;
  }
  if(volume<.038)return;
  // Reserve the last voices for damage warnings, rewards and explosions.
  if(AU.voices.size>=(priority?32:24))return;
  AU.last.set(name,now);
  const src=ctx.createBufferSource(),level=ctx.createGain();
  src.buffer=AU.samples[name];
  src.playbackRate.value=rate;
  level.gain.value=volume;
  src.connect(level);
  let output=level,filter=null,stereo=null;
  if(mix && mix.cutoff<12000 && ctx.createBiquadFilter){
    filter=ctx.createBiquadFilter();
    filter.type='lowpass';filter.frequency.value=mix.cutoff;
    filter.Q.value=.5;
    output.connect(filter);output=filter;
  }
  if(ctx.createStereoPanner){
    stereo=ctx.createStereoPanner();
    stereo.pan.value=pan;
    output.connect(stereo);output=stereo;
  }
  output.connect(AU.effects);
  const voice={src,level};
  src.onended=()=>{
    AU.voices.delete(voice);
    src.disconnect();level.disconnect();filter?.disconnect();stereo?.disconnect();
  };
  AU.voices.add(voice);
  src.start(now+delay);
  return voice;
}
function sfxShoot(){
  const has=id=>state.loadout.includes(id);
  const wide=has('quad'),double=wide||has('twin');
  const rate=(has('heavy')?.78:1)*(has('over')?1.08:1)*(.974+audioRandom()*.052);
  playEffect('drive',{rate,volume:double?.66:.82,pan:double?-.22:0});
  if(double)playEffect('drive',{rate:rate*.94,volume:.52,delay:.023,pan:.28});
  if(wide)playEffect('enemy',{rate:.72,volume:.44,delay:.055});
  if(has('side'))for(const pan of [-.75,.75])playEffect('burst',{pan,rate:.77,volume:.53,delay:.012});
  if(has('pierce'))playEffect('skip',{volume:.24,rate:1.17+state.apTier*.067,delay:.042});
}
function sfxEShoot(e){
  const pitch={standard:1,heavy:.74,rival:1.36,elite:.62}[e.role];
  playEffect('enemy',{x:e.x,z:e.z,rate:pitch*(.96+audioRandom()*.08),volume:e.heavy?1.35:1});
}
function sfxMG(gat){
  playEffect('burst',{rate:(gat?1.28:1)*(.92+audioRandom()*.16),volume:gat?.41:.54,pan:-.17});
}
function sfxMortar(){playEffect('lob',{pan:.16,volume:.92});}
function sfxImpact(x,z,metal){
  playEffect(metal?'skip':'thud',{x,z,rate:.76+audioRandom()*.46,volume:metal?.55:.63,cooldown:.067,travel:true});
}
function sfxExplode(x,z,scale,kind){
  const boss=kind==='boss';
  const voice=playEffect(boss?'bossBlast':'blast',{x,z,rate:(.94+audioRandom()*.12)/Math.sqrt(scale),
    volume:boss?1.38:1.17,priority:true,travel:true});
  if(!voice)return;
  const distance=spatialMix(x,z).level;
  if(boss && distance>.28)duckScore(.43,.58);
  else if(distance>.56)duckScore(.72,.15);
}
function sfxHit(source){
  const pan=Number.isFinite(source?.x)?spatialMix(source.x,source.z??player.pos.z).pan*.6:0;
  if(playEffect('strike',{pan,priority:true}))duckScore(.52,.24);
}
function sfxWarning(e){
  e.warningVoice=playEffect('warning',{x:e.x,z:e.z,rate:e.boss?.tone || 1,volume:1.5,priority:true});
  if(e.warningVoice)duckScore(.52,.68);
}
function sfxPickup(){playEffect('pickup',{priority:true});}
function sfxWave(upgrade){
  if(!upgrade)playEffect('wave',{priority:true});
}
function sfxArmory(){
  if(playEffect('unlock',{priority:true,rate:1+state.apTier*.06}))duckScore(.67,.23);
}
