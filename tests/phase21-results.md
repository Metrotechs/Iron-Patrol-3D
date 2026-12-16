# Phase 21 · Battlefield lighting and WebGPU FX

## Recommendation

Keep WebGL as the default and offer WebGPU FX as an optional visual upgrade. The game still has a single simulation, scene, camera and input path. This experiment measures the cost of adding effects to the existing renderer. It cannot predict the performance of a future native WebGPU scene renderer.

**Try it** in Depot 07 at night. Choose High and drive alongside a warehouse. Switch to WebGPU FX from Pause to compare the glow around the yard lights and the texture of the pavement. Use the same map, camera and render scale.

## What changed

- [Field lighting](../js/field-lighting.js) adds two beams to the selected vehicle, haze near the lenses and reflected light from nearby explosions. The beams move with the chassis and stop at solid footprints. The mesh shares the existing flash timers, respects explored areas and uses one extra WebGL draw when visible. Low and Medium retain the original lighting.
- [WebGPU FX](../js/gpu-fx.js) starts only on request. It [copies the completed WebGL canvas](https://developer.mozilla.org/en-US/docs/Web/API/GPUQueue/copyExternalImageToTexture) in the same frame. The [WGSL filters](../js/gpu-finish.js) extract highlights at quarter width and height, diffuse them at one eighth and one sixteenth, then composite at scene resolution. The final pass sharpens midtones at lower render scales and limits contrast around dark outlines. HUD elements and touch controls stay at their original resolution.
- If WebGPU is missing, slow to initialize or [lost during a run](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/lost), the existing WebGL canvas stays available. Switching presets releases the extra canvas, device and textures. The game saves WebGPU FX after the first successful frame.

## Measurements

The [renderer benchmark](renderer-profile.cjs) uses Depot 07, seed 42, Night at 1280 × 720. It freezes gameplay and renders a fixed view with the same camera, vehicle counts and resolution across the three presets. Classic has eight visible opponents. Frontline shows 24 allies and 24 opponents using distant vehicle batching. The two scenes have different geometry and draw counts, so compare presets within one scene and browser.

Each number is the median of three runs with 60 warm-up frames and 240 timed frames per run. Times measure the interval between frames, including browser scheduling. The 95th percentile (p95) shows how long the slower frames took. Lower frame times are better. Frame rates clustered around a ceiling of 144 FPS in the lighter cases. The WebGL draw count excludes the WebGPU copy, three compute dispatches and final draw. All tested modes reported zero WebGL or browser errors.

| Browser | Scene | Phase and preset | FPS | Mean ms | p95 ms | WebGL draws |
|---|---|---|---:|---:|---:|---:|
| Chrome | Classic | 20 High | 143.4 | 6.97 | 8.20 | 726 |
| Chrome | Classic | 21 High | 135.5 | 7.38 | 9.80 | 727 |
| Chrome | Classic | 21 WebGPU FX | 116.1 | 8.61 | 11.60 | 727 |
| Chrome | Frontline | 20 High | 144.0 | 6.94 | 7.20 | 379 |
| Chrome | Frontline | 21 High | 144.0 | 6.94 | 7.20 | 380 |
| Chrome | Frontline | 21 WebGPU FX | 143.9 | 6.95 | 7.30 | 380 |
| Edge | Classic | 20 High | 144.0 | 6.94 | 7.10 | 726 |
| Edge | Classic | 21 High | 143.4 | 6.97 | 7.70 | 727 |
| Edge | Classic | 21 WebGPU FX | 142.8 | 7.00 | 8.20 | 727 |
| Edge | Frontline | 20 High | 144.0 | 6.95 | 7.20 | 379 |
| Edge | Frontline | 21 High | 144.0 | 6.94 | 7.10 | 380 |
| Edge | Frontline | 21 WebGPU FX | 144.0 | 6.94 | 7.20 | 380 |

The clearest cost appeared in Chrome Classic. Enabling WebGPU FX moved the median from 135.5 to 116.1 FPS, about 14% lower. The median p95 interval rose from 9.8 to 11.6 ms. Edge Classic was near the frame ceiling either way. In Frontline, the medians for all three variants were within 0.1 FPS of 144 on both browsers.

Short runs varied, particularly on Chrome Classic. Its Phase 20 High samples ranged from 101.6 to 144 FPS, Phase 21 High from 131.4 to 144 and WebGPU FX from 106.3 to 132.8. These results support keeping FX optional. They do not establish a precise cost for the additional WebGL lighting or a performance advantage for WebGPU.

Chrome 159.0.8154.59 used AMD Radeon Graphics (RDNA 2). Edge 159.0.4402.55 used a Radeon RX 7600S (RDNA 3). Both ran headless on the same Windows machine. Different adapters limit comparisons between browsers. These short, fixed scenes do not measure sustained combat, CPU simulation or phone performance.

### Reproduce

With Playwright installed as described in the [README](../README.md), run the following in PowerShell. Point `BASELINE_DIR` to an unmodified export of [Phase 20](https://github.com/Metrotechs/Iron-Patrol-3D/commit/8f50544a07ba87b855e4b623b3889f8936e6e734), or omit it for Phase 21 only. Close competing test sessions first.

```powershell
$env:BASELINE_DIR='../phase21-pristine'
$env:WARMUP='60'
$env:FRAMES='240'
foreach ($round in 1..3) {
  foreach ($channel in 'chrome','msedge') {
    $env:BROWSER_CHANNEL=$channel
    node tests/renderer-profile.cjs
  }
}
```

## Verification

**238 distinct tests passed per browser** in Chrome and Microsoft Edge on Windows. Each ran 210 existing gameplay and presentation tests, 19 simulation and multiplayer tests, and nine new graphics tests. Counts exclude reruns, the separate migration check and benchmarks.

- [Lighting](field-lighting.test.cjs) checked two bright lanes against the center gap, wall clipping, selected vehicles, dusk transitions, reduced motion, hidden explosions, bounded buffers and clean restarts.
- [Shader tests](gpu-finish.test.cjs) sampled actual pixels for orientation, halo falloff, nighttime and snow response, sharpening, black outlines and resize behavior down to a 1 × 1 target. Texture counts returned to zero after disposal.
- [Integration tests](webgpu.test.cjs) covered a missing API, failed and late requests, timeouts, a failed compilation and copy, preference restoration, a sleeping menu, adaptive resolution and a live campaign. Destroying a real WebGPU device mid-mission returned to WebGL High and allowed the player to continue, pause and enable FX again.
- A separate Chrome upgrade test installed the 84-asset Phase 21 cache during a Phase 20 run. The old run kept its build. Offline launches preserved Night Relay times, Iron Dawn medals, the next mission, a vehicle design, a Frontline score and graphics preferences. WebGPU FX also worked offline.

An additional private match paired a desktop Chrome host using the default WebGL preset with a touch-emulated Edge guest using WebGPU FX. Orders, construction, the victory result, rematch, disconnection and the host’s return to solo worked across the two settings. Menu, pause and FPS display checks also included a 568 × 320 landscape viewport.

Touch and orientation checks used browser emulation. Direct multiplayer checks ran on the same computer. Physical phones, Safari, Firefox, battery life and connections across separate networks remain unverified.
