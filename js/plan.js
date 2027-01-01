// The engineer: trip planning, design checks, share codes and the simulated test flight. No browser code, so tests can run it.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js'), { PARTS, BODIES, HOME, G0, clamp } = S, esc = Math.sqrt;
const SLOTS = ['fins', 'legs', 'wheels', 'packs', 'kettles', 'sails', 'rtg', 'whip', 'dish', 'lamp', 'wings', 'delta', 'tail', 'gear', 'stamps', 'flaps', 'hose'], MOVES = ['fins', 'packs', 'kettles', 'sails', 'rtg', 'whip', 'dish', 'lamp', 'stamps', 'flaps', 'hose', 'wings', 'delta', 'tail'], TURNS = [...MOVES.filter(k => !['wings', 'delta', 'tail'].includes(k)), 'legs', 'wheels'];
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), num = (v, lo, hi) => Number.isFinite(+v) ? clamp(+v, lo, hi) : null;

// ---------- Trips ----------
// Speed needed for each leg, from the real sizes, masses and distances: transfer ellipses between round orbits, starting 200 km up.
const LEO = 200e3, circ = (b, h) => esc(b.mu / (b.R + h)), low = b => b.gas ? b.atm + 200e3 : b.atm ? Math.min(b.park, b.atm + 40e3) : b.park;
const hop = (b, h, inf) => esc(inf * inf + 2 * b.mu / (b.R + h)) - circ(b, h);       // between a low orbit and leaving with speed to spare
const ellipse = (mu, a, r) => esc(mu * (2 / r - 1 / a));
const ascent = b => b.id === 'earth' ? 9400 : 1.1 * circ(b, low(b)) + ({ venus: 19000, titan: 1500, mars: 400 }[b.id] || 0);   // the last part is a rough allowance for drag
// How much propellant a rocket still has once it is in orbit, in tonnes: what a tanker can hand over. Null if it never gets there.
function haul(design, need = ascent(BODIES[HOME])) {
  const secs = S.assemble(design), st = S.stats(design).stages, sum = l => l.reduce((a, s) => a + (s.items.some(i => PARTS[i.id].star && PARTS[i.id].fuel) ? 0 : s.fuel) + (s.kn && !S.KB(s).F ? s.kn * s.kf : 0), 0);
  const pad = S.stats(design, 1).stages[0]; if (!pad || !(pad.F > pad.mass * G0)) return null;      // never leaves the pad
  for (let i = 0; i < st.length; i++) { let used = 0; for (const b of st[i].burns) { if (b.dv >= need) return Math.max(0, sum(secs.slice(i)) - used - b.m0 * (1 - Math.exp(-need * b.md / b.F))); need -= b.dv; used += b.md * b.t; } }
  return null;
}
const CROSS = 6e6;                      // 1% of light speed, there and stopped again
function trip(id, o = {}) {                 // o: land, back
  const E = BODIES[HOME], b = BODIES.find(q => q.id === id) || E, legs = [{ k: 'up', name: 'Climb to orbit', dv: 9400, body: HOME }]; if (b === E) return legs;
  if (b.star) {                          // another star: any speed gets you there, more gets you there sooner
    const l = o.land; legs.push({ k: 'cross', name: `Cross to ${b.name}`, dv: CROSS, body: b.i });
    if (l) { legs.push({ k: 'land', name: 'Land', dv: b.atm ? 200 : 1.13 * circ(b, low(b)), body: b.i, air: !!b.atm }); if (o.back) legs.push({ k: 'off', name: 'Take off again', dv: ascent(b), body: b.i }); }
    if (o.back) legs.push({ k: 'cross', name: 'Cross back home', dv: CROSS, body: b.i }); return legs;
  }
  const the = (b.id === 'moon' ? 'the ' : '') + b.name, sun = BODIES[0]; let out, arrive;
  if (b.parent === HOME) { const r = E.R + LEO, a = (r + b.a) / 2; out = ellipse(E.mu, a, r) - circ(E, LEO); arrive = Math.abs(esc(E.mu / b.a) - ellipse(E.mu, a, b.a)); }
  else { const P = b.parent ? BODIES[b.parent] : b, a = (E.a + P.a) / 2; out = hop(E, LEO, Math.abs(ellipse(sun.mu, a, E.a) - esc(sun.mu / E.a))); arrive = Math.abs(ellipse(sun.mu, a, P.a) - esc(sun.mu / P.a)); if (P !== b) arrive = Math.abs(esc(arrive ** 2 + 2 * P.mu / b.a) - esc(P.mu / b.a)); }
  const stop = hop(b, low(b), arrive), air = !!b.atm && !b.gas, land = o.land && !b.gas;
  legs.push({ k: 'out', name: `Leave for ${the}`, dv: out, body: HOME });
  if (!(land && air && !o.back)) legs.push({ k: 'stop', name: `Slow into orbit`, dv: stop, body: b.i });
  if (land) { legs.push({ k: 'land', name: 'Land', dv: air ? b.id === 'mars' ? 700 : 100 : 1.13 * circ(b, low(b)), body: b.i, air }); if (o.back) legs.push({ k: 'off', name: 'Take off again', dv: ascent(b), body: b.i }); }
  if (o.back) legs.push({ k: 'home', name: 'Head home', dv: stop, body: b.i });
  return legs;
}
// Spend a design's stages on the legs, in order, and see where it runs out.
function fit(design, legs) {
  const st = S.stats(design).stages, left = st.map(s => s.dv), out = []; let i = 0;
  for (const l of legs) {
    let need = l.dv; const used = []; let weak = 0;
    while (need > 0.5 && i < st.length) {
      if (left[i] < 0.5) { i++; continue; }
      const n = Math.min(need, left[i]), s = st[i], b = BODIES[l.body], g = b.mu / b.R ** 2; used.push({ stage: i, dv: n });
      if (l.k === 'land' || l.k === 'off') { const z = s.burns[s.burns.length - 1], ve = z.F / z.md, m = Math.min(s.mass, s.end * Math.exp(left[i] / ve)), w = z.F / (m * g); if (n > 60 && w < 1.2) weak = weak ? Math.min(weak, w) : w; }
      left[i] -= n; need -= n; if (left[i] < 0.5) i++;
    }
    out.push({ ...l, used, short: Math.max(0, need), weak });
  }
  return { legs: out, spare: left.reduce((a, b, k) => a + (k >= i ? b : 0), 0), short: out.reduce((a, l) => a + l.short, 0), need: legs.reduce((a, l) => a + l.dv, 0) };
}

