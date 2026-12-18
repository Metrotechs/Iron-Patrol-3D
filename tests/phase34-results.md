# Phase 34 · Environmental realism

## What to check

- At Depot 07, follow the drainage channel beside the loading bays. Switch from daylight to a storm and watch the edges of the puddles under the lamps.
- Look across Blackwater Port from the road beside the quay. The reflected hull should remain visible beneath moving water. Turn on reduced motion to hold the waves still.
- In Trackside, compare the verges on Low and High. The extra leaf sprays and grass blades drop out in the high tactical view. The map and cover should stay fixed as the camera zooms.
- With HDR available, compare the snow line at Arctic Command with the saddle above Red Canyon at sunset.

The [environment tests](environment-art.test.cjs) read back water pixels with motion enabled and disabled, verify the scale of the barriers, exercise plant detail across presets and zoom levels, and check that changing presets releases the mountain texture. The profile uses a shared 4,096-sample strip. Waves use the existing sea draw and mirrored hulls.

## Chrome frame times

The [Frontline benchmark](frontline-profile.cjs) used `AIR=1`, 24 friendly tanks, 24 enemies, six patrolling aircraft and an explosion every 45 frames. Trackside and Viper used Depot 07 in daylight with wave spawns delayed. Each run used a fixed drawing size, 50 warm-up frames and 180 measured frames.

| View | Quality | Mean FPS | 95th percentile frame time | Longest frame |
| --- | --- | ---: | ---: | ---: |
| Frontline 1280 × 720 | High | 77.2 | 16.5 ms | 47.9 ms |
| Frontline 1920 × 1080 | High | 107.6 | 11.2 ms | 21.4 ms |
| Frontline 844 × 390 touch emulation | Medium | 111.6 | 12.0 ms | 24.4 ms |
| Trackside 1920 × 1080 | High | 142.6 | 8.4 ms | 9.8 ms |
| Viper flight 1920 × 1080 | High | 141.8 | 8.9 ms | 10.9 ms |

All five samples finished without WebGL errors. The tactical camera now skips the fine geometry above 18 metres, and the aggregate detail fades out between 11 and 18 metres. Timing varied across short runs, including a slower 720p sample than 1080p. Some frames exceeded the 16.7 ms budget for 60 FPS. The touch viewport used a 1266-pixel-wide buffer on desktop hardware. Physical phone performance remains unmeasured.
