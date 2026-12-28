// Farpost flight model. No DOM in here, so it also runs under Node for tests.
// Units: metres, seconds, tonnes, kilonewtons (kN / t = m/s²). Flight is planar.
(function (root) {
'use strict';
const G0 = 9.81, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

// ---------- Worlds ----------
const SUN_MU = 1.2e17;
const BODIES = [
  { id: 'lumen', name: 'Lumen', parent: -1, R: 2.2e7, mu: SUN_MU, col: '#ffe9b8', amp: 0, atm: 0 },
  { id: 'halden', name: 'Halden', parent: 0, R: 300e3, g: 9, a: 4e9, th0: -0.94, atm: 40e3, H: 5e3, rho0: 1.2, amp: 1900, sea: true, freq: 2.1, seed: 11, col: '#e39a78', sky: [0.33, 0.74, 0.80] },
  { id: 'pip', name: 'Pip', parent: 1, R: 60e3, g: 1.2, a: 4e6, th0: 2.4, atm: 0, amp: 1300, freq: 2.4, seed: 23, craters: true, col: '#b9b4d6' },
  { id: 'oona', name: 'Oona', parent: 1, R: 110e3, g: 1.8, a: 1.1e7, th0: 5.1, atm: 0, amp: 1500, freq: 1.8, seed: 37, craters: true, col: '#8fd0c4' },
  { id: 'saffra', name: 'Saffra', parent: 0, R: 220e3, g: 5, a: 6.2e9, th0: 0.16, atm: 25e3, H: 4e3, rho0: 0.35, amp: 2600, freq: 2.6, seed: 53, col: '#e8b53e', sky: [0.95, 0.72, 0.52] }
];
BODIES.forEach((b, i) => {
  b.i = i; b.kids = BODIES.filter(k => k.parent === i);
  if (!b.mu) b.mu = b.g * b.R * b.R;
  if (b.parent < 0) { b.soi = Infinity; b.floor = b.R * 1.2; return; }
  const p = BODIES[b.parent];
  b.n = Math.sqrt(p.mu / b.a ** 3);
  b.soi = b.a * Math.pow(b.mu / p.mu, 0.4);
  b.floor = b.R + (b.atm || b.amp + 2500);   // below this we integrate; above it we use exact orbits
});
const HOME = 1, PAD = Math.PI / 2;

function relPos(b, t) {
  if (b.parent < 0) return { x: 0, y: 0, vx: 0, vy: 0 };
  const th = b.th0 + b.n * t, c = Math.cos(th), s = Math.sin(th), v = b.a * b.n;
  return { x: b.a * c, y: b.a * s, vx: -v * s, vy: v * c };
}
function absPos(b, t) {
  let x = 0, y = 0;
  while (b.parent >= 0) { const p = relPos(b, t); x += p.x; y += p.y; b = BODIES[b.parent]; }
  return { x, y };
}

// ---------- Terrain ----------
function hash(x, y, z, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s, 974634777);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function noise(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let u = x - xi, v = y - yi, w = z - zi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const q = (a, b, c) => hash(xi + a, yi + b, zi + c, s);
  const l0 = q(0, 0, 0) * (1 - u) + q(1, 0, 0) * u, l1 = q(0, 1, 0) * (1 - u) + q(1, 1, 0) * u;
  const l2 = q(0, 0, 1) * (1 - u) + q(1, 0, 1) * u, l3 = q(0, 1, 1) * (1 - u) + q(1, 1, 1) * u;
  return ((l0 * (1 - v) + l1 * v) * (1 - w) + (l2 * (1 - v) + l3 * v) * w) * 2 - 1;
}
function crater(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let h = 0;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
    const X = xi + a, Y = yi + b, Z = zi + c, r = 0.18 + 0.3 * hash(X, Y, Z, s + 3);
    const dx = X + hash(X, Y, Z, s) - x, dy = Y + hash(X, Y, Z, s + 1) - y, dz = Z + hash(X, Y, Z, s + 2) - z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / r;
    if (d < 1.5) h += r * (d < 1 ? (d * d - 1) + 0.35 * d * d * d : 0.35 * (1.5 - d) * 2);
  }
  return h;
}
// Raw height in metres for a unit direction. Below zero on a world with a sea means seabed.
function rawHeight(b, x, y, z) {
  if (!b.amp) return 0;
  let f = b.freq, a = 1, h = 0;
  for (let o = 0; o < 9; o++) { h += a * noise(x * f, y * f, z * f, b.seed + o); f *= 2.03; a *= 0.48; }
  h *= 0.75;
  if (b.craters) h = h * 0.45 + 0.9 * crater(x * 5, y * 5, z * 5, b.seed) + 0.4 * crater(x * 17, y * 17, z * 17, b.seed + 9);
  h *= b.amp;
  if (b.i === HOME) {               // level, dry ground around the launch pad
    const d = Math.sqrt(x * x + (y - 1) ** 2 + z * z) * b.R;
    if (d < 26e3) { let k = clamp((d - 900) / 25e3, 0, 1); k = k * k * (3 - 2 * k); h = 60 * (1 - k) + (h + 260 * (1 - k)) * k; }
  }
  return clamp(h, -b.amp, b.amp * 1.4);
}
const height = (b, x, y, z) => { const h = rawHeight(b, x, y, z); return b.sea && h < 0 ? 0 : h; };
const groundAt = (b, x, y) => { const r = Math.hypot(x, y); return height(b, x / r, y / r, 0); };

// ---------- Two-body motion ----------
function stumpff(z) {
  if (z > 1e-6) { const s = Math.sqrt(z); return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * z)]; }
  if (z < -1e-6) { const s = Math.sqrt(-z); return [(1 - Math.cosh(s)) / z, (Math.sinh(s) - s) / (s * -z)]; }
  return [0.5 - z / 24, 1 / 6 - z / 120];
}
function kepler(o, dt, mu) {
  const r0 = Math.hypot(o.x, o.y), v2 = o.vx * o.vx + o.vy * o.vy, sm = Math.sqrt(mu);
  const al = 2 / r0 - v2 / mu, rv = (o.x * o.vx + o.y * o.vy) / sm;
  if (al > 0) dt %= TAU / Math.sqrt(mu * al ** 3);
  if (dt === 0) return { x: o.x, y: o.y, vx: o.vx, vy: o.vy };
  const T = sm * dt;
  let X;
  if (al > 0) X = T * al;
  else {
    const sa = Math.sqrt(-1 / al), sg = Math.sign(dt);
    const q = (-2 * mu * al * dt) / (rv * sm + sg * Math.sqrt(mu) * sa * (1 - r0 * al));
    X = q > 1 ? sg * sa * Math.log(q) : T / r0;
  }
  // F(X) grows steadily with X, so keep a bracket and bisect if Newton jumps out of it.
  let lo = T > 0 ? 0 : -Infinity, hi = T > 0 ? Infinity : 0, r = r0, c2 = 0, c3 = 0;
  if (!isFinite(X) || X * T <= 0) X = T / r0;
  for (let i = 0; i < 80; i++) {
    const X2 = X * X; [c2, c3] = stumpff(X2 * al);
    const F = rv * X2 * c2 + (1 - al * r0) * X2 * X * c3 + r0 * X - T;
    r = X2 * c2 + rv * X * (1 - X2 * al * c3) + r0 * (1 - X2 * al * c2);
    if (!isFinite(F) || !isFinite(r)) { if (X > 0) hi = X; else lo = X; X /= 2; continue; }   // cosh overflow: far too big
    if (F > 0) hi = X; else lo = X;
    let n = X - F / r;
    if (!(n > lo && n < hi)) n = isFinite(lo) && isFinite(hi) ? (lo + hi) / 2 : X * 2;
    const d = Math.abs(n - X); X = n;
    if (d < 1e-9 * (1 + Math.abs(X))) break;
  }
  const X2 = X * X; [c2, c3] = stumpff(X2 * al);
  const f = 1 - X2 / r0 * c2, g = dt - X2 * X / sm * c3, x = f * o.x + g * o.vx, y = f * o.y + g * o.vy;
  r = Math.hypot(x, y);
  const fd = sm / (r * r0) * X * (al * X2 * c3 - 1), gd = 1 - X2 / r * c2;
  return { x, y, vx: fd * o.x + gd * o.vx, vy: fd * o.y + gd * o.vy };
}
function orbit(o, mu) {
  const r = Math.hypot(o.x, o.y), v2 = o.vx ** 2 + o.vy ** 2, rv = o.x * o.vx + o.y * o.vy;
  const ex = ((v2 - mu / r) * o.x - rv * o.vx) / mu, ey = ((v2 - mu / r) * o.y - rv * o.vy) / mu;
  const e = Math.hypot(ex, ey), a = 1 / (2 / r - v2 / mu), n = Math.sqrt(mu / Math.abs(a) ** 3);
  const k = { r, e, a, n, pe: a * (1 - e), ap: a > 0 ? a * (1 + e) : Infinity, T: a > 0 ? TAU / n : Infinity };
  k.since = rad => {              // time from periapsis to a radius, outbound
    const q = (1 - rad / a) / (e || 1e-12);
    if (a > 0) { const E = Math.acos(clamp(q, -1, 1)); return (E - e * Math.sin(E)) / n; }
    const H = Math.acosh(Math.max(1, q)); return (e * Math.sinh(H) - H) / n;
  };
  k.tp = k.since(r) * (rv < 0 ? -1 : 1);
  k.toPe = a > 0 ? (((-k.tp) % k.T) + k.T) % k.T : -k.tp;
  k.toAp = a > 0 ? (((k.T / 2 - k.tp) % k.T) + k.T) % k.T : Infinity;
  return k;
}
// One leg of the patched-conic path: how long the current orbit lasts, and what ends it.
function leg(bi, t0, s) {
  const b = BODIES[bi], k = orbit(s, b.mu), L = { body: bi, t0, s, k, type: 'loop', tEnd: t0 + k.T };
  if (k.pe < b.floor && (k.a > 0 || k.tp < 0)) {
    let d = -k.since(b.floor) - k.tp; if (k.a > 0) d = ((d % k.T) + k.T) % k.T;
    if (d >= 0) { L.type = 'floor'; L.tEnd = t0 + d; }
  }
  const ex = b.soi * 1.01;
  if (k.ap > ex || k.a < 0) {
    const d = Math.max(0, k.since(ex) - k.tp);
    if (t0 + d < L.tEnd) { L.type = 'exit'; L.tEnd = t0 + d; L.next = b.parent; }
  }
  const N = 240, dt = (L.tEnd - t0) / N, near = b.kids.filter(c => k.ap > c.a - c.soi && k.pe < c.a + c.soi);
  if (near.length && isFinite(dt) && dt > 0) {
    for (const c of near) {
      const D = t => { const p = kepler(s, t - t0, b.mu), q = relPos(c, t); return Math.hypot(p.x - q.x, p.y - q.y); };
      let d2 = Infinity, d1 = D(t0), armed = d1 > c.soi;
      for (let i = 1; i <= N && t0 + (i - 1) * dt < L.tEnd; i++) {
        const t = t0 + i * dt, d = D(t); let hit = 0;
        if (!armed) { armed = d > c.soi; d2 = d1; d1 = d; continue; }
        if (d < c.soi) hit = t;
        else if (d1 <= d && d1 <= d2) {
          let a = Math.max(t0, t - 2 * dt), e = t;
          for (let j = 0; j < 45; j++) { const m = a + (e - a) * 0.382, n = a + (e - a) * 0.618; if (D(m) < D(n)) e = n; else a = m; }
          const dm = D(a); if (!L.close || dm < L.close.d) L.close = { body: c.i, t: a, d: dm };
          if (dm < c.soi) hit = a;
        }
        if (hit) {
          let a = Math.max(t0, hit - 2 * dt), e = hit;
          for (let j = 0; j < 50; j++) { const m = (a + e) / 2; if (D(m) < c.soi) e = m; else a = m; }
          if (e < L.tEnd) { L.type = 'enter'; L.tEnd = e; L.next = c.i; }
          break;
        }
        d2 = d1; d1 = d;
      }
    }
  }
  return L;
}
function cross(L) {                // state on the far side of a leg's end
  const p = kepler(L.s, L.tEnd - L.t0, BODIES[L.body].mu);
  const c = relPos(BODIES[L.type === 'enter' ? L.next : L.body], L.tEnd), k = L.type === 'enter' ? -1 : 1;
  return { x: p.x + k * c.x, y: p.y + k * c.y, vx: p.vx + k * c.vx, vy: p.vy + k * c.vy };
}
function predict(bi, t0, s, n = 4) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const L = leg(bi, t0, s); out.push(L);
    if (L.type !== 'exit' && L.type !== 'enter') break;
    s = cross(L); t0 = L.tEnd; bi = L.next;
  }
  return out;
}

