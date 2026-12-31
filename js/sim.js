// Game rules: movement, combat, building, economy. No drawing in here.
let G;
const fx = { on: true, add() {}, sound() {}, scorch() {}, wreck() {}, say() {}, shake() {} }; // render.js, audio.js and ui.js plug in
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const tileAt = (x, y) => clamp(y / TILE | 0, 0, H - 1) * W + clamp(x / TILE | 0, 0, W - 1);
const edgeDist = (a, b) => dist(a, b) - (b.b ? b.r * .85 : b.r * .4);
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

function newGame(diff, demo) {
  const m = makeMap();
  G = { t: 0, map: m.t, houses: m.houses, occ: new Int32Array(N), units: [], blds: [], shots: [], planes: [], id: 1, diff: DIFF[diff], demo, over: null,
    side: [0, 1].map(() => ({ sup: 320, fuel: 50, pop: 0, cap: 0, air: 30, kills: 0, lost: 0, made: 0, vis: new Uint8Array(N), flags: 0, alarm: -99 })),
    flags: FLAG_SPOTS.map(f => ({ name: f[0], x: f[1] * TILE, y: f[2] * TILE, own: -1, cap: 0 })),
    ai: demo ? [] : [newAI(1)], visT: 0 };
  HQ_SPOTS.forEach((h, s) => { const b = addBld(s, 'hq', h[0], h[1]); b.done = true; b.hp = b.max; });
  if (!demo) for (const s of [0, 1]) {
    const d = s ? -1 : 1, h = G.blds[s];
    [['eng', 90, -20], ['eng', 90, 20], ['rifle', 120, -60]].forEach(([k, x, y]) => addUnit(s, k, h.x + x * d, h.y + y * d));
  }
  updVis(); updPop();
}

function addUnit(s, k, x, y) {
  const d = UNITS[k], ang = s ? Math.PI : 0;
  const u = { id: G.id++, s, k, d, x, y, hp: d.hp, max: d.hp, r: d.r, ang, tur: ang, cd: Math.random(), scan: Math.random() * .3, ord: { t: 'idle' }, path: null, pin: 0, xp: 0, vet: 0, flash: 0, walk: 0, hurt: -99, bad: 0 };
  if (d.men) u.men = Array.from({ length: d.men }, () => ({ x: x + Math.random() * 8 - 4, y: y + Math.random() * 8 - 4 }));
  G.units.push(u); G.side[s].made++;
  return u;
}
function addBld(s, k, tx, ty) {
  const d = BLDS[k], b = { id: G.id++, b: true, s, k, d, tx, ty, x: (tx + d.w / 2) * TILE, y: (ty + d.h / 2) * TILE, r: Math.min(d.w, d.h) * TILE / 2, max: d.hp, hp: d.hp * .1, prog: 0, done: false, q: [], qt: 0, tur: s ? Math.PI : 0, cd: 0, scan: 0, rally: null, hurt: -99, seen: s === 0, flash: 0 };
  G.blds.push(b);
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) G.occ[(ty + y) * W + tx + x] = b.id;
  return b;
}
const find = id => G.units.find(u => u.id === id) || G.blds.find(b => b.id === id);
const hqOf = s => G.blds.find(b => b.s === s && b.k === 'hq');
const has = (s, k) => G.blds.some(b => b.s === s && b.k === k && b.done);
const sees = (s, e) => e.s === s || G.side[s].vis[tileAt(e.x, e.y)] === 2;

