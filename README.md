# Farpost

**This game was made by AI.** The code, art, sounds and writing were all made with AI.

An original, realistic 3D rocket launch and spaceflight game. You run a post office with a launch pad: design your own rockets and parts, launch from a real-scale Earth, fly jet planes off a runway, dock ships in orbit, walk on other worlds, and run a career.

**Play:** double-click `index.html` (Safari or Chrome). There is nothing to install and it works offline.

**Mac and Windows apps:** in `desktop/`, run `npm install`, then `npm run build:mac` (on a Mac, makes `out/Farpost-mac.dmg` for Intel and Apple chips) or `npm run build` (makes `out/Farpost-Setup.exe`; on Linux this needs Wine). They are not signed with paid certificates, so each system shows a warning the first time. They work offline, keep their own saves and update themselves: the installed app looks at this repository's Releases page when it opens and every 4 hours, downloads in the background and installs when the game closes, or right away from the blue button. On a Mac it has to be in Applications for that. The Windows zip does not update.

**New app version:** raise `version` in `desktop/package.json`, commit, then push a tag with the same number (`v1.1.0`). `.github/workflows/desktop.yml` tries a real update on both systems and puts the installers on the Releases page. Local test: `node test-build.js <folder>`, then `node test-update.js <folder>`.

In a browser on Windows, C lowers the throttle instead of Ctrl, because Ctrl+W would close the tab.

