// Farpost flight model. No DOM in here, so it also runs under Node for tests.
// Units: metres, seconds, tonnes, kilonewtons (kN / t = m/s²). Space is fully 3D.
// Axes: the equator is the x, y plane and north is -z, so worlds turn and orbit clockwise in x, y and east is +x at the launch pad.
(function (root) {
'use strict';
const G0 = 9.81, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]);
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = a => mul(a, 1 / (len(a) || 1)), angle = (a, b) => Math.atan2(len(cross3(a, b)), dot(a, b));
const turnZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };
const spinAbout = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot(k, v) * (1 - c), x = cross3(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
const square = (v, to) => { let q = add(v, to, -dot(v, to)); if (len(q) < 1e-6) q = Math.abs(to[2]) < 0.9 ? add([0, 0, 1], to, -to[2]) : add([1, 0, 0], to, -to[0]); return unit(q); };   // the part of v at right angles to `to`
const toward = (a, b, most) => { const e = angle(a, b); if (e <= most) return unit(b); const c = cross3(a, b); return unit(spinAbout(a, len(c) > 1e-9 ? unit(c) : square([0, 0, 1], a), most)); };
const east = u => square([u[1], -u[0], 0], u), xyz = o => [o.x, o.y, o.z || 0], vxyz = o => [o.vx, o.vy, o.vz || 0], state = (p, v) => ({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2] });
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

// ---------- Worlds ----------
// Real sizes, masses, distances and day lengths. Orbits have their real tilts. Simplifications: round orbits, upright spin axes, launches from the equator.
const DAY = 86164.1, SUN_MU = 1.32712e20;
const BODIES = [
  { id: 'sun', name: 'Sun', parent: -1, R: 6.957e8, mu: SUN_MU, col: '#ffe9b8', amp: 0, atm: 0 },
  { id: 'earth', name: 'Earth', parent: 0, R: 6371e3, mu: 3.986004e14, a: 1.495979e11, th0: -0.94, w: 2 * Math.PI / DAY, atm: 150e3, H: 8.4e3, haze: 95e3, rho0: 1.225, amp: 5200, sea: true, freq: 1.7, oct: 14, seed: 12, col: '#4f86c0', park: 200e3, sky: [0.20, 0.44, 0.86] },
  { id: 'moon', tilt: 0.0898, node: 2.1, name: 'Moon', parent: 1, R: 1737.4e3, mu: 4.9049e12, a: 3.844e8, th0: 2.4, w: 2.6617e-6, atm: 0, amp: 5000, freq: 2.4, oct: 12, seed: 23, craters: true, col: '#b7b4ae', park: 30e3 },
  { id: 'mars', tilt: 0.0323, node: 0.86, name: 'Mars', parent: 0, R: 3389.5e3, mu: 4.28284e13, a: 2.279392e11, th0: -0.085, w: 2 * Math.PI / 88642.7, atm: 125e3, H: 11.1e3, haze: 80e3, rho0: 0.02, amp: 6500, freq: 2.2, oct: 13, seed: 53, col: '#c4704a', park: 160e3, sky: [0.80, 0.60, 0.44] },
  { id: 'mercury', tilt: 0.1223, node: 0.84, name: 'Mercury', parent: 0, R: 2439.7e3, mu: 2.2032e13, a: 5.791e10, th0: 1.9, w: 1.24e-6, atm: 0, amp: 4500, freq: 2.5, oct: 12, seed: 61, craters: true, col: '#9c8d80' },
  { id: 'venus', tilt: 0.0593, node: 1.34, name: 'Venus', parent: 0, R: 6051.8e3, mu: 3.24859e14, a: 1.0821e11, th0: -2.2, w: -2.99e-7, atm: 200e3, H: 15.9e3, haze: 110e3, rho0: 65, snd: 410, amp: 4500, freq: 1.9, oct: 12, seed: 67, col: '#d9b36c', sky: [0.88, 0.68, 0.36] },
  { id: 'jupiter', tilt: 0.0227, node: 1.75, name: 'Jupiter', parent: 0, R: 71492e3, mu: 1.26687e17, a: 7.7841e11, th0: 0.75, w: 1.7585e-4, atm: 1000e3, H: 27e3, haze: 500e3, rho0: 0.16, snd: 900, amp: 0, gas: true, col: '#cfa884', sky: [0.86, 0.72, 0.56] },
  { id: 'io', tilt: 0.0007, node: 0, name: 'Io', parent: 6, R: 1821.6e3, mu: 5.9599e12, a: 4.217e8, th0: 0.4, w: 4.111e-5, atm: 0, amp: 5000, freq: 2.6, oct: 12, seed: 71, col: '#dfc65a' },
  { id: 'europa', tilt: 0.0082, node: 1, name: 'Europa', parent: 6, R: 1560.8e3, mu: 3.2027e12, a: 6.711e8, th0: 2.7, w: 2.048e-5, atm: 0, amp: 900, freq: 3.4, oct: 12, seed: 73, col: '#d5cdbb' },
  { id: 'ganymede', tilt: 0.0031, node: 2, name: 'Ganymede', parent: 6, R: 2634.1e3, mu: 9.8878e12, a: 1.0704e9, th0: 4.4, w: 1.016e-5, atm: 0, amp: 2500, freq: 2.8, oct: 12, seed: 79, craters: true, col: '#a3988a' },
  { id: 'saturn', tilt: 0.0434, node: 1.98, name: 'Saturn', parent: 0, R: 60268e3, mu: 3.79312e16, a: 1.42673e12, th0: 2.9, w: 1.6379e-4, atm: 1000e3, H: 59e3, haze: 450e3, rho0: 0.19, snd: 850, amp: 0, gas: true, rings: [7.45e7, 1.368e8], col: '#dcc48f', sky: [0.90, 0.80, 0.58] },
  { id: 'titan', tilt: 0.466, node: 0, name: 'Titan', parent: 10, R: 2574.7e3, mu: 8.9781e12, a: 1.22187e9, th0: 1.2, w: 4.561e-6, atm: 600e3, H: 21e3, haze: 260e3, rho0: 5.4, snd: 195, amp: 1200, freq: 2.4, oct: 12, seed: 83, col: '#c98f3c', sky: [0.84, 0.56, 0.22] },
  { id: 'callisto', tilt: 0.0035, node: 1.4, name: 'Callisto', parent: 6, R: 2410.3e3, mu: 7.1793e12, a: 1.8827e9, th0: 5.3, w: 4.357e-6, atm: 0, amp: 2600, freq: 2.6, oct: 12, seed: 89, craters: true, col: '#7d7064' },
  { id: 'enceladus', tilt: 0.0002, node: 0, name: 'Enceladus', parent: 10, R: 252.1e3, mu: 7.211e9, a: 2.3804e8, th0: 3.3, w: 5.308e-5, atm: 0, amp: 700, freq: 3.2, oct: 11, seed: 97, col: '#e6eef2' },
  { id: 'ceres', tilt: 0.1849, node: 1.4, name: 'Ceres', parent: 0, R: 469.7e3, mu: 6.2628e10, a: 4.1398e11, th0: 0.6, w: 1.923e-4, atm: 0, amp: 2500, freq: 2.6, oct: 11, seed: 101, craters: true, col: '#8b8780' },
  { id: 'uranus', tilt: 0.0135, node: 1.29, name: 'Uranus', parent: 0, R: 25559e3, mu: 5.79394e15, a: 2.87099e12, th0: 0.95, w: -1.0124e-4, atm: 600e3, H: 27.7e3, haze: 260e3, rho0: 0.42, snd: 620, amp: 0, gas: true, col: '#a9dbe0', sky: [0.55, 0.82, 0.88] },
  { id: 'neptune', tilt: 0.0309, node: 2.3, name: 'Neptune', parent: 0, R: 24764e3, mu: 6.83653e15, a: 4.49841e12, th0: 0.05, w: 1.0834e-4, atm: 500e3, H: 19.7e3, haze: 210e3, rho0: 0.45, snd: 600, amp: 0, gas: true, col: '#5f8fd8', sky: [0.32, 0.52, 0.92] },
  { id: 'triton', tilt: 2.738, node: 3, name: 'Triton', parent: 16, R: 1353.4e3, mu: 1.4276e12, a: 3.5476e8, th0: 1.1, w: -1.2374e-5, atm: 0, amp: 900, freq: 3, oct: 12, seed: 103, col: '#d9c3ba' },
  { id: 'pluto', tilt: 0.2993, node: 1.925, name: 'Pluto', parent: 0, R: 1188.3e3, mu: 8.696e11, a: 5.90638e12, th0: 5.2, w: -1.1386e-5, atm: 0, amp: 3200, freq: 2, oct: 12, seed: 107, craters: true, col: '#c9ab8c' }
];
// Other stars. Distances, weights and orbits are measured. Sizes are measured at TRAPPIST-1 and worked out from the weight elsewhere. What the ground and air look like is a guess: nobody has seen them.
const AU = 1.495979e11, LY = 9.4607e15, LIGHT = 299792458, ME = 3.986004e14;
const SUNLIKE = (id, name, m, R, o) => BODIES.push({ id, name, parent: -1, R: R * 6.957e8, mu: m * SUN_MU, amp: 0, atm: 0, ...o }) - 1;
const EXO = (parent, id, name, a, m, R, o) => BODIES.push({ id, name, parent, a: a * AU, mu: m * ME, R: R * 6371e3, lock: true, atm: 0, amp: 3500, freq: 2.3, oct: 12, th0: BODIES.length * 2.4, ...o });   // so close to their stars that one side always faces it
{
  const P = SUNLIKE('proxima', 'Proxima', 0.1221, 0.1542, { ly: 4.2465, ra: 217.4290, dec: -62.6795, lum: 0.001567, K: 2900, col: '#ffb27a' });
  EXO(P, 'proxd', 'Proxima d', 0.02881, 0.26, 0.69, { seed: 211, craters: true, col: '#8a6a58' });
  EXO(P, 'proxb', 'Proxima b', 0.04848, 1.055, 1.02, { seed: 223, atm: 120e3, H: 8.5e3, haze: 85e3, rho0: 0.55, snd: 300, amp: 5200, col: '#b0785c', sky: [0.86, 0.50, 0.38] });
  const N = SUNLIKE('barnard', 'Barnard’s Star', 0.162, 0.185, { ly: 5.963, ra: 269.4521, dec: 4.6934, lum: 0.0034, K: 3200, col: '#ffbe88' });
  EXO(N, 'barnd', 'Barnard d', 0.0188, 0.263, 0.7, { seed: 227, col: '#6e4a3a' });
  EXO(N, 'barnb', 'Barnard b', 0.0229, 0.299, 0.72, { seed: 229, craters: true, col: '#94735a' });
  EXO(N, 'barnc', 'Barnard c', 0.0274, 0.335, 0.75, { seed: 233, craters: true, col: '#a58a72' });
  EXO(N, 'barne', 'Barnard e', 0.0381, 0.193, 0.63, { seed: 239, craters: true, col: '#b8a48f' });
  const T = SUNLIKE('trappist', 'TRAPPIST-1', 0.0898, 0.1192, { ly: 40.66, ra: 346.6223, dec: -5.0414, lum: 0.000553, K: 2566, col: '#ff9a62' });
  EXO(T, 'trapb', 'TRAPPIST-1b', 0.01154, 1.374, 1.116, { seed: 241, amp: 4200, col: '#5b3a30' });
  EXO(T, 'trapc', 'TRAPPIST-1c', 0.0158, 1.308, 1.097, { seed: 251, amp: 4200, col: '#a0603c' });
  EXO(T, 'trapd', 'TRAPPIST-1d', 0.02227, 0.388, 0.788, { seed: 257, craters: true, col: '#b39478' });
  EXO(T, 'trape', 'TRAPPIST-1e', 0.02925, 0.692, 0.92, { seed: 263, atm: 130e3, H: 9.4e3, haze: 90e3, rho0: 0.9, snd: 320, amp: 4600, sea: true, col: '#5f8f9c', sky: [0.55, 0.52, 0.70] });
  EXO(T, 'trapf', 'TRAPPIST-1f', 0.03849, 1.039, 1.045, { seed: 269, amp: 2200, col: '#a9c2cf' });
  EXO(T, 'trapg', 'TRAPPIST-1g', 0.04683, 1.321, 1.129, { seed: 271, amp: 2600, col: '#c9d8de' });
  EXO(T, 'traph', 'TRAPPIST-1h', 0.06189, 0.326, 0.755, { seed: 277, amp: 1800, craters: true, col: '#dfe6ea' });
}
const STARS = BODIES.filter(b => b.parent < 0);
// for menus: outward from the Sun, each planet followed by its moons. The order above is what saves count on.
const kin = p => BODIES.filter(m => m.parent >= 0 && BODIES[m.parent] === p).sort((a, b) => a.a - b.a), ORDER = STARS.flatMap(s => [s, ...kin(s).flatMap(p => [p, ...kin(p)])]);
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
  if (b.w) b.w = -b.w; b.i = i; b.kids = BODIES.filter(k => k.parent === i);
  if (!b.mu) b.mu = b.g * b.R * b.R;
  if (b.parent < 0) { b.soi = Infinity; b.floor = b.R * 1.2; return; }
  const p = BODIES[b.parent];
  b.n = -Math.sqrt(p.mu / b.a ** 3); if (b.lock) b.w = b.n;
  b.soi = b.a * Math.pow(b.mu / p.mu, 0.4);
  b.floor = b.R + (b.atm || b.amp * 1.4 + 3000);   // below this we integrate; above it we use exact orbits
});
const HOME = 1, PAD = Math.PI / 2;
// Which star a world belongs to, and where that star is. Every star system has its own coordinates with its star in the middle, so numbers stay exact; `gal` only matters between them.
const starOf = i => { while (BODIES[i].parent >= 0) i = BODIES[i].parent; return i; };
BODIES.forEach(b => { b.star = starOf(b.i); }); BODIES[0].lum = 1; BODIES[0].K = 5772;
// real directions: sky position to the plane of Earth's orbit, then to the game's axes, where north is -z
const skyTo = (ra, dec, r) => {
  const d = Math.PI / 180, e = 23.4393 * d, x = Math.cos(dec * d) * Math.cos(ra * d), y = Math.cos(dec * d) * Math.sin(ra * d), z = Math.sin(dec * d);
  return mul([y * Math.cos(e) + z * Math.sin(e), x, y * Math.sin(e) - z * Math.cos(e)], r);
};
STARS.forEach(b => { b.gal = b.ly ? skyTo(b.ra, b.dec, b.ly * LY) : [0, 0, 0]; });
const starGap = (a, b) => add(BODIES[b].gal, BODIES[a].gal, -1);     // from star a to star b, in metres

const tilted = (b, x, y) => { const c = Math.cos(b.node || 0), k = Math.sin(b.node || 0), u = x * c + y * k, w = y * c - x * k, i = b.tilt || 0, v = w * Math.cos(i); return [u * c - v * k, u * k + v * c, w * Math.sin(i)]; };
function relPos(b, t) {
  if (b.parent < 0) return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  const th = b.th0 + b.n * t, c = Math.cos(th), s = Math.sin(th), v = b.a * b.n; return state(tilted(b, b.a * c, b.a * s), tilted(b, -v * s, v * c));
}
function absPos(b, t) {
  let x = 0, y = 0, z = 0;
  while (b.parent >= 0) { const p = relPos(b, t); x += p.x; y += p.y; z += p.z; b = BODIES[b.parent]; }
  return { x, y, z };
}
// places near the launch site, in metres: x east of the pad, z south of it
const HANGAR = [-310, 138], RUNWAY = { x0: -1400, x1: 1100, z: 200, w: 60 };
const square0 = (a, n) => add(a, n, -dot(a, n));
const LANDING = { x: 260, z: -150, r: 62 };       // the landing pad: metres east and south of the launch pad, and how wide
const dirAt = (x, z) => { const R = BODIES[HOME].R, a = PAD - x / R, l = z / R; return [Math.cos(l) * Math.cos(a), Math.cos(l) * Math.sin(a), Math.sin(l)]; }, siteOf = d => { const R = BODIES[HOME].R; return [-wrap(Math.atan2(d[1], d[0]) - PAD) * R, Math.asin(clamp(d[2], -1, 1)) * R]; };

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
    if (d < 1500e3) { let k = clamp((d - 250e3) / 1250e3, 0, 1); k = k * k * (3 - 2 * k); const c = e < 1500 ? 6 + (d > 700 ? 5 * noise(x * 3e4, y * 3e4, z * 3e4, 9) * Math.min(1, (d - 700) / 2000) * clamp((Math.hypot(Math.max(0, RUNWAY.x0 - x * b.R, x * b.R - RUNWAY.x1), Math.abs(z * b.R - RUNWAY.z)) - 90) / 250, 0, 1) : 0) : Math.max(-2800, 6 - (e - 1500) * 0.03); h = c * (1 - k) + h * k; }
  }
  return clamp(h, -b.amp, b.amp * 1.4);
}
const height = (b, x, y, z) => { const h = rawHeight(b, x, y, z); return b.sea && h < 0 ? 0 : h; };
const groundAt = (b, x, y, z = 0) => { const r = Math.hypot(x, y, z); return height(b, x / r, y / r, z / r); };

