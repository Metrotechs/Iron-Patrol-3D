# Phase 27 · Advanced lighting and rendering

In **Depot 07**, choose **Sunset**, **Trackside** and **High**. Turn near the numbered garage doors to see their colors move across the tank. Compare the crisp shadow beneath the tracks with the softer end farther away. Try **Storm** in the same spot to see the wet paint reflect the lamps.

## How it works

- Brushed metal, chipped paint, rubber and glass respond differently to light. The coating smooths the reflection across small scratches. Sidewalls have molded rings and the periscope glass bends the reflected horizon.
- The map builder records the color of nearby surfaces and how much open sky reaches the ground in one reusable 256 × 256 texture. This approximation of indirect light includes permanent cover, roads and soil. Units, destructible objects, player bases and scouting data stay out of the texture. The vehicle designer uses its own studio lighting.
- Close HDR views reflect the sky, moving freight and up to four nearby structures. The train and structures use simplified shapes. A screen-space trace adds detail from visible objects on armor, glass and wet roads. As a reflection approaches the screen edge, the material takes over. The game draws the battlefield once during play.
- The sun's projection follows the camera in whole shadow texels. The ground samples nearby blocker depths to keep contact shadows sharp and broaden distant edges. The same sun map determines which parts of the fog and smoke catch the light.
- The sky draws behind solid objects and before transparent smoke. The bloom pass traces eight points along each view ray at one-quarter width and height. Ultra uses sixteen. Foreground objects stop the trace. Smoke attenuates the contribution of the fog behind it.
- High, Ultra and WebGPU FX filter high-contrast edges before drawing the HUD. Ultra can also multisample on desktop at up to 3,686,400 render pixels, preferring four samples, then two. The color and depth buffers must support the same sample count. The higher-resolution menu preview already uses supersampling.
- Touch defaults to Medium. Medium, Low and browsers without HDR use the native antialiased WebGL canvas. The command view skips close reflections and sunlit mist. Players keep the same game modes, controls and visibility rules.

## Validation

All 281 checks passed in the Chrome suite, including 19 simulation and private match checks. Local private matches used Chrome and Edge together. Edge also passed 100 checks covering graphics, cameras, touch controls, the workshop, offline play and related features. Both browsers tested the direct rendering path with WebGL 2 disabled.

The [lighting tests](lighting.test.cjs) compare frames at a fixed pose while changing one input at a time. They also cover supported and mismatched multisample counts, shared particle reuse, the tactical view, preset changes and studio lighting.

### Rendering checks

Both browsers rendered the same test poses at 960 × 540. The surface tests count pixels that changed by at least two or three levels on any 8-bit color channel when we removed a contribution. The damaged engine test uses four levels.

| Check | Chrome | Edge |
|---|---:|---:|
| Center pixels affected by bounced light | 24,170 | 24,173 |
| Center pixels affected by screen reflections | 4,739 | 4,739 |
| Center pixels affected by static cover in reflections | 7,238 | 7,237 |
| Center pixels affected by the train behind the camera | 1,777 | 1,777 |
| Pixels affected by backlighting with a damaged engine | 18,973 | 18,973 |
| Foreground pixels affected by distant mist | 0 | 0 |
| Pixels that changed on an identical paused redraw | 0 | 0 |
| Partially shaded pixels across shadows of low and high blocks | 5 and 17 | 5 and 17 |
| Ultra samples per pixel on desktop | 4 | 4 |

### Edges in motion

We switched the five-sample edge filter off and on in a close Daylight shot. The first two checks compare red-channel differences between adjacent pixels. The next check measures brightness error against an average of 16 unfiltered renders, each offset within a pixel.

For the motion checks, we moved the camera projection one pixel horizontally and one vertically in steps of one-eighth of a pixel. We measured changes in brightness along each path and counted jumps larger than 40 levels out of 255. The results describe this test scene.

| Check | Chrome | Edge |
|---|---:|---:|
| Reduction in squared differences across neighboring pixels | 40.0% | 40.0% |
| Total variation retained | 87.7% | 87.7% |
| Reduction in mean squared error against the reference | 50.4% | 50.4% |
| Reduction in root mean square change between frames | 34.0% | 34.0% |
| Reduction in the sum of absolute second differences in brightness | 11.8% | 11.8% |
| Large brightness jumps with filtering off → on | 15,813 → 5,393 | 15,812 → 5,391 |

