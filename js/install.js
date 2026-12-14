'use strict';
// The desktop file and the hosted game share the same scripts. Only hosted
// pages can use a manifest and an offline worker.
(()=>{
  if(!['https:','http:'].includes(location.protocol))return;
  const manifest=document.querySelector('link[rel="manifest"]');
  manifest.href=manifest.dataset.href;
  if(!isSecureContext || !('serviceWorker' in navigator))return;

  const button=document.getElementById('installGame');
  const status=document.getElementById('offlineStatus');
  let promptEvent=null;
  addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    promptEvent=event;
    button.hidden=false;
  });
  addEventListener('appinstalled',()=>{
    button.hidden=true;
    promptEvent=null;
  });
  button.addEventListener('click',async()=>{
    if(!promptEvent)return;
    const request=promptEvent;
    button.hidden=true;
    promptEvent=null;
    try{
      await request.prompt();
    }catch{
      // The native prompt may expire. The game remains playable.
    }
  });

  async function enableOffline(){
    const worker=navigator.serviceWorker;
    const registration=await worker.register('./sw.js',{updateViaCache:'none'})
      .catch(()=>worker.getRegistration());
    if(registration?.scope!==new URL('./',location.href).href)return;
    function showStatus(){
      if(registration.active?.state!=='activated')return;
      status.textContent=registration.waiting?'Update on next launch':'Offline ready';
      status.hidden=false;
    }
    function watchInstall(){
      registration.installing?.addEventListener('statechange',showStatus);
    }
    registration.addEventListener('updatefound',watchInstall);
    registration.active?.addEventListener('statechange',showStatus);
    registration.waiting?.addEventListener('statechange',showStatus);
    watchInstall();
    showStatus();
  }
  // Storage and service workers can be disabled by browser settings.
  enableOffline().catch(()=>{});
})();
