// Screens, input, sound and the frame loop.
{
const { BODIES, PARTS, GOALS, WARPS, Flight, clamp, wrap } = Sim;
const $ = id => document.getElementById(id), copy = o => JSON.parse(JSON.stringify(o));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('farpost.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('farpost.' + k, JSON.stringify(v)); } catch {} } };
const KS = { nose: 'Nose', command: 'Command', cargo: 'Cargo and safety', shield: 'Cargo and safety', ring: 'Cargo and safety', tank: 'Tanks', engine: 'Engines', mine: 'My parts', side: 'On the side' };
const km = m => { const a = Math.abs(m); return a < 1e4 ? `${m.toFixed(0)} m` : a < 1e6 ? `${(m / 1e3).toFixed(1)} km` : a < 1e9 ? `${Math.round(m / 1e3).toLocaleString('en-US')} km` : `${(m / 1e9).toFixed(2)}M km`; };
const dur = s => { if (!isFinite(s)) return '–'; s = Math.max(0, Math.round(s)); const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, q = n => String(n).padStart(2, '0'); return d ? `${d}d ${h}h` : h ? `${h}:${q(m)}:${q(s % 60)}` : `${m}:${q(s % 60)}`; };
window.UI = { km, dur };

const view = new View($('view')), map = new OrbitMap($('map'));
let design = store.get('design2', null), flight, yard = true, showMap = false, sel = -1, past = [], future = [], got = store.get('got', []).filter(id => GOALS.some(g => g.id === id)), muted = store.get('muted', false), plan = {}, planAge = 9, paused = false;
{ // rockets from the first, smaller-scale version keep a slot of their own
  const h = s => { let v = 7; for (const c of s) v = v * 31 + c.charCodeAt(0) | 0; return v; }; if (!store.get('cleared', false) && !store.set('cleared', true) && design && [858614594,741246700,1595999319].includes(h(JSON.stringify(design)))) design = [];     // the game used to load one of its own rockets for you
  const old = store.get('design', null), mine = store.get('mine', {}); if (!design && Array.isArray(old) && old.length && !store.get('moved', false)) { mine[Object.keys(mine).length + 1] = old; store.set('mine', mine); store.set('moved', true); }
}
for (const q of store.get('custom', [])) Sim.makePart(q);
if (!Array.isArray(design) || !design.every(p => PARTS[p.id])) design = [];
// every ship you have out there, one shared clock, planted flags, and the career if there is one
let fleet = store.get('fleet', []), cur = null, clock = store.get('clock', 0), flags = store.get('flags', []), career = store.get('career', null), walker = null, pumpDir = 0, shipName = store.get('name', '');
const money = v => `$${(+v.toFixed(v < 10 ? 1 : 0)).toLocaleString('en-US')}M`, the = i => Career.the(BODIES[i]), uid = () => Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
{ const old = store.get('flight2', null); if (old) { fleet.push({ id: uid(), name: 'First ship', s: old }); clock = Math.max(clock, old.t); store.set('flight2', null); store.set('fleet', fleet); } }
const keep = () => { store.set('fleet', fleet); store.set('clock', clock); store.set('career', career); };

// ---------- Stamps ----------
const ART = {
  hop: ['#6fa8dc', '<path d="M0 80h100v20H0z" fill="#4c6a38"/><path d="M62 84h38v16H62z" fill="#1d5f7d"/><path d="M50 14c8 9 9 26 8 44H42c-1-18 0-35 8-44z" fill="#fff"/><path d="M42 40h16v7H42z" fill="#d3273e"/><path d="M43 60h14l-7 24z" fill="#ffb347"/>'],
  edge: ['#0b1024', '<path d="M-10 112Q50 52 110 112z" fill="#1d5f7d"/><path d="M-10 104Q50 44 110 104" fill="none" stroke="#6fa8dc" stroke-width="5"/><path d="M62 16l9 5-14 26-10-6z" fill="#fff"/><circle cx="20" cy="22" r="1.6" fill="#fff"/><circle cx="84" cy="44" r="1.4" fill="#fff"/><circle cx="34" cy="40" r="1.2" fill="#fff"/>'],
  home: ['#a9d0ee', '<path d="M18 42a32 28 0 0164 0z" fill="#d3273e"/><path d="M40 42a10 28 0 0120 0z" fill="#fff"/><path d="M18 42l28 28M82 42L54 70M50 42v26" stroke="#1d2440" stroke-width="1.5"/><path d="M44 68h12l7 16H37z" fill="#fff"/><path d="M0 86h100v14H0z" fill="#1d5f7d"/>'],
  orbit: ['#1d2440', '<circle cx="50" cy="50" r="23" fill="#1d5f7d"/><path d="M36 40q8-8 16-3t-3 14-12 2zM56 58q9-4 11 3t-8 7z" fill="#5d8a45"/><ellipse cx="50" cy="50" rx="41" ry="14" fill="none" stroke="#fff" stroke-width="2.5" transform="rotate(-25 50 50)"/><circle cx="87" cy="33" r="5" fill="#d3273e" stroke="#fff" stroke-width="2"/>'],
  pipfly: ['#2a3358', '<circle cx="58" cy="54" r="27" fill="#d6d3cd"/><circle cx="50" cy="46" r="7" fill="#a09d98"/><circle cx="68" cy="62" r="9" fill="#a09d98"/><circle cx="62" cy="38" r="3" fill="#a09d98"/><path d="M8 88Q18 22 90 10" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="5 4"/>'],
  moonorb: ['#d3273e', '<circle cx="50" cy="50" r="22" fill="#d6d3cd"/><path d="M50 28a22 22 0 010 44z" fill="#8b8883"/><circle cx="50" cy="50" r="37" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="24" cy="24" r="6" fill="#fff"/>'],
  pipland: ['#0b1024', '<path d="M0 72Q50 62 100 74V100H0z" fill="#bdbab4"/><path d="M36 38h28v24H36z" fill="#cf9f66"/><path d="M47 38h6v24h-6zM36 47h28v5H36z" fill="#d3273e"/><path d="M38 62l-9 12M62 62l9 12" stroke="#fff" stroke-width="3"/><circle cx="80" cy="22" r="10" fill="#1d5f7d"/><path d="M75 18q5-5 9 0t-4 5z" fill="#fff"/>'],
  pipback: ['#d6d3cd', '<path d="M18 30h64v42H18z" fill="#fff"/><path d="M18 30l32 25 32-25" fill="none" stroke="#1d2440" stroke-width="2.5"/><circle cx="68" cy="62" r="13" fill="none" stroke="#d3273e" stroke-width="3"/><path d="M62 62l5 5 8-10" fill="none" stroke="#d3273e" stroke-width="3"/>'],
  saffly: ['#2a56c6', '<circle cx="54" cy="52" r="26" fill="#c4704a"/><path d="M34 44q20 8 38 0M31 60q22 8 44 0" stroke="#8f4c2f" stroke-width="4" fill="none"/><path d="M42 29q12-6 24 0z" fill="#fff"/><path d="M6 24h24M10 32h22" stroke="#fff" stroke-width="3"/>'],
  safland: ['#dba67c', '<circle cx="76" cy="24" r="7" fill="#fff"/><path d="M0 72q28-20 54-4t46-8v40H0z" fill="#8f4c2f"/><path d="M34 42h26v22H34z" fill="#cf9f66"/><path d="M44 42h6v22h-6z" fill="#d3273e"/><path d="M36 64l-7 9M58 64l7 9" stroke="#1d2440" stroke-width="3"/>'],
  dock: ['#1d2440', '<path d="M4 40h36v20H4zM60 40h36v20H60z" fill="#fff"/><path d="M40 44h8v12h-8zM52 44h8v12h-8z" fill="#8fb4ff"/><path d="M14 40h7v20h-7zM79 40h7v20h-7z" fill="#d3273e"/><path d="M-10 104Q50 64 110 104z" fill="#1d5f7d"/>'],
  walk: ['#8f4c2f', '<path d="M0 74q50-14 100 0v26H0z" fill="#dba67c"/><circle cx="46" cy="30" r="11" fill="#fff"/><path d="M39 28h14v7H39z" fill="#17304a"/><path d="M36 42h20l2 18-4 18h-6l-2-14-3 14h-6l-3-18z" fill="#fff"/><path d="M54 54h9v11h-9z" fill="#d3273e"/><path d="M76 76V34h16v11H76" fill="#fff" stroke="#fff" stroke-width="2"/>'],
  jup: ['#2a3358', '<circle cx="50" cy="52" r="35" fill="#efe0c6"/><path d="M19 36h62M15 52h70M19 68h62" stroke="#c9966c" stroke-width="7"/><ellipse cx="66" cy="61" rx="9" ry="5" fill="#b8492e"/><circle cx="12" cy="18" r="4" fill="#fff"/>']
};
const stamp = id => { let d = ''; for (let i = 0; i < 9; i++) d += `<circle cx="${7 + i * 13.25}" cy="0" r="3.6"/><circle cx="${7 + i * 13.25}" cy="120" r="3.6"/><circle cx="0" cy="${7 + i * 13.25}" r="3.6"/><circle cx="120" cy="${7 + i * 13.25}" r="3.6"/>`; return `<svg viewBox="0 0 120 120" aria-hidden="true"><mask id="m-${id}"><path d="M0 0h120v120H0z" fill="#fff"/><g fill="#000">${d}</g></mask><path d="M0 0h120v120H0z" fill="#f1efe8" mask="url(#m-${id})"/><svg x="10" y="10" width="100" height="100" viewBox="0 0 100 100"><path d="M0 0h100v100H0z" fill="${ART[id][0]}"/>${ART[id][1]}</svg></svg>`; };

// ---------- Sound: filtered noise, made on the fly ----------
const snd = { on() { if (this.c || muted) return; try { const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) d[i] = (l = l * 0.96 + (Math.random() * 2 - 1) * 0.16); this.buf = b; const s = c.createBufferSource(); s.buffer = b; s.loop = true; this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.g = c.createGain(); this.g.gain.value = 0; s.connect(this.f).connect(this.g).connect(c.destination); s.start(); } catch {} },
  set(v, air) { if (!this.c) return; const t = this.c.currentTime; this.g.gain.setTargetAtTime(muted ? 0 : v * (0.12 + 0.5 * air), t, 0.08); this.f.frequency.setTargetAtTime(140 + 900 * air * v, t, 0.1); },
  thud(v = 0.5, f = 300, len = 0.4) { if (!this.c || muted) return; const c = this.c, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.buf; q.type = 'lowpass'; q.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(q).connect(g).connect(c.destination); s.start(t, Math.random()); s.stop(t + len); },
  ding() { if (!this.c || muted) return; [660, 880, 1320].forEach((f, i) => { const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.11; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.13, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.55); }); } };

