// Quiet music, played live: slow chords, a bass note and a few plucked notes, picked anew each time. No sound files.
(root => {
const hz = n => 440 * 2 ** ((n - 69) / 12), pick = a => a[Math.floor(Math.random() * a.length)];
// chords as notes above the root; len in seconds; pluck: how likely each step plays; steps per chord
const MOODS = {
  menu: { root: 50, chords: [[0, 7, 14, 16, 21], [-4, 3, 10, 12, 19], [-7, 5, 9, 12, 16], [-5, 2, 7, 14, 19]], len: 8, steps: 16, pluck: 0.5, bright: 900 },
  base: { root: 53, chords: [[0, 7, 12, 16], [-3, 4, 9, 12], [5, 9, 12, 17], [-5, 2, 11, 14]], len: 5.6, steps: 16, pluck: 0.55, bright: 1300 },
  space: { root: 45, chords: [[0, 7, 14, 19, 23], [-2, 5, 14, 17, 21], [3, 10, 14, 19, 22], [-4, 8, 12, 15, 19]], len: 13, steps: 16, pluck: 0.2, bright: 650 },
  world: { root: 47, chords: [[0, 7, 12, 18, 23], [2, 9, 14, 18, 21], [-3, 4, 11, 16, 18], [0, 7, 11, 14, 18]], len: 11, steps: 12, pluck: 0.26, bright: 800 },
  map: { root: 48, chords: [[0, 7, 10, 14], [-4, 3, 8, 15], [-7, 5, 8, 12], [-2, 5, 10, 14]], len: 9, steps: 18, pluck: 0.45, bright: 700 }
};
const Music = {
  mood: null, at: 0, i: 0,
  start(c, out) {
    if (this.c) return; this.c = c; const g = this.g = c.createGain(), wet = c.createGain(), v = c.createConvolver(), n = Math.floor(c.sampleRate * 3.2), b = c.createBuffer(2, n, c.sampleRate); g.gain.value = 0;
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) d[i] = (l = l * 0.6 + (Math.random() * 2 - 1) * 0.4) * (1 - i / n) ** 2.6; }
    v.buffer = b; this.bus = c.createGain(); this.bus.connect(g); wet.gain.value = 0.9; this.bus.connect(wet).connect(v).connect(g); g.connect(out);
  },
  // called every frame with the mood that fits and how loud it may be (0 to 1)
  tick(mood, vol) {
    const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime; if (vol !== this.vol) { this.vol = vol; this.g.gain.setTargetAtTime(vol, t, vol ? 1.2 : 0.4); }
    if (!vol) { this.at = 0; return; } if (mood !== this.mood) { this.mood = mood; this.i = 0; this.at = Math.max(t + 0.3, Math.min(this.at, t + 1.5)); }
    if (this.at < t + 0.05) this.at = t + 0.15; if (this.at < t + 0.6) { this.bar(MOODS[mood], this.at); this.at += MOODS[mood].len; this.i++; }
  },
  tone(type, f, t, up, hold, down, v, cut) { const c = this.c, o = c.createOscillator(), g = c.createGain(), q = c.createBiquadFilter(); o.type = type; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 9; q.type = 'lowpass'; q.frequency.setValueAtTime(cut * 0.5, t); q.frequency.linearRampToValueAtTime(cut, t + up + hold * 0.5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.setValueAtTime(v, t + up + hold); g.gain.linearRampToValueAtTime(0, t + up + hold + down); o.connect(q).connect(g).connect(this.bus); o.start(t); o.stop(t + up + hold + down + 0.1); this.n = (this.n || 0) + 1; },
  bar(m, t) {
    const ch = m.chords[this.i % m.chords.length], L = m.len; for (const n of ch) for (const [d, ty] of [[0, 'triangle'], [0, 'sawtooth']]) this.tone(ty, hz(m.root + n + d), t + Math.random() * 0.3, L * 0.32, L * 0.4, L * 0.55, ty === 'triangle' ? 0.035 : 0.009, m.bright);
    this.tone('sine', hz(m.root - 12 + ch[0]), t, L * 0.12, L * 0.6, L * 0.35, 0.09, 400);
    if (this.i % 8 < 1 && this.i) return; let last = -1; for (let s = 0; s < m.steps; s++) if (Math.random() < m.pluck * (s % 4 ? 0.8 : 1.25)) { let n = pick(ch); if (n === last) n = pick(ch); last = n; const up = m.root + n + 12 + (Math.random() < 0.3 ? 12 : 0); this.tone('triangle', hz(up), t + s * L / m.steps, 0.008, 0.02, 1.1 + Math.random(), 0.03 + Math.random() * 0.025, 2600); }
  }
};
root.Music = Music;
})(window);