// ---------- Parts ----------
const PARTS = {};
[
  { id: 'chute', name: 'Canopy', kind: 'nose', h: 0.7, r: 0.55, dry: 0.1, d: 'Parachute. Opens by itself once it is safe.' },
  { id: 'cone', name: 'Nose cone', kind: 'nose', h: 1.6, r: 1, dry: 0.08, d: 'Less drag on the way up.' },
  { id: 'pod', name: 'Courier pod', kind: 'command', h: 1.9, r: 1, dry: 1.1, d: 'Seats one courier. Strong steering.' },
  { id: 'probe', name: 'Pigeon core', kind: 'command', h: 0.6, r: 1, dry: 0.3, d: 'Uncrewed brain. Very light.' },
  { id: 'cargo', name: 'Parcel bay', kind: 'cargo', h: 1.5, r: 1, dry: 0.5, d: 'One sealed parcel. Deliveries need it.' },
  { id: 'shield', name: 'Cinder plate', kind: 'shield', h: 0.3, r: 1.05, dry: 0.25, d: 'Heat shield for fast returns.' },
  { id: 'ring', name: 'Split ring', kind: 'ring', h: 0.3, r: 1, dry: 0.06, d: 'Separates everything below it.' },
  { id: 'tankS', name: 'Pint tank', kind: 'tank', h: 1.3, r: 1, dry: 0.12, fuel: 1, d: '1 t of fuel.' },
  { id: 'tankM', name: 'Quart tank', kind: 'tank', h: 2.5, r: 1, dry: 0.22, fuel: 2, d: '2 t of fuel.' },
  { id: 'tankL', name: 'Gallon tank', kind: 'tank', h: 4.8, r: 1, dry: 0.45, fuel: 4, d: '4 t of fuel.' },
  { id: 'tankX', name: 'Barrel tank', kind: 'tank', h: 5.6, r: 1.7, dry: 1.3, fuel: 13, d: '13 t of fuel. Wide.' },
  { id: 'wren', name: 'Wren', kind: 'engine', h: 0.9, r: 0.7, dry: 0.15, F: 24, isp: 325, sl: 130, d: 'Tiny lander engine.' },
  { id: 'finch', name: 'Finch', kind: 'engine', h: 1.6, r: 0.95, dry: 0.4, F: 62, isp: 345, sl: 120, d: 'Sips fuel in space. Weak in air.' },
  { id: 'heron', name: 'Heron', kind: 'engine', h: 1.8, r: 1, dry: 1.1, F: 215, isp: 308, sl: 275, d: 'Good all-round lifter.' },
  { id: 'gannet', name: 'Gannet', kind: 'engine', h: 2.6, r: 1.7, dry: 3.6, F: 800, isp: 305, sl: 282, d: 'Heavy lifter. Wide.' },
  { id: 'fins', name: 'Fins', kind: 'side', slot: 'fins', n: 4, dry: 0.04, d: 'Keep the pointy end forward.' },
  { id: 'legs', name: 'Legs', kind: 'side', slot: 'legs', n: 4, dry: 0.06, d: 'Land harder and stay up.' },
  { id: 'kettle', name: 'Kettle booster', kind: 'side', slot: 'kettles', n: 2, h: 6, r: 0.6, dry: 0.7, fuel: 4, F: 190, isp: 215, sl: 190, d: 'Solid booster. Burns until empty.' }
].forEach(p => PARTS[p.id] = p);