// ---------- Checks ----------
// How far the weight sits ahead of the air's push, in rocket widths. Positive flies straight on its own.
function balance(design) {
  const full = S.assemble(design), dry = S.assemble(design); if (!full.length) return null; const a = S.aero(full); dry[0].fuel = 0; if (dry[0].kn) dry[0].kf = 0;
  const f = S.comOf(full), e = S.comOf(dry); return { full: f, empty: e, air: a.y, wide: 2 * a.R, start: (f - a.y) / (2 * a.R), end: (e - a.y) / (2 * a.R), top: S.topOf(full), bottom: full[0].y0, push: full[0].F || full[0].jet || full[0].kn ? full[0].y0 : null };
}
function advice(design, bay) {              // { bad, text, i } : i is the part it is about
  const out = [], every = S.assemble(design), secs = S.own(every), st = S.stats(design), say = (text, i = -1) => out.push({ text, i }); if (!secs.length) return out;
  const kit = S.kitOf(every), at = f => design.findIndex(f), plane = bay === 'hangar', kind = d => PARTS[d.id].kind, top = secs[secs.length - 1], n = k => secs.length - k;
  if (!plane) {
    const s0 = st.stages[0], bottom = secs[0]; bottom.items.forEach(i => { const p = PARTS[i.id]; if (p.F && p.sl < 200 && !bottom.hold) say(`${p.name} is made for space. At sea level it loses ${Math.round((1 - p.sl / p.isp) * 100)}% of its push.`, i.idx); });
    if (s0.sea >= 1.1 && s0.sea < 1.25) say(`It only pushes ${s0.sea.toFixed(2)}× its weight at liftoff, so it climbs slowly and wastes fuel. Aim for 1.3 to 1.8.`); if (s0.sea > 2.4 && !design.some(d => PARTS[d.id].soft)) say(`It pushes ${s0.sea.toFixed(1)}× its weight at liftoff. That much speed low down is lost to drag. Add fuel or limit the thrust.`);
    const B = balance(design); if (B.start < -4 && !bottom.fins) say(`The air pushes ${(-B.start).toFixed(1)} widths ahead of the weight, so it wants to flip if the engine stops low down. Fins at the bottom help.`);
    if ((B.top - B.bottom) / B.wide > 22) say('Very long and thin. Turn gently while the air is thick.');
    if (bottom.hold && s0.sea < 1.3) say('The boosters lift everything alone here. Give them more push.', at(d => d.t?.hold));
  }
  else { const W = S.aero(secs), k = W.wing === null ? 0 : (S.comOf(secs) - W.wing) / (0.25 * W.L), i = at(d => d.side?.wings || d.side?.delta); if (k < -0.5) say('The wings sit far ahead of the weight, so the nose wants to swing round. Slide them back, or put the tail further aft.', i); if (k > 1.4) say('The wings sit far behind the weight, so it is slow to lift its nose. Slide them forward.', i); }
  st.stages.forEach((s, k) => {
    const z = secs[k], e = z.items.find(i => PARTS[i.id].F); if (k && s.dv > 0 && s.twr < 0.35) say(`Stage ${k + 1} pushes only ${s.twr.toFixed(2)}× its weight. Fine far from a world, too weak to finish reaching orbit.`, e?.idx);
    if (s.peak * z.minT > 20 && z.F && !plane) say(`Stage ${k + 1} reaches ${(s.peak * z.minT).toFixed(0)} g even at its lowest throttle, which kills a crew. Use a smaller engine there.`, e?.idx);
    else if (s.peak > 6 && z.F && !plane) say(`Stage ${k + 1} reaches ${s.peak.toFixed(0)} g at full power. Throttle back near the end or limit its thrust.`, e?.idx);
    if (k && z.fuel > 1 && !z.F && !z.jet && !secs.slice(0, k + 1).some(q => q.F)) say(`Stage ${k + 1} carries fuel no engine uses.`);
  });
  for (const [k, z] of secs.entries()) if (z.fuel > 1 && !z.F && !z.jet && z !== top) say(`Stage ${k + 1} has fuel but no engine to burn it.`, z.items.find(i => PARTS[i.id].fuel)?.idx);
  for (const s of every) if (s.mate) { if (!s.command) say(`${s.mate.name} has no cabin or core, so nothing can steer it once it undocks.`, s.mate.host); if (S.across(s) > 0.5 && !plane && !S.shellIn(every)) say(`${s.mate.name} sticks out into the wind. Climb gently and keep fins at the bottom.`, s.mate.host); }
  if (every.length > secs.length && !secs.some(s => s.command)) say('Once the docked ships leave, this one has no cabin or core left.');
  const cabin = at(d => PARTS[d.id].seats), chute = design.some(d => PARTS[d.id].chutes || d.side?.packs), sh = at(d => PARTS[d.id].heat);
  if (cabin >= 0 && !plane) {
    if (!chute && !design.some(d => d.side?.legs)) say('No canopy and no legs, so the crew has no way to land.', cabin);
    else if (!chute) { const l = secs.filter(z => z.F || z.command); if (!l.slice(-2).some(z => z.legs)) say('No canopy, and the legs are on a stage that gets dropped, so the crew has no way to land.', cabin); }
    if (sh < 0 && st.dv > 9000 && !design.some(d => PARTS[d.id].soft)) say('No Cinder plate. Coming back from orbit will burn the cabin up.', cabin); else if (sh >= 0 && sh < cabin) say('The Cinder plate is above the cabin. It has to be under it.', sh);
    if (sh >= 0 && !design.slice(cabin).some(d => kind(d) === 'ring')) say('No Split ring under the cabin, so you cannot drop the rocket to come home.', cabin);
  }
  if (st.dv > 13000 && !kit.dish && !design.some(d => d.id === 'prow') && !plane && !design.some(d => d.side?.whip || d.side?.dish || d.side?.lamp)) say('No antenna. The radio only reaches near Earth.');
  if (st.dv > 9000 && kit.crewed && !kit.sun && !kit.flat && !kit.rtg && !kit.star) say('No solar panels. Batteries run flat on a long trip.', cabin);
  return out;
}

