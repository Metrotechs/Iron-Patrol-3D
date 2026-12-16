'use strict';
// A guest has one channel to the host. Only the host has several channels.
// Seat numbers are local routing keys and never come from a guest's orders.
function createRoomLinks(opened,receive,lost){
  const peers=new Map();
  let timer=null;
  function reset(){
    clearInterval(timer);
    timer=null;
    for(const {link} of peers.values())link.close();
    peers.clear();
  }
  function send(id,packet){
    if(peers.get(id)?.link.send(packet))return true;
    lost('The connection was interrupted.');
    return false;
  }
  function check(){
    const now=performance.now();
    for(const p of peers.values()){
      if(!p.opened)continue; // Pending invitations have their own deadline.
      if(!p.joined && now-p.opened>30000)return lost('Match setup timed out.');
      if(now-p.last>20000)return lost('A player stopped responding.');
      if(!send(p.id,{type:'ping',at:now}))return;
    }
  }
  function attach(id,link){
    const p={id,link,opened:null,joined:false,last:0,ping:null};
    peers.set(id,p);
    link.onOpen=()=>{
      if(peers.get(id)!==p)return;
      p.opened=p.last=performance.now();
      if(!timer)timer=setInterval(check,1500);
      opened(id);
    };
    link.onClose=reason=>{
      if(peers.get(id)===p)lost(reason);
    };
    link.onMessage=packet=>{
      if(peers.get(id)!==p)return;
      p.last=performance.now();
      if(packet.type==='ping' && Number.isFinite(packet.at))return send(id,{type:'pong',at:packet.at});
      if(packet.type==='pong' && Number.isFinite(packet.at)){
        p.ping=clamp(Math.round(p.last-packet.at),0,9999);
        return;
      }
      try{receive(id,packet);}
      catch{lost('Unable to synchronize this match.');}
    };
    return link;
  }
  function joined(id){peers.get(id).joined=true;}
  function ping(){
    let result=null;
    for(const p of peers.values())if(p.ping!==null)result=Math.max(result,p.ping);
    return result;
  }
  return {reset,attach,joined,send,ping};
}
