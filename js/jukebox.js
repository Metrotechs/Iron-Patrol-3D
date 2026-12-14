'use strict';
// Preview the actual score arrangements. Navigation never changes the wave
// or the arena. Playing a run always hands control back to the adaptive score.
const soundtrack=[
  ['menu','Motor Pool'],['patrol','Iron Patrol'],['surge','Overdrive'],['boss','Foundry King']
];
const menuVolume=document.getElementById('menuVolume');
const playTrack=document.getElementById('playTrack');
const menuMute=document.getElementById('menuMute');
const spectrum=document.getElementById('spectrum').getContext('2d');
const bins=new Uint8Array(256);
let track=0,meter=null,meterFrame=0;

function drawSpectrum(){
  const playing=MUS.mode==='menu' && !MUS.paused && !AU.muted && settings.music>0;
  if(playing){
    meter.getByteFrequencyData(bins);
    meterFrame=requestAnimationFrame(drawSpectrum);
  }
  spectrum.clearRect(0,0,248,40);
  spectrum.fillStyle=playing?'#c0f151':'#81928e';
  for(let i=0;i<31;i++){
    const h=playing?Math.max(3,Math.round(bins[Math.round(1.18**i)]/6.5)):3;
    spectrum.fillRect(i*8,40-h,5,h);
  }
}
function syncDeck(){
  const playing=MUS.mode==='menu';
  const title=playing?'Stop track':'Play track';
  const mute=AU.muted?'Unmute all audio':'Mute all audio';
  playTrack.setAttribute('aria-label',title);playTrack.title=title;
  menuMute.setAttribute('aria-label',mute);menuMute.title=mute;
  menuMute.setAttribute('aria-pressed',String(AU.muted));
  menuVolume.value=settings.music;
  const label=playing && AU.muted?(touchMode?'Muted':'Muted · Press M'):playing && !settings.music?'Music at 0%':'Soundtrack';
  document.getElementById('deckStatus').textContent=label+' · 0'+(track+1)+' / 0'+soundtrack.length;
  document.getElementById('trackName').textContent=soundtrack[track][1];
  document.getElementById('playIcon').setAttribute('d',playing?'M5 5h14v14H5z':'M6 3v18l15-9z');
  document.getElementById('speakerIcon').setAttribute('d','M2 9h4l6-5v16l-6-5H2z '+(AU.muted?
    'M15 10l1.5-1.5 2.5 2.5 2.5-2.5L23 10l-2.5 2.5L23 15l-1.5 1.5-2.5-2.5-2.5 2.5L15 15l2.5-2.5z':
    'M15 8q5 4 0 8v-3q1-1 0-2zM18 4q10 8 0 16l-1.5-1.7q8-6.3 0-12.6z'));
  cancelAnimationFrame(meterFrame);
  drawSpectrum();
}
function previewTrack(){
  if(!unlockAudio()){
    document.getElementById('trackName').textContent='Audio unavailable';
    return;
  }
  if(!meter){
    meter=AU.ctx.createAnalyser();meter.fftSize=512;
    AU.music.connect(meter);
  }
  musicStart('menu',soundtrack[track][0]);
  syncDeck();
}
function stepTrack(delta){
  track=(track+delta+soundtrack.length)%soundtrack.length;
  if(MUS.mode==='menu')previewTrack();
  else syncDeck();
}
document.getElementById('prevTrack').addEventListener('click',()=>stepTrack(-1));
document.getElementById('nextTrack').addEventListener('click',()=>stepTrack(1));
playTrack.addEventListener('click',()=>{
  if(MUS.mode==='menu'){musicStop();syncDeck();return;}
  previewTrack();
});
menuMute.addEventListener('click',()=>toggleMute());
menuVolume.addEventListener('input',()=>setMixLevel('music',menuVolume.valueAsNumber));