- **Build:** no ready-made rockets. Stack parts on an empty pad, or design tanks, engines, nose cones and frames in the workshop. The shelf has parts for tiny narrow rockets up to giants.
- **Tune:** click a part to set its fuel, thrust limit, paint, and the kind, height and turn of what hangs on its sides (solid and liquid boosters, drop tanks). Copy, save and share stages and whole designs.
- **Engineer's desk:** numbers for every stage on any world, a trip planner, advice, balance marks, and a test flight that runs the real flight model in seconds.
- **Planes:** the Hangar is a second workshop. Cockpit, jet, wings, tail and landing gear, then roll down the runway, bank, stall and land by hand or with the autopilot.
- **Orbits in 3D:** launch on any heading, orbit over the poles, burn north or south to change tilt, and turn the map with a drag.
- **Flight school:** ten missions from your first hop to a Moon landing and a docking, with briefings, a coach who watches what you do, checkpoints and three stars each. Fail one and you go back to its start.
- **Flight report:** charts and a log of every flight (H). **Controllers:** Xbox and PlayStation pads work. **Your flag:** design it, then see it on tanks, at the base and on other worlds.
- **Space rocks:** find one at Tracking, dock with it, mine it for fuel or push it somewhere else.
- **Lost letters:** three on every world you can stand on. Land, follow the red light, and read them.
- **Bug reports:** the main menu and the pause menu open a short form, with the state of the game written out to go with it.
- **Ship lights:** press R. The beam points at your docking target, at the ground when low, or straight ahead.
- **Photo mode:** press 0 to stop the clock and take a picture or a postcard. **Music:** quiet and made up as it plays.
- **Saves:** a main menu with as many separate games as you like, in free play or career. Esc pauses.
- **Ships:** everything you leave in space stays there on one shared clock. Meet, dock, undock.
- **Autopilot fast forward:** the autopilot speeds up time by itself through climbs, long burns and coasts, and slows down when it matters. Press , and . to set a limit, or turn it off in Settings.
- **Wormholes:** a Nightjar borer opens one the way physicists think it could be done: catch a wormhole of the quantum foam, blow it up, prop it open with negative energy. Both mouths are born together. One stays in the orbit where you made it, the other rides with you and weighs 60 t until you set it down, around any world or any star. Then fly into either mouth and come out of the other with the speed you had.
- **Refueling:** pump fuel and thruster gas between docked ships, or through a Garden hose with no port at all, in orbit or landed side by side. Press Refuel next to a tanker and the autopilot flies there and fills up. Milk churn and Milk float tanks are made for tankers, and the engineer’s desk says how much a rocket can deliver.
- **Condor:** a fusion torch. The strongest engine in the game and more than ten times as efficient as a normal one. It eases off at 5 g by itself.
- **Stations:** pick a station with Build on, build a piece and press Launch: the game waits for the right moment, flies there and docks by itself. Drop the engine to free its port. A Sub office is a whole station core in one part. The Dock screen comes up by itself within 3 km and shows the port, your closing speed, how far off you are and what to do next. You can also dock ships to the four sides of a Sorting hub, or to a port on the nose or tail. Fly any ship in the stack, undock them in any order, and move crew between them.
- **Cargo:** a Clamshell base wraps a fairing around what is above it, which splits open in space. Pack holds with mail crates, fuel drums, small satellites and a rover, then open the doors and unload them.
- **Satellites with jobs:** Long ear passes radio on from the outer planets, Sunflower beams power to ships nearby, Map maker finds flat ground for the autopilot, Weather eye shows the next day at the pad, Stargazer finds space rocks, Postcard camera earns money, and Night nurse helps crews fix things faster.
- **Smoke and dust drawn from NASA footage:** steam pours out of the launch trench, boosters land in a flat glowing cloud, Mars dust is red, Moon dust leaves in thin sheets, and capsules splash.
- **Outside:** walk on the ground, float in orbit, plant flags, take samples.
- **Career (optional):** jobs (from first hops to rescuing stranded couriers), money, readings, research and recovered parts. Whatever you bring home, in a career or a company, is refunded at full price less the fuel.
- **Power and radio:** solar panels, batteries and nuclear pots keep ships awake. Readings are sent home by antenna or dish, with relay ships for the far side of a world, or carried back.
- **Rovers and mining:** drive on wheels, and make fuel from the ground.
- **Crew:** hire pilots, scientists and engineers, who level up when they come home. Flight school has five step by step lessons.
- **The base:** eight buildings and a runway on their own streets, each a door you click: Assembly, Hangar, Launch pad, Tracking, Mission control, Research lab, Crew house, Post office. In a career each has three levels that change how it looks and what it allows, plus a research tree and policies.
- **Other stars:** build a ship with a Tern or Godwit star drive, Star jars, a Bow plate, a Dormouse bay for the crew and a Lighthouse laser. Get to orbit, open the star map and cross to Proxima, Barnard’s Star or TRAPPIST-1, with 13 worlds to orbit and land on. A crossing takes a century or more, and Fast forward runs it in about half a minute. You can save fuel for the way back.
- **Trips:** pick a world on the map and press Go there. The game works out every burn on the way: leaving, fixing the path, braking into orbit, even waiting for the right week to leave for Mars. The flight director shows each burn so you can fly it yourself, or press Fly there for me. It warns you when fuel looks short.
- **Map:** 3D worlds and orbits. Click your path to plan a burn or warp there, pull the six handles to change it, drag the middle to move it. Markers for high and low points, encounters, orbit crossings and closest approach. Double-click or Tab to look at another world.
- **Weather:** clouds, rain and thunderstorms at the base change every few hours. It is only for looks and sound, and Settings can turn it off.
- **Boosters that land themselves:** tick “Fly back to the landing pad” on a liftoff engine or on side boosters. After they drop they flip, burn back, steer with grid fins, unfold their legs and land on the landing pad. Press Watch to ride along. In a career, the parts are worth money again.
- **Ship lights:** on by default. Lamps down the hull and boosters, amber blinkers at the joints, red and green at the sides, white flashers, lit cabin windows and floodlights at night. R turns them off.
- **Kingfisher engine:** a jet that turns into a rocket. It breathes air on the way up and hardly touches its fuel, then shuts its inlets and carries on into space. It changes over by itself, or you pick Auto, Jet or Rocket. On a plane, “Fly to orbit” goes from the runway to space, and “Land for me” brings it back to the runway.
- **Bases:** with a company, land a courier on another world, go outside and press “Stay and start a base”. They stay behind and live on Mail crates. Every crate you bring earns money, the base grows from a camp to a town, and bases with food pay you after each contract. “Land for me” comes down on the base’s own landing circle. You can pick people up again any time.
- **Landing pad:** a wide pad north-east of the launch pad. Press “Land for me” and capsules, engine-and-legs rockets and Condor ships come down on it, from orbit or a short hop, as long as they have the fuel, engine or parachute to do it. If it is out of reach they land where they can.
- **Cockpit:** laid out like an A320's. The flight display has a speed tape, height tape, climb needle, heading strip, horizon and a top line that says what the autopilot is doing. Beside it, an engine and warning screen or a navigation display. The panel at the top holds the speed, heading, height and climb rate you dial in: AP1 flies them in a plane, A/THR holds just the speed, APPR lands. In a rocket it sets the launch direction and orbit height. Chimes and a voice call out trouble and height.
- **Flight director:** steer until the green cross is in the middle, and the nose is where it should be: up to orbit, on a burn, down to a landing, or back to the runway. A green mark on the throttle shows how much power to use. The FD button turns both off.
- **Revert:** undo a whole flight, back to the pad or to assembly.
- **Worlds:** Sun, Mercury, Venus, Earth, Moon, Mars, Jupiter, Io, Europa, Ganymede, Saturn, Titan, Callisto, Enceladus, Ceres, Uranus, Neptune, Triton, Pluto.

