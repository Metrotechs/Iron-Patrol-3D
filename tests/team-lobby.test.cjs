'use strict';
const {test,assert,game}=require('./browser.cjs');

// Drive the real dialog without opening a network connection. Each fake link
// accepts only its own reply, so a stale invitation cannot pass the next step.
async function open(t,width=1280,height=720){
  const p=await game(t,width,height,height<500);
  await p.evaluate(()=>{
    window.calls=[];
    online.prepare=(...args)=>calls.push(args);
    online.ready=()=>calls.push('ready');
    window.linkFor=seat=>({
      host:async internet=>{calls.push([seat,internet]);return 'invite'+seat;},
      accept:async code=>{
        if(code!=='reply'+seat)throw Error('Wrong invitation');
        calls.push([seat,code]);
      }
    });
    Object.assign(peerLink,linkFor(1));
    peerLink.join=async code=>'reply-to-'+code;
    window.room={arena:'yard',seed:42,large:true,mode:'teams'};
  });
  await p.click('#onlinePlay');
  return p;
}

test('Host exchanges a unique invitation per seat, rejects old replies and clears all codes',async t=>{
  const p=await open(t);
  assert.equal(await p.isChecked('#netDuel'),true);
  await p.click('label[for=netTeams]');
  await p.click('label[for=netLocal]');
  await p.check('#duelFrontline');
  await p.click('#netHost');
  for(const n of [1,2,3]){
    if(n!==1)await p.evaluate(i=>lobby.invite(linkFor(i),i),n);
    assert.equal(await p.textContent('#netHeading'),'Invite '+n+' of 3');
    assert.equal(await p.inputValue('#netOut'),'invite'+n);
    assert.equal(await p.inputValue('#netIn'),'');
    if(n===2){
      await p.fill('#netIn','reply1');
      await p.click('#netSubmit');
      assert.equal(await p.textContent('#netMessage'),'Wrong invitation');
      assert.ok(await p.isEnabled('#netSubmit'));
    }
    await p.fill('#netIn','reply'+n);
    await p.click('#netSubmit');
  }
  await p.evaluate(()=>lobby.roster(room,0,15,6));
  assert.equal(await p.inputValue('#netOut'),'');
  assert.equal(await p.inputValue('#netIn'),'');
  assert.ok(await p.isEnabled('#netReady'));
  await p.click('#netReady');
  assert.deepEqual(await p.evaluate(()=>calls),[[0,true,'teams'],[1,false],[1,'reply1'],
    [2,false],[2,'reply2'],[3,false],[3,'reply3'],'ready']);
});

test('A 2v2 guest sees their own team first, then Ready unlocks when all four join',async t=>{
  const p=await open(t,568,320);
  await p.tap('#netJoin');
  await p.fill('#netIn','example');
  await p.tap('#netSubmit');
  assert.equal(await p.inputValue('#netOut'),'reply-to-example');
  await p.evaluate(()=>lobby.roster(room,2,7,1));
  assert.equal(await p.inputValue('#netOut'),'');
  assert.match(await p.textContent('#netHome h3'),/North/);
  assert.match(await p.textContent('#netHome [data-seat="2"]'),/You/);
  assert.match(await p.textContent('#netHome [data-seat="3"]'),/Waiting/);
  assert.match(await p.textContent('#netAway [data-seat="0"]'),/Ready/);
  assert.equal(await p.isDisabled('#netReady'),true);
  await p.evaluate(()=>lobby.roster(room,2,15,3));
  await p.tap('#netReady');
  assert.deepEqual(await p.evaluate(()=>calls),[[1],'ready']);
  await p.evaluate(()=>lobby.roster(room,2,15,7));
  assert.equal(await p.isDisabled('#netReady'),true);
  assert.match(await p.textContent('#netReady'),/3\/4/);
  await p.evaluate(()=>lobby.roster(room,2,15,15));
  assert.match(await p.textContent('#netReady'),/Deploying/);
});

test('Co-op shows two allies and Redwing. Closing mid-invite cannot reopen an old exchange',async t=>{
  const p=await open(t,844,390);
  await p.tap('label[for=netCoop]');
  await p.tap('#netHost');
  assert.deepEqual(await p.evaluate(()=>calls),[[0,false,'coop'],[1,true]]);
  await p.evaluate(()=>lobby.roster({...room,mode:'coop'},0,3,2));
  assert.equal(await p.locator('#netHome [data-seat]').count(),2);
  assert.match(await p.textContent('#netAway .cpu'),/Redwing/);
  assert.equal(await p.isEnabled('#netReady'),true);
  await p.tap('#netCancel');
  await p.tap('#onlinePlay');
  assert.equal(await p.isChecked('#netDuel'),true);
  await p.evaluate(()=>{peerLink.host=()=>new Promise(resolve=>{window.finishInvite=resolve;});});
  await p.tap('#netHost');
  await p.tap('#netCancel');
  await p.evaluate(()=>finishInvite('expired'));
  assert.equal(await p.isVisible('#lobby'),false);
  assert.equal(await p.inputValue('#netOut'),'');
  await p.tap('#onlinePlay');
  await p.evaluate(()=>lobby.connected(room,1));
  assert.equal(await p.isVisible('#netRoster'),false);
  assert.match(await p.textContent('#netOtherSide'),/Host/);
});

test('Lobby pages fit desktop and landscape layouts with safe areas and accessible touch targets',async t=>{
  const p=await open(t,844,390);
  const sizes=[[568,320,0,0],[568,320,28,12],[640,360,0,0],[667,375,20,12],[720,320,30,10],
    [740,360,40,15],[812,375,44,21],[844,390,47,21],[896,414,48,21],[932,430,59,21],
    [960,540,0,0],[1024,768,0,0],[1180,820,0,0],[1280,720,0,0]];
  for(const [width,height,side,bottom] of sizes){
    await p.setViewportSize({width,height});
    const issues=await p.evaluate(async([side,bottom])=>{
      for(const [k,v] of [['l',side],['r',side],['b',bottom]])document.body.style.setProperty('--safe-'+k,v+'px');
      const d=document.getElementById('lobby'),errors=[];
      const check=name=>{
        if(d.scrollHeight>d.clientHeight+1 || d.scrollWidth>d.clientWidth+1)errors.push(name+' scroll');
        for(const b of d.querySelectorAll('button,fieldset label,#netSize,textarea')){
          const r=b.getBoundingClientRect();
          if(!r.width || !r.height)continue;
          if(r.width<44 || r.height<44 || r.top<0 || r.bottom>innerHeight-bottom || r.left<side ||
            r.right>innerWidth-side || (b.tagName!=='TEXTAREA' && b.scrollWidth>b.clientWidth+1))
            errors.push(name+' '+(b.id || b.htmlFor));
        }
      };
      for(const mode of ['teams','coop','duel']){
        lobby.show();
        d.querySelector('[value='+mode+']').click();
        check(mode);
        d.querySelector('#netHost').click();
        await Promise.resolve();
        check(mode+' invite');
        if(mode==='duel')lobby.connected(room,1);
        else lobby.roster({...room,mode},1,3,0);
        check(mode+' roster');
      }
      return errors;
    },[side,bottom]);
    assert.deepEqual(issues,[],width+'×'+height+' · '+issues.join(', '));
  }
});
