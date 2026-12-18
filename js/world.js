'use strict';
/* IRON PATROL — world.js */
let groundMesh=null;
function buildGround(){
  groundMesh = new THREE.Mesh(
    landscape.geometry(),
    terrainMaterial(groundTex,300/26)
  );
  groundMesh.rotation.x=-Math.PI/2;
  // Opaque vehicles, cover and pavement fill depth before the expensive
  // soil shader. Three then draws tracks, light pools and other decals.
  groundMesh.renderOrder=2;
  groundMesh.receiveShadow=true;
  worldGroup.add(groundMesh);
}

function addBlocker(x,z,hw,hd,h,kind,mesh,opts={}){
  const o = Object.assign({x,z,hw,hd,h,kind,mesh,block:true,alive:true},opts);
  obstacles.push(o);
  if(mesh) worldGroup.add(mesh);
  return o;
}

// Streaks, oxide blooms and bare edges are baked once into the shared maps.
function agePanel(g,s,seed){
  const rand=seededVisuals(seed);
  g.save();g.setTransform(s/512,0,0,s/512,0,0);
  for(let i=0;i<135;i++){
    const x=rand()*512,y=rand()*512,r=4+rand()*48;
    const stain=g.createRadialGradient(x,y,0,x,y,r);
    stain.addColorStop(0,i%4?'#140e0a47':'#b4602e6a');
    stain.addColorStop(1,'#22171000');
    g.fillStyle=stain;g.fillRect(x-r,y-r,r*2,r*2);
    g.fillStyle='#431f1252';g.fillRect(x,y,.5+rand()*2,rand()*70);
  }
  for(let i=0;i<9000;i++){
    g.fillStyle=i%2?'#13151249':'#fdedcd37';
    g.fillRect(rand()*512,rand()*512,.3+rand()*1.6,.4+rand()*2.3);
  }
  const shadow=g.createLinearGradient(0,0,0,512);
  shadow.addColorStop(0,'#0b0a0acd');shadow.addColorStop(.12,'#21191000');
  shadow.addColorStop(.80,'#30272100');shadow.addColorStop(1,'#1b160fc9');
  g.fillStyle=shadow;g.fillRect(0,0,512,512);
  g.restore();
}
const concreteMap=canvasTexture(512,(g,s)=>{
  const rand=seededVisuals(83);
  const rect=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  rect('#aaa99e',0,0,s,s);
  for(let x=0;x<s;x+=256){
    for(let y=0;y<s;y+=64){
      rect(rand()<.5?'#65584c29':'#fffce414',x,y,256,64);
      rect('#39383377',x,y,256,2);rect('#fff7d955',x,y+2,256,2);
    }
    rect('#393b39',x,0,5,s);rect('#e4dcca',x+5,0,3,s);
    for(const u of [x+32,x+228])for(const y of [89,363]){
      rect('#98401c49',u-3,y,6,30+rand()*74);
      rect('#cdc8af',u-6,y-7,13,17);rect('#484a46',u-6,y-8,13,14);
      rect('#232622',u-4,y-6,9,8);
    }
    // Worn ochre inspection stripe and paired registration marks.
    rect('#393832cb',x,54,256,22);rect('#e0a54a',x+9,57,235,15);
    for(const dx of [18,34])rect('#fce8bd',x+dx,134,10,40);
    for(let i=0;i<220;i++){
      rect('#6c5b46b5',x+rand()*256,51+rand()*23,rand()*5,rand()*6);
    }
    for(let i=0;i<36;i++)rect('#35432839',x+rand()*245,s-30-rand()*93,rand()*18,126);
  }
  agePanel(g,s,83);
},1);
concreteMap.encoding=THREE.sRGBEncoding;
concreteMap.anisotropy=4;
// Unlike the single panel used on vehicles, long caps repeat end to end.
const capMap=wearMap.clone();
capMap.wrapS=capMap.wrapT=THREE.RepeatWrapping;
capMap.anisotropy=4;
function buildWalls(){
  const mat=weatherRoof(new THREE.MeshStandardMaterial({map:concreteMap,roughness:.91,
    bumpMap:concreteMap,bumpScale:.012}));
  const dark=weatherRoof(new THREE.MeshStandardMaterial({map:capMap,color:0x595950,
    metalness:.18,roughness:.83,bumpMap:capMap,bumpScale:.007}));
  const T=2.4, H=state.arena==='port'?.72:2.2, L=ARENA*2+T*2;
  // Keep courses the same width from Classic through Frontline. Both
  // axes matter on the cap, especially along the north/south quay.
  function panel(w,h,d,span){
    const geo=new THREE.BoxGeometry(w,h,d);
    const {uv,normal}=geo.attributes;
    for(let i=0;i<uv.count;i++){
      uv.setX(i,uv.getX(i)*(Math.abs(normal.getX(i))>.5?d:w)/span);
      if(Math.abs(normal.getY(i))>.5)uv.setY(i,uv.getY(i)*d/span);
    }
    return geo;
  }
  const mk=(w,d,x,z)=>{
    const m=new THREE.Mesh(panel(w,H,d,6),mat);
    m.name='Precast barrier';
    m.position.set(x,H/2,z); m.castShadow=m.receiveShadow=true; worldGroup.add(m);
    // Precast cap
    const m2=new THREE.Mesh(panel(w*.99,.35,d*.98,3),dark);
    m2.position.set(x,H+0.17,z); m2.receiveShadow=true; worldGroup.add(m2);
  };
  mk(L,T, 0,-(ARENA+T/2));
  mk(L,T, 0, (ARENA+T/2));
  mk(T,L, -(ARENA+T/2),0);
  mk(T,L,  (ARENA+T/2),0);
  const seg=ARENA*2+T*2;
  addBlocker(0,-(ARENA+T/2),seg/2,T/2,H,'wall',null,{block:true});
  addBlocker(0, (ARENA+T/2),seg/2,T/2,H,'wall',null,{block:true});
  addBlocker(-(ARENA+T/2),0,T/2,seg/2,H,'wall',null,{block:true});
  addBlocker( (ARENA+T/2),0,T/2,seg/2,H,'wall',null,{block:true});
}

