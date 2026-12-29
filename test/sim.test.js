// Flies the preset rockets headlessly. Run all at once:
// for m in math orbit moon mars dock parts; do node test/sim.test.js $m & done; wait
const S = require('../js/sim.js'), A = require('assert'), what = process.argv[2] || 'math';
const { BODIES: B, Flight } = S, PRESETS = require('./rockets.js');
const run = (f, stop, max = 4e5) => { let i = 0; while (!f.dead && !stop(f) && i++ < max) { f.advance(1 / 30); for (const e of f.events) if (['call', 'stage', 'open', 'land', 'soi', 'boom', 'dry', 'kdry'].includes(e.type)) console.log(`   T+${f.met.toFixed(0)}`, e.type, e.text || e.a || e.why || '', `${(f.alt / 1e3).toFixed(1)}km air=${f.air.v.toFixed(0)} q=${f.q.toFixed(1)}kPa g=${f.gf.toFixed(1)}`); f.events.length = 0; } return i; };
const left = f => f.secs.map((s, i) => s.F ? Math.round(s.F / s.mdot * Math.log(S.massOf(f.secs.slice(i)) / (S.massOf(f.secs.slice(i)) - s.fuel))) : 0);
const say = (n, f) => console.log(n.padEnd(18), `T+${f.met.toFixed(0)} ${B[f.body].name} alt=${(f.alt / 1e3).toFixed(1)}km v=${f.speed.toFixed(0)} dv=[${left(f)}] ${f.landed ? 'landed' : `pe=${((f.orb.pe - f.b.R) / 1e3).toFixed(0)} ap=${((f.orb.ap - f.b.R) / 1e3).toFixed(0)}`} ${f.dead || ''}`);
const mu = B[1].mu;
const toOrbit = n => { const f = new Flight(PRESETS[n]); f.setAuto('ascend'); let mq = 0, mg = 0; run(f, f => { mq = Math.max(mq, f.q); mg = Math.max(mg, f.gf); return !f.auto; }); say(n + ' orbit', f); console.log('   max Q', mq.toFixed(1), 'max g', mg.toFixed(1)); A(!f.dead && f.got.includes('orbit'), n + ' failed to reach orbit'); return f; };
const burn = (f, t, p, r = 0, w = 0) => { f.planNode(t, p, r, w); f.setAuto('node'); run(f, f => !f.auto); };
// hill-climb a correction burn onto a target low point
const climb = (f, at, cost, h0) => {
  const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; let x = [0, 0, 0], c = cost(...x); for (let h = h0; h > 0.005; h /= 2) for (let go = true, n = 0; go && n < 60; n++) { go = false; for (const d of D) { const y = S.add(x, d, h), q = cost(...y); if (q < c) { c = q; x = y; go = true; } } }
  console.log('   trim', x.map(v => v.toFixed(2)).join(' '), 'miss km', (c / 1e3).toFixed(1)); f.node = null; if (S.len(x) > 0.02) burn(f, at, ...x); return c; };
const trim = (f, dt, body, want, h0 = 32) => { const at = f.t + dt; return climb(f, at, (p, r, w) => { f.planNode(at, p, r, w); const q = f.nodePath(3).find(l => l.body === body); const c = f.nodePath(1)[0]; return q ? Math.abs(q.k.pe - want) : c.close ? 1e10 + c.close.d : 1e12 + Math.abs(c.k.ap - (B[body].a || 0)); }, h0); };
const goTo = (f, body) => { run(f, f => { if (!f.landed) f.setWarp(9); return f.body === body; }); A.equal(f.body, body); };

