'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const mount='/Iron-Patrol-3D/';

test('a nested installation updates between runs and can launch offline',async t=>{
  const files=new Set(['index.html','style.css','lobby.css','campaign.css','mission-board.css','film.css','groups.css','tactics.css','air.css','designer.css','team.css','showdown.css','fields.css',
    'fields/depot.webp','fields/yard.webp','fields/random.webp','fields/port.webp','fields/ashfall.webp','fields/arctic.webp','fields/canyon.webp','fields/foundry.webp',
    'sw.js','manifest.webmanifest','lib/three.min.js',
    'LICENSE','NOTICE.txt',
    'icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png',
    ...fs.readdirSync(path.join(root,'js')).filter(f=>f.endsWith('.js')).map(f=>'js/'+f)]);
  const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html',
    '.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json',
    '.txt':'text/plain','':'application/octet-stream'};
  let release=1;
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/'){
      res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Other app</title>');
      return;
    }
    const file=url.pathname.slice(mount.length) || 'index.html';
    if(!url.pathname.startsWith(mount) || !files.has(file)){
      res.writeHead(url.pathname==='/favicon.ico'?204:404).end();
      return;
    }
    let data=fs.readFileSync(path.join(root,file));
    // The two versions must never appear together on the same page.
    if(file==='sw.js')data=data.toString().replace(/const RELEASE='[^']+';/,"const RELEASE='test-"+release+"';");
    if(file==='index.html')data=data.toString().replace('<body>','<body data-build="'+release+'">');
    if(file==='js/config.js')data=data.toString()+'\nwindow.testBuild='+release+';';
    res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'}).end(data);
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.close();server.closeAllConnections();});
  const origin='http://127.0.0.1:'+server.address().port;
  const url=origin+mount;
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',
    args:['--mute-audio','--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  context.setDefaultTimeout(20000);
  const errors=[];
  context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
  const other=await context.newPage();
  await other.goto(origin);
  const sibling='iron-patrol:'+origin+'/another-game/:v1';
  await other.evaluate(key=>caches.open(key).then(()=>{}),sibling);

  const first=await context.newPage();
  await first.goto(url);
  await first.getByText('Offline ready',{exact:true}).waitFor({state:'attached'});
  const initial=await first.evaluate(async()=>{
    const registration=await navigator.serviceWorker.ready;
    const manifest=await (await fetch(document.querySelector('link[rel=manifest]').href)).json();
    const names=await caches.keys();
    const key=names.find(name=>name.includes(registration.scope));
    const cache=await caches.open(key);
    const paths=(await cache.keys()).map(request=>new URL(request.url).pathname);
    return {scope:registration.scope,start:new URL(manifest.start_url,location.href).href,
      display:manifest.display,orientation:manifest.orientation,paths};
  });
  assert.equal(initial.scope,url);
  assert.equal(initial.start,url);
  assert.equal(initial.display,'standalone');
  assert.equal(initial.orientation,'landscape');
  assert.deepEqual(initial.paths.sort(),[...files].filter(file=>file!=='sw.js').map(file=>mount+file).sort());
  // A real native prompt depends on browser engagement. Exercise the handoff
  // without installing software on the test machine.
  await first.evaluate(()=>{
    const event=new Event('beforeinstallprompt',{cancelable:true});
    event.prompt=async()=>{window.prompted=true;};
    dispatchEvent(event);
  });
  await first.tap('#installGame');
  assert.equal(await first.evaluate(()=>window.prompted),true);
  assert.equal(await first.isVisible('#installGame'),false);
  await first.tap('#btnStart');
  await first.waitForFunction(()=>state.mode==='play');
  await first.evaluate(()=>{waveDelayT=999;});
  release=2;
  // Changing the worker URL triggers an immediate update without waiting for
  // the browser's periodic check. The registration scope stays the same.
  await first.evaluate(()=>navigator.serviceWorker.register('./sw.js?build=2').then(()=>{}));
  await first.getByText('Update on next launch',{exact:true}).waitFor({state:'attached'});
  assert.deepEqual(await first.evaluate(()=>[state.mode,document.body.dataset.build,window.testBuild]),['play','1',1]);
  const activeScript=await first.evaluate(async()=>{const r=await fetch('js/config.js');return r.text();});
  assert.match(activeScript,/window.testBuild=1/);
  await first.close();
  await other.evaluate(async url=>{
    const r=await navigator.serviceWorker.getRegistration(url);
    const next=r.waiting || r.active;
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Worker failed to activate')),15000);
      function check(){
        if(next.state==='activated' && next.scriptURL.endsWith('?build=2')){
          clearTimeout(timer);resolve();
        }
      }
      next.addEventListener('statechange',check);
      check();
    });
  },url);
  const remaining=await other.evaluate(async()=>[await caches.keys(),!!navigator.serviceWorker.controller]);
  assert.equal(remaining[0].includes(sibling),true);
  assert.equal(remaining[0].filter(key=>key.includes(url)).length,1);
  assert.equal(remaining[1],false);

  await context.setOffline(true);
  const offline=await context.newPage();
  await offline.goto(url+'?launch=offline');
  await offline.waitForFunction(()=>window.__api);
  await offline.getByText('Offline ready',{exact:true}).waitFor({state:'attached'});
  assert.deepEqual(await offline.evaluate(()=>[
    document.body.dataset.build,window.testBuild,!!navigator.serviceWorker.controller,window.__errors
  ]),['2',2,true,[]]);
  const notices=await offline.evaluate(async()=>{
    const files={};
    for(const link of document.querySelectorAll('link[rel="license"]')){
      const response=await fetch(link.href);
      files[link.getAttribute('href')]=await response.text();
    }
    return files;
  });
  for(const file of ['LICENSE','NOTICE.txt']){
    assert.equal(notices[file],fs.readFileSync(path.join(root,file),'utf8'));
  }
  await offline.tap('#btnStart');
  await offline.locator('#battlefieldOpening').waitFor();
  assert.equal(await offline.locator('#openingTitle').textContent(),'Depot 07');
  await offline.tap('#skipOpening');
  await offline.waitForFunction(()=>state.mode==='play' && enemies.length>0);
  await offline.evaluate(()=>{
    startGame();waveDelayT=0;startWave(9);
    state.spawnQueue=0;state.waveClearTimer=.01;updateWaves(.02);
  });
  await offline.tap('[data-perk="guard"]');
  await offline.waitForFunction(()=>state.wave===10 && enemies.some(e=>e.boss?.id==='switchback'));
  assert.deepEqual(await offline.evaluate(()=>[perkLevels.guard,eliteName.textContent,window.__errors]),[1,'SWITCHBACK',[]]);
  assert.equal(await offline.isVisible('#showdown'),true);
  await offline.tap('#skipBoss');
  await offline.tap('#touchPause');
  assert.equal(await offline.isVisible('#resume'),true);
  await offline.evaluate(()=>returnToMenu());
  await offline.tap('input[value=commander]+span');
  await offline.tap('#btnStart');
  await offline.waitForFunction(()=>state.mode==='play' && squad.command && squad.units.length===3);
  await offline.tap('#squadRoster button:nth-child(2)');
  await offline.tap('#commandSwitch');
  assert.deepEqual(await offline.evaluate(()=>[squad.command,player.id,window.__errors]),[false,2,[]]);
  await offline.tap('#commandSwitch');
  assert.equal(await offline.isVisible('#commandAll'),true);
  await offline.tap('#commandAll');
  await offline.tap('#commandFormation');
  assert.deepEqual(await offline.evaluate(()=>{
    const moved=orderSquad(0,-65);
    return [ARENA,squad.formation,moved,squad.units.every(u=>u.order?.route.length),
      !!scene.getObjectByName('Exploration'),window.__errors];
  }),[82,'column',true,true,true,[]]);
  await offline.evaluate(()=>returnToMenu());
  await offline.tap('input[value=strategy]+span');
  await offline.tap('#btnStart');
  await offline.tap('#openBuild');
  await offline.tap('#placeSite');
  await offline.waitForFunction(()=>strategy.buildings.length===2);
  assert.deepEqual(await offline.evaluate(()=>[
    strategy.hq.alive,strategy.buildings[1].type,builders.units.length,window.__errors
  ]),[true,'extractor',2,[]]);
  await offline.evaluate(()=>{
    state.seed=42;
    startGame();
    waveDelayT=999;
    strategy.work(strategy.place('factory',20,0),10);
    updateHUD();
  });
  await offline.tap('#showFactory');
  await offline.tap('[data-project=patrol]');
  assert.deepEqual(await offline.evaluate(()=>{
    industry.tick(strategy.buildings[1],9);
    return [industry.living(),industry.reserved(),window.__errors];
  }),[4,0,[]]);
  await offline.tap('#workSwitch');
  await offline.tap('[data-drive=sprint]');
  await offline.tap('[data-kit=beacon]');
  await offline.tap('#saveDesign');
  assert.deepEqual(await offline.evaluate(()=>[
    readSave('blueprints').patrol,document.getElementById('designHP').textContent,
    document.getElementById('designSight').textContent,renderer.getContext().getError(),window.__errors
  ]),['bp011','85','36',0,[]]);
  await offline.evaluate(()=>returnToMenu());
  await offline.tap('input[value=skirmish]+span');
  await offline.tap('#btnStart');
  await offline.tap('#findRival');
  await offline.waitForFunction(()=>Math.abs(camTarget.z-rival.hq.z-6)<.2);
  assert.deepEqual(await offline.evaluate(()=>[
    rival.active,rival.hq.known,orderAssault(rival.hq),squad.units.every(u=>u.assault===rival.hq),
    waveDelayT,state.spawnQueue,window.__errors
  ]),[true,true,true,true,0,0,[]]);
  await offline.evaluate(()=>returnToMenu());
  await offline.tap('#frontline');
  await offline.tap('#btnStart');
  await offline.tap('#showGroups');
  await offline.tap('#group1');
  assert.deepEqual(await offline.evaluate(()=>[
    state.large,ARENA,SQUAD_LIMIT,industry.living(),document.querySelector('#group1 span').textContent,
    !!scene.getObjectByName('Distant vehicles'),window.__errors
  ]),[true,112,24,6,'×6',true,[]]);
  await offline.evaluate(()=>returnToMenu());
  await offline.tap('#allFields');
  await offline.waitForFunction(()=>document.querySelectorAll('#fieldGrid img').length===8 &&
    [...document.querySelectorAll('#fieldGrid img')].every(image=>image.naturalWidth>0));
  await offline.tap('[data-field=port]');
  await offline.tap('#btnStart');
  await offline.waitForFunction(()=>state.mode==='play' && state.time>0);
  assert.deepEqual(await offline.evaluate(()=>[state.arena,graphics.weather,ARENA,
    !!scene.getObjectByName('Blackwater tide'),renderer.getContext().getError()]),['port','rain',112,true,0]);
  await offline.evaluate(()=>returnToMenu());
  await offline.tap('#campaignPlay');
  await offline.tap('#launchMission');
  await offline.waitForFunction(()=>missionFilm.active);
  await offline.tap('#skipFilm');
  await offline.tap('#missionTarget');
  await offline.waitForFunction(()=>Math.abs(camTarget.x+20)<.3 && Math.abs(camTarget.z+32)<.3);
  assert.deepEqual(await offline.evaluate(()=>[state.mode,campaign.index,campaign.relays.length,window.__errors]),
    ['play',0,2,[]]);
  assert.deepEqual(errors,[]);
});