const BUILD_COLS=[0x8d939c,0x9a8f78,0x7d8071,0x96776a,0x6f7683];
const roofMat = weatherRoof(enamel(0x5f646c,.22,.79));

function placeClear(x,z,r){
  // Reserve the landing zone and first ore seam in Strategy's seeded field.
  if(strategy.active && Math.abs(x)<9+r && Math.abs(z)<20+r)return false;
  if(battlefields.active() && (Math.min(Math.abs(x),Math.abs(z))<6+r ||
      Math.max(Math.abs(x),Math.abs(z))>46-r))return false;
  if(state.arena==='yard'){
    // Keep the crossing, center road, tracks and outer spawn belt clear.
    if(Math.min(Math.abs(x),Math.abs(z))<6+r || Math.max(Math.abs(x),Math.abs(z))>46-r) return false;
    if(railLines.some(line=>Math.abs(x-line)<4+r)) return false;
  }
  if(state.arena==='depot'){
    // Keep the court, loop, four approach lanes and outer spawn belt clear.
    if(Math.min(Math.abs(x),Math.abs(z))<6+r || Math.max(Math.abs(x),Math.abs(z))>46-r) return false;
    if(Math.abs(x)<26+r && Math.abs(z)<21+r) return false;
  }
  // Keep the seeded field away from its original boundary in either mode.
  if(Math.max(Math.abs(x),Math.abs(z))>CLASSIC_RADIUS-r-2)return false;
  if(Math.abs(x)<7 && Math.abs(z)<7) return false;         // keep spawn clear
  for(const o of obstacles){
    if(Math.abs(x-o.x)<o.hw+r+2 && Math.abs(z-o.z)<o.hd+r+2) return false;
  }
  return true;
}

function buildBuildings(range){
  let placed=0, guard=0;
  while(placed<12 && guard++<400){
    const w=range(3.2,6.5), d=range(3.2,6.5), h=range(2.6,4.8);
    const x=range(-CLASSIC_RADIUS+8,CLASSIC_RADIUS-8), z=range(-CLASSIC_RADIUS+8,CLASSIC_RADIUS-8);
    if(!placeClear(x,z,Math.max(w,d)/2)) continue;
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
      enamel(BUILD_COLS[Math.floor(range(0,BUILD_COLS.length))],.18,.77));
    mesh.position.set(x,h/2,z); mesh.castShadow=mesh.receiveShadow=true;
    const roof=new THREE.Mesh(new THREE.BoxGeometry(w*0.92,0.25,d*0.92),roofMat);
    roof.position.set(x,h+0.12,z); roof.receiveShadow=true; worldGroup.add(roof);
    addBlocker(x,z,w/2,d/2,h,'building',mesh);
    placed++;
  }
}

function buildRocks(range){
  for(let i=0;i<10;i++){
    const s=range(0.9,2.1);
    const x=range(-CLASSIC_RADIUS+6,CLASSIC_RADIUS-6), z=range(-CLASSIC_RADIUS+6,CLASSIC_RADIUS-6);
    if(!placeClear(x,z,s)) continue;
    const mesh=new THREE.Mesh(
      new THREE.DodecahedronGeometry(s,0),
      new THREE.MeshLambertMaterial({color:0x777d84,flatShading:true}));
    mesh.position.set(x,s*0.55,z);
    mesh.rotation.set(range(0,TAU),range(0,TAU),0);
    mesh.scale.y=0.65;
    mesh.castShadow=mesh.receiveShadow=true;
    addBlocker(x,z,s*0.85,s*0.85,s,'rock',mesh);
  }
}

const barrelGeo = new THREE.CylinderGeometry(0.55,0.55,1.1,12);
const bandGeo = new THREE.CylinderGeometry(0.57,0.57,0.16,12);
const barrelMat = enamel(0xba4427);
const barrelBand = enamel(0xe4dcbe,.55);
function addBarrel(x,z){
    const grp=new THREE.Group();
    const body=new THREE.Mesh(barrelGeo,barrelMat);
    body.position.y=0.55; body.castShadow=true;
    const band=new THREE.Mesh(bandGeo,barrelBand);
    band.position.y=0.72;
    grp.add(body); grp.add(band);
    grp.position.set(x,0,z);
    return addBlocker(x,z,0.62,0.62,1.1,'barrel',grp,{block:true,barrel:true,hp:1});
}
function buildBarrels(range){
  for(let i=0;i<14;i++){
    const x=range(-CLASSIC_RADIUS+6,CLASSIC_RADIUS-6), z=range(-CLASSIC_RADIUS+6,CLASSIC_RADIUS-6);
    if(placeClear(x,z,1)) addBarrel(x,z);
  }
}

