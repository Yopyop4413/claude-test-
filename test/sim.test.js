// Flies the preset rockets headlessly. Run all at once:
// for m in math orbit moon mars dock; do node test/sim.test.js $m & done; wait
const S = require('../js/sim.js'), A = require('assert'), what = process.argv[2] || 'math';
const { BODIES: B, Flight } = S, PRESETS = require('./rockets.js');
const run = (f, stop, max = 4e5) => { let i = 0; while (!f.dead && !stop(f) && i++ < max) { f.advance(1 / 30); for (const e of f.events) if (['call', 'stage', 'open', 'land', 'soi', 'boom', 'dry', 'kdry'].includes(e.type)) console.log(`   T+${f.met.toFixed(0)}`, e.type, e.text || e.a || e.why || '', `${(f.alt / 1e3).toFixed(1)}km air=${f.air.v.toFixed(0)} q=${f.q.toFixed(1)}kPa g=${f.gf.toFixed(1)}`); f.events.length = 0; } return i; };
const left = f => f.secs.map((s, i) => s.F ? Math.round(s.F / s.mdot * Math.log(S.massOf(f.secs.slice(i)) / (S.massOf(f.secs.slice(i)) - s.fuel))) : 0);
const say = (n, f) => console.log(n.padEnd(18), `T+${f.met.toFixed(0)} ${B[f.body].name} alt=${(f.alt / 1e3).toFixed(1)}km v=${f.speed.toFixed(0)} dv=[${left(f)}] ${f.landed ? 'landed' : `pe=${((f.orb.pe - f.b.R) / 1e3).toFixed(0)} ap=${((f.orb.ap - f.b.R) / 1e3).toFixed(0)}`} ${f.dead || ''}`);
const mu = B[1].mu;
const toOrbit = n => { const f = new Flight(PRESETS[n]); f.setAuto('ascend'); let mq = 0, mg = 0; run(f, f => { mq = Math.max(mq, f.q); mg = Math.max(mg, f.gf); return !f.auto; }); say(n + ' orbit', f); console.log('   max Q', mq.toFixed(1), 'max g', mg.toFixed(1)); A(!f.dead && f.got.includes('orbit'), n + ' failed to reach orbit'); return f; };
const burn = (f, t, p, r = 0) => { f.planNode(t, p, r); f.setAuto('node'); run(f, f => !f.auto); };
// hill-climb a correction burn onto a target low point
const trim = (f, dt, body, want, h0 = 32) => {
  const at = f.t + dt, cost = (p, r) => { f.planNode(at, p, r); const q = f.nodePath(3).find(l => l.body === body); const c = f.nodePath(1)[0]; return q ? Math.abs(q.k.pe - want) : c.close ? 1e10 + c.close.d : 1e12 + Math.abs(c.k.ap - (B[body].a || 0)); };
  let p = 0, r = 0, c = cost(0, 0); for (let h = h0; h > 0.005; h /= 2) for (let go = true, n = 0; go && n < 60; n++) { go = false; for (const [a, b] of [[h, 0], [-h, 0], [0, h], [0, -h]]) { const n = cost(p + a, r + b); if (n < c) { c = n; p += a; r += b; go = true; } } }
  console.log('   trim', p.toFixed(2), r.toFixed(2), 'miss km', (c / 1e3).toFixed(1)); f.node = null; if (Math.hypot(p, r) > 0.02) burn(f, at, p, r); return c;
};
const goTo = (f, body) => { run(f, f => { if (!f.landed) f.setWarp(9); return f.body === body; }); A.equal(f.body, body); };

