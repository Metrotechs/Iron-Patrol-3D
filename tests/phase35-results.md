# Phase 35 · Cinematic lighting

## What to check

- In Trackside at Depot 07, choose Night or Storm on High. Face the loading bays and follow the cool beams crossing the warm apron lights. The twin headlight beams should start at the front of the tank. Reduced motion holds the sweep still.
- Switch to Sunset and look toward the railway. Check the haze behind the train and the long shadows. The tread contact should stay darker and sharper than the turret shadow.
- At night, launch a Viper from Commander. Its light should stay under the nose during turns and disappear when the aircraft is hidden.

The [cinematic lighting tests](cinematic-lighting.test.cjs) compare night pixels with each light group disabled independently. They check a single scene draw, visible and hidden blockers, low cover, reduced motion, tactical and direct rendering, and the light position on a banked aircraft. The HDR pass uses the existing color and depth buffers. It evaluates up to two scanning fixtures and two chassis lights without an extra scene render. The helicopter uses its own depth-tested cone across presets.

## Chrome performance

The [Frontline workload](frontline-profile.cjs) ran with `AIR=1`, 24 friendly tanks, 24 enemies, six patrolling aircraft and an explosion every 45 frames in daylight. The close cameras used Depot 07 with spawns delayed. The daylight tank drove forward. The Night and Storm views faced the lit court at spawn with two searchlights and two headlights active. The Viper followed a patrol at night. Each sample used a fixed drawing size, 50 warm-up frames and 180 measured frames.

| View | Quality | Mean FPS | 95th percentile frame time | Longest frame |
| --- | --- | ---: | ---: | ---: |
| Frontline 1280 × 720 | High | 111.6 | 11.5 ms | 42.7 ms |
| Frontline 1920 × 1080 | High | 108.0 | 11.7 ms | 18.3 ms |
| Frontline 844 × 390 touch emulation | Medium | 129.7 | 10.3 ms | 21.8 ms |
| Trackside daylight 1920 × 1080 | High | 140.1 | 9.1 ms | 11.0 ms |
| Trackside night 1920 × 1080 | High | 109.6 | 13.1 ms | 16.0 ms |
| Trackside storm 1920 × 1080 | High | 99.9 | 14.4 ms | 20.9 ms |
| Viper night flight 1920 × 1080 | High | 128.4 | 10.8 ms | 13.2 ms |

All samples finished without WebGL errors. Some individual frames exceeded the 16.7 ms budget for 60 FPS. Touch emulation used a 1266-pixel-wide buffer on desktop hardware. Performance on a physical phone remains unmeasured.
