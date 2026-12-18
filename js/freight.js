'use strict';
// A pair of passing freight trains on independent lines outside the north
// and south walls. Never spawn actors, fire events or step a second clock.
const freightLine=(()=>{
  const steel=0x4f606c,iron=0x323b48,black=0x1c222c,blue=0x235577;
  const amber=0xed9d26,ivory=0xeee0ab,rust=0x915242,alloy=0x98a8ad;
  const sides=[-1,1],deckHeight=4.05,span=16;
  const railway=new THREE.Group();
  railway.name='Freight railway';scene.add(railway);
  function viaduct({box,details}){
    // One repeated span, measured down from the rail head.
    box(steel,0,-.51,0,span,.51,5.1);
    box(iron,0,-1.88,0,span,.22,4.53);
    box(0x918980,0,-3.27,0,1.93,2.76,3.92);
    box(steel,0,-2.18,0,3.64,.55,4.87);
    for(const d of sides){
      box(alloy,0,-.111,d*.95,span,.222,.17);
      box(iron,0,-.66,d*2.56,span,.21,.12);
      box(rust,0,-1.7,d*2.29,span,.14,.27);
      for(let i=0;i<8;i++)box(steel,-7+2*i,-1.21,d*2.19,.19,2.29,.19,i%2?1.07:-1.07);
      box(amber,0,-.51,d*2.56,2.56,.22,.12);
    }
    details();
    for(let i=-7.5;i<8;i++)box(0x654b3e,i,-.233,0,.36,.13,3.11);
    for(const d of sides){
      box(alloy,0,.57,d*2.43,span,.061,.078);
      for(let i=-7;i<8;i+=2)box(steel,i,.165,d*2.43,.082,.87,.082);
      box(0xffc56e,0,-.51,d*2.66,.79,.179,.08,0,0,0,1.08);
    }
  }
  function rollingStock({box,beam,details}){
    function chassis(x,length){
      box(iron,x,1.07,0,length-.55,.52,2.92);
      box(black,x,.88,0,length,.22,.74);
      for(const d of sides){
        const hub=x+d*(length*.5-2.35);
        box(black,hub,.57,0,3.22,.51,2.41);
        for(const i of sides){
          beam(black,.51,hub+i*.947,.509,-1.29,hub+i*.947,.509,1.29,true);
        }
        for(const k of sides){
          box(steel,hub,.54,k*1.302,2.85,.27,.13);
          box(amber,hub,1.126,k*1.49,.51,.113,.09);
        }
      }
    }
    // Cab forward diesel with a long engine hood, two trucks and a fuel tank.
    chassis(0,15);
    box(black,-.32,.63,0,5.5,.88,2.44);
    box(amber,0,1.38,0,14.51,.29,3.32);
    box(blue,-2.1,2.76,0,9.62,2.64,2.17);
    box(iron,-2.11,4.132,0,9.73,.23,2.28);
    box(steel,-4.59,4.32,0,3.98,.22,2.04);
    box(black,-.48,4.37,0,.73,.63,.86);
    box(black,-.48,4.69,0,.9,.16,1.01);
    box(blue,3.96,2.92,0,3.74,3.09,3.13);
    box(black,4.27,3.77,0,3.22,1.23,3.21);
    box(amber,3.96,4.52,0,4.04,.26,3.46);
    box(iron,4.2,4.69,0,4.08,.16,3.49);
    box(amber,6.39,2.21,0,1.47,1.82,2.72);
    box(blue,7.03,1.43,0,.68,.47,3.28);
    box(black,7.18,.68,0,.3,.91,3.12,-.19);
    box(black,7.23,2.48,0,.32,.66,1.02);
    for(const d of sides){
      box(0x5f98ae,5.902,3.79,d*.731,.07,.88,1.26,0,0,0,.23);
      box(0xffecc2,7.41,2.49,d*.231,.113,.31,.32,0,0,0,3.51);
      box(0xffcf78,7.39,1.49,d*1.21,.16,.28,.42,0,0,0,2.39);
      box(ivory,-2.1,1.97,d*1.101,9.64,.32,.038);
      box(ivory,3.47,1.97,d*1.589,2.76,.32,.053);
      box(ivory,5.22,2.31,d*1.59,1.09,.32,.055,.72);
      box(black,-4.05,3.31,d*1.106,4.86,1.06,.066);
      box(0x507f9a,4.82,3.79,d*1.618,1.61,.82,.058,0,0,0,.29);
      box(0x507f9a,3.29,3.79,d*1.618,.93,.82,.058,0,0,0,.24);
      box(amber,-2.26,2.51,d*1.58,9.48,.074,.074);
    }
    const paint=[0x943e2c,alloy,0x367677,0xb8662f,alloy,0x61453e];
    for(let i=0;i<paint.length;i++){
      const x=-13.5-i*12;
      chassis(x,12);
      if(paint[i]===alloy){
        beam(alloy,1.55,x-5.32,2.85,0,x+5.32,2.85,0,true);
        for(const d of sides){
          const dx=x+d*5.29;
          beam(steel,1.31,dx,2.85,0,dx+d*.26,2.85,0,true);
          for(const k of [2.32,4.58]){
            beam(iron,1.605,x+d*k-.082,2.85,0,x+d*k+.082,2.85,0,true);
          }
        }
        box(iron,x,4.38,0,3.12,.18,2.15);
        beam(steel,.64,x,4.43,0,x,4.95,0,true);
      }else{
        box(paint[i],x,2.84,0,11.07,3.14,3.14);
        box(steel,x,4.45,0,11.29,.21,3.27);
        for(const d of sides){
          box(iron,x,2.8,d*1.59,3.57,2.81,.072);
          box(paint[i],x,2.8,d*1.65,3.32,2.67,.08);
          box(ivory,x-4.35,3.35,d*1.611,1.5,.51,.097);
        }
      }
    }
    for(const d of sides)box(0xff2411,-79.13,1.64,d*1.33,.31,.3,.31,0,0,0,2.33);
    details();
    for(const d of sides){
      for(let i=0;i<7;i++)box(amber,-6.83+1.49*i,1.99,d*1.58,.084,1.02,.079);
      for(let i=0;i<11;i++)box(steel,-6.28+.44*i,3.29,d*1.156,.12,.91,.11);
      for(let i=0;i<4;i++)box(alloy,-1.1+.74*i,2.94,d*1.116,.056,1.52,.061);
      for(let i=0;i<3;i++)box(amber,6.22+i*.39,1.89,d*1.61,.077,.81,.074);
      box(amber,6.63,2.32,d*1.61,.89,.09,.078);
      // 07 fleet number in stencil bars.
      for(const x of [3.09,3.52,4.37])box(ivory,x,2.67,d*1.597,.119,.61,.071);
      for(const y of [2.39,2.95])box(ivory,3.31,y,d*1.597,.52,.122,.071);
      box(ivory,4.19,2.95,d*1.597,.47,.12,.071);
      for(let i=0;i<paint.length;i++){
        const x=-13.5-i*12;
        if(paint[i]===alloy){
          for(const k of sides)box(iron,x+k*.55,2.96,d*1.6,.084,3.63,.087);
          for(let j=0;j<8;j++)box(iron,x,1.4+j*.44,d*1.6,1.19,.079,.091);
        }else{
          for(let j=-6;j<=6;j++){
            box(Math.abs(j)<=1?rust:iron,x+j*.86,2.85,d*(Math.abs(j)<=1?1.72:1.6),
              .085,Math.abs(j)<=1?2.68:3.12,.104);
          }
        }
      }
    }
  }

  const bridge=new THREE.InstancedMesh(outskirts.model(viaduct),outskirts.paint,80);
  bridge.name='Viaduct';bridge.frustumCulled=false;
  bridge.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  railway.add(bridge);
  const cars=outskirts.model(rollingStock);
  const trains=sides.map(d=>{
    const train=new THREE.Mesh(cars,outskirts.paint);
    train.name=d<0?'Eastbound freight':'Westbound freight';
    train.rotation.y=d<0?0:Math.PI;
    railway.add(train);
    return train;
  });
  const plume=new THREE.InstancedMesh(new THREE.PlaneGeometry(),
    new THREE.MeshBasicMaterial({color:0x38363b,map:vaporMap,transparent:true,
      opacity:.39,depthWrite:false}),16);
  plume.material.onBeforeCompile=shader=>volumeLight.smoke(shader);
  plume.name='Diesel exhaust';plume.frustumCulled=false;
  plume.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  railway.add(plume);
  const pose=new THREE.Object3D(),clip=new THREE.Frustum(),matrix=new THREE.Matrix4();
  const bounds=new THREE.Box3();
  function prepare(view){
    railway.visible=!battlefields.active();
    if(!railway.visible)return;
    const coarse=graphics.quality==='low' || view.position.y>32;
    cars.setDrawRange(0,coarse?cars.userData.coarse:Infinity);
    bridge.geometry.setDrawRange(0,coarse?bridge.geometry.userData.coarse:Infinity);
    clip.setFromProjectionMatrix(matrix.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse));
    const moving=!settings.reducedShake && !reducedMotion.matches;
    const time=moving?weatherClock.value:2;
    const extent=ARENA+186,length=extent*2+80,n=Math.ceil(extent/span);
    plume.count=bridge.count=0;
    for(let i=0;i<2;i++){
      const train=trains[i],side=sides[i],z=side*(ARENA+10);
      // Wrap only when the last car is through the far haze. The two
      // directions run at slightly different speeds, from opposite ends.
      const travel=(time*(i?12.1:10.6)+(i?76:-20)+extent)%length-extent;
      const x=-side*travel;
      train.position.set(x,deckHeight,z);
      if(moving && !coarse && Math.hypot(x-view.position.x,z-view.position.z)<scene.fog.far){
        for(let j=0;j<8;j++){
          const t=(time*.73+j/8)%1;
          pose.position.set(x+side*(.5+15*t),deckHeight+4.75+3.17*t+Math.sin(t*9)*.22,z);
          pose.quaternion.copy(view.quaternion);pose.rotateZ(t*3+j*2);
          pose.scale.setScalar((1.06+5.5*t)*(1-THREE.MathUtils.smoothstep(t,.59,1)));
          pose.updateMatrix();
          plume.setMatrixAt(plume.count++,pose.matrix);
        }
      }
      for(let k=-n;k<=n;k++){
        const cx=k*span;
        bounds.min.set(cx-span*.5,-1,z-3);
        bounds.max.set(cx+span*.5,deckHeight+1,z+3);
        if(clip.intersectsBox(bounds))bridge.setMatrixAt(bridge.count++,matrix.makeTranslation(cx,deckHeight,z));
      }
    }
    if(bridge.count)bridge.instanceMatrix.needsUpdate=true;
    if(plume.count)plume.instanceMatrix.needsUpdate=true;
  }
  return {prepare,east:trains[0],west:trains[1]};
})();
