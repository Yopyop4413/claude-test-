// A courier outside the ship: walking on the ground, or floating on a gas pack in space.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js');
class Walker {
  constructor(f) {
    this.f = f; this.float = !f.landed; const r = Math.max(...f.secs.map(s => s.r)); this.r = r;
    this.e = f.landed ? r + 3 : r + 2; this.z = this.float ? 1.5 : 2.5; this.h = 0; this.ve = this.vz = this.vh = 0; this.face = 0; this.pace = 0; this.air = false; if (f.prone) { this.e = 0; this.z = r + 5; }   // e: east, z: toward you, h: up
  }
  static can(f) {
    if (f.dead) return 'Not now.'; if (f.trip) return 'Not between the stars. The crew is asleep.'; if (!f.secs.some(s => s.items.some(i => S.PARTS[i.id].seats))) return 'Nobody is on board. Fly a cabin to go outside.'; if (!f.launched) return 'Launch first.';
    if (f.landed) return f.b.sea && f.ground() <= 0 ? 'It is open water out there.' : ''; if (f.inAir) return 'Not while flying through air.'; return f.thrusting || f.auto ? 'Stop the engine and autopilot first.' : '';
  }
  at() {                                // body-fixed place: unit direction and height
    const f = this.f, b = f.b, u = S.turnZ(f.up, -f.spin), E = S.east(u), d = S.unit(S.add(S.add(u, E, this.e / b.R), S.cross3(E, u), this.z / b.R)); return { x: d[0], y: d[1], z: d[2], u: d, H: S.height(b, ...d) };
  }
  get away() { return Math.hypot(this.e, this.z, this.float ? this.h : 0); }
  get near() { return this.away < this.r + 6; }
  step(dt, k, yaw) {                    // k: {f, r, u} each from -1 to 1, and run
    const s = Math.sin(yaw), c = Math.cos(yaw), l = Math.hypot(k.f, k.r) || 1, fx = (-s * k.f + c * k.r) / l, fz = (-c * k.f - s * k.r) / l, any = k.f || k.r, g = this.f.b.mu / this.f.b.R ** 2;
    if (this.float) {
      const a = 1.2 * dt, damp = Math.exp(-0.5 * dt); if (any) { this.ve += fx * a; this.vz += fz * a; } else { this.ve *= damp; this.vz *= damp; } if (k.u) this.vh += k.u * a; else this.vh *= damp;
      const d = this.away; if (d > 60) { const p = (d - 60) * 0.4 * dt; this.ve -= this.e / d * p; this.vz -= this.z / d * p; this.vh -= this.h / d * p; }          // safety line
      this.e += this.ve * dt; this.z += this.vz * dt; this.h += this.vh * dt; const q = Math.hypot(this.e, this.z), m = this.r + 0.5, half = (S.topOf(this.f.secs) - S.bottomOf(this.f.secs)) / 2;
      if (q < m && Math.abs(this.h) < half && Math.abs(Math.sin(this.f.lean)) > 0.7) { this.e *= m / q; this.z *= m / q; this.ve *= 0.3; this.vz *= 0.3; }
    } else {
      const sp = k.run ? 5 : 2.2, ease = 1 - Math.exp(-(this.air ? 0.6 : 9) * dt); this.ve += ((any ? fx * sp : 0) - this.ve) * ease; this.vz += ((any ? fz * sp : 0) - this.vz) * ease;
      const e = this.e, z = this.z; this.e += this.ve * dt; this.z += this.vz * dt; const q = Math.hypot(this.e, this.z), m = this.r + 0.6; if (q < m) { this.e *= m / q; this.z *= m / q; } if (this.f.b.sea && this.at().H <= 0) { this.e = e; this.z = z; }
      if (k.u > 0 && !this.air) { this.vh = Math.min(3.2, 1.6 + 0.16 * g); this.air = true; } if (this.air) { this.vh -= g * dt; this.h += this.vh * dt; if (this.h <= 0) { this.h = this.vh = 0; this.air = false; } }
      this.pace += Math.hypot(this.ve, this.vz) * dt;
    }
    if (any) { const w = Math.atan2(fx, fz), d = S.wrap(w - this.face); this.face += d * Math.min(1, dt * 9); }
  }
}
if (typeof module !== 'undefined') module.exports = Walker; root.Walker = Walker;
})(typeof window !== 'undefined' ? window : globalThis);
