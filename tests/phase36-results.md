# Phase 36 · Combat realism

## Visual checks

- At Depot 07 in Trackside, fire into the steel loading doors. Check for narrow sparks moving away from the surface, a brief contact cloud and a lasting impact scar. A hit near the windows should throw thin shards of glass.
- At night, destroy a tank. Watch the dust spread below the fireball, the bent plates tumble and the smoke drift after the flash. Check the loose tread links, tipped gun, engine fire and embers. A boss that throws its turret should have an empty turret ring.
- Destroy a factory in Strategy. The route opens immediately. The panels settle into low rubble, which cools and disappears within six seconds unless recycled earlier. Smoke should be lighter in command view.

## Automated checks

[Combat realism](combat-realism.test.cjs) covers desktop and landscape effects, 100 overlapping bursts, smoke drift, expiry, restart, impact cooling, reduced shake, wreck reuse and hidden buildings. [Cinematic combat](cinematic-combat.test.cjs) checks the boss sequence, the original damage event and the complete panel geometry, shadows and disposal of all twelve structures including the four Air Ops buildings.

A single draw handles drifting soot, pressure dust and shell impact puffs. One more handles low rubble. Wrecks still share four draws. Touch mode caps active smoke sources at five explosions and five impacts. Desktop caps them at ten explosions and twelve impacts. These are visual limits only.

## Chrome performance

The [Frontline profile](frontline-profile.cjs) used `AIR=1` with 24 allied tanks, 24 opponents, six patrolling aircraft and an explosion every 45 measured frames. The Trackside test used Depot 07 at night with regular waves delayed and a new wreck and explosion near the camera every 45 frames, including warm-up. Six wrecks were present at the end. Each test used a fixed drawing size, 50 warm-up frames and 180 measured frames.

| View | Quality | Mean FPS | 95th percentile frame time | Longest frame |
| --- | --- | ---: | ---: | ---: |
| Frontline 1280 × 720 | High | 140.1 | 8.2 ms | 36.1 ms |
| Frontline 1920 × 1080 | High | 118.7 | 10.8 ms | 16.5 ms |
| Frontline 844 × 390 touch emulation | Medium | 136.9 | 8.9 ms | 18.7 ms |
| Trackside night 1920 × 1080 | High | 105.8 | 12.3 ms | 15.7 ms |

The 95th percentile stayed below 16.7 ms in each sample. Individual frames exceeded that budget at 720p and in touch emulation. No WebGL errors were reported. Touch emulation used a 1266-pixel-wide drawing buffer on desktop hardware. Physical phone performance remains unmeasured.
