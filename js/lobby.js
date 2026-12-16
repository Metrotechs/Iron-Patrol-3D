'use strict';
// Keep invitation text in the open dialog only. The game session owns channel
// callbacks, including the handshake that unlocks the Ready button.
const lobby=(()=>{
  const box=document.createElement('dialog');
  box.id='lobby';
  box.setAttribute('aria-labelledby','netHeading');
  box.innerHTML=`
    <header>
      <div>
        <div id="netKicker"></div>
        <h2 id="netHeading"></h2>
      </div>
      <label id="netSize" hidden>
        <input type="checkbox" id="duelFrontline">
        <span>Host Frontline<small>Up to 24 per side</small></span>
      </label>
      <button type="button" id="netCancel" aria-label="Close lobby">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19"/></svg>
      </button>
    </header>
    <div id="netChoose">
      <fieldset id="netModes">
        <legend>Host mode <span>Teammates share a base and squad</span></legend>
        <input id="netDuel" type="radio" name="matchMode" value="duel" checked>
        <label for="netDuel">
          <svg viewBox="0 0 36 28" aria-hidden="true"><path d="M1 4l15 10L1 24l4-10zM35 4 20 14l15 10-4-10z"/></svg>
          <span>1v1<small>Head to head</small></span>
        </label>
        <input id="netCoop" type="radio" name="matchMode" value="coop">
        <label for="netCoop">
          <svg viewBox="0 0 36 28" aria-hidden="true"><path d="M9 7l8 17-8-4-8 4zM27 3l8 17-8-4-8 4z"/></svg>
          <span>Co-op<small>2 vs Redwing</small></span>
        </label>
        <input id="netTeams" type="radio" name="matchMode" value="teams">
        <label for="netTeams">
          <svg viewBox="0 0 36 28" aria-hidden="true"><path d="M2 1l14 6-14 6 3-6zm0 14 14 6-14 6 3-6zM34 1 20 7l14 6-3-6zm0 14-14 6 14 6-3-6z"/></svg>
          <span>2v2<small>Four players</small></span>
        </label>
      </fieldset>
      <fieldset id="netNetwork">
        <legend>Everyone selects the same network</legend>
        <input id="netInternet" type="radio" name="linkType" checked>
        <label for="netInternet">Internet <small>Google STUN</small></label>
        <input id="netLocal" type="radio" name="linkType">
        <label for="netLocal">Local network only</label>
      </fieldset>
      <div class="netPair">
        <button type="button" id="netHost">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 7v18M7 16h18"/><circle cx="16" cy="16" r="14"/></svg>
          <span>Host match<small id="netMap"></small></span>
        </button>
        <button type="button" id="netJoin">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M13 3h15v26H13M3 16h17m-7-7 7 7-7 7"/></svg>
          <span>Join match<small>Use an invite code</small></span>
        </button>
      </div>
      <p>Share codes privately with trusted players. You may see each other’s IP addresses. Some networks block direct connections.</p>
    </div>
    <div id="netExchange" hidden>
      <p id="netGuide"></p>
      <div id="netSend" hidden>
        <label for="netOut" id="netSendLabel"></label>
        <div class="netField">
          <textarea id="netOut" rows="1" readonly wrap="off" spellcheck="false" autocomplete="off" translate="no"></textarea>
          <button type="button" id="netCopy">Copy</button>
        </div>
      </div>
      <div id="netReceive" hidden>
        <label for="netIn" id="netReceiveLabel"></label>
        <div class="netField">
          <textarea id="netIn" rows="1" wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" translate="no" maxlength="4096"></textarea>
          <button type="button" id="netSubmit" class="btn"></button>
        </div>
      </div>
    </div>
    <div id="netMatch" hidden>
      <div class="netPair" id="netDuelPair">
        <div id="netSelf">
          <svg viewBox="0 0 38 34" aria-hidden="true"><path fill-rule="evenodd" d="M2 1h34v20L19 33 2 21zM8 13l11-7 11 7v5l-11-7-11 7zm0 8 11-7 11 7-4 3-7-5-7 5z"/></svg>
          <span id="netMySide"></span>
          <strong id="netMyState"></strong>
        </div>
        <div id="netOther">
          <svg viewBox="0 0 32 24" aria-hidden="true"><path d="M1 2l12 4 3 5 3-5 12-4-4 8-7 3 1 3-5 7-5-7 1-3-7-3z"/></svg>
          <span id="netOtherSide"></span>
          <strong id="netOtherState"></strong>
        </div>
      </div>
      <div id="netRoster" class="netPair" hidden>
        <section id="netHome"></section>
        <section id="netAway"></section>
      </div>
      <p id="netObjective">Protect your green HQ. Destroy the red HQ to win.</p>
      <button type="button" class="btn" id="netReady">Ready</button>
    </div>
    <p id="netMessage" role="status" aria-live="polite"></p>
    <button type="button" id="netReturn" class="btn" hidden>Back to menu</button>`;
  document.body.append(box);

  const get=id=>box.querySelector('#net'+id);
  const incoming=get('In'),outgoing=get('Out'),submit=get('Submit'),copy=get('Copy');
  const readyButton=get('Ready'),message=get('Message'),internet=get('Internet');
  const frontline=box.querySelector('#duelFrontline');
  let version=0,hosting=false,activeLink=null,mode='duel';
  const visible=()=>box.open;
  function note(text='',problem=false){
    message.textContent=text;
    message.classList.toggle('problem',problem);
  }
  function page(name,title,kicker){
    version++;
    for(const id of ['Choose','Exchange','Match','Return'])get(id).hidden=id!==name;
    get('Size').hidden=name!=='Choose';
    get('Kicker').textContent=kicker;
    get('Heading').textContent=title;
    incoming.value=outgoing.value='';
    incoming.disabled=submit.disabled=false;
    note();
    if(!visible())box.showModal();
    box.scrollTop=0;
  }
  function show(){
    const seed=document.getElementById('mapSeed');
    frontline.checked=frontlineChosen();
    get('Map').textContent=arenaNames[state.arena]+' · '+seed.value.toUpperCase();
    get('Duel').checked=true;
    page('Choose','Private match','Online multiplayer');
    get(internet.checked?'Internet':'Local').focus();
  }
  function hide(){
    version++;
    incoming.value=outgoing.value='';
    note();
    activeLink=null;
    box.close();
  }
  function cancel(){
    online.cancel();
    document.getElementById('onlinePlay')?.focus();
  }
  function fail(reason){
    page('Return','Match unavailable','Online multiplayer');
    note(reason || 'Connection closed. Create a new invitation to try again.',true);
    get('Return').focus();
  }
  function exchange(title,guide,send,receive,code=''){
    const link=internet.checked?'Internet':'Local network';
    page('Exchange',title,(hosting?'Host':'Guest')+' · '+link);
    get('Guide').textContent=guide;
    get('Send').hidden=!send;
    get('Receive').hidden=!receive;
    get('SendLabel').textContent=send;
    get('ReceiveLabel').textContent=receive;
    outgoing.value=code;
    incoming.placeholder=hosting?'Reply code':'Invitation code';
    submit.textContent=hosting?'Connect':'Create reply';
    if(send)copy.focus();
    else if(receive && !touchMode)incoming.focus();
    else get('Cancel').focus();
  }
  function create(){
    hosting=true;
    mode=box.querySelector('input[name=matchMode]:checked').value;
    online.prepare(0,frontline.checked,mode);
    invite(peerLink,1);
  }
  // Each guest connects directly to the host. The next invitation replaces
  // both previous codes only after the current guest has joined.
  async function invite(link,seat){
    activeLink=link;
    const teams=mode==='teams';
    const title=teams?'Invite '+seat+' of 3':mode==='coop'?'Co-op invite':
      frontline.checked?'Host Frontline':'Host match';
    const player=seat===1?'your teammate':'Player '+(seat+1);
    const guide=teams?
      (seat===1?'Invite your teammate first. You share the south base.':
        'Send this new invite only to '+player+' on the north team.'):
      mode==='coop'?'Invite your teammate to share the south base against Redwing.':
      'Send the code privately. Keep this lobby open for the reply.';
    exchange(title,'Preparing your private invitation…','','');
    const id=version;
    try{
      const code=await link.host(internet.checked);
      if(id!==version)return;
      exchange(title,guide,'1 · Send '+(teams?player+' this invite':'your invite'),'2 · Paste their reply',code);
      note('Invitation valid for 5 minutes.');
    }catch(error){
      if(id!==version)return;
      online.cancel();
      fail(error.message);
    }
  }
  async function connect(){
    const code=incoming.value.trim();
    if(!code){
      note(hosting?'Paste the reply from your friend.':'Paste an invite from the host.',true);
      incoming.focus();
      return;
    }
    const id=version;
    submit.disabled=incoming.disabled=true;
    note(hosting?'Connecting to your friend…':'Preparing your reply…');
    try{
      if(hosting){
        await activeLink.accept(code);
      }else{
        online.prepare(1);
        const reply=await peerLink.join(code,internet.checked);
        if(id!==version)return;
        exchange('Send reply','Send this code privately to the host. Stay here while they connect.',
          'Your reply','',reply);
        note('Waiting for the host…');
      }
    }catch(error){
      if(id!==version)return;
      submit.disabled=incoming.disabled=false;
      note(error.message,true);
      incoming.focus();
      incoming.select();
    }
  }
  async function copyCode(){
    const id=version;
    try{
      await navigator.clipboard.writeText(outgoing.value);
      if(id===version)note(hosting?'Invite copied. Send it to your friend.':'Reply copied. Send it to the host.');
    }catch{
      if(id!==version)return;
      outgoing.focus();
      outgoing.select();
      outgoing.setSelectionRange(0,outgoing.value.length);
      note(touchMode?'Code selected. Touch and hold it, then choose Copy.':'Code selected. Press Ctrl+C or ⌘C to copy.');
    }
  }
  function connected({arena,seed,large},side){
    const size=(large?'Frontline · '+FRONTLINE_LIMIT:'Standard · '+STANDARD_LIMIT)+' per side';
    page('Match',arenaNames[arena],size+' · '+seedCode(seed));
    get('DuelPair').hidden=false;
    get('Roster').hidden=true;
    get('Objective').textContent='Protect your green HQ. Destroy the red HQ to win.';
    const places=['Host · South','Guest · North'];
    get('MySide').textContent='You · '+places[side];
    get('OtherSide').textContent=places[1-side];
    ready(false,false);
    readyButton.focus();
  }
  function roster({arena,seed,large,mode},seat,connectedMask,readyMask){
    const coop=mode==='coop',count=coop?2:4,all=(1<<count)-1;
    const first=get('Match').hidden || get('Roster').hidden;
    if(first){
      const size=large?'Frontline · '+FRONTLINE_LIMIT:'Standard · '+STANDARD_LIMIT;
      page('Match',arenaNames[arena],(coop?'Co-op':'2v2')+' · '+size+' per side · '+seedCode(seed));
      get('DuelPair').hidden=true;
      get('Roster').hidden=false;
      get('Objective').textContent='Share your HQ, ore and squad. Destroy the red HQ to win.';
    }
    const rows=[];
    let joined=0,readyCount=0;
    for(let i=0;i<count;i++){
      const connected=!!(connectedMask & 1<<i);
      const done=connected && !!(readyMask & 1<<i);
      if(connected)joined++;
      if(done)readyCount++;
      const label=(seat===i?'You · ':'')+(i?'Player '+(i+1):'Host');
      const status=done?'Ready':connected?'Joined':'Waiting';
      rows.push('<div data-seat="'+i+'" class="'+(done?'ready':connected?'joined':'pending')+'">'+
        '<span>'+label+'</span><b>'+status+'</b></div>');
    }
    for(const home of [true,false]){
      const north=home===(seat>=2);
      const team=get(home?'Home':'Away');
      const title=(north?'North':'South')+(home?' · Your team':' · Rival team');
      const members=coop && north?'<div class="cpu"><span>Redwing</span><b>AI</b></div>':
        rows.slice(north?2:0,north?4:2).join('');
      team.innerHTML='<h3>'+title+'</h3>'+members;
    }
    const full=(connectedMask & all)===all;
    const local=!!(readyMask & 1<<seat);
    const focus=first || readyButton.disabled;
    readyButton.disabled=!full || local;
    readyButton.textContent=!full?'Waiting for players · '+joined+'/'+count:
      readyCount===count?'Deploying…':local?'Ready · '+readyCount+'/'+count:'Ready';
    if(focus && !readyButton.disabled)readyButton.focus();
  }
  function ready(local,remote){
    get('MyState').textContent=local?'Ready':'Connected';
    get('OtherState').textContent=remote?'Ready':'Connected';
    readyButton.disabled=local;
    readyButton.textContent=local?(remote?'Deploying…':'Waiting for opponent…'):'Ready';
  }

  box.addEventListener('cancel',e=>{e.preventDefault();cancel();});
  // Keep game shortcuts out of pasted codes and preserve native Enter/Space.
  box.addEventListener('keydown',e=>e.stopPropagation());
  get('Cancel').addEventListener('click',cancel);
  get('Return').addEventListener('click',cancel);
  get('Host').addEventListener('click',create);
  get('Join').addEventListener('click',()=>{
    hosting=false;
    exchange('Join match','Paste the invitation from your friend. You’ll get a reply code to send back.',
      '','Invitation from host');
  });
  copy.addEventListener('click',copyCode);
  outgoing.addEventListener('click',()=>outgoing.select());
  submit.addEventListener('click',connect);
  readyButton.addEventListener('click',()=>online.ready());
  return {show,hide,fail,connected,ready,invite,roster,get visible(){return visible();}};
})();
