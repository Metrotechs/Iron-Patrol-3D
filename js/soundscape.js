'use strict';
// Pre-render short loops once. Nothing in the simulation spawns a node per
// tread link or raindrop, and the synthesis stream never advances game RNG.
let soundscape=null;
function initSoundscape(){
  const ctx=AU.ctx;
  if(!ctx || soundscape)return;
  const rand=seededVisuals(0x19b322);
  const noise=()=>rand()*2-1;
  const wave=cycles=>Math.sin(TAU*cycles);
  function bus(destination){
    const g=ctx.createGain();
    g.gain.value=0;g.connect(destination);return g;
  }
  const drive=bus(AU.engine),air=bus(AU.ambience);
  // The last 50 ms wrap around the start. Normalize channels together to
  // keep their stereo balance and set each layer's level in RMS units.
  function texture(seconds,channels,render,rate=8000,loop=true){
    const n=Math.round(rate*seconds),fade=loop?Math.round(rate*.05):0;
    const buffer=ctx.createBuffer(channels,n,rate);
    let sum=0;
    for(let ch=0;ch<channels;ch++){
      const data=buffer.getChannelData(ch);
      const sample=render(ch);
      for(let i=0;i<n;i++)data[i]=sample(i/rate);
      for(let i=0;i<fade;i++){
        const a=i/fade;
        data[i]=data[i]*a+sample((i+n)/rate)*(1-a);
      }
      for(let i=0;i<n;i++)sum+=data[i]*data[i];
    }
    const scale=Math.sqrt(n*channels/Math.max(sum,.001));
    for(let ch=0;ch<channels;ch++){
      const data=buffer.getChannelData(ch);
      for(let i=0;i<n;i++)data[i]*=scale;
    }
    return buffer;
  }
  function layer(destination,buffer){
    const source=ctx.createBufferSource(),volume=bus(destination);
    source.buffer=buffer;source.loop=true;
    source.connect(volume);source.start();
    return {gain:volume.gain,rate:source.playbackRate};
  }

  // Stagger the pulses and blend harmonics with intake noise. The higher
  // drive whine runs at wheel speed, independent of the slower engine revs.
  const motor=layer(drive,texture(1,1,()=>{
    let intake=0;
    return t=>{
      intake+=.24*(noise()-intake);
      const p=46*t+.026*wave(7*t)+.012*wave(13*t);
      const pulse=(1-(p%1))**3;
      return .63*wave(p)+.43*wave(2*p+.15)+.22*wave(3*p)+
        (.28+.12*wave(11*t))*wave(4*p)+pulse*(intake*2+.18*wave(8*p));
    };
  }));
  const gear=layer(drive,texture(1,1,()=>t=>
    wave(t*335+.02*wave(21*t))+.27*wave(t*670)+.16*wave(t*377)));
  function tread(kind){
    return layer(drive,texture(1,2,ch=>{
      let low=0,high=0;
      const accents=Array.from({length:16},()=>.5+rand()*.55);
      return t=>{
        const cycle=16*t+ch*.39;
        const a=cycle%1,n=noise();
        low+=.08*(n-low);high+=.55*(n-high);
        const level=accents[Math.floor(cycle)%16];
        if(kind==='mud')return low*(.4+3*Math.sin(Math.PI*a)**4)+.18*high;
        if(kind==='gravel')return (high-low)*(.18+level*Math.exp(-a*6))+.42*low;
        const hit=Math.exp(-a*8)*level;
        return low*.36+hit*(wave(a*19)+.5*wave(a*72)+.26*wave(a*104)+high);
      };
    },22050));
  }
  const steel=tread('steel'),gravel=tread('gravel'),mud=tread('mud');

  const wind=layer(air,texture(5,2,ch=>{
    let slow=0,fast=0;
    return t=>{
      const n=noise();
      slow+=.034*(n-slow);fast+=.225*(n-fast);
      return (fast-slow)*(.8+.22*wave(.4*t+ch*.09)+.12*wave(t));
    };
  }));
  const rain=layer(air,texture(4,2,()=>{
    let filtered=0,age=0,freq=0;
    return t=>{
      if(rand()<.0018){age=t;freq=630+rand()*1800;}
      const n=noise();filtered+=.37*(n-filtered);
      const d=t-age;
      return .15*n+.6*filtered+.52*wave(d*(freq+4200*d))*Math.exp(-d*225);
    };
  },22050));
  const depot=layer(air,texture(3,2,ch=>t=>{
    const fan=wave(91*t)+.32*wave(182*t+.05*ch)+.16*wave(364*t);
    return fan*(.73+.16*wave(6*t)+.09*wave(2*t/3+ch*.1));
  }));
  const yard=layer(air,texture(4,2,ch=>{
    let rumble=0;
    return t=>{
      rumble+=.092*(noise()-rumble);
      const clank=(t*2.5+.07*ch)%1;
      return rumble+.29*Math.exp(-clank*13)*(wave(clank*64)+.35*wave(clank*189));
    };
  }));
  const field=layer(air,texture(6,2,ch=>t=>{
    const bird=(t+ch*1.43)%3;
    const chirp=bird%.21;
    return bird<.63?wave(chirp*(1730+ch*120+1280*chirp))*Math.sin(Math.PI*chirp/.21)**4:0;
  }));
  const thunder=texture(3.6,2,ch=>{
    let rumble=0,deep=0,bass=0;
    return t=>{
      rumble+=.183*(noise()-rumble);
      deep+=.083*(rumble-deep);bass+=.027*(deep-bass);
      const boom=.68+.32*wave(1.8*t+ch*.07);
      return (deep-bass)*boom*Math.min(1,t*7,3.6-t)*Math.exp(-t*.69);
    };
  },8000,false);
  const storm=bus(air);storm.gain.value=.073;
  soundscape={drive,air,motor,gear,steel,gravel,mud,wind,rain,depot,yard,field,
    storm,thunder,rand,active:false,rumble:null,delay:0};
}

