'use strict';
// Frontline distant models. Ship one set of vertices per finish and role to
// WebGL, then update only the hull and turret transforms for each visible tank.
const fleet=(()=>{
  const group=new THREE.Group();
  group.name='Distant vehicles';
  const models=new Map(),hidden=[];
  const frustum=new THREE.Frustum(),bounds=new THREE.Sphere();
  const pose=new THREE.Matrix4(),aim=new THREE.Matrix4();
  const detailRange={low:15,medium:19,high:22,ultra:26};
  let shade,extras,revision;

  function instance(mesh,count=SQUAD_LIMIT){
    const draw=new THREE.InstancedMesh(mesh.geometry,mesh.material,count);
    draw.castShadow=mesh.castShadow;
    draw.receiveShadow=mesh.receiveShadow;
    draw.frustumCulled=false; // Individual instances are culled before packing.
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    draw.count=0;
    group.add(draw);
    return draw;
  }
  function parts(){
    const template=new THREE.Group();
    const fit=vehicleFittings(template);
    return {...fit,batch(){
      fit.build();
      return template.children.map(m=>instance(m));
    }};
  }
  function model(kind,enemy){
    const body=parts(),top=parts();
    const finish=enemy?roleColors[kind]:patrolFinish();
    const {hull,dark}=finish;
    const steel=0x585953,rubber=0x25282a;
    const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
    const tube=(r,h)=>new THREE.CylinderGeometry(r,r,h,8);
    body.part(hull,plateGeometry(tankProfiles.hull));
    for(const side of [-1,1]){
      const x=1.08*side;
      body.part(rubber,box(.55,.63,2.82),x,.415,0);
      body.part(dark,box(.57,.27,2.62),x,.81,-.05);
      body.part(hull,box(.5,.24,.73),x,1.01,-.85);
      body.part(hull,box(.45,.07,.38),side*.49,.99,.94);
      body.part(dark,box(.33,.04,.05),side*.49,1.044,.94);
      if(!enemy){
        body.glow(0xffefb7,box(.42,.025,.09),x,.962,1.03);
        body.part(0x7d7056,box(.51,.235,.8),x,1.1,-.86);
        for(const k of [-1,1])body.part(rubber,box(.54,.25,.06),x,1.11,-.86+k*.23);
      }
      for(let j=0;j<4;j++)body.part(rubber,box(.19,.03,.05),x,.96,.14+j*.11);
      body.glow(enemy?0xff743d:0xffefb7,box(.29,.15,.08),side*.62,.81,1.56,.5);
      if(enemy && kind==='rival'){
        body.part(0x24d9f7,new THREE.ConeGeometry(.39,1.85,4),x,.8,-1.24,-Math.PI/2);
        body.glow(0xa2ffff,box(.23,.08,1.9),x,.96,0);
      }
      if(enemy && kind==='heavy'){
        body.part(0x758298,box(.57,.52,1.9),side*1.24,.6,-.27);
        body.glow(0xff5030,box(.23,.08,2.6),x,.96,0);
      }
    }
    for(let j=0;j<5;j++)body.part(rubber,box(.84,.04,.066),0,.992,-1.32+j*.1);
    top.part(dark,plateGeometry(tankProfiles.turret));
    top.part(hull,plateGeometry(tankProfiles.roof));
    top.part(hull,box(.54,.34,.46),0,.04,.65);
    top.part(dark,box(.95,.25,.21),0,.05,-.75);
    top.part(steel,tube(.035,.6),-.48,.54,-.385);
    for(const side of [-1,1]){
      top.part(hull,box(.17,.27,.79),side*.69,.04,0,0,0,-side*.29);
      top.part(hull,box(.25,.09,.22),side*.39,.36,.3);
    }
    top.part(steel,tube(.39,.095),0,.325,-.08);
    top.part(dark,tube(.31,.075),0,.387,-.08);
    if(!enemy)top.part(hull,tube(.28,.04),0,.424,-.08);
    top.part(steel,tube(.11,1.63),0,.03,1.5,Math.PI/2);
    top.part(dark,tube(.16,.53),0,.03,1.04,Math.PI/2);
    top.part(steel,tube(.166,.3),0,.03,2.22,Math.PI/2);
    if(!enemy && finish!==PLAYER_COLS)dawnStripes(finish,body.glow,top.part);
    if(!enemy && kind!=='patrol')patrolTrim(kind,body,top);
    return {body:body.batch(),top:top.batch()};
  }
  // All players' units earn the same wave upgrades. Bake their silhouettes
  // once per upgrade, retaining the original materials on the close models.
  function equipment(unit){
    const key=state.loadout.length+':'+state.apTier;
    if(key!==revision){
      if(extras)for(const m of extras){group.remove(m);disposeObj(m);}
      const fit=parts();
      for(const m of unit.extras.children){
        const {x,y,z}=m.rotation;
        const add=m.material.isMeshBasicMaterial?fit.glow:fit.part;
        add(m.material.color.getHex(),m.geometry.clone().scale(...m.scale.toArray()),
          m.position.x,m.position.y,m.userData.restZ??m.position.z,x,y,z);
      }
      extras=fit.batch();
      revision=key;
    }
    return extras;
  }
  function write(batch,matrix){
    for(const m of batch)m.setMatrixAt(m.count++,matrix);
  }
  // Keep one batch per attachment and side. Mixed designs still share the
  // three base models and their transforms across the entire army.
  function attachment(id,enemy,trim,matrix){
    if(!id || id==='stock')return;
    const key=enemy?'red-'+id:id;
    let batch=models.get(key);
    if(!batch){
      const fit=parts();
      trim(id,fit,enemy);
      batch=fit.batch();
      models.set(key,batch);
    }
    write(batch,matrix);
  }
  function draw(unit,enemy,view,range){
    const mesh=unit.mesh;
    // Visibility is established by recon before this pass. Bosses have
    // dedicated silhouettes and telegraphs, and drivers keep their markers.
    if(!mesh?.visible || unit.boss || (!enemy && !unit.alive))return;
    const data=mesh.userData;
    const threshold=range+(data.compact?-1.5:1.5);
    if((!squad.command && unit===player) ||
        mesh.position.distanceToSquared(view.position)<threshold*threshold){
      if(data.compact){data.compact=false;placeLinks(data);}
      return;
    }
    hidden.push(mesh);
    mesh.visible=false;
    data.compact=true;
    bounds.center.copy(mesh.position);
    bounds.radius=4*mesh.scale.x;
    if(!frustum.intersectsSphere(bounds))return;

    const spec=patrolModels[unit.modelType];
    const kind=enemy?unit.role:spec.hull || unit.modelType;
    let parts=models.get(kind);
    if(!parts){
      parts=model(kind,enemy);
      models.set(kind,parts);
    }
    const turret=enemy?unit.turret:unit.turretMesh;
    mesh.updateMatrix();
    data.chassis.updateMatrix();
    turret.updateMatrix();
    pose.multiplyMatrices(mesh.matrix,data.chassis.matrix);
    aim.multiplyMatrices(pose,turret.matrix);
    write(parts.body,pose);
    write(parts.top,aim);
    if(spec?.hull){
      attachment(spec.drive,enemy,driveTrim,pose);
      attachment(spec.kit,enemy,kitTrim,aim);
    }
    if(unit.extras)write(equipment(unit),aim);
    shade.setMatrixAt(shade.count++,mesh.matrix);
  }
  function prepare(view){
    if(!shade){
      const m=groundShade(4.7,5.6);
      m.material.map=treadShade;m.material.opacity=.95;
      m.updateMatrix();
      m.geometry.applyMatrix4(m.matrix);
      shade=instance(m,2*SQUAD_LIMIT);
      scene.add(group);
    }
    for(const m of group.children)m.count=0;
    // Keep a little overlap at each zoom transition to avoid toggling detail
    // on every frame while panning and turning near the boundary.
    const range=detailRange[graphics.quality];
    frustum.setFromProjectionMatrix(pose.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse));
    for(const unit of squad.units)draw(unit,false,view,range);
    for(const e of enemies)draw(e,true,view,range);
    for(const m of group.children){
      m.visible=m.count>0;
      if(m.visible)m.instanceMatrix.needsUpdate=true;
    }
    group.visible=true;
  }
  function restore(){
    // Never expose temporary visibility changes to targeting or the minimap.
    for(const mesh of hidden)mesh.visible=true;
    hidden.length=0;
    group.visible=false;
  }
  function reset(){
    if(!shade)return;
    restore();
    group.removeFromParent();
    disposeObj(group);
    group.clear();
    models.clear();
    shade=extras=revision=null;
  }
  return {prepare,restore,reset};
})();
