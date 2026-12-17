# Phase 28 · Cinematic combat

Choose **Classic** in **Depot 07**. Try **Sunset** and **Chase** as wave 5 begins. The Foundry King swings his gun toward you. His brass crown, glowing grille and red warning circle help you recognize the threat once the camera pulls back. Tap **Skip** to take control immediately. Pause and turn off **Classic boss close-ups** to keep the regular camera.

## What changes in play

- The camera uses a second lens for 2.1 seconds on arrival and 1.62 seconds on defeat. It checks sight lines around the boss and rises above nearby cover. The regular camera keeps its position. Timers, movement and damage wait while the effects play. The title shows the attack tip on arrival and the actual points awarded on defeat.
- On defeat, the game copies the turret’s visible triangles, colors and paint coordinates. The tank returns to the enemy pool immediately. The loose turret spins, bounces, then sinks with its wreck. Skipping the shot removes the loose turret.
- A blast kicks up a wave of dust or snow along the terrain. Layers of fire roll up and darken into smoke. Bent metal spins under gravity, bounces and settles. All active explosions share three draws. A phone can show up to five bursts and 40 fragments at once. Desktop allows ten bursts and 96 fragments.
- A base building loses its collision footprint on destruction. Its panels keep their last pose, including the angle of moving machinery. The same animation drives the falling parts and the shadows they cast. A phone can show two collapses at once and desktop can show four. Buildings that serve as permanent map cover stay intact.
- A hot streak follows each round. At an oblique impact on metal, a short-lived spark reflects away from the surface. The round follows its original penetration and damage rules. Private matches draw trails from the shot endpoints already in the match. A spark, panel, fragment or pressure wave cannot inflict another hit.
- A close camera shows exhaust pulses near a running tank. On High, Ultra and WebGPU FX with HDR, the engine and hot gun bend the scene behind them. Firing reheats the muzzle. The same pass draws a brief ripple at the expanding pressure front. Medium, Low and the direct WebGL fallback skip refraction.
- **Reduce camera shake** or the system’s reduced motion preference disables these shots and extra motion. Players still get the regular attack warnings. Commander, Strategy, Skirmish, campaign and private matches keep their cameras.

## Verification

All **295 checks** passed in the full Chrome run using one test file at a time. The run included private matches between Chrome and Edge, co-op, four commanders, reconnect and rematch behavior, campaign transitions, upgrades and an offline launch. A separate **114 checks** passed in Edge across rendering, cameras, touch controls and offline play. Neither run skipped a test.

The [combat suite](cinematic-combat.test.cjs) covers all four bosses and the return of the King on wave 25. It checks that live rounds disappear during a shot, keep their position and speed, then move again on the first gameplay tick. It also checks the skip keys, pause, orientation changes, the saved opt-out, reduced motion, all eight building types, scouting, reflected sparks and a hot muzzle. The draw-call test interrupts a render and verifies that the original pooled objects remain usable.

### Match consistency

In four seeded replays, Phase 27 and Phase 28 matched at all 158 checkpoints. The replays used map seed 42, a 60 Hz simulation and a render once per game second. We compared time, wave, kills, score, unit positions, health, shots, pickups, mode and the random sequence.

| Replay | Random stream seed | Checkpoints |
|---|---:|---:|
| Depot 07, Commander through the first perk | 21 | 85 |
| Switchyard 12, Commander for 30 seconds | 42 | 31 |
| Random field, Strategy Frontline for 20 seconds | 201 | 21 |
| Depot 07, Strategy Frontline for 20 seconds | 9 | 21 |

We also ran the four Classic boss encounters three ways at 60 Hz, drawing every frame. We watched both shots, skipped both and turned them off. Each fight used the same driving and firing inputs, then a finishing hit. We compared the game at spawn, after the introduction, during combat, on defeat, after the camera returned and 45 simulation steps later. All 24 checkpoints matched across the three runs, including projectile velocities, damage, timers, pickups and random draws.

The first comparison caught an interaction with the sprite pool. If a puff finished during a close-up, its sprite became available early. That changed how many random identifiers Three.js generated before a player fired. A puff now fades on screen while its sprite stays reserved until the usual simulation tick. The regression tests check that separation and that clearing a boss releases the keyboard before the next upgrade choice.

### Graphics and offline play

- Chrome and Edge ran the entrance and defeat of each boss with WebGPU FX active. We also disabled WebGL 2 on purpose and confirmed the WebGL 1 renderer drew the entrances, destruction, trails and falling panels. Both browsers logged the expected refusal of WebGL 2 and returned no graphics errors from the fallback.
- We paused in Chrome with a damaged engine, a live round and a fireball. After forcing WebGL context loss and restoration, we compared pixel readbacks. No RGB channel changed by more than three levels. Time, position, health and wave stayed fixed. This covered Storm on High and Sunset on Ultra at 1280 × 720, plus emulated 844 × 390 touch views with Daylight on Medium and Sunset on High.
- Headless Firefox drove 1.55 meters, fired three rounds, rendered Low through Ultra, then showed the Foundry King and the detached turret. WebGL reported no errors. The Firefox compositor could not map the default framebuffer in headless mode. We verified the canvas pixels directly. On-screen Firefox presentation remains unverified.
- The local upgrade started with the 96-file Phase 27 cache and kept that version running while Phase 28 installed. After the old window closed, the new 102-file cache matched the tested files by SHA-256 with line endings normalized. We launched offline, kept the map seed, Trackside, Sunset and both thumb settings, skipped the entrance, defeated the boss, paused, changed graphics and turned off the close-ups. A second offline launch kept the changes.
- Phone checks used landscape touch emulation on Windows. Safari and physical phones remain untested for this release.

### Sustained play

