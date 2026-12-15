'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');

let first,second;
before(async()=>{
  const channel=process.env.BROWSER_CHANNEL || 'chrome';
  const launch=channel=>chromium.launch({channel,args:['--mute-audio']});
  first=await launch(channel);
  second=process.env.PEER_BROWSER?await launch(process.env.PEER_BROWSER):first;
});
after(async()=>{
  if(second!==first)await second?.close();
  await first?.close();
});

async function client(t,browser){
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);});
  await page.evaluate(()=>{
    // Verify that local mode does not contact a STUN or relay server.
    const Native=RTCPeerConnection;
    window.RTCPeerConnection=class extends Native{
      constructor(config){
        super(config);
        if(config.iceServers.length)throw new Error('Unexpected network service');
      }
      createDataChannel(...args){
        window.testChannel=super.createDataChannel(...args);
        return window.testChannel;
      }
    };
  });
  await page.addScriptTag({path:path.resolve(__dirname,'../js/peer-link.js')});
  await page.evaluate(()=>{
    window.received=[];
    window.closedLinks=0;
    window.openedLinks=0;
    peerLink.onMessage=payload=>received.push(payload);
    peerLink.onClose=()=>closedLinks++;
    peerLink.onOpen=()=>openedLinks++;
  });
  return page;
}

test('Only a complete reply for the current invitation and connection mode is accepted',async t=>{
  const a=await client(t,first),b=await client(t,second);
  const invite=await a.evaluate(()=>peerLink.host(false));
  assert.ok(invite.length<=4096 && /^[\w.-]+$/.test(invite));
  const rejected=await b.evaluate(async code=>{
    const results=[];
    for(const input of [null,{},'x'.repeat(5000),'IP15H.bad!',code.slice(0,-8),code+'\n<script>']){
      try{await peerLink.join(input,false);results.push(false);}
      catch(error){results.push(error.message.length<120 && !error.message.includes('script'));}
    }
    // Candidate text must never introduce a URL, another SDP line or an extra media track.
    const decode=s=>JSON.parse(atob(s.slice(6).replaceAll('-','+').replaceAll('_','/')));
    const encode=data=>'IP15H.'+btoa(JSON.stringify(data)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    for(const bad of ['https://example.invalid','invalid.local\r\nm=audio','127.0.0.1','255.255.255.255']){
      const data=decode(code);
      data[6][0][2]=bad;
      try{await peerLink.join(encode(data),false);results.push(false);}
      catch{results.push(true);}
    }
    try{await peerLink.join(code,true);results.push(false);}
    catch(e){results.push(/same network option/.test(e.message));}
    return [results.length,results.every(Boolean),!window.testChannel];
  },invite);
  assert.deepEqual(rejected,[11,true,true]);
  const answer=await b.evaluate(code=>peerLink.join(code,false),invite);
  const stale=await a.evaluate(async code=>{
    peerLink.close();
    await peerLink.host(false);
    try{await peerLink.accept(code);return false;}
    catch(e){return /another invitation/.test(e.message);}
    finally{peerLink.close();}
  },answer);
  assert.equal(stale,true);
});

test('Two browser profiles exchange ordered match data locally, stop on invalid packets and reconnect',async t=>{
  const host=await client(t,first),guest=await client(t,second);
  const pair=[host,guest];
  for(let round=1;round<=2;round++){
    const offer=await host.evaluate(()=>peerLink.host(false));
    const answer=await guest.evaluate(code=>peerLink.join(code.slice(0,40)+'\n'+code.slice(40),false),offer);
    assert.ok(answer.length<=4096 && /^[\w.-]+$/.test(answer));
    assert.equal(await host.evaluate(()=>peerLink.send({early:true})),false);
    await host.evaluate(code=>peerLink.accept(code),answer);
    await Promise.all(pair.map(p=>p.waitForFunction(n=>peerLink.open && openedLinks===n,round,{timeout:18000})));
    assert.deepEqual(await host.evaluate(()=>[
      peerLink.send({payload:'x'.repeat(50000)}),
      peerLink.send({payload:'é'.repeat(30000)}),
      peerLink.send(null),
      peerLink.send({payload:'x'.repeat(15000)}),
      peerLink.send({sequence:2})
    ]),[false,false,false,true,true]);
    assert.equal(await guest.evaluate(()=>peerLink.send({order:'move'})),true);
    await guest.waitForFunction(n=>received.length===2*n,round);
    await host.waitForFunction(n=>received.length===n,round);
    assert.deepEqual(await guest.evaluate(()=>[received.at(-2).payload.length,received.at(-1).sequence]),[15000,2]);
    assert.equal(await host.evaluate(()=>received.at(-1).order),'move');
    if(round===1){
      await host.evaluate(()=>peerLink.close());
      assert.equal(await host.evaluate(()=>closedLinks),0);
    }else{
      await host.evaluate(()=>testChannel.send('{bad'));
    }
    await guest.waitForFunction(n=>closedLinks===n && !peerLink.open,round);
    assert.equal(await guest.evaluate(()=>peerLink.send({late:true})),false);
    await host.waitForFunction(()=>!peerLink.open);
  }
});
