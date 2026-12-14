# Iron Patrol – Phase 4 performance checks

## Desktop target

The target is **60 frames per second at 1280 × 720**, with a 16.7 ms average frame interval. Track the 95th percentile separately to catch stutters. These checks used headless Chrome on the local AMD Radeon GPU with Direct3D 11. Different displays, resolutions and other programs using the GPU affect timing.

## Checkpoint comparison

Each checkpoint starts on Depot 07 seed `0000002A` with the corresponding upgrades and a fresh vehicle at the center. The test drives in a circle, favors visible opponents and restores armor after each hit. It counts all incoming damage, including amounts above the normal armor limit. The baseline uses the previous timing, wave and upgrade rules on the same seeded terrain. A test-only replay of the old progression supplied the final baseline after a lethal hit stopped the original fixture.

These are isolated, scripted samples. Each run takes a different path once the timing or roster changes. They cannot predict how hard a wave feels to a player. “Last” includes the fight with the final opponent after the queue empties. Duration excludes the break after a clear.

| Wave | Rules | Seconds | Last (s) | Damage | Peak enemies | Peak projectiles | Peak kits | Peak particles | Peak geometries | Upgrade meshes |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Before | 13.50 | 6.88 | 0 | 2 | 5 | 1 | 85 | 97 | 0 |
| 1 | Phase 4 | 17.03 | 10.92 | 0 | 2 | 7 | 0 | 119 | 95 | 0 |
| 5 | Before | 15.13 | 1.43 | 35 | 7 | 43 | 1 | 164 | 141 | 9 |
| 5 | Phase 4 | 19.08 | 2.98 | 24 | 7 | 45 | 1 | 178 | 143 | 9 |
| 10 | Before | 18.55 | 0.77 | 49 | 8 | 77 | 1 | 249 | 159 | 18 |
| 10 | Phase 4 | 25.93 | 4.80 | 55 | 7 | 93 | 3 | 227 | 166 | 18 |
| 20 | Before | 31.43 | 4.05 | 0 | 9 | 119 | 6 | 336 | 181 | 28 |
| 20 | Phase 4 | 19.08 | 0.82 | 30 | 6 | 108 | 5 | 307 | 152 | 19 |
| 30 | Before | 43.45 | 10.55 | 262 | 7 | 182 | 10 | 416 | 171 | 38 |
| 30 | Phase 4 | 22.83 | 1.80 | 30 | 7 | 104 | 5 | 236 | 160 | 19 |

The largest changes are at waves 20 and 30. At wave 30 the vehicle carries 19 upgrade meshes instead of 38. Peak projectiles fell from 182 to 104. The early checkpoints were slower in this sample. Future playtests should check whether tracking the final opponent feels slow, especially on wave one.

### Frame timing

The checkpoint script advances at 60 steps per simulated second. It renders every half second plus a burst of 24 consecutive frames three seconds into each wave. CPU here includes the HUD and game updates on steps without a draw. The frame columns describe actual browser frame intervals during the burst. Renderer counts are sampled and may miss brief peaks. Each checkpoint used 10 loaded textures.

| Wave | Before CPU mean (ms) | Phase 4 CPU mean (ms) | Before frame mean (ms) | Phase 4 frame mean (ms) | Phase 4 frame p95 (ms) |
|---:|---:|---:|---:|---:|---:|
| 1 | 0.088 | 0.102 | 9.78 | 10.92 | 7.3 |
| 5 | 0.126 | 0.140 | 8.22 | 8.20 | 8.8 |
| 10 | 0.129 | 0.129 | 6.77 | 6.97 | 7.2 |
| 20 | 0.112 | 0.156 | 6.94 | 7.00 | 7.1 |
| 30 | 0.110 | 0.147 | 6.94 | 6.79 | 7.3 |

Short bursts can include a single slow first draw that affects the mean more than the 95th percentile. The CPU measurements do not justify replacing the collision or rendering system.

## Frame-rate consistency

In ten seconds of continuous input at the highest tier, the rapid system originally emitted 150, 200 and 200 events at 30, 60 and 120 updates per second. Keeping the fractional time left after each cooldown changed that to **231, 232 and 232**. The main system produced 54 volleys at all three rates. The four-second driving test covered 28.41, 28.51 and 28.55 world units. The current variable time step stays in place. These checks measure specific controls and do not imply deterministic combat replays.

Real-time runs with browser frame pacing, live audio synthesis and muted output completed both checkpoints at all three requested rates. These tests scheduled frames through the browser without changing the physical monitor's refresh rate. Actual rates varied. The 30 and 60 Hz rows use the repeat samples with other test browsers closed.

| Requested rate | Wave 1 mean / p95 (ms) | Wave 30 mean / p95 (ms) | Wave 30 observed fps |
|---:|---:|---:|---:|
| 30 Hz | 35.41 / 35.3 | 34.00 / 35.2 | 29.4 |
| 60 Hz | 17.75 / 21.0 | 17.16 / 21.0 | 58.3 |
| 120 Hz | 10.05 / 14.1 | 9.22 / 13.9 | 108.5 |

## Continuous play and restart

Two continuous automated Depot 07 runs lasted 20 wall-clock minutes each. The first reached wave 41 before the cooldown change. The second included the change and live audio synthesis and reached wave 42. It took 102,022 frames over 1,200.02 seconds, averaging 11.76 ms per frame. Browser tests ran concurrently during parts of both runs. Five waves on the second run averaged above the 16.7 ms target. The slowest wave averaged 18.26 ms, and the highest wave p95 was 31.6 ms. High-refresh performance is not guaranteed.

The second run peaked at 8 opponents, 134 projectiles, 12 repair kits, 310 particles, 169 geometries and 10 textures. The compact loadout fit its panel. Each forced loss and redeploy returned to wave one, full armor, the same terrain and **83 geometries and 10 textures**. All four active entity lists were empty. These counts do not capture every allocation in the browser.

## Switchyard and regression checks

Both 20-minute runs exercised Depot 07. Switchyard 12 was added after the opening playtest was confirmed. In a separate accelerated run on Switchyard seed `0000002A`, the scripted driver used normal armor, selected Handling, scored 5,850 points and entered wave six after 30 kills. The 32 route checks reached an open approach or clear attack within 15 seconds. Ten repeated Switchyard resets kept renderer counts stable.

The final 31 tests passed in both Chrome and Edge. Each browser checked 50 seeded openings per combination of three arenas, two viewport sizes and two movement modes. All 600 openings per browser showed the first contact within half a second of wave start, excluding deployment, and none registered a hit before the warning interval. Automated checks cannot assess subjective difficulty or audio quality.