if (what === 'math') {
  let bad = 0, seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    const b = B[1 + i % 3], r = b.R * (1.1 + 60 * R() ** 3), th = R() * 7, ve = Math.sqrt(2 * b.mu / r), v = ve * (0.2 + 4 * R()), w = R() * 7;
    const k = S.unit([R() - 0.5, R() - 0.5, R() - 0.5]), tw = q => S.spinAbout(q, k, R0), R0 = R() * 6, s = S.state(tw([r * Math.cos(th), r * Math.sin(th), 0]), tw([v * Math.cos(w), v * Math.sin(w), 0])); if (S.orbit(s, b.mu).pe < b.R * 0.5) continue;
    const p = S.kepler(s, (R() - 0.3) * 60 * r / v, b.mu), hh = o => S.cross3(S.xyz(o), S.vxyz(o)), h = o => S.len(S.add(hh(o), hh(s), -1)), E = o => S.dot(S.vxyz(o), S.vxyz(o)) / 2 - b.mu / S.len(S.xyz(o));
    if (!(Math.abs(h(p) - h(s)) < 1e-5 * r * v && Math.abs(E(p) - E(s)) < 1e-5 * (v * v + ve * ve))) { bad++; console.log(b.name, 'r/R', r / b.R, 'v/ve', v / ve, S.orbit(s, b.mu).e, S.orbit(s, b.mu).pe / b.R, 'dE', (E(p) - E(s)) / (v * v), 'dh', (h(p) - h(s)) / r / v, 'r2/r', Math.hypot(p.x, p.y) / r); }
  }
  A.equal(bad, 0, bad + ' bad orbits');
  const near = (a, b, t, m) => A(Math.abs(a / b - 1) < t, `${m}: ${a} vs ${b}`);
  near(B[1].mu / B[1].R ** 2, 9.81, 0.003, 'Earth gravity'); near(Math.sqrt(mu / (B[1].R + 400e3)), 7669, 0.002, 'ISS speed'); near(-2 * Math.PI / B[2].n / 86400, 27.4, 0.01, 'Moon month'); near(-B[1].w * B[1].R, 465, 0.01, 'spin'); near(B[2].mu / B[2].R ** 2, 1.62, 0.01, 'Moon gravity'); near(-2 * Math.PI / B[3].n / 86400, 687, 0.002, 'Mars year');
  for (const n in PRESETS) { const s = S.stats(PRESETS[n]); console.log(n, s.mass.toFixed(0) + 't', s.dv.toFixed(0) + 'm/s', s.stages.map(q => q.dv.toFixed(0) + '@' + q.twr.toFixed(2)).join(' ')); A(!S.fatal(PRESETS[n])); A.deepEqual(S.problems(PRESETS[n]), []); }
  { const f = new Flight(PRESETS.Postcard); f.stage(); run(f, f => f.launched); f.sas = 'up'; run(f, f => f.met > 45); f.sas = 'hold'; f.holdDir = S.spinAbout(f.nose, f.roof, -1.3); run(f, f => f.met > 90); A(/broke apart/.test(f.dead), 'hard turn at speed breaks the rocket'); }
}
if (what === 'orbit') { const f = toOrbit('Postcard'); A(f.met > 380 && f.met < 720, 'ascent should take 6 to 12 minutes'); f.setAuto('land'); let g = 0, T = 0; run(f, f => { g = Math.max(g, f.gf); T = Math.max(T, f.temp); return f.landed; }); console.log('   entry g', g.toFixed(1), 'peak °C', (T - 273).toFixed(0)); say('home', f); A(f.landed && f.got.includes('home')); }
if (what === 'moon') {
  const f = toOrbit('Moon mail'), r = f.r, dv = Math.sqrt(mu * (2 / r - 2 / (r + B[2].a + 1e6))) - f.speed; let best = null;
  for (const d of [dv - 5, dv, dv + 10, dv + 20]) for (let i = 1; i < 400; i++) { f.planNode(f.t + 600 + f.orb.T * i / 400, d, 0); const q = f.nodePath(3).find(l => l.body === 2); if (q) { const e = Math.abs(q.k.pe - (B[2].R + 60e3)); if (!best || e < best.e) best = { e, t: f.node.t, d }; } }
  f.node = null; A(best, 'no window'); burn(f, best.t, best.d); say('coasting', f); trim(f, 400, 2, B[2].R + 60e3, 128); trim(f, 4e4, 2, B[2].R + 60e3); goTo(f, 2); trim(f, 300, 2, B[2].R + 50e3); say('at the Moon', f);
  const o = f.orb, at = S.kepler(f, o.toPe, B[2].mu); burn(f, f.t + o.toPe, Math.sqrt(B[2].mu / o.pe) - S.len(S.vxyz(at))); say('Moon orbit', f); A(f.got.includes('moonorb'));
  f.setAuto('land'); run(f, f => f.landed); say('Moon landing', f); A(f.landed && f.got.includes('pipland'));
  f.setAuto('ascend'); run(f, f => !f.auto); say('Moon ascent', f); A(!f.dead && f.orb.pe > B[2].R + 1e4);
  best = null; for (let i = 1; i < 240; i++) for (const p of [790, 820, 850, 880, 910, 950, 1000]) { f.planNode(f.t + 120 + f.orb.T * i / 240, p, 0); const q = f.nodePath(3).find(l => l.body === 1), e = q && Math.abs(q.k.pe - (B[1].R + 42e3)); if (q && (!best || e < best.e)) best = { e, t: f.node.t, p }; }
  f.node = null; burn(f, best.t, best.p); goTo(f, 1); trim(f, 600, 1, B[1].R + 42e3); say('heading home', f);
  f.setAuto('land'); let g = 0, T = 0; run(f, f => { g = Math.max(g, f.gf); T = Math.max(T, f.temp); return f.landed; }); console.log('   entry g', g.toFixed(1), 'peak °C', (T - 273).toFixed(0)); say('home', f); A(f.landed && f.got.includes('pipback'));
}
if (what === 'mars') {
  const f = toOrbit('Long haul'); let best = null; const ph = () => -S.wrap((B[3].th0 + B[3].n * f.t) - (B[1].th0 + B[1].n * f.t));
  run(f, f => (f.setWarp(8), ph() < 0.79 && ph() > 0.6)); f.setWarp(0);
  for (let d = 3560; d < 3760; d += 20) for (let i = 1; i < 120; i++) { f.planNode(f.t + 900 + f.orb.T * i / 120, d, 0); const L = f.nodePath(3), q = L.find(l => l.body === 3), c = L.find(l => l.body === 0); const e = q ? q.k.pe : c && c.close ? 1e9 + c.close.d : 1e15; if (!best || e < best.e) best = { e, t: f.node.t, d }; }
  f.node = null; console.log('   window', best); burn(f, best.t, best.d); say('ejected', f); goTo(f, 0);
  // steer for an encounter first, then refine it
  { const at = f.t + 125 * 86400; climb(f, at, (p, r, w) => { f.planNode(at, p, r, w); const L = f.nodePath(3), q = L.find(l => l.body === 3), c = L[0].close; return q ? Math.abs(q.k.pe - B[3].R) : c ? 1e10 + c.d : 1e16; }, 512); }
  goTo(f, 3); trim(f, 3600, 3, B[3].R + 34e3); say('at Mars', f); A(f.got.includes('saffly'));
  f.setAuto('land'); f.autoStep = 1; let g = 0, T = 0; run(f, f => { g = Math.max(g, f.gf); T = Math.max(T, f.temp); return f.landed; }); console.log('   entry g', g.toFixed(1), 'peak °C', (T - 273).toFixed(0)); say('Mars landing', f); A(f.landed && f.got.includes('safland'));
}
if (what === 'dock') {
  const base = toOrbit('Depot'); base.goal; const rec = { id: 'a', name: 'Depot', s: base.save() };
  { const f = new Flight(null, rec.s); f.t; const p = S.where(rec, f.t + 50000), k = S.kepler(f, 50000, mu); A(Math.hypot(p.x - k.x, p.y - k.y, p.z - k.z) < 1, 'parked ship follows its orbit'); }
  const f = new Flight(PRESETS.Ferry, null, 86400); f.others = [rec]; f.setAuto('ascend'); run(f, f => !f.auto); say('ferry up', f); A(!f.dead);
  f.tgt = 'a'; f.setAuto('meet'); let last = -1; run(f, f => { const key = f.auto === 'node' ? 'node' : f.autoStep; if (key !== last) { last = key; const q = f.relative(); console.log('   step', f.auto, f.autoStep, 'T+' + f.met.toFixed(0), q ? (q.d / 1e3).toFixed(2) + 'km ' + q.v.toFixed(1) + 'm/s' : '', 'gas', f.gas.toFixed(2)); } for (const e of f.events) if (e.type === 'say') console.log(e.text); return f.mated || !f.auto; });
  say('docked', f); A(f.mated, 'should dock'); A(f.got.includes('dock')); const m0 = f.mass, a0 = f.mated.fuel; for (let i = 0; i < 600; i++) f.pump(1, 1 / 60); A(Math.abs(f.mass - m0) < 1e-6 && f.mated.fuel < a0, 'fuel moves, mass stays');
  const back = f.undock(); A(back && f.others.length === 1); run(f, f => f.met > back.s.t - 86400 + 60 + 0 || f.relative().d > 20); A(f.relative().d > 10, 'drifts apart'); A(Math.abs(f.mass + S.massOf(back.s.secs) - m0) < 1e-6);
  const c = S.makePart({ id: 'c1', type: 'engine', name: 'Big', r: 1.85, F: 5000, n: 3, fuel: 'lift' }), t = S.makePart({ id: 'c2', type: 'tank', r: 1.85, h: 20 }); A(c.dry > 3 && t.fuel > 180 && t.fuel < 230); A(!S.fatal([{ id: 'pod' }, { id: 'c2' }, { id: 'c1' }]));
}
if (what === 'land') {                // short hops down with weak, strong and absurdly strong engines
  for (const [body, tank, eng] of [[2, 'tankS', 'wren'], [2, 'tankM', 'finch'], [2, 'tankL', 'finch'], [4, 'tankS', 'wren'], [4, 'tankM', 'finch'], [7, 'tankM', 'finch'], [8, 'tankS', 'wren'], [9, 'tankM', 'finch']]) for (const h of [1500, 6000]) for (const full of [0.35, 1]) {
    const f = new Flight([{ id: 'pod' }, { id: tank, side: { legs: 4 } }, { id: eng }]), b = B[body], a = 2.4, r = b.R + h, w = b.w || 0; f.secs[0].fuel *= full; Object.assign(f, { body, x: r * Math.cos(a), y: r * Math.sin(a), vx: -w * r * Math.sin(a), vy: w * r * Math.cos(a), nose: [Math.cos(a), Math.sin(a), 0], holdDir: [Math.cos(a), Math.sin(a), 0], landed: false, launched: true, sas: 'up' }); f.secs[0].lit = true; f.setAuto('land'); f.autoStep = 1; let v = 0; for (let i = 0; i < 6e5 && !f.landed && !f.dead; i++) { v = f.vert; f.advance(1 / 60); }
    console.log('  ', b.name, tank, eng, h, full, f.dead || 'down at ' + v.toFixed(1)); A(f.landed && !f.dead);
  }
}
if (what === 'career') {
  const C = require('../js/career.js'), c = C.fresh(); C.offers(c); A(c.offers.length > 0); A(new Set(c.offers.map(j => j.text)).size === c.offers.length, 'no repeats');
  A(C.locked(c, 'gannet')); A(!C.locked(c, 'swift')); A(C.canMake(c, { type: 'engine', r: 1, F: 9000, fuel: 'lift' })); A(!C.canMake(c, { type: 'tank', r: 1.85, h: 9 }));
  // a first hop from the starting parts must be affordable, reach space and pay for the first research
  const D = [{ id: 'chute' }, { id: 'pod' }, { id: 'shield' }, { id: 'ring' }, { id: 'tankM', side: { fins: 4 } }, { id: 'swift' }]; for (const d of D) A(!C.locked(c, d.id)); A(S.priceOf(D) < c.money / 3); const j = c.offers.find(q => q.k === 'alt'); A(C.take(c, j.id, 0)); const m = c.money, f = new Flight(D), seen = new Set(); f.thr = 1; f.stage(); let done = 0;
  run(f, f => { if (f.launched) { if (C.worth(c, f)) seen.add(C.read(c, f).text); done += C.check(c, f).length; } if (f.orb.ap - f.b.R > 125e3) f.thr = 0; if (f.launched && f.vert < 0 && f.secs.length > 1) { f.sas = 'retro'; f.stage(); } if (f.launched && f.vert < 0 && !f.chute) f.openChute();  return f.launched && f.landed && f.met > 60; });
  A(c.points === 0 && f.data.length >= 3, 'readings ride along'); const D0 = S.link(f); A(D0.ok); const half = C.bank(c, f); A(half > 2); A.equal(C.unsent(c, f), 0); A.equal(C.bank(c, f), 0, 'sending twice pays nothing'); C.bank(c, f, true); A.equal(f.data.length, 0); say('first hop', f); console.log([...seen], c.points, done); A(!f.dead && f.landed); A(done === 1 && c.money > m); A(c.points >= 6, 'enough for a first unlock'); A(C.research(c, 'lift')); A(!C.locked(c, 'heron')); A(!C.research(c, 'nuke')); A(C.salvage(f) > 3);
  for (let i = 0; i < 300; i++) { c.done = i % 20; c.offers = []; for (const q of C.offers(c)) A(q.pay > 0 && !/undefined|NaN/.test(q.text), q.text); }
}
if (what === 'worlds') { for (const b of B) if (b.i) { A(b.soi > b.R * 1.5, b.name + ' pull'); A(Math.abs(b.mu / b.R ** 2 / { earth: 9.82, moon: 1.62, mars: 3.73, mercury: 3.7, venus: 8.87, jupiter: 24.8, io: 1.796, europa: 1.314, ganymede: 1.428, saturn: 10.44, titan: 1.354 }[b.id] - 1) < 0.015, b.name + ' gravity'); if (b.parent > 0) A(b.a < B[b.parent].soi); } }
if (what === 'gear') {
  const C = require('../js/career.js'), at = (d, body, h, o = {}) => { const s = new Flight(d).save(), b = B[body], a = o.a ?? 2.4, r = b.R + h, v = o.v ? Math.sqrt(b.mu / r) : 0; Object.assign(s, { t: o.t || 0, body, x: r * Math.cos(a), y: r * Math.sin(a), vx: -Math.sin(a) * v, vy: Math.cos(a) * v, nose: [Math.cos(a), Math.sin(a), 0], holdDir: [Math.cos(a), Math.sin(a), 0], landed: false, launched: true, sas: 'up', gasCap: 0.5 }, o.s); return new Flight(null, s); };
  const core = [{ id: 'probe' }, { id: 'tankM' }, { id: 'finch' }], sun = [{ id: 'probe', side: { sails: 2 } }, { id: 'tankM' }, { id: 'finch' }]; A(S.problems(core).some(q => /battery/.test(q))); A(!S.problems(sun).some(q => /battery/.test(q)));
  let f = at(core, 1, 4e5, { v: 1 }); f.warp = 4; while (f.t < 5000) f.advance(0.1); A(f.asleep, 'a core with no power sleeps'); f.thr = 1; f.input.turn = 1; const a0 = f.nose; f.warp = 0; f.advance(0.05); A.equal(f.thr, 0); A(S.angle(f.nose, a0) < 0.01);
  f = at(sun, 1, 4e5, { v: 1 }); f.warp = 4; let dark = 0, low = 1; while (f.t < 12000) { f.advance(0.1); if (!f.sunlit) dark++; low = Math.min(low, f.pow / f.kit.cap); } console.log('night share', dark, 'lowest charge', low.toFixed(2)); A(!f.flat && low < 0.9 && dark > 10, 'panels carry it through the night');
  const old = new Flight(new Flight(core).secs ? core : core).save(); delete old.pow; old.launched = true; f = new Flight(null, old); f.power(1e7); A(!f.flat, 'old ships never run flat');
  // radio: near side of the Moon hears home, the far side needs a relay, and range counts
  const E = S.relPos(B[2], 0), near = Math.atan2(-E.y, -E.x), W = [{ id: 'pod', side: { whip: 1 } }, { id: 'tankM' }, { id: 'finch' }]; A(S.link(at(W, 2, 2e5, { a: near })).ok, 'near side'); f = at(W, 2, 2e5, { a: near + Math.PI }); A.equal(S.link(f).why, 'Blocked'); A.equal(S.link(at(core, 2, 2e5, { a: near })).why, 'Too far');
  const R = at(W, 2, 2.2e7, { a: near + 1.9, v: 1 }); f.others = [{ id: 'r', name: 'Relay', s: R.save() }]; console.log(S.link(f)); A(S.link(f).ok, 'relay carries it');
  // drive on the Moon, then fill the tank from the ground
  const rover = [{ id: 'pod' }, { id: 'drill', side: { sails: 4 } }, { id: 'cell' }, { id: 'tankS', side: { wheels: 4 } }, { id: 'wren' }]; f = at(rover, 2, 0, { a: near + 1 }); f.settle(true); f.landed = true; f.secs[0].fuel = 1; f.skill = { engineer: 2 }; f.input.pitch = -1; const s0 = f.spot; for (let i = 0; i < 1500; i++) f.advance(0.06); console.log('drove', f.odo.toFixed(0), 'm'); A(f.odo > 300 && S.dot(S.add(f.spot, s0, -1), S.east(s0)) > 0 && f.landed && !f.dead); { const c0 = f.course, o0 = f.odo; f.input.pitch = 0; f.input.turn = 1; for (let i = 0; i < 20; i++) f.advance(0.05); A(Math.abs(S.wrap(f.course - c0)) > 0.4, 'steers'); } f.input.turn = f.input.pitch = 0; for (let i = 0; i < 200; i++) f.advance(0.05); A.equal(f.roll, 0);
  f.drilling = true; const t0 = f.t; f.warp = 4; while (f.drilling && f.t < t0 + 2000) f.advance(0.05); console.log('made', f.made.toFixed(2), 't in', (f.t - t0).toFixed(0), 's, charge', f.pow.toFixed(0)); A(f.made > 3.9 && f.secs[0].fuel <= f.secs[0].cap); A(f.got.includes('mine')); const g = new Flight(null, f.save()); A.equal(g.kit.cap, f.kit.cap); A(!('_k' in f.save()));
  const list = []; for (let i = 0; i < 30; i++) list.push(C.recruit(list)); A.equal(new Set(list.map(q => q.id)).size, 30); list[0].xp = 9; list[0].job = 'pilot'; A.equal(C.skills([list[0]]).pilot, 3); f.been.L2 = f.been.V2 = true; A(C.earned(f) >= 6);
  const c = C.fresh(); A.equal(C.cap(c, 'pad'), 200); A(C.upgrade(c, 'pad')); A.equal(C.cap(c, 'pad'), 800); A(!C.upgrade(c, 'pad')); A.equal(C.cap({}, 'pad'), Infinity, 'old careers keep the big pad'); A.equal(C.cap({ pad: 1 }, 'pad'), 800); A.equal(C.cap(null, 'crew'), 40);
  c.points = 200; c.tech = ['upper']; A(!C.research(c, 'dock'), 'small lab'); c.money = 1e4; for (const k in C.BASE) while (C.upgrade(c, k)); A(Object.values(c.lv).every(l => l === 2)); A(C.research(c, 'dock')); const k = C.fresh(); C.offers(k); A(C.take(k, k.offers[0].id, 0) && C.take(k, k.offers[0].id, 0) && !C.take(k, k.offers[0].id, 0), 'two jobs at first'); A(C.policy(k, 'grant') && !C.policy(k, 'press')); const j = k.taken[0]; A.equal(C.left(k, j), Math.round(j.pay * 0.8) - j.adv);
}
if (what === 'tilt') {                 // orbits that are not over the equator
  const go = az => { const f = new Flight(PRESETS.Postcard); f.az = az; f.setAuto('ascend'); run(f, f => !f.auto); const i = f.orb.inc * 180 / Math.PI; say('heading ' + az, f); console.log('   tilt', i.toFixed(1), 'pe', ((f.orb.pe - B[1].R) / 1e3).toFixed(0)); A(!f.dead && f.got.includes('orbit')); return [f, i]; };
  A(go(90)[1] < 0.5); const [f, i] = go(45); A(Math.abs(i - 45) < 1.5); A(Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map(k => Math.abs(S.kepler(f, f.orb.T * k / 8, mu).z))) > 4.4e6, 'goes far north and south');
  const [p, j] = go(0); A(Math.abs(j - 90) < 1.5 && p.got.includes('polar'));
  const z = new Flight(null, f.save()), h = S.spinAbout(z.orb.h, z.up, 0.2); z.planTilt(h); const dv = z.node.dv; z.setAuto('node'); run(z, z => !z.auto); console.log('   plane change', dv.toFixed(0), 'm/s, off by', (S.angle(z.orb.h, h) * 57.3).toFixed(2)); A(S.angle(z.orb.h, h) < 0.01); A(Math.abs(z.orb.a / f.orb.a - 1) < 0.01);
  const old = f.save(); for (const k of ['nose', 'roof', 'z', 'vz', 'om', 'holdDir', 'spot', 'rest']) delete old[k]; Object.assign(old, { x: 0, y: 6.6e6, vx: 7770, vy: 0, ang: 0.3, om: 0, holdAng: 0.3 }); const w = S.where({ s: old }, old.t + 5000); A(isFinite(w.z) && w.nose); const q = new Flight(null, old); for (let k = 0; k < 50; k++) q.advance(0.05); A(isFinite(q.x + q.nose[0]) && !q.dead);
  Object.assign(old, { landed: true, site: 1, y: B[1].R + 5 }); const g = new Flight(null, old); g.advance(0.05); A(S.angle(g.nose, g.up) < 1e-6 && g.landed && !g.dead); A(Math.abs(S.where({ s: old }, 9).z) < 1);
}
if (what === 'plane') {
  const D = [{ id: 'cockpit' }, { id: 'tankM', side: { wings: 2, gear: 1 } }, { id: 'tankS', side: { tail: 1 } }, { id: 'kite' }], log = (f, n) => { const [x, z] = S.siteOf(f.here); console.log('  ', n, 'T+' + f.met.toFixed(0), 'x', x.toFixed(0), 'z', z.toFixed(0), 'agl', f.agl.toFixed(1), 'v', f.air.v.toFixed(0), 'vs', f.vert.toFixed(1), 'lean', (f.lean * 57.3).toFixed(1), 'tip', (f.tip * 57.3).toFixed(1), 'thr', f.thr.toFixed(2), 'fuel', f.secs[0].fuel.toFixed(1), f.auto, f.autoStep, f.dead || ''); };
  A.deepEqual(S.problems(D), []); const f = new Flight(D); A(f.plane && f.prone && f.onRunway && Math.abs(f.course * 57.3 - 90) < 0.1); const step = (s, ev = 15, n = '') => { for (let i = 0; i < s * 30 && !f.dead; i++) { f.advance(1 / 30); if (i % (ev * 30) === 0) log(f, n); } A(!f.dead, f.dead); };
  f.setAuto('ascend'); A.equal(f.auto, 'takeoff'); step(30, 5, 'up'); A(!f.landed); step(150, 30, 'climb'); A(Math.abs(f.agl - 3000) < 150 && Math.abs(f.tip) < 0.03, 'levels at 3 km'); 
  f.setAuto(null); f.thr = 1; f.input.turn = -1; const c = f.course; step(25, 5, 'right turn'); f.input.turn = 0; A(S.wrap(f.course - c) > 0.6, 'D turns right'); step(8, 4, 'level out'); A(Math.abs(f.tip) < 0.05); f.input.pitch = 1; step(3, 1, 'pull up'); f.input.pitch = 0; A(f.lean > 0.3); f.input.pitch = -1; step(2.5, 1); f.input.pitch = 0; f.input.roll = 1; step(5, 1, 'roll'); f.input.roll = 0; step(10, 5, 'recover');
  const back = (n, max = 1500) => { f.thr = 0.6; f.setAuto('land'); A.equal(f.auto, 'runway'); let i = 0, s = -1; while (!f.landed && !f.dead && i++ < max * 30) { f.advance(1 / 30); if (i % 900 === 0 || f.autoStep !== s || f.rolling && i % 150 === 0) { log(f, n); s = f.autoStep; } for (const e of f.events) if (e.type === 'touch') console.log('   touchdown', e.v.toFixed(2)); f.events.length = 0; } log(f, n); A(f.landed && !f.dead && f.onRunway, f.dead || 'stops on the runway'); };
  back('home'); A(f.got.includes('plane')); f.setAuto('ascend'); A(!f.dead); step(40, 20, 'again'); f.setAuto(null); step(5); f.input.turn = 1; step(40, 20); f.input.turn = 0; back('second');
  const g = new Flight([{ id: 'cockpit' }, { id: 'tankM', side: { wings: 2, gear: 1 } }, { id: 'kite' }]); A(S.problems([{ id: 'cockpit' }, { id: 'tankM', side: { wings: 2, gear: 1 } }, { id: 'kite' }]).some(p => /Tail/.test(p))); const h = new Flight(null, f.save()); h.advance(0.05); A(h.landed && h.prone && Math.abs(h.agl) < 0.01); A(!S.where({ s: f.save() }, f.t + 1e5).leg);
}
if (what === 'parts') {                 // every shelf part is reachable, sound, and does what it says
  const C = require('../js/career.js'), P = S.PARTS, all = Object.values(P).filter(p => !p.custom), D = (...a) => a.map(q => typeof q === 'string' ? { id: q } : q);
  const c = C.fresh ? C.fresh() : { tech: [] }, open = id => !C.locked({ ...c, tech: C.TECH.map(t => t.id) }, id); for (const p of all) { A(open(p.id), p.id + ' can be researched'); A(p.name && p.d && p.dry > 0 && S.cost(p) > 0, p.id); }
  A.equal(new Set(all.map(p => p.name)).size, all.length, 'names are unique'); for (const p of all) if (p.fuel && p.kind === 'tank') A(p.fuel < Math.PI * p.r * p.r * p.h * 1.05, p.name + ' holds what its size allows');
  for (const p of all) { const d = p.kind === 'side' ? [{ id: 'probe' }, { id: 'tankM', side: { [p.slot]: p.n }, t: p.slot === 'kettles' ? { kb: p.id } : undefined }, { id: 'swift' }] : D('probe', p.id, 'tankM', 'swift'), z = S.assemble(d); A(isFinite(S.massOf(z)) && isFinite(S.comOf(z)) && isFinite(S.aero(z).y), p.id); }
  const fly = (d, n) => { A(!S.fatal(d), n + ': ' + S.problems(d)); const f = new Flight(d); f.setAuto('ascend'); run(f, f => !f.auto); say(n, f); return f; };
  const f = fly(D('dart', 'chick', 'trunk', 'cellS', 'tankT', 'midge', 'ringS', 'tankC', 'plover', 'ringS', 'tankC', 'tankC', 'swift'), 'Narrow probe'); A(!f.dead && f.orb.pe > f.b.R + 1.4e5, 'narrow rocket reaches orbit'); A(f.kit.probe && !f.kit.crewed); A.equal(new Flight(D('thimble', 'tankC', 'swift')).kit.seats, 1);
  const f0 = fly(D('thimble', 'ring', 'tankM', 'finch', 'ring', 'tankL', 'ibis'), 'Telegram'); A(!f0.dead && f0.orb.pe > f0.b.R + 1.4e5, 'capsule reaches orbit'); f0.setAuto('land'); run(f0, f => f.landed); say('Telegram home', f0); A(f0.landed && !f0.dead, 'comes home on its own shield and canopy: ' + f0.dead);
  const f1 = fly([...D('chuteL', 'coach', 'cargo', 'griddle', 'ringW', 'tankU', 'skua', 'ringW', 'tankU'), { id: 'tankU', side: { kettles: 2, fins: 4 }, t: { kb: 'urn' } }, ...D('albatross')], 'Bucket heavy'); A(!f1.dead && f1.orb.pe > f1.b.R + 1.4e5);
  f1.setAuto('land'); run(f1, f => f.landed); say('Heavy home', f1); A(f1.landed && !f1.dead, String(f1.dead));
  { const g = new Flight([{ id: 'chute' }, { id: 'pod' }]); g.launched = true; g.landed = false; g.count = null; g.rail = null; g.pos = S.mul(g.up, g.b.R + 7000); A.equal(g.maxWarp(), 2, 'no big warp in air'); g.openChute(); let top = 0, low = 9, n = 0; while (!g.landed && !g.dead && n++ < 1e5) { g.setWarp(9); g.advance(1 / 60); top = Math.max(top, g.warp); if (g.agl < 40) low = Math.min(low, g.warp); } console.log('   canopy warp', S.WARPS[top], 'real seconds', (n / 60).toFixed(0), g.dead || 'landed'); A(top === 4 && low <= 2 && g.landed && !g.dead, 'fast under the canopy, slow at the ground'); }
  const drop = n => { const f = new Flight([{ id: 'probe' }, { id: 'tankM', side: n ? { flaps: n } : {}, t: { fill: 0 } }, { id: 'swift' }]), u = f.up; f.launched = true; f.landed = false; f.count = null; f.rail = null; f.pos = S.mul(u, f.b.R + 6000); f.sas = 'up'; let v = 0; for (let i = 0; i < 60 * 40 && f.alt > 800; i++) { f.advance(1 / 60); v = f.air.v; } return v; };
  const a = drop(0), b = drop(4); console.log('   falling stage', a.toFixed(0), 'm/s, with air brakes', b.toFixed(0)); A(b < a * 0.75, 'air brakes slow a fall');
}
console.log(what, 'ok');
