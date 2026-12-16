# Phase 20 · Operation Iron Dawn

## Coverage

**229 distinct tests passed in Chrome and 229 in Microsoft Edge** on Windows. Each browser ran the 195 existing core tests, 19 simulation and direct multiplayer tests and 15 new campaign tests. Reruns and the additional migration and layout trials are excluded from those totals. Browser tests ran in groups, with affected files rerun after fixes.

### Campaign and progression

[Campaign checks](dawn.test.cjs) completed all three Iron Dawn missions as Ironclad and again as Pathfinders. Each playthrough started from a completed Night Relay save and earned six medals. Tests advanced the simulation at 30 steps per second with seeded randomness. They used the game’s movement, construction, Factory, combat and victory rules.

- **Cold Rescue** allowed either pickup order. Breaking contact reset the hold. A tank already parked at home could not finish the mission. A slower replay earned the missed medal while preserving the earlier time. A subsequent faster run kept the medal.
- **Power Run** blocked construction on a tower, required a completed Plant and a tank at each tower, paused the charge with the game and lost charge when a tank moved away or power was removed. HQ damage disqualified the bonus even after repairs. Losing HQ reset the mission without unlocking Breakwater.
- **Breakwater** started with six vehicles at the southern HQ on a Frontline map. Both factions built production facilities and deployed reinforcements before defeating Redwing. The ending saved progress before playback. Neither size of solo Skirmish gained a record.
- A Night Relay clear opened Iron Dawn from the debrief. Invalid records and unknown factions could not unlock stages or apply unknown bonuses. Replays and reloads preserved medal counts, best times and faction selection. The tests checked base capacity, opening ore, HP, sight, speed, reinforcements and Factory stats, then verified the return to the original Night Relay and Strategy rules.

### Presentation and controls

The [campaign board](dawn-board.test.cjs) was checked at 16 desktop and landscape sizes, including 480 × 320, simulated safe areas, locked missions, faction selection, posters and bonus status. A second Chrome sweep checked 34 layout combinations. At 568 × 320 the Power Run starting camera shows both tower markers below the HUD. Tapping the objective suggests a valid Plant site and the Place button starts construction.

The [cinematic checks](dawn-film.test.cjs) covered the introductions and final train crossing, audio scheduling, restoring camera and visibility state, repeated skips, reduced motion, touch input and cleanup. The [objective artwork](dawn-art.test.cjs) used 12 draw calls for the rescue sites and 10 for the power towers in isolation. Both scenes returned geometry and texture counts to baseline after cleanup. [Faction paint checks](dawn-livery.test.cjs) covered close and distant models, the Factory preview, reinforcements and the original menu colors after leaving.

### Updates and compatibility

A separate Chrome trial installed the 81-asset Phase 20 cache while a Phase 19 game was running. The active game kept the previous build. The offline launch preserved three original mission times, a saved vehicle design and a Frontline record. The newly unlocked operation, faction selection and objective shortcut worked without a connection. A second offline launch recalled the faction.

The existing two- and four-player tests used direct WebRTC connections between temporary browser profiles on one machine. Both Chrome and Edge hosted. Touch and orientation checks used browser emulation. Physical phones, Safari, Firefox, sustained mobile performance and connections across separate networks remain unverified.
