// The flight recorder: what happened when, and how high, fast and hard. It lives on the ship, so it is saved with it.
(root => {
const N = 120, EARLY = 900, r1 = v => Math.round(v * 10) / 10, STAGE = { 'Start countdown': '', 'Hold countdown': 'Countdown stopped', Ignite: 'Engine lit', Separate: 'Stage separation', 'Drop heat shield': 'Heat shield dropped', 'Drop boosters': 'Side boosters dropped', 'Open fairing': 'Fairing open', 'Start engines': 'Engines started' };
// p: points [time, height, speed, g, world]. a is the first 15 minutes, w the whole flight, z the last 15 minutes.
const start = f => f.log = { from: f.met, a: [], w: [], z: [], dt: 1, e: [], top: { alt: 0, v: 0, g: 0, heat: 0 }, trip: 0 }, of = f => f.log || start(f);
const Log = {
  tick(f, dt) {
    if (!f.launched || f.dead) return; if (f.trip) { const L = of(f); L.seen = f.met; L.top.v = Math.max(L.top.v, f.trip.now); return; } const L = of(f), m = f.met, w = f.air, v = w.v, g = f.gf || 0, p = [r1(m), Math.round(f.alt), r1(v), r1(g), f.body], due = (l, d) => !l.length || m - l[l.length - 1][0] >= d, T = L.top;
    if (m < (L.seen || 0)) return; L.trip += v * Math.max(0, m - (L.seen ?? m)); L.seen = m;
    if (f.body === (L.home ??= f.body)) T.alt = Math.max(T.alt, f.alt); T.v = Math.max(T.v, v); T.g = Math.max(T.g, g); T.heat = Math.max(T.heat, f.temp || 0);
    if (m < EARLY && due(L.a, EARLY / N)) L.a.push(p);
    if (due(L.w, L.dt)) { L.w.push(p); if (L.w.length > N * 2) { L.w = L.w.filter((_, i) => !(i % 2)); L.dt = Math.max(L.dt * 2, (m - L.w[0][0]) / N / 1.9); } }
    if (due(L.z, EARLY / N)) { L.z.push(p); while (L.z.length && L.z[0][0] < m - EARLY) L.z.shift(); }
  },
  note(f, e) {
    const name = i => (Sim.BODIES[i].name === 'Moon' ? 'the Moon' : Sim.BODIES[i].name);
    const s = { depart: `Left for ${name(e.to ?? 0)}`, leg: { coast: 'Star drive off, coasting', brake: 'Turned around, braking' }[e.leg], arrive: `Arrived at ${name(e.to ?? 0)}`, call: /^Crossing one/.test(e.text) ? 'Reached space, 100 km up' : e.text, stage: STAGE[e.a], abort: 'Launch aborted', dry: f.secs.length > 1 ? 'Stage empty' : 'Fuel ran out', kdry: 'Side boosters empty', chute: 'Canopy armed', open: 'Canopy open', soi: `Entered the pull of ${name(e.body ?? 0)}`, floor: f.b.atm ? 'Entered the atmosphere' : '', nodedone: 'Planned burn done', touch: `Wheels down at ${(+e.v || 0).toFixed(1)} m/s`, land: `Landed on ${name(e.body ?? 1)} at ${(+e.v || 0).toFixed(1)} m/s`, dock: `Docked with ${e.name}`, undock: 'Undocked', release: 'Satellite let go', crate: 'Crate unloaded', boom: f.dead }[e.type]; if (!s) return;
    const L = of(f), l = L.e[L.e.length - 1]; if (l && l[1] === s && f.met - l[0] < 60) return; L.e.push([r1(f.met), s]); if (L.e.length > 90) L.e.splice(12, 1);
    if (e.type === 'boom' || e.type === 'land') { const p = [r1(f.met), Math.round(f.alt), 0, r1(f.gf || 0), f.body]; for (const k of ['w', 'z']) L[k].push(p); }
  },
  // ----- the page -----
  html(L, name) {
    if (!L || L.w.length < 2) return `<h2>Flight report</h2><p>Nothing recorded yet. The recorder starts at liftoff.</p>`; const T = L.top, box = (n, v) => `<div><span>${n}</span><b>${v}</b></div>`, end = L.w[L.w.length - 1][0], tabs = [['w', 'Whole flight'], ...(end > EARLY * 1.2 ? [...(L.a.length > 5 ? [['a', 'First 15 minutes']] : []), ['z', 'Last 15 minutes']] : [])];
    return `<h2>${name}</h2><div class="tops">${box('Flight time', UI.dur(end - L.from))}${box('Highest', UI.km(T.alt))}${box('Fastest', `${Math.round(T.v).toLocaleString('en-US')} m/s`)}${box('Hardest push', `${T.g.toFixed(1)} g`)}${T.heat > 320 ? box('Hottest', `${Math.round(T.heat - 273).toLocaleString('en-US')} °C`) : ''}${box('Traveled', UI.km(L.trip))}</div>${tabs.length > 1 ? `<div class="desk" role="tablist">${tabs.map(([k, n], i) => `<button role="tab" data-k="${k}" aria-selected="${!i}">${n}</button>`).join('')}</div>` : ''}<div id="plots"></div><h3>What happened</h3><ol class="events">${L.e.map(([t, s], i) => `<li><button data-e="${i}"><span>${UI.dur(t)}</span>${s}</button></li>`).join('')}</ol>`;
  },
  wire(root, L) {
    const box = root.querySelector('#plots'); if (!box) return; const hs = [130, 96, 72], X0 = 84; let W = 600, X1 = W - 8; let k = 'w', at = null;
    const nice = m => { const p = 10 ** Math.floor(Math.log10(m || 1)), q = m / p; return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(s => q <= s + 1e-9) * p; }, S = [[1, 'Height', v => v < 1000 ? `${Math.round(v)} m` : UI.km(v)], [2, 'Speed over ground', v => `${Math.round(v).toLocaleString('en-US')} m/s`], [3, 'Push on the crew', v => `${(+v).toFixed(1)} g`]];
    let P, t0, t1; const x = t => X0 + (t - t0) / (t1 - t0 || 1) * (X1 - X0);
    const draw = () => {
      W = box.clientWidth || 600; X1 = W - 8;
      P = L[k]; t0 = P[0][0]; t1 = P[P.length - 1][0]; const marks = L.e.filter(e => e[0] >= t0 && e[0] <= t1);
      box.innerHTML = '<p class="read" aria-live="off"></p>' + S.map(([c, n, fmt], i) => {
        const h = hs[i], top = nice(Math.max(...P.map(p => p[c]), i === 2 ? 2 : 10)), y = v => h - 6 - Math.max(0, v) / top * (h - 16); let d = '', b = null; for (const p of P) { d += (p[4] === b ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[c]).toFixed(1); b = p[4]; }
        return `<figure><figcaption>${n}</figcaption><svg viewBox="0 0 ${W} ${h}" data-c="${c}" role="img" aria-label="${n} during the flight, up to ${fmt(Math.max(...P.map(p => p[c])))}">${[0, 0.5, 1].map(q => `<path d="M${X0} ${y(top * q)}H${X1}" class="grid"/><text x="${X0 - 8}" y="${y(top * q) + 4}" text-anchor="end">${i === 2 ? top * q + ' g' : fmt(top * q)}</text>`).join('')}${marks.map(e => `<path d="M${x(e[0]).toFixed(1)} ${y(top)}V${y(0)}" class="ev"/>`).join('')}<path d="${d}" class="ln"/><path class="hair" d=""/><circle class="dot" r="4.5" visibility="hidden"/></svg></figure>`;
      }).join('') + `<div class="ends"><span>${UI.dur(t0)}</span><span>${UI.dur(t1)}</span></div>`; show(at && at >= t0 && at <= t1 ? at : null);
    };
    const show = t => {
      at = t; const read = box.querySelector('.read'), near = t === null ? null : P.reduce((a, p) => Math.abs(p[0] - t) < Math.abs(a[0] - t) ? p : a), ev = t === null ? null : L.e.reduce((a, e) => Math.abs(e[0] - t) < Math.abs((a?.[0] ?? 1e99) - t) ? e : a, null);
      read.innerHTML = near ? `<b>${UI.dur(near[0])}</b> ${S.map(([c, , f]) => f(near[c])).join(', ')}${ev && Math.abs(ev[0] - t) < (t1 - t0) * 0.012 ? `. ${ev[1]}` : ''}` : 'Point at a chart to read it.';
      box.querySelectorAll('svg').forEach((g, i) => { const c = +g.dataset.c, h = hs[i], top = nice(Math.max(...P.map(p => p[c]), i === 2 ? 2 : 10)), o = g.querySelector('.dot'); g.querySelector('.hair').setAttribute('d', near ? `M${x(near[0])} 4V${h - 6}` : ''); o.setAttribute('visibility', near ? 'visible' : 'hidden'); if (near) { o.setAttribute('cx', x(near[0])); o.setAttribute('cy', h - 6 - Math.max(0, near[c]) / top * (h - 16)); } });
    };
    box.onpointermove = box.onpointerdown = e => { const g = e.target.closest('svg'); if (!g) return; const q = g.getBoundingClientRect(); show(t0 + Sim.clamp(((e.clientX - q.left) / q.width * W - X0) / (X1 - X0), 0, 1) * (t1 - t0)); }; box.onpointerleave = () => show(null);
    root.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { k = b.dataset.k; root.querySelectorAll('[data-k]').forEach(q => q.setAttribute('aria-selected', q === b)); draw(); });
    root.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const t = L.e[b.dataset.e][0]; if (t > t1 || t < t0) root.querySelector('[data-k=w]')?.click(); show(t); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
    draw(); if (root.ResizeObserver || window.ResizeObserver) { const o = new ResizeObserver(() => box.isConnected ? Math.abs(box.clientWidth - W) > 2 && draw() : o.disconnect()); o.observe(box); }
  }
};
root.Log = Log;
})(window);
