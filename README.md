# Farpost

An original 3D rocket building and spaceflight game. You run a post office with a launch pad: build a rocket, reach orbit, and deliver parcels to two moons and another planet.

**Play:** double-click `index.html` (Safari or Chrome). There is nothing to install and it works offline.

- `js/sim.js`: flight model, worlds, parts, autopilot (no browser code)
- `js/view.js`: 3D view (three.js, in `vendor/`)
- `js/map.js`: orbit map and burn planning
- `js/main.js`: screens, controls, sound, saving

**Tests:** `node test/sim.test.js` flies each preset rocket to its destination. `node test/play.js <dir> a`, `b` and `c` drive the real page (needs Playwright).
