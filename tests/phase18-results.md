# Phase 18 · Vehicle design and Lab modules

## Coverage

**202 distinct checks passed in Chrome and 202 in Microsoft Edge** on Windows. The core suite, production and offline checks, renderer tests and private match tests ran in groups. Repeated checks are counted once per browser. The touch tests used browser emulation. Physical phones, Safari, Firefox and internet peer connectivity remain unverified.

- [Catalog and gameplay](design.test.cjs) checked all 27 hull, drive and kit combinations. A locked project spent no ore. A queued design survived a change to the draft. Power loss suspended work and cancellation returned the unused ore. Assembly, Armor and wave upgrades applied once. Scout with Sprint and Beacon had 44 sight, with a tested point inside and outside its radius.
- Mender waited for five seconds after a hit, restored 2 HP per second in command and direct control, stopped at maximum HP and left destroyed units inactive. The multiplayer simulation used the same recovery rule.
- The [workshop checks](design-controls.test.cjs) exercised saving and loading, switching directly to the correct research page, returning to the original factory, queuing, canceling, building and driving. They covered 1280 × 720 desktop and 844 × 390 and 568 × 320 touch controls. A sweep of 13 landscape layouts also checked the four workshop pages for clipped and covered controls, including safe areas.
- Saved favorites survived a browser reload. Invalid IDs, cross-hull entries and stored stats were ignored. Research started fresh. The Night Relay campaign kept the original stock vehicles and research paths.
- The [offline test](offline.test.cjs) verified installation and replacement of the 75-asset cache, then opened the designer, changed parts, inspected stats and saved a blueprint without a connection. An additional Chrome trial installed the Phase 18 worker during an active Phase 17 Frontline match. The new version launched offline with the existing Frontline score, best time and campaign progress intact.

## Private matches

[Multiplayer checks](design-duel.test.cjs) ran with Chrome hosting and Edge joining, then with Edge hosting and Chrome joining, over local WebRTC. The host checked research, part IDs, resource costs, queues and recovery. A landscape guest built a 210 HP Guardian with Bulwark and Mender. The opponent saw the correct model when it came into view. The next round started without the previous research.

Four additional local matches paired Phase 17 and Phase 18 in Standard and Frontline with each version hosting. The new controls stayed hidden and production accepted stock vehicles in all four matches.

## WebGL rendering

The [model tests](design-art.test.cjs) rendered all 27 previews. Each produced a distinct image with a transparent border. Cycling parts and closing the designer returned the geometry and texture counts to their original levels. A separate Chrome check sampled nine previews with WebGL 2 disabled.

| Fixed 48-vehicle view | Full detail | Distant models |
| --- | ---: | ---: |
| Draw calls, custom vehicles | 3,130 | 476 |
| Triangles, custom vehicles | 703,446 | 237,126 |
| Draw calls, stock vehicles | 2,904 | 457 |

Both browsers measured the same counts with 24 different custom combinations on each side. The 85% reduction in draw calls applies to that camera and scene. These counts do not predict frame rates on a phone. The preview renders only when the design changes. Initial shader compilation can cause a brief pause on first open.
