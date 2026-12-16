'use strict';

// Exercise the same limits as a real match. Pay for production and move the
// first batch clear of the factory exits before ordering the next nine.
async function installOrders(page){
  await page.evaluate(()=>{
    window.issue=(side,cmd)=>{
      const reason=duelSim.order(side,cmd);
      if(reason)throw Error(JSON.stringify(cmd)+' → '+reason);
    };
    window.tickDuel=seconds=>{
      for(let j=0;j<seconds*4;j++)duelSim.step(.25);
    };
    window.produceArmies=()=>{
      for(const side of [0,1]){
        const sign=side?-1:1;
        for(const [type,x,z] of [['extractor',-8,96],['plant',8,98],['factory',0,102],
          ['factory',14,86],['factory',-14,86]]){
          issue(side,{op:'place',type,x:x*sign,z:z*sign});
        }
      }
      tickDuel(180);
      for(let batch=0;batch<2;batch++){
        for(const side of [0,1]){
          const buildings=duelSim.snapshot(side).buildings;
          for(const site of buildings.filter(b=>b.type==='factory')){
            for(let i=0;i<3;i++)issue(side,{op:'start',site:site.id,id:'patrol'});
          }
        }
        tickDuel(26);
        if(!batch){
          for(const side of [0,1]){
            const ids=duelSim.snapshot(side).units.slice(6).map(u=>u.id);
            issue(side,{op:'move',ids,x:0,z:side?-64:64,formation:'line'});
          }
          tickDuel(14);
        }
      }
    };
  });
}

module.exports={installOrders};