const P = (id, side) => side ? { id, side } : { id };
const PRESETS = {
  Postcard: [P('chute'), P('pod'), P('ring'), P('tankM'), P('finch'), P('ring'), P('tankL', { fins: 4 }), P('heron')],
  'Moon mail': [P('chute'), P('pod'), P('cargo'), P('shield'), P('ring'), P('tankM'), P('tankM', { legs: 4 }), P('finch'), P('ring'), P('tankL'), P('heron'), P('ring'), P('tankX'), P('tankX', { fins: 4 }), P('gannet')],
  'Long haul': [P('chute'), P('probe'), P('cargo'), P('shield'), P('ring'), P('tankL', { legs: 4 }), P('finch'), P('ring'), P('tankL'), P('tankL'), P('finch'), P('ring'), P('tankX'), P('tankX', { kettles: 4, fins: 4 }), P('gannet')]
};

// A design is a list of parts, top to bottom. Rings cut it into sections; section 0 is the lowest.
function assemble(design) {
  let y = design.reduce((s, p) => s + PARTS[p.id].h, 0), cur = null; const secs = [];
  const open = () => { cur = { items: [], dry: 0, my: 0, fuel: 0, fy: 0, F: 0, mdot: 0, mdsl: 0, fins: 0, legs: 0, kn: 0, kf: 0, ky: 0, kgone: false, lit: false, chutes: 0, shield: false, cargo: 0, command: 0, r: 0 }; secs.unshift(cur); };
  open();
  design.forEach((d, idx) => {
    const p = PARTS[d.id], yc = y - p.h / 2, side = d.side || {};
    if (p.kind === 'ring') open();          // the ring leaves with whatever is below it
    y -= p.h;
    cur.items.push({ id: d.id, idx, y: yc, h: p.h, r: p.r, side });
    const extra = (side.fins || 0) * PARTS.fins.dry + (side.legs || 0) * PARTS.legs.dry;
    cur.dry += p.dry + extra; cur.my += (p.dry + extra) * yc;
    if (p.fuel) { cur.fuel += p.fuel; cur.fy += p.fuel * yc; }
    if (p.F) { cur.F += p.F; cur.mdot += p.F / (p.isp * G0); cur.mdsl += p.F * p.sl / p.isp; }
    cur.fins += side.fins || 0; cur.legs += side.legs || 0; cur.r = Math.max(cur.r, p.r);
    if (side.kettles) { cur.kn += side.kettles; cur.ky = yc; cur.kf = PARTS.kettle.fuel; }
    if (d.id === 'chute') cur.chutes++;
    if (d.id === 'shield') cur.shield = true;
    if (d.id === 'cargo') cur.cargo++;
    if (p.kind === 'command') cur.command++;
  });
  for (const s of secs) {
    s.my /= s.dry || 1; s.fy = s.fuel ? s.fy / s.fuel : s.my; s.cap = s.fuel;
    s.y0 = Math.min(...s.items.map(i => i.y - i.h / 2)); s.y1 = Math.max(...s.items.map(i => i.y + i.h / 2));
    if (s.kn) s.y0 = Math.min(s.y0, s.ky - PARTS.kettle.h / 2);
  }
  return secs.filter(s => s.items.length);
}
const kMass = s => s.kn && !s.kgone ? s.kn * (PARTS.kettle.dry + s.kf) : 0;
const secMass = s => s.dry + s.fuel + kMass(s);
const massOf = secs => secs.reduce((m, s) => m + secMass(s), 0);
function comOf(secs) {
  let m = 0, y = 0;
  for (const s of secs) { const k = kMass(s); m += secMass(s); y += s.dry * s.my + s.fuel * s.fy + k * s.ky; }
  return y / m;
}
const bottomOf = secs => secs[0].y0 - (secs[0].legs ? 0.6 : 0);
const topOf = secs => secs[secs.length - 1].y1;

