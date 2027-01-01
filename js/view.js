// 3D view: worlds, sky, terrain, ships, exhaust. Everything is drawn relative to the ship so floats stay precise.
(function () {
'use strict';
const { BODIES, HOME, PARTS, noise, height, rawHeight, absPos, comOf, bottomOf, topOf, clamp, RUNWAY, dot, cross3, len, mul, add, unit, turnZ, spinAbout, square, toward, east, xyz, vxyz } = Sim;
const { partMesh, shipMesh } = Ship, T = THREE, V3 = T.Vector3;
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const Xax = new V3(1, 0, 0), Yax = new V3(0, 1, 0), Zax = new V3(0, 0, 1), Qa = new T.Quaternion(), Qb = new T.Quaternion(), Qv = new T.Quaternion(), Qw = new T.Quaternion(), M4 = new T.Matrix4(), vec = a => new V3(...a);
const pose = (q, nose, roof) => q.setFromRotationMatrix(M4.makeBasis(vec(cross3(nose, roof)), vec(nose), vec(roof)));   // ships point along y, roof along z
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
  callisto: [['#3f372f', -1], ['#5f5449', -0.2], ['#857768', 0.25], ['#cfc6b8', 1]],
  enceladus: [['#9fc3d2', -1], ['#cfe2ea', -0.3], ['#eaf3f6', 0.1], ['#ffffff', 1]],
  ceres: [['#4b4844', -1], ['#6c6863', -0.1], ['#8f8a83', 0.35], ['#c9c6c0', 1]],
  triton: [['#a98a80', -1], ['#cdb0a6', -0.25], ['#e0d0c8', 0.15], ['#f3ece8', 1]],
  pluto: [['#4a2a1c', -1], ['#8a5c42', -0.25], ['#c4a083', 0.1], ['#efe2d0', 1]],
  uranus: [['#9ed3da', 0], ['#addfe4', 0.5], ['#c0e9ec', 1]],
  neptune: [['#3f68bb', 0], ['#5585d2', 0.45], ['#79a5e6', 0.85], ['#b9d3f5', 1]],
  proxima: [['#ffb981', -1], ['#ff9a5c', 1]], barnard: [['#ffc493', -1], ['#ffa66c', 1]], trappist: [['#ff9d6a', -1], ['#ff7d45', 1]],
  proxd: [['#3a2c26', -1], ['#6b5246', -0.2], ['#8f7462', 0.2], ['#c4aa95', 1]],
  proxb: [['#4a2620', -1], ['#6f4a40', -0.3], ['#98705c', 0], ['#b4957e', 0.35], ['#ead3c0', 0.9]],
  barnd: [['#8c2f14', -1], ['#4a3029', -0.35], ['#6b4a3d', 0.1], ['#a17e6a', 1]],
  barnb: [['#4c3a2e', -1], ['#7a5f4a', -0.2], ['#a58668', 0.25], ['#d2b797', 1]],
  barnc: [['#57483c', -1], ['#86705d', -0.2], ['#b09880', 0.25], ['#ddcbb4', 1]],
  barne: [['#6b6058', -1], ['#98897c', -0.2], ['#c1b3a4', 0.25], ['#ece4d8', 1]],
  trapb: [['#c2451b', -1], ['#5c2a1f', -0.45], ['#46322d', -0.1], ['#6d5046', 0.3], ['#937468', 1]],
  trapc: [['#5a2c1a', -1], ['#8c4a2b', -0.25], ['#b36b41', 0.15], ['#dba274', 1]],
  trapd: [['#5b4a3c', -1], ['#8e7760', -0.2], ['#b79d80', 0.2], ['#e2cfb4', 1]],
  trape: [['#0c2430', -1], ['#12384a', -0.12], ['#23606c', -0.003], ['#a78f7c', 0], ['#5f5648', 0.002], ['#4d4a3a', 0.05], ['#6f6250', 0.2], ['#978471', 0.45], ['#eef1f4', 0.72]],
  trapf: [['#5f8299', -1], ['#8fb0c2', -0.25], ['#bfd3dc', 0.1], ['#eef5f7', 1]],
  trapg: [['#7e99a8', -1], ['#b2c6cf', -0.25], ['#d9e4e8', 0.15], ['#ffffff', 1]],
  traph: [['#8d8f98', -1], ['#c0c6cc', -0.25], ['#e3e8ea', 0.15], ['#ffffff', 1]],
  jupiter: [['#8f5a3c', 0], ['#c9966c', 0.25], ['#efe0c6', 0.5], ['#d9b48c', 0.75], ['#f6eee0', 1]],
  saturn: [['#b9995f', 0], ['#d8bd84', 0.4], ['#efdcae', 0.75], ['#f7ecca', 1]]
};
for (const k in PAL) PAL[k] = PAL[k].map(([c, h]) => [hex(c), h]);
function ground(b, h, x, y, z) {
  const p = PAL[b.id]; let q = b.amp ? h / b.amp : 0;
  if (b.gas) {                         // cloud bands, stirred by noise, with one big storm on Jupiter
    const w = z + noise(x * 3, y * 3, z * 9, 3) * 0.045 + noise(x * 6, y * 6, z * 11, 4) * 0.012; q = 0.5 + 0.5 * Math.sin(w * ({ jupiter: 26, uranus: 7, neptune: 12 }[b.id] || 19)) * (0.75 + 0.25 * noise(1, 2, z * 7, 5));
    let c = p[0][0]; for (let i = 1; i < p.length; i++) if (q > p[i - 1][1]) c = mix3(p[i - 1][0], p[i][0], clamp((q - p[i - 1][1]) / (p[i][1] - p[i - 1][1]), 0, 1));
    if (b.id === 'jupiter') { const d = Math.hypot((x + 0.2) * 1.0, (z + 0.36) * 2.1) + (y > 0 ? 9 : 0); c = mix3(c, hex('#b8492e'), clamp((0.2 - d) * 9, 0, 0.85)); }
    if (b.id === 'neptune') { const d = Math.hypot(x - 0.3, (z + 0.34) * 2.2) + (y > 0 ? 9 : 0); c = mix3(c, hex('#24427f'), clamp((0.17 - d) * 10, 0, 0.8)); } return c;
  }
  const n = noise(x * 90, y * 90, z * 90, 5) * 0.06 + noise(x * 9, y * 9, z * 9, 6) * 0.1;
  if (!(b.sea && h < 0)) q += b.sea ? Math.max(0, n * Math.min(1, q * 8)) : n;
  let c = p[0][0]; for (let i = 1; i < p.length; i++) if (q > p[i - 1][1]) c = mix3(p[i - 1][0], p[i][0], clamp((q - p[i - 1][1]) / (p[i][1] - p[i - 1][1]), 0, 1));
  if (b.sea && h >= 0) { const dry = clamp((0.34 - Math.abs(Math.abs(z) - 0.38)) * 4, 0, 1) * clamp(noise(x * 3, y * 3, z * 3, 77) * 2 + 0.1, 0, 1); c = mix3(c, hex('#c9a873'), dry * clamp(q * 60, 0, 1)); }
  if (b.id === 'pluto') { const d = Math.hypot(x - 0.2, (z - 0.12) * 1.25 + Math.abs(x - 0.2) * 0.5) + (y > 0 ? 9 : 0) + n * 0.4; c = mix3(c, hex('#f3e8d8'), clamp((0.42 - d) * 12, 0, 0.9)); }   // the pale plain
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
    uniforms: { ...airU(), uR: { value: 1 }, uGlow: { value: 0 }, uAmb: { value: 0 }, uTint: { value: new V3(1, 1, 1) }, uCl: { value: 0 }, uT: { value: 0 }, uLp: { value: new V3() }, uLd: { value: new V3(0, 1, 0) }, uLk: { value: new T.Vector3() }, uFp: { value: new V3() }, uFk: { value: 0 }, uO: { value: new V3() }, uSea: { value: 0 }, uLow: { value: 0 } }, vertexColors: true,
    vertexShader: LOGV + `varying vec3 vP,vN,vC; void main(){ vC=color; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: LOGF + AIR + `uniform float uR,uGlow,uAmb,uCl,uT,uFk; uniform vec3 uLp,uLd,uLk,uFp,uTint,uO; uniform float uSea,uLow; varying vec3 vP,vN,vC;
      float hs(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      float ns(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fb(vec3 p){ float a=.5,s=0.; for(int i=0;i<7;i++){ s+=a*ns(p); p=p*2.07+11.3; a*=.52; } return s; }
      // noise in metres that repeats every 2048 m, so it stays sharp however far from the middle of the world we are
      float nm(vec3 p,float s){ p/=s; float w=2048./s; vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); vec3 a=mod(i,w),b=mod(i+1.,w); return mix(mix(mix(hs(a),hs(vec3(b.x,a.yz)),f.x),mix(hs(vec3(a.x,b.y,a.z)),hs(vec3(b.xy,a.z)),f.x),f.y),mix(mix(hs(vec3(a.xy,b.z)),hs(vec3(b.x,a.y,b.z)),f.x),mix(hs(vec3(a.x,b.yz)),hs(b),f.x),f.y),f.z); }
      vec3 soil(vec3 c,float D){
        float far=smoothstep(26000.,9000.,D); if(far<=0.) return c; vec3 p=vP+uO; float big=nm(p,512.)*.55+nm(p,128.)*.45, mid=D<9000.?nm(p,32.):.5, sm=D<2200.?nm(p,8.):.5, fine=D<420.?mix(nm(p,2.),nm(p,.5),smoothstep(160.,40.,D)*.5):.5;
        mid=mix(.5,mid,smoothstep(9000.,4500.,D)); sm=mix(.5,sm,smoothstep(2200.,900.,D)); fine=mix(.5,fine,smoothstep(420.,140.,D));
        float grass=uSea*smoothstep(1.02,1.12,vC.g/max(vC.r,.001))*step(vC.b,vC.g);
        vec3 g=mix(c,vec3(.235,.195,.085),smoothstep(.44,.66,big*.55+mid*.45)*.78); g=mix(g,vec3(.028,.052,.017),smoothstep(.56,.68,mid*.35+big*.2+sm*.45)*.4); g*=.74+.28*sm+.24*fine;
        vec3 k=c*(.80+.14*big+.12*mid+.08*sm+.06*fine); return mix(c,mix(k,g,grass),far); }
      void main(){\n#include <logdepthbuf_fragment>
      vec3 n=normalize(vN); float D=length(vP); vec3 d=vP/D; float l=max(dot(n,uS),0.);
      vec3 base=uGlow>0.?vC:soil(vC,D); vec3 c=base*(uAmb+l*vec3(1.05,1.,.94)+mix(vec3(.05,.05,.09),uSky*.38,step(.001,uK)*smoothstep(-.1,.3,dot(normalize(uC+d*D/uR),uS))));
      if(uLk.x>0.){ vec3 q=uLp-vP; float r=length(q); q/=r; c+=vC*vec3(1.,.95,.86)*uLk.x*smoothstep(uLk.y,uLk.z,dot(-q,uLd))*max(dot(n,q),0.)/max(r,4.); }
      if(uFk>0.){ vec3 q=uFp-vP; float r=length(q); c+=vC*vec3(1.,.62,.32)*uFk*max(dot(n,q/r),0.)/max(r*r,60.); }
      float sea=step(vC.r*1.9,vC.b)*step(.001,uK)*step(vC.r,.2); c+=sea*pow(max(dot(reflect(d,n),uS),0.),40.)*vec3(1.,.9,.75)*.5;
      if(uCl>0.){ vec3 q=normalize(uC+d*D/uR)+40.; vec3 w=q*vec3(5.,5.,9.); w+=2.2*fb(w*.6+uT); float k=smoothstep(.46,.63,fb(w*1.7)); c=mix(c,vec3(.97,.98,1.)*(.06+.98*pow(l,.8)),k*uCl*.94); }
      vec4 a=air(d,D/uR); if(uLow>0.){ float hz=(1.-exp(-D/6500.))*uLow*.66; a.rgb=mix(a.rgb,vec3(.70,.78,.88)*(.05+.95*smoothstep(-.12,.25,dot(normalize(uC),uS))),hz*(1.-a.a)); a.a=1.-(1.-a.a)*(1.-hz); } c=mix(c*uTint,a.rgb*mix(vec3(1.),uTint,.6),a.a); gl_FragColor=vec4(mix(c,vC,uGlow),1.); }`
  });
}

// The light of each star. Red dwarfs shine like a warm lamp.
const glowOf = b => { const s = BODIES[b.star]; return s.i ? mix3([1, 1, 1], hex(s.col), 0.5) : [1, 1, 1]; };

// ---------- Nested terrain grids around the ship ----------
const N = 40;
class Land {
  constructor(scene) {
    this.scene = scene; this.mat = landMat(); this.lv = []; this.B = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; this.turns = 0;
    for (let i = 0; i < 18; i++) {
      const g = new T.BufferGeometry(), n = (N + 1) ** 2;
      for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
      g.setIndex(new T.BufferAttribute(new Uint16Array(N * N * 6), 1).setUsage(T.DynamicDrawUsage));
      const m = new T.Mesh(g, this.mat); m.frustumCulled = false; m.visible = false; scene.add(m); this.lv.push({ m, key: '', hole: '' });
    }
  }
  fill(L, b, c, su, sz) {
    const W = N + 3, R = b.R, h = this.tmp || (this.tmp = new Float64Array(W * W * 3)), H = this.th || (this.th = new Float64Array(W * W));
    const B = this.B, go = (x, y, w) => [B[0][0] * x + B[1][0] * y + B[2][0] * w, B[0][1] * x + B[1][1] * y + B[2][1] * w, B[0][2] * x + B[1][2] * y + B[2][2] * w];   // the grid's own equator can lie anywhere on the globe
    const a0 = su / R, z0 = sz / R, [ox, oy, oz] = mul(go(Math.cos(z0) * Math.cos(a0), Math.cos(z0) * Math.sin(a0), Math.sin(z0)), R);
    for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++, k++) {
      const a = (su + (i - 1 - N / 2) * c) / R, z = (sz + (j - 1 - N / 2) * c) / R, q = Math.cos(z), [x, y, w] = go(q * Math.cos(a), q * Math.sin(a), Math.sin(z)), e = height(b, x, y, w); H[k] = e;
      h[k * 3] = x * (R + e) - ox; h[k * 3 + 1] = y * (R + e) - oy; h[k * 3 + 2] = w * (R + e) - oz;
    }
    const P = L.m.geometry.attributes.position.array, M = L.m.geometry.attributes.normal.array, C = L.m.geometry.attributes.color.array;
    for (let j = 0, o = 0; j <= N; j++) for (let i = 0; i <= N; i++, o += 3) {
      const k = (j + 1) * W + i + 1, k3 = k * 3, l = k3 - 3, r = k3 + 3, u = (k - W) * 3, d = (k + W) * 3;
      const ax = h[r] - h[l], ay = h[r + 1] - h[l + 1], az = h[r + 2] - h[l + 2], bx = h[d] - h[u], by = h[d + 1] - h[u + 1], bz = h[d + 2] - h[u + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const X = h[k3] + ox, Y = h[k3 + 1] + oy, Z = h[k3 + 2] + oz;
      const s = (nx * X + ny * Y + nz * Z < 0 ? -1 : 1) / Math.hypot(nx, ny, nz), rr = Math.hypot(X, Y, Z);
      P[o] = h[k3]; P[o + 1] = h[k3 + 1]; P[o + 2] = h[k3 + 2]; M[o] = nx * s; M[o + 1] = ny * s; M[o + 2] = nz * s;
      let e = H[k]; if (b.sea && e <= 0) e = rawHeight(b, X / rr, Y / rr, Z / rr);
      const q = ground(b, e, X / rr, Y / rr, Z / rr); C[o] = q[0]; C[o + 1] = q[1]; C[o + 2] = q[2];
    }
    for (const k of ['position', 'normal', 'color']) L.m.geometry.attributes[k].needsUpdate = true;
    L.ox = ox; L.oy = oy; L.oz = oz; L.c = c; L.su = su; L.sz = sz; L.b = b.i;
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
    const u = f.up; if (Math.abs(dot(u, this.B[2])) > 0.25) { const n = square([0, 0, 1], u); this.B = Math.abs(u[2]) < 0.2 ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : [u, cross3(n, u), n]; this.turns++; budget = 99; }
    const s = Math.atan2(dot(u, this.B[1]), dot(u, this.B[0])) * b.R, sz0 = Math.asin(clamp(dot(u, this.B[2]), -1, 1)) * b.R;
    for (let i = this.lv.length - 1; i >= 0; i--) {     // coarse first, so the horizon is never missing
      const L = this.lv[i], c = base * 2 ** i; L.on = i >= lo && c * N / 2 < b.R * 1.15; if (!L.on) { L.m.visible = false; continue; }
      const su = Math.round(s / (2 * c)) * 2 * c, sz = Math.round(sz0 / (2 * c)) * 2 * c, key = [b.i, this.turns, su, sz].join();
      if (L.key !== key && budget-- > 0) { this.fill(L, b, c, su, sz); L.key = key; L.hole = ''; }
      L.m.visible = L.key !== '' && L.b === b.i;
    }
    for (const L of this.lv) { if (!L.on || !L.m.visible) continue; const h = prev ? prev.key + prev.c : '-'; if (L.hole !== h) { this.index(L, prev); L.hole = h; } prev = L; L.m.position.set(L.ox - f.x, L.oy - f.y, L.oz - f.z); }
  }
}

// ---------- Pad, courier and flags (rockets themselves are in ship.js) ----------
const M = {}; const std = (c, r = 0.55, m = 0.05, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
Object.assign(M, { red: std('#d3273e', 0.42), white: std('#f6f4ee', 0.5), blue: std('#2a56c6', 0.45), ink: std('#27304f', 0.6), metal: std('#aeb6c6', 0.35, 0.45), dark: std('#4a4f63', 0.5, 0.4), glass: std('#17304a', 0.12, 0.3), ply: std('#cf9f66', 0.8), char: std('#5b4038', 0.95), canopy: std('#d3273e', 0.8, 0, { side: T.DoubleSide }), canopy2: std('#f6f4ee', 0.8, 0, { side: T.DoubleSide }) });
const cyl = (r1, r2, h, m, y = 0, s = 28, open) => { const q = new T.Mesh(new T.CylinderGeometry(r1, r2, h, s, 1, !!open), m); q.position.y = y; return q; };
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const q = new T.Mesh(new T.BoxGeometry(w, h, d), m); q.position.set(x, y, z); return q; };
const lathe = (pts, m, s = 28) => (pts[0][1] > pts[pts.length - 1][1] && (pts = [...pts].reverse()), 0) || new T.Mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), s), m);
// The striped band is the ship's livery: airmail red, white and blue chevrons.
function band(r, y, h = 0.34) {
  if (!M.air) { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#f6f4ee'; x.fillRect(0, 0, 128, 32); [['#d3273e', 0], ['#2a56c6', 64], ['#d3273e', 128]].forEach(([k, o]) => { x.fillStyle = k; x.beginPath(); x.moveTo(o, 32); x.lineTo(o + 30, 32); x.lineTo(o + 46, 0); x.lineTo(o + 16, 0); x.fill(); x.beginPath(); x.moveTo(o - 128, 32); x.lineTo(o - 98, 32); x.lineTo(o - 82, 0); x.lineTo(o - 112, 0); x.fill(); }); const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.x = 5; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; M.air = std('#ffffff', 0.5, 0, { map: t }); }
  return cyl(r * 1.012, r * 1.012, h, M.air, y, 28, true);
}
function courier() {                    // a post courier: round helmet, red satchel
  const g = new T.Group(), s = M.white, limb = (x, y, r, l, m) => { const j = new T.Group(); j.position.set(x, y, 0); j.add(cyl(r, r * 0.85, l, m, -l / 2, 14)); const e = new T.Mesh(new T.SphereGeometry(r * 1.25, 14, 10), M.ink); e.position.set(0, -l, 0.03); j.add(e); g.add(j); return j; };
  const body = cyl(0.27, 0.24, 0.6, s, 1.12, 20), head = new T.Mesh(new T.SphereGeometry(0.27, 24, 18), s), visor = new T.Mesh(new T.SphereGeometry(0.25, 24, 18), M.glass); head.position.y = 1.62; visor.position.set(0, 1.62, 0.075); visor.scale.set(0.88, 0.76, 0.95);
  g.add(body, head, visor, band(0.262, 1.3, 0.12), box(0.42, 0.52, 0.2, M.ink, 0, 1.18, -0.3)); const bag = box(0.16, 0.3, 0.36, M.red, 0.34, 0.86, 0.02), flap = box(0.17, 0.12, 0.38, M.white, 0.342, 0.97, 0.02), strap = box(0.05, 0.86, 0.02, M.red, 0, 1.12, 0.268); strap.rotation.z = 0.75; g.add(bag, flap, strap);
  g.userData.limb = [limb(-0.13, 0.82, 0.12, 0.72, s), limb(0.13, 0.82, 0.12, 0.72, s), limb(-0.33, 1.36, 0.09, 0.58, s), limb(0.33, 1.36, 0.09, 0.58, s)]; g.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return g;
}
function flagMesh() { const g = new T.Group(); g.add(cyl(0.03, 0.03, 2.6, M.metal, 1.3, 8)); const q = box(1.1, 0.73, 0.02, M.flag ||= std('#ffffff', 0.75, 0, { map: Flag.tex }), 0.57, 2.16, 0); g.add(q, box(1.1, 0.03, 0.03, M.metal, 0.57, 2.54, 0)); g.traverse(k => { if (k.isMesh) k.castShadow = true; }); return g; }
// a red post box with a column of light above it, so it can be found from far off
function boxMesh() { const g = new T.Group(), red = std('#d3273e', 0.35, 0.1), dark = std('#1a1c20', 0.6), white = std('#f4f1ea', 0.5), ray = cyl(0.35, 0.35, 90, new T.MeshBasicMaterial({ color: '#ff6a78', transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false }), 46.6, 12, true); g.add(ray, cyl(0.34, 0.34, 1.25, red, 0.78), cyl(0.38, 0.38, 0.16, dark, 0.08), cyl(0.4, 0.4, 0.07, red, 1.42), cyl(0.16, 0.38, 0.12, red, 1.51), box(0.36, 0.06, 0.05, dark, 0, 1.2, 0.33), box(0.24, 0.2, 0.03, white, 0, 0.9, 0.335)); g.traverse(k => { if (k.isMesh && k !== ray) k.castShadow = true; }); return g; }
// ---------- Exhaust + smoke ----------
const flameMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { w: { value: 1 }, t: { value: 0 }, p: { value: 1 }, k: { value: new T.Color('#ffb36b') } },
  vertexShader: LOGV + 'uniform float w;varying vec2 u;varying float f; void main(){u=uv; vec3 q=position; q.xz*=1.+(w-1.)*sqrt(-q.y); vec4 m=modelViewMatrix*vec4(q,1.); f=abs(dot(normalize(normalMatrix*normal),normalize(m.xyz))); gl_Position=projectionMatrix*m;\n#include <logdepthbuf_vertex>\n}',
  fragmentShader: LOGF + 'uniform float t,p;uniform vec3 k;varying vec2 u;varying float f; void main(){\n#include <logdepthbuf_fragment>\n float y=1.-u.y,h=min(1.,p*1.6); float n=sin(y*31.-t*46.+sin(u.x*25.)*1.6)*.5+.5,n2=sin(y*13.-t*31.+sin(u.x*12.6+t*9.)*2.)*.5+.5; float d=pow(max(0.,sin(y*46.)),6.)*exp(-y*7.)*h; float e=pow(f,1.2); float a=pow(1.-y,1.5)*e*(.72+.16*n+.18*n2)*smoothstep(0.,.02,y+.012); vec3 hot=mix(k,vec3(1.,.9,.66),.72); vec3 c=mix(hot,k,smoothstep(.02,.34,y)); c=mix(c,k*vec3(.85,.5,.42),smoothstep(.35,1.,y)); gl_FragColor=vec4((c*a*1.05+hot*d*e*.6)*(.35+.65*p),1.);}' });
class Smoke {
  constructor(scene, n = 2600) {
    this.n = n; this.i = 0; this.pos = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.d = new Float32Array(n * 4); this.c = new Float32Array(n * 4).fill(1); this.k = new Float32Array(n * 6);      // d: size, alpha, -, shade. c: colour, softness. k: age, life, first alpha, growth, rise, drag
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('d', new T.BufferAttribute(this.d, 4)); g.setAttribute('c', new T.BufferAttribute(this.c, 4));
    this.m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 }, l: { value: 1 }, s: { value: new V3(0, 1, 0) }, gp: { value: new V3() }, gk: { value: 0 }, gr: { value: 30 } },
      vertexShader: LOGV + 'attribute vec4 d,c;uniform float h;varying vec2 q;varying float w;varying vec4 k;varying vec3 e; void main(){q=d.yw;k=c; w=float(gl_VertexID)*7.13; vec4 m=modelViewMatrix*vec4(position,1.); e=m.xyz; q.x*=smoothstep(.5,1.5,-m.z/max(d.x,.01)); gl_Position=projectionMatrix*m; gl_PointSize=d.y>0.?min(700.,d.x*h/-m.z):0.;\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: LOGF + 'uniform float l,gk,gr;uniform vec3 s,gp;varying vec2 q;varying float w;varying vec4 k;varying vec3 e; float hs(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.85);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);} void main(){\n#include <logdepthbuf_fragment>\n vec2 p=gl_PointCoord*2.-1.; float m=ns(p*2.2+w)*.62+ns(p*5.3+w)*.38; float r=dot(p,p)+(m-.5)*1.1*(1.-k.w*.5); if(r>1.||dot(p,p)>1.)discard; vec3 n=normalize(vec3(p.x+(m-.5)*1.3,-p.y+(ns(p*3.1-w)-.5)*1.3,.75)); float g=smoothstep(-.35,.9,dot(n,s)); vec3 c=q.y>1.?mix(vec3(1.,.35,.12),vec3(1.,.9,.6),q.y-1.):mix(vec3(.5,.52,.58),vec3(1.,.975,.94),g)*q.y*l*k.rgb+k.rgb*vec3(1.6,.62,.2)*gk*exp(-distance(e,gp)/gr)*(.45+.55*g); gl_FragColor=vec4(c,q.x*smoothstep(1.,mix(.62,.05,k.w),r)*smoothstep(1.,.7,dot(p,p))); }' }));
    this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m);
  }
  // o: { c: [r, g, b], soft: 0..1, life: s, grow: how many times its size it reaches, rise: m/s2, drag }
  add(x, y, z, vx, vy, vz, size, a, shade, o) { const i = this.i = (this.i + 1) % this.n; this.c.set(o?.c || [1, 1, 1], i * 4); this.c[i * 4 + 3] = o?.soft || 0; this.k.set(o ? [0, o.life || 5, a, o.grow || 3, o.rise || 0, o.drag ?? 1.3] : [0, 0, a, 0, 0, 1.3], i * 6); this.pos.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.d.set([size, a, 1, shade], i * 4); }
  step(dt, dx, dy, dz = 0, U = [0, 1, 0]) {
    const K = this.k; for (let i = 0; i < this.n; i++) { const a = i * 4; if (this.d[a + 1] <= 0) continue; const j = i * 3, k = i * 6, f = Math.exp(-K[k + 5] * dt);
      if (K[k + 1]) {      // swells fast, then hangs in the air and thins out
        const t = K[k] += dt, L = K[k + 1], g = K[k + 4] * dt; if (t >= L) { this.d[a + 1] = 0; continue; } this.v[j] = this.v[j] * f + U[0] * g; this.v[j + 1] = this.v[j + 1] * f + U[1] * g; this.v[j + 2] = this.v[j + 2] * f + U[2] * g;
        this.pos[j] += this.v[j] * dt - dx; this.pos[j + 1] += this.v[j + 1] * dt - dy; this.pos[j + 2] += this.v[j + 2] * dt - dz; const b = L * 0.3; this.d[a] *= (1 + (K[k + 3] - 1) * (1 - Math.exp(-t / b))) / (1 + (K[k + 3] - 1) * (1 - Math.exp(-(t - dt) / b))); this.d[a + 1] = Math.max(1e-4, K[k + 2] * Math.min(1, t / 0.12) * Math.min(1, (1 - t / L) * 1.7)); continue;
      }
      this.v[j] *= f; this.v[j + 1] *= f; this.v[j + 2] *= f; this.pos[j] += this.v[j] * dt - dx; this.pos[j + 1] += this.v[j + 1] * dt - dy; this.pos[j + 2] += this.v[j + 2] * dt - dz; this.d[a] += this.d[a] * 0.55 * dt; this.d[a + 1] -= dt * 0.12; if (this.d[a + 3] > 1) this.d[a + 3] = Math.max(0.5, this.d[a + 3] - dt * 1.2); }
    this.g.attributes.position.needsUpdate = this.g.attributes.d.needsUpdate = this.g.attributes.c.needsUpdate = true;
  }
  clear() { this.d.fill(0); }
}

class View {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    r.setClearColor(0x07070f); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.info.autoReset = true; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; this.skies = Ship.skies(r);
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(50, 1, 0.3, 4e12);
    this.yaw = 0.35; this.pitch = 0.1; this.dist = 34; this.sd = 34; this.scale = 1; this.slow = 0;
    this.sun = new T.DirectionalLight(0xfff1dc, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.12;
    const c = this.sun.shadow.camera; c.left = c.bottom = -85; c.right = c.top = 85; c.near = 1; c.far = 700;
    this.hemi = new T.HemisphereLight(0xffffff, 0x886666, 1); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.wx = Weather.NONE; this.zap = 0; this.rain = this.drops(); this.scene.add(this.rain);
    this.stars(); this.sky(); this.globes(); this.land = new Land(this.scene); this.padSite(); this.scatter();
    this.ship = new T.Group(); this.scene.add(this.ship); this.smoke = new Smoke(this.scene); this.debris = []; this.time = 0; this.S = new V3();
    this.near = new Map(); this.man = courier(); this.man.visible = false; this.scene.add(this.man); this.flags = []; this.poles = []; this.flames = []; this.glow = new T.PointLight(0xffa050, 0, 260); this.scene.add(this.glow); this.beam = new T.SpotLight(0xfff3dc, 0, 900, 0.5, 0.6, 1); this.wash = new T.PointLight(0xdfe9ff, 0, 400, 1); this.beam.visible = this.wash.visible = false; this.floods = [-1, 1].map(() => new T.PointLight(0xffdcae, 0, 120, 1)); this.scene.add(this.beam, this.beam.target, this.wash); 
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
  // the stars you can fly to, each in its real direction. From out there the Sun is one of them.
  farStars(f, b, rot, cam) {
    const S = Sim.STARS; if (!this.beacon) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(S.length * 3), 3)); const c = new Float32Array(S.length * 3); S.forEach((s, i) => c.set(mix3([1, 1, 1], hex(s.col), 0.6), i * 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); this.beacon = new T.Points(g, new T.PointsMaterial({ size: 4.5, sizeAttenuation: false, vertexColors: true, depthTest: false, depthWrite: false })); this.beacon.frustumCulled = false; this.beacon.renderOrder = -9; this.scene.add(this.beacon); }
    const P = this.beacon.geometry.attributes.position, here = add(BODIES[b.star].gal, f.trip ? f.trip.x > f.trip.D / 2 ? mul(f.trip.dir, f.trip.x - f.trip.D) : mul(f.trip.dir, f.trip.x) : [0, 0, 0]); S.forEach((s, i) => { const d = add(s.gal, here, -1), l = len(d); P.setXYZ(i, ...(l < 1e13 || !f.trip && s.i === b.star ? [0, 0, 0] : rot(mul(d, 1e3 / l)))); }); P.needsUpdate = true; this.beacon.position.copy(cam.position);
  }
  sky() {
    this.dome = new T.Mesh(new T.SphereGeometry(100, 24, 16), new T.ShaderMaterial({ side: T.BackSide, blending: T.CustomBlending, depthTest: false, depthWrite: false, uniforms: { ...airU(), uCov: { value: 0 }, uHi: { value: 1 }, uAt: { value: new T.Vector2() }, uE: { value: new V3() }, uN: { value: new V3() }, uLit: { value: 1 }, uThru: { value: 1 }, uFl: { value: 0 } },   // not flagged transparent, so it paints before the ship and land
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: AIR + `varying vec3 d; uniform float uCov,uHi,uLit,uFl,uThru; uniform vec2 uAt; uniform vec3 uE,uN;
      float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*ns(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); vec4 c=air(v,1e9);
        if(uCov>0.&&uHi>0.){ vec3 U=normalize(uC); float m=dot(v,U); if(m>.012){                       // a flat sheet of cloud overhead (uHi is how far up, in km)
          vec2 g=vec2(dot(v,uE),dot(v,uN)),p=(uAt+g*uHi/m)*.42; float n=fb(p),k=smoothstep(.0,.2,n-(.74-.62*uCov)),deep=smoothstep(.1,.55,n-(.74-.62*uCov)),far=smoothstep(.012,.12,m);
          float edge=fb(p+normalize(vec2(dot(uS,uE),dot(uS,uN))+1e-4)*.16)-n, sun=pow(max(dot(v,uS),0.),18.);
          vec3 w=mix(vec3(1.,.99,.97),vec3(.56,.60,.66),clamp(deep*.75+uCov*.35-edge*1.6,0.,1.))*(.05+.95*uLit)+vec3(1.,.85,.62)*sun*.35*(1.-deep)*uLit+uFl*vec3(.7,.75,1.);
          w=mix(mix(c.rgb,vec3(.66,.70,.75)*(.05+.95*uLit),uCov*.7),w,far); k*=mix(uCov*uCov,1.,far)*uThru; c=vec4(mix(c.rgb,w,k),max(c.a,k)); }
        else c.rgb=mix(c.rgb,vec3(.66,.70,.75)*(.05+.95*uLit),uCov*uCov*.7*uThru); }
        gl_FragColor=c; }` }));
    this.dome.renderOrder = -5; this.dome.frustumCulled = false; this.scene.add(this.dome);
  }
  drops() {                             // rain: streaks in a box around the camera
    const n = 3200, p = new Float32Array(n * 6), g = new T.BufferGeometry(); this.fall = Array.from({ length: n }, () => [Math.random() * 60 - 30, Math.random() * 40, Math.random() * 60 - 30, 0.8 + Math.random() * 0.5]); g.setAttribute('position', new T.BufferAttribute(p, 3));
    const m = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#c9d6e2', transparent: true, opacity: 0.42, depthWrite: false })); m.frustumCulled = false; m.visible = false; return m;
  }
  weather(f, dt, U, day) {              // clouds overhead, rain below them, and lightning. Returns how much light is left
    const w = f.body === HOME && this.dome.visible ? this.wx : Weather.NONE, u = this.dome.material.uniforms, h = f.alt, low = h < Weather.BASE, E = east(U), N = cross3(U, E), k = low ? clamp((Weather.BASE - h) / 300, 0, 1) : 0;
    u.uCov.value = w.cov; u.uHi.value = low ? Math.max(0.12, (Weather.BASE - h) / 1e3) : 0; u.uE.value.set(...E); u.uN.value.set(...N); const p = f.b.i === HOME ? Sim.siteOf(f.here) : [0, 0]; u.uAt.value.set(this.time * 0.006 + p[0] / 1e3 * Math.sign(E[0] || 1), p[1] / 1e3 * Math.sign(N[2] || 1)); u.uLit.value = day * (1 - 0.45 * w.rain); u.uThru.value = k;
    if (w.storm > 0.5 && k > 0 && dt && !this.calm) { this.zap = Math.max(0, this.zap - dt * 3.5); if (Math.random() < dt * 0.09) { this.zap = 1; this.onZap?.(0.6 + Math.random() * 3.5); } } else this.zap = 0; u.uFl.value = this.zap * 0.6;
    const r = this.rain, wet = w.rain * k; r.visible = wet > 0.02;
    if (r.visible) { const a = r.geometry.attributes.position, c = this.cam.position, n = Math.round(this.fall.length * wet); r.position.copy(c); r.quaternion.setFromUnitVectors(Yax, vec(U)); for (let i = 0; i < n; i++) { const q = this.fall[i]; q[1] -= 24 * q[3] * dt; if (q[1] < -20) q[1] += 40; const y = q[1] > 20 ? q[1] - 40 : q[1]; a.setXYZ(i * 2, q[0], y, q[2]); a.setXYZ(i * 2 + 1, q[0] + 0.05, y + 0.75 * q[3], q[2]); } a.needsUpdate = true; r.geometry.setDrawRange(0, n * 2); r.material.opacity = 0.42 * (0.25 + 0.75 * day); }
    this.wet = wet; return 1 - (0.86 + 0.08 * w.rain) * w.cov ** 2 * k;
  }
  globes() {
    this.globe = BODIES.map(b => {
      const g = new T.SphereGeometry(1, b.i === HOME ? 200 : b.gas ? 160 : b.star ? 84 : b.i > 3 ? 100 : 128, b.i === HOME ? 128 : b.gas ? 110 : b.star ? 56 : b.i > 3 ? 66 : 84), p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = rawHeight(b, x, y, z), k = 1 + Math.max(b.sea ? 0 : -9e9, h) / b.R; c.set(ground(b, h, x, y, z), i * 3); p.setXYZ(i, x * k, y * k, z * k); }
      g.setAttribute('color', new T.BufferAttribute(c, 3)); if (b.amp) g.computeVertexNormals();
      const m = new T.Mesh(g, landMat()); m.material.uniforms.uGlow.value = b.parent < 0 ? 1 : 0; m.material.uniforms.uTint.value.set(...glowOf(b)); m.scale.setScalar(b.R); m.frustumCulled = false; this.scene.add(m);
      if (b.rings) { const a = b.rings[0] / b.R, e = b.rings[1] / b.R, n = 90, q = new T.RingGeometry(a, e, 180, n), k = q.attributes.position, d = new Float32Array(k.count * 4); for (let i = 0; i < k.count; i++) { const u = (Math.hypot(k.getX(i), k.getY(i)) - a) / (e - a), w = 0.75 + 0.25 * noise(u * 40, 1, 2, 9), gap = u > 0.68 && u < 0.76 ? 0.04 : 1; d.set([0.88 * w, 0.78 * w, 0.6 * w, gap * (u < 0.25 ? 0.25 + u : 0.85) * (0.7 + 0.3 * noise(u * 90, 3, 1, 4))], i * 4); } q.setAttribute('color', new T.BufferAttribute(d, 4)); const o = new T.Mesh(q, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false })); o.frustumCulled = false; m.add(o); }
      return m;
    });
  }
  padSite() {
    const g = this.pad = new T.Group(), con = std('#a7a59f', 0.95), dark = std('#ffffff', 0.95), steel = std('#8d959c', 0.6, 0.35), rust = std('#7a4a3a', 0.8), wall = std('#e6e4de', 0.85), rs = m => { m.receiveShadow = true; m.userData.flat = 1; return m; };
    // scorched, tracked concrete for the ramp and the flame trench, and old iron
    const grit = (c, wheels) => { const q = document.createElement('canvas'), W = q.width = 256, H = q.height = wheels ? 1024 : 256, x = q.getContext('2d'); let sd = 11; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647; x.fillStyle = c; x.fillRect(0, 0, W, H);
      for (let i = 0; i < H / 3; i++) { const X = R() * W, Y = R() * H, r = 8 + R() * 60, k = x.createRadialGradient(X, Y, 0, X, Y, r), o = R() < 0.65 ? '30,26,22' : '190,182,168', a = R() * 0.16; k.addColorStop(0, `rgba(${o},${a})`); k.addColorStop(1, `rgba(${o},0)`); x.fillStyle = k; x.fillRect(X - r, Y - r, 2 * r, 2 * r); }
      if (wheels) { for (const X of [34, 62, 178, 206]) for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(26,23,20,${0.05 + R() * 0.07})`; x.fillRect(X + R() * 8, 0, 8 + R() * 10, H); } x.fillStyle = 'rgba(30,27,24,.45)'; for (let y = 0; y < H; y += 64) x.fillRect(0, y, W, 1.6); x.fillRect(127, 0, 2, H); }
      for (let i = 0; i < H * 8; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '16,14,12' : '236,230,218'},${R() * 0.16})`; x.fillRect(R() * W, R() * H, 1.5, 1.5); } const t = new T.CanvasTexture(q); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }, iron = std('#5a5552', 0.75, 0.35);
    this.slabs = new T.Group(); this.slabs.userData.door = 'pad'; g.add(this.slabs); const slab = (() => { const c = document.createElement('canvas'), n = c.width = c.height = 1024, x = c.getContext('2d'); let sd = 5; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, blot = (X, Y, r, col) => { const q = x.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); x.fillStyle = q; x.fillRect(X - r, Y - r, 2 * r, 2 * r); };
      x.fillStyle = '#a39f96'; x.fillRect(0, 0, n, n); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { x.fillStyle = `rgba(${R() < 0.5 ? '60,54,46' : '225,220,208'},${R() * 0.13})`; x.fillRect(i * 64, j * 64, 64, 64); }
      for (let i = 0; i < 240; i++) blot(R() * n, R() * n, 14 + R() * 90, `rgba(${R() < 0.7 ? '74,62,48' : '210,204,190'},${0.05 + R() * 0.13})`); for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(50,44,38,${0.1 + R() * 0.16})`; x.lineWidth = 0.7 + R() * 2; x.beginPath(); let X = R() * n, Y = R() * n, a = R() * 7; x.moveTo(X, Y); for (let k = 0; k < 7; k++) { a += (R() - 0.5) * 1.3; X += Math.cos(a) * 14; Y += Math.sin(a) * 14; x.lineTo(X, Y); } x.stroke(); }
      x.fillStyle = 'rgba(48,44,40,.38)'; for (let i = 1; i < 16; i++) { x.fillRect(i * 64 - 1, 0, 1.6, n); x.fillRect(0, i * 64 - 1, n, 1.6); } blot(512, 512, 330, 'rgba(38,33,29,.62)'); blot(512, 620, 260, 'rgba(24,21,19,.55)'); for (let i = 0; i < 70; i++) { const a = R() * 7, d = 60 + R() * 260; x.strokeStyle = `rgba(28,24,21,${R() * 0.16})`; x.lineWidth = 3 + R() * 12; x.beginPath(); x.moveTo(512 + Math.cos(a) * 50, 512 + Math.sin(a) * 50); x.lineTo(512 + Math.cos(a) * d, 512 + Math.sin(a) * d); x.stroke(); }
      x.strokeStyle = 'rgba(214,170,52,.75)'; x.lineWidth = 3; x.beginPath(); x.arc(512, 512, 250, 0, 7); x.stroke(); for (let i = 0; i < 12000; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '20,18,16' : '240,236,226'},${R() * 0.16})`; x.fillRect(R() * n, R() * n, 1.6, 1.6); }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const m = new T.Mesh(new T.CircleGeometry(62, 8).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: t, roughness: 0.93 })); m.position.y = 0.012; return m; })();
    this.slabs.add(rs(cyl(62, 74, 3, con, -1.5, 8)), rs(slab), rs(box(16, 0.1, 62, Object.assign(dark, { map: grit('#77746d', 1) }), 0, -0.025, 18)), rs(box(9, 0.12, 9, Object.assign(std('#ffffff', 1), { map: grit('#35322f', 0) }), 0, -0.01, 0)));
    for (const [x, z] of [[-6, -6], [6, -6], [6, 6], [-6, 6]]) g.add(box(2, 0.35, 2, iron, x, 0.18, z), box(1.2, 1.1, 1.2, iron, x, 0.7, z), box(1.5, 0.18, 1.5, iron, x, 1.25, z));     // hold-down posts
    const lattice = (h, w, m, step) => { const t = new T.Group(); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) t.add(box(0.5, h, 0.5, m, x * w, h / 2, z * w)); for (let y = 0; y < h; y += step) for (const k of [-1, 1]) { t.add(box(w * 2, 0.3, 0.3, m, 0, y, k * w), box(0.3, 0.3, w * 2, m, k * w, y, 0)); const l = Math.hypot(w * 2, step), a = Math.atan2(w * 2, step), d = box(0.22, l, 0.22, m, 0, y + step / 2, k * w), e = box(0.22, l, 0.22, m, k * w, y + step / 2, 0); d.rotation.z = a * k; e.rotation.x = a * k; t.add(d, e); } return t; };
    this.tower = lattice(80, 3.2, steel, 5); this.tower.position.set(-11, 0, -3); this.arms = [0, 1, 2].map(() => { const a = new T.Group(); a.add(box(6, 1, 1.4, steel, 5, 0, 0), box(6, 0.2, 1.8, rust, 5, 0.6, 0)); this.tower.add(a); return a; }); this.tower.add(box(8, 1.2, 8, steel, 0, 80, 0)); g.add(this.tower);
    const extra = [new T.Group(), new T.Group(), new T.Group()]; this.extra = [];   // what each pad upgrade adds
    for (const [x, z, k] of [[-58, -46, 0], [58, -46, 1], [0, 66, 2]]) { const m = lattice(105, 1.6, steel, 8); m.position.set(x, -2, z); const r = cyl(0.18, 0.4, 22, wall, 116, 8); m.add(r); extra[k].add(m); }      // lightning masts
    for (let i = 0; i < 3; i++) { const s = new T.Mesh(new T.SphereGeometry(9, 32, 20), wall); s.position.set(108 + i * 26, 9, -132); extra[i].add(s); for (let k = 0; k < 6; k++) { const a = k * 1.047, l = cyl(0.4, 0.4, 9, steel, 4, 8); l.position.x = s.position.x + Math.cos(a) * 7.6; l.position.z = s.position.z + Math.sin(a) * 7.6; extra[i].add(l); } }
    const water = lattice(46, 3, steel, 6); water.position.set(96, -2, 26); const tank = new T.Mesh(new T.SphereGeometry(8, 28, 18), wall); tank.position.y = 50; tank.scale.y = 0.8; water.add(tank); extra[1].add(water);
    for (const q of extra) { const w = Ship.weld(q); this.extra.push(w); g.add(w); } this.setBase({});
    g.traverse(m => { if (m.isMesh) { m.receiveShadow = true; if (m.userData.flat) m.castShadow = false; else if (!this.base.root.getObjectById(m.id)) m.castShadow = true; } }); for (const c of g.children) if (!this.base || c !== this.base.root) c.position.y -= 0.24;   // the pad's top is where ships stand; the rest of the base sits a little above the grass
    this.scene.add(g); this.padH = height(BODIES[HOME], 0, 1, 0);
  }
  // buildings follow your upgrades: 0, 1 or 2 for each
  setBase(lv) {
    const key = JSON.stringify(lv); if (key === this.bkey) return; this.bkey = key; this.lamp(null); if (this.base) { this.pad.remove(this.base.root); this.base.root.traverse(m => m.isMesh && m.geometry.dispose()); }
    this.base = Base.build(lv); this.spots = this.base.spots; this.pad.add(this.base.root); this.extra.forEach((e, i) => e.visible = i <= (lv.pad ?? 2));
  }
  door(x, y) { const r = new T.Raycaster(); r.setFromCamera(new T.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.cam); const h = r.intersectObjects([...Object.values(this.base.doors), this.slabs, this.ship], true)[0]; let o = h && h.object; while (o && !o.userData.door && o !== this.ship) o = o.parent; return o ? o.userData.door || 'pad' : null; }
  // four searchlights round the pad at night, crossing on the rocket
  xenon(f, k) {
    if (!this.arcs) { if (k < 0.05) return; this.arcs = new T.Group(); this.pad.add(this.arcs); const cone = new T.CylinderGeometry(1, 0.045, 1, 40, 1, true).translate(0, 0.5, 0), mat = this.arcMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: LOGV + 'varying vec2 vU; varying vec3 vN,vE; void main(){ vU=uv; vec4 e=modelViewMatrix*vec4(position,1.); vE=e.xyz; vN=normalMatrix*vec3(normal.x,0.,normal.z); gl_Position=projectionMatrix*e;\n#include <logdepthbuf_vertex>\n}', fragmentShader: LOGF + 'uniform float k; varying vec2 vU; varying vec3 vN,vE; void main(){\n#include <logdepthbuf_fragment>\n float f=abs(dot(normalize(vN),normalize(vE))); gl_FragColor=vec4(vec3(.86,.92,1.)*k*pow(f,2.2)*pow(1.-vU.y,1.6)*.34,1.); }' });
      for (let i = 0; i < 4; i++) { const a = 0.6 + i * Math.PI / 2, g = new T.Group(); g.position.set(Math.sin(a) * 42, 0.6, Math.cos(a) * 42); const m = new T.Mesh(cone, mat), can = new T.Mesh(new T.CylinderGeometry(1.3, 0.9, 1.6, 20), new T.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.6, metalness: 0.4 })), eye = new T.Mesh(new T.CircleGeometry(1.15, 24).rotateX(-Math.PI / 2).translate(0, 0.82, 0), new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); m.frustumCulled = false; m.renderOrder = 5; g.add(can, eye, m); this.arcs.add(g); } }
    this.arcs.visible = k > 0.05; if (!this.arcs.visible) return; this.arcMat.uniforms.k.value = k; const top = this.H * 0.62; for (const g of this.arcs.children) { const d = new T.Vector3(-g.position.x, top, -g.position.z), l = d.length() * 2.1; g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); g.children[2].scale.set(l * 0.085, l, l * 0.085); g.children[2].position.y = 0.4; }
  }
  lamp(k) {                            // light up the building under the pointer
    if (k === this.lit) return; const swap = (g, on) => g && g.traverse(m => { if (!m.isMesh) return; if (on) { const a = m.userData.was = m.material; m.material = a.userData.lit ||= Object.assign(a.clone(), { emissive: new T.Color('#ffffff'), emissiveIntensity: 0.16 }); } else if (m.userData.was) { m.material = m.userData.was; m.userData.was = null; } });
    const of = q => q === 'pad' ? this.slabs : this.base && this.base.doors[q]; swap(of(this.lit), false); this.lit = k; swap(of(k), true);
  }
  scatter() {
    const n = 900, tree = Base.crown(), rock = new T.DodecahedronGeometry(1, 0);
    this.props = [tree, rock].map(g => { const m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: 0.95, flatShading: g === rock, vertexColors: g === tree }), n); m.frustumCulled = false; m.visible = false; m.setColorAt(0, new T.Color(1, 1, 1)); this.scene.add(m); return m; }); this.pn = n;
  }
  propsAt(f) {
    const b = f.b, show = f.agl < 2500 && !!b.amp, A = this.props[b.sea ? 0 : 1]; this.props.forEach(p => p.visible = show && p === A); if (!show) return;
    const c = b.sea ? 30 : 26, R = b.R, up0 = f.up, j0 = Math.round(Math.asin(clamp(up0[2], -1, 1)) * R / c / 3) * 3, lon = (Math.atan2(up0[1], up0[0]) + Sim.TAU) % Sim.TAU, cos0 = Math.max(0.05, Math.cos(j0 * c / R)), key = [b.i, j0, Math.round(lon * R * cos0 / c / 3), f.landed].join(); if (this.pk !== key) {
      this.pk = key; this.po = mul(up0, R); const m = new T.Matrix4(), q = new T.Quaternion(), up = new V3(), Y = new V3(0, 1, 0), col = new T.Color(); let k = 0;
      for (let j = j0 - 17; j <= j0 + 17; j++) { const cl = Math.cos(j * c / R); if (cl < 0.05) continue; const W = Math.round(Sim.TAU * R * cl / c), s0 = Math.round(lon / Sim.TAU * W); for (let i = -20; i <= 20 && k < this.pn; i++) {
        const u = ((s0 + i) % W + W) % W, h = Sim.hash(u, j, 1, b.seed); if (h > 0.62) continue;
        const a = (s0 + i + Sim.hash(u, j, 2, 1) - 0.5) / W * Sim.TAU, l = (j + Sim.hash(u, j, 3, 1) - 0.5) * c / R, x = Math.cos(l) * Math.cos(a), y = Math.cos(l) * Math.sin(a), w = Math.sin(l);
        if (b.i === HOME) { const [X, Z] = Sim.siteOf([x, y, w]); if (Math.hypot(X, Z) < 130 || Math.hypot(X - Sim.LANDING.x, Z - Sim.LANDING.z) < 115 || Math.hypot(X - 130, Z + 75) < 40 || this.port0 && Math.abs(X - 255) < 240 && Math.abs(Z + 370) < 105 || Math.hypot((X + 265) / 235, (Z + 70) / 285) < 1 || X > RUNWAY.x0 - 250 && X < RUNWAY.x1 + 250 && Math.abs(Z - RUNWAY.z) < 85) continue; } if (f.landed && len(add([x, y, w], up0, -1)) * R < 9) continue;
        const e = rawHeight(b, x, y, w); if (b.sea && e < 3) continue;
        const g = Sim.hash(u, j, 4, 1), sz = b.sea ? 0.8 + 2.2 * g * g : 0.3 + 2.6 * g ** 4; up.set(x, y, w); q.setFromUnitVectors(Y, up);
        m.compose(new V3(x * (R + e) - this.po[0], y * (R + e) - this.po[1], w * (R + e) - this.po[2]).addScaledVector(up, b.sea ? sz * 0.7 : 0), q, new V3(sz, sz * (b.sea ? 1.05 + 0.5 * h : 0.6), sz)); A.setMatrixAt(k, m);
        if (b.sea) col.setHSL(0.25 + g * 0.06, 0.34, 0.17 + 0.09 * h); else { const p = ground(b, e, x, y, w); col.setRGB(p[0] * 0.8, p[1] * 0.8, p[2] * 0.8, T.SRGBColorSpace); } A.setColorAt(k++, col);
      } }
      A.count = k; A.instanceMatrix.needsUpdate = true; A.instanceColor.needsUpdate = true;
    }
    A.position.set(this.po[0] - f.x, this.po[1] - f.y, this.po[2] - f.z);
  }
  // the Starline at the space center: [{ n, x, z, d }], with d the design standing there, or null while it is away
  setLines(l) {
    const door = () => { if (!this.port0) return; this.spots.port = [Base.PORT.x, 30, Base.PORT.z]; this.base.doors.port = this.port0.children[0].userData.hall; }, key = JSON.stringify(l); if (key === this.lkey) return door(); this.lkey = key; if (this.port0) { this.pad.remove(this.port0); this.port0.traverse(m => m.isMesh && m.geometry.dispose()); } if (!l.length) { this.port0 = null; this.lamp(null); delete this.base.doors.port; return; }
    const g = this.port0 = new T.Group(); g.add(Base.terminal(Line.SPOTS)); for (const q of l) if (q.d) { const s = Sim.assemble(q.d), m = shipMesh(s); m.position.set(q.x, -0.14 - bottomOf(s), q.z); g.add(m); } this.pad.add(g); door();
  }
  // other ships close by, planted flags, and the on-screen place of the target
  neighbours(f, rot, o) {
    const seen = new Set(); this.mark = null; if (!o.yard) for (const rec of f.others) {
      const q = Sim.where(rec, f.t); if (!q || q.body !== f.body) continue; const D = add(rot(xyz(q)), f.pos, -1), d = len(D); if (d > 60e3 && rec.id !== f.tgt) continue;
      if (rec.id === f.tgt) { const v = vec(D).project(this.cam); this.mark = { x: (v.x + 1) / 2, y: (1 - v.y) / 2, on: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && !((t, r2) => t > 0 && t < d && r2 - t * t < (f.b.R * 0.999) ** 2)(-dot(f.pos, D) / d, dot(f.pos, f.pos)), d, name: rec.name }; }      /* no marker for a target the world itself hides */ if (d > 60e3) continue;
      seen.add(rec.id); let m = this.near.get(rec.id); if (!m || m.userData.s !== rec.s) { if (m) this.scrap(rec.id); m = new T.Group(); const k = shipMesh(rec.s.secs); k.position.y = -comOf(rec.s.secs); m.add(k); k.add(m.userData.bulbs = Ship.bulbs(rec.s.secs)); m.userData.s = rec.s; this.scene.add(m); this.near.set(rec.id, m); }
      m.position.set(...D); pose(m.quaternion, rot(q.nose), rot(q.roof)); Ship.blink(m.userData.bulbs, rec.s.lamps !== false && !rec.s.flat, this.time + 0.7);
    }
    this.hosepipe(f, o); this.bases(f, o);
    for (const id of [...this.near.keys()]) if (!seen.has(id)) this.scrap(id);
    while (this.poles.length > this.flags.length) this.poles.pop().removeFromParent();
    this.flags.forEach((k, i) => { let m = this.poles[i]; if (!m || m.userData.kind !== (k.box ? 2 : k.crate ? 1 : 0)) { m?.removeFromParent(); m = this.poles[i] = k.box ? boxMesh() : k.crate ? new T.Group().add(Ship.itemMesh('crate').translateY(0.42)) : flagMesh(); m.userData.kind = k.box ? 2 : k.crate ? 1 : 0; } if (k.box) { const l = m.children[0]; l.scale.x = l.scale.z = Math.max(1, m.position.length() / 160); l.material.opacity = 0.2 + 0.1 * Math.sin(this.time * 3); } if (!m.parent) this.scene.add(m); const b = f.b; m.visible = !o.yard && k.body === f.body && f.agl < 5000; if (!m.visible) return; const l = k.z / b.R, u = k.u || [Math.cos(l) * Math.cos(k.a), Math.cos(l) * Math.sin(k.a), Math.sin(l)]; m.position.set(...add(mul(u, b.R + height(b, ...u)), f.pos, -1)); if (m.position.length() > 9e3) m.visible = false; const E = east(u); m.quaternion.setFromRotationMatrix(M4.makeBasis(vec(E), vec(u), vec(cross3(E, u)))); });
  }
  // your bases on this world, built where the ground is
  bases(f, o) {                         // they turn with the ground, and so does everything here: f is the ship as local() gives it
    const b = f.b, list = !o.yard && this.posts && f.alt < 6e4 ? this.posts.filter(p => p.body === f.body) : [], seen = new Set(); this.huts ||= new Map();
    for (const p of list) {
      const D = add(mul(p.u, b.R + height(b, ...p.u)), f.pos, -1), d = len(D); if (d > 4e4) continue; seen.add(p.id); let m = this.huts.get(p.id); const pk = p.l + ':' + (p.more || []).map(q => q.n); if (m && m.userData.l !== pk) { this.raze(p.id); m = null; }
      if (!m) { const E = east(p.u), N = cross3(E, p.u), h0 = height(b, ...p.u), at = (x, z) => unit(add(add(p.u, E, x / b.R), N, z / b.R)), spot = u => { const k = add(u, p.u, -1); return [dot(k, E) * b.R, dot(k, N) * b.R]; }; m = Base.post(p.l, (x, z) => height(b, ...at(x, z)) - h0, spot(p.pad), (p.more || []).map(q => ({ n: q.n, at: spot(q.u) }))); m.userData.l = pk; this.scene.add(m); this.huts.set(p.id, m); }
      m.position.set(...D); const U = p.u, E = east(U); m.quaternion.setFromRotationMatrix(M4.makeBasis(vec(E), vec(U), vec(cross3(E, U)))); const r = m.userData.ray; r.scale.x = r.scale.z = Math.max(1, d / 260); r.scale.y = Math.max(1, d / 1500); r.visible = d > 60;
    }
    for (const id of [...this.huts.keys()]) if (!seen.has(id)) this.raze(id);
  }
  raze(id) { const m = this.huts.get(id); m.removeFromParent(); m.traverse(q => q.isMesh && q.geometry.dispose()); this.huts.delete(id); }
  hosepipe(f, o) {                     // the hose between two ships, hanging in a loose curve, with fuel running through it
    const id = !o.yard && f.flow && (f.flow.from ?? f.flow.to), m = id && this.near.get(id); if (!m) { if (this.hose) this.hose.visible = false; return; }
    if (!this.hose) { this.hose = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: 0xd8a526, roughness: 0.6 })); this.hose.frustumCulled = false; this.scene.add(this.hose); }
    const a = new T.Vector3(), b = m.position.clone(), d = b.length() || 1, dir = b.clone().divideScalar(d); a.addScaledVector(dir, 2); b.addScaledVector(dir, -2); const up = f.landed ? vec(f.up) : vec(f.roof), mid = a.clone().add(b).multiplyScalar(0.5).addScaledVector(up, (f.landed ? -1 : 1) * Math.min(d * 0.14, f.landed ? 2 : 9) + Math.sin(this.time * 1.4) * 0.3);
    this.hose.geometry.dispose(); this.hose.geometry = new T.TubeGeometry(new T.QuadraticBezierCurve3(a, mid, b), 28, 0.14 + 0.025 * Math.sin(this.time * 9), 8); this.hose.visible = true;
  }
  scrap(id) { const m = this.near.get(id); if (!m) return; m.traverse(k => (k.isMesh || k.isPoints) && k.geometry.dispose()); this.scene.remove(m); this.near.delete(id); }
  makeCanopy() {
    const g = new T.Group(), n = 14; for (let i = 0; i < n; i++) { const m = new T.Mesh(new T.SphereGeometry(5.5, 4, 8, i / n * 6.2832, 6.2832 / n, 0, 1.25), i % 2 ? M.canopy : M.canopy2); g.add(m); }
    const p = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; p.push(0, -11, 0, -Math.cos(a) * 5.2, 1.7, Math.sin(a) * 5.2); } const l = new T.BufferGeometry(); l.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.add(new T.LineSegments(l, new T.LineBasicMaterial({ color: 0xe8e4da })));
    g.visible = false; g.userData.s = 0; return g;
  }
  // stages on their way home, seen from whatever the camera is on
  flock(f, rot, o) {
    const seen = new Set(); this.birds ||= new Map(); if (!o.yard) for (const q of this.pack || []) {
      if (q === this.who || q.dead || q.body !== f.body || Math.abs(q.t - f.t) > 2) continue; const D = add(add(rot(q.pos), mul(rot(q.vel), f.t - q.t)), f.pos, -1), d = len(D); if (d > 9e5) continue; seen.add(q);
      let m = this.birds.get(q); if (!m) { m = new T.Group(); const k = shipMesh(q.secs), r = q.secs[0].r, fl = new T.Mesh(new T.CylinderGeometry(r * 0.8, r * 0.4, 1, 24, 1, true).translate(0, -0.5, 0), flameMat()), c = comOf(q.secs), s = new T.Sprite(new T.SpriteMaterial({ map: this.disc.material.map, color: 0xffc27a, blending: T.AdditiveBlending, transparent: true, depthWrite: false })); k.position.y = -c; fl.material.uniforms.k.value.set('#ff9a4c'); fl.position.y = s.position.y = q.secs[0].y0 - c; m.add(k, fl, s); m.userData = { k, fl, s, r }; this.scene.add(m); this.birds.set(q, m); }
      const u = m.userData, p = q.engineForce ? q.lvl > 0 && q.secs[0].fuel > 0 ? Math.max(0.35, Math.min(1, q.lvl * 1.6)) : 0 : 0, far = d > 2e4; m.position.set(...D); pose(m.quaternion, rot(q.nose), rot(q.roof)); u.k.visible = !far; this.poseBack(q, u.k);
      u.fl.visible = p > 0 && !far; u.s.visible = p > 0; const thin = 1 - Math.min(1, q.rho() / 1.2); if (p) { u.fl.scale.set(1, u.r * (10 + 9 * p + thin ** 3 * 20), 1); const U = u.fl.material.uniforms; U.w.value = (1 + thin ** 3 * 6) * 1.6; U.t.value = this.time; U.p.value = p; u.s.scale.setScalar(Math.max(u.r * 5, d * 0.012)); }
      if (p && d < 3000 && q.rho() > 0.05 && this.dt) { const N = rot(q.nose), l = -(q.secs[0].y1 - q.secs[0].y0) / 2 - 12; if (q.agl > 40) this.smoke.add(...add(D, N, l), ...[0, 0, 0].map(() => (Math.random() - 0.5) * 8), u.r * 3, 0.5, 0.9); else this.scour(q, add(D, f.up, -q.agl - 12), f.up, u.r, q.agl, p); }
    }
    for (const [q, m] of [...this.birds]) if (!seen.has(q)) { this.scene.remove(m); this.birds.delete(q); }
  }
  poseBack(q, m) { const s = q.autoStep, a = q.landed ? 1 : clamp((420 - q.agl) / 300, 0, 1), b = s ? 1 : 0, k = q.fold ||= [0, 0], dt = Math.min(0.1, this.dt || 0); k[0] += clamp(b - k[0], -dt * 0.7, dt * 0.7); k[1] += clamp((s === 5 || q.landed ? a : 0) - k[1], -dt, dt); if (q.landed) k[1] = 1; Ship.unfold(m, ...k); }
  setShip(f, yard) {
    this.who = f;
    this.ship.traverse(m => { if (m.isPoints || m.isMesh && !m.userData.keep) m.geometry.dispose(); }); this.ship.clear(); this.flames = [];
    this.body = shipMesh(f.secs, { ghost: yard }); this.ship.add(this.body); this.body.add(this.bulbs = Ship.bulbs(f.secs)); this.floods.forEach(q => this.body.add(q));
    const s = f.secs[0], K = Sim.KB(s); const fl = (x, z, y, r, solid, vac) => { const m = new T.Mesh(new T.CylinderGeometry(r * 0.95, r * 0.5, 1, 28, 1, true), flameMat()); m.geometry.translate(0, -0.5, 0); m.position.set(x, y, z); if (vac) m.material.uniforms.k.value.set('#8fb0ff'); else m.material.uniforms.k.value.set('#ff8a3c'); this.body.add(m); this.flames.push({ m, r, solid, vac }); };
    if (s.back && PARTS[s.items[0].id].kind === 'side') fl(0, 0, s.y0 + 0.2, s.r * 0.95, false);
    for (const i of s.items) { const p = PARTS[i.id]; if (p.kind === 'engine') { const y = i.y - i.h / 2 + 0.05, vac = p.sl < 200; if (p.J) { fl(0, 0, y, i.r * 0.42, false, false); fl(0, 0, y, i.r * 0.25, false, true); this.flames.slice(-2).forEach(q => q.jet = true); continue; } if (p.duo) { fl(0, 0, y, i.r * 0.72, false, true); fl(0, 0, y, i.r * 0.36, false, true); fl(0, 0, y, i.r * 0.6, false, false); fl(0, 0, y, i.r * 0.3, false, true); this.flames.slice(-4).forEach((q, n) => { q.duo = n < 2 ? 'rocket' : 'jet'; q.m.material.uniforms.k.value.set(['#5fd8ff', '#e8fbff', '#ff9a4a', '#8fb0ff'][n]); }); continue; } if (p.soft) { fl(0, 0, y, i.r * 0.8, false, true); fl(0, 0, y, i.r * 0.4, false, true); this.flames.slice(-2).forEach((q, n) => q.m.material.uniforms.k.value.set(n ? '#9be8ff' : '#b48cff')); continue; } if (p.star) { fl(0, 0, i.y - i.h * 0.08, i.r * 0.42, false, true); fl(0, 0, i.y, i.r * 0.2, false, true); this.flames.slice(-2).forEach(q => q.m.material.uniforms.k.value.set('#a88cff')); continue; } fl(0, 0, y, i.r * (vac ? 0.75 : 0.95) * (p.id === 'petrel' ? 0.75 : 1), false, vac); fl(0, 0, y, i.r * 0.5, false, vac); }
      if (i.side.kettles && !s.kgone && K.F) for (let q = 0; q < i.side.kettles; q++) { const a = q / i.side.kettles * 6.2832 + Sim.turnOf(i, 'kettles'), d = i.r + K.r + 0.3; fl(Math.cos(a) * d, -Math.sin(a) * d, s.ky - K.h / 2 + 0.2, K.r * 0.95, !K.liquid); if (K.liquid) this.flames[this.flames.length - 1].sip = true; } }
    this.reach = Math.max(0, ...f.secs.filter(z => z.mate && Sim.across(z) > 0.3).map(z => { const a = Sim.atOf(z), t = Sim.topOf(z.mate.s.secs); return Math.max(Math.hypot(a.o[0], a.o[2]), Math.hypot(a.o[0] + a.n[0] * t, a.o[2] + a.n[2] * t)) + 1; }));      // how far docked ships stick out
    { const q = Sim.shellIn(f.secs); if (q && q.r > 4) this.reach = Math.max(this.reach, q.r + 0.5); }
    this.wide = Math.max(...s.items.map(i => i.r)); if (this.tower) { const h = Sim.crown(f.secs) - bottomOf(f.secs), w = f.prone ? 4 : Math.max(this.reach - 4, ...f.secs.map(z => z.r)) + Math.max(0, ...f.secs.map(z => z.kn ? Sim.KB(z).r * 2 + 0.6 : 0)); this.tower.scale.y = Math.max(0.35, h * 1.08 / 80); this.tower.position.x = -(w + 8.5); this.arms.forEach((a, i) => { a.scale.x = 1; a.position.y = 80 * [0.36, 0.66, 0.9][i]; }); }
    this.H = Sim.crown(f.secs) - bottomOf(f.secs); this.span = Math.max(this.H, this.reach * 1.5);
  }
  select(idx) {
    if (this.halo) { this.halo.removeFromParent(); this.halo = null; }
    const g = this.body && this.body.children.find(c => c.userData.idx === idx), it = this.items && this.items[idx]; if (!g || !it) return; const p = PARTS[it.id];
    this.halo = new T.Mesh(new T.CylinderGeometry(p.r * 1.07, p.r * 1.07, p.h, 28, 1, true), new T.MeshBasicMaterial({ color: 0x2a56c6, transparent: true, opacity: 0.32, side: T.DoubleSide, depthWrite: false })); g.add(this.halo);
  }
  solid(r) { const l = r.intersectObject(this.body, true), in0 = o => { while (o && o !== this.body) { if (o.userData.shell) return true; o = o.parent; } return false; }; return l.find(h => !in0(h.object)) || l[0]; }      // look through a fairing at what is inside
  // what is under the pointer: which part, which side part on it, and where that is on the hull
  hit(x, y) {
    const w = this.r.domElement.getBoundingClientRect(), r = new T.Raycaster(); r.setFromCamera(new T.Vector2((x - w.left) / w.width * 2 - 1, 1 - (y - w.top) / w.height * 2), this.cam); const h = this.solid(r); if (!h) return null;
    let o = h.object, slot = null, host; while (o && o !== this.body) { slot ||= o.userData.slot; if (o.userData.host !== undefined) { host = o.userData.host; break; } if (o.userData.idx >= 0) break; o = o.parent; }
    if (host !== undefined) return { idx: host, docked: true }; if (!o || !(o.userData.idx >= 0)) return null; const p = this.body.worldToLocal(h.point.clone());
    return { idx: o.userData.idx, slot, y: p.y - o.position.y, a: Math.atan2(-p.z, p.x), px: this.h / 2 / Math.tan(this.cam.fov * Math.PI / 360) / h.distance };      // px: pixels to a metre here
  }
  // Which way the ship is drawn. In fast-forward it keeps still on the screen instead of whirling round with the horizon, and it never jumps from one direction to another.
  attitude(f, o, E, U, Z, dt) {
    const q = this.ship.quaternion; pose(Qw, f.nose, f.roof); if (o.yard || o.title || f.landed || f.dead || this.poser !== f) { this.poser = f; this.still = null; q.copy(Qw); return; }
    if (f.warp > 4 && !f.trip) { Qv.setFromRotationMatrix(M4.makeBasis(vec(E), vec(U), vec(Z))); if (!this.still) this.still = Qv.clone().invert().multiply(q); q.copy(Qv).multiply(this.still); return; }
    this.still = null; q.rotateTowards(Qw, Math.max(0, dt) * 2.4);
  }
  pick(x, y) { const w = this.r.domElement.getBoundingClientRect(), r = new T.Raycaster(); r.setFromCamera(new T.Vector2((x - w.left) / w.width * 2 - 1, 1 - (y - w.top) / w.height * 2), this.cam); const h = this.solid(r); if (!h) return -1; let o = h.object; while (o && o.userData.idx === undefined && o.userData.host === undefined) o = o.parent; if (!o) return -1; if (o.userData.idx === -1) while (o && o.userData.host === undefined) o = o.parent; return o ? o.userData.host ?? o.userData.idx : -1; }
  spot(k) { const [x, y, z] = this.spots[k], v = new V3(x, y, z).add(this.pad.position).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, back: v.z > 1 }; }
  // where a dragged part would go: the joint nearest the pointer, and how far off the ship it is
  slot(x, y) {
    const n = this.items.length; if (!n) { const v = new V3(0, 0, 0).project(this.cam); return { i: 0, off: Math.abs((v.x + 1) / 2 * this.w - x) * 0.4 }; }
    let best = 0, d = 1e9, off = 0; const at = i => { const k = Math.min(i, n - 1), g = this.body.children.find(c => c.userData.idx === k), h = PARTS[this.items[k].id].h / 2; return new V3(0, g.position.y + (i === n ? -h : h), 0); }, px = i => { const v = this.body.localToWorld(at(i)).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; };
    const a = px(0), e = px(n), l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, ax = (e[0] - a[0]) / l, ay = (e[1] - a[1]) / l;   // the ship's axis on the screen
    for (let i = 0; i <= n; i++) { const [X, Y] = px(i), q = Math.abs((x - X) * ax + (y - Y) * ay); if (q < d) { d = q; best = i; off = Math.abs((x - X) * ay - (y - Y) * ax); } }
    return { i: best, off, y: at(best).y };
  }
  // the builder's balance marks: where the weight is with full and empty tanks, and where the air pushes
  marks(b) {
    if (this.bm) { this.bm.removeFromParent(); this.bm.traverse(m => { if (m.isSprite) { m.material.map.dispose(); m.material.dispose(); } }); this.bm = null; } if (!b || !this.body) return;
    const g = this.bm = new T.Group(); g.position.y = -b.full; const k = this.H * 0.055 + 0.35, put = []; for (const [y, c, name, shape] of [[b.full, '#ffc05c', b.empty === null ? 'Weight' : 'Weight, full', 0], [b.empty, '#fff', 'Weight, empty', 0], [b.air, '#8fb4ff', 'Air pushes here', 1]]) { if (y === null) continue;
      const n = document.createElement('canvas'), x = n.getContext('2d'); n.width = 512; n.height = 80; x.font = '600 40px Barlow, system-ui, sans-serif'; const w = x.measureText(name).width; let Y = y; while (put.some(q => Math.abs(q - Y) < k * 1.05)) Y += (put.some(q => q > Y) ? -1 : 1) * k * 0.3; put.push(Y);
      x.fillStyle = 'rgba(22,24,26,.88)'; x.beginPath(); x.roundRect(110, 8, w + 32, 64, 10); x.fill(); x.fillStyle = '#f3f1ea'; x.textBaseline = 'middle'; x.fillText(name, 126, 42); x.lineWidth = 7; x.strokeStyle = '#16181a'; x.fillStyle = c; x.beginPath(); if (shape) { x.moveTo(40, 8); x.lineTo(76, 40); x.lineTo(40, 72); x.lineTo(4, 40); x.closePath(); } else x.arc(40, 40, 30, 0, 7); x.fill(); x.stroke();
      const t = new T.CanvasTexture(n); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false })); s.center.set(40 / 512, 0.5); s.scale.set(k * 6.4, k, 1); s.position.y = Y; s.renderOrder = 12; g.add(s); }
    this.ship.add(g);
  }
  joint(s) { if (!this.jm) { this.jm = new T.Mesh(new T.TorusGeometry(1, 0.03, 10, 64), new T.MeshBasicMaterial({ color: 0xffc05c, depthTest: false })); this.jm.rotation.x = Math.PI / 2; this.jm.renderOrder = 9; } this.jm.removeFromParent(); if (s && s.y !== undefined) { const r = Math.max(...this.items.map(q => PARTS[q.id].r)); this.jm.scale.setScalar(r * 1.25); this.jm.position.y = s.y; this.body.add(this.jm); } }
  axis() { const o = new V3().applyMatrix4(this.ship.matrixWorld).project(this.cam), n = new V3(0, 1, 0).applyMatrix4(this.ship.matrixWorld).project(this.cam), x = (n.x - o.x) * this.w, y = -(n.y - o.y) * this.h, l = Math.hypot(x, y) || 1; return [x / l, y / l]; }      // which way the nose points on the screen
  fade(i, on) { const g = this.body.children.find(c => c.userData.idx === i); if (g) g.visible = !on; }
  drop(e, f) {
    f = this.local(f);
    const g = new T.Group(); let n = [];
    if (e.shell) { this.halves(e, f); return; }
    if (e.sec) n.push([shipMesh([e.sec]), 0, 0, e.com, 0]);
    else { const it = f.design; const K = PARTS[e.kb] || PARTS.kettle; let r = 1, t = 0; for (const i of f.secs[0].items) if (i.side.kettles) { r = i.r; t = Sim.turnOf(i, 'kettles'); } for (let q = 0; q < e.kettles; q++) { const a = q / e.kettles * 6.2832 + t, k = partMesh(K.id), w = new T.Group(); k.position.y = e.y; w.add(k); const d = r + K.r + 0.3; n.push([w, Math.cos(a) * d, -Math.sin(a) * d, e.com, 1]); } }
    for (const [m, x, z, com, side] of n) {
      const h = new T.Group(), y = side ? e.y : e.sec.my, N = f.nose, R = f.right, D = f.roof, at = add(add(mul(N, y - com), R, x), D, z), out = Math.hypot(x, z) || 1; m.position.y = -y; h.add(m); h.position.set(...at); pose(h.quaternion, N, D); this.scene.add(h);
      this.debris.push({ h, p: add(f.pos, at), v: add(add(add(f.vel, N, side ? -2 : -4), R, side ? x / out * 9 : 0), D, side ? z / out * 9 : 0), w: side ? (Math.random() - 0.5) * 1.2 : 0.12, life: 25 });
    }
  }
  // What the ground does under an engine, as filmed: steam pours out of the trench on a launch pad, a flat cloud races out from a landing,
  // a lit-up haze stays behind, and where there is no air the dust leaves in thin straight sheets and is gone when the engine stops.
  scour(f, P, U, W, agl, p) {
    const b = f.b, E = east(U), Z = cross3(E, U), rnd = Math.random, S = this.smoke, near = 1 - agl / 90; if (near <= 0 || !p) return; const u = f.here, site = b.i === HOME && Sim.siteOf(u), pad = site && Math.hypot(...site) < 70, slab = site && Math.hypot(site[0] - Sim.LANDING.x, site[1] - Sim.LANDING.z) < Sim.LANDING.r + 40, sea = b.sea && !pad && !slab && Sim.rawHeight(b, ...u) < 0, rho = f.rho() / 1.225;
    const go = (rate, fn) => { let n = this.owe = (this.owe || 0) + rate * this.dt; for (; n >= 1; n--) { const a = rnd() * 6.283; fn(a, add(mul(E, Math.cos(a)), Z, Math.sin(a))); } this.owe = n; }, at = (o, h = 0) => add(add(P, o), U, h);
    if (pad) go(75, (a, o) => {      // the trench opens both ways, one side more than the other
      const s = rnd() < 0.62 ? 1 : -1, out = rnd() < 0.78, v = (out ? 45 + 45 * rnd() : 14 + 16 * rnd()) * (0.5 + 0.5 * p), dir = out ? add(mul(E, s), Z, (rnd() - 0.5) * 0.7) : o; S.add(...at(mul(dir, W * (1 + 2 * rnd())), W), ...add(mul(dir, v), U, 2 + 6 * rnd()), W * (2.4 + 1.8 * rnd()), 0.88, 0.86 + 0.14 * rnd(), { c: [1, 0.97, 0.92], life: 13 + 9 * rnd(), grow: 4.5, rise: 1.1 + rnd(), drag: 0.95 }); });
    else if (rho > 0.004) { const c = sea ? [0.95, 1, 1] : slab ? [0.86, 0.82, 0.77] : this.dust(b), k = Math.min(1, near * 1.4); go(44 * k * Math.min(1, 0.6 + rho), (a, o) => { const v = (38 + 40 * rnd()) * (0.5 + 0.5 * p); S.add(...at(mul(o, W * (1.5 + 2 * rnd())), W * 0.5), ...add(mul(o, v), U, sea ? 5 + 5 * rnd() : 1.2 + 2 * rnd()), W * (1.8 + 1.4 * rnd()), (sea ? 0.5 : 0.36) * k * Math.min(1, 0.35 + rho * 2), 0.85 + 0.15 * rnd(), { c, soft: 0.75, life: sea ? 3 + 2 * rnd() : (8 + 6 * rnd()) * Math.min(1, 0.4 + rho * 2), grow: 5.5, rise: sea ? -1 : 0.25, drag: 0.8 }); }); }
    else if (agl < 45) { const c = this.dust(b), k = 1 - agl / 45; go(110, (a, o) => { const v = 70 + 90 * rnd(), up = 0.02 + 0.05 * rnd(); S.add(...at(mul(o, W * (1 + 3 * rnd())), 0.3), ...add(mul(o, v), U, v * up), W * (0.5 + 0.7 * rnd()), 0.34 * k, 0.8 + 0.2 * rnd(), { c, soft: 1, life: 0.8 + 0.7 * rnd(), grow: 7, rise: -b.mu / b.R ** 2, drag: 0 }); }); }
  }
  dust(b) { const q = this.dusts ||= {}; if (q[b.i]) return q[b.i]; const c = new T.Color(b.i === HOME ? '#c2a67c' : b.col), m = Math.max(c.r, c.g, c.b, 0.01); return q[b.i] = [c.r, c.g, c.b].map(v => 0.25 + 0.65 * v / m); }
  // a capsule meets the sea: a crown of water about as tall as the capsule, down again in two seconds, and foam that stays a little longer
  splash(f, v = 7) {
    const U = f.up, E = east(U), Z = cross3(E, U), r = this.wide || 2, P = mul(U, bottomOf(f.secs) - comOf(f.secs) + 0.4), k = clamp(v / 7, 0.4, 1.6), c = [0.95, 1, 1], ring = (n, fn) => { for (let i = 0; i < n; i++) { const a = (i + Math.random()) / n * 6.283; fn(add(mul(E, Math.cos(a)), Z, Math.sin(a)), Math.random()); } };
    ring(110, (o, q) => this.smoke.add(...add(P, o, r * (0.8 + 0.5 * q)), ...add(mul(o, 2 + 4 * Math.random()), U, (4 + 7 * q) * k), 0.3 + 0.6 * Math.random(), 0.6, 1, { c, life: 1.5 + 0.8 * q, grow: 2.2, rise: -9, drag: 0.25 }));
    ring(26, (o, q) => this.smoke.add(...add(P, o, r), ...add(mul(o, 3 + 2 * q), U, 2 * k), 2.2, 0.4, 1, { c, soft: 1, life: 2.5 + q, grow: 2.5, rise: -1.5, drag: 0.9 }));
    ring(40, (o, q) => this.smoke.add(...add(P, o, r * (1 + 0.6 * q)), ...mul(o, 1.5 + 2 * q), 1.6, 0.5, 1, { c, soft: 0.8, life: 7 + 3 * q, grow: 2.2, drag: 0.5 }));
  }
  boom(f) { for (let i = 0; i < 150; i++) { const a = Math.random() * 6.28, z = Math.random() * 2 - 1, q = Math.sqrt(1 - z * z), v = 10 + Math.random() * 80; this.smoke.add(q * Math.cos(a), q * Math.sin(a), z, q * Math.cos(a) * v, q * Math.sin(a) * v, z * v, 6 + Math.random() * 12, 1, i % 3 ? 1.9 : 0.4); } this.ship.visible = false; }
  halves(e, f) {                        // a fairing splits: both halves swing out and fall behind
    const q = e.shell, N = f.nose, R = f.right, D = f.roof; for (const k of [1, -1]) {
      const h = new T.Group(), in0 = new T.Group(), m = Ship.shellMesh(q, q.r, k), y = q.h * 0.42, at = add(mul(N, e.y + y - e.com), R, k * q.r * 0.6); m.position.set(-k * q.r * 0.6, -y, 0); in0.add(m); h.add(in0); h.position.set(...at); pose(h.quaternion, N, D); this.scene.add(h);
      this.debris.push({ h, p: add(f.pos, at), v: add(add(f.vel, R, k * 5), N, -2.5), w: -k * 0.35, life: 25 });
    }
  }
  clear() { this.pack = []; this.debris.forEach(d => this.scene.remove(d.h)); this.debris = []; this.smoke.clear(); this.ship.visible = true; this.last = null; this.E = null; this.walker = null; for (const id of [...this.near.keys()]) this.scrap(id); this.canopy.userData.s = 0; }
  resize(w, h) { this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.scale); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 62 : 48; this.cam.updateProjectionMatrix(); }
  // Retina is lovely until it is not: if frames run long, drop render resolution a notch.
  pace(ms) { if (this.fixed) return; this.avg = this.avg ? this.avg * 0.95 + ms * 0.05 : ms; if (this.avg > 24) { if (++this.slow > 60 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale - 0.15); this.slow = 0; this.avg = 0; this.resize(this.w, this.h); } } else this.slow = Math.max(0, this.slow - 1); }
  local(f) {                           // the same ship in a frame that turns with the ground
    const a = -f.spin, w = f.air, g = Object.create(f), p = turnZ(f.pos, a), q = turnZ(xyz(w), a), v = { x: p[0], y: p[1], z: p[2], vx: q[0], vy: q[1], vz: q[2], nose: turnZ(f.nose, a), roof: turnZ(f.roof, a), spin: 0, turn: a, speed: w.v };
    for (const k in v) Object.defineProperty(g, k, { value: v[k], writable: true }); return g;
  }
  // The worlds behind the orbit map, seen by the map's own camera.
  chart(map, t) {
    let s = this.sky2; if (!s) {
      s = this.sky2 = { scene: new T.Scene(), cam: new T.PerspectiveCamera(OrbitMap.FOV, 1, 10, 6e13) }; s.star = new T.Points(this.star.geometry, this.star.material); s.star.renderOrder = -10; s.dome = new T.Mesh(this.dome.geometry, this.dome.material.clone()); s.dome.renderOrder = -5; s.sun = new T.Sprite(this.disc.material.clone()); s.sun.material.transparent = false; s.sun.material.depthTest = false; s.sun.renderOrder = -4;   // the glow goes under the worlds
      s.globe = this.globe.map(m => { const g = new T.Mesh(m.geometry, landMat()); g.material.uniforms.uAmb.value = 0.13; g.material.uniforms.uGlow.value = m.material.uniforms.uGlow.value; g.material.uniforms.uTint.value.copy(m.material.uniforms.uTint.value); for (const c of m.children) { const k = new T.Mesh(c.geometry, c.material); k.frustumCulled = false; g.add(k); } return g; }); for (const m of [s.star, s.dome, s.sun, ...s.globe]) { m.frustumCulled = false; s.scene.add(m); }
    }
    const { cam } = s, { up, out } = map.axes(), C = mul(out, map.D); cam.aspect = this.w / this.h; cam.position.set(...C); cam.up.set(...up); cam.lookAt(0, 0, 0); cam.setViewOffset(this.w, this.h, -map.px, -map.py, this.w, this.h); cam.updateMatrixWorld(); s.star.position.copy(cam.position); s.dome.position.copy(cam.position);
    let best = null; BODIES.forEach((b, i) => {
      const at = xyz(absPos(b, t)), p = add(at, map.o, -1), g = s.globe[i], u = g.material.uniforms, d = add(C, p, -1), px = map.F * b.R / len(d); g.visible = !map.stars && b.star === map.sys && px > 1.5; if (map.stars || b.star !== map.sys) return; g.position.set(...p); g.scale.setScalar(b.R); const w = (b.w || 0) * t % 6.283185307; if (b.rings) g.quaternion.setFromAxisAngle(Xax, 0.466).multiply(Qb.setFromAxisAngle(Zax, w)); else g.rotation.z = w;
      const set = u => { u.uC.value.set(...mul(d, 1 / b.R)); u.uS.value.set(...(b.parent >= 0 ? unit(mul(at, -1)) : [0, 0, 1])); if (u.uR) u.uR.value = b.R; u.uK.value = b.atm && px > 40 ? b.rho0 > 1 ? 0.2 : 0.16 : 0; if (b.atm) { u.uH.value = b.H / b.R; u.uTop.value = 1 + b.haze / b.R; } u.uSky.value.fromArray(b.sky || [0, 0, 0]); };
      set(u); u.uCl.value = i === HOME ? 1 : 0; if (b.atm && px > 40 && (!best || px > best.px)) best = { px, set }; if (b.parent < 0) { const l = len(d); s.sun.material.color.setRGB(...glowOf(b)); s.sun.position.set(...add(C, d, -1e3 / l)); s.sun.scale.setScalar(Math.max(b.R * 9 / l, 90 / map.F) * 1e3); }
    });
    s.sun.visible = !map.stars; s.dome.visible = !!best; if (best) { best.set(s.dome.material.uniforms); s.dome.material.uniforms.uK.value *= 5; }
    this.r.render(s.scene, cam);
  }
  render(f, dt, o = {}) {
    f = this.local(f); const rot = v => turnZ(v, f.turn), here = turnZ(f.pos, -f.turn);
    this.time += dt; const b = f.b, U = f.up, t = f.t, me = add(xyz(absPos(b, t)), here), cam = this.cam;
    // sunlight comes in slightly from the side so hulls and hills get shape
    const sun = unit(rot(mul(me, -1))), S = this.S.set(sun[0], sun[1], sun[2] + 0.5).normalize();
    this.pad.visible = b.i === HOME && f.alt < 40e3 && len(add(f.pos, [0, b.R, 0], -1)) < 90e3; this.pad.position.set(-f.x, b.R + this.padH + 0.3 - f.y, -f.z);
    // camera orbits the ship; "up" is away from the ground. It looks north, or for a plane, along the way it flies.
    const follow = f.plane && !f.landed && !o.yard && f.inAir, was = this.E && square(this.E, U), want = follow ? Math.abs(dot(f.nose, U)) < 0.85 ? square(f.nose, U) : was || east(U) : east(U); const E = this.E = o.yard || !was ? want : toward(was, want, dt * (follow ? 1.1 : 2)), Z = cross3(E, U);
    this.sd += (this.dist - this.sd) * Math.min(1, dt * 9); const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), q = Math.sin(this.yaw) * cp, w = Math.cos(this.yaw) * cp, mid = o.home || o.yard ? 0 : -this.sd * 0.05, C = o.home ? add(add(this.pad.position.toArray(), E, Base.CENTER[0]), Z, Base.CENTER[1]) : [0, 0, 0];
    let P = add(add(add(add(C, E, q * this.sd), U, sp * this.sd + mid), Z, w * this.sd), [0, 0, 0]), look = add(C, U, mid);
    const W0 = this.walker; this.at = [0, 0, 0]; this.man.visible = !!W0;
    if (W0) {
      const m = this.man, E = W0.float ? this.E : east(U), Zz = W0.float ? Z : cross3(E, U), Q = W0.float ? add(add(mul(E, W0.e), U, W0.h), Zz, W0.z) : (p => add(mul([p.x, p.y, p.z], b.R + p.H + W0.h + (this.pad.visible ? Math.hypot(p.x, p.z) * b.R < 70 ? 0.06 : 0.3 : 0)), f.pos, -1))(W0.at());
      const fw = vec(add(mul(E, Math.sin(W0.face)), Zz, Math.cos(W0.face))), rt = new V3().crossVectors(vec(U), fw); m.quaternion.setFromRotationMatrix(M4.makeBasis(rt, vec(U), fw)); m.position.set(...Q);
      const g = Math.min(1, Math.hypot(W0.ve, W0.vz) / 2), z = Math.sin(W0.pace * 3.4) * 0.65 * g, L = m.userData.limb, fl = W0.float ? 0.25 + 0.1 * Math.sin(this.time) : W0.air ? 0.4 : 0; L[0].rotation.x = z - fl; L[1].rotation.x = -z + fl * 0.5; L[2].rotation.x = -z - fl; L[3].rotation.x = z - fl; L[2].rotation.z = -0.14 - fl; L[3].rotation.z = 0.14 + fl;
      look = this.at = add(Q, U, 1.2); P = add(add(P, U, -mid), look);
    }
    let [px, py, pz] = P;
    if (b.amp) { const p = add(f.pos, P), r = len(p), u = mul(p, 1 / r), g = b.R + height(b, ...u) + 1.2; if (r < g) [px, py, pz] = add(P, u, g - r); }
    if (this.shake > 0.01) { const k = this.shake * 0.2 * this.sd / 60; px += (Math.random() - 0.5) * k; py += (Math.random() - 0.5) * k; }
    cam.position.set(px, py, pz); cam.up.set(...U); cam.lookAt(...look); if (this.tilt) cam.rotateZ(this.tilt); cam.near = 0.3; cam.updateMatrixWorld();
    // on small windows the stack list and shelf cover the right and bottom, so slide the rocket clear of them
    const sx = o.title ? this.w > 900 ? -this.w * 0.17 : 0 : o.yard && !o.home && this.w <= 900 ? this.w <= 480 ? 92 : 105 : 0, sy = o.title ? this.h * ((this.w > 900 ? 0 : 0.07) - (o.lift || 0)) : 75, key = sx || sy !== 75 ? [sx, sy, this.w, this.h].join() : 0; if (key !== this.vk) { this.vk = key; if (key) cam.setViewOffset(this.w, this.h, sx, sy, this.w, this.h); else cam.clearViewOffset(); }
    this.star.position.copy(cam.position); this.dome.position.copy(cam.position); this.disc.position.copy(cam.position).addScaledVector(S, 3e9); this.disc.scale.setScalar(6e8);
    // air belongs to this world, or to its parent if this world has none
    const setAir = (u, c) => { const p = c.i === b.i ? f.pos : rot(add(me, xyz(absPos(c, t)), -1)); u.uC.value.set((p[0] + px) / c.R, (p[1] + py) / c.R, (p[2] + pz) / c.R); u.uS.value.copy(S); if (u.uR) u.uR.value = c.R; if (c.atm) { u.uH.value = c.H / c.R; u.uTop.value = 1 + c.haze / c.R; u.uSky.value.fromArray(c.sky); u.uK.value = c.rho0 > 1 ? 0.2 : 0.16; } else { u.uK.value = 0; u.uSky.value.set(0, 0, 0); } };
    const A = b.atm ? b : BODIES[b.parent] && BODIES[b.parent].atm ? BODIES[b.parent] : null; this.dome.visible = !!A; if (A) { setAir(this.dome.material.uniforms, A); this.dome.material.uniforms.uK.value *= 5; }
    this.farStars(f, b, rot, cam); const near = b.amp > 0 && f.alt < b.R * 0.5; if (near) this.land.mat.uniforms.uTint.value.set(...glowOf(b)); this.land.update(f, near); if (near) { setAir(this.land.mat.uniforms, b); const u = this.land.mat.uniforms; u.uCl.value = b.i === HOME ? clamp((f.alt - 6e3) / 14e3, 0, 1) : 0; u.uSea.value = b.sea ? 1 : 0; u.uLow.value = b.i === HOME ? Math.exp(-Math.max(0, f.alt) / 900) : 0; const w = [f.x + px, f.y + py, f.z + pz].map(v => ((v % 2048) + 2048) % 2048); u.uO.value.set(...w); }
    BODIES.forEach((c, i) => { const g = this.globe[i], p = i === b.i ? null : absPos(c, t); g.position.set(...(p ? rot(add(xyz(p), me, -1)) : mul(f.pos, -1))); if (c.rings) g.quaternion.setFromAxisAngle(Zax, f.turn).multiply(Qa.setFromAxisAngle(Xax, 0.466)).multiply(Qb.setFromAxisAngle(Zax, (c.w || 0) * t % 6.283185307)); else g.rotation.z = p ? (c.w || 0) * t + f.turn : 0; g.material.uniforms.uCl.value = c.i === HOME && (p || !near) ? 1 : 0; g.scale.setScalar(i === b.i && near ? c.R * 0.99 : c.R); g.visible = c.star === b.star && !f.trip && (c.parent >= 0 || i === b.i && f.r < c.R * 1.5); if (g.visible) setAir(g.material.uniforms, c); });
    this.propsAt(f); this.neighbours(f, rot, o); this.dt = dt; this.flock(f, rot, o); if (f.secs[0].back) this.poseBack(f, this.body);
    if (this.pad.visible && f.alt < 5e3) this.base.update(this.time, dt);
    // light: dim at night, tinted by air
    let day = clamp(dot(sun, U) * 4 + 0.6, 0, 1); if (f.alt > 60e3) { const d = -dot(f.pos, sun); day = d > 0 && f.r * f.r - d * d < b.R * b.R ? 0 : 1; }
    const dry = this.weather(f, dt, U, day); this.disc.visible = dry > 0.6;
    if (b.parent < 0) day = 1; const sol = len(me), tint = glowOf(b), dusk = f.trip ? clamp(1 - Math.log10(Math.max(1, sol / 1e13)) / 2.5, 0.1, 1) : 1; day *= dusk;   // starlight fades out on the long way between stars
    { const s = BODIES[b.star], k = clamp(Math.sqrt(s.R / sol / 4.65e-3), f.trip ? 0.03 : 0.25, 2.2); this.disc.scale.multiplyScalar(k); this.disc.material.color.setRGB(...(s.i ? hex(s.col).map((v, i) => v * v * [1, 0.95, 0.8][i]) : tint)); this.sun.color.setRGB(tint[0], 0.945 * tint[1], 0.863 * tint[2]); }
    if (this.pad.visible) this.base.night(1 - day);
    const airy = b.atm ? Math.exp(-Math.max(0, f.alt) / b.H / 1.6) : 0; this.sun.intensity = 3.1 * day * dry; this.sun.position.copy(S).multiplyScalar(o.home ? 700 : 320).add(this.sun.target.position.set(...C)); this.sun.target.updateMatrixWorld(); this.hemi.position.set(...U); this.hemi.intensity = (0.55 + 1.5 * airy * day) * (0.45 + 0.55 * dry) + this.zap * 2.5; if (b.sky) this.hemi.color.setRGB(...mix3([0.75, 0.78, 1], mix3(b.sky, [1, 1, 1], 0.45), airy)); this.hemi.groundColor.set(b.sea ? '#6d7658' : b.col).multiplyScalar(near ? 0.8 : 0.35);
    Ship.light(airy > 0.12 ? this.skies.air : b.star || f.trip ? this.skies.deep : this.skies.space, airy > 0.12 ? (0.25 + 0.75 * airy) * (0.12 + 0.88 * day) : 0.25 + 0.6 * day);
    const sc = this.sun.shadow.camera, sw = o.home ? 330 : clamp(Math.max(this.H * 0.62 + 6, this.sd * 0.42), 12, 85); if (Math.abs(sw / sc.right - 1) > 0.08) { sc.left = sc.bottom = -sw; sc.right = sc.top = sw; sc.far = o.home ? 1500 : 700; sc.updateProjectionMatrix(); this.sun.shadow.normalBias = 0.02 + sw * 0.0012; }   // tight shadows on small ships
    this.r.shadowMap.autoUpdate = true; this.sun.castShadow = f.agl < 400 || this.sd < 260;
    // ship
    const com = comOf(f.secs); this.attitude(f, o, E, U, Z, dt); this.body.position.y = -com; const N = f.nose, Rt = f.right, Rf = f.roof, puff = (p, v, ...a) => this.smoke.add(...p, ...v, ...a);
    {                                    // panels slide out once there is no wind to tear them off; wheels turn with the ground
      if (this.gear !== this.body) { this.gear = this.body; this.wings = []; this.wheels = []; this.struts = []; this.flaps = []; this.cones = []; this.doors = []; this.body.traverse(m => { if (m.userData.door) this.doors.push(m); if (m.userData.flap) this.flaps.push(m); if (m.userData.cone) this.cones.push(m); if (m.userData.strut) this.struts.push(m); if (m.userData.wing) this.wings.push(m); if (m.userData.wheel) this.wheels.push(m); }); }
      const s0 = f.secs[0], out = !o.yard && f.launched && !f.shell && (!f.inAir || f.landed) && !f.dead; this.open = clamp((this.open || 0) + (out ? dt : -dt * 2) * 0.4, 0, 1); for (const w of this.wings) w.scale.x = 0.05 + 0.95 * this.open; this.flare = clamp((this.flare || 0) + (f.flapping && !o.yard && !f.dead ? dt : -dt) * 1.5, 0, 1); for (const w of this.flaps) w.rotation.z = -1.15 * this.flare; this.gulp = clamp((this.gulp ?? 1) + (o.yard || !f.launched || s0.air ? dt : -dt) * 0.8, 0, 1); for (const w of this.cones) w.position.y = w.userData.cone * (1 - this.gulp) - 0.1; this.ajar = clamp((this.ajar || 0) + (o.yard ? (o.ajar ? dt : -dt) * 1.4 : f.doors ? dt * 0.7 : -dt * 0.7), 0, 1); for (const w of this.doors) w.rotation.y = w.userData.door * 2.1 * this.ajar * this.ajar * (3 - 2 * this.ajar); for (const w of this.wheels) w.rotation.z = -(f.odo || 0) / 0.66; { const up = f.launched && !f.landed && !f.rolling && f.agl > 60 && !(f.agl < 600 && f.vert < 0 && f.air.v < 160) ? 1 : 0; this.tuck = clamp((this.tuck || 0) + clamp(up - (this.tuck || 0), -1, 1) * Math.min(1, dt * 1.6), 0, 1); for (const w of this.struts) { w.rotation.x = -this.tuck * 1.5; w.visible = this.tuck < 0.97; } }
      if (f.drilling && dt && Math.random() < 0.6) for (const k of [-1, 1]) puff(add(mul(Rt, k * 2.6), N, -com), add(add(mul(Rt, k * 2), U), Rf, Math.random() - 0.5), 1.2, 0.35, 0.9);
    }
    const s = f.secs[0], rho = f.rho(), on = !f.dead && !o.yard; let F = 0;
    for (const m of this.flames) { const p = on && (s.lit || s.klit) ? (m.sip ? (f.sips ? f.lvl : 0) : !m.solid && !s.lit ? 0 : m.solid ? (s.klit && s.kf > 0 ? 1 : 0) : s.fuel > 0 ? f.lvl : 0) : 0; m.m.visible = p > 0; if (!p || m.jet && !f.breath || m.duo && ((m.duo === 'jet') !== !!s.air || s.air && !f.breath)) { m.m.visible = false; continue; } if (!m.jet) F = Math.max(F, p); const thin = 1 - Math.min(1, rho / 1.2), wide = 1 + thin ** 3 * (m.vac ? 3 : 7), L = m.r * (13 + 9 * p + thin ** 3 * 22) * (1 + 0.05 * Math.random()); m.m.scale.set(1, L, 1); m.m.material.uniforms.w.value = wide * 1.6; m.m.material.uniforms.t.value = this.time; m.m.material.uniforms.p.value = (0.45 + 0.55 * p) * (1 - 0.72 * thin ** 3); }
    { const M = this.body.userData.grime; if (M && !o.yard) { const gone = 1 - s.fuel / (s.cap || 1), k = f.launched && s.F ? clamp(gone * 0.75 + (f.landed ? 0.2 : 0), 0, 0.9) : 0; M[0].opacity = s.back ? 0.85 : k; } }      // the bottom of a stage blackens as it burns
    Ship.glow(F * 1.6); this.shake = on ? F * (0.25 + Math.min(1, rho)) * 0.6 + Math.min(1.5, f.heat * 1.4) + (f.buff || 0) * 1.1 : 0;
    const bl = s.y0 - com; this.glow.intensity = F * 9000; this.glow.position.set(...mul(N, bl - 10));
    this.xenon(f, !o.yard && !o.home && !o.title && f.landed && f.body === HOME && this.pad.visible ? 1 - day : 0);
    // lamps: a beam that looks where it is needed (the port, the ground, or ahead), a soft wash on the hull, red and green at the sides
    { const lit = f.lamps && !f.dead && !f.flat, dark = 1 - 0.85 * day, secs = Sim.own(f.secs), y0 = bottomOf(secs), y1 = topOf(secs), wd = this.wide || 1.5; Ship.blink(this.bulbs, !!lit, this.time); Ship.cabin(lit ? 0.04 + 1.18 * dark * dark : 0, 0.2 + 0.8 * dark);
      this.floods.forEach((q, i) => { q.intensity = lit ? (2 + 0.22 * (y1 - y0)) * dark : 0; q.position.set((i ? 1 : -1) * (wd + 2.5), y0 + (y1 - y0) * (i ? 0.72 : 0.28), (i ? 1 : -1) * (wd + 2.5)); }); }
    { const lit = f.lamps && on && !f.flat && !o.title && (f.launched || day < 0.5), tg = lit && f.target && !f.landed && f.relative(), low = lit && !f.plane && !(tg && tg.d < 600) && f.alt - Math.max(0, height(b, ...U)) < 2500, wd = this.wide || 1.5; this.beam.visible = this.wash.visible = !!lit; this.beam.intensity = lit ? 90 : 0; this.wash.intensity = lit ? 0.5 * (this.H + 14) * (1 - 0.8 * day) : 0;
      if (lit) { const top = topOf(f.secs) - com, dir = tg && tg.d < 600 ? unit(tg.p) : low ? mul(U, -1) : N, side = add(mul(Rt, wd + 1.5), Rf, 1.2), at = low ? side : add(side, N, top); this.beam.angle = low ? 0.85 : 0.42; this.beam.position.set(...at); this.beam.target.position.set(...add(at, dir, 50)); this.beam.target.updateMatrixWorld(); const cp = this.cam.position; const wp = spinAbout([cp.x, cp.y, cp.z], U, 0.95); this.wash.position.set(...wp).setLength(this.H * 0.8 + 8).add(new T.Vector3(...mul(U, this.H * 0.45))); }
    }
    { const u = this.land.mat.uniforms, cp = this.cam.position, bm = this.beam; u.uLk.value.set(bm.intensity * 0.35, Math.cos(bm.angle), Math.cos(bm.angle * 0.45)); u.uLp.value.copy(bm.position).sub(cp); u.uLd.value.copy(bm.target.position).sub(bm.position).normalize(); u.uFk.value = F * 900 * (1 - 0.85 * day); u.uFp.value.copy(this.glow.position).sub(cp); }
    const mv = this.last && this.last.b === b.i ? add(f.pos, this.last.p, -1) : [0, 0, 0]; this.last = { p: f.pos, b: b.i };
    if (len(mv) > 4000) this.smoke.clear();
    const W = this.wide, gy = -f.agl - (com - bottomOf(f.secs)) + 1.5, drift = dt ? mul(mv, 0.02 / dt) : [0, 0, 0], any = k => (Math.random() - 0.5) * k;
    if (F && dt && !f.prone && f.agl < 90) this.scour(f, mul(U, gy), U, W, f.agl, F);
    if (F && rho > 0.02 && dt) {      // the trail: a solid booster leaves a thick white column, a liquid engine only a thin haze, and high up its water freezes into a streak
      const solid = f.solids && !f.sips, ice = smooth(0.12, 0.2, rho) * (1 - smooth(0.36, 0.5, rho)), a = solid ? 0.8 : 0.1 + 0.3 * ice, rate = solid ? 48 : f.prone ? 14 : 26, vv = len(mv) / dt; this.lag = Math.min(4, (this.lag || 0) + dt * Math.min(110, rate + vv * 0.05));
      for (; this.lag >= 1; this.lag--) { const l = bl - W * (solid ? 6 + 6 * Math.random() : 11 + 9 * Math.random()), back = Math.random(); if (-l > -gy + f.agl * 0 && f.agl < 90 && -l > -gy) continue; puff(add(add(add(mul(N, l), Rt, any(W)), Rf, any(W)), mv, -back), add(drift, [any(5), any(5), any(5)]), W * (1.8 + Math.random() * 1.4), a * Math.min(1, rho * 5), solid ? 0.9 + 0.1 * Math.random() : 0.85, { c: solid || ice > 0.4 ? [1, 0.98, 0.95] : [0.86, 0.76, 0.66], soft: solid ? 0.1 : 0.7, life: solid ? 9 + 6 * Math.random() : ice > 0.4 ? 9 : 4, grow: solid ? 5 : 3.5, rise: 0.2, drag: 1.1 }); }
    }
    if (f.rolling && this.time - (this.skid || 0) < 0.5 && dt) for (const k of [-1, 1]) puff(add(mul(U, -f.agl - Sim.gearH(f.secs) + 0.4), Rt, k * 2.4), [any(3), any(3), any(3)], 1.6, 0.5, 1);   // tyres
    if (on && b.i === HOME && f.landed && !f.launched && !f.prone && dt && Math.random() < 0.5) { const e = f.secs[Math.floor(Math.random() * f.secs.length)], k = e.r; { const a = Math.random() < 0.6 ? 0.4 : Math.random() * Sim.TAU, y = e.y0 + (e.y1 - e.y0) * 0.9 - com; puff(add(add(mul(N, y), Rt, Math.cos(a) * k), Rf, Math.sin(a) * k), add(mul(Rt, 3 + 2 * Math.random()), mul(N, -1.4), 1), 1.1, 0.22, 1, { c: [1.5, 1.52, 1.55], soft: 0.75, life: 2.6, grow: 2.2, rise: -0.5, drag: 0.9 }); } }   // boil-off venting
    if (on && f.vert < 0 && f.heat > 0.3 && dt) for (let i = 0; i < 3; i++) { const V = unit(f.vel), L = topOf(f.secs) - s.y0, side = square(Rf, V); puff(add(add(mul(V, Math.random() * L * 0.4), side, any(5)), cross3(V, side), any(2.4)), add(mul(mv, 1 / dt), V, -40), 2 + 4 * f.heat, 0.5 * Math.min(1, f.heat * 1.5), 1.2 + 0.8 * Math.random()); }
    if (on && dt && f.puffing && !f.landed) { const I = f.input, J = mul(add(add(mul(N, I.tx || 0), Rt, -(I.ty || 0)), Rf, I.tz || 0), -1), L = (topOf(f.secs) - s.y0) / 2, side = square(Rt, unit(J)); for (const k of [-1, 1]) for (const z of [-1, 1]) puff(add(add(add(mul(N, L * k * 0.8), side, W * z * Math.abs(I.tx || 0)), J, W), Rf, any(W)), add(mul(J, 9), Rf, any(2)), 0.5, 0.35, 1); }
    this.smoke.m.material.uniforms.h.value = this.h * this.r.getPixelRatio() / 2 / Math.tan(cam.fov * Math.PI / 360) * 2; this.smoke.m.material.uniforms.l.value = 0.25 + 0.75 * day; this.smoke.m.material.uniforms.s.value.copy(S).transformDirection(cam.matrixWorldInverse); { const q = this.smoke.m.material.uniforms; q.gp.value.set(...mul(N, bl - W * 3)).applyMatrix4(cam.matrixWorldInverse); q.gk.value += ((F && !f.flat ? 0.38 + 0.3 * F : 0) - q.gk.value) * Math.min(1, dt * 9); q.gr.value = 9 + W * 7; } this.smoke.step(dt, ...mv, U);
    for (const d of this.debris) { const step = dt; dt = d.t === undefined ? 0 : clamp(f.t - d.t, 0, 0.6); d.t = f.t; d.life -= step; const r = len(d.p), rh = Sim.airAt(b, r - b.R), k = 1 / (1 + 0.00015 * rh * len(d.v) * dt); d.v = mul(add(d.v, d.p, -b.mu / r ** 3 * dt), k); d.p = add(d.p, d.v, dt); d.h.rotateZ(d.w * dt); d.h.position.set(...add(d.p, f.pos, -1)); if (r < b.R + height(b, ...mul(d.p, 1 / r)) || f.warp > 0 && f.canRail() || d.life < 0) { d.life = -1; this.scene.remove(d.h); d.h.traverse(m => m.isMesh && m.geometry.dispose()); } dt = step; } this.debris = this.debris.filter(d => d.life > 0);
    // parachute trails the airflow
    const K = this.canopy, full = f.chute === 2 && !f.landed && !f.dead ? (0.22 + 0.78 * Math.min(1, f.reef * 1.1)) : 0; if (f.landed && !f.dead && K.userData.s > 0.25 && !K.userData.fall) K.userData.fall = 0.01; if (!f.landed || f.dead) K.userData.fall = 0; const fl = K.userData.fall ? K.userData.fall += dt : 0; if (!fl) K.userData.s += (full - K.userData.s) * Math.min(1, dt * 3); else if (fl > 11) { K.userData.s = Math.max(0, K.userData.s - dt * 0.4); if (!K.userData.s) K.userData.fall = 0; } K.visible = K.userData.s > 0.03 && !f.dead;
    if (K.visible) { const e = topOf(f.secs) - com, z = K.userData.s; K.scale.set(z * 2.6, (0.4 + 0.6 * z) * 2.6, z * 2.6); K.position.set(...mul(N, e + 28.6 * (0.4 + 0.6 * z))); K.quaternion.copy(this.ship.quaternion); if (fl) { const q = Math.min(1, fl / 9), an = 1.5 * q * q * (3 - 2 * q), D = add(mul(N, Math.cos(an)), Rt, Math.sin(an)); K.position.set(...add(mul(N, e), D, 28.6 * (0.4 + 0.6 * z))); K.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(vec(N), vec(D))); K.scale.x *= 1 - 0.5 * q; K.scale.z *= 1 - 0.25 * q; K.scale.y *= 1 + 0.12 * Math.sin(fl * 3) * (1 - q); } }      // the air goes out of it and it tips over sideways
    if (o.tube) { const hid = this.scene.children.filter(c => c.visible && c !== this.ship && !c.isLight && c !== this.sun.target); hid.forEach(c => { c.visible = false; }); this.r.render(this.scene, cam); hid.forEach(c => { c.visible = true; }); return; }      // in the wind tunnel there is only the ship
    this.r.render(this.scene, cam);
  }
}
window.View = View; View.courier = courier;
})();
