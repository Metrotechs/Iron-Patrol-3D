# Phase 29 · Five new battlefields

Open **All 8 maps** on the deployment screen, pick **Arctic Command** and choose **Deploy**. Switch to **Trackside** to see the aurora. Try **Red Canyon** with the same seed to see how the roads, cover, weather and horizon change.

## Verification

All 302 tests passed in Chrome across 68 files with no skips. Edge joined private games as the second browser. A separate Edge run passed all ten battlefield and performance checks. On each new field, a drive and fire check passed with WebGPU FX active and again using WebGL 1 with WebGL 2 disabled.

Run the suite from the repository root with Playwright, Chrome and Edge installed.

```powershell
$env:PEER_BROWSER='msedge'
node --test --test-concurrency=1 tests/*.test.cjs
```

## What to check

- The [battlefield tests](fields.test.cjs) select each new map on a 568 × 320 touch viewport and check all eight previews. Keyboard checks cover Enter, Escape and focus after closing the picker. Reloading restores the selected field, seed, weather and personal best.
- Each arena has a clear central crossing and an open spawn belt. Permanent cover and seeded barrels come in opposite pairs. The tests check flank routes, a restart with an identical layout, a different seed and both wave 5 boss sequences.
- Strategy and Skirmish use eight ore deposits at standard size and 18 in Frontline. Opening routes, unit deployment and paired private starts are checked on each field. Campaign missions retain their original maps.
- Cycling through the fields twice on Low and High returns to the same geometry and texture counts at the depot. The checks cover reduced motion, removal of the old skyline and WebGL errors.
- A [private match](online.test.cjs) starts with different local choices in Chrome and Edge. Both commanders see the host’s Arctic Command. Leaving restores the guest’s Blackwater Port and local weather. The [offline test](offline.test.cjs) checks the update and deployment without a connection.

## Driving at 1080p

These samples used Chrome on Windows with AMD Radeon Graphics, High, Trackside and a 1920 × 1080 viewport. The wave 30 run keeps eight enemies active, holds drive, turn and fire, and triggers a blast every 45 frames. Each measurement spans 1,200 frames after 50 warm-up frames. A fixed simulation step keeps the route reproducible. FPS uses real elapsed time.

| Battlefield | Conditions | Adaptive FPS | 95th percentile frame time | Lowest render width |
|---|---|---:|---:|---:|
| Blackwater Port | Rain | 69.5 | 19.4 ms | 1728 px |
| Ashfall City | Sunset | 66.7 | 22.5 ms | 1728 px |
| Arctic Command | Night | 62.0 | 25.3 ms | 1536 px |
| Red Canyon | Dust storm | 62.9 | 26.1 ms | 1344 px |
| Neon Foundry | Night | 64.7 | 23.6 ms | 1536 px |

All five averages exceeded 60 FPS with adaptive resolution on. Individual frames still took longer than 16.7 ms. An earlier fixed-resolution run during development averaged 51.3 to 58.5 FPS on these fields. The tank reached identical positions at all five checkpoints on each map in both runs. The HUD and aiming coordinates stay at the original viewport size. Touch tests use desktop browser emulation. Phone performance will vary.

Run this separately from the other browser tests. Leave `WEATHER` unset to use the default conditions on each field. Omit `--adaptive` for a fixed drawing buffer.

```powershell
$env:WIDTHS='1920'
$env:FRAMES='1200'
$env:CAMERA='trackside'
$env:QUALITY='high'
foreach ($field in 'port','ashfall','arctic','canyon','foundry') {
  $env:ARENA_ID=$field
  node tests/graphics-profile.cjs --fixed-step --adaptive
}
```
