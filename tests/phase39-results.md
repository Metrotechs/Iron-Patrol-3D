# Phase 39 · Trackside and sound

Open **Depot 07 → Rain → Trackside** to hear steel treads and puddle spray during a run. Hold the throttle and watch the lens widen from 48° to about 54°. Lift off to see it settle. Try aiming across the hull while driving, and listen for a nearby boss explosion to bring the music down briefly.

The [Trackside and sound tests](trackside-audio.test.cjs) check mouse projection throughout the lens transition, simultaneous drive and aim in a 568 × 320 landscape viewport, audio cleanup on pause, and a normal resume. Rendered Web Audio samples check stereo direction, quieter and darker distant impacts, tread mix and the boss gain envelope. Existing camera tests cover wall and freight clearance and the original view switching controls.

## Performance

The timed section used Depot 07 in Trackside with sustained rain, actual Web Audio processing and a nearby explosion every 45 frames, including one boss blast. Chrome ran 50 warm-up frames and 180 timed frames. Adaptive resolution was disabled.

| View | Average FPS | 95th percentile frame time | Longest frame |
| --- | ---: | ---: | ---: |
| Desktop 1920 × 1080 High | 107.7 | 12.3 ms | 55.2 ms |
| Landscape touch 844 × 390 Medium | 124.1 | 10.2 ms | 63.8 ms |

Chrome reported zero WebGL errors. Both samples had isolated frames above 16.7 ms. Landscape touch ran with a 1266-pixel drawing buffer on desktop hardware. Physical phone acoustics and performance remain unmeasured.
