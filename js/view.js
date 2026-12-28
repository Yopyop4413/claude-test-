// 3D view: worlds, sky, terrain, ships, exhaust. Everything is drawn relative to the ship so floats stay precise.
(function () {
'use strict';
const { BODIES, HOME, PARTS, noise, height, rawHeight, groundAt, absPos, comOf, bottomOf, topOf, clamp } = Sim;
const T = THREE, V3 = T.Vector3;
const Xax = new V3(1, 0, 0), Zax = new V3(0, 0, 1), Qa = new T.Quaternion(), Qb = new T.Quaternion();
const mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

// ---------- Ground colour (sRGB, used raw) ----------
const PAL = {   // colour by height, as a share of each world's relief
  earth: [['#0a2342', -1], ['#0e3358', -0.12], ['#1d5f7d', -0.003], ['#cdbb91', 0], ['#7f8a55', 0.0012], ['#4c6a38', 0.02], ['#5d6b3c', 0.14], ['#9a8560', 0.3], ['#7d6a56', 0.5], ['#f4f6f8', 0.72]],
  moon: [['#5b5a58', -1], ['#7b7976', -0.25], ['#a09d98', 0.1], ['#bdbab4', 0.5], ['#d6d3cd', 1]],
  mars: [['#5f3423', -1], ['#8f4c2f', -0.3], ['#b5663c', 0], ['#c98256', 0.35], ['#dba67c', 1]],
  sun: [['#fff3cf', -1], ['#ffe2a0', 1]],
  mercury: [['#5a5049', -1], ['#85786c', -0.2], ['#a39486', 0.2], ['#c9bcab', 1]],
  venus: [['#7a4a22', -1], ['#a8682f', -0.2], ['#c98a45', 0.2], ['#e6bd7c', 1]],
  io: [['#7a3f1c', -1], ['#c79a2e', -0.35], ['#e3cd62', 0], ['#efe5a4', 0.4], ['#f7f3dc', 1]],
  europa: [['#8a5a3c', -1], ['#b79a80', -0.35], ['#d8d0c0', 0], ['#efece4', 1]],
  ganymede: [['#57504a', -1], ['#7f756a', -0.2], ['#a79c8d', 0.2], ['#d7d0c4', 1]],
  titan: [['#4a2c12', -1], ['#7c4f1f', -0.2], ['#a8712e', 0.2], ['#cf9a4c', 1]],
  jupiter: [['#8f5a3c', 0], ['#c9966c', 0.25], ['#efe0c6', 0.5], ['#d9b48c', 0.75], ['#f6eee0', 1]],
  saturn: [['#b9995f', 0], ['#d8bd84', 0.4], ['#efdcae', 0.75], ['#f7ecca', 1]]
};
for (const k in PAL) PAL[k] = PAL[k].map(([c, h]) => [hex(c), h]);
function ground(b, h, x, y, z) {
  const p = PAL[b.id]; let q = b.amp ? h / b.amp : 0;
  if (b.gas) {                         // cloud bands, stirred by noise, with one big storm on Jupiter
    const w = z + noise(x * 3, y * 3, z * 9, 3) * 0.045 + noise(x * 6, y * 6, z * 11, 4) * 0.012; q = 0.5 + 0.5 * Math.sin(w * (b.id === 'jupiter' ? 26 : 19)) * (0.75 + 0.25 * noise(1, 2, z * 7, 5));
    let c = p[0][0]; for (let i = 1; i < p.length; i++) if (q > p[i - 1][1]) c = mix3(p[i - 1][0], p[i][0], clamp((q - p[i - 1][1]) / (p[i][1] - p[i - 1][1]), 0, 1));
    if (b.id === 'jupiter') { const d = Math.hypot((x + 0.2) * 1.0, (z + 0.36) * 2.1) + (y > 0 ? 9 : 0); c = mix3(c, hex('#b8492e'), clamp((0.2 - d) * 9, 0, 0.85)); } return c;
  }
  const n = noise(x * 90, y * 90, z * 90, 5) * 0.06 + noise(x * 9, y * 9, z * 9, 6) * 0.1;
  if (!(b.sea && h < 0)) q += b.sea ? Math.max(0, n * Math.min(1, q * 8)) : n;
  let c = p[0][0]; for (let i = 1; i < p.length; i++) if (q > p[i - 1][1]) c = mix3(p[i - 1][0], p[i][0], clamp((q - p[i - 1][1]) / (p[i][1] - p[i - 1][1]), 0, 1));
  if (b.sea && h >= 0) { const dry = clamp((0.34 - Math.abs(Math.abs(z) - 0.38)) * 4, 0, 1) * clamp(noise(x * 3, y * 3, z * 3, 77) * 2 + 0.1, 0, 1); c = mix3(c, hex('#c9a873'), dry * clamp(q * 60, 0, 1)); }
  const ice = b.i === HOME || b.id === 'mars' ? clamp((Math.abs(z) - (b.sea ? 0.9 : 0.955) + n * 0.25) * 14, 0, 1) : 0; if (ice) c = mix3(c, [0.93, 0.95, 0.97], ice);
  const g = 1 + (b.sea && h < 0 ? 0 : noise(x * 90000, y * 90000, z * 90000, 8) * 0.07 + noise(x * 4000, y * 4000, z * 4000, 9) * 0.06); return [c[0] * g, c[1] * g, c[2] * g];
}

// ---------- Shared air shader: one function lights both the sky and the haze over land ----------
const AIR = `
uniform vec3 uC,uSky,uS; uniform float uH,uTop,uK;
vec4 air(vec3 d,float dist){
  if(uK<=0.) return vec4(0.);
  float b=dot(uC,d),q=b*b-dot(uC,uC)+uTop*uTop; if(q<0.) return vec4(0.);
  q=sqrt(q); float a=max(0.,-b-q),e=min(dist,-b+q); if(e<=a) return vec4(0.);
  float s=(e-a)/12.,tau=0.,lit=0.,low=0.;
  for(int i=0;i<12;i++){ vec3 p=uC+d*(a+s*(float(i)+.5)); float l=length(p),w=exp(-max(l-1.,0.)/uH)*s,m=dot(p/l,uS);
    tau+=w; lit+=w*smoothstep(-.16,.22,m); low+=w*smoothstep(.34,.0,m); }
  lit/=max(tau,1e-9); low/=max(tau,1e-9); tau*=uK/uH;
  vec3 pale=mix(uSky,vec3(1.,.93,.86),.62); vec3 c=mix(uSky*.92,pale,1.-exp(-tau*.32));
  c=mix(c,vec3(1.,.55,.38),low*.55*(1.-exp(-tau*.5)))+vec3(1.,.8,.6)*pow(max(dot(d,uS),0.),60.)*.35;
  return vec4(c*(.04+.96*lit),(1.-exp(-tau))*(.15+.85*lit)); }`;
const airU = () => ({ uC: { value: new V3() }, uSky: { value: new V3() }, uS: { value: new V3() }, uH: { value: 1 }, uTop: { value: 1 }, uK: { value: 0 } });
const LOGV = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOGF = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
function landMat() {
  return new T.ShaderMaterial({
    uniforms: { ...airU(), uR: { value: 1 }, uGlow: { value: 0 }, uCl: { value: 0 }, uT: { value: 0 } }, vertexColors: true,
    vertexShader: LOGV + `varying vec3 vP,vN,vC; void main(){ vC=color; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: LOGF + AIR + `uniform float uR,uGlow,uCl,uT; varying vec3 vP,vN,vC;
      float hs(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      float ns(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fb(vec3 p){ float a=.5,s=0.; for(int i=0;i<7;i++){ s+=a*ns(p); p=p*2.07+11.3; a*=.52; } return s; }
      void main(){\n#include <logdepthbuf_fragment>
      vec3 n=normalize(vN); float D=length(vP); vec3 d=vP/D; float l=max(dot(n,uS),0.);
      vec3 c=vC*(l*vec3(1.05,1.,.94)+mix(vec3(.05,.05,.09),uSky*.38,step(.001,uK)*smoothstep(-.1,.3,dot(normalize(uC+d*D/uR),uS))));
      float sea=step(vC.r*1.9,vC.b)*step(.001,uK)*step(vC.r,.2); c+=sea*pow(max(dot(reflect(d,n),uS),0.),40.)*vec3(1.,.9,.75)*.5;
      if(uCl>0.){ vec3 q=normalize(uC+d*D/uR)+40.; vec3 w=q*vec3(5.,5.,9.); w+=2.2*fb(w*.6+uT); float k=smoothstep(.46,.63,fb(w*1.7)); c=mix(c,vec3(.97,.98,1.)*(.06+.98*pow(l,.8)),k*uCl*.94); }
      vec4 a=air(d,D/uR); c=mix(c,a.rgb,a.a); gl_FragColor=vec4(mix(c,vC,uGlow),1.); }`
  });
}

// ---------- Nested terrain grids around the ship ----------
const N = 40;
class Land {
  constructor(scene) {
    this.scene = scene; this.mat = landMat(); this.lv = [];
    for (let i = 0; i < 18; i++) {
      const g = new T.BufferGeometry(), n = (N + 1) ** 2;
      for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
      g.setIndex(new T.BufferAttribute(new Uint16Array(N * N * 6), 1).setUsage(T.DynamicDrawUsage));
      const m = new T.Mesh(g, this.mat); m.frustumCulled = false; m.visible = false; scene.add(m); this.lv.push({ m, key: '', hole: '' });
    }
  }
  fill(L, b, c, su, sz) {
    const W = N + 3, R = b.R, h = this.tmp || (this.tmp = new Float64Array(W * W * 3)), H = this.th || (this.th = new Float64Array(W * W));
    const th0 = su / R, ox = Math.cos(th0) * R, oy = Math.sin(th0) * R, oz = 0;
    for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++, k++) {
      const a = (su + (i - 1 - N / 2) * c) / R, z = (sz + (j - 1 - N / 2) * c) / R, q = Math.cos(z);
      const x = q * Math.cos(a), y = q * Math.sin(a), w = Math.sin(z), e = height(b, x, y, w); H[k] = e;
      h[k * 3] = x * (R + e) - ox; h[k * 3 + 1] = y * (R + e) - oy; h[k * 3 + 2] = w * (R + e) - oz;
    }
    const P = L.m.geometry.attributes.position.array, M = L.m.geometry.attributes.normal.array, C = L.m.geometry.attributes.color.array;
    for (let j = 0, o = 0; j <= N; j++) for (let i = 0; i <= N; i++, o += 3) {
      const k = (j + 1) * W + i + 1, k3 = k * 3, l = k3 - 3, r = k3 + 3, u = (k - W) * 3, d = (k + W) * 3;
      const ax = h[r] - h[l], ay = h[r + 1] - h[l + 1], az = h[r + 2] - h[l + 2], bx = h[d] - h[u], by = h[d + 1] - h[u + 1], bz = h[d + 2] - h[u + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const X = h[k3] + ox, Y = h[k3 + 1] + oy, Z = h[k3 + 2];
      const s = (nx * X + ny * Y + nz * Z < 0 ? -1 : 1) / Math.hypot(nx, ny, nz), rr = Math.hypot(X, Y, Z);
      P[o] = h[k3]; P[o + 1] = h[k3 + 1]; P[o + 2] = h[k3 + 2]; M[o] = nx * s; M[o + 1] = ny * s; M[o + 2] = nz * s;
      let e = H[k]; if (b.sea && e <= 0) e = rawHeight(b, X / rr, Y / rr, Z / rr);
      const q = ground(b, e, X / rr, Y / rr, Z / rr); C[o] = q[0]; C[o + 1] = q[1]; C[o + 2] = q[2];
    }
    for (const k of ['position', 'normal', 'color']) L.m.geometry.attributes[k].needsUpdate = true;
    L.ox = ox; L.oy = oy; L.c = c; L.su = su; L.sz = sz; L.b = b.i;
  }
  index(L, F) {
    const ix = L.m.geometry.index, A = ix.array; let k = 0, a0 = 9e9, a1 = -9e9, z0 = 9e9, z1 = -9e9;
    if (F) { const h = N / 2 * F.c; a0 = (F.su - h - L.su) / L.c + N / 2 + 1; a1 = (F.su + h - L.su) / L.c + N / 2 - 1; z0 = (F.sz - h - L.sz) / L.c + N / 2 + 1; z1 = (F.sz + h - L.sz) / L.c + N / 2 - 1; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (F && i >= a0 && i + 1 <= a1 && j >= z0 && j + 1 <= z1) continue;
      const p = j * (N + 1) + i, q = p + N + 1; A[k++] = p; A[k++] = p + 1; A[k++] = q; A[k++] = p + 1; A[k++] = q + 1; A[k++] = q;
    }
    ix.needsUpdate = true; L.m.geometry.setDrawRange(0, k);
  }
  update(f, on) {
    const b = f.b, alt = Math.max(0, f.agl); if (!on || !b.amp) { for (const L of this.lv) L.m.visible = false; return; }
    const base = 5; let lo = Math.max(0, Math.floor(Math.log2(Math.max(alt, f.speed * 2.5) / 40 / base))), budget = this.b === b.i ? 2 : 99, prev = null; this.b = b.i;
    const s = f.up * b.R;
    for (let i = this.lv.length - 1; i >= 0; i--) {     // coarse first, so the horizon is never missing
      const L = this.lv[i], c = base * 2 ** i; L.on = i >= lo && c * N / 2 < b.R * 1.15; if (!L.on) { L.m.visible = false; continue; }
      const su = Math.round(s / (2 * c)) * 2 * c, key = b.i + ':' + su;
      if (L.key !== key && budget-- > 0) { this.fill(L, b, c, su, 0); L.key = key; L.hole = ''; }
      L.m.visible = L.key !== '' && L.b === b.i;
    }
    for (const L of this.lv) { if (!L.on || !L.m.visible) continue; const h = prev ? prev.key + prev.c : '-'; if (L.hole !== h) { this.index(L, prev); L.hole = h; } prev = L; L.m.position.set(L.ox - f.x, L.oy - f.y, 0); }
  }
}

// ---------- Ship parts ----------
const M = {}; const std = (c, r = 0.55, m = 0.05, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
Object.assign(M, { red: std('#d3273e', 0.42), white: std('#f6f4ee', 0.5), blue: std('#2a56c6', 0.45), ink: std('#27304f', 0.6), metal: std('#aeb6c6', 0.35, 0.45), dark: std('#4a4f63', 0.5, 0.4), glass: std('#17304a', 0.12, 0.3), ply: std('#cf9f66', 0.8), char: std('#5b4038', 0.95), canopy: std('#d3273e', 0.8, 0, { side: T.DoubleSide }), canopy2: std('#f6f4ee', 0.8, 0, { side: T.DoubleSide }) });
const cyl = (r1, r2, h, m, y = 0, s = 28, open) => { const q = new T.Mesh(new T.CylinderGeometry(r1, r2, h, s, 1, !!open), m); q.position.y = y; return q; };
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const q = new T.Mesh(new T.BoxGeometry(w, h, d), m); q.position.set(x, y, z); return q; };
const lathe = (pts, m, s = 28) => (pts[0][1] > pts[pts.length - 1][1] && (pts = [...pts].reverse()), 0) || new T.Mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), s), m);
function bell(g, r, h, y, s = 1) { const q = lathe([[r * 0.34, h / 2], [r * 0.3, h * 0.25], [r * 0.55, -h * 0.05], [r * 0.8, -h * 0.3], [r * 0.9, -h / 2]], M.bell || (M.bell = std('#6a6f86', 0.35, 0.55, { side: T.DoubleSide }))); q.position.y = y; q.scale.setScalar(s); g.add(q); return q; }
// The striped band is the ship's livery: airmail red, white and blue chevrons.
function band(r, y, h = 0.34) {
  if (!M.air) { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#f6f4ee'; x.fillRect(0, 0, 128, 32); [['#d3273e', 0], ['#2a56c6', 64], ['#d3273e', 128]].forEach(([k, o]) => { x.fillStyle = k; x.beginPath(); x.moveTo(o, 32); x.lineTo(o + 30, 32); x.lineTo(o + 46, 0); x.lineTo(o + 16, 0); x.fill(); x.beginPath(); x.moveTo(o - 128, 32); x.lineTo(o - 98, 32); x.lineTo(o - 82, 0); x.lineTo(o - 112, 0); x.fill(); }); const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.x = 5; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; M.air = std('#ffffff', 0.5, 0, { map: t }); }
  return cyl(r * 1.012, r * 1.012, h, M.air, y, 28, true);
}
const REF = { chute: [0.7, 0.55], cone: [1.6, 1], pod: [1.9, 1], probe: [0.6, 1], cargo: [1.5, 1], shield: [0.3, 1.05], ring: [0.3, 1], wren: [0.9, 0.7], finch: [1.6, 0.95], kettle: [6, 0.6] };
function partMesh(id) {
  const p = PARTS[id], q = REF[id]; if (!q) return rawPart(id, p);
  const o = new T.Group(), g = rawPart(id, { ...p, h: q[0], r: q[1] }); g.scale.set(p.r / q[1], p.h / q[0], p.r / q[1]); o.add(g); return o;
}
function cluster(g, n, ring, r, h, y, mid) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, q = bell(g, r, h, y); q.position.x = Math.cos(a) * ring; q.position.z = Math.sin(a) * ring; } if (mid) bell(g, r, h, y); }
function rawPart(id, p) {
  const g = new T.Group(), { h, r } = p, H = h / 2;
  const add = (...m) => { m.forEach(q => g.add(q)); };
  switch (id) {
    case 'chute': add(lathe([[0, H], [r * 0.5, H * 0.75], [r * 0.85, 0], [r, -H]], M.red), cyl(r * 1.06, r * 1.06, 0.12, M.white, -H + 0.06)); break;
    case 'cone': add(lathe([[0, H], [r * 0.25, H * 0.8], [r * 0.62, H * 0.2], [r * 0.9, -H * 0.5], [r, -H]], M.red)); break;
    case 'pod': {
      add(lathe([[0.5, H], [0.58, H * 0.9], [r * 0.97, -H * 0.62], [r, -H * 0.8], [r, -H]], M.white), band(r * 0.995, -H + 0.2, 0.3));
      for (const s of [0, 1, 2, 3]) { const a = s * Math.PI / 2 + 0.0, w = new T.Mesh(new T.SphereGeometry(0.24, 18, 12), M.glass), k = new T.Mesh(new T.TorusGeometry(0.25, 0.05, 8, 24), M.red); w.scale.z = 0.35; for (const q of [w, k]) { q.position.set(Math.sin(a) * 0.78, 0.12, Math.cos(a) * 0.78); q.rotation.set(-0.27, 0, 0); q.rotation.order = 'YXZ'; q.rotation.y = a; add(q); } } break;
    }
    case 'probe': add(cyl(r, r, h * 0.8, M.ink), cyl(r * 0.8, r, 0.08, M.metal, H - 0.04), cyl(r, r, 0.08, M.metal, -H + 0.04)); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const q = box(0.42, 0.26, 0.06, M.blue, Math.sin(a) * r, 0, Math.cos(a) * r); q.rotation.y = a; add(q); } { const m = cyl(0.03, 0.03, 0.8, M.metal, H + 0.3); m.position.x = 0.5; add(m); } break;
    case 'cargo': add(cyl(r * 0.98, r * 0.98, h, M.ply), cyl(r * 1.01, r * 1.01, 0.12, M.metal, H - 0.06), cyl(r * 1.01, r * 1.01, 0.12, M.metal, -H + 0.06)); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const s = box(0.14, h, 0.05, M.red, Math.sin(a) * r, 0, Math.cos(a) * r); s.rotation.y = a; const l = box(0.62, 0.42, 0.05, M.white, Math.sin(a + 0.75) * r, 0.1, Math.cos(a + 0.75) * r); l.rotation.y = a + 0.75; add(s, l); } break;
    case 'shield': add(cyl(r, r * 0.86, h, M.char)); break;
    case 'ring': add(cyl(r, r, h, M.dark), cyl(r * 1.03, r * 1.03, 0.09, M.blue)); break;
    case 'fairing': break;
    case 'wren': add(cyl(r * 1.3, r * 0.8, h * 0.4, M.dark, h * 0.3)); bell(g, r, h * 0.7, -h * 0.15); break;
    case 'finch': add(cyl(r * 0.98, r * 0.6, h * 0.3, M.dark, h * 0.35)); bell(g, r, h * 0.8, -h * 0.1); break;
    case 'heron': add(cyl(r, r, h * 0.45, M.ink, h * 0.27)); cluster(g, 8, r * 0.7, 0.5, h * 0.5, -h * 0.22, true); break;
    case 'osprey': add(cyl(r, r * 0.9, h * 0.25, M.dark, h * 0.37)); cluster(g, 6, r * 0.62, 1.25, h * 0.7, -h * 0.12); break;
    case 'gannet': add(cyl(r, r, h * 0.5, M.ink, h * 0.25)); cluster(g, 18, r * 0.86, 0.66, h * 0.46, -h * 0.25); cluster(g, 9, r * 0.45, 0.66, h * 0.46, -h * 0.25, true); break;
    case 'kettle': add(cyl(r, r, h * 0.76, M.white, 0.1), lathe([[0, H], [r * 0.5, H * 0.92], [r, H * 0.72]], M.red), cyl(r * 1.02, r * 1.02, 0.5, M.red, -h * 0.2)); bell(g, r, h * 0.14, -h * 0.43); break;
    case 'port': add(cyl(r * 0.62, r, h * 0.55, M.white, -h * 0.22, 32), cyl(r * 0.6, r * 0.6, h * 0.45, M.metal, h * 0.26, 32, true), cyl(r * 0.66, r * 0.66, 0.08, M.blue, H - 0.04, 32), box(r * 0.8, 0.05, 0.16, M.dark, 0, H * 0.7, 0)); for (let i = 0; i < 3; i++) { const a = i * 2.094, q = box(0.16, 0.26, 0.05, M.red, Math.sin(a) * r * 0.52, H + 0.02, Math.cos(a) * r * 0.52); q.rotation.y = a; add(q); } break;
    case 'coach': add(cyl(r, r, h * 0.8, M.white, -h * 0.1, 48), cyl(r * 0.72, r, h * 0.1, M.white, H - h * 0.05, 48), band(r, -H + 0.5, 0.5), cyl(r * 1.004, r * 1.004, 0.16, M.blue, h * 0.12, 48, true)); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, w = cyl(0.27, 0.27, 0.1, M.glass, h * 0.02, 20), k = cyl(0.34, 0.34, 0.06, M.red, h * 0.02, 20); for (const q of [k, w]) { q.position.x = Math.sin(a) * r; q.position.z = Math.cos(a) * r; q.rotation.set(Math.PI / 2, 0, 0); q.rotation.order = 'YXZ'; q.rotation.y = a; add(q); } } break;
    case 'lab': add(cyl(r, r, h, M.white, 0, 48), cyl(r * 1.004, r * 1.004, h * 0.34, M.blue, 0, 48, true)); for (const k of [-1, 1]) { const w = box(3.6, 0.06, 1.5, M.ink, k * (r + 2.1), 0, 0), q = box(3.7, 0.03, 0.08, M.metal, k * (r + 2.1), 0.05, 0); add(w, q); } for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, w = box(0.5, 0.5, 0.05, M.glass, Math.sin(a) * r, 0, Math.cos(a) * r); w.rotation.y = a; add(w); } break;
    case 'puffer': add(cyl(r, r, h, M.dark, 0, 48)); for (let i = 0; i < 10; i++) { const a = i * 0.6283, q = new T.Mesh(new T.SphereGeometry(h * 0.42, 16, 12), M.red); q.position.set(Math.sin(a) * r * 0.9, 0, Math.cos(a) * r * 0.9); add(q); } break;
    case 'mast': truss(add, r, h, M.metal); break;
    case 'swift': add(cyl(r, r * 0.8, h * 0.34, M.dark, h * 0.33), cyl(r * 0.3, r * 0.3, h * 0.3, M.metal, h * 0.1)); bell(g, r * 0.8, h * 0.62, -h * 0.19); break;
    case 'auk': add(cyl(r, r * 0.55, h * 0.24, M.dark, h * 0.38), cyl(r * 0.4, r * 0.4, h * 0.2, M.red, h * 0.2)); bell(g, r * 1.02, h * 0.74, -h * 0.13); break;
    case 'petrel': add(cyl(r, r, h * 0.08, M.metal, H - h * 0.04, 40), cyl(r * 0.52, r * 0.52, h * 0.5, M.ink, h * 0.17, 32), cyl(r * 0.56, r * 0.56, 0.16, M.air ? M.air : M.blue, h * 0.3, 32, true)); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, q = box(0.1, h * 0.5, 0.1, M.metal, Math.sin(a) * r * 0.75, h * 0.17, Math.cos(a) * r * 0.75); add(q); } bell(g, r * 0.62, h * 0.38, -h * 0.3); break;
    default: { // tanks, and parts from the workshop
      const paint = p.colour ? tint(p.colour) : M.white;
      if (p.look === 'nose') { const q = []; for (let i = 0; i <= 14; i++) { const u = i / 14; q.push([r * Math.pow(Math.sin(u * Math.PI / 2), 0.8), H - u * h]); } add(lathe(q, paint, 40)); break; }
      if (p.look === 'frame') { truss(add, r, h, paint); break; }
      if (p.look === 'engine') {
        const n = p.n; add(cyl(r, r * 0.92, h * 0.3, paint, h * 0.35, 40)); if (n === 1) bell(g, r * 0.95, h * 0.72, -h * 0.14);
        else { const rings = n <= 7 ? [[n > 4 ? n - 1 : n, n > 4]] : n <= 19 ? [[Math.round((n - 1) * 0.67), false], [n - 1 - Math.round((n - 1) * 0.67), true]] : [[Math.round((n - 1) * 0.6), false], [Math.round((n - 1) * 0.3), false], [n - 1 - Math.round((n - 1) * 0.6) - Math.round((n - 1) * 0.3), true]]; const b = r * Math.min(0.46, 0.95 / Math.sqrt(n)); rings.forEach(([k, mid], i) => cluster(g, k, (r - b * 0.9) * (1 - i / rings.length * 0.95), b, h * 0.68, -h * 0.16, mid)); } break;
      }
      add(cyl(r, r, h, paint, 0, 48)); const seam = Math.max(1, Math.round(h / 3.2));
      for (let i = 0; i <= seam; i++) add(cyl(r * 1.004, r * 1.004, 0.06, M.metal, -H + h * i / seam, 48, true));
      const duct = box(0.34, h, 0.22, M.metal, 0, 0, r); add(duct);
      if (h > 8) { add(cyl(r * 1.003, r * 1.003, h * 0.05, M.ink, -H + h * 0.46, 48, true), band(r, H - r * 0.9, r * 0.42)); }
    }
  }
  return g;
}
const tints = {}; const tint = c => tints[c] || (tints[c] = std(c, 0.5));
function truss(add, r, h, m) { const w = r * 0.68, n = Math.max(1, Math.round(h / (r * 1.6))), s = h / n; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(box(0.12, h, 0.12, m, x * w, 0, z * w)); for (let i = 0; i <= n; i++) for (const k of [-1, 1]) add(box(w * 2, 0.09, 0.09, m, 0, -h / 2 + i * s, k * w), box(0.09, 0.09, w * 2, m, k * w, -h / 2 + i * s, 0)); for (let i = 0; i < n; i++) for (const k of [-1, 1]) { const l = Math.hypot(w * 2, s), a = Math.atan2(w * 2, s), d = box(0.07, l, 0.07, m, 0, -h / 2 + (i + 0.5) * s, k * w), e = box(0.07, l, 0.07, m, k * w, -h / 2 + (i + 0.5) * s, 0); d.rotation.z = a * k; e.rotation.x = a * k; add(d, e); } }
function courier() {                    // a post courier: round helmet, red satchel
  const g = new T.Group(), s = M.white, limb = (x, y, r, l, m) => { const j = new T.Group(); j.position.set(x, y, 0); j.add(cyl(r, r * 0.85, l, m, -l / 2, 14)); const e = new T.Mesh(new T.SphereGeometry(r * 1.25, 14, 10), M.ink); e.position.set(0, -l, 0.03); j.add(e); g.add(j); return j; };
  const body = cyl(0.27, 0.24, 0.6, s, 1.12, 20), head = new T.Mesh(new T.SphereGeometry(0.27, 24, 18), s), visor = new T.Mesh(new T.SphereGeometry(0.25, 24, 18), M.glass); head.position.y = 1.62; visor.position.set(0, 1.62, 0.075); visor.scale.set(0.88, 0.76, 0.95);
  g.add(body, head, visor, band(0.262, 1.3, 0.12), box(0.42, 0.52, 0.2, M.ink, 0, 1.18, -0.3)); const bag = box(0.16, 0.3, 0.36, M.red, 0.34, 0.86, 0.02), flap = box(0.17, 0.12, 0.38, M.white, 0.342, 0.97, 0.02), strap = box(0.05, 0.86, 0.02, M.red, 0, 1.12, 0.268); strap.rotation.z = 0.75; g.add(bag, flap, strap);
  g.userData.limb = [limb(-0.13, 0.82, 0.12, 0.72, s), limb(0.13, 0.82, 0.12, 0.72, s), limb(-0.33, 1.36, 0.09, 0.58, s), limb(0.33, 1.36, 0.09, 0.58, s)]; g.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return g;
}
function flagMesh() { const g = new T.Group(); g.add(cyl(0.03, 0.03, 2.6, M.metal, 1.3, 8)); const q = box(1.1, 0.66, 0.02, M.white, 0.57, 2.2, 0), e = new T.Shape(); e.moveTo(-0.46, 0.22); e.lineTo(0, -0.08); e.lineTo(0.46, 0.22); e.lineTo(0.46, 0.15); e.lineTo(0, -0.16); e.lineTo(-0.46, 0.15); const m = new T.Mesh(new T.ShapeGeometry(e), std('#d3273e', 0.7, 0, { side: T.DoubleSide })); m.position.set(0.57, 2.2, 0.015); const n = m.clone(); n.position.z = -0.015; g.add(q, m, n, box(1.1, 0.03, 0.03, M.metal, 0.57, 2.54, 0)); g.traverse(k => { if (k.isMesh) k.castShadow = true; }); return g; }
function sideMesh(slot, r) {
  const g = new T.Group();
  if (slot === 'packs') { const q = box(0.5, 1.5, 0.75, M.red, r + 0.14, 0, 0), c = box(0.52, 0.16, 0.77, M.white, r + 0.14, 0.45, 0); g.add(q, c); }
  if (slot === 'fins') { const s = new T.Shape(); s.moveTo(0, 0.9); s.lineTo(1.1, -0.35); s.lineTo(1.1, -1.15); s.lineTo(0, -0.8); const q = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false }), M.ink); q.scale.setScalar(2.4); q.position.set(r - 0.1, 0, -0.1); g.add(q); }
  if (slot === 'legs') { const a = cyl(0.07, 0.07, 2.2, M.metal), b = cyl(0.05, 0.05, 1.5, M.dark), f = cyl(0.36, 0.42, 0.1, M.ink); a.name = 'leg'; a.position.set(r + 0.55, -0.4, 0); a.rotation.z = 0.5; b.position.set(r + 0.5, -0.95, 0); b.rotation.z = 1.15; f.position.set(r + 1.08, -1.36, 0); g.add(a, b, f); g.children.forEach(m => m.position.x -= r); g.scale.setScalar(1.7); const o = new T.Group(); g.position.x = r - 0.15; o.add(g); return o; }
  if (slot === 'kettles') { const e = PARTS.kettle.r, k = partMesh('kettle'); k.position.x = r + e + 0.3; g.add(k, box(0.7, 0.6, 0.4, M.dark, r + 0.15, 8), box(0.7, 0.6, 0.4, M.dark, r + 0.15, -9)); }
  return g;
}
// secs → group whose y axis is the design's own height scale
function shipMesh(secs, o = {}) {
  const G = new T.Group(), all = [];
  secs.forEach((s, si) => s.items.forEach(i => all.push({ ...i, s, si }))); all.sort((a, b) => a.y - b.y);
  all.forEach((it, k) => {
    const g = partMesh(it.id); g.position.y = it.y; g.userData.idx = it.idx; G.add(g); if (it.flip) g.rotation.z = Math.PI;
    const up = all[k + 1];
    if (up && !it.flip && !up.flip) { const a = it.r, b = ['pod', 'chute', 'port', 'coach', 'mast'].includes(it.id) || PARTS[it.id].look === 'nose' || PARTS[it.id].look === 'frame' ? a : up.r; if (PARTS[it.id].kind !== 'engine' && Math.abs(a - b) > 0.3 && b < a) { const t = (a - b) * 1.7; g.add(cyl(b * 1.01, a, t, M.white, it.h / 2 + t / 2, 48)); } if (b > a + 0.3 && b - a < 1.2) g.add(cyl(b, a, it.h * 0.5, M.white, it.h * 0.25)); }
    if (PARTS[it.id].kind === 'engine' && k > 0 && !it.flip) { const dn = all[k - 1]; const top = up ? Math.min(up.r, 1.85 > it.r ? 1.85 : it.r) : it.r; g.add(cyl(Math.max(top, it.r), Math.max(dn.r, it.r), it.h * 1.02, M.ink, 0, 48, true)); }   // interstage
    const lift = { fins: -it.h / 2 + 2.6, legs: 0, packs: it.h * 0.1, kettles: it.s.ky - it.y };
    for (const slot of ['fins', 'legs', 'packs', 'kettles']) {
      const n = it.side[slot]; if (!n || (slot === 'kettles' && it.s.kgone)) continue;
      for (let q = 0; q < n; q++) { const m = sideMesh(slot, it.r); m.position.y = slot === 'legs' ? it.flip ? -it.h / 2 + 1.5 : Math.min(0, it.s.y0 - it.y + 1.5) : lift[slot]; m.rotation.y = q / n * Math.PI * 2 + (slot === 'kettles' ? 0 : slot === 'legs' ? Math.PI / 4 : n === 4 && it.side.kettles ? Math.PI / 4 : 0); g.add(m); }
    }
  });
  G.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
  return G;
}

// ---------- Exhaust + smoke ----------
const flameMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { w: { value: 1 }, t: { value: 0 }, p: { value: 1 }, k: { value: new T.Color('#ffb36b') } },
  vertexShader: LOGV + 'uniform float w;varying vec2 u;varying float f; void main(){u=uv; vec3 q=position; q.xz*=1.+(w-1.)*sqrt(-q.y); vec4 m=modelViewMatrix*vec4(q,1.); f=abs(dot(normalize(normalMatrix*normal),normalize(m.xyz))); gl_Position=projectionMatrix*m;\n#include <logdepthbuf_vertex>\n}',
  fragmentShader: LOGF + 'uniform float t,p;uniform vec3 k;varying vec2 u;varying float f; void main(){\n#include <logdepthbuf_fragment>\n float y=1.-u.y; float a=pow(1.-y,1.6)*pow(f,1.3)*(.85+.15*sin(y*38.-t*50.)); vec3 c=mix(vec3(1.,.97,.88),k,smoothstep(0.,.55,y)); gl_FragColor=vec4(c*a*1.5*p,1.);}' });
class Smoke {
  constructor(scene, n = 1600) {
    this.n = n; this.i = 0; this.pos = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.d = new Float32Array(n * 4); // size, alpha, life, shade
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('d', new T.BufferAttribute(this.d, 4));
    this.m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 }, l: { value: 1 } },
      vertexShader: LOGV + 'attribute vec4 d;uniform float h;varying vec2 q; void main(){q=d.yw; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=d.y>0.?min(700.,d.x*h/-m.z):0.;\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: LOGF + 'uniform float l;varying vec2 q; void main(){\n#include <logdepthbuf_fragment>\n vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.)discard; vec3 c=q.y>1.?mix(vec3(1.,.35,.12),vec3(1.,.9,.6),q.y-1.):vec3(q.y)*l*(1.05-.25*p.y*.5); gl_FragColor=vec4(c,q.x*(1.-r)*(1.-r*.4)); }' }));
    this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, size, a, shade) { const i = this.i = (this.i + 1) % this.n; this.pos.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.d.set([size, a, 1, shade], i * 4); }
  step(dt, dx, dy) {
    for (let i = 0; i < this.n; i++) { const a = i * 4; if (this.d[a + 1] <= 0) continue; const j = i * 3, f = Math.exp(-1.3 * dt);
      this.v[j] *= f; this.v[j + 1] *= f; this.v[j + 2] *= f; this.pos[j] += this.v[j] * dt - dx; this.pos[j + 1] += this.v[j + 1] * dt - dy; this.pos[j + 2] += this.v[j + 2] * dt; this.d[a] += this.d[a] * 0.55 * dt; this.d[a + 1] -= dt * 0.12; if (this.d[a + 3] > 1) this.d[a + 3] = Math.max(0.5, this.d[a + 3] - dt * 1.2); }
    this.g.attributes.position.needsUpdate = this.g.attributes.d.needsUpdate = true;
  }
  clear() { this.d.fill(0); }
}

class View {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    r.setClearColor(0x07070f); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.info.autoReset = true;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(50, 1, 0.3, 4e12);
    this.yaw = 0.35; this.pitch = 0.1; this.dist = 34; this.sd = 34; this.scale = 1; this.slow = 0;
    this.sun = new T.DirectionalLight(0xfff1dc, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.12;
    const c = this.sun.shadow.camera; c.left = c.bottom = -85; c.right = c.top = 85; c.near = 1; c.far = 700;
    this.hemi = new T.HemisphereLight(0xffffff, 0x886666, 1); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.stars(); this.sky(); this.globes(); this.land = new Land(this.scene); this.padSite(); this.scatter();
    this.ship = new T.Group(); this.scene.add(this.ship); this.smoke = new Smoke(this.scene); this.debris = []; this.time = 0; this.S = new V3();
    this.near = new Map(); this.man = courier(); this.man.visible = false; this.scene.add(this.man); this.flags = []; this.poles = []; this.flames = []; this.glow = new T.PointLight(0xffa050, 0, 260); this.scene.add(this.glow);
    this.canopy = this.makeCanopy(); this.scene.add(this.canopy);
  }
  stars() {
    const n = 1800, p = new Float32Array(n * 3), c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const z = Math.random() * 2 - 1, a = Math.random() * 6.283, q = Math.sqrt(1 - z * z), k = 0.35 + 0.65 * Math.random() ** 3, t = Math.random(); p.set([q * Math.cos(a) * 1e3, q * Math.sin(a) * 1e3, z * 1e3], i * 3); c.set([k, k * (0.86 + 0.1 * t), k * (0.8 + 0.2 * t)], i * 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3));
    this.star = new T.Points(g, new T.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, depthTest: false, depthWrite: false })); this.star.renderOrder = -10; this.star.frustumCulled = false; this.scene.add(this.star);
    const s = document.createElement('canvas'); s.width = s.height = 256; const x = s.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); [[0, 'rgba(255,255,250,1)'], [0.09, 'rgba(255,250,232,1)'], [0.13, 'rgba(255,226,170,.5)'], [0.4, 'rgba(255,200,130,.12)'], [1, 'rgba(255,190,120,0)']].forEach(q => gr.addColorStop(...q)); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    this.disc = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(s), blending: T.AdditiveBlending, depthWrite: false })); this.disc.renderOrder = 1; this.disc.frustumCulled = false; this.scene.add(this.disc);
  }
  sky() {
    this.dome = new T.Mesh(new T.SphereGeometry(100, 24, 16), new T.ShaderMaterial({ side: T.BackSide, blending: T.CustomBlending, depthTest: false, depthWrite: false, uniforms: airU(),   // not flagged transparent, so it paints before the ship and land
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }',
      fragmentShader: AIR + 'varying vec3 d; void main(){ gl_FragColor=air(normalize(d),1e9); }' }));
    this.dome.renderOrder = -5; this.dome.frustumCulled = false; this.scene.add(this.dome);
  }
  globes() {
    this.globe = BODIES.map(b => {
      const g = new T.SphereGeometry(1, b.i === HOME ? 200 : b.gas ? 160 : b.i > 3 ? 100 : 128, b.i === HOME ? 128 : b.gas ? 110 : b.i > 3 ? 66 : 84), p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = rawHeight(b, x, y, z), k = 1 + Math.max(b.sea ? 0 : -9e9, h) / b.R; c.set(ground(b, h, x, y, z), i * 3); p.setXYZ(i, x * k, y * k, z * k); }
      g.setAttribute('color', new T.BufferAttribute(c, 3)); if (b.amp) g.computeVertexNormals();
      const m = new T.Mesh(g, landMat()); m.material.uniforms.uGlow.value = b.i === 0 ? 1 : 0; m.scale.setScalar(b.R); m.frustumCulled = false; this.scene.add(m);
      if (b.rings) { const a = b.rings[0] / b.R, e = b.rings[1] / b.R, n = 90, q = new T.RingGeometry(a, e, 180, n), k = q.attributes.position, d = new Float32Array(k.count * 4); for (let i = 0; i < k.count; i++) { const u = (Math.hypot(k.getX(i), k.getY(i)) - a) / (e - a), w = 0.75 + 0.25 * noise(u * 40, 1, 2, 9), gap = u > 0.68 && u < 0.76 ? 0.04 : 1; d.set([0.88 * w, 0.78 * w, 0.6 * w, gap * (u < 0.25 ? 0.25 + u : 0.85) * (0.7 + 0.3 * noise(u * 90, 3, 1, 4))], i * 4); } q.setAttribute('color', new T.BufferAttribute(d, 4)); const o = new T.Mesh(q, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false })); o.frustumCulled = false; m.add(o); }
      return m;
    });
  }
  padSite() {
    const g = this.pad = new T.Group(), con = std('#a7a59f', 0.95), dark = std('#6c6b68', 0.95), steel = std('#8d959c', 0.6, 0.35), rust = std('#7a4a3a', 0.8), wall = std('#e6e4de', 0.85), road = std('#7c7a75', 1), rs = m => { m.receiveShadow = true; m.userData.flat = 1; return m; };
    g.add(rs(cyl(62, 74, 3, con, -1.5, 8)), rs(box(16, 0.1, 62, dark, 0, 0.06, 18)), rs(box(9, 0.12, 9, std('#2c2b2a', 1), 0, 0.08, 0)), rs(box(13, 0.5, 620, road, 0, -1.4, -380)));
    for (const [x, z] of [[-6, -6], [6, -6], [6, 6], [-6, 6]]) g.add(box(1.6, 1.2, 1.6, rust, x, 0.6, z));     // hold-down posts
    const lattice = (h, w, m, step) => { const t = new T.Group(); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) t.add(box(0.5, h, 0.5, m, x * w, h / 2, z * w)); for (let y = 0; y < h; y += step) for (const k of [-1, 1]) { t.add(box(w * 2, 0.3, 0.3, m, 0, y, k * w), box(0.3, 0.3, w * 2, m, k * w, y, 0)); const l = Math.hypot(w * 2, step), a = Math.atan2(w * 2, step), d = box(0.22, l, 0.22, m, 0, y + step / 2, k * w), e = box(0.22, l, 0.22, m, k * w, y + step / 2, 0); d.rotation.z = a * k; e.rotation.x = a * k; t.add(d, e); } return t; };
    this.tower = lattice(80, 3.2, steel, 5); this.tower.position.set(-11, 0, -3); this.arms = [0, 1, 2].map(() => { const a = new T.Group(); a.add(box(6, 1, 1.4, steel, 5, 0, 0), box(6, 0.2, 1.8, rust, 5, 0.6, 0)); this.tower.add(a); return a; }); this.tower.add(box(8, 1.2, 8, steel, 0, 80, 0)); g.add(this.tower);
    for (const [x, z] of [[-58, -46], [58, -46], [0, 66]]) { const m = lattice(105, 1.6, steel, 8); m.position.set(x, -2, z); const r = cyl(0.18, 0.4, 22, wall, 116, 8); m.add(r); g.add(m); }      // lightning masts
    for (let i = 0; i < 3; i++) { const s = new T.Mesh(new T.SphereGeometry(9, 32, 20), wall); s.position.set(-130 - i * 26, 9, -90 + i * 12); g.add(s); for (let k = 0; k < 6; k++) { const a = k * 1.047, l = cyl(0.4, 0.4, 9, steel, 4, 8); l.position.x = s.position.x + Math.cos(a) * 7.6; l.position.z = s.position.z + Math.sin(a) * 7.6; g.add(l); } }
    const hall = new T.Group(); hall.add(box(70, 92, 60, wall, 0, 46, 0), box(46, 58, 40, wall, 50, 29, 4), box(13, 82, 0.6, dark, -14, 41, 30.2), box(13, 82, 0.6, dark, 14, 41, 30.2), box(71, 4, 61, std('#2a56c6', 0.7), 0, 90, 0), box(47, 2.4, 41, std('#d3273e', 0.7), 50, 57, 4)); hall.position.set(165, -2, -330); g.add(hall);
    const water = lattice(46, 3, steel, 6); water.position.set(96, -2, 26); const tank = new T.Mesh(new T.SphereGeometry(8, 28, 18), wall); tank.position.y = 50; tank.scale.y = 0.8; water.add(tank); g.add(water);
    // tracking dish and post office, both named on the space center screen
    const dish = new T.Group(), bowl = new T.Mesh(new T.SphereGeometry(20, 36, 14, 0, 6.2832, 0, 1.05), std('#f1efe8', 0.6, 0.05, { side: T.DoubleSide })), horn = cyl(0.5, 0.5, 20, steel, 12, 8), head = new T.Group(); bowl.scale.y = -0.75; bowl.position.y = 15; head.add(bowl, horn, cyl(1.6, 1.6, 2.4, rust, 22, 16)); head.position.y = 24; head.rotation.set(0.5, 0, 0.55); dish.add(cyl(5, 8, 22, wall, 11, 24), box(30, 7, 18, wall, 0, 3.5, 6), box(30.4, 1.6, 18.4, std('#2a56c6', 0.7), 0, 6.4, 6), head); dish.position.set(-175, -2, -250); g.add(dish);
    const office = new T.Group(), roof = new T.Mesh(new T.CylinderGeometry(0.1, 26, 12, 4), std('#a33a3a', 0.8)); roof.rotation.y = Math.PI / 4; roof.position.y = 24; roof.scale.set(1.35, 1, 0.95); office.add(box(46, 18, 31, std('#cdb48c', 0.85), 0, 9, 0), roof, box(8, 11, 0.6, std('#2a56c6', 0.6), 0, 5.5, 15.8), box(16, 5, 0.6, wall, 0, 14.4, 15.8), cyl(0.3, 0.3, 34, steel, 17, 8)); for (const x of [-17, -10, 10, 17]) office.add(box(4, 6, 0.5, M.glass, x, 8, 15.7)); office.position.set(-78, -2, -110); office.rotation.y = 0.35; g.add(office);
    this.spots = { yard: [165, 92, -330], pad: [0, 40, 0], ships: [-175, 46, -250], office: [-78, 30, -110] };
    g.traverse(m => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = !m.userData.flat; } }); this.scene.add(g); this.padH = groundAt(BODIES[HOME], 0, 1);
  }
  scatter() {
    const n = 700, tree = new T.IcosahedronGeometry(1, 1), rock = new T.DodecahedronGeometry(1, 0);
    this.props = [tree, rock].map(g => { const m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), n); m.frustumCulled = false; m.visible = false; m.setColorAt(0, new T.Color(1, 1, 1)); this.scene.add(m); return m; }); this.pn = n;
  }
  propsAt(f) {
    const b = f.b, show = f.agl < 2500 && !!b.amp, A = this.props[b.sea ? 0 : 1]; this.props.forEach(p => p.visible = show && p === A); if (!show) return;
    const c = b.sea ? 30 : 26, s = Math.round(f.up * b.R / c), key = b.i + ':' + Math.round(s / 3); if (this.pk !== key) {
      this.pk = key; const s0 = Math.round(s / 3) * 3, th = s0 * c / b.R; this.po = [Math.cos(th) * b.R, Math.sin(th) * b.R]; const m = new T.Matrix4(), q = new T.Quaternion(), up = new V3(), Y = new V3(0, 1, 0), col = new T.Color(); let k = 0;
      const W = Math.round(Sim.TAU * b.R / c);
      for (let j = -16; j <= 9 && k < this.pn; j++) for (let i = -20; i <= 20 && k < this.pn; i++) {
        const u = ((s0 + i) % W + W) % W, h = Sim.hash(u, j, 1, b.seed); if (h > 0.62) continue;
        const a = (s0 + i + Sim.hash(u, j, 2, 1) - 0.5) * c, z = (j + Sim.hash(u, j, 3, 1) - 0.5) * c; if (b.i === HOME && Math.hypot(a - Math.PI / 2 * b.R, z) < 330) continue;
        const x = Math.cos(z / b.R) * Math.cos(a / b.R), y = Math.cos(z / b.R) * Math.sin(a / b.R), w = Math.sin(z / b.R), e = rawHeight(b, x, y, w); if (b.sea && e < 3) continue; if (Math.abs(z) < 9) continue;
        const g = Sim.hash(u, j, 4, 1), sz = b.sea ? 0.8 + 2.2 * g * g : 0.3 + 2.6 * g ** 4; up.set(x, y, w); q.setFromUnitVectors(Y, up);
        m.compose(new V3(x * (b.R + e) - this.po[0], y * (b.R + e) - this.po[1], w * (b.R + e)).addScaledVector(up, b.sea ? sz * 0.7 : 0), q, new V3(sz, sz * (b.sea ? 1.05 + 0.5 * h : 0.6), sz)); A.setMatrixAt(k, m);
        if (b.sea) col.setHSL(0.25 + g * 0.06, 0.34, 0.17 + 0.09 * h); else { const p = ground(b, e, x, y, w); col.setRGB(p[0] * 0.8, p[1] * 0.8, p[2] * 0.8, T.SRGBColorSpace); } A.setColorAt(k++, col);
      }
      A.count = k; A.instanceMatrix.needsUpdate = true; A.instanceColor.needsUpdate = true;
    }
    A.position.set(this.po[0] - f.x, this.po[1] - f.y, 0);
  }
  // other ships close by, planted flags, and the on-screen place of the target
  neighbours(f, rot, o) {
    const seen = new Set(); this.mark = null; if (!o.yard) for (const rec of f.others) {
      const q = Sim.where(rec, f.t); if (!q || q.body !== f.body) continue; const [x, y] = rot(q.x, q.y), dx = x - f.x, dy = y - f.y, d = Math.hypot(dx, dy); if (d > 60e3 && rec.id !== f.tgt) continue;
      if (rec.id === f.tgt) { const v = new V3(dx, dy, 0).project(this.cam); this.mark = { x: (v.x + 1) / 2, y: (1 - v.y) / 2, on: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1, d, name: rec.name }; } if (d > 60e3) continue;
      seen.add(rec.id); let m = this.near.get(rec.id); if (!m || m.userData.s !== rec.s) { if (m) this.scrap(rec.id); m = new T.Group(); const k = shipMesh(rec.s.secs); k.position.y = -comOf(rec.s.secs); m.add(k); m.userData.s = rec.s; this.scene.add(m); this.near.set(rec.id, m); }
      m.position.set(dx, dy, 0); m.rotation.z = (q.landed ? q.ang : rec.s.ang) + f.turn - Math.PI / 2;
    }
    for (const id of [...this.near.keys()]) if (!seen.has(id)) this.scrap(id);
    this.flags.forEach((k, i) => { const m = this.poles[i] || (this.poles[i] = flagMesh()); if (!m.parent) this.scene.add(m); const b = f.b; m.visible = !o.yard && k.body === f.body && f.agl < 5000; if (!m.visible) return; const c = Math.cos(k.z / b.R), x = c * Math.cos(k.a), y = c * Math.sin(k.a), z = Math.sin(k.z / b.R), r = b.R + height(b, x, y, z); m.position.set(x * r - f.x, y * r - f.y, z * r); if (m.position.length() > 9e3) m.visible = false; m.rotation.z = k.a - Math.PI / 2; });
  }
  scrap(id) { const m = this.near.get(id); if (!m) return; m.traverse(k => k.isMesh && k.geometry.dispose()); this.scene.remove(m); this.near.delete(id); }
  makeCanopy() {
    const g = new T.Group(), n = 14; for (let i = 0; i < n; i++) { const m = new T.Mesh(new T.SphereGeometry(5.5, 4, 8, i / n * 6.2832, 6.2832 / n, 0, 1.25), i % 2 ? M.canopy : M.canopy2); g.add(m); }
    const p = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; p.push(0, -11, 0, -Math.cos(a) * 5.2, 1.7, Math.sin(a) * 5.2); } const l = new T.BufferGeometry(); l.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.add(new T.LineSegments(l, new T.LineBasicMaterial({ color: 0xe8e4da })));
    g.visible = false; g.userData.s = 0; return g;
  }
  setShip(f) {
    this.ship.traverse(m => { if (m.isMesh && !m.userData.keep) m.geometry.dispose(); }); this.ship.clear(); this.flames = [];
    this.body = shipMesh(f.secs); this.ship.add(this.body);
    const s = f.secs[0], K = PARTS.kettle; const fl = (x, z, y, r, solid, vac) => { const m = new T.Mesh(new T.CylinderGeometry(r * 0.95, r * 0.5, 1, 28, 1, true), flameMat()); m.geometry.translate(0, -0.5, 0); m.position.set(x, y, z); if (vac) m.material.uniforms.k.value.set('#8fb0ff'); else m.material.uniforms.k.value.set('#ff8a3c'); this.body.add(m); this.flames.push({ m, r, solid, vac }); };
    for (const i of s.items) { const p = PARTS[i.id]; if (p.kind === 'engine') { const y = i.y - i.h / 2 + 0.05, vac = p.sl < 200; fl(0, 0, y, i.r * (vac ? 0.75 : 0.95) * (p.id === 'petrel' ? 0.75 : 1), false, vac); fl(0, 0, y, i.r * 0.5, false, vac); }
      if (i.side.kettles && !s.kgone) for (let q = 0; q < i.side.kettles; q++) { const a = q / i.side.kettles * 6.2832, d = i.r + K.r + 0.3; fl(Math.cos(a) * d, -Math.sin(a) * d, s.ky - K.h / 2 + 0.2, K.r * 0.95, true); } }
    this.wide = Math.max(...s.items.map(i => i.r)); if (this.tower) { const h = topOf(f.secs) - bottomOf(f.secs), w = Math.max(...f.secs.map(z => z.r)) + (f.secs.some(z => z.kn) ? 3.2 : 0); this.tower.scale.y = Math.max(0.35, h * 1.08 / 80); this.tower.position.x = -(w + 8.5); this.arms.forEach((a, i) => { a.scale.x = 1; a.position.y = 80 * [0.36, 0.66, 0.9][i]; }); }
    this.H = topOf(f.secs) - bottomOf(f.secs);
  }
  select(idx) {
    if (this.halo) { this.halo.removeFromParent(); this.halo = null; }
    const g = this.body && this.body.children.find(c => c.userData.idx === idx), it = this.items && this.items[idx]; if (!g || !it) return; const p = PARTS[it.id];
    this.halo = new T.Mesh(new T.CylinderGeometry(p.r * 1.07, p.r * 1.07, p.h, 28, 1, true), new T.MeshBasicMaterial({ color: 0x2a56c6, transparent: true, opacity: 0.32, side: T.DoubleSide, depthWrite: false })); g.add(this.halo);
  }
  pick(x, y) { const w = this.r.domElement.getBoundingClientRect(), r = new T.Raycaster(); r.setFromCamera(new T.Vector2((x - w.left) / w.width * 2 - 1, 1 - (y - w.top) / w.height * 2), this.cam); const h = r.intersectObject(this.body, true)[0]; if (!h) return -1; let o = h.object; while (o && o.userData.idx === undefined) o = o.parent; return o ? o.userData.idx : -1; }
  spot(k) { const [x, y, z] = this.spots[k], v = new V3(x, y, z).add(this.pad.position).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h }; }
  // where a dragged part would go: the joint nearest the pointer, and how far off the ship it is
  slot(x, y) {
    const n = this.items.length; if (!n) { const v = new V3(0, 0, 0).project(this.cam); return { i: 0, off: Math.abs((v.x + 1) / 2 * this.w - x) * 0.4 }; }
    let best = 0, d = 1e9, off = 0; const at = i => { const k = Math.min(i, n - 1), g = this.body.children.find(c => c.userData.idx === k), h = PARTS[this.items[k].id].h / 2; return new V3(0, g.position.y + (i === n ? -h : h), 0); };
    for (let i = 0; i <= n; i++) { const v = this.body.localToWorld(at(i)).project(this.cam), px = (v.x + 1) / 2 * this.w, q = Math.abs((1 - v.y) / 2 * this.h - y); if (q < d) { d = q; best = i; off = Math.abs(px - x); } }
    return { i: best, off, y: at(best).y };
  }
  joint(s) { if (!this.jm) { this.jm = new T.Mesh(new T.TorusGeometry(1, 0.03, 10, 64), new T.MeshBasicMaterial({ color: 0xffc05c, depthTest: false })); this.jm.rotation.x = Math.PI / 2; this.jm.renderOrder = 9; } this.jm.removeFromParent(); if (s && s.y !== undefined) { const r = Math.max(...this.items.map(q => PARTS[q.id].r)); this.jm.scale.setScalar(r * 1.25); this.jm.position.y = s.y; this.body.add(this.jm); } }
  fade(i, on) { const g = this.body.children.find(c => c.userData.idx === i); if (g) g.visible = !on; }
  drop(e, f) {
    f = this.local(f);
    const g = new T.Group(); let n = [];
    if (e.sec) n.push([shipMesh([e.sec]), 0, 0, e.com, 0]);
    else { const it = f.design; let r = 1; for (const i of f.secs[0].items) if (i.side.kettles) r = i.r; for (let q = 0; q < e.kettles; q++) { const a = q / e.kettles * 6.2832, k = partMesh('kettle'), w = new T.Group(); k.position.y = e.y; w.add(k); const d = r + PARTS.kettle.r + 0.3; n.push([w, Math.cos(a) * d, -Math.sin(a) * d, e.com, 1]); } }
    for (const [m, x, z, com, side] of n) {
      const h = new T.Group(), y = side ? e.y : e.sec.my; m.position.y = -y; h.add(m); const c = Math.cos(f.ang), s = Math.sin(f.ang), l = y - com; h.position.set(c * l + s * x, s * l - c * x, z); h.rotation.z = f.ang - Math.PI / 2; this.scene.add(h);
      const k = side ? 9 : 0; this.debris.push({ h, x: f.x + h.position.x, y: f.y + h.position.y, z, vx: f.vx - c * (side ? 2 : 4) + s * Math.sign(x) * (Math.abs(x) > 0.1 ? k : 0), vy: f.vy - s * (side ? 2 : 4) - c * Math.sign(x) * (Math.abs(x) > 0.1 ? k : 0), vz: side ? Math.sign(z) * (Math.abs(z) > 0.1 ? k : 0) : 0, w: side ? (Math.random() - 0.5) * 1.2 : 0.12, life: 25 });
    }
  }
  boom(f) { for (let i = 0; i < 150; i++) { const a = Math.random() * 6.28, z = Math.random() * 2 - 1, q = Math.sqrt(1 - z * z), v = 10 + Math.random() * 80; this.smoke.add(q * Math.cos(a), q * Math.sin(a), z, q * Math.cos(a) * v, q * Math.sin(a) * v, z * v, 6 + Math.random() * 12, 1, i % 3 ? 1.9 : 0.4); } this.ship.visible = false; }
  clear() { this.debris.forEach(d => this.scene.remove(d.h)); this.debris = []; this.smoke.clear(); this.ship.visible = true; this.last = null; this.walker = null; for (const id of [...this.near.keys()]) this.scrap(id); this.canopy.userData.s = 0; }
  resize(w, h) { this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.scale); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 62 : 48; this.cam.updateProjectionMatrix(); }
  // Retina is lovely until it is not: if frames run long, drop render resolution a notch.
  pace(ms) { this.avg = this.avg ? this.avg * 0.95 + ms * 0.05 : ms; if (this.avg > 24) { if (++this.slow > 60 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale - 0.15); this.slow = 0; this.avg = 0; this.resize(this.w, this.h); } } else this.slow = Math.max(0, this.slow - 1); }
  local(f) {
    const a = -f.spin, c = Math.cos(a), s = Math.sin(a), w = f.air, g = Object.create(f), v = { x: f.x * c - f.y * s, y: f.x * s + f.y * c, vx: w.x * c - w.y * s, vy: w.x * s + w.y * c, ang: f.ang + a, spin: 0, turn: a, speed: w.v };
    for (const k in v) Object.defineProperty(g, k, { value: v[k], writable: true }); return g;
  }
  render(f, dt, o = {}) {
    f = this.local(f); const T0 = Math.cos(f.turn), T1 = Math.sin(f.turn), rot = (x, y) => [x * T0 - y * T1, x * T1 + y * T0], ship = rot(0, 0) && [f.x * T0 + f.y * T1, -f.x * T1 + f.y * T0];
    this.time += dt; const b = f.b, up = f.up, ca = Math.cos(up), sa = Math.sin(up), t = f.t, me = absPos(b, t), mx = me.x + ship[0], my = me.y + ship[1], cam = this.cam;
    // sunlight comes in slightly from the side so hulls and hills get shape
    const S = this.S.set(...rot(-mx, -my), 0).normalize(); S.z = 0.5; S.normalize();
    // camera orbits the ship; "up" is away from the ground
    this.sd += (this.dist - this.sd) * Math.min(1, dt * 9); const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), X = [sa, -ca], q = Math.sin(this.yaw) * cp, w = Math.cos(this.yaw) * cp, mid = o.home ? 44 : o.yard ? 0 : -this.sd * 0.05;
    let px = (X[0] * q + ca * sp) * this.sd + ca * mid, py = (X[1] * q + sa * sp) * this.sd + sa * mid, pz = w * this.sd;
    const W0 = this.walker, Q = this.at = [0, 0, 0]; this.man.visible = !!W0;
    if (W0) {
      const m = this.man, u = new V3(ca, sa, 0), E = new V3(sa, -ca, 0), Zz = new V3(0, 0, 1);
      if (W0.float) Q.splice(0, 3, E.x * W0.e + ca * W0.h, E.y * W0.e + sa * W0.h, W0.z); else { const p = W0.at(), k = b.R + p.H + W0.h + (this.pad.visible ? 0.3 : 0); Q.splice(0, 3, p.x * k - f.x, p.y * k - f.y, p.z * k); }
      const fw = new V3().addScaledVector(E, Math.sin(W0.face)).addScaledVector(Zz, Math.cos(W0.face)), rt = new V3().crossVectors(u, fw); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(rt, u, fw)); m.position.set(...Q);
      const g = Math.min(1, Math.hypot(W0.ve, W0.vz) / 2), z = Math.sin(W0.pace * 3.4) * 0.65 * g, L = m.userData.limb, fl = W0.float ? 0.25 + 0.1 * Math.sin(this.time) : W0.air ? 0.4 : 0; L[0].rotation.x = z - fl; L[1].rotation.x = -z + fl * 0.5; L[2].rotation.x = -z - fl; L[3].rotation.x = z - fl; L[2].rotation.z = -0.14 - fl; L[3].rotation.z = 0.14 + fl;
      Q[0] += ca * 1.2; Q[1] += sa * 1.2; px += Q[0] - ca * mid; py += Q[1] - sa * mid; pz += Q[2];
    }
    if (b.amp) { const r = Math.hypot(f.x + px, f.y + py, pz), g = b.R + height(b, (f.x + px) / r, (f.y + py) / r, pz / r) + 1.2; if (r < g) { const k = g - r; px += (f.x + px) / r * k; py += (f.y + py) / r * k; } }
    if (this.shake > 0.01) { const k = this.shake * 0.2 * this.sd / 60; px += (Math.random() - 0.5) * k; py += (Math.random() - 0.5) * k; }
    cam.position.set(px, py, pz); cam.up.set(ca, sa, 0); W0 ? cam.lookAt(...Q) : cam.lookAt(ca * mid, sa * mid, 0); cam.near = 0.3; cam.updateMatrixWorld();
    // on small windows the stack list and shelf cover the right and bottom, so slide the rocket clear of them
    const sx = o.yard && !o.home && this.w <= 900 ? this.w <= 480 ? 92 : 105 : 0, key = sx && [sx, this.w, this.h].join(); if (key !== this.vk) { this.vk = key; if (sx) cam.setViewOffset(this.w, this.h, sx, 75, this.w, this.h); else cam.clearViewOffset(); }
    this.star.position.copy(cam.position); this.dome.position.copy(cam.position); this.disc.position.copy(cam.position).addScaledVector(S, 3e9); this.disc.scale.setScalar(6e8);
    // air belongs to this world, or to its parent if this world has none
    const setAir = (u, c) => { const p = c.i === b.i ? 0 : absPos(c, t), [qx, qy] = p ? rot(mx - p.x, my - p.y) : [f.x, f.y]; u.uC.value.set((qx + px) / c.R, (qy + py) / c.R, pz / c.R); u.uS.value.copy(S); if (u.uR) u.uR.value = c.R; if (c.atm) { u.uH.value = c.H / c.R; u.uTop.value = 1 + c.haze / c.R; u.uSky.value.fromArray(c.sky); u.uK.value = c.rho0 > 1 ? 0.2 : 0.16; } else { u.uK.value = 0; u.uSky.value.set(0, 0, 0); } };
    const A = b.atm ? b : BODIES[b.parent] && BODIES[b.parent].atm ? BODIES[b.parent] : null; this.dome.visible = !!A; if (A) { setAir(this.dome.material.uniforms, A); this.dome.material.uniforms.uK.value *= 5; }
    const near = b.amp > 0 && f.alt < b.R * 0.5; this.land.update(f, near); if (near) { setAir(this.land.mat.uniforms, b); this.land.mat.uniforms.uCl.value = b.i === HOME ? clamp((f.alt - 6e3) / 14e3, 0, 1) : 0; }
    BODIES.forEach((c, i) => { const g = this.globe[i], p = i === b.i ? null : absPos(c, t); const [gx, gy] = p ? rot(p.x - mx, p.y - my) : [-f.x, -f.y]; g.position.set(gx, gy, 0); if (c.rings) g.quaternion.setFromAxisAngle(Zax, f.turn).multiply(Qa.setFromAxisAngle(Xax, 0.466)).multiply(Qb.setFromAxisAngle(Zax, (c.w || 0) * t % 6.283185307)); else g.rotation.z = p ? (c.w || 0) * t + f.turn : 0; g.material.uniforms.uCl.value = c.i === HOME && (p || !near) ? 1 : 0; g.scale.setScalar(i === b.i && near ? c.R * 0.99 : c.R); g.visible = i !== 0 || b.i === 0 && f.r < 1e9; setAir(g.material.uniforms, c); });
    this.propsAt(f); this.neighbours(f, rot, o);
    this.pad.visible = b.i === HOME && f.alt < 40e3 && Math.abs(f.x) < 60e3 && f.y > 0; this.pad.position.set(-f.x, b.R + this.padH + 0.3 - f.y, 0);
    // light: dim at night, tinted by air
    let day = clamp((S.x * ca + S.y * sa) * 4 + 0.6, 0, 1); if (f.alt > 60e3) { const d = -(f.x * S.x + f.y * S.y); day = d > 0 && f.r * f.r - d * d < b.R * b.R ? 0 : 1; }
    const airy = b.atm ? Math.exp(-Math.max(0, f.alt) / b.H / 1.6) : 0; this.sun.intensity = 3.1 * day; this.sun.position.copy(S).multiplyScalar(320); this.hemi.position.set(ca, sa, 0); this.hemi.intensity = 0.55 + 1.5 * airy * day; if (b.sky) this.hemi.color.setRGB(...mix3([0.75, 0.78, 1], mix3(b.sky, [1, 1, 1], 0.45), airy)); this.hemi.groundColor.set(b.sea ? '#6d7658' : b.col).multiplyScalar(near ? 0.8 : 0.35);
    this.r.shadowMap.autoUpdate = true; this.sun.castShadow = f.agl < 400 || this.sd < 260;
    // ship
    const com = comOf(f.secs); this.ship.rotation.z = f.ang - Math.PI / 2; this.body.position.y = -com;
    const s = f.secs[0], rho = f.rho(), on = !f.dead && !o.yard; let F = 0;
    for (const m of this.flames) { const p = on && (s.lit || s.klit) ? (m.solid ? (s.klit && s.kf > 0 ? 1 : 0) : s.fuel > 0 ? f.lvl : 0) : 0; m.m.visible = p > 0; if (!p) continue; F = Math.max(F, p); const thin = 1 - Math.min(1, rho / 1.2), wide = 1 + thin ** 3 * (m.vac ? 3 : 7), L = m.r * (13 + 9 * p + thin ** 3 * 22) * (1 + 0.05 * Math.random()); m.m.scale.set(1, L, 1); m.m.material.uniforms.w.value = wide * 1.6; m.m.material.uniforms.t.value = this.time; m.m.material.uniforms.p.value = (0.45 + 0.55 * p) * (1 - 0.72 * thin ** 3); }
    this.shake = on ? F * (0.25 + Math.min(1, rho)) * 0.6 + Math.min(1.5, f.heat * 1.4) : 0;
    const c = Math.cos(f.ang), n = Math.sin(f.ang), bl = s.y0 - com; this.glow.intensity = F * 9000; this.glow.position.set(c * (bl - 10), n * (bl - 10), 0);
    const dx = this.last && this.last.b === b.i ? f.x - this.last.x : 0, dy = this.last && this.last.b === b.i ? f.y - this.last.y : 0; this.last = { x: f.x, y: f.y, b: b.i };
    if (Math.hypot(dx, dy) > 4000) this.smoke.clear();
    const W = this.wide, gy = -f.agl - (com - bottomOf(f.secs)) + 1.5;
    if (F && rho > 0.02 && dt) for (let i = 0; i < 5; i++) {
      const near = f.agl < 90, a = Math.random() * 6.28, j = (Math.random() - 0.5) * W, l = bl - W * (9 + Math.random() * 10); let x = c * l, y = n * l; const g = near && -l > -gy; if (g) { x = ca * gy; y = sa * gy; }
      const v = g ? 30 + 45 * Math.random() : 5, tx = Math.cos(a) * v, tz = Math.sin(a) * v * 0.8;
      this.smoke.add(x + j, y, j, g ? -sa * -tx : dx / dt * 0.02 + j * 3, g ? sa * 7 + ca * tx : dy / dt * 0.02 + j * 3, g ? tz : j * 4, W * (2.6 + Math.random() * 2.2), 0.5 * Math.min(1, rho * 3), 0.84 + Math.random() * 0.16); }
    if (on && b.i === HOME && f.landed && !f.launched && dt && Math.random() < 0.5) { const e = f.secs[Math.floor(Math.random() * f.secs.length)], k = e.r; this.smoke.add(sa * k, e.y0 + (e.y1 - e.y0) * 0.9 - com, 0.5, 5 + Math.random() * 3, -1.5, Math.random() * 2, 1.4, 0.3, 1); }   // boil-off venting
    if (on && f.vert < 0 && f.heat > 0.3 && dt) for (let i = 0; i < 3; i++) { const v = Math.hypot(f.vx, f.vy) || 1, L = topOf(f.secs) - s.y0; const x = f.vx / v, y = f.vy / v, j = (Math.random() - 0.5) * 5, l = Math.random() * L * 0.4; this.smoke.add(x * l - y * j, y * l + x * j, (Math.random() - 0.5) * 2.4, dx / dt - x * 40, dy / dt - y * 40, 0, 2 + 4 * f.heat, 0.5 * Math.min(1, f.heat * 1.5), 1.2 + 0.8 * Math.random()); }
    if (on && dt && f.puffing && !f.landed) { const tx = f.input.tx || 0, ty = f.input.ty || 0, L = (topOf(f.secs) - s.y0) / 2; for (const k of [-1, 1]) for (const z of [-1, 1]) { const jx = -(c * tx - n * ty), jy = -(n * tx + c * ty); this.smoke.add(c * L * k * 0.8 - n * W * z * Math.abs(tx) + jx * W, n * L * k * 0.8 + c * W * z * Math.abs(tx) + jy * W, (Math.random() - 0.5) * W, jx * 9, jy * 9, (Math.random() - 0.5) * 2, 0.5, 0.35, 1); } }
    this.smoke.m.material.uniforms.h.value = this.h * this.r.getPixelRatio() / 2 / Math.tan(cam.fov * Math.PI / 360) * 2; this.smoke.m.material.uniforms.l.value = 0.25 + 0.75 * day; this.smoke.step(dt, dx, dy);
    for (const d of this.debris) { d.life -= dt; const r = Math.hypot(d.x, d.y), g = -b.mu / r ** 3; const rh = b.atm ? b.rho0 * Math.exp(-(r - b.R) / b.H) : 0, sp = Math.hypot(d.vx, d.vy), k = 1 / (1 + 0.00015 * rh * sp * dt); d.vx = (d.vx + g * d.x * dt) * k; d.vy = (d.vy + g * d.y * dt) * k; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.h.rotation.z += d.w * dt; d.h.position.set(d.x - f.x, d.y - f.y, d.z); if (r < b.R + groundAt(b, d.x, d.y) || f.warp > 0 && f.canRail() || d.life < 0) { d.life = -1; this.scene.remove(d.h); d.h.traverse(m => m.isMesh && m.geometry.dispose()); } } this.debris = this.debris.filter(d => d.life > 0);
    // parachute trails the airflow
    const K = this.canopy, want = f.chute === 2 && !f.landed && !f.dead ? (0.22 + 0.78 * Math.min(1, f.reef * 1.1)) : 0; K.userData.s += (want - K.userData.s) * Math.min(1, dt * 3); K.visible = K.userData.s > 0.03 && !f.dead;
    if (K.visible) { const e = topOf(f.secs) - com, z = K.userData.s; K.scale.set(z * 2.6, (0.4 + 0.6 * z) * 2.6, z * 2.6); K.position.set(c * (e + 28.6 * (0.4 + 0.6 * z)), n * (e + 28.6 * (0.4 + 0.6 * z)), 0); K.rotation.z = f.ang - Math.PI / 2; }
    this.r.render(this.scene, cam);
  }
}
window.View = View; View.partMesh = partMesh; View.sideMesh = sideMesh; View.courier = courier;
})();
