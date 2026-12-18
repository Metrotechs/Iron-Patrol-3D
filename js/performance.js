'use strict';
// Keep preferences separate from the fixed graphics preset. The current
// scale is temporary and never changes the logical viewport or aiming math.
const performancePrefs=readSave('performance');
const adaptiveControl=document.getElementById('adaptiveScale');
const statsControl=document.getElementById('showStats');
const frameStats=document.getElementById('frameStats');
adaptiveControl.checked=performancePrefs.adaptive!==false;
statsControl.checked=performancePrefs.stats===true;
frameStats.hidden=!statsControl.checked;

const pacing={
  scale:1,previous:null,elapsed:0,count:0,slow:0,fast:0
};
function resetPacing(fullSize=false){
  pacing.previous=null;
  pacing.elapsed=pacing.count=pacing.slow=pacing.fast=0;
  if(fullSize)pacing.scale=1;
}
function restoreResolution(){
  const scaled=pacing.scale!==1;
  resetPacing(true);
  if(scaled)sizeGraphics();
}
function savePerformance(){
  frameStats.hidden=!statsControl.checked;
  frameStats.textContent='';
  writeSave('performance',{adaptive:adaptiveControl.checked,stats:statsControl.checked});
  if(!adaptiveControl.checked)restoreResolution();
  wakeGame();
}
adaptiveControl.addEventListener('change',savePerformance);
statsControl.addEventListener('change',savePerformance);
addEventListener('keydown',event=>{
  if(event.code==='F3' && state.mode==='play'){
    event.preventDefault();
    if(!event.repeat)statsControl.click();
  }
});

// Use actual frame intervals, not the clamped simulation step. Require two
// slow seconds to downshift, six good seconds to try the next size up.
function sampleFrame(timestamp){
  if(!Number.isFinite(timestamp))return;
  const previous=pacing.previous;
  pacing.previous=timestamp;
  if(previous===null || timestamp<=previous)return;
  const interval=timestamp-previous;
  if(interval>500){resetPacing();return;}
  pacing.elapsed+=interval;
  pacing.count++;
  if(pacing.elapsed<1000)return;
  const ms=pacing.elapsed/pacing.count;
  pacing.elapsed=pacing.count=0;
  if(statsControl.checked){
    frameStats.textContent=Math.round(1000/ms)+' FPS · '+ms.toFixed(1)+' ms'+(gpuFX.active?' · GPU FX':'')+'\n'+
      canvas.width+'×'+canvas.height+' · '+renderer.info.render.calls+' draws';
  }
  if(!adaptiveControl.checked)return;
  // Leave room for display jitter on 60 Hz panels. Stay at the current
  // scale between 58 and 59.5 FPS instead of flipping on every sample.
  pacing.slow=ms>1000/58?pacing.slow+1:0;
  pacing.fast=ms<1000/59.5?pacing.fast+1:0;
  const step=pacing.slow>=2?-1:pacing.fast>=6?1:0;
  const next=clamp(Math.round(pacing.scale*10)+step,7,10)/10;
  if(next===pacing.scale)return;
  pacing.scale=next;
  resetPacing();
  sizeGraphics();
}
