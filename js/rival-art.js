'use strict';
// Redwing uses the same chassis as the player's structures, but a separate
// set of baked batches. Team colors never change a shared mesh at runtime.
const rivalArt=(()=>{
  const palette={
    black:0x211b29,steel:0x55465a,edge:0xb09b9c,armor:0x9d2134,olive:0xf13d43,
    glass:0x415475,gold:0xf24346,orange:0xbd2434,brick:0x932333,gear:0xffcc6a,
    green:0xff5340,ice:0xff8766,amber:0xffb231
  };

  // Wide, split feathers deliberately keep their silhouette at command zoom.
  // The same artwork is used for the enamel roof badge and the fabric standard.
  function emblem(fill){
    for(const s of [-1,1]){
      const feather=points=>fill(0xfff1cc,points.map(([x,y])=>[x*s,y]));
      feather([[.12,-.05],[.62,-.88],[1.68,-.88],[1.45,-.44],[.88,-.44],[.44,.19]]);
      feather([[.48,.34],[.9,-.26],[1.32,-.26],[1.06,.17],[.92,.17],[.67,.48]]);
    }
    fill(0xffb632,[[0,-1.19],[.34,-.74],[0,-.25],[-.34,-.74]]);
    fill(0xffedca,[[0,.02],[.49,.41],[0,1.12],[-.49,.41]]);
  }
  function crest(add,box){
    emblem((color,points)=>{
      const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z)));
      const plate=new THREE.ShapeGeometry(shape),uv=plate.attributes.uv;
      // Place the finish inside the wear map to avoid stretching its border.
      for(let i=0;i<uv.count;i++)uv.setXY(i,.5+uv.getX(i)*.22,.5+uv.getY(i)*.3);
      add(plate,color,0,4.275,.29,1,1,1,-Math.PI/2);
    });
    // Attach the pennant to the existing mast behind the command deck.
    for(const y of [4.57,5.77])box(0xffb632,1.62,y,-2.12,.22,.095,.22);
  }

  const banners=new WeakMap();
  function decorate(b){
    if(b.type!=='hq' || banners.has(b))return;
    const map=canvasTexture(128,(g,s)=>{
      g.fillStyle='#ca192c';g.fillRect(0,0,s,s);
      g.fillStyle='#651628';g.fillRect(0,0,12,s);
      g.fillStyle='#ffbd53';g.fillRect(9,0,3,s);
      for(const y of [3,122])g.fillRect(0,y,s,3);
      g.translate(66,64);g.scale(29,43);
      emblem((color,points)=>{
        g.fillStyle='#'+color.toString(16);g.beginPath();
        for(const [x,y] of points)g.lineTo(x,y);
        g.closePath();g.fill();
      });
    });
    map.encoding=THREE.sRGBEncoding;
    const cloth=new THREE.PlaneGeometry(1,1,12,4);
    const fabric=new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide,emissive:0x310006});
    const flag=new THREE.Mesh(cloth,fabric);
    flag.name='Redwing standard';
    flag.position.set(1.62,4.57,-2.12);
    flag.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    b.mesh.getObjectByName('Hull').add(flag);
    const banner={flag,time:0};
    banners.set(b,banner);
    flutter(banner);
  }
  function flutter({flag,time}){
    // Pinned left edge. Advect a ripple toward the tips while allowing
    // the frame to sag slightly and the tail to part in a shallow V.
    const {position,uv}=flag.geometry.attributes;
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      const angle=u*7.8-time*4.6+v*.55;
      const cut=Math.max(0,u-.75)*(1-Math.abs(v*2-1));
      const x=2.18*(u-cut*.76)-.04*u*Math.cos(angle);
      const y=1.2*v+u*(.06*Math.cos(angle)-.22);
      const z=u*(.31+.23*Math.sin(angle)+.052*Math.sin(angle*1.9));
      position.setXYZ(i,x,y,z);
    }
    position.needsUpdate=true;
    flag.geometry.computeVertexNormals();
  }
  function update(b,dt){
    const banner=banners.get(b);
    if(!banner || !b.mesh.visible || !(dt>0) || reducedMotion.matches)return;
    banner.time+=dt;
    flutter(banner);
  }
  function release(b){
    const banner=banners.get(b);
    if(!banner)return;
    const {flag}=banner;
    flag.removeFromParent();
    flag.material.map.dispose();
    disposeObj(flag);
    banners.delete(b);
  }
  return {name:'Redwing',palette,crest,decorate,update,release};
})();
