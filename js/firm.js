// A company of your own in free play: customers, contracts without deadlines, big projects, and things in space that keep paying. No browser code, so tests can run it.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js'), C = root.Career || require('./career.js'), { BODIES, PARTS, HOME } = S, idx = id => BODIES.findIndex(b => b.id === id);
const CLIENTS = [
  { id: 'radio', name: 'Brightwater Radio', d: 'Satellites and pictures', k: ['sat', 'high', 'polar', 'snap', 'orbit'] },
  { id: 'parcel', name: 'Nana’s Parcels', d: 'Crates to far places', k: ['haul', 'drop', 'stock'] },
  { id: 'trip', name: 'Long Lunch Travel', d: 'Trips for paying guests', k: ['alt', 'home', 'stay', 'fly', 'round', 'walk', 'ferry'] },
  { id: 'dig', name: 'Pebble and Daughter', d: 'Mining and wheels', k: ['mine', 'rock', 'grab', 'drive'] },
  { id: 'dock', name: 'Harbor Works', d: 'Stations, fuel and rescues', k: ['dock', 'station', 'milk', 'rescue'] },
  { id: 'wing', name: 'Seagull Air', d: 'Planes', k: ['air'] }
];
const client = id => CLIENTS.find(q => q.id === id), whose = k => (CLIENTS.find(q => q.k.includes(k)) || CLIENTS[0]).id;
// big projects: one step after another, with a bonus at the end
const PLANS = [
  { id: 'air', name: 'Radio for everyone', who: 'radio', need: 1, bonus: 500, steps: [{ k: 'sat', w: 'earth', pay: 180, text: 'Let a Pocket satellite go in orbit around Earth' }, { k: 'polar', pay: 260, text: 'Orbit Earth over both poles' }, { k: 'high', n: 20, pay: 380, text: 'Let a Pocket satellite go in an Earth orbit that stays above 20,000 km' }] },
  { id: 'hotel', name: 'The first hotel', who: 'trip', need: 3, bonus: 900, steps: [{ k: 'station', n: 3, pay: 650, text: 'Join 3 ships into a station in Earth orbit' }, { k: 'stay', n: 1, d: 3, pay: 250, text: 'Keep a courier in Earth orbit for 3 days' }, { k: 'stay', n: 3, d: 14, pay: 440, text: 'Keep 3 couriers in Earth orbit for 14 days' }] },
  { id: 'eyes', name: 'Eyes in the sky', who: 'radio', need: 4, bonus: 1200, steps: [{ k: 'sat', w: 'earth', want: 'sky', pay: 260, text: 'Let a Weather eye go in orbit around Earth' }, { k: 'sat', w: 'moon', want: 'map', pay: 520, text: 'Let a Map maker go in orbit around the Moon' }, { k: 'sat', w: 'mars', want: 'far', pay: 1000, text: 'Let a Long ear go in orbit around Mars' }] },
  { id: 'gas', name: 'Fuel stop', who: 'dig', need: 5, bonus: 1000, steps: [{ k: 'grab', pay: 420, text: 'Dock with a space rock' }, { k: 'rock', n: 3, pay: 660, text: 'Mine 3 t of fuel from a space rock' }, { k: 'milk', n: 20, pay: 420, text: 'Pump 20 t of propellant from one ship to another in Earth orbit' }] },
  { id: 'moon', name: 'Moon branch office', who: 'parcel', need: 6, bonus: 1500, steps: [{ k: 'round', w: 'moon', pay: 500, text: 'Go into orbit around the Moon' }, { k: 'haul', w: 'moon', n: 2, pay: 1100, text: 'Unload 2 Mail crates on the Moon' }, { k: 'drive', w: 'moon', pay: 900, text: 'Drive 1 km on the Moon' }] },
  { id: 'mars', name: 'Mars branch office', who: 'parcel', need: 10, bonus: 4000, steps: [{ k: 'sat', w: 'mars', pay: 900, text: 'Let a Pocket satellite go in orbit around Mars' }, { k: 'haul', w: 'mars', n: 3, pay: 2200, text: 'Unload 3 Mail crates on Mars' }, { k: 'mine', w: 'mars', pay: 2400, text: 'Make 10 t of fuel on Mars' }] },
  { id: 'rings', name: 'The ring cruise', who: 'trip', need: 14, bonus: 8000, steps: [{ k: 'snap', w: 'saturn', pay: 2500, text: 'Take a photo from close to Saturn' }, { k: 'round', w: 'titan', pay: 3200, text: 'Go into orbit around Titan' }, { k: 'walk', w: 'titan', pay: 5200, text: 'Walk on Titan' }] },
  { id: 'liner', name: 'The starliner', who: 'trip', need: 16, bonus: 15000, steps: [{ k: 'ferry', w: 'moon', n: 50, pay: 1500, text: 'Let 50 passengers off on the Moon in one trip' }, { k: 'ferry', w: 'mars', n: 100, pay: 4000, text: 'Let 100 passengers off on Mars in one trip' }, { k: 'ferry', w: 'proxb', n: 100, pay: 20000, text: 'Let 100 passengers off on Proxima b, at another star' }] }
];
const plan = id => PLANS.find(q => q.id === id);
const BUY = [
  { id: 'shop', name: 'Your own workshop', d: ['Rockets cost 10% less', 'Rockets cost 20% less', 'Rockets cost 30% less'], cost: [300, 900, 2500] },
  { id: 'ads', name: 'Sign painters', d: ['5 offers at once, 5% better pay', '6 offers at once, 10% better pay', '7 offers at once, 15% better pay'], cost: [250, 800, 2200] },
  { id: 'net', name: 'Recovery team', d: ['Get 20% back for stages that fall to Earth', 'Get 40% back for stages that fall to Earth', 'Get 60% back for stages that fall to Earth'], cost: [200, 700, 1800] },
  { id: 'safe', name: 'Insurance', d: ['Get 30% back for a lost ship', 'Get 60% back for a lost ship', 'Get 90% back for a lost ship'], cost: [200, 600, 1600] }
];
const SIZES = [[0, 'Garage'], [1500, 'Corner shop'], [6000, 'Depot'], [20000, 'Head office'], [60000, 'Household name']];
const has = (c, id) => c.buy[id] || 0, size = c => SIZES.filter(s => c.sum >= s[0]).length - 1;
function found(name, best) { const c = { ...C.fresh(), lv: undefined, money: 250, done: 2, sum: 0, jobs: 0, debt: 0, name, buy: {}, fans: { [best]: 2 }, did: [], plan: null, book: [], tech: C.TECH.map(t => t.id).filter(k => k !== 'stars'), slots: 4 }; note(c, 250, 'Your savings'); offers(c); return c; }
function note(c, n, text, add) { if (Math.abs(n) < 0.05) return; const o = add && c.book.find(q => q.text === text); if (o) { o.n = +(o.n + n).toFixed(1); return; } c.book.unshift({ n: +n.toFixed(1), text }); c.book.length = Math.min(c.book.length, 14); }
function pay(c, n, text, add) { c.money = +(c.money + n).toFixed(1); note(c, n, text, add); }        // add: one running line in the books, for things that happen again and again
function offers(c) {                    // every offer gets its customer, and good customers pay more
  c.slots = 4 + has(c, 'ads'); C.offers(c); for (const j of c.offers) if (!j.who0) { j.who0 = whose(j.k); j.pay = Math.round(j.pay * (1 + 0.05 * has(c, 'ads') + 0.08 * (c.fans[j.who0] || 0)) / 5) * 5; } return c.offers;
}
const price = (c, n) => +(n * (1 - 0.1 * has(c, 'shop'))).toFixed(1);
const salvage = (f, c) => C.salvage(f) * (1 - 0.1 * has(c, 'shop'));            // full price, less the fuel
const share = c => 0.2 * has(c, 'net'), fished = (f, e, c) => C.fallen(f, e) * (1 - 0.1 * has(c, 'shop')) * share(c);
const cover = (c, n) => +(n * 0.3 * has(c, 'safe')).toFixed(1);
function buy(c, id) { const q = BUY.find(b => b.id === id), l = has(c, id), n = q?.cost[l]; if (!n || c.money < n) return false; c.buy[id] = l + 1; pay(c, -n, q.name); offers(c); return true; }
function borrow(c) { if (c.debt > 0 || c.money >= 150) return false; c.debt = 200; pay(c, 200, 'Loan from the bank'); return true; }
// big projects
function stepIn(c, t) { const p = plan(c.plan.id), j = { ...p.steps[c.plan.i], id: 'p' + ++c.n, t, adv: 0, prog: p.id, who0: p.who }; c.taken.push(j); return j; }
const ready = (c, p) => !c.plan && !c.did.includes(p.id) && c.jobs >= p.need;
function begin(c, id, t) { const p = plan(id); if (!p || !ready(c, p) || c.taken.length >= 7) return null; c.plan = { id, i: 0 }; return stepIn(c, t); }
function take(c, id, t) { const j = c.offers.find(q => q.id === id); if (!C.take(c, id, t)) return null; offers(c); note(c, j.adv, `Paid ahead by ${client(j.who0).name}`); return j; }
function drop(c, id) { const j = c.taken.find(q => q.id === id); if (!j) return; const m = c.money; if (j.prog) { c.taken = c.taken.filter(q => q !== j); c.plan = null; } else C.drop(c, id); note(c, c.money - m, 'Handed a contract back'); offers(c); }
// ----- bases -----
// You start one by leaving a courier on another world. They live on Mail crates. Nobody starves: a hungry base just stops paying and growing.
const DAYS = 25, LEVELS = [[0, 'Camp'], [4, 'Outpost'], [12, 'Station'], [26, 'Town']], NAMES = ['Red Kettle', 'Dusty Corner', 'Larder Rock', 'Long Shadow', 'Pebble Inn', 'Quiet Bay', 'Second Breakfast', 'Lantern Hill', 'Far Larder', 'Tin Roof', 'Slow Morning', 'Windowsill'];
const posts = c => c.posts ||= [], level = p => LEVELS.filter(l => p.got >= l[0]).length, most = p => level(p) * 4, beds = p => level(p) * 2, title = p => LEVELS[level(p) - 1][1], rate = w => 0.55 + 0.45 * (C.FAR[w] || 40);
const feed = (c, t) => { for (const p of posts(c)) { p.food = Math.max(0, p.food - Math.max(0, t - p.t) / 86400 / DAYS * p.who.length); p.t = Math.max(p.t, t); } return posts(c); };
const lasts = p => p.food * DAYS / p.who.length, wants = p => Math.max(0, Math.round(most(p) - p.food)), gap = (a, u, w) => S.angle(a, u) * BODIES[idx(w)].R;
const near = (c, w, u, d = Infinity) => posts(c).filter(p => p.w === w).map(p => ({ p, d: Math.min(gap(p.u, u, w), gap(p.pad, u, w)) })).filter(q => q.d <= d).sort((a, b) => a.d - b.d)[0] || null;
// what they pay for the next crate: half as much again if the shelves are empty, less if you leave it far away
const worth = (p, d = 0) => !wants(p) ? 0 : Math.round(150 * rate(p.w) * (p.food < 0.5 ? 1.5 : 1) * (d < 1e4 ? 1 : Math.max(0.5, 1 - (d - 1e4) / 4e5)));
function earn(c, n, text, add) { const was = size(c), r = { got: n, back: 0, grew: null }; pay(c, n, text, add); c.sum += n; if (c.debt > 0) { r.back = Math.min(c.debt, Math.round(n / 2)); c.debt -= r.back; pay(c, -r.back, 'Paid back to the bank', add); } if (size(c) > was) r.grew = SIZES[size(c)][1]; return r; }
// flat ground close by, for ships to come down on
function flat(w, u, ship) {
  const b = BODIES[idx(w)], E = S.east(u), N = S.cross3(E, u), at = (o, x, z) => S.unit(S.add(S.add(o, E, x / b.R), N, z / b.R)); let best = null;
  for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 75 + i * 2, o = at(u, Math.cos(a) * r, Math.sin(a) * r); if (ship && S.angle(o, ship) * b.R < 40) continue; const h = [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].map(([x, z]) => S.rawHeight(b, ...at(o, x, z))), k = Math.max(...h) - Math.min(...h) + (b.sea && Math.min(...h) < 2 ? 1e3 : 0); if (!best || k < best.k - 0.05) best = { k, o }; }
  return best.o;
}
// leave someone on the ground: a new base, or one more pair of hands at the one next door
// the ship that brought them stays clear of the houses: they build 45 m north of it, where nothing is planned on the south side
const site = (w, u, ship) => { const b = BODIES[idx(w)]; if (!ship || S.angle(u, ship) * b.R > 70) return u; const E = S.east(ship), N = S.cross3(E, ship), n = S.unit(S.add(ship, N, -45 / b.R)); return b.sea && S.rawHeight(b, ...n) < 2 ? u : n; };
function settle(c, w, u, q, t, name, ship) {
  feed(c, t); const n = near(c, w, u, 2e3); if (n) { if (n.p.who.length >= beds(n.p)) return null; n.p.who.push(q); n.p.food += 1; return { p: n.p, got: 0 }; }
  const p = { id: 'b' + ++c.n, w, name, u: u = site(w, u, ship), pad: flat(w, u, ship), who: [q], got: 0, food: 1, t }; posts(c).push(p); (c.aim ||= {})[w] = p.id; if (c.did.includes('base ' + w)) return { p, got: 0, first: true };
  c.did.push('base ' + w); return { p, first: true, ...earn(c, Math.round(200 * rate(w) / 5) * 5, `First base on ${C.the(BODIES[idx(w)])}`) };
}
function leave(c, p, id) { p.who = p.who.filter(q => q !== id); if (p.who.length) return true; c.posts = c.posts.filter(q => q !== p); if (c.aim?.[p.w] === p.id) c.aim[p.w] = posts(c).find(q => q.w === p.w)?.id || null; return false; }
// a crate was unloaded somewhere: the nearest base on that world comes and gets it
function supply(c, w, u, t) {
  feed(c, t); const n = posts(c).filter(p => wants(p)).length ? posts(c).filter(p => p.w === w && wants(p)).map(p => ({ p, d: Math.min(gap(p.u, u, w), gap(p.pad, u, w)) })).sort((a, b) => a.d - b.d)[0] : null; if (!n) { const f = near(c, w, u); return f && { p: f.p, d: f.d, got: 0, full: true }; }
  const { p, d } = n, v = worth(p, d), l = level(p); p.food += 1; p.got++; return { p, d, up: level(p) > l ? title(p) : null, ...earn(c, v, `Supplies for ${p.name}`) };
}
const goal = (c, w) => c ? posts(c).find(p => p.w === w && p.id === c.aim?.[w]) || null : null, fresh = c => NAMES.find(n => !posts(c).some(p => p.name === n)) || `Base ${posts(c).length + 1}`;
const upkeep = (c, t) => feed(c, t).reduce((a, p) => a + (p.food > 0 ? 15 * level(p) : 0), 0);
// what you have out there pays a little each time you finish a contract, so there is never a clock to watch
const WORTH = { sat: [4, 10, 'Satellites'], hub: [25, 4, 'Stations'], mine: [18, 6, 'Mines on other worlds'] };
const PAYS = { relay: 4, far: 6, power: 4, map: 5, sky: 6, gaze: 9, mend: 4 }, earns = s => s.role === 'card' ? C.snapPay(s.body) : PAYS[s.role] || 4;
const orbits = s => { const b = BODIES[s.body], o = S.orbit(s, b.mu); return !s.landed && !s.trip && o.pe > b.floor && isFinite(o.ap) && o.ap < (b.soi || Infinity); };
const things = s => s.secs.flatMap(q => q.items), drills = s => things(s).some(i => i.id === 'drill' || i.id === 'millX' || i.side?.drill);
function owned(fleet) {
  const n = { sat: 0, hub: 0, mine: 0, pay: 0 }, each = []; for (const r of fleet) { const s = r.s; if (s.placed || s.lost || s.dead || s.line) continue; if ((s.role || r.name.startsWith('Pocket satellite')) && orbits(s)) { n.sat++; each.push(earns(s)); } else if (s.landed && s.body !== HOME && drills(s)) n.mine++; else if (S.isStation(r) && orbits(s) && s.secs.some(q => q.mate)) n.hub++; } n.pay = each.sort((a, b) => b - a).slice(0, WORTH.sat[1]).reduce((a, b) => a + b, 0); return n;
}
const rent = n => Object.entries(WORTH).reduce((a, [k, [v, top]]) => a + (k === 'sat' ? n.pay : v * Math.min(top, n[k])), 0);
// contracts done by this flight: [{ j, got, rent, bonus, next, grew }]
function check(c, f, walking, fleet) {
  if (f.placed || f.dead || !f.launched) return []; const out = [];
  for (const j of C.check(c, f, walking)) {
    const was = size(c), r = { j, got: j.got, rent: rent(owned(fleet)) + upkeep(c, f.t), bonus: 0, next: null, grew: null }; note(c, j.got, `${client(j.who0).name}: ${j.text}`); c.jobs++; c.fans[j.who0] = Math.min(5, +((c.fans[j.who0] || 0) + 0.5).toFixed(1));
    if (r.rent) pay(c, r.rent, 'From what you own out there');
    if (j.prog && c.plan) { const p = plan(j.prog); if (++c.plan.i >= p.steps.length) { r.bonus = p.bonus; pay(c, p.bonus, `Finished: ${p.name}`); c.did.push(p.id); c.plan = null; } else r.next = stepIn(c, f.t); }
    c.sum += j.pay + r.rent + r.bonus; if (c.debt > 0) { const n = Math.min(c.debt, Math.round((j.got + r.rent + r.bonus) / 2)); c.debt -= n; pay(c, -n, 'Paid back to the bank'); r.back = n; }
    if (size(c) > was) { r.grew = SIZES[size(c)][1]; } out.push(r);
  }
  if (out.length) offers(c); return out;
}
const api = { site, flat, PAYS, earn, earns, CLIENTS, PLANS, BUY, SIZES, WORTH, client, plan, has, size, found, offers, price, salvage, share, fished, cover, buy, borrow, ready, begin, take, drop, owned, rent, check, pay, LEVELS, posts, level, most, beds, title, feed, lasts, wants, near, worth, settle, leave, supply, goal, fresh, upkeep };
if (typeof module !== 'undefined') module.exports = api; root.Firm = api;
})(typeof window !== 'undefined' ? window : globalThis);
