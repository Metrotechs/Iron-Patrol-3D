# Phase 12 Strategy checks

## Coverage

The [browser suite](../README.md#browser-regression-tests) uses the packaged game in Chrome and Edge on Windows. Both browsers passed 123 distinct checks each. The 114-test regression run and a 21-test follow-up overlap by 12 tests. The follow-up exercised Strategy and offline play directly from the public repository checkout. Landscape phone tests use Chromium touch emulation. On-device battery life, thermal behavior and frame rate remain unmeasured.

- The starting-area checks cover all three arenas with seeds 0, 1, 42, 2026, 65535 and 4294967295. They verify a clear HQ footprint, open spaces for both rigs and a reachable first deposit.
- Economy tests check invalid and duplicate placements, cost and refunds, income after a power shortfall, power restoration, armor repairs, fog of war, free deposits after losing a building and separate score records. Repeated deployments check geometry, texture and scene counts.
- Construction tests cover simultaneous work, priority dispatch, interruption for repairs, movement through narrow spaces and rejecting sites that cut off access. Model checks cover shared geometry, dimensions, animation, effects and disposal.
- Combat tests cover perimeter arrivals, defenses, cover, the four boss patterns, upgrade breaks and HQ defeat. An additional approach check ran 192 arrivals across three maps and eight seeds with incoming damage disabled. Each reached a clear approach in under 19 simulated seconds.
- Desktop controls cover keyboard shortcuts, invalid placement, selecting, recycling and launching wave one early. Touch cases cover construction, preview confirmation, pause and switching between command and driving at 568 × 320 and 844 × 390. A separate layout sweep checked five desktop and eight touch sizes, with side insets up to 58 pixels.
- The offline test updates the game at a nested URL, opens a new tab with the network disabled, deploys each mode and queues an extractor with two rigs available.

## Simulation checks

Two additional construction sweeps covered 435 and 931 accepted projects across all arenas. The rigs completed all of them. The second sweep issued placement attempts every two thirds of a simulated second. These runs isolated construction from combat.

A scripted Chrome trial used map seed `0000002A` at 30 simulation steps per second with normal incoming damage. It submitted a fixed sequence of construction orders, adjusted blocked sites locally, left the tanks on automatic defense and selected the first upgrade offered. HQ loss ended each run.

| Arena | Wave reached | Opponents defeated | Tanks remaining |
| --- | ---: | ---: | ---: |
| Depot 07 | 9 | 64 | 3 |
| Switchyard 12 | 5 | 26 | 2 |
| Random field | 7 | 42 | 2 |

The trial checks progression and loss conditions. Player choices, terrain and timing can change the outcome.

The separate Classic profile cleared waves 1, 5, 10, 15, 20, 25 and 30 with the driver kept alive. Restart restored the original 129 geometries and 22 textures, with no remaining gameplay objects or reported WebGL errors.
