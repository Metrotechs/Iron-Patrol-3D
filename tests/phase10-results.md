# Phase 10 Commander checks

The [browser suite](../README.md#browser-regression-tests) covers Classic and Commander. The Commander scenarios use the same HTML and scripts as the game. Landscape phone checks use touch emulation.

## Squad movement and control

- Mouse and keyboard tests cover individual selection, Shift toggles, dragging a box, ground orders, holding position and taking direct control. Touch tests cover tapping, holding a number to change a group, panning, pinching, pausing, rotating and resuming.
- In separate checks at 1280 × 720 and 844 × 390, clicking or tapping the minimap moved the view. Recentering and double-clicking or double-tapping unit 3 selected the driver. Returning to command and driving again preserved each of Overhead, Action, Chase and Trackside.
- A movement sweep covered 189 group orders across three arenas and seeds 1, 42 and 65535 at 30 simulation steps per second. All finished within 12 simulated seconds. The largest final distance from an assigned stop was 0.36 game units. In 12 lane checks at 30, 60 and 120 steps per second, the moving units passed a stationary teammate or an oncoming unit in both directions.
- The game uses local steering around teammates and the existing arena obstacle detours. A move into blocked scenery uses nearby free ground. These checks cover the current arenas and do not guarantee a route through every random layout.

## Combat and progression

An accelerated Chrome run in Depot 07 with map seed `0000002A` used a circular driving pattern with automatic aiming and normal damage. The driver switched among all three units. The run reached wave 22 with 258 enemies defeated, seven upgrade decisions, all four boss encounters and one tank still active. Restart restored all three tanks to 100 armor with zero points and no active enemies or projectiles. Results will vary in live play.

The regression tests also cover holding orders across a handoff, losing a teammate while driving, the final defeat and separate score records, shared upgrades, one-time pickup collection, boss warnings across control changes and repeated restart resource counts. The offline test launches Commander and switches into a tank after a cached update with the network disconnected.

The separate `node tests/profile.cjs` Classic check cleared waves 1, 5, 10, 15, 20, 25 and 30. It measures incoming damage while keeping the driver alive. Restart restored the initial 129 geometries and 22 textures and cleared active gameplay objects.
