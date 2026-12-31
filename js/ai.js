// The enemy commander. Plays by the same rules as you; difficulty only changes income and aggression.
const newAI = s => ({ s, t: 0, wave: 0, next: 0, def: 0 });
function thinkAI(A, dt) {
  if ((A.t -= dt) > 0) return; A.t = 1;
  const s = A.s, S = G.side[s], hq = hqOf(s), foe = hqOf(1 - s); if (!hq || !foe) return;
  const mine = G.units.filter(u => u.s === s), engs = mine.filter(u => u.k === 'eng'), army = mine.filter(u => u.k !== 'eng'), idle = army.filter(u => u.ord.t === 'idle');
  const blds = G.blds.filter(b => b.s === s), cnt = k => blds.filter(b => b.k === k).length;

  // What to build next, in order.
  let want = null;
  if (!cnt('barracks')) want = 'barracks';
  else if (S.pop > S.cap - 5 && S.cap < POP_MAX && !blds.some(b => b.k === 'dump' && !b.done)) want = 'dump';
  else if (!cnt('motor') && G.t > 60) want = 'motor';
  else if (cnt('bunker') < 1 && G.t > 200) want = 'bunker';
  else if (cnt('barracks') < 2 && G.t > 320) want = 'barracks';
  else if (cnt('bunker') < 2 && G.t > 420) want = 'bunker';
  const freeE = engs.filter(e => e.ord.t !== 'work');
  if (want && freeE.length && canPay(s, BLDS[want]) && !(BLDS[want].req && !has(s, BLDS[want].req))) {
    const to = Math.atan2(foe.y - hq.y, foe.x - hq.x), d = BLDS[want];
    search: for (let r = 4; r < 12; r++) for (let i = 0; i < 14; i++) {
      const a = to + (i % 2 ? 1 : -1) * (i + 1 >> 1) * .45 + (want === 'bunker' ? 0 : .6), tx = Math.round(hq.tx + 1.5 + Math.cos(a) * r - d.w / 2), ty = Math.round(hq.ty + 1.5 + Math.sin(a) * r - d.h / 2);
      if (canPlace(s, want, tx, ty)) { place(s, want, tx, ty, freeE.slice(0, 2)); break search; }
    }
  }
  for (const e of engs) if (e.ord.t === 'idle') {
    const b = blds.find(b => !b.done) || blds.find(b => b.hp < b.max * .8 && G.t - b.hurt > 5); if (b) order([e], 'work', 0, 0, b);
  }

  // Train. Lean towards whatever counters the troops it can see.
  const saving = want && ['barracks', 'motor'].includes(want) && army.length >= 3 ? BLDS[want].sup : 0;
  const seen = G.units.filter(u => u.s !== s && sees(s, u)), arm = seen.filter(u => !u.men).length, inf = seen.length - arm; A.arm = (A.arm || 0) * .97 + arm * .03; A.inf = (A.inf || 0) * .97 + inf * .03;
  if (engs.length < 2 && !hq.q.length) train(s, hq, 'eng');
  for (const b of blds) {
    if (!b.done || !b.d.makes || b.q.length > 0 || S.pop > S.cap) continue;
    const opts = { hq: army.length < 5 && !has(s, 'barracks') ? { rifle: 1 } : {}, barracks: { rifle: 3, mg: 1.5 + A.inf, at: .8 + A.arm * 3 }, motor: { car: G.t < 260 ? 2 : .4, tank: 3 + A.inf * .5, arty: army.length > 7 ? 1 : 0, heavy: S.flags >= 3 && G.t > 420 ? 2.5 : 0 } }[b.k];
    let tot = 0; for (const k in opts) tot += opts[k]; if (!tot) continue;
    if (!b.plan || !opts[b.plan]) { let r = Math.random() * tot; for (const k in opts) if ((r -= opts[k]) <= 0) { b.plan = k; break; } }
    if (b.plan && S.sup - UNITS[b.plan].sup >= saving && !train(s, b, b.plan)) b.plan = null;
    if (Math.random() < .03) b.plan = null;
  }

  // Defend the base.
  A.def -= 1; const near = seen.find(u => blds.some(b => dist(b, u) < 330));
  if (near && A.def <= 0) { A.def = 5; order(army.filter(u => dist(u, near) < 900 && !u.tgt), 'amove', near.x, near.y); return; }

  // Grab villages, closest first.
  const go = G.flags.filter(f => f.own !== s).sort((a, b) => dist(a, hq) - dist(b, hq)).slice(0, G.t < 150 ? 3 : 4);
  for (const f of go) {
    if (army.some(u => (u.ord.t === 'amove' || u.ord.t === 'move') && Math.hypot(u.ord.x - f.x, u.ord.y - f.y) < 90 || u.ord.t === 'idle' && dist(u, f) < 90)) continue;
    const p = idle.filter(u => u.k !== 'arty' && !u.busy).sort((a, b) => dist(a, f) - dist(b, f)).slice(0, f.own >= 0 ? 3 : 1);
    if (f.own >= 0 && p.length < 3) continue;
    order(p, 'amove', f.x, f.y); p.forEach(u => idle.splice(idle.indexOf(u), 1));
  }

  // Mass up, then push.
  const need = Math.min(15, 4 + A.wave * G.diff.grow);
  if (G.t > G.diff.first && G.t > A.next && idle.length >= need) {
    const goals = [...G.flags.filter(f => f.own === 1 - s), ...G.blds.filter(b => b.s !== s && b.k !== 'dump')], c = idle[0];
    const g = A.wave % 3 === 2 || !goals.length ? foe : goals.sort((a, b) => dist(a, c) - dist(b, c))[0];
    order(idle, 'amove', g.x, g.y); A.wave++; A.next = G.t + 45;
    if (G.diff.air && S.air <= 0 && G.t > 300) { const t = seen.sort((a, b) => b.d.pop - a.d.pop)[0]; if (t) airstrike(s, t.x, t.y); }
  }
}
