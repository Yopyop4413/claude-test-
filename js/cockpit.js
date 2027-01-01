// The cockpit screens, laid out like an A320's: primary flight display, navigation display, and engine and warning display.
// Only drawing and reading the flight here; the panel you dial numbers into lives in main.js.
(function () {
'use strict';
const S = window.Sim, { dot, unit, cross3, east, clamp, mul, add, len, xyz, kepler, relPos, BODIES, HOME, RUNWAY } = S, P = Math.PI, TAU = P * 2, D = P / 180;
const W = '#f4f4f0', GRN = '#2fe36c', CYN = '#36d6f2', AMB = '#ffa726', RED = '#ff3b3b', MAG = '#ff6bf0', YEL = '#ffe04a', GRY = '#5b6166', TAPE = '#4a5057';
const font = (g, k, w = 600) => { g.font = `${w} ${k}px Barlow, system-ui, sans-serif`; };
const text = (g, t, x, y, k, c = W, a = 'left', w) => { font(g, k, w); g.fillStyle = c; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(t, x, y); };
const line = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]); g.stroke(); };
const shape = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
const step = (v, l) => { for (const [m, s] of l) if (v < m) return s; const q = 10 ** Math.floor(Math.log10(v / 20)); return q * (v / 20 / q > 5 ? 10 : v / 20 / q > 2 ? 5 : 2); };
const start = c => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.setLineDash([]); g.lineCap = 'butt'; g.lineJoin = 'miter'; g.fillStyle = '#050607'; g.fillRect(0, 0, c.width, c.height); return g; };
const short = v => Math.abs(v) >= 1e12 ? [v / 1e12, 'B km'] : Math.abs(v) >= 1e9 ? [v / 1e9, 'M km'] : Math.abs(v) >= 1e4 ? [v / 1e3, 'km'] : [v, 'm'];
const dist = v => { const [a, u] = short(v); return (Math.abs(a) < 100 && u !== 'm' ? a.toFixed(1) : Math.round(a).toLocaleString('en-US')) + ' ' + u; };

// ---------- What the autopilot is doing, in airliner words: thrust, up and down, left and right, then what is switched on ----------
const SAS = { pro: 'PRO', retro: 'RETRO', nrm: 'NORTH', anti: 'SOUTH', up: 'VERT', node: 'BURN', tgt: 'TGT', stop: 'STOP', hold: 'HOLD' };
function modes(f, fd) {
  const a = f.auto, s = f.sel, n = f.node, low = f.agl < 15, burn = f.thr > 0.02, man = f.thr > 0.99 ? 'TOGA' : f.thr > 0.02 ? 'THR' : 'IDLE'; let q;
  if (f.trip) q = ['', 'CROSS', 'NAV'];
  else if (a === 'ascend') q = [f.count !== null ? 'ARMED' : f.autoStep ? 'THR ORB' : 'THR CLB', f.autoStep ? 'ORB' : 'CLB', 'NAV'];
  else if (a === 'takeoff') q = ['TOGA', 'SRS', f.landed || f.rolling ? 'RWY' : 'RWY TRK'];
  else if (a === 'runway') q = f.rolling || f.landed ? ['IDLE', 'ROLL OUT', ''] : f.autoStep === 2 ? low ? ['RETARD', 'FLARE', 'LOC'] : ['SPEED', 'G/S', 'LOC'] : ['SPEED', 'ALT', 'NAV'];
  else if (a === 'cruise') { const d = s.alt - f.alt; q = [f.floor ? 'A.FLOOR' : 'SPEED', s.vs != null ? `V/S ${s.vs > 0 ? '+' : ''}${s.vs}` : Math.abs(d) < 60 ? 'ALT' : Math.abs(d) < 250 ? 'ALT*' : d > 0 ? 'CLB' : 'DES', 'HDG']; }
  else if (a === 'land') q = [burn ? 'THR LAND' : 'IDLE', low ? 'FLARE' : f.autoStep ? 'LAND' : 'DEORBIT', 'NAV'];
  else if (a === 'node') q = [burn ? 'THR BURN' : 'IDLE', n && !n.used ? 'ALIGN' : 'BURN', 'NAV'];
  else if (a === 'meet') q = [burn ? 'THR' : 'IDLE', 'DOCK', 'TGT'];
  else q = [f.athr ? f.floor ? 'A.FLOOR' : 'SPEED' : `MAN ${man}`, f.landed ? '' : SAS[f.sas] || '', ''];
  return { q, man: !a && !f.athr, on: [a || f.trip ? 'AP1' : '', fd ? '1FD2' : '', a || f.athr ? 'A/THR' : ''] };
}
let last = ['', '', ''], since = [0, 0, 0];

// ---------- Warnings ----------
function alerts(f, link) {
  const l = [], s = f.secs[0], w = (t, d) => l.push({ lv: 2, t, d }), c = (t, d) => l.push({ lv: 1, t, d }), air = f.b.atm && f.inAir, fall = -f.vert, soon = fall > 1 ? f.agl / fall : 1e9;
  if (f.dead || !f.launched || f.trip) return l;
  if (f.stall) w('STALL', 'NOSE DOWN'); if (f.heat > 0.8) w('OVERHEAT', air && f.kit.crewed ? 'SHIELD FORWARD' : 'SLOW DOWN');
  if (!f.auto && !f.landed && !f.chute && soon < 9 && fall > (f.plane ? 9 : 14) && f.agl < 4000) w(f.plane ? 'SINK RATE' : 'TERRAIN', f.plane ? 'PULL UP' : 'BRAKE');
  if (f.flat) w('ELEC BAT FLAT', 'GET SUNLIGHT'); else if (f.kit.cap && f.pow / f.kit.cap < 0.15 && f.net < 0) c('ELEC BAT LO', 'GET SUNLIGHT');
  if ((s.lit || s.jet) && s.cap && s.fuel <= 0 && !f.landed) c('ENG FLAME OUT', f.secs.length > 1 ? 'STAGE' : ''); else if (s.lit && s.cap && s.fuel / s.cap < 0.08 && f.thrusting) c('FUEL LO LVL', f.secs.length > 1 ? 'STAND BY TO STAGE' : 'SAVE FUEL');
  if (f.q > 32 && f.thr > 0.75) c('HI AIR PRESS', 'REDUCE THRUST'); if (f.gf > 6) c('G LOAD HI', f.thr > 0.3 ? 'REDUCE THRUST' : ''); if (link && !link.ok && !f.flat) c('COM NO SIGNAL', ''); if (f.floor) c('A.FLOOR', 'ADD SPEED');
  return l.sort((a, b) => b.lv - a.lv);
}
const memos = (f, link) => [f.flow && 'FUEL XFER', f.count !== null && 'COUNTDOWN', !f.launched && f.count === null && 'T.O. CONFIG NORMAL', f.dest != null && `NAV ${BODIES[f.dest].name.toUpperCase()}`, f.secs.some(s => s.gear) && f.alt < 3e3 && 'LDG GEAR DN', f.secs.some(s => s.legs) && f.low && !f.plane && 'LEGS', f.brakes && (f.landed || f.rolling ? 'BRAKES ON' : 'SPD BRK'), f.flapping && 'AIR BRAKES', f.chute && 'CANOPY OUT', f.lamps && 'LIGHTS ON', f.drilling && 'MILL ON', link?.ok && 'RADIO LINKED'].filter(Boolean);

