# Phase 26 · Environmental realism

Choose **Depot 07**, **Chase** and **Sunset**. Head north on the dashed center line and watch the elevated railway. In **Trackside**, leave the asphalt to see the hull lean as each tread climbs a ridge. Try **Switchyard 12** in **Storm** for the wet crossing, lamps and train lights.

## What changes in a match

- Shallow hills follow the map seed. Roads, the spawn pad and existing cover keep level foundations. Base-building modes use gentler grades. The highest sampled point rose 0.93 m in Classic and Commander and 0.24 m in Strategy and Strategy Frontline. We sampled each arena every half meter using seeds 42, 7 and 2234719. Sampled road surfaces and obstacle footprints stayed at zero elevation.
- Each hull takes its pitch and roll from four tread contact points. The view follows the player in Chase and Trackside. Tread spray, tracks, smoke, shell flashes, lights, warning rings and the heading arrow follow the surface. Steering, collisions, sight rules and projectile damage use the original map coordinates.
- The pavement texture now includes branching cracks and weathered edges. Gravel and grass follow the road shoulders. Switchyard 12 has grassy outer embankments alongside its loading lanes. Small shrubs surround cover, with pines, poplars and broadleaf trees beyond the barriers.
- The crane, crawler excavator, switchgear and retired trucks stand on raised loading docks. Two diesel trains haul boxcars and tankers in opposite directions. The tracks run ten meters outside the north and south boundaries. The trains stay out of combat and leave every route open.
- The weather clock drives the trains and exhaust. Pausing stops them. The system’s reduced motion preference and **Reduce camera shake** each hold the trains still and turn off exhaust and foliage movement.
- Close cameras add low mist using depth and world position where HDR is available. Direct WebGL uses the existing fog pass. The command camera keeps its original visibility and exploration limits.
- The scenery reuses shared buffers and meshes. The game draws only nearby patches of grass. Low uses simplified machinery and trains. Lighter presets thin the grass and sample gravel from all roads and sidings. Drawing cover and roads first lets the GPU skip shading the hidden soil.

## Checks

Chrome passed all 270 tests across the browser suite, including 19 simulation and private match tests. Private matches used local Chrome and Edge clients. Edge separately passed 85 checks for graphics, movement, touch, audio, offline play and related features.

The [environment tests](landscape.test.cjs) check both triangle orientations of the terrain mesh against ray hits, hull and heading alignment, thumb and mouse aim on slopes, coverage of distant roads and sidings, train directions and clearance, pause and motion preferences, pixel changes from mist and grass, and resource reuse. Chrome and Edge also rendered Low through Ultra with WebGL 2 disabled.

A local upgrade rehearsal installed Phase 26 while a Phase 25 run was active. The match stayed on Phase 25 until its window closed. The next launch worked offline with the saved map, Sunset, Trackside, Extra gentle driving and Original aiming. The trains moved, a shot broke glass and engine smoke appeared. The new offline snapshot contains 93 files.

Touch tests used browser emulation on Windows. We have not verified a physical phone, Safari or Firefox for this release.

### Gameplay consistency

Phase 25 and Phase 26 matched at all 158 recorded states across four seeded replays. We used map seed 42, a 60 Hz simulation and one render per simulated second. The tests recorded each second and the final state. We checked wave, kills, score, unit health and positions, active shots, pickups and the random sequence.

| Test | Random stream seed | Recorded states |
|---|---:|---:|
| Depot 07, Commander through the first perk | 21 | 85 |
| Switchyard 12, Commander for 30 seconds | 42 | 31 |
| Random field, Strategy Frontline for 20 seconds | 201 | 21 |
| Depot 07, Strategy Frontline for 20 seconds | 9 | 21 |

The first run reached wave 3 with 15 kills, 2,400 points and 25,318 random draws on both builds. The other runs used the same game session and reset the random stream before each deployment.

### Sustained play and restarts

[The wave profiler](profile.cjs) cleared separate checkpoints at waves 1, 5, 10, 15, 20, 25 and 30. It also cleared waves 1 and 30 at a target of 60 Hz with `--paced`. The profiler triggers an explosion and visits the perimeter before recording the starting counts. Three.js uploads some effects and scenery only when they first enter the view.

A 20-minute `--stress` run in Chrome at 1280 × 720 drew 142,858 frames and reached wave 43. The test driver steered, fired and replenished armor during combat. The run peaked at 8 enemies, 136 shots, 12 pickups and 376 particles. Each figure is a separate maximum. After a forced loss, the restart returned to the same map at wave 1 with full health and zero remaining enemies, shots, pickups or particles. The renderer returned to exactly 147 geometries and 27 textures. This check measures resource counts. It does not track allocations in bytes.

## Performance

