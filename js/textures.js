'use strict';
/* IRON PATROL — textures.js */
// ---------------- procedural textures ----------------
function canvasTexture(size, draw, repeat){
  const c=document.createElement('canvas'); c.width=c.height=size;
  draw(c.getContext('2d'),size);
  const tx=new THREE.CanvasTexture(c);
  if(repeat){ tx.wrapS=tx.wrapT=THREE.RepeatWrapping; tx.repeat.set(repeat,repeat); }
  return tx;
}
const groundTex = canvasTexture(512,(g,s)=>{
  const rand=seededVisuals(410);
  g.fillStyle='#58603e';g.fillRect(0,0,s,s);
  // Flecks of leaf litter and small clumps of grass catch the sun on one edge.
  for(let i=0;i<11000;i++){
    const x=rand()*s,y=rand()*s;
    g.fillStyle=i%3?'#282c1d76':'#a5926a9e';
    g.fillRect(x,y,1+rand()*2,1+rand()*3);
  }
  for(let i=0;i<850;i++){
    const x=rand()*s,y=rand()*s;
    const h=1.5+rand()*3.4;
    g.strokeStyle=i%3?'#3c412268':'#b0ac6b86';
    g.beginPath();
    for(let k=-1;k<=1;k++){
      g.moveTo(x,y);
      g.lineTo(x+k*h*.49+rand(),y-h*rand());
    }
    g.stroke();
  }
},26);
groundTex.encoding=THREE.sRGBEncoding;
const glowTex = canvasTexture(64,(g,s)=>{
  const r=g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
  r.addColorStop(0,'rgba(255,255,255,1)');
  r.addColorStop(0.4,'rgba(255,255,255,0.55)');
  r.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=r; g.fillRect(0,0,s,s);
});

// ================================================================
// WORLD
// ================================================================
const worldGroup = new THREE.Group();
scene.add(worldGroup);

