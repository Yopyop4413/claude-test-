// Flight school: ten missions with a briefing, live coaching, checkpoints and stars. The screens are in main.js.
// A step: t what to do, why, aim what to point at, ok when it is done, tip live advice, dir a marker on the flight display,
// by a button that does it for you, card a page to read first, save a checkpoint, on something to set up.
(root => {
const S = Sim, { PARTS, BODIES, unit, add, mul, dot, len, cross3, clamp, xyz } = S, DEG = 180 / Math.PI;
const D = (...a) => a.map(q => typeof q === 'string' ? { id: q } : q), km = m => UI.km(m), nm = id => PARTS[id].name;
const TAB = { nose: 'Nose', command: 'Command', cargo: 'Cargo and safety', shield: 'Cargo and safety', ring: 'Cargo and safety', tank: 'Tanks', engine: 'Engines', side: 'On the side' };
const high = f => f.orb.e >= 1 ? 1e12 : f.orb.ap - f.b.R, lowest = f => f.orb.pe - f.b.R, up = (f, H) => !H.yard && f.launched && !f.dead;
const orbits = (f, H) => up(f, H) && !f.landed && f.orb.pe > f.b.floor, key = k => `<kbd>${k === '.' ? '. period' : k === ',' ? ', comma' : k}</kbd>`;
const picks = id => [`[data-p=${id}]`, `[data-tab="${TAB[PARTS[id].kind]}"]`], put = (id, t, why, ok) => ({ t: t || `Add a <b>${nm(id)}</b>.`, why, aim: picks(id), ok: ok || ((f, H) => H.has(id) || !H.yard) });

// The autopilot's own idea of where to point and how hard to push, asked of a copy, so the ship itself does not move.
function ghost(f, mode, mem) {
  const c = Object.create(f), none = () => {}; Object.assign(c, { events: [], said: {}, input: {}, auto: mode, autoStep: mem.step || 0, autoN: mem.n ||= f.secs.length, track: mem.track, thr: f.thr, warp: 0 });
  for (const k of ['stage', 'autoStage', 'setWarp', 'openShell', 'openChute', 'setAuto', 'planNode']) c[k] = none;
  try { c.pilot(0.05); } catch { return null; } mem.step = c.autoStep; mem.track = c.track; const dir = c.heading(); return { dir: dir.every(isFinite) ? dir : f.nose, thr: c.thr, done: c.auto !== mode };
}
// A patient way down for beginners: never faster than a twelfth of the height, and it takes the sideways drift out on the way.
function descent(f) {
  const s = f.secs[0], full = s.F * (s.lim ?? 1) / f.mass || 1, g = f.b.mu / len(xyz(f)) ** 2, w = xyz(f.air), flat = add(w, f.up, f.vert * -1), want = clamp(f.agl / 12, 1.4, 60), A = add(mul(f.up, Math.max(0.3 * g, g + want / 12 + (-f.vert - want) * 0.5)), flat, -0.3), tilt = len(add(A, f.up, -dot(A, f.up))), lift = dot(A, f.up), most = lift * (f.agl < 25 ? 0.12 : 0.5);
  return { dir: unit(tilt > most ? add(mul(f.up, lift), unit(add(A, f.up, -lift)), most) : A), thr: clamp(lift / full, 0, 1) };
}
// a ship already flying, in daylight
function park(d, h, o = {}) {
  const t = o.t ?? 40000, f = new S.Flight(D(...d), null, t), body = o.body || S.HOME, b = BODIES[body], me = xyz(S.absPos(b, t)), sun = unit(mul(me, -1)), axis = o.axis || [0, 0, -1], out = unit(S.square(sun, axis)), a = o.a ?? -0.5;
  const U = add(mul(out, Math.cos(a)), cross3(axis, out), Math.sin(a)), F = cross3(axis, U), r = b.R + h; Object.assign(f, { body, launched: true, landed: false, count: null, thr: 0, met: 600 }); f.pos = mul(U, r); f.vel = mul(F, Math.sqrt(b.mu / r) * (o.speed || 1)); f.nose = o.back ? mul(F, -1) : F; f.roof = axis; f.holdDir = [...f.nose]; f.said = { ...f.said, karman: 1, lift: 1 }; return f;
}
const hubShip = () => { const f = park(['port', 'dorm', 'truss', 'hub', 'chick', 'port'], 4e5); f.nose = [0, 0, 1]; f.roof = unit(f.pos); f.holdDir = [0, 0, 1]; return f; };

// ----- drawings for the briefing pages -----
const art = (h, body) => `<svg class="sketch" viewBox="0 0 560 ${h}" role="img" aria-hidden="true">${body}</svg>`, T = (x, y, s, c = '#f3f1ea', a = 'middle') => `<text x="${x}" y="${y}" fill="${c}" text-anchor="${a}">${s}</text>`;
const ship = (x, y, a, fire, s = 1) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${fire ? '<path d="M-5 16L0 40L5 16z" fill="#ffc05c"/>' : ''}<path d="M-8 16V-8Q-7-22 0-28Q7-22 8-8V16z" fill="#f3f1ea"/><path d="M-8 0h16v5h-16z" fill="#d3273e"/><path d="M-8 16l-6 6v-10zM8 16l6 6v-10z" fill="#3a68dc"/></g>`;
const earth = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r + 7}" fill="#5b93c9" opacity=".25"/><circle cx="${x}" cy="${y}" r="${r}" fill="#2f6fb5"/>`, line = (d, c, dash) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="3" ${dash ? 'stroke-dasharray="7 7"' : ''} stroke-linecap="round"/>`;
const ART = {
  hop: art(190, `<path d="M0 170h560v20H0z" fill="#4d7a45"/>${line('M90 165C100 10 190 -10 280 60', '#6fd39b')}${line('M280 60C330 90 350 110 352 165', '#8fb4ff', 1)}${ship(90, 140, 0, 1)}${ship(178, 38, 50, 0, 0.8)}<path d="M322 92q30-34 60 0z" fill="#d3273e"/><path d="M322 92l30 34 30-34" fill="none" stroke="#f3f1ea"/><path d="M344 140l3-15h10l3 15z" fill="#f3f1ea"/>${T(108, 164, '1. Burn', '#fff', 'start')}${T(262, 34, '2. Coast', '#fff', 'start')}${T(400, 116, '3. Canopy', '#fff', 'start')}`),
  tall: art(200, `<path d="M0 180h560v20H0z" fill="#4d7a45"/><path d="M0 70h560" stroke="#8fb4ff" stroke-dasharray="6 8"/>${T(548, 62, 'Space begins at 100 km', '#8fb4ff', 'end')}${line('M120 175C124 60 150 24 190 24S256 60 262 175', '#6fd39b')}${ship(121, 140, 2, 1)}${ship(140, 62, 18)}${T(190, 14, 'High point')}<path d="M262 178v-28" stroke="#fff"/>${T(300, 130, 'No more push here: you coast.', '#b3b6b8', 'start')}${T(300, 152, 'The number to watch is High point.', '#b3b6b8', 'start')}`),
  orbit: art(220, `${earth(150, 250, 150)}${line('M150 92C190 92 215 110 232 140', '#ff9aa7')}${line('M150 92C250 92 300 150 330 220', '#ffc05c')}${line('M150 92A158 158 0 0 1 306 220', '#6fd39b')}${ship(150, 80, 90, 1, 0.7)}${T(350, 178, 'Slow: you fall back', '#ff9aa7', 'start')}${T(350, 98, 'Too fast: you climb away', '#ffc05c', 'start')}${T(350, 138, '7.8 km/s: you fall around it', '#6fd39b', 'start')}`),
  turn: art(210, `<path d="M0 190h560v20H0z" fill="#4d7a45"/><path d="M0 90H560V190H0z" fill="#5b93c9" opacity=".28"/>${T(548, 108, 'Thick air', '#b9d5ee', 'end')}${line('M70 185C76 110 150 50 470 34', '#6fd39b')}${ship(71, 160, 2, 1, 0.8)}${ship(112, 92, 34, 1, 0.8)}${ship(230, 52, 68, 1, 0.8)}${ship(440, 35, 87, 1, 0.8)}${T(100, 172, 'Straight up', '#fff', 'start')}${T(144, 120, 'Lean a little', '#fff', 'start')}${T(250, 84, 'Lower and lower', '#fff', 'start')}${T(440, 72, 'Flat, and fast')}`),
  back: art(200, `${earth(280, 330, 230)}<path d="M20 74Q280 10 540 74" fill="none" stroke="#6fd39b" stroke-width="3"/>${line('M120 54Q300 24 420 146', '#ffc05c')}${ship(120, 52, -100, 1, 0.7)}<g transform="translate(372 98) rotate(-48)"><path d="M-9 12h18l-4-24h-10z" fill="#f3f1ea"/><path d="M-13 12h26l-4 8H-9z" fill="#ff7a2f"/></g>${T(120, 24, '1. Burn backwards')}${T(400, 84, '2. Shield first', '#fff', 'start')}${T(430, 150, '3. Canopy', '#fff', 'start')}`),
  wing: art(170, `${line('M30 140H200C300 140 320 60 530 50', '#6fd39b')}<path d="M0 146h560" stroke="#74787c" stroke-width="8"/><g transform="translate(300 96) rotate(-22)"><path d="M-34 0L24-6L38 0L24 5z" fill="#f3f1ea"/><path d="M-10 2L-26 16L4 3z" fill="#3a68dc"/><path d="M-32-1L-42-18L-24-3z" fill="#d3273e"/></g>${T(110, 128, 'Roll past 110 m/s')}${T(360, 116, 'Then lift the nose', '#fff', 'start')}${T(520, 38, 'Climb', '#fff', 'end')}`),
  step: art(240, `${earth(280, 120, 34)}<circle cx="280" cy="120" r="58" fill="none" stroke="#6fd39b" stroke-width="3"/><circle cx="280" cy="120" r="104" fill="none" stroke="#8fb4ff" stroke-width="3"/>${line('M280 178C340 178 384 130 370 80C356 30 320 16 280 16', '#ffc05c', 1)}${ship(280, 178, 90, 1, 0.6)}${ship(280, 16, -90, 1, 0.6)}${T(552, 206, 'Burn 1: raises the far side', '#fff', 'end')}${T(40, 22, 'Burn 2: raises this side', '#fff', 'start')}`),
  dock: art(150, `<rect x="390" y="50" width="120" height="46" rx="8" fill="#f3f1ea"/><path d="M410 50h8v46h-8zM426 50h8v46h-8z" fill="#d3273e"/><rect x="378" y="60" width="14" height="26" fill="#74787c"/>${ship(110, 73, 90, 0, 1.1)}<path d="M150 73h220" stroke="#6fd39b" stroke-width="3" stroke-dasharray="7 7"/>${T(182, 58, '100 m: 2 m/s', '#fff')}${T(290, 58, '20 m: 0.5', '#fff')}${T(350, 112, 'Touch under 1 m/s', '#6fd39b')}`),
  moon: art(210, `${earth(90, 110, 34)}<circle cx="90" cy="110" r="52" fill="none" stroke="#6fd39b" stroke-width="3"/><circle cx="470" cy="70" r="16" fill="#b9b5ad"/><circle cx="470" cy="150" r="16" fill="#b9b5ad" opacity=".35"/>${line('M90 162C260 172 440 150 456 74', '#ffc05c', 1)}${line('M470 134V96', '#74787c')}${ship(90, 162, 90, 1, 0.6)}${T(100, 196, 'Burn here', '#fff', 'start')}${T(470, 188, 'Moon now', '#b3b6b8')}${T(470, 40, 'Moon in 2 days', '#fff')}`),
  land: art(200, `<path d="M0 176q90-16 200 0t360-4v28H0z" fill="#8d8a84"/>${line('M20 30C240 34 380 60 440 168', '#ffc05c', 1)}${ship(110, 32, -92, 1, 0.8)}${ship(330, 72, -56, 1, 0.8)}${ship(440, 140, 0, 1, 0.8)}${T(110, 78, 'Lose the sideways speed')}${T(300, 126, 'Fall, then brake', '#fff')}${T(550, 112, 'Touch under 3 m/s', '#fff', 'end')}`)
};

const HOP = () => D('chute', 'pod', 'ring', { id: 'tankM', side: { fins: 4 } }, 'swift'), ORBITER = () => D('chute', 'pod', 'shield', 'ring', 'tankM', 'finch', 'ring', { id: 'tankG', side: { fins: 4 } }, 'heron');
const LAUNCH = [
  { t: 'Press <b>Launch</b>.', aim: ['#go'], launch: 1, ok: (f, H) => !H.yard },
  { t: `Press ${key('Space')} to start the countdown.`, why: 'The clamps hold the rocket until the engine is at full power.', aim: ['#fire'], ok: (f, H) => up(f, H) }
];
const cut = t => ({ t: t || `Press ${key('X')} to cut the engine.`, aim: ['#thr'], ok: (f, H) => up(f, H) && f.thr === 0 });
const HOME = [
  { t: 'Coast to the top.', why: 'Nothing pushes you now. Gravity slowly wins, and you fall back.', aim: ['#warps'], tip: f => f.vert > 60 ? `${Math.round(f.vert)} m/s up. Press ${key('.')} for faster time.` : '', ok: (f, H) => up(f, H) && f.vert < 0 },
  { t: `Press ${key('Space')} to drop the rocket.`, why: 'Only the cabin has a canopy. The lighter it is, the softer it lands.', aim: ['#fire'], ok: (f, H) => up(f, H) && f.secs.length < 2 },
  { t: `Press ${key('P')} to arm the canopy.`, why: 'It waits until the air is right, then opens by itself.', aim: ['#fire'], ok: (f, H) => up(f, H) && f.chute > 0 },
  { t: 'Ride it down.', aim: ['#warps'], tip: f => f.chute > 1 ? `Under canopy. Press ${key('.')} for faster time.` : `Falling at ${Math.round(-f.vert)} m/s`, ok: (f, H) => up(f, H) && f.landed },
  { t: 'You are down. Press <b>Recover ship</b>.', aim: ['[data-a=home]'], ok: (f, H) => H.yard }
];
// planning a burn on the map, shared by three missions
const PLAN = (t, why, ok, tip, by) => ({ t, why, aim: ['map:pro'], need: 'node', tip, ok, by });
const BURN = (n = 'Burn') => [
  { t: `Press ${key('5')} so the nose turns to the burn.`, why: 'The blue cross on the flight display is the direction you planned.', aim: ['[data-sas=node]'], dir: f => f.node && f.node.b, ok: (f, H) => up(f, H) && (!f.node || f.auto === 'node' || f.sas === 'node' && f.miss < 0.1) },
  { t: 'Wait for the burn. Start when half of its time is left.', why: 'A burn takes time, so you split it evenly around the planned moment.', aim: ['#warps'], dir: f => f.node && f.node.b, tip: f => { const n = f.node; if (!n) return ''; const w = n.t - f.t - f.burnTime(len(n.b)) / 2; return w > 0 ? `Start in ${UI.dur(w)}. ${w > 60 ? `Speed time up with ${key('.')}, slow down with ${key(',')}.` : 'Get ready.'}` : 'Now!'; }, ok: (f, H) => up(f, H) && (!f.node || f.thr > 0 && f.thrusting || f.node.used > 0), by: { n: 'Burn for me', a: 'node' } },
  { t: `${n} until the number of m/s left is zero, then ${key('X')}.`, why: `${key('Z')} is full power. Near the end use less, with ${key('−')}, so you stop on the dot.`, aim: ['#burn', '#thr'], dir: f => f.node && f.node.b, tip: f => f.node ? `${len(f.node.b).toFixed(0)} m/s left${!f.secs[0].lit ? `. Press ${key('Space')} to light the engine.` : len(f.node.b) < 40 && f.thr > 0.5 ? '. Ease off now.' : ''}` : '', ok: (f, H) => up(f, H) && f.thr === 0 && (!f.node || f.node.used > 0 && len(f.node.b) < 3), by: { n: 'Burn for me', a: 'node' } }
];
const planned = f => { const n = f.node; if (!n) return null; const o = S.orbit(f.nodeAfter(), BODIES[n.body].mu), R = BODIES[n.body].R; return { ap: o.e >= 1 ? 1e12 : o.ap - R, pe: o.pe - R }; };

const MISSIONS = [
  { id: 'hop', stamp: 'hop', name: 'First delivery', d: 'Build your first rocket, fly it and bring it home.', min: 5, art: 'hop',
    say: 'Welcome to Farpost. Everybody here starts the same way: up, and back down in one piece. We build a tiny rocket, give it a short push, coast, and float home under a canopy.',
    learned: ['A rocket is a stack: canopy, cabin, tank, engine.', 'After the engine stops you keep going. That is coasting.', 'High point tells you how far you will go before you get there.'],
    steps: [
      { t: 'Click <b>Assembly</b>. That is where rockets are built.', aim: ['[data-h=yard]'], ok: (f, H) => !H.home },
      put('pod', `Click a <b>${nm('pod')}</b>.`, 'Every ship needs something to fly it: a cabin with people, or a core with a computer.'),
      put('chute', `Now a <b>${nm('chute')}</b>. Look under Nose.`, 'It brings the cabin down softly. It always goes on top.'),
      { ...put('ring', `Click the cabin in the list, then add a <b>${nm('ring')}</b> under it.`, 'A split ring is where the rocket comes apart. Below it is everything you leave behind.'), aim: H => H.at('pod') === H.sel ? picks('ring') : ['#stack li:nth-child(2)'] },
      put('tankM', `Add a <b>${nm('tankM')}</b>.`, 'Fuel. It is most of the weight of any rocket.'),
      put('swift', `Add a <b>${nm('swift')}</b> at the bottom.`, 'The Swift is strong at sea level, which is what a first stage needs.'),
      put('fins', 'Add <b>Fins</b> to the tank.', 'Like feathers on an arrow, they keep the front in front.'),
      { card: 1, h: 'Read your rocket', p: `<p>The bar at the bottom sums it up. Two numbers matter:</p><p><b>Speed it can add</b> is how much your fuel is worth. Space takes about 1,500 m/s, orbit about 9,500 m/s.</p><p><b>Push against weight</b> is next to each stage. Below 1× a rocket does not leave the ground. Between 1.3× and 3× is healthy.</p>` },
      ...LAUNCH,
      { t: 'Watch <b>High point</b> on the left. Cut the engine with ' + key('X') + ' once it passes 12 km.', why: 'High point is where you would end up if you stopped pushing right now. It is always ahead of you.', aim: ['#nums'], tip: f => `High point ${km(Math.max(0, high(f)))}${high(f) > 1.2e4 ? `. Cut it now, ${key('X')}!` : ''}`, ok: (f, H) => up(f, H) && (f.thr === 0 || !f.secs[0].fuel) && high(f) > 1e4 },
      ...HOME
    ],
    stars: [['Bring the cabin home', () => true], ['High point between 10 and 15 km', m => m.alt > 1e4 && m.alt < 1.5e4], ['No crash, no restart', m => !m.tries]] },

  { id: 'edge', stamp: 'edge', name: 'Edge of space', d: 'Aim for one exact height, and survive the way back.', min: 6, art: 'tall',
    say: 'Same rocket, bigger number. Space starts at 100 km. The trick is not to go as high as you can: it is to arrive at the height on the label.',
    learned: ['Pick a height by watching High point, not your altitude.', 'Coming back fast makes heat. A heat shield takes it for you.', 'Less thrust gives you finer control.'],
    start: H => { H.design(HOP()); },
    steps: [
      { t: 'Go to <b>Assembly</b>. Your rocket is still there.', aim: ['[data-h=yard]'], ok: (f, H) => !H.home },
      { ...put('shield', `Click the cabin, then add a <b>${nm('shield')}</b> under it.`, 'From 100 km you fall faster than a rifle bullet. The shield burns away slowly so the cabin does not.', (f, H) => !H.yard || H.at('shield') === H.at('pod') + 1), aim: H => H.at('pod') === H.sel ? picks('shield') : ['#stack li:nth-child(2)'], tip: (f, H) => H.has('shield') && H.at('shield') !== H.at('pod') + 1 ? 'The shield has to sit right under the cabin. Drag it there in the list.' : '' },
      { t: 'Click the <b>Quart tank</b> and look at its sliders.', why: 'You can fill a tank less, or limit an engine. A lighter rocket jumps off the pad, a gentler one is easier to aim.', aim: H => [`#stack li:nth-child(${H.at('tankM') + 1})`], ok: (f, H) => !H.yard || H.at('tankM') === H.sel },
      ...LAUNCH,
      { t: `Stop at a <b>High point</b> of 110 km. Ease off with ${key('−')} as you get close, then press ${key('X')}.`, why: 'The number runs faster and faster while you push. Half the power is half the hurry.', aim: ['#nums'], tip: f => { const h = high(f); return h > 1.1e5 ? `High point ${km(h)}. Cut it, ${key('X')}!` : h > 6e4 && f.thr > 0.6 ? `High point ${km(h)}. Ease off now.` : `High point ${km(Math.max(0, h))}`; }, ok: (f, H) => up(f, H) && (f.thr === 0 || !f.secs[0].fuel) && high(f) > 1.02e5 },
      { t: 'Coast up over 100 km.', why: 'The sky goes black. This is the Kármán line, where most people agree space begins.', aim: ['#warps'], tip: f => `${km(f.alt)} up. ${key('.')} for faster time.`, ok: (f, H) => up(f, H) && f.maxAlt > 1e5, save: 1 },
      HOME[0], HOME[1],
      { t: `Press ${key('3')} so the heat shield points the way you fall.`, why: 'Back means tail first. The shield is on the tail.', aim: ['[data-sas=retro]'], ok: (f, H) => up(f, H) && (f.sas === 'retro' || f.alt < 2e4) },
      ...HOME.slice(2)
    ],
    stars: [['Touch space and come home', m => m.alt > 1e5], ['High point between 105 and 120 km', m => m.alt > 1.05e5 && m.alt < 1.2e5], ['No crash, no restart', m => !m.tries]] },

  { id: 'orbit', stamp: 'orbit', name: 'Stay up there', d: 'Fly to orbit by hand.', min: 9, art: 'orbit',
    say: 'Up is easy. Staying up is about going sideways: so fast that the ground curves away as quickly as you fall. That takes two stages and a steady hand.',
    learned: ['Orbit is sideways speed, about 7.8 km/s.', 'Lean over slowly, and keep the nose near the way you are going while the air is thick.', 'Drop empty stages. Dead weight costs speed.'],
    steps: [
      { t: 'Go to <b>Assembly</b>.', aim: ['[data-h=yard]'], ok: (f, H) => !H.home },
      { t: 'Build a rocket with two stages that can add 9,500 m/s. Or let us build it for you.', why: `Top to bottom, one that works: ${ORBITER().map(d => nm(d.id)).join(', ')}. Put fins on the lowest tank.`, aim: ['#sum'], tip: (f, H) => { const v = H.dv(); return `Yours can add ${Math.round(v).toLocaleString('en-US')} m/s${v && H.secs() < 2 ? '. It needs a split ring between two engines.' : ''}`; }, ok: (f, H) => !H.yard || H.dv() > 9500 && H.secs() > 1 && !H.fatal(), by: { n: 'Build it for me', go: H => H.design(ORBITER()) } },
      { card: 1, h: 'The turn', art: 'turn', p: '<p>Go straight up out of the thickest air, then lean over a bit at a time. By the time the sky is black you fly almost flat, and all your push goes into speed.</p><p>You do not have to guess. A <b class="sun">yellow diamond</b> on the flight display shows where to point. Keep the middle of the ball on it.</p>' },
      ...LAUNCH,
      { t: `Lean over with ${key('D')} and follow the <b class="sun">yellow diamond</b>.`, why: 'D tips the nose to the east, over the sea. That way Earth’s own spin gives you 465 m/s for free.', aim: ['#gauge'], guide: 'ascend', tip: (f, H, g) => H.lean(f, g), ok: (f, H) => up(f, H) && f.alt > 3e4, by: { n: 'Fly to orbit for me', a: 'ascend' } },
      { t: `Stay on the diamond. When the first stage is empty, press ${key('Space')} to drop it, and again to light the next.`, why: 'The empty tank and nine engines weigh more than everything above them.', aim: H => H.f.secs[0].fuel <= 0 || !H.f.secs[0].lit ? ['#fire'] : ['#gauge'], guide: 'ascend', tip: (f, H, g) => f.secs[0].fuel <= 0 ? `Empty! Press ${key('Space')}.` : !f.secs[0].lit ? `Press ${key('Space')} to light the engine.` : H.lean(f, g), ok: (f, H) => up(f, H) && (f.secs.length < 3 && f.secs[0].lit || orbits(f, H)), by: { n: 'Fly to orbit for me', a: 'ascend' } },
      { t: `Keep burning until <b>Low point</b> is over 150 km, then press ${key('X')} at once.`, why: 'Low point is the other end of your path. While it says Ground, you are still falling back.', aim: ['#nums'], guide: 'ascend', tip: (f, H, g) => lowest(f) > 1.5e5 ? `You are in orbit. Cut it, ${key('X')}!` : g && g.done ? `Fast enough. Cut it, ${key('X')}!` : `${Math.round(f.speed).toLocaleString('en-US')} of about 7,800 m/s. ${H.lean(f, g)}`, ok: (f, H) => orbits(f, H) && f.thr === 0 && lowest(f) > 1.4e5, by: { n: 'Fly to orbit for me', a: 'ascend' } },
      { t: `You are in orbit. Press ${key('M')} to see it on the map.`, why: 'With no air up here you go round for years without any fuel.', aim: ['[data-m=map]'], ok: (f, H) => H.map, save: 1 }
    ],
    stars: [['Reach orbit', () => true], ['Fly it by hand', m => !m.auto], ['High and low point within 100 km of each other', (m, f) => high(f) - lowest(f) < 1e5]] },

  { id: 'home', stamp: 'home', name: 'Coming home', d: 'Leave orbit, ride the fire, land under a canopy.', min: 8, art: 'back',
    say: 'You are 300 km up with a tired crew. There is no need to fight all that speed with the engine: slow down a little, dip into the air, and let the shield do the rest.',
    learned: ['To come down, burn backwards.', 'A low point of 30 to 70 km is deep enough to be caught, and gentle enough to survive.', 'Shield first. Always.'],
    start: H => H.fly(Object.assign(park(['chute', 'pod', 'shield', 'ring', 'tankS', 'wren'], 3e5), { crew: H.crew(1) }), 'Homebound'),
    steps: [
      { t: `Press ${key('3')} to turn backwards.`, why: 'Speed holds you up here. Push against it and your path sinks.', aim: ['[data-sas=retro]'], ok: (f, H) => up(f, H) && f.sas === 'retro' && f.miss < 0.1 },
      { t: `Press ${key('Space')} to light the engine, and burn until <b>Low point</b> is between 30 and 70 km. Then ${key('X')}.`, why: `The Wren is a gentle engine, so you have time to look. ${key('=')} adds a little power, ${key('Z')} all of it.`, aim: ['#nums'], tip: f => !f.secs[0].lit ? `Press ${key('Space')} to light the engine, then ${key('=')} for power.` : lowest(f) > 7e4 ? `Low point ${km(lowest(f))}` : lowest(f) < 3e4 ? `Low point ${lowest(f) < 0 ? 'under the ground' : km(lowest(f))}. That is steep. Press ${key('1')}, ${key('2')} and push a little to raise it.` : `Low point ${km(lowest(f))}. Perfect, cut it with ${key('X')}!`, ok: (f, H) => up(f, H) && f.thr === 0 && lowest(f) < 7.5e4 && lowest(f) > -5e4, save: 1 },
      { t: `Press ${key('Space')} to drop the engine.`, why: 'It hides the heat shield. The engine burns up, you do not.', aim: ['#fire'], ok: (f, H) => { if (up(f, H) && f.secs.length < 2 && !H.m.pe) H.m.pe = lowest(f); return up(f, H) && f.secs.length < 2; } },
      { t: `Keep ${key('3')} on and fall into the air.`, why: 'It takes most of an hour. The long arrows at the top left make time go faster.', aim: ['#warps'], dir: f => mul(f.vel, -1), tip: f => f.sas !== 'retro' ? `Press ${key('3')}. The shield must point forward!` : f.inAir ? `${km(f.alt)} up. Here it comes.` : `${km(f.alt)} up. Press ${key('.')} a few times.`, ok: (f, H) => up(f, H) && (f.alt < 9e4 || f.landed) },
      { t: 'Hold on.', why: 'The glow is air squeezed so hard that it shines. You lose 7 km/s in about four minutes.', aim: ['#gee', '#sys'], dir: f => mul(f.vel, -1), tip: f => f.sas !== 'retro' ? `Press ${key('3')}. The shield must point forward!` : `${f.gf.toFixed(1)} g, ${Math.round(f.air.v).toLocaleString('en-US')} m/s`, ok: (f, H) => up(f, H) && (f.alt < 1.5e4 || f.chute > 0) },
      HOME[2], HOME[3], { t: 'Welcome home. Press <b>Recover ship</b>.', aim: ['[data-a=home]'], ok: (f, H) => H.yard }
    ],
    stars: [['Land safely', () => true], ['Do it without the autopilot', m => !m.auto], ['Low point between 30 and 70 km', m => m.pe > 3e4 && m.pe < 7e4]] },

  { id: 'wing', stamp: 'plane', name: 'Airmail', d: 'Build a jet, fly a circuit and land on the runway.', min: 9, art: 'wing',
    say: 'Not everything goes by rocket. A jet breathes air, so it carries far less, and it brings itself home. Wings do the lifting, if you go fast enough.',
    learned: ['Wings lift only at speed. Too slow, and they stall.', 'Bank to turn. The ship follows its wings.', 'A good landing starts far out: low, slow and lined up.'],
    start: H => H.design([], 'hangar'),
    steps: [
      { t: 'Click <b>Hangar</b>.', aim: ['[data-h=hangar]'], ok: (f, H) => H.bay === 'hangar' && !H.home },
      put('cockpit', `Click a <b>${nm('cockpit')}</b>.`), put('tankM', `Add a <b>${nm('tankM')}</b>.`, 'Jets sip fuel, so one tank lasts a long time.'), put('kite', `Add a <b>${nm('kite')}</b> at the back.`, 'A jet engine. It needs air, so it fades above 20 km.'),
      { ...put('wings', 'Click the tank, then add <b>Swept wings</b>.', 'Swept wings suit fast planes.'), aim: H => PARTS[H.d[H.sel]?.id]?.kind === 'tank' ? picks('wings') : [`#stack li:nth-child(${H.at('tankM') + 1})`] }, put('tail', 'Add a <b>Tail</b>.', 'It keeps the plane straight and tips the nose up and down.'), put('gear', 'Add <b>Landing gear</b>.'),
      { t: 'Press <b>To the runway</b>.', aim: ['#go'], launch: 1, ok: (f, H) => !H.yard },
      { t: `Press ${key('Space')} to start the engine.`, aim: ['#fire'], ok: (f, H) => up(f, H), save: 1 },
      { t: `Hold ${key('Shift')} for full power and roll.`, aim: ['#thr'], tip: f => `${Math.round(f.air.v)} m/s`, ok: (f, H) => up(f, H) && (f.air.v > 105 || !f.landed && !f.rolling && f.agl > 5) },
      { t: `Hold ${key('S')} to lift the nose.`, why: 'More angle, more lift. Only a little: about 10° is plenty.', tip: f => `${Math.round(f.air.v)} m/s${f.air.v < 110 ? '. Wait for 110.' : ''}`, ok: (f, H) => up(f, H) && !f.landed && !f.rolling && f.agl > 15 },
      { t: 'Climb to 800 m. Let go of the keys and it holds what it has.', aim: ['#altk'], tip: f => `${Math.round(f.agl)} m up, climbing ${Math.round(f.vert)} m/s.${f.air.v > 170 && f.thr > 0.5 ? ` Plenty of speed. Ease the throttle to half with ${key('−')}.` : ''}`, ok: (f, H) => up(f, H) && f.agl > 800, save: 1 },
      { t: `Hold ${key('D')} to bank right, and keep turning until you head west.`, why: 'Tilted wings pull you sideways as well as up. That is all a turn is.', tip: f => `Heading ${Math.round(f.course * DEG)}°. West is 270°.`, ok: (f, H) => up(f, H) && Math.abs(f.course * DEG - 270) < 35 },
      { card: 1, h: 'Coming in to land', p: '<p>Fly west past the runway, turn back east, and come down the line. The panel on the left shows where the runway is and the speed your wings stall at.</p><p>Aim to cross the start of the runway about 30 m up, at 1.3 times your stall speed. Just before the ground, lift the nose a little and cut the throttle. Then hold B to brake.</p><p>Too much today? Press <b>Land on the runway</b> and watch how it is done. You still pass.</p>' },
      { t: 'Land on the runway.', aim: ['[data-a=land]'], tip: f => { const [x, z] = S.siteOf(f.here), d = S.RUNWAY.x0 - x, off = z - S.RUNWAY.z; return `${Math.round(f.air.v)} m/s, stalls below ${Math.round(f.slowest)}. ${f.landed && !f.onRunway ? 'You are down, but not on the runway. Restart from the pause menu.' : d > 0 ? `Runway ${km(d)} east, ${Math.abs(off) < 40 ? 'lined up' : `${km(Math.abs(off))} to your ${off > 0 === f.course * DEG < 180 ? 'left' : 'right'}`}` : 'You are past the start of the runway. Go further west first.'}`; }, ok: (f, H) => up(f, H) && f.landed && f.prone && f.onRunway }
    ],
    stars: [['Land on the runway', () => true], ['Land it by hand', m => !m.auto], ['Touch down softer than 3 m/s', m => m.hit > -3]] },

  { id: 'higher', stamp: 'sat', name: 'Higher ground', d: 'Plan two burns, and drop off a satellite at 600 km.', min: 12, art: 'step',
    say: 'A customer wants a satellite in a round orbit at 600 km. You are at 250. This is how every ship changes its orbit: one burn to stretch it, half a lap of waiting, one burn to round it off.',
    learned: ['Burning forward raises the opposite side of your orbit.', 'Two burns, half a lap apart, move you from any circle to any other.', 'The map plans, the flight display flies.'],
    start: H => H.fly(park(['probe', { id: 'hold', t: { load: { sat: 1 } } }, { id: 'tankS', side: { sails: 2 } }, 'wren'], 2.5e5), 'Night post'),
    steps: [
      { t: `Press ${key('M')} for the map.`, aim: ['[data-m=map]'], ok: (f, H) => H.map },
      { t: 'Click anywhere on your green path, a bit ahead of the ship, and pick <b>Plan a burn</b>.', why: 'Drag to turn the map, scroll to zoom.', aim: ['#pop button', 'map:path'], ok: f => !!f.node, by: { n: 'Plan it for me', go: H => H.climb(6e5) } },
      PLAN('Pull the <b class="go">green handle</b> until the planned high point is 600 km.', 'Green pushes you forward. Watch the far side of the path swell while the burn stays where it is.', f => { const p = planned(f); return !!p && Math.abs(p.ap - 6e5) < 2e4 || f.orb.ap - f.b.R > 5.7e5; }, f => { const p = planned(f); return p ? `Planned high point ${km(p.ap)}${p.ap > 6.2e5 ? '. Too much, pull red.' : ''}` : ''; }, { n: 'Plan it for me', go: H => H.climb(6e5) }),
      ...BURN(),
      { t: 'Your high point is 600 km now. Click the map path near <b>Ap</b> and plan the second burn there.', why: 'Ap marks the highest place on your path. It is where the low side can be lifted.', save: 1, aim: H => H.map ? ['#pop button', 'map:Ap'] : ['[data-m=map]'], tip: (f, H) => H.map ? f.node ? 'Closer to Ap. Drag the middle of the burn along the path.' : '' : `Press ${key('M')} for the map.`, ok: f => !!f.node && f.node.used === 0 && Math.abs((f.node.t - f.t) - f.orb.toAp) < 240, by: { n: 'Plan it for me', go: H => H.round() } },
      PLAN('Pull the <b class="go">green handle</b> until the planned low point is 600 km too.', 'When both ends match, the orbit is a circle.', f => { const p = planned(f); return !!p && Math.abs(p.pe - 6e5) < 2.5e4 || f.orb.pe - f.b.R > 5.7e5; }, f => { const p = planned(f); return p ? `Planned low point ${km(p.pe)}` : ''; }, { n: 'Plan it for me', go: H => H.round() }),
      ...BURN(),
      { t: 'Press <b>Open cargo doors</b>.', aim: ['[data-a=doors]'], ok: f => f.doors, save: 1 },
      { t: 'Press <b>Let satellite go</b>.', why: 'It drifts away and unfolds its own panels. From now on it is a ship like any other.', aim: ['[data-id=sat]'], ok: (f, H) => !f.freight.sat && up(f, H) }
    ],
    stars: [['Deliver it near 600 km', (m, f) => lowest(f) > 5.4e5 && high(f) < 6.6e5], ['Fly both burns by hand', m => !m.auto], ['Both ends within 15 km of 600', (m, f) => Math.abs(lowest(f) - 6e5) < 1.5e4 && Math.abs(high(f) - 6e5) < 1.5e4]] },

  { id: 'dock', stamp: 'dock', name: 'Knock before entering', d: 'Fly the last 120 meters to a station and dock.', min: 7, art: 'dock',
    say: 'The Sorting office is right in front of you, 120 meters away. No engine for this one. You have small gas thrusters, and all the time in the world.',
    learned: ['In space nothing slows you down but you.', 'Slow is smooth. A tenth of your distance per five seconds is plenty.', 'Fix sideways drift first, then close in.'],
    start: H => { const h = hubShip(), f = park(['port', 'coach', 'puffer', 'tankS', 'midge'], 4e5); f.pos = add(h.pos, h.nose, 120); f.vel = [...h.vel]; f.nose = mul(h.nose, -1); f.roof = [...h.roof]; f.holdDir = [...f.nose]; f.crew = H.crew(2); H.ship('office', 'Sorting office', h); H.fly(f, 'Night coach'); },
    steps: [
      { t: 'Open <b>Ships</b> and press <b>Target</b> on the Sorting office.', why: 'Now your speed is measured against the station. In orbit both of you do 7.7 km/s, and that does not matter at all.', aim: ['[data-do=aim]', '[data-m=ships]'], ok: f => !!f.target },
      { t: 'Press <b>Face it</b>.', why: 'The pink marker on the flight display is the port. Your nose stays on it by itself.', aim: ['[data-x=face]', '[data-do=aim]', '[data-m=ships]'], ok: f => f.sas === 'tgt' && f.miss < 0.1 || !!f.mated },
      { t: `Hold ${key('I')} until you close in at about 2 m/s.`, why: 'I pushes ahead, N back. Tap, wait, look.', aim: ['[data-j=i]'], tip: (f, H) => H.near(f), ok: f => !!f.mated || H_shut(f) > 1.2 },
      { t: `Coast in. Slow down with ${key('N')} on the way, and be under 0.6 m/s for the last 15 meters.`, why: `If you slide off to a side, push back with ${key('U')} left, ${key('O')} right, ${key('T')} up and ${key('Y')} down.`, aim: ['#burn'], tip: (f, H) => H.near(f), ok: f => { const r = f.target && f.relative(); return !!f.mated || !!r && r.d < 15 && r.v < 0.8; }, by: { n: 'Dock for me', a: 'meet' } },
      { t: 'Keep it slow and touch.', aim: ['#burn'], tip: (f, H) => H.near(f), ok: f => !!f.mated, by: { n: 'Dock for me', a: 'meet' } },
      { t: 'You are one ship now. Send somebody through the hatch.', why: 'Stations grow like this, one ship at a time. Any free port takes another.', aim: ['[data-a=over]'], ok: f => !!f.mated && f.mates.some(s => (s.mate.s.crew || []).length) }
    ],
    stars: [['Dock', () => true], ['Dock by hand', m => !m.auto], ['Touch at under 0.5 m/s', m => m.touch < 0.5]] },

  { id: 'moon', stamp: 'moonorb', name: 'Moon shot', d: 'Plan the trip to the Moon and slip into orbit there.', min: 14, art: 'moon',
    say: 'The Moon is 380,000 km away and moving at a kilometer per second. So you do not aim at the Moon. You aim at where it will be.',
    learned: ['Going to the Moon takes about 3,150 m/s from a low orbit.', 'When to burn decides where you end up. How hard decides how far.', 'You have to brake when you get there, or you fly straight past.'],
    start: H => { const t = 40000, b = BODIES[2], A = xyz(S.relPos(b, t + 2.5e5)), axis = unit(cross3(A, xyz(S.relPos(b, t + 2.6e5)))); H.fly(Object.assign(park(['port', 'pod', { id: 'tankM', side: { sails: 2 } }, 'finch', 'ring', 'tankL', 'heron'], 2e5, { axis }), { crew: H.crew(1) }), 'Moon mail'); },
    steps: [
      { t: `Press ${key('M')} for the map, and click <b>Moon</b> in the panel to look at it. Then press <b>Ship</b> to come back.`, aim: H => H.map ? ['[data-look="2"]'] : ['[data-m=map]'], ok: (f, H) => { if (H.map && H.focus === 2) H.m.seen = 1; return !!f.node || H.m.seen && (H.focus === 1 || H.focus === 'ship'); } , tip: (f, H) => H.m.seen ? 'Now press Ship.' : '' },
      { t: 'Click your path and pick <b>Plan a burn</b>.', aim: ['#pop button', 'map:path'], ok: f => !!f.node, by: { n: 'Plan it for me', go: H => H.toMoon() } },
      PLAN('Pull the <b class="go">green handle</b> to about 3,150 m/s.', 'The further you pull, the faster it goes. The buttons in the panel change it a little at a time.', f => f.node && f.node.pro > 3120 && f.node.pro < 3230 || f.body === 2, f => f.node ? `Forward ${Math.round(f.node.pro).toLocaleString('en-US')} m/s` : '', { n: 'Plan it for me', go: H => H.toMoon() }),
      { t: 'Now drag the <b>middle</b> of the burn along your path until the planned path meets the Moon.', why: 'Half way around Earth from where the Moon will be. The planned path bends when the Moon catches you.', aim: ['map:node'], need: 'node', tip: (f, H) => H.window(f), ok: (f, H) => f.body === 2 || H.meets(f), by: { n: 'Plan it for me', go: H => H.toMoon() } },
      ...BURN().map((s, i) => i ? s : { ...s, save: 1 }),
      { t: 'Check that you are going to the Moon.', why: 'A burn is never perfect. If the path misses, plan a small burn half way there to fix it.', aim: ['[data-m=map]'], tip: (f, H) => f.body === 2 ? '' : 'Your path does not meet the Moon yet. A few more m/s forward usually does it, or load the checkpoint from the pause menu.', ok: (f, H) => f.body === 2 || f.path(4).some(l => l.body === 2), save: 1 },
      { t: `Fly there. Press ${key('.')} until time really moves.`, why: 'It takes two or three days. Real Apollo crews slept, ate and fixed things.', aim: ['#warps'], tip: f => `${km(f.alt)} from Earth, ${Math.round(f.speed)} m/s`, ok: f => f.body === 2, save: 1 },
      { t: `The Moon has you. Press ${key('3')} to point backwards, and coast to the lowest point.`, why: 'Braking works best where you are fastest, and that is at the bottom.', aim: ['[data-sas=retro]', '#warps'], tip: f => { const t = f.orb.toPe ?? 0; return lowest(f) < 1.5e4 ? `You are on course to hit it. Press ${key('4')} and burn a little to lift your low point.` : `Low point ${km(lowest(f))}. ${f.vert < -40 ? 'Falling toward it.' : 'You are there!'}`; }, ok: f => f.body === 2 && f.sas === 'retro' && f.miss < 0.2 && f.vert > -120 && f.alt < 2e7 && f.alt < lowest(f) * 1.6 + 1e5 || f.auto === 'node' || f.body === 2 && f.thr > 0 && f.orb.e < 1, by: { n: 'Take me to the low point', go: H => H.brake() } },
      { t: `Burn until <b>High point</b> is under 5,000 km, then ${key('X')}.`, why: 'At first it says Escaping. Then the path closes, and you are a moon of the Moon.', aim: ['#nums'], dir: f => mul(f.vel, -1), tip: f => !f.secs[0].lit ? `Press ${key('Space')} for the engine.` : f.secs[0].fuel <= 0 ? `Empty. Press ${key('Space')}.` : f.orb.e >= 1 ? 'Still escaping' : `High point ${km(high(f))}`, ok: f => f.body === 2 && f.thr === 0 && f.orb.e < 1 && high(f) < 5.2e6 && lowest(f) > 1e4 }
    ],
    stars: [['Orbit the Moon', () => true], ['Fly every burn by hand', m => !m.auto], ['High point under 1,000 km', (m, f) => high(f) < 1e6]] },

  { id: 'land', stamp: 'haul', name: 'Special delivery', d: 'Land on the Moon by hand and unload the mail.', min: 9, art: 'land',
    say: 'Two crates for the Moon office. There is no air, so no canopy: your engine is the only thing between you and the rocks. Fuel is on your side today. Be patient with it.',
    learned: ['Pointing Back and pushing takes off sideways and falling speed together.', 'Fall a while, then brake. Hovering burns fuel for nothing.', 'Under 3 m/s is a landing. Over 8 is a crater.'],
    start: H => H.fly(Object.assign(park(['chute', 'pod', { id: 'hold', t: { load: { crate: 2 } } }, { id: 'tankM', side: { legs: 4, sails: 2 } }, 'wren'], 2.2e4, { body: 2, a: -0.9, back: 1 }), { crew: H.crew(1), sas: 'retro' }), 'Crate runner'),
    steps: [
      { t: `You are 22 km up and pointing backwards. Press ${key('Space')} to light the engine and ${key('Z')} for full power.`, aim: ['#fire', '#thr'], ok: (f, H) => up(f, H) && f.secs[0].lit && f.thr > 0.1, save: 1, by: { n: 'Land for me', a: 'land' } },
      { t: 'Kill your sideways speed. Follow the <b class="sun">yellow diamond</b>, or keep ' + key('3') + ' on.', why: 'You are doing 1,700 m/s along the ground. The diamond leans up a little so you do not sink too fast meanwhile. This burn takes five minutes: ' + key('.') + ' makes time go faster.', aim: ['#gauge'], guide: 'land', step: 2, tip: (f, H, g) => `${Math.round(H.side(f)).toLocaleString('en-US')} m/s sideways, ${Math.round(-f.vert)} m/s down, ${km(f.agl)} up. ${H.power(f, g)}`, ok: (f, H) => f.landed || up(f, H) && H.side(f) < 40, by: { n: 'Land for me', a: 'land' } },
      { t: 'Now come down. Fall no faster than a tenth of your height each second.', why: `At 1,000 m that is 100 m/s, at 100 m it is 10. ${key('Shift')} adds power, ${key('−')} takes it away.`, aim: ['#altk'], guide: 'descent', tip: (f, H, g) => `${Math.round(f.agl)} m up, falling ${(-f.vert).toFixed(0)} m/s. ${H.power(f, g)}`, ok: (f, H) => f.landed || up(f, H) && f.agl < 120, by: { n: 'Land for me', a: 'land' } },
      { t: 'Set it down under 3 m/s.', aim: ['#altk'], guide: 'descent', tip: (f, H, g) => `${f.agl.toFixed(0)} m up, falling ${(-f.vert).toFixed(1)} m/s. ${H.power(f, g)}`, ok: (f, H) => up(f, H) && f.landed, by: { n: 'Land for me', a: 'land' } },
      { t: 'You are on the Moon! Press <b>Open cargo doors</b>.', aim: ['[data-a=doors]'], ok: f => f.landed && (f.doors || !f.freight.crate), save: 1, on: H => { H.f.setAuto(null); H.f.thr = 0; } },
      { t: 'Unload both crates.', aim: ['[data-id=crate]'], ok: f => f.landed && !f.freight.crate },
      { t: `Now go outside. Press ${key('V')}.`, aim: ['[data-a=out]'], ok: (f, H) => !!H.walker },
      { t: 'Walk a few steps, then press <b>Plant flag</b>.', why: 'You weigh a sixth of what you do at home. Try Space.', aim: ['[data-o=flag]'], ok: (f, H) => H.flags > 0 }
    ],
    stars: [['Deliver the mail', () => true], ['Land by hand', m => !m.auto], ['Touch down softer than 3 m/s', m => m.hit > -3]] },

  { id: 'exam', stamp: 'station', name: 'Final exam', d: 'Launch, meet the station and dock. The whole route is yours.', min: 20, art: 'dock',
    say: 'The Sorting office needs a new crew. Build or borrow a rocket, get to orbit, find the station and dock. Use everything you know, autopilot included. I will keep quiet.',
    learned: ['You can build, launch, plan, meet, dock, land and deliver.', 'That is the job. Welcome to Farpost.'],
    start: H => { H.ship('office', 'Sorting office', hubShip()); H.clock(40000); H.design([]); },
    steps: [
      { t: `Build a rocket with a <b>${nm('port')}</b> on its nose that can reach orbit with some fuel left.`, why: 'Docking needs thruster gas too. A Puffer ring carries plenty.', aim: H => H.home ? ['[data-h=yard]'] : H.dv() > 9000 && H.has('port') ? ['#go'] : ['#sum'], launch: 1, ok: (f, H) => !H.yard, by: { n: 'Lend me one', go: H => { H.design(D('port', 'pod', 'puffer', { id: 'tankM', side: { sails: 2 } }, 'finch', 'ring', { id: 'tankG', side: { fins: 4 } }, 'heron')); H.yardNow(); } } },
      { t: 'Reach orbit.', tip: (f, H) => H.yard ? 'Launch when you are ready.' : '', ok: orbits, dir: null },
      { t: 'Get within 1 km of the station.', save: 1, why: 'Target it under Ships. Lower orbits are faster, so you catch up from below. Meet and dock does the planning if you like.', aim: ['[data-do=aim]', '[data-x=meet]', '[data-m=ships]'], tip: f => { const r = f.target && f.relative(); return r ? `${km(r.d)} away` : ''; }, ok: f => { if (f.mated) return true; const r = f.target && f.relative(); return !!r && r.d < 1000; } },
      { t: 'Dock.', save: 1, aim: ['#burn'], tip: (f, H) => H.near(f), ok: f => !!f.mated }
    ],
    stars: [['Bring the crew to the station', () => true], ['Dock by hand', m => !m.meet], ['No crash, no restart', m => !m.tries]] }
];
const H_shut = f => { const r = f.target && f.relative(); return r ? -dot(r.p, r.w) / (r.d || 1) : 0; };

