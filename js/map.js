// The battlefield. It is point-symmetric (rotate 180 degrees) so neither side gets better ground.
const FLAG_SPOTS = [
  ['Saint-Aubert', 22, 35], ['Moulin-Blanc', 12, 20], ['Les Ormes', 30, 48],
  ['Vieux-Pont', 40, 28],
  ['Valbray', 58, 21], ['Haute-Ferme', 68, 36], ['La Croix-Verte', 50, 8],
];
const HQ_SPOTS = [[8, 45], [69, 8]]; // top-left tile
const HALF_ROADS = [
  [[10, 46], [17, 41], [22, 35], [29, 29], [40, 28]],
  [[22, 35], [15, 28], [12, 20], [20, 12.5], [38, 12.5]],
  [[10, 46], [20, 48.5], [30, 48], [42, 43.5]],
];
const mirrorPt = p => [W - p[0], H - p[1]];
const ROADS = [...HALF_ROADS, ...HALF_ROADS.map(r => r.map(mirrorPt))];
const WOODS = [[4, 30, 3.4], [26, 20, 3], [17, 23, 2.2], [35, 36, 3], [22, 53, 2.6], [5, 6, 4.5], [15, 6, 3], [38, 51, 3.2], [28, 41, 2.2], [10, 36, 2.3]];

function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(a, b, c = 0) { let h = Math.imul(a + 101, 374761393) ^ Math.imul(b + 57, 668265263) ^ Math.imul(c + 7, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
const riverX = y => 40 + (y - 28) * .5 + 3 * Math.sin((y - 28) * .25);
const fieldX = (k, y) => 8 * k + 1.1 * Math.sin((y - 28) * .35 + (k - 5) * 2);
const fieldY = (j, x) => 7 * j + 1.1 * Math.sin((x - 40) * .3 + (j - 4) * 2);

function segDist(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t);
}
function roadDist(x, y) { let d = 1e9; for (const r of ROADS) for (let i = 1; i < r.length; i++) d = Math.min(d, segDist(x, y, r[i - 1], r[i])); return d; }

function makeMap() {
  const t = new Uint8Array(N), houses = [];
  for (let i = 0; i < N / 2; i++) {
    const tx = i % W, ty = i / W | 0, x = tx + .5, y = ty + .5, rd = roadDist(x, y), rv = Math.abs(x - riverX(y));
    const hq = Math.min(...HQ_SPOTS.map(h => Math.hypot(x - h[0] - 1.5, y - h[1] - 1.5)));
    const fl = Math.min(...FLAG_SPOTS.map(f => Math.hypot(x - f[1], y - f[2])));
    let v = GRASS;
    if (rv < 1.9) v = rd < 1.4 ? BRIDGE : WATER;
    else if (rd < .85) v = ROAD;
    else if (hq > 9 && fl > 3.6 && rd > 1.7) {
      if (rv > 3 && WOODS.some(w => Math.min(Math.hypot(x - w[0], y - w[1]), Math.hypot(x - W + w[0], y - H + w[1])) < w[2] + hash(tx, ty) * 1.1 - .5)) v = WOOD;
      else if (rv > 2.7) {
        const k = Math.round(x / 8), j = Math.round(y / 7), cy = Math.floor(y / 7), cx = Math.floor(x / 8);
        const edge = (a, b, c, pos, len) => hash(a, b, c) > .25 && Math.abs(pos - (1.5 + hash(a, b, c + 9) * (len - 3))) > 1.1;
        if (Math.abs(x - fieldX(k, y)) < .55 && edge(k, cy, 1, y - cy * 7, 7)) v = HEDGE;
        if (Math.abs(y - fieldY(j, x)) < .55 && edge(cx, j, 2, x - cx * 8, 8)) v = HEDGE;
      }
    }
    t[i] = t[N - 1 - i] = v;
  }
  FLAG_SPOTS.forEach((f, n) => {
    if (n >= 3) return;
    for (const [ox, oy] of [[-4, -3], [2, -4], [3, 1], [-3, 2], [-1, 4], [5, -2]]) {
      const x = f[1] + ox, y = f[2] + oy;
      if ([[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => t[(y + b) * W + x + a] !== GRASS || roadDist(x + a + .5, y + b + .5) < 1.3)) continue;
      const kind = hash(x, y, 3);
      houses.push([x, y, kind], [W - 2 - x, H - 2 - y, kind]);
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = (y + b) * W + x + a; t[i] = t[N - 1 - i] = HOUSE; }
    }
  });
  return { t, houses };
}
