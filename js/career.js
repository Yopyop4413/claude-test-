// Career rules: money, jobs, readings and research. No browser code, so tests can run it.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js'), { BODIES, PARTS } = S, idx = id => BODIES.findIndex(b => b.id === id);
const the = b => (b.id === 'moon' ? 'the ' : '') + b.name;
const START = ['chute', 'pod', 'probe', 'shield', 'ring', 'cone', 'tankS', 'tankM', 'swift', 'fins', 'dart', 'chick', 'tankT', 'tankC', 'ringS'];
const TECH = [
  { id: 'lift', name: 'Heavy lifting', cost: 6, parts: ['heron', 'tankL', 'tankG', 'mast', 'teacup', 'ibis', 'chuteL'], d: 'Workshop: up to 12,000 kN and 2.6 m radius.' },
  { id: 'upper', name: 'Upper stages', cost: 6, parts: ['finch', 'cargo', 'flask', 'midge', 'plover', 'trunk', 'thimble', 'clam', 'hold'], d: 'Workshop: vacuum engines.' },
  { id: 'solid', name: 'Side boosters', cost: 14, parts: ['kettle', 'samovar'], d: 'Cheap push for liftoff.', need: 'lift' },
  { id: 'lander', name: 'Landers', cost: 22, parts: ['wren', 'legs', 'packs', 'perch', 'flaps'], d: 'Workshop: lander engines.', need: 'upper' },
  { id: 'dock', name: 'Docking', cost: 30, parts: ['port', 'hose', 'puffer', 'hub', 'annex', 'churn'], d: 'Join ships in orbit and share fuel.', need: 'upper' },
  { id: 'giant', name: 'Giant rockets', cost: 45, parts: ['osprey', 'gannet', 'tankW', 'tankX', 'auk', 'tankV', 'tankU', 'skua', 'albatross', 'urn', 'keg', 'ringW', 'cowl', 'griddle', 'holdW', 'churnW'], d: 'Workshop: every size and thrust.', need: 'lift' },
  { id: 'station', name: 'Living in space', cost: 60, parts: ['coach', 'lab', 'dorm', 'truss'], d: 'The lab doubles every reading.', need: 'dock' },
  { id: 'plane', name: 'Wings', cost: 8, parts: ['cockpit', 'kite', 'wings', 'tail', 'gear', 'delta', 'gull'], d: 'Planes that take off from the runway.' },
  { id: 'nuke', name: 'Nuclear engines', cost: 110, parts: ['petrel'], d: 'Workshop: nuclear engines.', need: 'giant' },
  { id: 'torch', name: 'Fusion torch', cost: 150, parts: ['condor', 'kingfisher'], d: 'An engine far stronger than the rest, and a jet that turns into a rocket.', need: 'nuke' }
];
TECH.splice(2, 0, { id: 'power', name: 'Solar power', cost: 5, parts: ['sails', 'cell', 'whip', 'stamps', 'cellS'], d: 'Keep cores awake and send readings from further away.' });
TECH.push({ id: 'far', name: 'Deep space gear', cost: 35, parts: ['dish', 'rtg'], d: 'Radio and power for the far planets.', need: 'power' }, { id: 'rover', name: 'Wheels and mining', cost: 40, parts: ['wheels', 'drill'], d: 'Drive around, and make fuel where you land.', need: 'lander' }, { id: 'stars', name: 'Star drives', cost: 180, parts: ['tern', 'jar', 'cocoon', 'visor', 'lamp', 'godwit', 'jarW', 'hushW', 'hush', 'jarX', 'frigate', 'shear'], d: 'Everything a ship needs to cross to another star.', need: 'nuke' }, { id: 'liner', name: 'Starliners', cost: 170, parts: ['cabins', 'prow', 'deck', 'holdX', 'vatS', 'vat', 'vatL', 'pelican', 'ringX', 'millX'], d: 'Giant ships that carry hundreds of paying passengers.', need: 'torch' }, { id: 'holes', name: 'Wormholes', cost: 260, parts: ['borer'], d: 'Open a wormhole, carry one mouth away, and step between the two.', need: 'stars' });
// every building has three levels. Free play, and careers from before there were levels, have them all.
const BASE = {
  hangar: { cap: [25, 80, Infinity], cost: [0, 35, 140], d: n => `Takeoffs up to ${n} t` },
  yard: { cap: [18, 45, Infinity], cost: [0, 45, 180], d: n => `Rockets of up to ${n} parts` }, pad: { cap: [200, 800, Infinity], cost: [0, 60, 250], d: n => `Launches up to ${n} t` },
  mission: { cap: [2, 4, 7], cost: [0, 40, 150], d: n => `${n} jobs at once` }, lab: { cap: [25, 60, Infinity], cost: [0, 60, 220], d: n => `Research of up to ${n} points` },
  ships: { cap: [1, 3, 10], cost: [0, 40, 160], d: n => `Radio reaches ${n === 1 ? 'its normal range' : n + '× as far'}` }, crew: { cap: [4, 12, 40], cost: [0, 30, 120], d: n => `Beds for ${n} crew` }, office: { cap: [1, 2, 3], cost: [0, 40, 150], d: n => `${n} ${n > 1 ? 'policies' : 'policy'} at once` }
};
const level = (c, k) => !c ? 2 : c.lv ? c.lv[k] ?? 2 : k === 'pad' ? c.pad ?? 2 : 2, levels = c => Object.fromEntries(Object.keys(BASE).map(k => [k, level(c, k)])), cap = (c, k) => BASE[k].cap[level(c, k)];
const says = (k, l) => BASE[k].cap[l] === Infinity ? { yard: 'Rockets of any size', pad: 'Launches any weight', hangar: 'Takeoffs at any weight', lab: 'All research' }[k] : BASE[k].d(BASE[k].cap[l].toLocaleString('en-US'));
const nextCost = (c, k) => BASE[k].cost[level(c, k) + 1];
function upgrade(c, k) { const n = nextCost(c, k); if (!n || c.money < n) return false; c.money -= n; c.lv = levels(c); c.lv[k]++; return true; }
// policies trade one thing for another
const POLICY = [{ id: 'grant', name: 'Research grants', d: 'Jobs pay 20% less, and turn that into research points.' }, { id: 'press', name: 'Press tour', d: 'Jobs pay 10% less and earn twice the trust.' }, { id: 'reuse', name: 'Mend and reuse', d: 'Jobs pay 10% less. Dropped stages that fall back to Earth are fished out for 40% of their price.' }, { id: 'sell', name: 'Sell the data', d: 'Readings give 30% fewer points and $3M for each one lost.' }];
const on = (c, id) => !!(c.pol || []).includes(id), cutOf = c => 1 - (on(c, 'grant') ? 0.2 : 0) - (on(c, 'press') ? 0.1 : 0) - (on(c, 'reuse') ? 0.1 : 0), left = (c, j) => Math.max(0, Math.round(j.pay * cutOf(c)) - j.adv);
function policy(c, id) { const p = c.pol ||= []; if (p.includes(id)) c.pol = p.filter(q => q !== id); else if (p.length >= cap(c, 'office')) return false; else p.push(id); return true; }
const trust = (c, d) => { c.rep = Math.max(0, Math.min(100, (c.rep ?? 20) + d)); };
const FAR = { earth: 1, moon: 3, venus: 5, mars: 6, mercury: 8, jupiter: 8, io: 11, europa: 11, ganymede: 10, saturn: 11, titan: 13, sun: 4, ceres: 8, callisto: 10, enceladus: 13, uranus: 14, neptune: 16, triton: 18, pluto: 18, proxima: 40, proxd: 44, proxb: 50, barnard: 44, barnd: 46, barnb: 46, barnc: 46, barne: 48, trappist: 60, trapb: 62, trapc: 62, trapd: 64, trape: 72, trapf: 66, trapg: 66, traph: 66 };
const WHERE = { pad: ['on the ground', 0.8], ground: ['on the ground', 6], low: ['low in the air', 2.5], high: ['high in the air', 3.5], near: ['in low space', 5], far: ['in deep space', 5], sample: ['from the soil', 8] };
const fare = (from, to, n) => Math.round(0.7 * n * Math.max(FAR[BODIES[from].id] || 40, FAR[BODIES[to].id] || 40));      // what passengers pay, by how far they were taken
const situation = f => f.landed ? (f.body === S.HOME ? 'pad' : 'ground') : f.b.atm && f.alt < f.b.atm ? (f.alt < f.b.H * 2 ? 'low' : 'high') : f.alt < f.b.R * 0.4 ? 'near' : 'far';
const PAY = v => Math.round(v * 0.6 / 5) * 5;
const fresh = () => ({ money: 100, points: 0, tech: [], read: {}, taken: [], offers: [], done: 0, n: 0, t: 0, rep: 20, pol: [], lv: { yard: 0, hangar: 0, pad: 0, mission: 0, lab: 0, ships: 0, crew: 0, office: 0 } });
const unlocked = c => new Set([...START, ...TECH.filter(t => c.tech.includes(t.id)).flatMap(t => t.parts)]);
const canMake = (c, q) => {                    // is this workshop part allowed yet?
  const h = id => c.tech.includes(id), big = h('giant'), r = big ? 5 : h('lift') ? 2.6 : 1.9, F = big ? 90000 : h('lift') ? 12000 : 1500;
  if (q.r > r) return `Up to ${r} m radius for now.`; if (q.type !== 'engine') return ''; if (q.F > F) return `Up to ${F.toLocaleString('en-US')} kN for now.`;
  const t = { vac: 'upper', land: 'lander', nuke: 'nuke' }[q.fuel]; return t && !h(t) ? `Needs ${TECH.find(k => k.id === t).name} research.` : '';
};
const locked = (c, id) => { const p = PARTS[id]; return p.custom ? canMake(c, p.custom) : unlocked(c).has(id) ? '' : 'Needs research.'; };
function research(c, id) { const t = TECH.find(q => q.id === id); if (!t || c.tech.includes(id) || c.points < t.cost || t.cost > cap(c, 'lab') || t.need && !c.tech.includes(t.need)) return false; c.points -= t.cost; c.tech.push(id); return true; }
// what a reading here is worth, or 0 if it was already taken
function worth(c, f, kind = situation(f)) { const k = f.b.id + ':' + kind; const left = 1 - (c.read[k] || 0); return left <= 0 || (f.data || []).some(d => d.k === k) ? 0 : +(left * (1 + 0.1 * (f.skill?.scientist || 0)) * WHERE[kind][1] * FAR[f.b.id] * (f.secs.some(s => (s.mate ? s.mate.s.secs : [s]).some(q => q.items.some(i => i.id === 'lab'))) ? 2 : 1)).toFixed(1); }
// Readings ride along until they are sent home by radio (half value) or brought back (all of it).
function bank(c, f, home) { let sum = 0; for (const d of f.data) { const had = c.read[d.k] || 0, to = home ? 1 : 0.5; if (to > had) { sum += d.full * (to - had); c.read[d.k] = to; } d.sent = true; } if (home) f.data = []; if (on(c, 'sell') && sum) { c.money += Math.round(sum * 0.3 * 3); sum *= 0.7; } c.points = +(c.points + sum).toFixed(1); return +sum.toFixed(1); }
const unsent = (c, f) => +(f.data || []).reduce((a, d) => a + d.full * Math.max(0, 0.5 - (c.read[d.k] || 0)), 0).toFixed(1);
function read(c, f, kind = situation(f)) { const v = worth(c, f, kind), k = f.b.id + ':' + kind; if (v) (f.data ||= []).push({ k, full: +(v / (1 - (c.read[k] || 0))).toFixed(2) }); return { v, text: `Reading ${WHERE[kind][0]}, ${the(f.b)}` }; }
// ---- jobs
function makeJob(c) {
  const R = Math.random, lvl = c.done, pick = a => a[Math.floor(R() * a.length)], id = 'j' + ++c.n;
  const worlds = ['moon', ...(lvl > 6 ? ['mars', 'venus'] : []), ...(lvl > 9 ? ['mercury', 'jupiter'] : []), ...(lvl > 12 ? ['io', 'europa', 'ganymede', 'titan', 'saturn', 'callisto', 'ceres'] : []), ...(lvl > 16 ? ['enceladus', 'uranus', 'neptune', 'triton', 'pluto'] : []), ...(c.tech.includes('stars') ? ['proxb', 'proxd', 'barnb', 'barne', 'trape', 'trapf'] : [])], solid = worlds.filter(w => !BODIES[idx(w)].gas);
  const kinds = [...(lvl < 4 ? ['alt'] : []), ...(lvl > 0 ? ['orbit', 'home'] : []), ...(lvl > 2 ? ['fly', 'dock'] : []), ...(lvl > 3 ? ['round', 'drop', 'walk'] : []), ...(c.tech.includes('rover') ? ['drive', 'mine'] : []), ...(c.tech.includes('plane') ? ['air', 'air'] : []), ...(lvl > 1 ? ['polar'] : []), ...(c.tech.includes('upper') && lvl > 1 ? ['sat', 'haul'] : []), ...(c.tech.includes('dock') && lvl > 3 ? ['station', 'stock', 'rescue', 'grab', 'milk'] : []), ...(c.tech.includes('dock') && c.tech.includes('rover') ? ['rock'] : []), ...(lvl > 1 ? ['stay'] : []), ...(lvl > 2 ? ['snap'] : []), ...(c.tech.includes('upper') && c.tech.includes('power') && lvl > 3 ? ['high'] : [])], k = pick(kinds), w = pick(worlds), s = pick(solid), far = q => 0.55 + 0.45 * FAR[q];
  if (k === 'alt') { const n = [30, 60, 90, 120, 180, 250][Math.min(5, lvl + Math.floor(R() * 4))]; return { id, k, n, pay: PAY(45 + Math.round(n * 0.3)), text: `Fly higher than ${n} km` }; }
  if (k === 'orbit') { const lo = 160 + Math.floor(R() * 8) * 40, hi = lo + 120; return { id, k, lo, hi, pay: PAY(150 + Math.round(lo * 0.12)), text: `Park a ship in Earth orbit, all of it between ${lo} and ${hi} km` }; }
  if (k === 'air') { const n = 20 + 10 * Math.floor(R() * 9), h = 4 + Math.floor(R() * 7); return R() < 0.5 ? { id, k, n, h: 0, pay: PAY(90 + n), text: `Fly a plane ${n} km out, then land it back on the runway` } : { id, k, n: 0, h, pay: PAY(80 + h * 8), text: `Take a plane above ${h} km, then land it back on the runway` }; }
  if (k === 'polar') return { id, k, pay: PAY(260), text: 'Orbit Earth over both poles' };
  if (k === 'sat') { const v = R() < 0.4 ? 'earth' : w, q = pick(v === 'earth' ? ['sat', 'sky', 'card', 'gaze', 'power'] : ['sat', 'far', 'power', 'card', 'mend', ...(BODIES[idx(v)].gas ? [] : ['map'])]); return { id, k, w: v, want: q, pay: PAY(Math.round((250 + 6 * S.LOADS[q].c) * (v === 'earth' ? 0.7 : far(v)))), text: `Let a ${S.LOADS[q].name} go in orbit around ${the(BODIES[idx(v)])}` }; }
  if (k === 'haul') { const n = 1 + Math.floor(R() * 3); return { id, k, w: s, n, pay: PAY(Math.round((600 + 70 * n) * far(s))), text: `Unload ${n > 1 ? n + ' Mail crates' : 'a Mail crate'} on ${the(BODIES[idx(s)])}` }; }
  if (k === 'station') { const n = 3 + Math.floor(R() * 3); return { id, k, n, pay: PAY(260 + 130 * n), text: `Join ${n} ships into a station in Earth orbit` }; }
  if (k === 'stock') { const n = 2 + Math.floor(R() * 3); return { id, k, n, pay: PAY(260 + 50 * n), text: `Dock in Earth orbit and hand over ${n} Mail crates` }; }
  if (k === 'milk') { const n = 10 * (1 + Math.floor(R() * 4)); return { id, k, n, pay: PAY(280 + 7 * n), text: `Pump ${n} t of propellant from one ship to another in Earth orbit` }; }
  if (k === 'rescue') { const v = lvl > 8 && R() < 0.4 ? 'moon' : 'earth'; return { id, k, w: v, pay: PAY(v === 'moon' ? 1400 : 620), text: `Rescue a courier stranded in orbit around ${the(BODIES[idx(v)])}, and bring them home` }; }
  if (k === 'grab') return { id, k, pay: PAY(420), text: 'Dock with a space rock' };
  if (k === 'rock') { const n = 2 + Math.floor(R() * 4); return { id, k, n, pay: PAY(480 + 60 * n), text: `Mine ${n} t of fuel from a space rock` }; }
  if (k === 'stay') { const n = 1 + Math.floor(R() * Math.min(3, 1 + lvl / 4)), d = [3, 7, 14, 30][Math.floor(R() * 4)]; return { id, k, n, d, pay: PAY(170 + 70 * n + 4 * d), text: `Keep ${n > 1 ? n + ' couriers' : 'a courier'} in Earth orbit for ${d} days` }; }
  if (k === 'snap') return { id, k, w, pay: PAY(Math.round(350 * far(w))), text: `Take a photo from close to ${the(BODIES[idx(w)])}` };
  if (k === 'high') { const n = 10 + 5 * Math.floor(R() * 5); return { id, k, n, pay: PAY(300 + 4 * n), text: `Let a Pocket satellite go in an Earth orbit that stays above ${n},000 km` }; }
  if (k === 'home') return { id, k, pay: PAY(170), text: 'Reach orbit, then bring the cabin home in one piece' };
  if (k === 'dock') return { id, k, pay: PAY(260), text: 'Dock two ships in space' };
  if (k === 'fly') return { id, k, w, pay: PAY(Math.round(330 * far(w))), text: `Fly a ship close to ${the(BODIES[idx(w)])}` };
  if (k === 'round') return { id, k, w, pay: PAY(Math.round(420 * far(w))), text: `Go into orbit around ${the(BODIES[idx(w)])}` };
  if (k === 'drop') return { id, k, w: s, pay: PAY(Math.round(640 * far(s))), text: `Land cargo on ${the(BODIES[idx(s)])}` };
  if (k === 'drive') return { id, k, w: s, pay: PAY(Math.round(700 * far(s))), text: `Drive 1 km on ${the(BODIES[idx(s)])}` };
  if (k === 'mine') return { id, k, w: s, pay: PAY(Math.round(780 * far(s))), text: `Make 10 t of fuel on ${the(BODIES[idx(s)])}` };
  return { id, k, w: s, pay: PAY(Math.round(720 * far(s))), text: `Walk on ${the(BODIES[idx(s)])}` };
}
function offers(c) { for (let i = 0; c.offers.length < (c.slots || 4) && i < 40; i++) { const j = makeJob(c); j.pay = Math.round(j.pay * (0.9 + (c.rep ?? 20) / 200) / 5) * 5; if (![...c.offers, ...c.taken].some(q => q.text === j.text || q.k === j.k && ['orbit', 'dock', 'home', 'polar', 'air', 'station', 'stock', 'rescue', 'grab', 'milk', 'rock', 'stay', 'high'].includes(j.k))) c.offers.push(j); } return c.offers; }
function take(c, id, t) { const i = c.offers.findIndex(j => j.id === id); if (i < 0 || c.taken.length >= cap(c, 'mission')) return false; const j = c.offers.splice(i, 1)[0]; j.t = t; j.adv = Math.round(j.pay * 0.2); c.money += j.adv; c.taken.push(j); offers(c); return true; }
function drop(c, id) { const j = c.taken.find(q => q.id === id); if (!j) return; c.money -= j.adv; trust(c, -4); c.taken = c.taken.filter(q => q !== j); offers(c); }
function met(j, f, walking) {
  if (f.t - f.met < j.t && f.t < j.t + 1) return false; const o = f.orb, on = j.w ? f.b.id === j.w : f.body === S.HOME, after = f.t - f.met >= j.t - 1;   // launched after the job was taken
  switch (j.k) {
    case 'sat': return on && !f.landed && f.others.some(o => (o.s.role ? o.s.role === S.LOADS[j.want || 'sat'].role : !j.want || j.want === 'sat' ? o.name.startsWith('Pocket satellite') : false) && o.s.t - (o.s.met || 0) >= j.t - 1 && o.s.body === f.body && !o.s.landed && orbits(o.s)); case 'station': return on && !f.landed && f.joined >= j.n && f.t >= j.t && !f.thrusting && o.pe > f.b.floor;
    case 'high': return f.others.some(o => o.name.startsWith('Pocket satellite') && o.s.t - (o.s.met || 0) >= j.t - 1 && o.s.body === S.HOME && !o.s.landed && orbits(o.s) && S.orbit(o.s, BODIES[S.HOME].mu).pe - BODIES[S.HOME].R > j.n * 1e6);
    case 'milk': return after && on && !f.landed && Math.abs(f.gave || 0) >= j.n - 0.01;
    case 'rescue': return f.body === S.HOME && f.landed && f.crew.includes(j.who); case 'grab': return f.t >= j.t && f.kit.rock > 0; case 'rock': return f.t >= j.t && f.kit.rock > 0 && f.made >= j.n;
    case 'stay': return after && on && !f.landed && !f.thrusting && f.crew.length >= j.n && f.met >= j.d * 86400 && o.pe > f.b.floor; case 'snap': return after && !!f.snaps?.[j.w];
    case 'haul': return after && f.landed && on && (f.given?.[j.w] || 0) >= j.n; case 'stock': return after && on && !f.landed && (f.given?.dock || 0) >= j.n;
    case 'air': return after && on && f.landed && f.prone && f.onRunway && f.maxAlt > Math.max(300, j.h * 1e3) && (f.far || 0) >= j.n * 1e3; case 'polar': return after && on && !f.landed && !f.thrusting && o.pe > f.b.floor && isFinite(o.ap) && Math.abs(o.inc - Math.PI / 2) < 0.14;
    case 'alt': return after && on && f.alt > j.n * 1e3; case 'dock': return !!f.mated && f.t >= j.t; case 'fly': return after && on;
    case 'orbit': return after && on && !f.landed && !f.thrusting && o.pe - f.b.R > j.lo * 1e3 && o.ap - f.b.R < j.hi * 1e3; case 'home': return after && on && f.landed && f.got.includes('orbit') && f.secs.some(s => s.items.some(i => PARTS[i.id].seats));
    case 'round': return after && on && !f.landed && !f.thrusting && isFinite(o.ap) && o.ap < f.b.soi && o.pe > f.b.floor; case 'ferry': return after && (f.ferried?.[idx(j.w)] || 0) >= j.n; case 'drop': return after && on && f.landed && f.secs.some(s => s.cargo); case 'walk': return on && !!walking; case 'drive': return after && on && f.landed && Math.abs(f.odo) >= 1000; case 'mine': return after && on && f.made >= 10;
  }
}
const orbits = s => { const o = S.orbit(s, BODIES[s.body].mu); return o.pe > BODIES[s.body].floor && isFinite(o.ap) && o.ap < (BODIES[s.body].soi || Infinity); };
function check(c, f, walking) { if (f.dead || !f.launched) return []; const d = c.taken.filter(j => met(j, f, walking)); for (const j of d) { j.got = left(c, j); c.money += j.got; if (on(c, 'grant')) c.points = +(c.points + j.pay * 0.2 / 9).toFixed(1); c.done++; trust(c, on(c, 'press') ? 8 : 4); } if (d.length) { c.taken = c.taken.filter(j => !d.includes(j)); offers(c); } return d; }
// what telescopes and cameras in orbit add to every finished job
const extras = (fleet, t) => ({ points: 2 * Math.min(5, S.sats(fleet, 'gaze', null, t).length), money: S.sats(fleet, 'card', null, t).slice(0, 5).reduce((a, r) => a + snapPay(r.s.body), 0) }), snapPay = b => Math.round(8 * Math.min(6, 0.55 + 0.45 * (FAR[BODIES[b].id] || 40)));
const salvage = f => f.paid === 0 ? 0 : S.valueOf(f.secs);          // everything that comes home is worth its full price, less the fuel; a ship that never cost anything pays nothing back
// the stage or boosters a 'debris' event let go of, when they are on their way back down to Earth
const fallen = (f, e) => { if (f.paid === 0 || f.body !== S.HOME || f.trip || !f.launched || f.orb.pe >= f.b.floor) return 0; if (e.kettles) { const p = PARTS[e.kb]; return e.kettles * (S.cost(p) - S.fuelCost(p)); } return e.sec ? S.valueOf([e.sec]) : 0; };
const share = c => on(c, 'reuse') ? 0.4 : 0, fished = (f, e, c) => fallen(f, e) * share(c);
// ---- crew
const JOBS = { pilot: 'Pilot', scientist: 'Scientist', engineer: 'Engineer' }, DOES = { pilot: 'Turns the ship faster', scientist: 'Better readings', engineer: 'Mines fuel faster' };
const FIRST = 'Ada Bo Cleo Dov Edie Finn Gus Hana Ines Jory Kit Lena Milo Nell Otis Pia Quinn Rosa Sol Tove Uma Vic Wren Yara Zeke'.split(' '), LAST = 'Airey Bellweather Cubby Dispatch Express Franks Goodpost Hopper Inkwell Lettering Mailer Overnight Parcel Postlewait Quill Ribbon Stamper Tracker Waxman Zipp'.split(' ');
const recruit = (list, job) => { const R = a => a[Math.floor(Math.random() * a.length)]; let name; for (let i = 0; i < 60; i++) { name = R(FIRST) + ' ' + R(LAST); if (!list.some(q => q.name === name)) break; } return { id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), name, job: job || R(Object.keys(JOBS)), xp: 0 }; };
const stars = q => [2, 8, 16, 32, 64].filter(n => q.xp >= n).length;
const skills = list => { const s = {}; for (const q of list) s[q.job] = Math.max(s[q.job] || 0, 1 + stars(q)); return s; };
const earned = f => 1 + (f.got.includes('orbit') ? 2 : 0) + BODIES.reduce((a, b) => a + (f.been['V' + b.i] && b.i !== S.HOME ? Math.ceil(FAR[b.id] / 2) : 0) + (f.been['L' + b.i] && b.i !== S.HOME ? FAR[b.id] : 0), 0);
const api = { fare, extras, snapPay, FAR, BASE, POLICY, level, levels, cap, says, nextCost, upgrade, on, left, policy, trust, bank, unsent, JOBS, DOES, recruit, stars, skills, earned, TECH, START, fresh, unlocked, canMake, locked, research, situation, worth, read, offers, take, drop, check, salvage, fallen, share, fished, the, idx };
if (typeof module !== 'undefined') module.exports = api; root.Career = api;
})(typeof window !== 'undefined' ? window : globalThis);
