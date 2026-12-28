// Flies the preset rockets headlessly. Run: node test/sim.test.js
const S = require('../js/sim.js'), A = require('assert');
const { BODIES: B, Flight, PRESETS } = S, mu = B[1].mu;
const run = (f, stop, max = 4e5) => { let i = 0; while (!f.dead && !stop(f) && i++ < max) f.advance(1 / 60); f.events.length = 0; return i; };
const say = (n, f) => console.log(n.padEnd(26), `t=${f.t.toFixed(0)} ${B[f.body].name} alt=${(f.alt / 1e3).toFixed(1)}km v=${f.speed.toFixed(1)} secs=${f.secs.length} fuel=${f.secs[0].fuel.toFixed(2)} heat=${f.heat.toFixed(2)} ${f.dead || ''} [${f.got}]`);

{ // orbits: energy, period and time reversal
  for (const v of [1500, 1900, 2300, 2900]) {
    const s = { x: 350e3, y: 0, vx: 120, vy: v }, E = o => (o.vx ** 2 + o.vy ** 2) / 2 - mu / Math.hypot(o.x, o.y);
    for (const dt of [10, 900, 5e4]) { const p = S.kepler(s, dt, mu), q = S.kepler(p, -dt, mu); A(Math.abs(E(p) / E(s) - 1) < 1e-6 || Math.abs(E(p) - E(s)) < 1); A(Math.hypot(q.x - s.x, q.y - s.y) < 50, `reverse v=${v} dt=${dt} ${Math.hypot(q.x - s.x, q.y - s.y)}`); }
  }
}
{ // stress: random flybys and ellipses on every world keep their energy and spin, and run backwards
  let bad = 0, seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    const b = B[1 + i % 4], r = b.R * (1.1 + 150 * R() ** 3), th = R() * 7, ve = Math.sqrt(2 * b.mu / r), v = ve * (0.2 + 4 * R()), w = R() * 7;
    const s = { x: r * Math.cos(th), y: r * Math.sin(th), vx: v * Math.cos(w), vy: v * Math.sin(w) }; if (S.orbit(s, b.mu).pe < b.R * 0.5) continue;
    const p = S.kepler(s, (R() - 0.3) * 60 * r / v, b.mu), h = o => o.x * o.vy - o.y * o.vx, E = o => (o.vx ** 2 + o.vy ** 2) / 2 - b.mu / Math.hypot(o.x, o.y);
    if (!(Math.abs(h(p) / h(s) - 1) < 1e-5 && Math.abs(E(p) - E(s)) < 1e-5 * (v * v + ve * ve))) bad++;
  }
  A.equal(bad, 0, bad + ' bad orbits');
}
for (const n in PRESETS) { const s = S.stats(PRESETS[n]); console.log(n, s.mass.toFixed(1) + 't', s.dv.toFixed(0) + 'm/s', s.stages.map(q => q.dv.toFixed(0) + '@' + q.twr.toFixed(2)).join(' ')); A(!S.fatal(PRESETS[n])); A.deepEqual(S.problems(PRESETS[n]), []); }