function stats(design) {
  const secs = assemble(design), k = PARTS.kettle, out = []; let total = 0;
  while (secs.length) {
    const s = secs[0], m0 = massOf(secs), kF = s.kn * k.F, kmd = s.kn * k.F / (k.isp * G0);
    let dv = 0, m = m0, fuel = s.fuel;
    const twr = (s.F + kF) / (m0 * 9), sea = (s.mdsl + s.kn * k.F * k.sl / k.isp) / (m0 * 9);
    if (s.kn) {
      const tb = s.kn * k.fuel / kmd, tl = s.F ? Math.min(tb, fuel / s.mdot) : 0;
      const burn = s.kn * k.fuel + tl * s.mdot, F = kF + s.F * (tl / tb);
      dv += F * tb / burn * Math.log(m / (m - burn)); m -= burn + s.kn * k.dry; fuel -= tl * s.mdot;
    }
    if (s.F && fuel > 0) dv += s.F / s.mdot * Math.log(m / (m - fuel));
    out.push({ dv, twr, sea, mass: m0, items: s.items }); total += dv; secs.shift();
  }
  return { stages: out, dv: total, mass: out.length ? out[0].mass : 0 };
}
function problems(design) {
  if (!design.length) return ['Add a part to begin.'];
  const secs = assemble(design), st = stats(design), out = [];
  if (!secs.some(s => s.command)) out.push('Needs a Courier pod or Pigeon core.');
  if (!secs[0].F && !secs[0].kn) out.push('The bottom stage has no engine.');
  else if (st.stages[0].sea < 1.05) out.push('Too heavy to lift off. Add thrust or drop weight.');
  secs.forEach((s, i) => {
    if (s.F && !s.cap) out.push(`Stage ${secs.length - i} has an engine but no tank.`);
    const e = s.items.findIndex(p => PARTS[p.id].kind === 'engine');
    if (e >= 0 && e < s.items.length - 1) out.push('An engine is firing into the part below it. Add a Split ring.');
  });
  const c = secs.findIndex(s => s.command); if (c > 0 && c < secs.length - 1 && !secs[secs.length - 1].command) out.push('The top stage has no pod or core to fly it.');
  return out;
}
const fatal = design => problems(design).some(p => /^Needs|^The bottom|^Too heavy|^Add a part/.test(p));

// ---------- Flight ----------
const WARPS = [1, 2, 4, 10, 50, 200, 1000, 10000, 100000];
const GOALS = [
  { id: 'hop', name: 'Off the pad', d: 'Climb past 1 km' },
  { id: 'edge', name: 'Edge of the sky', d: 'Leave the air, 40 km up' },
  { id: 'home', name: 'Return to sender', d: 'Leave the air, then land safely' },
  { id: 'orbit', name: 'Round trip', d: 'Orbit Halden above 40 km' },
  { id: 'pipfly', name: 'Hello, Pip', d: 'Fly into Pip’s pull' },
  { id: 'pipland', name: 'Pip parcel', d: 'Land a Parcel bay on Pip' },
  { id: 'pipback', name: 'Signed for', d: 'Land on Pip, then get home' },
  { id: 'oonaland', name: 'Oona parcel', d: 'Land a Parcel bay on Oona' },
  { id: 'saffly', name: 'Overseas', d: 'Reach Saffra' },
  { id: 'safland', name: 'Final delivery', d: 'Land a Parcel bay on Saffra' }
];

