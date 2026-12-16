# Phase 17 · Frontline

## Browser checks

**187 distinct checks passed in each of Chrome and Edge** on Windows across the core, Frontline, multiplayer and focused regression runs. One Chrome navigation to the local HTML file timed out during the parallel run. All seven Commander control checks passed on the isolated rerun.

- Strategy, Skirmish and private matches start with six tanks and can field 24 per side. The tests cover all three maps, routes into corners, targeting, shared sight, formation spacing, production reservations, power, new wave sizes and returns to standard play and the campaign.
- A 180-second Redwing economy test kept all units alive to check the limit, including queued units. Redwing paid for two factories, held back a garrison, sent multiple raids and reached 24 vehicles.
- Three additional scripted Skirmishes used map seed 42, simulation randomness seed 17 and 30 steps per second. An Extractor, Plant and Factory supported repeated Patrol orders. The squad launched its first assault at 40 seconds and sent reinforcements. Redwing launched a raid on each map. The scripted attacks won in 67–68 game seconds. These trials exercise one opening and give no estimate of player win rates.
- Desktop, 844 × 390 and 568 × 320 landscape layouts covered roster paging, saving and replacing groups, repeated selection to center the view and returning from direct control. A replacement tank never inherited its predecessor’s group.
- Both browsers hosted a private LAN match with the other browser as a touch guest. Checks include 24 vehicles on each side, command validation, hidden contacts, version negotiation, reconnecting with a new invitation and rematches. These were local WebRTC sessions. Physical phones, internet peer connectivity, Safari and Firefox remain unverified.
- The offline test installs a new worker during a run, checks that the current game stays intact, then launches offline. The 71 cached assets include the distant models and group controls. The offline run enters Frontline, saves a group and then starts the campaign.
- A Chrome upgrade trial served the Phase 16 files, installed Phase 17 during a Skirmish and relaunched offline. The saved standard score of 305 and best time of 112 seconds were preserved. Frontline began with an empty record.

## WebGL measurements

The same tactical view of 48 vehicles in [fleet.test.cjs](fleet.test.cjs) used **457 draw calls and 185,614 triangles** with distant models, compared with **2,904 calls and 650,158 triangles** at full detail. Both browsers measured the same counts. The 84% drop in draw calls and 71% drop in triangles describe this view only. The close-up driver model and boss models keep their full detail.

[frontline-profile.cjs](frontline-profile.cjs) runs live combat on Depot 07 with 24 vehicles per side. It gives them extra health so the workload lasts, keeps the camera over the same road, disables adaptive resolution and adds an explosion every 45 frames. Chrome sampled 180 animation frames per viewport after 50 warm-up frames on Windows with AMD Radeon graphics. All three samples finished with 48 vehicles and no WebGL errors.

| Viewport | Quality | Buffer width | Mean FPS | Mean ms | 95th percentile ms | Longest ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1280 × 720 | High | 1280 | 126.8 | 7.89 | 9.8 | 22.4 |
| 1920 × 1080 | High | 1920 | 112.2 | 8.91 | 11.6 | 12.7 |
| 844 × 390 touch emulation | Medium | 1266 | 139.6 | 7.16 | 8.9 | 10.8 |

These short runs depend on local hardware and browser load. The touch viewport used the same desktop GPU. It cannot predict frame rates on a physical phone.

## Classic comparison

The eight-opponent [Classic benchmark](graphics-profile.cjs) varied considerably. A first High run at 1080p measured 127.8 FPS before the update and 84.1 FPS afterwards. Repeating in Phase 16, Phase 17, Phase 17, Phase 16 order gave the following averages on the same PC.

| Version | 1280 × 720 | 1920 × 1080 |
| --- | ---: | ---: |
| Phase 16 | 96.2 | 82.8 |
| Phase 17 | 65.5 | 80.4 |
| Phase 17 | 87.1 | 101.4 |
| Phase 16 | 80.9 | 86.0 |

Both versions showed occasional long frames at 720p, up to 213 ms on Phase 16 and 239 ms on Phase 17. The runs overlap and do not establish a consistent performance change in Classic. All runs reported zero WebGL errors.