// ---------- Primary flight display ----------
function pfd(cv, f, o) {
  const g = start(cv), X = 268, Y = 318, R = 170, HW = 152, now = performance.now(), m = modes(f, o.fd);
  // mode line: five columns, a fresh mode is boxed for ten seconds
  for (let i = 1; i < 5; i++) line(g, GRY, 2, i * 128, 4, i * 128, 84);
  m.q.forEach((t, i) => { if (last[i] !== t) { last[i] = t; since[i] = now; } if (!t) return; const x = i * 128 + 64, c = i || !m.man ? GRN : W; font(g, 24); const w = Math.min(120, g.measureText(t).width + 12); if (now - since[i] < 1e4 || !i && m.man) { g.strokeStyle = W; g.lineWidth = 2; g.strokeRect(x - w / 2, 8, w, 30); } g.save(); g.translate(x, 24); g.scale(Math.min(1, 114 / g.measureText(t).width), 1); text(g, t, 0, 0, 24, c, 'center'); g.restore(); });
  m.on.forEach((t, i) => text(g, t, 576, 18 + i * 27, 23, W, 'center')); if (o.say) { font(g, 23); const w = g.measureText(o.say).width; g.save(); g.translate(256, 64); g.scale(Math.min(1, 370 / w), 1); g.fillStyle = '#050607'; g.fillRect(-w / 2 - 6, -14, w + 12, 28); text(g, o.say, 0, 0, 23, CYN, 'center'); g.restore(); } if (o.thr != null) text(g, `THR ${Math.round(clamp(o.thr, 0, 1) * 100)}%`, 448, 24, 23, CYN, 'center');

  // attitude
  const Rt = f.right, Rf = f.roof, N = f.nose, at = d => [dot(d, Rt), -dot(d, Rf), dot(d, N)], U = f.up, E = east(U), No = cross3(U, E), u = at(U), e = at(E), n = at(No), flat = Math.hypot(u[0], u[1]), lean = flat > 1e-3 ? Math.atan2(u[0], -u[1]) : 0;
  const pt = (p, h) => { const s = Math.sin(p), a = Math.cos(p) * Math.sin(h), b = Math.cos(p) * Math.cos(h); return [0, 1, 2].map(i => u[i] * s + e[i] * a + n[i] * b); };
  g.save(); g.translate(X, Y); g.save(); g.beginPath(); { const a = Math.acos(HW / R); g.arc(0, 0, R, -P + a, -a); g.arc(0, 0, R, a, P - a); g.closePath(); } g.clip();
  g.fillStyle = '#1b86d8'; g.fillRect(-R, -R, 2 * R, 2 * R); g.save(); g.rotate(lean); g.fillStyle = '#7d4a1f'; g.beginPath(); for (let i = 0; i <= 40; i++) { const h = P * i / 40; g.lineTo(Math.cos(h) * (R + 2), Math.sin(h) * u[2] * R); } g.arc(0, 0, R + 2, P, 0, true); g.fill(); g.restore();
  const curve = (fn, w, a, N = 40) => { g.lineWidth = w; g.globalAlpha = a; g.beginPath(); let on = false; for (let i = 0; i <= N; i++) { const [x, y, z] = fn(i / N); if (z > -1e-6) { on ? g.lineTo(x * R, y * R) : g.moveTo(x * R, y * R); on = true; } else on = false; } g.stroke(); g.globalAlpha = 1; };
  g.strokeStyle = W; for (const d of [-60, -30, 30, 60]) curve(t => pt(d * D, t * TAU), 1.5, 0.25); for (let h = 0; h < 12; h++) curve(t => pt((t - 0.5) * P * 0.94, h * P / 6), 1.5, h % 3 ? 0.14 : 0.3); curve(t => pt(0, t * TAU), 4, 1, 60);
  const word = (t, p, h, k, a = 1) => { const [x, y, z] = pt(p, h); if (z < 0.3) return; g.save(); g.globalAlpha = a; g.translate(x * R, y * R); g.rotate(lean); text(g, t, 0, 0, k, W, 'center', 700); g.restore(); };
  const co = f.course, steep = Math.abs(f.lean) > 1.25; for (let h = 0; h < 36; h++) curve(t => pt(-t * 0.035, h * 10 * D), 2, 0.8, 2);      // compass ticks hang from the horizon
  if (!steep) for (let d = -80; d <= 80; d += 5) { if (!d || Math.abs(d * D - f.lean) > 0.85) continue; const w = (d % 10 ? 0.045 : 0.12) / Math.cos(d * D), z = 1 - Math.abs(d * D - f.lean) / 1.1; curve(t => pt(d * D, co + (t * 2 - 1) * w), 3, z, 6); if (!(d % 10)) for (const s of [-1, 1]) word(Math.abs(d), d * D, co + s * w * 1.55, 21, z); }
  else for (const d of [-60, 60]) for (let q = 0; q < 4; q++) word(Math.abs(d), d * D, q * P / 2, 21, 0.8); for (let q = 0; q < 4; q++) word('NESW'[q], -0.13, q * P / 2, 25);

  // markers: ones behind you wait dimmed at the rim
  const mark = (v, tint, d) => { const [x, y, z] = at(unit(v)), back = z < 0, l = Math.hypot(x, y) || 1; let k = back ? (R - 4) / l : R; k = Math.min(k, (HW - 4) / Math.max(1e-6, Math.abs(x))); g.save(); g.translate((back && l < 1e-6 ? 1 : x) * k, y * k); g.globalAlpha = back ? 0.55 : 1; if (back) g.scale(0.7, 0.7); for (const [q, w] of [['#0c0d0e', 10], [tint, 4.5]]) { g.strokeStyle = q; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); d(); g.stroke(); } g.restore(); };
  const circle = r => { g.moveTo(r, 0); g.arc(0, 0, r, 0, 7); }, ln = (...p) => { g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); }, rel = o.rel, w = o.M === 'target' ? mul(rel.w, -1) : o.M === 'ground' ? xyz(f.air) : f.vel;
  if (!f.low) { const h = f.orb.h; mark(h, '#d9a6ff', () => { ln(0, -13, 13, 10); g.lineTo(-13, 10); g.closePath(); }); mark(mul(h, -1), '#d9a6ff', () => { ln(0, 13, 13, -10); g.lineTo(-13, -10); g.closePath(); }); }
  if (rel) mark(rel.p, '#ff9ad5', () => { ln(-15, -5, -15, -15); g.lineTo(-5, -15); ln(15, 5, 15, 15); g.lineTo(5, 15); circle(3); });
  if (o.dir) mark(o.dir, '#ffc05c', () => { g.moveTo(0, -19); g.lineTo(19, 0); g.lineTo(0, 19); g.lineTo(-19, 0); g.closePath(); });
  if (f.node) mark(f.node.b, '#8fc4ff', () => { ln(0, -17, 0, 17); ln(-17, 0, 17, 0); });
  if (len(w) > 0.3) { mark(mul(w, -1), '#ff8b98', () => { circle(12); ln(-8, -8, 8, 8); ln(8, -8, -8, 8); }); mark(w, '#6dffa0', () => { circle(10); ln(0, -10, 0, -22); ln(-10, 0, -26, 0); ln(10, 0, 26, 0); }); }
  g.lineJoin = 'round'; for (const s of [-1, 1]) { g.beginPath(); [[116, -6], [52, -6], [52, 24], [64, 24], [64, 6], [116, 6]].forEach(([x, y], i) => i ? g.lineTo(s * x, y) : g.moveTo(s * x, y)); g.closePath(); g.fillStyle = '#0a0a0a'; g.fill(); g.strokeStyle = YEL; g.lineWidth = 3; g.stroke(); } g.fillStyle = '#0a0a0a'; g.fillRect(-7, -7, 14, 14); g.strokeRect(-7, -7, 14, 14);
  o.bars(g, R, at); if (f.agl < 760 && (f.launched || f.prone)) { const h = Math.max(0, f.agl); font(g, 34, 700); const t = h < 10 ? h.toFixed(h < 3 && !f.landed ? 1 : 0) : String(Math.round(h / (h < 50 ? 1 : 5)) * (h < 50 ? 1 : 5)); g.fillStyle = 'rgba(5,6,7,.55)'; g.fillRect(-40, 118, 80, 38); text(g, t, 0, 138, 34, h < 30 && !f.landed ? AMB : GRN, 'center', 700); } g.restore();
  // bank scale and pointer
  for (const d of [-45, -30, -20, -10, 10, 20, 30, 45]) { const a = d * D - P / 2, l = d % 30 ? 9 : 15; line(g, W, 3, Math.cos(a) * (R + 3), Math.sin(a) * (R + 3), Math.cos(a) * (R + 3 + l), Math.sin(a) * (R + 3 + l)); } shape(g, YEL, 0, -R - 2, 9, -R - 18, -9, -R - 18); g.save(); g.rotate(lean); g.strokeStyle = YEL; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -R + 3); g.lineTo(11, -R + 20); g.lineTo(-11, -R + 20); g.closePath(); g.stroke(); g.restore(); g.restore();

  if (o.warn) { const c = o.warn.lv > 1 ? RED : AMB; font(g, 30, 700); const w = g.measureText(o.warn.t).width + 18; g.fillStyle = 'rgba(5,6,7,.75)'; g.fillRect(X - w / 2, Y - 106, w, 38); text(g, o.warn.t, X, Y - 86, 30, c, 'center', 700); }

  // runway beam: magenta diamonds on two scales
  if (o.ils) { const { loc, gs } = o.ils; for (const i of [-2, -1, 1, 2]) { g.strokeStyle = W; g.lineWidth = 2.5; g.beginPath(); g.arc(X + i * 52, Y + 184, 5, 0, 7); g.stroke(); g.beginPath(); g.arc(438, Y + i * 52, 5, 0, 7); g.stroke(); } line(g, YEL, 4, X, Y + 174, X, Y + 194); line(g, YEL, 4, 429, Y, 447, Y); const dia = (x, y) => { g.strokeStyle = MAG; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 12, y); g.lineTo(x, y - 8); g.lineTo(x + 12, y); g.lineTo(x, y + 8); g.closePath(); g.stroke(); }; dia(X + clamp(loc, -2.2, 2.2) * 52, Y + 184); dia(438, Y + clamp(gs, -2.2, 2.2) * 52); }

  // speed tape
  const V = Math.abs(o.V), top = Y - R, bot = Y + R, sv = step(V, [[12, 5], [200, 20], [600, 50], [2000, 100], [12e3, 200]]), kv = R / (2.1 * sv); g.save(); g.beginPath(); g.rect(4, top, 104, 2 * R); g.clip(); g.fillStyle = TAPE; g.fillRect(4, top, 84, 2 * R);
  for (let v = Math.max(0, Math.ceil((V - 2.2 * sv) / (sv / 2)) * sv / 2); v <= V + 2.2 * sv; v += sv / 2) { const y = Y - (v - V) * kv; line(g, W, 3, 76, y, 88, y); if (Math.round(v / sv * 2) % 2 === 0) text(g, V >= 1e6 ? (v / S.LIGHT * 100).toFixed(2) : v >= 1e4 ? (v / 1e3).toFixed(1) + 'k' : Math.round(v), 70, y, 24, W, 'right'); }
  line(g, W, 3, 88, V * kv + Y > bot ? bot : V * kv + Y, 88, top); if (o.slow) { const y = Y - (o.slow - V) * kv, y1 = Y - (o.slow * 1.15 - V) * kv; line(g, AMB, 4, 94, y1, 94, y); g.fillStyle = RED; for (let q = y; q < bot; q += 14) g.fillRect(92, q, 9, 8); }
  if (o.gain && Math.abs(o.gain) * kv * 10 > 8) { const y = Y - clamp(o.gain * 10 * kv, -R + 8, R - 8), s = Math.sign(o.gain); line(g, YEL, 3, 82, Y, 82, y); shape(g, YEL, 82, y - 6 * s, 76, y + 8 * s, 88, y + 8 * s); }
  if (o.wantV != null) { const y = clamp(Y - (o.wantV - V) * kv, top + 4, bot - 4); g.strokeStyle = o.free ? MAG : CYN; g.lineWidth = 4; g.beginPath(); g.moveTo(90, y); g.lineTo(106, y - 11); g.lineTo(106, y + 11); g.closePath(); g.stroke(); } g.restore();
  g.fillStyle = '#050607'; g.fillRect(4, Y - 17, 72, 34); g.strokeStyle = YEL; g.lineWidth = 2.5; g.strokeRect(4, Y - 17, 72, 34); text(g, V >= 1e6 ? (V / S.LIGHT * 100).toFixed(2) : V < 100 ? V.toFixed(1) : Math.round(V), 72, Y + 1, V >= 1e4 && V < 1e6 ? 24 : 28, GRN, 'right', 700); shape(g, YEL, 86, Y, 104, Y - 8, 104, Y + 8);
  text(g, { ground: f.b.atm ? 'AIR' : 'GND', orbit: 'ORBIT', target: 'TGT' }[o.M], 46, top - 38, 22, CYN, 'center'); text(g, V >= 1e6 ? '% light' : 'm/s', 46, top - 14, 20, W, 'center'); if (f.mach > 0.5) text(g, 'M ' + (f.mach < 1 ? f.mach.toFixed(2).slice(1) : f.mach.toFixed(1)), 46, bot + 24, 27, GRN, 'center'); if (o.wantV != null && Math.abs(o.wantV - V) * kv > R) text(g, Math.round(o.wantV), 46, o.wantV > V ? top + 14 : bot - 14, 22, o.free ? MAG : CYN, 'center');

  // height tape
  const H = o.H, hs = step(Math.abs(H), [[1500, 100], [6e3, 250], [15e3, 500], [1e5, 5e3], [1e6, 2e4]]), kh = R / (2.6 * hs), inKm = Math.abs(H) >= 1e4; g.save(); g.beginPath(); g.rect(450, top, 100, 2 * R); g.clip(); g.fillStyle = TAPE; g.fillRect(462, top, 74, 2 * R);
  for (let v = Math.ceil((H - 2.7 * hs) / (hs / 2)) * hs / 2; v <= H + 2.7 * hs; v += hs / 2) { const y = Y - (v - H) * kh; line(g, W, 3, 526, y, 536, y); if (Math.round(v / hs * 2) % 2 === 0 && v >= 0) { const [a, un] = inKm ? short(Math.max(v, 1e4)) : [v, 'm']; text(g, inKm ? String(+(v / (v >= 1e4 ? v / a : 1e3)).toPrecision(5)) : v, 520, y, 23, W, 'right'); } } line(g, W, 3, 536, top, 536, bot);
  { const y = Y - (H - Math.max(0, f.agl) - H) * kh; if (y < bot) { g.fillStyle = RED; g.fillRect(538, y, 10, bot - y); line(g, YEL, 3, 462, y, 536, y); } }
  if (o.wantH != null) { const y = clamp(Y - (o.wantH - H) * kh, top + 4, bot - 4); g.strokeStyle = o.free ? MAG : CYN; g.lineWidth = 4; g.beginPath(); g.moveTo(466, y - 22); g.lineTo(452, y - 22); g.lineTo(452, y - 7); g.lineTo(460, y); g.lineTo(452, y + 7); g.lineTo(452, y + 22); g.lineTo(466, y + 22); g.stroke(); } g.restore();
  const [hv, hu] = short(H); g.fillStyle = '#050607'; g.fillRect(456, Y - 24, 112, 48); g.strokeStyle = YEL; g.lineWidth = 3; g.strokeRect(456, Y - 24, 112, 48); const ht = hu === 'm' ? Math.round(hv).toLocaleString('en-US') : hv < 1000 ? hv.toFixed(hv < 100 ? 2 : 1) : Math.round(hv).toLocaleString('en-US'); g.save(); font(g, 33, 700); g.translate(560, Y + 1); g.scale(Math.min(1, 98 / g.measureText(ht).width), 1); text(g, ht, 0, 0, 33, GRN, 'right', 700); g.restore();
  text(g, o.low ? 'GROUND' : f.b.sea ? 'SEA' : 'ALT', 500, top - 38, 22, CYN, 'center'); text(g, hu, 500, top - 14, 20, W, 'center'); if (o.wantH != null) text(g, dist(o.wantH), 500, o.wantH > H ? bot + 22 : bot + 22, 22, o.free ? MAG : CYN, 'center');

  // climb and sink
  const vs = f.vert, vk = v => clamp(Math.sign(v) * Math.log10(1 + Math.abs(v)) / 3.6, -1, 1) * (R - 12); shape(g, '#2b3034', 576, top, 606, top, 636, top + 60, 636, bot - 60, 606, bot, 576, bot); for (const v of [1, 10, 100, 1000]) for (const s of [-1, 1]) { const y = Y - vk(v * s); line(g, W, 3, 588, y, 600, y); if (v > 1) text(g, v === 1000 ? '1k' : v, 584, y, 17, W, 'right'); } line(g, YEL, 4, 580, Y, 602, Y);
  const vy = Y - vk(vs), hot = f.low && vs < -60 && !f.chute && f.agl < 4e3 ? AMB : GRN; line(g, hot, 5, 636, Y - vk(vs) * 0.25, 598, vy); if (Math.abs(vs) > 0.5 && Math.abs(vs) < 1e5) { const t = Math.abs(vs) < 10 ? Math.abs(vs).toFixed(1) : String(Math.round(Math.abs(vs))), y = vy - Math.sign(vs) * 17; g.fillStyle = '#050607'; g.fillRect(592, y - 12, 46, 24); text(g, t, 636, y + 1, t.length > 3 ? 20 : 23, hot, 'right'); }

  // heading
  const hd = co / D, y0 = 540; g.save(); g.beginPath(); g.rect(X - HW, y0 - 20, 2 * HW, 60); g.clip(); g.fillStyle = TAPE; g.fillRect(X - HW, y0 - 20, 2 * HW, 60); line(g, W, 3, X - HW, y0 - 20, X + HW, y0 - 20); for (let d = Math.ceil((hd - 27) / 5) * 5; d <= hd + 27; d += 5) { const x = X + (d - hd) * 6; line(g, W, 3, x, y0 - 20, x, y0 - (d % 10 ? 12 : 6)); if (d % 10 === 0) { const q = (d + 360) % 360 / 10; text(g, q % 9 ? q : 'NESW'[q / 9], x, y0 + 14, q % 3 ? 23 : 30, W, 'center'); } }
  const turn = a => ((a - hd + 540) % 360) - 180, tv = xyz(o.M === 'orbit' ? f : f.air), tr = o.M === 'orbit' ? f.vel : tv, th = add(tr, U, -dot(tr, U)); if (len(th) > 2) { const x = X + clamp(turn(Math.atan2(dot(th, E), dot(th, No)) / D) * 6, -HW + 8, HW - 8); g.strokeStyle = GRN; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y0 - 18); g.lineTo(x + 7, y0 - 9); g.lineTo(x, y0); g.lineTo(x - 7, y0 - 9); g.closePath(); g.stroke(); }
  if (o.wantC != null) { const x = X + clamp(turn(o.wantC) * 6, -HW + 9, HW - 9); g.strokeStyle = CYN; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y0 - 18); g.lineTo(x + 9, y0 - 2); g.lineTo(x - 9, y0 - 2); g.closePath(); g.stroke(); } g.restore(); line(g, YEL, 5, X, y0 - 34, X, y0 - 10);
  text(g, String(Math.round(hd) % 360).padStart(3, '0') + '°', X, 600, 28, GRN, 'center', 700); if (o.ils) { text(g, 'RWY 09', 14, 588, 22, MAG); text(g, dist(o.ils.d), 14, 610, 22, MAG); }
}

