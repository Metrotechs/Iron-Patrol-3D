# Phase 32 · Air Superiority

## Try a sortie

1. Start Strategy on Depot 07. Tap **Orders → Air Ops → Launch Falcon**. Choose **Patrol** and tap the minimap to set the far end of the route.
2. Open Air Ops again and choose **Flight cam**. Tap **Exit flight** to return to command view. On desktop, **V** opens Air Ops and **Esc** cancels a pending order.
3. Build a helipad and queue a Viper in **Production**. Select it in **Flight**, choose **Strike** and tap an enemy. Move it back to the powered helipad to repair.
4. Watch for the enemy scout warning. Protect extractors with a SAM or station a Jammer nearby to disrupt its report.
5. In Commander, try a Viper without base building. Leave Air Ops unopened for a ground-only game.

## Checks

The [air suite](air.test.cjs) exercises the 568 × 320 touch layout, command routing, flight camera, pause, building placement controls, power, aircraft reservations, repairs, factory slots, supply attacks, radar, flares, jamming, scouting and fog, blocked and successful Condor drops, wreck cleanup, redeployment, Frontline Skirmish and rejection of air sites in private matches.

## Frontline workload

Run `$env:AIR='1'; node tests/frontline-profile.cjs` in PowerShell with Playwright and Chrome available. The profile deploys six patrolling aircraft alongside 24 friendly and 24 hostile ground vehicles. It uses 50 warm-up frames and 180 measured frames with explosions every 45 frames. Aircraft and tanks have extra health to keep the workload steady. Adaptive resolution is off.

| Chrome viewport | Quality | Buffer width | Mean FPS | 95th percentile frame time | Longest frame |
| --- | --- | ---: | ---: | ---: | ---: |
| 1280 × 720 | High | 1280 | 120.9 | 9.5 ms | 40.2 ms |
| 1920 × 1080 | High | 1920 | 109.3 | 12.5 ms | 17.7 ms |
| 844 × 390 touch emulation | Medium | 1266 | 137.3 | 8.4 ms | 21.9 ms |

All 54 units were present at the end of each sample, with zero WebGL errors. These short runs used a desktop GPU. Some frames exceeded 16.7 ms, and performance on physical phones will vary.
