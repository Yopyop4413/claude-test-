// Route planning: give a flight a place to go (`f.dest`) and this works out each burn on the way, from the real positions
// and gravity. The burns are ordinary planned burns, so the flight director and the autopilot follow them. No browser code.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js'), { BODIES, PARTS, HOME, TAU, WARPS, clamp, xyz, vxyz, state, add, mul, dot, len, unit, cross3, kepler, orbit, relPos } = S;

// ---------- Orbits between two points ----------
// Lambert's problem with universal variables: the speeds that link r1 to r2 in a given time, going round the way h points
function lambert(r1, r2, dt, mu, h) {
  const a = len(r1), b = len(r2), cs = clamp(dot(r1, r2) / a / b, -1, 1), up = dot(cross3(r1, r2), h) >= 0, sn = (up ? 1 : -1) * Math.sqrt(1 - cs * cs), A = sn * Math.sqrt(a * b / (1 - cs));
  if (!isFinite(A) || Math.abs(A) < 1e-3 * Math.sqrt(a * b) || dt <= 0) return null;
  const CS = z => { if (z > 1e-4) { const q = Math.sqrt(z); return [(1 - Math.cos(q)) / z, (q - Math.sin(q)) / q ** 3]; } if (z < -1e-4) { const q = Math.sqrt(-z); return [(Math.cosh(q) - 1) / -z, (Math.sinh(q) - q) / q ** 3]; } return [0.5 - z / 24, 1 / 6 - z / 120]; };
  const Y = (z, c, s) => a + b + A * (z * s - 1) / Math.sqrt(c), sm = Math.sqrt(mu);
  let lo = -250, hi = TAU * TAU - 1e-9, y = 0;
  for (let i = 0; i < 60; i++) { const z = (lo + hi) / 2, [c, s] = CS(z); y = Y(z, c, s); if (y < 0 || (y / c) ** 1.5 * s + A * Math.sqrt(y) < dt * sm) lo = z; else hi = z; }
  if (y <= 0) return null;
  const f = 1 - y / a, g = A * Math.sqrt(y / mu), k = 1 - y / b; if (!isFinite(g) || !g) return null;
  return { v1: mul(add(r2, r1, -f), 1 / g), v2: mul(add(mul(r2, k), r1, -1), 1 / g) };
}
// the speed here that leaves along a given direction with speed to spare
function leave(r, out, mu) { const R = len(r), v = len(out), s = mul(out, 1 / v), u = mul(r, 1 / R), c = 1 + dot(u, s); if (c < 0.02) return null; const D = Math.sqrt(mu / (R * c) + v * v / 4); return add(mul(s, D + v / 2), u, D - v / 2); }
const spin = (b, t) => { const q = relPos(b, t); return unit(cross3(xyz(q), vxyz(q))); };

// ---------- Where to ----------
const chain = i => { const l = []; while (i >= 0) { l.push(i); i = BODIES[i].parent; } return l; };      // a world, what it goes round, and so on up to the star
// straight into the air on the heat shield, unless a torch with fuel to spare can stop in orbit and come down on the pad in one piece
const rides = f => { const s = f.secs[0]; return !!s.soft && s.fuel > 0 && S.burns(s, S.massOf(f.secs)).reduce((q, x) => q + x.dv, 0) > 17000; };
const shielded = f => f.secs.some(s => s.shield || s.heat) && !rides(f);
// how low to pass, and how high the other side should be after braking
function goal(f, c) {
  const line = chain(f.dest), at = line.indexOf(c.i), kid = at > 0 ? BODIES[line[at - 1]] : null, entry = c.i === HOME && at === 0 && !!f.home;
  const pe = entry ? c.R + 42e3 : c.R + Math.max(c.park * 1.3, c.R * 0.03); return { pe, entry, ap: kid ? kid.a : c.gas ? c.soi * 0.25 : pe };
}
const brake = (c, v, g) => g.entry ? 0 : Math.sqrt(v * v + 2 * c.mu / g.pe) - Math.sqrt(c.mu * (2 / g.pe - 2 / (g.pe + g.ap)));
const can = (f, i) => i !== f.body && BODIES[i].parent >= 0 && BODIES[i].star === f.b.star && !f.trip;

