# Phase 22 · Storm and moving reflections

## Playing

Choose Depot 07, Storm and Trackside. Drive past a warehouse lamp, then switch to Chase while paused. The road picks up the vehicle and the bright marks beneath each lamp move with the viewpoint. High is enough to see the new lighting. WebGPU FX adds diffraction around small bright sources and refracting droplets at the edges of close views.

- High, Ultra and WebGPU FX share the Three.js scene. HDR views reconstruct reflected rays from the camera projection and depth buffer, using a mask written into the road material’s alpha. There is no second scene render during play. Screen-space reflections fade at edges and cannot reproduce off-camera vehicles. The static menu still uses a cached mirror on the two fixed maps.
- Each arena’s fixtures supply the positions for the illuminated mist, reflected highlights and local light on the paint. One instanced mesh draws the shafts. Each shader samples up to four nearby fixtures. Low and Medium retain the simpler lighting and can use Storm.
- The additional WebGPU work uses the existing highlight textures and the game’s weather clock. The tactical view and overhead cameras omit lens droplets. Reduced motion or Reduce camera shake also disables them. The HUD and touch controls stay separate.

## Driving benchmark

[Graphics profile](graphics-profile.cjs) on Windows, headless Chrome and Edge, AMD Radeon Graphics (0x1681). The test drove on wave 30 in Depot 07 with eight active opponents, repeated explosions and adaptive resolution disabled. It measured 180 frames per case after 50 warm-up frames. These are individual short runs. The 95th percentile includes browser scheduling and is not a direct GPU timing measurement.

| Browser | Graphics | Resolution | Mean FPS | p95 frame time |
|---|---|---|---:|---:|
| Chrome | High | 1280 × 720 | 128.6 | 10.1 ms |
| Chrome | High | 1920 × 1080 | 95.9 | 13.9 ms |
| Chrome | WebGPU FX | 1280 × 720 | 123.3 | 9.4 ms |
| Chrome | WebGPU FX | 1920 × 1080 | 68.1 | 21.4 ms |
| Edge | High | 1280 × 720 | 149.4 | 7.8 ms |
| Edge | High | 1920 × 1080 | 89.8 | 14.8 ms |
| Edge | WebGPU FX | 1280 × 720 | 116.9 | 11.8 ms |
| Edge | WebGPU FX | 1920 × 1080 | 74.6 | 19.2 ms |

All eight runs retained eight opponents and reported zero WebGL errors. High gave the better frame rate in both browsers at 1080p. WebGPU FX remains optional.

To reproduce with Playwright installed, run in PowerShell with other tests stopped.

```powershell
$ErrorActionPreference='Stop'
$env:WIDTHS='1280,1920'
$env:CAMERA='trackside'
$env:WEATHER='storm'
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

The complete Chrome run passed 242 tests across 62 files. This includes 219 existing core and graphics checks, 19 simulation and private multiplayer checks, and four Storm tests. Edge passed 50 targeted tests covering graphics, device recovery, cameras, touch controls, offline operation and related systems. The counts exclude reruns and the separate trials below.

[Storm tests](storm.test.cjs) cover landscape settings and pause, reflection capture invalidation, lamp counts after map changes, the wet-road pixel contribution during play and the protected center of the WebGPU lens. Desktop and emulated touch checks at 1366 × 768, 844 × 390 and 568 × 320 covered deployment, first-wave play, pause and switching from Trackside to Chase.

A private match paired a Chrome desktop host on default settings with a landscape Edge guest on Storm and WebGPU FX. Both clients completed the match and entered a rematch with their own settings. A separate check confirmed that reduced motion, Reduce camera shake and the overhead camera each disabled the lens droplets.

A separate offline migration trial started a Phase 21 game, installed the 85-asset update during play and closed the old run. The next launch was offline and kept Night Relay records, Iron Dawn medals, a saved design, a Frontline score and the previous Rain preference. Switching to Storm with WebGPU FX, playing an Iron Dawn mission and reopening offline preserved the new settings.

Phone sizes used touch emulation. Physical phone performance, Safari and Firefox remain unverified.
