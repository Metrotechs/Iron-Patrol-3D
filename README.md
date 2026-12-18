# Iron Patrol 3D

Lead a squad through **Operation Night Relay** and **Operation Iron Dawn**, team up in **Co-op** or challenge friends in **1v1** and **2v2**, face Redwing in a base-building skirmish or drive solo through endless waves. Built with **WebGL + three.js**, with optional **WebGPU FX**.

**[▶ Play in your browser](https://metrotechs.github.io/Iron-Patrol-3D/)** · [Watch the 30-second Dynamic Battlefields trailer](https://metrotechs.github.io/Iron-Patrol-3D/media/iron-patrol-3d-dynamic-battlefields.mp4)

[![Watch Iron Patrol 3D — Dynamic Battlefields](media/iron-patrol-3d-dynamic-battlefields.jpg)](https://metrotechs.github.io/Iron-Patrol-3D/media/iron-patrol-3d-dynamic-battlefields.mp4)

## Phase 39 · Trackside and sound

Choose **Trackside** in the camera menu. The tank sits lower in the frame at rest, and the camera eases back and widens as you pick up speed. It follows rolling ground gradually and lifts over cover. Reduced motion holds the lens at its resting angle and field of view.

Trackside brings the sound of the treads forward. Nearby impacts have a sharp attack, while distant blasts arrive slightly later and sound softer. Stereo follows the view, and a nearby boss explosion briefly lowers the music. Use the separate Engine, Effects and Music controls to balance the mix.

### Battlefield openings

Deploy into any of the eight battlefields for a short view of its landmarks in the selected weather. Press **Esc**, **Enter** or **Space**, or tap **Skip**, to take control right away. You can turn off **Battlefield openings** in Pause under **Sound & motion**. Campaigns use their mission briefings and private matches launch directly.

## Phase 38 · Living Battlefields

Drive off the pavement in **Random field** during snow or rain. The treads press grooves into the surface, build up ridges along the sides and flatten grass. Explosions leave dark craters and fragments visible after the smoke has cleared.

At **Depot 07** in sustained rain, pools spread across the low spots and a moving tank pushes ripples and spray away from its treads. Park in a snowstorm to watch powder gather on the upper armor. Rain gradually rinses dirt and mud away.

Ruts and craters use rendered surface relief. A fresh match starts with clean ground. Low and touch presets keep smaller buffers, and reduced motion quiets the grass and puddle animations.

## Phase 37 · Visual polish

Choose **Trackside** on High and drive past the loading doors at Depot 07. Look for steadier edges on the gun barrel, railings and painted numbers. Try **Day cycle** to see the color balance follow the sky. Headlights stay warm against the blue shadows, and bright flashes leave the exposure steady.

High and Ultra use the new color grading and edge filter on devices with HDR rendering. WebGPU FX starts with the same High image. Low and Medium keep native canvas antialiasing and add a lighter sky with clouds and distant ridges. Touch devices spend fewer samples on bloom, contact shadows and menu blur.

## Phase 36 · Combat realism

Choose **Depot 07 → Night → Trackside** and hit a steel loading door. Sparks fan out from the impact, cool as they fall and skip off the pavement. A tank explosion throws shards through a rolling fireball. Watch the dust race along the road as the darker smoke rises.

Burning wrecks have broken tracks, a tipped turret and flames that curl up through the engine deck. In Strategy, watch the factory panels buckle and settle into glowing rubble. You can drive through the debris as soon as the building falls.

Smoke thins in command view. Phones use fewer layers, and reduced motion turns off the new blast and impact effects. Damage, scouting ranges and routes are unchanged.

## Phase 35 · Cinematic lighting

For a close look, choose **Depot 07 → Night or Storm** and drive in **Trackside** on High or Ultra. Cool searchlights sweep across the entrances while the tank's twin headlights cut through the mist. Warm loading lights pick out the paint and grates on wet pavement. In Commander, watch the searchlight under a Viper follow its nose as it banks.

Daylight brings softer shadows under the tank and a brighter sky reflection on the armor. Look toward the railway at sunset for layers of sunlit haze. On clear nights, the moon shines through the clouds.

The sweeping yard lights, moon and extra headlight scattering use the existing HDR renderer on supported devices. The high tactical view skips the extra beams. Low and Medium keep lighter lighting, and reduced motion stops the sweeping fixtures. Combat sight ranges, scouting and controls are unchanged.

## Phase 34 · Environmental realism

Drive down **Depot 07** in a storm to see rain rings spreading across the broken asphalt between the loading bays. Follow the drainage grates past the new cabinets and shutters. On **Blackwater Port**, watch the ship's reflection break up as waves reach the quay. Reduced motion holds the water still.

Take **Trackside** across the grass to see fuller clumps, leaf sprays and weathered concrete. Low keeps the simpler plant meshes. On devices with HDR rendering, High and Ultra add sunlit ridges, snowy peaks above **Arctic Command** and a pass that frames the sunset at **Red Canyon**. The map layouts, cover and driving controls are unchanged.

## Phase 33 · Vehicle realism

Choose **Trackside** to see the tank's recessed wheels and individual tread links follow rough ground. The turret carries extra cheek plates, spare track shoes and a recessed muzzle. Look for exposed metal along scratches, mud on the skirts and heat discoloration around hits. The suspension changes the rendered model only. Steering, aiming, armor values and collisions are unchanged.

For a helicopter close-up, start **Commander → Orders → Air Ops → Launch Viper → Flight cam**. The four helicopter designs now have framed reflective canopies, engine housings, skids, navigation lights and a tapered tail. Rotor trails fade out at long range and switch off with reduced motion. In flight view, distance haze keeps the tactical grid off the rotor. Scouting rules stay the same.

## Phase 32 · Air Superiority

In solo **Strategy** or **Skirmish**, open **Orders → Air Ops** in command view or press **V**. **Launch Falcon** sends up a free scout, arms the selected lead tank with anti-air missiles and enables enemy air raids for this match. Frontline supports the same choices. **Commander** offers a free Viper and raids without base construction. Classic, campaigns and private matches keep their existing rules.

- **Flight** selects one aircraft. Choose **Fly to**, **Patrol** or **Strike**, then tap the battlefield or minimap. Patrol loops back to the starting point. Strike follows a visible target near the tap. Armed aircraft fire automatically. **Flight cam** follows the aircraft until you choose **Exit flight** or press **Esc**.
- **Build** places facilities with your existing construction crews. A powered **Helipad** builds helicopters and repairs aircraft within six units. A **Drone bay** builds drones. **Radar** detects aircraft out to 58 units. A **SAM** battery intercepts spotted threats within 34.
- **Production** spends ore and reserves space for up to six aircraft including jobs in progress. The **Factory** builds mobile AA tanks using ground squad slots. Power cuts pause production. Recycling a pad or bay returns the unused portion of its job cost.
- **Return** sends aircraft to a powered helipad. In Commander, keep the Viper close to the current lead tank to repair it. Helicopters automatically release defensive flares, with a 12-second cooldown.

| Aircraft | Role | Ore |
| --- | --- | ---: |
| Falcon | Fast reconnaissance with 42 sight | 65 |
| Viper | Rockets and machine guns | 110 |
| Titan | Heavy gunship with 185 armor | 165 |
| Condor | Deploy a new Patrol tank at a clear site for 70 extra ore and one squad slot | 95 |
| Scout drone | Low-cost reconnaissance | 40 |
| Strike drone | Fast missile support | 75 |
| Jammer drone | Keep within 31 units of an enemy scout to disrupt its raid call | 60 |

Enemy scouts look for exposed ore sites and tanks. Intercept the scout or jam its call before the gunships arrive. Radar tracks flying targets through fog of war. Send a scout to locate ground targets.

## Phase 31 · Tactical squad orders

In a solo **Commander**, **Strategy** or **Skirmish** battle, select your tanks and open **Orders** or press **X**. Frontline supports the same commands. The battle keeps running while you choose. Press **Esc** or tap **Orders** again to cancel a pending target.

| Order | What happens |
| --- | --- |
| Patrol | Tap open ground. Each tank shuttles between its starting point and its assigned destination. |
| Focus fire | Tap a visible enemy. Selected tanks prioritize it whenever they have a clear shot within range. Move them closer if needed. |
| Hold fire | Stop automatic fire while moving or waiting. Choose **Fire at will** to resume. An explicit attack order also restores fire. |
| Guard | Tap a friendly tank. The others follow it, including when you take the wheel. |
| Perimeter | Tap the center of the area to defend. Tanks form a ring and turn their hulls outward. Use **G** or the formation button to return to Line. |
| Smoke | The first selected tank drops a screen for seven seconds. It blocks distant sight and automatic fire in both directions. Shells can still pass through. One charge per squad, ready again after 24 seconds. |
| Retreat | Head back to the deployment area. Once parked and free of damage for three seconds, each tank recovers five armor per second until full. |

**Hold** stops movement and clears the current assignment and focus. It leaves your fire setting alone. Taking direct control clears the driver's orders.

**Protect your rear.** A shell from behind deals 35% more damage and slows a tank by 45% for 2.5 seconds. Bosses resist both effects. Three direct shell kills make a crew veteran, shortening its main-gun reload by 15% for the rest of the run. A replacement starts fresh.

Watch for a flanking tank when a second group approaches head-on. Wounded enemies can pull nearby allies into cover and counterattack together. At Blackwater Port, a raider watching the crossing can shoot the bridge support as you approach.

Classic, story missions and private matches retain their existing combat rules. On a phone, **Pause → Aim assist** adds a gentle pull toward a visible enemy close to the direction of the right stick while driving solo. It starts off, saves on this device and never fires for you.

## Phase 30 · Dynamic battlefields

Try **Blackwater Port** in **All 8 maps**. Drive toward the striped bridge support at either of the two off-centre crossings. Fire three stock shells into the support. The deck holds until the last tank drives off, then the water closes the route. Shots can still cross the gap. In command view, select a squad and click or tap a support to order the attack.

- **Open a lane.** Two standard hits clear a striped barricade. Larger structures start smoking at half strength. Four hits flatten a city ruin and six bring down a container stack, polar building, ore truck or furnace. The outer defences and natural cliffs stay put.
- **Use the smoke.** After cover falls, smoke interrupts automatic fire and spotting for up to nine seconds. A driver can still fire through it. Fire at a red fuel tank from a distance to set off its neighbour. The last eight wrecks and 24 craters stay on the field until you redeploy.
- **Watch the rings.** Yellow rings on the ground and minimap give four seconds of warning. Get clear before lightning strikes, the ice fractures, rocks fall, a street catches fire or molten steel spills. Fire spreads beyond its initial radius. Both armies take damage in the marked areas.
- **Plan for weather.** Each match has periods of reduced visibility. Port rain intensifies, canyon winds carry sand and blizzards leave fresh snow on Arctic Command. Your chosen sky returns as the storm passes. Turning on **Reduce camera shake** hides the lightning bolt and reduces moving scenery. Warnings and damage stay the same.

These rules apply to the five fields below, including private matches. Everyone in a private game on these fields needs Phase 30. The host resolves cover damage, movement and hits. A rematch starts with intact cover. Depot 07, Switchyard 12, Random field and campaign missions keep their earlier rules.

## Five new battlefields

Open **All 8 maps** on the deployment screen. Pick a picture to preview the field with your tank, then choose **Deploy**. On a new field, tap its name to reopen the picker. For a close look at the scenery, try **Trackside**.

| Battlefield | First visit | Where to drive |
|---|---|---|
| **Blackwater Port** | Rain | Follow the container lanes to the low quay wall. Look for the ships and cranes reflected in the sea. |
| **Ashfall City** | Sunset | Cut through the central crossroads, then use the broken apartment blocks for cover as embers drift past. |
| **Arctic Command** | Night | Cross the frozen lake under the northern lights. Ease off the throttle early. Your tank slides farther on the ice. |
| **Red Canyon** | Dust storm | Follow the winding haul roads past parked ore trucks. Use the rock cuts to break an enemy’s line of sight. |
| **Neon Foundry** | Night | Follow the glowing furnace grates into the casting hall lanes. Cross the grates safely and watch for glowing spill rings. |

The five fields work in Classic, Commander, Strategy, Skirmish and private matches. Frontline extends each field. Campaign missions keep their original maps. In private games, everyone needs a version that includes the host’s battlefield.

Change **Conditions** from the menu or during a pause. Each new field remembers its own weather on this device. The three original fields continue to share one weather preference. Choose **Night** on Arctic Command to bring back the northern lights.

## Cinematic combat

Drive solo in **Classic** to meet the Foundry King on wave 5. Watch for his brass crown, read the attack tip, then steer clear of the red ring. Take him down to see the turret fly off and your points appear over the wreck. [Meet all four bosses](#gameplay-in-wave-modes).

## Vehicle designer

Take a **Patrol** into the Factory, give it the **Sprint** drive and a **Beacon**, and you have a fast scout with 36 sight and 85 base HP. It costs 105 ore and takes 11 seconds to build before Assembly. Switch to **Bulwark** and **Mender** for a slower vehicle that recovers between fights.

1. Build a **Factory** and a **Lab** in Strategy or Skirmish. A Plant can power both. The designer also works in Frontline and in private matches when all browsers have the update.
2. Select **Factory → Designer**. Pick a hull, drive and kit. The preview shows your model, HP, speed relative to a Patrol, sight, ore cost and production time. Three hulls, three drive options and three kit options give 27 combinations, including the three stock vehicles.
3. Try any combination. A padlock marks a part that needs research. Select **Lab →** to visit the right research page. Choose a project to spend ore. **Designer** takes you back to your draft. Scout and Guardian hulls use the existing vehicle research path.
4. Select **+ Build** to place the order. **Production** shows the queue and lets you cancel an order. Later edits affect future orders only. In solo play, select the new unit and choose **Drive** to take control.

**Save** keeps one favorite per hull in this browser. Choose the hull and tap **Load** to recall it. **Replace** updates that hull’s favorite. You still need to research the selected parts in each match. A saved design never transfers research, resources or vehicle upgrades. A 1v1 match with a compatible pre-designer version uses stock vehicles only. Night Relay retains its original vehicles and research. Iron Dawn enables custom designs in Power Run and Breakwater.

### Lab modules

Open **Lab → Modules**. The top row unlocks drives and the bottom row unlocks support kits. Follow each row from left to right. Select **Core** to return to Industry and Vehicles.

| Part | Research | Added per vehicle | Effect |
| --- | --- | --- | --- |
| Sprint | 55 ore · 7 s | 15 ore · 1 s | 20% faster, 15 less HP |
| Bulwark | 80 ore · 9 s | 25 ore · 2 s | 35 more HP, 15% slower |
| Beacon | 60 ore · 7 s | 20 ore · 2 s | Extends sight by 9 |
| Mender | 95 ore · 10 s | 35 ore · 3 s | Restores 2 HP per second after five seconds without damage |

A two-character suffix identifies custom vehicles. The first character is the drive and the second is the kit. **0** means the standard option. **Scout SM** has Sprint and Mender. **Patrol 0B** has the standard drive and Beacon.

## Frontline · Large battles

Select **Strategy** or **Skirmish**, check **Frontline 24** beside the map seed and choose **Deploy**. For a private match, the host checks **Host Frontline** in **Multiplayer** before creating an invitation. All players can check the size on the ready screen.

| | Standard | Frontline |
| --- | ---: | ---: |
| Map size | 164 × 164 | 224 × 224 |
| Starting tanks | 3 | 6 |
| Tanks deployed or on order per side | 6 | 24 |
| Starting ore | 350 | 700 |
| Ore per second from HQ | 1 | 2 |
| Ore per second from each powered Extractor | 4 | 6 |
| With Refining | 6 | 9 |

Frontline expands all eight arenas. Strategy starts with ten attackers in the first wave and builds to waves of 36, with up to 24 opponents active at once. In Skirmish, Redwing can send up to eight tanks on a raid. Frontline has separate solo records. Iron Dawn’s last mission uses Frontline. Night Relay, Classic and Commander keep their original rules.

### Split your force

Leave one group at HQ and send a second to scout the outer deposits. Select the tanks you want together, then save the group. You can still use **All** to move everyone. When a tank is lost, its replacement starts outside the saved group.

| Action | Keyboard and mouse | Landscape phone |
| --- | --- | --- |
| Select tanks | Drag a box or Shift-click tanks | Hold a unit number to add or remove it |
| Save one of four groups | **Shift + 1–4** | Open **Groups**, then tap an empty slot or hold a group to replace it |
| Recall a group | **1–4** | Tap the group |
| Center the view | Recall the selected group again | Tap the selected group again |
| Browse tanks | **[** and **]** or the roster arrows | Tap **Units** and use the arrows |

## Campaign · Operation Night Relay

The last train has gone quiet. Choose **Campaign** on the title screen and launch **Dead Air** to pick up its signal. Three missions connect squad command, base defense and a final battle with Redwing.

| Mission | Battlefield | Orders |
| --- | --- | --- |
| 01 · Dead Air | Depot 07 | Select your squad and send it to relay A, then B. Keep a tank inside the cyan ring for three continuous seconds at each stop. |
| 02 · Hold the Line | Switchyard 12 | Build an extractor on cyan ore and keep it powered. Use the 25-second preparation window to build a plant and cover the east and west crossings with sentries. Defend your HQ through three waves. If the extractor goes offline, restore power or rebuild it to send the train. |
| 03 · Last Broadcast | Random field · fixed map | Destroy Redwing HQ while protecting your base and at least one tank. The train delivers 180 ore after 30 seconds. Use the factory to reinforce your squad. |

**Find the objective.** Tap the objective above the battlefield or press **O**. This returns you to command view. At the depot, tap the marked ground to order your selected tanks there. In the yard, the objective helps you start construction or find your HQ. During the finale it shows Redwing’s base.

**Watch or skip.** The opening scenes and the final signoff use the live 3D battlefield and an original score. Game time stops during playback. Use **Skip**, **Space**, **Enter** or **Escape**. Reduce camera shake or enable reduced motion on your device for stationary shots. The default daylight setting gives the story a night, rain and daylight sequence. Other selected conditions carry through.

**Pick up where you left off.** Winning saves the mission unlock and your best completion time in this browser. Reopen Campaign to start the next mission or replay any unlocked one. Leaving mid-mission means starting that mission over. The campaign works offline after installation and keeps its progress separate from solo records and private matches.

## Campaign · Operation Iron Dawn

Finish **Last Broadcast** in Night Relay, then choose **Open Iron Dawn** on the results screen. If you already finished Night Relay in this browser, choose **Campaign → Iron Dawn**. Your old mission times carry over.

Two rail crews are stranded beyond the depot. Bring them home, power the line and clear the crossing for the first passenger train in years. Each briefing and the final crossing are skippable. Turn on reduced motion for stationary shots.

| Mission | Orders | Bonus medal |
| --- | --- | --- |
| **Cold Rescue** | Hold each snowcat ring for three seconds in either order. Once both crews are aboard, drive back into the home ring and stay for a second. | Keep all three tanks alive. |
| **Power Run** | Tap the objective or press **O** to plan a Plant. Keep it powered and station a tank at each tower. Both towers take 12 seconds to charge together. Losing a link slowly drains the charge. | Keep HQ undamaged. |
| **Breakwater** | Command six vehicles from the southern base and destroy Redwing HQ. Use the Lab and Factory to field custom vehicles and grow your squad to 24. | Win in four minutes or less. |

**Choose a faction** before launching a mission. Ironclad vehicles carry an amber shield and get 25 extra HP each. Pathfinders wear cyan wings, travel 15% faster and see six units farther. The bonuses apply to reinforcements and custom designs too. Change sides between missions without losing progress.

Each mission awards one medal on the first clear and another for its optional objective. You can earn a missed medal on a slower replay and keep your fastest time. Pause to check your current bonus. Both factions share the six medals. The following rewards stack and take effect on your next Iron Dawn deployment.

| Medals | Rank | New reward |
| ---: | --- | --- |
| 2 | Corporal | 80 extra starting ore in base missions |
| 4 | Captain | Two extra units of HQ power |
| 6 | Marshal | 10 extra HP per vehicle |

The game saves progress and your faction in this browser. Campaign bonuses stay in Iron Dawn. Night Relay, standalone modes and private matches keep their own rules.

## Multiplayer

Open **Multiplayer** beside **Deploy**. Play in a browser with WebRTC and turn phones sideways. No account or game server is required.

| Host mode | South | North |
| --- | --- | --- |
| **1v1** | Host | One guest |
| **Co-op** | Host and a teammate | Redwing AI |
| **2v2** | Host and the first guest | Second and third guests |

### Start a private match

1. The host picks an arena and map seed on the title screen. Everyone opens **Multiplayer** and selects the same network option.
2. The host picks a mode, optionally checks **Host Frontline**, then chooses **Host match**. Send the invitation privately. Keep the lobby open. Each invitation lasts five minutes.
3. The guest chooses **Join match**, pastes the invitation, selects **Create reply** and sends the reply code back privately. The invitation sets the guest’s mode and team.
4. The host pastes the reply and selects **Connect**. In 2v2, invite your teammate first. Use each new invitation for one of the two opponents in turn. Each guest connects directly to the host.
5. Once everyone has joined, check the roster and map, then choose **Ready**. The battle begins when everyone is ready.

**Win the match.** In Standard each side starts with three tanks, 350 ore, four power and a nearby deposit. Your HQ is green. Press **End** or tap the enemy HQ shortcut to find the red HQ. Destroy it or eliminate the last opposing tank to win. If both sides fall together, the match is a draw.

### Share command

In Co-op and 2v2 you share one base, squad, budget, production queues, research and field of view. Each partner has a separate camera, selection and Frontline control groups. You start with different units selected. Either partner can order any friendly unit, so watch the cyan diamonds that mark your teammate’s picks. The latest valid order takes precedence. Two construction jobs can progress at once and extra sites wait their turn.

Tap **Ping** or press **V**, then point out a location on the battlefield or minimap. Only your team sees the marker. Try having one player build the base while the other scouts. In Co-op, Redwing builds a base, researches upgrades and sends out raiding parties using the same resources and scouting rules.

Anyone can pause or resume. In 1v1 choose **Resign** twice to concede. In team modes both partners must confirm **Vote to resign** during the same pause. You can withdraw a vote and resuming clears all votes. Everyone must choose **Rematch** to play again on the same map. **Leave match** or a broken connection ends an unfinished match for everyone without a winner. Create new invitations to reconnect.

### Connections and privacy

Share codes only with people you trust. Codes can contain network addresses, and connected peers may see each other’s IP address. The host runs the simulation and sends each guest their side’s view. Private matches keep separate results from solo play. There is no public matchmaking, anti-cheat service or mid-match rejoin.

- **Local network only** skips external connection discovery. Use it on the same home network with peer access enabled.
- **Internet** uses Google STUN to discover connection addresses. Some routers, mobile carriers and guest Wi-Fi networks block direct connections. There is no relay fallback. If a connection fails, try a new invitation or switch networks.

Keep the game in the foreground on each device. Team modes require the updated game on every device. If an older version appears, close every game tab and reopen the game while connected.

## Skirmish mode

Choose **Skirmish** to face **Redwing**, an AI commander with a base on the north side of the map. Destroy the red headquarters to win. You lose if your own HQ falls or your last tank is destroyed. Skirmish is single-player and works offline.

1. **Build up.** In a standard game both sides start with three vehicles, 350 ore and four power. Try an Extractor, Plant and Factory. Keep a few tanks near home while you expand. The Strategy construction and research controls below work here too.
2. **Find Redwing.** Tap **Redwing** beside Build or press **End** to center the camera on the rival HQ. The red diamond on the minimap marks it from the start. Scout to reveal other structures. Tap your HQ bar or press **Home** to return.
3. **Give orders.** Select tanks or choose **All**, then click or tap a red structure on the battlefield. Each tank looks for an open position from which to attack. You can also right-click the HQ on the minimap or hold it on a phone. **Hold** cancels the order.
4. **Watch the raid timer.** Redwing can launch its first raid after 40 seconds. Later raids are at least 30 seconds apart, or 42 seconds in Frontline. Redwing keeps a garrison, so a shortage of guards or pressure on its base can delay the next raid.

Redwing spends ore, needs power and sends an escort to claim a second deposit. Taking the deposit first denies Redwing that income. A destroyed building takes at least 12 seconds to replace. Redwing can rebuild on nearby open ground.

Skirmish has a match clock and raids. Classic, Commander and Strategy have waves, bosses and between-wave upgrades.

## Strategy mode

Choose **Strategy** and deploy to defend a headquarters. In a standard game you start with three tanks and two construction rigs. Your base has **350 ore**, **4 power** and **40 seconds** before wave one. Choose **Start** on the base panel to call the wave early. Keep HQ and at least one tank alive.

### Your first base

1. Choose **Build** or press **B**. Pick **Extractor** and look for the cyan crystals. An extractor snaps to a deposit. On desktop, click the site. On a phone, tap a spot to preview it and then tap **Place**.
2. Place a **Plant** on open ground to increase your power supply. Add a **Sentry** to cover an approach to HQ. The power meter shows demand on the left and available supply on the right. Demand includes queued sites. Completed buildings receive power in placement order as long as their full demand fits. A building marked **POWER** resumes operation automatically when enough supply returns.
3. Use the squad controls below to explore. Discovered ore stays on the minimap. Tanks, rigs and completed structures share sight. Select the HQ bar or press **Home** to return the camera to your base. You can still drive any tank while the rigs work.

| Structure | Ore | Power | Function |
| --- | ---: | ---: | --- |
| HQ | Starting base | +4 | Provides 1 ore per second, even if all extractors are lost |
| Extractor | 80 | −2 | Adds 4 ore per second on a cyan deposit |
| Plant | 95 | +8 | Supplies power anywhere on the map |
| Factory | 105 | −3 | Replaces lost tanks and expands your squad |
| Lab | 85 | −2 | Researches industry and vehicle upgrades |
| Sentry | 110 | −3 | Automatically defends nearby ground |
| Repair | 100 | −3 | Restores 6 armor per second to each tank within the service circle |
| Wall | 12 | 0 | Blocks movement and incoming shots. Stays selected for placing a row |

**Construction.** A green preview marks a valid site. Red shows a blocked or unaffordable site. Choose **×**, right-click or press **Esc** to close construction. Each base can have 36 structures including HQ. Leave room for vehicles and an approach for each rig. The two rigs take the oldest jobs first, then automatically repair buildings after three seconds without new damage.

**Change a job.** Select a structure to see its health and status. Choose **Send rig** to prioritize an eligible waiting job. Choose **Recycle** and confirm to remove a structure. An untouched site returns its full cost. A started or finished structure returns half. Recycling an extractor frees the deposit. HQ stays in place.

**Survive the waves.** New arrivals enter along the perimeter. Use the breaks between waves to expand or replace lost buildings. Upgrades still arrive every three waves and bosses every five. Each arena has separate Strategy records.

### Production and research

Select a **Factory** or **Lab** on the map, or use its button on the base panel. **Y** cycles through factories and **T** cycles through labs. You can close the panel and drive while work continues.

Each Factory builds one vehicle at a time and holds three orders, including the active one. Up to **six tanks** in Standard or **24 in Frontline** can be active or on order across the whole base. Replacements take the first empty squad slot. Leave room beside the Factory so your new tanks can get out.

| Vehicle | Ore | Build time | Base armor | Role |
| --- | ---: | ---: | ---: | --- |
| Patrol | 70 | 8 s | 100 | Available immediately |
| Scout | 85 | 9 s | 75 | Moves 28% faster and sees 35 units ahead, up from 27 |
| Guardian | 135 | 14 s | 155 | Trades 15% of its speed for extra armor |

Each Lab studies one project at a time. Follow the arrows from left to right in either row. Build another Lab to work on both paths at once.

- **Industry** starts with **Refining** (+2 ore per second per powered Extractor, or +3 in Frontline). **Grid** then adds 4 power per Plant. **Assembly** speeds up construction and vehicle production by 50%.
- **Vehicles** starts with **Survey** to unlock the Scout. **Armor** adds 20 current and maximum armor to existing and future tanks. **Heavy duty** unlocks the Guardian.

Orders cost ore up front. Select a queue entry to cancel it and recover the unused ore. A power cut pauses work. Restoring power resumes it. Completed research survives the loss of a Lab and resets when you start a new run.

## Commander mode

Choose **Commander** on the deployment screen to lead a squad of three tanks. **Classic** starts a single-tank survival run. **Deploy** starts one of the four standalone solo modes. **Campaign** opens the story missions. **Multiplayer** opens private matches. Commander, Strategy and Skirmish expand all three maps from 110 × 110 to 164 × 164 game units, with more than twice the area to explore. Follow the outer loop at Depot 07, cross the extra tracks at Switchyard 12 or scout the perimeter of a Random field.

Select a tank or group, then point to open ground. The selected tanks move there and defend themselves. Choose **Drive** to take over the numbered tank and use its full loadout. Its teammates keep following their orders. Choose **Command** to return to the overhead view.

| Action | Desktop | Landscape phone |
| --- | --- | --- |
| Select a tank | Click it or press **1–3** in Commander or **1–6** in standard Strategy and Skirmish | Tap a tank or its number |
| Select a group | Drag a box, or Shift-click to toggle units | Hold a number to add or remove that tank |
| Select everyone | **F** or **All** | **All** |
| Open solo tactics | **X** or **Orders** | **Orders** |
| Change formation for the next move | **G** or click the formation name | Tap the formation name |
| Move the selection | Click or right-click the ground | Tap the ground |
| Stop the selection | **H** or **Hold** | **Hold** |
| Pan and zoom | **WASD**, arrows or middle drag, then scroll to zoom | Drag to pan and pinch to zoom |
| Find a unit | **Space** centers the selection | Tap a selected number again |
| Look around | Click or drag on the minimap | Tap or drag on the minimap |
| Send the selection across the map | Right-click the minimap | Hold a spot on the minimap for half a second and release |
| Take control | **Q**, **Drive** or double-click a tank | **Drive** or double-tap a tank |
| Return to command | **Q** or **Command** | **Command** |

**Try a formation.** Choose **Line** to spread out side by side, **Column** for single file or **Wedge** for a point with tanks trailing on each side. Give a move order to see the routes and individual stops on the minimap. Tanks can split around buildings and regroup at the destination. If a spot is blocked, the squad looks for nearby open ground. Changing the formation leaves current orders in place.

**Scout the map.** The bright areas show what your surviving tanks can see together. Dark grid squares are unexplored. Roads and buildings stay on the map in dim light after you leave. Enemy markers disappear when contacts move out of sight or behind cover. A boss warning already in progress stays visible until it ends. The white outline on the minimap shows the area in your command view. Panning and zooming leave the fog of war in place.

Armor belongs to each tank. The squad shares its score, upgrades and a stored Recovery kit. The armor panel shows which tank will receive the kit. If the tank you drive goes down, you'll return to command with a survivor selected. The run ends when the squad loses its last tank. To leave a squad run early, pause, choose **Leave patrol** and confirm.

## Play on a phone

Open the game in your browser, turn your phone sideways and tap **Deploy**. When driving a tank, use both thumbs at once.

- Drag **Drive** toward the direction you want to travel. A short drag moves slowly. The tank reverses for sharp changes of direction.
- Rest your thumbs on the center knobs. On **Gentle** and **Extra gentle**, the sticks start from where your thumbs land. Push **Drive** to the outer ring for full speed. Nudge the left stick sideways to line up a shot, or push it fully sideways for a fast pivot. In Chase, a slight sideways drift while driving forward or backing up keeps the tank straight.
- Drag **Aim & fire** a little to aim. Push farther until the knob lights up gold to fire. Release to stop.
- Open **Pause** to change **Drive sensitivity** and **Aim sensitivity** separately. Both start on **Gentle**. Pick **Extra gentle** for finer control or **Original** for the old fixed center and immediate firing. The game remembers each choice on this device.
- Tap the **camera** beside the right stick to switch views.
- Tap **Pause** to change settings. The button below it enters fullscreen when the browser supports it.
- In wave modes, tap a perk after wave 3, then choose an upgrade every three waves. With Recovery, tap **Repair** to use a stored kit.

Turning upright or switching apps pauses a live run. Return to landscape and tap **Resume**. Touch devices start on Medium graphics unless you have saved another preset.

## Camera views

Choose **Camera** before deploying or while paused. During play, press **C** or tap the camera button to cycle through the views. Your choice is saved on this device.

- **Overhead** is the original wide view. It gives you the most room to spot incoming enemies.
- **Action** brings the camera closer while keeping the lanes and nearby cover in view.
- **Chase** follows behind the hull as you turn. Push the left stick up to drive forward, down to reverse and sideways to steer. Aim independently with the right stick or mouse.
- **Trackside** follows from a low three-quarter angle that shifts as you pick up speed. Try it in the rain for a shot like the trailer.

The camera rises to clear obstacles. The minimap stays north-up, with a blue wedge showing where the closer cameras are looking. **Reduce camera shake** also skips the transition between views.

## Install and play offline

1. Visit [Iron Patrol 3D](https://metrotechs.github.io/Iron-Patrol-3D/) while connected. Wait for **Offline ready** on the title screen.
2. Tap **Install game** when offered, or use your browser’s **Add to Home Screen** option. You can also bookmark the page.
3. Launch the game from the same browser or home-screen icon. If your device opens the installed app with separate storage, let it reach **Offline ready** there before disconnecting.

When the menu says **Update on next launch**, close every Iron Patrol tab and app window, then reopen the game. An update can wait for you to finish your run. If you clear site data or the browser removes cached files, reconnect to prepare offline play again. A new launch starts at the menu.

## Desktop controls

| Input | Action |
|---|---|
| `Enter` / `Space` | Activate focused Deploy or Redeploy button |
| `W` / `S` | Drive forward / reverse |
| `A` / `D` | Turn hull |
| Mouse | Aim turret |
| Click / `Space` | Fire main gun |
| `P` / `Esc` | Pause or resume, review your loadout and change audio, camera or graphics settings |
| `Enter` / `Space` / `Esc` during a boss close-up | Skip and return to your driving view |
| `C` | Cycle camera views |
| `M` | Mute |
| `F3` | Toggle performance stats during a run |
| `1` / `2` / `3` | Choose a perk after wave 3 or an upgrade every three waves after that |
| `Esc` during a choice | Skip this choice and keep your existing upgrades |
| `R` | Use a banked Recovery kit |

Pause and focus loss clear held inputs. Press the controls again to resume moving or firing.
An enemy needs 0.35 seconds in clear view to start an attack. Once a boss gives its warning, switching cameras won’t cancel the attack. Watch the edge arrow for an incoming attack if the boss goes offscreen.

## Reading the battlefield

In Overhead and Action, the lime chevron points in the direction you drive. Orange brackets mark the nearest enemy on screen. Up to four edge arrows show nearby offscreen threats. A red arc indicates where the last hit came from. The pause and results screens identify the source and armor lost.

Each automatic upgrade appears by name for three seconds, then folds into the loadout icons and current tier. Pause to review your loadout, chosen upgrades, map seed and perk. Reduce camera shake cuts displacement by 90%. Volume, mute and shake preferences are saved automatically.

## Music and sound

Select **Play** in the title screen's soundtrack player to audition the score. Previous and Next cycle through four arrangements. The music slider also controls the score during play. The menu stays silent until you press Play or deploy.

| Track | When it plays |
|---|---|
| Motor Pool | Menu preview, with strings, brass and a pulsing arpeggio |
| Iron Patrol | Regular waves, with distorted guitars and a 16-bar theme |
| Overdrive | Four or more active enemies, or armor below 35 with an enemy present |
| Foundry King | Any boss is active, with a descending melody and half-time drums |

During play the tempo rises from 136 to 166 BPM. The arrangement follows the action at bar boundaries. Wave clears, five-wave checkpoints and defeat have their own musical cues.

Press **P** or **Esc** to adjust **Music**, **Combat & cues**, **Engine & tracks** and **Ambience** independently. Press **M** to mute or restore the entire mix. Levels and mute carry over between runs. The game can also run without an audio device.

Use headphones to hear effects move left and right across the screen. More distant events sound quieter. The score dips briefly for important cues, and the output compressor and limiter control peaks during chain reactions. Engine pitch and tread sounds follow your speed, turns and terrain. Listen for depot machinery, passing rail sounds, wind and thunder as you switch arenas and conditions.

## Graphics and conditions

Choose **Graphics** and **Conditions** before deploying or while paused. Both settings are saved on this device. Daylight is the default. Changing conditions preserves the map, sight checks and wave progress.

- **Day cycle** starts in daylight and passes through sunset, night and sunrise every three minutes of play. Shadows turn as the sun moves. Headlights and yard lamps fade in at dusk. Choose **Night** for a full run under the lights.
- **Snowfall** covers roofs and open ground, leaving patches of asphalt exposed. Treads kick up powder and leave paired tracks. Switching into or out of snow replaces the surface and clears the old prints.
- **Sunset** gives every arena a low sun, long shadows and amber work lights. Try **Depot 07 → Sunset → Trackside** on High for the industrial skyline and steam drifting from the warehouse vents. Switch to Chase in Storm to see the new rear lights reflected in the road.
- **Storm** brings night rain to every arena. For a close look, pick **Depot 07 → Storm → Trackside** and drive past the warehouses. Watch the warm reflections slide over the pavement and across your vehicle as it passes the lamps.
- **Rain** adds ripples to puddles, water spray on pavement and darker tracks in mud. Choose **Dust storm** for a hazier view with stronger wind.

**Battle damage.** Try **Depot 07 → Sunset → Trackside** and fire at the loading doors. Shells leave scorch marks and break the narrow windows. Steel throws sparks, concrete sheds chips and blasts kick up dirt, mud or powder depending on the surface. Watch the barrel slide back and the hull rock when you fire.

Try **Trackside** to see the exhaust pulse as you accelerate. On High, Ultra and WebGPU FX with HDR, hot air bends the view behind the engine and above the muzzle. The barrel cools between shots.

Follow the bright streak behind each round. A glancing hit on metal can send a spark skipping away. An explosion throws pieces of armor into the air and sends a pressure wave across the ground. Destroy a base building to see its roof and walls give way. The spark, pressure wave and falling parts are visual effects. They deal no extra damage and leave the path open. Permanent cover stays in place.

Dust, mud and snow collect on the tank as you drive. Up close you can see where shells struck the hull and turret. Below 55% health, smoke rises from damaged vehicles and completed base buildings. A full repair clears the armor scars. These effects leave armor strength, aim, cover and movement unchanged. **Reduce camera shake** or your device’s reduced-motion setting keeps smoke still and disables the new combat effects, extra recoil and boss close-ups. The regular boss warnings remain visible.

Try **Depot 07** at **Sunset** in **Chase** view. Drive north along the dashed center line to see a diesel locomotive pull boxcars and tankers above the wall. A second train runs the other way along the south side. Look east and west for a loading crane, excavator, power substation and abandoned trucks. All four sites and both trains stay outside the battle area.

Off the cracked asphalt and gravel shoulders, the tank leans into shallow hills. The ground stays level under roads and cover. Hills are gentler in base-building modes. The slopes are visual, so they don't change firing range, movement speed, cover or multiplayer orders. Close cameras pick up low mist in the distance. The tactical view keeps its existing visibility.

**Reduce camera shake** or your device’s reduced motion preference parks both trains and stops their exhaust, grass and tree movement. Lower graphics settings thin out the grass and gravel.

Grass and pine branches move in the wind. Passing clouds shade the roads and rooftops on Medium and above. Fences and crates splinter on impact without blocking routes. Wrecks burn and give off smoke. Tracks fade faster on pavement than on soft ground, and starting a new run clears the debris and marks.

| Preset | Maximum 16:9 rendering size | Shadows | Effects |
|---|---|---|---|
| Low | 1280 × 720 | Contact shading | Lightest weather and debris |
| Medium (touch default) | 1920 × 1080 | 1024² | Soft shadows and denser weather |
| High (desktop default) | 2560 × 1440 | 2048² | HDR lighting, local reflections, sunlit fog, soft ground shadows, bloom, ambient occlusion and edge smoothing |
| Ultra | 3840 × 2160 | 4096² | High with longer reflection and fog traces, stronger ambient occlusion, full particles and multisampling on supported desktops |
| WebGPU FX | 2560 × 1440 | 2048² | High plus light diffraction, rain on the lens and adaptive sharpening |

Try **Night** in Depot 07 with **High**, **Ultra** or **WebGPU FX**. Turn the hull beside a warehouse to see the two headlight beams sweep across the road and stop at the wall. Rain brings out the light in the mist. Explosions briefly light up the pavement. **Reduce camera shake** or your device’s reduced motion setting disables the extra explosion flashes.

Try **Depot 07 → Sunset → Trackside** on High. Turn beside a loading bay. The glass catches the sky, a narrow highlight runs along the barrel and the warehouse color moves across the armor. Watch the shadow beneath the treads stay sharp as its far end softens. Turn toward the sun after taking damage to see light filtering through engine smoke.

Every preset shows the grain of rubber, worn paint and exposed metal. Nearby pavement, earth and permanent cover tint the light that reaches the hull. On High, Ultra and WebGPU FX with HDR, the atmosphere also uses the sun's shadow map. Buildings and vehicles interrupt the light in low fog. The valley skyline moves against the hills as you drive. Roof steam stays out of overhead views and turns off with **Reduce camera shake** or the system’s reduced motion preference.

Close HDR views combine reflections of the sky, nearby warehouses and passing freight with details from the current frame. The same depth trace picks up moving objects on wet pavement. Only the parked Rain and Storm previews in Depot 07 and Switchyard 12 use a separate mirror view. During play the game draws the world once. The command camera leaves the close reflections and low fog off to keep unit markers and explored ground clear.

High and above smooth high-contrast edges before drawing the HUD. On desktop, Ultra can also take four or two samples per pixel when the device supports matching HDR color and depth buffers. This extra sampling stays off on touch devices, above 2560 × 1440 pixels and while the menu already renders at a higher resolution.

Every preset uses WebGL to render the world. High, Ultra and WebGPU FX use a half-float render target when WebGL 2 and `EXT_color_buffer_float` are available. Otherwise WebGL renders directly to the antialiased canvas. **Reduce camera shake** also turns off heat distortion. If busy waves slow down, try Medium.

### Trying WebGPU FX

Choose **Graphics → WebGPU FX** (**WebGPU** on touchscreens) in the menu or while paused. Choose **High** to turn the extra effects off at the same resolution. WebGPU filters the finished scene, leaving the HUD and touch targets alone. Players using different presets can join the same match.

Bright lights spread into short streaks. In Rain and Storm, water beads bend the image near the edges of the lens in the menu and close cameras. The center stays clear. **Reduce camera shake** and the system’s reduced motion setting each turn off lens droplets.

The extra work can lower the frame rate. WebGL stays the default. If the browser cannot start WebGPU or the device stops responding, the game returns to **High** and keeps the run going. The game only requests a WebGPU adapter when you choose the effect or load a saved WebGPU preference.

### Performance and battery

Open **Pause** to change either setting. Both preferences are saved on this device.

- **Adaptive resolution** starts on. After two sustained slow seconds below 58 FPS, the game lowers the rendering width and height in 10% steps, down to 70% of the preset size. Six smooth seconds near 60 FPS allow one step back up. Turning this off restores full resolution immediately. The controls, HUD, camera and selected graphics preset stay fixed.
- **Show performance** displays FPS, average frame time, actual render resolution and WebGL draw calls above the reload bar. **GPU FX** indicates that the extra pass is active. The display updates once a second.

The minimap samples motion at 15 Hz. Classic skips identical views between waves. Commander caches the terrain map and updates its exploration texture at most ten times per game second as the squad moves. The daylight menu, pause, perk and results screens stop continuous WebGL rendering. Hiding the tab pauses a live run. Return and press **Resume** to continue.

## Maps and personal bests

Choose **Depot 07** for two warehouses and a loop road, **Switchyard 12** for staggered freight cars and open rail crossings, or **Random field** for a fully generated layout. On the five [new battlefields](#five-new-battlefields), the main cover stays in place as the seed changes. Opposing sides have matching cover and explosive barrels. **New map** changes barrel and prop positions. You can also enter an eight-character seed using 0–9 and A–F. The preview updates when the code is valid. **Redeploy** replays the same arena and seed. Choose **Change arena or map** to return to the menu.

Each arena and mode tracks its own high score and most kills. Skirmish also tracks your fastest win. Classic, Commander and Strategy track your furthest wave. These can come from different runs. Select **Load best score map** to restore the terrain from that arena's highest score. Sharing the arena and seed reproduces the starting layout. Enemy behavior, effects and pickups can vary.

Your records, settings and last deployed map live in browser storage on this device. Use the same browser profile and web address to see them again. If storage is unavailable the game keeps working in the current tab. Reloading starts at the menu.

## Gameplay in wave modes

The opening waves introduce a marked contact, a pair of linked barrels, one heavy and a fast turquoise rival. Every fifth wave opens with a boss. The roster repeats after wave 20. Each boss has its own warning sound and pattern. A cyan ring signals recovery. Clearing a boss wave shows the points you earned over the last five waves and your total.

In **Classic**, the camera cuts to the boss for about two seconds on arrival and 1.6 seconds on defeat. Movement, rounds in flight and attack timers wait for you. Tap **Skip**, press `Space`, `Enter` or `Esc`, or use `P` to pause. To keep your driving view for every fight, pause and turn off **Classic boss close-ups**. The game saves that choice on this device. Other modes keep their usual cameras.

| First wave | Boss | What to watch for |
|---|---|---|
| 5 | **Foundry King** | The red ring closes over 1.2 seconds. Move away from the spot where the warning began. |
| 10 | **Switchback** | Three pink pulses sweep across your path in quick succession. |
| 15 | **Frost Warden** | Drive out of the blue circle before the shrinking ring reaches the center. |
| 20 | **Tempest** | Look for gaps between two rings of violet sparks. The gaps shift on the second ring. |

After wave five, opponents arrive in mixed groups with short breaks. Each wave has up to 16 opponents with at most eight active at once. Enemy health stops increasing at wave 30. Up to 12 repair kits stay on the field, with new kits replacing the oldest.

### Build your loadout

After wave 3, choose one perk for the rest of the run.

1. **Recovery** stores one repair kit when you collect a pickup above 70 armor. Press R to restore up to 30 armor. Other pickups work normally.
2. **Handling** increases low-speed turning by up to 40%.
3. **Salvage** adds 150 points per consecutive damage-free wave. Taking damage resets the streak at the next clear.

Every three waves after that, choose one upgrade. The offers alternate between the first two columns below. Each upgrade can reach rank II. When you max out one, its partner stays available. Max out both in a row to unlock a three-wave boost in their place. Skipping a choice keeps your ranks and original perk. Redeploying resets them.

| Waves 6, 12, 18… | Waves 9, 15, 21… | Three-wave boost |
|---|---|---|
| **Plating** adds 15 current and maximum armor | **Guard** adds 0.2 seconds of protection after a hit | **Pit crew** restores 12 armor at each wave start |
| **Turbo** adds 10% acceleration and speed | **Magnet** collects repairs from 2 meters farther across open ground | **Sprint** adds 15% speed |
| **Bounty** adds 25 points per enemy defeated | **Momentum** adds 12% direct damage at 4 m/s or faster | **Jackpot** adds 50 points per enemy defeated |

### Other gameplay features

- Endless enemy waves with chase/strafe AI — survive as long as you can
- Heavy enemy tanks join from wave 3
- Shoot the **red barrels** — explosions chain-react (including yours)
- Wrecks can drop a pickup that restores up to 30 armor and awards 25 points
- Walls, buildings, freight cars and rocks provide permanent cover. Only the red barrels are destructible.
- Waves 2–10 add nine automatic upgrades. Waves 11–15 strengthen a single AP module up to AP-5. Your three-wave choices continue after that.
- Original industrial metal and orchestral music, vehicle sounds, weather and combat effects synthesized in the browser with Web Audio

## Project structure

```
index.html      page shell + script loading order
style.css       HUD / menu styling
lobby.css       private match dialog
team.css        partner selections, pings and team pause controls
groups.css      Frontline roster and control groups
designer.css    Factory designer and Lab module controls
campaign.css    mission controls and HUD
mission-board.css  mission selection and briefing
film.css        cinematic titles, subtitles and controls
showdown.css    Classic boss titles and skip controls
fields.css      landscape and desktop battlefield chooser
fields/         eight WebP previews captured from the game
icons/          home-screen and browser icons
manifest.webmanifest  standalone app metadata
sw.js           scoped offline asset cache and update lifecycle
lib/
  three.min.js  three.js r149 (bundled locally)
js/
  utils.js      math + cleanup helpers
  config.js     world constants, game state, entity lists, local records and preferences
  audio.js      effects synthesis, stereo placement and four-channel mixer
  music.js      adaptive score, instruments and musical cues
  jukebox.js    soundtrack preview controls and spectrum display
  soundscape.js engine, drivetrain, terrain, weather and arena audio
  scene.js      renderer, menu preview, lights
  camera.js     gameplay views, transitions and obstacle clearance
  base-models.js     animated buildings, ore and rig models
  campaign.js        operation unlocks, records, faction selection and medals
  iron-dawn.js       rescue, tower charging and Frontline mission rules
  dawn-art.js        snowcats, extraction gate and power towers
  mission-board.js   mission selection and illustrated briefings
  mission-film.js    camera shots, cutscene playback, music and closing scene
  relay-art.js       animated relay stations and capture indicators
  lobby.js           host, join, code exchange and ready screens
  peer-link.js       WebRTC setup and direct data channel
  room-links.js      direct host connections and per-guest heartbeats
  online.js          match lifecycle, team orders, shared pause and votes
  team-ai.js         Redwing co-op economy and unit orders
  team-hud.js        partner selections, team pings and voting controls
  duel-sim.js        host simulation and per-side snapshots
  duel-view.js       match rendering and squad interpolation
  rival.js           Redwing economy, construction, guards, raids and expansion
  rival-art.js       faction colors, wing insignia and animated HQ flag
  base-ui.js         construction controls, site previews and resource display
  industry.js        production queues, deployment and research effects
  blueprints.js      fixed vehicle combinations, requirements, stats and prices
  designer.js        draft, local favorites and Factory controls
  design-art.js      three.js vehicle preview using the game renderer
  workshop.js        Factory and Lab panels
  builders.js        rig assignment, access checks and repairs
  strategy.js        base economy, power, structures and shared services
  command-camera.js  tactical camera, mouse selection and touch gestures
  command-hud.js     unit cards, groups, order markers, minimap and shortcuts
  fleet.js           WebGL instancing for distant Frontline vehicles
  navigation.js      A* routes around obstacles, cached by vehicle size
  recon.js           shared sight, fog of war and explored terrain
  tactics.js         command wheel, ongoing orders, crew and armor effects
  battle-ai.js       solo flanks, regrouping and bridge defense
  squad.js           roster, formations, movement orders, automatic defense and control handoff
  textures.js   procedural canvas textures
  install.js    offline status and browser install prompt
  performance.js  adaptive resolution and frame statistics
  graphics.js   graphics presets, lighting, post-processing and saved preferences
  surface-light.js    reflected scenery, material finishes, indirect light and soft shadows
  volume-light.js     sunlight through fog, engine exhaust, steam and smoke
  optics.js           edge filtering, sample support and shared reflection trace
  skyline.js          procedural valley skyline, power lines and window lights
  yard-light.js       lamp haze and local lighting on vehicles and wet streets
  battle-wear.js      armor strikes, surface buildup, recoil and engine smoke
  impacts.js          material fragments, shell marks and shattered glass
  field-lighting.js   paired headlight beams and light reflected from explosions
  gpu-fx.js           optional WebGPU device, presentation canvas and recovery
  gpu-finish.js       WGSL compute filters and final composite
  scenery.js    ground and vehicle materials, weathering and industrial props
  landscape.js  shared heights for terrain, vehicles, lights and decals
  meadow.js     camera-relative grass patches, gravel, bushes and trees
  roads.js      cracked asphalt, gravel shoulders and broken road edges
  outskirts.js  substation, recovery trucks, excavator and freight crane
  freight.js    elevated railway, moving trains and exhaust
  atmosphere.js rain, dust, night lights and debris
  environment.js  snowfall, day cycle and lamp brightness
  trails.js     terrain sampling, paired tracks and vehicle spray
  wreckage.js   burning wrecks, embers and smoke
  props.js      breakable crates, fences and timber debris
  world.js      ground, walls, buildings, rocks, barrels
  tanks.js      tank model factory (player/enemy/heavy)
  player.js     player state, spawn, movement + firing
  bosses.js     rotating boss roster, warnings and attack patterns
  enemies.js    enemy spawning + chase/strafe AI
  physics.js    collision + line-of-sight helpers
  particles.js  sprite particles, flashes, blast lights
  ordnance.js   fireballs, ground pressure waves and flying armor
  tracers.js    projectile trails, glancing hits and batched rounds
  thermal.js    tailpipe exhaust and heat distortion
  demolition.js falling panels and their moving shadows
  showdown.js   Classic boss camera and turret animation
  battlefields.js  layouts, pavement, chart and mirrored cover
  landmarks.js     battlefield structures and distant scenery
  field-effects.js water, fire, ice, aurora, dust and molten steel
  fronts.js        cover damage, bridge closures, hazards and shared match state
  front-art.js     moving machinery, warning rings, smoke, craters and debris
  field-picker.js  menu previews and map selection
  bullets.js    projectiles, explosions, damage handling
  pickups.js    repair / score pickups
  input.js      keyboard, mouse, dual thumbsticks and touch controls
  waves.js      wave pacing + level-up flow
  upgrades.js   run perks, ranked upgrades and temporary boosts
  armory.js     level-up weaponry ladder + loadout visuals
  hud.js        HUD, minimap, announcements
  flow.js       menu, pause, game over
  main.js       boot + main loop
```

## Run it locally

```bash
# serve the folder (opening index.html directly also works)
python -m http.server 8000
# → http://localhost:8000
```

The packaged files support direct play. To test installation or caching, use localhost or HTTPS. For each release that changes game files, bump `RELEASE` in `sw.js` and include new runtime assets in its `paths` list. This lets existing tabs finish with the same set of files while the next version downloads.

## Browser regression tests

The tests use Node.js 22+, Playwright and installed Google Chrome. Run these commands from the project folder. No installation is needed to play.

```bash
npm install --no-save --package-lock=false playwright@1.62.1
node --test --test-concurrency=1 tests/phase1.test.cjs tests/phase2.test.cjs tests/phase3.test.cjs tests/phase4.test.cjs tests/phase5.test.cjs tests/phase6.test.cjs tests/mobile.test.cjs tests/cinematic-lighting.test.cjs tests/environment-art.test.cjs tests/vehicle-art.test.cjs tests/air.test.cjs tests/tactics.test.cjs tests/camera.test.cjs tests/camera-mobile.test.cjs tests/hud-perf.test.cjs tests/performance.test.cjs tests/pooling.test.cjs tests/offline.test.cjs tests/trails.test.cjs tests/wreckage.test.cjs tests/props.test.cjs tests/environment.test.cjs tests/phase9.test.cjs tests/phase9-mobile.test.cjs tests/commander.test.cjs tests/commander-controls.test.cjs tests/battlefields.test.cjs tests/navigation.test.cjs tests/recon.test.cjs tests/tactical-controls.test.cjs tests/base-models.test.cjs tests/builders.test.cjs tests/strategy-combat.test.cjs tests/strategy-controls.test.cjs tests/strategy.test.cjs tests/industry.test.cjs tests/industry-controls.test.cjs tests/reinforcements.test.cjs tests/rival-art.test.cjs tests/rival.test.cjs tests/skirmish-combat.test.cjs tests/skirmish-controls.test.cjs tests/duel-sim.test.cjs tests/peer-link.test.cjs tests/online.test.cjs tests/campaign.test.cjs tests/fleet.test.cjs tests/frontline.test.cjs tests/frontline-controls.test.cjs tests/frontline-duel.test.cjs tests/design.test.cjs tests/design-controls.test.cjs tests/design-art.test.cjs tests/design-duel.test.cjs tests/team-ai.test.cjs tests/team-hud.test.cjs tests/team-lobby.test.cjs tests/team-online.test.cjs tests/dawn.test.cjs tests/dawn-art.test.cjs tests/dawn-board.test.cjs tests/dawn-film.test.cjs tests/dawn-livery.test.cjs tests/field-lighting.test.cjs tests/gpu-finish.test.cjs tests/webgpu.test.cjs tests/storm.test.cjs tests/realism.test.cjs tests/battle-wear.test.cjs tests/landscape.test.cjs tests/lighting.test.cjs tests/cinematic-combat.test.cjs tests/fields.test.cjs tests/fronts.test.cjs
```

Set `BROWSER_CHANNEL=msedge` to use installed Microsoft Edge. Most tests open the local HTML file, exercise the real menu buttons, and use controlled gameplay states for wave transitions, restarts, resource counts and seeded opening simulations. Browser speaker output is muted during tests. The Phase 6 tests use Web Audio to render samples in memory and check channel balance, distance, peak level, weather transitions and silence. Run them separately with `node --test tests/phase6.test.cjs`.

The [battlefield opening results](tests/phase39-opening-results.md) cover all eight shots, keyboard and touch skip, the handoff, and offline play.

The [Phase 39 results](tests/phase39-results.md) cover Trackside controls, rendered audio and frame times.

The [Phase 38 results](tests/phase38-results.md) cover terrain wear, rain and snow, and frame times.

The [Phase 37 results](tests/phase37-results.md) compare camera motion, detail retention and frame times across presets.

The [Phase 36 results](tests/phase36-results.md) cover combat effects, wrecks, demolition and frame times.

The [Phase 35 results](tests/phase35-results.md) cover searchlights, visibility, night driving and frame times.

The [Phase 34 results](tests/phase34-results.md) cover the harbor, mountain skyline, plant detail and frame times.

The [Phase 33 results](tests/phase33-results.md) cover terrain contact, flight rendering and a 54-vehicle performance check.

The [Phase 32 results](tests/phase32-results.md) cover air operations, touch controls and the six-aircraft Frontline benchmark.

The [Phase 31 results](tests/phase31-results.md) cover squad tactics, mobile controls and a 48-vehicle benchmark.

The [Phase 30 results](tests/phase30-results.md) cover destructible terrain, battlefield hazards, multiplayer synchronization and frame times.

The [Phase 29 results](tests/phase29-results.md) cover map selection, seeded layouts, routes, performance, private play and offline launches.

The [Phase 28 results](tests/phase28-results.md) cover boss controls, combat effects, match consistency, performance and offline upgrades.

The [Phase 27 results](tests/phase27-results.md) cover material and reflection checks, sunlit fog, shadow softness, edge filtering, frame times and the offline upgrade.

The [Phase 26 results](tests/phase26-results.md) cover terrain alignment, animated scenery, touch controls, multiplayer, frame times and the offline upgrade.

The [Phase 25 results](tests/phase25-results.md) cover battle damage, repairs, motion preferences, performance and the offline upgrade.

The [Phase 23 results](tests/phase23-results.md) cover Sunset lighting, vehicle detail, motion preferences and driving benchmarks.

The [Phase 22 results](tests/phase22-results.md) cover Storm, the wet-road reflections, lens effects and driving benchmarks.

The [Phase 21 results](tests/phase21-results.md) compare WebGL High with WebGPU FX in Classic and a 48-vehicle Frontline scene. Run `node tests/renderer-profile.cjs` separately from other tests. Set `BASELINE_DIR` to a Phase 20 checkout for the original WebGL numbers. Set `WEBGL_ONLY=1` to skip WebGPU.

The [Phase 20 results](tests/phase20-results.md) cover Iron Dawn, faction bonuses, mission records, the campaign board, new cinematics and offline upgrades.

The [Phase 19 results](tests/phase19-results.md) cover Co-op, 2v2, team controls, invitations, four-player WebRTC matches and offline updates.

The [Phase 18 results](tests/phase18-results.md) cover vehicle design, Lab modules, blueprint saves, rendering and private matches.

The [Phase 17 results](tests/phase17-results.md) cover Frontline battles, control groups, private matches and WebGL rendering. Run `node tests/frontline-profile.cjs` on its own to measure 48 vehicles in combat.

The [Phase 16 results](tests/phase16-results.md) cover mission progression, the four cinematics, offline updates, mobile layouts and full campaign trials.

The [Phase 15 results](tests/phase15-results.md) cover private 1v1, direct connections and rematches. WebRTC tests need local peer discovery. Set `PEER_BROWSER=msedge` to run the second player in a separate Edge process alongside Chrome.

The [Phase 14 results](tests/phase14-results.md) cover Skirmish, Redwing production and raids, victory, defeat and mobile controls.

The [Phase 13 results](tests/phase13-results.md) cover production, research, six-tank squads, replacements and offline orders.

The [Phase 12 results](tests/phase12-results.md) cover Strategy construction, power, base defense, repairs, touch controls and offline play.

The [Phase 11 results](tests/phase11-results.md) cover expanded maps, route planning, formations, shared sight and minimap controls. The [Phase 10 results](tests/phase10-results.md) cover the original Commander controls and squad progression.

The [Phase 9 results](tests/phase9-results.md) cover the boss rotation, camera changes during warnings, upgrade choices and a continuous 30-wave run.

Camera tests cover view switching, saved choices, steering and aim, obstacle clearance and offscreen warnings. The mobile suite uses Chromium touch emulation and simultaneous touch contacts. It covers steering, aiming, cancellation, rotation, pausing, repairs and redeployment.

The performance tests check scaling under simulated frame rates, idle rendering, resume, control preferences, model reuse, and HUD update frequency. The offline test serves a temporary local copy under `/Iron-Patrol-3D/`, simulates the install prompt, checks a pending update during a run, and starts the game in a fresh tab without a network connection.

### Graphics benchmark

The [Phase 8 results](tests/phase8-results.md) cover the new weather, breakable scenery, graphics performance and the offline upgrade from Phase 7. See the [Phase 7 results](tests/phase7-results.md) for the fixed-resolution comparison, restart and offline checks. The [Phase 5 results](tests/phase5-results.md) cover the original graphics presets.

Set `ARENA_ID` to `port`, `ashfall`, `arctic`, `canyon` or `foundry` to profile one of the new battlefields. Leave `WEATHER` unset for its usual sky. Add `--adaptive` to exercise automatic resolution and report the actual drawing widths.

Run `node tests/graphics-profile.cjs` separately from other tests. Adaptive resolution is disabled during this comparison. The benchmark drives through Depot 07 on wave 30 with eight active opponents, repeated explosions and player damage protection. It samples 180 animation frames after 50 warm-up frames at each width. The camera and action continue across samples. Results include the actual buffer width, FPS, mean, 95th percentile and longest frame time in milliseconds, and WebGL errors.

Set `QUALITY` to `low`, `medium`, `high`, `ultra` or `gpu`, `WEATHER` to `clear`, `rain`, `dust`, `snow`, `cycle`, `night`, `sunset` or `storm`, `CAMERA` to `overhead`, `action`, `chase` or `trackside`, and `WIDTHS` to a comma-separated list such as `1280,1920,2560`. For a native 4K sample use Ultra and width 3840. Short headless samples vary with hardware and browser timing.

For a longer comparison, set `FRAMES=1200` and `WIDTHS=1920`. Run `node tests/graphics-profile.cjs --fixed-step` to advance one sixtieth of a second per frame while measuring actual frame times. The output includes the tank’s position every 240 simulation steps. Set `GAME_DIR` to a second checkout to run the same test against an earlier build. Use identical settings and compare the recorded routes before comparing FPS.

### Long-run checks

See the [Phase 4 results](tests/phase4-results.md) for checkpoint data, timing comparisons and restart results.

Run these separately with the same Playwright installation. The profiler uses a temporary browser profile, a 1280 × 720 viewport and Depot 07 seed `0000002A`. It steers in a circle, aims at the nearest unobstructed opponent and replaces lost armor so each sample can finish. Damage counts include hits that would normally end a run.

| Command | Coverage |
|---|---|
| `node tests/profile.cjs` | Isolated waves 1, 5, 10, 15, 20, 25 and 30. Advances simulation at 60 steps per game second and samples actual rendering in short bursts. |
| `node tests/profile.cjs --paced` | Plays waves 1 and 30 in real time, pacing frames with browser animation callbacks. Set `HZ` to 30, 60 or 120. |
| `node tests/profile.cjs --stress` | Runs continuous play for 20 wall-clock minutes at the browser's native rate, then forces a loss, redeploys and checks warmed renderer counts. |

Add `--lighting` to any long-run command to drive in Trackside with High graphics and the day cycle. This option requires HDR support and warms the yard lights before recording the starting resource counts.

The profiler prints one JSON line per wave. `last` is seconds with a single opponent left and none queued, including combat. `peak` lists independent maxima for enemies, projectiles, repair kits and particles. `cpu` gives mean and 95th percentile milliseconds for updates without rendering, `frame` gives the same statistics for intervals between rendered frames. The real-time modes draw every frame. Renderer counts track loaded geometries and textures, not memory in bytes.

## Tech

- three.js r149 (vendored in `lib/`), WebGL and optional WebGPU effects
- Bundled assets and scripts run without a build step
- WebRTC data channels for two or four players, with optional Google STUN for Internet connections
- Procedural tank models, particles, WebAudio synth SFX, canvas HUD + minimap

## Built With

This game was built using **Qwen4-35b-a3b** `Q4_K_XL` (Extra High reasoning)
with a **Q8_0 Engram Table**, **128k context**, and **f16 KV Cache DType**.
**Astra 6.3** helped develop and test Phases 1–4.

## License

Iron Patrol is free to play. Metrotechs publishes the game software under the [PolyForm Noncommercial License 1.0.0](LICENSE). You can study, modify and share it for permitted purposes, including noncommercial community projects. Include the license or its URL and the required notice when sharing copies.

- **Art and audio.** The [creative works and branding terms](NOTICE.txt) allow the artwork, music and sound effects to travel with the game and noncommercial forks. Standalone reuse requires separate permission unless you already have the right to use those works.
- **Branding.** Clearly identify modified releases as unofficial. You may credit Iron Patrol and Metrotechs without implying endorsement.
- **Commercial distribution.** To discuss a commercial release or other rights outside these grants, [contact Metrotechs](https://github.com/Metrotechs/Iron-Patrol-3D/issues). GitHub issues are public, so please omit confidential details.

Material released under MIT in the original Iron Patrol project through Phase 8 retains its original MIT permissions. The bundled Three.js r149 library remains under its own MIT license. [NOTICE.txt](NOTICE.txt) includes both MIT notices.
