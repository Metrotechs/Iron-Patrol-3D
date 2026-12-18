# Phase 33 · Vehicle realism

## Visual checks

- Compare the Patrol from the front, side and rear on Depot 07. Look for the muzzle liner, paired glacis grilles, turret cheek plates, wheel rims, mud flaps and radiator shutters.
- Drive across a crest in Trackside view. The road wheels, lug nuts and belt should rise together, while the heading arrow stays on the road.
- Launch a Viper in Commander. Watch the canopy and rotor against the skyline in Flight cam. Exit to confirm that the tactical grid returns. Turn on reduced motion to suppress rotor trails.

The [vehicle tests](vehicle-art.test.cjs) cover wheel travel and reset, shared helicopter geometry and disposal, near and distant details, reduced motion, height-dependent contact shadows, and flight view across all four graphics presets. The flight test checks that an unseen enemy remains hidden and scene fog limits are restored after rendering.

## Chrome performance

The [Frontline benchmark](frontline-profile.cjs) ran with `AIR=1`, 24 friendly tanks, 24 enemies, six patrolling aircraft and an explosion every 45 frames. Both close-up checks used Depot 07 in daylight with wave spawns delayed. The tank used Trackside and the Viper followed a patrol route. Each sample used a fixed drawing size, 50 warm-up frames and 180 measured frames.

| View | Quality | Mean FPS | 95th percentile frame time | Longest frame |
| --- | --- | ---: | ---: | ---: |
| Frontline 1280 × 720 | High | 122.8 | 9.9 ms | 43.9 ms |
| Frontline 1920 × 1080 | High | 113.4 | 10.0 ms | 21.2 ms |
| Frontline 844 × 390 touch emulation | Medium | 106.3 | 11.4 ms | 23.1 ms |
| Trackside 1920 × 1080 | High | 144.1 | 7.9 ms | 9.1 ms |
| Viper flight 1920 × 1080 | High | 143.1 | 8.2 ms | 10.0 ms |

All five runs finished without WebGL errors. The 54-unit cases kept every vehicle active. These short desktop runs include some frames above the 16.7 ms budget for 60 FPS. The emulated phone viewport used a 1266-pixel-wide buffer on desktop hardware. Physical phone performance remains unmeasured.
