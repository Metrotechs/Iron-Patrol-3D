# Phase 14 Skirmish checks

## Browser coverage

The [regression suite](../README.md#browser-regression-tests) passed 156 distinct checks in each of Chrome and Edge on Windows. The 141-test run and the 18-test follow-up overlap by three checks. The follow-up ran in the release folder.

A separate local upgrade test moved from the Phase 13 game to Phase 14 while a Strategy run was open. The active run stayed on the earlier code. A new offline launch preserved the old Strategy record and could play Skirmish. In seven additional headquarters victories and returns to the menu, the renderer returned to 112 geometries and 22 textures each time, with no Redwing obstacles or WebGL errors.

- The match tests cover ore spending, power loss, factory refunds, a six-vehicle limit, guarded deposits, reconstruction, loss of a site and switching back to Strategy. They also check that the rival garrison stays home until dispatch and can cross each arena.
- Combat checks cover projectile ownership, sentries, six separate destinations for a group order, a victory through ordinary squad damage and protection against a late hit reversing the result.
- Redwing model tests check shared geometry, independent faction colors, the HQ flag, reduced motion, draw calls and releasing resources.
- At 1280 × 720, 844 × 390 and 568 × 320, the browser tests find Redwing, issue an attack, pause, resume, stop the squad and redeploy. The records test checks that a later loss preserves the fastest win, even after reload. The offline check launches Skirmish and sends the squad to the rival HQ with the network disabled.
- A layout review covered nine desktop and eight touch sizes with side insets up to 58 pixels. The 800 × 600 desktop menu scrolls to the soundtrack and records. Phone coverage used Chromium touch emulation. Physical device performance, heat and battery use remain unmeasured.

## Match trials

Two scripted Chrome runs per arena and seed compared an immediate attack against waiting to build a six-tank squad. Both used normal starting resources, damage, enemy production and a 150-second limit. They used 30 simulation steps per second with seeds 0, 1, 42, 2026, 65535 and 4294967295.

- **Immediate attack** sent all three starting tanks to the rival HQ.
- **Build first** ordered an Extractor, Plant, Factory and Sentry, using nearby open sites where needed. It ordered three Patrols, then sent the full squad when six tanks were alive. It issued no additional orders after losses.

| Arena | Immediate wins | Build-first wins | Build-first losses | Still playing at 150 s |
| --- | ---: | ---: | ---: | ---: |
| Depot 07 | 0 | 5 | 1 | 0 |
| Switchyard 12 | 1 | 6 | 0 | 0 |
| Random field | 0 | 4 | 0 | 2 |

The two unfinished matches lost vehicles before the squad reached six. The script kept waiting for a full squad. These trials compare two opening sequences. They do not estimate a human player's win rate.
