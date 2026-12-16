'use strict';
// A chapter poster, map and orders stay together when browsing past missions.
// All art is inline so the board also works on a cold offline launch.
const missionBoard=(()=>{
  const lock='<path d="M7 10V7a5 5 0 0 1 10 0v3"/><rect x="5" y="10" width="14" height="11" rx="1"/><path d="M12 14v3"/>';
  const clear='<path d="M3 12l6 6L21 6"/>';
  const arrow='<path d="M5 4l8 8-8 8m8-16 8 8-8 8"/>';
  const icon=paths=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+paths+'</svg>';
  const box=document.createElement('dialog');
  box.id='missionBoard';
  box.setAttribute('aria-labelledby','operationName');
  box.innerHTML=`
    <header>
      <svg viewBox="0 0 42 36" aria-hidden="true">
        <path fill="currentColor" d="m1 6 8-4 12 5 12-5 8 4v16l-20 13L1 22z"/>
        <path stroke="var(--ink)" stroke-width="3" fill="none" d="m10 18 11-6 11 6m-19 6 8-5 8 5"/>
      </svg>
      <h2 id="operationName">Campaign</h2>
      <div id="operations" role="group" aria-label="Select an operation">
        <button type="button" id="opRelay">
          ${icon('<path d="M8 7a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 4a10 10 0 0 0 0 14M19 4a10 10 0 0 1 0 14m-10 4 3-11 3 11"/><circle cx="12" cy="11" r="1.5"/>')}
          Night Relay
        </button>
        <button type="button" id="opDawn">
          ${icon(lock)}
          ${icon('<path d="M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 2v5M3 6l3 3m15-3-3 3"/>')}
          <span>Iron Dawn<small></small></span>
        </button>
      </div>
      <button type="button" id="missionClose" aria-label="Close campaign">${icon('<path d="m5 5 14 14M19 5 5 19"/>')}</button>
    </header>
    <div id="missionSteps" role="group" aria-label="Choose a mission"></div>
    <div id="missionBriefing" aria-live="polite" aria-atomic="true">
      <div id="missionPoster">
        <div id="missionArt" aria-hidden="true"></div>
        <div id="missionMap">${icon('<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>')}<span></span></div>
      </div>
      <div id="missionDetails">
        <div id="missionMeta"><span></span><strong></strong></div>
        <h2 id="missionTitle"></h2>
        <p id="missionBrief"></p>
        <p id="missionOrder">${icon('<path d="m12 2 10 10-10 10L2 12Z"/><circle cx="12" cy="12" r="2" fill="currentColor"/>')}<span id="missionGoal"></span></p>
        <p id="missionBonus" hidden>${icon('<path d="M3 2h6l6 8m5-8h-5l-3 4m8-4-6 8m-5 0L3 2"/><circle cx="12" cy="16" r="6"/><path d="m9 16 2 2 4-4"/>')}<span></span></p>
      </div>
      <div id="missionRank" title="Earn a medal for each mission and another for each bonus. Both factions share your perks." hidden>
        <div><strong></strong><span></span></div>
        <div id="medalBar" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <small></small>
      </div>
      <div id="missionFactions" role="group" aria-label="Choose your faction" title="Choose a faction for this mission" hidden></div>
      <button type="button" id="launchMission" class="btn"><span></span>${icon(arrow)}</button>
    </div>`;
  document.body.append(box);
  const find=selector=>box.querySelector(selector);
  const list=find('#missionSteps'),launch=find('#launchMission');
  const number=i=>String(i+1).padStart(2,'0');
  let selected=0;

  // Each skyline has its own palette and silhouette. The horizon is shared
  // so it stays level when switching between chapters.
  const skies=[
    ['#091527','#146486','#99eccf','#d4fff5','#13546b','#1b4854'],
    ['#2e3457','#ea6553','#ffcf74','#ffecad','#ab4647','#72373f'],
    ['#280f2f','#ad253b','#ff8553','#ffdb9e','#821f39','#591b32']
  ];
  const skylines=[
    `<g fill="none" stroke-linecap="round">
       <path d="M178 83Q147 174 10 250M178 83Q208 162 361 227" stroke-width="1.6"/>
       <path d="M178 57v89m-21 99 37-71-30-29 19-24-7-23m26 148-39-71 29-29-20-24 8-24" stroke-width="4"/>
       <path d="m151 255 25-167h4l25 167m-45-78h37m-32-33h26m-21-25h16" stroke-width="6"/>
       <path d="M153 242v-14h51v14m-44-63v-12h36v12m-34-38v-9h31v9" stroke-width="2"/>
       <path d="M145 243h65m-55-62h46m-43-39h40" stroke-width="7"/>
       <path d="M158 47a29 29 0 0 0 0 41m40-41a29 29 0 0 1 0 41m-50-51a43 43 0 0 0 0 61m60-61a43 43 0 0 1 0 61" stroke="#8effea" stroke-width="4"/>
     </g>
     <circle cx="178" cy="67" r="15" fill="#c0f151" opacity=".19"/><circle cx="178" cy="67" r="6" fill="#ecff9e"/>
     <path d="M0 200h65l47 24v68H0zm270 8h7v-34h6v34h77v60h-90z"/>
     <path d="M0 231h95m190-8h75" stroke="#53b9c4" stroke-dasharray="15 5" stroke-width="9"/>`,
    `<path d="M45 126h41v15H45zm8 15h7v140h-7zm17 0h6v140h-6zm-21-30h35v14H49zm5-28h5v30h-5zm16 0h5v30h-5z"/>
     <path d="M72 136Q146 161 253 150M73 149Q139 164 255 158M73 136 0 104m73 49L0 117" fill="none" stroke-width="2"/>
     <path d="M0 195h87v45h15v-46l30-23 31 23 30-23 33 24 29-21 32 22v66H0z"/>
     <path d="M13 207h69m31 6h178" stroke="#ffd58c" stroke-dasharray="10 5" stroke-width="7"/>
     <path d="M254 239h-4V97h7v142h17v-91h-6v-19h18v19h-6v91z"/>
     <rect x="232" y="62" width="44" height="83" rx="21"/>
     <circle cx="254" cy="87" r="12" fill="#ff5035"/><circle cx="254" cy="87" r="7" fill="#ffe47d"/>
     <circle cx="254" cy="117" r="11" fill="#34404d"/>
     <path d="m0 319 182-95L66 321h224l-91-96 151 94" fill="#e9824a"/>
     <path d="m0 335 179-110L30 335m330 0L205 225l126 110" stroke-width="5"/>`,
    `<path d="m104 176 75-18 74 18v16h-7v49H111v-49h-7z"/>
     <path d="M126 177h105m-104 23h104" stroke="#ff7043" stroke-dasharray="15 6" stroke-width="7"/>
     <path d="M0 226h38v-20h22v-23h30v21h15v18h134v-12h32v-32h23v19h15v21h51v62H0zM143 55h6v121h-6z"/>
     <path d="M148 63c51-22 88 28 150 2l-26 38 26 35c-55 26-98-22-150-2z" fill="#4d1726" stroke-width="3"/>
     <path d="M148 65c51-22 88 28 145 4l-23 33-9-14c-49 7-89-17-113-4z" fill="#a12934" stroke="none"/>
     <path d="m172 84 38 15 9 15 10-11 35-4-12 17-21 5 8 10-20-3-18-7 8-4-24-13z" fill="#ffbf88" stroke="none"/>
     <path d="M78 230 5 112l85 118m191-28L347 64l-59 140" fill="#ffcf90" opacity=".42" stroke="none"/>
     <path d="M0 244h122m111-8h129" stroke="#ec643d" stroke-dasharray="22 8" stroke-width="5"/>`
  ];
  // Painted in the same coordinate space as the original operation.
  // Keep the subjects in the center for wide phone posters.
  const dawnSkies=[
    ['#132d54','#558eab','#e4f9fa','#d8fbfb','#799fb4','#375a7b'],
    ['#100e29','#524c8b','#d68b96','#ffc795','#433f67','#282e50'],
    ['#4b164b','#ed5444','#ffcb74','#fff7a4','#b44142','#832439']
  ];
  const dawnScenes=[
    // Rescue beacon in a snowbound depot.
    `<path fill="#92c4d7" stroke="none" d="M0 155l80-39 38 11 78-54 57 32 19-4 88 46v35H0Z"/>
     <path fill="#ddf4f4" stroke="none" d="m126 123 70-50 57 32-33-11 6 9-31-12-14 17-1-9-12 9 4-10zM0 155l80-39 38 11-41-2-12 10 1-7z"/>
     <path fill="#426683" d="m0 178 76-41 32 11 42-21 36 19 61-24 116 34v100H0Z"/>
     <path fill="#1c334e" d="M0 163h33v-29h8v29h10v-41h6v41h17l28 15v14h98v-18l58-26 56 24v-21h46v110H0Z"/>
     <path d="M-2 163h78l28 15m95-4 60-26 49 22" stroke="#b4d3e2" stroke-width="5" fill="none"/>
     <path fill="#92bed2" stroke="none" d="M0 228l136-20 136 6 91-12v118H0Z"/>
     <path fill="#d0eaf0" stroke="none" d="M0 247l121-20 77 5 122-18-100 20-82 1 51 10 126-10-185 23z"/>
     <path d="M108 198h101l20 23-10 11H94l-11-10v-14zm-2-10h51v16h-51zm64-16h35l12 31h-47z"/>
     <path d="M174 176h13v16h-13zm17 0h11l7 16h-18z" fill="#ffa158"/>
     <path d="M83 208h131m-123 7h117" stroke="#48617d" stroke-width="3"/>
     <path d="M99 220h116" stroke="#6e8292" stroke-width="9" stroke-dasharray="8 8"/>
     <path d="M122 230H94l-24 5h33zm121-2-34-2 10 6h38z" stroke="none" fill="#d3f7fa"/>
     <path d="M141 188v-60m-9 61v-27h21v27" stroke-width="4"/>
     <path d="M141 129l27-9 22 5-22 3 12 9-39 5z" stroke="none" fill="#fe674d"/>
     <path d="M141 129Q226 62 126 30" fill="none" stroke="#fcdbb1" stroke-width="4" opacity=".78"/>
     <circle cx="126" cy="30" r="24" stroke="none" fill="#ff6352" opacity=".7"/>
     <circle cx="126" cy="30" r="9" stroke="none" fill="#fffcca"/>
     <path d="M118 164l-54 17m213-111-33 9M224 114l-31 9M114 72l-24 7M340 190l-67 17m-45-41-18 4" stroke="#faffff" stroke-width="2" opacity=".65"/>
     <path d="M0 66h350M20 90h320M0 142h345M33 188h284M0 243h350" stroke="#f6fdff" stroke-linecap="round" stroke-dasharray=".1 34 .2 16 .1 48" stroke-width="3"/>`,
    // Paired steel pylons and a glowing substation under a rain front.
    `<path d="M0 0h360v104l-94-27 60 39-119-27-94 32 24-27L0 131Z" stroke="none" fill="#212145"/>
     <path d="M222 8l-59 98h35l-30 76 63-101h-37l48-73z" fill="#896cff" opacity=".72" stroke="none"/>
     <path d="m228 0-57 101h36l-39 81 54-95h-34l57-87Z" stroke="none" fill="#f5f6ff"/>
     <path d="M-2 49Q24 77 92 82T269 94Q303 94 366 61M-4 94Q26 119 92 121Q206 164 270 133Q305 132 366 95" fill="none" stroke="#10152c" stroke-width="3"/>
     <defs><g id="gridTower">
       <path d="m-36 176 26-68L-6 1H6l4 107 26 68m-61-30 34-38L-7 69 6 34 -6 0m31 146-34-38L7 69-6 34 6 0M-35 176l53-53h-36l53 53" fill="none" stroke-width="5"/>
       <path d="M-47 24h94L34 13h-68zm-7 41H54L40 54h-80z"/>
       <path d="M-41 23v13m82-13v13m-88 28v13m94-13v13" stroke-width="6"/>
       <path d="M-7 1H7" stroke="#ff6962" stroke-width="7"/>
     </g></defs>
     <use href="#gridTower" x="93" y="61"/><use href="#gridTower" x="270" y="74"/>
     <path d="M0 212h45v-26h8v32h54v-20h21v-17h18v-17h66v17h19v17h22v21h59v-36h8v24h40v52H0Z"/>
     <path d="M148 177h63m-91 37h116" stroke="#ffc06e" stroke-width="8" stroke-dasharray="8 5"/>
     <path d="M0 238h360" stroke="#624881" stroke-width="6"/>
     <path d="M110 243h105m-53 6h81m-118 6h49" stroke="#ffc16d" opacity=".7" stroke-width="2"/>
     <defs><pattern id="fallingRain" width="56" height="55" patternUnits="userSpaceOnUse"><path d="m16 7-9 20m32-8L27 48m27-18-6 12" stroke="#8eb4eb" stroke-width="2"/></pattern></defs>
     <path d="M0 0h360v320H0z" stroke="none" opacity=".4" fill="url(#fallingRain)"/>`,
    // Redwing's harbor towers and the causeway over open water.
    `<path d="M0 89h151L-3 72zm360 17H214l148-12zm0-54H211l175-17z" fill="#f67249" stroke="none"/>
     <path d="M32 218V111l73 23v84m177 0v-70l48-32v102" fill="#631f33" stroke-width="4"/>
     <path d="M33 120v82m57-66v66m212-53v53m19-75v75" stroke-width="6"/>
     <path d="M0 148h18v28h44v-21h13v26h34v-26h38v-31h66v31h34v18h72v-13h16v39h25v38H0Z"/>
     <path d="M105 157h44m61 0h32m-93-24h64" stroke-width="5" stroke="#fe7752" stroke-dasharray="7 4"/>
     <path d="M171 124V45" stroke-width="5"/>
     <path d="M173 49c43-6 51 30 109 16l-19 20 15 26c-45 8-74-19-105-9z" fill="#971f36" stroke-width="3"/>
     <path fill="#ffba7c" stroke="none" d="m186 60 31 14 6 10 9-6 24 2-11 10-15 1 5 10-13-4-14-9 6-2-14-9z"/>
     <path d="M0 218h360v38H0z" fill="#e96552" stroke="none"/>
     <path d="M4 224h151m-98 7h61m-38 8h79m47-12h78m-54 10h101m-78 8h68" stroke="#ffc378" stroke-width="4"/>
     <path d="m52 277 109-92h39l113 92Z"/>
     <path d="m125 260 45-72m18 0 52 72" stroke="#be3e44" stroke-width="5"/>
     <path d="M179 192v60" stroke="#ffc15e" stroke-dasharray="9 8" stroke-width="4"/>`
  ];
  function poster(i){
    const second=campaign.operation===1;
    const [top,sky,horizon,light,far,near]=(second?dawnSkies:skies)[i];
    const sunrise=second && i===2;
    return `<svg viewBox="0 0 360 320" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="boardSky" x2="0" y2="1">
          <stop stop-color="${top}"/><stop offset=".47" stop-color="${sky}"/><stop offset=".7" stop-color="${horizon}"/>
        </linearGradient>
        <pattern id="boardHatch" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 1h4" stroke="#000" opacity=".11"/></pattern>
      </defs>
      <path fill="url(#boardSky)" d="M0 0h360v320H0Z"/>
      <circle cx="${sunrise?191:i===0?238:137}" cy="125" r="${sunrise?93:66}" fill="${light}"/>
      <path fill="${sky}" d="M65 105h108l-150-6zm176 19 119-10v10zM0 146l111-8H0zm130 0 164 5h66v-7z"/>
      <path fill="${far}" d="M0 117l24 10 40 45 23-11 24 20 60 20 74-33 30 11 58-45 27-2v90H0Z"/>
      <path fill="${near}" d="M0 175l67 14v-30h13v29h24v-15h11v27h59v-14h29v-38h13v38h13v-18h32v-28h9v34h16v-58h10v55l64-28v103H0Z"/>
      <path fill="#112234" d="M0 236h360v84H0Z"/>
      <g fill="#08151d" stroke="#08151d">${(second?dawnScenes:skylines)[i]}</g>
      <path fill="#050e14" d="m0 246 61 4 42 13 51-7 59 8 69-17 78 5v68H0Z"/>
      <path fill="url(#boardHatch)" d="M0 0h360v320H0Z"/>
    </svg>`;
  }

  const relay=find('#opRelay'),dawn=find('#opDawn');
  const rank=find('#missionRank'),factions=find('#missionFactions'),bonus=find('#missionBonus');
  const badges={
    ironclad:'<path d="M3 3h18v12l-9 7-9-7z" fill="currentColor" stroke="none"/><path d="M7 6v8l5 4 5-4V6m-5 0v9" stroke="#142128" stroke-width="2.3"/>',
    pathfinders:'<path d="m12 4 4 5 7-3-1 5-8 3 3 4-5 4-5-4 3-4-8-3-1-5 7 3z" fill="currentColor" stroke="none"/><path d="m8 10 4 3 4-3m-4 4v4" stroke="#142128" stroke-width="2.3"/>'
  };
  function markFaction(){
    for(const b of factions.children)b.setAttribute('aria-pressed',b.dataset.faction===campaign.faction);
  }
  function showCareer(){
    rank.querySelector('strong').textContent=campaign.rank;
    rank.querySelector('span').textContent=campaign.medals+'/6 medals';
    rank.querySelector('small').textContent=campaign.reward;
    rank.querySelectorAll('i').forEach((bar,i)=>bar.classList.toggle('earned',i<campaign.medals));
    if(!factions.childElementCount){
      for(const f of campaign.factions){
        const button=document.createElement('button');
        button.type='button';
        button.dataset.faction=f.id;
        button.style.setProperty('--crest',f.color);
        button.innerHTML=icon(badges[f.id])+'<span><b></b><small></small></span>';
        button.querySelector('b').textContent=f.name;
        button.querySelector('small').textContent=f.bonus;
        button.addEventListener('click',()=>{
          campaign.chooseFaction(f.id);
          markFaction();
        });
        factions.append(button);
      }
    }
    markFaction();
  }
  function select(index){
    if(index<0 || index>campaign.unlocked || !campaign.missions[index])return;
    selected=index;
    const mission=campaign.missions[index],record=campaign.records[index];
    for(const button of list.children)button.setAttribute('aria-pressed',Number(button.dataset.mission)===index);
    find('#missionArt').innerHTML=poster(index);
    find('#missionMap span').textContent=arenaNames[mission.arena];
    find('#missionMeta span').textContent='Mission '+number(index)+' · '+mission.mode;
    find('#missionMeta strong').textContent=record?'Best '+matchTime(record.time):'';
    find('#missionTitle').textContent=mission.title;
    find('#missionBrief').textContent=mission.brief;
    find('#missionGoal').textContent=mission.objective;
    if(campaign.operation===1){
      bonus.querySelector('span').textContent=(record?.medal?'Earned':'Bonus')+' · '+mission.bonus;
      bonus.classList.toggle('earned',!!record?.medal);
    }
    launch.querySelector('span').textContent=record?'Replay mission':'Launch mission';
  }
  function show(index=campaign.unlocked){
    const inDawn=campaign.operation===1;
    box.classList.toggle('dawn',inDawn);
    relay.setAttribute('aria-pressed',!inDawn);
    dawn.setAttribute('aria-pressed',inDawn);
    dawn.disabled=!campaign.dawnUnlocked;
    dawn.querySelector('small').textContent=dawn.disabled?'Finish Night Relay':inDawn?'':'Unlocked';
    rank.hidden=factions.hidden=bonus.hidden=!inDawn;
    if(inDawn)showCareer();
    list.replaceChildren();
    for(const m of campaign.missions){
      const i=m.index,done=!!campaign.records[i],locked=i>campaign.unlocked;
      const button=document.createElement('button');
      button.type='button';
      button.dataset.mission=i;
      button.disabled=locked;
      button.innerHTML='<b>'+number(i)+'</b><span></span>'+icon(done?clear:locked?lock:arrow);
      button.querySelector('span').textContent=m.title;
      button.setAttribute('aria-label','Mission '+number(i)+' · '+m.title+(done?' · Completed':locked?' · Locked':''));
      button.addEventListener('click',()=>select(i));
      list.append(button);
    }
    select(Number.isInteger(index) && index>=0 && index<=campaign.unlocked?index:campaign.unlocked);
    if(!box.open)box.showModal();
    box.scrollTop=0;
    launch.focus({preventScroll:true});
  }
  function switchOperation(operation){
    if(campaign.operation!==operation && campaign.selectOperation(operation)){
      show();
      (operation?dawn:relay).focus({preventScroll:true});
    }
  }
  relay.addEventListener('click',()=>switchOperation(0));
  dawn.addEventListener('click',()=>switchOperation(1));
  function hide(){
    if(box.open)box.close();
  }
  function cancel(){
    hide();
    document.getElementById('campaignPlay')?.focus({preventScroll:true});
  }
  box.addEventListener('cancel',e=>{e.preventDefault();cancel();});
  find('#missionClose').addEventListener('click',cancel);
  launch.addEventListener('click',()=>campaign.launch(selected));
  box.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='ArrowLeft' || e.key==='ArrowRight'){
      e.preventDefault();
      const dir=e.key==='ArrowLeft'?-1:1;
      if(e.target.closest('#operations'))return switchOperation(dir>0?1:0);
      if(e.target.closest('#missionFactions')){
        const button=dir>0?factions.lastElementChild:factions.firstElementChild;
        button.focus();
        button.click();
        return;
      }
      select(selected+dir);
      list.children[selected].focus();
    }
  });
  return {show,hide,get visible(){return box.open;}};
})();