// The markings are painted once. Run-specific plane materials share these maps.
const yardMap = canvasTexture(2048,(g,s)=>{
  g.scale(s/110,s/110); g.translate(55,55);
  g.fillStyle='#827b6b'; g.fillRect(-18,-13,36,26);
  g.strokeStyle='#31322d52';g.lineWidth=.065;
  for(let n=-12;n<=12;n+=4){
    g.beginPath();g.moveTo(-18,n);g.lineTo(18,n);g.stroke();
  }
  function road(points,width,color,dashes=[]){
    g.beginPath();
    for(const [x,z] of points) g.lineTo(x,z);
    g.lineWidth=width; g.strokeStyle=color; g.setLineDash(dashes); g.stroke();
  }
  const loop=[[-21,0],[-21,-11],[-16,-16],[16,-16],[21,-11],[21,11],
    [16,16],[-16,16],[-21,11],[-21,0]];
  const routes=[loop,[[0,-55],[0,55]],[[-55,0],[-21,0]],[[21,0],[55,0]]];
  for(const [width,col] of [[8.8,'#99927b'],[8,'#515653']]){
    for(const path of routes) road(path,width,col);
  }
  for(const path of routes) road(path,0.14,'#dec689',[1.65,1.4]);
  g.setLineDash([]);
  for(const x of [-12,12]){
    g.shadowColor='#120f0cc9';g.shadowBlur=30;
    g.fillStyle='#292d30';g.fillRect(x-4,-8.5,8,17);
    g.shadowBlur=0;
    for(const z of [-6.1,0,6.1]){
      const edge=x-Math.sign(x)*4;
      g.fillStyle='#383b37';g.fillRect(edge-.45,z-1.5,.9,3);
      for(let n=0;n<7;n++){
        g.fillStyle=n%2?'#202729':'#f5bc3c';
        g.fillRect(edge-.42,z-1.4+n*.4,.84,.4);
      }
    }
  }
  for(const side of [-1,1]){
    for(const end of [-1,1]){
      road([[side*4,end*12],[side*16,end*12]],.16,'#ebe3c8');
      for(let i=0;i<12;i++) road([[side*(4+i),end*12],[side*(5+i),end*10.5]],.32,'#d6a33d');
    }
    for(let z=-8;z<=8;z+=4) road([[side*4.5,z],[side*7.8,z]],.11,'#d6d6bb');
    g.save();g.translate(0,side*24);if(side===1)g.rotate(Math.PI);
    g.fillStyle='#c9c6ad';g.font='bold 1.3px monospace';g.textAlign='center';g.fillText('DEPOT 07',0,0);
    g.restore();
  }
  // Cast drainage channels along the apron. Bake the slats and rust into
  // the road, leaving both the driveable surface and the tread layer flat.
  for(const side of [-1,1]){
    g.save();g.scale(side,side);
    for(let z=-9;z<9;z+=3){
      g.fillStyle='#ada896';g.fillRect(4.32,z,.48,2.96);
      g.fillStyle='#282a29';g.fillRect(4.37,z+.05,.39,2.86);
      for(let j=0;j<20;j++){
        g.fillStyle=j%5?'#75746b':'#986545';g.fillRect(4.37,z+.07+j*.14,.37,.065);
      }
    }
    g.restore();
  }
  // Confine grit to paved areas so the procedural grass remains visible.
  g.globalCompositeOperation='source-atop';
  weatherPavement(g);
  // Rubber streaks arc off the approach road into the loading bays.
  g.save();
  for(const side of [-1,1]){
    g.rotate(Math.PI);
    road([[3.86,-55],[3.86,-20]],.105,'#e6dab69f');
    road([[-3.86,-55],[-3.86,-20]],.105,'#e6dab69f');
    road([[4.13,-8.4],[4.13,8.4]],.09,'#f5b64992',[.55,.24]);
    g.setLineDash([]);
    for(const r of [4.8,6.7]){
      for(let i=0;i<5;i++){
        g.strokeStyle=i%2?'#110e1036':'#100c0d23';g.lineWidth=.071;
        g.beginPath();g.arc(7.25,-6.15,r+.08*i,Math.PI*.53,Math.PI*1.16);g.stroke();
      }
    }
    for(let i=0;i<3;i++){
      const z=6.1*(i-1);
      road([[6.5,z-.39],[6.9,z],[6.5,z+.39]],.16,'#ffca52b8');
      road([[6.07,z-.39],[6.47,z],[6.07,z+.39]],.16,'#ffca52b8');
    }
  }
  g.restore();
  for(let i=0;i<48000;i++){
    g.fillStyle=i%2?'#151b191e':'#ffffed16';
    g.fillRect(rnd(-55,55),rnd(-55,55),.065,.08);
  }
});
yardMap.encoding=THREE.sRGBEncoding;
function depotRoof(label,accent){
  const map=canvasTexture(512,(g,s)=>{
    g.fillStyle='#475158';g.fillRect(0,0,s,s);
    for(let i=0;i<s;i+=24){
      g.fillStyle='#363d44';g.fillRect(i,0,4,s);
      g.fillStyle='#677175';g.fillRect(i+4,0,3,s);
    }
    for(let y=52;y<s;y+=51){
      g.fillStyle='#222f38';g.fillRect(0,y,s,2);
      g.fillStyle='#899190';g.fillRect(0,y+2,s,1);
      for(let x=5;x<s;x+=24)g.fillRect(x,y-3,3,2);
    }
    g.fillStyle=accent;g.fillRect(0,105,s,18);g.fillRect(0,389,s,18);
    g.fillStyle='#e2e1ca';g.textAlign='center';g.font='bold 150px monospace';
    g.fillText(label,s/2,300);
    g.fillStyle='#1f2d34';g.fillRect(0,0,14,s);g.fillRect(s-14,0,14,s);
    for(let y=10;y<s;y+=24){
      g.fillStyle='#c4c6ab';g.fillRect(4,y,6,3);g.fillRect(s-10,y,6,3);
    }
    for(const y of [125,369]){
      for(let x=55;x<460;x+=52){
        g.fillStyle='#253238';g.fillRect(x,y,46,18);
        g.fillStyle='#78939c';g.fillRect(x+3,y+4,40,12);
      }
    }
    agePanel(g,s,label==='A7'?214:937);
  });
  map.encoding=THREE.sRGBEncoding;
  return map;
}
const depotRoofs=[depotRoof('A7','#dfa04a'),depotRoof('B7','#70c1bd')];
const dockWall=canvasTexture(1024,(g,s)=>{
  // Three rolling bays, clerestory glass and cast concrete kick plates.
  g.scale(s/1024,s/256);
  function rect(color,x,y,w,h){g.fillStyle=color;g.fillRect(x,y,w,h);}
  const rand=seededVisuals(805);
  rect('#738087',0,0,1024,256);
  for(let x=0;x<1024;x+=10){
    rect('#3d484c',x,0,3,256);rect('#a8b2ad',x+3,0,1,256);
  }
  rect('#353f42',0,0,1024,14);rect('#b7b1a1',0,15,1024,2);
  rect('#2b3333',0,196,1024,60);rect('#8a8982',0,200,1024,56);
  for(let x=0;x<1024;x+=24){
    rect('#212c30',x,21,24,22);
    rect(rand()<.13?'#8d8262':'#536970',x+2,24,20,15);
    rect('#9fbbc3',x+2,25,20,2);rect('#292e2f',x+2,35,20,1);
  }
  for(const [i,x] of [146,512,878].entries()){
    rect('#141b1e',x-95,60,190,196);
    for(let y=81;y<254;y+=11){
      rect('#535f62',x-87,y,174,10);rect('#849496',x-87,y,174,1.4);
      rect('#343d40',x-87,y+7,174,2.8);
    }
    for(let j=-2;j<=2;j++){
      rect('#172025',x+j*32-14,122,28,17);
      rect('#70888e',x+j*32-12,124,24,11);
      rect('#425459',x+j*32-12,128,24,7);
    }
    for(const d of [-1,1]){
      rect('#1a1a19',x+d*93-5,82,10,174);
      for(let y=170;y<256;y+=19)rect('#e3a234',x+d*93-5,y,10,9);
    }
    rect('#242322',x-27,43,54,23);rect('#f4c060',x-25,45,50,19);
    g.fillStyle='#202725';g.font='900 17px monospace';g.textAlign='center';
    g.fillText('0'+(i+1),x,60);
    rect('#151e22aa',x-95,75,190,20);
    g.font='900 78px Arial Black, sans-serif';
    g.fillStyle='#0d161bb8';g.fillText('0'+(i+1),x+2,218);
    g.fillStyle='#fff2c0dc';g.fillText('0'+(i+1),x,215);
    for(let y=147;y<221;y+=11)rect('#1c2828a3',x-56,y,112,2);
    for(const d of [-1,1])rect('#ffb645df',x+d*65-6,168,12,36);
    for(let j=0;j<60;j++){
      rect('#42342d59',x-86+rand()*172,142+rand()*87,1+rand()*5,.4+rand()*2);
    }
    rect('#151917',x+105,143,17,27);rect('#cb5336',x+109,147,9,6);
    rect('#ffcf67',x+109,157,9,6);
  }
  for(const x of [322,688]){
    rect('#1e282c',x-24,93,48,59);
    for(let y=96;y<151;y+=7)rect('#8f9993',x-21,y,42,3);
  }
  agePanel(g,s,671);
});
dockWall.encoding=THREE.sRGBEncoding;dockWall.anisotropy=4;
const fanMap=canvasTexture(256,(g,s)=>{
  g.fillStyle='#242e32';g.fillRect(0,0,s,s);g.translate(128,128);
  g.strokeStyle='#8a9898';g.lineWidth=8;
  g.beginPath();g.arc(0,0,109,0,TAU);g.stroke();
  for(let i=0;i<8;i++){
    g.rotate(TAU/8);
    g.fillStyle='#536268';g.beginPath();g.moveTo(0,0);g.lineTo(24,96);g.lineTo(-20,96);g.lineTo(-30,55);g.fill();
  }
  g.strokeStyle='#12191eda';g.lineWidth=3;
  for(let r=34;r<108;r+=14){g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();}
  g.fillStyle='#b7c0b8';g.beginPath();g.arc(0,0,24,0,TAU);g.fill();
});
fanMap.encoding=THREE.sRGBEncoding;

