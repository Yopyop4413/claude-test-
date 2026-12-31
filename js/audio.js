// Every sound is synthesised on the fly; there are no audio files.
const snd = { ctx: null, on: true, last: {} };
{
  let noise;
  snd.start = () => {
    if (snd.ctx) { snd.ctx.resume?.().catch?.(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { snd.ctx = new C(); } catch { return; }
    snd.out = snd.ctx.createGain(); snd.out.gain.value = snd.on ? .55 : 0; const c = snd.ctx.createDynamicsCompressor(); snd.out.connect(c); c.connect(snd.ctx.destination);
    noise = snd.ctx.createBuffer(1, snd.ctx.sampleRate * 2, snd.ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  };
  snd.set = on => { snd.on = on; if (snd.out) snd.out.gain.value = on ? .55 : 0; };
  const hiss = (v, len, type, f0, f1) => {
    const c = snd.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; f.type = type;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    s.connect(f); f.connect(g); g.connect(snd.out); s.start(t, Math.random()); s.stop(t + len);
  };
  const tone = (v, len, type, f0, f1, at = 0) => {
    const c = snd.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(snd.out); o.start(t); o.stop(t + len);
  };
  const S = {
    rifle: [.09, v => hiss(.22 * v, .12, 'bandpass', 2200, 500)], mg: [.07, v => hiss(.2 * v, .07, 'bandpass', 1500, 700)],
    cannon: [.08, v => { hiss(.6 * v, .35, 'lowpass', 1800, 120); tone(.5 * v, .25, 'sine', 140, 40); }], rocket: [.1, v => hiss(.4 * v, .5, 'bandpass', 700, 2400)],
    boom: [.07, v => { hiss(.7 * v, .8, 'lowpass', 900, 60); tone(.6 * v, .5, 'sine', 90, 28); }], crunch: [.15, v => hiss(.25 * v, .3, 'highpass', 1500, 3000)],
    hammer: [.12, v => tone(.09 * v, .06, 'square', 900, 500)], plane: [1, () => tone(.22, 5, 'sawtooth', 95, 62)],
    click: [.03, () => tone(.1, .05, 'square', 420, 300)], order: [.06, () => { tone(.09, .06, 'square', 520, 520); tone(.09, .06, 'square', 700, 700, .07); }], no: [.15, () => tone(.12, .16, 'square', 150, 110)],
    ready: [.4, () => { tone(.13, .12, 'triangle', 440, 440); tone(.13, .2, 'triangle', 587, 587, .12); }], done: [.4, () => [392, 494, 587].forEach((f, i) => tone(.13, .22, 'triangle', f, f, i * .11))],
    alarm: [2, () => [0, .22, .44].forEach(t => tone(.14, .18, 'sawtooth', 330, 250, t))],
  };
  fx.sound = (k, x, y) => {
    if (!snd.ctx || !snd.on || !fx.on || G.demo && x !== undefined) return;
    const [gap, play] = S[k], t = snd.ctx.currentTime; if (t - (snd.last[k] ?? -9) < gap) return;
    let v = 1; if (x !== undefined && k !== 'plane') { if (G.side[0].vis[tileAt(x, y)] !== 2) return; v = clamp(1.25 - Math.hypot(x - cam.x, y - cam.y) / 1000, .08, 1); }
    snd.last[k] = t; play(v);
  };
}
