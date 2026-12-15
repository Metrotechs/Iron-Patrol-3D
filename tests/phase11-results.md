# Phase 11 Tactical Battlefield checks

## Running the checks

The [browser suite](../README.md#browser-regression-tests) exercises Classic and Commander. All 103 tests passed in Chrome and all 103 passed in Edge on Windows. After the pacing change, another 30 Commander and offline checks passed in Chrome and 16 passed in Edge from the public checkout. Landscape phone tests use touch emulation. They cover gestures and layout. Battery life, thermal throttling and frame rates on physical phones still need device testing.

## Maps and movement

- The battlefield tests compare the seeded center of each Commander map with its 110 × 110 Classic layout. They also check the 164 × 164 boundary, connected outer lanes, surface masks and rain coverage at the corners.
- The navigation tests exercise Line, Column and Wedge, clearance around obstacles and route changes after cover disappears. The movement checks run at 30, 60 and 120 simulation steps per second.
- Separate Chrome movement sweeps at 30 steps per second covered all three maps, four seeds and three formations. The first completed 3,312 orders. A second completed 1,260 consecutive orders with the units starting each move from the last stop. The second sweep finished within 0.5 game units of each assigned stop. These runs excluded combat. A blocked destination can still require a nearby stop or produce a **No route** message.

## Pacing and visibility

- During a continuous perimeter patrol, a trailing enemy could stay out of sight for several minutes. With the squad starting near the north edge of Depot 07 and a single contact in the northwest, the original approach never caught the squad during a 112-second circuit. The revised approach reached the squad in about 25 simulated seconds. The regression test checks the initial pace, sight, arrival within automatic defense range and return to normal speed.
- A stationary squad on each of three maps across six seeds received all 288 simulated arrivals within 75 game seconds. The simulation disabled incoming fire and removed each contact once it reached a clear approach within 23 units.
- A separate trial cycled all three formations and issued a new perimeter order every 14 simulated seconds. On map seed `0000002A` with normal damage, the runs reached wave 5 at Depot 07, wave 3 at Switchyard 12 and wave 4 on Random field. Different movement and upgrade choices change survival time.
- The visibility tests check that moving the camera reveals nothing, a surviving scout can reveal contacts, and losing the scout removes those contacts while preserving explored ground. They check the world, minimap, pickup, boss panel and entry cue. All four driving views are exercised across the four graphics presets.

## Rendering and offline play

- The navigation graph reuses connections by vehicle size until cover changes. The minimap uses a cached terrain chart. The exploration texture has no uploads over three stationary seconds and at most ten over one moving second at 60 steps per second. The test checks disposal of the geometry, material and texture when switching to Classic.
- The tactical controls suite exercises desktop selection and orders, camera bounds at full zoom, and touch taps, holds and cancellation at 568 × 320 and 844 × 390. The installation test updates a previous offline cache under `/Iron-Patrol-3D/`, opens a new offline tab, switches between command and driving, and sends the squad to the expanded part of the map in Column.
- The separate Classic `node tests/profile.cjs` check cleared isolated waves 1, 5, 10, 15, 20, 25 and 30 with the driver kept alive. Restart restored the initial 129 geometries and 22 textures, with no active gameplay objects or reported WebGL errors.