// ---------- Two-body motion ----------
function stumpff(z) {
  if (z > 1e-6) { const s = Math.sqrt(z); return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * z)]; }
  if (z < -1e-6) { const s = Math.sqrt(-z); return [(1 - Math.cosh(s)) / z, (Math.sinh(s) - s) / (s * -z)]; }
  return [0.5 - z / 24, 1 / 6 - z / 120];
}
function kepler(o, dt, mu) {
  const oz = o.z || 0, ow = o.vz || 0, r0 = Math.hypot(o.x, o.y, oz), v2 = o.vx * o.vx + o.vy * o.vy + ow * ow, sm = Math.sqrt(mu);
  const al = 2 / r0 - v2 / mu, rv = (o.x * o.vx + o.y * o.vy + oz * ow) / sm;
  if (al > 0) dt %= TAU / Math.sqrt(mu * al ** 3);
  if (dt === 0) return { x: o.x, y: o.y, z: oz, vx: o.vx, vy: o.vy, vz: ow };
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
  const f = 1 - X2 / r0 * c2, g = dt - X2 * X / sm * c3, x = f * o.x + g * o.vx, y = f * o.y + g * o.vy, z = f * oz + g * ow;
  r = Math.hypot(x, y, z);
  const fd = sm / (r * r0) * X * (al * X2 * c3 - 1), gd = 1 - X2 / r * c2;
  return { x, y, z, vx: fd * o.x + gd * o.vx, vy: fd * o.y + gd * o.vy, vz: fd * oz + gd * ow };
}
function orbit(o, mu) {
  const P = xyz(o), V = vxyz(o), r = len(P), v2 = dot(V, V), rv = dot(P, V), h = cross3(P, V), q = v2 - mu / r;
  const e = len([0, 1, 2].map(i => (q * P[i] - rv * V[i]) / mu)), a = 1 / (2 / r - v2 / mu), n = Math.sqrt(mu / Math.abs(a) ** 3);
  const k = { r, e, a, n, h, inc: Math.acos(clamp(-h[2] / (len(h) || 1), -1, 1)), pe: a * (1 - e), ap: a > 0 ? a * (1 + e) : Infinity, T: a > 0 ? TAU / n : Infinity };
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
  const near = b.kids.filter(c => k.ap > c.a - c.soi && k.pe < c.a + c.soi), out = k.a < 0 && near.length ? Math.max(0, k.since(Math.max(...near.map(c => c.a * 1.06 + c.soi * 1.1))) - k.tp) : Infinity;      // on the way out for good: look as far as the last world it can meet
  const N = 240, dt = Math.min(L.tEnd - t0, out) / N;
  if (near.length && isFinite(dt) && dt > 0) {
    for (const c of near) {
      const D = t => { const p = kepler(s, t - t0, b.mu), q = relPos(c, t); return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z); };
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
  return state(add(xyz(p), xyz(c), k), add(vxyz(p), vxyz(c), k));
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
  { id: 'kettle', name: 'Kettle booster', kind: 'side', slot: 'kettles', n: 2, h: 26, r: 1.3, dry: 12, fuel: 110, F: 3400, isp: 275, sl: 245, d: 'Solid booster. Cannot be shut off.' },
  { id: 'teacup', name: 'Teacup booster', kind: 'side', slot: 'kettles', n: 2, h: 11, r: 0.8, dry: 3, fuel: 22, F: 900, isp: 268, sl: 240, d: 'Small solid booster for a light push. Cannot be shut off.' },
  { id: 'samovar', name: 'Samovar booster', kind: 'side', slot: 'kettles', n: 2, h: 24, r: 1.5, dry: 9, fuel: 140, F: 3800, isp: 311, sl: 282, minT: 0.4, liquid: true, d: 'Liquid booster. Goes further on its fuel and follows your throttle.' },
  { id: 'flask', name: 'Flask drop tank', kind: 'side', slot: 'kettles', n: 2, h: 14, r: 1.2, dry: 2.2, fuel: 55, d: 'No engine. Feeds the stage it hangs on, which burns this fuel first.' }
  , { id: 'cell', name: 'Volt jar', kind: 'cargo', h: 0.5, r: 1.85, dry: 0.8, d: 'Big battery. Lasts through long nights.' },
  { id: 'drill', name: 'Auger mill', kind: 'cargo', h: 2.2, r: 1.85, dry: 2.6, d: 'Digs up ground and turns it into fuel. Needs lots of power.' },
  { id: 'sails', name: 'Sunflower panels', kind: 'side', slot: 'sails', n: 2, dry: 0.08, d: 'Solar power. They unfold above the air.' },
  { id: 'rtg', name: 'Ember pot', kind: 'side', slot: 'rtg', n: 1, dry: 0.09, d: 'Nuclear heat into power, day or night, anywhere.' },
  { id: 'whip', name: 'Whisker antenna', kind: 'side', slot: 'whip', n: 1, dry: 0.03, d: 'Radio that reaches past the Moon. Relays other ships.' },
  { id: 'dish', name: 'Big ear dish', kind: 'side', slot: 'dish', n: 1, dry: 0.25, d: 'Radio that reaches every planet. Relays other ships.' },
  { id: 'hose', name: 'Garden hose', kind: 'side', slot: 'hose', n: 1, max: 1, dry: 0.12, d: 'Moves fuel to or from any ship close by, in orbit or on the ground. Neither ship needs a port.' },
  { id: 'wheels', name: 'Wheels', kind: 'side', slot: 'wheels', n: 4, dry: 0.14, d: 'Land on them, then drive with W S and steer with A D.' }
  , { id: 'cockpit', name: 'Swallow cockpit', kind: 'command', h: 5.4, r: 1.85, dry: 2.6, gas: 0.3, d: 'Pointed cabin for two. Made for planes.' },
  { id: 'kite', name: 'Kite jet', kind: 'engine', h: 4.6, r: 1.6, dry: 3, J: 260, isp: 2400, d: 'Breathes air, so it sips fuel. Only works in Earth’s air, below about 24 km.' },
  { id: 'wings', name: 'Swept wings', kind: 'side', slot: 'wings', n: 2, max: 2, dry: 0.8, area: 34, d: 'A pair of wings. Put them near the middle of the plane.' },
  { id: 'delta', name: 'Delta wings', kind: 'side', slot: 'delta', n: 2, max: 2, dry: 1.9, area: 72, d: 'Big triangles for heavy planes and high flying.' },
  { id: 'tail', name: 'Tail', kind: 'side', slot: 'tail', n: 1, max: 1, dry: 0.6, area: 6, d: 'Steers a plane. Goes on the last tank.' },
  { id: 'gear', name: 'Landing gear', kind: 'side', slot: 'gear', n: 1, max: 1, dry: 0.7, d: 'Three wheels under the belly, for runways.' }
  , { id: 'chuteL', name: 'Double canopy', kind: 'nose', h: 1.9, r: 1.0, dry: 0.6, chutes: 2.5, d: 'Two and a half times the parachute, for heavy landings.' },
  { id: 'dart', name: 'Dart cone', kind: 'nose', h: 2.8, r: 1.1, dry: 0.18, d: 'Small nose cone for narrow rockets.' },
  { id: 'cowl', name: 'Barrel cone', kind: 'nose', h: 9.5, r: 4.2, dry: 3.2, d: 'Big nose cone for the widest rockets.' },
  { id: 'thimble', name: 'Telegram capsule', kind: 'command', h: 2.9, r: 1.1, dry: 1.9, gas: 0.2, seats: 1, chutes: 1, heat: true, d: 'One seat. Heat shield and parachute are built in.' },
  { id: 'perch', name: 'Perch cabin', kind: 'command', h: 2.5, r: 1.85, dry: 2.1, gas: 0.5, seats: 2, d: 'Light cabin for two, for landing on moons. Has no heat shield.' },
  { id: 'chick', name: 'Sparrow core', kind: 'command', h: 0.5, r: 1.1, dry: 0.18, gas: 0.12, core: true, d: 'Tiny guidance computer for narrow rockets. No crew.' },
  { id: 'tankT', name: 'Thimble tank', kind: 'tank', h: 1.5, r: 1.1, dry: 0.3, fuel: 5, d: '5 t of propellant. Narrow.' },
  { id: 'tankC', name: 'Flagon tank', kind: 'tank', h: 5.5, r: 1.1, dry: 0.95, fuel: 20, d: '20 t of propellant. Narrow.' },
  { id: 'tankV', name: 'Bucket tank', kind: 'tank', h: 8.5, r: 2.8, dry: 7.9, fuel: 200, d: '200 t of propellant. Between the slim tanks and the barrels.' },
  { id: 'churn', name: 'Milk churn', kind: 'tank', h: 10.6, r: 1.85, dry: 2.3, fuel: 110, c: 5.5, d: '110 t of propellant in a thin, light shell. Made for tankers: more of what you launch is fuel.' },
  { id: 'churnW', name: 'Milk float', kind: 'tank', h: 12, r: 4.2, dry: 14, fuel: 680, c: 26, d: '680 t of propellant in a light shell, for big tankers and fuel depots. Wide.' },
  { id: 'tankU', name: 'Cauldron tank', kind: 'tank', h: 17, r: 2.8, dry: 15.6, fuel: 400, d: '400 t of propellant. Same width as the Bucket.' },
  { id: 'condor', name: 'Condor', kind: 'engine', h: 7.4, r: 1.85, dry: 14, F: 90000, isp: 4000, sl: 3600, minT: 0.02, soft: true, d: 'Fusion torch. The strongest engine of its size, and it goes over ten times further on its fuel. Eases itself off at 5 g so nobody is squashed.' },
  { id: 'kingfisher', name: 'Kingfisher', kind: 'engine', h: 6.6, r: 1.85, dry: 9, F: 7000, isp: 3700, sl: 3300, minT: 0.03, soft: true, duo: 7000, duoI: 12000, d: 'A jet that turns into a rocket. In Earth’s air it breathes, and hardly touches the fuel. When the air runs out it shuts its inlets and flies on into space. It changes over by itself, or you pick.' },
  { id: 'midge', name: 'Midge', kind: 'engine', h: 1, r: 0.6, dry: 0.08, F: 25, isp: 315, sl: 90, minT: 0.2, d: 'Tiny vacuum engine for small probes.' },
  { id: 'plover', name: 'Plover', kind: 'engine', h: 2.2, r: 1.05, dry: 0.5, F: 420, isp: 342, sl: 115, minT: 0.3, d: 'Vacuum engine for narrow upper stages.' },
  { id: 'ibis', name: 'Ibis', kind: 'engine', h: 2.4, r: 1.85, dry: 3.9, F: 3000, isp: 338, sl: 302, minT: 0.4, d: 'Open spike engine. Works well both low down and in space, so one stage can go a long way.' },
  { id: 'skua', name: 'Skua', kind: 'engine', h: 4.4, r: 2.6, dry: 7.5, F: 9000, isp: 366, sl: 140, minT: 0.4, d: 'Four vacuum engines. Sized for Bucket tanks.' },
  { id: 'albatross', name: 'Albatross', kind: 'engine', h: 4, r: 2.8, dry: 21, F: 23000, isp: 330, sl: 303, minT: 0.4, d: 'Seven big liftoff engines. Sized for Bucket tanks.' },
  { id: 'gull', name: 'Gull jet', kind: 'engine', h: 4.6, r: 1.6, dry: 6.2, J: 430, isp: 3400, d: 'Stronger than the Kite and burns less, but twice as heavy. Only works in Earth’s air.' },
  { id: 'urn', name: 'Urn booster', kind: 'side', slot: 'kettles', n: 2, h: 40, r: 1.9, dry: 78, fuel: 500, F: 13000, isp: 270, sl: 243, d: 'Giant solid booster for the heaviest rockets. Cannot be shut off.' },
  { id: 'keg', name: 'Keg drop tank', kind: 'side', slot: 'kettles', n: 2, h: 22, r: 1.85, dry: 7, fuel: 195, d: 'Big drop tank. Feeds the stage it hangs on, which burns this fuel first.' },
  { id: 'stamps', name: 'Postage panels', kind: 'side', slot: 'stamps', n: 4, dry: 0.03, d: 'Flat solar panels stuck to the hull. Weak, but they work in air and never unfold.' },
  { id: 'flaps', name: 'Air brakes', kind: 'side', slot: 'flaps', n: 4, dry: 0.15, d: 'Flaps that swing out on the way down and slow you in air.' },
  { id: 'cellS', name: 'Spark jar', kind: 'cargo', h: 0.25, r: 1.1, dry: 0.2, d: 'Small battery for narrow rockets.' },
  { id: 'trunk', name: 'Mail trunk', kind: 'cargo', h: 1.2, r: 1.1, dry: 0.6, cargo: 1, d: 'Small sealed cargo. Counts for deliveries.' },
  { id: 'ringS', name: 'Small split ring', kind: 'ring', h: 0.35, r: 1.1, dry: 0.12, d: 'Separates everything below it. Narrow.' },
  { id: 'ringW', name: 'Barrel split ring', kind: 'ring', h: 1, r: 4.2, dry: 2.2, d: 'Separates everything below it. Wide.' },
  { id: 'clam', name: 'Clamshell base', kind: 'cargo', h: 0.6, r: 1.85, dry: 0.35, clam: true, d: 'A fairing. Wraps a smooth shell around everything above it, then splits open and drops away in space.' },
  { id: 'hold', name: 'Parcel hold', kind: 'cargo', h: 4.4, r: 1.85, dry: 1.6, bay: 4, d: 'Cargo hold with doors that open. Room for 4 crates. Works in planes too.' },
  { id: 'holdW', name: 'Freight hold', kind: 'cargo', h: 6, r: 2.8, dry: 4.2, bay: 12, d: 'Big cargo hold with doors that open. Room for 12 crates.' },
  { id: 'hub', name: 'Sorting hub', kind: 'cargo', h: 3, r: 1.5, dry: 2.4, berths: 4, d: 'Four docking ports around its sides. The heart of a space station.' },
  { id: 'annex', name: 'Sub office', kind: 'command', h: 4.4, r: 1.5, dry: 3.4, gas: 1, berths: 4, core: true, d: 'A station core in one piece: guidance, power, thrusters and four docking ports around its sides. No crew.' },
  { id: 'dorm', name: 'Bunk room', kind: 'cargo', h: 4.6, r: 1.85, dry: 4.5, seats: 4, d: 'Station home for four. Has no controls of its own.' },
  { id: 'truss', name: 'Sun truss', kind: 'cargo', h: 3, r: 0.9, dry: 1.2, d: 'Huge solar panels that unfold above the air. Runs a whole station.' },
  // ships for the stars
  { id: 'tern', name: 'Tern star drive', kind: 'engine', h: 6, r: 1.85, dry: 9, F: 120, isp: 1.53e6, sl: 3e5, minT: 0.1, star: true, c: 60, d: 'Fusion drive for crossing between stars. Weak, but almost endless. Burns only fusion fuel, and keeps the lights on.' },
  { id: 'godwit', name: 'Godwit star drive', kind: 'engine', h: 11, r: 4.2, dry: 60, F: 1200, isp: 1.53e6, sl: 3e5, minT: 0.1, star: true, c: 240, d: 'Ten times the Tern, for big star ships. Burns only fusion fuel.' },
  { id: 'jar', name: 'Star jar', kind: 'tank', h: 7, r: 1.85, dry: 0.8, fuel: 24, star: true, c: 15, d: '24 t of frozen fusion fuel. Only star drives can burn it.' },
  { id: 'jarW', name: 'Star barrel', kind: 'tank', h: 16, r: 4.2, dry: 8, fuel: 280, star: true, c: 120, d: '280 t of frozen fusion fuel. Only star drives can burn it. Wide.' },
  { id: 'cocoon', name: 'Dormouse bay', kind: 'cargo', h: 3.4, r: 1.85, dry: 3.6, beds: 4, c: 12, d: 'Four cold beds. Crew sleep in here for the centuries between stars.' },
  { id: 'visor', name: 'Bow plate', kind: 'nose', h: 2.2, r: 2.6, dry: 2.4, c: 6, d: 'Layered dust shield. At star speed a grain of dust hits like a bomb.' },
  { id: 'lamp', name: 'Lighthouse laser', kind: 'side', slot: 'lamp', n: 1, dry: 0.4, c: 10, d: 'Laser that is seen across light-years. Radio from other stars.' },
  // starliners: a size of their own, 14 m across, for carrying hundreds of people
  { id: 'prow', name: 'Liner bridge', kind: 'command', h: 13, r: 7, dry: 46, gas: 12, seats: 8, core: true, bow: true, volt: 4000, draw: 0.2, c: 60, d: 'The front of a starliner, with seats for eight crew. Its nose is a dust shield, its radio reaches other stars and a small reactor keeps the lights on.' },
  { id: 'deck', name: 'Passenger deck', kind: 'cargo', h: 9, r: 7, dry: 48, guests: 100, volt: 2000, draw: 0.3, c: 40, d: 'Cabins for 100 passengers on three floors, with a window for everyone. People pay by how far you take them.' },
  { id: 'hush', name: 'Sleeping deck', kind: 'cargo', h: 9, r: 7, dry: 52, beds: 120, volt: 2000, draw: 0.3, c: 60, d: '120 cold beds. Passengers and crew sleep in here for the centuries between stars.' },
  { id: 'holdX', name: 'Liner cargo deck', kind: 'cargo', h: 10, r: 7, dry: 44, bay: 48, c: 34, d: 'A whole deck for cargo, behind doors three floors high. Room for 48 crates, satellites or carts.' },
  { id: 'vat', name: 'Liner tank', kind: 'tank', h: 23, r: 7, dry: 62, fuel: 2800, d: '2,800 t of propellant for the biggest ships there are.' },
  { id: 'vatS', name: 'Short liner tank', kind: 'tank', h: 9.5, r: 7, dry: 26, fuel: 1000, d: '1,000 t of propellant. Same width as the Liner tank.' },
  { id: 'jarX', name: 'Star cistern', kind: 'tank', h: 16, r: 7, dry: 26, fuel: 900, star: true, c: 380, d: '900 t of frozen fusion fuel. Only star drives can burn it.' },
  { id: 'pelican', name: 'Pelican', kind: 'engine', h: 14, r: 7, dry: 95, F: 240000, isp: 4000, sl: 3600, minT: 0.02, soft: true, c: 260, d: 'Seven fusion torches in one mount. Lifts a whole starliner off the ground and sets it down again, and eases itself off at 5 g.' },
  { id: 'frigate', name: 'Frigate star drive', kind: 'engine', h: 18, r: 7, dry: 190, F: 5000, isp: 1.53e6, sl: 3e5, minT: 0.1, star: true, c: 620, d: 'The biggest star drive. Pushes a whole starliner to another star. Burns only fusion fuel.' },
  { id: 'vatL', name: 'Long liner tank', kind: 'tank', h: 45, r: 7, dry: 118, fuel: 5600, d: '5,600 t of propellant in one piece, for lifting the heaviest starliners.' },
  { id: 'shear', name: 'Shearwater drive', kind: 'engine', h: 16, r: 7, dry: 210, F: 160000, isp: 16000, sl: 4800, minT: 0.02, soft: true, star: true, quick: true, cross: 8000, c: 780, d: 'Takes a whole starliner to other planets and other stars. Near planets it pushes hard and flies the fast way. Between stars it burns thin and long. Weaker in thick air, but it can still lift off from Earth and land there. Burns only fusion fuel.' },
  { id: 'millX', name: 'Liner fuel mill', kind: 'cargo', h: 8, r: 7, dry: 70, volt: 2000, c: 90, d: 'Twelve Auger mills in one deck, with their own reactor. Land, and it fills your tanks. Fusion fuel too, at a tenth of the speed, so you can fly home again.' },
  { id: 'ringX', name: 'Liner split ring', kind: 'ring', h: 1.6, r: 7, dry: 6, d: 'Separates everything below it. Fits starliner parts.' },
  { id: 'cabins', name: 'Cabin deck', kind: 'cargo', h: 5.2, r: 4.2, dry: 13, guests: 24, volt: 600, draw: 0.08, c: 14, d: 'Cabins for 24 passengers. Fits barrel tanks, for a smaller liner.' },
  { id: 'hushW', name: 'Sleeping cabin', kind: 'cargo', h: 5.2, r: 4.2, dry: 14, beds: 30, volt: 600, draw: 0.08, c: 22, d: '30 cold beds for trips between stars. Fits barrel tanks.' },
  // Wormholes. The borer follows the recipe of Morris, Thorne and Yurtsever (1988): catch a wormhole of the quantum foam, blow it up, and hold it open with negative energy from Casimir plates. Both mouths are born side by side; one has to be carried to where it should lead.
  { id: 'borer', name: 'Nightjar borer', kind: 'cargo', h: 3.4, r: 1.85, dry: 9, c: 900, d: 'Opens one wormhole. It catches a speck of a wormhole, blows it up and props it open with negative energy. One mouth stays where you made it. The other rides with you, all 60 t of it, until you set it down. Needs lots of power.' },
  { id: 'mouth', name: 'Wormhole mouth', kind: 'rock', h: 60, r: 30, dry: 60, rock: 1, hole: 1, d: 'One end of a wormhole. It has weight and falls around a world like anything else.' },
  { id: 'rockS', name: 'Small rock', kind: 'rock', h: 7, r: 3.2, dry: 120, rock: 1, d: 'A rock the size of a bus.' }, { id: 'rockM', name: 'Rock', kind: 'rock', h: 11, r: 5.2, dry: 500, rock: 1, d: 'A rock the size of a house.' }, { id: 'rockL', name: 'Big rock', kind: 'rock', h: 17, r: 8, dry: 1800, rock: 1, d: 'A rock the size of a church.' },
  // the working end of each satellite that rides in a cargo hold
  { id: 'xfar', name: 'Long ear dish', kind: 'gadget', h: 0.9, r: 1.1, dry: 0.3, d: '' }, { id: 'xpower', name: 'Sunflower lens', kind: 'gadget', h: 0.5, r: 1.1, dry: 0.3, d: '' }, { id: 'xmap', name: 'Map maker radar', kind: 'gadget', h: 0.6, r: 1.1, dry: 0.2, d: '' }, { id: 'xsky', name: 'Weather eye lens', kind: 'gadget', h: 0.7, r: 1.1, dry: 0.2, d: '' },
  { id: 'xgaze', name: 'Stargazer telescope', kind: 'gadget', h: 2.6, r: 1.1, dry: 0.8, d: '' }, { id: 'xcard', name: 'Postcard lens', kind: 'gadget', h: 1, r: 1.1, dry: 0.2, d: '' }, { id: 'xmend', name: 'Night nurse arms', kind: 'gadget', h: 0.8, r: 1.1, dry: 0.3, d: '' },
  { id: 'griddle', name: 'Griddle plate', kind: 'shield', h: 0.6, r: 3.2, dry: 2.4, heat: true, d: 'Wide heat shield. Its size makes re-entry slower and cooler.' }
].forEach(p => PARTS[p.id] = p);
Object.assign(PARTS.chute, { chutes: 1 }); PARTS.shield.heat = PARTS.probe.core = true; PARTS.cargo.cargo = 1; PARTS.pod.gas = 0.6; PARTS.probe.gas = 0.5; PARTS.pod.seats = 3; PARTS.coach.seats = 6; PARTS.cockpit.seats = 2;
// what goes inside a cargo hold: how much room it takes, its weight and price
const LOADS = {
  crate: { name: 'Mail crate', n: 1, m: 0.8, c: 0.3, d: 'Unload on another world, or into a ship you are docked with.' },
  drum: { name: 'Fuel drum', n: 1, m: 2.2, c: 0.2, d: 'Pours 2 t of propellant into your tanks.' },
  sat: { name: 'Pocket satellite', n: 1, m: 0.45, c: 4, role: 'relay', side: { whip: 1, stamps: 4 }, d: 'Let it go in space. It relays radio for your other ships, out to about the Moon.' },
  far: { name: 'Long ear', n: 2, m: 1.1, c: 14, role: 'far', side: { dish: 1, stamps: 4 }, d: 'Relays radio for your other ships, all the way from the far planets.' },
  power: { name: 'Sunflower', n: 1, m: 0.9, c: 9, role: 'power', side: { sails: 4 }, d: 'Beams power to your ships around the same world, day and night, whenever it can see them.' },
  map: { name: 'Map maker', n: 1, m: 0.6, c: 8, role: 'map', side: { sails: 2 }, d: 'After one day in orbit around another world, the autopilot knows where the flat ground is and lands there.' },
  sky: { name: 'Weather eye', n: 1, m: 0.6, c: 7, role: 'sky', side: { stamps: 4 }, d: 'In orbit around Earth, it shows the weather at the pad for the next day, and can wait for a clear sky.' },
  gaze: { name: 'Stargazer', n: 2, m: 1.6, c: 18, role: 'gaze', side: { sails: 2 }, d: 'A telescope. Finds space rocks of any size for free, and earns research with every career job.' },
  card: { name: 'Postcard camera', n: 1, m: 0.6, c: 8, role: 'card', side: { sails: 2 }, d: 'Sells pictures. Pays a little with every job or contract, and more around far worlds.' },
  mend: { name: 'Night nurse', n: 1, m: 0.8, c: 10, role: 'mend', side: { sails: 2 }, d: 'Looks after your ships around the same world: half the breakdowns, fixed in half the time.' },
  cart: { name: 'Mail cart', n: 2, m: 1.7, c: 5, d: 'A small rover. Set it down where you land, then drive it.' }
};
const packed = (id, load) => { const o = {}; let room = PARTS[id].bay || 0; for (const k in LOADS) { const n = Math.min(Math.floor(+load?.[k] || 0), Math.floor(room / LOADS[k].n)); if (n > 0) { o[k] = n; room -= n * LOADS[k].n; } } return o; };   // only what fits
const VOLT = { pod: 150, cockpit: 120, probe: 60, coach: 300, lab: 80, cell: 900, cellS: 200, thimble: 60, perch: 90, chick: 25, hub: 150, annex: 300, dorm: 80, truss: 400 }, DRAW = { pod: 0.03, cockpit: 0.02, coach: 0.05, cocoon: 0.03, probe: 0.02, lab: 0.05, thimble: 0.015, perch: 0.02, chick: 0.01, hub: 0.01, annex: 0.02, dorm: 0.03 };   // stored charge, and what each part uses a second
// price in millions
const cost = p => Math.max(0.1, p.c ?? (p.kind === 'command' ? 4 : 0) + p.dry * 0.28 + (p.F || 0) / 1100 + (p.J || 0) / 130 + (p.fuel || 0) * 0.012);
// the part of that price that is propellant and never comes back: fusion fuel is nearly all of a star tank
const fuelCost = p => !p.fuel ? 0 : Math.max(0, Math.min(cost(p) - 0.1, p.star ? cost(p) - p.dry * 0.28 : p.fuel * 0.012));
// what hangs in a side slot: boosters come in kinds, everything else is named after its slot
const sideId = (d, k) => k === 'kettles' ? d.t?.kb && PARTS[d.t.kb] ? d.t.kb : 'kettle' : k, KB = s => PARTS[s.kb] || PARTS.kettle;
// every entry of a design, and of the ships docked to it
const every = design => design.flatMap(d => [d, ...Object.values(d.t?.dock || {}).flatMap(q => every(q.d))]);
const priceOf = design => every(design).reduce((s, d) => s + cost(PARTS[d.id]) + Object.entries(packed(d.id, d.t?.load)).reduce((q, [k, n]) => q + n * LOADS[k].c, 0) + Object.entries(d.side || {}).reduce((q, [k, n]) => q + n * cost(PARTS[sideId(d, k)]), 0), 0);
const burnOf = design => every(design).reduce((s, d) => s + fuelCost(PARTS[d.id]) + Object.entries(d.side || {}).reduce((q, [k, n]) => q + n * fuelCost(PARTS[sideId(d, k)]), 0), 0);
// what these stages are worth once they are back: every part, side part and piece of cargo still there at full price, less its propellant. Ships docked to them count too, unless nobody paid for them.
const valueOf = secs => secs.reduce((a, s) => a + (s.mate ? s.mate.s.placed || s.mate.s.paid === 0 ? 0 : valueOf(s.mate.s.secs) : s.items.reduce((q, i) => {
  const net = p => !p || p.rock ? 0 : cost(p) - fuelCost(p); q += net(PARTS[i.id]); for (const k in i.side) if (k !== 'kettles') q += i.side[k] * net(PARTS[k]); else if (!s.kgone) q += i.side[k] * net(KB(s)); for (const k in i.load) q += i.load[k] * LOADS[k].c; return q; }, 0)), 0);
const BASEY = { fins: h => -h / 2 + 2.6, packs: h => h * 0.1, sails: h => h * 0.12, rtg: h => -h * 0.05, whip: h => h * 0.2, dish: h => h * 0.22, lamp: h => h * 0.3, delta: h => -h * 0.05, tail: h => -h / 2 + 2.1, stamps: () => 0, hose: h => -h * 0.12, flaps: h => h / 2 - Math.min(1.1, h / 2) };   // where side parts sit until you move them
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
// Each part is { id, side: { slot: count }, t }. t holds the adjustments, all optional:
//   fill 0-1 fuel loaded, lim 0.4-1 thrust limit, hold: light after the boosters drop, c paint,
//   kb kind of booster, kl 0.4-1 booster thrust, y { slot: metres }, a { slot: degrees },
//   r degrees the whole part is turned, nm a name for the ship above a pair of ports,
//   dock { port: { n name, d design, a degrees, j its port } }: ships that launch already docked. Ports are 'top' and 'b0' to 'b3'.
// Two ports on top of each other split the stack: what is above them is a ship of its own, docked by its tail.
// a split ring takes the width of the stage it sits on
const fit = (design, i) => { const at = k => design[k] && PARTS[design[k].id]; let a = i + 1; while (at(a)?.kind === 'ring' || at(a)?.clam) a++; if (at(a)) return at(a).r; a = i - 1; while (at(a)?.kind === 'ring' || at(a)?.clam) a--; return (at(a) || PARTS[design[i].id]).r; };
// how far side parts stick out, for the fairing that has to clear them
const REACH = { legs: 2.3, fins: 2.65, wheels: 1.2, sails: 0.4, rtg: 0.8, whip: 0.8, dish: 1.9, lamp: 1.1, packs: 0.6, stamps: 0.1, hose: 0.6, flaps: 0.3 };
const BUMP = { dish: 6, lamp: 1, hose: 0.3, hub: 7, annex: 7, truss: 9, sails: 0.8, rtg: 0.5, whip: 0.2, legs: 0.25, wheels: 0.6, packs: 0.15 }, OUT = { dish: 1.6, sails: 2.5, legs: 0.6, wheels: 0.8, rtg: 0.6, whip: 0.2, lamp: 0.3, hose: 0.3, packs: 0.3 };      // square metres of drag, and how far out it sits
const shellOf = (design, i, r, y) => {      // the shell a clamshell base carries: y is where it starts
  const up = design.slice(0, i); if (!up.length) return null;
  const R = Math.max(r, ...up.map((d, k) => (PARTS[d.id].kind === 'ring' ? r : PARTS[d.id].r) + Math.max(0.2, ...Object.keys(d.side || {}).filter(q => d.side[q]).map(q => (REACH[q] || 0) + 0.15)))), L = up.reduce((a, d) => a + PARTS[d.id].h, 0) + 0.3, h = L + R * 1.6;
  return { y, r: R, L, h, m: +(TAU * R * (L + R * 0.9) * 0.009).toFixed(2) };
};
// Stages that fly home: legs and fins weigh KIT of the dry mass, and BACK times the dry mass in fuel is kept for the trip,
// more for a middle stage, which is further away and faster when it lets go.
const KIT = 0.1, BACK = 2.1;
function goHome(s, kettle) {                // a dropped stage, or one of its side boosters, as a small ship of its own
  if (!kettle) { const q = { ...s, dry: s.dry - s.res, fuel: s.fuel + s.res, kn: 0, kf: 0, kgone: true }; q.cap = q.fuel; q.my = q.fy = (s.y0 + s.y1) / 2 - (s.y1 - s.y0) * 0.12; delete q.home; q.back = true; return q; }
  const q = assemble([{ id: KB(s).id }])[0]; q.dry += s.kx - s.kres; q.fuel = q.cap = s.kf + s.kres; q.my = q.fy = (q.y0 + q.y1) / 2 - (q.y1 - q.y0) * 0.12; q.back = true; return q;
}
const shellIn = secs => { const s = secs.find(q => q.shell); return s ? s.shell : null; };
const FREE = ['wings', 'delta', 'tail', 'gear'], turnOf = (i, k) => ((k && +i.t?.a?.[k] || 0) + (FREE.includes(k) ? 0 : +i.t?.r || 0)) * Math.PI / 180;      // how far a part, or what hangs on it, is turned
const splitAt = design => { for (let i = design.length - 2; i > 0; i--) if (design[i].id === 'port' && design[i + 1].id === 'port') return i + 1; return 0; };      // where the lowest pair of ports parts the stack
function assemble(design, flat) {             // flat: keep the stack in one piece, for drawing it in assembly
  const cut = flat ? 0 : splitAt(design); let y = design.reduce((s, p, i) => s + (i < cut ? 0 : PARTS[p.id].h), 0), cur = null; const secs = [];
  const open = () => { cur = { items: [], dry: 0, my: 0, fuel: 0, fy: 0, cap: 0, F: 0, mdot: 0, mdsl: 0, fins: 0, legs: 0, kn: 0, kf: 0, ky: 0, kgone: false, lit: false, chutes: 0, shield: false, cargo: 0, command: 0, r: 0, minT: 0, jet: 0, jdot: 0, wing: 0, tail: 0, gear: 0 }; secs.unshift(cur); };
  open();
  design.forEach((d, idx) => {
    if (idx < cut) return; const p = PARTS[d.id], yc = y - p.h / 2, side = d.side || {};
    if (p.kind === 'ring') open();          // the ring leaves with whatever is below it
    y -= p.h;
    const t = d.t || {}, off = k => +t.y?.[k] || 0; const r = p.kind === 'ring' || p.clam ? fit(design, idx) : p.r, load = p.bay ? packed(d.id, t.load) : null; cur.items.push({ id: d.id, idx, y: yc, h: p.h, r, side, ...(d.t ? { t } : {}), ...(load ? { load } : {}) });
    if (load) for (const k in load) { cur.dry += load[k] * LOADS[k].m; cur.my += load[k] * LOADS[k].m * yc; if (k === 'crate') cur.cargo += load[k]; }
    if (p.clam && !shellIn(secs)) { const q = shellOf(design, idx, r, yc + p.h / 2); if (q) { cur.shell = q; cur.dry += q.m; cur.my += q.m * (q.y + q.h * 0.42); } }
    const extra = Object.keys(side).reduce((q, k) => q + (k === 'kettles' ? 0 : side[k] * PARTS[k].dry), 0); cur.chutes += (side.packs || 0) / 2;
    cur.dry += p.dry + extra; cur.my += (p.dry + extra) * yc + Object.keys(t.y || {}).reduce((q, k) => q + (k === 'kettles' || !side[k] ? 0 : side[k] * PARTS[k].dry * off(k)), 0);
    if (p.fuel) { const n = p.fuel * clamp(t.fill ?? 1, 0, 1); cur.cap += p.fuel; cur.fuel += n; cur.fy += n * yc; }
    const lim = clamp(t.lim ?? 1, 0.4, 1);
    if (p.F) { const F = p.F * lim; cur.minT = Math.max(cur.minT, Math.min(1, p.minT / lim)); cur.F += F; cur.mdot += F / (p.isp * G0); cur.mdsl += F * p.sl / p.isp; if (t.hold) cur.hold = true; if (p.soft) cur.soft = true; if (p.duo) { cur.duo = (cur.duo || 0) + p.duo * lim; cur.duoI = p.duoI; cur.duoF = (cur.duoF || 0) + F; } }
    if (p.J) { cur.jet += p.J * lim; cur.jdot += p.J * lim / (p.isp * G0); }
    for (const k of ['wings', 'delta', 'tail']) cur.wing += (side[k] || 0) * PARTS[k].area; cur.tail += side.tail || 0; cur.gear += side.gear || 0;
    cur.fins += side.fins || 0; cur.legs += side.legs || 0; cur.wheels = (cur.wheels || 0) + (side.wheels || 0); cur.r = Math.max(cur.r, r);
    if (t.home && p.F && p.sl > 200) cur.home = true; if (side.kettles && t.khome && PARTS[sideId(d, 'kettles')].liquid) cur.khome = true;
    if (side.kettles) { const b = PARTS[sideId(d, 'kettles')]; cur.kn += side.kettles; cur.ky = yc + off('kettles'); cur.kf = b.fuel; if (b.id !== 'kettle') cur.kb = b.id; if (b.F && !b.liquid && t.kl) cur.kl = clamp(t.kl, 0.4, 1); }
    cur.chutes += p.chutes || 0;
    if (p.heat) cur.shield = true;
    cur.cargo += p.cargo || 0; if (side.flaps) cur.flaps = (cur.flaps || 0) + side.flaps;
    if (p.kind === 'command') cur.command++;
  });
  for (const s of secs) {
    s.my /= s.dry || 1; s.fy = s.fuel ? s.fy / s.fuel : s.my; if (s.hold && !(s.kn && KB(s).F)) delete s.hold;
    s.y0 = Math.min(...s.items.map(i => i.y - i.h / 2)); s.y1 = Math.max(...s.items.map(i => i.y + i.h / 2));
    if (s.khome) { const b = KB(s), kit = b.dry * KIT, res = Math.min(b.fuel * 0.6, (b.dry + kit) * BACK); s.kres = res; s.kx = res + kit; s.kf -= res; }
    if (s.home && (secs.indexOf(s) === secs.length - 1 || s.command)) delete s.home;
    if (s.home) { const kit = s.dry * KIT, res = Math.min(s.fuel * 0.6, (s.dry + kit) * BACK * (s.kn ? 1.6 : 1)); s.my = (s.my * (s.dry + kit) + s.fy * res) / (s.dry + kit + res); s.res = res; s.dry += kit + res; s.fuel -= res; s.cap -= res; }   // set aside for the trip home
    if (s.kn) { const h = KB(s).h / 2; s.ky = Math.max(s.ky, s.y0 + h - 1.5); s.y0 = Math.min(s.y0, s.ky - h); }
  }
  const out = secs.filter(s => s.items.length), mine = [...out]; if (!mine.length) return out;
  const hang = (host, k, port, name, d, j, a) => {
    if (!d.length) return; const rec = { id: 'd' + out.length, name, s: { secs: assemble(d), crew: [], data: [] } }, free = portsOf(rec.s.secs), their = free.find(q => q.k === j) || free[0]; if (!their) return;
    const s = mateSec(rec, latch(port, their, a), k, their.k, 0); s.mate.d = d; s.mate.host = host; s.command = rec.s.secs.some(q => q.command) ? 1 : 0; out.push(s);
  };
  if (cut) hang(cut, 'top', { p: [0, mine[mine.length - 1].y1, 0], d: [0, 1, 0] }, design[cut - 1].t?.nm || 'Top ship', design.slice(0, cut), 'foot', 0);
  for (const s of mine) for (const i of s.items) for (const [k, q] of Object.entries(i.t?.dock || {})) {
    if (k === 'top') { if (i.id === 'port' && i.idx === 0) hang(0, 'top', { p: [0, i.y + i.h / 2, 0], d: [0, 1, 0] }, q.n, q.d, q.j, q.a || 0); continue; }
    const n = +k.slice(1), N = PARTS[i.id].berths || 0; if (n < N) { const d = sideways(n / N * TAU + turnOf(i)); hang(i.idx, `h${i.y.toFixed(1)}:${n}`, { p: add([0, i.y, 0], d, i.r + 0.45), d }, q.n, q.d, q.j, q.a || 0); }
  }
  widen(out); return out;
}
// A fairing grows to clear the ships docked above its base: wide enough, tall enough, and low enough to tuck under them.
function room(secs, put = v => v, turn = v => v) {      // every docked ship's parts as { out, lo, hi }: how far from our axis, and the heights they fill
  return secs.filter(s => s.mate).flatMap(s => { const at = atOf(s), P = v => put(add(at.o, inFrame(at, v))), V = v => turn(inFrame(at, v)), n = V([0, 1, 0]), flat = Math.abs(n[1]) < 0.5, ms = s.mate.s.secs;
    return [...own(ms).flatMap(q => q.items.map(i => { const r = i.r + Math.max(0.2, ...Object.keys(i.side).filter(k => i.side[k]).map(k => (k === 'kettles' ? KB(q).r * 2 + 0.3 : REACH[k] || 0) + 0.15)), e = [P([0, i.y - i.h / 2, 0]), P([0, i.y + i.h / 2, 0])], y = e.map(v => v[1]), far = Math.max(...e.map(v => Math.hypot(v[0], v[2]))); return { out: flat ? Math.hypot(far, r) : far + r, lo: Math.min(...y) - (flat ? r : 0), hi: Math.max(...y) + (flat ? r : 0) }; })), ...room(ms, P, V)]; });
}
function widen(secs) {
  const s = secs.find(q => q.shell), q = s && s.shell, l = q ? room(secs).filter(o => o.hi > q.y) : []; if (!l.length) return; const R = Math.max(q.r, ...l.map(o => o.out + 0.25)), top = Math.max(q.y + q.L, ...l.map(o => o.hi + 0.3)); if (R <= q.r + 1e-9 && top <= q.y + q.L + 1e-9) return;
  const base = s.items.find(i => PARTS[i.id].clam).r, f = Math.max(0.05, (R - base) * 0.5), y = Math.max(own(secs)[0].y0 + 0.5, Math.min(q.y, Math.min(...l.map(o => o.lo)) - 0.2 - f)), L = top - y, h = L + R * 1.2, m = +(TAU * R * (L + R * 0.9) * 0.009).toFixed(2), M = s.dry - q.m + m;
  s.my = (s.my * s.dry - q.m * (q.y + q.h * 0.42) + m * (y + h * 0.42)) / M; s.dry = M; s.shell = { y, r: R, L, h, m, f };
}
// where a fairing base goes so that it covers whatever is docked to part i: under the split ring of its stage, or right under the part
function cover(design, i) {
  let k = i + 1; while (k < design.length && PARTS[design[k].id].kind !== 'ring' && !['kettles', ...FREE].some(q => design[k].side?.[q])) k++; return PARTS[design[k]?.id]?.kind === 'ring' && k + 1 < design.length ? k + 1 : i + 1;
}
// how a ship sits when its port `their` meets `port` of ours, turned a degrees round the joint
function latch(port, their, a = 0) {
  const at = { n: [0, 1, 0], f: [0, 0, 1] }, d = port.d, side = v => Math.abs(v[1]) > 0.5 ? [0, 0, 1] : [0, 1, 0];
  const swing = (p, q) => { const x = cross3(p, q), l = len(x), w = l > 1e-6 ? mul(x, 1 / l) : dot(p, q) < 0 ? unit(cross3(p, Math.abs(p[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1])) : null; if (w) for (const e of ['n', 'f']) at[e] = spinAbout(at[e], w, l > 1e-6 ? angle(p, q) : Math.PI); };
  swing(inFrame(at, their.d), mul(d, -1)); const u = inFrame(at, side(their.d)), v = side(d), t = Math.atan2(dot(cross3(u, v), d), dot(u, v));
  for (const e of ['n', 'f']) at[e] = spinAbout(at[e], d, t + a * Math.PI / 180); at.n = unit(at.n); at.f = square(at.f, at.n); at.o = add(port.p, inFrame(at, their.p), -1); return at;
}
const kDry = s => KB(s).dry + (s.kx || 0), kMass = s => s.kn && !s.kgone ? s.kn * (kDry(s) + s.kf) : 0;
const secMass = s => s.dry + s.fuel + kMass(s);
const BORE = { T: 600, use: 2.5, m: 60, out: 400, reach: 150 };      // seconds of boring at full power, power it draws, tonnes a mouth weighs, how far out of the far mouth you appear, and how close counts as going in
const massOf = secs => secs.reduce((m, s) => m + secMass(s), 0);
function comOf(secs) {
  let m = 0, y = 0;
  for (const s of secs) { const k = kMass(s); m += secMass(s); y += s.dry * s.my + s.fuel * s.fy + k * s.ky; }
  return y / m;
}
const bottomOf = secs => Math.min(secs[0].y0, ...secs.filter(s => s.mate).map(s => s.y0)) - (secs[0].legs || secs[0].wheels ? 0.9 : 0);
const isPlane = secs => secs.some(s => s.wing) && secs.some(s => s.gear), gearH = secs => Math.max(...secs.map(s => s.r)) + 1.75;   // hull centre above the runway
const topOf = secs => Math.max(...secs.map(s => s.y1)), crown = secs => { const q = shellIn(secs); return q ? Math.max(topOf(secs), q.y + q.h) : topOf(secs); };   // crown counts a closed fairing
const shed = (s, m, y) => { s.my = (s.dry * s.my - m * y) / (s.dry - m); s.dry -= m; };      // weight m at height y leaves section s

// ---------- Docking ports ----------
// Local directions are [right, nose, roof]. A docked ship hangs on its section's mate: { id, name, s, at, k, j, t }.
// at places its frame in ours: o is its origin, n its nose, f its roof. k is our port, j is theirs.
const own = secs => secs.filter(s => !s.mate), inFrame = (at, v) => add(add(mul(cross3(at.n, at.f), v[0]), at.n, v[1]), at.f, v[2]);
const atOf = s => s.mate.at || { o: [0, s.y0 + topOf(s.mate.s.secs), 0], n: [0, -1, 0], f: [0, 0, 1] };      // saves from before stations: always nose to nose
const sideways = a => [Math.cos(a), 0, -Math.sin(a)];
function portsOf(secs) {                    // every free port on a ship and on whatever is docked to it
  const mine = own(secs), out = [], used = new Set(secs.filter(s => s.mate).map(s => s.mate.k || 'top')), put = (k, p, d) => used.has(k) || out.push({ k, p, d }); if (!mine.length || shellIn(secs)) return out;
  const hi = mine[mine.length - 1], lo = mine[0]; if (hi.items[0].id === 'port') put('top', [0, hi.y1, 0], [0, 1, 0]);
  if (lo.items[lo.items.length - 1].id === 'port' && (mine.length > 1 || lo.items.length > 1)) put('foot', [0, lo.y0, 0], [0, -1, 0]);
  for (const s of mine) for (const i of s.items) for (let q = 0; q < (PARTS[i.id].berths || 0); q++) { const d = sideways(q / PARTS[i.id].berths * TAU + turnOf(i)); put(`h${i.y.toFixed(1)}:${q}`, add([0, i.y, 0], d, i.r + 0.45), d); }
  for (const s of secs) if (s.mate) { const at = atOf(s); for (const q of portsOf(s.mate.s.secs)) if (q.k !== (s.mate.j || 'top')) out.push({ k: s.mate.id + '/' + q.k, p: add(at.o, inFrame(at, q.p)), d: inFrame(at, q.d) }); }
  return out;
}
// ----- stations: a hub, or a few ships joined together -----
const members = r => [r, ...r.s.secs.filter(s => s.mate).flatMap(s => members(s.mate))], hubbed = r => own(r.s.secs).some(s => s.items.some(i => PARTS[i.id].berths));
const stationName = r => (members(r).find(hubbed) || r).name;      // named after its hub, whichever ship arrived last
const isStation = r => !r.s.landed && !r.s.trip && !r.s.secs.some(s => s.items.some(i => PARTS[i.id].rock)) && portsOf(r.s.secs).length > 0 && (hubbed(r) || r.s.secs.some(s => s.mate));
// When to launch, and which way, to end up near a ship that is already up there. { t, az } or { no }.
function liftTo(rec, t0) {
  const b = BODIES[HOME], q0 = where(rec, t0), o = q0 && orbit(q0, b.mu); if (!q0 || q0.body !== HOME || q0.landed || o.pe < b.floor || !isFinite(o.ap)) return { no: 'It is not in a steady orbit around Earth.' };
  const h = unit(o.h), pad = t => turnZ(dirAt(0, 0), b.w * t % TAU), out = t => dot(h, pad(t)), tilt = Math.acos(clamp(Math.abs(h[2]), 0, 1)); let t = t0, best = 1e9;
  if (tilt > 0.01) { for (let k = 0; k < 1500; k++) { const u = t0 + 420 + k * 60; if (out(u) * out(u + 60) <= 0) { let lo = u, hi = u + 60; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (out(lo) * out(m) <= 0) hi = m; else lo = m; } t = lo - 250; break; } } }      // the pad passes under its path twice a day
  else {                                 // straight round the middle: wait until it is just far enough ahead
    const r1 = b.R + b.park, a = o.a, n1 = Math.sqrt(b.mu / r1 ** 3), n2 = Math.sqrt(b.mu / a ** 3), lead = Math.PI - n2 * Math.PI * Math.sqrt(((r1 + a) / 2) ** 3 / b.mu) + (n1 - n2) * 1500;
    for (let k = 0; k < 500; k++) { const u = t0 + k * 20, q = where(rec, u + 360), p = pad(u), x = unit(xyz(q)), e = Math.abs(wrap(Math.atan2(dot(h, cross3(p, x)), dot(p, x)) - 0.29 - lead)); if (e < best) { best = e; t = u; } if (best < 0.02 && e > best) break; }
  }
  const p = pad(t + 250), d = unit(cross3(h, p)), e = east(p); return { t, az: Math.round(Math.atan2(dot(d, e), dot(d, cross3(p, e))) * 1800 / Math.PI) / 10, tilt };
}
const portDir = (k, secs = []) => { if (k === 'foot') return [0, -1, 0]; if (!k || k[0] !== 'h') return [0, 1, 0]; const [y, q] = k.slice(1).split(':'), i = own(secs).flatMap(s => s.items).find(o => PARTS[o.id].berths && o.y.toFixed(1) === y); return sideways(+q / 4 * TAU + (i ? turnOf(i) : 0)); };
const across = s => s.mate ? Math.sqrt(Math.max(0, 1 - atOf(s).n[1] ** 2)) : 0, broad = s => across(s) * s.r * 2 * (topOf(s.mate.s.secs) - bottomOf(s.mate.s.secs));      // how much of a docked ship lies crossways, and the wall it shows the wind
const joined = secs => secs.reduce((n, s) => n + (s.mate ? joined(s.mate.s.secs) : 0), 1);      // ships in one stack
function mateSec(rec, at, k, j, t) {        // a whole ship as one section of the ship it is docked to
  const ms = rec.s.secs, sum = f => ms.reduce((a, s) => a + f(s), 0), dry = sum(s => s.dry + kMass(s)), fuel = sum(s => s.fuel), Y = v => at.o[1] + at.n[1] * v, wide = Math.max(...ms.map(s => s.r)), w = wide * Math.sqrt(Math.max(0, 1 - at.n[1] ** 2)), e = [Y(bottomOf(ms)), Y(topOf(ms))];
  return { items: ms.flatMap(s => s.items.map(i => ({ ...i, y: Y(i.y), idx: -1 }))), dry, my: Y(sum(s => s.dry * s.my + kMass(s) * s.ky) / dry), fuel, fy: Y(fuel ? sum(s => s.fuel * s.fy) / fuel : comOf(ms)), cap: sum(s => s.cap), F: 0, mdot: 0, mdsl: 0, minT: 0, fins: 0, legs: 0, kn: 0, kf: 0, ky: 0, kgone: false, lit: false, chutes: 0, shield: false, cargo: sum(s => s.cargo), command: 1, r: wide, y0: Math.min(...e) - w, y1: Math.max(...e) + w, mate: { id: rec.id, name: rec.name, s: strip(rec.s), at, k, j, t } };
}
// fuel moved while docked is shared out over the other ship's tanks again
const pourBack = s => { if (Math.abs(s.mate.s.secs.reduce((a, q) => a + q.fuel, 0) - s.fuel) > 1e-6) { const share = s.cap ? s.fuel / s.cap : 0; for (const q of s.mate.s.secs) q.fuel = q.cap * share; } s.mate.s.crew ||= []; return s.mate; };
// Every single tank on a ship and on whatever is docked to it, as { n, cap, star, add }. Drop tanks and liquid boosters count, solid ones cannot be filled.
const isStar = s => s.items.some(i => PARTS[i.id].star && PARTS[i.id].fuel);
function tanksOf(secs, deep) {
  return secs.flatMap(s => {
    if (s.mate) { pourBack(s); return tanksOf(s.mate.s.secs, true); } const out = [], k = KB(s), cap = s.kn && !s.kgone && !deep && (!k.F || k.liquid) ? s.kn * Math.max(0, k.fuel - (s.kres || 0)) : 0;
    if (s.cap) out.push({ n: s.fuel, cap: s.cap, star: isStar(s), add: v => { s.fuel = clamp(s.fuel + v, 0, s.cap); } }); if (cap) out.push({ n: s.kf * s.kn, cap, star: false, add: v => { s.kf = clamp(s.kf + v / s.kn, 0, cap / s.kn); } }); return out;
  });
}
function resum(secs) { for (const s of secs) if (s.mate) { const ms = s.mate.s.secs, at = atOf(s); resum(ms); s.fuel = ms.reduce((a, q) => a + q.fuel, 0); if (s.fuel) s.fy = at.o[1] + at.n[1] * ms.reduce((a, q) => a + q.fuel * q.fy, 0) / s.fuel; } }
// v is { secs, g }: g is the flight that holds the thruster gas
const aboard = v => { const o = { fuel: 0, cap: 0, star: 0, starCap: 0, gas: v.g?.gas || 0, gasCap: v.g?.gasCap || 0 }; for (const q of tanksOf(v.secs, v.deep)) { if (q.star) { o.star += q.n; o.starCap += q.cap; } else { o.fuel += q.n; o.cap += q.cap; } } return o; };
function pour(a, b, star, most) {      // out of the top tanks of one ship, into the bottom tanks of the other
  const from = tanksOf(a.secs, a.deep).filter(q => q.star === star).reverse(), to = tanksOf(b.secs, b.deep).filter(q => q.star === star), sum = (l, f) => l.reduce((x, q) => x + f(q), 0), n = Math.min(most, sum(from, q => q.n), sum(to, q => q.cap - q.n)); if (!(n > 1e-9)) return 0;
  let l = n; for (const q of from) { const x = Math.min(l, q.n); q.add(-x); l -= x; } l = n; for (const q of to) { const x = Math.min(l, q.cap - q.n); q.add(x); l -= x; } resum(a.secs); resum(b.secs); return n;
}
// the same stack of docked ships, seen from the one called id
function reroot(rec, id) {
  const s = rec.s, sec = s.secs.find(q => q.mate?.id === id); if (!sec) return rec; const at = atOf(sec), m = pourBack(sec), c = m.s, r = cross3(at.n, at.f), nose = noseOf(s), F = { n: nose, f: s.roof || [0, 0, 1] }, W = v => inFrame(F, v);
  const inv = { o: [-dot(at.o, r), -dot(at.o, at.n), -dot(at.o, at.f)], n: [r[1], at.n[1], at.f[1]], f: [r[2], at.n[2], at.f[2]] }, at0 = add(add(xyz(s), W(at.o)), nose, -comOf(s.secs)), all = s.crew || [];
  const old = { id: rec.id, name: rec.name, s: { ...s, secs: s.secs.filter(q => q !== sec), crew: all.filter(q => !c.crew.includes(q)), data: [] } }, secs = [...c.secs, mateSec(old, inv, m.j || 'top', m.k || 'top', s.t)], n = W(at.n), f = W(at.f);
  return { id: m.id, name: m.name, s: { ...c, secs, ...state(add(at0, n, comOf(secs)), vxyz(s)), body: s.body, t: s.t, met: (c.met || 0) + s.t - (m.t ?? s.t), nose: n, roof: f, holdDir: [...n], om: [0, 0, 0], sas: 'hold', thr: 0, lvl: 0, warp: 0, node: null, auto: null, tgt: null, landed: false, launched: true, crew: all, skill: s.skill, pow: s.pow, data: s.data || [] } };
}

// Where the air pushes, and how hard, for small angles: the slender-body and fin sums that real rocket designers start with.
const FIN = { span: 2.6, area: 2.457 };
// Where a side part stands round the hull before anyone turns it
const stand = (k, n, side) => ({ stamps: 0.55, flaps: 0.3, rtg: 2.5, whip: -0.95, dish: 0.8, lamp: 2, hose: 1.6 })[k] || (k === 'kettles' ? 0 : k === 'sails' ? side.kettles ? Math.PI / 2 : 0 : k === 'legs' || k === 'wheels' ? Math.PI / 4 : n === 4 && side.kettles ? Math.PI / 4 : 0);
// The extra drag near and past the speed of sound, where the air piles up into shock waves
const wave = M => 0.34 * Math.exp(-(((M - 1.15) / 0.35) ** 2)) + (M > 1.15 ? 0.1 * Math.min(1, 2 / M) : 0);
// Everything the wind can get hold of. lifts: sideways push for a lean of one radian, times the frontal area, and where. drags: what holds it back, where, and how far off the middle.
function aero(secs) {
  const shell = shellIn(secs), all = secs.filter(s => !(s.mate && across(s) > 0.5)).flatMap(s => s.items.map(i => ({ ...i, p: PARTS[i.id] }))).sort((a, b) => b.y - a.y).filter(i => !shell || i.y < shell.y), R = Math.max(shell ? shell.r : 0, ...all.map(i => i.r)), top = crown(secs), y0 = secs[0].y0, L = top - y0, A = Math.PI * R * R, lifts = [], drags = []; let r = 0, step = 0;
  const add = (c, y, k) => lifts.push({ c, y, k }), pull = (name, idx, y, o) => drags.push({ name, idx, y, x: 0, z: 0, still: 0, fast: 0, base: 0, ...o });
  const round = (i, k, n, d, one) => { for (let q = 0; q < n; q++) { const a = q / n * TAU + turnOf(i, k) + stand(k, n, i.side); one(Math.cos(a) * d, -Math.sin(a) * d); } }, at = (i, k) => i.y + (BASEY[k]?.(i.h) || 0) + (+i.t?.y?.[k] || 0);
  if (shell) { add(2 * (shell.r / R) ** 2, shell.y + shell.h - shell.r * 0.75, 'nose'); r = shell.r; pull('Fairing', -1, shell.y + shell.h, { still: Math.PI * r * r * 0.05 + TAU * r * shell.h * 0.002, fast: Math.PI * r * r * 0.5 }); }
  for (const i of all) {
    if (i.p.kind !== 'engine' && Math.abs(i.r - r) > 0.01) { add(2 * (i.r ** 2 - r ** 2) / R ** 2, i.y + i.h / 2 - (r ? 0 : i.p.kind === 'nose' ? i.h * 0.5 : i.h * 0.2), r ? 'step' : 'nose'); const dA = Math.PI * Math.abs(i.r ** 2 - r ** 2);
      if (!r) { const [q, f] = i.p.kind === 'nose' ? [0.1, 0.9] : i.id === 'cockpit' ? [0.04, 0.45] : [0.3, 1.6]; pull(i.p.name, i.idx, i.y + i.h / 2, { still: dA * q, fast: dA * f }); } else { step += i.r > r ? dA / A : 0; pull(i.r > r ? 'Wider shoulder' : 'Narrower waist', i.idx, i.y + i.h / 2, { still: dA * (i.r > r ? 0.12 : 0.05), fast: dA * (i.r > r ? 0.5 : 0.1) }); } r = i.r; }
    pull(i.p.name, i.idx, i.y, { still: TAU * i.r * i.h * 0.002, skin: 1 }); if (BUMP[i.id]) pull(i.p.name, i.idx, i.y, { still: BUMP[i.id], bump: 1 });
    const f = i.side.fins; if (f) add((1 + i.r / (i.r + FIN.span)) * 4 * f * (FIN.span / (2 * i.r)) ** 2 / FIN.area * (i.r / R) ** 2, at(i, 'fins') - 0.6, 'fin');
    if (i.side.tail) add(2.5 * i.side.tail * (1.85 / R) ** 2, at(i, 'tail'), 'fin');
    for (const k in i.side) { const n = i.side[k]; if (!n) continue; if (k === 'fins') round(i, k, n, i.r + 1.2, (x, z) => pull(PARTS.fins.name, i.idx, at(i, k), { x, z, slot: k, still: FIN.area * 0.014, fast: FIN.area * 0.07 })); else if (BUMP[k]) round(i, k, n, i.r + (OUT[k] || 0.3), (x, z) => pull(PARTS[k].name, i.idx, at(i, k), { x, z, slot: k, still: BUMP[k], bump: 1 })); }
  }
  let wa = 0, wy = 0; for (const i of all) for (const [k, c, w] of [['wings', -0.7, 1], ['delta', -1.6, 1], ['tail', -0.6, 0.8]]) if (i.side[k]) { const a = i.side[k] * PARTS[k].area * w; wa += a; wy += a * (at(i, k) + c); }      // where the wings and tail push, all together
  pull('Flat tail end', -1, y0, { base: A * 0.08, fast: A * 0.12 });
  for (const s of secs) if (s.mate && !shell) { if (across(s) > 0.5) add(1.1 * broad(s) / A * 0.07, (s.y0 + s.y1) / 2, 'body'); pull(s.mate.name || 'Docked ship', -1, (s.y0 + s.y1) / 2, { still: broad(s) * 0.8, bump: 1 }); }
  add(1.1 * 2 * R * L * 0.8 / A * 0.07, (top + y0) / 2, 'body');          // the long body itself, leaning about 4 degrees
  const s = secs[0]; if (s.kn && !s.kgone) { const k = KB(s), B = Math.PI * k.r ** 2, i = s.items.find(q => q.side.kettles); add(s.kn * 2 * (k.r / R) ** 2, s.ky + k.h * 0.45, 'nose'); if (i) round(i, 'kettles', s.kn, i.r + k.r + 0.3, (x, z) => pull(k.name, i.idx, s.ky, { x, z, slot: 'kettles', still: B * 0.1 + TAU * k.r * k.h * 0.002, base: B * 0.08, fast: B * 1.05 })); }
  const n = lifts.reduce((a, q) => a + q.c, 0), m = lifts.reduce((a, q) => a + q.c * q.y, 0); return { n, y: n ? m / n : 0, wing: wa ? wy / wa : null, R, L, A, mid: (top + y0) / 2, lifts, drags, step, bump: drags.reduce((a, q) => a + (q.bump ? q.still : 0), 0), off: ['x', 'z'].map(k => drags.map(q => [q[k] * q.still, q[k] * q.fast, q[k] * q.base]).reduce((a, q) => a.map((v, n) => v + q[n]), [0, 0, 0])) };
}
// Fins bite harder close to the speed of sound, and less past it
const bite = M => M < 0.8 ? 1 / Math.sqrt(1 - M * M) : M < 1.2 ? 1.667 : Math.min(1.667, 1.6 / Math.sqrt(M * M - 0.44) * 1.04);
// The push of the air on one ship: speed as a Mach number, a lean in radians, engine on or off. Areas in square metres, so times q they are kN.
function airOn(W, M, lean, on, com) {
  const w = wave(M), c = Math.cos(lean), s = Math.abs(Math.sin(lean)), f = bite(M), b = on ? 0.4 : 1, hold = q => q.still + q.fast * w + q.base * b, nose = c > 0 ? W.drags.reduce((a, q) => a + hold(q), 0) : 0; let n = 0, t = 0, d = 0;
  for (const q of W.lifts) { const k = q.c * (q.k === 'fin' ? f : 1); if (q.k !== 'body' && (c > 0 || q.k === 'fin')) n += k; t += k * (com - q.y); d += k * (com - q.y) ** 2; }
  const cross = W.L * W.R * 2.2 * s * s, side = W.A * n * s * Math.abs(c) + cross, back = c > 0 ? nose * c : (W.A * 1.35 + W.bump) * Math.max(-c, 0);
  return { back, side, turn: W.A * t, damp: W.A * d, hold, off: W.off.map(q => c > 0 ? q[0] + q[1] * w + q[2] * b : 0), cp: W.lifts.reduce((a, q) => a + q.c * (q.k === 'fin' ? f : 1) * q.y, 0) / Math.max(1e-6, W.lifts.reduce((a, q) => a + q.c * (q.k === 'fin' ? f : 1), 0)) };
}
// Wings: lift and the drag it costs, both as areas. Close to the ground the air cannot curl round the wingtips, so the wing drags less.
function wingOn(S, al, M, agl) {
  const fast = 1 / (M > 1.1 ? Math.sqrt(M * M - 0.21) : 1), cl = Math.cos(al) > 0 ? (Math.abs(al) < 0.29 ? 3.8 * al * fast : 0.75 * Math.sin(2 * al)) : 0.5 * Math.sin(2 * al), hb = Math.max(0.05, agl / Math.sqrt(S * 4)) * 16, cushion = hb * hb / (1 + hb * hb);
  return { up: S * cl, back: S * (0.009 + 0.09 * cl * cl * cushion / fast + (M > 0.95 ? 0.012 * fast : 0) + 1.3 * Math.max(0, Math.abs(Math.sin(al)) - 0.28)) };
}
// Burn by burn: what a stage's engines, boosters and drop tanks do together. p is air pressure, 1 at sea level.
function burns(s, m0, p = 0) {
  const k = KB(s), out = [], thin = (isp, sl) => 1 + (sl / isp - 1) * p, kn = s.kgone ? 0 : s.kn; let m = m0, fuel = s.fuel;
  const add = (F, md, t, what) => { const m1 = m - md * t; out.push({ F, md, t, m0: m, m1, what, dv: F / md * Math.log(m / m1) }); m = m1; }, core = s.F ? s.F * (s.F ? s.mdsl / s.F * p + 1 - p : 1) : 0;
  if (kn && k.F) {
    const f = s.kl || 1, kF = kn * k.F * f, kmd = kF / (k.isp * G0), tb = kn * s.kf / kmd, tl = s.F && !s.hold ? Math.min(tb, fuel / s.mdot) : 0;
    if (tb > 0) { const F = kF * thin(k.isp, k.sl); if (tl) add(F + core, kmd + s.mdot, tl, 'both'); if (tb - tl > 1e-6) add(F, kmd, tb - tl, 'boosters'); }
    m -= kn * k.dry; fuel -= tl * s.mdot;
  } else if (kn) { if (s.F && s.kf) add(core, s.mdot, kn * s.kf / s.mdot, 'side tanks'); if (s.F) m -= kn * kDry(s); }
  if (s.F && fuel > 1e-9) add(core, s.mdot, fuel / s.mdot, 'engine');
  return out;
}
function stats(design, p = 0) {
  const secs = assemble(design), out = []; let total = 0;
  while (secs.length && !secs[0].mate) {
    const s = secs[0], k = KB(s), m0 = massOf(secs), kF = s.kn * (k.F || 0) * (s.kl || 1), on = s.hold ? 0 : 1, B = burns(s, m0, p), dv = B.reduce((a, b) => a + b.dv, 0), z = B[B.length - 1];
    const top = s.soft ? 5 : Infinity; out.push({ dv, twr: Math.min(top, (s.F * on + kF) / (m0 * G0)), sea: Math.min(top, (s.mdsl * on + (kF && kF * k.sl / k.isp)) / (m0 * G0)), mass: m0, items: s.items, air: s.jet && !s.F ? (s.fuel + (k.F ? 0 : s.kn * s.kf)) / (s.jdot * 0.3) : 0,
      burns: B, time: B.reduce((a, b) => a + Math.max(b.t, b.dv / (top * G0)), 0), end: z ? z.m1 : m0, fuel: B.reduce((a, b) => a + b.md * b.t, 0), peak: Math.min(top, Math.max(0, ...B.map(b => b.F / b.m1 / G0))), F: B[0] ? B[0].F : 0 }); total += dv; secs.shift();
  }
  return { stages: out, dv: total, mass: out.length ? out[0].mass : 0 };
}
function problems(design, bay) {
  if (!design.length) return ['Add a part to begin.'];
  const all = assemble(design), secs = own(all), st = stats(design), out = [];
  if (!all.some(s => s.command)) out.push('Needs a cabin or a Pigeon core to fly it.');
  const plane = bay ? bay === 'hangar' : isPlane(secs), wing = secs.reduce((a, s) => a + s.wing, 0), push = secs[0].jet + secs[0].F;
  if (!secs[0].F && !(secs[0].kn && KB(secs[0]).F) && !secs[0].jet) out.push('The bottom stage has no engine.');
  else if (plane) {
    if (!wing) out.push('A plane needs wings on a tank.'); if (!secs.some(s => s.gear)) out.push('It needs Landing gear on a tank to roll down the runway.');
    if (push < st.mass * G0 * 0.17) out.push('Too heavy to take off. Add jets or drop weight.'); if (!secs.some(s => s.tail)) out.push('Without a Tail it will barely steer.');
    if (wing && st.mass / wing > 0.75) out.push('Heavy for its wings. It needs a very long run to take off.');
  } else if (secs[0].jet && !secs[0].F && !secs[0].kn) out.push('Too heavy to lift off on jets alone. Build it in the Hangar to use the runway.');
  else if (st.stages[0].sea < 1.1) out.push('Too heavy to lift off. Add thrust or drop weight.');
  secs.forEach((s, i) => {
    if ((s.F || s.jet) && !s.cap) out.push(`Stage ${i + 1} has an engine but no tank.`); else if ((s.F || s.jet) && !s.fuel && !(s.kn && !KB(s).F)) out.push(`Stage ${i + 1} has empty tanks.`);
    if (s.kn && !KB(s).F && !s.F && !s.jet) out.push('Drop tanks need an engine in the same stage to feed.');
  });
  if (assemble(design, true).some(s => { const e = s.items.findIndex(p => PARTS[p.id].kind === 'engine'); return !s.mate && e >= 0 && e < s.items.length - 1; })) out.push('An engine is firing into the part below it. Add a Split ring.');
  if (loose(design)) out.push('Needs its docked ships on the top stage. Move the part that holds them above the last Split ring.');
  if (design.some((d, i) => i && d.t?.dock?.top)) out.push(`Needs the ${PARTS.port.name} with a ship on it at the very top.`);
  if (secs.some(s => s.items.some(i => PARTS[i.id].star && PARTS[i.id].fuel) && s.items.some(i => PARTS[i.id].F && !PARTS[i.id].star))) out.push('Needs a Split ring: fusion fuel shares a stage with an engine that cannot burn it. Only a star drive can.');
  if (secs.some(s => s.items.some(i => PARTS[i.id].star && PARTS[i.id].F) && s.items.some(i => PARTS[i.id].fuel && !PARTS[i.id].star))) out.push('Needs fusion fuel only: a star drive cannot burn what is in the ordinary tanks of its stage. Use a Star jar, barrel or cistern.');
  const clam = design.findIndex(d => PARTS[d.id].clam); if (clam === 0) out.push('The fairing has nothing above it to cover.'); if (design.filter(d => PARTS[d.id].clam).length > 1) out.push('One Clamshell base is enough. Only the top one makes a fairing.');
  if (clam > 0 && design.slice(0, clam).some(d => ['kettles', 'wings', 'delta', 'tail', 'gear'].some(k => d.side?.[k]))) out.push('Boosters and wings do not fit inside a fairing.');
  const K = kitOf(all); if (K.probe && !K.crewed && !K.sun && !K.flat && !K.rtg && !K.star) out.push(`No crew and no power source: its battery lasts ${Math.round(K.cap / K.use / 60)} minutes. Add Sunflower panels.`);
  const c = secs.findIndex(s => s.command); if (c > 0 && c < secs.length - 1 && !secs[secs.length - 1].command && !(secs[secs.length - 1].items[0].id === 'port' && !secs[secs.length - 1].F)) out.push('The top stage has no cabin or core to fly it.');
  return out;
}
function loose(design) {                 // ships docked to a stage that will be dropped
  const cut = splitAt(design), mine = own(assemble(design)); return mine.slice(0, -1).some(s => s.items.some(i => Object.keys(i.t?.dock || {}).some(k => k !== 'top'))) || cut > 0 && loose(design.slice(0, cut));
}
const fatal = (design, bay) => problems(design, bay).some(p => /^Needs|^A plane needs|^It needs|^The bottom|^Too heavy|^Add a part/.test(p));

// ---------- Flight ----------
const LAST = {};
const WARPS = [1, 2, 4, 10, 50, 200, 1000, 10000, 100000, 1000000, 1e7, 1e8, 1e9], FAST = 9;                // the last three are for the years between stars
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
  { id: 'mine', name: 'Local supply', d: 'Make fuel on another world' },
  { id: 'plane', name: 'Airmail', d: 'Land a plane on the runway' },
  { id: 'polar', name: 'Pole to pole', d: 'Orbit Earth over both poles' },
  { id: 'sat', name: 'Switchboard', d: 'Let a Pocket satellite go in space' },
  { id: 'haul', name: 'Door to door', d: 'Unload a Mail crate on another world' },
  { id: 'station', name: 'Sorting office', d: 'Join three ships into a space station' },
  { id: 'rock', name: 'Oversize parcel', d: 'Dock with a space rock' },
  { id: 'star', name: 'First light', d: 'Reach another star' },
  { id: 'starland', name: 'Longest route', d: 'Land on a world of another star' },
  { id: 'starback', name: 'Home at last', d: 'Come back to the Sun from another star' },
  { id: 'refuel', name: 'Milk round', d: 'Refuel a ship away from Earth’s ground' },
  { id: 'letter', name: 'Dead letter office', d: 'Find a lost letter on another world' }
];
const SIGMA = 0.85 * 5.67e-8;

