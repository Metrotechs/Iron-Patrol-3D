'use strict';
const airUI=(()=>{
  const byId=id=>document.getElementById(id);
  const panel=byId('airPanel'),content=byId('airContent'),back=byId('airBack');
  const tabs=panel.querySelector('nav'),status=byId('airStatus');
  let selected=null,pending='',following=null,tab='flight',last='',next=0;
  const available=()=>tactics.enabled() && squad.command && state.mode==='play' && !state.paused;
  function cancel(){
    if(panel.open)panel.close();
    if(pending){pending='';showOrderHint();}
    if(following){
      following=null;back.hidden=true;
      clearCommandGesture();
      if(squad.command)updateCommandCamera(0,true);
    }
  }
  function reset(){cancel();selected=null;last='';tab='flight';next=0;airWing.until=0;}
  function sync(){if(!available())cancel();}
  function open(){
    if(!available())return;
    cancel();tactics.cancel();baseUI.close();clearCommandGesture();
    tab='flight';render();
    panel.showModal();
  }
  function card(action,title,detail,selected=false,disabled=false){
    return '<button data-air="'+action+'" aria-pressed="'+selected+'" '+(disabled?'disabled':'')+'>'+
      title+(detail?'<small>'+detail+'</small>':'')+'</button>';
  }
  function render(){
    const {friends,types,active}=airWing;
    const base=strategy.active;
    hudText(status,active?friends.length+'/6 airborne'+(base?'  ·  ◆ '+Math.floor(strategy.credits):''):
      (rival.active?'SKIRMISH':base?'STRATEGY':'COMMANDER')+'  /  OPTIONAL');
    tabs.hidden=!active || !base;
    for(const b of tabs.children)b.setAttribute('aria-pressed',b.dataset.tab===tab);
    let html='';
    if(!active){
      html='<div class="airBrief"><svg viewBox="0 0 164 54" aria-hidden="true">'+
        '<path fill="currentColor" d="M6 12h66V9h12v3h66v2H83v5H73v-5H6zM21 30l-5-13h6l9 12 22-2 7-7h38l13 5 9 10-8 6H67l-18-8-19 1-8 6h-4l4-7zM72 42h5v4h20v-4h5v4l12-1-2 4H61v-3h11z"/>'+
        '<path fill="#10282e" d="M97 24l11 4 5 6H99zM85 24h9l1 10H85z"/>'+
        '<circle cx="23" cy="31" r="10" fill="none" stroke="currentColor" stroke-width="2"/></svg><b>Clear the skies</b><p>'+
        (base?'Scout with a Falcon. Build a helipad or drone bay to expand your wing.':
          'Fly a Viper gunship. Return to your lead tank to repair.')+
        ' Your lead tank gets anti-air missiles. Enemy scouts can call in raids.</p>'+
        card('start',base?'Launch Falcon':'Launch Viper','Free · Enables air raids')+'</div>';
    }else if(tab==='build'){
      const labels={helipad:'Helicopters + repair',hangar:'Recon, strike, jamming',radar:'Air detection · 58',sam:'Air defense · 34'};
      html='<div class="airTiles build">';
      for(const [id,label] of Object.entries(labels)){
        const spec=strategy.plans[id];
        html+=card('build-'+id,spec.name+' · ◆ '+spec.cost,label+' · ϟ '+(-spec.power));
      }
      html+='</div>';
    }else if(tab==='launch'){
      html='<div class="airTiles">';
      for(const [id,spec] of Object.entries({...types,aa:airWing.aa})){
        const {reason}=airWing.request(id);
        html+=card('make-'+id,spec.name+' · '+spec.cost,spec.detail+'<br>'+(reason || 'Ready · '+spec.seconds+'s'),false,!!reason);
      }
      html+='</div>';
    }else if(!friends.length){
      html='<p>'+(base?'Wing grounded. Choose Production to launch a new aircraft.':'Viper lost. Keep your AA tank near the squad.')+'</p>';
    }else{
      if(!friends.includes(selected))selected=friends[0];
      const f=selected;
      html='<div class="airRoster">'+friends.map(a=>card('pick-'+a.id,a.spec.name+' '+a.id,
        Math.ceil(100*a.hp/a.spec.hp)+'% · '+a.mode,a===f)).join('')+'</div><div class="airTiles actions">'+
        card('Fly','Fly to','Auto altitude')+card('Patrol','Patrol','Round trip')+
        card('Return','Return',base?'Helipad':'Lead tank',false,base && !strategy.buildings.some(b=>b.powered && b.type==='helipad'))+
        card('camera','Flight cam','Follow')+
        (f.spec.damage?card('Strike','Strike','Focus target'):'')+
        (f.kind==='condor'?card('Drop','Drop Patrol','70 ore',false,strategy.credits<70 || industry.living()+industry.reserved()>=SQUAD_LIMIT):'')+
        '</div><p>'+f.spec.detail+' · '+f.spec.sight+' sight'+(f.spec.damage?' · Fires automatically':'')+'</p>';
    }
    if(last!==html){
      const focus=document.activeElement?.dataset.air;
      const scroll=content.querySelector('.airRoster')?.scrollLeft;
      last=html;content.innerHTML=html;
      if(scroll && content.querySelector('.airRoster'))content.querySelector('.airRoster').scrollLeft=scroll;
      if(focus)content.querySelector('[data-air="'+focus+'"]')?.focus({preventScroll:true});
    }
  }
  function refresh(){
    if(!available()){cancel();return;}
    if(selected && !airWing.friends.includes(selected)){
      if(pending || following)cancel();
      selected=null;
    }
    if(panel.open && next<=state.time){render();next=state.time+.25;}
  }
  function target(p){
    if(!pending)return false;
    const op=pending;
    cancel();
    if(airWing.order(selected,op,p)){
      feedbackUntil=state.time+1.5;
      hudText(orderHint,selected.spec.name+' · '+op);
      playEffect('skip',{volume:.2,rate:1.4});
    }
    return true;
  }
  byId('airOpen').onclick=open;
  byId('airClose').onclick=back.onclick=cancel;
  panel.addEventListener('click',e=>{
    if(e.target===panel)return cancel();
    const button=e.target.closest('button');
    if(!button || !available())return;
    const id=button.dataset.air;
    if(button.dataset.tab){tab=button.dataset.tab;content.scrollTop=0;}
    else if(!id)return;
    else if(id==='start')selected=airWing.start();
    else if(id.startsWith('pick-')){
      selected=airWing.friends.find(f=>f.id===Number(id.slice(5)));
      if(selected)centerCommand(selected.x,selected.z);
    }else if(id.startsWith('make-'))airWing.produce(id.slice(5));
    else if(id.startsWith('build-')){cancel();baseUI.choose(id.slice(6));return;}
    else if(selected){
      cancel();
      if(id==='camera'){
        following=selected;back.hidden=false;cameraView();
      }else if(id==='Return')airWing.order(selected,id);
      else{
        pending=id;feedbackUntil=0;
        hudText(orderHint,selected.spec.name+' · '+id+' · Tap field or map');
      }
      return;
    }
    render();
  });
  function key(e){
    if(!available())return false;
    if(e.code==='KeyV' && !e.altKey && !e.ctrlKey && !e.metaKey){
      e.preventDefault();if(!e.repeat)panel.open?cancel():open();return true;
    }
    if((panel.open || following || pending) && e.code==='Escape'){e.preventDefault();cancel();return true;}
    if(e.code==='KeyP'){cancel();return false;}
    return panel.open || !!following;
  }
  function cameraView(){
    const f=following;
    if(!f)return false;
    const dx=Math.sin(f.heading),dz=Math.cos(f.heading);
    camera.position.set(f.x-dx*10+dz*5,f.y+5,f.z-dz*10-dx*5);
    camera.lookAt(f.x+dx*3,f.y-1.5,f.z+dz*3);
    camera.updateMatrixWorld();
    return true;
  }
  function map(g,X,Z){
    for(const group of [airWing.friends,airWing.hostiles])for(const f of group){
      if(!f.visible)continue;
      const x=X(f.x),z=Z(f.z);
      g.fillStyle=f.red?'#ff7550':'#66f9ff';
      g.beginPath();g.moveTo(x,z-4);g.lineTo(x+3,z+2);g.lineTo(x-3,z+2);g.fill();
      if(!f.red && f.goal){
        g.strokeStyle='#7dfaffaa';g.beginPath();g.moveTo(x,z);g.lineTo(X(f.goal.x),Z(f.goal.z));g.stroke();
      }
    }
  }
  function draw(g){
    g.save();
    g.textAlign='center';g.font='bold 11px monospace';
    for(const group of [airWing.friends,airWing.hostiles])for(const f of group){
      if(!f.visible || f===following || !projectContact(f.x,f.y+1.8,f.z,0))continue;
      const x=(1+screenPos.x)*innerWidth/2,y=(1-screenPos.y)*innerHeight/2;
      g.fillStyle='#071218da';g.fillRect(x-32,y-14,64,17);
      g.fillStyle=f.red?'#ff8a6b':f===selected?'#c8fa68':'#83faff';
      g.fillText(f.spec.name+(f.red?'':' '+f.id),x,y-3);
      g.fillRect(x-30,y+1,60*f.hp/f.spec.hp,2);
    }
    if(squad.command)for(const u of squad.units){
      if(!u.alive || !u.aa || !projectContact(u.pos.x,2.5,u.pos.z))continue;
      const x=(1+screenPos.x)*innerWidth/2,y=(1-screenPos.y)*innerHeight/2;
      g.fillStyle='#061827';g.fillRect(x-10,y-10,20,13);
      g.fillStyle='#7af6ff';g.fillText('AA',x,y);
    }
    if(airWing.until>state.time){
      g.fillStyle='#1f120cee';g.fillRect(innerWidth/2-97,innerHeight*.25,194,20);
      g.fillStyle='#ffbd7a';g.fillText(airWing.alert,innerWidth/2,innerHeight*.25+14);
    }
    g.restore();
  }
  return {reset,cancel,sync,target,refresh,key,cameraView,map,draw,get pending(){return pending;},get following(){return following;}};
})();