The [wave profiler](profile.cjs) cleared waves 1, 5, 10, 15, 20, 25 and 30 as isolated checkpoints in two views. We used Overhead, then repeated the run with `--lighting` for Trackside on High with the day cycle. Both views also cleared waves 1 and 30 with `--paced` targeting 60 Hz. After a forced loss, the same map returned at wave 1 with 100 health. Enemy, bullet, pickup and particle counts returned to zero. Both tests returned to 28 textures, with 153 geometries for Overhead and 147 for Trackside.

A continuous 20-minute `node tests/profile.cjs --stress --lighting` run at 1280 × 720 drew 100,199 frames. The driver steered and fired with automatic health restoration during combat. It cleared 43 waves. The timer expired just after wave 44 began. The separate peaks were eight enemies, 136 shots, 12 pickups and 334 particles. A forced loss and restart returned to wave 1 on the same map with full health, no remaining enemies, shots, pickups or particles, and exactly 147 geometries and 28 textures. The profiler counts renderer resources. It does not measure allocated bytes.

### Keeping the effects affordable

The renderer groups solid rounds into one draw and bright sprites into another. It restores each object after the draw, including on an interrupted frame. The shell paths, hit tests and sprite pool still belong to the simulation.

The first implementation rewrote the same GPU buffers on every frame. We tested the drawing cost and upload cost separately. Timing queries showed that the pressure ring itself took about 0.04 ms on average in a 450-frame Storm sample. Rotating the buffers made the larger difference. Each stream now has three GPU buffers fed by a single CPU array. The game only asks Three.js to update the active range.

A pixel comparison checked 39 rendered frames at 960 × 540 against the build before rotation, including moving rounds, repeated blasts, preset changes and the boss entrance and defeat. Of 20,217,600 pixels, 44 differed. The largest change on any channel was one level out of 255.

## Performance

### Paired runs

To keep changes in PC load from favoring a build, we alternated two browser contexts in 60-frame blocks. Each pair ran 20 blocks on each build and reversed the order after each block. Chrome used the integrated AMD Radeon GPU at 1920 × 1080, Trackside, Storm, map seed 42 and eight wave 30 opponents. Adaptive resolution was off. The simulation advanced 1/60 second per frame. The two contexts had to match player position, health and counts of enemies, rounds and particles at every block boundary.

| Comparison | Mean FPS | Mean frame | 95th percentile | Draw calls per frame |
|---|---:|---:|---:|---:|
| Phase 27 High | 75.81 | 13.19 ms | 17.8 ms | 719 |
| Phase 28 High | 75.20 | 13.30 ms | 18.2 ms | 651 |
| Phase 27 WebGPU FX | 65.94 | 15.17 ms | 19.9 ms | 719 |
| Phase 28 WebGPU FX | 65.17 | 15.34 ms | 20.3 ms | 651 |
| Phase 28 High before buffer rotation | 65.99 | 15.15 ms | 20.9 ms | 651 |
| Phase 28 High after buffer rotation | 76.60 | 13.05 ms | 19.3 ms | 651 |

Read these rows in pairs. The first two pairs compare the releases. The last pair isolates the buffer change within Phase 28. Each row includes 1,200 timed frames after 50 warm-up frames. The 95th percentile is the time that 95% of frames met or beat. The renderer completed all runs without a WebGL error.

### Separate runs

For the standalone [graphics profile](graphics-profile.cjs), each build had the browser to itself. We ran Phase 27 first for pass 1 and Phase 28 first for pass 2. All eight runs followed the same route at the five recorded positions. The standalone and paired tests use different warm-up and sampling schedules.

| Preset | Pass | Phase 27 FPS | Phase 28 FPS | Phase 27 p95 | Phase 28 p95 | Phase 27 longest | Phase 28 longest |
|---|---|---:|---:|---:|---:|---:|---:|
| High | 1 | 75.4 | 71.6 | 18 ms | 21.3 ms | 57.8 ms | 55.4 ms |
| High | 2 | 78.1 | 83.7 | 16 ms | 16.1 ms | 53.6 ms | 45.3 ms |
| WebGPU FX | 1 | 63.1 | 66.6 | 20.2 ms | 20.6 ms | 69.3 ms | 64 ms |
| WebGPU FX | 2 | 71.5 | 68.9 | 19.3 ms | 18.4 ms | 63.8 ms | 61.3 ms |

To repeat a standalone drive, set `FRAMES=1200`, `WIDTHS=1920`, `CAMERA=trackside`, `WEATHER=storm`, `BROWSER_CHANNEL=chrome` and `QUALITY=high` or `gpu`. Run `node tests/graphics-profile.cjs --fixed-step`. Point `GAME_DIR` at a checkout of `65ffdc3` to run the Phase 27 baseline.

The close Storm view fell short of the 90 FPS desktop target on this PC with fixed resolution. Results varied with the run. Leave adaptive resolution enabled for regular play.

### Frontline

The [Frontline profile](frontline-profile.cjs) keeps two squads of 24 vehicles fighting under repeated explosions. Each sample covers 180 frames after warm-up. The damaged vehicles start at one-third health with four hits on the armor. All 48 remain in the match.

| Viewport | Preset | Healthy FPS | Damaged FPS | Damaged p95 | Smoke puffs |
|---|---|---:|---:|---:|---:|
| 1280 × 720 | High | 130.6 | 112.5 | 10.6 ms | 240 |
| 1920 × 1080 | High | 102.1 | 92.5 | 13.4 ms | 240 |
| 844 × 390 touch | Medium | 128.0 | 109.4 | 11.4 ms | 192 |

Run `node tests/frontline-profile.cjs` with `DAMAGED=0`, then with `DAMAGED=1`. The touch row used a 1266-pixel-wide drawing buffer on the same PC. These numbers describe the test machine. They cannot predict frame rates on phone hardware.
