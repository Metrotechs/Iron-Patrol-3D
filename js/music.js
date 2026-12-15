'use strict';
// Iron Patrol — original score in D minor. The scheduler works in sixteenths.
// Keep the score's sound generation independent of gameplay randomness.
const MUS={
  mode:'off',section:'off',running:false,paused:false,bar:0,step:0,
  nextT:0,timer:null,bus:null,kit:null,drive:null,room:null
};
const midiHz=m=>440*2**((m-69)/12);

// Build the drum kit, room impulse and ensemble timbres once per audio context.
function scoreKit(ctx){
  let seed=126;
  const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648)-1;
  function sample(seconds,sound,channels=1){
    const buf=ctx.createBuffer(channels,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate);
    for(let ch=0;ch<channels;ch++){
      const data=buf.getChannelData(ch);
      let prev=0;
      for(let i=0;i<data.length;i++){
        const t=i/ctx.sampleRate,n=noise();
        data[i]=sound(t,n,(n-prev)*.5)*Math.min(1,t*1800,(seconds-t)*150);
        prev=n;
      }
    }
    return buf;
  }
  const sine=phase=>Math.sin(2*Math.PI*phase);
  const wave=partials=>ctx.createPeriodicWave(new Float32Array(partials.length+1),
    Float32Array.from([0,...partials]));
  const kit={
    ctx,
    kick:sample(.38,(t,n,h)=>sine(49*t+2.35*(1-Math.exp(-56*t)))*Math.exp(-14*t)+h*.72*Math.exp(-180*t)),
    snare:sample(.35,(t,n,h)=>(sine(186*t+.55*(1-Math.exp(-71*t)))+.4*sine(315*t))*Math.exp(-34*t)*.52+
      (.62*n+.39*h)*Math.exp(-14*t)),
    hat:sample(.13,(t,n,h)=>h*Math.exp(-56*t)),
    crash:sample(1.3,(t,n,h)=>(h+.16*n)*Math.exp(-3.6*t)),
    steel:sample(.84,(t,n,h)=>.31*(sine(621*t)+sine(942*t)+sine(1453*t)+sine(2221*t))*Math.exp(-8*t)+h*Math.exp(-53*t)),
    taiko:sample(.75,(t,n)=>(sine(68*t+1.4*(1-Math.exp(-38*t)))+.42*sine(104*t)+.29*sine(166*t))*Math.exp(-7*t)*.7+n*Math.exp(-46*t)*.6),
    room:sample(.73,(t,n)=>n*Math.exp(-7*t)*Math.min(1,t*40),2),
    strings:wave([1,.52,.27,.23,.21,.15,.18,.08,.12,.08,.05,.04,.03,.03,.02,.02]),
    brass:wave([1,.77,.61,.38,.27,.24,.13,.09,.06,.02]),
    bass:wave([1,.38,.17,.1,.05]),
    distortion:Float32Array.from({length:1025},(_,i)=>Math.tanh((i-512)*.009))
  };
  return kit;
}

function scoreBus(){
  const ctx=AU.ctx;
  if(MUS.kit?.ctx!==ctx)MUS.kit=scoreKit(ctx);
  const out=MUS.bus=ctx.createGain();
  out.gain.value=.60;
  out.connect(AU.duck);
  const room=MUS.room=ctx.createConvolver(),wet=ctx.createGain();
  room.buffer=MUS.kit.room;
  wet.gain.value=MUS.mode==='menu' && MUS.preview==='menu'?.85:.48;
  room.connect(wet).connect(out);
  // Guitar pair through a common saturated amp and speaker rolloff.
  const amp=MUS.drive=ctx.createWaveShaper();
  amp.curve=MUS.kit.distortion;
  const low=ctx.createBiquadFilter(),high=ctx.createBiquadFilter(),level=ctx.createGain();
  low.type='highpass';low.frequency.value=115;
  high.type='lowpass';high.frequency.value=3260;
  level.gain.value=.251;
  amp.connect(low).connect(high).connect(level).connect(out);
  level.connect(room);
}
function retireScoreBus(){
  if(!MUS.bus)return;
  const bus=MUS.bus,t=bus.context.currentTime;
  bus.gain.setValueAtTime(bus.gain.value,t);
  bus.gain.linearRampToValueAtTime(0,t+.022);
  setTimeout(()=>bus.disconnect(),80);
  MUS.bus=MUS.drive=MUS.room=null;
}

