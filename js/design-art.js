'use strict';
// Copy a lit model into the workshop’s transparent canvas only
// when the build changes. The battlefield keeps its WebGL context and camera.
const designArt=(()=>{
  const width=640,height=416;
  let stage,view,target,model,body,top,pixels,current,display;
  function setup(){
    stage=new THREE.Scene();
    view=new THREE.PerspectiveCamera(28.5,width/height,.1,30);
    view.position.set(5.9,4.28,5.2);
    view.lookAt(0,.97,.05);
    const key=new THREE.DirectionalLight(0xffe4bf,2.6);
    const rim=new THREE.DirectionalLight(0x9cdcff,2.25);
    key.position.set(-3,6,4);
    rim.position.set(1,2,-4);
    const fill=new THREE.HemisphereLight(0xe1efff,0xc3b8a1,.97);
    stage.add(key,rim,fill);
    model=makeTank(PLAYER_COLS);
    model.turret.rotation.y=-.23;
    stage.add(model.group);
    body=new THREE.Group();
    top=new THREE.Group();
    model.group.userData.chassis.add(body);
    model.turret.add(top);
    target=new THREE.WebGLRenderTarget(width,height,{encoding:THREE.sRGBEncoding});
    target.texture.userData.studio=surfaceLight.studio(key,fill);
    pixels=new Uint8Array(width*height*4);
  }
  function show(canvas,id){
    // A recipe can be reused after switching campaign faction or mode.
    if(model && model.group.userData.livery.finish!==patrolFinish()){
      applyPatrolLivery(model.group);
      current=null;
    }
    if(display===canvas && current===id)return;
    if(!stage)setup();
    for(const mount of [body,top]){
      disposeObj(mount);
      mount.clear();
    }
    fitVehicleTrim(body,top,id);
    const color=renderer.getClearColor(new THREE.Color()),alpha=renderer.getClearAlpha();
    const previous=renderer.getRenderTarget(),lamp=headlightGlow.opacity;
    try{
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000,0);
      // The lamp sprites share a material with the live patrol. Use
      // their daytime halo in the studio, even during a night mission.
      headlightGlow.opacity=.09;
      renderer.render(stage,view);
      renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
    }finally{
      headlightGlow.opacity=lamp;
      renderer.setRenderTarget(previous);
      renderer.setClearColor(color,alpha);
    }
    canvas.width=width;
    canvas.height=height;
    const g=canvas.getContext('2d'),image=g.createImageData(width,height);
    const stride=width*4;
    for(let y=0;y<height;y++){
      image.data.set(pixels.subarray(y*stride,(y+1)*stride),(height-y-1)*stride);
    }
    g.putImageData(image,0,0);
    current=id;
    display=canvas;
  }
  function hide(){
    if(!stage)return;
    target.dispose();
    disposePatrolModel({mesh:model.group});
    stage=view=target=model=body=top=pixels=current=display=null;
  }
  return {show,hide};
})();