function silenceSoundscape(){
  const s=soundscape;
  if(!s || !s.active)return;
  const now=AU.ctx.currentTime;
  for(const bus of [s.drive,s.air])bus.gain.setTargetAtTime(0,now,.012);
  if(s.rumble){s.rumble.stop(now+.08);s.rumble=null;}
  s.active=false;
}

function updateSoundscape(dt){
  const s=soundscape;
  if(!s || !player.alive || state.paused || state.mode!=='play')return;
  const now=AU.ctx.currentTime;
  const speed=Math.min(1,player.vel.length()/8.2);
  if(!s.active){
    s.drive.gain.setTargetAtTime(1,now,.045);
    s.air.gain.setTargetAtTime(1,now,.15);
    s.active=true;s.speed=speed;s.heading=player.h;s.delay=6+s.rand()*6;
    s.next=0;s.last=now;s.weather=null;s.arena=null;
  }
  // Smooth by audio time. Keep the control rate independent of graphics FPS.
  if(now<s.next && s.weather===graphics.weather && s.arena===state.arena)return;
  const elapsed=Math.max(.001,now-s.last,dt);
  s.last=now;s.next=now+1/45;
  const turn=Math.min(1,Math.abs(angDiff(s.heading,player.h))/(2.4*elapsed));
  const load=Math.min(1,Math.max(0,(speed-s.speed)/elapsed));
  const travel=Math.min(1,speed+.32*turn);
  s.heading=player.h;s.speed=speed;
  function level(channel,value,time=.055){
    channel.gain.setTargetAtTime(value,now,time);
  }
  s.motor.rate.setTargetAtTime(.83+.94*speed+.2*load+.22*turn,now,.11);
  level(s.motor,.041+.021*speed+.014*load+.008*turn);
  s.gear.rate.setTargetAtTime(.55+travel*.97,now,.085);
  level(s.gear,.009*travel+.007*turn);
  const paved=isPaved(player.pos.x,player.pos.z);
  const wet=raining() || fronts.storm>.12;
  const damp=wet || battlefieldWear.uniforms.surfaceWeather.value.x>.56;
  const snow=graphics.weather==='snow' || state.arena==='arctic';
  const close=!squad.command && cameraRig.mode==='trackside';
  const trackGain=(close?.051:.033)*Math.sqrt(travel);
  for(const channel of [s.steel,s.gravel,s.mud]){
    channel.rate.setTargetAtTime(.48+travel*1.26,now,.06);
  }
  level(s.steel,trackGain*(snow?.25:paved?1:.36));
  level(s.gravel,trackGain*(snow?.61:paved?.1:damp?.28:1));
  level(s.mud,trackGain*(snow?.48:damp?(paved?.51:1.2):0));

  const night=nightLight.value>.5;
  if(s.weather!==graphics.weather || s.arena!==state.arena || s.night!==night || s.wet!==wet){
    s.wet=wet;
    s.night=night;
    s.weather=graphics.weather;s.arena=state.arena;
    const dust=s.weather==='dust';
    level(s.wind,dust?.062:snow?.043:night?.023:.034,.4);
    s.wind.rate.setTargetAtTime(dust?1.43:snow?.78:night?.68:.95,now,.4);
    level(s.rain,wet?.039:0,.22);
    level(s.depot,s.arena==='depot'?.02:s.arena==='port'?.014:s.arena==='ashfall'?.008:0);
    level(s.yard,s.arena==='yard'?.023:s.arena==='foundry'?.026:s.arena==='canyon'?.012:0);
    level(s.field,s.arena==='random'&&!wet&&!dust&&!snow&&!night?.007:0);
    if(!wet && s.rumble){s.rumble.stop(now+.1);s.rumble=null;}
  }
  const strike=state.arena==='port' && fronts.zones[0]?.kind==='port' && fronts.zones[0].age>=.55;
  if(strike && !s.struck)s.delay=0;
  s.struck=strike;
  if((wet || strike) && (s.delay-=elapsed)<=0){
    s.delay=12+s.rand()*14;
    const src=AU.ctx.createBufferSource();
    src.buffer=s.thunder;src.playbackRate.value=.87+s.rand()*.22;
    src.connect(s.storm);src.start();s.rumble=src;
    src.onended=()=>{src.disconnect();if(s.rumble===src)s.rumble=null;};
  }
}
