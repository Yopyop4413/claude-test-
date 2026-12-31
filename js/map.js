// Orbit map. The 3D view paints the worlds (View.chart); this canvas on top draws paths, markers and the burn handles.
// Drag turns it, scroll zooms on what you are looking at, clicking a path, world or ship opens a menu (see main.js).
(function () {
'use strict';
const { BODIES, relPos, absPos, kepler, clamp, xyz, vxyz, add, len, mul, unit, dot, cross3 } = Sim, TAU = Math.PI * 2, FOV = 45;
const PATH = ['#62d2ff', '#ffb454', '#c79bff', '#8fe39b'], PLAN = ['#ff9b3d', '#ff7ab8', '#ffe07a', '#9fb8ff'], INK = '#f3f1ea', DARK = '#0b0c12', GRAB = '#ffb347';
const HANDLES = [['pro', 1, '#7fe08a'], ['pro', -1, '#ff6b5e'], ['nrm', 1, '#c79bff'], ['nrm', -1, '#c79bff'], ['rad', 1, '#62d2ff'], ['rad', -1, '#62d2ff']];
const NAMES = { pro: ['Forward', 'Back'], nrm: ['North', 'South'], rad: ['Outward', 'Inward'] };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
class OrbitMap {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.focus = 1; this.z = this.k = 0; this.px = this.py = 0; this.pts = []; this.az = -0.5; this.tilt = 0.85; this.pin = new Set(['Ap0', 'Pe0', 'Ap0*', 'Pe0*', 'near', 'near*']); this.aim = null; this.tags = []; this.grips = []; }
  resize(w, h) { this.w = w; this.h = h; this.F = h / 2 / Math.tan(FOV * Math.PI / 360); const d = Math.min(devicePixelRatio || 1, 2); this.cv.width = w * d; this.cv.height = h * d; this.g.setTransform(d, 0, 0, d, 0, 0); }
  // ---------- Camera ----------
  get sys() { return this.focus === 'ship' ? this.f ? this.f.b.star : 0 : BODIES[this.focus].star; }     // the star system on show
  fit(f) { this.f = f; this.stars = !!f.trip; if (this.stars) return StarMap.fit(this, f.trip.from, BODIES[f.trip.to].star); this.focus = f.body; const o = f.orb, b = f.b, r = isFinite(o.ap) && o.ap < b.soi ? Math.max(o.ap, b.R * 1.4) : Math.min(b.soi, Math.max(f.r * 1.6, b.R * 3)); this.z = this.k = Math.min(this.w, this.h) * 0.27 / r; this.px = 0; this.py = -this.h * 0.08; this.ease = null; }
  most() { return this.focus === 'ship' ? this.F / 3e5 : this.F / (BODIES[this.focus].R * 1.25); }
  zoom(q) { if (this.stars) return StarMap.zoom(q); this.z = clamp(this.z * q, 2e-11, this.most()); }
  look(i) {
    if (this.o && !calm.matches) this.ease = { o: this.o, k: this.k, at: performance.now() }; this.focus = i; this.px = 0; this.py = -this.h * 0.08;
    if (i === 'ship') this.z = this.F / Math.max(3e6, (this.f ? this.f.alt : 0) * 3); else { const b = BODIES[i], far = b.kids.length ? (i ? Math.max(...b.kids.map(k => k.a)) : BODIES[10].a) * 1.15 : b.R * 3.4; this.z = Math.min(this.w, this.h) * 0.42 / far; }
    this.z = Math.min(this.z, this.most());
  }
  cycle(d) { const l = ['ship', ...Sim.ORDER.filter(b => b.star === this.sys).map(b => b.i)]; this.look(l[(l.indexOf(this.focus) + d + l.length) % l.length]); }
  spin(dx, dy) { this.az += dx * 0.006; this.tilt = clamp(this.tilt + dy * 0.006, 0, Math.PI); }
  // turned coordinates: right, up and toward you. North is up when seen edge-on.
  turned([x, y, z]) { const c = Math.cos(this.az), s = Math.sin(this.az), e = Math.cos(this.tilt), k = Math.sin(this.tilt), X = x * c + y * s, Y = x * s - y * c; return [X, Y * e - z * k, -Y * k - z * e]; }
  axes() { const c = Math.cos(this.az), s = Math.sin(this.az), e = Math.cos(this.tilt), k = Math.sin(this.tilt); return { up: [s * e, -c * e, -k], out: [-s * k, c * k, -e] }; }
  flat(q) { const m = 1 - q[2] / this.D; if (m < 0.02) return null; const k = this.k / m; return [this.w / 2 + this.px + q[0] * k, this.h / 2 + this.py - q[1] * k, k]; }   // null when behind the camera
  xy(p) { return this.flat(this.turned(add(p, this.o, -1))); }
  spot(p) { return this.xy(p) || [-1e4, -1e4, 0]; }
  hid(p, skip) {                             // is a world in the way?
    const q = this.turned(add(p, this.o, -1)), d = [q[0], q[1], q[2] - this.D], dd = dot(d, d);
    for (const b of this.big) { if (b.i === skip) continue; const c = b.c; if (Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < b.R * 0.99) return true; const t = (c[0] * d[0] + c[1] * d[1] + (c[2] - this.D) * d[2]) / dd; if (t > 0 && t < 1 && Math.hypot(c[0] - d[0] * t, c[1] - d[1] * t, c[2] - this.D - d[2] * t) < b.R * 0.998) return true; }
    return false;
  }
  aimCamera(f) {
    const goal = this.focus === 'ship' ? add(xyz(absPos(f.b, f.t)), f.pos) : xyz(absPos(BODIES[this.focus], f.t)); this.o = goal; this.k = this.z;
    if (this.ease) {                   // glide: the camera moves in a straight line while the zoom changes evenly
      const e = this.ease, s0 = (performance.now() - e.at) / 550; if (s0 >= 1) this.ease = null; else { const s = s0 * s0 * (3 - 2 * s0); this.k = Math.exp(Math.log(e.k) * (1 - s) + Math.log(this.z) * s); const a = 1 / e.k, b = 1 / this.z, u = Math.abs(b / a - 1) < 0.01 ? s : (1 / this.k - a) / (b - a); this.o = add(mul(e.o, 1 - u), goal, u); }
    }
    if (this.focus === 'ship' && !this.ease) { const c = xyz(absPos(f.b, f.t)), out = this.axes().out; for (let i = 0; i < 60 && len(add(add(this.o, out, this.F / this.k), c, -1)) < f.b.R * 1.03; i++) this.k /= 1.12; }   // never inside the ground
    this.D = this.F / this.k; this.big = [];
    for (const b of BODIES) { if (b.star !== this.sys) continue; const c = this.turned(add(xyz(absPos(b, f.t)), this.o, -1)), q = this.flat(c); if (q && b.R * q[2] > 2) this.big.push({ c, R: b.R, i: b.i }); }
  }
  // ---------- Paths ----------
  // Each path is drawn around where its world will be when you get there.
  origin(L, t) { const b = BODIES[L.body], chain = []; for (let q = this.f.body; q >= 0; q = BODIES[q].parent) chain.push(q); if (chain.includes(L.body)) return { p: xyz(absPos(b, t)) }; const p = absPos(BODIES[b.parent], t), q = relPos(b, L.k.tp < 0 ? L.t0 - L.k.tp : L.t0); return { p: add(xyz(p), xyz(q)), ghost: true }; }
  ecc(k, tp) { let M = k.n * tp, E = M; for (let i = 0; i < 30; i++) E -= (E - k.e * Math.sin(E) - M) / (1 - k.e * Math.cos(E)); return E; }
  line(list, col, { dash, wide = 2, from = 1, to = 1 } = {}) {   // fades from one end to the other
    const g = this.g, n = list.length, step = from === to ? n : Math.ceil(n / 24); g.strokeStyle = col; g.lineWidth = wide; g.lineJoin = 'round'; g.setLineDash(dash || []); let run = 0;
    for (let i = 0; i < n - 1; i += step) { g.globalAlpha = from + (to - from) * i / n; g.lineDashOffset = run; g.beginPath(); let pen = false; for (let j = i; j <= Math.min(n - 1, i + step); j++) { const p = list[j]; if (!p) { pen = false; continue; } const x = clamp(p[0], -3e4, 3e4), y = clamp(p[1], -3e4, 3e4); if (dash && pen && j > i) run += Math.min(1e4, Math.hypot(p[0] - list[j - 1][0], p[1] - list[j - 1][1])); pen ? g.lineTo(x, y) : g.moveTo(x, y); pen = true; } g.stroke(); }
    g.setLineDash([]); g.globalAlpha = 1;
  }
  path(legs, cols, plan) {
    const g = this.g, f = this.f, t = f.t, S = plan ? '*' : '';
    legs.forEach((L, i) => {
      const o = this.origin(L, t), b = BODIES[L.body], loop = isFinite(L.k.T), span = Math.min(L.tEnd, L.t0 + (loop ? L.k.T : 1e99)) - L.t0, n = 220, c = cols[i % cols.length], at = dt => xyz(kepler(L.s, dt, b.mu)), list = [];
      const w = this.spot(o.p); if ((isFinite(L.k.ap) ? Math.min(L.k.ap, b.soi) : b.soi) * w[2] < 14) return;   // too small to read from here
      if (o.ghost) { const r = Math.max(4, b.R * w[2]); g.globalAlpha = 0.4; g.fillStyle = b.col; g.beginPath(); g.arc(w[0], w[1], r, 0, TAU); g.fill(); g.globalAlpha = 1; this.tag(b.name + ' when you arrive', w[0], w[1] + r + 17); }
      const E0 = loop && this.ecc(L.k, L.k.tp), dE = loop && this.ecc(L.k, L.k.tp + span) - E0;
      const put = q => { let dt = q * span; if (loop && L.k.e > 0.02) { const E = E0 + q * dE; dt = clamp((E - L.k.e * Math.sin(E)) / L.k.n - L.k.tp, 0, span); }   // even spacing in angle looks smooth near the low point
        const p = add(o.p, at(dt)), a = this.hid(p) ? null : this.xy(p); list.push(a); if (!plan) this.pts.push(a && [a[0], a[1], L.t0 + dt]); };
      for (let j = 0; j <= n; j++) { put(j / n); if (j < 2 || j >= n - 2 && j < n) for (let m = 1; m < 12; m++) put((j + m / 12) / n); }   // finer beside the ship
      if (!plan) this.pts.push(null);
      this.line(list, c, plan ? { dash: [8, 6], wide: 2 } : { wide: 2.6, from: 1, to: loop && L.type === 'loop' ? 0.35 : 0.8 });
      if (f.landed) return;
      const mark = (id, name, title, dt, extra) => { if (dt < 0 || dt > span * 1.001) return; const p = at(dt), P = add(o.p, p); if (this.hid(P)) return; const a = this.xy(P); if (a) this.tags.push({ id: id + S, name, title, x: a[0], y: a[1], c, t: L.t0 + dt, main: extra || UI.km(len(p) - b.R) }); };
      if (L.k.pe > b.R) mark('Pe' + i, 'Pe', 'Low point', L.k.toPe); if (isFinite(L.k.ap) && L.type !== 'exit') mark('Ap' + i, 'Ap', 'High point', L.k.toAp);
      if (L.type === 'enter') mark('in' + i, 'In', `${BODIES[L.next].name} encounter`, span, `${BODIES[L.next].name} encounter`); if (L.type === 'exit') mark('out' + i, 'Out', `${b.name} escape`, span, `${b.name} escape`); if (L.type === 'floor') mark('end' + i, b.atm ? 'Air' : 'Hit', b.atm ? 'You reach the air here' : 'You hit the ground here', span, b.atm ? 'Into the air' : 'Impact');
      if (L.close && !legs.some(l => l.type === 'enter')) this.miss(add(o.p, at(L.close.t - L.t0)), add(o.p, xyz(relPos(BODIES[L.close.body], L.close.t))), BODIES[L.close.body].name, L.close, BODIES[L.close.body].col, 'close' + S);
    });
  }
  miss(p, q, name, { t, d }, c, id) { const a = this.xy(p), b = this.xy(q); if (!a || !b) return; const g = this.g; g.strokeStyle = c; g.globalAlpha = 0.7; g.lineWidth = 1; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]); for (const v of [a, b]) { g.beginPath(); g.arc(v[0], v[1], 4, 0, TAU); g.stroke(); } g.globalAlpha = 1; this.tags.push({ id: id.replace('close', 'near'), name: 'Near', title: `Closest to ${name}`, x: a[0], y: a[1], c, t, main: `${UI.km(d)} from ${name}` }); }
  // Where the path crosses the target's tilt, and where the two come closest. Worked out once per new plan.
  study(f, plan) {
    if (plan.x_) return plan.x_; const X = plan.x_ = [], planned = plan.next && plan.next.length && f.node && f.node.dv > 0.5, legs = planned ? plan.next : plan.legs, rec = f.target, aim = this.aim !== null ? BODIES[this.aim] : null; if (!legs || !rec && !aim) return X;
    let at, H, home, name, c = '#7ff0c0';
    if (rec) { const q = Sim.where(rec, f.t); if (!q || q.landed || !q.leg) return X; home = q.body; name = rec.name; H = q.leg.k.h; at = t => xyz(kepler(q.leg.s, t - q.leg.t0, BODIES[home].mu)); }
    else { if (aim.parent < 0) return X; home = aim.parent; name = aim.name; at = t => xyz(relPos(aim, t)); H = cross3(at(f.t), at(f.t + 1e-3 / Math.abs(aim.n))); c = aim.col; }
    const L = legs.find(l => l.body === home); if (!L) return X; const mu = BODIES[home].mu, U = unit(H), span = Math.min(L.tEnd - L.t0, isFinite(L.k.T) ? L.k.T : 1e99), n = 240, P = t => xyz(kepler(L.s, t - L.t0, mu)), side = t => dot(P(t), U), D = t => len(add(P(t), at(t), -1));
    const off = Sim.angle(L.k.h, H) * 180 / Math.PI; let s0 = side(L.t0), d1 = D(L.t0), d2 = 1e99, best = null;
    for (let i = 1; i <= n; i++) {
      const t = L.t0 + span * i / n, s = side(t), d = D(t);
      if (off > 0.05 && s0 * s < 0) { let a = L.t0 + span * (i - 1) / n, e = t; for (let j = 0; j < 40; j++) { const m = (a + e) / 2; if (side(m) * s0 > 0) a = m; else e = m; } X.push({ k: s > 0 ? 'AN' : 'DN', L, t: a, off, name, c }); }
      if (d1 <= d && d1 <= d2 && i > 1 && (!best || d1 < best.d + 1)) { let a = L.t0 + span * (i - 2) / n, e = t; for (let j = 0; j < 40; j++) { const m = a + (e - a) * 0.382, q = a + (e - a) * 0.618; if (D(m) < D(q)) e = q; else a = m; } const dm = D(a); if (!best || dm < best.d) best = { t: a, d: dm }; }
      s0 = s; d2 = d1; d1 = d;
    }
    if (best && !(aim && !rec && L.close && L.close.body === aim.i) && L.type !== 'enter') X.push({ k: 'near', L, ...best, p: P(best.t), q: at(best.t), name, c }); return X;
  }
  // ---------- Words and signs ----------
  tag(s, x, y, c = INK, soft) { const g = this.g; g.font = '600 13px Barlow, system-ui, sans-serif'; const w = g.measureText(s).width / 2 + 3, box = [x - w, y - 13, x + w, y + 5]; if (soft && this.hits(box)) return false; this.boxes.push(box); g.textAlign = 'center'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = 'rgba(7,7,15,.85)'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); return true; }
  hits(b) { return this.boxes.some(q => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1]); }
  signs() {                            // little flags on the path. Point at one to read it, click to keep it open.
    const g = this.g, t = this.f.t, hot = this.over && this.over.kind === 'sign' ? this.over.id : null;
    for (const m of this.tags) {
      g.font = '700 13px Barlow, system-ui, sans-serif'; const w = g.measureText(m.name).width / 2 + 7, open = m.id === hot || this.pin.has(m.id), tall = open ? 36 : 0; let y = m.y - 9, d = -1;
      const X = m.x; for (const [D, o, s = 0] of [[-1, 9], [1, 9], [-1, 34], [1, 34], [-1, 20, -80], [1, 20, 80], [-1, 20, 80], [1, 20, -80], [-1, 62], [1, 62], [1, 60, 95], [-1, 60, -95], [-1, 95]]) { const Y = m.y + D * o, W = open ? 36 : w, x = X + s; if (!this.hits(D < 0 ? [x - W, Y - 20 - tall, x + W, Y] : [x - W, Y, x + W, Y + 20 + tall])) { y = Y; d = D; m.x = x; break; } } const top = d < 0 ? y - 19 : y;
      if (Math.abs(y - m.y) > 12 || m.x !== X) { g.strokeStyle = m.c; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X, m.y); g.lineTo(m.x, y); g.stroke(); }
      g.fillStyle = m.c; g.strokeStyle = m.id === hot ? '#fff' : DARK; g.lineWidth = 2; g.beginPath(); g.roundRect(m.x - w, top, w * 2, 19, 4); g.stroke(); g.fill(); g.beginPath(); g.moveTo(m.x - 5, y); g.lineTo(m.x, y - d * (m.x === X ? 7 : 0)); g.lineTo(m.x + 5, y); g.fill(); g.fillStyle = DARK; g.textAlign = 'center'; g.fillText(m.name, m.x, top + 14.5); g.fillStyle = m.c; g.beginPath(); g.arc(X, m.y, 3, 0, TAU); g.fill();
      m.box = [m.x - w - 4, top - 4, m.x + w + 4, top + 23]; this.boxes.push([m.x - w, top, m.x + w, top + 19]);
      if (open) { const l = [m.main, `in ${UI.dur(m.t - t)}`]; if (m.id === hot && m.title !== m.main) l.unshift(m.title); if (d < 0) l.reverse(); l.forEach((s, i) => this.tag(s, m.x, d < 0 ? top - 7 - i * 16 : top + 34 + i * 16, INK)); }
    }
  }
  // ---------- Burn handles: pull one to add speed that way. The further you pull, the faster it goes. ----------
  gizmo(f) {
    this.grips = []; this.nxy = null; const n = f.node; if (!n) return; const g = this.g, L = { body: n.body, k: Sim.orbit(n, BODIES[n.body].mu), t0: n.t }, o = this.origin(L, f.t).p, P = add(o, xyz(n)), c = this.xy(P); if (!c) return; const [x, y] = c; this.nxy = [x, y]; const fade = this.hid(P) ? 0.45 : 1;
    if (!n.used) {
      const F = unit(vxyz(n)), N = unit(cross3(xyz(n), F)), ax = { pro: F, nrm: N, rad: cross3(F, N) }, pull = this.grab;
      const set = HANDLES.map(([k, s, col]) => { const q = this.turned(mul(ax[k], s)), l = Math.hypot(q[0], q[1]) || 1e-6, dir = l < 0.02 ? [s * 0.7, -0.7] : [q[0] / l, -q[1] / l], on = pull && pull.k === k && pull.s === s, r = 34 + 40 * l + (on ? pull.p : 0); return { k, s, col, dir, r, x: x + dir[0] * r, y: y + dir[1] * r, deep: q[2], on }; }).sort((a, b) => a.deep - b.deep);
      for (const h of set) {
        const hot = h.on || this.over && this.over.kind === 'grip' && this.over.k === h.k && this.over.s === h.s, r = hot ? 12 : 10; g.globalAlpha = fade; g.strokeStyle = h.col; g.lineWidth = h.on ? 4 : 2.5; g.beginPath(); g.moveTo(x + h.dir[0] * 13, y + h.dir[1] * 13); g.lineTo(h.x - h.dir[0] * r, h.y - h.dir[1] * r); g.stroke();
        g.fillStyle = hot ? h.col : DARK; g.lineWidth = 2.5; g.beginPath(); g.arc(h.x, h.y, r, 0, TAU); g.fill(); g.stroke(); g.strokeStyle = g.fillStyle = hot ? DARK : h.col; g.lineWidth = 2; g.beginPath(); const a = h.x, b = h.y, u = 4.5;
        if (h.k === 'pro') { if (h.s > 0) { g.arc(a, b, 2.5, 0, TAU); g.fill(); } else { g.moveTo(a - u, b - u); g.lineTo(a + u, b + u); g.moveTo(a + u, b - u); g.lineTo(a - u, b + u); g.stroke(); } }
        else if (h.k === 'nrm') { g.moveTo(a, b - u * h.s); g.lineTo(a + u, b + u * 0.8 * h.s); g.lineTo(a - u, b + u * 0.8 * h.s); g.closePath(); h.s > 0 ? g.fill() : g.stroke(); }
        else { const [i, j] = h.dir; g.moveTo(a - i * 3 - j * 4.5, b - j * 3 + i * 4.5); g.lineTo(a + i * 5, b + j * 5); g.lineTo(a - i * 3 + j * 4.5, b - j * 3 - i * 4.5); g.closePath(); h.s > 0 ? g.fill() : g.stroke(); }
        this.grips.push(h); this.boxes.push([h.x - 13, h.y - 13, h.x + 13, h.y + 13]); if (hot) this.tip = [NAMES[h.k][h.s > 0 ? 0 : 1], h.x + h.dir[0] * 28, h.y + h.dir[1] * 24 + 5];
      }
    }
    const hot = this.grab && this.grab.k === 't' || this.over && this.over.kind === 'node'; g.globalAlpha = fade; g.fillStyle = hot ? GRAB : 'rgba(11,12,18,.8)'; g.strokeStyle = GRAB; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 10, 0, TAU); g.fill(); g.stroke(); g.fillStyle = hot ? DARK : GRAB; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); g.globalAlpha = 1; this.boxes.push([x - 13, y - 13, x + 13, y + 13]);
  }
  // ---------- One frame ----------
  draw(f, plan) {
    this.f = f; if (!this.z) this.fit(f); this.aimCamera(f); const { g, w, h } = this, t = f.t, last = { tags: this.tags, pts: this.pts, worlds: this.worlds }; g.clearRect(0, 0, w, h); this.pts = []; this.tags = []; if (!((this.tick = (this.tick || 0) + 1) % 20) || !this.walls) this.walls = [...document.querySelectorAll('#dial,#alt,#burn,#nums,#res,#stages,#clock')].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => [r.left, r.top, r.right, r.bottom]); this.boxes = [...this.walls]; this.worlds = []; this.tip = null; this.over = this.hover && !this.grab ? this.pick(this.hover[0], this.hover[1], last) : null;
    if (this.stars) { this.tags = []; this.pts = []; this.worlds = []; this.pins = []; this.grips = []; this.sxy = this.nxy = null; if (this.hover) this.over = StarMap.pick(...this.hover); StarMap.draw(this, f); return; }
    const hot = this.over && this.over.kind === 'body' ? this.over.i : null, mine = f.b.star === this.sys;
    for (const b of BODIES) {
      if (b.star !== this.sys) continue;
      const p = xyz(absPos(b, t)), s = this.xy(p);
      if (b.parent >= 0) {
        const q = xyz(absPos(BODIES[b.parent], t)), c = this.spot(q), R = b.a * (c[2] || this.k); if (R < 16 && hot !== b.i) continue;
        if (R < 3e5) { const list = []; for (let i = -100; i <= 100; i++) { const P = add(q, xyz(relPos(b, t + Math.PI * (i / 100) ** 3 / b.n))); list.push(this.hid(P) ? null : this.xy(P)); } this.line(list, b.col, { wide: b.i === hot || b.i === this.aim ? 2.2 : 1.3, from: 0.55, to: 0.55 }); }
      }
      if (s) this.worlds.push({ b, x: s[0], y: s[1], r: b.R * s[2], S: b.soi * s[2], far: this.hid(p, b.i) });
    }
    if (!f.landed && plan.legs && mine) {
      this.path(plan.legs, PATH); if (plan.next) this.path(plan.next, PLAN, true);
      for (const x of this.study(f, plan)) { const o = this.origin(x.L, t).p; if (Math.min(isFinite(x.L.k.ap) ? x.L.k.ap : 1e99, BODIES[x.L.body].soi) * this.spot(o)[2] < 24) continue; if (x.k === 'near') this.miss(add(o, x.p), add(o, x.q), x.name, x, x.c, 'close'); else { const P = add(o, xyz(kepler(x.L.s, x.t - x.L.t0, BODIES[x.L.body].mu))), a = !this.hid(P) && this.xy(P); if (a && x.t > t) this.tags.push({ id: x.k, name: x.k, title: x.k === 'AN' ? `You cross ${x.name}’s orbit going north` : `You cross ${x.name}’s orbit going south`, x: a[0], y: a[1], c: x.c, t: x.t, main: `${x.off.toFixed(1)}° off` }); } }
    }
    if (mine) this.gizmo(f); else { this.grips = []; this.nxy = this.sxy = null; } this.ships(f, plan); this.camps(f); if (mine) this.me(f); this.signs(); this.names(hot); if (this.tip) this.tag(...this.tip);
    if (this.over && this.over.kind === 'path') { const [x, y, at] = this.over.p; g.strokeStyle = GRAB; g.fillStyle = DARK; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); g.stroke(); this.tag(`in ${UI.dur(at - t)}`, x, y + 24, GRAB); }
  }
  names(hot) {
    const g = this.g; for (const q of this.worlds.sort((a, b) => (b.b.i === this.focus) - (a.b.i === this.focus) || b.b.R - a.b.R)) {
      const { b, x, y, r } = q, on = b.i === hot || b.i === this.aim; q.dot = r < 4; if (q.far) continue; if (q.dot) { g.fillStyle = b.col; g.strokeStyle = DARK; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, b.parent >= 0 ? 4 : 6, 0, TAU); g.fill(); g.stroke(); }
      if (on) { g.strokeStyle = b.i === this.aim ? '#ff7ab8' : INK; g.lineWidth = 2; g.beginPath(); g.arc(x, y, Math.max(r * 1.03, 5) + 5, 0, TAU); g.stroke(); if (q.S > 14 && q.S < 3e3 && b.i !== 1) { g.globalAlpha = 0.35; g.lineWidth = 1; g.setLineDash([4, 5]); g.beginPath(); g.arc(x, y, q.S, 0, TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; } }
      if (r < 240) this.tag(b.name, x, y + Math.max(r * 1.04, 5) + 17, on ? '#fff' : '#c9ccd0', !on);
    }
  }
  me(f) { const g = this.g, P = add(xyz(absPos(f.b, f.t)), f.pos), s = this.xy(P); this.sxy = s; if (!s) return; const [x, y] = s, N = this.turned(f.nose); if (this.hid(P)) g.globalAlpha = 0.4; g.save(); g.translate(x, y); g.rotate(Math.atan2(N[0], N[1])); g.fillStyle = '#d3273e'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore(); g.globalAlpha = 1; this.boxes.push([x - 9, y - 9, x + 9, y + 9]); if (this.over && this.over.kind === 'me') this.tag(f.label || 'Your ship', x, y + 26); }
  // other ships: orbit line, marker and name
  ships(f) {
    const g = this.g; this.pins = []; for (const rec of f.others || []) {
      const q = Sim.where(rec, f.t); if (!q || q.trip || BODIES[q.body].star !== this.sys) continue; const o = xyz(absPos(BODIES[q.body], f.t)), P = add(o, xyz(q)), s = this.xy(P), on = rec.id === f.tgt, hot = this.over && this.over.kind === 'ship' && this.over.id === rec.id, c = on ? '#7ff0c0' : hot ? '#fff' : '#9aa0b4';
      if (!q.landed && q.leg && isFinite(q.leg.k.T)) { const R = q.leg.k.ap * this.spot(o)[2]; if (R < 9) continue; if (R < 3e5) { const list = []; for (let i = 0; i <= 140; i++) { const p = add(o, xyz(kepler(q.leg.s, q.leg.k.T * i / 140, BODIES[q.body].mu))); list.push(this.hid(p) ? null : this.xy(p)); } this.line(list, c, { wide: on || hot ? 2 : 1.3, from: on || hot ? 0.9 : 0.45, to: on || hot ? 0.9 : 0.45 }); } }
      if (!s) continue; const [x, y] = s; g.globalAlpha = this.hid(P) ? 0.4 : 1; g.fillStyle = c; g.strokeStyle = DARK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 7, y); g.lineTo(x, y + 7); g.lineTo(x - 7, y); g.closePath(); g.stroke(); g.fill(); g.globalAlpha = 1; if (on || hot) this.tag(rec.name, x, y + 22, c); this.pins.push([x, y, rec.id]);
    }
  }
  // your bases, while their world is big enough to see them on
  camps(f) { const g = this.g; for (const p of this.posts || []) { const b = BODIES[p.body]; if (b.star !== this.sys) continue; const o = xyz(absPos(b, f.t)), P = add(o, mul(Sim.turnZ(p.u, (b.w || 0) * f.t), b.R * 1.002)); if (b.R * this.spot(o)[2] < 30) continue; const far = this.hid(P), s = this.xy(P); if (!s) continue; const [x, y] = s; g.globalAlpha = far ? 0.4 : 1; g.fillStyle = '#8fc4ff'; g.strokeStyle = DARK; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 6, y + 4); g.lineTo(x - 6, y - 1); g.arc(x, y - 1, 6, Math.PI, 0); g.lineTo(x + 6, y + 4); g.closePath(); g.stroke(); g.fill(); this.tag(p.name, x, y + 19, '#8fc4ff', true); g.globalAlpha = 1; } }
  // ---------- What is under the pointer? ----------
  pick(x, y, last = {}, r = 14) {
    if (this.stars) return StarMap.pick(x, y, r + 10);
    const near = (p, d) => p && Math.hypot(p[0] - x, p[1] - y) < d; let b = null, d = r + 3;
    if (near(this.nxy, r)) return { kind: 'node' }; for (const h of this.grips) { const q = Math.hypot(h.x - x, h.y - y); if (q < d) { d = q; b = { kind: 'grip', k: h.k, s: h.s, dir: h.dir }; } } if (b) return b;
    for (const m of last.tags || this.tags) if (m.box && x > m.box[0] && x < m.box[2] && y > m.box[1] && y < m.box[3] && y !== m.y) return { kind: 'sign', id: m.id };
    const s = this.ship(x, y, r); if (s) return { kind: 'ship', id: s }; const W = last.worlds || this.worlds || [], w = W.find(q => q.r < 9 && !q.far && near([q.x, q.y], r)); if (w) return { kind: 'body', i: w.b.i }; const p = this.near(x, y, r, last.pts); if (near(this.sxy, r) && !(p && Math.hypot(p[0] - x, p[1] - y) < 4 && !near(this.sxy, 9))) return { kind: 'me' }; if (p) return { kind: 'path', p };
    const big = W.filter(q => q.r >= 9 && near([q.x, q.y], q.r)).sort((a, b) => a.r - b.r)[0]; return big ? { kind: 'body', i: big.b.i } : null;
  }
  point(x, y) { this.hover = x === undefined ? null : [x, y]; if (this.hover) return this.pick(x, y); }
  ship(x, y, r = 16) { let b = null, d = r; for (const p of this.pins || []) { const q = Math.hypot(p[0] - x, p[1] - y); if (q < d) { d = q; b = p[2]; } } return b; }
  near(x, y, r = 16, pts = this.pts) {  // closest place on your path: x, y, time
    let b = null, d = r; for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1]; if (!p || !q) continue; const u = q[0] - p[0], v = q[1] - p[1], k = clamp(((x - p[0]) * u + (y - p[1]) * v) / (u * u + v * v || 1), 0, 1), e = Math.hypot(p[0] + u * k - x, p[1] + v * k - y); if (e < d) { d = e; b = [p[0] + u * k, p[1] + v * k, p[2] + (q[2] - p[2]) * k]; } } return b;
  }
}
OrbitMap.FOV = FOV; window.OrbitMap = OrbitMap;
})();