const strip = o => { const { others, events, input, rail, flow, topUp, eager, pick, sub, ...s } = o; return JSON.parse(JSON.stringify(s)); };
// saves from before the third dimension kept one angle
const oldSpot = s => [Math.cos(s.site || 0), Math.sin(s.site || 0), 0], oldRest = s => [oldSpot(s), [0, 0, 1]], noseOf = s => s.nose || [Math.cos(s.ang || 0), Math.sin(s.ang || 0), 0];
// Where an unattended ship is at time t. Ships are {id, name, s: saved flight}; the current orbit leg is cached.
// a saved ship between stars, brought forward to time t, or to its arrival if that comes first
function carry(s, t) { const f = new Flight(null, s); f.sail(Math.max(0, t - f.t)); return f; }
function where(rec, t) {
  let s = rec.s; if (rec.lost) return null;
  if (s.trip) { const f = carry(s, t); if (f.trip) return { body: f.body, ...f.state, nose: f.nose, roof: f.roof, trip: f.trip, left: f.trip.t0 + f.trip.T - f.t }; s = rec.s = f.save(); }
  if (s.landed) { const b = BODIES[s.body], a = (b.w || 0) * t, [n, d] = s.rest || oldRest(s), p = mul(turnZ(s.spot || oldSpot(s), a), Math.hypot(s.x, s.y, s.z || 0)); return { body: s.body, ...state(p, [-(b.w || 0) * p[1], (b.w || 0) * p[0], 0]), nose: turnZ(n, a), roof: turnZ(d, a), landed: true }; }
  let L = rec.L; const ages = t - s.t > 3e9;     // nobody checks every lap of a century
  if (!L || t < L.t0 || L.s0 !== s.t) { L = leg(s.body, s.t, state(xyz(s), vxyz(s))); L.s0 = s.t; }
  for (let i = 0; i < 4000 && t > L.tEnd; i++) {
    const b = BODIES[L.body];
    if (L.type === 'floor' && (b.atm || L.k.pe < b.R + b.amp * 1.4)) { rec.lost = true; return null; }
    if (L.type === 'floor' || L.type === 'loop') {
      if (L.type === 'floor' || ages || !b.kids.some(c => L.k.ap > c.a - c.soi && L.k.pe < c.a + c.soi)) { L.type = 'loop'; L.tEnd = Infinity; break; }
      const p = kepler(L.s, L.tEnd - L.t0, b.mu), n = leg(L.body, L.tEnd, p); n.s0 = s.t; L = n;
    } else { const n = leg(L.next, L.tEnd, cross(L)); n.s0 = s.t; L = n; }
  }
  if (rec.L !== L) Object.defineProperty(rec, 'L', { value: L, configurable: true, writable: true, enumerable: false });
  const p = kepler(L.s, t - L.t0, BODIES[L.body].mu); return { body: L.body, ...p, nose: noseOf(s), roof: s.roof || [0, 0, 1], leg: L };
}