function mDrum(name,t,vel,rate=1){
  const ctx=AU.ctx,src=ctx.createBufferSource(),v=ctx.createGain();
  src.buffer=MUS.kit[name];src.playbackRate.value=rate;
  v.gain.value=vel;
  src.connect(v).connect(MUS.bus);
  if(name==='taiko'||name==='steel'||name==='snare')v.connect(MUS.room);
  src.start(t);
}
// Pair the cymbal wash with a quieter, slower metallic tail.
function mCrash(t,vel){
  mDrum('crash',t,vel);
  mDrum('steel',t+.013,vel*.21,.81);
}
function mVoice(t,midi,duration,velocity,tone,attack,release,pan=0,detune=0){
  const ctx=AU.ctx,osc=ctx.createOscillator(),v=ctx.createGain();
  const guitar=tone==='sawtooth';
  if(guitar)osc.type=tone;
  else osc.setPeriodicWave(MUS.kit[tone]);
  osc.frequency.value=midiHz(midi);osc.detune.value=detune;
  // Bows gradually bloom out of tune with one another. Brass scoops up
  // from below the pitch and settles into a slower vibrato.
  if(tone==='strings'||tone==='brass'){
    const vib=tone==='strings'?5.3+pan*.8:4.6;
    osc.detune.setValueAtTime(detune-(tone==='brass'?23:9),t);
    osc.detune.linearRampToValueAtTime(detune,t+.05);
    let sign=pan<0?-1:1;
    for(let offset=.1;offset<duration;offset+=.5/vib){
      osc.detune.linearRampToValueAtTime(detune+sign*Math.min(11,offset*23),t+offset);
      sign=-sign;
    }
  }
  v.gain.setValueAtTime(0,t);
  v.gain.linearRampToValueAtTime(velocity,t+Math.min(attack,duration*.7));
  v.gain.linearRampToValueAtTime(velocity*.68,t+duration);
  v.gain.exponentialRampToValueAtTime(.0001,t+duration+release);
  osc.connect(v);
  let output=v;
  if(pan && ctx.createStereoPanner){
    output=ctx.createStereoPanner();output.pan.value=pan;
    v.connect(output);
  }
  output.connect(guitar?MUS.drive:MUS.bus);
  if(!guitar && tone!=='bass')output.connect(MUS.room);
  osc.start(t);osc.stop(t+duration+release+.01);
}
function mLead(t,midi,dur,vel){
  mVoice(t,midi,dur,vel*.91,'brass',.034,.19,-.23);
  mVoice(t+.016,midi,dur,vel*.45,'strings',.07,.25,.35,-10);
  mVoice(t,midi+12,dur,vel*.34,'strings',.047,.2,.5,6);
}
function mGuitar(t,midi,dur,open){
  const v=open?.34:.25;
  mVoice(t,midi,dur,v,'sawtooth',.003,.027,-.51,-4);
  mVoice(t+.004,midi+7,dur,v*.74,'sawtooth',.003,.026,.55,5);
  mVoice(t,midi-12,dur,.35,'bass',.003,.054);
}
function mStrings(t,root,dur,v){
  // Third is major on Bb, C, Eb, F and the A dominant.
  const third=root===38||root===31?3:4;
  mVoice(t,root+12,dur,v,'strings',.2,.31,-.61,-5);
  mVoice(t,root+19,dur,v*.84,'strings',.24,.31,.53,5);
  mVoice(t,root+24+third,dur,v*.63,'strings',.32,.36,-.3,3);
  mVoice(t,root+24,dur,v*.52,'strings',.32,.37,.72,-6);
}

