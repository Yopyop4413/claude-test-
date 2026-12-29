// The two scenes behind the main menu: a sorting station over Earth, and a parcel run on the Moon.
{
const D = (...a) => a.map(q => typeof q === 'string' ? { id: q } : q);
const ready = (d, t) => Object.assign(new Sim.Flight(D(...d), null, t), { launched: true, landed: false, count: null, thr: 0, met: 500 });
function station() {
  const T = 40000, U = [0.2, -0.3, 0.93], out = Sim.unit(Sim.mul(Sim.xyz(Sim.absPos(Sim.BODIES[Sim.HOME], T)), -1)), up = Sim.unit(Sim.add(out, Sim.square(U, out), 1.05));     // over the day side, not far from sunset
  const place = f => { const r = f.b.R + 4.2e5, side = Sim.square([0, 0, 1], up); f.pos = Sim.mul(up, r); f.vel = Sim.mul(Sim.cross3(side, up), Math.sqrt(f.b.mu / r)); f.nose = Sim.unit(Sim.add(side, Sim.cross3(side, up), 0.35)); f.roof = Sim.square(up, f.nose); f.holdDir = [...f.nose]; return f; };
  const hub = place(ready(['port', 'dorm', 'truss', 'hub', 'chick', 'port'], T)), y = hub.secs[0].items.find(i => i.id === 'hub').y.toFixed(1);
  let rec = { id: 'hub', name: 'Sorting office', s: hub.save() };
  [[0, ['port', 'coach', 'puffer', 'tankS', 'midge']], [2, ['port', 'lab', 'puffer', 'chick', 'port']], [1, ['port', 'dorm', 'truss', 'port']], [3, ['port', 'pod', 'tankM', 'finch']]].forEach(([k, d], i) => {
    const f = place(ready(d, T)), id = 's' + i; f.dock(rec, { port: { k: `h${y}:${k}` }, q: { ...rec.s, nose: rec.s.nose, roof: rec.s.roof }, w: [0, 0, 0] }); rec = Sim.reroot({ id, name: id, s: f.save() }, 'hub');
  });
  const f = new Sim.Flight(null, rec.s); f.events = []; return { f, flags: [], dist: 47, yaw: 2.3, pitch: 0.32, turn: 0.012 };
}
function moon() {
  let T = 0; const at0 = (i, t) => Sim.xyz(Sim.absPos(Sim.BODIES[i], t)); while (T < 4e6 && Math.abs(Sim.dot(Sim.unit(Sim.add(at0(Sim.HOME, T), at0(2, T), -1)), Sim.unit(at0(2, T))) - 0.6) > 0.04) T += 2e4;      // a day when most of Earth is lit
  const f = ready(['chute', 'pod', { id: 'hold', t: { load: { crate: 2 } } }, { id: 'tankS', side: { legs: 4 } }, 'wren'], T); f.body = 2;
  const me = Sim.xyz(Sim.absPos(Sim.BODIES[2], T)), home = Sim.xyz(Sim.absPos(Sim.BODIES[Sim.HOME], T)), E = Sim.unit(Sim.add(home, me, -1)), sun = Sim.unit(Sim.mul(me, -1)), side = Sim.unit(Sim.square(sun, E));
  const u = Sim.unit(Sim.add(Sim.mul(E, 0.2), Sim.add(Sim.mul(side, 0.72), Sim.unit(Sim.cross3(E, side)), 0.66)));     // Earth low over the hills, the sun fairly high
  f.spot = Sim.turnZ(u, -f.spin); f.rest = [f.spot, Sim.square([0, 0, 1], f.spot)]; f.landed = true; f.settle(); f.doors = true; f.events = [];
  const at = (e, n) => { const w = Sim.east(f.spot); return { body: 2, u: Sim.unit(Sim.add(Sim.add(f.spot, w, e / f.b.R), Sim.cross3(w, f.spot), n / f.b.R)) }; };
  const w = new Walker(f), ey = Sim.east(f.up), nz = Sim.cross3(ey, f.up), yaw = Math.atan2(-Sim.dot(E, ey), -Sim.dot(E, nz)), c = Math.cos(yaw), s = Math.sin(yaw), put = (r, z) => [c * r + s * z, -s * r + c * z];     // the camera looks toward Earth
  [w.e, w.z] = put(-3.4, 7); w.face = yaw + 0.5; const flags = [[4.2, 5.4], [5.9, 4.6], [-6.2, 1.5]].map(([r, z], i) => { const [e, q] = put(r, z); return { ...at(e, -q), ...(i < 2 ? { crate: 1 } : {}) }; });
  return { f, walker: w, flags, dist: 15, yaw, pitch: 0.1, turn: 0, lift: 0.2 };
}
window.Title = { scene: k => [station, moon][k % 2]() };
}