function updPop() {
  G.side.forEach((S, s) => {
    S.cap = Math.min(POP_MAX, G.blds.reduce((a, b) => a + (b.s === s && b.done && b.d.pop || 0), 0));
    S.pop = G.units.reduce((a, u) => a + (u.s === s ? u.d.pop : 0), 0) + G.blds.reduce((a, b) => a + (b.s === s && b.q.length ? UNITS[b.q[0]].pop : 0), 0);
    S.flags = G.flags.filter(f => f.own === s).length;
  });
}
function updVis() {
  for (const S of G.side) for (let i = 0; i < N; i++) if (S.vis[i] === 2) S.vis[i] = 1;
  const eye = (s, x, y, r) => {
    const v = G.side[s].vis, R = r / TILE, cx = x / TILE - .5, cy = y / TILE - .5;
    for (let ty = Math.max(0, Math.ceil(cy - R)); ty <= Math.min(H - 1, cy + R); ty++) for (let tx = Math.max(0, Math.ceil(cx - R)); tx <= Math.min(W - 1, cx + R); tx++)
      if ((tx - cx) ** 2 + (ty - cy) ** 2 <= R * R) v[ty * W + tx] = 2;
  };
  for (const u of G.units) eye(u.s, u.x, u.y, u.d.sight);
  for (const b of G.blds) eye(b.s, b.x, b.y, b.done ? b.d.sight : 100);
  for (const f of G.flags) if (f.own >= 0) eye(f.own, f.x, f.y, 190);
  for (const b of G.blds) if (!b.seen && sees(0, b)) b.seen = true;
}

// ---------- pathfinding ----------
const costAt = (mv, i) => G.occ[i] ? 0 : COST[mv][G.map[i]];
const gs = new Float32Array(N), from = new Int32Array(N), mark = new Int32Array(N); let stamp = 0;
function findPath(mv, sx, sy, ex, ey) {
  const S = tileAt(sx, sy), E = tileAt(ex, ey), exT = E % W, eyT = E / W | 0;
  const h = i => { const a = Math.abs(i % W - exT), b = Math.abs((i / W | 0) - eyT); return (a + b - .586 * Math.min(a, b)) * .7; };
  const heap = [], F = []; stamp += 2;
  const push = (i, f) => { let c = heap.length; heap.push(i); F.push(f); while (c) { const p = c - 1 >> 1; if (F[p] <= f) break; heap[c] = heap[p]; F[c] = F[p]; c = p; } heap[c] = i; F[c] = f; };
  const pop = () => { const top = heap[0], i = heap.pop(), f = F.pop(), n = heap.length; if (n) { let c = 0; for (;;) { let k = 2 * c + 1; if (k >= n) break; if (k + 1 < n && F[k + 1] < F[k]) k++; if (F[k] >= f) break; heap[c] = heap[k]; F[c] = F[k]; c = k; } heap[c] = i; F[c] = f; } return top; };
  gs[S] = 0; from[S] = -1; mark[S] = stamp; push(S, h(S));
  let best = S, bh = h(S);
  while (heap.length) {
    const c = pop(); if (mark[c] === stamp + 1) continue; mark[c] = stamp + 1;
    const hc = h(c); if (hc < bh) { bh = hc; best = c; } if (c === E) break;
    const cx = c % W, cy = c / W | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx, k = costAt(mv, n); if (!k || mark[n] === stamp + 1) continue;
      if (dx && dy && (!costAt(mv, cy * W + nx) || !costAt(mv, ny * W + cx))) continue;
      const g = gs[c] + k * (dx && dy ? 1.414 : 1);
      if (mark[n] !== stamp || g < gs[n]) { mark[n] = stamp; gs[n] = g; from[n] = c; push(n, g + h(n)); }
    }
  }
  const raw = []; for (let c = best; c !== -1; c = from[c]) raw.push({ x: (c % W + .5) * TILE, y: ((c / W | 0) + .5) * TILE });
  raw.reverse(); raw[0] = { x: sx, y: sy };
  if (best === E && raw.length > 1) raw[raw.length - 1] = { x: ex, y: ey };
  const out = []; let a = 0; // pull the string tight over open ground
  while (a < raw.length - 1) { let b = Math.min(raw.length - 1, a + 14); while (b > a + 1 && !clear(mv, raw[a], raw[b])) b--; out.push(raw[b]); a = b; }
  return out;
}
function clear(mv, a, b) {
  const d = dist(a, b), n = Math.ceil(d / 10), px = -(b.y - a.y) / d * 11, py = (b.x - a.x) / d * 11;
  for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
    for (const k of mv === 'inf' ? [0] : [-1, 0, 1]) { const c = costAt(mv, tileAt(x + px * k, y + py * k)); if (!c || c > 1.2) return false; } }
  return true;
}
function nearFree(mv, x, y) {
  const c = tileAt(x, y); if (costAt(mv, c)) return { x: clamp(x, 8, WW - 8), y: clamp(y, 8, WH - 8) };
  let best = null, bd = 1e9; const cx = c % W, cy = c / W | 0;
  for (let R = 1; R < 9 && !best; R++) for (let ty = cy - R; ty <= cy + R; ty++) for (let tx = cx - R; tx <= cx + R; tx++) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H || !costAt(mv, ty * W + tx)) continue;
    const p = { x: (tx + .5) * TILE, y: (ty + .5) * TILE }, d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; }
  }
  return best || { x, y };
}
function goTo(u, x, y) { const p = nearFree(u.d.move, x, y); u.path = findPath(u.d.move, u.x, u.y, p.x, p.y); u.goal = p; u.stuck = 0; u.tries = 0; }