class Flight {
  constructor(design, saved) {
    this.events = [];                 // drained by the UI: {type, ...}
    this.input = { turn: 0 };
    this.rail = null;
    if (saved) { Object.assign(this, JSON.parse(JSON.stringify(saved))); this.warp = 0; return; }
    this.design = JSON.parse(JSON.stringify(design));
    this.secs = assemble(this.design);
    Object.assign(this, { t: 0, met: 0, body: HOME, vx: 0, vy: 0, ang: PAD, om: 0, thr: 1, sas: 'hold', holdAng: PAD, warp: 0, landed: true, launched: false, chute: 0, heat: 0, dead: null, node: null, auto: null, maxAlt: 0, been: {}, got: [], acc: 0 });
    this.x = 0; this.y = BODIES[HOME].R + groundAt(BODIES[HOME], 0, 1) + comOf(this.secs) - bottomOf(this.secs);
  }
  save() { const o = {}; for (const k in this) if (!['events', 'input', 'rail'].includes(k)) o[k] = this[k]; return JSON.parse(JSON.stringify(o)); }
  get b() { return BODIES[this.body]; }
  get r() { return Math.hypot(this.x, this.y); }
  get alt() { return this.r - this.b.R; }
  get agl() { return this.r - this.b.R - groundAt(this.b, this.x, this.y) - (comOf(this.secs) - bottomOf(this.secs)); }
  get up() { return Math.atan2(this.y, this.x); }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get vert() { return (this.x * this.vx + this.y * this.vy) / this.r; }
  get mass() { return massOf(this.secs); }
  get orb() { return orbit(this, this.b.mu); }
  get inAir() { return this.b.atm > 0 && this.alt < this.b.atm; }
  rho(alt = this.alt) { const b = this.b; return b.atm && alt < b.atm ? b.rho0 * Math.exp(-Math.max(0, alt) / b.H) : 0; }
  goal(id) { if (!this.got.includes(id)) { this.got.push(id); this.events.push({ type: 'goal', id }); } }

  engineForce(thr = this.thr) {        // kN right now
    const s = this.secs[0], k = PARTS.kettle, p = clamp(this.rho() / 1.2, 0, 1); let F = 0;
    if (s.lit && s.fuel > 0) F += thr * (s.F + (s.mdsl - s.F) * p);
    if (s.lit && s.kn && !s.kgone && s.kf > 0) F += s.kn * k.F * (1 + (k.sl / k.isp - 1) * p);
    return F;
  }
  get thrusting() { const s = this.secs[0]; return s.lit && ((this.thr > 0 && s.fuel > 0 && s.F > 0) || (s.kn > 0 && !s.kgone && s.kf > 0)); }
  nextAction() {
    const s = this.secs[0];
    if (!s.lit && (s.F || s.kn)) return this.launched ? 'Ignite' : 'Launch';
    if (s.kn && !s.kgone) return 'Drop boosters';
    if (this.secs.length > 1) return 'Separate';
    if (s.chutes && !this.chute) return 'Open canopy';
    return null;
  }
  stage() {
    if (this.dead) return;
    const a = this.nextAction(), s = this.secs[0]; if (!a) return;
    this.rail = null;
    if (a === 'Launch' || a === 'Ignite') { s.lit = true; this.launched = true; this.warp = 0; }
    else if (a === 'Open canopy') return this.openChute();
    else {
      const c0 = comOf(this.secs), y = a === 'Separate' ? this.secs[0].my : s.ky;
      if (a === 'Separate') {
        const low = this.secs[1].y0, old = this.secs.shift();
        this.events.push({ type: 'debris', sec: old, com: c0, y, low });
        if (this.secs[0].F || this.secs[0].kn) this.secs[0].lit = true;
      } else { s.kgone = true; this.events.push({ type: 'debris', kettles: s.kn, com: c0, y }); s.y0 = Math.min(...s.items.map(i => i.y - i.h / 2)); }
      const d = comOf(this.secs) - c0; this.x += Math.cos(this.ang) * d; this.y += Math.sin(this.ang) * d;
      if (this.landed) this.settle();
      this.warp = Math.min(this.warp, 2);
    }
    this.events.push({ type: 'stage', a });
  }
  openChute() { if (this.secs.some(s => s.chutes) && !this.chute) { this.chute = 1; this.events.push({ type: 'chute' }); return true; } return false; }
  settle() {
    const u = this.up, r = this.b.R + groundAt(this.b, this.x, this.y) + comOf(this.secs) - bottomOf(this.secs);
    this.x = Math.cos(u) * r; this.y = Math.sin(u) * r; this.vx = this.vy = this.om = 0; this.ang = this.holdAng = u;
  }
  crash(why) {
    if (this.dead) return;
    this.dead = why; this.warp = 0; this.thr = 0; this.auto = null; this.events.push({ type: 'boom', why });
  }

