// Everything you see on the battlefield is drawn here with canvas. No image files.
const cv = document.getElementById('field'), cx = cv.getContext('2d');
const cam = { x: 500, y: 1400, z: 1.2 };
let vw = 0, vh = 0, dpr = 1, land, TS = 1.5, now = 0, parts = [], shake = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TEAM = ['#7fc4ff', '#ff6a4d'], TAU = Math.PI * 2;
const PAINT = [{ body: '#6d7444', dark: '#474c2b', lite: '#8c9460', cloth: '#7d7a4e', helm: '#5c6238' }, { body: '#8b8468', dark: '#5a5544', lite: '#ada584', cloth: '#6b7370', helm: '#4b5250' }];

function sprite(w, h, draw, S = 3) { const c = document.createElement('canvas'); c.width = w * S; c.height = h * S; const g = c.getContext('2d'); g.scale(S, S); g.translate(w / 2, h / 2); draw(g); c.w = w; c.h = h; return c; }
const put = (g, s, x, y, a = 0) => { g.save(); g.translate(x, y); if (a) g.rotate(a); g.drawImage(s, -s.w / 2, -s.h / 2, s.w, s.h); g.restore(); };
const box = (g, x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const disc = (g, x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
function star(g, x, y, r, f) { g.fillStyle = f; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .42 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
function badge(g, s, x, y, r) { if (!s) return star(g, x, y, r, '#f3efdc'); g.fillStyle = '#f3efdc'; g.fillRect(x - r, y - r * .42, r * 2, r * .84); g.fillRect(x - r * .42, y - r, r * .84, r * 2); g.fillStyle = '#24241f'; g.fillRect(x - r, y - r * .2, r * 2, r * .4); g.fillRect(x - r * .2, y - r, r * .4, r * 2); }

// ---------- sprites (all face right) ----------
const ART = [0, 1].map(s => {
  const P = PAINT[s], A = {};
  const man = (gun) => sprite(26, 22, g => {
    g.translate(-3, 0); g.lineCap = 'round';
    disc(g, -4, 0, 3.4, P.dark); box(g, -4, -5.4, 6, 10.8, 3, P.cloth);
    g.strokeStyle = P.cloth; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 4.4); g.lineTo(5, 2); g.moveTo(0, -4.4); g.lineTo(3.5, .6); g.stroke();
    if (gun === 'tube') { g.strokeStyle = '#3d4030'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-6, 3.6); g.lineTo(13, 3.6); g.stroke(); }
    else { g.strokeStyle = '#4a3320'; g.lineWidth = 1.9; g.beginPath(); g.moveTo(0, 2.2); g.lineTo(7, 1.6); g.stroke(); g.strokeStyle = '#25251f'; g.lineWidth = gun === 'mg' ? 2 : 1.2; g.beginPath(); g.moveTo(6, 1.7); g.lineTo(gun === 'mg' ? 15 : 12, 1.2); g.stroke(); }
    disc(g, .3, 0, 3.9, P.dark); disc(g, 0, -.3, 3.5, gun === 'eng' ? (s ? '#8d7f52' : '#c9b25e') : P.helm); disc(g, -.9, -1.3, 1.2, 'rgba(255,255,255,.28)');
  });
  A.rifle = man('rifle'); A.mgm = man('mg'); A.tube = man('tube'); A.engm = man('eng');
  const tracks = (g, L, w, t) => { for (const y of [-w / 2, w / 2 - t]) { box(g, -L / 2, y, L, t, 2.5, '#2b2a24'); g.fillStyle = '#4b483c'; for (let x = -L / 2 + 2; x < L / 2 - 2; x += 3.4) g.fillRect(x, y + .8, 1.5, t - 1.6); } };
  const hull = (L, w, t) => sprite(L + 8, w + 8, g => {
    tracks(g, L, w, t); const y = -w / 2 + t - 1.5, h = w - 2 * t + 3; box(g, -L / 2 + 1, y, L - 3, h, 3, P.dark); box(g, -L / 2 + 2, y + 1, L - 6, h - 2.6, 2.5, P.body);
    box(g, L / 2 - 11, y + 1, 7, h - 2.6, 2, P.lite); g.fillStyle = P.dark; for (let i = 0; i < 4; i++) g.fillRect(-L / 2 + 5 + i * 2.6, y + 4, 1.3, h - 8);
    if (s) { g.fillStyle = 'rgba(82,98,52,.55)'; g.beginPath(); g.ellipse(-4, -3, 8, 3.5, .5, 0, TAU); g.ellipse(9, 5, 5, 2.6, -.5, 0, TAU); g.fill(); }
    badge(g, s, -L / 2 + 19, h / 2 - 5, 3);
  });
  const turret = (r, gun, th, sq) => sprite((gun + r) * 2, r * 2 + 8, g => {
    box(g, r - 4, -th / 2, gun, th, 1, '#33342a'); box(g, r + gun - 7, -th / 2 - .9, 4, th + 1.8, 1, '#24251e'); box(g, r - 5, -th, 7, th * 2, 1.5, P.dark);
    if (sq) { box(g, -r - 2, -r + 1, r * 2 + 2, r * 2 - 2, 4, P.dark); box(g, -r - 1, -r + 1.6, r * 2, r * 2 - 4, 3.4, P.lite); } else { g.fillStyle = P.dark; g.beginPath(); g.ellipse(-1, 0, r + 2, r, 0, 0, TAU); g.fill(); g.fillStyle = P.lite; g.beginPath(); g.ellipse(-1.4, -.6, r + .8, r - 1.4, 0, 0, TAU); g.fill(); }
    disc(g, -3, -r * .35, r * .33, P.dark); disc(g, -3.3, -r * .35 - .4, r * .25, P.body); badge(g, s, -r * .3, r * .42, 2.6);
  });
  A.tankH = hull(44, 28, 7); A.tankT = turret(10, 21, 3, s); A.heavyH = hull(54, 34, 9); A.heavyT = turret(12, s ? 27 : 20, 3.8, 1);
  A.carH = sprite(48, 28, g => { for (const y of [-10.5, 6.5]) { box(g, -20, y, 21, 4.6, 2, '#2b2a24'); box(g, 10, y, 8, 4, 1.5, '#24231e'); } box(g, -20, -8, 38, 16, 2.5, P.dark); box(g, -19, -7, 36, 13.4, 2, P.body); box(g, -17, -5.4, 21, 10.6, 1.5, '#38392a'); for (const x of [-14, -8, -2]) for (const y of [-3, 3]) disc(g, x, y, 2.1, P.helm); box(g, 5, -6, 3, 11.6, 1, '#9fb6b6'); badge(g, s, 12.5, -.4, 3); });
  A.carT = sprite(34, 12, g => { box(g, 1, -1.1, 14, 2.2, 1, '#22231d'); box(g, -4, -3.6, 6, 7.2, 1.5, P.dark); });
  A.gun = sprite(66, 34, g => { g.strokeStyle = P.dark; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(-2, -2); g.lineTo(-25, -9); g.moveTo(-2, 2); g.lineTo(-25, 9); g.stroke(); for (const y of [-13, 9]) box(g, -7, y, 13, 4.4, 2, '#26251f'); box(g, -8, -3.6, 18, 7.2, 2, P.body); box(g, 4, -10, 3.4, 20, 1, P.lite); box(g, 6, -1.9, 23, 3.8, 1, '#34352a'); box(g, 26, -2.8, 5, 5.6, 1, '#24251e'); });
  A.plane = sprite(130, 130, g => { const b = s ? '#7c8587' : '#a9b2ad', d = s ? '#5a6364' : '#78837f'; g.fillStyle = b; g.beginPath(); g.moveTo(16, 0); g.lineTo(7, -60); g.quadraticCurveTo(-4, -64, -8, -58); g.lineTo(-10, 0); g.lineTo(-8, 58); g.quadraticCurveTo(-4, 64, 7, 60); g.fill(); g.beginPath(); g.moveTo(-34, 0); g.lineTo(-40, -21); g.lineTo(-48, -20); g.lineTo(-47, 20); g.lineTo(-40, 21); g.fill(); g.fillStyle = d; g.beginPath(); g.ellipse(-4, 0, 44, 6.6, 0, 0, TAU); g.fill(); g.fillStyle = b; g.beginPath(); g.ellipse(-3, -1.4, 41, 4, 0, 0, TAU); g.fill(); box(g, 2, -3.4, 17, 6.8, 3.4, '#2f4650'); disc(g, 41, 0, 5, '#33342a'); g.fillStyle = 'rgba(240,240,230,.22)'; g.beginPath(); g.ellipse(45, 0, 2, 22, 0, 0, TAU); g.fill(); for (const y of [-42, 42]) badge(g, s, -1, y, 7); if (!s) { g.fillStyle = '#f3efdc'; for (const k of [-1, 1]) for (const o of [20, 28]) g.fillRect(-9, k * o - 2, 23, 4); } });
  return A;
});
const TREES = [0, 1, 2, 3].map(n => sprite(64, 64, g => { const b = ['#3f6b35', '#4a7638', '#35603a', '#567d3a'][n]; for (let i = 0; i < 26; i++) { const a = hash(n, i) * TAU, d = Math.sqrt(hash(n, i, 1)) * 17; disc(g, Math.cos(a) * d + 1, Math.sin(a) * d + 2, 8, '#24431f'); } for (let i = 0; i < 30; i++) { const a = hash(n, i) * TAU, d = Math.sqrt(hash(n, i, 1)) * 16; disc(g, Math.cos(a) * d, Math.sin(a) * d, 5 + hash(n, i, 2) * 3, b); } for (let i = 0; i < 16; i++) disc(g, -6 + (hash(n, i, 3) - .5) * 20, -7 + (hash(n, i, 4) - .5) * 18, 2 + hash(n, i, 5) * 2.4, 'rgba(196,214,110,.3)'); }, 2));
const BUSH = [0, 1, 2, 3].map(n => sprite(48, 48, g => { for (let i = 0; i < 12; i++) disc(g, (hash(n, i, 6) - .5) * 26 + 1, (hash(n, i, 7) - .5) * 26 + 3, 7, '#27431f'); for (let i = 0; i < 16; i++) disc(g, (hash(n, i, 6) - .5) * 26, (hash(n, i, 7) - .5) * 26, 4 + hash(n, i, 8) * 3, n % 2 ? '#48702f' : '#416a33'); for (let i = 0; i < 9; i++) disc(g, (hash(n, i, 9) - .6) * 22, (hash(n, i, 10) - .6) * 22, 2, 'rgba(190,208,100,.32)'); }, 2));

function roof(g, x, y, w, h, f, d) { // hipped roof lit from the top left
  const r = Math.min(w, h) * .42, hz = w >= h; g.fillStyle = f; g.fillRect(x, y, w, h);
  const A = hz ? [x + r, y + h / 2] : [x + w / 2, y + r], B = hz ? [x + w - r, y + h / 2] : [x + w / 2, y + h - r];
  g.fillStyle = d; g.beginPath(); if (hz) { g.moveTo(x, y + h); g.lineTo(...A); g.lineTo(...B); g.lineTo(x + w, y); g.lineTo(x + w, y + h); } else { g.moveTo(x + w, y); g.lineTo(...A); g.lineTo(...B); g.lineTo(x, y + h); g.lineTo(x + w, y + h); } g.fill();
  g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = 1; g.beginPath(); for (let i = 5; i < h; i += 5) { g.moveTo(x, y + i); g.lineTo(x + w, y + i); } g.stroke();
  g.strokeStyle = 'rgba(255,240,210,.5)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.stroke();
}
const BART = [0, 1].map(s => { const P = PAINT[s], out = {}; for (const k in BLDS) { const d = BLDS[k], w = d.w * 32, h = d.h * 32; out[k] = sprite(w + 20, h + 20, g => {
  const X = -w / 2, Y = -h / 2, sh = (x, y, a, b) => { g.fillStyle = 'rgba(20,24,10,.35)'; g.fillRect(x + 6, y + 7, a, b); };
  if (k !== 'bunker') box(g, X + 1, Y + 1, w - 2, h - 2, 5, '#a39468');
  const bags = (cx0, cy0, r) => { for (let i = 0; i < r * 1.1; i++) { const a = i / (r * 1.1) * TAU; g.save(); g.translate(cx0 + Math.cos(a) * r, cy0 + Math.sin(a) * r); g.rotate(a); box(g, -3, -4, 6, 8, 2.4, '#6f6440'); box(g, -3, -4, 5, 7, 2.4, '#c4b483'); g.restore(); } };
  if (k === 'hq') { sh(X + 10, Y + 10, 74, 44); roof(g, X + 10, Y + 10, 74, 44, P.lite, P.body); sh(X + 10, Y + 54, 34, 30); roof(g, X + 10, Y + 54, 34, 30, P.lite, P.body); bags(X + 68, Y + 72, 14); badge(g, s, X + 30, Y + 32, 9); box(g, X + 52, Y + 26, 3, 3, 0, '#222'); }
  if (k === 'barracks') for (const y of [Y + 6, Y + 34]) { sh(X + 8, y, 72, 22); box(g, X + 8, y, 72, 22, 9, P.body); box(g, X + 8, y, 72, 11, 8, P.lite); g.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 8; i++) g.fillRect(X + 15 + i * 8.4, y, 1.5, 22); badge(g, s, X + 70, y + 11, 4); }
  if (k === 'motor') { sh(X + 6, Y + 6, 84, 50); roof(g, X + 6, Y + 6, 84, 50, '#8d9490', '#6c7370'); badge(g, s, X + 48, Y + 24, 9); for (const i of [0, 1, 2]) box(g, X + 10 + i * 27, Y + 54, 22, 7, 1, '#2c2d27'); g.fillStyle = 'rgba(40,36,24,.3)'; for (const i of [0, 1, 2]) { g.fillRect(X + 14 + i * 27, Y + 62, 4, 26); g.fillRect(X + 24 + i * 27, Y + 62, 4, 26); } for (let i = 0; i < 4; i++) disc(g, X + 84, Y + 66 + i * 7, 3.2, '#8c3b26'); }
  if (k === 'dump') { for (const [x, y, a, b, c] of [[5, 5, 24, 20, '#8d6b3c'], [33, 6, 22, 14, '#7a5b31'], [7, 31, 18, 24, '#9a7746'], [32, 27, 26, 26, P.body]]) { sh(X + x, Y + y, a, b); box(g, X + x, Y + y, a, b, 1.5, c); g.strokeStyle = 'rgba(0,0,0,.28)'; g.strokeRect(X + x + 2, Y + y + 2, a - 4, b - 4); g.fillStyle = 'rgba(255,240,200,.2)'; g.fillRect(X + x, Y + y, a, 3); } }
  if (k === 'bunker') { disc(g, 4, 5, 29, 'rgba(20,24,10,.35)'); disc(g, 0, 0, 29, '#8c835e'); bags(0, 0, 26); disc(g, 0, 0, 20, '#77776d'); disc(g, -1, -1.5, 18, '#9b9b8e'); disc(g, 0, 0, 10, '#55564e'); }
}); } return out; });

