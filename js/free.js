// Free play: challenges with medals, random deliveries, and rules you can bend. No browser code, so tests can run it.
(function (root) {
'use strict';
const S = root.Sim || require('./sim.js'), C = root.Career || require('./career.js'), { BODIES, HOME } = S;
const n1 = v => (+v.toFixed(1)).toLocaleString('en-US'), clock = s => s < 3600 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${n1(s / 3600)} h`, tons = v => `${n1(v)} t`, days = v => `${n1(v)} days`, kms = v => `${n1(v)} km`, ms = v => `${v.toFixed(2)} m/s`;
const seen = f => Object.keys(f.been || {}).filter(k => k[0] === 'V' && +k.slice(1) !== HOME && BODIES[+k.slice(1)].parent >= 0).length;
const inOrbit = f => { const o = f.orb; return f.body === HOME && !f.landed && !f.thrusting && !f.trip && isFinite(o.ap) && o.pe > f.b.floor && o.ap < f.b.soi; };
const flat = f => f.landed && f.prone && f.onRunway && f.run?.up;      // a plane, stopped on the runway after a real flight
// v: the result if it counts right now, else null. now: how it is going so far. low: less is better. m: bronze, silver, gold.
const LIST = [
  { id: 'quick', name: 'Express mail', d: 'Get to Earth orbit fast.', low: 1, m: [540, 390, 250], u: clock, v: f => f.run.orbit?.met, now: f => f.run.orbit ? null : f.met },
  { id: 'light', name: 'Letter post', d: 'Get to Earth orbit with the lightest rocket you can. Weighed at liftoff.', low: 1, m: [400, 100, 28], u: tons, v: f => f.run.orbit && f.run.m0, now: f => f.run.m0 },
  { id: 'heavy', name: 'Bulk post', d: 'Get the most weight into Earth orbit.', m: [100, 1000, 5000], u: tons, v: f => f.run.orbit?.m, now: f => f.mass },
  { id: 'gentle', name: 'Handle with care', d: 'Get to Earth orbit without squashing the crew. Your highest g counts.', low: 1, m: [4, 3, 1.8], u: v => `${v.toFixed(1)} g`, v: f => f.run.orbit?.g, now: f => f.run.g },
  { id: 'aim', name: 'Doorstep delivery', d: 'Come back from orbit and land close to the launch pad.', low: 1, m: [100, 20, 2], u: kms, v: f => f.run.orbit && f.landed && f.body === HOME ? Math.hypot(...S.siteOf(f.here)) / 1e3 : null, now: f => f.run.orbit && f.body === HOME ? Math.hypot(...S.siteOf(f.here)) / 1e3 : null },
  { id: 'soft', name: 'Fragile', d: 'Touch down on the Moon as softly as you can.', low: 1, m: [4, 1.6, 0.8], u: ms, v: f => f.run.moon?.v, now: f => f.body === 2 && !f.landed ? f.air.v : null },
  { id: 'moon', name: 'Moon and back', d: 'Land on the Moon and come home, quickly.', low: 1, m: [12, 7, 4], u: days, v: f => f.run.moon && f.landed && f.body === HOME ? f.met / 86400 : null, now: f => f.met / 86400 },
  { id: 'thin', name: 'Moon on a diet', d: 'Land on the Moon with the lightest rocket you can. Weighed at liftoff.', low: 1, m: [3000, 900, 300], u: tons, v: f => f.run.moon && f.run.m0, now: f => f.run.m0 },
  { id: 'tour', name: 'Long round', d: 'Visit as many worlds as you can in one flight. Flying close counts.', m: [2, 4, 7], u: v => `${v} world${v === 1 ? '' : 's'}`, v: seen, now: seen },
  { id: 'crates', name: 'Mars depot', d: 'Unload Mail crates on Mars in one flight.', m: [1, 4, 10], u: v => `${v} crate${v === 1 ? '' : 's'}`, v: f => f.given?.mars, now: f => f.given?.mars || 0 },
  { id: 'drive', name: 'Rural route', d: 'Drive far on another world.', m: [1, 5, 20], u: kms, v: f => f.body !== HOME && f.landed ? Math.abs(f.odo) / 1e3 : null, now: f => f.body !== HOME ? Math.abs(f.odo) / 1e3 : null },
  { id: 'hub', name: 'Sorting center', d: 'Join as many ships as you can into one station.', m: [3, 6, 10], u: v => `${v} ships`, v: f => !f.landed && f.joined > 1 ? f.joined : null, now: f => f.joined || 1 },
  { id: 'fast', name: 'Low and fast', d: 'Fly a plane fast below 1 km, then land it on the runway.', m: [250, 340, 450], u: v => `${Math.round(v * 3.6).toLocaleString('en-US')} km/h`, v: f => flat(f) ? f.run.low : null, now: f => f.run.low || null },
  { id: 'high', name: 'Air mail', d: 'Take a plane high up, then land it on the runway.', m: [10, 18, 100], u: kms, v: f => flat(f) ? f.maxAlt / 1e3 : null, now: f => f.secs.some(s => s.wing) ? f.maxAlt / 1e3 : null },
  { id: 'glide', name: 'Silent night', d: 'Shut the engines off up high and glide a plane to the runway without them.', m: [1, 3, 8], u: kms, v: f => flat(f) ? f.run.cut : null, now: f => f.run.cut || null }
];
const byId = id => LIST.find(q => q.id === id), MEDAL = ['No medal', 'Bronze', 'Silver', 'Gold'];
const medal = (q, v) => v == null ? 0 : q.m.filter(m => q.low ? v <= m : v >= m).length;
const RANKS = [[0, 'Trainee'], [4, 'Letter carrier'], [10, 'Courier'], [18, 'Route captain'], [28, 'Postmaster'], [40, 'Postmaster general'], [45, 'Legend of Farpost']];
const points = best => LIST.reduce((a, q) => a + medal(q, best[q.id]), 0), rank = n => RANKS.filter(r => n >= r[0]).pop()[1];
const RULES = [{ id: 'fuel', name: 'Endless fuel', d: 'Engines, thrusters and batteries never run down. Side boosters still burn out.', easy: 1 }, { id: 'tough', name: 'Tough ships', d: 'Wind, heat and hard turns do no damage, and landings can be five times harder.', easy: 1 }, { id: 'wear', name: 'Breakdowns', d: 'Things go wrong on the way. Fix them before they cost you the ship.' }];
const fresh = () => ({ best: {}, pin: null, rules: {}, far: 0, won: 0, post: null, firm: null });
// random deliveries use the jobs from careers, with everything researched and no money
const LEVELS = [['Close to home', 3], ['Planets', 10], ['Anywhere', 17]];
function board(p) { const c = p.post ||= { ...C.fresh(), tech: C.TECH.map(t => t.id).filter(k => k !== 'stars'), lv: undefined }; c.done = LEVELS[p.far][1]; C.offers(c); return c; }
function level(p, i) { p.far = i; const c = board(p); c.offers = []; board(p); }
// every step of a flight: remember what the challenges ask about
function track(f) {
  if (!f.launched || f.dead) return; const r = f.run ||= { m0: f.mass, g: 0 }; if (r.m0 == null) r.m0 = f.mass;
  if (f.landed) { if (f.body === 2 && !r.moon && f.hit != null) r.moon = { v: f.hit }; return; }
  if (!r.orbit) r.g = Math.max(r.g, f.gf); if (!r.orbit && inOrbit(f)) r.orbit = { met: f.met, m: f.mass, g: r.g };
  if (f.body !== HOME || !f.secs.some(s => s.wing)) return;
  if (!f.rolling && f.agl > 100) r.up = 1; if (f.thrusting) r.cut = 0; else if (!r.cut) r.cut = f.alt / 1e3;
  if (f.alt < 1000 && !f.rolling) r.low = Math.max(r.low || 0, f.air.v);
}
const counts = f => !!f.run && f.launched && !f.dead && !f.easy && !f.placed;
function check(p, f) {                  // new personal bests: [{ q, v, m, was }]
  if (!counts(f)) return []; const out = []; for (const q of LIST) { const v = q.v(f), b = p.best[q.id]; if (v == null || !isFinite(v) || !medal(q, v) || b != null && (q.low ? v >= b - 1e-6 : v <= b + 1e-6)) continue; p.best[q.id] = v; out.push({ q, v, m: medal(q, v), was: medal(q, b) }); } return out;
}
function deliver(p, f, walking) { if (!p.post || f.placed) return []; const d = C.check(p.post, f, walking); p.won += d.length; if (d.length) board(p); return d; }
const next = (q, b) => { const m = medal(q, b); return m > 2 ? null : [MEDAL[m + 1], q.m[m]]; };
const api = { LIST, RULES, LEVELS, MEDAL, byId, medal, points, rank, fresh, board, level, track, check, deliver, counts, next };
if (typeof module !== 'undefined') module.exports = api; root.Free = api;
})(typeof window !== 'undefined' ? window : globalThis);
