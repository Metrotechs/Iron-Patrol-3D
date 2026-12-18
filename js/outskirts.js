'use strict';
// Scenery beyond the barricades. Bake painted steel, concrete and lamps
// into indexed meshes once. No gameplay objects or run-time random draws.
const outskirts=(()=>{
  const yard=new THREE.Group();
  yard.name='Industrial perimeter';scene.add(yard);
  const paint=new THREE.MeshLambertMaterial({vertexColors:true});
  paint.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{millNoise:{value:terrainNoise},nightLight,snowCover,wetRoad});
    shader.vertexShader='attribute float lamp;varying vec4 panel;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        panel=vec4(position.x+.83*position.z,position.y+abs(normal.y)*position.z,normal.y,lamp);
      `);
    shader.fragmentShader=`
      varying vec4 panel;
      uniform sampler2D millNoise;
      uniform float snowCover,wetRoad,nightLight;
    `+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 grit=texture2D(millNoise,panel.xy*vec2(.118,.042)).rgb;
        diffuseColor.rgb*=.54+.91*grit.r-.13*wetRoad;
        float rust=smoothstep(.58,.77,grit.r+.32*(grit.b-.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.094,.035),.44*rust);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.89,.96),
          snowCover*smoothstep(.45,.98,panel.z)*(.45+.55*grit.g));
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=vColor.rgb*panel.w*(.6+2.1*nightLight);
      `);
  };
  const cube=new THREE.BoxGeometry(),cylinder=new THREE.CylinderGeometry(1,1,1,10);
  const origin=new THREE.Vector3(),scale=new THREE.Vector3(),rot=new THREE.Quaternion();
  const up=new THREE.Vector3(0,1,0),point=new THREE.Vector3(),axis=new THREE.Vector3();
  const tint=new THREE.Color(),angles=new THREE.Euler();
  function model(draw){
    const out=new THREE.BufferGeometry(),positions=[],normals=[],colors=[],lights=[],faces=[];
    function append(base,color,light){
      const offset=positions.length/3,{position,normal}=base.attributes;
      tint.setHex(color);
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).multiply(scale).applyQuaternion(rot).add(origin);
        positions.push(point.x,point.y,point.z);
        point.fromBufferAttribute(normal,i).applyQuaternion(rot);
        normals.push(point.x,point.y,point.z);
        colors.push(tint.r,tint.g,tint.b);lights.push(light);
      }
      for(const index of base.index.array)faces.push(index+offset);
    }
    function box(color,x,y,z,w,h,d,tilt=0,bank=0,yaw=0,light=0){
      origin.set(x,y,z);scale.set(w,h,d);
      rot.setFromEuler(angles.set(bank,yaw,tilt));
      append(cube,color,light);
    }
    function beam(color,r,x,y,z,ex,ey,ez,round=false,light=0){
      axis.set(ex-x,ey-y,ez-z);
      origin.set((x+ex)*.5,(y+ey)*.5,(z+ez)*.5);
      scale.set(r,axis.length(),r);
      rot.setFromUnitVectors(up,axis.normalize());
      append(round?cylinder:cube,color,light);
    }
    // Fine grates, ladders and hardware follow the main silhouette.
    function details(){out.userData.coarse=faces.length;}
    draw({box,beam,details});
    out.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    out.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    out.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    out.setAttribute('lamp',new THREE.Float32BufferAttribute(lights,1));
    out.setIndex(faces);
    out.computeBoundingBox();out.computeBoundingSphere();
    return out;
  }
  const steel=0x465361,ink=0x202733,alloy=0x9ba9ab,rust=0x9b5032,brass=0xd49a47;
  const yellow=0xf3aa20,cement=0x867f76,glass=0x25536a,cream=0xe5d3a7;
  const both=[-1,1];
  // Loading docks are raised behind the wall. The front (+Z) faces the yard.
  function dock(box){
    box(cement,0,1.36,0,20,2.72,9);
    box(steel,0,2.72,0,20.35,.22,9.36);
    box(ink,0,2.89,0,19.6,.13,8.98);
    for(let i=-9;i<=9;i+=3){
      box(alloy,i,1.32,4.5,.48,2.56,.3);
      box(yellow,i,2.72,4.69,1.07,.19,.08);
    }
  }
  function beacon(box,x,y,z,color=0xffb03c){
    box(ink,x,y,z,.42,.16,.44);
    box(color,x,y+.21,z,.29,.27,.29,0,0,0,1.55);
  }
  function switchyard({box,beam,details}){
    dock(box);
    // Transformer banks with radiators, conservator tanks and ribbed bushings.
    const enamel=0x65847d,porcelain=0x97b1aa;
    for(const x of [-4.8,4.8]){
      box(alloy,x,3.13,0,7.9,.38,5.74);
      box(enamel,x,4.95,0,6,3.26,3.9);
      box(steel,x,6.62,0,6.3,.17,4.16);
      box(ink,x,4.8,1.97,5.74,2.5,.19);
      beam(enamel,.57,x-3.15,7.42,-1.48,x+3.15,7.42,-1.48,true);
      for(const d of both){
        box(steel,x+d*1.91,6.97,-1.51,.36,.89,.84);
        box(brass,x+d*2.25,6.41,2.1,.55,.29,.06);
      }
      for(const k of [-1,0,1]){
        const px=x+1.96*k;
        beam(ink,.17,px,6.6,.82,px,8.79,.82,true);
        beam(brass,.08,px,8.79,.82,px,10.67,-1.4);
        beam(porcelain,.265,px,6.76,.82,px,8.3,.82,true);
        box(steel,px,11.15,-1.4,.32,.96,.32);
      }
    }
    for(const x of [-9,0,9]){
      for(const d of both){
        box(steel,x+d*.5,7.71,-1.4,.29,9.7,.4);
        box(cement,x+d*.5,3.5,-1.4,.71,1.2,.88);
      }
      beacon(box,x,12.62,-1.4,0xff6431);
    }
    box(steel,0,11.78,-1.4,19.6,.24,.43);
    box(steel,0,12.54,-1.4,19.6,.26,.43);
    // Insulated feeds droop between poles and are anchored at both ends.
    for(const dx of [-.68,.68]){
      for(const x of [-9,0]){
        const height=t=>13.25-1.42*4*t*(1-t);
        for(let i=0;i<8;i++){
          beam(ink,.071,x+dx+i*1.125,height(i/8),-1.4,
            x+dx+(i+1)*1.125,height((i+1)/8),-1.4);
        }
        for(const end of [x,x+9])box(porcelain,end+dx,12.91,-1.4,.2,.74,.2);
      }
    }
    details();
    for(const x of [-4.8,4.8]){
      for(let i=-8;i<=8;i++){
        box(enamel,x+i*.323,4.85,2.24,.144,2.35,.68);
      }
      for(const k of [-1,0,1]){
        for(let i=0;i<5;i++)box(enamel,x+k*1.96,6.91+i*.286,.82,.79,.115,.79);
      }
    }
    for(let i=0;i<20;i++)box(steel,-8.55+.91*i,12.12,-1.4,.14,1.16,.18,i%2?.84:-.84);
    for(const x of [-9,0,9]){
      for(let i=0;i<7;i++)box(steel,x,3.73+1.26*i,-1.4,.12,1.61,.17,i%2?.72:-.72);
    }
    for(let i=-9;i<=9;i+=3){
      box(steel,i,3.73,4.29,.095,1.64,.095);
      if(i%2)box(yellow,i,4.17,4.36,.48,.47,.056,.78);
    }
    for(const y of [3.67,4.55])box(alloy,0,y,4.29,18,.083,.083);
  }

  function crane({box,beam,details}){
    dock(box);
    // A lattice crane with a suspended block and unused freight below.
    for(const d of both){
      const z=d*1.26;
      for(const e of both){
        box(steel,-5.1+e*1.27,8.2,z,.38,10.8,.34);
        box(rust,-5.1+e*1.27,3.97,z,.8,2.1,.77);
      }
      for(let i=0;i<4;i++)box(brass,-5.1,4.26+i*2.57,z,.23,3.55,.25,i%2?.785:-.785);
      beam(steel,.104,-9,14.52,z,-4.9,18.45,z);
      beam(steel,.104,-4.9,18.45,z,8.8,14.57,z);
      beam(yellow,.233,-6.3,14.48,z,-4.9,18.5,z);
      beam(yellow,.233,-4.9,18.5,z,-3.39,14.48,z);
      for(const y of [13.29,14.61])box(yellow,.15,y,z,19.7,.28,.32);
      for(let i=0;i<14;i++)box(yellow,-8.8+i*1.4,13.95,z,.19,1.92,.21,i%2?.82:-.82);
    }
    box(ink,-5.1,12.79,0,4.8,.72,3.74);
    box(cement,-8.46,13.43,0,2.3,2.85,2.58);
    box(yellow,-3.1,11.33,1.47,2.58,2.77,2.53);
    box(glass,-3.1,11.77,1.47,2.61,1.42,2.58,0,0,0,.24);
    box(ink,-3.1,12.52,1.47,2.9,.19,2.86);
    box(ink,6.2,13.12,0,2.42,.61,3.19);
    for(const d of both)box(ink,6.2+d*.36,10.74,0,.095,4.43,.1);
    box(yellow,6.2,8.48,0,1.48,.88,.95);
    beam(ink,.2,6.2,8.05,0,6.2,7.36,0);
    beam(ink,.19,6.17,7.36,0,6.84,7.64,0);
    box(rust,.61,4.56,-.34,5.69,3.21,5.72);
    box(steel,.61,6.17,-.34,5.78,.14,5.79);
    beacon(box,-4.9,18.51,1.26,0xff5237);
    beacon(box,9.75,14.86,1.26);
    details();
    for(let i=0;i<13;i++)box(0xb96137,-2.06+i*.44,4.6,2.56,.14,3.02,.12);
    for(const x of [-4.3,-3.26,-1.91])box(yellow,x,11.71,2.81,.115,1.61,.12);
    for(let i=-1;i<=1;i++)box(ink,6.2+i*.45,8.48,.482,.18,.85,.043,.49);
    for(let i=0;i<7;i++)box(ink,-7.77,12.34+i*.35,1.31,1.5,.07,.08);
    for(let i=0;i<14;i++)box(brass,-9.4+1.39*i,13.29,0,.15,.22,2.52);
  }
  function salvage({box,beam,details}){
    dock(box);
    // A battered pair of recovery trucks, one burnt out and one open for repair.
    for(const d of both){
      const x=4.8*d,y=d<0?2.91:2.98,z=d<0?.95:-.65;
      const body=d<0?0x98462b:0x63736b;
      box(ink,x,y+1.02,z,8.28,.57,2.62);
      box(body,x,y+1.53,z,8.2,.76,2.85);
      box(body,x-1.28,y+2.1,z,2.83,1.16,2.81);
      box(ink,x-1.28,y+3.2,z,2.72,1.46,2.56);
      box(glass,x-1.28,y+3.19,z,2.76,1.16,2.61);
      box(body,x-1.25,y+3.91,z,3.06,.22,3.07,d*.032);
      box(steel,x+2.22,y+1.92,z,4.08,.18,3.12);
      box(ink,x-3.16,y+1.92,z,1.81,.86,2.3);
      box(ink,x-4.19,y+1.62,z,.24,.98,2.36);
      box(alloy,x-4.36,y+1.14,z,.23,.38,3.27);
      // Hinge the bonnet up over an exposed engine.
      box(body,x-3.33,y+(d<0?2.86:2.38),z,2.08,.22,2.84,d<0?-.68:.08);
      for(const s of both){
        for(const k of [-2.55,.04]){
          box(body,x+k,y+3.18,z+1.37*s,.19,1.49,.19);
        }
        box(steel,x-3.22,y+1.92,z+s*1.41,2.27,.27,.46);
        box(cream,x-4.34,y+1.77,z+s*1.18,.16,.43,.46);
        for(const dx of [-3.14,1.62,3.31]){
          if(d<0 && dx===1.62 && s>0)continue;
          const px=x+dx;
          beam(ink,.82,px,y+.78,z+s*.96,px,y+.78,z+s*1.63,true);
          beam(steel,.43,px,y+.78,z+s*1.62,px,y+.78,z+s*1.69,true);
          beam(rust,.18,px,y+.78,z+s*1.67,px,y+.78,z+s*1.74,true);
        }
        for(let i=0;i<3;i++)box(body,x+2.15,y+2.24+i*.33,z+s*1.39,3.83,.23,.18,i*.035*d);
        for(const dx of [.55,3.89])box(steel,x+dx,y+2.6,z+s*1.44,.13,1.32,.16);
      }
      box(steel,x+.36,y+3.41,z-.92,.26,2.83,.34);
    }
    // Discarded wheel and drums on the ground.
    beam(ink,.82,-2,2.96,3.31,-2,3.58,3.31,true);
    for(let i=0;i<3;i++){
      const x=5+i*1.58,z=2.9+.33*Math.cos(i*3);
      beam(i===1?steel:rust,.68,x,2.95,z,x,4.57,z,true);
      beam(cream,.7,x,3.7,z,x,3.93,z,true);
    }
    details();
    for(const d of both){
      const x=4.8*d,y=d<0?2.91:2.98,z=d<0?.95:-.65;
      for(let i=0;i<5;i++)box(alloy,x-4.33,y+1.47+i*.139,z,.12,.063,1.6);
      box(steel,x-1.31,y+3.23,z+1.34,.14,1.42,.11,.122);
      box(alloy,x-.4,y+2.36,z+1.42,.41,.093,.1);
      box(ink,x-2.51,y+3.12,z+1.72,.12,.13,.93);
      box(steel,x-2.51,y+3.24,z+2.11,.32,.63,.17);
      for(let i=0;i<4;i++)box(0x713327,x+.58+i*.94,y+1.57,z+1.43,.54,.39,.06,i*.05);
    }
  }

  function loader({box,beam,details}){
    dock(box);
    // Tracked excavator with hydraulic cylinders and a lowered bucket.
    const amber=0xcd741c;
    for(const d of both){
      const z=d*1.81;
      box(ink,-3.61,3.91,z,7.25,1.92,1.13);
      box(steel,-3.61,3.87,z,8.28,1.12,1.08);
      for(let i=0;i<5;i++){
        const x=-6.79+i*1.59;
        beam(ink,.87,x,3.88,z,x,3.88,z+d*.64,true);
        beam(steel,.58,x,3.88,z+d*.62,x,3.88,z+d*.71,true);
      }
      beam(steel,.2,-2.11,6.33,z*.43,.96,11.23,z*.43,true);
      beam(alloy,.12,.96,11.23,z*.43,1.78,11.76,z*.43,true);
    }
    box(steel,-3.67,4.88,0,4.18,.76,3.26);
    box(yellow,-3.62,6.14,0,8.2,1.98,4.17);
    box(amber,-5.45,7.21,0,4.03,.28,3.94);
    box(ink,-6.09,6.12,2.13,2.78,1.25,.09);
    box(ink,-5.43,8.04,-1,.28,1.72,.31);
    box(ink,-1.75,8.51,1.14,3.24,3.43,2.43);
    box(glass,-1.74,8.9,1.14,3.28,2.37,2.48,0,0,0,.12);
    box(yellow,-1.75,10.17,1.14,3.52,.22,2.66);
    beacon(box,-2.93,10.31,1.17);
    beam(yellow,1.24,-1.7,6.77,0,1.75,12.32,0);
    beam(yellow,1.16,1.41,12.08,0,6.45,10.76,0);
    beam(amber,.96,6.05,11.7,0,7.81,5.15,0);
    beam(steel,.32,2.17,13.15,0,4.11,12.55,0,true);
    beam(alloy,.17,4.11,12.55,0,6.21,11.77,0,true);
    beam(steel,.33,7.14,10.01,0,8.09,7.12,0,true);
    beam(alloy,.17,8.09,7.12,0,8.52,5.47,0,true);
    box(steel,7.67,4.22,0,2.34,2.09,3.31,-.49);
    box(ink,6.62,3.62,0,1.48,.32,3.39,-.33);
    for(const [x,y] of [[1.71,12.09],[6.21,10.76],[7.82,5.12]]){
      beam(steel,.5,x,y,-.7,x,y,.7,true);
    }
    details();
    for(let i=0;i<6;i++)box(alloy,-7.07+i*.4,6.12,2.19,.106,1.11,.06);
    for(const x of [-3.18,-1.31,-.26])box(ink,x,8.77,2.41,.124,2.61,.12);
    for(let i=0;i<5;i++)box(brass,5.76,3.71,-1.34+.66*i,.92,.25,.32,-.33);
    for(let i=0;i<13;i++)box(steel,-7.02+i*.55,4.57,2.39,.265,.32,.17);
  }

  function add(name,draw,side,slot){
    const mesh=new THREE.Mesh(model(draw),paint);
    mesh.name=name;
    mesh.rotation.y=-side*Math.PI/2;
    mesh.userData={side,slot};
    yard.add(mesh);
  }
  add('Power substation',switchyard,-1,-1);
  add('Recovery trucks',salvage,-1,1);
  add('Freight crane',crane,1,1);
  add('Crawler excavator',loader,1,-1);
  function prepare(view){
    yard.visible=!battlefields.active();
    if(!yard.visible)return;
    const coarse=graphics.quality==='low' || view.position.y>32;
    for(const mesh of yard.children){
      const {side,slot}=mesh.userData;
      mesh.position.set(side*(ARENA+7.7),0,slot*(state.arena==='yard'?-1:1)*ARENA*.41);
      mesh.geometry.setDrawRange(0,coarse?mesh.geometry.userData.coarse:Infinity);
    }
  }
  return {model,paint,prepare};
})();