// ---------- the ground ----------
function paintLand() {
  land = document.createElement('canvas'); land.width = WW * TS; land.height = WH * TS; const g = land.getContext('2d', { alpha: false }); g.scale(TS, TS); const T = TILE;
  g.fillStyle = '#7f9a4c'; g.fillRect(0, 0, WW, WH);
  for (let j = 0; j < 9; j++) for (let k = 0; k < 11; k++) {
    const p = new Path2D(), n = 8; for (let i = 0; i <= n; i++) { const x = 8 * k + 8 * i / n; p.lineTo(x * T, fieldY(j, x) * T); } for (let i = 0; i <= n; i++) { const y = 7 * j + 7 * i / n; p.lineTo(fieldX(k + 1, y) * T, y * T); } for (let i = n; i >= 0; i--) { const x = 8 * k + 8 * i / n; p.lineTo(x * T, fieldY(j + 1, x) * T); } for (let i = n; i >= 0; i--) { const y = 7 * j + 7 * i / n; p.lineTo(fieldX(k, y) * T, y * T); }
    const h = hash(k, j, 20), [c, line] = h < .25 ? ['#cdb55b', 'rgba(126,96,28,.32)'] : h < .38 ? ['#96794c', 'rgba(62,42,20,.32)'] : h < .55 ? ['#a3b257', 0] : h < .75 ? ['#6f8f45', 0] : ['#88a34f', 0];
    g.save(); g.clip(p); g.fillStyle = c; g.fillRect(k * T * 8 - 50, j * T * 7 - 50, 380, 350);
    if (line) { g.translate((k * 8 + 4) * T, (j * 7 + 3.5) * T); g.rotate(hash(k, j, 21) * .5 - .25 + (hash(k, j, 22) > .5 ? 1.57 : 0)); g.strokeStyle = line; g.lineWidth = 2.4; g.beginPath(); for (let i = -240; i < 240; i += 7) { g.moveTo(-240, i); g.lineTo(240, i); } g.stroke(); }
    g.restore();
  }
  for (let i = 0; i < 9000; i++) { const x = Math.random() * WW, y = Math.random() * WH; g.fillStyle = i % 3 ? 'rgba(48,72,26,.13)' : 'rgba(238,232,150,.16)'; g.beginPath(); g.ellipse(x, y, 1.5 + Math.random() * 5, 1 + Math.random() * 2.5, Math.random() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 26; i++) { const x = Math.random() * WW, y = Math.random() * WH; for (let k = 0; k < 16; k++) if (G.map[tileAt(x, y)] === GRASS) disc(g, x + (Math.random() - .5) * 70, y + (Math.random() - .5) * 50, 1.5, i % 4 ? '#d8432f' : '#f4eec6'); }
  for (let i = 0; i < N; i++) if (G.map[i] === WOOD || G.map[i] === HEDGE) disc(g, (i % W + .5) * T, ((i / W | 0) + .5) * T, G.map[i] === WOOD ? 25 : 17, 'rgba(58,70,28,.5)');
  const river = (w, f) => { g.fillStyle = f; g.beginPath(); for (let y = -1; y <= H + 1; y += .25) g.lineTo((riverX(y) - w) * T, y * T); for (let y = H + 1; y >= -1; y -= .25) g.lineTo((riverX(y) + w) * T, y * T); g.fill(); };
  river(2.35, '#6b7a3c'); river(2.1, '#b3a26b'); river(1.88, '#467f8c'); river(1.35, '#3a6f80'); river(.7, '#336576');
  g.strokeStyle = 'rgba(215,238,235,.28)'; g.lineWidth = 1.6; for (let i = 0; i < 150; i++) { const y = Math.random() * H, x = riverX(y) + (Math.random() - .5) * 3; g.beginPath(); g.moveTo(x * T, y * T); g.quadraticCurveTo(x * T + 7, y * T + 8, x * T + 12, y * T + 20); g.stroke(); }
  g.lineJoin = g.lineCap = 'round'; const road = (w, c, d = []) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(d); for (const r of ROADS) { g.beginPath(); r.forEach((p, i) => { if (i && i < r.length - 1) { const q = r[i + 1]; g.quadraticCurveTo(p[0] * T, p[1] * T, (p[0] * .8 + q[0] * .2) * T, (p[1] * .8 + q[1] * .2) * T); } else g.lineTo(p[0] * T, p[1] * T); }); g.stroke(); } g.setLineDash([]); };
  road(50, 'rgba(92,96,48,.55)'); road(42, '#b9a473'); road(34, '#cbb888'); g.save(); road(24, 'rgba(120,98,58,.35)'); road(15, '#cbb888'); g.restore();
  for (const y of [12.5, 28, 43.5]) { // stone bridges
    const x0 = riverX(y) - 3.1, w = 6.2, h = 3; g.fillStyle = 'rgba(16,34,38,.45)'; g.fillRect(x0 * T + 8, (y - h / 2) * T + 12, w * T - 8, h * T); g.fillStyle = '#a9a08a'; g.fillRect(x0 * T, (y - h / 2) * T, w * T, h * T);
    g.strokeStyle = 'rgba(70,62,46,.3)'; g.lineWidth = 1; for (let r = 0; r < 8; r++) for (let c = 0; c < 14; c++) g.strokeRect((x0 + (c + (r % 2) / 2) * w / 14.5) * T, (y - h / 2) * T + r * 12, w * T / 14.5, 12);
    for (const e of [0, h * T - 9]) { g.fillStyle = '#6f6857'; g.fillRect(x0 * T, (y - h / 2) * T + e, w * T, 9); g.fillStyle = '#d0c8b2'; g.fillRect(x0 * T, (y - h / 2) * T + e, w * T, 5); }
  }
  for (const h of HQ_SPOTS) { const x = (h[0] + 1.5) * T, y = (h[1] + 1.5) * T, q = g.createRadialGradient(x, y, 30, x, y, 150); q.addColorStop(0, 'rgba(172,150,100,.9)'); q.addColorStop(1, 'rgba(172,150,100,0)'); g.fillStyle = q; g.fillRect(x - 150, y - 150, 300, 300); }
  for (const f of G.flags) { const q = g.createRadialGradient(f.x, f.y, 10, f.x, f.y, 100); q.addColorStop(0, 'rgba(203,184,136,.95)'); q.addColorStop(1, 'rgba(203,184,136,0)'); if (G.map[tileAt(f.x, f.y)] !== BRIDGE) { g.fillStyle = q; g.fillRect(f.x - 100, f.y - 100, 200, 200); } }
  for (const [x, y, k] of G.houses) { const c = k < .4 ? ['#b8583a', '#8e3f2a'] : k < .7 ? ['#7d8794', '#5c6570'] : ['#c08a4a', '#946535'], tall = k * 10 % 1 > .5, a = tall ? 46 : 58, b = tall ? 58 : 44, X = x * T + (64 - a) / 2, Y = y * T + (64 - b) / 2; g.fillStyle = 'rgba(20,24,10,.38)'; g.fillRect(X + 9, Y + 10, a, b); roof(g, X, Y, a, b, ...c); g.fillStyle = '#6b5a4a'; g.fillRect(X + a * .7, Y + b * .3, 7, 7); g.fillStyle = '#241c16'; g.fillRect(X + a * .7 + 2, Y + b * .3 + 2, 3, 3); }
}
fx.scorch = (x, y, r) => { if (!land || G.map[tileAt(x, y)] === WATER) return; const g = land.getContext('2d'), q = g.createRadialGradient(x, y, 0, x, y, r * 1.6); q.addColorStop(0, 'rgba(38,28,16,.6)'); q.addColorStop(.5, 'rgba(66,50,28,.4)'); q.addColorStop(1, 'rgba(66,50,28,0)'); g.fillStyle = q; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4); };
fx.wreck = u => {
  if (!land || !fx.on) return; const g = land.getContext('2d');
  if (u.men) { u.men.slice(0, 2).forEach(m => { g.globalAlpha = .55; put(g, ART[u.s].rifle, m.x, m.y, Math.random() * 6); g.globalAlpha = 1; }); return; }
  g.save(); g.filter = 'brightness(.35)'; g.globalAlpha = .9; const k = u.k === 'arty' ? 'gun' : u.k + 'H'; put(g, ART[u.s][k], u.x, u.y, u.ang); if (u.k !== 'arty') put(g, ART[u.s][u.k + 'T'], u.x + 4, u.y - 3, u.tur + .7); g.restore();
  fx.add('fire', u.x, u.y, { life: 9 });
};
fx.shake = (x, y, n) => { if (!calm && !G.demo) shake = Math.max(shake, n * clamp(1.2 - Math.hypot(x - cam.x, y - cam.y) / 700, 0, 1)); };
const LIFE = { tracer: .09, muzzle: .12, boom: .75, spark: .3, leaves: .7, star: 1.4, puff: 1.6, ping: .5 };
fx.add = (k, x, y, o) => { if (fx.on && parts.length < 700 && (k === 'ping' || G.demo || G.side[0].vis[tileAt(x, y)] === 2 || k === 'fire')) parts.push({ k, x, y, t: -(o.delay || 0), life: LIFE[k], sd: Math.random() * 99, ...o }); };

