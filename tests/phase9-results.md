# Phase 9 gameplay checks

## Boss rotation and camera views

The [browser suite](../README.md#browser-regression-tests) checks the wave opener, boss identity, warnings, damage attribution and model reuse through wave 40. The four bosses repeat in the same order after wave 20. Restart clears the pool.

- Each boss began a warning in Overhead. The test then selected each of the four camera views at 30, 60 and 120 simulation steps per second. The expected attack finished in all 48 cases, including when the boss went offscreen.
- In separate trials, a boss behind the Chase camera could not start a warning. Moving behind cover after a warning prevented damage. Moving out of Frost Warden’s circle left the marker in place and avoided the hit.
- The tests also cover keyboard choices and skipping, landscape touch input at 568 × 320 and 844 × 390, and offline play through an upgrade into Switchback’s wave. Phone checks use browser emulation.

## Upgrades and progression

The upgrade tests cover all six ranked choices, both ranks, all three temporary boosts, skipping a choice and redeploying. A wall blocks Magnet pickups and prevents stationary use of Momentum. The upgrade screen rounds fractional armor up to match the HUD.

A separate accelerated Chrome run played waves 1–30 continuously in Depot 07 with map seed `0000002A`. It used the profiler’s circular driving pattern, selected each column in turn starting with Recovery, and used stored repairs when missing at least 30 armor. Normal damage, pickups and wave timers stayed active. Rendering was sampled during the run.

The run reached wave 31 with 402 enemies defeated, six boss encounters, ten choices and 93,950 points. Redeploy returned to wave 1 with 100 armor, no upgrades and no active enemies or projectiles. This is one automated route. A human playthrough may differ substantially.

## Isolated wave checks

`node tests/profile.cjs` ran with `HZ` set to 30, 60 and 120. The profiler replenishes armor to keep each sample running. Values below are seconds of simulated play until each wave cleared.

| Wave | Encounter | 30 Hz | 60 Hz | 120 Hz |
|---|---|---:|---:|---:|
| 1 | Opening | 7.93 | 14.65 | 14.43 |
| 5 | Foundry King | 16.77 | 19.58 | 15.88 |
| 10 | Switchback | 20.83 | 22.22 | 29.76 |
| 15 | Frost Warden | 29.33 | 26.80 | 19.69 |
| 20 | Tempest | 31.10 | 23.80 | 20.93 |
| 25 | Foundry King | 18.93 | 30.77 | 31.84 |
| 30 | Switchback | 24.33 | 25.83 | 21.47 |

All 21 samples cleared. After each of the three restarts, the renderer returned to its warmed baseline of 129 geometries and 22 textures. These are object counts. The simulation step rates do not measure device frame rates.
