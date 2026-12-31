// The wind tunnel: ribbons of air bent round your own rocket, arrows for what the air does to it, and the same numbers the flight uses.
(() => {
'use strict';
const T = THREE, { PARTS, clamp } = Sim, TAU = Math.PI * 2, LOGV = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOGF = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
const soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, EARTH = Sim.BODIES[1];

// Everything the readouts need for one design at one speed, height and lean. Forces in kN.
function measure(secs, { M, alt, lean, on, plane }) {
  const W = Sim.aero(secs), com = Sim.comOf(secs), rho = Sim.airAt(EARTH, alt), v = M * Sim.soundAt(EARTH, alt), q = 0.0005 * rho * v * v, a = lean * Math.PI / 180, F = Sim.airOn(W, M, Math.abs(a), on, com), g = Sim.massOf(secs) * Sim.G0;
  const S = secs.reduce((n, s) => n + (s.wing || 0), 0), foil = S ? Sim.wingOn(S, a + 0.035, M, 1e5) : null, by = new Map(); for (const d of W.drags) by.set(d.name, (by.get(d.name) || 0) + F.hold(d)); if (foil) by.set('Wings', (by.get('Wings') || 0) + foil.back);
  const back = F.back + (foil ? foil.back : 0), all = [...by.values()].reduce((n, k) => n + k, 0) || 1, cp = foil && W.wing !== null ? W.wing : F.cp, side = foil ? foil.up : F.side, pull = Math.hypot(F.off[0], F.off[1]);
  return { W, com, cp, q, v, weight: g, back: back * q, side: side * q, pull: pull * q, lopsided: pull / Math.max(0.1, W.R * back) > 0.06, spare: (com - cp) / (2 * W.R), list: [...by].map(([name, k]) => ({ name, kn: k * q, part: k / all })).sort((x, y) => y.kn - x.kn), cd: back / W.A, plane: !!foil, stall: foil && Math.abs(a + 0.035) > 0.24, tear: foil ? q * Math.abs(Math.sin(a)) > 28 : q * Math.abs(Math.sin(a)) > 7 && W.L > 14 };
}
const curve = (secs, o) => Array.from({ length: 61 }, (_, i) => ({ M: i / 10, cd: measure(secs, { ...o, M: i / 10 }).cd }));

const ribbon = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { t: { value: 0 }, go: { value: 1 }, dim: { value: 1 }, px: { value: new T.Vector2(1, 1) } },
  vertexShader: LOGV + `attribute vec3 next; attribute float side,along,push,wake,seed; uniform float t,go; uniform vec2 px; varying float vA,vP,vS,vK;
    vec3 sway(vec3 p,float w,float a){ float k=a*.9-t*go*7.; p.x+=w*(sin(k+seed*9.)+.5*sin(k*2.3+seed*31.)); p.z+=w*(cos(k*1.13+seed*17.)+.5*sin(k*1.9+seed*5.)); return p; }
    void main(){ vA=along; vP=push; vS=seed; vK=side; vec4 a=projectionMatrix*modelViewMatrix*vec4(sway(position,wake,along),1.), b=projectionMatrix*modelViewMatrix*vec4(sway(next,wake,along+.35),1.);
      vec2 d=(b.xy/b.w-a.xy/a.w)*px; d=length(d)>1e-4?normalize(d):vec2(0.,1.); a.xy+=vec2(-d.y,d.x)*side*1.2/px*a.w*2.; gl_Position=a;\n#include <logdepthbuf_vertex>\n}`,
  fragmentShader: LOGF + `uniform float t,go,dim; varying float vA,vP,vS,vK; void main(){\n#include <logdepthbuf_fragment>\n float f=fract(vA*.045-t*go*.5+vS*7.31), a=.07+.93*pow(f,3.)*smoothstep(1.,.96,f); vec3 c=mix(vec3(.80,.88,.96),vP>0.?vec3(1.,.55,.20):vec3(.22,.56,1.),clamp(abs(vP),0.,1.)); gl_FragColor=vec4(c,a*dim*(1.-vK*vK*.6)); }` });
const veil = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: { value: 0.2 } },
  vertexShader: LOGV + 'varying float v,f; void main(){ v=uv.y; vec4 m=modelViewMatrix*vec4(position,1.); f=1.-abs(dot(normalize(normalMatrix*normal),normalize(m.xyz))); gl_Position=projectionMatrix*m;\n#include <logdepthbuf_vertex>\n}',
  fragmentShader: LOGF + 'uniform float k; varying float v,f; void main(){\n#include <logdepthbuf_fragment>\n gl_FragColor=vec4(.75,.88,1.,k*v*v*(.12+.88*f*f*f)); }' });

