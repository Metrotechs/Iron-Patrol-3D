# Phase 23 · Sunset at Depot 07

Choose **Depot 07**, **Sunset** and **Trackside** on High. Watch the long shadows as you turn past the loading bays. The hubs move independently with each track and reset on redeployment. For a night drive, switch to **Storm** and **Chase** to see the tail lamps reflected on wet pavement.

## Rendering

- The existing Three.js scene and WebGL presets share the vehicle paint, contact shadows, lights, shutters and pavement details. The wheels reuse the existing batch. The perimeter trim shares the scenery batches. All decorative work is independent of map generation and collision geometry.
- High, Ultra and WebGPU FX use a procedural panorama when the HDR pipeline is available. A ray from the camera intersects a cylinder beyond the largest map, so the factories move against the hills. The horizon uses one texture generated locally. It is released when the player drops to a lighter preset.
- The sunset halo samples scene depth near the sun. It can only respond to geometry on screen. The four Depot vents share one draw in close views. The vapor uses the weather clock and turns off for reduced motion, Reduce camera shake, overhead views and the lighter presets.
- Daylight stays the default. Sunset also works on Low and Medium with the simpler sky. WebGPU FX still uses the same scene and adds a final effects pass.

## Driving benchmark

[Graphics profile](graphics-profile.cjs) on Windows with AMD Radeon Graphics (0x1681). The test drives at wave 30 with eight opponents, repeated explosions and adaptive resolution off. Each headless browser measures 180 frames after 50 warm-up frames. The figures include browser scheduling and vary between runs.

| Browser | Graphics | Resolution | Mean FPS | p95 frame time |
|---|---|---|---:|---:|
| Chrome | High | 1280 × 720 | 155.2 | 7.2 ms |
| Chrome | High | 1920 × 1080 | 92.7 | 14.3 ms |
| Chrome | WebGPU FX | 1280 × 720 | 120.4 | 9.9 ms |
| Chrome | WebGPU FX | 1920 × 1080 | 71.2 | 16.7 ms |
| Edge | High | 1280 × 720 | 156.3 | 7.4 ms |
| Edge | High | 1920 × 1080 | 95.4 | 15 ms |
| Edge | WebGPU FX | 1280 × 720 | 124.1 | 10.4 ms |
| Edge | WebGPU FX | 1920 × 1080 | 86.3 | 15.6 ms |

All eight runs retained eight opponents and reported zero WebGL errors. To reproduce in PowerShell with Playwright installed, run the following with other tests stopped.

```powershell
$ErrorActionPreference='Stop'
$env:WIDTHS='1280,1920'
$env:CAMERA='trackside'
$env:WEATHER='sunset'
foreach($channel in 'chrome','msedge'){
 $env:BROWSER_CHANNEL=$channel
 foreach($level in 'high','gpu'){
  $env:QUALITY=$level
  node tests/graphics-profile.cjs
  if($LASTEXITCODE){throw 'Benchmark failed'}
 }
}
```

## Checks

Across the test batches and rerun, all 246 distinct Chrome tests and 54 targeted Edge tests passed. The Chrome count includes 19 simulation and multiplayer checks with Edge peers for private matches. The rerun covered 86 Chrome checks, including Commander, both campaigns and the new graphics tests.

[Realism tests](realism.test.cjs) cover landscape reloads, paused changes, moving hubs, front and rear lamp colors, the skyline's effect on rendered pixels, texture disposal, map resets and motion preferences.

The first Commander trial exposed a change in gameplay randomness. Rebuilding the vapor mesh on deployment consumed 16 random values for Three.js object IDs. The mesh now survives map changes and is attached only in Depot 07. Replaying the same seeded run on the previous and updated builds reached the perk screen at 82.33 seconds with 15 kills and identical random consumption.

An offline upgrade trial started Phase 22 and installed the new 86-asset cache during play. The live run continued on the old version. The next launch worked offline with Night Relay records, Iron Dawn medals, a saved vehicle design, a Frontline score and the prior Rain setting. The test then selected Sunset and WebGPU FX, played an Iron Dawn mission and confirmed those settings on a second offline launch.

Desktop and touch checks used 1366 × 768, 844 × 390 and 568 × 320. A separate Chrome run forced WebGL 1, started a landscape match in Sunset and switched through all four WebGL presets with the HDR effects disabled. Phone sizes used touch emulation. Physical phone performance, Safari and Firefox remain unverified.
