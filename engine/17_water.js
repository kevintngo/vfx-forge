(() => {
  'use strict';
  const FX = window.FX;
  const TAU = Math.PI * 2;
  const GRAV = 9.81;
  const ROT = [0.0, 0.62, -1.17];

  const PRESETS = {
    lake: {
      wind: [2.4, -1.5], fetch: 900, depth: 6, waveHeight: 0.055, spread: 4, choppiness: 0.8, sizes: [89, 21.7, 4.9], swell: null, gamma: 2.0,
      absorb: [0.46, 0.17, 0.16], body: [0.018, 0.036, 0.03], turbidity: 0.24, roughness: 0.0005, calm: 0.06, gustScale: 35, mss: 0.0055,
      whitecaps: 0, shoreFoam: 0.14, shoreWidth: 0.06, wet: 0.18, wetDark: 0.72, shoreDamp: 0.7, swash: 0.008, caustics: 0.9, streaks: 0,
      scatter: [0.012, 0.04, 0.035],
    },
    ocean: {
      wind: [8.5, 4.0], fetch: 90000, depth: 200, waveHeight: 1.0, spread: 4, choppiness: 1.1, sizes: [431, 73, 11.3],
      swell: { height: 0.6, length: 61, dir: [0.35, 0.94] }, gamma: 3.3,
      absorb: [0.42, 0.085, 0.058], body: [0.008, 0.046, 0.08], turbidity: 0.035, roughness: 0.006, calm: 0.7, gustScale: 90,
      whitecaps: 0.8, shoreFoam: 1, shoreWidth: 0.5, wet: 0.55, wetDark: 0.46, shoreDamp: 2.2, swash: 0.16, caustics: 0.7, streaks: 0,
      scatter: [0.004, 0.038, 0.033],
    },
    river: {
      wind: [1.6, 0.9], fetch: 700, depth: 1.5, waveHeight: 0.03, spread: 1, choppiness: 0.6, sizes: [31, 7.9, 2.3], swell: null, gamma: 1.2,
      absorb: [0.55, 0.3, 0.42], body: [0.05, 0.06, 0.028], turbidity: 0.28, roughness: 0.0008, calm: 0.45, gustScale: 9,
      whitecaps: 0, shoreFoam: 0.4, shoreWidth: 0.07, wet: 0.15, wetDark: 0.66, shoreDamp: 0.35, swash: 0.008, caustics: 0.9, streaks: 1,
      scatter: [0.04, 0.06, 0.02], flow: [0, 0.8],
    },
    pond: {
      wind: [0.7, 0.45], fetch: 35, depth: 1.5, waveHeight: 0.004, spread: 2, choppiness: 0.4, sizes: [19, 5.3, 1.7], swell: null, gamma: 2.0,
      absorb: [0.9, 0.75, 1.25], body: [0.056, 0.072, 0.023], turbidity: 0.45, roughness: 0.00009, calm: 0.04, gustScale: 7,
      whitecaps: 0, shoreFoam: 0.0, shoreWidth: 0.04, wet: 0.11, wetDark: 0.55, shoreDamp: 0.25, swash: 0.002, caustics: 0.5, streaks: 0,
      scatter: [0.02, 0.03, 0.01],
    },
  };

  const lgamma = (x) => {
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
    x -= 1;
    let a = c[0];
    const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(TAU) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  };
  const spreadFn = (s) => {
    const q = Math.exp(lgamma(s + 1) - lgamma(s + 0.5)) / (2 * Math.sqrt(Math.PI));
    return (d) => q * Math.pow(Math.abs(Math.cos(d / 2)), 2 * s);
  };

  function buildSpectrum(c, N) {
    const sizes = c.sizes;
    const U = Math.max(0.2, Math.hypot(c.wind[0], c.wind[1]));
    const thW = Math.atan2(c.wind[1], c.wind[0]);
    const alpha = 0.076 * Math.pow((U * U) / (c.fetch * GRAV), 0.22);
    const wp = 22 * Math.pow((GRAV * GRAV) / (U * c.fetch), 1 / 3);
    const kp = (wp * wp) / GRAV;
    const nyq = (i) => (0.9 * Math.PI * N) / sizes[i];
    const edge = [0, Math.min((12 * TAU) / sizes[1], nyq(0)), Math.min((12 * TAU) / sizes[2], nyq(1)), 1e9];
    const sw = c.swell && c.swell.height > 0 ? c.swell : null;
    const thS = sw ? Math.atan2(sw.dir[1], sw.dir[0]) : 0;
    const ks = sw ? TAU / sw.length : 1;
    const swellSpread = spreadFn(22);
    const spreads = new Map();
    const wind = [], swell = [], tails = [], waves = [];
    let mW = 0, mS = 0, slopeLong = 0, slopeShort = 0, slopeSwell = 0;
    for (let cas = 0; cas < 3; cas++) {
      const dk = TAU / sizes[cas];
      const pw = new Float64Array(N * N), ps = new Float64Array(N * N), tl = new Float64Array(N * N), ka = new Float64Array(N * N);
      for (let m = 0; m < N; m++) {
        for (let n = 0; n < N; n++) {
          if (n === N / 2 || m === N / 2) continue;
          const kx = (n < N / 2 ? n : n - N) * dk, kz = (m < N / 2 ? m : m - N) * dk;
          const k = Math.hypot(kx, kz);
          if (k < 1e-6 || k < edge[cas] || k >= edge[cas + 1]) continue;
          const th = Math.atan2(kz, kx) + ROT[cas];
          const tk = Math.tanh(k * c.depth);
          const w = Math.sqrt(GRAV * k * tk);
          const dwdk = (GRAV * (tk + k * c.depth * (1 - tk * tk))) / (2 * w);
          const sig = w <= wp ? 0.07 : 0.09;
          const r = Math.exp(-((w - wp) ** 2) / (2 * sig * sig * wp * wp));
          const S = ((alpha * GRAV * GRAV) / w ** 5) * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(c.gamma, r);
          let D = 1 / TAU;
          if (c.spread > 0) {
            const q = Math.round(FX.clamp(c.spread * Math.pow(w / wp, w > wp ? -1.6 : 3), 0.5, 24) * 4) / 4;
            let fn = spreads.get(q);
            if (!fn) spreads.set(q, (fn = spreadFn(q)));
            D = 0.9 * fn(th - thW) + 0.1 / TAU;
          }
          const i = m * N + n;
          pw[i] = ((S * D * dwdk) / k) * Math.exp(-((k * 0.0035) ** 2));
          tl[i] = FX.smoothstep(Math.log(2.5 * kp), Math.log(9 * kp), Math.log(k));
          ka[i] = k;
          mW += pw[i] * dk * dk;
          slopeLong += k * k * pw[i] * (1 - tl[i]) * dk * dk;
          slopeShort += k * k * pw[i] * tl[i] * dk * dk;
          if (sw) {
            ps[i] = (Math.exp(-0.5 * ((k - ks) / (0.17 * ks)) ** 2) * swellSpread(th - thS)) / k;
            mS += ps[i] * dk * dk;
            slopeSwell += k * k * ps[i] * dk * dk;
          }
        }
      }
      wind.push(pw);
      swell.push(ps);
      tails.push(tl);
      waves.push(ka);
    }
    const kW = c.waveHeight !== undefined && mW > 0 ? (c.waveHeight / 4) ** 2 / mW : 1;
    const kS = sw && mS > 0 ? (sw.height / 4) ** 2 / mS : 0;
    const mss = c.mss ?? 0.6 * (0.003 + 0.00512 * U);
    const kT = slopeShort > 0 ? FX.clamp((mss - kW * slopeLong - kS * slopeSwell) / slopeShort, 0.4 * kW, 5 * Math.max(kW, 1)) : kW;
    const data = new Float32Array(3 * N * N * 4);
    const slopes = [0, 0, 0];
    for (let cas = 0; cas < 3; cas++) {
      const dk = TAU / sizes[cas];
      const rnd = FX.rng(((c.seed ?? 7) * 7919 + cas * 104729) >>> 0);
      const re = new Float64Array(N * N), im = new Float64Array(N * N);
      for (let i = 0; i < N * N; i++) {
        const g = Math.sqrt(-2 * Math.log(Math.max(rnd(), 1e-12))), a = rnd() * TAU;
        const e = (kW + (kT - kW) * tails[cas][i]) * wind[cas][i] + kS * swell[cas][i];
        slopes[cas] += waves[cas][i] ** 2 * e * dk * dk;
        const amp = Math.sqrt((e * dk * dk) / 4);
        re[i] = amp * g * Math.cos(a);
        im[i] = amp * g * Math.sin(a);
      }
      for (let m = 0; m < N; m++) {
        for (let n = 0; n < N; n++) {
          const i = m * N + n, j = ((N - m) % N) * N + ((N - n) % N);
          const o = (m * 3 * N + cas * N + n) * 4;
          data[o] = re[i];
          data[o + 1] = im[i];
          data[o + 2] = re[j];
          data[o + 3] = im[j];
        }
      }
    }
    return { data, slopes };
  }

  const SPECTRUM_FS = `
#include <common>
uniform sampler2D uH0;
uniform float uTime, uDepth;
uniform float uSeaLoop;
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
  float w = sqrt(9.81 * kl * tanh(min(kl * uDepth, 20.0)));
  if (uSeaLoop > 0.0) w = max(1.0, floor(w * uSeaLoop / TAU + 0.5)) * TAU / uSeaLoop;
  float ph = mod(w * uTime, TAU);
  vec2 e = vec2(cos(ph), -sin(ph));
  vec4 h0 = texelFetch(uH0, px, 0);
  vec2 h = cmul(h0.xy, e) + cmul(vec2(h0.z, -h0.w), vec2(e.x, -e.y));
  vec2 ih = vec2(-h.y, h.x), kn = k / kl;
  oA = vec4(ih * kn.x - h * kn.y, h - ih * (k.x * kn.y));
  oB = vec4(ih * k.x - h * k.y, -h * (k.x * kn.x) - ih * (k.y * kn.y));
}`;

  const BUTTERFLY_FS = `
uniform sampler2D uA, uB;
uniform int uN, uM, uVert;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
vec2 cmul(vec2 a, vec2 b){ return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  int tile = px.x / uN;
  int j = uVert == 1 ? px.y : px.x - tile * uN;
  int hm = uM / 2, e = (j / uM) * hm + (j % hm), o = e + uN / 2;
  ivec2 pe = uVert == 1 ? ivec2(px.x, e) : ivec2(tile * uN + e, px.y);
  ivec2 po = uVert == 1 ? ivec2(px.x, o) : ivec2(tile * uN + o, px.y);
  float a = 6.28318530718 * float(j) / float(uM);
  vec2 w = vec2(cos(a), sin(a));
  vec4 ae = texelFetch(uA, pe, 0), ao = texelFetch(uA, po, 0), be = texelFetch(uB, pe, 0), bo = texelFetch(uB, po, 0);
  oA = vec4(ae.xy + cmul(w, ao.xy), ae.zw + cmul(w, ao.zw));
  oB = vec4(be.xy + cmul(w, bo.xy), be.zw + cmul(w, bo.zw));
}`;

  const ASSEMBLE_FS = `
#include <common>
uniform sampler2D uA, uB;
uniform int uN, uCascade;
uniform float uChop, uFoamJ, uFoamSoft;
layout(location = 0) out vec4 oDisp;
layout(location = 1) out vec4 oSlope;
layout(location = 2) out vec4 oDeriv;
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy) + ivec2(uCascade * uN, 0);
  vec4 A = texelFetch(uA, px, 0), B = texelFetch(uB, px, 0);
  float dxx = B.z * uChop, dzz = B.w * uChop, dxz = A.w * uChop;
  float J = (1.0 + dxx) * (1.0 + dzz) - dxz * dxz;
  oDisp = vec4(A.x * uChop, A.z, A.y * uChop, 1.0);
  oSlope = vec4(B.xy, B.xy * B.xy);
  oDeriv = vec4(dxx, dzz, dxz, saturate((uFoamJ - J) / uFoamSoft));
}`;

  const FOAMSTEP_FS = `
uniform highp sampler2DArray uDeriv, uPrev;
uniform float uDecay;
uniform vec2 uDrift[3];
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
float evolve(int c, vec2 uv, float t){
  vec3 q = vec3(uv + uDrift[c], float(c));
  float prev = 0.4 * textureLod(uPrev, q, 0.0).r + 0.15 * (textureLod(uPrev, q + vec3(t, 0.0, 0.0), 0.0).r + textureLod(uPrev, q - vec3(t, 0.0, 0.0), 0.0).r
    + textureLod(uPrev, q + vec3(0.0, t, 0.0), 0.0).r + textureLod(uPrev, q - vec3(0.0, t, 0.0), 0.0).r);
  return max(prev * uDecay, textureLod(uDeriv, vec3(uv, float(c)), 0.0).a);
}
void main(){
  float n = float(textureSize(uPrev, 0).x);
  vec2 uv = gl_FragCoord.xy / n;
  o0 = vec4(evolve(0, uv, 1.0 / n)); o1 = vec4(evolve(1, uv, 1.0 / n)); o2 = vec4(evolve(2, uv, 1.0 / n));
}`;

  const FOAMTEX_FS = `
#include <common>
#include <pnoise>
uniform float uSize;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 w = pwarp(pwarp(uv, 5, 0.06, 3u), 19, 0.014, 21u);
  vec4 a = pcell(w, 9, 5u, 0.95), b = pcell(pwarp(w, 16, 0.02, 7u), 23, 9u, 0.95), c = pcell(uv, 70, 11u, 1.0), d = pcell(pwarp(uv, 30, 0.01, 23u), 47, 29u, 1.0);
  float web = (1.0 - smoothstep(0.015, 0.2, a.w)) * 0.5 + (1.0 - smoothstep(0.02, 0.17, b.w)) * 0.34 + (1.0 - smoothstep(0.03, 0.22, d.w)) * 0.16;
  float clump = pfbm(uv, 4, 6, 13u), fine = pfbm(uv, 32, 4, 31u);
  float lace = saturate(web * 0.78 + clump * 0.85 + fine * 0.3 + 0.14);
  float bubbles = max(smoothstep(0.38, 0.16, c.x) * step(0.3, c.z), 0.6 * smoothstep(0.3, 0.12, b.x) * step(0.6, b.z));
  float streak = saturate(0.5 + pfbm(uv, ivec2(3, 22), 4, 17u) + 0.4 * fine);
  float n1 = pcell(pwarp(uv, 6, 0.045, 41u), 9, 43u, 0.9).w, n2 = pcell(pwarp(uv, 13, 0.02, 47u), 16, 53u, 0.9).w;
  float caust = saturate(exp(-sq(n1 / 0.065)) * 0.72 + exp(-n1 / 0.16) * 0.22 + exp(-sq(n2 / 0.055)) * 0.28);
  o = vec4(lace, bubbles, streak, caust);
}`;

  const RIPPLETEX_FS = `
#include <common>
#include <pnoise>
uniform float uSize;
out vec4 o;
float h(vec2 uv){
  vec2 w = uv + 0.016 * vec2(pgrad(uv, 5, 61u), pgrad(uv, 5, 67u));
  return pgrad(w, ivec2(11, 7), 71u) / 11.0 + 0.6 * pgrad(w, ivec2(23, 15), 73u) / 23.0 + 0.3 * pgrad(w, ivec2(47, 31), 79u) / 47.0;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  float e = 0.5 / uSize;
  vec2 s = vec2(h(uv + vec2(e, 0.0)) - h(uv - vec2(e, 0.0)), h(uv + vec2(0.0, e)) - h(uv - vec2(0.0, e))) / (2.0 * e);
  o = vec4(s, s * s);
}`;

  const ENV_FS = `
#include <sky>
uniform vec2 uSize;
uniform float uHalo;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  float y = uv.y * uv.y, az = (uv.x - 0.5) * TAU, ce = sqrt(max(1.0 - y * y, 0.0));
  vec3 d = vec3(sin(az) * ce, y, cos(az) * ce);
  vec3 c = fxSky(d);
  float mu = max(dot(d, uWSunDir), 0.0);
  c += uWSunColor * (0.012 * pow(mu, 6.0) + 0.035 * pow(mu, 48.0)) * uHalo;
  o = vec4(min(max(c, vec3(0.0)), vec3(60.0)), (1.0 - fxClouds(uWSunDir).a) * (1.0 - fxRidges(uWSunDir).a));
}`;

  const LIB = `
#include <strata>
uniform vec3 uSeaSizes, uSeaRot;
uniform float uSeaLevel, uSeaTime, uSeaFlowPeriod;
uniform vec2 uSeaFlow;
uniform sampler2D uSeaTNear, uSeaTFar;
uniform vec3 uSeaTNearMap, uSeaTFarMap;
uniform vec4 uSeaTerr;
mat2 seaRot(int c){ float a = uSeaRot[c]; return mat2(cos(a), sin(a), -sin(a), cos(a)); }
float seaTex(sampler2D s, vec3 m, vec2 xz){
  ivec2 size = textureSize(s, 0);
  vec2 t = (xz - m.xy) / m.z * vec2(size) - 0.5;
  ivec2 i = ivec2(floor(t)); vec2 f = t - vec2(i); ivec2 lim = size - 1;
  float a = texelFetch(s, clamp(i, ivec2(0), lim), 0).r, b = texelFetch(s, clamp(i + ivec2(1, 0), ivec2(0), lim), 0).r;
  float c = texelFetch(s, clamp(i + ivec2(0, 1), ivec2(0), lim), 0).r, d = texelFetch(s, clamp(i + ivec2(1, 1), ivec2(0), lim), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float seaBed(vec2 xz){
  if (uSeaTerr.w < 0.5) return -1e4;
  vec2 c = clamp(xz, uSeaTerr.xy - uSeaTerr.z, uSeaTerr.xy + uSeaTerr.z);
  vec2 q = abs((c - uSeaTNearMap.xy) / uSeaTNearMap.z - 0.5) * 2.0;
  return max(q.x, q.y) < 0.92 ? seaTex(uSeaTNear, uSeaTNearMap, c) : seaTex(uSeaTFar, uSeaTFarMap, c);
}
`;

  const HOOKLIB = `
uniform float uTime;
float fxRagged(vec2 p, vec2 centre, float size, float seed){
  vec2 d = (p - centre) / max(size, 1e-3);
  float a = seed * 40.0;
  d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
  d.x *= 0.72;
  if (dot(d, d) > 9.0) return 0.0;
  vec2 w = vec2(fbm2(d * 1.6 + seed * 91.0, 4), fbm2(d * 1.6 - seed * 57.0, 4)) - 0.47;
  float r = length(d + w * 1.5);
  float body = 1.0 - smoothstep(0.35, 1.05, r + (fbm2(d * 4.3 + seed * 13.0, 3) - 0.45) * 0.9);
  return body * smoothstep(0.22, 0.5, fbm2(d * 3.1 - seed * 29.0, 3) + 0.25 * (1.0 - r));
}
float fxChurn(vec2 p, float scale){
  vec2 q = p / max(scale, 1e-3);
  return (gnoise(vec3(q, uTime * 1.9)) + 0.55 * gnoise(vec3(q * 2.17 + 5.0, uTime * 2.9)) + 0.3 * gnoise(vec3(q * 4.6 - 3.0, uTime * 4.1))) * 0.62;
}
`;

  const FLOWLIB = `
void seaFlowPhases(vec2 p, vec2 flow, out vec2 p0, out vec2 p1, out vec2 w){
#ifdef SEA_FLOWMAP
  float T = uSeaFlowPeriod, a = fract(uSeaTime / T), b = fract(uSeaTime / T + 0.5);
  p0 = p - flow * ((a - 0.5) * T);
  p1 = p - flow * ((b - 0.5) * T) + vec2(17.3, 9.1);
  w.x = 1.0 - abs(2.0 * a - 1.0); w.y = 1.0 - w.x;
#else
  p0 = p - uSeaFlow * uSeaTime; p1 = p0; w = vec2(1.0, 0.0);
#endif
}
`;

  const SURF_VS = (flow, hooks) => `
#include <common>
#include <noise>
#include <noisetex>
#include <camera>
${LIB}
${HOOKLIB}
${flow}
${FLOWLIB}
${hooks}
uniform highp sampler2DArray uSeaDisp;
uniform ivec2 uSeaGrid;
uniform vec4 uSeaNdc;
uniform float uSeaShoreDamp, uSeaSwash;
out vec3 vPos;
out vec2 vXZ;
vec2 seaPlane(vec2 ndc){
  vec3 a = worldFromNdc(vec3(ndc, -1.0)), b = worldFromNdc(vec3(ndc, 1.0));
  vec3 rd = normalize(b - a);
  float hl = max(length(rd.xz), 1e-5), h = max(uCamPos.y - uSeaLevel, 0.05);
  float d = rd.y < -1e-5 ? min(h * hl / -rd.y, 6000.0) : 6000.0;
  return uCamPos.xz + rd.xz / hl * d;
}
void main(){
  ivec2 ij = ivec2(gl_VertexID % uSeaGrid.x, gl_VertexID / uSeaGrid.x);
  const float EDGE = -1.12, SHARE = 0.08;
  vec2 v = vec2(ij) / vec2(uSeaGrid - 1);
  vec2 ndc = vec2(mix(uSeaNdc.x, uSeaNdc.y, v.x), v.y < SHARE ? mix(uSeaNdc.z, EDGE, v.y / SHARE) : mix(EDGE, uSeaNdc.w, (v.y - SHARE) / (1.0 - SHARE)));
  vec2 st = vec2((uSeaNdc.y - uSeaNdc.x), v.y < SHARE ? (EDGE - uSeaNdc.z) / SHARE : (uSeaNdc.w - EDGE) / (1.0 - SHARE)) / vec2(uSeaGrid - 1);
  vec2 p = seaPlane(ndc);
  float spacing = max(length(seaPlane(ndc + vec2(st.x, 0.0)) - p), length(seaPlane(ndc + vec2(0.0, st.y)) - p));
  float depthT = uSeaLevel - seaBed(p);
  float damp = smoothstep(0.0, uSeaShoreDamp, depthT);
  vec2 p0, p1, pw; seaFlowPhases(p, fxWaterFlow(p), p0, p1, pw);
  vec3 disp = vec3(0.0);
  float texels = float(textureSize(uSeaDisp, 0).x);
  for (int c = 0; c < 3; c++){
    mat2 R = seaRot(c); float L = uSeaSizes[c];
    float lod = log2(max(spacing * texels / L, 1.0));
    vec3 d = pw.x * textureLod(uSeaDisp, vec3(transpose(R) * p0 / L, float(c)), lod).xyz;
    if (pw.y > 0.0) d = (d + pw.y * textureLod(uSeaDisp, vec3(transpose(R) * p1 / L, float(c)), lod).xyz) / length(pw);
    disp.xz += R * d.xz; disp.y += d.y;
  }
  disp *= damp;
  disp.y += uSeaSwash * sin(uSeaTime * 1.15 + vnoise2(p * 0.23) * 11.0) * (1.0 - damp) * step(-0.6, depthT);
  vec3 pos = vec3(p.x + disp.x, uSeaLevel + disp.y, p.y + disp.z);
  pos.y += fxWaterDisplace(pos.xz);
  vPos = pos; vXZ = p;
  vec4 c = uViewProj * vec4(pos, 1.0);
  c.z = min(c.z, c.w * 0.9999995);
  gl_Position = c;
}`;

  const SURF_FS = (flow, hooks) => `
#include <worldlight>
${LIB}
${HOOKLIB}
${flow}
${FLOWLIB}
uniform sampler2D uSeaFoamTex;
${hooks}
uniform highp sampler2DArray uSeaSlope, uSeaDeriv, uSeaFoam;
uniform sampler2D uSeaEnv, uSeaScene, uSeaDepth;
uniform float uSeaWet, uSeaWetDark;
uniform float uSeaHs, uSeaShoreDamp, uSeaRough, uSeaCalm, uSeaShoreFoam, uSeaShoreW, uSeaWhite, uSeaSSR, uSeaStreaks, uSeaCaustics, uSeaGustScale, uSeaTurbid;
uniform vec3 uSeaAbsorb, uSeaBody, uSeaScatter;
uniform vec4 uSeaWind;
uniform vec4 uSeaArea;
uniform vec2 uSeaClip;
uniform vec4 uSeaObs[24];
uniform int uSeaObsCount;
uniform vec4 uSeaFacet;
uniform vec4 uSeaCap;
uniform vec4 uSeaCapOff;
uniform float uSeaNear;
in vec3 vPos;
in vec2 vXZ;
out vec4 o;

float seaW(float z){ float n = uSeaClip.x, f = uSeaClip.y; return 2.0 * n * f / (f + n - (z * 2.0 - 1.0) * (f - n)); }
vec3 seaWorld(vec2 uv, float z){ return worldFromNdc(vec3(uv, z) * 2.0 - 1.0); }
vec2 seaProj(vec3 p){ vec4 c = uViewProj * vec4(p, 1.0); return c.xy / max(c.w, 1e-3) * 0.5 + 0.5; }

float seaGust(vec2 p){
  vec2 d = uSeaWind.xy;
  vec2 q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x))) / uSeaGustScale;
  q.x -= uSeaTime * uSeaWind.z * 0.45 / uSeaGustScale;
  q += 1.7 * vec2(vnoise2(q * 0.37), vnoise2(q * 0.37 + 31.7));
  float n = vnoise2(q * vec2(0.5, 1.25)) * 0.62 + vnoise2(q * vec2(1.9, 4.3) + 17.0) * 0.38;
  float k = 0.08 * (1.0 - smoothstep(0.1, 0.6, uSeaCalm));
  return smoothstep(0.36 + k, 0.66 + k, n);
}

vec3 seaEnv(vec3 r, float sigma){
  float y = max(r.y, 0.0), v = sqrt(y), ce = sqrt(max(1.0 - y * y, 0.01));
  float spread = max(2.0 * sigma, 0.0015);
  float du = spread * 0.45 / (TAU * ce), dv = spread * 1.3 * ce / (2.0 * max(v, 0.1));
  return textureGrad(uSeaEnv, vec2(atan(r.x, r.z) / TAU + 0.5, clamp(v, 0.002, 0.998)), vec2(du, 0.0), vec2(0.0, dv)).rgb;
}

vec3 seaStreak(vec2 uv, float lod, float h, float jit){
  if (h * uViewport.y < 2.0) return textureLod(uSeaScene, uv, lod).rgb;
  float o = h * 0.5, j = (jit - 0.5) * 0.6;
  vec3 c = vec3(0.0);
  for (int i = -2; i <= 2; i++) c += textureLod(uSeaScene, uv + vec2(0.0, (float(i) + j) * o), lod).rgb * (3.0 - abs(float(i)));
  return c / 9.0;
}

vec2 seaFold(vec2 uv){ return vec2(clamp(1.0 - abs(1.0 - abs(uv.x)), 0.001, 0.999), uv.y); }
float seaHitW = 1e5;
vec4 seaSSR(vec3 p, vec3 r, float sigma, float dist){
  float t = 0.0, stp = 0.05 + dist * 0.016, prevT = 0.0, prevD = -1.0;
  float jit = fxStratum(gl_FragCoord.xy, 0.0);
  float streak = min(sigma * 0.8, 0.07);
  for (int i = 0; i < 26; i++){
    t += stp * (i == 0 ? 0.4 + jit : 1.0);
    stp *= 1.23;
    vec4 c = uViewProj * vec4(p + r * t, 1.0);
    if (c.w <= 0.1) break;
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (uv.y < 0.0 || uv.y > 1.0 || uv.x < -0.35 || uv.x > 1.35) break;
    float z = textureLod(uSeaDepth, seaFold(uv), 0.0).r;
    float d = z >= 0.999999 ? -1.0 : c.w - seaW(z);
    if (d > 0.0 && prevD <= 0.0){
      float a = prevT, b = t;
      for (int k = 0; k < 6; k++){
        float m = 0.5 * (a + b);
        vec4 cm = uViewProj * vec4(p + r * m, 1.0);
        float zm = textureLod(uSeaDepth, seaFold(cm.xy / cm.w * 0.5 + 0.5), 0.0).r;
        if (zm < 0.999999 && cm.w > seaW(zm)) b = m; else a = m;
      }
      vec4 ch = uViewProj * vec4(p + r * b, 1.0);
      vec2 huv = seaFold(ch.xy / ch.w * 0.5 + 0.5);
      float zh = textureLod(uSeaDepth, huv, 0.0).r;
      if (zh < 0.999999 && ch.w - seaW(zh) < 0.3 + 0.03 * ch.w && seaWorld(huv, zh).y > uSeaLevel - 0.04){
        seaHitW = ch.w;
        float near_ = uSeaNear * (1.0 - smoothstep(0.17, 0.21, sigma)) * (1.0 - smoothstep(50.0, 68.0, ch.w));
        float blur = sigma * b / max(ch.w, 0.5) * uViewport.y * (1.0 - 0.5 * near_);
        return vec4(seaStreak(huv, log2(max(blur * 0.13, 1.0)), streak * (1.0 - 0.5 * near_), jit), 1.0 - smoothstep(0.93, 1.0, huv.y));
      }
    }
    prevD = d; prevT = t;
  }
  vec4 ci = uViewProj * vec4(p + r * 600.0, 1.0);
  if (ci.w > 0.1){
    vec2 iu = ci.xy / ci.w * 0.5 + 0.5;
    if (iu.y > 0.0 && iu.y < 1.0 && iu.x > -0.35 && iu.x < 1.35){
      iu = seaFold(iu);
      float iz = textureLod(uSeaDepth, iu, 0.0).r;
      if (iz < 0.999999){
        vec3 w = seaWorld(iu, iz);
        if (w.y > uSeaLevel + 0.3 && length(w.xz - p.xz) > 25.0) return vec4(seaStreak(iu, 1.0, streak, jit), 1.0);
      }
    }
  }
  return vec4(0.0);
}

float seaReach(vec3 p, vec3 t, float d0){
  float down = max(-t.y, 0.3), s = min(d0 / down, 14.0);
  vec3 q = p + t * s;
  float d1 = q.y - seaBed(q.xz);
  return min(s * d0 / max(d0 - d1, 0.55 * d0), 14.0);
}

vec3 seaBspline(vec2 uv, int l){
  vec2 sz = vec2(textureSize(uSeaScene, l)), t = uv * sz - 0.5, i = floor(t), f = t - i, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (i - 0.5 + w1 / g0) / sz, b = (i + 1.5 + w3 / g1) / sz;
  float fl = float(l);
  return g0.y * (g0.x * textureLod(uSeaScene, a, fl).rgb + g1.x * textureLod(uSeaScene, vec2(b.x, a.y), fl).rgb)
       + g1.y * (g0.x * textureLod(uSeaScene, vec2(a.x, b.y), fl).rgb + g1.x * textureLod(uSeaScene, b, fl).rgb);
}
vec3 seaUnder(vec2 uv, float lod){
  float l = floor(lod), f = lod - l;
  vec3 c = seaBspline(uv, int(l));
  return f > 0.01 ? mix(c, seaBspline(uv, int(l) + 1), f) : c;
}

float seaLambda(float ct, vec2 az, vec2 s2){
  float a2 = s2.x * az.x * az.x + s2.y * az.y * az.y;
  float a = ct / max(sqrt(2.0 * a2 * max(1.0 - ct * ct, 0.0)), 1e-5);
  return a < 1.6 ? (1.0 - 1.259 * a + 0.396 * a * a) / (3.535 * a + 2.181 * a * a) : 0.0;
}
float seaGlint(vec3 v, vec3 n, vec3 l, vec2 s2){
  float zl = dot(n, l), zv = dot(n, v);
  if (zl <= 0.0 || zv <= 0.0) return 0.0;
  vec3 tx = normalize(vec3(n.y, -n.x, 0.0)), tz = cross(tx, n), h = normalize(v + l);
  float zh = max(dot(n, h), 0.05);
  vec2 s = vec2(dot(h, tx), dot(h, tz)) / zh;
  float p = exp(-0.5 * (s.x * s.x / s2.x + s.y * s.y / s2.y)) / (TAU * sqrt(s2.x * s2.y));
  float fr = 0.02 + 0.98 * pow(1.0 - saturate(dot(v, h)), 5.0);
  float lv = seaLambda(zv, normalize(vec2(dot(v, tx), dot(v, tz)) + 1e-5), s2);
  float ll = seaLambda(zl, normalize(vec2(dot(l, tx), dot(l, tz)) + 1e-5), s2);
  return fr * p / ((1.0 + lv + ll) * 4.0 * max(zv, 0.02) * zh * zh * zh * zh);
}

float seaVn(vec3 p, float per, ivec2 seed){
  vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 c = ivec2(i.xy) + seed;
  float z0 = i.z, z1 = i.z + 1.0;
  if (per > 0.0){ z0 = mod(z0, per); z1 = mod(z1, per); }
  int a = int(z0), b = int(z1);
  float x00 = mix(hashI3(ivec3(c, a)).x, hashI3(ivec3(c + ivec2(1, 0), a)).x, u.x), x10 = mix(hashI3(ivec3(c + ivec2(0, 1), a)).x, hashI3(ivec3(c + ivec2(1, 1), a)).x, u.x);
  float x01 = mix(hashI3(ivec3(c, b)).x, hashI3(ivec3(c + ivec2(1, 0), b)).x, u.x), x11 = mix(hashI3(ivec3(c + ivec2(0, 1), b)).x, hashI3(ivec3(c + ivec2(1, 1), b)).x, u.x);
  return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
}
vec2 seaFacetLevel(vec2 q, float level, float share){
  float d = 4.0 * exp2(level);
  vec2 cell = vec2(max(0.2, max(0.024, 4.0 * uSeaFacet.z) * d), max(0.18, max(0.0028, 2.0 * uSeaFacet.z) * d * d / uSeaFacet.w));
  vec2 x = q / cell + level * 37.3;
  float T = uSeaFacet.y;
  float p1 = T > 0.0 ? floor(3.0 * T + 0.5) : 0.0, p2 = T > 0.0 ? floor(5.0 * T + 0.5) : 0.0;
  float r1 = T > 0.0 ? p1 / T : 3.0, r2 = T > 0.0 ? p2 / T : 5.0;
  float fine = seaVn(vec3(mat2(0.866, 0.5, -0.5, 0.866) * x * 1.7 + 5.3, uTime * r2 + dot(x, vec2(0.71, -0.43))), p2, ivec2(int(level) * 89 + 41, 71));
  float n = 0.65 * seaVn(vec3(x, uTime * r1 + dot(x, vec2(0.37, 0.61))), p1, ivec2(int(level) * 97, 17)) + 0.35 * fine;
  float z = (n - 0.5) / 0.148, rank = 0.5 + 0.5 * sign(z) * sqrt(1.0 - exp(-0.6366 * z * z));
  return vec2(smoothstep(rank - 0.15, rank + 0.15, share) * saturate(share / 0.15), 0.75 + 0.5 * fine);
}
float seaFacets(vec3 p, vec2 slope, float share){
  vec2 az = normalize(uWSunDir.xz + 1e-5);
  vec2 q = vec2(dot(p.xz, vec2(-az.y, az.x)), dot(p.xz, az)) + slope * 0.9;
  float L = max(log2(length(p.xz - uCamPos.xz) / 4.0), 0.0), i = floor(L), k = smoothstep(0.35, 0.65, L - i);
  vec2 a = seaFacetLevel(q, i, share);
  if (k > 0.0) a = mix(a, seaFacetLevel(q, i + 1.0, share), k);
  return a.x * a.y;
}

float seaShadow(vec3 p, float soft){
  vec4 c = uShadowVP * vec4(p + vec3(0.0, uShadowInfo.y * 2.0, 0.0), 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0))) || q.z > 1.0) return 1.0;
  float a = ign(gl_FragCoord.xy) * TAU + 2.399963 * uFxStrata.y, s = 0.0;
  for (int i = 0; i < 4; i++){
    float r = sqrt((float(i) + 0.5) / 4.0), th = float(i) * 2.399963 + a;
    s += texture(uShadowMap, vec3(q.xy + vec2(cos(th), sin(th)) * r * soft * uShadowInfo.x, q.z - uShadowInfo.z));
  }
  return mix(1.0, s * 0.25, uShadowInfo.w);
}

float seaCaustic(vec2 p, float vert, vec2 gx, vec2 gy){
  vec2 s = vec2(0.0);
  for (int c = 1; c < 3; c++){
    float L = uSeaSizes[c];
    mat2 R = seaRot(c);
    float lod = max(log2(0.07 * float(textureSize(uSeaSlope, 0).x) / L), 0.0);
    s += R * textureLod(uSeaSlope, vec3(transpose(R) * (p - uSeaFlow * uSeaTime) / L, float(c)), lod).xy * (c == 1 ? 0.6 : 1.0);
  }
  s *= min(vert, 1.0) * 0.85;
  float a = textureGrad(uSeaFoamTex, (p + s) / 1.7 + uSeaTime * vec2(0.011, 0.007), gx / 1.7, gy / 1.7).a;
  float b = textureGrad(uSeaFoamTex, mat2(0.6, 0.8, -0.8, 0.6) * (p - s * 0.7) / 1.15 - uSeaTime * vec2(0.009, 0.014), gx / 1.15, gy / 1.15).a;
  return 0.64 + a * 0.95 + b * 0.5;
}

void main(){
  vec3 P = vPos;
  vec2 dpx = dFdx(vXZ), dpy = dFdy(vXZ);
  vec3 V = uCamPos - P; float dist = length(V); V /= dist;
  float depthT = uSeaLevel - seaBed(P.xz);
  if (uSeaTerr.w > 0.5 && depthT < 0.0 && max(abs(P.x - uSeaTerr.x), abs(P.z - uSeaTerr.y)) > uSeaTerr.z) discard;
  if (uSeaArea.z > 0.0 && (abs(P.x - uSeaArea.x) > uSeaArea.z || abs(P.z - uSeaArea.y) > uSeaArea.w)) discard;
  float foot = sqrt(max(length(dpx) * length(dpy), 1e-10));

  vec2 flow = fxWaterFlow(P.xz);
  float speed = length(flow);
  vec2 p0, p1, pw; seaFlowPhases(vXZ, flow, p0, p1, pw);

  float obsFoam = 0.0, churn = 0.0, seam = 0.0, slick = 0.0;
  float current = smoothstep(0.1, 0.6, speed);
  for (int i = 0; i < 24; i++){
    if (i >= uSeaObsCount) break;
    vec4 ob = uSeaObs[i];
    vec2 d = P.xz - ob.xy;
    float r = ob.z;
    if (dot(d, d) > 90.0 * r * r + 4.0) continue;
    vec2 fo = fxWaterFlow(ob.xy);
    float sp = length(fo);
    vec2 fd = sp > 0.02 ? fo / sp : uSeaWind.xy;
    float along = dot(d, fd), across = dot(d, vec2(-fd.y, fd.x));
    float wob = vnoise2(P.xz * 2.7 / max(r, 0.3) - fd * uSeaTime * 1.7) - 0.5;
    float wob2 = vnoise2(P.xz * 1.1 / max(r, 0.3) + ob.xy * 3.7 + uSeaTime * 0.23) - 0.5;
    float bow = exp(-sq((length(d) - r * (1.08 + 0.45 * wob + 0.8 * wob2)) / (0.2 * r + 0.05)));
    bow *= mix(0.3, 1.0, 1.0 - smoothstep(-0.55 * r, 0.6 * r, along));
    bow *= smoothstep(0.4, 0.72, vnoise2(P.xz * 2.1 / max(r, 0.4) + ob.xy * 7.3 - fd * uSeaTime * 1.1)) * 1.7;
    float wk = r * (0.5 + 0.28 * max(along, 0.0) / r);
    float wake = smoothstep(0.0, r, along) * exp(-max(along - r, 0.0) / (r * 2.4 + speed * 1.8)) * exp(-sq((across + wob * r * 1.1) / wk)) * current;
    vec2 cq = vec2(along - uSeaTime * sp * 0.9, across + wob2 * r) * 2.3 / max(r, 0.35) + ob.xy;
    float clump = smoothstep(0.36, 0.72, vnoise2(cq) * 0.6 + vnoise2(mat2(0.8, 0.6, -0.6, 0.8) * cq * 2.7) * 0.4);
    float act = ob.w * saturate(max(speed * 1.4, uSeaHs * 0.6) + 0.12);
    if (speed < 0.05) act *= 0.45 + 0.9 * smoothstep(0.3, 0.8, vnoise2(vec2(uSeaTime * 0.6 + ob.x * 3.1, ob.y * 1.7)));
    obsFoam += (bow * 1.2 + wake * clump * 1.1) * act;
    churn += (bow * 0.7 + wake) * act;
    if (current > 0.0 && along > 0.0){
      slick += exp(-sq(across / (r * 0.8))) * smoothstep(r * 1.6, r * 3.0, along) * exp(-along / (r * 9.0)) * current;
      float off = abs(across + wob2 * r * 1.2) - r * (0.85 + 0.09 * along / r);
      seam += exp(-sq(off / (0.1 * r + 0.035 + 0.012 * along))) * smoothstep(0.3 * r, 1.4 * r, along) * exp(-along / (r * 7.0 + 1.0)) * current * ob.w;
    }
  }
  churn = saturate(churn);
  slick = saturate(slick);

  float gale = uSeaWhite * smoothstep(9.0, 15.0, uSeaWind.z);
  float gust = seaGust(P.xz);
  float ripple = mix(uSeaCalm, mix(1.15, 1.3, smoothstep(0.3, 0.7, uSeaCalm)), gust);
  if (uSeaStreaks > 0.0){
    float nz = 0.0;
    for (int k = 0; k < 2; k++){
      vec2 q = k == 0 ? p0 : p1;
      nz += (k == 0 ? pw.x : pw.y) * (vnoise2(q * 0.45) * 0.65 + vnoise2(q * 1.25 + 9.0) * 0.35);
    }
    float riffle = 1.0 - smoothstep(0.12, 0.55, depthT + (nz - 0.5) * 0.45);
    float tongue = smoothstep(0.45, 0.95, depthT) * smoothstep(0.35, 0.8, speed + (nz - 0.5) * 0.9);
    float river = mix(0.22 + 1.9 * smoothstep(0.42, 0.72, nz), 2.2, riffle) * (1.0 - 0.8 * tongue) * (1.0 - 0.85 * slick);
    ripple = mix(ripple, river, uSeaStreaks);
  }
  float shallow = smoothstep(0.0, uSeaShoreDamp, depthT);
  float keen = 1.0 - 0.6 * min(gale, 1.0) * smoothstep(30.0, 80.0, dist);
  vec2 slope = vec2(0.0), var2 = vec2(0.0), fine = vec2(0.0);
  vec3 jac = vec3(0.0);
  float white = 0.0;
  for (int c = 0; c < 3; c++){
    mat2 R = seaRot(c), Rt = transpose(R);
    float L = uSeaSizes[c];
    vec2 gx = Rt * dpx / L * (c < 2 ? keen : 1.0), gy = Rt * dpy / L * (c < 2 ? keen : 1.0);
    vec2 mean = vec2(0.0), va = vec2(0.0);
    vec4 der = vec4(0.0);
    float foamAge = 0.0;
    for (int k = 0; k < 2; k++){
      float w = k == 0 ? pw.x : pw.y;
      if (w <= 0.0) continue;
      vec3 q = vec3(Rt * (k == 0 ? p0 : p1) / L, float(c));
      vec4 s = textureGrad(uSeaSlope, q, gx, gy);
      mean += w * s.xy;
      va += w * max(s.zw - s.xy * s.xy, 0.0);
      der += w * textureGrad(uSeaDeriv, q, gx, gy);
      if (uSeaWhite > 0.0) foamAge += w * textureGrad(uSeaFoam, q, gx, gy).r;
    }
    mean /= length(pw);
    float amp = c == 2 ? ripple : c == 1 ? mix(1.0, ripple, 0.55) : 1.0;
    slope += R * mean * amp;
    if (c == 2) fine = R * mean;
    vec2 r2 = vec2(R[0][0] * R[0][0], R[0][1] * R[0][1]);
    var2 += (va.x * r2 + va.y * r2.yx) * amp * amp;
    mat2 J = R * mat2(der.x, der.z, der.z, der.y) * Rt;
    jac += vec3(J[0][0], J[1][1], J[0][1]) * amp;
    white += max(foamAge, der.a) * (c == 2 ? 0.12 : c == 1 ? 0.65 : 0.9);
  }
  if (churn > 0.01){
    mat2 R = seaRot(2), Rt = transpose(R);
    float L = uSeaSizes[2] / 2.6;
    vec2 gx = Rt * dpx / L, gy = Rt * dpy / L;
    vec2 m = textureGrad(uSeaSlope, vec3(Rt * p0 / L, 2.0), gx, gy).xy * pw.x;
    if (pw.y > 0.0) m += textureGrad(uSeaSlope, vec3(Rt * p1 / L, 2.0), gx, gy).xy * pw.y;
    slope += R * m * churn * 2.2;
  }
  float run = uSeaStreaks * smoothstep(0.1, 0.8, speed);
  float ang = run > 0.001 ? atan(flow.y, flow.x) * (8.0 / PI) : 0.0, a0 = floor(ang), fa = ang - a0;
  if (run > 0.001){
    float L = uSeaSizes[2];
    for (int d = 0; d < 2; d++){
      float th = (a0 + float(d)) * (PI / 8.0);
      vec2 fd = vec2(cos(th), sin(th)), fn = vec2(-fd.y, fd.x), off = fract(vec2(0.31, 0.67) * mod(a0 + float(d), 16.0));
      mat2 M = mat2(fd.x * 0.22, fn.x, fd.y * 0.22, fn.y);
      vec2 gx = M * dpx / L, gy = M * dpy / L;
      vec2 m = textureGrad(uSeaSlope, vec3(M * p0 / L + off, 2.0), gx, gy).xy * pw.x;
      if (pw.y > 0.0) m += textureGrad(uSeaSlope, vec3(M * p1 / L + off, 2.0), gx, gy).xy * pw.y;
      slope += (fd * m.x * 0.22 + fn * m.y) * (d == 0 ? 1.0 - fa : fa) * run * 2.4 * min(ripple, 1.7);
    }
  }
  float capTaken = 0.0;
  if (uSeaCap.x > 0.0){
    vec4 all = textureLod(uSeaSlope, vec3(0.5, 0.5, 3.0), 20.0);
    float amp = sqrt(uSeaCap.x / (2.0 * max(all.z + all.w - dot(all.xy, all.xy), 1e-6))) * ripple;
    for (int k = 0; k < 2; k++){
      vec2 fd = rot2(k == 0 ? 0.22 : -0.37) * uSeaWind.xy, fn = vec2(-fd.y, fd.x);
      float L = k == 0 ? 1.13 : 0.71;
      vec2 q = vec2(dot(vXZ, fd), dot(vXZ, fn)) / L - (k == 0 ? uSeaCapOff.xy : uSeaCapOff.zw);
      vec4 s = textureGrad(uSeaSlope, vec3(q, 3.0), vec2(dot(dpx, fd), dot(dpx, fn)) / L, vec2(dot(dpy, fd), dot(dpy, fn)) / L);
      slope += (fd * s.x + fn * s.y) * amp;
      vec2 v = max(s.zw - s.xy * s.xy, 0.0) * amp * amp;
      var2 += v.x * fd * fd + v.y * fn * fn;
    }
    capTaken = 0.5 * min(uSeaCap.x * ripple * ripple, uSeaRough * mix(0.3, 1.7, gust));
  }
  float e = max(foot, 0.025);
  vec2 hs = vec2(fxWaterDisplace(P.xz + vec2(e, 0.0)) - fxWaterDisplace(P.xz - vec2(e, 0.0)),
                 fxWaterDisplace(P.xz + vec2(0.0, e)) - fxWaterDisplace(P.xz - vec2(0.0, e))) / (2.0 * e);
  slope = slope * mix(0.35, 1.0, shallow) + hs;
  jac *= shallow;
  var2 *= mix(0.15, 1.0, shallow);
  vec3 Tx = vec3(1.0 + jac.x, slope.x, jac.z), Tz = vec3(jac.z, slope.y, 1.0 + jac.y);
  vec3 N = normalize(cross(Tz, Tx));
  if (N.y < 0.25) N = normalize(vec3(N.x, 0.25, N.z));
  vec3 Nx = dFdx(N), Ny = dFdy(N);
  vec2 s2 = var2 + (0.5 * uSeaRough * mix(0.3, 1.7, gust) - capTaken) + min(0.15 * (dot(Nx, Nx) + dot(Ny, Ny)), 0.06) + 2e-5;

  float NoV = dot(N, V);
  if (NoV < 0.012){ N = normalize(N + V * (0.012 - NoV)); NoV = max(dot(N, V), 0.001); }
  vec2 vh = V.xz / max(length(V.xz), 1e-4);
  float sv = sqrt(s2.x * vh.x * vh.x + s2.y * vh.y * vh.y);
  float F = 0.02 + 0.98 * pow(1.0 - saturate(NoV), 5.0 * exp(-2.69 * sv)) / (1.0 + 22.7 * pow(sv, 1.5));
  F = max(F, 0.022 + 0.022 * smoothstep(0.55, 0.92, NoV));

  vec3 R = reflect(-V, N);
  if (R.y < 0.0) R.y *= -0.3;
  R = normalize(vec3(R.x, R.y + sv * 0.3, R.z));
  vec3 env = seaEnv(R, sv);
  if (uWSkyB.z > 0.5) env += uWAmbSky * 0.22;
  float steep = smoothstep(0.55, 0.92, NoV);
  if (steep > 0.0) env = mix(env, seaEnv(normalize(vec3(R.x * 5.0, R.y * 0.5, R.z * 5.0)), sv), 0.6 * steep) * (1.0 + 0.7 * steep);
  float ssrK = uSeaSSR * (1.0 - smoothstep(0.22, 0.4, sv)) * (1.0 - smoothstep(0.42, 0.6, R.y));
  float hidden = 0.0;
  if (ssrK > 0.001){
    vec4 hit = seaSSR(P, R, sv, dist);
    env = mix(env, hit.rgb, hit.a * ssrK);
    hidden = saturate(uSeaNear) * hit.a * smoothstep(0.0, 0.5, ssrK) * (1.0 - smoothstep(22.0, 32.0, seaHitW));
  }
  env = fxWaterReflect(P, R, sv, env);

  vec2 uv0 = gl_FragCoord.xy / uViewport;
  float z0 = textureLod(uSeaDepth, uv0, 0.0).r;
  bool open = z0 >= 0.999999;
  vec3 b0 = seaWorld(uv0, z0);
  float vert0 = open ? 80.0 : max(P.y - b0.y, 0.0);
  vec2 uv = uv0; vec3 bp = b0; float z = z0;
  vec3 Tr = refract(-V, N, 0.752);
  float down = max(-Tr.y, 0.3);
  if (!open && vert0 > 0.0){
    float reach = vert0 / down * 1.15 + 0.02;
    float d0 = depthT + P.y - uSeaLevel;
    if (uSeaTerr.w > 0.5 && d0 > 0.0) reach = min(reach, seaReach(P, Tr, d0));
    vec2 u = seaProj(P + Tr * min(reach, 12.0));
    vec2 off = u - uv0;
    vec2 room = 0.45 * mix(uv0, 1.0 - uv0, step(0.0, off)) + 0.003;
    u = uv0 + room * tanh(off / room);
    float z1 = textureLod(uSeaDepth, u, 0.0).r;
    if (z1 < 0.999999 && seaWorld(u, z1).y >= P.y - 0.004){
      float lo = 0.0, hi = 1.0;
      for (int i = 0; i < 4; i++){
        float m = 0.5 * (lo + hi);
        vec2 um = mix(uv0, u, m);
        float zm = textureLod(uSeaDepth, um, 0.0).r;
        if (zm >= 0.999999 || seaWorld(um, zm).y < P.y - 0.004) lo = m; else hi = m;
      }
      u = mix(uv0, u, lo * 0.55);
      z1 = textureLod(uSeaDepth, u, 0.0).r;
    }
    vec3 b1 = seaWorld(u, z1);
    if (z1 >= 0.999999 || P.y - b1.y > 0.45 * min(reach, 12.0) * down - 0.09){ uv = u; z = z1; bp = b1; }
  }
  bool deep = z >= 0.999999;
  float vert = deep ? 60.0 : max(P.y - bp.y, 0.0);
  float path = deep ? 60.0 : min(length(bp - P), vert / down * 1.3);
  float gone = smoothstep(5.0, 11.0, vert);
  vert = mix(vert, 60.0, gone); path = mix(path, 60.0, gone);
  float onBed = deep ? 0.0 : 1.0 - smoothstep(0.08, 0.35, bp.y - seaBed(bp.xz));
  float rows = abs(dFdy(uv.y)) * uViewport.y;
  float drawn = clamp(log2(1.0 / max(rows, 0.12)), 0.0, 2.3);
  vec3 bedCol = seaUnder(uv, max(clamp(vert * mix(2.2, 0.6, onBed), 0.0, 2.2) * (deep ? 0.0 : 1.0), drawn));

  float sh = seaShadow(P, 3.0);
  float sunUp = smoothstep(-0.015, 0.05, uWSunDir.y);
  vec3 keyIn = uWSunColor * max(uWSunDir.y, 0.0) * sh * sunUp;
  if (!deep && vert > 0.04 && vert < 6.0 && sunUp > 0.0){
    vec3 Lw = -refract(-uWSunDir, vec3(0.0, 1.0, 0.0), 0.75);
    float sBent = seaShadow(bp + Lw * (vert / max(Lw.y, 0.3)), 1.5 + min(vert, 3.0) * 2.0);
    float sFlat = seaShadow(bp + vec3(0.0, 0.03, 0.0), 2.0);
    float amb = dot(uWAmbSky, vec3(0.3333)) * PI, key = dot(uWSunColor, vec3(0.3333)) * max(uWSunDir.y, 0.0);
    float moved = smoothstep(0.3, 0.8, abs(sBent - sFlat));
    bedCol *= mix(1.0, clamp((amb + key * sBent) / max(amb + key * sFlat, 1e-4), 0.5, 1.6), moved * onBed);
  }
  vec3 T = exp(-uSeaAbsorb * (path + vert) - uSeaTurbid * path);
  vec3 Ein = keyIn + uWAmbSky * PI;
  vec3 inscat = uSeaBody * Ein / PI * (1.0 - exp(-(uSeaAbsorb * 1.6 + uSeaTurbid * 2.5 + 0.25) * path));
  float caus = 1.0;
  if (uSeaCaustics > 0.0 && vert < 2.8 && dist < 50.0){
    float direct = dot(keyIn, vec3(0.3333)) / max(dot(Ein, vec3(0.3333)), 1e-4);
    float k = uSeaCaustics * min(direct * 1.35, 1.0) * smoothstep(0.02, 0.16, vert) * (1.0 - smoothstep(1.4, 2.8, vert)) * (1.0 - smoothstep(28.0, 50.0, dist)) * mix(0.25, 1.0, onBed);
    if (k > 0.001) caus = 1.0 + (seaCaustic(bp.xz + uWSunDir.xz / max(uWSunDir.y, 0.3) * vert * 0.7, vert, dpx, dpy) - 1.0) * k;
  }
  float soak = 1.0 - (uSeaWet > 0.0 ? uSeaWetDark * 0.65 : 0.0) * onBed;
  vec3 bedTerm = bedCol * T * mix(soak, 0.68, smoothstep(0.0, 0.3, vert)) * caus;
  bedTerm *= mix(mix(0.5, 1.0, smoothstep(0.0, 0.5, vert)), 1.0, deep ? 1.0 : onBed);
  vec3 Lh = normalize(vec3(uWSunDir.x, 0.0, uWSunDir.z) + 1e-5);
  float crest = saturate((P.y - uSeaLevel) / max(uSeaHs * 0.55, 0.02));
  float face = saturate(-dot(N.xz, Lh.xz) * 4.0);
  float back = pow(saturate(dot(-V, Lh) * 0.5 + 0.5), 4.0);
  float sss = back * face * crest * 1.2 * smoothstep(0.15, 0.8, uSeaHs) * (uWSkyB.z > 0.5 ? 0.1 : 1.0);
  sss *= saturate(0.55 + 3.5 * dot(fine, Lh.xz)) * (0.4 + 1.2 * vnoise2(P.xz * 1.7 + uSeaTime * 0.3));
  inscat += uSeaScatter * uWSunColor * sh * sunUp * sss * saturate(path * 0.7);
  inscat += uSeaScatter * uWAmbSky * smoothstep(0.1, 0.9, (P.y - uSeaLevel) / max(uSeaHs, 0.02)) * (1.1 + 1.3 * min(gale, 1.0)) * saturate(path * 0.7) * smoothstep(0.3, 1.2, uSeaHs);

  vec3 spec = vec3(0.0);
  float disc = uWSkyA.x * sunUp * textureLod(uSeaEnv, vec2(0.5), 0.0).a;
  if (disc > 0.001){
    bool moon = uWSkyB.z > 0.5;
    vec2 sd = s2 + (moon ? 0.000015 : 0.000025);
    float g = seaGlint(V, N, uWSunDir, sd), top = moon ? 2.4 : 22.0, lobe = g;
    if (moon && uSeaFacet.x > 0.0) top = mix(top, 1.05, saturate(uSeaFacet.x));
    g = g / (1.0 + g / top);
    if (uSeaFacet.x > 0.0){
      float amt = saturate(uSeaFacet.x) * smoothstep(6.0, 22.0, dist), B = moon ? top : 0.55 * top;
      if (amt > 0.0 && lobe > 0.001) g = mix(g, B * seaFacets(P, slope, 0.9 * (1.0 - exp(-lobe / (0.9 * B)))), amt);
    }
    spec += uWSunColor * disc * sh * g * (moon ? 0.75 : 1.0) * (1.0 - hidden);
    spec += uWSunColor * disc * sh * seaGlint(V, N, uWSunDir, s2 + 0.03) * 0.22 * smoothstep(0.4, 0.8, V.y) * (1.0 - hidden);
  }
  vec3 pointDiffuse = vec3(0.0);
  for (int i = 0; i < 8; i++){
    vec4 C = uWPointCol[i];
    if (C.r + C.g + C.b <= 0.0) continue;
    vec3 L = uWPointPos[i].xyz - P; float rad = uWPointPos[i].w, d2 = dot(L, L) + rad * rad + 1e-4;
    vec3 l = L / sqrt(d2);
    spec += C.rgb / d2 * min(seaGlint(V, N, l, s2 + 0.25 * rad * rad / d2), 60.0);
    pointDiffuse += C.rgb / d2 * max(l.y, 0.15);
  }
  inscat += uSeaBody * pointDiffuse * 0.12;
  if (uLightGain > 0.0) spec += volumeLights(P, N, V, vec3(0.0), clamp(sqrt(sv * 1.5), 0.12, 0.65), vec3(0.02));

  vec3 col = (bedTerm + inscat) * (1.0 - F) + env * F + spec;

  float sn = vnoise2(P.xz * 2.3 + vec2(uSeaTime * 0.21, 0.0)) * 0.55 + vnoise2(P.xz * 0.51 - vec2(0.0, uSeaTime * 0.09)) * 0.45;
  float high = smoothstep(-0.25, 0.45, (P.y - uSeaLevel) / max(uSeaHs, 0.02));
  float sets = smoothstep(0.34, 0.72, vnoise2((P.xz - uSeaWind.xy * uSeaTime * 3.5) * 0.055));
  float caps = pow(saturate(white), 1.5) * min(uSeaWhite, 1.0) * (0.45 + 0.85 * high) * (0.25 + 1.7 * sets);
  float cov = max(caps - 0.07, 0.0) * (1.15 + 0.35 * min(gale, 1.0)) + obsFoam;
  if (gale > 0.0 && dist > 30.0){
    vec2 q = vec2(dot(P.xz, uSeaWind.xy) - uSeaTime * 7.0, dot(P.xz, vec2(-uSeaWind.y, uSeaWind.x)));
    float n = vnoise2(q / vec2(3.2, 9.0)) * 0.6 + vnoise2(q / vec2(1.1, 2.6) + 7.0) * 0.4;
    float grp = vnoise2(q / vec2(19.0, 37.0) + 3.0);
    cov += smoothstep(0.66, 0.84, n + (grp - 0.5) * 0.45) * min(gale, 1.0) * smoothstep(30.0, 80.0, dist) * (1.0 - smoothstep(600.0, 1100.0, dist)) * (0.5 + 0.5 * high);
  }
  float lines = 0.0;
  if (gale > 0.0){
    vec2 wd = uSeaWind.xy, wn = vec2(-wd.y, wd.x);
    float along = dot(P.xz, wd), across = dot(P.xz, wn) + 7.0 * vnoise2(P.xz * 0.045) + 1.5 * vnoise2(P.xz * 0.23);
    vec2 q = vec2(along / 140.0 - uSeaTime * 0.02, across / 19.0);
    float st = textureGrad(uSeaFoamTex, q, vec2(dot(dpx, wd) / 140.0, dot(dpx, wn) / 19.0), vec2(dot(dpy, wd) / 140.0, dot(dpy, wn) / 19.0)).b;
    float ragged = smoothstep(0.3, 0.72, vnoise2(vec2(along * 0.16, across * 0.7)) * 0.65 + vnoise2(vec2(along * 0.7, across * 2.3)) * 0.35);
    lines = gale * smoothstep(0.7, 0.98, st) * smoothstep(0.3, 0.75, vnoise2(P.xz * 0.033 + 5.0)) * ragged * (0.55 + 0.9 * sn);
  }
  float thin = min(vert0, max(depthT, 0.0) + 0.04);
  if (uSeaShoreFoam > 0.0){
    float surge = 0.5 + 0.5 * sin(uSeaTime * 1.15 + vnoise2(P.xz * 0.23) * 11.0 + 1.2);
    float width = uSeaShoreW * (0.2 + 0.9 * surge + 1.4 * sq(sn));
    float patchy = smoothstep(0.24, 0.7, vnoise2(P.xz * 0.9 + 7.0) * 0.6 + sn * 0.55);
    float beach = (1.0 - smoothstep(width * 0.1, width, max(depthT, 0.0))) * patchy;
    float rough = saturate(uSeaHs);
    float collar = (1.0 - smoothstep(0.01, 0.04 + sn * (0.1 + 0.55 * rough), vert0)) * smoothstep(0.1, 0.4, depthT - vert0)
      * smoothstep(0.22, 0.68, vnoise2(P.xz * 1.9 + vec2(uSeaTime * 0.45, -uSeaTime * 0.2)));
    cov += uSeaShoreFoam * (beach * 0.9 + collar * (0.4 + 0.6 * rough));
  }
  float drift = 0.0;
  if (run > 0.001){
    float lod = log2(max(foot * 512.0 / 4.3, 1.0)), st = 0.0;
    for (int d = 0; d < 2; d++){
      float th = (a0 + float(d)) * (PI / 8.0);
      vec2 fd = vec2(cos(th), sin(th)), fn = vec2(-fd.y, fd.x), off = fract(vec2(0.53, 0.29) * mod(a0 + float(d), 16.0));
      float v = textureLod(uSeaFoamTex, vec2(dot(p0, fd) / 17.0, dot(p0, fn) / 4.3) + off, lod).b * pw.x;
      if (pw.y > 0.0) v += textureLod(uSeaFoamTex, vec2(dot(p1, fd) / 17.0, dot(p1, fn) / 4.3) + off, lod).b * pw.y;
      st += v * (d == 0 ? 1.0 - fa : fa);
    }
    float bead = (vnoise2(p0 * 3.1) * 0.6 + vnoise2(p0 * 9.7 + 5.0) * 0.4) * pw.x;
    if (pw.y > 0.0) bead += (vnoise2(p1 * 3.1) * 0.6 + vnoise2(p1 * 9.7 + 5.0) * 0.4) * pw.y;
    float where_ = smoothstep(0.55, 0.85, vnoise2(P.xz * 0.33 + 3.0)) * 0.8 + 0.35 * (1.0 - smoothstep(0.08, 0.35, thin)) + churn;
    drift = smoothstep(0.62, 0.92, st) * smoothstep(0.45, 0.72, bead) * saturate(where_) * run;
  }
  if (seam > 0.002){
    float knots = smoothstep(0.34, 0.72, vnoise2(p0 * 4.3 + 2.0) * 0.6 + vnoise2(p0 * 13.0) * 0.4);
    drift = max(drift, saturate(seam) * knots);
  }
  float aer = min(uSeaWhite, 1.0) * saturate(caps * 1.3) * 0.45; vec3 emis = vec3(0.0);
  fxWaterMod(P, cov, aer, emis);
  if (drift > 0.0 || lines > 0.0) cov = max(cov, 0.004);
  cov = saturate(cov);

  float edge = smoothstep(0.0, 0.022, vert0);
  float keep = 1.0;
  vec3 Nf = normalize(N + vec3(0.0, 1.5, 0.0));
  vec3 Ef = uWSunColor * saturate(dot(Nf, uWSunDir) * 0.8 + 0.2) * sh * sunUp + uWAmbSky * PI * 0.85 + (uWSkyHorizon + uWSunHor.rgb * uWSunHor.a * 0.5) * 0.5 + pointDiffuse;
  if (aer > 0.002){
    float a = saturate(aer) * (1.0 - F * 0.6);
    float mott = 0.55 + 0.95 * vnoise2(P.xz * 4.3 + uSeaTime * 0.7) * (0.6 + 0.8 * vnoise2(P.xz * 11.0 - uSeaTime));
    vec3 milk = mix(vec3(0.24, 0.36, 0.35), uSeaBody / max(max(uSeaBody.r, uSeaBody.g), max(uSeaBody.b, 1e-4)) * 0.38, 0.35);
    col = mix(col, milk * Ef / PI * mott, a * 0.72);
    keep *= 1.0 - a * 0.72;
  }
  if (cov > 0.003){
    mat2 M = rot2(1.3);
    vec2 ua = p0 / 3.7, ub = M * p0 / 1.21 + 0.37;
    vec4 a = textureGrad(uSeaFoamTex, ua, dpx / 3.7, dpy / 3.7), b = textureGrad(uSeaFoamTex, ub, M * dpx / 1.21, M * dpy / 1.21);
    if (pw.y > 0.0){
      vec4 a1 = textureGrad(uSeaFoamTex, p1 / 3.7, dpx / 3.7, dpy / 3.7), b1 = textureGrad(uSeaFoamTex, M * p1 / 1.21 + 0.37, M * dpx / 1.21, M * dpy / 1.21);
      a = (a - 0.5) * pw.x / length(pw) + (a1 - 0.5) * pw.y / length(pw) + 0.5;
      b = (b - 0.5) * pw.x / length(pw) + (b1 - 0.5) * pw.y / length(pw) + 0.5;
    }
    float pat = a.r * 0.6 + b.r * 0.3 + b.g * 0.22;
    float th = 0.7 - cov * 0.47;
    float alpha = smoothstep(th - 0.09, th + 0.13, pat) * (0.68 + 0.32 * smoothstep(th, th + 0.3, pat)) * (0.6 + 0.4 * cov);
    alpha = mix(alpha, smoothstep(0.06, 0.95, cov) * 0.7, smoothstep(0.08, 0.6, foot));
    alpha = saturate(alpha * 1.08) * smoothstep(0.015, 0.2, cov) * edge;
    float near_ = 1.0 - smoothstep(0.012, 0.06, foot);
    vec4 c = textureGrad(uSeaFoamTex, p0 * 1.9 + 0.61, dpx * 1.9, dpy * 1.9);
    float froth = smoothstep(0.3, 0.8, c.r) * 0.95 + c.g * 0.6;
    alpha *= mix(1.0, saturate(froth + smoothstep(0.55, 1.0, cov) * 0.6), near_ * 0.85);
    float body = smoothstep(0.25, 0.85, pat);
    vec3 foam = vec3(0.76, 0.79, 0.82) * (0.5 + 0.42 * body + 0.22 * b.g + 0.12 * (b.r - 0.5) + 0.2 * near_ * (froth - 0.6)) * Ef / PI;
    float toward = textureGrad(uSeaFoamTex, ub + M * uWSunDir.xz * 0.05 / 1.21, M * dpx / 1.21, M * dpy / 1.21).r;
    if (pw.y <= 0.0) foam *= clamp(1.0 + (b.r - toward) * 0.9 * cov, 0.65, 1.3);
    col = mix(col, foam, alpha);
    keep *= 1.0 - alpha;
    if (drift > 0.0 || lines > 0.0){
      float d = saturate(drift * (0.22 + 0.4 * b.g) + lines * 0.6 * smoothstep(0.3, 0.85, a.r * 0.45 + b.r * 0.55)) * edge * (1.0 - alpha);
      col = mix(col, vec3(0.7, 0.72, 0.68) * Ef / PI, d);
      keep *= 1.0 - d;
    }
  }
  col += emis;

  if (!open){
    float lw = clamp(fwidth(vert0) * 1.6, 0.008, 0.06);
    col *= 1.0 - 0.32 * (1.0 - smoothstep(0.0, max(0.06, lw * 2.0), vert0));
    float lip = smoothstep(0.0, lw * 0.35, vert0) * (1.0 - smoothstep(lw * 0.5, lw * 1.6, vert0));
    if (lip > 0.001){
      float broken = smoothstep(0.46, 0.76, vnoise2(P.xz * 6.1 + uSeaTime * 0.35) * 0.6 + vnoise2(P.xz * 1.7 - uSeaTime * 0.2) * 0.4);
      col += (uWAmbSky * 0.9 + uWSkyHorizon * 0.25 + uWSunColor * sh * sunUp * 0.035 + pointDiffuse * 0.1) * lip * broken * 0.36;
    }
  }

  vec3 ground = textureLod(uSeaScene, uv0, 0.0).rgb * 0.94;
  vec3 hazed = bedTerm * (1.0 - F) * keep * edge + ground * (1.0 - edge);
  vec3 weight = T * (1.0 - F) * keep * edge + (1.0 - edge);
  col = mix(ground, col, edge);
  vec3 k0 = fxAtmos(vec3(0.0), uCamPos, P), k1 = fxAtmos(vec3(1.0), uCamPos, P);
  float away = smoothstep(50.0, 450.0, dist);
  if (away > 0.0) k0 = mix(k0, textureLod(uSeaEnv, vec2(atan(-V.x, -V.z) / TAU + 0.5, 0.09), 2.5).rgb * (1.0 - saturate(k1.g - k0.g)), away);
  col = hazed + (col - hazed) * (k1 - k0) + k0 * (1.0 - saturate(weight));
  o = vec4(max(col, vec3(0.0)), 0.0);
}`;

  const WET_FS = (hooks) => `
#include <common>
#include <noise>
#include <noisetex>
#include <camera>
${LIB}
${HOOKLIB}
${hooks}
#include <atmos>
uniform sampler2D uSeaDepth, uSeaEnv;
uniform float uSeaWet, uSeaWetDark;
uniform vec4 uSeaArea;
out vec4 o;
void main(){
  float z = texelFetch(uSeaDepth, ivec2(gl_FragCoord.xy), 0).r;
  vec3 q = worldFromNdc(vec3(gl_FragCoord.xy / uViewport, z) * 2.0 - 1.0);
  vec3 nrm = cross(dFdx(q), dFdy(q));
  float hpx = fwidth(q.y);
  if (z >= 0.999999) discard;
  float h = q.y - uSeaLevel, w = 0.0;
  bool inside = uSeaArea.z <= 0.0 || (abs(q.x - uSeaArea.x) < uSeaArea.z + 1.0 && abs(q.z - uSeaArea.y) < uSeaArea.w + 1.0);
  if (uSeaWet > 0.0 && inside && h > -0.05 && h < uSeaWet * 4.0){
    float n1 = vnoise2(q.xz * 0.8 + 31.0), n2 = vnoise2(q.xz * 3.7 + 13.0), n3 = vnoise2(q.xz * 15.0 + 5.0), n4 = vnoise2(q.xz * 41.0 + 19.0);
    float px3 = min(hpx * 3.0, 0.3);
    float top = max(uSeaWet * (0.35 + 1.4 * n1 * n1 + 0.7 * n2), px3);
    float lift = h + (n3 - 0.5) * uSeaWet * 0.8 + (n4 - 0.5) * uSeaWet * 0.45;
    if (lift < top){
      float r = (0.12 + uSeaWet * 2.6) * (0.3 + 0.8 * n2 + 0.45 * n3 + 0.25 * n4) + px3;
      float low = min(seaBed(q.xz), min(min(seaBed(q.xz + vec2(r, 0.0)), seaBed(q.xz - vec2(r, 0.0))), min(seaBed(q.xz + vec2(0.0, r)), seaBed(q.xz - vec2(0.0, r)))));
      float near_ = smoothstep(-0.015, 0.05, uSeaLevel - low);
      if (near_ > 0.0){
        w = (1.0 - smoothstep(0.15 * top, top * 1.15, lift)) * mix(1.0, 0.6 + 0.55 * n2 * (0.5 + n4), smoothstep(0.0, top, lift)) * near_;
      }
    }
    w *= smoothstep(-0.05, -0.01, h);
  }
  w = max(w, saturate(fxWaterWet(q)));
  w *= 1.0 - smoothstep(30.0, 110.0, length(q - uCamPos));
  if (w <= 0.001) discard;
  vec3 v = normalize(uCamPos - q);
  nrm = dot(nrm, nrm) > 1e-20 ? normalize(nrm) : vec3(0.0, 1.0, 0.0);
  if (dot(nrm, v) < 0.0) nrm = -nrm;
  nrm = normalize(mix(vec3(0.0, 1.0, 0.0), nrm, 0.7) + vec3(vnoise2(q.xz * 9.0) - 0.5, 0.0, vnoise2(q.xz * 9.0 + 7.3) - 0.5) * 0.7);
  vec3 R = reflect(-v, nrm);
  float F = 0.02 + 0.98 * pow(1.0 - saturate(dot(nrm, v)), 5.0);
  vec3 refl = textureLod(uSeaEnv, vec2(atan(R.x, R.z) / TAU + 0.5, sqrt(saturate(R.y))), 4.0).rgb;
  float glisten = smoothstep(0.3, 0.8, vnoise2(q.xz * 3.7 + 11.0) * 0.65 + vnoise2(q.xz * 13.0) * 0.35);
  float glint = pow(saturate(dot(R, uWSunDir)), 40.0) * glisten * smoothstep(-0.015, 0.05, uWSunDir.y);
  float a = w * uSeaWetDark;
  vec3 haze = fxAtmos(vec3(0.0), uCamPos, q);
  float clear_ = saturate(fxAtmos(vec3(1.0), uCamPos, q).g - haze.g);
  o = vec4(haze * a + (refl * max(F, 0.04) * (0.25 + 0.75 * glisten) * 0.5 + uWSunColor * glint * 0.035) * w * clear_, a);
}`;

  const SPRAY_VS = `
#include <common>
#include <noise>
#include <camera>
${LIB}
uniform highp sampler2DArray uSeaDisp, uSeaDeriv, uSeaFoam;
uniform vec4 uSeaWind;
uniform vec2 uSpray;
out vec2 vQ;
out vec3 vPos;
out float vA, vSeed;
void main(){
  int n = int(uSpray.y);
  vec3 a = worldFromNdc(vec3(0.0, 0.0, -1.0)), b = worldFromNdc(vec3(0.0, 0.0, 1.0));
  vec2 ahead = normalize((b - a).xz + 1e-5);
  vec2 cell = floor((uCamPos.xz + ahead * uSpray.x * uSpray.y * 0.42) / uSpray.x) - float(n / 2) + vec2(gl_InstanceID % n, gl_InstanceID / n);
  vec3 h = hashI3(ivec3(ivec2(cell), 17));
  float life = uSeaTime / 1.6 + h.z, ph = fract(life);
  vec3 g = hashI3(ivec3(ivec2(cell), int(floor(life)) + 101));
  vec2 src = (cell + g.xy) * uSpray.x;
  float white = 0.0;
  vec3 disp = vec3(0.0);
  for (int c = 0; c < 3; c++){
    mat2 R = seaRot(c);
    vec3 q = vec3(transpose(R) * src / uSeaSizes[c], float(c));
    vec3 d = textureLod(uSeaDisp, q, 1.0).xyz;
    disp.xz += R * d.xz; disp.y += d.y;
    if (c < 2) white += max(textureLod(uSeaFoam, q, 1.0).r, textureLod(uSeaDeriv, q, 1.0).a) * (c == 1 ? 0.65 : 0.9);
  }
  float s = smoothstep(0.2, 0.7, white) * step(-0.05, disp.y);
  vA = s * smoothstep(0.0, 0.18, ph) * (1.0 - ph);
  vSeed = h.x * 37.0 + g.z * 11.0;
  int k = gl_VertexID;
  vQ = vec2(k == 1 || k == 3 || k == 4 ? 1.0 : -1.0, k == 2 || k == 4 || k == 5 ? 1.0 : -1.0);
  vec3 pos = vec3(src.x + disp.x, uSeaLevel + disp.y + 0.15, src.y + disp.z);
  pos.xz += uSeaWind.xy * ph * (1.5 + 3.0 * g.z);
  pos.y += (0.3 + 1.1 * g.z) * sin(ph * 2.3);
  vec3 rd = normalize(pos - uCamPos), right = normalize(cross(rd, vec3(0.0, 1.0, 0.0))), up = cross(right, rd);
  float size = (0.3 + 1.1 * ph) * (0.6 + 0.8 * h.y);
  pos += (right * vQ.x * 1.3 + up * vQ.y * 0.7) * size;
  vA *= smoothstep(2.0, 7.0, length(pos - uCamPos));
  vPos = pos;
  gl_Position = vA > 0.004 ? uViewProj * vec4(pos, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
  const SPRAY_FS = `
#include <common>
#include <noise>
#include <camera>
#include <atmos>
uniform vec3 uWAmbSky;
in vec2 vQ;
in vec3 vPos;
in float vA, vSeed;
out vec4 o;
void main(){
  vec2 q = vQ * vec2(1.0, 1.15);
  float n = fbm2(q * vec2(1.6, 2.6) + vSeed, 4), m = fbm2(q * vec2(3.5, 8.0) - vSeed, 3);
  float body = 1.0 - smoothstep(0.15, 0.95, length(q) + (n - 0.47) * 1.7);
  float a = body * smoothstep(0.3, 0.72, m) * min(vA * 1.6, 1.0) * 0.58;
  if (a <= 0.003) discard;
  vec3 light = uWAmbSky * PI * 1.3 + uWSkyHorizon * 0.9 + uWSunColor * saturate(uWSunDir.y) * 0.45;
  o = vec4(fxAtmos(vec3(0.74, 0.78, 0.82) * light / PI, uCamPos, vPos) * a, a);
}`;

  FX.glsl.waterheight = `
#include <common>
uniform highp sampler2DArray uSeaDisp;
uniform vec3 uSeaSizes, uSeaRot;
uniform float uSeaLevel, uSeaTime;
uniform vec2 uSeaFlow;
float fxWaterHeight(vec2 xz){
  float h = uSeaLevel;
  for (int c = 0; c < 3; c++){
    float a = uSeaRot[c];
    vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * (xz - uSeaFlow * uSeaTime);
    h += textureLod(uSeaDisp, vec3(q / uSeaSizes[c], float(c)), 0.0).y;
  }
  return h;
}
`;

  const drawLate = (world) => {
    if (world._drawsLate) return;
    world._drawsLate = true;
    world.drawItems = function drawItems(f) {
      for (const it of this.items) if (!it.late) it.draw(this, f);
      for (const it of this.items) if (it.late) it.draw(this, f);
    };
  };

  class Water {
    constructor(world, o = {}) {
      const kind = o.kind || 'lake';
      const base = PRESETS[kind];
      if (!base) throw new Error(`water: unknown kind "${kind}" (have: ${Object.keys(PRESETS).join(', ')})`);
      const cfg = { ...base, ...o };
      if (o.swell && base.swell) cfg.swell = { ...base.swell, ...o.swell };
      if (kind === 'ocean' && o.waveHeight !== undefined && o.fetch === undefined) {
        const U = Math.max(0.5, Math.hypot(cfg.wind[0], cfg.wind[1]));
        const natural = (TAU * GRAV) / Math.pow(22 * Math.cbrt((GRAV * GRAV) / (U * cfg.fetch)), 2);
        const L = Math.max(Math.min(natural, cfg.waveHeight / FX.clamp(0.0187 + 0.008 * (U - 9.4), 0.0185, 0.06)), 4);
        cfg.fetch = FX.clamp((Math.pow(22 / Math.sqrt((TAU * GRAV) / L), 3) * GRAV * GRAV) / U, 500, 400000);
      }
      if (kind === 'ocean' && o.choppiness === undefined) cfg.choppiness = base.choppiness + FX.clamp((Math.hypot(cfg.wind[0], cfg.wind[1]) - 10) * 0.05, 0, 0.27);
      this.cfg = cfg;
      this.kind = kind;
      this.late = true;
      drawLate(world);
      const G = (this.G = world.G);
      const gl = G.gl, ctx = world.ctx;
      this.capture = !!ctx.capture;
      this.level = cfg.level ?? 0;
      this.wet = cfg.wet;
      this.obstacles = cfg.obstacles || [];
      this.uniforms = cfg.uniforms || {};
      const N = (this.N = ctx.pick({ low: 128, medium: 128, high: 256, ultra: 256 }));

      const flowFn = typeof cfg.flow === 'string';
      this.flow = flowFn ? [0, 0] : cfg.flow || [0, 0];
      this.still = !flowFn && !this.flow[0] && !this.flow[1];
      const flow = (flowFn ? '#define SEA_FLOWMAP\n' + cfg.flow : 'vec2 fxWaterFlow(vec2 p){ return uSeaFlow; }') + '\n';

      const spectrum = buildSpectrum(cfg, N);
      this.h0 = G.tex2D(3 * N, N, { format: 'rgba32f', filter: 'nearest', data: spectrum.data });
      const z = 2.5 - 0.6 * cfg.whitecaps - 0.15 * FX.clamp((Math.hypot(cfg.wind[0], cfg.wind[1]) - 11) / 4, 0, 1);
      this.foamAt = spectrum.slopes.map((v) => {
        const sigma = Math.max(1e-4, cfg.choppiness * Math.sqrt(v));
        return [1 - z * sigma, 0.8 * sigma];
      });
      this.fft = G.pingpong(3 * N, N, ['rgba32f', 'rgba32f'], { filter: 'nearest' });
      const array = (format, anisotropy, layers = 3) => G.tex2DArray(N, N, layers, { format, filter: 'mipmap', anisotropy });
      this.capillary = cfg.capillary ?? (kind === 'ocean' ? 1 : 0);
      this.disp = array('rgba16f');
      this.slope = array('rgba16f', 8, this.capillary > 0 ? 4 : 3);
      this.deriv = array('rgba16f', 8);
      const layered = (attach) => {
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        attach.forEach(([tex, layer], i) => gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, tex.tex, 0, layer));
        gl.drawBuffers(attach.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('water: layered framebuffer incomplete');
        const t = { fb, colors: [], w: N, h: N };
        G.fbos.add(t);
        return t;
      };
      this.cascadeFbo = [0, 1, 2].map((c) => layered([[this.disp, c], [this.slope, c], [this.deriv, c]]));
      if (this.capillary > 0) {
        const fb = layered([[this.slope, 3]]);
        G.pass(G.program(RIPPLETEX_FS, { name: 'water/ripple-map' }), fb, { uSize: N });
        gl.deleteFramebuffer(fb.fb);
        G.fbos.delete(fb);
        G.generateMipmap(this.slope);
      }
      if (cfg.whitecaps > 0) {
        this.foam = [array('r16f', 8), array('r16f', 8)];
        this.foamFbo = this.foam.map((t) => layered([[t, 0], [t, 1], [t, 2]]));
      }

      this.pSpectrum = G.program(SPECTRUM_FS, { name: 'water/spectrum' });
      this.pFly = G.program(BUTTERFLY_FS, { name: 'water/butterfly' });
      this.pAssemble = G.program(ASSEMBLE_FS, { name: 'water/assemble' });
      if (this.foam) this.pFoam = G.program(FOAMSTEP_FS, { name: 'water/foam' });
      this.pEnv = G.program(ENV_FS, { name: 'water/env' });

      const user = [cfg.displace, cfg.mod, cfg.reflect].filter(Boolean).join('\n');
      const has = (fn) => new RegExp(`\\b${fn}\\s*\\(`).test(user);
      const stub = (fn, code) => (has(fn) ? '' : code + '\n');
      const displace = stub('fxWaterDisplace', 'float fxWaterDisplace(vec2 p){ return 0.0; }') + (cfg.displace || '') + '\n';
      const vsHooks = displace;
      const fsHooks = displace + stub('fxWaterMod', 'void fxWaterMod(vec3 p, inout float foam, inout float aeration, inout vec3 emission){}')
        + stub('fxWaterReflect', 'vec3 fxWaterReflect(vec3 p, vec3 r, float rough, vec3 env){ return env; }') + (cfg.reflect || '') + '\n';
      const wetStub = stub('fxWaterWet', 'float fxWaterWet(vec3 p){ return 0.0; }');
      const fsMod = fsHooks + (cfg.mod || '') + '\n' + wetStub;
      this.hasWetHook = has('fxWaterWet');
      const wetHooks = this.hasWetHook
        ? displace + stub('fxWaterMod', 'void fxWaterMod(vec3 p, inout float foam, inout float aeration, inout vec3 emission){}') + cfg.mod + '\n'
        : wetStub;
      const defines = world.defines;
      this.pSurf = G.program(defines + SURF_FS(flow, fsMod), { vs: defines + SURF_VS(flow, vsHooks), name: 'water/surface' });
      this.pWet = G.program(defines + WET_FS(wetHooks), { name: 'water/wet' });

      if (this.foam && Math.hypot(cfg.wind[0], cfg.wind[1]) > 11) this.pSpray = G.program(SPRAY_FS, { vs: SPRAY_VS, name: 'water/spray' });

      this.foamTex = G.tex2D(512, 512, { format: 'rgba8', filter: 'mipmap', wrap: 'repeat', anisotropy: 16 });
      const foamFbo = G.fbo([this.foamTex]);
      G.pass(G.program(FOAMTEX_FS, { name: 'water/foam-pattern' }), foamFbo, { uSize: 512 });
      G.generateMipmap(this.foamTex);

      this.envSize = [1024, 384];
      this.env = G.tex2D(this.envSize[0], this.envSize[1], { format: 'rgba16f', filter: 'mipmap', wrap: 'repeat' });
      gl.bindTexture(gl.TEXTURE_2D, this.env.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      this.envFbo = G.fbo([this.env]);

      const [gx, gy] = ctx.pick({ low: [180, 190], medium: [240, 250], high: [300, 310], ultra: [420, 430] });
      this.grid = [gx, gy];
      const idx = new Uint32Array((gx - 1) * (gy - 1) * 6);
      let k = 0;
      for (let y = 0; y < gy - 1; y++) {
        for (let x = 0; x < gx - 1; x++) {
          const i = y * gx + x;
          idx[k++] = i; idx[k++] = i + 1; idx[k++] = i + gx;
          idx[k++] = i + 1; idx[k++] = i + gx + 1; idx[k++] = i + gx;
        }
      }
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      this.count = idx.length;

      this.obsData = new Float32Array(96);
      this.copy = null;
      this.reset();
    }

    reset() {
      this.fftTime = null;
      this.foamIndex = null;
      this.foamCur = 0;
      this.envKey = null;
    }

    _fft(t) {
      const G = this.G, N = this.N, c = this.cfg;
      G.pass(this.pSpectrum, this.fft.write, { uH0: this.h0, uTime: t, uDepth: c.depth, uSizes: c.sizes, uN: N, uSeaLoop: this.loopT || 0 });
      this.fft.swap();
      for (let vert = 0; vert < 2; vert++) {
        for (let m = 2; m <= N; m *= 2) {
          G.pass(this.pFly, this.fft.write, { uA: this.fft.read.colors[0], uB: this.fft.read.colors[1], uN: N, uM: m, uVert: vert });
          this.fft.swap();
        }
      }
      for (let i = 0; i < 3; i++) {
        G.pass(this.pAssemble, this.cascadeFbo[i], { uA: this.fft.read.colors[0], uB: this.fft.read.colors[1], uN: N, uCascade: i, uChop: c.choppiness, uFoamJ: this.foamAt[i][0], uFoamSoft: this.foamAt[i][1] });
      }
      this.fftTime = null;
    }

    _simulate(t) {
      const G = this.G, c = this.cfg;
      if (this.foam) {
        const dt = 0.15, target = Math.floor(t / dt), warm = 30;
        if (this.foamIndex === null || target < this.foamIndex || target - this.foamIndex > warm) {
          for (const fbo of this.foamFbo) G.clear(fbo, [0, 0, 0, 0]);
          this.foamIndex = target - warm;
        }
        if (this.foamIndex < target) {
          const w = Math.hypot(c.wind[0], c.wind[1]) || 1;
          while (this.foamIndex < target) {
            this.foamIndex++;
            this._fft(this.foamIndex * dt);
            const drift = [];
            for (let i = 0; i < 3; i++) {
              const a = -ROT[i], dx = (c.wind[0] / w), dz = (c.wind[1] / w), step = (0.04 * w * dt) / c.sizes[i];
              drift.push((dx * Math.cos(a) - dz * Math.sin(a)) * step, (dx * Math.sin(a) + dz * Math.cos(a)) * step);
            }
            G.pass(this.pFoam, this.foamFbo[1 - this.foamCur], { uDeriv: this.deriv, uPrev: this.foam[this.foamCur], uDecay: Math.exp(-dt / (c.foamLife ?? 2.6)), uDrift: drift });
            this.foamCur = 1 - this.foamCur;
            if (this.foamIndex % 8 === 0) G.finish();
          }
          G.generateMipmap(this.foam[this.foamCur]);
          this.fftTime = null;
        }
      }
      const stale = this.capture ? 0.5 / 60 : 0;
      if (this.fftTime === null || Math.abs(this.fftTime - t) > stale) {
        this._fft(t);
        G.generateMipmap(this.disp);
        G.generateMipmap(this.slope);
        G.generateMipmap(this.deriv);
        this.fftTime = t;
      }
    }

    _bakeEnv(world) {
      const u = world.uniforms(), L = world.look;
      const key = JSON.stringify([L, world.glow, world.flashes, u.uWSkyC]);
      const now = world.frameTime ?? world.time;
      if (this.envKey === key && Math.abs(now - this.envTime) < (this.capture ? 1e-3 : 0.25)) return;
      const G = this.G;
      u.uWSkyA = [0, u.uWSkyA[1], u.uWSkyA[2], u.uWSkyA[3]];
      G.pass(this.pEnv, this.envFbo, { ...u, uSize: this.envSize, uHalo: 0.75 * L.disc });
      G.generateMipmap(this.env);
      this.envKey = key;
      this.envTime = now;
    }

    _copyTarget(w, h) {
      const G = this.G;
      if (this.copy && this.copy.w === w && this.copy.h === h) return this.copy;
      if (this.copy) G.destroyTarget(this.copy.fbo);
      const color = G.tex2D(w, h, { format: 'rgba16f', filter: 'mipmap' });
      const depth = G.tex2D(w, h, { format: 'depth32f' });
      this.copy = { w, h, color, depth, fbo: G.fbo([color], depth) };
      return this.copy;
    }

    _blit(f, bits) {
      const gl = this.G.gl;
      this.G.setState({ depthWrite: true });
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.scene.fb);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.copy.fbo.fb);
      gl.blitFramebuffer(0, 0, f.width, f.height, 0, 0, f.width, f.height, bits, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    }

    surfaceUniforms(world = this.world, t = this.time || 0) {
      const terr = world?.terrain;
      const T = this.loopT;
      const seaTime = T > 0 && this.still ? (T / (2 * Math.PI)) * Math.sin((2 * Math.PI * t) / T) : t;
      return {
        uSeaDisp: this.disp, uSeaSizes: this.cfg.sizes, uSeaRot: ROT, uSeaLevel: this.level, uSeaTime: seaTime, uSeaFlow: this.flow,
        uSeaFlowPeriod: this.cfg.flowPeriod ?? 3.2,
        uSeaTNear: terr ? terr.near.tex : null, uSeaTFar: terr ? terr.far.tex : null,
        uSeaTNearMap: terr ? terr.near.map : [0, 0, 1], uSeaTFarMap: terr ? terr.far.map : [0, 0, 1],
        uSeaTerr: terr ? [terr.center[0], terr.center[1], terr.size * 0.5, 1] : [0, 0, 0, 0],
      };
    }

    _range(f) {
      const cam = f.camera, m = cam.viewProj, fw = cam.forward;
      let top = 1.3;
      const hl = Math.hypot(fw[0], fw[2]);
      if (hl > 1e-3 && cam.eye[1] > this.level) {
        const p = [cam.eye[0] + (fw[0] / hl) * 1e4, cam.eye[1], cam.eye[2] + (fw[2] / hl) * 1e4];
        const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
        const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
        if (w > 0) top = Math.min(1.3, y / w + 0.003);
      }
      const c = this.cfg, amp = c.waveHeight + (c.swell ? c.swell.height : 0) + c.swash;
      const k = amp / Math.max(cam.eye[1] - this.level, 0.8);
      const side = 1.12 + Math.min(k * 0.5, 0.5);
      return [-side, side, -1.2 - Math.min(k * 2.2, 2.0), top];
    }

    drawShadow() {}

    dispose() {
      const G = this.G, gl = G.gl;
      for (const t of [this.h0, this.disp, this.slope, this.deriv, this.foamTex, this.env, ...(this.foam || [])]) G.destroyTexture(t);
      for (const fbo of [...this.cascadeFbo, ...(this.foamFbo || []), this.envFbo]) gl.deleteFramebuffer(fbo.fb);
      for (const fbo of [this.fft.read, this.fft.write]) G.destroyTarget(fbo);
      if (this.copy) G.destroyTarget(this.copy.fbo);
      this.copy = null;
    }

    draw(world, f) {
      const G = this.G, gl = G.gl, c = this.cfg;
      this.world = world;
      const t = f.time * (c.speed ?? 1);
      this.time = t;
      this.loopT = (world.loop || 0) * (c.speed ?? 1);
      const ndc = this._range(f);
      if (ndc[3] <= ndc[2]) return;
      this._simulate(t);
      this._bakeEnv(world);
      this._copyTarget(f.width, f.height);
      this._blit(f, gl.DEPTH_BUFFER_BIT);

      const wind = Math.hypot(c.wind[0], c.wind[1]) || 1;
      const obs = this.obsData;
      obs.fill(0);
      const list = this.obstacles.slice(0, 24);
      list.forEach((b, i) => obs.set([b[0], b[1], b[2], b[3] ?? 1], i * 4));
      const drift = (v, size) => {
        const x = this.loopT > 0 ? (Math.max(1, Math.round((v * this.loopT) / size)) * t) / this.loopT : (v * t) / size;
        return x - Math.floor(x);
      };
      const eye = 2 ** Math.round(Math.log2(Math.max(f.camera.eye[1] - this.level, 1)));
      const uni = {
        ...world.uniforms(), ...f.camera.uniforms(f.width, f.height), ...this.surfaceUniforms(world, t), uTime: f.time,
        uSeaSlope: this.slope, uSeaDeriv: this.deriv, uSeaFoam: this.foam ? this.foam[this.foamCur] : null,
        uSeaFoamTex: this.foamTex, uSeaEnv: this.env, uSeaDepth: this.copy.depth, uSeaScene: this.copy.color,
        uSeaGrid: this.grid, uSeaNdc: ndc, uSeaShoreDamp: c.shoreDamp, uSeaSwash: c.swash,
        uSeaHs: c.waveHeight + (c.swell ? c.swell.height : 0), uSeaRough: c.roughness, uSeaCalm: c.calm, uSeaGustScale: c.gustScale,
        uSeaShoreFoam: c.shoreFoam, uSeaShoreW: c.shoreWidth, uSeaWhite: this.foam ? c.whitecaps : 0, uSeaSSR: c.ssr ?? 1,
        uSeaStreaks: c.streaks, uSeaCaustics: c.caustics, uSeaTurbid: c.turbidity,
        uSeaAbsorb: c.absorb, uSeaBody: c.body, uSeaScatter: c.scatter,
        uSeaWind: [c.wind[0] / wind, c.wind[1] / wind, wind, 0], uSeaArea: c.area || [0, 0, 0, 0],
        uSeaClip: [f.camera.near, f.camera.far], uSeaObs: obs, uSeaObsCount: list.length,
        uSeaWet: this.wet, uSeaWetDark: c.wetDark,
        uSeaFacet: [c.facet ?? 1, world.loop || 0, 1 / f.camera.pixelScale, eye],
        uSeaCap: [this.capillary > 0 ? (c.capSlope ?? 0.0036) * this.capillary : 0, 0, 0, 0],
        uSeaCapOff: [drift(0.42, 1.13), 0, drift(0.3, 0.71), 0],
        uSeaNear: c.nearReflect ?? 1,
        ...this.uniforms,
      };

      if (this.wet > 0 || this.hasWetHook) G.pass(this.pWet, f.scene, uni, { blend: 'premult' });

      this._blit(f, gl.COLOR_BUFFER_BIT);
      G.generateMipmap(this.copy.color);
      G.bind(f.scene);
      G.setState({ depthTest: true, depthWrite: true });
      G.use(this.pSurf, uni);
      gl.bindVertexArray(this.vao);
      gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
      if (this.pSpray && (c.spray ?? 1) > 0) {
        G.setState({ depthTest: true, depthWrite: false, blend: 'premult' });
        G.use(this.pSpray, { ...uni, uSpray: [1.5, 80] });
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 6400);
      }
      gl.bindVertexArray(null);
      G.setState({});
    }
  }

  FX.worldItem('water', {
    order: 9,
    create: (world, o) => new Water(world, o),
  });
  FX.Water = Water;
  FX.waterKinds = PRESETS;
})();