These Windows runs used the game’s fixed-resolution test scripts with adaptation disabled. Each row covers 180 animation frames after 50 warm-up frames. Frame times include browser scheduling. A p95 of 10 ms means 95% of frames took 10 ms or less. All samples finished without WebGL errors.

### Frontline

The [Frontline test](frontline-profile.cjs) runs two squads of 24 vehicles in Chrome with repeated explosions. In the damaged sample, each vehicle starts at one-third health with four armor hits and a smoking engine. Both samples keep every vehicle alive.

| Viewport | Quality | Healthy FPS | Damaged FPS | Damaged p95 | Smoke puffs |
|---|---|---:|---:|---:|---:|
| 1280 × 720 | High | 132.9 | 141.5 | 8.6 ms | 240 |
| 1920 × 1080 | High | 130.3 | 136.8 | 9.5 ms | 240 |
| 844 × 390 touch | Medium | 143.2 | 143.1 | 8.4 ms | 192 |

Run `node tests/frontline-profile.cjs` with `DAMAGED=0` and again with `DAMAGED=1`. The touch row uses a desktop GPU and reports the phone viewport in CSS pixels. Its drawing buffer was 1266 pixels wide.

### Driving in Depot 07

The [driving test](graphics-profile.cjs) follows a tank fighting eight wave 30 opponents with four explosions per sample. Chrome used the integrated Radeon Graphics (0x1681). Edge used the Radeon RX 7600S (0x7480). Browser rows reflect different GPUs. The camera keeps moving when the resolution changes.

| Browser | Quality | Weather | Camera | Resolution | Mean FPS | p95 | Longest frame |
|---|---|---|---|---|---:|---:|---:|
| Chrome | High | Storm | Trackside | 1280 × 720 | 122.8 | 10.3 ms | 54.6 ms |
| Chrome | High | Storm | Trackside | 1920 × 1080 | 90.2 | 15.3 ms | 100.9 ms |
| Chrome | WebGPU FX | Storm | Trackside | 1280 × 720 | 106.6 | 12.1 ms | 56.1 ms |
| Chrome | WebGPU FX | Storm | Trackside | 1920 × 1080 | 87.7 | 15.4 ms | 48.3 ms |
| Edge | High | Storm | Trackside | 1280 × 720 | 133.6 | 9 ms | 42.4 ms |
| Edge | High | Storm | Trackside | 1920 × 1080 | 135 | 8.8 ms | 88.9 ms |
| Edge | WebGPU FX | Storm | Trackside | 1280 × 720 | 133.6 | 9.1 ms | 44.4 ms |
| Edge | WebGPU FX | Storm | Trackside | 1920 × 1080 | 134 | 8.5 ms | 95.1 ms |
| Chrome | High | Daylight | Trackside | 1920 × 1080 | 115.5 | 13.3 ms | 19.5 ms |
| Chrome | High | Daylight | Overhead | 1920 × 1080 | 114.2 | 11.5 ms | 13.4 ms |
| Chrome | Ultra | Sunset | Chase | 1920 × 1080 | 84.5 | 14.1 ms | 128.6 ms |

For Storm, run `node tests/graphics-profile.cjs` with `WEATHER=storm`, `CAMERA=trackside`, `WIDTHS=1280,1920` and `QUALITY=high` or `gpu`. Use `BROWSER_CHANNEL=chrome` or `msedge`. The last three runs use `WIDTHS=1920` and start fresh for each view.

### Longer Storm runs

Chrome ran the same 1080p Trackside scenario for 1,200 frames per build on the integrated Radeon. Each cell is average FPS. In the first comparison, the game advanced with wall time. That can take faster and slower builds through different sections of the map. For the next two comparisons we advanced the simulation by exactly 1/60 second per frame. All five recorded positions matched across releases and graphics modes. We reversed the build order for the repeat.

| Simulation timing | Phase 25 High | Phase 26 High | Phase 25 WebGPU FX | Phase 26 WebGPU FX |
|---|---:|---:|---:|---:|
| Wall time | 73.9 | 69.9 | 56.5 | 50.6 |
| Fixed step with timing probes | 77.3 | 89 | 67.8 | 72.3 |
| Fixed step repeat | 81.5 | 89.9 | 70.8 | 76 |

For the repeat, set `WIDTHS=1920`, `FRAMES=1200`, `CAMERA=trackside` and `WEATHER=storm`. Run `node tests/graphics-profile.cjs --fixed-step` with each quality setting. Set `GAME_DIR` to a Phase 25 checkout to compare against the previous build. The earlier diagnostic runs also logged slow calls and intervals. The repeat uses the included benchmark without those probes.

The integrated Radeon did not sustain the 90 FPS High target in every Storm run. Both versions had occasional long frames. Timing varied enough that these runs cannot establish a consistent speedup or isolate the cause of the pauses. For smoother play on slower devices, keep adaptive resolution on and try Medium if Storm stutters.
