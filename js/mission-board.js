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
      <h2 id="operationName">Operation <span>Night Relay</span></h2>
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
        <button type="button" id="launchMission" class="btn"><span></span>${icon(arrow)}</button>
      </div>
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
  function poster(i){
    const [top,sky,horizon,light,far,near]=skies[i];
    return `<svg viewBox="0 0 360 320" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="boardSky" x2="0" y2="1">
          <stop stop-color="${top}"/><stop offset=".47" stop-color="${sky}"/><stop offset=".7" stop-color="${horizon}"/>
        </linearGradient>
        <pattern id="boardHatch" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 1h4" stroke="#000" opacity=".11"/></pattern>
      </defs>
      <path fill="url(#boardSky)" d="M0 0h360v320H0Z"/>
      <circle cx="${i===0?238:137}" cy="125" r="66" fill="${light}"/>
      <path fill="${sky}" d="M65 105h108l-150-6zm176 19 119-10v10zM0 146l111-8H0zm130 0 164 5h66v-7z"/>
      <path fill="${far}" d="M0 117l24 10 40 45 23-11 24 20 60 20 74-33 30 11 58-45 27-2v90H0Z"/>
      <path fill="${near}" d="M0 175l67 14v-30h13v29h24v-15h11v27h59v-14h29v-38h13v38h13v-18h32v-28h9v34h16v-58h10v55l64-28v103H0Z"/>
      <path fill="#112234" d="M0 236h360v84H0Z"/>
      <g fill="#08151d" stroke="#08151d">${skylines[i]}</g>
      <path fill="#050e14" d="m0 246 61 4 42 13 51-7 59 8 69-17 78 5v68H0Z"/>
      <path fill="url(#boardHatch)" d="M0 0h360v320H0Z"/>
    </svg>`;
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
    launch.querySelector('span').textContent=record?'Replay mission':'Launch mission';
  }
  function show(index=campaign.unlocked){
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
      select(selected+(e.key==='ArrowLeft'?-1:1));
      list.children[selected].focus();
    }
  });
  return {show,hide,get visible(){return box.open;}};
})();