// What is on board: power, radio, wheels, seats
function kitOf(secs) {
  const n = {}; for (const s of secs) for (const i of s.items) { n[i.id] = (n[i.id] || 0) + 1; for (const k in i.side) n[k] = (n[k] || 0) + i.side[k]; }
  const sum = (t, q) => Object.keys(t).reduce((a, k) => a + (n[k] || 0) * t[k], 0) + every(p => p[q] || 0), every = f => secs.reduce((a, s) => a + s.items.reduce((q, i) => q + f(PARTS[i.id]), 0), 0);
  return { cap: sum(VOLT, 'volt'), use: sum(DRAW, 'draw'), sun: (n.sails || 0) + 8 * (n.truss || 0) + 2 * (n.annex || 0), flat: n.stamps || 0, rtg: (n.rtg || 0) + 10 * (n.prow || 0) + 45 * (n.millX || 0), probe: (n.probe || 0) + (n.chick || 0) + (n.annex || 0) + (n.prow || 0), guests: every(p => p.guests || 0), crewed: every(p => p.seats ? 1 : 0), seats: every(p => p.seats || 0), rock: every(p => p.rock || 0), gear: n.gear || 0, borer: n.borer || 0, drills: (n.drill || 0) + 12 * (n.millX || 0), millX: n.millX || 0, hose: n.hose || 0, wheels: n.wheels || 0, lab: n.lab || 0, relay: !!(n.whip || n.dish || n.lamp || n.prow), star: every(p => p.star && p.F ? 1 : 0), beds: every(p => p.beds || 0), visor: (n.visor || 0) + (n.prow || 0), reach: n.lamp || n.prow ? 1e18 : n.dish ? 7e12 : n.whip ? 5e9 : 1e8 };
}
// Radio: is there a clear line home, straight or through one relay ship? Earth has stations all round.
const gpos = (i, t) => add(xyz(absPos(BODIES[i], t)), BODIES[BODIES[i].star].gal), away = (body, q, t) => add(gpos(body, t), xyz(q));
function clearLine(a, b, t, ids) { const d = add(b, a, -1), l = dot(d, d); for (const i of ids) { if (i === HOME) continue; const c = add(gpos(i, t), a, -1), k = dot(c, d) / l; if (k > 0 && k < 1 && len(add(mul(d, k), c, -1)) < BODIES[i].R * 0.995) return false; } return true; }
const around = i => { const b = BODIES[i], p = BODIES[b.parent]; return [...new Set([i, ...(b.kids || []).map(k => k.i), ...(p ? [p.i, ...p.kids.map(k => k.i)] : [])])]; };
// Satellites with a job that are in a working orbit. body null means anywhere.
const inOrbit = q => { const b = BODIES[q.body], o = orbit(q, b.mu); return !q.landed && !q.trip && o.pe > b.floor && isFinite(o.ap) && o.ap < (b.soi || Infinity); };
const sats = (list, role, body, t) => (list || []).filter(r => { if (r.s.role !== role || r.s.placed || r.s.lost || r.s.dead) return false; const q = where(r, t); return !!q && (body == null || q.body === body) && inOrbit(q); });
// a Map maker needs a day around a world before its map is any use
const mapped = (list, body, t) => sats(list, 'map', body, t).some(r => t - (r.s.t - (r.s.met || 0)) >= 86400);
// the most level spot under this orbit, for a world that has been mapped
function flatUnder(f) {
  const b = f.b, u = f.up, w = unit(cross3(unit(f.orb.h), u)), at = (o, x, z) => { const E = east(o), N = cross3(E, o); return unit(add(add(o, E, x / b.R), N, z / b.R)); }; let best = null;
  for (let i = 0; i < 240; i++) { const a = i / 240 * TAU, o = turnZ(unit(add(mul(u, Math.cos(a)), w, Math.sin(a))), -f.spin), h = [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40], [250, 0], [-250, 0], [0, 250], [0, -250]].map(([x, z]) => rawHeight(b, ...at(o, x, z))), k = Math.max(...h) - Math.min(...h) + 6 * (Math.max(...h.slice(0, 5)) - Math.min(...h.slice(0, 5))) + (b.sea && Math.min(...h) < 5 ? 1e5 : 0); if (!best || k < best.k) best = { k, o }; }
  return best.k < 1e5 ? best.o : null;
}
const AIDS = new WeakMap(), aids = (f, role) => { let c = AIDS.get(f); if (!c || Math.abs(f.t - c.t) > 10 || c.body !== f.body || c.n !== f.others?.length) AIDS.set(f, c = { t: f.t, body: f.body, n: f.others?.length }); return c[role] ??= sats(f.others, role, f.body, f.t).filter(r => { if (role !== 'power') return true; const a = f.pos, d = add(xyz(where(r, f.t)), a, -1), k = clamp(-dot(a, d) / dot(d, d), 0, 1); return len(add(a, d, k)) > f.b.R * 0.998; }).length; };
function link(f) {
  if (f.trip) return { ok: false, why: 'Between stars' };
  if (f.body === HOME && f.alt < 1e8) return { ok: true, why: 'Linked' }; if (!f.free && f.pow < 1) return { ok: false, why: 'No power' };
  const t = f.t, k = f.kit, P = away(f.body, f, t), E = xyz(absPos(BODIES[HOME], t)), D = (a, b) => len(add(a, b, -1)), ears = f.ears || 1, near = around(f.body), far = D(P, E) > k.reach * ears; if (!far && clearLine(P, E, t, near)) return { ok: true, why: 'Linked' };
  for (const r of f.others) { const q = where(r, t), m = q && kitOf(r.s.secs); if (!m || !m.relay) continue; const Q = away(q.body, q, t), ids = [...near, ...around(q.body)]; if (D(P, Q) < Math.max(k.reach, m.reach) && D(Q, E) < m.reach * ears && clearLine(P, Q, t, ids) && clearLine(Q, E, t, ids)) return { ok: true, why: 'Via ' + r.name }; }
  return { ok: false, why: far ? 'Too far' : 'Blocked' };
}

class Flight {
  constructor(design, saved, t0 = 0, o = {}) {   // o.bay: 'yard' or 'hangar', o.show: parked in front of the hangar doors
    this.events = [];                 // drained by the UI: {type, ...}
    this.input = { turn: 0, pitch: 0, roll: 0 };   // +1: nose left, nose up, roll right
    this.rail = null; this.others = [];
    if (saved) {
      Object.assign(this, JSON.parse(JSON.stringify(saved))); this.warp = 0; this.gas ??= 0.6; this.gasCap ??= 0.6; this.data ??= []; this.crew ??= []; this.skill ??= {}; this.odo ??= 0; this.made ??= 0; this.roll ??= 0; this.lamps ??= true;
      if (!this.nose) { this.nose = noseOf(saved); this.roof = [0, 0, 1]; this.z = this.vz = 0; this.om = [0, 0, 0]; this.holdDir = [...this.nose]; this.node = null; if (this.landed) { this.spot = oldSpot(saved); this.rest = oldRest(saved); } }   // flat saves
      if (this.pow === undefined) { this.free = true; this.pow = this.kit.cap; } return;   // ships from before power existed never run flat
    }
    this.design = JSON.parse(JSON.stringify(design));
    this.secs = assemble(this.design, o.flat);
    for (const s of this.secs) if (s.mate) { const m = s.mate; if (!o.flat) { Object.assign(m.s, strip(new Flight(m.d, null, t0, { bay: 'yard' })), { launched: true, landed: false, count: null, thr: 0, label: m.name, said: { karman: 1, lift: 1, maxq: 1, mach: 1 } }); delete m.host; m.id = 'r' + Math.random().toString(36).slice(2, 10); m.t = t0; } delete m.d; }      // ships that start docked are whole ships already
    const gas = own(this.secs).reduce((a, s) => a + s.items.reduce((q, i) => q + (PARTS[i.id].gas || 0), 0), 0), up = dirAt(0, 0);
    Object.assign(this, { t: t0, gas, gasCap: gas, tgt: null, then: null, met: 0, body: HOME, x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, nose: up, roof: [0, 0, 1], om: [0, 0, 0], thr: 1, lvl: 0, sas: 'hold', holdDir: up, warp: 0, landed: true, launched: false, count: null, spot: up, rest: [up, [0, 0, 1]], az: 90, chute: 0, reef: 0, temp: 290, heat: 0, q: 0, gf: 1, maxQ: 0, said: {}, dead: null, node: null, auto: null, autoStep: 0, maxAlt: 0, been: {}, got: [], acc: 0 });
    Object.assign(this, { pow: this.kit.cap, net: 0, flat: false, data: [], crew: [], skill: {}, odo: 0, roll: 0, made: 0, drilling: false, lamps: true });
    if (o.bay ? o.bay === 'hangar' : this.plane) { this.spot = dirAt(o.show ? HANGAR[0] : RUNWAY.x0 + 130, RUNWAY.z); this.prone = true; this.rest = [east(this.spot), this.spot]; this.th = 0; this.bank = 0; this.thr = 0; }   // planes wait on the runway
    this.settle();
  }
  get plane() { return isPlane(this.secs); }
  get area() { return this.secs.reduce((a, s) => a + (s.wing || 0), 0); }
  get wind() { const s = this.secs, key = s.length + ':' + s[0].items.length + s[0].kgone; if (!this._w || this._w.key !== key) Object.defineProperty(this, '_w', { value: Object.assign(aero(s), { key }), configurable: true, writable: true, enumerable: false }); return this._w; }
  get kit() { const key = this.secs.length + ':' + this.secs[0].items.length + this.secs.map(s => s.mate ? s.mate.id : '').join(); if (!this._k || this._k.key !== key) Object.defineProperty(this, '_k', { value: Object.assign(kitOf(this.secs), { key }), configurable: true, writable: true, enumerable: false }); return this._k; }
  get sunlit() { const p = add(xyz(absPos(this.b, this.t)), this.pos), d = -dot(this.pos, unit(p)); return this.b.parent < 0 || d > 0 || this.r ** 2 - d * d > this.b.R ** 2; }
  // A core with nobody aboard dozes while the autopilot coasts, so the battery outlasts a long chase.
  get napping() { return !!(this.auto || this.then) && !this.kit.crewed && this.warp >= 3 && !this.thrusting && !this.puffing; }
  // speed every engine still aboard can add
  get punch() { return this.secs.reduce((a, s, i) => a + (!s.mate && s.F && s.fuel > 0 ? burns(s, massOf(this.secs.slice(i))).reduce((q, b) => q + b.dv, 0) : 0), 0); }
  // The wormhole borer. twin: the far mouth is aboard (its pair's name, once main.js has named it); pairs: how many this ship has opened.
  whyNotBore() { const o = this.orb; return !this.kit.borer ? 'No borer on board.' : this.twin ? 'Set down the mouth you carry first.' : (this.pairs || 0) >= this.kit.borer ? 'Each borer opens one wormhole. This one is spent.' : !this.launched || this.landed || this.trip ? 'Open it in space, in a steady orbit.' : !(o.pe > this.b.floor && o.e < 1) ? 'Get into a steady orbit first.' : this.lvl > 0 ? 'Cut the engine first.' : this.flat ? 'The batteries are flat.' : ''; }
  whyNotSet() { const o = this.orb; return !this.twin ? 'You carry no mouth.' : this.landed || this.trip ? 'Set it down in space, in a steady orbit.' : !(o.pe > this.b.floor && o.e < 1) ? 'Get into a steady orbit first. The mouth will stay in it.' : ''; }
  boreOn(run, dt) {
    if (this.boring) { if (this.whyNotBore()) this.boring = false; else { this.bore = (this.bore || 0) + run * dt / BORE.T; if (this.bore >= 1) { this.boring = false; this.bore = 0; this.pairs = (this.pairs || 0) + 1; this.twin = 'new'; this.ballast(BORE.m); this.events.push({ type: 'bored' }); } } }
    if (this.twin && !this.kit.borer) { this.events.push({ type: 'pinch', pair: this.twin }); this.twin = null; }      // the borer went with a dropped stage, and the mouth with it
  }
  ballast(m) { const s = this.secs.find(s => !s.mate && s.items.some(i => i.id === 'borer')); if (s) s.dry = Math.max(0.1, s.dry + m); }      // a mouth has weight, and the ship carries it
  setMouth() { if (this.whyNotSet()) return null; const pair = this.twin; this.twin = null; this.ballast(-BORE.m); this.rail = null; return pair; }
  // Through a wormhole: out of the other mouth `q` (as where() gives it), keeping the speed you had past the near one, `near`
  thread(near, q) {
    const rel = add(this.vel, vxyz(near), -1), out = len(rel) > 0.5 ? unit(rel) : this.nose; if (this.auto) this.setAuto(null); this.body = q.body; this.pos = add(xyz(q), out, BORE.out); this.vel = add(vxyz(q), rel); this.rail = null; this.node = null; this.tgt = this.tport = null; this.warp = 0; this.thr = this.lvl = 0; this.threaded = this.t + 20;
    const W = this.b; this.been['V' + W.star] = this.been['V' + this.body] = true; this.maxAlt = Math.max(this.maxAlt, 1e9); this.events.push({ type: 'thread', to: this.body });
  }
  // electricity, and the mill that lives off it
  power(dt) {
    this.tend(dt); const k = this.kit; this.wear(dt); if (this.free || !this.launched || this.trip || this.rules?.fuel) { this.pow = k.cap; this.net = 0; if (this.launched && !this.trip) this.boreOn(1, dt); return; }
    let sun = 0; if (k.sun || k.flat) { const d = len(add(xyz(absPos(this.b, this.t)), this.pos)); sun = Math.min(25, BODIES[this.b.star].lum * (1.496e11 / d) ** 2) * (0.25 * k.sun * (dt > 900 ? 0.55 : this.sunlit && !this.shell && (!this.inAir || this.landed) ? 1 : 0) + 0.03 * k.flat * (dt > 900 ? 0.55 : this.sunlit ? 1 : 0)); }
    const dig = this.drilling && (this.landed || k.rock > 0) && k.drills > 0, gen = this.fault?.k === 'volt' ? 0 : sun + 0.12 * k.rtg + 1.5 * aids(this, 'power') + 0.3 * k.star + (this.lvl > 0 ? 1 : 0), use = k.use * (this.napping ? 0.1 : 1) + (dig ? 0.4 * k.drills : 0) + (this.boring ? BORE.use : 0) + (Math.abs(this.roll) > 0.1 ? 0.3 : 0), run = Math.min(1, (this.pow + gen * dt) / (use * dt || 1));
    if (dig) { let n = 0.02 * k.drills * (1 + 0.2 * (this.skill.engineer || 0)) * run * dt; for (const s of tanksOf(this.secs)) if (!s.star) { const q = Math.min(n, s.cap - s.n); s.add(q); n -= q; this.made += q; } if (k.millX && n > 1e-9) { let m = n * 0.1; for (const s of tanksOf(this.secs)) if (s.star) { const q = Math.min(m, s.cap - s.n); s.add(q); m -= q; } n = m * 10; } resum(this.secs); if (n > 1e-6) { this.drilling = false; this.events.push({ type: 'say', text: 'Tanks are full. The mill has stopped.' }); } if (this.made > 0.5 && (this.body !== HOME || k.rock)) this.goal('mine'); }
    this.boreOn(run, dt);
    this.net = gen - use; this.pow = clamp(this.pow + this.net * dt, 0, k.cap);
    if (this.pow <= 0 && !this.flat) { this.flat = true; this.drilling = false; this.events.push({ type: 'say', text: k.crewed ? 'Batteries are flat. No radio until they charge.' : 'Batteries are flat. The core has gone to sleep.' }); } else if (this.flat && this.pow > k.cap * 0.03) { this.flat = false; this.sas = 'hold'; this.holdDir = [...this.nose]; this.events.push({ type: 'say', text: 'Power is back.' }); }
  }
  // Breakdowns, when the player asks for them: one at a time, more often while the engine works hard.
  wear(dt) {
    const q = this.fault, s = this.secs[0]; if (!this.launched || this.trip || this.dead) return;
    if (q) {
      if ((q.k === 'weak' || q.k === 'leak') && q.n !== this.secs.length) { this.fault = null; return; }      // it went away with the stage
      if (q.k === 'leak' && !this.rules?.fuel) s.fuel = Math.max(0, s.fuel - q.cap * dt / 1500); if (q.k === 'valve' && !this.rules?.fuel) this.gas = Math.max(0, this.gas - this.gasCap * dt / 900);
      if (q.mend != null && (q.mend += dt / this.mendTime) >= 1) { this.fault = null; this.events.push({ type: 'fixed', k: q.k }); } return;
    }
    if (!this.rules?.wear || this.landed || this.met < 20 || Math.random() > 1 - Math.exp(-dt / (aids(this, 'mend') ? 2 : 1) / (this.thrusting ? 400 : this.inAir ? 1500 : 2e5))) return;
    const can = [...(s.F && s.lit && s.fuel > 0 ? ['weak'] : []), ...(s.fuel > 1 ? ['leak'] : []), ...(this.gas > 0.05 ? ['valve'] : []), ...(this.kit.cap > 0 && !this.free ? ['volt'] : [])]; if (can.length) this.breakdown(can[Math.floor(Math.random() * can.length)]);
  }
  breakdown(k) { this.fault = { k, n: this.secs.length, cap: this.secs[0].fuel, mend: null }; this.warp = Math.min(this.warp, 0); this.events.push({ type: 'fault', k }); }
  get mendTime() { return (!this.kit.crewed || !this.crew.length ? 60 : this.skill.engineer ? 12 : 30) / (aids(this, 'mend') ? 2 : 1); }       // seconds: mission control by radio, a crew, or an engineer
  // Free play: put this ship somewhere else, in orbit or standing on the ground
  place(body, down, seed = 0) {
    const b = BODIES[body]; if (down && (b.gas || b.parent < 0)) return false;
    Object.assign(this, { body, trip: null, node: null, rail: null, tgt: null, tport: null, then: null, bring: null, topUp: null, dest: null, flow: null, auto: null, fly: null, fault: null, athr: false, rolling: false, drilling: false, roll: 0, count: null, launched: true, chute: 0, reef: 0, warp: 0, thr: 0, lvl: 0, temp: 290, heat: 0, q: 0, gf: 0, om: [0, 0, 0], sas: 'hold', placed: true, been: {} });
    for (const s of this.mates) s.mate.s.placed = true;
    const sun = unit(mul(xyz(absPos(b, this.t)), -1)), day = b.parent < 0 ? [1, 0, 0] : sun;
    if (down) {
      let best = null; for (let i = 0; i < 300; i++) { const h = k => { const v = Math.sin((seed + 1) * 91.7 + i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v) - 0.5; }, u = unit([h(1), h(2), h(3) * 0.7]); if (dot(u, day) < 0.35) continue; const d = turnZ(u, -this.spin); if (b.sea && rawHeight(b, ...d) < 5) continue;
        const e = east(d), n = cross3(d, e), z = height(b, ...d), at = [[e, 1], [e, -1], [n, 1], [n, -1]].map(([w, g]) => height(b, ...unit(add(d, w, g * 30 / b.R))) - z), steep = Math.max(...at.map(Math.abs)) / 30; if (!best || steep < best.steep) best = { d, steep }; if (steep < 0.02) break; }
      this.spot = best.d; this.prone = this.plane; const e = east(this.spot); this.rest = this.prone ? [e, this.spot] : [this.spot, cross3(this.spot, e)]; this.landed = true; this.settle(); return true;
    }
    const r = Math.max(b.floor + Math.min(5e3, b.R * 0.02), b.R + b.park), out = unit(square(day, [0, 0, 1])), ax = [0, 0, -1], U = add(mul(out, Math.cos(0.5)), cross3(ax, out), -Math.sin(0.5)), F = cross3(ax, U);
    this.landed = this.prone = false; this.pos = mul(U, r); this.vel = mul(F, Math.sqrt(b.mu / r)); this.nose = F; this.roof = ax; this.holdDir = [...F]; this.said = { ...this.said, karman: 1, lift: 1, maxq: 1, mach: 1 }; return true;
  }
  get asleep() { return this.flat && !this.kit.crewed; }
  drive(h) {                           // roll along the ground: W and S drive, A and D steer. The front is the ship's right side.
    const b = this.b, I = this.input, off = this.asleep || this.flat, want = off ? 0 : -I.pitch * 14; this.roll += clamp(want - this.roll, -5 * h, 5 * h); if (Math.abs(this.roll) < 0.02 && !want) this.roll = 0;
    const [n, d] = this.rest; if (I.turn && !off) this.rest = [n, spinAbout(d, n, I.turn * 0.7 * h)]; if (!this.roll) return;
    const l = this.roll * h, to = unit(add(this.spot, cross3(...this.rest), l / b.R)), at = q => height(b, ...q); if (b.sea && rawHeight(b, ...to) < 0 || Math.abs(at(to) - at(this.spot)) > Math.abs(l) * 0.8 + 0.01) { this.roll = 0; return; }
    this.spot = to; this.rest = [to, square(this.rest[1], to)]; this.odo += l; if (this.body !== HOME && Math.abs(this.odo) > 1000) this.goal('drive');
  }
  save() { const o = {}; for (const k in this) if (!['events', 'input', 'rail', 'others', 'eager', 'pick', 'sub', 'slide', 'buff'].includes(k)) o[k] = this[k]; return JSON.parse(JSON.stringify(o)); }
  get b() { return BODIES[this.body]; }
  get spin() { return (this.b.w || 0) * this.t; }           // how far this world has turned
  get pos() { return [this.x, this.y, this.z]; }
  set pos(p) { [this.x, this.y, this.z] = p; }
  get vel() { return [this.vx, this.vy, this.vz]; }
  set vel(p) { [this.vx, this.vy, this.vz] = p; }
  get right() { return cross3(this.nose, this.roof); }
  get r() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
  get alt() { return this.r - this.b.R; }
  get here() { return turnZ(unit(this.pos), -this.spin); }  // straight down from here, fixed to the ground
  ground(p) {
    if (p) return height(this.b, ...turnZ(unit(p), -this.spin)); const k = LAST;      // asked for several times each step, so keep the last answer
    if (k.x !== this.x || k.y !== this.y || k.z !== this.z || k.t !== this.t || k.b !== this.body) { k.h = height(this.b, ...turnZ(unit(this.pos), -this.spin)); k.x = this.x; k.y = this.y; k.z = this.z; k.t = this.t; k.b = this.body; } return k.h;
  }
  get agl() { return this.r - this.b.R - this.ground() - (this.prone || this.plane ? gearH(this.secs) : comOf(this.secs) - bottomOf(this.secs)); }
  get up() { return unit(this.pos); }
  get speed() { return Math.hypot(this.vx, this.vy, this.vz); }
  // velocity against the turning ground and air
  get air() { const w = this.b.w || 0, x = this.vx + w * this.y, y = this.vy - w * this.x, z = this.vz; return { x, y, z, v: Math.hypot(x, y, z) }; }
  get low() { return this.landed || (this.b.atm ? this.alt < 70e3 : this.agl < 15e3); }
  get vert() { return (this.x * this.vx + this.y * this.vy + this.z * this.vz) / this.r; }
  get lean() { return Math.asin(clamp(dot(this.nose, this.up), -1, 1)); }          // nose above the horizon
  get tip() { const u = this.up; if (this.landed && Math.hypot(dot(this.right, u), dot(this.roof, u)) < 0.03) return 0; return Math.atan2(-dot(this.right, u), dot(this.roof, u)); }   // + is right wing down
  get course() { const u = this.up, e = east(u), n = cross3(u, e), c = dot(this.nose, u), k = clamp((Math.abs(c) - 0.99) / 0.0095, 0, 1), d = k ? add(this.nose, this.roof, -Math.sign(c) * k) : this.nose, a = Math.atan2(dot(d, e), dot(d, n)); return (Math.round(a * 1e6) / 1e6 + TAU) % TAU; }   // compass heading, east is 90°
  get mass() { return massOf(this.secs); }
  get orb() { return orbit(this, this.b.mu); }
  get inAir() { return this.b.atm > 0 && this.alt < this.b.atm; }
  rho(alt = this.alt) { return airAt(this.b, alt); }
  get mach() { return this.inAir && this.alt < 90e3 ? this.air.v / soundAt(this.b, this.alt) : 0; }
  goal(id) { if (!this.got.includes(id)) { this.got.push(id); this.events.push({ type: 'goal', id }); } }
  say(id, text) { if (!this.said[id]) { this.said[id] = 1; this.events.push({ type: 'call', text }); } }