const wall = () => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { s: { value: 1 } }, vertexShader: LOGV + 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}',
  fragmentShader: LOGF + `uniform float s; varying vec3 p; float bar(float x,float w){ float d=abs(fract(x-.5)-.5),a=fwidth(x); return 1.-smoothstep(w,w+a*1.5,d); } void main(){\n#include <logdepthbuf_fragment>\n float y=p.y/s, ring=bar(y*5.,.012), rib=bar(atan(p.z,p.x)*24./6.28318,.012), lamp=bar(y*1.25+.5,.02), fade=exp(-y*y*.35); vec3 c=mix(vec3(.020,.026,.036),vec3(.055,.068,.088),fade); c+=vec3(.05,.06,.075)*max(ring,rib)*fade+vec3(.42,.52,.62)*lamp*fade*.22; gl_FragColor=vec4(c,1.); }` });
class Tunnel {
  constructor(view) { this.view = view; this.g = null; this.mat = ribbon(); this.veil = veil(); this.wall = wall(); this.time = 0; }
  // how wide the hull is at each height, as the air feels it
  hull(secs, W) {
    const cap = Sim.shellIn(secs), items = secs.filter(s => !s.mate).flatMap(s => s.items), top = W.mid + W.L / 2, y0 = secs[0].y0;
    const raw = y => { if (y > top || y < y0) return 0; if (cap && y > cap.y) return cap.r * Math.sqrt(clamp((cap.y + cap.h - y) / (cap.r * 1.9), 0, 1)); let r = 0; for (const i of items) if (Math.abs(y - i.y) <= i.h / 2 + 0.01) r = Math.max(r, PARTS[i.id].kind === 'nose' || i.id === 'cockpit' ? i.r * Math.sqrt(clamp((i.y + i.h / 2 - y) / i.h, 0, 1)) : i.r); return r; };
    return { raw, top, y0 };
  }
  build(secs, o) {
    this.clear(); const m = measure(secs, o), { W, com } = m, g = this.g = new T.Group(), { raw, top, y0 } = this.hull(secs, W), R = W.R, L = W.L, M = o.M, a = o.lean * Math.PI / 180, tan = Math.tan(a), mu = M > 1.02 ? Math.asin(1 / M) : 0, up = top + Math.max(L * 0.22, R * 4), low = y0 - Math.max(L * 0.45, R * 7), N = 72, step = (up - low) / N, end = raw(y0 + 0.05) || R;
    // smooth the outline: slow air feels the rocket coming and eases round it, fast air does not
    const wide = Array.from({ length: N + 1 }, (_, i) => { const y = up - i * step, s = M > 1 ? 0.25 * R : 0.8 * R; let n = 0, r = 0; for (let k = -4; k <= 4; k++) { const e = Math.exp(-k * k / 5); n += e; r += e * raw(y + k * s / 2); } return Math.max(r / n, y > y0 && y < top ? raw(y) * 1.03 : 0, y <= y0 ? end * 0.96 * Math.exp(-(y0 - y) / (7 * end)) : 0); });
    const pos = [], nxt = [], side = [], along = [], push = [], wake = [], seed = [], idx = []; let v = 0;
    [0.12, 0.45, 0.85, 1.3, 1.85, 2.6].forEach((k, ring) => { const n = [5, 8, 11, 13, 12, 11][ring]; for (let q = 0; q < n; q++) {
      const th = (q + ring * 0.5) / n * TAU + 0.01, X = Math.cos(th) * k * R, Z = Math.sin(th) * k * R, sd = Math.random(), pts = []; let len = 0;
      for (let i = 0; i <= N; i++) {
        const y = up - i * step, x0 = X + tan * (W.mid - y) * (1 - 0.25 * soft(0, 1, (up - y) / (up - low))), r0 = Math.hypot(x0, Z), hit = mu ? soft(0, 1, ((top - y) * Math.tan(mu) - r0) / (0.35 * R) + 0.5) : 1, r = wide[i] * hit, rr = Math.sqrt(r0 * r0 + r * r), f = rr / Math.max(r0, 1e-3);
        const slope = i && i < N ? (wide[i + 1] - wide[i - 1]) / (2 * step) * hit : 0, near = Math.exp(-(rr - r) / (0.7 * R)), lee = Math.abs(a) > 0.14 && x0 * a > 0 && y < top ? (Math.abs(a) - 0.14) * 1.6 * near * soft(top, y0, y) : 0;
        const behind = y < y0 ? clamp((y0 - y) / (5 * R), 0, 1) * Math.exp(-r0 / (1.1 * R)) * 0.34 * R : 0, rim = mu ? Math.exp(-((((top - y) * Math.tan(mu) - r0) / (0.4 * R)) ** 2)) * 0.8 : 0;
        const p = [x0 * f, y, Z * f]; if (i) len += Math.hypot(p[0] - pts[i - 1].p[0], step, p[2] - pts[i - 1].p[2]); pts.push({ p, len, push: clamp((slope * 1.8 * near + rim * near) * (0.55 + 0.45 * Math.min(M, 1.5)), -1, 1), wake: behind + lee * R });
      }
      pts.forEach((q, i) => { const e = pts[Math.min(N, i + 1)].p, h = i < N ? e : [2 * q.p[0] - pts[i - 1].p[0], 2 * q.p[1] - pts[i - 1].p[1], 2 * q.p[2] - pts[i - 1].p[2]]; for (const s of [-1, 1]) { pos.push(...q.p); nxt.push(...h); side.push(s); along.push(q.len / Math.max(1, R / 1.9)); push.push(q.push); wake.push(q.wake); seed.push(sd); } if (i < N) { idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } v += 2; });
    } });
    const geo = new T.BufferGeometry(); for (const [n, l, k] of [['position', pos, 3], ['next', nxt, 3], ['side', side, 1], ['along', along, 1], ['push', push, 1], ['wake', wake, 1], ['seed', seed, 1]]) geo.setAttribute(n, new T.Float32BufferAttribute(l, k)); geo.setIndex(idx);
    const lines = new T.Mesh(geo, this.mat); lines.frustumCulled = false; lines.renderOrder = 6; g.add(lines); this.mat.uniforms.go.value = clamp(0.35 + M * 0.75, 0.35, 3); this.mat.uniforms.dim.value = 0.25 + 0.75 * soft(0, 1, Math.sqrt(m.q / 20));
    if (mu) { const h = Math.min(L * 1.1, 6 * R / Math.tan(mu)), c = new T.Mesh(new T.ConeGeometry(h * Math.tan(mu), h, 72, 1, true).translate(0, -h / 2, 0), this.veil); c.position.y = top + 0.3; c.rotation.z = a; c.renderOrder = 5; this.veil.uniforms.k.value = clamp((M - 1) * 1.6, 0.15, 0.55) * this.mat.uniforms.dim.value; g.add(c); }
    { const r = Math.max(L * 3.2, 60), c = new T.Mesh(new T.CylinderGeometry(r, r, r * 9, 72, 1, true), this.wall); this.wall.uniforms.s.value = r; c.position.y = W.mid; c.frustumCulled = false; c.renderOrder = -5; g.add(c); }
    // arrows, longer for a harder push
    const size = f => L * clamp(0.3 * Math.sqrt(f / (m.weight * 0.3)), 0, 0.4), thick = Math.max(0.09, L * 0.006), arrow = (from, to, c) => { const d = new T.Vector3(...to).sub(new T.Vector3(...from)), l = d.length(); if (l < thick * 5) return; const mt = new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, toneMapped: false }), w = new T.Group(), hd = Math.min(l * 0.45, thick * 6), s = new T.Mesh(new T.CylinderGeometry(thick, thick, l - hd, 14).translate(0, (l - hd) / 2, 0), mt), t = new T.Mesh(new T.ConeGeometry(thick * 2.6, hd, 20).translate(0, l - hd / 2, 0), mt); w.add(s, t); w.position.set(...from); w.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); w.traverse(q => { q.renderOrder = 11; }); g.add(w); };
    { const l = size(m.back), k = top + thick * 5; arrow([-Math.sin(a) * l, k + Math.cos(a) * l, 0], [0, k, 0], '#ff7a3c'); }
    if (Math.abs(a) > 0.002) { const s = m.plane ? Math.sign(m.side) : Math.sign(a), l = size(Math.abs(m.side)); arrow([s * R, m.cp, 0], [s * (R + l), m.cp, 0], '#4f9dff'); }
    g.position.y = -com; if (o.plane) g.rotation.y = -Math.PI / 2; g.traverse(q => { q.userData.keep = true; }); this.view.ship.add(g); this.now = m; return m;
  }
  tick(dt) { if (!this.g) return; this.time = (this.time + dt) % 1000; const u = this.mat.uniforms; u.t.value = this.time; u.px.value.set(this.view.w, this.view.h); }
  clear() { if (!this.g) return; this.g.removeFromParent(); this.g.traverse(m => { m.geometry?.dispose(); if (m.material && m.material !== this.mat && m.material !== this.veil && m.material !== this.wall) m.material.dispose(); }); this.g = null; }
}
window.Tunnel = Object.assign(Tunnel, { measure, curve });
})();