// Every fourth bar answers the previous phrase. The bridge swaps gallops
// for held chords. The King enters in half-time with a descending motif.
const scoreRoots=[38,38,34,36,38,41,36,33,34,41,36,38,34,31,33,33];
const kingRoots=[38,39,38,36,34,31,39,33];
const scoreMelody=[
  [[0,62,6],[6,65,2],[8,69,7]], [[0,67,3],[4,65,3],[8,62,6]],
  [[0,58,6],[6,62,2],[8,65,5],[14,64,2]], [[0,60,8],[8,67,7]],
  [[0,69,4],[6,72,2],[8,74,7]], [[0,72,6],[6,69,2],[8,65,6]],
  [[0,64,6],[6,67,2],[8,72,7]], [[0,69,5],[6,64,4],[12,61,4]]
];
const kingMelody=[
  [[0,50,7],[10,57,2],[12,56,3]],[[0,55,8],[8,51,7]],
  [[0,50,9],[10,53,2],[12,57,3]],[[0,55,6],[6,52,2],[8,48,6]],
  [[0,58,7],[8,53,7]],[[0,55,6],[8,50,7]],
  [[0,51,7],[8,55,7]],[[0,57,5],[6,52,4],[12,49,4]]
];
const scoreRiffs=[
  [0,3,4,6,7,10,12,14,15],[0,2,3,6,8,11,12,15],
  [0,3,6,8,10,11,14],[0,2,4,7,10,12,13,14,15]
];
function musicStepDur(){
  const bpm=MUS.mode==='menu'?({menu:84,patrol:136,surge:166,boss:148})[MUS.preview]:
    136+Math.min(30,Math.max(0,state.wave-1)*3);
  return 60/bpm/4;
}
function scoreSection(){
  if(MUS.mode==='menu')return MUS.preview;
  if(state.waveClearTimer>0)return 'clear';
  if(enemies.some(e=>e.role==='elite' && !e.dead))return 'boss';
  return enemies.length>=4 || (player.hp<35 && enemies.length)?'surge':'patrol';
}
function scoreStep(t,d){
  const s=MUS.step,b=MUS.bar%16;
  const menu=MUS.section==='menu',boss=MUS.section==='boss',surge=MUS.section==='surge';
  if(MUS.section==='clear')return;
  const root=boss?kingRoots[b%8]:scoreRoots[b];
  const bridge=b>=8 && b<12 && !boss && !surge;
  if(s===0)mStrings(t,root,d*15,menu?.17:bridge?.152:.115);
  const melody=boss?kingMelody[b%8]:scoreMelody[b<8?b:[2,5,6,0,2,1,7,7][b-8]];
  if(menu || boss || bridge || b%4<2 || surge){
    for(const [step,note,len] of melody)if(s===step)mLead(t,note,d*len*.92,boss?.232:menu?.125:.162);
  }
  if(menu){
    if(s%2===0)mVoice(t,root+[24,31,36,43,36,31,24,31][s/2],d*.28,s%4===0?.09:.05,'strings',.004,.46,s%4===0?.4:-.43);
    if(s===0 || s===10)mVoice(t,root,d*5,.22,'bass',.08,.26);
    if(s===0)mDrum('taiko',t,.28,.82);
    if(s===12 && b%2===1)mDrum('steel',t,.056,.5);
    return;
  }
  const riff=boss?[0,2,3,6,8,11,12,14,15]:bridge?[0,6,8,14]:scoreRiffs[b%4];
  if(riff.includes(s)){
    const open=bridge || (s===0 && b%4===2) || (boss && s===8);
    const next=riff[riff.indexOf(s)+1]??16;
    const turn=s>=14 && b%4===3;
    mGuitar(t,root+(turn?(s===14?3:1):0),d*(next-s)*(open?.87:.58),open);
    if(!bridge || s%8===0)mDrum('kick',t,s%4===0?.87:.64);
  }else if(surge && s%2===0)mDrum('kick',t,.58);
  if(boss?s===8:s===4||s===12)mDrum('snare',t,.52,boss?.86:1);
  if(s%2===0 || (surge && s%4===3))mDrum('hat',t,s%4===0?.19:.115,s%4===0?.82:1.09);
  if(s===0 && b%4===0)mCrash(t,.24);
  if(boss && (s===0 || s===6 || s===12))mDrum('taiko',t,.46,s===6?1.2:.92);
  if(s===10 && (boss || b%2===1))mDrum('steel',t,.11,boss?.69:1);
  if(b%4===3 && s>=12 && (surge || s%2===0))mDrum('taiko',t,.29,1.44-(s-12)*.2);
}

