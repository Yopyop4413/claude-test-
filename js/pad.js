// Game controllers. pad.read(dt) once a frame gives sticks, triggers and fresh presses, the same on Xbox and PlayStation pads.
(root => {
const was = {}, dead = v => Math.abs(v) < 0.14 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.14) / 0.86) ** 1.6, NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right'];
let off = false;
root.Pad = {
  name: '', read() {
    if (off || !navigator.getGamepads) return null; let g; try { g = [...navigator.getGamepads()].filter(q => q && q.connected && q.buttons.length > 9).sort((a, b) => (b.mapping === 'standard') - (a.mapping === 'standard'))[0]; } catch { off = true; return null; }
    if (!g) { this.name = ''; return null; } this.name = g.id; const hit = {}, on = {}, v = i => g.buttons[i] ? Math.max(g.buttons[i].value, g.buttons[i].pressed ? 1 : 0) : 0;
    NAMES.forEach((n, i) => { const d = v(i) > 0.5; on[n] = d; hit[n] = d && !was[n]; was[n] = d; }); const a = i => dead(g.axes[i] || 0);
    return { on, hit, lx: a(0), ly: a(1), rx: a(2), ry: a(3), lt: v(6) < 0.06 ? 0 : v(6), rt: v(7) < 0.06 ? 0 : v(7) };
  }
};
})(window);
