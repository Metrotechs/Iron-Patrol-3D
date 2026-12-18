# Phase 39 · Battlefield openings

Each battlefield has a 2.85-second camera route. The shot uses the live scene and selected weather. Classic uses the authored landmark route. Commander, Strategy and Skirmish frame the friendly deployment under the existing fog of war. The game clock, waves and unit orders begin after the handoff.

- Press **Esc**, **Enter** or **Space**, or tap **Skip**, to take control. The handoff clears held inputs and restores the selected camera.
- Press **P** during the shot to go straight to Pause. Turning a phone upright also hands off into Pause so the run can resume safely in landscape.
- The **Battlefield openings** switch in Pause remembers the player's preference. Reduced camera shake and the system reduced-motion preference also bypass the opening.
- Campaign briefings and private online deploys follow their own entry paths.

The [opening tests](battlefield-openings.test.cjs) render all eight routes on desktop and at 568 × 320 with touch, verify lens restoration and clearance, exercise a normal finish and immediate skip, and check the Frontline handoff under fog of war. The [offline test](offline.test.cjs) checks that the installed app serves and skips the opening with the network off.

## Chrome timing

The previews warmed the selected battlefield through the normal menu path. Results measure the complete opening through its automatic handoff.

| Opening | Desktop at 1920 × 1080 High | Emulated touch at 568 × 320 Medium |
| --- | ---: | ---: |
| Blackwater Port | 2.87 s, 138.0 FPS average | 2.86 s, 140.3 FPS average |
| Arctic Command | 2.86 s, 134.2 FPS average | 2.87 s, 138.1 FPS average |

The 95th percentile frame time was 9.3 ms or better in the four samples. Individual slow frames reached 125 ms. On an earlier cold, direct-load run, a long render stall cut the shot short. The opening now limits how much time one frame can use so that a cold load leaves the shot visible and skippable. No WebGL errors occurred in the timed runs. Physical phone performance remains unmeasured.
