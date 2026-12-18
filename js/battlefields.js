'use strict';
// Each pair of positions is rotated about the centre. The centre crossing,
// base approaches and a full spawn belt remain open on all three map sizes.
const battlefields=(()=>{
  const maps={
    port:{
      sky:'rain',detail:'Container lanes',paint:'#ffba48',ground:'#59666e',
      cover:[[14,13,11,4,3],[14,-17,4,13,4.7],[32,13,4,12,4.7],[32,-13,12,4,3],
        [11,36,4,12,3],[30,35,12,4,4.7],[17,-35,12,4,3],[37,-33,4,11,4.7]],
      routes:[[[0,-47],[0,47]],[[-48,0],[48,0]],[[24,-48],[24,48]],[[-24,-48],[-24,48]],
        [[-48,25],[48,25]],[[-48,-25],[48,-25]]]
    },
    ashfall:{
      sky:'sunset',detail:'Broken city blocks',paint:'#ff8250',ground:'#514b4b',
      cover:[[15,15,10,9,5],[17,-17,9,11,4],[34,15,11,10,4],[34,-16,8,9,5],
        [14,35,9,10,4],[33,33,12,9,5],[18,-36,12,8,5],[38,-36,7,10,4]],
      routes:[[[0,-48],[0,48]],[[-48,0],[48,0]],[[25,-46],[25,46]],[[-25,-46],[-25,46]],
        [[-46,25],[46,25]],[[-46,-25],[46,-25]]]
    },
    arctic:{
      sky:'night',detail:'Frozen lake',paint:'#64eaff',ground:null,
      cover:[[20,13,8,7,4],[27,-10,7,7,3.6],[37,29,8,7,3.6],[15,-28,10,6,4],
        [10,39,7,7,3.6],[35,-34,7,10,4]],
      routes:[[[0,48],[0,25],[25,21],[46,17]],[[0,-48],[0,-25],[-25,-21],[-46,-17]]]
    },
    canyon:{
      sky:'dust',detail:'Sandstone passes',paint:'#ffd078',ground:null,
      cover:[[13,15,7,11,3.9],[23,30,10,8,4.4],[16,-22,10,8,3.7],[32,-12,7,9,4.6],
        [40,24,6,14,4],[30,-36,12,7,4.6],[9,40,6,9,3.6]],
      routes:[[[0,-48],[0,-25],[0,0],[0,25],[0,48]],[[-49,0],[49,0]],
        [[-48,-40],[-31,-24],[-24,-11],[-21,0],[-23,13],[-32,31],[-48,46]],
        [[48,40],[31,24],[24,11],[21,0],[23,-13],[32,-31],[48,-46]]]
    },
    foundry:{
      sky:'night',detail:'Casting floor',paint:'#ff6531',ground:'#434454',
      cover:[[16,13,13,7,4],[16,-13,12,7,4.4],[35,20,8,11,4.5],[35,-20,8,11,4],
        [18,33,7,12,4.5],[18,-33,7,12,4],[39,39,7,6,4],[39,-39,7,6,4]],
      routes:[[[0,-50],[0,50]],[[-50,0],[50,0]],[[27,-48],[27,48]],[[-27,-48],[-27,48]],
        [[-48,23],[48,23]],[[-48,-23],[48,-23]]]
    }
  };
  const active=()=>maps[state.arena];
  let asphalt,mask,last,lanes;
  function paved(x,z){
    if(Math.max(Math.abs(x),Math.abs(z))>=ARENA)return false;
    return mask[4*(Math.floor((x+ARENA)*2)+4*ARENA*Math.floor((z+ARENA)*2))+3]>120;
  }
  function routes(map){
    const paths=map.routes.slice();
    for(const r of [48,70,100]){
      if(r>ARENA)break;
      paths.push([[-r,-r],[r,-r],[r,r],[-r,r],[-r,-r]]);
    }
    if(ARENA>55){
      paths.push([[0,-ARENA],[0,ARENA]],[[-ARENA,0],[ARENA,0]]);
      if(state.large)paths.push(...frontlineRoads);
    }
    return paths;
  }
  function chart(g){
    for(const path of lanes){
      g.strokeStyle='#46616a';g.lineWidth=6;g.beginPath();
      for(const pt of path)g.lineTo(...pt);
      g.stroke();
    }
  }
  function paint(map){
    const key=state.arena+ARENA;
    if(last===key)return;
    last=key;
    lanes=routes(map);
    if(!asphalt){
      asphalt=canvasTexture(2048,()=>{});
      asphalt.encoding=THREE.sRGBEncoding;
    }
    const c=asphalt.image,g=c.getContext('2d'),span=2*ARENA;
    g.clearRect(0,0,c.width,c.height);
    g.save();g.scale(c.width/span,c.height/span);g.translate(ARENA,ARENA);
    const random=seededVisuals(137),city=map===maps.ashfall,ice=map===maps.arctic;
    const sand=map===maps.canyon,port=map===maps.port;
    function rect(color,x,z,w,d){g.fillStyle=color;g.fillRect(x,z,w,d);}
    function line(path,color,width,dash=[]){
      g.beginPath();for(const pt of path)g.lineTo(...pt);
      g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.stroke();
    }
    if(map.ground){
      rect(map.ground,-ARENA,-ARENA,span,span);
      for(let i=-ARENA;i<ARENA;i+=port?6:4){
        rect('#171b2690',i,-ARENA,.07,span);rect('#171b2690',-ARENA,i,span,.07);
        rect('#dadada52',-ARENA,i+.08,span,.06);
      }
    }
    g.lineJoin='round';
    for(const path of lanes)line(path,ice?'#aac4d4':sand?'#d2955d':city?'#a49a8b':'#888887',city?13:8.7);
    for(const path of lanes)line(path,ice?'#7999ae':sand?'#b87546':city?'#44434a':port?'#485862':'#383a46',city?10:8);
    for(const path of lanes){
      if(sand || ice){
        line(path,ice?'#deedf2aa':'#ffce8c77',3.8);
        line(path,ice?'#7d93a8':'#bd8250',2.8);
      }else{
        line(path,'#22253070',.58);
        line(path,map.paint,.19,[2.3,1.7]);
        if(city && path===lanes[0])for(const [x,z] of [[0,0],[25,0],[-25,0],[0,25],[0,-25]]){
          for(let j=-4;j<=4;j++){
            rect('#d6cdb675',x+j-.25,z+6,.48,1.8);
            rect('#d6cdb675',x+j-.25,z-7.8,.48,1.8);
          }
        }
      }
    }
    if(ice){
      // Fractures are painted below the specular layer. Ice is traversable.
      for(const [cx,cz,r] of [[42,-13,11],[-42,13,11],[0,0,17.8]]){
        g.save();g.translate(cx,cz);
        const grad=g.createRadialGradient(0,0,1,0,0,r);
        grad.addColorStop(0,'#347b95');grad.addColorStop(.78,'#5cabc4');grad.addColorStop(1,'#c5f5fa');
        g.beginPath();
        for(let i=0;i<42;i++){
          const a=TAU*i/42,l=r*(.94+.1*random());
          g.lineTo(Math.cos(a)*l,Math.sin(a)*l);
        }
        g.closePath();g.fillStyle=grad;g.fill();g.clip();
        for(let i=0;i<46;i++){
          let x=(random()*2-1)*r,z=(random()*2-1)*r,a=random()*TAU;
          const points=[[x,z]];
          for(let j=0;j<6;j++){
            a+=random()-.5;x+=Math.sin(a)*1.35;z+=Math.cos(a)*1.35;
            points.push([x,z]);
            if(j===3)line([[x,z],[x+Math.cos(a)*2,z-Math.sin(a)]],'#f0ffff88',.056);
          }
          line(points,'#143f6180',.17);line(points,'#e2ffffbc',.078);
        }
        g.restore();
      }
    }
    if(sand){
      // Wind-blown shoulders interrupt straight painted edges.
      g.save();g.globalCompositeOperation='destination-out';
      for(let i=0;i<950;i++){
        const x=(random()-.5)*span,z=(random()-.5)*span,r=.57+random()*2.6;
        const dust=g.createRadialGradient(x,z,0,x,z,r);
        dust.addColorStop(0,'#000000aa');dust.addColorStop(1,'#00000000');
        rect(dust,x-r,z-r,2*r,2*r);
      }
      g.restore();
    }
    if(!sand && !ice){
      for(const o of obstacles){
        if(!o.district)continue;
        const x=o.x-o.hw-.6,z=o.z-o.hd-.6;
        rect('#191919a8',x,z,2*o.hw+1.2,2*o.hd+1.2);
        if(!city)line([[x,z],[o.x+o.hw+.6,z],[o.x+o.hw+.6,o.z+o.hd+.6],[x,o.z+o.hd+.6],[x,z]],map.paint,.34,[.75,.36]);
        if(city){
          const shade=g.createRadialGradient(o.x,o.z,2,o.x,o.z,11);
          shade.addColorStop(0,'#1d1210fa');shade.addColorStop(1,'#241a1800');
          rect(shade,o.x-11,o.z-11,22,22);
        }
      }
    }
    if(port || map===maps.foundry){
      for(let i=0;i<4;i++){
        g.save();g.rotate(i*Math.PI/2);
        for(const side of [-1,1]){
          rect('#ebd7b7',side*3.65,-46,.16,38);
          for(let n=0;n<10;n++){
            g.save();g.translate(side*5,-11-3.45*n);g.rotate(.62*side);
            rect(map.paint,-1,-.21,2,.42);g.restore();
          }
        }
        g.fillStyle='#dddcc6';g.font='bold 1.4px monospace';g.textAlign='center';
        rect('#303641',-3.8,-9.8,7.6,2);
        g.fillText((port?'DOCK ':'LINE ')+(i+1),0,-8.3);
        g.restore();
      }
    }
    g.globalCompositeOperation='source-atop';
    for(let i=0;i<1800;i++){
      const x=(random()-.5)*span,z=(random()-.5)*span;
      rect(i%2?'#f9e6b329':'#00000024',x,z,.08+.47*random(),.06+random()*.18);
    }
    if(city)for(let i=0;i<52;i++){
      const x=(random()-.5)*span,z=(random()-.5)*span,r=1+random()*3;
      const crater=g.createRadialGradient(x,z,0,x,z,r);
      crater.addColorStop(0,'#161317fc');crater.addColorStop(.51,'#42302aba');crater.addColorStop(1,'#1a161600');
      rect(crater,x-r,z-r,2*r,2*r);
    }
    g.restore();
    asphalt.needsUpdate=true;
    const sample=document.createElement('canvas');
    sample.width=sample.height=span*2;
    const ctx=sample.getContext('2d');
    ctx.drawImage(c,0,0,span*2,span*2);
    mask=ctx.getImageData(0,0,span*2,span*2).data;
  }

  function build(){
    const map=active();
    function pair([x,z,w,d,h],sector=false){
      for(const sign of [-1,1]){
        const mineTruck=map===maps.canyon && ((x===16 && z===-22) || (x===30 && z===-36));
        const metal=mineTruck || (map!==maps.ashfall && map!==maps.canyon);
        addBlocker(sign*x,sign*z,w/2,d/2,h,map===maps.canyon && !metal?'rock':'building',null,
          {district:true,metal,sector});
      }
    }
    for(const item of map.cover)pair(item);
    if(ARENA>55){
      for(const item of [[61,19,6,11,4],[61,-32,7,11,4],[29,59,12,6,4],[41,-59,10,6,4]])pair(item,true);
    }
    if(state.large){
      for(const item of [[81,26,6,11,4],[82,-32,6,10,4],[30,82,12,6,4],[55,-79,9,7,4],[80,74,7,9,4]])pair(item,true);
    }
    paint(map);
    const pavement=new THREE.Mesh(new THREE.PlaneGeometry(2*ARENA,2*ARENA),terrainMaterial(asphalt,2*ARENA,map.ground?0:.5));
    pavement.rotation.x=-Math.PI/2;pavement.position.y=.035;
    pavement.renderOrder=1;pavement.receiveShadow=true;worldGroup.add(pavement);
    fronts.build();
    // Mirror flammable cover as well. Never consume the gameplay stream.
    const rand=seededVisuals(state.seed^0x9b612);
    let pairs=0;
    for(let i=0;i<100 && pairs<6;i++){
      const x=9+rand()*35,z=(9+rand()*35)*(rand()>.5?1:-1);
      if(fronts.reserved(x,z,1) || !placeClear(x,z,1) || !placeClear(-x,-z,1))continue;
      addBarrel(x,z);addBarrel(-x,-z);pairs++;
    }
  }
  return {active,build,paved,chart,maps};
})();