  // ----- attitude -----
  target() {
    const v = Math.atan2(this.vy, this.vx);
    switch (this.sas) {
      case 'pro': return this.speed > 1 ? v : this.up;
      case 'retro': return this.speed > 1 ? v + Math.PI : this.up;
      case 'up': return this.up;
      case 'node': return this.node ? Math.atan2(this.node.by, this.node.bx) : this.holdAng;
      default: return this.holdAng;
    }
  }
  turnPower() {
    const L = topOf(this.secs) - this.secs[0].y0, I = this.mass * (L * L / 12 + 0.4);
    return clamp((25 + this.engineForce() * 0.06 * L) / I, 0.18, 1.6);
  }
  rotate(dt) {
    const A = this.turnPower(), turn = this.input.turn; let want = 0, active = true;
    if (turn) { want = turn * 0.9; this.holdAng = this.ang; if (this.sas !== 'off') this.sas = 'hold'; if (this.auto) this.setAuto(null); }
    else if (this.sas === 'off') active = false;
    else {
      if (this.sas === 'hold' && Math.abs(this.om) > 0.02 && this.braking) this.holdAng = this.ang;
      else { this.braking = false; const e = wrap(this.target() - this.ang); want = Math.sign(e) * Math.min(Math.sqrt(2 * A * Math.abs(e)) * 0.6, 1.2, Math.abs(e) * 3); }
    }
    if (turn) this.braking = true;
    if (active) this.om += clamp(want - this.om, -A * dt, A * dt);
    const rho = this.rho();
    if (rho > 0 && this.speed > 5) {           // fins steer into the wind; a bare shield falls blunt end first
      const s = this.secs, q = 0.0005 * rho * this.speed ** 2, L = topOf(s) - s[0].y0, I = this.mass * (L * L / 12 + 0.4);
      const aoa = wrap(Math.atan2(this.vy, this.vx) - this.ang), last = s.length === 1 && !s[0].F;
      const c = last ? -0.5 : s.some(z => z.fins) ? 0.6 : -0.1;
      this.om += clamp(q * c * L * Math.sin(aoa) / I, -1.5, 1.5) * dt;
      if (last || this.chute > 1) this.om *= Math.exp(-1.5 * dt);
    }
    this.ang = wrap(this.ang + this.om * dt);
  }

