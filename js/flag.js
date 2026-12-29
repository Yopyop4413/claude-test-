// Your post office's own flag, drawn in code. One picture is shared by planted flags, the poles at the base and the ships.
(root => {
const INK = ['#f6f4ee', '#d3273e', '#2a56c6', '#16181a', '#ffc05c', '#2f8f5b', '#7fd0ef', '#e8742c', '#6b3fa0', '#f3a6bd'], W = 300, Ht = 200, TAU = Math.PI * 2;
const STYLES = { plain: 'Plain', rows: 'Two rows', cols: 'Two columns', bars: 'Three rows', posts: 'Three columns', cross: 'Cross', slash: 'Diagonal', wedge: 'Wedge', quarters: 'Quarters', frame: 'Frame', rays: 'Rays', mail: 'Airmail' }, SIGNS = { none: 'None', letter: 'Letter', star: 'Star', planet: 'Planet', moon: 'Moon', rocket: 'Rocket', horn: 'Post horn', heart: 'Heart', bolt: 'Bolt' };
const poly = (g, p) => { g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); };
const paint = {
  plain() {}, rows: g => g.fillRect(0, 100, W, 100), cols: g => g.fillRect(150, 0, 150, Ht), bars: g => g.fillRect(0, 67, W, 66), posts: g => g.fillRect(100, 0, 100, Ht), cross: g => { g.fillRect(90, 0, 36, Ht); g.fillRect(0, 82, W, 36); }, slash: g => poly(g, [[0, Ht], [W, 0], [W, Ht]]), wedge: g => poly(g, [[0, 0], [130, 100], [0, Ht]]), quarters: g => { g.fillRect(150, 0, 150, 100); g.fillRect(0, 100, 150, 100); },
  frame: g => { g.fillRect(0, 0, W, 22); g.fillRect(0, 178, W, 22); g.fillRect(0, 0, 22, Ht); g.fillRect(278, 0, 22, Ht); }, rays: g => { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = a + TAU / 16; poly(g, [[150, 100], [150 + 300 * Math.cos(a), 100 + 300 * Math.sin(a)], [150 + 300 * Math.cos(b), 100 + 300 * Math.sin(b)]]); } }, mail: g => { for (let i = -1; i < 8; i++) for (const y of [0, 176]) poly(g, [[i * 46 + 12, y + 24], [i * 46 + 35, y + 24], [i * 46 + 47, y], [i * 46 + 24, y]]); }
};
const sign = {
  none() {}, letter: (g, c) => { g.fillRect(100, 66, 100, 68); g.strokeStyle = c; g.lineWidth = 8; g.beginPath(); g.moveTo(104, 72); g.lineTo(150, 108); g.lineTo(196, 72); g.stroke(); }, star: g => poly(g, Array.from({ length: 10 }, (_, i) => { const a = -TAU / 4 + i * TAU / 10, r = i % 2 ? 20 : 50; return [150 + r * Math.cos(a), 104 + r * Math.sin(a)]; })),
  planet: (g, c) => { g.beginPath(); g.arc(150, 100, 32, 0, TAU); g.fill(); g.lineWidth = 8; g.strokeStyle = g.fillStyle; g.beginPath(); g.ellipse(150, 100, 60, 15, -0.35, 0.25, Math.PI - 0.25); g.stroke(); g.beginPath(); g.ellipse(150, 100, 60, 15, -0.35, Math.PI + 0.62, TAU - 0.62, true); g.stroke(); }, moon: g => { g.beginPath(); g.arc(150, 100, 46, 0.9, TAU - 0.9); g.arc(172, 100, 36, TAU - 1.3, 1.3, true); g.closePath(); g.fill(); },
  rocket: (g, c) => { g.beginPath(); g.moveTo(150, 44); g.quadraticCurveTo(178, 72, 170, 132); g.lineTo(130, 132); g.quadraticCurveTo(122, 72, 150, 44); g.fill(); poly(g, [[128, 104], [108, 140], [132, 134]]); poly(g, [[172, 104], [192, 140], [168, 134]]); poly(g, [[140, 138], [160, 138], [150, 160]]); g.fillStyle = c; g.beginPath(); g.arc(150, 88, 9, 0, TAU); g.fill(); },
  horn: g => { g.lineWidth = 13; g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(150, 106, 30, 0, TAU); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(150, 74); g.lineTo(94, 74); g.stroke(); poly(g, [[150, 69], [150, 80], [206, 96], [206, 54]]); g.fillRect(88, 66, 8, 16); }, heart: g => { g.beginPath(); g.moveTo(150, 146); g.bezierCurveTo(70, 92, 110, 48, 150, 78); g.bezierCurveTo(190, 48, 230, 92, 150, 146); g.fill(); }, bolt: g => poly(g, [[164, 44], [116, 110], [146, 110], [134, 158], [186, 88], [156, 88]])
};
const START = { style: 'mail', sign: 'letter', c: ['#f6f4ee', '#2a56c6', '#d3273e'] }, ok = q => q && paint[q.style] && sign[q.sign] && Array.isArray(q.c) && q.c.length === 3 && q.c.every(k => INK.includes(k)) ? { style: q.style, sign: q.sign, c: [...q.c] } : JSON.parse(JSON.stringify(START));
function draw(cv, q) {
  const g = cv.getContext('2d'); g.save(); g.scale(cv.width / W, cv.height / Ht); g.fillStyle = q.c[0]; g.fillRect(0, 0, W, Ht); g.fillStyle = q.c[1]; paint[q.style](g); if (q.style === 'mail') { g.save(); g.beginPath(); for (let i = -1; i < 8; i += 2) g.rect(i * 46 + 12, 0, 46, Ht); g.clip(); g.fillStyle = q.c[2]; paint.mail(g); g.restore(); }
  g.fillStyle = q.c[2]; sign[q.sign](g, q.c[0]); g.restore();
}
const cv = document.createElement('canvas'); cv.width = 384; cv.height = 256; draw(cv, START); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
root.Flag = { INK, STYLES, SIGNS, START, ok, draw, tex, now: ok(null), use(q) { this.now = ok(q); draw(cv, this.now); tex.needsUpdate = true; } };
})(window);