// Schedule a short horizon so changes in combat can be heard on the next
// downbeat. After a suspended tab, resume at a bar boundary without a backlog.
function musicTick(){
  if(!MUS.running || MUS.paused)return;
  const now=AU.ctx.currentTime;
  if(MUS.nextT<now-.12){MUS.nextT=now+.025;MUS.step=0;}
  while(MUS.nextT<now+.145){
    if(!MUS.step){
      const section=scoreSection();
      if(section!==MUS.section){
        if(section==='boss' || MUS.section==='clear')MUS.bar=0;
        MUS.section=section;
      }
      MUS.duration=musicStepDur();
    }
    if(!AU.muted && settings.music>0)scoreStep(MUS.nextT,MUS.duration);
    MUS.nextT+=MUS.duration;
    if(++MUS.step===16){MUS.step=0;MUS.bar++;}
  }
}
function musicStop(){
  clearInterval(MUS.timer);
  MUS.timer=null;MUS.running=false;MUS.paused=false;
  MUS.mode=MUS.section='off';
  retireScoreBus();
}
function musicStart(mode='play',preview='menu'){
  if(!AU.ctx)return;
  if(MUS.mode!=='off')musicStop();
  MUS.mode=mode;
  MUS.preview=['menu','patrol','surge','boss'].includes(preview)?preview:'menu';
  MUS.section=scoreSection();
  MUS.running=true;
  scoreBus();
  MUS.step=MUS.bar=0;
  MUS.nextT=AU.ctx.currentTime+.055;
  MUS.timer=setInterval(musicTick,42);
  musicTick();
}
function musicPause(paused){
  if(!MUS.running || paused===MUS.paused)return;
  MUS.paused=paused;
  if(paused){
    clearInterval(MUS.timer);MUS.timer=null;
    retireScoreBus();
  }else{
    scoreBus();
    MUS.step=0;MUS.nextT=AU.ctx.currentTime+.035;
    MUS.timer=setInterval(musicTick,42);
    musicTick();
  }
}
function scoreAccentReady(){
  return MUS.running && !MUS.paused && !AU.muted && settings.music>0;
}
function clearAccent(){
  if(!scoreAccentReady())return;
  const beat=MUS.duration*2;
  const t=MUS.nextT+Math.ceil((AU.ctx.currentTime+.015-MUS.nextT)/beat)*beat;
  MUS.section='clear';
  mCrash(t,.23);mDrum('taiko',t,.56);
  mStrings(t,38,beat*6,.18);
  [62,65,69,74].forEach((note,i)=>mLead(t+i*beat,note,i===3?beat*3:beat*.79,.2));
  if(state.wave%5===0){
    mDrum('taiko',t+beat*6,.48);
    mGuitar(t+beat*6,38,beat*3,true);
  }
}
function eliteAccent(){
  if(!scoreAccentReady())return;
  const t=MUS.nextT;
  mCrash(t,.32);
  mDrum('steel',t,.25,.52);
  mDrum('taiko',t,.72,.82);
  mDrum('taiko',t+MUS.duration*2,.51,.76);
}
function musicVictory(){
  musicStop();
  if(!AU.ctx || AU.muted || settings.music===0)return;
  MUS.mode=MUS.section='victory';
  scoreBus();
  const t=AU.ctx.currentTime+.03;
  mCrash(t,.22);
  mDrum('taiko',t,.54);
  mStrings(t,38,2,.18);
  [62,69,74,78,81].forEach((note,i)=>mLead(t+i*.18,note,i===4?1.1:.25,.16));
}
function musicDefeat(){
  musicStop();
  if(!AU.ctx || AU.muted || settings.music===0)return;
  MUS.mode=MUS.section='defeat';
  scoreBus();
  const t=AU.ctx.currentTime+.03;
  mDrum('taiko',t,.63,.71);
  mStrings(t,38,1.76,.18);
  [57,53,50].forEach((note,i)=>mLead(t+i*.37,note,i===2?1.21:.27,.16));
}