**Real:** sizes, masses and distances of the worlds; day lengths; Earth's air density by height; engine efficiency and minimum throttle; drag through the speed of sound; heating; g-forces.
**Other stars:** distances, directions, planet sizes, masses and years are measured values, except that only a lower limit on the mass is known for the planets of Proxima and Barnard’s Star, so their sizes are estimates. What their ground and air look like is a guess. The star drive runs at the best exhaust speed deuterium and helium-3 fusion could reach in theory, 15,000 km/s. Nobody has built one.

**Simplified:** the launch site is on the equator, orbits of worlds are perfect circles (at their real tilts; Pluto's real one is not very round), worlds spin upright, wings and jets use rough formulas, gravity comes from one world at a time, the rocket is a rigid body, and starting positions of the planets are made up. Power, radio range and mining speed are tuned for play, not real figures. The rockets are fictional.

- `js/sim.js`: flight model, worlds, parts, docking, autopilot (no browser code)
- `js/plan.js`: trip planning, design advice, share codes, test flight (no browser code)
- `js/career.js`: jobs, research, money (no browser code)
- `js/letters.js`: the lost letters
- `js/weather.js`: clouds, rain and storms at the base (no browser code)
- `js/crew.js`: walking and floating outside
- `js/log.js`, `js/pad.js`, `js/flag.js`, `js/music.js`: flight recorder, controllers, flag designer, music
- `js/school.js`: the flight school missions
- `js/title.js`: the scenes behind the main menu
- `js/ship.js`: how rocket parts look: shapes, metal and paint surfaces, reflections
- `js/base.js`: the space center buildings, streets and traffic
- `js/view.js`: 3D view (three.js, in `vendor/`)
- `js/route.js`: trip routes: finds and plans each burn on the way to another world
- `js/stars.js`: star map, its panel and the crossing card
- `js/map.js`: orbit map: paths, markers, burn handles (the worlds behind it are `chart` in `js/view.js`)
- `js/cockpit.js`: the cockpit screens and what they warn about
- `js/main.js`: space center, assembly (drag and drop), cockpit logic, controls, sound, voice, saving
- `desktop/`: the Mac and Windows apps, an Electron window around the same files
- `test/rockets.js`: rockets used only by the tests

**Tests**, each group in parallel:

    for m in math orbit moon mars dock land career worlds stars gear tilt plane parts freight station guide back fuel hurry build condor free firm dockyard chase down bases kingfisher route 'route far near' 'route far hot' 'route far big' 'route far small'; do node test/sim.test.js $m & done; wait; node test/plan.test.js
    for h in a b c d e f g h i j k l count jobs mail m1 m2 m3 n o p q r s t u v w x y z sky bars backs free firm berths berths2 L1 L2 L3 L4 L5 L6 L7 L8 L9 L10; do node test/play.js <picture folder> $h & done; wait   # needs Playwright
    node test/monkey.js 1 60 orbit <picture folder>   # random buttons; also yard, moon, career, plane