// ---------- Engine and warning display ----------
function dial(g, x, y, r, v, max, red, label, txt, c, want) {
  const a = q => P * 0.75 + clamp(q / max, 0, 1) * P * 1.25; g.lineWidth = 5; g.strokeStyle = W; g.beginPath(); g.arc(x, y, r, a(0), a(red)); g.stroke(); g.strokeStyle = RED; g.lineWidth = 8; g.beginPath(); g.arc(x, y, r, a(red), a(max)); g.stroke();
  for (let i = 0; i <= 10; i++) { const q = a(max * i / 10); line(g, W, 3, x + Math.cos(q) * r, y + Math.sin(q) * r, x + Math.cos(q) * (r - (i % 5 ? 8 : 14)), y + Math.sin(q) * (r - (i % 5 ? 8 : 14))); }
  if (want != null) { const q = a(want); g.strokeStyle = CYN; g.lineWidth = 3; g.beginPath(); g.arc(x + Math.cos(q) * (r + 9), y + Math.sin(q) * (r + 9), 6, 0, 7); g.stroke(); } const q = a(v); line(g, c, 6, x, y, x + Math.cos(q) * (r + 4), y + Math.sin(q) * (r + 4));
  g.strokeStyle = GRY; g.lineWidth = 2; g.strokeRect(x + 2, y + 16, r + 8, 34); text(g, txt, x + r + 5, y + 34, 28, c, 'right', 700); text(g, label, x + r / 2 + 5, y + 64, 20, CYN, 'center');
}
function ewd(cv, f, o) {
  const g = start(cv), s = f.secs[0], full = s.kn && !s.kgone && s.klit ? 1 : 0, eng = f.thrusting ? Math.max(s.lit || s.jet ? f.lvl : 0, full * (s.F ? 0 : 1)) : 0, cap = f.secs.reduce((a, q) => a + q.cap, 0), fuel = f.secs.reduce((a, q) => a + q.fuel, 0), ff = f.thrusting ? (s.lit ? (f.sip1 ? f.sip1(s) : s.mdot * (f.ease ?? 1)) * f.lvl : 0) * 1000 : 0, tons = v => v < 100 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US');
  dial(g, 104, 104, 78, eng * 100, 110, 100, s.duo ? s.air ? 'JET' : 'ROCKET' : 'THR', String(Math.round(eng * 100)), GRN, f.thr * 100); dial(g, 300, 104, 78, clamp(o.g, 0, 12), 12, 8, 'G', o.g.toFixed(1), o.g > 8 ? RED : o.g > 6 ? AMB : GRN);
  const row = (i, n, v, u, c = GRN) => { const y = 28 + i * 40; text(g, n, 404, y, 22, W); text(g, v, 556, y, 26, c, 'right', 700); text(g, u, 562, y, 18, CYN); };
  row(0, 'FF', ff ? Math.round(ff).toLocaleString('en-US') : s.jet && f.thrusting ? (s.jdot * f.lvl * 1000).toFixed(1) : '0', 'kg/s'); row(1, 'FOB', cap ? tons(fuel) : '--', 't', cap && fuel / cap < 0.08 ? AMB : GRN); row(2, 'T/W', o.push < 1000 ? o.push.toFixed(1) : '--', '×', o.push < 1 && f.low && !f.plane && f.launched && !f.landed ? AMB : GRN); row(3, 'SKIN', Math.round(f.temp - 273).toLocaleString('en-US'), '°C', f.heat > 0.8 ? RED : f.heat > 0.5 ? AMB : GRN);
  const bars = [[s.jet && !s.F ? 'FUEL' : 'STAGE', s.cap ? s.fuel / s.cap : null, 0.08], ['SIDE', s.kn && !s.kgone ? s.kf / S.KB(s).fuel : null, 0.05], ['RCS', f.gasCap ? f.gas / f.gasCap : null, 0.1], ['BAT', f.kit.cap ? f.pow / f.kit.cap : null, 0.15]];
  bars.forEach(([n, v, lo], i) => { const x = 20 + i * 150, c = v === null ? GRY : v < lo ? AMB : GRN; text(g, n, x, 213, 18, v === null ? GRY : W); text(g, v === null ? 'XX' : Math.round(v * 100) + '%', x + 132, 212, 22, c, 'right', 700); g.fillStyle = '#23272a'; g.fillRect(x, 230, 132, 12); g.fillStyle = c; if (v) g.fillRect(x, 230, 132 * v, 12); line(g, W, 2, x, 246, x, 228); line(g, W, 2, x + 132, 246, x + 132, 228); });
  line(g, W, 3, 14, 270, 380, 270); line(g, W, 3, 400, 270, 606, 270); line(g, W, 3, 390, 284, 390, 572);
  let y = 300; for (const a of o.alerts) { if (y > 560) { shape(g, GRN, 200, 578, 190, 564, 210, 564); break; } const c = a.lv > 1 ? RED : AMB; text(g, a.t, 16, y, 27, c, 'left', 700); font(g, 27, 700); if (a.lv > 1) line(g, c, 2, 16, y + 15, 16 + g.measureText(a.t).width, y + 15); y += 32; if (a.d) { text(g, '– ' + a.d, 26, y, 24, CYN); y += 32; } }
  const m = o.memos; if (!o.alerts.length) { m.slice(0, 8).forEach((t, i) => fit(g, t, 16, 300 + i * 34, 25, 366)); } else m.slice(0, 8).forEach((t, i) => fit(g, t, 404, 300 + i * 34, 22, 204)); if (!o.alerts.length) { text(g, 'NORMAL', 503, 300, 24, GRN, 'center'); }
}
const fit = (g, t, x, y, k, w) => { font(g, k); const q = g.measureText(t).width; g.save(); g.translate(x, y); g.scale(Math.min(1, w / q), 1); text(g, t, 0, 0, k, GRN); g.restore(); };

