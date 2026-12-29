// How rockets look: every part as a real object, with its surfaces painted here in code (no image files).
(function () {
'use strict';
const { PARTS } = Sim, T = THREE, V3 = T.Vector3, PI = Math.PI, TAU = PI * 2;

// ---------- Surfaces ----------
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sheet = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; };
const tex = (c, colour) => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (colour) t.colorSpace = T.SRGBColorSpace; return t; };
function relief(c, k) {                 // turn a grey height picture into a normal map
  const w = c.width, h = c.height, a = c.getContext('2d').getImageData(0, 0, w, h).data, at = (x, y) => a[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  return tex(sheet(w, h, g => { const o = g.createImageData(w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const X = (at(x - 1, y) - at(x + 1, y)) * k, Y = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(X, Y, 1); o.data[i] = (X / l * 0.5 + 0.5) * 255; o.data[i + 1] = (Y / l * 0.5 + 0.5) * 255; o.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; o.data[i + 3] = 255; } g.putImageData(o, 0, 0); }));
}
const speck = (g, w, h, n, a, s = 1) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${a * rnd()})`; g.fillRect(rnd() * w, rnd() * h, s + rnd() * s, s + rnd() * s); } };
const grey = (g, w, h, v = 128) => { g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, 0, w, h); };
// painted aluminium: sheets with weld seams, rivet rows, and rain and soot streaks
const plates = [[0, 0, 256, 256], [256, 0, 256, 256], [-128, 256, 256, 256], [128, 256, 256, 256], [384, 256, 256, 256]];
const paintMap = tex(sheet(512, 512, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (const [x, y, a, b] of plates) { g.fillStyle = `rgba(70,66,58,${0.015 + rnd() * 0.055})`; g.fillRect(x, y, a, b); if (x + a > w) g.fillRect(x - w, y, a, b); }
  for (let i = 0; i < 170; i++) { const x = rnd() * w, y = rnd() * h, l = 30 + rnd() * 200, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(75,66,54,${0.09 * rnd()})`); q.addColorStop(1, 'rgba(75,66,54,0)'); g.fillStyle = q; g.fillRect(x, y, 1 + rnd() * 4, l); }
  speck(g, w, h, 2500, 0.05); g.fillStyle = 'rgba(40,38,36,.42)'; for (const [x, y, a] of plates) { g.fillRect(((x % w) + w) % w, y, 1.6, 256); g.fillRect(0, y, w, 1.6); }
}), true);
const paintBump = relief(sheet(512, 512, (g, w, h) => { grey(g, w, h); speck(g, w, h, 3500, 0.05, 2); for (const [x, y] of plates) { const u = ((x % w) + w) % w; g.fillStyle = '#4a4a4a'; g.fillRect(u - 1, y, 3, 256); g.fillRect(0, y - 1, w, 3); g.fillStyle = '#c4c4c4'; for (let i = 8; i < 256; i += 16) for (const d of [-9, 9]) { g.beginPath(); g.arc(u + d, y + i, 1.8, 0, 7); g.fill(); } } for (const y of [9, 247, 265, 503]) for (let i = 8; i < w; i += 16) { g.fillStyle = '#c4c4c4'; g.beginPath(); g.arc(i, y, 1.8, 0, 7); g.fill(); } }), 1.3);
const paintRough = tex(sheet(256, 256, (g, w, h) => { grey(g, w, h, 205); for (let i = 0; i < 60; i++) { const x = rnd() * w, y = rnd() * h, r = 14 + rnd() * 50, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rnd() < 0.5 ? '120,120,120' : '255,255,255'},.3)`); q.addColorStop(1, 'rgba(180,180,180,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } speck(g, w, h, 1500, 0.12, 2); }));
const ribBump = relief(sheet(256, 256, (g, w, h) => { grey(g, w, h, 70); for (let i = 0; i < 8; i++) { const q = g.createLinearGradient(i * 32 + 5, 0, i * 32 + 27, 0); q.addColorStop(0, '#464646'); q.addColorStop(0.3, '#d8d8d8'); q.addColorStop(0.7, '#d8d8d8'); q.addColorStop(1, '#464646'); g.fillStyle = q; g.fillRect(i * 32 + 5, 0, 22, h); } g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, 8); g.fillRect(0, 126, w, 8); }), 3);
const ribMap = tex(sheet(256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(20,20,24,.3)'; g.fillRect(i * 32 - 4, 0, 8, h); } speck(g, w, h, 900, 0.08, 2); }), true);
const brush = sheet(256, 256, (g, w, h) => { grey(g, w, h); for (let i = 0; i < 900; i++) { const v = rnd() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${rnd() * 0.12})`; g.fillRect(0, rnd() * h, w, 1); } }), brushBump = relief(brush, 0.35);
const foilBump = relief(sheet(256, 256, (g, w, h) => { grey(g, w, h); for (let i = 0; i < 420; i++) { const x = rnd() * w, y = rnd() * h, v = Math.floor(rnd() * 255), a = rnd() * TAU, r = 10 + rnd() * 26; g.fillStyle = `rgba(${v},${v},${v},.42)`; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.beginPath(); for (let k = 0; k < 3; k++) g.lineTo(x + dx + Math.cos(a + k * 2.1) * r, y + dy + Math.sin(a + k * 2.1) * r); g.fill(); } } }), 1.6);
// crew cabins wear square heat tiles and blankets
const tileMap = tex(sheet(512, 512, (g, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 238 - rnd() * 22; g.fillStyle = `rgb(${v},${v - 1},${v - 5})`; g.fillRect(x * 64, y * 64, 64, 64); } speck(g, w, h, 2500, 0.06); g.fillStyle = 'rgba(48,46,44,.55)'; for (let i = 0; i < 8; i++) { g.fillRect(i * 64, 0, 2, h); g.fillRect(0, i * 64, w, 2); } }), true);
const tileBump = relief(sheet(512, 512, (g, w, h) => { grey(g, w, h, 160); g.fillStyle = '#333'; for (let i = 0; i < 8; i++) { g.fillRect(i * 64 - 1, 0, 4, h); g.fillRect(0, i * 64 - 1, w, 4); } g.fillStyle = '#777'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 64 + 33, y * 64 + 33, 2.5, 0, 7); g.fill(); } }), 1.4);
const charMap = tex(sheet(256, 256, (g, w, h) => { g.fillStyle = '#6b4c3a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${rnd() < 0.6 ? '24,18,15' : '150,110,80'},${rnd() * 0.25})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, rnd() * 14, 0, 7); g.fill(); } g.strokeStyle = 'rgba(15,10,8,.7)'; for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) g.strokeRect(x * 32 - (y % 2) * 16, y * 32, 32, 32); }), true);
// engine metal: heat colours from throat (top) to lip, over fine cooling tubes
const heat = stops => tex(sheet(256, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 64; i++) { g.fillStyle = `rgba(0,0,0,${0.1 + rnd() * 0.12})`; g.fillRect(i * 4, 0, 1.3, h); } for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '30,22,18' : '225,190,150'},.07)`; g.fillRect(0, rnd() * h, w, 1 + rnd() * 7); } }), true);
const bellMap = heat(['#8c8f96', '#a08d7c', '#8b6f5d', '#6f6a78', '#77787f', '#8d8a86', '#5d5450', '#2f2a29']), vacMap = heat(['#8c8f96', '#7f7670', '#5a5556', '#4d4c53', '#54535a', '#4a4649', '#3c393b']);
const tubeBump = relief(sheet(256, 32, (g, w, h) => { for (let x = 0; x < w; x++) { const v = 90 + 110 * Math.abs(Math.sin(x / 4 * PI)); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, h); } }), 0.8);
const cellMap = tex(sheet(256, 128, (g, w, h) => { g.fillStyle = '#c9ccd2'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { g.fillStyle = `rgb(${20 + rnd() * 10},${28 + rnd() * 14},${70 + rnd() * 24})`; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); g.fillStyle = 'rgba(190,200,220,.35)'; g.fillRect(x * 32 + 10, y * 32, 1, 32); g.fillRect(x * 32 + 21, y * 32, 1, 32); } }), true);
const airMap = tex(sheet(256, 64, g => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 256, 64); for (const [k, o] of [['#b3202f', -256], ['#234a9f', -128], ['#b3202f', 0], ['#234a9f', 128], ['#b3202f', 256]]) { g.fillStyle = k; g.beginPath(); g.moveTo(o, 64); g.lineTo(o + 60, 64); g.lineTo(o + 92, 0); g.lineTo(o + 32, 0); g.fill(); } }), true);
const nameMap = tex(sheet(128, 1024, g => { g.translate(64, 512); g.rotate(-PI / 2); g.fillStyle = '#1d222b'; g.font = '700 112px "Barlow Condensed","Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; try { g.letterSpacing = '26px'; } catch {} g.fillText('FARPOST', 90, 4); g.lineWidth = 9; g.strokeStyle = '#b3202f'; g.strokeRect(-440, -42, 128, 84); g.beginPath(); g.moveTo(-440, -42); g.lineTo(-376, 12); g.lineTo(-312, -42); g.stroke(); }), true);

let lit = null; const all = [], mat = (color, roughness, metalness, o = {}) => { const m = new T.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true, ...o }); all.push(m); return m; };
const nv = k => new T.Vector2(k, k), painted = { map: paintMap, normalMap: paintBump, roughnessMap: paintRough, normalScale: nv(0.55) }, brushed = { normalMap: brushBump, normalScale: nv(0.5) };
const P = {
  white: mat('#e9e6df', 0.62, 0.05, painted), black: mat('#23252a', 0.6, 0.1, painted), red: mat('#ae2130', 0.55, 0.05, painted), blue: mat('#264a96', 0.55, 0.05, painted),
  rib: mat('#d9d7d1', 0.6, 0.15, { map: ribMap, normalMap: ribBump }), ribK: mat('#3b3e44', 0.55, 0.35, { map: ribMap, normalMap: ribBump }),
  tile: mat('#f0eee8', 0.75, 0, { map: tileMap, normalMap: tileBump, normalScale: nv(0.6) }), char: mat('#ffffff', 0.95, 0, { map: charMap }),
  steel: mat('#b9bcc2', 0.32, 0.95, brushed), dark: mat('#5a5d64', 0.45, 0.85, brushed), copper: mat('#8a6a56', 0.42, 0.95, brushed), pit: mat('#0d0d0f', 0.9, 0.1),
  cells: mat('#ffffff', 0.22, 0.55, { map: tex(sheet(256, 256, (g, w, h) => { g.fillStyle = '#cfd4da'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const q = g.createLinearGradient(i * 32, j * 32, i * 32 + 32, j * 32 + 32); q.addColorStop(0, '#1b2c5c'); q.addColorStop(1, '#0f1a3c'); g.fillStyle = q; g.fillRect(i * 32 + 1.5, j * 32 + 1.5, 29, 29); g.fillStyle = 'rgba(200,212,232,.5)'; g.fillRect(i * 32 + 11, j * 32 + 1, 1, 30); g.fillRect(i * 32 + 21, j * 32 + 1, 1, 30); } }), true) }),
  foil: mat('#d9a043', 0.3, 0.95, { normalMap: foilBump }), silver: mat('#c9ccd0', 0.28, 0.95, { normalMap: foilBump }),
  bell: mat('#ffffff', 0.38, 0.85, { map: bellMap, normalMap: tubeBump, normalScale: nv(0.7) }), vac: mat('#ffffff', 0.42, 0.8, { map: vacMap, normalMap: tubeBump, normalScale: nv(0.35) }),
  soot: mat('#262222', 0.8, 0.4, { emissive: '#ff7a2a', emissiveIntensity: 0 }), glass: mat('#0b1622', 0.06, 0.6), cell: mat('#ffffff', 0.22, 0.35, { map: cellMap }),
  air: mat('#ffffff', 0.55, 0, { map: airMap }), name: mat('#ffffff', 0.6, 0, { map: nameMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
};
const tints = {}, tint = c => { if (!tints[c]) { const m = tints[c] = mat(c, 0.6, 0.05, painted); if (lit) { m.envMap = lit[0]; m.envMapIntensity = lit[1]; } } return tints[c]; };
// a fresh coat over whatever was painted; metal, glass and heat tiles underneath stay as they are
const coat = (g, c, was) => g.traverse(m => { if (m.isMesh && (m.material === P.white || m.material === P.tile || m.material === P.rib || was && m.material === was)) m.material = tint(c); });

// ---------- Shapes. Everything round is a profile spun about the axis, listed bottom to top, as [radius, height, shade] ----------
const SIZE = new Map([[P.rib, [2.6, 2.6]], [P.ribK, [2.6, 2.6]], [P.tile, [3.9, 3.9]], [P.foil, [1.6, 1.6]], [P.silver, [1.6, 1.6]], [P.char, [1.6, 1.6]], [P.steel, [2, 0.6]], [P.dark, [2, 0.6]], [P.copper, [2, 0.6]]]);
function rev(p, m, o = {}) {
  const n = p.length, s = o.seg || 48, a0 = o.from || 0, da = o.arc || TAU, full = da === TAU, [tu, tv] = SIZE.get(m) || [3.9, 3.2], big = Math.max(...p.map(q => q[0]));
  const nu = o.fit ? o.fit[0] : Math.max(1, Math.round(big * da / tu)), N = [], L = [0]; for (let i = 0; i < n - 1; i++) { const dr = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], l = Math.hypot(dr, dy) || 1; N.push([dy / l, -dr / l]); L.push(L[i] + l); }
  const pos = [], nor = [], uv = [], col = [], ix = [], soft = (a, b) => b && a[0] * b[0] + a[1] * b[1] > 0.8 ? [a[0] + b[0], a[1] + b[1]] : a;
  for (let i = 0; i < n - 1; i++) { const A = soft(N[i], N[i - 1]), B = soft(N[i], N[i + 1]), base = pos.length / 3;
    for (let j = 0; j <= s; j++) { const a = a0 + da * j / s, S = Math.sin(a), C = Math.cos(a); for (const [q, w, l] of [[p[i], A, L[i]], [p[i + 1], B, L[i + 1]]]) { const z = Math.hypot(...w); pos.push(q[0] * S, q[1], q[0] * C); nor.push(w[0] / z * S, w[1] / z, w[0] / z * C); uv.push(j / s * nu, o.fit ? l / L[n - 1] * o.fit[1] : l / tv); const k = q[2] ?? 1; col.push(k, k, k); } if (j < s) { const v = base + j * 2; ix.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); } } }
  const g = new T.BufferGeometry(); [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]].forEach(([k, a, c]) => g.setAttribute(k, new T.Float32BufferAttribute(a, c))); g.setIndex(ix); return new T.Mesh(g, m);
}
// a closed drum, darker toward its joints where grime gathers
const drum = (r1, r2, h, m, y = 0, o = {}) => { const a = y - h / 2, b = y + h / 2, d = Math.min(0.5, h / 3), at = q => r1 + (r2 - r1) * (q - a) / h, e = o.clean ? 1 : 0.72; return rev([[0, a, e], [r1, a, e], [at(a + d), a + d, 1], [at(b - d), b - d, 1], [r2, b, e], [0, b, e]], m, o); };
const patch = (r1, y1, r2, y2, a, w, m, fit = [1, 1]) => rev([[r1, y1], [r2, y2]], m, { from: a - w / 2, arc: w, seg: Math.max(2, Math.ceil(w * 10)), fit });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const q = new T.Mesh(new T.BoxGeometry(w, h, d), m); q.position.set(x, y, z); return q; };
const ball = (r, m, x, y, z) => { const q = new T.Mesh(new T.SphereGeometry(r, 18, 12), m); q.position.set(x, y, z); return q; };
const hoop = (r, t, m, y, seg = 48) => { const q = new T.Mesh(new T.TorusGeometry(r, t, 6, seg), m); q.rotation.x = PI / 2; q.position.y = y; return q; };
const rod = (a, b, r, m, s = 8) => { const A = new V3(...a), d = new V3(...b).sub(A), q = new T.Mesh(new T.CylinderGeometry(r, r, d.length(), s), m); q.position.copy(A).addScaledVector(d, 0.5); q.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); return q; };
const pipe = (pts, r, m) => new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new V3(...p))), 14, r, 7), m);
// place something on the hull: out at radius r, angle a, facing outward
const on = (q, r, a, y, tilt = 0) => { q.rotation.order = 'YXZ'; q.rotation.set(tilt, a, 0); q.position.set(Math.sin(a) * r, y, Math.cos(a) * r); return q; };
const around = (n, f, a0 = 0) => { for (let i = 0; i < n; i++) f(a0 + i / n * TAU, i); };

// Weld a group into one mesh per surface, so a 28-engine cluster costs a handful of draws
function weld(g) {
  g.updateMatrixWorld(true); const by = new Map(), out = [], v = new V3(), nm = new T.Matrix3();
  g.traverse(m => { if (m.isMesh) (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m); });
  for (const [k, list] of by) {
    let n = 0, c = 0; for (const m of list) { n += m.geometry.attributes.position.count; c += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; }
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3), u = new Float32Array(n * 2), l = new Float32Array(n * 3).fill(1), x = new Uint32Array(c); let o = 0, e = 0;
    for (const m of list) { const a = m.geometry.attributes, w = a.position.count, d = m.geometry.index; nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < w; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m.matrixWorld).toArray(p, (o + i) * 3); v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize().toArray(q, (o + i) * 3); }
      if (a.uv) u.set(a.uv.array, o * 2); if (a.color) l.set(a.color.array, o * 3); for (let i = 0, z = d ? d.count : w; i < z; i++) x[e++] = o + (d ? d.array[i] : i); o += w; }
    const s = new T.BufferGeometry(); s.setAttribute('position', new T.BufferAttribute(p, 3)); s.setAttribute('normal', new T.BufferAttribute(q, 3)); s.setAttribute('uv', new T.BufferAttribute(u, 2)); s.setAttribute('color', new T.BufferAttribute(l, 3)); s.setIndex(new T.BufferAttribute(x, 1)); out.push([s, k]);
  }
  return out;
}
const kept = new Map(), show = list => { const g = new T.Group(); for (const [s, m] of list) { const q = new T.Mesh(s, m); q.castShadow = m !== P.name; q.receiveShadow = true; g.add(q); } return g; };
const build = (key, make) => { let l = kept.get(key); if (!l) { const g = new T.Group(); make((...m) => m.forEach(q => g.add(q)), g); l = weld(g); if (key[0] !== '~') kept.set(key, l); } return show(l); };

// One rocket engine: chamber, throat, curved bell, stiffening hoops, pumps and plumbing. Top at y, lip at y - h.
function engine(add, x, z, y, r, h, o = {}) {
  const g = new T.Group(), vac = o.vac, L = h * (vac ? 0.68 : 0.6), rt = r * (vac ? 0.17 : 0.3), rc = rt * 1.55, y1 = -h, yt = y1 + L, seg = o.few ? 20 : 40, pts = [], K = vac ? P.vac : P.bell, t = Math.max(0.012, r * 0.022);
  for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push([rt + (r - rt) * (1 - (1 - u) ** (vac ? 1.75 : 2)), yt - L * u]); } pts.reverse();
  g.add(rev(pts, K, { seg, fit: [vac ? 2 : 1, 1] }), rev([...pts].reverse().map(([a, b]) => [Math.max(0.01, a - t), b]), P.soot, { seg }), rev([[r - t, y1], [r, y1]].reverse(), P.dark, { seg }));
  g.add(rev([[rt, yt], [rc, yt + (h - L) * 0.3], [rc, yt + (h - L) * 0.62], [rc * 1.15, yt + (h - L) * 0.64], [rc * 1.15, yt + (h - L) * 0.74], [rc * 0.6, 0]], P.copper, { seg: 24 }));
  for (const u of vac ? [0.35, 0.68, 1] : [0.3, 0.55, 0.78, 1]) { const q = rt + (r - rt) * (1 - (1 - u) ** (vac ? 1.75 : 2)); g.add(hoop(q + t * 0.4, t * (u === 1 ? 1.5 : 1.1), u === 1 ? P.dark : P.steel, yt - L * u, seg)); }
  if (!o.few) { const d = h - L, w = rc + r * 0.16, pr = Math.min(r * 0.2, d * 0.24), pu = rod([w + pr * 0.4, yt + d * 0.1, 0], [w + pr * 0.4, -d * 0.12, 0], pr, P.dark, 18), pv = rod([-w - pr * 0.2, yt + d * 0.3, r * 0.1], [-w - pr * 0.2, -d * 0.1, r * 0.1], pr * 0.75, P.steel, 16);
    g.add(pu, pv, ball(pr * 1.15, P.steel, w + pr * 0.4, yt + d * 0.45, 0), pipe([[w + pr * 0.4, yt + d * 0.15, 0], [w * 0.8, yt - L * 0.02, rc * 1.3], [0, yt + d * 0.2, rc * 1.35], [-w, yt + d * 0.42, r * 0.1]], pr * 0.3, P.steel), pipe([[w * 0.95, yt + d * 0.2, -pr * 0.6], [w * 1.25, yt - L * 0.18, -pr], [rt + (r - rt) * 0.62, yt - L * 0.35, -pr * 1.1]], pr * 0.42, P.dark), pipe([[-w, -d * 0.1, r * 0.1], [-w * 0.7, -0.02, -rc], [w * 0.5, -d * 0.08, -rc * 0.9]], pr * 0.28, P.copper), hoop(rt * 1.5, rt * 0.24, P.steel, yt - L * 0.02, 24));
    for (const s of [0.8, 2.6]) g.add(rod([Math.sin(s) * r * 0.75, -0.02, Math.cos(s) * r * 0.75], [Math.sin(s) * rc, yt + d * 0.2, Math.cos(s) * rc], r * 0.05, P.steel), rod([Math.sin(s) * r * 0.75, -0.02, Math.cos(s) * r * 0.75], [Math.sin(s) * (r * 0.75 + rc) / 2, (yt + d * 0.2) / 2, Math.cos(s) * (r * 0.75 + rc) / 2], r * 0.085, P.dark)); }
  g.position.set(x, y, z); g.rotation.y = o.spin ?? 0; add(g);
}
const cluster = (add, n, ring, r, y, h, o) => around(n, a => engine(add, Math.sin(a) * ring, Math.cos(a) * ring, y, r, h, { ...o, spin: a }));
function frame(add, r, h, m) { const w = r * 0.72, n = Math.max(1, Math.round(h / (r * 1.6))), s = h / n, c = [[-w, -w], [w, -w], [w, w], [-w, w]]; c.forEach(([x, z], i) => { const [X, Z] = c[(i + 1) % 4]; add(rod([x, -h / 2, z], [x, h / 2, z], 0.075, m, 10)); for (let k = 0; k <= n; k++) { const y = -h / 2 + k * s; add(rod([x, y, z], [X, y, Z], 0.05, m), ball(0.11, P.dark, x, y, z)); if (k < n) add(rod(k % 2 ? [x, y, z] : [X, y, Z], k % 2 ? [X, y + s, Z] : [x, y + s, z], 0.038, m)); } }); }
const flange = (add, r, y) => { add(hoop(r + 0.012, 0.045, P.steel, y)); };
const bolts = (add, r, y, n, s = 0.05) => around(n, a => add(on(box(s, s, s, P.steel), r, a, y)));

function raw(id, p, add, plain) {
  const { r, h } = p, H = h / 2;
  switch (id) {
    case 'chute': add(rev([[0, -H], [r, -H, 0.7], [r, -H + 0.16], [r * 0.93, -H + 0.2], [r * 0.8, H * 0.1], [r * 0.62, H * 0.62], [r * 0.44, H * 0.86], [r * 0.4, H], [0, H]], P.tile), rev([[r * 0.83, 0], [r * 0.64, H * 0.6]].map(([a, b]) => [a + 0.012, b]), P.red), hoop(r * 0.99, 0.035, P.steel, -H + 0.17)); around(3, a => add(patch(r * 0.945, -H + 0.24, r * 0.84, -0.02, a, 0.5, P.black)), 0.5); break;
    case 'cone': { const q = []; for (let i = 0; i <= 18; i++) { const u = i / 18; q.push([r * (1 - u ** 2.1), -H + h * 0.965 * u, i ? 1 : 0.72]); } const k = 14; add(rev([[0, -H], ...q.slice(0, k + 1)], P.white), rev(q.slice(k).concat([[0.001, H]]), P.red), rod([0, H - 0.1, 0], [0, H + 0.45, 0], 0.03, P.steel)); flange(add, r, -H + 0.04); around(8, a => add(on(box(0.3, 0.12, 0.03, P.pit), r * 0.995, a, -H + 0.36)), 0.2); add(patch(r + 0.006, -H + 0.7, r * 0.988, -H + 1, 0, TAU, P.air, [6, 1])); break; }
    case 'pod': {
      const b = -H + 0.55, t = H - 0.5, R = 1.02, at = y => r + (R - r) * (y - b) / (t - b), lean = -Math.atan2(r - R, t - b), W = (a, w, y1, y2) => { add(patch(at(y1 - 0.07) + 0.02, y1 - 0.07, at(y2 + 0.07) + 0.02, y2 + 0.07, a, w + 0.09, P.dark), patch(at(y1) + 0.034, y1, at(y2) + 0.034, y2, a, w, P.glass)); };
      add(rev([[0, -H], [r * 0.95, -H, 0.65], [r, -H + 0.14, 0.8], [r, b - 0.18], [at(b), b], [at(t), t], [0.94, t + 0.12], [0.94, H, 0.8], [0, H]], P.tile), rev([[r * 0.955, -H], [r + 0.012, -H + 0.13], [r + 0.012, -H + 0.3]], P.char), patch(r + 0.012, -H + 0.31, r + 0.008, b - 0.2, 0, TAU, P.air, [6, 1]), rev([[0.955, t + 0.14], [0.955, H - 0.04]], P.dark), hoop(0.96, 0.035, P.steel, H - 0.05));
      for (const a of [-0.42, 0.42]) W(a, 0.36, 0.1, 0.62); for (const a of [-1.25, 1.25, 2.7, 3.6]) W(a, 0.26, -0.05, 0.4);
      add(patch(at(-0.88) + 0.016, -0.88, at(0.5) + 0.016, 0.5, PI / 2 + 0.5, 0.62, P.dark), patch(at(-0.84) + 0.028, -0.84, at(0.46) + 0.028, 0.46, PI / 2 + 0.5, 0.56, P.tile)); W(PI / 2 + 0.5, 0.2, 0.02, 0.3);
      around(4, a => { add(patch(at(-0.72) + 0.02, -0.72, at(-0.34) + 0.02, -0.34, a, 0.34, P.black)); for (const k of [-1, 1]) add(on(hoop(0.075, 0.02, P.steel, 0, 16), 1, 0, 0)); for (const k of [-0.09, 0.09]) { const q = rev([[0.03, 0], [0.085, 0.12]], P.dark, { seg: 14 }), s = new T.Group(); q.rotation.x = PI / 2; s.add(q); add(on(s, at(-0.53) - 0.05, a + k, -0.53, lean)); } }, PI / 4);
      for (const a of [-0.9, 0.9]) add(rod([Math.sin(a) * (at(-0.5) + 0.07), -0.5, Math.cos(a) * (at(-0.5) + 0.07)], [Math.sin(a) * (at(0.7) + 0.07), 0.7, Math.cos(a) * (at(0.7) + 0.07)], 0.018, P.steel)); break;
    }
    case 'probe': add(drum(r * 0.98, r * 0.98, h, P.ribK)); flange(add, r, H - 0.05); flange(add, r, -H + 0.05); around(8, (a, i) => { add(on(box(0.78, 0.44, 0.1, i % 2 ? P.foil : P.silver), r, a, 0)); if (i % 2) add(on(box(0.3, 0.2, 0.06, P.black), r + 0.06, a, 0)); }); add(rod([0.5, H, 0.4], [0.62, H + 0.85, 0.5], 0.02, P.steel), rod([-0.7, H, -0.2], [-0.7, H + 0.3, -0.2], 0.04, P.steel), rev([[0.05, H + 0.28], [0.3, H + 0.42]], P.white, { seg: 20 }).translateX(-0.7).translateZ(-0.2)); break;
    case 'cell': add(drum(r, r, h, P.ribK)); flange(add, r, H - 0.04); flange(add, r, -H + 0.04); around(12, (a, i) => { add(on(box(0.62, 0.3, 0.08, i % 3 ? P.silver : P.foil), r + 0.02, a, 0)); if (i % 3 === 0) add(on(box(0.1, 0.12, 0.08, P.red), r + 0.08, a, 0)); }); add(hoop(r + 0.05, 0.022, P.copper, 0.19)); break;
    case 'drill': add(drum(r, r, h, P.white)); flange(add, r, H - 0.05); flange(add, r, -H + 0.05); add(rev([[r + 0.012, 0.45], [r + 0.012, 0.75]], P.red));
      for (const a of [PI / 2, -PI / 2]) { const x = Math.sin(a), X = x * (r + 0.42); add(box(0.5, 0.4, 0.7, P.dark, x * (r + 0.18), 0.72, 0), box(0.4, 0.3, 0.6, P.dark, x * (r + 0.18), -0.5, 0), drum(0.24, 0.24, 1.7, P.steel, 0, { seg: 18 }).translateX(X), drum(0.34, 0.34, 0.5, P.foil, 0.95, { seg: 18 }).translateX(X)); for (let i = 0; i < 6; i++) add(rev([[0.1, -0.95 - i * 0.19], [0.32 - i * 0.045, -0.98 - i * 0.19], [0.1, -1.03 - i * 0.19]], P.silver, { seg: 18 }).translateX(X)); add(rod([X, -0.8, 0], [X, -2.15, 0], 0.07, P.steel, 10)); }
      for (const a of [0, PI]) add(patch(r + 0.016, -0.7, r + 0.016, 0.25, a, 1.1, P.dark)); break;
    case 'cargo': add(drum(r, r, h, P.white)); flange(add, r, H - 0.05); flange(add, r, -H + 0.05); for (const a of [0, PI]) { add(patch(r + 0.008, -H + 0.2, r + 0.008, H - 0.2, a, 1.5, P.dark), patch(r + 0.02, -H + 0.24, r + 0.02, H - 0.24, a - 0.37, 0.7, P.white), patch(r + 0.02, -H + 0.24, r + 0.02, H - 0.24, a + 0.37, 0.7, P.white)); for (const y of [-0.4, 0, 0.4]) add(on(box(0.2, 0.07, 0.05, P.steel), r + 0.03, a, y)); } around(2, a => add(patch(r + 0.01, -0.45, r + 0.01, 0.45, a, 1, P.air, [2, 1])), PI / 2); break;
    case 'shield': add(rev([[0, -H], [r * 0.5, -H + 0.02, 0.9], [r * 0.85, -H + 0.09], [r * 0.985, -H + 0.2], [r, 0.02], [r * 0.96, H], [0, H]], P.char), hoop(r * 0.985, 0.03, P.steel, H - 0.03)); break;
    case 'ring': add(drum(r, r, h, P.ribK)); flange(add, r, H - 0.04); flange(add, r, -H + 0.04); add(hoop(r + 0.01, 0.028, P.copper, 0)); bolts(add, r + 0.03, 0.12, 24); bolts(add, r + 0.03, -0.12, 24); around(4, a => { const q = rod([0, -0.16, 0], [0, 0.16, 0], 0.07, P.dark, 10); add(on(q, r + 0.08, a, 0)); }, 0.4); break;
    case 'port': add(rev([[0, -H], [r, -H, 0.7], [r * 0.97, -H + 0.1], [r * 0.72, H * 0.1], [r * 0.68, H * 0.3], [r * 0.68, H - 0.06], [r * 0.6, H], [r * 0.54, H]], P.silver), rev([[r * 0.54, H], [r * 0.52, 0], [0, 0]], P.pit), hoop(r * 0.63, 0.04, P.steel, H)); bolts(add, r * 0.7, H * 0.6, 12); around(3, a => { const q = box(0.24, 0.26, 0.035, P.steel); add(on(q, r * 0.5, a, H + 0.08, 0.35)); }); break;
    case 'coach': {
      add(rev([[0, -H], [r * 0.97, -H, 0.7], [r, -H + 0.12], [r, H - 0.55], [r * 0.9, H - 0.22], [r * 0.6, H, 0.85], [0, H]], P.tile), patch(r + 0.01, -H + 0.35, r + 0.01, -H + 0.8, 0, TAU, P.air, [6, 1]), rev([[r + 0.012, H - 1.0], [r + 0.012, H - 0.78]], P.dark)); flange(add, r, -H + 0.06); flange(add, r, H - 0.6);
      around(8, a => add(patch(r + 0.014, 0.14, r + 0.014, 0.86, a, 0.36, P.dark), patch(r + 0.028, 0.21, r + 0.028, 0.79, a, 0.29, P.glass)), 0.2); for (const y of [-0.35, 1.15]) add(hoop(r + 0.09, 0.02, P.steel, y)); around(8, a => { for (const y of [-0.35, 1.15]) add(on(box(0.03, 0.03, 0.1, P.steel), r + 0.05, a, y)); }, 0.5);
      add(patch(r + 0.015, -1.5, r + 0.015, -0.45, 1.6, 0.6, P.dark), patch(r + 0.028, -1.45, r + 0.028, -0.5, 1.6, 0.54, P.white)); around(4, a => add(on(box(0.42, 0.42, 0.12, P.black), r, a, H - 1.25)), PI / 4); break;
    }
    case 'lab': add(drum(r, r, h, P.tile), rev([[r + 0.012, -0.75], [r + 0.012, 0.75]], P.silver)); flange(add, r, H - 0.05); flange(add, r, -H + 0.05); around(6, a => add(patch(r + 0.024, -0.36, r + 0.024, 0.36, a, 0.42, P.dark), patch(r + 0.036, -0.29, r + 0.036, 0.29, a, 0.34, P.glass)), 0.3);
      for (const k of [-1, 1]) { add(rod([k * (r - 0.1), 0, 0], [k * (r + 0.55), 0, 0], 0.07, P.steel), rod([k * (r + 0.45), 0, -0.9], [k * (r + 0.45), 0, 0.9], 0.05, P.steel)); for (let i = 0; i < 3; i++) { const q = box(1.16, 0.05, 1.9, P.cell, k * (r + 1.1 + i * 1.22), 0, 0); add(q); for (const z of [-1, 1]) add(box(1.2, 0.07, 0.05, P.steel, q.position.x, 0, z * 0.97)); add(box(0.05, 0.07, 1.96, P.steel, q.position.x - k * 0.6, 0, 0)); } } add(rod([0, H - 0.7, r], [0, H - 0.7, r + 0.5], 0.03, P.steel), on(rev([[0.04, 0], [0.28, 0.08], [0.42, 0.2]], P.white, { seg: 24 }), r + 0.5, 0, H - 0.7, PI / 2)); break;
    case 'puffer': add(drum(r * 0.72, r * 0.72, h, P.ribK), drum(r, r, 0.06, P.dark, H - 0.03), drum(r, r, 0.06, P.dark, -H + 0.03)); around(10, (a, i) => add(ball(h * 0.42, i % 2 ? P.foil : P.silver, Math.sin(a) * r * 0.86, 0, Math.cos(a) * r * 0.86))); around(10, a => add(rod([Math.sin(a) * r * 0.97, -H, Math.cos(a) * r * 0.97], [Math.sin(a) * r * 0.97, H, Math.cos(a) * r * 0.97], 0.03, P.steel)), PI / 10); break;
    case 'mast': frame(add, r, h, P.steel); break;
    case 'wren': add(drum(r * 0.62, r * 1.05, h * 0.16, P.foil, H - h * 0.08, { seg: 32 })); engine(add, 0, 0, H - h * 0.14, r * 0.8, h * 0.86, { vac: true }); break;
    case 'finch': add(drum(r * 0.5, r * 0.98, h * 0.1, P.dark, H - h * 0.05)); around(4, a => add(ball(r * 0.17, P.foil, Math.sin(a) * r * 0.62, H - h * 0.16, Math.cos(a) * r * 0.62)), 0.4); engine(add, 0, 0, H - h * 0.08, r * 0.95, h * 0.92, { vac: true }); break;
    case 'auk': add(drum(r * 0.6, r, h * 0.1, P.ribK, H - h * 0.05)); engine(add, 0, 0, H - h * 0.08, r, h * 0.92, { vac: true }); break;
    case 'swift': add(drum(r * 0.7, r, h * 0.12, P.ribK, H - h * 0.06)); engine(add, 0, 0, H - h * 0.1, r * 0.78, h * 0.9); break;
    case 'petrel': add(drum(r, r, h * 0.05, P.steel, H - h * 0.025), rev([[0, -h * 0.1], [r * 0.4, -h * 0.1, 0.7], [r * 0.52, -h * 0.05], [r * 0.52, h * 0.34], [r * 0.4, h * 0.4], [0, h * 0.4]], P.white), rev([[r * 0.53, h * 0.24], [r * 0.53, h * 0.29]], P.red)); for (const y of [0, 0.13, 0.36]) add(hoop(r * 0.53, 0.035, P.steel, h * (y - 0.03))); around(6, a => add(rod([Math.sin(a) * r * 0.92, H - 0.25, Math.cos(a) * r * 0.92], [Math.sin(a) * r * 0.52, -h * 0.03, Math.cos(a) * r * 0.52], 0.04, P.steel), rod([Math.sin(a + 0.3) * r * 0.58, -h * 0.05, Math.cos(a + 0.3) * r * 0.58], [Math.sin(a + 0.3) * r * 0.58, h * 0.36, Math.cos(a + 0.3) * r * 0.58], 0.05, P.dark))); engine(add, 0, 0, -h * 0.08, r * 0.66, h * 0.42, { vac: true }); break;
    case 'heron': add(rev([[r * 0.93, -H * 0.12, 0.45], [r, 0, 0.6], [r, H * 0.5], [r, H, 0.72], [0, H]], P.ribK), rev([[0, -H * 0.02], [r * 0.93, -H * 0.12, 0.5]].reverse(), P.dark)); flange(add, r, H - 0.05); flange(add, r, H * 0.05); cluster(add, 8, r * 0.7, r * 0.25, 0.05, H + 0.05); engine(add, 0, 0, 0.05, r * 0.25, H + 0.05); break;
    case 'osprey': add(rev([[r * 0.88, H * 0.45, 0.5], [r, H * 0.6, 0.7], [r, H, 0.72], [0, H]], P.ribK), rev([[0, H * 0.5], [r * 0.88, H * 0.45, 0.5]].reverse(), P.dark)); flange(add, r, H - 0.06); cluster(add, 6, r * 0.63, r * 0.31, H * 0.52, H * 1.52, { vac: true }); break;
    case 'gannet': add(rev([[r * 0.97, -H * 0.05, 0.4], [r, 0.1, 0.6], [r, H * 0.5], [r, H, 0.72], [0, H]], P.ribK), rev([[0, 0], [r * 0.97, -H * 0.05, 0.5]].reverse(), P.dark), rev([[r + 0.02, H * 0.55], [r + 0.02, H * 0.75]], P.steel)); flange(add, r, H - 0.06); flange(add, r, 0.12); cluster(add, 18, r * 0.84, 0.6, 0.05, H + 0.05, { few: 1 }); cluster(add, 9, r * 0.45, 0.6, 0.05, H + 0.05, { few: 1 }); engine(add, 0, 0, 0.05, 0.6, H + 0.05, { few: 1 }); break;
    case 'cockpit': {
      const q = [], at = u => r * (1 - 0.97 * u ** 2.3); for (let i = 0; i <= 22; i++) { const u = i / 22; q.push([at(u), -H + 0.9 + (h - 0.9) * u, 1]); }
      add(rev([[0, -H], [r, -H, 0.7], ...q.slice(0, 19)], P.white), rev([...q.slice(18), [0.001, H]], P.black), rod([0, H - 0.05, 0], [0, H + 0.9, 0], 0.025, P.steel), rev([[r + 0.012, -H + 0.12], [r + 0.012, -H + 0.5]], P.blue), rev([[r + 0.012, -H + 0.55], [r + 0.01, -H + 0.72]], P.red)); flange(add, r, -H + 0.04);
      const hood = (m, k) => { const g = new T.Mesh(new T.SphereGeometry(1, 28, 18), m); g.scale.set(0.74 * k, 1.75 * k, 0.8 * k); g.position.set(0, -0.35, 1.12); return g; }; add(hood(P.glass, 1)); for (const [y, w] of [[-1.05, 0.045], [-0.1, 0.045], [0.62, 0.045]]) { const u = Math.sqrt(1 - ((y + 0.35) / 1.75) ** 2), o = new T.Mesh(new T.TorusGeometry(1, w, 6, 30), P.white); o.scale.set(0.755 * u, 0.815 * u, 1); o.rotation.x = PI / 2; o.position.set(0, y, 1.12); add(o); }
      for (const k of [-1, 1]) add(on(box(0.5, 0.34, 0.03, P.black), at(0.3) + 0.0, k * PI / 2, -0.1), on(box(0.16, 0.5, 0.06, P.dark), r, k * 1.9, -H + 1.4)); break;
    }
    case 'kite': {
      add(drum(r, r, h * 0.62, P.white, H - h * 0.31), rev([[r + 0.012, H - 0.9], [r + 0.012, H - 0.55]], P.red), rev([[r * 0.66, -H, 0.6], [r * 0.93, -H + h * 0.34], [r, H - h * 0.62]], P.dark), rev([[r * 0.88, -H + h * 0.32], [r * 0.62, -H]], P.soot), rev([[0, -H + h * 0.36], [r * 0.9, -H + h * 0.36]].reverse(), P.pit)); flange(add, r, H - 0.04); flange(add, r, H - h * 0.61);
      around(16, a => { const y0 = -H + h * 0.34, m = rod([Math.sin(a) * r * 0.95, y0, Math.cos(a) * r * 0.95], [Math.sin(a) * r * 0.67, -H, Math.cos(a) * r * 0.67], 0.03, P.steel); add(m); }); around(6, a => add(patch(r + 0.014, -0.1, r + 0.014, 0.75, a, 0.5, P.dark)), 0.4);
      for (const k of [-1, 1]) add(box(0.95, 3.1, 1.7, P.white, k * (r + 0.3), H - 0.4, -0.1), box(0.8, 0.06, 1.5, P.pit, k * (r + 0.32), H + 1.17, -0.1), box(1.0, 0.1, 1.76, P.red, k * (r + 0.3), H + 1.08, -0.1), box(0.8, 1.3, 1.4, P.ribK, k * (r + 0.18), H - 2.4, -0.1)); break;
    }
    case 'kettle': {
      const b = -H + h * 0.1, t = H - h * 0.13, q = []; for (let i = 0; i <= 10; i++) q.push([r * Math.max(0.12, 1 - (i / 10) ** 1.9 * 0.9), t + (H - t) * i / 10]);
      add(rev([[0, b], [r, b, 0.6], [r, b + 0.6], [r, t - 0.4], [r, t, 0.75]], P.white), rev([...q, [0, H]], P.red)); for (let i = 0; i <= 5; i++) { const y = b + (t - b) * i / 5; add(rev([[r + 0.004, y - 0.16], [r + 0.03, y - 0.1], [r + 0.03, y + 0.1], [r + 0.004, y + 0.16]], P.dark)); }
      add(rev([[r * 1.24, b - h * 0.045, 0.45], [r * 1.1, b, 0.7], [r + 0.02, b + 0.7]], P.black), rev([[r * 1.24, b - h * 0.045, 0.5], [0, b - 0.1]], P.pit), box(0.16, (t - b) * 0.96, 0.22, P.rib, 0, (b + t) / 2, r + 0.03), patch(r + 0.012, 1, r + 0.012, 1.7, 0, TAU, P.air, [5, 1])); engine(add, 0, 0, b + 0.3, r * 0.78, b + 0.3 + H, { few: 1 }); break;
    }
    case 'teacup': case 'flask': {
      const solid = id === 'teacup', b = -H + (solid ? h * 0.1 : r), t = H - (solid ? h * 0.16 : r), q = []; for (let i = 0; i <= 10; i++) q.push([r * (solid ? Math.max(0.1, 1 - (i / 10) ** 1.9 * 0.9) : Math.sqrt(Math.max(0, 1 - (i / 10) ** 2))), t + (H - t) * i / 10]);
      add(rev([...(solid ? [[0, b], [r, b, 0.6]] : q.map(([x, y]) => [x, -y]).reverse()), [r, b + 0.4], [r, t - 0.3], [r, t, 0.75]], P.white), rev([...q, [0, H]], solid ? P.red : P.white)); for (const y of solid ? [0.25, 0.5, 0.75] : [0, 0.5, 1]) flange(add, r, b + (t - b) * y);
      if (solid) { add(rev([[r * 1.2, b - h * 0.04, 0.45], [r * 1.08, b, 0.7], [r + 0.02, b + 0.4]], P.black), rev([[r * 1.2, b - h * 0.04, 0.5], [0, b - 0.1]], P.pit), patch(r + 0.012, 0.6, r + 0.012, 1.1, 0, TAU, P.air, [4, 1])); engine(add, 0, 0, b + 0.2, r * 0.74, b + 0.2 + H, { few: 1 }); }
      else add(rod([r + 0.08, b, 0], [r + 0.08, t, 0], 0.07, P.steel), rev([[r + 0.012, t - 1.2], [r + 0.012, t - 0.8]], P.blue), patch(r + 0.012, b + 0.5, r + 0.012, b + 1, 0, TAU, P.air, [5, 1])); break;
    }
    case 'samovar': {
      const b = -H + h * 0.1, t = H - h * 0.15, q = []; for (let i = 0; i <= 12; i++) q.push([r * Math.max(0.05, 1 - (i / 12) ** 2.1 * 0.95), t + (H - t) * i / 12]);
      add(rev([[0, b], [r, b, 0.6], [r, b + 0.5], [r, t - 0.4], [r, t, 0.75]], P.white), rev([...q, [0, H]], P.white), rev([[r + 0.012, b + 0.05], [r + 0.012, b + 1.5]], P.ribK), rev([[r + 0.012, 1.2], [r + 0.012, 2.4]], P.ribK), rev([[r + 0.012, t - 0.9], [r + 0.012, t - 0.3]], P.blue)); for (const y of [b + 1.5, 1.2, 2.4, t]) flange(add, r, y);
      add(box(0.16, (t - b) * 0.96, 0.22, P.rib, 0, (b + t) / 2, r + 0.03), rod([0.35, b, r], [0.35, t, r], 0.05, P.steel), rev([[r * 0.96, b - 0.35, 0.4], [r, b, 0.6]], P.dark), rev([[r * 0.96, b - 0.35, 0.5], [0, b - 0.3]], P.pit)); engine(add, 0, 0, b + 0.1, r * 0.72, b + 0.1 + H); break;
    }
    default: {
      const c = p.colour ? tint(p.colour) : P.white;
      if (p.look === 'nose') { const q = []; for (let i = 0; i <= 18; i++) { const u = i / 18; q.push([r * Math.pow(Math.sin((1 - u) * PI / 2), 0.8), -H + u * h, i ? 1 : 0.72]); } add(rev([[0, -H], ...q], c)); flange(add, r, -H + 0.04); break; }
      if (p.look === 'frame') { frame(add, r, h, c); break; }
      if (p.look === 'engine') {
        const n = p.n, vac = p.sl < 200, o = { vac, few: n > 9 }; add(drum(n > 1 ? r * 0.94 : r * 0.7, r, h * 0.16, c, H - h * 0.08)); flange(add, r, H - 0.05); if (n === 1) engine(add, 0, 0, H - h * 0.12, r * 0.92, h * 0.88, o);
        else { const f = q => Math.round((n - 1) * q), rings = n <= 7 ? [[n > 4 ? n - 1 : n, n > 4]] : n <= 19 ? [[f(0.67)], [n - 1 - f(0.67), true]] : [[f(0.6)], [f(0.3)], [n - 1 - f(0.6) - f(0.3), true]], b = r * Math.min(0.46, 0.95 / Math.sqrt(n)); rings.forEach(([k, mid], i) => { cluster(add, k, (r - b * 1.05) * (1 - i / rings.length * 0.95), b, H - h * 0.12, h * 0.88, o); if (mid) engine(add, 0, 0, H - h * 0.12, b, h * 0.88, o); }); } break;
      }
      // tanks: smooth painted barrels, ribbed ends, a cable tray and a feed line down the side
      const e = Math.min(1.1, h * 0.16) * (r > 3 ? 1.5 : 1), up = H - e, dn = -H + e, a = 1.15;
      add(drum(r, r, h, c)); if (h > 2.5) { add(rev([[r + 0.012, -H + 0.05, 0.7], [r + 0.012, -H + 0.35], [r + 0.012, dn]], p.colour ? P.ribK : P.rib), rev([[r + 0.012, up], [r + 0.012, H - 0.35], [r + 0.012, H - 0.05, 0.7]], p.colour ? P.ribK : P.rib)); flange(add, r, dn); flange(add, r, up); } flange(add, r, -H + 0.04); flange(add, r, H - 0.04);
      add(on(box(0.26, h, 0.13, P.rib), r + 0.05, a, 0), rod([Math.sin(a + 0.3 / r) * (r + 0.09), -H, Math.cos(a + 0.3 / r) * (r + 0.09)], [Math.sin(a + 0.3 / r) * (r + 0.09), H, Math.cos(a + 0.3 / r) * (r + 0.09)], 0.06 + r * 0.008, P.steel, 10)); for (let y = -H + 0.6; y < H; y += 1.6) add(on(box(0.62, 0.07, 0.17, P.dark), r + 0.05, a + 0.15 / r, y));
      if (h > 8) { const w = r * 0.62, l = Math.min(w * 8, h * (h > 12 ? 0.55 : 0.46)), y = h > 12 ? h * 0.06 : -h * 0.05; if (!plain) for (const q of [0.3, 0.3 + PI]) add(patch(r + 0.016, y - l / 2, r + 0.016, y + l / 2, q, l / 8 / r, P.name)); add(patch(r + 0.014, up - r * 0.32, r + 0.014, up - r * 0.06, 0, TAU, P.air, [Math.round(r * 3.2), 1])); }
      if (h > 15 && !plain) { const l = r * 1.1; for (const [q, y] of [[0, dn + l * 0.5], [PI, dn + l * 0.5], [PI / 2, dn + l * 1.5], [-PI / 2, dn + l * 1.5]]) add(rev([[r + 0.013, y - l / 2], [r + 0.013, y + l / 2]], P.black, { from: q - PI / 4 + 0.75, arc: PI / 2, seg: 12 })); }
    }
  }
}
const partMesh = (id, plain) => { const p = PARTS[id]; return build(id + (plain ? '-' : '') + (p.custom ? JSON.stringify(p.custom) : ''), add => raw(id, p, add, plain)); };

// a wing: root and tip are [front, back] along the ship, thickest a third of the way back
function panel(add, x0, x1, root, tip, t0, t1, m) {
  const cut = (x, [a, b], t) => [[x, a, 0], [x, a + (b - a) * 0.12, t * 0.62], [x, a + (b - a) * 0.36, t], [x, a + (b - a) * 0.7, t * 0.62], [x, b, 0.012]], A = cut(x0, root, t0), B = cut(x1, tip, t1), pos = [], uv = [], quad = (p, q, u, v, up) => { for (const k of up ? [p, u, q, q, u, v] : [p, q, u, q, v, u]) { pos.push(k[0], k[1], up ? k[2] : -k[2]); uv.push(k[0] / 3.6, k[1] / 3.6); } };
  for (const up of [true, false]) for (let i = 0; i < 4; i++) quad(A[i], B[i], A[i + 1], B[i + 1], up); for (const [S, f] of [[A, 0], [B, 1]]) for (let i = 0; i < 4; i++) { const a = S[i], b = S[i + 1], c = [a[0], a[1], -a[2]], d = [b[0], b[1], -b[2]]; for (const k of f ? [a, b, c, b, d, c] : [a, c, b, b, c, d]) { pos.push(...k); uv.push(k[1] / 3.6, k[2] / 3.6); } }
  for (let i = 0; i < pos.length; i += 9) { const a = new V3(...pos.slice(i, i + 3)), b = new V3(...pos.slice(i + 3, i + 6)), c = new V3(...pos.slice(i + 6, i + 9)), n = b.clone().sub(a).cross(c.clone().sub(a)), want = i / 9 < 8 ? 1 : i / 9 < 16 ? -1 : 0, side = want ? n.z * want : n.x * (a.x > (x0 + x1) / 2 ? 1 : -1); if (side < 0) for (let k = 0; k < 3; k++) { [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k], pos[i + 3 + k]]; } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); add(new T.Mesh(g, m));
}
const wingOf = (add, r, span, root, tip, t, tail) => {
  const at = u => [root[0] + (tip[0] - root[0]) * u, root[1] + (tip[1] - root[1]) * u], x = u => r - 0.15 + (span + 0.15) * u, k = u => t * (1 - 0.72 * u); let a = 0; for (const [u, m] of [[0.7, P.white], [0.78, P.blue], [0.86, P.white], [1, P.red]]) { panel(add, x(a), x(u), at(a), at(u), k(a), k(u), m); a = u; }
  const hinge = (u, f) => { const [p, q] = at(u); return [x(u), p + (q - p) * f, 0]; }; for (const z of [-1, 1]) { const f = 0.76, A = hinge(tail ? 0.08 : 0.1, f), B = hinge(0.95, f); A[2] = z * k(0.1) * 0.52; B[2] = z * k(0.95) * 0.52; add(rod(A, B, 0.022, P.dark, 6)); if (!tail) { const C = hinge(0.55, f), D = hinge(0.55, 1); C[2] = z * k(0.55) * 0.52; add(rod(C, D, 0.022, P.dark, 6)); } }
};
function sideMesh(slot, r, o = [-1.4, 4]) {
  if (slot === 'gear') { if (!r) { r = 1; o = [-1, 1.4]; }                // two main wheels and one under the nose; each leg folds back into the belly
    const g = new T.Group(), D = r + 1.75; for (const [x, y, w] of [[2.3, o[0], 0.5], [-2.3, o[0], 0.5], [0, o[1], 0.36]]) { const l = build('strut' + [r, w, x].join(), add => { const z = r * (x ? 0.55 : 0.8); const q = D - z - w, tyre = k => { const t = new T.Mesh(new T.TorusGeometry(w * 0.68, w * 0.32, 12, 26), P.black), h = drum(w * 0.5, w * 0.5, w * 0.5, P.silver, 0, { seg: 18 }); t.rotation.y = PI / 2; h.rotation.z = PI / 2; for (const m of [t, h]) { m.position.set(k, 0, -q); add(m); } }; for (const k of x ? [-0.3, 0.3] : [-0.18, 0.18]) tyre(k); add(rod([0, 0, 0.4], [0, 0, -q * 0.62], 0.13, P.white, 14), rod([0, 0, -q * 0.55], [0, 0, -q], 0.075, P.steel, 12), rod([0, 0.75, 0.1], [0, 0, -q * 0.5], 0.05, P.dark, 8), rod([-0.36, 0, -q], [0.36, 0, -q], 0.06, P.steel, 10), box(0.05, 0.9, 0.7, P.white, x ? Math.sign(x) * 0.24 : 0.2, 0.1, -q * 0.25)); }); l.position.set(x * Math.min(1, r / 1.85), y, -r * (x ? 0.55 : 0.8)); l.userData.strut = true; g.add(l); } return g;
  }
  if (slot === 'kettles') { const B = PARTS[o] || PARTS.kettle, e = B.r, k = partMesh(B.id), f = B.h / 26, g = build('struts' + r + B.id, add => { for (const [y, n] of [[8 * f, 1], [-9 * f, 2]]) for (const z of n === 1 ? [0] : [-0.55, 0.55]) add(rod([r - 0.05, y, z], [r + 0.35, y + (n > 1 ? 0.3 : 0), z * 0.5], 0.09, P.steel), box(0.12, 0.5, 0.4, P.dark, r + 0.02, y, z)); }); k.position.x = r + e + 0.3; g.add(k); return g; }
  if (slot === 'sails') {                // a hinge on the hull and a wing that slides out; the view sets how far
    const g = build('sailbase' + r, add => add(box(0.24, 1.9, 0.34, P.dark, r + 0.08, 0, 0), rod([r + 0.1, 0, 0], [r + 0.5, 0, 0], 0.08, P.steel)));
    const w = build('sailwing', add => { for (let i = 0; i < 4; i++) { const x = 0.95 + i * 1.62; add(box(1.52, 1.86, 0.05, P.cells, x, 0, 0)); for (const y of [-0.95, 0.95]) add(box(1.56, 0.05, 0.08, P.silver, x, y, 0)); add(box(0.05, 1.9, 0.09, P.steel, x - 0.79, 0, 0)); } add(rod([0, 0, -0.06], [6.6, 0, -0.06], 0.035, P.steel)); });
    w.position.x = r + 0.22; w.userData.wing = true; w.scale.x = r ? 0.05 : 1; g.add(w); return g;
  }
  if (slot === 'wheels') {
    const g = build('axle' + r, add => add(box(0.2, 0.5, 0.5, P.steel, r + 0.02, -0.9, 0), rod([r, -0.8, 0], [r + 1.05, -1.75, 0], 0.1, P.white, 12), rod([r, -1.25, 0], [r + 1.05, -1.75, 0], 0.07, P.dark, 10), drum(0.16, 0.16, 0.3, P.steel, -1.75, { seg: 16 }).translateX(r + 1.05)));
    const hub = new T.Group(), w = build('wheel', add => { const tyre = new T.Mesh(new T.TorusGeometry(0.46, 0.2, 14, 32), P.black), q = []; tyre.scale.z = 1.5; add(tyre); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, b = box(0.1, 0.09, 0.56, P.dark, Math.cos(a) * 0.65, Math.sin(a) * 0.65, 0); b.rotation.z = a; q.push(b); } add(...q); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; add(rod([0, 0, 0], [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0], 0.05, P.silver, 8)); } const c = drum(0.14, 0.14, 0.5, P.red, 0, { seg: 16 }); c.rotation.x = PI / 2; add(c); });
    hub.position.set(r + 1.05, -1.75, 0); hub.userData.hub = true; w.userData.wheel = true; hub.add(w); g.add(hub); return g;
  }
  return build(slot + r, add => {
    if (slot === 'wings') { wingOf(add, r, 8.2, [3.4, -2.6], [-1.4, -3.6], 0.3); add(rod([r + 8.15, -1.5, 0], [r + 8.15, -3.4, 0], 0.05, P.steel, 8)); }
    if (slot === 'delta') { wingOf(add, r, 9.4, [7.6, -5.6], [-3.9, -5.9], 0.36); }
    if (slot === 'tail') { const up = new T.Group(); wingOf(m => up.add(m), r, 4.3, [2.2, -1.9], [-1.1, -2.9], 0.17, true); up.rotation.y = -PI / 2; add(up); for (const k of [0, PI]) { const g = new T.Group(); wingOf(m => g.add(m), r, 3.4, [1.3, -1.7], [-0.9, -2.3], 0.14, true); g.rotation.y = k; add(g); } }
    if (slot === 'rtg') { add(rod([r - 0.05, 0.35, 0], [r + 0.42, 0.35, 0], 0.05, P.steel), rod([r - 0.05, -0.35, 0], [r + 0.42, -0.35, 0], 0.05, P.steel), drum(0.2, 0.2, 1.2, P.dark, 0, { seg: 20 }).translateX(r + 0.45), hoop(0.2, 0.03, P.red, 0.5).translateX(r + 0.45)); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, f = box(0.24, 1.05, 0.03, P.black, r + 0.45 + Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28); f.rotation.y = -a; add(f); } }
    if (slot === 'whip') { add(box(0.16, 0.3, 0.3, P.foil, r + 0.05, 0, 0), rod([r + 0.1, 0, 0], [r + 0.34, 0.3, 0], 0.035, P.steel), rod([r + 0.34, 0.3, 0], [r + 0.34, 2.7, 0], 0.022, P.silver)); for (const y of [0.9, 1.4, 1.9, 2.4]) add(rod([r + 0.34, y, -0.32 + y * 0.08], [r + 0.34, y, 0.32 - y * 0.08], 0.014, P.silver)); }
    if (slot === 'dish') { const X = r + 0.75, bowl = rev([[0.03, 0], [0.35, 0.03], [0.7, 0.13], [1.02, 0.31], [1.05, 0.31], [0.72, 0.09], [0.35, -0.02], [0.03, -0.05]], P.white, { seg: 36 }), tip = new T.Group(); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; tip.add(rod([Math.cos(a) * 0.9, 0.24, Math.sin(a) * 0.9], [0, 0.95, 0], 0.02, P.steel, 8)); } tip.add(bowl, drum(0.11, 0.06, 0.18, P.dark, 0.95, { seg: 14 }), drum(0.16, 0.16, 0.2, P.foil, -0.12, { seg: 16 })); tip.position.set(X, 0.4, 0); tip.rotation.z = -0.95; add(tip, rod([r - 0.05, 0, 0], [X - 0.1, 0.35, 0], 0.07, P.steel), box(0.14, 0.4, 0.4, P.dark, r + 0.02, 0, 0)); }
    if (slot === 'packs') { const q = new T.Mesh(new T.CapsuleGeometry(0.34, 0.95, 6, 20), P.white); q.position.set(r + 0.14, 0, 0); q.scale.z = 1.2; add(q, rev([[0.35, -0.2], [0.35, 0.2]], P.red, { seg: 20 }).translateX(r + 0.14)); for (const y of [-0.42, 0.42]) add(box(0.4, 0.07, 0.86, P.steel, r + 0.12, y, 0)); }
    if (slot === 'fins') {                // thin wedge section: thick at the root, sharp at both edges
      const y = [2.2, -0.75, -2.7, -1.9], x = [r - 0.06, r + 2.6, r + 2.6, r - 0.06], pos = [], put = (a, b, c) => pos.push(...a, ...b, ...c);
      for (const s of [-1, 1]) { const A = [x[0], y[0], 0], B = [x[1], y[1], 0], C = [x[2], y[2], 0], D = [x[3], y[3], 0], M = [x[0], 0.1, s * 0.13], N = [x[1], -1.7, s * 0.045]; for (const t of [[A, M, N], [A, N, B], [M, D, C], [M, C, N], [N, C, B]]) s > 0 ? put(...t) : put(t[0], t[2], t[1]); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(pos.flatMap((v, i) => i % 3 === 2 ? [] : [v / 3.4]), 2)); g.computeVertexNormals(); add(new T.Mesh(g, P.black), rod([x[0] + 0.03, y[0] - 0.02, 0], [x[1], y[1], 0], 0.035, P.steel), box(0.12, 3.6, 0.42, P.dark, r - 0.02, 0, 0), rod([x[1], y[1], 0], [x[2], y[2], 0], 0.03, P.red));
    }
    if (slot === 'legs') { const F = [r + 1.75, -2.3, 0]; for (const z of [-0.5, 0.5]) add(rod([r - 0.05, -1.15, z], F, 0.065, P.dark, 10), box(0.16, 0.26, 0.2, P.steel, r, -1.15, z)); add(rod([r - 0.02, 0.95, 0], [r + 0.95, -0.85, 0], 0.13, P.white, 14), rod([r + 0.9, -0.75, 0], F, 0.085, P.steel, 14), box(0.2, 0.34, 0.3, P.dark, r + 0.02, 0.95, 0), rev([[0, -2.42], [0.42, -2.42, 0.7], [0.5, -2.34], [0.16, -2.22], [0, -2.2]], P.silver, { seg: 24 }).translateX(r + 1.75)); }
  });
}
// secs → group whose y axis is the design's own height scale
function shipMesh(secs) {
  const G = new T.Group(), all = []; secs.forEach(s => s.items.forEach(i => all.push({ ...i, s }))); all.sort((a, b) => a.y - b.y);
  const collar = (g, a, b, h, y, m) => { const q = show(weld(new T.Group().add(drum(a, b, h, m, y), hoop(a + 0.012, 0.045, P.steel, y - h / 2 + 0.05), hoop(b + 0.012, 0.045, P.steel, y + h / 2 - 0.05)))); g.add(q); };
  const named = new Set();              // only the lowest tall tank of each stage carries the name and the black squares
  all.forEach((it, k) => {
    const p = PARTS[it.id], tall = p.kind === 'tank' && p.h > 8, g = partMesh(it.id, tall && named.has(it.s)), up = all[k + 1]; if (tall) named.add(it.s); g.position.y = it.y; g.userData.idx = it.idx; G.add(g); if (it.flip) g.rotation.z = PI; const T0 = it.t || {}, off = k => +T0.y?.[k] || 0, spin = k => (+T0.a?.[k] || 0) * PI / 180;
    if (up && !it.flip && !up.flip) { const a = it.r, b = ['pod', 'chute', 'port', 'coach', 'mast'].includes(it.id) || p.look === 'nose' || p.look === 'frame' ? a : up.r; if (p.kind !== 'engine' && a - b > 0.3) { const t = (a - b) * 1.7; collar(g, a, b * 1.01, t, it.h / 2 + t / 2, P.rib); } if (b > a + 0.3 && b - a < 1.2) collar(g, a, b, it.h * 0.5, it.h * 0.25, P.rib); }
    if (p.kind === 'engine' && k > 0 && !it.flip) { const top = up ? Math.min(up.r, Math.max(1.85, it.r)) : it.r; collar(g, Math.max(all[k - 1].r, it.r) + 0.03, Math.max(top, it.r) + 0.03, it.h * 1.02, 0, P.ribK); }   // interstage
    const lift = { fins: -it.h / 2 + 2.6, legs: 0, packs: it.h * 0.1, kettles: it.s.ky - it.y, sails: it.h * 0.12, rtg: -it.h * 0.05, whip: it.h * 0.2, dish: it.h * 0.22, wings: 0, delta: -it.h * 0.05, tail: -it.h / 2 + 2.1, gear: 0 }, turn = { rtg: 2.5, whip: -0.95, dish: 0.8 };
    for (const slot of ['fins', 'legs', 'packs', 'kettles', 'sails', 'rtg', 'whip', 'dish', 'wheels', 'wings', 'delta', 'tail', 'gear']) {
      const n = it.side[slot]; if (!n || (slot === 'kettles' && it.s.kgone)) continue;
      for (let q = 0; q < n; q++) { const m = sideMesh(slot, it.id === 'pod' ? 1.36 : it.r, slot === 'kettles' ? Sim.KB(it.s).id : slot === 'gear' ? [Sim.comOf(secs) - 1.5 - it.y, Sim.topOf(secs) - 3.4 - it.y] : undefined); m.position.y = slot === 'legs' || slot === 'wheels' ? it.flip ? -it.h / 2 + 1.5 : Math.min(0, it.s.y0 - it.y + 1.5) : lift[slot] + (slot === 'kettles' ? 0 : off(slot)); m.rotation.y = q / n * TAU + spin(slot) + (slot === 'kettles' ? 0 : turn[slot] ? turn[slot] : slot === 'sails' ? it.side.kettles ? PI / 2 : 0 : slot === 'legs' || slot === 'wheels' ? PI / 4 : n === 4 && it.side.kettles ? PI / 4 : 0); if (slot === 'wheels') m.children.find(q => q.userData.hub).rotation.y = -m.rotation.y; g.add(m); }
    }
    if (T0.c) coat(g, T0.c, p.colour && tint(p.colour));
  });
  return G;
}
// ---------- What the metal reflects: a daytime sky over fields, or black space over a bright planet ----------
const skyMap = (stops, sun) => { const t = tex(sheet(512, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); stops.forEach(([k, c]) => q.addColorStop(k, c)); g.fillStyle = q; g.fillRect(0, 0, w, h); const s = g.createRadialGradient(330, 70, 2, 330, 70, sun); s.addColorStop(0, '#fff'); s.addColorStop(0.25, 'rgba(255,250,235,.9)'); s.addColorStop(1, 'rgba(255,240,215,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h); }), true); t.mapping = T.EquirectangularReflectionMapping; return t; };
function skies(r) { const g = new T.PMREMGenerator(r), o = { air: g.fromEquirectangular(skyMap([[0, '#4a76b4'], [0.42, '#a9c3de'], [0.495, '#eef2f4'], [0.51, '#8d8b74'], [0.7, '#6f6d60'], [1, '#5b5850']], 70)).texture, space: g.fromEquirectangular(skyMap([[0, '#040508'], [0.5, '#07090f'], [0.56, '#7fa2cc'], [0.75, '#54769f'], [1, '#3c5a80']], 40)).texture }; g.dispose(); return o; }
const light = (env, k) => { lit = [env, k]; for (const m of all) { if (!m.envMap !== !env) m.needsUpdate = true; m.envMap = env; m.envMapIntensity = k; } };
window.Ship = { weld: g => show(weld(g)), partMesh, sideMesh, shipMesh, skies, light, lit: () => lit, glow: k => { P.soot.emissiveIntensity = k; } };
})();
