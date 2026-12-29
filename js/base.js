// The space center: eight buildings and a runway that change as you upgrade them, streets, a crawler road and traffic.
// Local axes: x east (toward the sea), y up, z toward the viewer. The launch pad is at 0, 0.
(function () {
'use strict';
const T = THREE, PI = Math.PI, V3 = T.Vector3;
const sheet = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; return t; };
const mat = (c, r = 0.85, m = 0.02, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
let M = null;
const mats = () => M ||= {
  wall: mat('#e9e6df'), sand: mat('#cbb48e'), roof: mat('#8f9498', 0.9), red: mat('#c23a42', 0.75), blue: mat('#2f59b8', 0.7), dark: mat('#3a3f45', 0.8), steel: mat('#8d959c', 0.55, 0.4), glass: mat('#2b4a66', 0.12, 0.45), clear: mat('#a8d4dc', 0.1, 0.2),
  lamp: mat('#fff3c8', 0.5, 0, { emissive: '#ffd98a', emissiveIntensity: 1.6 }), asphalt: mat('#54565a', 0.97), gravel: mat('#b3a487', 1), slab: mat('#aaa79f', 0.96), lawn: mat('#6b8f45', 1), water: mat('#3f9cc4', 0.08, 0.1), leaf: mat('#3f6b37', 1), trunk: mat('#6b5440', 1), line: mat('#e8e2c8', 0.9), tin: mat('#ffffff', 0.7, 0.15, { map: sheet(64, 16, (g, w, h) => { g.fillStyle = '#b9bfc2'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = '#9ba2a6'; g.fillRect(x, 0, 2, h); g.fillStyle = '#d2d7d9'; g.fillRect(x + 4, 0, 2, h); } }) }),
  office: mat('#ffffff', 0.55, 0.05, { map: sheet(128, 128, (g, w, h) => { g.fillStyle = '#e9e6df'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2; i++) { g.fillStyle = '#2b4a66'; g.fillRect(8 + i * 64, 34, 48, 58); g.fillStyle = '#41688a'; g.fillRect(8 + i * 64, 34, 48, 16); g.fillStyle = '#cfccc4'; g.fillRect(30 + i * 64, 34, 4, 58); } g.fillStyle = '#d5d1c7'; g.fillRect(0, 122, w, 6); }) }),
  panel: mat('#ffffff', 0.8, 0.05, { map: sheet(128, 128, (g, w, h) => { g.fillStyle = '#e8e6e1'; g.fillRect(0, 0, w, h); g.fillStyle = '#d4d2cc'; for (let i = 0; i < 4; i++) { g.fillRect(i * 32, 0, 2, h); g.fillRect(0, i * 32, w, 1.5); } }) }),
  mail: mat('#ffffff', 0.7, 0, { map: sheet(128, 32, (g, w, h) => { g.fillStyle = '#f3f0e8'; g.fillRect(0, 0, w, h); [['#c23a42', 0], ['#2f59b8', 64]].forEach(([c, o]) => { g.fillStyle = c; g.beginPath(); g.moveTo(o, 32); g.lineTo(o + 30, 32); g.lineTo(o + 46, 0); g.lineTo(o + 16, 0); g.fill(); }); }) })
};
const number = n => { const c = document.createElement('canvas'); c.width = 192; c.height = 320; const g = c.getContext('2d'); g.fillStyle = '#e8e2c8'; g.font = '700 200px "Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.setTransform(1, 0, 0, 1.45, 96, 165); g.fillText(n, 0, 0, 180); const t = new T.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; return mat('#ffffff', 0.9, 0, { map: t, transparent: true, depthWrite: false }); };
const at = (q, x, y, z) => (q.position.set(x, y, z), q);
// a box whose texture keeps its real size: one tile is t metres
const box = (w, h, d, m, x = 0, y = 0, z = 0, t = 8) => { const g = new T.BoxGeometry(w, h, d), u = g.attributes.uv; if (m.map) for (let i = 0; i < 24; i++) { const f = i >> 2; u.setXY(i, u.getX(i) * Math.max(1, Math.round((f < 2 ? d : w) / t)), u.getY(i) * Math.max(1, Math.round((f === 2 || f === 3 ? d : h) / (m === M.office ? 4 : t)))); } return at(new T.Mesh(g, m), x, y + h / 2, z); };   // y is the bottom
const tube = (r1, r2, h, m, x = 0, y = 0, z = 0, s = 28) => at(new T.Mesh(new T.CylinderGeometry(r1, r2, h, s), m), x, y + h / 2, z);
const dome = (r, m, x, y, z, k = 1) => { const q = at(new T.Mesh(new T.SphereGeometry(r, 28, 12, 0, PI * 2, 0, PI / 2), m), x, y, z); q.scale.y = k; return q; };
const gable = (w, h, d, m, x, y, z) => { const s = new T.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath(); const q = new T.Mesh(new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }), m); q.rotation.y = PI / 2; return at(q, x - w / 2, y, z); };
const arch = (w, r, d, m, x, y, z) => { const q = new T.Mesh(new T.CylinderGeometry(r, r, d, 28, 1, false, 0, PI), m); q.rotation.set(PI / 2, 0, PI / 2, 'YXZ'); q.rotation.set(0, 0, 0); const g = new T.Group(); q.rotation.z = PI / 2; q.scale.set(1, 1, w / r / 2); g.add(q); g.rotation.y = PI / 2; return at(g, x, y, z); };
const tree = (x, z, s = 1) => { const c = at(new T.Mesh(new T.IcosahedronGeometry(2.6 * s, 1), mats().leaf), x, 4.6 * s, z); c.scale.y = 1.25; return [tube(0.3, 0.4, 3 * s, M.trunk, x, 0, z, 6), c]; };
const block = (w, h, d, x, y, z, roof = M.roof) => [box(w, h, d, M.office, x, y, z), box(w + 0.8, 0.8, d + 0.8, roof, x, y + h, z)];
const pole = (x, z, h = 14) => [tube(0.12, 0.16, h, M.steel, x, 0, z, 8), box(3.6, 2.4, 0.08, M.flag ||= new T.MeshStandardMaterial({ roughness: 0.75, map: Flag.tex }), x + 1.9, h - 2.7, z, 4)];
const lot = (x, z, n) => { const o = [box(n * 3.4 + 2, 0.12, 13, M.asphalt, x, 0.02, z)]; for (let i = 0; i <= n; i++) o.push(box(0.14, 0.05, 5, M.line, x + (i - n / 2) * 3.4, 0.14, z - 3)); for (let i = 0; i < n; i++) if ((i * 7 + n) % 3) o.push(...car([M.red, M.blue, M.wall, M.dark][i % 4], x + (i - n / 2 + 0.5) * 3.4, z - 3, 0)); return o; };
function car(m, x, z, a) { const g = new T.Group(); g.add(box(1.8, 0.8, 4.2, m, 0, 0.35, 0), box(1.6, 0.6, 2.1, M.glass, 0, 1.15, -0.2), box(1.9, 0.5, 0.7, M.dark, 0, 0.1, 1.3), box(1.9, 0.5, 0.7, M.dark, 0, 0.1, -1.3)); g.position.set(x, 0.1, z); g.rotation.y = a; return [g]; }
function dish(r) {                      // stands on a hut; the head is turned by the caller
  const g = new T.Group(), head = new T.Group(), p = []; for (let i = 0; i <= 10; i++) { const u = i / 10; p.push(new T.Vector2(Math.max(0.01, u * r), u * u * r * 0.32)); } const side = M.wall.clone(); side.side = T.DoubleSide;
  const bowl = new T.Mesh(new T.LatheGeometry(p, 36), side); head.add(bowl, tube(r * 0.09, r * 0.13, r * 0.3, M.steel, 0, -r * 0.3, 0), tube(r * 0.05, r * 0.05, r * 0.12, M.red, 0, r * 0.72, 0, 10)); for (let i = 0; i < 3; i++) { const a = i * 2.094, q = tube(0.12, 0.12, r * 0.86, M.steel, 0, 0, 0, 6); const f = new V3(Math.cos(a) * r * 0.62, r * 0.13, Math.sin(a) * r * 0.62), e = new V3(0, r * 0.74, 0); q.position.copy(f).add(e).multiplyScalar(0.5); q.quaternion.setFromUnitVectors(new V3(0, 1, 0), e.clone().sub(f).normalize()); q.scale.y = f.distanceTo(e) / (r * 0.86); head.add(q); }
  head.position.y = r * 1.15; head.rotation.set(0.75, 0, 0); const spin = new T.Group(); spin.add(head); g.add(tube(r * 0.18, r * 0.34, r * 1.05, M.wall, 0, 0, 0), spin); return { g, spin };
}
const sign = (w, x, y, z) => box(w, w * 0.12, 0.3, M.mail, x, y, z, w * 0.24);

