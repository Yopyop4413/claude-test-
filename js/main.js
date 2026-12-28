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
let design = store.get('design2', null), flight, yard = true, home = true, cat = store.get('cat', 'Command'), showMap = false, sel = -1, past = [], future = [], got = store.get('got', []).filter(id => GOALS.some(g => g.id === id)), muted = store.get('muted', false), plan = {}, planAge = 9, paused = false;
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
  if (!studio) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(28, 1, 0.1, 400); r.toneMapping = THREE.ACESFilmicToneMapping; s.add(new THREE.HemisphereLight(0xffffff, 0x8a8a90, 1.5)); const l = new THREE.DirectionalLight(0xfff4e4, 3.2); l.position.set(3, 4, 5); s.add(l); studio = { r, s, c, sky: Ship.skies(r).air, was: Ship.lit() }; Ship.light(studio.sky, 1.1); }
  const { r, s, c } = studio; r.setSize(size, size); const g = p.mesh || (p.kind === 'side' && p.id !== 'kettle' ? Ship.sideMesh(p.slot, 0) : Ship.partMesh(p.id)), b = new THREE.Box3().setFromObject(g), m = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()).length(); g.position.sub(m); s.add(g); c.position.set(0.55, 0.35, 1).normalize().multiplyScalar(z * 1.75 + 0.6); c.lookAt(0, 0, 0); if (p.mesh) { c.position.set(0.5, 0.75, 2.5); c.lookAt(0, 0.62, 0); } r.render(s, c); const u = r.domElement.toDataURL(); s.remove(g); g.traverse(q => q.isMesh && q.geometry.dispose()); return u;
}
function endStudio() { if (studio) { if (studio.was) Ship.light(...studio.was); studio.r.dispose(); studio.r.forceContextLoss(); studio = null; } }
const facts = p => (p.F ? `${p.F.toLocaleString('en-US')} kN, ${(+(p.dry + (p.fuel || 0)).toFixed(1)).toLocaleString('en-US')} t` : p.fuel ? `${(+(p.dry + p.fuel).toFixed(1)).toLocaleString('en-US')} t full` : `${p.dry} t`) + (career ? `, ${money(Sim.cost(p))}` : '');
const svg = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  Command: '<path d="M8 5h8l4 14H4z"/><circle cx="12" cy="12" r="2.4"/>', Nose: '<path d="M5 20c0-8 3-14 7-17 4 3 7 9 7 17z"/>', Tanks: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M6 9h12M6 15h12"/>', Engines: '<path d="M8 3h8v5l3 9H5l3-9zM9 20v1M12 20v2M15 20v1"/>', 'On the side': '<rect x="9" y="3" width="6" height="18" rx="2"/><path d="M9 12l-6 8h6M15 12l6 8h-6"/>', 'Cargo and safety': '<path d="M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9"/>', 'My parts': '<path d="M4 20l9-9M13 4a5 5 0 016 6l-3 1-3-3z"/>',
  map: '<circle cx="12" cy="12" r="4"/><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-30 12 12)"/>', ships: '<path d="M4 14a8 8 0 0011 6L4 9a8 8 0 000 5zM10 14l5-5M14 4a6 6 0 016 6"/>', office: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 7 9-7"/>', album: '<path d="M4 4h16v16H4z" stroke-dasharray="2 2.6"/><path d="M8 15l3-4 2 2 2-3 1 5z"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-1 .8-1.5 1.2-1.5 2.5M12 17v.1"/>', snd: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>', off: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>', full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', yard: '<path d="M3 11l9-8 9 8M6 9v11h12V9M10 20v-6h4v6"/>',
  engine: '<path d="M8 4h8v5l3 8H5l3-8z"/>', chute: '<path d="M3 12a9 9 0 0118 0zM3 12l9 9 9-9M12 12v9"/>', ring: '<path d="M4 9h16M4 15h16M12 6V3M12 21v-3"/>', solid: '<path d="M9 7l3-4 3 4v11H9zM8 21h8"/>',
  hold: '<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>', pro: '<circle cx="12" cy="13" r="5"/><path d="M12 8V2M7 13H2M17 13h5"/><path d="M12 13v.1"/>', retro: '<circle cx="12" cy="12" r="6"/><path d="M8 8l8 8M16 8l-8 8M12 6V2M7 16l-4 4M17 16l4 4"/>', up: '<path d="M12 21V4M6 10l6-6 6 6"/>', node: '<path d="M12 3l3 6 6 3-6 3-3 6-3-6-6-3 6-3z"/>'
};
const TABS = ['Command', 'Nose', 'Tanks', 'Engines', 'On the side', 'Cargo and safety', 'My parts'];
function drawShelf() {
  const all = Object.values(PARTS).filter(p => cat === 'My parts' ? p.custom && !p.custom.gone : !p.custom && KS[p.kind] === cat);
  $('tabs').innerHTML = TABS.map(k => `<button role="tab" data-tab="${k}" aria-selected="${k === cat}" aria-label="${k}" title="${k}">${svg(ICON[k])}</button>`).join('');
  $('shelf').innerHTML = `<h2>${cat}</h2>` + all.map(p => { const no = career && Career.locked(career, p.id); return `<button data-p="${p.id}" class="${no ? 'lock' : ''}"><img src="${shots[p.id] ||= photo(p)}" alt=""><span>${esc(p.name)}</span></button>`; }).join('') + (['Tanks', 'Engines', 'Nose', 'My parts'].includes(cat) ? '<button class="make1" data-make="1">Make a part</button>' : ''); $('shelf').scrollTop = $('shelf').scrollLeft = 0; endStudio();
}
$('tabs').onclick = e => { const k = e.target.dataset.tab; if (k) { cat = k; store.set('cat', cat); tip(null); drawShelf(); $('tabs').querySelector('[aria-selected=true]').focus(); } };
function tip(b) { const p = b && PARTS[b.dataset.p], e = $('tip'); e.hidden = !p; if (!p) return; const no = career && Career.locked(career, p.id); e.innerHTML = `<b>${esc(p.name)}</b><div>${facts(p)}</div>${p.isp ? `<div>${p.isp} s efficiency in space, ${p.sl} s at sea level</div>` : ''}<span>${esc(p.d)}</span>${no ? `<div class="warn">${no}</div>` : ''}`; const y = b.getBoundingClientRect(); e.style.top = clamp(y.top, 60, innerHeight - e.offsetHeight - 10) + 'px'; }
$('shelf').onpointerover = e => { if (e.pointerType === 'mouse' && !drag) tip(e.target.closest('[data-p]')); }; $('parts').onpointerleave = () => tip(null); $('shelf').addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) tip(e.target.closest('[data-p]')); }); $('shelf').addEventListener('focusout', () => tip(null));
// ---------- Drag parts from the shelf onto the ship, or off the ship to bin them ----------
let drag = null;
function pickUp(id, x, y, from = -1) { drag = { id, x, y, from, live: false }; }
function haul(x, y) {
  if (!drag) return false; if (!drag.live) { if (Math.hypot(x - drag.x, y - drag.y) < 8) return true; drag.live = true; tip(null); view.select(-1); const g = $('ghost'); g.src = shots[drag.id] ||= photo(PARTS[drag.id]); endStudio(); g.hidden = false; if (drag.from >= 0) view.fade(drag.from, true); }
  const g = $('ghost'); g.style.left = x + 'px'; g.style.top = y + 'px'; const over = document.elementFromPoint(x, y) === $('view'); drag.to = null; if (over) { const s = view.slot(x, y); if (s.off < 190) { drag.to = s; drag.on = view.pick(x, y); } } view.joint(drag.to && PARTS[drag.id].kind !== 'side' ? drag.to : null); return true;
}
function letGo(x, y) {
  const d = drag; drag = null; if (!d) return false; $('ghost').hidden = true; view.joint(null); if (!d.live) return false; if (d.from >= 0) view.fade(d.from, false);
  if (!d.to) { if (d.from >= 0) { edit(() => { design.splice(d.from, 1); sel = -1; }); toast('Part removed. ⌘Z brings it back.'); } return true; }
  if (d.from >= 0) { edit(() => { const [k] = design.splice(d.from, 1), i = d.to.i > d.from ? d.to.i - 1 : d.to.i; design.splice(i, 0, k); sel = i; }); return true; }
  const no = career && Career.locked(career, d.id); if (no) { toast(`${esc(PARTS[d.id].name)}: ${no}`); return true; }
  if (PARTS[d.id].kind === 'side') { if (d.on >= 0) sel = d.on; addPart(d.id); } else edit(() => { design.splice(d.to.i, 0, { id: d.id }); sel = d.to.i; }); return true;
}
$('shelf').onpointerdown = e => { const b = e.target.closest('[data-p]'); if (b && e.button === 0 && e.pointerType === 'mouse') { e.preventDefault(); pickUp(b.dataset.p, e.clientX, e.clientY); } };
addEventListener('pointermove', e => { if (drag) haul(e.clientX, e.clientY); }); let dropped = false; addEventListener('pointerup', e => { dropped = letGo(e.clientX, e.clientY); setTimeout(() => dropped = false); }); addEventListener('pointercancel', () => { if (drag?.from >= 0) view.fade(drag.from, false); drag = null; $('ghost').hidden = true; view.joint(null); });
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
    [['Save part', () => { const all = store.get('custom', []); q.name = q.name.trim() || `${T[q.type]} ${all.length + 1}`; q.id = 'u' + uid(); if (from) { const o = all.find(k => k.id === from.id); if (o) o.gone = true; from.custom.gone = true; const old = from.id; past.push(copy(design)); design.forEach(k => { if (k.id === old) k.id = q.id; }); } all.push(q); store.set('custom', all); Sim.makePart(q); cat = 'My parts'; drawShelf(); if (from) rebuild(); else addPart(q.id); }],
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
  $('stack').innerHTML = design.map((d, i) => { const p = PARTS[d.id], s = Object.entries(d.side || {}).filter(q => q[1]).map(([k, n]) => `${n} ${k}`).join(', '); return `<li data-i="${i}" class="${i === sel ? 'on' : ''} ${d.id === 'ring' ? 'ring' : ''}"><img src="${shots[d.id] ||= photo(p)}" alt=""><span>${esc(p.name)} <small>${s}</small></span>${p.custom ? '<button data-a="ed" aria-label="Change this part">✎</button>' : ''}<button data-a="up" aria-label="Move up">↑</button><button data-a="dn" aria-label="Move down">↓</button><button data-a="rm" aria-label="Remove">✕</button></li>`; }).join('') || '<div class="empty"><b>Your pad is empty</b><span>Drag parts to the pad, or click to add them.</span><span>Work from the top down: a canopy, a cabin to fly it, a fuel tank, then an engine.</span><span>Split rings let you drop empty stages.</span></div>'; endStudio();
  $('stack').querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  const t = sel >= 0 && design[sel].id;
  $('sides').innerHTML = t ? [['fins', 'Fins'], ['legs', 'Legs'], ['packs', 'Canopies'], ['kettles', 'Boosters']].filter(([k]) => hosts(t, k) && !(career && Career.locked(career, k === 'kettles' ? 'kettle' : k))).map(([k, n]) => `<div class="step"><span>${n}</span><button data-s="${k}" data-d="-1" aria-label="Fewer ${n}">−</button><b>${design[sel].side?.[k] || 0}</b><button data-s="${k}" data-d="1" aria-label="More ${n}">+</button></div>`).join('') : '';
  const st = Sim.stats(design), pr = Sim.problems(design), live = st.stages.filter(s => s.dv > 0), mx = Math.max(1, ...live.map(s => s.dv)), cost = Sim.priceOf(design);
  if (career) { const bad = new Set(design.flatMap(d => [d.id, ...Object.keys(d.side || {}).filter(k => d.side[k]).map(k => k === 'kettles' ? 'kettle' : k)]).filter(id => Career.locked(career, id))); for (const id of bad) pr.push(`${esc(PARTS[id].name)}: ${Career.locked(career, id)}`); if (cost > career.money) pr.push(`Costs ${money(cost)}. You have ${money(career.money)}.`); $('go').dataset.no = bad.size || cost > career.money ? 1 : ''; } else $('go').dataset.no = '';
  $('undo').disabled = !past.length; $('redo').disabled = !future.length; if (!design.length) { $('sum').innerHTML = ''; $('go').disabled = true; return; }
  const cell = (n, v) => `<div><span>${n}</span><span class="big">${v}</span></div>`;
  $('sum').innerHTML = cell('Speed it can add', Math.round(st.dv).toLocaleString('en-US') + ' m/s') + cell('Mass', (st.mass < 100 ? st.mass.toFixed(1) : Math.round(st.mass).toLocaleString('en-US')) + ' t') + cell('Height', view.H.toFixed(0) + ' m') + (career ? cell('Cost', money(cost)) : '') + `<div class="s">${live.map((s, i) => `<span>Stage ${i + 1}</span><span class="fuel"><b style="width:${s.dv / mx * 100}%"></b></span><span title="Speed this stage can add, and thrust compared with weight">${Math.round(s.dv).toLocaleString('en-US')} m/s, ${(i ? s.twr : s.sea).toFixed(1)}× weight</span>`).join('')}</div><div class="say">${pr.length ? pr.map(p => `<div class="warn">${p}</div>`).join('') : reach(st.dv)}</div>`;
  $('go').disabled = Sim.fatal(design) || !!$('go').dataset.no;
}
const reach = v => 'Enough for ' + (v > 18300 ? 'a Moon landing and back, or Mars' : v > 15500 ? 'a one-way Moon landing' : v > 12900 ? 'a trip past the Moon' : v > 9500 ? 'orbit' : v > 2300 ? 'a hop into space' : 'a small hop') + '.';
$('shelf').onclick = e => { if (dropped) return; if (e.target.dataset.make) return workshop(); const b = e.target.closest('[data-p]'); if (b) addPart(b.dataset.p); };
$('stack').onclick = e => { const li = e.target.closest('li'); if (!li) return; const i = +li.dataset.i, a = e.target.dataset.a; if (!a) { sel = sel === i ? -1 : i; return rebuild(); } if (a === 'ed') return workshop(PARTS[design[i].id]); if (a === 'rm') return edit(() => { design.splice(i, 1); sel = Math.min(i, design.length - 1); }); const j = i + (a === 'up' ? -1 : 1); if (j < 0 || j >= design.length) return; edit(() => { [design[i], design[j]] = [design[j], design[i]]; sel = j; }); };
$('sides').onclick = e => { const { s, d } = e.target.dataset; if (s) edit(() => { const o = design[sel].side ||= {}; o[s] = clamp((o[s] || 0) + +d, 0, 6); if (o[s] === 1 && s !== 'fins') o[s] = +d > 0 ? 2 : 0; }); };
$('undo').onclick = () => undo(); $('redo').onclick = () => undo(true); $('go').onclick = () => launch();
function presetList() { const mine = store.get('mine', {}); $('preset').innerHTML = `<option value="">My rockets…</option>${Object.keys(mine).map(k => `<option value="@${k}">${esc(isNaN(k) ? k : 'My slot ' + k)}</option>`).join('')}<option value="+">Save this rocket</option><option value="!">Clear the pad</option>`; }
$('preset').onchange = e => { const v = e.target.value, mine = store.get('mine', {}); if (v === '+') { if (!design.length) { e.target.value = ''; return toast('Build something first.'); } const n = shipName.trim() || `Rocket ${Object.keys(mine).length + 1}`; mine[n] = copy(design); store.set('mine', mine); toast(`Saved as ${esc(n)}`); presetList(); } else if (v) edit(() => { design = v === '!' ? [] : copy(v[0] === '@' ? mine[v.slice(1)] : []); sel = -1; }); e.target.value = ''; e.target.blur(); };

