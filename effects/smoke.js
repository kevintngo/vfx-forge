(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;

  const DUR = 10;
  const PIG_A = [0.52, 0.105, 0.31];
  const PIG_B = [0.04, 0.3, 0.365];
  const SUN = v3.norm([-0.235, 0.118, -0.985]);
  const SMOKE_K = 48;
  const VIEW_K = 31;
  const SHAPE = [0.85, 0.75, 0.45, 0.22];
  const HAZE_K = 0.08;

  const PAD = [0.45, -0.45, 2.6, 0.09];
  const SOCK = [-4.2, 0, -4.4];
  const TRUCK = [3.8, 0, -6.3];
  const TRUCK_F = v3.norm([-0.82, 0, 0.57]);
  const CRATES = [3.2, 0, -2.25];
  const JERRY = [2.3, 0, -2.0];
  const BAGS = [-3.45, 0, -1.55];
  const HUT = [14.0, 0, -62.0];
  const HUT_YAW = 0.5;
  const DRUMS = [-8.3, 0, -21.5];
  const CHUNK = [1.505, 0.04, -0.578];
  const LEVER0 = [0.44, 0.004, 1.02];
  const LEVER1 = [2.04, 0.004, -0.12];

  const CANS = [
    { base: [0.06, 0.006, 0.74], axis: v3.norm([-0.035, 1.0, -0.02]), jet: v3.norm([-0.2, 0.98, -0.02]), speed: 5.4, pig: 0 },
    { base: [1.672, 0.034, -0.5], axis: v3.norm([-0.74, 0.66, -0.12]), jet: v3.norm([-0.46, 0.86, -0.22]), speed: 5.0, pig: 1 },
  ];
  const CAN_S = 1.5;
  const nozzle = (c) => v3.add(c.base, v3.scale(c.axis, 0.14 * CAN_S));
  const IGNITE = [0.0, 0.16];
  const BURNOUT = [8.7, 8.5];
  const SWEEP = [8.45, 8.95];
  const GUST = [-2.1, 0, 1.25];
  const SHADE = [8.35, 8.55, 9.3];
  const WASH_ON = [4.7, 5.5], WASH_OFF = [8.05, 8.9];
  const WASH_DIR = v3.norm([-0.78, -0.1, 0.62]);
  const SWIRL = 0.95;
  const BLAST = 5.0;
  const BF = v3.norm([-0.872, 0, 0.49]);
  const RIPPLES = Array.from({ length: 14 }, (_, i) => {
    const k = 85 * 2 ** (0.16 * i), u = 2 * ((0.618034 * i + 0.3) % 1) - 1, a = u * Math.abs(u), c = Math.cos(a), s = Math.sin(a);
    return `vec4(${[k * (BF[0] * c - BF[2] * s), k * (BF[2] * c + BF[0] * s), k * Math.sqrt(9.81 / k + 7.3e-5 * k), ((0.754878 * i) % 1) * 6.2832].map((n) => n.toFixed(3)).join(', ')})`;
  }).join(', ');

  const powerAt = (i, t) => {
    const s = t - IGNITE[i];
    if (s < 0 || t >= BURNOUT[i]) return 0;
    let p = FX.smoothstep(0, 0.14, s) * (1 + 0.45 * Math.exp(-s * 4));
    p *= 1 + 0.12 * FX.noise1(t * 0.9, 11 + i);
    const dying = FX.smoothstep(BURNOUT[i] - 0.45, BURNOUT[i], t);
    p *= 1 - (i ? 0.25 : 0.35) * dying;
    p *= 1 - (i ? 0.3 : 0.4) * dying * FX.smoothstep(-0.15, 0.4, FX.noise1(t * 8.0, 57 + i));
    const bump = (c, w) => Math.exp(-(((t - c) / w) ** 2));
    p *= (1 - 0.35 * bump(BURNOUT[i] - 0.34, 0.055)) * (1 + 0.25 * bump(BURNOUT[i] - 0.22, 0.05));
    return p * (1 - FX.smoothstep(BURNOUT[i] - 0.17, BURNOUT[i], t));
  };
  const glowAt = (i, t) => {
    const s = t - IGNITE[i];
    if (s < 0 || t >= BURNOUT[i]) return 0;
    const pop = 1 - FX.smoothstep(0.18, 0.55, s) + 0.7 * Math.exp(-(((s - 0.06) / 0.045) ** 2));
    const spit = FX.smoothstep(0.55, 0.85, FX.noise1(t * 6.0, 71 + i)) * (0.6 + 0.4 * FX.noise1(t * 37, 73 + i));
    return FX.smoothstep(0, 0.03, s) * Math.max(pop, 0.45 * spit) * Math.min(powerAt(i, t) + 0.3, 1.2) * (1 - FX.smoothstep(BURNOUT[i] - 0.15, BURNOUT[i], t));
  };
  const washAt = (t) => FX.smoothstep(WASH_ON[0], WASH_ON[1], t) * (1 - FX.smoothstep(WASH_OFF[0], WASH_OFF[1], t));
  const roughAt = (t) => FX.smoothstep(4.6, 5.5, t) * (1 - FX.smoothstep(8.6, 9.3, t));
  const thinAt = (t) => FX.smoothstep(4.7, 5.6, t);
  const sweepAt = (t) => FX.smoothstep(SWEEP[0], SWEEP[1], t);
  const sweptAt = (t) => {
    const a = SWEEP[0] + 0.1, b = SWEEP[1] + 0.1, s = FX.sat((t - a) / (b - a));
    return v3.scale(GUST, (b - a) * (s * s * s - 0.5 * s * s * s * s) + Math.max(t - b, 0));
  };
  const windAt = (t, end = 0) => {
    const w = (2 * Math.PI) / DUR;
    const gust = 0.12 * Math.sin(3 * w * t + 1.7) + 0.07 * Math.sin(7 * w * t + 0.4);
    const lee = FX.smoothstep(8.7, 9.3, t) * (1 - FX.smoothstep(9.75, 10.0, t));
    return [-1.3 - gust - end * lee, 0, -0.16 - 0.08 * Math.sin(2 * w * t + 2.0), 1.7 + 0.25 * lee];
  };

  const HELI = [
    [0.0, 60.0, 30.0, -62.0, 157, 1],
    [1.0, 40.0, 20.0, -49.0, 157, 1],
    [2.2, 19.0, 11.6, -32.0, 158, 0],
    [3.4, 10.2, 7.0, -18.4, 156, 0],
    [4.4, 5.85, 5.05, -12.3, 160, 0],
    [5.5, 4.05, 4.35, -10.2, 170, 0],
    [6.8, 3.95, 4.27, -10.1, 176, 0],
    [7.8, 3.25, 4.35, -10.05, 188, 0],
    [8.0, 3.14, 4.35, -10.06, 196, 0],
    [8.5, 3.3, 4.95, -10.3, 198, 0],
    [9.0, 3.85, 6.6, -10.9, 200, 0],
    [9.5, 4.8, 9.8, -12.0, 202, 1],
    [9.72, 9.0, 30.0, -18.0, 260, 1],
  ];

  const heliKey = (k) => {
    const n = HELI.length, w = Math.floor(k / n), row = HELI[((k % n) + n) % n].slice();
    row[0] += w * DUR;
    row[4] += w * 360;
    return row;
  };
  const heliPath = (t) => {
    const tt = ((t % DUR) + DUR) % DUR;
    let i = 0;
    for (let k = 0; k < HELI.length; k++) if (tt >= HELI[k][0]) i = k;
    const a = heliKey(i), b = heliKey(i + 1), am = heliKey(i - 1), bp = heliKey(i + 2);
    const h = b[0] - a[0], s = (tt - a[0]) / h, s2 = s * s, s3 = s2 * s;
    const out = [0];
    for (let c = 1; c < 5; c++) {
      const sec = (b[c] - a[c]) / h;
      const m0 = a[5] ? sec : (b[c] - am[c]) / (b[0] - am[0]), m1 = b[5] ? sec : (bp[c] - a[c]) / (bp[0] - a[0]);
      out[c] = (2 * s3 - 3 * s2 + 1) * a[c] + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * b[c] + (s3 - s2) * h * m1;
    }
    return out;
  };
  const heliAt = (t) => {
    const tt = ((t % DUR) + DUR) % DUR;
    const p = heliPath(tt);
    const acc = [0, 0, 0], e = 0.15;
    for (let k = -2; k <= 2; k++) {
      const s = tt + k * 0.13, A = heliPath(s - e), B = heliPath(s), C = heliPath(s + e);
      for (let c = 0; c < 3; c++) acc[c] += (A[c + 1] - 2 * B[c + 1] + C[c + 1]) / (e * e * 5);
    }
    const w = (2 * Math.PI) / DUR, hov = FX.smoothstep(5.0, 5.8, tt) * (1 - FX.smoothstep(7.6, 8.3, tt));
    const jx = hov * (0.05 * Math.sin(7 * w * tt + 1.0) + 0.03 * Math.sin(13 * w * tt + 4.0));
    const jy = hov * (0.045 * Math.sin(9 * w * tt + 2.0) + 0.022 * Math.sin(17 * w * tt + 0.7));
    const jz = hov * (0.04 * Math.sin(8 * w * tt + 5.0) + 0.02 * Math.sin(15 * w * tt + 2.2));
    const yaw = ((p[4] + 2.0 * hov * Math.sin(6 * w * tt + 0.3)) * Math.PI) / 180;
    const aFwd = acc[0] * Math.cos(yaw) + acc[2] * Math.sin(yaw), aRt = -acc[0] * Math.sin(yaw) + acc[2] * Math.cos(yaw);
    const leave = FX.smoothstep(8.35, 8.95, tt) * (1 - 0.8 * FX.smoothstep(9.05, 9.3, tt)) * (1 - FX.smoothstep(9.75, 9.98, tt));
    const lean = FX.clamp(-0.65 * Math.atan(aFwd / 9.81), -0.26, 0.24) + 0.04 + 0.012 * hov * Math.sin(11 * w * tt) - 0.17 * leave;
    const pitch = Math.min(lean, FX.lerp(0.5, 0.17, FX.smoothstep(8.3, 8.7, tt)));
    const roll = FX.clamp(-0.55 * Math.atan(aRt / 9.81), -0.2, 0.2) - 0.02 + 0.015 * hov * Math.sin(9 * w * tt + 1.0);
    const pos = [p[1] + jx, p[2] + jy, p[3] + jz];
    const f = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)];
    const r0 = v3.norm(v3.cross(f, [0, 1, 0])), u0 = v3.cross(r0, f);
    const c = Math.cos(roll), sn = Math.sin(roll);
    const r = v3.add(v3.scale(r0, c), v3.scale(u0, sn)), u = v3.sub(v3.scale(u0, c), v3.scale(r0, sn));
    return { pos, f, u, r, scale: 0.82, pitch, roll };
  };
  const heliWorld = (h, l) => v3.add(h.pos, v3.scale(v3.add(v3.add(v3.scale(h.f, l[0]), v3.scale(h.u, l[1])), v3.scale(h.r, l[2])), h.scale));

  const OPTICS = `
uniform float uK;
uniform vec3 uPigA, uPigB;
uniform vec4 uShape;
uniform float uHazeK;
float bodyDensityW(float z, float e, float n, float ero, float soft){
  float base = max(z, min(e * uShape.x, 3.0 * z + 0.06 + 0.45 * smoothstep(0.6, 1.0, e)));
  float cov = smoothstep(0.015, uShape.z, base);
  float th = (1.0 - n) * ero;
  float c = saturate((cov - th) / max(1.0 - th, 0.04));
  return smoothstep(0.0, soft, c) * (0.08 + 0.92 * min(base, 1.45)) + uHazeK * z * smoothstep(0.0, 0.05, z);
}
uniform float uThin;
const vec4 THIN = vec4(0.36, 0.41, 0.023, 1.7);
float thinBody(float z, float e, float n){
  float th = smoothstep(0.02, 0.8, z);
  float lo = mix(THIN.x, -0.35, th);
  float keep = smoothstep(lo, lo + mix(THIN.y, 0.8 * THIN.y, th), n);
  return 0.55 * (z * (0.14 + 0.95 * keep) + THIN.z * e * (0.2 + 1.6 * n));
}
float bodyDensity(float z, float e, float n){
  return uThin < 0.999 ? mix(bodyDensityW(z, e, n, uShape.y, uShape.w), uThin > 0.0 ? thinBody(z, e, n) : 0.0, uThin) : thinBody(z, e, n);
}
vec3 pigment(float b){ b = smoothstep(0.32, 0.68, b); return mix(exp(mix(log(uPigA), log(uPigB), b)), mix(uPigA, uPigB, b), 0.85); }
vec3 extTint(vec3 alb){ return max(vec3(2.43) - 3.33 * alb, vec3(0.45)); }
float tealShare(vec4 s, vec4 env){ return saturate((s.y + 0.35 * env.g) / max(s.z + 0.35 * env.r, 1e-5)); }
`;

  const ATLAS = `
vec4 atlas3(sampler2D tex, vec3 u, ivec3 n, ivec2 tile){
  vec3 g = clamp(u * vec3(n), vec3(0.5), vec3(n) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf;
  int z0 = int(zf), z1 = min(z0 + 1, n.z - 1);
  vec2 size = vec2(n.xy * tile);
  vec2 a = vec2(ivec2(z0 % tile.x, z0 / tile.x) * n.xy) + g.xy;
  vec2 b = vec2(ivec2(z1 % tile.x, z1 / tile.x) * n.xy) + g.xy;
  return mix(textureLod(tex, a / size, 0.0), textureLod(tex, b / size, 0.0), fz);
}
float domainFade(vec3 u){
  vec3 e = min(u, 1.0 - u) * uDomSize;
  return smoothstep(0.02, 0.45, e.x) * smoothstep(0.02, 0.4, e.z) * smoothstep(0.02, 0.5, (1.0 - u.y) * uDomSize.y);
}
`;

  const WASHLIB = `
uniform vec2 uG;
float washLift(float t){ return smoothstep(5.75, 6.7, t); }
float washFront(float r, float t){ t -= (r - 10.0) / 12.0; float u = t; return smoothstep(${WASH_ON[0].toFixed(3)}, ${WASH_ON[1].toFixed(3)}, u) * (1.0 - smoothstep(${WASH_OFF[0].toFixed(3)}, ${WASH_OFF[1].toFixed(3)}, t)); }
vec3 washMean(vec3 p, float t, out float k){
  vec2 rel = p.xz - uG;
  float r = max(length(rel), 0.6);
  vec2 dir = rel / r;
  k = washFront(r, t);
  if (k < 0.002) return vec3(0.0);
  float V = 6.2 * clamp(10.0 / r, 0.7, 1.45);
  float prof = (0.55 + 0.45 * smoothstep(0.0, 0.16, p.y)) * exp(-max(p.y - 0.5, 0.0) / 0.9);
  vec3 v = vec3(dir.x - ${SWIRL.toFixed(3)} * dir.y, 0.0, dir.y + ${SWIRL.toFixed(3)} * dir.x) * V * prof;
  v.y -= (3.4 - 2.2 * washLift(t)) * smoothstep(0.45 + 0.35 * washLift(t), 1.1 + 0.45 * washLift(t), p.y);
  return v;
}
vec3 washVel(vec3 p, float t, out float k){
  vec2 rel = p.xz - uG;
  float r = max(length(rel), 0.6);
  vec2 dir = rel / r;
  k = washFront(r, t);
  if (k < 0.002) return vec3(0.0);
  vec3 D = vec3(dir.x, 0.0, dir.y), S = vec3(-dir.y, 0.0, dir.x), U = vec3(0.0, 1.0, 0.0);
  float V = 6.2 * clamp(10.0 / r, 0.7, 1.45);
  float prof = (0.55 + 0.45 * smoothstep(0.0, 0.16, p.y)) * exp(-max(p.y - 0.6, 0.0) / 1.0);
  float arc = atan(rel.y, rel.x) * 10.0;
  float s = r - 4.2 * t;
  float tongue = vnoise(vec3(arc * 0.75, s * 0.42, t * 0.7));
  float gust = 0.35 + 1.25 * smoothstep(0.22, 0.78, tongue) + 0.3 * (vnoise(vec3(p.xz * 1.3, t * 19.0)) - 0.5);
  vec3 v = (D + S * ${SWIRL.toFixed(3)}) * V * prof * gust;
  float L = 1.7;
  float sw = s + 0.8 * (vnoise(vec3(arc * 0.35, 7.0, t * 0.3)) - 0.5);
  float cell = floor(sw / L);
  for (int j = -1; j <= 1; j++){
    float c = cell + float(j);
    vec3 h = hashI3(ivec3(int(c) + 4096, 31, 7));
    float here = smoothstep(0.36, 0.66, vnoise(vec3(arc * 0.55 + h.z * 29.0, c * 3.1, 0.5)));
    if (here <= 0.0) continue;
    vec2 d = vec2(sw - (c + 0.5 + 0.4 * (h.x - 0.5)) * L, p.y - (0.3 + 0.35 * h.y));
    float R = 0.32 + 0.22 * h.z;
    float w = exp(-dot(d, d) / (R * R));
    v += (U * d.x * 0.85 - D * d.y) * (V * (0.6 + 0.6 * h.y) / R * 0.6) * w * here;
  }
  vec3 q = vec3(arc, p.y, s);
  vec3 a = curlT(q * 0.45 + vec3(0.17, t * 0.23, 0.0));
  vec3 b = curlT(q * 1.35 + vec3(0.61, 0.0, t * 0.37));
  vec3 tb = a * 4.6 + b * 4.2;
  v += (S * tb.x * 1.45 + U * tb.y * (0.45 + 0.55 * washLift(t)) * smoothstep(0.02, 0.45, p.y) + D * tb.z) * (0.3 + 0.7 * prof);
  v.y -= (3.4 - 2.2 * washLift(t)) * smoothstep(0.45 + 0.35 * washLift(t), 1.1 + 0.45 * washLift(t), p.y);
  return v;
}
`;

  const SOURCE = `
uniform vec4 uNoz[3];
uniform vec4 uJet[3];
uniform vec4 uPigIdx;
uniform vec4 uWindG;
uniform float uFade;
uniform float uBoost;
uniform vec4 uGlow;
uniform float uCheap;
uniform vec4 uGust;
${WASHLIB}
const vec3 BF = vec3(${BF.map((v) => v.toFixed(4)).join(', ')}), BX = vec3(-BF.z, 0.0, BF.x);
vec3 blast(vec3 p, float t, float own, out float k){
  vec2 rel = p.xz - uG;
  float r = max(length(rel), 0.6);
  vec2 d2 = rel / r, f2 = normalize(d2 + ${SWIRL.toFixed(3)} * vec2(-d2.y, d2.x));
  k = washFront(r, t);
  if (k < 0.002) return vec3(0.0);
  vec3 F = vec3(f2.x, 0.0, f2.y);
  float U = ${BLAST.toFixed(2)} * clamp(10.0 / r, 0.7, 1.45);
  float prof = (0.6 + 0.4 * smoothstep(0.0, 0.15, p.y)) * (0.35 + 0.65 * exp(-max(p.y - 0.7, 0.0) / 0.9));
  vec3 q = p - BF * (${(BLAST * 0.78).toFixed(3)} * t);
  float across = dot(p, BX);
  float gust = 0.74 + 0.58 * smoothstep(0.25, 0.75, vnoise(vec3(dot(q, BF) * 0.7, t * 0.5, across * 0.9)));
  vec3 v = F * (U * prof * gust);
  float g1 = smoothstep(0.3, 1.5, own), g2 = smoothstep(0.1, 0.6, own), g3 = smoothstep(0.03, 0.22, own);
  vec3 a = curlT(q * 0.3 + vec3(0.17, t * 0.05, 0.0)), b = curlT(q * 0.78 + vec3(0.61, 0.0, t * 0.12)), c = curlT(q * 1.9 + vec3(0.3, t * 0.35, 0.6));
  a.y *= 0.75 * smoothstep(0.0, 0.4, p.y); b.y *= smoothstep(0.0, 0.16, p.y) * (0.55 + 0.45 * g1); c.y *= smoothstep(0.0, 0.07, p.y);
  v += (a * (2.7 * g1) + b * (2.9 * g2) + c * (3.0 * g3)) * (0.4 + 0.6 * prof);
  float sv = dot(p, BF) - ${(BLAST * 0.72).toFixed(3)} * t + 0.5 * (vnoise(vec3(across * 1.1, 3.0, t * 0.4)) - 0.5);
  const float L = 1.05;
  float cell = floor(sv / L);
  for (int j = -1; j <= 1; j++){
    float cj = cell + float(j);
    vec3 h = hashI3(ivec3(int(cj) + 8192, 47, 5));
    vec2 dv = vec2(sv - (cj + 0.5 + 0.5 * (h.x - 0.5)) * L, p.y - (0.3 + 0.3 * h.y));
    float R = 0.24 + 0.16 * h.z, w = exp(-dot(dv, dv) / (R * R));
    if (w < 0.01) continue;
    float lat = smoothstep(0.34, 0.62, vnoise(vec3(across * 1.3 + h.x * 17.0, cj * 1.7, 0.5)));
    v += (vec3(0.0, 1.0, 0.0) * dv.x - F * dv.y) * (5.5 * (0.75 + 0.5 * h.x) * w * lat * smoothstep(0.35, 1.3, own));
  }
  v.y -= 1.7 * smoothstep(0.5, 1.3, p.y);
  v.y /= 1.0 + 0.3 * max(v.y, 0.0);
  return v;
}
vec3 rollers(vec3 p, float t, float dNoz){
  float away = smoothstep(0.3, 1.0, dNoz);
  if (away <= 0.0 || p.y > 2.2) return vec3(0.0);
  const float L = 0.72;
  float s = p.x + 1.25 * t + 0.35 * (vnoise(vec3(p.z * 1.3, 0.0, t * 0.4)) - 0.5);
  float cell = floor(s / L);
  vec3 v = vec3(0.0);
  for (int j = -1; j <= 1; j++){
    float c = cell + float(j);
    vec3 h = hashI3(ivec3(int(c) + 8192, 11, 3)), k = hashI3(ivec3(int(c) + 8192, 29, 5));
    float yc = 0.34 + 0.55 * h.y + 0.12 * sin(t * (1.3 + 1.7 * k.x) + h.z * 6.3);
    vec2 d = vec2(s - (c + 0.5 + 0.6 * (h.x - 0.5)) * L, p.y - yc);
    float R = 0.24 + 0.2 * h.z;
    float w = exp(-dot(d, d) / (R * R));
    if (w < 0.01) continue;
    float om = (1.5 + 2.4 * k.y) * (k.z < 0.18 ? -0.6 : 1.0);
    vec3 ax = normalize(vec3(0.5 * (k.x - 0.5), 0.45 * (k.y - 0.5), 1.0));
    v += cross(ax, vec3(d, 0.0)) * om * w;
  }
  v.y *= smoothstep(0.02, 0.35, p.y);
  return v * away;
}
vec3 calmAir(vec3 p, float t){
  float bl = 0.46 + 0.5 * smoothstep(0.0, 0.9, p.y) + 0.14 * p.y;
  vec3 q = p - uWindG.xyz * t;
  vec3 e = curlT(q * 0.34 + vec3(0.11, t * 0.02, 0.3)) * 0.85 + curlT(q * 1.1 + vec3(0.5, t * 0.16, 0.0)) * 0.95
    + curlT(q * 2.7 + vec3(0.2, t * 0.55, 0.7)) * 0.42;
  e.y *= smoothstep(0.02, 0.4, p.y);
  return uWindG.xyz * bl + e;
}
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  float d0 = distance(p, uNoz[0].xyz), d1 = distance(p, uNoz[1].xyz), dNoz = min(d0, d1);
  float own = s.z > 0.002 ? mix(d0, d1, saturate(s.y / s.z)) : dNoz;
  bool busy = uCheap < 0.5 || s.z > 0.0015 || dNoz < 1.0;
  vec3 air;
  float wk;
  vec3 wv;
  if (busy){
    air = calmAir(p, t) + rollers(p, t, dNoz);
    float away = smoothstep(0.6, 2.6, dNoz);
    air += curlT((p - uWindG.xyz * t) * 0.24 + vec3(0.0, -t * 0.03, 0.4)) * vec3(0.55, 0.8, 0.6) * away * smoothstep(0.02, 0.5, p.y);
    float first = 1.0 - smoothstep(0.9, 1.7, t);
    if (first > 0.0) air += (curlT((p - uWindG.xyz * t) * 3.0 + vec3(0.83, t * 1.1, 0.19)) * 2.3
      + curlT((p - uWindG.xyz * t) * 1.3 + vec3(0.21, t * 0.7, 0.67)) * vec3(1.3, 0.8, 1.3)) * first * smoothstep(0.18, 0.6, dNoz);
    wv = blast(p, t, own, wk);
  } else {
    air = uWindG.xyz * (0.52 + 0.48 * smoothstep(0.0, 0.8, p.y) + 0.1 * p.y);
    wv = washMean(p, t, wk);
  }
  air = mix(air, wv, wk);
  if (uGust.w > 0.0) air += uGust.xyz * uGust.w * (0.75 + 0.45 * smoothstep(0.05, 0.8, p.y)) * (1.0 + 0.5 * smoothstep(-0.8, 1.2, p.x));
  addVel += (air - vel) * min(1.0, mix(uWindG.w, mix(9.0, 13.0, wk), max(wk, uGust.w)) * dt);
  s.x /= 1.0 + 4.0 * wk * dt;
  if (s.z > 1e-6){
  vec3 uu = (p - uDomMin) / uDomSize;
  vec3 eg = min(uu, 1.0 - uu) * uDomSize;
  float face = min(min(eg.x, eg.z), (1.0 - uu.y) * uDomSize.y);
  float nf = 1.0 - smoothstep(0.05, 0.75, face + 0.45 * (vnoise(p * 2.6 + vec3(t * 1.7, 0.0, 0.0)) - 0.5));
  float wisp = 1.0 - smoothstep(0.08, 0.6, s.z);
  float nearCan = 1.0 - smoothstep(0.8, 1.6, dNoz);
  float calm = 1.0 - uGust.w;
  float rate = 0.4 * smoothstep(0.35, 1.3, dNoz) * (1.0 - wk) * calm + nf * (1.5 + 6.0 * wisp) + uFade * (1.0 + 2.5 * wisp)
    + wk * (1.2 * smoothstep(1.3, 2.0, p.y) + 1.6 * smoothstep(1.5, 2.4, p.z + 0.8 * (vnoise(vec3(p.x * 1.4 + 3.0 * t, 5.0, t * 1.3)) - 0.5)))
    + (1.0 - wk) * 1.4 * wisp * smoothstep(1.5, 2.9, dNoz) * calm
    + 6.0 * smoothstep(1.9, 2.4, p.x)
    + (1.0 - wk) * mix(4.5, 6.0, nearCan) * wisp * (1.0 - smoothstep(mix(0.14, 0.2, nearCan), mix(0.55, 0.82, nearCan), p.y)) * smoothstep(0.2, 0.6, dNoz) * mix(calm, 1.0, nearCan)
    + 26.0 * wk * (1.0 - wk) * calm * (0.35 + 0.65 * wisp) * (1.0 - smoothstep(0.25, 0.6, p.y)) * smoothstep(0.2, 0.55, dNoz);
  float mixing = max(wk, 0.5 * uGust.w);
  if (mixing > 0.0){
    float grow = 0.17, open = 2.0 * grow * min(length(vel), 7.0) / (0.07 + grow * own) * smoothstep(0.05, 0.2, own) * smoothstep(0.0, 0.02, s.z) * mixing;
    expand += open;
    rate += open;
  }
  float thin = exp(-rate * dt);
  s.z *= thin;
  s.y *= thin;
  if (wk > 0.0 && s.y > 0.0){
    vec3 by = p - uNoz[0].xyz;
    float over = smoothstep(0.42, 0.1, dot(by, BX)) * smoothstep(-0.3, 0.1, dot(by, BF));
    float gone = s.y * (1.0 - exp(-wk * calm * (3.0 * smoothstep(0.8, 2.0, d1) + 14.0 * over) * dt));
    s.y -= gone;
    s.z -= gone;
  }
  }
  for (int i = 0; i < 2; i++){
    float power = uNoz[i].w * (1.0 + uBoost);
    if (power <= 0.0) continue;
    float fi = float(i);
    vec3 d = uJet[i].xyz;
    float U = uJet[i].w;
    vec3 ap = p - uNoz[i].xyz;
    float h = dot(ap, d);
    if (h < -0.08 || h > 0.9) continue;
    float r = length(ap - d * h);
    float R = 0.04 + 0.17 * max(h, 0.0) + 0.0405 * wk;
    if (r > R * 1.8) continue;
    float head = vnoise(vec3((t - h / (0.3 * U)) * 4.0, fi * 13.0, 0.5));
    float sput = vnoise(vec3(t * 9.0, fi * 17.0, 0.3));
    float surge = vnoise(vec3(t * 2.3, fi * 5.0, 4.0));
    float cough = vnoise(vec3((t - h / (0.3 * U)) * 1.7, fi * 13.0 + 3.0, 0.5));
    float puff = (0.62 + 0.3 * sput + 1.0 * smoothstep(0.42, 0.8, cough)) * (0.8 + 0.4 * surge);
    float gasp = vnoise(vec3((t - h / (0.3 * U)) * 5.5, fi * 13.0 + 7.0, 0.5));
    puff = mix(puff, (0.72 + 0.75 * smoothstep(0.4, 0.68, 0.62 * gasp + 0.38 * cough)) * (0.85 + 0.3 * surge), 0.9 * wk);
    float core = (1.0 - smoothstep(0.6 * R, 1.3 * R, r)) * smoothstep(-0.07, -0.02, h) * (1.0 - smoothstep(0.09, 0.2, h));
    if (core > 0.001){
      float z0 = s.z;
      s.z = mix(s.z, max(s.z, 6.0 * power * puff), core);
      s.y = min(s.y + (s.z - z0) * uPigIdx[i], s.z);
      s.x = max(s.x, core);
      expand += 1.5 * core * power;
    }
    float jlen = mix(0.72, 0.38, wk);
    float jm = (1.0 - smoothstep(0.75 * R, 1.7 * R, r)) * smoothstep(-0.06, -0.01, h) * (1.0 - smoothstep(0.55 * jlen, jlen, h));
    float u = U * min(1.0, 0.13 / max(h, 0.04)) * (1.0 - 0.6 * wk * smoothstep(0.03, 0.18, h));
    vec3 turb = curlT(p * 1.9 + vec3(fi * 0.37, -t * 2.3, t * 0.7));
    vec3 tgt = d * u * (0.8 + 0.4 * head) + turb * u * 0.95 * smoothstep(0.04, 0.25, h) + air * mix(smoothstep(0.05, 0.6, h), 1.1 * smoothstep(0.02, 0.16, h), wk);
    addVel += (tgt - vel) * jm * min(1.0, 24.0 * dt) * min(power, 1.2);
    s.w = max(s.w, uGlow[i] * (1.0 - smoothstep(0.012, 0.035, r)) * smoothstep(-0.04, -0.01, h) * (1.0 - smoothstep(0.015, 0.07, h)));
  }
  s.y = min(s.y, s.z);
}
`;

  const ENVDENS = `
#include <common>
#include <grid>
#include <domain>
${ATLAS}
uniform sampler2D uScal;
uniform ivec3 uNf; uniform ivec2 uTilef;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  float z = 0.0, y = 0.0;
  for (int k = 0; k < 8; k++){
    vec3 u = (vec3(c) + 0.25 + 0.5 * vec3(k & 1, (k >> 1) & 1, k >> 2)) / vec3(uN);
    vec4 s = atlas3(uScal, u, uNf, uTilef);
    float zz = min(s.z, 1.2);
    z += zz;
    y += s.y * zz / max(s.z, 1e-5);
  }
  o = vec4(z * 0.125, y * 0.125, 0.0, 1.0);
}`;

  const OCCX = `
#include <common>
#include <grid>
uniform sampler2D uEnv, uOccS;
uniform ivec3 uNq; uniform ivec2 uTileq;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  float e = 0.0;
  const int off[4] = int[4](-2, 0, 1, 3);
  for (int k = 0; k < 64; k++){
    ivec3 q = c * 2 + ivec3(off[k & 3], off[(k >> 2) & 3], off[k >> 4]);
    if (any(lessThan(q, ivec3(0))) || any(greaterThanEqual(q, uNq))) continue;
    e = max(e, texelFetch(uEnv, ivec2(q.z % uTileq.x, q.z / uTileq.x) * uNq.xy + q.xy, 0).r);
  }
  float d = 0.0, fl = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    ivec3 q = c + ivec3(x, y, z);
    if (any(lessThan(q, ivec3(0))) || any(greaterThanEqual(q, uN))) continue;
    vec4 f = cellFetch(uOccS, q);
    d = max(d, f.z);
    fl = max(fl, f.w);
  }
  o = vec4(d, e, fl, 0.0);
}`;

  const LIGHTVOL = `
#include <common>
#include <grid>
#include <domain>
${OPTICS}
${ATLAS}
uniform sampler2D uScal, uEnv;
uniform ivec3 uNf; uniform ivec2 uTilef;
uniform ivec3 uNq; uniform ivec2 uTileq;
uniform vec3 uSunDir;
out vec4 o;
float densAt(vec3 w, out float teal){
  teal = 0.0;
  vec3 u = (w - uDomMin) / uDomSize;
  if (any(lessThan(u, vec3(0.0))) || any(greaterThan(u, vec3(1.0)))) return 0.0;
  float fade = domainFade(u);
  vec4 s = atlas3(uScal, u, uNf, uTilef);
  vec4 ev = atlas3(uEnv, u, uNq, uTileq);
  teal = tealShare(s, ev);
  return bodyDensity(s.z * fade, ev.r * fade, 0.5);
}
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 p = unitToWorld((vec3(c) + 0.5) / vec3(uN));
  float ds = uDomSize.x / float(uNf.x) * 1.5;
  float jit = (float((c.x & 1) * 4 + (c.y & 1) * 2 + (c.z & 1)) + 0.5) / 8.0;
  vec3 od = vec3(0.0);
  float t = ds * (jit - 0.5), teal;
  for (int i = 0; i < 34; i++){
    float len = ds * (1.0 + 0.11 * float(i));
    float d = densAt(p + uSunDir * (t + 0.5 * len), teal);
    if (d > 0.0) od += uK * d * extTint(pigment(teal)) * len;
    t += len;
    if (min(od.x, min(od.y, od.z)) > 14.0) break;
  }
  float up = 0.0;
  t = ds * (fract(jit + 0.5) - 0.5);
  for (int i = 0; i < 14; i++){
    float len = ds * (1.2 + 0.3 * float(i));
    up += uK * densAt(p + vec3(0.0, t + 0.5 * len, 0.0), teal) * len;
    t += len;
  }
  o = vec4(od, up);
}`;

  const LIGHTBLUR = `
#include <grid>
uniform sampler2D uSrc;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec4 s = vec4(0.0);
  for (int k = 0; k < 8; k++) s += gridSample(uSrc, vec3(c) + vec3(k & 1, (k >> 1) & 1, k >> 2));
  o = s * 0.125;
}`;

  const RADIANCE = `
#include <common>
#include <color>
#include <grid>
#include <domain>
${OPTICS}
${ATLAS}
uniform sampler2D uScal, uEnv, uLightRGB;
uniform ivec3 uNf; uniform ivec2 uTilef;
uniform ivec3 uNL; uniform ivec2 uTileL;
uniform vec3 uSunSmoke, uSkyAmb;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 uc = (vec3(c) + 0.5) / vec3(uN);
  vec4 ev = atlas3(uEnv, uc, uN, uTile);
  vec3 sum = vec3(0.0); float dens = 0.0, flame = 0.0;
  for (int k = 0; k < 8; k++){
    vec3 u = (vec3(c) + 0.25 + 0.5 * vec3(k & 1, (k >> 1) & 1, k >> 2)) / vec3(uN);
    vec4 s = atlas3(uScal, u, uNf, uTilef);
    float fade = domainFade(u);
    float d = bodyDensity(s.z * fade, ev.r * fade, 0.5);
    sum += pigment(tealShare(s, ev)) * d; dens += d; flame += s.w;
  }
  vec3 alb = dens > 1e-4 ? sum / dens : vec3(0.0);
  dens /= 8.0; flame /= 8.0;
  vec3 od = atlas3(uLightRGB, uc, uNL, uTileL).rgb;
  float h = uDomSize.x / float(uN.x);
  float cover = 1.0 - exp(-uK * dens * h);
  vec3 lit = uSunSmoke * (0.55 * exp(-od * 0.45) + 0.22 * exp(-od * 0.06)) + uSkyAmb;
  o = vec4(alb * lit * cover + vec3(1.0, 0.42, 0.1) * flame * 9.0, 1.0);
}`;

  const MARCH = `
#include <common>
#include <color>
#include <noisetex>
#include <scenedepth>
#include <sdf>
#include <domain>
${OPTICS}
${ATLAS}
uniform ivec3 uN;      uniform ivec2 uTile;
uniform ivec3 uNL;     uniform ivec2 uTileL;
uniform ivec3 uNQ;     uniform ivec2 uTileQ;
uniform ivec3 uNOcc;   uniform ivec2 uTileOcc;
uniform sampler2D uScal, uRest0, uRest1, uOcc, uLightRGB, uRadS, uEnv, uVel;
uniform float uLag;
uniform vec2 uRestW;
uniform float uVoxel, uStepVox, uFrame, uLite, uTime;
uniform float uRough;
uniform float uKL;
uniform vec3 uSwept;
uniform vec3 uDrift, uDrift0, uDrift1;
uniform vec2 uWashFlow;
uniform vec4 uTorn;
uniform vec3 uSunDir, uSunSmoke, uSkyAmb, uGroundAmb, uFill, uFillDir;
uniform vec4 uGlow;
uniform vec4 uNoz[3], uJet[3];
uniform vec4 uIgn;
uniform vec3 uCanAx[3];
uniform float uPx;
uniform vec3 uBend[3];
uniform vec3 uSpotPos, uSpotDir, uSpotCol, uHeadPos, uHeadDir, uHeadCol;
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oTr;
float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * mu, 1e-3), 1.5); }
float hashPx(vec2 p){ vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
const float F1 = 0.55, F2 = 1.25;
float grainAt(vec3 r0, vec3 r1, vec3 w1, vec2 rw, float apart){
  return 0.45 + (textureLod(uNoise, r0 * 1.75 + 0.19 + w1 * 0.1, 0.0).g - 0.45) * rw.x + (textureLod(uNoise, r1 * 1.75 + 0.19 + 0.42 * apart + w1 * 0.1, 0.0).g - 0.45) * rw.y;
}
float shadowDens(vec3 u, vec3 q0, vec3 q1, vec2 rw, out float g){
  vec4 s = atlas3(uScal, u, uN, uTile);
  float e = atlas3(uEnv, u, uNQ, uTileQ).r;
  g = 0.44 + (textureLod(uNoise, q0, 0.0).g - 0.44) * rw.x + (textureLod(uNoise, q1, 0.0).g - 0.44) * rw.y;
  return bodyDensity(s.z, e, linstep(0.24, 0.62, g));
}
float shadowDensFar(vec3 u){
  return bodyDensity(atlas3(uScal, u, uN, uTile).z, atlas3(uEnv, u, uNQ, uTileQ).r, 0.5);
}
vec3 jetCoord(int i, vec3 rv, float h){
  return rv + uJet[i].xyz * ((h - uTime * 1.7) * 0.6) + float(i) * vec3(0.41, 0.17, 0.73);
}
float jetFlow(vec3 p, out float w, out float mouth){
  w = 0.0; mouth = 0.0; float jn = 0.5;
  for (int i = 0; i < 2; i++){
    if (uNoz[i].w <= 0.0) continue;
    vec3 ap = p - uNoz[i].xyz, d = uJet[i].xyz;
    float h = dot(ap, d);
    if (h < -0.34 || h > 0.75) continue;
    vec3 rv = ap - d * h - uBend[i] * h * h;
    float r = length(rv), R = 0.045 + 0.24 * max(h, 0.0);
    float under = (1.0 - smoothstep(-0.03, 0.03, h)) * (1.0 - smoothstep(0.24, 0.42, r)) * smoothstep(-0.34, -0.24, h);
    float Rm = mix(R, 0.04 + 0.2 * max(h, 0.0), uRough);
    mouth = max(mouth, max(under, smoothstep(Rm, 2.1 * Rm, r) * (1.0 - smoothstep(mix(0.08, 0.2, uRough), mix(0.24, 0.52, uRough), h)) * (1.0 - smoothstep(0.34, 0.56, r)) * step(-0.03, h)));
    if (r > 3.0 * R || h < -0.06) continue;
    float k = smoothstep(2.4 * R, 1.1 * R, r) * (1.0 - smoothstep(0.3, 0.72, h)) * smoothstep(-0.05, 0.0, h);
    if (k > w){
      w = k;
      vec3 q = jetCoord(i, rv, h);
      jn = textureLod(uNoise, q * 2.3, 0.0).g * 0.62 + mix(0.46, textureLod(uNoise, q * 3.7 + 0.29, 0.0).a, smoothstep(0.04, 0.22, h)) * 0.5 - 0.03;
    }
  }
  return jn;
}
float jetCore(vec3 p, out float teal, out vec2 streak){
  float best = 0.0; teal = 0.0; streak = vec2(0.5, 0.0);
  for (int i = 0; i < 2; i++){
    float power = uNoz[i].w;
    if (power <= 0.0) continue;
    vec3 ap = p - uNoz[i].xyz, d = uJet[i].xyz;
    float h = dot(ap, d);
    if (h < -0.012 || h > 0.62) continue;
    vec3 rv = ap - d * h - uBend[i] * h * h;
    float r = length(rv), R = 0.028 + 0.165 * max(h, 0.0);
    if (r > R * 2.1) continue;
    vec3 q = jetCoord(i, rv, h);
    float lm = textureLod(uNoise, q * 3.1, 0.0).a;
    float lm2 = textureLod(uNoise, q * 1.9 + 0.61, 0.0).g;
    float edge = r / R + (0.44 - lm) * 2.4 * smoothstep(0.006, 0.09, h) + (0.42 - lm2) * 1.5 * smoothstep(0.07, 0.3, h);
    float span = 0.3 + 0.7 * smoothstep(0.15, 0.8, power);
    float j = smoothstep(mix(1.03, 1.3, smoothstep(0.02, 0.13, h)), mix(0.91, 0.62, smoothstep(0.02, 0.13, h)), edge) * (1.0 - smoothstep(0.24 * span, 0.62 * span, h)) * smoothstep(-0.012, 0.012, h) * min(power, 1.2)
      * mix(3.0, 1.05, smoothstep(0.02, 0.26, h));
    if (uRough > 0.0){
      float rip = textureLod(uNoise, q * 3.4 + 0.19, 0.0).b;
      j *= mix(1.0, 1.6 * smoothstep(0.4, 0.62, rip), uRough * smoothstep(0.015, 0.09, h)) * (1.0 - 0.9 * uRough * smoothstep(0.1, 0.4, h));
    }
    float beat = textureLod(uNoise, vec3((uTime - h / 1.7) * 2.6, 0.31 + 0.37 * float(i), 0.63), 0.0).b;
    j *= mix(1.0, 0.45 + 1.1 * smoothstep(0.34, 0.66, beat), smoothstep(0.015, 0.09, h) * (1.0 - 0.6 * uRough));
    float reach = 0.75 * max(uJet[i].w, 1.0) * max(uTime - uIgn[i], 0.0);
    j *= 1.0 - smoothstep(0.55 * reach, reach + 0.01, h);
    if (j > best){
      best = j; teal = float(i);
      float a = dot(q, d);
      float st = textureLod(uNoise, (q - d * a) * 6.8 + d * a * 2.4 + 0.57, 0.0).b;
      float w = 1.0 - smoothstep(0.14, 0.34, h);
      streak = vec2(st, w * smoothstep(0.0, 0.5, j));
      best *= 1.0 + 1.35 * w * smoothstep(0.01, 0.05, h) * (smoothstep(0.34, 0.66, st) - 0.5);
    }
  }
  return best;
}
float spotAt(vec3 p, vec3 sp, vec3 sd, float cosO, float cosI){
  vec3 d = p - sp; float l = length(d);
  return smoothstep(cosO, cosI, dot(d / l, sd)) / (1.0 + l * l * 0.012);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  oCol = vec4(0.0, 0.0, 0.0, 1e3);
  oTr = vec4(1.0);
  vec2 hit = boxHit(ro, rd, uDomMin, uDomMin + uDomSize);
  float tn = max(hit.x, 0.0), tf = min(hit.y, sceneDistance(uv));
  if (tf <= tn) return;

  float ds = uStepVox * uVoxel;
  float jit = uLite > 0.5 ? fract(ign(gl_FragCoord.xy + 5.588238 * uFrame) + 0.6180340 * uFrame)
    : fract(hashPx(gl_FragCoord.xy) + 0.6180340 * uFrame);
  float t = tn + ds * jit;
  float mu = dot(rd, uSunDir);
  float ph0 = 0.65 * mix(hg(min(mu, 0.9), 0.5), hg(mu, -0.15), 0.35);
  float ph1 = mix(hg(mu, 0.28), 1.0, 0.5);
  vec3 cellSize = uDomSize / vec3(uNOcc);
  vec3 invRd = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-5);
  vec2 rw = mix(uRestW / max(length(uRestW), 1e-4), uRestW, uRough);
  float ride = mix(0.25, 0.6, uRough), apart = 1.0 - uRough;
  vec3 col = vec3(0.0), T = vec3(1.0);
  float wsum = 0.0, dsum = 0.0;
  vec3 hsum = vec3(0.0);
  float upsum = 0.0;
  bool lite = uLite > 0.5;
  float odN = 0.0, odF = 0.0;
  int dense = 0;
  float gSun = 0.44;
  vec3 v0 = uNoz[0].xyz + uJet[0].xyz * 0.3, v1 = uNoz[1].xyz + uJet[1].xyz * 0.3;

  bool clear = true;
  int fineN = 0;
  vec3 n0 = uNoz[0].xyz + uSwept, n1 = uNoz[1].xyz + uSwept;
  for (int i = 0; i < 640; i++){
    if (t >= tf) break;
    vec3 p = ro + rd * t;
    vec3 u = (p - uDomMin) / uDomSize;
    ivec3 oc = clamp(ivec3(u * vec3(uNOcc)), ivec3(0), uNOcc - 1);
    vec4 occ = texelFetch(uOcc, ivec2(oc.z % uTileOcc.x, oc.z / uTileOcc.x) * uNOcc.xy + oc.xy, 0);
    if (occ.x < 0.006 && occ.y < 0.045 && occ.z < 0.02 && min(distance(p, v0), distance(p, v1)) > 0.55){
      vec3 cellMin = uDomMin + vec3(oc) * cellSize;
      vec3 far = (cellMin + step(vec3(0.0), rd) * cellSize - ro) * invRd;
      float exit = min(far.x, min(far.y, far.z));
      t = max(t + ds, exit + ds * jit);
      clear = true; fineN = 0;
      continue;
    }
    float sl = ds * mix(0.45, 1.0, smoothstep(0.25, 0.55, min(distance(p, v0), distance(p, v1))));
    if (fineN > 0) sl *= 0.25;
    if (atlas3(uEnv, u, uNQ, uTileQ).r < 0.0015 && min(distance(p, v0), distance(p, v1)) > 0.95){ t += sl; if (fineN > 0) fineN--; else clear = true; continue; }
    if (uLag > 0.0){
      vec3 g = u * vec3(uN);
      vec3 v = vec3(atlas3(uVel, (g + vec3(0.5, 0.0, 0.0)) / vec3(uN), uN, uTile).x,
                    atlas3(uVel, (g + vec3(0.0, 0.5, 0.0)) / vec3(uN), uN, uTile).y,
                    atlas3(uVel, (g + vec3(0.0, 0.0, 0.5)) / vec3(uN), uN, uTile).z);
      u -= clamp(v, -12.0, 12.0) * uLag * 0.76 / uDomSize;
    }
    vec3 r0 = mix(p - uDrift, atlas3(uRest0, u, uN, uTile).xyz - uDrift0, ride);
    vec3 r1 = mix(p - uDrift, atlas3(uRest1, u, uN, uTile).xyz - uDrift1, ride) + apart * vec3(0.28, 0.08, 0.4);
    float dv = min(distance(p, n0), distance(p, n1));
    float age = smoothstep(0.15, 1.7, dv);
    vec3 w1 = (textureLod(uCurl, r0 * 1.1, 0.0).xyz - 0.5) * rw.x + (textureLod(uCurl, r1 * 1.1 + 0.37 * apart, 0.0).xyz - 0.5) * rw.y;
    vec3 w2 = vec3(0.0);
    if (!lite) w2 = (textureLod(uCurl, r0 * 2.4 + 0.13, 0.0).xyz - 0.5) * rw.x + (textureLod(uCurl, r1 * 2.4 + 0.13 + 0.58 * apart, 0.0).xyz - 0.5) * rw.y;
    float ruffle = max(age, 0.8 * uRough);
    vec3 uw = u + (w1 * (0.02 + 0.1 * ruffle) + w2 * (0.005 + 0.03 * ruffle)) / uDomSize;
    if (!lite) uw += (textureLod(uCurl, r0 * 5.3 + 0.47, 0.0).xyz - 0.5) * (0.008 + 0.018 * ruffle) / uDomSize;
    float first = (1.0 - smoothstep(0.95, 1.6, uTime)) * smoothstep(0.18, 0.6, dv);
    if (first > 0.0){
      vec3 wf = (textureLod(uCurl, r0 * 0.95 + 0.43, 0.0).xyz - 0.5) * rw.x + (textureLod(uCurl, r1 * 0.95 + 0.91, 0.0).xyz - 0.5) * rw.y;
      uw += wf * 0.26 * first / uDomSize;
      if (!lite) uw += (textureLod(uCurl, r0 * 2.3 + 0.77, 0.0).xyz - 0.5) * 0.12 * first / uDomSize;
    }
    float young = 1.0 - smoothstep(0.1, 0.55, age), lumps = 0.5;
    if (young > 0.001)
      lumps = 0.5 + (textureLod(uNoise, r0 * 3.3 + 0.43, 0.0).g - 0.44) * rw.x + (textureLod(uNoise, r1 * 3.3 + 0.43 + 0.44 * apart, 0.0).g - 0.44) * rw.y;
    float fade = domainFade(u + w1 * 0.8 / uDomSize);
    vec4 s = atlas3(uScal, uw, uN, uTile);
    float z = s.z * fade;
    vec4 ev = atlas3(uEnv, uw, uNQ, uTileQ);
    float e = ev.r * fade * mix(0.45, 1.05, age);
    float env2 = ev.g;
    float jt; vec2 jst; float jz = jetCore(p, jt, jst);
    if (max(z, e * uShape.x) < 0.006 && s.w < 0.02 && jz < 0.004){ t += sl; if (fineN > 0) fineN--; else clear = true; continue; }
    float teal = tealShare(s, ev);

    const vec2 NM = vec2(0.44, 0.5);
    vec3 m0 = textureLod(uNoise, r0 * F2 + 0.31, 0.0).gba, m1 = textureLod(uNoise, r1 * F2 + 0.31 + 0.46 * apart, 0.0).gba;
    vec3 mid = vec3(NM, 0.5) + (m0 - vec3(NM, 0.5)) * rw.x + (m1 - vec3(NM, 0.5)) * rw.y;
    vec2 big = mid.xy;
    if (age > 0.01){
      vec2 g0 = textureLod(uNoise, r0 * F1, 0.0).gb, g1 = textureLod(uNoise, r1 * F1 + 0.5 * apart, 0.0).gb;
      big = NM + (g0 - NM) * rw.x + (g1 - NM) * rw.y;
    }
    float fine = mid.z;
    float heap = age;
    if (!lite && age > 0.01){
      float pick = 0.44 + (textureLod(uNoise, r0 * 0.23 + 0.11, 0.0).g - 0.44) * rw.x + (textureLod(uNoise, r1 * 0.23 + 0.11 + 0.56 * apart, 0.0).g - 0.44) * rw.y;
      heap = saturate(age * (0.62 + 0.8 * smoothstep(0.34, 0.56, pick)));
    }
    float billow = linstep(0.29, 0.6, mix(mid.x * 0.66 + fine * 0.34, big.x * 0.6 + mid.x * 0.28 + fine * 0.12, max(heap * 0.8, 0.4 * age)));
    float jw, mouth, jn = jetFlow(p, jw, mouth);
    if (jw > 0.0){
      billow = mix(billow, linstep(0.3, 0.62, jn), jw);
      mid.x = mix(mid.x, jn, 0.85 * jw);
      lumps = mix(lumps, jn, jw);
    }
    float ridge = saturate(1.0 - abs(mix(mid.y, big.y, 0.4) - 0.5) * 5.5);
    float thinness = 1.0 - smoothstep(0.25, 1.2, z);
    float n = mix(billow, max(billow * 0.7, ridge), 0.1 * age * thinness);
    float dens = 0.0;
    float fdet = 1.0 - smoothstep(0.006, 0.016, uPx * t), grain = uRough > 0.0 && fdet > 0.0 ? grainAt(r0, r1, w1, rw, apart) : 0.45;
    if (uRough < 0.999){
      n = mix(n, 0.56, apart * smoothstep(0.75, 0.95, teal) * (1.0 - smoothstep(0.035, 0.16, max(z, e * uShape.x))));
      dens = bodyDensityW(z, e, n, mix(0.52, 0.82, max(age, thinness * 0.6)) * (1.0 + 0.08 * first + 0.14 * smoothstep(1.3, 2.8, dv)), mix(0.075, 0.25, age) * 0.7);
      dens += 0.1 * age * z * smoothstep(0.0, 0.06, z);
      float dilute = 1.0 - 0.35 * smoothstep(0.55, 2.4, dv);
      dens *= dilute;
      float gapW = smoothstep(0.08, 0.22, ev.r) * (1.0 - smoothstep(0.08, 0.3, dens)) * smoothstep(0.4, 0.85, dv) * smoothstep(0.18, 0.5, p.y);
      if (gapW > 0.001){
        vec3 sx = normalize(cross(rd, vec3(0.0, 1.0, 0.0))) * 0.22, sy = cross(normalize(sx), rd) * 0.22;
        vec4 nb = vec4(atlas3(uScal, (p + sx - uDomMin) / uDomSize, uN, uTile).z, atlas3(uScal, (p - sx - uDomMin) / uDomSize, uN, uTile).z,
                       atlas3(uScal, (p + sy - uDomMin) / uDomSize, uN, uTile).z, atlas3(uScal, (p - sy - uDomMin) / uDomSize, uN, uTile).z);
        vec2 lo = min(nb.xz, nb.yw), hi = max(nb.xz, nb.yw);
        float m = min(max(lo.x, lo.y), min(hi.x, hi.y));
        m = min(m, max(nb.z, atlas3(uScal, (p + 2.2 * sy - uDomMin) / uDomSize, uN, uTile).z));
        dens = max(dens, 0.6 * smoothstep(0.1, 0.4, m) * dilute * gapW);
      }
      dens *= mix(1.0, 0.6, smoothstep(1.9, 3.2, dv));
    }
    if (uRough > 0.0) dens = mix(dens, thinBody(z, e, saturate(n + THIN.w * (0.9 * (grain - 0.45) * fdet + 0.5 * (fine - 0.5)))), uRough);
    dens *= mix(1.0, 0.3 + 1.4 * smoothstep(0.3, 0.7, lumps), 0.8 * young);
    dens *= 1.0 - 0.92 * mouth;
    if (fdet > 0.0 && dens > 0.01){
      if (uRough <= 0.0) grain = grainAt(r0, r1, w1, rw, apart);
      float edgeness = (1.0 - smoothstep(0.3, 0.95, dens)) * fdet * mix(1.0, smoothstep(0.02, 0.22, dens), apart * smoothstep(0.75, 0.95, teal));
      dens *= mix(1.0, 1.7 * smoothstep(0.22, 0.68, grain), 0.7 * edgeness);
    }
    for (int k = 0; k < 2; k++){
      if (uNoz[k].w <= 0.0) continue;
      vec3 ap = p - uNoz[k].xyz;
      float ha = dot(ap, uCanAx[k]);
      if (ha > 0.05 || ha < -0.4) continue;
      float rr = length(ap - uCanAx[k] * ha);
      dens *= max(smoothstep(-0.012, 0.045, ha), smoothstep(0.07, 0.15, rr));
    }
    if (uRough > 0.0){
      for (int k = 0; k < 2; k++){
        vec2 w = p.xz - uNoz[k].xz;
        float along = dot(w, uWashFlow), side = length(w - uWashFlow * along);
        dens *= 1.0 - uRough * (1.0 - smoothstep(0.02, 0.12, along)) * (1.0 - smoothstep(0.09, 0.22, side))
          * (1.0 - smoothstep(uNoz[k].y, uNoz[k].y + 0.16, p.y));
      }
    }
    for (int k = 0; k < 2; k++){
      vec3 body = uNoz[k].xyz - uCanAx[k] * 0.13;
      vec3 tc = normalize(uCamPos - body);
      float along = dot(p - body, tc);
      if (along < 0.0 || along > 0.9 || p.y > uNoz[k].y + 0.04) continue;
      float off = length(p - body - tc * along);
      dens *= 1.0 - 0.95 * (1.0 - smoothstep(0.1, 0.23, off)) * (1.0 - smoothstep(0.55, 0.9, along)) * (1.0 - smoothstep(uNoz[k].y - 0.04, uNoz[k].y + 0.04, p.y));
    }
    if (uTorn.w > 0.0){
      vec3 te = p - vec3(0.231, 0.935, 4.725);
      float ts = max(dot(te, uTorn.xyz), 0.5);
      dens *= 1.0 - uTorn.w * (1.0 - smoothstep(0.019, 0.049, length(te - uTorn.xyz * ts) / ts + 0.02 * (n - 0.5)));
    }
    if (uRough > 0.0) teal = mix(teal, saturate((0.3 * s.y + 3.0 * env2) / max(0.3 * s.z + 3.0 * ev.r, 1e-5)), uRough);
    if (jz > 0.0){ teal = mix(teal, jt, saturate(jz / (jz + dens + 1e-3))); dens = max(dens, jz); }
    {
      float young1 = (1.0 - smoothstep(0.95, 1.6, uTime)) * smoothstep(0.1, 0.28, dv);
      if (young1 > 0.0){
        int k = distance(p, uNoz[0].xyz) < distance(p, uNoz[1].xyz) ? 0 : 1;
        vec3 a = p - uNoz[k].xyz, d = uJet[k].xyz;
        float along = dot(a, d);
        float fr = textureLod(uNoise, (a - d * along) * 2.6 + d * (along * 0.8 - uTime * 2.4) + float(k) * 0.37 + 0.57, 0.0).b;
        float keep = smoothstep(0.38, 0.6, fr);
        dens *= mix(1.0, 0.42 + 1.05 * keep, young1);
        dens = max(dens - 0.17 * young1 * (1.0 - keep) * (1.0 - smoothstep(0.12, 0.5, dens)), 0.0);
        dens *= 1.0 - 0.42 * young1 * smoothstep(0.18, 0.42, dv);
        float cells = textureLod(uNoise, (a - d * (uTime * 1.3)) * 1.5 + float(k) * 0.61 + 0.23, 0.0).g;
        dens = max(dens - 0.3 * young1 * smoothstep(0.16, 0.4, dv) * smoothstep(0.62, 0.3, cells), 0.0);
        if (k == 1) dens *= 1.0 - 0.65 * young1 * smoothstep(0.34, 0.55, dv) * smoothstep(0.66, 0.42, cells);
      }
    }
    dens *= 1.0 + 0.35 * young;
    dens *= mix(0.62 + 0.38 * smoothstep(0.02, 0.45, dens), 1.0, uRough);
    float sig = uK * dens;
    sig *= 1.0 - smoothstep(9.93, 9.983, uTime);

    vec3 em = vec3(0.0);
    if (s.w > 0.02) em = blackbodyColor(1500.0 + 800.0 * min(s.w, 1.0)) * min(s.w, 1.6) * (0.8 + 0.4 * fine) * 26.0;
    if (sig < 0.04 && maxc(em) < 0.05){ t += sl; if (fineN > 0) fineN--; else clear = true; continue; }
    if (!lite){
      if (clear && fineN == 0 && sig * sl > 0.5){ clear = false; fineN = 5; t = max(tn, t - sl * 0.75); continue; }
      clear = false;
      sl = min(sl, max(0.6 / max(sig, 1e-3), 0.18 * ds));
      if (fineN > 0) fineN--;
    }

    vec3 alb = pigment(teal);
    alb *= 0.93 + 0.14 * linstep(0.3, 0.6, mid.x);
    if (uTime < 0.6){
      int k = distance(p, uNoz[0].xyz) < distance(p, uNoz[1].xyz) ? 0 : 1;
      float born = uTime - uIgn[k];
      alb = mix(alb, vec3(0.6, 0.53, 0.5), 0.7 * (1.0 - smoothstep(0.06, 0.28, born)) * step(0.0, born));
    }

    if (!lite || ((dense++ & 1) == 0 && max(T.r, max(T.g, T.b)) > 0.06)){
      vec3 q0 = r0 * F2 + 0.31, q1 = r1 * F2 + 0.31 + 0.46 * apart;
      vec3 sd = uSunDir / uDomSize;
      float g1, g2;
      odN = shadowDens(uw + sd * 0.03, q0 + uSunDir * 0.03 * F2, q1 + uSunDir * 0.03 * F2, rw, g1) * 0.04
          + shadowDens(uw + sd * 0.085, q0 + uSunDir * 0.085 * F2, q1 + uSunDir * 0.085 * F2, rw, g2) * 0.065
          + shadowDensFar(uw + sd * 0.17) * 0.095
          + shadowDensFar(uw + sd * 0.29) * 0.135;
      vec3 fd = uFillDir / uDomSize;
      odF = shadowDensFar(uw + fd * 0.045) * 0.06 + shadowDensFar(uw + fd * 0.12) * 0.1 + shadowDensFar(uw + fd * 0.26) * 0.17;
      odN *= uKL; odF *= uKL;
      gSun = g2;
    }
    vec4 L = atlas3(uLightRGB, u + uSunDir * 0.36 / uDomSize, uNL, uTileL);
    vec3 extL = max(extTint(alb), vec3(0.9));
    vec3 ext = extTint(alb);
    ext.gb -= 0.22 * saturate((alb.b - alb.r) * 3.0);
    vec3 od = (L.rgb + odN * extL) * 0.84;
    od *= 1.0 + 0.24 * teal;
    float up = atlas3(uLightRGB, u, uNL, uTileL).a;

    float cav = mix(0.4, 1.38, smoothstep(0.08, 0.95, n)) * clamp(1.0 + 1.65 * (mid.x - gSun), 0.5, 1.65) * (1.0 + 0.25 * (fine - 0.5));
    cav *= mix(1.0, 0.35 + 1.3 * smoothstep(0.34, 0.66, jst.x), jst.y);
    vec3 hue = alb / max(maxc(alb), 1e-3);
    cav *= (1.0 + 1.2 * young * (lumps - 0.5)) * (1.0 + 0.7 * (0.7 - 0.25 * teal) * (grain - 0.45) * fdet);
    if (!lite){
      vec3 fo = uFillDir * 0.07 * F2;
      float mUp = 0.44 + (textureLod(uNoise, r0 * F2 + 0.31 + fo, 0.0).g - 0.44) * rw.x + (textureLod(uNoise, r1 * F2 + 0.31 + 0.46 * apart + fo, 0.0).g - 0.44) * rw.y;
      cav *= clamp(1.0 + 1.8 * (mid.x - mUp), 0.52, 1.6);
      float bw = smoothstep(0.1, 0.55, age);
      if (bw > 0.0){
        vec3 bo = uFillDir * 0.17 * F1;
        float bUp = 0.44 + (textureLod(uNoise, r0 * F1 + bo, 0.0).g - 0.44) * rw.x + (textureLod(uNoise, r1 * F1 + 0.5 * apart + bo, 0.0).g - 0.44) * rw.y;
        cav *= clamp(1.0 + 3.4 * bw * (big.x - bUp), 0.48, 1.7);
      }
    }
    cav += max(0.56 + 0.05 * teal - cav, 0.0) * (0.46 + 0.04 * teal);
    cav = mix(cav, 0.75, 0.5 * (1.0 - smoothstep(0.95, 1.6, uTime)));
    cav = 0.04 + 0.96 * cav;
    float roof = 0.6 + 0.4 * exp(-up * 0.2);
    vec3 sun = uSunSmoke * (ph0 * exp(-od) + cav * roof * (0.3 * ph1 * hue * exp(-od * 0.44) + 0.075 * hue * sqrt(hue) * exp(-od * 0.1)));
    float od1 = dot(od, vec3(0.333));
    float back = pow(max(mu, 0.0), 8.0);
    sun += uSunSmoke * mix(hue, vec3(1.0, 0.72, 0.42), 0.35) * (back * exp(-od1 * 0.55) * 0.7 * (0.5 + 0.95 * smoothstep(0.2, 0.8, n)));
    sun += uSunSmoke * mix(hue, vec3(1.0, 0.7, 0.45), 0.22) * (0.075 * (0.4 + 0.6 * max(mu, 0.0)) * exp(-od1 * 0.11)) * (0.6 + 0.6 * smoothstep(0.1, 0.9, n));
    alb = mix(alb, vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), 0.1 * exp(-od1 * 1.4));
    float lace = mix(1.0, (0.55 + 0.75 * n) * (1.0 + 1.1 * (grain - 0.45) * fdet), smoothstep(0.75, 0.98, mu));
    sun *= lace / (1.0 + 0.45 * max(dot(sun, vec3(0.333)) - 0.8, 0.0));
    sun *= mix(0.66, 0.8, teal);
    vec3 ofl = odF * extL;
    vec3 fill = uFill * (exp(-ofl) * 0.92 + 0.08 * exp(-ofl * 0.18)) * (0.18 + 0.82 * exp(-up * 0.22));
    vec3 amb = uSkyAmb * (0.3 + 0.7 * exp(-up * 0.3)) + uGroundAmb * (1.0 - smoothstep(0.0, 1.3, p.y)) + uSunSmoke * 0.009;
    vec3 ind = atlas3(uRadS, u, uNQ, uTileQ).rgb;
    vec3 fl = vec3(0.0);
    for (int k = 0; k < 2; k++){
      vec3 ln = uNoz[k].xyz - p;
      fl += vec3(1.0, 0.45, 0.12) * uNoz[k].w * 0.0034 / (dot(ln, ln) + 0.006);
    }
    vec3 spot = uSpotCol * spotAt(p, uSpotPos, uSpotDir, 0.985, 0.997) + uHeadCol * spotAt(p, uHeadPos, uHeadDir, 0.9, 0.985);

    float near = exp(-sq(acos(clamp(mu, -1.0, 1.0)) / 0.21));
    vec3 white = uSunSmoke * vec3(1.08, 0.86, 0.6) * mix(vec3(1.0), hue, 0.48) * (0.044 * hg(min(mu, 0.92), 0.6) * lace) * exp(-od1 * 1.5) + (fill + amb) * (0.08 * mix(vec3(1.0), hue, 0.5)) * cav
      + uSunSmoke * mix(vec3(1.0, 0.6, 0.26), alb * 2.0, 0.3) * (near * exp(-od1 * 0.65) * 0.26)
      + uSunSmoke * mix(alb * 1.8, vec3(1.0, 0.62, 0.3), 0.3) * (back * exp(-od1 * 0.9) * 0.2);
    float warmRim = 1.0 - 0.55 * teal;
    vec3 lit = alb * (sun + (fill + amb + ind * 0.3) * cav + fl + spot) + white * warmRim;
    float fringe = (1.0 - smoothstep(0.1, 0.9, dens)) * (0.4 + 1.15 * smoothstep(0.25, 0.75, n)) * mix(1.0, 0.22 + 0.55 * exp(-up * 0.6), teal);
    lit += warmRim * uSunSmoke * mix(hue, vec3(1.0, 0.72, 0.48), 0.2 * (1.0 - teal)) * (back * fringe * exp(-od1 * 0.55) * 0.8 * mix(0.3, 1.0, smoothstep(0.95, 1.6, uTime)));
    for (int k = 0; k < 2; k++){
      if (uNoz[k].w <= 0.0) continue;
      vec3 fl = p - uNoz[k].xyz - uJet[k].xyz * 0.035;
      float d2 = dot(fl, fl);
      if (d2 >= 0.04) continue;
      float flick = 0.6 + 0.8 * textureLod(uNoise, vec3(uTime * 2.7, 0.37 + 0.41 * float(k), 0.5), 0.0).b;
      lit += vec3(1.0, 0.42, 0.09) * (hue * 0.75 + 0.25) * ((0.3 * min(uNoz[k].w, 1.0) + 0.45 * uGlow[k]) * flick * exp(-d2 / 0.0032));
    }
    lit += uSunSmoke * alb * mix(hue, vec3(1.0, 0.7, 0.4), 0.25 * (1.0 - teal)) * (back * exp(-od1 * 0.55) * 0.12 * mix(0.3, 1.2, smoothstep(0.15, 1.1, cav))) * (0.55 + 0.45 * smoothstep(0.2, 0.9, n));
    { float m = maxc(lit), kn = 0.86; if (m > kn) lit *= (kn + (m - kn) / (1.0 + 2.0 * (m - kn))) / m; }
    lit *= mix(vec3(1.0), vec3(0.72, 0.87, 0.98), teal * smoothstep(0.04, 0.4, dens));
    lit += alb * uSunSmoke * vec3(0.95, 1.02, 1.12) * (0.24 * teal * (0.35 + 0.65 * back) * (1.0 - smoothstep(0.02, 0.22, dens)) * exp(-od1 * 0.55) * exp(-up * 0.5));
    lit += alb * hue * uSunSmoke * (0.03 * (1.0 - teal) * smoothstep(0.45, 1.2, dens));
    if (uRough > 0.0){
      float shut = 0.0;
      for (int k = 0; k < 2; k++){
        vec3 to = uNoz[k].xyz - uCanAx[k] * 0.13 - p;
        float a = dot(to, uSunDir);
        if (a < 0.0 || a > 0.7) continue;
        to -= uSunDir * a;
        float ha = dot(to, uCanAx[k]);
        shut = max(shut, smoothstep(0.075, 0.04, length(to - uCanAx[k] * ha)) * smoothstep(0.17, 0.12, abs(ha)) * (1.0 - smoothstep(0.3, 0.7, a)));
      }
      lit *= 1.0 - 0.65 * uRough * shut;
    }
    vec3 S = sig * lit + em;
    vec3 sigT = max(sig * ext, vec3(1e-4));
    vec3 tr = exp(-sigT * sl);
    float before = dot(T, vec3(0.333));
    col += T * (S - S * tr) / sigT;
    T *= tr;
    float w = before - dot(T, vec3(0.333)) + before * min(maxc(em) * sl * 0.02, 1.0);
    wsum += w; dsum += w * t;
    hsum += w * hue;
    upsum += w * up;
    if (max(T.r, max(T.g, T.b)) < (lite ? 0.02 : 0.006)){ T = vec3(0.0); break; }
    t += sl;
  }
  col = max(col, vec3(0.0));
  if (wsum > 1e-4){
    vec3 h = min(hsum / wsum, vec3(1.0));
    float Tm = dot(T, vec3(0.333));
    float tealish = smoothstep(0.0, 0.5, h.g - h.r);
    float room = mix(1.0, smoothstep(0.1, 2.0, sceneDistance(uv) - dsum / wsum), uRough);
    col += uSunSmoke * mix(h, vec3(1.0, 0.7, 0.45) * maxc(h), 0.08) * (room * pow(max(mu, 0.0), 8.0) * Tm * (1.0 - Tm) * 0.7 * (1.0 - 0.7 * tealish)
      * (1.0 - 0.8 * smoothstep(0.45, 1.0, maxc(col)))
      * mix(1.0, 0.3 + 0.7 * exp(-upsum / wsum * 0.6), tealish)
      * smoothstep(0.95, 1.6, uTime));
  }
  col.g = max(col.g, min(0.65 * col.r, 0.008 + 0.036 * min(col.r, 0.42)) * (1.0 - 0.6 * smoothstep(0.55, 1.0, col.r)));
  col.g = max(col.g, 0.62 * col.b * smoothstep(0.7, 0.45, col.r / max(col.b, 1e-4)));
  float gb = min(col.g, col.b);
  col.r = max(col.r, min(min(0.42 * gb, 0.0055 + 0.09 * gb), 0.0165));
  oCol = vec4(col, wsum > 1e-5 ? dsum / wsum : min(tf, tn + 0.5 * (tf - tn)));
  oTr = vec4(T, 1.0);
}`;

  const TEMPORAL = `
#include <camera>
uniform sampler2D uCur, uCurT, uHist, uHistT;
uniform mat4 uViewProj0, uPrevViewProj0;
uniform float uKeep;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 oT;
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 cur = texelFetch(uCur, px, 0), curT = texelFetch(uCurT, px, 0);
  vec3 p = uCamPos + rayDir(gl_FragCoord.xy) * min(cur.a, 200.0);
  vec4 c = uPrevViewProj0 * vec4(p, 1.0), c0 = uViewProj0 * vec4(p, 1.0);
  vec2 uv = gl_FragCoord.xy / uViewport + 0.5 * (c.xy / c.w - c0.xy / c0.w);
  if (uKeep <= 0.0 || c.w <= 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))){ o = cur; oT = curT; return; }
  vec4 mn = cur, mx = cur, mnT = curT, mxT = curT;
  ivec2 lim = textureSize(uCur, 0) - 1;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    ivec2 q = clamp(px + ivec2(x, y), ivec2(0), lim);
    vec4 s = texelFetch(uCur, q, 0), sT = texelFetch(uCurT, q, 0);
    mn = min(mn, s); mx = max(mx, s); mnT = min(mnT, sT); mxT = max(mxT, sT);
  }
  vec4 h = clamp(textureLod(uHist, uv, 0.0), mn, mx), hT = clamp(textureLod(uHistT, uv, 0.0), mnT, mxT);
  o = mix(cur, h, uKeep);
  oT = mix(curT, hT, uKeep);
}`;

  const COMPOSITE = `
#include <common>
#include <scenedepth>
uniform sampler2D uBg, uVol, uVolT;
uniform vec2 uLowRes;
uniform vec3 uSunDir;
uniform float uFrame;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float d0 = sceneDistance(uv);
  vec2 lp = uv * uLowRes - 0.5;
  vec2 b = floor(lp), f = lp - b;
  vec3 sum = vec3(0.0), sumT = vec3(0.0); float wt = 0.0;
  for (int k = 0; k < 4; k++){
    vec2 off = vec2(k & 1, k >> 1);
    vec2 tc = clamp(b + off, vec2(0.0), uLowRes - 1.0);
    float d = sceneDistance((tc + 0.5) / uLowRes);
    float w = mix(1.0 - f.x, f.x, off.x) * mix(1.0 - f.y, f.y, off.y);
    w *= 1.0 / (1.0 + 60.0 * abs(d - d0) / max(min(d, d0), 0.1));
    w += 1e-6;
    sum += texelFetch(uVol, ivec2(tc), 0).rgb * w;
    sumT += texelFetch(uVolT, ivec2(tc), 0).rgb * w;
    wt += w;
  }
  vec3 T = sumT / wt;
  vec3 behind = texelFetch(uBg, ivec2(gl_FragCoord.xy), 0).rgb;
  float soft = saturate((1.0 - dot(T, vec3(0.333))) * 2.2);
  if (soft > 0.03){
    float rad = soft * uViewport.y / 110.0;
    float knee = 0.45, k2 = 3.0 * soft;
    vec3 acc = behind / (1.0 + k2 * max(maxc(behind) - knee, 0.0)); float n = 1.0;
    float turn = uFrame >= 0.0 ? 6.2832 * fract(hash12(gl_FragCoord.xy) + 0.618034 * uFrame) : 0.0;
    int taps = uFrame >= 0.0 ? 28 : 12;
    for (int k = 0; k < 28; k++){
      if (k >= taps) break;
      float a = float(k) * 2.39996 + turn, r = rad * sqrt((float(k) + 0.5) / float(taps));
      vec2 q = gl_FragCoord.xy + vec2(cos(a), sin(a)) * r;
      float dq = sceneDistance(q / uViewport);
      if (dq < d0 * 0.85 || dq > d0 * (1.04 + 0.006 * d0)) continue;
      vec3 c = textureLod(uBg, q / uViewport, 0.0).rgb;
      acc += c / (1.0 + k2 * max(maxc(c) - knee, 0.0)); n += 1.0;
    }
    behind = mix(behind, acc / n, saturate(soft * 1.5));
  }
  vec3 col = sum / wt + T * behind;
  float Tm = dot(T, vec3(0.333));
  if (Tm < 0.995){
    float a = acos(clamp(dot(rayDir(gl_FragCoord.xy), uSunDir), -1.0, 1.0));
    vec3 hue = T / max(maxc(T), 1e-3);
    col += vec3(1.05, 0.66, 0.37) * mix(hue * hue, vec3(1.0), 0.4) * Tm * (1.0 - Tm) * exp(-sq(a / 0.1));
    float dye = smoothstep(0.02, 0.2, 1.0 - Tm) * smoothstep(1.6, 2.4, col.r / max(col.g, 1e-3));
    if (col.r > 0.85){
      float soft = 0.85 + (col.r - 0.85) / (1.0 + (col.r - 0.85) / 0.34);
      col.gb *= mix(1.0, soft / col.r, 0.45 * dye);
      col.r = mix(col.r, soft, dye);
    }
  }
  o = vec4(col, 1.0);
}`;

  const COPY = `
uniform sampler2D uSrc;
out vec4 o;
void main(){ o = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0); }`;

  const PADMAP = `
uniform vec4 uPad;
float padSDF(vec2 x){
  vec2 d = x - uPad.xy; float c = cos(uPad.w), s = sin(uPad.w);
  vec2 l = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
  return max(abs(l.x), abs(l.y)) - uPad.z + (vnoise2(x * 0.62 + 19.0) - 0.5) * 0.17 + (vnoise2(x * 1.6 + 3.0) - 0.5) * 0.14 + (vnoise2(x * 6.0) - 0.5) * 0.045 + (vnoise2(x * 23.0) - 0.5) * 0.022
    + 0.11 * smoothstep(0.62, 0.8, vnoise2(x * 3.1 + 11.0)) * (0.6 + 0.8 * vnoise2(x * 14.0));
}
vec2 padLocal(vec2 x){ vec2 d = x - uPad.xy; float c = cos(uPad.w), s = sin(uPad.w); return vec2(c * d.x + s * d.y, -s * d.x + c * d.y); }
struct PadWet { float puddle, damp, frost, crack, paintW, paintY, clear; };
float cracks(vec2 p){
  vec2 w = vec2(vnoise2(p * 2.4), vnoise2(p * 2.4 + 9.0)) - 0.5;
  vec2 w2 = vec2(vnoise2(p * 13.0), vnoise2(p * 13.0 + 3.0)) - 0.5;
  vec3 v = worley2(p * 0.8 + w * 0.6 + w2 * 0.09);
  return (1.0 - smoothstep(0.0, 0.03, v.y - v.x)) * smoothstep(0.42, 0.62, vnoise2(p * 0.9 + 4.0));
}
PadWet padWet(vec2 x){
  PadWet w;
  vec2 q = padLocal(x);
  float pn = fbm2(x * 0.82 + vec2(3.7, 1.2), 4);
  vec2 pool = (x - vec2(0.13, 1.26)) * vec2(3.0, 2.0);
  pn = mix(pn, 0.63, exp(-dot(pool, pool)));
  w.puddle = smoothstep(0.5, 0.56, pn + 0.11 * (fbm2(x * 5.5, 3) - 0.45));
  w.damp = smoothstep(0.41, 0.49, pn + 0.09 * (fbm2(x * 9.0 + 5.0, 3) - 0.45) + 0.03 * (vnoise2(x * 41.0) - 0.5));
  w.crack = cracks(x) * (1.0 - smoothstep(0.1, 0.55, w.puddle));
  float wear = smoothstep(0.24, 0.42, fbm2(x * 6.5 + 2.0, 4)) * (0.45 + 0.55 * smoothstep(0.36, 0.56, fbm2(x * 2.1 + 63.0, 4)));
  float chips = 1.0 - smoothstep(0.69, 0.82, fbm2(x * 19.0, 3));
  vec2 qr = q + (vec2(vnoise2(x * 14.0), vnoise2(x * 14.0 + 7.0)) - 0.5) * 0.025 + (vec2(vnoise2(x * 3.1), vnoise2(x * 3.1 + 11.0)) - 0.5) * 0.02;
  float inV = min(0.17 - abs(abs(qr.x) - 0.95), 1.48 - abs(qr.y)), inC = min(0.95 - abs(qr.x), 0.21 - abs(qr.y));
  float nib = 0.035 * (vnoise2(x * 31.0) - 0.5);
  float pv = smoothstep(-0.016, 0.022, inV + nib), pc = smoothstep(-0.016, 0.022, inC + nib);
  float bd = max(abs(qr.x), abs(qr.y)) - (uPad.z - 0.2);
  float pb = (1.0 - smoothstep(0.056, 0.092, abs(bd) + nib)) * smoothstep(0.24, 0.42, fbm2(x * 2.3 + 31.0, 3));
  float wearH = smoothstep(0.08, 0.3, fbm2(x * 6.5 + 2.0, 4)) * (0.86 + 0.14 * smoothstep(0.36, 0.56, fbm2(x * 2.1 + 63.0, 4)));
  float thin = smoothstep(0.38, 0.62, fbm2(x * 3.3 + 41.0, 4) + 0.35 * (vnoise2(x * 27.0) - 0.5));
  float inH = max(inV, inC);
  float flake = 1.0 - smoothstep(0.56, 0.66, fbm2(x * 9.0 + 23.0, 4) + 0.12 * (1.0 - smoothstep(0.0, 0.07, inH)));
  w.paintW = max(pv, pc) * wearH * mix(chips, 1.0, 0.5) * (0.78 + 0.22 * thin) * (0.62 + 0.38 * flake);
  vec2 a = abs(mix(q, qr, 0.25)) - (uPad.z - 0.36);
  vec2 ab = 1.0 - smoothstep(vec2(0.043), vec2(0.057), abs(a) + 0.5 * nib);
  float h = ab.y * smoothstep(-0.63, -0.6, a.x) * (1.0 - smoothstep(0.035, 0.055, a.x + 0.5 * nib));
  float v = ab.x * smoothstep(-0.63, -0.6, a.y) * (1.0 - smoothstep(0.035, 0.055, a.y + 0.5 * nib));
  w.paintY = max(max(h, v) * (0.5 + 0.5 * wear), pb * (0.55 + 0.45 * wear)) * chips;
  w.paintW *= 1.0 - 0.8 * w.crack; w.paintY *= 1.0 - 0.8 * w.crack;
  float edge = max(abs(q.x), abs(q.y)) - uPad.z;
  float dry = smoothstep(-0.13, -0.05, edge);
  w.puddle *= 1.0 - dry; w.damp *= 1.0 - dry;
  w.puddle *= (1.0 - 0.95 * max(pv, pc) * chips) * (1.0 - 0.6 * pb); w.damp *= 1.0 - 0.85 * max(pv, pc);
  float nearH = max(step(abs(abs(qr.x) - 0.95), 0.27) * step(abs(qr.y), 1.58), step(abs(qr.x), 0.95) * step(abs(qr.y), 0.31));
  w.frost = smoothstep(0.52, 0.76, fbm2(x * 3.3 + 17.0, 4) + 0.13 * smoothstep(-0.9, 0.0, edge)) * (1.0 - w.puddle) * (1.0 - 0.75 * w.damp)
    * (1.0 - 0.65 * max(w.paintW, w.paintY)) * (1.0 - 0.9 * nearH);
  w.clear = nearH;
  return w;
}
`;

  const LAND = `
float smChannelX(float u){ return -0.24 * u + (0.5 + 2.6 * smoothstep(8.0, 45.0, u)) * sin(u * 0.165 + 0.9) + 0.35 * sin(u * 0.47 + 2.2); }
float smChannelW(float u){
  return 0.34 + 0.009 * max(u - 6.0, 0.0) + 0.9 * exp(-sq((u - 33.0) / 6.0)) + 2.2 * exp(-sq((u - 70.0) / 11.0)) + 0.1 * sin(u * 1.3);
}
float smChannel(vec2 p){
  float u = -p.y;
  if (u < 4.0 || u > 112.0) return 10.0;
  float d = abs(p.x - smChannelX(u)) - smChannelW(u) * smoothstep(4.5, 7.5, u) * (1.0 - smoothstep(100.0, 112.0, u));
  return d + 0.2 * (vnoise2(p * 2.1) - 0.5) + 0.08 * (vnoise2(p * 8.3) - 0.5) + 8.0 * (1.0 - smoothstep(4.0, 5.5, u));
}
float smWater(float z){ return -0.075 - 0.0042 * max(-z - 6.0, 0.0); }
float smDriftRaw(vec2 p){
  vec2 q = vec2(p.x * 0.5, p.y * 1.45);
  q.y += (vnoise2(p * 0.37 + 3.1) - 0.5) * 1.3;
  return vnoise2(q) * 0.68 + vnoise2(q * 2.4 + 11.0) * 0.32;
}
float smDrift(vec2 p){
  float a = smDriftRaw(p), b = smDriftRaw(p + vec2(0.55, 0.0)), c = smDriftRaw(p + vec2(1.3, 0.02));
  float d = max(a, max(b - 0.04, c - 0.09)) + 0.18 * (vnoise2(p * 0.16 + 7.7) - 0.5);
  return smoothstep(0.655, 0.725, d);
}
`;

  const SPLAT = `
#include <terrainnoise>
#include <pnoise>
${PADMAP}
${LAND}
uniform float uLandT;
vec4 smStone(vec2 p, float cell, float keep, int seed){
  vec2 g = p / cell, i = floor(g), f = g - i;
  vec3 h = hashI3(ivec3(ivec2(i), seed));
  if (h.x > keep) return vec4(0.0);
  vec3 k = hashI3(ivec3(ivec2(i), seed + 1));
  float r = 0.13 + 0.29 * h.y * h.y;
  vec2 c = vec2(r) + (1.0 - 2.0 * r) * k.xy;
  mat2 m = rot2(k.z * 6.2832);
  vec2 el = vec2(1.0, 1.0 + 0.7 * h.z);
  vec2 d = m * (f - c) / r * el;
  float q = dot(d, d) * (1.0 + 0.55 * (vnoise2(d * 1.7 + h.yz * 37.0) - 0.5));
  if (q >= 1.0) return vec4(0.0);
  float hh = sqrt(1.0 - q);
  vec2 gd = transpose(m) * (d * el);
  return vec4(hh * r * cell * 0.8, -0.8 * gd / max(hh, 0.35), fract(h.x * 31.7 + k.z * 7.3));
}
float smStoneH(vec2 p){ return max(smStone(p, 0.07, 0.4, 41).x, smStone(p, 0.23, 0.16, 51).x); }
float smStraw(vec2 p, float cell, out float id){
  vec2 g = p / cell, i = floor(g);
  float best = 0.0; id = 0.0;
  for (int k = 0; k < 2; k++){
    vec2 j = i + vec2(float(k), 0.0);
    vec3 h = hashI3(ivec3(ivec2(j), 61));
    vec2 c = j + vec2(0.1 + 0.8 * h.x, 0.1 + 0.8 * h.y);
    float a = (h.z - 0.5) * 1.6;
    vec2 dir = vec2(cos(a), sin(a)), w = g - c;
    float t = clamp(dot(w, dir), -0.8, 0.8);
    float cov = smoothstep(0.075, 0.035, length(w - dir * t)) * step(h.z, 0.85);
    if (cov > best){ best = cov; id = fract(h.x * 13.0 + h.z); }
  }
  return best;
}
float smRipple(vec2 p){
  vec2 w = vec2(vnoise2(p * 1.3), vnoise2(p * 1.3 + 5.0)) - 0.5;
  vec2 q = mat2(0.97, 0.24, -0.24, 0.97) * (p + w * 0.7) * vec2(1.4, 4.2);
  float r = 1.0 - abs(vnoise2(q) * 2.0 - 1.0);
  return 0.014 * r * r + 0.004 * vnoise2(q * 2.3 + 7.0);
}
Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  vec2 x = p.xz;
  float padD = padSDF(x);
  float dist = length(p - uCamPos);
  float fil = max(0.001, sqrt(length(dpdx) * length(dpdy)));
  float dc = smChannel(x);
  vec3 L = uWSunDir;
  vec2 Lg = normalize(L.xz);
  float rise = L.y / length(L.xz);
  float water = 0.0, shade = 0.0;
  Surface s = fxGround(MAT_SOIL, p, ng, 0.8, dpdx, dpdy);
  s.albedo *= vec3(0.78, 0.7, 0.62);
  float g = smoothstep(-0.06, 0.16, gfbm(vec3(x * 0.34, 4.0), 5) + 0.02);
  if (g > 0.001) s = fxBlend(s, fxGround(MAT_GRAVEL, p, ng, 0.75, dpdx, dpdy), g);
  s.rough = max(s.rough, 0.78);
  float mo = smoothstep(0.0, 0.2, gfbm(vec3(x * 0.55, 19.0), 5) + 0.12 * gfbm(vec3(x * 4.0, 5.0), 3));
  s.albedo *= mix(vec3(1.0), mix(vec3(1.75, 0.7, 0.34), vec3(0.7, 0.98, 0.4), smoothstep(0.3, 0.7, vnoise2(x * 1.7))), mo);
  if (dist < 24.0){
    float lk = smoothstep(0.63, 0.69, fbm2(x * 7.0 + 3.0, 4)) * smoothstep(0.42, 0.66, vnoise2(x * 0.8 + 21.0));
    if (lk > 0.001){
      float kind = vnoise2(x * 2.3 + 5.0);
      vec3 lc = kind < 0.42 ? vec3(0.34, 0.13, 0.012) : kind < 0.62 ? vec3(0.14, 0.19, 0.075) : vec3(0.3, 0.31, 0.25);
      lk *= (0.6 + 0.8 * vnoise2(x * 60.0)) * (1.0 - smoothstep(14.0, 24.0, dist));
      s.albedo = mix(s.albedo, lc, saturate(lk));
      s.rough = mix(s.rough, 0.85, saturate(lk));
    }
  }
  if (dist < 17.0){
    float fade = 1.0 - smoothstep(0.016, 0.04, fil), bfade = 1.0 - smoothstep(0.04, 0.1, fil);
    vec4 a = smStone(x, 0.07, 0.4, 41), b = smStone(x, 0.23, 0.16, 51);
    a.x *= fade; b.x *= bfade;
    vec4 st = a.x > b.x ? a : b;
    if (padD < 0.45){
      vec4 c = smStone(x, 0.048, 0.8 * (1.0 - smoothstep(0.1, 0.45, padD)), 71);
      if (c.x > st.x) st = c;
    }
    float h0 = st.x;
    if (h0 > 0.0){
      vec3 col = st.w > 0.86 ? vec3(0.34, 0.32, 0.29) : st.w < 0.2 ? vec3(0.17, 0.072, 0.034) : mix(vec3(0.06, 0.052, 0.05), vec3(0.2, 0.17, 0.14), st.w);
      col *= 0.65 + 0.7 * vnoise2(x * 95.0);
      col = mix(col, vec3(0.3, 0.14, 0.015), smoothstep(0.66, 0.8, vnoise2(x * 41.0 + 3.0)) * 0.6);
      float cov = smoothstep(0.0, 0.0035, h0);
      s.albedo = mix(s.albedo, col, cov);
      vec2 face = (vec2(vnoise2(x * 72.0 + st.w * 19.0), vnoise2(x * 72.0 + 17.0)) - 0.5) * (1.0 - smoothstep(0.006, 0.015, fil));
      s.n = normalize(mix(s.n, normalize(vec3(-st.y + face.x * 1.5, 1.0, -st.z + face.y * 1.5)), cov));
      s.rough = mix(s.rough, mix(0.56, 0.93, fract(st.w * 5.7)), cov);
      s.ao = mix(s.ao, 0.55 + 0.45 * smoothstep(0.0, 0.02, h0), cov);
      s.height = mix(s.height, 1.0, cov);
    }
    for (int i = 0; i < 4; i++){
      float t = 0.02 * pow(2.1, float(i));
      shade = max(shade, smoothstep(0.001, 0.005, smStoneH(x + Lg * t) - h0 - t * rise) * bfade);
    }
    vec4 mc = smStone(x + vec2(0.13, 0.29), 0.46, 0.16, 91);
    if (mc.x > 0.0){
      float grain = vnoise2(x * 150.0);
      float cov = smoothstep(0.0, 0.025, mc.x + 0.012 * (grain - 0.5)) * bfade * (1.0 - smoothstep(0.0, 0.004, h0));
      vec3 mcol = mc.w < 0.55 ? vec3(0.052, 0.078, 0.01) : vec3(0.12, 0.03, 0.009);
      s.albedo = mix(s.albedo, mcol * (0.45 + 1.1 * grain) * (0.8 + 0.4 * vnoise2(x * 30.0)), cov);
      s.n = normalize(mix(s.n, normalize(vec3(-mc.y * 0.45 + (grain - 0.5) * 0.5, 1.0, -mc.z * 0.45 + (vnoise2(x * 150.0 + 7.0) - 0.5) * 0.5)), cov));
      s.rough = mix(s.rough, 0.9, cov);
      s.ao = mix(s.ao, 0.7 + 0.3 * smoothstep(0.0, 0.05, mc.x), cov);
    }
  }
  if (dist < 15.0){
    float id, c = smStraw(x + 0.03 * vec2(vnoise2(x * 6.0), vnoise2(x * 6.0 + 4.0)), 0.085, id) * (1.0 - smoothstep(0.006, 0.022, fil));
    c *= smoothstep(0.35, 0.65, vnoise2(x * 1.3 + 8.0));
    if (c > 0.001){
      vec3 straw = mix(vec3(0.2, 0.11, 0.035), vec3(0.46, 0.33, 0.14), id);
      s.albedo = mix(s.albedo, straw, c);
      s.rough = mix(s.rough, 0.6, c);
      s.height = mix(s.height, 0.9, c);
    }
  }
  float rime = smoothstep(0.55, 0.85, s.height + 0.35 * (vnoise2(x * 3.1) - 0.5)) * (0.45 + 0.55 * smoothstep(0.3, 0.7, fbm2(x * 0.9 + 7.0, 3)));
  rime *= mix(1.0, 0.35 + 1.3 * smoothstep(0.3, 0.7, vnoise2(x * 37.0)), 1.0 - smoothstep(0.008, 0.02, fil));
  s.albedo = mix(s.albedo, vec3(0.46, 0.52, 0.64), rime * 0.35);
  float hz = smoothstep(9.0, 16.0, length(x));
  if (hz > 0.0){
    float hb = fbm2(x * 0.13 + 51.0, 5) + 0.2 * (fbm2(x * 0.8, 3) - 0.45);
    float hm = smoothstep(0.5, 0.58, hb) * hz;
    s.albedo *= mix(vec3(1.0), vec3(0.52, 0.22, 0.24) * (0.6 + 0.9 * vnoise2(x * 2.7)), hm);
  }
  float steep = 1.0 - smoothstep(0.66, 0.86, ng.y + 0.12 * gfbm(p * 0.5, 3));
  if (steep > 0.001) s = fxBlend(s, fxTriplanar(MAT_GRANITE, p, ng, 2.2, dpdx, dpdy), steep);
  float pud = smoothstep(0.7, 0.735, vnoise2(x * 0.55 + 40.0) + 0.06 * (vnoise2(x * 3.0) - 0.5)) * smoothstep(0.1, 0.4, dc) * smoothstep(0.15, 0.5, padD)
    * smoothstep(0.9, 0.97, ng.y) * (1.0 - smoothstep(1.2, 3.0, p.y));
  float drift = smDrift(x) * smoothstep(0.02, 0.35, dc);
  drift = max(drift, smoothstep(0.32, 0.04, padD) * smoothstep(-0.2, 1.6, x.x - uPad.x) * smoothstep(0.38, 0.66, vnoise2(x * vec2(2.0, 5.0) + 3.0)));
  float farK = smoothstep(26.0, 60.0, dist);
  if (farK > 0.0){
    float field = smoothstep(0.5, 0.57, fbm2(x * vec2(0.1, 0.22) + vec2(8.0, 2.0), 5) + 0.2 * (fbm2(x * 1.1, 3) - 0.45));
    drift = mix(drift, field * smoothstep(0.02, 0.6, dc), farK);
  }
  float mr = length(x);
  if (mr > 16.0 && mr < 75.0){
    float mw = smoothstep(16.0, 28.0, mr) * (1.0 - smoothstep(55.0, 75.0, mr)) * smoothstep(-0.05, 0.35, tfbm(x * 0.075 + 7.0, 3));
    if (mw > 0.001){
      float crest = mw * smoothstep(0.36, 0.62, tridge(x * 0.085 + 3.0, 5) + 0.16 * (vnoise2(x * 1.3) - 0.5));
      float lee = smoothstep(0.05, 0.28, -ng.x + 0.16 * (vnoise2(x * 0.9 + 2.0) - 0.5)) * (1.0 - crest);
      if (crest > 0.001){
        s = fxBlend(s, fxGround(MAT_GRAVEL, p, ng, 0.6, dpdx, dpdy), crest * 0.75);
        float tuft = smoothstep(0.42, 0.66, vnoise2(x * 0.9 + 4.0)) * (0.55 + 0.9 * vnoise2(x * vec2(3.0, 11.0)));
        s.albedo = mix(s.albedo, vec3(0.3, 0.18, 0.062), saturate(crest * tuft * 0.8));
        drift *= 1.0 - crest;
      }
      drift = max(drift, mw * lee * smoothstep(0.34, 0.6, fbm2(x * vec2(0.35, 0.8) + 5.0, 4)) * smoothstep(0.02, 0.6, dc));
    }
  }
  drift = saturate(drift + smoothstep(1.5, 5.0, p.y + 3.0 * gfbm(vec3(x * 0.07, 2.0), 4)));
  float mid = smoothstep(22.0, 34.0, length(x)) * (1.0 - smoothstep(12.0, 18.0, p.y));
  if (mid > 0.0){
    float outc = smoothstep(0.58, 0.74, fbm2(x * vec2(0.23, 0.42) + 17.0, 4) + 0.3 * (fbm2(x * 1.3, 3) - 0.45));
    float tufts = smoothstep(0.66, 0.84, vnoise2(x * 1.9 + 5.0) * 0.6 + vnoise2(x * 4.7) * 0.4) * smoothstep(0.4, 0.65, fbm2(x * 0.12 + 3.0, 3));
    float ledge = smoothstep(0.02, 0.1, 1.0 - ng.y) * smoothstep(0.3, 0.55, fbm2(x * 0.06 + 31.0, 3))
      * smoothstep(0.49, 0.66, fbm2(vec2(x.x * 0.13 + x.y * 0.07, p.y * 1.7 + 0.7 * fbm2(x * 0.2, 3)), 4) + 0.3 * (vnoise2(x * vec2(1.4, 3.2)) - 0.5));
    float peek = 0.45 + 0.75 * vnoise2(x * vec2(2.6, 6.5) + 9.0);
    drift *= 1.0 - mid * saturate(max(max(outc * 0.9, tufts * 0.7), ledge * 0.8) * peek * (0.35 + 1.3 * vnoise2(x * 7.3 + 2.0)));
  }
  float a2 = atan(-x.x, -x.y) * 110.0;
  float hl = p.y + 4.5 * (fbm2(x * 0.11 + 41.0, 4) - 0.5) + 3.2 * (fbm2(vec2(a2 * 0.75, p.y * 0.2) + 5.0, 3) - 0.5);
  float high = smoothstep(4.0, 11.0, hl) * farK, gsnow = 0.0, snowShade = 1.0;
  vec3 facet = vec3(0.0);
  if (high > 0.001){
    float rr = length(x), a = atan(x.x, x.y) * 110.0 + 9.0 * (fbm2(x * 0.045, 3) - 0.5);
    float gw = a * 0.55 + 2.2 * fbm2(x * 0.05 + 3.0, 3) + 0.6 * vnoise2(vec2(p.y * 0.12, rr * 0.03));
    vec2 mf = vec2(a, p.y);
    float gully = 1.0 - abs(vnoise2(vec2(gw + 0.9 * (fbm2(mf * 0.45, 3) - 0.5), p.y * 0.045 + 4.0)) * 2.0 - 1.0);
    gully *= 0.55 + 0.45 * smoothstep(0.3, 0.6, fbm2(mf * vec2(0.35, 0.28) + 31.0, 3));
    float lie = ng.y + 0.26 * (fbm2(x * 0.075, 4) - 0.5) + 0.22 * (fbm2(x * 0.33, 4) - 0.5) + 0.16 * (fbm2(x * 1.1, 3) - 0.45)
      + 0.16 * (vnoise2(vec2(p.y * 0.6 + 2.4 * fbm2(x * 0.035, 2), rr * 0.05)) - 0.5) + 0.12 * smoothstep(10.0, 42.0, p.y)
      + 0.3 * (smoothstep(0.62, 0.97, gully) - 0.22);
    lie += 0.3 * (fbm2(mf * 0.85 + 5.0, 4) - 0.5) + 0.18 * (fbm2(mf * vec2(2.6, 3.4) + 17.0, 3) - 0.5);
    float crumb = vnoise2(mf * vec2(2.3, 3.1) + 3.0) * 0.6 + vnoise2(mf * vec2(4.7, 6.3)) * 0.4 - 0.5;
    lie += 0.2 * crumb;
    gsnow = smoothstep(0.54, 0.82, lie) * high * (0.78 + 0.22 * smoothstep(0.35, 0.65, fbm2(mf * vec2(1.3, 0.6) + 3.0, 3)));
    float st = fbm2(vec2(a * 0.055, (p.y + 0.09 * a + 2.2 * fbm2(mf * 0.16, 3) + 0.7 * (vnoise2(mf * 0.8) - 0.5) + 2.4 * (fbm2(mf * vec2(0.42, 0.9) + 7.0, 3) - 0.5)) * 1.05), 4);
    gsnow = max(gsnow, smoothstep(0.57, 0.73, st + 0.09 * (vnoise2(mf * vec2(1.9, 2.6)) - 0.5) + 0.1 * crumb) * smoothstep(0.34, 0.62, fbm2(mf * 0.24 + 9.0, 3)) * 0.42 * high);
    gsnow = max(gsnow, smoothstep(0.6, 0.79, fbm2(mf * vec2(1.1, 1.7) + 21.0, 4)) * smoothstep(0.35, 0.65, fbm2(mf * 0.2, 3)) * 0.75 * high);
    float bed = fbm2(vec2(rr * 0.012 + a * 0.01, p.y * 0.16 + 2.0 * (fbm2(x * 0.06, 3) - 0.5)), 4);
    vec3 rock = mix(vec3(0.07, 0.064, 0.064), vec3(0.26, 0.19, 0.135), smoothstep(0.4, 0.6, bed));
    rock *= mix(1.0, 0.55, smoothstep(0.6, 0.92, gully)) * (0.45 + 1.1 * fbm2(mf * vec2(0.55, 0.9) + 2.0, 4))
      * (1.0 - 0.22 * (1.0 - smoothstep(0.33, 0.43, st))) * (1.0 + 0.2 * smoothstep(0.52, 0.7, st));
    s.albedo = mix(s.albedo, rock, 0.75 * high);
    vec2 fn = vec2(fbm2((mf + vec2(0.4, 0.0)) * 0.55, 4) - fbm2((mf - vec2(0.4, 0.0)) * 0.55, 4),
                   fbm2((mf + vec2(0.0, 0.4)) * 0.55, 4) - fbm2((mf - vec2(0.0, 0.4)) * 0.55, 4));
    vec3 tg = normalize(cross(vec3(0.0, 1.0, 0.0), ng) + vec3(1e-4));
    facet = -(tg * fn.x + vec3(0.0, 1.0, 0.0) * fn.y) * 2.6 * high;
    s.n = normalize(mix(s.n, ng, 0.22 * high) + facet);
    float relief = clamp(-1.3 * fn.x + 0.8 * fn.y - 0.6 * smoothstep(0.55, 0.95, gully) + 0.3, -0.45, 0.45);
    s.albedo *= 1.0 + 0.85 * relief * high;
    gsnow *= 0.86 + 0.28 * fbm2(mf * vec2(0.9, 1.8) + 5.0, 4);
    gsnow *= 1.0 - 0.75 * smoothstep(0.54, 0.68, fbm2(mf * vec2(2.6, 0.75) + vec2(0.9 * fbm2(mf * 0.5, 3), 0.0) + 31.0, 4));
    snowShade = 1.0 + 0.6 * relief;
  }
  drift = saturate(drift + (fbm2(x * vec2(3.5, 9.0), 4) - 0.47) * 1.3 * (1.0 - abs(drift * 2.0 - 1.0)) * step(0.001, drift) * (1.0 - farK));
  drift *= smoothstep(0.02, 0.3, padD + 0.35 * (fbm2(x * 4.0, 3) - 0.45)) * (1.0 - 0.8 * steep);
  drift = mix(drift, gsnow * 0.9, high);
  if (p.z < -110.0 && p.x > 30.0){
    vec3 zq = (p - vec3(44.0, 12.5, -131.0)) / vec3(7.5, 6.5, 8.0);
    float zoo = 1.0 - smoothstep(0.6, 1.25, length(zq) + 0.5 * (vnoise2(x * 0.5 + 3.0) - 0.5));
    if (zoo > 0.0){
      vec2 zm = vec2(atan(x.x, x.y) * 170.0 + 0.45 * p.y, p.y);
      drift = mix(drift, drift * 0.85 * smoothstep(0.44, 0.64, fbm2(zm * vec2(0.6, 0.32) + 7.0, 4)), zoo);
    }
  }
  if (drift > 0.001){
    Surface w = fxGround(MAT_SNOW, p, ng, 1.1, dpdx, dpdy);
    w.albedo *= vec3(0.87, 0.86, 0.87) * (0.86 + 0.28 * fbm2(x * 1.6 + 2.0, 3)) * mix(1.0, snowShade, high);
    w.albedo *= 1.0 - 0.2 * smoothstep(0.44, 0.72, fbm2(x * vec2(0.22, 1.1) + 13.0, 4)) * smoothstep(18.0, 30.0, dist);
    w.n = normalize(mix(w.n, ng, 0.55) + facet * 0.7);
    if (dist > 18.0 && dist < 140.0){
      float e = 0.3;
      vec2 q = x * vec2(0.16, 0.55);
      q.y += 1.6 * (vnoise2(x * 0.09 + 4.0) - 0.5);
      float s0 = vnoise2(q) + 0.45 * vnoise2(q * 2.7 + 9.0);
      vec2 g = vec2(vnoise2(q + vec2(e * 0.16, 0.0)) + 0.45 * vnoise2((q + vec2(e * 0.16, 0.0)) * 2.7 + 9.0),
                    vnoise2(q + vec2(0.0, e * 0.55)) + 0.45 * vnoise2((q + vec2(0.0, e * 0.55)) * 2.7 + 9.0)) - s0;
      w.n = normalize(w.n - vec3(g.x, 0.0, g.y) * (0.45 / e) * smoothstep(18.0, 30.0, dist) * (1.0 - smoothstep(90.0, 140.0, dist)) * (1.0 - smoothstep(0.12, 0.45, fil)));
    }
    if (dist < 30.0){
      float e = clamp(fil * 2.0, 0.025, 0.09), d0 = smDrift(x), r0 = smRipple(x);
      vec2 slope = vec2(smDrift(x + vec2(e, 0.0)) - d0, smDrift(x + vec2(0.0, e)) - d0) * 0.045 / e
        + vec2(smRipple(x + vec2(e, 0.0)) - r0, smRipple(x + vec2(0.0, e)) - r0) * d0 / e;
      w.n = normalize(w.n - vec3(slope.x, 0.0, slope.y) * 0.55);
    }
    w.rough = 0.72;
    float grain = mix(vnoise2(x * 21.0) * 0.6 + vnoise2(x * 53.0) * 0.4, 0.5, smoothstep(0.012, 0.045, fil));
    s = fxLerp(s, w, smoothstep(grain - 0.22, grain + 0.22, drift * 1.44 - 0.22));
    s.n = normalize(s.n);
  }
  if (dist < 24.0){
    float h0 = 0.08 * drift;
    for (int i = 0; i < 3; i++){
      float t = 0.09 * pow(2.6, float(i));
      shade = max(shade, smoothstep(0.002, 0.016, 0.08 * smDrift(x + Lg * t) * step(0.3, padD) - h0 - t * rise) * (1.0 - smoothstep(18.0, 24.0, dist)));
    }
  }
  if (pud > 0.001){
    float cover = 1.0 - drift;
    float white = smoothstep(0.45, 0.75, fbm2(x * vec2(4.0, 9.0) + 2.0, 4));
    s.albedo = mix(s.albedo, mix(vec3(0.02, 0.028, 0.045), vec3(0.4, 0.47, 0.6), white * 0.55), pud * cover);
    s.n = normalize(mix(s.n, ng, pud * cover));
    s.rough = mix(s.rough, mix(0.06, 0.4, white), pud * cover);
    water = max(water, pud * cover * (0.85 - 0.6 * white));
  }
  if (dc < 0.7){
    float bank = smoothstep(0.6, 0.05, dc) * step(0.0, dc);
    s.albedo *= 1.0 - 0.5 * bank;
    s.rough = mix(s.rough, 0.3, bank * 0.7);
    float wet = smoothstep(0.035, -0.02, dc);
    if (wet > 0.001){
      float ice = smoothstep(-0.12 - 0.34 * vnoise2(x * 1.9 + 3.0), -0.03, dc + 0.06 * (vnoise2(x * 11.0) - 0.5));
      ice = max(ice, smoothstep(0.66, 0.72, fbm2(x * vec2(1.4, 0.7) + 19.0, 4)));
      float T = uLandT / 2.5, f0 = fract(T), f1 = fract(T + 0.5), k = abs(2.0 * f0 - 1.0);
      vec2 sc = vec2(9.0, 4.0);
      vec2 a0 = (x - vec2(0.0, 0.5) * (f0 - 0.5)) * sc, a1 = (x - vec2(0.0, 0.5) * (f1 - 0.5)) * sc + 7.3;
      vec2 rip = mix(vec2(vnoise2(a0), vnoise2(a0 + 5.1)), vec2(vnoise2(a1), vnoise2(a1 + 5.1)), k) - 0.5;
      float fz = smoothstep(0.025, 0.1, fil);
      ice = mix(ice, 0.3, fz);
      vec3 rn = normalize(vec3(rip.x * 0.34 * (1.0 - fz), 1.0, rip.y * 0.34 * (1.0 - fz)));
      vec2 swell = vec2(vnoise2(x * vec2(1.1, 2.7) + 3.0), vnoise2(x * vec2(1.1, 2.7) + 11.0)) - 0.5;
      float onIce = ice * smoothstep(0.52, 0.66, fbm2(x * vec2(0.8, 1.6) + 37.0, 4));
      vec3 cracks2 = worley2(x * vec2(2.6, 1.8));
      float crack = 1.0 - smoothstep(0.0, 0.035, cracks2.y - cracks2.x);
      vec3 iceCol = mix(vec3(0.06, 0.09, 0.16), vec3(0.5, 0.58, 0.72), smoothstep(0.42, 0.78, fbm2(x * vec2(4.0, 2.2), 4)));
      iceCol = mix(mix(iceCol, vec3(0.68, 0.74, 0.85), crack * 0.6), vec3(0.24, 0.3, 0.42), fz);
      iceCol = mix(iceCol, vec3(0.52, 0.56, 0.66), onIce);
      s.albedo = mix(s.albedo, mix(vec3(0.008, 0.012, 0.02), iceCol, ice), wet);
      s.n = normalize(mix(s.n, mix(rn, normalize(ng + vec3(rip.x, 0.0, rip.y) * 0.02 + vec3(swell.x, 0.0, swell.y) * 0.09), ice), wet));
      s.rough = mix(s.rough, max(mix(0.03, 0.22 + 0.3 * crack + 0.45 * onIce, ice), 0.32 * fz), wet);
      s.ao = mix(s.ao, 1.0, wet);
      float slush = wet * smoothstep(9.0, 16.0, dist) * smoothstep(0.38, 0.56, fbm2(x * vec2(2.2, 8.5) + 71.0, 3));
      s.albedo = mix(s.albedo, vec3(0.34, 0.4, 0.52), slush * 0.7);
      s.rough = mix(s.rough, 0.55, slush);
      water = max(water, wet * mix(0.92, 0.45 - 0.3 * crack, ice) * (1.0 - onIce));
      water *= 1.0 - 0.85 * slush;
    }
  }
  if (shade > 0.001){
    vec3 m = s.n - L * max(dot(s.n, L), 0.0) * shade * (1.0 - water);
    s.n = normalize(m);
    s.albedo *= mix(vec3(1.0), vec3(0.86, 0.9, 1.0), shade);
  }
  float chipD = padD + 0.1 * max(vnoise2(x * 4.3 + 31.0) - 0.58, 0.0) + 0.014 * (vnoise2(x * 37.0) - 0.5);
  float foot = smoothstep(0.1, 0.0, chipD) * step(0.0, chipD);
  s.albedo *= 1.0 - 0.6 * foot;
  s.ao *= 1.0 - 0.5 * foot;
  float slab = smoothstep(0.006, -0.006, chipD);
  if (slab > 0.001){
    Surface c = fxGround(MAT_CONCRETE, p, ng, 1.25, dpdx, dpdy);
    PadWet w = padWet(x);
    vec2 q = padLocal(x);
    float pfil = max(0.004, fil * 1.6);
    vec2 jq = q + (vec2(vnoise2(x * 2.6), vnoise2(x * 2.6 + 19.0)) - 0.5) * 0.045 + (vec2(vnoise2(x * 17.0), vnoise2(x * 17.0 + 5.0)) - 0.5) * 0.012;
    vec2 j = abs(fract(jq / 1.3 + 0.5) - 0.5) * 1.3;
    float joint = (1.0 - smoothstep(0.004, max(0.014, pfil), min(j.x, j.y))) * (0.45 + 0.55 * smoothstep(0.3, 0.6, vnoise2(x * 3.7 + 41.0)));
    float tone = hashI3(ivec3(ivec2(floor(q / 1.3 + 0.5)), 5)).x;
    vec2 cuv = x / (uMatInfo[MAT_CONCRETE].x * 1.25);
    cuv += hashI3(ivec3(int(floor(vnoise2(cuv * 0.63) * 7.0 + 0.5)), 7, 13)).xy;
    float seam = smoothstep(0.42, 0.5, pvalue(cuv, 5, 53u));
    if (seam > 0.0) seam *= c.height < 0.62 ? smoothstep(0.05, 0.02, pcell(pwarp(cuv, 7, 0.05, 41u), 3, 47u, 1.0).w) : 0.0;
    float pits = max(smoothstep(0.52, 0.68, vnoise2(x * 1.9 + 23.0)), seam), hole = smoothstep(0.42, 0.3, c.height) * (1.0 - pits);
    c.n = normalize(mix(c.n, ng, mix(0.95, 0.62, pits)));
    c.albedo *= 1.0 + 1.0 * hole;
    c.ao = mix(c.ao, 1.0, 0.8 * hole);
    c.albedo = mix(c.albedo, vec3(dot(c.albedo, vec3(0.333))), 0.2);
    c.albedo *= (0.34 + 0.22 * tone) * (0.68 + 0.64 * fbm2(x * 1.15 + 4.0, 4));
    float slabGrain = vnoise2(x * 73.0) * 0.6 + vnoise2(x * 29.0 + 5.0) * 0.4, grainZ = vnoise2(x * 73.0 + 31.0) * 0.6 + vnoise2(x * 29.0 + 47.0) * 0.4;
    float close = 1.0 - smoothstep(0.0045, 0.011, fil);
    if (close > 0.0){
      slabGrain = mix(slabGrain, vnoise2(x * 190.0 + 11.0), 0.85 * close);
      grainZ = mix(grainZ, vnoise2(x * 190.0 + 37.0), 0.85 * close);
    }
    float gritty = 1.0 - smoothstep(0.012, 0.04, fil);
    c.albedo *= mix(1.0, 0.66 + 0.68 * slabGrain, gritty);
    c.n = normalize(c.n + vec3(slabGrain - 0.5, 0.0, grainZ - 0.5) * 0.16 * gritty);
    c.albedo *= 1.0 - 0.5 * smoothstep(0.63, 0.76, fbm2(x * 2.1 + 7.0, 4) + 0.16 * (fbm2(x * 17.0 + 3.0, 3) - 0.5)) * (0.45 + 1.1 * slabGrain);
    vec2 sk = q - vec2(3.4, -2.6);
    float swing = abs(abs(dot(sk, vec2(0.83, 0.56)) + (vnoise2(x * 2.0) - 0.5) * 0.2) - 0.42);
    c.albedo *= 1.0 - 0.4 * smoothstep(0.07, 0.02, swing) * smoothstep(0.35, 0.7, fbm2(x * 7.0, 3)) * smoothstep(1.7, 0.9, abs(dot(sk, vec2(-0.56, 0.83)) - 2.6));
    vec2 sp0 = x * 2.6 + vec2(vnoise2(x * 11.0), vnoise2(x * 11.0 + 4.0)) * 0.55 + 41.0;
    float spv = fbm2(sp0, 4);
    float sfade = 1.0 - smoothstep(0.015, 0.05, fil);
    float spall = smoothstep(0.668, 0.682, spv) * mix(0.5, 1.0, sfade);
    if (spv > 0.63 && sfade > 0.0){
      float e = 0.02;
      vec2 gr = vec2(fbm2(sp0 + vec2(e * 2.6, 0.0), 4) - spv, fbm2(sp0 + vec2(0.0, e * 2.6), 4) - spv) / e;
      float rim = smoothstep(0.645, 0.668, spv) * (1.0 - smoothstep(0.682, 0.71, spv));
      c.n = normalize(c.n + vec3(gr.x, 0.0, gr.y) * rim * 0.12 * sfade);
    }
    float agg = vnoise2(x * 55.0) * 0.65 + vnoise2(x * 131.0) * 0.35;
    c.albedo *= mix(1.0, 0.55 + 0.45 * agg, spall);
    c.n = normalize(c.n + vec3(agg - 0.5, 0.0, vnoise2(x * 55.0 + 9.0) - 0.5) * 0.45 * spall * sfade);
    c.ao *= 1.0 - 0.3 * spall;
    c.albedo *= (1.0 - 0.65 * joint) * (1.0 - 0.45 * w.crack);
    c.ao *= 1.0 - 0.5 * joint;
    float edge = smoothstep(-0.09, -0.05, padD);
    c.albedo *= mix(1.0 - 0.5 * w.damp * (0.6 + 0.8 * slabGrain), 0.3, w.puddle);
    float wetPaint = 1.0 - 0.3 * w.puddle - 0.1 * w.damp;
    float grain = (0.75 + 0.5 * c.height) * (0.8 + 0.4 * vnoise2(x * 47.0)) * (1.0 - 0.5 * w.crack) * (1.0 - joint * 0.6);
    vec3 paintCol = vec3(0.98, 0.52, 0.008) * (0.72 + 0.5 * fbm2(x * 4.3 + 7.0, 4)) * (1.0 - 0.3 * smoothstep(0.55, 0.75, fbm2(x * vec2(1.6, 7.0) + 3.0, 3)));
    c.albedo = mix(c.albedo, paintCol * grain * wetPaint, w.paintW * (1.0 - spall) * 0.95);
    float onBorder = step(abs(max(abs(q.x), abs(q.y)) - (uPad.z - 0.2)), 0.08);
    c.albedo = mix(c.albedo, mix(vec3(0.96, 0.54, 0.008), vec3(0.74, 0.72, 0.64), onBorder) * grain * wetPaint, w.paintY);
    c.rough = mix(mix(c.rough, 0.5, w.damp), 0.86, w.puddle);
    c.albedo *= 1.0 - 0.14 * smoothstep(0.02, 0.3, w.puddle) * (1.0 - smoothstep(0.3, 0.8, w.puddle));
    c.rough = mix(c.rough, 0.7, max(w.paintW, w.paintY) * (1.0 - w.puddle));
    c.rough = mix(c.rough, 0.78, edge);
    c.n = normalize(mix(c.n, ng, max(w.puddle * 0.97, w.damp * 0.45)));
    vec2 fw0 = x + 0.03 * vec2(vnoise2(x * 9.0), vnoise2(x * 9.0 + 5.0));
    float cry = 0.45;
    if (w.frost > 0.001){
      vec3 wv = worley2(fw0 * 15.0);
      vec2 u1 = rot2(wv.z * 6.2832) * (fw0 * 15.0);
      float n1 = 1.0 - abs(vnoise2(u1 * vec2(1.3, 8.0)) * 2.0 - 1.0);
      vec3 wv2 = worley2(fw0 * 37.0 + 13.0);
      vec2 u2 = rot2(wv2.z * 6.2832) * (fw0 * 37.0);
      float n2 = 1.0 - abs(vnoise2(u2 * vec2(1.2, 7.0)) * 2.0 - 1.0);
      float needles = n1 * n1 * n1 * 0.62 + n2 * n2 * n2 * 0.38 + 0.09 * smoothstep(0.35, 0.7, vnoise2(fw0 * 55.0));
      cry = mix(needles, 0.42 + 0.3 * (fbm2(x * 4.0 + 51.0, 3) - 0.45), smoothstep(0.0035, 0.013, fil));
    }
    float fr = saturate(smoothstep(0.05, 0.95, w.frost * 1.25 + (cry - 0.45) * 0.45 * smoothstep(0.0, 0.3, w.frost)));
    c.albedo = mix(c.albedo, vec3(0.6, 0.585, 0.61) * (0.8 + 0.42 * cry), fr * 0.9);
    c.rough = mix(c.rough, 0.55, fr);
    {
      float fe = 0.13 * smoothstep(-0.9, 0.0, max(abs(q.x), abs(q.y)) - uPad.z);
      float r1 = fbm2(x * 3.3 + 17.0, 4) + fe, r2 = fbm2((x + vec2(-0.232, -0.973) * 0.024) * 3.3 + 17.0, 4) + fe;
      float crust = (1.0 - w.puddle) * (1.0 - 0.75 * w.damp) * (1.0 - 0.65 * max(w.paintW, w.paintY)) * (1.0 - w.clear);
      c.albedo *= 1.0 + 0.45 * fr * clamp((r1 - r2) * 14.0, 0.0, 1.0);
      c.albedo *= 1.0 - vec3(0.5, 0.45, 0.32) * crust * (1.0 - fr) * smoothstep(0.003, 0.028, r2 - r1) * smoothstep(0.52, 0.62, r2);
    }
    c.n = normalize(c.n + vec3(vnoise2(x * 48.0) - 0.5, 0.0, vnoise2(x * 48.0 + 7.0) - 0.5) * 0.16 * fr * (1.0 - smoothstep(0.004, 0.012, fil)));
    float blow = smoothstep(-0.55, -0.03, padD) * smoothstep(-1.5, -2.45, q.x) * smoothstep(0.45, 0.72, smDriftRaw(x * vec2(1.3, 1.6) + 5.0))
      * (1.0 - 0.75 * w.paintY);
    c.albedo = mix(c.albedo, vec3(0.63, 0.63, 0.67) * (0.85 + 0.3 * vnoise2(x * vec2(8.0, 30.0))), blow);
    c.rough = mix(c.rough, 0.65, blow);
    c.n = normalize(mix(c.n, ng, blow));
    float lamp = 10.0;
    float hs = uPad.z - 0.09;
    for (int k = 0; k < 3; k++){
      float f = -hs + float(k) * (2.0 * hs / 3.0);
      lamp = min(lamp, min(min(length(q - vec2(f, hs)), length(q - vec2(hs, -f))), min(length(q - vec2(-f, -hs)), length(q - vec2(-hs, f)))));
    }
    float stain = smoothstep(0.17, 0.07, lamp + 0.05 * (vnoise2(x * 30.0) - 0.5));
    c.albedo = mix(c.albedo, c.albedo * vec3(0.9, 0.55, 0.35), stain * 0.7);
    c.albedo *= 1.0 - 0.6 * smoothstep(0.1, 0.05, lamp);
    c.ao *= 1.0 - 0.4 * smoothstep(0.12, 0.05, lamp);
    float arris = smoothstep(-0.075, -0.04, chipD) * smoothstep(-0.012, -0.03, chipD);
    c.albedo *= 1.0 + 0.9 * arris * (0.5 + vnoise2(x * 37.0));
    c.n = normalize(c.n + vec3(agg - 0.5, 0.0, vnoise2(x * 55.0 + 9.0) - 0.5) * 0.16 * arris * sfade);
    float side = smoothstep(-0.028, -0.012, chipD);
    c.albedo *= 1.0 - 0.8 * side;
    c.ao *= 1.0 - 0.45 * side;
    s = fxLerp(s, c, slab);
    water *= 1.0 - slab;
  }
  s.height = mix(max(s.height, 0.05), -0.012, water);
  return s;
}`;

  const GROUNDMOD = `
uniform vec4 uNoz[3], uCanP[3];
uniform vec3 uPigA, uPigB;
uniform sampler2D uSetShadow;
uniform vec4 uShadowArea;
uniform float uTime;
float setShadow(vec3 p){
  vec2 su = (p.xz - uShadowArea.xy) / uShadowArea.zw;
  if (p.y > 0.08 || any(lessThan(su, vec2(0.0))) || any(greaterThan(su, vec2(1.0)))) return 1.0;
  return textureLod(uSetShadow, su, 0.0).r;
}
float fxGroundShadow(vec3 p){ return mix(0.12, 1.0, setShadow(p)); }
void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){
  vec2 x = p.xz;
  if (p.y > 0.06) return;
  float grow = smoothstep(0.35, 4.0, uTime) * (1.0 - smoothstep(8.75, 9.97, uTime));
  vec2 rel = x - vec2(4.2, -10.1);
  float r = length(rel);
  float scour = smoothstep(0.0, 1.6, uTime - ${WASH_ON[0].toFixed(3)} - (r - 10.0) / 12.0) * (1.0 - smoothstep(9.35, 9.95, uTime)) * smoothstep(15.0, 8.0, r);
  if (scour > 0.001){
    float a = atan(rel.y, rel.x);
    scour *= smoothstep(0.32, 0.68, vnoise2(vec2(a * 14.0, r * 0.45)) + 0.35 * (vnoise2(x * 2.3) - 0.5));
    float white = smoothstep(0.2, 0.45, dot(s.albedo, vec3(0.333))) * scour;
    s.albedo *= 1.0 - 0.36 * white;
    s.rough *= 1.0 - 0.3 * white;
  }
  for (int i = 0; i < 2; i++){
    vec3 pig = i == 0 ? uPigA : uPigB;
    vec2 w0 = x - uCanP[i].xz;
    vec2 d = (x - uNoz[i].xz - vec2(-0.32, -0.02)) * vec2(0.75, 1.3);
    float rr = length(d) + (vnoise2(x * 8.0 + float(i) * 5.0) - 0.5) * 0.35 + (vnoise2(x * 23.0) - 0.5) * 0.1;
    float grain = smoothstep(0.42, 0.72, vnoise2(x * 57.0 + float(i) * 9.0));
    float dye = smoothstep(0.85, 0.1, rr) * smoothstep(0.34, 0.62, fbm2(x * 11.0 + float(i) * 3.0, 4)) * (0.45 + 0.75 * grain);
    vec2 w = x - uNoz[i].xz;
    float along = -w.x - 0.1 * w.y;
    float side = w.y - 0.1 * along + (vnoise2(x * 5.0 + 3.0) - 0.5) * 0.14;
    float wid = 0.07 + 0.17 * max(along, 0.0);
    float streak = smoothstep(-0.04, 0.2, along) * smoothstep(1.8, 0.5, along) * exp(-side * side / (wid * wid))
      * smoothstep(0.32, 0.7, fbm2(vec2(along * 5.0, side * 22.0) + float(i) * 7.0, 4)) * (0.45 + 0.75 * grain);
    s.albedo = mix(s.albedo, pig * 0.6 + vec3(0.012), dye * 0.82 * grow);
    float foot = smoothstep(0.3, 0.07, length(w0) + (vnoise2(x * 31.0 + float(i)) - 0.5) * 0.16) * smoothstep(0.38, 0.62, fbm2(x * 24.0 + 5.0, 3));
    s.albedo = mix(s.albedo, pig * 0.85 + vec3(0.02), foot * grow);
    s.albedo = mix(s.albedo, pig * 0.12 + vec3(0.01), streak * 0.75 * grow);
    vec2 hd = normalize(uNoz[i].xz - vec2(4.2, -10.1));
    vec2 wf = normalize(vec2(hd.x - ${SWIRL.toFixed(3)} * hd.y, hd.y + ${SWIRL.toFixed(3)} * hd.x) - vec2(0.3, 0.0));
    vec2 wq = x - uNoz[i].xz;
    float a1 = dot(wq, wf), b1 = dot(wq, vec2(-wf.y, wf.x)) + (vnoise2(x * 2.7 + float(i) * 9.0) - 0.5) * 0.35 * a1;
    float wide = 0.16 + 0.2 * max(a1, 0.0);
    float fan = smoothstep(0.15, 0.7, a1) * smoothstep(4.2, 1.7, a1) * exp(-b1 * b1 / (wide * wide))
      * smoothstep(0.34, 0.72, fbm2(vec2(a1 * 3.0, b1 * 14.0) + float(i) * 13.0, 4) + 0.18 * (vnoise2(x * 37.0) - 0.5))
      * smoothstep(5.2, 7.6, uTime) * (1.0 - smoothstep(8.75, 9.97, uTime));
    s.albedo = mix(s.albedo, pig * 0.85 + vec3(0.015), saturate(fan * (0.3 + 0.55 * smoothstep(0.16, 0.45, dot(s.albedo, vec3(0.333))))));
    vec2 b = x - uCanP[i].xz - vec2(-0.03, 0.0);
    float burn = smoothstep(0.1, 0.025, length(b * vec2(1.0, 1.4)) + (vnoise2(x * 17.0) - 0.5) * 0.1);
    s.albedo *= 1.0 - 0.7 * burn;
    s.ao *= 1.0 - 0.4 * smoothstep(0.1, 0.02, length(b));
  }
}`;

  const SETLIB = `
#include <common>
#include <noise>
#include <color>
#include <sdf>
#include <pbr>
#include <domain>
#include <atmos>
${OPTICS}
${ATLAS}
uniform float uTime, uNoiseFrame, uLite, uWashS, uRotor;
uniform vec3 uSunDir, uSunE, uSunSmoke, uSkyAmb;
uniform vec4 uNoz[3];
uniform vec4 uCanP[3];
uniform vec4 uCanA[3];
uniform vec4 uHeli;
uniform mat3 uHeliRot;
uniform vec4 uSock;
uniform float uSockW;
uniform vec3 uBankA, uBankB;
uniform vec3 uSwept;
uniform vec3 uSpotPos, uSpotDir, uSpotCol, uHeadPos, uHeadDir, uHeadCol;
uniform sampler2D uScal, uEnv, uLightRGB, uRadS;
uniform ivec3 uNf, uNL, uNR;
uniform ivec2 uTilef, uTileL, uTileR;
uniform vec4 uShadowArea;
${PADMAP}
const vec3 SOCK = vec3(${SOCK.join(', ')});
const vec3 CHUNK = vec3(${CHUNK.join(', ')});
const vec3 LEVER0 = vec3(${LEVER0.join(', ')});
const vec3 LEVER1 = vec3(${LEVER1.join(', ')});
const vec3 FILL_DIR = vec3(0.0, 0.914, 0.406);
const vec3 FILL_E = vec3(0.11, 0.135, 0.23);
const float CAN_S = ${CAN_S.toFixed(3)};

mat2 yaw2(float a){ return mat2(cos(a), -sin(a), sin(a), cos(a)); }
float sdBox2(vec2 p, vec2 b){ vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float sdEllipsoid(vec3 p, vec3 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / max(k1, 1e-5); }
float sdCone2(vec3 p, vec3 a, vec3 b, float r1, float r2){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - mix(r1, r2, h); }
float spotAt(vec3 p, vec3 sp, vec3 sd, float cosO, float cosI){
  vec3 d = p - sp; float l = length(d);
  return smoothstep(cosO, cosI, dot(d / l, sd)) / (1.0 + l * l * 0.012);
}
vec3 skyGradient(vec3 rd){ return fxSkyBase(rd); }
vec3 sky(vec3 rd, float disc){ return fxSky(rd); }
vec3 shadeOf(sampler2D light, vec3 p){
  vec2 h = boxHit(p, uSunDir, uDomMin, uDomMin + uDomSize);
  float t0 = max(h.x, 0.0);
  if (h.y <= t0) return vec3(1.0);
  vec3 u = (p + uSunDir * (t0 + 0.04) - uDomMin) / uDomSize;
  vec3 od = max(atlas3(light, u, uNL, uTileL).rgb - mix(0.2, 0.7, uWashS), 0.0) * 1.15;
  if (uWashS > 0.01){
    vec2 rel = p.xz - uHeli.xz;
    float r = length(rel), a = atan(rel.y, rel.x);
    float gap = smoothstep(0.34, 0.64, vnoise2(vec2((r - uTime * 4.2) * 1.2, a * r * 2.4)));
    od *= mix(1.0, 0.3 + 1.25 * gap, uWashS);
  }
  return exp(-od * smoothstep(0.0, 0.9, h.y - t0));
}
vec3 sunThroughSmoke(vec3 p){ return shadeOf(uLightRGB, p); }
vec3 smokeBounce(vec3 p){
  vec3 u = (p - uDomMin) / uDomSize;
  float inside = smoothstep(-0.25, 0.05, u.x) * smoothstep(1.25, 0.95, u.x) * smoothstep(-0.25, 0.05, u.z) * smoothstep(1.25, 0.95, u.z);
  return atlas3(uRadS, clamp(u, 0.0, 1.0), uNR, uTileR).rgb * inside;
}
vec4 smokeAlong(vec3 ro, vec3 rd, int steps, out vec3 Tout){
  Tout = vec3(1.0);
  vec2 h = boxHit(ro, rd, uDomMin, uDomMin + uDomSize);
  float t0 = max(h.x, 0.0), t1 = h.y;
  if (t1 <= t0) return vec4(0.0);
  float ds = (t1 - t0) / float(steps);
  float j = fract((uLite > 0.5 ? ign(gl_FragCoord.xy) : hash12(gl_FragCoord.xy + 91.0)) + 0.618034 * uNoiseFrame);
  vec3 col = vec3(0.0), T = vec3(1.0);
  vec3 drift = vec3(-1.2, 0.3, -0.15) * uTime + uSwept;
  for (int i = 0; i < 40; i++){
    if (i >= steps) break;
    vec3 q = ro + rd * (t0 + (float(i) + j) * ds);
    vec3 u = (q - uDomMin) / uDomSize;
    vec4 s = atlas3(uScal, u, uNf, uTilef);
    float fade = domainFade(u);
    vec4 ev = atlas3(uEnv, u, uNR, uTileR);
    float nz = vnoise((q - drift) * 5.0) * 0.65 + vnoise((q - drift) * 12.0) * 0.35;
    float d = bodyDensity(s.z * fade, ev.r * fade, smoothstep(0.28, 0.72, nz));
    vec3 em = vec3(1.0, 0.45, 0.1) * s.w * 30.0;
    if (d < 0.002 && s.w < 0.02) continue;
    vec3 alb = pigment(tealShare(s, ev));
    float sig = uK * d;
    vec3 od = atlas3(uLightRGB, u, uNL, uTileL).rgb;
    vec3 hue = alb / max(maxc(alb), 1e-3);
    vec3 Ls = alb * (uSunSmoke * 0.82 * (0.26 * hue * exp(-od * 0.3) + 0.05 * hue * sqrt(hue) * exp(-od * 0.08) + 0.3 * exp(-od)) * (0.65 + 0.7 * nz) + uSkyAmb * 1.6);
    vec3 sigT = max(sig * extTint(alb), vec3(1e-4));
    vec3 tr = exp(-sigT * ds);
    col += T * (Ls * sig + em) * (1.0 - tr) / sigT;
    T *= tr;
    if (max(T.r, max(T.g, T.b)) < 0.02) break;
  }
  Tout = T;
  return vec4(col, 1.0);
}
vec2 sdHeli(vec3 p){
  vec3 c = p - vec3(1.05, -0.05, 0.0);
  c.y += 0.05 * sq(max(c.x - 0.6, 0.0));
  float d = smin(sdEllipsoid(c, vec3(1.52, 0.85, 0.82)), sdRoundBox(p - vec3(-0.08, 0.02, 0.0), vec3(1.0, 0.8, 0.8), 0.36), 0.36);
  d = max(d, -p.y - 0.83);
  d = max(d, dot(p - vec3(-0.72, -0.72, 0.0), vec3(-0.57, -0.82, 0.0)));
  float cowl = sdRoundBox(p - vec3(-0.55, 0.91, 0.0), vec3(0.92, 0.21, 0.46), 0.18);
  cowl = max(cowl, dot(p - vec3(-1.25, 1.02, 0.0), vec3(-0.5, 0.866, 0.0)));
  cowl = min(cowl, sdRoundBox(vec3(p.x - 0.28, p.y - 0.95, abs(p.z) - 0.27), vec3(0.2, 0.1, 0.1), 0.07));
  d = smin(d, cowl, 0.1);
  d = smin(d, sdCone2(p, vec3(-1.05, 0.34, 0.0), vec3(-5.75, 0.72, 0.0), 0.37, 0.115), 0.2);
  float mat = 0.0;
  vec3 f = p - vec3(-5.68, 1.36, 0.0); f.x += f.y * 0.5;
  float fin = sdRoundBox(f, vec3(0.3 - 0.1 * saturate(f.y / 0.74), 0.74, 0.032), 0.028);
  vec3 v = p - vec3(-5.52, 0.34, 0.0); v.x -= v.y * 0.6;
  fin = min(fin, sdRoundBox(v, vec3(0.22, 0.32, 0.028), 0.02));
  fin = min(fin, sdRoundBox(p - vec3(-4.02, 0.6, 0.0), vec3(0.23, 0.026, 1.12), 0.018));
  fin = min(fin, sdRoundBox(vec3(p.x + 4.06, p.y - 0.68, abs(p.z) - 1.12), vec3(0.2, 0.3, 0.022), 0.02));
  if (fin < d){ d = fin; mat = 1.0; }
  float ex = sdCapsule(p, vec3(-1.3, 1.02, 0.17), vec3(-1.95, 1.12, 0.17), 0.15);
  ex = max(ex, -sdCapsule(p, vec3(-1.75, 1.09, 0.17), vec3(-2.3, 1.18, 0.17), 0.11));
  float mast = sdCylinder(p - vec3(0.05, 1.36, 0.0), 0.085, 0.3);
  mast = min(mast, sdCylinder(p - vec3(0.05, 1.43, 0.0), 0.19, 0.022) - 0.01);
  mast = min(mast, sdEllipsoid(p - vec3(0.05, 1.68, 0.0), vec3(0.2, 0.065, 0.2)));
  mast = min(mast, sdCylinder(p - vec3(0.05, 1.52, 0.0), 0.17, 0.016) - 0.006);
  mast = min(mast, sdCapsule(vec3(abs(p.x - 0.05), p.y, abs(p.z)), vec3(0.14, 1.52, 0.06), vec3(0.11, 1.67, 0.05), 0.014));
  mast = min(mast, ex);
  vec3 q = vec3(p.x, p.y, abs(p.z));
  float sk = sdCapsule(q, vec3(-1.22, -1.52, 1.02), vec3(1.72, -1.52, 1.02), 0.048);
  sk = min(sk, sdCapsule(q, vec3(1.72, -1.52, 1.02), vec3(2.14, -1.31, 1.02), 0.044));
  sk = min(sk, sdCapsule(q, vec3(1.06, -1.52, 1.02), vec3(0.92, -0.8, 0.42), 0.043));
  sk = min(sk, sdCapsule(q, vec3(-0.55, -1.52, 1.02), vec3(-0.46, -0.8, 0.42), 0.043));
  sk = min(sk, sdCapsule(q, vec3(-0.42, -1.06, 0.9), vec3(1.0, -1.06, 0.9), 0.022));
  sk = min(sk, sdCapsule(q, vec3(-0.2, -1.06, 0.9), vec3(-0.2, -0.78, 0.66), 0.016));
  sk = min(sk, sdCapsule(q, vec3(0.78, -1.06, 0.9), vec3(0.78, -0.78, 0.66), 0.016));
  sk = min(sk, sdCapsule(p, vec3(-5.52, 0.5, 0.0), vec3(-5.98, 0.16, 0.0), 0.022));
  vec3 an = p - vec3(-2.62, 0.79, 0.0); an.x += an.y * 0.6;
  sk = min(sk, sdRoundBox(an, vec3(0.085, 0.11, 0.004), 0.006));
  sk = min(sk, sdCapsule(p, vec3(-3.3, 0.4, 0.0), vec3(-3.62, -0.04, 0.0), 0.011));
  sk = min(sk, sdCapsule(p, vec3(1.45, 0.6, 0.0), vec3(1.98, 0.98, 0.0), 0.016));
  sk = min(sk, sdCapsule(p, vec3(1.72, -0.82, 0.0), vec3(2.08, -1.06, 0.0), 0.014));
  mast = min(mast, sk);
  mast = min(mast, sdCapsule(p, vec3(-5.75, 0.82, 0.0), vec3(-5.75, 0.82, 0.3), 0.075));
  mast = min(mast, sdCapsule(p, vec3(2.45, -0.14, 0.0), vec3(2.86, -0.1, 0.0), 0.016));
  if (mast < d){ d = mast; mat = 2.0; }
  float lamp = length(p - vec3(1.86, -0.76, 0.0)) - 0.095;
  if (lamp < d){ d = lamp; mat = 3.0; }
  return vec2(d, mat);
}
float traceHeli(vec3 ro, vec3 rd, float tmax, out float tHit, out vec3 lp){
  vec3 o = uHeliRot * (ro - uHeli.xyz) / uHeli.w;
  vec3 d = uHeliRot * rd;
  vec3 oc = o - vec3(-1.6, 0.1, 0.0);
  float b = dot(oc, d), c = dot(oc, oc) - 27.5;
  float h = b * b - c;
  tHit = 1e9; lp = vec3(0.0);
  if (h < 0.0) return 0.0;
  h = sqrt(h);
  float t = max(-b - h, 0.0), t1 = min(-b + h, tmax / uHeli.w);
  float px = 1.6 / uViewport.y;
  float cover = 0.0;
  for (int i = 0; i < 90; i++){
    if (t > t1) break;
    vec3 q = o + d * t;
    float dd = sdHeli(q).x;
    float fp = px * t;
    float cv = saturate(0.5 - dd / fp);
    if (cv > cover){ cover = cv; lp = q; tHit = t * uHeli.w; }
    if (dd < 0.2 * fp){ cover = 1.0; lp = q; tHit = t * uHeli.w; break; }
    t += max(dd * 0.85, fp * 0.45);
  }
  return cover;
}
vec3 heliNormal(vec3 p){
  const vec2 k = vec2(1.0, -1.0);
  const float e = 0.006;
  return normalize(k.xyy * sdHeli(p + k.xyy * e).x + k.yyx * sdHeli(p + k.yyx * e).x +
                   k.yxy * sdHeli(p + k.yxy * e).x + k.xxx * sdHeli(p + k.xxx * e).x);
}
float rrect(vec2 p, vec2 c, vec2 h, float r){ return sdBox2(p - c, h - r) - r; }
const int REG[42] = int[](30, 17, 17, 30, 20, 18, 17,  15, 16, 16, 14, 1, 1, 30,  14, 17, 17, 17, 21, 18, 13,
  0, 0, 0, 0, 0, 0, 0,  14, 17, 19, 21, 25, 17, 14,  31, 1, 2, 4, 8, 8, 8);
float regBit(vec2 q){
  if (q.x < 0.0 || q.x >= 35.0 || q.y < 0.0 || q.y >= 7.0) return 0.0;
  int c = int(q.x) / 6, col = int(q.x) - c * 6;
  if (col > 4) return 0.0;
  return float((REG[c * 7 + 6 - int(q.y)] >> (4 - col)) & 1);
}
vec3 heliShade(vec3 lp, vec3 rd){
  vec2 h = sdHeli(lp);
  vec3 nl = heliNormal(lp);
  vec3 n = transpose(uHeliRot) * nl;
  vec3 wp = transpose(uHeliRot) * (lp * uHeli.w) + uHeli.xyz;
  vec3 v = -rd;
  float fw = max(0.008, length(wp - uCamPos) * 1.3 / uViewport.y / uHeli.w);
  vec3 albedo = vec3(0.035, 0.038, 0.045);
  float rough = 0.45, glass = 0.0, paneSeal = 1.0;
  if (h.y < 1.5){
    albedo = vec3(0.34, 0.34, 0.33);
    float line = lp.y + 0.16 - 0.09 * max(-lp.x - 0.8, 0.0);
    float band = smoothstep(0.15 + fw, 0.15 - fw, abs(line));
    float pin = smoothstep(0.035 + fw, 0.035 - fw, abs(line + 0.25));
    vec3 orange = vec3(0.72, 0.15, 0.012);
    float onBand = max(band, pin) * step(h.y, 0.5), worn = 1.0 - 0.65 * onBand;
    albedo = mix(albedo, orange, onBand);
    if (h.y > 0.5) albedo = mix(vec3(0.34), orange, step(0.62, lp.y));
    albedo = mix(albedo, vec3(0.05, 0.055, 0.062), smoothstep(-0.52 + fw, -0.52 - fw, lp.y) * step(-1.6, lp.x));
    albedo = mix(albedo, vec3(0.07, 0.075, 0.085), smoothstep(0.86 - fw, 0.86 + fw, lp.y) * step(-1.7, lp.x) * step(lp.x, 0.6) * step(h.y, 0.5));
    float seam = smoothstep(fw * 1.2, 0.0, abs(rrect(lp.xy, vec2(0.66, -0.05), vec2(0.44, 0.72), 0.2)));
    seam = max(seam, smoothstep(fw * 1.2, 0.0, abs(rrect(lp.xy, vec2(-0.3, -0.05), vec2(0.46, 0.68), 0.16))));
    seam = max(seam, 0.4 * smoothstep(fw, 0.0, abs(fract(lp.x * 0.62 + 0.5) - 0.5) / 0.62) * step(lp.x, -1.4));
    albedo *= 1.0 - 0.7 * seam * step(0.5, abs(lp.z) + step(lp.x, -1.4));
    float near = 1.0 - smoothstep(0.0085, 0.013, fw);
    vec2 rg = vec2(abs(fract(lp.x * 1.7 + 0.5) - 0.5) / 1.7, abs(fract(lp.x * 17.0) - 0.5) / 17.0);
    vec2 rh = vec2(abs(fract(lp.y * 2.3 + 0.5) - 0.5) / 2.3, abs(fract(lp.y * 17.0) - 0.5) / 17.0);
    float rivet = max(smoothstep(fw * 1.6, fw * 0.4, length(vec2(rg.x - 0.028, rg.y))), smoothstep(fw * 1.6, fw * 0.4, length(vec2(rh.x - 0.028, abs(fract(lp.x * 17.0) - 0.5) / 17.0))));
    albedo *= 1.0 - 0.45 * rivet * near;
    float frames = smoothstep(fw * 1.3, 0.0, rg.x) * step(0.5, abs(lp.x + 0.2) - 0.4);
    albedo *= 1.0 - mix(0.4, 0.14, smoothstep(-1.2, -1.8, lp.x)) * frames;
    if (h.y < 0.5 && lp.x < -2.2 && lp.x > -3.7 && abs(lp.z) > 0.1){
      vec2 tq = vec2((lp.x + 2.95) * sign(lp.z), lp.y - (0.34 + (-lp.x - 1.05) * 0.081)) / 0.03 + vec2(17.5, 3.5);
      float e = 0.3 * fw / 0.03;
      float ink = 0.25 * (regBit(tq + vec2(e, e)) + regBit(tq + vec2(-e, e)) + regBit(tq + vec2(e, -e)) + regBit(tq - vec2(e, e)));
      albedo = mix(albedo, vec3(0.012, 0.018, 0.05), ink);
    }
    float soot = smoothstep(-1.7, -2.3, lp.x) * smoothstep(-5.9, -2.6, lp.x) * smoothstep(0.25, 0.75, lp.y) * smoothstep(-0.1, 0.12, lp.z + 0.1);
    soot *= 0.6 + 0.5 * vnoise(lp * vec3(2.0, 4.0, 4.0));
    albedo = mix(albedo, vec3(0.025, 0.022, 0.02), saturate(soot) * 0.8);
    vec3 gs = lp.x < -1.1 ? vec3(2.4, 5.0, 5.0) : vec3(5.0, 2.6, 5.0);
    float speck = mix(0.5, vnoise(lp * 23.0), 1.0 - smoothstep(0.012, 0.022, fw));
    float grime = smoothstep(0.52, 0.86, vnoise(lp * gs) * 0.75 + speck * 0.25);
    grime = saturate(grime + 0.5 * smoothstep(-0.1, -0.7, lp.y));
    albedo *= 1.0 - 0.11 * grime * worn;
    rough = mix(0.26, 0.6, saturate(grime + soot));
    albedo *= 1.0 + 0.3 * worn * (vnoise(lp * vec3(4.0, 5.5, 4.0)) - 0.5);
    albedo = mix(albedo, vec3(dot(albedo, vec3(0.4, 0.45, 0.15))) * 1.05, 0.3 * worn * worn * smoothstep(0.45, 0.72, vnoise(lp * 2.7 + 13.0)));
    albedo *= 1.0 - 0.2 * worn * worn * smoothstep(0.56, 0.74, vnoise(lp * vec3(2.6, 3.4, 2.6) + 5.0));
    float splash = smoothstep(-0.32, -0.56, lp.y + 0.24 * (vnoise(lp * 6.0) - 0.5) + 0.12 * (vnoise(lp * 15.0) - 0.5));
    albedo = mix(albedo, vec3(0.085, 0.068, 0.052), 0.65 * splash * step(-1.7, lp.x));
    float runs = smoothstep(0.56, 0.8, vnoise(vec3(lp.x * 13.0, lp.y * 1.4, lp.z * 13.0))) * smoothstep(0.08, -0.3, lp.y) * smoothstep(-0.75, -0.45, lp.y)
      + smoothstep(0.6, 0.82, vnoise(vec3(lp.x * 11.0 + 3.0, lp.y * 2.2, lp.z * 11.0))) * smoothstep(0.02, -0.04, lp.y + 0.02) * step(lp.x, -1.4);
    albedo *= 1.0 - 0.48 * min(runs, 1.0) * (1.0 - smoothstep(0.022, 0.034, fw));
    albedo *= 1.0 - 0.34 * smoothstep(0.38, 0.72, vnoise(vec3(lp.x * 2.2, lp.y * 4.0, lp.z * 3.0) + 7.0)) * smoothstep(-1.2, -2.0, lp.x) * smoothstep(0.1, 0.55, lp.y);
    vec3 sheet = hashI3(ivec3(floor(lp * vec3(1.55, 2.6, 1.55) + vec3(0.3, 0.4, 0.2))) + 97);
    albedo *= 1.0 - worn * (0.1 - 0.18 * sheet.x);
    rough = clamp(rough + 0.2 * (sheet.y - 0.5), 0.2, 0.65);
    float drip = smoothstep(0.62, 0.85, vnoise(vec3(lp.x * 1.3, lp.y * 17.0, lp.z * 17.0))) * smoothstep(-0.9, -1.8, lp.x) * smoothstep(0.55, 0.1, lp.y);
    albedo *= 1.0 - 0.3 * drip;
    float oil = smoothstep(0.55, 0.8, vnoise(vec3(lp.x * 9.0, lp.y * 1.6, lp.z * 9.0))) * smoothstep(0.25, 0.85, lp.y) * smoothstep(1.0, 0.2, abs(lp.x + 0.35));
    float caked = smoothstep(-0.2, -0.62, lp.y) * step(-1.6, lp.x);
    float chip = smoothstep(0.74, 0.8, vnoise(lp * vec3(19.0, 26.0, 19.0))) * smoothstep(0.1, -0.4, lp.y) * (1.0 - smoothstep(0.012, 0.022, fw));
    albedo = mix(albedo, vec3(0.05, 0.045, 0.04), max(0.45 * oil, 0.8 * chip));
    albedo = mix(albedo, vec3(0.11, 0.115, 0.13), 0.3 * caked * (0.6 + 0.4 * mix(0.5, vnoise(lp * 26.0 + 3.0), 1.0 - smoothstep(0.012, 0.022, fw))));
    rough = mix(rough, 0.75, max(caked, chip));
    float front = smoothstep(0.0, fw * 2.0, lp.x - (1.3 - 0.5 * lp.y)) * smoothstep(-0.02 - fw, -0.02 + fw, lp.y) * smoothstep(0.68 + fw, 0.68 - fw, lp.y);
    front *= smoothstep(0.035 - fw, 0.035 + fw, abs(lp.z));
    float chin = smoothstep(0.0, fw * 2.0, lp.x - 1.78) * smoothstep(-0.56 - fw, -0.56 + fw, lp.y) * smoothstep(-0.13 + fw, -0.13 - fw, lp.y) * smoothstep(0.12 - fw, 0.12 + fw, abs(lp.z));
    float dSide = min(rrect(lp.xy, vec2(0.7, 0.3), vec2(0.34, 0.28), 0.13), rrect(lp.xy, vec2(-0.24, 0.3), vec2(0.32, 0.27), 0.12));
    float side = smoothstep(fw, -fw, dSide) * step(0.5, abs(lp.z));
    float trim = smoothstep(fw * 1.2, 0.0, abs(dSide - 0.014) - 0.005) * step(0.5, abs(lp.z));
    albedo = mix(albedo, vec3(0.1), trim);
    glass = max(front, max(chin, side)) * step(h.y, 0.5);
    paneSeal = 1.0 - 0.7 * front * (1.0 - smoothstep(fw, fw * 3.0, min(min(abs(lp.y), abs(lp.y - 0.68)), abs(lp.x - (1.3 - 0.5 * lp.y)))));
    if (h.y < 0.5){
      albedo *= 0.93 + 0.12 * hash12(floor(vec2(lp.x * 1.45 + 0.37, lp.y * 2.1 + 0.21)) + vec2(3.0, 7.0));
      float slat = mix(0.5, smoothstep(0.3, 0.42, abs(fract(lp.y * 24.0) - 0.5)), 1.0 - smoothstep(0.012, 0.022, fw));
      float intake = smoothstep(fw, -fw, rrect(lp.xy, vec2(0.12, 0.93), vec2(0.26, 0.09), 0.04)) * step(0.3, abs(lp.z));
      float louvre = smoothstep(fw, -fw, rrect(lp.xy, vec2(-1.02, 0.92), vec2(0.2, 0.08), 0.03)) * step(0.3, abs(lp.z));
      albedo = mix(albedo, vec3(0.016, 0.017, 0.02) + 0.05 * slat, max(intake, louvre));
      float handle = smoothstep(fw, -fw, rrect(vec2(lp.x, lp.y), vec2(0.3, -0.06), vec2(0.06, 0.018), 0.01)) * step(0.5, abs(lp.z));
      albedo = mix(albedo, vec3(0.04), handle);
    }
  } else {
    albedo = h.y > 2.5 ? vec3(0.1) : vec3(0.045, 0.048, 0.055);
    rough = 0.38;
  }
  float rod = step(1.5, h.y) * step(h.y, 2.5);
  rough = mix(rough, 0.68, rod);
  float sunN = max(dot(n, uSunDir), 0.0);
  vec3 amb = vec3(0.09, 0.11, 0.2) * (0.6 + 0.5 * n.y) + vec3(0.12, 0.065, 0.045) * saturate(-n.y) + vec3(0.04, 0.05, 0.09) * saturate(n.z * 0.6 + 0.4);
  vec3 col = albedo * amb + shadeGGX(n, v, uSunDir, albedo, max(rough, 0.2), vec3(0.04)) * uSunE * (1.0 - glass);
  vec3 rr = reflect(rd, n);
  float fres = pow(saturate(1.0 - dot(n, v)), 5.0);
  vec3 env = skyGradient(normalize(vec3(rr.x, max(rr.y, 0.0) + 0.01, rr.z)));
  env = mix(env, vec3(0.022, 0.018, 0.02), saturate(-rr.y * 4.0));
  if (glass > 0.001){
    vec3 bulge = vec3((fract(lp.x * 0.9) - 0.5) * 0.35, (lp.y - 0.3) * 1.1, 0.0);
    vec3 cr = reflect(rd, normalize(n + transpose(uHeliRot) * bulge));
    vec3 g = vec3(0.003, 0.005, 0.009) + skyGradient(normalize(vec3(cr.x, max(cr.y, 0.0) + 0.16, cr.z))) * vec3(0.7, 0.85, 1.05) * (0.85 + 0.35 * vnoise(cr * vec3(2.5, 11.0, 2.5))) * (0.2 + 0.7 * fres) * smoothstep(-0.25, 0.05, cr.y);
    g += vec3(1.0, 0.45, 0.16) * 0.035 * exp(-sq((cr.y - 0.03) / 0.035));
    float band = exp(-sq((cr.y - 0.1) / 0.055)) * (0.7 + 0.6 * vnoise(cr * vec3(3.0, 14.0, 3.0) + 5.0));
    g += vec3(1.0, 0.55, 0.24) * 0.19 * band;
    g *= mix(0.45, 1.0, smoothstep(-0.02, 0.05, cr.y - 0.02 * vnoise(cr * 40.0)));
    g *= 0.72 + 0.62 * smoothstep(0.02, 0.62, lp.y);
    g *= paneSeal;
    g += vec3(1.0, 0.55, 0.2) * pow(max(dot(rr, uSunDir), 0.0), 60.0) * 3.0;
    col = mix(col, g, glass);
  }
  col += env * (0.05 + 0.95 * fres * (1.0 - 0.7 * rod)) * (1.0 - rough) * (1.0 - glass);
  float rim = pow(saturate(1.0 - dot(n, v)), 4.0) * saturate(dot(n, uSunDir) * 0.8 + 0.5) * smoothstep(-0.05, 0.2, dot(n, uSunDir));
  col += vec3(1.0, 0.45, 0.14) * rim * (h.y > 1.5 && h.y < 2.5 ? 0.14 : 0.5);
  col += vec3(0.9, 0.42, 0.14) * sunN * (0.35 - 0.27 * rod) * pow(max(dot(rr, uSunDir), 0.0), 12.0);
  col += (albedo + 0.04) * mix(uPigA, uPigB, 0.45) * saturate(-n.y + 0.25) * 0.7 * smoothstep(2.0, 5.0, uTime);
  float dist = length(wp - uCamPos);
  col = mix(col, skyGradient(normalize(vec3(rd.x, 0.035, rd.z))) * 0.85, 1.0 - exp(-dist * 0.0055));
  return col;
}
vec3 rotors(vec3 ro, vec3 rd, vec3 col, float tmax){
  vec3 o = uHeliRot * (ro - uHeli.xyz) / uHeli.w, d = uHeliRot * rd;
  float tp = (1.69 - o.y) / d.y;
  if (abs(d.y) > 0.1) for (int i = 0; i < 3; i++) tp = (1.69 + 0.055 * length((o + d * tp).xz - vec2(0.05, 0.0)) - o.y) / d.y;
  if (tp > 0.0 && tp * uHeli.w < tmax){
    vec3 q = o + d * tp;
    vec2 xz = q.xz - vec2(0.05, 0.0);
    float r = length(xz);
    if (r < 5.4){
      float th = atan(xz.y, xz.x) - uRotor;
      float share = 0.075 + 0.08 / max(r, 0.4), sweep = 0.0;
      for (int k = 0; k < 3; k++){
        float dth = mod(th - float(k) * TAU / 3.0 + PI, TAU) - PI;
        sweep += exp(-sq(dth / (dth > 0.0 ? 0.34 : 0.8)));
      }
      float al = share * (1.4 + 1.8 * sweep) * smoothstep(0.12, 0.3, r) * smoothstep(5.35, 4.1, r);
      al = saturate(al * (0.8 + 0.07 / max(abs(d.y), 0.04)));
      col = mix(col, mix(vec3(0.008, 0.01, 0.016), skyGradient(normalize(vec3(rd.x, 0.12, rd.z))), 0.22), al);
    }
    if (r < 0.6){
      float th = atan(xz.y, xz.x) - uRotor, g = 0.0;
      for (int k = 0; k < 3; k++){
        float dth = mod(th - float(k) * TAU / 3.0 + PI, TAU) - PI;
        g += smoothstep(1.0, 0.0, abs(dth)) * 0.42;
      }
      col = mix(col, vec3(0.012, 0.013, 0.016) + uSunE * 0.002, saturate(g) * smoothstep(0.6, 0.45, r) * smoothstep(0.1, 0.18, r));
    }
  }
  float tt = (0.34 - o.z) / d.z;
  if (tt > 0.0 && tt * uHeli.w < tmax){
    vec2 q = (o + d * tt).xy - vec2(-5.75, 0.82);
    float r = length(q);
    if (r < 1.02){
      float th = atan(q.y, q.x) - uRotor * 3.0;
      float al = (0.15 + 0.12 * sq(cos(th))) * smoothstep(1.04, 0.6, r) * smoothstep(0.08, 0.16, r);
      col = mix(col, mix(vec3(0.012, 0.014, 0.022), skyGradient(normalize(vec3(rd.x, 0.12, rd.z))), 0.35), saturate(al));
    }
  }
  return col;
}
vec3 glint(vec3 ro, vec3 rd, vec3 p, vec3 c, float r, float tmax){
  vec3 d = p - ro;
  float b = dot(d, rd);
  if (b <= 0.0 || b > tmax + 0.35) return vec3(0.0);
  float d2 = max(dot(d, d) - b * b, 0.0);
  float rr = max(r, b * 1.6 / uViewport.y);
  float k = sq(r / rr);
  return c * (k * exp(-d2 / (rr * rr)) + 0.005 * r * r / (d2 + 6.0 * r * r) * exp(-d2 / (30.0 * r * r)));
}
vec3 heliLights(vec3 ro, vec3 rd, float tmax){
  mat3 M = transpose(uHeliRot);
  float s = uHeli.w;
  vec3 sum = glint(ro, rd, uHeli.xyz + M * (vec3(0.2, -0.62, -0.86) * s), vec3(1.0, 0.04, 0.02) * 3.0, 0.024, tmax);
  sum += glint(ro, rd, uHeli.xyz + M * (vec3(0.2, -0.62, 0.86) * s), vec3(0.04, 1.0, 0.22) * 2.2, 0.024, tmax);
  sum += glint(ro, rd, uHeli.xyz + M * (vec3(-5.87, 0.74, 0.0) * s), vec3(1.0, 0.95, 0.86) * 1.2, 0.018, tmax);
  float beacon = pow(max(sin(uTime * TAU), 0.0), 10.0);
  sum += glint(ro, rd, uHeli.xyz + M * (vec3(-6.06, 2.14, 0.0) * s), vec3(1.0, 0.05, 0.02) * (0.4 + 4.0 * beacon), 0.028, tmax);
  float facing = 0.35 + 0.65 * smoothstep(0.82, 0.995, dot(-rd, uSpotDir));
  sum += glint(ro, rd, uSpotPos + uSpotDir * 0.015, vec3(1.0, 0.92, 0.76) * 4.0 * facing * saturate(uSpotCol.r), 0.045, tmax);
  return sum;
}
vec3 beam(vec3 ro, vec3 rd, float tmax){
  if (uSpotCol.r <= 0.0) return vec3(0.0);
  vec3 a = uSpotPos, b = uSpotPos + uSpotDir * 15.0;
  vec3 rs = raySegment(ro, rd, a, b);
  float cut = 0.5 + rs.z * 3.0;
  if (rs.x > cut) return vec3(0.0);
  float t0 = max(rs.y - 2.6, 0.0), t1 = min(rs.y + 2.6, tmax);
  if (t1 <= t0) return vec3(0.0);
  float ds = (t1 - t0) / 14.0;
  float j = fract((uLite > 0.5 ? ign(gl_FragCoord.xy) : hash12(gl_FragCoord.xy + 57.0)) + 0.618034 * uNoiseFrame);
  float sum = 0.0;
  for (int i = 0; i < 14; i++){
    vec3 p = ro + rd * (t0 + (float(i) + j) * ds);
    vec3 d = p - a; float l = length(d);
    float c = smoothstep(0.986, 0.9985, dot(d / l, uSpotDir));
    sum += c / (1.0 + l * l * 0.02) * smoothstep(0.0, 0.3, p.y) * smoothstep(0.3, 1.5, l) * (0.3 + 1.1 * exp(-max(p.y, 0.0) / 1.1));
  }
  float wisp = 0.75 + 0.5 * vnoise(vec3(rs.z * 9.0 - uTime * 1.3, rs.x * 4.0, uTime * 0.4));
  float endOn = smoothstep(0.75, 0.97, dot(rd, -uSpotDir));
  return uSpotCol * sum * ds * 0.0048 * wisp * (1.0 - smoothstep(0.55 * cut, cut, rs.x)) * (1.0 - 0.92 * endOn);
}
vec3 canLocal(int i, vec3 p){
  vec3 a = uCanA[i].xyz;
  vec3 s = normalize(cross(a, abs(a.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)));
  vec3 f = cross(s, a);
  vec3 q = p - uCanP[i].xyz;
  return vec3(dot(q, s), dot(q, a), dot(q, f));
}
vec2 sdCan(vec3 q){
  float r = length(q.xz);
  vec2 d = vec2(r - 0.0305, abs(q.y - 0.064) - 0.0615);
  float body = min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - 0.0025;
  body = min(body, length(vec2(r - 0.032, q.y - 0.007)) - 0.0034);
  body = min(body, length(vec2(r - 0.032, q.y - 0.121)) - 0.0034);
  float metal = sdCylinder(q - vec3(0.0, 0.1335, 0.0), 0.016, 0.0045) - 0.0015;
  metal = min(metal, sdCylinder(q - vec3(0.0, 0.143, 0.0), 0.0095, 0.006) - 0.001);
  metal = min(metal, sdBox(q - vec3(0.014, 0.148, 0.0), vec3(0.0055, 0.0075, 0.0045)) - 0.001);
  metal = min(metal, sdCapsule(q, vec3(-0.008, 0.146, 0.0), vec3(-0.022, 0.14, 0.004), 0.0018));
  return metal < body ? vec2(metal, 1.0) : vec2(body, 0.0);
}
float sdChunk(vec3 p){
  p.xz = mat2(0.8, -0.6, 0.6, 0.8) * p.xz;
  float d = sdBox(p, vec3(0.066, 0.041, 0.082)) - 0.0015;
  d = max(d, dot(p, normalize(vec3(-0.7, 0.6, 0.35))) - 0.056);
  d = max(d, dot(p, normalize(vec3(0.5, 0.45, -0.75))) - 0.066);
  d = max(d, dot(p, normalize(vec3(0.86, 0.22, 0.46))) - 0.07);
  d = max(d, dot(p, normalize(vec3(-0.36, -0.15, -0.92))) - 0.074);
  return d * 0.75 + 0.008 * (vnoise(p * 44.0) - 0.5) + 0.004 * (vnoise(p * 120.0) - 0.5);
}
float sdLever(vec3 p){
  p.xz = yaw2(0.7) * p.xz;
  float u = clamp(p.x / 0.075, -1.0, 1.0);
  float bow = 0.011 * (1.0 - u * u);
  float d = sdRoundBox(vec3(p.x, p.y - 0.003 - bow, p.z), vec3(0.074, 0.0014, 0.0105), 0.0012) * 0.85;
  d = min(d, sdCapsule(p, vec3(0.073, 0.004, 0.0), vec3(0.082, 0.019, 0.0), 0.004));
  return min(d, sdCapsule(p, vec3(-0.072, 0.003, 0.0), vec3(-0.083, 0.004, 0.006), 0.0028));
}
float sdRing(vec3 p){
  p.xz = yaw2(-1.1) * p.xz;
  vec3 q = p - vec3(0.0, 0.004, 0.0);
  float d = length(vec2(length(q.xz) - 0.018, q.y)) - 0.0022;
  d = min(d, sdCapsule(p, vec3(0.018, 0.004, 0.0), vec3(0.058, 0.0022, 0.008), 0.0018));
  return min(d, sdCapsule(p, vec3(0.018, 0.004, 0.0), vec3(0.054, 0.0022, -0.01), 0.0018));
}
vec3 sdSock(vec3 p){
  float metal = sdCapsule(p, vec3(0.0), vec3(0.0, 4.16, 0.0), 0.042);
  metal = min(metal, sdCylinder(p - vec3(0.0, 0.025, 0.0), 0.2, 0.025));
  metal = min(metal, sdCylinder(vec3(abs(p.x) - 0.12, p.y - 0.06, abs(p.z) - 0.12), 0.019, 0.012) - 0.002);
  metal = min(metal, sdCylinder(vec3(p.x, abs(p.y - 2.1) - 0.7, p.z), 0.05, 0.035) - 0.003);
  vec3 dir = uSock.xyz;
  vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
  vec3 upd = cross(side, dir);
  vec3 top = vec3(0.0, 3.98, 0.0);
  vec3 mouth = top + dir * 0.28;
  vec3 q = p - mouth;
  float h = dot(q, dir);
  float hoop = length(vec2(length(q - dir * h) - 0.195, h)) - 0.01;
  metal = min(metal, hoop);
  metal = min(metal, sdCapsule(p, top, mouth + upd * 0.195, 0.007));
  metal = min(metal, sdCapsule(p, top, mouth - upd * 0.195, 0.007));
  metal = min(metal, sdCapsule(p, top, mouth + side * 0.195, 0.007));
  metal = min(metal, sdCapsule(p, top, mouth - side * 0.195, 0.007));
  float s = clamp(h, 0.0, 1.35);
  float k = s / 1.35, kk = k * sqrt(k);
  vec2 sway = vec2(sin(uTime * 7.5398 - s * 5.0), sin(uTime * 9.4248 - s * 7.0 + 1.0)) * uSock.w * (1.0 - 0.6 * uSockW);
  vec2 lash = vec2(sin(uTime * 31.416 - s * 6.0) + 0.26 * sin(uTime * 50.265 - s * 11.0) + 0.12 * sin(uTime * 75.398 - s * 17.0), sin(uTime * 35.186 - s * 7.0 + 2.0) + 0.2 * sin(uTime * 62.832 - s * 13.0)) * uSockW;
  vec3 c = dir * s + side * (0.07 * k * sway.x + 0.13 * kk * lash.x) + upd * (0.05 * k * sway.y + 0.1 * kk * lash.y);
  c.y -= 0.22 * k * k * (1.0 - uSock.w);
  float fold = pow(max(sin(s * 13.0 - uTime * 27.646), 0.0), 4.0) * uSockW * k + 0.4 * (1.0 - uSock.w) * k * max(sin(s * 19.0 + 1.3), 0.0);
  float rr = mix(0.19, 0.08, k) * (1.0 - 0.32 * fold) + 0.012 * sin(s * 24.0 - uTime * 12.566) * k * uSock.w;
  vec3 off = c - dir * s;
  off -= dir * dot(off, dir);
  float sleeve = max(abs(length(q - dir * h - off) - rr) - 0.006, max(-h, h - 1.35)) * 0.42;
  return sleeve < metal ? vec3(sleeve, 5.0, k) : vec3(metal, 12.0, 0.0);
}
vec3 lampPos(int i){
  int sd = i / 3, k = i - sd * 3;
  float s = uPad.z - 0.09;
  float f = -s + float(k) * (2.0 * s / 3.0);
  vec2 l = sd == 0 ? vec2(f, s) : sd == 1 ? vec2(s, -f) : sd == 2 ? vec2(-f, -s) : vec2(-s, f);
  vec2 w = transpose(yaw2(uPad.w)) * l + uPad.xy;
  return vec3(w.x, 0.0, w.y);
}
vec2 lampParts(vec3 q){
  float metal = sdCylinder(q - vec3(0.0, 0.006, 0.0), 0.063, 0.003) - 0.003;
  metal = min(metal, sdCylinder(q - vec3(0.0, 0.018, 0.0), 0.042, 0.006) - 0.005);
  float a = mod(atan(q.z, q.x + 1e-7) - 0.4 + 0.5236, 1.0472) - 0.5236, r = length(q.xz);
  metal = min(metal, sdCylinder(vec3(r * cos(a) - 0.056, q.y - 0.0125, r * sin(a)), 0.004, 0.001) - 0.0008);
  return vec2(metal, sdEllipsoid(q - vec3(0.0, 0.026, 0.0), vec3(0.037, 0.033, 0.037)));
}
float sdLamp(vec3 q){ vec2 d = lampParts(q); return min(d.x, d.y); }
vec4 boundOf(int i){
  if (i < 2) return vec4(uCanP[i].xyz + uCanA[i].xyz * 0.076 * CAN_S, uCanP[i].w > 0.5 ? 0.105 * CAN_S : -1.0);
  if (i == 2) return vec4(CHUNK, 0.14);
  if (i == 3) return vec4(LEVER0, 0.11);
  if (i == 4) return vec4(LEVER1, 0.08);
  if (i == 5) return vec4(SOCK + vec3(-0.45, 2.45, -0.05), 2.7);
  return vec4(lampPos(i - 6) + vec3(0.0, 0.03, 0.0), 0.078);
}
vec3 mapProps(vec3 p, int mask){
  vec3 res = vec3(1e9, -1.0, 0.0);
  for (int i = 0; i < 2; i++){
    if ((mask & (1 << i)) == 0) continue;
    vec2 c = sdCan(canLocal(i, p) / CAN_S) * vec2(CAN_S, 1.0);
    if (c.x < res.x) res = vec3(c.x, c.y > 0.5 ? 1.0 : 0.0, float(i));
  }
  if ((mask & 4) != 0){ float d = sdChunk(p - CHUNK); if (d < res.x) res = vec3(d, 2.0, 0.0); }
  if ((mask & 8) != 0){ float d = sdLever(p - LEVER0); if (d < res.x) res = vec3(d, 7.0, 0.0); }
  if ((mask & 16) != 0){ float d = sdRing(p - LEVER1); if (d < res.x) res = vec3(d, 7.0, 0.0); }
  if ((mask & 32) != 0){ vec3 d = sdSock(p - SOCK); if (d.x < res.x) res = d; }
  if (mask >= 64){
    for (int i = 0; i < 12; i++){
      if ((mask & (64 << i)) == 0) continue;
      float d = sdLamp(p - lampPos(i));
      if (d < res.x) res = vec3(d, 6.0, float(i));
    }
  }
  return res;
}
int raySet(vec3 ro, vec3 rd, out float t0, out float t1){
  int mask = 0; t0 = 1e9; t1 = -1.0;
  for (int i = 0; i < 18; i++){
    vec4 s = boundOf(i);
    if (s.w <= 0.0) continue;
    vec2 h = sphereHit(ro, rd, s.xyz, s.w);
    if (h.y > 0.0){ mask |= 1 << i; t0 = min(t0, max(h.x, 0.0)); t1 = max(t1, h.y); }
  }
  return mask;
}
vec3 traceProps(vec3 ro, vec3 rd, float tmax, out float hitT){
  float t0, t1;
  int mask = raySet(ro, rd, t0, t1);
  hitT = -1.0;
  if (mask == 0 || t0 > tmax) return vec3(0.0, -1.0, 0.0);
  float t = t0;
  float px = 0.75 / uViewport.y;
  for (int i = 0; i < 120; i++){
    vec3 h = mapProps(ro + rd * t, mask);
    if (h.x < (h.y == 6.0 ? min(px * t, 0.0015) : px * t)){ hitT = t; return h; }
    t += h.x;
    if (t > min(t1, tmax)) break;
  }
  return vec3(0.0, -1.0, 0.0);
}
float propShadow(vec3 p){
  float t0, t1;
  int mask = raySet(p, uSunDir, t0, t1);
  if (mask == 0) return 1.0;
  float t = max(t0, 0.012), res = 1.0;
  for (int i = 0; i < 64; i++){
    float d = mapProps(p + uSunDir * t, mask).x;
    res = min(res, saturate(d / (0.012 * t + 0.002)));
    if (res < 0.01) return 0.0;
    t += clamp(d, 0.008, 0.3);
    if (t > t1) break;
  }
  return res * res * (3.0 - 2.0 * res);
}
vec3 propNormal(vec3 p, int mask, float e){
  const vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * mapProps(p + k.xyy * e, mask).x + k.yyx * mapProps(p + k.yyx * e, mask).x +
                   k.yxy * mapProps(p + k.yxy * e, mask).x + k.xxx * mapProps(p + k.xxx * e, mask).x);
}
uniform vec4 uGlow;
vec3 nozzleLight(vec3 p, vec3 n, vec3 v, vec3 albedo, float rough, vec3 f0){
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 2; k++){
    if (uNoz[k].w <= 0.0) continue;
    vec3 L = uNoz[k].xyz - p;
    float d2 = dot(L, L) + 0.004;
    float flick = 0.8 + 0.4 * vnoise2(vec2(uTime * 23.0, float(k) * 9.0));
    sum += shadeGGX(n, v, normalize(L), albedo, rough, f0) * vec3(1.0, 0.45, 0.12) * (uGlow[k] * 0.09 + uNoz[k].w * 0.032) * flick / d2;
  }
  return sum;
}
vec3 lampsLight(vec3 p, vec3 n, vec3 albedo){
  float a = spotAt(p, uSpotPos, uSpotDir, 0.982, 0.997) * max(dot(n, normalize(uSpotPos - p)), 0.0);
  return albedo * uSpotCol * a * 2.2;
}
vec3 plumeLight(vec3 p, vec3 n){
  vec3 sum = vec3(0.0);
  float on = smoothstep(0.35, 2.0, uTime) * (1.0 - smoothstep(8.85, 9.9, uTime));
  for (int i = 0; i < 2; i++){
    vec3 L = (i == 0 ? uBankA : uBankB) - p;
    float d2 = dot(L, L);
    float facing = max(dot(n, L) * inversesqrt(d2) * 0.8 + 0.2, 0.0);
    sum += (i == 0 ? uPigA : uPigB) * facing * 0.11 / (d2 * 0.45 + 0.6);
  }
  return sum * on;
}
vec3 shadeProp(vec3 p, vec3 rd, vec3 h, float dist){
  float t0, t1;
  int mask = raySet(uCamPos, normalize(p - uCamPos), t0, t1) | raySet(p - rd * 0.02, rd, t0, t1);
  vec3 n = propNormal(p, mask, max(0.0016, dist * 0.0004)), v = -rd;
  int id = int(h.y + 0.5);
  vec3 albedo = vec3(0.05); float rough = 0.6; vec3 f0 = vec3(0.04); vec3 emit = vec3(0.0); float trans = 0.0; float gloss = 0.0;
  float px = dist * 1.5 / uViewport.y;
  if (id <= 1){
    int ci = int(h.z + 0.5);
    vec3 q = canLocal(ci, p) / CAN_S;
    float ang = atan(q.z, q.x);
    float scratch = smoothstep(0.66, 0.8, vnoise(q * vec3(330.0, 60.0, 330.0)));
    float dirt = fbm(q * 70.0 + float(ci) * 7.0, 4);
    vec3 paint = uCanA[ci].w < 0.5 ? vec3(0.62, 0.012, 0.22) : vec3(0.008, 0.4, 0.42);
    if (id == 0){
      albedo = vec3(0.13, 0.155, 0.07) * (0.72 + 0.56 * dirt);
      albedo = mix(albedo, paint * 1.25, smoothstep(0.07, 0.0715, q.y));
      albedo = mix(albedo, vec3(0.75, 0.72, 0.6), smoothstep(0.0022, 0.001, abs(q.y - 0.0665) - 0.0024));
      vec2 s = vec2((ang - 1.57) * 0.032, q.y);
      float bars = 0.0;
      bars = max(bars, 1.0 - step(0.0, sdBox2(s - vec2(0.0, 0.0555), vec2(0.022, 0.0042))));
      bars = max(bars, 1.0 - step(0.0, sdBox2(s - vec2(-0.006, 0.0435), vec2(0.015, 0.0025))));
      bars = max(bars, 1.0 - step(0.0, sdBox2(s - vec2(-0.001, 0.0345), vec2(0.02, 0.0025))));
      bars = max(bars, 1.0 - step(0.0, sdBox2(s - vec2(0.013, 0.0195), vec2(0.0058, 0.0058))));
      albedo = mix(albedo, vec3(0.85, 0.72, 0.28), bars * (0.7 + 0.3 * smoothstep(0.3, 0.6, dirt)));
      rough = 0.34 + 0.28 * dirt;
      albedo = mix(albedo, vec3(0.3, 0.28, 0.25), scratch * 0.55);
      f0 = mix(vec3(0.04), vec3(0.45), scratch * 0.55);
      float soot = smoothstep(0.106, 0.128, q.y + (dirt - 0.5) * 0.03);
      albedo = mix(albedo, paint * 0.12, soot * 0.8);
      float holes = smoothstep(0.0046, 0.0036, length(vec2(length(q.xz) - 0.0215, q.y - 0.1285))) * step(0.35, abs(sin(ang * 2.0)));
      albedo *= 1.0 - 0.85 * holes;
      emit += blackbodyColor(1500.0) * holes * 4.0 * min(uGlow[ci], 1.3);
      gloss = 0.7;
    } else {
      albedo = mix(vec3(0.045, 0.052, 0.03), vec3(0.16, 0.155, 0.14), scratch) * (0.6 + 0.8 * dirt);
      rough = 0.42; f0 = mix(vec3(0.04), vec3(0.4), scratch); gloss = 0.6;
    }
    n = normalize(n + (vec3(vnoise(q * 280.0), vnoise(q * 280.0 + 5.0), vnoise(q * 280.0 + 11.0)) - 0.5) * 0.12);
  } else if (id == 2){
    float grit = vnoise(p * 260.0);
    albedo = vec3(0.21, 0.195, 0.17) * (0.55 + 0.9 * fbm(p * 28.0, 4)) * (0.82 + 0.36 * grit);
    float stone = vnoise(p * 95.0);
    albedo = mix(albedo, vec3(0.34, 0.3, 0.25), smoothstep(0.66, 0.74, stone));
    albedo *= 1.0 - 0.55 * smoothstep(0.64, 0.78, vnoise(p * 75.0 + 7.0));
    rough = 0.82;
  } else if (id == 5){
    float k = h.z;
    float stripe = fract(k * 2.5 + 0.02);
    albedo = stripe < 0.5 ? vec3(0.55, 0.095, 0.01) : vec3(0.5, 0.47, 0.42);
    albedo *= 0.8 + 0.35 * vnoise(p * 14.0) + 0.12 * vnoise(p * 140.0);
    albedo *= 1.0 - 0.3 * smoothstep(0.55, 0.85, vnoise(p * vec3(11.0, 34.0, 11.0) + vec3(k * 9.0, 0.0, 0.0)));
    albedo *= 1.0 - 0.35 * smoothstep(0.035, 0.0, abs(fract(k * 5.0 + 0.04) - 0.5) - 0.47);
    albedo = mix(albedo, albedo * vec3(0.55, 0.5, 0.45), smoothstep(0.6, 1.0, k) * smoothstep(0.4, 0.7, vnoise(p * 23.0)));
    rough = 0.72; trans = 1.0;
  } else if (id == 12){
    float run = smoothstep(0.5, 0.74, vnoise(p * vec3(55.0, 3.5, 55.0)));
    albedo = mix(vec3(0.17, 0.165, 0.155), vec3(0.13, 0.05, 0.016), run * 0.85) * (0.7 + 0.6 * vnoise(p * 140.0));
    albedo *= 1.0 - 0.55 * smoothstep(0.5, 0.0, p.y + 0.2 * (vnoise(p * 23.0) - 0.5));
    rough = 0.42; f0 = vec3(0.3); gloss = 0.45;
  } else if (id == 6){
    vec3 q = p - lampPos(int(h.z + 0.5));
    float lr = length(q.xz);
    vec2 part = lampParts(q);
    if (part.y < part.x){
      albedo = vec3(0.1, 0.042, 0.004); rough = 0.14; gloss = 0.9;
      float ribs = 1.0 + 0.12 * cos(q.y * 1047.0) * smoothstep(2.0, 4.0, 0.006 * uViewport.y / (0.75 * dist));
      float fc = saturate(dot(n, v));
      float lk = floor(h.z + 0.5);
      emit = (vec3(1.0, 0.36, 0.035) * (0.06 + 0.22 * fc * fc) + vec3(1.0, 0.6, 0.2) * 0.5 * pow(fc, 18.0)) * ribs * (0.7 + 0.6 * vnoise(p * 120.0))
        * (lk == 4.0 || lk == 9.0 ? 0.12 : 0.6 + 0.55 * fract(sin(lk * 12.9898) * 43758.5453));
    } else {
      albedo = mix(vec3(0.13, 0.13, 0.125), vec3(0.11, 0.045, 0.018), smoothstep(0.45, 0.7, vnoise(p * 90.0 + 3.0))) * (0.7 + 0.6 * vnoise(p * 260.0));
      rough = 0.45; f0 = vec3(0.25); gloss = 0.4;
      float snow = smoothstep(0.75, 0.95, n.y) * smoothstep(0.047, 0.056, lr) * smoothstep(0.45, 0.65, vnoise(p * 55.0));
      albedo = mix(albedo, vec3(0.55, 0.62, 0.74), snow); rough = mix(rough, 0.7, snow);
    }
  } else if (id == 7){
    albedo = vec3(0.2, 0.19, 0.17); rough = 0.35; f0 = vec3(0.5); gloss = 0.8;
  } else {
    albedo = vec3(0.07, 0.072, 0.078); rough = 0.8; f0 = vec3(0.08);
  }
  float frost = id == 2 ? smoothstep(0.6, 0.96, n.y) * smoothstep(0.42, 0.7, fbm(p * 19.0, 4)) : 0.0;
  albedo = mix(albedo, vec3(0.36, 0.41, 0.52), frost * 0.65);
  rough = mix(rough, 0.6, frost);
  float sunVis = propShadow(p + n * max(0.006, px));
  vec3 col = (id == 5 ? albedo * max(dot(n, uSunDir), 0.0) * 0.318 : shadeGGX(n, v, uSunDir, albedo, rough, f0)) * uSunE * sunVis;
  vec3 amb = uSkyAmb * (0.45 + 0.55 * n.y) + vec3(0.09, 0.055, 0.05) * saturate(-n.z) + FILL_E * saturate(dot(n, FILL_DIR) * 0.75 + 0.25);
  float aoD = max(0.035, px * 4.0);
  float ao = saturate(0.35 + 0.65 * mapProps(p + n * aoD, mask).x / aoD) * (0.45 + 0.55 * smoothstep(0.0, 0.14, p.y));
  col += albedo * amb * ao;
  col += albedo * vec3(0.13, 0.085, 0.07) * saturate(0.6 - n.y) * ao;
  col += nozzleLight(p, n, v, albedo, rough, f0);
  col += lampsLight(p, n, albedo) * ao;
  float edge = pow(saturate(1.0 - dot(n, v)), 2.4);
  float rimK = (id == 5 || id == 12) ? 0.05 : 1.0;
  float rim = edge * saturate(dot(n, uSunDir) * 0.8 + 0.5) * rimK;
  col += uSunE * sunVis * rim * 0.22 * pow(max(dot(rd, uSunDir), 0.0), 2.0);
  col += vec3(0.18, 0.065, 0.032) * rim * ao;
  col += plumeLight(p, n) * (0.2 + albedo * 5.0) * ao * (id == 5 ? 0.3 : 1.0);
  if (id <= 1){
    float side = pow(saturate(1.0 - dot(n, v)), 3.0);
    col += albedo * vec3(0.3, 0.19, 0.14) * ao + vec3(0.55, 0.26, 0.1) * side * saturate(0.35 + dot(n, uSunDir)) * 0.35;
  }
  if (trans > 0.0) col += albedo * uSunE * sunVis * 0.1 * (0.4 + 0.6 * pow(max(dot(rd, uSunDir), 0.0), 4.0));
  if (gloss > 0.0){
    vec3 rr = reflect(rd, n);
    float fres = F_Schlick(max(dot(n, v), 0.0), f0).g;
    vec3 env = skyGradient(normalize(vec3(rr.x, abs(rr.y) + 0.01, rr.z)));
    env = mix(env, vec3(0.012, 0.011, 0.012), saturate(-rr.y * 2.5));
    col += env * fres * (1.0 - rough) * gloss * ao;
  }
  return col + emit;
  return col + emit;
}
`;

  const SET = `
${SETLIB}
vec3 fxEnvironment(vec3 ro, vec3 rd, out float dist){
  float tg = rd.y < -1e-4 ? -(ro.y + 0.1) / rd.y : 70.0;
  float tp;
  vec3 h = traceProps(ro, rd, min(tg, 70.0), tp);
  dist = tp > 0.0 ? tp : -1.0;
  float limit = dist > 0.0 ? dist : 1e4, ht; vec3 lp, skin = vec3(0.0);
  float cov = traceHeli(ro, rd, limit, ht, lp);
  if (cov > 0.0 && ht < limit){
    skin = heliShade(lp, rd);
    if (cov > 0.5) dist = ht;
  } else cov = 0.0;
  vec3 col;
  if (tp > 0.0) col = fxAtmos(shadeProp(ro + rd * tp, rd, h, tp), ro, ro + rd * tp);
  else col = fxSky(rd);
  return mix(col, skin, cov);
}
`;

  const SHADOWBAKE = `
#include <common>
#include <camera>
${SET}
uniform vec2 uShadowRes;
out vec4 o;
void main(){
  vec2 x = uShadowArea.xy + gl_FragCoord.xy / uShadowRes * uShadowArea.zw;
  o = vec4(vec3(propShadow(vec3(x.x, 0.012, x.y))), 1.0);
}`;

  const GROUNDFX = `
#include <noisetex>
#include <scenedepth>
${SETLIB}
uniform sampler2D uBg, uFar;
uniform sampler2D uHeld;
uniform float uKept;
uniform vec4 uFarArea;
uniform float uFarK, uMastY;
uniform vec3 uHutWin, uHutChim;
out vec4 o;
${LAND}
float strut(vec3 ro, vec3 rd, vec3 a, vec3 b, float r, float tmax){
  vec3 rs = raySegment(ro, rd, a, b);
  if (rs.y > tmax + 0.25) return 0.0;
  float px = max(rs.y * 0.8 / uViewport.y, 1e-4);
  return saturate((r + 0.5 * px - rs.x) / px) * min(1.0, 2.4 * r / px);
}
vec3 mast(vec3 ro, vec3 rd, vec3 col, float tmax){
  vec3 base = vec3(19.5, uMastY, -67.0);
  vec3 ax = raySegment(ro, rd, base, base + vec3(0.0, 13.0, 0.0));
  if (ax.x > 7.5 || ax.y > tmax + 8.0) return col;
  float H = 11.0;
  vec3 top = base + vec3(0.0, H, 0.0);
  float a = strut(ro, rd, base, base + vec3(0.0, 0.55 * H, 0.0), 0.1, tmax);
  a = max(a, strut(ro, rd, base + vec3(0.0, 0.55 * H, 0.0), top, 0.065, tmax));
  a = max(a, strut(ro, rd, top, top + vec3(0.0, 2.2, 0.0), 0.022, tmax));
  for (int i = 0; i < 2; i++){
    float y = i == 0 ? H - 0.35 : H - 1.7, w = i == 0 ? 0.7 : 0.45;
    vec3 c = base + vec3(0.0, y, 0.0);
    a = max(a, strut(ro, rd, c - vec3(w, 0.0, 0.0), c + vec3(w, 0.0, 0.0), 0.035, tmax));
    a = max(a, strut(ro, rd, c + vec3(-w, -0.3, 0.0), c + vec3(-w, 0.3, 0.0), 0.028, tmax));
    a = max(a, strut(ro, rd, c + vec3(w, -0.3, 0.0), c + vec3(w, 0.3, 0.0), 0.028, tmax));
  }
  vec3 y0 = base + vec3(0.0, H - 3.1, 0.0);
  a = max(a, strut(ro, rd, y0, y0 + vec3(1.35, 0.0, 0.0), 0.03, tmax));
  for (int i = 0; i < 4; i++){
    vec3 c = y0 + vec3(0.35 + 0.32 * float(i), 0.0, 0.0);
    a = max(a, strut(ro, rd, c - vec3(0.0, 0.34 - 0.04 * float(i), 0.0), c + vec3(0.0, 0.34 - 0.04 * float(i), 0.0), 0.018, tmax));
  }
  for (int i = 0; i < 2; i++){
    vec3 pn = base + vec3(i == 0 ? -0.2 : 0.2, H - 4.4, 0.0);
    a = max(a, strut(ro, rd, pn - vec3(0.0, 0.42, 0.0), pn + vec3(0.0, 0.42, 0.0), 0.05, tmax));
    a = max(a, strut(ro, rd, pn, vec3(base.x, pn.y, base.z), 0.012, tmax));
  }
  for (int i = 0; i < 3; i++){
    float th = float(i) * 2.0944 + 0.5;
    a = max(a, strut(ro, rd, base + vec3(0.0, H * 0.84, 0.0), base + vec3(cos(th) * 6.0, -0.2, sin(th) * 6.0), 0.01, tmax) * 0.8);
  }
  if (a > 0.0){
    float d = ax.y;
    vec3 steel = vec3(0.028, 0.02, 0.022) + uSunE * 0.004;
    vec3 haze = skyGradient(normalize(vec3(rd.x, 0.05, rd.z)));
    col = mix(col, mix(steel, haze, 1.0 - exp(-d * 0.0035)), a);
  }
  float blink = pow(max(sin(uTime * PI), 0.0), 12.0);
  col += glint(ro, rd, top + vec3(0.0, 0.06, 0.0), vec3(1.0, 0.07, 0.02) * (0.25 + 2.6 * blink), 0.1, tmax);
  return col;
}
vec3 stovePipe(vec3 ro, vec3 rd, vec3 col, float tmax){
  vec3 top = uHutChim, foot = top - vec3(0.0, 1.4, 0.0);
  float pa = strut(ro, rd, foot, top - vec3(0.0, 0.16, 0.0), 0.19, tmax);
  pa = max(pa, strut(ro, rd, top - vec3(0.0, 0.16, 0.0), top + vec3(0.0, 0.02, 0.0), 0.1, tmax));
  pa = max(pa, strut(ro, rd, top + vec3(-0.27, 0.05, 0.0), top + vec3(0.27, 0.05, 0.0), 0.06, tmax));
  if (pa <= 0.0) return col;
  float d = raySegment(ro, rd, foot, top).y;
  vec3 q = ro + rd * d;
  float side = clamp((q.x - top.x) / 0.19, -1.0, 1.0);
  vec3 tin = vec3(0.06, 0.05, 0.052) * (1.0 - 0.35 * side) + uSunE * 0.07 * pow(saturate(-side), 3.0);
  return mix(col, fxAtmos(tin, ro, q), pa);
}
vec3 stoveSmoke(vec3 ro, vec3 rd, vec3 col, float tmax){
  vec3 top = uHutChim;
  if (raySegment(ro, rd, top, top + vec3(-7.5, 4.6, -0.4)).x > 3.2) return col;
  float loopT = mod(uTime, ${DUR.toFixed(1)}), od = 0.0;
  vec3 prev = top;
  for (int i = 1; i <= 7; i++){
    float s = float(i) * 0.8;
    vec3 q = top + vec3(-0.15 * s * s - 0.2 * s, 0.95 * s - 0.052 * s * s, -0.05 * s);
    vec3 r = raySegment(ro, rd, prev, q);
    prev = q;
    if (r.y > tmax) continue;
    float sp = s - 0.8 + 0.8 * r.z, R = 0.16 + 0.16 * sp;
    vec3 p = ro + rd * r.y - top;
    vec3 f = p * vec3(1.7, 1.5, 1.7);
    float n0 = vnoise(f - vec3(-1.6, 1.5, 0.0) * loopT), n1 = vnoise(f - vec3(-1.6, 1.5, 0.0) * (loopT - ${DUR.toFixed(1)}));
    float n = mix(n0, n1, loopT / ${DUR.toFixed(1)}) * 0.7 + 0.3 * vnoise(f * 2.3 + 5.0);
    od = max(od, exp(-r.x * r.x / (R * R)) * (1.0 - smoothstep(1.5, 5.4, sp)) * mix(0.85, smoothstep(0.28, 0.66, n), smoothstep(0.1, 1.3, sp)) * smoothstep(-0.05, 0.1, sp));
  }
  if (od <= 0.0) return col;
  float sf = max(dot(rd, uSunDir), 0.0);
  vec3 smoke = skyGradient(normalize(vec3(rd.x, 0.12, rd.z))) * 0.5 + vec3(0.05, 0.035, 0.035) + uSunE * (0.008 + 0.05 * pow(sf, 10.0));
  return mix(col, smoke, min(od * 0.8, 0.65));
}
vec3 hutWindow(vec3 ro, vec3 rd, vec3 col, float tmax){
  const float yw = ${HUT_YAW.toFixed(3)};
  vec3 n = vec3(sin(yw), 0.0, cos(yw)), rt = vec3(cos(yw), 0.0, -sin(yw));
  float dn = dot(rd, n);
  if (dn > -0.05) return col;
  float t = dot(uHutWin - ro, n) / dn;
  if (t <= 0.0 || tmax < t - 0.25) return col;
  vec3 q = ro + rd * t - uHutWin;
  vec2 w = vec2(dot(q, rt), q.y);
  float px = t * 0.8 / uViewport.y;
  float inside = (1.0 - smoothstep(0.47 - px, 0.47 + px, abs(w.x))) * (1.0 - smoothstep(0.41 - px, 0.41 + px, abs(w.y)));
  if (inside <= 0.0) return col;
  float bars = smoothstep(0.022 - px, 0.022 + px, abs(w.x)) * smoothstep(0.022 - px, 0.022 + px, abs(w.y));
  vec3 glow = vec3(1.25, 0.52, 0.13) * (0.7 + 0.5 * exp(-dot(w - vec2(0.12, -0.12), w - vec2(0.12, -0.12)) * 9.0));
  glow *= 0.93 + 0.07 * sin(uTime * 4.0 * PI + 2.0 * sin(uTime * 2.2 * PI));
  return mix(col, glow, inside * mix(0.25, 1.0, bars));
}
vec3 farShadow(vec3 col, vec3 p, float d){
  vec2 uvF = (vec2(p.x - uFarK * p.z, p.z) - uFarArea.xy) / uFarArea.zw;
  if (any(lessThan(uvF, vec2(0.001))) || any(greaterThan(uvF, vec2(0.999)))) return col;
  vec3 cg = textureLod(uFar, uvF, 0.0).xyz;
  float sh = smoothstep(0.012, 0.17, cg.x - p.y) * (1.0 - smoothstep(0.45, 1.3, p.y - cg.y));
  sh *= smoothstep(8.0, 10.5, length(p.xz - vec2(0.0, -3.0))) * exp(-d * 0.006);
  sh *= smoothstep(0.0, 0.12, uvF.x) * smoothstep(1.0, 0.88, uvF.x) * smoothstep(0.0, 0.15, uvF.y);
  if (cg.z > 0.02) col *= mix(vec3(1.0), vec3(1.0) - vec3(0.66, 0.68, 0.66) * exp(-d * 0.008), smoothstep(0.2, 0.7, cg.z + 0.5 * (vnoise2(p.xz * 1.7) - 0.5)) * (1.0 - smoothstep(0.3, 1.5, p.y - cg.y)));
  return col * mix(vec3(1.0), vec3(0.4, 0.48, 0.76), sh);
}
vec3 valleyFog(vec3 ro, vec3 rd, vec3 col, float d){
  if (d < 34.0 || rd.y > 0.02) return col;
  float far = min(d, 144.0);
  vec2 drift2 = vec2(cos(uTime * 0.6283185), sin(uTime * 0.6283185)) * 0.3;
  float od = 0.0;
  for (int i = 0; i < 22; i++){
    float t = 36.5 + 5.0 * float(i);
    float w = saturate((far - t) / 5.0 + 0.5);
    if (w <= 0.0) break;
    vec3 q = ro + rd * t;
    float h = q.y - smWater(q.z);
    if (h > 1.7) continue;
    float bank = smoothstep(0.48, 0.72, fbm2(q.xz * vec2(0.022, 0.05) + drift2, 3));
    od += bank * exp(-max(h, 0.0) / 0.55) * smoothstep(34.0, 52.0, t) * w * 3.6;
  }
  if (od <= 0.0) return col;
  float sf = max(dot(rd, uSunDir), 0.0);
  vec3 fc = skyGradient(normalize(vec3(rd.x, 0.05, rd.z))) * 0.85 + uSunE * (0.008 + 0.05 * pow(sf, 16.0));
  return mix(col, fc, (1.0 - exp(-od * 0.085)) * 0.66);
}
float dustAt(vec3 p){
  vec2 rel = p.xz - uHeli.xz;
  float r = max(length(rel), 0.5);
  float reach = smoothstep(3.2, 6.5, r) * (1.0 - smoothstep(12.0, 16.0, r));
  if (reach <= 0.0) return 0.0;
  float tt = uTime - (r - 10.0) / 12.0;
  float k = smoothstep(${WASH_ON[0].toFixed(3)}, ${WASH_ON[1].toFixed(3)}, uTime - (r - 10.0) / 5.5) * (1.0 - smoothstep(${(WASH_OFF[0] + 0.2).toFixed(3)}, ${(WASH_OFF[1] + 0.6).toFixed(3)}, tt));
  if (k <= 0.0) return 0.0;
  float a = (atan(rel.y, rel.x) - 0.95 * log(r * 0.1)) / 6.2832;
  float s = r * 1.38 - 5.5 * uTime;
  float tongue = smoothstep(0.51, 0.68, textureLod(uNoise, vec3(a * 17.0, s * 0.08, uTime * 0.07), 0.0).b);
  float tall = 1.0 + 0.55 * smoothstep(3.2, 4.6, r) * (1.0 - smoothstep(6.0, 9.5, r)) * smoothstep(-5.5, -8.0, p.z);
  float lift = p.y < 1.1 * tall ? smoothstep(0.52, 0.68, textureLod(uNoise, vec3(a * 9.0 + 0.5, s * 0.1, uTime * 0.11), 0.0).b) : 0.0;
  float puff = p.y < 1.1 * tall ? 0.2 * tongue + 0.4 * lift : 0.0;
  float flung = smoothstep(3.2, 4.4, r) * (1.0 - smoothstep(6.2, 9.4, r)) * (1.0 - smoothstep(-7.6, -6.2, p.z)), churn = 0.0;
  if (flung > 0.0 && p.y < 1.9){
    vec3 cq = vec3(a * 11.0 + 0.17, p.y * 0.85 - uTime * 0.9, s * 0.16);
    float big = textureLod(uNoise, cq, 0.0).g, fine = textureLod(uNoise, cq * 2.0 + 0.31, 0.0).b;
    float top = 0.3 + 1.5 * smoothstep(0.38, 0.66, textureLod(uNoise, vec3(a * 5.0 + 0.6, uTime * 0.3, s * 0.06), 0.0).b);
    churn = 0.95 * flung * smoothstep(-4.0, -1.0, p.x) * smoothstep(0.45, 0.72, big + 0.7 * (fine - 0.5)) * (1.0 - smoothstep(top * 0.3, top, p.y));
  }
  if (puff < 0.02 && p.y > 0.2 && churn <= 0.0) return 0.0;
  float roll = textureLod(uNoise, vec3(a * 43.0, p.y * 1.1 - uTime * 0.45, s * 0.3), 0.0).b;
  float d = 0.7 * exp(-p.y / 0.055) * (0.08 + 0.92 * tongue) * smoothstep(0.4, 0.6, roll);
  if (puff >= 0.02){
    float billow = textureLod(uNoise, vec3(a * 19.0 + 0.37, p.y * 2.1 - uTime * 0.5, s * 0.17), 0.0).r;
    float top = (0.16 + 0.75 * lift) * tall;
    float body = smoothstep(0.62, 0.86, billow + 0.45 * (roll - 0.5));
    d += puff * body * (1.0 - smoothstep(top * 0.4, top, p.y + (0.35 * (billow - 0.75) + 0.2 * (roll - 0.5)) * tall));
  }
  d += churn;
  vec2 l = padLocal(p.xz);
  d *= max(abs(l.x), abs(l.y)) < uPad.z ? 0.75 : 1.0;
  vec2 e0 = p.xz - uCanP[0].xz, e1 = p.xz - uCanP[1].xz;
  e0.y *= e0.y > 0.0 ? 0.3 : 1.0; e1.y *= e1.y > 0.0 ? 0.3 : 1.0;
  d *= smoothstep(0.3, 1.2, min(length(e0), length(e1)));
  vec2 st = p.xz - vec2(3.6, -3.4);
  st.y *= st.y > 0.0 ? 0.35 : 1.0;
  d *= mix(0.2, 1.0, smoothstep(1.4, 2.8, length(st)));
  d *= 1.0 - 0.55 * smoothstep(-6.0, -3.0, p.z);
  d *= mix(0.55, 1.0, smoothstep(-12.0, -7.0, p.z));
  vec2 store = abs(p.xz - vec2(4.8, -4.2)) - vec2(3.0, 2.0);
  d *= 0.25 + 0.75 * smoothstep(0.0, 1.4, length(max(store, 0.0)));
  if (p.y < 0.3){
    float skim = smoothstep(0.56, 0.74, textureLod(uNoise, vec3(a * 29.0 + 0.21, s * 0.11, uTime * 0.19), 0.0).b)
      * smoothstep(0.4, 0.66, textureLod(uNoise, vec3(a * 61.0, s * 0.32, p.y * 2.0 - uTime), 0.0).b);
    d += 1.7 * skim * exp(-p.y / 0.055);
  }
  return d * reach * k;
}
vec3 washDust(vec3 ro, vec3 rd, vec3 col, float d){
  float come = smoothstep(${(WASH_ON[0] - 0.2).toFixed(3)}, ${(WASH_ON[0] + 0.7).toFixed(3)}, uTime);
  if (come <= 0.0 || uTime > ${WASH_OFF[1].toFixed(3)} + 1.0) return col;
  float t0 = 1.4, t1 = min(d, 30.0);
  const float TOP = 2.3;
  if (rd.y < -1e-4){ t0 = max(t0, (TOP - ro.y) / rd.y); t1 = min(t1, (-0.04 - ro.y) / rd.y); }
  else if (rd.y > 1e-4) t1 = min(t1, (TOP - ro.y) / rd.y);
  else if (ro.y > TOP) return col;
  if (t1 <= t0) return col;
  float jit = fract(ign(gl_FragCoord.xy + 31.0) + 0.618034 * uNoiseFrame);
  float grow = uLite > 0.5 ? 0.12 : 0.016, least = uLite > 0.5 ? 0.32 : 0.055, most = uLite > 0.5 ? 9.0 : 0.17;
  float t = t0 + jit * clamp(t0 * grow, least, most);
  float mu = max(dot(rd, uSunDir), 0.0);
  vec3 sunC = uSunE * (0.022 + 0.055 * pow(mu, 4.0) + 0.07 * pow(mu, 24.0));
  vec3 skyC = uSkyAmb * 0.75 + skyGradient(normalize(vec3(rd.x, 0.12, rd.z))) * 0.07;
  float T = 1.0; vec3 acc = vec3(0.0);
  for (int i = 0; i < 230; i++){
    if (t >= t1 || T < 0.1) break;
    float dt = clamp(t * grow, least, most);
    vec3 p = ro + rd * t;
    float den = dustAt(p) * come;
    if (den > 0.004){
      float al = 1.0 - exp(-den * min(dt, t1 - t + 0.05) * 1.7);
      vec3 c = sunC * (0.5 + 0.5 * saturate(p.y / 0.4)) * (1.0 - 0.4 * saturate(den - 0.4)) + skyC + plumeLight(p, vec3(0.0, 1.0, 0.0)) * 0.5;
      acc += T * al * c; T *= 1.0 - al;
    }
    t += dt;
  }
  return col * T + acc;
}
bool mirrorHit = false;
vec3 mirrorTrace(vec3 p, vec3 rr){
  float t = 0.03, step_ = 0.035;
  mirrorHit = false;
  float prev = 0.0;
  for (int i = 0; i < 22; i++){
    t += step_; step_ *= 1.23;
    vec3 q = p + rr * t;
    vec4 c = uViewProj * vec4(q, 1.0);
    if (c.w <= 0.05) break;
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.002))) || any(greaterThan(uv, vec2(0.998)))) break;
    float behind = length(q - uCamPos) - sceneDistance(uv);
    if (behind > 0.01 && behind < 0.25 + step_ * 1.3){
      float a = prev, b = t;
      for (int k = 0; k < 5; k++){
        float m = 0.5 * (a + b);
        vec3 r = p + rr * m;
        vec4 cc = uViewProj * vec4(r, 1.0);
        if (length(r - uCamPos) > sceneDistance(cc.xy / cc.w * 0.5 + 0.5)) b = m; else a = m;
      }
      vec4 cc = uViewProj * vec4(p + rr * b, 1.0);
      mirrorHit = true;
      return textureLod(uBg, cc.xy / cc.w * 0.5 + 0.5, 0.0).rgb;
    }
    prev = t;
  }
  return fxSky(rr);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 col = texelFetch(uBg, ivec2(gl_FragCoord.xy), 0).rgb;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float d = sceneDistance(uv);
  if (d < 400.0){
    vec3 p = ro + rd * d;
    float ht; vec3 lp;
    float cov = traceHeli(ro, rd, d + 0.1, ht, lp);
    if (cov > 0.5 && abs(ht - d) < 0.1) col = mix(cov < 0.999 ? fxSky(rd) : col, heliShade(lp, rd), cov);
    else if (p.y > 0.8 && distance(p.xz, SOCK.xz) < 3.0){
      float tp; vec3 h = traceProps(ro, rd, d + 0.1, tp);
      if (tp > 0.0 && abs(tp - d) < 0.1) col = fxAtmos(shadeProp(ro + rd * tp, rd, h, tp), ro, ro + rd * tp);
    }
  }
  float limit = min(d, 1e4);
  if (d < 60.0){
    vec3 p = ro + rd * d;
    vec2 sdir = normalize(uSunDir.xz), across = vec2(-sdir.y, sdir.x);
    vec3 T = vec3(0.0);
    for (int k = 0; k < 9; k++){
      float side = (k & 1) == 1 ? 1.0 : -1.0;
      vec2 off = k == 0 ? vec2(0.0) : k < 5 ? across * side * (k < 3 ? 0.055 : 0.125) : sdir * side * (k < 7 ? 0.1 : 0.23);
      T += sunThroughSmoke(p + vec3(off.x, 0.015, off.y));
    }
    T /= 9.0;
    if (uKept > 0.0){
      float near = uKept * smoothstep(-0.3, 0.6, p.x) * smoothstep(-0.5, 0.5, p.z);
      if (near > 0.0){
        vec3 H = vec3(0.0);
        for (int k = 0; k < 9; k++){
          float side = (k & 1) == 1 ? 1.0 : -1.0;
          vec2 off = k == 0 ? vec2(0.0) : k < 5 ? across * side * (k < 3 ? 0.055 : 0.125) : sdir * side * (k < 7 ? 0.1 : 0.23);
          H += shadeOf(uHeld, p + vec3(off.x, 0.015, off.y));
        }
        T = min(T, mix(vec3(1.0), H / 9.0, near));
      }
    }
    vec3 Ts = max(pow(T, vec3(0.95)), vec3(mix(0.1, 0.23, uWashS)));
    float lit = smoothstep(0.2, 0.8, uTime);
    col *= 1.0 - mix(vec3(0.92, 0.82, 0.47), vec3(0.74, 0.7, 0.52), uWashS) * (1.0 - Ts) * lit;
    float foot = d * 0.79 / uViewport.y / max(-rd.y, 0.05);
    vec3 bounce = smokeBounce(p + vec3(0.0, 0.2, 0.0));
    vec3 uq = (p + vec3(0.0, 0.07, 0.0) - uDomMin) / uDomSize;
    float boxed = smoothstep(0.0, 0.1, uq.x) * smoothstep(1.0, 0.9, uq.x) * smoothstep(0.0, 0.12, uq.z) * smoothstep(1.0, 0.88, uq.z) * step(uq.y, 0.5);
    float roofed = 0.0;
    if (boxed > 0.0){
      for (int k = 0; k < 5; k++){
        vec3 off = k == 0 ? vec3(0.0) : vec3(k < 3 ? (k == 1 ? 0.2 : -0.2) : 0.0, 0.0, k < 3 ? 0.0 : (k == 3 ? 0.2 : -0.2));
        float over = atlas3(uLightRGB, clamp(uq + off / uDomSize, 0.0, 1.0), uNL, uTileL).a;
        roofed += (k == 0 ? 0.36 : 0.16) * (1.0 - exp(-over * 0.3));
      }
      roofed *= boxed * lit;
      col *= 1.0 - mix(vec3(0.74, 0.82, 0.68), vec3(0.54, 0.56, 0.48), uWashS) * roofed;
    }
    vec2 k0 = p.xz - uCanP[0].xz, k1 = p.xz - uCanP[1].xz;
    col += (0.035 + col * 0.65) * bounce * (4.6 + 4.0 * (exp(-dot(k0, k0) / 0.45) + exp(-dot(k1, k1) / 0.45)));
    float padD = p.y < 0.015 && p.y > -0.02 ? padSDF(p.xz) : 1.0;
    if (padD < 0.0){
      vec2 x = p.xz, q = padLocal(x);
      PadWet w = padWet(x);
      vec3 v = -rd;
      float lod = saturate(d / 16.0);
      vec2 loop = vec2(cos(uTime * 0.6283185), sin(uTime * 0.6283185));
      vec2 wd = x * 7.0 + loop * 1.1;
      vec2 rip = vec2(fbm2(wd, 3), fbm2(wd + 13.0 - loop * 1.6, 3)) - 0.45;
      if (uWashS > 0.01){
        const vec4 RIP[14] = vec4[14](${RIPPLES});
        vec2 wd2 = vec2(${BF[0].toFixed(4)}, ${BF[2].toFixed(4)}), sl = vec2(0.0);
        float gust = 0.3 + 0.95 * smoothstep(0.3, 0.72, vnoise2(vec2(dot(x, wd2) * 1.3 - uTime * 4.0, dot(x, vec2(-wd2.y, wd2.x)) * 1.9)));
        for (int i = 0; i < 14; i++){
          float k = length(RIP[i].xy), hold = 1.0 - smoothstep(0.3, 0.75, foot * k * 0.159);
          if (hold <= 0.0) break;
          sl += RIP[i].xy * (cos(dot(x, RIP[i].xy) - RIP[i].z * uTime + RIP[i].w) * hold / k);
        }
        rip = mix(rip * 0.006, sl * (0.0145 * gust * smoothstep(5.3, 6.5, uTime)), uWashS);
      } else rip *= 0.006;
      vec2 fine2 = (vec2(vnoise2(x * 31.0 + loop * 1.6), vnoise2(x * 31.0 + vec2(5.0) - loop.yx * 1.3)) - 0.5) * (1.0 - smoothstep(0.008, 0.022, foot));
      vec2 grit = (vec2(vnoise2(x * 63.0), vnoise2(x * 63.0 + 17.0)) - 0.5) * (1.0 - smoothstep(0.004, 0.01, foot));
      vec3 n = normalize(vec3(0.0, 1.0, 0.0) + vec3(rip.x, 0.0, rip.y) * w.puddle + vec3(fine2.x, 0.0, fine2.y) * (0.006 * w.puddle + 0.03 * w.damp * (1.0 - w.puddle)) + vec3(grit.x, 0.0, grit.y) * 0.12 * (1.0 - w.puddle) * (1.0 - lod));
      float mirror = mix(0.1 + 0.45 * w.damp, 1.0, w.puddle);
      mirror *= (1.0 - max(w.paintW, w.paintY) * mix(0.97, 0.8, w.puddle)) * (1.0 - 0.8 * w.crack) * (1.0 - 0.85 * w.frost);
      float stone = smoothstep(0.58, 0.78, vnoise2(x * 58.0)) * (1.0 - w.puddle);
      mirror *= (1.0 - 0.7 * mix(stone, 0.25, smoothstep(0.006, 0.014, foot)) * (1.0 - lod)) * (0.72 + 0.5 * vnoise2(x * vec2(2.3, 5.0) + 9.0));
      float film = smoothstep(0.3, 0.7, 0.5 * vnoise2(x * 105.0 + 3.0) + 0.5 * vnoise2(x * 230.0 + 9.0));
      mirror *= mix(0.5 + 0.75 * film, 0.87, max(w.puddle, smoothstep(0.006, 0.018, foot)));
      mirror *= smoothstep(0.0, -0.05, padD) * (1.0 - mix(0.6, 0.08, w.puddle) * uWashS);
      if (mirror > 0.02){
        vec3 rr = reflect(rd, n);
        vec2 base = uLite > 0.5 ? vec2(ign(gl_FragCoord.xy + 17.0), ign(gl_FragCoord.yx + 53.0)) : vec2(hash12(gl_FragCoord.xy + 17.0), hash12(gl_FragCoord.xy + 53.0));
        vec2 jr = fract(base + vec2(0.618034, 0.754878) * uNoiseFrame) - 0.5;
        rr += vec3(jr.x, jr.y * 0.25, jr.x * jr.y * 2.0) * (0.004 + mix(0.05, 0.014, w.puddle) * uWashS) * (0.4 + 0.6 * w.puddle);
        rr.y = max(rr.y, 0.006 + 0.06 * uWashS * w.puddle);
        rr = normalize(rr);
        float fres = 0.022 + 0.978 * pow(saturate(1.0 - dot(n, v)), 5.0);
        vec3 refl = mirrorTrace(p + vec3(0.0, 0.004, 0.0), rr);
        vec3 Tr;
        float pm = smoothstep(0.1, 0.9, w.puddle);
        int steps = int(mix(uLite > 0.5 ? 10.0 : 22.0, uLite > 0.5 ? 16.0 : 40.0, pm));
        vec4 sm = smokeAlong(p, rr, steps, Tr);
        refl = refl * Tr + sm.rgb * (1.0 + 0.5 * (1.0 - uWashS));
        refl /= 1.0 + 0.45 * max(maxc(refl) - 1.5, 0.0);
        if (!mirrorHit && pm > 0.0){
          vec3 rs = reflect(rd, n);
          vec2 g = vec2(atan(rs.x, -rs.z) - atan(uSunDir.x, -uSunDir.z), asin(clamp(rs.y, -1.0, 1.0)) - asin(uSunDir.y));
          float glit = exp(-sq(g.x / (0.026 + 0.05 * uWashS)) - sq(g.y / 0.1));
          float bars = smoothstep(0.2, 0.8, vnoise2(x * vec2(9.0, 31.0) + 3.0 + loop * 0.7));
          refl += vec3(1.5, 0.86, 0.42) * (glit * pm * (0.35 + 1.1 * bars)) * Tr;
        }
        for (int k = 0; k < 2; k++){
          if (uNoz[k].w <= 0.0) continue;
          vec3 fl = uNoz[k].xyz + vec3(0.0, 0.035, 0.0) - p;
          float b = dot(fl, rr);
          if (b <= 0.0) continue;
          refl += vec3(1.0, 0.48, 0.13) * (2.5 * uGlow[k] + 2.0 * min(uNoz[k].w, 1.0)) * exp(-max(dot(fl, fl) - b * b, 0.0) / 0.0005);
        }
        float amount = mix(fres * mix(0.5, 1.0, w.puddle), min(fres * 2.2 + 0.06, 1.0), pm);
        col += refl * amount * mirror * (1.0 - 0.55 * roofed);
      }
      float ao = 1.0;
      int mask = 0;
      for (int i = 0; i < 5; i++){ vec4 s = boundOf(i); if (s.w > 0.0 && length(p.xz - s.xz) < s.w * 1.1) mask |= 1 << i; }
      if (mask != 0){
        float a = mapProps(p + vec3(0.0, 0.022, 0.0), mask).x, b = mapProps(p + vec3(0.0, 0.085, 0.0), mask).x;
        ao = saturate(0.52 + 0.48 * a / 0.045) * saturate(0.68 + 0.32 * b / 0.13);
      }
      col *= ao;
      float spk = w.frost * (1.0 - smoothstep(0.006, 0.014, foot));
      if (spk > 0.02){
        vec2 cq = x * 80.0;
        vec3 hh = hashI3(ivec3(ivec2(floor(cq)), 77)), hj = hashI3(ivec3(ivec2(floor(cq)), 78));
        float spot = smoothstep(0.34, 0.1, length(fract(cq) - 0.5 - (hj.xy - 0.5) * 0.6));
        vec3 cn = normalize(n + (hh - 0.5) * 2.2);
        float gl = pow(max(dot(reflect(rd, cn), uSunDir), 0.0), 90.0) * step(0.74, hh.x);
        float tw = pow(max(dot(cn, normalize(v + vec3(0.2, 0.9, 0.3))), 0.0), 400.0) * step(0.9, hh.y);
        col += (uSunE * T * gl * 0.5 + uSkyAmb * tw * 2.2) * spk * spot;
      }
      col /= 1.0 + 1.1 * max(luma(col) - 0.5, 0.0);
    }
    float settled = smoothstep(0.35, 3.2, uTime) * (1.0 - smoothstep(8.75, 9.97, uTime));
    if (settled > 0.0 && abs(p.y) < 0.03){
      for (int i = 0; i < 2; i++){
        vec2 w = p.xz - (i == 0 ? vec2(0.06, 0.74) : vec2(1.655, -0.5));
        float along = -w.x - 0.12 * w.y;
        if (along < -0.55 || along > 1.9 || abs(w.y) > 1.2) continue;
        float side = w.y - 0.12 * along + (vnoise2(p.xz * 4.0 + float(i) * 11.0) - 0.5) * 0.22 * max(along, 0.2);
        float wid = 0.1 + 0.3 * max(along, 0.0);
        float streak = smoothstep(-0.1, 0.1, along) * smoothstep(1.9, 0.6, along) * exp(-side * side / (wid * wid));
        float pool = smoothstep(0.42, 0.12, length(w * vec2(0.85, 1.0)) + 0.34 * (fbm2(w * 8.0 + float(i) * 3.0, 4) - 0.47) + 0.12 * (vnoise2(w * 29.0) - 0.5));
        float lines = smoothstep(0.5, 0.78, vnoise2(vec2(along * 11.0, side * 30.0) + float(i) * 13.0)) * smoothstep(0.3, 0.62, vnoise2(p.xz * 17.0 + 5.0));
        float m = max(pool, streak * 0.8);
        if (m <= 0.0) continue;
        float patchy = smoothstep(0.36, 0.64, fbm2(vec2(along * 7.0, side * 9.0) + float(i) * 7.0, 4));
        float grains = smoothstep(0.56, 0.8, vnoise2(p.xz * 61.0 + float(i) * 3.0)) * (1.0 - smoothstep(0.006, 0.018, foot));
        float cover = saturate(m * (0.02 + 0.24 * patchy + 0.55 * patchy * lines + 1.05 * grains) + pool * pool * (0.04 + 0.34 * patchy * (0.35 + lines)) * (1.0 + 0.6 * float(i))) * settled;
        float wet = 0.0, damp = 0.0;
        if (padSDF(p.xz) < 0.0){ PadWet dw = padWet(p.xz); wet = dw.puddle; damp = dw.damp * (1.0 - dw.puddle); }
        cover *= 1.0 - 0.55 * wet;
        vec3 dye = i == 0 ? vec3(1.85, 0.15, 1.22) : vec3(0.07, 1.3, 1.55);
        col = mix(col, dye * (luma(col) * (0.95 - 0.15 * damp - 0.12 * wet) + 0.02 + 0.014 * pool), cover * 0.9);
      }
    }
    for (int k = 0; k < 2; k++){
      if (uNoz[k].w <= 0.0) continue;
      vec3 L = uNoz[k].xyz - p;
      float d2 = dot(L, L);
      if (d2 > 2.0) continue;
      float flick = 0.72 + 0.56 * vnoise2(vec2(uTime * 23.0, float(k) * 9.0));
      float pw = (uGlow[k] * 0.09 + min(uNoz[k].w, 1.2) * 0.038) * flick * max(L.y / sqrt(d2), 0.0) / (d2 + 0.03)
        * smoothstep(0.035, 0.1, length(p.xz - uCanP[k].xz));
      col += (col * 1.6 + 0.022) * vec3(1.0, 0.42, 0.1) * pw;
    }
    if (p.y < 0.1) col += (col * 0.6 + 0.006) * uSpotCol * (spotAt(p, uSpotPos, uSpotDir, 0.982, 0.997) * normalize(uSpotPos - p).y * smoothstep(0.1, 0.03, p.y));
    if (abs(p.y) < 0.03){
      float pool = 0.0;
      for (int i = 0; i < 12; i++){ vec2 w = p.xz - lampPos(i).xz; pool += exp(-max(dot(w, w) - 0.004, 0.0) / 0.035); }
      col += (col * 0.9 + 0.012) * vec3(1.0, 0.4, 0.06) * pool * 0.11;
    }
  }
  if (d > 8.0 && d < 420.0) col = farShadow(col, ro + rd * d, d);
  col = stovePipe(ro, rd, col, limit);
  col = valleyFog(ro, rd, col, d);
  col = washDust(ro, rd, col, d);
  col = mast(ro, rd, col, limit);
  col = hutWindow(ro, rd, col, limit);
  col = stoveSmoke(ro, rd, col, limit);
  col = rotors(ro, rd, col, limit);
  col += heliLights(ro, rd, limit);
  col += beam(ro, rd, min(d, 60.0));
  for (int i = 0; i < 12; i++){
    vec3 l = lampPos(i) + vec3(0.0, 0.044, 0.0) - ro;
    float b = dot(l, rd);
    if (b <= 0.0 || b > limit + 0.08) continue;
    float d2 = max(dot(l, l) - b * b, 0.0);
    col += vec3(1.0, 0.44, 0.07) * (0.00004 / (d2 + 0.0004)) * 0.22;
  }
  o = vec4(col, 1.0);
}`;

  const SPARK_UPDATE = `
uniform vec4 uNoz[3];
uniform vec4 uJet[3];
uniform vec4 uIgn, uWindG, uWash;
uniform vec2 uG;
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  int e = id % 2;
  if (life <= 0.0 || age >= life){
    life = 0.0; age = 0.0;
    if (uNoz[e].w <= 0.1) return;
    vec4 h = rnd4(id, uStepIndex * 3 + 1), g = rnd4(id, uStepIndex * 3 + 2);
    float pop = 1.0 - smoothstep(0.03, 0.32, t - uIgn[e]);
    float spit = smoothstep(0.72, 0.92, vnoise(vec3(t * 6.0, float(e) * 17.0, 0.3)));
    float fizz = smoothstep(0.3, 0.8, vnoise(vec3(t * 13.0, float(e) * 29.0, 1.7))) * (1.0 - 0.6 * min(uWash.w * 4.0, 1.0));
    if (h.x > 0.08 * pop * pop + 0.009 * spit + 0.022 * fizz) return;
    vec3 d = uJet[e].xyz;
    vec3 j = sphereDir(g.xy);
    j.y = abs(j.y);
    pos = uNoz[e].xyz + d * 0.008 + j * 0.012;
    bool slag = h.w > 0.82;
    float reach = mix(0.55, 1.0, pop);
    vel = slag ? normalize(d * 0.5 + vec3(j.x * 1.4, j.y * 0.6, j.z * 1.4)) * (0.5 + 1.1 * g.w) * reach : normalize(d + j * (0.35 + 0.8 * g.z * g.z + 0.4 * pop)) * (0.9 + 2.8 * g.w * g.w) * reach;
    life = (slag ? 0.4 + 0.8 * h.y : 0.05 + 0.2 * h.y * h.y) * mix(0.55, 1.0, pop);
    data = vec4(h.z, h.w, float(e), slag ? 1.0 : 0.0);
    return;
  }
  if (data.w > 0.5 && pos.y <= 0.0065 && abs(vel.y) < 0.3 && uWash.w < 0.05){ pos.y = 0.006; vel = vec3(0.0); return; }
  vec2 rel = pos.xz - uG;
  vec3 blast = vec3(rel.x, 0.0, rel.y) / max(length(rel), 0.5) * uWash.w * 6.0;
  vel.y -= 6.5 * dt;
  vel += (uWindG.xyz + blast - vel) * min(1.0, 1.6 * dt) * (data.w > 0.5 ? 0.35 : 1.0);
  vel += curlT(pos * 2.0 + data.y * 3.0) * 1.5 * dt;
  pos += vel * dt;
  if (pos.y < 0.006 && vel.y < 0.0){ pos.y = 0.006; vel.y *= -0.32; vel.xz *= 0.6; age += 0.12 * life; }
}`;
  const SPARK_LOOK = `
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float flick = 0.7 + 0.3 * sin(age * (40.0 + 60.0 * data.x) + data.y * 40.0);
  color = blackbodyColor(mix(2500.0, 1350.0, pow(u, 0.6))) * mix(9.0, 1.2, sqrt(u)) * flick * (1.0 - smoothstep(0.7, 1.0, u)) * (1.0 - smoothstep(9.5, 9.9, t));
  color *= 1.0 - 0.75 * smoothstep(0.2, 1.0, -vel.y);
  color *= 1.0 - 0.85 * smoothstep(0.05, 0.45, -vel.y) * smoothstep(0.015, 0.04, pos.y) * (1.0 - smoothstep(0.22, 0.32, pos.y));
  size = 0.0011 + 0.0016 * data.x * data.x * data.x;
  stretch = 0.8 + 0.7 * data.y * data.y;
  color *= mix(1.0, 0.25 * (1.0 - smoothstep(0.02, 0.35, u)), 1.0 - smoothstep(0.008, 0.035, pos.y));
}`;
  const SPRAY_UPDATE = `
uniform vec4 uWash, uIgn;
uniform vec4 uNoz[3];
${WASHLIB}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  bool soft = (id % 3) == 0;
  bool flake = !soft && (id % 5) == 1;
  if (id % 89 == 7 || id % 89 == 40){
    int e = id % 89 == 7 ? 0 : 1;
    float s = t - uIgn[e];
    if (s >= 0.0 && s < 0.03 && uNoz[e].w > 0.0 && (life <= 0.0 || age >= life)){
      vec4 h = rnd4(id, uStepIndex * 7 + 9);
      float a = h.x * 6.2832, sp = 0.5 + 1.7 * h.y * h.y;
      pos = vec3(uNoz[e].x + 0.07 * cos(a), 0.01, uNoz[e].z + 0.07 * sin(a));
      vel = vec3(cos(a) * sp, 0.7 + 1.5 * h.z, sin(a) * sp);
      age = 0.0; life = 0.25 + 0.4 * h.w;
      data = vec4(h.z, h.w, h.y, 0.0);
      return;
    }
  }
  if (life <= 0.0 || age >= life){
    life = 0.0; age = 0.0;
    vec4 h = rnd4(id, uStepIndex * 7 + 5), k = rnd4(id, uStepIndex * 7 + 6);
    if (flake){
      vec3 f = vec3(-3.6 + 8.6 * h.y, 0.05 + 1.3 * h.z * h.z, -4.5 + 7.6 * h.w);
      float fk; vec3 fv = washVel(vec3(f.x, 0.3, f.z), t, fk);
      if (fk < 0.05 || h.x > (0.017 - 0.006 * smoothstep(0.3, 0.75, f.y)) * fk) return;
      pos = f;
      vel = fv * (0.55 + 0.6 * k.z) + vec3(0.0, 0.8 * (k.w - 0.35), 0.0);
      life = 0.45 + 0.8 * k.y;
      data = vec4(k.z, k.w, h.y, 2.0);
      return;
    }
    vec3 p = vec3(-3.8 + 11.5 * h.y, 0.012, -6.0 + 9.0 * h.z);
    if (soft && h.w > 0.5) p = vec3(1.5 + 6.5 * h.y, 0.02, -9.5 + 6.5 * h.z);
    float wk; vec3 wv = washVel(vec3(p.x, 0.14, p.z), t, wk);
    if (wk < 0.05) return;
    float bite = vnoise(vec3(p.x * 1.1 - t * 5.0, p.z * 1.7, t * 2.1));
    if (h.x > (soft ? 0.9 : 0.32) * wk * smoothstep(0.4, 0.76, bite) * smoothstep(1.2, 5.0, length(wv.xz))) return;
    vec4 j = rnd4(id, uStepIndex * 7 + 2);
    pos = p + (j.xyz - 0.5) * vec3(0.3, 0.02, 0.3);
    vel = wv * (soft ? 0.4 : 0.5 + 0.6 * k.z) + vec3(k.w - 0.5, soft ? 0.2 + 0.5 * h.w : 0.35 + 2.0 * h.w * h.w, k.x - 0.5) * vec3(0.7, 1.0, 0.7);
    vel.y = abs(vel.y);
    life = soft ? 0.45 + 0.6 * k.y : 0.3 + 0.75 * k.y;
    data = vec4(k.z, k.w, h.y, soft ? 1.0 : 0.0);
    return;
  }
  float wk; vec3 wv = washVel(pos, t, wk);
  vec3 air = wv + curlT(pos * 1.6 + vec3(t * 1.7, 0.0, 0.0)) * (data.w > 1.5 ? 2.4 : data.w > 0.5 ? 3.2 : 1.4) * wk;
  vel += (air - vel) * min(1.0, (data.w > 1.5 ? 2.6 : data.w > 0.5 ? 3.5 : 1.8) * dt);
  vel.y -= (data.w > 1.5 ? 0.7 : data.w > 0.5 ? 0.3 : 4.0) * dt;
  pos += vel * dt;
  if (pos.y < 0.004){ pos.y = 0.004; vel.y = abs(vel.y) * 0.35; vel.xz *= 0.75; }
}`;
  const SPRAY_LOOK = `
#include <noise>
uniform vec3 uSunDir;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  vec3 view = normalize(pos - uCamPos);
  float mu = max(dot(view, uSunDir), 0.0);
  float u = age / life;
  if (data.w > 1.5){
    float fade = smoothstep(0.0, 0.07, age) * (1.0 - smoothstep(0.6, 1.0, u)) * smoothstep(0.9, 2.2, length(pos - uCamPos));
    vec3 lit = vec3(0.36, 0.42, 0.58) + vec3(1.0, 0.84, 0.7) * (0.3 + 1.5 * pow(mu, 8.0));
    float behind = 0.0;
    for (int k = -5; k <= 8; k++){
      vec3 q = pos + view * (0.13 * float(k));
      if (inFluid(q)) behind += fluidScal(q).z;
    }
    fade *= exp(-behind * 2.0);
    float high = smoothstep(0.25, 0.65, pos.y);
    alpha = mix((0.08 + 0.15 * data.x) * (1.0 + pow(mu, 3.0)), 0.022 + 0.05 * data.x, high) * fade;
    color = lit * alpha;
    size = mix(0.004 + 0.008 * data.y * data.y * data.y, 0.0022 + 0.004 * data.y * data.y * data.y, high);
    stretch = mix(0.35 + 0.3 * data.z, 0.25 + 0.2 * data.z, high);
  } else if (data.w > 0.5){
    float gust = smoothstep(0.34, 0.74, vnoise(vec3(pos.x * 2.1 + t * 6.0, pos.z * 2.6, t * 3.0)));
    stretch = 3.5 + 4.0 * data.z;
    float over = 0.0;
    for (int s = 0; s <= 3; s++){
      vec3 m = pos - vel * (uShutter * stretch * float(s) / 3.0);
      for (int k = -5; k <= 5; k++){
        vec3 q = m + view * (0.17 * float(k));
        if (inFluid(q)) over += fluidScal(q).z;
      }
    }
    alpha = (0.055 + 0.085 * data.x) * smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.45, 1.0, u)) * gust * exp(-over * 0.9) * smoothstep(0.45, 0.14, pos.y);
    color = (vec3(0.2, 0.23, 0.32) + vec3(1.0, 0.6, 0.28) * (0.06 + 0.45 * pow(mu, 6.0))) * alpha;
    size = 0.014 + 0.022 * data.y + 0.045 * age;
  } else {
    float fade = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.55, 1.0, u));
    float near = 0.0;
    for (int k = -5; k <= 8; k++){
      vec3 q = pos + view * (0.13 * float(k));
      if (inFluid(q)) near += fluidScal(q).z;
    }
    fade *= exp(-near * 2.5);
    vec3 lit = vec3(0.14, 0.17, 0.28) + vec3(1.0, 0.55, 0.22) * (0.16 + 1.8 * pow(mu, 8.0));
    alpha = (0.09 + 0.15 * data.x) * fade * smoothstep(0.42, 0.12, pos.y) * (1.0 + 0.7 * pow(mu, 3.0));
    color = lit * 1.15 * alpha;
    size = 0.0035 + 0.006 * data.y * data.y * data.y;
    stretch = 0.45 + 0.4 * data.z;
  }
  float seam = 1.0 - smoothstep(9.3, 9.85, t);
  alpha *= seam;
  color *= seam;
}`;
  const HAZE = `
#include <common>
#include <noise>
#include <camera>
uniform vec4 uNoz[3];
uniform vec4 uJet[3];
uniform vec3 uExh;
uniform float uTime;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float asp = uViewport.x / uViewport.y;
  vec2 off = vec2(0.0);
  for (int i = 0; i < 3; i++){
    if (uNoz[i].w <= 0.0) continue;
    vec3 c3 = uNoz[i].xyz + uJet[i].xyz * 0.11;
    vec4 c = uViewProj * vec4(c3, 1.0);
    if (c.w < 0.1) continue;
    float sz = 0.12 / length(c3 - uCamPos);
    vec2 d = (uv - (c.xy / c.w * 0.5 + 0.5)) * vec2(asp, 1.0);
    float k = exp(-dot(d, d) / (sz * sz));
    vec2 q = uv * vec2(asp, 1.0) * 55.0 - vec2(0.0, uTime * 8.0);
    off += (vec2(vnoise2(q), vnoise2(q + 31.0)) - 0.5) * k * 0.0028 * uNoz[i].w;
  }
  vec4 c = uViewProj * vec4(uExh, 1.0);
  if (c.w > 0.1){
    float sz = 0.5 / length(uExh - uCamPos);
    vec2 d = (uv - (c.xy / c.w * 0.5 + 0.5)) * vec2(asp, 1.0);
    float k = exp(-dot(d, d) / (sz * sz));
    vec2 q = uv * vec2(asp, 1.0) * 120.0 - vec2(uTime * 23.0, uTime * 7.0);
    off += (vec2(vnoise2(q), vnoise2(q + 17.0)) - 0.5) * k * 0.004;
  }
  o = vec4(off, 0.0, 0.0);
}`;

  const inPad = (x, z, m) => {
    const c = Math.cos(PAD[3]), s = Math.sin(PAD[3]), dx = x - PAD[0], dz = z - PAD[1];
    return Math.max(Math.abs(c * dx + s * dz), Math.abs(-s * dx + c * dz)) < PAD[2] + m;
  };
  const hash3x = (ix, iy, iz) => {
    let x = (Math.imul(ix, 1664525) + 1013904223) | 0, y = (Math.imul(iy, 1664525) + 1013904223) | 0, z = (Math.imul(iz, 1664525) + 1013904223) | 0;
    x = (x + Math.imul(y, z)) | 0; y = (y + Math.imul(z, x)) | 0; z = (z + Math.imul(x, y)) | 0;
    x ^= x >>> 16; y ^= y >>> 16; z ^= z >>> 16;
    x = (x + Math.imul(y, z)) | 0;
    return (x >>> 8) / 16777216;
  };
  const vnoise2 = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = hash3x(i, j, 3), b = hash3x(i + 1, j, 3), d = hash3x(i, j + 1, 3), e = hash3x(i + 1, j + 1, 3);
    return (a + (b - a) * ux) * (1 - uy) + (d + (e - d) * ux) * uy;
  };
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const channelX = (u) => -0.24 * u + (0.5 + 2.6 * sstep(8, 45, u)) * Math.sin(u * 0.165 + 0.9) + 0.35 * Math.sin(u * 0.47 + 2.2);
  const channelW = (u) => 0.34 + 0.009 * Math.max(u - 6, 0) + 0.9 * Math.exp(-(((u - 33) / 6) ** 2)) + 2.2 * Math.exp(-(((u - 70) / 11) ** 2)) + 0.1 * Math.sin(u * 1.3);
  const channelD = (x, z) => {
    const u = -z;
    if (u < 4 || u > 112) return 10;
    return Math.abs(x - channelX(u)) - channelW(u) * sstep(4.5, 7.5, u) * (1 - sstep(100, 112, u)) + 8 * (1 - sstep(4, 5.5, u));
  };
  const driftRaw = (x, z) => {
    const qx = x * 0.5, qy = z * 1.45 + (vnoise2(x * 0.37 + 3.1, z * 0.37 + 3.1) - 0.5) * 1.3;
    return vnoise2(qx, qy) * 0.68 + vnoise2(qx * 2.4 + 11, qy * 2.4 + 11) * 0.32;
  };
  const driftAt = (x, z) => sstep(0.655, 0.725, Math.max(driftRaw(x, z), driftRaw(x + 0.55, z) - 0.04, driftRaw(x + 1.3, z + 0.02) - 0.09) + 0.18 * (vnoise2(x * 0.16 + 7.7, z * 0.16 + 7.7) - 0.5));

  const HEIGHT = `${LAND}
float fxHeight(vec2 p){
    float r = length(p);
    vec2 q = p - vec2(${PAD[0]}, ${PAD[1]});
    float off = smoothstep(2.7, 4.2, max(abs(q.x), abs(q.y)));
    float near = off * (0.05 * tfbm(p * 0.45, 4) + 0.035 * tfbm(p * 1.8, 3) - 0.012);
    float hm = smoothstep(3.6, 6.0, r) * (1.0 - smoothstep(30.0, 45.0, r)) * smoothstep(-0.15, 0.3, tfbm(p * 0.3 + 9.0, 2));
    near += off * hm * 0.12 * sq(1.0 - abs(tnoised(p * 1.7 + 5.0).x));
    float roll = tstage(p, 9.0, 34.0) * (0.9 * tfbm(p * 0.055, 5) + 0.25 * tfbm(p * 0.23, 3));
    float az = atan(p.x, -p.y);
    float dip = exp(-sq((az + 0.234) / 0.3));
    float ring = tstage(p, 50.0, 190.0);
    float peaks = ring * ring * (6.0 + 46.0 * tridge(p * 0.011 + 2.0, 8)) * (1.0 - 0.8 * dip);
    peaks += ring * ring * ring * 3.0 * (tridge(p * 0.055 + 11.0, 4) - 0.35) * (1.0 - 0.8 * dip);
    peaks = 8.5 * (1.0 - exp(-max(peaks, 0.0) / 8.5)) + min(peaks, 0.0);
    float c = cos(${PAD[3]}), s = sin(${PAD[3]});
    float edge = max(abs(c * q.x + s * q.y), abs(-s * q.x + c * q.y)) - ${PAD[2]};
    float lip = -0.045 * smoothstep(0.0, 0.07, edge) * (1.0 - smoothstep(0.5, 1.4, edge));
    float band = smoothstep(16.0, 28.0, r) * (1.0 - smoothstep(55.0, 75.0, r));
    float moundW = band * smoothstep(-0.05, 0.35, tfbm(p * 0.075 + 7.0, 3));
    float mound = moundW * (0.3 + 2.1 * tridge(p * 0.085 + 3.0, 5) + 0.12 * tridge(p * 0.9 + 1.0, 3));
    float h = near + lip + roll * (1.0 - 0.6 * dip) + peaks + mound * (1.0 - 0.55 * dip);
    h = mix(h, -0.12, 1.0 - smoothstep(4.0, 8.5, length(p - vec2(${HUT[0].toFixed(2)}, ${HUT[2].toFixed(2)}))));
    float u = -p.y;
    float dc = smChannel(p);
    float wl = smWater(p.y);
    float keep = smoothstep(0.1, min(3.0 + 0.1 * max(u, 0.0), 9.0), dc);
    h = mix(wl + 0.035 + 0.02 * tnoised(p * 2.7).x, h, keep);
    h = mix(h, max(h, wl + 0.02), 1.0 - smoothstep(3.0, 7.0, dc));
    if (dc < 0.0) h = wl;
    h += 0.08 * smDrift(p) * off * smoothstep(0.1, 0.5, dc) * (1.0 - smoothstep(28.0, 45.0, r));
    return h;
  }`;

  const STANDS = [[36, -68, 7, 9], [56, -90, 10, 13], [22, -118, 9, 10], [-52, -128, 13, 12],
    [-46, -66, 6, 7], [-64, -70, 7, 6], [-92, -116, 12, 10], [36, -50, 5, 5], [52, -62, 8, 10], [72, -108, 14, 12], [-44, -112, 7, 8], [18, -144, 11, 10]];
  const standTrees = () => {
    const R = FX.rng(4021), out = [];
    const open = (x, z) => channelD(x, z) >= 4.0 && Math.hypot(x - HUT[0], z - HUT[2]) >= 9;
    for (const [cx, cz, rad, n] of STANDS) {
      const cap = cx === 36 && cz === -68 ? 1.0 : 9;
      for (let i = 0; i < n; i++) {
        const a = R() * Math.PI * 2, r = rad * Math.pow(R(), 0.8), u = R(), sc = R(), stretch = R();
        const x = cx + Math.cos(a) * r * (1.2 + 1.1 * stretch), z = cz + Math.sin(a) * r * 0.75;
        if (!open(x, z)) continue;
        const scale = Math.min(cap, Math.max(0.42, (0.4 + 1.2 * Math.pow(sc, 1.7)) * (1.15 - 0.5 * r / rad) * (u > 0.88 ? 1.38 : 1.0)));
        out.push([x, z, 'spruce', scale, R() * 6.28]);
        if (scale > 0.85 && R() < 0.55) {
          const b = R() * Math.PI * 2, d = 0.9 + 1.1 * R(), x2 = x + Math.cos(b) * d, z2 = z + 0.5 * Math.sin(b) * d;
          if (open(x2, z2)) out.push([x2, z2, 'spruce', scale * (0.42 + 0.22 * R()), R() * 6.28]);
        }
      }
    }
    return out;
  };

  const FENCE = [[9.5, -16.8], [10.6, -26], [10.2, -36], [11.2, -46], [12.6, -55.5]];
  const segDist2 = (x, z, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, h = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * h, z - az - dz * h);
  };
  const dressWorld = (world) => {
    const rocks = world.rocks;
    for (const r of rocks.placed.slice()) {
      if (!rocks.placed.includes(r)) continue;
      if (r.kind === 'boulder' && (Math.hypot(r.x + 19.5, r.z + 45) < 9 || (r.scale > 0.45 && channelD(r.x, r.z) < r.radius * 0.8))) rocks.remove(r);
      else if (r.scale > 0.3 && FENCE.some(([ax, az], i) => i + 1 < FENCE.length && segDist2(r.x, r.z, ax, az, FENCE[i + 1][0], FENCE[i + 1][1]) < r.radius + 0.4)) rocks.remove(r);
    }
    for (const r of rocks.placed.slice()) {
      const a = (Math.atan2(r.x - 0.55, 4.95 - r.z) * 180) / Math.PI, d = Math.hypot(r.x - 0.55, r.z - 4.95);
      if (rocks.placed.includes(r) && r.height > 0.45 && a > 9 && a < 24.5 && d > 17 && d < 90) rocks.remove(r);
    }
    for (const r of rocks.placed.slice()) if (r.kind === 'boulder' && r.x > 7.5 && r.x < 9.5 && r.z > -13.5 && r.z < -11.5) rocks.remove(r);
    rocks.add('outcrop', { pos: [-20.5, -46], scale: 2.1, variant: 1, yaw: 0.35, squash: [1.3, 0.72, 1.0] });
    rocks.add('slab', { pos: [-17.4, -43.2], scale: 0.62, yaw: 2.1, tilt: 0.3 });
    rocks.add('block', { pos: [-18.6, -42.6], scale: 0.45, yaw: 0.4, tilt: 0.5 });
    rocks.add('stone', { pos: [-16.4, -44.8], scale: 0.3 });
    for (const [x, z, sc, yaw] of [[-10.6, -11.6, 0.44, 1.1], [-13.7, -21.4, 0.66, 0.3], [-9.2, -17.0, 0.36, 2.2], [-17.5, -31.0, 0.8, 4.0], [-7.5, -26.0, 0.32, 1.7],
      [-0.5, -22.0, 0.3, 0.9], [2.1, -35.0, 0.58, 5.2], [3.6, -19.0, 0.4, 2.9], [1.2, -44.0, 0.68, 0.5], [5.8, -29.0, 0.34, 1.4], [-4.0, -52.0, 0.8, 2.0]]) {
      if (channelD(x, z) > sc + 0.25) rocks.add('boulder', { pos: [x, z], scale: sc, yaw, apron: false });
    }
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1 + 0.3, d = 0.2 + 0.07 * ((i * 7) % 3);
      rocks.add('stone', { pos: [SOCK[0] + Math.cos(a) * d, SOCK[2] + Math.sin(a) * d], scale: 0.07 + 0.025 * ((i * 5) % 3), apron: false });
    }
    rocks.scatter({ kind: 'stone', count: 90, ring: [17, 46], scale: [0.08, 0.22], bias: 2.2, cluster: 5, spread: 1.8 });
    world.far = bakeFar(world);
    world.mastY = world.heightAt(19.5, -67) - 0.1;
    world.hutWin = [HUT[0] + 2.05 * Math.cos(HUT_YAW) + 1.88 * Math.sin(HUT_YAW), world.heightAt(HUT[0], HUT[2]) - 0.04 + 1.75, HUT[2] - 2.05 * Math.sin(HUT_YAW) + 1.88 * Math.cos(HUT_YAW)];
    world.hutChim = [HUT[0] - 1.5 * Math.cos(HUT_YAW) - 0.35 * Math.sin(HUT_YAW), world.heightAt(HUT[0], HUT[2]) - 0.04 + 4.95, HUT[2] + 1.5 * Math.sin(HUT_YAW) - 0.35 * Math.cos(HUT_YAW)];
    return world;
  };

  const halfFloat = (() => {
    const f = new Float32Array(1), u = new Uint32Array(f.buffer);
    return (v) => {
      f[0] = v;
      const x = u[0], sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 112;
      return e <= 0 ? sign : e >= 31 ? sign | 0x7bff : sign | (e << 10) | ((x >>> 13) & 0x3ff);
    };
  })();
  const bakeFar = (world) => {
    const u0 = -72, du = 144, z0 = -130, dz = 142, nu = 512, nz = 768;
    const k = SUN[0] / SUN[2], cu = du / nu, cz = dz / nz;
    const drop = (cz * Math.hypot(1, k) * SUN[1]) / Math.hypot(SUN[0], SUN[2]);
    const ground = new Float32Array(nu * nz);
    for (let j = 0; j < nz; j++) {
      const z = z0 + (j + 0.5) * cz;
      for (let i = 0; i < nu; i++) ground[j * nu + i] = world.heightAt(u0 + (i + 0.5) * cu + k * z, z);
    }
    const occ = ground.slice(), bed = new Float32Array(nu * nz);
    const stamp = (x, z, reach, top, into = occ) => {
      const j0 = Math.max(0, Math.floor((z - reach - z0) / cz)), j1 = Math.min(nz - 1, Math.ceil((z + reach - z0) / cz));
      for (let j = j0; j <= j1; j++) {
        const pz = z0 + (j + 0.5) * cz;
        const i0 = Math.max(0, Math.floor((x - reach - k * pz - u0) / cu)), i1 = Math.min(nu - 1, Math.ceil((x + reach - k * pz - u0) / cu));
        for (let i = i0; i <= i1; i++) {
          const h = top(u0 + (i + 0.5) * cu + k * pz - x, pz - z), n = j * nu + i;
          if (h > into[n]) into[n] = h;
        }
      }
    };
    for (const t of world.trees?.trees || []) {
      const r = t.r * 0.8;
      if (t.h > 0.6 && r > 0.05) stamp(t.x, t.z, r, (dx, dz2) => { const q = Math.hypot(dx, dz2) / r; return q < 1 ? t.y + t.h * (1 - q) : -1e9; });
      if (t.h > 0.6) stamp(t.x, t.z, 1.9 * t.r + 0.5, (dx, dz2) => 1 - Math.hypot(dx * 0.8, dz2) / (1.9 * t.r + 0.5), bed);
    }
    for (const rk of world.rocks?.placed || []) {
      const r = rk.radius * 0.9;
      if (r > 0.25) stamp(rk.x, rk.z, r, (dx, dz2) => { const q = (dx * dx + dz2 * dz2) / (r * r); return q < 1 ? rk.y + rk.height * Math.sqrt(1 - q) : -1e9; });
    }
    const box = (x, z, yaw, hx, hz, top) => {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      stamp(x, z, Math.hypot(hx, hz), (dx, dz2) => (Math.abs(c * dx - s * dz2) < hx && Math.abs(s * dx + c * dz2) < hz ? top : -1e9));
    };
    box(HUT[0], HUT[2], HUT_YAW, 2.7, 2.0, world.heightAt(HUT[0], HUT[2]) + 3.6);
    box(13, -19, -0.55, 3.05, 1.22, world.heightAt(13, -19) + 2.5);
    const roof = new Float32Array(nu * nz);
    for (let i = 0; i < nu; i++) roof[i] = ground[i] - 1;
    for (let n = nu; n < nu * nz; n++) roof[n] = Math.max(occ[n - nu], roof[n - nu]) - drop;
    const data = new Uint16Array(nu * nz * 4);
    for (let n = 0; n < nu * nz; n++) { data[n * 4] = halfFloat(roof[n]); data[n * 4 + 1] = halfFloat(ground[n]); data[n * 4 + 2] = halfFloat(bed[n]); }
    return { tex: world.G.tex2D(nu, nz, { format: 'rgba16f', filter: 'linear', data }), area: [u0, z0, du, dz], k };
  };

  const crateStack = () => {
    const S = 0.62, at = [4.0, -2.55], yaw = -0.35, ux = Math.cos(yaw), uz = -Math.sin(yaw), out = [];
    for (const [along, up, turn] of [[0, 0, 0], [0.96, 0, 0.14], [0.47, 0.9, 0.4]]) {
      const pos = [at[0] + ux * along * S, at[1] + uz * along * S];
      const one = (scale, lift, extra) => ({ kind: 'crate', pos, yaw: yaw + turn, stack: 1, variant: 0, scale, sink: -lift / scale, align: 0, apron: false, ...extra });
      out.push(one(S, up * S, { clearRocks: true }), one(S * 0.84, up * S + 0.045, {}));
    }
    return out;
  };

  function worldSpec(ctx, uniforms) {
    const bare = (x, z) => {
      if (inPad(x, z, 0.06)) return 0;
      const dc = channelD(x, z);
      if (dc < 0.12) return 0;
      const sn = driftAt(x, z);
      if (sn > 0.8) return hash3x(Math.floor(x * 7), Math.floor(z * 7), 5) < 0.14 ? 0.85 : 0;
      let m = 1.05 + 0.85 * vnoise2(x * 0.31 + 3, z * 0.31 + 7);
      if (sn > 0.06) m = Math.max(m, 1.35) * (1 - 0.45 * sstep(0.4, 0.8, sn));
      return m * (0.45 + 0.55 * sstep(0.2, 2.0, dc)) * (1 - 0.75 * sstep(2.2, 2.9, z));
    };
    const lobes = (x, z) => (bare(x, z) > 0 ? sstep(0.45, 0.6, vnoise2(x * 0.23 + 31, z * 0.23 + 5) * 0.65 + vnoise2(x * 0.75, z * 0.75) * 0.35) * sstep(0.4, 1.8, channelD(x, z)) : 0);
    return {
      preset: 'dawn',
      sky: {
        sunDir: SUN, sun: [5.0, 2.3, 1.05], ambSky: [0.15, 0.19, 0.265], ambGround: [0.3, 0.22, 0.18], exposure: 1.0,
        air: { haze: 1.9, warm: 0.85, elevation: 2.4, albedo: 0.7, gain: 0.32, gold: 1 }, weather: { kind: 'cumulus', cover: 0.4, tall: 0.7, size: 0.8, clump: 0.55, seed: 3, high: 0.4 },
        top: [0.002, 0.024, 0.15], horizon: [0.06, 0.16, 0.36], sunHorizon: [1.7, 0.72, 0.12], emberFall: 5.5,
        band: [0.022, 0.034, 0.048], belt: 0.34,
        cloudCol: [0.075, 0.072, 0.13], cloudSunY: -0.03, cloudSun: 1.15, cloudAmb: 0.85, aureole: 0.42, stars: 0, disc: 0.2,
        cloudType: 'stratocu', clouds: 0.44, cloudSeed: 2.96, cloudScale: 1.04, cirrus: 0.36, cloudBank: 0.5, snow: 0.95, ridge: [0.185, 0.05, 0.012, 0.48], ridgeSeed: 3, ridgeCol: [0.035, 0.035, 0.075], fog: [0.0027, 0.13, 0, 0.82],
        plain: [0.07, 0.065, 0.062], plainB: [0.32, 0.36, 0.48], lakes: 0.4, forest: 0.35, shafts: 0.18,
      },
      materials: ['concrete'],
      shadowCenter: [0, 0, -3], shadowRadius: 15,
      terrain: {
        size: 500, inner: 30, height: HEIGHT,
        layers: { base: 'soil', patch: 'gravel', peak: 'snow' },
        splat: SPLAT, mod: GROUNDMOD, uniforms, macro: 0.16, flood: [0.001, 1, 0],
      },
      rocks: {
        style: 'granite', cover: 'snow', coverAmount: 0.44, layout: 'none', seed: 11, dirtColor: [0.055, 0.04, 0.028],
        scatter: [
          { kind: 'scree', count: 260, ring: [3.6, 15], scale: [0.02, 0.085], bias: 2, cluster: 9, spread: 5 },
          { kind: 'stone', count: 36, ring: [4.4, 18], scale: [0.09, 0.28], cluster: 3, spread: 2.2, avoid: [[0, 5, 2.6]] },
          { kind: 'boulder', count: 22, ring: [10, 34], arc: [Math.PI * 0.35, Math.PI * 1.65], scale: [0.35, 1.4], cluster: 3, avoid: [[-3, -13, 4]] },
          { kind: 'boulder', count: 46, ring: [22, 62], scale: [0.4, 2.3], bias: 2, cluster: 6, spread: 4 },
        ],
        place: [
          { kind: 'boulder', pos: [-3.5, -1.7], scale: 0.5, variant: 3, yaw: 2.2, coverAmount: 0.78 }, { kind: 'stone', pos: [-3.05, -1.1], scale: 0.22 },
          { kind: 'boulder', pos: [-4.2, -2.3], scale: 0.3, variant: 4, coverAmount: 0.66 }, { kind: 'stone', pos: [-2.8, 2.6], scale: 0.17 },
          { kind: 'slab', pos: [3.9, 1.6], scale: 0.42 }, { kind: 'stone', pos: [3.4, 2.4], scale: 0.14 },
        ],
      },
      props: {
        stage: 3.4, emit: 0, cover: 'snow', coverAmount: 0.15, seed: 5, dirt: 1, dirtColor: [0.055, 0.04, 0.028],
        place: [
          ...crateStack(),
          { kind: 'barrel', pos: [2.4, -4.45], type: 'steel', count: 3, color: 'red', toppled: 0.34, seed: 8 },
          { kind: 'barrel', pos: [4.7, -5.0], type: 'steel', count: 1, color: 'yellow', toppled: 0.0 },
          { kind: 'barrel', pos: [5.9, -3.3], type: 'steel', count: 1, color: 'olive', toppled: 1.0, seed: 31 },
          { kind: 'barrel', pos: [-9.4, -10.6], type: 'steel', count: 3, color: 'olive', toppled: 0.3 },
          { kind: 'crate', pos: [-11.3, -12.4], yaw: 0.5, stack: 2, variant: 0 },
          { kind: 'container', pos: [13, -19], yaw: -0.55, color: [0.3, 0.085, 0.02] },
          { kind: 'barn', pos: [HUT[0], HUT[2]], yaw: HUT_YAW, width: 5.2, depth: 3.8, eave: 2.8, color: 'red', variant: 0, coverAmount: 0.55, clearRocks: true },
          { kind: 'fence', type: 'timber', pos: [0, 0], path: FENCE, height: 1.15, coverAmount: 0.3 },
          { kind: 'crate', pos: [-6.4, 9.0], yaw: 0.7, stack: 2, variant: 0, scale: 0.8 },
          { kind: 'barrel', pos: [-7.6, 7.6], type: 'steel', count: 2, color: 'olive', toppled: 0.0, seed: 21 },
          { kind: 'barrel', pos: [6.8, 10.0], type: 'steel', count: 3, color: 'red', toppled: 0.34, seed: 13 },
        ],
      },
      clutter: { center: [0, -1], radius: 10, count: 3200, size: [0.016, 0.065], stone: 'granite', seed: 43, mask: (x, z) => (inPad(x, z, -0.35) ? 0.05 : inPad(x, z, 0.12) ? 0.75 : 1) },
      grass: [{
        species: 'tundra', density: 1.2, radius: 48, height: 1.2, sparse: 0.02, stems: 0, follow: false, dryness: 0.6, mask: bare,
        colors: { root: [0.026, 0.019, 0.012], mid: [0.14, 0.096, 0.046], tip: [0.47, 0.36, 0.2], dry: [0.38, 0.23, 0.1] },
      }, {
        species: 'tundra', seed: 9, density: 0.35, radius: 26, height: [0.06, 0.24], stems: 0, follow: false, dryness: 0.35, mask: bare, stands: 0.85,
        colors: { root: [0.012, 0.011, 0.007], mid: [0.052, 0.046, 0.024], tip: [0.21, 0.165, 0.09], dry: [0.15, 0.085, 0.045] },
      }],
      plants: { set: { heather: 0.32, forbs: 0.2 }, maxDist: 30, mask: lobes, clearing: [[0.45, -0.45, 4.4, 0]] },
      trees: {
        species: { spruce: 1 }, variants: 8, snow: 0.22, saplings: false, shadows: false, positions: standTrees(), tint: [0.46, 0.52, 0.47],
        inner: 40, radius: 150, spacing: 4.6, coverage: 0.16, corridor: { from: [0, 5], to: [-30, -125], width: 24 },
      },
    };
  }
  const WASH_PATCHES = [[-3.3, 1.6, 0.9], [-5.6, 0.2, 1.1], [-6.2, -3.6, 1.0], [-1.6, 3.1, 0.9], [2.3, 3.1, 0.8],
    [6.8, -9.6, 1.0], [7.8, -7.6, 0.9], [6.0, -9.2, 1.1], [-2.6, -4.4, 1.3], [-4.6, -7.4, 1.5], [-1.2, -6.6, 1.2], [-7.4, -1.6, 1.3], [-2.0, -10.0, 1.6]];
  FX.register({
    id: 'smoke',
    title: 'Signal',
    order: 4,
    lens: { radius: 0.005, focus: () => [0.06, 0.14, 0.74] },
    blurb: 'Magenta and teal smoke grenades mark a frosted landing pad on the tundra at dawn: two colors in one simulated gas, with colored self-shadowing, until the incoming helicopter’s rotor wash tears them over.',
    duration: DUR,
    simRate: 60,
    preroll: 0,
    taa: 0.85,
    ao: { radius: 0.5, strength: 0.85, contact: 0.4, reach: 0.3 },
    create(ctx) {
      const G = ctx.G;
      const size = ctx.pick({ low: [128, 56, 96], medium: [152, 64, 104], high: [192, 80, 128], ultra: [224, 96, 144] });
      const voxel = 7.0 / size[0];
      const fluid = ctx.fluid({
        size, voxel, min: [-4.4, 0, -2.2], source: SOURCE,
        params: {
          buoyancy: 1.2, weight: 0.06, vorticity: 9, turbulence: 1.1, turbFreq: 1.9, turbScroll: 0.35,
          damping: 0.08, maxSpeed: 12, ignition: 1e9, flameDecay: 28, cooling: 0.2, coolingLinear: 1.6,
          smokeDissipation: 0.05, fuelDissipation: 0.05, restPeriod: 0.6,
        },
      });

      const half = size.map((s) => s / 2), quarter = size.map((s) => s / 4), eighth = size.map((s) => s / 8);
      const gHalf = FX.makeGrid(half), gQuarter = FX.makeGrid(quarter), gEighth = FX.makeGrid(eighth);
      const lightRGB = G.target(gHalf.w, gHalf.h, ['rgba16f']), lightRaw = G.target(gHalf.w, gHalf.h, ['rgba16f']);
      const lightHeld = G.target(gHalf.w, gHalf.h, ['rgba16f']);
      let held = false;
      const radS = G.pingpong(gQuarter.w, gQuarter.h, ['rgba16f']);
      const envT = G.pingpong(gQuarter.w, gQuarter.h, ['rgba16f']);
      const occX = G.target(gEighth.w, gEighth.h, ['rgba16f'], { filter: 'nearest' });
      const P = (fs, name, o = {}) => ctx.program(fs, { name: 'smoke/' + name, ...o });
      const envProg = P(ENVDENS, 'envdens'), occProg = P(OCCX, 'occx');
      const lightProg = P(LIGHTVOL, 'lightvol'), blurProg = P(LIGHTBLUR, 'lightblur'), radProg = P(RADIANCE, 'radiance'), marchProg = P(MARCH, 'march');
      const temporalProg = P(TEMPORAL, 'temporal'), compositeProg = P(COMPOSITE, 'composite'), copyProg = P(COPY, 'copy');
      const env = ctx.environment(SET);
      const shadowProg = P(SHADOWBAKE, 'shadowbake'), groundFx = P(GROUNDFX, 'groundfx');
      const shadowTex = G.target(576, 504, ['rgba16f']);
      const shadowArea = [-6.5, -6.0, 11.0, 9.5];
      let baked = false;
      const terrainU = { uPad: PAD, uPigA: PIG_A, uPigB: PIG_B, uShadowArea: shadowArea, uSetShadow: shadowTex.tex, uNoz: new Float32Array(12), uCanP: new Float32Array(12), uTime: 0, uLandT: 0 };
      const world = dressWorld(new FX.World({ ...ctx, quality: ctx.quality === 'high' ? 'medium' : ctx.quality, shadowMap: () => ctx.shadowMap({ size: ctx.pick({ low: 1024, medium: 1536, high: 1536, ultra: 3072 }) }) }, worldSpec(ctx, terrainU)));
      const groundY = (x, z) => world.heightAt(x, z);
      const hazeProg = P(HAZE, 'haze');

      const sparks = ctx.particles({ count: ctx.pick({ low: 700, medium: 1200, high: 1800, ultra: 2400 }), update: SPARK_UPDATE, look: SPARK_LOOK, fluid, shutter: 1 / 60, occlusion: 30, soft: 0.02, minPx: 0.7 });
      const spray = ctx.particles({ count: ctx.pick({ low: 1500, medium: 3000, high: 5000, ultra: 7000 }), update: SPRAY_UPDATE, look: SPRAY_LOOK, blend: 'alpha', fluid, shutter: 1 / 90, occlusion: 28, soft: 0.04, minPx: 0.7 });
      const flames = ctx.segments(512);

      const noz = new Float32Array(12), jet = new Float32Array(12), canP = new Float32Array(12), canA = new Float32Array(12);
      const pigIdx = new Float32Array(4), glow = new Float32Array(4);
      const windG = [-1.3, 0, -0.16, 1.7];
      const wash = [...WASH_DIR, 0];
      const heliG = [4.2, -10.1];

      const washFlow = (p) => {
        const dx = p[0] - heliG[0], dz = p[2] - heliG[1], r = Math.hypot(dx, dz) || 1;
        const x = dx / r - SWIRL * (dz / r), z = dz / r + SWIRL * (dx / r), l = Math.hypot(x, z) || 1;
        return [x / l, z / l, r];
      };
      const setEmitters = (t) => {
        noz.fill(0); jet.fill(0); canP.fill(0); canA.fill(0); pigIdx.fill(0); glow.fill(0);
        CANS.forEach((c, i) => {
          noz.set([...nozzle(c), powerAt(i, t)], i * 4);
          const [fx, fz, r] = washFlow(nozzle(c)), lay = 0.8 * washAt(t - (r - 10) / 12);
          const swing = 0.6 * lay * FX.noise1(t * 2.9, 41 + i), cs = Math.cos(swing), sn = Math.sin(swing);
          const gx = fx * cs - fz * sn, gz = fx * sn + fz * cs, rise = 0.2 + 0.3 * FX.noise1(t * 3.7, 43 + i);
          const d = v3.norm([
            (1 - lay) * (c.jet[0] + 0.12 * FX.noise1(t * 5.0, 31 + i) + 0.05 * FX.noise1(t * 17.0, 33 + i)) + lay * gx,
            (1 - lay) * c.jet[1] + lay * rise,
            (1 - lay) * (c.jet[2] + 0.12 * FX.noise1(t * 4.3, 35 + i) + 0.05 * FX.noise1(t * 15.0, 37 + i)) + lay * gz,
          ]);
          jet.set([...d, c.speed * (0.93 + 0.14 * FX.noise1(t * 7.0, 39 + i))], i * 4);
          canP.set([...c.base, 1], i * 4);
          canA.set([...c.axis, c.pig], i * 4);
          pigIdx[i] = c.pig;
          glow[i] = glowAt(i, t);
        });
      };
      const setWind = (t) => {
        const w = windAt(t);
        for (let i = 0; i < 4; i++) windG[i] = w[i];
        wash[3] = washAt(t);
      };

      let restPhase = 0;
      const driftVel = (t) => v3.add(v3.lerp([-1.2, 0.3, -0.15], v3.scale(BF, BLAST * 0.85), washAt(t)), v3.scale(GUST, sweepAt(t)));
      const drift = [0, 0, 0], driftAt = [[0, 0, 0], [0, 0, 0]], restCyc = [null, null];

      let prepared = -1;
      const optics = { uK: SMOKE_K, uPigA: PIG_A, uPigB: PIG_B, uShape: SHAPE, uHazeK: HAZE_K, uThin: 0 };
      const sunSmoke = [1.55, 1.03, 0.74], skyAmb = [0.048, 0.064, 0.115];
      const surfAmb = [0.096, 0.117, 0.163], sunE = [5.0, 2.5, 1.15];
      const prepare = (t) => {
        optics.uThin = thinAt(t);
        optics.uK = SMOKE_K * (1 + 0.9 * optics.uThin);
        if (prepared === fluid.steps) return;
        prepared = fluid.steps;
        const fine = { uNf: fluid.grid.n, uTilef: fluid.grid.tiles, uScal: fluid.scalTex };
        const dom = fluid.domainUniforms();
        G.pass(fluid.prog.occ, fluid.occ, { uN: fluid.gEighth.n, uTile: fluid.gEighth.tiles, ...fine });
        G.pass(envProg, envT.write, { uN: gQuarter.n, uTile: gQuarter.tiles, ...fine, ...dom });
        envT.swap();
        for (const off of [1, 2]) {
          G.pass(fluid.prog.spread, envT.write, { uN: gQuarter.n, uTile: gQuarter.tiles, uSrc: envT.read.tex, uOff: off });
          envT.swap();
        }
        const q = { uNq: gQuarter.n, uTileq: gQuarter.tiles, uEnv: envT.read.tex };
        G.pass(occProg, occX, { uN: gEighth.n, uTile: gEighth.tiles, ...q, uOccS: fluid.occ.tex });
        G.pass(lightProg, lightRaw, { uN: gHalf.n, uTile: gHalf.tiles, ...fine, ...q, ...dom, ...optics, uSunDir: SUN });
        G.pass(blurProg, lightRGB, { uN: gHalf.n, uTile: gHalf.tiles, uSrc: lightRaw.tex });
        G.pass(radProg, radS.write, {
          uN: gQuarter.n, uTile: gQuarter.tiles, ...fine, ...dom, ...optics, uEnv: envT.read.tex,
          uLightRGB: lightRGB.tex, uNL: gHalf.n, uTileL: gHalf.tiles, uSunSmoke: sunSmoke, uSkyAmb: skyAmb,
        });
        radS.swap();
        for (const off of [1, 2, 3]) {
          G.pass(fluid.prog.spread, radS.write, { uN: gQuarter.n, uTile: gQuarter.tiles, uSrc: radS.read.tex, uOff: off });
          radS.swap();
        }
      };

      let vw = 0, vh = 0, bw = 0, bh = 0, cur = null, hist = null, bg = null, hasHistory = false, volFrame = 0, prevViewProj0 = null;
      const resizeVolume = (w, h, W, H) => {
        if (w !== vw || h !== vh) {
          if (cur) { G.destroyTarget(cur); G.destroyTarget(hist.read); G.destroyTarget(hist.write); }
          vw = w; vh = h;
          cur = G.target(w, h, ['rgba16f', 'rgba16f']);
          hist = G.pingpong(w, h, ['rgba16f', 'rgba16f']);
          hasHistory = false;
        }
        resizeBuffers(W, H);
      };
      const resizeBuffers = (W, H) => {
        if (W === bw && H === bh) return;
        if (bg) G.destroyTarget(bg);
        bw = W; bh = H;
        bg = G.target(W, H, ['rgba16f']);
      };

      const drawSmoke = (f, lights, t) => {
        const scale = f.capture ? 1.0 : 0.5 * Math.min(f.volumeScale || 1, 1);
        const w = Math.max(1, Math.round(f.width * scale)), h = Math.max(1, Math.round(f.height * scale));
        resizeVolume(w, h, f.width, f.height);
        const cam = f.camera;
        const wd = windAt(t);
        const lag = f.capture ? 0.3 * Math.max(0, t - (f.frameTime ?? t)) : 0;
        const washDir = washFlow([0.6, 0, 0.3]).slice(0, 2);
        const bend = new Float32Array(9);
        CANS.forEach((c, i) => {
          const [fx, fz] = washFlow(nozzle(c)), g = 5.0 * washAt(t);
          const k = 0.5 / (0.28 * Math.max(jet[i * 4 + 3], 1));
          bend.set([(wd[0] + fx * g) * k, 0, (wd[2] + fz * g) * k], i * 3);
        });
        const canAx = new Float32Array(9);
        CANS.forEach((c, i) => canAx.set(c.axis, i * 3));
        const pxM = (2 * Math.tan((cam.fovy || 0.75) / 2)) / h;
        G.pass(marchProg, cur, {
          ...fluid.uniforms(), ...cam.uniforms(w, h), ...optics, uK: VIEW_K, uKL: optics.uK, ...lights, uSceneDepth: f.depth, uCanAx: canAx, uPx: pxM,
          uSwept: sweptAt(t), uDrift: v3.add(drift, v3.scale(driftVel(t), lag)), uDrift0: v3.scale(driftAt[0], optics.uThin), uDrift1: v3.scale(driftAt[1], optics.uThin),
          uLightRGB: lightRGB.tex, uNL: gHalf.n, uTileL: gHalf.tiles,
          uRadS: radS.read.tex, uEnv: envT.read.tex, uNQ: gQuarter.n, uTileQ: gQuarter.tiles,
          uOcc: occX.tex,
          uStepVox: f.capture ? 0.55 : 1.6, uLite: f.capture ? 0 : 1, uFrame: f.capture ? f.noiseFrame : volFrame++ % 64,
          uTime: t, uLag: lag, uSunDir: SUN, uSunSmoke: sunSmoke, uSkyAmb: skyAmb, uGroundAmb: [0.12, 0.078, 0.055],
          uFill: [0.105, 0.125, 0.23], uFillDir: v3.norm([0.0, 0.9, 0.4]),
          uNoz: noz, uJet: jet, uGlow: glow, uBend: bend, uRough: optics.uThin, uIgn: [IGNITE[0], IGNITE[1], 0, 0],
          uWashFlow: washDir,
          uTorn: [...v3.norm(v3.add([-0.4843, 0.1176, -0.867], v3.scale([-0.2647, 0.0256, 0.1512], t - 5.8))), FX.smoothstep(5.6, 5.7, t) * (1 - FX.smoothstep(5.92, 6.04, t))],
        });
        let vol = cur.colors[0], volT = cur.colors[1];
        if (!f.capture) {
          const proj0 = cam.proj.slice();
          proj0[8] = 0;
          proj0[9] = 0;
          const viewProj0 = FX.mat4.mul(proj0, cam.view);
          G.pass(temporalProg, hist.write, {
            ...cam.uniforms(w, h), uCur: vol, uCurT: volT, uHist: hist.read.colors[0], uHistT: hist.read.colors[1],
            uViewProj0: viewProj0, uPrevViewProj0: prevViewProj0 || viewProj0, uKeep: hasHistory ? 0.8 : 0,
          });
          prevViewProj0 = viewProj0;
          hist.swap();
          hasHistory = true;
          vol = hist.read.colors[0];
          volT = hist.read.colors[1];
        }
        G.pass(copyProg, bg, { uSrc: f.hdr.colors[0] });
        G.pass(compositeProg, f.hdr, { ...cam.uniforms(f.width, f.height), uSceneDepth: f.depth, uBg: bg.tex, uVol: vol, uVolT: volT, uLowRes: [w, h], uSunDir: SUN, uFrame: f.capture ? f.noiseFrame : -1 });
      };

      const drawFlames = (f, t) => {
        flames.clear();
        CANS.forEach((c, i) => {
          const sputter = FX.smoothstep(-0.35, 0.3, FX.noise1(t * 9.0, 91 + i) + 0.4 * FX.noise1(t * 23.0, 93 + i));
          const blown = washAt(t);
          const gw = Math.max(glowAt(i, t), Math.min(powerAt(i, t), 1) * (0.34 + 0.55 * sputter)) * (1 - 0.3 * blown);
          if (gw < 0.02) return;
          const wd = windAt(t), [fx, fz] = washFlow(nozzle(c)), g5 = 5.0 * washAt(t);
          const jd = [jet[i * 4], jet[i * 4 + 1], jet[i * 4 + 2]];
          const dir = v3.norm(v3.add(jd, v3.scale([wd[0] + fx * g5, 0, wd[2] + fz * g5], 0.13)));
          const side = v3.norm(v3.cross(dir, [0, 0, 1])), up = v3.cross(side, dir);
          const vent = v3.add(nozzle(c), v3.add(v3.scale(c.axis, -0.002), [0, 0.004, 0.024]));
          {
            const n1 = FX.noise1(t * 17, 181 + i), n2 = FX.noise1(t * 23, 191 + i), n3 = FX.noise1(t * 31, 193 + i);
            const lean = v3.norm(v3.add(dir, [0, 0.35 * blown, 0]));
            const mlen = (0.066 + 0.03 * n1) * Math.min(0.5 + gw, 1.3);
            const gm = Math.min(gw * 1.3, 1.15);
            const rb = 1 - 0.55 * blown, gb = gm * (1 - 0.55 * blown) * 0.95;
            const RAD = [0.011, 0.0128, 0.0078, 0.0044, 0.001], STEP = [0.22, 0.3, 0.27, 0.34];
            const COL = [[3.7, 1.55, 0.32], [3.1, 1.1, 0.17], [2.2, 0.62, 0.07], [1.4, 0.3, 0.03]];
            let q = vent, along = 0;
            for (let s = 0; s < 4; s++) {
              along += STEP[s];
              const w1 = FX.noise1(t * (19 + 5 * s) + s * 3.7, 185 + i) + 0.3 * n2, w2 = FX.noise1(t * (23 + 4 * s) + s * 5.3, 197 + i) + 0.3 * n3;
              const bend = v3.norm(v3.add(lean, [0, (0.2 + 0.3 * blown) * along, 0]));
              const next = v3.add(vent, v3.add(v3.scale(bend, mlen * along), v3.add(v3.scale(side, 0.011 * w1 * along), v3.scale(up, 0.009 * w2 * along))));
              const pinch = 1 + 0.35 * FX.noise1(t * 27 + s * 9.1, 199 + i);
              flames.push(q, next, RAD[s] * rb * (s ? pinch : 1), RAD[s + 1] * rb, [COL[s][0] * gb, COL[s][1] * gb, COL[s][2] * gb], 1.5 - 0.07 * s);
              q = next;
            }
          }
          for (let k = 0; k < 9; k++) {
            const on = FX.smoothstep(-0.25, 0.3, FX.noise1(t * 19 + k * 4.1, 99 + i));
            if (on <= 0) continue;
            const ph = k * 2.39996 + 0.5 * FX.noise1(t * 3 + k, 95);
            const rim = v3.add(v3.scale(side, Math.cos(ph)), v3.scale(up, Math.sin(ph)));
            const a = FX.noise1(t * 29 + k * 7.1, 101 + i), b = FX.noise1(t * 27 + k * 3.3, 131 + i);
            const fan = (0.1 + 0.16 * FX.noise1(k * 13.7 + i * 5.1, 211) + 0.26 * blown) * 0.6;
            const jit = 0.6 * (0.16 + 0.2 * blown);
            const d1 = v3.norm(v3.add(dir, v3.add(v3.scale(rim, fan), v3.add(v3.scale(side, a * jit), v3.add(v3.scale(up, b * jit), [0, 0.45 * blown * (0.5 + 0.5 * a), 0])))));
            const stretch = 1 + blown * (0.7 * Math.max(0, FX.noise1(t * 13 + k * 9.7, 163 + i)) - 0.3);
            const len = (0.014 + 0.045 * Math.max(0, FX.noise1(t * 23 + k * 5.7, 151 + i) + 0.25)) * Math.min(0.5 + gw, 1.35) * on * stretch;
            const p0 = v3.add(vent, v3.scale(rim, 0.004 + 0.004 * (k % 3)));
            const p1 = v3.add(p0, v3.scale(d1, len * 0.55));
            const p2 = v3.add(p1, v3.add(v3.scale(d1, len * 0.45), v3.add(v3.scale(side, b * 0.006), v3.add(v3.scale(up, -a * 0.006), [0, 0.3 * blown * len, 0]))));
            const g = (0.6 + 0.4 * FX.noise1(t * 37 + k, 171)) * Math.min(gw * 1.35, 1.2) * on;
            flames.push(p0, p1, 0.005 - 0.0012 * blown, 0.0034 - 0.001 * blown, [(4.8 - 1.0 * blown) * g, (2.0 - 0.75 * blown) * g, (0.48 - 0.3 * blown) * g], 2.2);
            flames.push(p1, p2, 0.0034, 0.0007, [2.2 * g, 0.6 * g, 0.07 * g], 1.6);
          }
          flames.push(vent, v3.add(vent, v3.scale(dir, 0.016)), 0.015 - 0.006 * blown, 0.009 - 0.003 * blown, [(7.0 - 2.5 * blown) * gw, (3.9 - 1.8 * blown) * gw, (1.6 - 1.0 * blown) * gw], 3.2 - 1.2 * blown);
        });
        flames.draw(f, { soft: 0.055, haloGain: 0.09, minPx: 0.8 });
      };

      return {
        fluid,
        groundAt: groundY,
        reset() {
          fluid.reset();
          sparks.reset();
          spray.reset();
          world.reset();
          hasHistory = false;
          prevViewProj0 = null;
          volFrame = 0;
          prepared = -1;
          held = false;
          restPhase = 0;
          drift.fill(0);
          driftAt[0] = [0, 0, 0];
          driftAt[1] = [0, 0, 0];
          restCyc.fill(null);
          setEmitters(0);
          setWind(0);
        },
        step(t, dt) {
          setEmitters(t);
          setWind(t);
          const period = 0.62 - 0.47 * roughAt(t);
          fluid.params.restPeriod = t > 1e-3 && restPhase > 1e-6 ? t / restPhase : period;
          restPhase += dt / period;
          const dv = driftVel(t);
          for (let i = 0; i < 3; i++) drift[i] += dv[i] * dt;
          for (let k = 0; k < 2; k++) {
            const cyc = Math.floor(t / fluid.params.restPeriod + 0.5 * k);
            if (restCyc[k] !== null && cyc !== restCyc[k]) driftAt[k] = drift.slice();
            restCyc[k] = cyc;
          }
          const h = heliAt(t);
          heliG[0] = h.pos[0];
          heliG[1] = h.pos[2];
          fluid.step(t, dt, { uNoz: noz, uJet: jet, uPigIdx: pigIdx, uWindG: windG, uFade: 0, uBoost: 0.35 * washAt(t), uG: heliG, uGlow: glow, uCheap: 1, uGust: [...GUST, sweepAt(t)] });
          sparks.step(t, dt, { uNoz: noz, uJet: jet, uIgn: [IGNITE[0], IGNITE[1], 0, 0], uWindG: windG, uWash: wash, uG: heliG });
          spray.step(t, dt, { uWash: wash, uG: heliG, uNoz: noz, uIgn: [IGNITE[0], IGNITE[1], 0, 0] });
          world.step(t, dt);
          if (!held && t >= SHADE[0]) {
            prepare(t);
            G.pass(copyProg, lightHeld, { uSrc: lightRGB.tex });
            held = true;
          }
        },
        camera(t) {
          const k = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / DUR);
          let pose = {
            eye: [0.55 - 0.34 * k, 0.86 + 0.08 * k, 4.95 - 0.24 * k],
            target: [0.06 - 0.06 * k, 1.13 + 0.05 * k, -0.35],
            fov: 43,
          };
          const w = washAt(t);
          pose.fov += 2.6 * w;
          pose.target[0] -= 0.1 * w;
          if (w > 0) {
            const amp = 0.011 * w * w * 0.6;
            pose.target = v3.add(pose.target, [0, 1, 2].map((i) => FX.noise1(t * 12, 5 + i) * amp));
          }
          return pose;
        },
        render(f) {
          const t = f.time;
          prepare(t);
          setEmitters(t);
          setWind(t);
          const heli = heliAt(t);
          const rot = [heli.f[0], heli.u[0], heli.r[0], heli.f[1], heli.u[1], heli.r[1], heli.f[2], heli.u[2], heli.r[2]];
          const spotPos = heliWorld(heli, [1.88, -0.84, 0]);
          const aim = [0.7 + 1.1 * Math.sin((t / DUR) * Math.PI * 4), 0.0, -0.9 + 0.7 * Math.cos((t / DUR) * Math.PI * 6)];
          const lampOn = FX.smoothstep(1.2, 3.0, t) * (1 - FX.smoothstep(8.1, 9.0, t));
          const spotCol = [1.1 * lampOn, 0.98 * lampOn, 0.82 * lampOn];
          const headPos = [TRUCK[0] + TRUCK_F[0] * 2.34, 0.98, TRUCK[2] + TRUCK_F[2] * 2.34];
          const lights = {
            uSpotPos: spotPos, uSpotDir: v3.norm(v3.sub(aim, spotPos)), uSpotCol: spotCol,
            uHeadPos: headPos, uHeadDir: v3.norm([TRUCK_F[0], -0.13, TRUCK_F[2]]), uHeadCol: [0, 0, 0],
          };
          const toSock = [SOCK[0] - heli.pos[0], SOCK[2] - heli.pos[2]], reach = Math.hypot(toSock[0], toSock[1]);
          const gale = washAt(t - (Math.min(reach, 15) - 10) / 12 - 0.1) * (1 - FX.smoothstep(9.0, 9.7, t));
          const cyc = (n, ph = 0) => Math.sin((2 * Math.PI * n * t) / DUR + ph);
          const puff = 1 + 0.16 * cyc(3) + 0.07 * cyc(7, 2);
          const w0 = windAt(0);
          let bx = 0, bz = 0;
          for (let k = 0; k < 5; k++) {
            const u = (t - 0.13 * k + DUR) % DUR, w = windAt(u, 0.4), home = FX.smoothstep(9.6, 9.983, u);
            bx += FX.lerp(w[0], w0[0], home) / 5;
            bz += FX.lerp(w[2], w0[2], home) / 5;
          }
          const wx = bx * puff * 1.5 + (toSock[0] / reach) * gale * 4.4, wz = bz * puff * 1.5 + (toSock[1] / reach) * gale * 4.4;
          const speed = Math.hypot(wx, wz);
          const lift = FX.sat(speed / 1.75);
          const droop = FX.lerp(1.15, 0.07, lift) + (0.1 * cyc(4, 1) + 0.04 * cyc(9)) * (1 - 0.5 * lift);
          const yaw = Math.atan2(wz, wx) + 0.2 * cyc(2, 0.7) * (1 - lift * 0.7) + 0.08 * cyc(13) * gale;
          const sockDir = v3.norm([Math.cos(yaw) * Math.cos(droop), -Math.sin(droop), Math.sin(yaw) * Math.cos(droop)]);
          const on = FX.smoothstep(0.35, 2.0, t) * (1 - FX.smoothstep(8.75, 9.9, t));
          const lamps = [];
          CANS.forEach((c, i) => {
            const flick = 0.82 + 0.3 * FX.noise1(t * 19, 61 + i) + 0.14 * FX.noise1(t * 43, 63 + i);
            const k = (0.1 * glow[i] + 0.042 * Math.min(powerAt(i, t), 1.2)) * flick;
            if (k <= 0.0005) return;
            lamps.push({ pos: nozzle(c), color: [k, 0.42 * k, 0.1 * k], radius: 0.012 });
          });
          const ws = washAt(t), swept = sweptAt(t);
          const bankA = v3.add([FX.lerp(-0.9, -1.45, ws), FX.lerp(0.75, 0.3, ws), FX.lerp(0.65, 1.35, ws)], swept);
          const bankB = v3.add([FX.lerp(0.65, -0.1, ws), FX.lerp(0.85, 0.3, ws), FX.lerp(-0.4, 0.25, ws)], swept);
          lamps.push({ pos: bankA, color: v3.scale(PIG_A, (1.8 - 0.8 * ws) * on), radius: 0.9 });
          lamps.push({ pos: bankB, color: v3.scale(PIG_B, (1.5 - 0.6 * ws) * on), radius: 0.9 });
          lamps.push({ pos: [-12, 42, 24], color: [190, 260, 470], radius: 8 });
          lamps.push({ pos: [7.4, 1.3, 1.4], color: [1.5, 1.0, 0.68], radius: 1.2 });
          world.lights = lamps;
          const g = wash[3];
          const radial = (x, z) => { const dx = x - heli.pos[0], dz = z - heli.pos[2], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
          const mid = radial(0, 0);
          world.veg.wind = { dir: [windG[0] + mid[0] * g * 3.5, windG[2] + mid[1] * g * 3.5 - 0.2], strength: 0.42 + 1.5 * g, gust: 0.9 + 1.7 * g };
          world.veg.patches = g < 0.03 ? [] : WASH_PATCHES.map(([x, z, r], i) => {
            const d = radial(x, z);
            return {
              pos: [x, z], radius: r * (0.85 + 0.15 * FX.noise1(t * 2.3, 60 + i)), seed: 3 + i,
              flatten: 0.6 * FX.sat(g * (0.8 + 0.3 * FX.noise1(t * 3.1, 80 + i))),
              dir: [d[0] + 0.3 * FX.noise1(t * 1.9 + i, 90 + i), d[1] + 0.3 * FX.noise1(t * 2.1 + i, 93 + i)],
            };
          });
          terrainU.uNoz.set(noz);
          terrainU.uCanP.set(canP);
          terrainU.uTime = t;
          const lit = {
            ...world.uniforms(), ...fluid.domainUniforms(), ...optics, ...lights, uSunDir: SUN, uSunE: world.look.sun, uSunSmoke: sunSmoke, uSkyAmb: surfAmb,
            uNoz: noz, uCanP: canP, uCanA: canA, uPad: PAD, uGlow: glow,
            uHeli: [...heli.pos, heli.scale], uHeliRot: rot, uRotor: t * Math.PI * 2 * 6.3,
            uSock: [...sockDir, FX.sat(speed / 2.0) * 0.9 + 0.1], uWashS: wash[3],
            uScal: fluid.scalTex, uNf: fluid.grid.n, uTilef: fluid.grid.tiles,
            uEnv: envT.read.tex, uLightRGB: lightRGB.tex, uNL: gHalf.n, uTileL: gHalf.tiles,
            uRadS: radS.read.tex, uNR: gQuarter.n, uTileR: gQuarter.tiles,
            uLite: f.capture ? 0 : 1, uShadowArea: shadowArea, uTime: t,
            uBankA: v3.add([FX.lerp(-0.9, -1.45, washAt(t)), FX.lerp(0.7, 0.3, washAt(t)), FX.lerp(0.6, 1.35, washAt(t))], sweptAt(t)),
            uBankB: v3.add([FX.lerp(0.7, -0.1, washAt(t)), FX.lerp(0.75, 0.3, washAt(t)), FX.lerp(-0.3, 0.25, washAt(t))], sweptAt(t)),
            uSwept: sweptAt(t),
          };
          if (!baked) {
            G.pass(shadowProg, shadowTex, { ...lit, uTime: 0, uShadowRes: [576, 504] });
            baked = true;
          }
          terrainU.uLandT = t;
          world.render(f, { environment: () => f.environment(env, { ...lit, uSockW: gale }) });
          Object.assign(lit, { uFar: world.far.tex, uFarArea: world.far.area, uFarK: world.far.k, uMastY: world.mastY, uHutWin: world.hutWin, uHutChim: world.hutChim });
          resizeBuffers(f.width, f.height);
          f.opaqueDone();
          G.pass(copyProg, bg, { uSrc: f.hdr.colors[0] });
          const kept = held ? FX.smoothstep(SHADE[0], SHADE[0] + 0.2, t) * (1 - FX.smoothstep(SHADE[1], SHADE[2], t)) : 0;
          G.pass(groundFx, f.hdr, { ...lit, uSockW: gale, uK: SMOKE_K * 0.65, uHeld: lightHeld.tex, uKept: kept, ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uBg: bg.tex, uNoiseFrame: f.noiseFrame, uNoise: fluid.noise.noise });
          drawSmoke(f, lights, t);
          spray.draw(f, { uSunDir: SUN });
          sparks.draw(f);
          drawFlames(f, t);
          f.distortion(hazeProg, { uNoz: noz, uJet: jet, uExh: heliWorld(heli, [-2.7, 1.55, 0.17]) });
        },
        look(t) {
          return {
            exposure: 0.93, tonemap: 'film', bloom: 0.085, bloomRadius: 1.0,
            streak: 0,
            saturation: 1.0, contrast: 1.0, lift: [0.005, 0.005, 0.007], vignette: 0.3, aberration: 0.0003,
          };
        },
      };
    },
  });
})();