const toOrbit = n => { const f = new Flight(PRESETS[n]); f.stage(); f.setAuto('ascend'); run(f, f => !f.auto); say(n + ' orbit', f); A(!f.dead && f.got.includes('orbit'), n + ' failed to reach orbit'); return f; };
const node = (f, t, p, r = 0) => { f.planNode(t, p, r); f.setAuto('node'); run(f, f => !f.auto); };
// scan start times for a transfer that meets a target body
function transfer(f, target, dv, span, okPe) {
  let best = null; const n = 720;
  for (let i = 1; i < n; i++) { f.planNode(f.t + 60 + span * i / n, dv, 0); const L = f.nodePath(4), q = L.find(l => l.body === target); if (q) { const d = Math.abs(q.k.pe - okPe); if (!best || d < best.d) best = { d, t: f.node.t, pe: q.k.pe }; } }
  f.node = null; return best;
}
function home(f) {
  while (f.secs.length > 1) f.stage(); f.setAuto('land'); run(f, f => f.landed);
}
{ // Postcard: orbit and back
  const f = toOrbit('Postcard'); const o = f.orb;
  node(f, f.t + 300, -(f.speed - Math.sqrt(mu * (2 / f.r - 2 / (f.r + B[1].R + 12e3))))); home(f); say('Postcard home', f); A(f.landed && f.got.includes('home'));
}
{ // Moon mail: Pip and back
  const f = toOrbit('Moon mail'), r = f.r, a = (r + B[2].a) / 2, dv = Math.sqrt(mu * (2 / r - 1 / a)) - f.speed;
  const w = transfer(f, 2, dv, f.orb.T, 75e3); A(w, 'no Pip window'); node(f, w.t, dv);
  run(f, f => (f.setWarp(8), f.body === 2)); say('at Pip', f); A(f.body === 2);
  let o = f.orb; A(o.pe > 62e3, 'pe ' + o.pe); const at = S.kepler(f, o.toPe, B[2].mu), vp = Math.hypot(at.vx, at.vy); node(f, f.t + o.toPe, Math.sqrt(B[2].mu / o.pe) - vp); say('Pip orbit', f);
  f.setAuto('land'); run(f, f => f.landed); say('Pip landing', f); A(f.landed && f.got.includes('pipland'));
  f.setAuto('ascend'); run(f, f => !f.auto); say('Pip ascent', f); A(!f.dead && f.orb.pe > B[2].R);
  let best = null; for (let i = 1; i < 200; i++) for (const p of [120, 135, 150, 165, 180, 200]) { f.planNode(f.t + 60 + f.orb.T * i / 200, p, 0); const q = f.nodePath(3).find(l => l.body === 1); if (q && (!best || Math.abs(q.k.pe - 318e3) < best.d)) best = { d: Math.abs(q.k.pe - 318e3), t: f.node.t, p, pe: q.k.pe }; }
  console.log('return pe km', (best.pe - 3e5) / 1e3); node(f, best.t, best.p);
  run(f, f => (f.setWarp(8), f.body === 1)); 
  if (Math.abs(f.orb.pe - 318e3) > 3e3) { let b = null; for (let p = -60; p <= 60; p += .5) { f.planNode(f.t + 200, 0, p); const e = Math.abs(f.nodePath(1)[0].k.pe - 318e3); if (!b || e < b.e) b = { e, p }; } node(f, f.t + 200, 0, b.p); }
  say('heading home', f); console.log('pe', (f.orb.pe - 3e5) / 1e3);
  while (f.secs.length > 1) f.stage(); f.sas = 'retro'; f.openChute(); let hot = 0; run(f, f => { hot = Math.max(hot, f.heat); if (f.canRail()) f.setWarp(7); else f.setWarp(2); return f.landed; }); console.log('peak heat', hot.toFixed(2)); say('Moon mail home', f); A(f.landed && f.got.includes('pipback'));
}
{ // Long haul: Saffra
  const f = toOrbit('Long haul'); let best = null;
  // wait in orbit for the launch window, then scan ejection burns
  const ph = () => S.wrap((B[4].th0 + B[4].n * f.t) - (B[1].th0 + B[1].n * f.t));
  run(f, f => (f.setWarp(8), ph() < 0.80)); f.setWarp(0); console.log('phase', ph().toFixed(3));
  for (let d = 660; d < 800; d += 4) for (let i = 1; i < 120; i++) { f.planNode(f.t + 60 + f.orb.T * i / 120, d, 0); const L = f.nodePath(3), q = L.find(l => l.body === 4), c = L.find(l => l.body === 0); if (q && (!best || q.k.pe < best.pe)) best = { t: f.node.t, d, pe: q.k.pe }; else if (!best && c && c.close && (!f.cl || c.close.d < f.cl)) f.cl = c.close.d; }
  console.log('Saffra window', best, f.cl); A(best, 'no Saffra window'); node(f, best.t, best.d); say('ejected', f); let u = f.path(4).find(l=>l.body===4); console.log('still meets', !!u);
  const trim = (dt, want) => {        // hill-climb a small correction burn onto a target periapsis
    const at = f.t + dt, cost = (p, r) => { f.planNode(at, p, r); const q = f.nodePath(3).find(l => l.body === 4); return q ? Math.abs(q.k.pe - want) : 1e12; };
    let p = 0, r = 0, c = cost(0, 0); for (let h = 32; h > 0.01; h /= 2) for (let go = true; go;) { go = false; for (const [a, b] of [[h, 0], [-h, 0], [0, h], [0, -h]]) { const n = cost(p + a, r + b); if (n < c) { c = n; p += a; r += b; go = true; } } }
    console.log('trim', p.toFixed(2), r.toFixed(2), 'miss km', (c / 1e3).toFixed(1)); node(f, at, p, r);
  };
  run(f, f => (f.setWarp(8), f.body === 0)); trim(2e5, 226e3);
  run(f, f => (f.setWarp(8), f.body === 4)); say('at Saffra', f); A(f.got.includes('saffly')); trim(500, 226e3);
  f.openChute(); let hot = 0; f.setAuto('land'); f.autoStep = 1; run(f, f => { hot = Math.max(hot, f.heat); return f.landed; }); console.log('peak heat', hot.toFixed(2)); say('Saffra landing', f); A(f.landed && f.got.includes('safland'));
}
console.log('all good');