$('name').value = shipName; $('name').oninput = e => { shipName = e.target.value; store.set('name', shipName); }; $('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };

// ---------- Screens ----------
function mode(y, h = false) { yard = y; home = y && h; document.body.className = home ? 'home' : y ? 'yard' : 'fly'; tip(null); if (y) setMap(false); keys.clear(); bar(); }
function toYard(h = false) { if (walker) board(true); view.clear(); mode(true, h); cur = null; drawLocks(); rebuild(); if (h) { view.yaw = -0.16; view.pitch = 0.09; view.dist = view.sd = innerWidth < 700 ? 420 : 250; signs(); } else { view.yaw = 0.5; view.pitch = 0.06; view.sd = view.dist; } }
const toHome = () => toYard(true);
// the space center: each building is a door
function signs() {
  const ready = design.length && !Sim.fatal(design) && !$('go').dataset.no;
  $('home').innerHTML = [['yard', 'Assembly', design.length ? 'Work on your rocket' : 'Build a rocket'], ['pad', 'Launch pad', ready ? `${esc(shipName.trim() || 'Your rocket')} is ready` : 'Nothing to launch yet'], ['ships', 'Tracking', fleet.length ? `${fleet.length} ship${fleet.length > 1 ? 's' : ''} out there` : 'No ships out yet'], ['office', 'Post office', career ? `${career.taken.length} job${career.taken.length === 1 ? '' : 's'} on` : 'Start a career']].map(([k, n, d]) => `<button data-h="${k}" class="${k === (ready ? 'pad' : 'yard') ? 'main' : ''}">${n}<small>${d}</small></button>`).join('');
}
$('home').onclick = e => { const k = e.target.closest('[data-h]')?.dataset.h; if (k === 'yard') toYard(); if (k === 'pad') { if (design.length && !Sim.fatal(design) && !$('go').dataset.no) launch(); else { toYard(); toast('Build something that can fly first.'); } } if (k === 'ships') ships(); if (k === 'office') office(); };
function placeSigns() { const put = []; for (const b of $('home').children) { const p = view.spot(b.dataset.h), w = b.offsetWidth / 2 + 8, h = b.offsetHeight + 40; let x = clamp(p.x, w, innerWidth - w), y = clamp(p.y - 34, h + 50, innerHeight - 20); for (const q of put) if (Math.abs(q.x - x) < q.w + w && Math.abs(q.y - y) < h - 26) y = q.y + h - 20; put.push({ x, y, w }); b.style.left = x + 'px'; b.style.top = y + 'px'; } }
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
  const b = home ? [['album', 'Stamps'], ['help', 'Controls'], ['snd', 'Sound'], ['full', 'Full screen']] : yard ? [['help', 'Controls'], ['snd', 'Sound'], ['full', 'Full screen'], ['yard', 'Space center']] : [['map', 'Orbit map', showMap], ['ships', 'Ships'], ...(career ? [['office', 'Jobs']] : []), ['help', 'Controls'], ['snd', 'Sound'], ['full', 'Full screen'], ['yard', 'Space center']];
  $('menu').innerHTML = b.map(([k, n, p]) => { const t = k === 'snd' ? muted ? 'Sound is off' : 'Sound is on' : n; return `<button data-m="${k}" title="${t}" aria-label="${t}" ${p === undefined ? '' : `aria-pressed="${p}"`}>${svg(ICON[k === 'snd' && muted ? 'off' : k])}</button>`; }).join('');
  $('purse').innerHTML = home && career ? `<b>${money(career.money)}</b><b>${+career.points.toFixed(1)} research</b>` : ''; if (home) signs();
}
$('menu').onclick = e => { const m = e.target.dataset.m; e.target.blur(); if (m) act[m](); };
const act = {
  map: () => !yard && setMap(!showMap), ships, office,
  yard: () => { const f = flight; if (!yard && f.launched && !f.dead) { if (f.landed && f.body === Sim.HOME) return bringIn(); saveFlight(); toast(`${esc(f.label)} is still out there. Find it at Tracking.`); } toHome(); },
  snd: () => { muted = !muted; store.set('muted', muted); if (!muted) snd.on(); else try { speechSynthesis.cancel(); } catch {} bar(); },
  full: () => { const d = document, e = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else { const p = (e.requestFullscreen || e.webkitRequestFullscreen)?.call(e); p?.catch?.(() => toast('Full screen is blocked here.')); } },
  album: () => ask(`<h2>${got.length} of ${GOALS.length} stamps</h2><div id="album">${GOALS.map(g => `<div class="${got.includes(g.id) ? '' : 'no'}">${stamp(g.id)}<b>${g.name}</b>${g.d}</div>`).join('')}</div>`, [['Close']]),
  help: () => ask(`<h2>Controls</h2><p>In assembly, drag parts onto the rocket, drag them around to reorder, or drag them off to remove. In flight, the middle of the ball is where your nose points. Green is the way you are going, red is backwards, blue is your planned burn, pink is your target.</p><p>Climb straight for ten seconds, then tip slowly to the right, over the sea. Keep the nose near the green mark on the ball while the air is thick or the rocket breaks. Orbit takes about 7.8 km/s sideways, and roughly eight minutes.</p><p>To dock, put a Letterbox port on the nose of both ships, leave one in orbit, pick it as your target, then press Meet and dock.</p><div class="keys">${[['Countdown, next stage', 'Space'], ['Steer', 'A D or ← →'], ['Throttle', 'W S or ↑ ↓'], ['Full, cut engine', 'Z, X'], ['Hold, forward, back, up, burn', '1 to 5'], ['Open canopy', 'P'], ['Orbit map', 'M'], ['Slower, faster time', ', and .'], ['Autopilot to orbit', 'G'], ['Autopilot landing', 'L'], ['Quicksave, load', 'K, J'], ['Pause', 'Esc'], ['Zoom', 'Pinch or scroll'], ['Turn camera', 'Drag or swipe sideways'], ['Go outside, back in', 'E'], ['Thrusters ahead, back, left, right', 'I N U O'], ['Undo, redo in assembly', '⌘Z, ⇧⌘Z'], ['Remove a part', 'Delete']].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`, [['Got it']])
};
function saveFlight() { const f = flight; if (!f.launched || f.dead) return; clock = Math.max(clock, f.t); const rec = { id: cur, name: f.label || 'Mail ship', s: f.save() }, i = fleet.findIndex(r => r.id === cur); if (i < 0) fleet.push(rec); else fleet[i] = rec; keep(); }
function bringIn() {                    // back on Earth: the ship comes home, and in a career its parts are worth something
  const f = flight; clock = Math.max(clock, f.t); fleet = fleet.filter(r => r.id !== cur); if (career) { const v = Career.salvage(f); career.money += v; toast(`Recovered ${esc(f.label)}: ${money(v)} back.`); } else toast(`${esc(f.label)} is home.`); keep(); toHome();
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
function over() { fleet = fleet.filter(r => r.id !== cur); keep(); ask(`<h2>Lost in the post</h2><p>${flight.dead}</p><p>Flew for ${dur(flight.met)} and got as high as ${km(flight.maxAlt)}.</p>`, [['Try again', () => launch()], ...(quick ? [['Load quicksave', back]] : []), ['Back to assembly', () => toYard()], ['Space center', toHome]]); }
let quick = null; const back = () => { fleet = copy(quick.fleet); clock = quick.s.t; flags = store.get('flags', []); const l = quick.label; resume(quick.s, quick.id); flight.label = l; };

// ---------- HUD ----------
const MODES = [['hold', 'Hold'], ['pro', 'Forward'], ['retro', 'Back'], ['up', 'Up'], ['node', 'Burn']];
$('modes').innerHTML = MODES.map(([k, n], i) => `<button data-sas="${k}" title="Key ${i + 1}">${svg(ICON[k])}${n}</button>`).join('');
$('modes').onclick = e => { const k = e.target.dataset.sas; if (k) setSas(k); e.target.blur(); };
function setSas(k) { const f = flight; if (k === 'node' && !f.node) return toast('Plan a burn on the map first.'); if (f.auto) f.setAuto(null); f.sas = f.sas === k ? 'off' : k; f.holdAng = f.ang; }
$('throttle').oninput = e => { flight.thr = e.target.value / 100; }; $('throttle').onchange = e => e.target.blur();
$('warps').innerHTML = WARPS.map((w, i) => `<button data-w="${i}" title="${w.toLocaleString('en-US')}×" aria-label="${w.toLocaleString('en-US')} times speed">▶</button>`).join('');
const warp = d => { const f = flight; if (f.auto && d) f.setAuto(null); const w = f.warp; f.setWarp(w + d); if (d > 0 && f.warp === w) toast(!f.launched ? 'Time warp works once you are flying.' : f.landed ? 'Time warp works after your first landing.' : f.thrusting ? 'Cut the engine to warp faster.' : w >= WARPS.length - 1 ? 'That is as fast as time goes.' : 'Get above the air to warp faster.'); };
$('warps').onclick = e => { const w = e.target.dataset.w; if (w !== undefined) warp(+w - flight.warp); e.target.blur(); };
const press = e => { const a = e.target.closest('[data-a]')?.dataset.a; e.target.blur(); if (a === 'stage') flight.stage(); if (a === 'chute') chute(); if (a === 'out') stepOut(); if (a === 'read') reading(); if (a === 'undock') flight.undock(); if (a === 'home') return bringIn(); if (a) auto(a); };
$('acts').onclick = $('fire').onclick = $('crew').onclick = press; $('acts').onpointerdown = e => { pumpDir = +e.target.dataset.pump || 0; };
let speedAs = null, altAs = null;       // null follows the flight
const speedMode = f => speedAs === 'target' && !(f.target && f.relative()) ? null : speedAs, spin3 = f => { const m = speedMode(f) || (f.low ? 'ground' : 'orbit'), l = ['ground', 'orbit', ...(f.target && f.relative() ? ['target'] : [])]; speedAs = l[(l.indexOf(m) + 1) % l.length]; };
$('spd').onclick = e => { spin3(flight); e.currentTarget.blur(); hud(true); }; $('altk').onclick = e => { altAs = lowNow(flight) ? 'sea' : 'ground'; e.currentTarget.blur(); hud(true); };
const lowNow = f => altAs ? altAs === 'ground' : f.agl < 5e3 || !f.b.atm && f.agl < 2e4;
function auto(a) { const f = flight; if (a !== 'ascend' && a !== 'land') return; if (f.auto) return f.setAuto(null); if (f.b.gas && a === 'land') return toast(`${f.b.name} has no ground to land on.`); if (a === 'land' && f.landed) return toast('Already on the ground.'); if (a === 'ascend' && !f.landed && f.orb.pe > f.b.floor) return toast('Already in orbit.'); f.setAuto(a); toast(a === 'land' ? 'Autopilot is landing. Steer to take over.' : 'Autopilot is flying to orbit. Steer to take over.'); }
function chute() { if (!flight.openChute()) toast(flight.chute ? 'Canopy is already out.' : 'No canopy on board.'); }
let hudT = 0; const put = (id, h) => { const e = $(id); if (e._h !== h) { e._h = h; e.innerHTML = h; } };
function hud(force) {
  const f = flight, o = f.orb, b = f.b; gauge(f); if (document.activeElement !== $('throttle')) $('throttle').value = f.thr * 100; $('thrv').textContent = Math.round(f.thr * 100) + '%';
  $('throttle').style.setProperty('--t', f.thr * 100 + '%'); const gn = f.landed ? b.mu / f.r ** 2 / 9.80665 : f.gf; $('gee').querySelector('i').style.bottom = clamp(gn, 0, 10) * 10 + '%';
  const H = lowNow(f) ? Math.max(0, f.agl) : f.alt, big = Math.abs(H) >= 1e9 ? [1e6, 'Mm'] : Math.abs(H) >= 1e6 ? [1e3, 'km'] : [1, 'm'], num = String(Math.max(0, Math.floor(H / big[0]))).padStart(6, '0'), cut = num.search(/[1-9]/); put('drum', [...num].map((c, i) => `<b class="${i < (cut < 0 ? 5 : cut) ? 'z' : ''}">${c}</b>`).join('') + `<span>${big[1]}</span>`);
  const vs = f.vert, k = clamp(Math.sign(vs) * Math.log10(1 + Math.abs(vs)) / 4, -1, 1) * 50, q = $('climb').firstChild; q.style.left = 50 + Math.min(0, k) + '%'; q.style.width = Math.abs(k) + '%'; q.style.background = vs < 0 ? 'var(--red)' : 'var(--go)';
  if (!force && (hudT += 1) % 6) return;
  const rel = f.target && f.relative(), M = speedMode(f) || (f.low ? 'ground' : 'orbit'), V = M === 'target' ? rel.v : M === 'ground' ? f.air.v : f.speed, line = (n, v) => `<div><span>${n}</span><b>${v}</b></div>`;
  put('spd', `<small>${{ ground: b.atm ? 'Speed in air' : 'Ground speed', orbit: 'Orbit speed', target: 'Target speed' }[M]}</small>${V < 100 ? V.toFixed(1) : Math.round(V).toLocaleString('en-US')} m/s`); put('geev', gn.toFixed(1) + ' g');
  put('altk', lowNow(f) ? 'Above ground' : b.sea ? 'Above sea level' : 'Altitude'); put('air', `<span>Climb ${Math.abs(vs) < 0.05 ? '0.0' : vs.toFixed(Math.abs(vs) < 100 ? 1 : 0)} m/s</span><span>${b.atm ? f.inAir ? 'In the air' : 'In space' : 'No air here'}</span>`);
  put('nums', (f.landed ? line('On', b.name) : line('Around', b.name) + line('High point', isFinite(o.ap) ? km(o.ap - b.R) : 'Escaping') + (isFinite(o.toAp) ? line('Reach it in', dur(o.toAp)) : '') + line('Low point', o.pe < b.R ? 'Ground' : km(o.pe - b.R))) + (f.mach > 0.05 ? line('Mach', f.mach.toFixed(1)) : '') + (f.q > 0.1 ? line('Air pressure', f.q.toFixed(1) + ' kPa') : '') + (f.heat > 0.05 ? line('Skin', Math.round(f.temp - 273).toLocaleString('en-US') + ' °C') + `<div class="fuel"><b style="width:${Math.min(100, f.heat * 100)}%"></b></div>` : ''));
  put('met', f.count !== null ? `T− ${dur(Math.ceil(f.count))}` : f.launched ? `T+ ${dur(f.met)}` : 'On the pad'); put('warp', WARPS[f.warp].toLocaleString('en-US') + '×'); [...$('warps').children].forEach((e, i) => e.classList.toggle('on', i <= f.warp));
  const g = b.mu / f.r ** 2, a = f.nextAction(), S0 = f.secs[0], cap = f.secs.reduce((s, q) => s + q.cap, 0), fuel = f.secs.reduce((s, q) => s + q.fuel, 0), tank = (n, v, w, c) => `<div><span><span>${n}</span><b>${v}</b></span><span class="fuel"><b style="width:${w * 100}%;${c ? `background:${c}` : ''}"></b></span></div>`, tons = v => (v < 100 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US')) + ' t';
  put('res', (cap ? tank('Propellant', tons(fuel), fuel / cap) : '') + (S0.kn && !S0.kgone ? tank('Boosters', tons(S0.kf * S0.kn), S0.kf / PARTS.kettle.fuel, 'var(--red)') : '') + (f.gasCap ? tank('Thruster gas', Math.round(f.gas / f.gasCap * 100) + '%', f.gas / f.gasCap, '#8fb4ff') : '') + `<div><span><span>Push</span><b>${((S0.lit || S0.klit ? f.engineForce(1) : S0.mdsl * Math.min(1, f.rho() / 1.225) + S0.F * (1 - Math.min(1, f.rho() / 1.225)) + (S0.kn && !S0.kgone ? S0.kn * 3030 : 0)) / f.mass / g).toFixed(1)}× weight</b></span></div>`);
  put('list', f.secs.map((s, i) => { const m = Sim.massOf(f.secs.slice(i)), dv = s.F && s.fuel > 0 ? s.F / s.mdot * Math.log(m / (m - s.fuel)) : 0, ic = [s.F && 'engine', s.kn && !s.kgone && 'solid', s.chutes && 'chute', s.command && 'Command', i && !s.mate && 'ring'].filter(Boolean); return `<div class="s ${i ? '' : 'on'}"><b>${f.secs.length - i}</b><div>${ic.map(k => svg(ICON[k])).join('')}<span>${s.mate ? esc(s.mate.name) : s.cap ? Math.round(dv).toLocaleString('en-US') + ' m/s' : s.command ? 'Cabin' : ''}</span></div>${s.cap ? `<div class="fuel x"><b style="width:${s.fuel / s.cap * 100}%"></b></div>` : ''}</div>`; }).reverse().join(''));
  $('fire').hidden = !a; if (a) { put('fire', `${a}<kbd>Space</kbd>`); $('fire').className = a === 'Separate' && S0.fuel > 0 || a === 'Hold countdown' ? 'main calm' : 'main'; }
  const climb = f.landed || f.vert > 0 && o.pe < b.floor, can = f.launched && !Walker.can(f) && (f.landed || o.pe > b.R);
  put('acts', (b.gas && !f.auto ? '' : `<button data-a="${climb ? 'ascend' : 'land'}" aria-pressed="${!!f.auto}">${f.auto ? 'Autopilot on' : climb ? 'Fly to orbit' : 'Land for me'}</button>`) + (f.landed && f.launched && f.body === Sim.HOME ? '<button class="main" data-a="home">Recover ship</button>' : '') + (f.secs.some(s => s.chutes) && !f.chute && a !== 'Open canopy' && f.launched && b.atm && !f.landed ? '<button data-a="chute">Open canopy</button>' : '') + (f.mated ? `<button data-a="undock">Undock</button>${f.mated.cap ? '<div class="row"><button data-pump="1">Fuel in</button><button data-pump="-1">Fuel out</button></div>' : ''}` : '') + (f.launched && career && Career.worth(career, f) ? `<button data-a="read">Take reading, +${Career.worth(career, f)}</button>` : ''));
  $('acts').style.top = $('res').offsetTop + $('res').offsetHeight + 7 + 'px'; $('crew').hidden = !can || !$('burn').hidden || !!walker;
  document.querySelectorAll('#modes button').forEach(q => q.setAttribute('aria-pressed', f.sas === q.dataset.sas));
  burnCard();
}
// The ball: a globe of sky and ground seen from the cabin. Its middle is where the nose points. The ball leans with the ship, so sky stays up.
function gauge(f) {
  const c = $('gauge'), g = c.getContext('2d'), R = 168, C = 200, lean = wrap(f.up - f.ang), P = Math.PI, col = v => `rgb(${v.map(q => Math.round(q))})`; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 400, 400); g.translate(C, C);
  g.fillStyle = '#0c0d0e'; g.beginPath(); g.arc(0, 0, 197, 0, 7); g.fill(); g.strokeStyle = '#4a4f54'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 194, 0, 7); g.stroke();
  g.save(); g.rotate(lean); g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip();
  const ux = -Math.sin(lean), uz = Math.cos(lean), pt = (p, h) => { const s = Math.sin(p), q = Math.cos(p), k = q * Math.cos(h); return [ux * s + uz * k, q * Math.sin(h), uz * s - ux * k]; };   // pitch, heading to screen x, y and depth
  const sky = f.inAir ? f.b.sky.map(v => v * 190) : [44, 62, 112]; g.fillStyle = col(sky); g.fillRect(-R, -R, 2 * R, 2 * R);
  g.fillStyle = f.b.sea ? '#7a5a3c' : f.b.col; g.beginPath(); const side = ux > 0 ? 1 : -1; for (let i = 0; i <= 40; i++) { const h = P * (0.5 - i / 40); g.lineTo(uz * Math.cos(h) * -side * R, Math.sin(h) * R); } g.arc(0, 0, R, -P / 2, P / 2, side > 0); g.fill();
  const curve = (fn, w, a) => { g.lineWidth = w; g.globalAlpha = a; g.beginPath(); let on = false; for (let i = 0; i <= 60; i++) { const [x, y, z] = fn(i / 60); if (z > 0) { on ? g.lineTo(x * R, y * R) : g.moveTo(x * R, y * R); on = true; } else on = false; } g.stroke(); };
  g.strokeStyle = '#fff'; for (let d = -75; d <= 75; d += 15) curve(t => pt(d * P / 180, t * 2 * P), d ? 2 : 6, d ? d % 30 ? 0.28 : 0.6 : 1); for (let h = 0; h < 12; h++) curve(t => pt((t - 0.5) * P * 0.94, h * P / 6), h % 6 ? 1.5 : 3, h % 6 ? 0.28 : 0.6); g.globalAlpha = 1;
  g.font = '700 21px Barlow, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const d of [-60, -30, 30, 60]) for (const h of [0, P]) { const [x, y, z] = pt(d * P / 180, h); if (z < 0.35) continue; g.save(); g.translate(x * R, y * R); g.rotate(-lean); g.fillStyle = '#fff'; g.globalAlpha = z; g.fillText(Math.abs(d), 0, 0); g.restore(); }
  g.restore(); const sh = g.createRadialGradient(-50, -70, 20, 0, 0, R); sh.addColorStop(0, 'rgba(255,255,255,.2)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = sh; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
  // markers sit on the ball; ones behind you wait dimmed at the rim
  const mark = (a, tint, d) => { const e = wrap(f.ang - a), back = Math.cos(e) < 0, x = back ? Math.sign(Math.sin(e) || 1) : Math.sin(e); g.save(); g.rotate(lean); g.translate(x * (R - (back ? 4 : 0)), 0); g.rotate(-lean); g.globalAlpha = back ? 0.55 : 1; if (back) g.scale(0.7, 0.7); for (const [k, w] of [['#0c0d0e', 11], [tint, 5.5]]) { g.strokeStyle = k; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); d(); g.stroke(); } g.restore(); };
  const circle = r => { g.moveTo(r, 0); g.arc(0, 0, r, 0, 7); }, ln = (...p) => { g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); }, rel = f.target && f.relative(), M = speedMode(f) || (f.low ? 'ground' : 'orbit'), w = M === 'target' ? { x: -rel.vx, y: -rel.vy, v: rel.v } : M === 'ground' ? f.air : { x: f.vx, y: f.vy, v: f.speed };
  if (rel) mark(Math.atan2(rel.y, rel.x), '#ff9ad5', () => { ln(-15, -5, -15, -15); g.lineTo(-5, -15); ln(15, 5, 15, 15); g.lineTo(5, 15); circle(3); });
  if (f.node) mark(Math.atan2(f.node.by, f.node.bx), '#8fc4ff', () => { ln(0, -17, 0, 17); ln(-17, 0, 17, 0); });
  if (w.v > 0.3) { const v = Math.atan2(w.y, w.x); mark(v + P, '#ff8b98', () => { circle(13); ln(-8, -8, 8, 8); ln(8, -8, -8, 8); }); mark(v, '#8df0b4', () => { circle(13); ln(0, -13, 0, -24); ln(-13, 0, -24, 0); ln(13, 0, 24, 0); }); }
  // your ship: fixed in the middle, with a pointer on the rim for the way the nose leans
  for (const [k, q] of [['#0c0d0e', 13], ['#ffc05c', 7]]) { g.strokeStyle = k; g.lineWidth = q; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-58, 0); g.lineTo(-24, 0); g.lineTo(0, 20); g.lineTo(24, 0); g.lineTo(58, 0); g.stroke(); g.beginPath(); g.arc(0, 0, 1.5, 0, 7); g.stroke(); }
  g.strokeStyle = '#80868c'; g.lineWidth = 3; for (let i = 0; i < 24; i++) { const a = i * P / 12, l = i % 6 ? 7 : 13; g.beginPath(); g.moveTo(Math.cos(a) * 187, Math.sin(a) * 187); g.lineTo(Math.cos(a) * (187 - l), Math.sin(a) * (187 - l)); g.stroke(); }
  g.save(); g.rotate(lean); g.fillStyle = '#ffc05c'; g.beginPath(); g.moveTo(0, -170); g.lineTo(11, -191); g.lineTo(-11, -191); g.fill(); g.restore();
}
function burnCard() {
  const f = flight, n = f.node, e = $('burn'); e.hidden = !!walker || !(n || showMap || f.target); if (e.hidden) return;
  const rel = f.target && f.relative(), shut = rel ? -(rel.x * rel.vx + rel.y * rel.vy) / (rel.d || 1) : 0;
  const card = f.tgt && f.target ? `<strong style="font-size:20px">${esc(f.target.name)}</strong>${rel ? `<div class="row" style="justify-content:space-between"><span>${km(rel.d)} away</span><b>${Math.abs(shut) < 0.05 ? 'Still' : (shut > 0 ? 'Closing ' : 'Opening ') + Math.abs(shut).toFixed(1) + ' m/s'}</b></div>` : '<div>Around another world</div>'}<div class="row" style="justify-content:space-between"><span>Thruster gas</span><b>${f.gasCap ? Math.round(f.gas / f.gasCap * 100) : 0}%</b></div><button class="main" data-x="meet">${f.auto && (f.auto === 'meet' || f.then) ? 'Stop autopilot' : 'Meet and dock'}</button><div class="pad4"><button data-x="face" aria-pressed="${f.sas === 'tgt'}">Face it</button><button data-x="match" aria-pressed="${f.sas === 'stop'}">Match speed</button><button data-j="i">Ahead</button><button data-j="n">Back</button><button data-j="u">Left</button><button data-j="o">Right</button></div>` : '';
  if (!n && !showMap) return put('burn', card);
  if (!n) return put('burn', card + `<strong style="font-size:20px">Plan a burn</strong><div>Click your path where you want to fire the engine.</div><div class="row">${BODIES.map(b => `<button data-look="${b.i}" style="padding:0 7px;font-size:13px">${b.name}</button>`).join('')}</div>`.replace('class="row"', 'class="row" style="flex-wrap:wrap;gap:4px"'));
  const left = Math.hypot(n.bx, n.by), wait = n.t - f.t, st = (k, name, v) => `<div class="step"><span>${name}</span><button data-n="${k}" data-d="-1" aria-label="Less ${name}">−</button><b>${v}</b><button data-n="${k}" data-d="1" aria-label="More ${name}">+</button></div>`;
  put('burn', `<div class="row" style="justify-content:space-between"><span class="big">${left.toFixed(left < 100 ? 1 : 0)} m/s</span><span>${wait > 0 ? 'in ' + dur(wait) : 'now'}, ${dur(f.burnTime(left))} long</span></div>` + (n.used ? '' : st('pro', 'Forward', n.pro.toFixed(1)) + st('rad', 'Outward', n.rad.toFixed(1)) + st('t', 'Time', dur(wait))) + `<div class="row"><button class="main" data-x="go">${f.auto === 'node' ? 'Stop autopilot' : 'Burn for me'}</button><button data-x="del">Delete</button></div>`);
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
  if (home) { if (e.repeat || e.target.matches('#home button')) { if (k === ' ' && !e.repeat) e.target.click(); return; } if (k === ' ') toYard(); if (k === 'f') act.full(); return; }
  if (yard) { if (k === ' ' && !e.repeat) { if (e.target.matches('button')) e.target.blur(); launch(); } if ((k === 'backspace' || k === 'delete') && sel >= 0) { e.preventDefault(); edit(() => { design.splice(sel, 1); sel = Math.min(sel, design.length - 1); }); } if (k === 'arrowup' || k === 'arrowdown') { sel = clamp(sel + (k === 'arrowup' ? -1 : 1), 0, design.length - 1); rebuild(); } if (k === 'escape') { if (sel < 0) return toHome(); sel = -1; rebuild(); } if (k === 'f') act.full(); return; }
  keys.add(k); if (e.repeat) return; const f = flight; if (f.dead) return;
  if (walker) { ({ e: () => board(), escape: () => board(), b: out.flag, r: out.dig, f: act.full })[k]?.(); return; }
  if ('inuo'.includes(k) && f.auto) f.setAuto(null);
  ({ ' ': () => f.stage(), e: stepOut, z: () => { f.thr = 1; f.setWarp(Math.min(f.warp, 2)); }, x: () => f.thr = 0, m: act.map, ',': () => warp(-1), '.': () => warp(1), p: chute, g: () => auto('ascend'), l: () => auto('land'), f: act.full, '1': () => setSas('hold'), '2': () => setSas('pro'), '3': () => setSas('retro'), '4': () => setSas('up'), '5': () => setSas('node'), '/': () => f.setWarp(0), k: () => { if (f.dead || !f.launched) return toast('Launch first.'); saveFlight(); quick = { s: f.save(), fleet: copy(fleet), id: cur, label: f.label }; toast('Saved. J loads it.'); }, j: () => quick ? back() : toast('No quicksave yet. K saves.'), escape: () => showMap ? setMap(false) : ask(`<h2>Paused</h2>${career ? '<p>Restarting pays for a new rocket.</p>' : ''}`, [['Keep flying'], ['Restart launch', () => launch()], ['Back to assembly', () => { act.yard(); toYard(); }], ['Space center', act.yard]]) })[k]?.();
});
addEventListener('keyup', e => { keys.delete(e.key.toLowerCase()); if (e.key === 'Meta') keys.clear(); });
addEventListener('blur', () => keys.clear());
document.querySelectorAll('[data-hold]').forEach(b => { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.hold > 0 ? 'a' : 'd'); }; b.onpointerup = b.onpointercancel = () => { keys.delete('a'); keys.delete('d'); }; });
const zoom = (k, x, y) => showMap ? map.zoom(1 / k, x, y) : view.dist = clamp(view.dist * k, home ? 180 : walker ? 3 : 7, yard ? 600 : 6000);
const turn = (dx, dy) => { if (showMap) { map.px += dx; map.py += dy; } else { view.yaw -= dx * 0.006; view.pitch = clamp(view.pitch + dy * 0.005, yard ? -0.03 : -1.35, 1.35); } };
const pts = new Map(); let moved = 0, gap = 0;
for (const c of cv) {
  c.addEventListener('wheel', e => { e.preventDefault(); const u = e.deltaMode === 1 ? 16 : 1, dx = e.deltaX * u, dy = e.deltaY * u; if (e.ctrlKey) zoom(Math.exp(clamp(dy, -40, 40) * 0.011), e.clientX, e.clientY); else if (showMap && (Math.abs(dx) > 0 || e.shiftKey)) turn(-dx, -dy); else { if (Math.abs(dx) > Math.abs(dy)) turn(-dx * 0.7, 0); else zoom(Math.exp(clamp(dy, -120, 120) * 0.0022), e.clientX, e.clientY); } }, { passive: false });
  let gs = 1; c.addEventListener('gesturestart', e => { e.preventDefault(); gs = 1; }); c.addEventListener('gesturechange', e => { e.preventDefault(); if (pts.size) return; zoom(gs / e.scale, e.clientX, e.clientY); gs = e.scale; }); c.addEventListener('gestureend', e => e.preventDefault());   // Safari trackpad pinch
  c.addEventListener('pointerdown', e => { snd.on(); if (yard && !home && e.button === 0 && !pts.size && design.length) { const i = view.pick(e.clientX, e.clientY); if (i >= 0) { pickUp(design[i].id, e.clientX, e.clientY, i); } } if (!drag) c.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; c.focus?.(); });
  c.addEventListener('pointermove', e => { if (drag) return; const p = pts.get(e.pointerId); if (!p) { if (showMap) { map.hover = map.near(e.clientX, e.clientY); } return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size > 1) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; turn(dx / 2, dy / 2); } else turn(dx, dy); });
  const end = e => { if (!pts.delete(e.pointerId) || e.type === 'pointercancel' || moved > 6 || home || drag?.live) return; if (yard) { sel = design.length ? view.pick(e.clientX, e.clientY) : -1; rebuild(); } else if (showMap && map.ship(e.clientX, e.clientY)) target(map.ship(e.clientX, e.clientY)); else if (showMap && !flight.landed && !flight.node?.used) { const h = map.near(e.clientX, e.clientY, 22); if (h) { const n = flight.node; flight.warp = 0; if (flight.auto) flight.setAuto(null); flight.planNode(Math.max(h[2], flight.t + 20), n ? n.pro : 0, n ? n.rad : 0); planAge = 9; hud(true); } } };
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
  if (showMap && !yard) map.draw(f, plan); else view.render(f, paused && !yard ? 0 : dt, { yard, home }); if (home) placeSigns();
  const m = !yard && !showMap && !walker && view.mark, e = $('mark'); e.hidden = !(m && m.on && m.d > 60); if (!e.hidden) { e.style.left = m.x * innerWidth + 'px'; e.style.top = m.y * innerHeight + 'px'; e.innerHTML = `<span>${esc(m.name)} ${km(m.d)}</span>`; }
}
function size() { const w = innerWidth, h = innerHeight; view.resize(w, h); map.resize(w, h); if (!yard && showMap) map.fit(flight); bar(); }
addEventListener('resize', size);
document.addEventListener('visibilitychange', () => { if (document.hidden) { snd.set(0, 0); if (!yard && flight.launched && !flight.dead) saveFlight(); } });
addEventListener('pagehide', () => { if (!yard && flight.launched && !flight.dead) saveFlight(); });

function start(d) {
  drawLocks(); presetList(); rebuild(); size(); toHome(); { const g = View.courier(), k = photo({ mesh: g }, 200); $('crew').querySelector('img').src = k; endStudio(); } $('load').remove(); if (d && d.f) resume(d.f, d.id || uid());
  window.claude?.hot?.snapshot?.(() => ({ f: !yard && !flight.dead ? flight.save() : null, id: cur })); window.game = { get flight() { return flight; }, view, map, launch, toYard, toHome, resume, get walker() { return walker; }, get fleet() { return fleet; }, get career() { return career; }, get clock() { return clock; }, set design(d) { edit(() => { design = d; sel = -1; }); }, stepOut, target, flyShip }; requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
}
setTimeout(() => { try { window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {}); } catch (e) { $('load').innerHTML = '<h1>Farpost</h1><p>This browser could not start 3D graphics. Try the latest Safari or Chrome.</p>'; console.error(e); } }, 30);
}