  // Pump-fed engines cannot idle: below their minimum they are simply off.
  get minThr() { return this.secs[0].minT || 0; }
  // how well a jet breathes: thin air chokes it, speed rams more in. Only Earth has oxygen.
  get breath() { if (this.body !== HOME || this.alt > 25e3) return 0; const M = this.air.v / soundAt(this.b, this.alt); return Math.pow(this.rho() / 1.225, 0.7) * clamp(1 + 0.4 * M - 0.1 * M * M, 0.2, 1.4); }
  // The Condor is far too strong for a small ship, so full throttle means full power or 5 g, whichever is less.
  get ease() { const s = this.secs[0]; return (this.fault?.k === 'weak' ? 0.6 : 1) * (s.soft && s.F ? Math.min(1, 5 * G0 * this.mass / (s.F + (s.mdsl - s.F) * clamp(this.rho() / 1.225, 0, 1))) : 1); }
  // The Kingfisher: a jet while there is air worth breathing, a rocket after that. s.air says which it is now, s.pick is the pilot's choice.
  airPush(s = this.secs[0]) { const F = s.duo * this.breath; return (this.fault?.k === 'weak' ? 0.6 : 1) * Math.min(F, 5 * G0 * this.mass); }
  changeOver() {
    const s = this.secs[0]; if (!s.duo) return; const g = G0 * this.mass, F = this.airPush(s), steep = this.auto === 'ascend' || !this.plane, need = steep ? g * (this.landed ? 1.25 : 1.15) : Math.max(this.drag * 1.05 || 0, g * 0.2), was = !!s.air;
    s.air = !(F > 0) ? s.pick === 'jet' && !this.auto : s.pick ? s.pick === 'jet' : !(this.auto === 'land') && F > need * (was ? 0.85 : 1);
    if (was !== s.air && this.launched && !this.landed && s.lit && this.lvl > 0) this.events.push({ type: 'call', text: s.air ? 'Jet mode' : 'Rocket mode' });
  }
  engineForce(thr = this.lvl) {        // kN right now
    const s = this.secs[0], p = clamp(this.rho() / 1.225, 0, 1); let F = 0;
    if (s.lit && s.fuel > 0) F += thr * ((s.F + (s.mdsl - s.F) * p) * this.ease * (s.air ? 1 - s.duoF / s.F : 1) + (s.air ? this.airPush(s) : 0) + (s.jet ? s.jet * this.breath : 0));
    if (this.solids) { const k = KB(s); F += (k.liquid ? thr : 1) * s.kn * k.F * (s.kl || 1) * (1 + (k.sl / k.isp - 1) * p); }
    return F;
  }
  get solids() { const s = this.secs[0]; return !!s.klit && s.kn > 0 && !s.kgone && s.kf > 0 && !!KB(s).F; }
  get sips() { return this.solids && !!KB(this.secs[0]).liquid; }        // side boosters that follow the throttle
  get thrusting() { const s = this.secs[0]; return (s.lit && (this.thr > 0 || this.lvl > 0) && s.fuel > 0 && (s.F > 0 || s.jet > 0 && this.breath > 0)) || this.solids && (!this.sips || this.thr > 0 || this.lvl > 0); }
  // ----- docking thrusters, other ships -----
  get puffing() { return this.gas > 0 && !!(this.input.tx || this.input.ty || this.input.tz); }
  puff(dt) {                           // tx: ahead, ty: left, tz: toward the roof; returns acceleration
    if (!this.puffing || this.landed) return [0, 0, 0];
    const F = 5, [x, y, z] = ['tx', 'ty', 'tz'].map(k => clamp(this.input[k] || 0, -1, 1)), a = F / this.mass;
    if (!this.rules?.fuel) this.gas = Math.max(0, this.gas - F * (Math.abs(x) + Math.abs(y) + Math.abs(z)) / (230 * G0) * dt); return mul(add(add(mul(this.nose, x), this.right, -y), this.roof, z), a);
  }
  get target() { return this.others.find(o => o.id === this.tgt) || null; }
  relative(rec = this.target) {        // the port we are heading for, seen from our nose
    const q = rec && where(rec, this.t); if (!q || q.body !== this.body) return null;
    const ss = rec.s.secs, A = { n: q.nose, f: q.roof }, away = add(this.pos, xyz(q), -1), all = portsOf(ss), com = comOf(ss); let port = this.tport?.id === rec.id && all.find(o => o.k === this.tport.k);
    if (!port && all.length) { port = all.reduce((a, o) => dot(inFrame(A, o.d), away) > dot(inFrame(A, a.d), away) + 1e-6 ? o : a); if (len(away) < 3000) this.tport = { id: rec.id, k: port.k }; }
    const o = port || { p: [0, topOf(ss), 0], d: [0, 1, 0] }, dir = inFrame(A, o.d), mine = own(this.secs), m = mine[mine.length - 1].y1 - comOf(this.secs), p = add(add(add(xyz(q), inFrame(A, add(o.p, [0, -com, 0]))), this.pos, -1), this.nose, -m), v = add(vxyz(q), this.vel, -1);
    return { ...state(p, v), p, w: v, v: len(v), d: len(p), q, off: angle(this.nose, mul(dir, -1)), dir, port, ports: all.length };
  }
  nextPort() { const all = this.target ? portsOf(this.target.s.secs) : []; if (all.length < 2) return; const i = all.findIndex(o => o.k === this.tport?.k); this.tport = { id: this.tgt, k: all[(i + 1) % all.length].k }; }
  hasPort(secs) { return secs === this.secs ? portsOf(secs).some(o => o.k === 'top') : portsOf(secs).length > 0; }   // we always dock nose first
  nearby(dt) {
    const rec = this.target; if (!rec || this.landed) return; const q = this.relative(rec); if (!q || q.q.landed || q.d > 3000) return;
    const to = toward(q.dir, mul(q.p, -1), 0.05 * dt), ax = cross3(q.dir, to), l = len(ax); rec.s.nose ||= noseOf(rec.s); rec.s.roof ||= [0, 0, 1];
    if (l > 1e-12) { const k = mul(ax, 1 / l), a = Math.asin(Math.min(1, l)); rec.s.nose = unit(spinAbout(rec.s.nose, k, a)); rec.s.roof = square(spinAbout(rec.s.roof, k, a), rec.s.nose); }   // it turns that port to face you
    if (!this.auto && q.d < 6 && q.off < 0.6 && q.v < 1.5 && q.port && !this.thrusting && this.hasPort(this.secs) && !(this.noDock > this.t)) {      // the ports pull gently and line the ships up
      const w = add(q.w, q.p, clamp(q.d * 0.15, 0.12, 0.5) / Math.max(q.d, 0.01)); this.vel = add(this.vel, w, Math.min(1, dt * 0.6)); this.rail = null; if (!this.input.turn && !this.input.pitch) { this.sas = 'tgt'; }
    }
    if (q.d < 1.6 && q.off < 0.4 && q.v < 1.5 && q.port && this.hasPort(this.secs) && !(this.noDock > this.t)) this.dock(rec, q);
    else if (q.d < 1.3 && q.v > 6) this.crash(`Hit ${rec.name} at ${q.v.toFixed(0)} m/s. Dock slower than 1 m/s.`);
  }
  dock(rec, q) {
    const brought = this.bring === rec.id; this.bring = null; let k = q.port.k, r = { id: rec.id, name: rec.name, s: { ...strip(rec.s), body: this.body, t: this.t, ...state(xyz(q.q), vxyz(q.q)), nose: q.q.nose, roof: q.q.roof } };
    while (k.includes('/')) { const i = k.indexOf('/'); r = reroot(r, k.slice(0, i)); k = k.slice(i + 1); }   // dock to the very ship whose port this is
    const port = portsOf(r.s.secs).find(o => o.k === k), c0 = comOf(this.secs), m1 = this.mass, m2 = massOf(r.s.secs), R = this.right, L = v => [dot(v, R), dot(v, this.nose), dot(v, this.roof)], at = { n: L(r.s.nose), f: L(r.s.roof) };
    const swing = (a, b) => { const x = cross3(a, b), l = len(x); if (l > 1e-9) for (const e of ['n', 'f']) at[e] = spinAbout(at[e], mul(x, 1 / l), angle(a, b)); };
    swing(unit(inFrame(at, port.d)), [0, -1, 0]);                       // latch straight, then settle on the nearest quarter turn
    const u = inFrame(at, Math.abs(port.d[1]) > 0.5 ? [0, 0, 1] : [0, 1, 0]), a = Math.round(Math.atan2(u[0], u[2]) / (TAU / 4)) * TAU / 4; swing(u, [Math.sin(a), 0, Math.cos(a)]); at.n = unit(at.n); at.f = square(at.f, at.n);
    const mine = own(this.secs), nose = [0, mine[mine.length - 1].y1, 0]; at.o = add(nose, inFrame(at, port.p), -1);
    this.pow += r.s.pow || 0; this.data.push(...(r.s.data || [])); r.s.data = []; this.crew.push(...(r.s.crew || []));
    this.secs.push(mateSec(r, at, 'top', k, this.t));
    this.vel = add(this.vel, q.w, m2 / (m1 + m2)); this.pos = add(this.pos, this.nose, comOf(this.secs) - c0);
    this.others = this.others.filter(o => o !== rec); this.tgt = this.tport = null; this.rail = null; this.om = [0, 0, 0]; this.thr = this.lvl = 0; this.input.tx = this.input.ty = this.input.tz = 0; this.sas = 'hold'; this.holdDir = [...this.nose]; this.auto = null; this.then = null;
    this.events.push({ type: 'dock', id: rec.id, name: rec.name, n: joined(this.secs), brought }); this.goal('dock'); if (rec.s.secs.some(s => s.items.some(i => PARTS[i.id].rock))) this.goal('rock'); if (joined(this.secs) > 2) this.goal('station');
  }
  get rough() {                        // gear that sticks out into the wind, unless a fairing covers it
    return this.wind.bump;
  }
  // The spent engine under a piece that has arrived: drop it, and the port behind it is free.
  get tail() { const l = own(this.secs); return this.mates.length > 0 && !this.landed && l.length > 1 && !l[1].F && l[0].items.some(i => PARTS[i.id].kind === 'engine'); }
  dropTail() { if (!this.tail) return false; this.thr = this.lvl = 0; if (this.secs[0].kn && !this.secs[0].kgone) this.secs[0].kgone = true; const s = this.secs[0], c0 = comOf(this.secs); this.secs.shift(); this.pos = add(this.pos, this.nose, comOf(this.secs) - c0); this.rail = null; this.gas = Math.min(this.gas, this.gasCap); this.events.push({ type: 'debris', sec: s, com: c0, y: s.my }, { type: 'stage', a: 'Separate' }); return true; }
  get mates() { return this.secs.filter(s => s.mate); }
  get mated() { const m = this.mates; return m[m.length - 1] || null; }
  get joined() { return joined(this.secs); }
  undock(id) {
    const s = id ? this.mates.find(q => q.mate.id === id) : this.mated; if (!s || this.landed) return null; if (this.shell) { this.events.push({ type: 'say', text: 'Open the fairing first.' }); return null; } if (this.inAir) { this.events.push({ type: 'say', text: 'Undock once you are above the air.' }); return null; }
    const c0 = comOf(this.secs), N = this.nose, F = { n: N, f: this.roof }, at = atOf(s), m = pourBack(s), rec = { id: m.id, name: m.name, s: m.s }, push = inFrame(F, portDir(m.k, this.secs)); this.secs.splice(this.secs.indexOf(s), 1);
    const n = inFrame(F, at.n), f = inFrame(F, at.f), p = add(add(add(this.pos, inFrame(F, at.o)), N, -c0), n, comOf(rec.s.secs)), d = comOf(this.secs) - c0; this.pow = Math.min(this.pow, this.kit.cap); this.crew = this.crew.filter(q => !rec.s.crew.includes(q));
    Object.assign(rec.s, { body: this.body, t: this.t, met: (rec.s.met || 0) + this.t - (m.t ?? this.t), ...state(p, add(this.vel, push, 0.25)), nose: n, roof: f, holdDir: [...n], landed: false, launched: true });
    this.pos = add(this.pos, N, d); this.vel = add(this.vel, push, -0.25); this.rail = null; this.others.push(rec); this.tgt = rec.id; this.tport = null; this.noDock = this.t + 40;
    this.events.push({ type: 'undock', rec }); return rec;
  }
  board(ids) {                         // seat the crew: this ship first, then the ones docked to it
    this.crew = [...ids]; let rest = ids.slice(kitOf(own(this.secs)).seats); for (const s of this.mates) { const n = kitOf([s]).seats; s.mate.s.crew = rest.slice(0, n); rest = rest.slice(n); }
  }
  takeOver(id, me) { return reroot({ ...me, s: strip(this) }, id); }      // fly another ship of the stack; me is { id, name } of this one
  moveCrew(id, q) {                    // someone floats through the hatch: into that ship, or back out of it
    const s = this.mates.find(k => k.mate.id === id); if (!s) return false; const away = s.mate.s.crew ||= [], back = away.includes(q), all = this.mates.flatMap(k => k.mate.s.crew || []), seats = kitOf(back ? own(this.secs) : [s]).seats;
    if ((back ? this.crew.length - all.length : away.length) >= seats) return false; s.mate.s.crew = back ? away.filter(k => k !== q) : [...away, q]; return true;
  }
  // ----- fairings and cargo -----
  get shell() { return shellIn(this.secs); }
  balance(c0) { if (this.landed) this.settle(); else this.pos = add(this.pos, this.nose, comOf(this.secs) - c0); }     // weight has moved: keep the ship itself where it was
  openShell() {
    const s = this.secs.find(q => q.shell); if (!s) return false; const q = s.shell, c0 = comOf(this.secs); delete s.shell; shed(s, q.m, q.y + q.h * 0.42); this.balance(c0); this.rail = null; this.warp = Math.min(this.warp, 2);
    this.events.push({ type: 'debris', shell: q, com: c0, y: q.y }, { type: 'stage', a: 'Open fairing' }); return true;
  }
  get holds() { return own(this.secs).flatMap(s => s.items.filter(i => i.load).map(i => ({ s, i }))); }
  get freight() { const o = {}; for (const { i } of this.holds) for (const k in i.load) if (i.load[k]) o[k] = (o[k] || 0) + i.load[k]; return o; }
  setDoors(v) { if (!this.holds.length) return false; if (v && (this.shell || this.q > 2)) { this.events.push({ type: 'say', text: this.shell ? 'Open the fairing first.' : 'Too much wind to open the doors. Slow down or climb.' }); return false; } this.doors = v; this.events.push({ type: 'doors', v }); return true; }
  spawn(name, design, set) {           // something we carried becomes a ship of its own
    const f = new Flight(design, null, this.t, { bay: 'yard' }), n = this.others.filter(o => o.name.startsWith(name)).length; Object.assign(f, { launched: true, thr: 0, body: this.body, placed: this.placed, label: n ? `${name} ${n + 1}` : name }); set(f); f.holdDir = [...f.nose]; f.pow = f.kit.cap;
    const rec = { id: 'r' + Math.random().toString(36).slice(2, 10), name: f.label, s: strip(f) }; this.others.push(rec); this.events.push({ type: 'release', rec }); return rec;
  }
  unload(k) {
    const h = this.holds.find(q => q.i.load[k]), L = LOADS[k], no = text => { this.events.push({ type: 'say', text }); return false; }; if (!h || !this.launched || this.dead) return false;
    if (L.role && (this.landed || this.inAir)) return no('Let it go in space, above the air.'); if (k === 'cart' && !this.landed) return no('Land first, then set the cart down.');
    if (k === 'crate' && !this.landed && !this.mated) return no('Crates go out on the ground, or into a ship you are docked with.'); if (this.landed && Math.abs(this.roll) > 0.1) return no('Stop first.');
    const tank = own(this.secs).find(s => s.cap - s.fuel > 0.05 && !isStar(s)); if (k === 'drum' && !tank) return no('Your tanks are full.');
    if (!this.doors && !this.setDoors(true)) return false;
    const c0 = comOf(this.secs); h.i.load[k]--; shed(h.s, L.m, h.i.y); if (k === 'crate') h.s.cargo--; if (k === 'drum') tank.fuel = Math.min(tank.cap, tank.fuel + 2); this.balance(c0); this.rail = null; const out = h.i.r + 2.2;
    if (k === 'drum') return no('2 t of propellant poured into your tanks.') || true;
    if (L.role) { this.spawn(L.name, [...(PARTS['x' + k] ? [{ id: 'x' + k }] : []), { id: 'chick' }, { id: 'cellS', side: { ...L.side } }], f => { f.role = L.role; f.pos = add(add(this.pos, this.nose, h.i.y - comOf(this.secs)), this.roof, out); f.vel = add(this.vel, this.roof, 0.6); f.nose = [...this.nose]; f.roof = [...this.roof]; f.landed = false; f.been = {}; }); this.goal('sat'); return true; }
    const d = this.prone ? this.right : this.rest ? turnZ(this.rest[1], this.spin) : this.roof, side = this.count2 = (this.count2 || 0) + 1, u = turnZ(this.up, -this.spin), go = turnZ(spinAbout(d, this.up, side * 0.9), -this.spin), spot = unit(add(u, go, (Math.max(...this.secs.map(s => s.r)) + 5 + Math.floor((side - 1) / 7) * 2.4) / this.b.R));
    if (k === 'cart') { this.spawn('Mail cart', [{ id: 'chick', side: { whip: 1 } }, { id: 'cell', side: { wheels: 4, stamps: 4 } }], f => { f.spot = spot; f.rest = [spot, square(go, spot)]; f.prone = false; f.settle(); f.been = {}; }); return true; }
    this.given ||= {}; const to = this.landed ? this.b.id : 'dock'; this.given[to] = (this.given[to] || 0) + 1; this.events.push({ type: 'crate', body: this.landed ? this.body : null, u: this.landed ? spot : null, name: this.mated?.mate.name }); if (this.landed && this.body !== HOME) this.goal('haul'); return true;
  }
  // ----- refuelling -----
  // Ships we can pump to and from: docked ones, and anything a Garden hose reaches. id null is this ship itself.
  get self() { return { id: null, secs: own(this.secs), g: this }; }
  get links() { return [...this.mates.map(s => ({ id: s.mate.id, name: s.mate.name, secs: [s], g: s.mate.s, deep: true })), ...this.near()]; }
  near(only) {
    if (this.trip || this.dead || !this.launched || this.landed && this.roll) return []; const out = [], mine = this.kit.hose, half = secs => (topOf(secs) - bottomOf(secs)) / 2;
    for (const r of this.others) {
      if (only && r.id !== only || r.s.body !== this.body && !r.L || r.s.secs.some(s => s.items.some(i => PARTS[i.id].rock))) continue; const q = where(r, this.t); if (!q || q.trip || q.body !== this.body || !!q.landed !== !!this.landed) continue;
      const d = len(add(xyz(q), this.pos, -1)); if (d > 600) continue; const gap = d - (this.landed ? 0 : half(this.secs) + half(r.s.secs)); if (gap > (this.landed ? 250 : 120) || !this.landed && len(add(vxyz(q), this.vel, -1)) > 3 || !(mine || kitOf(r.s.secs).hose)) continue;
      out.push({ id: r.id, name: r.name, secs: r.s.secs, g: r.s, rec: r, hose: true, q });
    } return out;
  }
  vessel(id) { return id === null ? this.self : this.links.find(v => v.id === id) || null; }
  // what: null when it started, or why it did not
  startFlow(from, to) {
    const a = this.vessel(from), b = this.vessel(to), who = v => v.id === null ? 'Your' : `${v.name}’s`; if (!a || !b) return 'Too far away. Dock, or bring a Garden hose close.'; if (this.thrusting) return 'Shut the engine off first.'; const A = aboard(a), B = aboard(b);
    const can = (n, cap, m) => A[n] > m && B[cap] - B[n] > m; if (!can('fuel', 'cap', 0.01) && !can('star', 'starCap', 0.01) && !can('gas', 'gasCap', 0.002)) return B.cap + B.starCap + B.gasCap === 0 ? `${b.id === null ? 'Your ship' : b.name} has no tanks.` : B.cap - B.fuel < 0.02 && B.starCap - B.star < 0.02 ? `${who(b)} tanks are full.` : `${who(a)} tanks are empty.`;
    this.flow = { from, to, n: 0, gas: 0 }; this.topUp = null; if (this.auto) { this.setAuto(null); this.events.pop(); } this.input.tx = this.input.ty = this.input.tz = 0; this.thr = 0; this.events.push({ type: 'flow', on: true, into: to, name: (from === null ? b : a).name }); return null;
  }
  stopFlow(why) { const q = this.flow; if (!q) return; this.flow = null; this.events.push({ type: 'flow', on: false, n: q.n, gas: q.gas, into: q.to, why }); }
  // Fly to a ship, dock or park beside it, and fill up. Null when it is under way, or why not.
  refuelFrom(id) {
    if (this.vessel(id)) return this.startFlow(id, null); const r = this.others.find(o => o.id === id), q = r && where(r, this.t); if (!q || q.body !== this.body) return 'It is around another world.'; if (this.landed || q.landed || this.orb.pe < this.b.floor) return 'Get to orbit first.'; const A = aboard({ secs: r.s.secs, g: r.s }), B = aboard(this.self);
    if (!(A.fuel > 0.01 && B.cap - B.fuel > 0.01) && !(A.star > 0.01 && B.starCap - B.star > 0.01)) return A.fuel + A.star > 0.01 ? 'Your tanks are full.' : `${r.name} has nothing to give.`;
    const ports = this.hasPort(this.secs) && this.hasPort(r.s.secs); if (!ports && !this.kit.hose && !kitOf(r.s.secs).hose) return 'One of the two ships needs a Garden hose, or both need a Letterbox port.';
    if (this.gasCap && this.gas <= 0) return 'Out of thruster gas, so it cannot get close.'; this.tgt = id; this.tport = null; this.node = null; this.setAuto('meet'); this.topUp = id; return null;
  }
  tend(dt) {                           // every step: keep pumping, or start once we have got there
    if (this.bring && this.launched && !this.landed && !this.auto && !this.then && !this.thrusting && this.orb.pe > this.b.floor) { const id = this.bring; this.tgt = id; this.tport = null; this.node = null; this.setAuto('meet'); this.events.push({ type: 'say', text: 'In orbit. Now on the way to the station.' }); }
    const q = this.flow; if (!q) { if (this.topUp && !this.auto && !this.then) { const id = this.topUp; this.topUp = null; if (this.vessel(id)) { const no = this.startFlow(id, null); if (no) this.events.push({ type: 'say', text: no }); } } return; }
    const a = this.vessel(q.from), b = this.vessel(q.to); if (!a || !b) return this.stopFlow('The ships drifted apart, so the hose let go.'); if (this.thrusting) return this.stopFlow('Pumping stopped because the engine lit.');
    const rec = (a.rec || b.rec), h = v => v.rec && v.q.landed ? comOf(v.secs) : 0, ha = h(a), hb = h(b), B = aboard(b);
    if (rec && !this.landed) { const w = add(vxyz((a.q || b.q)), this.vel, -1); if (len(w) > 0.01) { this.vel = add(this.vel, w, Math.min(1, dt)); this.rail = null; } }      // the hose holds the ships together
    const n = pour(a, b, false, Math.max(10, B.cap / 40) * dt) + pour(a, b, true, Math.max(2, B.starCap / 40) * dt), room = Math.max(0, B.gasCap - B.gas), g = Math.min(a.g?.gas || 0, room, Math.max(0.03, B.gasCap / 20) * dt); if (g > 0) { a.g.gas -= g; b.g.gas += g; }
    for (const [v, was] of [[a, ha], [b, hb]]) if (v.rec && v.q.landed && !v.g.prone) { const r = len(xyz(v.g)), k = 1 + (comOf(v.secs) - was) / r; v.g.x *= k; v.g.y *= k; v.g.z *= k; }      // its middle moves as the tanks fill
    q.n += n; q.gas += g; if (this.landed) this.settle(); this.gave = (this.gave || 0) + (this.landed || this.orb.pe < this.b.floor ? 0 : q.to === null ? -n : n); if (q.n > 1 && !(this.landed && this.body === HOME)) this.goal('refuel');
    if (n < 1e-6 && g < 1e-7) this.stopFlow();
  }
  get atBase() { return this.landed && this.launched && !this.dead && this.body === HOME && Math.hypot(...siteOf(this.here)) < 6e3 && rawHeight(this.b, ...this.spot) >= 0; }
  get wants() { return tanksOf(own(this.secs)).reduce((a, q) => a + q.cap - q.n, 0); }       // tonnes until everything is full
  refill() { if (!this.atBase) return 0; const n = this.wants; for (const q of tanksOf(own(this.secs))) q.add(q.cap - q.n); this.gas = this.gasCap; this.pow = this.kit.cap; this.flat = false; this.thr = this.lvl = 0; this.settle(); return n; }

  spool(dt) {
    this.changeOver();
    const s = this.secs[0], core = s.lit && s.fuel > 0 && (s.F || s.jet), sip = this.sips, want = (core || sip) && this.thr > 0 ? Math.max(this.thr, core ? s.minT : 0, sip ? KB(s).minT : 0) : 0;
    this.lvl = want === 0 && (s.F || sip) ? 0 : clamp(this.lvl + clamp(want - this.lvl, -0.9 * dt, 0.7 * dt), 0, 1);
  }
  sip1(s) { return s.air ? s.mdot * this.ease * (1 - s.duoF / s.F) + this.airPush(s) / (s.duoI * G0) : s.mdot * this.ease; }      // t/s at full throttle
  burn(dt) {
    const s = this.secs[0];
    if (s.lit && s.fuel > 0 && this.lvl > 0 && (s.F || s.jet) && !this.rules?.fuel) { let n = (this.sip1(s) + (s.jet ? s.jdot * this.breath : 0)) * this.lvl * dt; if (s.kn && !s.kgone && s.kf > 0 && !KB(s).F) { const q = Math.min(n, s.kf * s.kn); s.kf -= q / s.kn; n -= q; if (s.kf < 1e-9) { s.kf = 0; this.events.push({ type: 'kdry' }); } } s.fuel = Math.max(0, s.fuel - n); if (!s.fuel) { this.lvl = 0; this.events.push({ type: 'dry' }); } }
    if (this.solids) { const k = KB(s); s.kf = Math.max(0, s.kf - k.F * (s.kl || 1) * (k.liquid ? this.lvl : 1) / (k.isp * G0) * dt); if (!s.kf) this.events.push({ type: 'kdry' }); }
  }
  nextAction() {
    if (this.trip) return '';
    const s = this.secs[0], go = s.F || s.kn || s.jet;
    if (!this.launched) return this.prone ? 'Start engines' : this.count === null ? 'Start countdown' : 'Hold countdown';
    if (!s.lit && !(s.hold && s.klit) && go) return 'Ignite';
    if (s.kn && !s.kgone) return 'Drop boosters';
    if (this.shell && (!this.inAir || this.alt > 90e3)) return 'Open fairing';
    if (this.secs.length > 1 && !this.secs[1].mate) return go || !this.secs[0].shield ? 'Separate' : 'Drop heat shield';
    if (this.shell) return 'Open fairing'; if (s.chutes && !this.chute && this.b.atm) return 'Open canopy';
    return null;
  }
  pods(s) { const i = s.items.find(q => q.side.kettles), d = i.r + KB(s).r + 0.3, t = turnOf(i, 'kettles'); return Array.from({ length: s.kn }, (_, q) => { const a = q / s.kn * TAU + t; return { sec: goHome(s, true), x: Math.cos(a) * d, z: -Math.sin(a) * d }; }); }
  light(s) { s.lit = !(s.hold && !s.kgone); s.klit = true; }           // a held engine waits for its boosters to drop
  stage() {
    if (this.dead) return;
    const a = this.nextAction(), s = this.secs[0]; if (!a) return;
    this.rail = null;
    if (a === 'Start countdown') { this.count = 10; this.warp = 0; this.thr = 1; }
    else if (a === 'Start engines') { this.light(s); this.launched = true; this.met = 0; this.warp = 0; this.events.push({ type: 'liftoff' }); }
    else if (a === 'Hold countdown') { this.count = null; s.lit = s.klit = false; this.lvl = 0; }
    else if (a === 'Ignite') { this.light(s); this.warp = 0; this.lvl = 0; }
    else if (a === 'Open canopy') return this.openChute();
    else if (a === 'Open fairing') return this.openShell();
    else {
      if (s.shell && a !== 'Drop boosters') this.openShell();
      const c0 = comOf(this.secs), y = a === 'Drop boosters' ? s.ky : s.my;
      if (a !== 'Drop boosters') {
        const old = this.secs.shift(); this.lvl = 0;
        this.events.push(old.home && !old.mate ? { type: 'back', list: [{ sec: goHome(old), x: 0, z: 0 }], com: c0 } : { type: 'debris', sec: old, com: c0, y });
        const n = this.secs[0]; if (n.F || n.kn || n.jet) this.light(n);
      } else { s.kgone = true; if (s.hold && s.klit) s.lit = true; this.events.push(s.khome ? { type: 'back', list: this.pods(s), com: c0, y } : { type: 'debris', kettles: s.kn, kb: KB(s).id, com: c0, y }); s.y0 = Math.min(...s.items.map(i => i.y - i.h / 2)); }
      this.pos = add(this.pos, this.nose, comOf(this.secs) - c0);
      if (this.landed) this.settle();
      this.warp = Math.min(this.warp, 2);
    }
    this.events.push({ type: 'stage', a });
  }
  get flapping() { return this.launched && !this.landed && this.inAir && this.vert < -20 && this.secs.some(s => s.flaps); }   // air brakes swing out by themselves on the way down
  openChute() { if (this.secs.some(s => s.chutes) && !this.chute) { this.openShell(); this.chute = 1; this.events.push({ type: 'chute' }); return true; } return false; }
  settle(mark) {                       // stand on the ground and turn with it
    const a = this.spin, w = this.b.w || 0; if (mark) { const u = this.spot = this.here, n = turnZ(this.nose, -a), d = turnZ(this.roof, -a); this.rest = this.prone ? [square(n, u), u] : [u, square(d, u)]; }
    const r = this.b.R + height(this.b, ...this.spot) + (this.prone ? gearH(this.secs) : comOf(this.secs) - bottomOf(this.secs)), p = mul(turnZ(this.spot, a), r);
    this.pos = p; this.vel = [-w * p[1], w * p[0], 0]; this.om = [0, 0, 0]; this.nose = turnZ(this.rest[0], a); this.roof = turnZ(this.rest[1], a); this.holdDir = [...this.nose]; this.gf = 1; this.q = 0;
  }
  crash(why) {
    if (this.dead) return;
    this.dead = why; this.warp = 0; this.thr = this.lvl = 0; this.auto = null; this.events.push({ type: 'boom', why });
  }

  // ----- attitude -----
  heading() {                          // where the nose should point
    const w = this.low ? xyz(this.air) : this.vel, v = len(w), h = orbit(this, this.b.mu).h;
    switch (this.sas) {
      case 'pro': return v > 1 ? unit(w) : this.up;
      case 'retro': return v > 1 ? mul(w, -1 / v) : this.up;
      case 'up': return this.up;
      case 'nrm': return unit(h); case 'anti': return mul(unit(h), -1);
      case 'tgt': case 'stop': { const q = this.relative(); return !q ? this.holdDir : this.sas === 'tgt' ? unit(q.p) : q.v > 0.2 ? unit(q.w) : this.holdDir; }
      case 'node': return this.node ? unit(this.node.b) : this.holdDir;
      default: return this.holdDir;
    }
  }
  get miss() { return angle(this.nose, this.heading()); }
  // Flight director: where the nose should be, even when you fly by hand. It asks a ghost of this ship, flown by the autopilot, which can look but not touch.
  // Returns { d: direction, k: what for } or, for wings, { th: pitch, bank, k }. With nothing special to do it is the way you are going, or straight up. `only`: just what was asked for (autopilot, burn, a pointing mode).
  // `thr` is the throttle the autopilot would use right now, or undefined when it is up to you.
  guide(only) { if (this.dead) return null; const q = this.chute === 2 ? null : this.lead(only); return q || only ? q : this.plane && this.low ? { th: 0, bank: 0, k: 'level' } : this.low || this.landed ? { d: this.up, k: 'up' } : { d: unit(this.vel), k: 'pro', thr: this.orb.pe > this.b.floor ? 0 : undefined }; }
  burnThr() {                          // off until half the burn time is left, then full, easing off at the end
    const n = this.node, left = len(n.b), full = this.engineForce(1) / this.mass; if (n.used === 0 && n.t - this.t - Math.min(this.burnTime(left), 900) / 2 > 0) return 0;
    return angle(this.nose, unit(n.b)) < 0.12 ? clamp(Math.min(left / 1.5, 70) / Math.max(full, 0.01), 0.02, 1) : 0;
  }
  lead(only) {
    if (['takeoff', 'runway', 'cruise'].includes(this.auto)) return { th: this.th || 0, bank: this.bank || 0, k: this.auto, thr: this.thr };
    if (this.auto) return { d: this.heading(), k: this.auto, thr: this.thr };
    if (this.sas === 'node' || this.node && !this.low) return this.node ? { d: unit(this.node.b), k: 'node', thr: this.burnThr() } : null;
    const mode = !['hold', 'off'].includes(this.sas); if (only) return mode ? { d: this.heading(), k: this.sas } : null;
    const q = this.target && !this.landed && this.relative(), g = q && len(q.p) < 3000 && !this.plane ? { d: unit(q.p), k: 'tgt' } : this.phase(); return mode && !(g && 'th' in g) ? { d: this.heading(), k: this.sas, thr: g?.thr } : g;
  }
  phase() {                            // going up, coming down, or neither
    const b = this.b, wing = this.plane && this.body === HOME && this.alt < 40e3 && !(this.landed && !this.prone); let k;
    if (wing) { if (this.landed && this.launched && this.maxAlt > 300) return null; if (this.agl > 2850) this.aloft = 1; k = this.aloft ? 'runway' : 'takeoff'; }
    else {
      const s = this.secs[0], push = s.F || s.jet || s.kn && !s.kgone; if (this.landed) { if (this.launched && !push) return null; k = 'ascend'; } else { if (b.gas || this.orb.pe >= b.floor) return null; k = this.vert > 0 ? 'ascend' : 'land'; }
      if (k === 'ascend' ? !push : !push && !b.atm) return null;
    }
    let g = this._g; if (!g || g.auto !== k) { g = Object.create(this); const no = () => {}; Object.assign(g, { auto: k, autoStep: k === 'land' ? 1 : 0, autoN: this.secs.length, track: null, side: 0, wheel: 0, said: {}, events: [], then: null, stage: no, autoStage: no, openShell: no, openChute: no, setAuto: no, setWarp: no, planNode: no, crash: no, goal: no, say: no }); Object.defineProperty(this, '_g', { value: g, writable: true, configurable: true, enumerable: false }); }
    if (!this.launched) g.track = null; g.events.length = 0; g.sas = 'up'; g.th = g.bank = 0; g.thr = k === 'ascend' || k === 'takeoff' ? 1 : 0; const was = g.autoStep; g.pilot(0); if (g.autoStep !== was && g.auto) g.pilot(0); if (g.auto !== k) return k === 'ascend' ? { d: unit(this.vel), k: 'pro', thr: 0 } : null;
    return wing ? { th: g.th, bank: g.bank, k, thr: g.thr } : { d: g.heading(), k, thr: g.thr };
  }
  // How hard the wind turns the nose back to (above 0) or away from (below 0) where the ship is going.
  tipping(q) { const s = this.secs, W = this.wind; return q * Math.PI * W.R ** 2 * W.n * (comOf(s) - W.y) * 12 / (this.mass * W.L ** 2); }
  turnPower() {                        // engines swivel about 5°; otherwise small thrusters
    const L = topOf(this.secs) - this.secs[0].y0, m = this.mass, I = m * (L * L / 12 + 1.5);
    return clamp(0.087 * this.engineForce() * L / 2 / I, m < 60 ? 0.07 : 0.012, 0.35) * (1 + 0.06 * (this.skill.pilot || 0));
  }
  swing(dt) {                          // om holds the turn rates: nose up, nose left, roll right
    const [p, y, r] = this.om, w = add(add(mul(this.right, p), this.roof, y), this.nose, r), a = len(w) * dt; if (a < 1e-12) return;
    const k = unit(w); this.nose = unit(spinAbout(this.nose, k, a)); this.roof = square(spinAbout(this.roof, k, a), this.nose);
  }
  rotate(dt) {
    const w = this.air, rho = this.rho(), q = 0.0005 * rho * w.v ** 2, I = this.input;
    if (this.rolling) return this.taxi(dt, q, w.v);
    if (this.area && q > 1 && this.chute !== 2) return this.wingFly(dt, q, w);
    this.flown = 0;
    const A = this.turnPower(), top = this.mass < 60 ? 0.3 : 0.1; let want = [0, 0, 0], active = true;
    if (I.turn || I.pitch || I.roll) { want = [I.pitch * top, I.turn * top, I.roll * Math.max(top, 0.25)]; this.holdDir = [...this.nose]; if (this.sas !== 'off') this.sas = 'hold'; this.braking = true; }
    else if (this.sas === 'off') active = false;
    else if (this.sas === 'hold' && this.braking && len(this.om) > 0.004) this.holdDir = [...this.nose];
    else { this.braking = false; const T = this.heading(), c = cross3(this.nose, T), s = len(c), e = Math.atan2(s, dot(this.nose, T)); if (e > 1e-9) { const k = s > 1e-6 ? mul(c, 1 / s) : this.roof, v = Math.min(Math.sqrt(2 * A * e) * 0.6, top, e * 1.2); want = [dot(k, this.right) * v, dot(k, this.roof) * v, 0]; } }
    if (active) for (let i = 0; i < 3; i++) this.om[i] += clamp(want[i] - this.om[i], -A * dt * (i > 1 ? 3 : 1), A * dt * (i > 1 ? 3 : 1));
    if (rho > 0 && w.v > 5) {
      const s = this.secs, blunt = s[0].shield && !s[0].F, t = cross3(this.nose, mul(xyz(w), 1 / w.v)), W = this.wind, I0 = 12 / (this.mass * W.L ** 2), F = airOn(W, this.mach || 0, dot(this.nose, xyz(w)) < 0 ? 3 : 0.05, this.lvl > 0.05, comOf(s)), k = clamp(blunt ? -1.44 * q * W.R / this.mass : q * F.turn * I0, -1.2, 1.2) * dt, slow = Math.exp(-Math.min(4, q * F.damp * I0 / w.v) * dt);
      this.om[0] += dot(t, this.right) * k; this.om[1] += dot(t, this.roof) * k; this.om[0] *= slow; this.om[1] *= slow;
      if (!blunt && this.chute !== 2) { const o = clamp(q * F.off[1] * I0, -0.3, 0.3), p = clamp(q * F.off[0] * I0, -0.3, 0.3); this.om[0] += o * dt; this.om[1] -= p * dt; const j = (this.buff || 0) * 0.02 * dt; this.om[0] += j * Math.sin(this.met * 41); this.om[1] += j * Math.sin(this.met * 53 + 1); }      // lopsided drag pulls the nose round, and buffeting shakes it
      if ((blunt && q > 0.05) || this.chute === 2) this.om = mul(this.om, Math.exp(-1.5 * dt));
    }
    this.swing(dt);
  }
  // Wings in the wind. The computer turns your keys into turn rates, and holds pitch and bank when you let go.
  // A and D bank into a turn and level out again; Q and E roll freely.
  wingFly(dt, q, w) {
    const I = this.input, W = xyz(w), u = dot(W, this.nose), n = dot(W, this.roof), al = Math.atan2(-n, u), be = Math.atan2(dot(W, this.right), Math.abs(u) + 1), th = this.lean, ph = this.tip, g = this.b.mu / this.r ** 2, tail = this.secs.some(s => s.tail), W0 = this.wind, seat = W0.wing === null ? 0 : (comOf(this.secs) - W0.wing) / (0.25 * W0.L), slip = clamp((-seat - 0.5) / 0.7, 0, 1), heavy = clamp((seat - 1) / 1.5, 0, 1);      // wings far ahead of the weight want to swap ends, wings far behind it are slow to answer
    if (!this.flown) { this.th = th; this.bank = 0; } this.flown = 1;
    const cp = Math.cos(ph), ps = g * Math.tan(clamp(ph, -1.2, 1.2)) / Math.max(w.v, 40), ct = Math.cos(th), off = this.sas === 'off'; let P, R;
    if (I.pitch || off) { P = I.pitch * 0.5; this.th = th; } else P = clamp((this.th - th) * 1.6, -0.35, 0.35) / (Math.abs(cp) < 0.35 ? Math.sign(cp || 1) * 0.35 : cp);
    if (I.roll) { R = I.roll * 1.5; this.bank = ph; } else if (off) R = -I.turn * 0.8; else { if (Math.abs(this.bank) < 0.06) this.bank = 0; R = clamp(wrap((I.turn ? -I.turn * 0.8 : this.bank) - ph) * 2, -1.3, 1.3); }
    if (I.turn && !this.auto && !I.roll) this.bank = 0;
    if (!off) P += ps * Math.sin(ph) * ct;
    const lim = Math.min(0.25, 55 * this.mass / (q * this.area * 3.8)); P = clamp(P, (-0.1 - al) * 3, (lim - al) * 3);     // never past the stall, or past 5.5 g
    const Y = -be * 2 - (off ? 0 : ps * cp * ct), A = (0.07 + Math.min(3, q * 0.16) * (tail ? 1 : 0.3)) * dt * (1 - 0.5 * heavy) * (1 + 0.06 * (this.skill.pilot || 0)); if (slip) this.om[0] += Math.min(3, q * 0.16) * 14 * slip * clamp(al, -0.5, 0.5) * dt; [P, Y, R].forEach((v, i) => this.om[i] += clamp(v - this.om[i], -A * (i > 1 ? 1.6 : 1), A * (i > 1 ? 1.6 : 1)));
    this.holdDir = [...this.nose]; this.swing(dt); this.stall = al > 0.24;
  }
  taxi(dt, q, v) {                     // on the wheels: steer with A and D, and lift the nose once there is wind over the tail
    const u = this.up, I = this.input; let h = square(this.nose, u); h = spinAbout(h, u, (this.auto ? this.wheel || 0 : I.turn) * clamp(v / 5, 0, 1) * 0.5 / (1 + v / 25) * dt);
    const goal = this.auto ? this.th : I.pitch > 0 ? 0.2 : 0, a = this.lean; this.th = this.auto ? this.th : goal; const e = clamp(clamp(goal, 0, 0.2) - a, -0.15 * dt, 0.15 * dt * clamp(q / 1.5, 0, 1)), t = a + e;
    this.nose = unit(add(mul(h, Math.cos(t)), u, Math.sin(t))); this.roof = square(u, this.nose); this.om = [0, 0, 0]; this.bank = 0; this.flown = 1; this.holdDir = [...this.nose];
  }