// advice worked out from where the ship is now
const HELP = {
  lean(f, g) { if (!g) return ''; const a = f.lean * DEG, b = Math.asin(clamp(dot(g.dir, f.up), -1, 1)) * DEG, off = S.angle(f.nose, g.dir) * DEG; return off < 5 ? 'On the mark.' : Math.abs(a - b) < 4 ? 'Line the nose up with the diamond.' : a > b ? `Nose ${Math.round(a)}° up, should be ${Math.round(b)}°. Tap ${key('D')}.` : `Nose ${Math.round(a)}° up, should be ${Math.round(b)}°. Tap ${key('A')}.`; },
  power(f, g) { if (!g) return ''; const p = Math.round(g.thr * 100); return p < 4 ? `Engine off, ${key('X')}.` : `Throttle to ${p}%.`; },
  side(f) { const w = xyz(f.air); return len(add(w, f.up, -dot(w, f.up))); },
  near(f) {
    const r = f.target && f.relative(); if (!r) return f.mated ? '' : 'Your target is gone. Open <b>Ships</b> and target the Sorting office.'; const v = H_shut(f), want = clamp(r.d / 45, 0.3, 2.5), miss = add(r.w, r.p, want / (r.d || 1)), l = -dot(miss, f.right), u = dot(miss, f.roof);
    const fix = Math.abs(l) > 0.2 && Math.abs(l) >= Math.abs(u) ? `Drifting. Tap ${key(l > 0 ? 'U' : 'O')}.` : Math.abs(u) > 0.2 ? `Drifting. Tap ${key(u > 0 ? 'T' : 'Y')}.` : v > want * 1.35 ? `Too fast, tap ${key('N')}.` : v < want * 0.5 ? `Tap ${key('I')}.` : 'Nice and steady.'; return `${r.d.toFixed(0)} m, closing at ${v.toFixed(1)} m/s. Good speed here: ${want.toFixed(1)}. ${fix}`;
  }
};
const FACE = '<svg viewBox="0 0 48 48" class="chief" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#2a56c6"/><path d="M8 48c2-12 9-15 16-15s14 3 16 15z" fill="#16181a"/><path d="M18 33h12l-6 9z" fill="#fff"/><circle cx="24" cy="25" r="10" fill="#c98d63"/><path d="M12 19q12-7 24 0l-1 3q-11-5-22 0z" fill="#16181a"/><path d="M13 18c0-9 22-9 22 0q-11-5-22 0z" fill="#d3273e"/><path d="M21 13h6l-1 4h-4z" fill="#ffc05c"/><path d="M16 29q8 5 16 0q-2 5-8 4q-6 1-8-4z" fill="#e8e4da"/><circle cx="20" cy="25" r="1.3"/><circle cx="28" cy="25" r="1.3"/></svg>';
root.School = { descent, MISSIONS, ART, HELP, FACE, ghost, park, orbiter: ORBITER };
})(window);