// A Shearwater has speed to spare: with one on board we go the fast way, as long as leaving and stopping each take no more than `each`.
// a long, hard burn low over a world starts well before the middle of it, when the nose still points partly down: does the ship stay clear of the ground?
function clears(f) {
  const n = f.node, T = f.burnTime(n.dv), m = f.b.mu, N = 160, dt = T / N; let s = kepler(state(f.pos, f.vel), n.t - T / 2 - f.t, m), p = xyz(s), v = vxyz(s), left = len(n.b), dir = unit(n.b); const a = left / T;
  for (let i = 0; i < N * 2; i++) { const r = len(p); if (r < f.b.floor - 3e3) return false; v = add(v, p, -m / r ** 3 * dt); if (i < N) v = add(v, dir, a * dt); p = add(p, v, dt); } return true;
}
function haste(f) {
  const i = f.secs.findIndex(s => !s.mate && s.F && s.fuel > 0 && s.items.some(i => PARTS[i.id].quick)); if (i < 0) return 0;
  return Math.min(dv(f) * 0.22, Math.min(5 * 9.81, f.secs[i].F / S.massOf(f.secs.slice(i))) * 450);
}

// ---------- Burns ----------
function put(f, t, d) {                  // plan a burn from a change of speed in plain axes
  const L = f.path(1)[0], p = kepler(L.s, t - L.t0, BODIES[L.body].mu), w = unit(vxyz(p)), n = unit(cross3(xyz(p), w)); return f.planNode(t, dot(d, w), dot(d, cross3(w, n)), dot(d, n));
}
const into = (f, i) => f.nodePath(4).find((l, k) => k && l.body === i);
// turn one number until the pass is as low as we want it
function tune(want, pe) {
  let a = 1, fa = pe(a), b = 1.15, fb = pe(b), best = fa !== null ? [Math.abs(fa - want), a] : [1e99, 1];
  const keep = (x, y) => { if (y !== null && Math.abs(y - want) < best[0]) best = [Math.abs(y - want), x]; }; keep(b, fb);
  for (let i = 0; i < 14 && fa !== null && fb !== null && best[0] > 500; i++) { const k = (fb - fa) / (b - a); if (!k) break; const c = clamp(b + (want - fb) / k, b - 0.6, b + 0.6); a = b; fa = fb; b = c; fb = pe(b); keep(b, fb); }
  pe(best[1]); return best[0];
}
// from an orbit here to something that goes round the same world
function transfer(f, c, fix) {
  const b = f.b, mu = b.mu, o = f.orb, now = f.t, g = goal(f, c), H = unit(o.h), s0 = state(f.pos, f.vel), r = len(f.pos), TH = Math.PI * Math.sqrt(((r + c.a) / 2) ** 3 / mu), P = TAU / Math.abs(c.n);
  const loop = isFinite(o.T) && o.ap < b.soi, quick = loop && o.T < P / 4 && !fix, dvs = [], lead = quick ? 240 : Math.max(180, Math.min(TH, loop ? o.T : TH) * (b.parent < 0 && haste(f) ? 0.001 : 0.03));
  const each = b.parent < 0 ? haste(f) : 0, at = t => kepler(s0, t - now, mu), cost = (t, d) => {
    if (t < now + 120 || d < TH * 0.05) return 1e18; const p = at(t), q = relPos(c, t + d), L = lambert(xyz(p), xyz(q), d, mu, H); if (!L) return 1e18; const e = orbit(state(xyz(p), L.v1), mu); if (e.pe < b.floor && (dot(xyz(p), L.v1) < 0)) return 1e18;
    const v1 = len(add(L.v1, vxyz(p), -1)), v2 = brake(c, len(add(L.v2, vxyz(q), -1)), g); if (each && v1 < each && v2 < each * 1.4) return (t + d - now) / 86400 + (v1 + v2) * 0.2 - 1e7;
    return v1 + v2 + (quick ? (t - now) / 86400 * 40 : (t - now) / TH * 90);
  };
  let best = [1e18]; const look = (t, d) => { const k = cost(t, d); if (k < best[0]) best = [k, t, d]; };
  if (quick) { const days = Math.min(16, Math.ceil(P / 2 / 86400) + 1), gap = Math.max(o.T, Math.min(86400, P / 16)); for (let k = 0; k < days; k++) for (let i = 0; i < 20; i++) for (let j = 0; j < 9; j++) look(now + lead + k * gap + o.T * i / 20, TH * (0.55 + j * 0.1)); }
  else { const span = loop ? Math.min(o.T, TH * 3) : TH * 0.4; for (let i = 0; i < 26; i++) for (let j = 0; j < 40; j++) look(now + lead + span * (i / 26) ** 2, TH * (0.06 + j * 0.05)); if (each) for (let j = 0; j < 120; j++) look(now + lead, TH * (0.05 + j * 0.005)); }
  if (best[0] > 1e17) return null;
  for (let i = 0, a = quick ? o.T / 40 : TH * 0.01, d = TH * 0.03; i < 40; i++) { const was = best[0]; look(best[1] + a, best[2]); look(best[1] - a, best[2]); look(best[1], best[2] + d); look(best[1], best[2] - d); if (best[0] === was) { a *= 0.55; d *= 0.55; } }
  const [, t, d] = best, p = at(t), q = relPos(c, t + d), hc = spin(c, t + d); let inf = null;
  const miss = tune(g.pe, k => {
    let L = lambert(xyz(p), xyz(q), d, mu, H); if (!L) return null; inf ??= add(L.v2, vxyz(q), -1);
    const v = len(inf), off = mul(unit(cross3(inf, hc)), k * g.pe * Math.sqrt(1 + 2 * c.mu / (g.pe * v * v))); L = lambert(xyz(p), add(xyz(q), off), d, mu, H); if (!L) return null;
    put(f, t, add(L.v1, vxyz(p), -1)); const e = into(f, c.i); return e ? e.k.pe : null;
  });
  f.owe = brake(c, len(inf), g); return f.node && { miss };
}
// away from this world, to another one that goes round the same thing. From a moon, `b` is its planet: we go straight past it.
function eject(f, c, b = f.b, late = 0, ease = 1) {
  const moon = b !== f.b ? f.b : null, P = BODIES[b.parent], o = f.orb, now = f.t, g = goal(f, c), TH = Math.PI * Math.sqrt(((b.a + c.a) / 2) ** 3 / P.mu), syn = TAU / Math.abs(b.n - c.n), r0 = moon ? moon.a : o.pe, slow = 86400 * Math.max(1, TH / 86400 / 260), H = moon ? spin(moon, now) : unit(o.h), v0 = moon ? Math.sqrt(b.mu / r0) : Math.sqrt(b.mu * (2 / r0 - 1 / o.a)), each = haste(f) * ease;
  const cost = (t, d) => { if (t < now + 300 || d < TH * (each ? 0.01 : 0.2)) return 1e18; const p = relPos(b, t), q = relPos(c, t + d), L = lambert(xyz(p), xyz(q), d, P.mu, spin(b, t)); if (!L) return 1e18; const w = add(L.v1, vxyz(p), -1), v = len(w), vp = Math.sqrt(v * v + 2 * b.mu / r0), tip = dot(w, H) / v, v1 = Math.sqrt(Math.max(0, vp * vp + v0 * v0 - 2 * vp * v0 * Math.sqrt(1 - tip * tip))), v2 = brake(c, len(add(L.v2, vxyz(q), -1)), g); if (each && v1 < each && v2 < each) return (t + d - now) / 86400 + (v1 + v2) * 0.002 - 1e7; return v1 + v2 + (t - now) / slow; };
  let best = [1e18]; const look = (t, d) => { const k = cost(t, d); if (k < best[0]) best = [k, t, d]; }, lead = (moon ? TAU / Math.abs(moon.n) : o.T) + 600 + late * 86400;
  for (let i = 0; i < 100; i++) for (let j = 0; j < 26; j++) look(now + lead + syn * 1.02 * i / 100, TH * (0.4 + j * 0.045));
  if (each) for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) look(now + lead + syn * 1.02 * (i / 60) ** 2, TH * (0.01 + 0.4 * (j / 60) ** 1.5));
  if (best[0] > 1e17) return null;
  for (let i = 0, a = syn / 200, d = TH * 0.02; i < 40; i++) { const was = best[0]; if (best[1] - a > now + lead) look(best[1] - a, best[2]); look(best[1] + a, best[2]); look(best[1], best[2] + d); look(best[1], best[2] - d); if (best[0] === was) { a *= 0.55; d *= 0.55; } }
  const [, t, d] = best, end = t + d, p = relPos(b, t), q = relPos(c, end), hp = spin(b, t), hc = spin(c, end), L = lambert(xyz(p), xyz(q), d, P.mu, hp), first = add(L.v1, vxyz(p), -1), inf = add(L.v2, vxyz(q), -1), v = len(inf);
  let from = null, out = first; if (moon) {     // where the moon should be when we go
    const M = TAU / Math.abs(moon.n); let top = 1e99; for (let i = 0; i < 180; i++) { const s = Math.max(now + 600, t - M / 2) + M * i / 180, m = relPos(moon, s), w = leave(xyz(m), first, b.mu); if (!w || dot(w, xyz(m)) < 0) continue; const k = len(add(w, vxyz(m), -1)); if (k < top) { top = k; from = s; } } if (from === null) return null;
  }
  const past = v => { if (!moon) return v; const m = relPos(moon, from), w = leave(xyz(m), v, b.mu); return w && add(w, vxyz(m), -1); }, go = past(first), spot = go && kick(f, from ?? t, go); if (!spot) return null; const [T, ps] = spot, n = moon ? 2 : 1;
  const miss = tune(g.pe, k => {
    const aim = add(xyz(q), mul(unit(cross3(inf, hc)), k * g.pe * Math.sqrt(1 + 2 * c.mu / (g.pe * v * v))));
    for (let i = 0; i < 9; i++) {        // fly it, see how far off we are once we have left, and ask for that much more
      const z = past(out), w = z && leave(xyz(ps), z, f.b.mu); if (!w) return null; put(f, T, add(w, vxyz(ps), -1)); const l = f.nodePath(n + 1)[n]; if (!l || l.body !== P.i) return null;
      const M = lambert(xyz(l.s), aim, end - l.t0, P.mu, hp); if (!M) return null; const e = add(M.v1, vxyz(l.s), -1); if (len(e) < 1e-4) break; out = add(out, e);
    }
    const e = into(f, c.i); return e ? e.k.pe : null;
  });
  if (miss > 1e98 && late < 9 && f.nodePath(n + 1)[n]?.body !== P.i) return eject(f, c, b, late + 1.5);      // something is in the way: try a little later
  if (each && f.node && ease > 0.05 && !clears(f)) return eject(f, c, b, late, ease > 0.15 ? ease * 0.7 : 0);
  f.owe = brake(c, v, g); return f.node && { miss };
}
// the best place on this orbit to burn for a given way out, near time t
function kick(f, t, out) {
  const b = f.b, s0 = state(f.pos, f.vel), T = f.orb.T, from = Math.max(f.t + 240, t - T / 2); let best = null; if (!isFinite(T)) return null;
  const at = q => { const p = kepler(s0, q - f.t, b.mu), w = leave(xyz(p), out, b.mu); if (!w) return; const e = orbit(state(xyz(p), w), b.mu); if (e.pe < b.floor && dot(xyz(p), w) < 0) return; const d = len(add(w, vxyz(p), -1)); if (!best || d < best[2]) best = [q, p, d]; };
  for (let i = 0; i < 120; i++) at(from + T * i / 120); if (best) for (let i = 0, a = T / 200; i < 24; i++) { const q = best[0]; at(q + a); at(q - a); if (best[0] === q) a *= 0.5; } return best && best[0] >= f.t + 60 ? best : null;
}
// from a moon down to the world it goes round
function back(f) {
  const b = f.b, P = BODIES[b.parent], g = goal(f, P), m = relPos(b, f.t + 3600), v = len(vxyz(m)), to = r => Math.sqrt(P.mu * (2 / b.a - 2 / (b.a + r))), way = k => mul(unit(vxyz(m)), to(g.pe) * k - v), spot = kick(f, f.t + 240 + f.orb.T / 2, way(1)); if (!spot) return null;
  const miss = tune(g.pe, k => { const x = relPos(b, spot[0] + 0.45 * b.soi / Math.max(100, v - to(g.pe))), w = leave(xyz(spot[1]), mul(unit(vxyz(x)), to(Math.max(1, g.pe * k)) - v), b.mu); if (!w) return null; put(f, spot[0], add(w, vxyz(spot[1]), -1)); const l = f.nodePath(2)[1]; return l && l.body === P.i ? l.k.pe : null; });
  const u = Math.sqrt(P.mu * (2 / g.pe - 2 / (b.a + g.pe))); f.owe = g.entry ? 0 : u - Math.sqrt(P.mu * (2 / g.pe - 2 / (g.pe + g.ap))); return f.node && { miss };
}
// we are here: set the low point, then brake into orbit
function arrive(f, c, last) {
  const o = f.orb, g = goal(f, c), mu = c.mu, to = o.toPe, inb = o.e < 1 || to > 0, low = c.floor + 4e3, wide = g.entry ? 9e3 : Math.max(20e3, (g.pe - c.R) * 0.8); f.owe = 0;
  if (o.e < 1 && o.pe > c.floor && o.ap <= Math.max(g.ap, g.pe) * 1.35 + (g.entry ? 9e5 : 2e5)) return { k: last ? 'there' : 'done' };
  if (inb && to > 900 && (Math.abs(o.pe - g.pe) > wide || o.pe < low && !g.entry)) {
    const t = f.t + clamp(to * 0.03, 150, 7200), p = kepler(state(f.pos, f.vel), t - f.t, mu), u = unit(xyz(p)), vr = dot(vxyz(p), u), side = add(vxyz(p), u, -vr), vt = len(side), w = vt > 1 ? mul(side, 1 / vt) : unit(cross3(spin(c, t), u)); let a = 0, b = Math.sqrt(2 * mu / len(xyz(p))) * 3 + vt * 3;
    for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (orbit(state(xyz(p), add(mul(u, vr), w, m)), mu).pe < g.pe) a = m; else b = m; }
    f.owe = brake(c, Math.sqrt(Math.max(0, len(f.vel) ** 2 - 2 * mu / len(f.pos))), g); if (Math.abs(a - vt) > 0.15) { put(f, t, mul(w, a - vt)); return { k: 'fix' }; }
  }
  if (g.entry && o.pe < c.R + 90e3) return { k: 'home' };
  if (!inb) { put(f, f.t + 90, mul(unit(f.vel), Math.min(-20, Math.sqrt(2 * mu / len(f.pos)) * 0.93 - len(f.vel)))); return { k: 'stop' }; }
  if (o.e < 1 && to > 20 * 86400 && !g.entry) {       // the brakes came up a little short, and the next low pass is months or years away: finish the job now, while we are still close
    const t = f.t + 90, p = kepler(state(f.pos, f.vel), 90, mu), vel = vxyz(p), top = k => { const e = orbit(state(xyz(p), mul(vel, k)), mu); return e.e < 1 ? e.ap : 1e99; }, want = Math.max(len(xyz(p)) * 1.02, g.ap); let a = 0.2, b = 1;
    for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (top(m) > want) b = m; else a = m; } const low1 = orbit(state(xyz(p), mul(vel, a)), mu).pe, cost = len(vel) * (1 - a); if (low1 > low && cost < dv(f) * 0.1) { put(f, t, mul(vel, a - 1)); if (f.node) return { k: 'stop' }; }
  }
  const v = Math.sqrt(mu * (2 / o.pe - 1 / o.a)); f.planNode(f.t + Math.max(to, 30), Math.sqrt(mu * (2 / o.pe - 2 / (o.pe + Math.max(o.pe, g.ap)))) - v, 0); return { k: f.node ? 'stop' : 'coast' };      // no burn: a moon is in the way first, so go past it and look again
}

