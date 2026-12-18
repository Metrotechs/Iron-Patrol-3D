'use strict';
// Command view owns the construction panel. Dragging and pinching always
// move the map, and touch placement requires a separate confirmation.
const baseUI=(()=>{
  const byId=id=>document.getElementById(id);
  const panel=byId('basePanel'),dock=byId('baseDock'),plans=byId('basePlans');
  const build=byId('openBuild'),cancel=byId('cancelBuild'),place=byId('placeSite');
  const recycle=byId('recycleSite'),info=byId('siteInfo'),hint=byId('buildHint');
  const send=byId('sendRig'),driver=byId('driverHQ');
  const start=byId('launchWave'),wave=byId('baseWave'),status=byId('baseStatus');
  const redwing=byId('findRival'),rivalHP=byId('rivalHP'),rivalMeter=byId('rivalMeter');
  const progress=byId('matchProgress'),clock=byId('matchClock'),raid=byId('raidStatus');
  const descriptions={
    get extractor(){return '+'+extractorRate(industry.has('refining'))+' ore/s · Choose a cyan deposit';},
    plant:'+8 power for your base',
    factory:'Select after building to produce tanks',
    lab:'Select after building to research upgrades',
    sentry:'Automatic defense · 19 range',
    repair:'Park nearby for +6 armor/s',
    helipad:'Build helicopters · Repair aircraft within 6',
    hangar:'Build drones in Air Ops',
    radar:'Detect aircraft within 58',
    sam:'Intercept aircraft within 34',
    wall:'Blocks movement · Build a row'
  };
  const icons={
    extractor:'M2 22h20v-3H2zM5 17 9 2h6l4 15h-3l-1-4H9l-1 4zm5-7h4l-1-5h-2zm0 5h4v3h-4z',
    plant:'M14 1 3 14h7l-1 9L21 9h-8z',
    factory:'M2 20V9l6 3V8l7 4V7l3 2V3h4v17H2zm3-3h3v-2H5zm5 0h3v-2h-3zm5 0h4v-2h-4z',
    lab:'M7 2h10v3h-2v5l7 10v2H2v-2l7-10V5H7zm4 3v6l-3 4h8l-3-4V5z',
    sentry:'M10 2h4v5h-4zM5 9l4-3v3h6V6l4 3v6H5zM3 17h18l2 5H1z',
    repair:'M8 2h8v6h6v8h-6v6H8v-6H2V8h6z',
    wall:'M1 4h6v7H1zm8 0h11v7H9zM4 13h11v7H4zm13 0h6v7h-6z'
  };
  const buttons=[];
  function planTitle(type){
    const spec=strategy.plans[type];
    return descriptions[type]+' · '+spec.cost+' ore'+(spec.power<0?' · '+(-spec.power)+' power':'');
  }
  for(const type of Object.keys(descriptions)){
    if(strategy.plans[type].air)continue;
    const spec=strategy.plans[type],button=document.createElement('button');
    button.type='button';
    button.dataset.plan=type;
    button.title=planTitle(type);
    const energy=spec.power?'<i>ϟ '+(spec.power>0?'+':'')+spec.power+'</i>':'';
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[type]+'"/></svg>'+
      '<b>'+spec.name+'</b><small>◆ '+spec.cost+energy+'</small>';
    button.addEventListener('click',()=>choose(type));
    buttons.push(button);
    plans.appendChild(button);
  }
  let selected=null,site=null,ghost=null,cursor=null,preview=null,confirm=false;
  const active=()=>strategy.active && squad.command && state.mode==='play' && !state.paused;
  function disposeGhost(){
    if(ghost){
      ghost.material.dispose();
      baseArt.dispose(ghost.mesh);
      ghost=null;
    }
    cursor=preview=null;
  }
  function close(){
    workshop.hide();
    disposeGhost();
    selected=site=null;
    confirm=false;
    dock.hidden=true;
    build.setAttribute('aria-expanded','false');
    document.body.classList.remove('constructing');
  }
  function sync(enabled){
    panel.hidden=!strategy.active || !strategy.hq || !enabled;
    driver.hidden=!strategy.active || !strategy.hq || squad.command || state.mode!=='play';
    if(panel.hidden)close();
  }
  function open(){
    airUI.cancel();
    tactics.cancel();
    clearCommandGesture();
    document.body.classList.add('constructing');
    build.setAttribute('aria-expanded','true');
    dock.hidden=false;
    info.hidden=!site;
    send.hidden=true;
    plans.hidden=!!site || !!strategy.plans[selected]?.air;
    recycle.hidden=!site || site===strategy.hq;
    place.hidden=!!site || !touchMode;
  }
  function choose(type,at){
    if(!active())return;
    close();
    selected=type;
    open();
    for(const button of buttons)button.setAttribute('aria-pressed',button.dataset.plan===type);
    // Clone only the drawables. The template owns its geometry and solid materials.
    const mesh=baseArt.create(type),material=new THREE.MeshLambertMaterial({
      transparent:true,opacity:.62,emissive:0x13372c,depthWrite:true
    });
    mesh.traverse(part=>{
      if(!part.isMesh)return;
      part.material=material;
      part.castShadow=false;
      part.renderOrder=1010;
    });
    scene.add(mesh);
    ghost={mesh,material};
    mesh.visible=false;
    if(at)cursor={...at};
    else if(type==='plant' && campaign.dawn && campaign.index===1 &&
      !strategy.check('plant',-10,10).reason){
      cursor={x:-10,z:10};
      centerCommand(-1,-4,touchMode?54:49);
    }else if(type==='extractor'){
      const closest=strategy.ore.filter(o=>o.known && !o.owner).sort((a,b)=>
        Math.hypot(a.x-camTarget.x,a.z-camTarget.z)-Math.hypot(b.x-camTarget.x,b.z-camTarget.z))[0];
      if(closest){
        cursor={x:closest.x,z:closest.z};
        const pixel=project(closest.x,0,closest.z);
        if(!pixel || pixel[0]<185 || pixel[0]>innerWidth-166 || pixel[1]<55 || pixel[1]>innerHeight-105){
          centerCommand(closest.x,closest.z+5);
        }
      }
    }
    refresh();
  }
  function refresh(){
    if(!selected)return;
    preview=cursor && strategy.check(selected,cursor.x,cursor.z);
    const reason=preview?.reason;
    ghost.mesh.visible=!!preview;
    if(preview){
      ghost.material.color.setHex(reason?0xff5546:0x93ffb1);
      ghost.mesh.position.set(preview.x,.06+landscape.at(preview.x,preview.z),preview.z);
    }
    place.disabled=!preview || !!reason;
    hint.classList.toggle('blocked',!!reason);
    const desc=selected==='plant' && industry.has('grid')?'+12 power for your base':
      descriptions[selected];
    const need=strategy.plans[selected].power+strategy.capacity-strategy.demand<0;
    const note=need?' · Needs power':'';
    hudText(hint,reason || (!preview && touchMode?'Tap ground · ':'')+desc+note);
  }
  function commit(){
    if(!active() || !selected || !cursor)return;
    refresh();
    if(!preview || preview.reason)return;
    const b=strategy.place(selected,preview.x,preview.z);
    if(!b)return;
    if(selected==='wall' && strategy.credits>=strategy.plans.wall.cost){
      cursor=null;refresh();
    }else close();
  }
  function inspect(b,advanced=false){
    close();
    site=b;
    open();
    if(industry.facility(b))workshop.show(b,advanced);
    hint.classList.remove('blocked');
    hudText(hint,site===strategy.hq?'Defend HQ · Keep at least one tank alive':descriptions[b.type]);
  }
  function tap(point,touch,button){
    if(!active())return false;
    if(!dock.hidden && button===2){close();return true;}
    if(button!==0)return false;
    if(selected){
      cursor=point;
      refresh();
      if(!touch)commit();
      return true;
    }
    const hit=strategy.buildings.find(b=>Math.abs(point.x-b.x)<=b.hw && Math.abs(point.z-b.z)<=b.hd);
    if(hit){inspect(hit);return true;}
    if(rival.active){
      const target=rival.buildings.find(b=>b.known && Math.abs(point.x-b.x)<=b.hw && Math.abs(point.z-b.z)<=b.hd);
      if(target){
        close();
        orderAssault(target);
        return true;
      }
    }
    if(site){close();return true;}
    const node=strategy.ore.find(o=>o.known && !o.owner && Math.hypot(point.x-o.x,point.z-o.z)<(touch?3.5:2.5));
    if(node){choose('extractor',{x:node.x,z:node.z});return true;}
    return false;
  }
  function toggle(){
    if(!active())return;
    if(dock.hidden || site)choose(strategy.buildings.some(b=>b.type==='extractor')?'plant':'extractor');
    else close();
  }
  function visit(type,advanced=false,preferred=null){
    if(!active())return;
    const facilities=strategy.buildings.filter(b=>b.type===type);
    if(!facilities.length){strategy.notify(type==='lab'?'Build a lab first':'Build a factory first');return;}
    const next=facilities.includes(preferred)?preferred:facilities[(facilities.indexOf(site)+1)%facilities.length];
    inspect(next,advanced);
    centerCommand(next.x,next.z+8);
  }
  byId('showFactory').addEventListener('click',()=>visit('factory'));
  byId('showLab').addEventListener('click',()=>visit('lab'));
  function home(){
    if(!active())return;
    close();
    centerCommand(strategy.hq.x,strategy.hq.z-Math.sign(strategy.hq.z)*5);
  }
  function findRival(){
    if(!active() || !rival.hq?.alive)return;
    close();
    centerCommand(rival.hq.x,rival.hq.z-Math.sign(rival.hq.z)*6);
    strategy.notify(touchMode?'Tap red HQ to attack':'Click red HQ to attack');
  }
  redwing.addEventListener('click',findRival);
  function key(e){
    if(!active() || e.ctrlKey || e.altKey || e.metaKey)return false;
    if(e.code==='Escape' && teamHUD.armed)clearCommandGesture();
    else if(e.code==='KeyB')toggle();
    else if(e.code==='Home')home();
    else if(e.code==='End' && rival.active)findRival();
    else if(e.code==='KeyY')visit('factory');
    else if(e.code==='KeyT')visit('lab');
    else if(e.code==='Escape' && !dock.hidden)close();
    else return false;
    e.preventDefault();
    return true;
  }
  byId('findHQ').addEventListener('click',home);
  build.addEventListener('click',toggle);
  cancel.addEventListener('click',close);
  place.addEventListener('click',commit);
  send.addEventListener('click',()=>{
    if(!active() || !site)return;
    builders.prioritize(site);
    strategy.notify('Priority · '+strategy.plans[site.type].name);
    close();
  });
  recycle.addEventListener('click',()=>{
    if(!site || site===strategy.hq)return;
    if(!confirm){confirm=true;hudText(recycle,'Confirm');return;}
    strategy.recycle(site);
    close();
  });
  start.addEventListener('click',()=>{
    if(!active() || rival.active || waveDelayT<=0)return;
    waveDelayT=0;
    startWave(1);
  });
  function stats(){
    const hq=strategy.hq;
    const ratio=hq.hp/hq.maxHp;
    hudText(byId('baseHP'),Math.ceil(ratio*100)+'%');
    hudMeter(byId('baseMeter'),ratio);
    panel.classList.toggle('alert',ratio<.35 || state.time-hq.damagedAt<2);
    hudText(byId('oreCount'),Math.floor(strategy.credits));
    hudText(byId('oreRate'),'+'+strategy.income+'/s');
    hudText(byId('powerCount'),strategy.demand+'/'+strategy.capacity);
    const outage=strategy.demand>strategy.capacity;
    byId('powerStatus').classList.toggle('overload',outage);
    hudHidden(start,waveDelayT<=0);
    hudHidden(wave,waveDelayT>0 || rival.active);
    hudHidden(redwing,!rival.active);
    hudHidden(progress,!rival.active);
    if(rival.active){
      hudText(clock,matchTime(Math.floor(state.time)));
      if(state.duel){
        const mode=online.team?teamHUD.label():'1v1';
        hudText(raid,mode+' · '+(online.ping===null?'LIVE':online.ping+' ms'));
        raid.classList.toggle('warning',online.ping>260);
      }else{
        const inbound=rival.raids && rival.nextRaid>24;
        const seconds=Math.ceil(rival.nextRaid);
        hudText(raid,inbound?'Raid '+rival.raids+' inbound':seconds?'Raid timer · '+seconds+'s':'Regrouping');
        raid.classList.toggle('warning',!!inbound || (seconds>0 && seconds<=5));
      }
      const health=rival.hq.hp/rival.hq.maxHp;
      hudText(rivalHP,Math.ceil(100*health)+'%');
      hudMeter(rivalMeter,health);
    }else if(waveDelayT>0)hudText(start,'Start '+Math.ceil(waveDelayT)+'s');
    else if(campaign.dawn)hudText(wave,campaign.counter()+'/2 linked');
    else hudText(wave,'W'+state.wave+' · '+(enemies.length+state.spawnQueue)+' foes');
    workshop.shortcuts();
    const jobs=strategy.buildings.reduce((total,b)=>total+(b.progress<1),0);
    const busy=builders.units.filter(u=>u.job).length;
    const notice=strategy.noticeUntil>state.time?strategy.notice:outage?'Low power · Add plant':
      jobs?(state.duel?'Building · '+Math.min(2,jobs)+' of '+jobs:'Rigs '+busy+'/2 · '+jobs+' to build'):busy?'Repairing base':
      campaign.dawn && campaign.index===1?ironDawn.statusLine():
      strategy.income===hqRate()?'Build on cyan ore':'Base online';
    hudText(status,notice);
    if(site){
      if(!site.alive){close();return;}
      hudHidden(send,state.duel || (site.progress===1 && !strategy.canRepair(site)) || builders.units.some(u=>u.job===site));
      const label=site.progress<1?'Building '+Math.floor(site.progress*100)+'%':site.powered?'Online':'Low power';
      hudText(info,strategy.plans[site.type].name+' · '+label+' · '+Math.ceil(site.hp)+' HP');
      if(industry.facility(site))workshop.update();
      if(!confirm){
        const pending=site.queue?.reduce((sum,job)=>sum+industry.refund(job),0) || 0;
        hudText(recycle,'Recycle +'+(strategy.refund(site)+pending));
      }
    }
    if(selected){
      for(const b of buttons){
        const type=b.dataset.plan;
        if(type==='extractor'){
          const title=planTitle(type);
          if(b.title!==title)b.title=title;
        }
        b.classList.toggle('short',strategy.credits<strategy.plans[type].cost);
      }
      refresh();
    }
  }
  function map(g,X,Z,k){
    g.save();
    g.fillStyle='#55ecfa';
    for(const o of strategy.ore)if(o.known && !o.owner){
      g.save();g.translate(X(o.x),Z(o.z));g.rotate(Math.PI/4);g.fillRect(-2,-2,4,4);g.restore();
    }
    for(const b of strategy.buildings){
      const r=Math.max(1.3,b.hw*k);
      g.fillStyle=b===strategy.hq?'#cff763':b.powered?'#d7dfec':'#fabb49';
      g.fillRect(X(b.x)-r,Z(b.z)-r,r*2,r*2);
    }
    if(rival.active){
      for(const b of rival.buildings){
        if(!b.known)continue;
        const x=X(b.x),z=Z(b.z);
        if(b===rival.hq){
          g.save();
          g.translate(x,z);g.rotate(Math.PI/4);
          g.fillStyle='#951b19';g.fillRect(-5,-5,10,10);
          g.strokeStyle='#ff9c7b';g.lineWidth=1.5;g.strokeRect(-5,-5,10,10);
          g.fillStyle='#fff0cc';g.fillRect(-2,-2,4,4);
          g.restore();
        }else{
          g.fillStyle='#ff7256';g.fillRect(x-2,z-2,4,4);
        }
      }
    }
    g.fillStyle='#fabb49';
    for(const u of builders.units)g.fillRect(X(u.x)-1.5,Z(u.z)-1.5,3,3);
    g.restore();
  }
  function project(x,y,z){
    if(!projectContact(x,y,z))return null;
    return [(screenPos.x+1)*innerWidth/2,(1-screenPos.y)*innerHeight/2];
  }
  function paintRange(g,x,z,r,color){
    g.strokeStyle=color;g.lineWidth=1.7;
    g.beginPath();
    for(let i=0;i<=48;i++){
      const a=i*TAU/48,p=project(x+Math.cos(a)*r,.2,z+Math.sin(a)*r);
      if(p)g.lineTo(...p);
    }
    g.stroke();
  }
  function paintGrid(g){
    const {x,z,reason}=preview;
    const {size,range}=strategy.plans[selected],r=size/2;
    const color=reason?'#ff816e':'#c6ff66';
    if(range)paintRange(g,x,z,range,color+'9e');
    const pad=r+6;
    g.beginPath();
    for(let i=-pad;i<=pad;i+=2){
      const a=project(x+i,.12,z+pad),b=project(x+pad,.12,z+i);
      const j=project(x+i,.12,z-pad),k=project(x-pad,.12,z+i);
      if(a && j){g.moveTo(...a);g.lineTo(...j);}
      if(b && k){g.moveTo(...b);g.lineTo(...k);}
    }
    g.strokeStyle='#cef3ff48';g.lineWidth=.8;g.stroke();
    g.beginPath();
    for(const [dx,dz] of [[-r,-r],[r,-r],[r,r],[-r,r]]){
      const point=project(x+dx,.15,z+dz);
      if(point)g.lineTo(...point);
    }
    g.closePath();g.fillStyle=color+'22';g.fill();g.strokeStyle=color;g.lineWidth=2;g.stroke();
  }
  function draw(g){
    if(!strategy.hq)return;
    if(!driver.hidden){
      const hq=strategy.hq;
      const danger=state.time-hq.damagedAt<2;
      driver.classList.toggle('alert',danger || hq.hp<hq.maxHp*.35);
      hudText(driver,'HQ '+Math.ceil(100*hq.hp/hq.maxHp)+'% · '+(danger?'Under attack':Math.floor(strategy.credits)+' ore'));
    }
    if(panel.hidden)return;
    stats();
    g.save();
    if(site && strategy.plans[site.type].range){
      paintRange(g,site.x,site.z,strategy.plans[site.type].range,'#b9ff698e');
    }
    if(!site && (!selected || selected==='extractor')){
      for(const o of strategy.ore){
        if(!o.known || o.owner || !recon.nearby(o.x,o.z))continue;
        paintRange(g,o.x,o.z,2.7+.2*Math.sin(state.time*3),'#6df5ffff');
      }
    }
    g.font='bold 11px monospace';g.textAlign='center';
    for(const b of strategy.buildings){
      const constructing=b.progress<1,damaged=b.hp<b.maxHp;
      const job=b.flight?{progress:1-b.flight.time/airWing.types[b.flight.id].seconds}:b.queue?.[0];
      if(!constructing && !damaged && !job && b.powered && b!==site)continue;
      const location=project(b.x,Math.max(1,b.h*b.progress)+1,b.z-b.hd);
      if(!location)continue;
      const [x,y]=location;
      const assigned=builders.units.some(u=>u.job===b);
      const label=constructing?(b.progress?Math.floor(100*b.progress)+'%':assigned?'RIG':'WAIT'):
        !b.powered?'POWER':job?(job.progress===1?'EXIT':Math.floor(job.progress*100)+'%'):Math.ceil(b.hp)+' HP';
      const color=constructing?'#77dcff':!b.powered?'#ffba53':b.hp<b.maxHp*.35?'#ff8069':'#caff60';
      g.fillStyle='#071315ef';g.fillRect(x-26,y-15,52,20);
      g.fillStyle=color;g.fillText(label,x,y-4);
      g.fillRect(x-24,y,48*(constructing?b.progress:job?job.progress:b.hp/b.maxHp),3);
    }
    if(rival.active)drawRival(g);
    if(preview)paintGrid(g);
    g.restore();
  }
  function drawRival(g){
    for(const b of rival.buildings){
      if(!b.known)continue;
      const hq=b===rival.hq;
      if(!hq && !recon.nearby(b.x,b.z))continue;
      const p=project(b.x,Math.max(1,b.h*b.progress)+1,b.z-b.hd);
      if(!p)continue;
      const [x,y]=p,w=hq?88:58;
      g.fillStyle='#210e13f2';g.fillRect(x-w/2,y-16,w,20);
      g.fillStyle='#ffb298';
      g.fillText(hq?(state.duel?'RIVAL HQ':'REDWING HQ'):strategy.plans[b.type].name,x,y-4);
      g.fillStyle='#ff6753';g.fillRect(x-w/2,y,w*b.hp/b.maxHp,3);
    }
  }
  function hover(at){
    if(selected)cursor=at;
  }
  return {sync,choose,close,visit,tap,key,map,hover,draw,get open(){return !dock.hidden;}};
})();
