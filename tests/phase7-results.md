# Phase 7 performance and offline checks

## Coverage

- All 52 browser tests passed in both Google Chrome and Microsoft Edge. Coverage includes the earlier gameplay, graphics, audio and touch checks.
- A test under the original project URL simulated a browser install prompt, downloaded two successive releases, verified that an active run kept its original files, and opened a new tab offline. Cleanup left another app’s cache intact. A separate temporary Chrome profile reported no installation eligibility errors. No native home-screen installation was performed on physical hardware.
- Simulated slow frames reduced the drawing buffer in steps to 70% per axis. Sustained recovery restored full resolution. The CSS viewport and aiming coordinates stayed fixed. A single long frame did not trigger a resize.
- The daylight menu, pause, perk and game-over views stopped rendering while idle. Resizing and changing the weather redrew the paused scene without advancing the run. Backgrounding suspended the audio context and cleared held inputs.
- In the HUD test, 120 updates over one second of movement produced 15 minimap draws. Holding the HUD steady for another 120 updates caused zero observed DOM mutations.
- Four groups of eight opponents of one type reused the same eight models. The pool can retain unused geometries until a different role needs a slot or a new run begins. Isolated waves 1, 5, 10, 20 and 30 finished in the profiler. Restart restored the original arena, 123 geometries and 20 textures. These counters do not measure GPU memory in bytes.

## Fixed-resolution comparison

Each result is the median of three runs of `node tests/graphics-profile.cjs` on the same AMD Radeon Graphics system in headless Chrome. The baseline was the landscape mobile release. Phase 7 disabled adaptive resolution for the benchmark. Both builds used High, daylight, Depot 07, wave 30 and eight opponents. Each width had 50 warm-up frames and 180 measured intervals.

| Resolution | Previous FPS (range) | Phase 7 FPS (range) | Previous p95 | Phase 7 p95 |
|---|---:|---:|---:|---:|
| 1280 × 720 | 92.0 (91.8–123.2) | 141.9 (135.7–142.3) | 13.2 ms | 8.9 ms |
| 1920 × 1080 | 100.2 (76.2–112.8) | 119.8 (118.5–121.2) | 12.8 ms | 11.3 ms |
| 2560 × 1440 | 82.7 (66.2–83.3) | 83.4 (82.6–87.8) | 16.1 ms | 15.9 ms |

Frame rate varies with system load, display timing and camera position. These short desktop samples do not measure phone performance, battery life or thermal throttling. The 95th percentile frame time describes the slow end of the sample, with lower values indicating steadier frame delivery.
