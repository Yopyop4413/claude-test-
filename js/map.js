// Orbit map on a 2D canvas: pinch to zoom, two fingers or drag to pan, click a path to plan a burn.
(function () {
'use strict';
const { BODIES, relPos, absPos, kepler, clamp } = Sim, TAU = Math.PI * 2;
const LINE = ['#ffffff', '#ff8896', '#8fb4ff', '#ffd479'];
class OrbitMap {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.focus = 1; this.z = 0; this.px = 0; this.py = 0; this.pts = []; this.at = -1; this.stars = Array.from({ length: 160 }, () => [Math.random(), Math.random(), Math.random()]); }
  resize(w, h) { this.w = w; this.h = h; const d = Math.min(devicePixelRatio || 1, 2); this.cv.width = w * d; this.cv.height = h * d; this.g.setTransform(d, 0, 0, d, 0, 0); }
  fit(f) { this.focus = f.body; const o = f.orb, b = f.b, r = isFinite(o.ap) && o.ap < b.soi ? Math.max(o.ap, b.R * 1.4) : Math.min(b.soi, Math.max(f.r * 1.6, b.R * 3)); this.z = Math.min(this.w, this.h) * 0.27 / r; this.px = 0; this.py = -this.h * 0.08; }
  zoom(k, x = this.w / 2, y = this.h / 2) { const z = clamp(this.z * k, 1e-10, 0.02), q = z / this.z; this.px = (x - this.w / 2) - ((x - this.w / 2) - this.px) * q; this.py = (y - this.h / 2) - ((y - this.h / 2) - this.py) * q; this.z = z; }
  look(i) { this.focus = i; this.px = this.py = 0; const b = BODIES[i], far = b.kids.length ? Math.max(...b.kids.map(k => k.a)) * 1.15 : b.R * 5; this.z = Math.min(this.w, this.h) * 0.45 / far; }
  xy(x, y) { return [this.w / 2 + this.px + (x - this.ox) * this.z, this.h / 2 + this.py - (y - this.oy) * this.z]; }
  // Each path is drawn around where its world will be when you get there.
  origin(L, t) { const b = BODIES[L.body]; let c = b, a = false; while (c.parent >= 0) { if (c.i === this.f.body) a = true; c = BODIES[c.parent]; } const chain = []; for (let q = this.f.body; q >= 0; q = BODIES[q].parent) chain.push(q); if (chain.includes(L.body)) return absPos(b, t); const p = absPos(BODIES[b.parent], t), q = relPos(b, L.k.tp < 0 ? L.t0 - L.k.tp : L.t0); return { x: p.x + q.x, y: p.y + q.y, ghost: true }; }
  path(legs, cols, dash) {
    const g = this.g, t = this.f.t;
    legs.forEach((L, i) => {
      const o = this.origin(L, t), b = BODIES[L.body], span = Math.min(L.tEnd, L.t0 + (isFinite(L.k.T) ? L.k.T : 1e99)) - L.t0, n = 220, c = cols[i % cols.length];
      if (o.ghost) { const [x, y] = this.xy(o.x, o.y); g.globalAlpha = 0.45; g.fillStyle = b.col; g.beginPath(); g.arc(x, y, Math.max(3, b.R * this.z), 0, TAU); g.fill(); g.globalAlpha = 1; this.tag(b.name + ' on arrival', x, y - Math.max(3, b.R * this.z) - 9, b.col); }
      g.strokeStyle = c; g.lineWidth = dash ? 2 : 2.4; g.setLineDash(dash ? [7, 6] : []); g.beginPath();
      for (let j = 0; j <= n; j++) {
        // even spacing in angle looks smooth near the low point; blend time with eccentric spacing
        const q = j / n; let dt = q * span; if (isFinite(L.k.T) && L.k.e > 0.02) { const E0 = this.ecc(L.k, L.k.tp), E = E0 + q * this.eccSpan(L.k, L.k.tp, span, E0); dt = (E - L.k.e * Math.sin(E)) / L.k.n - L.k.tp; dt = clamp(dt, 0, span); }
        const p = kepler(L.s, dt, b.mu), [x, y] = this.xy(o.x + p.x, o.y + p.y); j ? g.lineTo(x, y) : g.moveTo(x, y); if (!dash) this.pts.push([x, y, L.t0 + dt]);
      }
      g.stroke(); g.setLineDash([]);
      const mark = (dt, s) => { if (dt < 0 || dt > span * 1.001) return; const p = kepler(L.s, dt, b.mu), [x, y] = this.xy(o.x + p.x, o.y + p.y), r = Math.hypot(p.x, p.y) - b.R; g.fillStyle = c; g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill(); this.tag(`${s} ${UI.km(r)}`, x, y - 13, c); };
      if (!this.f.landed) { if (L.k.pe > b.R) mark(L.k.toPe, 'Low'); if (isFinite(L.k.ap) && L.type !== 'exit') mark(L.k.toAp, 'High'); }
      if (L.close && L.type !== 'enter') { const p = kepler(L.s, L.close.t - L.t0, b.mu), [x, y] = this.xy(o.x + p.x, o.y + p.y), m = relPos(BODIES[L.close.body], L.close.t), [u, v] = this.xy(o.x + m.x, o.y + m.y); g.strokeStyle = g.fillStyle = BODIES[L.close.body].col; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.lineWidth = 1; g.stroke(); g.beginPath(); g.arc(u, v, 4, 0, TAU); g.stroke(); g.globalAlpha = 1; this.tag(`Misses ${BODIES[L.close.body].name} by ${UI.km(L.close.d)}`, (x + u) / 2, (y + v) / 2 + 14, BODIES[L.close.body].col); }
    });
  }
  ecc(k, tp) { let M = k.n * tp, E = M; for (let i = 0; i < 30; i++) E -= (E - k.e * Math.sin(E) - M) / (1 - k.e * Math.cos(E)); return E; }
  eccSpan(k, tp, span, E0) { return this.ecc(k, tp + span) - E0; }
  tag(s, x, y, c) { const g = this.g; g.font = '600 13px Barlow, system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#10132a'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); }
  draw(f, plan) {
    this.f = f; const { g, w, h } = this, t = f.t; g.fillStyle = '#10132a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; for (const s of this.stars) { g.globalAlpha = 0.15 + s[2] * 0.4; g.fillRect(s[0] * w, s[1] * h, 1.5, 1.5); } g.globalAlpha = 1;
    if (!this.z) this.fit(f); const o = absPos(BODIES[this.focus], t); this.ox = o.x; this.oy = o.y; this.pts = [];
    const sun = this.xy(0, 0);
    for (const b of BODIES) {
      const p = absPos(b, t), [x, y] = this.xy(p.x, p.y), r = Math.max(b.i ? 3.5 : 6, b.R * this.z);
      if (b.parent >= 0) { const q = absPos(BODIES[b.parent], t), [cx, cy] = this.xy(q.x, q.y), R = b.a * this.z; if (R > 14 && R < 2e5) { g.strokeStyle = b.col; g.globalAlpha = 0.4; g.lineWidth = 1.2; g.beginPath(); if (R < 4000) g.arc(cx, cy, R, 0, TAU); else { const a = Math.atan2(y - cy, x - cx), s = Math.min(3, 3000 / R); g.arc(cx, cy, R, a - s, a + s); } g.stroke(); g.globalAlpha = 1; } else if (R <= 14) continue;
        const S = b.soi * this.z; if (S > 10 && S < 4000 && b.i !== 1) { g.globalAlpha = 0.09; g.fillStyle = b.col; g.beginPath(); g.arc(x, y, S, 0, TAU); g.fill(); g.globalAlpha = 1; } }
      if (x + r < -50 || x - r > w + 50 || y + r < -50 || y - r > h + 50) continue;
      if (b.atm && r > 8) { g.strokeStyle = `rgb(${b.sky.map(v => v * 255)})`; g.globalAlpha = 0.35; g.lineWidth = (b.haze || b.atm) * this.z; g.beginPath(); g.arc(x, y, r + g.lineWidth / 2, 0, TAU); g.stroke(); g.globalAlpha = 1; }
      g.fillStyle = b.col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      if (b.i && r > 6) { const a = Math.atan2(sun[1] - y, sun[0] - x); g.fillStyle = 'rgba(16,19,42,.5)'; g.beginPath(); g.arc(x, y, r, a + Math.PI / 2, a - Math.PI / 2); g.fill(); }
      r > 60 ? this.tag(b.name, x, y + 5, '#fff') : this.tag(b.name, x, y + r + 17, b.col);
    }
    if (!f.landed && plan.legs) { this.path(plan.legs, LINE); if (plan.next) this.path(plan.next, ['#ffb347', '#ff7ac0', '#9be28a', '#8fd0ff'], true); }
    if (f.node) { const n = f.node, L = { body: n.body, k: Sim.orbit(n, BODIES[n.body].mu), t0: n.t }, q = this.origin(L, t), [x, y] = this.xy(q.x + n.x, q.y + n.y); g.fillStyle = '#ffb347'; g.strokeStyle = '#10132a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); g.stroke(); this.tag('Burn', x, y + 25, '#ffb347'); this.nxy = [x, y]; }
    this.ships(f); const p = absPos(f.b, t), [x, y] = this.xy(p.x + f.x, p.y + f.y); this.sxy = [x, y];
    g.save(); g.translate(x, y); g.rotate(-f.ang + Math.PI / 2); g.fillStyle = '#d3273e'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
    if (this.hover) { g.strokeStyle = '#ffb347'; g.lineWidth = 2; g.beginPath(); g.arc(this.hover[0], this.hover[1], 7, 0, TAU); g.stroke(); this.tag(f.node ? 'Move burn here' : 'Plan a burn here', this.hover[0], this.hover[1] - 15, '#ffb347'); }
  }
  // other ships: orbit line, dot and name
  ships(f) {
    const g = this.g; this.pins = []; if (!f.others) return;
    for (const rec of f.others) {
      const q = Sim.where(rec, f.t); if (!q) continue; const o = absPos(BODIES[q.body], f.t), [x, y] = this.xy(o.x + q.x, o.y + q.y), on = rec.id === f.tgt, c = on ? '#7ff0c0' : '#9aa5cc';
      if (!q.landed && q.leg && isFinite(q.leg.k.T)) { const R = q.leg.k.ap * this.z; if (R > 10 && R < 6e3) { g.strokeStyle = c; g.globalAlpha = on ? 0.9 : 0.4; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i <= 120; i++) { const p = kepler(q.leg.s, q.leg.k.T * i / 120, BODIES[q.body].mu), [u, v] = this.xy(o.x + p.x, o.y + p.y); i ? g.lineTo(u, v) : g.moveTo(u, v); } g.stroke(); g.globalAlpha = 1; } }
      g.fillStyle = c; g.strokeStyle = '#10132a'; g.lineWidth = 2; g.beginPath(); g.rect(x - 5, y - 5, 10, 10); g.fill(); g.stroke(); if (on || f.others.length < 9) this.tag(rec.name, x, y + 21, c); this.pins.push([x, y, rec.id]);
    }
  }
  ship(x, y) { let b = null, d = 16; for (const p of this.pins || []) { const q = Math.hypot(p[0] - x, p[1] - y); if (q < d) { d = q; b = p[2]; } } return b; }
  near(x, y, r = 16) { let b = null, d = r; for (const p of this.pts) { const q = Math.hypot(p[0] - x, p[1] - y); if (q < d) { d = q; b = p; } } return b; }
}
window.OrbitMap = OrbitMap;
})();