### Recovery and compatibility

In four Chrome runs, we paused with a damaged engine, forced a WebGL context loss, restored it and resumed. The runs used Storm on High, Sunset on Ultra, and two emulated touch views with Daylight on Medium and Sunset on High. No RGB channel changed by more than three levels on recovery. Time, wave, health and tank position stayed fixed during the pause.

A local service worker upgrade kept the Phase 26 game running while Phase 27 installed. After the last game window closed, the 96-file Phase 27 snapshot launched offline. It restored the map seed, Sunset, Trackside, Extra gentle driving and Original aiming. We fired a shot through glass, damaged the engine, paused and switched between Medium and High. The game retained the same time and health while paused.

A separate headless Firefox 162.0.1 check drove and fired the tank, then rendered Low, Medium, High and Ultra. It read pixels on every preset and captured the Sunset frame directly from the WebGL canvas. Firefox reported WebGL 2, HDR support and no shader or WebGL errors. Its headless compositor could not capture the default framebuffer. On-screen presentation remains unverified in Firefox.

Touch and orientation checks used Chromium's mobile emulation on Windows. We have not tested this release on a physical phone or in Safari.

### Match consistency

Phases 26 and 27 matched at 158 recorded states across four replays. We used map seed 42, simulated at 60 Hz, rendered once per game second and compared each second and the final state. The checks covered the clock, wave, score, kills, unit positions and health, shots, pickups, mode and random sequence.

| Replay | Random stream seed | States |
|---|---:|---:|
| Depot 07, Commander through the first perk | 21 | 85 |
| Switchyard 12, Commander for 30 seconds | 42 | 31 |
| Random field, Strategy Frontline for 20 seconds | 201 | 21 |
| Depot 07, Strategy Frontline for 20 seconds | 9 | 21 |

### Sustained play and restarts

[The wave profiler](profile.cjs) cleared the isolated checkpoints at waves 1, 5, 10, 15, 20, 25 and 30. We used the default overhead view, then repeated the checkpoints with `--lighting` for Trackside, High and Day cycle. Both views also cleared waves 1 and 30 using `--paced` at a target of 60 Hz. Before comparing resource counts, the profiler warms up an explosion and visits the loading docks and railway. The lighting run also warms up the yard lights.

A 20-minute `node tests/profile.cjs --stress --lighting` run in Chrome with Trackside and High at 1280 × 720 drew 196,475 frames and cleared 43 waves. The timer expired during wave 44 after six complete day and night cycles. The test driver steered and fired with automatic health restoration during combat. Peak counts recorded during the run were 8 enemies, 136 shots, 12 pickups and 289 particles. These peaks occurred independently. After a forced loss, the restart returned to the same map at wave 1 with full health and zero remaining enemies, shots, pickups or particles. The renderer returned to exactly 141 geometries and 28 textures. This check tracks resource counts. It cannot measure allocated bytes.

## Performance

These Windows runs used the game’s fixed-resolution test scripts with adaptation disabled. Each row covers 180 animation frames after 50 warm-up frames. Frame times include browser scheduling. The 95th percentile (p95) shows the time that 95% of the frames met or beat. All samples finished without WebGL errors.

### Frontline

The [Frontline test](frontline-profile.cjs) runs two squads of 24 vehicles in Chrome with repeated explosions. In the damaged sample, each vehicle starts at one-third health with four armor hits and a smoking engine. Both samples keep every vehicle alive.

| Viewport | Quality | Healthy FPS | Damaged FPS | Damaged p95 | Smoke puffs |
|---|---|---:|---:|---:|---:|
| 1280 × 720 | High | 161.2 | 161.2 | 6.8 ms | 240 |
| 1920 × 1080 | High | 155.2 | 151.8 | 8.4 ms | 240 |
| 844 × 390 touch | Medium | 163.8 | 163.6 | 7 ms | 192 |

