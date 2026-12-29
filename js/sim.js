// Farpost flight model. No DOM in here, so it also runs under Node for tests.
// Units: metres, seconds, tonnes, kilonewtons (kN / t = m/s²). Flight is planar.
(function (root) {
'use strict';
const G0 = 9.81, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

// ---------- Worlds ----------
// Real sizes, masses, distances and day lengths. Simplifications: round, level orbits, launches from the equator.
const DAY = 86164.1, SUN_MU = 1.32712e20;
const BODIES = [
  { id: 'sun', name: 'Sun', parent: -1, R: 6.957e8, mu: SUN_MU, col: '#ffe9b8', amp: 0, atm: 0 },
  { id: 'earth', name: 'Earth', parent: 0, R: 6371e3, mu: 3.986004e14, a: 1.495979e11, th0: -0.94, w: 2 * Math.PI / DAY, atm: 150e3, H: 8.4e3, haze: 95e3, rho0: 1.225, amp: 5200, sea: true, freq: 1.7, oct: 14, seed: 12, col: '#4f86c0', park: 200e3, sky: [0.20, 0.44, 0.86] },
  { id: 'moon', name: 'Moon', parent: 1, R: 1737.4e3, mu: 4.9049e12, a: 3.844e8, th0: 2.4, w: 2.6617e-6, atm: 0, amp: 5000, freq: 2.4, oct: 12, seed: 23, craters: true, col: '#b7b4ae', park: 30e3 },
  { id: 'mars', name: 'Mars', parent: 0, R: 3389.5e3, mu: 4.28284e13, a: 2.279392e11, th0: -0.085, w: 2 * Math.PI / 88642.7, atm: 125e3, H: 11.1e3, haze: 80e3, rho0: 0.02, amp: 6500, freq: 2.2, oct: 13, seed: 53, col: '#c4704a', park: 160e3, sky: [0.80, 0.60, 0.44] },
  { id: 'mercury', name: 'Mercury', parent: 0, R: 2439.7e3, mu: 2.2032e13, a: 5.791e10, th0: 1.9, w: 1.24e-6, atm: 0, amp: 4500, freq: 2.5, oct: 12, seed: 61, craters: true, col: '#9c8d80' },
  { id: 'venus', name: 'Venus', parent: 0, R: 6051.8e3, mu: 3.24859e14, a: 1.0821e11, th0: -2.2, w: -2.99e-7, atm: 200e3, H: 15.9e3, haze: 110e3, rho0: 65, snd: 410, amp: 4500, freq: 1.9, oct: 12, seed: 67, col: '#d9b36c', sky: [0.88, 0.68, 0.36] },
  { id: 'jupiter', name: 'Jupiter', parent: 0, R: 71492e3, mu: 1.26687e17, a: 7.7841e11, th0: 0.75, w: 1.7585e-4, atm: 1000e3, H: 27e3, haze: 500e3, rho0: 0.16, snd: 900, amp: 0, gas: true, col: '#cfa884', sky: [0.86, 0.72, 0.56] },
  { id: 'io', name: 'Io', parent: 6, R: 1821.6e3, mu: 5.9599e12, a: 4.217e8, th0: 0.4, w: 4.111e-5, atm: 0, amp: 5000, freq: 2.6, oct: 12, seed: 71, col: '#dfc65a' },
  { id: 'europa', name: 'Europa', parent: 6, R: 1560.8e3, mu: 3.2027e12, a: 6.711e8, th0: 2.7, w: 2.048e-5, atm: 0, amp: 900, freq: 3.4, oct: 12, seed: 73, col: '#d5cdbb' },
  { id: 'ganymede', name: 'Ganymede', parent: 6, R: 2634.1e3, mu: 9.8878e12, a: 1.0704e9, th0: 4.4, w: 1.016e-5, atm: 0, amp: 2500, freq: 2.8, oct: 12, seed: 79, craters: true, col: '#a3988a' },
  { id: 'saturn', name: 'Saturn', parent: 0, R: 60268e3, mu: 3.79312e16, a: 1.42673e12, th0: 2.9, w: 1.6379e-4, atm: 1000e3, H: 59e3, haze: 450e3, rho0: 0.19, snd: 850, amp: 0, gas: true, rings: [7.45e7, 1.368e8], col: '#dcc48f', sky: [0.90, 0.80, 0.58] },
  { id: 'titan', name: 'Titan', parent: 10, R: 2574.7e3, mu: 8.9781e12, a: 1.22187e9, th0: 1.2, w: 4.561e-6, atm: 600e3, H: 21e3, haze: 260e3, rho0: 5.4, snd: 195, amp: 1200, freq: 2.4, oct: 12, seed: 83, col: '#c98f3c', sky: [0.84, 0.56, 0.22] }
];
BODIES.forEach(b => { b.park ??= b.atm ? b.atm + 40e3 : b.amp * 1.4 + 23e3; });
// Earth's air density by height (km, kg/m³), after the 1976 US Standard Atmosphere
const AIR = [[0, 1.225], [5, 0.7364], [10, 0.4135], [15, 0.1948], [20, 0.08891], [25, 0.04008], [30, 0.01841], [40, 3.996e-3], [50, 1.027e-3], [60, 3.097e-4], [70, 8.283e-5], [80, 1.846e-5], [90, 3.416e-6], [100, 5.604e-7], [110, 9.708e-8], [120, 2.222e-8], [150, 2.076e-9]].map(([h, d]) => [h * 1e3, Math.log(d)]);
function airAt(b, alt) {
  if (!b.atm || alt >= b.atm) return 0; alt = Math.max(0, alt);
  if (b.id !== 'earth') return b.rho0 * Math.exp(-alt / b.H);
  let i = 1; while (alt > AIR[i][0]) i++; const [h0, d0] = AIR[i - 1], [h1, d1] = AIR[i]; return Math.exp(d0 + (d1 - d0) * (alt - h0) / (h1 - h0));
}
function soundAt(b, alt) { if (b.id !== 'earth') return b.snd || 235; const T = alt < 11e3 ? 288 - 0.0065 * alt : alt < 20e3 ? 216.6 : alt < 47e3 ? 216.6 + 0.002 * (alt - 20e3) : 260; return Math.sqrt(1.4 * 287 * T); }
BODIES.forEach((b, i) => {
  b.i = i; b.kids = BODIES.filter(k => k.parent === i);
  if (!b.mu) b.mu = b.g * b.R * b.R;
  if (b.parent < 0) { b.soi = Infinity; b.floor = b.R * 1.2; return; }
  const p = BODIES[b.parent];
  b.n = Math.sqrt(p.mu / b.a ** 3);
  b.soi = b.a * Math.pow(b.mu / p.mu, 0.4);
  b.floor = b.R + (b.atm || b.amp * 1.4 + 3000);   // below this we integrate; above it we use exact orbits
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
  for (let o = 0; o < (b.oct || 9); o++) { h += a * noise(x * f, y * f, z * f, b.seed + o); f *= 2.03; a *= 0.48; }
  h *= 0.75;
  if (b.craters) h = h * 0.45 + 0.9 * crater(x * 5, y * 5, z * 5, b.seed) + 0.4 * crater(x * 17, y * 17, z * 17, b.seed + 9) + 0.02 * crater(x * 500, y * 500, z * 500, b.seed + 17) + 0.0022 * crater(x * 7000, y * 7000, z * 7000, b.seed + 27);
  h *= b.amp;
  if (b.i === HOME) {               // a flat coastal launch site with open ocean to the east
    const d = Math.sqrt(x * x + (y - 1) ** 2 + z * z) * b.R, e = x * b.R + 260 * noise(z * 9000, 1, 1, 3);
    if (d < 1500e3) { let k = clamp((d - 250e3) / 1250e3, 0, 1); k = k * k * (3 - 2 * k); const c = e < 1500 ? 6 + (d > 700 ? 5 * noise(x * 3e4, y * 3e4, z * 3e4, 9) * Math.min(1, (d - 700) / 2000) : 0) : Math.max(-2800, 6 - (e - 1500) * 0.03); h = c * (1 - k) + h * k; }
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
  for (let i = 0; i < 400; i++) {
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
  { id: 'chute', name: 'Canopy', kind: 'nose', h: 1.2, r: 1.0, dry: 0.25, d: 'Drogue, then main parachutes.' },
  { id: 'port', name: 'Letterbox port', kind: 'nose', h: 0.7, r: 1.0, dry: 0.3, d: 'Docks two ships, nose to nose.' },
  { id: 'cone', name: 'Nose cone', kind: 'nose', h: 4.4, r: 1.85, dry: 0.5, d: 'Cuts drag on the way up.' },
  { id: 'pod', name: 'Courier pod', kind: 'command', h: 3.3, r: 1.85, dry: 5.5, d: 'Pressurized crew capsule.' },
  { id: 'probe', name: 'Pigeon core', kind: 'command', h: 0.8, r: 1.85, dry: 0.6, d: 'Guidance computer. No crew.' },
  { id: 'coach', name: 'Mail coach', kind: 'command', h: 5.2, r: 1.85, dry: 9, gas: 1.2, d: 'Roomy cabin for long trips and stations.' },
  { id: 'lab', name: 'Postmark lab', kind: 'cargo', h: 3.6, r: 1.85, dry: 3.5, d: 'Doubles research from every reading.' },
  { id: 'puffer', name: 'Puffer tank', kind: 'cargo', h: 0.7, r: 1.85, dry: 0.3, gas: 1.5, d: 'Extra gas for docking thrusters.' },
  { id: 'mast', name: 'Lattice mast', kind: 'cargo', h: 5, r: 0.9, dry: 0.25, d: 'Light open frame. Adds length.' },
  { id: 'cargo', name: 'Parcel bay', kind: 'cargo', h: 1.8, r: 1.85, dry: 1.5, d: 'Sealed cargo. Deliveries need it.' },
  { id: 'shield', name: 'Cinder plate', kind: 'shield', h: 0.35, r: 1.95, dry: 0.9, d: 'Ablative heat shield for re-entry.' },
  { id: 'ring', name: 'Split ring', kind: 'ring', h: 0.6, r: 1.85, dry: 0.4, d: 'Separates everything below it.' },
  { id: 'tankS', name: 'Pint tank', kind: 'tank', h: 0.9, r: 1.85, dry: 0.4, fuel: 5, d: '5 t of propellant.' },
  { id: 'tankM', name: 'Quart tank', kind: 'tank', h: 3.2, r: 1.85, dry: 1.5, fuel: 30, d: '30 t of propellant.' },
  { id: 'tankL', name: 'Gallon tank', kind: 'tank', h: 10.6, r: 1.85, dry: 4.2, fuel: 110, d: '110 t of propellant.' },
  { id: 'tankG', name: 'Firkin tank', kind: 'tank', h: 20.5, r: 1.85, dry: 8.4, fuel: 220, d: '220 t of propellant.' },
  { id: 'tankW', name: 'Half barrel', kind: 'tank', h: 8.6, r: 4.2, dry: 21, fuel: 485, d: '485 t of propellant. Wide.' },
  { id: 'tankX', name: 'Barrel tank', kind: 'tank', h: 24, r: 4.2, dry: 55, fuel: 1370, d: '1,370 t of propellant. Huge.' },
  { id: 'wren', name: 'Wren', kind: 'engine', h: 1.6, r: 1.2, dry: 0.4, F: 160, isp: 325, sl: 110, minT: 0.1, d: 'Lander engine. Throttles down to 10%.' },
  { id: 'finch', name: 'Finch', kind: 'engine', h: 3.2, r: 1.6, dry: 0.9, F: 980, isp: 348, sl: 120, minT: 0.4, d: 'Vacuum engine for upper stages.' },
  { id: 'petrel', name: 'Petrel', kind: 'engine', h: 6, r: 1.5, dry: 3.6, F: 330, isp: 900, sl: 300, minT: 0.3, d: 'Nuclear. Weak, but goes 2.5 times further.' },
  { id: 'auk', name: 'Auk', kind: 'engine', h: 3.6, r: 1.8, dry: 2.4, F: 2900, isp: 362, sl: 140, minT: 0.4, d: 'Strong vacuum engine for heavy upper stages.' },
  { id: 'swift', name: 'Swift', kind: 'engine', h: 2.4, r: 1.1, dry: 0.7, F: 1250, isp: 312, sl: 284, minT: 0.4, d: 'Single liftoff engine for small rockets.' },
  { id: 'heron', name: 'Heron 9', kind: 'engine', h: 2.6, r: 1.85, dry: 7, F: 8200, isp: 311, sl: 282, minT: 0.4, d: 'Nine kerosene engines for liftoff.' },
  { id: 'osprey', name: 'Osprey', kind: 'engine', h: 5, r: 3.8, dry: 12, F: 21000, isp: 374, sl: 130, minT: 0.4, d: 'Huge vacuum cluster. Wide.' },
  { id: 'gannet', name: 'Gannet', kind: 'engine', h: 5.5, r: 4.2, dry: 95, F: 74000, isp: 347, sl: 327, minT: 0.4, d: 'Super-heavy liftoff cluster. Wide.' },
  { id: 'fins', name: 'Fins', kind: 'side', slot: 'fins', n: 4, dry: 0.3, d: 'Keep the pointy end forward.' },
  { id: 'legs', name: 'Legs', kind: 'side', slot: 'legs', n: 4, dry: 0.12, d: 'For landing on engines.' },
  { id: 'packs', name: 'Side canopies', kind: 'side', slot: 'packs', n: 2, dry: 0.15, d: 'Parachutes that leave the nose free.' },
  { id: 'kettle', name: 'Kettle booster', kind: 'side', slot: 'kettles', n: 2, h: 26, r: 1.3, dry: 12, fuel: 110, F: 3400, isp: 275, sl: 245, d: 'Solid booster. Cannot be shut off.' }
  , { id: 'cell', name: 'Volt jar', kind: 'cargo', h: 0.5, r: 1.85, dry: 0.8, d: 'Big battery. Lasts through long nights.' },
  { id: 'drill', name: 'Auger mill', kind: 'cargo', h: 2.2, r: 1.85, dry: 2.6, d: 'Digs up ground and turns it into fuel. Needs lots of power.' },
  { id: 'sails', name: 'Sunflower panels', kind: 'side', slot: 'sails', n: 2, dry: 0.08, d: 'Solar power. They unfold above the air.' },
  { id: 'rtg', name: 'Ember pot', kind: 'side', slot: 'rtg', n: 1, dry: 0.09, d: 'Nuclear heat into power, day or night, anywhere.' },
  { id: 'whip', name: 'Whisker antenna', kind: 'side', slot: 'whip', n: 1, dry: 0.03, d: 'Radio that reaches past the Moon. Relays other ships.' },
  { id: 'dish', name: 'Big ear dish', kind: 'side', slot: 'dish', n: 1, dry: 0.25, d: 'Radio that reaches every planet. Relays other ships.' },
  { id: 'wheels', name: 'Wheels', kind: 'side', slot: 'wheels', n: 4, dry: 0.14, d: 'Land on them, then drive with A and D.' }
].forEach(p => PARTS[p.id] = p);
PARTS.pod.gas = 0.6; PARTS.probe.gas = 0.5; PARTS.pod.seats = 3; PARTS.coach.seats = 6;
const VOLT = { pod: 150, probe: 60, coach: 300, lab: 80, cell: 900 }, DRAW = { pod: 0.03, coach: 0.05, probe: 0.02, lab: 0.05 };   // stored charge, and what each part uses a second
// price in millions
const cost = p => Math.max(0.1, p.c ?? (p.kind === 'command' ? 4 : 0) + p.dry * 0.28 + (p.F || 0) / 1100 + (p.fuel || 0) * 0.012);
const priceOf = design => design.reduce((s, d) => s + cost(PARTS[d.id]) + Object.entries(d.side || {}).reduce((q, [k, n]) => q + n * cost(PARTS[k === 'kettles' ? 'kettle' : k]), 0), 0);
// Parts the player designs. Size sets fuel; thrust and type set weight, as they do for real hardware.
const ETYPE = { lift: { name: 'Liftoff', isp: 311, sl: 283, twr: 125, minT: 0.4 }, vac: { name: 'Vacuum', isp: 352, sl: 125, twr: 105, minT: 0.4 }, land: { name: 'Lander', isp: 325, sl: 110, twr: 45, minT: 0.1 }, nuke: { name: 'Nuclear', isp: 900, sl: 300, twr: 9, minT: 0.3 } };
function makePart(q) {
  const r = clamp(+q.r || 1.85, 0.6, 5), h = clamp(+q.h || 3, 0.4, 40), o = { id: q.id, name: String(q.name || 'My part').slice(0, 24), custom: q, r, colour: /^#[0-9a-f]{6}$/i.test(q.colour) ? q.colour : '#f6f4ee' };
  if (q.type === 'engine') { const e = ETYPE[q.fuel] || ETYPE.lift, F = clamp(+q.F || 1000, 10, 90000), n = clamp(Math.round(+q.n || 1), 1, 30); Object.assign(o, { kind: 'engine', look: 'engine', n, F, isp: e.isp, sl: e.sl, minT: e.minT, dry: +(F / G0 / e.twr + 0.05).toFixed(2), h: clamp(1.1 + r * 1.5 / Math.sqrt(n), 0.9, 8), d: `${e.name} engine, ${n} nozzle${n > 1 ? 's' : ''}.` }); }
  else if (q.type === 'nose') Object.assign(o, { kind: 'nose', look: 'nose', h, dry: +(0.06 * r * h).toFixed(2), d: 'Nose cone.' });
  else if (q.type === 'frame') Object.assign(o, { kind: 'cargo', look: 'frame', h, dry: +(0.05 * r * h).toFixed(2), d: 'Structural section.' });
  else { const fuel = +(Math.PI * r * r * h * 0.97).toFixed(1); Object.assign(o, { kind: 'tank', look: 'tank', h, fuel, dry: +(fuel * 0.039 + 0.15).toFixed(2), d: `${fuel.toLocaleString('en-US')} t of propellant.` }); }
  return PARTS[o.id] = o;
}

// A design is a list of parts, top to bottom. Rings cut it into sections; section 0 is the lowest.
function assemble(design) {
  let y = design.reduce((s, p) => s + PARTS[p.id].h, 0), cur = null; const secs = [];
  const open = () => { cur = { items: [], dry: 0, my: 0, fuel: 0, fy: 0, F: 0, mdot: 0, mdsl: 0, fins: 0, legs: 0, kn: 0, kf: 0, ky: 0, kgone: false, lit: false, chutes: 0, shield: false, cargo: 0, command: 0, r: 0, minT: 0 }; secs.unshift(cur); };
  open();
  design.forEach((d, idx) => {
    const p = PARTS[d.id], yc = y - p.h / 2, side = d.side || {};
    if (p.kind === 'ring') open();          // the ring leaves with whatever is below it
    y -= p.h;
    cur.items.push({ id: d.id, idx, y: yc, h: p.h, r: p.r, side });
    const extra = Object.keys(side).reduce((q, k) => q + (k === 'kettles' ? 0 : side[k] * PARTS[k].dry), 0); cur.chutes += (side.packs || 0) / 2;
    cur.dry += p.dry + extra; cur.my += (p.dry + extra) * yc;
    if (p.fuel) { cur.fuel += p.fuel; cur.fy += p.fuel * yc; }
    if (p.F) { cur.minT = Math.max(cur.minT, p.minT); cur.F += p.F; cur.mdot += p.F / (p.isp * G0); cur.mdsl += p.F * p.sl / p.isp; }
    cur.fins += side.fins || 0; cur.legs += side.legs || 0; cur.wheels = (cur.wheels || 0) + (side.wheels || 0); cur.r = Math.max(cur.r, p.r);
    if (side.kettles) { cur.kn += side.kettles; cur.ky = yc; cur.kf = PARTS.kettle.fuel; }
    if (d.id === 'chute') cur.chutes++;
    if (d.id === 'shield') cur.shield = true;
    if (d.id === 'cargo') cur.cargo++;
    if (p.kind === 'command') cur.command++;
  });
  for (const s of secs) {
    s.my /= s.dry || 1; s.fy = s.fuel ? s.fy / s.fuel : s.my; s.cap = s.fuel;
    s.y0 = Math.min(...s.items.map(i => i.y - i.h / 2)); s.y1 = Math.max(...s.items.map(i => i.y + i.h / 2));
    if (s.kn) { s.ky = Math.max(s.ky, s.y0 + PARTS.kettle.h / 2 - 1.5); s.y0 = Math.min(s.y0, s.ky - PARTS.kettle.h / 2); }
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
const bottomOf = secs => secs[0].y0 - (secs[0].legs || secs[0].wheels ? 0.9 : 0);
const topOf = secs => secs[secs.length - 1].y1;

function stats(design) {
  const secs = assemble(design), k = PARTS.kettle, out = []; let total = 0;
  while (secs.length) {
    const s = secs[0], m0 = massOf(secs), kF = s.kn * k.F, kmd = s.kn * k.F / (k.isp * G0);
    let dv = 0, m = m0, fuel = s.fuel;
    const twr = (s.F + kF) / (m0 * G0), sea = (s.mdsl + s.kn * k.F * k.sl / k.isp) / (m0 * G0);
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
  if (!secs.some(s => s.command)) out.push('Needs a cabin or a Pigeon core to fly it.');
  if (!secs[0].F && !secs[0].kn) out.push('The bottom stage has no engine.');
  else if (st.stages[0].sea < 1.1) out.push('Too heavy to lift off. Add thrust or drop weight.');
  secs.forEach((s, i) => {
    if (s.F && !s.cap) out.push(`Stage ${secs.length - i} has an engine but no tank.`);
    const e = s.items.findIndex(p => PARTS[p.id].kind === 'engine');
    if (e >= 0 && e < s.items.length - 1) out.push('An engine is firing into the part below it. Add a Split ring.');
  });
  const K = kitOf(secs); if (K.probe && !K.crewed && !K.sun && !K.rtg) out.push(`No crew and no power source: its battery lasts ${Math.round(K.cap / K.use / 60)} minutes. Add Sunflower panels.`);
  const c = secs.findIndex(s => s.command); if (c > 0 && c < secs.length - 1 && !secs[secs.length - 1].command) out.push('The top stage has no cabin or core to fly it.');
  return out;
}
const fatal = design => problems(design).some(p => /^Needs|^The bottom|^Too heavy|^Add a part/.test(p));

// ---------- Flight ----------
const WARPS = [1, 2, 4, 10, 50, 200, 1000, 10000, 100000, 1000000];
const GOALS = [
  { id: 'hop', name: 'Off the pad', d: 'Climb past 1 km' },
  { id: 'edge', name: 'Edge of space', d: 'Cross the Kármán line, 100 km up' },
  { id: 'home', name: 'Return to sender', d: 'Go to space, then land safely' },
  { id: 'orbit', name: 'Round trip', d: 'Orbit Earth above 150 km' },
  { id: 'pipfly', name: 'Hello, Moon', d: 'Fly into the Moon’s pull' },
  { id: 'moonorb', name: 'Far side', d: 'Orbit the Moon' },
  { id: 'pipland', name: 'Moon parcel', d: 'Land a Parcel bay on the Moon' },
  { id: 'pipback', name: 'Signed for', d: 'Land on the Moon, then get home' },
  { id: 'saffly', name: 'Overseas', d: 'Reach Mars' },
  { id: 'safland', name: 'Final delivery', d: 'Land a Parcel bay on Mars' },
  { id: 'dock', name: 'Special handling', d: 'Dock two ships in orbit' },
  { id: 'walk', name: 'On foot', d: 'Walk on another world' },
  { id: 'jup', name: 'Long distance', d: 'Reach Jupiter' },
  { id: 'drive', name: 'Rural route', d: 'Drive 1 km on another world' },
  { id: 'mine', name: 'Local supply', d: 'Make fuel on another world' }
];
const SOLID = PARTS.kettle, SIGMA = 0.85 * 5.67e-8;

const strip = o => { const { others, events, input, rail, ...s } = o; return JSON.parse(JSON.stringify(s)); };
// Where an unattended ship is at time t. Ships are {id, name, s: saved flight}; the current orbit leg is cached.
function where(rec, t) {
  const s = rec.s; if (rec.lost) return null;
  if (s.landed) { const b = BODIES[s.body], u = s.site + (b.w || 0) * t, r = Math.hypot(s.x, s.y), x = Math.cos(u) * r, y = Math.sin(u) * r; return { body: s.body, x, y, vx: -(b.w || 0) * y, vy: (b.w || 0) * x, ang: u, landed: true }; }
  let L = rec.L; if (!L || t < L.t0 || L.s0 !== s.t) { L = leg(s.body, s.t, { x: s.x, y: s.y, vx: s.vx, vy: s.vy }); L.s0 = s.t; }
  for (let i = 0; i < 4000 && t > L.tEnd; i++) {
    const b = BODIES[L.body];
    if (L.type === 'floor' && (b.atm || L.k.pe < b.R + b.amp * 1.4)) { rec.lost = true; return null; }
    if (L.type === 'floor' || L.type === 'loop') {
      if (L.type === 'floor' || !b.kids.some(c => L.k.ap > c.a - c.soi && L.k.pe < c.a + c.soi)) { L.type = 'loop'; L.tEnd = Infinity; break; }
      const p = kepler(L.s, L.tEnd - L.t0, b.mu), n = leg(L.body, L.tEnd, p); n.s0 = s.t; L = n;
    } else { const n = leg(L.next, L.tEnd, cross(L)); n.s0 = s.t; L = n; }
  }
  if (rec.L !== L) Object.defineProperty(rec, 'L', { value: L, configurable: true, writable: true, enumerable: false });
  const p = kepler(L.s, t - L.t0, BODIES[L.body].mu); return { body: L.body, x: p.x, y: p.y, vx: p.vx, vy: p.vy, ang: s.ang, leg: L };
}

// What is on board: power, radio, wheels, seats
function kitOf(secs) {
  const n = {}; for (const s of secs) for (const i of s.items) { n[i.id] = (n[i.id] || 0) + 1; for (const k in i.side) n[k] = (n[k] || 0) + i.side[k]; }
  const sum = t => Object.keys(t).reduce((a, k) => a + (n[k] || 0) * t[k], 0);
  return { cap: sum(VOLT), use: sum(DRAW), sun: n.sails || 0, rtg: n.rtg || 0, probe: n.probe || 0, crewed: (n.pod || 0) + (n.coach || 0), seats: (n.pod || 0) * 3 + (n.coach || 0) * 6, drills: n.drill || 0, wheels: n.wheels || 0, lab: n.lab || 0, relay: !!(n.whip || n.dish), reach: n.dish ? 2e12 : n.whip ? 5e9 : 1e8 };
}
// Radio: is there a clear line home, straight or through one relay ship? Earth has stations all round.
const away = (body, x, y, t) => { const p = absPos(BODIES[body], t); return { x: p.x + x, y: p.y + y }; };
function clearLine(a, b, t, ids) { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy; for (const i of ids) { if (i === HOME) continue; const c = absPos(BODIES[i], t), k = ((c.x - a.x) * dx + (c.y - a.y) * dy) / l; if (k > 0 && k < 1 && Math.hypot(a.x + dx * k - c.x, a.y + dy * k - c.y) < BODIES[i].R * 0.995) return false; } return true; }
const around = i => { const b = BODIES[i], p = BODIES[b.parent]; return [...new Set([i, ...(b.kids || []).map(k => k.i), ...(p ? [p.i, ...p.kids.map(k => k.i)] : [])])]; };
function link(f) {
  if (f.body === HOME && f.alt < 1e8) return { ok: true, why: 'Linked' }; if (!f.free && f.pow < 1) return { ok: false, why: 'No power' };
  const t = f.t, k = f.kit, P = away(f.body, f.x, f.y, t), E = absPos(BODIES[HOME], t), D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), ears = f.ears || 1, near = around(f.body), far = D(P, E) > k.reach * ears; if (!far && clearLine(P, E, t, near)) return { ok: true, why: 'Linked' };
  for (const r of f.others) { const q = where(r, t), m = q && kitOf(r.s.secs); if (!m || !m.relay) continue; const Q = away(q.body, q.x, q.y, t), ids = [...near, ...around(q.body)]; if (D(P, Q) < Math.max(k.reach, m.reach) && D(Q, E) < m.reach * ears && clearLine(P, Q, t, ids) && clearLine(Q, E, t, ids)) return { ok: true, why: 'Via ' + r.name }; }
  return { ok: false, why: far ? 'Too far' : 'Blocked' };
}

class Flight {
  constructor(design, saved, t0 = 0) {
    this.events = [];                 // drained by the UI: {type, ...}
    this.input = { turn: 0 };
    this.rail = null; this.others = [];
    if (saved) { Object.assign(this, JSON.parse(JSON.stringify(saved))); this.warp = 0; this.gas ??= 0.6; this.gasCap ??= 0.6; this.data ??= []; this.crew ??= []; this.skill ??= {}; this.odo ??= 0; this.made ??= 0; this.roll ??= 0; if (this.pow === undefined) { this.free = true; this.pow = this.kit.cap; } return; }   // ships from before power existed never run flat
    this.design = JSON.parse(JSON.stringify(design));
    this.secs = assemble(this.design);
    const gas = this.design.reduce((s, d) => s + (PARTS[d.id].gas || 0), 0);
    Object.assign(this, { t: t0, gas, gasCap: gas, tgt: null, then: null, met: 0, body: HOME, x: 0, y: 1, vx: 0, vy: 0, ang: PAD, om: 0, thr: 1, lvl: 0, sas: 'hold', holdAng: PAD, warp: 0, landed: true, launched: false, count: null, site: PAD, chute: 0, reef: 0, temp: 290, heat: 0, q: 0, gf: 1, maxQ: 0, said: {}, dead: null, node: null, auto: null, autoStep: 0, maxAlt: 0, been: {}, got: [], acc: 0 });
    Object.assign(this, { pow: this.kit.cap, net: 0, flat: false, data: [], crew: [], skill: {}, odo: 0, roll: 0, made: 0, drilling: false });
    this.settle();
  }
  get kit() { const m = this.secs[this.secs.length - 1].mate, key = this.secs.length + ':' + this.secs[0].items.length + (m ? m.id : ''); if (!this._k || this._k.key !== key) Object.defineProperty(this, '_k', { value: Object.assign(kitOf(this.secs), { key }), configurable: true, writable: true, enumerable: false }); return this._k; }
  get sunlit() { const p = absPos(this.b, this.t), x = p.x + this.x, y = p.y + this.y, r = Math.hypot(x, y), d = -(this.x * x + this.y * y) / r; return this.body === 0 || d > 0 || this.r ** 2 - d * d > this.b.R ** 2; }
  // electricity, and the mill that lives off it
  power(dt) {
    const k = this.kit; if (this.free || !this.launched) { this.pow = k.cap; this.net = 0; return; }
    let sun = 0; if (k.sun) { const p = absPos(this.b, this.t), d = Math.max(3e10, Math.hypot(p.x + this.x, p.y + this.y)); sun = 0.25 * k.sun * (1.496e11 / d) ** 2 * (dt > 900 ? 0.55 : this.sunlit && (!this.inAir || this.landed) ? 1 : 0); }
    const dig = this.drilling && this.landed && k.drills > 0, gen = sun + 0.12 * k.rtg + (this.lvl > 0 ? 1 : 0), use = k.use + (dig ? 0.4 * k.drills : 0) + (Math.abs(this.roll) > 0.1 ? 0.3 : 0), run = Math.min(1, (this.pow + gen * dt) / (use * dt || 1));
    if (dig) { let n = 0.02 * k.drills * (1 + 0.2 * (this.skill.engineer || 0)) * run * dt; for (const s of this.secs) { const q = Math.min(n, s.cap - s.fuel); s.fuel += q; n -= q; this.made += q; } if (n > 1e-6) { this.drilling = false; this.events.push({ type: 'say', text: 'Tanks are full. The mill has stopped.' }); } if (this.made > 0.5 && this.body !== HOME) this.goal('mine'); }
    this.net = gen - use; this.pow = clamp(this.pow + this.net * dt, 0, k.cap);
    if (this.pow <= 0 && !this.flat) { this.flat = true; this.drilling = false; this.events.push({ type: 'say', text: k.crewed ? 'Batteries are flat. No radio until they charge.' : 'Batteries are flat. The core has gone to sleep.' }); } else if (this.flat && this.pow > k.cap * 0.03) { this.flat = false; this.sas = 'hold'; this.holdAng = this.ang; this.events.push({ type: 'say', text: 'Power is back.' }); }
  }
  get asleep() { return this.flat && !this.kit.crewed; }
  drive(h) {                           // roll along the ground: + turn is to the left
    const b = this.b, want = this.asleep || this.flat ? 0 : this.input.turn * 14; this.roll += clamp(want - this.roll, -5 * h, 5 * h); if (Math.abs(this.roll) < 0.02 && !want) { this.roll = 0; return; }
    const d = this.roll * h, n = this.site + d / b.R, at = a => groundAt(b, Math.cos(a), Math.sin(a)); if (b.sea && rawHeight(b, Math.cos(n), Math.sin(n), 0) < 0 || Math.abs(at(n) - at(this.site)) > Math.abs(d) * 0.8 + 0.01) { this.roll = 0; return; }
    this.site = n; this.odo += d; if (this.body !== HOME && Math.abs(this.odo) > 1000) this.goal('drive');
  }
  save() { const o = {}; for (const k in this) if (!['events', 'input', 'rail', 'others'].includes(k)) o[k] = this[k]; return JSON.parse(JSON.stringify(o)); }
  get b() { return BODIES[this.body]; }
  get spin() { return (this.b.w || 0) * this.t; }           // how far this world has turned
  get r() { return Math.hypot(this.x, this.y); }
  get alt() { return this.r - this.b.R; }
  ground(x = this.x, y = this.y) { const a = -this.spin, c = Math.cos(a), s = Math.sin(a); return groundAt(this.b, x * c - y * s, x * s + y * c); }
  get agl() { return this.r - this.b.R - this.ground() - (comOf(this.secs) - bottomOf(this.secs)); }
  get up() { return Math.atan2(this.y, this.x); }
  get speed() { return Math.hypot(this.vx, this.vy); }
  // velocity against the turning ground and air
  get air() { const w = this.b.w || 0, x = this.vx + w * this.y, y = this.vy - w * this.x; return { x, y, v: Math.hypot(x, y) }; }
  get low() { return this.landed || (this.b.atm ? this.alt < 70e3 : this.agl < 15e3); }
  get vert() { return (this.x * this.vx + this.y * this.vy) / this.r; }
  get mass() { return massOf(this.secs); }
  get orb() { return orbit(this, this.b.mu); }
  get inAir() { return this.b.atm > 0 && this.alt < this.b.atm; }
  rho(alt = this.alt) { return airAt(this.b, alt); }
  get mach() { return this.inAir && this.alt < 90e3 ? this.air.v / soundAt(this.b, this.alt) : 0; }
  goal(id) { if (!this.got.includes(id)) { this.got.push(id); this.events.push({ type: 'goal', id }); } }
  say(id, text) { if (!this.said[id]) { this.said[id] = 1; this.events.push({ type: 'call', text }); } }

  // Pump-fed engines cannot idle: below their minimum they are simply off.
  get minThr() { return this.secs[0].minT || 0; }
  engineForce(thr = this.lvl) {        // kN right now
    const s = this.secs[0], p = clamp(this.rho() / 1.225, 0, 1); let F = 0;
    if (s.lit && s.fuel > 0) F += thr * (s.F + (s.mdsl - s.F) * p);
    if (s.klit && s.kn && !s.kgone && s.kf > 0) F += s.kn * SOLID.F * (1 + (SOLID.sl / SOLID.isp - 1) * p);
    return F;
  }
  get solids() { const s = this.secs[0]; return !!s.klit && s.kn > 0 && !s.kgone && s.kf > 0; }
  get thrusting() { const s = this.secs[0]; return (s.lit && (this.thr > 0 || this.lvl > 0) && s.fuel > 0 && s.F > 0) || this.solids; }
  // ----- docking thrusters, other ships -----
  get puffing() { return this.gas > 0 && !!(this.input.tx || this.input.ty); }
  puff(dt) {                           // tx: ahead, ty: to the left; returns acceleration
    if (!this.puffing || this.landed) return [0, 0];
    const F = 5, x = clamp(this.input.tx || 0, -1, 1), y = clamp(this.input.ty || 0, -1, 1), c = Math.cos(this.ang), s = Math.sin(this.ang), a = F / this.mass;
    this.gas = Math.max(0, this.gas - F * (Math.abs(x) + Math.abs(y)) / (230 * G0) * dt); return [(c * x - s * y) * a, (s * x + c * y) * a];
  }
  get target() { return this.others.find(o => o.id === this.tgt) || null; }
  relative(rec = this.target) {        // target's nose seen from our nose
    const q = rec && where(rec, this.t); if (!q || q.body !== this.body) return null;
    const m = topOf(this.secs) - comOf(this.secs), n = topOf(rec.s.secs) - comOf(rec.s.secs), c = Math.cos(this.ang), s = Math.sin(this.ang), k = Math.cos(q.ang), l = Math.sin(q.ang);
    const x = q.x + k * n - this.x - c * m, y = q.y + l * n - this.y - s * m, vx = q.vx - this.vx, vy = q.vy - this.vy;
    return { x, y, vx, vy, v: Math.hypot(vx, vy), d: Math.hypot(x, y), q, off: Math.abs(wrap(this.ang - q.ang - Math.PI)) };
  }
  hasPort(secs) { const t = secs[secs.length - 1]; return !t.mate && t.items[0].id === 'port'; }
  nearby(dt) {
    const rec = this.target; if (!rec || this.landed) return; const q = this.relative(rec); if (!q || q.q.landed || q.d > 3000) return;
    const e = wrap(Math.atan2(-q.y, -q.x) - rec.s.ang); rec.s.ang = wrap(rec.s.ang + clamp(e, -0.05 * dt, 0.05 * dt));   // it turns to face you
    if (q.d < 1.3 && q.off < 0.3 && q.v < 1.2 && this.hasPort(this.secs) && this.hasPort(rec.s.secs) && !(this.noDock > this.t)) this.dock(rec, q);
    else if (q.d < 1.3 && q.v > 6) this.crash(`Hit ${rec.name} at ${q.v.toFixed(0)} m/s. Dock slower than 1 m/s.`);
  }
  dock(rec, q) {
    const ms = rec.s.secs, top = topOf(ms), mine = topOf(this.secs), c0 = comOf(this.secs), m1 = this.mass, m2 = massOf(ms), z = v => mine + top - v;
    const sum = f => ms.reduce((a, s) => a + f(s), 0), dry = sum(s => s.dry + kMass(s)), fuel = sum(s => s.fuel);
    this.pow += rec.s.pow || 0; this.data.push(...(rec.s.data || [])); rec.s.data = []; this.crew.push(...(rec.s.crew || []));
    this.secs.push({ items: ms.flatMap(s => s.items.map(i => ({ ...i, y: z(i.y), flip: true, idx: -1 }))), dry, my: z(sum(s => s.dry * s.my + kMass(s) * s.ky) / dry), fuel, fy: z(fuel ? sum(s => s.fuel * s.fy) / fuel : comOf(ms)), cap: sum(s => s.cap), F: 0, mdot: 0, mdsl: 0, minT: 0, fins: 0, legs: 0, kn: 0, kf: 0, ky: 0, kgone: false, lit: false, chutes: 0, shield: false, cargo: sum(s => s.cargo), command: 1, r: Math.max(...ms.map(s => s.r)), y0: mine, y1: mine + top - ms[0].y0, mate: { id: rec.id, name: rec.name, s: strip(rec.s) } });
    this.vx += q.vx * m2 / (m1 + m2); this.vy += q.vy * m2 / (m1 + m2); const d = comOf(this.secs) - c0; this.x += Math.cos(this.ang) * d; this.y += Math.sin(this.ang) * d;
    this.others = this.others.filter(o => o !== rec); this.tgt = null; this.rail = null; this.om = 0; this.thr = this.lvl = 0; this.input.tx = this.input.ty = 0; this.sas = 'hold'; this.holdAng = this.ang; this.auto = null; this.then = null;
    this.events.push({ type: 'dock', id: rec.id, name: rec.name }); this.goal('dock');
  }
  get mated() { const s = this.secs[this.secs.length - 1]; return s.mate ? s : null; }
  undock() {
    const s = this.mated; if (!s || this.landed) return null;
    const c0 = comOf(this.secs), c = Math.cos(this.ang), k = Math.sin(this.ang), rec = { id: s.mate.id, name: s.mate.name, s: s.mate.s }, share = s.cap ? s.fuel / s.cap : 0; this.secs.pop();
    for (const q of rec.s.secs) q.fuel = q.cap * share;
    this.pow = Math.min(this.pow, this.kit.cap); this.crew = this.crew.filter(q => !(rec.s.crew || []).includes(q)); const at = topOf(this.secs) + topOf(rec.s.secs) - comOf(rec.s.secs) - c0, d = comOf(this.secs) - c0;
    Object.assign(rec.s, { body: this.body, t: this.t, x: this.x + c * at, y: this.y + k * at, vx: this.vx + c * 0.25, vy: this.vy + k * 0.25, ang: wrap(this.ang + Math.PI), landed: false, launched: true });
    this.x += c * d; this.y += k * d; this.vx -= c * 0.25; this.vy -= k * 0.25; this.rail = null; this.others.push(rec); this.tgt = rec.id; this.noDock = this.t + 40;
    this.events.push({ type: 'undock', rec }); return rec;
  }
  pump(dir, dt) {                      // move propellant between docked ships
    const a = this.mated, b = this.secs.find(s => s.cap && !s.mate); if (!a || !b) return 0;
    const [from, to] = dir > 0 ? [a, b] : [b, a], n = Math.min(from.fuel, to.cap - to.fuel, 3 * dt); from.fuel -= n; to.fuel += n; return n;
  }

  spool(dt) {
    const s = this.secs[0], want = s.lit && s.fuel > 0 && s.F && this.thr > 0 ? Math.max(this.thr, s.minT) : 0;
    this.lvl = want === 0 ? 0 : clamp(this.lvl + clamp(want - this.lvl, -0.9 * dt, 0.7 * dt), 0, 1);
  }
  burn(dt) {
    const s = this.secs[0];
    if (s.lit && s.fuel > 0 && this.lvl > 0 && s.F) { s.fuel = Math.max(0, s.fuel - s.mdot * this.lvl * dt); if (!s.fuel) { this.lvl = 0; this.events.push({ type: 'dry' }); } }
    if (this.solids) { s.kf = Math.max(0, s.kf - SOLID.F / (SOLID.isp * G0) * dt); if (!s.kf) this.events.push({ type: 'kdry' }); }
  }
  nextAction() {
    const s = this.secs[0];
    if (!this.launched) return this.count === null ? 'Start countdown' : 'Hold countdown';
    if (!s.lit && (s.F || s.kn)) return 'Ignite';
    if (s.kn && !s.kgone) return 'Drop boosters';
    if (this.secs.length > 1 && !this.secs[1].mate) return this.secs[0].F || this.secs[0].kn || !this.secs[0].shield ? 'Separate' : 'Drop heat shield';
    if (s.chutes && !this.chute) return 'Open canopy';
    return null;
  }
  stage() {
    if (this.dead) return;
    const a = this.nextAction(), s = this.secs[0]; if (!a) return;
    this.rail = null;
    if (a === 'Start countdown') { this.count = 10; this.warp = 0; this.thr = 1; }
    else if (a === 'Hold countdown') { this.count = null; s.lit = false; this.lvl = 0; }
    else if (a === 'Ignite') { s.lit = s.klit = true; this.warp = 0; this.lvl = 0; }
    else if (a === 'Open canopy') return this.openChute();
    else {
      const c0 = comOf(this.secs), y = a === 'Drop boosters' ? s.ky : s.my;
      if (a !== 'Drop boosters') {
        const old = this.secs.shift(); this.lvl = 0;
        this.events.push({ type: 'debris', sec: old, com: c0, y });
        if (this.secs[0].F || this.secs[0].kn) this.secs[0].lit = this.secs[0].klit = true;
      } else { s.kgone = true; this.events.push({ type: 'debris', kettles: s.kn, com: c0, y }); s.y0 = Math.min(...s.items.map(i => i.y - i.h / 2)); }
      const d = comOf(this.secs) - c0; this.x += Math.cos(this.ang) * d; this.y += Math.sin(this.ang) * d;
      if (this.landed) this.settle();
      this.warp = Math.min(this.warp, 2);
    }
    this.events.push({ type: 'stage', a });
  }
  openChute() { if (this.secs.some(s => s.chutes) && !this.chute) { this.chute = 1; this.events.push({ type: 'chute' }); return true; } return false; }
  settle(mark) {                       // stand on the ground and turn with it
    if (mark) this.site = this.up - this.spin;
    const u = this.site + this.spin, c = Math.cos(u), s = Math.sin(u), r = this.b.R + groundAt(this.b, Math.cos(this.site), Math.sin(this.site)) + comOf(this.secs) - bottomOf(this.secs), w = this.b.w || 0;
    this.x = c * r; this.y = s * r; this.vx = -w * this.y; this.vy = w * this.x; this.om = 0; this.ang = this.holdAng = wrap(u); this.gf = 1; this.q = 0;
  }
  crash(why) {
    if (this.dead) return;
    this.dead = why; this.warp = 0; this.thr = this.lvl = 0; this.auto = null; this.events.push({ type: 'boom', why });
  }

  // ----- attitude -----
  heading() {
    const w = this.low ? this.air : { x: this.vx, y: this.vy, v: this.speed }, v = Math.atan2(w.y, w.x);
    switch (this.sas) {
      case 'pro': return w.v > 1 ? v : this.up;
      case 'retro': return w.v > 1 ? v + Math.PI : this.up;
      case 'up': return this.up;
      case 'tgt': case 'stop': { const q = this.relative(); return !q ? this.holdAng : this.sas === 'tgt' ? Math.atan2(q.y, q.x) : q.v > 0.2 ? Math.atan2(q.vy, q.vx) : this.holdAng; }
      case 'node': return this.node ? Math.atan2(this.node.by, this.node.bx) : this.holdAng;
      default: return this.holdAng;
    }
  }
  turnPower() {                        // engines swivel about 5°; otherwise small thrusters
    const L = topOf(this.secs) - this.secs[0].y0, m = this.mass, I = m * (L * L / 12 + 1.5);
    return clamp(0.087 * this.engineForce() * L / 2 / I, m < 60 ? 0.07 : 0.012, 0.35) * (1 + 0.06 * (this.skill.pilot || 0));
  }
  rotate(dt) {
    const A = this.turnPower(), turn = this.input.turn, top = this.mass < 60 ? 0.3 : 0.1; let want = 0, active = true;
    if (turn) { want = turn * top; this.holdAng = this.ang; if (this.sas !== 'off') this.sas = 'hold'; if (this.auto) this.setAuto(null); this.braking = true; }
    else if (this.sas === 'off') active = false;
    else if (this.sas === 'hold' && this.braking && Math.abs(this.om) > 0.004) this.holdAng = this.ang;
    else { this.braking = false; const e = wrap(this.heading() - this.ang); want = Math.sign(e) * Math.min(Math.sqrt(2 * A * Math.abs(e)) * 0.6, top, Math.abs(e) * 1.2); }
    if (active) this.om += clamp(want - this.om, -A * dt, A * dt);
    const rho = this.rho();
    if (rho > 0) {
      const w = this.air; if (w.v > 5) {
        const s = this.secs, q = 0.0005 * rho * w.v ** 2, aoa = wrap(Math.atan2(w.y, w.x) - this.ang), blunt = s[0].shield && !s[0].F;
        const c = blunt ? -0.6 : s.some(z => z.fins) ? 0.35 : -0.06;
        this.om += clamp(2.4 * q * Math.max(...s.map(z => z.r)) * c * Math.sin(aoa) / this.mass, -1.2, 1.2) * dt;
        if ((blunt && q > 0.05) || this.chute === 2) this.om *= Math.exp(-1.5 * dt);
      }
    }
    this.ang = wrap(this.ang + this.om * dt);
  }

  // ----- motion -----
  canRail() {
    if (this.landed || this.thrusting || this.puffing) return false;
    const f = this.b.floor, r = this.r; return r > f + 5 || (r > f && this.vert > 0);
  }
  maxWarp() {
    if (this.dead || this.count !== null) return 0;
    if (this.landed) return !this.thrusting ? WARPS.length - 1 : 0;
    return this.canRail() ? WARPS.length - 1 : 2;
  }
  setWarp(i) { this.warp = clamp(i, 0, this.maxWarp()); }
  enter(L) {
    const s = cross(L); Object.assign(this, s); this.body = L.next; this.been['V' + L.next] = true; this.rail = null;
    this.events.push({ type: 'soi', body: L.next }); this.warp = Math.min(this.warp, 5);
    if (this.b.id === 'moon') this.goal('pipfly'); if (this.b.id === 'mars') this.goal('saffly'); if (this.b.id === 'jupiter') this.goal('jup');
  }
  railStep(left) {
    const L = this.rail || (this.rail = leg(this.body, this.t, { x: this.x, y: this.y, vx: this.vx, vy: this.vy }));
    let t = this.t + left, end = t >= L.tEnd; if (end) t = L.tEnd;
    const p = kepler(L.s, t - L.t0, this.b.mu), used = t - this.t;
    this.x = p.x; this.y = p.y; this.vx = p.vx; this.vy = p.vy; this.t = t; this.met += used; this.acc = this.gf = this.q = 0; this.lvl = 0;
    if (this.warp <= 2) { this.rotate(used); this.nearby(used); if (!this.rail) return used; }
    else { this.om = 0; if (this.sas !== 'off') this.ang = wrap(this.heading()); }
    if (end) {
      if (L.type === 'exit' || L.type === 'enter') this.enter(L);
      else { this.rail = null; if (L.type === 'floor') { this.warp = 0; this.phys(0.02); this.events.push({ type: 'floor' }); } }
    }
    this.temp += (290 - this.temp) * (1 - Math.exp(-used / 60)); this.heat = Math.max(0, (this.temp - 290) / 1060);
    return used;
  }
  phys(dt) {
    this.rail = null;
    const b = this.b, s = this.secs[0], m = this.mass;
    if (this.chute === 1 && this.vert < 0 && this.alt < 9e3 && this.rho() > 0.004 && this.air.v < (b.rho0 < 0.1 ? 480 : 260)) { this.chute = 2; this.reef = 0; this.events.push({ type: 'open' }); }
    if (this.chute === 2) this.reef = Math.min(this.agl < 3000 ? 1 : 0.06, this.reef + dt * 0.12);
    this.rotate(dt); this.spool(dt);
    const F = this.engineForce(), a = F / m, [jx, jy] = this.puff(dt), ax = a * Math.cos(this.ang) + jx, ay = a * Math.sin(this.ang) + jy; this.acc = a; this.burn(dt);
    const g = () => { const r = Math.hypot(this.x, this.y), q = -b.mu / (r * r * r); return [q * this.x, q * this.y]; };
    let [gx, gy] = g(); this.vx += (gx + ax) * dt / 2; this.vy += (gy + ay) * dt / 2;
    const rho = this.rho(), w = this.air, v = w.v; let dx = 0, dy = 0;
    if (rho > 0 && v > 0.01) {
      const L = topOf(this.secs) - s.y0, R = Math.max(...this.secs.map(z => z.r)), aoa = wrap(Math.atan2(w.y, w.x) - this.ang), M = v / soundAt(b, this.alt);
      // drag climbs sharply through the speed of sound, then eases off
      const cd = (0.28 + 0.34 * Math.exp(-(((M - 1.15) / 0.35) ** 2)) + (M > 1.15 ? 0.1 : 0)) * (PARTS[this.secs[this.secs.length - 1].items[0].id].kind === 'nose' ? 1 : 1.7);
      let cda = Math.PI * R * R * (Math.cos(aoa) > 0 ? cd : 1.35) + L * R * 2.2 * Math.sin(aoa) ** 2 + (s.kn && !s.kgone ? s.kn * Math.PI * SOLID.r ** 2 * cd : 0);
      if (this.chute === 2) { cda += this.secs.reduce((q, z) => q + z.chutes, 0) * 2600 * this.reef; const e = wrap(Math.atan2(-w.y, -w.x) - this.ang); this.om += (e * 2 - this.om * 2) * dt; }
      const f = 1 / (1 + 0.0005 * rho * cda * v / m * dt), q = 0.0005 * rho * v * v; dx = w.x * (f - 1); dy = w.y * (f - 1); this.vx += dx; this.vy += dy; this.q = q;
      if (q > this.maxQ) this.maxQ = q; else if (q < this.maxQ * 0.97 && this.maxQ > 10 && this.vert > 0) this.say('maxq', 'Max Q');
      if (M > 1 && this.vert > 0) this.say('mach', 'Supersonic');
      if (q * Math.abs(Math.sin(aoa)) > 7 && L > 14) return this.crash('The rocket turned too far sideways to the airflow and broke apart. Keep the nose close to the direction of travel while the air is thick.');
      const hs = 1.83e-4 * Math.sqrt(rho / R) * v ** 3, eq = Math.pow(hs / SIGMA + 290 ** 4, 0.25); this.temp += (eq - this.temp) * (1 - Math.exp(-dt / 5));   // Sutton-Graves heating, radiating skin
      this.heat = Math.max(0, (this.temp - 290) / ((s.shield && Math.cos(aoa) < -0.5 ? 3300 : 1350) - 290));
      if (this.heat > 1) return this.crash(`Burned up at ${Math.round(this.temp - 273)} °C. Fly the capsule alone, Cinder plate first.`);
    } else { this.q = 0; this.temp += (290 - this.temp) * (1 - Math.exp(-dt / 60)); this.heat = Math.max(0, (this.temp - 290) / 1060); }
    const felt = Math.hypot(ax + dx / dt, ay + dy / dt) / G0; this.gf += (felt - this.gf) * Math.min(1, dt * 6);
    if (this.gf > 25) return this.crash(`Crushed at ${this.gf.toFixed(0)} g. Come in at a shallower angle.`);
    this.x += this.vx * dt; this.y += this.vy * dt;
    [gx, gy] = g(); this.vx += (gx + ax) * dt / 2; this.vy += (gy + ay) * dt / 2;
    if (this.node && (F > 0 || jx || jy)) {
      const n = this.node; n.bx -= ax * dt; n.by -= ay * dt; n.used += Math.hypot(ax, ay) * dt;
      const left = Math.hypot(n.bx, n.by);
      if (left < Math.max(0.06, a * dt) || (n.used > n.dv * 0.6 && n.bx * n.ux + n.by * n.uy < 0)) { this.thr = this.lvl = 0; this.node = null; if (this.sas === 'node') { this.sas = 'hold'; this.holdAng = this.ang; } this.events.push({ type: 'nodedone' }); }
    }
    this.t += dt; this.met += dt;
    if (b.gas && this.alt < 0) return this.crash(`Crushed deep inside ${b.name}. There is no ground to land on.`);
    this.nearby(dt); if (b.amp) this.contact(); if (this.dead || this.landed) return;
    const s0 = () => ({ x: this.x, y: this.y, vx: this.vx, vy: this.vy });
    if (this.r > b.soi * 1.01) this.enter({ type: 'exit', body: this.body, next: b.parent, t0: this.t, tEnd: this.t, s: s0() });
    else for (const c of b.kids) { const q = relPos(c, this.t); if (Math.hypot(this.x - q.x, this.y - q.y) < c.soi) { this.enter({ type: 'enter', body: this.body, next: c.i, t0: this.t, tEnd: this.t, s: s0() }); break; } }
  }
  contact() {
    if (this.vert >= 0 || this.r > this.b.R + this.b.amp * 1.4 + 300) return;
    const c = comOf(this.secs), ca = Math.cos(this.ang), sa = Math.sin(this.ang), lo = bottomOf(this.secs) - c, hi = topOf(this.secs) - c, w = this.secs[0].r;
    let hit = false;
    for (const [l, s] of [[lo, w], [lo, -w], [hi, 0]]) {
      const x = this.x + ca * l - sa * s, y = this.y + sa * l + ca * s;
      if (Math.hypot(x, y) < this.b.R + this.ground(x, y)) { hit = true; break; }
    }
    if (!hit) return;
    const v = this.air.v, tol = this.secs[0].legs ? 8 : 11, tilt = Math.abs(wrap(this.ang - this.up)), n = this.b.id === 'moon' ? 'the Moon' : this.b.name;
    if (v > tol) return this.crash(`Hit ${n} at ${v.toFixed(0)} m/s. Limit is ${tol} m/s.`);
    if (tilt > 0.6) return this.crash('Tipped over on touchdown. Land with the engine pointing down.');
    this.settle(true); this.landed = true; this.thr = this.lvl = 0; this.warp = 0; this.node = null; if (this.auto) this.setAuto(null);
    this.sas = 'hold'; this.been['L' + this.body] = true;
    this.events.push({ type: 'land', body: this.body, wet: this.b.sea && rawHeight(this.b, Math.cos(this.site), Math.sin(this.site), 0) < 0, v });
    const cargo = this.secs.some(s => s.cargo), id = this.b.id;
    if (this.body === HOME && this.maxAlt > 100e3) this.goal('home');
    if (this.body === HOME && this.been.L2) this.goal('pipback');
    if (cargo && id === 'moon') this.goal('pipland');
    if (cargo && id === 'mars') this.goal('safland');
  }
  countdown(dt) {                      // clamps hold the rocket until thrust is confirmed
    const a = this.count, n = this.count = a - dt, s = this.secs[0];
    if (Math.ceil(a) !== Math.ceil(n) && n > 0) this.events.push({ type: 'count', n: Math.ceil(n) });
    if (n < 3 && s.F && !s.lit) { s.lit = true; this.events.push({ type: 'call', text: 'Ignition' }); }
    if (n > 0) return;
    this.count = null; s.lit = s.klit = true;
    if (this.engineForce() < this.mass * G0 * 1.03) { s.lit = s.klit = false; this.lvl = 0; this.auto = null; this.events.push({ type: 'abort' }); return; }
    this.launched = true; this.met = 0; this.landed = false; const c = Math.cos(this.up), k = Math.sin(this.up); this.vx += c * 0.02; this.vy += k * 0.02;
    this.events.push({ type: 'liftoff' }); this.say('lift', 'Liftoff');
  }
  advance(dt) {
    if (this.dead) return; const began = this.t;
    if (this.asleep) { if (this.auto) this.setAuto(null); this.input.turn = this.input.tx = this.input.ty = 0; this.thr = 0; this.sas = 'off'; }
    if (this.auto) this.pilot(dt);
    const rolls = this.landed && this.launched && this.kit.wheels > 0; if (rolls && (this.input.turn || this.roll)) this.warp = 0;
    if (this.warp > this.maxWarp()) this.warp = this.maxWarp();
    let left = dt * WARPS[this.warp], guard = 0;
    while (left > 1e-9 && !this.dead && guard++ < 400) {
      if (this.landed) {
        const h = this.thrusting || this.count !== null ? Math.min(left, 0.02) : rolls && (this.input.turn || this.roll) ? Math.min(left, 0.1) : left; if (rolls) this.drive(h); this.t += h; left -= h; this.spool(h); if (this.thrusting) this.burn(h);
        if (this.launched) this.met += h; this.temp = 290; this.heat = 0; this.settle();
        if (this.count !== null) { this.countdown(h); continue; }
        if (this.launched && this.engineForce() / this.mass > this.b.mu / this.r ** 2 * 1.02) { this.landed = false; const u = this.up; this.vx += Math.cos(u) * 0.05; this.vy += Math.sin(u) * 0.05; this.events.push({ type: 'liftoff' }); }
      } else if (this.canRail()) { left -= this.railStep(left); if (this.warp > this.maxWarp() || this.warp === 0) left = Math.min(left, 0.1); }
      else { const h = Math.min(left, 0.02); this.phys(h); left -= h; if (this.warp > 2) { this.warp = 0; break; } }
    }
    if (this.t > began) this.power(this.t - began);
    const id = this.b.id; if (this.landed || this.dead) return;
    if (this.body === HOME) {
      const alt = this.alt; this.maxAlt = Math.max(this.maxAlt, alt); if (alt > 1000) this.goal('hop');
      if (alt > 100e3) { this.goal('edge'); this.say('karman', 'Crossing one hundred kilometers. Welcome to space'); }
    }
    if ((id === 'moon' || id === 'earth') && this.canRail()) { const o = this.orb; if (o.pe > this.b.floor && o.ap < this.b.soi) this.goal(id === 'moon' ? 'moonorb' : 'orbit'); }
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
  setAuto(mode) { this.auto = mode; this.autoStep = 0; if (mode !== 'node') this.then = null; this.input.tx = this.input.ty = 0; this.autoN = this.secs.length; if (mode === null) this.events.push({ type: 'autooff' }); else this.rail = null; }
  autoStage() {
    const s = this.secs[0];
    if (!s.lit && (s.F || s.kn)) return this.stage();
    if (s.kn && !s.kgone && s.kf <= 0) return this.stage();
    if (s.lit && s.F && s.fuel <= 0 && this.secs.length > 1 && this.secs[1].F) return this.stage();
  }
  steer(sinp, dir) { const p = Math.asin(clamp(sinp, -1, 1)); this.sas = 'hold'; this.braking = false; this.holdAng = this.up + dir * (Math.PI / 2 - p); }
  pilot(dt) {
    const b = this.b, u = this.up, m = this.mass, g = b.mu / this.r ** 2, full = this.engineForce(1) / m, s = this.secs[0], vs = this.vert;
    const h = (this.x * this.vy - this.y * this.vx) / this.r;         // sideways speed, + is anticlockwise
    if (this.auto === 'ascend') {
      if (!this.launched) { if (this.count === null) this.stage(); return; }
      this.autoStage(); this.setWarp(Math.min(this.warp, 2));
      const goal = b.R + b.park, hv = -h, w = this.air, alt = this.alt;
      if (this.autoStep === 0) {                     // climb: tip over gently and follow the airflow
        const rel = this.landed ? 0 : this.agl, thick = b.atm && (alt < 62e3 || alt < 130e3 && this.secs.length === this.autoN); this.thr = 1;
        if (!thick && (b.atm || rel > 120)) { this.autoStep = 1; return; }
        const k = clamp((rel - 250) / 62e3, 0, 1); let a = u - 1.3 * Math.pow(k, 0.54);
        if (this.q > 2) { const v = Math.atan2(w.y, w.x); a = v + clamp(wrap(a - v), -clamp(2.2 / this.q, 0.04, 0.3), clamp(2.2 / this.q, 0.04, 0.3)); }
        this.sas = 'hold'; this.braking = false; this.holdAng = a;
        if (this.q > 28 && !this.solids) this.thr = 0.72;
      } else {                                       // steer to arrive level, at orbital speed, at the parking height
        const vt = Math.sqrt(b.mu * Math.max(0, 2 / this.r - 1 / goal)), need = Math.max(1, vt - this.speed), easy = Math.min(1, 3.8 * G0 / Math.max(full, 0.1)), a = Math.max(full * easy, 0.1), ve = s.F ? s.F / s.mdot : 3000;
        const tgo = Math.max(6, m * (1 - Math.exp(-Math.hypot(need, vs) / ve)) / ((s.mdot || 1) * easy)), eff = g - hv * hv / this.r;
        this.thr = 1; if (tgo > 7) this.steer((6 * (goal - this.r) / tgo ** 2 - 4 * vs / tgo + eff) / a, -1);
        if (this.speed >= vt) {
          this.thr = this.lvl = 0; this.events.push({ type: 'call', text: 'Engine cutoff. We are in orbit' }); const o = this.orb;
          if (o.pe > b.floor + 5e3) { this.auto = null; this.sas = 'pro'; this.events.push({ type: 'autodone' }); return; }
          const at = kepler(this.path(1)[0].s, o.toAp, b.mu); this.planNode(this.t + o.toAp, Math.sqrt(b.mu / o.ap) - Math.hypot(at.vx, at.vy), 0); this.auto = 'node'; return;
        }
      }
      if (full * this.thr > 3.8 * G0) this.thr = clamp(3.8 * G0 / full, s.minT, 1);      // easy on the crew
    } else if (this.auto === 'node') {
      const n = this.node; if (!n) { if (this.then) { this.auto = 'meet'; this.autoStep = this.then; this.then = null; return; } this.auto = null; this.events.push({ type: 'autodone' }); return; }
      this.autoStage(); this.sas = 'node';
      const left = Math.hypot(n.bx, n.by), bt = this.burnTime(left), wait = n.t - this.t - Math.min(bt, 900) / 2, e = Math.abs(wrap(this.heading() - this.ang));
      if (wait > 0 && n.used === 0) {
        this.thr = 0; let w = 0; if (e < 0.05 || this.warp > 2) for (let i = WARPS.length - 1; i > 0; i--) if (wait - 12 > WARPS[i] * 0.6) { w = i; break; }
        this.setWarp(w);
      } else { this.setWarp(Math.min(this.warp, left > 300 ? 2 : 0)); this.thr = e < 0.12 ? clamp(left / Math.max(full, 0.01) / 1.5, 0.02, 1) : 0; if (!s.F) this.setAuto(null); }
    } else if (this.auto === 'meet') this.pilotMeet(m, full);
    else if (this.auto === 'land') this.pilotLand(b, u, m, g, full, vs, h);
  }
  // closest approach to the target over a span, for the path starting at state p
  approach(p, t0, span, rec, N = 160) {
    const mu = this.b.mu, D = t => { const a = kepler(p, t - t0, mu), q = where(rec, t); return q ? Math.hypot(a.x - q.x, a.y - q.y) : 1e15; }; let b = 1e18, tb = t0;
    for (let i = 0; i <= N; i++) { const t = t0 + span * i / N, d = D(t); if (d < b) { b = d; tb = t; } }
    let a = Math.max(t0, tb - span / N), e = tb + span / N; for (let i = 0; i < 40; i++) { const m = a + (e - a) * 0.382, n = a + (e - a) * 0.618; if (D(m) < D(n)) e = n; else a = m; }
    return { t: a, d: D(a) };
  }
  meetTune(at, pro, rad, span, h0) {   // nudge a burn until it passes close to the target
    const rec = this.target, cost = (t, p, r) => { const n = this.planNode(t, p, r); return n ? this.approach({ x: n.x, y: n.y, vx: n.vx + n.ux * n.dv, vy: n.vy + n.uy * n.dv }, n.t, span, rec, 60).d : 1e18; };
    let c = cost(at, pro, rad), T = this.orb.T;
    for (let h = h0; h > 0.01; h /= 2) for (let go = true, k = 0; go && k < 12; k++) { go = false; for (const [a, b, d] of [[h, 0, 0], [-h, 0, 0], [0, h, 0], [0, -h, 0], [0, 0, h * T / 4000], [0, 0, -h * T / 4000]]) { const n = at + d < this.t + 30 ? 1e18 : cost(at + d, pro + a, rad + b); if (n < c - 0.5) { c = n; at += d; pro += a; rad += b; go = true; } } }
    this.planNode(at, pro, rad); return c;
  }
  pilotMeet(m, full) {
    const rec = this.target, q = rec && where(rec, this.t), no = why => { this.setAuto(null); this.node = null; this.events.push({ type: 'say', text: why }); };
    if (!q || q.landed || q.body !== this.body) return no('Your target must be in orbit around the same world.');
    const mu = this.b.mu, o = this.orb, to = orbit(q, mu), dx = q.x - this.x, dy = q.y - this.y, dist = Math.hypot(dx, dy), rvx = q.vx - this.vx, rvy = q.vy - this.vy, rv = Math.hypot(rvx, rvy), full1 = Math.max(full, 0.1);
    this.input.tx = this.input.ty = 0;
    if (this.autoStep === 0) {
      if (o.pe < this.b.floor || to.pe < this.b.floor || !isFinite(o.ap)) return no('Get into a stable orbit first.');
      if (dist < 3000 && rv < 30) { this.autoStep = 3; return; }
      const r1 = o.a, r2 = to.a, spin = Math.sign(q.x * q.vy - q.y * q.vx), mine = Math.sign(this.x * this.vy - this.y * this.vx); if (spin !== mine) return no('That ship orbits the other way round.');
      const gap = ((wrap(Math.atan2(q.y, q.x) - Math.atan2(this.y, this.x)) * spin) % TAU + TAU) % TAU, n1 = TAU / o.T, n2 = TAU / to.T, Tt = Math.PI * Math.sqrt(((r1 + r2) / 2) ** 3 / mu), lead = Math.PI - n2 * Tt, rate = n2 - n1;
      let w = rate < 0 ? ((gap - lead) % TAU + TAU) % TAU / -rate : ((lead - gap) % TAU + TAU) % TAU / rate; const v1 = Math.sqrt(mu / r1);
      if (w < 14 * o.T) { if (w < 90) w += TAU / Math.abs(rate) < 14 * o.T ? TAU / Math.abs(rate) : 90; this.meetTune(this.t + w, v1 * (Math.sqrt(2 * r2 / (r1 + r2)) - 1), 0, Tt * 1.35, 16); this.then = 1; }
      else {                                       // same height: stretch our orbit so the target comes round to us
        const behind = (TAU - gap) / TAU * to.T, k = Math.max(1, Math.ceil(behind / o.T / 0.05)), P = to.T + (behind > to.T * 0.999 ? 0 : behind / k) * 1, a2 = Math.cbrt(mu * (P / TAU) ** 2), at = this.t + 120, p = kepler(this, 120, mu), rr = Math.hypot(p.x, p.y);
        const v = Math.hypot(p.vx, p.vy); this.planNode(at, Math.sqrt(mu * (2 / rr - 1 / a2)) - v, 0); this.wait = at + P * k; this.then = gap > TAU - 0.02 || behind / to.T < 0.003 ? 1 : 5;
      }
      this.auto = 'node'; return;
    }
    if (this.autoStep === 5) { const left = this.wait - this.t; if (left < o.T * 0.55) { this.autoStep = 1; return; } this.thr = 0; this.sas = 'pro'; this.setWarp(left > 6e3 ? 5 : 4); return; }
    if (this.autoStep === 1) {                       // one small correction part way
      const c = this.approach(this, this.t, Math.min(o.T, 1e7) * 0.75, rec); this.thr = 0; this.tries = (this.tries || 0) + 1;
      if (c.d > 1500 && c.t - this.t > 500 && this.tries < 6) { this.meetTune(this.t + 90, 0, 0, (c.t - this.t) * 1.3, 8); if (this.node && this.node.dv > 0.1) { this.then = 1; this.auto = 'node'; return; } this.node = null; }
      this.tca = c.t; this.autoStep = 2; this.tries = 0; return;
    }
    if (this.autoStep === 2) {                       // coast, then match speed at the closest point
      const stop = rv / full1 / 2 + 6, left = this.tca - this.t - stop; this.sas = 'stop'; const e = Math.abs(wrap(this.heading() - this.ang));
      if (left > 0 && !this.lvl && rv > 1) { this.thr = 0; this.setWarp(e > 0.1 && left < 400 ? 2 : left > 900 ? 4 : left > 150 ? 3 : left > 20 ? 1 : 0); return; }
      this.setWarp(0); if (rv < Math.max(1.5, full1 * 0.05)) { this.thr = this.lvl = 0; this.autoStep = dist > 30e3 ? 0 : 3; return; }
      this.thr = e < 0.1 ? clamp(rv / full1 / 1.2, 0.02, 1) : 0; return;
    }
    // close in on the thrusters: line up nose to nose, then ease forward
    this.thr = 0; this.sas = 'tgt'; const rel = this.relative(rec), port = this.hasPort(this.secs) && this.hasPort(rec.s.secs), d = rel.d, hold = port ? 0 : 25;
    if (dist > 60e3) { this.autoStep = 0; return; } if (this.gas <= 0) return no('Out of docking gas.');
    if (!port && d < 40 && rv < 0.3) { this.events.push({ type: 'say', text: `Parked beside ${rec.name}. Both ships need a Letterbox port on the nose to dock.` }); this.setAuto(null); return; }
    const aim = d > 20 || rel.off < 0.15 ? 1 : 0, sp = clamp((d - hold) * 0.02, 0.35, 9) * aim, wx = rel.x / d * sp + rvx, wy = rel.y / d * sp + rvy, c = Math.cos(this.ang), s = Math.sin(this.ang), a = 5 / m, g2 = 1 / Math.max(a, 0.01) / 0.8;
    const fx = (wx * c + wy * s) * g2, fy = (-wx * s + wy * c) * g2, dead = v => Math.abs(v) < 0.25 ? 0 : clamp(v, -1, 1); this.input.tx = dead(fx); this.input.ty = dead(fy); this.setWarp(d > 300 ? 2 : d > 40 ? 1 : 0);
  }
  pilotLand(b, u, m, g, full, vs, h) {
    const s = this.secs[0], agl = this.agl, o = this.orb, w = this.air, v = w.v, more = this.secs.length > 1;
    const slow = () => this.setWarp(Math.min(this.warp, 2));
    if (this.autoStep === 0) {                       // lower the path: into the air, or down near the hills
      const aim = b.atm ? b.R + (b.rho0 > 1 ? 45e3 : 30e3) : b.R + 14e3;
      if (o.pe <= aim + 500) { this.thr = 0; this.autoStep = 1; return; }
      this.autoStage(); this.sas = 'retro'; this.setWarp(Math.min(this.warp, 1)); this.thr = Math.abs(wrap(this.heading() - this.ang)) < 0.08 ? clamp((o.pe - aim) / 60e3, 0.05, 1) : 0; if (!s.F) this.setAuto(null); return;
    }
    const thin = b.rho0 < 0.1 && b.atm, brake = thin && s.shield && !s.F && more && this.secs[1].F && v < 1500 && agl < 9500;   // Mars air is too thin to finish the job
    if (brake) return this.stage();
    if (b.atm && this.chute < 2 && !(thin && s.F && !s.shield && v < 1600)) {                   // ride the heat shield, then the canopy
      this.sas = 'retro'; this.thr = 0; if (more && !(s.shield && !s.F) && this.secs.some(z => z.shield) && this.alt < b.atm + 200e3) return this.stage();
      this.openChute(); const far = this.r - b.floor, i = this.canRail() ? (vs > 0 || far > -vs * 4000 ? 6 : far > -vs * 300 ? 4 : far > -vs * 30 ? 3 : 2) : 2; this.setWarp(i); return;
    }
    if (thin && this.chute === 2 && s.F && agl < 1500) { this.chute = 3; this.events.push({ type: 'call', text: 'Parachute released' }); }
    if (b.atm && (!s.F || !thin)) { this.setWarp(2); if (more && this.secs[1].F && agl < 1800) this.stage(); if (s.F || !more) this.sas = 'up'; return; }
    this.autoStage();
    const side = h - (b.w || 0) * this.r, dir = Math.sign(side) || 1;
    if (Math.abs(side) > (agl < 60 ? 6 : 2.5)) {                       // brake sideways speed while holding a gentle descent
      if (!b.atm && o.pe > b.R && this.alt > o.pe - b.R + 1500 && this.autoStep === 1) { this.thr = 0; this.sas = 'retro'; const far = this.alt - (o.pe - b.R); this.setWarp(far > 40e3 ? 5 : far > 8e3 ? 4 : 3); return; }
      this.autoStep = 2; slow(); const want = -clamp(agl * (b.atm ? 0.03 : 0.011), 5, b.atm ? 250 : 110), av = clamp(g - h * h / this.r + (want - vs) * 0.12, 0, full * 0.95), room = Math.sqrt(full * full - av * av), ah = Math.min(room, Math.abs(side) > 80 ? room : Math.abs(side) * 0.3);
      const need = Math.hypot(av, ah); this.steer(av / (need || 1), -dir); this.thr = Math.abs(wrap(this.holdAng - this.ang)) < 0.35 ? clamp(need / Math.max(full, 0.1), 0, 1) : 0; return;
    }
    const strong = s.minT * full > g * 1.15, net = Math.max(0.2, full - g), gap = Math.max(agl - (strong ? 0.8 : 8), 0.5), sink = Math.max(0, -vs), stop = vs * vs / (2 * net) + sink * 0.9 * (1 - this.lvl), lean = clamp(-side * 0.09, -0.25, 0.25);
    this.sas = 'hold'; this.braking = false; this.holdAng = this.up + (Math.abs(vs) > 0 ? lean : 0); const ok = Math.abs(wrap(this.holdAng - this.ang)) < 0.4;
    if (strong && sink < 1.4) { slow(); this.setWarp(Math.min(this.warp, 1)); this.thr = 0; }
    else if (!strong && (agl < 40 || sink < 8 && agl < 200)) { slow(); this.setWarp(Math.min(this.warp, 1)); const want = clamp(agl * 0.12, 1.5, 7); this.thr = ok ? clamp((g + (sink - want) * 1.5) / full, 0, 1) : 0; }
    else if (stop > gap * (this.lvl > 0 ? 0.5 : 0.72)) { slow(); this.thr = ok ? clamp((vs * vs / (2 * gap) + g) / full, 0, 1) : 0; }
    else { this.thr = 0; const tt = (gap - stop) / Math.max(sink, 1); this.setWarp(this.canRail() && tt > 90 ? 3 : tt > 12 ? 2 : 0); }
    if (this.thr > 0 && this.thr < s.minT * 0.6) this.thr = 0;
  }
}
const api = { G0, TAU, clamp, wrap, BODIES, HOME, PAD, relPos, absPos, noise, hash, rawHeight, height, groundAt, airAt, soundAt, kepler, orbit, leg, cross, predict, PARTS, ETYPE, makePart, cost, priceOf, where, strip, assemble, massOf, comOf, bottomOf, topOf, stats, problems, fatal, WARPS, GOALS, kitOf, link, Flight };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sim = api;
})(typeof self !== 'undefined' ? self : this);
