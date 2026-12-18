'use strict';
// Local squad orders. Private matches use their own authoritative simulation.
const tactics=(()=>{
  const enabled=()=>squad.active && !state.duel && !campaign.active;
  const wheel=document.getElementById('tacticWheel'),button=document.getElementById('tacticButton');
  const help=document.getElementById('tacticHelp');
  const prompts={patrol:'Tap a patrol endpoint',focus:'Tap a visible enemy',guard:'Tap a friendly tank'};
  let pending='',cloud=null,ready=0;
  function cancel(){
    pending='';
    if(wheel.open)wheel.close();
    button.setAttribute('aria-expanded','false');
    button.classList.remove('armed');
  }
  function reset(){
    cancel();
    cloud=null;ready=0;
    Object.assign(leadUnit,{task:null,focus:null,silent:false,crew:0,tracksUntil:0,damagedAt:-Infinity});
  }
  function sync(){
    cancel();
    button.hidden=!enabled() || !squad.command;
    button.disabled=!squad.selected.size;
  }
  function available(){
    return enabled() && squad.command && squad.selected.size && !baseUI.open &&
      state.mode==='play' && !state.paused;
  }
  function cooldown(){
    const smoke=wheel.querySelector('[data-order=smoke]');
    smoke.disabled=ready>state.time;
    hudText(smoke.querySelector('span'),smoke.disabled?'Smoke '+Math.ceil(ready-state.time)+'s':'Smoke');
  }
  function toggle(){
    if(wheel.open || pending){cancel();feedbackUntil=0;showOrderHint();return;}
    if(!available())return;
    airUI.cancel();
    clearCommandGesture();
    const units=Array.from(squad.selected);
    const silent=units.every(u=>u.silent);
    hudText(wheel.querySelector('[data-order=silence] span'),silent?'Fire at will':'Hold fire');
    cooldown();
    const u=units[0];
    hudText(help,units.length===1?'Unit '+u.id+' · '+(u.crew>=3?'VET':(u.crew||0)+'/3'):units.length+' selected');
    wheel.showModal();
    button.setAttribute('aria-expanded','true');
  }
  function command(op){
    cancel();
    if(!available())return;
    const units=Array.from(squad.selected);
    if(Object.hasOwn(prompts,op)){
      pending=op;button.classList.add('armed');
      feedbackUntil=0;
      hudText(orderHint,prompts[op]+' · Cancel with Orders');
      return;
    }
    if(op==='silence'){
      const silent=!units.every(u=>u.silent);
      for(const u of units){u.silent=silent;if(silent)u.focus=u.assault=null;}
      commandFeedback(silent?'Holding fire':'Fire at will',units.length);
    }else if(op==='smoke' && state.time>=ready){
      const {x,z}=units[0].pos;
      cloud={x,z,r:6,until:state.time+7,next:0};
      ready=state.time+24;
      commandFeedback('Smoke · Unit '+units[0].id,1);
    }else if(op==='repair'){
      // The original deployment lane lies eight units in front of a large
      // southern HQ. The other HQs and Commander starts use the center.
      const z=strategy.active && strategy.hq.z>50?86:0;
      if(routeSquad(units,formationSlots(units,0,z))){
        for(const u of units)u.task={op};
        commandFeedback('Falling back',units.length);
      }
    }else if(op==='ring'){
      setFormation('ring');
      feedbackUntil=state.time+3;hudText(orderHint,'Perimeter · Tap the center to defend');
    }
  }
  function target(at,friend){
    const op=pending;
    if(!op || !available())return false;
    const units=Array.from(squad.selected);
    if(op==='patrol'){
      if(!Number.isFinite(at.x+at.z))return true;
      const x=clamp(at.x,-ARENA+2,ARENA-2),z=clamp(at.z,-ARENA+2,ARENA-2);
      const slots=formationSlots(units,x,z);
      if(!routeSquad(units,slots)){cancel();return true;}
      for(const u of units){
        const a={x:u.pos.x,z:u.pos.z},b={x:u.order.x,z:u.order.z};
        if(Math.hypot(a.x-b.x,a.z-b.z)>1)u.task={op,a,b,next:a};
      }
    }else if(op==='guard'){
      const guards=units.filter(u=>u!==friend);
      if(!friend?.alive || !guards.length){hudText(orderHint,'Pick another friendly tank');return true;}
      guards.forEach((u,i)=>{
        u.order=u.assault=null;
        const angle=TAU*i/guards.length;
        const r=Math.max(5,guards.length*.68);
        u.task={op,friend,dx:Math.sin(angle)*r,dz:-Math.cos(angle)*r,next:0};
      });
    }else{
      let enemy=null,range=touchMode?3.8:2.7;
      for(const e of enemies){
        const d=Math.hypot(at.x-e.x,at.z-e.z)/e.scale;
        if(d<range && !e.dead && e.mesh.visible && recon.nearby(e.x,e.z,true)){enemy=e;range=d;}
      }
      if(!enemy){hudText(orderHint,'Pick an enemy in sight');return true;}
      for(const u of units){u.focus=enemy;u.silent=false;u.assault=null;}
    }
    cancel();
    commandFeedback(op==='patrol'?'Patrolling':op==='guard'?'Guarding '+friend.id:'Focus fire',
      op==='guard' && units.includes(friend)?units.length-1:units.length);
    return true;
  }
  function step(u,dt){
    const task=u.task;
    if(!task)return;
    const p=u.pos;
    if(task.op==='ring'){
      if(!u.order)u.h+=clamp(angDiff(u.h,task.h),-4*dt,4*dt);
    }else if(task.op==='repair'){
      if(u.order)return;
      if(state.time-(u.damagedAt??-Infinity)>3)u.hp=Math.min(u.maxHp,u.hp+dt*5);
      if(u.hp>=u.maxHp)u.task=null;
    }else if(task.op==='patrol'){
      if(u.order)return;
      const q=task.next;
      const route=patrolRoutes.plan(p,q);
      if(!route){u.task=null;commandFeedback('Patrol blocked',1);return;}
      u.order=moveOrder(q,route,patrolRoutes.version());
      task.next=q===task.a?task.b:task.a;
    }else if(task.op==='guard'){
      if(!task.friend.alive){u.order=u.task=null;return;}
      if(state.time<task.next)return;
      task.next=state.time+.65;
      const {x,z}=task.friend.pos;
      if(Math.hypot(x-p.x,z-p.z)<7 && !u.order && !losBlocked(x,z,p.x,p.z))return;
      const q={x:x+task.dx,z:z+task.dz};
      if(u.order && Math.hypot(q.x-u.order.x,q.z-u.order.z)<3)return;
      for(const scale of [1,-1,.65,-.65]){
        q.x=x+task.dx*scale;q.z=z+task.dz*scale;
        if(!openPoint(q.x,q.z,TANK_R+.1))continue;
        const route=patrolRoutes.plan(p,q);
        if(route){u.order=moveOrder(q,route,patrolRoutes.version());break;}
      }
    }
  }
  function update(){
    if(wheel.open)cooldown();
    if(!cloud)return;
    if(state.time>=cloud.until){cloud=null;return;}
    if(state.time>=cloud.next){
      cloud.next=state.time+.35;
      burst(cloud.x,cloud.z,6,0x99b5c4,3,2,'smoke',3.2);
    }
  }
  function hidden(x,z,u,v){
    if(!cloud)return false;
    const dx=u-x,dz=v-z,d=dx*dx+dz*dz;
    if(d<16)return false;
    const t=clamp(((cloud.x-x)*dx+(cloud.z-z)*dz)/d,0,1);
    return (x+t*dx-cloud.x)**2+(z+t*dz-cloud.z)**2<cloud.r**2;
  }
  function armor(unit,b){
    if(!enabled() || unit.boss)return 1;
    const forward=Math.sin(unit.h)*b.vx+Math.cos(unit.h)*b.vz;
    if(forward>.6*Math.hypot(b.vx,b.vz)){
      // The shell travels in the direction the victim faces. Allow time
      // to regain full speed between track hits, even under sustained fire.
      if(!unit.tracksUntil || state.time>unit.tracksUntil+3)unit.tracksUntil=state.time+2.5;
      return 1.35;
    }
    return 1;
  }
  const speed=u=>u.tracksUntil>state.time?.55:1;
  function credit(u){
    if(!enabled() || !u?.alive || !squad.units.includes(u))return;
    u.crew=(u.crew||0)+1;
    if(u.crew===3 && !pending)commandFeedback('Veteran crew · Unit '+u.id,1);
  }
  function status(u){
    if(u.tracksUntil>state.time)return 'TRACKS';
    if(u.silent)return 'HOLD FIRE';
    if(u.focus && !u.focus.dead)return 'FOCUS';
    if(u.task)return u.task.op==='repair' && u.order?'RETURN':u.task.op.toUpperCase();
    return u.crew>=3?'VET':'';
  }
  function draw(g){
    if(!enabled())return;
    if(cloud && projectContact(cloud.x,2,cloud.z)){
      g.save();g.textAlign='center';g.fillStyle='#c3ecff';g.font='bold 12px Consolas';
      g.fillText('SMOKE '+Math.ceil(cloud.until-state.time)+'s',(1+screenPos.x)*innerWidth/2,(1-screenPos.y)*innerHeight/2);
      g.restore();
    }
    if(!squad.command){
      if(player.tracksUntil>state.time){
        const x=innerWidth/2,y=innerHeight*.72;
        g.save();g.font='bold 12px Consolas';g.textAlign='center';
        g.fillStyle='#071218ed';g.fillRect(x-58,y-12,116,18);
        g.fillStyle='#ffad77';g.fillText('TRACKS SLOWED',x,y+1);g.restore();
      }
      return;
    }
    g.save();g.textAlign='center';g.font='bold 11px Consolas';
    // Only label contacts the squad can currently see.
    for(const e of enemies){
      if(!e.mesh.visible)continue;
      const tag=e.siege?'BRIDGE':e.tracksUntil>state.time?'TRACKS':
        e.regroupUntil>state.time?'REGROUP':e.rushUntil>state.time?'PUSH':'';
      if(!tag || !projectContact(e.x,2,e.z))continue;
      const x=(1+screenPos.x)*innerWidth/2,y=(1-screenPos.y)*innerHeight/2-16;
      g.fillStyle='#1b0c0aec';g.fillRect(x-25,y-11,50,15);
      g.fillStyle='#ffac8a';g.fillText(tag,x,y);
    }
    let focus=null;
    for(const u of squad.selected){
      if(u.focus && !u.focus.dead && u.focus.mesh.visible)focus=u.focus;
      const label=status(u);
      if(!label || !projectContact(u.pos.x,2,u.pos.z))continue;
      const x=(1+screenPos.x)*innerWidth/2,y=(1-screenPos.y)*innerHeight/2+13;
      g.fillStyle='#071218ed';g.fillRect(x-30,y-10,60,14);
      g.fillStyle=u.tracksUntil>state.time?'#ffad77':'#cdf87d';g.fillText(label,x,y+1);
    }
    if(focus && projectContact(focus.x,1,focus.z)){
      g.beginPath();g.arc((1+screenPos.x)*innerWidth/2,(1-screenPos.y)*innerHeight/2,19,0,TAU);
      g.strokeStyle='#ff846d';g.lineWidth=2;g.stroke();
    }
    g.restore();
  }
  function key(e){
    if(!enabled())return false;
    if(e.code==='KeyX' && !e.ctrlKey && !e.altKey && !e.metaKey && available()){
      e.preventDefault();toggle();return true;
    }
    if(e.code==='Escape' && (wheel.open || pending)){
      e.preventDefault();cancel();showOrderHint();return true;
    }
    if(wheel.open && e.code==='KeyP')cancel();
    return wheel.open;
  }
  button.addEventListener('click',toggle);
  wheel.addEventListener('click',e=>{
    const action=e.target.closest('[data-order]');
    if(action)command(action.dataset.order);
    else if(e.target===wheel)cancel();
  });
  return {enabled,sync,reset,cancel,command,target,step,update,hidden,armor,speed,credit,draw,key,status,
    get pending(){return pending;}};
})();
