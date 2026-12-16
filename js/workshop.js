'use strict';
// Keep the facility panel in the existing command dock so pause, driving,
// camera gestures and the Escape key work like other construction actions.
const workshop=(()=>{
  const el=id=>document.getElementById(id);
  const root=el('workshop'),cards=el('workOptions'),queue=el('workQueue');
  const title=el('workTitle'),readout=el('workStatus'),ore=el('workOre');
  const options=[],slots=[],switcher=el('workSwitch'),back=el('backToDesign');
  let site=null,message='',until=0,expanded=false;
  switcher.addEventListener('click',()=>{if(site)show(site,!expanded);});
  back.addEventListener('click',()=>baseUI.visit('factory',true,designer.factory));
  const icons={
    sprint:'M2 4h6l6 8-6 8H2l6-8zm10 0h5l6 8-6 8h-5l6-8z',
    bulwark:'M2 2h20v12L12 22 2 14zm4 4v6l6 5 6-5V6z',
    beacon:'M3 2l18 18C9 25-2 14 3 2zm5 14h3v5h6v2H2v-2h6zm4-6 5-5a3 3 0 1 1 2 2l-5 5z',
    mender:'M8 2h8v6h6v8h-6v6H8v-6H2V8h6z',
    patrol:'M4 3h4v18H4zm12 0h4v18h-4zM9 9h2V1h2v8h2v10H9z',
    scout:'M12 1 22 14 12 10 2 14zm0 12 9 5v4l-9-5-9 5v-4z',
    guardian:'M2 5 12 1l10 4v8l-5 7-5 3-5-3-5-7zm5 3v5l5 5 5-5V8l-5-2z',
    refining:'M1 8 6 2h12l5 6-11 14zm4 2 5 7-2-7zm9 7 5-7h-3zM9 7h6l-3-4z',
    grid:'M14 1 3 14h7l-1 9L21 9h-8z',
    assembly:'M2 10h4V7H3l4-5h10l4 5h-3v3h4v10h-4v-6H6v6H2zm7 0h6V7H9z',
    survey:'M1 12Q12-3 23 12 12 27 1 12zm6 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0zm3 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    armor:'M12 1 22 5v7q0 5-10 11Q2 17 2 12V5zm-1 6v4H7v2h4v4h2v-4h4v-2h-4V7z',
    heavy:'M2 5h20v4H2zm2 6h16v4H4zm3 6h10v4H7z'
  };
  function hide(){
    if(!site)return;
    designer.hide();
    root.hidden=switcher.hidden=back.hidden=true;
    document.body.classList.remove('designing');
    options.length=slots.length=0;
    queue.replaceChildren();
    cards.replaceChildren();
    document.body.classList.remove('managing');
    site=null;
  }
  function show(b,advanced=false){
    site=b;
    until=0;
    root.hidden=false;
    document.body.classList.add('managing');
    const lab=b.type==='lab';
    root.dataset.type=b.type;
    switcher.hidden=!industry.designs();
    expanded=!switcher.hidden && advanced;
    const designing=expanded && !lab;
    document.body.classList.toggle('designing',designing);
    root.classList.toggle('modules',expanded && lab);
    cards.hidden=queue.hidden=designing;
    hudText(switcher,lab?(expanded?'Core':'Modules'):(expanded?'Production':'Designer'));
    hudText(title,lab?(expanded?'Modules':'Research'):(expanded?'Designer':'Production'));
    if(designing)designer.show(b);
    else designer.hide();
    options.length=slots.length=0;
    cards.replaceChildren();
    queue.replaceChildren();
    if(designing)return;
    for(const [id,spec] of Object.entries(industry.catalog(b))){
      if(industry.expanded(id)!==expanded)continue;
      const btn=document.createElement('button');
      btn.type='button';
      btn.dataset.project=id;
      const glyph=lab && id==='guardian'?'heavy':id;
      btn.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="evenodd" d="'+icons[glyph]+'"/></svg>'+
        '<b>'+spec.name+'</b><span>'+spec.detail+'</span><small></small>';
      btn.addEventListener('click',()=>{
        if(site!==b)return;
        const reason=industry.reason(b,id);
        if(reason){message=reason;until=state.time+1.5;}
        else if(industry.start(b,id))until=0;
        update();
      });
      cards.appendChild(btn);
      options.push({id,spec,btn,caption:btn.querySelector('small')});
    }
    for(let i=0;i<(lab?1:3);i++){
      const btn=document.createElement('button');
      btn.type='button';
      btn.dataset.slot=i;
      btn.innerHTML='<i></i><span></span><b aria-hidden="true">×</b>';
      let pressed;
      btn.addEventListener('pointerdown',()=>{pressed=b.queue[i]?.token;});
      btn.addEventListener('pointercancel',()=>{pressed=undefined;});
      btn.addEventListener('click',event=>{
        const token=event.detail?pressed:undefined;
        pressed=undefined;
        if(site!==b || !industry.cancel(b,i,token))return;
        until=0;update();
      });
      queue.appendChild(btn);
      slots.push({btn,meter:btn.querySelector('i'),label:btn.querySelector('span')});
    }
    update();
  }
  function seconds(job){
    const rate=site.type==='factory' && industry.has('assembly')?1.5:1;
    return Math.ceil(job.spec.seconds*(1-job.progress)/rate);
  }
  function update(){
    if(!site)return;
    const lab=site.type==='lab',job=site.queue[0];
    hudHidden(back,!lab || switcher.hidden || !strategy.buildings.some(b=>b.type==='factory'));
    const summary=lab?(job?'Research in progress':
      options.every(o=>industry.has(o.id))?'Page complete':'Select a project'):
      industry.living()+' active · '+industry.reserved()+' queued / '+SQUAD_LIMIT;
    const status=site.progress<1?'Under construction':!site.powered?'Offline · Add power':
      job?.progress===1?'Clear the factory exit':state.time<until?message:summary;
    hudText(ore,'◆ '+Math.floor(strategy.credits));
    if(expanded && !lab){designer.update();return;}
    hudText(readout,status);
    for(const {id,spec,btn,caption} of options){
      const reason=industry.reason(site,id);
      const done=lab && industry.has(id),running=lab && job?.id===id;
      const locked=spec.requires && !industry.has(spec.requires);
      const style=done?'done':running?'active':locked?'locked':reason?'unavailable':'ready';
      if(btn.dataset.state!==style)btn.dataset.state=style;
      if(btn.getAttribute('aria-disabled')!==String(!!reason))btn.setAttribute('aria-disabled',!!reason);
      if(!lab){
        const hp=patrolModels[id].armor+campaign.loadout.hp+15*perkLevels.plating+(industry.has('armor')?20:0);
        const label=id==='scout'?(patrolModels[id].sight+campaign.loadout.sight)+' sight':id==='guardian'?'Heavy':'Balanced';
        hudText(btn.querySelector('span'),label+' · '+hp+' HP');
      }
      const duration=seconds({spec,progress:0});
      const text=done?'✓ Complete':running?(site.powered?'In progress':'Paused'):locked?'Needs '+industry.tech[spec.requires].name:
        reason==='In progress'?'In progress':'◆ '+spec.cost+' · '+duration+'s';
      hudText(caption,text);
    }
    for(const [i,{btn,meter,label}] of slots.entries()){
      const item=site.queue[i];
      if(!item){
        if(!btn.disabled){
          btn.disabled=true;
          btn.removeAttribute('title');
          btn.removeAttribute('aria-label');
        }
        hudText(label,lab?(expanded?'Top row · Drives     /     Bottom row · Support':'Top row · Industry     /     Bottom row · Vehicles'):'Slot '+(i+1));
        hudMeter(meter,0);
      }else{
        if(btn.disabled)btn.disabled=false;
        const remaining=i>0?'Queued':!site.powered?'Paused':item.progress===1?'Blocked':seconds(item)+'s';
        const back=industry.refund(item);
        const text='Cancel '+item.spec.name+' · Return '+back+' ore';
        if(btn.title!==text){btn.title=text;btn.setAttribute('aria-label',text);}
        hudText(label,item.spec.name+' · '+remaining);
        hudMeter(meter,item.progress);
      }
    }
  }
  function shortcuts(){
    let factory=false,lab=false;
    for(const b of strategy.buildings){
      if(b.type==='factory')factory=true;
      if(b.type==='lab')lab=true;
    }
    hudHidden(el('baseShortcuts'),!factory && !lab);
    hudHidden(el('showFactory'),!factory);
    hudHidden(el('showLab'),!lab);
  }
  return {show,hide,update,shortcuts};
})();