  // ----- motion -----
  canRail() {
    if (this.landed || this.thrusting) return false;
    const f = this.b.floor, r = this.r; return r > f + 5 || (r > f && this.vert > 0);
  }
  maxWarp() {
    if (this.dead) return 0;
    if (this.landed) return this.launched && !this.thrusting ? WARPS.length - 1 : 0;
    return this.canRail() ? WARPS.length - 1 : 2;
  }
  setWarp(i) { this.warp = clamp(i, 0, this.maxWarp()); }
  enter(L) {
    const s = cross(L); Object.assign(this, s); this.body = L.next; this.rail = null;
    this.events.push({ type: 'soi', body: L.next }); this.warp = Math.min(this.warp, 5);
    this.been[this.body] = true;
    if (this.node && L.type) this.node.used = this.node.used || 0;
    if (this.b.id === 'pip') this.goal('pipfly'); if (this.b.id === 'saffra') this.goal('saffly');
  }
  railStep(left) {
    const L = this.rail || (this.rail = leg(this.body, this.t, { x: this.x, y: this.y, vx: this.vx, vy: this.vy }));
    let t = this.t + left, end = t >= L.tEnd; if (end) t = L.tEnd;
    const p = kepler(L.s, t - L.t0, this.b.mu), used = t - this.t;
    this.x = p.x; this.y = p.y; this.vx = p.vx; this.vy = p.vy; this.t = t; this.met += used; this.acc = 0;
    if (this.warp <= 2) this.rotate(used);
    else { this.om = 0; if (this.sas !== 'off') this.ang = wrap(this.target()); }
    if (end) {
      if (L.type === 'exit' || L.type === 'enter') this.enter(L);
      else { this.rail = null; if (L.type === 'floor') { this.warp = 0; this.phys(0.02); this.events.push({ type: 'floor' }); } }
    }
    this.heat = Math.max(0, this.heat - used * 0.05);
    return used;
  }
  phys(dt) {
    this.rail = null;
    const b = this.b, s = this.secs[0], k = PARTS.kettle, m = this.mass;
    if (this.chute === 1 && this.rho() > 0.02 * (b.rho0 || 1) && this.speed < 320 && this.vert < 0) { this.chute = 2; this.events.push({ type: 'open' }); }
    this.rotate(dt);
    const F = this.engineForce(), a = F / m, ca = Math.cos(this.ang), sa = Math.sin(this.ang);
    if (s.lit) {
      if (s.fuel > 0 && this.thr > 0 && s.F) { s.fuel = Math.max(0, s.fuel - s.mdot * this.thr * dt); if (!s.fuel) this.events.push({ type: 'dry' }); }
      if (s.kn && !s.kgone && s.kf > 0) { s.kf = Math.max(0, s.kf - k.F / (k.isp * G0) * dt); if (!s.kf) this.events.push({ type: 'kdry' }); }
    }
    let ax = a * ca, ay = a * sa; this.acc = a;
    const g = () => { const r = Math.hypot(this.x, this.y), q = -b.mu / (r * r * r); return [q * this.x, q * this.y]; };
    let [gx, gy] = g(); this.vx += (gx + ax) * dt / 2; this.vy += (gy + ay) * dt / 2;
    const rho = this.rho(), v = this.speed;
    if (rho > 0 && v > 0.01) {
      const L = topOf(this.secs) - s.y0, w = Math.max(...this.secs.map(z => z.r)), aoa = wrap(Math.atan2(this.vy, this.vx) - this.ang);
      let cda = Math.PI * w * w * (Math.cos(aoa) > 0 ? 0.22 : 0.75) + L * w * 1.4 * Math.sin(aoa) ** 2 + (s.kn && !s.kgone ? s.kn * 0.35 : 0);
      if (this.chute === 2) {
        const n = this.secs.reduce((q, z) => q + z.chutes, 0), agl = this.agl;
        cda += n * (agl < 1200 ? 620 : 40); 
        const e = wrap(Math.atan2(-this.vy, -this.vx) - this.ang); this.om += (e * 4 - this.om * 3) * dt;
      }
      const f = 1 / (1 + 0.0005 * rho * cda * v / m * dt); this.vx *= f; this.vy *= f; this.q = 0.0005 * rho * v * v;
      const shield = s.shield && Math.cos(aoa) < -0.5 ? 0.22 : 1;
      this.heat += (Math.sqrt(rho) * (v / 1000) ** 3 * 0.17 * shield - this.heat * 0.09) * dt;
      if (this.heat > 1) return this.crash('Burned up. Come in shallower, or fly a Cinder plate shield-first.');
    } else { this.q = 0; this.heat = Math.max(0, this.heat - 0.05 * dt); }
    this.x += this.vx * dt; this.y += this.vy * dt;
    [gx, gy] = g(); this.vx += (gx + ax) * dt / 2; this.vy += (gy + ay) * dt / 2;
    if (this.node && F > 0) {
      const n = this.node; n.bx -= ax * dt; n.by -= ay * dt; n.used += a * dt;
      const left = Math.hypot(n.bx, n.by);
      if (left < Math.max(0.3, a * dt * 1.5) || (n.used > n.dv * 0.6 && n.bx * n.ux + n.by * n.uy < 0)) { this.thr = 0; this.node = null; if (this.sas === 'node') { this.sas = 'hold'; this.holdAng = this.ang; } this.events.push({ type: 'nodedone' }); }
    }
    this.t += dt; this.met += dt;
    this.contact();
    if (!this.landed && this.r > b.soi * 1.01) this.enter({ type: 'exit', body: this.body, next: b.parent, t0: this.t, tEnd: this.t, s: { x: this.x, y: this.y, vx: this.vx, vy: this.vy } });
    else for (const c of b.kids) { const q = relPos(c, this.t); if (Math.hypot(this.x - q.x, this.y - q.y) < c.soi) { this.enter({ type: 'enter', body: this.body, next: c.i, t0: this.t, tEnd: this.t, s: { x: this.x, y: this.y, vx: this.vx, vy: this.vy } }); break; } }
  }
  contact() {
    if (this.vert >= 0) return;
    const c = comOf(this.secs), ca = Math.cos(this.ang), sa = Math.sin(this.ang), lo = bottomOf(this.secs) - c, hi = topOf(this.secs) - c, w = this.secs[0].r;
    let hit = false;
    for (const [l, s] of [[lo, w], [lo, -w], [hi, 0]]) {
      const x = this.x + ca * l - sa * s, y = this.y + sa * l + ca * s;
      if (Math.hypot(x, y) < this.b.R + groundAt(this.b, x, y)) { hit = true; break; }
    }
    if (!hit) return;
    const v = this.speed, tol = this.secs[0].legs ? 13 : 9, tilt = Math.abs(wrap(this.ang - this.up));
    if (v > tol) return this.crash(`Hit ${this.b.name} at ${v.toFixed(0)} m/s. Limit is ${tol} m/s.`);
    if (tilt > 1) return this.crash('Tipped over on touchdown. Land with the engine pointing down.');
    this.settle(); this.landed = true; this.thr = 0; this.warp = 0; this.node = null; if (this.auto) this.setAuto(null);
    this.sas = 'hold'; this.been['L' + this.body] = true;
    this.events.push({ type: 'land', body: this.body, wet: this.b.sea && rawHeight(this.b, this.x / this.r, this.y / this.r, 0) < 0, v });
    const cargo = this.secs.some(s => s.cargo), id = this.b.id;
    if (this.body === HOME && this.maxAlt > this.b.atm) this.goal('home');
    if (this.body === HOME && this.been.L2) this.goal('pipback');
    if (cargo && id === 'pip') this.goal('pipland');
    if (cargo && id === 'oona') this.goal('oonaland');
    if (cargo && id === 'saffra') this.goal('safland');
  }
  advance(dt) {
    if (this.dead) return;
    if (this.auto) this.pilot(dt);
    if (this.warp > this.maxWarp()) this.warp = this.maxWarp();
    let left = dt * WARPS[this.warp], guard = 0;
    while (left > 1e-9 && !this.dead && guard++ < 400) {
      if (this.landed) {
        const F = this.engineForce(), g = this.b.mu / this.r ** 2;
        if (F / this.mass > g * 1.01) { this.landed = false; const u = this.up; this.vx = Math.cos(u) * 0.05; this.vy = Math.sin(u) * 0.05; this.events.push({ type: 'liftoff' }); continue; }
        if (this.launched) { this.met += left; this.t += left; }
        if (F > 0) { const s = this.secs[0], k = PARTS.kettle; if (s.F) s.fuel = Math.max(0, s.fuel - s.mdot * this.thr * left); if (s.kn && !s.kgone) s.kf = Math.max(0, s.kf - k.F / (k.isp * G0) * left); }
        this.heat = 0; left = 0;
      } else if (this.canRail()) { left -= this.railStep(left); if (this.warp > this.maxWarp() || this.warp === 0) left = Math.min(left, 0.1); }
      else { const h = Math.min(left, 0.02); this.phys(h); left -= h; if (this.warp > 2) { this.warp = 0; break; } }
    }
    if (this.body === HOME) {
      const alt = this.alt; this.maxAlt = Math.max(this.maxAlt, alt);
      if (alt > 1000) this.goal('hop');
      if (alt > this.b.atm) { this.goal('edge'); if (!this.landed) { const o = this.orb; if (o.pe > this.b.R + this.b.atm && o.ap < this.b.soi) this.goal('orbit'); } }
    }
  }

  // ----- burn planning -----
  path(n) { return predict(this.body, this.t, { x: this.x, y: this.y, vx: this.vx, vy: this.vy }, n); }
  planNode(t, pro, rad) {
    const legs = this.path(4), L = legs.find((l, i) => t <= l.tEnd || i === legs.length - 1 && l.type === 'loop'); if (!L) return null;
    const p = kepler(L.s, t - L.t0, BODIES[L.body].mu), v = Math.hypot(p.vx, p.vy), px = p.vx / v, py = p.vy / v;
    let rx = -py, ry = px; if (rx * p.x + ry * p.y < 0) { rx = -rx; ry = -ry; }
    const bx = px * pro + rx * rad, by = py * pro + ry * rad, dv = Math.hypot(bx, by);
    this.node = { t, pro, rad, body: L.body, x: p.x, y: p.y, vx: p.vx, vy: p.vy, bx, by, dv, ux: bx / (dv || 1), uy: by / (dv || 1), used: 0 };
    return this.node;
  }
  nodePath(n) { const q = this.node; return q ? predict(q.body, q.t, { x: q.x, y: q.y, vx: q.vx + q.ux * q.dv, vy: q.vy + q.uy * q.dv }, n) : []; }
  burnTime(dv) { const s = this.secs[0]; if (!s.F) return Infinity; const ve = s.F / s.mdot, m = this.mass; return m * (1 - Math.exp(-dv / ve)) / s.mdot; }

