// 3D view: worlds, sky, terrain, ships, exhaust. Everything is drawn relative to the ship so floats stay precise.
(function () {
'use strict';
const { BODIES, HOME, PARTS, noise, height, rawHeight, groundAt, absPos, comOf, bottomOf, topOf, clamp } = Sim;
const T = THREE, V3 = T.Vector3;
const mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

// ---------- Ground colour (sRGB, used raw) ----------
const PAL = {
  halden: [['#0f6f86', -1], ['#1fa3ad', -0.12], ['#f3d9b1', 0.0], ['#e8a57c', 0.02], ['#d97f6b', 0.3], ['#a95a6b', 0.6], ['#fff4ee', 0.95]],
  pip: [['#6f6a98', -1], ['#a9a3cf', 0], ['#d9d4ee', 0.6], ['#f6f2ff', 1]],
  oona: [['#2f7f7c', -1], ['#7cc4b8', 0], ['#d5f0e4', 0.4], ['#ffffff', 1]],
  saffra: [['#b8662a', -1], ['#e3a035', -0.1], ['#f2c65a', 0.4], ['#fff0c0', 1]],
  lumen: [['#fff3cf', -1], ['#ffe2a0', 1]]
};
for (const k in PAL) PAL[k] = PAL[k].map(([c, h]) => [hex(c), h]);
function ground(b, h, x, y, z) {
  const p = PAL[b.id]; let q = b.amp ? h / b.amp : 0;
  const n = noise(x * 90, y * 90, z * 90, 5) * 0.06 + noise(x * 9, y * 9, z * 9, 6) * 0.1;
  if (!(b.sea && h < 0)) q += b.sea ? Math.max(0, n * Math.min(1, q * 8)) : n;
  let c = p[0][0]; for (let i = 1; i < p.length; i++) if (q > p[i - 1][1]) c = mix3(p[i - 1][0], p[i][0], clamp((q - p[i - 1][1]) / (p[i][1] - p[i - 1][1]), 0, 1));
  const g = 1 + (b.sea && h < 0 ? 0 : noise(x * 5200, y * 5200, z * 5200, 8) * 0.05); return [c[0] * g, c[1] * g, c[2] * g];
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
    uniforms: { ...airU(), uR: { value: 1 }, uGlow: { value: 0 } }, vertexColors: true,
    vertexShader: LOGV + `varying vec3 vP,vN,vC; void main(){ vC=color; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: LOGF + AIR + `uniform float uR,uGlow; varying vec3 vP,vN,vC; void main(){\n#include <logdepthbuf_fragment>
      vec3 n=normalize(vN); float D=length(vP); vec3 d=vP/D; float l=max(dot(n,uS),0.);
      vec3 c=vC*(l*vec3(1.05,1.,.94)+mix(vec3(.05,.05,.09),uSky*.38,step(.001,uK)*smoothstep(-.1,.3,dot(normalize(uC+d*D/uR),uS))));
      float sea=step(vC.r*1.9,vC.b)*step(.001,uK); c+=sea*pow(max(dot(reflect(d,n),uS),0.),40.)*vec3(1.,.9,.75)*.5;
      vec4 a=air(d,D/uR); c=mix(c,a.rgb,a.a); gl_FragColor=vec4(mix(c,vC,uGlow),1.); }`
  });
}

// ---------- Nested terrain grids around the ship ----------
const N = 40;
class Land {
  constructor(scene) {
    this.scene = scene; this.mat = landMat(); this.lv = [];
    for (let i = 0; i < 13; i++) {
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
    const base = 5; let lo = Math.max(0, Math.floor(Math.log2(Math.max(alt, f.speed * 2) / 40 / base))), budget = this.b === b.i ? 3 : 99, prev = null; this.b = b.i;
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
const lathe = (pts, m, s = 28) => new T.Mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), s), m);
function bell(g, r, h, y, s = 1) { const q = lathe([[r * 0.34, h / 2], [r * 0.3, h * 0.25], [r * 0.55, -h * 0.05], [r * 0.8, -h * 0.3], [r * 0.9, -h / 2]], M.bell || (M.bell = std('#6a6f86', 0.35, 0.55, { side: T.DoubleSide }))); q.position.y = y; q.scale.setScalar(s); g.add(q); return q; }
// The striped band is the ship's livery: airmail red, white and blue chevrons.
function band(r, y, h = 0.34) {
  if (!M.air) { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#f6f4ee'; x.fillRect(0, 0, 128, 32); [['#d3273e', 0], ['#2a56c6', 64], ['#d3273e', 128]].forEach(([k, o]) => { x.fillStyle = k; x.beginPath(); x.moveTo(o, 32); x.lineTo(o + 30, 32); x.lineTo(o + 46, 0); x.lineTo(o + 16, 0); x.fill(); x.beginPath(); x.moveTo(o - 128, 32); x.lineTo(o - 98, 32); x.lineTo(o - 82, 0); x.lineTo(o - 112, 0); x.fill(); }); const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.x = 5; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; M.air = std('#ffffff', 0.5, 0, { map: t }); }
  return cyl(r * 1.012, r * 1.012, h, M.air, y, 28, true);
}
function partMesh(id, flip) {
  const p = PARTS[id], g = new T.Group(), { h, r } = p, H = h / 2;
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
    case 'heron': add(cyl(r, r, h * 0.42, M.ink, h * 0.29), cyl(r * 0.7, r * 0.5, h * 0.15, M.metal, 0)); bell(g, r * 0.95, h * 0.6, -h * 0.2); break;
    case 'gannet': add(cyl(r, r, h * 0.36, M.ink, h * 0.32), cyl(r * 0.96, r * 0.7, h * 0.12, M.metal, h * 0.08)); for (let i = 0; i < 4; i++) { const q = bell(g, r * 0.52, h * 0.6, -h * 0.2); q.position.x = Math.cos(i * Math.PI / 2 + 0.78) * 0.95; q.position.z = Math.sin(i * Math.PI / 2 + 0.78) * 0.95; } break;
    case 'kettle': add(cyl(r, r, h * 0.76, M.white, 0.1), lathe([[0, H], [r * 0.5, H * 0.92], [r, H * 0.72]], M.red), cyl(r * 1.02, r * 1.02, 0.5, M.red, -h * 0.2)); bell(g, r, h * 0.14, -h * 0.43); break;
    default: { // tanks
      const c = id === 'tankL' || id === 'tankX' ? M.red : M.white; add(cyl(r, r, h - 0.16, c), cyl(r * 0.985, r * 0.985, h, M.metal));
      add(band(r, h > 2 ? H - 0.5 : 0, Math.min(0.42, h * 0.3))); if (h > 4) add(cyl(r * 1.006, r * 1.006, 0.5, c === M.red ? M.white : M.red, -H + 0.7, 28, true));
    }
  }
  return g;
}
function sideMesh(slot, r) {
  const g = new T.Group();
  if (slot === 'fins') { const s = new T.Shape(); s.moveTo(0, 0.9); s.lineTo(1.1, -0.35); s.lineTo(1.1, -1.15); s.lineTo(0, -0.8); const q = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false }), M.blue); q.position.set(r - 0.04, 0, -0.045); g.add(q); }
  if (slot === 'legs') { const a = cyl(0.07, 0.07, 2.2, M.metal), b = cyl(0.05, 0.05, 1.5, M.dark), f = cyl(0.36, 0.42, 0.1, M.ink); a.name = 'leg'; a.position.set(r + 0.55, -0.4, 0); a.rotation.z = 0.5; b.position.set(r + 0.5, -0.95, 0); b.rotation.z = 1.15; f.position.set(r + 1.08, -1.36, 0); g.add(a, b, f); }
  if (slot === 'kettles') { const k = partMesh('kettle'); k.position.x = r + 0.72; g.add(k, box(0.3, 0.5, 0.2, M.dark, r + 0.08, 0.8), box(0.3, 0.5, 0.2, M.dark, r + 0.08, -1.4)); }
  return g;
}
// secs → group whose y axis is the design's own height scale
function shipMesh(secs, o = {}) {
  const G = new T.Group(), all = [];
  secs.forEach((s, si) => s.items.forEach(i => all.push({ ...i, s, si }))); all.sort((a, b) => a.y - b.y);
  all.forEach((it, k) => {
    const g = partMesh(it.id); g.position.y = it.y; g.userData.idx = it.idx; G.add(g);
    const up = all[k + 1];
    if (up) { const a = it.r, b = it.id === 'pod' || it.id === 'chute' ? a : up.r; if (PARTS[it.id].kind !== 'engine' && Math.abs(a - b) > 0.3 && b < a) { const c = cyl(b, a, 0.7, M.white, it.h / 2 + 0.35); g.add(c); } if (b > a + 0.3) g.add(cyl(b, a, it.h * 0.5, M.white, it.h * 0.25)); }
    if (PARTS[it.id].kind === 'engine' && k > 0) { const dn = all[k - 1]; g.add(cyl(it.r * 0.99, Math.max(dn.r, 0.6) * 0.99, it.h, M.white, 0, 28, true)); }   // interstage
    const lift = { fins: -it.h / 2 + 1.1, legs: 0, kettles: 0 };
    for (const slot of ['fins', 'legs', 'kettles']) {
      const n = it.side[slot]; if (!n || (slot === 'kettles' && it.s.kgone)) continue;
      for (let q = 0; q < n; q++) { const m = sideMesh(slot, it.r); m.position.y = slot === 'legs' ? Math.min(0, it.s.y0 - it.y + 0.8) : lift[slot]; m.rotation.y = q / n * Math.PI * 2 + (slot === 'kettles' ? 0 : slot === 'legs' ? Math.PI / 4 : n === 4 && it.side.kettles ? Math.PI / 4 : 0); g.add(m); }
    }
  });
  G.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
  return G;
}

// ---------- Exhaust + smoke ----------
const flameMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { t: { value: 0 }, p: { value: 1 }, k: { value: new T.Color('#ffb36b') } },
  vertexShader: LOGV + 'varying vec2 u;varying float f; void main(){u=uv; vec4 m=modelViewMatrix*vec4(position,1.); f=abs(dot(normalize(normalMatrix*normal),normalize(m.xyz))); gl_Position=projectionMatrix*m;\n#include <logdepthbuf_vertex>\n}',
  fragmentShader: LOGF + 'uniform float t,p;uniform vec3 k;varying vec2 u;varying float f; void main(){\n#include <logdepthbuf_fragment>\n float y=1.-u.y; float a=pow(1.-y,1.6)*pow(f,1.3)*(.85+.15*sin(y*38.-t*50.)); vec3 c=mix(vec3(1.,.97,.88),k,smoothstep(0.,.55,y)); gl_FragColor=vec4(c*a*1.5*p,1.);}' });
class Smoke {
  constructor(scene, n = 900) {
    this.n = n; this.i = 0; this.pos = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.d = new Float32Array(n * 4); // size, alpha, life, shade
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('d', new T.BufferAttribute(this.d, 4));
    this.m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 }, l: { value: 1 } },
      vertexShader: LOGV + 'attribute vec4 d;uniform float h;varying vec2 q; void main(){q=d.yw; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=d.y>0.?min(400.,d.x*h/-m.z):0.;\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: LOGF + 'uniform float l;varying vec2 q; void main(){\n#include <logdepthbuf_fragment>\n vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.)discard; vec3 c=q.y>1.?mix(vec3(1.,.35,.12),vec3(1.,.9,.6),q.y-1.):vec3(q.y)*l*(1.05-.25*p.y*.5); gl_FragColor=vec4(c,q.x*(1.-r)*(1.-r*.4)); }' }));
    this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, size, a, shade) { const i = this.i = (this.i + 1) % this.n; this.pos.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.d.set([size, a, 1, shade], i * 4); }
  step(dt, dx, dy) {
    for (let i = 0; i < this.n; i++) { const a = i * 4; if (this.d[a + 1] <= 0) continue; const j = i * 3, f = Math.exp(-1.3 * dt);
      this.v[j] *= f; this.v[j + 1] *= f; this.v[j + 2] *= f; this.pos[j] += this.v[j] * dt - dx; this.pos[j + 1] += this.v[j + 1] * dt - dy; this.pos[j + 2] += this.v[j + 2] * dt; this.d[a] += this.d[a] * 0.55 * dt; this.d[a + 1] -= dt * 0.26; if (this.d[a + 3] > 1) this.d[a + 3] = Math.max(0.5, this.d[a + 3] - dt * 1.2); }
    this.g.attributes.position.needsUpdate = this.g.attributes.d.needsUpdate = true;
  }
  clear() { this.d.fill(0); }
}

class View {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    r.setClearColor(0x07070f); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.info.autoReset = true;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(50, 1, 0.3, 1e11);
    this.yaw = 0.35; this.pitch = 0.1; this.dist = 34; this.sd = 34; this.scale = 1; this.slow = 0;
    this.sun = new T.DirectionalLight(0xfff1dc, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    const c = this.sun.shadow.camera; c.left = c.bottom = -28; c.right = c.top = 28; c.near = 1; c.far = 220;
    this.hemi = new T.HemisphereLight(0xffffff, 0x886666, 1); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.stars(); this.sky(); this.globes(); this.land = new Land(this.scene); this.padSite(); this.scatter();
    this.ship = new T.Group(); this.scene.add(this.ship); this.smoke = new Smoke(this.scene); this.debris = []; this.time = 0; this.S = new V3();
    this.flames = []; this.glow = new T.PointLight(0xffa050, 0, 60); this.scene.add(this.glow);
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
      const g = new T.SphereGeometry(1, b.i === HOME ? 200 : 128, b.i === HOME ? 128 : 84), p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = rawHeight(b, x, y, z), k = 1 + Math.max(b.sea ? 0 : -9e9, h) / b.R; c.set(ground(b, h, x, y, z), i * 3); p.setXYZ(i, x * k, y * k, z * k); }
      g.setAttribute('color', new T.BufferAttribute(c, 3)); if (b.amp) g.computeVertexNormals();
      const m = new T.Mesh(g, landMat()); m.material.uniforms.uGlow.value = b.i === 0 ? 1 : 0; m.scale.setScalar(b.R); m.frustumCulled = false; this.scene.add(m); return m;
    });
  }
  padSite() {
    const g = this.pad = new T.Group(), rs = m => { m.receiveShadow = true; return m; };
    const tarmac = std('#c9c3c8', 0.9), wall = std('#f2ebe0', 0.8), roof = std('#d3273e', 0.7);
    g.add(rs(cyl(15, 16.5, 0.8, tarmac, -0.4, 40)), rs(cyl(6.4, 6.4, 0.12, M.ink, 0.02, 40)), rs(cyl(5.2, 5.2, 0.14, tarmac, 0.03, 40)));
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, q = rs(box(2, 0.06, 0.7, i % 2 ? M.red : M.blue, Math.cos(a) * 13, 0.03, Math.sin(a) * 13)); q.rotation.y = -a; g.add(q); }
    const tw = new T.Group(); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tw.add(box(0.24, 24, 0.24, M.red, x, 12, z)); for (let y = 1; y < 24; y += 2.4) { tw.add(box(2.2, 0.16, 0.16, M.white, 0, y, 1), box(2.2, 0.16, 0.16, M.white, 0, y, -1), box(0.16, 0.16, 2.2, M.white, 1, y, 0), box(0.16, 0.16, 2.2, M.white, -1, y, 0)); for (const z of [1, -1]) { const d = box(0.12, 3.1, 0.12, M.red, 0, y + 1.2, z); d.rotation.z = z * 0.7; tw.add(d); } }
    tw.add(box(3, 0.5, 3, M.ink, 0, 24, 0), cyl(0.06, 0.06, 5, M.metal, 26.5)); tw.position.set(-9, 0, -5); g.add(tw);
    // the post office
    const po = new T.Group(); po.add(box(24, 7, 12, wall, 0, 3.5, 0), box(26, 0.7, 14, roof, 0, 7.3, 0), box(7, 11, 7, wall, -7, 5.5, 1), box(8, 0.7, 8, roof, -7, 11.3, 1)); const clock = cyl(1.7, 1.7, 0.3, M.white, 0); clock.rotation.x = Math.PI / 2; clock.position.set(-7, 8.6, 4.6); po.add(clock, box(0.16, 1.2, 0.1, M.ink, -7, 9.1, 4.85), box(0.9, 0.16, 0.1, M.ink, -6.6, 8.6, 4.85)); for (let i = 0; i < 5; i++) po.add(box(1.8, 2.8, 0.2, M.glass, -1.4 + i * 2.8, 3.4, 6.05)); po.position.set(34, -0.3, -46); po.rotation.y = -0.35; g.add(po);
    for (let i = 0; i < 3; i++) { const s = new T.Mesh(new T.SphereGeometry(5, 24, 16), i === 1 ? M.red : M.white); s.position.set(-44 - i * 13, 5.4, -36 + i * 9); g.add(s, box(1, 5, 1, M.metal, -47 - i * 13, 1, -36 + i * 9), box(1, 5, 1, M.metal, -41 - i * 13, 1, -36 + i * 9)); }
    g.traverse(m => { if (m.isMesh && !m.receiveShadow) m.castShadow = m.receiveShadow = true; }); this.scene.add(g); this.padH = groundAt(BODIES[HOME], 0, 1);
  }
  scatter() {
    const n = 700, tree = new T.IcosahedronGeometry(1, 1), rock = new T.DodecahedronGeometry(1, 0);
    this.props = [tree, rock].map(g => { const m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), n); m.frustumCulled = false; m.visible = false; m.setColorAt(0, new T.Color(1, 1, 1)); this.scene.add(m); return m; }); this.pn = n;
  }
  propsAt(f) {
    const b = f.b, show = f.agl < 2500 && !!b.amp, A = this.props[b.sea ? 0 : 1]; this.props.forEach(p => p.visible = show && p === A); if (!show) return;
    const c = b.sea ? 34 : 26, s = Math.round(f.up * b.R / c), key = b.i + ':' + Math.round(s / 3); if (this.pk !== key) {
      this.pk = key; const s0 = Math.round(s / 3) * 3, th = s0 * c / b.R; this.po = [Math.cos(th) * b.R, Math.sin(th) * b.R]; const m = new T.Matrix4(), q = new T.Quaternion(), up = new V3(), Y = new V3(0, 1, 0), col = new T.Color(); let k = 0;
      const W = Math.round(Sim.TAU * b.R / c);
      for (let j = -16; j <= 9 && k < this.pn; j++) for (let i = -20; i <= 20 && k < this.pn; i++) {
        const u = ((s0 + i) % W + W) % W, h = Sim.hash(u, j, 1, b.seed); if (h > 0.62) continue;
        const a = (s0 + i + Sim.hash(u, j, 2, 1) - 0.5) * c, z = (j + Sim.hash(u, j, 3, 1) - 0.5) * c; if (b.i === HOME && Math.hypot(a - Math.PI / 2 * b.R, z) < 125) continue;
        const x = Math.cos(z / b.R) * Math.cos(a / b.R), y = Math.cos(z / b.R) * Math.sin(a / b.R), w = Math.sin(z / b.R), e = rawHeight(b, x, y, w); if (b.sea && e < 8) continue; if (Math.abs(z) < 9) continue;
        const g = Sim.hash(u, j, 4, 1), sz = b.sea ? 2.2 + 4 * g * g : 0.3 + 2.6 * g ** 4; up.set(x, y, w); q.setFromUnitVectors(Y, up);
        m.compose(new V3(x * (b.R + e) - this.po[0], y * (b.R + e) - this.po[1], w * (b.R + e)).addScaledVector(up, b.sea ? sz * 0.7 : 0), q, new V3(sz, sz * (b.sea ? 1.05 + 0.5 * h : 0.6), sz)); A.setMatrixAt(k, m);
        if (b.sea) col.setHSL(0.93 + g * 0.05, 0.42, 0.36 + 0.14 * h); else { const p = ground(b, e, x, y, w); col.setRGB(p[0] * 0.8, p[1] * 0.8, p[2] * 0.8, T.SRGBColorSpace); } A.setColorAt(k++, col);
      }
      A.count = k; A.instanceMatrix.needsUpdate = true; A.instanceColor.needsUpdate = true;
    }
    A.position.set(this.po[0] - f.x, this.po[1] - f.y, 0);
  }
  makeCanopy() {
    const g = new T.Group(), n = 14; for (let i = 0; i < n; i++) { const m = new T.Mesh(new T.SphereGeometry(5.5, 4, 8, i / n * 6.2832, 6.2832 / n, 0, 1.25), i % 2 ? M.canopy : M.canopy2); g.add(m); }
    const p = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; p.push(0, -11, 0, -Math.cos(a) * 5.2, 1.7, Math.sin(a) * 5.2); } const l = new T.BufferGeometry(); l.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.add(new T.LineSegments(l, new T.LineBasicMaterial({ color: 0xe8e4da })));
    g.visible = false; g.userData.s = 0; return g;
  }
  setShip(f) {
    this.ship.traverse(m => { if (m.isMesh && !m.userData.keep) m.geometry.dispose(); }); this.ship.clear(); this.flames = [];
    this.body = shipMesh(f.secs); this.ship.add(this.body);
    const s = f.secs[0]; const fl = (x, z, y, r, solid, vac) => { const m = new T.Mesh(new T.CylinderGeometry(r * 0.75, r * 0.12, 1, 20, 1, true), flameMat()); m.geometry.translate(0, -0.5, 0); m.position.set(x, y, z); if (vac) m.material.uniforms.k.value.set('#7fb4ff'); this.body.add(m); this.flames.push({ m, r, solid }); };
    for (const i of s.items) { const p = PARTS[i.id]; if (p.kind === 'engine') { const y = i.y - i.h / 2 + 0.05; if (i.id === 'gannet') for (let q = 0; q < 4; q++) fl(Math.cos(q * 1.5708 + 0.78) * 0.95, Math.sin(q * 1.5708 + 0.78) * 0.95, y, 0.8); else fl(0, 0, y, i.r * 0.85, false, i.id !== 'heron'); }
      if (i.side.kettles && !s.kgone) for (let q = 0; q < i.side.kettles; q++) { const a = q / i.side.kettles * 6.2832; fl(Math.cos(a) * (i.r + 0.72), -Math.sin(a) * (i.r + 0.72), i.y - 2.95, 0.55, true); } }
    this.H = topOf(f.secs) - bottomOf(f.secs);
  }
  select(idx) {
    if (this.halo) { this.halo.removeFromParent(); this.halo = null; }
    const g = this.body && this.body.children.find(c => c.userData.idx === idx), it = this.items && this.items[idx]; if (!g || !it) return; const p = PARTS[it.id];
    this.halo = new T.Mesh(new T.CylinderGeometry(p.r * 1.07, p.r * 1.07, p.h, 28, 1, true), new T.MeshBasicMaterial({ color: 0x2a56c6, transparent: true, opacity: 0.32, side: T.DoubleSide, depthWrite: false })); g.add(this.halo);
  }
  pick(x, y) { const w = this.r.domElement.getBoundingClientRect(), r = new T.Raycaster(); r.setFromCamera(new T.Vector2((x - w.left) / w.width * 2 - 1, 1 - (y - w.top) / w.height * 2), this.cam); const h = r.intersectObject(this.body, true)[0]; if (!h) return -1; let o = h.object; while (o && o.userData.idx === undefined) o = o.parent; return o ? o.userData.idx : -1; }
  drop(e, f) {
    const g = new T.Group(); let n = [];
    if (e.sec) n.push([shipMesh([e.sec]), 0, 0, e.com, 0]);
    else { const it = f.design; let r = 1; for (const i of f.secs[0].items) if (i.side.kettles) r = i.r; for (let q = 0; q < e.kettles; q++) { const a = q / e.kettles * 6.2832, k = partMesh('kettle'), w = new T.Group(); k.position.y = e.y; w.add(k); n.push([w, Math.cos(a) * (r + 0.72), -Math.sin(a) * (r + 0.72), e.com, 1]); } }
    for (const [m, x, z, com, side] of n) {
      const h = new T.Group(), y = side ? e.y : e.sec.my; m.position.y = -y; h.add(m); const c = Math.cos(f.ang), s = Math.sin(f.ang), l = y - com; h.position.set(c * l + s * x, s * l - c * x, z); h.rotation.z = f.ang - Math.PI / 2; this.scene.add(h);
      const k = side ? 5 : 0; this.debris.push({ h, x: f.x + h.position.x, y: f.y + h.position.y, z, vx: f.vx - c * (side ? 2 : 4) + s * Math.sign(x) * (Math.abs(x) > 0.1 ? k : 0), vy: f.vy - s * (side ? 2 : 4) - c * Math.sign(x) * (Math.abs(x) > 0.1 ? k : 0), vz: side ? Math.sign(z) * (Math.abs(z) > 0.1 ? k : 0) : 0, w: side ? (Math.random() - 0.5) * 1.2 : 0.12, life: 25 });
    }
  }
  boom(f) { for (let i = 0; i < 150; i++) { const a = Math.random() * 6.28, z = Math.random() * 2 - 1, q = Math.sqrt(1 - z * z), v = 4 + Math.random() * 26; this.smoke.add(q * Math.cos(a), q * Math.sin(a), z, q * Math.cos(a) * v, q * Math.sin(a) * v, z * v, 2 + Math.random() * 4, 1, i % 3 ? 1.9 : 0.4); } this.ship.visible = false; }
  clear() { this.debris.forEach(d => this.scene.remove(d.h)); this.debris = []; this.smoke.clear(); this.ship.visible = true; this.last = null; this.canopy.userData.s = 0; }
  resize(w, h) { this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.scale); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 62 : 48; this.cam.updateProjectionMatrix(); }
  // Retina is lovely until it is not: if frames run long, drop render resolution a notch.
  pace(ms) { this.avg = this.avg ? this.avg * 0.95 + ms * 0.05 : ms; if (this.avg > 24) { if (++this.slow > 60 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale - 0.15); this.slow = 0; this.avg = 0; this.resize(this.w, this.h); } } else this.slow = Math.max(0, this.slow - 1); }
  render(f, dt, o = {}) {
    this.time += dt; const b = f.b, up = f.up, ca = Math.cos(up), sa = Math.sin(up), t = f.t, me = absPos(b, t), mx = me.x + f.x, my = me.y + f.y, cam = this.cam;
    // sunlight comes in slightly from the side so hulls and hills get shape
    const S = this.S.set(-mx, -my, 0).normalize(); S.z = 0.55; S.normalize();
    // camera orbits the ship; "up" is away from the ground
    this.sd += (this.dist - this.sd) * Math.min(1, dt * 9); const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), X = [sa, -ca], q = Math.sin(this.yaw) * cp, w = Math.cos(this.yaw) * cp, mid = o.yard ? 0 : -this.sd * 0.09;
    let px = (X[0] * q + ca * sp) * this.sd + ca * mid, py = (X[1] * q + sa * sp) * this.sd + sa * mid, pz = w * this.sd;
    if (b.amp) { const r = Math.hypot(f.x + px, f.y + py, pz), g = b.R + height(b, (f.x + px) / r, (f.y + py) / r, pz / r) + 1.2; if (r < g) { const k = g - r; px += (f.x + px) / r * k; py += (f.y + py) / r * k; } }
    if (this.shake > 0.01) { const k = this.shake * 0.25; px += (Math.random() - 0.5) * k; py += (Math.random() - 0.5) * k; }
    cam.position.set(px, py, pz); cam.up.set(ca, sa, 0); cam.lookAt(ca * mid, sa * mid, 0); cam.near = 0.3; cam.updateMatrixWorld();
    this.star.position.copy(cam.position); this.dome.position.copy(cam.position); this.disc.position.copy(cam.position).addScaledVector(S, 3e9); this.disc.scale.setScalar(9e8);
    // air belongs to this world, or to its parent if this world has none
    const setAir = (u, c) => { const p = c.i === b.i ? { x: 0, y: 0 } : absPos(c, t), qx = c.i === b.i ? f.x : mx - p.x, qy = c.i === b.i ? f.y : my - p.y; u.uC.value.set((qx + px) / c.R, (qy + py) / c.R, pz / c.R); u.uS.value.copy(S); if (u.uR) u.uR.value = c.R; if (c.atm) { u.uH.value = c.H / c.R; u.uTop.value = 1 + c.atm * 1.15 / c.R; u.uSky.value.fromArray(c.sky); u.uK.value = c.rho0 > 1 ? 0.34 : 0.2; } else { u.uK.value = 0; u.uSky.value.set(0, 0, 0); } };
    const A = b.atm ? b : BODIES[b.parent] && BODIES[b.parent].atm ? BODIES[b.parent] : null; this.dome.visible = !!A; if (A) { setAir(this.dome.material.uniforms, A); this.dome.material.uniforms.uK.value *= 3.2; }
    const near = b.amp > 0 && f.alt < b.R * 0.5; this.land.update(f, near); if (near) setAir(this.land.mat.uniforms, b);
    BODIES.forEach((c, i) => { const g = this.globe[i], p = i === b.i ? null : absPos(c, t); g.position.set(p ? p.x - mx : -f.x, p ? p.y - my : -f.y, 0); g.scale.setScalar(i === b.i && near ? c.R * 0.982 : c.R); g.visible = i !== 0 || b.i === 0 && f.r < 1e9; setAir(g.material.uniforms, c); });
    this.propsAt(f);
    this.pad.visible = b.i === HOME && f.alt < 40e3 && Math.abs(f.x) < 60e3 && f.y > 0; this.pad.position.set(-f.x, b.R + this.padH + 0.3 - f.y, 0);
    // light: dim at night, tinted by air
    let day = clamp((S.x * ca + S.y * sa) * 4 + 0.6, 0, 1); if (f.alt > b.R * 0.05) { const d = -(f.x * S.x + f.y * S.y); day = d > 0 && f.r * f.r - d * d < b.R * b.R ? 0 : 1; }
    const airy = b.atm ? Math.exp(-Math.max(0, f.alt) / b.H / 1.6) : 0; this.sun.intensity = 3.1 * day; this.sun.position.copy(S).multiplyScalar(110); this.hemi.position.set(ca, sa, 0); this.hemi.intensity = 0.55 + 1.5 * airy * day; if (b.sky) this.hemi.color.setRGB(...mix3([0.75, 0.78, 1], mix3(b.sky, [1, 1, 1], 0.45), airy)); this.hemi.groundColor.set(b.col).multiplyScalar(near ? 0.8 : 0.35);
    this.r.shadowMap.autoUpdate = true; this.sun.castShadow = f.agl < 400 || this.sd < 90;
    // ship
    const com = comOf(f.secs); this.ship.rotation.z = f.ang - Math.PI / 2; this.body.position.y = -com;
    const s = f.secs[0], rho = f.rho(), on = !f.dead && !o.yard; let F = 0;
    for (const m of this.flames) { const p = on && s.lit ? (m.solid ? (s.kf > 0 ? 1 : 0) : s.fuel > 0 ? f.thr : 0) : 0; m.m.visible = p > 0; if (!p) continue; F = Math.max(F, p); const L = (m.r * (7 + 5 * p) * (1 + 0.06 * Math.random())) * (0.5 + 0.5 * p), wide = 1 + (1 - Math.min(1, rho)) * 0.9; m.m.scale.set(wide, L, wide); m.m.material.uniforms.t.value = this.time; m.m.material.uniforms.p.value = 0.45 + 0.55 * p; }
    this.shake = on ? F * (0.25 + Math.min(1, rho)) * 0.6 + Math.min(1.5, f.heat * 1.4) : 0;
    const c = Math.cos(f.ang), n = Math.sin(f.ang), bl = s.y0 - com; this.glow.intensity = F * 260; this.glow.position.set(c * (bl - 3), n * (bl - 3), 0);
    const dx = this.last && this.last.b === b.i ? f.x - this.last.x : 0, dy = this.last && this.last.b === b.i ? f.y - this.last.y : 0; this.last = { x: f.x, y: f.y, b: b.i };
    if (Math.hypot(dx, dy) > 4000) this.smoke.clear();
    if (F && rho > 0.01 && dt) { const k = Math.min(4, Math.ceil(F * 2.4)); for (let i = 0; i < k; i++) { const j = (Math.random() - 0.5) * 2, near = f.agl < 25, v = near ? 26 : 10, a = Math.random() * 6.28, l = bl - 9 - Math.random() * 8, gy = -f.agl - (com - bottomOf(f.secs)) + 0.8; let x = c * l, y = n * l; if (near && -l > -gy) { x = ca * gy; y = sa * gy; }
      const tx = Math.cos(a) * v, tz = Math.sin(a) * v; this.smoke.add(x + j, y, j, near ? -sa * tx : f.vx * 0.05 + j * 4, near ? ca * tx + sa * 3 : f.vy * 0.05 + j * 4, near ? tz : j * 5, 2.6 + Math.random() * 2, 0.55 * Math.min(1, rho * 3), 0.86 + Math.random() * 0.14); } }
    if (on && f.heat > 0.25 && dt) for (let i = 0; i < 3; i++) { const v = f.speed || 1, L = topOf(f.secs) - s.y0; const x = f.vx / v, y = f.vy / v, j = (Math.random() - 0.5) * 2.4, l = Math.random() * L * 0.4; this.smoke.add(x * l - y * j, y * l + x * j, (Math.random() - 0.5) * 2.4, dx / dt - x * 40, dy / dt - y * 40, 0, 1 + 2 * f.heat, 0.5 * Math.min(1, f.heat * 1.5), 1.2 + 0.8 * Math.random()); }
    this.smoke.m.material.uniforms.h.value = this.h * this.r.getPixelRatio() / 2 / Math.tan(cam.fov * Math.PI / 360) * 2; this.smoke.m.material.uniforms.l.value = 0.25 + 0.75 * day; this.smoke.step(dt, dx, dy);
    for (const d of this.debris) { d.life -= dt; const r = Math.hypot(d.x, d.y), g = -b.mu / r ** 3; const rh = b.atm ? b.rho0 * Math.exp(-(r - b.R) / b.H) : 0, sp = Math.hypot(d.vx, d.vy), k = 1 / (1 + 0.0009 * rh * sp * dt); d.vx = (d.vx + g * d.x * dt) * k; d.vy = (d.vy + g * d.y * dt) * k; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.h.rotation.z += d.w * dt; d.h.position.set(d.x - f.x, d.y - f.y, d.z); if (r < b.R + groundAt(b, d.x, d.y) || f.warp > 0 && f.canRail() || d.life < 0) { d.life = -1; this.scene.remove(d.h); d.h.traverse(m => m.isMesh && m.geometry.dispose()); } } this.debris = this.debris.filter(d => d.life > 0);
    // parachute trails the airflow
    const K = this.canopy, want = f.chute === 2 && !f.landed && !f.dead ? (f.agl < 1200 ? 1 : 0.3) : 0; K.userData.s += (want - K.userData.s) * Math.min(1, dt * 3); K.visible = K.userData.s > 0.03 && !f.dead;
    if (K.visible) { const e = topOf(f.secs) - com, z = K.userData.s; K.scale.set(z, 0.4 + 0.6 * z, z); K.position.set(c * (e + 11 * (0.4 + 0.6 * z)), n * (e + 11 * (0.4 + 0.6 * z)), 0); K.rotation.z = f.ang - Math.PI / 2; }
    this.r.render(this.scene, cam);
  }
}
window.View = View; View.partMesh = partMesh; View.sideMesh = sideMesh;
})();