// ---------- One step at a time ----------
// Work out what comes next and plan its burn. k says where we are: up, go (leave for it), leave, fix, coast, stop, home, there, done, lost
function next(f) {
  const line = chain(f.dest), c = f.b, o = f.orb; f.node = null; f.home = f.dest === HOME && shielded(f); f.via = null;
  if (!f.launched || f.landed || f.dead) return { k: 'up' };
  if (f.way === 'stop' && o.e < 1 && o.pe < c.floor && f.alt > c.floor - c.R && !f.home) {      // a long burn let the low side sink: round it off
    const rise = dot(f.pos, f.vel) > 0, t = f.t + (rise ? Math.max(40, o.toAp) : 40), p = kepler(state(f.pos, f.vel), t - f.t, c.mu), u = unit(xyz(p)), w = unit(add(vxyz(p), u, -dot(vxyz(p), u))); put(f, t, add(mul(w, Math.sqrt(c.mu / len(xyz(p)))), vxyz(p), -1)); return { k: 'stop' };
  }
  if (f.body === f.dest) { if (f.home && o.pe < c.floor && o.ap > 2 * c.R) return arrive(f, c, true); if (o.pe < c.floor && o.e < 1 && o.ap < c.R * 1.4) return { k: 'up' }; return arrive(f, c, true); }
  if (o.pe < c.floor && o.e < 1 && !(o.ap > c.R * 3)) return { k: 'up' };
  const at = line.indexOf(f.body), out = f.left === f.body || f.past === f.body || dot(f.pos, f.vel) > 0;
  if (at > 0) {                          // it goes round what we go round
    const t = BODIES[line[at - 1]], g = goal(f, t); f.via = t.i;
    if (c.parent >= 0 && (o.e >= 1 || o.ap > c.soi * 0.9) && !out) return arrive(f, c, false);
    const hit = f.path(3).find((l, i) => i && l.body === t.i), far = hit || o.e >= 1 || o.ap > t.a * 0.6 && c.parent >= 0 || c.parent < 0;
    if (hit) { const p = hit.k.pe - t.R, w = g.pe - t.R; f.owe = brake(t, Math.sqrt(Math.max(0, -t.mu / hit.k.a)), g); if (p > (t.floor - t.R) + 3e3 && p < w * 2.5 + t.R * 0.1) return { k: 'coast' }; if (hit.t0 - f.t < 1500) return { k: 'coast' }; }
    const q = transfer(f, t, far); if (!q) { f.node = null; return { k: hit ? 'coast' : 'lost' }; } if (f.node.dv < (hit ? 1.5 : 0.25)) { f.node = null; return { k: 'coast' }; } return { k: far ? 'fix' : 'go' };
  }
  if (c.parent < 0) return { k: 'lost' };
  const up = line.indexOf(c.parent), P = BODIES[c.parent], over = up < 0 && P.parent >= 0 ? line.indexOf(P.parent) : -1, sib = up > 0 ? BODIES[line[up - 1]] : over > 0 ? BODIES[line[over - 1]] : null; f.via = sib ? sib.i : c.parent;
  if (o.e >= 1 || f.path(1)[0].type === 'exit') { if (out) return { k: 'leave' }; if (o.e > 3 && o.pe > c.floor + 4e3 && f.at === f.body) return { k: 'coast' }; return arrive(f, c, false); }      // a moon we only happen to meet: fly on
  if (o.ap > c.soi * 0.15 && o.ap > c.R * 6 && c.parent === c.star) { const a = arrive(f, c, false); if (a.k !== 'done') return a; }
  const q = sib ? eject(f, sib, over > 0 ? P : c) : back(f); f.past = over > 0 ? P.i : null; if (!q) { f.node = null; return { k: 'lost' }; } return { k: 'go' };
}
const key = f => [f.body, f.dest, f.landed, f.orb.pe.toPrecision(3), f.orb.e.toPrecision(3), f.orb.pe < f.b.floor].join();
function set(f, i) { f.dest = i; f.way = null; f.wkey = ''; f.held = f.godown = false; f.fly = f.had = f.owe = f.fixes = 0; f.at = f.left = f.via = f.past = null; f.node = null; if (i !== null) { f.tgt = null; } }
const clear = f => set(f, null);
// The whole way in one go: off the ground, there, and down if you want to land. f.fly: 1 flying the trip, 2 on a burn, 3 climbing to orbit first
function whole(f, i, touch) { if (f.auto) f.setAuto(null); set(f, i); f.godown = !!touch && !BODIES[i].gas; f.warp = 0; f.fly = 1; }
const high = f => f.launched && !f.landed && !(f.orb.pe < f.b.floor && f.orb.e < 1 && f.orb.ap < f.b.R * 3);
const redo = f => { f.held = false; f.wkey = ''; f.fixes = 0; };
// call this now and then while flying. It plans when there is something new to plan, and flies the lot if f.fly is on.
function tick(f) {
  if (f.dest == null) return null; if (f.trip || f.dead || BODIES[f.dest].star !== f.b.star) { clear(f); return null; }
  if (f.fly === 3 && !f.auto) { f.fly = high(f) ? 1 : 0; f.wkey = ''; }
  if (f.fly === 1 && !f.auto && !high(f)) { f.node = null; f.way = 'up'; f.setAuto('orbit'); f.fly = 3; return 'up'; } if (f.fly === 3) return null;
  if (f.fly && f.node && !f.node.used) { if (f.fly === 1) { f.setAuto('node'); f.fly = 2; } else if (!f.auto) f.fly = 0; }
  if (f.landed && f.body === f.dest) { clear(f); return null; } if (f.node) f.had = 1;
  if (f.node || f.held || f.auto || f.lvl > 0.01 || f.way === 'home') return null; if (f.fly === 2) f.fly = 1; if (f.had) { f.had = 0; f.wkey = ''; }
  const k = key(f); if (k !== f.wkey) {
    if (f.at !== f.body) { f.at = f.body; f.fixes = 0; f.left = null; }
    let w = next(f); if (w.k === 'fix' && ++f.fixes > 5) { f.node = null; w = { k: 'coast' }; }
    f.way = w.k; f.wkey = key(f); if (w.k === 'go') f.left = f.body; if (f.node) f.warp = 0;
    if (w.k === 'there') { const d = f.dest, down = f.godown && f.fly; clear(f); f.warp = 0; f.events.push({ type: 'there', body: d, down }); if (down) f.setAuto('land'); return 'there'; }
    if (w.k === 'home') { const down = f.godown && f.fly; f.fly = 0; if (down) { clear(f); f.warp = 0; f.setAuto('land'); return 'home'; } }
    f.events.push({ type: 'way', k: w.k }); return w.k;
  }
  if (f.fly && !f.node && ['coast', 'leave'].includes(f.way)) { const l = f.path(1)[0], left = l.tEnd - f.t; let i = S.FAST; while (i && left < WARPS[i] * 0.6) i--; f.setWarp(i); }
  return null;
}
const dv = f => f.secs.reduce((a, s, i) => { const m = S.massOf(f.secs.slice(i)); return a + (s.F && s.fuel > 0 || s.kn && !s.kgone ? S.burns(s, m).reduce((q, x) => q + x.dv, 0) : 0); }, 0);
const api = { whole, set, clear, redo, tick, next, can, dv, lambert, leave };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Route = api;
})(typeof self !== 'undefined' ? self : this);