const BUILD = {
  yard: [() => [box(46, 34, 44, M.tin), gable(48, 9, 48, M.roof, 0, 34, 0), box(18, 28, 0.6, M.dark, 0, 0, 22.2), box(12, 10, 22, M.sand, -30, 0, 6), box(13, 0.8, 23, M.red, -30, 10, 6)],
    () => [box(58, 68, 54, M.panel), box(60, 2.5, 56, M.blue, 0, 68, 0), box(18, 58, 0.6, M.dark, 0, 0, 27.2), box(1, 58, 0.9, M.steel, 0, 0, 27.3), sign(40, 0, 60, 27.2), ...block(26, 24, 40, -43, 0, 2)],
    () => [box(78, 98, 66, M.panel), box(80, 3, 68, M.blue, 0, 98, 0), box(30, 7, 26, M.wall, -12, 101, -8), ...[-19, 19].flatMap(x => [box(15, 82, 0.6, M.dark, x, 0, 33.2), ...[1, 2, 3, 4, 5, 6].map(i => box(15, 0.4, 0.8, M.steel, x, i * 11.7, 33.3))]), sign(62, 0, 87, 33.2), ...block(34, 40, 48, -57, 0, 4), ...block(26, 22, 40, 53, 0, 6), sign(18, 53, 15, 26.2), tube(0.3, 0.6, 22, M.steel, -12, 108, -8, 8)]],
  hangar: [() => [box(30, 9, 24, M.tin), gable(31, 5, 26, M.red, 0, 9, 0), box(18, 7.5, 0.4, M.dark, 0, 0, 12.1), box(0.4, 7.5, 0.6, M.steel, 0, 0, 12.2)],
    () => [box(48, 7, 30, M.panel), arch(48, 24, 30, M.tin, 0, 7, 0), box(34, 13, 0.5, M.dark, 0, 0, 15.2), ...[-8.5, 0, 8.5].map(x => box(0.4, 13, 0.8, M.steel, x, 0, 15.3)), sign(24, 0, 14.5, 15.2), ...tower(48, 20)],
    () => [box(76, 20, 34, M.panel), arch(80, 24, 36, M.roof, 0, 19, 0), ...[-18.5, 18.5].flatMap(x => [box(33, 16, 0.6, M.dark, x, 0, 17.2), ...[-11, 0, 11].map(k => box(0.5, 16, 0.9, M.steel, x + k, 0, 17.3))]), box(78, 1.2, 1, M.blue, 0, 17, 17.6), sign(40, 0, 20.5, 17.4), ...block(18, 8, 22, -49, 0, 4), ...tower(62, 30)]],
  mission: [() => [...block(30, 6, 15, 0, 0, 0), tube(0.15, 0.3, 14, M.steel, 10, 6, -3, 8), box(4, 4, 0.5, M.blue, 0, 0, 7.6)],
    () => [...block(40, 12, 20, 0, 0, 0), ...block(18, 6, 14, -6, 12.8, 0, M.blue), tube(0.2, 0.4, 20, M.steel, 14, 12, -4, 8), box(9, 5, 3, M.glass, 0, 0, 10.5), sign(16, 0, 9.4, 10.3)],
    () => [...block(52, 16, 24, 0, 0, -2), tube(15, 15, 13, M.glass, 0, 0, 8, 40), tube(16, 16, 1.2, M.wall, 0, 13, 8, 40), tube(16, 16, 1, M.wall, 0, 6, 8, 40), ...block(26, 9, 16, 0, 16.8, -4, M.blue), tube(0.25, 0.6, 26, M.steel, 0, 26, -4, 8), tube(3, 3, 0.4, M.red, 0, 38, -4, 20), dome(4, M.wall, -19, 16.8, -2), dome(4, M.wall, 19, 16.8, -2), sign(20, 0, 14.6, 23.4)]],
  lab: [() => [box(26, 8, 15, M.tin), gable(27, 4, 17, M.red, 0, 8, 0), box(6, 6, 0.4, M.dark, 0, 0, 7.6), tube(4, 4, 5, M.wall, 21, 0, 0), dome(4, M.steel, 21, 5, 0)],
    () => [...block(36, 11, 18, -8, 0, 0), tube(8, 8, 9, M.wall, 24, 0, 0), dome(8, M.steel, 24, 9, 0), box(1.6, 8, 0.6, M.dark, 24, 9.5, 6.8), box(20, 5, 12, M.clear, -10, 0, 20), box(21, 0.5, 13, M.wall, -10, 5, 20)],
    () => [...block(44, 15, 20, -20, 0, -4), ...block(24, 24, 20, 14, 0, -6, M.blue), tube(12, 12, 13, M.wall, 46, 0, 0), dome(12, M.steel, 46, 13, 0), box(2.4, 12, 0.8, M.dark, 46, 13.4, 10.2), ...[-34, -14].flatMap(x => [arch(13, 6.5, 22, M.clear, x, 0, 19)]), tube(3.4, 3.4, 26, M.wall, -50, 0, -4), tube(3.6, 3.6, 1.6, M.red, -50, 21, -4), box(30, 0.2, 14, M.lawn, 14, 0, 18), sign(18, 14, 20, 4.3)]],
  ships: [() => [box(12, 5, 9, M.sand, -14, 0, 4), box(13, 0.6, 10, M.red, -14, 5, 4)], () => [...block(28, 7, 12, 0, 0, 20), sign(12, 0, 4.6, 26.2)], () => [...block(40, 10, 14, 0, 0, 30), ...block(12, 5, 10, 0, 10.8, 30, M.blue), sign(18, 0, 7.4, 37.2)]],
  crew: [() => [box(30, 6, 12, M.sand), gable(31, 4, 14, M.red, 0, 6, 0), box(3, 4, 0.4, M.blue, 0, 0, 6.1)],
    () => [...block(38, 11, 14, 0, 0, -4, M.red), box(20, 0.3, 9, M.slab, 0, 0, 13), box(16, 0.36, 6, M.water, 0, 0, 13)],
    () => [...block(50, 16, 14, 0, 0, -12, M.red), ...block(14, 12, 26, -26, 0, 6, M.red), ...block(14, 12, 26, 26, 0, 6, M.red), box(34, 0.3, 20, M.slab, 0, 0, 9), box(24, 0.36, 10, M.water, 0, 0, 9), sign(18, 0, 12.6, -4.8), box(4, 0.4, 1, M.blue, -14, 0.8, 9)]],
  office: [() => [box(26, 8, 16, M.sand), hip(30, 8, 20, 0, 8, 0), box(5, 5.5, 0.4, M.blue, 0, 0, 8.1), box(4, 3, 0.4, M.glass, -8, 2.5, 8.1), box(4, 3, 0.4, M.glass, 8, 2.5, 8.1), ...pole(17, 6, 12)],
    () => [box(42, 13, 22, M.sand), hip(47, 9, 27, 0, 13, 0), ...cols(5, 26, 9, 12.5), box(30, 1.2, 5, M.wall, 0, 9, 12), box(6, 6.5, 0.4, M.blue, 0, 0, 11.1), ...[-17, 17].map(x => box(4, 5, 0.4, M.glass, x, 4, 11.1)), sign(18, 0, 10.6, 14.4), ...pole(26, 10)],
    () => [box(58, 16, 26, M.sand), hip(63, 9, 31, 0, 16, 0), ...cols(7, 36, 12, 15), box(41, 1.6, 6, M.wall, 0, 12, 14.5), gable(41, 6, 6, M.wall, 0, 13.6, 14.5), box(7, 8, 0.4, M.blue, 0, 0, 13.1), ...[-25, 25].flatMap(x => [box(4, 5, 0.4, M.glass, x, 2, 13.1), box(4, 5, 0.4, M.glass, x, 9.5, 13.1)]), box(10, 42, 10, M.sand, 0, 0, -2), hip(12, 10, 12, 0, 42, -2), face(0, 36, 3.2), ...pole(-36, 12, 18), ...pole(34, 12, 18)]]
};
const tower = (x, h) => [tube(2.6, 3.4, h, M.wall, x, 0, 4), tube(5.4, 3.6, 3, M.wall, x, h, 4), tube(5.6, 5, 3.4, M.glass, x, h + 3, 4), tube(6, 6, 0.7, M.red, x, h + 6.4, 4), tube(0.1, 0.2, 7, M.steel, x, h + 7, 4, 8)];
function hip(w, h, d, x, y, z) { const q = new T.Mesh(new T.CylinderGeometry(0.3, 0.7071, 1, 4, 1).rotateY(PI / 4), M.red); q.scale.set(w, h, d); return at(q, x, y + h / 2, z); }
const cols = (n, w, h, z) => Array.from({ length: n }, (_, i) => tube(0.7, 0.8, h, M.wall, (i / (n - 1) - 0.5) * w, 0, z, 14));
function face(x, y, z) { const g = new T.Group(), d = tube(3.4, 3.4, 0.4, M.wall, 0, -0.2, 0, 32); d.rotation.x = PI / 2; g.add(d, box(0.35, 2.4, 0.2, M.dark, 0, 0, 0.3)); const q = box(0.35, 1.8, 0.2, M.dark, 0, 0, 0.3); q.rotation.z = -PI / 2; q.position.set(0.9, 0, 0.3); g.add(q); return at(g, x, y, z); }
const NAMES = { yard: 'Assembly', hangar: 'Hangar', pad: 'Launch pad', mission: 'Mission control', lab: 'Research lab', ships: 'Tracking', crew: 'Crew house', office: 'Post office' };
const PLACE = { hangar: [...Sim.HANGAR, 0], yard: [-392, -158, 1.18], mission: [-150, 48, 0], crew: [-262, 46, 0], office: [-372, 42, 0], lab: [-222, -262, 0], ships: [-66, -292, 0], pad: [0, 0, 0] };
const TOP = { hangar: [16, 30, 33], yard: [46, 74, 104], mission: [16, 26, 40], crew: [12, 14, 20], office: [18, 24, 54], lab: [14, 20, 28], ships: [14, 28, 34], pad: [40, 60, 60] };
const RING = [[-460, 92], [-68, 92], [-68, -218], [-460, -218]];   // the street that goes round