function resize() { const b = cv.getBoundingClientRect(); vw = b.width; vh = b.height; dpr = Math.min(2, devicePixelRatio || 1); cv.width = vw * dpr; cv.height = vh * dpr; clampCam(); }
function clampCam() { const lo = Math.max(vw / WW, vh / WH, .42); cam.z = clamp(cam.z, lo, 2.4); const mx = Math.min(WW / 2, vw / 2 / cam.z - 60 / cam.z), my = Math.min(WH / 2, vh / 2 / cam.z - 60 / cam.z), pad = (window.padBottom || 0) / cam.z; cam.x = clamp(cam.x, mx, WW - mx); cam.y = clamp(cam.y, my, WH - my + pad); }
const toWorld = (sx, sy) => ({ x: (sx - vw / 2) / cam.z + cam.x, y: (sy - vh / 2) / cam.z + cam.y });

const fogC = document.createElement('canvas'); fogC.width = W; fogC.height = H; const fogG = fogC.getContext('2d'), fogD = fogG.createImageData(W, H), fogA = new Float32Array(N).fill(235);
const bar = (g, x, y, w, k, c) => { g.fillStyle = 'rgba(16,18,10,.75)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5); g.fillStyle = c; g.fillRect(x - w / 2, y, w * clamp(k, 0, 1), 3); };
const hpCol = k => k > .6 ? '#a8d84e' : k > .3 ? '#f1c232' : '#ee5a36';

function draw(dt) {
  now += dt; shake = Math.max(0, shake - dt * 22);
  const g = cx, z = cam.z * dpr, sx = (Math.random() - .5) * shake, sy = (Math.random() - .5) * shake;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#262b18'; g.fillRect(0, 0, cv.width, cv.height);
  g.setTransform(z, 0, 0, z, cv.width / 2 - (cam.x + sx) * z, cv.height / 2 - (cam.y + sy) * z);
  const x0 = cam.x - vw / 2 / cam.z - 50, x1 = cam.x + vw / 2 / cam.z + 50, y0 = cam.y - vh / 2 / cam.z - 50, y1 = cam.y + vh / 2 / cam.z + 50, on = e => e.x > x0 - 50 && e.x < x1 + 50 && e.y > y0 - 50 && e.y < y1 + 50;
  const ax = clamp(x0, 0, WW), ay = clamp(y0, 0, WH), bx = clamp(x1, 0, WW), by = clamp(y1, 0, WH); g.drawImage(land, ax * TS, ay * TS, (bx - ax) * TS, (by - ay) * TS, ax, ay, bx - ax, by - ay);
  const show = e => G.demo || G.over || sees(0, e), sel = ui.sel;

  for (const f of G.flags) if (on(f)) { const c = f.own < 0 ? '#f3ecd0' : TEAM[f.own]; g.strokeStyle = c; g.globalAlpha = .55; g.lineWidth = 2; g.setLineDash([9, 7]); g.beginPath(); g.arc(f.x, f.y, 92, 0, TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; if (Math.abs(f.cap) > .01 && Math.abs(f.cap) < 1) { g.strokeStyle = TEAM[f.cap < 0 ? 0 : 1]; g.lineWidth = 5; g.beginPath(); g.arc(f.x, f.y, 92, -Math.PI / 2, -Math.PI / 2 + TAU * Math.abs(f.cap)); g.stroke(); } }

  for (const b of G.blds) if (on(b) && (b.seen || show(b))) {
    if (sel.includes(b)) { g.strokeStyle = '#fff6c9'; g.lineWidth = 2; g.beginPath(); g.roundRect(b.tx * TILE - 5, b.ty * TILE - 5, b.d.w * TILE + 10, b.d.h * TILE + 10, 8); g.stroke(); if (b.rally) { g.setLineDash([6, 6]); g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.rally.x, b.rally.y); g.stroke(); g.setLineDash([]); disc(g, b.rally.x, b.rally.y, 5, '#fff6c9'); } if (b.d.gun) { g.globalAlpha = .3; g.beginPath(); g.arc(b.x, b.y, b.d.gun.range, 0, TAU); g.stroke(); g.globalAlpha = 1; } }
    if (!b.done) { g.globalAlpha = .3 + .5 * b.prog; put(g, BART[b.s][b.k], b.x, b.y); g.globalAlpha = 1; g.strokeStyle = '#d9b46a'; g.lineWidth = 2.5; const X = b.tx * TILE + 3, Y = b.ty * TILE + 3, w = b.d.w * TILE - 6, h = b.d.h * TILE - 6; g.strokeRect(X, Y, w, h); g.lineWidth = 1.4; g.beginPath(); for (let i = 16; i < w; i += 20) { g.moveTo(X + i, Y); g.lineTo(X + i, Y + h); } g.stroke(); bar(g, b.x, b.ty * TILE - 9, 46, b.prog, '#f1c232'); }
    else {
      put(g, BART[b.s][b.k], b.x, b.y); if (b.k === 'bunker') put(g, ART[b.s].tankT, b.x, b.y, b.tur); if (b.k === 'hq') { put(g, ART[b.s].mgm, b.x + 20, b.y + 24, b.tur); flag(g, b.x - 4, b.y - 18, TEAM[b.s], .8); }
      if (b.hp < b.max || sel.includes(b)) bar(g, b.x, b.ty * TILE - 9, b.d.w * 22, b.hp / b.max, hpCol(b.hp / b.max));
      if (b.s === 0 && b.q.length) bar(g, b.x, (b.ty + b.d.h) * TILE + 5, b.d.w * 22, b.qt / UNITS[b.q[0]].time, TEAM[0]);
      if (b.hp < b.max * .5 && Math.random() < dt * 7) fx.add('puff', b.x + (hash(b.id, 1) - .5) * b.r, b.y + (hash(b.id, 2) - .5) * b.r, {});
    }
  }
  const units = G.units.filter(u => on(u) && show(u));
  for (const u of units) {
    g.fillStyle = TEAM[u.s]; g.globalAlpha = sel.includes(u) ? .34 : .17; g.beginPath(); g.ellipse(u.x, u.y, u.r + 6, u.r + 6, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    if (sel.includes(u)) { g.strokeStyle = '#fff6c9'; g.lineWidth = 1.8; g.stroke(); if (u.d.w.min && sel.length < 4) { g.globalAlpha = .35; g.beginPath(); g.arc(u.x, u.y, u.d.w.range, 0, TAU); g.stroke(); g.beginPath(); g.arc(u.x, u.y, u.d.w.min, 0, TAU); g.stroke(); g.globalAlpha = 1; } }
  }
  for (const u of units) if (u.men) drawMen(g, u);
  for (const u of units) if (!u.men) drawVeh(g, u);
  const tx0 = Math.max(0, x0 / TILE | 0), tx1 = Math.min(W - 1, x1 / TILE | 0), ty0 = Math.max(0, y0 / TILE | 0), ty1 = Math.min(H - 1, y1 / TILE | 0);
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) { const t = G.map[y * W + x]; if (t !== HEDGE && t !== WOOD) continue; const h = hash(x, y, 30), px = (x + .5) * TILE + (h - .5) * 8, py = (y + .5) * TILE + (hash(x, y, 31) - .5) * 8; if (t === HEDGE) g.drawImage(BUSH[h * 4 | 0], px - 24, py - 24, 48, 48); else g.drawImage(TREES[h * 4 | 0], px - 33, py - 33, 66, 66); }
  // Men under the leaves stay faintly visible so you can still command them.
  g.globalAlpha = .6; for (const u of units) if (u.men && [HEDGE, WOOD].includes(G.map[tileAt(u.x, u.y)])) drawMen(g, u); g.globalAlpha = 1;
  for (const f of G.flags) if (on(f)) flag(g, f.x, f.y, f.own < 0 ? '#f3ecd0' : TEAM[f.own], 1.5);

  for (const s of G.shots) if (G.demo || G.side[0].vis[tileAt(s.x, s.y)] === 2) { const he = s.w.type === 'he', k = s.t / s.T, up = he ? Math.sin(k * Math.PI) * Math.min(110, s.T * 90) : 0, a = Math.atan2(s.y2 - s.y0, s.x2 - s.x0); if (he) { g.fillStyle = 'rgba(20,24,10,.35)'; g.beginPath(); g.ellipse(s.x, s.y, 4, 2.4, a, 0, TAU); g.fill(); } g.strokeStyle = he ? '#38321f' : '#ffe08a'; g.lineWidth = he ? 4 : 2.6; g.beginPath(); g.moveTo(s.x, s.y - up); g.lineTo(s.x - Math.cos(a) * 11, s.y - up - Math.sin(a) * 11); g.stroke(); if (s.w.type === 'rocket' && Math.random() < .5) fx.add('puff', s.x, s.y, { r: 5, life: .5 }); }
  drawParts(g, dt);
  for (const p of G.planes) { g.globalAlpha = .28; g.save(); g.translate(p.x + 70, p.y + 90); g.rotate(p.a); g.fillStyle = '#10140a'; g.beginPath(); g.ellipse(0, 0, 44, 7, 0, 0, TAU); g.ellipse(0, 0, 11, 60, 0, 0, TAU); g.fill(); g.restore(); g.globalAlpha = 1; put(g, ART[p.s].plane, p.x, p.y, p.a); }

  if (!G.demo && !G.over) { // fog of war, softened by upscaling a tiny image
    const v = G.side[0].vis, d = fogD.data, k = Math.min(1, dt * 7); for (let i = 0; i < N; i++) { const t = v[i] === 2 ? 0 : v[i] ? 105 : 225; fogA[i] += (t - fogA[i]) * k; d[i * 4] = 28; d[i * 4 + 1] = 33; d[i * 4 + 2] = 22; d[i * 4 + 3] = fogA[i]; }
    fogG.putImageData(fogD, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(fogC, 0, 0, WW, WH);
  }
  for (const f of G.flags) if (on(f) && !G.demo) { g.font = '600 15px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(28,32,18,.8)'; g.strokeText(f.name, f.x, f.y + 26); g.fillStyle = '#fbf5dc'; g.fillText(f.name, f.x, f.y + 26); }
  for (const u of units) { const y = u.y - u.r - 15, s = sel.includes(u); if (s || u.hp < u.max) bar(g, u.x, y, u.r * 2.1, u.hp / u.max, u.s ? '#ff6a4d' : hpCol(u.hp / u.max)); for (let i = 0; i < u.vet; i++) star(g, u.x - (u.vet - 1) * 4 + i * 8, y - 6, 4, '#ffd95a'); if (u.pin > 0 && u.men) { g.fillStyle = '#ffd95a'; g.font = '700 11px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('pinned', u.x, y - (u.vet ? 12 : 4)); } }
  if (ui.mode?.t === 'place' && ui.mouse) { const p = ghost(); g.globalAlpha = .65; put(g, BART[0][ui.mode.k], p.x, p.y); g.globalAlpha = .4; const d = BLDS[ui.mode.k]; g.fillStyle = canPlace(0, ui.mode.k, p.tx, p.ty) ? '#a8d84e' : '#ee4a2a'; g.fillRect(p.tx * TILE, p.ty * TILE, d.w * TILE, d.h * TILE); g.globalAlpha = 1; }
  if (ui.mode?.t === 'air' && ui.mouse) { const p = toWorld(ui.mouse.x, ui.mouse.y); g.save(); g.translate(p.x, p.y); g.rotate(-Math.PI * .15); g.strokeStyle = '#ff6a4d'; g.lineWidth = 3; g.setLineDash([10, 6]); g.strokeRect(-150, -48, 300, 96); g.restore(); }
  if (ui.box) { g.setTransform(dpr, 0, 0, dpr, 0, 0); const b = ui.box, X = Math.min(b.x0, b.x1), Y = Math.min(b.y0, b.y1), w = Math.abs(b.x1 - b.x0), h = Math.abs(b.y1 - b.y0); g.fillStyle = 'rgba(255,246,201,.14)'; g.fillRect(X, Y, w, h); g.strokeStyle = '#fff6c9'; g.lineWidth = 1.5; g.strokeRect(X, Y, w, h); }
}
function flag(g, x, y, c, k) { g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = 'rgba(20,24,10,.35)'; g.beginPath(); g.ellipse(6, 3, 10, 3, .4, 0, TAU); g.fill(); g.fillStyle = '#3b3222'; g.fillRect(-1.2, -30, 2.4, 32); const w = calm ? 0 : Math.sin(now * 4 + x) * 2; g.fillStyle = c; g.beginPath(); g.moveTo(1, -30); g.quadraticCurveTo(9, -33 + w, 22, -28 - w); g.lineTo(22, -16 - w); g.quadraticCurveTo(9, -21 + w, 1, -17); g.fill(); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(1, -30, 4, 13); g.restore(); }
function drawMen(g, u) {
  const A = ART[u.s], main = { rifle: A.rifle, eng: A.engm, mg: A.mgm, at: A.tube }[u.k];
  u.men.forEach((m, i) => { g.fillStyle = 'rgba(20,24,10,.3)'; g.beginPath(); g.ellipse(m.x + 2.5, m.y + 3.5, 6, 4.6, 0, 0, TAU); g.fill(); const w = m.mv ? Math.sin(u.walk * .35 + i * 2) : 0; if (m.mv) { const a = u.ang; for (const k of [-1, 1]) disc(g, m.x + Math.cos(a) * w * k * 4 - Math.sin(a) * k * 2.4, m.y + Math.sin(a) * w * k * 4 + Math.cos(a) * k * 2.4, 2, '#2e2a1d'); } put(g, u.k === 'rifle' || u.k === 'eng' || !i ? main : A.rifle, m.x, m.y, (m.mv && !u.tgt ? u.ang : u.tur) + w * .07); if (u.flash > 0 && (!i || u.k === 'rifle' && (u.id + i + (now * 9 | 0)) % 3 === 0)) disc(g, m.x + Math.cos(u.tur) * 12, m.y + Math.sin(u.tur) * 12, 3.2, '#fff0a8'); });
}
function drawVeh(g, u) {
  const A = ART[u.s]; g.save(); g.globalAlpha = .32; g.translate(u.x + 5, u.y + 6); g.rotate(u.ang); box(g, -u.r * 1.2, -u.r * .75, u.r * 2.4, u.r * 1.5, 4, '#14180a'); g.restore();
  const kick = u.flash > 0 && u.d.w.type !== 'bullet' ? 3 : 0, x = u.x - Math.cos(u.tur) * kick, y = u.y - Math.sin(u.tur) * kick;
  if (u.k === 'arty') { put(g, A.gun, x, y, u.ang); for (const k of [-1, 1]) put(g, A.rifle, u.x - Math.cos(u.ang) * 14 - Math.sin(u.ang) * 15 * k, u.y - Math.sin(u.ang) * 14 + Math.cos(u.ang) * 15 * k, u.ang); return; }
  put(g, A[u.k + 'H'], u.x, u.y, u.ang); put(g, A[u.k + 'T'], x, y, u.tur); if (u.hp < u.max * .4 && Math.random() < .12) fx.add('puff', u.x, u.y, { r: 7 });
}
function drawParts(g, dt) {
  for (const p of parts) { p.t += ui.paused ? 0 : dt; if (p.t < 0) continue; const k = p.t / p.life; if (k >= 1) continue; const a = 1 - k;
    if (p.k === 'tracer') { g.strokeStyle = `rgba(255,232,140,${a * .9})`; g.lineWidth = 1.3; const s = k * .6; g.beginPath(); g.moveTo(p.x + (p.x2 - p.x) * s, p.y + (p.y2 - p.y) * s); g.lineTo(p.x + (p.x2 - p.x) * Math.min(1, s + .4), p.y + (p.y2 - p.y) * Math.min(1, s + .4)); g.stroke(); }
    else if (p.k === 'muzzle') { g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = `rgba(255,226,120,${a})`; g.beginPath(); g.moveTo(-3, -4); g.lineTo(17, 0); g.lineTo(-3, 4); g.fill(); disc(g, 1, 0, 5, `rgba(255,250,214,${a})`); g.restore(); }
    else if (p.k === 'boom') { const r = p.r; for (let i = 0; i < 6; i++) { const q = i * 1.05 + p.sd, d = r * (.2 + k * .9); disc(g, p.x + Math.cos(q) * d * .8, p.y + Math.sin(q) * d * .8 - k * 9, r * (.32 + k * .3), `rgba(70,60,46,${a * .42})`); } if (k < .4) { const f = 1 - k / .4; disc(g, p.x, p.y, r * (.45 + k), `rgba(255,128,38,${f * .85})`); disc(g, p.x, p.y, r * (.3 + k * .5), `rgba(255,240,178,${f})`); } g.fillStyle = `rgba(62,46,26,${a})`; for (let i = 0; i < 7; i++) { const q = i * .9 + p.sd, d = r * k * 1.6; g.fillRect(p.x + Math.cos(q) * d, p.y + Math.sin(q) * d - Math.sin(k * 3.1) * 14, 3, 3); } }
    else if (p.k === 'puff') disc(g, p.x + k * 13, p.y - k * 22, (p.r || 10) * (.5 + k), `rgba(58,54,46,${a * .34})`);
    else if (p.k === 'fire') { for (let i = 0; i < 3; i++) disc(g, p.x + Math.sin(now * 7 + i * 2 + p.sd) * 5, p.y - i * 5, (8 - i * 2) * Math.min(1, a * 2) * (.8 + Math.sin(now * 13 + i) * .2), ['#e2571e', '#f59b2c', '#ffe08a'][i]); if (Math.random() < .1) fx.add('puff', p.x, p.y - 10, {}); }
    else if (p.k === 'spark') disc(g, p.x, p.y - k * 9, 2 * a, '#ffe08a');
    else if (p.k === 'leaves') for (let i = 0; i < 9; i++) disc(g, p.x + Math.cos(i * .7 + p.sd) * k * 34, p.y + Math.sin(i * .7 + p.sd) * k * 34, 4 * a, i % 2 ? '#48702f' : '#6d8f3c');
    else if (p.k === 'star') star(g, p.x, p.y - 26 - k * 22, 10 * Math.min(1, a * 2), '#ffd95a');
    else if (p.k === 'ping') { g.strokeStyle = p.c; g.globalAlpha = a; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, 5 + 17 * a, 0, TAU); g.stroke(); g.globalAlpha = 1; }
  }
  parts = parts.filter(p => p.t < p.life);
}

// ---------- minimap ----------
const mm = document.getElementById('map'), mg = mm.getContext('2d'); let mini;
function paintMini() { mini = document.createElement('canvas'); mini.width = mm.width; mini.height = mm.height; const g = mini.getContext('2d'); g.drawImage(land, 0, 0, mm.width, mm.height); g.fillStyle = 'rgba(44,72,32,.8)'; const k = mm.width / W; for (let i = 0; i < N; i++) if (G.map[i] === HEDGE || G.map[i] === WOOD) g.fillRect(i % W * k, (i / W | 0) * k, k, k); }
function drawMini() {
  const k = mm.width / WW; mg.drawImage(mini, 0, 0); mg.imageSmoothingEnabled = true; mg.drawImage(fogC, 0, 0, mm.width, mm.height);
  for (const f of G.flags) { disc(mg, f.x * k, f.y * k, 7, '#1d2113'); disc(mg, f.x * k, f.y * k, 5.4, f.own < 0 ? '#f3ecd0' : TEAM[f.own]); }
  for (const b of G.blds) if (b.seen || sees(0, b)) { mg.fillStyle = '#1d2113'; mg.fillRect(b.tx * TILE * k - 1.5, b.ty * TILE * k - 1.5, b.d.w * TILE * k + 3, b.d.h * TILE * k + 3); mg.fillStyle = TEAM[b.s]; mg.fillRect(b.tx * TILE * k, b.ty * TILE * k, b.d.w * TILE * k, b.d.h * TILE * k); }
  for (const u of G.units) if (sees(0, u)) disc(mg, u.x * k, u.y * k, u.men ? 2.4 : 3.4, TEAM[u.s]);
  for (const p of ui.pings) { mg.strokeStyle = '#ff6a4d'; mg.lineWidth = 2; mg.beginPath(); mg.arc(p.x * k, p.y * k, 4 + (now * 14 % 14), 0, TAU); mg.stroke(); }
  mg.strokeStyle = '#fff6c9'; mg.lineWidth = 2; mg.strokeRect((cam.x - vw / 2 / cam.z) * k, (cam.y - vh / 2 / cam.z) * k, vw / cam.z * k, vh / cam.z * k);
}
function icon(kind, k) { // pictures for the command buttons
  const c = document.createElement('canvas'); c.width = 128; c.height = 88; const g = c.getContext('2d'); g.translate(64, 44); const A = ART[0];
  if (kind === 'b') { const s = BART[0][k], z = Math.min(118 / s.w, 86 / s.h); g.scale(z, z); put(g, s, 0, 0); if (k === 'bunker') put(g, A.tankT, 0, 0, -.5); }
  else if (UNITS[k].men) { g.scale(2.7, 2.7); const m = { rifle: A.rifle, eng: A.engm, mg: A.mgm, at: A.tube }[k]; SLOTS.slice(0, UNITS[k].men).forEach(([x, y], i) => put(g, !i || k === 'rifle' || k === 'eng' ? m : A.rifle, x, y * .95, -.12)); }
  else { const z = { heavy: 1.95, tank: 2.1, car: 2.4, arty: 1.8 }[k]; g.scale(z, z); if (k === 'arty') put(g, A.gun, 0, 0, -.35); else { put(g, A[k + 'H'], 0, 0, -.35); put(g, A[k + 'T'], 0, 0, -.6); } }
  return c.toDataURL();
}
