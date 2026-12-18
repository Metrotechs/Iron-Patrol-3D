'use strict';
// Bump RELEASE on every deployment that changes the game or its assets.
const RELEASE='v39-2';
const scope=self.registration.scope;
const prefix='iron-patrol:'+scope+':';
const snapshot=prefix+RELEASE;
const paths=[
  'index.html','style.css','lobby.css','campaign.css','mission-board.css','film.css','groups.css','tactics.css','air.css','designer.css','team.css','showdown.css','fields.css',
  'fields/depot.webp','fields/yard.webp','fields/random.webp','fields/port.webp','fields/ashfall.webp','fields/arctic.webp','fields/canyon.webp','fields/foundry.webp',
  'manifest.webmanifest','lib/three.min.js',
  'LICENSE','NOTICE.txt',
  'icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png',
  'js/utils.js','js/config.js','js/scene.js','js/volume-light.js','js/textures.js','js/graphics.js',
  'js/battlefield-wear.js','js/scenery.js','js/world.js','js/tanks.js','js/player.js','js/atmosphere.js',
  'js/audio.js','js/music.js','js/soundscape.js','js/jukebox.js','js/bosses.js','js/enemies.js',
  'js/physics.js','js/particles.js','js/trails.js','js/wreckage.js','js/props.js',
  'js/environment.js','js/bullets.js','js/pickups.js','js/input.js','js/camera.js','js/command-camera.js',
  'js/waves.js','js/armory.js','js/recon.js','js/hud.js','js/upgrades.js',
  'js/navigation.js','js/squad.js','js/command-hud.js',
  'js/base-models.js','js/rival-art.js','js/builders.js','js/strategy.js','js/blueprints.js','js/industry.js','js/battlefield-opening.js','js/design-art.js','js/designer.js','js/rival.js','js/workshop.js','js/base-ui.js','js/fleet.js','js/flow.js','js/performance.js',
  'js/install.js','js/peer-link.js','js/duel-sim.js','js/duel-view.js','js/lobby.js','js/room-links.js','js/team-ai.js','js/online.js','js/team-hud.js',
  'js/relay-art.js','js/dawn-art.js','js/iron-dawn.js','js/mission-film.js','js/mission-board.js','js/campaign.js',
  'js/skyline.js','js/yard-light.js','js/field-lighting.js','js/gpu-finish.js','js/gpu-fx.js','js/battle-wear.js','js/impacts.js','js/roads.js','js/meadow.js','js/landscape.js','js/outskirts.js','js/freight.js','js/surface-light.js','js/optics.js',
  'js/demolition.js','js/ordnance.js','js/tracers.js','js/thermal.js','js/showdown.js','js/battlefields.js','js/field-effects.js','js/landmarks.js','js/field-picker.js','js/fronts.js','js/front-art.js','js/tactics.js','js/battle-ai.js','js/air-art.js','js/air.js','js/air-ui.js','js/main.js'
];
const assets=new Set(paths.map(path=>new URL(path,scope).href));

self.addEventListener('install',event=>{
  // addAll commits the entire snapshot atomically. A missing file leaves
  // the previous release intact. No forced takeover during a live run.
  const requests=Array.from(assets,url=>new Request(url,{cache:'reload',redirect:'error'}));
  event.waitUntil(caches.open(snapshot).then(cache=>cache.addAll(requests)));
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith(prefix) && key!==snapshot)
    .map(key=>caches.delete(key))))
    .then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(request.mode==='navigate'){
    url.search='';
    url.hash='';
    if(url.href===scope)url.pathname+='index.html';
  }
  if(!assets.has(url.href))return;
  event.respondWith(caches.match(url.href,{cacheName:snapshot})
    .then(hit=>hit || fetch(request)));
});