  // ----- motion -----
  canRail() {
    if (this.trip) return false; if (this.landed || this.rolling || this.thrusting || this.puffing) return false;
    const f = this.b.floor, r = this.r; return r > f + 5 || (r > f && this.vert > 0);
  }
  maxWarp() {
    if (this.dead || this.count !== null) return 0; if (this.trip) return WARPS.length - 1;
    if (this.landed) return !this.thrusting ? FAST : 0;
    if (this.canRail()) return FAST; if (this.chute === 2 && !this.thrusting && this.agl > Math.max(60, -this.vert * 8)) return 4;   // hanging under a canopy: 50 times, then slow for the touchdown
    return this.auto && this.eager ? 3 : 2;
  }
  setWarp(i) { this.warp = clamp(i, 0, Math.min(this.maxWarp(), this.pick ?? 99)); }      // pick: no faster than this, chosen by hand while the autopilot flies
  // How fast the autopilot runs the clock. When eager it sets the speed itself, otherwise it only holds back what was chosen.
  pace(fast, most = 2) { this.setWarp(this.eager ? fast : Math.min(this.warp, most)); }
  skip(left) { let i = FAST; while (i && left < WARPS[i] * 0.6) i--; return i; }
  enter(L) {
    const s = cross(L); Object.assign(this, s); this.body = L.next; this.been['V' + L.next] = true; this.rail = null;
    this.events.push({ type: 'soi', body: L.next }); this.warp = Math.min(this.warp, 5);
    if (this.b.id === 'moon') this.goal('pipfly'); if (this.b.id === 'mars') this.goal('saffly'); if (this.b.id === 'jupiter') this.goal('jup');
  }
  // ---------- Passengers ----------
  get berth() { return kitOf(own(this.secs)).guests; }                          // how many can ride
  ride(n) { this.guests = clamp(Math.round(n), 0, this.berth); this.origin = this.body; return this.guests; }          // they get on here
  // Everyone gets off. Returns how many, and where they came from; null if they cannot here.
  alight() { const n = Math.min(this.guests || 0, this.berth); if (!n || !this.landed || this.dead || this.body === this.origin) return null; const from = this.origin; (this.ferried ||= {})[this.body] = (this.ferried[this.body] || 0) + n; this.guests = 0; return { n, from, to: this.body }; }
  // ---------- Between stars ----------
  // What stands in the way of crossing to world `to`, and how it would go. keep: save as much speed again for the way home.
  crossing(to, keep) {
    const s = this.secs[0], K = this.kit, W = BODIES[to], from = this.b.star, o = this.orb, D = len(starGap(from, W.star)), n = s.items.filter(i => PARTS[i.id].star && PARTS[i.id].F), F = n.reduce((a, i) => a + (PARTS[i.id].cross || PARTS[i.id].F) * clamp(i.t?.lim ?? 1, 0.4, 1), 0), ve = PARTS.tern.isp * G0, part = n.some(i => PARTS[i.id].quick) ? 0.85 : 0.98, need = [];
    const ask = (ok, t, fix) => need.push({ ok: !!ok, t, fix });
    ask(F, 'Star drive at the bottom', K.star ? 'Drop the stages below it first.' : 'Add a Tern, Godwit, Frigate or Shearwater.'); ask(s.fuel > 0.05 && s.items.some(i => PARTS[i.id].star && PARTS[i.id].fuel), 'Fusion fuel', 'Add Star jars, barrels or cisterns to the same stage.');
    ask(K.visor, 'Bow plate against dust', 'Put a Bow plate on the nose.'); const z = this.crew.length + Math.min(this.guests || 0, K.guests); ask(K.beds >= z, z ? `Cold beds for ${z}` : 'No crew, no beds needed', z > 12 ? 'Add a Sleeping deck, or let some passengers off.' : 'Add a Dormouse bay. Each one sleeps four.');
    ask(this.launched && this.canRail() && (o.pe > this.b.floor || o.e >= 1), 'A safe orbit to leave from', 'Get into orbit and cut the engine.');
    const m0 = this.mass, md = F / ve, v = ve * Math.log(m0 / (m0 - s.fuel * part)) / (keep ? 4 : 2), P = F && D ? this.course0(D, m0, v, ve, md) : null; return { need, ok: need.every(q => q.ok) && W.star !== from && W.parent === W.star && !!P, D, ...P };
  }
  course0(D, m0, v, ve, md) {          // speed up, coast, brake: worked out exactly from the rocket equation. Speeds stay so far below light that relativity is under 1%.
    if (!(v > 0)) return null; const m1 = m0 * Math.exp(-v / ve), m2 = m1 * Math.exp(-v / ve), ta = (m0 - m1) / md, tb = (m1 - m2) / md, xa = ve * (ta - m1 / md * Math.log(m0 / m1)), xb = ve * (m1 / md * Math.log(m1 / m2) - tb); if (xa + xb > D) return null;
    return { v, ta, tb, xa, xb, m0, m1, m2, ve, md, tc: (D - xa - xb) / v, T: ta + tb + (D - xa - xb) / v, burn: m0 - m2 };
  }
  depart(to, keep) {
    const c = this.crossing(to, keep); if (!c.ok) return false; const from = this.b.star, W = BODIES[to], dir = unit(starGap(from, W.star)); if (this.auto) this.setAuto(null);
    const { need, ok, ...P } = c, t1 = this.t + c.T, r = clamp(W.R * 4, W.floor + 5e4, W.soi * 0.35), at = xyz(relPos(W, t1)), out = unit(square(mul(at, -1), [0, 0, -1])), u = add(mul(out, Math.cos(-0.5)), cross3([0, 0, -1], out), Math.sin(-0.5));
    this.trip = { ...P, to, from, t0: this.t, dir, p0: add(xyz(absPos(this.b, this.t)), this.pos), fuel: this.secs[0].fuel, p1: add(at, u, r), u, r }; this.node = null; this.rail = null; this.tgt = null; this.body = from; this.secs[0].lit = true; this.sas = 'hold'; this.doors = false; this.sail(0); this.events.push({ type: 'depart', to }); return true;
  }
  get leg() { const q = this.trip; if (!q) return ''; const u = this.t - q.t0; return u < q.ta ? 'up' : u < q.T - q.tb ? 'coast' : 'brake'; }
  sail(dt) {
    const q = this.trip, u = Math.min(q.T, this.t + dt - q.t0), used = u - (this.t - q.t0); let x, v, m; const was = this.leg; this.t = q.t0 + u; this.met += used;
    if (u < q.ta) { m = q.m0 - q.md * u; v = q.ve * Math.log(q.m0 / m); x = q.ve * (u - m / q.md * Math.log(q.m0 / m)); }
    else if (u < q.T - q.tb) { m = q.m1; v = q.v; x = q.xa + q.v * (u - q.ta); }
    else { const w = q.T - u; m = q.m2 + q.md * w; v = q.ve * Math.log(m / q.m2); x = q.D - q.ve * (m / q.md * Math.log(m / q.m2) - w); }
    const far = x > q.D / 2, leg = this.leg, back = far; this.body = far ? BODIES[q.to].star : q.from; this.secs[0].fuel = Math.max(0, q.fuel - (q.m0 - m)); this.vel = mul(q.dir, v); this.pos = far ? add(q.p1, q.dir, x - q.D) : add(q.p0, q.dir, x);
    q.x = x; q.now = v; this.nose = mul(q.dir, back ? -1 : 1); this.roof = square(this.roof, this.nose); this.holdDir = [...this.nose]; this.om = [0, 0, 0]; this.lvl = leg === 'coast' ? 0 : 1; this.thr = 0; this.q = this.heat = 0; this.temp = 290; this.gf = this.lvl * q.md * q.ve / m / G0;
    if (was !== leg) this.events.push({ type: 'leg', leg }); if (u >= q.T) this.arrive(); return used;
  }
  arrive() {
    const q = this.trip, W = BODIES[q.to], F = cross3([0, 0, -1], q.u), v = Math.sqrt(W.mu / q.r); this.trip = null; this.warp = 0; this.lvl = this.gf = 0; this.body = q.to; this.pos = mul(q.u, q.r); this.vel = mul(F, v); this.nose = F; this.roof = [0, 0, -1]; this.holdDir = [...F]; this.maxAlt = Math.max(this.maxAlt, 1e9);
    this.been['V' + W.star] = this.been['V' + q.to] = true; this.events.push({ type: 'arrive', to: q.to, T: q.T }); this.goal(W.star ? 'star' : 'starback');
  }
  get state() { return state(this.pos, this.vel); }
  railStep(left) {
    const L = this.rail || (this.rail = leg(this.body, this.t, this.state));
    let t = this.t + left, end = t >= L.tEnd; if (end) t = L.tEnd;
    const p = kepler(L.s, t - L.t0, this.b.mu), used = t - this.t;
    Object.assign(this, p); this.t = t; this.met += used; this.acc = this.gf = this.q = 0; this.lvl = 0;
    if (this.warp <= 2) { this.rotate(used); this.nearby(used); if (!this.rail) return used; }
    else { this.om = [0, 0, 0]; if (this.sas !== 'off') { const h = this.heading(), a = angle(this.nose, h), k = 1.4 * used / WARPS[this.warp]; this.nose = a > k ? toward(this.nose, h, k) : [...h]; this.roof = square(this.roof, this.nose); } }      // swing round, never jump
    if (end) {
      if (L.type === 'exit' || L.type === 'enter') this.enter(L);
      else { this.rail = null; if (L.type === 'floor') { this.warp = 0; this.phys(0.02); this.events.push({ type: 'floor' }); } }
    }
    this.temp += (290 - this.temp) * (1 - Math.exp(-used / 60)); this.heat = Math.max(0, (this.temp - 290) / 1060);
    return used;
  }
  phys(dt) {
    this.rail = null;
    const b = this.b, s = this.secs[0], m = this.mass, S = this.area;
    if (this.chute === 1 && this.vert < 0 && this.alt < 9e3 && this.rho() > 0.004 && this.air.v < (b.rho0 < 0.1 ? 480 : 260)) { this.chute = 2; this.reef = 0; this.events.push({ type: 'open' }); }
    if (this.chute === 2) this.reef = Math.min(this.agl < 3000 ? 1 : 0.06, this.reef + dt * 0.12);
    this.rotate(dt); this.spool(dt);
    const F = this.engineForce(), a = F / m, jet = this.puff(dt), A = add(mul(this.nose, a), jet); this.acc = a; this.burn(dt);
    const kick = () => { const r = this.r, q = -b.mu / (r * r * r) * dt / 2, h = dt / 2; this.vx += q * this.x + A[0] * h; this.vy += q * this.y + A[1] * h; this.vz += q * this.z + A[2] * h; };
    kick();
    const rho = this.rho(), w = this.air, v = w.v; let D = [0, 0, 0]; this.drag = 0;
    if (rho > 0 && v > 0.01) {
      const shell = this.shell, L = crown(this.secs) - s.y0, R = Math.max(shell ? shell.r : 0, ...this.secs.map(z => z.r)), W = xyz(w), V = mul(W, 1 / v), aoa = angle(this.nose, V), M = v / soundAt(b, this.alt), tip = this.secs[this.secs.length - 1].items[0].id;
      const F = airOn(this.wind, M, aoa, this.lvl > 0.05, 0); let cda = F.back;
      const q = 0.0005 * rho * v * v; let up = 0;
      this.buff = clamp(q / 25, 0, 1.2) * (Math.exp(-(((M - 1) / 0.12) ** 2)) * (0.35 + Math.min(1, this.wind.step)) + (S ? 0 : clamp((Math.sin(aoa) - 0.12) * 5, 0, 1)));      // shocks dancing over the hull near the speed of sound, or air tearing off a hull that leans
      if (!S && F.side) { const n = add(mul(V, -1), this.nose, dot(V, this.nose)), l = len(n); if (l > 1e-6) D = add(D, n, q * F.side / m * dt / l / Math.max(1, 1 + q * F.side / m * dt / v)); }      // a hull that leans gets pushed sideways, like a hand out of a car window
      if (S) {                         // wings: lift across the wind, and the drag it costs
        const al = Math.atan2(-dot(W, this.roof), dot(W, this.nose)) + 0.035, foil = wingOn(S, al, M, this.agl), be = dot(V, this.right); up = q * foil.up / m; if (Math.abs(al) > 0.24) this.buff = clamp(q / 3, 0, 1);      // close to the ground the air cannot curl round the wingtips, so the wing drags less
        cda += foil.back + (this.brakes ? 9 : 0) + (this.secs.some(z => z.gear) && this.alt < 3e3 && v < 160 ? 2.5 : 0);
        const lift = square(this.roof, V), side = square(this.right, V); D = add(mul(lift, up * dt), side, -q * (L * R * 1.4 + 20) * be / m * dt);
      }
      if (this.doors && q > 3) { this.doors = false; this.events.push({ type: 'doors', v: false }, { type: 'say', text: 'The wind is picking up. The cargo doors have closed.' }); }
      if (this.flapping) cda += this.secs.reduce((a, z) => a + (z.flaps || 0), 0) * 9;
      if (this.chute === 2) { cda += this.secs.reduce((q, z) => q + z.chutes, 0) * 2600 * this.reef; const t = cross3(this.nose, mul(V, -1)), e = angle(this.nose, mul(V, -1)) / (len(t) || 1); this.om[0] += (dot(t, this.right) * e * 2 - this.om[0] * 2) * dt; this.om[1] += (dot(t, this.roof) * e * 2 - this.om[1] * 2) * dt; }
      const f = 1 / (1 + 0.0005 * rho * cda * v / m * dt); this.drag = q * cda; D = add(D, W, f - 1); this.vel = add(this.vel, D); this.q = q;
      if (q > this.maxQ) this.maxQ = q; else if (q < this.maxQ * 0.97 && this.maxQ > 10 && this.vert > 0 && !S) this.say('maxq', 'Max Q');
      if (M > 1 && (this.vert > 0 || S)) this.say('mach', 'Supersonic');
      const hardy = this.rules?.tough; if (hardy) ; else if (S ? q * Math.abs(Math.sin(aoa)) > 28 : q * Math.abs(Math.sin(aoa)) > 7 && L > 14) return this.crash(S ? 'The wings tore off. Slow down before you pull hard.' : 'The rocket turned too far sideways to the airflow and broke apart. Keep the nose close to the direction of travel while the air is thick.');
      const hs = 1.83e-4 * Math.sqrt(rho / R) * v ** 3, eq = Math.pow(hs / SIGMA + 290 ** 4, 0.25); this.temp += (eq - this.temp) * (1 - Math.exp(-dt / 5));   // Sutton-Graves heating, radiating skin
      this.heat = Math.max(0, (this.temp - 290) / ((s.shield && Math.cos(aoa) < -0.5 ? 3300 : 1350) - 290));
      if (hardy) this.heat = Math.min(this.heat, 0.95); if (this.heat > 1) return this.crash(`Burned up at ${Math.round(this.temp - 273)} °C. Fly the capsule alone, heat shield first.`);
    } else { this.q = 0; this.temp += (290 - this.temp) * (1 - Math.exp(-dt / 60)); this.heat = Math.max(0, (this.temp - 290) / 1060); }
    const felt = this.rolling ? 1 : len(add(A, D, 1 / dt)) / G0; this.gf += (felt - this.gf) * Math.min(1, dt * 6);
    if (this.gf > 25 && !this.rules?.tough) return this.crash(`Crushed at ${this.gf.toFixed(0)} g. ${this.acc > 12 * G0 ? 'The engine is too strong for a ship this light: use a smaller one, or lower its thrust limit.' : 'Come in at a shallower angle.'}`);
    if (this.slide) this.vel = add(this.vel, this.slide, dt);
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt; kick();
    if (this.node && (F > 0 || len(jet))) {
      const n = this.node; n.b = add(n.b, A, -dt); n.used += len(A) * dt;
      const left = len(n.b);
      if (left < Math.max(0.06, a * dt) || (n.used > n.dv * 0.6 && dot(n.b, n.u) < 0)) { this.thr = this.lvl = 0; this.node = null; if (this.sas === 'node') { this.sas = 'hold'; this.holdDir = [...this.nose]; } this.events.push({ type: 'nodedone' }); }
    }
    this.t += dt; this.met += dt;
    if (b.gas && this.alt < 0) return this.crash(`Crushed deep inside ${b.name}. There is no ground to land on.`);
    this.nearby(dt); if (b.amp) this.contact(dt); if (this.dead || this.landed) return;
    if (this.r > b.soi * 1.01) this.enter({ type: 'exit', body: this.body, next: b.parent, t0: this.t, tEnd: this.t, s: this.state });
    else for (const c of b.kids) { if (len(add(this.pos, xyz(relPos(c, this.t)), -1)) < c.soi) { this.enter({ type: 'enter', body: this.body, next: c.i, t0: this.t, tEnd: this.t, s: this.state }); break; } }
  }
  contact(dt) {
    if (this.r > this.b.R + this.b.amp * 1.4 + 300) return;
    const plane = this.secs.some(s => s.gear), n = this.b.id === 'moon' ? 'the Moon' : this.b.name; if (plane && (this.rolling || Math.abs(this.lean) < 0.6)) return this.wheels(dt, n);
    if (this.vert >= 0) return;
    const c = comOf(this.secs), lo = bottomOf(this.secs) - c, hi = topOf(this.secs) - c, w = this.secs[0].r, N = this.nose, R = this.right, D = this.roof;
    if (![[lo, w, 0], [lo, -w, 0], [lo, 0, w], [lo, 0, -w], [hi, 0, 0]].some(([l, x, y]) => { const p = add(add(add(this.pos, N, l), R, x), D, y); return len(p) < this.b.R + this.ground(p); })) return;
    const v = this.air.v, tol = (this.secs[0].legs ? 8 : 11) * (this.rules?.tough ? 5 : 1), tilt = angle(this.nose, this.up);
    if (v > tol) return this.crash(`Hit ${n} at ${v.toFixed(0)} m/s. Limit is ${tol} m/s.`);
    if (tilt > 0.6) return this.crash('Tipped over on touchdown. Land with the engine pointing down.');
    this.prone = false; this.touch(v);
  }
  wheels(dt, n) {                      // a plane meeting the ground
    const g = this.ground(), h = this.r - this.b.R - g - gearH(this.secs); if (h > 0) { if (h > 0.3) this.rolling = false; return; }
    const u = this.up, w = xyz(this.air), sink = -dot(w, u); if (this.b.sea && g <= 0) return this.crash('The plane came down in the sea.');
    if (!this.rolling) {
      const l = this.lean, t = Math.abs(this.tip); if (sink > (this.rules?.tough ? 25 : 5)) return this.crash(`Came down at ${sink.toFixed(0)} m/s. Wheels take 5. Lift the nose a little just before the ground.`);
      if (l < -0.09 || l > 0.35 || t > 0.3) return this.crash(t > 0.3 ? 'A wingtip hit the ground. Level the wings before you land.' : l < 0 ? 'The nose hit the ground first. Lift it before you touch down.' : 'The tail hit the ground first. Keep the nose lower.');
      if (this.air.v > 125) return this.crash('Touched down too fast for the tyres. Slow below 125 m/s.'); this.rolling = true; this.events.push({ type: 'touch', v: sink });
    }
    this.pos = mul(u, this.b.R + g + gearH(this.secs)); const H = square(this.nose, u), side = cross3(H, u); let f = dot(w, H), l = dot(w, side); l *= Math.exp(-4 * dt);
    const brake = this.brakes || this.thr === 0 ? 5.5 : 0.18; f -= clamp(f, -brake * dt, brake * dt); this.vel = add(add(add(this.vel, w, -1), H, f), side, l);
    if (sink < 0) this.vel = add(this.vel, u, -sink);
    if (Math.abs(f) < 0.3 && !(this.engineForce() / this.mass > 0.2)) { this.prone = true; this.rolling = false; this.touch(0); }
  }
  touch(v) {                           // standing still on the ground
    this.settle(true); this.landed = true; this.thr = this.lvl = 0; this.warp = 0; this.node = null; if (this.auto) this.setAuto(null); this.brakes = false;
    this.sas = 'hold'; this.hit = v; this.been['L' + this.body] = true;
    this.events.push({ type: 'land', body: this.body, wet: this.b.sea && rawHeight(this.b, ...this.spot) < 0, v, plane: this.prone });
    const cargo = this.secs.some(s => s.cargo), id = this.b.id;
    if (this.prone && this.onRunway && this.maxAlt > 300) this.goal('plane');
    if (this.body === HOME && this.maxAlt > 100e3) this.goal('home');
    if (this.body === HOME && this.been.L2) this.goal('pipback');
    if (this.b.star) this.goal('starland');
    if (cargo && id === 'moon') this.goal('pipland');
    if (cargo && id === 'mars') this.goal('safland');
  }
  get onRunway() { if (this.body !== HOME) return false; const [x, z] = siteOf(this.here); return x > RUNWAY.x0 - 20 && x < RUNWAY.x1 + 20 && Math.abs(z - RUNWAY.z) < RUNWAY.w / 2; }
  countdown(dt) {                      // clamps hold the rocket until thrust is confirmed
    const a = this.count, n = this.count = a - dt, s = this.secs[0];
    if (Math.ceil(a) !== Math.ceil(n) && n > 0) this.events.push({ type: 'count', n: Math.ceil(n) });
    const core = (s.F || s.jet) && !s.hold, sip = s.kn && KB(s).liquid; if (n < 3 && (core || sip) && !s.lit && !s.klit) { s.lit = !!core; s.klit = !!sip; this.events.push({ type: 'call', text: 'Ignition' }); }
    if (n > 0) return;
    this.count = null; this.light(s);
    if (this.engineForce() < this.mass * G0 * 1.03) { s.lit = s.klit = false; this.lvl = 0; this.auto = null; this.events.push({ type: 'abort' }); return; }
    this.launched = true; this.met = 0; this.landed = false; this.vel = add(this.vel, this.up, 0.02);
    this.events.push({ type: 'liftoff' }); this.say('lift', 'Liftoff');
  }
  advance(dt) {
    if (this.auto && this.eager && !this.sub && this.warp && this.warp < 4 && dt * WARPS[this.warp] > 0.07) {      // fast, but the pilot still looks every 0.07 s
      const n = Math.ceil(dt * WARPS[this.warp] / 0.07); this.sub = true; for (let i = 0; i < n; i++) this.advance(dt / n); this.sub = false; return;
    }
    if (this.dead) return; const began = this.t, I = this.input;
    if (this.trip) { this.auto = null; this.sail(dt * WARPS[this.warp]); this.pow = this.kit.cap; this.net = 0; this.flat = false; return; }
    if (this.asleep) { if (this.auto) this.setAuto(null); I.turn = I.pitch = I.roll = I.tx = I.ty = I.tz = 0; this.thr = 0; this.sas = 'off'; }
    if (this.auto) { I.turn = I.pitch = I.roll = 0; const w0 = this.warp; this.pilot(dt); if (this.auto && this.thr > 0) { const a = this.engineForce(1) / this.mass, air = this.drag / this.mass || 0, room = 16 * G0 - (this.vert < 0 ? air : 0), lo = this.secs[0].minT; if (a * this.thr > Math.min(room, 14 * G0)) this.thr = a * lo > room && air > 5 * G0 ? 0 : clamp(Math.min(room, 14 * G0) / a, lo, 1); } this.calm = this.warp < w0 ? 0 : (this.calm ?? 9) + dt; if (this.warp > w0 && this.calm < 1.2) this.warp = w0; } else if (this.athr) { if (this.cruises && this.sel?.spd) { this.floor = this.air.v < this.slowest * 1.08; this.autoThrust(Math.max(this.sel.spd, this.slowest * 1.15), Math.asin(clamp(this.vert / Math.max(20, this.air.v), -1, 1))); if (this.floor) this.thr = 1; } else this.athr = false; }      // it holds the controls until it is switched off
    const rolls = this.landed && this.launched && !this.prone && this.kit.wheels > 0, moving = rolls && (I.turn || I.pitch || this.roll); if (moving) this.warp = 0;
    if (this.warp > this.maxWarp()) this.warp = this.maxWarp();
    let left = dt * WARPS[this.warp], guard = 0;
    while (left > 1e-9 && !this.dead && guard++ < 400) {
      if (this.landed) {
        const h = this.thrusting || this.count !== null ? Math.min(left, 0.02) : moving ? Math.min(left, 0.1) : left; if (rolls) this.drive(h); this.t += h; left -= h; this.spool(h); if (this.thrusting) this.burn(h);
        if (this.launched) this.met += h; this.temp = 290; this.heat = 0; this.settle();
        if (this.count !== null) { this.countdown(h); continue; }
        const a = this.engineForce() / this.mass; if (!this.launched) continue;
        if (this.prone) { if (a > 0.35) { this.landed = false; this.rolling = true; } }
        else if (a > this.b.mu / this.r ** 2 * 1.02) { this.landed = false; this.vel = add(this.vel, this.up, 0.05); this.events.push({ type: 'liftoff' }); }
      } else if (this.canRail() && !(this.auto === 'land' && this.autoStep === 2 && this.miss > 0.02)) { left -= this.railStep(left); if (this.warp > this.maxWarp() || this.warp === 0) left = Math.min(left, 0.1); }      // coming in to land, it really turns
      else { const h = Math.min(left, 0.02); this.phys(h); left -= h; if (this.warp > 2 && this.warp > this.maxWarp()) { this.warp = 0; break; } }
    }
    if (this.t > began) this.power(this.t - began);
    const id = this.b.id; if (this.landed || this.dead) return;
    if (this.body === HOME) {
      const alt = this.alt; this.maxAlt = Math.max(this.maxAlt, alt); if (alt > 1000) this.goal('hop'); if (alt < 60e3 && this.secs.some(s => s.wing)) this.far = Math.max(this.far || 0, Math.hypot(...siteOf(this.here)));
      if (alt > 100e3) { this.goal('edge'); this.say('karman', 'Crossing one hundred kilometers. Welcome to space'); }
    }
    if ((id === 'moon' || id === 'earth') && this.canRail()) { const o = this.orb; if (o.pe > this.b.floor && o.ap < this.b.soi) { this.goal(id === 'moon' ? 'moonorb' : 'orbit'); if (id === 'earth' && Math.abs(o.inc - Math.PI / 2) < 0.14) this.goal('polar'); } }
  }

