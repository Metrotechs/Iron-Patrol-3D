# Phase 15 private match checks

## Browser coverage

The [browser tests](../README.md#browser-regression-tests) passed **165 distinct checks** in Chrome and Edge on Windows across the main run and focused reruns. These include 156 previous regression checks and nine new multiplayer checks. A factory cancellation test initially sent the order before the first tank finished. The corrected check waits for the plant to restore power and the first job to complete, then verifies that the second job stays queued.

## Two-player play

- Two temporary browser profiles exchanged invitation and reply codes through the game’s text fields over an actual local WebRTC connection. Chrome on a desktop viewport played against Edge with landscape touch emulation at 844 × 390. Both screens used the host’s arena and seed, displayed their own HQ in green and kept unscouted units and the other economy out of view.
- Both players moved squads. The guest built an extractor and gained ore while the host retained the original income. Either player could pause. The clock and both balances froze until resume. The guest resigned, the host won, and the pair started a new match on the same connection. Closing the guest ended the session without awarding a win and the host returned to Classic.
- In a real-time Chrome match, an opening assault failed after 21.9 game seconds. In the rematch the host built an extractor, plant and factory, produced three Patrols and ordered all six tanks to the rival HQ. Both screens ended at 83.233 seconds with opposite results. A regression check accelerates the host clock in a separate rematch and issues the final command from the guest using touch.
- A same-computer test of the Internet option used a seeded Random field and a 568 × 320 touch viewport. Rotation to portrait paused both players. After the host conceded, each player returned to their previous menu seed. Fourteen additional lobby layout checks used simulated connection states.
- Seven accelerated rounds alternated the attacking seat over one Chrome connection. Across all seven rematches the host returned to 173 geometries and 24 textures, the guest to 185 geometries and 21 textures. WebGL reported no errors. The host menu had no match obstacles, opponents or ore after disconnect.
- An update check served the previous Phase 14 release and this build in sequence under the project subpath. An active solo Skirmish stayed on Phase 14 during installation. Closing the tab and relaunching offline activated the new cache, retained the saved Skirmish time and allowed another solo game.

## Host simulation

The host advances both teams in 30 steps per game second. Each browser receives its own view ten times per game second. The simulation tests cover ownership and invalid orders, shared power constraints within a base, production, refunds, research, sentries, repairs, replacements, match results and a simultaneous draw. Separate identities for each factory job and each new vehicle prevent a late cancel or movement order from acting on a replacement.

A scripted sweep compared two openings for both seats on all three maps with seeds 0, 1, 42, 2026, 65535 and 4294967295. Against an idle opponent defending automatically, an immediate HQ rush failed in all 36 runs. Building up to six Patrols succeeded in all 36 runs in 83–84 game seconds. This checks both openings and base access. It does not measure balance between human players.

## Coverage limits

Testing used headless Chromium browsers on the same Windows computer. Physical phones, Safari, Firefox, separate Internet providers and mobile carrier networks remain unverified. Internet mode uses Google STUN. The game relies on direct connectivity without a relay. Use private codes with trusted players because the host controls the match and network addresses may be visible to the other player.
