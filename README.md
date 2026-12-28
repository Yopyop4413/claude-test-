# Farpost

An original, realistic 3D rocket launch and spaceflight game. You run a post office with a launch pad: build a full-size rocket, reach orbit around a real-scale Earth, and deliver parcels to the Moon and Mars.

**Play:** double-click `index.html` (Safari or Chrome). There is nothing to install and it works offline.

**Real:** sizes, masses and distances of the Sun, Earth, Moon and Mars; day lengths; Earth's air density by height; engine efficiency, thrust and minimum throttle; drag through the speed of sound; heating; g-forces.
**Simplified:** everything flies in one flat plane from the equator, orbits of worlds are perfect circles, gravity comes from one world at a time, and the rocket is a rigid body. The rockets are fictional.

- `js/sim.js`: flight model, worlds, parts, autopilot (no browser code)
- `js/view.js`: 3D view (three.js, in `vendor/`)
- `js/map.js`: orbit map and burn planning
- `js/main.js`: screens, controls, sound, voice, saving

**Tests**, each group in parallel:

    for m in math orbit moon mars; do node test/sim.test.js $m & done; wait
    for h in a b c; do node test/play.js <picture folder> $h & done; wait   # needs Playwright
