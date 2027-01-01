// Boosters that fly themselves home: flip, burn back, brake, steer with the fins, and land on the landing pad next door.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js'), { Flight, PARTS, BODIES, HOME, G0, clamp, dot, cross3, len, mul, add, unit, square, turnZ, xyz, airAt, dirAt, siteOf, LANDING, height, comOf, bottomOf, KB, massOf } = S;
const spare = s => s.dry * clamp(0.95 * Math.sqrt(30 / s.dry), 0.4, 0.95);                    // fuel worth keeping for the way down, against the dry mass
const SPOTS = [[0, 0], [30, 30], [30, -30], [-34, 34], [-34, -34], [44, 0], [0, 46], [0, -46], [-46, 8]];      // where they stand, metres east and south of the middle of the landing pad
class Booster extends Flight {
  constructor(from, sec, spot, name) {
    super(null, { secs: [sec], t: from.t, met: 0, gas: 0, gasCap: 0, tgt: null, then: null, body: from.body, nose: from.nose, roof: from.roof, om: [0, 0, 0], thr: 0, lvl: 0, sas: 'hold', holdDir: from.nose, landed: false, launched: true, count: null, az: from.az, chute: 0, reef: 0, temp: from.temp, heat: 0, q: from.q, gf: 1, maxQ: 0, said: {}, dead: null, node: null, auto: 'home', autoStep: 0, maxAlt: from.alt, been: {}, got: [], acc: 0, pow: 0, net: 0, flat: false, data: [], crew: [], skill: {}, odo: 0, roll: 0, made: 0, drilling: false, free: true });
    const s = this.secs[0]; s.minT = Math.min(s.minT || 0.4, 0.06, s.dry * 5 / s.F); s.lit = false; s.hold = false; this.spot0 = spot; this.name = name; this.wait = 3; this.track = null;   // a cluster lands on just a few of its engines
  }
  goal() {} say() {} canRail() { return false; }
  get wind() { const R = this.secs[0].r, A = Math.PI * R * R; return { R, A, n: 0, y: 0, L: 10, step: 0, bump: 0, lifts: [], drags: [{ still: A * 0.28, fast: A, base: 0 }], off: [[0, 0, 0], [0, 0, 0]] }; }                    // the fins near the top keep it steady tail first
  turnPower() { return 0.2; }
  get flapping() { return false; }
  get target0() { return dirAt(LANDING.x + this.spot0[0], LANDING.z + this.spot0[1]); }
  // fall from here with nothing but air and gravity: where, when, and how far from the pad (a vector along the ground)
  fall(p = this.pos, v = this.vel) {
    const b = this.b, w = b.w || 0, s = this.secs[0], m = s.dry + Math.min(s.fuel, spare(s)), R0 = b.R + 20, K = 0.0005 * (Math.PI * s.r ** 2 * 1.35 + this.finDrag) / m; let t = 0, r = len(p), hot = 0; p = [...p]; v = [...v];
    while (r > R0 && t < 1500) {
      const alt = r - b.R, h = alt > 90e3 ? 2 : alt > 50e3 ? 1 : 0.4, g = -b.mu / r ** 3, rho = alt < 130e3 ? airAt(b, alt) : 0, ax = v[0] + w * p[1], ay = v[1] - w * p[0], az = v[2], V = Math.hypot(ax, ay, az), k = -K * rho * V / (1 + K * rho * V * h);
      if (V > hot && alt < 60e3) hot = V; v = [v[0] + (g * p[0] + k * ax) * h, v[1] + (g * p[1] + k * ay) * h, v[2] + (g * p[2] + k * az) * h]; p = [p[0] + v[0] * h, p[1] + v[1] * h, p[2] + v[2] * h]; t += h; r = len(p);
    }
    const u = unit(p), goal = turnZ(this.target0, w * (this.t + t)), e = mul(square0(add(goal, u, -1), u), b.R); return { t, e, hot };
  }
  get finDrag() { return 12; }
  get ease() { return 1; }           // thr below already holds it to 5 g
  get dv() { const s = this.secs[0]; return s.F / s.mdot * Math.log(this.mass / (this.mass - s.fuel)); }
  set thr(v) { this._thr = v; } get thr() { const s = this.secs?.[0]; return s && s.F ? Math.min(this._thr, 48 * this.mass / s.F) : this._thr; }     // never harder than about 5 g
  steerHome(dir) { this.sas = 'hold'; this.braking = false; this.holdDir = unit(dir); }
  pilot(dt) {
    if (this.landed || this.dead) return; const s = this.secs[0], u = this.up, b = this.b, g = b.mu / this.r ** 2, m = this.mass, w = xyz(this.air), v = len(w), vs = this.vert, agl = this.agl, down = v > 1 ? mul(w, -1 / v) : u; this.warp = 0; this.glide = null;
    if ((this.look = (this.look || 0) - dt) <= 0 || !this.at) { this.at = this.fall(); this.look = this.autoStep === 1 ? 0.1 : 0.25; } const { e, t } = this.at, miss = len(e), full = (s.F + (s.mdsl - s.F) * clamp(this.rho() / 1.225, 0, 1)) / m;
    if (s.fuel > 0) s.lit = true;
    if (this.autoStep === 0) { this.thr = 0; this.wait -= dt; if (this.wait < 0 && (this.q < 0.6 || vs < 0)) this.autoStep = 1; return; }
    if (this.autoStep === 1) {                       // burn back: change the speed over the ground until the fall ends at the pad
      const need = miss / Math.max(20, t), dir = add(mul(e, 1 / (miss || 1)), u, 0.05); this.steerHome(dir); const off = S.angle(this.nose, this.holdDir);
      if (need < 0.8 || this.dv < 380 || vs < 0 && this.alt < 45e3 || this.best !== undefined && need > this.best + 6 && need < 60) { this.thr = 0; this.autoStep = 2; return; }
      this.best = Math.min(this.best ?? 1e9, need); this.thr = off < 0.25 ? clamp(need / full / 1.2, 0.05, 1) : 0; return;
    }
    if (this.autoStep >= 2 && s.fuel > spare(s)) s.fuel = Math.max(spare(s), s.fuel - s.cap * 0.04 * dt);      // too heavy to land: vent what it will not need
    if (this.autoStep === 2) {                       // tail first, up over the top and down to the thick air
      this.thr = 0; this.steerHome(this.inAir && vs < 0 && this.alt < 75e3 ? down : u); if (vs < 0 && this.alt < 58e3 && v > 1150 && this.dv > 700) this.autoStep = 3; if (vs < 0 && this.alt < 40e3) this.autoStep = 4; return;
    }
    if (this.autoStep === 3) { const side = square0(e, down), l = len(side); this.steerHome(add(down, side, l > 1 ? clamp(l / Math.max(20, t) / 300, 0, 0.25) / l : 0)); this.thr = S.angle(this.nose, this.holdDir) < 0.3 ? 1 : 0; if (v < 850 || this.dv < 430) { this.thr = 0; this.autoStep = 4; } return; }
    const to = add(mul(turnZ(this.target0, this.spin), this.r), this.pos, -1), side = square0(to, u), drift = square0(w, u), h = Math.max(0.3, this.r - b.R - height(b, ...this.target0) - (comOf(this.secs) - bottomOf(this.secs)));
    const brake = Math.min(full * 0.72 - g, 13), stop = Math.max(0, -vs) ** 2 / (2 * Math.max(2, brake));
    if (this.autoStep === 4) {                       // the fins push it sideways, toward the pad
      this.thr = 0; const l = miss, max = this.q * Math.PI * s.r ** 2 * 1.1 / m, a = clamp(l * 2.4 / Math.max(6, t) ** 2 * 1.6, 0, max); if (l > 0.5) this.glide = mul(e, a / l);
      const tip = Math.min(0.12, 3 / Math.max(1, this.q)) * clamp(a / 3, 0, 1); this.steerHome(add(down, mul(e, 1 / (l || 1)), tip)); if (h < 6000 && h < stop * 1.04 + 25 - vs * 0.35) this.autoStep = 5; return;
    }
    const sink = Math.max(0.1, -vs), tgo = Math.max(1.2, 1.55 * (h - s.r) / (sink + 1.5)), low = h - s.r * 0.8 - 1, want = low < 2 ? (sink - 1.5) * 1.8 : (sink ** 2 - 2.2) / (2 * low), aimed = clamp((tgo - 1.4) / 1.6, 0.05, 1), A = add(mul(side, aimed * 6 / tgo ** 2), drift, -aimed * 4 / tgo - (1 - aimed) * 0.9), al = len(A), lift = Math.max(g * 0.35, g + want - this.drag / m * 0.8), cap = lift * clamp(tgo * 0.12, 0.2, 0.36);      // close to the ground, standing still matters more than the last few metres
    const aim = add(mul(u, lift), A, al > cap ? cap / al : 1); const lean = Math.min(0.5, 4 / Math.max(1, this.q)), tip = S.angle(aim, down); this.steerHome(v > 15 && tip > lean ? S.toward(down, unit(aim), lean) : aim); this.thr = S.angle(this.nose, this.holdDir) < 0.5 || h < 60 ? clamp(len(aim) / full, 0, 1) : 0;
  }
  phys(dt) { super.phys(dt); if (this.dead || this.landed) return; const v = this.air.v; if (v > 5) this.vel = add(this.vel, xyz(this.air), -0.0005 * this.rho() * this.finDrag * v / this.mass * dt); if (this.glide) this.vel = add(this.vel, this.glide, dt); }
  touch(v) { super.touch(v); const s = siteOf(this.here), x = s[0] - LANDING.x, z = s[1] - LANDING.z; this.off = Math.hypot(x - this.spot0[0], z - this.spot0[1]); this.home = !this.events.some(e => e.type === 'land' && e.wet) && Math.hypot(x, z) < 75; }
  get stageName() { return this.dead ? 'Lost' : this.landed ? this.home ? 'Landed' : 'Down, but not at the pad' : ['Letting go', 'Burning back', 'Coasting', 'Braking', 'Steering with its fins', 'Landing burn'][this.autoStep]; }
  // fly on until the main clock says t
  keep(t, most = 1500) { let n = 0; while (!this.dead && !this.landed && this.t < t - 1e-6 && n++ < most) this.advance(Math.min(0.04, t - this.t)); if (this.landed && this.t < t) { this.t = t; this.settle(); } return this.landed || !!this.dead; }
}
// everything a 'back' event let go of, flying on its own from here
function release(f, e, taken = 0) {
  const { nose: N, right: R, roof: D } = f; return e.list.map((o, i) => {
    const out = Math.hypot(o.x, o.z), y = comOf([o.sec]) + (e.y === undefined ? 0 : e.y - (o.sec.y0 + o.sec.y1) / 2), n = e.list.length, k = taken + i + (n > 1 && !taken ? 1 : 0), q = new Booster(f, o.sec, SPOTS[k % SPOTS.length], (n > 1 ? 'Booster ' + (i + 1) : 'First stage'));
    q.pos = add(add(add(f.pos, N, y - e.com), R, o.x), D, o.z); q.vel = add(add(add(f.vel, N, out ? -2 : -4), R, out ? o.x / out * 9 : 0), D, out ? o.z / out * 9 : 0); return q; });
}
const square0 = (a, n) => add(a, n, -dot(a, n));
const api = { Booster, SPOTS, release }; if (typeof module !== 'undefined') module.exports = api; root.Boost = api;
})(typeof window !== 'undefined' ? window : globalThis);
