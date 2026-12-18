# Phase 37 · Visual polish

## What to look for

- In Depot 07 on High, pan along the warehouse in Trackside. Watch the handrails and angled gun barrel for shimmer. Check that the numbers and worn paint stay legible.
- Try Neon Foundry at night, Red Canyon in dust and Arctic Command in snow. The color balance follows light, precipitation and snow cover. It does not meter individual frames, so passing a bright roof or firing a shell cannot change exposure.
- Switch to Medium at night. The sky has moving clouds and distant ridges. The lightweight path uses native canvas antialiasing and skips the sky when the horizon is out of view.

[Visual checks](visual-polish.test.cjs) sample each of the eight fields from a fixed camera, measure the brightness distribution and verify the day-cycle seam. In Chrome the share of pixels at either end of the luminance range stayed below 0.03% in every sampled view. Touch tests also check active rain uploads, a single scene render across quality switches, overhead sky culling and restoration of the lights after an interrupted draw.

## Motion and detail

The [camera pan tests](lighting.test.cjs) use 960 × 540, a 4 × 4 supersampled reference and eight fractional steps along each axis. For this comparison both runs used the Phase 37 grade and scene. The first substituted the Phase 36 edge filter from `9f7957a`. The second used the new filter. Ratios are relative to unfiltered output.

| Measurement | Previous filter | New filter |
| --- | ---: | ---: |
| Brightness jumps over 40 levels | 7,935 | 5,241 |
| RMS brightness change | 65.4% | 61.8% |
| Squared error against reference | 48.9% | 48.6% |
| Total variation retained | 85.7% | 87.5% |

The filter reduced large jumps by 34% in this test. It uses the current frame only. Two extra samples follow the edge on high-contrast pixels. The color grade and filter share the existing final pass. Touch HDR and distant overhead views keep the cross filter and skip the wider pair. They use four samples around each pixel for bloom and contact shadows, down from eight. Far scenery skips the contact depth taps. All presets upload only the active part of the rain buffer.

## Chrome performance

The [Frontline profile](frontline-profile.cjs) ran with `AIR=1`, 48 tanks, six patrolling aircraft and an explosion every 45 measured frames. Trackside used Depot 07 at night with regular waves delayed and a nearby explosion and wreck every 45 frames including warm-up. Six wrecks were present at the end. Each test used fixed resolution, 50 warm-up frames and 180 measured frames.

| View | Quality | Mean FPS | 95th percentile frame time | Longest frame |
| --- | --- | ---: | ---: | ---: |
| Frontline 1280 × 720 | High | 98.2 | 12.9 ms | 43.1 ms |
| Frontline 1920 × 1080 | High | 91.9 | 12.7 ms | 24.3 ms |
| Frontline 844 × 390 touch emulation | Medium | 91.4 | 14.0 ms | 27.1 ms |
| Trackside night 1920 × 1080 | High | 101.8 | 12.9 ms | 14.9 ms |

The 95th percentile was below 16.7 ms in each of these samples. Individual frames exceeded that budget in Frontline. Touch emulation used desktop hardware and a 1266-pixel-wide buffer. Physical phone performance remains unmeasured. During tuning, the Phase 36 1080p control varied from 75.0 to 118.6 FPS. The table records a single final run and cannot establish a speedup.