// ---------- orders ----------
function order(units, t, x, y, target) {
  const n = units.length, cols = Math.ceil(Math.sqrt(n)), gap = 40;
  if (!n) return;
  const cx = units.reduce((a, u) => a + u.x, 0) / n, cy = units.reduce((a, u) => a + u.y, 0) / n, a = Math.atan2(y - cy, x - cx);
  // Long-range units take the back rows.
  units = [...units].sort((p, q) => p.d.w.range - q.d.w.range);
  units.forEach((u, i) => {
    if (t === 'move' || t === 'amove') {
      const row = i / cols | 0, inRow = Math.min(cols, n - row * cols), ox = -(row - (Math.ceil(n / cols) - 1) / 2) * gap, oy = (i % cols - (inRow - 1) / 2) * gap;
      const px = x + Math.cos(a) * ox - Math.sin(a) * oy, py = y + Math.sin(a) * ox + Math.cos(a) * oy;
      u.ord = { t }; goTo(u, clamp(px, 10, WW - 10), clamp(py, 10, WH - 10)); u.ord.x = u.goal.x; u.ord.y = u.goal.y;
    } else if (t === 'attack') { u.ord = { t, id: target.id, re: 0 }; u.path = null; }
    else if (t === 'work') { u.ord = { t, id: target.id, re: 0 }; u.path = null; }
    else { u.ord = { t: 'idle' }; u.path = null; }
    u.tgt = null;
  });
}
function canPlace(s, k, tx, ty) {
  const d = BLDS[k];
  if (tx < 1 || ty < 1 || tx + d.w > W - 1 || ty + d.h > H - 1) return false;
  for (let y = -1; y <= d.h; y++) for (let x = -1; x <= d.w; x++) {
    const i = (ty + y) * W + tx + x, inside = x >= 0 && y >= 0 && x < d.w && y < d.h;
    if (G.occ[i] || inside && (G.map[i] !== GRASS || !G.side[s].vis[i])) return false;
  }
  const c = { x: (tx + d.w / 2) * TILE, y: (ty + d.h / 2) * TILE };
  if (G.flags.some(f => dist(f, c) < 80)) return false;
  return G.blds.some(b => b.s === s && b.done && dist(b, c) < 400) || G.flags.some(f => f.own === s && dist(f, c) < 260);
}
const canPay = (s, d) => G.side[s].sup >= d.sup && G.side[s].fuel >= d.fuel;
function pay(s, d, k = 1) { G.side[s].sup -= d.sup * k; G.side[s].fuel -= d.fuel * k; }
function place(s, k, tx, ty, engs) {
  const d = BLDS[k];
  if (!canPlace(s, k, tx, ty) || !canPay(s, d) || d.req && !has(s, d.req)) return null;
  pay(s, d); const b = addBld(s, k, tx, ty);
  for (const u of G.units) if (!costAt(u.d.move, tileAt(u.x, u.y))) { const p = nearFree(u.d.move, u.x, u.y); u.x = p.x; u.y = p.y; }
  order(engs, 'work', 0, 0, b); return b;
}
function whyNot(s, b, k) { // reason a unit can't be queued, or ''
  const d = UNITS[k], S = G.side[s];
  if (d.need && S.flags < d.need) return `Hold ${d.need} villages`;
  if (S.sup < d.sup) return 'Not enough supplies';
  if (S.fuel < d.fuel) return 'Not enough fuel';
  if (b.q.length >= 5) return 'Queue is full';
  return '';
}
function train(s, b, k) { const no = whyNot(s, b, k); if (no) return no; pay(s, UNITS[k]); b.q.push(k); return ''; }
function untrain(b, i) { const k = b.q[i]; if (!k) return; pay(b.s, UNITS[k], -1); b.q.splice(i, 1); if (!i) b.qt = 0; }
function airstrike(s, x, y) {
  const S = G.side[s]; if (S.air > 0 || !canPay(s, AIR)) return false;
  pay(s, AIR); S.air = AIR.cd; const a = s ? Math.PI * .85 : -Math.PI * .15, D = 1300;
  G.planes.push({ s, x: x - Math.cos(a) * D, y: y - Math.sin(a) * D, a, tx: x, ty: y, d: D, bombs: 6 }); fx.sound('plane', x, y);
  return true;
}

