# Phase 31 · Tactical squad orders

## Try it

1. Start Commander at Depot 07. Choose **Orders → Patrol**, then tap a point on the road. Watch the squad turn around and return. Choose **Hold** to stop the route.
2. Select two tanks, choose **Guard** and tap the third. Double-tap the third tank to drive it. The other two follow. Return to **Command** and select **All**.
3. Choose **Hold fire** to make a quiet approach. Tap **Focus fire** and a visible enemy to resume shooting. Use **Smoke** to break sight and **Retreat** to repair at the deployment area.
4. On a phone, pause, enable **Aim assist** and resume driving. Make a short drag with the right thumb. The sight should ease toward a nearby visible enemy without firing until the thumb reaches the firing ring.

## Regression checks

111 distinct browser tests passed across the focused Chrome runs, counting each test once after reruns. Edge passed all 12 tactics and Frontline control tests. The private match tests paired a desktop Chrome host with an Edge guest using landscape touch emulation and covered shared terrain, a rematch and the return to solo play.

The [tactics suite](tactics.test.cjs) checks compact controls, patrol endpoints, guard handoffs, perimeter facing, repairs, target selection, smoke, armor, tracks, veteran reloads, enemy maneuvers, bridge demolition and optional aim help. The [Frontline layout suite](frontline-controls.test.cjs) checks Orders and Repair together on 568 × 320 and 844 × 390 viewports. The [offline suite](offline.test.cjs) checks a fresh installation, staged update and offline launch.

## Frontline performance

The [Frontline benchmark](frontline-profile.cjs) holds 24 friendly and 24 hostile vehicles on Depot 07, with an explosion every 45 frames. Each Chrome run uses a fixed drawing size, 50 warm-up frames and 180 measured frames. The phone viewport uses the desktop GPU. Physical phones can run at different speeds.

| Viewport | Quality | Buffer width | Mean FPS | 95th percentile frame time | Longest frame |
|---|---|---:|---:|---:|---:|
| 1280 × 720 | High | 1280 | 140.8 | 8.1 ms | 35.0 ms |
| 1920 × 1080 | High | 1920 | 123.6 | 10.5 ms | 16.2 ms |
| 844 × 390 touch emulation | Medium | 1266 | 143.2 | 8.1 ms | 17.2 ms |

All 48 vehicles remained active with no WebGL errors in every sample. These are short measurements on this PC. Some frames exceeded the 16.7 ms budget for 60 FPS.
