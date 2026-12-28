// Drives the real page in a browser and takes pictures. Run both halves at once:
// node test/play.js <output dir> a & node test/play.js <output dir> b & wait
const { chromium } = require('playwright'), path = require('path'), out = process.argv[2] || '.', half = process.argv[3] || 'a';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.setDefaultTimeout(30000);
  p.on('console', m => /error|warn/i.test(m.type()) && !/GPU stall|ERR_|deprecated with r150|Failed to load/.test(m.text()) && errs.push(m.text())); p.on('pageerror', e => errs.push(e.stack));
  const shot = async n => { await p.waitForTimeout(700); await p.screenshot({ path: path.join(out, n + '.png') }); console.log(n); };
  await p.addInitScript(() => { if (!localStorage.getItem('farpost.design')) localStorage.setItem('farpost.design', '[{"id":"pod"},{"id":"tankM"},{"id":"heron"}]'); });
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForFunction(() => window.game); await p.evaluate(() => { game.view.scale = 0.6; game.view.resize(innerWidth, innerHeight); });   // software rendering is slow
 
  if (half === 'a') { await shot('1-yard');
  await p.keyboard.press('Space'); await p.waitForFunction(() => document.body.className === 'fly'); await p.keyboard.press('g'); await p.waitForTimeout(300); const fast = c => p.evaluate(c => { const f = game.flight, ok = new Function('f', 'return ' + c); while (!f.dead && !ok(f)) f.advance(1 / 60); }, c);
  await fast('f.count !== null && f.count < 1'); await shot('1b-ignition'); await fast('f.agl > 40'); await shot('2-launch');
  const fly = (c, n = 4e5) => p.evaluate(([c, n]) => { const f = game.flight, ok = new Function('f', 'return ' + c); let i = 0; while (!f.dead && !ok(f) && i++ < n) f.advance(1 / 60); return [f.alt, f.dead]; }, [c, n]);
  await fly('f.alt>9e3'); await shot('3-climb'); await fly('f.alt>75e3'); await shot('3b-high'); await fly('!f.auto'); await shot('4-orbit');
  await p.keyboard.press('m'); await shot('5-map');
  await p.evaluate(() => { const f = game.flight; f.planNode(f.t + 700, 1800, 0); }); await shot('6-plan');
  } else if (half === 'c') {     // building, Mac input, planning a burn by clicking the map
    const A = require('assert'), n = () => p.locator('#stack li').count(), n0 = await n(); A.equal(n0, 10); A.equal(await p.locator('#preset option[value="@1"]').count(), 1, 'old rocket kept in a slot');
    await p.click('[data-p=tankS]'); A.equal(await n(), n0 + 1); await p.keyboard.press('Meta+z'); A.equal(await n(), n0); await p.keyboard.press('Meta+Shift+z'); A.equal(await n(), n0 + 1); await p.keyboard.press('Backspace'); A.equal(await n(), n0);
    await p.click('#stack li:nth-child(8)'); await p.click('[data-s=kettles][data-d="1"]'); A.equal(await p.evaluate(() => Sim.assemble(game.flight.design)[0].kn), 2);
    await p.selectOption('#preset', 'Long haul'); A.equal(await p.locator('.warn').count(), 0); await shot('11-longhaul');
    const wheel = (o, id) => p.evaluate(([o, id]) => document.getElementById(id).dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: 640, clientY: 300, ...o })), [o, id]);
    const cam = () => p.evaluate(() => [game.view.dist, game.view.yaw, game.map.z]); let c0 = await cam();
    A.equal(await wheel({ deltaY: -20, ctrlKey: true }, 'view'), false, 'page zoom must be blocked'); let c1 = await cam(); A(c1[0] < c0[0], 'pinch zooms in'); await wheel({ deltaX: 60 }, 'view'); A((await cam())[1] !== c1[1], 'swipe turns');
    await p.selectOption('#preset', 'Postcard'); await p.click('#go'); await p.keyboard.press('Space'); await p.evaluate(() => { const f = game.flight; while (f.landed) f.advance(1 / 60); });
    await p.keyboard.down('d'); await p.waitForTimeout(500); A(await p.evaluate(() => game.flight.om < -0.002), 'D turns right'); await p.keyboard.down('Meta'); await p.keyboard.up('Meta'); await p.waitForTimeout(500); A(await p.evaluate(() => game.flight.input.turn === 0), 'Command releases stuck keys'); await p.keyboard.up('d');
    await p.evaluate(() => { game.launch(); const f = game.flight; f.setAuto('ascend'); while (f.auto && !f.dead) f.advance(1 / 60); f.events.length = 0; }); await p.keyboard.press('m'); await p.waitForTimeout(900);
    const q = await p.evaluate(() => { const m = game.map, z = m.pts.find(a => a[0] < 520 && a[1] > 200 && a[1] < 480 && a[2] > game.flight.t + 60); return z; }); A(q, 'a clickable path point'); await p.mouse.click(q[0], q[1]); A(await p.evaluate(() => !!game.flight.node), 'click plans a burn');
    const b0 = await p.locator('[data-n=pro][data-d="1"]').boundingBox(); await p.mouse.move(b0.x + 9, b0.y + 9); await p.mouse.down(); await p.waitForTimeout(1500); await p.mouse.up(); const pro = await p.evaluate(() => game.flight.node.pro); A(pro > 3, 'holding + adds speed, got ' + pro); await shot('12-burn');
    await p.keyboard.press('k'); await p.keyboard.press('Escape'); await p.keyboard.press('j'); A(await p.evaluate(() => game.flight.orb.pe > 65e5)); await p.reload(); await p.waitForFunction(() => window.game); await p.click('[data-m=resume]'); A(await p.evaluate(() => game.flight.orb.pe > 65e5), 'flight survives a reload');
    console.log('input ok');
  } else {
  const fly = (c, n = 4e5) => p.evaluate(([c, n]) => { const f = game.flight, ok = new Function('f', 'return ' + c); let i = 0; while (!f.dead && !ok(f) && i++ < n) f.advance(1 / 60); return [f.alt, f.dead]; }, [c, n]);
  await p.keyboard.press('Space'); await p.evaluate(() => { const f = game.flight; f.count = 0.01; f.secs.shift(); f.secs[0].fuel = 20; f.launched = true; f.count = null; f.landed = false; const s = f.save(), m = Sim.BODIES[2], r = m.R + 2500; Object.assign(s, { body: 2, x: r * Math.cos(2.4), y: r * Math.sin(2.4), vx: 0, vy: 0, ang: 2.4, holdAng: 2.4, sas: 'up' }); game.resume(s); game.flight.setAuto('land'); game.flight.autoStep = 1; }); await fly('f.agl<40'); await shot('7-moon');
  await fly('f.landed'); await p.evaluate(() => { const s = game.flight.save(), b = Sim.BODIES[3], a = 3.9, h = b.R + 3500; Object.assign(s, { body: 3, reef: 0.8, x: h * Math.cos(a), y: h * Math.sin(a), landed: false, vx: 0, vy: 0, ang: a, holdAng: a, chute: 2, sas: 'up' }); game.resume(s); }); await shot('8-mars');
  await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.click('#dlg .acts button:last-child'); await p.setViewportSize({ width: 700, height: 800 }); await shot('9-pane'); await p.setViewportSize({ width: 390, height: 800 }); await p.click('[data-m=album]'); await shot('10-album'); }
  await b.close(); console.log(errs.length ? 'ERRORS\n' + [...new Set(errs)].join('\n').slice(0, 5000) : 'no page errors'); process.exit(errs.length ? 1 : 0);
})();
