# Phase 13 production and research checks

## Browser coverage

The [regression suite](../README.md#browser-regression-tests) covered 139 distinct checks per browser in Chrome and Edge on Windows. The initial 125-test runs each reported one vehicle resource failure and three timeouts. The disposal fix keeps the shared headlight geometry and material alive when a vehicle leaves the squad. A 43-test follow-up covered Strategy and squad behavior, including 14 new checks. A separate 16-test run covered cameras, battlefields and Commander controls. Both follow-ups passed in each browser. These counts overlap.

- Production checks cover shared capacity across factories, refunds, facility loss, obstructed exits, queued jobs during a power cut, pause and switching to direct control.
- Research checks cover prerequisites, parallel Labs, duplicate projects, income, capacity, construction time, production speed, current and future armor, and clearing unlocks on redeployment.
- Roster checks cover all six slots, replacing the original lead vehicle, shared upgrades, a Scout's extended sight, terrain memory and forming up with mixed vehicle types. Five repeated deployments and replacements kept renderer resource counts stable.
- Controls tests place a Factory, select research, cancel an order, deploy three vehicles and drive a Scout at 1280 × 720, 844 × 390 and 568 × 320. The offline test opens a new tab with the network disabled, deploys all three modes and builds a fourth tank.
- A layout sweep checked nine desktop and eight touch sizes with side insets up to 58 pixels. Phone tests used browser touch emulation. Actual device performance, battery use and thermal behavior remain unmeasured.

## Additional simulations

An economy trial used the normal starting ore and income with combat disabled. All 18 runs built an Extractor, Plant, Factory and Lab, completed six projects and reached six tanks in under 142 simulated seconds. Each arena used seeds 0, 1, 42, 2026, 65535 and 4294967295. The script tried nearby open ground if a location was blocked.

A movement sweep on generated maps tested 125 six-unit orders across five seeds at 30, 60 and 120 simulation steps per second. One tank initially stalled beside a parked Scout and cover. After adding a short reversing maneuver for this case, all 750 vehicles arrived. The regression suite includes the seed 188 case.

A separate 215-second Chrome trial included combat and normal damage. It used seed `0000002A` at 30 steps per second, built a Sentry before the Factory, researched Refining and Survey first, and periodically regrouped near HQ. Each run produced a Scout. The script selected the first available wave upgrade.

| Arena | Wave reached | Surviving tanks | Research completed |
| --- | ---: | ---: | ---: |
| Depot 07 | 4 | 2 | 2 of 6 |
| Switchyard 12 | 4 | 5 | 6 of 6 |
| Random field | 3 | 5 | 6 of 6 |

These trials check game progression. The results depend on build order, terrain and squad orders.
