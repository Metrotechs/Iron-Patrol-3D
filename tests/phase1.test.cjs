'use strict';
const {test, assert, game} = require('./browser.cjs');

test('keyboard deployment, mute, pause, independent inputs, focus loss and redeploy', async t => {
  const p = await game(t);
  assert.equal(await p.locator('#menu #over').count(), 0);
  assert.equal(await p.locator('#topleft').isVisible(), false);
  await p.locator('#btnStart').focus();
  await p.keyboard.down('m');
  await p.keyboard.down('m'); // repeat
  await p.keyboard.up('m');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => state.mode === 'play');
  assert.deepEqual(await p.evaluate(() => [AU.muted, AU.master.gain.value, MUS.running]), [true, 0, true]);
  assert.equal(await p.locator('#loadout').innerText(), 'LOADOUT MAIN GUN');
  await p.keyboard.press('m');
  assert.equal(await p.evaluate(() => AU.master.gain.value), 0.5);
  await p.keyboard.down('w');
  await p.mouse.move(930, 400);
  await p.mouse.down();
  await p.waitForFunction(() => player.pos.length() > 0.2 && bullets.length > 0);
  await p.keyboard.press('Space');
  assert.equal(await p.evaluate(() => firing), true);
  await p.keyboard.down('p');
  await p.keyboard.down('p');
  await p.keyboard.up('p');
  assert.equal(await p.locator('#pausedTag').isVisible(), true);
  const time = await p.evaluate(() => state.time);
  await p.keyboard.down('w');
  assert.equal(await p.evaluate(() => state.time), time);
  assert.equal(await p.evaluate(() => !!keys.KeyW), false);
  await p.keyboard.up('w');
  await p.mouse.up();
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(() => [state.paused, !!keys.KeyW, firing]), [false, false, false]);
  await p.waitForFunction(previous => state.time > previous, time);
  await p.keyboard.down('Space');
  await p.mouse.down();
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.deepEqual(await p.evaluate(() => [keys.Space, firing]), [false, false]);
  await p.mouse.up();
  await p.evaluate(() => {
    player.graceT = 0;
    damagePlayer(200);
  });
  await p.keyboard.press('p');
  await p.locator('#btnRestart').waitFor();
  assert.equal(await p.evaluate(() => document.activeElement.id), 'btnRestart');
  await p.keyboard.down('Space'); // held through death
  await p.keyboard.up('Space');
  assert.equal(await p.evaluate(() => state.mode), 'over');
  await p.keyboard.press('Space');
  await p.waitForFunction(() => state.mode === 'play');
  assert.deepEqual(await p.evaluate(() => [!!keys.Space, firing, player.hp]), [false, false, 100]);
});

test('first four spawns, wave bonus, next upgrade, and death on the transition frame', async t => {
  const p = await game(t);
  await p.click('#btnStart');
  await p.waitForFunction(() => enemies.length === 4);
  assert.deepEqual(await p.evaluate(() => {
    for (const e of enemies.slice()) damageEnemy(e, 999);
    updateWaves(0.01);
    const result = [state.wave, state.kills, state.score, state.waveClearTimer];
    state.waveClearTimer = 0.01;
    return result;
  }), [1, 4, 600, 3.2]);
  await p.waitForFunction(() => state.wave === 2);
  assert.equal(await p.locator('#loadoutnames').innerText(), 'TWIN CANNON');
  const result = await p.evaluate(() => {
    for (const e of enemies.slice()) damageEnemy(e, 999);
    state.spawnQueue = 0;
    state.waveClearTimer = 0.001;
    player.graceT = 0;
    // A lethal collision will happen inside the next frame's updateBullets.
    fireBullet(player.pos.x, player.pos.z, 0, 0, 200, false);
    return [state.score, state.wave, state.kills];
  });
  await p.locator('#btnRestart').waitFor();
  assert.deepEqual(await p.evaluate(() => [state.score, state.wave, state.kills]), result);
  assert.deepEqual(await p.locator('#over .stats b').allTextContents(), result.map(String));
});

