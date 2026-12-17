# Phase 25 · Battle damage

Choose **Depot 07**, **Sunset** and **Trackside**. Fire at a loading door near a row of windows, then turn to see the broken panes and soot. Drive off the pavement in Rain or Snowfall to see material build up on the tracks. Switch to an overhead view during combat to spot smoking engines.

## What changes during a match

- A full-detail tank keeps its four most recent strike sites. The incoming direction places marks on the hull or turret. Shading gives them recessed centers, exposed edges and scratches. A full repair fades the scars over half a second. A reused tank starts clean.
- The distance driven and the ground under the tracks determine how much dust, mud and snow sticks. Rain washes dust away. A spawn or a large network correction adds no dirt.
- Firing slides the cannon back and rocks the hull on its suspension. The barrel returns in 0.21 seconds. The existing physical kick, firing rate, hitboxes and damage values stay the same.
- Below 55% health, smoke rises from visible tanks and completed base buildings. Reconnaissance still controls visibility. Reduced motion and **Reduce camera shake** keep the smoke still and skip the extra barrel animation, hull kick and fragments.
- Shells scar fixed buildings, freight cars and perimeter walls. Nearby blasts can blacken warehouse roofs. Glass breaks on Depot 07 loading doors and the front windows of Random field buildings. The cover stays in place.
- The renderer reuses four batches for up to 256 smoke puffs, 180 fragments, 96 shell marks and 48 broken panes. New marks replace the oldest when the pool is full. Restarting clears the batches. The overhead Frontline view keeps its lighter distant models. Detailed scars and barrel travel are easiest to see on the closer models.
- Private matches use existing visible units and shot coordinates to show local hit and firing effects. The host still resolves combat. Cosmetic marks can differ between players.

## Checks

All 257 distinct Chrome tests passed across three batches, including eight new battle damage tests and 19 simulation and network tests. Private matches used Edge peers. Edge also passed 69 targeted tests covering graphics, touch, gameplay effects and offline behavior.

[Battle damage tests](battle-wear.test.cjs) check close-up pixels, impact and repair state, model reuse, terrain buildup, cannon movement, shell collisions, limited debris, fog of war, remote shots and landscape pause with reduced motion.

A Commander replay on Phase 24 and Phase 25 used map seed 42 and a fixed random stream starting at 21. All 83 one-second samples agreed on the units, their positions and health, wave, kills, score and random draws. Both runs reached the first perk at 82.33 seconds with 15 kills, 2,400 points and 20,689 random draws.

A local upgrade trial installed Phase 25 while a Phase 24 game was in progress. The match continued on Phase 24. After closing the game, the browser removed the old cache and launched Phase 25 offline. The new run retained the map, Sunset lighting, Trackside camera, Extra gentle drive and Original aim. Actual shells broke glass and engine smoke appeared offline.

Visual checks included the 844 × 390 touch layout and 1366 × 768 desktop layout. Chrome also ran with WebGL 2 disabled, showing a damaged tank at Low, Medium, High and Ultra without WebGL errors. Phone testing used touch emulation. Physical phones, Safari and Firefox remain unverified.

## Performance

Tests ran on Windows with adaptive resolution off. Chrome reported AMD Radeon Graphics (0x1681) during the driving test. Edge used a Radeon RX 7600S (0x7480), so the browser results reflect different GPUs. Each sample covers 180 animation frames following 50 warm-up frames. The figures include browser scheduling. Treat small differences between runs as measurement noise. No WebGL errors occurred.

### Frontline

The [Frontline workload](frontline-profile.cjs) runs two 24-vehicle squads in combat in Chrome. The standard run starts at full health. The damaged run starts all 48 vehicles at one-third health with four armor marks per tank. Both runs keep the same starting hit points so all units survive. The last column counts visible smoke instances at the end of the damaged sample.

| Viewport | Graphics | Standard FPS | Damaged FPS | Damaged p95 | Smoke puffs |
|---|---|---:|---:|---:|---:|
| 1280 × 720 | High | 139.9 | 123 | 12 ms | 240 |
| 1920 × 1080 | High | 116.2 | 103.2 | 13.3 ms | 240 |
| 844 × 390 touch | Medium | 140.4 | 99.2 | 13.7 ms | 192 |

Run `node tests/frontline-profile.cjs` once with `DAMAGED=0` and again with `DAMAGED=1`. The touch row measures the desktop GPU with a landscape phone viewport.

### Trackside in Storm

The [driving workload](graphics-profile.cjs) uses wave 30, eight opponents and repeated explosions at Depot 07. Use `CAMERA=trackside`, `WEATHER=storm`, `WIDTHS=1280,1920` and set `QUALITY` to `high` or `gpu`.

| Browser | Graphics | Resolution | Mean FPS | p95 frame time | Longest frame |
|---|---|---|---:|---:|---:|
| Chrome | High | 1280 × 720 | 85.5 | 14.3 ms | 109.7 ms |
| Chrome | High | 1920 × 1080 | 86.6 | 14.8 ms | 20.2 ms |
| Chrome | WebGPU FX | 1280 × 720 | 71.5 | 17.2 ms | 167.4 ms |
| Chrome | WebGPU FX | 1920 × 1080 | 70.9 | 18.6 ms | 22.3 ms |
| Edge | High | 1280 × 720 | 126.3 | 9 ms | 57.2 ms |
| Edge | High | 1920 × 1080 | 107.4 | 12.2 ms | 132.8 ms |
| Edge | WebGPU FX | 1280 × 720 | 90.3 | 13.6 ms | 120.4 ms |
| Edge | WebGPU FX | 1920 × 1080 | 109.1 | 11.3 ms | 14.3 ms |

Both releases had occasional long frames. A back-to-back Chrome WebGPU FX run at 720p measured 81.0 FPS on Phase 24 and 80.6 FPS on Phase 25, with longest frames of 131.5 and 146.9 ms. At 1080p the same runs measured 77.3 and 70.5 FPS, with longest frames of 68.0 and 74.1 ms. These short samples show some cost to the effects. They do not isolate the cause of the stalls.