  // ----- burn planning -----
  path(n) { if (this.trip) return []; return predict(this.body, this.t, this.state, n); }
  planNode(t, pro, rad, nrm = 0) {     // forward, outward, and north of the orbit
    const legs = this.path(4), L = legs.find((l, i) => t <= l.tEnd || i === legs.length - 1 && l.type === 'loop'); if (!L) return null;
    const p = kepler(L.s, t - L.t0, BODIES[L.body].mu), f = unit(vxyz(p)), n = unit(cross3(xyz(p), f)), o = cross3(f, n), b = add(add(mul(f, pro), o, rad), n, nrm), dv = len(b);
    return this.node = { t, pro, rad, nrm, body: L.body, ...p, b, dv, u: mul(b, 1 / (dv || 1)), used: 0 };
  }
  nodeAfter(q = this.node) { return state(xyz(q), add(vxyz(q), q.u, q.dv)); }
  nodePath(n) { const q = this.node; return q ? predict(q.body, q.t, this.nodeAfter(), n) : []; }
  // plan the burn that tips our orbit into another one, at the place where the two cross
  planTilt(h2) {
    const mu = this.b.mu, o = this.orb, h = unit(o.h), H = unit(h2), dl = angle(h, H); if (this.landed || !isFinite(o.ap) || o.pe < this.b.R || dl > 3) return null;
    const X = unit(cross3(h, H)), u = this.up, f = cross3(h, u); let a = Math.atan2(dot(X, f), dot(X, u)); while (a < 0.05) a += Math.PI; if (a - Math.PI > 0.05) a -= Math.PI;
    let t = a / TAU * o.T, lo = Math.max(20, t - o.T * 0.3), hi = t + o.T * 0.3, F = q => dot(xyz(kepler(this, q, mu)), H); if (o.e < 0.5 && F(lo) * F(hi) < 0) for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (F(lo) * F(m) <= 0) hi = m; else lo = m; } else { let best = 1e99; for (let i = 1; i < 2000; i++) { const q = 20 + o.T * i / 2000, d = Math.abs(F(q)); if (d < best) { best = d; t = q; } } lo = hi = t; }
    t = (lo + hi) / 2; const p = kepler(this, t, mu), P = unit(xyz(p)), v = vxyz(p), vr = dot(v, P), flat = add(v, P, -vr), d = add(add(mul(cross3(H, P), len(flat)), P, vr), v, -1), w = unit(v), n = unit(cross3(P, w));
    return this.planNode(this.t + t, dot(d, w), dot(d, cross3(w, n)), dot(d, n));
  }
  burnTime(dv) { const s = this.secs[0]; if (!s.F) return Infinity; const ve = s.F / s.mdot, m = this.mass; return m * (1 - Math.exp(-dv / ve)) / (s.mdot * this.ease); }

  // ----- autopilot: 'ascend', 'node', 'land', 'meet', and 'takeoff', 'runway' for planes -----
  setAuto(mode) { if (this.trip) mode = null; if (this.plane && !this.chute && this.body === HOME && this.alt < 40e3 && !(this.landed && !this.prone)) mode = { ascend: 'takeoff', land: 'runway' }[mode] || mode; if (mode === 'orbit') mode = 'ascend'; this.auto = mode; this.autoStep = 0; this.floor = false; if (!mode) this.once = this.evened = false; if (mode !== 'node') this.then = null; this.input.tx = this.input.ty = this.input.tz = 0; this.autoN = this.secs.length; this.track = null; this.slide = this.down = null; if (this._look) this._look = null; this.anew = this.tries = 0; if (mode !== 'node') this.tilts = 0; this.brakes = false; this.wheel = this.side = 0; if (mode === null) { this.bring = null; this.fly = 0; this.godown = false; this.events.push({ type: 'autooff' }); if (this.eager && !this.canRail()) this.warp = 0; } else this.rail = null; }
  autoStage() {
    const s = this.secs[0];
    if (!s.lit && !(s.hold && s.klit) && (s.F || s.kn)) return this.stage();
    if (s.kn && !s.kgone && s.kf <= 0) return this.stage();
    if (s.lit && s.F && s.fuel <= 0 && this.secs.length > 1 && this.secs[1].F) return this.stage();
    // The boosters are gone and what they leave cannot hold the ship up: let it go while there is still height to use, if the next engine is a real one.
    if (this.auto === 'ascend' && s.lit && s.F && !this.solids && !this.landed && this.q < 4 && this.alt > (this.b.atm ? 3e4 : 500) && this.secs.length > 1 && this.secs[1].F) {
      const z = this.secs[1], u = this.up, vs = this.vert, fall = this.b.mu / this.r ** 2 - (dot(this.vel, this.vel) - vs * vs) / this.r, now = this.engineForce(1) / this.mass, then = z.F / (this.mass - massOf([s]));
      if (fall > 1 && now < fall * (vs < 100 ? 0.8 : 0.3) && then > Math.max(now * 2, fall * 0.7)) { this.events.push({ type: 'say', text: 'This engine is too weak to reach orbit. Dropping it for the next one.' }); return this.stage(); }
    }
  }
  // even at its lowest setting this engine would kill the crew: shut it down and bring them home
  crusher(full) {
    const s = this.secs[0]; if (this.rules?.tough || this.solids || !s.F || s.fuel <= 0 || full * s.minT < 20 * G0) return false;
    this.events.push({ type: 'say', text: 'The engine is too strong for a ship this light. Shutting it down before it crushes the crew.' }); this.thr = this.lvl = 0; this.setAuto(this.orb.pe > this.b.floor || this.orb.e >= 1 ? null : 'land'); return true;
  }
  steer(sinp, H) { const p = Math.asin(clamp(sinp, -1, 1)); this.sas = 'hold'; this.braking = false; this.holdDir = unit(add(mul(H, Math.cos(p)), this.up, Math.sin(p))); }
  pilot(dt) {
    const b = this.b, u = this.up, m = this.mass, g = b.mu / this.r ** 2, full = this.engineForce(1) / m, s = this.secs[0], vs = this.vert, vh = add(this.vel, u, -vs), h2 = dot(vh, vh);
    if (this.shell && this.launched && (!this.inAir || this.alt > 95e3)) this.openShell();
    if (this.auto === 'takeoff' || this.auto === 'runway') return this.pilotPlane(dt, u, m, g, vs);
    if (this.auto === 'cruise') return this.pilotCruise();
    if (this.auto === 'ascend') {
      if (!this.launched) { if (this.count === null) this.stage(); return; }
      this.autoStage(); const go = z => z.F > 0 && z.fuel > 0; if (!this.landed && !this.solids && !this.secs.some(z => !z.mate && go(z)) && this.orb.pe < b.floor) { this.events.push({ type: 'say', text: 'Out of fuel before orbit. Coming back down.' }); this.thr = this.lvl = 0; this.setAuto('land'); return; } this.pace(this.agl < 400 ? 0 : this.agl < 2500 ? 1 : this.inAir && this.q > 1 ? 2 : 3);
      if (!this.track) { const e = east(u), a = (this.az ?? 90) * Math.PI / 180; this.track = cross3(u, unit(add(mul(e, Math.sin(a)), cross3(u, e), Math.cos(a)))); }   // the orbit's axis, fixed at launch
      if (this.plane && !this.landed && !this.rolling && this.area && this.q > 1 && this.chute !== 2) {      // on its wings: turn to the heading, then climb steadily and not too fast for the thick air
        const w = xyz(this.air), v = Math.max(20, len(w)), H0 = unit(cross3(this.track, u)), t = square(w, u), e = Math.atan2(dot(cross3(t, H0), u), dot(t, H0)), ga = Math.asin(clamp(dot(w, u) / v, -1, 1)), al = Math.atan2(-dot(w, this.roof), dot(w, this.nose)), gd = Math.abs(e) > 0.25 ? 0.12 : v < this.slowest * 1.5 ? 0.15 : clamp(0.5 - (this.alt - 15e3) / 1e5, 0.12, 0.5);
        this.sas = 'hold'; this.brakes = false; this.th = clamp(al + gd + 0.7 * (gd - ga), -0.3, 0.8); this.bank = clamp(-e * 2.4, -0.8, 0.8); this.thr = clamp((45 - this.q) / 12, 0.05, 1); if (full * this.thr > 3 * G0) this.thr = clamp(3 * G0 / full, 0, 1); if (Math.abs(e) > 0.25 && v > 260) this.thr = Math.min(this.thr, 0.1); return;
      }
      const goal = b.R + (this.sel?.on === this.body ? this.sel.alt : b.park), w = xyz(this.air), alt = this.alt, H = unit(cross3(this.track, u));
      if (this.autoStep === 0) {                     // climb: tip over gently and follow the airflow
        const rel = this.landed ? 0 : this.agl, thick = b.atm && (alt < 62e3 || alt < 130e3 && this.secs.length === this.autoN || b.rho0 > 5 && this.q > 0.8); this.thr = 1;
        if (!thick && (b.atm || rel > 120)) { this.autoStep = 1; return; }
        if (vs < -30 && !this.landed && rel > 250) {      // called back up in the middle of a fall: stop falling first, tail to the wind
          const W = unit(w); this.sas = 'hold'; this.braking = false; this.holdDir = this.q > 2 && dot(W, u) < 0 ? toward(mul(W, -1), u, clamp(2.2 / this.q, 0.04, 0.3)) : u; this.thr = angle(this.holdDir, this.nose) < 0.5 ? 1 : 0; return;
        }
        const pull = Math.min(full, 3.8 * G0), hold = Math.acos(clamp((g - h2 / this.r + 0.2 * (pull - g)) / Math.max(pull, 0.1), 0, 1)) + clamp((pull / g - 2.2) / 0.4, 0, 1) * 2;      // never lean so far that the engine cannot hold the ship up
        const a = Math.min(rel < 250 ? 9 : hold, 1.3 * Math.pow(clamp((rel - 250 - (b.rho0 > 5 ? b.H * Math.log(b.rho0 / 0.6) : 0)) / 62e3, 0, 1), 0.54 + (s.soft || this.rules?.fuel ? 0.6 * clamp((1.7 - pull / g) / 0.4, 0, 1) : 0))); let d = add(mul(u, Math.cos(a)), H, Math.sin(a));
        const tip = this.launched && this.air.v > 15 && this.q > 0.1 ? Math.min(-this.tipping(this.q), 1.2) : 0, loose = tip > 0.4 || tip > this.turnPower() * 3;      // never lean out of the wind further than the engines can pull back
        if (this.q > 2 || loose) d = toward(unit(w), d, Math.min(this.q > 2 ? clamp(2.2 / this.q, Math.min(0.04, 4 / this.q), 0.3) : 3, loose ? Math.max(0.03, 0.6 * this.turnPower() / tip) : 3));
        this.sas = 'hold'; this.braking = false; this.holdDir = d;
        if (this.q > 28 && !this.solids) this.thr = 0.72; if (full * this.thr > 4.5 * g) this.thr = clamp(4.5 * g / full, s.minT, 1);      // small worlds need a gentle climb
        const soup = this.rho() > 5 ? 20 : 70; if (this.q > soup) this.thr = Math.min(this.thr, clamp(g * (1 + 3.5 * clamp((soup * 1.7 - this.q) / soup / 0.7, 0, 1)) / full, s.minT, 1));      // and thick air needs a slow one
      } else {                                       // steer to arrive level, at orbital speed, at the parking height
        const vt = Math.sqrt(b.mu * Math.max(0, 2 / this.r - 1 / goal)), need = Math.max(1, vt - this.speed), top = Math.min(full, 3.8 * G0), rise = 6 * (goal - this.r) / need ** 2, fair = 0.6 + 2 * vs / need, lift = g - h2 / this.r, soft = (s.soft || need > 300 || !b.atm) && rise > 0 && fair > 0 ? Math.max((fair + Math.sqrt(Math.max(0, fair * fair - 4 * rise * lift))) / (2 * rise), 1.8 * lift) : top,      // a strong engine eases off when the climb needs time
          easy = clamp(Math.min(top, soft) / Math.max(full, 0.1), Math.min(1, s.minT), 1), a = Math.max(full * easy, 0.1), ve = s.F ? s.F / s.mdot : 3000;
        const tgo = Math.max(6, m * (1 - Math.exp(-Math.hypot(need, vs) / ve)) / ((s.mdot * this.ease || 1) * easy)), eff = g - h2 / this.r, gap = add(mul(H, vt), vh, -1), side = add(gap, H, -dot(gap, H));
        if (soft / Math.max(full, 0.1) < s.minT * 0.9 && s.minT * full > 1.6 * g && vs > 0 && alt > Math.max(b.atm || 0, 90e3 * !!b.atm) && this.orb.ap >= goal && this.orb.ap < goal + 4e5 && this.orb.pe < b.floor) {      // it cannot throttle down enough for this climb: coast to the top and finish there
          const o = this.orb, at = kepler(this.path(1)[0].s, o.toAp, b.mu); this.thr = this.lvl = 0; this.planNode(this.t + o.toAp, Math.sqrt(b.mu / o.ap) - len(vxyz(at)), 0); this.auto = 'node'; return;
        }
        this.thr = easy; if (tgo < 25) this.pace(tgo < 4 ? 0 : tgo < 10 ? 1 : 2); if (tgo > 7) this.steer((6 * (goal - this.r) / tgo ** 2 - 4 * vs / tgo + eff) / a, unit(add(mul(H, Math.max(dot(gap, H), len(side), 1)), side)));
        if (this.speed >= vt) {
          this.thr = this.lvl = 0; this.events.push({ type: 'call', text: 'Engine cutoff. We are in orbit' }); const o = this.orb;
          if (o.pe > b.floor + 5e3) { if (this.once) { this.setAuto('land'); return; } this.auto = null; this.sas = 'pro'; this.events.push({ type: 'autodone' }); return; }
          const at = kepler(this.path(1)[0].s, o.toAp, b.mu); this.planNode(this.t + o.toAp, Math.sqrt(b.mu / o.ap) - len(vxyz(at)), 0); this.auto = 'node'; return;
        }
      }
      if (full * this.thr > 3.8 * G0) this.thr = clamp(3.8 * G0 / full, s.minT, 1);      // easy on the crew
      if (this.crusher(full)) return;
    } else if (this.auto === 'node') {
      if (this.crusher(full)) return; const n = this.node; if (!n) { if (this.then === 'land') { this.auto = 'land'; this.autoStep = 0; this.then = null; return; } if (this.then) { this.auto = 'meet'; this.autoStep = this.then; this.then = null; return; } if (this.once) { this.setAuto('land'); return; } this.auto = null; this.events.push({ type: 'autodone' }); return; }
      this.autoStage(); this.sas = 'node';
      const left = len(n.b), bt = this.burnTime(left), wait = n.t - this.t - Math.min(bt, 900) / 2, e = this.miss;
      if (wait > 0 && n.used === 0) {
        this.thr = 0; let w = 0; if (e < 0.05 || this.warp > 2) for (let i = WARPS.length - 1; i > 0; i--) if (wait - 12 > WARPS[i] * 0.6) { w = i; break; }
        if (!w && this.eager && wait > 25) w = 2; this.setWarp(w);
      } else { this.pace(bt > 25 ? 3 : bt > 10 ? 2 : bt > 4 ? 1 : 0, left > 300 ? 2 : 0); this.thr = e < 0.12 ? clamp(Math.min(left / 1.5, 70) / Math.max(full, 0.01), 0.02, 1) : 0; const z = this.secs[0]; if (!z.F || z.fuel <= 0 && !this.solids) { this.thr = 0; if (z.F && b.atm && !b.gas && this.orb.pe < b.floor && this.orb.e < 1 && this.orb.ap < b.R * 3) { this.lvl = 0; this.setAuto('land'); this.events.push({ type: 'say', text: 'Out of fuel before orbit. Coming back down.' }); return; } this.setAuto(null); this.events.push({ type: 'say', text: z.F ? 'Out of fuel, so the autopilot had to stop.' : 'No engine left to make this burn, so the autopilot had to stop.' }); } }
    } else if (this.auto === 'meet') this.pilotMeet(m, full);
    else if (this.auto === 'land') { this.pilotLand(b, u, m, g, full, vs, h2); if (this.sas === 'hold' && b.i === HOME && vs < 0 && this.q > 2.5) { const W = xyz(this.air), back = mul(W, -1 / (len(W) || 1)); if (angle(this.holdDir, back) > 5 / this.q) this.holdDir = toward(back, this.holdDir, 5 / this.q); } }      // never far off the wind while the air is thick
  }
  get slowest() { return Math.sqrt(this.mass * this.b.mu / this.r ** 2 / (0.0005 * Math.max(1e-6, this.rho()) * Math.max(1, this.area) * 0.95)); }   // speed that just holds it up, m/s
  // hold a climb rate, a direction over the ground and a speed
  aim(vs, dir, speed) {
    const u = this.up, w = xyz(this.air), v = Math.max(20, len(w)), ga = Math.asin(clamp(dot(w, u) / v, -1, 1)), gd = Math.asin(clamp(vs / v, -0.22, 0.3)), al = Math.atan2(-dot(w, this.roof), dot(w, this.nose)), t = square(w, u), e = Math.atan2(dot(cross3(t, dir), u), dot(t, dir));
    this.th = clamp(al + gd + 0.7 * (gd - ga), -0.3, 0.4); this.bank = ga < -0.9 && Math.cos(this.tip) > 0 ? this.tip : ga < -0.6 ? 0 : clamp(-e * 2.4, -0.6, 0.6); this.sas = 'hold';      // in a steep dive, stop rolling and pull up first
    this.autoThrust(speed, gd); this.brakes = v > speed + 18;
  }
  autoThrust(speed, climb) {
    const s = this.secs[0], v = Math.max(20, this.air.v), full = Math.max(1, s.duo ? this.engineForce(1) : s.jet * this.breath + s.F * this.ease), hold = (this.drag + this.mass * G0 * Math.sin(climb)) / full; this.thr = v > speed + 40 ? 0 : clamp(hold + (speed - v) * 0.06, 0, 1); if (this.thr < 0.03) this.thr = s.duo && v > speed + 2 ? 0 : 0.01;      // even idling, that engine is too strong to slow down on
  }
  get cruises() { return this.plane && !this.chute && this.inAir && !this.landed && !this.rolling && this.alt < 30e3; }
  // fly the numbers dialled in on the panel: sel is { spd, hdg, alt, vs }. Never slower than it can fly, never into the ground.
  pilotCruise() {
    const q = this.sel; if (!this.cruises || !q?.spd) return this.setAuto(null); this.pace(this.agl > 400 && Math.abs(q.alt - this.alt) < 150 && Math.abs(this.bank || 0) < 0.08 ? 2 : this.agl > 400 ? 1 : 0);
    const u = this.up, e = east(u), h = q.hdg * Math.PI / 180, slow = this.slowest, s = this.secs[0], dry = s.fuel <= 0, gap = q.alt - this.alt, v = this.air.v; this.floor = q.spd < slow * 1.15 || v < slow * 1.08;
    if (q.vs != null && (Math.abs(gap) < Math.max(40, Math.abs(this.vert) * 6) || gap * q.vs < 0 && q.vs)) q.vs = null;
    let vs = q.vs ?? clamp(gap * 0.08, -25, 25); if (v < slow * 1.25) vs = Math.min(vs, (v - slow * 1.05) * 0.6); if (dry) vs = -v * 0.1; if (this.agl < 150 && !dry) vs = Math.max(vs, (150 - this.agl) * 0.1);
    this.aim(vs, add(mul(e, Math.sin(h)), cross3(u, e), Math.cos(h)), Math.max(q.spd, slow * 1.15)); if (this.floor) this.thr = 1;
  }
  pilotPlane(dt, u, m, g, vs) {
    const v = this.air.v, slow = this.slowest, agl = this.agl; this.pace(this.landed || this.rolling || agl < 250 ? 0 : agl < 600 ? 1 : 2);
    if (this.auto === 'takeoff') {
      if (this.sel?.spd && this.cruises && agl > 250) { this.auto = 'cruise'; return; }
      if (!this.launched) return this.stage(); if (!this.secs[0].lit) this.stage(); if (this.landed || this.rolling) { this.track = square(this.nose, u); this.thr = 1; this.brakes = false; this.th = v > slow * 1.08 ? 0.17 : 0; return; }
      const dir = square(this.track || this.nose, u); if (agl < 2900) { this.aim(clamp((v - slow * 1.15) * 0.5, 2, Math.min(28, 3 + (3000 - agl) * 0.06)), dir, Math.max(150, slow * 1.7)); this.thr = 1; } else { this.aim((3000 - agl) * 0.06, dir, Math.max(190, slow * 2)); if (!this.said.cruise) { this.said.cruise = 1; this.events.push({ type: 'say', text: 'Level at 3 km. Steer any time to take over.' }); } }
      return;
    }
    if (this.landed) return; if (this.rolling) { const u2 = square(this.nose, u), E = east(u), to = unit(add(E, cross3(E, u), clamp((RUNWAY.z - siteOf(this.here)[1]) / 400, -0.12, 0.12))); this.wheel = clamp(Math.atan2(dot(cross3(u2, to), u), dot(u2, to)) * 4, -1, 1); this.th = 0; this.thr = 0; this.brakes = true; return; }
    // come round to the west end of the runway, line up, and fly down the slope
    const [x, z] = siteOf(this.here), dz = z - RUNWAY.z, d = RUNWAY.x0 + 380 - x, E = east(u), S = cross3(E, u), go = (a, c) => unit(add(mul(E, a), S, c)), final = Math.min(slow * 1.22, Math.max(slow * 1.1, 116)), side = this.side ||= Math.sign(dz) || 1;
    if (slow > 230 && agl > 5e3 && v < 1500) { this.aim(-60, go(1, 0), 250); this.thr = 0.01; this.brakes = false; return; }      // too high for the wings to carry it: glide down to thicker air first
    const tank = this.secs[0]; if (slow > 104 && agl > 200 && agl < 5e3 && tank.fuel > tank.cap * 0.08) {      // too heavy to touch down slowly enough for the tyres: let some fuel go first
      tank.fuel -= m * 0.004 * dt; if (!this.said.dump) { this.said.dump = 1; this.events.push({ type: 'say', text: 'Too heavy to land safely, so it is letting some fuel go.' }); } }
    if (this.autoStep === 0) this.autoStep = d > 12e3 && Math.abs(dz) < d * 0.35 ? 2 : 1;
    if (this.autoStep === 1) { const tx = RUNWAY.x0 - 17e3, tz = RUNWAY.z + side * 5500, far = Math.hypot(tx - x, tz - z), ace = !!this.secs[0].duo && far > 4e4, high = Math.max(1300, this.ground() + 1300, Math.min(ace ? 12e3 : this.alt, far * 0.07)); if (ace && agl > 3000) this.pace(3); if (far < 3500 || d > 14e3 && d < 6e4 && Math.abs(dz) < d * 0.3) this.autoStep = 2; this.aim(clamp((high - this.alt) * 0.06, ace ? -60 : -30, ace ? 40 : 14), go(tx - x, tz - z), Math.max(slow * 1.8, Math.min(ace ? 420 : 230, far / 60))); return; }
    if (d < -900 && agl > 25) { this.autoStep = 1; this.events.push({ type: 'say', text: 'Going round for another try.' }); return; }
    const slope = d * 0.0524, low = agl < 12, want = low ? -Math.max(1.4, agl * 0.3) : clamp((Math.min(1000, slope) - agl) * 0.12 - (agl > slope - 40 || d < 17e3 && slope < 1000 ? v * 0.0524 : 0), -14, 8);
    this.aim(want, go(1, clamp(-dz / 2600, -0.6, 0.6)), d > 9000 ? final * 1.25 : final); if (low) { this.thr = this.secs[0].duo ? 0 : 0.01; this.brakes = false; this.bank = clamp(this.bank, -0.08, 0.08); this.th = Math.max(this.th, 0.01); }
  }
  // closest approach to the target over a span, for the path starting at state p
  approach(p, t0, span, rec, N = 160) {
    const mu = this.b.mu, D = t => { const a = kepler(p, t - t0, mu), q = where(rec, t); return q ? Math.hypot(a.x - q.x, a.y - q.y, a.z - q.z) : 1e15; }; let b = 1e18, tb = t0;
    for (let i = 0; i <= N; i++) { const t = t0 + span * i / N, d = D(t); if (d < b) { b = d; tb = t; } }
    let a = Math.max(t0, tb - span / N), e = tb + span / N; for (let i = 0; i < 40; i++) { const m = a + (e - a) * 0.382, n = a + (e - a) * 0.618; if (D(m) < D(n)) e = n; else a = m; }
    return { t: a, d: D(a) };
  }
  meetTune(at, pro, rad, span, h0) {   // nudge a burn until it passes close to the target
    const rec = this.target, cost = (t, p, r, w) => { const n = this.planNode(t, p, r, w); return n && orbit(this.nodeAfter(n), this.b.mu).pe > this.b.floor + 2000 ? this.approach(this.nodeAfter(n), n.t, span, rec, 60).d : 1e18; };
    let w = 0, c = cost(at, pro, rad, w), T = this.orb.T;
    for (let h = h0; h > 0.01; h /= 2) for (let go = true, k = 0; go && k < 12; k++) { go = false; for (const [a, b, d, e] of [[h, 0, 0, 0], [-h, 0, 0, 0], [0, h, 0, 0], [0, -h, 0, 0], [0, 0, h * T / 4000, 0], [0, 0, -h * T / 4000, 0], [0, 0, 0, h], [0, 0, 0, -h]]) { const n = at + d < this.t + 30 ? 1e18 : cost(at + d, pro + a, rad + b, w + e); if (n < c - 0.5) { c = n; at += d; pro += a; rad += b; w += e; go = true; } } }
    this.planNode(at, pro, rad, w); return c;
  }
  pilotMeet(m, full) {
    const rec = this.target, q = rec && where(rec, this.t), no = why => { this.setAuto(null); this.node = null; this.events.push({ type: 'say', text: why }); };
    if (!q || q.landed || q.body !== this.body) return no('Your target must be in orbit around the same world.');
    const mu = this.b.mu, o = this.orb, to = orbit(q, mu), dist = len(add(xyz(q), this.pos, -1)), rv3 = add(vxyz(q), this.vel, -1), rv = len(rv3), full1 = Math.max(full, 0.1), I = this.input;
    I.tx = I.ty = I.tz = 0;
    if (this.autoStep === 6) this.autoStep = 0;
    if (this.autoStep === 0) {
      if (o.pe < this.b.floor || to.pe < this.b.floor || !isFinite(o.ap)) return no('Get into a stable orbit first.');
      const punch = this.punch; if (dist < 3000 && rv < 30 || dist < 30e3 && rv < 60 && punch > 400) { this.autoStep = 3; return; }      // close enough to go straight there
      const r1 = o.a, r2 = to.a, tilt = angle(o.h, to.h); if (tilt > Math.PI / 2) return no('That ship orbits the other way round.');
      if (tilt > 0.004 && dist > 30e3) { if (tilt > 0.6) return no(`That orbit is tilted ${Math.round(tilt * 180 / Math.PI)}° from yours. Launch on the same heading instead.`); this.planTilt(to.h); this.then = 6; this.auto = 'node'; return; }
      const u = this.up, gap = (Math.atan2(dot(xyz(q), cross3(unit(o.h), u)), dot(xyz(q), u)) + TAU) % TAU, n1 = TAU / o.T, n2 = TAU / to.T, Tt = Math.PI * Math.sqrt(((r1 + r2) / 2) ** 3 / mu), lead = Math.PI - n2 * Tt, rate = n2 - n1;
      let w = rate < 0 ? ((gap - lead) % TAU + TAU) % TAU / -rate : ((lead - gap) % TAU + TAU) % TAU / rate; const v1 = Math.sqrt(mu / r1);
      // or change how long our orbit takes, so that both of us are back at this spot after k rounds
      const behind = (TAU - gap) / TAU, p0 = kepler(this, 120, mu), rr = len(xyz(p0)), v0 = len(vxyz(p0)); let lap = null, life = this.kit.crewed || this.free || this.rules?.fuel || this.kit.sun + this.kit.flat + this.kit.rtg + this.kit.star > 0 ? Infinity : this.pow / (this.kit.use * 0.1 + 1e-9) * 0.8;
      for (const most of [clamp(punch * 0.2, 8, clamp(punch * 0.02, 300, 1200)), clamp(punch * 0.35, 8, 900)]) { if (lap && lap.ok && lap.t < life) break; for (const x of behind > 0.999 ? [0] : [behind, behind - 1]) for (let k = 1; k <= 40; k++) { const P = to.T * (1 + x / k), a2 = P > 0 && Math.cbrt(mu * (P / TAU) ** 2); if (!a2 || a2 < (rr + this.b.floor + 5e3) / 2 && a2 < o.a) continue; const dv = Math.abs(Math.sqrt(Math.max(0, mu * (2 / rr - 1 / a2))) - v0) * 2, q = { t: k * P, dv, a2, x, ok: dv <= most }; if (!lap || (q.ok && lap.ok ? q.t < lap.t : q.ok || !lap.ok && dv < lap.dv)) lap = q; } }
      if (w < 14 * o.T && !(lap && lap.ok && (Math.abs(r1 - r2) < 40e3 ? lap.t < w * 0.8 : w > life && lap.t < life))) { if (w < 90) w += TAU / Math.abs(rate) < 14 * o.T ? TAU / Math.abs(rate) : 90; this.meetTune(this.t + w, v1 * (Math.sqrt(2 * r2 / (r1 + r2)) - 1), 0, Tt * 1.35, 16); this.then = 1; }
      else {                                       // same height: stretch our orbit so the target comes round to us
        if (!lap) return no('No safe way to catch up from this orbit. Climb a little first.'); const at = this.t + 120;
        this.planNode(at, Math.sqrt(mu * (2 / rr - 1 / lap.a2)) - v0, 0); this.wait = at + lap.t; this.then = Math.abs(lap.x) < 0.003 ? 1 : 5;
      }
      this.auto = 'node'; return;
    }
    if (this.autoStep === 5) { const left = this.wait - this.t; if (left < o.T * 0.55) { this.autoStep = 1; return; } this.thr = 0; this.sas = 'pro'; this.setWarp(this.eager ? this.skip(left - o.T * 0.55 + 5) : left > 6e3 ? 5 : 4); return; }
    if (this.autoStep === 1) {                       // one small correction part way
      const c = this.approach(this, this.t, Math.min(o.T, 1e7) * 0.75, rec); this.thr = 0; this.tries = (this.tries || 0) + 1;
      if (c.d > (this.punch > 400 ? 6000 : 1500) && c.t - this.t > 500 && this.tries < 6) { this.meetTune(this.t + 90, 0, 0, (c.t - this.t) * 1.3, 8); if (this.node && this.node.dv > 0.1) { this.then = 1; this.auto = 'node'; return; } this.node = null; }
      this.tries = 0; if (c.d > 40e3 && (this.anew = (this.anew || 0) + 1) < 5) { this.autoStep = 0; return; }      // that pass is no use: plan again
      this.tca = c.t; this.autoStep = 2; return;
    }
    if (this.autoStep === 2) {                       // coast, then match speed at the closest point
      const stop = rv / full1 / 2 + 6, left = this.tca - this.t - stop; this.sas = 'stop'; const e = this.miss;
      if (left > 0 && !this.lvl && rv > 1) { this.thr = 0; this.setWarp(e > 0.1 && left < 400 ? 2 : this.eager && left > 60 ? this.skip(left - 30) : left > 900 ? 4 : left > 150 ? 3 : left > 20 ? 1 : 0); return; }
      this.setWarp(0); if (rv < Math.max(1.5, full1 * 0.05)) { this.thr = this.lvl = 0; this.autoStep = dist > 30e3 ? 0 : 3; return; }
      this.thr = e < (this.lvl > 0 ? 0.3 : 0.1) ? clamp(rv / full1 / 1.2, 0.02, 1) : 0; return;
    }
    const rel = this.relative(rec), port = this.hasPort(this.secs) && !!rel.port, d = rel.d, quick = this.gas * 230 * G0 / m * 0.2, near = clamp(quick * 300, 60, 800), mine = own(this.secs), L = mine[mine.length - 1].y1 - comOf(this.secs), P = add(rel.p, this.nose, L), dc = len(P) - L, s0 = this.secs[0], burnable = s0.F > 0 && s0.fuel > 0 && full > 0.02;
    // Far off, or too heavy for the thrusters: the main engine takes it to a spot in front of the port.
    if (this.autoStep === 3 && dist < 60e3 && burnable && (dc > near * 1.6 || rv > Math.max(0.9, quick * 1.5))) { this.autoStep = 4; this.lit4 = false; }
    if (this.autoStep === 4) {
      const w = add(P, rel.dir, L + (port ? near * 0.6 : 45)), D = len(w), left = this.punch, want = D < 10 ? 0 : Math.min(Math.max(0.6, D / 45), Math.sqrt(D * full1 * 0.5), Math.max(4, left * 0.12), 90), e3 = add(rv3, w, want / Math.max(D, 1)), e = len(e3), fine = Math.max(0.15, want * 0.04, full1 * Math.max(this.minThr, 0.02) * 0.15);
      if (!burnable || dist > 60e3) { this.thr = 0; this.autoStep = dist > 60e3 ? 0 : 3; return; }
      if (D < near * 0.5 && rv < fine + 0.15) { this.thr = this.lvl = 0; this.autoStep = 3; return; }
      if (!this.lit4 && e > Math.max(fine * 1.4, 0.3, want * 0.3)) this.lit4 = true; if (this.lit4 && e < fine) this.lit4 = false;
      this.sas = 'hold'; if (this.lit4) { if (e > fine * 2 || angle(this.holdDir, unit(e3)) < 0.5) this.holdDir = unit(e3); this.setWarp(0); this.thr = this.miss < (this.lvl > 0 ? 0.35 : 0.1) ? clamp(e / full1 / 1.2, 0.02, 1) : 0; if (!this.thr) this.setWarp(1); return; }
      this.thr = 0; if (rv > 0.5) this.holdDir = unit(rv3); const T = D / Math.max(want, 0.3); this.setWarp(this.lvl ? 0 : T > 60 && this.miss < 0.1 ? 3 : T > 20 ? 2 : 1); return;      // coast with the engine ready to brake
    }
    // close in on the thrusters: line up nose to nose, then ease forward
    const wait = port && this.noDock > this.t; this.thr = 0; this.sas = 'hold'; this.holdDir = d > 40 && !port ? unit(rel.p) : mul(rel.dir, -1); const hold = wait ? 14 : port ? 0 : 25;
    if (dist > 60e3) { this.autoStep = 0; return; } if (this.gas <= 0) return no('Out of docking gas.');
    if (!port && d < 40 && d > 12 && rv < 0.35) { this.events.push({ type: 'say', text: `Parked beside ${rec.name}. ${this.near(rec.id).length ? 'The hose reaches, so you can pump fuel.' : 'To dock, your ship needs a Letterbox port on its nose and theirs needs a free port. A Garden hose on either ship can move fuel without one.'}` }); this.setAuto(null); return; }
    const go = rel.off < 0.15 || d > Math.max(20, near) ? 1 : d < 10 && rel.off > 0.4 ? -0.5 : 0, thrift = clamp(quick, 0.12, 9), sp = port && !wait ? clamp(d * 0.02, Math.min(0.35, thrift), thrift) * go : clamp((d - hold) * 0.02, -1, thrift), w = add(rv3, rel.p, sp / d), g2 = 1 / Math.max(5 / m, 0.01) / 0.8, slack = 0.015 + 0.04 * Math.abs(sp), dead = v => Math.abs(v) < Math.max(0.25, slack * g2) ? 0 : clamp(v, -1, 1);
    I.tx = dead(dot(w, this.nose) * g2); I.ty = dead(-dot(w, this.right) * g2); I.tz = dead(dot(w, this.roof) * g2); this.setWarp(this.eager ? d > 400 ? 3 : d > 60 ? 2 : d > 8 ? 1 : 0 : d > 300 ? 2 : d > 40 ? 1 : 0);
  }
  // ----- coming down on the landing pad -----
  get onPad() { if (this.body !== HOME || !this.landed) return false; const [x, z] = siteOf(this.here); return Math.hypot(x - LANDING.x, z - LANDING.z) < LANDING.r; }
  get padOff() { const [x, z] = siteOf(this.here); return Math.hypot(x - LANDING.x, z - LANDING.z); }
  // where the landing autopilot goes: the landing pad at home, a base of yours elsewhere, or nowhere special
  get spotTo() { return this.body === HOME ? this.plane ? dirAt(RUNWAY.x0 - 15e4, RUNWAY.z) : dirAt(LANDING.x, LANDING.z) : this.mark && this.mark.body === this.body ? this.mark.u : null; }
  get spotName() { return this.body === HOME ? this.plane ? 'the runway' : 'the landing pad' : this.mark?.name || 'the base'; }
  toPad() { const u = this.up, d = add(turnZ(this.spotTo, this.spin), u, -1), f = add(d, u, -dot(d, u)); return mul(f, this.b.R); }      // along the ground, in metres
  // How long until the canopy is fully open, and how far from the pad that will be, with nothing but air and gravity.
  drop0() {
    const b = this.b, W = b.w || 0, m = this.mass, R = Math.max(...this.secs.map(z => z.r)), base = Math.PI * R * R * 1.35 + this.rough, n = this.secs.reduce((q, z) => q + z.chutes, 0), end = b.R + (n ? 3000 : 1500); let p = this.pos, v = this.vel, r = this.r, t = 0;
    while (r > end && t < 2000) {
      const alt = r - b.R, h = alt > 90e3 ? 2 : alt > 40e3 ? 0.7 : 0.4, ax = v[0] + W * p[1], ay = v[1] - W * p[0], az = v[2], V = Math.hypot(ax, ay, az), G = -b.mu / r ** 3, rho = airAt(b, alt), k = 0.0005 * rho * (base + (n && alt < 9e3 && V < 260 ? n * 156 : 0)) * V / m, K = -k / (1 + k * h);
      v = [v[0] + (G * p[0] + K * ax) * h, v[1] + (G * p[1] + K * ay) * h, v[2] + (G * p[2] + K * az) * h]; p = add(p, v, h); r = len(p); t += h;
    }
    const u = unit(p), d = add(turnZ(this.spotTo, W * (this.t + t) % TAU), u, -1); return { t, e: mul(add(d, u, -dot(d, u)), b.R) };
  }
  // The autopilot rehearses its own landing with a copy of the ship, a piece each frame, to learn where a burn at time `at` would put it.
  rehearse(at) {
    const q = this._look; if (!q || q.at !== at) {
      const s = this.save(), dt = at - this.t; if (dt > 0) Object.assign(s, kepler(this, dt, this.b.mu), { t: at }); const g = new Flight(null, s); g.eager = true; g.blind = true; g.auto = 'land'; g.autoStep = 0; g.nose = mul(unit(xyz(g.air)), -1); g.roof = square(g.up, g.nose); g.om = [0, 0, 0]; g.pow = g.kit.cap;
      Object.defineProperty(this, '_look', { value: { at, g, n: 0, u: g.up }, configurable: true, writable: true, enumerable: false }); return null;
    }
    const g = q.g; const deep = this.b.atm > 3e5, stop = api.slice ? performance.now() + api.slice : 0;      // in the game each piece may take only so long, or the picture stutters
    for (let i = 0; i < 40 && !q.end && !(stop && i && performance.now() > stop); i++) { g.advance(deep ? 0.1 : 0.05); g.events.length = 0; if (g.dead || ++q.n > (deep ? 3e4 : 9000)) q.end = 2; else if (g.landed || !g.auto || g.chute === 2 && g.agl < 3000 || g.plane && g.alt < 32e3 && g.air.v < 1500) q.end = 1; }
    return q.end ? { ok: q.end === 1, u0: q.u, u: g.up, t: g.t, at } : null;
  }
  // When to start the burn so that it ends on the pad. Returns true once it is time.
  timed() {
    const b = this.b, mu = b.mu, W = b.w, o = this.orb, d = this.down ||= { n: 0, at: this.t }, h = unit(o.h), goal = t => turnZ(this.spotTo, W * t % TAU);
    if (d.go) { if (this.t >= d.go) return true; this.thr = 0; this.sas = 'retro'; const left = d.go - this.t; this.setWarp(left > 40 && this.miss > 0.1 && this.warp < 3 ? 2 : this.skip(left - 8)); return false; }
    if (o.e > 0.08 && b.i === HOME && !d.n && !this.evened) {      // a long oval always comes down near its low point, wherever the pad is: make it round first
      let at = 240, lo = Infinity; for (let x = 240; x < o.T + 240; x += o.T / 720) { const l = len(xyz(kepler(this, x, mu))); if (l < lo) { lo = l; at = x; } } const v = len(vxyz(kepler(this, at, mu))), dv = v - Math.sqrt(mu / lo);
      if (this.punch > dv + (this.secs[0].soft ? 3000 : 300)) { this.setAuto('node'); this.planNode(this.t + at, -dv, 0, 0); this.evened = true; this.then = 'land'; this.events.push({ type: 'say', text: `Making the orbit round first, so that it can reach ${this.spotName}.` }); return false; }
    }
    this.thr = 0; this.sas = 'retro'; this.setWarp(0); const r = this.rehearse(d.at); if (!r) return false; if (!r.ok) { d.go = this.t; return true; }
    const turn = (v, a) => spinAbout(v, h, a), swing = (a, c) => { const x = Math.atan2(dot(cross3(a, c), h), dot(a, c)); return x < 0 ? x + TAU : x; }, arc = swing(r.u0, r.u), took = r.t - r.at, side = u => dot(cross3([0, 0, 1], u), h), push = Math.abs(side(r.u)) > 0.03 ? dot(r.u, h) / side(r.u) : 0, off = at => { const p = unit(xyz(kepler(this, at - this.t, mu))), G = goal(at + took); return add(add(turn(p, arc), h, push * side(G)), G, -1); };      // push: the air turns with the world and carries the ship sideways
    if (!d.n) {                                     // look ahead for a pass over the pad
      const K = this.kit, life = K.crewed || this.free || this.rules?.fuel || K.sun + K.flat + K.rtg + K.star > 0 ? Infinity : this.pow / (K.use * 0.1 + 1e-9) * 0.7, end = Math.min(26 * 3600, Math.max(life, o.T)), near = 8e3 / b.R, V = o.v || len(this.vel), punch = this.punch, spare = Math.max(0, b.i !== HOME ? Math.min(400, (punch - V * (b.atm ? 1.5 : 3)) * 0.4) : Math.min(1200, this.secs[0].soft ? (punch - V - 2500) * 0.5 : (punch - 250) * 0.7)), wide = this.tilts ? near : Math.max(near, spare / V), st = Math.min(o.T, end) / 400; let best = null;
      for (let x = 30, a = 9, c = 9; x < end; x += st) { const e = len(off(this.t + x)); if (c < a && c <= e) { let lo = x - 2 * st, hi = x; for (let i = 0; i < 30; i++) { const m1 = lo + (hi - lo) * 0.4, m2 = lo + (hi - lo) * 0.6; if (len(off(this.t + m1)) < len(off(this.t + m2))) hi = m2; else lo = m1; } const at = this.t + Math.max(20, lo), q = len(off(at)); const soon = at - this.t <= o.T * 1.3; if (!best || soon === best.soon && q < best.q || best.soon && !soon && best.q >= near && q < wide || !best.soon && soon && q < near) best = { at, q, soon }; if (q < near || q < wide && at - this.t > o.T * 1.3) break; } a = c; c = e; }
      if (best && b.i !== HOME && best.q >= near && wide > near && best.soon) best = null; if (!best) { d.go = this.t; return true; }
      d.wide = wide; d.n = 1; d.at = best.at; return false;
    }
    // Compare the rehearsal with the pad and move the burn by what is left along the track. On an oval orbit the ship is faster low down, so it learns the rate from its last two tries.
    const c = goal(r.t), flat = u => unit(add(u, h, -dot(u, h))), P0 = flat(r.u), P1 = flat(c), lag = Math.atan2(dot(cross3(P0, P1), h), dot(P0, P1)), rb = len(xyz(kepler(this, r.at - this.t, mu))), rate = len(o.h) / rb ** 2 - W * h[2]; let speed = rate; if (d.was && Math.abs(r.at - d.was.at) > 1) { const k = wrap(d.was.lag - lag) / (r.at - d.was.at); if (k > rate * 0.3 && k < rate * 3) speed = k; } d.was = { at: r.at, lag };
    let fix = lag / speed; if (r.at + fix < this.t + 15) fix += TAU / rate;
    if (Math.abs(lag) * b.R < 1500 || d.n >= 14) {
      const miss = dot(r.u, h) - dot(c, h), far = d.far = Math.abs(miss) * b.R, tip = add(h, square0(c, h), miss);
      if (far > 4e3 && Math.abs(miss) < d.wide && r.at - this.t > o.T * 1.2 && !this.tilts) {      // a small burn first, so that the orbit does cross the pad
        this.setAuto('node'); if (this.planTilt(tip)) { this.tilts = 1; this.then = 'land'; this.down = { n: 1, at: r.at, wide: 0 }; this.events.push({ type: 'say', text: `Shifting the orbit so that it passes over ${this.spotName}.` }); return false; } this.setAuto('land'); this.tilts = 1; return false;
      }
      const gap = Math.hypot(far, lag * b.R); if (gap > 150e3) this.events.push({ type: 'say', text: `This orbit misses ${this.spotName} by ${Math.round(gap / 1e3).toLocaleString('en-US')} km. Coming down as close as it gets.` }); d.go = r.at; const left = r.at - this.t; if (gap <= 150e3 && left > 240) this.events.push({ type: 'say', text: `Waiting ${left > 5400 ? Math.round(left / 360) / 10 + ' hours' : Math.round(left / 60) + ' minutes'} so it comes down on ${this.spotName}.` }); return false; }
    d.n++; d.at = Math.max(this.t + 15, r.at + fix); return false;
  }
  // falling through the air, a blunt capsule leans on it to stretch or shorten the way down
  drift(m) {
    if (this.alt > 110e3 || this.vert > 0 || this.drag / m < 0.3) return; if (!this._fall || Math.abs(this.t - this._fall.at) > 0.5) Object.defineProperty(this, '_fall', { value: { ...this.drop0(), at: this.t }, configurable: true, writable: true, enumerable: false });
    const { e, t } = this._fall, l = len(e); if (l > 30e3 && !this.said.short) { this.said.short = 1; this.events.push({ type: 'say', text: `Coming down about ${Math.round(l / 1e3).toLocaleString('en-US')} km from ${this.spotName}.` }); } if (l < 5 || l > 4e5) return; const W = unit(xyz(this.air)), q = add(e, W, -dot(e, W)), k = len(q), along = dot(e, W), most = this.drag / m * 0.3, want = 4 * l / Math.max(12, t) ** 2;
    // sideways by banking; along the track by holding the nose up or down
    const lift = unit(square(this.up, W)), A = add(k > 1 ? mul(q, want / l) : [0, 0, 0], lift, want * along / l * 1.5), n = len(A); if (n > 1e-6) this.slide = mul(A, Math.min(1, most / n));
  }
  // under the canopy: glide over to the pad
  sail2(vs) {
    const e = this.toPad(), l = len(e), agl = this.agl; if (l > 3e4) return; const W = xyz(this.air), flow = add(W, this.up, -vs), go = Math.min(l * 0.06, 14, Math.max(2, -vs * 1.2)) * clamp((agl - 5) / 60, 0, 1), d = add(l > 1 ? mul(e, go / l) : [0, 0, 0], flow, -1), n = len(d); if (n > 0.05) this.slide = mul(d, Math.min(1, 2.5 / n));
  }
  // The last part of a landing on the engine in thick air. Stopping comes first; what thrust is left moves the ship over to the pad.
  floorThr(s, sink) { if (this.thr > 0 && this.thr < s.minT * (this.lvl > 0 ? 0.3 : 0.75)) this.thr = sink > 8 && this.autoStep === 3 || sink > 2.5 && this.lvl > 0 && this.agl < sink * 2 ? s.minT : 0; }      // engines cannot run below their lowest setting: once lit they stay lit for a while, instead of flicking on and off
  setDown(u, m, g, full, vs, pad, torch) {
    const s = this.secs[0], sink = -vs, h = Math.max(0.02, this.agl - 0.5), W = xyz(this.air), v = len(W), flow = add(W, u, -vs), dv = s.F / s.mdot * Math.log(m / Math.max(m - s.fuel, 1)), net = Math.max(0.3, Math.min(full * 0.92, 45) * 0.72 - g), e = pad ? this.toPad() : [0, 0, 0], l0 = len(e), l = h < 1200 && l0 > h * 0.9 && l0 > 40 ? 0 : l0;      // too low to get there: come down here
    let vt = Math.sqrt(2 * net * Math.max(0, h - Math.max(0, sink) * 0.55)) * 0.9 + 1.4, go = 0; if (torch) vt = Math.min(vt, clamp(h * 0.03, 90, 700) + 3);
    const push = Math.min(6, full * 0.3), strong = s.minT * full > g * 1.05, lim = this.q > 1 ? Math.min(0.7, 5 / this.q) : 0.7;
    if (l > 0.5 && l < 1.5e5) {                     // is there time and fuel to get there?
      go = Math.min(l * 0.1, Math.sqrt(push * 0.5 * l), 240); const T = l / go * 1.25 + 4, slow = h / T; if (slow < vt && h > 25) { if (dv > (Math.max(0, sink) + g * T * 0.7 + 200) * 1.35) vt = Math.max(strong ? Math.min(vt, 18) : 4, slow); else go *= clamp(slow / vt, 0, 1); } if (h < 25) go = Math.min(go, 1.2);
    }
    const D = add(l > 0.5 ? mul(e, go / l) : [0, 0, 0], flow, -1), off = len(D), much = h > 300 ? Math.max(3, go * 0.2) : 0.8; if (sink > vt * 0.97 || off > much && sink > (strong ? vt * 0.7 : -2)) this.hot = true; else if (sink < vt * 0.8 && off < much * 0.5 && (strong || h > 1500) || sink < (strong ? vt * 0.4 : -4)) this.hot = false;
    if (!this.hot) { this.thr = 0; this.sas = 'hold'; this.braking = false; this.holdDir = v > 40 && sink > 0 ? mul(W, -1 / v) : u; if (pad && sink > 60) this.drift(m); const tt = vt > sink ? (vt - sink) / g : 0; this.setWarp(tt > 14 && h > 4000 ? 3 : tt > 6 && h > 1500 ? 2 : h > 300 ? 1 : 0); return; }
    const av = clamp(g + (sink - vt * 0.88) * 1.3, sink > 0 ? g * 0.4 : g * 0.2, full * 0.97), most = h < 60 ? 0.2 : h < 400 ? 0.3 : 0.5, ah = Math.min(off * 0.33, push, Math.sqrt(Math.max(0, (full * 0.98) ** 2 - av * av)), av * Math.tan(most)), A0 = add(mul(u, av), D, ah / (off || 1)), A = v > 25 && sink > 0 ? mul(toward(mul(W, -1 / v), unit(A0), lim), len(A0)) : A0;
    this.sas = 'hold'; this.braking = false; this.holdDir = unit(A); const wrong = angle(this.nose, this.holdDir); this.thr = wrong < 0.45 || sink > vt && angle(this.nose, u) < 0.9 ? clamp(len(A) * Math.max(0.3, Math.cos(wrong)) / full, 0.01, 1) : 0; this.pace(h > 3000 ? 2 : h > 500 ? 1 : 0);
  }
  pilotLand(b, u, m, g, full, vs, h2) {
    const s = this.secs[0], agl = this.agl, o = this.orb, w = this.air, v = w.v, more = this.secs.length > 1, ace = this.plane && !!s.duo && b.i === HOME, pad = !!this.spotTo && (!this.plane || ace) && !this.blind; this.slide = null;
    if (ace && !this.blind && this.autoStep > 1 && this.alt < 32e3 && v < 1500 && !this.chute) { this.setAuto('runway'); this.events.push({ type: 'say', text: 'Back in the air. Flying on to the runway.' }); return; }
    // With a Condor and fuel to burn, stop above the air and ride the engine all the way down.
    const torch = b.atm && !b.gas && s.soft && s.F / s.mdot * Math.log(m / Math.max(m - s.fuel, 1)) > Math.min(v, 12e3) + (this.autoStep > 1 ? 0 : 800), air = b.atm && !torch, top = torch ? Math.max(b.floor - b.R, b.atm) + 5e3 : 0;
    const slow = () => this.pace(agl > 8000 ? 3 : agl > 1500 ? 2 : agl > 400 ? 1 : 0);
    if (this.autoStep === 0) {                       // lower the path: into the air, or down near the hills
      const aim = torch ? b.R + top : b.atm ? b.R + (b.rho0 > 1 ? 45e3 : 30e3) : b.R + 14e3;
      if (o.pe <= aim + 500) {
        if (pad && b.i === HOME && !this.once && !this.down?.lit && o.e < 1 && this.alt > 70e3 && s.F && s.fuel > 0 && full > g * 0.6) {      // still on the way up, and the pad is far behind: go round the world once and come back to it
          const e = len(this.drop0().e), need = Math.sqrt(b.mu / (b.R + 2e5)) - len(add(this.vel, u, -vs)) + 1900; if (e > 5e5 && this.punch > need) { this.once = true; this.events.push({ type: 'say', text: `Too far from ${this.spotName} to turn back, so it goes round the world once and lands then.` }); this.setAuto('ascend'); return; }
        }
        this.thr = 0; this.autoStep = 1; return;
      }
      if (pad && s.F && s.fuel > 0 && (o.pe > b.floor || this.down?.go) && o.ap < b.R * 4 && !this.down?.lit) { if (!this.timed()) return; this.down.lit = true; }
      this.autoStage(); this.sas = 'retro'; this.pace(o.pe - aim > 60e3 ? 3 : o.pe - aim > 25e3 ? 2 : 0, 1); this.thr = this.miss < 0.08 ? clamp(Math.min((o.pe - aim) / 60e3, 10 / Math.max(full, 0.1)), s.soft ? 0.012 : 0.05, 1) : 0; const z = this.secs[0]; if (!z.F || z.fuel <= 0 && !this.solids) { this.setAuto(null); this.events.push({ type: 'say', text: z.F ? 'Out of fuel, so it cannot come down from here.' : 'No engine to come down from this orbit with.' }); } return;
    }
    const thin = b.rho0 < 0.1 && b.atm, brake = thin && s.shield && !s.F && more && this.secs[1].F && v < 1500 && agl < 9500;   // Mars air is too thin to finish the job
    if (brake) return this.stage();
    // No parachute, but an engine and legs: fall tail first, then stop on the engine.
    const cloth = this.secs.reduce((q, z) => q + z.chutes, 0), under = more ? Math.max(0, this.secs.findIndex(z => z.shield)) : 0, load = under ? massOf(this.secs.slice(under)) : m, weak = b.id === 'earth' && cloth > 0 && Math.sqrt(6.2 * load / cloth) > (this.secs[under].legs ? 7.6 : 10.5) * (this.rules?.tough ? 5 : 1);      // too heavy for its parachutes: they would only slow it down
    if (weak && more && !this.chute && this.alt < 9e3 && !(s.F > 0 && s.fuel > 0 && full * 0.85 - g > 1)) return this.stage();
    const net0 = full * 0.85 - g, only = air && b.id === 'earth' && !this.chute && (!cloth || weak) && s.F > 0 && s.fuel > 0, bare = only && net0 > 1, stout = only && !bare && full * 0.85 * m / Math.max(m - s.fuel * 0.8, 0.1) - g > 1;
    if (bare && (pad || this.blind) && this.alt < 95e3 && v > 1700 && s.F / s.mdot * Math.log(m / Math.max(m - s.fuel, 1)) > 1100) { this.sas = 'retro'; this.thr = this.miss < 0.2 ? 1 : 0; this.setWarp(2); return; }      // slow down before the air gets thick
    if (bare && (this.alt > 40e3 || v > 1700)) { this.sas = vs < -20 || v > 200 ? 'retro' : 'up'; this.thr = 0; if (pad) this.drift(m); this.setWarp(this.canRail() ? 4 : 3); return; }
    if (b.id === 'earth' && this.autoStep === 2 && (agl < 60 || agl < 110 && (!pad || len(this.toPad()) < 25) && len(add(xyz(w), u, -vs)) < 3)) this.autoStep = 3;
    if (stout && vs < 0 && this.alt < 80e3) { this.autoStep = 2; this.sas = 'hold'; this.braking = false; const W = xyz(w); this.holdDir = v > 30 ? mul(W, -1 / v) : u; this.thr = angle(this.nose, this.holdDir) < 0.5 ? 1 : 0; this.setWarp(agl > 8e3 ? 2 : 0); return; }      // too heavy to stop: burn fuel until it is light enough
    if (this.autoStep < 3 && b.id === 'earth' && s.F && s.fuel > 0 && net0 > 1 && (bare || torch && v < 700 && this.alt < 30e3) && (this.autoStep = 2)) return this.setDown(u, m, g, full, vs, pad, torch);
    // thin air will not stop a heavy ship: light the engine while there is still room to use it, heat shield or not
    const alone = air && !thin && b.id !== 'earth' && !this.chute && !cloth && s.F > 0 && s.fuel > 0 && full * 0.85 > g;      // thick air, no parachute: let the air do the work, then land on the engine
    const late = alone ? this.autoStep > 1 || vs < 0 && (v < 600 || agl < 4e3) && agl < 400 - vs * 4 + 1.35 * v * v / (2 * (full * 0.85 - g)) : thin && !(this.chute > 1) && s.F > 0 && s.fuel > 0 && full * 0.85 > g && (this.autoStep > 1 || agl < 30e3 && agl < Math.max(-vs, 0) * 1.35 * v / (full * 0.85) + 1500 && v > 300);
    if (air && !bare && this.chute < 2 && !late && !(thin && s.F && !s.shield && v < 1600)) {                   // ride the heat shield, then the canopy
      this.sas = 'retro'; this.thr = 0; if (more && !(s.shield && !s.F) && this.secs.some(z => z.shield) && this.alt < b.atm + 200e3) return this.stage();
      this.openChute(); if (pad) this.drift(m); const far = this.r - b.floor, i = this.canRail() ? (vs > 0 || far > -vs * 4000 ? 6 : far > -vs * 300 ? 4 : far > -vs * 30 ? 3 : 2) : this.eager && agl > 15e3 ? 3 : 2; this.setWarp(i); return;
    }
    if (thin && this.chute === 2 && s.F && agl < 1500) { this.chute = 3; this.events.push({ type: 'call', text: 'Parachute released' }); }
    if (air && !bare && !late && (!s.F || !thin)) { if (pad && this.chute === 2) this.sail2(vs); this.setWarp(4); if (more && this.secs[1].F && agl < 1800) this.stage(); if (s.F || !more) this.sas = 'up'; return; }
    this.autoStage();
    let flow = add(xyz(w), u, -vs), far = 0;
    // high up, near enough is good enough: chasing the last few metres from there only makes the ship swing about
    if (pad) { const e = this.toPad(), l0 = len(e), loose = b.atm || !s.soft || this.autoStep === 3 ? 0 : clamp((agl - 1500) * 0.02, 0, l0 * 0.98), l = l0 - loose; if (l < (this.autoStep === 3 ? 60 : torch && b.atm > 3e5 ? 2e6 : 3e5) && l > 1 && vs * vs / (2 * Math.max(0.5, full * 0.8 - g)) < agl * 0.6) { const go = Math.min(l * 0.1, Math.sqrt(l * clamp(full - g, 0.5, 12) * 0.35), Math.max(1.5, agl * 0.07), torch ? Math.max(260, (this.alt - 45e3) * 0.015) : 260); flow = add(flow, e, -go / l0);
      if (!b.atm && l > 50 && vs * vs / (2 * Math.max(0.5, full * 0.8 - g)) < agl * 0.3 && this.autoStep < 3 && this.punch > g * l / go * 1.5 + 600) far = l / go * 1.25 + 3; } }      // over to the pad on the way down
    const side = len(flow), back = side > 1e-6 ? mul(flow, -1 / side) : east(u);
    const heavy = g > 5 && !b.atm, gentle = s.soft && !b.atm && g < 2;                             // big worlds without air: brake early, and keep the last burn lit
    const sway = s.soft && vs < -20 && this.autoStep === 2 && side < 15; if (!sway) this.sway = true; else if (side < 6) this.sway = false;      // once it corrects a drift, it finishes the job
    const must = !far && vs < -8 && side < -vs * 0.7 && vs * vs / (2 * Math.max(0.2, full * 0.8 - g)) - vs * (1 - this.lvl) > agl * 0.45;      // stopping comes before tidying up a drift
    const fallen = torch && vs < -300 ? Math.min(3e6, vs * vs / (2 * Math.max(1, full * 0.9 - Math.max(0, g - h2 / this.r))) - vs * 30) : 0;      // falling steeply out of the sky: the engine needs this much height to catch the ship, and to turn round first
    if (!must && side > (sway ? this.sway ? 6 : 15 : heavy && agl < 3000 ? 40 : agl < 60 ? 6 : 2.5) || !must && far && this.autoStep === 2 && agl > 25 && agl < Math.max(-vs, 0) * far + g * far * far / 2) {                       // brake sideways speed while holding a gentle descent
      if (!air && (torch || o.pe > b.R) && this.alt > Math.max(o.pe - b.R, top) + 1500 + fallen && this.autoStep === 1 && (!torch || vs < 0 || o.e < 1)) { this.thr = 0; this.sas = 'retro'; const far = this.alt - fallen - Math.max(o.pe - b.R, top); this.setWarp(Math.min(far > 40e3 ? 5 : far > 8e3 ? 4 : 3, this.skip(far / Math.max(-vs, 1)))); return; }
      this.autoStep = 2; slow(); const want = -clamp(heavy ? agl / Math.max(90, side / Math.max(full * 0.8, 0.1)) : agl * (b.atm ? 0.03 : 0.011), far ? 0 : 5, far ? Math.min(110, agl / far) : b.atm ? 250 : 110), av = clamp(g - h2 / this.r + (want - vs) * 0.12, 0, full * 0.95), room = Math.sqrt(full * full - av * av), ah = Math.min(room, side > 80 ? Math.max(50, room * 0.3) : side * 0.3, s.soft && !b.atm && side < 30 && agl < 12e3 && agl > 60 ? av * 0.27 : Infinity);      // no more than 5 g sideways, for the crew
      const need = Math.hypot(av, ah); this.steer(av / (need || 1), back); this.thr = angle(this.holdDir, this.nose) < (this.lvl > 0 || !s.soft ? 0.35 : 0.18) ? clamp(need / Math.max(full, 0.1), 0, 1) : 0; if (!s.soft && vs * vs / (2 * Math.max(0.2, full - g)) + Math.max(0, -vs) * 3 < agl * 0.4) this.floorThr(s, 0); return;
    }
    const strong = s.minT * full > g * 1.15, net = Math.max(0.2, full - g), gap = Math.max(agl - (strong ? 0.8 : 8), 0.5), sink = Math.max(0, -vs), stop = vs * vs / (2 * net) + sink * (heavy ? 1.2 : this.autoStep === 3 && strong ? 1.15 : 0.9) * (1 - this.lvl), lean = clamp(side * 0.09 * (heavy ? Math.min(1, 40 / full) : s.soft ? Math.min(1, 10 / full) : Math.min(1, 15 / (full * Math.max(this.lvl, s.minT)))), 0, s.soft ? Math.min(0.25, side / (Math.max(full * Math.max(this.lvl, s.soft ? 0 : s.minT), g) * clamp(gap / Math.max(sink, 1), 1.5, 15) * 0.5)) : 0.25) * (!s.soft || this.lvl > 0 || !sink ? 1 : clamp(stop / gap * 4 - 1, 0, 1));      // lean no more than the drift needs in the time that is left, or it wobbles all the way down
    this.sas = 'hold'; this.braking = false; this.holdDir = unit(add(mul(u, Math.cos(lean)), back, Math.sin(lean))); const ok = angle(this.holdDir, this.nose) < (heavy ? 0.8 : 0.4);
    const cap = torch ? clamp(agl * 0.03, 90, 700) : Infinity;
    if (sink > cap * (this.lvl > 0 ? 0.85 : 1) && stop < gap * (this.lvl > 0 ? 0.5 : 0.72)) { slow(); this.thr = ok ? clamp((g + (sink - cap) * 0.4 + sink * 0.03) / full, 0, 1) : 0; }
    else if (strong && sink < 1.4) { slow(); this.pace(agl > 60 ? 1 : 0, 1); this.thr = 0; }
    else if (!strong && (agl < 40 || sink < 8 && agl < 200)) { slow(); this.pace(agl > 60 ? 1 : 0, 1); const want = clamp(agl * 0.12, 1.5, 7); this.thr = ok ? clamp((g + (sink - want) * 1.5) / full, 0, 1) : 0; }
    else if (heavy && strong && this.lvl > 0 || stop > gap * (this.lvl > 0 ? 0.5 : heavy ? 0.5 : gentle ? 0.55 : 0.72)) { slow(); const push = d => clamp((vs * vs / (2 * d * (heavy ? 0.8 : 1)) + g) / full, heavy && strong ? s.minT : 0, 1); let p = push(gap); if (strong && !s.soft) for (let i = 0; i < 2; i++) p = push(Math.max(gap - sink * Math.max(0, p - this.lvl) / 1.4, gap * 0.3)); this.thr = ok ? p : 0; }      // allow for the time the engine takes to build up
    else { this.thr = 0; const tt = (gap - stop) / Math.max(sink, 1); this.setWarp(this.canRail() && tt > 90 ? 3 : tt > 12 ? 2 : 0); }
    this.floorThr(s, sink);
  }
}
const reach = (slot, h) => { const b = BASEY[slot]?.(h) || 0, k = Math.max(h / 2, 2); return [Math.round((-k - b) * 10) / 10, Math.round((k - b) * 10) / 10]; };      // how far down and up a side part can slide on a part this tall
const api = { BORE, aero, reach, airOn, wingOn, stand, soundAt, airAt, sats, mapped, flatUnder, aids, inOrbit, every, fuelCost, burnOf, valueOf, cover, room, turnOf, splitAt, across, members, stationName, isStation, liftTo, tanksOf, aboard, BASEY, dot, cross3, len, mul, add, unit, angle, turnZ, spinAbout, square, toward, east, xyz, vxyz, state, RUNWAY, HANGAR, LANDING, dirAt, siteOf, isPlane, gearH, tilted, noseOf, G0, TAU, clamp, wrap, BODIES, ORDER, STARS, FAST, LY, LIGHT, skyTo, carry, starOf, starGap, HOME, PAD, relPos, absPos, noise, hash, rawHeight, height, groundAt, airAt, soundAt, kepler, orbit, leg, cross, predict, PARTS, ETYPE, makePart, cost, priceOf, where, strip, assemble, goHome, massOf, comOf, bottomOf, topOf, stats, problems, fatal, aero, burns, sideId, KB, LOADS, packed, portsOf, portDir, inFrame, atOf, joined, reroot, own, crown, shellIn, WARPS, GOALS, kitOf, link, Flight };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sim = api;
})(typeof self !== 'undefined' ? self : this);
