'use strict';
// Two people exchange one offer and one answer. Only data-channel fields
// travel in a code. No remote SDP, server URLs, audio or video are accepted.
function createPeerLink(){
  const MAX_CODE=4096,MAX_MESSAGE=48*1024,MAX_BUFFER=256*1024;
  const bytes=new TextEncoder();
  const api={host,join,accept,send,close,onOpen:null,onMessage:null,onClose:null,
    get open(){return session?.channel.readyState==='open';}};
  let session=null;
  const encode=s=>btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const decode=s=>atob(s.replaceAll('-','+').replaceAll('_','/'));
  const invalid='Invalid match code. Copy the entire code and try again.';
  function check(ok,message=invalid){
    if(!ok)throw new Error(message);
  }
  function address(ip,internet){
    if(typeof ip!=='string')return false;
    if(/^[a-z0-9-]{1,63}\.local$/i.test(ip))return true;
    if(/^[0-9a-f:]{3,39}$/i.test(ip) && ip.includes(':')){
      try{
        const v6=new URL('https://['+ip+']/').hostname;
        return internet && !/^\[(::|ff)/.test(v6) || /^\[(f[cd]|fe[89ab])/.test(v6);
      }catch{return false;}
    }
    if(!/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(ip))return false;
    const parts=ip.split('.').map(Number),[a,b]=parts;
    if(parts.some(n=>n>255) || parts.join('.')!==ip || !a || a===127 || a>=224)return false;
    return internet || a===10 || (a===172 && b>=16 && b<=31) || (a===192 && b===168) ||
      (a===169 && b===254) || (a===100 && b>=64 && b<=127);
  }
  function candidate(c,internet){
    if(!Array.isArray(c) || c.length!==5)return false;
    const [foundation,rank,ip,port,kind]=c;
    return typeof foundation==='string' && /^[a-z0-9+/]{1,32}$/i.test(foundation) &&
      Number.isInteger(rank) && rank>0 && rank<=0xffffffff && address(ip,internet) &&
      Number.isInteger(port) && port>=1024 && port<=65535 &&
      (kind==='host' || (internet && kind==='srflx'));
  }
  function pack(link){
    const {sdp,type}=link.pc.localDescription;
    const lines=sdp.split(/\r?\n/);
    const value=key=>lines.find(line=>line.startsWith(key))?.slice(key.length);
    const contacts=[];
    for(const line of lines){
      if(!line.startsWith('a=candidate:'))continue;
      const [id,component,transport,rank,ip,port,,kind]=line.slice(12).split(' ');
      const route=[id,+rank,ip,+port,kind];
      if(component==='1' && transport.toLowerCase()==='udp' && candidate(route,link.internet))contacts.push(route);
    }
    check(contacts.length,'No connection addresses found. Try another network or browser.');
    const fingerprint=value('a=fingerprint:sha-256 ')?.replaceAll(':','');
    const data=[link.id,link.internet,value('a=ice-ufrag:'),value('a=ice-pwd:'),fingerprint,
      value('a=setup:'),contacts.slice(0,16)];
    const code=(type==='offer'?'IP15H.':'IP15J.')+encode(JSON.stringify(data));
    unpack(code,type,link.internet);
    return code;
  }
  function unpack(raw,type,internet){
    const offer=type==='offer';
    check(typeof raw==='string' && raw.length<=MAX_CODE);
    const code=raw.replace(/\s/g,'');
    check(code.startsWith(offer?'IP15H.':'IP15J.'),offer?'Paste the invitation from the host.':'Paste the reply from the joining player.');
    check(/^IP15[HJ]\.[a-zA-Z0-9_-]+$/.test(code));
    let data;
    try{data=JSON.parse(decode(code.slice(6)));}catch{throw new Error(invalid);}
    check(Array.isArray(data) && data.length===7);
    const [id,mode,ufrag,pwd,hash,setup,routes]=data;
    check(typeof mode==='boolean' && mode===internet,'Both players must select the same network option.');
    check([id,ufrag,pwd,hash,setup].every(v=>typeof v==='string') && /^[\w-]{16}$/.test(id) &&
      /^[a-z0-9+/]{4,256}$/i.test(ufrag) && /^[a-z0-9+/]{22,256}$/i.test(pwd) &&
      /^[0-9a-f]{64}$/i.test(hash) && (offer?setup==='actpass':['active','passive'].includes(setup)) &&
      Array.isArray(routes) && routes.length>0 && routes.length<=16 && routes.every(c=>candidate(c,mode)));
    const lines=['v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
      'a=ice-ufrag:'+ufrag,'a=ice-pwd:'+pwd,'a=ice-options:trickle',
      'a=fingerprint:sha-256 '+hash.match(/../g).join(':'),
      'a=setup:'+setup,'a=mid:0','a=sctp-port:5000','a=max-message-size:65536'];
    for(const [name,rank,ip,port,kind] of routes){
      lines.push('a=candidate:'+name+' 1 udp '+rank+' '+ip+' '+port+' typ '+kind+
        (kind==='srflx'?' raddr 0.0.0.0 rport 0':''));
    }
    return {id,description:{type,sdp:lines.join('\r\n')+'\r\n'}};
  }
  function end(link,reason){
    if(!link || link!==session)return;
    session=null;
    clearTimeout(link.deadline);
    clearTimeout(link.disconnect);
    link.finishGather?.();
    link.channel.close();
    link.pc.close();
    if(reason)api.onClose?.(reason);
  }
  function close(){end(session);}
  function timeout(link,ms,reason){
    clearTimeout(link.deadline);
    link.deadline=setTimeout(()=>end(link,reason),ms);
  }
  function isMessage(value){return value && typeof value==='object' && !Array.isArray(value);}
  function send(payload){
    const dc=session?.channel;
    if(!api.open || dc.bufferedAmount>=MAX_BUFFER || !isMessage(payload))return false;
    try{
      const data=JSON.stringify(payload);
      if(!data || data[0]!=='{' || data.length>MAX_MESSAGE || bytes.encode(data).length>MAX_MESSAGE)return false;
      dc.send(data);
      return true;
    }catch{return false;}
  }
  function receive(link,data){
    if(link!==session)return;
    let message=null;
    if(typeof data==='string' && data.length<=MAX_MESSAGE && bytes.encode(data).length<=MAX_MESSAGE){
      try{message=JSON.parse(data);}catch{/* Malformed packets end the connection below. */}
    }
    if(!isMessage(message))return end(link,'Invalid match data received.');
    api.onMessage?.(message);
  }
  function begin(id,internet){
    close();
    check(typeof RTCPeerConnection==='function','This browser does not support direct matches.');
    let pc,channel;
    try{
      pc=new RTCPeerConnection({iceServers:internet?[{urls:'stun:stun.l.google.com:19302'}]:[]});
      channel=pc.createDataChannel('iron-patrol',{negotiated:true,id:0,ordered:true});
    }catch{
      pc?.close();
      throw new Error('Direct connections are unavailable in this browser.');
    }
    const link=session={id,internet,pc,channel};
    timeout(link,300000,'The match code expired. Create a new invitation.');
    channel.onopen=()=>{
      if(link!==session)return;
      clearTimeout(link.deadline);
      api.onOpen?.();
    };
    channel.onmessage=e=>receive(link,e.data);
    channel.onclose=()=>end(link,'The other player disconnected.');
    channel.onerror=()=>end(link,'The connection was lost.');
    pc.ondatachannel=e=>e.channel.close();
    pc.onconnectionstatechange=()=>{
      clearTimeout(link.disconnect);
      if(link!==session)return;
      if(pc.connectionState==='disconnected'){
        link.disconnect=setTimeout(()=>end(link,'The connection was interrupted.'),8000);
      }else if(['failed','closed'].includes(pc.connectionState)){
        end(link,'Direct connection failed. Try a new code or another network.');
      }
    };
    return link;
  }
  function gather(link){
    const pc=link.pc;
    return new Promise(resolve=>{
      const timer=setTimeout(done,8000);
      function done(){
        clearTimeout(timer);
        pc.onicegatheringstatechange=null;
        link.finishGather=null;
        resolve();
      }
      link.finishGather=done;
      pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')done();};
      if(pc.iceGatheringState==='complete' || session!==link)done();
    });
  }
  function current(link){
    check(link===session,'Match setup was canceled.');
  }
  async function setup(link,offer){
    try{
      if(offer)await link.pc.setRemoteDescription(offer);
      current(link);
      const local=offer?await link.pc.createAnswer():await link.pc.createOffer();
      await link.pc.setLocalDescription(local);
      await gather(link);
    }catch{
      current(link);
      end(link);
      throw new Error('Could not set up this match. Try a new invitation.');
    }
    current(link);
    try{return pack(link);}catch(error){end(link);throw error;}
  }
  async function host(internet=false){
    const id=encode(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12))));
    return setup(begin(id,internet===true));
  }
  async function join(invite,internet=false){
    const offer=unpack(invite,'offer',internet===true);
    return setup(begin(offer.id,internet===true),offer.description);
  }
  async function accept(reply){
    const link=session;
    check(link && link.pc.signalingState==='have-local-offer','Create an invitation first.');
    const answer=unpack(reply,'answer',link.internet);
    check(link.id===answer.id,'This reply belongs to another invitation.');
    try{await link.pc.setRemoteDescription(answer.description);}
    catch{throw new Error('Could not accept this reply. Check the code.');}
    current(link);
    if(!api.open)timeout(link,30000,'The connection timed out. Try a new code or another network.');
  }
  return api;
}
// The guest and the first invitation use the original channel. Additional
// host seats get isolated offer, answer, connection and timeout state.
const peerLink=createPeerLink();