function buildDepot(){
  const pavement=new THREE.Mesh(new THREE.PlaneGeometry(110,110),
    terrainMaterial(yardMap,110,.5));
  pavement.rotation.x=-Math.PI/2; pavement.position.y=.035;
  pavement.renderOrder=1;
  pavement.receiveShadow=true; worldGroup.add(pavement);
  function block(x,y,z,w,h,d,material){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  const frames=[],pipes=[],lines=[],guards=[];
  const vent=enamel(0x303a40,.31,.71),rim=enamel(0x899191,.32,.54);
  const dock=new THREE.MeshStandardMaterial({map:dockWall,metalness:.18,roughness:.64});
  dock.onBeforeCompile=shader=>{
    shader.uniforms.lamps=nightLight;
    shader.fragmentShader='uniform float lamps;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec2 st=vec2(vUv.x,1.-vUv.y)*vec2(1024.,256.);
      float pane=mod(st.x,24.);
      float row=step(24.,st.y)*step(st.y,39.)*step(2.,pane)*step(pane,22.);
      float lit=step(.45,fract(floor(st.x/72.)*.713));
      float offset=mod(st.x-512.+183.,366.)-183.;
      vec2 cone=vec2(offset/(49.+st.y*.28),(st.y-68.)/127.);
      float spill=max(0.,1.-dot(cone,cone))*step(68.,st.y);
      totalEmissiveRadiance+=lamps*vec3(1.,.59,.21)*
        (row*lit*diffuseColor.g*6.+spill*spill*diffuseColor.g*4.);
    `);
    // Clerestory windows and five small panes on each roll-up door.
    surfaceLight.glass(shader,`max(row,step(abs(offset),77.)*step(abs(mod(offset+16.,32.)-16.),12.)*
      step(124.,st.y)*step(st.y,135.))`,`
      st.y<60.?vec2((pane-2.)/20.,(39.-st.y)/15.):
               vec2((mod(offset+16.,32.)-4.)/24.,(135.-st.y)/11.)`);
  };
  worldGroup.add(depotVapor);
  const fan=new THREE.MeshLambertMaterial({map:fanMap});
  const duct=new THREE.CylinderGeometry(.4,.45,1.6,10);
  const cap=new THREE.CylinderGeometry(.47,.47,.2,10);
  const warning=new THREE.MeshBasicMaterial({color:0xff9833});
  for(const side of [-1,1]){
    const x=side*12;
    const siding=enamel(side<0?0xc48f5e:0x50898c,.22,.67);
    const hall=block(x,1.6,0,8,3.2,17,[dock,dock,siding,siding,siding,siding]);
    addBlocker(x,0,4,8.5,3.2,'building',hall);
    const roof=weatherRoof(new THREE.MeshStandardMaterial({map:depotRoofs[side<0?0:1],metalness:.2,roughness:.55}));
    worldGroup.add(block(x,3.28,0,8.1,.16,17.1,[rim,rim,roof,rim,rim,rim]));
    // Trussed rain canopies, downpipes, concrete pilasters and service lines.
    // Keep fixtures flush with each warehouse's existing collision envelope.
    for(const d of [-1,1]){
      const edge=x+d*4;
      for(const z of [-8.32,-3.05,3.05,8.32]){
        frames.push([edge,1.58,z,.19,3.16,.17]);
        pipes.push([edge+d*.103,1.57,z+.14,.086,3.08,.086]);
        for(const y of [.4,1.4,2.45])frames.push([edge+d*.098,y,z+.14,.12,.06,.14]);
      }
      for(const z of [-6.1,0,6.1]){
        for(const off of [-1.63,1.63]){
          frames.push([edge+d*.09,1.24,z+off,.22,2.48,.105],
            [edge+d*.24,2.36,z+off,.07,.61,.07,0,0,-d*.68]);
          guards.push([edge+d*.18,.42,z+off,.17,.84,.17]);
          for(const y of [.34,.62])frames.push([edge+d*.18,y,z+off,.18,.12,.18]);
        }
        frames.push([edge+d*.17,2.54,z,.62,.08,3.54],[edge+d*.42,2.56,z,.11,.16,3.54]);
      }
      // Electrical cabinets between the bays, with conduits and safety tags.
      for(const z of [-3.67,3.67]){
        frames.push([edge+d*.07,1.23,z,.16,.91,.65]);
        pipes.push([edge+d*.16,1.23,z,.042,.81,.56]);
        guards.push([edge+d*.19,1.39,z,.038,.18,.32]);
        for(const off of [-.17,.17])pipes.push([edge+d*.064,2.41,z+off,.073,1.49,.07]);
        for(let i=0;i<3;i++)frames.push([edge+d*.183,1+i*.074,z,.04,.031,.39]);
      }
      // Two elevated steam pipes on the narrower service side of each roof.
      const px=x-side*2.77+d*.17;
      lines.push([px,3.63,0,.12,12.6,.12,Math.PI/2]);
      for(let z=-6;z<=6;z+=2)frames.push([px,3.46,z,.25,.21,.11]);
      for(const z of [-6.31,6.31])pipes.push([px,3.46,z,.22,.48,.24]);
      for(let j=0;j<13;j++){
        const z=-7.8+j*1.3;
        frames.push([x+d*3.86,3.6,z,.044,.56,.044]);
      }
      for(const y of [3.59,3.85])pipes.push([x+d*3.86,y,0,.044,.043,15.7]);
    }
    for(const sign of [-1,1]){
      worldGroup.add(block(x,3.6,sign*6.4,4.6,.5,2,rim),
        block(x,1.2,sign*8.53,4.8,2.4,.08,vent),
        block(x,2.52,sign*8.58,5,.2,.25,siding),
        block(x+sign*3.7,3.52,0,.45,.26,17.1,vent));
      for(const offset of [-1,1]){
        worldGroup.add(block(x+offset*1.1,3.9,sign*6.4,1.82,.14,1.82,[vent,vent,fan,vent,vent,vent]));
      }
      // Recessed grille, louvres and hazard corners on the end shutters.
      for(const d of [-1,1]){
        const u=x+2.44*d;
        frames.push([u,1.22,sign*8.59,.18,2.44,.17]);
        guards.push([u,.61,sign*8.69,.19,1.22,.075]);
        for(const y of [.35,.77,1.14])frames.push([u,y,sign*8.74,.2,.16,.05]);
      }
      for(let i=0;i<13;i++)pipes.push([x,.19+i*.17,sign*8.593,4.68,.041,.067]);
      frames.push([x,1.63,sign*8.65,3.64,.43,.09]);
      for(let i=-2;i<=2;i++)pipes.push([x+i*.71,1.63,sign*8.71,.58,.27,.05]);
      const chimney=new THREE.Mesh(duct,vent),band=new THREE.Mesh(cap,warning);
      chimney.position.set(x+side*3,4.1,sign*6.95);
      band.position.set(chimney.position.x,4.72,chimney.position.z);
      chimney.castShadow=true;
      worldGroup.add(chimney,band);
    }
    for(const z of [-6.1,0,6.1]){
      worldGroup.add(block(x-side*4.15,2.55,z,.42,.27,3.3,siding),
        block(x-side*4.2,2.7,z,.23,.06,1.3,warning));
    }
  }
  partsBatch(worldGroup,vent,frames);
  partsBatch(worldGroup,rim,pipes);
  partsBatch(worldGroup,enamel(0xa75f37,.31,.65),lines,true,new THREE.CylinderGeometry(1,1,1,10));
  partsBatch(worldGroup,enamel(0xf0ad36,.21,.62),guards);
}

// Switchyard 12. Stagger the sidings across the crossing, leaving clear
// north/south routes between trains. All car details share one box geometry.
const railLines=[-28,-11,11,28];
const freightCars=[
  [-28,-22,1],[-28,12,0],[-11,-11,0],[-11,20,2],
  [11,-20,1],[11,11,0],[28,-12,2],[28,22,1]
];
const frontlineRoads=[
  [[0,96],[82,96],[96,82],[96,-82],[82,-96],[-82,-96],[-96,-82],[-96,82],[-82,96],[0,96]],
  [[0,-96],[0,-55]],[[0,55],[0,96]],[[55,0],[96,0]],[[-96,0],[-55,0]]
];
const extendedRails=[...railLines,-63,63],outerCrossings=[-68,0,68];
function paintRails(g,rect,r,tracks,crossings){
  rect('#5d7075',-r,-r,r*2,r*2);
  for(let i=-Math.floor(r/5.5)*5.5;i<r;i+=5.5){
    rect('#394952',i,-r,.055,r*2);rect('#394952',-r,i,r*2,.055);
  }
  for(const x of tracks){
    rect('#3d4a50',x-2.7,-r,5.4,r*2);
    for(let z=-r;z<=r;z+=.95){
      rect('#262d33',x-2,z,4,.48);rect('#685a4c',x-2,z,4,.34);
    }
    for(const sign of [-1,1]){
      rect('#ffc458',x+sign*3.35,-r,.12,r*2);
      rect('#22292f',x+sign*1.32-.18,-r,.36,r*2);
      rect('#a8bdc1',x+sign*1.32-.08,-r,.16,r*2);
    }
  }
  const first=2-4*Math.floor((r+2)/4);
  for(const sign of [-1,1]){
    rect('#d4ded8',sign*4,-r,.13,r*2);
    for(let z=first;z<r;z+=4)rect('#aabdbd',sign*36,z,.22,2);
  }
  for(const row of crossings){
    rect('#36434a',-r,row-4.5,r*2,9);
    for(const z of [-4.4,4.25])rect('#bacbc9',-r,row+z,r*2,.15);
    for(let x=first;x<r;x+=4)rect('#ffe19e',x,row-.08,2,.16);
    for(const x of tracks){
      rect('#212d32',x-2.4,row-4.5,4.8,9);
      for(const sign of [-1,1]){
        rect('#a8bdc1',x+sign*1.32-.08,row-4.5,.16,9);
        for(let i=0;i<9;i++){
          g.save();g.translate(x+sign*3.05,row+i-4);g.rotate(.6);
          rect('#ffd16a',-.59,-.22,1.18,.44);g.restore();
        }
      }
    }
  }
}
let railTextures;
function paintRailYard(){
  const floor=canvasTexture(2048,(g,s)=>{
    g.scale(s/110,s/110);g.translate(55,55);
    function rect(c,x,z,w,h){g.fillStyle=c;g.fillRect(x,z,w,h);}
    paintRails(g,rect,CLASSIC_RADIUS,railLines,[0]);
    for(const sign of [-1,1]){
      g.save();g.rotate(sign===1?0:Math.PI);
      g.fillStyle='#c1d3d6';g.textAlign='center';g.font='bold 1.15px monospace';
      g.fillText('YARD',0,-10.1);g.font='bold 4.3px monospace';g.fillText('12',0,-6.45);
      for(let i=0;i<3;i++){
        g.beginPath();g.moveTo(-1.75,-13-i*1.3);g.lineTo(0,-13.8-i*1.3);g.lineTo(1.75,-13-i*1.3);
        g.strokeStyle='#91b5bb';g.lineWidth=.4;g.stroke();
      }
      g.restore();
    }
    for(const [x,z] of freightCars)rect('#192528ab',x-2.4,z-6,4.8,12);
    weatherPavement(g);
    for(let i=0;i<60000;i++)rect(i%2?'#10182029':'#e8f2ef20',rnd(-55,55),rnd(-55,55),.09,.09);
  });
  const roofs=['#c05131','#387989','#aa752c'].map((color,i)=>canvasTexture(512,(g,s)=>{
    g.fillStyle=color;g.fillRect(0,0,s,s);
    for(let y=12;y<s-8;y+=17){
      g.fillStyle='#1d242952';g.fillRect(13,y,s-26,6);
      g.fillStyle='#ffefe634';g.fillRect(13,y+6,s-26,2);
    }
    g.fillStyle='#172731';g.fillRect(32,174,448,164);
    g.strokeStyle='#c9d3c9';g.lineWidth=4;g.strokeRect(40,178,432,156);
    g.translate(256,256);g.scale(1,.4);g.fillStyle='#f5efdb';g.textAlign='center';
    g.font='bold 154px monospace';g.fillText(['R4','C8','F2'][i],0,50);
    agePanel(g,s,701+i);
  }));
  for(const map of [floor,...roofs])map.encoding=THREE.sRGBEncoding;
  roads.weather(floor,CLASSIC_RADIUS,true);
  return {floor,roofs};
}
function buildRailYard(){
  railTextures ??= paintRailYard();
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(110,110),
    terrainMaterial(railTextures.floor,110,.5));
  floor.rotation.x=-Math.PI/2;floor.position.y=.035;floor.receiveShadow=true;
  floor.renderOrder=1;
  worldGroup.add(floor);
  const rails=[],clamps=[];
  const extended=ARENA>CLASSIC_RADIUS;
  const runs=extended?[[4.5,63.5],[72.5,ARENA]]:[[4.5,CLASSIC_RADIUS]];
  for(const x of extended?extendedRails:railLines){
    for(const side of [-1,1]){
      const rx=x+1.32*side;
      for(const [start,end] of runs)for(const sign of [-1,1]){
        rails.push([rx,.088,sign*(start+end)/2,.135,.09,end-start]);
      }
      // Extra sidings use painted ties to keep the instanced detail budget flat.
      if(Math.abs(x)<CLASSIC_RADIUS){
        for(let z=-54.8;z<55;z+=.95)if(Math.abs(z)>4.5)clamps.push([rx,.07,z,.39,.068,.16]);
      }
    }
  }
  partsBatch(worldGroup,enamel(0xadb5b5,.38,.44),rails,false);
  partsBatch(worldGroup,enamel(0x6c4b36,.23,.69),clamps,false);
  const box=new THREE.BoxGeometry(1,1,1);
  const material=color=>enamel(color,.19,.69);
  const base=material(0x232d36),steel=material(0x879597),yellow=material(0xffc14c);
  const bodies=[0xb6442c,0x236673,0x986424].map(material);
  const tops=railTextures.roofs.map(map=>weatherRoof(new THREE.MeshLambertMaterial({map})));
  for(const [x,z,id] of freightCars){
    const group=new THREE.Group();
    group.position.set(x,0,z);
    function part(px,y,pz,w,h,d,mat){
      const m=new THREE.Mesh(box,mat);
      m.position.set(px,y,pz);m.scale.set(w,h,d);
      m.receiveShadow=m.castShadow=true;
      group.add(m);
    }
    const body=bodies[id];
    part(0,.52,0,4,.6,11.6,base);
    part(0,1.98,0,3.8,2.4,10.4,[body,body,tops[id],body,body,body]);
    for(const end of [-1,1]){
      part(0,.91,end*5.48,3.75,.15,.36,yellow);
      part(0,1.96,end*5.21,.09,2.32,.08,base);
      for(const side of [-1,1]){
        part(side*1.83,1.99,end*5.16,.2,2.52,.21,steel);
        part(side*.79,1.95,end*5.23,.1,2.15,.08,steel);
      }
    }
    addBlocker(x,z,2,5.8,3.2,'freight',group);
  }
}

// The central court keeps its original coordinates and seed stream. Eight
// additional structures create a second route around each side, with a clear
// perimeter for arrivals. The field randomizes these independently of the core.
function buildOuterSectors(){
  const rand=seededVisuals(state.seed^0x6ad47);
  const yard=state.arena==='yard',depot=state.arena==='depot';
  for(const side of [-1,1])for(const end of [-1,1]){
    const put=(x,z,hw,hd,h)=>addBlocker(side*x,end*z,hw,hd,h,
      yard?'freight':'building',null,{sector:true});
    if(yard){
      put(side===end?11:28,59.5,2,3.9,3.2);
      put(63,side===end?30:16,2,5.8,3.2);
    }else if(depot){
      put(59,side===end?26:39,3.1,6.7,3.6);
      put(side===end?39:26,59,6.7,3.1,3.6);
    }else{
      put(60+rand()*9,15+rand()*27,2.9,4.5,3.2+rand());
      put(15+rand()*27,60+rand()*9,4.5,2.9,3.2+rand());
    }
  }
  if(state.large){
    // Symmetric supply yards screen the outer lanes. Leave both polar
    // landing zones and the full perimeter open to vehicles and base sites.
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const wing=sx*sz;
      const jitter=depot || yard?0:rand()*4;
      addBlocker(sx*(82+jitter),sz*(22+wing*6),3.1,6.1,4,'building',null,{sector:true,tower:true});
      addBlocker(sx*(30+wing*4),sz*(81+jitter),5.2,2.8,3.8,'building',null,{sector:true});
      addBlocker(sx*72,sz*76,3,4,3.2,'rock',null,{grove:true});
      if(yard)addBlocker(sx*63,sz*88,2,5.2,3.2,'freight',null,{sector:true});
    }
  }
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(2*ARENA,2*ARENA),
    terrainMaterial(sectorMap(),2*ARENA,.5));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=.021;
  floor.receiveShadow=true;
  floor.renderOrder=1;
  worldGroup.add(floor);
}

// Reuse one outer terrain texture and its half-metre surface mask on redeploy.
// Both are generated from the same painted apron and road markings.
let outerMap,outerKey,outerPaving;
function sectorMap(){
  const key=ARENA+'-'+(state.arena==='random'?'field-'+state.seed:state.arena);
  if(outerKey===key)return outerMap;
  outerKey=key;
  const span=2*ARENA;
  if(!outerMap){
    outerMap=canvasTexture(1024,()=>{});
    outerMap.encoding=THREE.sRGBEncoding;
  }
  const canvas=outerMap.image,g=canvas.getContext('2d');
  g.clearRect(0,0,canvas.width,canvas.height);
  g.save();
  g.scale(canvas.width/span,canvas.height/span);g.translate(ARENA,ARENA);
  function rect(color,x,z,w,d){
    g.fillStyle=color;g.fillRect(x,z,w,d);
  }
  function line(points,width,color,dashes=[]){
    g.beginPath();
    for(const [x,z] of points)g.lineTo(x,z);
    g.lineWidth=width;g.strokeStyle=color;g.setLineDash(dashes);g.stroke();
  }
  if(state.arena==='depot'){
    const ring=[[0,-67],[60,-67],[67,-60],[67,60],[60,67],[-60,67],[-67,60],[-67,-60],[-60,-67],[0,-67]];
    const roads=[ring,[[0,-67],[0,67]],[[-67,0],[67,0]]];
    for(const [w,c] of [[8.8,'#99927b'],[8,'#515653']]){
      for(const road of roads)line(road,w,c);
    }
    for(const road of roads)line(road,.19,'#dec689',[1.8,1.45]);
    for(let j=0;j<4;j++){
      g.save();g.rotate(j*Math.PI/2);
      rect('#74786f',-6,-72,12,10);
      g.font='bold 4.7px monospace';g.textAlign='center';g.fillStyle='#e3d9b8';
      g.fillText(['N 07','E 07','S 07','W 07'][j],0,-65.7);
      for(const side of [-1,1])for(let i=0;i<4;i++){
        rect('#efb030',side*6-.12,-71+i*2,.28,1.25);
        rect('#fbf0d8',side*4-.17,-61+i*1.65,.34,1);
      }
      g.restore();
    }
  }
  if(state.arena==='yard')paintRails(g,rect,ARENA,extendedRails,outerCrossings);
  if(state.large){
    // The bypass and radial spurs use the same coordinates as the minimap.
    for(const road of frontlineRoads){
      line(road,8.7,'#978f79');
    }
    for(const road of frontlineRoads)line(road,8,'#454e51');
    for(const road of frontlineRoads)line(road,.23,'#eed591',[2,1.6]);
    for(const sign of [-1,1]){
      g.save();
      if(sign<0)g.rotate(Math.PI);
      // Mark the rear loading apron and striped approaches on both sides.
      rect('#525d5e',-19,88,38,16);
      rect('#222c34',-18,89,36,14);
      rect('#354248',-17.7,89.3,35.4,13.4);
      for(const side of [-1,1]){
        for(let i=0;i<8;i++){
          g.save();g.translate(17*side,90+i*1.7);g.rotate(.64);
          rect('#e9b14a',-.8,-.24,1.6,.48);g.restore();
        }
        rect('#93abaf',side*5,89,.18,13.6);
      }
      g.restore();
    }
  }
  for(const o of obstacles){
    if(!o.sector)continue;
    const {x,z,hw,hd}=o;
    if(o.kind==='building'){
      rect('#827b6b',x-hw-2,z-hd-2,hw*2+4,hd*2+4);
      for(const side of [-1,1]){
        for(let i=-5;i<=5;i++){
          g.save();
          if(hd>hw)g.translate(x+side*(hw+1),z+i);
          else g.translate(x+i,z+side*(hd+1));
          g.rotate(.74);rect('#e4af46',-.6,-.15,1.2,.3);g.restore();
        }
      }
    }
    rect('#10161f98',x-hw-.42,z-hd-.42,2*hw+.84,2*hd+.84);
  }
  // The higher Classic surface overlaps by one metre to hide mip seams.
  const center=CLASSIC_RADIUS-1;
  g.clearRect(-center,-center,2*center,2*center);
  g.restore();
  outerMap.needsUpdate=true;
  if(state.arena==='yard')return roads.weather(outerMap,ARENA,true);
  const mask=document.createElement('canvas');
  mask.width=mask.height=span*2;
  const ctx=mask.getContext('2d');
  ctx.drawImage(canvas,0,0,mask.width,mask.height);
  outerPaving=ctx.getImageData(0,0,mask.width,mask.height).data;
  return roads.weather(outerMap,ARENA);
}

function resetWorld(){
  battlefieldWear.reset();
  // Barrels may already be detached. Both meshes use only shared assets.
  impacts.clear();
  fronts.clear();
  fieldEffects.reset();
  depotVapor.removeFromParent();
  disposeObj(worldGroup,[outskirts.paint,lampGlass,glowPool,roofMat,barrelGeo,bandGeo,barrelMat,barrelBand]);
  worldGroup.clear();
  obstacles.length=0;
  buildWorld();
}

function buildWorld(){
  // Only layout generation consumes this stream. Audio, particles and Three.js
  // UUIDs can draw from Math.random without changing a replayed map.
  let seed=state.seed;
  function range(low,high){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return low+(high-low)*seed/4294967296;
  }
  buildGround();
  buildWalls();
  if(battlefields.active())battlefields.build();
  else{
    if(state.arena==='depot') buildDepot();
    else if(state.arena==='yard') buildRailYard();
    else buildBuildings(range);
    buildRocks(range);
    buildBarrels(range);
    if(ARENA>CLASSIC_RADIUS)buildOuterSectors();
  }
  landscape.build();
  surfaceLight.bake();
  if(battlefields.active()){
    landmarks.build();
    frontArt.build();
  }
  else industrialDetail();
  rebuildProps();
}