function build(lv) {
  mats(); const root = new T.Group(), spots = {}, spins = [], cars = [], doors = {}, weld = l => Ship.weld(l), flat = [], road = (x0, z0, x1, z1, w, m, y = 0.05) => { const l = Math.hypot(x1 - x0, z1 - z0), q = box(w, 0.12, l + (m === M.asphalt ? w : 0), m, 0, 0, 0); q.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); q.rotation.y = Math.atan2(x1 - x0, z1 - z0); flat.push(q); };
  // streets and the crawler road: two gravel tracks with grass between
  RING.forEach((p, i) => { const q = RING[(i + 1) % 4]; road(...p, ...q, 9, M.asphalt); const l = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let s = 8; s < l - 6; s += 14) { const u = s / l, v = (s + 5) / l; road(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v, 0.25, M.line, 0.09); } });
  const A = [-362, -146], B = [-58, -23], l = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = -(B[1] - A[1]) / l, nz = (B[0] - A[0]) / l; for (const k of [-9, 9]) road(A[0] + nx * k, A[1] + nz * k, B[0] + nx * k, B[1] + nz * k, 10, M.gravel, 0.13); road(-68, 60, -30, 40, 9, M.asphalt, 0.04);
  flat.push(box(110, 0.1, 96, M.slab, PLACE.yard[0], 0, PLACE.yard[1])); flat[flat.length - 1].rotation.y = PLACE.yard[2];
  for (const [k, w, d, dz] of [['mission', 74, 60, 8], ['crew', 84, 62, 8], ['office', 86, 60, 8], ['lab', 142, 62, 6], ['ships', 110, 96, 14]]) flat.push(box(w, 0.06, d, M.lawn, PLACE[k][0], 0, PLACE[k][1] + dz));
  flat.push(...lot(-206, 78, 7), ...lot(-318, 78, 7), ...lot(-140, -232, 9)); for (const k of ['mission', 'crew', 'office']) flat.push(box(5, 0.1, 34, M.slab, PLACE[k][0], 0.02, PLACE[k][1] + 28)); for (const k of ['lab', 'ships']) flat.push(box(5, 0.1, 44, M.slab, PLACE[k][0], 0.02, PLACE[k][1] + 30));
  for (let x = -452; x <= -84; x += 23) if (Math.abs(x + 150) > 8 && Math.abs(x + 262) > 8 && Math.abs(x + 372) > 8) flat.push(...tree(x, 101, 0.85 + (Math.abs(x) % 7) / 16)); for (let x = -440; x <= -90; x += 29) flat.push(...tree(x, -208, 0.9 + (Math.abs(x) % 5) / 14)); for (let z = -190; z < 80; z += 27) flat.push(...tree(-470, z, 1));
  // the runway, laid in pieces that follow the curve of the ground, and a taxiway to the hangar
  { const { x0, x1, z, w } = Sim.RUNWAY, L = lv.hangar ?? 2, drop = x => -0.24 - x * x / 2 / 6371e3, top = [M.gravel, M.asphalt, M.asphalt][L], put = (W, D, m, x, Z, up) => flat.push(box(W, 0.1, D, m, x, drop(x) + up, Z));
    { const g = new T.PlaneGeometry(x1 - x0, w, 50, 1).rotateX(-PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, drop(P.getX(i) + (x0 + x1) / 2) + 0.1); const m = new T.Mesh(g, top); m.position.set((x0 + x1) / 2, 0, z); flat.push(m); } put(L ? 92 : 46, 24, L ? M.slab : M.gravel, PLACE.hangar[0], PLACE.hangar[1] + 22, 0.03); road(PLACE.hangar[0] - 24, 92, PLACE.hangar[0] - 24, PLACE.hangar[1] + 14, 7, M.asphalt, -0.08);
    if (L) { for (let x = x0 + 110; x < x1 - 100; x += 60) put(30, 0.9, M.line, x + 15, z, 0.06); for (const [x, k] of [[x0 + 24, 1], [x1 - 24, -1]]) { for (let i = -5.5; i <= 5.5; i++) put(30, 1.9, M.line, x, z + i * 4.2, 0.06); const n = new T.Mesh(new T.PlaneGeometry(12, 20), number(k > 0 ? '09' : '27')); n.rotation.set(-PI / 2, 0, -k * PI / 2); n.position.set(x + k * 34, drop(x) + 0.2, z); root.add(n); for (const e of [-9, 9]) put(45, 6, M.line, x + k * 290, z + e, 0.06); } for (const e of [-1, 1]) put(0.01, 0.01, M.line, 0, z, 0); for (let x = x0; x < x1; x += 100) for (const e of [-1, 1]) put(100, 0.6, M.line, x + 50, z + e * (w / 2 - 1.4), 0.06); }
    for (let x = x0; x <= x1; x += L > 1 ? 50 : 100) for (const e of [-1, 1]) flat.push(tube(0.16, 0.2, 0.5, M.lamp, x, drop(x), z + e * (w / 2 + 1.5), 8)); if (L > 1) for (let i = 1; i <= 9; i++) for (const e of i === 5 ? [-12, -8, -4, 0, 4, 8, 12] : [-1.5, 0, 1.5]) flat.push(tube(0.2, 0.25, 0.7, M.lamp, x0 - i * 30, drop(x0), z + e, 8)); }
  const f = new T.Group(); f.add(...flat); const F = weld(f); F.traverse(m => { if (m.isMesh && m.material !== M.leaf && m.material !== M.trunk) m.castShadow = false; }); root.add(F);
  for (const k in BUILD) {
    const L = lv[k] ?? 2, g = new T.Group(); g.add(...BUILD[k][L]()); const d = weld(g); d.userData.door = k; d.position.set(PLACE[k][0], 0, PLACE[k][1]); d.rotation.y = PLACE[k][2]; root.add(d); doors[k] = d;
    if (k === 'ships') for (const [r, x, z] of [[[8, 0, 0]], [[16, 0, -6]], [[18, 0, -6], [11, -34, 6], [11, 34, 6]]][L]) { const q = dish(r), s = q.spin; s.parent.remove(s); const post = weld(q.g), head = weld(s); post.position.set(x, 0, z); head.position.set(x, 0, z); d.add(post, head); spins.push(head); }
    spots[k] = [PLACE[k][0], TOP[k][L], PLACE[k][1]];
  }
  // water tower, floodlights
  const total = 2 * (392 + 310); [M.red, M.blue, M.wall, M.sand, M.steel].forEach((m, i) => { const g = new T.Group(); g.add(...car(m, 0, 0, 0)); if (i > 2) g.add(box(2.3, 2.4, 4.6, i === 3 ? M.wall : M.mail, 0, 0.6, -3.4, 4), box(2.2, 0.5, 4.6, M.dark, 0, 0.2, -3.4)); const c = weld(g); c.userData.s = i * total / 5; root.add(c); cars.push(c); });
  spots.pad = [0, TOP.pad[lv.pad ?? 2], 0];
  return { root, spots, doors, update(t, dt) {
    spins.forEach((s, i) => s.rotation.y = Math.sin(t * 0.08 + i) * 1.1 + 0.4);
    for (const c of cars) { let s = c.userData.s = (c.userData.s + dt * 11) % total, i = 0, p, q, l; for (; ; i = (i + 1) % 4) { p = RING[i]; q = RING[(i + 1) % 4]; l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (s <= l) break; s -= l; } const a = Math.atan2(q[0] - p[0], q[1] - p[1]), u = s / l; c.position.set(p[0] + (q[0] - p[0]) * u - Math.cos(a) * 2.1, 0.1, p[1] + (q[1] - p[1]) * u + Math.sin(a) * 2.1); c.rotation.y = a; }
  } };
}
window.Base = { build, NAMES, CENTER: [-196, -92] };
})();
