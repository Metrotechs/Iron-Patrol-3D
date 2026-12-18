'use strict';
// Baked industrial kits. Bodywork, running lights and moving machinery each
// share their own draw, even when the original assembly has dozens of parts.
const baseArt=(()=>{
  const kits=new Map(),instances=new WeakMap();
  const lamp=c=>new THREE.Color(c).multiplyScalar(2.3);
  const sides=[-1,1],cube=new THREE.BoxGeometry();

  function kit(kind,key,faction){
    const {black=0x19212a,steel=0x475863,edge=0x879697,concrete=0xaca997,ivory=0xebe5cc,
      armor=0x566643,olive=0x8a995a,gold=0xffb432,orange=0xd96a23,glass=0x316579,
      brick=0xbc5422,gear=gold}=faction?.palette||{};
    const green=lamp(faction?.palette.green??0xa6ff40),ice=lamp(faction?.palette.ice??0x45eaff),
      amber=lamp(faction?.palette.amber??0xff9325),red=lamp(0xff3525);
    const root=new THREE.Group(),body=new THREE.Group();
    root.name=kind;body.name='Hull';root.add(body);
    const airborne=kind.startsWith('air-');
    const paint=airborne?vehicleFinish(0xffffff,.31,.55):enamel(0xffffff,.19,.7);
    if(!airborne && kind!=='ore' && kind!=='builder'){
      paint.onBeforeCompile=shader=>{
        skyShade(shader,true);
        // These batches contain upright walls as well as horizontal roofs.
        shader.vertexShader=shader.vertexShader.replace('skyUp=1.;','skyUp=normal.y;');
      };
    }
    paint.vertexColors=true;
    const light=new THREE.MeshBasicMaterial({vertexColors:true});
    const off=new THREE.MeshBasicMaterial({color:0xfa741e});
    const pose=new THREE.Object3D(),point=new THREE.Vector3(),tint=new THREE.Color();
    const parts=new Map();
    let parent=body;
    function moving(name,x=0,y=0,z=0){
      parent=new THREE.Group();
      parent.name=name;
      parent.position.set(x,y,z);
      body.add(parent);
      return parent;
    }
    // Convert to flat triangles once per design. Only the completed batches
    // are sent to WebGL. The small pieces need no runtime scene nodes.
    function add(geo,c,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0){
      const channel=c==='canopy'?2:c.isColor?1:0;
      if(!parts.has(parent))parts.set(parent,[null,null]);
      const dst=parts.get(parent)[channel]??={p:[],uv:[],rgb:[],ends:[]};
      const {position,uv}=geo.attributes,idx=geo.index;
      pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(rx,ry,rz);
      pose.updateMatrix();
      tint.set(channel===2?0xffffff:c);
      const n=idx?idx.count:position.count;
      for(let i=0;i<n;i++){
        const j=idx?idx.getX(i):i;
        point.fromBufferAttribute(position,j).applyMatrix4(pose.matrix);
        dst.p.push(point.x,point.y,point.z);
        dst.uv.push(uv.getX(j),uv.getY(j));
        dst.rgb.push(tint.r,tint.g,tint.b);
      }
      dst.ends.push(dst.p.length/3);
    }
    function box(c,x,y,z,w,h,d,rx,ry,rz){
      add(cube,c,x,y,z,w,h,d,rx,ry,rz);
    }
    function drum(c,x,y,z,r,h,top=r,n=12,rx=0,rz=0){
      add(new THREE.CylinderGeometry(top,r,h,n),c,x,y,z,1,1,1,rx,0,rz);
    }
    function shell(c,x,y,z,w,h,d,cut=.22,inset=.08){
      const a=w/2,b=d/2;
      add(plateGeometry([[0,a,b,cut],[h,a-inset,b-inset,cut]]),c,x,y,z);
    }
    function hoop(c,x,y,z,r,t,rx=Math.PI/2){
      add(new THREE.TorusGeometry(r,t,5,20),c,x,y,z,1,1,1,rx);
    }
    function vent(x,y,z,w,d){
      box(black,x,y,z,w,.08,d);
      for(let i=-2;i<=2;i++)box(edge,x,y+.055,z+i*d*.18,w*.91,.075,d*.095,-.25);
    }
    function stripe(x,y,z,w,d){
      box(black,x,y,z,w,.10,d);
      const n=Math.round(w/.47);
      for(let i=0;i<n;i++)box(gold,x+(i-(n-1)/2)*w/n,y+.055,z,.19,.024,d*.93,0,.48);
    }
    function pad(w){
      shell(black,0,.025,0,w,.24,w,.42,.06);
      shell(steel,0,.265,0,w-.24,.13,w-.24,.36,.08);
      for(const sx of sides)for(const sz of sides){
        const p=w/2-.48;
        box(concrete,sx*p,.39,sz*p,.42,.16,.42);
        drum(steel,sx*p,.49,sz*p,.11,.07,.11,6);
      }
    }
    // The same ribbed gate and corner reflectors mark all service entrances.
    function gate(z,w,h){
      box(black,0,.42+h/2,z,w,h,.18);
      for(let i=0;i<6;i++)box(edge,0,.42+(i+.5)*h/6,z+.11,w-.46,h/6-.042,.13);
      for(const s of sides){
        box(gold,s*(w/2-.12),.4+h/2,z+.11,.21,h,.22);
        box(black,s*(w/2-.12),.56+h*.2,z+.12,.22,.22,.24);
        box(green,s*(w/2-.12),h+.18,z+.24,.12,.35,.04);
      }
      stripe(0,h+.47,z,w+.2,.4);
    }

    if(kind==='hq'){
      pad(8);
      shell(armor,0,.38,-.15,7.1,1.85,6.38,.75,.17);
      shell(black,0,2.23,-.15,6.94,.23,6.16,.75,.05);
      shell(olive,0,2.46,-.15,6.84,.2,6.05,.72,.05);
      for(const side of sides){
        const x=side*3.2;
        for(const end of sides){
          shell(steel,x,.38,end*2.36,1.1,1.36,1.64,.18,.15);
          box(gold,x,1.77,end*2.36,.7,.12,1.26);
          box(black,x,1.85,end*2.36,.55,.08,.8);
          box(green,x,1.9,end*2.36,.34,.06,.5);
        }
        for(let i=-2;i<=2;i++)box(steel,side*3.46,1.15,i*.66,.31,1.48,.15,0,0,side*.09);
        vent(side*2.72,2.66,0,.69,2.28);
        for(const z of [-1.85,1.85])box(black,side*2.7,2.72,z,.79,.12,.74);
        box(concrete,side*1.95,1.49,2.69,.62,2.24,.89,.12);
      }
      gate(3.01,3.43,1.68);
      // Upper command deck with blue wraparound windows and rooftop lettering.
      shell(steel,0,2.66,.29,4.58,.42,4.12,.4,.2);
      shell(glass,0,3.08,.29,4.12,.68,3.64,.42,0);
      for(const s of sides){
        for(let i=-2;i<=2;i++){
          box(black,i*.78,3.41,.29+s*1.8,.09,.71,.09);
          box(black,s*2.04,3.41,.29+i*.64,.09,.71,.1);
        }
        box(green,s*2.07,3.15,.29,.05,.09,2.5);
      }
      shell(black,0,3.76,.29,4.54,.21,4.02,.48,0);
      shell(olive,0,3.97,.29,4.52,.22,4,.49,.18);
      shell(armor,0,4.19,.29,3.84,.06,3.3,.4,0);
      if(faction)faction.crest(add,box);
      else{
        for(const x of [-1.51,-.52,.27,1.36])box(ivory,x,4.255,.29,.33,.04,1.9);
        box(ivory,-1.02,4.255,.29,1,.04,.34);
        for(const z of [-.5,1.08])box(ivory,.8,4.255,z,1.12,.04,.33);
        box(ivory,1.19,4.28,.95,.3,.04,1,0,.74);
      }
      box(green,0,4.237,1.76,2.72,.06,.16);
      drum(steel,1.62,3.63,-2.12,.24,2.18,.17);
      drum(black,1.62,5.22,-2.12,.075,1.34);
      drum(red,1.62,5.96,-2.12,.11,.22);
      drum(steel,-1.47,3.32,-2.05,.55,1.38,.31);
      // A spinning radar dish and raised pickup.
      moving('Rotor',-1.47,4.19,-2.05);
      box(black,0,0,0,.27,.46,.3);
      drum(steel,0,.35,0,.26,.4,1.05,16,.78);
      drum(ivory,0,.51,.16,1.035,.09,1.08,16,.78);
      drum(black,0,.79,.44,.055,.82,.055,8,.78);
      drum(green,0,1.07,.73,.16,.18,.16,8,.78);
    }
    if(kind==='extractor'){
      pad(4);
      drum(armor,0,.72,0,1.66,.68,1.45);
      drum(gold,0,1.09,0,1.45,.13);
      drum(black,0,1.17,0,1.32,.11);
      hoop(ice,0,1.22,0,1.07,.11);
      // Four braced legs with a piston driving the lift drum.
      for(const a of sides)for(const b of sides){
        box(black,a*1.16,.93,b*1.16,.48,1.1,.48);
        box(gold,a*.98,1.79,b*.98,.31,2.81,.31,-b*.24,0,a*.24);
        box(edge,a*.71,2.98,b*.71,.41,.24,.41);
        box(ice,a*.71,3.12,b*.71,.22,.06,.22);
      }
      drum(steel,0,3,0,.97,.26,.92,8);
      drum(orange,0,3.21,0,.8,.22,.68,8);
      hoop(ice,0,3.33,0,.5,.09);
      stripe(0,.74,1.56,1.87,.41);
      moving('Lift',0,1.74,0);
      drum(edge,0,1,0,.32,1.95);
      drum(gold,0,1.98,0,.41,.18);
      drum(black,0,0,0,.73,.53,.68);
      drum(ice,0,.07,0,.73,.19);
      drum(steel,0,.31,0,.72,.14,.51);
    }
    if(kind==='plant'){
      pad(6);
      shell(steel,0,.37,0,5.37,1.3,5.39,.53,.31);
      shell(black,0,1.67,0,4.89,.19,4.95,.38,.03);
      // Paired flared cooling stacks with luminous reactor wells.
      for(const s of sides){
        const x=s*1.25;
        drum(steel,x,2.02,-1.1,1.17,.44,1.15);
        drum(orange,x,2.7,-1.1,1.12,1.1,.87);
        drum(ivory,x,3.43,-1.1,.87,.45,1);
        drum(orange,x,3.84,-1.1,1,.4,1.19);
        drum(steel,x,4.09,-1.1,1.22,.18);
        drum(black,x,4.19,-1.1,.99,.07);
        hoop(amber,x,4.24,-1.1,.74,.1);
        for(let i=-2;i<=2;i++)box(steel,x+.31*i,4.31,-1.1,.076,.08,1.35);
        for(let i=-1;i<=1;i++){
          box(edge,s*2.53,.98,-1.03+i*.71,.32,1.23,.26);
          drum(gold,s*2.28,1.15,1.17+i*.36,.11,1.44,.11,8,0,Math.PI/2);
        }
        vent(s*1.98,1.89,1.27,.68,1.66);
      }
      shell(orange,0,.41,1.34,3.16,1.71,2.73,.31,.12);
      shell(black,0,2.12,1.34,2.83,.24,2.39,.24,.08);
      for(const s of sides)box(gold,s*1.17,2.36,1.34,.16,.09,1.72);
      box(amber,.08,2.39,.94,.42,.07,1.32,0,-.79);
      box(amber,0,2.39,1.34,1.12,.07,.28);
      box(amber,-.08,2.39,1.74,.42,.07,1.32,0,-.79);
      gate(2.53,1.87,1.17);
      moving('Rotor',0,0,-1.1);
      // Offset phase lights are driven by the rotation of this small beacon.
      drum(steel,0,3.47,0,.12,3.32);
      box(gold,0,5.09,0,.48,.11,.38);
      box(red,0,5.16,.16,.41,.14,.13);
    }
    if(kind==='factory'){
      // Amber loading bay. The exposed gear turns with production and the
      // scanner travels across the striped workshop door.
      pad(6);
      shell(black,0,.38,-.13,5.56,.57,5.22,.29,.12);
      shell(brick,0,.95,-.13,5.21,1.76,5.05,.27,.09);
      shell(black,0,2.71,-.13,5.36,.21,5.18,.37,.1);
      shell(orange,0,2.92,-.13,5.24,.18,5.06,.36,.13);
      gate(2.46,3.55,1.84);
      for(const s of sides){
        const x=s*2.28;
        box(steel,x,1.49,2.06,.75,2.19,1.09);
        box(gold,x,2.69,2.06,.82,.22,1.16);
        box(black,x,2.85,2.06,.49,.13,.77);
        box(amber,x,2.94,2.06,.27,.12,.55);
        for(let i=-2;i<=2;i++){
          const z=i*.82-.32;
          box(black,s*2.57,1.95,z,.16,.7,.74);
          box(glass,s*2.66,1.95,z,.08,.51,.61);
          box(steel,s*2.66,1.43,z+.4,.39,2.16,.12);
          box(gold,s*2.79,1.43,z+.4,.16,1.28,.16);
        }
        vent(s*2.09,3.13,.04,.49,2.63);
        box(gold,s*2.09,3.18,1.73,.5,.13,.48);
      }
      // Sawtooth skylights behind the machinery and one banded chimney.
      for(let i=0;i<4;i++){
        const x=-2+i*.91;
        box(steel,x,3.39,-2.04,.96,.18,.92,0,0,.54);
        box(glass,x+.38,3.39,-2.04,.1,.48,.78);
      }
      drum(black,1.85,3.25,-2.03,.62,.43,.52,8);
      drum(brick,1.85,3.8,-2.03,.48,.85,.4);
      drum(ivory,1.85,3.94,-2.03,.48,.19);
      drum(steel,1.85,4.28,-2.03,.47,.19);
      drum(black,1.85,4.38,-2.03,.34,.06);
      shell(black,0,3.1,.36,3.58,.22,3.57,.45,.06);
      drum(steel,0,3.35,.36,1.61,.07,1.61,20);
      drum(black,0,3.41,.36,1.51,.08,1.51,20);
      moving('Rotor',0,3.52,.36);
      drum(gear,0,0,0,1.14,.16,1.14,24);
      for(let i=0;i<8;i++){
        const a=i*TAU/8;
        box(gear,1.24*Math.sin(a),0,1.24*Math.cos(a),.5,.16,.44,0,a);
      }
      drum(black,0,.09,0,.57,.07);
      drum(edge,0,.17,0,.25,.12,.25,6);
      moving('Scanner',0,1.32,2.75);
      box(amber,0,0,0,3.02,.12,.08);
    }
    if(kind==='lab'){
      // A round glass rotunda, a flask sign and a double-ended orbital
      // scanner make the lab recognizable at the widest command zoom.
      const blue=0x246fa4,navy=0x143156,ceramic=0xd1dbce;
      pad(6);
      drum(steel,0,.76,0,2.79,.78,2.44,8);
      drum(ivory,0,1.28,0,2.45,.37,2.32,12);
      drum(blue,0,1.93,0,2.27,1.1,2.27,16);
      drum(ice,0,1.54,0,2.3,.08,2.3,16);
      drum(navy,0,2.52,0,2.36,.21,2.49,16);
      for(let i=0;i<16;i++){
        const a=i*TAU/16;
        box(steel,2.26*Math.sin(a),1.95,2.26*Math.cos(a),.09,1.01,.13,0,a);
      }
      for(const s of sides){
        for(const t of sides){
          const x=s*2.03,z=t*2.03;
          drum(navy,x,1.1,z,.66,1.42,.59,8);
          drum(ceramic,x,2.08,z,.61,.56,.53,8);
          drum(blue,x,2.42,z,.45,.12,.45,8);
          hoop(ice,x,2.49,z,.31,.055);
        }
        // Side pylons supporting the scan deck.
        box(ceramic,s*2.55,2.07,0,.59,2.68,1.08,0,0,s*.1);
        box(navy,s*2.49,3.46,0,.67,.15,1.15);
        box(ice,s*2.49,3.58,0,.28,.11,.89);
        box(ceramic,s*.88,1.21,2.51,.38,1.72,.84);
        box(green,s*.88,1.54,2.95,.14,.58,.04);
      }
      box(navy,0,1.22,2.53,1.46,1.66,.52);
      for(const s of sides)box(blue,s*.35,1.14,2.81,.64,1.44,.05);
      box(ivory,0,2.11,2.57,2.22,.24,.81);
      drum(ceramic,0,2.81,0,2.52,.43,2.37,16);
      drum(blue,0,3.27,0,2.36,.53,1.89,16);
      drum(navy,0,3.57,0,1.92,.17,1.92,24);
      hoop(ice,0,3.65,0,1.81,.053);
      // Chamfered flask lines are painted, with the liquid on the light
      // batch so that all the status colors change together during outages.
      box(ivory,0,3.71,-1.13,1.2,.09,.26);
      for(const s of sides){
        box(ivory,s*.34,3.71,-.75,.26,.09,.68);
        box(ivory,s*.72,3.71,.24,.29,.09,1.67,0,s*.51);
      }
      box(ivory,0,3.71,.96,2.25,.09,.27);
      box(ice,0,3.71,.59,1.25,.1,.34);
      box(ice,0,3.71,.27,.9,.1,.33);
      drum(ice,.05,3.73,-.23,.118,.09,.118,8);
      // A low rail supports the orbital probes. The dark undercut separates
      // the carriage from the roof glass in shallow camera views.
      hoop(navy,0,3.62,0,2.04,.105);
      moving('Rotor',0,3.81,0);
      for(const s of sides){
        box(steel,s*2.11,0,0,.4,.27,.76);
        drum(navy,s*2.11,.135,0,.18,.12,.16,8);
        add(new THREE.OctahedronGeometry(.29),ice,s*2.11,.29,0);
      }
    }
    if(kind==='wall'){
      // One batch per segment. Horizontal joints line up on all four sides.
      shell(steel,0,.03,0,1.99,.47,1.99,.13,.07);
      shell(concrete,0,.5,0,1.87,1.14,1.87,.14,.16);
      shell(black,0,1.64,0,1.87,.18,1.87,.16,.02);
      shell(armor,0,1.82,0,1.75,.13,1.75,.16,0);
      for(const s of sides)for(const t of sides){
        box(steel,s*.77,.91,t*.77,.22,1.29,.22);
        drum(edge,s*.65,1.96,t*.65,.1,.065,.1,6);
      }
      stripe(0,1.97,0,1.54,.59);
    }
    if(kind==='helipad'){
      pad(6);
      drum(black,0,.38,0,2.7,.12,2.7,24);
      hoop(ivory,0,.46,0,2.3,.085);
      box(ivory,0,.48,0,1.85,.06,.35);
      for(const s of sides){
        box(ivory,s*.93,.48,0,.35,.06,2.65);
        for(const t of sides)drum(green,s*2.45,.61,t*2.45,.13,.23);
      }
    }
    if(kind==='hangar'){
      pad(6);
      shell(armor,0,.36,0,5.3,2.45,5.3,.5,.25);
      shell(steel,0,2.81,0,4.9,.57,5,.5,.32);
      gate(2.66,3.8,2.35);
      for(const s of sides){
        box(gold,s*1.65,3.42,0,.24,.12,3.7);
        box(ice,s*2.2,2.25,2.52,.25,.28,.12);
        box(ivory,s*.5,3.43,.3,.28,.12,1.6,0,s*.73);
      }
      vent(0,3.4,-1.25,1.85,.8);
    }
    if(kind==='sam' || kind==='radar'){
      pad(4);
      shell(armor,0,.34,0,3.4,1.03,3.4,.4,.23);
      drum(black,0,1.5,0,1.25,.3);
      if(kind==='radar'){
        drum(steel,0,2.45,0,.56,1.8,.27);
        moving('Rotor',0,3.45,0);
        box(edge,0,.1,0,3.48,1.31,.32,-.36);
        for(let i=-3;i<=3;i++)box(black,i*.46,.14,.17,.12,1.22,.1,-.36);
        box(ice,0,.8,-.24,3.36,.09,.09);
      }else{
        moving('Rotor',0,1.94,0);
        box(olive,0,0,0,2,.75,1.24);
        for(const s of sides){
          box(steel,s*.91,.54,0,1.03,1.02,2.46,-.62);
          for(const t of sides)for(const j of sides)
            drum(t>0?amber:black,s*.91+j*.235,1.28+t*.19,.99-t*.14,.19,.16,.14,8,.95);
        }
      }
      parent=body;
    }
    if(kind==='sentry'){
      pad(4);
      drum(armor,0,.95,0,1.74,1.16,1.13,8);
      drum(black,0,1.61,0,1.26,.29);
      drum(gold,0,1.79,0,1.15,.14);
      drum(steel,0,2.04,0,.88,.42);
      hoop(green,0,2.03,0,.9,.079);
      for(const s of sides)for(const t of sides){
        box(gold,s*.98,.98,t*.98,.25,1.22,.25,-t*.36,0,s*.36);
      }
      moving('Rotor',0,2.18,0);
      drum(black,0,.17,0,1.18,.35,1.11,8);
      drum(olive,0,.43,0,1.04,.26,.9,8);
      for(const s of sides){
        box(steel,s*.85,.99,0,.37,1.58,.74,0,0,-s*.14);
        box(gold,s*.94,1.82,0,.53,.22,.78);
        box(ice,s*.83,1.86,.29,.29,.1,.51);
      }
      hoop(steel,0,1.23,.21,.87,.16,0);
      hoop(ice,0,1.23,.3,.73,.058,0);
      box(steel,0,.88,-.68,1.06,.88,.57,-.25);
      vent(0,1.35,-.81,.81,.51);
      moving('Pulse',0,3.36,0);
      add(new THREE.IcosahedronGeometry(.51,0),ice,0,0,0);
    }
    if(kind==='repair'){
      pad(6);
      shell(armor,0,.36,-.47,5.34,1.82,4.56,.4,.1);
      shell(black,0,2.18,-.47,5.45,.22,4.72,.46,.04);
      shell(ivory,0,2.4,-.47,5.29,.25,4.56,.41,.13);
      gate(1.78,3.54,1.49);
      for(const s of sides){
        box(edge,s*2.25,1.49,1.82,.65,2.26,1.13);
        box(olive,s*2.25,2.66,1.82,.69,.11,1.18);
        box(green,s*2.25,2.73,1.82,.39,.08,.79);
        vent(s*2.1,2.68,-.67,.61,2.7);
        box(black,s*1.52,.41,2.44,.15,.1,1.05);
        for(let i=-1;i<=1;i++)box(steel,s*2.55,1.3,-.77+i,.35,1.76,.26);
      }
      shell(0xc82e2c,0,2.65,-.49,3.15,.14,3.13,.4,.03);
      box(ivory,0,2.81,-.49,2.54,.1,.83);
      box(ivory,0,2.82,-.49,.83,.1,2.54);
      moving('Lift',0,1.34,2.06);
      box(green,0,0,0,3.06,.092,.15);
    }
    if(kind==='ore'){
      const rand=seededVisuals(10411);
      // Embedded crystal points share a slate matrix and thin seams of light.
      drum(0x453f3f,0,.18,0,1.93,.35,1.54,9);
      for(let i=0;i<12;i++){
        const a=i*TAU/12;
        add(new THREE.DodecahedronGeometry(1,0),i%3?steel:0x767e77,
          Math.cos(a)*1.21,.29,Math.sin(a)*1.21,.66,.37+rand()*.29,.59,rand(),rand(),rand());
      }
      for(let i=0;i<8;i++){
        const a=i*TAU/7,r=i===7?0:.85,x=r*Math.cos(a),z=r*Math.sin(a);
        const h=i===7?2.62:1.14+rand()*.81,w=i===7?.55:.28+rand()*.15;
        const rx=z*.3,rz=-x*.3;
        const c=i%3===0?0x109db1:0x19cef4;
        add(new THREE.CylinderGeometry(w,w*.84,h,5),c,x,h*.5+.13,z,1,1,1,rx,0,rz);
        const rise=.48*h+.15;
        const tx=x-Math.sin(rz)*rise,tz=z+Math.sin(rx)*rise;
        const ty=h*.5+.13+rise*Math.cos(rx)*Math.cos(rz);
        add(new THREE.ConeGeometry(w,.64,5),i%2?ice:0x9cffff,tx,ty,tz,1,1,1,rx,0,rz);
      }
      moving('Pulse',0,3.08,0);
      for(const angle of [0,Math.PI/2])add(new THREE.OctahedronGeometry(1),ice,
        0,0,0,.093,.55,.093,0,0,angle);
    }
    if(kind==='builder'){
      // The forearm folds back over the tracks for travel. Keep the beam
      // anchor on the articulated tool, including during movement.
      shell(steel,0,.25,0,1.99,.69,2.93,.18,.06);
      shell(gold,0,.95,0,2.36,.25,2.9,.22,.06);
      for(const s of sides){
        const x=s*1.0;
        box(black,x,.49,0,.55,.84,3.02);
        for(let i=-5;i<=5;i++)box(steel,x,.5,i*.284,.6,.9,.15);
        box(gold,x,1.04,0,.55,.19,3.18);
        box(black,x,1.16,0,.39,.07,2.72);
        for(let i=-3;i<=3;i++)box(gold,x,1.21,i*.38,.36,.07,.15,0,.42);
        box(ivory,x,1.01,1.56,.29,.17,.11);
        box(red,x,1.01,-1.59,.23,.11,.06);
      }
      shell(black,0,1.17,-.78,1.59,.51,1.13,.14,.06);
      shell(glass,0,1.68,-.78,1.46,.62,1.03,.12,.09);
      box(gold,0,2.34,-.78,1.54,.17,1.11);
      vent(0,2.43,-.78,.91,.62);
      box(amber,.63,2.54,-.77,.15,.24,.23);
      drum(steel,0,1.36,.49,.63,.3);
      drum(black,0,1.55,.49,.48,.13);
      for(const s of sides)box(gold,s*.34,1.79,.49,.18,.57,.61);
      const arm=moving('Arm',0,1.91,.49);
      drum(steel,0,0,0,.25,1.08,.25,10,0,Math.PI/2);
      box(gold,0,.46,.61,.41,.42,1.76,-.64);
      box(black,0,.66,.5,.26,.26,1.24,-.64);
      drum(steel,0,.92,1.22,.31,.65,.31,10,0,Math.PI/2);
      for(const s of sides)drum(gold,s*.34,.92,1.22,.17,.08,.17,8,0,Math.PI/2);
      parent=new THREE.Group();
      parent.name='Elbow';parent.position.set(0,.92,1.22);
      arm.add(parent);
      box(orange,0,-.39,.59,.32,.32,1.45,.59);
      drum(black,0,-.89,1.16,.26,.46,.19,8);
      drum(green,0,-1.1,1.16,.13,.22,.17,8);
      const tip=new THREE.Object3D();
      tip.name='Tool';tip.position.set(0,-1.21,1.16);
      parent.add(tip);
    }

    if(airborne)airArt.build(kind.slice(4),{box,shell,drum,hoop,moving,add});
    const size={helipad:6,hangar:6,radar:4,sam:4,wall:2,extractor:4,sentry:4,plant:6,repair:6,factory:6,lab:6,hq:8}[kind];
    if(size){
      const r=size/2-.09;
      parent=new THREE.Group();
      parent.name='Frame';
      root.add(parent);
      for(const s of sides)for(const t of sides){
        box(steel,s*r,.5,t*r,.12,1,.12);
        box(gold,s*r,.14,t*r,.18,.28,.18);
      }
      parent=new THREE.Group();
      parent.name='Gantry';
      root.add(parent);
      for(const s of sides){
        for(const t of sides)box(gold,s*r,0,t*r,.16,.34,.16);
        box(amber,0,0,s*r,r*2,.085,.1);
        box(amber,s*r,0,0,.1,.085,r*2);
      }
    }
    if(!parts.size)throw new Error('Unknown base model '+kind);
    let canopy;
    for(const [group,batches] of parts){
      batches.forEach((batch,i)=>{
        if(!batch)return;
        const geo=new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(batch.p,3));
        geo.setAttribute('uv',new THREE.Float32BufferAttribute(batch.uv,2));
        geo.setAttribute('color',new THREE.Float32BufferAttribute(batch.rgb,3));
        geo.computeVertexNormals();
        geo.userData.panelEnds=batch.ends;
        if(i===2 && !canopy){
          canopy=new THREE.MeshStandardMaterial({color:0x0b2436,roughness:.13,emissive:0x082333});
          canopy.defines.USE_UV=1;
          canopy.onBeforeCompile=shader=>surfaceLight.glass(shader,'1.');
        }
        const mesh=new THREE.Mesh(geo,i===2?canopy:i?light:paint);
        if(i===2)mesh.name='Canopy';
        mesh.castShadow=mesh.receiveShadow=!i;
        group.add(mesh);
      });
    }
    const height=new THREE.Box3().setFromObject(body).max.y;
    if(kind!=='wall' && !airborne){
      const span=size||3.6;
      root.add(groundShade(span+1.5,span+1.5));
    }
    const data={root,height,light,off,count:0,key};
    kits.set(key,data);
    return data;
  }

  function create(kind,faction){
    const key=faction?faction.name+'/'+kind:kind;
    const source=kits.get(key)||kit(kind,key,faction);
    const mesh=source.root.clone(),lamps=[];
    source.count++;
    const part=name=>mesh.getObjectByName(name);
    const body=part('Hull');
    body.traverse(p=>{if(p.material===source.light)lamps.push(p);});
    instances.set(mesh,{kind,source,body,lamps,gantry:part('Gantry'),frame:part('Frame'),
      arm:part('Arm'),elbow:part('Elbow'),
      rotor:part('Rotor'),scanner:part('Scanner'),lift:part('Lift'),pulse:part('Pulse'),tool:part('Tool')});
    update(mesh,1,true,0,false,0);
    return mesh;
  }
  function update(mesh,progress,powered,time,working,heading=0){
    const item=instances.get(mesh);
    if(!item)return;
    const {kind,source,body,lamps,gantry,frame,arm,elbow,rotor,scanner,lift,pulse}=item;
    const online=powered && progress>=1;
    if(item.online!==online){
      for(const p of lamps)p.material=online?source.light:source.off;
      item.online=online;
    }
    if(gantry){
      frame.visible=gantry.visible=progress<1;
      body.scale.y=.18+.82*progress;
      if(gantry.visible){
        frame.scale.y=gantry.position.y=.38+(source.height-.38)*progress+.12*Math.sin(time*7);
      }
    }
    if(rotor){
      if(kind==='sentry' || kind==='sam')rotor.rotation.y=heading;
      else if(kind==='factory' || kind==='lab'){
        // Retain the current orientation across power cuts and empty queues.
        const dt=Math.max(0,time-(item.lastTime??time));
        item.lastTime=time;
        if(online && working)rotor.rotation.y+=dt*(kind==='factory'?-1.15:2.7);
        if(scanner){
          scanner.visible=online && working;
          scanner.position.y=1.32+.78*Math.sin(time*4);
        }
      }else if(online)rotor.rotation.y=time*(kind==='hq'?1.16:3.8);
    }
    if(lift){
      if(kind==='repair'){
        lift.visible=online && working;
        lift.position.y=1.24+.66*Math.sin(time*5);
      }else if(online)lift.position.y=1.74+.29*Math.sin(time*3.6);
    }
    if(pulse){
      pulse.visible=online;
      pulse.rotation.y=time*2;
      pulse.scale.setScalar((working?1.24:.92)+.12*Math.cos(time*5));
    }
    if(arm){
      mesh.rotation.y=heading;
      const elapsed=Math.max(0,time-(item.lastTime??time));
      item.lastTime=time;
      item.reach=lerp(item.reach||0,working?1:0,1-Math.exp(-12*elapsed));
      arm.rotation.x=lerp(-.39,.24+.115*Math.sin(time*4.5),item.reach);
      elbow.rotation.x=1.17*(1-item.reach);
    }
  }
  function tip(mesh,target){
    return instances.get(mesh).tool.getWorldPosition(target);
  }
  function dispose(mesh){
    const item=instances.get(mesh);
    if(!item)return;
    instances.delete(mesh);
    mesh.removeFromParent();
    if(--item.source.count===0){
      disposeObj(item.source.root);
      item.source.off.dispose();
      kits.delete(item.source.key);
    }
  }
  function destroy(x,z,kind){
    const k=kind==='hq'?1.55:kind==='wall'?.55:1;
    ordnance.ignite(x,z,k,'structure');
    leaveScorch(x,z,k);
    debris(x,z,k);
    blastLight(x,z,12*k);
    burst(x,z,Math.ceil(8*k),0xff9a3d,5*k,.52,'fire',1.5*k);
    burst(x,z,Math.ceil(8*k),0x4c4948,3*k,1.7,'smoke',2*k);
    burst(x,z,Math.ceil(9*k),0xffc974,7*k,.43,'spark',.47);
  }
  return {create,update,dispose,tip,destroy};
})();
