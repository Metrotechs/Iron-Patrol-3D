'use strict';
/* IRON PATROL — scene.js */
// ================================================================
// RENDERER / SCENE
// ================================================================
const canvas = document.getElementById('game');
// Hex palette values are sRGB. Do lighting in linear space.
THREE.ColorManagement.legacyMode=false;
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x262c38);
scene.fog = new THREE.Fog(0x262c38, 70, 170);

const camera = new THREE.PerspectiveCamera(50, innerWidth/innerHeight, 0.1, 400);
const CAM_OFF = new THREE.Vector3(0, 40, 17);
const camTarget = new THREE.Vector3();
// A separate view lets the menu preview the yard without disturbing game aim.
const preview=new THREE.PerspectiveCamera(44,innerWidth/innerHeight,.1,400);
function drawMenu(){
  player.mesh.children.forEach(m=>{if(m.userData.isMarker)m.visible=false;});
  preview.aspect=innerWidth/innerHeight;
  const landscape=touchMode && innerWidth>innerHeight;
  const scale=landscape?Math.max(1.03,1.68/preview.aspect):innerWidth>800?Math.max(1,1.68/preview.aspect):1;
  preview.position.set(4.28,2.76,5.56).multiplyScalar(scale*1.045);
  preview.lookAt(0,.82,0);
  const offset=landscape?.24:innerWidth>800?.215:0;
  preview.setViewOffset(innerWidth,innerHeight,-innerWidth*offset,innerHeight*(landscape?.018:.047),innerWidth,innerHeight);
  const heading=player.turretMesh.rotation.y;
  player.turretMesh.rotation.y=-.245;
  renderView(preview);
  player.turretMesh.rotation.y=heading;
}
camera.position.set(CAM_OFF.x, CAM_OFF.y, CAM_OFF.z);
camera.lookAt(0,0,0);

const hemi = new THREE.HemisphereLight(0xbed3ed, 0x828379, 0.88);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe7bd, 1.05);
sun.position.set(53,62,34);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-75; sun.shadow.camera.right=75;
sun.shadow.camera.top=75; sun.shadow.camera.bottom=-75;
sun.shadow.camera.near=10; sun.shadow.camera.far=220;
sun.shadow.bias=-0.0006;
scene.add(sun,sun.target);

// The menu and chase cameras need different light coverage. Keep a tight
// shadow frustum around the preview and track the visible court during play.
const sunSpread={value:0};
function frameLighting(view){
  const close=view===preview;
  const radius=close?9:Math.min(75,Math.max(36,camera.aspect*24));
  const sc=sun.shadow.camera;
  if(sc.right!==radius){
    sc.left=sc.bottom=-radius; sc.top=sc.right=radius;
    sc.updateProjectionMatrix();
  }
  sun.shadow.normalBias=close?.005:.021;
  sun.shadow.bias=close?-.000022:-.00018;
  const angle=graphics.weather==='cycle'?cycleAngle:conditions[graphics.weather].angle;
  const step=2*radius/Math.max(1,sun.shadow.mapSize.x);
  // Snap in the light's image plane. Rounding world X and Z separately
  // let an oblique sun crawl by a fraction of a texel during a slow pan.
  const [ax,ay,az]=angle;
  const reach=Math.hypot(ax,az);
  const hx=reach?ax/reach:1,hz=reach?az/reach:0;
  const tilt=ay/Math.hypot(reach,ay)||1;
  const side=step*Math.round((camTarget.x*hz-camTarget.z*hx)/step);
  const along=step*Math.round((camTarget.x*hx+camTarget.z*hz)*tilt/step)/tilt;
  const x=close?0:side*hz+along*hx;
  const z=close?0:along*hz-side*hx;
  // Low sun and overcast skies broaden the penumbra, while the blocker
  // separation in the receiver shader keeps track contact crisp.
  const softness=.024+.021*wetRoad.value+.016*snowCover.value+
    .014*(1-THREE.MathUtils.smoothstep(tilt,.1,.58));
  sunSpread.value=pipeline?(sc.far-sc.near)*softness/step:0;
  sun.target.position.set(x,0,z);
  sun.position.set(...angle).add(sun.target.position);
}

function resizeView(){
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
  resetPacing(true);
  sizeGraphics();
  wakeGame();
}

