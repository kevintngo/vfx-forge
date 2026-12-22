(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;
  const norm = v3.norm;
  const TAU = Math.PI * 2;

  const T0 = 0.7;
  const DUR = 10;
  const OM = TAU / DUR;
  const MOON_VIS = norm([0.36, 0.232, -0.9]);
  const KEY = MOON_VIS;
  const SHIP = [-13.6, 0.0, -21.0];
  const SHIP_YAW = -0.35;
  const SHIP_SC = 1.28;
  const SHIP_C = Math.cos(SHIP_YAW), SHIP_S = Math.sin(SHIP_YAW);
  const shipWorld = (x, y, z) => [SHIP[0] + SHIP_SC * (SHIP_C * x + SHIP_S * z), SHIP[1] + SHIP_SC * y, SHIP[2] + SHIP_SC * (-SHIP_S * x + SHIP_C * z)];
  const LAMPS = [[-2.1, 0.70, 0.30], [-0.55, 0.60, 0.345], [1.55, 0.70, 0.375], [2.98, 0.8, 0.215], [1.68, 1.17, 0.285], [-4.55, 0.56, 0.2]]
    .map((l) => shipWorld(...l));
  const SEARCH_POS = shipWorld(1.135, 1.255, 0.545);
  const BUOY = [3.9, 0.0, 6.3];
  const FOAM_SIZE = 30.0;
  const HARBOR = (() => {
    const R = FX.rng(2718), out = [];
    const add = (az, D, y, c, k) => out.push({ p: [-0.9 + Math.sin(az) * D, y, 15.2 - Math.cos(az) * D], c: c.map((v) => v * k) });
    const warm = [1.0, 0.6, 0.24], lamp = [1.0, 0.8, 0.52], white = [0.82, 0.9, 1.0];
    const village = (az, spread, D, n, hill) => {
      for (let i = 0; i < n; i++) {
        const u = R() - 0.5, c = R(), y = 0.35 + hill * R() * R() * (1 - 2 * Math.abs(u)), q = R(), col = c < 0.68 ? warm : c < 0.9 ? lamp : white, d = D * (0.96 + 0.08 * R());
        add(az + u * spread, d, y, col, 0.08 + 1.6 * q * q * q * q);
        if (R() < 0.34) for (let k = 1; k < 2 + Math.floor(3 * R()); k++) add(az + u * spread + k * 1.9 / d, d, y, warm, 0.06 + 0.12 * R());
      }
    };
    village(-0.004, 0.05, 150, 8, 2.2);
    village(0.19, 0.075, 420, 13, 8.0);
    village(0.575, 0.06, 380, 6, 4.0);
    add(0.53, 95, 0.55, [1.0, 0.08, 0.04], 0.2); add(0.566, 97, 0.55, [0.08, 1.0, 0.45], 0.14);
    add(0.45, 210, 0.7, [1.0, 0.08, 0.04], 0.18); add(0.466, 213, 0.7, [0.08, 1.0, 0.45], 0.13);
    return out;
  })();
  const HARBOR_GLSL = `
const vec3 HP[${HARBOR.length}] = vec3[${HARBOR.length}](${HARBOR.map((l) => `vec3(${l.p.map((v) => v.toFixed(3)).join(',')})`).join(',')});
const vec3 HC[${HARBOR.length}] = vec3[${HARBOR.length}](${HARBOR.map((l) => `vec3(${l.c.map((v) => v.toFixed(3)).join(',')})`).join(',')});`;
  const CLOUD_SEED = 4;
  const CLOUD_CUT = `
#include <common>
uniform vec2 uSize;
out vec4 o;
void main(){
  float az = gl_FragCoord.x / uSize.x * 360.0;
  float el = degrees(pow(saturate((gl_FragCoord.y - 0.5) / (uSize.y - 1.0)), 1.0 / 0.7) * PI * 0.5);
  float low = mix(6.75, 5.87, smoothstep(197.55, 197.95, az));
  low = mix(low, 6.08, smoothstep(199.9, 200.15, az));
  float cut = smoothstep(196.6, 196.95, az) * (1.0 - smoothstep(202.55, 202.95, az))
            * smoothstep(low - 0.07, low + 0.07, el) * (1.0 - smoothstep(9.3, 9.8, el));
  float k = 1.0 - cut;
  o = vec4(sqrt(k), sqrt(k), k, k);
}`;
  const CLOUD_CUT_FINE = `
#include <common>
uniform vec4 uRect, uView;
out vec4 o;
float scrap(vec2 q, vec2 az, float top, float soft){
  return smoothstep(az.x - 0.5, az.x + 0.5, q.x) * (1.0 - smoothstep(az.y - 0.5, az.y + 0.5, q.x)) * (1.0 - smoothstep(top - soft, top + soft, q.y));
}
void main(){
  vec2 q = degrees(vec2(uView.x + (gl_FragCoord.x - uRect.x) / uRect.z * uView.y, uView.z + (gl_FragCoord.y - uRect.y - 0.5) / (uRect.w - 1.0) * uView.w));
  q.x = mod(q.x, 360.0);
  float k = 1.0 - max(scrap(q, vec2(152.6, 156.6), 2.75, 0.2), scrap(q, vec2(168.6, 172.6), 4.5, 0.4));
  o = vec4(sqrt(k), sqrt(k), k, k);
}`;
  const CAPE_CTRL = [
    [-120, 40, 12], [-66, -4, 12.5], [-45, -17, 13.0], [-32, -28, 12.4], [-26.5, -36, 11.4], [-22.5, -43, 10.4],
    [-24.5, -48.5, 8.0], [-24, -54.5, 9.8], [-19, -58, 8.6], [-14, -59.5, 6.8], [-11.5, -63.5, 5.9], [-7.5, -65.5, 4.1],
    [-5.8, -69.5, 2.5], [-9, -74, 4.0], [-22, -80, 6.6], [-48, -93, 8.6], [-120, -120, 9],
  ];
  const CAPE = (() => {
    const C = CAPE_CTRL, pts = [];
    for (let i = 1; i < C.length - 2; i++) {
      const P = [C[i - 1], C[i], C[i + 1], C[i + 2]], k = [0];
      for (let j = 1; j < 4; j++) k.push(k[j - 1] + Math.max(1e-3, Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1])) ** 0.5);
      for (let n = 0; n < 60; n++) {
        const t = k[1] + (k[2] - k[1]) * (n / 60);
        const L = (a, b, ta, tb) => [0, 1, 2].map((j) => ((tb - t) * a[j] + (t - ta) * b[j]) / (tb - ta));
        const A1 = L(P[0], P[1], k[0], k[1]), A2 = L(P[1], P[2], k[1], k[2]), A3 = L(P[2], P[3], k[2], k[3]);
        pts.push(L(L(A1, A2, k[0], k[2]), L(A2, A3, k[1], k[3]), k[1], k[2]));
      }
    }
    pts.push(C[C.length - 2].slice());
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const len = acc[acc.length - 1];
    const raw = (s) => {
      const u = FX.clamp(s, 0, len);
      let lo = 0, hi = acc.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] <= u) lo = m; else hi = m; }
      const f = (u - acc[lo]) / Math.max(acc[hi] - acc[lo], 1e-6);
      return [0, 1, 2].map((j) => pts[lo][j] + (pts[hi][j] - pts[lo][j]) * f);
    };
    const at = (s) => {
      const p = raw(s), a = raw(s - 0.7), b = raw(s + 0.7);
      const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
      return { x: p[0], z: p[1], H: p[2], nx: -tz / l, nz: tx / l };
    };
    return { len, at };
  })();
  const GULLIES = [[55.5, 1.0, 1.9], [68.5, 1.9, 2.6], [81.5, 0.9, 1.7], [94.0, 0.7, 1.0], [33.0, 1.4, 1.6]];
  const BUTTRESSES = [[49.2, 2.6, 1.2], [76.0, 3.2, 1.0]];
  const faceSet = (s) => {
    let v = 0.75 * Math.sin(0.29 * s + 1.3) + 0.5 * Math.sin(0.77 * s + 4.1) + 0.28 * Math.sin(1.73 * s + 0.7);
    for (const [g, w, d] of GULLIES) v -= d * Math.exp(-(((s - g) / w) ** 2));
    for (const [b, w, d] of BUTTRESSES) v += d * FX.smoothstep(b - 2.2 * w, b - 0.2 * w, s) * (1 - FX.smoothstep(b + 0.55 * w, b + 0.75 * w, s));
    return v;
  };
  const f5 = (x) => x.toFixed(5);
  const v4a = (name, list) => `const vec4 ${name}[${list.length}] = vec4[${list.length}](${list.map((e) => `vec4(${e.map(f5).join(',')})`).join(',')});`;
  const capeSamples = (ranges) => {
    const out = [];
    for (const [a, b, n] of ranges) for (let i = 0; i < n; i++) { const s = a + ((b - a) * i) / n; const p = CAPE.at(s); out.push([p.x, p.z, p.H, s]); }
    const s = ranges[ranges.length - 1][1], p = CAPE.at(s);
    out.push([p.x, p.z, p.H, s]);
    return out;
  };
  const CAPE_FINE = capeSamples([[0, 36, 6], [36, 112, 40], [112, CAPE.len, 4]]);
  const CAPE_SURF = capeSamples([[40, 56, 5], [56, 104, 18]]);
  const capeGLSL = (name, list) => `
${v4a(`${name}_P`, list)}
vec3 ${name}(vec2 p){
  float best = 1e12, side = 1.0, bs = 0.0, bh = 0.0;
  for (int i = 0; i < ${list.length - 1}; i++){
    vec4 A = ${name}_P[i], B = ${name}_P[i + 1];
    vec2 ba = B.xy - A.xy, pa = p - A.xy;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    vec2 q = pa - ba * h; float d = dot(q, q);
    if (d < best){ best = d; side = ba.x * pa.y - ba.y * pa.x < 0.0 ? -1.0 : 1.0; bs = mix(A.w, B.w, h); bh = mix(A.z, B.z, h); }
  }
  float f = 0.75 * sin(0.29 * bs + 1.3) + 0.5 * sin(0.77 * bs + 4.1) + 0.28 * sin(1.73 * bs + 0.7);
  ${GULLIES.map(([g, w, d]) => `f -= ${f5(d)} * exp(-sq((bs - ${f5(g)}) / ${f5(w)}));`).join(' ')}
  ${BUTTRESSES.map(([b, w, d]) => `f += ${f5(d)} * smoothstep(${f5(b - 2.2 * w)}, ${f5(b - 0.2 * w)}, bs) * (1.0 - smoothstep(${f5(b + 0.55 * w)}, ${f5(b + 0.75 * w)}, bs));`).join(' ')}
  return vec3(sqrt(best) * side - f, bh, bs);
}`;
  const FARCAPE = `
float farCapeSD(vec2 p){
  vec2 a = vec2(-120.0, -150.0), b = vec2(2.0, -142.0), ba = b - a, pa = p - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(30.0, 5.0, h) + 22.0 * (fbm2(p * 0.04 + 19.0, 4) - 0.47) + 6.5 * (fbm2(p * 0.075, 4) - 0.47);
}`;
  const TERRAIN_HEIGHT = `
#include <common>
${capeGLSL('capeSD', CAPE_FINE)}
${FARCAPE}
float bedded(float y, vec2 p, float stepH, float k){
  float q = (y + 0.07 * p.x + 1.1 * (fbm2(p * 0.19, 3) - 0.47)) / stepH;
  return mix(y, y + (smoothstep(0.42, 0.9, fract(q)) - fract(q)) * stepH, k);
}
float fxHeight(vec2 p){
  vec3 c = capeSD(p);
  float d = c.x, inland = -3.15 - d;
  float fd = farCapeSD(p);
  float base = -16.0 + 13.6 * smoothstep(11.0, -1.0, min(max(d, -1.0), fd));
  float top = c.y - 0.8 + 0.8 * smoothstep(0.0, 2.4, inland) + 0.3 * tfbm(p * 0.3, 4)
    + smoothstep(2.0, 18.0, inland) * (1.2 + 6.0 * max(tridge(p * 0.045, 5) - 0.2, 0.0));
  float h = mix(base, top, smoothstep(-0.15, 0.3, inland));
  float farLand = smoothstep(2.0, -4.0, fd);
  float farRise = 2.0 + 10.0 * smoothstep(-1.0, -22.0, fd) + 6.0 * (tridge(p * 0.035 + 8.0, 5) - 0.25);
  farRise = bedded(max(farRise, 1.0), p, 3.6, 0.6);
  h = max(h, mix(base, farRise, farLand));
  return h + 0.2 * tfbm(p * 0.19, 4) * step(1.5, inland) + 0.4 * tridge(p * 0.62, 3) * farLand;
}`;
  const COAST = `${capeGLSL('capeSD', CAPE_SURF)}\n${FARCAPE}`;
  const rockHash = (x, y, z) => {
    let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x1b873593);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const rn = (x, y, z) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const L = (a, b, t) => a + (b - a) * t;
    return L(L(L(rockHash(ix, iy, iz), rockHash(ix + 1, iy, iz), fx), L(rockHash(ix, iy + 1, iz), rockHash(ix + 1, iy + 1, iz), fx), fy),
      L(L(rockHash(ix, iy, iz + 1), rockHash(ix + 1, iy, iz + 1), fx), L(rockHash(ix, iy + 1, iz + 1), rockHash(ix + 1, iy + 1, iz + 1), fx), fy), fz);
  };
  const rf = (x, y, z, oct) => {
    let a = 0.5, s = 0;
    for (let i = 0; i < oct; i++) { s += a * (rn(x, y, z) - 0.5) * 2; x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; z = z * 2.03 + 3.1; a *= 0.5; }
    return s * 0.5;
  };
  const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const CARVE = 14;

  const mesher = () => {
    let V = new Float32Array(CARVE * 262144), I = new Uint32Array(3 * 524288), nv = 0, ni = 0;
    const m = {
      vert(p, a, b) {
        if ((nv + 1) * CARVE > V.length) { const W = new Float32Array(V.length * 2); W.set(V); V = W; }
        const o = nv * CARVE;
        V[o] = p[0]; V[o + 1] = p[1]; V[o + 2] = p[2];
        V[o + 6] = a[0]; V[o + 7] = a[1]; V[o + 8] = a[2]; V[o + 9] = a[3];
        V[o + 10] = b[0]; V[o + 11] = b[1]; V[o + 12] = b[2]; V[o + 13] = b[3];
        return nv++;
      },
      tri(i, j, k) {
        if (ni + 3 > I.length) { const W = new Uint32Array(I.length * 2); W.set(I); I = W; }
        I[ni++] = i; I[ni++] = j; I[ni++] = k;
      },
      quad(a, b, c, d) { m.tri(a, b, c); m.tri(b, d, c); },
      finish() {
        for (let t = 0; t < ni; t += 3) {
          const i = I[t] * CARVE, j = I[t + 1] * CARVE, k = I[t + 2] * CARVE;
          const ux = V[j] - V[i], uy = V[j + 1] - V[i + 1], uz = V[j + 2] - V[i + 2];
          const wx = V[k] - V[i], wy = V[k + 1] - V[i + 1], wz = V[k + 2] - V[i + 2];
          const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
          for (const q of [i, j, k]) { V[q + 3] += x; V[q + 4] += y; V[q + 5] += z; }
        }
        for (let i = 0; i < nv; i++) {
          const o = i * CARVE + 3, l = Math.hypot(V[o], V[o + 1], V[o + 2]) || 1;
          V[o] /= l; V[o + 1] /= l; V[o + 2] /= l;
        }
        return { vertices: V.subarray(0, nv * CARVE), indices: I.subarray(0, ni), verts: nv, tris: ni / 3 };
      },
    };
    return m;
  };

  const strata = (seed, s0, s1) => {
    const R = FX.rng(seed), joints = [], beds = [];
    for (let s = s0 - 1.5; s < s1 + 1.5;) {
      const br = [0.8 + 5 * R(), 3 + 7 * R(), 6 + 7 * R()];
      joints.push({
        s, open: R() < 0.48 ? 0.5 + 0.55 * R() : 0.16 * R(), tone: R(), top: -0.55 * R() * R(),
        off: (R() - 0.5) * 0.34 - (R() < 0.08 ? 0.45 : 0), br, offs: [(R() - 0.6) * 0.3, (R() - 0.6) * 0.28, (R() - 0.64) * 0.26],
        lo: R() < 0.45 ? -1 + 7 * R() : -30, hi: R() < 0.45 ? 3 + 9 * R() : 50,
      });
      s += 0.35 + 4.8 * Math.pow(R(), 2.3);
    }
    for (let y = -16; y < 30;) {
      const massive = R() < 0.16;
      beds.push({ y, prot: (R() - 0.5) * (massive ? 0.6 : 0.36), plane: R() < 0.45 ? 0.05 + 0.13 * R() : 0.01, tone: R() });
      y += massive ? 1.6 + 2.1 * R() : 0.24 + 1.08 * R() * R();
    }
    const lean = (x) => 0.2 * Math.sin(x * 0.11 + 0.7) + 0.12 * Math.sin(x * 0.047 + 2.6);
    const bound = (i, y) => joints[i].s + lean(joints[i].s) * (y - 4) + 0.3 * (rn(y * 0.55, i * 7.3, 0.5) - 0.5);
    const offAt = (J, s, y) => {
      let off = J.off;
      for (let k = 0; k < 3; k++) off += J.offs[k] * sst(J.br[k] - 0.035, J.br[k] + 0.035, y + 0.25 * (s - J.s));
      return off;
    };
    const fold = (s) => 0.11 * (s - 70) + 1.9 * Math.sin(s * 0.092 + 0.4) + 0.75 * Math.sin(s * 0.27 + 2.1)
      + 1.5 * sst(68.1, 68.5, s) - 1.1 * sst(81.3, 81.7, s) + 0.8 * sst(55.2, 55.6, s);
    const at = (s, y) => {
      let lo = 0, hi = joints.length - 1;
      while (hi - lo > 1) { const c = (lo + hi) >> 1; if (joints[c].s <= s) lo = c; else hi = c; }
      let i = lo;
      while (i > 0 && bound(i, y) > s) i--;
      while (i < joints.length - 2 && bound(i + 1, y) <= s) i++;
      const J = joints[i], e0 = s - bound(i, y), e1 = bound(i + 1, y) - s, e = Math.max(0, Math.min(e0, e1));
      const k_ = e0 < e1 ? i : i + 1, K_ = joints[k_];
      const alive = sst(K_.lo - 0.8, K_.lo + 0.8, y) * (1 - sst(K_.hi - 0.8, K_.hi + 0.8, y));
      const open = K_.open * alive * sst(0.3, 0.62, rn(y * 0.42 + k_ * 3.7, k_ * 1.9, 5.5));
      const other = joints[Math.max(0, Math.min(joints.length - 1, e0 < e1 ? i - 1 : i + 1))];
      const soft = 1.4 - 1.37 * alive;
      let off = offAt(J, s, y);
      off += (offAt(other, s, y) - off) * 0.5 * (1 - sst(0, soft, e));
      const crack = open * (1 - sst(0.015, 0.11, e));
      const chamfer = -0.12 * alive * (1 - sst(0, 0.24, e)) ** 2;
      const yb = y - fold(s) - 1.3 * (rn(s * 0.065, 0.3, 7.7) - 0.5) - 0.35 * (rn(s * 0.3, 2.3, 1.7) - 0.5);
      let a = 0, b = beds.length - 1;
      while (b - a > 1) { const c = (a + b) >> 1; if (beds[c].y <= yb) a = c; else b = c; }
      const B = beds[a], N = beds[b], P = beds[Math.max(a - 1, 0)];
      const dn = yb - B.y, up = N.y - yb;
      const fade = (q) => 0.15 + 1.7 * sst(0.25, 0.75, rn(s * 0.14 + q * 3.1, q * 1.7, 2.5));
      let prot = B.prot * fade(a);
      if (dn < 0.035) prot = P.prot * fade(a - 1) + (prot - P.prot * fade(a - 1)) * sst(-0.035, 0.035, dn);
      else if (up < 0.035) prot += (N.prot * fade(b) - prot) * sst(-0.035, 0.035, -up);
      const plane = (dn < up ? B.plane : N.plane) * (1 - sst(0.012, 0.08, Math.min(dn, up)));
      return { d: off + chamfer - 0.66 * crack + prot - plane, joint: Math.max(crack, plane * 4.5), tone: B.tone * 0.6 + J.tone * 0.4, top: J.top, bedY: yb };
    };
    return { at };
  };

  const facet = (u, v, seed) => {
    const iu = Math.floor(u), iv = Math.floor(v);
    let d1 = 1e9, d2 = 1e9, h1 = 0, h2 = 0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cu = iu + i, cv = iv + j;
        const du = u - cu - 0.15 - 0.7 * rockHash(cu, cv, seed), dv = v - cv - 0.15 - 0.7 * rockHash(cu, cv, seed + 1);
        const d = Math.max(Math.abs(du), Math.abs(dv)) * 0.62 + Math.hypot(du, dv) * 0.38;
        if (d < d2) {
          const h = (rockHash(cu, cv, seed + 2) - 0.5) + (rockHash(cu, cv, seed + 3) - 0.5) * du * 0.9 + (rockHash(cu, cv, seed + 4) - 0.5) * dv * 0.9;
          if (d < d1) { d2 = d1; h2 = h1; d1 = d; h1 = h; } else { d2 = d; h2 = h; }
        }
      }
    }
    const e = d2 - d1;
    return [h2 + (h1 - h2) * (0.5 + 0.5 * sst(0, 0.05, e)), 1 - sst(0.015, 0.085, e)];
  };

  const buildHeadland = (m, DS) => {
    const K = strata(4127, 34, 108);
    const s0 = 34, s1 = 106, NU = Math.round((s1 - s0) / DS) + 1, NY = Math.round(14.4 / (DS * 1.12)), NC = 26;
    const R = FX.rng(5209), sockets = [];
    for (const [s, y, w, h, d] of [[45.5, 6.4, 2.3, 1.6, 0.6], [62.5, 6.9, 1.8, 0.9, 0.55], [74.5, 3.9, 2.1, 1.4, 0.65], [87.0, 2.6, 1.6, 0.8, 0.45]]) {
      sockets.push({ s, y, w, h, d, k: sockets.length });
    }
    for (let k = 0; k < 300 && sockets.length < 16; k++) {
      const q = { s: 52 + 50 * R(), y: 0.8 + 9.5 * R(), w: 0.5 + 1.0 * R() * R(), h: 0.1 + 0.14 * R() * R(), d: 0.14 + 0.24 * R(), k: sockets.length };
      if (sockets.some((o) => Math.abs(o.s - q.s) < o.w + q.w + 3.4 && Math.abs(o.y + 0.12 * (q.s - o.s) - q.y) < o.h + q.h + 1.6)) continue;
      sockets.push(q);
    }
    const bins = [];
    for (const q of sockets) for (let b = Math.floor((q.s - q.w - 0.3) / 2); b <= Math.floor((q.s + q.w + 0.3) / 2); b++) (bins[b] || (bins[b] = [])).push(q);
    const gullyDrop = (s) => GULLIES.reduce((v, [g, w, d]) => v + 0.55 * d * Math.exp(-(((s - g) / (w * 1.3)) ** 2)), 0);
    const arete = (s) => Math.max(BUTTRESSES.reduce((v, [b, w]) => Math.max(v, Math.exp(-(((s - b - 0.3 * w) / (0.9 * w)) ** 2))), 0), Math.exp(-(((s - 62.4) / 3.0) ** 4)));
    const bench = (s, H) => [0.32 + 0.3 * rn(s * 0.09, 4.4, 1.0), 0.85 * sst(0.45, 0.62, rn(s * 0.075, 9.9, 3.0)) * (1 - arete(s))];
    const D = new Float32Array(NU * NY), Y = new Float32Array(NU * NY), attr = new Array(NU * NY), col = new Array(NU);
    for (let i = 0; i < NU; i++) {
      const s = s0 + i * DS, P = CAPE.at(s), mean = faceSet(s);
      const lip = P.H + 2.6 * (rn(s * 0.19, 2.2, 0.5) - 0.5) + 1.1 * (rn(s * 0.55, 7.7, 0.5) - 0.5) + 0.4 * (rn(s * 1.6, 1.7, 0.5) - 0.5) - gullyDrop(s) + K.at(s, P.H - 1).top;
      col[i] = { s, P, lip, mean };
      const [by, bk] = bench(s, P.H);
      for (let j = 0; j < NY; j++) {
        const y = -1.1 + (lip + 1.1) * (j / (NY - 1)), v = Math.max(0, y / P.H), c = K.at(s, y);
        let d = c.d;
        const ar = arete(s);
        d += 0.4 * (1 - sst(0.1, 2.6, y)) * (1 - 0.8 * ar) - (0.75 * (1 - 0.6 * ar) + 0.45 * rn(s * 0.11, 0.7, 8.0) * (1 - ar)) * v * v;
        d -= (0.3 + 0.75 * rn(s * 0.6, 3.3, 1.1)) * Math.exp(-(((y - 0.18) / 0.3) ** 2));
        d += bk * (0.22 - 0.6 * sst(by - 0.015, by + 0.015, v + 0.05 * (rn(s * 0.8, y, 4.0) - 0.5)));
        const wu = 0.55 * rf(s * 0.4, y * 0.5, 1.3, 2), wv = 0.4 * rf(s * 0.45, y * 0.45, 7.3, 2);
        const big = facet((s + wu) / 2.1 + y * 0.12, (y - 0.35 * c.bedY + wv) / 1.25, 71);
        const small = facet((s + wu * 1.7) / 0.72 - y * 0.2, (c.bedY + wv) / 0.5, 173);
        d += (0.42 - 0.16 * ar) * big[0] + 0.24 * small[0];
        const crack = Math.max(big[1] * sst(0.45, 0.65, rn(s * 0.5, y * 0.6, 2.0)), 0.6 * small[1] * sst(0.55, 0.72, rn(s * 0.9, y * 1.1, 6.0)));
        d -= 0.16 * crack;
        let fresh = 0;
        for (const q of bins[Math.floor(s / 2)] || []) {
          const yy = y - q.y - (0.12 + 0.2 * (q.k % 3 - 1)) * (s - q.s), taper = 1 - 0.55 * Math.max(-1, Math.min(1, yy / (q.h + 0.05))) * ((q.k & 1) ? 1 : -1);
          const e = Math.max(Math.abs(s - q.s) - q.w * taper, Math.abs(yy) - q.h) + 0.55 * (rn(s * 1.3, y * 1.6, q.k) - 0.5) + 0.3 * (rn(s * 3.7, y * 4.3, q.k + 2.0) - 0.5);
          if (e > 0.06) continue;
          const in_ = 1 - sst(-0.02, 0.035, e);
          const row = Math.floor((y - q.y) * 3.1 + 1.6 * rn(s * 0.9, q.k, 1.0)), column = Math.floor((s - q.s) * 1.5 + 1.8 * rn(y * 0.7, q.k + 3, 2.0));
          d -= q.d * in_ * (0.6 + 0.8 * rn(row * 3.17, column * 1.91, q.k + 0.5)) - in_ * 0.1 * rf(s * 2.0, y * 2.5, q.k * 0.7, 2);
          fresh = Math.max(fresh, in_ * (q.k % 3 === 0 ? 1 : 0.35));
        }
        d += 0.22 * rf(s * 0.23, y * 0.31, 5.5, 3) + 0.13 * rf(s * 0.55, y * 0.75, 3.1, 3) + 0.15 * rf(s * 1.9, y * 2.3, 9.2, 2) + 0.07 * (rn(s * 3.9, y * 4.2, 1.7) - 0.5);
        d -= 0.5 * sst(lip - 0.7, lip, y) ** 2;
        const n = j * NU + i;
        D[n] = Math.max(d, -2.0); Y[n] = y;
        attr[n] = [Math.max(c.joint, crack), c.tone, fresh, c.bedY, lip - y];
      }
    }
    const blur = (src, rx, ry) => {
      const tmp = new Float32Array(NU * NY), out = new Float32Array(NU * NY);
      for (let j = 0; j < NY; j++) {
        let acc = 0;
        for (let i = -rx; i <= rx; i++) acc += src[j * NU + Math.max(0, Math.min(NU - 1, i))];
        for (let i = 0; i < NU; i++) {
          tmp[j * NU + i] = acc / (2 * rx + 1);
          acc += src[j * NU + Math.min(NU - 1, i + rx + 1)] - src[j * NU + Math.max(0, i - rx)];
        }
      }
      for (let i = 0; i < NU; i++) {
        let acc = 0;
        for (let j = -ry; j <= ry; j++) acc += tmp[Math.max(0, Math.min(NY - 1, j)) * NU + i];
        for (let j = 0; j < NY; j++) {
          out[j * NU + i] = acc / (2 * ry + 1);
          acc += tmp[Math.min(NY - 1, j + ry + 1) * NU + i] - tmp[Math.max(0, j - ry) * NU + i];
        }
      }
      return out;
    };
    const near = blur(D, 3, 3), wide = blur(D, 10, 9), raw = D.slice();
    const soft = blur(D, 1, 1);
    for (let n = 0; n < NU * NY; n++) D[n] += (soft[n] - D[n]) * 0.6;
    for (let c = 0; c < 3; c++) {
      const sm = blur(Float32Array.from(attr, (a) => a[c]), 1, 1);
      for (let n = 0; n < NU * NY; n++) attr[n][c] = sm[n];
    }
    const base = [];
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NU; i++) {
        const n = j * NU + i, c = col[i], a = attr[n], P = c.P;
        let over = 0;
        for (let k = 1; k <= 9 && j + k < NY; k++) over = Math.max(over, D[n + k * NU] - D[n] - 0.05 * k);
        let ao = 1 + Math.min(0, (raw[n] - near[n]) * 2.4) + Math.min(0, (raw[n] - wide[n]) * 0.8);
        ao = Math.max(0.12, ao) * (1 - 0.55 * Math.min(1, over / 0.45));
        const d = D[n] + c.mean;
        base.push(m.vert([P.x + P.nx * d, Y[n], P.z + P.nz * d], [ao, 0, a[0], a[1]], [a[2], c.s, a[4], a[3]]));
      }
    }
    const cap = [];
    for (let k = 1; k <= NC; k++) {
      for (let i = 0; i < NU; i++) {
        const c = col[i], P = c.P, t = k / NC, in_ = 5.0 * Math.pow(t, 1.45);
        const top = D[(NY - 1) * NU + i] + c.mean, d = top - in_;
        const y = c.lip + 0.17 * Math.sin(Math.PI * Math.min(in_ / 0.8, 1)) - 1.9 * sst(0.9, 5.0, in_)
          + (0.34 * rf(c.s * 1.1, in_ * 1.4, 4.4, 2) + 0.08 * (rn(c.s * 3.1, in_ * 3.1, 8.8) - 0.5)) * sst(0.05, 0.7, in_);
        cap.push(m.vert([P.x + P.nx * d, y, P.z + P.nz * d], [1, sst(0.0, 0.55, in_), 0, 0.5], [0, c.s, -in_, y]));
      }
    }
    const row = (j) => (j < NY ? base.slice(j * NU, j * NU + NU) : cap.slice((j - NY) * NU, (j - NY) * NU + NU));
    let lower = row(0);
    for (let j = 1; j < NY + NC; j++) {
      const upper = row(j);
      for (let i = 0; i < NU - 1; i++) {
        const a = lower[i], b = lower[i + 1], c = upper[i], d = upper[i + 1], n = (j - 1) * NU + i;
        if (j < NY && Math.abs(D[n] - D[n + NU + 1]) < Math.abs(D[n + 1] - D[n + NU])) { m.tri(a, b, d); m.tri(a, d, c); }
        else m.quad(a, b, c, d);
      }
      lower = upper;
    }
    return (s, in_) => {
      const i = Math.max(0, Math.min(NU - 1, Math.round((s - s0) / DS))), c = col[i], P = c.P;
      const d = D[(NY - 1) * NU + i] + c.mean - in_;
      const y = c.lip + 0.17 * Math.sin(Math.PI * Math.min(in_ / 0.8, 1)) - 1.9 * sst(0.9, 5.0, in_) + 0.34 * rf(c.s * 1.1, in_ * 1.4, 4.4, 2) * sst(0.05, 0.7, in_);
      return { p: [P.x + P.nx * d, y, P.z + P.nz * d], nx: P.nx, nz: P.nz };
    };
  };

  const icoCache = new Map();
  const ico = (sub) => {
    if (icoCache.has(sub)) return icoCache.get(sub);
    const t = (1 + Math.sqrt(5)) / 2;
    const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
    let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let s = 0; s < sub; s++) {
      const mids = new Map(), nf = [];
      const mid = (a, b) => {
        const key = a < b ? a * 100000 + b : b * 100000 + a;
        if (!mids.has(key)) { mids.set(key, v.length); v.push(norm([v[a][0] + v[b][0], v[a][1] + v[b][1], v[a][2] + v[b][2]])); }
        return mids.get(key);
      };
      for (const [a, b, c] of f) {
        const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      f = nf;
    }
    const out = { v, f };
    icoCache.set(sub, out);
    return out;
  };

  const buildRock = (m, k) => {
    const R = FX.rng(k.seed), planes = [], cracks = [];
    const tx = (R() - 0.5) * 0.7, tz = (R() - 0.5) * 0.7;
    for (const n0 of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const n = norm([n0[0] + n0[1] * tx + (R() - 0.5) * 0.45, n0[1] - n0[0] * tx - n0[2] * tz + (R() - 0.5) * 0.45, n0[2] + n0[1] * tz + (R() - 0.5) * 0.45]);
      planes.push([n, 0.62 + 0.3 * R()]);
    }
    for (let i = 0; i < 9; i++) planes.push([norm([R() - 0.5, R() - 0.3, R() - 0.5]), 0.7 + 0.3 * R()]);
    const ra = R() * TAU;
    planes.push([norm([Math.cos(ra), 1.1, Math.sin(ra)]), 0.6 + 0.14 * R()], [norm([-Math.cos(ra + 0.4), 1.4, -Math.sin(ra + 0.4)]), 0.66 + 0.16 * R()]);
    for (let i = 0; i < 4; i++) cracks.push([norm([R() - 0.5, (R() - 0.5) * 1.6, R() - 0.5]), (R() - 0.5) * 0.8]);
    for (const [n, h] of k.cuts ?? []) planes.push([norm(n), h]);
    const G = ico(k.sub), cy = Math.cos(k.yaw), sy = Math.sin(k.yaw), ids = [], tone = R();
    for (const u of G.v) {
      let r = 1.18;
      for (const [n, h] of planes) {
        const c = u[0] * n[0] + u[1] * n[1] + u[2] * n[2];
        if (c > 0.05) { const q = h / c, t = Math.max(0, Math.min(1, 0.5 + (r - q) / 0.05)); r = r + (q - r) * t - 0.025 * t * (1 - t); }
      }
      let joint = 0;
      for (const [n, o] of cracks) {
        const e = Math.abs((u[0] * n[0] + u[1] * n[1] + u[2] * n[2]) * r - o + 0.05 * (rn(u[0] * 5, u[1] * 5, u[2] * 5 + o * 9) - 0.5));
        const on = sst(0.35, 0.6, rn(u[0] * 1.7 + o * 7, u[1] * 1.7, u[2] * 1.7));
        joint = Math.max(joint, on * (1 - sst(0.008, 0.055, e)) * (k.seam ?? 1));
      }
      const rough = rf(u[0] * 2.1 + k.seed, u[1] * 2.1, u[2] * 2.1, 3) * 0.24 + rf(u[0] * 6.5, u[1] * 6.5 + k.seed, u[2] * 6.5, 3) * 0.06
        - 0.07 * Math.pow(1 - Math.abs(2 * rn(u[0] * 4.2 + k.seed, u[1] * 4.2, u[2] * 4.2) - 1), 3) + (rn(u[0] * 19, u[1] * 19, u[2] * 19 + k.seed) - 0.5) * 0.018;
      const py = k.y + u[1] * r * k.ry + (k.tilt ?? k.lean + 0.24 * (k.seed % 2 ? 1 : -1)) * u[0] * r * k.rx * 2;
      const band = py * 3.8 + k.seed * 0.37 + 0.9 * rn(u[0] * 2.5, u[2] * 2.5, k.seed), bf = band - Math.floor(band);
      const bed = rn(Math.floor(band) * 1.7, 0.5, k.seed);
      const groove = sst(0.68, 0.86, bf) * (1 - sst(0.9, 1.0, bf)) * (k.groove ?? 1);
      r *= 1 + rough * (k.lumps ?? 1) - 0.1 * joint + 0.08 * (bed - 0.5) - 0.05 * groove;
      joint = Math.max(joint, groove * 0.45);
      const lx = u[0] * r * k.rx, lz = u[2] * r * k.rz, ly = u[1] * r * k.ry;
      const x = k.x + cy * lx + sy * lz, z = k.z - sy * lx + cy * lz, y = k.y + ly + k.lean * lx;
      const ao = Math.max(0.2, (0.5 + 0.5 * sst(-0.65, 0.35, u[1])) * (1 - 0.6 * joint) * (1 + Math.min(0, rough) * 1.6));
      ids.push(m.vert([x, y, z], [ao, 0, joint, 0.25 + 0.5 * tone + 0.25 * bed], [0, x * 0.83 + z * 0.55, 20, y]));
    }
    for (const [a, b, c] of G.f) m.tri(ids[a], ids[b], ids[c]);
  };

  const buildStack = (m, cx, cz, DS) => {
    const K = strata(977, 0, 17), NA = Math.round(16 / (DS * 0.9)), NY = Math.round(8 / (DS * 1.05)), NT = 12;
    const rows = [], crown = [];
    const radius = (a, y) => {
      const c = Math.cos(a), s = Math.sin(a);
      return 2.5 - 1.05 * sst(0.2, 6.2, y) + 0.7 * (1 - sst(-0.5, 1.8, y)) + 0.6 * rf(c * 1.3 + 4, y * 0.3, s * 1.3, 3)
        + 0.38 * Math.max(0, Math.cos(a - 2.4)) * sst(1.5, 3.5, y) * (1 - sst(3.9, 4.4, y)) - 0.55 * Math.max(0, Math.cos(a - 0.7)) ** 6 * sst(2.6, 3.0, y);
    };
    const head = (a) => 5.4 + 1.6 * Math.max(0, Math.cos(a - 2.9)) ** 0.8 + 0.55 * Math.max(0, Math.cos(a - 0.2)) ** 2 + 1.2 * rf(Math.cos(a) * 2.2, 3.3, Math.sin(a) * 2.2, 3);
    const lean = (y) => 0.075 * y;
    for (let j = 0; j <= NY + NT; j++) {
      const row = [];
      for (let i = 0; i < NA; i++) {
        const a = (i / NA) * TAU, s = ((a - 5.06 + TAU) % TAU) / TAU * 15.5, top = head(a);
        const t = Math.min(j / NY, 1), y = -1.1 + (top + 1.1) * t;
        const wob = 1.3 * rf(y * 0.75, 4.4, s * 0.12, 2);
        const w = sst(13.5, 15.5, s), c0 = K.at(s + wob, y), c1 = K.at(s + wob - 15.5, y);
        const d = c0.d + (c1.d - c0.d) * w, joint = (c0.joint + (c1.joint - c0.joint) * w) * (0.2 + 0.8 * sst(0.35, 0.62, rn(y * 0.8, 8.8, s * 0.3)));
        const notch = (0.2 + 0.5 * rn(s * 0.7, 9.1, 2.2)) * Math.exp(-(((y - 0.2) / 0.3) ** 2));
        const fine = 0.32 * rf(s * 0.8, y * 0.8, 6.6, 3) + 0.14 * rf(s * 2.6, y * 2.9, 2.2, 3) + 0.06 * (rn(s * 8, y * 8.5, 7.1) - 0.5);
        let r = radius(a, y) + d * 0.75 - notch + fine - 0.45 * sst(top - 0.8, top, y) ** 2;
        let yy = y, ao = Math.max(0.15, 1 + Math.min(0, d + 0.12) * 1.3 - 0.5 * joint);
        let turf = 0, below = top - y;
        if (j > NY) {
          const q = (j - NY) / NT;
          r *= 1 - q * 0.97;
          yy = top + 0.35 * q + 0.45 * rf(a * 2.1, q * 4, 1.2, 3) * Math.sin(Math.PI * Math.min(q * 1.4, 1));
          turf = sst(0.08, 0.3, q); below = -q; ao = 1;
        }
        const pos = [cx + Math.cos(a) * r + lean(yy), yy, cz + Math.sin(a) * r];
        if (turf > 0.6) crown.push(pos);
        row.push(m.vert(pos, [ao, turf, joint, (c0.tone + (c1.tone - c0.tone) * w)], [0, s * 1.3 + 140, below, c0.bedY]));
      }
      rows.push(row);
    }
    for (let j = 1; j < rows.length; j++) {
      for (let i = 0; i < NA; i++) {
        const k = (i + 1) % NA;
        m.quad(rows[j - 1][k], rows[j - 1][i], rows[j][k], rows[j][i]);
      }
    }
    return crown;
  };

  const tuft = (m, p, nx, nz, R, size) => {
    const n = 3 + Math.floor(R() * 4);
    for (let b = 0; b < n; b++) {
      const a = R() * TAU, h = size * (0.6 + 0.8 * R()), ox = Math.cos(a) * 0.05, oz = Math.sin(a) * 0.05, w = 0.026;
      const bx = p[0] + ox, bz = p[2] + oz, tone = R();
      const tip = [bx + Math.cos(a) * h * 0.45 + nx * h * 0.35, p[1] + h, bz + Math.sin(a) * h * 0.45 + nz * h * 0.35];
      const q = [1, 2, 0, tone], e = [0, p[0], 0, p[1]];
      const i = m.vert([bx - Math.sin(a) * w, p[1] - 0.03, bz + Math.cos(a) * w], [0.45, 2, 0, tone], e);
      const j = m.vert([bx + Math.sin(a) * w, p[1] - 0.03, bz - Math.cos(a) * w], [0.45, 2, 0, tone], e);
      const k = m.vert(tip, q, e);
      m.tri(i, j, k);
    }
  };
  const shrub = (m, p, r, R) => {
    const G = ico(3), ids = [], seed = R() * 50, tone = R(), sy = 0.55 + 0.4 * R();
    for (const u of G.v) {
      const q = 1 + 1.1 * rf(u[0] * 2.4 + seed, u[1] * 2.4, u[2] * 2.4, 3) + 0.55 * rf(u[0] * 7, u[1] * 7 + seed, u[2] * 7, 3) + 0.3 * (rn(u[0] * 17, u[1] * 17, u[2] * 17 + seed) - 0.5);
      const y = p[1] + u[1] * r * q * sy + r * 0.2;
      ids.push(m.vert([p[0] + u[0] * r * q, y, p[2] + u[2] * r * q], [Math.max(0.25, 0.55 + 0.45 * u[1] + (q - 1)), 3, 0, tone], [0, p[0], 0, y]));
    }
    for (const [a, b, c] of G.f) m.tri(ids[a], ids[b], ids[c]);
  };
  FX.defineMaterial('water_cliff', {
    tile: 4.6, relief: 0.05,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float wav = pfbm(uv, ivec2(3, 4), 4, 701u);
  float y = uv.y * 22.0 + wav * 2.2 + pfbm(uv, ivec2(13, 9), 3, 709u) * 0.6;
  float id = mod(floor(y), 22.0), f = fract(y);
  vec4 h = phash(ivec2(int(id), 3), 719u);
  float form = pfbm(uv, 4, 6, 727u), grain = pfbm(uv, 80, 3, 733u), mid = pfbm(uv, 18, 4, 739u);
  float j1 = abs(pfbm(pwarp(uv, 6, 0.03, 743u), ivec2(11, 4), 3, 751u));
  float crack = smoothstep(0.035, 0.0, j1) * smoothstep(0.0, 0.25, pfbm(uv, ivec2(7, 9), 3, 757u));
  float j2 = abs(pfbm(pwarp(uv, 9, 0.02, 761u), ivec2(5, 17), 3, 769u));
  float lam = smoothstep(0.03, 0.0, j2) * smoothstep(-0.05, 0.2, pfbm(uv, 8, 3, 773u));
  float part = smoothstep(0.1, 0.0, f) * smoothstep(-0.1, 0.25, pfbm(uv, ivec2(6, 8), 3, 787u));
  height = 0.55 + form * 0.4 + mid * 0.16 + grain * 0.05 + (h.x - 0.5) * 0.14 - crack * 0.35 - lam * 0.15 - part * 0.18;
  vec3 c = mix(vec3(0.07, 0.072, 0.075), vec3(0.2, 0.19, 0.175), saturate(0.48 + form * 1.2 + mid * 0.5 + (h.y - 0.5) * 0.5));
  c = mix(c, vec3(0.15, 0.125, 0.105), smoothstep(0.08, 0.4, pfbm(uv, ivec2(8, 3), 4, 797u)) * 0.45);
  c *= 0.8 + 0.45 * grain + 0.25 * mid;
  vec4 sp = pcell(uv, 150, 809u, 1.0);
  c *= 0.88 + 0.5 * step(0.8, sp.z) * smoothstep(0.5, 0.15, sp.x);
  float lichen = smoothstep(0.16, 0.34, pfbm(uv, 9, 5, 811u) + 0.45 * pfbm(uv, 37, 3, 821u) - 0.04);
  c = mix(c, vec3(0.27, 0.29, 0.25), lichen * 0.55);
  c *= 1.0 - 0.6 * crack - 0.3 * lam - 0.35 * part;
  albedo = c;
  rough = 0.78 + 0.1 * grain + 0.06 * lichen;
  ao = 1.0 - 0.55 * crack - 0.25 * lam - 0.3 * part;
}`,
  });

  const ROCK_VS = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
uniform mat4 uViewProj;
out vec3 vPos, vNrm; out vec4 vA, vB;
void main(){ vPos = aPos; vNrm = aNrm; vA = aA; vB = aB; gl_Position = uViewProj * vec4(aPos, 1.0); }`;

  const ROCK_FS = `
#include <common>
#include <noise>
#include <worldlight>
in vec3 vPos, vNrm; in vec4 vA, vB;
uniform vec3 uColumnGlow;
uniform float uTime;
out vec4 o;
float fbm3m(vec2 p){ return fbm2(p, 3) + 0.031; }
void main(){
  vec3 ng = normalize(vNrm);
  vec3 v = normalize(uCamPos - vPos);
  vec3 dpdx = dFdx(vPos), dpdy = dFdy(vPos);
  float ao = vA.x, turf = vA.y, joint = vA.z, tone = vA.w, fresh = vB.x, run = vB.y, below = vB.z, bedY = vB.w;
  Surface s;
  float foot = 0.0;
  if (turf < 1.5){
    s = fxTriplanar(MAT_WATER_CLIFF, vPos, ng, 1.0, dpdx, dpdy);
    fxFracture(s, vPos * 6.5, ng, vec4(4.6, 1.7, 0.6, 0.06), 0.35, 1.0 - smoothstep(0.1, 0.45, turf), uWSunDir, dpdx * 6.5, dpdy * 6.5);
    float patchy = saturate(tone + (fbm2(vec2(run * 0.75, bedY * 1.1), 3) - 0.47) * 1.1);
    s.albedo *= mix(0.6, 1.38, patchy) * mix(vec3(1.0), vec3(1.2, 1.0, 0.85), smoothstep(0.54, 0.74, patchy)) * mix(vec3(1.0), vec3(0.74, 0.92, 1.1), smoothstep(0.34, 0.2, patchy));
    s.albedo *= mix(0.66, 1.4, smoothstep(0.34, 0.66, fbm2(vec2(run * 1.15 + 5.0, vPos.y * 0.14), 3) + 0.12 * (fbm2(vec2(run * 3.6, vPos.y * 0.5), 3) - 0.47)));
    float m1 = (fbm(vPos * 0.45 + 7.0, 3) + 0.031), m2 = fbm(vPos * 1.9, 3);
    s.albedo *= 0.55 + 0.95 * m1 + 0.4 * (m2 - 0.45);
    s.albedo = mix(s.albedo, vec3(0.2, 0.17, 0.14) * (0.6 + m2), fresh * 0.55);
    float rust = smoothstep(0.5, 0.73, fbm3m(vec2(run * 0.55, bedY * 0.35))) * smoothstep(0.35, 0.7, fbm2(vec2(run * 2.7, bedY * 0.25 + 4.0), 3) + 0.2 * joint);
    s.albedo *= mix(vec3(1.0), vec3(1.42, 0.98, 0.74), rust * 0.85);
    s.albedo *= 1.0 - 0.68 * joint;
    s.albedo *= 1.0 - 0.4 * smoothstep(0.34, 0.2, tone) * smoothstep(0.3, 0.6, vnoise2(vec2(run * 1.7, bedY * 2.0)));
    float nearR = 1.0 - smoothstep(30.0, 70.0, length(uCamPos - vPos));
    float fr_ = 1.0 - abs(2.0 * vnoise2(vec2(run * 3.7 + 1.9 * vnoise2(vec2(run * 1.1, vPos.y * 2.3)), vPos.y * 0.9 + 0.7 * vnoise2(vec2(vPos.y * 1.3, run * 0.7)))) - 1.0);
    s.albedo *= 1.0 - 0.5 * nearR * smoothstep(0.9, 0.985, fr_) * smoothstep(0.38, 0.62, vnoise2(vec2(run * 0.9 + 3.0, vPos.y * 1.7)));
    s.n = normalize(s.n + (vec3(vnoise(vPos * 5.3), vnoise(vPos * 5.3 + 5.0), vnoise(vPos * 5.3 + 9.0)) - 0.5) * 0.55 * nearR);
    float str = smoothstep(0.58, 0.8, fbm3m(vec2(run * 4.2, vPos.y * 0.22))) * smoothstep(0.42, 0.72, fbm2(vec2(run * 0.6 + 11.0, vPos.y * 0.5), 3)) * smoothstep(1.8, 3.4, vPos.y);
    s.albedo = mix(s.albedo, vec3(0.34, 0.35, 0.32), str * 0.45 * (1.0 - fresh));
    float seep = smoothstep(0.57, 0.72, fbm3m(vec2(run * 1.5 + 23.0, vPos.y * 0.16))) * smoothstep(0.2, 1.2, below) * smoothstep(0.48, 0.6, fbm2(vec2(run * 0.35, 1.0), 3));
    s.albedo *= 1.0 - 0.45 * seep;
    s.rough = mix(s.rough, 0.3, seep * 0.7);
    float green = smoothstep(0.7, 0.92, ng.y + 0.35 * (m2 - 0.47)) * smoothstep(1.5, 2.6, vPos.y) * smoothstep(0.44, 0.58, fbm3m(vPos.xz * 1.3 + 3.0));
    green = max(green, smoothstep(0.9, 0.2, below + 1.6 * (fbm3m(vPos.xz * 1.7 + vPos.y) - 0.47)) * smoothstep(0.05, 0.5, ng.y + 0.3) * step(1.0, vPos.y));
    green = max(green, smoothstep(0.15, 0.6, turf + 0.6 * (fbm2(vPos.xz * 2.3, 3) - 0.47)));
    float soil = smoothstep(0.0, 0.1, turf) * (1.0 - smoothstep(0.2, 0.5, turf));
    s.albedo = mix(s.albedo, vec3(0.055, 0.036, 0.022) * (0.5 + m2), soil);
    s.rough = mix(s.rough, 0.95, soil);
    if (green > 0.0){
      vec3 jit = vec3(vnoise(vPos * 11.0), vnoise(vPos * 11.0 + 5.0), vnoise(vPos * 11.0 + 9.0)) - 0.5;
      vec3 gc = mix(vec3(0.02, 0.048, 0.027), vec3(0.07, 0.085, 0.034), smoothstep(0.35, 0.65, fbm2(vPos.xz * 0.9, 3))) * (0.35 + 1.5 * fbm2(vPos.xz * 6.0 + vPos.y * 2.0, 3));
      s.albedo = mix(s.albedo, gc, green);
      s.rough = mix(s.rough, 0.95, green);
      s.n = normalize(mix(s.n, ng + jit * 1.3, green));
      s.ao = mix(s.ao, 0.8, green);
    }
    float tl = vPos.y + 0.4 * (fbm2(vec2(run * 1.6, vPos.z * 1.6), 3) - 0.47);
    float wet = 1.0 - smoothstep(0.12, 0.42, tl);
    float crust = smoothstep(0.18, 0.0, abs(tl - 0.55) - 0.08) * smoothstep(0.42, 0.68, fbm3m(vPos.xz * 5.0 + vPos.y * 3.0));
    s.albedo = mix(s.albedo, vec3(0.21, 0.22, 0.2) * (0.6 + m2), crust * 0.75);
    float weed = smoothstep(0.38, 0.06, tl) * smoothstep(0.4, 0.62, fbm3m(vec2(run * 2.6 + vPos.z, vPos.y * 6.0)));
    s.albedo = mix(s.albedo * mix(1.0, 0.36, wet), vec3(0.03, 0.028, 0.011), weed * 0.8);
    s.rough = mix(s.rough, 0.13 + 0.2 * weed, wet);
    foot = wet * nearR * (1.0 - smoothstep(-6.5, -5.5, vPos.x));
  } else {
    bool blade = turf < 2.5;
    vec3 c = blade ? mix(vec3(0.03, 0.065, 0.03), vec3(0.11, 0.1, 0.045), tone) : mix(vec3(0.014, 0.034, 0.024), vec3(0.045, 0.065, 0.028), tone);
    c *= 0.45 + 1.15 * fbm(vPos * 9.0, 3);
    vec3 n = normalize(vec3(ng.x, abs(ng.y) + (blade ? 0.9 : 0.2), ng.z));
    s = Surface(c, n, 0.5, 0.9, 1.0, 0.0);
  }
  s.ao *= ao;
  vec3 nx_ = dFdx(s.n), ny_ = dFdy(s.n);
  float var = 1.1 * (dot(nx_, nx_) + dot(ny_, ny_));
  float far_ = smoothstep(12.0, 60.0, length(uCamPos - vPos));
  s.rough = sqrt(min(s.rough * s.rough + min(var, 0.45) + 0.12 * far_, 1.0));
  float sh = fxSunShadow(vPos, ng, 2.0);
  vec3 col = fxWorldLight(s, vPos, v, sh);
  if (foot > 0.0){
    Surface dull = s; dull.rough = 0.8;
    col += (fxSunLight(dull, v, uWSunDir, uWSunColor) - fxSunLight(s, v, uWSunDir, uWSunColor)) * sh * foot;
    col *= mix(1.0, min(1.0, 0.07 / max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1e-5)), foot);
  }
  col *= mix(0.45, 1.0, ao);
  col *= mix(0.4, 1.0, smoothstep(0.0, 0.32, dot(ng, v)));
  if (turf < 1.5) col *= 1.0 - 0.42 * smoothstep(0.08, -0.45, ng.y) * smoothstep(0.3, 1.2, vPos.y);
  if (turf < 1.5) col += s.albedo * vec3(0.022, 0.034, 0.056) * max(dot(s.n, vec3(0.87, 0.47, -0.14)), 0.0) * ao * ao;
  col += s.albedo * vec3(0.068, 0.096, 0.15) * max(dot(s.n, vec3(0.45, 0.62, 0.64)), 0.0) * ao * ao;
  if (turf < 1.5) col += vec3(0.016, 0.027, 0.05) * smoothstep(0.42, 0.85, s.n.y) * smoothstep(0.25, 1.1, vPos.y) * ao * ao
                       * (0.3 + 1.4 * fbm2(vec2(run * 2.3, bedY * 3.0), 3)) * mix(0.35, 1.0, smoothstep(14.0, 30.0, length(uCamPos - vPos)))
                       * (dot(vPos.xz - vec2(27.0, -60.0), vPos.xz - vec2(27.0, -60.0)) < 64.0 ? 0.3 : 1.0);
  col += s.albedo * vec3(0.012, 0.022, 0.036) * saturate(0.7 - ng.y) * ao;
  vec2 sk0 = vPos.xz - vec2(27.0, -60.0);
  if (turf < 1.5 && dot(sk0, sk0) < 64.0) col += vec3(0.032, 0.056, 0.1) * pow(1.0 - saturate(dot(ng, v)), 2.0)
                                              * smoothstep(-0.1, 0.6, dot(ng, vec3(0.92, 0.35, -0.18))) * (0.4 + 0.6 * ao);
  vec3 Lc = vec3(0.0, 2.2, 0.0) - vPos; float dc = dot(Lc, Lc);
  col += s.albedo * uColumnGlow * max(dot(s.n, Lc * inversesqrt(dc)), 0.0) / (1.0 + dc * 0.02) * ao;
  vec2 sk = vPos.xz - vec2(27.0, -60.0);
  float stk = step(dot(sk, sk), 64.0), edge = 0.0, surfW = 0.0;
  if (turf < 1.5 && stk > 0.0){
    float rim = smoothstep(0.42, 0.08, dot(ng, v)) * smoothstep(-0.05, 0.6, dot(ng.xz, vec2(0.37, -0.93)) / max(length(ng.xz), 0.2));
    edge = rim * ao * (0.25 + 1.5 * fbm2(vec2(vPos.x + vPos.z, vPos.y * 2.0) * 2.2, 3));
  }
  float far2 = smoothstep(17.0, 30.0, length(uCamPos - vPos));
  col = mix(col, vec3(0.017, 0.031, 0.055), far2 * (dot(sk, sk) < 64.0 ? 0.15 : 0.5) * smoothstep(1.7, 0.2, vPos.y + 0.7 * (fbm2(vec2(run * 0.45, 0.3), 3) - 0.47)));
  if (turf < 1.5 && vPos.y < 0.5 && dot(sk, sk) < 64.0){
    float w = 0.628318530718 * uTime;
    float n = vnoise2(vPos.xz * 0.9 + 0.8 * vec2(cos(w * 2.0), sin(w * 2.0)));
    float n2 = vnoise2(vPos.xz * 2.4 + 1.4 * vec2(sin(w * 3.0), cos(w * 3.0)));
    float wash = exp(-sq((vPos.y - 0.03 - 0.12 * n * n) / (0.055 + 0.05 * n2))) * smoothstep(0.42, 0.66, n2 * 0.45 + n * 0.55);
    col = mix(col, vec3(0.1, 0.14, 0.21) * (0.7 + 0.7 * n2), wash * 0.85);
    surfW = wash;
  }
  col = fxAtmos(col, uCamPos, vPos);
  col = mix(col, vec3(0.008, 0.015, 0.028), 0.8 * smoothstep(90.0, 130.0, length(vPos.xz - uCamPos.xz)) * step(64.0, dot(sk, sk)) * step(20.0, vPos.x));
  if (stk > 0.0) col = col * mix(0.6, 1.0, surfW) + vec3(0.04, 0.066, 0.12) * edge
                        + vec3(0.018, 0.031, 0.058) * smoothstep(0.35, 0.85, dot(s.n, vec3(0.36, 0.8, -0.48))) * ao * (1.0 - surfW)
                          * (0.4 + 1.2 * fbm2(vec2(vPos.x * 3.0 + vPos.z * 2.0, vPos.y * 5.0), 3));
  o = vec4(col, 1.0);
}`;
  const rockAt = ([x, z, r, y, flat, yaw, o = {}], i) => ({ x, z, r, y, rx: r, ry: r * flat, rz: r * (0.75 + 0.3 * rockHash(i, 7, 3)), yaw, lean: 0.16 * (rockHash(i, 9, 1) - 0.5), seed: 11 + i * 13, ...o });
  const STACK = [27.0, -60.0];
  const SEA_ROCKS = [
    [-8.15, 2.2, 0.92, 0.13, 0.6, 0.6, { tilt: 1.3, groove: 0.2, seam: 0.3, cuts: [[[0.5, 0.85, 0.1], 0.4], [[-0.1, 0.9, -0.4], 0.55]] }],
    [-8.55, 1.4, 0.5, 0.16, 0.55, 4.2], [-9.6, 0.45, 0.75, 0.1, 0.6, 1.3],
    [-9.1, 2.0, 0.7, 0.14, 0.95, 5.3, { tilt: -1.1, groove: 0.25, seam: 0.2, lumps: 0.35, cuts: [[[-0.3, 0.9, 0.3], 0.55], [[0.75, 0.55, 0.3], 0.55]] }],
    [-8.9, 2.7, 0.45, 0.1, 0.65, 3.1],
    [11.2, 2.4, 1.05, 0.14, 0.75, 4.1], [12.25, 1.7, 0.45, 0.0, 0.7, 1.7], [15.5, -27, 1.6, 0.05, 0.62, 0.9], [-17.5, -13, 2.2, -0.15, 0.6, 5.2],
    [-3.6, -68.8, 1.5, 0.55, 1.25, 1.9], [-1.9, -69.9, 0.8, 0.15, 1.1, 3.3], [-4.7, -73.6, 1.15, 0.3, 1.2, 0.4], [-0.6, -71.6, 0.45, 0.05, 1.0, 2.2],
    [24.6, -57.7, 0.85, 0.12, 1.15, 1.9], [29.5, -57.6, 0.95, 0.3, 0.8, 3.9], [23.7, -61.8, 0.75, 0.05, 0.6, 5.5],
    [-3.95, 8.75, 0.7, 0.1, 0.52, 0.8], [-3.95, 8.75, 0.2, 0.0, 0.5, 3.6], [-4.0, 8.75, 0.25, 0.0, 0.5, 5.1],
    [-9.6, -0.3, 0.3, -0.02, 0.6, 1.4], [-10.1, -0.7, 0.22, -0.02, 0.5, 5.6], [-10.3, 1.9, 0.5, 0.0, 0.55, 3.0],
  ].map(rockAt);
  const FAR_SKERRIES = [[49.5, -138, 1.3, 0.25, 0.95, 0.7], [51.6, -139, 0.8, 0.0, 0.8, 2.9], [70, -156, 1.9, 0.1, 0.62, 4.1], [86, -150, 1.2, 0.25, 0.9, 1.6]]
    .map((r, i) => rockAt(r, 300 + i));
  const TALUS = (() => {
    const R = FX.rng(3391), out = [];
    const put = (s, off, r, flat) => {
      const p = CAPE.at(s), d = faceSet(s) + off;
      const i = out.length + SEA_ROCKS.length;
      out.push(rockAt([p.x + p.nx * d, p.z + p.nz * d, r, r * (0.02 + 0.3 * R() * R()), flat, R() * TAU], i));
    };
    for (let i = 0; i < 70; i++) {
      const s = 41 + 60 * R(), r = 0.2 + 0.95 * Math.pow(R(), 2.2);
      put(s, 0.2 + 1.3 * R() * R() + r * 0.45, r, 0.55 + 0.35 * R());
    }
    for (const [g] of GULLIES) {
      for (let i = 0; i < 10; i++) {
        const t = R(), r = 0.15 + 0.6 * (1 - t) * R() + 0.1;
        put(g + (R() - 0.5) * (1.2 + 3 * t), -0.6 + 2.6 * t, r, 0.6 + 0.3 * R());
      }
    }
    return out;
  })();
  const BIG_ROCKS = [...SEA_ROCKS, ...TALUS.filter((k) => k.r > 0.85).slice(0, 8)];
  const SECT = 16;
  const WATERLINE = BIG_ROCKS.map((k) => {
    const pts = [], out = new Array(SECT).fill(0);
    if (k.z < -35) return out.fill(0.78 * k.r);
    const cross = (a, b) => {
      if ((a[1] > 0) === (b[1] > 0)) return;
      const t = a[1] / (a[1] - b[1]), dx = a[0] + (b[0] - a[0]) * t - k.x, dz = a[2] + (b[2] - a[2]) * t - k.z;
      const j = Math.floor((Math.atan2(dz, dx) / TAU + 1) * SECT) % SECT;
      out[j] = Math.max(out[j], Math.hypot(dx, dz));
    };
    buildRock({ vert: (p) => pts.push(p) - 1, tri: (a, b, c) => { cross(pts[a], pts[b]); cross(pts[b], pts[c]); cross(pts[c], pts[a]); } }, { ...k, sub: 2 });
    for (let pass = 0; pass < 3; pass++) out.forEach((v, j) => { if (!v) out[j] = 0.8 * Math.max(out[(j + 1) % SECT], out[(j + SECT - 1) % SECT]); });
    return out;
  });
  const CROWN = (() => {
    const R = FX.rng(907), out = [];
    for (let i = 0; i < 84; i++) {
      const s0 = 34 + 70 * R(), in0 = 3.5 + 5 * R() * R(), n = 2 + Math.floor(12 * R() * R()), tall = 0.45 + 0.8 * R(), grove = R();
      const bare = Math.sin(s0 * 0.31 + 1.3) + 0.6 * Math.sin(s0 * 0.83 + 4.0) < -0.3;
      for (let k = 0; k < n; k++) {
        const off = (R() - 0.5) * 1.7;
        const s = s0 + off, in_ = Math.max(3.4, in0 + (R() - 0.5) * 3.0), P = CAPE.at(s), d = faceSet(s) - in_;
        const roll = R(), sc = R(), yaw = R() * TAU;
        const young = roll >= (grove < 0.45 ? 0.4 : 0.66), kind = young && (k & 1) ? 'juniper' : 'spruce';
        const heart = 1.25 - 0.75 * Math.min(1, Math.abs(off) / 0.85);
        const size = kind === 'juniper' ? 0.16 + 0.22 * sc : young ? 0.03 + 0.07 * sc * sc : (0.045 + 0.19 * sc * sc) * tall * heart;
        if (bare && (k > 1 || roll > 0.4)) continue;
        out.push([P.x + P.nx * d, P.z + P.nz * d, kind, bare ? Math.min(size, 0.05 + 0.02 * sc) : n < 4 && kind !== 'snag' ? Math.min(size, 0.11 + 0.02 * sc) : size, yaw]);
      }
    }
    return out;
  })();
  const capeD = (x, z) => {
    let best = 1e12, side = 1, bs = 0;
    for (let i = 0; i < CAPE_FINE.length - 1; i++) {
      const A = CAPE_FINE[i], B = CAPE_FINE[i + 1], bx = B[0] - A[0], bz = B[1] - A[1], px = x - A[0], pz = z - A[1];
      const h = FX.sat((px * bx + pz * bz) / (bx * bx + bz * bz)), qx = px - bx * h, qz = pz - bz * h, d = qx * qx + qz * qz;
      if (d < best) { best = d; side = bx * pz - bz * px < 0 ? -1 : 1; bs = A[3] + (B[3] - A[3]) * h; }
    }
    return Math.sqrt(best) * side - faceSet(bs);
  };

  const buildRocks = (ctx, world) => {
    const G = ctx.G, gl = G.gl, m = mesher();
    const DS = ctx.pick({ low: 0.17, medium: 0.12, high: 0.092, ultra: 0.075 });
    const cap = buildHeadland(m, DS);
    for (const k of SEA_ROCKS) buildRock(m, { ...k, sub: k.z > -5 && k.r > 0.6 ? 5 : 4 });
    for (const k of TALUS) buildRock(m, { ...k, sub: k.r > 0.75 ? 4 : k.r > 0.4 ? 3 : 2 });
    for (const k of FAR_SKERRIES) buildRock(m, { ...k, sub: 3 });
    for (const l of HARBOR.filter((h) => (h.c[0] > 4 * h.c[1] || h.c[1] > 4 * h.c[0]) && h.p[2] > -90))
      buildRock(m, { ...rockAt([l.p[0], l.p[2], 0.13, l.p[1] * 0.45, 3.4, 0.0], 340), sub: 2 });
    const crown = buildStack(m, STACK[0], STACK[1], DS);
    const R = FX.rng(8123);
    const ground = (q) => [q[0], Math.max(q[1], world.heightAt(q[0], q[2]) - 0.04), q[2]];
    for (let n = 0; n < 3400; n++) {
      const s = 37 + 67 * R(), in_ = 0.05 + 2.8 * R() * R(), c = cap(s, in_), size = (0.07 + 0.13 * R()) * (in_ < 0.6 ? 1.25 : 1);
      tuft(m, ground(c.p), c.nx, c.nz, R, size);
    }
    for (let n = 0; n < 420; n++) {
      const s = 37 + 67 * R(), in_ = 0.25 + 3.6 * R(), c = cap(s, in_), r = 0.09 + 0.3 * R() * R();
      if (rn(s * 0.42, 2.5, 2.5) < 0.47) continue;
      shrub(m, ground(c.p), r, R);
    }
    for (let n = 0; n < 260 && crown.length; n++) tuft(m, crown[Math.floor(R() * crown.length)], 0.3, 0.5, R, 0.05 + 0.07 * R());
    const g = m.finish();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, g.vertices, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 4, 10]].forEach(([loc, size, off]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, CARVE * 4, off * 4);
    });
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const prog = G.program(world.defines + ROCK_FS, { vs: ROCK_VS, name: 'water/rock' });
    const depth = G.program('void main(){}', { vs: ROCK_VS, name: 'water/rock-depth' });
    const count = g.indices.length;
    const draw = () => {
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    };
    return {
      draw(w, f) {
        G.bind(f.scene);
        G.setState({ depthTest: true, depthWrite: true, cull: false });
        G.use(prog, { ...w.uniforms(), ...f.camera.uniforms(f.width, f.height), uColumnGlow: w.columnGlow || [0, 0, 0], uTime: f.time });
        draw();
        G.setState({});
      },
      drawShadow(w) {
        G.use(depth, { uViewProj: w.shadow.vp });
        draw();
      },
      tris: g.tris,
    };
  };
  const TERRAIN_MOD = `
void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){
  vec3 V = normalize(uCamPos - p);
  vec3 dx = dFdx(p), dy = dFdy(p), gn = normalize(cross(dx, dy));
  if (dot(gn, V) < 0.0) gn = -gn;
  float sheer = 1.0 - smoothstep(0.4, 0.7, gn.y);
#ifdef LAYER_CLIFF
  if (sheer > 0.0){
    s = fxBlend(s, fxTriplanar(LAYER_CLIFF, p, gn, uTScale.z, dx, dy), sheer);
    n = normalize(mix(n, gn, sheer));
  }
#endif
  s.n = normalize(s.n + V * max(0.4 - dot(s.n, V), 0.0) * 1.3);
  s.rough = max(s.rough, mix(0.5, 0.92, smoothstep(20.0, 90.0, length(uCamPos - p))));
  s.albedo *= mix(0.55, 1.0, saturate(n.y));
  float bench = smoothstep(0.6, 0.86, n.y);
  float face = 1.0 - bench;
  float y = p.y + 0.07 * p.x + 1.1 * (fbm2(p.xz * 0.19, 3) - 0.47) + 0.3 * (vnoise2(p.xz * 1.1) - 0.5);
  float bed = vnoise2(vec2(y * 1.9, 3.5)), thin = vnoise2(vec2(y * 7.5, 9.5));
  s.albedo *= mix(1.0, 0.7 + 0.7 * bed, face) * mix(1.0, 0.82 + 0.36 * thin, face * 0.8);
  s.albedo *= mix(vec3(1.0), vec3(1.02, 1.0, 0.97), smoothstep(0.5, 0.75, vnoise2(vec2(y * 0.8, 17.0))));
  s.n = normalize(s.n + vec3(0.0, (thin - 0.5) * 1.1 + (bed - 0.5) * 0.5, 0.0) * face);
  float u = dot(p.xz, vec2(0.897, -0.441));
  float seep = smoothstep(0.52, 0.72, fbm2(vec2(u * 0.95, p.y * 0.13), 4));
  s.albedo *= 1.0 - 0.6 * seep * face;
  s.rough = mix(s.rough, 0.6, seep * face * 0.6);
  float moss = bench * smoothstep(1.3, 2.4, p.y) * smoothstep(0.36, 0.56, fbm2(p.xz * 0.55 + 3.0, 4));
  s.albedo = mix(s.albedo, vec3(0.022, 0.05, 0.022) * (0.4 + 1.3 * fbm2(p.xz * 4.0, 3)), moss);
  s.rough = mix(s.rough, 0.92, moss);
  float tl = p.y + 0.7 * (fbm2(p.xz * 1.3, 3) - 0.47);
  float tide = 1.0 - smoothstep(0.55, 1.25, tl);
  s.albedo *= mix(1.0, 0.3, tide);
  s.rough = mix(s.rough, 0.16, tide);
  float crust = smoothstep(0.2, 0.0, abs(tl - 1.3) - 0.12) * smoothstep(0.45, 0.7, fbm2(p.xz * 3.1, 3));
  s.albedo = mix(s.albedo, vec3(0.17, 0.18, 0.17), crust * 0.7);
}`;
  const LDIM = { c: [0, 3.7, 0], half: 9.0, sky: 7.0 };
  const glf = (x) => x.toFixed(5);
  const gv3 = (a) => `vec3(${a.map(glf).join(',')})`;

  const EVENTS = `
const float OM = ${glf(OM)};
vec3 noised(vec2 x){
  vec2 i = floor(x), f = fract(x);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  ivec2 c = ivec2(i);
  float a = hashI3(ivec3(c, 5)).x, b = hashI3(ivec3(c + ivec2(1, 0), 5)).x;
  float cc = hashI3(ivec3(c + ivec2(0, 1), 5)).x, d = hashI3(ivec3(c + ivec2(1, 1), 5)).x;
  float k = a - b - cc + d;
  return vec3(a + (b - a) * u.x + (cc - a) * u.y + k * u.x * u.y, du * (vec2(b - a, cc - a) + k * u.yx));
}
float skirtHeaps(vec2 p, float r, float tau, float t){
  float k = smoothstep(0.18, 0.75, tau) * (1.0 - smoothstep(4.0, 7.4, tau));
  if (k <= 0.0 || r > 5.4) return 0.0;
  float n = noised(p / max(r, 1e-3) * 1.7 + 23.0).x, reach = 1.75 + 2.9 * n * n;
  float w = smoothstep(reach + 0.9, reach - 0.8, r);
  if (w <= 0.0) return 0.0;
  vec2 bt = vec2(cos(OM * t * 3.0), sin(OM * t * 3.0));
  float a = noised(p * 1.3 + bt * 0.8 + 3.0).x, b = noised(p * 2.9 - bt * 1.2 + 31.0).x, c = noised(p * 5.6 + bt.yx * 1.6 + 57.0).x;
  float up = 0.3 * max(a * 0.55 + b * 0.45 - 0.35, 0.0);
  return k * w * (0.11 * (1.0 - exp(-up / 0.11)) + 0.055 * (c - 0.5)) * (1.0 - 0.35 * smoothstep(2.4, 3.4, tau));
}
vec3 events(vec2 p, float tau, float t){
  float r2 = dot(p, p);
  if (tau <= 0.0 || r2 > 49.0) return vec3(0.0);
  float r = sqrt(r2); vec2 dir = p / max(r, 1e-3);
  float wob = 1.0 + 0.17 * sin(dot(p, vec2(2.1, 1.3))) + 0.13 * sin(dot(p, vec2(-1.2, 2.6)) + 1.7) + 0.09 * sin(dot(p, vec2(3.9, -2.2)));
  float q = r * wob;
  vec3 a = vec3(0.0);
  float qw = max(q + 1.1 * (noised(p * 1.15 + 5.0).x - 0.5), 0.0);
  float dome = 0.3 * smoothstep(0.0, 0.035, tau) * (1.0 - smoothstep(0.12, 0.4, tau));
  if (dome > 0.0){
    float g = exp(-q * q / 1.7);
    vec2 pm = p - dir * tau * 2.0;
    vec3 nz = noised(pm * 2.6 + 3.0), nw = noised(pm * 6.1 + 17.0), nf = noised(p * 14.0 + tau * vec2(-11.0, 9.0) + 41.0);
    float k = 0.45 + 0.45 * nz.x + 0.45 * (nw.x - 0.4) + 0.2 * (nf.x - 0.4);
    a.x += dome * g * k;
    a.yz += dir * (-dome * g * 2.0 * q / 1.7) * k + dome * g * (nz.yz * 2.6 * 0.45 + nw.yz * 6.1 * 0.45 + nf.yz * 14.0 * 0.2);
  }
  float cr = -0.1 * smoothstep(0.5, 1.1, tau) * exp(-max(tau - 1.1, 0.0) * 0.6);
  if (cr < 0.0){ float g = exp(-qw * qw / 1.2); a.x += cr * g; a.yz += dir * (-cr * g * 2.0 * qw / 1.2); }
  float mound = smoothstep(0.6, 1.4, tau) * (1.0 - smoothstep(5.2, 7.8, tau));
  float chop = smoothstep(0.12, 0.5, tau) * (1.0 - smoothstep(5.6, 8.4, tau));
  if (mound + chop > 0.001){
    float foot = exp(-q * q / 3.0), wide = exp(-q * q / 13.0);
    vec3 n1 = noised(p * 2.3 + vec2(cos(OM * t * 3.0), sin(OM * t * 3.0)) * 1.25);
    vec3 n2 = noised(p * 5.3 + vec2(sin(OM * t * 5.0), cos(OM * t * 5.0)) * 1.6 + 11.0);
    float fallen = smoothstep(1.7, 2.4, tau);
    float a1 = 0.37 * foot * mound * (1.0 - 0.76 * fallen) + 0.075 * wide * chop;
    float a2 = 0.07 * foot * mound + 0.034 * wide * chop;
    a.x += (n1.x - 0.45) * a1 + (n2.x - 0.5) * a2 + 0.065 * exp(-qw * qw / 3.0) * mound * (1.0 - 0.85 * fallen);
    a.yz += n1.yz * 2.3 * a1 + n2.yz * 5.3 * a2;
  }
  a.x += skirtHeaps(p, r, tau, t);
  return a;
}
`;

  const SPALL_N = 52;
  const SPALL = (() => {
    const rnd = FX.rng(4111);
    const a = [], b = [];
    for (let i = 0; i < SPALL_N; i++) {
      const far = i >= 36;
      const r = far ? 2.4 + 2.2 * rnd() : Math.sqrt(rnd()) * 2.7, th = rnd() * TAU;
      const dir = th + (rnd() - 0.5) * 1.3;
      a.push([Math.cos(th) * r, Math.sin(th) * r, far ? 0.08 + 0.2 * rnd() ** 2 : 0.13 + 0.5 * rnd() ** 2,
        far ? 0.012 + 0.03 * rnd() : 0.015 + 0.1 * (r / 2.7) * rnd() + 0.025 * rnd()]);
      b.push([Math.cos(dir), Math.sin(dir), 1.1 + 1.9 * rnd(), rnd()]);
    }
    const arr = (name, v) => `const vec4 ${name}[${SPALL_N}] = vec4[${SPALL_N}](${v.map((e) => `vec4(${e.map(glf).join(',')})`).join(',')});`;
    return arr('SPALL_A', a) + '\n' + arr('SPALL_B', b);
  })();

  const SEA_PERIOD = 67 * 0.15;
  const LEDGE_AT = [-3.95, 8.75];
  const LEDGE_SEA = {
    256: [
      -0.423, -0.460, -0.390, -0.256, -0.100, 0.052, 0.088, 0.076, 0.106, 0.119,
      0.155, 0.196, 0.185, 0.112, 0.044, 0.034, 0.023, -0.004, -0.056, -0.084,
      -0.086, -0.114, -0.115, -0.040, 0.054, 0.095, 0.104, 0.088, 0.009, -0.048,
      -0.124, -0.162, -0.142, -0.160, -0.185, -0.173, -0.110, -0.035, 0.040, 0.110,
      0.163, 0.248, 0.298, 0.330, 0.293, 0.200, 0.089, -0.048, -0.188, -0.315],
    128: [
      -0.122, -0.152, -0.158, -0.161, -0.196, -0.159, -0.088, 0.020, 0.130, 0.206,
      0.232, 0.225, 0.153, 0.090, 0.034, -0.032, -0.094, -0.159, -0.197, -0.138,
      -0.107, -0.116, -0.113, -0.087, -0.027, 0.037, 0.110, 0.179, 0.154, 0.094,
      0.015, -0.015, -0.027, -0.041, -0.103, -0.135, -0.144, -0.101, -0.043, -0.025,
      0.038, 0.100, 0.133, 0.141, 0.126, 0.099, 0.075, 0.000, -0.039, -0.100],
  };
  const ledgeLee = (t, n) => {
    const T = LEDGE_SEA[n] ?? LEDGE_SEA[256], s = ((((t % DUR) + DUR) % DUR) / DUR) * T.length, i = Math.floor(s) % T.length;
    const h = T[i] + (T[(i + 1) % T.length] - T[i]) * (s - Math.floor(s));
    return -(0.6 * h + 0.1 * (Math.sqrt(h * h + 0.01) - 0.1));
  };
  const LOOP_SPECTRUM = `
#include <common>
uniform sampler2D uH0;
uniform float uTime, uDepth;
uniform vec3 uSizes;
uniform int uN;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
vec2 cmul(vec2 a, vec2 b){ return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  int c = px.x / uN, n = px.x - c * uN, m = px.y, hn = uN / 2;
  vec2 k = vec2(n < hn ? n : n - uN, m < hn ? m : m - uN) * (TAU / uSizes[c]);
  float kl = length(k);
  if (kl < 1e-6 || n == hn || m == hn){ oA = vec4(0.0); oB = vec4(0.0); return; }
  const float W0 = TAU / ${glf(SEA_PERIOD)};
  float w = max(floor(sqrt(9.81 * kl * tanh(min(kl * uDepth, 20.0))) / W0 + 0.5), 1.0) * W0;
  float ph = mod(w * uTime, TAU);
  vec2 e = vec2(cos(ph), -sin(ph));
  vec4 h0 = texelFetch(uH0, px, 0);
  vec2 h = cmul(h0.xy, e) + cmul(vec2(h0.z, -h0.w), vec2(e.x, -e.y));
  vec2 ih = vec2(-h.y, h.x), kn = k / kl;
  oA = vec4(ih * kn.x - h * kn.y, h - ih * (k.x * kn.y));
  oB = vec4(ih * k.x - h * k.y, -h * (k.x * kn.x) - ih * (k.y * kn.y));
}`;

  const DEEP = `
uniform sampler2D uMoonZ, uMoonOp, uSkyZ, uSkyOp;
uniform vec3 uLX, uLY, uLZ, uLC;
uniform float uLHalf, uSHalf, uKMoon, uKSky;
float deepLayers(float u, vec4 o){
  if (u <= 0.0) return 0.0;
  if (u < 0.15) return o.r * (u / 0.15);
  if (u < 0.5) return mix(o.r, o.g, (u - 0.15) / 0.35);
  if (u < 1.3) return mix(o.g, o.b, (u - 0.5) / 0.8);
  return mix(o.b, o.a, saturate((u - 1.3) / 2.5));
}
float deepAt(sampler2D zT, sampler2D oT, vec2 uv, float depth){
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
  ivec2 res = textureSize(zT, 0);
  vec2 st = uv * vec2(res) - 0.5; vec2 i = floor(st), f = st - i;
  float acc = 0.0;
  for (int k = 0; k < 4; k++){
    ivec2 o2 = ivec2(k & 1, k >> 1);
    ivec2 c = clamp(ivec2(i) + o2, ivec2(0), res - 1);
    float op = deepLayers(depth - texelFetch(zT, c, 0).r, texelFetch(oT, c, 0));
    vec2 w = mix(1.0 - f, f, vec2(o2));
    acc += op * w.x * w.y;
  }
  return acc;
}
float moonOpacity(vec3 p){
  vec3 d = p - uLC;
  return deepAt(uMoonZ, uMoonOp, vec2(dot(d, uLX), dot(d, uLY)) / uLHalf * 0.5 + 0.5, dot(d, uLZ));
}
vec2 skyOpacity(vec3 p){
  vec3 d = p - uLC;
  vec2 uv = vec2(d.x, -d.z) / uSHalf * 0.5 + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(0.0);
  return vec2(deepAt(uSkyZ, uSkyOp, uv, -d.y), textureLod(uSkyOp, uv, 0.0).a);
}
`;

  const LAMP = `
float lampOn(vec3 p){
  vec3 x = p - uLampPos; float s = dot(x, uLampAim);
  if (s <= 0.0) return 0.0;
  float rad = 0.25 + s * 0.036, k = max(dot(x, x) - s * s, 0.0) / (rad * rad);
  float on = exp(-k * 1.3) + 0.06 * exp(-k * 0.16);
  if (uColumn > 0.0 && on > 0.003){
    float len = length(x); vec3 d = x / len;
    float A = dot(d.xz, d.xz), B = dot(uLampPos.xz, d.xz), C = dot(uLampPos.xz, uLampPos.xz) - 2.6, h = B * B - A * C;
    if (h > 0.0 && A > 1e-5){ h = sqrt(h); on *= exp(-max(min((-B + h) / A, len) - max((-B - h) / A, 0.0), 0.0) * uColumn * 0.95 * (1.0 - 0.82 * smoothstep(2.0, 3.6, uTau))); }
  }
  return on * 2.6;
}
float lampSeen(vec3 p){
  float k = smoothstep(1.9, 2.3, uTau) * (1.0 - smoothstep(2.9, 3.5, uTau));
  if (k <= 0.0) return 1.0;
  vec2 e = uCamPos.xz, w = p.xz - e;
  float A = dot(w, w), B = dot(e, w), h = B * B - A * (dot(e, e) - 2.6);
  if (h <= 0.0) return 1.0;
  h = sqrt(h);
  return exp(-max(min((-B + h) / A, 1.0) - max((-B - h) / A, 0.0), 0.0) * sqrt(A) * 0.85 * k);
}
`;

  const ROPES = `
vec3 ropes(float u, float y, float tau){
  float h = y + mix(0.9, 3.4, smoothstep(0.1, 0.95, tau)), th = atan(u, max(h, 0.3)), r = length(vec2(u, h));
  float bend = smoothstep(1.85, 2.35, tau);
  if (bend > 0.0) th += (vnoise2(vec2(r * 1.25 - tau * 1.4, th * 1.1 + 7.0)) - 0.5) * 0.26 * bend;
  th += (vnoise2(vec2(r * 0.9 - tau * 2.0, th * 5.0)) - 0.5) * 0.11;
  vec2 p0 = vec2(th * 9.0 + 3.0, r * 0.4 - tau * 1.5), p1 = vec2(th * 21.0, r * 0.75 - tau * 3.0);
  float s0 = vnoise2(p0), s1 = vnoise2(p1), s2 = vnoise2(vec2(th * 45.0 + 11.0, r * 1.6 - tau * 5.6));
  float hair = vnoise2(vec2(th * 118.0, r * 3.1 - tau * 9.0)) * 0.6 + vnoise2(vec2(th * 210.0 + 5.0, r * 6.0 - tau * 14.0)) * 0.4;
  return vec3(smoothstep(0.24, 0.76, s0 * 0.34 + s1 * 0.42 + s2 * 0.24),
              clamp((s0 - vnoise2(p0 + vec2(0.32, 0.0))) * 2.0 + (s1 - vnoise2(p1 + vec2(0.36, 0.0))) * 1.4, -0.6, 0.6), hair);
}
`;
  const CURTAIN = `
float curtain(vec3 p, vec3 eye, float t){
  vec2 f = -normalize(eye.xz), q = p.xz - eye.xz;
  float D = length(eye.xz), z = dot(q, f), k = D / max(z, 1.0);
  float x = dot(q, vec2(-f.y, f.x)) * k, y = eye.y + (p.y - eye.y) * k, w = z - D;
  x += 0.13 * sin(y * 1.05 + x * 0.9 + w * 0.6) + 0.03 * sin(y * 2.7 - x * 3.1 + w * 1.3);
  float a = vnoise2(vec2(x * 1.7 + 3.0 + w * 0.23, y * 0.3 + t * 0.55 + w * 0.19)), b = vnoise2(vec2(x * 5.2 + 8.0 - w * 0.41, y * 0.62 + t * 1.2 + w * 0.3)),
        c = vnoise2(vec2(x * 13.0 + w * 0.7, y * 1.5 + t * 2.9 - w * 0.4));
  return smoothstep(0.33, 0.66, a * 0.42 + b * 0.38 + c * 0.2);
}
`;

  const SEA_DISPLACE = `
${EVENTS}
${SPALL}
uniform float uTau, uOmen, uLoopFade, uSearch, uBlink, uLee;
uniform vec3 uUnder, uLampPos, uLampAim, uBuoyLamp;
uniform sampler2D uFoam, uRefl;
const vec3 LAMPS[6] = vec3[6](${LAMPS.map(gv3).join(',')});
float fxWaterDisplace(vec2 p){
  float r2 = dot(p, p);
  float s0 = 0.0;
  if (uTau > 0.0 && uTau < 2.0 && r2 < 260.0)
    s0 = smoothstep(0.007, 0.03, uTau) * exp(-2.5 * uTau) * smoothstep(13.0, 5.0, sqrt(r2) + 3.0 * (vnoise2(p * 0.4) - 0.5)) * 0.01 * (vnoise2(p * 8.0 + vec2(0.0, uTime * 7.0)) - 0.5);
  vec2 lq = p - vec2(${glf(LEDGE_AT[0])}, ${glf(LEDGE_AT[1])}) + (vec2(vnoise2(p * 0.7), vnoise2(p * 0.7 + 5.0)) - 0.5) * 0.9;
  s0 += uLee * exp(-0.25 * dot(lq, lq));
  if (r2 > 49.0) return s0;
  float h = events(p, uTau, uTime).x * smoothstep(49.0, 30.0, r2) + s0;
  if (uTau > -0.4 && uTau < 0.06 && r2 < 7.0)
    h += 0.05 * smoothstep(-0.4, 0.0, uTau) * (1.0 - smoothstep(0.0, 0.06, uTau)) * exp(-r2 / 1.5);
  if (uTau > 0.25 && uTau < 6.0 && r2 < 12.0){
    float ck = smoothstep(0.25, 0.7, uTau) * (1.0 - smoothstep(4.0, 6.0, uTau)) * smoothstep(12.0, 3.0, r2);
    float a_ = vnoise2(p * 3.1 + vec2(sin(OM * uTime * 4.0), cos(OM * uTime * 4.0)) * 1.3);
    float b_ = vnoise2(p * 5.7 - vec2(cos(OM * uTime * 5.0), sin(OM * uTime * 5.0)) * 1.1 + 3.0);
    h += ck * 0.07 * clamp(a_ + b_ - 1.0, -0.22, 0.15);
  }
  if (uTau > 0.3){
    float fo = textureLod(uFoam, p / ${glf(FOAM_SIZE)} + 0.5, 0.0).r * uLoopFade;
    if (fo > 0.05) h += mix(0.07, 0.095, smoothstep(5.0, 3.0, sqrt(r2))) * smoothstep(0.05, 0.9, fo) * smoothstep(0.15, 0.85, vnoise2(p * 3.0)) * smoothstep(6.0, 4.0, sqrt(r2))
      * (1.0 - 0.75 * smoothstep(2.6, 3.6, uTau) * smoothstep(3.0, 1.2, sqrt(r2)));
  }
  float rf = smoothstep(2.9, 4.0, uTau) * (1.0 - smoothstep(6.6, 8.6, uTau));
  if (rf > 0.0 && r2 < 16.0){
    vec2 q = p - vec2(0.16, 0.035) * (uTau - 3.0);
    h += rf * smoothstep(3.4, 1.4, length(q)) * 0.045 * clamp(vnoise2(q * 2.6 + vec2(sin(OM * uTime * 3.0), cos(OM * uTime * 3.0)) * 0.8) + vnoise2(q * 4.3 + 7.0) - 1.0, -0.2, 0.45);
  }
  return h;
}
`;
  const SEA_REFLECT = `
${HARBOR_GLSL}
vec3 seaLand(vec3 p, vec3 r, float rough, vec3 env){
  if (uWSkyB.z > 0.5) env = max(env - uWAmbSky * 0.08, env * 0.45);
  vec3 r0 = normalize(vec3(r.x, max(r.y - rough * 0.3, 0.002), r.z));
  float s = 0.6;
  int steps = r0.y < 0.4 && (r0.x < 0.25 || p.x < 2.0) && r0.z < 0.4 ? 11 : 0;
  for (int i = 0; i < steps; i++){
    vec3 q = p + r0 * s;
    float bed = seaBed(q.xz);
    if (bed > q.y){
      vec4 c = uViewProj * vec4(q, 1.0);
      float off = max(c.w <= 0.0 ? 1.0 : smoothstep(0.86, 1.04, max(abs(c.x), abs(c.y)) / c.w), 0.85 * smoothstep(0.14, 0.3, rough));
      return mix(env, vec3(0.011, 0.019, 0.034), off * saturate((bed - q.y) / (0.14 * s) + 0.25));
    }
    s *= 1.6;
  }
  vec4 ridge = _ridges(r0);
  return mix(env, min(env, ridge.rgb), ridge.a * (1.0 - smoothstep(0.05, 0.1, r0.y)));
}
float shipBox(vec3 o, vec3 i, vec3 lo, vec3 hi){
  vec3 a = (lo - o) * i, b = (hi - o) * i, mn = min(a, b), mx = max(a, b);
  float t0 = max(max(mn.x, mn.y), mn.z), t1 = min(min(mx.x, mx.y), mx.z);
  return t1 > max(t0, 0.0) ? 1.0 : 0.0;
}
vec3 fxWaterReflect(vec3 p, vec3 r, float rough, vec3 env){
  env = seaLand(p, r, rough, env);
  vec2 sd_ = p.xz - vec2(${glf(SHIP[0])}, ${glf(SHIP[2])});
  if (r.z < 0.0 && sd_.y > -1.0 && sd_.y < 26.0 && abs(sd_.x) < 14.0){
    vec3 o = vec3(${glf(SHIP_C)} * sd_.x - ${glf(SHIP_S)} * sd_.y, p.y, ${glf(SHIP_S)} * sd_.x + ${glf(SHIP_C)} * sd_.y) / ${glf(SHIP_SC)};
    vec3 d = vec3(${glf(SHIP_C)} * r.x - ${glf(SHIP_S)} * r.z, r.y, ${glf(SHIP_S)} * r.x + ${glf(SHIP_C)} * r.z);
    d = sign(d) * max(abs(d), vec3(1e-4));
    vec3 i = 1.0 / d;
    float hit = max(shipBox(o, i, vec3(-5.45, -0.2, -0.55), vec3(5.7, 0.6, 0.55)),
                max(shipBox(o, i, vec3(0.95, 0.6, -0.34), vec3(2.05, 1.45, 0.34)), shipBox(o, i, vec3(-0.9, 0.6, -0.18), vec3(0.42, 1.68, 0.18))));
    env = mix(env, vec3(0.009, 0.015, 0.028), 0.92 * hit);
  }
  {
    vec2 bc = vec2(${glf(BUOY[0])}, ${glf(BUOY[2])}) - p.xz, rd2 = r.xz;
    float a = dot(rd2, rd2), b = dot(bc, rd2), c = dot(bc, bc) - 0.11;
    float h = b * b - a * c;
    if (h > 0.0 && b > 0.0){
      float t = (b - sqrt(h)) / max(a, 1e-5), y = p.y + r.y * t;
      if (t > 0.0 && y < 0.17 && y > -0.05) env = vec3(0.012, 0.006, 0.006);
    }
  }
  vec3 v = normalize(uCamPos - p);
  env = mix(env, min(env, vec3(0.013, 0.022, 0.04)), 0.9 * smoothstep(105.0, 210.0, length(uCamPos - p)) * (1.0 - smoothstep(0.01, 0.034, r.y)));
  if (r.z < 0.0 && r.y < 0.07 && r.x > -0.4 && r.x < 0.85){
    for (int i = 0; i < ${HARBOR.length}; i++){
      vec3 L = normalize(HP[i] - p);
      vec2 d = vec2((r.x - L.x) * 5.0, r.y - L.y);
      float on = HC[i].r > 4.0 * HC[i].g || HC[i].g > 4.0 * HC[i].r ? 0.8 : 1.0;
      env += HC[i] * on * exp(-dot(d, d) * 2400.0) * 0.8 * smoothstep(11.0, 26.0, length(uCamPos - p));
    }
  }
  vec3 n = normalize(r + v);
  float t = length(uCamPos - p);
  vec2 vx = normalize(vec2(uCamPos.z - p.z, p.x - uCamPos.x) + vec2(1e-4, 0.0));
  vec2 rq = vec2(dot(p.xz, vx), dot(p.xz, vec2(-vx.y, vx.x))), rgx = dFdx(rq), rgy = dFdy(rq);
  float rip = textureGrad(uSeaFoamTex, rq / vec2(1.9, 2.3) + vec2(0.0, uTime * 0.11), rgx / vec2(1.9, 2.3), rgy / vec2(1.9, 2.3)).b * 0.55
            + textureGrad(uSeaFoamTex, rq / vec2(0.8, 0.9) + vec2(0.31, -uTime * 0.17), rgx / vec2(0.8, 0.9), rgy / vec2(0.8, 0.9)).b * 0.45;
  float sliced = smoothstep(0.4, 0.62, rip);
  float dash = smoothstep(0.4, 0.6, vnoise2(p.xz * vec2(3.1, 6.5) + vec2(0.0, uTime * 1.5)) * 0.6 + vnoise2(p.xz * vec2(8.0, 18.0) - vec2(0.0, uTime * 2.1)) * 0.4);
  {
    float H = 5.5 * smoothstep(0.15, 1.1, uTau) * (1.0 - 0.62 * smoothstep(3.6, 6.4, uTau));
    float dens = smoothstep(0.1, 0.5, uTau) * (1.0 - 0.55 * smoothstep(3.0, 5.2, uTau)) * (1.0 - smoothstep(5.8, 7.4, uTau));
    float A = dot(r.xz, r.xz), sN = -dot(p.xz, r.xz) / max(A, 1e-4);
    if (dens > 0.0 && H > 0.2 && sN > 0.0 && r.y > 0.0){
      float y = r.y * sN, yk = y / H;
      if (yk < 1.2){
        float row = length(p.xz - uCamPos.xz);
        vec2 across = normalize(vec2(uCamPos.z - p.z, p.x - uCamPos.x) + vec2(1e-4, 0.0));
        float shift = (vnoise2(vec2(row * 2.3 - uTime * 0.7, 3.7)) - 0.5) * 2.0 + (vnoise2(vec2(row * 6.5 + uTime * 1.1, p.x * 0.6)) - 0.5) * 1.0;
        float d = length(p.xz + r.xz * sN + across * shift) + (vnoise2(vec2(y * 1.9 - uTime * 1.3, p.x * 0.9 + p.z * 0.35)) - 0.5) * (0.7 + 0.8 * yk)
          + (vnoise2(vec2(p.x * 2.1 + uTime * 0.4, p.z * 0.8 - uTime * 0.9)) - 0.5) * 1.1;
        float R = mix(2.15, 0.85, saturate(yk * 1.4)) * (0.55 + 0.8 * vnoise2(vec2(row * 4.1, uTime * 0.6)));
        float gap = smoothstep(0.24, 0.62, vnoise2(vec2(row * 1.7 - uTime * 0.5, (p.x + p.z * 0.3) * 1.2)));
        float cover = smoothstep(R * 1.5, R * 0.15, d) * smoothstep(1.15, 0.25, yk) * smoothstep(0.0, 1.2, sN)
          * mix(1.0, gap, smoothstep(0.08, 0.45, yk));
        vec3 body = vec3(0.34, 0.47, 0.76) * (0.6 + 0.8 * vnoise2(vec2(y * 3.1 - uTime * 2.2, d * 2.0 + p.x)));
        cover *= 0.45 + 0.9 * smoothstep(0.35, 0.65, vnoise2(p.xz * vec2(2.2, 4.0) + vec2(uTime * 0.5, -uTime * 0.8)));
        env = mix(env, body * (0.75 + 0.55 * sliced), saturate(cover * dens * (0.03 + 0.7 * dash) * (0.3 + 0.85 * sliced)));
      }
    }
  }
  vec2 suv = gl_FragCoord.xy / uViewport;
  vec2 off = vec2(n.x * 0.15, n.z * 0.35) / (1.0 + t * 0.04);
  off.x += (vnoise2(p.xz * vec2(0.8, 4.5) + vec2(0.0, uTime * 0.9)) - 0.5) * 0.075 + (vnoise2(p.xz * vec2(2.4, 12.0) - vec2(0.0, uTime * 1.3)) - 0.5) * 0.032;
  vec4 ac = textureLod(uRefl, suv + off, 0.0) * 0.28
          + (textureLod(uRefl, suv + off + vec2(0.0, 0.024), 0.0) + textureLod(uRefl, suv + off - vec2(0.0, 0.024), 0.0)) * 0.16
          + (textureLod(uRefl, suv + off + vec2(0.0, 0.055), 0.0) + textureLod(uRefl, suv + off - vec2(0.0, 0.055), 0.0)) * 0.08
          + (textureLod(uRefl, suv + off + vec2(0.017, 0.0), 0.0) + textureLod(uRefl, suv + off - vec2(0.017, 0.0), 0.0)) * 0.12;
  if (ac.a > 1e-4){
    float len = length(p.xz), near = exp(-max(len - 3.5, 0.0) * 0.09);
    float apart = smoothstep(1.8, 5.5, len);
    float holes = smoothstep(0.3, 0.68, vnoise2(vec2(dot(p.xz, normalize(vec2(uCamPos.z, -uCamPos.x) + vec2(1e-4, 0.0))) * 1.3, length(p.xz - uCamPos.xz) * 2.4 - uTime * 0.6)));
    env = mix(env, ac.rgb / ac.a, min((1.0 - exp(-ac.a * 0.9)) * near * (mix(0.28, 0.06, apart) + 0.8 * dash) * mix(1.0, holes, apart) * mix(1.0, 0.22 + 0.95 * sliced, 0.5 + 0.5 * apart), 0.88));
  }
  if (r.z < 0.0 && p.x < 6.0){
    for (int i = 0; i < 6; i++){
      vec3 L = normalize(LAMPS[i] - p);
      vec2 d = vec2((r.x - L.x) * 2.6, r.y - L.y);
      vec3 c = i == 4 ? vec3(1.0, 0.08, 0.05) : vec3(1.0, 0.62, 0.26);
      env += c * exp(-dot(d, d) * 1600.0) * step(0.0, -L.z) * 2.6 * mix(0.22, 1.0, smoothstep(8.0, 17.0, t));
    }
  }
  if (uBlink > 0.01){
    vec3 L = uBuoyLamp - p; float dl = length(L); L /= dl;
    env += vec3(1.2, 0.065, 0.032) * uBlink * pow(max(dot(r, L), 0.0), 300.0) * 3.5 / (0.6 + dl);
  }
  return env;
}
`;
  const SEA_MOD = `
${COAST}
vec4 bubbles(vec2 p){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  float best = 8.0; vec2 bv = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec3 h = hashI3(ivec3(i + ivec2(x, y), 29));
    vec2 d = f - (vec2(x, y) + 0.04 + 0.92 * h.xy);
    float r = length(d) * (0.75 + 0.6 * h.z);
    if (r < best){ best = r; bv = d; }
  }
  return vec4(best, 0.0, bv);
}
float frothLace(vec2 p, float age, float px){
  vec2 dr = vec2(cos(OM * uTime), sin(OM * uTime));
  vec2 w = p + (vec2(vnoise2(p * 1.7 + 3.0), vnoise2(p * 1.7 + 9.0)) - 0.5) * 0.4
             + (vec2(vnoise2(p * 5.0 + dr), vnoise2(p * 5.0 + 7.0 - dr)) - 0.5) * 0.08
             + (vec2(vnoise2(p * 13.0 + 2.0), vnoise2(p * 13.0 + 8.0)) - 0.5) * 0.07;
  float a = bubbles(w * 4.3).x, b = bubbles(w * 9.5 + 4.7).x;
  float shut = (vnoise2(p * 1.3 + 21.0) - 0.5) * 0.3;
  float wide = smoothstep(0.27 + 0.11 * age, 0.45 + 0.11 * age, a - shut), fine = smoothstep(0.26 + 0.1 * age, 0.46 + 0.1 * age, b);
  return mix(saturate(wide * (0.55 + 0.6 * fine) + 0.3 * fine), 0.5 - 0.1 * age, smoothstep(0.09, 0.2, px));
}
float frothHoles(float lc, float age){ return mix(1.0, clamp((0.25 + 2.0 * lc) / (1.5 - 0.5 * age), 0.0, 1.8), age); }
vec2 frothGrain(vec2 q, vec2 gx, vec2 gy){
  const mat2 A = mat2(0.7986, 0.6018, -0.6018, 0.7986), B = mat2(0.309, 0.951, -0.951, 0.309);
  float a = textureGrad(uSeaFoamTex, q / 3.1, gx / 3.1, gy / 3.1).r;
  vec4 b = textureGrad(uSeaFoamTex, A * q / 1.13 + 0.3, A * gx / 1.13, A * gy / 1.13);
  vec4 c = textureGrad(uSeaFoamTex, B * q / 0.39 + 0.7, B * gx / 0.39, B * gy / 0.39);
  return vec2(a * 0.4 + b.r * 0.38 + c.r * 0.22, c.r * 0.65 + c.g * 0.4 + b.g * 0.2);
}
const vec4 ROCKS[${BIG_ROCKS.length + 1}] = vec4[${BIG_ROCKS.length + 1}](${[...BIG_ROCKS, { x: STACK[0], z: STACK[1], r: 4.7 }].map((k, i) => `vec4(${[k.x, k.z, k.r, i].map(glf).join(',')})`).join(',')});
const vec4 RIM[${BIG_ROCKS.length * 4}] = vec4[${BIG_ROCKS.length * 4}](${WATERLINE.flatMap((w) => [0, 4, 8, 12].map((s) => `vec4(${w.slice(s, s + 4).map(glf).join(',')})`)).join(',')});
void surf(vec3 p, inout float foam, inout float aeration, inout vec3 emission){
  float cov = 0.0, cape = 0.0;
  vec2 loop_ = vec2(cos(OM * uTime), sin(OM * uTime));
  float px = max(length(fwidth(p.xz)), 1e-4);
  float tear = fbm2(p.xz * 1.6 + loop_ * 0.9, 4) - 0.47;
  if (p.x < 30.0 && p.z < -18.0){
    float d = min(capeSD(p.xz).x, farCapeSD(p.xz));
    if (d < 6.0){
      float ph = OM * uTime * 3.0 + vnoise2(p.xz * 0.19) * 12.0;
      float surge = sq(0.5 + 0.5 * sin(ph));
      float reach = 0.55 + 1.9 * surge * vnoise2(p.xz * 0.31 + 5.0);
      float x = d + tear * 3.2;
      cov = smoothstep(reach, reach - 1.4, x) * (0.5 + 0.5 * smoothstep(0.3, 0.7, vnoise2(p.xz * 0.5)));
      float run = fract(uTime * 0.3 + vnoise2(p.xz * 0.11) * 2.0);
      float xr = d + tear * 4.0 - (4.0 - 3.4 * run);
      cov = max(cov, exp(-xr * xr * 4.0) * sin(PI * run) * smoothstep(0.45, 0.68, vnoise2(p.xz * 0.7 + 9.0)) * 0.6);
      cape = cov;
    }
  }
  for (int i = 0; i < ${BIG_ROCKS.length + 1}; i++){
    vec4 k = ROCKS[i];
    vec2 dd = p.xz - k.xy;
    float R = k.z * 1.7 + 0.5;
    if (dot(dd, dd) > R * R) continue;
    float l = length(dd);
    float x = l / k.z - 0.82 + tear * 1.25 + (vnoise2(p.xz * 3.1 + k.w) - 0.5) * 0.6;
    float surge = 0.5 + 0.5 * sin(OM * uTime * 3.0 + k.w * 2.4 + dd.x);
    float since = uTau - length(k.xy) / 1.45;
    if (since > 0.0) surge += 1.5 * smoothstep(0.0, 0.6, since) * exp(-since * 0.7) * (1.0 - smoothstep(7.6, 9.0, uTau));
    float side = smoothstep(-0.7, 0.7, dot(dd / max(l, 1e-3), vec2(0.45, 0.89)) + tear * 2.0);
    float gaps = smoothstep(0.4, 0.66, vnoise2(p.xz * 1.9 + k.w * 3.7 + loop_));
    float fan = smoothstep(0.5, 0.78, vnoise2(p.xz * 0.95 + k.w * 1.7 + loop_ * 0.6));
    cov = max(cov, smoothstep(0.16 + 0.45 * surge, -0.3, x - fan * (0.3 + 0.35 * surge)) * side * (0.04 + 0.96 * gaps) * (0.7 + 0.3 * fan) * (0.65 + 0.35 * step(x, 0.25)));
    if (i < ${BIG_ROCKS.length}){
      float th = fract(atan(dd.y, dd.x) / TAU) * 16.0 + 15.5;
      int j0 = int(th) % 16, j1 = (j0 + 1) % 16;
      float rw = mix(RIM[i * 4 + j0 / 4][j0 % 4], RIM[i * 4 + j1 / 4][j1 % 4], fract(th));
      float hx = (l - rw + 0.015 - tear * 0.14) / (0.045 + 0.09 * vnoise2(p.xz * 2.1 + k.w * 1.3 + loop_));
      cov = max(cov, exp(-hx * hx) * smoothstep(0.3, 0.6, vnoise2(p.xz * 3.6 + k.w * 2.0 + loop_ * 1.5)) * (0.6 + 0.35 * min(surge, 1.5)) * step(0.05, rw));
    }
  }
  if (cov <= 0.002) return;
  vec2 q = p.xz + (vec2(vnoise2(p.xz * 2.3), vnoise2(p.xz * 2.3 + 7.0)) - 0.5) * 0.35 + loop_ * 0.18;
  float a = 1.0 - abs(2.0 * fbm2(q * 4.6, 4) - 1.0);
  float lace = smoothstep(0.66, 0.97, a) + 0.4 * smoothstep(0.62, 0.85, fbm2(q * 12.0 + 3.0, 2));
  lace = mix(0.42, saturate(lace), saturate(1.5 - px * 7.0));
  float body = saturate(cov * (0.25 + lace) * 1.25 - 0.18);
  body *= 1.0 - 0.45 * smoothstep(0.08, 0.22, px) * (1.0 - step(0.01, cape));
  body *= mix(1.0, smoothstep(0.28, 0.72, vnoise2(p.xz * 6.5 - loop_ * 2.5)) * 1.35, 0.8 * saturate(1.5 - px * 7.0));
  foam = max(foam, body * 0.82);
  emission += vec3(0.064, 0.087, 0.128) * body * (0.4 + 0.9 * lace) * (1.0 + 0.6 * cape);
  aeration = max(aeration, cov * 0.25);
}
float columnShadow(vec3 p){
  float h = 5.2 * smoothstep(0.35, 1.6, uTau) * (1.0 - smoothstep(4.2, 6.8, uTau));
  if (h <= 0.05 || uTau <= 0.0) return 0.0;
  vec2 L = uWSunDir.xz;
  float t = -dot(p.xz, L) / max(dot(L, L), 1e-3);
  if (t <= 0.0) return 0.0;
  float d = length(p.xz + L * t) + (vnoise2(p.xz * 1.7 + vec2(uTime * 0.6, 0.0)) - 0.5) * 1.1;
  return smoothstep(1.8, 0.7, d) * smoothstep(h * 1.15, h * 0.6, t * uWSunDir.y) * smoothstep(0.0, 1.4, t);
}
void fxWaterMod(vec3 p, inout float foam, inout float aeration, inout vec3 emission){
  surf(p, foam, aeration, emission);
  float moonlit = 1.0 - 0.62 * columnShadow(p);
  {
    vec2 q = p.xz - vec2(${glf(BUOY[0])}, ${glf(BUOY[2])});
    float l = length(q);
    if (l < 0.75){
      float ang = smoothstep(0.55, 0.95, dot(q / max(l, 1e-3), vec2(-0.35, -0.94)) + (vnoise2(p.xz * 7.0 + vec2(cos(OM * uTime * 2.0), sin(OM * uTime * 2.0)) * 1.4) - 0.5) * 0.7);
      float band = exp(-sq((l - 0.44 - 0.08 * vnoise2(p.xz * 5.0 - vec2(sin(OM * uTime * 2.0), cos(OM * uTime * 2.0)) * 0.8)) / 0.055));
      float lace = smoothstep(0.45, 0.75, fbm2(p.xz * 11.0 + vec2(cos(OM * uTime * 3.0), sin(OM * uTime * 3.0)), 3));
      float hit = uTau > 1.5 ? exp(-(uTau - 1.5) * 0.6) * smoothstep(1.5, 1.9, uTau) * (1.0 - smoothstep(7.5, 8.8, uTau)) : 0.0;
      float ang2 = smoothstep(0.5, 0.95, dot(q / max(l, 1e-3), vec2(-0.45, 0.89)) + (vnoise2(p.xz * 9.0 - vec2(sin(OM * uTime * 3.0), cos(OM * uTime * 3.0)) * 1.3) - 0.5) * 0.9);
      float band2 = exp(-sq((l - 0.47 - 0.14 * (vnoise2(p.xz * 6.0 + vec2(cos(OM * uTime * 4.0), sin(OM * uTime * 4.0))) - 0.5)) / 0.11));
      float f = max(ang * max(band, hit * 0.8 * smoothstep(0.75, 0.5, l)) * lace,
                    ang2 * band2 * smoothstep(0.3, 0.62, fbm2(p.xz * 8.0 - vec2(cos(OM * uTime * 3.0), sin(OM * uTime * 3.0)), 3)));
      foam = max(foam, f * (0.68 + 0.3 * hit));
      emission += vec3(0.085, 0.11, 0.155) * f * (1.0 + 1.0 * hit);
    }
  }
  float r = length(p.xz);
  vec3 em0 = emission; float fo0 = foam;
  vec2 gx = dFdx(p.xz), gy = dFdy(p.xz);
  float tpF = uTau < 1.5 ? uTau + 10.0 : uTau, agedSlick = smoothstep(5.2, 7.4, tpF), aged = smoothstep(5.2, 7.4, uTau);
  float pxF = max(length(fwidth(p.xz)), 1e-4);
  float lc = agedSlick > 0.0 && r < 11.0 ? frothLace(p.xz - vec2(0.16, 0.035) * (tpF - 5.0), agedSlick, pxF) : 0.5;
  float holed = frothHoles(lc, aged), milky = mix(1.0, 0.8 + 0.5 * lc, aged);
  float fo = 0.0;
  vec2 fw = (vec2(fbm2(p.xz * 0.85, 3), fbm2(p.xz * 0.85 + 9.0, 3)) - 0.47) * 2.6 + (vec2(vnoise2(p.xz * 3.1), vnoise2(p.xz * 3.1 + 4.0)) - 0.5) * 0.35;
  vec2 fuv = (p.xz + fw * smoothstep(0.4, 1.8, r)) / ${glf(FOAM_SIZE)} + 0.5;
  if (all(greaterThan(fuv, vec2(0.0))) && all(lessThan(fuv, vec2(1.0)))) fo = textureLod(uFoam, fuv, 0.0).r * uLoopFade;
  fo *= smoothstep(11.0, 8.0, r);
  if (uTau > 1.8 && uTau < 3.5) fo *= 1.0 - smoothstep(1.05, 0.5, length((p.xz - vec2(-3.25, 2.55)) * vec2(1.0, 0.85))) * smoothstep(1.8, 2.0, uTau) * (1.0 - smoothstep(2.9, 3.5, uTau));
  if (fo > 0.002){
    float px = max(length(fwidth(p.xz)), 1e-4);
    vec2 dr = vec2(cos(OM * uTime), sin(OM * uTime));
    vec2 mc = textureLod(uFoam, clamp(fuv, 0.0, 1.0), 0.0).gb;
    vec2 q = mix(p.xz, mc, 0.24 - 0.12 * aged) + (vec2(vnoise2(p.xz * 1.9 + dr * 0.7), vnoise2(p.xz * 1.9 + 7.0 - dr.yx * 0.7)) - 0.5) * 0.16;
    float big = fbm2(q * 1.25, 4), mid = fbm2(q * 4.3 + 3.0, 3);
    float near1 = saturate(3.2 - px * 330.0), near2 = saturate(3.2 - px * 420.0);
    float ridge = smoothstep(0.4, 0.66, fbm2(q * 2.6 + 17.0, 3)) + 0.45 * smoothstep(0.52, 0.72, fbm2(q * 5.5 + 5.0, 2));
    vec2 wob = vec2(vnoise2(q * 8.0), vnoise2(q * 8.0 + 5.0)) - 0.5;
    vec2 wq2 = q + (vec2(vnoise2(q * 3.3 + 2.0), vnoise2(q * 3.3 + 11.0)) - 0.5) * 0.07;
    float c1 = near1 > 0.0 ? bubbles(wq2 * 6.0 + wob * 0.3).x : 0.45;
    float c2 = near2 > 0.0 ? bubbles(wq2 * 15.0 + 4.3 + wob * 0.35).x : 0.45;
    float lace1 = mix(0.3 + 0.62 * saturate(ridge), smoothstep(0.16, 0.5, c1 + (mid - 0.47) * 0.35), near1);
    float lace2 = mix(0.25 + 0.7 * smoothstep(0.35, 0.68, fbm2(q * 6.5 + 23.0, 3)), smoothstep(0.16, 0.48, c2), near2);
    float dens = fo * 1.05 + (big - 0.47) * 2.9 + (mid - 0.47) * 1.6 - 0.36;
    vec2 ad = p.xz / max(r, 1e-3);
    float lobe = vnoise(vec3(ad * 3.4, 4.2 + r * 0.35)) * 0.65 + vnoise(vec3(ad * 8.0, 1.3 + r * 0.6)) * 0.35;
    dens -= smoothstep(0.7, 2.6, r) * smoothstep(0.62, 0.3, lobe) * 1.5;
    dens += 0.62 * exp(-dot(p.xz - vec2(0.2, 0.0), p.xz - vec2(0.2, 0.0)) / 2.6) * smoothstep(0.08, 0.3, fo);
    float raft = smoothstep(-0.2, 0.1, dens), heavy = smoothstep(0.02, 0.8, dens);
    float net = saturate(lace1 * 0.62 + lace2 * 0.5);
    float cov = raft * mix(smoothstep(0.3, 0.85, net), saturate(0.22 + 0.42 * lace1 + 0.46 * lace2), heavy) * smoothstep(0.0, mix(0.14, 0.6, smoothstep(3.0, 4.6, r)), fo) * holed;
    float lump = saturate(0.08 + 0.3 * lace1 + 0.22 * lace2 + 0.34 * mix(0.5, saturate(1.2 - c2 * 1.4), near2) + (mid - 0.47) * 2.2 + (big - 0.47) * 0.7 + 0.16 * heavy);
    float slope = fbm2(q * 4.3 + 3.0, 3) - fbm2((q + normalize(uWSunDir.xz) * 0.055) * 4.3 + 3.0, 3);
    lump = saturate(lump * (1.0 - clamp(slope * 7.0, -0.6, 0.75)));
    foam = max(foam, cov * 0.55);
    emission += vec3(0.13, 0.17, 0.245) * cov * (0.06 + 1.45 * lump * lump) * moonlit;
    aeration = max(aeration, saturate(fo * 1.7) * (0.12 + 0.73 * smoothstep(0.36, 0.64, fbm2(p.xz * 1.1 + 5.0, 3) + 0.35 * (mid - 0.47))) * milky);
  }
  float bk = smoothstep(0.2, 0.6, uTau) * (1.0 - smoothstep(4.4, 7.0, uTau));
  float bR = mix(mix(2.55, 3.05, smoothstep(0.3, 0.95, uTau)), 3.15, smoothstep(1.9, 3.6, uTau));
  if (bk > 0.0 && r < 4.5){
    vec2 bq = p.xz * 2.6 + vec2(cos(OM * uTime * 3.0), sin(OM * uTime * 3.0)) * 0.9;
    float nb = fbm2(bq, 4), fn_ = vnoise2(p.xz * 10.0 + vec2(uTime * 1.1, -uTime * 0.9));
    float boil = bk * smoothstep(bR, bR * 0.58, r + (nb - 0.47) * 2.6);
    float grit = smoothstep(0.2, 0.75, nb + (fn_ - 0.5) * 0.6);
    float near_ = saturate(3.0 - max(length(fwidth(p.xz)), 1e-4) * 150.0);
    float hb = near_ > 0.0 ? bubbles(p.xz * 6.5 + vec2(fn_, nb) * 1.2 + vec2(sin(OM * uTime * 4.0), cos(OM * uTime * 4.0)) * 0.5).x : 0.4;
    float heaps = mix(0.5, saturate(1.15 - hb * 1.7), near_);
    vec2 hq = p.xz * vec2(2.4, 3.4) + (vec2(cos(OM * uTime * 4.0), sin(OM * uTime * 4.0)) * 0.7);
    float hump = fbm2(hq, 3), lit = saturate(0.45 + (hump - fbm2(hq + normalize(uWSunDir.xz) * vec2(0.2, 0.28), 3)) * 3.6);
    float open_ = smoothstep(0.3, 0.52, hump + 0.22 * (boil - 0.7));
    foam = max(foam, boil * (0.35 + 0.35 * grit + 0.35 * heaps) * (0.55 + 0.45 * open_));
    emission += vec3(0.17, 0.222, 0.315) * boil * open_ * (0.08 + 0.6 * grit * grit + 0.5 * heaps * heaps + 1.5 * lit * lit) * mix(moonlit, 1.0, 0.55);
    aeration = max(aeration, boil * 0.7);
  }
  float hp = skirtHeaps(p.xz, r, uTau, uTime);
  if (abs(hp) > 5e-4){
    float n6 = fbm2(p.xz * 5.2 + vec2(uTime * 0.5, -uTime * 0.7), 3), g_ = vnoise2(p.xz * 15.0 - vec2(uTime * 1.3, uTime));
    float crest = smoothstep(0.004, 0.05, hp + 0.13 * (n6 - 0.47)) * smoothstep(0.3, 0.62, n6 * 0.6 + g_ * 0.4);
    foam = max(foam, crest * (0.45 + 0.45 * g_));
    emission += vec3(0.2, 0.262, 0.37) * crest * (0.08 + 0.7 * g_ * g_ + 0.9 * sq(saturate(n6 * 1.5 - 0.3))) * mix(moonlit, 1.0, 0.5);
    aeration = max(aeration, crest * 0.6);
  }
  float rk = smoothstep(2.4, 3.3, uTau) * (1.0 - smoothstep(6.6, 9.0, uTau));
  if (rk > 0.0 && r < 8.0){
    vec2 ad = p.xz / max(r, 1e-3);
    float reach = 5.0 + 2.6 * sq(vnoise(vec3(ad * 2.5, 5.0))) + 1.1 * (vnoise2(p.xz * 2.3) - 0.5);
    float churn = fbm2(p.xz * 3.6 + vec2(uTime * 1.3, -uTime * 0.9), 4), fleck = vnoise2(p.xz * 11.0 + vec2(-uTime * 2.6, uTime * 2.1));
    float old_ = smoothstep(4.6, 8.4, uTau);
    float core = 1.0 - smoothstep(0.35, 0.95, r / reach);
    float th = 0.5 - 0.11 * core + 0.09 * old_;
    float spl = rk * smoothstep(reach, reach * 0.6, r) * smoothstep(th - 0.06, th + 0.09, churn + 0.34 * (fleck - 0.5)) * holed;
    if (spl > 0.002){
      foam = max(foam, spl * (0.48 + 0.45 * fleck));
      emission += vec3(0.25, 0.325, 0.46) * spl * (0.3 + 1.0 * fleck * fleck) * mix(moonlit, 1.0, 0.55) * (1.0 - 0.45 * old_);
      aeration = max(aeration, spl * 0.8);
    }
  }
  float rf = smoothstep(2.9, 4.0, uTau) * (1.0 - smoothstep(7.0, 9.2, uTau));
  if (rf > 0.0 && r < 7.0){
    vec2 q = p.xz - vec2(0.16, 0.035) * (uTau - 3.0);
    vec2 w = q + (vec2(fbm2(q * 1.1 + 7.0, 3), fbm2(q * 1.1 + 17.0, 3)) - 0.5) * 1.3;
    float body = smoothstep(3.9, 1.6, length(q * vec2(0.9, 1.05)) + 3.0 * (fbm2(q * 0.75 + 3.0, 3) - 0.5));
    if (body > 0.0){
      float old = smoothstep(4.2, 8.5, uTau);
      float holes = fbm2(w * 2.1 + vec2(cos(OM * uTime), sin(OM * uTime)) * 0.5, 4);
      float cover = body * smoothstep(0.4 + 0.12 * old - 0.2 * body, 0.54 + 0.12 * old - 0.2 * body, holes) * holed;
      float near_ = saturate(3.0 - max(length(fwidth(p.xz)), 1e-4) * 150.0);
      float hb = near_ > 0.0 ? bubbles(w * 7.5 + vec2(vnoise2(w * 9.0), vnoise2(w * 9.0 + 5.0)) * 0.6).x : 0.4;
      float heaps = mix(0.5, saturate(1.15 - hb * 1.7), near_);
      float speck = smoothstep(0.35, 0.7, vnoise2(w * 11.0 + vec2(sin(OM * uTime * 2.0), cos(OM * uTime * 2.0))));
      float hump = fbm2(w * 3.3 + 4.0, 3), lit = saturate(0.45 + (hump - fbm2((w + normalize(uWSunDir.xz) * 0.09) * 3.3 + 4.0, 3)) * 4.0);
      foam = max(foam, cover * (0.5 + 0.3 * heaps + 0.2 * lit) * rf);
      emission += vec3(0.23, 0.3, 0.42) * cover * rf * (0.1 + 0.6 * heaps * heaps + 0.35 * speck + 1.4 * lit * lit) * mix(moonlit, 1.0, 0.55) * (1.0 - 0.3 * old);
      aeration = max(aeration, body * rf * 0.55 * (1.0 - 0.5 * old) * milky);
    }
  }
  vec2 huv = (p.xz + (vec2(vnoise2(p.xz * 2.7), vnoise2(p.xz * 2.7 + 3.0)) - 0.5) * 0.3) / ${glf(FOAM_SIZE)} + 0.5;
  if (uTau > 0.0 && r < 9.0){
    float fresh = textureLod(uFoam, huv, 0.0).a * uLoopFade * smoothstep(1.4, 2.6, uTau);
    if (fresh > 0.02){
      float n1 = fbm2(p.xz * 5.5 + 13.0, 3), grain = smoothstep(0.34, 0.68, vnoise2(p.xz * 13.0 + vec2(uTime * 2.3, -uTime * 1.9)));
      float hit = smoothstep(0.08, 0.7, fresh * (0.35 + 1.4 * n1));
      foam = max(foam, hit * (0.25 + 0.6 * grain));
      emission += vec3(0.16, 0.21, 0.3) * hit * (0.25 + 1.3 * grain * grain) * mix(moonlit, 1.0, 0.55);
      aeration = max(aeration, saturate(fresh * 0.7));
    }
  }
  float tp = uTau < 1.5 ? uTau + 10.0 : uTau;
  float slick = smoothstep(5.0, 7.0, tp) * (1.0 - smoothstep(9.5, 11.5, tp));
  if (slick > 0.0 && r < 7.5){
    vec2 q = p.xz - vec2(0.16, 0.035) * (tp - 5.0);
    float edge = smoothstep(4.6, 2.2, length(q * vec2(0.85, 1.0)) + 3.2 * (fbm2(q * 0.7 + 3.0, 3) - 0.5));
    if (edge > 0.0){
      vec2 w = q + (vec2(fbm2(q * 1.3 + 7.0, 3), fbm2(q * 1.3 + 17.0, 3)) - 0.5) * 1.5;
      float lacy = 1.0 - smoothstep(8.6, 9.3, tp);
      float line1 = pow(saturate(1.0 - abs(2.0 * fbm2(w * 1.6, 3) - 1.0)), 7.0);
      float line2 = pow(saturate(1.0 - abs(2.0 * fbm2(w * 4.2 + 9.0, 3) - 1.0)), 6.0);
      float near = saturate(1.6 - max(length(fwidth(p.xz)), 1e-4) * 9.0 * 1.4);
      float far_ = smoothstep(0.45, 0.72, fbm2(w * 5.5 + 2.0, 3));
      float dots = near > 0.0 ? mix(far_, 1.0 - smoothstep(0.2, 0.46, bubbles(q * 9.0 + (vec2(vnoise2(q * 7.0), vnoise2(q * 7.0 + 5.0)) - 0.5) * 0.8).x), near) : far_;
      float clump = smoothstep(0.44, 0.7, fbm2(w * 2.3 + 5.0, 3));
      float lace = saturate(line1 * 0.3 + line2 * 0.16 + dots * (clump * 0.95 + line1 * 0.55 + line2 * 0.25))
                 * edge * smoothstep(0.34, 0.62, fbm2(q * 0.9 + 21.0, 3) + 0.12) * mix(1.0, frothHoles(lc, agedSlick), lacy);
      foam = max(foam, lace * slick * 0.75);
      emission += vec3(0.15, 0.2, 0.29) * lace * slick * moonlit;
      aeration = max(aeration, edge * slick * 0.5 * (0.6 + 0.8 * fbm2(q * 1.7 + 31.0, 3)) * mix(1.0, 0.8 + 0.5 * lc, agedSlick * lacy));
    }
  }
  vec3 fe = emission - em0;
  float laid = saturate(max(foam, luma(fe) * 3.2));
  if (laid > 0.004){
    vec2 g = frothGrain(p.xz + (vec2(vnoise2(p.xz * 1.3), vnoise2(p.xz * 1.3 + 7.0)) - 0.5) * 0.5, gx, gy);
    float th = mix(0.8, 0.16, smoothstep(0.0, 0.85, laid));
    float k = smoothstep(th - 0.12, th + 0.17, g.x);
    fe = mix(fe, vec3(luma(fe)) * vec3(0.9, 1.0, 1.16), 0.45);
    if (uTau > 2.4 && uTau < 9.0 && r < 8.0){
      float beaten = smoothstep(2.4, 3.3, uTau) * (1.0 - smoothstep(7.4, 9.0, uTau));
      float lane = smoothstep(0.34, 0.62, fbm2(p.xz * vec2(1.5, 2.1) + vec2(uTime * 0.25, -uTime * 0.2), 3)), pit = vnoise2(p.xz * 8.5 + vec2(-uTime * 2.1, uTime * 1.7));
      fe *= mix(1.0, (0.34 + 0.5 * lane) * (0.62 + 0.76 * pit * pit * 1.6), beaten);
      foam *= mix(1.0, 0.55 + 0.45 * lane * pit, beaten);
    }
    emission = em0 + fe * k * (0.32 + 1.75 * g.y) * 1.1;
    foam = max(fo0, foam * k);
  }
  if (uUnder.g > 0.001 && r < 6.0){
    vec2 wq = p.xz + (vec2(fbm2(p.xz * 1.1 + 3.0, 3), fbm2(p.xz * 1.1 + 8.0, 3)) - 0.5) * 0.65;
    float body = exp(-dot(wq, wq) / 4.6);
    float shape = body * (0.45 + 0.55 * smoothstep(0.14, 0.72, fbm2(wq * 2.6 + 4.0, 4) + 0.24 * body));
    vec2 drift = vec2(cos(OM * uTime * 3.0), sin(OM * uTime * 3.0)) * 0.35;
    float vein = pow(saturate(1.0 - abs(2.0 * fbm2(wq * 2.4 + drift, 4) - 1.0)), 4.0);
    float grain = fbm2(wq * 8.0 - drift * 2.5, 3);
    float caus = 0.45 * vein + 1.5 * grain * grain;
    float torn = smoothstep(0.36, 0.66, fbm2(wq * 3.5 + 21.0, 4));
    emission += uUnder * shape * (0.3 + 1.6 * caus) * (0.08 + 1.35 * torn) * (0.35 + 1.25 * smoothstep(0.3, 0.7, fbm2(wq * 13.0 - drift, 3)));
    vec2 cq = wq + (vec2(vnoise2(p.xz * 2.6 + 1.0), vnoise2(p.xz * 2.6 + 6.0)) - 0.5) * 1.1;
    emission += vec3(0.82, 0.96, 1.0) * uUnder.g * exp(-dot(cq * vec2(0.8, 1.2), cq) / 0.32) * (0.3 + 1.5 * caus * caus) * 0.18 * torn;
  }
  if (uTau > 0.004 && uTau < 0.9 && r < 3.2){
    float n1 = fbm2(p.xz * 3.1 + 31.0, 4), n2 = fbm2(p.xz * 9.0, 3);
    float cap = smoothstep(0.004, 0.03, uTau) * (1.0 - smoothstep(0.4, 0.9, uTau));
    float white = cap * smoothstep(0.24, 0.5, n1 * 0.65 + n2 * 0.35 + 0.3 * exp(-r * r / 2.2) - 0.08) * smoothstep(3.0, 1.2, r + (n1 - 0.47) * 3.5);
    foam = max(foam, white * 0.92);
    float grain = smoothstep(0.36, 0.7, fbm2(p.xz * 17.0, 3));
    emission += vec3(0.2, 0.27, 0.36) * white * (0.55 + 1.3 * grain);
  }
  if (uTau > -0.36 && uTau < 0.03 && r < 2.6){
    float k = smoothstep(-0.36, -0.02, uTau);
    vec2 fz = p.xz + (vec2(vnoise2(p.xz * 3.0), vnoise2(p.xz * 3.0 + 5.0)) - 0.5) * 0.4;
    float patch_ = smoothstep(2.3, 0.6, r + (fbm2(p.xz * 2.1, 3) - 0.47) * 2.2);
    float pop = smoothstep(0.66, 0.84, vnoise(vec3(fz * 11.0, uTime * 9.0))) * smoothstep(0.35, 0.65, vnoise(vec3(fz * 4.0, uTime * 3.0)));
    float f = patch_ * k * (0.25 * smoothstep(0.4, 0.7, fbm2(fz * 4.5 + uTime * 0.6, 3)) + pop);
    foam = max(foam, f * 0.5);
    aeration = max(aeration, patch_ * k * 0.35);
    emission += vec3(0.07, 0.1, 0.14) * f * moonlit;
  }
  if (uTau > 0.0 && uTau < 2.6 && r < 6.5){
    vec2 ad = p.xz / max(r, 1e-3);
    float reach = 3.3 + 2.4 * vnoise(vec3(ad * 2.3, 3.0));
    float k = smoothstep(reach, reach * 0.4, r + (fbm2(p.xz * 1.5 + 2.0, 3) - 0.47) * 2.6) * smoothstep(0.0, 0.035, uTau) * (1.0 - smoothstep(0.55, 2.4, uTau));
    if (k > 0.002){
      float speck = smoothstep(0.45, 0.8, fbm2(p.xz * 6.0 + 9.0, 3) + 0.4 * (vnoise2(p.xz * 17.0) - 0.5));
      foam = max(foam, k * speck * 0.7);
      aeration = max(aeration, k * 0.3);
      emission += vec3(0.09, 0.13, 0.19) * k * (0.12 + speck) * moonlit;
    }
  }
  if (uTau > 0.0 && uTau < 1.45 && r < 5.6){
    float brk = fbm2(p.xz * 4.7, 4);
    float froth = 0.0;
    for (int i = 0; i < ${SPALL_N}; i++){
      vec4 b = SPALL_A[i], c = SPALL_B[i];
      vec2 dd = p.xz - b.xy;
      if (dot(dd, dd) > sq(b.z * c.z * 1.7)) continue;
      vec2 u = vec2(dot(dd, c.xy), dot(dd, vec2(-c.y, c.x)));
      float q = length(u / vec2(b.z * c.z, b.z));
      float on = smoothstep(b.w, b.w + 0.03, uTau);
      froth = max(froth, on * (1.0 - smoothstep(0.3, 1.15, q + (brk - 0.47) * 2.2)) * (0.5 + 0.5 * c.w));
    }
    froth *= 1.0 - smoothstep(0.4, 1.4, uTau);
    foam = max(foam, saturate(froth * 1.3));
    emission += uUnder * froth * 0.12 + vec3(0.05, 0.07, 0.1) * froth * moonlit;
  }
  vec3 sl = p - vec3(${glf(SHIP[0])}, 0.0, ${glf(SHIP[2])});
  sl = vec3(${glf(SHIP_C)} * sl.x - ${glf(SHIP_S)} * sl.z, sl.y, ${glf(SHIP_S)} * sl.x + ${glf(SHIP_C)} * sl.z) / ${glf(SHIP_SC)};
  if (abs(sl.x) < 6.4 && abs(sl.z) < 1.6){
    float nh = fbm2(p.xz * 3.0 + vec2(cos(OM * uTime), sin(OM * uTime)) * 2.0, 3);
    float beam = 0.56 * sqrt(max(1.0 - sq(sl.x / (sl.x > 0.0 ? 5.92 : 6.4)), 0.0));
    float wash = smoothstep(0.42, 0.02, abs(sl.z) - beam + (nh - 0.5) * 0.55) * smoothstep(6.3, 5.3, abs(sl.x));
    foam = max(foam, wash * smoothstep(0.3, 0.62, nh) * (0.5 + 0.3 * smoothstep(3.5, 5.5, sl.x)));
    emission += vec3(0.05, 0.07, 0.1) * wash * smoothstep(0.42, 0.7, nh) * moonlit;
  }
  if (uSearch > 0.0 && uLampAim.y < -0.001){
    float sHit = uLampPos.y / -uLampAim.y, rad = 0.12 + sHit * 0.028;
    vec2 hd = normalize(uLampAim.xz);
    vec2 q = p.xz - uLampPos.xz - uLampAim.xz * sHit + (vec2(vnoise2(p.xz * 2.2), vnoise2(p.xz * 2.2 + 5.0)) - 0.5) * rad;
    vec2 e = vec2(dot(q, hd) / min(rad / max(-uLampAim.y, 0.02), sHit * 0.22 + rad), dot(q, vec2(-hd.y, hd.x)) / rad);
    float spot = exp(-dot(e, e) * 1.2) * smoothstep(0.055, 0.07, -uLampAim.y);
    float chop = smoothstep(0.3, 0.75, fbm2(rot2(0.7) * p.xz * vec2(1.3, 2.9) + vec2(sin(OM * uTime * 2.0), cos(OM * uTime * 2.0)) * 1.2, 4));
    float glint = smoothstep(0.5, 0.72, vnoise2(p.xz * vec2(7.0, 12.0) + 1.2 * vec2(cos(OM * uTime * 2.0), sin(OM * uTime * 2.0)))
                                        * vnoise2(p.xz * vec2(10.0, 17.0) + 1.1 * vec2(sin(OM * uTime * 3.0), cos(OM * uTime * 3.0))));
    emission += vec3(0.98, 0.95, 0.9) * spot * uSearch * (0.01 + 0.1 * sq(sq(chop)) + 1.15 * glint * (0.3 + 0.7 * chop) + foam * 0.1) * smoothstep(1.0, 3.5, r + 3.5 * max(step(uTau, 0.0), smoothstep(7.4, 9.0, uTau)));
  }
}
`;

  const GLITTER = `
#include <common>
#include <noise>
#include <scenedepth>
#include <waterheight>
uniform sampler2D uBg;
uniform float uTime, uTau, uPixel, uEyeH;
uniform vec3 uMoonVis;
out vec4 o;
float gn(vec2 p, float t, float per, int seed){
  vec3 q = vec3(p, t), i = floor(q), f = fract(q), u = f * f * (3.0 - 2.0 * f);
  ivec2 c = ivec2(i.xy) + seed;
  int a = int(mod(i.z, per)), b = int(mod(i.z + 1.0, per));
  float x0 = mix(mix(hashI3(ivec3(c, a)).x, hashI3(ivec3(c + ivec2(1, 0), a)).x, u.x), mix(hashI3(ivec3(c + ivec2(0, 1), a)).x, hashI3(ivec3(c + ivec2(1, 1), a)).x, u.x), u.y);
  float x1 = mix(mix(hashI3(ivec3(c, b)).x, hashI3(ivec3(c + ivec2(1, 0), b)).x, u.x), mix(hashI3(ivec3(c + ivec2(0, 1), b)).x, hashI3(ivec3(c + ivec2(1, 1), b)).x, u.x), u.y);
  return mix(x0, x1, u.z);
}
float glints(vec2 q, float level){
  float d = 4.0 * exp2(level);
  vec2 cell = max(vec2(0.075, 0.048), vec2(3.0, 1.55) * uPixel * d * vec2(1.0, d / uEyeH));
  vec2 x = q / cell + level * 17.3;
  float a = gn(x, uTime * 4.0 + dot(x, vec2(0.37, 0.61)), 40.0, int(level) * 131 + 7);
  float b = gn(mat2(0.87, 0.5, -0.5, 0.87) * x * 2.3 + 5.0, uTime * 7.0 + dot(x, vec2(0.71, -0.43)), 70.0, int(level) * 53 + 1009);
  float n = saturate((a * 0.62 + b * 0.38 - 0.5) * 2.3 + 0.5);
  return 0.13 + 3.85 * pow(n, 2.65);
}
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(uBg, px, 0);
  o = c;
  vec3 rd = rayDir(gl_FragCoord.xy);
  if (rd.y > -0.0003) discard;
  float dist = sceneDistance(gl_FragCoord.xy / uViewport);
  float flat_ = uCamPos.y / -rd.y;
  bool farSea = flat_ > 150.0 && dist > 0.7 * min(flat_, 200.0);
  if (farSea) dist = flat_;
  vec3 P = uCamPos + rd * dist;
  if (!farSea && abs(P.y - fxWaterHeight(P.xz)) > 0.12 + 0.004 * dist) discard;
  float az = dot(normalize(rd.xz), normalize(uMoonVis.xz));
  float lane = smoothstep(0.955, 0.995, az);
  if (lane <= 0.0) discard;
  float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  float cool = smoothstep(1.05, 1.35, c.b / max(c.r, 1e-4));
  float lit = smoothstep(0.07, 0.22, l) * cool * lane;
  if (uTau > 0.0 && uTau < 8.4){
    float own = smoothstep(0.0, 0.2, uTau) * (1.0 - smoothstep(6.4, 8.4, uTau)), R = mix(7.5, 3.4, smoothstep(4.4, 6.4, uTau));
    lit *= mix(1.0, smoothstep(R * 0.667, R, length(P.xz)), own);
  }
  if (lit <= 0.001) discard;
  vec2 azm = normalize(uMoonVis.xz);
  vec2 q = vec2(dot(P.xz, vec2(-azm.y, azm.x)), dot(P.xz, azm));
  float L = max(log2(length(P.xz - uCamPos.xz) / 4.0), 0.0), i = floor(L), k = smoothstep(0.3, 0.7, L - i);
  float g = glints(q, i);
  if (k > 0.0) g = mix(g, glints(q, i + 1.0), k);
  float farK = smoothstep(70.0, 170.0, dist);
  if (farK > 0.0){
    float patch_ = smoothstep(0.34, 0.66, vnoise2(vec2(q.x * 0.14, q.y * 0.02)) * 0.7 + 0.3 * vnoise2(vec2(q.x * 0.5 + 3.0, q.y * 0.06)));
    g = mix(g, min(g, 1.6) * (0.08 + 0.9 * patch_), farK);
  }
  vec3 base = c.rgb * min(1.0, 0.045 / max(l, 1e-4));
  vec3 col = base + (c.rgb - base) * g;
  o = vec4(mix(c.rgb, col, lit), c.a);
}`;

  const STACK_REFL = `
#include <common>
#include <noise>
#include <scenedepth>
#include <waterheight>
uniform sampler2D uBg;
uniform float uTime;
out vec4 o;
void main(){
  o = vec4(0.0);
  float dist = sceneDistance(gl_FragCoord.xy / uViewport);
  if (dist < 14.0 || dist > 110.0) discard;
  vec3 rd = rayDir(gl_FragCoord.xy), P = uCamPos + rd * dist;
  float wl = fxWaterHeight(P.xz);
  if (P.y > 0.6 || rd.y >= 0.0 || abs(P.y - wl) > 0.6) discard;
  if (P.y > wl + 0.07 && (length(P.xz - vec2(${glf(STACK[0])}, ${glf(STACK[1])})) < 5.4 || length(P.xz - vec2(${glf(BUOY[0])}, ${glf(BUOY[2])})) < 1.2${SEA_ROCKS.filter((k) => Math.hypot(k.x - STACK[0], k.z - STACK[1]) < 6).map((k) => ` || length(P.xz - vec2(${glf(k.x)}, ${glf(k.z)})) < ${glf(k.r * 1.25)}`).join('')})) discard;
  vec2 oc = P.xz - vec2(${glf(STACK[0])}, ${glf(STACK[1])}), h = normalize(rd.xz);
  if (dot(oc, h) > 0.0 || length(oc - h * dot(oc, h)) > 8.0) discard;
  float e = 0.12, H = fxWaterHeight(P.xz);
  vec2 sl = vec2(H - fxWaterHeight(P.xz + vec2(e, 0.0)), H - fxWaterHeight(P.xz + vec2(0.0, e))) / e, sd = vec2(-h.y, h.x);
  float w = 0.628318530718 * uTime;
  vec2 j = vec2(vnoise2(P.xz * vec2(1.3, 2.4) + 1.2 * vec2(cos(w), sin(w))), vnoise2(P.xz * vec2(1.3, 2.4) + 7.0 + 1.1 * vec2(sin(w), cos(w)))) - 0.5;
  sl = h * (dot(sl, h) * 0.4 + j.y * 0.075) + sd * (dot(sl, sd) * 0.07 + j.x * 0.014);
  vec3 n = normalize(vec3(sl.x, 1.0, sl.y));
  vec3 R = reflect(rd, n);
  R.y = max(R.y, 0.003);
  float t = -dot(oc, R.xz) / max(dot(R.xz, R.xz), 1e-4);
  if (t <= 0.0) discard;
  float y = (P.y + R.y * t) * 0.74;
  float rag = vnoise2(P.xz * vec2(2.2, 0.9) + 1.4 * vec2(cos(w), sin(w)) + 3.0) - 0.5;
  float rad = 3.2 - 0.36 * clamp(y, 0.0, 5.0) + 1.3 * rag;
  float m = smoothstep(rad, rad - 0.9, length(oc + R.xz * t - vec2(0.075 * y, 0.0))) * smoothstep(8.2, 4.2, y + 3.4 * rag);
  if (m <= 0.01) discard;
  vec3 Q = P + R * max(t - 2.0, 0.0), col = vec3(0.012, 0.016, 0.03);
  vec4 c = uViewProj * vec4(Q, 1.0);
  if (c.w > 0.0){
    vec2 q = c.xy / c.w * 0.5 + 0.5;
    if (all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0))) && sceneDistance(q) < length(Q - uCamPos) + 4.0) col = textureLod(uBg, q, 0.0).rgb;
  }
  float dash = smoothstep(0.34, 0.64, vnoise2(P.xz * vec2(1.3, 3.2) + 1.5 * vec2(cos(w * 2.0), sin(w * 2.0)) + 11.0));
  float a = m * 0.95 * smoothstep(14.0, 24.0, dist) * mix(1.0, dash, 0.4 + 0.6 * smoothstep(0.2, 2.4, y));
  o = vec4(min(col * 0.6, vec3(0.016, 0.024, 0.045)) * a, a);
}`;

  const BUOY_FS = `
#include <common>
#include <noise>
#include <camera>
#include <sdf>
#include <waterheight>
uniform vec3 uBuoyPos, uMoonVis, uKey, uSkyAmb, uFlashCol, uFlashPos;
uniform mat3 uBuoyRot;
uniform float uBlink;
out vec4 o;
float sdBuoy(vec3 p, out int mat){
  mat = 1;
  float d = sdCylinder(p - vec3(0.0, 0.035, 0.0), 0.31, 0.14) - 0.04;
  d = min(d, sdCylinder(p - vec3(0.0, 0.235, 0.0), 0.2, 0.035) - 0.02);
  vec3 q = vec3(abs(p.x), p.y, abs(p.z));
  d = min(d, sdCapsule(q, vec3(0.165, 0.26, 0.165), vec3(0.06, 0.98, 0.06), 0.014));
  d = min(d, sdTorus(p - vec3(0.0, 0.56, 0.0), 0.157, 0.007));
  d = min(d, sdTorus(p - vec3(0.0, 0.95, 0.0), 0.09, 0.007));
  vec3 fz = vec3(p.x, p.y, q.z), fx = vec3(p.z, p.y, q.x);
  d = min(d, sdCapsule(fz, vec3(-0.148, 0.31, 0.148), vec3(0.113, 0.56, 0.113), 0.0055));
  d = min(d, sdCapsule(fz, vec3(0.148, 0.31, 0.148), vec3(-0.113, 0.56, 0.113), 0.0055));
  d = min(d, sdCapsule(fx, vec3(-0.11, 0.58, 0.11), vec3(0.068, 0.92, 0.068), 0.0055));
  d = min(d, sdCapsule(fx, vec3(0.11, 0.58, 0.11), vec3(-0.068, 0.92, 0.068), 0.0055));
  d = min(d, sdCylinder(p - vec3(0.0, 0.99, 0.0), 0.082, 0.012));
  float cage = sdCapsule(q, vec3(0.058, 0.99, 0.0), vec3(0.046, 1.14, 0.0), 0.005);
  cage = min(cage, sdCapsule(q, vec3(0.0, 0.99, 0.058), vec3(0.0, 1.14, 0.046), 0.005));
  cage = min(cage, sdTorus(p - vec3(0.0, 1.14, 0.0), 0.046, 0.005));
  d = min(d, cage);
  vec3 r = p - vec3(0.0, 1.25, 0.0); r.xz = rot2(0.6) * r.xz;
  float plates = min(sdBox(r, vec3(0.055, 0.055, 0.004)), sdBox(r, vec3(0.004, 0.055, 0.055)));
  plates = max(plates, (abs(r.x) + abs(r.y) + abs(r.z)) * 0.577 - 0.04);
  d = min(d, plates);
  d = min(d, sdCapsule(p, vec3(0.0, 1.14, 0.0), vec3(0.0, 1.22, 0.0), 0.006));
  vec3 lq = p - vec3(0.0, 1.055, 0.0);
  float hex = max(abs(lq.x) * 0.866 + abs(lq.z) * 0.5, abs(lq.z)) - 0.04;
  float lamp = max(hex, abs(lq.y) - 0.046);
  if (lamp < d){ d = lamp; mat = 2; }
  return d;
}
float traceBuoy(vec3 ro, vec3 rd, float tmax, out int mat){
  mat = 0;
  vec3 lo = transpose(uBuoyRot) * (ro - uBuoyPos), ld = transpose(uBuoyRot) * rd;
  vec2 h = boxHit(lo, ld, vec3(-0.38, -0.2, -0.38), vec3(0.38, 1.34, 0.38));
  if (h.y < max(h.x, 0.0) || h.x > tmax) return -1.0;
  float t = max(h.x, 0.0);
  for (int i = 0; i < 72; i++){
    int m; float d = sdBuoy(lo + ld * t, m);
    if (d < 0.0009 * t){ mat = m; return t; }
    t += d;
    if (t > min(h.y, tmax)) break;
  }
  return -1.0;
}
void main(){
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  vec3 base = uBuoyPos + vec3(0.0, (fxWaterHeight(uBuoyPos.xz) - uSeaLevel) * 0.85 - 0.07, 0.0);
  mat3 inv = transpose(uBuoyRot);
  vec3 lo = inv * (ro - base), ld = inv * rd;
  vec2 h = boxHit(lo, ld, vec3(-0.38, -0.2, -0.38), vec3(0.38, 1.34, 0.38));
  if (h.y < max(h.x, 0.0)) discard;
  float t = max(h.x, 0.0);
  int mat = 0;
  for (int i = 0; i < 72; i++){
    int m; float d = sdBuoy(lo + ld * t, m);
    if (d < 0.0009 * t){ mat = m; break; }
    t += d;
    if (t > h.y) break;
  }
  if (mat == 0) discard;
  vec3 p = ro + rd * t;
  vec4 clip = uViewProj * vec4(p, 1.0);
  gl_FragDepth = clip.z / clip.w * 0.5 + 0.5;
  vec3 lp = inv * (p - base);
  if (mat == 2){
    vec3 q = lp - vec3(0.0, 1.055, 0.0);
    float a6 = (atan(q.x, q.z) + PI) * 6.0 / TAU, facet = floor(a6);
    float rib = smoothstep(0.02, 0.1, min(fract(a6 + 0.5), 1.0 - fract(a6 + 0.5))) * smoothstep(0.0015, 0.006, abs(q.y));
    rib *= 1.0 - 0.35 * step(0.6, fract(q.y * 55.0));
    vec3 glow = vec3(2.3, 0.05, 0.022) * uBlink * (0.55 + 0.9 * hash11(facet + 3.0)) * (0.15 + 0.85 * rib);
    o = vec4(glow + vec3(0.016, 0.004, 0.003) + vec3(0.04, 0.05, 0.08) * (1.0 - rib), 1.0);
    return;
  }
  const vec2 k = vec2(1.0, -1.0); int m;
  vec3 nl = normalize(k.xyy * sdBuoy(lp + k.xyy * 0.002, m) + k.yyx * sdBuoy(lp + k.yyx * 0.002, m) +
                      k.yxy * sdBuoy(lp + k.yxy * 0.002, m) + k.xxx * sdBuoy(lp + k.xxx * 0.002, m));
  float th = atan(lp.x, lp.z);
  float fine = fbm(lp * 40.0, 3);
  float rust = smoothstep(0.52, 0.68, fbm(lp * 11.0, 4));
  float wet = smoothstep(0.2 + 0.04 * fbm(lp * 14.0, 3), 0.1, lp.y);
  vec3 alb = mix(vec3(0.26, 0.04, 0.022), vec3(0.09, 0.04, 0.018), rust) * (0.55 + 0.6 * fbm(lp * 5.0 + 3.0, 3) + 0.4 * fine);
  float bump = 0.0;
  if (lp.y > 0.3) alb = mix(vec3(0.085, 0.095, 0.11), vec3(0.09, 0.045, 0.02), rust) * (0.7 + 0.6 * fine);
  else {
    float run = smoothstep(0.55, 0.74, fbm(vec3(th * 11.0, lp.y * 3.0, 2.0), 4)) * smoothstep(0.02, 0.2, lp.y);
    alb = mix(alb, vec3(0.13, 0.05, 0.015) * (0.6 + 0.8 * fine), run * 0.85);
    float seamV = smoothstep(0.012, 0.004, abs(fract(th * 6.0 / TAU + 0.3) - 0.5) * 0.366);
    float seamH = smoothstep(0.006, 0.002, abs(lp.y - 0.182));
    alb *= 1.0 - 0.45 * max(seamV, seamH);
    vec2 rv = vec2((fract(th * 36.0 / TAU) - 0.5) * 0.061, lp.y - 0.197);
    float rivet = smoothstep(0.0085, 0.0055, length(rv));
    alb = mix(alb, vec3(0.2, 0.1, 0.07), rivet * 0.7);
    bump = rivet;
    vec3 cl = inv * (uCamPos - base);
    vec2 g = vec2((th - atan(cl.x, cl.z) + 0.1) * 0.35, lp.y);
    vec2 a = vec2(-0.034, 0.172), b = vec2(0.034, 0.172), c = vec2(-0.008, 0.085);
    vec2 pa = g - a, ba = b - a, pb = g - b, cb = c - b;
    float d7 = min(length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)), length(pb - cb * clamp(dot(pb, cb) / dot(cb, cb), 0.0, 1.0)));
    alb = mix(alb, vec3(0.42, 0.43, 0.42) * (0.6 + 0.8 * fine), smoothstep(0.012, 0.008, d7) * (1.0 - 0.7 * run));
    float weed = smoothstep(0.128, 0.108, lp.y + 0.05 * (fbm(vec3(th * 16.0, lp.y * 9.0, 0.0), 3) - 0.5));
    alb = mix(alb, vec3(0.018, 0.026, 0.008) * (0.5 + 1.2 * fine), weed);
  }
  alb *= mix(1.0, 0.4, wet);
  float rough = mix(0.55, 0.12, wet);
  vec3 n = uBuoyRot * normalize(nl + vec3(0.0, bump * 0.5, 0.0));
  vec3 v = -rd, hv = normalize(v + uKey);
  float NdL = max(dot(n, uKey), 0.0);
  float sp = pow(max(dot(n, hv), 0.0), mix(200.0, 14.0, rough)) * (1.0 - rough) * NdL;
  vec3 col = alb * (vec3(0.56, 0.7, 1.0) * NdL * 0.95 + uSkyAmb * (0.9 + 0.6 * n.y));
  col += alb * vec3(0.07, 0.1, 0.17) * max(dot(n, vec3(0.45, 0.62, 0.64)), 0.0) * (1.0 - 0.5 * wet);
  col += vec3(0.56, 0.7, 1.0) * sp * 0.6;
  vec3 rr = reflect(rd, n);
  vec3 sky = mix(vec3(0.02, 0.032, 0.056), vec3(0.004, 0.007, 0.016), saturate(rr.y)) + vec3(0.2, 0.25, 0.38) * pow(max(dot(rr, uMoonVis), 0.0), 12.0);
  col += sky * (0.04 + 0.6 * pow(1.0 - saturate(dot(n, v)), 5.0)) * (0.5 + wet);
  float rim = pow(1.0 - saturate(dot(n, v)), 2.5) * saturate(dot(n, uMoonVis) * 0.7 + 0.45);
  col += vec3(0.12, 0.16, 0.24) * rim;
  vec3 Ll = base + uBuoyRot * vec3(0.0, 1.06, 0.0) - p; float dl = dot(Ll, Ll);
  col += alb * vec3(1.0, 0.06, 0.03) * uBlink * 0.1 * max(dot(n, Ll / sqrt(dl)), 0.0) / (0.02 + dl);
  vec3 Lf = uFlashPos - p; float d2 = dot(Lf, Lf);
  col += alb * uFlashCol * max(dot(n, Lf / sqrt(d2)), 0.0) / (1.0 + d2 * 0.04) * 0.6;
  o = vec4(col, 1.0);
}`;

  const beamDeck = (x) => 0.56 * Math.sqrt(Math.max(1 - (x / (x > 0 ? 5.92 : 6.4)) ** 2, 0)) * (0.86 + 0.14 * FX.smoothstep(-5, -2, x));
  const deckY = (x) => 0.44 + 0.17 * FX.smoothstep(1.88, 1.93, x) + 0.3 * FX.sat((x - 1.8) / 4) ** 2;

  const shipGeometry = () => {
    const pos = [], nrm = [], idx = [];
    const vert = (p, n, m) => {
      const k = (1 + m) / (Math.hypot(n[0], n[1], n[2]) || 1);
      pos.push(p[0], p[1], p[2]);
      nrm.push(n[0] * k, n[1] * k, n[2] * k);
      return pos.length / 3 - 1;
    };
    const quad = (a, b, c, d, m) => {
      const n = v3.cross(v3.sub(c, a), v3.sub(d, b));
      const i = vert(a, n, m), j = vert(b, n, m), k = vert(c, n, m), l = vert(d, n, m);
      idx.push(i, j, k, i, k, l);
    };
    const box = (c, h, m, inset = 0) => {
      const p = (sx, sy, sz) => [c[0] + sx * (h[0] - (sy > 0 ? inset : 0)), c[1] + sy * h[1], c[2] + sz * (h[2] - (sy > 0 ? inset : 0))];
      quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), m);
      quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), m);
      quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), m);
      quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), m);
      quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), m);
    };
    const frame = (a, b) => {
      const ax = norm(v3.sub(b, a));
      const u = norm(v3.cross(Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], ax));
      return [ax, u, v3.cross(ax, u)];
    };
    const disc = (c, axis, r, seg, m) => {
      const [, u, w] = frame(c, v3.add(c, axis));
      const at = (t) => v3.add(c, v3.add(v3.scale(u, Math.cos(t) * r), v3.scale(w, Math.sin(t) * r)));
      for (let i = 0; i < seg; i++) {
        const a = vert(c, axis, m), b = vert(at((i / seg) * TAU), axis, m), d = vert(at(((i + 1) / seg) * TAU), axis, m);
        idx.push(a, b, d);
      }
    };
    const cyl = (a, b, r0, r1, seg, m, cap = true) => {
      const [ax, u, w] = frame(a, b);
      const dir = (t) => v3.add(v3.scale(u, Math.cos(t)), v3.scale(w, Math.sin(t)));
      for (let i = 0; i < seg; i++) {
        const t0 = (i / seg) * TAU, t1 = ((i + 1) / seg) * TAU, d0 = dir(t0), d1 = dir(t1);
        const i0 = vert(v3.add(a, v3.scale(d0, r0)), d0, m), i1 = vert(v3.add(a, v3.scale(d1, r0)), d1, m);
        const i2 = vert(v3.add(b, v3.scale(d1, r1)), d1, m), i3 = vert(v3.add(b, v3.scale(d0, r1)), d0, m);
        idx.push(i0, i1, i2, i0, i2, i3);
      }
      if (cap) disc(b, ax, r1, seg, m);
    };

    const NU = 64, grid = [];
    for (let i = 0; i <= NU; i++) {
      const u = i / NU;
      const xw = FX.lerp(-5.45, 5.45, u), xd = FX.lerp(-5.6, 5.86, u);
      const bd = beamDeck(xd) * (1 - 0.6 * FX.smoothstep(0.97, 1.0, u));
      const bw = bd * (0.93 - 0.42 * FX.smoothstep(0.62, 1.0, u));
      const dy = deckY(xd);
      grid.push([[xw, -0.32, bw * 0.4], [xw, -0.13, bw * 0.88], [xw, 0.03, bw],
        [FX.lerp(xw, xd, 0.4), dy * 0.42, FX.lerp(bw, bd, 0.3)], [FX.lerp(xw, xd, 0.72), dy * 0.73, FX.lerp(bw, bd, 0.68)], [xd, dy, bd]]);
    }
    const NV = grid[0].length;
    const nAt = (i, j) => v3.cross(v3.sub(grid[Math.min(i + 1, NU)][j], grid[Math.max(i - 1, 0)][j]), v3.sub(grid[i][Math.min(j + 1, NV - 1)], grid[i][Math.max(j - 1, 0)]));
    for (const s of [1, -1]) {
      const ids = grid.map((sec, i) => sec.map((p, j) => { const n = nAt(i, j); return vert([p[0], p[1], p[2] * s], [n[0], n[1], n[2] * s], 0); }));
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV - 1; j++) idx.push(ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j], ids[i + 1][j + 1], ids[i][j + 1]);
    }
    for (let i = 0; i < NU; i++) {
      const a = grid[i][NV - 1], b = grid[i + 1][NV - 1];
      const am = [a[0], a[1] + 0.03 * a[2], 0], bm = [b[0], b[1] + 0.03 * b[2], 0];
      for (const s of [1, -1]) quad([a[0], a[1], a[2] * s], [b[0], b[1], b[2] * s], bm, am, 1);
    }
    for (let j = 0; j < NV - 1; j++) {
      const a = grid[0][j], b = grid[0][j + 1];
      quad([a[0], a[1], a[2]], [a[0], a[1], -a[2]], [b[0], b[1], -b[2]], [b[0], b[1], b[2]], 0);
    }

    box([2.02, 0.69, 0], [0.025, 0.06, 0.3], 2);
    cyl([3.05, 0.58, 0], [3.05, 0.71, 0], 0.17, 0.17, 16, 2);
    box([3.0, 0.8, 0], [0.22, 0.095, 0.19], 2, 0.055);
    cyl([3.18, 0.815, 0.05], [4.05, 0.895, 0.05], 0.024, 0.017, 8, 4);
    cyl([3.18, 0.815, -0.05], [4.05, 0.895, -0.05], 0.024, 0.017, 8, 4);
    cyl([2.33, 0.6, 0], [2.33, 0.97, 0], 0.15, 0.15, 16, 2);
    box([2.3, 1.05, 0], [0.18, 0.085, 0.16], 2, 0.05);
    cyl([2.45, 1.065, 0.045], [3.18, 1.16, 0.045], 0.022, 0.016, 8, 4);
    cyl([2.45, 1.065, -0.045], [3.18, 1.16, -0.045], 0.022, 0.016, 8, 4);
    cyl([4.45, 0.68, 0], [4.45, 0.76, 0], 0.055, 0.045, 12, 4);
    box([4.7, 0.715, 0.07], [0.09, 0.03, 0.03], 4);
    for (const s of [1, -1]) {
      cyl([5.18, 0.6, 0.265 * s], [5.14, 0.42, 0.262 * s], 0.014, 0.014, 6, 4);
      cyl([5.14, 0.43, 0.262 * s], [5.04, 0.49, 0.272 * s], 0.013, 0.008, 6, 4);
      cyl([5.14, 0.43, 0.262 * s], [5.26, 0.48, 0.245 * s], 0.013, 0.008, 6, 4);
      disc([5.19, 0.615, 0.268 * s], [0.25, 0, s], 0.035, 10, 4);
    }
    box([1.52, 0.66, 0], [0.5, 0.22, 0.36], 2);
    box([1.47, 1.0, 0], [0.4, 0.13, 0.3], 2);
    box([1.45, 1.25, 0], [0.26, 0.125, 0.27], 2, 0.015);
    box([1.47, 1.39, 0], [0.31, 0.018, 0.31], 4);
    for (const s of [1, -1]) {
      box([1.18, 1.115, 0.43 * s], [0.25, 0.018, 0.15], 2);
      box([1.18, 1.165, 0.578 * s], [0.25, 0.05, 0.007], 2);
    }
    box([1.34, 1.485, 0], [0.1, 0.075, 0.12], 2, 0.025);
    cyl([1.34, 1.52, -0.2], [1.34, 1.52, 0.2], 0.024, 0.024, 8, 4);
    const sa = norm([0.22, 0, 0.975]), sc = [1.12, 1.255, 0.475];
    box([1.12, 1.155, 0.46], [0.1, 0.03, 0.085], 4);
    cyl(v3.add(sc, v3.scale(sa, -0.07)), v3.add(sc, v3.scale(sa, 0.06)), 0.082, 0.09, 20, 4, false);
    disc(v3.add(sc, v3.scale(sa, -0.07)), v3.scale(sa, -1), 0.082, 20, 4);
    disc(v3.add(sc, v3.scale(sa, 0.058)), sa, 0.074, 20, 6);
    const funnel = (bx, tx, ty, r) => {
      cyl([bx, 0.66, 0], [tx, ty, 0], r, r * 0.93, 22, 3, false);
      cyl([tx, ty, 0], [tx - (bx - tx) * 0.07, ty + 0.06, 0], r * 1.04, r * 1.04, 22, 3);
    };
    funnel(0.36, 0.19, 1.68, 0.2);
    funnel(-0.66, -0.83, 1.54, 0.17);
    box([-0.1, 0.57, 0], [1.25, 0.13, 0.33], 2);
    cyl([-1.55, 0.44, 0], [-1.55, 0.66, 0], 0.13, 0.13, 14, 2);
    for (const z of [0.075, -0.075]) cyl([-1.92, 0.72, z], [-1.14, 0.72, z], 0.047, 0.047, 10, 4);
    box([-2.35, 0.62, 0], [0.42, 0.18, 0.28], 2);
    box([-2.45, 0.85, 0], [0.16, 0.05, 0.18], 2, 0.02);
    cyl([-3.5, 0.44, 0], [-3.5, 0.53, 0], 0.17, 0.17, 16, 2);
    box([-3.5, 0.615, 0], [0.23, 0.095, 0.2], 2, 0.05);
    cyl([-3.68, 0.63, 0], [-4.5, 0.71, 0], 0.024, 0.018, 8, 4);
    for (const z of [0.11, -0.11]) {
      box([-5.02, 0.47, z], [0.46, 0.012, 0.016], 4);
      for (let k = 0; k < 6; k++) cyl([-4.66 - 0.135 * k, 0.53, z - 0.05], [-4.66 - 0.135 * k, 0.53, z + 0.05], 0.05, 0.05, 12, 4);
    }
    for (const s of [1, -1]) {
      cyl([-2.95, 0.46, 0.25 * s], [-2.95, 0.55, 0.36 * s], 0.035, 0.035, 8, 4);
      cyl([-3.03, 0.58, 0.38 * s], [-2.87, 0.58, 0.38 * s], 0.04, 0.04, 10, 4);
    }
    for (const [x, y, z, hx, hy, hz] of [[0.55, 0.76, 0.2, 0.055, 0.065, 0.045], [0.55, 0.76, -0.2, 0.055, 0.065, 0.045], [-0.2, 0.74, -0.23, 0.09, 0.045, 0.04], [-1.2, 0.74, 0.19, 0.045, 0.045, 0.055], [-2.05, 0.83, 0.18, 0.08, 0.035, 0.05], [0.95, 0.75, 0.24, 0.05, 0.05, 0.06]]) box([x, y, z], [hx, hy, hz], 2, 0.008);
    for (const s of [1, -1]) {
      box([-0.95, 0.6, 0.345 * s], [0.17, 0.07, 0.018], 5, 0.012);
      box([0.6, 0.6, 0.345 * s], [0.15, 0.065, 0.018], 5, 0.012);
    }
    for (const s of [1, -1]) {
      for (const x of [-0.43, 0.05]) {
        cyl([x, 0.62, 0.33 * s], [x, 0.99, 0.34 * s], 0.014, 0.012, 6, 4);
        cyl([x, 0.99, 0.34 * s], [x, 1.055, 0.385 * s], 0.012, 0.011, 6, 4);
        cyl([x, 1.055, 0.385 * s], [x, 1.05, 0.43 * s], 0.011, 0.01, 6, 4);
        cyl([x, 1.05, 0.43 * s], [x, 0.975, 0.43 * s], 0.005, 0.005, 4, 4);
      }
      const sect = [];
      for (let i = 0; i <= 10; i++) {
        const u = i / 10, x = -0.52 + 0.66 * u, w = 0.075 * Math.sqrt(Math.max(Math.sin(Math.PI * (0.06 + 0.88 * u)), 0));
        const y = 0.95, z = 0.43 * s;
        sect.push([[x, y + 0.03, z - w], [x, y - 0.05, z - w * 0.6], [x, y - 0.065, z], [x, y - 0.05, z + w * 0.6], [x, y + 0.03, z + w], [x, y + 0.05, z]]);
      }
      for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) quad(sect[i][j], sect[i + 1][j], sect[i + 1][(j + 1) % 6], sect[i][(j + 1) % 6], 5);
    }
    return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
  };

  const shipLines = () => {
    const L = [];
    const add = (a, b, r, tone = 1) => L.push([a[0], a[1], a[2], r, b[0], b[1], b[2], tone]);
    add([1.03, 0.85, 0], [0.96, 3.0, 0], 0.032);
    for (const s of [-1, 1]) add([0.6, 0.72, 0.24 * s], [0.975, 2.2, 0.015 * s], 0.019);
    add([0.71, 1.15, -0.17], [0.71, 1.15, 0.17], 0.013);
    add([0.85, 1.7, -0.08], [0.85, 1.7, 0.08], 0.013);
    add([0.975, 2.42, -0.52], [0.975, 2.42, 0.52], 0.015);
    add([0.965, 2.9, -0.2], [0.965, 2.9, 0.2], 0.012);
    add([-2.12, 0.8, 0], [-2.22, 2.05, 0], 0.025);
    add([-2.19, 1.72, -0.27], [-2.19, 1.72, 0.27], 0.013);
    add([5.19, 0.62, 0.27], [5.75, -0.05, 0.3], 0.007, 1.4);
    add([0.96, 3.0, 0], [5.8, 0.8, 0], 0.0032, 1.5);
    add([0.96, 3.0, 0], [-2.22, 2.05, 0], 0.0026, 1.5);
    add([-2.22, 2.05, 0], [-5.45, 0.47, 0], 0.0026, 1.5);
    for (const s of [-1, 1]) add([0.975, 2.42, 0.48 * s], [1.22, 1.4, 0.29 * s], 0.002, 1.6);
    for (const x of [-0.48, 0.1]) for (const s of [-1, 1]) {
      add([x, 0.68, 0.32 * s], [x, 1.02, 0.36 * s], 0.011);
      add([x, 1.02, 0.36 * s], [x, 1.04, 0.45 * s], 0.009);
    }
    for (const s of [-1, 1]) {
      let prev = null;
      for (let i = 0; i <= 30; i++) {
        const x = -5.35 + i * 0.37;
        const z = s * (beamDeck(x) - 0.012), y = deckY(x);
        const top = [x, y + 0.085, z];
        add([x, y, z], top, 0.0022, 1.8);
        if (prev) {
          const out = s * 0.02;
          add([prev[0], prev[1] - 0.088, prev[2] + out], [x, y + 0.002, z + out], 0.0075, 4.6 + 1.6 * Math.sin(i * 0.47 + 1.0) + 0.6 * Math.sin(i * 1.13));
        }
        if (prev) {
          add(prev, top, 0.002, 1.8);
          add([prev[0], prev[1] - 0.042, prev[2]], [x, y + 0.043, z], 0.0016, 1.8);
        }
        prev = top;
      }
    }
    return L;
  };
  const radarLines = (t) => {
    const a = 2 * OM * t + 0.4, ex = Math.cos(a) * 0.19, ez = Math.sin(a) * 0.19;
    const L = [], c = [0.965, 2.68, 0];
    const at = (u, y) => [c[0] + ex * u, y, c[2] + ez * u];
    for (const y of [2.63, 2.69, 2.75]) L.push([...at(-1, y), 0.007, ...at(1, y), 1.3]);
    for (const u of [-1, -0.5, 0, 0.5, 1]) L.push([...at(u, 2.63), 0.005, ...at(u, 2.75), 1.3]);
    return L;
  };

  const SHIP_XF = `
uniform vec3 uShipPos, uShipRot;
uniform vec2 uShipMot;
vec3 shipDir(vec3 d){ return vec3(uShipRot.x * d.x + uShipRot.y * d.z, d.y, -uShipRot.y * d.x + uShipRot.x * d.z); }
vec3 shipPoint(vec3 p){
  float c = cos(uShipMot.x), s = sin(uShipMot.x);
  p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  return uShipPos + vec3(0.0, uShipMot.y, 0.0) + shipDir(p) * uShipRot.z;
}
`;
  const SHIP_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
${SHIP_XF}
out vec3 vLocal, vN, vW;
flat out float vMat;
void main(){
  float l = length(aNrm);
  vMat = floor(l - 0.5);
  vN = shipDir(aNrm / max(l, 1e-5));
  vLocal = aPos; vW = shipPoint(aPos);
  gl_Position = uViewProj * vec4(vW, 1.0);
}`;
  const SHIP_FS = `
#include <common>
#include <noise>
#include <camera>
uniform vec3 uKey, uMoonVis, uSkyAmb, uFlashCol, uFlashPos, uHaze;
uniform vec3 uLamps[6];
uniform float uBolt, uSearch, uTime;
in vec3 vLocal, vN, vW;
flat in float vMat;
out vec4 o;
vec3 lampColour(int i){ return i == 4 ? vec3(1.0, 0.08, 0.05) : vec3(1.0, 0.62, 0.26); }
float seam(float x, float per, float w){ float f = abs(fract(x / per + 0.5) - 0.5) * per; float aa = fwidth(x); return 1.0 - smoothstep(w, w + aa * 1.2 + 1e-4, f); }
float segd(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float number(vec2 q){
  float d = min(min(segd(q, vec2(0.12, 0.0), vec2(0.12, 0.25)), segd(q, vec2(0.12, 0.25), vec2(0.0, 0.085))), segd(q, vec2(0.0, 0.085), vec2(0.17, 0.085)));
  q.x -= 0.27;
  d = min(d, min(segd(q, vec2(0.0, 0.25), vec2(0.15, 0.25)), segd(q, vec2(0.15, 0.25), vec2(0.05, 0.0))));
  float aa = fwidth(q.x) + 1e-4;
  return 1.0 - smoothstep(0.022 - aa * 0.5, 0.022 + aa * 0.5, d);
}
void main(){
  vec3 n = normalize(vN);
  vec3 V = normalize(uCamPos - vW);
  vec3 gn = normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(gn, V) < 0.0) gn = -gn;
  if (dot(n, gn) < 0.0) n = -n;
  vec3 lp = vLocal;
  int m = int(vMat + 0.5);
  float grime = fbm(lp * vec3(3.0, 6.0, 3.0), 4);
  float blotch = fbm(lp * 1.3 + 7.0, 3);
  float fine = fbm(lp * 23.0, 3);
  vec3 alb = vec3(0.095, 0.11, 0.126) * (0.55 + 0.55 * grime + 0.45 * blotch) * (0.86 + 0.3 * fine);
  float rough = 0.55;
  vec3 emit = vec3(0.0);
  float side = abs(n.y) < 0.6 ? 1.0 : 0.0;
  if (m == 0){
    vec2 pid = vec2(floor((lp.x + 0.61 * floor(lp.y / 0.17)) / 1.55), floor(lp.y / 0.17));
    vec3 ph = hashI3(ivec3(ivec2(pid) + 64, 5));
    alb *= 0.98 + 0.04 * ph.x;
    n = normalize(n + vec3((ph.y - 0.5) * 0.03, (ph.z - 0.5) * 0.05, 0.0));
    alb *= 1.0 - 0.08 * max(seam(lp.y - 0.15, 0.17, 0.0022), seam(lp.x + 0.61 * floor(lp.y / 0.17), 1.55, 0.0022) * 0.3);
    float run = fbm(vec3(lp.x * 26.0, lp.y * 1.4, lp.z * 4.0), 3);
    float src = smoothstep(0.55, 0.75, fbm(vec3(lp.x * 2.7, 1.0, 0.0), 2));
    float rust = smoothstep(0.5, 0.72, run) * max(src * smoothstep(0.05, 0.3, lp.y), smoothstep(0.24, 0.1, lp.y) * 0.8);
    alb = mix(alb, vec3(0.09, 0.034, 0.014) * (0.6 + fine), rust * 0.8);
    alb = mix(alb, vec3(0.16, 0.17, 0.17), smoothstep(0.62, 0.75, fbm(lp * vec3(14.0, 30.0, 14.0), 2)) * smoothstep(0.05, 0.0, abs(lp.y - 0.12)) * 0.6);
    if (lp.y < 0.085) alb = vec3(0.05, 0.015, 0.012) * (0.5 + 0.7 * grime + 0.4 * fine);
    if (lp.y > 0.085 && lp.y < 0.102) alb = vec3(0.018, 0.018, 0.02);
    rough = mix(0.5, 0.14, smoothstep(0.18, 0.03, lp.y));
    if (side > 0.5){
      alb = mix(alb, vec3(0.42, 0.45, 0.47) * (0.55 + 0.7 * grime) * (0.75 + 0.5 * fine), number(vec2(lp.x - 3.45, lp.y - 0.25) / 1.25) * (1.0 - 0.5 * rust) * smoothstep(0.2, 0.45, fbm(lp * 9.0, 3) + 0.12));
      for (int k = 0; k < 2; k++){
        float y0 = k == 0 ? 0.27 : 0.47, x0 = k == 0 ? -4.2 : 2.2, x1 = k == 0 ? 1.6 : 3.3;
        if (lp.x < x0 || lp.x > x1) continue;
        float cell = floor(lp.x / 0.21);
        float gap = hash12(vec2(cell, float(k) + 17.0));
        if (gap < 0.12) continue;
        float d = length(vec2(lp.x - (cell + 0.5) * 0.21, lp.y - y0));
        float aa = fwidth(lp.y) + 1e-4;
        float hole = 1.0 - smoothstep(0.022, 0.022 + aa, d);
        float rim = (1.0 - smoothstep(0.033, 0.033 + aa, d)) - hole;
        alb = mix(alb, vec3(0.15, 0.155, 0.16), rim * 0.85);
        float lh = hash12(vec2(cell, float(k) + 3.0));
        float lit = step(0.84, lh) * (0.2 + 0.9 * sq(hash11(cell * 7.3 + float(k))));
        alb = mix(alb, vec3(0.006), hole);
        rough = mix(rough, 0.08, hole);
        emit += vec3(1.15, 0.66, 0.26) * hole * lit * 0.75 + vec3(0.12, 0.06, 0.02) * rim * lit;
      }
    }
  } else if (m == 1){
    alb = vec3(0.052, 0.05, 0.048) * (0.55 + 0.9 * grime) * (1.0 - 0.25 * seam(lp.z, 0.07, 0.003)) * (0.7 + 0.6 * fine);
    rough = 0.32;
  } else if (m == 2){
    alb *= 1.05 * (1.0 - 0.09 * seam(lp.x, 0.62, 0.0022) * side) * mix(1.0, 0.8 + 0.4 * fbm(lp * 2.3 + 3.0, 3), side);
    float streak = smoothstep(0.55, 0.78, fbm(vec3(lp.x * 19.0, lp.y * 2.0, lp.z * 19.0), 3)) * side;
    alb = mix(alb, vec3(0.085, 0.038, 0.018), streak * 0.45);
    if (side > 0.5 && abs(n.z) > 0.6){
      float cell = floor(lp.x / 0.62 + 0.21);
      float u = fract(lp.x / 0.62 + 0.21) * 0.62;
      float door = step(0.2, u) * step(u, 0.3) * step(0.46, lp.y) * step(lp.y, 0.65) * step(hash11(cell), 0.75);
      float frame = step(0.19, u) * step(u, 0.31) * step(0.45, lp.y) * step(lp.y, 0.66) * step(hash11(cell), 0.75) - door;
      alb *= 1.0 - 0.5 * door + 0.35 * frame;
      float vent = step(0.42, u) * step(u, 0.55) * step(0.52, lp.y) * step(lp.y, 0.6) * step(0.4, hash11(cell + 9.0));
      alb *= 1.0 - 0.55 * vent * step(0.5, fract(lp.y / 0.018));
      if (lp.y > 1.235 && lp.y < 1.32 && lp.x > 1.2 && lp.x < 1.7){
        float pane = smoothstep(0.06, 0.2, fract(lp.x / 0.125)) * smoothstep(1.0, 0.86, fract(lp.x / 0.125)) * smoothstep(1.235, 1.245, lp.y) * smoothstep(1.32, 1.31, lp.y);
        emit += vec3(0.95, 0.55, 0.24) * pane * 0.15 * (0.75 + 0.5 * hash11(floor(lp.x / 0.125)));
        alb = vec3(0.01);
        rough = 0.08;
      }
    }
    if (side > 0.5 && n.x > 0.6 && lp.y > 1.235 && lp.y < 1.32 && lp.x > 1.65 && abs(lp.z) < 0.25){
      emit += vec3(0.95, 0.55, 0.24) * step(0.14, fract(lp.z / 0.125)) * 0.14;
      alb = vec3(0.01);
    }
  } else if (m == 3){
    float top = lp.x > -0.25 ? 1.5 : 1.36;
    float soot = smoothstep(top, top + 0.06, lp.y);
    alb = mix(alb * 1.05, vec3(0.012, 0.012, 0.013), soot);
    float streak = smoothstep(0.5, 0.75, fbm(vec3(lp.x * 17.0, lp.y * 1.7, lp.z * 17.0), 3));
    alb *= 1.0 - 0.3 * streak - 0.35 * seam(lp.y - 0.85, 0.27, 0.008);
    rough = 0.75;
  } else if (m == 4){
    alb = vec3(0.038, 0.044, 0.052) * (0.6 + 0.6 * grime + 0.3 * fine);
    alb = mix(alb, vec3(0.08, 0.035, 0.016), smoothstep(0.58, 0.72, fbm(lp * 17.0, 3)) * 0.6);
    rough = 0.36;
  } else if (m == 5){
    alb = vec3(0.11, 0.1, 0.088) * (0.6 + 0.7 * grime) * (1.0 - 0.3 * seam(lp.x, 0.055, 0.003));
    rough = 0.6;
  } else {
    float face = pow(max(dot(n, V), 0.0), 2.0);
    emit += vec3(1.0, 0.88, 0.68) * uSearch * (0.8 + 4.0 * face);
    alb = vec3(0.05);
  }
  float NdL = max(dot(n, uKey), 0.0);
  vec3 col = alb * (vec3(0.56, 0.7, 1.0) * NdL * 0.75 + uSkyAmb * (0.7 + 0.7 * n.y));
  float rim = pow(1.0 - saturate(dot(n, V)), 3.0) * saturate(dot(n, uMoonVis) * 0.7 + 0.4) * (1.0 - 0.75 * smoothstep(0.6, 0.95, n.y));
  col += vec3(0.135, 0.19, 0.31) * rim * (0.6 + 0.8 * fine) * (0.7 + 0.5 * smoothstep(0.55, 1.3, lp.y));
  vec3 h = normalize(V + uMoonVis);
  col += vec3(0.5, 0.62, 0.9) * pow(saturate(dot(n, h)), mix(120.0, 12.0, rough)) * (1.0 - rough) * 0.16;
  h = normalize(V + uKey);
  col += vec3(0.5, 0.62, 0.9) * pow(saturate(dot(n, h)), mix(120.0, 12.0, rough)) * (1.0 - rough) * NdL * 0.3;
  for (int i = 0; i < 6; i++){
    vec3 L = uLamps[i] - vW; float d2 = dot(L, L);
    if (d2 > 16.0) continue;
    float gain = i == 0 ? 1.25 : i == 1 ? 0.34 : i == 2 ? 0.9 : i == 3 ? 0.5 : i == 4 ? 0.3 : 0.62;
    col += alb * lampColour(i) * max(dot(n, L * inversesqrt(d2 + 1e-4)) * 0.75 + 0.25, 0.0) * 0.62 * gain / (0.07 + d2) * smoothstep(16.0, 6.0, d2);
  }
  vec3 Lf = uFlashPos - vW; float d2 = dot(Lf, Lf);
  col += (alb * 1.2 + 0.002) * uFlashCol * saturate(dot(n, Lf * inversesqrt(d2)) * 0.95 + 0.05) / (1.0 + d2 * 0.016) * 0.08;
  col += vec3(0.5, 0.6, 1.0) * uBolt * alb * max(dot(n, vec3(-0.52, 0.13, -0.844)), 0.0) * 2.0;
  col += emit;
  if (m == 0){
    float w = 0.628318530718 * uTime;
    float n1 = vnoise2(vec2(lp.x * 3.1, lp.z * 3.0) + 1.1 * vec2(cos(w * 2.0), sin(w * 2.0)));
    float n2 = vnoise2(vec2(lp.x * 11.0, lp.z * 5.0) + 2.3 * vec2(cos(w * 4.0), sin(w * 4.0)));
    float lap = exp(-sq((vW.y - 0.012 - 0.03 * n1) / 0.016)) * smoothstep(0.48, 0.82, n2 + 0.5 * n1 - 0.2);
    col = mix(col, vec3(0.026, 0.038, 0.06) * (0.7 + 0.8 * n2), lap * 0.75);
  }
  float t = length(vW - uCamPos);
  col = mix(col, uHaze, (1.0 - exp(-max(t - 8.0, 0.0) * 0.0085)) * 0.9);
  o = vec4(col, 1.0);
}`;
  const RIG_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
${SHIP_XF}
uniform float uPixelScale;
out vec2 vSide; out float vCover; out float vDist; out float vLit; out vec3 vAt; flat out float vTone;
void main(){
  vec3 a = shipPoint(aA.xyz), b = shipPoint(aB.xyz);
  vec4 ca = uViewProj * vec4(a, 1.0), cb = uViewProj * vec4(b, 1.0);
  vSide = vec2(0.0); vCover = 0.0; vDist = 1.0; vTone = 1.0; vLit = 0.0; vAt = a;
  if (ca.w < 0.1 || cb.w < 0.1){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = ca.xy / ca.w * 0.5 * uViewport, sb = cb.xy / cb.w * 0.5 * uViewport;
  vec2 d = sb - sa; float len = length(d); d = len > 1e-4 ? d / len : vec2(1.0, 0.0);
  vec4 c = aPos.x < 0.5 ? ca : cb;
  float rpx = aA.w * uShipRot.z * uPixelScale / c.w;
  float half_ = max(rpx, 0.6);
  vec2 off = vec2(-d.y, d.x) * aPos.y * (half_ + 0.8) + d * (aPos.x < 0.5 ? -0.4 : 0.4);
  c.xy += off / (0.5 * uViewport) * c.w;
  gl_Position = c;
  vSide = vec2(aPos.y * (half_ + 0.8), half_);
  vLit = sign(off.x) * min(half_ / 1.2, 1.0);
  vAt = aPos.x < 0.5 ? a : b;
  vCover = saturate(rpx / 0.6);
  vDist = length((aPos.x < 0.5 ? a : b) - uCamPos);
  vTone = aB.w;
}`;
  const RIG_FS = `
uniform vec3 uHaze, uFlashCol;
uniform vec3 uLamps[6];
in vec2 vSide; in float vCover; in float vDist; in float vLit; in vec3 vAt; flat in float vTone;
out vec4 o;
void main(){
  float a = vCover * clamp(vSide.y + 0.5 - abs(vSide.x), 0.0, 1.0);
  if (a < 0.03) discard;
  vec3 col = vec3(0.011, 0.016, 0.027) * vTone + vec3(0.07, 0.095, 0.15) * smoothstep(0.1, 0.9, vLit * vSide.x / max(vSide.y, 0.5)) + uFlashCol * 0.004;
  for (int i = 0; i < 6; i++){
    vec3 L = uLamps[i] - vAt; float d2 = dot(L, L);
    col += (i == 4 ? vec3(1.0, 0.08, 0.05) : vec3(1.0, 0.62, 0.26)) * 0.011 / (0.12 + d2);
  }
  col = mix(col, uHaze, (1.0 - exp(-max(vDist - 8.0, 0.0) * 0.0085)) * 0.9);
  o = vec4(col, a);
}`;

  const PG = { n: [72, 56, 72], cell: 0.18, min: [-6.48, -0.36, -6.48], tx: 8 };
  PG.size = [PG.n[0] * PG.tx, PG.n[1] * Math.ceil(PG.n[2] / PG.tx)];
  const PG_CONST = `
const ivec3 PGN = ivec3(${PG.n.join(', ')});
const int PGTX = ${PG.tx};
const float PGCELL = ${PG.cell.toFixed(4)};
const vec3 PGMIN = vec3(${PG.min.map((x) => x.toFixed(4)).join(', ')});
const vec2 PGSIZE = vec2(${PG.size[0]}.0, ${PG.size[1]}.0);`;
  const PG_READ = `
uniform sampler2D uPGrid;
${PG_CONST}
vec4 pgAt(vec3 p){
  vec3 g = (p - PGMIN) / PGCELL;
  if (any(lessThan(g, vec3(0.5))) || any(greaterThan(g, vec3(PGN) - 0.5))) return vec4(0.0);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf;
  int z0 = int(zf), z1 = min(z0 + 1, PGN.z - 1);
  vec2 a = vec2(ivec2(z0 % PGTX, z0 / PGTX) * PGN.xy) + g.xy;
  vec2 b = vec2(ivec2(z1 % PGTX, z1 / PGTX) * PGN.xy) + g.xy;
  return mix(textureLod(uPGrid, a / PGSIZE, 0.0), textureLod(uPGrid, b / PGSIZE, 0.0), fz);
}`;
  const PG_SPLAT_VS = `
${PG_CONST}
uniform sampler2D uPosAge, uVelLife, uData;
uniform int uWidth;
uniform float uW0;
flat out vec2 vF;
flat out vec2 vB;
flat out float vW;
flat out vec3 vVel;
void main(){
  int i = gl_VertexID >> 1, side = gl_VertexID & 1;
  ivec2 px = ivec2(i % uWidth, i / uWidth);
  vec4 P = texelFetch(uPosAge, px, 0), V = texelFetch(uVelLife, px, 0);
  gl_PointSize = 2.0; vF = vec2(0.0); vB = vec2(0.0); vW = 0.0; vVel = vec3(0.0);
  vec3 g = (P.xyz - PGMIN) / PGCELL;
  if (V.w <= 0.0 || P.w >= V.w || any(lessThan(g, vec3(1.0))) || any(greaterThan(g, vec3(PGN) - 1.0))){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 D = texelFetch(uData, px, 0);
  if (D.x > 6.5 && D.w < 0.5){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf;
  int k = int(zf) + side;
  vec2 b = floor(g.xy - 0.5);
  vec2 tile = vec2(ivec2(k % PGTX, k / PGTX) * PGN.xy);
  vF = g.xy - 0.5 - b; vB = tile + b; vW = (side == 0 ? 1.0 - fz : fz) * uW0; vVel = V.xyz;
  gl_Position = vec4((tile + b + 1.0) / PGSIZE * 2.0 - 1.0, 0.0, 1.0);
}`;
  const PG_SPLAT_FS = `
flat in vec2 vF; flat in vec2 vB; flat in float vW; flat in vec3 vVel;
out vec4 o;
void main(){
  vec2 i = floor(gl_FragCoord.xy) - vB;
  float w = (i.x < 0.5 ? 1.0 - vF.x : vF.x) * (i.y < 0.5 ? 1.0 - vF.y : vF.y) * vW;
  o = vec4(w, vVel * w);
}`;
  const PG_BLUR = `
${PG_CONST}
uniform sampler2D uSrc;
uniform ivec3 uAxis;
out vec4 o;
vec4 at(ivec3 c){
  if (any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, PGN))) return vec4(0.0);
  return texelFetch(uSrc, ivec2(c.z % PGTX, c.z / PGTX) * PGN.xy + c.xy, 0);
}
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  ivec2 t = px / PGN.xy;
  ivec3 c = ivec3(px - t * PGN.xy, t.y * PGTX + t.x);
  if (c.z >= PGN.z){ o = vec4(0.0); return; }
  o = 0.5 * at(c) + 0.25 * (at(c + uAxis) + at(c - uAxis));
}`;

  const JETS_N = 72;
  const JETS = (() => {
    const R = FX.rng(6173), a = [], b = [], c = [];
    const add = (x, z, lx, lz, on, v, rad, dur, y, fray) => { a.push([x, z, lx, lz]); b.push([on, v, rad, dur]); c.push([y, fray, R(), R()]); };
    add(0.34, -0.20, 0.090, -0.08, 0.60, 9.8, 0.085, 0.19, 3.1, 0.035);
    add(0.20, 0.06, 0.035, 0.10, 0.71, 8.7, 0.065, 0.15, 3.0, 0.06);
    add(-0.50, 0.12, -0.170, 0.12, 0.74, 7.7, 0.080, 0.16, 2.9, 0.07);
    add(0.46, -0.10, 0.155, 0.15, 0.93, 8.2, 0.050, 0.11, 3.1, 0.03);
    add(0.95, 0.05, 0.660, 0.12, 0.42, 5.3, 0.110, 0.17, 1.5, 0.11);
    add(-0.62, 0.20, -0.235, -0.25, 0.90, 6.3, 0.055, 0.13, 2.8, 0.05);
    add(0.62, 0.12, 0.250, -0.16, 0.86, 7.0, 0.050, 0.11, 2.9, 0.05);
    add(-0.90, -0.05, -0.560, 0.15, 0.36, 5.6, 0.090, 0.14, 1.6, 0.13);
    while (a.length < JETS_N) {
      const az = R() * TAU, k = R(), lean = 0.04 + 0.62 * k ** 1.35, out = 0.25 + 0.75 * Math.sqrt(k), q = R();
      add(Math.cos(az) * out, Math.sin(az) * out * 0.7, Math.cos(az) * lean + 0.03, Math.sin(az) * lean, 0.24 + 0.92 * R(),
        (4.1 + 4.3 * q * q) * (1 - 0.35 * k), 0.018 + 0.05 * R() ** 2, 0.05 + 0.13 * R(), FX.lerp(2.9, 0.7, k) * (0.75 + 0.4 * R()), 0.02 + 0.12 * R() ** 2);
    }
    const arr = (name, v) => `const vec4 ${name}[${JETS_N}] = vec4[${JETS_N}](${v.map((e) => `vec4(${e.map((x) => x.toFixed(5)).join(',')})`).join(',')});`;
    return [arr('JET_A', a), arr('JET_B', b), arr('JET_C', c)].join('\n');
  })();
  const WATER_UPDATE = `
uniform float uT0;
uniform float uCoh, uPress;
${JETS}
${PG_READ}
vec3 disc(vec2 h, float R){ float a = h.x * TAU, r = sqrt(h.y) * R; return vec3(cos(a) * r, 0.0, sin(a) * r); }
vec4 H4(int a, uint salt){ return hashI4(uvec4(uint(a), salt, 37u, 11u)); }
float spout(vec2 p){ return 0.56 + 0.86 * smoothstep(0.3, 0.7, vnoise(vec3(p * 2.7 + 7.0, 2.3))); }
float dragOf(float size){ return mix(1.7, 0.14, smoothstep(0.12, 0.85, size)); }
vec2 shaftPc(int j, vec4 J){
  float a0 = float(j) * 2.39996 + 0.9 * J.x;
  vec2 pc = j == 0 ? vec2(0.26, -0.08) : vec2(cos(a0), sin(a0)) * (0.22 + 0.68 * sqrt(J.y));
  if (j == 2 || j == 6) pc.y *= 0.32;
  return pc;
}
int columnShaft(float h){ return h < 0.22 ? 0 : 1 + min(int((h - 0.22) / 0.78 * 10.0), 9); }
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  float tau = t - uT0;
  if (life <= 0.0){
    if (tau < 0.0) return;
    float f = (float(id) + 0.5) / float(uCount);
    vec4 h = rnd4(id, 1), g = rnd4(id, 2), k = rnd4(id, 3);
    vec3 gs = (h.xyz + g.xyz + k.xyz) / 3.0 - 0.5;
    float ts = 0.0, kind = 0.0, drag = 0.15, phase = 0.0, size = h.y, span = 11.0, thin = 0.0;
    vec3 p0 = vec3(0.0), v0 = vec3(0.0);
    if (f < 0.11){
      kind = 0.0;
      float a = h.x * TAU;
      float rim = 0.78 + 0.45 * vnoise(vec3(cos(a) * 2.1 + 3.0, sin(a) * 2.1, 0.7));
      float rr = sqrt(h.y) * 2.05 * rim;
      vec2 foot = vec2(cos(a), sin(a)) * rr;
      float lump = vnoise(vec3(foot * 3.6 + 7.0, 1.3)), heap = vnoise(vec3(foot * 1.5 + 2.0, 4.1));
      float v = 5.0 / (1.0 + sq(rr / 1.15)) * max(0.62 + 0.5 * heap + 0.9 * (lump - 0.5), 0.15);
      v *= 0.45 + 0.55 * sqrt(g.z);
      if (g.x > 0.93) v *= 1.2 + 0.4 * g.y;
      v0 = vec3(foot.x * 0.22, v, foot.y * 0.22) + gs * vec3(0.45, 0.25, 0.45);
      p0 = vec3(foot.x, 0.0, foot.y) + gs * vec3(0.07, 0.04, 0.07);
      ts = 0.002 + 0.008 * g.w;
      drag = 1.8 + 1.0 * k.x;
      phase = h.w;
      size = k.y;
    } else if (f < 0.52){
      kind = 1.0;
      float u = g.w;
      int j = columnShaft(h.w);
      vec4 J = H4(j, 11u), J2 = H4(j, 12u), e = rnd4(id, 4);
      vec2 pc = shaftPc(j, J);
      float pr = j == 0 ? 0.42 : j == 1 ? 0.2 : 0.09 + 0.15 * J.z;
      ts = (j == 0 ? 0.12 : 0.08 + 0.32 * J.w * J.w) + (j == 0 ? 0.72 : 0.46) * pow(u, 1.3);
      bool punch = u > 0.86;
      float up_ = (u - 0.86) / 0.14;
      if (punch) ts = 0.4 + 0.3 * J2.z + 0.1 * up_;
      float a = h.x * TAU, rr = sqrt(h.y);
      vec2 foot = pc + vec2(cos(a), sin(a)) * rr * pr * (1.0 + 0.7 * u);
      vec3 q = vec3(foot * 3.1 + 11.0, ts * 7.0);
      float n1 = vnoise(q), n2 = vnoise(q * 2.3 + 7.0);
      float fil = vnoise2(foot * 13.0 + 3.0);
      float top = j == 0 ? 8.7 : j == 1 ? 7.3 : j == 5 ? 6.9 : j < 4 ? mix(5.8, 7.4, J2.x) : j < 8 ? mix(4.2, 6.2, J2.x) : mix(2.8, 4.6, J2.x);
      float sp = punch ? top * (1.04 - 0.3 * up_) * (1.0 - 0.25 * rr) * (0.72 + 0.4 * n1 + 0.2 * n2) * (0.85 + 0.3 * fil)
                       : mix(top, top * 0.42, smoothstep(0.12, 0.9, ts)) * (1.0 - 0.4 * rr) * (0.55 + 0.6 * n1 + 0.35 * n2) * (0.74 + 0.52 * fil);
      float finger = (j == 0 || j == 2 || j == 5) ? smoothstep(0.74, 0.86, fil) * (1.0 - smoothstep(0.3, 0.6, ts)) : 0.0;
      float fq = fract(k.z * 7.0 + h.z);
      sp *= 1.0 + 0.3 * finger * fq * fq * fq;
      vec2 lean = pc * (j == 0 ? 0.0 : 0.12 + 0.22 * J2.y) + (vec2(vnoise(q * 0.6 + 3.1), vnoise(q * 0.6 + 9.7)) - 0.5) * 0.12;
      size = saturate(mix(n2 * 1.7 - 0.35, k.x, 0.5));
      if (e.x > 0.92){ sp *= 1.02 + 0.3 * e.y; size = 0.1 + 0.25 * e.z; }
      float vmax = (9.6 + 1.6 * finger) * (0.85 + 0.3 * e.y);
      float wild = e.x > 0.92 ? 0.46 : 0.04 + 0.1 * smoothstep(0.75, 1.0, sp / vmax);
      vec3 dir = normalize(vec3(lean.x + 0.025, 1.0, lean.y) + (vec3(e.z, 0.5, e.w) - 0.5) * wild);
      float knee = 0.83 * vmax;
      if (sp > knee) sp = knee + 0.32 * vmax * (1.0 - exp(-(sp - knee) / (0.45 * vmax)));
      v0 = dir * sp + gs * 0.12;
      p0 = vec3(foot.x, 0.02, foot.y) + gs * vec3(0.07, 0.05, 0.07);
      drag = dragOf(size) * 0.85;
      if (punch) size *= mix(0.45, 0.85, smoothstep(0.0, 0.5, up_));
      phase = n1 * 2.0;
      if (e.x < 0.06){
        int b = int(e.y * 4.999);
        vec4 B = H4(b, 81u), B2 = H4(b, 82u);
        float az = 0.7 + float(b) * 2.39996 + (B.x - 0.5);
        ts = 0.55 + 0.13 * float(b) + 0.07 * B.y + 0.09 * e.z;
        float th = mix(0.55, 1.05, B.z) + (h.x - 0.5) * 0.55;
        float a = az + (h.y - 0.5) * 0.7;
        vec3 bd = vec3(cos(a) * sin(th), cos(th), sin(a) * sin(th));
        float frag = vnoise(vec3(bd * 7.0 + float(b) * 5.0));
        p0 = vec3(cos(az) * 0.5, 0.5 + 1.7 * B2.x, sin(az) * 0.5) + gs * 0.25;
        v0 = bd * (3.0 + 2.2 * B2.y) * (0.45 + 0.95 * frag * frag + 0.3 * e.w) + vec3(0.0, 0.8, 0.0);
        size = saturate(0.15 + 0.7 * frag * e.w);
        drag = dragOf(size);
      } else if (e.x < 0.26){
        int n_ = min(int(float(${JETS_N}) * pow(e.y, 1.75)), ${JETS_N - 1});
        vec4 A_ = JET_A[n_], B_ = JET_B[n_], C_ = JET_C[n_];
        float u_ = h.y;
        ts = B_.x + B_.w * u_;
        float rr_ = sqrt(h.z) * B_.z * (0.35 + u_);
        float gulp = vnoise(vec3(u_ * 9.0, float(n_) * 7.0, 0.5)) * 0.65 + vnoise(vec3(u_ * 27.0, float(n_) * 3.0, 4.5)) * 0.35;
        float sp = B_.y * (1.0 - 0.46 * u_) * (0.84 + 0.32 * gulp) * (1.0 + 0.05 * e.w);
        vec3 dir = normalize(vec3(A_.z, 1.0, A_.w) + (vec3(e.z, 0.5, e.w) - 0.5) * 2.0 * C_.y * (0.35 + u_));
        p0 = vec3(A_.x + cos(h.x * TAU) * rr_, C_.x + 0.4 * e.z, A_.y + sin(h.x * TAU) * rr_);
        v0 = dir * sp;
        size = saturate(0.1 + 0.4 * u_ + 0.3 * (k.x - 0.5));
        drag = 0.44 + 0.3 * C_.z;
        phase = h.w;
        span = 10.5;
        if (n_ > 7 || h.w < 0.7) thin = 0.25;
      }
    } else if (f < 0.69){
      kind = 2.0;
      int j = int(h.w * 13.0);
      vec4 J = H4(j, 21u), J2 = H4(j, 22u);
      float u = g.w;
      ts = 0.05 + 0.2 * J.w + 0.65 * u;
      float th = 0.34 + 0.48 * J.x, a = (float(j) + 0.85 * J.y) / 13.0 * TAU;
      if (j == 8) a += 0.9;
      vec3 q = vec3(float(j) * 7.3 + 0.5, u * 11.0, 0.5);
      float n1 = vnoise(q), n2 = vnoise(q + 4.0), n3 = vnoise(q + 8.0);
      float sp = mix(3.0, 6.0, J.z * J.z) * (1.0 - 0.3 * u) * (0.55 + 0.9 * n1) * (0.7 + 0.6 * J2.y * J2.y + 0.12 * J2.w);
      vec3 dir = normalize(vec3(sin(th) * cos(a), cos(th), sin(th) * sin(a)) + (vec3(n2, 0.5, n3) - 0.5) * 0.35);
      p0 = vec3(cos(a), 0.0, sin(a)) * (0.3 + 0.45 * J2.x) + gs * (0.14 + 0.3 * (1.0 - u)) * vec3(1.0, 0.5, 1.0);
      v0 = (dir * sp + gs * (0.12 + 0.5 * u) + (rnd4(id, 5).xyz - 0.5) * 1.4 * (1.0 - smoothstep(0.0, 0.14, u))) * mix(1.0, spout(p0.xz), 0.5);
      size = saturate(mix(n1 * 1.5 - 0.25, k.x, 0.5));
      drag = dragOf(size) * 0.85;
      size *= mix(0.55, 1.0, smoothstep(0.0, 0.3, u));
      phase = J2.z;
    } else if (f < 0.83){
      kind = 3.0;
      int b = int(h.w * 15.0);
      vec4 B = H4(b, 31u), B2 = H4(b, 32u);
      float az = (float(b) + 1.3 * B.x) / 15.0 * TAU;
      float th = 0.45 + 0.55 * B.y;
      float u = g.x, v = g.y;
      float a = az + (u - 0.5) * (0.2 + 0.5 * B.z);
      float fing = vnoise(vec3(u * 7.0, float(b) * 3.7, 0.5)) * 0.62 + vnoise(vec3(u * 19.0, float(b), 1.5)) * 0.38;
      float sp = (1.5 + 2.6 * B2.x * B2.x) * (0.3 + 1.2 * fing * fing) * (0.42 + 0.58 * pow(v, 0.6));
      ts = 0.04 + 0.85 * B2.y * B2.y + 0.12 * (1.0 - v);
      vec3 dir = vec3(cos(a) * sin(th), cos(th), sin(a) * sin(th));
      float a0 = az + (u - 0.5) * 0.9;
      p0 = vec3(cos(a0), 0.0, sin(a0)) * (0.45 + 0.55 * B2.z) + gs * 0.05;
      v0 = (dir * sp + gs * 0.12) * spout(p0.xz);
      size = saturate(0.05 + 0.6 * fing + 0.35 * k.x);
      drag = dragOf(size) + 0.15;
      phase = B2.w;
    } else if (f < 0.89){
      kind = 4.0;
      int c = int(h.w * 90.0);
      vec4 C = H4(c, 41u), C2 = H4(c, 42u);
      float th = 0.15 + 0.6 * C.x, a = C.y * TAU;
      vec3 dir = vec3(sin(th) * cos(a), cos(th), sin(th) * sin(a));
      float sp = 2.4 + 2.4 * C.z;
      ts = 0.08 + 0.55 * C.w;
      float u = pow(g.w, 1.3);
      p0 = disc(C2.xy, 0.6) + gs * 0.18;
      v0 = dir * sp * (1.06 - 0.6 * u) + gs * (0.2 + 0.6 * u);
      drag = 0.22 + 0.55 * u;
      phase = C2.z;
      size = saturate(1.0 - u);
    } else if (f < 0.94){
      kind = 5.0;
      float u = g.w;
      ts = 1.45 + 0.3 * u;
      float a = h.x * TAU;
      float rr = sqrt(h.y) * (0.3 + 0.5 * vnoise(vec3(u * 7.0, a * 0.8, 2.0)));
      vec2 foot = vec2(cos(a), sin(a)) * rr;
      float n1 = vnoise(vec3(foot * 5.0 + 3.0, u * 8.0));
      float sp = mix(7.4, 3.8, u) * (0.7 + 0.6 * n1) * (1.0 - 0.3 * sq(rr / 0.45));
      vec3 dir = normalize(vec3(foot.x * 0.22 + 0.07, 1.0, foot.y * 0.22));
      float tip = 1.0 - smoothstep(0.0, 0.3, u);
      v0 = dir * sp + gs * (0.75 + 1.7 * tip);
      v0.xz += (vec2(vnoise(vec3(u * 4.3, 1.7, 5.0)), vnoise(vec3(u * 4.3, 8.1, 2.0))) - 0.5) * 2.8;
      if (k.y < 0.65) thin = 0.25;
      p0 = vec3(0.3, 0.03, -0.15) + vec3(foot.x, 0.0, foot.y) + gs * 0.08;
      size = saturate(0.1 + 0.75 * n1 + 0.2 * k.x);
      if (f > 0.91){
        ts = 4.45 + 0.55 * u;
        int sd_ = int(h.w * 41.0); vec4 S = H4(sd_, 91u);
        float a5 = float(sd_) * 2.39996 + S.x, th5 = 0.1 + 0.75 * S.y;
        vec3 d5 = vec3(sin(th5) * cos(a5), cos(th5), sin(th5) * sin(a5));
        float n3 = vnoise(vec3(foot * 14.0 + float(sd_) * 5.0, u * 9.0));
        v0 = d5 * mix(3.4, 1.2, u) * (0.25 + 0.85 * S.z * S.z) * (0.6 + 0.8 * n3) + gs * (0.6 + 0.9 * tip);
        p0 = vec3(-0.15, 0.03, 0.1) + vec3(cos(a5), 0.0, sin(a5)) * 1.5 * sqrt(S.w) + gs * 0.3;
        thin = 0.25;
        size = saturate(0.1 + 0.55 * n3 * n3 + 0.15 * k.x);
      }
      drag = dragOf(size);
      phase = h.z;
    } else if (f < 0.99){
      kind = 7.0;
      int l = int(h.w * 5.0);
      vec4 L = H4(l, 71u);
      float az = (float(l) + 0.9 * L.x) * TAU / 5.0 + (h.x - 0.5) * (0.5 + 0.6 * L.y);
      float big = 0.4 + 0.6 * L.z;
      float u = g.w;
      ts = 0.12 + 1.55 * pow(u, 1.25) + 0.2 * L.w;
      float out_ = (0.8 + 2.3 * big * g.x) * (1.0 - 0.3 * u);
      float up = 0.3 + 2.2 * big * g.y * g.y * (1.0 - 0.45 * u);
      p0 = vec3(cos(az), 0.0, sin(az)) * (0.45 + 0.9 * h.y) + gs * vec3(0.22, 0.05, 0.22);
      v0 = vec3(cos(az) * out_, up, sin(az) * out_) + gs * vec3(0.55, 0.35, 0.55);
      size = saturate(0.35 + 0.65 * vnoise(vec3(az * 3.0, u * 9.0, float(l))) + 0.3 * (k.x - 0.5));
      drag = 0.6 + 0.5 * k.y;
      phase = h.z;
    } else {
      kind = 6.0;
      int c = int(h.w * 110.0);
      vec4 C = H4(c, 61u);
      float th = 0.08 + 0.8 * C.x, a = C.y * TAU;
      vec3 dir = vec3(sin(th) * cos(a), cos(th), sin(th) * sin(a));
      float u = g.w;
      ts = 0.1 + 0.7 * C.z + 0.05 * u;
      p0 = disc(C.zw, 0.6) + vec3(0.0, 0.2, 0.0) + gs * 0.05;
      v0 = dir * (2.4 + 3.4 * C.w) * (1.0 - 0.2 * u) + gs * (0.04 + 0.2 * u);
      drag = 0.24;
      phase = C.x * 7.0;
      size = 1.0 - u;
    }
    if (kind > 0.5 && kind < 5.5){
      ivec3 cell = ivec3(floor(vec3(p0.x * 6.0, ts * 15.0, p0.z * 6.0))) + 512;
      vec4 G = hashI4(uvec4(uvec3(cell), uint(kind) + 90u));
      v0 += (G.xyz - 0.5) * vec3(0.38, 0.28, 0.38);
      size = saturate(size * mix(0.55, 1.5, G.w * G.w));
      drag = drag * mix(1.18, 0.82, G.w);
      if ((kind < 1.5 || kind > 4.5) && G.x < 0.16) phase = -1.0;
    }
    if (tau >= ts && tau < ts + dt * 1.5){
      float lead = tau - ts;
      pos = p0 + v0 * lead; vel = v0; age = lead; life = span;
      data = vec4(kind + (phase < 0.0 ? 0.49 : 0.45 * fract(phase)), size, drag, thin);
    }
    return;
  }
  if (age >= life){ if (data.w >= 10.0) data.w = 2.0; return; }
  float drag = data.z;
  float kk = floor(data.x + 0.02);
  vec3 air = vec3(0.34 + 0.45 * smoothstep(1.0, 6.0, pos.y), 0.0, 0.07);
  float dens = 0.0;
  float grip = life > 10.2 && life < 10.7 ? 0.15 : 1.0;
  if (data.w > 0.2 && data.w < 0.5) grip *= mix(1.0, 0.25, smoothstep(1.9, 2.6, tau));
  if (kk < 5.5 || kk > 6.5 && data.w > 0.5){
    vec4 pg = pgAt(pos);
    dens = pg.r;
    if (pg.r > 0.03){
      vec3 ubar = pg.gba / pg.r;
      float S = smoothstep(0.4, 4.0, pg.r);
      air = mix(air, ubar, 0.8 * S * grip);
      vel += (ubar - vel) * (1.0 - exp(-uCoh * S * dt * grip));
      if (age > 0.07 && tau < 2.0 && kk != 5.0 && grip > 0.5){
        vec3 gr = vec3(pgAt(pos + vec3(PGCELL, 0.0, 0.0)).r - pgAt(pos - vec3(PGCELL, 0.0, 0.0)).r,
                       pgAt(pos + vec3(0.0, PGCELL, 0.0)).r - pgAt(pos - vec3(0.0, PGCELL, 0.0)).r,
                       pgAt(pos + vec3(0.0, 0.0, PGCELL)).r - pgAt(pos - vec3(0.0, 0.0, PGCELL)).r) / (2.0 * PGCELL);
        vec3 acc = -uPress * gr / (pg.r + 1.5);
        float al = length(acc);
        if (al > 5.0) acc *= 5.0 / al;
        vel += acc * dt * (1.0 - smoothstep(1.2, 2.0, tau));
      }
    }
  }
  bool flung = kk > 1.5 && kk < 4.5 || kk > 5.5 && kk < 6.5;
  if (age > (flung ? 0.25 : 0.9) && data.w < 0.2 && (kk < 5.5 || kk > 5.5 && kk < 6.5)){
    float h = rnd4(id, 9).x;
    float lone = 1.0 - smoothstep(flung ? 2.0 : 1.2, flung ? 7.0 : 4.5, dens);
    float torn_ = flung ? smoothstep(0.25, 1.1, age) * lone + 0.75 * smoothstep(2.3, 3.6, age)
                        : smoothstep(0.9, 2.2, age) * lone + 0.7 * smoothstep(2.9, 4.3, age);
    if (life > 10.2 && life < 10.7 && h < smoothstep(0.4, 1.1, age)) data.w = 0.25;
    else if (h < torn_) data.w = 0.25;
    else if (!flung && h < 0.93 * smoothstep(1.9, 2.75, tau + 0.25 * (rnd4(id, 10).y - 0.5))) data.w = 0.27;
    else if (kk > 1.5 && kk < 2.5 && h < 0.95 * smoothstep(2.0, 2.7, tau + 0.25 * (rnd4(id, 10).y - 0.5))) data.w = 0.27;
    if (data.w < 0.2){
      float tj = tau + 0.25 * (rnd4(id, 10).y - 0.5);
      int sh = kk > 0.5 && kk < 1.5 ? columnShaft(rnd4(id, 1).w) : -1;
      bool jet6 = kk > 1.5 && kk < 2.5 && int(rnd4(id, 1).w * 13.0) == 6;
      if (sh == 4 && h < smoothstep(1.8, 2.4, tj) || sh == 9 && h < smoothstep(1.2, 1.5, tj) || jet6 && h < smoothstep(1.0, 1.35, tj)) data.w = 0.27;
      if (sh == 9 && data.w > 0.2) vel += (rnd4(id, 12).xyz - 0.5) * 1.2;
    }
  }
  float kd = drag * mix(1.0, 0.35, smoothstep(0.0, 1.0, -vel.y));
  float grav = 1.5 * (kk > 4.5 && kk < 5.5 ? 2.6 : 1.0);
  bool rope = fract(data.x) > 0.47 && vel.y < 0.0 && tau < 4.4;
  if (kk > 0.5 && kk < 1.5){
    int j = columnShaft(rnd4(id, 1).w);
    vec4 J3 = H4(j, 13u);
    grav = mix(1.5, mix(1.15, 1.95, J3.x), smoothstep(0.2, -0.8, vel.y));
    float down = smoothstep(-0.25, 0.4, tau - (2.5 + 1.2 * J3.y)) * smoothstep(0.5, -0.4, vel.y);
    kd *= 1.0 - 0.45 * down * smoothstep(0.25, 0.6, data.y);
  }
  vel.y -= grav * dt;
  vel += (air - vel) * (1.0 - exp(-kd * dt));
  float chaos = smoothstep(0.12, 1.1, age) * (rope ? 0.3 : 1.0);
  float shear = 0.3 + 0.7 * smoothstep(0.5, 4.0, length(vel));
  vec3 flow = vec3(0.0, -t * 0.85, 0.0);
  vel += curlT(pos * 0.34 + flow * 0.34 + 0.19) * (0.5 + drag * 0.55) * shear * (0.35 + 0.65 * chaos) * dt;
  vel += curlT(pos * 1.1 + flow * 0.8 + fract(data.x) * 0.9) * (0.4 + drag * 0.8) * chaos * (1.0 - 0.6 * smoothstep(0.0, 2.0, -vel.y)) * dt;
  float torn = smoothstep(1.4, 2.8, age) * (rope ? 0.0 : 1.0);
  if (torn > 0.0) vel += curlT(pos * 1.05 + data.y * 2.1 + vec3(0.0, t * 0.23, 0.31)) * 0.3 * torn * (1.0 - 0.7 * smoothstep(0.66, 0.84, data.y)) * dt;
  float falling = smoothstep(0.2, 1.4, -vel.y) * smoothstep(1.6, 2.6, age);
  if (falling > 0.0 && pos.y > 0.3){
    vec2 c = pos.xz * 1.7 + vec2(13.0, 5.0) + vec2(0.0, tau * 0.12);
    vec2 g_ = vec2(vnoise2(c + vec2(0.12, 0.0)) - vnoise2(c - vec2(0.12, 0.0)), vnoise2(c + vec2(0.0, 0.12)) - vnoise2(c - vec2(0.0, 0.12)));
    vel.xz += g_ * 4.2 * falling * dt;
  }
  if (age > 1.6 && !rope) vel.xz += (rnd4(id, 31).xy - 0.5) * 0.8 * smoothstep(1.6, 3.6, age) * dt;
  pos += vel * dt;
  if (pos.y < -0.05 && vel.y < 0.0){
    vec4 h = rnd4(id, 7);
    float lobe_ = smoothstep(0.3, 0.7, vnoise2(pos.xz * 0.85 + 7.0));
    if (data.w < 0.28 && kk > 0.5 && (kk < 5.5 || kk > 6.5) && vel.y < -1.2 && h.x < 0.28 + 0.5 * lobe_){
      vec3 c = hashI3(ivec3(int(floor(pos.x * 1.7)) + 50, int(floor(pos.z * 1.7)) + 50, 91));
      float hit = min(-vel.y, 5.0);
      vec4 h2 = rnd4(id, 8);
      float up = hit * (0.1 + 0.36 * c.x * c.x) * (0.25 + 1.2 * h2.x * h2.x); up = 2.6 * (1.0 - exp(-up / 2.6));
      vec2 out_ = normalize(pos.xz + vec2(1e-3)) * hit * (0.02 + 0.13 * c.y * c.y);
      vel = vec3((c.y - 0.5) * 1.5 + vel.x * 0.25 + out_.x + (h.y - 0.5) * 1.5, up, (c.z - 0.5) * 1.5 + vel.z * 0.25 + out_.y + (h.z - 0.5) * 1.5);
      pos.xz += (h2.yz - 0.5) * 0.3; pos.y = -0.03 + up * dt * h2.w; age = 0.0; life = 0.35 + 0.8 * h.z;
      data = vec4(7.0 + 0.45 * c.x, data.y, 0.8, rnd4(id, 11).x < 0.88 ? 0.3 : 1.0);
    } else if (data.w < 0.5 && kk < 0.5 && vel.y < -1.1 && h.x < 0.2){
      vel = vec3(vel.x * 0.35 + (h.y - 0.5) * 1.3, -vel.y * (0.1 + 0.28 * h.w * h.w), vel.z * 0.35 + (h.z - 0.5) * 1.3);
      pos.y = -0.04; age = 0.0; life = 0.45 + 0.8 * h.z; data.w = 1.0; data.z = 0.7;
    } else {
      data.w = 10.0; age = life;
    }
  }
}`;

  const HIDDEN_LOOK = `
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){ size = 0.0; }`;

  const KIND = `
float kindOf(vec4 D){ return floor(D.x + 0.02); }
float kindSize(vec4 D){
  float k = kindOf(D);
  float s = k < 0.5 ? 0.96 : k < 1.5 ? 1.12 : k < 2.5 ? 0.88 : k < 3.5 ? 0.7 : k < 4.5 ? 0.75 : k < 5.5 ? 0.86 : k < 6.5 ? 0.85 : 0.64;
  float y = D.y;
  return s * (0.55 + 0.35 * y + 0.6 * y * y * y * y);
}
float kindAer(vec4 D){
  float k = kindOf(D);
  return k < 0.5 ? 0.98 : k < 1.5 ? 0.86 : k < 2.5 ? 0.72 : k < 3.5 ? 0.42 : k < 4.5 ? 0.66 : k < 5.5 ? 0.85 : k < 6.5 ? 0.08 : 0.82;
}
`;

  const LMAP_VS = `
#include <common>
uniform sampler2D uPosAge, uVelLife, uData;
uniform int uWidth;
uniform vec3 uAX, uAY, uAZ, uC;
uniform float uHalf, uPointPx, uRes, uRadius;
flat out float vZ;
flat out float vW;
${KIND}
void main(){
  ivec2 px = ivec2(gl_VertexID % uWidth, gl_VertexID / uWidth);
  vec4 P = texelFetch(uPosAge, px, 0), V = texelFetch(uVelLife, px, 0), D = texelFetch(uData, px, 0);
  gl_PointSize = uPointPx;
  if (V.w <= 0.0 || P.w >= V.w || P.y < -0.1){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 d = P.xyz - uC;
  vZ = dot(d, uAZ);
  float s = uRadius * kindSize(D);
  float texel = 2.0 * uHalf / uRes;
  vW = min(3.14159 * s * s / (texel * texel * 0.785 * uPointPx * uPointPx), 3.0);
  gl_Position = vec4(dot(d, uAX) / uHalf, dot(d, uAY) / uHalf, vZ / 30.0, 1.0);
}`;
  const LMAP_Z = `
flat in float vZ; flat in float vW;
out vec4 o;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0; if (dot(q, q) > 1.0) discard;
  o = vec4(vZ, 0.0, 0.0, 1.0);
}`;
  const LMAP_OP = `
uniform sampler2D uZ0;
flat in float vZ; flat in float vW;
out vec4 o;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0; if (dot(q, q) > 1.0) discard;
  float u = vZ - texelFetch(uZ0, ivec2(gl_FragCoord.xy), 0).r;
  o = vW * vec4(step(u, 0.15), step(u, 0.5), step(u, 1.3), 1.0);
}`;

  const IMP_VS = `
#include <common>
#include <camera>
uniform sampler2D uPosAge, uVelLife, uData;
uniform int uWidth;
uniform float uPixelScale, uShutter, uRadius, uRScale, uLag, uTau;
uniform vec3 uFwd;
out vec2 vLocal;
flat out float vLen;
flat out float vRpx;
flat out float vR;
flat out float vZ;
flat out vec3 vVel;
flat out vec3 vInfo;
flat out float vSpread;
${KIND}
void main(){
  int id = gl_InstanceID;
  ivec2 px = ivec2(id % uWidth, id / uWidth);
  vec4 P = texelFetch(uPosAge, px, 0), V = texelFetch(uVelLife, px, 0), D = texelFetch(uData, px, 0);
  float age = P.w, life = V.w;
  vLocal = vec2(0.0); vLen = 0.0; vRpx = 1.0; vR = 0.0; vZ = 1.0; vVel = vec3(0.0); vInfo = vec3(0.0); vSpread = 1.0;
  if (life <= 0.0 || age >= life || P.y < -0.12 || (D.w > 0.2 && D.w < 0.5)){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float knd = kindOf(D);
  float grow = smoothstep(0.0, 0.07, age);
  float old = smoothstep(2.8, 4.8, age);
  float heavy = knd > 0.5 && knd < 1.5 ? smoothstep(0.66, 0.84, D.y) : 0.0;
  float torn = max(0.46 + 0.5 * pow(fract(D.y * 3.7), 3.0) + 0.1 * heavy, 0.82 * step(0.62, D.y));
  float r = uRadius * kindSize(D) * (0.5 + 0.5 * grow) * uRScale * mix(1.0, torn, old);
  r *= 1.0 - smoothstep(4.6, 6.0, age) * smoothstep(0.8, 2.0, P.y);
  r *= 1.0 - smoothstep(6.4, 7.3, uTau) * smoothstep(0.6, 1.6, P.y);
  r *= 1.0 - (0.4 + 0.35 * fract(D.y * 19.3)) * smoothstep(3.9, 5.4, uTau) * smoothstep(0.7, 1.8, P.y);
  if (knd > 4.5 && knd < 5.5 && uTau - age > 4.0) r *= 1.0 - smoothstep(2.0, 3.2, age);
  if (knd < 0.5) r *= 1.0 + 0.45 * (1.0 - smoothstep(0.2, 0.7, age));
  r *= 1.0 + 0.7 * pow(fract(D.y * 5.3), 3.0) * smoothstep(0.0, 0.1, age) * (1.0 - smoothstep(0.08, 0.6, age));
  float spd = length(V.xyz);
  vec3 vdir = spd > 1e-3 ? V.xyz / spd : vec3(0.0, 1.0, 0.0);
  vdir = normalize(vdir + (vec3(fract(D.y * 13.1), fract(D.y * 29.7), fract(D.y * 47.3)) - 0.5) * 0.16);
  float expo = uShutter;
  float lig = (knd < 1.5 ? 2.0 : 3.2) * r * (1.0 - smoothstep(0.3, 1.0, age)) * grow;
  bool flung = knd > 1.5 && knd < 3.5;
  float young = 1.0 - smoothstep(0.5, 1.2, age);
  float len3 = max(min(spd * expo * (1.0 + 0.9 * smoothstep(1.6, 3.0, age) + (flung ? 1.2 : 0.0)), (flung ? 10.0 + young : 6.0 + young) * r), lig);
  vec3 head = P.xyz + V.xyz * uLag, tail = head - vdir * len3;
  vec4 ch = uViewProj * vec4(head, 1.0), ct = uViewProj * vec4(tail, 1.0);
  if (ch.w < 0.3){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (ct.w < 0.3) ct = ch;
  vec2 sh = (ch.xy / ch.w * 0.5 + 0.5) * uViewport, st = (ct.xy / ct.w * 0.5 + 0.5) * uViewport;
  r *= mix(1.0, 0.82, smoothstep(3.8, 6.5, spd));
  float rpx = max(r * uPixelScale / ch.w, 0.7);
  vec2 d = sh - st; float len = length(d);
  vec2 ax = len > 1e-3 ? d / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  float ext = rpx + 1.0;
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext, ext, corner.y));
  vec2 sp = st + ax * local.x + ay * local.y;
  gl_Position = vec4((sp / uViewport * 2.0 - 1.0) * ch.w, ch.z, ch.w);
  vLocal = local; vLen = len; vRpx = rpx; vR = r; vZ = dot(head - uCamPos, uFwd);
  vVel = V.xyz;
  float base = kindAer(D);
  float aer = mix(base * (knd > 4.5 ? 1.0 : 0.3), base, smoothstep(0.15, 1.5, age)) + 0.34 * smoothstep(1.2, 3.0, age);
  float fall = smoothstep(1.2, 2.7, age) * smoothstep(0.7, -0.6, V.y);
  if (knd > 4.5 && knd < 5.5) fall = max(fall, 0.42 * smoothstep(0.05, 0.5, age));
  vInfo = vec3(aer, fall, 0.0);
  vSpread = 2.0 * rpx / (2.0 * rpx + len * 0.55) * (1.0 - 0.22 * smoothstep(1.6, 3.5, age) * (1.0 - 0.35 * heavy));
}`;
  const IMP_COMMON = `
uniform sampler2D uSceneDepth;
uniform float uNear, uFar, uDScale;
in vec2 vLocal;
flat in float vLen;
flat in float vRpx;
flat in float vR;
flat in float vZ;
flat in vec3 vVel;
flat in vec3 vInfo;
flat in float vSpread;
float sceneZ(){
  float d = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy * uDScale), 0).r;
  float z = d * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}
float capsuleQ(out float taper){
  float h = vLen > 1e-3 ? clamp(vLocal.x / vLen, 0.0, 1.0) : 1.0;
  taper = mix(1.0, mix(0.38, 1.0, h), smoothstep(0.6, 2.2, vLen / vRpx));
  float dx = vLocal.x - clamp(vLocal.x, 0.0, vLen);
  float r = vRpx * taper;
  return (dx * dx + vLocal.y * vLocal.y) / (r * r);
}
`;
  const IMP_DEPTH = `
${IMP_COMMON}
out vec4 o;
void main(){
  float taper;
  float q = capsuleQ(taper); if (q > 1.0) discard;
  float z = vZ - sqrt(1.0 - q) * vR * taper;
  if (z > sceneZ() + 0.03) discard;
  gl_FragDepth = clamp(z / 120.0, 0.0, 1.0);
  o = vec4(z, 0.0, 0.0, 1.0);
}`;
  const IMP_THICK = `
${IMP_COMMON}
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
void main(){
  float taper;
  float q = capsuleQ(taper); if (q > 1.0) discard;
  if (vZ > sceneZ() + 0.05) discard;
  float s = sqrt(1.0 - q);
  float w = s * vSpread;
  o0 = vec4(2.0 * s * vR * taper * vSpread, vInfo.x * w, vInfo.y * w, w);
  o1 = vec4(vVel * w, vInfo.z * w);
}`;

  const NRF = `
uniform sampler2D uZ;
uniform ivec2 uDir;
uniform float uPixelScale, uWorldR, uKScale;
out vec4 o;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  float zi = texelFetch(uZ, p, 0).r;
  if (zi > 1e4){ o = vec4(zi, 0.0, 0.0, 1.0); return; }
  ivec2 lim = textureSize(uZ, 0) - 1;
  float Kf = clamp(uKScale * uPixelScale * uWorldR / zi, 1.0, 22.0);
  int K = int(ceil(Kf));
  float sigma = Kf * 0.45 + 0.5;
  float delta = uWorldR * 11.0, mu = uWorldR * 1.0;
  float lo = zi - delta, hi = zi + delta;
  float sum = zi, wsum = 1.0;
  for (int i = 1; i <= K; i++){
    float w = exp(-float(i * i) / (2.0 * sigma * sigma)) * min(Kf - float(i - 1), 1.0);
    float za = texelFetch(uZ, clamp(p + uDir * i, ivec2(0), lim), 0).r;
    float zb = texelFetch(uZ, clamp(p - uDir * i, ivec2(0), lim), 0).r;
    float keep = smoothstep(lo - 2.0 * mu, lo, min(za, zb));
    if (keep <= 0.0) continue;
    float fa = smoothstep(hi - mu, hi + 2.0 * mu, za), fb = smoothstep(hi - mu, hi + 2.0 * mu, zb);
    float ga = keep * (1.0 - fa), gb = keep * (1.0 - fb);
    lo = min(lo, min(mix(lo, za - delta, ga), mix(lo, zb - delta, gb)));
    hi = max(hi, max(mix(hi, za + delta, ga), mix(hi, zb + delta, gb)));
    za = fa < 1.0 ? mix(za, zi + mu, fa) : zi + mu;
    zb = fb < 1.0 ? mix(zb, zi + mu, fb) : zi + mu;
    w *= keep;
    sum += (za + zb) * w; wsum += 2.0 * w;
  }
  o = vec4(sum / wsum, 0.0, 0.0, 1.0);
}`;

  const COPY = `
uniform sampler2D uSrc;
out vec4 o;
void main(){ o = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0); }`;

  const BLUR = `
uniform sampler2D uSrc;
uniform vec2 uDir;
out vec4 o;
void main(){
  vec2 res = vec2(textureSize(uSrc, 0));
  vec2 uv = gl_FragCoord.xy / res, st = uDir / res;
  vec4 s = vec4(0.0); float w = 0.0;
  for (int i = -7; i <= 7; i++){
    float g = exp(-float(i * i) / 20.0);
    s += textureLod(uSrc, uv + st * float(i), 0.0) * g; w += g;
  }
  o = s / w;
}`;

  const AO_PREP = `
uniform sampler2D uZ;
uniform float uZRef;
out vec4 o;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy) * 2, lim = textureSize(uZ, 0) - 1;
  float s = 0.0, w = 0.0;
  for (int i = 0; i < 4; i++){
    float z = texelFetch(uZ, min(p + ivec2(i & 1, i >> 1), lim), 0).r;
    if (z < 1e4){ s += z - uZRef; w += 1.0; }
  }
  o = vec4(s * 0.25, w * 0.25, 0.0, 1.0);
}`;

  const FLATTEN = `
uniform sampler2D uZ, uAoNear, uAoFar, uT0s;
uniform float uZRef;
out vec4 o;
void main(){
  float z = texelFetch(uZ, ivec2(gl_FragCoord.xy), 0).r;
  if (z < 1e4){
    vec2 uv = gl_FragCoord.xy / vec2(textureSize(uZ, 0));
    vec2 zn = textureLod(uAoNear, uv, 0.0).rg;
    if (zn.g > 0.02){
      float cn = z - uZRef - zn.r / zn.g;
      float ahead = smoothstep(0.08, 0.45, -cn) * smoothstep(0.15, 0.6, zn.g);
      z -= min(cn, 0.0) * ahead * smoothstep(0.12, 0.55, textureLod(uT0s, uv, 0.0).r);
    }
    if (zn.g > 0.02){
      float cs = z - uZRef - zn.r / zn.g;
      z -= cs * 0.75 * smoothstep(0.45, 1.0, textureLod(uT0s, uv, 0.0).r) * smoothstep(0.3, 0.65, zn.g) * (1.0 - smoothstep(0.18, 0.45, abs(cs)));
    }
    vec2 zf = textureLod(uAoFar, uv, 0.0).rg;
    if (zf.g > 0.05){
      float cf = z - uZRef - zf.r / zf.g;
      z -= min(cf + 0.16, 0.0) * 0.8 * smoothstep(0.45, 1.0, textureLod(uT0s, uv, 0.0).r) * smoothstep(0.3, 0.65, zf.g);
    }
  }
  o = vec4(z, 0.0, 0.0, 1.0);
}`;

  const MEND = `
uniform sampler2D uSrc, uT0s, uAoFar, uSceneDepth;
uniform float uAmt, uZRef, uNear, uFar, uRad;
uniform vec2 uCtr;
out vec4 o;
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec2 spot(vec2 fc, vec2 res, out vec3 fill){
  vec2 uv = fc / res;
  fill = vec3(0.0);
  float k = 1.0 - smoothstep(0.7, 1.0, length(fc - uCtr) / uRad);
  vec2 zf = textureLod(uAoFar, uv, 0.0).rg;
  k *= smoothstep(0.55, 0.8, zf.g) * (1.0 - smoothstep(0.7, 1.4, textureLod(uT0s, uv, 0.0).r));
  if (k <= 0.0) return vec2(0.0);
  float sd = texelFetch(uSceneDepth, ivec2(fc), 0).r * 2.0 - 1.0;
  if (2.0 * uNear * uFar / (uFar + uNear - sd * (uFar - uNear)) < uZRef + zf.r / zf.g + 0.5) return vec2(0.0);
  float c = lum(textureLod(uSrc, uv, 0.0).rgb), shut = 0.0;
  for (int i = 0; i < 16; i++){
    float a = float(i) * 0.3927, r = (i & 1) == 0 ? 0.03 : 0.042;
    vec3 s = textureLod(uSrc, uv + vec2(cos(a), sin(a)) * r * res.y / res, 0.0).rgb;
    float w = smoothstep(1.06, 1.25, lum(s) / max(c, 1e-4));
    fill += s * w;
    shut += w;
  }
  fill /= max(shut, 1e-3);
  return vec2(k, shut);
}
void main(){
  vec2 res = vec2(textureSize(uSrc, 0));
  o = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0);
  vec3 fill;
  vec2 s = spot(gl_FragCoord.xy, res, fill);
  o.rgb = mix(o.rgb, fill, s.x * smoothstep(10.0, 13.5, s.y) * uAmt * 0.85);
}`;

  const COMPOSITE = `
#include <common>
#include <camera>
#include <noise>
#include <noisetex>
#include <color>
#include <waterheight>
${EVENTS}
${DEEP}
uniform sampler2D uBg, uBgDepth, uZs, uT0s, uT1s, uBlurT, uAoNear, uAoFar;
uniform vec3 uFwd, uKey, uMoonVis, uSkyAmb, uFlashCol, uFlashPos, uMoonCol;
uniform vec3 uLampPos, uLampAim;
uniform float uTime, uTau, uSearch, uColumn, uBolt, uNear, uFar, uPixelScale, uZRef;
out vec4 o;
${LAMP}
${ROPES}
float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-3), 1.5)); }
vec4 smoothTex(sampler2D s, vec2 uv){
  vec2 res = vec2(textureSize(s, 0)), st = uv * res - 0.5, i = floor(st), f = st - i;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0, w3 = f3 / 6.0;
  vec2 g0 = w0 + w1, g1 = 1.0 - g0;
  vec2 h0 = (i - 0.5 + w1 / g0) / res, h1 = (i + 1.5 + w3 / g1) / res;
  return g0.y * (g0.x * textureLod(s, h0, 0.0) + g1.x * textureLod(s, vec2(h1.x, h0.y), 0.0))
       + g1.y * (g0.x * textureLod(s, vec2(h0.x, h1.y), 0.0) + g1.x * textureLod(s, h1, 0.0));
}
vec3 posAt(ivec2 q, float z){
  vec3 rd = rayDir(vec2(q) + 0.5);
  return uCamPos + rd * (z / dot(rd, uFwd));
}
float zAt(ivec2 q){ return texelFetch(uZs, clamp(q, ivec2(0), textureSize(uZs, 0) - 1), 0).r; }
float phaseMix(float a, float b, float w0, float w1, float m){ return m + ((a - m) * w0 + (b - m) * w1) / sqrt(w0 * w0 + w1 * w1); }
vec3 envMap(vec3 d){
  float y = max(d.y, 0.0);
  vec3 c = mix(vec3(0.022, 0.035, 0.06), vec3(0.004, 0.008, 0.018), pow(y, 0.45));
  float m = max(dot(d, uMoonVis), 0.0);
  c += vec3(0.12, 0.16, 0.25) * pow(m, 8.0) + vec3(0.55, 0.66, 0.9) * pow(m, 80.0);
  c *= 1.0 + 1.3 * smoothstep(0.42, 0.72, vnoise(d * 3.3 + vec3(1.7, 0.0, 4.2)));
  if (d.y < 0.0) c = mix(c, vec3(0.004, 0.011, 0.018), saturate(-d.y * 4.0));
  return c;
}

void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 bg = texelFetch(uBg, px, 0);
  float bgd = texelFetch(uBgDepth, px, 0).r;
  o = bg; gl_FragDepth = bgd;
  vec2 uv = gl_FragCoord.xy / uViewport;
  float z = zAt(px);
  float mended = 0.0;
  ivec2 hp = ivec2(2 * int(clamp(uViewport.y / 360.0 + 0.5, 1.0, 4.0)), 0);
  {
    vec4 zz = vec4(zAt(px + hp.xy), zAt(px - hp.xy), zAt(px + hp.yx), zAt(px - hp.yx));
    float hi = max(max(zz.x, zz.y), max(zz.z, zz.w));
    float zAll = dot(zz, vec4(0.25));
    float crowd = smoothstep(0.2, 0.45, textureLod(uBlurT, uv, 0.0).r);
    if (crowd > 0.0){
      vec2 a = vec2(min(zz.x, zz.y), max(zz.x, zz.y)), b = vec2(min(zz.z, zz.w), max(zz.z, zz.w));
      float second = max(min(a.y, b.y), max(a.x, b.x));
      float z3 = (zz.x + zz.y + zz.z + zz.w - hi) / 3.0;
      float w3 = crowd * smoothstep(0.14, 0.34, z - second) * step(second, 1e4) * step(z3, 1e4);
      if (w3 > 0.0){ z = z > 1e4 ? z3 : mix(z, z3, w3); mended = max(mended, w3); }
    }
    if (hi < min(z - 0.14, 1e4)){
      float w4 = smoothstep(0.14, 0.34, z - hi);
      z = mix(z, zAll, w4);
      mended = max(mended, w4);
    }
  }
  vec4 t0 = smoothTex(uT0s, uv);
  vec4 t1 = textureLod(uT1s, uv, 0.0);
  if (mended > 0.0){
    vec2 e = vec2(float(hp.x) * 1.5) / uViewport;
    vec4 n0 = 0.25 * (textureLod(uT0s, uv + vec2(e.x, 0.0), 0.0) + textureLod(uT0s, uv - vec2(e.x, 0.0), 0.0)
                    + textureLod(uT0s, uv + vec2(0.0, e.y), 0.0) + textureLod(uT0s, uv - vec2(0.0, e.y), 0.0));
    vec4 n1 = 0.25 * (textureLod(uT1s, uv + vec2(e.x, 0.0), 0.0) + textureLod(uT1s, uv - vec2(e.x, 0.0), 0.0)
                    + textureLod(uT1s, uv + vec2(0.0, e.y), 0.0) + textureLod(uT1s, uv - vec2(0.0, e.y), 0.0));
    float k = mended * step(t0.r, n0.r);
    t0 = mix(t0, n0, k);
    t1 = mix(t1, n1, k);
  }
  if (z > 1e4 || t0.a < 1e-4) return;
  float thick = t0.r;
  float aer = t0.g / t0.a, fall = t0.b / t0.a;
  vec3 vel = t1.rgb / t0.a;
  float dens = textureLod(uBlurT, uv, 0.0).r;
  float surf = smoothstep(0.05, 0.28, dens);

  vec3 p = posAt(px, z);
  int k = int(clamp(uViewport.y / 360.0 + 0.5, 1.0, 4.0));
  float zl = zAt(px - ivec2(k, 0)), zr = zAt(px + ivec2(k, 0)), zd = zAt(px - ivec2(0, k)), zu = zAt(px + ivec2(0, k));
  vec2 ex = abs(vec2(zr, zu) - z), fx_ = abs(z - vec2(zl, zd));
  vec2 side = smoothstep(vec2(-0.04), vec2(0.04), fx_ - ex);
  vec3 ddx = mix(p - posAt(px - ivec2(k, 0), min(zl, 1e4)), posAt(px + ivec2(k, 0), min(zr, 1e4)) - p, side.x);
  vec3 ddy = mix(p - posAt(px - ivec2(0, k), min(zd, 1e4)), posAt(px + ivec2(0, k), min(zu, 1e4)) - p, side.y);
  vec3 camR = normalize(cross(uFwd, vec3(0.0, 1.0, 0.0))), camU = cross(camR, uFwd);
  vec2 lone = smoothstep(vec2(0.2), vec2(0.6), min(ex, fx_));
  ddx = mix(ddx, camR * (float(k) * z / uPixelScale), lone.x);
  ddy = mix(ddy, camU * (float(k) * z / uPixelScale), lone.y);
  vec3 n = cross(ddx, ddy);
  vec3 V = normalize(uCamPos - p);
  n = dot(n, n) > 1e-20 ? normalize(n) : V;
  if (dot(n, V) < 0.0) n = -n;

  vec2 e1 = vec2(uViewport.y / 160.0) / uViewport;
  float a0 = textureLod(uT0s, uv - vec2(e1.x, 0.0), 0.0).r, a1 = textureLod(uT0s, uv + vec2(e1.x, 0.0), 0.0).r;
  float b0 = textureLod(uT0s, uv - vec2(0.0, e1.y), 0.0).r, b1 = textureLod(uT0s, uv + vec2(0.0, e1.y), 0.0).r;
  vec2 gj = vec2(a1 - a0, b1 - b0) / (a0 + a1 + b0 + b1 + 0.1) * 3.0;
  vec3 nj = normalize(-camR * gj.x - camU * gj.y - uFwd * 0.8);
  vec2 e2 = vec2(0.018 * uViewport.y) / uViewport;
  float tl = textureLod(uBlurT, uv - vec2(e2.x, 0.0), 0.0).r, tr = textureLod(uBlurT, uv + vec2(e2.x, 0.0), 0.0).r;
  float td = textureLod(uBlurT, uv - vec2(0.0, e2.y), 0.0).r, tu = textureLod(uBlurT, uv + vec2(0.0, e2.y), 0.0).r;
  vec2 gr = vec2(tr - tl, tu - td) / (tl + tr + td + tu + 0.05) * 4.0;
  vec3 nm = normalize(-camR * gr.x - camU * gr.y - uFwd * 0.75);

  vec3 pd;
  {
    vec2 zs = textureLod(uAoFar, uv, 0.0).rg;
    pd = posAt(px, uZRef + (zs.g > 0.0 ? zs.r / zs.g : 0.0) * smoothstep(0.01, 0.1, zs.g));
  }

  float per = 0.55;
  float ph0 = fract(uTime / per), ph1 = fract(uTime / per + 0.5);
  float w0 = 1.0 - abs(2.0 * ph0 - 1.0), w1 = 1.0 - w0;
  vec3 va = vec3(0.3, mix(4.6, -3.4, smoothstep(1.1, 2.8, uTau)), 0.0);
  vec3 q0 = pd - va * (ph0 - 0.5) * per, q1 = pd - va * (ph1 - 0.5) * per + 0.37;
  vec4 c0 = uViewProj * vec4(pd, 1.0), c1 = uViewProj * vec4(pd + vel * 0.05, 1.0);
  vec2 sd = (c1.xy / c1.w - c0.xy / c0.w) * uViewport;
  float sl = length(sd);
  vec2 sdir = sl > 1.0 ? sd / sl : vec2(0.0, 1.0);
  vec3 flow = camR * sdir.x + camU * sdir.y;
  float streak = 0.0, fine = 0.0;
  for (int i = -2; i <= 2; i++){
    vec3 d = flow * (float(i) * 0.11);
    streak += textureLod(uNoise, (q0 + d) * 1.25, 0.0).g * w0 + textureLod(uNoise, (q1 + d) * 1.25, 0.0).g * w1;
    fine += textureLod(uNoise, (q0 + d * 0.45) * 1.7, 0.0).a * w0 + textureLod(uNoise, (q1 + d * 0.45) * 1.7, 0.0).a * w1;
  }
  streak = saturate((streak / 5.0 - 0.47) * 3.4 + 0.5);
  fine = saturate((fine / 5.0 - 0.45) * 3.0 + 0.5);
  float froth = saturate((textureLod(uNoise, q0 * 0.62, 0.0).r * w0 + textureLod(uNoise, q1 * 0.62, 0.0).r * w1 - 0.68) * 3.0 + 0.5);
  vec3 ca = (textureLod(uCurl, q0 * 1.4, 0.0).xyz - 0.5) * w0 + (textureLod(uCurl, q1 * 1.4, 0.0).xyz - 0.5) * w1;
  vec3 nd = normalize(n * 0.5 + nj * 0.35 + nm * 0.4 + ca * 0.2);
  float grain, relief, gran;
  {
    vec3 sq = vec3(1.0, 0.55, 1.0);
    vec3 a0 = q0 * sq, a1 = q1 * sq + vec3(0.53, 0.17, 0.71);
    float rope = 0.0;
    for (int i = -1; i <= 1; i++){
      vec3 d = flow * (float(i) * 0.035) * sq;
      rope += phaseMix(textureLod(uNoise, (a0 + d) * 1.3, 0.0).g, textureLod(uNoise, (a1 + d) * 1.3, 0.0).g, w0, w1, 0.47);
    }
    float clus = phaseMix(textureLod(uNoise, a0 * 0.62 + 0.29, 0.0).g, textureLod(uNoise, a1 * 0.62, 0.0).g, w0, w1, 0.47);
    gran = saturate((clus - 0.47) * 2.6 + 0.5);
    grain = saturate((rope / 3.0 - 0.47) * 2.6 + (clus - 0.47) * 1.2 + 0.5);
    vec3 l0 = q0 * vec3(1.0, 0.85, 1.0), l1 = q1 * vec3(1.0, 0.85, 1.0) + 0.41;
    vec3 up = camR * 0.033 + vec3(0.0, 0.07, 0.0);
    float here = phaseMix(textureLod(uNoise, l0 * 0.95, 0.0).r, textureLod(uNoise, l1 * 0.95, 0.0).r, w0, w1, 0.68);
    float above = phaseMix(textureLod(uNoise, (l0 + up) * 0.95, 0.0).r, textureLod(uNoise, (l1 + up) * 0.95, 0.0).r, w0, w1, 0.68);
    float here2 = phaseMix(textureLod(uNoise, l0 * 1.6 + 0.19, 0.0).r, textureLod(uNoise, l1 * 1.6, 0.0).r, w0, w1, 0.68);
    float above2 = phaseMix(textureLod(uNoise, (l0 + up * 0.6) * 1.6 + 0.19, 0.0).r, textureLod(uNoise, (l1 + up * 0.6) * 1.6, 0.0).r, w0, w1, 0.68);
    relief = clamp((here - above) * 3.3 + (here - 0.68) * 0.9, -0.55, 0.55) + 0.5 * clamp((here2 - above2) * 2.8, -0.5, 0.5);
  }
  float jet = 0.5, jetR = 0.0, hair = 0.5, jetW = smoothstep(0.0, 0.08, uTau) * (1.0 - smoothstep(2.1, 3.0, uTau)), fresh_ = 1.0 - smoothstep(0.3, 0.9, uTau);
  if (jetW > 0.0){
    vec3 rp = ropes(dot(pd, camR), pd.y, uTau);
    jet = rp.x; jetR = rp.y; hair = rp.z;
    jetW *= mix(0.4 + 0.6 * smoothstep(0.1, 1.4, pd.y), 1.0, fresh_);
  }
  float broken_ = smoothstep(0.3, 0.75, fall);
  if (broken_ > 0.0){
    float iso = saturate((phaseMix(textureLod(uNoise, q0 * 1.3, 0.0).g, textureLod(uNoise, q1 * 1.3, 0.0).g, w0, w1, 0.47) - 0.47) * 2.6 + 0.5);
    streak = mix(streak, iso, broken_);
    grain = mix(grain, iso, broken_);
    gran = mix(gran, iso, broken_);
  }

  float ao, aoS, ahead, zMass = z, zSmooth = z;
  {
    vec2 zn = textureLod(uAoNear, uv, 0.0).rg, zf = textureLod(uAoFar, uv, 0.0).rg;
    float zr = z - uZRef;
    float cn = zn.g > 0.02 ? zr - zn.r / zn.g : 0.0, cf = zf.g > 0.02 ? zr - zf.r / zf.g : 0.0;
    ahead = smoothstep(0.08, 0.45, -cn) * smoothstep(0.15, 0.6, zn.g);
    zMass = z - min(cn, 0.0);
    if (zf.g > 0.02) zSmooth = uZRef + zf.r / zf.g;
    ao = (1.0 - 0.46 * smoothstep(-0.16, 0.7, cn) * smoothstep(0.15, 0.6, zn.g)) * (1.0 - 0.48 * smoothstep(-0.15, 1.3, cf) * smoothstep(0.1, 0.5, zf.g));
    float cS = zn.g > 0.02 ? zSmooth - uZRef - zn.r / zn.g : 0.0;
    aoS = (1.0 - 0.46 * smoothstep(-0.16, 0.7, cS) * smoothstep(0.15, 0.6, zn.g)) * (1.0 - 0.014 * smoothstep(0.1, 0.5, zf.g));
  }

  float backed = smoothstep(0.12, 0.55, thick);
  nd = normalize(mix(nd, nm, 0.9 * ahead * backed));
  ao = mix(ao, 0.7, 0.85 * ahead * backed);
  p = mix(p, posAt(px, zMass), ahead * backed);

  float proud = smoothstep(0.08, 0.45, zSmooth - z) * smoothstep(0.45, 1.3, thick);
  float heartK = smoothstep(0.9, 1.8, thick);
  float deepK = proud * heartK;
  float sunk = smoothstep(0.1, 0.5, z - zSmooth) * heartK;
  float ySurf = p.y;
  nd = normalize(mix(nd, nm, 0.65 * proud + 0.3 * deepK));
  n = normalize(mix(n, nm, 0.8 * deepK));
  ao = mix(ao, min(ao, 0.74), 0.7 * proud);
  ao = mix(ao, aoS, deepK);
  ao = mix(ao, max(ao, 0.85 * aoS), 0.6 * sunk);
  p = mix(p, posAt(px, zSmooth), 0.75 * proud + 0.25 * deepK);
  float inner = smoothstep(0.55, 1.3, thick);
  p = mix(p, posAt(px, zSmooth), 0.85 * inner);
  n = normalize(mix(n, nm, 0.7 * inner));
  nd = normalize(mix(nd, nm, 0.35 * inner));
  ao = mix(ao, aoS, 0.6 * inner);
  float jag = smoothstep(0.1, 0.45, abs(z - zSmooth));
  p = mix(p, posAt(px, zSmooth), jag);
  n = normalize(mix(n, nm, 0.85 * jag));
  nd = normalize(mix(nd, nm, 0.7 * jag));
  ao = mix(ao, aoS, jag);

  vec3 sp = p + uKey * 0.05 + ca * 0.1;
  float opM = moonOpacity(sp);
  float Tm = exp(-opM * uKMoon * (0.8 + 0.4 * froth));
  float Tms = exp(-opM * uKMoon * 0.22);
  Tm = max(Tm, 0.3 * Tms);
  vec2 sk = skyOpacity(p + vec3(0.0, 0.03, 0.0));
  float Ts = exp(-sk.x * uKSky);
  float Tbelow = exp(-max(sk.y - sk.x, 0.0) * uKSky * 0.5);

  float NdL = dot(nd, uKey);
  float wrap = saturate((NdL + 0.3) / 1.3);
  float formT = 0.25 + 0.75 * saturate(dot(nm, uKey) * 0.75 + 0.5);
  float fwd = hg(dot(-V, uMoonVis), 0.75);
  float thinT = exp(-thick * 2.4);
  float lampT = smoothstep(1.15, 1.45, uTau) * (1.0 - smoothstep(2.5, 2.9, uTau));
  float steady = lampT * smoothstep(0.25, 0.45, dens);
  float thinS = mix(thinT, exp(-min(thick, (tl + tr + td + tu) * 0.25) * 2.4), steady);

  vec3 Lf = uFlashPos - p; float d2 = dot(Lf, Lf); Lf /= sqrt(d2);
  vec3 flash = uFlashCol * (0.3 + 0.7 * saturate(dot(nd, Lf) * 0.6 + 0.4)) / (1.0 + d2 * 0.16) * (0.15 + 0.85 * Tbelow);
  vec3 search = vec3(0.0);
  if (uSearch > 0.0){
    vec3 ps = mix(p, posAt(px, zSmooth), steady);
    float TsS = steady > 0.0 ? mix(Ts, exp(-skyOpacity(ps + vec3(0.0, 0.03, 0.0)).x * uKSky), steady) : Ts;
    vec3 Ls = uLampPos - ps; float ds = length(Ls); Ls /= ds;
    float ws = saturate((dot(normalize(mix(nd, nm, mix(0.55, 0.85, steady))), normalize(vec3(Ls.x * 1.4, Ls.y, Ls.z * 0.65))) + 0.3) / 1.3);
    search = smoothstep(0.3, 0.7, uTau) * vec3(0.84, 0.95, 1.12) * uSearch * lampOn(ps) * (0.14 + 0.5 * ws * ws + hg(dot(-V, Ls), 0.55) * 0.5 * thinS) * (0.4 + 0.6 * TsS) * (0.55 + 0.6 * mix(ao, aoS, steady))
      * (0.55 + 0.45 * smoothstep(0.3, 1.8, ps.y));
  }
  vec3 bolt = vec3(0.45, 0.55, 0.9) * uBolt * saturate(dot(nd, normalize(vec3(-0.6, 0.35, -0.5))) * 0.7 + 0.3) * 0.3;

  float aerK = smoothstep(0.12, 0.92, aer + (streak - 0.5) * 0.6 + (froth - 0.5) * 0.45 + (fine - 0.5) * 0.2 + smoothstep(0.25, 1.4, thick) * 0.24);
  aerK = max(aerK, (1.0 - smoothstep(0.08, 0.42, dens)) * 0.8);
  aerK = max(aerK, (0.45 + 0.5 * streak) * smoothstep(2.6, 0.5, p.y) * smoothstep(1.3, 2.6, uTau));
  aerK = max(aerK, (0.62 + 0.36 * streak) * (1.0 - smoothstep(0.3, 1.0, uTau)));
  aerK = max(aerK, (0.6 + 0.36 * streak) * smoothstep(1.15, 0.25, p.y));
  aerK = max(aerK, (0.78 + 0.2 * streak) * smoothstep(0.16, 0.5, dens) * smoothstep(0.3, 1.0, thick));
  aerK = max(aerK, (0.8 + 0.18 * streak) * smoothstep(0.35, 0.8, uTau) * (1.0 - smoothstep(2.4, 3.4, uTau)) * smoothstep(0.6, 1.6, p.y));
  ao = max(ao, 0.64 * smoothstep(0.3, 0.9, thick) * aerK);

  vec3 alb = vec3(0.855, 0.94, 1.02) * (1.0 + 0.8 * (streak - 0.5) + 0.3 * (fine - 0.5));
  float frontLit = smoothstep(0.1, 0.85, dot(V, uKey));
  vec3 direct = uMoonCol * (wrap * wrap * Tm * 0.8 * formT * mix(1.0, 0.34 + 0.34 * streak, frontLit) + 0.17 * Tms) * (0.35 + 0.65 * ao);
  vec3 amb = uSkyAmb * (0.95 + 0.45 * nd.y) * (0.35 + 0.65 * Ts) * (0.4 + 0.6 * ao);
  vec3 bounce = vec3(0.006, 0.012, 0.02) * saturate(0.5 - 0.6 * nd.y) * ao;
  vec3 multi = uMoonCol * (0.072 + 0.063 * smoothstep(1.2, 2.8, uTau)) * (0.3 + 0.7 * ao) * (0.45 + 0.8 * streak + 0.3 * fine) * (0.55 + 0.8 * Tms);
  vec4 mc = uViewProj * vec4(uCamPos + uMoonVis * 500.0, 1.0);
  vec2 ms = mc.w > 0.0 ? normalize((mc.xy / mc.w * 0.5 + 0.5) * uViewport - gl_FragCoord.xy) : vec2(0.7, 0.7);
  float moonSide = smoothstep(-0.45, 0.8, dot(nm, camR * ms.x + camU * ms.y));
  multi *= 0.72 + 0.62 * moonSide;
  {
    vec3 h0 = q0 * 0.47, h1 = q1 * 0.47 + 0.53, up_ = vec3(0.012, 0.05, 0.0);
    float bh = phaseMix(textureLod(uNoise, h0, 0.0).r, textureLod(uNoise, h1, 0.0).r, w0, w1, 0.68);
    float ba = phaseMix(textureLod(uNoise, h0 + up_, 0.0).r, textureLod(uNoise, h1 + up_, 0.0).r, w0, w1, 0.68);
    multi *= 1.0 + clamp((bh - ba) * 3.0 + (bh - 0.68) * 2.0, -0.4, 1.0) * smoothstep(0.25, 0.8, thick) * (1.0 - 0.75 * jetW);
  }
  float heart = smoothstep(0.45, 1.5, thick) * smoothstep(0.55, 1.4, uTau);
  multi *= 1.0 - 0.18 * heart;
  amb *= 1.0 - 0.1 * heart;
  vec3 light = direct + (amb + multi) * (1.0 - 0.3 * frontLit) + bounce + flash + search + bolt;
  float bodyW = smoothstep(0.05, 0.35, thick) * smoothstep(0.0, 0.08, uTau);
  float form_ = (grain - 0.5) * mix(0.42, 0.18, jetW) + (gran - 0.5) * mix(0.3, 0.08, jetW)
              + relief * mix(mix(0.88, 0.16, jetW), 0.3, smoothstep(2.0, 2.8, uTau)) + ((jet - 0.5) * 0.95 + (hair - 0.5) * 0.9) * jetW;
  form_ -= 0.6 * min(form_, 0.0);
  light *= 1.0 + bodyW * aerK * max(form_ + jetR * 0.75 * jetW, -0.6);
  float falls = smoothstep(1.6, 2.3, uTau) * (1.0 - smoothstep(4.6, 5.6, uTau));
  float strand = 0.5, slip = 1.0;
  if (falls > 0.0){
    float u = dot(pd, camR), y = pd.y + uTau * 2.4;
    u += (vnoise2(vec2(y * 0.55, u * 0.7)) - 0.5) * 0.7;
    strand = smoothstep(0.36, 0.72, vnoise2(vec2(u * 4.6, y * 0.55)) * 0.6 + vnoise2(vec2(u * 12.5 + 7.0, y * 1.5)) * 0.4);
    float hairF = vnoise2(vec2(u * 41.0, y * 2.3)) * 0.6 + vnoise2(vec2(u * 74.0 + 3.0, y * 4.1)) * 0.4;
    light *= mix(1.0, (0.62 + 0.8 * strand) * (0.7 + 0.6 * hairF), falls * smoothstep(0.15, 0.6, thick));
    slip = mix(1.0, (0.3 + 0.8 * strand) * (0.45 + 0.9 * hairF), falls);
  }
  float skin_ = smoothstep(0.1, 0.5, thick) * (1.0 - smoothstep(2.6, 3.6, uTau));
  light *= 1.0 - (0.34 + 0.1 * (1.0 - smoothstep(0.25, 0.7, uTau))) * skin_;
  vec3 foam = alb * light;
  float lone_ = (1.0 - smoothstep(0.03, 0.22, 0.25 * (tl + tr + td + tu))) * smoothstep(1.6, 3.0, p.y);
  float upOut = smoothstep(0.02, 0.55, ySurf - fxWaterHeight(p.xz));
  float rimK = 1.0 - 0.42 * smoothstep(1.3, 2.2, uTau) - 0.17 * smoothstep(1.9, 2.4, uTau);
  float thinR = mix(thinT, exp(-thick * 2.4 * mix(0.62 + 0.76 * grain, 0.3 + 0.4 * grain + 1.1 * (1.0 - jet), jetW)), bodyW);
  foam += uMoonCol * vec3(0.72, 0.89, 1.0) * fwd * thinR * (0.3 + 0.7 * Tms) * 1.65 * rimK * slip * (0.25 + 0.75 * upOut) * mix(1.0, 0.2 + 1.7 * fine * streak, 0.56) * mix(1.0, 0.3 + 1.4 * hair, jetW) * (1.0 - 0.6 * lone_);
  foam += vec3(0.5, 0.75, 0.9) * flash * thinT * 0.4;
  {
    float d1 = textureLod(uBlurT, uv + ms * uViewport.y * 0.02 / uViewport, 0.0).r;
    float d2_ = textureLod(uBlurT, uv + ms * uViewport.y * 0.06 / uViewport, 0.0).r;
    float rimM = (1.0 - smoothstep(0.06, 0.45, d1)) * 0.65 + (1.0 - smoothstep(0.04, 0.35, d2_)) * 0.35;
    rimM *= smoothstep(0.02, 0.22, thick) * smoothstep(0.03, 0.2, dens) * smoothstep(0.35, 0.7, uTau) * (1.0 - smoothstep(3.4, 4.8, uTau)) * upOut;
    foam += uMoonCol * vec3(0.7, 0.88, 1.0) * rimM * (0.45 + 0.55 * Tms) * 1.5 * rimK * slip * mix(1.0, 0.3 + 1.4 * hair, jetW) * saturate(mix(0.35 + 1.1 * gran, 0.2 + 0.9 * jet + 0.4 * gran, jetW) + 0.4 * (fine - 0.5));
  }

  float NdV = max(dot(nd, V), 0.22);
  float F = 0.02 + 0.98 * pow(saturate(1.0 - NdV), 5.0);
  vec3 R = reflect(-V, nd);
  vec3 refl = mix(envMap(R), foam * 0.6, smoothstep(0.15, 0.6, dens) * saturate(-R.y * 2.5)) * (0.55 + 0.45 * ao) + flash * 0.5 * pow(max(dot(R, Lf), 0.0), 8.0);
  vec2 off = vec2(dot(nd, camR), dot(nd, camU)) * 0.06 * min(thick * 2.5, 1.0);
  vec3 behind = mix(textureLod(uBg, uv + off, 0.0).rgb, foam * 0.85, smoothstep(0.12, 0.55, dens));
  vec3 absorb = exp(-thick * vec3(1.7, 0.66, 0.42));
  vec3 deep = vec3(0.03, 0.082, 0.118) * (0.55 + Tms) * (0.6 + 0.6 * ao) + uMoonCol * vec3(0.45, 0.8, 0.95) * fwd * 0.12 * Tms;
  vec3 through = behind * absorb + (1.0 - absorb) * deep + flash * vec3(0.07, 0.2, 0.2) * (1.0 - absorb.g);
  vec3 glass = mix(through, refl, F) + uMoonCol * fwd * 0.3 * thinT * Tms;

  vec3 col = mix(glass, foam, aerK);
  col += refl * F * 0.5 * aerK;

  vec3 ns = normalize(mix(n, nj, 0.45) + ca * 0.3);
  vec3 hm = normalize(V + uMoonVis), hk = normalize(V + uKey);
  float spec = pow(saturate(dot(ns, hk)), 120.0) * 2.4 + pow(saturate(dot(ns, hm)), 50.0) * 1.4;
  col += uMoonCol * spec * (0.06 + F) * Tm * (1.0 - 0.55 * aerK) * smoothstep(0.35, 0.8, fine) * 3.4;
  col += uMoonCol * pow(saturate(dot(normalize(mix(n, nm, 0.4) + ca * 0.5), hk)), 20.0) * (0.03 + F) * (0.2 + 0.8 * Tm) * streak * 0.55;

  float alpha = 1.0 - exp(-thick * (2.2 + 3.0 * aerK) * (0.45 + 0.55 * smoothstep(0.02, 0.45, thick)));
  alpha *= mix(1.0, smoothstep(0.0, 0.32, thick * (0.25 + 1.6 * fine * fine + 0.5 * streak) + 0.3 * dens - 0.02), 0.6 * (1.0 - smoothstep(0.3, 1.0, thick)) * smoothstep(0.15, 0.7, p.y));
  alpha *= smoothstep(0.0, 0.35, t0.a);
  alpha *= mix(1.0, smoothstep(0.18, 0.72, grain * 0.6 + gran * 0.4 + thick * 0.55),
               0.8 * (1.0 - smoothstep(0.1, 0.5, thick)) * smoothstep(0.35, 0.85, uTau) * smoothstep(0.3, 1.0, p.y));
  alpha *= 1.0 - lone_ * (0.3 + 0.45 * (1.0 - smoothstep(0.3, 0.75, gran)));
  alpha *= mix(1.0, smoothstep(0.2, 0.75, streak * 0.62 + fine * 0.55), 0.2 * fall);
  alpha = max(alpha, 0.94 * smoothstep(0.3, 0.52, dens) * smoothstep(0.02, 0.2, thick));
  alpha = max(alpha, 0.8 * smoothstep(0.42, 0.68, dens));
  alpha *= mix(1.0, smoothstep(0.02, 0.6, strand + thick * 0.55), falls * 0.6 * (1.0 - smoothstep(0.55, 1.3, thick)) * (1.0 - smoothstep(0.34, 0.6, dens)));
  alpha *= mix(1.0, smoothstep(0.02, 0.38, thick * (0.1 + 2.0 * fine * fine + 0.55 * streak)), 1.0 - smoothstep(0.35, 0.85, uTau));

  float high = (1.0 - smoothstep(0.18, 0.55, dens)) * smoothstep(2.6, 4.2, p.y) * (1.0 - smoothstep(2.4, 3.4, uTau));
  alpha *= mix(1.0, smoothstep(0.22, 0.8, streak * 0.65 + fine * 0.5), 0.75 * high);
  alpha *= 1.0 - 0.65 * high * (1.0 - smoothstep(0.05, 0.22, dens));
  col *= 1.0 + 0.4 * (1.0 - smoothstep(0.35, 0.95, uTau));

  vec3 veil = uMoonCol * (0.035 + fwd * 0.6) * Tms + uSkyAmb * 0.6 * (0.3 + 0.7 * Ts) + flash * 0.5 + search * 0.12 + bolt * 0.6;
  float veilA = (1.0 - exp(-thick * 6.0)) * 0.26 * (1.0 - 0.45 * fall) * smoothstep(0.0, 0.3, t0.a) * (0.25 + 1.3 * fine);
  col = mix(veil, col, surf);
  alpha = mix(veilA, alpha, surf);

  float loose = (1.0 - smoothstep(0.2, 0.62, dens)) * smoothstep(2.6, 3.6, uTau);
  alpha *= 1.0 - loose * (0.14 + 0.3 * smoothstep(0.35, 0.8, t0.a) * (1.0 - 0.6 * fine));

  alpha *= 1.0 - ahead * (1.0 - backed) * (0.35 + 0.5 * (1.0 - smoothstep(0.25, 0.75, fine)));

  float hsea = fxWaterHeight(p.xz) + events(p.xz, uTau, uTime).x;
  float stray = (1.0 - smoothstep(0.22, 0.55, dens)) * smoothstep(1.3, 1.9, uTau);
  alpha = max(alpha, 0.92 * smoothstep(0.05, 0.16, thick) * (1.0 - smoothstep(0.45, 0.85, ySurf - hsea))
                     * smoothstep(0.35, 0.8, uTau) * (1.0 - smoothstep(3.0, 4.0, uTau)) * (1.0 - stray));
  alpha *= 1.0 - stray * (1.0 - smoothstep(0.35, 1.3, ySurf - hsea)) * 0.92;
  float foot = smoothstep(-0.1, mix(0.03, 0.32, smoothstep(0.08, 0.6, uTau)), ySurf - hsea + (froth - 0.5) * 0.22 * smoothstep(0.08, 0.6, uTau) + (fine - 0.5) * 0.07);
  if (fresh_ > 0.0){
    float rag = vnoise2(p.xz * 2.6 + 3.0) * 0.55 + vnoise2(p.xz * 6.8) * 0.3 + vnoise2(p.xz * 15.0) * 0.15;
    foot *= mix(1.0, smoothstep(-0.02, 0.07, ySurf - hsea - 0.62 * max(rag - 0.36, 0.0) * smoothstep(0.02, 0.2, uTau)), fresh_);
  }
  alpha *= foot;
  alpha *= mix(1.0, smoothstep(0.08, 0.72, jet * 0.8 + thick * mix(1.15, 0.5, fresh_)),
               0.9 * jetW * (1.0 - smoothstep(0.3, mix(0.85, 1.7, fresh_), thick)) * smoothstep(mix(0.35, 0.05, fresh_), mix(1.0, 0.3, fresh_), ySurf - hsea));
  float skR = length(p.xz);
  float skirt = smoothstep(1.5, 0.4, ySurf - hsea) * smoothstep(1.0, 2.0, skR) * smoothstep(0.35, 0.8, uTau) * (1.0 - smoothstep(1.8, 2.6, uTau));
  if (skirt > 0.0){
    vec2 skD = p.xz / max(skR, 1e-3);
    float fg = vnoise(vec3(skD * 11.0, skR * 1.4 - uTau * 3.0)) * 0.65 + vnoise(vec3(skD * 27.0, skR * 3.1 - uTau * 5.0)) * 0.35;
    alpha *= mix(1.0, smoothstep(0.3, 0.68, fg + 0.3 * (fine - 0.5)), 0.75 * skirt * (1.0 - 0.6 * smoothstep(0.8, 2.2, thick)));
  }
  alpha *= smoothstep(8.0, 10.5, z);
  float scrap = smoothstep(3.8, 4.6, uTau) * smoothstep(1.4, 0.7, ySurf - hsea);
  alpha *= 1.0 - scrap;

  float peak = max(max(bg.r, bg.g), max(bg.b, 1e-4));
  vec3 bgc = bg.rgb * mix(1.0, min(1.0, 0.12 / peak), smoothstep(0.08, 0.5, alpha));
  o = vec4(mix(bgc, col, saturate(alpha)), 1.0);
  float body = smoothstep(0.03, 0.3, dens) * (1.0 - smoothstep(0.0, 0.45, fall)) * (1.0 - scrap);
  if (body > 0.0){
    float back = mix(9.0, mix(7.0, 0.35, sqrt(body)), smoothstep(0.03, 0.4, alpha));
    float zb = 2.0 * uNear * uFar / (uFar + uNear - (bgd * 2.0 - 1.0) * (uFar - uNear));
    float zo = mix(min(zb, zSmooth + 30.0), min(zb, zSmooth + back * dot(-V, uFwd)), smoothstep(0.0, 0.25, body));
    gl_FragDepth = min((uFar + uNear - 2.0 * uNear * uFar / zo) / (uFar - uNear) * 0.5 + 0.5, bgd);
  }
}`;

  const REFL_VS = `
#include <common>
#include <camera>
${DEEP}
uniform sampler2D uPosAge, uVelLife, uData;
uniform int uWidth;
uniform float uPixelScale, uRadius, uLag;
uniform vec3 uKey, uMoonCol, uSkyAmb, uFlashCol, uFlashPos;
out vec3 vCol; out float vW;
${KIND}
void main(){
  int id = gl_VertexID;
  ivec2 px = ivec2(id % uWidth, id / uWidth);
  vec4 P = texelFetch(uPosAge, px, 0), V = texelFetch(uVelLife, px, 0), D = texelFetch(uData, px, 0);
  gl_PointSize = 1.0; vCol = vec3(0.0); vW = 0.0;
  if (V.w <= 0.0 || P.w >= V.w || P.y < 0.02){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = P.xyz + V.xyz * uLag;
  float Tm = exp(-moonOpacity(p + uKey * 0.08) * uKMoon);
  vec3 Lf = uFlashPos - p;
  float mu = dot(normalize(p - uCamPos), uKey), g2 = 0.3844;
  float fwd = (1.0 - g2) / (12.566 * pow(max(1.0 + g2 - 1.24 * mu, 1e-3), 1.5));
  vCol = vec3(0.79, 0.88, 0.96) * (uMoonCol * (Tm * (1.35 + 4.6 * fwd) + 0.72) + uSkyAmb * 1.7 + uFlashCol / (1.0 + dot(Lf, Lf) * 0.16) * 0.5);
  vec4 c = uViewProj * vec4(p.x, -p.y, p.z, 1.0);
  gl_Position = c;
  float r = uRadius * kindSize(D) * 1.7 * uPixelScale / max(c.w, 0.5);
  gl_PointSize = clamp(2.0 * r, 1.0, 10.0);
  vW = min(sq(2.0 * r / max(gl_PointSize, 1.0)), 1.0) * 0.8 * (1.0 - 0.55 * smoothstep(1.6, 3.6, P.w)) * (0.3 + 0.7 * smoothstep(0.1, 1.3, p.y));
}`;
  const REFL_FS = `
in vec3 vCol; in float vW;
out vec4 o;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0; float k = 1.0 - dot(q, q); if (k <= 0.0) discard;
  o = vec4(vCol, 1.0) * vW * k;
}`;

  const STRAND_VS = `
#include <common>
#include <camera>
#include <noise>
${DEEP}
uniform sampler2D uPosAge, uVelLife, uData, uZs, uBlurT, uBody;
uniform int uWidth, uOwn, uSkip;
uniform float uLag, uTau, uSearch, uColumn, uWide;
uniform vec3 uKey, uMoonVis, uMoonCol, uSkyAmb, uFlashCol, uFlashPos, uLampPos, uLampAim, uFwd;
out vec2 vLocal; flat out float vLen; flat out float vRpx; flat out vec4 vCol; flat out float vZ; flat out float vSolid;
${LAMP}
${ROPES}
${KIND}
float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-3), 1.5)); }
void main(){
  int id = (gl_InstanceID % uOwn) * uSkip, sub = gl_InstanceID / uOwn;
  ivec2 px = ivec2(id % uWidth, id / uWidth);
  vec4 P = texelFetch(uPosAge, px, 0), V = texelFetch(uVelLife, px, 0), D = texelFetch(uData, px, 0);
  vLocal = vec2(0.0); vLen = 0.0; vRpx = 1.0; vCol = vec4(0.0); vZ = 1.0; vSolid = 0.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (V.w <= 0.0 || P.w >= V.w || P.y < -0.03 || (D.w > 0.2 && D.w < 0.5)) return;
  float age = P.w, speed = length(V.xyz);
  vec3 base = P.xyz + V.xyz * uLag;
  vec4 cb = uViewProj * vec4(base, 1.0);
  if (cb.w < 0.3) return;
  vec2 uv0 = cb.xy / cb.w * 0.5 + 0.5;
  float zl = textureLod(uZs, uv0, 0.0).r, zb = dot(base - uCamPos, uFwd);
  if (zl < 1e4 && zb - zl > 0.42) return;
  vec4 h = hashI4(uvec4(uint(id), uint(sub), 151u, 7u)), g = hashI4(uvec4(uint(id), uint(sub), 152u, 7u));
  vec3 fly = speed > 1e-3 ? V.xyz / speed : vec3(0.0, 1.0, 0.0);
  vec3 head = base + (h.xyz - 0.5) * 2.0 * (0.03 + 0.055 * smoothstep(0.1, 1.4, age)) * (0.7 + 0.8 * D.y);
  float young = 1.0 - smoothstep(0.1, 0.45, uTau);
  vec3 from = head - vec3(0.0, mix(-0.75, -3.4, smoothstep(0.1, 0.95, uTau)), 0.0); float far_ = length(from); vec3 ray = from / far_;
  float jet = vnoise(ray * 14.0 + vec3(3.0, far_ * 0.2 - uTau * 0.6, 3.0)) * 0.56 + vnoise(ray * 36.0 + vec3(11.0, far_ * 0.45 - uTau * 1.3, 5.0)) * 0.44;
  jet = smoothstep(0.3, 0.7, jet);
  float up = smoothstep(0.02, 0.6, uTau) * (1.0 - smoothstep(1.9, 2.9, uTau));
  float out_ = jet * jet * h.w * h.w * up * min(0.25 + 1.4 * uTau, 1.05) * smoothstep(0.1, 0.9, P.y + 0.5 * up);
  float clus = 1.0;
  if (young > 0.0){
    clus = smoothstep(0.36, 0.66, vnoise(vec3(base.xz * 2.4 + 5.0, 1.0)) * 0.6 + vnoise(vec3(base.xz * 6.5, 4.0)) * 0.4);
    out_ += young * smoothstep(0.0, 0.09, uTau) * 0.55 * pow(h.w, 5.0) * clus;
  }
  head += ray * out_;
  fly = normalize(fly + (g.xyz - 0.5) * 0.26 + ray * (0.35 * up + 1.6 * young));
  float len3 = clamp(speed * (0.018 + 0.036 * g.w), 0.035, 0.3) * (0.45 + 1.1 * h.w) * (1.0 - 0.45 * young) + 0.35 * out_ * g.x;
  vec3 tail = head - fly * len3;
  vec4 ch = uViewProj * vec4(head, 1.0), ct = uViewProj * vec4(tail, 1.0);
  if (ch.w < 0.3 || ct.w < 0.3) return;
  float z = dot(head - uCamPos, uFwd), deep = zl < 1e4 ? z - zl : 0.0;
  float u = uViewport.y / 900.0, q = g.w;
  float alpha = (0.26 + 0.66 * h.w) * (1.0 - 0.6 * smoothstep(0.08, 0.7, out_)) * (1.0 - smoothstep(0.04, 0.4, deep));
  alpha *= mix(1.0, (0.18 + 0.7 * clus) * smoothstep(0.03, 0.24, base.y + out_), young);
  alpha *= smoothstep(0.0, 0.04, age) * smoothstep(6.5, 11.0, ch.w) * smoothstep(-0.03, 0.12, P.y);
  alpha *= (1.0 - smoothstep(4.0, 5.4, uTau)) * mix(1.0, 0.4 + 0.6 * smoothstep(0.2, 1.0, speed), smoothstep(1.4, 2.2, uTau));
  if (alpha < 0.01) return;
  float rpx = (0.46 + 0.95 * q * q * q * q) * u * uWide;
  if (rpx < 0.6){ alpha *= rpx / 0.6; rpx = 0.6; }
  vec2 sh = (ch.xy / ch.w * 0.5 + 0.5) * uViewport, st = (ct.xy / ct.w * 0.5 + 0.5) * uViewport;
  vec2 d = sh - st; float len = length(d);
  vec2 ax = len > 1e-3 ? d / len : vec2(0.0, 1.0), ay = vec2(-ax.y, ax.x);
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  float ext = rpx * 1.15 + 0.05;
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext, ext, corner.y));
  vec2 sp = st + ax * local.x + ay * local.y;
  gl_Position = vec4((sp / uViewport * 2.0 - 1.0) * ch.w, ch.z, ch.w);
  vLocal = local; vLen = len; vRpx = rpx; vZ = z;
  if (gl_VertexID < 2) return;
  vec3 rp = ropes(dot(head, normalize(cross(uFwd, vec3(0.0, 1.0, 0.0)))), head.y, uTau);
  rp = mix(rp, vec3(jet, 0.0, 0.5), 0.5 * young);
  alpha *= mix(0.34, 1.0, max(jet * 0.7, rp.x));
  float inBody = smoothstep(0.1, 0.4, textureLod(uBlurT, uv0, 0.0).r) * (1.0 - smoothstep(0.1, 0.5, out_));
  vec3 under = textureLod(uBody, uv0, 0.0).rgb;
  vec3 Vv = normalize(uCamPos - head);
  float Tm = exp(-moonOpacity(head + uKey * 0.05) * uKMoon * 0.8), Ts = exp(-skyOpacity(head).x * uKSky);
  vec3 own = uMoonCol * ((0.05 + hg(dot(-Vv, uMoonVis), 0.72) * 1.0) * (0.16 + 0.84 * Tm) * 0.62 + 0.06) + uSkyAmb * 0.85 * (0.4 + 0.6 * Ts);
  vec3 Lf = uFlashPos - head; own += uFlashCol / (1.0 + dot(Lf, Lf) * mix(0.16, 0.8, young)) * 0.4;
  own *= mix(1.0, 0.4 + 0.85 * clus, young);
  float gain = (0.5 + 0.65 * q + 1.7 * pow(q, 6.0)) * (mix(0.5, 1.4, rp.x) + 0.5 * rp.y) * (1.2 - 0.9 * smoothstep(0.0, 0.35, deep));
  vec3 col = mix(own * (0.5 + 0.95 * q), under * gain, inBody * 0.85 * (1.0 - 0.7 * young));
  if (uSearch > 0.0){
    vec3 Ls = normalize(uLampPos - head);
    float side = smoothstep(-0.55, 0.1, dot(head.xz, uLampPos.xz) / max(length(head.xz) * length(uLampPos.xz), 1e-3));
    col += vec3(0.84, 0.95, 1.12) * uSearch * lampOn(head) * lampSeen(head) * mix(1.0, side, inBody) * (0.1 + 1.5 * hg(dot(-Vv, Ls), 0.5)) * (0.5 + 1.1 * q);
  }
  vSolid = mix(0.55, 0.92, inBody);
  vCol = vec4(col, alpha);
}`;
  const STRAND_FS = `
uniform sampler2D uSceneDepth;
uniform float uNear, uFar;
in vec2 vLocal; flat in float vLen; flat in float vRpx; flat in vec4 vCol; flat in float vZ; flat in float vSolid;
out vec4 o;
void main(){
  float h = vLen > 0.5 ? clamp(vLocal.x / vLen, 0.0, 1.0) : 1.0;
  float d = length(vec2(vLocal.x - clamp(vLocal.x, 0.0, vLen), vLocal.y)) / (vRpx * mix(0.6, 1.0, sqrt(h)));
  float a = vCol.a * (1.0 - smoothstep(0.4, 1.12, d)) * mix(0.2, 1.0, h);
  if (a < 0.004) discard;
  float sd = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0;
  float sz = 2.0 * uNear * uFar / (uFar + uNear - sd * (uFar - uNear));
  a *= clamp((sz - vZ) / 0.12 + 0.6, 0.0, 1.0);
  o = vec4(vCol.rgb * a, a * vSolid);
}`;

  const CLUMPS = `
vec4 clumpHit(int i, out float t0){
  vec4 h = hashI4(uvec4(uint(i), 5u, 61u, 37u));
  t0 = 2.6 + 0.155 * (float(i) + h.x);
  float a = 1.5708 + (h.y - 0.5) * 4.4, rad = 1.2 + 2.4 * sqrt(h.z);
  return vec4(cos(a) * rad, sin(a) * rad, 0.17 + 0.3 * h.w, h.w);
}`;

  const SPRAY_UPDATE = `
${CLUMPS}
uniform float uT0;
uniform sampler2D uWPos, uWVel, uWData;
${PG_READ}
uniform int uWW, uWN;
void skirtDrop(vec4 h, vec4 g, vec4 k, vec3 rv, float tau, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  float a5 = h.z * TAU; a5 += 0.5 * cos(a5);
  float lobe = smoothstep(0.34, 0.68, vnoise(vec3(cos(a5) * 2.7 + 1.3, sin(a5) * 2.7, 1.7)) * 0.62 + vnoise(vec3(cos(a5) * 6.3, sin(a5) * 6.3, tau * 1.3)) * 0.38);
  if (lobe < 0.45 * k.y) return;
  float rr5 = 1.2 + 1.15 * sqrt(h.y) + 0.55 * lobe;
  float burst = sq(vnoise(vec3(cos(a5) * 5.0, sin(a5) * 5.0, tau * 3.2)));
  pos = vec3(cos(a5) * rr5, 0.04, sin(a5) * rr5);
  float out5 = (0.25 + 1.3 * g.w) * (0.45 + 0.9 * lobe);
  float up5 = (0.6 + 3.4 * burst + 1.3 * g.y * g.y) * (0.4 + 0.8 * lobe) * (1.0 - 0.45 * smoothstep(1.5, 2.5, tau));
  vel = vec3(cos(a5) * out5 + rv.x * 0.5, up5, sin(a5) * out5 + rv.z * 0.5);
  age = 0.0; life = 0.3 + 0.65 * h.w;
  data = vec4(1.5, g.x, 0.5 + 0.7 * g.z, 0.0);
}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  float tau = t - uT0;
  float f = (float(id) + 0.5) / float(uCount);
  bool dead = life <= 0.0 || age >= life;
  if (dead){
    vec4 h = rnd4(id, uStepIndex * 7 + 1);
    vec4 g = rnd4(id, uStepIndex * 7 + 2);
    vec3 rv = g.xyz - 0.5;
    if (f < 0.16){
      if (tau <= 0.0 || life > 0.0 || tau > 0.14 || h.x > dt / 0.1) return;
      float a = h.z * TAU;
      float rim = 0.5 + 1.0 * vnoise(vec3(cos(a) * 1.7 + 3.0, sin(a) * 1.7, 0.7));
      float rr = sqrt(h.y) * 1.6 * rim;
      pos = vec3(cos(a) * rr, 0.02, sin(a) * rr);
      float up = 6.4 / (1.0 + sq(rr / 1.2)) * (0.3 + 1.05 * g.w * g.w);
      float sv = smoothstep(0.28, 0.72, vnoise(vec3(pos.xz * 2.7 + 7.0, 2.3)));
      vel = vec3(cos(a) * rr * 0.7, up, sin(a) * rr * 0.7) * (0.22 + 1.45 * sv) + rv * 1.4;
      age = 0.0; life = 0.7 + 1.6 * h.w;
      data = vec4(0.0, g.x, 1.6 + 2.2 * g.y, 0.0);
      if (fract(g.z * 7.31) < 0.2){
        float r2_ = sqrt(fract(h.y * 13.7)) * 4.6 * rim;
        pos = vec3(cos(a) * r2_, 0.02, sin(a) * r2_);
        float hop = smoothstep(0.35, 0.7, vnoise(vec3(pos.xz * 1.9 + 3.0, 0.5)));
        vel = vec3(rv.x * 0.5, (0.25 + 1.5 * g.w * g.w) * (0.3 + 0.9 * hop), rv.z * 0.5);
        life = 0.25 + 0.55 * h.w;
        data = vec4(1.0, g.x * 0.7, 0.8 + 1.0 * g.y, 0.0);
      }
      return;
    }
    if (tau <= 0.0) return;
    if (f < 0.28){
      if (tau > 1.55 && tau < 2.9 && h.y < 0.012){
        if (h.x > dt * 2.0) return;
        vec2 toward = -normalize(vec2(${glf(BUOY[0])}, ${glf(BUOY[2])}));
        float a4 = atan(toward.y, toward.x) + (g.x - 0.5) * 2.4;
        float slap = sq(max(sin((tau - 1.55) * 7.5), 0.0));
        if (slap < h.z) return;
        pos = vec3(${glf(BUOY[0])} + cos(a4) * 0.33, 0.04, ${glf(BUOY[2])} + sin(a4) * 0.33);
        vel = vec3(cos(a4) * 0.3 + rv.x * 0.5, 0.4 + 1.5 * g.w * g.w * slap, sin(a4) * 0.3 + rv.z * 0.5);
        age = 0.0; life = 0.25 + 0.5 * h.w;
        data = vec4(1.0, g.x, 0.8 + 1.0 * g.z, 0.0);
        return;
      }
      if (tau < 0.1 || tau > 6.6 || h.x > dt * (tau < 0.5 ? 5.0 : 2.0)) return;
      vec4 k = rnd4(id, uStepIndex * 7 + 4);
      if (k.x > 0.25 && tau < 2.5){
        skirtDrop(h, g, k, rv, tau, pos, age, vel, life, data);
        return;
      }
      if (tau < 0.6) return;
      if (k.x < 0.55 && tau > 2.6){
        int i = int(floor((tau - 2.6) / 0.155 - k.y * 1.6));
        if (i < 0 || i > 23) return;
        float tc; vec4 c = clumpHit(i, tc);
        int sb = int(fract(h.y * 17.3) * 3.999);
        c.xy = mat2(cos(float(sb) * 2.2), sin(float(sb) * 2.2), -sin(float(sb) * 2.2), cos(float(sb) * 2.2)) * c.xy * (1.0 - 0.17 * float(sb)); c.z *= 1.0 - 0.17 * float(sb);
        tc += 0.045 * float(sb);
        if (tau < tc || tau > tc + 0.2) return;
        float a2 = k.z * TAU;
        vec2 o = vec2(cos(a2), sin(a2)) * c.z * sqrt(k.w);
        pos = vec3(c.x + o.x, 0.03, c.y + o.y);
        float spike = smoothstep(0.42, 0.72, vnoise(vec3(cos(a2) * 3.4, sin(a2) * 3.4, float(i) * 1.7)));
        float up = (0.6 + 2.0 * g.w * g.w) * (1.25 - 0.65 * k.w) * (0.6 + 0.7 * c.w) * (0.4 + 1.1 * spike) * (1.0 - 0.5 * smoothstep(4.0, 5.8, tau));
        vel = vec3(o.x * 2.2 + (c.w - 0.5) * 0.7 + rv.x * 0.9, up, o.y * 2.2 + rv.z * 0.9);
        pos += vel * 0.09 * fract(h.w * 7.7);
        age = 0.0; life = 0.25 + 0.75 * h.w;
        data = vec4(1.5, 0.3 + 0.7 * g.x, 0.45 + 0.7 * g.z, 0.0);
        return;
      }
      if (k.x < 0.82 && tau > 2.6 && tau < 6.4){
        float a3 = h.z * TAU;
        float rr = (3.0 + 2.4 * sq(vnoise(vec3(cos(a3) * 2.5, sin(a3) * 2.5, 5.0)))) * sqrt(0.2 + 0.8 * h.y);
        pos = vec3(cos(a3) * rr, 0.03, sin(a3) * rr);
        float burst = smoothstep(0.38, 0.72, vnoise(vec3(pos.xz * 1.7, tau * 3.5)));
        if (burst < 0.15 + 0.6 * k.w) return;
        vel = vec3(cos(a3) * (0.2 + 0.6 * g.y) + rv.x * 0.6, 0.3 + 1.5 * burst * g.w * g.w, sin(a3) * (0.2 + 0.6 * g.y) + rv.z * 0.6);
        age = 0.0; life = 0.25 + 0.7 * h.w;
        data = vec4(1.5, g.x, 0.6 + 0.9 * g.z, 0.0);
        return;
      }
      float a = h.z * TAU;
      float rr = (0.3 + 1.55 * sqrt(h.y)) * (0.55 + 0.9 * vnoise(vec3(cos(a) * 2.0, sin(a) * 2.0, tau * 0.6)));
      pos = vec3(cos(a) * rr, 0.04, sin(a) * rr);
      float burst = sq(vnoise(vec3(pos.xz * 2.1, tau * 2.4)));
      vel = vec3(cos(a) * (0.15 + 1.1 * g.w) + rv.x * 0.8, 0.35 + 4.2 * burst * g.y, sin(a) * (0.15 + 1.1 * g.w) + rv.z * 0.8);
      age = 0.0; life = 0.3 + 0.8 * h.w;
      data = vec4(1.0, g.x, 0.7 + 0.8 * g.z, 0.0);
      return;
    }
    if (f < 0.4){
      int i = id % 24;
      if (tau > 0.3 && tau < 1.0 && h.x < dt * 3.0){
        skirtDrop(h, g, rnd4(id, uStepIndex * 7 + 4), rv, tau, pos, age, vel, life, data);
        return;
      }
      if (i < 3 || life > 0.0 && data.x > 2.5) return;
      float tc; vec4 c = clumpHit(i, tc);
      vec4 m = hashI4(uvec4(uint(i), 17u, 3u, 5u));
      float Tmax = max(tc - 1.75, 0.3);
      float H0 = min(1.8 + 3.4 * m.x, 0.6 * Tmax + 0.7 * Tmax * Tmax);
      float v0y = 0.5 + 0.9 * m.y;
      float ts5 = tc - (-v0y + sqrt(v0y * v0y + 3.0 * H0)) / 1.5 - 0.08;
      float lag = 0.16 * rnd4(id, 41).x;
      if (tau < ts5 + lag || tau > ts5 + lag + dt * 1.5) return;
      vec4 q = rnd4(id, 43);
      float R = 0.16 + 0.3 * c.w, s = q.x * 2.0 - 1.0;
      if (vnoise(vec3(s * 5.0 + float(i) * 7.3, 0.5, 0.5)) < 0.44) return;
      float rope = vnoise(vec3(s * 12.0 + float(i) * 3.1, 2.5, 0.5));
      vec2 along = vec2(cos(m.z * TAU), sin(m.z * TAU));
      vec2 xz = c.xy + along * s * R * 3.4 + vec2(-along.y, along.x) * (q.y - 0.5) * 0.14;
      float low = H0 + (vnoise(vec3(s * 2.3 + float(i), 4.5, 0.5)) - 0.5) * R * 4.5;
      pos = vec3(xz.x, low + pow(q.z, 1.7) * R * (1.0 + 11.0 * sq(rope)) + (q.w - 0.5) * 0.12, xz.y);
      vel = vec3(along.x * s * 0.25 + rv.x * 0.12, -v0y - 1.1 * (rope - 0.5) + rv.y * 0.2, along.y * s * 0.2 + rv.z * 0.12);
      age = 0.0; life = tc - tau + 0.3;
      data = vec4(3.0, g.x, 0.05 + 0.2 * g.y * g.y, 0.0);
      return;
    }
    if (tau > 7.0 || fract(g.w * 7.13 + 0.37) < 0.68 * smoothstep(3.3, 4.9, tau)) return;
    int site = int(h.x * 320.0);
    int j = int(rnd4(site + 4000000, uStepIndex * 7 + 3).x * float(uWN));
    j = min(j, uWN - 1);
    ivec2 q = ivec2(j % uWW, j / uWW);
    vec4 WP = texelFetch(uWPos, q, 0), WV = texelFetch(uWVel, q, 0), WD = texelFetch(uWData, q, 0);
    if (WD.w >= 10.0){
      pos = WP.xyz + rv * 0.1; pos.y = 0.0;
      vel = vec3(rv.x * 2.1, 0.7 + 3.4 * g.w * g.w, rv.z * 2.1);
      age = 0.0; life = 0.35 + 0.9 * h.y;
      data = vec4(1.0, g.x, 0.8 + 1.2 * h.z, 0.0);
    } else if (WV.w > 0.0 && WP.w < WV.w && WP.w > 0.15 && h.y < 0.5 * (1.0 - smoothstep(1.5, 7.0, pgAt(WP.xyz).r)) + 0.04){
      float iso = smoothstep(1.6, 3.0, WP.y) * (1.0 - smoothstep(0.2, 1.4, pgAt(WP.xyz).r)) * (1.0 - smoothstep(1.4, 2.0, tau));
      float lone = smoothstep(5.0, 6.5, WP.y) * iso;
      if (fract(h.x * 320.0) < 0.6 * iso) return;
      float fell = smoothstep(1.7, 2.6, tau);
      pos = WP.xyz + rv * (0.1 + 0.9 * lone + 0.25 * iso + 0.42 * fell) - WV.xyz * (0.012 + 0.07 * iso + 0.24 * fell) * h.w;
      vel = WV.xyz * (0.86 + 0.3 * h.z) + rv * (0.12 + 0.3 * h.w + 1.1 * lone);
      age = 0.0; life = 0.35 + 1.6 * g.w * g.w;
      data = vec4(2.0, g.x * (1.0 - 0.55 * max(lone, 0.8 * iso)), 0.5 + 2.0 * h.w * h.w, 0.0);
    }
    return;
  }
  float drag = data.z;
  vec3 gust = inFluid(pos) ? fluidVel(pos) * 0.5 : vec3(0.0);
  gust.xz *= smoothstep(0.2, 0.7, tau);
  vec3 air = vec3(0.45 + 0.4 * smoothstep(1.0, 6.0, pos.y), 0.0, 0.09) + gust;
  vel.y -= 1.5 * dt;
  vel += (air - vel) * (1.0 - exp(-drag * dt));
  vel += curlT(pos * 0.9 + (data.x > 2.5 ? 0.37 : data.y * 4.0) + vec3(0.0, -t * 0.3, 0.0)) * (data.x > 2.5 ? 0.5 : 1.5) * dt;
  pos += vel * dt;
  if (pos.y < -0.03) age = life;
}`;

  const SPRAY_VS = `
#include <common>
#include <camera>
#include <noise>
${DEEP}
uniform sampler2D uPosAge, uVelLife, uData;
uniform int uWidth, uOwn, uMul;
uniform float uHide;
uniform float uPixelScale, uShutter, uSearch, uTime, uColumn, uLag, uTau;
uniform vec3 uKey, uMoonVis, uMoonCol, uSkyAmb, uFlashCol, uFlashPos, uLampPos, uLampAim, uFwd;
out vec2 vLocal; flat out float vLen; flat out float vRpx; flat out vec4 vCol; flat out float vZ;
float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-3), 1.5)); }
uniform sampler2D uZs;
${PG_READ}
float seenThrough(vec3 p, vec3 v){
  float a = pgAt(p + v * 0.45).r + pgAt(p + v * 1.4).r;
  return exp(-uHide * (uMul > 1 ? a + pgAt(p + v * 0.2).r + pgAt(p + v * 0.9).r : a * 2.0));
}
${LAMP}${CURTAIN}
float behindWater(vec4 c, float z){
  float zl = textureLod(uZs, c.xy / c.w * 0.5 + 0.5, 0.0).r;
  return 1.0 - 0.75 * smoothstep(-0.05, 0.75, z - zl) * step(zl, 1e4);
}
void main(){
  int id = gl_InstanceID % uOwn, sub = gl_InstanceID / uOwn;
  ivec2 px = ivec2(id % uWidth, id / uWidth);
  vec4 P = texelFetch(uPosAge, px, 0), V = texelFetch(uVelLife, px, 0), D = texelFetch(uData, px, 0);
  float age = P.w, life = V.w;
  vLocal = vec2(0.0); vLen = 0.0; vRpx = 1.0; vCol = vec4(0.0); vZ = 1.0;
  if (life <= 0.0 || age >= life || P.y < 0.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float u = age / life;
  float speed = length(V.xyz);
  float mass = step(2.5, D.x);
  vec4 q4 = hashI4(uvec4(uint(id), uint(sub), 78u, 3u));
  float back = 0.0, leap = step(abs(D.x - 1.5), 0.1) * smoothstep(2.4, 2.9, uTau);
  if (uMul > 1){
    float trail = smoothstep(0.25, 1.6, speed) * (1.0 - 0.75 * leap), clot = mass * (0.25 + 0.75 * D.y * D.y);
    float strew = max(smoothstep(0.3, 0.95, fract(D.y * 61.7)) * (1.0 - 0.7 * mass), leap);
    back = q4.x * mix(0.16, 0.8, clot) * trail * min(age * 4.0, 1.0);
    P.xyz += (q4.yzw - 0.5) * mix(0.012 + 0.05 * back + 0.05 * clot, 0.04 + 0.16 * age, strew) * 2.0 - V.xyz / max(speed, 1e-3) * back;
    if (P.y < 0.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  }
  float late = smoothstep(3.6, 5.2, uTau) * (1.0 - mass);
  float fat = step(0.962, fract(D.y * 7.31)) * (1.0 - smoothstep(3.0, 4.4, uTau) * (1.0 - mass));
  float turned = smoothstep(1.8, 2.6, uTau);
  vec3 lean = (fract(D.y * vec3(91.7, 57.3, 23.9)) - 0.5) * 0.3 * speed;
  float crown = step(abs(D.x - 1.5), 0.1);
  float raw = crown * (1.4 + 1.6 * fract(D.y * 31.0)) * (1.0 - 0.6 * leap) + (1.0 + 1.8 * smoothstep(0.2, 1.2, -V.y) * fract(D.y * 29.0) + 1.6 * late + 1.3 * turned) * (1.0 + 0.9 * fat)
            + mass * (1.5 + 2.0 * fract(D.y * 71.0));
  vec3 head = P.xyz + V.xyz * uLag, tail = head - (V.xyz + lean) * min(uShutter * (1.0 + 4.5 * (1.0 - exp(-(raw - 1.0) * 0.3))), age);
  vec4 ch = uViewProj * vec4(head, 1.0), ct = uViewProj * vec4(tail, 1.0);
  if (ch.w < 0.3){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (ct.w < 0.3) ct = ch;
  vec2 sh = (ch.xy / ch.w * 0.5 + 0.5) * uViewport, st = (ct.xy / ct.w * 0.5 + 0.5) * uViewport;
  float size = mix(0.003, 0.024, D.y * D.y * D.y) + fat * (0.01 + 0.018 * fract(D.y * 3.17));
  float lateM = mass * smoothstep(4.4, 5.7, uTau);
  size = mix(size * (1.0 - 0.45 * late), (0.006 + 0.046 * D.y * D.y) * (1.0 - 0.6 * lateM), mass);
  float splash = crown * smoothstep(2.4, 2.9, uTau) * (1.0 - smoothstep(0.25, 0.75, P.y));
  float rpx = size * uPixelScale / ch.w;
  float upx = uViewport.y / 900.0, cap = (uMul > 1 ? 0.62 + 0.5 * q4.w * q4.w * q4.w : 1.7) * upx, over = max(rpx / cap, 1.0);
  rpx = min(rpx, cap);
  float alpha = (0.1 + 0.3 * fract(D.y * 13.7)) * (1.0 - smoothstep(0.55, 1.0, u)) * smoothstep(0.0, 0.04 + 0.1 * leap, age);
  alpha = mix(alpha, (0.12 + 0.33 * fract(D.y * 13.7)) * smoothstep(0.0, 0.1, age), mass);
  if (crown > 0.0){ rpx *= 1.3 - 0.3 * splash; alpha = min(alpha * (1.6 + 2.2 * splash), 0.65 + 0.15 * splash); }
  alpha *= min(sqrt(over), 1.6) * (uMul > 1 ? 0.7 * (1.15 - smoothstep(0.0, 0.7, back)) : 1.0);
  if (rpx < 0.65){ alpha *= rpx / 0.65; rpx = 0.65; }
  alpha *= 0.3 + 0.7 * smoothstep(0.3, 1.4, speed);
  alpha *= smoothstep(6.5, 11.0, ch.w);
  alpha *= 1.0 - 0.42 * late * (1.0 - splash) - 0.38 * lateM;
  alpha *= 1.0 - smoothstep(4.6, 6.6, uTau) * smoothstep(1.0, 3.0, head.y) * (1.0 - 0.5 * mass);
  alpha /= 1.0 + 0.6 * max(rpx - 1.3, 0.0);
  alpha *= 1.0 - 0.6 * smoothstep(4.5, 7.5, length(head.xz)) * smoothstep(0.6, 2.2, head.y) * smoothstep(2.4, 3.2, uTau);
  if (alpha < 0.002){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 d = sh - st; float len = length(d);
  float lenMax = uViewport.y * 0.021 * (0.55 + 1.0 * fract(D.y * 53.7)) * (uMul > 1 ? 0.45 + 0.9 * q4.y : 1.0) * (1.0 + 0.4 * fat) * (1.0 + 0.9 * mass) * (1.0 - 0.6 * leap);
  if (len > lenMax){ st = sh - d * (lenMax / len); d = sh - st; len = lenMax; }
  alpha *= (2.0 * rpx + 1.0) / (2.0 * rpx + 1.0 + len * 0.24);
  vec2 ax = len > 1e-3 ? d / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  float ext = rpx * 1.15 + 0.05;
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext, ext, corner.y));
  vec2 sp = st + ax * local.x + ay * local.y;
  gl_Position = vec4((sp / uViewport * 2.0 - 1.0) * ch.w, ch.z, ch.w);
  vLocal = local; vLen = len; vRpx = rpx; vZ = dot(head - uCamPos, uFwd);
  if (gl_VertexID < 2) return;
  vec3 p = head;
  vec3 Vv = normalize(uCamPos - p);
  float Tm = exp(-moonOpacity(p + uKey * 0.05) * uKMoon * 0.8);
  float Ts = exp(-skyOpacity(p).x * uKSky);
  float phase = 0.07 + hg(dot(-Vv, uKey), 0.6) * 0.9 + hg(dot(-Vv, uMoonVis), 0.8) * 1.0;
  float seen = seenThrough(p, Vv);
  alpha *= mix(0.25 + 0.75 * seen, 1.0, 0.6 * splash);
  vec3 col = uMoonCol * (phase * Tm * 0.78 + 0.075) + uSkyAmb * 0.8 * (0.35 + 0.65 * Ts);
  float tw = fract(D.y * 37.3);
  if (tw > 0.95) col += uMoonCol * 1.6 * pow(max(sin(age * 23.0 + tw * 200.0), 0.0), 8.0) * Tm;
  vec3 Lf = uFlashPos - p; float d2 = dot(Lf, Lf);
  col += uFlashCol / (1.0 + d2 * 0.16) * 0.55;
  if (uSearch > 0.0){
    vec3 Ls = normalize(uLampPos - p);
    col += vec3(0.84, 0.95, 1.12) * uSearch * lampOn(p) * lampSeen(p) * seen * seen * (0.1 + 1.5 * hg(dot(-Vv, Ls), 0.5));
  }
  alpha *= behindWater(ch, vZ);
  if (V.y < 0.1){
    alpha *= mix(1.0, mix(0.4, 1.6, curtain(p, uCamPos, uTime)), smoothstep(0.1, -0.9, V.y));
  }
  col += vec3(0.16, 0.203, 0.274) * splash * (0.35 + 0.65 * Ts);
  vCol = vec4(col * vec3(0.85, 0.92, 1.0), alpha);
}`;
  const SPRAY_FS = `
uniform sampler2D uSceneDepth;
uniform float uNear, uFar;
in vec2 vLocal; flat in float vLen; flat in float vRpx; flat in vec4 vCol; flat in float vZ;
out vec4 o;
void main(){
  float dx = vLocal.x - clamp(vLocal.x, 0.0, vLen);
  float along = vLen > 0.5 ? clamp(vLocal.x / vLen, 0.0, 1.0) : 0.6;
  float d = length(vec2(dx, vLocal.y)) / (vRpx * mix(0.62, 1.0, smoothstep(0.0, 0.5, along)) * mix(1.0, 0.72, smoothstep(0.7, 1.0, along)));
  float a = vCol.a * (1.0 - smoothstep(0.45, 1.15, d));
  if (a < 0.004) discard;
  float sd = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0;
  float sz = 2.0 * uNear * uFar / (uFar + uNear - sd * (uFar - uNear));
  a *= clamp((sz - vZ) / 0.12 + 0.6, 0.0, 1.0);
  if (vLen > 0.5) a *= mix(0.35, 1.0, clamp(vLocal.x / vLen, 0.0, 1.0));
  o = vec4(vCol.rgb * a, a * 0.55);
}`;

  const DROPS_FS = `
uniform sampler2D uSceneDepth;
uniform float uNear, uFar;
in vec2 vLocal; flat in float vLen; flat in float vRpx; flat in vec4 vCol; flat in float vZ; flat in vec2 vShape;
out vec4 o;
void main(){
  float dx = vLocal.x - clamp(vLocal.x, 0.0, vLen);
  float along = vLen > 0.5 ? clamp(vLocal.x / vLen, 0.0, 1.0) : 0.6;
  float d = length(vec2(dx, vLocal.y)) / (vRpx * mix(0.62, 1.0, smoothstep(0.0, 0.5, along)) * mix(1.0, 0.72, smoothstep(0.7, 1.0, along)));
  float body = 1.0;
  if (vShape.x > 0.0){
    float ang = atan(vLocal.y, dx + 1e-4), s = vShape.y;
    d *= 1.0 + vShape.x * (0.42 * sin(ang * 2.0 + s) + 0.3 * sin(ang * 5.0 - s * 2.3) + 0.18 * sin(vLocal.x / vRpx * 2.7 + s));
    body = 1.0 - vShape.x * 0.55 * (0.5 + 0.5 * sin(vLocal.x / vRpx * 3.9 + s * 3.0) * sin(vLocal.y / vRpx * 4.3 + s));
  }
  float a = vCol.a * (1.0 - smoothstep(0.45, 1.15, d)) * body;
  if (a < 0.004) discard;
  float sd = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0;
  float sz = 2.0 * uNear * uFar / (uFar + uNear - sd * (uFar - uNear));
  a *= clamp((sz - vZ) / 0.12 + 0.6, 0.0, 1.0);
  if (vLen > 0.5) a *= mix(0.35, 1.0, clamp(vLocal.x / vLen, 0.0, 1.0));
  o = vec4(vCol.rgb * a, a * 0.55);
}`;

  const DROPS_VS = `
#include <common>
#include <camera>
#include <noise>
${DEEP}
uniform sampler2D uPosAge, uVelLife, uData;
uniform int uWidth, uOwn, uMul;
uniform float uHide;
uniform float uPixelScale, uShutter, uLag, uRadius, uSearch, uTime, uTau, uColumn;
uniform vec3 uKey, uMoonVis, uMoonCol, uSkyAmb, uFlashCol, uFlashPos, uLampPos, uLampAim, uFwd;
out vec2 vLocal; flat out float vLen; flat out float vRpx; flat out vec4 vCol; flat out float vZ;
flat out vec2 vShape;
float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-3), 1.5)); }
uniform sampler2D uZs;
${PG_READ}
float seenThrough(vec3 p, vec3 v){
  float a = pgAt(p + v * 0.45).r + pgAt(p + v * 1.4).r;
  return exp(-uHide * (uMul > 1 ? a + pgAt(p + v * 0.2).r + pgAt(p + v * 0.9).r : a * 2.0));
}
${LAMP}${CURTAIN}
float behindWater(vec4 c, float z){
  float zl = textureLod(uZs, c.xy / c.w * 0.5 + 0.5, 0.0).r;
  return 1.0 - 0.75 * smoothstep(-0.05, 0.75, z - zl) * step(zl, 1e4);
}
${KIND}
void main(){
  int id = gl_InstanceID % uOwn, sub = gl_InstanceID / uOwn;
  ivec2 px = ivec2(id % uWidth, id / uWidth);
  vec4 P = texelFetch(uPosAge, px, 0), V = texelFetch(uVelLife, px, 0), D = texelFetch(uData, px, 0);
  vLocal = vec2(0.0); vLen = 0.0; vRpx = 1.0; vCol = vec4(0.0); vZ = 1.0; vShape = vec2(0.0);
  if (V.w <= 0.0 || P.w >= V.w || P.y < 0.0 || D.w < 0.2 || D.w > 0.5){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float speed = length(V.xyz);

  vec4 q4 = hashI4(uvec4(uint(id), uint(sub), 77u, 3u));
  float clot = pow(fract(D.y * 3.7), 4.0), back = 0.0, leap = step(0.285, D.w);
  if (uMul > 1){
    float trail = smoothstep(0.25, 1.6, speed), strew = fract(D.y * 61.7), old = smoothstep(0.4, 2.8, P.w);
    strew = max(smoothstep(0.35, 0.95, strew), leap);
    back = q4.x * mix(0.34 + 0.5 * clot, 0.3, strew) * trail * (1.0 - 0.85 * leap);
    P.xyz += (q4.yzw - 0.5) * mix(0.012 + 0.035 * back, mix(0.05 + 0.42 * old, 0.05 + 0.2 * P.w, leap), strew) * 2.0 - V.xyz / max(speed, 1e-3) * back;
    if (P.y < 0.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  }
  float fallK = smoothstep(0.15, 1.3, -V.y), string_ = fract(D.y * 29.0);
  float late = smoothstep(3.4, 5.0, uTau);
  float heavy = pow(fract(D.y * 3.7), 9.0);
  float aloft = smoothstep(2.6, 4.0, uTau) * smoothstep(2.2, 4.6, P.y);
  vec3 lean = (fract(D.y * vec3(91.7, 57.3, 23.9)) - 0.5) * (0.3 + 0.35 * late) * speed;
  float torn = step(0.26, D.w) * step(D.w, 0.28);
  float raw = (1.0 + fallK * (0.6 + 3.4 * string_ * string_) + late * (0.8 + 2.2 * string_)) * (1.0 + 0.9 * heavy) * (1.0 + 1.3 * aloft) * (1.0 + 0.9 * torn);
  vec3 head = P.xyz + V.xyz * uLag, tail = head - (V.xyz + lean) * uShutter * (1.0 + 4.0 * (1.0 - exp(-(raw - 1.0) * 0.28)));
  vec4 ch = uViewProj * vec4(head, 1.0), ct = uViewProj * vec4(tail, 1.0);
  if (ch.w < 0.3){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (ct.w < 0.3) ct = ch;
  vec2 sh = (ch.xy / ch.w * 0.5 + 0.5) * uViewport, st = (ct.xy / ct.w * 0.5 + 0.5) * uViewport;
  float y = fract(D.y * 3.7);
  float y3 = y * y * y;
  float gout = step(0.991, fract(D.y * 57.1)) * (0.3 + 0.7 * fallK) * (1.0 - 0.7 * late);
  float size = uRadius * kindSize(D) * (0.11 + 0.36 * y3 + 1.2 * y3 * y3 * y3 * (1.0 - 0.8 * late)) * (1.0 - 0.5 * aloft) * (1.0 + 0.7 * gout) * (1.0 - late * (0.55 - 0.7 * step(0.94, fract(D.y * 41.9))));
  size *= 1.0 - (0.45 - 0.35 * step(0.95, fract(D.y * 23.3))) * torn;
  float rpx = size * uPixelScale / ch.w;
  float upx = uViewport.y / 900.0, cap = (uMul > 1 ? 0.62 + 0.5 * q4.w * q4.w * q4.w : 1.6) * upx, over = max(rpx / cap, 1.0);
  rpx = min(rpx, cap);
  float a1 = fract(D.y * 13.7);
  float alpha = (0.1 + 0.46 * a1 * a1) * min(sqrt(over), 1.7) * (uMul > 1 ? 0.66 * (1.15 - smoothstep(0.0, 0.9, back)) : 1.0) * (1.0 - smoothstep(3.3, 5.6, P.w)) * (1.0 - 0.25 * aloft);
  if (rpx < 0.6){ alpha *= rpx / 0.6; rpx = 0.6; }
  alpha /= 1.0 + 0.6 * max(rpx - 1.5, 0.0);
  if (gout > 0.0) alpha = mix(alpha, 0.13 + 0.14 * a1, gout);
  vShape = vec2(uMul > 1 ? 0.0 : gout, fract(D.y * 83.7) * 6.2832);
  alpha *= 0.45 + 0.55 * smoothstep(0.35, 1.8, speed);
  alpha *= smoothstep(6.5, 11.0, ch.w);
  alpha *= 1.0 - late * (0.22 + 0.6 * step(0.7, fract(D.y * 71.3)));
  alpha *= 1.0 - smoothstep(5.8, 7.4, uTau) * smoothstep(1.5, 4.0, head.y);
  alpha *= 1.0 - 0.6 * smoothstep(4.5, 7.5, length(head.xz)) * smoothstep(0.6, 2.2, head.y) * smoothstep(2.4, 3.2, uTau);
  alpha *= 1.0 - 0.2 * torn;
  if (alpha < 0.002){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 d = sh - st; float len = length(d);
  float lenMax = uViewport.y * 0.022 * (0.6 + 0.9 * fract(D.y * 53.7)) * (uMul > 1 ? 0.45 + 0.9 * q4.y : 1.0) * (1.0 + 0.5 * aloft + 0.4 * gout);
  if (len > lenMax){ st = sh - d * (lenMax / len); d = sh - st; alpha *= lenMax / len * 0.4 + 0.6; len = lenMax; }
  alpha *= (2.0 * rpx + 1.0) / (2.0 * rpx + 1.0 + len * 0.22);
  vec2 ax = len > 1e-3 ? d / len : vec2(0.0, 1.0), ay = vec2(-ax.y, ax.x);
  if (uMul < 2 && gout > 0.05 && len < 3.5 * rpx){ st = sh - ax * 3.5 * rpx; len = 3.5 * rpx; }
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  float ext = rpx * 1.15 + 0.05;
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext, ext, corner.y));
  vec2 sp = st + ax * local.x + ay * local.y;
  gl_Position = vec4((sp / uViewport * 2.0 - 1.0) * ch.w, ch.z, ch.w);
  vLocal = local; vLen = len; vRpx = rpx; vZ = dot(head - uCamPos, uFwd);
  if (gl_VertexID < 2) return;
  vec3 p = head;
  vec3 Vv = normalize(uCamPos - p);
  float Tm = exp(-moonOpacity(p + uKey * 0.05) * uKMoon * 0.8);
  float Ts = exp(-skyOpacity(p).x * uKSky);
  float phase = 0.06 + hg(dot(-Vv, uMoonVis), 0.72) * 1.1;
  float seen = seenThrough(p, Vv);
  alpha *= 0.2 + 0.8 * seen;
  vec3 col = uMoonCol * (phase * (0.1 + 0.9 * Tm) * 0.66 + 0.055) + uSkyAmb * 0.8 * (0.3 + 0.7 * Ts);
  vec3 Lf = uFlashPos - p; float d2 = dot(Lf, Lf);
  col += uFlashCol / (1.0 + d2 * 0.16) * 0.4;
  if (uSearch > 0.0){
    vec3 Ls = normalize(uLampPos - p);
    col += vec3(0.84, 0.95, 1.12) * uSearch * lampOn(p) * lampSeen(p) * seen * seen * (0.1 + 1.5 * hg(dot(-Vv, Ls), 0.5));
  }
  alpha *= behindWater(ch, vZ);
  if (V.y < 0.1){
    alpha *= mix(1.0, mix(0.16, 2.1, curtain(p, uCamPos, uTime)), smoothstep(0.1, -1.1, V.y));
    alpha = min(alpha, 0.8);
  }
  vCol = vec4(col * vec3(0.86, 0.93, 1.0), alpha);
}`;

  const FOAM_STEP = `
#include <common>
#include <noise>
${CLUMPS}
uniform sampler2D uFoam;
uniform float uDt, uTau, uTime, uInit;
out vec4 o;
void main(){
  const float S = ${glf(FOAM_SIZE)};
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uFoam, 0));
  vec2 p = (uv - 0.5) * S;
  if (uInit > 0.5){ o = vec4(0.0, p, 0.0); return; }
  float r = length(p); vec2 dir = p / max(r, 1e-3);
  float lobe = vnoise(vec3(dir * 2.3, 1.7)), lobe2 = vnoise(vec3(dir * 5.1, 8.3));
  float gain = 0.05 + 3.4 * lobe * lobe * lobe + 1.3 * lobe2 * lobe2;
  float push = uTau > 0.0 ? (2.4 * exp(-uTau * 1.1) * smoothstep(0.1, 1.0, r) * smoothstep(4.0, 1.5, r) + 0.22 * exp(-uTau * 0.42) * smoothstep(0.5, 2.0, r) * smoothstep(7.0, 3.0, r)) * gain : 0.0;
  float e = 0.05;
  vec2 q = p * 0.75 + vec2(0.0, uTime * 0.08);
  float n0 = vnoise2(q), nx = vnoise2(q + vec2(e, 0.0)), ny = vnoise2(q + vec2(0.0, e));
  vec2 curl = vec2(ny - n0, -(nx - n0)) / e;
  vec2 v = dir * push + vec2(0.07, 0.015) * (1.0 + 2.0 * smoothstep(6.0, 7.5, uTau)) + curl * 0.06 * (uTau > 0.0 ? 1.0 : 0.35);
  vec4 c = textureLod(uFoam, uv - v * uDt / S, 0.0);
  c.r *= exp(-uDt * (0.09 + 0.2 * smoothstep(0.7, 1.5, c.r)));
  c.a *= exp(-uDt * 2.2);
  if (uTau > 0.0 && uTau < 1.6){
    float nz = fbm2(p * 2.3, 4);
    float arm = vnoise(vec3(dir * 2.6, 3.1));
    float rr = r / (0.55 + 2.2 * arm * arm);
    float foot = smoothstep(2.3, 0.4, rr + (nz - 0.5) * 3.0);
    c.r += foot * uDt * 2.6 * (1.0 - smoothstep(0.9, 1.6, uTau)) * (0.12 + 2.3 * sq(fbm2(p * 4.0 + 3.0, 3)));
  }
  if (uTau > 0.25 && uTau < 5.5){
    float nz = fbm2(p * 3.1 + vec2(uTime * 0.6, -uTime * 0.4), 4);
    float boil = smoothstep(mix(2.3, 3.1, smoothstep(2.0, 3.6, uTau)), 0.6, r + (nz - 0.5) * 2.6);
    c.r += boil * uDt * 1.6 * smoothstep(0.25, 0.8, uTau) * (1.0 - smoothstep(3.8, 5.5, uTau)) * (0.3 + 1.6 * sq(fbm2(p * 5.0 + 11.0, 3)));
  }
  for (int i = 0; i < 16; i++){
    vec4 h = hashI4(uvec4(uint(i), 3u, 53u, 17u));
    float t0 = 0.3 + 2.0 * h.x;
    if (uTau < t0 || uTau > t0 + 0.3) continue;
    float a = h.y * TAU;
    vec2 ax = vec2(cos(a), sin(a));
    vec2 cp = p - ax * (1.6 + 3.0 * h.z);
    cp = vec2(dot(cp, ax) / 1.6, dot(cp, vec2(-ax.y, ax.x)));
    float rad = 0.22 + 0.45 * h.w;
    float m = smoothstep(rad, rad * 0.2, length(cp) + (fbm2(p * 5.0, 3) - 0.5) * rad * 2.0);
    c.r += m * uDt * 3.2;
    c.a += m * uDt * 4.0;
  }
  for (int i = max(int(floor((uTau - 2.9) / 0.155)) - 1, 0); i < min(int(ceil((uTau - 2.6) / 0.155)) + 1, 24); i++){
    float tc; vec4 h = clumpHit(i, tc);
    if (uTau < tc || uTau > tc + 0.3) continue;
    float rad = h.z * 1.25;
    float m = smoothstep(rad, rad * 0.15, length(p - h.xy) + (fbm2(p * 6.0 + float(i), 3) - 0.5) * rad * 2.2);
    c.r += m * uDt * 2.6;
    c.a += m * uDt * 6.0;
  }
  for (int i = 0; i < 18; i++){
    vec4 h = hashI4(uvec4(uint(i), 9u, 29u, 71u));
    float t0 = 3.4 + 4.0 * h.x;
    if (uTau < t0 || uTau > t0 + 0.55) continue;
    float a = h.y * TAU;
    vec2 cp = p - vec2(cos(a), sin(a)) * 1.25 * h.z - vec2(0.3, 0.0);
    float rad = 0.2 + 0.36 * h.w;
    float m = smoothstep(rad, 0.0, length(cp) + (fbm2(p * 4.5 + float(i), 3) - 0.5) * rad * 2.6);
    c.r += m * uDt * 2.8;
    c.a += m * uDt * 1.5;
  }
  c.r *= exp(-uDt * (0.35 * smoothstep(6.5, 8.0, uTau) + 6.0 * smoothstep(9.2, 9.85, uTime)));
  o = vec4(min(c.r, 1.5), c.g, c.b, min(c.a, 2.0));
}`;
  const FOAM_VS = `
#include <common>
uniform sampler2D uPosAge, uData;
uniform int uWidth;
flat out float vGain;
flat out float vSeed;
void main(){
  ivec2 px = ivec2(gl_VertexID % uWidth, gl_VertexID / uWidth);
  vec4 D = texelFetch(uData, px, 0);
  float y = fract(D.y * 7.7);
  gl_PointSize = 2.0 + 6.0 * y * y * y;
  vGain = 0.5 + 1.8 * y;
  vSeed = fract(D.y * 91.3) * 6.2832;
  if (D.w < 9.5){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 P = texelFetch(uPosAge, px, 0);
  gl_Position = vec4(P.xz / ${glf(FOAM_SIZE)} * 2.0, 0.0, 1.0);
}`;
  const FOAM_FS = `
uniform float uStamp;
flat in float vGain;
flat in float vSeed;
out vec4 o;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = atan(q.y, q.x);
  float k = 1.0 - dot(q, q) * (1.0 + 0.5 * sin(a * 3.0 + vSeed) + 0.25 * sin(a * 5.0 - vSeed * 2.0)); if (k <= 0.0) discard;
  o = vec4(uStamp * k * vGain, 0.0, 0.0, uStamp * k * 3.0);
}`;

  const BEAM = `
#include <common>
#include <noise>
#include <noisetex>
#include <scenedepth>
uniform vec3 uLampPos, uLampAim;
uniform float uSearch, uTime, uFrame, uColumn;
uniform sampler2D uZs, uBlurT;
uniform vec3 uFwd;
out vec4 o;
float throughColumn(vec3 a, vec3 b){
  vec3 d = b - a; float len = length(d); d /= len;
  float A = dot(d.xz, d.xz), B = dot(a.xz, d.xz), C = dot(a.xz, a.xz) - 3.2;
  float h = B * B - A * C;
  if (h <= 0.0 || A < 1e-5) return 0.0;
  h = sqrt(h);
  return max(min((-B + h) / A, len) - max((-B - h) / A, 0.0), 0.0);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 rd = rayDir(gl_FragCoord.xy), ro = uCamPos;
  float tmax = min(sceneDistance(uv), 70.0);
  vec3 w0 = ro - uLampPos;
  float b = dot(rd, uLampAim), d = dot(rd, w0), e = dot(uLampAim, w0);
  float den = max(1.0 - b * b, 0.002);
  float tc = clamp((b * e - d) / den, 0.0, tmax);
  float sc = max(dot(ro + rd * tc - uLampPos, uLampAim), 0.0);
  vec3 near_ = ro + rd * tc - uLampPos;
  if (length(near_ - uLampAim * dot(near_, uLampAim)) > (0.06 + sc * 0.022) * 2.6 + 0.3) discard;
  float half_ = (0.08 + sc * 0.026) / sqrt(den) * 1.8;
  float sHit = uLampAim.y < -0.001 ? uLampPos.y / -uLampAim.y : 1e4;
  float ta = max(tc - half_, 0.0), tb = min(tc + half_, tmax);
  float acc = 0.0;
  float zw = textureLod(uZs, uv, 0.0).r, hide = step(zw, 1e4) * (1.0 - exp(-textureLod(uBlurT, uv, 0.0).r * 5.0)), zRay = dot(rd, uFwd);
  float j = ign(gl_FragCoord.xy + 5.588238 * uFrame);
  int n = den < 0.02 ? 28 : 14;
  float st = (tb - ta) / float(n);
  for (int i = 0; i < n; i++){
    float t = ta + st * (float(i) + j);
    vec3 x = ro + rd * t - uLampPos;
    float s = dot(x, uLampAim);
    if (s < 0.0) continue;
    float radial = length(x - uLampAim * s);
    float rad = 0.07 + s * 0.026;
    float k = exp(-sq(sq(radial / rad)) * 1.1) * (1.0 - smoothstep(sHit * 0.86, sHit * 1.04, s));
    float n1 = textureLod(uNoise, (x + vec3(sin(uTime * 0.628) * 0.9, cos(uTime * 0.628) * 0.4, 0.0)) * 0.19, 0.0).r, n2 = textureLod(uNoise, x * 0.55 + vec3(0.0, sin(uTime * 0.628) * 0.6, 0.0), 0.0).g;
    float fog = 0.6 + 0.6 * n1 * n1 + 0.7 * n2 * n2 * n2;
    float ground = smoothstep(-0.05, 0.3, ro.y + rd.y * t);
    float block = uColumn > 0.0 ? exp(-throughColumn(uLampPos, ro + rd * t) * uColumn * 0.34) : 1.0;
    acc += k * fog * ground / (rad * 1.0 + 0.4) * st * exp(-s * 0.02 - sq(max(s - 25.0, 0.0) * 0.085)) * block * (1.0 - hide * smoothstep(-0.2, 0.5, t * zRay - zw));
  }
  float mu = dot(-rd, uLampAim);
  float ph = 0.6 + 2.0 * pow(max(mu, 0.0), 6.0);
  o = vec4(vec3(0.68, 0.86, 1.16) * acc * uSearch * ph * 0.03 * min(sqrt(den / 0.02), 1.0), 0.0);
}`;

  const GLINTS = `
#include <common>
#include <camera>
#include <scenedepth>
#include <waterheight>
uniform vec3 uLamps[6];
uniform vec3 uBuoyLamp, uLampPos, uLampAim;
uniform float uBlink, uSearch, uTau, uColumn;
out vec4 o;
${HARBOR_GLSL}
float seen(vec3 a, vec3 b){
  vec3 d = b - a; float len = length(d); d /= len;
  float A = dot(d.xz, d.xz), B = dot(a.xz, d.xz), C = dot(a.xz, a.xz) - 3.6;
  float h = B * B - A * C;
  if (uColumn <= 0.0 || h <= 0.0 || A < 1e-5) return 1.0;
  h = sqrt(h);
  return exp(-max(min((-B + h) / A, len) - max((-B - h) / A, 0.0), 0.0) * uColumn * 0.9);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 rd = rayDir(gl_FragCoord.xy), ro = uCamPos;
  float tsc = sceneDistance(uv);
  vec3 col = vec3(0.0);
  float px = length(rayDir(gl_FragCoord.xy + vec2(1.0, 0.0)) - rd);
  int lamps = abs(rd.y) < 0.05 ? ${HARBOR.length} : 0;
  for (int i = 0; i < lamps; i++){
    vec3 L = HP[i] - ro; float D = length(L);
    vec3 e = rd - L / D; float a2 = dot(e, e) / (px * px);
    if (a2 > 400.0 || D > tsc + 1.0) continue;
    float on = HC[i].r > 4.0 * HC[i].g || HC[i].g > 4.0 * HC[i].r ? 0.8 : 1.0;
    col += HC[i] * on * (1.15 * exp(-a2 * 0.75) + 0.05 * exp(-a2 * 0.035)) * seen(ro, HP[i]);
  }
  for (int i = 0; i < 6; i++){
    vec3 lp = uLamps[i];
    float tl = dot(lp - ro, rd);
    if (tl > tsc + 0.3) continue;
    float d2 = dot(ro + rd * tl - lp, ro + rd * tl - lp);
    vec3 lc = i == 4 ? vec3(1.0, 0.08, 0.05) : vec3(1.0, 0.62, 0.26);
    float gain = i == 0 ? 1.1 : i == 1 ? 0.45 : i == 2 ? 0.9 : i == 3 ? 0.55 : i == 4 ? 0.8 : 0.65;
    col += lc * (0.0012 / (d2 + 0.0012) * 0.6 + 0.0005 / (d2 + 0.05)) * 0.8 * gain * seen(ro, lp);
  }
  float tl = dot(uLampPos - ro, rd);
  if (uSearch > 0.0 && tl < tsc + 0.3){
    float d2 = dot(ro + rd * tl - uLampPos, ro + rd * tl - uLampPos);
    float facing = 0.2 + 0.8 * pow(max(dot(uLampAim, normalize(ro - uLampPos)), 0.0), 3.0);
    col += vec3(1.0, 0.9, 0.72) * uSearch * facing * (0.0024 / (d2 + 0.0022) + 0.0011 / (d2 + 0.06)) * seen(ro, uLampPos);
  }
  if (uBlink > 0.01){
    vec3 bl = uBuoyLamp + vec3(0.0, (fxWaterHeight(uBuoyLamp.xz) - uSeaLevel) * 0.85 - 0.07, 0.0);
    float tb = clamp(dot(bl - ro, rd), 0.0, tsc + 0.15);
    float dl = length(ro + rd * tb - bl);
    col += vec3(1.0, 0.06, 0.03) * uBlink * (0.0006 / (dl * dl + 0.004));
  }
  o = vec4(col, 0.0);
}`;

  const MIST_MEDIUM = `
#include <noise>
uniform vec3 uMistEye;
${CURTAIN}
uniform float uMistDensity, uMistLate, uMistTime, uMistFall;
uniform vec3 uMistFlash, uMistFlashPos, uMistLampPos, uMistLampAim, uMistLamp;
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  float d = min(s.z, 3.0) * smoothstep(mix(0.05, 0.004, uMistFall), mix(0.35, 0.06, uMistFall), s.z);
  sigmaT = uMistDensity * d * (0.2 + 1.6 * n * n);
  float sway = 0.0;
  if (sigmaT > 0.0) sway = 0.4 * sin(p.y * 2.3 + p.x * 1.3 - p.z * 1.9) + 0.24 * sin(p.y * 5.3 - p.x * 2.2 + p.z * 1.1) + 0.14 * sin(p.y * 11.7 + p.z * 4.0);
  if (uMistFall < 1.0 && sigmaT > 0.0){
    float riseN = vnoise2(vec2(p.x * 3.4 + p.z * 2.1 + sway, p.y * 0.75 - p.z * 0.4 - uMistTime * 3.0));
    sigmaT *= mix(mix(0.4, 1.6, smoothstep(0.34, 0.66, riseN)), 1.0, uMistFall);
  }
  if (uMistFall > 0.0 && sigmaT > 0.0){
    float l6 = uMistLate * uMistLate * uMistLate; l6 *= l6;
    sigmaT *= mix(1.0, mix(mix(0.1, 0.55, l6), mix(2.0, 1.45, l6), curtain(p, uMistEye, uMistTime)), uMistFall);
  }
  if (uMistFall > 0.0 && sigmaT > 0.0){
    float er = vnoise(vec3(p.x * 1.15 - uMistTime * 0.9 + sway * 0.5, p.y * 1.25 - uMistTime * 0.5, p.z * 1.15 - uMistTime * 0.3));
    er = er * 0.62 + 0.38 * vnoise2(vec2(p.x * 4.1 + p.z * 1.9 - uMistTime * 1.1, p.y * 3.3 - p.z * 1.2 - uMistTime * 1.6 + sway));
    sigmaT *= mix(1.0, 2.1 * smoothstep(0.38, 0.64, er), 0.92 * uMistFall * (1.0 - smoothstep(0.9, 2.1, p.y)));
  }
  albedo = vec3(0.8, 0.86, 0.93) * mix(1.0, 0.62, uMistLate);
  vec3 L = uMistFlashPos - p; float d2 = dot(L, L);
  emission = uMistFlash * sigmaT / (1.0 + d2 * 0.3);
  vec3 x = p - uMistLampPos; float sa = dot(x, uMistLampAim);
  if (sa > 0.0){
    float rad = 0.25 + sa * 0.036;
    vec3 q = x - uMistLampAim * sa;
    emission += uMistLamp * sigmaT * exp(-dot(q, q) / (rad * rad) * 1.5);
  }
}
`;
  const MIST_SOURCE = `
uniform float uT0;
uniform sampler2D uMistFoam;
${PG_READ}
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  float tau = t - uT0;
  s.z *= exp(-dt * (1.6 * smoothstep(6.3, 8.6, tau) + 5.0 * smoothstep(9.2, 9.75, t)));
  float away = max(smoothstep(1.3, 2.3, length(p.xz)), smoothstep(4.2, 5.2, tau));
  s.z *= exp(-dt * 3.0 * smoothstep(5.2, 7.2, p.y) * max(smoothstep(6.8, 8.2, p.y), away) * smoothstep(2.0, 2.8, tau));
  if (s.z > 0.0 && p.y > 3.6 && tau > 2.6){
    float loose = max(smoothstep(6.8, 8.2, p.y), smoothstep(3.6, 5.0, p.y) * away);
    s.z *= exp(-dt * 4.0 * loose * (1.0 - smoothstep(0.05, 0.4, pgAt(p).r)) * smoothstep(2.6, 3.2, tau));
  }
  if (tau < 0.0) return;
  addVel.x += dt * 1.5 * smoothstep(6.0, 7.0, tau);
  float r = length(p.xz);
  float n1 = gnoise(p * 2.6 + 5.0), n2 = gnoise(p * 2.6 + 19.0), n3 = gnoise(p * 1.7 + 37.0 + vec3(0.0, -tau, 0.0));
  if (tau < 0.24){
    for (int i = 0; i < 16; i++){
      vec4 h = hashI4(uvec4(uint(i), 5u, 71u, 3u));
      float a = h.x * TAU, out_ = 0.35 + 0.9 * h.z;
      vec3 dir = normalize(vec3(cos(a) * out_, 0.05 + 0.3 * h.y, sin(a) * out_));
      vec3 c = dir * (0.4 + tau * (3.0 + 7.0 * h.w));
      vec3 rel = p - c;
      rel -= dir * dot(rel, dir) * 0.4;
      float d = length(rel) + 0.22 * n1, rad = 0.09 + 0.15 * fract(h.x * 7.0);
      if (d < rad * 2.5){
        float m = exp(-sq(d / rad)) * smoothstep(-0.1, 0.4, n2);
        s.z += 0.6 * m * dt / 0.24;
        addVel += dir * 5.0 * m * dt;
      }
    }
  }
  if (tau > 0.12 && tau < 6.5){
    vec4 pg = pgAt(p);
    float thinned = smoothstep(2.4, 4.0, tau);
    if (pg.r > 0.02){
      vec3 ubar = pg.gba / pg.r;
      float m = smoothstep(mix(0.3, 0.03, thinned), mix(3.5, 1.5, thinned), pg.r) * (1.0 + 0.5 * thinned * smoothstep(1.8, 0.2, p.y));
      float billow = smoothstep(-0.12, 0.55, gnoise(p * 2.3 + vec3(0.0, -tau * 1.9, 0.0)) + 0.55 * gnoise(p * 5.1 + vec3(3.0, -tau * 2.6, 1.0)));
      float target = 1.15 * m * (0.08 + 1.15 * billow) * (1.0 - 0.38 * smoothstep(3.0, 6.5, tau))
                   * smoothstep(0.07, 0.34, tau) * smoothstep(0.0, 0.5, p.y + 0.6 * smoothstep(1.0, 2.0, tau))
                   * (1.0 - smoothstep(6.2, 8.2, p.y) * smoothstep(2.0, 2.8, tau))
                   * (1.0 - (0.6 + 0.3 * smoothstep(1.2, 2.3, r)) * smoothstep(1.5, 0.3, p.y) * (1.0 - smoothstep(1.8, 2.8, tau)));
      s.z += max(target - s.z, 0.0) * (1.0 - exp(-dt * 10.0));
      addVel += (ubar - vel) * (1.0 - exp(-dt * 6.0)) * m;
    }
  }
  if (p.y < 1.8 && tau > 1.0){
    float fresh = textureLod(uMistFoam, p.xz / ${glf(FOAM_SIZE)} + 0.5, 0.0).a;
    float m = saturate(fresh * 1.6) * smoothstep(1.7, 0.0, p.y - 0.5 * n1) * smoothstep(-0.1, 0.45, n2 + 0.25);
    s.z += m * dt * 2.3 * (1.0 - smoothstep(5.8, 7.4, tau));
    addVel.y += m * dt * 2.2;
    addVel.xz += normalize(p.xz + vec2(1e-3)) * m * dt * 1.2;
  }
  if (tau > 3.4 && tau < 7.0 && p.y < 1.6 && r < 4.6){
    float bank = smoothstep(3.6, 1.2, r + 1.5 * n1 + 0.8 * n3) * smoothstep(1.0, 0.05, p.y - 0.45 * n2);
    float k = smoothstep(3.4, 4.6, tau) * (1.0 - smoothstep(5.9, 7.0, tau));
    s.z += max(0.34 * bank * k * smoothstep(0.02, 0.5, n2 + 0.7 * n1) - s.z, 0.0) * (1.0 - exp(-dt * 3.0));
  }
  if (tau > 2.6 && tau < 7.0){
    for (int i = 0; i < 11; i++){
      vec4 h = hashI4(uvec4(uint(i), 9u, 13u, 29u));
      float t0 = 2.6 + 1.9 * h.y;
      float u = tau - t0;
      if (u < 0.0 || u > 3.4) continue;
      float a = (float(i) + 1.1 * h.x) / 11.0 * TAU + 0.6 * sin(float(i) * 3.1);
      vec2 d = vec2(cos(a), sin(a));
      float len = 0.8 + 3.0 * h.z * h.z;
      float R = 0.9 + len * (1.0 - exp(-u * 1.1));
      float along = dot(p.xz, d), across = dot(p.xz, vec2(-d.y, d.x)) + 0.28 * n1;
      float w = 0.18 + 0.3 * h.w + 0.1 * u;
      float m = exp(-sq((along - R) / (0.38 + 0.22 * u)) - sq(across / w)) * smoothstep(1.1 + 0.6 * n2, 0.05, p.y - 0.18 * u);
      if (m < 0.002) continue;
      float k = smoothstep(0.0, 0.35, u) * (1.0 - smoothstep(1.9, 3.4, u));
      s.z += m * k * dt * 7.5 * (1.0 - 0.5 * smoothstep(0.2, 0.9, -d.x));
      addVel.xz += d * m * k * dt * 3.0;
      addVel.y += m * k * dt * (0.5 + n2);
    }
  }
}
`;

  FX.register({
    id: 'water',
    title: 'Depth charge',
    order: 5,
    blurb: 'A depth charge bursts in a moonlit bay and throws up a great column of white water.',
    duration: DUR,
    simRate: 60,
    taa: 0.8,
    create(ctx) {
      const G = ctx.G, gl = G.gl;
      const nW = ctx.pick({ low: 90000, medium: 160000, high: 290000, ultra: 400000 });
      const nS = ctx.pick({ low: 30000, medium: 60000, high: 120000, ultra: 180000 });
      const radius = 0.0295 * Math.pow(290000 / nW, 1 / 3);
      const fsize = ctx.pick({ low: [64, 48, 64], medium: [80, 64, 80], high: [104, 72, 104], ultra: [128, 88, 128] });

      const fluid = ctx.fluid({
        size: fsize, voxel: 13 / fsize[0], source: MIST_SOURCE, medium: MIST_MEDIUM,
        params: {
          buoyancy: 0.0, weight: 0.16, vorticity: 10, turbulence: 1.5, turbFreq: 1.1, turbScroll: 0.25, damping: 0.35,
          wind: [0.75, 0.0, 0.16], windRate: 0.5, maxSpeed: 9, smokeDissipation: 0.55, cooling: 0, coolingLinear: 0.05,
          ignition: 100, vcycles: 1, coarseIters: 16, restPeriod: 1.4,
        },
      });
      const vol = ctx.volume(fluid, {
        medium: {
          uMistDensity: 1.0, uMistLate: 0, uMistTime: 0, uMistFall: 0, uMistFlash: [0, 0, 0], uMistFlashPos: [0, 0.4, 0],
          uMistLampPos: SEARCH_POS, uMistLampAim: [0, 0, 1], uMistLamp: [0, 0, 0],
        },
        params: {
          sunDir: MOON_VIS, sunColor: [0.03, 0.042, 0.07], skyColor: [0.04, 0.062, 0.11], groundColor: [0.018, 0.03, 0.045],
          g1: 0.75, g2: -0.15, phaseBlend: 0.25, detailScale: 1.25, detail: 0.9, erodeRef: 0.3, warp: 0.07, tempDetail: 0,
          stepVoxels: 1.3, fireScatter: 0.0, resolution: 0.5, densityCut: 0.01, temporal: 0.84,
        },
      });

      const water = ctx.particles({ count: nW, update: WATER_UPDATE, look: HIDDEN_LOOK });
      const spray = ctx.particles({ count: nS, update: SPRAY_UPDATE, look: HIDDEN_LOOK, fluid });
      const world = ctx.world({
        preset: 'night', shadowRadius: 50, shadowCenter: [-12, 0, -44],
        sky: {
          sunDir: MOON_VIS, sun: [0.56, 0.7, 1.03], ambSky: [0.135, 0.19, 0.31], lakes: 0,
          air: { haze: 1.5, elevation: 14, albedo: 0.06, gain: 0.15, tint: [0.88, 0.98, 1.14] }, weather: { kind: 'cumulus', cover: 0.4, seed: 1, high: 0.45, soft: 3.2, rough: 1.3, ext: 22 },
          top: [0.0022, 0.0042, 0.02], horizon: [0.024, 0.044, 0.09], sunHorizon: [0.033, 0.069, 0.101], band: [0.002, 0.012, 0.018],
          moonSize: 0.55, aureole: 1.4, disc: 0.75, stars: 0.34, galaxy: 0.12, drift: 0.04,
          clouds: 0.4, cloudSeed: CLOUD_SEED, cloudScale: 1.9, cloudBank: 1.0, cirrus: 0.3, cloudAmb: 1.3, cloudSun: 0.55,
          ridge: [0.09, 0.046, 0.02, 0.85], ridgeLit: 0.9, fog: [0.0068, 0.14, 0, 0.75],
        },
        terrain: {
          size: 600, inner: 70, center: [-12, -24], height: TERRAIN_HEIGHT,
          layers: { base: 'gravel', patch: 'grass', cliff: 'water_cliff' }, patch: [0.09, 0.04, 0.1], cliff: [0.74, 0.9], scale: [1.4, 1.0, 1.7, 1.0], mod: TERRAIN_MOD,
        },
        water: {
          kind: 'ocean', wind: [6.5, 3.0], waveHeight: 0.42, swell: { height: 0.2, length: 26, dir: [0.35, 0.94] }, whitecaps: 0, foamLife: 1.1, mss: 0.022,
          capSlope: 0.0062, calm: 0.85,
          obstacles: BIG_ROCKS.filter((k) => !(k.z > 8 && k.x < -2.8)).slice(0, 24).map((k) => [k.x, k.z, k.r * 0.95, 0.25]),
          shoreFoam: 0.35, shoreWidth: 0.2,
          displace: SEA_DISPLACE, mod: SEA_MOD, reflect: SEA_REFLECT,
        },
        trees: { species: { spruce: 1, juniper: 0.0001 }, positions: CROWN, tint: [0.66, 0.72, 0.82], center: [-40, -40], radius: 44, inner: 0, spacing: 1.7, coverage: 0.36, scale: 0.15, shadows: false, mask: (x, z) => (capeD(x, z) < -7.5 ? 1 : 0) },
      });
      world.items.splice(world.items.indexOf(world.water), 0, buildRocks(ctx, world));
      const P = (fs, vs, name) => G.program(fs, { vs, name: 'water/' + name });
      {
        const sea = world.water;
        sea.pSpectrum = P(LOOP_SPECTRUM, undefined, 'loopSpectrum');
        sea.fftTime = null;
        const simulate = sea._simulate.bind(sea), surface = sea.surfaceUniforms.bind(sea);
        sea._simulate = (t) => simulate(t * SEA_PERIOD / DUR);
        sea.surfaceUniforms = (w, t) => ({ ...surface(w, t), uSeaTime: 4.0 + 2.6 * Math.sin(OM * (t ?? sea.time ?? 0)) });
      }
      const prog = {
        lz: P(LMAP_Z, LMAP_VS, 'lightZ'),
        lop: P(LMAP_OP, LMAP_VS, 'lightOpacity'),
        depth: P(IMP_DEPTH, IMP_VS, 'impostorDepth'),
        thick: P(IMP_THICK, IMP_VS, 'impostorThick'),
        nrf: P(NRF, undefined, 'narrowRange'),
        blur: P(BLUR, undefined, 'blur'),
        copy: P(COPY, undefined, 'copy'),
        aoPrep: P(AO_PREP, undefined, 'aoPrep'),
        flatten: P(FLATTEN, undefined, 'flatten'),
        comp: P(COMPOSITE, undefined, 'composite'),
        mend: P(MEND, undefined, 'mend'),
        refl: P(REFL_FS, REFL_VS, 'reflection'),
        spray: P(SPRAY_FS, SPRAY_VS, 'spray'),
        drops: P(DROPS_FS, DROPS_VS, 'drops'),
        strand: P(STRAND_FS, STRAND_VS, 'strands'),
        foam: P(FOAM_STEP, undefined, 'foamStep'),
        stamp: P(FOAM_FS, FOAM_VS, 'foamStamp'),
        beam: P(BEAM, undefined, 'beam'),
        glints: P(GLINTS, undefined, 'glints'),
        stackRefl: P(STACK_REFL, undefined, 'stackRefl'),
        glitter: P(GLITTER, undefined, 'glitter'),
        splat: P(PG_SPLAT_FS, PG_SPLAT_VS, 'gridSplat'),
        gblur: P(PG_BLUR, undefined, 'gridBlur'),
        ship: P(SHIP_FS, SHIP_VS, 'ship'),
        buoy: P(BUOY_FS, undefined, 'buoy'),
        rig: P(RIG_FS, RIG_VS, 'rigging'),
        cloudCut: P(CLOUD_CUT, undefined, 'cloudCut'),
        cloudCutFine: P(CLOUD_CUT_FINE, undefined, 'cloudCutFine'),
      };

      const cutFine = () => {
        const sky = world._sky, h = sky?.hero;
        if (!h?.half || !h.at || h.cut) return;
        h.cut = true;
        G.bind(sky.atlas, h.at);
        G.setState({ blend: 'add' });
        gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
        G.use(prog.cloudCutFine, { uRect: h.at, uView: [h.az - h.half, 2 * h.half, h.lo, h.range] });
        gl.bindVertexArray(G.vao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        G.setState({});
      };
      const cutCloud = () => {
        cutFine();
        const sky = world._sky;
        if (!sky?.atlas || !sky.hasClouds || sky.atlas.cut === sky.parts.cloud) return;
        const W = sky.w, H = sky.cloudRows, col = (a) => Math.floor((a / 360) * W), row = (e) => Math.round(Math.pow(e / 90, 0.7) * (H - 1));
        G.bind(sky.atlas, [col(196.4), row(5.5), col(203.1) - col(196.4) + 1, row(10.0) - row(5.5) + 1]);
        G.setState({ blend: 'add' });
        gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
        G.use(prog.cloudCut, { uSize: [W, H] });
        gl.bindVertexArray(G.vao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        G.setState({});
        sky.atlas.cut = sky.parts.cloud;
        world._bakeEnv(sky);
        G.setState({});
      };
      const ensureSky = world._ensureSky;
      if (ensureSky) world._ensureSky = function () { ensureSky.call(this); cutCloud(); };
      cutCloud();

      const hullMesh = ctx.mesh(shipGeometry(), { attribs: [4], max: 1 });
      const lines = shipLines();
      const radarAt = lines.length;
      const quadGeo = {
        positions: new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]),
        normals: new Float32Array(12),
        indices: new Uint32Array([0, 1, 2, 2, 1, 3]),
      };
      const rig = ctx.mesh(quadGeo, { attribs: [4, 4], max: lines.length + 8 });
      lines.forEach((l, i) => rig.data.set(l, i * 8));
      const shipU = { uShipPos: SHIP, uShipRot: [SHIP_C, SHIP_S, SHIP_SC], uHaze: [0.018, 0.029, 0.048] };
      const lampData = new Float32Array(LAMPS.flat());
      const shipMotion = (t) => {
        const j = t - T0 - 0.09, jolt = j > 0 ? Math.exp(-j * 9) * Math.sin(j * 38) : 0;
        const u = t - T0 - 1.4;
        const kick = u > 0 ? Math.exp(-u * 0.75) * FX.smoothstep(0, 0.5, u) * (1 - FX.smoothstep(5.5, 7.5, u)) : 0;
        return [0.022 * Math.sin(3 * OM * t) + 0.012 * jolt - 0.11 * kick * Math.sin(u * 2.4),
          0.035 * Math.sin(4 * OM * t + 1.0) + 0.02 * jolt + 0.13 * kick * Math.sin(u * 3.0)];
      };

      let setPieces = null;
      world.items.splice(world.items.indexOf(world.water), 0, {
        draw(w, f) {
          w.water._simulate(f.time);
          hullMesh.draw(f, prog.ship, setPieces.ship, 1, { cull: false });
          G.pass(prog.buoy, f.scene, { ...setPieces.buoy, ...w.water.surfaceUniforms(w, f.time) }, { depthTest: true, depthWrite: true });
          G.setState({});
        },
        drawShadow() {}, step() {}, reset() {},
      });

      const mres = ctx.pick({ low: 256, medium: 384, high: 512, ultra: 640 });
      const sres = ctx.pick({ low: 160, medium: 224, high: 288, ultra: 384 });
      const moonZ = G.target(mres, mres, ['r32f'], { depth: true, filter: 'nearest' });
      const moonOp = G.target(mres, mres, ['rgba16f']);
      const skyZ = G.target(sres, sres, ['r32f'], { depth: true, filter: 'nearest' });
      const skyOp = G.target(sres, sres, ['rgba16f']);
      const foamRes = ctx.pick({ low: 384, medium: 512, high: 768, ultra: 1024 });
      const foam = G.pingpong(foamRes, foamRes, ['rgba16f']);

      const gridA = G.target(PG.size[0], PG.size[1], ['rgba16f']);
      const gridB = G.target(PG.size[0], PG.size[1], ['rgba16f']);
      const buildGrid = () => {
        const s = water.state[water.idx];
        G.clear(gridA);
        draw(prog.splat, gridA, { uPosAge: s.colors[0], uVelLife: s.colors[1], uData: s.colors[2], uWidth: water.width, uW0: 0.25 * 290000 / nW },
          gl.POINTS, water.count * 2, 0, { blend: 'add' });
        G.pass(prog.gblur, gridB, { uSrc: gridA.tex, uAxis: [1, 0, 0] });
        G.pass(prog.gblur, gridA, { uSrc: gridB.tex, uAxis: [0, 1, 0] });
        G.pass(prog.gblur, gridB, { uSrc: gridA.tex, uAxis: [0, 0, 1] });
      };

      let S = null;
      const screen = (w, h) => {
        if (S && S.w === w && S.h === h) return S;
        if (S) for (const t of [S.depth, S.za, S.zb, S.thick, S.blurA, S.blurB, S.bg, S.bgd, S.refl, S.reflA, S.reflB, S.aoP, S.aoT, S.aoN, S.aoF]) G.destroyTarget(t);
        const hw = Math.max(2, Math.round(w / 2)), hh = Math.max(2, Math.round(h / 2));
        S = {
          w, h, hw, hh,
          depth: G.target(w, h, ['r32f'], { depth: true, filter: 'nearest' }),
          za: G.target(w, h, ['r32f'], { filter: 'nearest' }),
          zb: G.target(w, h, ['r32f'], { filter: 'nearest' }),
          thick: G.target(hw, hh, ['rgba16f', 'rgba16f']),
          blurA: G.target(hw, hh, ['rgba16f']),
          blurB: G.target(hw, hh, ['rgba16f']),
          bg: G.target(w, h, ['rgba16f']),
          bgd: G.target(w, h, ['r32f'], { filter: 'nearest' }),
          refl: G.target(hw, hh, ['rgba16f']),
          reflA: G.target(hw, hh, ['rgba16f']),
          reflB: G.target(hw, hh, ['rgba16f']),
          aoP: G.target(hw, hh, ['rgba16f']),
          aoT: G.target(hw, hh, ['rgba16f']),
          aoN: G.target(hw, hh, ['rgba16f']),
          aoF: G.target(hw, hh, ['rgba16f']),
        };
        return S;
      };

      const lz = norm(v3.scale(KEY, -1));
      const lx = norm(v3.cross([0, 1, 0], lz));
      const ly = v3.cross(lz, lx);
      let mapStep = -1, steps = 0, wet = false;

      const draw = (program, target, uniforms, mode, count, instances, state) => {
        G.bind(target);
        G.setState(state);
        G.use(program, uniforms);
        gl.bindVertexArray(G.vao);
        if (instances) gl.drawArraysInstanced(mode, 0, count, instances);
        else gl.drawArrays(mode, 0, count);
        G.setState({});
      };
      const stateTex = (p) => {
        const s = p.state[p.idx];
        return { uPosAge: s.colors[0], uVelLife: s.colors[1], uData: s.colors[2], uWidth: p.width };
      };

      const buildMaps = () => {
        if (mapStep === steps) return;
        mapStep = steps;
        if (!wet) {
          G.clear(moonZ, [1e4, 0, 0, 0], 1); G.clear(moonOp); G.clear(skyZ, [1e4, 0, 0, 0], 1); G.clear(skyOp);
          return;
        }
        const base = { ...stateTex(water), uRadius: radius, uC: LDIM.c };
        const moonU = { ...base, uAX: lx, uAY: ly, uAZ: lz, uHalf: LDIM.half, uRes: mres, uPointPx: 3 };
        G.clear(moonZ, [1e4, 0, 0, 0], 1);
        draw(prog.lz, moonZ, moonU, gl.POINTS, water.count, 0, { depthTest: true, depthWrite: true });
        G.clear(moonOp);
        draw(prog.lop, moonOp, { ...moonU, uZ0: moonZ.tex }, gl.POINTS, water.count, 0, { blend: 'add' });
        const skyU = { ...base, uAX: [1, 0, 0], uAY: [0, 0, -1], uAZ: [0, -1, 0], uHalf: LDIM.sky, uRes: sres, uPointPx: 3 };
        G.clear(skyZ, [1e4, 0, 0, 0], 1);
        draw(prog.lz, skyZ, skyU, gl.POINTS, water.count, 0, { depthTest: true, depthWrite: true });
        G.clear(skyOp);
        draw(prog.lop, skyOp, { ...skyU, uZ0: skyZ.tex }, gl.POINTS, water.count, 0, { blend: 'add' });
      };
      const mapUniforms = () => ({
        uMoonZ: moonZ.tex, uMoonOp: moonOp.tex, uSkyZ: skyZ.tex, uSkyOp: skyOp.tex,
        uLX: lx, uLY: ly, uLZ: lz, uLC: LDIM.c, uLHalf: LDIM.half, uSHalf: LDIM.sky, uKMoon: 0.72, uKSky: 0.27,
      });

      const flashColour = (tau) => {
        if (tau <= 0) return [0, 0, 0];
        const a = (Math.exp(-tau * 20) + 0.22 * Math.exp(-tau * 7)) * FX.smoothstep(0, 0.012, tau);
        return [0.95 * a, 1.4 * a, 1.5 * a];
      };
      const underGlow = (tau) => {
        if (tau <= 0) return [0, 0, 0];
        const a = Math.exp(-tau * 5.5) * FX.smoothstep(0, 0.015, tau);
        return [0.24 * a, 0.46 * a, 0.52 * a];
      };
      const omenGlow = () => 0;
      const buoyPose = (t) => {
        const gx = 0.09 * Math.sin(2 * OM * t + 0.5), gz = 0.07 * Math.sin(3 * OM * t + 2.0);
        const tau = t - T0;
        const hit = tau > 1.5 ? Math.exp(-(tau - 1.5) * 0.6) * FX.smoothstep(1.5, 1.9, tau) * (1 - FX.smoothstep(7.5, 8.8, tau)) : 0;
        const rx = gz * 0.9 + 0.07 * Math.sin(3 * OM * t + 1.0) + 0.2 * hit * Math.sin((tau - 1.5) * 4.2);
        const rz = -gx * 0.9 + 0.05 * Math.sin(4 * OM * t) + 0.16 * hit * Math.sin((tau - 1.5) * 3.6 + 1.0);
        const cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
        const m = new Float32Array([cz, sz, 0, -sz * cx, cz * cx, sx, sz * sx, -cz * sx, cx]);
        return { pos: [BUOY[0], 0.02 + 0.15 * hit * Math.sin((tau - 1.5) * 4.6), BUOY[2]], rot: m };
      };
      const blink = (t) => {
        const x = (t + 0.35) % 1.25;
        return FX.smoothstep(0.0, 0.05, x) * (1 - FX.smoothstep(0.28, 0.4, x));
      };
      const lampAim = (t) => {
        const tau = t - T0;
        const k = FX.easeInOut(FX.sat((tau - 0.55) / 1.25)) * (1 - FX.easeInOut(FX.sat((tau - 7.2) / 1.7)));
        const sway = Math.sin(2 * OM * t) * 0.3;
        const hunt = [-1.5 + 2.6 * Math.sin(2 * OM * t + 0.4), 0.0, -1.0 + 1.6 * Math.cos(2 * OM * t)];
        const top = [0.1 + sway, 4.0 - 3.0 * FX.smoothstep(4.0, 7.0, tau) + 0.25 * Math.sin(3 * OM * t), 0.0];
        return norm(v3.sub(v3.lerp(hunt, top, k), SEARCH_POS));
      };
      const searchAmt = () => 1.0;
      const bolt = (t) => {
        return 0;
      };
      const loopFade = (t) => 1 - 0.55 * FX.smoothstep(7.4, 9.2, t) - 0.45 * FX.smoothstep(9.2, 9.96, t);

      const dbg = { many: 1, strand: 1, drops: 1, spray: 1, mist: 1 };
      return {
        dbg,
        world,
        fluid,
        water,
        motion: (t) => (t > T0 && t < 2.8 ? { samples: 32 } : null),
        groundAt: () => 0.65,
        reset() {
          world.reset();
          fluid.reset();
          vol.reset();
          water.reset();
          spray.reset();
          for (let i = 0; i < 2; i++) {
            G.pass(prog.foam, foam.write, { uFoam: foam.read.tex, uInit: 1 });
            foam.swap();
          }
          steps = 0;
          mapStep = -1;
          wet = false;
          G.clear(gridB);
        },
        step(t, dt) {
          const tau = t - T0;
          wet = tau > 0;
          if (wet) buildGrid();
          water.step(t, dt, { uT0: T0, uPGrid: gridB.tex, uCoh: 2.0, uPress: 0.12 });
          const w = water.state[water.idx];
          spray.step(t, dt, { uT0: T0, uWPos: w.colors[0], uWVel: w.colors[1], uWData: w.colors[2], uWW: water.width, uWN: water.count, uPGrid: gridB.tex });
          G.pass(prog.foam, foam.write, { uFoam: foam.read.tex, uDt: dt, uTau: tau, uTime: t, uInit: 0 });
          if (wet) draw(prog.stamp, foam.write, { uPosAge: w.colors[0], uData: w.colors[2], uWidth: water.width, uStamp: 0.022 * 290000 / nW }, gl.POINTS, water.count, 0, { blend: 'add' });
          foam.swap();
          fluid.step(t, dt, { uT0: T0, uMistFoam: foam.read.tex, uPGrid: gridB.tex });
          world.step(t, dt);
          steps++;
        },
        camera(t) {
          const tau = t - T0;
          const s = Math.sin(Math.PI * FX.sat(t / DUR)) ** 2;
          const a = -0.06 + 0.13 * s;
          const rise = FX.smoothstep(0.05, 1.8, tau) * (1 - 0.6 * FX.smoothstep(3.8, 7.0, tau)) * (1 - FX.smoothstep(6.6, 8.6, tau));
          const R = 15.2 + 3.1 * rise - 0.4 * s;
          const pose = {
            eye: [Math.sin(a) * R, 1.85 + 0.25 * rise, Math.cos(a) * R],
            target: [0.1, 1.8 + 2.25 * rise, 0],
            fov: 41,
            floor: 0.65,
          };
          let amp = 0;
          if (tau > 0.0) amp += 0.03 * Math.exp(-tau * 6) * (1 - FX.smoothstep(1.5, 2.0, tau));
          if (tau > 0.22) amp += 0.11 * Math.exp(-(tau - 0.22) * 4.0) * (1 - FX.smoothstep(1.5, 2.0, tau));
          if (amp <= 0) return pose;
          const jolt = [0, 1, 2].map((k) => FX.noise1(t * 12, 5 + k) * amp * 0.6);
          return { ...pose, target: v3.add(pose.target, jolt) };
        },
        render(f) {
          const t = f.time, tau = t - T0;
          const lag = f.capture ? f.time - (f.frameTime ?? f.time) : 0, slice = f.slice ?? 0;
          const expo = (s_) => Math.max(s_ - slice * (f.samples ?? 1), slice);
          const s = screen(f.width, f.height);
          const cam = f.camera;
          buildMaps();
          const maps = mapUniforms();
          const flash = flashColour(tau);
          const column = 2.4 * FX.smoothstep(0.04, 0.5, tau) * (1 - FX.smoothstep(4.6, 7.4, tau));
          const flashPos = [0, -0.6 + 2.4 * FX.smoothstep(0.02, 0.6, tau), 0];
          const bp = buoyPose(t);
          const search = searchAmt(t);
          const aim = lampAim(t);
          const zap = bolt(t);
          const skyAmb = [0.04, 0.062, 0.105];
          const moonCol = [0.56, 0.72, 1.05];
          const camU = cam.uniforms(f.width, f.height);
          const common = {
            ...maps, uKey: KEY, uMoonVis: MOON_VIS, uMoonCol: moonCol, uSkyAmb: skyAmb,
            uFlashCol: flash, uFlashPos: flashPos, uLampPos: SEARCH_POS, uLampAim: aim, uSearch: search,
            uBolt: zap, uTau: tau, uTime: t, uNear: cam.near, uFar: cam.far, uFwd: cam.forward,
          };

          G.clear(s.refl);
          if (wet) draw(prog.refl, s.refl, { ...common, ...camU, ...stateTex(water), uPixelScale: cam.pixelScale * 0.5, uRadius: radius * 1.4, uLag: lag },
            gl.POINTS, water.count, 0, { blend: 'add' });
          G.pass(prog.blur, s.reflA, { uSrc: s.refl.tex, uDir: [1.3, 1.1] });
          G.pass(prog.blur, s.reflB, { uSrc: s.reflA.tex, uDir: [0, 1.8] });

          const under = underGlow(tau), omen = omenGlow(t), blinkK = blink(t);
          const lampAt = v3.add(bp.pos, [bp.rot[3] * 1.06, bp.rot[4] * 1.06, bp.rot[5] * 1.06]);
          const stand = FX.smoothstep(0.35, 1.1, tau) * (1 - FX.smoothstep(3.8, 6.0, tau));
          world.columnGlow = [0.55 * stand, 0.8 * stand, 1.3 * stand];
          const bounce = (k) => [flash[0] + 0.7 * k * stand, flash[1] + k * stand, flash[2] + 1.6 * k * stand];
          const shipLight = {
            ...shipU, uShipMot: shipMotion(t), uKey: KEY, uMoonVis: MOON_VIS, uSkyAmb: skyAmb.map((c) => c * 1.7), uFlashCol: bounce(14), uFlashPos: flashPos,
            uBolt: zap, uSearch: search, uLamps: new Float32Array(LAMPS.flatMap((l) => [l[0], l[1] + shipMotion(t)[1], l[2]])), uPixelScale: cam.pixelScale, uTime: t,
          };
          setPieces = {
            ship: shipLight,
            buoy: { ...camU, uBuoyPos: bp.pos, uBuoyRot: bp.rot, uMoonVis: MOON_VIS, uKey: KEY, uSkyAmb: skyAmb, uFlashCol: bounce(0.8), uFlashPos: flashPos, uBlink: blinkK },
          };
          const glow = tau > 0 ? Math.exp(-tau * 9.0) * FX.smoothstep(0, 0.03, tau) : 0;
          world.lights = [
            { pos: [0, -0.3, 0], color: [flash[0] * 1.2, flash[1] * 1.0, flash[2] * 1.05], radius: 2.0 },
            { pos: [0, -0.3, 0], color: [flash[0] * 0.3, flash[1] * 0.25, flash[2] * 0.26], radius: 1.0 },
            { pos: [0, -0.3, 0], color: [under[0] * 0.4 + 0.05 * glow, under[1] * 0.4 + 0.08 * glow, under[2] * 0.4 + 0.1 * glow], radius: 2.0 },
            { pos: [-9, 9, -2], color: [3.0, 5.0, 9.0], radius: 6.0 },
            { pos: lampAt, color: [0.14 * blinkK, 0.008 * blinkK, 0.004 * blinkK], radius: 0.25 },
            { pos: [LAMPS[1][0], LAMPS[1][1] + 0.3, LAMPS[1][2] + 0.6], color: [0.5, 0.3, 0.12], radius: 0.4 },
            { pos: [LAMPS[2][0], LAMPS[2][1] + 0.3, LAMPS[2][2] + 0.6], color: [0.5, 0.3, 0.12], radius: 0.4 },
          ];
          world.flashes = zap > 0.001 ? [{ dir: [-0.52, 0.16, -0.844], color: [1.5 * zap, 1.85 * zap, 3.0 * zap], size: 0.16 }] : [];
          const gust = tau > 0.2 ? Math.exp(-(tau - 0.2) * 1.3) * FX.smoothstep(0.2, 0.5, tau) : 0;
          if (world.veg) world.veg.wind = { dir: [-0.6, -0.8], strength: 0.7 + 1.6 * gust, gust: 1 };
          Object.assign(world.water.uniforms, {
            uFoam: foam.read.tex, uRefl: s.reflB.tex, uTau: tau, uOmen: omen, uLoopFade: loopFade(t), uSearch: search, uBlink: blinkK,
            uUnder: under, uLampPos: SEARCH_POS, uLampAim: aim, uBuoyLamp: lampAt, uLee: ledgeLee(t, world.water.N),
          });
          world.render(f);

          radarLines(t).forEach((l, i) => rig.data.set(l, (radarAt + i) * 8));
          rig.draw(f, prog.rig, { ...shipLight, uFlashCol: bounce(3) }, lines.length + 8, { blend: 'alpha', cull: false });
          const seaU = world.water.surfaceUniforms(world, t);
          G.pass(prog.copy, s.bg, { uSrc: f.scene.colors[0] });
          G.pass(prog.glitter, f.hdr, { ...f.cameraUniforms(), ...seaU, uSceneDepth: f.depth, uBg: s.bg.tex, uTime: t, uTau: tau, uMoonVis: MOON_VIS,
            uPixel: 1 / cam.pixelScale, uEyeH: Math.max(cam.eye[1], 1) });
          G.pass(prog.stackRefl, f.hdr, { ...f.cameraUniforms(), ...seaU, uSceneDepth: f.depth, uBg: s.bg.tex, uTime: t }, { blend: 'premult' });

          const imp = { ...stateTex(water), ...camU, uPixelScale: cam.pixelScale, uShutter: expo(1 / 80), uLag: lag, uRadius: radius, uFwd: cam.forward, uSceneDepth: f.depth, uNear: cam.near, uFar: cam.far, uTau: tau };
          G.clear(s.depth, [1e6, 0, 0, 0], 1);
          if (wet) draw(prog.depth, s.depth, { ...imp, uRScale: 1.0, uDScale: 1 }, gl.TRIANGLE_STRIP, 4, water.count, { depthTest: true, depthWrite: true });
          G.clear(s.thick);
          if (wet) draw(prog.thick, s.thick, { ...imp, uViewport: [s.hw, s.hh], uPixelScale: cam.pixelScale * s.hh / f.height, uRScale: 1.3, uDScale: f.height / s.hh },
            gl.TRIANGLE_STRIP, 4, water.count, { blend: 'add' });

          const nrf = { uPixelScale: cam.pixelScale, uWorldR: radius * 1.55 };
          let zsrc = s.depth.tex;
          for (const k of [5.5, 3.2, 1.6]) {
            G.pass(prog.nrf, s.za, { ...nrf, uZ: zsrc, uDir: [1, 0], uKScale: k });
            G.pass(prog.nrf, s.zb, { ...nrf, uZ: s.za.tex, uDir: [0, 1], uKScale: k });
            zsrc = s.zb.tex;
          }

          G.pass(prog.blur, s.blurA, { uSrc: s.thick.colors[0], uDir: [1.7, 0] });
          G.pass(prog.blur, s.blurB, { uSrc: s.blurA.tex, uDir: [0, 1.7] });

          const zRef = v3.len(v3.sub(cam.eye, [0, 2.5, 0]));
          const reach = cam.pixelScale * (s.hh / f.height) / zRef;
          G.pass(prog.aoPrep, s.aoP, { uZ: s.zb.tex, uZRef: zRef });
          G.pass(prog.blur, s.aoT, { uSrc: s.aoP.tex, uDir: [0.07 * reach, 0] });
          G.pass(prog.blur, s.aoN, { uSrc: s.aoT.tex, uDir: [0, 0.07 * reach] });
          G.pass(prog.blur, s.aoT, { uSrc: s.aoN.tex, uDir: [0.22 * reach, 0] });
          G.pass(prog.blur, s.aoF, { uSrc: s.aoT.tex, uDir: [0, 0.22 * reach] });

          G.pass(prog.flatten, s.za, { uZ: s.zb.tex, uAoNear: s.aoN.tex, uAoFar: s.aoF.tex, uT0s: s.thick.colors[0], uZRef: zRef });
          G.pass(prog.nrf, s.zb, { ...nrf, uZ: s.za.tex, uDir: [1, 0], uKScale: 1.6 });
          G.pass(prog.nrf, s.za, { ...nrf, uZ: s.zb.tex, uDir: [0, 1], uKScale: 1.6 });
          G.pass(prog.aoPrep, s.aoP, { uZ: s.za.tex, uZRef: zRef });
          G.pass(prog.blur, s.aoT, { uSrc: s.aoP.tex, uDir: [0.07 * reach, 0] });
          G.pass(prog.blur, s.aoN, { uSrc: s.aoT.tex, uDir: [0, 0.07 * reach] });
          G.pass(prog.blur, s.aoT, { uSrc: s.aoN.tex, uDir: [0.22 * reach, 0] });
          G.pass(prog.blur, s.aoF, { uSrc: s.aoT.tex, uDir: [0, 0.22 * reach] });
          const zShade = s.za.tex;

          G.pass(prog.copy, s.bg, { uSrc: f.scene.colors[0] });
          G.pass(prog.copy, s.bgd, { uSrc: f.depth });
          G.pass(prog.comp, f.scene, {
            ...common, ...camU, ...seaU, uColumn: column, uBg: s.bg.tex, uBgDepth: s.bgd.tex, uZs: zShade, uT0s: s.thick.colors[0], uT1s: s.thick.colors[1],
            uBlurT: s.blurB.tex, uAoNear: s.aoN.tex, uAoFar: s.aoF.tex, uZRef: zRef, uPixelScale: cam.pixelScale, uNoise: ctx.noise.noise, uCurl: ctx.noise.curl,
          }, { depthTest: true, depthWrite: true, depthFunc: 'always' });
          G.setState({});
          const mend = FX.smoothstep(1.85, 2.1, tau) * (1 - FX.smoothstep(3.0, 3.3, tau));
          if (mend > 0) {
            const m = cam.viewProj, cy = 2.0, cw = Math.max(m[7] * cy + m[15], 1);
            const heart = [((m[4] * cy + m[12]) / cw * 0.5 + 0.5) * f.width, ((m[5] * cy + m[13]) / cw * 0.5 + 0.5) * f.height];
            G.pass(prog.copy, s.bg, { uSrc: f.scene.colors[0] });
            G.pass(prog.mend, f.scene, { uSrc: s.bg.tex, uT0s: s.thick.colors[0], uAoFar: s.aoF.tex, uSceneDepth: s.bgd.tex, uZRef: zRef, uNear: cam.near, uFar: cam.far, uAmt: mend, uCtr: heart, uRad: 3.2 * cam.pixelScale / cw });
          }

          if (wet) G.pass(prog.copy, s.bg, { uSrc: f.scene.colors[0] });

          const fade = loopFade(t);
          const late = FX.smoothstep(2.2, 5.0, tau);
          const turned = FX.smoothstep(1.6, 2.8, tau);
          vol.medium.uMistDensity = FX.lerp(FX.lerp(0.2, 0.2, turned), 0.09, late) * (1 - 0.6 * FX.smoothstep(5.4, 7.0, tau)) * fade;
          vol.medium.uMistFall = turned;
          vol.medium.uMistEye = cam.eye;
          vol.medium.uMistLate = late;
          vol.medium.uMistTime = t;
          vol.medium.uMistFlash = [flash[0] * 0.2, flash[1] * 0.2, flash[2] * 0.2];
          vol.medium.uMistFlashPos = flashPos;
          vol.medium.uMistLampPos = SEARCH_POS;
          vol.medium.uMistLampAim = aim;
          vol.medium.uMistLamp = [0.15 * search, 0.165 * search, 0.19 * search];
          if (!dbg.mist) vol.medium.uMistDensity = 0;
          f.volume(vol);
          if (search > 0.01) G.pass(prog.beam, f.hdr, { ...f.cameraUniforms(), uSceneDepth: f.depth, uZs: zShade, uBlurT: s.blurB.tex, uFwd: cam.forward, uTime: f.time, uFxStrata: FX.strata, uLampPos: SEARCH_POS, uLampAim: aim, uSearch: search, uColumn: column * (1 - 0.7 * FX.smoothstep(2.0, 3.6, tau)), uFrame: f.noiseFrame, uNoise: ctx.noise.noise, uCurl: ctx.noise.curl }, { blend: 'add' });

          const target = f.transparent();
          if (wet){
            const many = f.capture && dbg.many, K = (n) => (many ? n : 1);
            const kD = K(5), kS = K(3), kT = K(4), skip = many ? 1 : 3, own = Math.floor(water.count / skip);
            const torn = { ...common, ...camU, uPixelScale: cam.pixelScale, uLag: lag, uSceneDepth: f.depth, uColumn: column, uZs: zShade, uPGrid: gridB.tex, uHide: 0.16 };
            if (tau < 5.4 && dbg.strand) draw(prog.strand, target, { ...torn, ...stateTex(water), uOwn: own, uSkip: skip, uWide: many ? 1.0 : 1.5, uBlurT: s.blurB.tex, uBody: s.bg.tex },
              gl.TRIANGLE_STRIP, 4, own * kT, { blend: 'premult' });
            if (dbg.drops) draw(prog.drops, target, { ...torn, ...stateTex(water), uShutter: expo(1 / 36), uRadius: radius, uOwn: water.count, uMul: kD },
              gl.TRIANGLE_STRIP, 4, water.count * kD, { blend: 'premult' });
            if (dbg.spray) draw(prog.spray, target, { ...torn, ...stateTex(spray), uShutter: expo(1 / 90), uOwn: spray.count, uMul: kS },
              gl.TRIANGLE_STRIP, 4, spray.count * kS, { blend: 'premult' });
          }

          f.overlay(prog.glints, { ...seaU, uLamps: lampData, uBuoyLamp: lampAt, uBlink: blinkK, uSearch: search, uLampPos: SEARCH_POS, uLampAim: aim, uTau: tau, uColumn: column }, 'add');
        },
        look(t) {
          return {
            exposure: 1.38,
            tonemap: 'film',
            saturation: 1.0,
            contrast: 1.0,
            lift: [0.003, 0.006, 0.014],
            bloom: 0.085,
            streak: 0.06,
            streakThreshold: 2.2,
            streakTint: [0.5, 0.7, 1.0],
            flash: [0, 0, 0],
            vignette: 0.28,
            aberration: 0.0004,
          };
        },
      };
    },
  });
})();
