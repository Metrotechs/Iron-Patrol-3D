# Iron Patrol – Phase 5 WebGL checks

## Browser and gameplay checks

- All 34 browser tests passed in both Chrome and Edge. The suite covers the previous four phases plus changing presets during a run, restoring settings, invalid saved values, missing float render targets, repeated shadow and render target changes, pausing weather, bounded debris, suspension and restart cleanup.
- The local HTTP preview passed a Chrome smoke test with WebGL 2, then with WebGL 2 disabled. Both runs entered Switchyard 12 at night, reached the first enemy, moved, paused, switched to Low and resumed. Neither run reported browser or WebGL errors.
- The isolated wave profiler completed waves 1, 5, 10, 20 and 30 on Depot 07 with seed `0000002A`. After a forced loss and restart, Three.js reported the same 107 geometries and 18 textures as the warmed baseline. Object counts do not measure total GPU memory. This check covered individual waves and restart, without repeating the Phase 4 twenty-minute endurance run.

## Rendering performance

The target is 60 FPS, or 16.7 ms per frame. These samples used headless Chrome on AMD Radeon Graphics through ANGLE and Direct3D 11. Run `node tests/graphics-profile.cjs` from the repository root with the [benchmark options](../README.md#graphics-benchmark). Each preset and weather combination starts a fresh session. The action continues between widths in the same session.

The fixture uses wave 30 upgrades, eight durable enemies, continuous movement and repeated explosions. Each width has 50 warm-up frames and 180 measured animation intervals. All samples rendered at the listed resolution with eight opponents and no WebGL errors. The 95th percentile is the frame interval met by 95% of frames in the sample. The longest frame includes any browser or operating system stalls.

| Preset | Conditions | Resolution | Average FPS | Mean (ms) | 95th percentile (ms) | Longest (ms) |
|---|---|---:|---:|---:|---:|---:|
| Low | Dust storm | 1280 × 720 | 114.5 | 8.73 | 11.1 | 55 |
| Medium | Night | 1920 × 1080 | 90.1 | 11.09 | 13.7 | 77.4 |
| High | Daylight | 1280 × 720 | 97.3 | 10.28 | 13.4 | 19.7 |
| High | Daylight | 1920 × 1080 | 95.7 | 10.45 | 12.8 | 17.4 |
| High | Daylight | 2560 × 1440 | 82.7 | 12.09 | 15.2 | 35.8 |
| High | Rain | 1920 × 1080 | 85.8 | 11.65 | 14.3 | 16.3 |
| High | Rain | 2560 × 1440 | 74.3 | 13.45 | 16.6 | 61 |
| Ultra | Daylight | 2560 × 1440 | 75.3 | 13.27 | 16.7 | 20 |
| Ultra | Daylight | 3840 × 2160 | 45.2 | 22.13 | 33.7 | 52.1 |

**High is the default.** Its 1440p samples met the average target in daylight and rain. Rain reached 61 ms on the slowest frame. Ultra at 4K missed the target on this machine. These short samples vary with scene, browser scheduling, GPU and display. They do not guarantee the same frame rate on another machine.
