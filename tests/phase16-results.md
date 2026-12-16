# Phase 16 campaign checks

## Browser coverage

The [browser tests](../README.md#browser-regression-tests) passed **173 distinct checks in each of Chrome and Edge** on Windows. The 165 existing checks and the focused 25-check run overlap by 17 tests. The latter covers all eight new campaign tests, including a continuous three-mission run, plus offline launch, graphics settings, private 1v1, Strategy and Skirmish.

## Operation Night Relay

- The campaign opens with Dead Air available and both later missions locked. The browser unlocks the next mission only after a win. A slower replay preserves the earlier best time. Exiting and retrying restore the intended battlefield without overwriting standalone solo records or the menu seed.
- All three 10.2-second openings run before the battle clock. The 6.8-second signoff plays after the final record is saved. Tests covered natural playback, touch and keyboard skips, reduced motion, the camera handoff, hidden projectiles, repeated endings and returning to the menu. Seven closing scenes started from a simulated final hit with no accumulating renderer resources.
- Objective checks cover relay order, leaving the ring before capture, camera centering, shared squad movement, a lost HQ, recovering power after the third wave and a single delivery of 180 ore. A continuous run uses the same simulation as normal play, including factory queues, game damage and enemy movement.
- A local update test served Phase 15, installed Phase 16 during Skirmish, then closed the old game and relaunched offline. The old Skirmish record remained and the new campaign started without a network connection.
- The mission selection screen was checked at desktop and landscape phone sizes, including 568 × 320 and simulated safe areas. The relay models returned geometry and texture counts to baseline across 18 create and clear cycles covering daylight, rain and night. Phone input and orientation tests used browser emulation. Physical phones, Safari and Firefox remain unverified.

## Mission trials

Thirty-six scripted Chrome trials ran at 30 simulation steps per second on the three fixed campaign maps. The trial seeds 0, 1, 42, 2026, 65535 and 4294967295 varied game randomness. Each trial had a 165-second limit. Results describe these particular orders, not expected player win rates.

| Mission | Opening orders | Wins | Losses |
| --- | --- | ---: | ---: |
| Dead Air | Move the full squad onto A, then B | 6 | 0 |
| Hold the Line | Start the waves early with only an extractor | 0 | 6 |
| Hold the Line | Start early with an extractor, plant and one sentry | 3 | 3 |
| Hold the Line | Same start, add a second sentry as ore allows | 6 | 0 |
| Last Broadcast | Build an extractor and send the initial squad immediately | 1 | 5 |
| Last Broadcast | Build an extractor, plant and factory, send six Patrols | 6 | 0 |

The yard sends three, four and five enemies through the rail crossings. These approaches replaced long random arrivals that left some matches waiting for distant enemies. Using the preparation window gives the two rigs time to bring more defenses online.
