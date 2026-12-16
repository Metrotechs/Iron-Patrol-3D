'use strict';
// Optional presentation layer. The existing WebGL canvas always owns input,
// and remains visible until a replacement frame has been submitted.
const gpuFX=(()=>{
  const notice=document.getElementById('gpuNotice');
  let current=null,status='idle',dismiss;
  function announce(message){
    clearTimeout(dismiss);
    notice.textContent=message;
    notice.hidden=!message;
    if(message)dismiss=setTimeout(()=>{notice.hidden=true;},3500);
  }
  function sync(){
    for(const select of document.querySelectorAll('[data-graphics="quality"]'))
      select.value=current?'gpu':graphics.quality;
  }
  function stop(){
    const session=current;
    current=null;
    status='idle';
    announce('');
    if(!session)return;
    frameStats.textContent='';
    clearTimeout(session.timeout);
    session.output?.remove();
    try{session.finish?.dispose();}catch{/* Device may already be lost. */}
    session.device?.destroy();
  }
  function fallback(session){
    // Old requests and device-loss callbacks can finish after switching back.
    if(current!==session)return;
    stop();
    status='unavailable';
    sync();
    saveGraphics();
    announce('WebGPU FX unavailable · Using WebGL High');
    wakeGame();
  }
  async function start(restore=false){
    if(current)return;
    const session=current={restore};
    status='loading';
    sync();
    if(!restore)announce('Starting WebGPU FX…');
    session.timeout=setTimeout(()=>fallback(session),10000);
    try{
      const adapter=await navigator.gpu?.requestAdapter();
      if(current!==session)return;
      if(!adapter || adapter.isFallbackAdapter || adapter.info?.isFallbackAdapter)return fallback(session);
      session.info={vendor:adapter.info?.vendor,architecture:adapter.info?.architecture};
      const device=await adapter.requestDevice();
      if(current!==session){device.destroy();return;}
      session.device=device;
      device.lost.then(()=>fallback(session));
      device.addEventListener('uncapturederror',event=>{
        event.preventDefault();
        fallback(session);
      });
      const output=session.output=document.createElement('canvas');
      output.id='gpuFrame';
      output.hidden=true;
      output.setAttribute('aria-hidden','true');
      device.pushErrorScope('validation');
      const finish=await createGPUFinish(device,output);
      if(current!==session){finish.dispose();return;}
      const invalid=await device.popErrorScope();
      if(invalid || current!==session){
        finish.dispose();
        return fallback(session);
      }
      clearTimeout(session.timeout);
      session.finish=finish;
      canvas.after(output);
      wakeGame();
    }catch{fallback(session);}
  }
  // The WebGL back buffer is transient. Copy it in the same frame, immediately
  // after the final scene pass, including for idle screens and cinematics.
  function present(view){
    const session=current;
    if(!session?.finish || !canvas.width || !canvas.height)return;
    try{
      session.finish.draw(canvas,{night:nightLight.value,weather:graphics.weather,
        preview:view===preview,scale:pacing.scale,time:weatherClock.value,
        lens:!squad.command && (view===preview || view.position.y<10) &&
          !settings.reducedShake && !reducedMotion.matches});
      if(status==='loading'){
        status='active';
        frameStats.textContent='';
        session.output.hidden=false;
        if(!session.restore || readSave('graphics').quality!=='gpu')saveGraphics();
        if(!session.restore)announce('WebGPU FX on · Enhanced glow and detail');
      }
    }catch{fallback(session);}
  }
  return {start,stop,present,sync,get active(){return status==='active';},
    get status(){return status;},get adapterInfo(){return current?.info;}};
})();
