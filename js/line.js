// The Starline: ships of your own design that fly a timetable between Earth and your bases, with people, crates and satellites. No browser code, so tests can run it.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js'), C = root.Career || require('./career.js'), F = root.Firm || require('./firm.js'), P = root.Plan || require('./plan.js'), { BODIES, PARTS, LOADS, HOME } = S;
const DAY = 86400, STAY = 5 * DAY, TURN = DAY, MOST = 8, PART = 1 / 3, /* regular service pays a third of a special trip */ ROOMS = [10, 30, 60, 100], EVERY = [0, 7, 30, 90, 180, 365], body = w => BODIES.find(b => b.id === w), crate = role => Object.values(LOADS).find(q => q.role === role), lines = c => c.lines ||= [];
// one way, in days: half an ellipse round the Sun, or the fast way with a drive that can push for days
function days(w, quick) {
  const b = body(w), E = BODIES[HOME]; if (b.i === HOME) return 0.2; if (b.parent === HOME) return quick ? 1.5 : 3.5;
  const p = b.parent ? BODIES[b.parent] : b, a = (E.a + p.a) / 2, t = Math.PI * Math.sqrt(a ** 3 / BODIES[0].mu) / DAY; return quick ? Math.min(t, 8 * t ** 0.56) : t;
}
const places = BODIES.filter(b => b.parent >= 0).map(b => b.id), far = w => body(w).star !== BODIES[HOME].star, AWAY = [0, 3650, 9125, 18250, 36500], oftens = w => far(w) ? AWAY : EVERY;
// to another star and back: the same sums as when you fly it yourself, with everybody asleep on the way
function cross(d, w, land, own, kit, st, top, mill) {
  const no = why => ({ why }), b = body(w), up = P.fit(d, P.trip('earth')), z = st[st.length - 1], e = z.burns[z.burns.length - 1]; if (up.short > 1) return no('It runs out of fuel on the way up from Earth.');
  const ve = e.F / e.md, left = z.end * (Math.exp(Math.min(z.dv, up.spare) / ve) - 1), crew = Math.min(kit.seats, 3), f = new S.Flight(d, null, 0); f.place(HOME, false); f.secs = [f.secs[f.secs.length - 1]]; f.secs[0].fuel = Math.min(f.secs[0].fuel, left); f.crew = Array(crew).fill('x'); f.guests = 0;
  const q = f.crossing(b.i, !mill), bad = q.need.find(n => !n.ok); if (bad) return no(bad.fix); if (!q.ok) return no('It has too little fuel to cross to that star.');
  const spare = ve * Math.log((z.end + f.secs[0].fuel * (top.items.some(i => PARTS[i.id].quick) ? 0.15 : 0.02)) / z.end), legs = P.trip(w, { land, back: true }).filter(l => l.k === 'land' || l.k === 'off'), down = legs.reduce((a, l) => a + (mill && l.k === 'off' ? 0 : l.dv), 0); if (spare < down + (d.some(q => PARTS[q.id].chutes || q.side?.chutes) ? 0 : 500)) return no(land && !mill ? 'It has no fuel left to land there and come home. Add a Liner fuel mill.' : land ? 'It has no fuel left to land.' : 'It has no fuel or parachute left to land on Earth.');
  if (land && e.F / (z.mass * b.mu / b.R ** 2) < 1) return no('Its engine is too weak to land there and take off again.');
  return { days: q.T / DAY, people: Math.min(kit.guests, Math.max(0, kit.beds - crew)), asleep: kit.beds - crew };
}
// can this design fly the trip, there and back, and what does one flight cost?
function look(d0, w, land) {
  const d = P.clean(d0), b = body(w), no = why => ({ ok: false, why }); if (!d.length) return no('Pick a ship.'); if (!b || b.parent < 0) return no('Pick a world to fly to.');
  const secs = S.assemble(d), own = S.own(secs), kit = S.kitOf(own), st = S.stats(d).stages, top = own[own.length - 1], quick = d.some(q => PARTS[q.id].quick), mill = kit.millX > 0 && land, chutes = d.some(q => PARTS[q.id].chutes || q.side?.chutes);
  if (own.some(s => s.gear) || d.some(q => q.side?.gear)) return no('Planes can’t fly a line.'); if (!kit.crewed && !kit.probe) return no('It has nobody and nothing to steer it.'); if (!st.length || !(st[0].sea >= 1.05)) return no('It is too heavy to lift off.');
  if (land && b.gas) return no('There is no ground there.'); if (land && !top.items.some(i => i.side?.legs)) return no('The part that lands needs legs.');
  const bay = d.reduce((a, q) => a + (PARTS[q.id].bay || 0), 0), all = S.valueOf(own), kept = own.filter(s => s === top || s.home).reduce((a, s) => a + S.valueOf([s.khome ? s : { ...s, kgone: true }]), 0), lost = all - kept > 0.05, fixed = S.priceOf(d) * 0.01 + Math.max(0, all - kept);
  if (far(w)) { const x = cross(d, w, land, own, kit, st, top, mill); return x.why ? no(x.why) : { ok: true, far: true, quick, mill, seats: kit.seats, bay, price: S.priceOf(d), worth: all, lost, flight: +(S.burnOf(d) + fixed).toFixed(1), ...x }; }
  const legs = P.trip(w, { land, back: true }), cut = legs.findIndex(l => l.k === 'off'), there = P.fit(d, mill ? legs.slice(0, cut) : legs); if (there.short > 1) return no(`It runs out of fuel. It needs ${Math.round(there.short).toLocaleString('en-US')} m/s more${land ? ', or a Liner fuel mill to fill up there' : ''}.`);
  if (there.legs.some(l => l.weak && l.weak < 1)) return no('Its engine is too weak to land there.');
  const end = st[st.length - 1].dv, rest = legs.slice(cut).reduce((a, l) => a + l.dv, 0); if (mill && rest > end) return no('Even with full tanks, it can’t get home from there.');
  if (!chutes && (mill ? end - rest : there.spare) < 500) return no('It has no fuel or parachute left to land on Earth.');
  const need = there.need, burn = S.burnOf(d) * Math.min(1, need / Math.max(1, need + there.spare));
  return { ok: true, quick, mill, days: days(w, quick), people: kit.guests, seats: kit.seats, bay, price: S.priceOf(d), worth: all, flight: +(burn + fixed).toFixed(1), lost };
}
// A line takes a wormhole when one mouth is by Earth and the other where the line is going. r.hole: days one way through it; f.w: the way a ship that is out took. Tickets for a trip of a day cost a quarter.
const way = (r, f) => (f ? f.w ?? r.way : r.hole ?? r.way) * DAY, CHEAP = 0.25, cut = (r, f) => f.w < r.way ? CHEAP : 1, kin = (a, b) => a === b || BODIES[a].parent === b || BODIES[b].parent === a || BODIES[a].parent === BODIES[b].parent && BODIES[a].parent !== BODIES[a].star;
function shortcuts(c, links) {              // links: [{ a, b, name }], the worlds the two mouths of each open wormhole go round. Returns the lines that changed.
  const home = i => i === HOME || BODIES[i].parent === HOME, out = [];
  for (const r of lines(c)) {
    const w = body(r.w).i; let best = null; for (const l of links) for (const [a, b] of [[l.a, l.b], [l.b, l.a]]) { if (!home(a) || home(w) && !home(b)) continue; const d = b === w ? 0.5 : kin(b, w) ? 2 : BODIES[b].star === BODIES[w].star && far(r.w) ? 40 : 0; if (d && d < r.way && (!best || d < best.d)) best = { d, name: l.name }; }
    const was = r.hole || null, now = best ? best.d : null; if (was !== now) { if (now) { r.hole = now; r.via = best.name; } else { delete r.hole; delete r.via; } out.push({ r, was, now, name: best?.name }); }
  }
  return out;
}
const round = r => 2 * way(r) + (r.b ? STAY : DAY) + TURN, gap = r => Math.max(r.every * DAY, round(r) / r.n), rooms = p => ROOMS[F.level(p) - 1], post = (c, r) => F.posts(c).find(p => p.id === r.b);
const riders = (c, r) => { const p = post(c, r); return r.people && p ? Math.round(Math.min(r.cap, rooms(p)) * Math.min(1, gap(r) / (7 * DAY))) : 0; };
function open(c, o, t) {                     // o: d, name, w, b, every, people, crates, sat, want
  if (lines(c).length >= MOST) return { why: `${MOST} lines is the most you can run.` }; const p = o.b ? F.posts(c).find(q => q.id === o.b) : null, w = p ? p.w : o.w, q = look(o.d, w, !!p); if (!q.ok) return q; if (!p && !o.sat) return { why: 'Pick a satellite to carry, or a base to fly to.' };
  if (o.sat && q.bay < crate(o.sat).n) return { why: 'It needs a cargo hold to carry satellites.' }; if (p && !o.sat && !(o.people && q.people) && !(o.crates && q.bay)) return { why: 'It has no room for passengers or crates. Add a Passenger deck or a cargo hold.' };
  const cost = F.price(c, q.price); if (c.money < cost) return { why: `It costs $${Math.round(cost)}M and you have $${Math.round(c.money)}M.` };
  const r = { id: 'l' + ++c.n, d: P.clean(o.d), ship: o.name, name: `${p ? p.name : C.the(body(w))} line`, w, b: p?.id || null, n: 1, every: o.every || 0, people: !!p && !!o.people, crates: !!p && !!o.crates, sat: o.sat || null, want: o.want || 1, cap: q.people, seats: q.seats, bay: q.bay, way: q.days, far: !!q.far, cost: q.flight, worth: q.worth, on: true, why: '', next: t, free: t, out: [], up: [], back: [], stay: 0, runs: 0, made: 0 };
  F.pay(c, -cost, `Ship for the ${r.name}`); if (c.lineT === undefined) c.lineT = t; lines(c).push(r); pads(c); return { r };
}
const grow = (c, r) => { const q = F.price(c, look(r.d, r.w, !!r.b).price || 0); if (!q || c.money < q || r.n >= 6) return false; r.n++; F.pay(c, -q, `Ship for the ${r.name}`); return true; };
function shut(c, r) { if (r.out.length) return 0; const v = +(r.worth * (1 - 0.1 * F.has(c, 'shop')) * r.n).toFixed(1); c.lines = lines(c).filter(q => q !== r); F.pay(c, v, `Sold the ships of the ${r.name}`); return v; }
const travel = c => lines(c).flatMap(r => [...r.up, ...r.out.flatMap(f => f.crew)]);            // couriers with a ticket, or on their way
// what happens next on a line, and when
function next(r) {
  let best = null; for (const f of r.out) { const t = f.t + (f.k === 0 ? way(r, f) : f.k === 1 ? way(r, f) + (r.b ? STAY : DAY) : 2 * way(r, f) + (r.b ? STAY : DAY)); if (!best || t < best.t) best = { t, f, k: f.k + 1 }; }
  if (r.on && r.out.length < r.n) { const t = Math.max(r.next, r.free); if (!best || t < best.t) best = { t, k: 0 }; } return best;
}
// Every line has a pad of its own: the same number at the space center and at its base. The striped pad at a base is the player's.
const SPOTS = Array.from({ length: MOST }, (_, i) => [130 + (i % 4) * 85, i < 4 ? -330 : -420]), ROOM = 45, metres = (a, u, w) => S.angle(a, u) * body(w).R;
function pads(c) {
  for (const r of lines(c)) {
    if (!r.slot) r.slot = SPOTS.findIndex((_, i) => !lines(c).some(q => q.slot === i + 1)) + 1; const p = post(c, r); if (r.pad || !p) continue;
    const b = body(r.w), E = S.east(p.u), N = S.cross3(E, p.u), at = (o, x, z) => S.unit(S.add(S.add(o, E, x / b.R), N, z / b.R)), taken = [p.pad, ...lines(c).filter(q => q.b === r.b && q.pad).map(q => q.pad)]; let best = null;
    for (let i = 0; i < 90; i++) { const a = i * 2.4, d = 95 + i * 1.5, o = at(p.u, Math.cos(a) * d, Math.sin(a) * d); if (taken.some(q => metres(q, o, r.w) < ROOM)) continue; const h = [[0, 0], [11, 0], [-11, 0], [0, 11], [0, -11]].map(([x, z]) => S.rawHeight(b, ...at(o, x, z))), k = Math.max(...h) - Math.min(...h) + (b.sea && Math.min(...h) < 2 ? 1e3 : 0); if (!best || k < best.k - 0.05) best = { k, o }; }
    r.pad = best.o;
  }
}
// Bring every line up to time t. have(kind, world) says how many of those satellites still work there.
// frozen: you are crossing to another star yourself. Lines around the Sun wait for you, ships between the stars fly on.
function run(c, t, have = () => 0, frozen = false) {
  pads(c); const out = [], all = lines(c); if (!all.length) { c.lineT = t; return out; } const from = c.lineT ?? t; if (t < from) return out;
  const hold = frozen ? t - from : t - from - 730 * DAY; if (hold > 0) { for (const r of all) if (!r.far) { r.next += hold; r.free += hold; for (const f of r.out) f.t += hold; } }        // nobody runs a timetable for centuries: after a very long time away they pick it up again
  const sent = {}; for (let i = 0; i < 2e4; i++) {
    let e = null; for (const r of all) { const q = next(r); if (q && q.t <= t && (!e || q.t < e.t)) e = { ...q, r }; } if (!e) break; const { r, f } = e, p = post(c, r), at = Math.max(e.t, 0), home = F.price(c, r.cost);
    const gain = (n, text) => { r.made = +(r.made + n).toFixed(1); return n > 0 ? F.earn(c, n, text, true) : F.pay(c, n, text, true); }, say = (k, o) => out.push({ k, r, p, t: at, ...o });
    if (r.b && !p && r.on) { r.on = false; r.why = 'The base is closed.'; say('stop'); if (e.k === 0) continue; }
    if (e.k === 0) {                           // off they go
      if (!r.b && have(r.sat, r.w) + (sent[r.sat + r.w] || 0) + r.out.length * 1 >= r.want) { r.next = at + (r.far ? 365 : 1) * DAY; r.why = 'All satellites are up.'; continue; }
      if (c.money < home) { if (r.why !== 'money') say('money'); r.why = 'money'; r.next = at + (r.far ? 365 : 1) * DAY; continue; }
      r.why = ''; gain(-home, `${r.name}, flights`); const beds = p ? F.beds(p) - p.who.length + r.back.length : 0, crew = r.up.slice(0, Math.max(0, Math.min(r.seats, beds))); r.up = r.up.filter(q => !crew.includes(q)); r.out.push({ t: at, k: 0, n: riders(c, r), crew, w: r.hole ?? r.way }); r.next = at + gap(r);
    } else if (e.k === 1) {                    // at the far end
      f.k = 1; if (p) F.feed(c, at); let room = r.bay;
      if (r.sat && have(r.sat, r.w) + (sent[r.sat + r.w] || 0) < r.want && room >= crate(r.sat).n) { const k = F.price(c, crate(r.sat).c); if (c.money >= k) { gain(-k, `${r.name}, satellites`); room -= crate(r.sat).n; sent[r.sat + r.w] = (sent[r.sat + r.w] || 0) + 1; say('sat', { kind: r.sat, i: have(r.sat, r.w) + sent[r.sat + r.w] - 1 }); } }
      if (p) {
        if (r.crates) { const l = F.level(p); let n = 0, v = 0; while (n < room && F.wants(p)) { v += Math.round(F.worth(p) * PART) - LOADS.crate.c; p.food += 1; p.got++; n++; } if (n) { gain(v, `${r.name}, crates`); p.low = 0; if (F.level(p) > l) say('grew', { title: F.title(p) }); } f.crates = n; }
        if (f.n) { gain(Math.round(C.fare(HOME, body(r.w).i, f.n) * PART * cut(r, f)), `${r.name}, passengers`); } const back = r.stay; r.stay = f.n; f.n = Math.min(back, r.cap);
        const in0 = f.crew.slice(0, Math.max(0, F.beds(p) - p.who.length + r.back.filter(q => p.who.includes(q)).length)); let free = r.seats; for (const q of in0) p.who.push(q); const left = f.crew.filter(q => !in0.includes(q)); free -= left.length;
        const go = r.back.filter(q => p.who.includes(q)).slice(0, Math.max(0, Math.min(free, p.who.length - 1))); for (const q of go) F.leave(c, p, q); r.back = r.back.filter(q => !go.includes(q) && p.who.includes(q)); f.crew = [...left, ...go]; if (in0.length) say('moved', { who: in0 }); if (go.length) say('boards', { who: go });
      }
    } else if (e.k === 2) f.k = 2;
    else {                                     // home again
      r.out = r.out.filter(q => q !== f); r.free = at + TURN; r.runs++; if (f.n && p) gain(Math.round(C.fare(body(r.w).i, HOME, f.n) * PART * cut(r, f)), `${r.name}, passengers`); if (f.crew.length) say('home', { who: f.crew });
    }
  }
  c.lineT = t; return out;
}
const soon = c => lines(c).map(next).filter(Boolean).reduce((a, q) => Math.min(a, q.t), Infinity), there = c => lines(c).filter(r => r.b && r.out.some(f => f.k === 1));
const api = { DAY, EVERY, MOST, ROOMS, days, places, look, lines, open, grow, shut, pads, SPOTS, shortcuts, CHEAP, travel, far, oftens, next, run, soon, there, gap, round, rooms, riders, post };
if (typeof module !== 'undefined') module.exports = api; root.Line = api;
})(typeof window !== 'undefined' ? window : globalThis);
