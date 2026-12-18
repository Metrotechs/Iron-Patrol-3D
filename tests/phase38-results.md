# Phase 38 · Living Battlefields

- Drive over soft ground in Random field with Snowfall enabled. Look for deeper grooves, loose shoulders and pressed grass. In Rain, follow the puddles across the Depot 07 apron and look back from Trackside for the wake.
- Explosions leave an irregular bowl, an uneven rim and small pieces of rubble. The visual surface can still be driven over. Marks last for the run, while the oldest rubble is reused when its pool fills.
- In snowfall, park the tank and check the upper armor. Switch to Rain and the snow starts to melt. Mud builds up while driving through soft, wet ground and washes off on the road.

The [living battlefield tests](living-battlefields.test.cjs) check rendered pixels, ten minutes of simulated persistence, a clean restart, bounded puddle wakes, the weather clock, reduced motion, armor deposits and fog of war. Shadow, water and terrain use the existing presentation paths.

The ground uses one bounded texture that stores ruts and craters. Writes to that texture are combined before upload. Grass samples it in the vertex shader. Ruts and craters use shading for depth. Water coverage follows approximate ground depressions, and tank wakes widen and fade as they travel. The landing zones and navigation mesh retain their original heights.

## Chrome benchmarks

The Frontline test used 48 tanks, six aircraft, rain, accumulated puddles, visible crater and rubble sites, and an explosion every 45 measured frames. Trackside used Depot 07 in sustained rain with repeated wet wakes and a nearby explosion every 45 frames. The tests had 50 warm-up frames and 180 timed frames. The emulated phone used desktop hardware.

| Scenario | Average FPS | 95th percentile frame time | Longest frame |
| --- | ---: | ---: | ---: |
| Frontline 1280 × 720 High | 91.4 | 13.6 ms | 21.8 ms |
| Frontline 1920 × 1080 High | 85.3 | 14.7 ms | 18.0 ms |
| Frontline landscape touch emulation, Medium | 101.5 | 13.5 ms | 27.3 ms |
| Trackside 1920 × 1080 High | 85.8 | 16.2 ms | 22.0 ms |

Every 95th percentile stayed within the 16.7 ms budget. Some individual frames exceeded it. All four runs reported zero WebGL errors. Physical phone performance remains unmeasured.
