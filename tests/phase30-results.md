# Phase 30 · Dynamic battlefields

## Play a quick check

1. Select **Blackwater Port** and enter seed `00000004`. Drive toward the bridge at the intersection east and south of the central crossing. Watch for a yellow ring ten seconds into the match. Four seconds later lightning hits both crossings.
2. Shoot the striped support by the bridge. The damaged support gives off smoke. If a tank is on the deck when the support breaks, the route stays open until the last tank clears the span. The minimap shows water once the crossing closes.
3. In **Arctic Command**, choose **Commander**. Tap a striped barricade with your squad selected. After the breach, order a tank into the cleared space. Smoke blocks automatic targeting for nine seconds and shells can still pass through it.
4. Try **Neon Foundry**. Keep your distance from the red fuel tanks. A shell can set off both tanks and leave a growing fire. The bright rings tell you where vehicles take damage. The existing furnace grates outside those rings remain safe.

## Simulation checks

All 308 tests passed in Chrome across 69 files. No tests were skipped. Edge joined the private match tests and passed all six new battlefield tests separately. We drove, fired, destroyed cover and rendered the hazard cycle on each new field with WebGPU FX active and again using the WebGL 1 fallback.

The [battlefield tests](fronts.test.cjs) cover half-damaged structures, blocked sight, new routes, bridge occupancy, fuel chains, warnings, damage to opposing units, reduced motion, a touch order and the larger Frontline match format. In the [private match test](online.test.cjs), an Edge guest orders an attack on an Arctic Command outpost. Both browsers must agree on the time the opening appeared and whether a tank can cross it.

The simulation runs on the host. Each snapshot includes cover health or the time of destruction and bridge status. The terrain effects use the match clock. The renderer can change its drawing size, particle density and camera independently. The host and guest each check compatibility for these five maps before starting. The three earlier arenas continue to use their original match rules.

## Driving performance

Chrome on Windows, AMD Radeon Graphics, High, Trackside, 1920 × 1080 viewport, adaptive resolution enabled. The [driving profile](graphics-profile.cjs) holds drive, turn and fire on wave 30 with eight opponents, player protection and an explosion every 45 frames. The first 50 frames warm up the scene. Each sample then spans 1,200 frames of real elapsed time, with a 60 Hz simulation step for a repeatable drive.

| Field | Average FPS | 95th percentile frame time | Lowest buffer width |
|---|---:|---:|---:|
| Blackwater Port | 60.7 | 22.8 ms | 1536 px |
| Ashfall City | 60.9 | 24.0 ms | 1536 px |
| Arctic Command | 69.6 | 19.4 ms | 1920 px |
| Red Canyon | 67.1 | 20.0 ms | 1920 px |
| Neon Foundry | 60.1 | 23.3 ms | 1344 px |

All five averages reached the 60 FPS goal on this PC. The longer frame times show that individual frames can fall below that pace. Touch tests use landscape browser emulation. Actual phone hardware will vary.

To repeat the measurement, run the following in PowerShell with Playwright and Chrome installed. Leave `WEATHER` unset and close other graphics tests first.

```powershell
$env:WIDTHS='1920'
$env:FRAMES='1200'
$env:CAMERA='trackside'
$env:QUALITY='high'
foreach ($field in 'port','ashfall','arctic','canyon','foundry') {
  $env:ARENA_ID=$field
  node tests/graphics-profile.cjs --fixed-step --adaptive
}
```
