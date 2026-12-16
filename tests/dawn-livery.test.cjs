'use strict';
const {test,assert,game}=require('./browser.cjs');

test('Faction paint reaches the lead, reinforcements, designer and distant fleet, then comes off in the menu',async t=>{
  const p=await game(t);
  const result=await p.evaluate(()=>{
    const lead=player.mesh,preview=document.createElement('canvas');
    const recipe=blueprintId('scout','sprint','beacon');
    function sample(){
      designArt.show(preview,recipe);
      const g=preview.getContext('2d');
      return g.getImageData(0,0,preview.width,preview.height).data;
    }
    // Allow subpixel rounding after the preview render target is rebuilt.
    function difference(a,b){
      let sum=0;
      for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);
      return sum;
    }
    const original=sample(),looks=[original];
    const draws=mesh=>{
      let count=0;
      mesh.traverseVisible(m=>{
        if(m.material?.visible && !m.userData.isMarker)count++;
      });
      return count;
    };
    const stock=draws(lead);
    campaign.records.fill({time:30,kills:1});
    campaign.selectOperation(1);
    campaign.records.fill({time:36,kills:1});
    const results=[];
    for(const faction of ['ironclad','pathfinders']){
      campaign.chooseFaction(faction);
      campaign.launch(2);
      missionFilm.skip();
      const finish=dawnFinishes[faction];
      const next=sample();
      if(looks.every(image=>difference(next,image)>100000))looks.push(next);
      const reinforcement=createPatrolUnit(7,0,78,recipe);
      spawnPlayer(reinforcement);
      fitPatrolModel(reinforcement);
      squad.units.push(reinforcement);
      const owned=new Set();
      for(const unit of squad.units){
        const skin=unit.mesh.userData.livery;
        if(skin.label.visible || skin.stripes.visible || !skin.paint.color.equals(new THREE.Color(finish.hull)) ||
          !skin.dark.color.equals(new THREE.Color(finish.dark)) || skin.layers.length!==2)throw Error('Mismatched livery');
        if(!unit.mesh.getObjectByName('heading').material.color.equals(new THREE.Color(0xbfff41)))
          throw Error('Friendly marker changed');
        for(const layer of skin.layers)layer.traverse(m=>{
          if(m.isMesh)for(const asset of [m.material,m.geometry]){
            owned.add(asset);
            asset.addEventListener('dispose',()=>{
              if(!owned.delete(asset))throw Error('Double disposal');
            });
          }
        });
      }
      // Test the same command view as the distant rendering pass.
      centerCommand(0,83,45);
      updateCommandCamera(0,true);
      renderView(camera);
      const distant=scene.getObjectByName('Distant vehicles');
      const painted=hex=>{
        const target=new THREE.Color(hex);
        return distant.children.some(m=>{
          if(!m.count || !m.geometry.attributes.color)return false;
          const a=m.geometry.attributes.color,c=new THREE.Color();
          for(let i=0;i<a.count;i++){
            c.fromBufferAttribute(a,i);
            if(Math.abs(c.r-target.r)+Math.abs(c.g-target.g)+Math.abs(c.b-target.b)<1e-5)return true;
          }
          return false;
        });
      };
      const close=lead===player.mesh && draws(lead)<=stock;
      const far=painted(finish.hull) && painted(finish.stripe);
      if(enemies.some(e=>e.mesh.userData.livery))throw Error('Opponent repainted');
      returnToMenu();
      const originalSkin=lead.userData.livery;
      const reset=originalSkin.paint.color.equals(new THREE.Color(PLAYER_COLS.hull)) &&
        originalSkin.dark.color.equals(new THREE.Color(PLAYER_COLS.dark)) && !originalSkin.layers.length &&
        originalSkin.label.visible && originalSkin.stripes.visible && draws(lead)===stock;
      results.push([close,far,reset,difference(sample(),original)<10000,owned.size]);
    }
    designArt.hide();
    return {results,appearances:looks.length,error:renderer.getContext().getError()};
  });
  assert.deepEqual(result,{results:[[true,true,true,true,0],[true,true,true,true,0]],appearances:3,error:0});
});
