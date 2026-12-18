'use strict';
const fieldPicker=(()=>{
  const toggle=document.getElementById('allFields');
  const dialog=document.getElementById('fieldPicker');
  const grid=document.getElementById('fieldGrid');
  const legends={depot:'Loading docks',yard:'Rail crossing',random:'Seeded terrain'};
  function sync(){
    const current=battlefields.active();
    toggle.classList.toggle('chosen',!!current);
    toggle.querySelector('b').textContent=current?arenaName():'All 8 maps';
    toggle.setAttribute('aria-label','Choose battlefield · '+arenaName()+' selected');
  }
  toggle.addEventListener('click',()=>{
    if(state.mode!=='menu' || dialog.open)return;
    grid.replaceChildren();
    for(const [id,name] of Object.entries(arenaNames)){
      const card=document.createElement('button'),info=battlefields.maps[id];
      card.type='button';card.dataset.field=id;
      card.setAttribute('aria-pressed',String(id===state.arena));
      const image=new Image(),title=document.createElement('strong'),detail=document.createElement('small');
      image.src='fields/'+id+'.webp';image.alt='';
      title.textContent=name;detail.textContent=info?.detail||legends[id];
      card.append(image,title,detail);
      card.addEventListener('click',()=>{
        dialog.close();
        if(id!==state.arena)document.querySelector('input[name=arena][value='+id+']').click();
      });
      grid.append(card);
    }
    dialog.showModal();
    grid.querySelector('[aria-pressed=true]').focus();
  });
  dialog.querySelector('header button').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{if(!dialog.open)grid.replaceChildren();});
  sync();
  return {sync};
})();
