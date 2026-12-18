'use strict';
// Wrap one seeded industrial silhouette around the valley. Red stores the
// shape, green the lit windows and beacons, blue the sun-facing surfaces.
function makeSkyline(){
  const c=document.createElement('canvas');
  c.width=4096;c.height=256;
  const g=c.getContext('2d'),random=seededVisuals(3771);
  g.translate(0,256);g.scale(1,-1);
  const iron='#ff0000',face='#ff00bd',light='#ffff00';
  function rect(x,y,w,h,color=iron){g.fillStyle=color;g.fillRect(x,y,w,h);}
  function line(x,y,x2,y2,width=1.4){
    g.strokeStyle=iron;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();
  }
  function mill(x){
    for(let n=0;n<3;n++){
      const a=x+n*23,h=95+random()*54;
      line(a,0,a,h,8);rect(a-3,h-12,2,12,face);
      for(let j=1;j<=3;j++)rect(a-5,h-j*14,10,3);
      rect(a-5,h,10,3);rect(a-1,h+3,3,2,light);
      if(n)for(const y of [55,74])line(a-23,y,a,y,3);
    }
    for(let i=0;i<4;i++){
      const a=x-44+i*34,h=26+random()*38;
      rect(a,0,35,h);rect(a,0,6,h,face);rect(a+6,h,15,4);
      for(let j=0;j<5;j++)if(random()>.31)rect(a+8+j*5,h-7,3,2,light);
    }
  }
  function tower(x){
    for(const side of [-1,1]){
      line(x+side*14,0,x+side*3,82,2.4);
      line(x+side*3,82,x+side*9,105);
      line(x+side*9,105,x,124);
      for(let i=0;i<5;i++)line(x+side*(14-2*i),16*i,x-side*(12-2*i),16*i);
      for(const y of [85,103]){
        line(x,y,x+side*26,y,2.7);line(x,y+10,x+side*26,y);line(x+side*23,y,x+side*23,y-6,2);
      }
    }
  }
  function wires(x){
    tower(x);tower(x+192);
    for(const y of [79,97])for(const dx of [-23,23]){
      g.lineWidth=1.1;g.beginPath();g.moveTo(x+dx,y);
      g.quadraticCurveTo(x+96+dx,y-40,x+192+dx,y);g.stroke();
    }
  }
  function waterTank(x){
    for(const d of [-1,1]){
      line(x+d*10,0,x+d*10,65,3);line(x+d*10,20,x-d*10,62);
      line(x+d*18,88,x,97,4);
    }
    rect(x-16,63,32,25);rect(x-13,63,5,25,face);rect(x-18,62,36,3);rect(x-18,86,36,3);
  }
  for(const x of [104,620,1290,1940,2690,3140,3730])mill(x);
  for(const x of [277,786,1466,2115,2850,3400])wires(x);
  for(const x of [519,1180,1850,2580,3270,3950])waterTank(x);
  const map=new THREE.CanvasTexture(c);
  map.wrapS=THREE.RepeatWrapping;
  return map;
}

// A circular height profile for distant peaks. Red holds the crest, green
// and blue hold the slope at two scales. Use linear samples without mips
// so the wrap in the camera's azimuth doesn't blur a strip at due west.
function mountainProfile(){
  const width=4096,rand=seededVisuals(991),heights=new Float32Array(width);
  for(let span=256;span>=2;span/=2){
    const knots=Array.from({length:width/span},()=>rand()-.5);
    for(let x=0;x<width;x++){
      const i=Math.floor(x/span),f=x/span-i;
      heights[x]+=lerp(knots[i],knots[(i+1)%knots.length],f)*.49*(span/256)**.74;
    }
  }
  const data=new Uint8Array(width*4);
  for(let x=0;x<width;x++){
    const rise=d=>heights[(x+d)%width]-heights[(x+width-d)%width];
    data[4*x]=255*clamp(.53+heights[x],0,1);
    data[4*x+1]=255*clamp(.5+rise(20)*3,0,1);
    data[4*x+2]=255*clamp(.5+rise(5)*8,0,1);
    data[4*x+3]=255;
  }
  const map=new THREE.DataTexture(data,width,1);
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.wrapS=THREE.RepeatWrapping;
  map.needsUpdate=true;
  return map;
}