// ---------- Cleaning and sharing ----------
// Keep only what the game understands, so a pasted or old design can never break it.
function clean(list, deep = 0) {
  if (!Array.isArray(list)) return []; const out = [];
  for (const d of list.slice(0, 200)) {
    if (!d || typeof d.id !== 'string' || !own(PARTS, d.id) || PARTS[d.id].kind === 'side' || PARTS[d.id].rock) continue; const o = { id: d.id }, side = {}, t = {};
    for (const k of SLOTS) if (d.side && own(d.side, k)) { const n = Math.round(num(d.side[k], 0, PARTS[k]?.max || 6) || 0); if (n) side[k] = n; }
    if (Object.keys(side).length) o.side = side; const q = d.t && typeof d.t === 'object' ? d.t : {};
    for (const [k, lo] of [['fill', 0], ['lim', 0.4], ['kl', 0.4]]) if (q[k] !== undefined) { const v = num(q[k], lo, 1); if (v !== null && v < 1) t[k] = v; }
    if (PARTS[d.id].bay && q.load && typeof q.load === 'object') { const l = S.packed(d.id, q.load); if (Object.keys(l).length) t.load = l; }
    { const r = num(q.r, -180, 180); if (r) t.r = r; } if (q.auto && PARTS[d.id].clam) t.auto = 1; if (typeof q.nm === 'string' && q.nm.trim() && d.id === 'port') t.nm = q.nm.slice(0, 24);
    if (q.dock && typeof q.dock === 'object' && deep < 3) for (const k of [...(d.id === 'port' ? ['top'] : []), ...Array.from({ length: PARTS[d.id].berths || 0 }, (_, i) => 'b' + i)]) { const z = own(q.dock, k) && q.dock[k], l = z && clean(z.d, deep + 1); if (l && l.length) (t.dock ||= {})[k] = { n: String(z.n || 'Docked ship').slice(0, 24), d: l, ...(num(z.a, -180, 180) ? { a: num(z.a, -180, 180) } : {}), ...(typeof z.j === 'string' && z.j.length < 16 ? { j: z.j } : {}) }; }
    if (q.hold) t.hold = 1; if (q.home) t.home = 1; if (q.khome) t.khome = 1; if (/^#[0-9a-f]{6}$/i.test(q.c)) t.c = q.c; if (typeof q.kb === 'string' && own(PARTS, q.kb) && PARTS[q.kb].slot === 'kettles' && q.kb !== 'kettle') t.kb = q.kb;
    for (const [f, ks, m] of [['y', MOVES, 40], ['a', TURNS, 180]]) for (const k of ks) if (q[f] && own(q[f], k)) { const v = num(q[f][k], -m, m); if (v) (t[f] ||= {})[k] = v; }
    if (Object.keys(t).length) o.t = t; out.push(o);
  }
  return out;
}
const b64 = s => { const b = new TextEncoder().encode(s); let t = ''; for (const c of b) t += String.fromCharCode(c); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const pack = (name, design) => { const ids = [...new Set(S.every(design).map(d => d.id))].filter(id => PARTS[id].custom); return 'FARPOST1-' + b64(JSON.stringify({ n: name, d: clean(design), c: ids.map(id => { const { gone, ...q } = PARTS[id].custom; return q; }) })); };
// Reads a code. Parts from the other player's workshop get new ids from `fresh`, unless you already have the same part.
function unpack(text, fresh) {
  const m = /FARPOST1-([\w-]+)/.exec(String(text).replace(/\s+/g, '')); if (!m) return null; let o; try { o = JSON.parse(un64(m[1])); } catch { return null; } if (!o || !Array.isArray(o.d)) return null;
  const parts = [], ids = {}, same = (a, b) => ['type', 'name', 'r', 'h', 'F', 'n', 'fuel', 'colour'].every(k => String(a[k]) === String(b[k]));
  for (const q of (Array.isArray(o.c) ? o.c : []).slice(0, 60)) { if (!q || typeof q.id !== 'string' || !['tank', 'engine', 'nose', 'frame'].includes(q.type)) continue; const have = own(PARTS, q.id) && PARTS[q.id].custom; if (have && same(have, q)) { ids[q.id] = q.id; continue; }
    const c = { type: q.type, name: String(q.name || 'My part').slice(0, 24), r: num(q.r, 0.6, 5) ?? 1.85, h: num(q.h, 0.4, 40) ?? 3, F: num(q.F, 10, 90000) ?? 1000, n: num(q.n, 1, 30) ?? 1, fuel: own(S.ETYPE, String(q.fuel)) ? q.fuel : 'lift', colour: /^#[0-9a-f]{6}$/i.test(q.colour) ? q.colour : '#f6f4ee', id: fresh() }; ids[q.id] = c.id; S.makePart(c); parts.push(c); }
  const mine = (l, deep = 0) => !Array.isArray(l) ? [] : l.slice(0, 200).map(d => { if (!d || typeof d !== 'object') return null; const q = { ...d, id: own(ids, d.id) ? ids[d.id] : typeof d.id === 'string' && own(PARTS, d.id) && !PARTS[d.id].custom ? d.id : null }, k = d.t && d.t.dock; if (k && typeof k === 'object') q.t = { ...d.t, dock: deep > 2 ? null : Object.fromEntries(Object.entries(k).slice(0, 8).map(([n, z]) => [n, z && typeof z === 'object' ? { ...z, d: mine(z.d, deep + 1) } : null])) }; return q; });
  const design = clean(mine(o.d));
  return design.length ? { name: String(o.n || '').slice(0, 24), design, parts } : null;
}

// ---------- Test flight ----------
// The real flight model with the autopilot at the controls, run faster than the clock. Yields now and then so the page stays alive.
function* tryout(design) {
  const f = new S.Flight(design, null, 0, { bay: 'yard' }), log = [], marks = [], mark = (name, at = f) => marks.push({ name, t: f.met, alt: f.alt, v: f.speed }); let next = 0, peak = 0, n = 0, end = ''; f.setAuto('ascend');
  while (n++ < 3e5) {
    f.advance(1 / 30); if (f.launched) peak = Math.max(peak, f.gf);
    for (const e of f.events) { if (e.type === 'liftoff' && f.met < 5 && !marks.length) mark('Liftoff'); else if (e.type === 'stage') { if (e.a === 'Separate') mark('Stage dropped'); if (e.a === 'Drop boosters') mark('Boosters dropped'); } else if (e.type === 'call' && e.text === 'Max Q') mark('Hardest air'); else if (e.type === 'abort') end = 'It could not lift off.'; } f.events.length = 0;
    if (f.launched && f.met >= next) { log.push({ t: f.met, alt: f.alt, v: f.speed, q: f.q }); next = f.met + 2; }
    if (f.dead) { end = f.dead; break; } if (end) break; if (!f.auto && f.launched) break;
    if (f.launched && (f.met > 2400 || f.alt < 100e3 && f.vert < -60)) { end = f.maxAlt > 100e3 ? 'It reached space but not orbit, and fell back.' : 'It ran out of push and fell back.'; break; }
    if (n % 600 === 0) yield f;
  }
  const ok = f.got.includes('orbit') && !f.dead, o = f.orb; if (ok) mark('In orbit'); else if (f.launched) mark('Flight ended'); log.push({ t: f.met, alt: Math.max(0, f.alt), v: f.speed, q: f.q });
  const st = f.secs.map((s, i) => { const B = s.F ? S.burns(s, S.massOf(f.secs.slice(i))) : []; return B.reduce((a, b) => a + b.dv, 0); });
  return { ok, end: ok ? '' : end || 'It never reached orbit.', log, marks, maxQ: f.maxQ, peak, high: Math.max(f.maxAlt, f.alt), t: f.met, left: st.reduce((a, b) => a + b, 0), pe: o.pe - f.b.R, ap: o.ap - f.b.R };
}
const api = { haul, trip, fit, advice, balance, clean, pack, unpack, tryout, ascent, SLOTS, MOVES, TURNS };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Plan = api;
})(typeof self !== 'undefined' ? self : this);