test('pickups at positive, negative and zero coordinates, particle expiry, armor cap', async t => {
  const p = await game(t);
  const results = await p.evaluate(() => {
    startGame();
    return [-9, 0, 8].map(z => {
      player.pos.z = z;
      player.hp = z === 0 ? 90 : 60;
      dropPickup(0, z);
      updatePickups(1/60);
      updateParticles(1/60);
      const valid = particles.every(({s, style}) => style === 'spark' &&
        Math.abs(s.position.z - z) < 0.5 && Number.isFinite(s.scale.x) && s.scale.x > 0);
      const row = [player.hp, state.score, pickups.length, particles.length, valid];
      updateParticles(0.6);
      return [...row, particles.length];
    });
  });
  assert.deepEqual(results, [
    [90, 25, 0, 10, true, 0], [100, 50, 0, 10, true, 0], [90, 75, 0, 10, true, 0]
  ]);
});

test('ten full losses and button restarts restore the same map and stable GPU counts', async t => {
  const p = await game(t);
  await p.evaluate(() => {
    document.getElementById('mapSeed').value='0000002A';
    window.sharedDisposals = [];
    for (const resource of [barrelGeo, bandGeo, roofMat, barrelMat, barrelBand,
      ARM_TRK, ARM_DK, ARM_ACC, ARM_CRATE, pickGeo, pickMat, crossGeo, crossMat, bulletGeo]) {
      resource.addEventListener('dispose', () => sharedDisposals.push(resource.uuid));
    }
    window.mapSignature = () => obstacles.map(o => [o.kind, o.x, o.z, o.alive]);
  });
  await p.click('#btnStart');
  const initialMap = await p.evaluate(() => mapSignature());
  const counts = [];
  for (let i = 0; i < 10; i++) {
    const expected = await p.evaluate(i => {
      waveDelayT = 0;
      state.wave = 11;
      state.score = 1200 + i;
      state.kills = 9 + i;
      state.spawnQueue = 2;
      state.spawnTimer = 0.01;
      player.pos.set(5, 0, -4);
      camTarget.copy(player.pos);
      player.vel.set(1, 0, 1);
      keys.KeyW = true;
      firing = true;
      for (let n = 2; n <= 11; n++) unlockNextWeapon(n);
      spawnEnemy(11);
      dropPickup(5,-4);
      dropPickup(7,-4);
      fireBullet(0, 0, 0, 1, 1, true);
      renderer.render(scene,camera);
      updatePickups(0.01);
      damageBarrel(obstacles.find(o => o.barrel));
      player.graceT = 0;
      damagePlayer(999);
      return [state.score, state.wave, state.kills];
    }, i);
    await p.locator('#btnRestart').waitFor();
    assert.deepEqual(await p.locator('#over .stats b').allTextContents(), expected.map(String));
    assert.deepEqual(await p.evaluate(() => [state.spawnQueue, MUS.running]), [2, false]);
    await p.click('#btnRestart');
    const fresh = await p.evaluate(() => {
      renderer.render(scene,camera);
      return {
        map: mapSignature(),
        state: [state.mode, state.wave, state.score, state.kills, state.loadout.length, state.apTier,
          state.spawnQueue, state.dying, player.hp, player.alive, player.cd, player.cdMul, player.dmgMul,
          !!player.extras, player.pos.length(), player.vel.length(), camTarget.length(),
          camera.position.distanceTo(CAM_OFF), mouseNDC.length(), firing, !!keys.KeyW],
        effects: [enemies.length, bullets.length, pickups.length, particles.length,
          spritePool.filter(s => s.visible).length, blastLights.filter(l => l.intensity || l.userData.on).length],
        sharedDisposals,
        memory: {...renderer.info.memory}
      };
    });
    assert.deepEqual(fresh.map, initialMap);
    assert.deepEqual(fresh.state, ['play',1,0,0,0,0,0,0,100,true,0,1,1,false,0,0,0,0,0,false,false]);
    assert.deepEqual(fresh.effects, [0,0,0,0,0,0]);
    assert.deepEqual(fresh.sharedDisposals, []);
    counts.push(fresh.memory);
  }
  t.diagnostic('Geometries after each restart: ' + counts.map(m => m.geometries).join(', '));
  for (const count of counts.slice(1)) assert.deepEqual(count, counts[0]);
});