// ---------- combat ----------
function acquire(e, w, extra = 0) {
  let best = null, bs = -1e9;
  const look = o => {
    if (o.s === e.s || o.hp <= 0 || !sees(e.s, o)) return;
    const d = edgeDist(e, o); if (d > w.range + extra || w.min && d < w.min) return;
    const m = MULT[w.type][o.b ? 'bld' : o.d.armor], sc = m * 260 - d - (o.b && !(o.d.gun && o.done) ? 260 : 0) + (1 - o.hp / o.max) * 40;
    if (sc > bs) { bs = sc; best = o; }
  };
  G.units.forEach(look); G.blds.forEach(look);
  return best;
}
function fire(e, w, o) {
  const a = Math.atan2(o.y - e.y, o.x - e.x), k = (1 + (e.vet || 0) * .15) * (e.pin > 0 ? .65 : 1) * (e.men ? .45 + .55 * e.hp / e.max : 1);
  e.cd = w.rof * (.9 + Math.random() * .2); e.flash = .09; e.tur = a;
  const mz = e.b ? e.r * .8 : e.men ? 10 : e.r + 8, x = e.x + Math.cos(a) * mz, y = e.y + Math.sin(a) * mz;
  if (w.type === 'bullet') {
    const j = o.b ? o.r : 7; fx.add('tracer', x, y, { x2: o.x + (Math.random() - .5) * j * 2, y2: o.y + (Math.random() - .5) * j * 2 });
    fx.sound(w.pin || w.rof < .3 ? 'mg' : 'rifle', x, y);
    if (w.pin && !o.b && o.men) o.pin = 1.1;
    hurt(o, w.dmg * k, 'bullet', e);
  } else {
    const he = w.type === 'he', sp = he ? 330 : w.type === 'rocket' ? 330 : 620, d = dist(e, o), miss = he ? 26 : 5;
    G.shots.push({ x, y, x0: x, y0: y, x2: o.x + (Math.random() - .5) * miss * 2, y2: o.y + (Math.random() - .5) * miss * 2, t: 0, T: Math.max(.05, (d - mz) / sp), w, k, e, o: he ? null : o });
    fx.sound(w.type === 'rocket' ? 'rocket' : 'cannon', x, y); fx.add('muzzle', x, y, { a });
  }
}
function blast(x, y, w, k, e, direct) {
  fx.add('boom', x, y, { r: (w.splash || 16) * .8 }); fx.scorch(x, y, (w.splash || 16) * .45); fx.sound('boom', x, y);
  if (direct && direct.hp > 0 && Math.hypot(direct.x - x, direct.y - y) < direct.r + 24) hurt(direct, w.dmg * k, w.type, e); else direct = null;
  for (const o of [...G.units, ...G.blds]) {
    if (o === direct || o.s === e.s || o.hp <= 0) continue;
    const d = Math.max(0, Math.hypot(o.x - x, o.y - y) - (o.b ? o.r : 6)); if (d < w.splash) hurt(o, w.dmg * k * (1 - d / w.splash * .7) * (direct ? .5 : 1), w.type, e);
  }
}
function hurt(o, dmg, type, e) {
  if (o.hp <= 0) return;
  dmg *= MULT[type][o.b ? 'bld' : o.d.armor];
  if (o.men) { const t = G.map[tileAt(o.x, o.y)]; if (t === HEDGE || t === WOOD) dmg *= .55; }
  if (o.b && !o.done) dmg *= 1.5;
  o.hp -= dmg; o.hurt = G.t;
  if (!o.b && e && !e.b && o.ord.t === 'idle' && !o.tgt && e.hp > 0 && dist(o, e) < 420) o.foe = e;
  const S = G.side[o.s]; if (o.s === 0 && !G.demo && G.t - S.alarm > 18 && o.b) { S.alarm = G.t; fx.say(`${o.d.name} under attack`, o.x, o.y, 1); }
  if (o.hp > 0) return;
  S.lost++; if (e) { G.side[e.s].kills++; if (!e.b && e.hp > 0) { e.xp += o.b ? 3 : o.d.pop; const v = e.xp >= 12 ? 3 : e.xp >= 6 ? 2 : e.xp >= 3 ? 1 : 0; if (v > e.vet) { e.vet = v; fx.add('star', e.x, e.y, {}); } } }
  if (o.b) {
    for (let i = 0; i < N; i++) if (G.occ[i] === o.id) G.occ[i] = 0;
    for (let i = 0; i < 7; i++) fx.add('boom', o.x + (Math.random() - .5) * o.d.w * 28, o.y + (Math.random() - .5) * o.d.h * 28, { r: 34, delay: i * .12 });
    fx.scorch(o.x, o.y, o.r); fx.sound('boom', o.x, o.y); fx.shake(o.x, o.y, 9);
    for (const k of o.q) pay(o.s, UNITS[k], -1);
    if (o.s === 0) fx.say(`${o.d.name} destroyed`, o.x, o.y, 1); else if (sees(0, o)) fx.say(`Enemy ${o.d.name.toLowerCase()} destroyed`, o.x, o.y);
    if (o.k === 'hq' && !G.demo) G.over = o.s ? 'win' : 'lose';
  } else if (o.men) fx.wreck(o);
  else { fx.wreck(o); fx.add('boom', o.x, o.y, { r: 36 }); fx.sound('boom', o.x, o.y); fx.shake(o.x, o.y, 4); }
}