Run `node tests/frontline-profile.cjs` with `DAMAGED=0` and again with `DAMAGED=1`. The touch row uses a desktop GPU and reports the phone viewport in CSS pixels. Its drawing buffer was 1266 pixels wide.

### Driving in Depot 07

The [driving test](graphics-profile.cjs) follows a tank fighting eight wave 30 opponents with four explosions per sample. Both Chrome and Edge reported integrated AMD Radeon Graphics (0x1681) for these driving runs. The camera keeps moving when the resolution changes.

| Browser | Quality | Weather | Camera | Resolution | Mean FPS | p95 | Longest frame |
|---|---|---|---|---|---:|---:|---:|
| Chrome | High | Storm | Trackside | 1280 × 720 | 137.7 | 8.3 ms | 51.6 ms |
| Chrome | High | Storm | Trackside | 1920 × 1080 | 112.9 | 10.7 ms | 86.4 ms |
| Chrome | WebGPU FX | Storm | Trackside | 1280 × 720 | 116.7 | 10 ms | 52.3 ms |
| Chrome | WebGPU FX | Storm | Trackside | 1920 × 1080 | 93.9 | 13.9 ms | 94.8 ms |
| Edge | High | Storm | Trackside | 1280 × 720 | 133.9 | 8.6 ms | 54.7 ms |
| Edge | High | Storm | Trackside | 1920 × 1080 | 105.7 | 12.6 ms | 95.2 ms |
| Edge | WebGPU FX | Storm | Trackside | 1280 × 720 | 116.1 | 10 ms | 56.5 ms |
| Edge | WebGPU FX | Storm | Trackside | 1920 × 1080 | 101.6 | 12.6 ms | 18.2 ms |
| Chrome | High | Daylight | Trackside | 1920 × 1080 | 114.6 | 11.7 ms | 50.6 ms |
| Chrome | High | Daylight | Overhead | 1920 × 1080 | 130.3 | 9 ms | 13.7 ms |
| Chrome | Ultra | Sunset | Chase | 1920 × 1080 | 79.8 | 16.2 ms | 122.4 ms |

For Storm, run `node tests/graphics-profile.cjs` with `WEATHER=storm`, `CAMERA=trackside`, `WIDTHS=1280,1920` and `QUALITY=high` or `gpu`. Use `BROWSER_CHANNEL=chrome` or `msedge`. The last three runs use `WIDTHS=1920` and start fresh for each view.

### Longer Storm runs

Chrome repeated the same drive at 1920 × 1080 in Trackside on the integrated Radeon. Each run measured 1,200 frames of wall time with the simulation advancing by 1/60 second per frame. The five positions recorded at 240-step intervals matched across both releases, both render modes and both runs. We reversed the order of the builds for the repeat.

| Quality and run | Phase 26 FPS | Phase 27 FPS | Phase 26 p95 | Phase 27 p95 | Phase 26 longest | Phase 27 longest |
|---|---:|---:|---:|---:|---:|---:|
| High · first | 101.4 | 112.8 | 13.1 ms | 11.7 ms | 48.5 ms | 35.2 ms |
| High · repeat | 101.1 | 116.9 | 13.3 ms | 11.1 ms | 48.1 ms | 36.6 ms |
| WebGPU FX · first | 85.9 | 95.7 | 14.1 ms | 13.3 ms | 54 ms | 41.5 ms |
| WebGPU FX · repeat | 85.9 | 95.1 | 14.3 ms | 13.7 ms | 54.3 ms | 49.5 ms |

For this comparison, set `FRAMES=1200`, `WIDTHS=1920`, `WEATHER=storm` and `CAMERA=trackside`. Run `node tests/graphics-profile.cjs --fixed-step` with `QUALITY=high` and again with `QUALITY=gpu`. Set `GAME_DIR` to a Phase 26 checkout at `73c5a3d` to repeat the baseline.

High cleared the 90 FPS desktop target on average in both longer Storm samples on this PC. The faster average came with better p95 times in both modes on this route. There were still occasional long frames. The separate short runs show how much the longest frame can vary, especially on Ultra. Leave adaptive resolution on for normal play. Medium is the default on touch devices. A phone-sized browser window on a PC cannot establish performance on phone hardware.
