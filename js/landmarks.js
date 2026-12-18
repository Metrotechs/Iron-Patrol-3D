'use strict';
// Low steel silhouettes in the playable court, taller structures on the skyline.
// Reuse each indexed model across the map. The world owns its geometries.
const landmarks=(()=>{
  const iron=0x414957,ink=0x212735,tin=0xa6b5bb,cream=0xf2e5cb,amber=0xffad24;
  const cyan=0x40ecff,orange=0xff5114,red=0xbf4027,teal=0x137985,sides=[-1,1];

  function container({box,details},w,h,d,paint){
    const levels=h>4?2:1,dy=h/levels;
    for(let j=0;j<levels;j++){
      const y=dy*(j+.5),color=j?cream:paint;
      box(color,0,y,0,w-.12,dy-.1,d-.13);
      for(const sign of sides){
        for(const k of sides)box(iron,k*(w/2-.1),y,sign*(d/2-.1),.2,dy,.2);
        for(const k of sides)box(color,0,y+k*(dy/2-.1),sign*(d/2-.055),w-.24,.19,.11);
        for(const k of [-.7,-.56,.56,.7])box(tin,sign*(w/2-.027),y,k*d*.5,.056,dy-.12,.073);
        box(ink,sign*(w/2-.025),y,0,.053,dy-.2,.06);
        box(j?teal:cream,-.23*w*sign,y,sign*d*.501,w*.21,.76,.05);
        for(let k=-1;k<=1;k++)box(j?cream:paint,-.23*w*sign+k*.39,y,sign*(d*.501+.03),.21,.56,.05,-.39);
      }
    }
    details();
    for(let j=0;j<levels;j++){
      const y=dy*(j+.5),color=j?cream:paint;
      for(const sign of sides){
        for(let x=-w*.5+.33;x<w*.5-.24;x+=.37){
          if(Math.abs(x+.23*w*sign)>w*.119)box(color,x,y,sign*(d/2-.029),.18,dy-.47,.064);
        }
        box(amber,.38*w*sign,y+.55,sign*d*.5,.38,.38,.06);
        for(const k of sides)box(ink,sign*w*.5,y-.3,k*d*.315,.1,.11,.45);
      }
    }
    for(let x=-w*.5+.4;x<w*.5-.3;x+=.42)box(paint,x,h,0,.14,.07,d-.4);
  }
  function gantry({box,beam,details}){
    for(const s of sides){
      box(iron,s*7,1,0,3,2,8);
      for(const t of sides){
        beam(amber,1.25,s*7,1,t*3,s*6,18,t*1.4);
        beam(red,.42,s*7,3,t*3,s*6,16,-t*1.4);
      }
      box(amber,s*6,18,0,2,2,6);
      beam(amber,.82,s*6,17,0,s*6,26,0);
      beam(ink,.22,s*6,26,0,s*6,17,17);
      beam(ink,.22,s*6,26,0,s*6,17,-14);
      box(0xff452e,6*s,26,0,.42,.56,.42,0,0,0,3);
    }
    box(amber,0,17,0,15,1.7,5.7);
    for(const t of sides){
      box(amber,6*t,16.5,1,1.4,1.13,34);
      box(iron,6*t,16.1,2,1.6,.31,33);
    }
    details();
    for(let i=-7;i<8;i++)box(i%2?ink:amber,i,17,2.88,.66,1.28,.13,-.36);
    for(const t of sides)for(let i=0;i<19;i++)box(tin,t*6,18.6,i-14,1.5,.1,.1);
  }
  function hoist({box,beam,details}){
    for(const t of sides)for(const s of sides)beam(ink,.094,2.85*t,16,9+s,2.85*t,8.8,9+s);
    box(iron,0,16,9,13,1,3);
    box(cream,4,14.5,9,2,2.6,2.8);
    box(teal,4,14.7,9,2.2,1.38,3);
    box(iron,0,8.76,9,8,.62,3);
    box(red,0,7.25,9,8,2.6,3);
    details();
    for(let i=-3.8;i<=3.8;i+=.36)box(red,i,7.25,10.52,.17,2.25,.11);
  }
  function vessel({box,beam,details}){
    box(ink,0,1.75,0,45,3.7,10);
    box(red,0,.7,0,46,1.45,10.2);
    box(cream,0,3.77,0,45,.28,10.4);
    for(let i=-2;i<=2;i++)for(const side of sides){
      for(let j=0;j<(i===1?1:2);j++)box([teal,red,amber,cream][(i+3+j+(side>0?2:0))%4],
        6*i-4,5.1+2.5*j,side*2.21,5.83,2.39,4);
    }
    box(cream,15,7,0,6,7.4,8);
    box(ink,15,10.8,0,7,1.55,9);
    box(cream,15,11.66,0,7.6,.26,9.6);
    box(iron,15,14,0,.33,5,.37);
    beam(iron,.24,15,12,0,15,16,3);box(orange,15,16.6,0,.44,.36,.44,0,0,0,3);
    details();
    // Rub rail, scuppers, deck stanchions and container ribs share the
    // ship mesh, so the reflection and the swaying deck stay in sync.
    for(const s of sides){
      const z=s*5.12;
      box(iron,0,1.58,z,45,.24,.26);
      box(cream,0,4.62,z,44,.074,.074);
      for(let i=-21;i<=21;i+=3){
        box(cream,i,4.27,z,.09,.75,.09);
        box(iron,i,3.12,s*5.01,.85,.38,.07);
        box(ink,i,3.12,s*5.07,.64,.22,.08);
      }
      for(let i=-2;i<=2;i++){
        box(cyan,15+i,10.8,s*4.52,.79,.68,.1,0,0,0,.46);
        const x=6*i-4,h=i===1?2.39:4.89;
        for(let j=-5;j<=5;j++)box(iron,x+j*.51,3.92+h*.5,s*4.21,.079,h,.09);
        box(cream,x-1.9,5.49,s*4.29,1.4,.56,.08);
        if(i!==1)box(iron,x,6.35,s*4.21,5.81,.14,.14);
      }
      for(let i=0;i<4;i++)box(teal,13+i*1.3,8.78,s*4.02,.78,.8,.11);
      for(let i=0;i<6;i++)box(cream,-20.6,1.85+i*.22,z,.25+i%2*.28,.11,.08);
    }
  }
  function ruin({box,beam,details},w,h,d,color){
    box(0x494448,0,.82,0,w,1.64,d);
    for(const s of sides){
      box(color,0,1.36,s*(d*.5-.21),w,2.33,.42);
      box(color,s*(w*.5-.25),1.22,0,.48,2.4,d);
      box(0x827970,-w*.24,h*.74,s*(d*.5-.37),w*.48,h*.5,.74);
      box(0x645956,s*(w*.5-.5),h*.47,d*.19,1,h*.84,.46*d);
      for(let i=-2;i<=2;i++){
        box(ink,w*.182*i,1.38,s*d*.5,w*.118,1,.08);
        box(i===s?0xe34514:iron,w*.182*i,1.15,s*(d*.5+.05),w*.102,.5,.036,0,0,0,i===s?1.6:0);
        box(color,s*w*.495,1.36,i*d*.178,.11,1.72,.35);
        box(0x716461,w*.18*i,2.46,s*d*.43,w*.17,.4+(i+2)*.17,.8,-.25+i*.1);
      }
    }
    box(iron,0,2,0,w*.93,.34,d*.92,.14);
    beam(0x352a27,.36,-w*.33,h*.88,-d*.35,w*.34,2.5,d*.32);
    details();
    for(let i=0;i<23;i++){
      const x=Math.cos(17*i)*w*.38,z=Math.sin(3*i)*d*.34;
      box(i%2?0x24242c:0x978179,x,2.22+Math.sin(i)*.44,z,1.4,.56,1,i*.33,.44,i);
      if(i<7)beam(0x301c17,.07,x,2.1,z,x+.36,h*.9,z-.2);
    }
  }
  function tower({box,beam,details}){
    box(0x38343b,-3,10,-2,4,20,5);
    for(let i=0;i<7;i++){
      const top=i>4,w=top?6:11,y=1+3.4*i;
      box(0x867872,top?-2.5:0,y,0,w,.56,9,top?-.09:0);
      for(let j=0;j<(top?3:5);j++){
        const x=j*2.5-5;
        for(const s of sides)box(iron,x,y+1.6,s*4,.46,3.4,.5);
        if((j+3*i)%4!==0)box(0x73665c,x,y+1.4,-4.1,2.45,3,.32);
        if((j+i)%4===0)box(orange,x,y+.83,-3.8,1.95,1.4,.27,0,0,0,1.7);
      }
    }
    beam(iron,.6,5,14,4,0,22,4);
    details();
    for(let j=0;j<12;j++)box(ink,-5+.38*j,22,4,.084,2+j%5,.08,j*.17);
  }
  function polar({box,beam,details},w,h,d,color){
    box(iron,0,.45,0,w,.86,d);
    box(0x94aaae,0,h*.51,0,w-.16,h-.37,d-.16);
    box(cream,0,h,0,w,.47,d);
    for(const s of sides){
      box(color,0,1.3,s*d*.5,w,.76,.12);
      box(ink,0,2.28,s*d*.5,w*.8,.86,.18);
      box(cyan,0,2.31,s*(d*.5+.1),w*.78,.6,.03,0,0,0,.52);
      for(const t of sides)box(color,s*(w/2-.27),h*.52,t*(d/2-.24),.58,h,.56);
      box(ink,s*w*.5,1.4,0,.13,2.8,2.4);
      box(color,s*(w*.5+.08),1.3,0,.08,2.6,2);
      box(cream,s*(w*.5+.14),1.46,0,.085,.35,1.5);
    }
    beam(iron,.16,-.34*w,h,0,-.34*w,h+2,0,true);
    box(orange,-.34*w,h+2,0,.22,.3,.22,0,0,0,3);
    details();
    for(const s of sides){
      for(let i=-3;i<=3;i++)box(iron,i*w*.115,2.29,s*(d*.5+.15),.096,.89,.1);
      for(let i=-2;i<=2;i++)box(0x698393,i*.89,h+.27,0,.76,.18,d*.58);
    }
  }
  function radar({box,beam,details}){
    box(iron,0,2,0,9,4,8);box(cream,0,4.02,0,10,.7,9);
    beam(iron,2,0,4,0,0,10,0,true);
    for(const s of sides)beam(amber,.62,s*3,4,0,0,10,0);
    for(let j=0;j<18;j++){
      const a=TAU*j/18,x=Math.cos(a),y=Math.sin(a);
      beam(cream,1.65,0,10,0,4.3*x,10+3.55*y,1-2.2*y);
      beam(tin,2,4.3*x,10+3.55*y,1-2.2*y,6.4*x,10+5.25*y,2.5-3.21*y);
      if(j%6===0)beam(ink,.16,6.4*x,10+5.25*y,2.5-3.21*y,0,13.5,6);
    }
    box(red,0,13.5,6,.94,.9,.84);
    details();
    for(let i=0;i<7;i++)box(cyan,i-3,2,4.05,.64,1,.1,0,0,0,.65);
  }
  // Ore haulers park across two of the lower cuts. The tyres and the
  // tipping bed stay inside the same full-size rectangular obstacle.
  function hauler({box,beam,details},w,h,d){
    const f=w*.35;
    box(iron,0,1,0,.93*w,.94,d*.75);
    for(const s of sides){
      for(const i of [-1,-.33,1]){
        const x=i*f,z=s*d*.41;
        beam(ink,1.09,x,1.01,z-s*.52,x,1.01,z+s*.54,true);
        beam(amber,.56,x,1.01,z+s*.53,x,1.01,z+s*.61,true);
      }
      box(amber,-.14*w,2.84,s*d*.446,.66*w,1.63,.28);
      box(ink,-.14*w,2.12,s*d*.469,.68*w,.26,.1);
    }
    box(0x75391e,-.14*w,2,0,.62*w,.51,d*.91);
    box(amber,-.46*w,2.86,0,.26,1.75,d*.92);
    box(amber,.17*w,2.83,0,.26,1.69,d*.92);
    box(amber,.34*w,2.06,0,.28*w,1.48,d*.83);
    box(ink,.475*w,2.14,0,.055*w,.86,d*.53);
    box(0x20414d,.32*w,3.15,0,w*.2,1.35,d*.65);
    box(amber,.32*w,3.85,0,w*.27,.24,d*.79);
    for(const s of sides)box(cream,.485*w,2.38,s*d*.34,.17,.32,.78,0,0,0,2);
    details();
    for(let j=0;j<19;j++)box(j%2?0x744333:0x56362c,(-.14+Math.cos(j*5)*.2)*w,3.07+Math.sin(j*6)*.42,Math.sin(j*3)*d*.27,1.65,1.41,1.33,j,.72,j);
    for(let j=0;j<8;j++)for(const s of sides)box(0xf79720,(j*.085-.44)*w,2.93,s*d*.47,.18,1.55,.21);
    for(let j=0;j<4;j++)box(iron,.5*w,1.84+j*.17,0,.11,.07,d*.46);
  }
  function headframe({box,beam,details}){
    for(const s of sides){
      for(const t of sides)beam(iron,.65,s*5,0,t*5,s*2.2,19,t*2);
      for(let i=0;i<4;i++){
        const x=4.86-i*.62,y=i*4.45;
        beam(red,.31,s*x,y,-x,s*(x-.62),y+4.45,x-.62);
        beam(red,.31,s*x,y,x,s*(x-.62),y+4.45,-x+.62);
        box(iron,0,y+.46,s*x,2*x,.38,.44);
      }
    }
    box(amber,0,19,0,7,.68,6);
    box(iron,0,20.6,0,5,3,3);
    beam(ink,.34,1,20,0,16,9,0);beam(amber,1.5,0,21,-1,0,21,2,true);
    beam(ink,.22,0,19,0,0,1,0);
    beam(iron,2,0,6,1,-18,1,1);
    details();
    for(let i=0;i<9;i++)box(amber,-i*2,6.95-i*.55,1,.23,.26,2.4);
  }
  function oreLift({box,details}){
    box(iron,0,11,0,7,4,7);box(red,0,11,0,7.3,1,7.3);
    for(const s of sides)box(amber,0,12.7,s*3.5,7.3,.26,.25,0,0,0,1);
    details();
  }
  function furnace({box,beam,details},w,h,d,color){
    box(ink,0,h*.5,0,w,h,d);
    for(const s of sides){
      box(iron,0,h-.3,s*d*.5,w,.6,.32);
      box(color,0,h-.62,s*(d*.5+.06),w,.094,.15,0,0,0,2.6);
      box(orange,0,1.43,s*d*.5,w*.72,2.05,.06,0,0,0,2.35);
      box(0xffd266,0,.73,s*(d*.5+.06),w*.69,.56,.08,0,0,0,3.45);
      for(let i=-4;i<=4;i++)box(iron,i*w*.08,1.44,s*(d*.5+.16),.26,2.5,.27);
      for(const k of sides){
        box(iron,s*(w/2-.53),h*.51,k*(d/2-.23),1.03,h,.97);
        box(amber,s*(w/2-.54),1.1,k*(d/2+.28),.74,.22,.1);
      }
      beam(iron,.64,s*(w/2-1.1),h,-.34*d,s*(w/2-1.1),h,d*.34,true);
      box(color,s*w*.5,h*.57,0,.1,.34,d,0,0,0,2.9);
    }
    details();
    for(let i=-4;i<5;i++){
      box(0x161628,0,h+.05,i*d*.092,w*.46,.14,.3);
      box(orange,0,h+.13,i*d*.092,w*.42,.045,.094,0,0,0,1.7);
    }
  }
  function stack({box,beam,details}){
    box(ink,0,4,0,17,8,10);
    for(const s of sides){
      const x=s*5,h=23+s*5;
      beam(iron,2.36,x,6,0,x,h,0,true);
      for(const y of [9,h-4,h-2,h])beam(y===9?tin:orange,2.44,x,y,0,x,y+.53,0,true,1.98);
      box(0xff940d,0,4,5.05*s,15,4,.15,0,0,0,2.35);
      for(let i=-4;i<=4;i++)box(iron,i*1.68,4,5.18*s,.6,4.8,.3);
      beam(iron,.7,x,12,0,13*s,12,0,true);
      beam(0xc558ff,.22,x,13,0,13*s,13,0,true,2.48);
    }
    details();
    for(let i=-6;i<=6;i++)box(amber,i,8.6,4.96,.12,1.2,.12);
    box(amber,0,9,4.96,12,.1,.13);
  }
  function build(){
    const {arena}=state,A=ARENA;
    const cache=new Map(),effects={fires:[],vents:[],ice:[],heat:[],cliffs:[]};
    function put(draw,x,z,yaw=0,style=[],scale=1,inside=false){
      const key=draw.name+style.join('/');
      if(!cache.has(key))cache.set(key,outskirts.model(ctx=>draw(ctx,...style)));
      const mesh=new THREE.Mesh(cache.get(key),outskirts.paint);
      mesh.name=draw.name;
      mesh.position.set(x,0,z);mesh.rotation.y=yaw;mesh.scale.setScalar(scale);
      mesh.castShadow=mesh.receiveShadow=!!inside;
      worldGroup.add(mesh);
      if(inside)inside.mesh=mesh;
      if(draw===vessel || draw===hoist || draw===oreLift)frontArt.motion(mesh,draw.name,yaw);
      if(arena==='port' && !inside){
        // The transparent sea reveals reflected hulls below the waterline.
        const reflection=mesh.clone();
        reflection.scale.y*=-1;
        reflection.name='Harbor reflection';worldGroup.add(reflection);
        if(draw!==gantry)mesh.userData.mirror=reflection;
      }
    }
    let i=0;
    for(const o of obstacles){
      if(!o.district)continue;
      const {x,z,hw,hd,h}=o;
      const w=Math.max(hw,hd)*2,d=Math.min(hw,hd)*2,yaw=hd>hw?Math.PI/2:0;
      const tint=[teal,red,amber,0x47639a,red,0x478963][i%6];
      switch(arena){
        case 'port':
          o.paint=tint;put(container,x,z,yaw,[w,h,d,tint],1,o);break;
        case 'ashfall':
          o.paint=0x66514b;put(ruin,x,z,yaw+(i%4<2?Math.PI:0),[w,h,d,i%3?0x906856:0x6d6a6b],1,o);
          effects.fires.push([x,2.44,z,i%3?2.9:4.2]);
          effects.fires.push([x-Math.sign(x)*(hw+.5),.04,z,1.45]);
          break;
        case 'arctic':
          o.paint=0x9db6ce;put(polar,x,z,yaw,[w,h,d,i%3?0xe96034:0x30689a],1,o);
          effects.ice.push([x,z,hw,hd]);break;
        case 'canyon':
          if(o.metal)put(hauler,x,z,yaw,[w,h,d],1,o);
          else effects.cliffs.push([x,z,hw,hd,h]);
          break;
        case 'foundry':
          o.paint=0x703b30;put(furnace,x,z,yaw,[w,h,d,i%4<2?cyan:0xe050ff],1,o);
          effects.vents.push([x,h+.15,z,2.2]);
          effects.heat.push([x,z,hw,hd]);break;
      }
      i++;
    }
    const rnd=seededVisuals(7682);
    for(let k=0;k<4;k++){
      const a=k*Math.PI/2,c=Math.round(Math.cos(a)),s=Math.round(Math.sin(a));
      const edge=(t,n)=>[c*t-s*(A+n),-c*(A+n)-s*t];
      if(arena==='port'){
        put(gantry,...edge(-A*.38,14),a);
        put(hoist,...edge(-A*.38,14),a);
        put(vessel,...edge(A*.27,24),a);
      }else if(arena==='ashfall'){
        for(let j=-A;j<A;j+=14){
          const [x,z]=edge(j,10+rnd()*12),scale=.45+rnd()*.99;
          put(tower,x,z,a+Math.floor(4*rnd())*Math.PI/2+.23*rnd(),[],scale);
          effects.fires.push([x,9*scale,z,6.3]);
        }
      }else if(arena==='arctic'){
        for(const t of [-.5,.47])put(radar,...edge(A*t,10),a+(rnd()-.5)*1.45);
        for(let j=-A;j<A;j+=11)effects.cliffs.push([...edge(j,23+rnd()*13),11,10,5+rnd()*12]);
      }else if(arena==='canyon'){
        for(let j=-A-4;j<A+10;j+=14)effects.cliffs.push([...edge(j,17+rnd()*6),12,12,9+rnd()*18]);
        put(headframe,...edge(-A*.43,7),a,[],.9);
        put(headframe,...edge(A*.48,6),a,[],.66);
        put(oreLift,...edge(-A*.43,7),a,[],.9);
        put(oreLift,...edge(A*.48,6),a,[],.66);
      }else{
        for(let j=-A+10;j<A;j+=24){
          const [x,z]=edge(j,12),scale=.66+rnd()*.5;
          put(stack,x,z,a,[],scale);
          effects.vents.push([x+5*scale*c,28*scale,z-5*scale*s,6]);
        }
      }
    }
    const lamps=yardLight.lamps;
    workLights.clear();worldGroup.add(workLights);lamps.length=0;
    const fixtures=[],glows=[],curbs=[],marks=[];
    const height=arena==='port'?.84:2.26;
    for(const side of sides){
      for(let j=-A+3;j<A;j+=6){
        curbs.push([j,height*.5,side*A,.37,height+.1,.17],[side*A,height*.5,j,.17,height+.1,.37]);
        marks.push([j,height-.18,side*(A-.09),.38,.26,.035],[side*(A-.09),height-.18,j,.035,.26,.38]);
      }
      for(let j=-A+9;j<A;j+=22){
        for(const [x,z] of [[side*(A+.8),j],[j,side*(A+.8)]]){
          fixtures.push([x,2.57,z,.16,5.14,.16],[x,5.07,z,.84,.16,.84]);
          glows.push([x,4.9,z,.72,.2,.72]);lamps.push([x,4.9,z,1,1,1]);
        }
      }
    }
    const metal=new THREE.MeshLambertMaterial({color:iron});
    partsBatch(worldGroup,metal,curbs,false);
    partsBatch(worldGroup,metal,fixtures,false);
    partsBatch(worldGroup,new THREE.MeshBasicMaterial({color:arena==='foundry'?cyan:amber}),marks,false);
    partsBatch(workLights,lampGlass,glows,false);
    yardLight.build();
    workLights.visible=nightLight.value>0;
    fieldEffects.build(effects);
  }
  return {build};
})();