if (what === 'math') {
  let bad = 0, seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    const b = B[1 + i % 3], r = b.R * (1.1 + 60 * R() ** 3), th = R() * 7, ve = Math.sqrt(2 * b.mu / r), v = ve * (0.2 + 4 * R()), w = R() * 7;
    const s = { x: r * Math.cos(th), y: r * Math.sin(th), vx: v * Math.cos(w), vy: v * Math.sin(w) }; if (S.orbit(s, b.mu).pe < b.R * 0.5) continue;
    const p = S.kepler(s, (R() - 0.3) * 60 * r / v, b.mu), h = o => o.x * o.vy - o.y * o.vx, E = o => (o.vx ** 2 + o.vy ** 2) / 2 - b.mu / Math.hypot(o.x, o.y);
    if (!(Math.abs(h(p) - h(s)) < 1e-5 * r * v && Math.abs(E(p) - E(s)) < 1e-5 * (v * v + ve * ve))) { bad++; console.log(b.name, 'r/R', r / b.R, 'v/ve', v / ve, S.orbit(s, b.mu).e, S.orbit(s, b.mu).pe / b.R, 'dE', (E(p) - E(s)) / (v * v), 'dh', (h(p) - h(s)) / r / v, 'r2/r', Math.hypot(p.x, p.y) / r); }
  }
  A.equal(bad, 0, bad + ' bad orbits');
  const near = (a, b, t, m) => A(Math.abs(a / b - 1) < t, `${m}: ${a} vs ${b}`);
  near(B[1].mu / B[1].R ** 2, 9.81, 0.003, 'Earth gravity'); near(Math.sqrt(mu / (B[1].R + 400e3)), 7669, 0.002, 'ISS speed'); near(2 * Math.PI / B[2].n / 86400, 27.4, 0.01, 'Moon month'); near(B[1].w * B[1].R, 465, 0.01, 'spin'); near(B[2].mu / B[2].R ** 2, 1.62, 0.01, 'Moon gravity'); near(2 * Math.PI / B[3].n / 86400, 687, 0.002, 'Mars year');
  for (const n in PRESETS) { const s = S.stats(PRESETS[n]); console.log(n, s.mass.toFixed(0) + 't', s.dv.toFixed(0) + 'm/s', s.stages.map(q => q.dv.toFixed(0) + '@' + q.twr.toFixed(2)).join(' ')); A(!S.fatal(PRESETS[n])); A.deepEqual(S.problems(PRESETS[n]), []); }
  { const f = new Flight(PRESETS.Postcard); f.stage(); run(f, f => f.launched); f.sas = 'up'; run(f, f => f.met > 45); f.sas = 'hold'; f.holdAng = f.ang - 1.3; run(f, f => f.met > 90); A(/broke apart/.test(f.dead), 'hard turn at speed breaks the rocket'); }
}
if (what === 'orbit') { const f = toOrbit('Postcard'); A(f.met > 380 && f.met < 720, 'ascent should take 6 to 12 minutes'); f.setAuto('land'); let g = 0, T = 0; run(f, f => { g = Math.max(g, f.gf); T = Math.max(T, f.temp); return f.landed; }); console.log('   entry g', g.toFixed(1), 'peak °C', (T - 273).toFixed(0)); say('home', f); A(f.landed && f.got.includes('home')); }
if (what === 'moon') {
  const f = toOrbit('Moon mail'), r = f.r, dv = Math.sqrt(mu * (2 / r - 2 / (r + B[2].a + 1e6))) - f.speed; let best = null;
  for (const d of [dv - 5, dv, dv + 10, dv + 20]) for (let i = 1; i < 400; i++) { f.planNode(f.t + 600 + f.orb.T * i / 400, d, 0); const q = f.nodePath(3).find(l => l.body === 2); if (q) { const e = Math.abs(q.k.pe - (B[2].R + 60e3)); if (!best || e < best.e) best = { e, t: f.node.t, d }; } }
  f.node = null; A(best, 'no window'); burn(f, best.t, best.d); say('coasting', f); trim(f, 400, 2, B[2].R + 60e3, 128); trim(f, 4e4, 2, B[2].R + 60e3); goTo(f, 2); trim(f, 300, 2, B[2].R + 50e3); say('at the Moon', f);
  const o = f.orb, at = S.kepler(f, o.toPe, B[2].mu); burn(f, f.t + o.toPe, Math.sqrt(B[2].mu / o.pe) - Math.hypot(at.vx, at.vy)); say('Moon orbit', f); A(f.got.includes('moonorb'));
  f.setAuto('land'); run(f, f => f.landed); say('Moon landing', f); A(f.landed && f.got.includes('pipland'));
  f.setAuto('ascend'); run(f, f => !f.auto); say('Moon ascent', f); A(!f.dead && f.orb.pe > B[2].R + 1e4);
  best = null; for (let i = 1; i < 240; i++) for (const p of [790, 820, 850, 880, 910, 950, 1000]) { f.planNode(f.t + 120 + f.orb.T * i / 240, p, 0); const q = f.nodePath(3).find(l => l.body === 1), e = q && Math.abs(q.k.pe - (B[1].R + 42e3)); if (q && (!best || e < best.e)) best = { e, t: f.node.t, p }; }
  f.node = null; burn(f, best.t, best.p); goTo(f, 1); trim(f, 600, 1, B[1].R + 42e3); say('heading home', f);
  f.setAuto('land'); let g = 0, T = 0; run(f, f => { g = Math.max(g, f.gf); T = Math.max(T, f.temp); return f.landed; }); console.log('   entry g', g.toFixed(1), 'peak °C', (T - 273).toFixed(0)); say('home', f); A(f.landed && f.got.includes('pipback'));
}
if (what === 'mars') {
  const f = toOrbit('Long haul'); let best = null; const ph = () => S.wrap((B[3].th0 + B[3].n * f.t) - (B[1].th0 + B[1].n * f.t));
  run(f, f => (f.setWarp(8), ph() < 0.79)); f.setWarp(0);
  for (let d = 3560; d < 3760; d += 20) for (let i = 1; i < 120; i++) { f.planNode(f.t + 900 + f.orb.T * i / 120, d, 0); const L = f.nodePath(3), q = L.find(l => l.body === 3), c = L.find(l => l.body === 0); const e = q ? q.k.pe : c && c.close ? 1e9 + c.close.d : 1e15; if (!best || e < best.e) best = { e, t: f.node.t, d }; }
  f.node = null; console.log('   window', best); burn(f, best.t, best.d); say('ejected', f); goTo(f, 0);
  // steer for an encounter first, then refine it
  { const at = f.t + 86400, cost = (p, r) => { f.planNode(at, p, r); const L = f.nodePath(3), q = L.find(l => l.body === 3), c = L[0].close; return q ? Math.abs(q.k.pe - B[3].R) : c ? 1e10 + c.d : 1e16; }; let p = 0, r = 0, c = cost(0, 0); for (let h = 128; h > 0.01; h /= 2) for (let go = true; go;) { go = false; for (const [a, b] of [[h, 0], [-h, 0], [0, h], [0, -h]]) { const n = cost(p + a, r + b); if (n < c) { c = n; p += a; r += b; go = true; } } } console.log('   course fix', p.toFixed(1), r.toFixed(1), c); f.node = null; burn(f, at, p, r); }
  goTo(f, 3); trim(f, 3600, 3, B[3].R + 34e3); say('at Mars', f); A(f.got.includes('saffly'));
  f.setAuto('land'); f.autoStep = 1; let g = 0, T = 0; run(f, f => { g = Math.max(g, f.gf); T = Math.max(T, f.temp); return f.landed; }); console.log('   entry g', g.toFixed(1), 'peak °C', (T - 273).toFixed(0)); say('Mars landing', f); A(f.landed && f.got.includes('safland'));
}
if (what === 'dock') {
  const base = toOrbit('Depot'); base.goal; const rec = { id: 'a', name: 'Depot', s: base.save() };
  { const f = new Flight(null, rec.s); f.t; const p = S.where(rec, f.t + 50000), k = S.kepler(f, 50000, mu); A(Math.hypot(p.x - k.x, p.y - k.y) < 1, 'parked ship follows its orbit'); }
  const f = new Flight(PRESETS.Ferry, null, 86400); f.others = [rec]; f.setAuto('ascend'); run(f, f => !f.auto); say('ferry up', f); A(!f.dead);
  f.tgt = 'a'; f.setAuto('meet'); let last = -1; run(f, f => { const key = f.auto === 'node' ? 'node' : f.autoStep; if (key !== last) { last = key; const q = f.relative(); console.log('   step', f.auto, f.autoStep, 'T+' + f.met.toFixed(0), q ? (q.d / 1e3).toFixed(2) + 'km ' + q.v.toFixed(1) + 'm/s' : '', 'gas', f.gas.toFixed(2)); } for (const e of f.events) if (e.type === 'say') console.log(e.text); return f.mated || !f.auto; });
  say('docked', f); A(f.mated, 'should dock'); A(f.got.includes('dock')); const m0 = f.mass, a0 = f.mated.fuel; for (let i = 0; i < 600; i++) f.pump(1, 1 / 60); A(Math.abs(f.mass - m0) < 1e-6 && f.mated.fuel < a0, 'fuel moves, mass stays');
  const back = f.undock(); A(back && f.others.length === 1); run(f, f => f.met > back.s.t - 86400 + 60 + 0 || f.relative().d > 20); A(f.relative().d > 10, 'drifts apart'); A(Math.abs(f.mass + S.massOf(back.s.secs) - m0) < 1e-6);
  const c = S.makePart({ id: 'c1', type: 'engine', name: 'Big', r: 1.85, F: 5000, n: 3, fuel: 'lift' }), t = S.makePart({ id: 'c2', type: 'tank', r: 1.85, h: 20 }); A(c.dry > 3 && t.fuel > 180 && t.fuel < 230); A(!S.fatal([{ id: 'pod' }, { id: 'c2' }, { id: 'c1' }]));
}
if (what === 'land') {                // short hops down with weak, strong and absurdly strong engines
  for (const [body, tank, eng] of [[2, 'tankS', 'wren'], [2, 'tankM', 'finch'], [2, 'tankL', 'finch'], [4, 'tankS', 'wren'], [4, 'tankM', 'finch'], [7, 'tankM', 'finch'], [8, 'tankS', 'wren'], [9, 'tankM', 'finch']]) for (const h of [1500, 6000]) for (const full of [0.35, 1]) {
    const f = new Flight([{ id: 'pod' }, { id: tank, side: { legs: 4 } }, { id: eng }]), b = B[body], a = 2.4, r = b.R + h, w = b.w || 0; f.secs[0].fuel *= full; Object.assign(f, { body, x: r * Math.cos(a), y: r * Math.sin(a), vx: -w * r * Math.sin(a), vy: w * r * Math.cos(a), ang: a, holdAng: a, landed: false, launched: true, sas: 'up' }); f.secs[0].lit = true; f.setAuto('land'); f.autoStep = 1; let v = 0; for (let i = 0; i < 6e5 && !f.landed && !f.dead; i++) { v = f.vert; f.advance(1 / 60); }
    console.log('  ', b.name, tank, eng, h, full, f.dead || 'down at ' + v.toFixed(1)); A(f.landed && !f.dead);
  }
}
if (what === 'career') {
  const C = require('../js/career.js'), c = C.fresh(); C.offers(c); A(c.offers.length > 0); A(new Set(c.offers.map(j => j.text)).size === c.offers.length, 'no repeats');
  A(C.locked(c, 'gannet')); A(!C.locked(c, 'swift')); A(C.canMake(c, { type: 'engine', r: 1, F: 9000, fuel: 'lift' })); A(!C.canMake(c, { type: 'tank', r: 1.85, h: 9 }));
  // a first hop from the starting parts must be affordable, reach space and pay for the first research
  const D = [{ id: 'chute' }, { id: 'pod' }, { id: 'shield' }, { id: 'ring' }, { id: 'tankM', side: { fins: 4 } }, { id: 'swift' }]; for (const d of D) A(!C.locked(c, d.id)); A(S.priceOf(D) < c.money / 3); const j = c.offers.find(q => q.k === 'alt'); A(C.take(c, j.id, 0)); const m = c.money, f = new Flight(D), seen = new Set(); f.thr = 1; f.stage(); let done = 0;
  run(f, f => { if (f.launched) { if (C.worth(c, f)) seen.add(C.read(c, f).text); done += C.check(c, f).length; } if (f.orb.ap - f.b.R > 125e3) f.thr = 0; if (f.launched && f.vert < 0 && f.secs.length > 1) { f.sas = 'retro'; f.stage(); } if (f.launched && f.vert < 0 && !f.chute) f.openChute();  return f.launched && f.landed && f.met > 60; });
  say('first hop', f); console.log([...seen], c.points, done); A(!f.dead && f.landed); A(done === 1 && c.money > m); A(c.points >= 6, 'enough for a first unlock'); A(C.research(c, 'lift')); A(!C.locked(c, 'heron')); A(!C.research(c, 'nuke')); A(C.salvage(f) > 3);
  for (let i = 0; i < 300; i++) { c.done = i % 20; c.offers = []; for (const q of C.offers(c)) A(q.pay > 0 && !/undefined|NaN/.test(q.text), q.text); }
}
if (what === 'worlds') { for (const b of B) if (b.i) { A(b.soi > b.R * 1.5, b.name + ' pull'); A(Math.abs(b.mu / b.R ** 2 / { earth: 9.82, moon: 1.62, mars: 3.73, mercury: 3.7, venus: 8.87, jupiter: 24.8, io: 1.796, europa: 1.314, ganymede: 1.428, saturn: 10.44, titan: 1.354 }[b.id] - 1) < 0.015, b.name + ' gravity'); if (b.parent > 0) A(b.a < B[b.parent].soi); } }
console.log(what, 'ok');