// ---------- Navigation display ----------
let trace = null;
function nd(cv, f, o) {
  const g = start(cv), CX = 310, wy = o.next; g.save();
  text(g, o.low ? 'GS' : 'V', 12, 24, 22, W); text(g, Math.round(o.low ? Math.sqrt(Math.max(0, f.air.v ** 2 - f.vert ** 2)) : f.speed).toLocaleString('en-US'), 50, 24, 25, GRN); if (wy) { text(g, wy.n, 606, 24, 25, wy.c || MAG, 'right', 700); wy.l.forEach((t, i) => text(g, t, 606, 54 + i * 28, 23, i ? W : GRN, 'right')); }
  if (o.low || f.landed) {                // compass arc, heading up
    const R = 400, Y = 520, hd = f.course, U = f.up, E = east(U), No = cross3(U, E), put = (dx, dn, k) => { const a = Math.atan2(dx, dn) - hd, d = Math.hypot(dx, dn) * k; return [CX + Math.sin(a) * d, Y - Math.cos(a) * d]; }, far = o.base ? Math.hypot(...o.base) : 0, range = [5e3, 1e4, 2e4, 4e4, 8e4, 16e4, 32e4, 64e4, 128e4].find(v => v > far * 1.15) || 128e4, k = R / range;
    g.save(); g.beginPath(); g.rect(0, 78, 620, 508); g.clip(); g.strokeStyle = W; g.lineWidth = 3; g.beginPath(); g.arc(CX, Y, R, 0, 7); g.stroke(); for (let d = 0; d < 72; d++) { const a = d * 5 * D - hd - P / 2, l = d % 2 ? 9 : 17; line(g, W, 3, CX + Math.cos(a) * R, Y + Math.sin(a) * R, CX + Math.cos(a) * (R - l), Y + Math.sin(a) * (R - l)); if (d % 6 === 0) { g.save(); g.translate(CX + Math.cos(a) * (R - 36), Y + Math.sin(a) * (R - 36)); g.rotate(a + P / 2); text(g, d % 18 ? d / 2 : 'NESW'[d / 18], 0, 0, 27, W, 'center'); g.restore(); } }
    g.setLineDash([10, 12]); g.lineWidth = 2; g.strokeStyle = '#aab0b5'; g.beginPath(); g.arc(CX, Y, R / 2, 0, 7); g.stroke(); g.setLineDash([]); text(g, dist(range / 2), CX - R / 2 + 26, Y - 26, 20, CYN, 'center'); shape(g, YEL, CX, Y - R + 2, CX - 9, Y - R - 14, CX + 9, Y - R - 14);
    const v = xyz(f.air), h = add(v, U, -dot(v, U)); if (len(h) > 2) { const a = Math.atan2(dot(h, E), dot(h, No)) - hd; line(g, GRN, 3, CX, Y, CX + Math.sin(a) * R, Y - Math.cos(a) * R); }
    if (o.wantC != null) { const a = o.wantC * D - hd; g.setLineDash([12, 9]); line(g, CYN, 3, CX, Y, CX + Math.sin(a) * R, Y - Math.cos(a) * R); g.setLineDash([]); }
    if (o.base) { const [x, z] = o.at, A = put(RUNWAY.x0 - x, z - RUNWAY.z, k), B = put(RUNWAY.x1 - x, z - RUNWAY.z, k), dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; if (l > 7) line(g, W, 7, ...A, ...B); g.setLineDash([14, 8]); const L = 15e3 * k; line(g, W, 2, A[0] - dx / l * L, A[1] - dy / l * L, ...A); g.setLineDash([]); g.strokeStyle = MAG; g.lineWidth = 3; g.strokeRect(A[0] - 9, A[1] - 9, 18, 18); text(g, 'FARPOST', A[0] + 16, A[1] + 20, 22, MAG); }
    if (o.fall) { const q = put(o.fall[0], o.fall[1], k); g.strokeStyle = GRN; g.lineWidth = 3; g.beginPath(); g.arc(...q, 9, 0, 7); g.moveTo(q[0] - 15, q[1]); g.lineTo(q[0] + 15, q[1]); g.moveTo(q[0], q[1] - 15); g.lineTo(q[0], q[1] + 15); g.stroke(); }
    g.restore(); line(g, YEL, 6, CX, Y - 18, CX, Y + 32); line(g, YEL, 6, CX - 28, Y, CX + 28, Y); line(g, YEL, 6, CX - 12, Y + 24, CX + 12, Y + 24);
  } else if (!f.trip) {                   // plan view of the orbit
    const b = f.b, now = performance.now(), n = f.node; if (!trace || now - trace.at > 400 || trace.n !== n || trace.body !== f.body) {
      const h = unit(f.orb.h), A = unit(cross3(h, Math.abs(h[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), B = cross3(h, A), flat = p => { const q = xyz(p); return [dot(q, B), dot(q, A)]; }, run = (s, orb, T) => { const l = [], N = 90; for (let i = 0; i <= N; i++) { const p = kepler(s, T * i / N, b.mu), r = len(xyz(p)); if (r > Math.min(b.soi, orb.ap > 1e14 ? b.R * 60 : 1e15)) break; l.push(flat(p)); } return l; }, o1 = f.orb, me = S.state(f.pos, f.vel);
      const span = q => isFinite(q.T) && q.ap < b.soi ? q.T : Math.min(3e8, 30 * Math.sqrt(q.pe ** 3 / b.mu)); trace = { at: now, n, body: f.body, path: run(me, o1, span(o1)), me: flat(me), pe: isFinite(o1.toPe) && o1.toPe > 0 && flat(kepler(me, o1.toPe, b.mu)), ap: isFinite(o1.toAp) && flat(kepler(me, o1.toAp, b.mu)), kids: b.kids.map(c => [c, flat(relPos(c, f.t))]), nd: n && n.body === f.body && flat(n), np: null }; if (trace.nd) { const s = f.nodeAfter(), q = S.orbit(s, b.mu); trace.np = run(s, q, span(q)); }
    }
    const T = trace, top = Math.max(b.R * 1.15, ...[...T.path].map(p => Math.hypot(...p))), k = 215 / top, Y = 330, q = p => [CX + p[0] * k, Y + p[1] * k], draw = (l, c, w, dash) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); l.forEach((p, i) => { const a = q(p); i ? g.lineTo(...a) : g.moveTo(...a); }); g.stroke(); g.setLineDash([]); };
    g.save(); g.beginPath(); g.rect(0, 84, 620, 502); g.clip(); g.fillStyle = b.parent < 0 ? '#ffd27a' : b.sea ? '#1c5f96' : b.col; g.globalAlpha = 0.55; g.beginPath(); g.arc(CX, Y, Math.max(6, b.R * k), 0, 7); g.fill(); g.globalAlpha = 1; g.strokeStyle = W; g.lineWidth = 2; g.stroke(); fitC(g, b.name.toUpperCase(), CX, Y, 24);
    draw(T.path, GRN, 4); if (T.np) draw(T.np, MAG, 3, [12, 8]); for (const [c, p] of T.kids) { const a = q(p), d = Math.hypot(a[0] - CX, a[1] - Y); if (d > 290) { const x = CX + (a[0] - CX) / d * 268, y = Y + (a[1] - Y) / d * 236; shape(g, MAG, x + (a[0] - CX) / d * 14, y + (a[1] - Y) / d * 14, x - (a[1] - Y) / d * 8, y + (a[0] - CX) / d * 8, x + (a[1] - Y) / d * 8, y - (a[0] - CX) / d * 8); if (f.dest === c.i) text(g, c.name.toUpperCase(), clamp(x, 60, 560), y + 24, 20, MAG, 'center'); } else { g.fillStyle = c.col; g.beginPath(); g.arc(...a, 6, 0, 7); g.fill(); text(g, c.name.toUpperCase(), a[0] + 12, a[1], 20); } }
    for (const [p, t] of [[T.ap, 'AP'], [T.pe, 'PE']]) if (p) { const a = q(p); g.strokeStyle = CYN; g.lineWidth = 3; g.beginPath(); g.moveTo(a[0], a[1] - 9); g.lineTo(a[0] + 9, a[1]); g.lineTo(a[0], a[1] + 9); g.lineTo(a[0] - 9, a[1]); g.closePath(); g.stroke(); const d = Math.hypot(a[0] - CX, a[1] - Y) || 1; text(g, t, a[0] + (a[0] - CX) / d * 27, a[1] + (a[1] - Y) / d * 24, 22, CYN, 'center'); }
    if (T.nd) { const a = q(T.nd); g.strokeStyle = MAG; g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 4; i++) { const w = i * P / 4; g.moveTo(a[0] - Math.cos(w) * 12, a[1] - Math.sin(w) * 12); g.lineTo(a[0] + Math.cos(w) * 12, a[1] + Math.sin(w) * 12); } g.stroke(); }
    const a = q(T.me), nx = q(T.path[1] || T.me), w = Math.atan2(nx[1] - a[1], nx[0] - a[0]) + P / 2; g.translate(...a); g.rotate(w); line(g, YEL, 6, 0, -16, 0, 22); line(g, YEL, 6, -18, 0, 18, 0); line(g, YEL, 5, -8, 17, 8, 17); g.restore(); text(g, 'PLAN', 12, 562, 21, CYN); text(g, `INC ${(f.orb.inc / D).toFixed(1)}°`, 12, 54, 21, W);
  } else { text(g, 'BETWEEN STARS', CX, 280, 34, GRN, 'center', 700); text(g, 'NAV BY STARLIGHT', CX, 324, 24, CYN, 'center'); }
  g.restore();
}
const fitC = (g, t, x, y, k) => text(g, t, x, y, k, W, 'center', 700);
// ---------- Docking: the way in from far off, then the port itself the way a docking camera sees it ----------
let plot = null; const NEAR = 400;
// What to do next, as the numbers see it. r is flight.relative().
function advise(f, r, keys) {
  const L = v => [dot(v, f.right), dot(v, f.roof), dot(v, f.nose)], [x, y, z] = L(r.p), w = L(r.w), shut = -dot(r.w, unit(r.p)), k = c => keys ? `   ${c}` : '', side = Math.hypot(x, y), cap = clamp(r.d / 40, 0.5, 8);
  const move = Math.abs(x) > Math.abs(y) ? x > 0 ? 'MOVE RIGHT' + k('O') : 'MOVE LEFT' + k('U') : y > 0 ? 'MOVE UP' + k('T') : 'MOVE DOWN' + k('Y'), o = { x, y, z, w, shut, side, cap, ok: false };
  o.say = !r.port ? 'NO FREE PORT THERE' : !f.hasPort(f.secs) ? 'NO PORT ON YOUR NOSE' : f.noDock > f.t ? 'JUST UNDOCKED, BACK AWAY' : shut > cap * 1.6 ? 'TOO FAST, BACK OFF' + k('N') : f.auto === 'meet' ? 'AUTOPILOT IS DOCKING' : r.off > 0.35 ? 'PRESS FACE IT' : side > Math.max(0.4, r.d * 0.08) ? move : shut < 0.08 ? 'MOVE IN' + k('I') : r.d < 6 ? 'THE PORTS ARE PULLING' : 'GOOD, KEEP COMING'; o.ok = /GOOD|PULLING|DOCKING/.test(o.say); return o;
}
function dock(cv, f, o) {
  const g = start(cv), r = o.rel, CX = 310, CY = 262, row = (n, v, c, x) => { text(g, n, x, 520, 19, CYN, 'center'); text(g, v, x, 550, 30, c, 'center', 700); };
  if (!r) { fitC(g, f.mated ? 'DOCKED' : f.target ? 'TARGET IS TOO FAR' : 'NO TARGET', CX, 250, 34); text(g, f.mated ? '' : f.target ? 'IT IS AROUND ANOTHER WORLD' : 'PICK ONE UNDER SHIPS', CX, 296, 22, CYN, 'center'); return; }
  const a = advise(f, r, o.keys), fast = a.shut > a.cap; fitC(g, o.name.toUpperCase().slice(0, 24), CX, 24, 24);
  g.save(); g.beginPath(); g.rect(20, 46, 580, 416); g.clip();
  if (r.d > NEAR) {                      // side view, target in the middle: ahead of it is right, above it is up
    const mu = f.b.mu, now = performance.now(), spot = (p, q) => { const u = unit(xyz(q)), v = S.vxyz(q), h = unit(add(v, u, -dot(v, u))), d = add(xyz(p), xyz(q), -1); return [dot(d, h), dot(d, u)]; }, rec = f.target;
    if (!plot || now - plot.at > 600 || plot.id !== rec.id) { const me = f.state, T = isFinite(f.orb.T) ? f.orb.T : 6000, c = f.approach(me, f.t, T, rec, 60), end = Math.max(300, Math.min(T, (c.t - f.t) * 1.25)), path = []; for (let i = 0; i <= 70; i++) { const t = end * i / 70, q = S.where(rec, f.t + t); if (q) path.push(spot(kepler(me, t, mu), q)); } plot = { at: now, id: rec.id, c, path, near: spot(kepler(me, c.t - f.t, mu), S.where(rec, c.t)) }; }
    const me = spot(f.state, r.q), far = Math.max(Math.hypot(...me), 500), top = [1e3, 2e3, 5e3, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7].find(v => v > far) || 5e7, K = 190 / top, at = p => [CX + p[0] * K, CY - p[1] * K];
    line(g, GRY, 2, 20, CY, 600, CY); line(g, GRY, 2, CX, 46, CX, 462); g.strokeStyle = GRY; g.lineWidth = 2; g.setLineDash([8, 10]); for (const q of [0.5, 1]) { g.beginPath(); g.arc(CX, CY, 190 * q, 0, TAU); g.stroke(); } g.setLineDash([]); text(g, dist(top), CX + 8, CY - 200, 19, CYN); text(g, 'AHEAD', 594, CY - 14, 18, W, 'right'); text(g, 'BEHIND', 26, CY - 14, 18, W); text(g, 'ABOVE', CX - 8, 60, 18, W, 'right'); text(g, 'BELOW', CX - 8, 450, 18, W, 'right');
    g.strokeStyle = GRN; g.lineWidth = 3; g.setLineDash([10, 7]); g.beginPath(); plot.path.forEach((p, i) => i ? g.lineTo(...at(p)) : g.moveTo(...at(p))); g.stroke(); g.setLineDash([]); const n = at(plot.near); g.strokeStyle = CYN; g.beginPath(); g.arc(...n, 9, 0, TAU); g.stroke();
    g.strokeStyle = MAG; g.lineWidth = 4; g.strokeRect(CX - 9, CY - 9, 18, 18); const m = at(me); line(g, YEL, 5, m[0] - 13, m[1], m[0] + 13, m[1]); line(g, YEL, 5, m[0], m[1] - 13, m[0], m[1] + 13); g.restore();
    const left = Math.max(0, plot.c.t - f.t); text(g, 'CLOSEST', 24, 486, 21, CYN); text(g, `${dist(plot.c.d)} IN ${left < 60 ? Math.round(left) + ' S' : left < 5400 ? Math.round(left / 60) + ' MIN' : (left / 3600).toFixed(1) + ' H'}`, 118, 486, 23, plot.c.d < 5e3 ? GRN : AMB);
    row('RANGE', dist(r.d), GRN, 110); row('SPEED', `${r.v.toFixed(1)} m/s`, GRN, 310); row('CLOSING', a.shut.toFixed(1), a.shut > 0 ? GRN : AMB, 510); return;
  }
  // close in: the port ahead with a cross standing out in front of it. Lined up, the two sit on top of each other in the middle.
  const z = Math.max(0.5, a.z), K = 250 * clamp(r.d / 8, 1, 10), eye = p => [CX + p[0] / Math.max(0.5, p[2]) * K, CY - p[1] / Math.max(0.5, p[2]) * K], L = v => [dot(v, f.right), dot(v, f.roof), dot(v, f.nose)], d = L(r.dir), good = r.off < 0.35 && a.side < Math.max(0.4, r.d * 0.08), c = good ? GRN : W;
  for (const q of [90, 180]) { g.strokeStyle = GRY; g.lineWidth = 2; g.beginPath(); g.arc(CX, CY, q, 0, TAU); g.stroke(); } for (let i = 0; i < 4; i++) { const t = i * P / 2, u = Math.cos(t), v = Math.sin(t); line(g, YEL, 4, CX + u * 26, CY + v * 26, CX + u * 90, CY + v * 90); line(g, GRY, 2, CX + u * 90, CY + v * 90, CX + u * 205, CY + v * 205); }
  if (a.z > 0.05 || r.d < 1.5) {
    const m = eye([a.x, a.y, z]), R = clamp(K / z, 18, 170), l = Math.min(2.4, r.d * 0.35), t = eye([a.x + d[0] * l, a.y + d[1] * l, z + d[2] * l]), sq = Math.max(0.25, Math.abs(d[2])), turn = Math.atan2(-d[1], d[0]);
    if (Math.hypot(m[0] - CX, m[1] - CY) < 200) { g.save(); g.translate(...m); g.rotate(turn); g.scale(sq, 1); g.strokeStyle = c; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, R * 0.72, 0, TAU); g.stroke(); g.restore(); for (let i = 0; i < 3; i++) { const q = i / 3 * TAU + P / 2; line(g, c, 4, m[0] + Math.cos(q) * R * 0.72, m[1] - Math.sin(q) * R * 0.72, m[0] + Math.cos(q) * R, m[1] - Math.sin(q) * R); } line(g, GRY, 3, ...m, ...t); line(g, MAG, 5, t[0] - 17, t[1], t[0] + 17, t[1]); line(g, MAG, 5, t[0], t[1] - 17, t[0], t[1] + 17); const V = [clamp(a.w[0] * 90, -110, 110), clamp(-a.w[1] * 90, -110, 110)]; if (Math.hypot(...V) > 6) { line(g, GRN, 4, ...m, m[0] + V[0], m[1] + V[1]); g.fillStyle = GRN; g.beginPath(); g.arc(m[0] + V[0], m[1] + V[1], 6, 0, TAU); g.fill(); } }
    else { const q = Math.atan2(m[1] - CY, m[0] - CX), u = Math.cos(q), v = Math.sin(q); shape(g, MAG, CX + u * 200, CY + v * 200, CX + u * 172 - v * 15, CY + v * 172 + u * 15, CX + u * 172 + v * 15, CY + v * 172 - u * 15); }
  } else fitC(g, 'PORT IS BEHIND YOU', CX, CY + 120, 26);
  // closing speed on the left against the limit, range on the right
  const Y = v => 440 - clamp(v / (a.cap * 2), 0, 1) * 350; g.fillStyle = TAPE; g.fillRect(34, 90, 16, 350); g.fillStyle = '#7d5a17'; g.fillRect(34, 90, 16, 175); g.fillStyle = fast ? AMB : GRN; const y = Y(Math.max(0, a.shut)); g.fillRect(34, y, 16, 440 - y); line(g, AMB, 3, 30, Y(a.cap), 58, Y(a.cap)); text(g, a.cap.toFixed(1), 62, Y(a.cap), 19, AMB); g.fillStyle = TAPE; g.fillRect(570, 90, 16, 350); const h = clamp(Math.log10(1 + r.d) / Math.log10(1 + NEAR), 0, 1) * 350; g.fillStyle = CYN; g.fillRect(570, 440 - h, 16, h); text(g, 'SPD', 42, 74, 18, W, 'center'); text(g, 'RNG', 578, 74, 18, W, 'center'); g.restore();
  fitC(g, '', 0, 0, 10); text(g, a.say, CX, 484, 24, a.ok ? GRN : AMB, 'center', 700);
  row('RANGE', r.d < 100 ? r.d.toFixed(1) + ' m' : dist(r.d), GRN, 84); row('CLOSING', a.shut.toFixed(2), fast ? AMB : GRN, 208); row('OFF', a.side.toFixed(1) + ' m', a.side < Math.max(0.4, r.d * 0.08) ? GRN : AMB, 322); row('TILT', `${(r.off / D).toFixed(0)}°`, r.off < 0.35 ? GRN : AMB, 424); row('GAS', `${f.gasCap ? Math.round(f.gas / f.gasCap * 100) : 0}%`, f.gas > f.gasCap * 0.15 ? GRN : AMB, 530);
}
window.Cockpit = { dock, advise, pfd, ewd, nd, alerts, memos, modes, dist };
})();
