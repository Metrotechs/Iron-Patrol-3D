# Phase 8 environment checks

## Browser coverage

All 61 tests passed in Chrome and all 61 passed in Edge. The [test command](../README.md#browser-regression-tests) includes nine new cases for the environment. Checks include the following.

- Rendered pixel comparisons detected two tread marks with a gap between them, material-specific fading, snow cover and moving cloud shadows in all three arenas.
- Day cycle returned to its starting light and shadow angle after 180 simulated seconds. Pausing froze the weather. Restarting restored daylight at the start of the cycle.
- Fences and crates broke on contact and nearby blasts. Seeded obstacles and movement routes were unchanged. One and eight burning wrecks used the same number of draw calls.
- Landscape touch controls, rotation, pause, saved settings, offline startup and update behavior passed. A separate WebGL 1 fallback and WebGL 2 smoke test ran Switchyard 12 with the new conditions.
- On localhost, the original Phase 7 files stayed active while the new build downloaded. After closing the game and disconnecting the browser, the next launch used the Phase 8 cache. It retained Switchyard 12, seed `0000002A` and Rain. Snowfall and Day cycle were both selectable offline.
- The accelerated simulation in `node tests/profile.cjs` completed isolated waves 1, 5, 10, 20 and 30. Restart restored the same map and the warmed counts of 129 geometries and 22 textures. These counters measure objects. They do not measure GPU memory in bytes.

## Graphics samples

The benchmark ran in headless Chrome on AMD Radeon Graphics using `node tests/graphics-profile.cjs`. It used Depot 07, wave 30, eight opponents, 50 warm-up frames and 180 timed intervals per width. Adaptive scaling was disabled. The p95 column gives the 95th percentile frame time. Higher values indicate slower frames.

Daylight results on High are medians from three launches. The first 720p sample included one 162.2 ms interval.

| Resolution | Median FPS | FPS range | Median p95 |
|---|---:|---:|---:|
| 1280 × 720 | 146.3 | 109.9–155.0 | 9.1 ms |
| 1920 × 1080 | 132.5 | 105.1–133.4 | 10.4 ms |
| 2560 × 1440 | 89.1 | 87.8–90.6 | 15.1 ms |

The following are single samples. Each condition started in a fresh browser. Day cycle was in its daylight portion during the timed sample. The lighting tests separately sampled sunset, night, sunrise and the end of the cycle.

| Condition | 1080p High FPS | p95 | Landscape Medium FPS | p95 |
|---|---:|---:|---:|---:|
| Rain | 117.5 | 10.4 ms | 161.2 | 7.6 ms |
| Snowfall | 105.1 | 12.3 ms | 153.3 | 8.5 ms |
| Day cycle | 110.3 | 10.7 ms | 80.3 | 14.5 ms |

The landscape run used the same workload with Chrome touch emulation at 844 × 390, device scale factor 2, and a 1266 × 585 drawing buffer. Both columns used the desktop GPU. Physical phone performance, temperature and battery life were not measured. Short samples vary with system load and browser timing.
