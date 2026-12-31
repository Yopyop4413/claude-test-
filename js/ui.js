// Input, panels and the main loop.
const $ = id => document.getElementById(id);
const ui = { sel: [], mode: null, box: null, mouse: null, pings: [], paused: false, speed: 1, groups: {}, boxing: false, diff: 'regular', goals: [] };
{
  const icons = {}; for (const k in UNITS) icons[k] = icon('u', k); for (const k in BLDS) icons[k] = icon('b', k);
  const touch = matchMedia('(pointer: coarse)').matches, KEYS = 'QWERTY';
  let hintT = 0, sig = '', acc = 0, lastT = 0, hudT = 0;
  const hint = (s, sec = 2.4) => { $('hint').textContent = s; $('hint').classList.add('on'); hintT = sec; };
  const deny = s => { hint(s); fx.sound('no'); };
  const live = () => !G.demo && !G.over;
  fx.say = (s, x, y, bad) => { if (!live()) return; const b = document.createElement('button'); b.textContent = s; if (bad) { b.className = 'bad'; fx.sound('alarm'); const p = { x, y }; ui.pings.push(p); setTimeout(() => ui.pings = ui.pings.filter(q => q !== p), 6000); } b.onclick = () => look(x, y); $('log').append(b); while ($('log').children.length > 4) $('log').firstChild.remove(); setTimeout(() => b.remove(), bad ? 8000 : 5000); };
  const look = (x, y) => { cam.x = x; cam.y = y + (window.padBottom || 0) / 2 / cam.z; clampCam(); };

  // ---------- selecting and ordering ----------
  const select = (l, add) => { ui.sel = add ? [...new Set([...ui.sel, ...l])] : l; if (ui.sel.some(e => !e.b)) ui.sel = ui.sel.filter(e => !e.b); ui.mode = null; hintT = Math.min(hintT, .01); if (l.length) fx.sound('click'); hud(true); };
  const troops = () => ui.sel.filter(e => !e.b && e.s === 0);
  const pick = (p, foe) => {
    const m = (touch ? 16 : 6) / cam.z; let best = null, bd = 1e9;
    for (const u of G.units) { if (foe !== undefined && (u.s === 1) !== foe || !sees(0, u)) continue; const d = Math.hypot(u.x - p.x, u.y - p.y); if (d < u.r + 6 + m && d < bd) { bd = d; best = u; } }
    return best || G.blds.find(b => (foe === undefined || (b.s === 1) === foe) && (b.seen || sees(0, b)) && p.x > b.tx * TILE && p.y > b.ty * TILE && p.x < (b.tx + b.d.w) * TILE && p.y < (b.ty + b.d.h) * TILE);
  };
  const ping = (p, c) => parts.push({ k: 'ping', x: p.x, y: p.y, t: 0, life: .5, c });
  function command(p, amove) {
    const t = troops();
    if (!t.length) { const b = ui.sel[0]; if (b?.b && b.s === 0 && b.d.makes) { b.rally = nearFree('wheel', p.x, p.y); ping(p, '#fff6c9'); fx.sound('order'); hint('Rally point set'); } return; }
    const e = pick(p), engs = t.filter(u => u.k === 'eng');
    if (e && e.s === 1) { order(t, 'attack', 0, 0, e); ping(e, '#ff6a4d'); }
    else if (e && e.s === 0 && engs.length && !engs.includes(e) && (e.b ? !e.done || e.hp < e.max : !e.men && e.hp < e.max)) { order(engs, 'work', 0, 0, e); order(t.filter(u => u.k !== 'eng' && u !== e), 'move', p.x, p.y); ping(e, '#ffd95a'); }
    else { order(t, amove ? 'amove' : 'move', p.x, p.y); ping(p, amove ? '#ff6a4d' : '#a8d84e'); }
    fx.sound('order');
  }
  window.ghost = () => { const p = toWorld(ui.mouse.x, ui.mouse.y), d = BLDS[ui.mode.k], tx = Math.round(p.x / TILE - d.w / 2), ty = Math.round(p.y / TILE - d.h / 2); return { tx, ty, x: (tx + d.w / 2) * TILE, y: (ty + d.h / 2) * TILE }; };
  function modeClick(p) {
    const m = ui.mode;
    if (m.t === 'place') {
      const g = ghost(), engs = troops().filter(u => u.k === 'eng'); if (!engs.length) { ui.mode = null; return; }
      if (!canPlace(0, m.k, g.tx, g.ty)) return deny('Can’t build there. Pick open ground near your base or a village you hold.');
      if (!place(0, m.k, g.tx, g.ty, engs)) deny('Not enough supplies or fuel'); else { fx.sound('order'); ui.did = { ...ui.did, [m.k]: 1 }; }
      ui.mode = null;
    } else if (m.t === 'air') { if (airstrike(0, p.x, p.y)) { ping(p, '#ff6a4d'); hint('Planes inbound'); } else deny('Air strike not ready'); ui.mode = null; }
    else if (m.t === 'amove') { command(p, true); ui.mode = null; }
    hud(true);
  }
  function boxSelect(b, add) {
    const a = toWorld(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1)), c = toWorld(Math.max(b.x0, b.x1), Math.max(b.y0, b.y1));
    let l = G.units.filter(u => u.s === 0 && u.x > a.x - 8 && u.x < c.x + 8 && u.y > a.y - 8 && u.y < c.y + 8); if (l.some(u => u.k !== 'eng')) l = l.filter(u => u.k !== 'eng'); select(l, add);
  }
  const same = u => { const a = toWorld(0, 0), c = toWorld(vw, vh); return G.units.filter(o => o.s === 0 && o.k === u.k && o.x > a.x && o.x < c.x && o.y > a.y && o.y < c.y); };

  // ---------- pointer ----------
  const pts = new Map(); let drag = null, pinch = null, lastTap = { t: 0 };
  const pos = e => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (!live()) return; e.preventDefault(); document.activeElement?.blur?.(); snd.start(); try { cv.setPointerCapture(e.pointerId); } catch {}
    const p = pos(e); ui.mouse = p; pts.set(e.pointerId, p);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, w: toWorld((a.x + b.x) / 2, (a.y + b.y) / 2) }; drag = null; ui.box = null; return; }
    if (pts.size > 2) return;
    const right = e.button === 2 || e.button === 0 && e.ctrlKey;
    if (right) { if (ui.mode) { ui.mode = null; hud(true); } else command(toWorld(p.x, p.y), e.altKey); return; }
    drag = { ...p, cx: cam.x, cy: cam.y, pan: e.button === 1 || e.pointerType !== 'mouse' && !ui.boxing, tap: true, add: e.shiftKey, mouse: e.pointerType === 'mouse' };
  });
  cv.addEventListener('pointermove', e => {
    const p = pos(e); ui.mouse = p; if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; cam.z = pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, pinch.d); clampCam(); const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; cam.x = pinch.w.x - (mx - vw / 2) / cam.z; cam.y = pinch.w.y - (my - vh / 2) / cam.z; clampCam(); return; }
    if (!drag) return; if (drag.tap && Math.hypot(p.x - drag.x, p.y - drag.y) > (drag.mouse ? 5 : 11)) drag.tap = false; if (drag.tap) return;
    if (drag.pan) { cam.x = drag.cx - (p.x - drag.x) / cam.z; cam.y = drag.cy - (p.y - drag.y) / cam.z; clampCam(); } else if (!ui.mode) ui.box = { x0: drag.x, y0: drag.y, x1: p.x, y1: p.y };
  });
  const up = e => {
    pts.delete(e.pointerId); if (pinch) { if (!pts.size) pinch = null; drag = null; return; } if (!drag) return; const d = drag; drag = null;
    if (e.type === 'pointercancel') { ui.box = null; return; }
    if (ui.box) { boxSelect(ui.box, d.add); ui.box = null; if (!d.mouse) { ui.boxing = false; hud(true); } return; }
    if (!d.tap && !(ui.mode && d.mouse) || !live() || d.pan && d.mouse) return;
    const w = toWorld(ui.mouse.x, ui.mouse.y); if (ui.mode) return modeClick(w);
    const mine = pick(w, false), t = performance.now(), foe = pick(w, true);
    if (!d.mouse && ui.sel.length && !(mine && !(mine.b && troops().some(u => u.k === 'eng') && (!mine.done || mine.hp < mine.max)))) { command(w, !foe && ui.sel.some(u => u.k !== 'eng')); return; } // touch: tap the ground to send troops
    if (mine) { if (lastTap.e === mine && t - lastTap.t < 380 && !mine.b) select(same(mine)); else if (d.add && ui.sel.includes(mine)) select(ui.sel.filter(u => u !== mine)); else select([mine], d.add); lastTap = { t, e: mine }; }
    else if (d.mouse && !d.add) select([]);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (!pts.size) ui.mouse = null; });
  const zoomAt = (k, x = vw / 2, y = vh / 2) => { const a = toWorld(x, y); cam.z *= k; clampCam(); const b = toWorld(x, y); cam.x += a.x - b.x; cam.y += a.y - b.y; clampCam(); };
  cv.addEventListener('wheel', e => { e.preventDefault(); if (!live()) return; const p = pos(e); if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * .012), p.x, p.y); else if (e.deltaMode || !e.deltaX && Math.abs(e.deltaY) >= 100 && e.deltaY % 1 === 0) zoomAt(e.deltaY < 0 ? 1.12 : .89, p.x, p.y); else { cam.x += e.deltaX / cam.z; cam.y += e.deltaY / cam.z; clampCam(); } }, { passive: false });
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault());
  const mapAt = e => { const b = mm.getBoundingClientRect(); return { x: clamp((e.clientX - b.left) / b.width, 0, 1) * WW, y: clamp((e.clientY - b.top) / b.height, 0, 1) * WH }; }; let mapDrag = false;
  mm.addEventListener('contextmenu', e => e.preventDefault());
  mm.addEventListener('pointerdown', e => { const p = mapAt(e); if (e.button === 2 || e.ctrlKey) return command(p); if (ui.mode && ui.mode.t !== 'place') return modeClick(p); mapDrag = true; try { mm.setPointerCapture(e.pointerId); } catch {} look(p.x, p.y); });
  mm.addEventListener('pointermove', e => { if (mapDrag) { const p = mapAt(e); look(p.x, p.y); } }); for (const t of ['pointerup', 'pointercancel']) mm.addEventListener(t, () => mapDrag = false);

  // ---------- keyboard ----------
  const held = {};
  addEventListener('keydown', e => {
    if (e.metaKey || !live()) return; const k = e.key.toLowerCase();
    if (k === 'p' || k === 'escape' && !ui.mode && !ui.sel.length) return pauseMenu(!ui.paused); if (ui.paused) return;
    if (k.startsWith('arrow')) { held[k] = 1; e.preventDefault(); return; } const dig = /^Digit([1-9])$/.exec(e.code);
    if (dig) { const n = dig[1]; if (e.shiftKey || e.ctrlKey) { if (troops().length) { ui.groups[n] = troops(); hint(`Group ${n} set`); } } else { const l = (ui.groups[n] || []).filter(u => u.hp > 0); if (l.length) { if (ui.lastG === n && performance.now() - ui.lastGT < 400) look(l[0].x, l[0].y); select(l); ui.lastG = n; ui.lastGT = performance.now(); } } e.preventDefault(); return; }
    if (e.repeat || e.ctrlKey || e.altKey) return;
    if (k === 'escape') { if (ui.mode) ui.mode = null; else ui.sel = []; hud(true); }
    else if (k === 'a') setMode('amove'); else if (k === 's') { order(troops(), 'stop'); fx.sound('click'); } else if (k === 'z') $('qArmy').click(); else if (k === 'x') $('qEng').click(); else if (k === 'c') $('qHq').click(); else if (k === 'v') $('qAir').click();
    else if (k === '=' || k === '+') zoomAt(1.15); else if (k === '-') zoomAt(.87);
    else { const i = KEYS.toLowerCase().indexOf(k); if (i >= 0) $('cmds').querySelector(`[data-i="${i}"]`)?.click(); }
  });
  addEventListener('keyup', e => delete held[e.key.toLowerCase()]); addEventListener('blur', () => { for (const k in held) delete held[k]; });

  // ---------- panels ----------
  function setMode(t, k) {
    if (t !== 'air' && !troops().length) return; ui.mode = ui.mode?.t === t && ui.mode.k === k ? null : { t, k };
    if (ui.mode) hint({ place: `${touch ? 'Tap' : 'Click'} open ground to build`, air: `${touch ? 'Tap' : 'Click'} where the bombs should fall`, amove: `${touch ? 'Tap' : 'Click'} a spot. Troops will fight their way there.` }[t], 4); fx.sound('click'); hud(true);
  }
  function commands() {
    const t = troops(), b = ui.sel[0];
    if (t.length) {
      const l = []; if (t.some(u => u.k === 'eng')) for (const k of ['barracks', 'motor', 'dump', 'bunker']) { const d = BLDS[k]; l.push({ k, n: d.name, d, tip: d.tip, no: d.req && !has(0, d.req) ? 'Needs barracks' : G.side[0].sup < d.sup ? 'Not enough supplies' : G.side[0].fuel < d.fuel ? 'Not enough fuel' : '', go: () => setMode('place', k), on: ui.mode?.k === k }); }
      l.push({ n: 'Attack-move', key: 'A', go: () => setMode('amove'), on: ui.mode?.t === 'amove' }, { n: 'Stop', key: 'S', go: () => { order(troops(), 'stop'); fx.sound('click'); } }, { n: 'Deselect', key: 'Esc', go: () => select([]) }); return l;
    }
    if (b?.b && b.s === 0 && b.done && b.d.makes) return b.d.makes.map(k => ({ k, n: UNITS[k].names[0], d: UNITS[k], tip: UNITS[k].tip, no: whyNot(0, b, k), go: () => { const r = train(0, b, k); if (r) deny(r); else { fx.sound('click'); updPop(); if (G.side[0].pop > G.side[0].cap) hint('Troop limit reached. Build a supply dump.'); } hud(true); } }));
    return [];
  }
  const cost = d => d.sup + (d.fuel ? ` + ${d.fuel} fuel` : ''), set = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
  function hud(force) {
    if (!live()) return; const S = G.side[0]; ui.sel = ui.sel.filter(e => e.hp > 0 && (e.s === 0 || sees(0, e) || e.b));
    set('sup', '' + Math.floor(S.sup)); set('supr', '+' + (S.rs || 0).toFixed(1) + '/s'); set('fuel', '' + Math.floor(S.fuel)); set('fuelr', '+' + (S.rf || 0).toFixed(1) + '/s'); set('pop', `${S.pop}/${S.cap}`); $('pop').parentNode.classList.toggle('full', S.pop >= S.cap);
    set('clock', `${G.t / 60 | 0}:${String(G.t % 60 | 0).padStart(2, '0')}`); const fl = G.flags.map(f => `<span class="${['us', 'them'][f.own] || ''}"></span>`).join(''); if ($('flags').dataset.v !== fl) { $('flags').innerHTML = fl; $('flags').dataset.v = fl; }
    const airNo = S.air > 0 || !canPay(0, AIR); $('qAir').classList.toggle('no', airNo); $('qAir').classList.toggle('on', ui.mode?.t === 'air'); set('qAir', S.air > 0 ? `Air strike ${Math.ceil(S.air)}s` : 'Air strike'); $('qBox').classList.toggle('on', ui.boxing);
    const L = commands(), one = ui.sel.length === 1 && ui.sel[0], s = [ui.sel.map(e => e.k + e.vet).join(), one && one.done, one && one.q?.join(), L.map(c => c.n + c.no + (c.on ? 1 : 0)).join()].join('|');
    if (force || s !== sig) { sig = s; const at = $('cmds').scrollLeft; // rebuilt only when something really changed, so clicks never get lost
      $('cmds').innerHTML = L.map((c, i) => `<button data-i="${i}" title="${c.tip || ''}" class="${c.d ? '' : 'plain'} ${c.no ? 'no' : ''} ${c.on ? 'on' : ''}"><kbd>${touch ? '' : c.key || KEYS[i]}</kbd>${c.d ? `<img alt="" src="${icons[c.k]}">` : ''}<span>${c.n}</span>${c.d ? `<small>${c.no && !c.no.startsWith('Not enough') ? c.no : cost(c.d)}</small>` : ''}</button>`).join('');
      [...$('cmds').children].forEach((b, i) => { const c = L[i]; b.onclick = () => c.no ? deny(c.no) : c.go(); if (c.tip) b.onpointerenter = e => { if (e.pointerType === 'mouse') hint(c.tip, 5); }; }); $('cmds').scrollLeft = at; info(one); dock();
    }
    if (one) { const h = $('info').querySelector('.hp span'); if (h) { h.style.width = 100 * one.hp / one.max + '%'; h.style.background = hpCol(one.hp / one.max); } const q = $('info').querySelector('u'); if (q && one.q.length) q.style.width = 100 * one.qt / UNITS[one.q[0]].time + '%'; }
    const goals = [['Train a rifle squad at HQ', S.made > 3], ['Take Saint-Aubert', G.flags[0].own === 0 || ui.goals[1]], ['Engineers: build a barracks', has(0, 'barracks') || ui.goals[2]], ['Build a motor pool for tanks', has(0, 'motor') || ui.goals[3]], ['Destroy the enemy HQ', false]]; ui.goals = goals.map(g => g[1]);
    const first = goals.findIndex(g => !g[1]), h = goals.slice(Math.max(0, first - 1), first + 2).map(g => `<li class="${g[1] ? 'ok' : ''}">${g[0]}</li>`).join(''); if ($('goals').dataset.v !== h) { $('goals').innerHTML = h; $('goals').dataset.v = h; }
  }
  function info(one) {
    const el = $('info'), n = ui.sel.length;
    if (!n) el.innerHTML = `<h2>No selection</h2><p>${touch ? 'Tap a squad or building. Tap the ground to send troops.' : 'Click a squad or drag a box. Right-click sends troops.'}</p>`;
    else if (one) { el.innerHTML = `<h2>${one.b ? one.d.name : one.d.names[one.s]}</h2><div class="hp"><span></span></div>` + (one.s === 0 && one.q?.length ? `<div class="chips">${one.q.map((k, i) => `<button data-q="${i}" title="Cancel and refund"><img alt="${UNITS[k].names[0]}" src="${icons[k]}">×${i ? '' : '<u></u>'}</button>`).join('')}</div>` : `<p>${one.b && !one.done ? 'Under construction. Send engineers to finish it.' : one.d.tip}</p>`); el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { untrain(one, +b.dataset.q); updPop(); hud(true); }); }
    else { const c = {}; ui.sel.forEach(u => c[u.k] = (c[u.k] || 0) + 1); el.innerHTML = `<h2>${n} units</h2><div class="chips">${Object.keys(c).map(k => `<button data-k="${k}" title="Select only these"><img alt="${UNITS[k].names[0]}" src="${icons[k]}">${c[k]}</button>`).join('')}</div>`; el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => select(ui.sel.filter(u => u.k === b.dataset.k))); }
  }
  const dock = () => { const h = $('dock').offsetHeight; if (h !== window.padBottom) { window.padBottom = h; document.body.style.setProperty('--dock', h + 'px'); clampCam(); } };
  $('qArmy').onclick = () => { const l = G.units.filter(u => u.s === 0 && u.k !== 'eng'); if (l.length) select(l); else deny('No troops yet'); };
  let engI = 0; $('qEng').onclick = () => { const l = G.units.filter(u => u.s === 0 && u.k === 'eng'); if (!l.length) return deny('No engineers. Train some at HQ.'); const idle = l.filter(u => u.ord.t === 'idle'), p = idle.length ? idle : l, u = p[engI++ % p.length]; select([u]); look(u.x, u.y); };
  $('qHq').onclick = () => { const h = hqOf(0); select([h]); look(h.x, h.y); };
  $('qBox').onclick = () => { ui.boxing = !ui.boxing; if (ui.boxing) hint('Drag a box around your troops'); hud(true); };
  $('qAir').onclick = () => { const S = G.side[0]; if (S.air > 0) return deny(`Planes ready in ${Math.ceil(S.air)} seconds`); if (!canPay(0, AIR)) return deny(`Needs ${AIR.sup} supplies and ${AIR.fuel} fuel`); setMode('air'); };
  $('speed').onclick = () => { ui.speed = { 1: 1.5, 1.5: 2, 2: 1 }[ui.speed]; $('speed').textContent = ui.speed + '×'; };
  $('mute').onclick = () => { snd.start(); snd.set(!snd.on); $('mute').textContent = snd.on ? 'Sound on' : 'Sound off'; };
  $('pause').onclick = () => pauseMenu(true);

  // ---------- menu ----------
  $('how').innerHTML = (touch ? ['<b>Select</b> Tap a squad. Double-tap for all of that type. “Box select” lets you drag a box.', '<b>Command</b> With troops selected, tap the ground to advance or tap an enemy to attack.', '<b>Look around</b> Drag to pan, pinch to zoom, or use the minimap.']
    : ['<b>Select</b> Click or drag a box. Double-click for all of that type. Shift+1 to 9 saves a group, the number recalls it.', '<b>Command</b> Right-click (two-finger click on a trackpad) to move or attack. Press A, then click, to fight your way somewhere.', '<b>Look around</b> Two-finger scroll or arrow keys to pan, pinch or + and − to zoom.'])
    .concat(['<b>Economy</b> Every village you hold adds supplies and fuel. Stand near the flag until the ring fills.', '<b>What beats what</b> Machine guns beat infantry. Bazookas beat tanks. Tanks beat most things. Howitzers beat bunkers.', '<b>Cover</b> Infantry in hedges and woods take about half damage. Only tanks can crush hedges; half-tracks and howitzers need a gap.', '<b>Engineers</b> They build, and repair damaged buildings and vehicles. Hurt troops heal near HQ.']).map(p => `<p>${p}</p>`).join('');
  $('howb').onclick = () => { const h = $('how'); h.hidden = !h.hidden; $('howb').setAttribute('aria-expanded', !h.hidden); };
  const setDiff = d => { ui.diff = d; document.querySelectorAll('#diff button').forEach(b => b.setAttribute('aria-checked', b.dataset.d === d)); }; document.querySelectorAll('#diff button').forEach(b => b.onclick = () => setDiff(b.dataset.d)); setDiff('regular');
  function menu(title, lede, start, resume) { document.body.classList.add('menu'); document.querySelector('h1').textContent = title; $('lede').textContent = lede; $('start').textContent = start; $('resume').hidden = !resume; $('stats').hidden = !G.over; }
  function pauseMenu(on) { ui.paused = on; if (on) menu('Paused', 'The war can wait.', 'Restart battle', true); else document.body.classList.remove('menu'); }
  $('resume').onclick = () => pauseMenu(false);
  $('start').onclick = () => { snd.start(); begin(); };
  function begin() {
    parts = []; newGame(ui.diff); Object.assign(ui, { sel: [], mode: null, paused: false, pings: [], groups: {}, goals: [], ended: false }); fogA.fill(225); paintLand(); paintMini(); $('log').innerHTML = ''; document.body.classList.remove('menu'); sig = '';
    cam.z = vw < 700 ? .85 : 1.15; select([hqOf(0)]); dock(); const h = hqOf(0); look(h.x + 110, h.y - 30); hint('Your HQ is selected. Train a rifle squad to start.', 7);
  }
  function ending() {
    ui.ended = true; const S = G.side[0], win = G.over === 'win'; fx.sound(win ? 'done' : 'alarm');
    setTimeout(() => { if (!ui.ended) return; $('stats').innerHTML = [[$('clock').textContent, 'Battle time'], [S.kills, 'Enemies destroyed'], [S.lost, 'Losses'], [`${S.flags} of 7`, 'Villages held']].map(([v, l]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join(''); menu(win ? 'Victory' : 'Defeat', win ? 'The enemy headquarters is rubble and the road out of Normandy is open.' : 'Your headquarters has fallen. Regroup and try again.', 'Play again', false); }, 2200);
  }

  // ---------- title screen: a skirmish at the bridge ----------
  let demoT = 0;
  function demo() { newGame('regular', true); paintLand(); paintMini(); cam.x = 1210; cam.y = 900; cam.z = 1.35; clampCam(); demoWave(1); }
  function demoWave(near) { demoT = 13; for (const s of [0, 1]) { const d = s ? 1 : -1, k = near ? 1 : 1.9, l = ['rifle', 'tank', 'rifle', 'mg', 'at', s ? 'heavy' : 'tank', 'rifle'].map((n, i) => { const p = nearFree('track', 1280 + d * (170 * k + (i % 3) * 55), 896 + (i / 3 | 0) * 60 - 60); return addUnit(s, n, p.x, p.y); }); l.forEach((u, i) => order([u], 'amove', 1280 - d * 60, 850 + i * 15)); } }

  // ---------- loop ----------
  const STEP = 1 / 30;
  function frame(t) {
    const dt = Math.min(.1, (t - lastT) / 1000 || 0); lastT = t;
    if (!ui.paused) { acc += dt * (G.demo ? 1 : ui.speed); while (acc >= STEP) { acc -= STEP; step(STEP); } }
    if (G.demo) { if ((demoT -= dt) < 0 && G.units.length < 34) demoWave(); if (!calm) { const w = vw < 641 ? 1280 : 1150; cam.x = w + Math.sin(now * .1) * 50; clampCam(); } }
    else { const v = 750 * dt / cam.z; if (held.arrowleft) cam.x -= v; if (held.arrowright) cam.x += v; if (held.arrowup) cam.y -= v; if (held.arrowdown) cam.y += v; if (Object.keys(held).length) clampCam(); if (G.over && !ui.ended) ending(); }
    if (hintT > 0 && (hintT -= dt) <= 0) $('hint').classList.remove('on');
    draw(dt); if ((hudT -= dt) <= 0 && !G.demo) { hudT = .15; hud(); drawMini(); }
    requestAnimationFrame(frame);
  }
  resize(); demo(); const ro = new ResizeObserver(() => { resize(); dock(); }); ro.observe(cv);
  requestAnimationFrame(frame);
}
