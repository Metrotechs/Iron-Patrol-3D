'use strict';
// The draft is shared between the player's factories. Only a saved parts
// combination survives a restart. Prices and research always come from play.
const designer=(()=>{
  const el=id=>document.getElementById(id);
  const panel=el('designer'),preview=el('designPreview'),choices=el('designChoices');
  const save=el('saveDesign'),load=el('loadDesign'),order=el('orderDesign');
  const saved=readSave('blueprints'),favorites={};
  for(const hull of hulls){
    const id=saved[hull];
    if(typeof id==='string' && (id===hull || patrolModels[id]?.hull===hull))favorites[hull]=id;
  }
  const buttons=[];
  let site=null,factory=null,shown=null,draft,notice='',until=0;
  function select(id){
    const model=patrolModels[id];
    draft={hull:model.hull || id,drive:model.drive || 'stock',kit:model.kit || 'stock'};
  }
  function reset(){
    factory=null;
    select(favorites.patrol || 'patrol');
    until=0;
  }
  reset();
  function row(label,key,parts){
    const group=document.createElement('div');
    group.className='partRow';
    group.setAttribute('role','group');
    group.setAttribute('aria-label',label);
    const caption=document.createElement('b');
    caption.textContent=label;
    group.append(caption);
    for(const [value,part] of Object.entries(parts)){
      const button=document.createElement('button');
      button.type='button';
      button.dataset[key]=value;
      const name=document.createElement('b'),detail=document.createElement('small');
      name.textContent=part.name;
      detail.textContent=key==='hull'?patrolModels[value].armor+' base HP':part.detail;
      button.append(name,detail);
      button.addEventListener('click',()=>{
        draft[key]=value;
        until=0;
        update();
      });
      group.append(button);
      buttons.push({button,key,value,tech:key==='hull'?part.requires:value==='stock'?null:value});
    }
    choices.appendChild(group);
  }
  row('Hull','hull',Object.fromEntries(hulls.map(id=>[id,industry.vehicles[id]])));
  row('Drive','drive',drives);
  row('Kit','kit',kits);
  function current(){return blueprintId(draft.hull,draft.drive,draft.kit);}
  function feedback(text){
    notice=text;
    until=state.time+2;
    update();
  }
  save.addEventListener('click',()=>{
    if(!site)return;
    favorites[draft.hull]=current();
    const stored=writeSave('blueprints',favorites);
    feedback(stored?patrolModels[draft.hull].name+' design saved':'Saved for this session');
  });
  load.addEventListener('click',()=>{
    if(!site || !favorites[draft.hull])return;
    select(favorites[draft.hull]);
    feedback('Saved design loaded');
  });
  order.addEventListener('click',()=>{
    if(!site)return;
    const id=current(),spec=industry.vehicles[id],missing=industry.requirement(spec);
    if(missing){
      if(!strategy.buildings.some(b=>b.type==='lab'))return feedback('Build a Lab first');
      baseUI.visit('lab',industry.expanded(missing));
      return;
    }
    if(industry.start(site,id))feedback(spec.name+' queued');
    else feedback(industry.reason(site,id) || 'Order pending');
  });
  function show(b){
    factory=site=b;
    until=0;
    panel.hidden=false;
    update();
  }
  function hide(){
    if(!site)return;
    site=shown=null;
    panel.hidden=true;
    designArt.hide();
  }
  function update(){
    if(!site)return;
    const id=current(),model=patrolModels[id],spec=industry.vehicles[id];
    const missing=industry.requirement(spec);
    const reason=industry.reason(site,id);
    if(shown!==id){
      shown=id;
      designArt.show(preview,id);
      preview.setAttribute('aria-label',model.name+' · '+spec.detail);
      hudText(el('workTitle'),model.name);
      hudText(el('designSpeed'),Math.round(model.speed*campaign.loadout.speed*100)+'%');
      hudText(el('designSight'),model.sight+campaign.loadout.sight);
    }
    hudText(el('designHP'),model.armor+campaign.loadout.hp+15*perkLevels.plating+(industry.has('armor')?20:0));
    for(const {button,key,value,tech} of buttons){
      const pressed=String(draft[key]===value);
      if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
      button.classList.toggle('locked',!!tech && !industry.has(tech));
    }
    const saved=favorites[draft.hull];
    if(load.disabled!==!saved)load.disabled=!saved;
    const label='Load '+patrolModels[draft.hull].name+' design';
    const action='Save this '+patrolModels[draft.hull].name+' design in this browser';
    if(save.title!==action)save.title=action;
    if(load.title!==label)load.title=label;
    hudText(save,saved===id?'Saved':saved?'Replace':'Save');
    const seconds=Math.ceil(spec.seconds/(industry.has('assembly')?1.5:1));
    hudText(el('designPrice'),'◆ '+spec.cost+' · '+seconds+'s');
    hudText(order,missing?'Lab →':'+ Build');
    const disabled=!!reason && !missing;
    if(order.disabled!==disabled)order.disabled=disabled;
    order.classList.toggle('research',!!missing);
    const hint=draft.kit==='mender'?'Repairs after 5s safe':industry.living()+' active · '+industry.reserved()+' queued / '+SQUAD_LIMIT;
    hudText(el('workStatus'),state.time<until?notice:reason || hint);
  }
  return {show,hide,update,reset,get factory(){return factory;}};
})();
