// Presses random buttons and keys for a while and reports every error, broken number and stuck screen.
// node test/monkey.js <seed> <seconds> [start: yard|orbit|moon|career|plane]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const seed = +process.argv[2] || 1, secs = +process.argv[3] || 60, start = process.argv[4] || 'yard', root = path.join(__dirname, '..');
let s0 = seed * 7919; const R = () => (s0 = (s0 * 48271) % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)];
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); try { const d = fs.readFileSync(f); r.setHeader('content-type', { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }[path.extname(f)] || 'application/octet-stream'); r.end(d); } catch { r.statusCode = 404; r.end(); } }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 760, height: 480 } }), bad = new Map(), log = []; const note = m => { if (!bad.has(m)) { bad.set(m, log.slice(-7)); console.log('PROBLEM', m, '\n   after', log.slice(-7).join(' | ')); } };
  p.on('pageerror', e => note(e.message + ' ' + (e.stack || '').split('\n').slice(1, 4).map(l => l.trim().replace(/http:\/\/[^/]+\//, '')).join(' < '))); p.on('download', () => {});
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.click('[data-t=new]'); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('#dlg .acts button').click()); await p.waitForTimeout(300);
  await p.evaluate(k => { const go = f => { f.label = 'Monkey'; game.resume(f.save()); };
    if (k === 'orbit') { for (const [n, y] of [['Hub', 0], ['Tanker', 90]]) { const o = School.park(['port', 'hub', 'chick', 'tankS', 'port'], 4e5, { t: 0, a: 1 + y / 7e6 }); o.label = n; game.fleet.push({ id: 'x' + n, name: n, s: o.save() }); } const f = School.park(['port', 'pod', 'puffer', { id: 'hold', t: { load: { crate: 2, sat: 1 } } }, 'tankM', 'midge'], 4e5, { t: 0, a: 1 + 40 / 7e6 }); go(f); }
    if (k === 'moon') { const f = School.park(['pod', { id: 'drill', side: { sails: 2 } }, { id: 'tankS', side: { wheels: 4 } }, 'wren'], 1e5, { t: 0, body: 2 }); f.nose = Sim.unit(f.pos); f.landed = true; f.settle(true); go(f); }
    if (k === 'career') { const c = Career.fresh(); c.money = 900; c.points = 90; c.done = 9; c.tech = ['upper', 'dock', 'lift']; game.career = c; }
    if (k === 'plane') { game.design = [{ id: 'cockpit' }, { id: 'tankS', side: { wings: 2, gear: 1 } }, { id: 'swift', side: { tail: 1 } }]; game.toYard(false, 'hangar'); } }, start);
  const keys = ['Space', 'Space', 'w', 'a', 's', 'd', 'q', 'e', 'z', 'x', 'm', 'h', 'r', 'v', 'g', 'l', 'p', 'k', 'j', '.', '.', '.', ',', '/', '1', '2', '3', '4', '5', '6', '7', 'Tab', 'Backspace', 'Delete', 'Escape', 'c', 'b', 'i', 'n', 'u', 'o', 't', 'y', '0'], t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < secs * 1000) {
    n++; const roll = R();
    if (roll < 0.55) { const r = await p.evaluate(x => { const d = document.getElementById('dlg'), all = [...(d.open ? d : document).querySelectorAll('button, select, input')].filter(e => !e.disabled && e.offsetParent && !(e.title || '').includes('ull screen')); if (!all.length) return d.open ? 'EMPTY DIALOG' : ''; const e = all[Math.floor(x * all.length)], w = (e.id || Object.entries(e.dataset).map(q => q.join('=')).join(',') || '') + ' ' + (e.textContent || '').slice(0, 24); if (/delete it|full screen/i.test(w)) return ''; if (e.tagName === 'SELECT') { e.selectedIndex = Math.floor(x * 997) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); } else if (e.tagName === 'INPUT') { if (e.type === 'range') e.value = +e.min + ((x * 97) % 1) * (e.max - e.min); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } else e.click(); return w; }, R()); if (r === 'EMPTY DIALOG') note('A dialog with no way out'); if (r) log.push(r.trim()); }
    else if (roll < 0.9) { const k = pick(keys); log.push('key ' + k); await p.keyboard.press(k, { delay: R() < 0.2 ? 300 : 0 }); }
    else { const x = 100 + R() * 560, y = 80 + R() * 320; log.push('drag'); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + R() * 200 - 100, y + R() * 200 - 100, { steps: 3 }); await p.mouse.up(); if (R() < 0.3) await p.mouse.wheel(0, R() * 600 - 300); }
    await p.waitForTimeout(40);
    const t = await p.evaluate(() => { const f = game.flight, w = []; const s = document.body.innerText; const m = s.match(/.{0,30}(NaN|undefined|\[object|Infinity).{0,20}/); if (m) w.push('Text: ' + m[0].replace(/\n/g, ' ')); for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 't', 'pow']) if (f && !isFinite(f[k])) w.push('flight.' + k + ' is ' + f[k]); const c = game.view.cam.position; if (![c.x, c.y, c.z].every(isFinite)) w.push('camera is lost'); return w; }); for (const w of t) note(w);
    if (bad.size > 8) break;
  }
  console.log(`seed ${seed} ${start}: ${n} moves, ${bad.size} problems`); await p.screenshot({ path: `${process.argv[5] || root}/monkey-${start}-${seed}.png` }).catch(() => {}); await b.close(); srv.close();
})().catch(e => { console.log('MONKEY FELL', e.message.split('\n')[0]); process.exit(1); });