// ---------- per-tick updates ----------
function follow(u, dt) {
  const p = u.path && u.path[0]; if (!p) return false;
  const dx = p.x - u.x, dy = p.y - u.y, d = Math.hypot(dx, dy), last = u.path.length === 1;
  if (d < (last ? 5 : 11)) { u.path.shift(); if (!u.path.length) u.path = null; return !!u.path; }
  const want = Math.atan2(dy, dx), ti = tileAt(u.x, u.y), c = costAt(u.d.move, ti) || 1;
  let sp = u.d.speed / c * (u.pin > 0 ? .45 : 1);
  const df = angDiff(u.ang, want);
  u.ang += clamp(df, -1, 1) * Math.min(1, dt * (u.men ? 12 : 4.5));
  if (!u.men) sp *= Math.abs(df) > 1 ? .08 : Math.abs(df) > .45 ? .5 : 1;
  const a = u.men ? want : Math.abs(df) > .3 ? u.ang : want, st = Math.min(d, sp * dt), ox = u.x, oy = u.y;
  shove(u, Math.cos(a) * st, Math.sin(a) * st); u.walk += st;
  if (u.d.move === 'track' && G.map[ti] === HEDGE) { G.map[ti] = GRASS; fx.add('leaves', u.x, u.y, {}); fx.sound('crunch', u.x, u.y); }
  // Give up gracefully when jammed.
  if (d >= (u.near ?? 1e9) - .5 && u.nearP === p) { u.stuck += dt; if (u.stuck > 1.6) { u.stuck = 0; if (++u.tries > 3 || last && d < 60) u.path = null; else { const g = u.goal, t = u.tries; goTo(u, g.x, g.y); u.tries = t; } } }
  else { u.stuck = 0; u.near = d; u.nearP = p; }
  return true;
}
function shove(u, dx, dy) {
  const ok = (x, y) => x > 8 && y > 8 && x < WW - 8 && y < WH - 8 && costAt(u.d.move, tileAt(x, y)) > 0, nx = u.x + dx, ny = u.y + dy;
  if (ok(nx, ny)) { u.x = nx; u.y = ny; } else if (ok(nx, u.y)) u.x = nx; else if (ok(u.x, ny)) u.y = ny;
  else if (!costAt(u.d.move, tileAt(u.x, u.y))) { const p = nearFree(u.d.move, u.x, u.y); u.x += clamp(p.x - u.x, -3, 3); u.y += clamp(p.y - u.y, -3, 3); }
}
function updUnit(u, dt) {
  const w = u.d.w, o = u.ord; u.cd -= dt; u.pin -= dt; u.flash -= dt; u.scan -= dt; let moving = false;
  if (u.tgt && (u.tgt.hp <= 0 || !sees(u.s, u.tgt))) u.tgt = null;
  if (u.scan <= 0 && o.t !== 'attack' && o.t !== 'work') { u.scan = .3; u.tgt = acquire(u, w, o.t === 'amove' ? 50 : 0); if (u.tgt) u.foe = null; }
  let tgt = u.tgt;
  if (o.t === 'attack') {
    const e = find(o.id); tgt = null;
    if (!e || e.hp <= 0 || !(e.b && e.seen) && !sees(u.s, e)) { u.ord = { t: 'idle' }; u.path = null; }
    else if (edgeDist(u, e) > w.range * .95 || w.min && !sees(u.s, e)) { if ((o.re -= dt) <= 0) { goTo(u, e.x, e.y); o.re = 1; } moving = follow(u, dt); if (!u.men) tgt = acquire(u, w); }
    else if (w.min && edgeDist(u, e) < w.min) u.ord = { t: 'idle' };
    else { u.path = null; tgt = e; }
  } else if (o.t === 'work') {
    const b = find(o.id); tgt = null;
    if (!b || b.hp <= 0 || b.b && b.done && b.hp >= b.max || !b.b && b.hp >= b.max) {
      u.ord = { t: 'idle' }; u.path = null; const next = G.blds.find(q => q.s === u.s && !q.done && dist(q, u) < 420); if (next) order([u], 'work', 0, 0, next);
    } else if (dist(u, b) > (b.b ? Math.hypot(b.d.w, b.d.h) * 16 + 24 : b.r + 26)) { if ((o.re -= dt) <= 0) { goTo(u, b.x, b.y); o.re = 1.5; } moving = follow(u, dt); }
    else {
      u.path = null; u.ang = u.tur = Math.atan2(b.y - u.y, b.x - u.x); u.work = G.t;
      if (b.b && !b.done) { const p = dt / b.d.time; b.prog += p; b.hp = Math.min(b.max, b.hp + b.max * .9 * p); if (b.prog >= 1) finish(b); }
      else b.hp = Math.min(b.max, b.hp + dt * (b.b ? 22 : 14));
      if (Math.random() < dt * 5) fx.add('spark', b.x + (Math.random() - .5) * b.r * 1.6, b.y + (Math.random() - .5) * b.r * 1.6, {});
      if (Math.random() < dt * 1.6) fx.sound('hammer', u.x, u.y);
    }
  } else if (o.t === 'move') { moving = follow(u, dt); if (!u.path) u.ord = { t: 'idle' }; if (u.men || w.min) tgt = moving ? null : tgt; }
  else if (o.t === 'amove') {
    if (tgt && edgeDist(u, tgt) <= w.range) u.path = null;
    else if (tgt && !w.min) { if (!u.path || (u.re -= dt) <= 0) { goTo(u, tgt.x, tgt.y); u.re = 1; } moving = follow(u, dt); }
    else { if (!u.path) { if (Math.hypot(o.x - u.x, o.y - u.y) > 60 && u.bad < 4) { goTo(u, o.x, o.y); u.bad++; } else { u.ord = { t: 'idle' }; u.bad = 0; } } moving = follow(u, dt); if (moving && u.stuck === 0) u.bad = 0; }
  } else if (u.foe) { // idle and shot at from out of range: go after them
    if (u.foe.hp > 0 && u.k !== 'eng' && !w.min && sees(u.s, u.foe)) order([u], 'amove', u.foe.x, u.foe.y); u.foe = null;
  }
  if (tgt) {
    const a = Math.atan2(tgt.y - u.y, tgt.x - u.x), df = angDiff(u.tur, a); u.tur += clamp(df, -dt * 5, dt * 5);
    if (u.men || w.min) { if (!moving) u.ang += angDiff(u.ang, a) * Math.min(1, dt * 8); }
    const d = edgeDist(u, tgt); if (u.cd <= 0 && d <= w.range && !(w.min && d < w.min) && Math.abs(df) < .35) fire(u, w, tgt);
  } else u.tur += angDiff(u.tur, u.ang) * Math.min(1, dt * 3);
  if (u.men) {
    const alive = Math.max(1, Math.ceil(u.hp / u.max * u.d.men)); if (alive < u.men.length) u.men.length = alive; while (u.men.length < alive) u.men.push({ x: u.x, y: u.y });
    const sl = SLOTS, c = Math.cos(u.ang), s = Math.sin(u.ang);
    u.men.forEach((m, i) => { const [a, b] = sl[i], tx = u.x + a * c - b * s, ty = u.y + a * s + b * c, k = Math.min(1, dt * 5); m.mv = Math.hypot(tx - m.x, ty - m.y) > 1.5; m.x += (tx - m.x) * k; m.y += (ty - m.y) * k; });
  }
  if (G.t - u.hurt > 6 && u.hp < u.max) { const h = hqOf(u.s); if (h && dist(u, h) < 230) u.hp = Math.min(u.max, u.hp + dt * 9); else if (u.vet > 1) u.hp = Math.min(u.max, u.hp + dt * 1.5); }
}
const SLOTS = [[8, 0], [-1, -10], [-1, 10], [-10, -5], [-10, 6]];
function finish(b) { b.done = true; b.prog = 1; updPop(); if (b.s === 0) { fx.say(`${b.d.name} ready`, b.x, b.y); fx.sound('done'); } }
function updBld(b, dt) {
  b.flash -= dt; if (!b.done) return;
  const S = G.side[b.s];
  if (b.q.length) {
    const d = UNITS[b.q[0]]; if (b.qt > 0 || S.pop <= S.cap) b.qt += dt; // the first in line already counts towards the troop limit
    b.wait = b.qt === 0;
    if (b.qt >= d.time) {
      const k = b.q.shift(); b.qt = 0; const r = b.rally, to = r || { x: b.x + (b.s ? -1 : 1) * 20, y: b.y + (b.s ? -1 : 1) * (b.r + 60) };
      const p = nearFree(d.move, b.x + Math.sign(to.x - b.x || 1) * (b.d.w * 16 + 14), b.y + Math.sign(to.y - b.y) * (b.d.h * 16 + 14)), u = addUnit(b.s, k, p.x, p.y);
      order([u], 'move', to.x + (Math.random() - .5) * 60, to.y + (Math.random() - .5) * 40);
      if (b.s === 0) { fx.sound('ready'); fx.say(`${d.names[0]} ready`, u.x, u.y); }
    }
  }
  const w = b.d.gun; if (!w) return;
  b.cd -= dt; if ((b.scan -= dt) <= 0) { b.scan = .3; b.tgt = acquire(b, w); }
  if (b.tgt && b.tgt.hp > 0) { b.tur += clamp(angDiff(b.tur, Math.atan2(b.tgt.y - b.y, b.tgt.x - b.x)), -dt * 4, dt * 4); if (b.cd <= 0) fire(b, w, b.tgt); }
}
function step(dt) {
  if (G.over) return; G.t += dt;
  G.side.forEach((S, s) => {
    const k = s && !G.demo ? G.diff.eco : 1, dumps = G.blds.filter(b => b.s === s && b.k === 'dump' && b.done).length;
    S.rs = (BASE_SUP + S.flags * FLAG_SUP + dumps * DUMP_SUP) * k; S.rf = (BASE_FUEL + S.flags * FLAG_FUEL) * k;
    S.sup += S.rs * dt; S.fuel += S.rf * dt; S.air = Math.max(0, S.air - dt);
  });
  for (const u of G.units) if (u.hp > 0) updUnit(u, dt);
  for (const b of G.blds) if (b.hp > 0) updBld(b, dt);
  const U = G.units;
  for (let i = 0; i < U.length; i++) for (let j = i + 1; j < U.length; j++) {
    const a = U[i], b = U[j], dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r; if (dx > m || dx < -m || dy > m || dy < -m) continue;
    const d = Math.hypot(dx, dy) || .1; if (d >= m) continue;
    const p = Math.min(1.6, (m - d) * .25), wa = a.path ? .35 : .65, ma = a.men ? 1 : b.men ? .1 : 1, mb = b.men ? 1 : a.men ? .1 : 1, tw = d < 1 ? .5 : 0;
    shove(a, (-dx / d - tw) * p * wa * ma, (-dy / d) * p * wa * ma); shove(b, (dx / d + tw) * p * (1 - wa) * mb, dy / d * p * (1 - wa) * mb);
  }
  for (const s of G.shots) { s.t += dt; const k = Math.min(1, s.t / s.T); if (s.o && s.o.hp > 0) { s.x2 += (s.o.x - s.x2) * .2; s.y2 += (s.o.y - s.y2) * .2; } s.x = s.x0 + (s.x2 - s.x0) * k; s.y = s.y0 + (s.y2 - s.y0) * k; if (k >= 1) { s.dead = true; blast(s.x, s.y, s.w, s.k, s.e, s.o); } }
  G.shots = G.shots.filter(s => !s.dead);
  for (const p of G.planes) {
    p.x += Math.cos(p.a) * 330 * dt; p.y += Math.sin(p.a) * 330 * dt; p.d -= 330 * dt;
    if (p.bombs && p.d < (p.bombs - 3.5) * 42) { p.bombs--; const o = (Math.random() - .5) * 34; blast(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, { type: 'he', dmg: 150, splash: 62 }, 1, { s: p.s, b: true, hp: 1 }); fx.shake(p.x, p.y, 6); }
  }
  G.planes = G.planes.filter(p => p.d > -1500);
  for (const f of G.flags) {
    let n = [0, 0]; for (const u of U) if (dist(u, f) < 92) n[u.s]++;
    f.busy = n[0] && n[1]; if (!n[0] === !n[1]) { if (!n[0] && f.own < 0) f.cap *= 1 - dt * .1; continue; }
    const s = n[0] ? 0 : 1, dir = s ? -1 : 1, old = f.own; f.cap = clamp(f.cap + dir * dt / 9 * Math.min(2, .7 + n[s] * .3), -1, 1);
    if (f.own >= 0 && f.own !== s && f.cap * dir >= 0) f.own = -1;
    if (f.cap === dir) f.own = s;
    if (old !== f.own && !G.demo) { updPop(); if (f.own === 0) { fx.say(`${f.name} is ours`, f.x, f.y); fx.sound('done'); } else if (old === 0) fx.say(`${f.name} lost`, f.x, f.y, 1); }
  }
  if (U.some(u => u.hp <= 0)) G.units = U.filter(u => u.hp > 0);
  if (G.blds.some(b => b.hp <= 0)) G.blds = G.blds.filter(b => b.hp > 0);
  if ((G.visT -= dt) <= 0) { G.visT = .25; updVis(); updPop(); }
  for (const a of G.ai) thinkAI(a, dt);
}