test('lethal area effects freeze results immediately, including with audio unavailable', async t => {
  const p = await game(t);
  await p.evaluate(() => {
    window.AudioContext = window.webkitAudioContext = undefined;
  });
  await p.click('#btnStart');
  const death = await p.evaluate(() => {
    waveDelayT = 0;
    player.graceT = 0;
    spawnEnemy(1);
    Object.assign(enemies[0], {x: 2, z: 0});
    state.score = 75;
    explode(0,0,5,200);
    return [state.mode, state.score, state.kills, enemies.length, AU.ctx];
  });
  assert.deepEqual(death, ['dying', 75, 0, 1, null]);
  await p.locator('#btnRestart').waitFor();
  assert.deepEqual(await p.locator('#over .stats b').allTextContents(), ['75','1','0']);
});

test('moving out of view resets each opponent’s visibility delay independently', async t => {
  const p = await game(t);
  const result = await p.evaluate(() => {
    startGame();
    obstacles.length = 0;
    for (const z of [12, 28]) {
      spawnEnemy(1);
      const e = enemies.at(-1);
      Object.assign(e, {x:0, z, h:Math.PI, aimH:Math.PI, speed:0, turn:0, cd:0});
      e.mesh.position.set(0,0,z);
    }
    const shots = [];
    function advance(z, frames){
      player.pos.z = z;
      camera.position.copy(CAM_OFF).add(player.pos);
      camera.lookAt(player.pos);
      camera.updateMatrixWorld();
      for(let i=0; i<frames; i++) updateEnemies(1/30);
      shots.push(bullets.length);
    }
    advance(0, 12); // only the near opponent is visible
    advance(12, 8);
    advance(0, 2);  // break visibility
    advance(12, 8);
    advance(12, 4);
    return shots;
  });
  assert.deepEqual(result, [1,1,1,1,2]);
});

for (const width of [1280, 960]) {
  test('50 seeded openings at ' + width + 'x720 have no unseen first hits', async t => {
    const p = await game(t, width);
    const results = await p.evaluate(() => {
      const original = Math.random;
      const samples = [];
      const frustum = new THREE.Frustum();
      const box = new THREE.Box3();
      try {
        for (let seed = 1; seed <= 50; seed++) {
          state.seed=seed;
          Math.random = randomFor(seed);
          startGame();
          waveDelayT = 0;
          startWave(1);
          frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(
            camera.projectionMatrix, camera.matrixWorldInverse));
          let firstView = null, firstLoss = null, unseenShot = false;
          for (let i = 0; i < 30 * 45; i++) {
            const dt = 1/30;
            player.graceT = Math.max(0, player.graceT-dt);
            const previous = bullets.length;
            updateEnemies(dt);
            if (bullets.length > previous && firstView === null) unseenShot = true;
            updateBullets(dt);
            updatePickups(dt);
            updateWaves(dt);
            updateParticles(dt);
            if (firstView === null) {
              for (const e of enemies) {
                if (frustum.intersectsBox(box.setFromObject(e.mesh))) {
                  firstView = i/30;
                  break;
                }
              }
            }
            if (player.hp < 100) { firstLoss = i/30; break; }
          }
          samples.push({seed, firstView, firstLoss, unseenShot});
        }
      } finally { Math.random = original; }
      return samples;
    });
    const hits = results.filter(r => r.firstLoss !== null);
    t.diagnostic(hits.length + '/50 runs registered a hit within 45 seconds');
    assert.ok(hits.length > 40, 'Enemies still need to interact with the player');
    assert.deepEqual(results.filter(r => r.unseenShot || r.firstView === null ||
      (r.firstLoss !== null && r.firstLoss < r.firstView + 0.35)), []);
  });
}