  // ----- autopilot: 'ascend', 'node', 'land' -----
  setAuto(mode) { this.auto = mode; this.autoStep = 0; if (mode === null) this.events.push({ type: 'autooff' }); else this.rail = null; }
  autoStage() {
    const s = this.secs[0];
    if (!s.lit && (s.F || s.kn)) return this.stage();
    if (s.kn && !s.kgone && s.kf <= 0) return this.stage();
    if (s.lit && s.F && s.fuel <= 0 && this.secs.length > 1 && this.secs[1].F) return this.stage();
  }
  pilot(dt) {
    const b = this.b, u = this.up, m = this.mass, g = b.mu / this.r ** 2, full = this.engineForce(1) / m;
    if (this.auto === 'ascend') {
      const goal = b.R + (b.atm ? b.atm + 12e3 : b.amp + 9e3);
      this.autoStage(); const o = this.orb, dir = -1;
      if (this.autoStep === 0) {
        const k = clamp((this.alt - (b.atm ? 500 : groundAt(b, this.x, this.y) + 150)) / (b.atm ? 27e3 : 5e3), 0, 1);
        this.sas = 'hold'; this.holdAng = u + dir * 1.45 * Math.pow(k, 0.55); this.warp = Math.min(this.warp, 2);
        this.thr = clamp((b.atm && this.alt < 15e3 ? 2 : 3.5) * g / Math.max(full, 0.1), 0.05, 1);
        const need = goal - o.ap; if (need < 4000) this.thr = Math.min(this.thr, clamp(need / 4000, 0.08, 1));
        if (o.ap >= goal) { this.thr = 0; this.autoStep = 1; }
      } else {
        this.sas = 'pro';
        if (this.r < b.floor) { this.setWarp(2); if (o.ap < b.floor) this.autoStep = 0; return; }
        const s = this.path(1)[0], at = kepler(s.s, o.toAp, b.mu), v = Math.hypot(at.vx, at.vy);
        this.planNode(this.t + o.toAp, Math.sqrt(b.mu / o.ap) - v, 0); this.auto = 'node';
      }
    } else if (this.auto === 'node') {
      const n = this.node; if (!n) { this.auto = null; this.events.push({ type: 'autodone' }); return; }
      this.autoStage(); this.sas = 'node';
      const left = Math.hypot(n.bx, n.by), bt = this.burnTime(left), wait = n.t - this.t - Math.min(bt, 600) / 2, e = Math.abs(wrap(this.target() - this.ang));
      if (wait > 0 && n.used === 0) {
        this.thr = 0; let w = 0; if (e < 0.05 || this.warp > 2) for (let i = WARPS.length - 1; i > 0; i--) if (wait - 12 > WARPS[i] * 0.6) { w = i; break; }
        this.setWarp(w);
      } else { this.setWarp(0); const a = this.engineForce(1) / m; this.thr = e < 0.12 ? clamp(left / Math.max(a, 0.01) / 0.6, 0.03, 1) : 0; if (!this.secs[0].F) this.setAuto(null); }
    } else if (this.auto === 'land') {
      const v = this.speed, agl = this.agl, vs = this.vert, o = this.orb;
      if (b.atm > 0 && b.rho0 > 1) { this.sas = 'retro'; this.thr = 0; this.setWarp(2); if (this.secs.length === 1) this.openChute(); return; }
      this.autoStage(); this.sas = v > 1.5 ? 'retro' : 'up';
      const s0 = this.secs[0];                       // never start braking on a stage that will run dry halfway
      if (s0.F && this.secs.length > 1 && this.secs[1].F && s0.F / s0.mdot * Math.log(m / (m - s0.fuel)) < Math.max(v, 150) * 1.4 + 120) return this.stage();
      const hv = Math.sqrt(Math.max(0, v * v - vs * vs)), e = Math.abs(wrap(this.target() - this.ang));
      if (this.autoStep === 0) {                     // drop out of orbit
        if (o.pe < b.R + (b.atm ? b.atm * 0.3 : 0) - (b.atm ? 0 : 8000) || hv < 20) { this.thr = 0; this.autoStep = 1; }
        else { this.setWarp(0); this.thr = e < 0.1 ? 1 : 0; return; }
      }
      if (b.atm && this.chute === 0 && this.alt < b.atm * 0.4) this.openChute();
      const net = Math.max(0.2, full - g), stop = v * v / (2 * net), gap = agl - 12;
      if (agl < 25 || v < 6) { const want = clamp(agl * 0.12, 2, 8); this.sas = hv > 1 && v > 1.5 ? 'retro' : 'up'; this.thr = vs < 0 && e < 0.6 ? clamp((g + (-vs - want) * 1.5) / full, 0, 1) : 0; this.setWarp(0); return; }
      if (stop > gap * 0.82) { this.setWarp(0); this.thr = e < 0.5 ? clamp((v * v / (2 * Math.max(gap, 1)) + g) / full, 0, 1) : 0; }
      else { this.thr = 0; const tt = (gap - stop) / Math.max(v, 1); this.setWarp(this.canRail() ? (this.r > b.floor * 1.3 && tt > 300 ? 4 : tt > 60 ? 3 : 0) : tt > 10 ? 2 : 0); }
    }
  }
}
const api = { G0, TAU, clamp, wrap, BODIES, HOME, PAD, relPos, absPos, noise, hash, rawHeight, height, groundAt, kepler, orbit, leg, predict, PARTS, PRESETS, assemble, massOf, comOf, bottomOf, topOf, stats, problems, fatal, WARPS, GOALS, Flight };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sim = api;
})(typeof self !== 'undefined' ? self : this);
