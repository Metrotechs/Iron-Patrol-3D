'use strict';
// Weather the actual road paint once. Surface classification uses the original
// footprint so small chips and loose stones never change a tyre or audio cue.
const roads=(()=>{
  const shoulders=new WeakMap();
  function weather(map,r,rail=false){
    const canvas=map.image,g=canvas.getContext('2d');
    const rnd=seededVisuals(rail?526:349);
    const pixels=canvas.width/(2*r);
    g.save();
    g.setTransform(pixels,0,0,pixels,canvas.width/2,canvas.height/2);
    g.setLineDash([]);
    if(rail && r===CLASSIC_RADIUS){
      g.clearRect(-54,6,13,48);g.clearRect(41,6,13,48);
      g.clearRect(-54,-54,13,48);g.clearRect(41,-54,13,48);
    }
    // Shrink the mask first. Only the boundary needs fine work, including
    // diagonal corners, intersections and the aprons around freight buildings.
    const mask=document.createElement('canvas');
    const n=mask.width=mask.height=512;
    const ctx=mask.getContext('2d');
    ctx.drawImage(canvas,0,0,n,n);
    const ink=ctx.getImageData(0,0,n,n).data;
    const pitch=r*2/n,edge=[];
    for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
      const k=(j*n+i)*4+3;
      if(ink[k]<128 || (ink[k-4]>=128 && ink[k+4]>=128 &&
          ink[k-4*n]>=128 && ink[k+4*n]>=128))continue;
      const x=(i+.5)*pitch-r,z=(j+.5)*pitch-r;
      if(r>CLASSIC_RADIUS && Math.max(Math.abs(x),Math.abs(z))<55)continue;
      edge.push({x,z});
    }
    shoulders.set(map,edge);
    g.globalCompositeOperation='source-atop';
    g.lineCap=g.lineJoin='round';
    function split(x,z,a,length,count,branch){
      const path=new Path2D();
      path.moveTo(x,z);
      for(let i=0;i<count;i++){
        a+=(rnd()-.5)*1.23;
        const seg=length*(.42+rnd());
        x+=Math.cos(a)*seg;z+=Math.sin(a)*seg;
        path.lineTo(x,z);
        if(!branch && i>0 && i<count-1 && rnd()<.29){
          split(x,z,a+(rnd()<.5?1.04:-1.04),length*.58,4+Math.floor(5*rnd()),true);
        }
      }
      // Offset sun-bleached aggregate from the darker fracture below.
      g.lineWidth=branch?.065:.19;
      g.strokeStyle='#130e0b38';g.stroke(path);
      if(!branch){
        g.translate(.046,.044);
        g.strokeStyle='#d7c5ac8c';g.lineWidth=.079;g.stroke(path);
        g.translate(-.046,-.044);
      }
      g.lineWidth=branch?.032:.05+rnd()*.038;
      g.strokeStyle=branch?'#120e0be6':'#130e0be0';g.stroke(path);
    }
    if(r===CLASSIC_RADIUS){
      for(const [x,z,a] of [[-3.67,-4.6,.27],[1.9,2.1,1.02],[-2.7,5.87,2.7],
        [5.78,.3,-.51],[-3.8,-24,.15],[.3,-31,-.23],[2,-40,.91],[-3,30,-1.1]]){
        split(x,z,a,.27,12,false);
      }
    }
    for(let i=0;i<Math.min(480,r*4);i++){
      const x=(rnd()*2-1)*r,z=(rnd()*2-1)*r;
      const k=Math.floor((z+r)/pitch)*n+Math.floor((x+r)/pitch);
      if(ink[4*k+3]>120)split(x,z,rnd()*TAU,.16+rnd()*.3,7+Math.floor(rnd()*13),false);
    }
    function fleck(x,z,w,h,color){
      g.fillStyle=color;
      g.beginPath();g.ellipse(x,z,w,h,rnd()*TAU,0,TAU);g.fill();
    }
    g.globalCompositeOperation='destination-out';
    for(const {x,z} of edge){
      const cut=.12+rnd()*.25+.11*Math.sin(x*2+z);
      fleck(x,z,cut,cut*(.6+rnd()*.7),'#000');
    }
    // A broken drainage strip. First lay small patches of dirt and worn
    // asphalt under the holes, then scatter chips across both sides.
    g.globalCompositeOperation='destination-over';
    const bed=['#89765e','#7e705b','#897764','#655e50','#948468'];
    for(const {x,z} of edge){
      const width=.39+pitch*.52+rnd()*.32+.16*Math.sin(x*1.4+z*.9);
      fleck(x,z,width,width*.92,bed[Math.floor(rnd()*bed.length)]);
    }
    g.globalCompositeOperation='source-over';
    const stone=['#eed4a492','#53493fd9','#d3c5aaaf','#373738a1','#b89368c6','#6e6354cc'];
    for(const {x,z} of edge){
      for(let i=0;i<12;i++){
        const size=.019+rnd()**2*.086,dx=x+(rnd()-.5)*1.66,dz=z+(rnd()-.5)*1.65;
        if(size>.061){g.fillStyle='#302d27b0';g.fillRect(dx-size,dz-.21*size,1.9*size,1.6*size);}
        fleck(dx,dz,size,size*(.58+rnd()*.4),stone[Math.floor(rnd()*stone.length)]);
      }
    }
    g.restore();
    map.needsUpdate=true;
    return map;
  }
  weather(yardMap,CLASSIC_RADIUS);
  return {weather,shoulders};
})();