// Launch control: the Mac's own speech voice, if the page is allowed to use it
const voice = { say(t, cut) { if (muted) return; try { const s = window.speechSynthesis; if (!s) return; if (cut) s.cancel(); const u = new SpeechSynthesisUtterance(t), v = s.getVoices().filter(q => /^en/i.test(q.lang)); u.voice = v.find(q => /Samantha|Alex|Daniel/.test(q.name)) || v[0] || null; u.rate = 1.08; u.pitch = 0.9; s.speak(u); } catch {} } };
function toast(html, cls = '', ms = 3200) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; $('toast').append(d); while ($('toast').children.length > 3) $('toast').firstChild.remove(); setTimeout(() => d.remove(), ms); }
function ask(html, acts) { const d = $('dlg'); d.innerHTML = html + `<div class="acts">${acts.map((a, i) => `<button data-i="${i}" class="${i ? '' : 'main'}">${a[0]}</button>`).join('')}</div>`; d.querySelectorAll('.acts button').forEach(b => b.onclick = () => { d.close(); acts[b.dataset.i][1]?.(); }); if (!d.open) d.showModal(); }
$('dlg').addEventListener('close', () => { keys.clear(); $('view').focus(); });

// ---------- Yard ----------
const shots = {}; let studio = null;
function photo(p, size = 112) {          // a small picture of the real 3D part
  if (!studio) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(28, 1, 0.1, 400); s.add(new THREE.HemisphereLight(0xffffff, 0xb9a8b0, 2.2)); const l = new THREE.DirectionalLight(0xffffff, 2.4); l.position.set(3, 4, 5); s.add(l); studio = { r, s, c }; }
  const { r, s, c } = studio; r.setSize(size, size); const g = p.kind === 'side' && p.id !== 'kettle' ? View.sideMesh(p.slot, 0) : View.partMesh(p.id), b = new THREE.Box3().setFromObject(g), m = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()).length(); g.position.sub(m); s.add(g); c.position.set(0.55, 0.35, 1).normalize().multiplyScalar(z * 1.75 + 0.6); c.lookAt(0, 0, 0); r.render(s, c); const u = r.domElement.toDataURL(); s.remove(g); g.traverse(q => q.isMesh && q.geometry.dispose()); return u;
}
function endStudio() { if (studio) { studio.r.dispose(); studio.r.forceContextLoss(); studio = null; } }
const facts = p => (p.F ? `${p.F.toLocaleString('en-US')} kN, ${(+(p.dry + (p.fuel || 0)).toFixed(1)).toLocaleString('en-US')} t` : p.fuel ? `${(+(p.dry + p.fuel).toFixed(1)).toLocaleString('en-US')} t full` : `${p.dry} t`) + (career ? `, ${money(Sim.cost(p))}` : '');
function drawShelf() {
  const groups = { 'My parts': [] }; Object.values(PARTS).forEach(p => { if (!p.custom) (groups[KS[p.kind]] ||= []).push(p); else if (!p.custom.gone) groups['My parts'].push(p); });
  $('shelf').innerHTML = '<div class="head"><button data-make="1">Make a part</button></div>' + Object.entries(groups).filter(g => g[1].length).map(([k, a]) => `<h2>${k}</h2>` + a.map(p => { const no = career && Career.locked(career, p.id); return `<button data-p="${p.id}" class="${no ? 'lock' : ''}" title="${esc(p.d)}"><img src="${shots[p.id] ||= photo(p)}" alt=""><span>${esc(p.name)}<small>${no || `${facts(p)}. ${p.d}`}</small></span></button>`; }).join('')).join(''); endStudio();
}
// ---------- Workshop: design a part of your own ----------
function workshop(from) {
  const q = from ? { ...from.custom } : { type: 'tank', name: '', r: 1.85, h: 8, F: 1200, n: 1, fuel: 'lift', colour: '#f6f4ee' }, d = $('dlg'), T = { tank: 'Fuel tank', engine: 'Engine', nose: 'Nose cone', frame: 'Frame' }, id = '~try'; let url = '';
  const paint = () => {
    const p = Sim.makePart({ ...q, id }), no = career ? Career.canMake(career, q) : '', e = q.type === 'engine'; url = photo(p, 400);
    d.querySelector('.make img').src = url; for (const [k, v] of [['r', q.r.toFixed(2) + ' m'], ['h', q.h.toFixed(1) + ' m'], ['F', q.F.toLocaleString('en-US') + ' kN'], ['n', q.n]]) d.querySelector(`[data-v=${k}]`).textContent = v; d.querySelectorAll('[data-if]').forEach(x => x.hidden = (x.dataset.if === 'engine') !== e);
    d.querySelector('output').innerHTML = `<b>${facts(p)}</b><span>${e ? `Efficiency ${p.isp} s in space, ${p.sl} s at sea level. Lifts ${Math.round(p.F / 9.81 / 1.3).toLocaleString('en-US')} t off Earth.` : p.d}</span>${no ? `<span class="warn">${no}</span>` : ''}`; d.querySelector('[data-i="0"]').disabled = !!no; delete PARTS[id];
  };
  const row = (k, n, lo, hi, st, f) => `<label data-if="${f}"><span>${n}</span><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${k === 'F' ? Math.log10(q.F) : q[k]}"><span data-v="${k}"></span></label>`;
  ask(`<h2>${from ? 'Change' : 'Make'} a part</h2><div class="make"><div><label><span>Type</span><select data-k="type">${Object.entries(T).map(([k, n]) => `<option value="${k}" ${k === q.type ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label><span>Name</span><input data-k="name" maxlength="24" placeholder="My part" value="${esc(q.name)}"></label><label><span>Radius</span><input type="range" data-k="r" min="0.6" max="5" step="0.05" value="${q.r}"><span data-v="r"></span></label>${row('h', 'Length', 0.5, 40, 0.5, 'tank')}${row('F', 'Thrust', 1, 4.9, 0.01, 'engine')}${row('n', 'Nozzles', 1, 30, 1, 'engine')}<label data-if="engine"><span>Made for</span><select data-k="fuel">${Object.entries(Sim.ETYPE).map(([k, e]) => `<option value="${k}" ${k === q.fuel ? 'selected' : ''}>${e.name}</option>`).join('')}</select></label><label><span>Paint</span><input type="color" data-k="colour" value="${q.colour}"></label></div><div><img alt="Your part"><output></output></div></div>`,
    [['Save part', () => { const all = store.get('custom', []); q.name = q.name.trim() || `${T[q.type]} ${all.length + 1}`; q.id = 'u' + uid(); if (from) { const o = all.find(k => k.id === from.id); if (o) o.gone = true; from.custom.gone = true; const old = from.id; past.push(copy(design)); design.forEach(k => { if (k.id === old) k.id = q.id; }); } all.push(q); store.set('custom', all); Sim.makePart(q); drawShelf(); if (from) rebuild(); else addPart(q.id); }],
     ...(from ? [['Remove from shelf', () => { const all = store.get('custom', []), o = all.find(k => k.id === from.id); if (o) o.gone = true; from.custom.gone = true; store.set('custom', all); drawShelf(); rebuild(); }]] : []), ['Cancel', endStudio]]);
  d.oninput = e => { const k = e.target.dataset.k; if (!k) return; const v = e.target.value; if (k === 'F') { const f = 10 ** +v, z = 10 ** Math.max(0, Math.floor(Math.log10(f)) - 1); q.F = Math.round(f / z) * z; } else q[k] = ['r', 'h', 'n'].includes(k) ? +v : v; paint(); }; paint();
}
function edit(fn) { past.push(copy(design)); if (past.length > 80) past.shift(); future = []; fn(); rebuild(); }
function undo(redo) { const a = redo ? future : past, b = redo ? past : future; if (!a.length) return; b.push(copy(design)); design = a.pop(); sel = Math.min(sel, design.length - 1); rebuild(); }
const hosts = (id, slot) => PARTS[id].kind === 'tank' || slot === 'packs' && ['pod', 'coach'].includes(id);
function addPart(id) {
  const p = PARTS[id], no = career && Career.locked(career, id); if (no) return toast(`${p.name}: ${no}`);
  if (p.kind === 'side') {
    let i = sel >= 0 && hosts(design[sel].id, p.slot) ? sel : design.map(d => PARTS[d.id].kind).lastIndexOf('tank');
    if (i < 0) return toast('Side parts bolt onto a tank. Add a tank first.');
    return edit(() => { const s = design[i].side ||= {}; s[p.slot] = s[p.slot] ? Math.min(6, s[p.slot] + 1) : p.n; sel = i; });
  }
  edit(() => { const i = p.kind === 'nose' ? sel > 0 && design[sel].id === 'ring' ? sel + 1 : 0 : sel >= 0 ? sel + 1 : design.length; design.splice(i, 0, { id }); sel = i; });
}
function rebuild() {
  store.set('design2', design); if (sel >= design.length) sel = design.length - 1;
  flight = new Flight(design.length ? design : [{ id: 'probe' }]); view.items = design; view.setShip(flight); view.ship.visible = !!design.length; view.dist = design.length ? clamp(view.H * 1.75 + 8, 14, 420) : 95; view.select(sel);
  $('stack').innerHTML = design.map((d, i) => { const p = PARTS[d.id], s = Object.entries(d.side || {}).filter(q => q[1]).map(([k, n]) => `${n} ${k}`).join(', '); return `<li data-i="${i}" class="${i === sel ? 'on' : ''} ${d.id === 'ring' ? 'ring' : ''}"><span>${esc(p.name)} <small>${s}</small></span>${p.custom ? '<button data-a="ed" aria-label="Change this part">✎</button>' : ''}<button data-a="up" aria-label="Move up">↑</button><button data-a="dn" aria-label="Move down">↓</button><button data-a="rm" aria-label="Remove">✕</button></li>`; }).join('') || '<div class="empty"><b>Your pad is empty.</b><span>Build from the top down: a canopy, a cabin to fly it, a fuel tank, then an engine at the bottom.</span><span>Split rings let you drop empty stages.</span></div>';
  $('stack').querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  const t = sel >= 0 && design[sel].id;
  $('sides').innerHTML = t ? [['fins', 'Fins'], ['legs', 'Legs'], ['packs', 'Canopies'], ['kettles', 'Boosters']].filter(([k]) => hosts(t, k) && !(career && Career.locked(career, k === 'kettles' ? 'kettle' : k))).map(([k, n]) => `<div class="step"><span>${n}</span><button data-s="${k}" data-d="-1" aria-label="Fewer ${n}">−</button><b>${design[sel].side?.[k] || 0}</b><button data-s="${k}" data-d="1" aria-label="More ${n}">+</button></div>`).join('') : '';
  const st = Sim.stats(design), pr = Sim.problems(design), live = st.stages.filter(s => s.dv > 0), mx = Math.max(1, ...live.map(s => s.dv)), cost = Sim.priceOf(design);
  if (career) { const bad = new Set(design.flatMap(d => [d.id, ...Object.keys(d.side || {}).filter(k => d.side[k]).map(k => k === 'kettles' ? 'kettle' : k)]).filter(id => Career.locked(career, id))); for (const id of bad) pr.push(`${esc(PARTS[id].name)}: ${Career.locked(career, id)}`); if (cost > career.money) pr.push(`Costs ${money(cost)}. You have ${money(career.money)}.`); $('go').dataset.no = bad.size || cost > career.money ? 1 : ''; } else $('go').dataset.no = '';
  if (!design.length) { $('sum').innerHTML = career ? `<div class="t"><span>You have</span><b>${money(career.money)}</b></div>` : ''; $('go').disabled = true; $('undo').disabled = !past.length; return; }
  $('sum').innerHTML = `<div class="t"><span class="big">${Math.round(st.dv).toLocaleString('en-US')} m/s</span><span>${st.mass < 100 ? st.mass.toFixed(1) : Math.round(st.mass).toLocaleString('en-US')} t</span></div>${career ? `<div class="t"><span>Cost</span><b>${money(cost)} of ${money(career.money)}</b></div>` : ''}` + live.map((s, i) => `<div class="s" title="Speed this stage can add, and thrust compared with weight"><span>Stage ${i + 1}</span><i><b style="width:${s.dv / mx * 100}%"></b></i><span>${Math.round(s.dv)} · ${(i ? s.twr : s.sea).toFixed(1)}×</span></div>`).join('') + (pr.length ? pr.map(p => `<div class="warn">${p}</div>`).join('') : `<div>${reach(st.dv)}</div>`);
  $('go').disabled = Sim.fatal(design) || !!$('go').dataset.no; $('undo').disabled = !past.length;
}
const reach = v => 'Enough for ' + (v > 18300 ? 'a Moon landing and back, or Mars' : v > 15500 ? 'a one-way Moon landing' : v > 12900 ? 'a trip past the Moon' : v > 9500 ? 'orbit' : v > 2300 ? 'a hop into space' : 'a small hop') + '.';
$('shelf').onclick = e => { if (e.target.dataset.make) return workshop(); const b = e.target.closest('[data-p]'); if (b) addPart(b.dataset.p); };
$('stack').onclick = e => { const li = e.target.closest('li'); if (!li) return; const i = +li.dataset.i, a = e.target.dataset.a; if (!a) { sel = sel === i ? -1 : i; return rebuild(); } if (a === 'ed') return workshop(PARTS[design[i].id]); if (a === 'rm') return edit(() => { design.splice(i, 1); sel = Math.min(i, design.length - 1); }); const j = i + (a === 'up' ? -1 : 1); if (j < 0 || j >= design.length) return; edit(() => { [design[i], design[j]] = [design[j], design[i]]; sel = j; }); };
$('sides').onclick = e => { const { s, d } = e.target.dataset; if (s) edit(() => { const o = design[sel].side ||= {}; o[s] = clamp((o[s] || 0) + +d, 0, 6); if (o[s] === 1 && s !== 'fins') o[s] = +d > 0 ? 2 : 0; }); };
$('undo').onclick = () => undo(); $('go').onclick = () => launch();
function presetList() { const mine = store.get('mine', {}); $('preset').innerHTML = `<option value="">My rockets…</option>${Object.keys(mine).map(k => `<option value="@${k}">${esc(isNaN(k) ? k : 'My slot ' + k)}</option>`).join('')}<option value="+">Save this rocket</option><option value="!">Clear the pad</option>`; }
$('preset').onchange = e => { const v = e.target.value, mine = store.get('mine', {}); if (v === '+') { if (!design.length) { e.target.value = ''; return toast('Build something first.'); } const n = shipName.trim() || `Rocket ${Object.keys(mine).length + 1}`; mine[n] = copy(design); store.set('mine', mine); toast(`Saved as ${esc(n)}`); presetList(); } else if (v) edit(() => { design = v === '!' ? [] : copy(v[0] === '@' ? mine[v.slice(1)] : []); sel = -1; }); e.target.value = ''; e.target.blur(); };

$('name').value = shipName; $('name').oninput = e => { shipName = e.target.value; store.set('name', shipName); }; $('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };

// ---------- Screens ----------
function mode(y) { yard = y; document.body.className = y ? 'yard' : 'fly'; if (y) setMap(false); keys.clear(); bar(); }
function toYard() { if (walker) board(true); view.clear(); mode(true); cur = null; drawLocks(); rebuild(); view.yaw = 0.5; view.pitch = 0.06; }
let lockKey = ''; const drawLocks = () => { const k = career ? career.tech.join() + '|' : 'free'; if (k !== lockKey) { lockKey = k; drawShelf(); } };
function daylight(t) { const w = BODIES[1].w, lit = u => { const p = Sim.absPos(BODIES[1], u), a = Math.PI / 2 + w * u, r = Math.hypot(p.x, p.y); return -(p.x * Math.cos(a) + p.y * Math.sin(a)) / r; }, up = u => lit(u + 600) > lit(u); if (lit(t) > 0.4) return t; for (let i = 1; i < 150; i++) if (lit(t + i * 600) > 0.45 && up(t + i * 600)) return t + i * 600; return t; }
function join(f) { f.others = fleet.filter(r => r.id !== cur); flight = f; view.flags = flags.map(k => ({ ...k })); pumpDir = 0; walker = null; $('outside').hidden = true; document.body.classList.remove('out'); }
function launch(fresh = true) {
  if (Sim.fatal(design) || $('go').dataset.no && yard) return; if (career && !yard && Sim.priceOf(design) > career.money) return toast('You can’t afford another one.');
  if (fresh) { const t = daylight(clock); if (t > clock + 60) toast(`Waited ${dur(t - clock)} for daylight.`); clock = t; }
  view.select(-1); const f = new Flight(design, null, clock); view.clear(); cur = uid(); f.label = shipName.trim() || 'Mail ship'; f.paid = 0; join(f); if (fleet.some(r => r.name === f.label)) f.label += ' ' + (fleet.filter(r => r.name.startsWith(f.label)).length + 1);
  view.setShip(f); mode(false); view.dist = clamp(view.H * 2.25 + 10, 18, 420); toast('Space starts the countdown. G lets the autopilot fly to orbit.', '', 6000); $('view').focus(); planAge = 9; hud(true);
}
function resume(s, id = cur || uid()) { cur = id; const f = new Flight(null, s); view.clear(); join(f); view.setShip(f); mode(false); view.dist = clamp(view.H * 2 + 10, 25, 420); planAge = 9; map.z = 0; hud(true); }
function flyShip(id) {                  // take over a ship already out there, bringing it up to the present
  const rec = fleet.find(r => r.id === id); if (!rec) return; const s = copy(rec.s);
  if (clock > s.t + 1) { const q = Sim.where(rec, clock); if (!q) { fleet = fleet.filter(r => r !== rec); keep(); toast(`${esc(rec.name)} fell back while you were away.`); return bar(); } Object.assign(s, { body: q.body, x: q.x, y: q.y, vx: q.vx, vy: q.vy, met: s.met + clock - s.t, t: clock, warp: 0 }); if (q.landed) s.ang = s.holdAng = q.ang; if (s.node) s.node = null; }
  resume(s, id); flight.label ||= rec.name;
}
function setMap(v) { showMap = v; $('map').hidden = !v; if (v) { map.fit(flight); planAge = 9; } map.hover = null; bar(); $('burn').hidden = !(v || flight.node); }
function bar() {
  const b = yard ? [['ships', `Ships${fleet.length ? ' ' + fleet.length : ''}`], ['office', career ? `Career ${money(career.money)}` : 'Career'], ['album', 'Stamps'], ['help', 'Controls'], ['snd', muted ? 'Sound off' : 'Sound on'], ['full', 'Full screen']] : [['map', 'Map', showMap], ['ships', 'Ships'], ...(career ? [['office', 'Jobs']] : []), ['help', 'Controls'], ['snd', muted ? 'Sound off' : 'Sound on'], ['full', 'Full screen'], ['yard', 'Back to yard']];
  if (innerWidth < 900) b.splice(b.findIndex(q => q[0] === 'full'), 1); if (innerWidth < 700) b.splice(b.findIndex(q => q[0] === 'snd'), 1); if (innerWidth < 600) b.splice(b.findIndex(q => q[0] === 'help'), 1);
  $('menu').innerHTML = b.map(([k, n, p]) => `<button data-m="${k}" ${p === undefined ? '' : `aria-pressed="${p}"`}>${n}</button>`).join('');
}
$('menu').onclick = e => { const m = e.target.dataset.m; e.target.blur(); if (m) act[m](); };
const act = {
  map: () => !yard && setMap(!showMap), ships, office,
  yard: () => { const f = flight; if (f.launched && !f.dead) { if (f.landed && f.body === Sim.HOME) return bringIn(); saveFlight(); toast(`${esc(f.label)} is still out there. Find it under Ships.`); } toYard(); },
  snd: () => { muted = !muted; store.set('muted', muted); if (!muted) snd.on(); else try { speechSynthesis.cancel(); } catch {} bar(); },
  full: () => { const d = document, e = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else { const p = (e.requestFullscreen || e.webkitRequestFullscreen)?.call(e); p?.catch?.(() => toast('Full screen is blocked here.')); } },
  album: () => ask(`<h2>${got.length} of ${GOALS.length} stamps</h2><div id="album">${GOALS.map(g => `<div class="${got.includes(g.id) ? '' : 'no'}">${stamp(g.id)}<b>${g.name}</b>${g.d}</div>`).join('')}</div>`, [['Close']]),
  help: () => ask(`<h2>Controls</h2><p>Climb straight for ten seconds, then tip slowly to the right, over the sea. Keep the nose near the green marker while the air is thick or the rocket breaks. Orbit takes about 7.8 km/s sideways, and roughly eight minutes.</p><p>To dock, put a Letterbox port on the nose of both ships, leave one in orbit, pick it as your target, then press Meet and dock.</p><div class="keys">${[['Countdown, next stage', 'Space'], ['Steer', 'A D or ← →'], ['Throttle', 'W S or ↑ ↓'], ['Full, cut engine', 'Z, X'], ['Hold, forward, back, up, burn', '1 to 5'], ['Open canopy', 'P'], ['Orbit map', 'M'], ['Slower, faster time', ', and .'], ['Autopilot to orbit', 'G'], ['Autopilot landing', 'L'], ['Quicksave, load', 'K, J'], ['Pause', 'Esc'], ['Zoom', 'Pinch or scroll'], ['Turn camera', 'Drag or swipe sideways'], ['Go outside, back in', 'E'], ['Thrusters ahead, back, left, right', 'I N U O'], ['Undo, redo in the yard', '⌘Z, ⇧⌘Z'], ['Remove a part', 'Delete']].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`, [['Got it']])
};
function saveFlight() { const f = flight; if (!f.launched || f.dead) return; clock = Math.max(clock, f.t); const rec = { id: cur, name: f.label || 'Mail ship', s: f.save() }, i = fleet.findIndex(r => r.id === cur); if (i < 0) fleet.push(rec); else fleet[i] = rec; keep(); }
function bringIn() {                    // back on Earth: the ship comes home, and in a career its parts are worth something
  const f = flight; clock = Math.max(clock, f.t); fleet = fleet.filter(r => r.id !== cur); if (career) { const v = Career.salvage(f); career.money += v; toast(`Recovered ${esc(f.label)}: ${money(v)} back.`); } else toast(`${esc(f.label)} is home.`); keep(); toYard();
}
function panel(html, on) { ask(html, [['Close']]); $('dlg').onclick = e => { const d = e.target.closest('[data-do]')?.dataset; if (d) on(d.do, d.id); }; }
function ships() {
  if (!yard) saveFlight(); const T = yard ? clock : flight.t;
  const row = r => { const q = Sim.where(r, T), me = r.id === cur, b = q && BODIES[q.body], k = q && !q.landed && Sim.orbit(q, b.mu); return `<div><span><b>${esc(r.name)}</b><small>${!q ? 'Lost' : q.landed ? `On ${the(q.body)}` : k.pe > b.R && isFinite(k.ap) ? `Around ${the(q.body)}, ${km(k.pe - b.R)} by ${km(k.ap - b.R)}` : `Near ${the(q.body)}`}, ${Math.round(Sim.massOf(r.s.secs)).toLocaleString('en-US')} t</small></span>${me ? '<small>You are here</small>' : `<button data-do="fly" data-id="${r.id}" ${q ? '' : 'disabled'}>Fly</button>${yard ? '' : `<button data-do="aim" data-id="${r.id}" ${q ? '' : 'disabled'}>Target</button>`}<button data-do="end" data-id="${r.id}">Retire</button>`}</div>`; };
  panel(`<h2>Ships</h2>${fleet.length ? `<div class="list">${fleet.map(row).join('')}</div>` : '<p>Nothing is flying yet. Ships you leave in space stay there, and you can come back to them.</p>'}`, (a, id) => { $('dlg').close(); if (a === 'fly') { if (!yard) saveFlight(); flyShip(id); } if (a === 'aim') { target(id); } if (a === 'end') ask('<h2>Retire this ship?</h2><p>It will be gone for good.</p>', [['Retire it', () => { fleet = fleet.filter(r => r.id !== id); flight.others = flight.others.filter(r => r.id !== id); keep(); bar(); }], ['Keep it']]); });
}
function office() {
  const c = career; if (!c) return ask('<h2>Career</h2><p>Right now everything is free and unlocked. In a career you start with $100M and a few parts. Fly jobs for money, take readings for research, and unlock the rest.</p>', [['Start a career', () => { career = Career.fresh(); Career.offers(career); keep(); if (yard) { drawLocks(); rebuild(); } bar(); office(); }], ['Stay in free play']]);
  Career.offers(c); const pay = j => `${money(j.pay)}`;
  panel(`<h2>Post office</h2><div class="cash"><div><b>${money(c.money)}</b>to spend</div><div><b>${+c.points.toFixed(1)}</b>research points</div><div><b>${c.done}</b>jobs done</div></div>
<h3>Your jobs</h3><div class="list">${c.taken.map(j => `<div><span><b>${j.text}</b><small>${money(j.pay - j.adv)} when done</small></span><button data-do="drop" data-id="${j.id}">Give up</button></div>`).join('') || '<div>None yet.</div>'}</div>
<h3>On offer</h3><div class="list">${c.offers.map(j => `<div><span><b>${j.text}</b><small>Pays ${pay(j)}, a fifth of it now</small></span><button data-do="take" data-id="${j.id}" ${c.taken.length > 3 ? 'disabled' : ''}>Take</button></div>`).join('')}</div>
<h3>Research</h3><div class="list">${Career.TECH.map(t => { const has = c.tech.includes(t.id), need = t.need && !c.tech.includes(t.need) && Career.TECH.find(q => q.id === t.need).name; return `<div><span><b>${t.name}</b><small>${t.parts.map(p => PARTS[p].name).join(', ')}. ${t.d}</small></span>${has ? '<small>Done</small>' : `<button data-do="learn" data-id="${t.id}" ${need || c.points < t.cost ? 'disabled' : ''}>${need ? 'After ' + need : t.cost + ' points'}</button>`}</div>`; }).join('')}</div>${yard ? '<p><button data-do="quit">End career</button></p>' : ''}`, (a, id) => {
    if (a === 'take') Career.take(c, id, yard ? clock : flight.t); if (a === 'drop') Career.drop(c, id); if (a === 'learn' && Career.research(c, id)) snd.ding();
    if (a === 'quit') return ask('<h2>End this career?</h2><p>Your money, jobs and research are wiped. Ships and rockets stay.</p>', [['Keep going', office], ['End it', () => { career = null; keep(); drawLocks(); rebuild(); bar(); }]]); keep(); if (yard) { drawLocks(); rebuild(); } bar(); const y = $('dlg').scrollTop; office(); $('dlg').scrollTop = y; });
}
function target(id) { const f = flight, on = f.tgt !== id; f.tgt = on ? id : null; if (['tgt', 'stop'].includes(f.sas)) f.sas = 'hold'; if (f.auto === 'meet') f.setAuto(null); hud(true); if (on) toast(`Target: ${esc(f.target?.name || '')}`); }
// ---------- Outside ----------
function stepOut() { const f = flight, no = Walker.can(f); if (no) return toast(no); setMap(false); f.setWarp(0); f.input.turn = 0; walker = new Walker(f); view.walker = walker; view.last_ = view.dist; view.dist = 9; view.pitch = Math.max(0.12, view.pitch); document.body.classList.add('out'); $('outside').hidden = false; $('outside').innerHTML = `<span>${walker.float ? 'WASD to drift, Space up, C down' : 'WASD to walk, Shift to run, Space to jump'}</span>${walker.float ? '' : '<button data-o="flag">Plant flag</button><button data-o="dig">Take sample</button>'}<button data-o="in" class="main">Back inside</button>`; if (!walker.float && f.body !== Sim.HOME) { f.goal('walk'); voice.say(`We are walking on ${the(f.body)}`); } jobs(); }
function board(quiet) { if (!walker) return; if (!quiet && !walker.near) return toast('Get closer to the ship first.'); walker = view.walker = null; view.dist = view.last_ || 40; document.body.classList.remove('out'); $('outside').hidden = true; }
$('outside').onclick = e => { const o = e.target.dataset.o; e.target.blur(); if (o) out[o](); };
const out = { in: () => board(), flag: () => { if (!walker || walker.float) return; const p = walker.at(), k = { body: flight.body, a: p.a, z: walker.z + 1.2 }; flags.push(k); if (flags.length > 60) flags.shift(); store.set('flags', flags); view.flags = flags.map(q => ({ ...q })); toast(`Flag planted on ${the(flight.body)}`); snd.thud(0.3, 500, 0.2); }, dig: () => { if (walker && !walker.float) reading('sample'); } };
function reading(kind) { if (!career) return toast('Samples and readings count in a career.'); const r = Career.read(career, flight, kind); if (!r.v) return toast('You already have this one.'); keep(); snd.ding(); toast(`${r.text}: ${r.v} research points`); hud(true); }
function jobs() { if (!career || yard) return; for (const j of Career.check(career, flight, !!walker && !walker.float)) { snd.ding(); voice.say('Job complete'); toast(`<b>Job done: ${money(j.pay - j.adv)}</b><br>${j.text}`, '', 6500); keep(); } }
function over() { fleet = fleet.filter(r => r.id !== cur); keep(); ask(`<h2>Lost in the post</h2><p>${flight.dead}</p><p>Flew for ${dur(flight.met)} and got as high as ${km(flight.maxAlt)}.</p>`, [['Try again', () => launch()], ...(quick ? [['Load quicksave', back]] : []), ['Back to yard', toYard]]); }
let quick = null; const back = () => { fleet = copy(quick.fleet); clock = quick.s.t; flags = store.get('flags', []); const l = quick.label; resume(quick.s, quick.id); flight.label = l; };

// ---------- HUD ----------
const MODES = [['hold', 'Hold'], ['pro', 'Forward'], ['retro', 'Back'], ['up', 'Up'], ['node', 'Burn']];
$('modes').innerHTML = MODES.map(([k, n], i) => `<button data-sas="${k}" title="Key ${i + 1}">${n}</button>`).join('');
$('modes').onclick = e => { const k = e.target.dataset.sas; if (k) setSas(k); e.target.blur(); };
function setSas(k) { const f = flight; if (k === 'node' && !f.node) return toast('Plan a burn on the map first.'); if (f.auto) f.setAuto(null); f.sas = f.sas === k ? 'off' : k; f.holdAng = f.ang; }
$('throttle').oninput = e => { flight.thr = e.target.value / 100; }; $('throttle').onchange = e => e.target.blur();
$('clock').innerHTML = '<button id="slow" aria-label="Slower time" title="Key ,">◀◀</button><b id="warp">1×</b><button id="fast" aria-label="Faster time" title="Key .">▶▶</button><span id="met"></span>';
const warp = d => { const f = flight; if (f.auto && d) f.setAuto(null); const w = f.warp; f.setWarp(w + d); if (d > 0 && f.warp === w) toast(!f.launched ? 'Time warp works once you are flying.' : f.landed ? 'Time warp works after your first landing.' : f.thrusting ? 'Cut the engine to warp faster.' : w >= WARPS.length - 1 ? 'That is as fast as time goes.' : 'Get above the air to warp faster.'); };
$('slow').onclick = e => { warp(-1); e.target.blur(); }; $('fast').onclick = e => { warp(1); e.target.blur(); };
$('stages').onclick = e => { const a = e.target.dataset.a; e.target.blur(); if (a === 'stage') flight.stage(); if (a === 'chute') chute(); if (a === 'out') stepOut(); if (a === 'read') reading(); if (a === 'undock') flight.undock(); if (a === 'home') bringIn(); if (a) auto(a); };
$('stages').onpointerdown = e => { pumpDir = +e.target.dataset.pump || 0; };
function auto(a) { const f = flight; if (a !== 'ascend' && a !== 'land') return; if (f.auto) return f.setAuto(null); if (f.b.gas && a === 'land') return toast(`${f.b.name} has no ground to land on.`); if (a === 'land' && f.landed) return toast('Already on the ground.'); if (a === 'ascend' && !f.landed && f.orb.pe > f.b.floor) return toast('Already in orbit.'); f.setAuto(a); toast(a === 'land' ? 'Autopilot is landing. Steer to take over.' : 'Autopilot is flying to orbit. Steer to take over.'); }
function chute() { if (!flight.openChute()) toast(flight.chute ? 'Canopy is already out.' : 'No canopy on board.'); }
let hudT = 0; const put = (id, h) => { const e = $(id); if (e._h !== h) { e._h = h; e.innerHTML = h; } };
function hud(force) {
  const f = flight, o = f.orb, b = f.b; gauge(f); if (document.activeElement !== $('throttle')) $('throttle').value = f.thr * 100; $('thrv').textContent = Math.round(f.thr * 100) + '%';
  if (!force && (hudT += 1) % 6) return;
  const low = f.agl < 5e3 || !b.atm && f.agl < 2e4, V = f.low ? f.air.v : f.speed;
  put('nums', `<span>${low ? 'Above ground' : 'Altitude'}</span><div class="big">${km(low ? Math.max(0, f.agl) : f.alt)}</div><div><span>${f.low ? 'Speed' : 'Orbital speed'}</span><b>${V < 100 ? V.toFixed(1) : Math.round(V).toLocaleString('en-US')} m/s</b></div><div><span>Climb</span><b>${f.vert.toFixed(Math.abs(f.vert) < 100 ? 1 : 0)} m/s</b></div><div><span>Crew feels</span><b>${(f.landed ? b.mu / f.r ** 2 / 9.80665 : f.gf).toFixed(1)} g</b></div>${f.mach > 0.05 ? `<div><span>Mach</span><b>${f.mach.toFixed(1)}</b></div>` : ''}${f.q > 0.1 ? `<div><span>Air pressure</span><b>${f.q.toFixed(1)} kPa</b></div>` : ''}${f.landed ? `<div><span>On</span><b>${b.name}</b></div>` : `<div><span>High point</span><b>${isFinite(o.ap) ? km(o.ap - b.R) : 'Escaping'}</b></div><div><span>in</span><b>${dur(o.toAp)}</b></div><div><span>Low point</span><b>${o.pe < b.R ? 'Ground' : km(o.pe - b.R)}</b></div><div><span>Around</span><b>${b.name}</b></div>`}${f.heat > 0.05 ? `<div><span>Skin</span><b>${Math.round(f.temp - 273).toLocaleString('en-US')} °C</b></div><div class="fuel hot"><b style="width:${Math.min(100, f.heat * 100)}%"></b></div>` : ''}`);
  put('met', f.count !== null ? `T− ${dur(Math.ceil(f.count))}` : f.launched ? `T+ ${dur(f.met)}` : 'On the pad'); put('warp', WARPS[f.warp].toLocaleString('en-US') + '×');
  const g = b.mu / f.r ** 2, a = f.nextAction(), n = f.secs.length;
  put('stages', f.secs.map((s, i) => { const dv = s.F && s.fuel > 0 ? s.F / s.mdot * Math.log(Sim.massOf(f.secs.slice(i)) / (Sim.massOf(f.secs.slice(i)) - s.fuel)) : 0; return `<div class="s ${i ? '' : 'on'}"><div><span>${s.cap ? 'Fuel' : s.mate ? esc(s.mate.name) : s.command ? 'Capsule' : 'Stage'}</span><span>${s.mate ? s.cap ? Math.round(s.fuel) + ' t' : '' : s.cap ? Math.round(dv).toLocaleString('en-US') + ' m/s' : ''}</span></div>${s.cap ? `<div class="fuel"><b style="width:${s.fuel / s.cap * 100}%"></b></div>` : ''}${s.kn && !s.kgone ? `<div>Boosters</div><div class="fuel"><b style="width:${s.kf / PARTS.kettle.fuel * 100}%;background:var(--red)"></b></div>` : ''}</div>`; }).reverse().join('') + `<div>Push ${((f.secs[0].lit || f.secs[0].klit ? f.engineForce(1) : f.secs[0].mdsl * Math.min(1, f.rho() / 1.225) + f.secs[0].F * (1 - Math.min(1, f.rho() / 1.225)) + (f.secs[0].kn && !f.secs[0].kgone ? f.secs[0].kn * 3030 : 0)) / f.mass / g).toFixed(1)}× weight</div>` + (a ? `<button class="${a === 'Separate' && f.secs[0].fuel > 0 || a === 'Hold countdown' ? '' : 'main'}" data-a="stage">${a}</button>` : '') + (f.secs.some(s => s.chutes) && !f.chute && a !== 'Open canopy' && f.launched && f.b.atm && !f.landed ? '<button data-a="chute">Open canopy</button>' : '') + (f.mated ? `<button data-a="undock">Undock</button>${f.mated.cap ? '<div class="row"><button data-pump="1" style="flex:1">Fuel in</button><button data-pump="-1" style="flex:1">Fuel out</button></div>' : ''}` : '') + (f.launched && career && Career.worth(career, f) ? `<button data-a="read">Take reading, +${Career.worth(career, f)}</button>` : '') + (f.launched && !Walker.can(f) && (f.landed || f.orb.pe > b.R) ? '<button data-a="out">Go outside</button>' : '') + (f.landed && f.launched && f.body === Sim.HOME ? '<button class="main" data-a="home">Recover ship</button>' : '') + `<button data-a="${f.landed || f.vert > 0 && o.pe < b.floor ? 'ascend' : 'land'}" aria-pressed="${!!f.auto}" ${b.gas && !f.auto ? 'hidden' : ''}>${f.auto ? 'Autopilot on' : f.landed || f.vert > 0 && o.pe < b.floor ? 'Fly to orbit' : 'Land for me'}</button>`);
  document.querySelectorAll('#modes button').forEach(q => q.setAttribute('aria-pressed', f.sas === q.dataset.sas));
  burnCard();
}
// The dial: horizon behind, your rocket in the middle, markers around the rim.
function gauge(f) {
  const c = $('gauge'), g = c.getContext('2d'), R = 180, up = f.up, scr = a => -(a - up) - Math.PI / 2; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 360, 360); g.translate(R, R);
  g.save(); g.beginPath(); g.arc(0, 0, 146, 0, 7); g.clip(); g.fillStyle = f.inAir ? `rgb(${f.b.sky.map(v => v * 225 + 25)})` : '#2b3263'; g.fillRect(-R, -R, 360, 360); g.fillStyle = f.b.sea ? '#6f8450' : f.b.col; g.fillRect(-R, 0, 360, R); g.fillStyle = '#fff'; g.fillRect(-R, -2, 360, 4); g.restore();
  g.lineWidth = 5; g.strokeStyle = '#1d2440'; g.beginPath(); g.arc(0, 0, 146, 0, 7); g.stroke();
  for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, l = i % 6 ? 8 : 16; g.lineWidth = i % 6 ? 3 : 5; g.beginPath(); g.moveTo(Math.cos(a) * 143, Math.sin(a) * 143); g.lineTo(Math.cos(a) * (143 - l), Math.sin(a) * (143 - l)); g.stroke(); }
  const mark = (a, col, d) => { a = scr(a); g.save(); g.rotate(a); g.translate(161, 0); g.rotate(-a); g.fillStyle = col; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 4.5; g.lineCap = 'round'; g.beginPath(); d(); g.restore(); };
  const w = f.low ? f.air : { x: f.vx, y: f.vy, v: f.speed }; if (w.v > 1) { const v = Math.atan2(w.y, w.x); mark(v + Math.PI, '#d3273e', () => { g.moveTo(-6, -6); g.lineTo(6, 6); g.moveTo(6, -6); g.lineTo(-6, 6); g.stroke(); }); mark(v, '#1b8a5a', () => { g.arc(0, 0, 6, 0, 7); g.stroke(); }); }
  if (f.node) mark(Math.atan2(f.node.by, f.node.bx), '#d9820f', () => { g.moveTo(-6, 0); g.lineTo(6, 0); g.moveTo(0, -6); g.lineTo(0, 6); g.stroke(); });
  g.rotate(scr(f.ang) + Math.PI / 2); g.fillStyle = '#fff'; g.strokeStyle = '#1d2440'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, -92); g.quadraticCurveTo(28, -50, 22, 40); g.lineTo(42, 66); g.lineTo(-42, 66); g.lineTo(-22, 40); g.quadraticCurveTo(-28, -50, 0, -92); g.fill(); g.stroke(); g.fillStyle = '#d3273e'; g.fillRect(-20, 6, 40, 13); g.fillStyle = '#2a56c6'; g.fillRect(-20, 19, 40, 11);
  g.strokeStyle = '#d3273e'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, -100); g.lineTo(0, -140); g.stroke();
}
function burnCard() {
  const f = flight, n = f.node, e = $('burn'); e.hidden = !!walker || !(n || showMap || f.target); if (e.hidden) return;
  const rel = f.target && f.relative(), shut = rel ? -(rel.x * rel.vx + rel.y * rel.vy) / (rel.d || 1) : 0;
  const card = f.tgt && f.target ? `<strong style="font-size:20px">${esc(f.target.name)}</strong>${rel ? `<div class="row" style="justify-content:space-between"><span>${km(rel.d)} away</span><b>${Math.abs(shut) < 0.05 ? 'Still' : (shut > 0 ? 'Closing ' : 'Opening ') + Math.abs(shut).toFixed(1) + ' m/s'}</b></div>` : '<div>Around another world</div>'}<div class="row" style="justify-content:space-between"><span>Thruster gas</span><b>${f.gasCap ? Math.round(f.gas / f.gasCap * 100) : 0}%</b></div><button class="main" data-x="meet" style="min-height:38px;font-size:15px">${f.auto && (f.auto === 'meet' || f.then) ? 'Stop autopilot' : 'Meet and dock'}</button><div class="pad4"><button data-x="face" aria-pressed="${f.sas === 'tgt'}">Face it</button><button data-x="match" aria-pressed="${f.sas === 'stop'}">Match speed</button><button data-j="i">Ahead</button><button data-j="n">Back</button><button data-j="u">Left</button><button data-j="o">Right</button></div>` : '';
  if (!n && !showMap) return put('burn', card);
  if (!n) return put('burn', card + `<strong style="font-size:20px">Plan a burn</strong><div>Click your path where you want to fire the engine.</div><div class="row">${BODIES.map(b => `<button data-look="${b.i}" style="padding:0 7px;font-size:13px">${b.name}</button>`).join('')}</div>`.replace('class="row"', 'class="row" style="flex-wrap:wrap;gap:4px"'));
  const left = Math.hypot(n.bx, n.by), wait = n.t - f.t, st = (k, name, v) => `<div class="step"><span>${name}</span><button data-n="${k}" data-d="-1" aria-label="Less ${name}">−</button><b>${v}</b><button data-n="${k}" data-d="1" aria-label="More ${name}">+</button></div>`;
  put('burn', `<div class="row" style="justify-content:space-between"><span class="big">${left.toFixed(left < 100 ? 1 : 0)} m/s</span><span>${wait > 0 ? 'in ' + dur(wait) : 'now'}, ${dur(f.burnTime(left))} long</span></div>` + (n.used ? '' : st('pro', 'Forward', n.pro.toFixed(1)) + st('rad', 'Outward', n.rad.toFixed(1)) + st('t', 'Time', dur(wait))) + `<div class="row"><button class="main" data-x="go" style="min-height:38px;font-size:15px">${f.auto === 'node' ? 'Stop autopilot' : 'Burn for me'}</button><button data-x="del">Delete</button></div>`);
}
let nudge = null, jet = null;
$('burn').onpointerdown = e => { const { n, d, look, x, j } = e.target.dataset, f = flight; if (j) { keys.add(j); jet = j; if (f.auto) f.setAuto(null); } if (x === 'face' || x === 'match') { if (f.auto) f.setAuto(null); const k = x === 'face' ? 'tgt' : 'stop'; f.sas = f.sas === k ? 'hold' : k; f.holdAng = f.ang; hud(true); } if (x === 'meet') { if (f.auto) f.setAuto(null); else if (f.landed) toast('Get to orbit first.'); else { f.node = null; f.warp = 0; f.setAuto('meet'); toast('Autopilot is meeting your target. It can take a few orbits.', '', 5000); } hud(true); } if (look) map.look(+look); if (x === 'del') { if (flight.auto) flight.setAuto(null); flight.node = null; planAge = 9; hud(true); } if (x === 'go') { if (flight.auto) flight.setAuto(null); else { flight.warp = 0; flight.setAuto('node'); } hud(true); } if (n) { nudge = { n, d: +d, t: 0 }; tweak(0.5, e.shiftKey); } };
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { nudge = null; pumpDir = 0; if (jet) { keys.delete(jet); jet = null; } });
$('burn').addEventListener('click', e => { if (e.detail === 0 && e.target.dataset.n) { nudge = { n: e.target.dataset.n, d: +e.target.dataset.d, t: 0 }; tweak(1); nudge = null; } else if (e.detail === 0 && (e.target.dataset.x || e.target.dataset.look)) $('burn').onpointerdown(e); });
function tweak(k) { const q = flight.node; if (!q || q.used) return; let { t, pro, rad } = q; if (nudge.n === 'pro') pro += nudge.d * k; if (nudge.n === 'rad') rad += nudge.d * k; if (nudge.n === 't') t = Math.max(flight.t + 5, t + nudge.d * k * Math.min(flight.orb.T || 1e4, 1e6) / 1500); if (flight.auto) flight.setAuto(null); flight.planNode(t, pro, rad); planAge = 9; }

// ---------- Input. Command shortcuts stay with macOS, and no F-keys or Ctrl. ----------
const keys = new Set(), cv = [$('view'), $('map')];
addEventListener('keydown', e => {
  snd.on(); const k = e.key.toLowerCase();
  if ($('dlg').open) return;
  if (e.target.matches('select,input:not([type=range])')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) { keys.clear(); if (yard && k === 'z' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); undo(e.shiftKey); } return; }
  if (['escape', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault(); else if (k === 'tab' || k === 'enter') return;
  if (yard) { if (k === ' ' && !e.repeat) { if (e.target.matches('button')) e.target.blur(); launch(); } if ((k === 'backspace' || k === 'delete') && sel >= 0) { e.preventDefault(); edit(() => { design.splice(sel, 1); sel = Math.min(sel, design.length - 1); }); } if (k === 'arrowup' || k === 'arrowdown') { sel = clamp(sel + (k === 'arrowup' ? -1 : 1), 0, design.length - 1); rebuild(); } if (k === 'escape') { sel = -1; rebuild(); } if (k === 'f') act.full(); return; }
  keys.add(k); if (e.repeat) return; const f = flight; if (f.dead) return;
  if (walker) { ({ e: () => board(), escape: () => board(), b: out.flag, r: out.dig, f: act.full })[k]?.(); return; }
  if ('inuo'.includes(k) && f.auto) f.setAuto(null);
  ({ ' ': () => f.stage(), e: stepOut, z: () => { f.thr = 1; f.setWarp(Math.min(f.warp, 2)); }, x: () => f.thr = 0, m: act.map, ',': () => warp(-1), '.': () => warp(1), p: chute, g: () => auto('ascend'), l: () => auto('land'), f: act.full, '1': () => setSas('hold'), '2': () => setSas('pro'), '3': () => setSas('retro'), '4': () => setSas('up'), '5': () => setSas('node'), '/': () => f.setWarp(0), k: () => { if (f.dead || !f.launched) return toast('Launch first.'); saveFlight(); quick = { s: f.save(), fleet: copy(fleet), id: cur, label: f.label }; toast('Saved. J loads it.'); }, j: () => quick ? back() : toast('No quicksave yet. K saves.'), escape: () => showMap ? setMap(false) : ask(`<h2>Paused</h2>${career ? '<p>Restarting pays for a new rocket.</p>' : ''}`, [['Keep flying'], ['Restart launch', () => launch()], ['Back to yard', act.yard]]) })[k]?.();
});
addEventListener('keyup', e => { keys.delete(e.key.toLowerCase()); if (e.key === 'Meta') keys.clear(); });
addEventListener('blur', () => keys.clear());
document.querySelectorAll('[data-hold]').forEach(b => { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.hold > 0 ? 'a' : 'd'); }; b.onpointerup = b.onpointercancel = () => { keys.delete('a'); keys.delete('d'); }; });
const zoom = (k, x, y) => showMap ? map.zoom(1 / k, x, y) : view.dist = clamp(view.dist * k, walker ? 3 : 7, yard ? 600 : 6000);
const turn = (dx, dy) => { if (showMap) { map.px += dx; map.py += dy; } else { view.yaw -= dx * 0.006; view.pitch = clamp(view.pitch + dy * 0.005, yard ? -0.03 : -1.35, 1.35); } };
const pts = new Map(); let moved = 0, gap = 0;
for (const c of cv) {
  c.addEventListener('wheel', e => { e.preventDefault(); const u = e.deltaMode === 1 ? 16 : 1, dx = e.deltaX * u, dy = e.deltaY * u; if (e.ctrlKey) zoom(Math.exp(clamp(dy, -40, 40) * 0.011), e.clientX, e.clientY); else if (showMap && (Math.abs(dx) > 0 || e.shiftKey)) turn(-dx, -dy); else { if (Math.abs(dx) > Math.abs(dy)) turn(-dx * 0.7, 0); else zoom(Math.exp(clamp(dy, -120, 120) * 0.0022), e.clientX, e.clientY); } }, { passive: false });
  let gs = 1; c.addEventListener('gesturestart', e => { e.preventDefault(); gs = 1; }); c.addEventListener('gesturechange', e => { e.preventDefault(); if (pts.size) return; zoom(gs / e.scale, e.clientX, e.clientY); gs = e.scale; }); c.addEventListener('gestureend', e => e.preventDefault());   // Safari trackpad pinch
  c.addEventListener('pointerdown', e => { snd.on(); c.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; c.focus?.(); });
  c.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) { if (showMap) { map.hover = map.near(e.clientX, e.clientY); } return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size > 1) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; turn(dx / 2, dy / 2); } else turn(dx, dy); });
  const end = e => { if (!pts.delete(e.pointerId) || e.type === 'pointercancel' || moved > 6) return; if (yard) { sel = design.length ? view.pick(e.clientX, e.clientY) : -1; rebuild(); } else if (showMap && map.ship(e.clientX, e.clientY)) target(map.ship(e.clientX, e.clientY)); else if (showMap && !flight.landed && !flight.node?.used) { const h = map.near(e.clientX, e.clientY, 22); if (h) { const n = flight.node; flight.warp = 0; if (flight.auto) flight.setAuto(null); flight.planNode(Math.max(h[2], flight.t + 20), n ? n.pro : 0, n ? n.rad : 0); planAge = 9; hud(true); } } };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
}
document.addEventListener('gesturestart', e => e.preventDefault());

// ---------- Events from the simulation ----------
function handle(e) {
  const f = flight;
  switch (e.type) {
    case 'dock': view.setShip(f); fleet = fleet.filter(q => q.id !== e.id); saveFlight(); snd.thud(0.8, 220, 0.6); voice.say('Contact. Docking confirmed'); toast(`Docked with ${esc(e.name)}`, '', 5000); jobs(); break;
    case 'undock': view.setShip(f); fleet.push(e.rec); saveFlight(); snd.thud(0.5, 400, 0.4); toast('Undocked'); break; case 'say': toast(e.text, '', 5000); break;
    case 'liftoff': if (career && !f.paid) { f.paid = 1; career.money -= Sim.priceOf(design); keep(); } break;
    case 'debris': view.drop(e, f); view.setShip(f); snd.thud(0.6, 700, 0.3); break;
    case 'stage': if (e.a === 'Start countdown') { toast('Countdown started'); voice.say('Ten', 1); } else if (e.a === 'Separate') { toast('Stage separation'); voice.say('Stage separation'); } else if (e.a === 'Hold countdown') { toast('Countdown stopped'); voice.say('Hold, hold, hold', 1); } else if (e.a === 'Drop boosters') { toast('Booster separation'); voice.say('Booster separation'); } break;
    case 'count': voice.say(String(e.n), 1); break;
    case 'abort': toast('Launch aborted: not enough thrust to leave the pad.', '', 6000); voice.say('Abort', 1); break;
    case 'call': toast(e.text); voice.say(e.text, e.text === 'Liftoff'); if (e.text === 'Ignition') snd.thud(1, 260, 2.5); if (e.text === 'Supersonic') snd.thud(0.7, 500, 0.6); break;
    case 'dry': toast(f.secs.length > 1 ? 'Stage empty. Space to separate.' : 'Out of fuel.'); break;
    case 'kdry': toast('Boosters empty. Space to drop them.'); break;
    case 'chute': toast('Canopy armed. It opens when it is safe.'); break; case 'open': snd.thud(0.5, 900, 0.5); break;
    case 'soi': toast(`Now in ${the(e.body)}’s pull`); map.z = 0; if (showMap) map.fit(f); break;
    case 'floor': toast(f.b.atm ? 'Entering the atmosphere' : 'Getting low'); break;
    case 'nodedone': toast('Burn complete'); break; case 'autooff': toast('Autopilot off. You have control.'); break;
    case 'land': voice.say(e.wet ? 'Splashdown' : 'Touchdown'); snd.thud(0.5, 250, 0.4); toast(`${e.wet ? 'Splashdown' : 'Touchdown'} on ${BODIES[e.body].name === 'Moon' ? 'the Moon' : BODIES[e.body].name} at ${e.v.toFixed(1)} m/s`, '', 5000); saveFlight(); break;
    case 'boom': view.boom(f); snd.thud(1, 500, 1.8); if (walker) board(true); if (career && career.money < 60) { career.money = 60; toast('The ministry topped you up to $60M.'); } fleet = fleet.filter(r => r.id !== cur); keep(); setTimeout(() => { if (flight === f && !yard) over(); }, 1700); break;
    case 'goal': if (!got.includes(e.id)) { got.push(e.id); store.set('got', got); const g = GOALS.find(q => q.id === e.id); snd.ding(); toast(`${stamp(e.id).replaceAll('m-' + e.id, 't-' + e.id)}<span><b>${g.name}</b>New stamp for your album</span>`, 'goal', 5500); } break;
  }
}

// ---------- Loop: runs at the display's own rate, 120 Hz on ProMotion ----------
let last = 0, saveT = 0, jobT = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = now - last, dt = Math.min(raw / 1000, 0.05); last = now; if (document.hidden || dt <= 0) return; if (raw < 200) view.pace(raw);
  const f = flight; paused = $('dlg').open;
  if (!yard && !paused) {
    if (walker) { const d = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0); walker.step(dt, { f: d('w', 'arrowup') - d('s', 'arrowdown'), r: d('d', 'arrowright') - d('a', 'arrowleft'), u: d(' ', ' ') - d('c', 'c'), run: keys.has('shift') }, view.yaw); f.input.turn = 0; f.setWarp(0); } else {
    const h = k => keys.has(k) ? 1 : 0; if (f.auto !== 'meet') { f.input.tx = h('i') - h('n'); f.input.ty = h('u') - h('o'); } if (f.input.tx || f.input.ty) { if (f.warp > 1) f.setWarp(0); } if (pumpDir) f.pump(pumpDir, dt * 20);
    const L = keys.has('a') || keys.has('arrowleft'), R = keys.has('d') || keys.has('arrowright'); f.input.turn = (L ? 1 : 0) - (R ? 1 : 0); if (f.input.turn && f.warp > 2) f.setWarp(0);
    const up = keys.has('w') || keys.has('arrowup') || keys.has('+') || keys.has('='), dn = keys.has('s') || keys.has('arrowdown') || keys.has('-'); if (up || dn) { f.thr = clamp(f.thr + (up ? 1 : -1) * dt * 0.8, 0, 1); if (f.auto) f.setAuto(null); } }
    if (nudge && (nudge.t += dt) > 0.3) tweak(dt * (nudge.t < 1.5 ? 15 : nudge.t < 3 ? 100 : 500));
    f.advance(dt); while (f.events.length) handle(f.events.shift());
    if ((saveT += dt) > 5) { saveT = 0; if (f.launched && !f.dead && (f.canRail() || f.landed)) saveFlight(); }
    if ((planAge += dt) > (f.thrusting ? 0.1 : 0.5) && (showMap || f.node)) { planAge = 0; plan = f.landed ? {} : { legs: f.path(4), next: f.node ? f.nodePath(4) : null }; if (f.node && !f.node.used && f.node.t < f.t - 1500 && !f.auto) f.node = null; }
    if ((jobT += dt) > 0.6) { jobT = 0; jobs(); } hud();
  }
  const F = f.secs[0].lit && !f.dead && !paused && !yard ? Math.min(1, f.engineForce() / Math.max(60, f.secs[0].F + f.secs[0].kn * 190)) : 0; snd.set(f.thrusting ? 0.35 + F * 0.65 : 0, Math.min(1, f.rho()));
  if (showMap && !yard) map.draw(f, plan); else view.render(f, paused && !yard ? 0 : dt, { yard });
  const m = !yard && !showMap && !walker && view.mark, e = $('mark'); e.hidden = !(m && m.on && m.d > 60); if (!e.hidden) { e.style.left = m.x * innerWidth + 'px'; e.style.top = m.y * innerHeight + 'px'; e.innerHTML = `<span>${esc(m.name)} ${km(m.d)}</span>`; }
}
function size() { const w = innerWidth, h = innerHeight; view.resize(w, h); map.resize(w, h); if (!yard && showMap) map.fit(flight); bar(); }
addEventListener('resize', size);
document.addEventListener('visibilitychange', () => { if (document.hidden) { snd.set(0, 0); if (!yard && flight.launched && !flight.dead) saveFlight(); } });
addEventListener('pagehide', () => { if (!yard && flight.launched && !flight.dead) saveFlight(); });

function start(d) {
  drawLocks(); presetList(); rebuild(); size(); toYard(); $('load').remove(); if (d && d.f) resume(d.f, d.id || uid());
  window.claude?.hot?.snapshot?.(() => ({ f: !yard && !flight.dead ? flight.save() : null, id: cur })); window.game = { get flight() { return flight; }, view, map, launch, resume, get walker() { return walker; }, get fleet() { return fleet; }, get career() { return career; }, get clock() { return clock; }, set design(d) { edit(() => { design = d; sel = -1; }); }, stepOut, target, flyShip }; requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
}
setTimeout(() => { try { window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {}); } catch (e) { $('load').innerHTML = '<h1>Farpost</h1><p>This browser could not start 3D graphics. Try the latest Safari or Chrome.</p>'; console.error(e); } }, 30);
}
