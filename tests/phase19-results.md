# Phase 19 · Co-op and 2v2

## Test coverage

**214 distinct tests passed in Chrome and 214 in Microsoft Edge** on Windows. Each browser ran 186 core checks, 16 existing simulation and multiplayer checks and 12 team checks. Repeats and the additional upgrade and mixed-version trials below are excluded from those totals.

### Direct matches

[Team match tests](team-online.test.cjs) used independent browser contexts and real WebRTC data channels on one computer. Chrome and Edge each hosted a round of tests with the other browser joining. Each 2v2 match used two desktop contexts at 1280 × 720 and two touch contexts at 844 × 390. The tests passed invitation and reply codes through the lobby. They used the local network setting and kept codes out of the logs.

- A Standard co-op guest placed an Extractor and moved a unit while the host kept a separate selection. The host advanced the simulation until Redwing won. Both browsers agreed on the result, started a rematch and exchanged a ping. When a portrait guest forced the game back into pause after a resume, both players saw the old vote cleared. A confirmed departure returned one player to the menu and ended the other player’s game without a result.
- Frontline 2v2 required three separate invitations and four ready players. Each team saw its own selections, pings and purchases. Orders from the third guest reached the north team. The pause stopped all four clocks at the same time. A single vote could be withdrawn, resuming cleared outstanding votes and two votes from the same side conceded. Three rematch requests left the room waiting for the fourth. A disconnected guest ended the next match for the remaining three.
- In a second 2v2 test, each side produced 18 reinforcements to reach 24 vehicles. All four browsers received the complete friendly roster and saw enemy vehicles on contact. Partners agreed on health, resources and time. All four WebGL contexts reported no errors at that point. Both teammates received the same result and all four clients agreed on the finish time. This test advances the simulation between orders and does not measure frame rate.
- Four extra local 1v1 trials paired Phase 18 with Phase 19 in Standard and Frontline. Each version hosted each size. Both versions loaded the same army size with design support, exchanged orders, paused, conceded and rematched.

### Redwing and controls

[Redwing tests](team-ai.test.cjs) ran on Depot 07, Switchyard 12 and Random field in both Standard and Frontline with map seed `0000002A`. Redwing built its economy, researched Beacon and won against an idle team on all six combinations. A scripted team won all six with reinforcements and a flanking route. A separate check confirmed that Redwing reads the north view twice per simulated second, issues only north orders and stops at game over.

[The lobby](team-lobby.test.cjs) and [team controls](team-hud.test.cjs) also ran with scripted peers. Checks covered 14 lobby layouts, landscape screens down to 568 × 320, safe areas, stale replies, canceled invitations, roster readiness, partner highlights, battlefield and minimap pings, voting and the leave confirmation. Duplicate withdrawals and votes from an earlier pause could not cast a new vote. A separate Chrome check delivered a selection and movement order during pause. The selection appeared on resume and the unit stayed in place.

### Installation and limits

The [offline test](offline.test.cjs) verified the new 79-asset cache and offline solo modes. In a separate Chrome upgrade trial, a live Phase 18 Frontline game kept running while the Phase 19 worker installed. On the next offline launch, the new lobby opened, the Frontline record survived and the first completed campaign mission could be replayed.

Touch testing used browser emulation. Physical phones, Safari, Firefox, connections across separate networks and public Internet NAT traversal remain unverified. Private matches require a direct connection from each guest to the host. There is no relay or mid-match recovery.
