// The star map: where the nearest stars are, what it takes to reach them, and how a crossing is going.
(function () {
'use strict';
const { BODIES, STARS, LY, LIGHT, len, add, mul, clamp, TAU, starGap, skyTo } = Sim, YEAR = 365.25 * 86400;
// neighbours you can see but not visit, so the map feels like a place. Right ascension, declination, light-years, colour.
const NEAR = [['Alpha Centauri', 219.9, -60.83, 4.34, '#fff0d8'], ['Sirius', 101.29, -16.72, 8.6, '#cfe0ff'], ['Epsilon Eridani', 53.23, -9.46, 10.5, '#ffd8a8'], ['Procyon', 114.83, 5.22, 11.46, '#f4f3ff'], ['Tau Ceti', 26.02, -15.94, 11.9, '#ffe8c4'], ['Altair', 297.7, 8.87, 16.7, '#dfe8ff'], ['Vega', 279.23, 38.78, 25, '#cfdcff'], ['Fomalhaut', 344.41, -29.62, 25.1, '#dbe5ff'], ['Arcturus', 213.92, 19.18, 36.7, '#ffc890']].map(([name, ra, dec, ly, col]) => ({ name, col, p: skyTo(ra, dec, ly) }));
const LEG = { up: 'Speeding up', coast: 'Coasting', brake: 'Braking' }, years = s => s / YEAR < 10 ? `${(s / YEAR).toFixed(1)} years` : `${Math.round(s / YEAR).toLocaleString('en-US')} years`, ly = m => `${(m / LY).toFixed(m < 100 * LY ? 2 : 0)} light-years`, pc = v => `${(v / LIGHT * 100).toFixed(1)}% of light speed`;
const at = i => mul(BODIES[i].gal, 1 / LY);
const kids = s => BODIES.filter(b => b.parent === s).sort((a, b) => a.a - b.a);

const StarMap = {
  to: 21, keep: false, o: [0, 0, 0], k: 0, spots: [], LEG, years, ly, pc,
  zoom(q) { this.k = clamp(this.k * q, 4, 4000); },
  // frame two stars, or the Sun's near neighbours
  fit(map, a = 0, b = null) { const P = at(a), Q = b === null || b === a ? P : at(b), d = len(add(P, Q, -1)); this.o = mul(add(P, Q), 0.5); const phone = map.w < 700; this.k = Math.min(map.w, map.h) * (d ? 0.45 / d : 0.045); map.px = phone ? -map.w * 0.2 : -map.w * 0.05; map.py = -map.h * (phone ? 0.12 : 0.13); },
  pick(x, y, r = 22) { let b = null, d = r; for (const q of this.spots) { const e = Math.hypot(q.x - x, q.y - y); if (e < d) { d = e; b = q; } } return b && { kind: 'star', i: b.i }; },
  draw(map, f, still) {
    const { g, w, h } = map, xy = p => { const q = map.turned(add(p, this.o, -1)); return [w / 2 + map.px + q[0] * this.k, h / 2 + map.py - q[1] * this.k]; }, trip = f.trip, from = f.b.star, goal = BODIES[trip ? trip.to : this.to].star, here = trip ? trip.from : from; g.clearRect(0, 0, w, h); this.spots = []; const boxes = map.walls.map(r => [...r]);
    const text = (t, x, y, c, bold) => { g.font = `${bold ? 700 : 500} ${bold ? 17 : 14}px Barlow, sans-serif`; const W = g.measureText(t).width / 2, q = [x - W - 3, y - 14, x + W + 3, y + 5]; if (boxes.some(b => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1])) return false; boxes.push(q); g.textAlign = 'center'; g.strokeStyle = 'rgba(6,7,12,.85)'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); return true; };
    for (const R of [1, 2, 5, 10, 20, 50]) { const px = R * this.k; if (px < 60 || px > 6000) continue; g.strokeStyle = 'rgba(143,180,255,.22)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU, q = xy([Math.cos(a) * R, Math.sin(a) * R, 0]); i ? g.lineTo(...q) : g.moveTo(...q); } g.stroke(); this.rings = R; }
    const stem = (p, c) => { const a = xy(p), b = xy([p[0], p[1], 0]); g.strokeStyle = c; g.lineWidth = 1; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]); g.beginPath(); g.ellipse(b[0], b[1], 4, 2, 0, 0, TAU); g.stroke(); return a; };
    const ball = (x, y, r, c) => { const q = g.createRadialGradient(x, y, 0, x, y, r * 4); q.addColorStop(0, c); q.addColorStop(0.24, c); q.addColorStop(0.27, c + '66'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 4, 0, TAU); g.fill(); };
    for (const s of NEAR) { s.s = stem(s.p, 'rgba(255,255,255,.14)'); ball(...s.s, 2, s.col); }
    if (goal !== here) { const a = xy(at(here)), b = xy(at(goal)), k = trip ? clamp(trip.x / trip.D, 0, 1) : 0, m = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; g.lineWidth = 3; g.strokeStyle = '#6fd39b'; g.beginPath(); g.moveTo(...a); g.lineTo(...m); g.stroke(); g.setLineDash([8, 7]); g.strokeStyle = '#ffc05c'; g.beginPath(); g.moveTo(...m); g.lineTo(...b); g.stroke(); g.setLineDash([]); this.me = m; } else this.me = xy(at(from));
    for (const s of STARS) { const [x, y] = stem(at(s.i), 'rgba(143,180,255,.5)'), on = s.i === goal; ball(x, y, s.i ? 4 : 5.5, s.col); if (on) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 15, 0, TAU); g.stroke(); } this.spots.push({ i: s.i, x, y }); boxes.push([x - 14, y - 14, x + 14, y + 14]); }
    if (trip) { const [x, y] = this.me, a = xy(at(here)), b = xy(at(goal)); g.save(); g.translate(x, y); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2 + (trip.x > trip.D / 2 ? Math.PI : 0)); g.fillStyle = '#d3273e'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    for (const s of [...STARS].sort((a, b) => (b.i === goal) - (a.i === goal))) { const q = this.spots.find(q => q.i === s.i); text(s.name, q.x, q.y + 34, '#fff', 1) && !trip && s.i === from && text('You are here', q.x, q.y + 51, '#ffc05c'); } for (const s of NEAR) text(s.name, s.s[0], s.s[1] + 22, '#9aa0b4');
    if (this.rings) { const q = xy([0, -this.rings, 0]); text(`${this.rings} light-year${this.rings > 1 ? 's' : ''} from the Sun`, q[0], q[1] + 4, '#8fb4ff'); }
  },
  // the panel beside the map
  card(f) {
    const here = f.b.star, W = BODIES[this.to], s = BODIES[W.star], c = f.crossing(W.i, this.keep), row = (a, v) => `<div><span>${a}</span><b>${v}</b></div>`, b = (on, d, n) => `<button ${d} aria-pressed="${on}">${n}</button>`, same = W.star === here;
    return `<div class="row chips">${STARS.map(q => b(q === s, `data-star="${q.i}"`, q.name)).join('')}</div><div class="facts">${row('Star', s.i ? `Red dwarf, ${Math.round(s.K - 273).toLocaleString('en-US')} °C` : 'The one we know')}${same ? '' : row('Distance', ly(c.D))}</div>
<div class="row chips">${kids(s.i).map(q => b(q === W, `data-world="${q.i}"`, q.name.replace(/^(Proxima|Barnard|TRAPPIST-1) ?/, ''))).join('')}</div><div class="facts">${row('Gravity', (W.mu / W.R ** 2 / Sim.G0).toFixed(2) + ' g')}${row('Sunlight', `${(s.lum * (1.495979e11 / W.a) ** 2 * 100).toFixed(0)}% of Earth’s`)}${row('Year', UI.dur(TAU / Math.abs(W.n)))}</div>${W.lock ? '<small class="soft">Real planet. Its ground and air are our guess.</small>' : ''}
${same ? '<p>You are already in this star’s system.</p>' : `<ul class="need">${c.need.map(q => `<li class="${q.ok ? 'ok' : ''}">${q.t}${q.ok ? '' : `<small>${q.fix}</small>`}</li>`).join('')}</ul>${c.T ? `<div class="facts">${row('Top speed', pc(c.v))}${row('Takes', years(c.T))}</div>` : ''}<button data-star="keep" aria-pressed="${this.keep}">Save fuel for the way back</button><button class="main" data-star="go" ${c.ok ? '' : 'disabled'}>Set off for ${W.name}</button>`}<button data-star="near">Back to the planets</button>`;
  },
  trip(f) {
    const q = f.trip, W = BODIES[q.to], u = f.t - q.t0, k = clamp(q.x / q.D, 0, 1), row = (a, v) => `<div><span>${a}</span><b>${v}</b></div>`;
    return `<strong style="font-size:20px">To ${W.name}</strong><div class="way" role="img" aria-label="${Math.round(k * 100)}% of the way"><i style="width:${(k * 100).toFixed(1)}%"></i></div><div class="facts">${row(LEG[f.leg], pc(q.now))}${row('Years gone', Math.floor(u / YEAR).toLocaleString('en-US'))}${row('Years to go', Math.ceil((q.T - u) / YEAR).toLocaleString('en-US'))}${row('Distance left', ly(Math.max(0, q.D - q.x)))}</div>${f.crew.length ? '<small class="soft">The crew is asleep in the Dormouse bay.</small>' : ''}<button class="main" data-star="fast">Fast forward</button>`;
  },
  // how fast to run the clock so that what is left takes about half a minute
  pace(f) { const q = f.trip, left = q ? q.t0 + q.T - f.t : 0; let i = Sim.WARPS.length - 1; while (i > 1 && left / Sim.WARPS[i] < 14) i--; return i; }
};
window.StarMap = StarMap;
})();
