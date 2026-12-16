'use strict';
// Iron Dawn uses the same solo world as Night Relay. Positions are on the
// fixed mission seeds, so the same paths work when replaying for a medal.
const ironDawn=(()=>{
  const missions=[
    {index:0,title:'Cold Rescue',arena:'depot',seed:0xA7200001,mode:'Commander',
      brief:'Two rail crews are snowed in. Stay inside each rescue ring for 3 seconds, in either order.',
      objective:'Rescue both crews, then return to the landing pad.',
      bonus:'Keep all 3 tanks',
      lines:['Two crews answered the last broadcast.','Their snowcats are stranded on opposite sides of the depot.',
        'Bring both crews back to the landing pad.'],
      result:'Both crews are safe. They know how to bring the Frostline back online.'},
    {index:1,title:'Power Run',arena:'yard',seed:0xA7200002,mode:'Strategy',
      brief:'Split your squad. Station a tank at each tower while the rail crews restart the grid.',
      objective:'Build a Plant and hold both towers for 12s.',
      bonus:'Keep HQ at full health',
      lines:['The rail crews made it to Switchyard 12.','Both towers need a live connection at the same time.',
        'Build a Plant and split your squad between the towers.'],
      result:'The towers are live. One Redwing base still blocks the line.'},
    {index:2,title:'Breakwater',arena:'random',seed:0xA7200003,mode:'Frontline',
      brief:'The line ends at Redwing’s gate. Use the Lab and Factory to design and field up to 24 vehicles.',
      objective:'Destroy Redwing HQ. Protect your own base.',
      bonus:'Win within 4 minutes',
      lines:['Redwing holds the northern crossing.','The crews need a clear route out of the valley.',
        'Build up our southern base. Open the Frostline.'],
      result:'The first passenger train in years is on its way home.'}
  ];
  const factions=[
    {id:'ironclad',name:'Ironclad',bonus:'+25 HP per tank',color:'#ffb545'},
    {id:'pathfinders',name:'Pathfinders',bonus:'+15% speed · +6 sight',color:'#69f7ff'}
  ];
  function loadout(id,medals){
    const fast=id==='pathfinders';
    return {hp:(fast?0:25)+(medals>=6?10:0),speed:fast?1.15:1,sight:fast?6:0,
      ore:medals>=2?80:0,power:medals>=4?2:0};
  }
  const bonus=i=>i===0?squad.units.every(u=>u.alive):
    i===1?strategy.hq.damagedAt===-Infinity && strategy.hq.hp===strategy.hq.maxHp:state.time<=240;
  const plant=()=>strategy.buildings.find(b=>b.type==='plant' && b.powered);
  const inRing=(p,u)=>u.alive && Math.hypot(u.pos.x-p.x,u.pos.z-p.z)<=6;
  const inside=p=>squad.units.some(u=>inRing(p,u));
  let nextAttack,attacks,focused,charge;
  function deploy(i,points){
    nextAttack=4;
    attacks=charge=0;
    focused=-1;
    if(i===2)return;
    const pads=i===0?[[-32,-34,'A'],[32,-34,'B'],[0,0,'HOME']]:[[-20,-2,'W'],[20,0,'E']];
    for(const [x,z,name] of pads){
      points.push({x,z,name,active:name!=='HOME',progress:0});
      scatterProps(x,z,6);
    }
    dawnArt.create(points,i);
    if(i===0)centerCommand(0,-12,touchMode?51:54);
    // Leave space for the base panel above the western tower on phones.
    else centerCommand(-1,-4,touchMode?54:49);
  }
  function patrol(x,z){
    if(enemies.length>=6 || !openPoint(x,z,2) ||
      squad.units.some(u=>u.alive && Math.hypot(u.pos.x-x,u.pos.z-z)<12) ||
      enemies.some(e=>Math.hypot(e.x-x,e.z-z)<4))return;
    spawnEnemy(1,'standard',{x,z});
  }
  function rescue(points,dt){
    const home=points[2];
    for(const p of points){
      if(!p.active)continue;
      if(p!==home && !p.guarded && squad.units.some(u=>u.alive && Math.hypot(u.pos.x-p.x,u.pos.z-p.z)<27)){
        p.guarded=true;
        patrol(p.x,-48);
        patrol(p.x+Math.sign(p.x)*12,-40);
      }
      // Leaving a spare tank at the pad is not a return trip. After the
      // rescue, at least one vehicle must cross the pad boundary inward.
      if(p===home)for(const u of squad.units)if(!inRing(home,u))home.waiting.delete(u);
      const arriving=p===home?squad.units.some(u=>!home.waiting.has(u) && inRing(home,u)):inside(p);
      p.progress=arriving?Math.min(1,p.progress+dt/(p===home?1:3)):0;
      if(p.progress<1-1e-8)continue;
      p.progress=1;
      p.active=false;
      if(p===home)return true;
      sfxPickup();
      if(!points[0].active && !points[1].active){
        home.active=true;
        home.waiting=new Set(squad.units.filter(u=>inRing(home,u)));
        announce('CREWS ABOARD','Return to the landing pad');
      }else announce('CREW '+p.name+' SAFE','Head for the other snowcat');
    }
    return false;
  }
  function towers(points,dt){
    // No wave gate or final enemy requirement. A lost link stops the
    // charge and gradually discharges it while the team regroups.
    if(state.time>=nextAttack){
      const side=attacks%2?1:-1;
      patrol(48*side,0);
      patrol(-48*side,0);
      if(attacks>1)patrol(60*side,0);
      nextAttack=state.time+(attacks?13:7);
      attacks++;
    }
    const power=plant();
    for(const p of points)p.held=inside(p);
    const linked=power && points.every(p=>p.held);
    charge=clamp(charge+(linked?dt:-dt*.5),0,12);
    if(charge>=12-1e-8)charge=12;
    for(const p of points)p.progress=charge/12;
    return charge===12;
  }
  function update(i,points,dt){
    if(i===2)return false;
    const done=i===0?rescue(points,dt):towers(points,dt);
    dawnArt.update(dt);
    return done;
  }
  function statusLine(){
    const n=plant();
    if(!n)return 'Plant · 95 ore';
    if(industry.living()<2)return 'Train a second tank';
    return charge>0?'Grid '+Math.round(charge/12*100)+'%':'One tank per tower';
  }
  function locate(i,points){
    if(i===2)return document.getElementById('findRival').click();
    if(i===1 && !plant()){
      const site=strategy.buildings.find(b=>b.type==='plant');
      if(site)return centerCommand(site.x,site.z,44);
      return document.querySelector('[data-plan="plant"]').click();
    }
    // Repeated taps switch between available destinations.
    const available=points.filter(p=>p.active && !p.held);
    const choices=available.length?available:points;
    const p=choices.find(p=>points.indexOf(p)>focused) || choices[0];
    focused=points.indexOf(p);
    centerCommand(p.x,p.z,42);
  }
  function status(i,points){
    if(i===0){
      const home=points[2],left=points[0],right=points[1];
      const count=Number(!left.active)+Number(!right.active);
      const loading=points.find(p=>p.active && p.progress>0);
      const hint=loading?'Hold '+Math.ceil((1-loading.progress)*(loading===home?1:3))+'s':
        home.active?'Landing pad':count?'Find crew '+(left.active?'A':'B'):'A or B · Hold 3s';
      return [home.active?'Return home':'Crews '+count+'/2',hint,(left.progress+right.progress+home.progress)/3];
    }
    if(i===1){
      const occupied=points.filter(p=>p.held).length;
      const title=!plant()?(strategy.buildings.some(b=>b.type==='plant')?'Building…':'Build Plant'):occupied<2?'Towers '+occupied+'/2':'Stay linked';
      const hint=occupied===2 && plant()?'Hold '+Math.ceil(12-charge)+'s':
        !plant()?'Power towers':occupied?'Send tank '+(points[0].held?'east':'west'):'Split squad';
      return [title,hint,charge/12];
    }
    return ['Redwing HQ',bonus(i)?'Bonus '+matchTime(240-state.time):'Destroy base',1-rival.hq.hp/rival.hq.maxHp];
  }
  return {missions,factions,loadout,bonus,deploy,update,locate,status,statusLine};
})();
