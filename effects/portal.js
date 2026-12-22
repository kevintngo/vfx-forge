(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;

  const CY = 2.15;
  const R0 = 1.86;
  const RIN = 2.1, ROUT = 2.76;
  const FZ = 1.55;
  const T_RING = 2.0, T_TEAR = 2.55, T_OPEN = 3.35, T_COLL = 7.15, T_SNAP = 7.92;
  const CENTRE = [0, CY, 0];
  const IMPACT = [-0.55, 0.42];
  const TEAR_E = R0 * 1.12, T_SHATTERED = 3.2;
  const TRACE_A0 = 1.95;
  const MOON = v3.norm([-0.5, 0.55, -0.67]);
  const T_SURGE = 5.8;
  const surgeAt = (t) => FX.pulse(t, T_SURGE, 0.04, 0.42);
  const SURGE = [[0.0, 0.07, 1.0, 10, 2.35], [0.125, 0.065, 0.95, 2, 0.45], [0.245, 0.06, 0.85, 8, 1.8]];

  const GSUN = v3.norm([-0.60, 0.43, -0.67]);
  const STROKES = [[0.0, 0.05, 1.0], [0.09, 0.034, 0.4], [0.17, 0.03, 0.27]];
  const strokeAt = (t) => {
    const a = t - T_SNAP;
    let v = 0;
    for (const [s, d, k] of STROKES) if (a >= s && a < s + d) v = Math.max(v, k * (1 - 0.3 * (a - s) / d));
    return v;
  };
  const afterGlow = (t) => {
    const a = t - T_SNAP;
    let v = 0;
    for (const [s, d, k] of STROKES) { const x = a - s - d; if (x >= 0 && x < 0.15) v += k * Math.exp(-x / 0.028); }
    return v;
  };
  const gustAt = (t) => FX.smoothstep(3.55, 3.8, t) * (1 - FX.smoothstep(4.98, 5.3, t)) + 0.65 * FX.smoothstep(5.2, 5.34, t) * (1 - FX.smoothstep(5.45, 5.7, t)) +
    0.09 * FX.smoothstep(3.65, 3.95, t) * (1 - FX.smoothstep(6.9, 7.15, t));

  const PILE_GLSL = `
float sandGrow(float t){
  float rise = smoothstep(3.6, 5.4, t);
  return smoothstep(3.62, 3.92, t) * (0.38 + 0.62 * sqrt(rise)) * (1.0 - smoothstep(8.52, 8.975, t));
}
float sandReach(float t){
  return (0.5 + 0.5 * sqrt(smoothstep(3.6, 5.6, t))) * (1.0 + 0.15 * smoothstep(7.6, 8.4, t));
}
float sandMax(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) + k * h * (1.0 - h); }
float sandPeak(vec2 q, float top){ return top - (sqrt(dot(q, q) + 0.0044) - 0.066) * 0.54; }
float sandCone(vec2 p, float g, float rk){
  vec2 q = p - vec2(-0.43, 0.24);
  q.y *= q.y < 0.0 ? 1.35 : 0.85;
  float cone = sandPeak(q * vec2(0.86, 1.0), 0.185 * g);
  cone = sandMax(cone, sandPeak((p - vec2(-0.03, 0.29)) * vec2(0.85, 1.05), 0.085 * g), 0.07);
  cone = sandMax(cone, sandPeak((p - vec2(-0.82, 0.27)) * vec2(0.95, 1.15), 0.05 * g), 0.07);
  vec2 qa = p - vec2(-0.24, 0.36);
  qa.y *= qa.y < 0.0 ? 1.4 : 0.82;
  float d = length(qa * vec2(0.82, 1.0));
  float th = atan(qa.y, qa.x + 1e-5);
  float R = 1.1 * rk * (1.0 + 0.16 * sin(3.0 * th + 1.9) + 0.13 * sin(5.0 * th - 0.7) + 0.08 * sin(11.0 * th + 2.6) + 0.06 * sin(19.0 * th + 0.4));
  float apron = 0.042 * g * max(1.0 - d / max(R, 1e-3), 0.0) - 0.003 - 0.25 * max(d - R, 0.0);
  float h = sandMax(cone, apron, 0.05);
  h = h - (1.0 - g) * 0.004 - max(-p.y - 0.06, 0.0) * 0.6;
  float eat = smoothstep(7.25, 7.95, uT);
  float jag = 0.06 * sin(p.x * 17.0 + 1.3) + 0.04 * sin(p.x * 41.0 + p.y * 23.0) + 0.03 * sin(p.y * 31.0 - p.x * 11.0);
  if (eat > 0.0){
    float back = mix(-0.25, 0.62, eat);
    float rib = 0.5 + 0.5 * sin(p.x * 23.0 + 4.0 * sin(p.y * 7.0) + p.y * 4.0 + 1.5 * sin(p.x * 6.0));
    h = mix(h * (0.34 + 0.3 * rib) - 0.003, h, smoothstep(back - 0.14, back + 0.14, p.y + jag));
    float gust = smoothstep(7.95, 8.34, uT);
    if (gust > 0.0){
      float front = mix(-0.15, 2.05, gust);
      float passed = 1.0 - smoothstep(front - 0.14, front + 0.14, p.y + jag);
      vec2 w = p - vec2(-0.42, 0.47);
      float al = dot(w, vec2(0.33, 0.944)), ac = dot(w, vec2(0.944, -0.33));
      al *= al < 0.0 ? 1.6 : 0.68;
      float th = atan(ac, al + 1e-5);
      float d = length(vec2(al, ac)) * (1.0 + 0.13 * sin(2.0 * th + 0.7) + 0.1 * sin(3.0 * th - 1.9) + 0.06 * sin(7.0 * th + 0.3));
      float dome = sandPeak(vec2(d * 0.52, 0.0), 0.095 * g);
      float skirt = 0.018 * g * max(1.0 - d / 0.5, 0.0) - 0.003 - 0.25 * max(d - 0.5, 0.0);
      float low = sandMax(dome, skirt, 0.03);
      h = mix(h, mix(h * 0.5, low, smoothstep(0.0, 0.6, gust)), passed * smoothstep(7.95, 8.12, uT));
    }
  }
  return h;
}
`;
  const HEAP_GLSL = `
float sandHeap(vec2 xz, float g, float rk){
  vec2 w = textureLod(uNoise, vec3(xz * 0.8, 0.41), 0.0).rg - 0.5, w2 = textureLod(uNoise, vec3(xz * 2.6, 0.27), 0.0).rg - 0.5;
  float c = sandCone(xz + w * 0.1 + w2 * 0.05, g, rk);
  if (c < -0.06) return c;
  float d = length((xz - vec2(-0.43, 0.24)) * vec2(0.8, 1.0));
  float lobe = textureLod(uNoise, vec3(xz * 1.9, 0.57), 0.0).b - 0.5;
  float n3 = textureLod(uNoise, vec3(xz * 4.7, 0.14), 0.0).b - 0.5;
  float k = smoothstep(-0.004, 0.03, c);
  return c + (lobe * 0.026 * smoothstep(0.03, 0.18, d) + n3 * 0.007) * k;
}
`;
  const SAND_GRID = (() => {
    const x0 = -2.15, x1 = 1.9, z0 = -0.09, z1 = 2.6, nx = 270, nz = 180;
    const positions = new Float32Array((nx + 1) * (nz + 1) * 3), normals = new Float32Array((nx + 1) * (nz + 1) * 3);
    const indices = new Uint16Array(nx * nz * 6);
    for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k += 3) {
      positions[k] = x0 + ((x1 - x0) * i) / nx; positions[k + 2] = z0 + ((z1 - z0) * j) / nz; normals[k + 1] = 1;
    }
    for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k += 6) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      indices.set([a, c, b, b, c, d], k);
    }
    return { positions, normals, indices };
  })();

  const collapseK = (t) => FX.sat((t - T_COLL) / (T_SNAP - T_COLL));
  const traceAt = (t) => {
    const x = (t - T_RING) / 0.55;
    if (x <= 0) return 0;
    return x < 1 ? x * x * (1.6 - 0.6 * x) : Math.min(1 + (x - 1) * 0.35, 1.3);
  };
  const ringRadius = (t) => {
    if (t < T_RING || t >= T_SNAP) return 0;
    let r = R0;
    const k = collapseK(t);
    if (k > 0) r = r * (1 - Math.pow(k, 2.4)) + 0.04;
    return r;
  };
  const ringEnergy = (t) => {
    if (t < T_RING || t >= T_SNAP) return 0;
    const k = collapseK(t);
    return FX.smoothstep(T_RING, T_RING + 0.08, t) * (1 + 0.25 * FX.pulse(t, T_TEAR, 0.05, 0.22) + 0.45 * surgeAt(t) + 0.5 * k * k);
  };
  const openProgress = (t) => (t < T_TEAR ? 0 : 1.18 * (1 - Math.pow(1 - FX.sat((t - T_TEAR) / (T_OPEN - T_TEAR)), 2.2)));
  const spin = (t) => {
    const d = Math.max(t - T_RING, 0), k = collapseK(t);
    return 3.6 * d + 3.0 * (1 - Math.exp(-2.2 * d)) + 16 * (T_SNAP - T_COLL) * k * k * k / 3;
  };
  const omega = (t) => {
    const d = Math.max(t - T_RING, 0), k = collapseK(t);
    return 3.6 + 6.6 * Math.exp(-2.2 * d) + 16 * k * k;
  };
  const portalIntensity = (t) => {
    if (t >= T_SNAP) return 0;
    const k = collapseK(t), r = ringRadius(t) / R0;
    return FX.smoothstep(T_TEAR + 0.05, T_OPEN + 0.25, t) * (1 - 0.6 * k * k) * r;
  };
  const flashAmount = (t) => (t >= T_SNAP ? Math.max(strokeAt(t), 0.2 * Math.exp(-(t - T_SNAP) * 7)) : 0);
  const flashEnv = (t) => {
    const a = t - T_SNAP;
    return a < 0 ? 0 : strokeAt(t) + 0.07 * Math.exp(-a * 3.2) * (1 - FX.smoothstep(0.75, 1.0, a));
  };
  const runeFade = (t) => 1 - FX.smoothstep(8.15, 8.95, t);
  const suckAmount = (t) => FX.smoothstep(2.35, 3.3, t) * (1 - FX.smoothstep(T_SNAP - 0.12, T_SNAP, t));

  const HEADS = (() => {
    const r = FX.rng(777);
    return Array.from({ length: 7 }, (_, k) => [
      (Math.PI * 2 * (k + 0.75 * r())) / 7, 0.8 + 0.4 * r(), 0.14 + 0.5 * r(), 0.3 + 0.95 * r() * r(),
    ]);
  })();
  const headUniform = (t) => {
    const s = spin(t), out = new Float32Array(28);
    HEADS.forEach((h, k) => out.set([h[0] + s * h[1], h[2], h[3], 0], k * 4));
    return out;
  };

  const GATE = `
#define CY ${CY.toFixed(3)}
#define FZ ${FZ.toFixed(3)}
#define T_RING ${T_RING.toFixed(3)}
#define T_SNAP ${T_SNAP.toFixed(3)}
#define TRACE_A0 ${TRACE_A0.toFixed(3)}
uniform float uT, uRingR, uRingI, uSpin, uOpen, uPortalI, uFlashI, uRuneFade, uColl, uTrace;
uniform vec4 uHeads[7];
uniform vec3 uMoonDir, uMoonCol, uWorldLight, uRingCol, uFlashL;
const vec3 GSUN = normalize(vec3(-0.60, 0.43, -0.67));
float ringWobble(float a){
  float env = 0.25 + 0.75 * smoothstep(-0.2, 0.9, sin(4.0*a + 1.7*uT + sin(7.0*a - 2.3*uT)));
  return 0.9*(0.015*sin(2.0*a - 2.5*uT + 0.7) + 0.021*sin(3.0*a + 3.9*uT) + 0.014*sin(5.0*a + 2.0 - 5.9*uT)
       + env*(0.012*sin(11.0*a - 8.1*uT + 2.0*sin(3.0*a + uT)) + 0.009*sin(19.0*a + 12.1*uT) + 0.0068*sin(31.0*a - 15.3*uT + 1.1) + 0.0045*sin(47.0*a + 19.7*uT + 2.3)));
}
float collapseBites(float a){
  return mix(0.55, 1.2, smoothstep(0.68, 0.95, uColl)) * clamp(0.22 + 0.13*sin(2.0*a + 0.7 + 2.1*uT) + 0.09*sin(3.0*a - 1.9 - 2.9*uT) + 0.065*sin(5.0*a + 4.0 + 5.1*uT)
               + 0.045*sin(9.0*a + 1.3 - 7.3*uT) + 0.026*sin(17.0*a + 2.2 + 11.0*uT) + 0.012*sin(29.0*a - 13.0*uT), 0.0, 0.48);
}
float ringRadiusAt(float a){ return uRingR * (1.0 + ringWobble(a)) * (uColl > 0.0 ? 1.0 - smoothstep(0.05, 0.6, uColl) * collapseBites(a) : 1.0); }
float traced(float a){
  if (uTrace >= 1.0) return 1.0;
  float d = mod(a - TRACE_A0, TAU) / TAU;
  float head = smoothstep(uTrace + 0.012, uTrace - 0.02, d), shut = smoothstep(0.86, 1.0, uTrace);
  if (d < 0.93) return head * mix(smoothstep(-0.06, 0.07, d), 1.0, shut);
  return max(head, mix(smoothstep(-0.06, 0.07, d - 1.0), 1.0, shut * smoothstep(0.93, 1.0, d)));
}
float traceHead(float a){
  if (uTrace <= 0.0 || uTrace >= 1.3) return 0.0;
  float d = mod(a - TRACE_A0 - uTrace * TAU + PI, TAU) - PI;
  float h = d > 0.0 ? exp(-sq(d / 0.07)) : exp(d / 0.5);
  return h * (1.0 - smoothstep(1.0, 1.3, uTrace));
}
float headGlow(float a){
  float s = 0.0;
  for (int k = 0; k < 7; k++){
    vec4 H = uHeads[k];
    float d = mod(H.x - a, TAU);
    s += H.z * max(exp(-d / H.y) * (1.0 - smoothstep(4.5, TAU, d)), 0.7 * exp(-(TAU - d) / 0.05));
  }
  return s;
}
vec3 headParts(float a){
  float knot = 0.0, tail = 0.0, age = 3.0;
  for (int k = 0; k < 7; k++){
    vec4 H = uHeads[k];
    float d = mod(H.x - a, TAU);
    float s = 0.55 + 0.45 * min(H.z, 1.0);
    knot += s * (d < PI ? exp(-d / 0.085) : exp(-(TAU - d) / 0.022));
    float lead = exp(-(TAU - d) / 0.05);
    float tl = s * max(exp(-d / (H.y * 1.2)) * (1.0 - smoothstep(4.5, TAU, d)), lead);
    if (tl > tail){ tail = tl; age = lead > 0.5 ? 0.0 : d / H.y; }
  }
  return vec3(min(knot, 1.15), tail, age);
}
`;

  const TEAR = `
#define TEAR_E ${TEAR_E.toFixed(4)}
#define T_SHATTERED ${T_SHATTERED.toFixed(3)}
#define IMPACT_X (${IMPACT[0].toFixed(3)})
#define IMPACT_Y (${IMPACT[1].toFixed(3)})
uniform sampler2D uTearA, uTearB;
vec2 tearUV(vec2 q){ return q / (2.0 * TEAR_E) + 0.5; }
vec4 tearA(vec2 uv){
  ivec2 m = textureSize(uTearA, 0) - 1;
  vec2 st = uv * vec2(m + 1) - 0.5, f = st - floor(st);
  ivec2 i = ivec2(floor(st));
  return mix(mix(texelFetch(uTearA, clamp(i, ivec2(0), m), 0), texelFetch(uTearA, clamp(i + ivec2(1, 0), ivec2(0), m), 0), f.x),
             mix(texelFetch(uTearA, clamp(i + ivec2(0, 1), ivec2(0), m), 0), texelFetch(uTearA, clamp(i + 1, ivec2(0), m), 0), f.x), f.y);
}
bool tornAt(vec2 q){ return uOpen > 0.0 && (uT >= T_SHATTERED || textureLod(uTearB, tearUV(q), 0.0).g <= uT); }
bool thinsAt(vec2 q){ return uOpen > 0.0 && (uT >= T_SHATTERED || textureLod(uTearB, tearUV(q), 0.0).g <= uT + 0.1 + max(uT - 2.7, 0.0) * 2.5); }
float tearTime(vec2 uv){
  ivec2 m = textureSize(uTearB, 0) - 1;
  vec2 st = uv * vec2(m + 1) - 0.5, f = st - floor(st);
  ivec2 i = ivec2(floor(st));
  return mix(mix(texelFetch(uTearB, clamp(i, ivec2(0), m), 0).g, texelFetch(uTearB, clamp(i + ivec2(1, 0), ivec2(0), m), 0).g, f.x),
             mix(texelFetch(uTearB, clamp(i + ivec2(0, 1), ivec2(0), m), 0).g, texelFetch(uTearB, clamp(i + 1, ivec2(0), m), 0).g, f.x), f.y);
}
`;

  const FLAKE = `
uniform vec4 uShard[48];
uniform float uShardR[48];
uniform vec4 uFlakeP[48];
uniform vec4 uFlakeA[48];
uniform vec4 uFlakeQ[48];
uniform vec4 uFlakeB;
uniform int uFlakeN;
bool flakesNear(vec3 ro, vec3 rd){
  vec3 oc = uFlakeB.xyz - ro; float tc = dot(oc, rd);
  return dot(oc, oc) - tc * tc < uFlakeB.w * uFlakeB.w;
}
bool flakeHit(int i, vec3 ro, vec3 rd, out vec3 nrm, out vec2 qs, out float u, out float th, out int k){
  nrm = vec3(0.0, 0.0, 1.0); qs = vec2(0.0); th = 0.0;
  vec4 P = uFlakeP[i], Q = uFlakeQ[i];
  k = int(P.w + 0.5); u = Q.w;
  float reach = uShardR[k] * Q.z;
  vec3 oc = P.xyz - ro; float tc = dot(oc, rd);
  if (dot(oc, oc) - tc * tc > reach * reach) return false;
  vec3 ax = uFlakeA[i].xyz;
  float cs = cos(uFlakeA[i].w), sn = sin(uFlakeA[i].w);
  vec3 m = ro - P.xyz;
  vec3 ol = m * cs - cross(ax, m) * sn + ax * dot(ax, m) * (1.0 - cs);
  vec3 dl = rd * cs - cross(ax, rd) * sn + ax * dot(ax, rd) * (1.0 - cs);
  if (abs(dl.z) < 1e-3) return false;
  th = -ol.z / dl.z;
  if (th <= 0.0) return false;
  qs = Q.xy + (ol.xy + dl.xy * th) / Q.z;
  nrm = vec3(0.0, 0.0, cs) + cross(ax, vec3(0.0, 0.0, 1.0)) * sn + ax * ax.z * (1.0 - cs);
  return length(qs) < uRingR;
}
float flakeHeld(vec2 qs, int k){
  return smoothstep(-0.008, 0.03, tearTime(tearUV(qs)) - uShard[k].z) * smoothstep(0.0012, 0.009, tearA(tearUV(qs)).r);
}
vec2 chipHash(vec2 c){
  vec3 p3 = fract(vec3(c.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
vec3 chipCell(vec2 x, float scale){
  vec2 p = x * scale, i = floor(p), f = p - i;
  vec2 mg = vec2(0.0), mr = vec2(0.0);
  float md = 8.0;
  for (int k = 0; k < 9; k++){
    vec2 g = vec2(float(k % 3 - 1), float(k / 3 - 1));
    vec2 r = g + chipHash(i + g) - f;
    float d = dot(r, r);
    if (d < md){ md = d; mr = r; mg = g; }
  }
  float bd = 8.0;
  for (int k = 0; k < 9; k++){
    vec2 g = mg + vec2(float(k % 3 - 1), float(k / 3 - 1));
    vec2 r = g + chipHash(i + g) - f;
    vec2 df = r - mr;
    float l2 = dot(df, df);
    if (l2 > 1e-5) bd = min(bd, dot(0.5 * (mr + r), df / sqrt(l2)));
  }
  return vec3(bd / scale, (i + mg + chipHash(i + mg)) / scale);
}
`;

  const RUNES = `
float segDist(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float runeSDF(vec2 p, int id){
  vec3 h = hashI3(ivec3(id, 91, 7));
  vec3 g = hashI3(ivec3(id, 13, 29));
  float sx = h.x < 0.62 ? -0.14 : 0.14;
  float d = segDist(p, vec2(sx, -0.42), vec2(sx, 0.42));
  for (int i = 0; i < 3; i++){
    vec3 b = hashI3(ivec3(id, 31 + i, 5));
    if (i == 2 && b.z < 0.4) continue;
    float y0 = -0.34 + 0.22 * floor(b.x * 4.0);
    float side = sx > 0.0 ? -1.0 : 1.0;
    float y1 = y0 + (b.z < 0.5 ? 0.19 : -0.19);
    if (abs(y1) > 0.42) y1 = 2.0 * y0 - y1;
    float x1 = sx + side * (0.22 + 0.13 * g.x);
    d = min(d, segDist(p, vec2(sx, y0), vec2(x1, y1)));
    if (i == 0 && g.y < 0.4) d = min(d, segDist(p, vec2(x1, y1), vec2(x1, y1 - 0.24)));
  }
  float sd_ = sx > 0.0 ? -1.0 : 1.0;
  if (g.z < 0.3) d = min(d, segDist(p, vec2(sx, 0.42), vec2(sx + sd_ * 0.26, 0.42 - 0.1 * g.y)));
  return d;
}
float gRuneD = 0.0;
float igniteAt(float t0){
  float x = uT - t0;
  if (x < 0.0) return 0.0;
  float h = fract(sin(t0 * 91.7 + 4.1) * 43758.5453);
  float D = 0.15 + 0.1 * h;
  float rise = smoothstep(0.0, D, x);
  float gut = x < D ? 0.35 + 0.65 * step(0.42, fract(sin(floor(x * 34.0 + h * 9.0) * 12.9898) * 43758.5453)) : 1.0;
  float flare = 1.2 * exp(-sq((x - D) / 0.08));
  float flick = 0.86 + 0.14 * sin(uT * 9.0 + t0 * 37.0) * sin(uT * 23.0 + t0 * 11.0);
  float surge = 1.0 + 0.7 * exp(-abs(uT - 2.0) * 6.0) + 0.5 * exp(-abs(uT - 2.6) * 6.0) + 0.9 * uFlashI + 0.14 * uColl * sin(uT * 17.0 + t0 * 29.0);
  float fade = 1.0 - smoothstep(8.06 + 0.2 * gRuneD + 0.06 * h, 8.36 + 0.24 * gRuneD + 0.04 * h, uT);
  float ember = 0.135 * (0.25 + 0.75 * h) * smoothstep(8.16, 8.34, uT) * (1.0 - smoothstep(8.45 + 0.25 * h, 8.72 + 0.2 * h, uT));
  return (rise * gut + flare * rise) * flick * surge * fade + ember;
}
vec3 runeColor(float I){
  vec3 c = mix(vec3(0.02, 0.42, 1.0), vec3(0.5, 0.9, 1.0), smoothstep(1.15, 2.8, I));
  return mix(c, vec3(0.008, 0.09, 0.85), smoothstep(8.12, 8.7, uT)) * I;
}
`;

  const LIGHT = `
const vec3 BACKMOON = vec3(-0.481, 0.268, -0.835);
uniform sampler2D uParaMap, uAOMap;
const vec2 DK[12] = vec2[12](vec2(-0.326,-0.406), vec2(-0.840,-0.074), vec2(-0.696,0.457), vec2(-0.203,0.621), vec2(0.962,-0.195), vec2(0.473,-0.480),
  vec2(0.519,0.767), vec2(0.185,-0.893), vec2(0.507,0.064), vec2(0.896,0.412), vec2(-0.322,-0.933), vec2(-0.792,-0.598));
float portalVis(vec3 p, float seed){
  vec3 d = p - vec3(0.0, CY, 0.0); float r = length(d); vec3 n = d / r;
  if (p.z < 0.0){ d.z = -d.z; n.z = -n.z; }
  vec2 uv = n.xy / (1.0 + n.z) * 0.5 + 0.5;
  mat2 m = rot2(seed * TAU);
  float search = 0.16 / max(r, 0.6), sum = 0.0, cnt = 0.0;
  for (int i = 0; i < 8; i++){
    float z = textureLod(uParaMap, uv + m * DK[i] * search, 0.0).r * 20.0;
    if (z < r - 0.06){ sum += z; cnt += 1.0; }
  }
  if (cnt < 0.5) return 1.0;
  float zb = sum / cnt;
  float pen = clamp((r - zb) / max(zb, 0.3) * 0.2 / r, 0.0015, search);
  float v = 0.0;
  mat2 m2 = rot2(seed * TAU + 2.39996);
  for (int i = 0; i < 8; i++){
    v += smoothstep(r - 0.09, r - 0.02, textureLod(uParaMap, uv + m * DK[i] * pen, 0.0).r * 20.0);
    v += smoothstep(r - 0.09, r - 0.02, textureLod(uParaMap, uv + m2 * DK[i] * pen * 0.62, 0.0).r * 20.0);
  }
  return v / 16.0;
}
float aoAt(vec2 xz){
  vec2 uv = vec2((xz.x + 8.0) / 16.0, (xz.y + 7.0) / 16.0);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 1.0;
  return textureLod(uAOMap, uv, 0.0).r;
}
uniform vec4 uArcP[8];
uniform vec4 uArcI[8];
uniform vec4 uScorch[4];
float emberDots(vec2 p, float cell, float few, float t){
  vec2 g = p / cell, c = floor(g);
  if (hash12(c + 9.3) < few) return 0.0;
  vec2 q = (g - c - 0.25 - 0.5 * vec2(hash12(c + 3.1), hash12(c + 17.7))) * cell;
  float rad = 0.005 + 0.011 * sq(hash12(c + 5.5));
  float life = 1.0 - smoothstep(8.12 + 0.3 * hash12(c + 2.2), 8.28 + 0.34 * hash12(c + 2.2), t);
  return smoothstep(rad * 1.5, rad * 0.35, length(q * vec2(1.0, 0.75))) * (0.5 + 0.9 * hash12(c + 23.0)) * life;
}
float gChar = 0.0;
vec3 scorch(vec3 p){
  vec3 sum = vec3(0.0);
  gChar = 0.0;
  for (int i = 0; i < 4; i++){
    vec4 S = uScorch[i];
    if (S.w <= 0.0) continue;
    vec3 rel = p - S.xyz;
    if (dot(rel, rel) > 0.16) continue;
    float n1 = textureLod(uNoise, p * 2.3 + float(i) * 0.27, 0.0).b - 0.5, n2 = textureLod(uNoise, p * 7.0 + 0.4, 0.0).b - 0.5;
    float d = length(rel) + n1 * 0.16 + n2 * 0.035;
    float patchK = smoothstep(0.14, 0.02, d);
    float vein = pow(saturate(1.0 - abs(textureLod(uNoise, p * 2.6 + 0.13, 0.0).b - 0.5) * 8.0), 2.0);
    float grain = textureLod(uNoise, p * 3.5 + 0.7, 0.0).b;
    float heat = S.w * (exp(-d * d / 0.0022) * (0.3 + 1.3 * smoothstep(0.4, 0.62, grain)) + patchK * vein * 0.42);
    sum += mix(vec3(0.95, 0.3, 0.045), vec3(1.0, 0.66, 0.28), smoothstep(0.3, 0.9, heat)) * heat * heat * 2.1 * smoothstep(0.12, 0.34, S.w);
    gChar = max(gChar, smoothstep(0.3, 0.06, d) * min(S.w * 6.0, 1.0));
  }
  return sum;
}
vec3 edgeVec(vec3 a, vec3 b){
  float x = dot(a, b), y = abs(x);
  float u = 0.8543985 + (0.4965155 + 0.0145206 * y) * y;
  float w = 3.4175940 + (4.1616724 + y) * y;
  float t = u / w;
  return cross(a, b) * (x > 0.0 ? t : 0.5 * inversesqrt(max(1.0 - x * x, 1e-7)) - t);
}
float clippedFF(float nl, float f){
  float h2 = 1.0 / clamp(f, 1e-4, 1.0);
  float k2 = 1.0 - h2 * nl * nl;
  if (k2 <= 0.001) return max(nl, 0.0) / h2;
  float r = nl * acos(clamp(-nl * sqrt((h2 - 1.0) / max(1.0 - nl * nl, 1e-4)), -1.0, 1.0)) - sqrt(k2 * (h2 - 1.0));
  return (r / h2 + atan(sqrt(k2 / max(h2 - 1.0, 1e-4)))) / PI;
}
vec3 gDiscDir = vec3(0.0); float gDiscLen = 0.0;
float discFF(vec3 p, vec3 n, float R, out vec3 toward){
  const vec2 OCT[8] = vec2[8](vec2(1.0, 0.0), vec2(0.7071, 0.7071), vec2(0.0, 1.0), vec2(-0.7071, 0.7071),
                              vec2(-1.0, 0.0), vec2(-0.7071, -0.7071), vec2(0.0, -1.0), vec2(0.7071, -0.7071));
  float Ro = R * 1.03;
  vec3 c = vec3(0.0, CY, 0.0) - p;
  vec3 F = vec3(0.0);
  vec3 first = normalize(c + vec3(Ro, 0.0, 0.0)), prev = first;
  for (int i = 1; i < 8; i++){
    vec3 cur = normalize(c + vec3(OCT[i] * Ro, 0.0));
    F += edgeVec(prev, cur);
    prev = cur;
  }
  F += edgeVec(prev, first);
  F *= p.z >= 0.0 ? -1.0 : 1.0;
  float len = length(F);
  toward = F / max(len, 1e-6);
  gDiscDir = toward; gDiscLen = len;
  return len > 1e-4 ? clippedFF(dot(n, toward), len) : 0.0;
}
vec3 portalLight(vec3 p, vec3 n, vec3 v, vec3 alb, float rough, float specK){
  if (dot(uWorldLight, vec3(1.0)) <= 0.004) return vec3(0.0);
  float R = max(uRingR, 0.05);
  vec3 C = vec3(0.0, CY, 0.0);
  vec3 toward;
  vec3 diff = alb * discFF(p, n, R, toward);
  vec3 r = reflect(-v, n);
  float tp = abs(r.z) > 1e-4 ? -p.z / r.z : -1.0;
  vec2 q = tp > 0.0 ? (p + r * tp).xy - C.xy : vec2(0.0);
  float lq = length(q); if (lq > R * 0.85) q *= R * 0.85 / lq;
  vec3 ls = normalize(vec3(C.xy + q, 0.0) - p);
  float d2 = dot(C - p, C - p);
  vec3 spec = shadeGGX(n, v, ls, vec3(0.0), max(rough, 0.3), vec3(0.04)) * R * R / (R * R + d2);
  return (diff + spec * specK * smoothstep(0.08, 0.35, rough)) * uWorldLight;
}
vec3 flashLight(vec3 p, vec3 n, vec3 v, vec3 alb, float rough, float seed){
  if (uFlashL.b <= 0.003) return vec3(0.0);
  vec3 L = vec3(0.0, CY, 0.0) - p; float d2 = dot(L, L); vec3 l = L * inversesqrt(d2);
  float nl = saturate(dot(n, l));
  if (nl <= 0.0) return vec3(0.0);
  vec3 c = alb * nl + shadeGGX(n, v, l, vec3(0.0), max(rough, 0.22), vec3(0.04)) * 0.4;
  return c * uFlashL * 3.0 * portalVis(p + n * 0.02, seed) / (0.1 + d2);
}
vec3 flashStone(vec3 p, vec3 n, vec3 v, vec3 alb, float rough){
  if (uFlashL.b <= 0.003) return vec3(0.0);
  vec3 L = vec3(0.0, CY, 1.6) - p; float d2 = dot(L, L); vec3 l = L * inversesqrt(d2);
  float nl = saturate(dot(n, l));
  if (nl <= 0.0) return vec3(0.0);
  vec3 c = alb * nl + shadeGGX(n, v, l, vec3(0.0), max(rough, 0.22), vec3(0.04)) * 0.4;
  return c * uFlashL * (uT < T_SNAP + 0.075 ? 3.6 : 0.8) / (0.8 + d2);
}
vec3 ringLight(vec3 p, vec3 n, vec3 v, vec3 alb, float rough){
  if (uRingI <= 0.001 || uRingR < 0.02) return vec3(0.0);
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 8; k++){
    float a = uSpin * 0.83 + float(k) * TAU / 8.0;
    float on = traced(mod(a, TAU));
    if (on <= 0.0) continue;
    vec3 L = vec3(cos(a) * uRingR, CY + sin(a) * uRingR, 0.0) - p;
    float d2 = dot(L, L) + 0.32;
    float flick = 0.75 + 0.5 * fract(sin(float(k) * 91.7 + floor(uT * 30.0) * 7.13) * 43758.5);
    sum += shadeGGX(n, v, L / sqrt(d2), alb, max(rough, 0.22), vec3(0.04)) / d2 * flick * on;
  }
  return sum * uRingCol * uRingI * 0.085;
}
vec3 arcLight(vec3 p, vec3 n, vec3 v, vec3 alb, float rough){
  vec3 sum = scorch(p);
  for (int i = 0; i < 8; i++){
    vec3 I = uArcI[i].rgb;
    if (I.b <= 0.0) continue;
    vec3 L = uArcP[i].xyz - p; float d2 = dot(L, L);
    float d = sqrt(d2);
    sum += shadeGGX(n, v, L / max(d, 1e-4), alb, max(rough, 0.25), vec3(0.04)) * I / (d2 + 0.02);
    sum += I * exp(-d / 0.035) * 8.0 * uArcP[i].w;
  }
  return sum;
}
`;

  const DUNEMAP = `
#define DS 40.0
#define DX 450.0
#define DZ0 30.0
#define DZ1 -620.0
`;
  const DUNE_BAKE = `
#include <common>
#include <noise>
${DUNEMAP}
uniform float uRes;
out vec4 o;
vec2 duneP(vec2 uv){
  float s = uv.x * 2.0 - 1.0;
  return vec2(sign(s) * DS * (exp(abs(s) * log(1.0 + DX / DS)) - 1.0),
              DZ0 - DS * (exp(uv.y * log(1.0 + (DZ0 - DZ1) / DS)) - 1.0));
}
float section(float f){
  const float C = 0.74;
  if (f < C){ float x = f / C; return mix(x, x * x * (3.0 - 2.0 * x), 0.55); }
  float x = (f - C) / (1.0 - C);
  return pow(max(1.0 - x, 0.0), 1.22);
}
float vn(vec2 p){ return vnoise2(p); }
float ridgeX(float z){ return 2.6 * sin(z * 0.082 + 1.1) + 1.4 * sin(z * 0.031 + 2.7) + 1.8; }
float ridgeProf(float s, float H){
  return s < 0.0 ? H * pow(max(1.0 + s / (H * 3.6), 0.0), 1.35) : H * pow(max(1.0 - s / (H * 1.5), 0.0), 1.12);
}
float field(vec2 p, out float crest){
  const vec2 W = vec2(0.935, 0.355);
  vec2 T = vec2(-W.y, W.x);
  float warp = (vn(p / 47.0 + 11.3) - 0.5) * 1.15 + (vn(p / 19.0 + 3.7) - 0.5) * 0.3;
  float ph = dot(p, W) / 33.0 + warp;
  float f = fract(ph);
  float amp = 0.6 + 4.4 * smoothstep(0.22, 0.82, vn(p / 62.0 + 5.1));
  amp *= 1.0 + smoothstep(65.0, 240.0, -p.y) * (1.5 - 1.0 * smoothstep(-5.0, 40.0, p.x));
  amp *= 0.72 + 0.56 * vn(vec2(dot(p, T) / 17.0, floor(ph) * 7.31));
  float h = section(f) * amp;
  crest = smoothstep(0.05, 0.0, abs(f - 0.74)) * smoothstep(1.4, 3.2, amp);
  float ph2 = dot(p, vec2(0.86, 0.51)) / 8.3 + (vn(p / 13.0) - 0.5) * 1.5 + (vn(p / 4.7) - 0.5) * 0.3;
  float m = smoothstep(0.38, 0.66, vn(p / 23.0 + 9.0)) * smoothstep(0.74, 0.5, f);
  h += section(fract(ph2)) * 0.62 * m;
  h += vn(p / 90.0) * 1.7 + vn(p / 9.0 + 2.0) * 0.12;
  h *= 0.3 + 0.7 * smoothstep(8.0, 62.0, -p.y);
  float z = p.y;
  float H = 3.7 * smoothstep(-92.0, -58.0, z) * smoothstep(-10.0, -27.0, z) * (0.82 + 0.3 * vn(vec2(z * 0.09, 3.1)));
  if (H > 0.01){
    float s = p.x - ridgeX(z) - (vn(vec2(z * 0.21, 7.7)) - 0.5) * 1.1;
    float hr = (ridgeProf(s - 0.12, H) + 2.0 * ridgeProf(s, H) + ridgeProf(s + 0.12, H)) * 0.25;
    float k = 0.45;
    float b = clamp(0.5 + 0.5 * (h - hr) / k, 0.0, 1.0);
    float hm = mix(hr, h, b) + k * b * (1.0 - b);
    crest = max(crest * step(hr, h), smoothstep(0.7, 0.0, abs(s)) * step(h, hr) * smoothstep(0.6, 2.0, H));
    h = hm;
  }
  const vec3 ST[6] = vec3[6](vec3(-10.5, -37.0, 3.0), vec3(6.9, -43.0, 3.2), vec3(-24.0, -70.0, 4.6), vec3(5.6, -24.5, 1.4), vec3(-6.3, -22.5, 1.1), vec3(4.4, -30.0, 1.5));
  for (int k = 0; k < 6; k++){
    vec2 r = p - ST[k].xy;
    float R = ST[k].z;
    if (dot(r, r) > 25.0 * R * R) continue;
    float al = dot(r, W), ac = dot(r, T), lr = length(r);
    h += R * (0.28 * exp(-sq(max(al, 0.0) / (R * 2.2)) - sq(ac / (R * 0.8))) * smoothstep(-0.4 * R, 0.6 * R, al) + 0.22 * exp(-sq((lr - 0.7 * R) / (0.4 * R))));
    h -= R * 0.17 * exp(-sq((lr - 1.45 * R) / (0.3 * R))) * smoothstep(0.3, -0.6, al / max(lr, 1e-3));
  }
  float lr = length((p - vec2(-1.0, -26.7)) * vec2(0.85, 1.0));
  if (lr < 1.9) h += 0.95 * max(1.0 - sqrt(lr * lr + 0.05) / 1.75, 0.0);
  return h;
}
void main(){
  vec2 p = duneP(gl_FragCoord.xy / uRes);
  float c0, c1;
  float h = field(p, c0);
  float e = 0.09 + length(p) * 0.0004;
  vec2 g = vec2(field(p + vec2(e, 0.0), c1) - field(p - vec2(e, 0.0), c1),
                field(p + vec2(0.0, e), c1) - field(p - vec2(0.0, e), c1)) / (2.0 * e);
  o = vec4(h, g, c0);
}`;

  const WORLD = `
#define GY 6.0
${DUNEMAP}
const vec3 WSUN = vec3(-0.6027, 0.4320, -0.6731);
const vec2 WGLOW = vec2(-0.5, -0.866);
const vec2 WIND = vec2(0.935, 0.355);
const vec3 PDIR = vec3(0.0, 0.1375, -0.9905);
uniform sampler2D uDune;

vec4 duneAt(vec2 p){
  float s = sign(p.x) * log(1.0 + abs(p.x) / DS) / log(1.0 + DX / DS);
  float v = log(1.0 + max(DZ0 - p.y, 0.0) / DS) / log(1.0 + (DZ0 - DZ1) / DS);
  return textureLod(uDune, vec2(s * 0.5 + 0.5, v), 0.0);
}
vec3 worldHorizon(vec3 d){
  float s = max(dot(normalize(vec2(d.x, d.z)), WGLOW), 0.0);
  return mix(vec3(0.70, 0.43, 0.38), vec3(1.35, 0.74, 0.40), pow(s, 1.7));
}
vec3 worldAerial(vec3 col, vec3 d, float t){ return mix(col, worldHorizon(d) * vec3(0.7, 0.7, 0.76), 1.0 - exp(-pow(t * 0.005, 1.35))); }
vec4 planet(vec3 d){
  if (dot(d, PDIR) < 0.9) return vec4(0.0);
  vec3 ex = normalize(cross(PDIR, vec3(0.0, 1.0, 0.0))), ey = cross(ex, PDIR);
  const float sr = 0.132;
  vec2 uv = vec2(dot(d, ex), dot(d, ey)) / sr;
  float r = length(uv);
  if (r >= 1.02) return vec4(0.0);
  vec3 Lp = normalize(vec3(-0.85, 0.42, -0.17));
  vec3 axis = normalize(ey * 0.86 + ex * 0.34 - PDIR * 0.36);
  float z = sqrt(max(1.0 - r * r, 0.0));
  vec3 n = normalize(ex * uv.x + ey * uv.y - PDIR * z);
  float lat = dot(n, axis);
  vec3 east = normalize(cross(axis, -PDIR)), front = cross(east, axis);
  float lon = atan(dot(n, east), dot(n, front)) + uT * 0.012;
  float cl = sqrt(max(1.0 - lat * lat, 0.0));
  vec3 m = vec3(sin(lon) * cl, lat, cos(lon) * cl);
  float turb = textureLod(uNoise, m * 1.5 + 0.23, 0.0).b - 0.5;
  float eddy = textureLod(uNoise, vec3(m.x * 2.4, m.y * 9.0, m.z * 2.4) + 0.61, 0.0).b - 0.5;
  float fine = textureLod(uNoise, vec3(m.x * 4.5, m.y * 14.0, m.z * 4.5) + 0.37, 0.0).b - 0.5;
  float y = m.y + turb * 0.1 + eddy * 0.06 + fine * 0.022;
  float b1 = textureLod(uNoise, vec3(y * 0.9, 0.31, 0.6), 0.0).b;
  float b2 = textureLod(uNoise, vec3(y * 2.2 + 0.4, 0.71, 0.2), 0.0).b;
  float b3 = textureLod(uNoise, vec3(y * 5.3, 0.13, 0.83), 0.0).b;
  vec3 a = mix(vec3(0.36, 0.1, 0.12), vec3(0.92, 0.7, 0.52), smoothstep(0.43, 0.58, b1));
  a = mix(a, vec3(0.74, 0.33, 0.13), smoothstep(0.52, 0.64, b2) * 0.8);
  a = mix(a, vec3(0.23, 0.15, 0.46), smoothstep(0.52, 0.65, 1.0 - b2) * 0.8);
  a *= 0.68 + 0.64 * smoothstep(0.38, 0.62, b3);
  a *= 0.92 + 0.36 * eddy + 0.2 * fine;
  a = mix(a, vec3(0.19, 0.2, 0.46) * (0.9 + 0.3 * fine), smoothstep(0.6, 0.9, abs(lat) + turb * 0.1));
  float mu0 = dot(n, Lp);
  float lit = smoothstep(-0.04, 0.2, mu0) * (0.3 + 0.7 * max(mu0, 0.0)) * (0.55 + 0.45 * sqrt(z));
  vec3 col = a * lit * 1.15 + a * vec3(0.012, 0.016, 0.036) * (0.4 + 0.6 * z);
  col += vec3(0.32, 0.56, 1.0) * pow(1.0 - z, 3.0) * 0.4 * smoothstep(-0.2, 0.3, mu0);
  col += vec3(0.75, 0.8, 1.0) * pow(1.0 - z, 8.0) * smoothstep(0.0, 0.5, mu0) * 0.25;
  return vec4(col, smoothstep(1.012, 0.988, r));
}
vec4 moonBody(vec3 d, vec3 md, float rad, float seed){
  vec3 rel = d - md * dot(d, md);
  if (dot(d, md) < 0.9 || length(rel) > rad * 1.05) return vec4(0.0);
  vec3 ex = normalize(cross(md, vec3(0.0, 1.0, 0.0))), ey = cross(ex, md);
  vec2 uv = vec2(dot(d, ex), dot(d, ey)) / rad;
  float r = length(uv); float z = sqrt(max(1.0 - r * r, 0.0));
  vec3 n = normalize(ex * uv.x + ey * uv.y - md * z);
  float mare = textureLod(uNoise, n * 0.45 + seed * 2.0, 0.0).b;
  vec3 Lm = normalize(vec3(-0.87, 0.38, 0.06));
  float alb = 1.0, relief = 0.0;
  vec2 lt = normalize(vec2(dot(Lm, ex), dot(Lm, ey)));
  const vec3 CR[6] = vec3[6](vec3(-0.34, 0.24, 0.2), vec3(0.3, -0.46, 0.12), vec3(-0.08, -0.66, 0.06), vec3(0.46, 0.34, 0.09), vec3(-0.6, -0.18, 0.05), vec3(0.08, 0.1, 0.035));
  for (int i = 0; i < 6; i++){
    vec2 c = rot2(seed * 11.0) * CR[i].xy;
    vec2 q = uv - c + (textureLod(uNoise, n * 4.0 + seed, 0.0).rg - 0.5) * CR[i].z * 0.35;
    float k = length(q) / CR[i].z;
    if (k > 1.6) continue;
    float side = dot(q / max(length(q), 1e-4), lt);
    relief += side * (k < 1.0 ? k * k : -max(1.3 - k, 0.0) * 3.3) * 0.34;
    alb *= 1.0 + 0.34 * exp(-sq((k - 1.02) / 0.14)) - 0.16 * smoothstep(1.0, 0.6, k) + 0.3 * exp(-dot(q, q) / (CR[i].z * CR[i].z * 0.03));
  }
  float g1 = textureLod(uNoise, n * 3.7 + seed * 3.0, 0.0).b, g2 = textureLod(uNoise, n * 9.3 + seed * 5.0, 0.0).b;
  alb *= (0.84 + 0.32 * g1) * (0.9 + 0.2 * g2);
  relief += (textureLod(uNoise, (n + Lm * 0.04) * 6.1 + seed, 0.0).b - textureLod(uNoise, n * 6.1 + seed, 0.0).b) * 1.2;
  float lit = smoothstep(-0.12, 0.55, dot(n, Lm) - relief * 0.6);
  vec3 col = vec3(0.75, 0.68, 0.72) * alb * (0.45 + 1.1 * smoothstep(0.32, 0.68, mare)) * (lit * 0.8 + 0.015);
  return vec4(col, smoothstep(1.03, 0.96, r));
}
float rangeTop(float az, float fk, out float mesa, out float n2b, out float n3){
  vec2 ring = vec2(cos(az), sin(az));
  vec4 n1 = textureLod(uNoise, vec3(ring * (0.8 + 0.35 * fk) + 0.31 * fk, 0.15 + 0.4 * fk), 0.0);
  vec4 n2 = textureLod(uNoise, vec3(ring * (3.4 + 1.3 * fk), 0.67 - 0.3 * fk), 0.0);
  n3 = textureLod(uNoise, vec3(ring * 11.0, 0.31 + 0.2 * fk), 0.0).b - 0.5;
  float n4 = textureLod(uNoise, vec3(ring * 31.0, 0.59 - 0.2 * fk), 0.0).b - 0.5;
  n2b = n2.b;
  float mb = n1.b + (n2.b - 0.5) * 0.3 + n3 * 0.035;
  mesa = 0.45 * smoothstep(0.505, 0.54, mb) + 0.55 * smoothstep(0.538, 0.575, mb + n4 * 0.02);
  float shoulder = smoothstep(0.46, 0.535, mb);
  return (0.004 + 0.014 * n2.b + 0.008 * shoulder + mesa * (0.02 + 0.014 * fk + 0.01 * n2.a) + n3 * 0.007 + n4 * 0.0045 * mesa) * (1.0 - 0.28 * fk);
}
vec3 ranges(vec3 c, vec3 d){
  float e = d.y / max(length(d.xz), 1e-3);
  if (e > 0.09) return c;
  float az = atan(d.x, -d.z);
  vec2 ring = vec2(cos(az), sin(az));
  vec3 haze = worldHorizon(d) * 0.8;
  for (int k = 0; k < 2; k++){
    float fk = float(k);
    float mesa, n2b, n3;
    float h = rangeTop(az, fk, mesa, n2b, n3);
    float m = smoothstep(0.0016, -0.0016, e - h);
    if (m <= 0.0) continue;
    float strata = textureLod(uNoise, vec3(e * 47.0 + n2b * 0.4, 0.2 + 0.3 * fk, 0.6), 0.0).b;
    float face = textureLod(uNoise, vec3(ring * 7.0 + e * 3.0, e * 23.0), 0.0).b;
    vec3 rock = mix(vec3(0.24, 0.08, 0.11), vec3(0.6, 0.24, 0.18), smoothstep(0.38, 0.64, face)) * (0.45 + 1.1 * strata);
    float lean = textureLod(uNoise, vec3(ring * 9.0, e * 14.0 + 0.3 * fk), 0.0).b - 0.5;
    vec2 gq = ring * 15.0 + vec2(-ring.y, ring.x) * lean * 0.45;
    float gy = textureLod(uNoise, vec3(gq + e * 5.0, 0.43 + 0.2 * fk + e * 6.0), 0.0).b - 0.5;
    float gy2 = textureLod(uNoise, vec3(gq + vec2(-ring.y, ring.x) * 0.05 + e * 5.0, 0.43 + 0.2 * fk + e * 6.0), 0.0).b - 0.5;
    rock *= 1.0 - 0.32 * smoothstep(0.0, -0.14, gy) * mesa;
    rock *= 1.0 + 0.26 * clamp((gy2 - gy) * 9.0, -1.0, 1.0) * mesa;
    rock += vec3(0.32, 0.13, 0.05) * smoothstep(0.0045, 0.0005, h - e) * smoothstep(-0.05, 0.1, n3 + 0.02);
    float mh, mm, nh;
    float slope = rangeTop(az + 0.012, fk, mm, mh, nh) - rangeTop(az - 0.012, fk, mm, mh, nh);
    rock *= 1.0 + 0.95 * clamp(slope * 80.0, -0.62, 1.0) * smoothstep(0.03, 0.0, h - e);
    float skirt = h * (0.22 + 0.32 * textureLod(uNoise, vec3(ring * 23.0, 0.57 + 0.1 * fk), 0.0).b);
    float sk = smoothstep(0.0012, -0.0012, e - skirt) * mesa;
    rock = mix(rock, vec3(0.55, 0.23, 0.13) * (0.8 + 0.5 * clamp(slope * 90.0, -0.5, 1.0)), sk * 0.75);
    rock = mix(rock, haze, saturate(0.57 - 0.22 * fk + 0.46 * (1.0 - smoothstep(0.0, max(h, 0.01), e))));
    c = mix(c, rock, m);
  }
  return c;
}
float heapDens(vec2 q){
  float base = textureLod(uNoise, vec3(q.x * 0.55, q.y * 0.9, 0.21), 0.0).r;
  float lumps = textureLod(uNoise, vec3(q.x * 1.15, q.y * 1.3, 0.63), 0.0).r;
  float body = base + (lumps - 0.5) * 0.45;
  float heap = smoothstep(0.38, 0.62, textureLod(uNoise, vec3(q.x * 0.21 + 0.4, 0.5, 0.5), 0.0).b);
  float top = 0.25 + 1.05 * heap * smoothstep(0.35, 0.75, base);
  return smoothstep(0.0, 0.12, q.y) * smoothstep(top, top * 0.3, q.y + (0.5 - lumps) * 0.45) * smoothstep(0.24, 0.66, body) * heap *
         smoothstep(0.28, 0.46, base) * (1.0 - 0.85 * exp(-sq((q.x + 1.3) / 0.5)));
}
vec3 heapClouds(vec3 c, vec3 d, float behind){
  float az = atan(d.x, -d.z);
  vec2 q = vec2(az * 7.5 + uT * 0.006, (d.y - 0.012) * 12.0);
  float a = heapDens(q);
  if (a <= 0.001) return c;
  float toSun = heapDens(q + vec2(-0.16, 0.13)) * 0.6 + heapDens(q + vec2(-0.4, 0.3)) * 0.4;
  float lit = saturate(a - toSun * 0.85 + 0.1) * smoothstep(0.0, 0.6, q.y);
  vec3 body = mix(vec3(0.44, 0.33, 0.36), vec3(0.66, 0.5, 0.48), smoothstep(0.1, 0.9, q.y));
  vec3 cloud = mix(body, vec3(1.7, 1.08, 0.72), saturate(lit * 1.5));
  cloud = mix(cloud, worldHorizon(d) * 0.85, 0.3 + 0.35 * smoothstep(0.35, 0.0, q.y));
  return mix(c, cloud, a * (0.95 - 0.45 * behind));
}
vec3 worldSky(vec3 d, bool full){
  float y = d.y;
  vec3 c = mix(worldHorizon(d), vec3(0.17, 0.30, 0.53), smoothstep(-0.015, 0.1, y));
  c = mix(c, vec3(0.045, 0.12, 0.32), smoothstep(0.05, 0.28, y));
  float sa = max(dot(normalize(d.xz), WGLOW), 0.0) * exp(-max(y, 0.0) * 9.0);
  c += vec3(0.9, 0.5, 0.22) * pow(sa, 6.0) * 0.5;
  float clear = smoothstep(2.78, 2.98, uT);
  vec4 pl = planet(d);
  float plk = smoothstep(0.02, 0.2, luma(pl.rgb));
  c = mix(c, c * mix(1.0, 0.82, plk) + mix(vec3(luma(pl.rgb)), pl.rgb, 0.72) * 0.6, pl.a * smoothstep(-0.02, 0.07, y) * clear);
  float moons = clear * (1.0 - smoothstep(0.04, 0.2, uColl));
  vec4 m1 = moonBody(d, normalize(vec3(-0.135, 0.205, -0.97)), 0.022, 0.13);
  c += m1.rgb * m1.a * 0.55 * moons;
  vec4 m2 = moonBody(d, normalize(vec3(-0.215, 0.152, -0.965)), 0.0095, 0.57);
  c += m2.rgb * m2.a * 0.55 * moons;
  if (y > -0.01 && y < 0.2) c = heapClouds(c, d, 0.0);
  if (y > 0.004 && y < 0.36){
    vec2 P = d.xz / (y + 0.05);
    vec2 Q = mat2(0.45, -0.89, 0.89, 0.45) * P + vec2(uT * 0.006, 0.0);
    vec2 w = vec2(textureLod(uNoise, vec3(Q * 0.06 + 0.71, 0.23), 0.0).b, textureLod(uNoise, vec3(Q * 0.06 + 0.19, 0.67), 0.0).b) - 0.5;
    Q += w * vec2(1.4, 2.4);
    float sys = smoothstep(0.5, 0.66, textureLod(uNoise, vec3(Q * vec2(0.032, 0.058) + 0.37, 0.61), 0.0).b);
    float f1 = textureLod(uNoise, vec3(Q * vec2(0.075, 0.22), 0.4), 0.0).b;
    float f2 = textureLod(uNoise, vec3(Q * vec2(0.2, 0.62) + 0.31, 0.8), 0.0).b;
    float f3 = textureLod(uNoise, vec3(Q * vec2(0.55, 1.5) + 0.13, 0.55), 0.0).b - 0.5;
    float veil = smoothstep(0.4, 0.68, f1 + (f2 - 0.5) * 0.5 + f3 * 0.3);
    float fibre = smoothstep(0.5, 0.78, f1 * 0.45 + f2 * 0.75 + f3 * 0.35 - 0.1);
    float dens = (veil * 0.34 + fibre * 0.55) * sys * smoothstep(0.006, 0.05, y) * smoothstep(0.34, 0.17, y);
    float warm = pow(max(dot(normalize(d.xz), WGLOW), 0.0), 3.0);
    vec3 cc = mix(vec3(0.5, 0.46, 0.56), vec3(1.4, 0.98, 0.74), saturate(warm * 0.55 + (f2 - 0.47) * 1.8 + 0.18));
    cc = mix(cc, vec3(0.62, 0.66, 0.82), smoothstep(0.08, 0.22, y) * 0.6);
    c = mix(c, cc, saturate(dens) * 0.72);
  }
  if (full) c = ranges(c, d);
  return c;
}
float duneTrace(vec3 o, vec3 d){
  float t = 1.0, lt = 0.0, lh = 1.0;
  for (int i = 0; i < 100; i++){
    vec3 p = o + d * t;
    float h = p.y - (duneAt(p.xz).r - GY);
    if (h < 0.0){
      for (int k = 0; k < 4; k++){
        float tm = mix(lt, t, clamp(lh / (lh - h), 0.1, 0.9));
        vec3 q = o + d * tm;
        float hm = q.y - (duneAt(q.xz).r - GY);
        if (hm < 0.0){ t = tm; h = hm; } else { lt = tm; lh = hm; }
      }
      return mix(lt, t, lh / (lh - h));
    }
    lt = t; lh = h;
    t += clamp(h * 0.5, 0.05 + t * 0.006, 4.0 + t * 0.12);
    if (t > 560.0) break;
    if (d.y > 0.0 && p.y > -GY + 22.0) return -1.0;
  }
  return d.y < -0.002 ? lt : -1.0;
}
const int NISLE = 7;
const vec4 ISLE[7] = vec4[7](vec4(-4.7, 1.9, -27.0, 2.5), vec4(38.0, 8.5, -56.0, 4.3), vec4(82.0, 4.1, -96.0, 3.8),
  vec4(-31.0, 4.5, -30.0, 3.6), vec4(52.0, 6.5, -27.0, 3.9), vec4(-63.0, 9.5, -29.0, 6.2), vec4(49.0, 12.0, -71.0, 7.0));
vec3 isleOff(int i){
  float fi = float(i), dir = (i == 1 || i == 3 || i == 6) ? -1.0 : 1.0;
  return vec3(dir * (uT - 5.0) * (0.0058 + 0.0016 * fi * 0.3) * -ISLE[i].z, 0.0042 * -ISLE[i].z * sin(uT * 0.85 + fi * 2.1), 0.0);
}
const int NPROP = 6;
const vec4 PROPS[6] = vec4[6](vec4(-10.5, 0.0, -37.0, 4.2), vec4(6.9, 0.0, -43.0, 4.6), vec4(-24.0, 0.0, -70.0, 7.0), vec4(5.6, 0.0, -24.5, 1.5),
  vec4(-6.3, 0.0, -22.5, 1.25), vec4(4.4, 0.0, -30.0, 1.15));
vec3 gThroat = vec3(0.0, -1.0, -27.0);
float gTumble = 0.0;
float gSink = 0.0;
float isleSDF(vec3 p, vec4 I, float seed);
float propSDF(vec3 p, int k, float base);
float ellipsoidShade(vec3 p, vec3 c, vec3 r){
  vec3 o = (p - c) / r, l = WSUN / r;
  float t = -dot(o, l) / dot(l, l);
  return t <= 0.0 ? 1.0 : smoothstep(0.72, 1.18, length(o + l * t));
}
float sdfShade(vec3 p, int k, vec4 C, float seed, float base, float reach){
  float tc = dot(C.xyz - p, WSUN), v = 1.0;
  for (int i = 0; i < 7; i++){
    float s = tc + (float(i) - 3.0) * reach * 0.31;
    if (s <= 0.1) continue;
    vec3 q = p + WSUN * s;
    float d = k < 0 ? isleSDF(q, C, seed) : propSDF(q, k, base);
    v = min(v, saturate(0.5 + d / (k < 0 ? 0.016 * s + 0.04 : k == 4 ? 0.07 * s + 0.26 : 0.035 * s + 0.12)));
    if (v <= 0.0) break;
  }
  return v;
}
float farShade(vec3 p){
  float s = 1.0;
  for (int i = 0; i < 6; i++){
    vec3 h = hashI3(ivec3(i, 3, 77));
    float zc = i < 3 ? -150.0 - 7.0 * float(i) : -196.0 - 9.0 * h.y;
    float k = (zc - p.z) / WSUN.z;
    if (k <= 0.0 || k > 140.0) continue;
    float xc = i < 3 ? 11.0 + float(i) * 9.5 + h.x * 3.0 : 12.0 + float(i - 3) * 15.0 + h.x * 6.0;
    float u = p.x + WSUN.x * k - xc, v = p.y + WSUN.y * k + GY;
    float H = (i == 1 ? 33.0 : 15.0 + 15.0 * h.z);
    float w = (2.1 + 1.3 * h.y) * (1.0 - 0.34 * clamp(v / H, 0.0, 1.0));
    float soft = 0.1 + k * 0.012;
    s *= 1.0 - 0.75 * smoothstep(soft, -soft, max(abs(u) - w, v - H));
  }
  float k = (-168.0 - p.z) / WSUN.z;
  if (k > 0.0 && k < 70.0){
    float u = p.x + WSUN.x * k - 9.0, v = p.y + WSUN.y * k + GY;
    float f = mod(u, 8.4) - 4.2, spring = 4.2;
    if (u > 0.0 && u < 67.0 && v < 13.0 && !(abs(f) < 2.9 && v < spring + sqrt(max(8.4 - f * f, 0.0)))) s *= 0.35;
  }
  return s;
}
float thingShade(vec3 p){
  float s = 1.0;
  if (p.z < -75.0) return farShade(p);
  for (int i = 0; i < NISLE; i++){
    vec4 I = ISLE[i]; I.xyz += isleOff(i);
    if (ellipsoidShade(p, I.xyz - vec3(0.0, 0.2 * I.w, 0.0), I.w * vec3(1.35, 0.95, 1.15)) < 0.999)
      s *= 0.24 + 0.76 * sdfShade(p, -1, I, float(i) * 0.37 + 0.11, 0.0, I.w * 1.1);
  }
  for (int k = 0; k < NPROP; k++){
    vec4 P = PROPS[k];
    if (length(p.xz - P.xz) > P.w * 4.5 + 6.0) continue;
    float base = duneAt(P.xz).r - GY;
    if (k >= 3){
      vec3 c = vec3(P.x, base + (k == 4 ? 1.4 : k == 5 ? 0.3 : 0.45 * P.w), P.z);
      float R = k == 4 ? 2.2 : k == 5 ? 2.0 : P.w;
      if (ellipsoidShade(p, c, vec3(R * 1.3, R * 1.6, R * 1.3)) < 0.999)
        s *= 0.24 + 0.76 * sdfShade(p, k, vec4(c, P.w), 0.0, base - (k >= 4 ? 0.1 : 0.25), R);
    } else {
      vec3 c = vec3(P.x, base + (k == 1 ? 1.3 : P.w * 0.3), P.z);
      s *= 0.2 + 0.8 * ellipsoidShade(p, c, k == 1 ? vec3(3.4, 2.1, 1.0) : P.w * vec3(0.55, 0.6, 0.45));
    }
  }
  return s;
}
vec3 sandShade(vec3 p, vec3 d, float t){
  vec4 D = duneAt(p.xz);
  vec3 n = normalize(vec3(-D.g, 1.0, -D.b));
  float slope = length(D.gb);
  float fp = t * 0.0019 / clamp(abs(dot(n, d)) * 2.5, 0.25, 1.0);
  float warp = textureLod(uNoise, vec3(p.xz * 0.055, 0.3), 0.0).b;
  float warp2 = textureLod(uNoise, vec3(p.xz * 0.21, 0.71), 0.0).b;
  float slip = smoothstep(0.34, 0.5, slope);
  float scour = smoothstep(0.56, 0.66, textureLod(uNoise, vec3(p.xz * 0.033 + 0.6, 0.44), 0.0).b + 0.3 * (warp2 - 0.5)) * (1.0 - smoothstep(0.12, 0.3, slope)) * smoothstep(16.0, 38.0, t);
  float fork = textureLod(uNoise, vec3(p.xz * 0.6, 0.14), 0.0).b;
  float bend = textureLod(uNoise, vec3(p.xz * 0.31 + 0.47, 0.62), 0.0).b - 0.5;
  float ph = dot(p.xz, WIND) * 34.0 + warp * 40.0 + warp2 * 7.0 + fork * 2.5 + bend * 17.0;
  float vis = smoothstep(3.6, 7.0, 0.17 / fp) * (1.0 - slip) * (1.0 - scour);
  vis *= mix(0.0, 1.15, smoothstep(0.4, 0.62, textureLod(uNoise, vec3(p.xz * 0.23 + 0.31, 0.55), 0.0).b));
  float rip = cos(ph) + 0.35 * cos(ph * 2.0 + 1.3) * smoothstep(8.0, 13.0, 0.17 / fp);
  n = normalize(n - vec3(WIND.x, 0.0, WIND.y) * rip * (0.17 + 0.09 * smoothstep(38.0, 12.0, t)) * vis);
  float vis2 = smoothstep(1.4, 3.6, 0.6 / fp) * (1.0 - slip) * (1.0 - scour);
  vis2 *= smoothstep(0.34, 0.66, textureLod(uNoise, vec3(p.xz * 0.19 + 0.77, 0.21), 0.0).b) * 1.3;
  n = normalize(n - vec3(WIND.x, 0.0, WIND.y) * cos(dot(p.xz, WIND) * 10.5 + warp * 24.0 + warp2 * 7.0 + fork * 4.0 + bend * 16.0) * 0.12 * vis2);
  vec2 W2 = rot2(0.9) * WIND;
  n = normalize(n - vec3(W2.x, 0.0, W2.y) * cos(dot(p.xz, W2) * 6.3 + warp2 * 11.0 + fork * 3.0 + bend * 13.0) * 0.06 * vis2 *
                smoothstep(0.5, 0.66, textureLod(uNoise, vec3(p.xz * 0.11 + 0.13, 0.64), 0.0).b));
  float ph1 = dot(p.xz, vec2(0.83, 0.56)) * 2.35 + warp * 5.0 + warp2 * 1.3 + fork * 0.45;
  float patchy = smoothstep(0.52, 0.66, textureLod(uNoise, vec3(p.xz * 0.074 + 0.2, 0.83), 0.0).b);
  float near30 = smoothstep(60.0, 18.0, t) * (1.0 - slip) * patchy * (1.0 - scour);
  float mega = abs(sin(ph1 * 0.5));
  n = normalize(n - vec3(0.83, 0.0, 0.56) * cos(ph1 * 0.5) * clamp(sin(ph1 * 0.5) * 4.0, -1.0, 1.0) * 0.13 * near30);
  float trough = max(smoothstep(0.1, -0.9, rip) * vis, smoothstep(0.45, 0.0, mega) * near30 * 0.6);
  float coarse = smoothstep(0.42, 0.6, textureLod(uNoise, vec3(p.xz * 0.11, 0.37), 0.0).b);
  vec3 sdx, sdy; fxRayFootprint(d, vec3(0.0, 1.0, 0.0), t, sdx, sdy);
  Surface gs = fxGround(MAT_SAND, p, vec3(0.0, 1.0, 0.0), 1.7, sdx, sdy);
  float nearK = smoothstep(75.0, 14.0, t);
  n = normalize(n + vec3(gs.n.x, 0.0, gs.n.z) * 0.9 * nearK);
  float pebble = textureLod(uNoise, vec3(p.xz * 1.9, 0.27), 0.0).g;
  if (scour > 0.01) n = normalize(n + (vec3(textureLod(uNoise, vec3(p.xz * 1.1, 0.7), 0.0).rgb) - 0.5) * vec3(0.5, 0.0, 0.5) * scour);
  for (int k = 0; k < NPROP; k++){
    vec4 P = PROPS[k];
    vec2 rel = (p.xz - P.xz - WIND * P.w * 0.45) / (P.w * vec2(1.15, 0.8));
    float apron = smoothstep(1.25, 0.45, length(rel) + (warp2 - 0.5) * 0.8);
    if (apron <= 0.0) continue;
    n = normalize(mix(n, vec3(rel.x * 0.35, 1.0, rel.y * 0.35), apron * 0.8));
  }
  float ndl = saturate(dot(n, WSUN));
  float sh = 1.0, s = 0.18 + t * 0.002;
  for (int i = 0; i < 16; i++){
    vec3 q = p + WSUN * s;
    float dh = q.y + 0.025 - (duneAt(q.xz).r - GY);
    sh = min(sh, saturate(0.5 + dh * 16.0 / s));
    if (sh < 0.01) break;
    s *= 1.4;
  }
  sh *= p.z < -75.0 ? thingShade(p) : mix(thingShade(p), 1.0, smoothstep(0.12, 0.3, uColl));
  float cloudSh = smoothstep(0.5, 0.6, textureLod(uNoise, vec3((p.xz - WIND * uT * 7.0) * 0.0085, 0.31), 0.0).b) * smoothstep(16.0, 34.0, t);
  sh *= 1.0 - 0.45 * cloudSh;
  float tone = textureLod(uNoise, vec3(p.xz * 0.019, 0.9), 0.0).b;
  float vein = textureLod(uNoise, vec3(dot(p.xz, WIND) * 0.09 + warp2 * 0.35, dot(p.xz, vec2(-WIND.y, WIND.x)) * 0.038, 0.4), 0.0).b;
  vec3 alb = mix(vec3(0.58, 0.25, 0.12), vec3(0.87, 0.55, 0.29), smoothstep(0.32, 0.68, tone));
  alb *= 1.0 + 0.14 * (smoothstep(0.35, 0.65, vein) - 0.5) * smoothstep(9.0, 36.0, t) * smoothstep(110.0, 50.0, t);
  alb *= mix(1.0, clamp(dot(gs.albedo, vec3(0.3333)) * 3.2, 0.6, 1.45), 0.75 * nearK);
  alb *= 1.0 + 0.16 * (textureLod(uNoise, vec3(p.xz * 1.7, 0.2), 0.0).a - 0.5) * smoothstep(60.0, 20.0, t);
  alb = mix(alb, vec3(0.3, 0.13, 0.09) * (0.7 + 0.6 * pebble), scour * mix(0.85, 0.28, smoothstep(28.0, 70.0, t)));
  alb = mix(alb, alb * vec3(0.5, 0.42, 0.42), trough * (0.45 + 0.5 * coarse));
  if (slip > 0.001){
    vec2 across = vec2(-D.b, D.g) / max(slope, 1e-3);
    float a1 = dot(p.xz, across) + (textureLod(uNoise, vec3(p.xz * 0.14, 0.19), 0.0).b - 0.5) * 5.0;
    float tongue = textureLod(uNoise, vec3(a1 * 0.065, p.y * 0.035 + 0.3, 0.37), 0.0).b;
    float body = smoothstep(0.53, 0.57, tongue), lip = smoothstep(0.035, 0.0, abs(tongue - 0.53));
    alb *= 1.0 + slip * (0.13 * body - 0.05 + 0.2 * lip);
  }
  float grit = textureLod(uNoise, vec3(p.xz * 2.9, 0.6), 0.0).a;
  alb *= 1.0 - 0.45 * smoothstep(0.62, 0.8, grit) * coarse * smoothstep(34.0, 12.0, t);
  vec3 sun = vec3(2.4, 1.42, 0.62);
  vec3 amb = vec3(0.12, 0.13, 0.27) * (0.45 + 0.55 * n.y) + vec3(0.16, 0.085, 0.05) * saturate(n.x) * (1.0 - sh * 0.5);
  vec3 col = alb * (sun * pow(ndl, 0.9) * sh + amb);
  col += alb * vec3(0.42, 0.19, 0.08) * slip * (1.0 - D.a) * smoothstep(0.0, 0.5, 1.0 - ndl);
  col += alb * vec3(1.2, 0.55, 0.2) * pow(saturate(dot(d, WSUN) * 0.5 + 0.5), 3.0) * pow(1.0 - saturate(dot(n, -d)), 3.0) * 0.28 * sh;
  col += alb * vec3(1.4, 0.75, 0.35) * D.a * sh * 0.35 * smoothstep(0.0, 0.3, ndl);
  return worldAerial(col, d, t);
}
vec3 spindrift(vec3 col, vec3 o, vec3 d, float th){
  float acc = 0.0;
  for (int i = 0; i < 10; i++){
    float t = 14.0 + (float(i) + 0.5) * (3.2 + 0.95 * float(i));
    if (t > th) break;
    vec3 p = o + d * t;
    vec4 D = duneAt(p.xz - WIND * 1.6);
    float hag = p.y - (D.r - GY);
    if (D.a <= 0.01 || hag > 1.8 || hag < -0.4) continue;
    float clear_ = 1.0;
    for (int k = 3; k < NPROP; k++) clear_ *= smoothstep(1.6, 4.5, length(p.xz - PROPS[k].xz));
    if (clear_ <= 0.0) continue;
    float al = dot(p.xz, WIND), ac = dot(p.xz, vec2(-WIND.y, WIND.x));
    float n = textureLod(uNoise, vec3(al * 0.11 - uT * 0.7, p.y * 0.45 - al * 0.03, ac * 0.13), 0.0).b;
    if (n <= 0.46) continue;
    float fine = textureLod(uNoise, vec3(al * 0.31 - uT * 1.6, p.y * 1.1, ac * 0.29 + 0.37), 0.0).a;
    float gust = 0.55 + 0.9 * smoothstep(0.4, 0.62, textureLod(uNoise, vec3(ac * 0.05 + 0.3, uT * 0.35, 0.7), 0.0).b);
    acc += clear_ * D.a * gust * exp(-max(hag, 0.0) * 1.7) * smoothstep(-0.08, 0.22, hag) * smoothstep(0.46, 0.7, n) * (0.2 + 0.8 * smoothstep(0.3, 0.75, fine)) * 0.55;
  }
  return mix(col, worldAerial(vec3(1.4, 0.68, 0.3), d, 45.0), saturate(acc));
}

float isleSDF(vec3 p, vec4 I, float seed){
  vec3 q = (p - I.xyz) / I.w;
  float tilt = (fract(seed * 7.31) - 0.5) * 0.46;
  q.xy = rot2(tilt + 0.035 * sin(uT * 0.7 + seed * 19.0) + gTumble) * q.xy;
  q.xz = rot2(seed * 9.0 + (uT - 5.0) * (fract(seed * 3.7) > 0.5 ? 0.11 : -0.09)) * q.xz;
  vec3 q0 = q;
  vec4 a = textureLod(uNoise, q * 0.31 + seed, 0.0);
  vec4 b = textureLod(uNoise, q * 0.93 + seed * 1.7, 0.0);
  float y = q.y + (a.b - 0.5) * 0.11;
  vec2 f = q.xz * vec2(1.0, 1.4);
  float ang = atan(f.y, f.x) / TAU;
  float ledge = textureLod(uNoise, vec3((y + q.x * 0.13) * 0.7 + seed, 0.5, 0.5), 0.0).b - 0.5;
  float buttress = textureLod(uNoise, vec3(ang * 2.0, y * 0.4 + seed, 0.21), 0.0).b - 0.5;
  float fissure = textureLod(uNoise, vec3(ang * 3.0 + seed, y * 0.4, 0.73), 0.0).b - 0.5;
  float outline = 0.84 + (a.b - 0.5) * 0.9 + (b.b - 0.5) * 0.34 + ledge * 0.26 + buttress * 0.34 - smoothstep(0.07, 0.0, abs(fissure)) * 0.12;
  float r = length(f);
  float side = r - outline * (1.0 - 0.5 * smoothstep(-0.12, 0.55, -y));
  vec2 k = f - vec2(0.22, -0.05), k2 = f + vec2(0.42, 0.0);
  float teeth = textureLod(uNoise, vec3(q.x * 1.35 + seed, q.z * 1.35, 0.37), 0.0).b - 0.5;
  float depth = 0.1 + 0.18 * saturate(1.0 - r * r / max(outline * outline, 0.01)) + 0.44 * exp(-length(k) * 3.8) + 0.34 * exp(-length(k2) * 6.0)
              + 0.3 * exp(-length(f - vec2(0.66, 0.2)) * 7.5) + 0.2 * exp(-length(f - vec2(-0.06, -0.34)) * 8.0) + (b.r - 0.5) * 0.36
              + teeth * 0.62 * smoothstep(1.0, 0.3, r);
  float top = y - (0.07 + (b.r - 0.5) * 0.07 + teeth * 0.42 - 0.13 * smoothstep(0.0, 0.9, f.x + (a.b - 0.5) * 0.8));
  float rim = max(0.12 - abs(side - top), 0.0);
  float d = max(max(side, top) + rim * rim * 2.0, -y - depth * 0.95);
  float c1 = length((q0 - vec3(0.74, -0.5, 0.2)) * vec3(1.0, 1.45, 1.1)) - 0.14;
  float c3 = length((q0 - vec3(1.3, -0.34 + 0.03 * sin(uT * 1.3 + seed), 0.1)) * vec3(1.1, 1.5, 1.0)) - 0.075;
  d = min(d, min(c1, c3) + (b.b - 0.5) * 0.14);
  if (d < 0.2) d += (textureLod(uNoise, q * 0.95 + seed * 0.7, 0.0).b - 0.5) * 0.14 + (textureLod(uNoise, q * 2.1 + seed * 1.3, 0.0).b - 0.5) * 0.06
                     + (textureLod(uNoise, q * 4.4 + seed * 2.1, 0.0).b - 0.5) * 0.022 * step(q.y, -0.02);
  return d * I.w * 0.42;
}
vec3 isleShade(vec3 p, vec3 d, vec4 I, float seed, float t){
  float e = 0.012 * I.w + t * 0.0006;
  const vec2 k = vec2(1.0, -1.0);
  vec3 n = normalize(k.xyy * isleSDF(p + k.xyy * e, I, seed) + k.yyx * isleSDF(p + k.yyx * e, I, seed) +
                     k.yxy * isleSDF(p + k.yxy * e, I, seed) + k.xxx * isleSDF(p + k.xxx * e, I, seed));
  vec3 q = (p - I.xyz) / I.w;
  float warp = textureLod(uNoise, q * 0.4 + seed, 0.0).b;
  float bed = q.y + (warp - 0.5) * 0.34 + q.x * 0.11 - q.z * 0.07;
  float strata = textureLod(uNoise, vec3(bed * 1.15, 0.3, seed), 0.0).b;
  float fine = textureLod(uNoise, vec3(bed * 2.9, 0.7, seed), 0.0).b;
  float grain = textureLod(uNoise, q * 0.9, 0.0).a;
  vec3 alb = mix(vec3(0.13, 0.048, 0.048), vec3(0.54, 0.23, 0.12), smoothstep(0.4, 0.6, strata));
  alb = mix(alb, vec3(0.74, 0.52, 0.33), smoothstep(0.55, 0.66, fine) * 0.55) * (0.76 + 0.48 * grain);
  alb *= 1.0 - 0.25 * smoothstep(0.04, 0.0, abs(fine - 0.46));
  float top = smoothstep(0.6, 0.92, n.y);
  alb = mix(alb, vec3(0.83, 0.47, 0.21), top * 0.88);
  alb = mix(alb, vec3(0.83, 0.47, 0.21), smoothstep(-0.015, 0.05, q.y + (warp - 0.5) * 0.12) * (1.0 - top) * 0.75);
  vec3 rdx, rdy; fxRayFootprint(d, n, t, rdx, rdy);
  Surface rs = fxTriplanar(MAT_ROCK, p, n, 0.9 + 0.35 * I.w, rdx, rdy);
  alb *= mix(clamp(dot(rs.albedo, vec3(0.3333)) * 4.2, 0.45, 1.6), 1.0, top * 0.7);
  n = normalize(mix(n, rs.n, 0.75 * (1.0 - top * 0.6)));
  float ndl = max(dot(n, WSUN), 0.0);
  float sh = 1.0;
  for (int i = 1; i <= 4; i++){
    float s = float(i * i) * 0.035 * I.w;
    sh = min(sh, saturate(0.45 + isleSDF(p + WSUN * s, I, seed) / (0.22 * s)));
  }
  float ao = saturate(0.45 + 0.55 * isleSDF(p + n * 0.16 * I.w, I, seed) / (0.16 * I.w * 0.55));
  vec3 col = alb * (vec3(4.4, 2.3, 0.98) * ndl * sh + vec3(0.1, 0.08, 0.24) * (0.6 + 0.4 * n.y) * ao +
                    (vec3(0.82, 0.37, 0.15) * max(-n.y, 0.0) + vec3(0.4, 0.19, 0.09) * (1.0 - abs(n.y))) * (0.6 + 0.4 * ao));
  float rim = pow(1.0 - saturate(dot(n, -d)), 3.0) * pow(saturate(dot(d, WSUN)), 2.0);
  col += vec3(2.8, 1.25, 0.5) * rim * 0.7 * sh;
  return worldAerial(col, d, t * 1.4);
}
float propSDF(vec3 p, int k, float base){
  vec3 q = p - vec3(PROPS[k].x, base, PROPS[k].z);
  float S = PROPS[k].w;
  vec4 a = textureLod(uNoise, q * (0.33 / S) + float(k) * 0.29, 0.0);
  float g = textureLod(uNoise, q * (1.25 / S) + float(k) * 0.13, 0.0).b + 0.4 * (textureLod(uNoise, q * (2.9 / S) + 0.37, 0.0).b - 0.5) + 0.05;
  if (k == 4){
    float d = max(length(q.xz) - 0.82, q.y - 0.04);
    vec3 r = q - vec3(0.0, 0.42, 0.0); r.xy = rot2(0.04) * r.xy;
    float dr = step(1.12, r.y) + step(2.47, r.y);
    r.xz += (vec2(hash12(vec2(dr, 3.1)), hash12(vec2(dr, 8.7))) - 0.5) * 0.045;
    float wear = smoothstep(0.38, 0.62, textureLod(uNoise, r * vec3(0.9, 0.55, 0.9) + 0.21, 0.0).b);
    float flute = 0.048 * wear * smoothstep(0.25, 1.0, abs(sin(atan(r.z, r.x) * 7.0 + hash12(vec2(dr, 1.9)) * 0.9))) - 0.035 * (1.0 - wear);
    flute += 0.03 * (1.0 - smoothstep(0.006, 0.032, min(abs(r.y - 1.12), abs(r.y - 2.47))));
    float top = 3.3 + 0.55 * r.x - 0.3 * r.z + (a.b - 0.5) * 1.6 + (g - 0.55) * 0.5;
    float c = max(length(r.xz) - (0.66 - flute - 0.022 * r.y), max(-r.y, (r.y - top) * 0.75));
    c = max(c, 0.44 - length((r - vec3(0.42, 3.15, 0.45)) * vec3(1.0, 0.65, 1.0)));
    d = min(d, c);
    d += (g - 0.55) * 0.07 + (a.a - 0.5) * 0.04;
    return d * 0.65;
  }
  if (k == 5){
    q /= 1.4;
    vec3 r = q - vec3(0.0, 0.18, 0.0); r.xz = rot2(-0.5) * r.xz; r.xy = rot2(0.21) * r.xy;
    float d = sdBox(r, vec3(0.78, 0.36, 0.46)) - 0.03;
    vec3 r2 = q - vec3(1.35, 0.02, 0.55); r2.xz = rot2(0.65) * r2.xz; r2.yz = rot2(0.45) * r2.yz;
    d = min(d, sdBox(r2, vec3(0.45, 0.3, 0.34)) - 0.03);
    vec3 r3 = q - vec3(-1.2, -0.05, -0.3); r3.xz = rot2(1.2) * r3.xz; r3.xy = rot2(-0.3) * r3.xy;
    d = min(d, sdBox(r3, vec3(0.5, 0.26, 0.3)) - 0.03);
    d += (g - 0.55) * 0.09 + (a.a - 0.5) * 0.08;
    return d * 1.05;
  }
  if (k == 1){
    vec3 r = q; r.xy = rot2(0.09) * r.xy;
    float d = sdBox(r - vec3(-2.6, 0.8, 0.0), vec3(0.72, 2.1, 0.7)) - 0.06;
    d = min(d, sdBox(r - vec3(-2.95, 3.1, 0.0), vec3(0.37, 0.4, 0.66)) - 0.06);
    d = max(d, r.y - 3.25 + (r.x + 2.6) * 0.5 - (a.b - 0.5) * 1.1);
    d = min(d, sdBox(r - vec3(1.7, 0.2, 0.2), vec3(0.66, 1.3, 0.65)) - 0.06);
    d = min(d, sdCylinder((q - vec3(3.7, 0.2, 1.2)).yxz, 0.55, 1.1));
    float course = abs(fract(r.y * 1.55) - 0.5);
    float joint = abs(fract(r.x * 0.95 + floor(r.y * 1.55) * 0.5) - 0.5);
    d += smoothstep(0.42, 0.5, max(course, joint)) * 0.07 + (g - 0.55) * 0.3 + (a.a - 0.5) * 0.16;
    return d * 0.6;
  }
  float y = q.y / S;
  float layer = textureLod(uNoise, vec3((y * 1.6 + a.b * 0.3) + float(k) * 0.3, 0.5, 0.5), 0.0).b - 0.5;
  vec2 f = q.xz / S * vec2(1.0, 1.25);
  float rib = textureLod(uNoise, vec3(atan(f.y, f.x) * 0.955, y * 0.35, float(k) * 0.37), 0.0).b - 0.5;
  float outline = 0.47 + (a.b - 0.5) * 0.2 + layer * 0.16 + rib * 0.32 - 0.08 * smoothstep(0.1, 0.8, y) + 0.36 * smoothstep(0.28, 0.0, y);
  float cap = 0.76 + (a.r - 0.5) * 0.24 - 0.26 * step(0.05, f.x + (a.g - 0.5) * 0.2);
  float d = max(length(f) - outline, y - cap);
  vec2 f2 = f - vec2(0.62, 0.15);
  d = min(d, max(length(f2) - (0.19 + layer * 0.1 + 0.14 * smoothstep(0.2, 0.0, y)), y - 0.38 - (a.g - 0.5) * 0.16));
  d += (g - 0.55) * 0.07 + (a.a - 0.5) * 0.025;
  return d * S * 0.55;
}
vec3 propShade(vec3 p, vec3 d, int k, float base, float t){
  float e = 0.02 + t * 0.0007;
  const vec2 h = vec2(1.0, -1.0);
  vec3 n = normalize(h.xyy * propSDF(p + h.xyy * e, k, base) + h.yyx * propSDF(p + h.yyx * e, k, base) +
                     h.yxy * propSDF(p + h.yxy * e, k, base) + h.xxx * propSDF(p + h.xxx * e, k, base));
  vec3 rdx, rdy; fxRayFootprint(d, n, t, rdx, rdy);
  Surface rs = fxTriplanar(MAT_ROCK, p, n, k == 1 ? 1.1 : 1.9, rdx, rdy);
  float warp = textureLod(uNoise, p * 0.08, 0.0).b;
  float strata = textureLod(uNoise, vec3((p.y + warp * 1.2 + p.x * 0.09) * 0.3, 0.3, float(k) * 0.21), 0.0).b;
  float fine = textureLod(uNoise, vec3((p.y + warp * 0.6 + p.x * 0.06) * 0.7, 0.7, 0.4), 0.0).b;
  vec3 alb = mix(vec3(0.13, 0.045, 0.045), vec3(0.55, 0.24, 0.13), smoothstep(0.43, 0.57, strata));
  alb = mix(alb, vec3(0.72, 0.5, 0.31), smoothstep(0.56, 0.63, fine) * 0.6);
  if (k == 1 || k >= 4) alb = vec3(0.5, 0.31, 0.21) * (0.75 + 0.5 * strata);
  float carve = 1.0;
  if (k == 4){
    vec3 rq = p - vec3(PROPS[k].x, base + 0.42, PROPS[k].z);
    float dr = step(1.12, rq.y) + step(2.47, rq.y);
    float joint = 1.0 - smoothstep(0.008, 0.04, min(abs(rq.y - 1.12), abs(rq.y - 2.47)));
    rq.xz += (vec2(hash12(vec2(dr, 3.1)), hash12(vec2(dr, 8.7))) - 0.5) * 0.045;
    float groove = abs(sin(atan(rq.z, rq.x) * 7.0 + hash12(vec2(dr, 1.9)) * 0.9));
    float wear = smoothstep(0.38, 0.62, textureLod(uNoise, rq * vec3(0.9, 0.55, 0.9) + 0.21, 0.0).b);
    alb = vec3(0.6, 0.42, 0.29) * (0.88 + 0.24 * warp) * (1.0 - 0.22 * joint);
    carve = mix(1.0, mix(0.82, 1.0, saturate(smoothstep(0.1, 0.65, groove) + step(rq.y, 0.0))), wear);
  }
  float patchA = textureLod(uNoise, p * 0.9 + float(k) * 0.37, 0.0).b;
  float bed = textureLod(uNoise, vec3((p.y + warp * 0.8 + p.x * 0.05) * 1.1, 0.45, float(k) * 0.3), 0.0).b;
  alb = mix(alb, vec3(0.24, 0.1, 0.07), smoothstep(0.55, 0.66, patchA) * 0.65);
  alb = mix(alb, vec3(0.7, 0.47, 0.3), smoothstep(0.45, 0.34, patchA) * 0.55);
  alb *= k == 4 ? 0.92 + 0.16 * smoothstep(0.42, 0.58, bed) : 0.78 + 0.44 * smoothstep(0.42, 0.58, bed);
  alb *= clamp(dot(rs.albedo, vec3(0.3333)) * 4.2, 0.45, 1.6);
  float flatUp = n.y;
  n = normalize(mix(n, rs.n, 0.7));
  float bank = max(smoothstep(0.72, 0.92, flatUp), smoothstep(0.9, 0.0, p.y - base - textureLod(uNoise, p * 0.23, 0.0).b * 1.4 + 0.5));
  if (k >= 4) bank = max(smoothstep(0.82, 0.97, flatUp) * 0.75, smoothstep(0.22, 0.0, p.y - duneAt(p.xz).r + GY - 0.12 - textureLod(uNoise, p * 0.9, 0.0).b * 0.3));
  alb = mix(alb, vec3(0.8, 0.46, 0.22), bank);
  float ndl = max(dot(n, WSUN), 0.0);
  float sh = 1.0, s = 0.25;
  for (int i = 0; i < 5; i++){ sh = min(sh, saturate(0.4 + propSDF(p + WSUN * s, k, base) * 3.0 / s)); s *= 1.8; }
  float ao = saturate(0.35 + propSDF(p + n * 0.5, k, base) * 1.5);
  vec3 col = alb * carve * (vec3(3.5, 1.85, 0.76) * ndl * sh + vec3(0.13, 0.105, 0.31) * (0.55 + 0.45 * n.y) * ao + vec3(0.6, 0.27, 0.12) * saturate(0.55 - n.y) * ao);
  col += vec3(2.2, 1.0, 0.4) * pow(1.0 - saturate(dot(n, -d)), 3.0) * (0.25 + 0.75 * pow(saturate(dot(d, WSUN)), 2.0)) * 0.6 * sh;
  return worldAerial(col, d, t * 1.7);
}
vec4 props(vec4 col, vec3 o, vec3 d, inout float th){
  for (int k = 0; k < NPROP; k++){
    float sink = gSink * (k == 1 ? 3.4 : k == 3 || k == 5 ? 1.4 : 4.1);
    float base = duneAt(PROPS[k].xz).r - GY - (k >= 4 ? 0.1 : 0.25) - sink;
    float R = k == 1 ? 5.6 : k == 4 ? 4.4 : k == 5 ? 2.4 : PROPS[k].w * 1.05;
    vec2 h = sphereHit(o, d, vec3(PROPS[k].x, base + (k == 1 ? 2.4 : k >= 4 ? 0.4 : PROPS[k].w * 0.3), PROPS[k].z), R);
    if (h.y < 0.0 || h.x > th) continue;
    float t = max(h.x, 0.0);
    for (int i = 0; i < 44; i++){
      float s = propSDF(o + d * t, k, base);
      if (s < 0.004 + t * 0.0004){ if (t < th){ th = t; col = vec4(propShade(o + d * t + vec3(0.0, sink, 0.0), d, k, base + sink, t), 1.0); } break; }
      t += max(s * 0.9, 0.05);
      if (t > min(h.y, th)) break;
    }
  }
  return col;
}
vec3 stormFront(vec3 col, vec3 o, vec3 d, float th){
  if (d.z > -0.1 || d.y > 0.22 || d.y < -0.08) return col;
  for (int k = 1; k >= 0; k--){
    float fk = float(k), t = (-150.0 - 55.0 * fk - o.z) / d.z;
    if (t > th) continue;
    vec3 p = o + d * t;
    float x = p.x + fk * 23.0, y = p.y + GY;
    float drift = uT * (7.5 - 2.5 * fk);
    float n1 = textureLod(uNoise, vec3((x + drift) * 0.008, y * 0.0108 - uT * 0.025, 0.2 + 0.4 * fk), 0.0).r;
    float n2 = textureLod(uNoise, vec3((x + drift * 1.25) * 0.042, y * 0.085 - uT * 0.22, 0.63 + 0.2 * fk), 0.0).b;
    float n3 = textureLod(uNoise, vec3((x + drift * 1.45) * 0.19, y * 0.22 - uT * 0.55, 0.11), 0.0).b;
    float front = 46.0 - (uT - 3.0) * 12.5 - fk * 9.0;
    float arrive = smoothstep(-4.0, 26.0, x - front + (n1 - 0.5) * 46.0 + (n2 - 0.5) * 14.0 - y * 0.5);
    float l1 = abs(textureLod(uNoise, vec3((x + drift) * 0.016, y * 0.016 - uT * 0.031, 0.31 + 0.2 * fk), 0.0).r - 0.5);
    float l2 = abs(textureLod(uNoise, vec3((x + drift * 1.25) * 0.021, y * 0.042 - uT * 0.11, 0.63 + 0.2 * fk), 0.0).b - 0.5);
    float top = 3.0 + (11.0 + 8.0 * fk) * arrive + (n1 - 0.5) * 24.0 * arrive + l1 * 22.0 * arrive + l2 * 12.0 - 2.5;
    float a = smoothstep(4.5, -3.0, y - top) * smoothstep(0.0, 0.6, arrive);
    if (a <= 0.0) continue;
    float up = smoothstep(-9.0, 0.5, y - top);
    float billow = smoothstep(0.34, 0.68, n2 * 0.65 + n3 * 0.4);
    float shade = smoothstep(0.36, 0.66, textureLod(uNoise, vec3((x - 6.0 + drift * 1.25) * 0.042, (y + 5.0) * 0.085 - uT * 0.22, 0.63 + 0.2 * fk), 0.0).b * 0.65 + n3 * 0.4);
    float litSide = saturate(billow - shade * 0.75 + 0.3);
    vec3 dust = mix(vec3(0.27, 0.15, 0.12), vec3(0.62, 0.33, 0.2), litSide);
    dust = mix(dust, vec3(1.2, 0.7, 0.4), up * saturate(billow - shade + 0.45));
    dust = mix(dust, vec3(0.24, 0.12, 0.09), smoothstep(7.0, 0.0, y + (n2 - 0.5) * 8.0) * 0.75);
    dust = mix(dust, worldHorizon(d) * 0.8, 0.14 + 0.3 * fk + 0.15 * smoothstep(3.0, 0.0, y));
    col = mix(col, dust, a * (0.95 - 0.2 * fk) * mix(1.0, 0.22, smoothstep(-6.0, 10.0, p.x)));
  }
  return col;
}
vec3 sandLip(vec3 at, vec4 I, float seed){
  float x = I.x + 1.6 * I.w, y = I.y - 0.04 * I.w, z = I.z + 0.12 * I.w;
  for (int i = 0; i < 24; i++){
    float s = isleSDF(vec3(x, y, z), I, seed);
    if (s < 0.008 * I.w) return vec3(x + 0.04 * I.w, y, z);
    x -= max(s * 1.3, 0.012 * I.w);
    if (x < I.x) break;
  }
  return at;
}
vec4 sandFall(vec4 col, vec3 o, vec3 d, vec4 I, float isleSeed, vec3 top, float w, float seed, float tHit){
  if (abs(d.z) < 1e-4) return col;
  float t = (top.z - o.z) / d.z;
  if (t <= 0.0 || t > tHit + 6.0 * w) return col;
  vec3 p = o + d * t;
  float gy = duneAt(vec2(top.x + 0.2 * (top.y + 5.0), top.z)).r - GY;
  float len = max(I.y + 0.1 * I.w - gy, 1.0);
  float hc = 4.2 * w, foot = p.x - top.x - 0.3 * len;
  vec3 lip = top;
  if (p.x > top.x - 2.5 && p.x < top.x + 0.5 * len + 2.5 && p.y > gy - 1.0 && p.y < I.y + 0.6 * I.w) lip = sandLip(top, I, isleSeed);
  float ts = (lip.z - o.z) / d.z;
  vec3 ps = o + d * ts;
  len = max(lip.y - gy, 1.0);
  float s = (lip.y - ps.y) / len;
  float sway = textureLod(uNoise, vec3(s * 1.3 - uT * 2.0 / 9.0 + seed, 0.3, seed), 0.0).b - 0.5;
  float x = ps.x - lip.x - len * (0.3 * s * s + sway * 0.2 * s);
  float width = w * (1.0 + 1.8 * s + 3.2 * s * s);
  float u = x / width;
  u += (textureLod(uNoise, vec3(u * 0.55 + seed, s * 2.6 - uT * 6.0 / 9.0, 0.19), 0.0).b - 0.5) * (0.5 + 1.6 * s);
  if (abs(u) <= 1.6 && s > -0.02 && s < 1.2 && ts > 0.0){
    float fall = sqrt(max(2.0 * s * len / 9.8, 0.0));
    float n1 = textureLod(uNoise, vec3(u * 0.9 + sway * s * 2.0 + seed, (fall - uT * 1.0) * 5.0 / 9.0, seed * 1.7), 0.0).b;
    float n2 = textureLod(uNoise, vec3(u * 2.7 - seed, (fall - uT) * 17.0 / 9.0, 0.7), 0.0).b;
    float env = smoothstep(1.55, 0.15, abs(u));
    float pour = smoothstep(1.0, 0.1, abs(u) * (1.3 + 0.8 * (1.0 - s))) * (1.0 - 0.7 * smoothstep(0.1, 0.95, s));
    float strands = smoothstep(0.43, 0.7, n1 + (n2 - 0.5) * 0.5) * env;
    float clump = textureLod(uNoise, vec3(u * 1.2 + seed * 3.0, (fall - uT) * 9.0 / 9.0, 0.41), 0.0).b;
    float a = pour * (0.75 + 0.6 * n2) + strands * 0.55 * (1.0 - 0.3 * s) + env * env * (0.22 + 0.55 * smoothstep(0.4, 0.66, clump) * (0.4 + s));
    a *= (1.0 - smoothstep(0.95, 1.18, s + (n2 - 0.5) * 0.16)) * smoothstep(-0.02, 0.02, s) * (1.0 - 0.12 * s);
    a *= 1.0 - smoothstep(0.08, 0.2, uColl);
    float grain = textureLod(uNoise, vec3(x * 2.6 / (1.0 + s), (fall - uT) * 14.0 / 9.0, seed), 0.0).a;
    vec3 sand = mix(vec3(1.18, 0.5, 0.17), vec3(0.86, 0.39, 0.24), saturate(s)) * (0.5 + 0.85 * n2) * (0.9 + 0.2 * grain);
    col = mix(col, vec4(worldAerial(sand, d, ts), 1.0), saturate(a * (0.8 + 0.4 * grain)));
  }
  vec2 pc = vec2((foot - 1.5 * w) / (10.0 * w), (p.y - gy - hc * 0.28) / (2.6 * w));
  float pn = textureLod(uNoise, vec3(pc * vec2(1.1, 0.7) - vec2(uT * 2.0 / 9.0, uT * 3.0 / 9.0), seed), 0.0).b;
  float puff = smoothstep(1.1, 0.15, length(pc) + (pn - 0.5) * 2.2) * smoothstep(-0.3, 0.3, p.y - gy) * (1.0 - smoothstep(0.08, 0.2, uColl));
  if (puff > 0.0){
    vec3 dust = mix(vec3(0.72, 0.31, 0.13), vec3(0.98, 0.48, 0.21), smoothstep(-0.5, 0.6, pc.y - pc.x * 0.6 + (pn - 0.5) * 1.5));
    col = mix(col, vec4(worldAerial(dust, d, t), 1.0), puff * 0.46);
  }
  return col;
}
vec3 stoneTone(vec2 p, float lit, float seed){
  float row = floor(p.y / 0.75);
  float brick = hash12(vec2(floor(p.x / 1.5 + row * 0.5), row + seed));
  float mortar = max(smoothstep(0.4, 0.5, abs(fract(p.y / 0.75) - 0.5)), smoothstep(0.44, 0.5, abs(fract(p.x / 1.5 + row * 0.5) - 0.5)));
  float stain = textureLod(uNoise, vec3(p.x * 0.11 + seed, p.y * 0.035, 0.4), 0.0).b;
  vec3 c = mix(vec3(0.13, 0.085, 0.12), vec3(1.05, 0.56, 0.3), lit);
  return c * (0.78 + 0.44 * brick) * (1.0 - 0.3 * mortar) * (0.55 + 0.9 * stain);
}
vec3 aqueduct(vec3 col, vec3 o, vec3 d, inout float th, float z, float x0, float span_, float H, float seed, float haze){
  float t = (z - o.z) / d.z;
  if (t >= th) return col;
  vec2 p = (o + d * t).xy;
  float u = p.x - x0, v = p.y + GY;
  if (u <= 0.0 || u >= span_ * 8.0 || v < -1.0 || v > H + 3.0) return col;
  float id = floor(u / span_), f = u - (id + 0.5) * span_;
  vec3 h = hashI3(ivec3(int(id), 5, int(seed)));
  float rag = textureLod(uNoise, vec3(u * 0.06 + seed, 0.31, 0.7), 0.0).b - 0.5;
  float chip = textureLod(uNoise, vec3(p * 0.31, seed * 0.17), 0.0).b - 0.5;
  float top = h.x < 0.2 ? H * (0.18 + 0.3 * h.y) + abs(f) * 0.8 : (h.x < 0.45 ? H * 0.68 + rag * 4.0 : H);
  top += rag * 3.0 + (textureLod(uNoise, vec3(u * 0.31, 0.77, seed * 0.17), 0.0).b - 0.5) * 1.6 - step(0.6, h.z) * 2.2 * smoothstep(-1.0, 3.0, f * sign(h.y - 0.5));
  float sd = max(v - top, -u);
  float hw = span_ * (0.33 + 0.05 * h.z), spring = H * (0.3 + 0.06 * h.y);
  float arch = max(abs(f) - hw, v - spring - sqrt(max(hw * hw - f * f, 0.0)));
  float g = u - (floor(u / (span_ / 3.0)) + 0.5) * span_ / 3.0;
  float upper = max(abs(g) - span_ * 0.09, max(H * 0.75 - v, v - H * 0.84 - sqrt(max(sq(span_ * 0.09) - g * g, 0.0))));
  float hole = -min(arch, upper) + chip * 0.9;
  sd = max(sd, hole);
  float cov = smoothstep(0.14, -0.14, sd);
  if (cov <= 0.0) return col;
  float lit = 0.1;
  lit = max(lit, smoothstep(1.25, 0.15, f - hw) * step(hw, f) * step(v, spring + 0.2) * 0.95);
  lit = max(lit, smoothstep(1.1, 0.0, -arch) * step(0.0, f) * step(spring, v) * 0.7);
  lit = max(lit, smoothstep(0.7, 0.1, top - v) * 0.8);
  lit = max(lit, smoothstep(0.34, 0.08, abs(v - H * 0.68)) * 0.55);
  vec3 sc = stoneTone(vec2(u, v), lit, seed);
  sc *= 0.6 + 0.4 * smoothstep(0.0, H * 0.5, v);
  col = mix(col, worldAerial(sc, d, t * haze), cov);
  if (cov > 0.5) th = t;
  return col;
}
vec3 city(vec3 col, vec3 o, vec3 d, inout float th){
  if (d.z > -0.05 || d.x < -0.05 || d.y > 0.2) return col;
  col = aqueduct(col, o, d, th, -168.0, 9.0, 8.4, 13.5, 91.0, 0.75);
  float down = 36.0 * smoothstep(0.5, 0.72, uColl);
  for (int i = 0; i < 6; i++){
    vec3 h = hashI3(ivec3(i, 3, 77));
    float zc = i < 3 ? -150.0 - 7.0 * float(i) : -196.0 - 9.0 * h.y;
    float t = (zc - o.z) / d.z;
    if (t >= th) continue;
    vec2 p = (o + d * t).xy;
    float xc = i < 3 ? 11.0 + float(i) * 9.5 + h.x * 3.0 : 12.0 + float(i - 3) * 15.0 + h.x * 6.0;
    float u = p.x - xc, v = p.y + GY + down;
    if (abs(u) > 6.6 || v < -1.0) continue;
    float H = (i == 1 ? 33.0 : 15.0 + 15.0 * h.z);
    float rise = saturate(v / H);
    float w = (2.1 + 1.3 * h.y) * (1.0 - 0.34 * rise);
    float chip = textureLod(uNoise, vec3(p * 0.29, float(i) * 0.31), 0.0).b - 0.5;
    float flank = textureLod(uNoise, vec3(v * 0.11 + float(i) * 0.53, step(0.0, u) * 0.37 + 0.2, 0.71), 0.0).b - 0.5;
    float wear = textureLod(uNoise, vec3(p.x * 0.63, v * 0.57, float(i) * 0.19), 0.0).b - 0.5;
    float slant = (h.x < 0.5 ? -1.0 : 1.0) * (3.0 + 4.5 * h.z);
    float brk = H + slant * clamp(u / w, -1.0, 1.0) * 0.8
              + (textureLod(uNoise, vec3(u * 0.2, float(i) * 0.37, 0.2), 0.0).b - 0.5) * 6.0
              + (textureLod(uNoise, vec3(u * 0.9, float(i) * 0.71, 0.6), 0.0).b - 0.5) * 2.6
              - 1.3 * smoothstep(0.56, 0.66, textureLod(uNoise, vec3(u * 0.55, float(i) * 0.13, 0.9), 0.0).b);
    float bSide = h.x < 0.5 ? 1.0 : -1.0, bH = H * (0.32 + 0.25 * h.y);
    float butt = max(abs(u - bSide * (w + 0.5 * (1.0 - saturate(v / bH)))) - 0.85 * (1.0 - 0.7 * saturate(v / bH)) - wear * 0.6, v - bH - chip * 2.0);
    float sd = max(abs(u) - w - flank * 1.3 - wear * 0.55 + chip * 0.3, v - brk - wear * 0.8);
    sd = min(sd, i < 3 ? butt : 1e3);
    float talusH = (2.6 + 1.6 * h.y) * pow(max(1.0 - abs(u - (h.x - 0.5) * 1.2) / (w + 3.4), 0.0), 1.5) + chip * 0.9;
    float talus = v - talusH;
    sd = min(sd, talus);
    float cov = smoothstep(0.16, -0.16, sd);
    if (cov <= 0.0) continue;
    vec2 cell = vec2((u + w) / 1.5, v / 3.1);
    vec2 fc = fract(cell) - 0.5;
    vec3 wh = hashI3(ivec3(floor(cell), 40 + i));
    float winD = max(abs(fc.x) - 0.17, max(-fc.y - 0.3, fc.y - 0.12 - sqrt(max(0.0289 - fc.x * fc.x, 0.0))));
    float win = step(0.42, wh.x) * smoothstep(0.05, -0.03, winD + chip * 0.12) * step(abs(u), w - 0.45) * step(v, brk - 2.5);
    float corner = -w * (0.18 + 0.2 * h.y);
    float lit = u < corner ? 0.56 : 0.025;
    lit = mix(lit, 0.2, step(abs(u - corner), 0.3));
    lit = max(lit, smoothstep(0.55, 0.15, u + w + chip * 0.4) * 0.95);
    lit *= 1.0 - 0.35 * step(abs(fract((u - corner) / 1.35) - 0.5), 0.13) * step(corner, u);
    float band = fract(v / H * 3.0 - 0.02) * H / 3.0;
    float run = smoothstep(0.42, 0.56, textureLod(uNoise, vec3(u * 0.35 + float(i) * 0.3, floor(v / H * 3.0) * 0.31, 0.44), 0.0).b) * step(v, H * 0.7);
    lit = max(lit, step(corner, u) * smoothstep(0.5, 0.05, band) * 0.3 * run);
    lit *= 1.0 - 0.45 * smoothstep(1.3, 0.2, H / 3.0 - band) * run;
    lit = max(lit, smoothstep(0.8, 0.1, brk - v) * 0.6);
    vec3 sc = stoneTone(vec2(u < corner ? u * 1.6 : u, v), lit, float(i) * 3.0);
    sc *= 0.6 + 0.4 * smoothstep(0.0, 9.0, v);
    sc = mix(sc, vec3(1.0, 0.45, 0.2) * (0.55 + 0.6 * lit), smoothstep(2.8, 0.2, v + chip * 3.0) * 0.85) * vec3(0.82, 0.78, 0.86);
    if (talus < 0.0){
      float side = smoothstep(-1.0, 1.2, u - (h.x - 0.5) * 1.2);
      vec3 tc = mix(vec3(0.95, 0.44, 0.2), vec3(0.3, 0.12, 0.13), side) * (0.75 + 0.5 * textureLod(uNoise, vec3(p * 1.3, float(i) * 0.2), 0.0).a);
      sc = mix(sc, tc, smoothstep(0.1, -0.25, talus));
      win = 0.0;
    }
    sc = mix(sc, vec3(0.025, 0.008, 0.03), win * (1.0 - step(0.82, wh.y)));
    float through = win * step(0.82, wh.y);
    col = mix(col, worldAerial(sc, d, t * (i < 3 ? 0.72 : 0.95)), cov * (1.0 - through));
    if (cov > 0.5) th = t;
  }
  col = aqueduct(col, o, d, th, -240.0, 4.0, 10.5, 16.0, 23.0, 1.0);
  return col;
}
vec4 isleLayer(vec4 stand, vec3 o, vec3 d, vec4 I, float seed, inout float ts){
  vec2 h = sphereHit(o, d, I.xyz - vec3(0.0, 0.25 * I.w, 0.0), 1.6 * I.w);
  if (h.y < 0.0 || h.x > ts) return stand;
  float t = max(h.x, 0.0);
  float near = 1e3, tNear = 0.0;
  bool hit = false;
  for (int k = 0; k < 64; k++){
    float s = isleSDF(o + d * t, I, seed);
    if (s < 0.0022 * I.w + t * 0.0003){ hit = true; if (t < ts){ ts = t; stand = vec4(isleShade(o + d * t, d, I, seed, t), 1.0); } break; }
    float rel_ = (s - 0.0022 * I.w) / max(t, 1.0);
    if (rel_ < near){ near = rel_; tNear = t; }
    t += max(s * 0.85, 0.008 * I.w);
    if (t > min(h.y, ts)) break;
  }
  if (!hit && near < 0.0017 && tNear < ts) stand = mix(stand, vec4(isleShade(o + d * tNear, d, I, seed, tNear), 1.0), 0.6 * (1.0 - smoothstep(0.0002, 0.0017, near)));
  return stand;
}
vec3 otherWorld(vec3 o, vec3 d){
  float mirage = smoothstep(0.042, 0.004, abs(d.y));
  if (mirage > 0.0){
    float m = textureLod(uNoise, vec3(atan(d.x, -d.z) * 9.0 + uT * 0.35, d.y * 60.0 - uT * 2.6, 0.37), 0.0).b - 0.5;
    d = normalize(d + vec3(0.0, m * 0.0062 * mirage, 0.0));
  }
  float th = 1e5;
  vec3 col;
  float tg = d.y < 0.12 ? duneTrace(o, d) : -1.0;
  if (tg > 0.0){ th = tg; col = sandShade(o + d * tg, d, tg); }
  else col = worldSky(d, true);
  col = city(col, o, d, th);
  col = stormFront(col, o, d, th);
  float ts = th;
  gSink = smoothstep(0.1, 0.34, uColl);
  vec4 stand = props(vec4(0.0), o, d, ts);
  for (int i = 1; i < NISLE; i++){
    vec4 I = ISLE[i];
    I.xyz += isleOff(i);
    stand = isleLayer(stand, o, d, I, float(i) * 0.37 + 0.11, ts);
  }
  vec4 I0 = ISLE[0] + vec4(isleOff(0), 0.0);
  float pull = smoothstep(0.07, 0.46, uColl);
  vec3 at0 = I0.xyz;
  if (pull > 0.0){
    vec3 rel = I0.xyz - gThroat;
    rel.xy = rot2(-0.9 * pull) * rel.xy;
    I0 = vec4(gThroat + rel * (1.0 - 0.6 * pull), I0.w * max(pow(1.0 - pull, 1.3), 0.02));
    gTumble = 1.1 * pull;
  }
  if (pull < 0.95) stand = isleLayer(stand, o, d, I0, 0.11, ts);
  stand = sandFall(stand, o, d, I0, 0.11, vec3(-3.0, 2.05, -25.9) + isleOff(0) + (I0.xyz - at0), 0.27, 0.21, ts);
  gTumble = 0.0;
  col = stand.rgb + (1.0 - stand.a) * col;
  col = spindrift(col, o, d, ts);
  return col;
}
vec3 portalDir(vec3 d, float side){
  float yaw = atan(uCamPos.x, abs(uCamPos.z));
  float pitch = atan(uCamPos.y - CY, length(uCamPos.xz)) * side;
  float h = max(length(d.xz), 1e-4);
  float near = clamp(yaw, -0.35, 0.35), flatP = clamp(pitch, -0.08, 0.08);
  float az = clamp(atan(d.x, abs(d.z)) + 0.7 * near + 0.95 * (yaw - near), -1.36, 1.36);
  float el = clamp(atan(d.y, h) + 0.6 * flatP + 0.92 * (pitch - flatP), -1.2, 1.2);
  return normalize(vec3(tan(az) * 1.6, tan(el) / cos(az) * 1.6 + 0.085, -1.0));
}
`;

  const NIGHT = `
const vec3 VMOON = vec3(-0.1242, 0.3090, -0.9429);
#define AQ_O vec3(2.0, 0.2, -80.0)
#define AQ_T vec3(0.8192, 0.0, -0.5736)
#define AQ_N vec3(0.5736, 0.0, 0.8192)
#define AQ_D 3.4
float aqArch(vec2 f, float hw, float spring){ return step(abs(f.x), hw) * step(f.y, spring + sqrt(max(hw * hw - f.x * f.x, 0.0))) * step(0.0, f.y); }
float aqBlocked(float u){ float k = floor((u + 3.0) / 11.0); return step(-1.5, k) * step(k, 3.5); }
float aqSpanTop(float i){
  if (i == -2.0) return 23.6;
  if (i == -1.0) return 11.6;
  vec3 h = hashI3(ivec3(int(i) + 40, 19, 4));
  return h.x < 0.14 ? 7.5 + 6.0 * h.y : h.x < 0.4 ? 21.6 : h.x < 0.55 ? 14.0 + 5.0 * h.y : 23.6;
}
float aqTop(float u){
  float s = (u + 3.0) / 11.0 - 0.5, i = floor(s);
  float top = mix(aqSpanTop(i), aqSpanTop(i + 1.0), smoothstep(0.3, 0.72, s - i + (vnoise2(vec2(u * 0.37, 1.3)) - 0.5) * 0.35));
  top += (vnoise2(vec2(u * 0.21, 3.1)) - 0.5) * 3.6 + (vnoise2(vec2(u * 0.73, 7.7)) - 0.5) * 1.5;
  top = mix(top, min(top, 19.6 + 1.4 * vnoise2(vec2(u * 0.4, 5.1))), smoothstep(-30.0, -26.0, u) * smoothstep(-3.0, -8.0, u));
  top = mix(top, clamp(top, 21.35, 22.0), smoothstep(-27.0, -24.8, u) * smoothstep(-13.6, -15.2, u));
  top = mix(top, min(top, 10.6 + 2.6 * vnoise2(vec2(u * 0.9, 2.2))), 1.0 - smoothstep(-39.5, -37.0, u));
  if (u > -16.0 && u < 9.0) top = max(top, 12.45 + 0.7 * vnoise2(vec2(u * 0.55, 4.4)));
  top = mix(top, clamp(top, 21.4, 21.95), smoothstep(4.0, 7.0, u));
  return top - 12.0 * smoothstep(32.0, 52.0, u) - 9.0 * smoothstep(-42.0, -58.0, u);
}
float aqSolid(vec2 q){
  float u = q.x, v = q.y;
  if (u < -58.0 || u > 52.0) return 0.0;
  float tp = aqTop(u);
  if ((v > 21.75 && tp < 22.6) || (v > 12.95 && v < 20.9 && tp < 15.0)) return 0.0;
  float over = v + (vnoise2(vec2(u * 1.25, v * 0.35)) - 0.5) * 0.45 + (vnoise2(vec2(u * 3.9, v * 0.6)) - 0.5) * 0.22 - tp;
  if (over > 0.0) return 0.0;
  if (tp > 21.2 && over > -0.62 && hash12(floor(vec2(u / 1.15 + 0.5 * mod(floor(v / 0.66), 2.0), v / 0.66))) < 0.12) return 0.0;
  if ((v > 12.1 && v < 12.9) || (v > 21.0 && v < 21.7)) return 1.0;
  float f = mod(u + 3.0, 11.0) - 5.5;
  float holeTop = 15.7 + sqrt(max(18.49 - f * f, 0.0));
  if (tp < 21.2 && abs(f) < 4.3 && v > holeTop - 0.3 && tp - holeTop < 1.25 + (vnoise2(vec2(u * 1.7, 9.3)) - 0.5) * 0.7) return 0.0;
  float hole = aqArch(vec2(f, v), 4.1, 5.9) * (1.0 - aqBlocked(u)) + aqArch(vec2(f, v - 12.9), 4.3, 2.8);
  return 1.0 - min(hole, 1.0);
}
vec3 aqRing(vec2 q){
  float f = mod(q.x + 3.0, 11.0) - 5.5;
  vec3 c = q.y < 12.0 ? vec3(f, q.y - 5.9, 4.1) : q.y < 20.6 ? vec3(f, q.y - 15.7, 4.3) : vec3(f, -30.0, 1.25);
  return vec3(length(c.xy) - c.z, c.y > 0.0 ? atan(c.x, c.y) * c.z : 1e3, c.z);
}
vec4 aqueductFar(vec3 ro, vec3 rd, out float hitT){
  hitT = -1.0;
  float den = dot(rd, AQ_N);
  if (den > -0.05) return vec4(0.0);
  float t0 = dot(AQ_O - ro, AQ_N) / den, t1 = dot(AQ_O - AQ_N * AQ_D - ro, AQ_N) / den;
  vec3 p0 = ro + rd * t0, p1 = ro + rd * t1;
  vec2 q0 = vec2(dot(p0 - AQ_O, AQ_T), p0.y - AQ_O.y), q1 = vec2(dot(p1 - AQ_O, AQ_T), p1.y - AQ_O.y);
  if (q0.y > 31.0 || q0.y < -3.0 || q0.x < -62.0 || q0.x > 56.0 || (q0.y > aqTop(q0.x) + 2.5 && q1.y > aqTop(q1.x) + 2.5)) return vec4(0.0);
  float px = t0 * 2.0 * 0.404 / uViewport.y;
  float c0 = 0.0, c1 = 0.0;
  float under = 1.0 - smoothstep(-1.6, -0.9, q0.y - aqTop(q0.x));
  for (int k = 0; k < 4; k++){
    vec2 o = (vec2(k & 1, k >> 1) - 0.5) * px * 0.75;
    float a = aqSolid(q0 + o);
    c0 += a * 0.25;
    if (a < 0.5) c1 += aqSolid(q1 + o) * 0.25 * under;
  }
  float cov = c0 + c1;
  if (cov <= 0.0) return vec4(0.0);
  vec2 q = c0 > c1 ? q0 : q1;
  vec3 n = AQ_N;
  float pil = 0.0, inset = 0.0, along = q.x;
  if (c1 > c0){
    vec2 d = normalize(q0 - q1 + 1e-5);
    n = normalize(AQ_T * d.x + vec3(0.0, d.y, 0.0));
    float lo = 0.0, hi = 1.0;
    for (int k = 0; k < 5; k++){ float m = 0.5 * (lo + hi); if (aqSolid(mix(q0, q1, m)) > 0.5) hi = m; else lo = m; }
    inset = hi; q = mix(q0, q1, hi); along = 3.7 + AQ_D * hi;
  } else {
    float pf = mod(q.x + 3.0, 11.0) - 5.5, side = pf < 0.0 ? 5.5 + pf : pf - 5.5;
    float on = step(abs(side), 0.95) * step(q.y, aqTop(q.x) - 1.2);
    if (on > 0.0) n = normalize(AQ_N + AQ_T * (side < -0.45 ? -1.4 : side > 0.45 ? 1.4 : 0.0));
    pil = on * step(0.95, 0.95 + 0.3 - abs(side - 1.15)) + step(0.95, abs(side)) * step(abs(side - 1.25), 0.3) * step(q.y, aqTop(q.x) - 1.2);
  }
  float row = floor(q.y / 0.66), bx = floor(along / 1.4 + 0.5 * mod(row, 2.0));
  float tone = hash12(vec2(bx, row));
  float joint = max(smoothstep(0.42, 0.5, abs(fract(q.y / 0.66) - 0.5)), smoothstep(0.45, 0.5, abs(fract(along / 1.4 + 0.5 * mod(row, 2.0)) - 0.5)));
  float stain = textureLod(uNoise, vec3(along * 0.07, q.y * 0.019, 0.37), 0.0).b;
  float streak = textureLod(uNoise, vec3(along * 0.55, q.y * 0.03, 0.81), 0.0).b;
  vec3 ring = aqRing(q);
  if (ring.x < 0.9 && ring.y < 100.0){
    tone = hash12(vec2(floor(ring.y / 0.7), floor(q.x / 3.6) + 31.0)) * 0.6 + 0.4;
    joint = max(smoothstep(0.4, 0.5, abs(fract(ring.y / 0.7) - 0.5)), smoothstep(0.16, 0.0, abs(ring.x - 0.82)));
  }
  float grime = textureLod(uNoise, vec3(q.x * 0.21, q.y * 0.16, 0.13), 0.0).r;
  vec3 alb = vec3(0.18, 0.165, 0.145) * (0.86 + 0.28 * tone) * (1.0 - 0.18 * joint) * (0.35 + 1.0 * stain + 0.45 * grime) * (1.0 - 0.5 * smoothstep(0.54, 0.72, streak));
  if (aqBlocked(q.x) > 0.5 && q.y < 10.0){
    vec2 bf = vec2(mod(q.x + 3.0, 11.0) - 5.5, q.y);
    float inside = aqArch(bf, 4.1, 5.9);
    alb *= 1.0 - inside * (0.12 + 0.3 * (1.0 - aqArch(bf + vec2(-0.7, 0.55), 4.1, 5.9)));
  }
  alb *= 1.0 - 0.6 * step(0.94, hash12(vec2(bx * 3.0, row + 7.0))) * step(abs(fract(q.x / 1.4 + 0.5 * mod(row, 2.0)) - 0.5), 0.12) * step(abs(fract(q.y / 0.66) - 0.5), 0.2);
  float crn = max(1.0 - step(0.4, abs(q.y - 12.6)), 1.0 - step(0.35, abs(q.y - 21.4)));
  float shade = max(1.0 - step(0.35, abs(q.y - 11.8)), 1.0 - step(0.3, abs(q.y - 20.7)));
  alb *= (1.0 + 0.35 * crn) * (1.0 - 0.45 * shade);
  float hang = textureLod(uNoise, vec3(q.x * 0.33, q.y * 0.09, 0.55), 0.0).b;
  float ledge = smoothstep(1.8, 0.0, 12.95 - q.y) * step(q.y, 12.95) + smoothstep(1.4, 0.0, 21.75 - q.y) * step(q.y, 21.75) + 0.55 * smoothstep(1.1, 0.0, aqTop(q.x) - q.y);
  alb = mix(alb, vec3(0.035, 0.062, 0.03), saturate(ledge * smoothstep(0.5, 0.66, hang + (textureLod(uNoise, vec3(q * 0.9, 0.2), 0.0).b - 0.5) * 0.35) * 1.5));
  vec3 L = normalize(vec3(-0.72, 0.55, -0.1));
  alb *= 1.0 - 0.45 * saturate(pil);
  vec3 col = alb * (uWAmbSky * (0.36 + 0.22 * smoothstep(0.0, 26.0, q.y)) * (c1 > c0 ? 0.42 : 1.0) + uWAmbGround * 0.3 + uWSunColor * max(dot(n, L), 0.0) * (c1 > c0 ? mix(0.05, 0.85, smoothstep(0.25, 1.0, inset)) : 0.19));
  float edge = 1.0 - aqSolid(q + vec2(-0.14, 0.26) * max(1.0, px / 0.09));
  col += vec3(0.042, 0.066, 0.125) * edge * (c0 > c1 ? 0.62 : 0.0) * smoothstep(0.25, 0.75, vnoise2(q * 1.7) + 0.05);
  hitT = mix(t0, t1, inset);
  vec3 p = ro + rd * hitT;
  float wisp = smoothstep(17.0, 3.0, p.y) * smoothstep(0.4, 0.66, textureLod(uNoise, vec3(q.x * 0.016 + uT * 0.0012, q.y * 0.075, 0.71), 0.0).b
             + (textureLod(uNoise, vec3(q.x * 0.07, q.y * 0.24, 0.23), 0.0).b - 0.5) * 0.3);
  return vec4(mix(fxAtmos(col, ro, p), fxSkyBase(rd) * 1.08 + vec3(0.014, 0.03, 0.066), 0.2 * smoothstep(17.0, 3.0, p.y) + wisp * 0.5), saturate(cov));
}
vec3 nightSky(vec3 rd){
  vec3 col = fxSky(rd);
  float m = dot(rd, VMOON);
  vec4 cl = fxClouds(rd);
  float cloud = cl.a;
  if (rd.y > 0.08 && cloud > 0.002){
    float w = textureLod(uNoise, rd * vec3(4.0, 17.0, 4.0) + 0.3, 0.0).b;
    float torn = (0.84 + 0.14 * smoothstep(0.62, 0.4, w)) * smoothstep(0.08, 0.2, rd.y);
    vec3 clear_ = max((col - cl.rgb * cloud) / max(1.0 - cloud, 0.12), vec3(0.0));
    if (cloud > 0.45) clear_ = mix(clear_, fxSkyBase(rd) + fxNebula(rd) * uWSkyD.x * smoothstep(-0.01, 0.2, rd.y), smoothstep(0.45, 0.8, cloud));
    float v = 1.0 - torn;
    col = clear_ * (1.0 - cloud * v) + cl.rgb * cloud * v;
    cloud *= v;
  }
  if (rd.y > 0.1){
    vec2 cu = rot2(0.3) * rd.xz / (rd.y + 0.1);
    vec2 bend = textureLod(uNoise, vec3(cu * 0.11 + 0.71, 0.53), 0.0).rg - 0.5;
    cu += vec2(bend.x * 1.6, bend.y * 0.9);
    float a = textureLod(uNoise, vec3(cu * vec2(0.07, 0.24), 0.37), 0.0).b;
    float b = textureLod(uNoise, vec3(cu * vec2(0.17, 1.1) + 0.5, 0.61), 0.0).b;
    float c = textureLod(uNoise, vec3(cu * vec2(0.55, 3.9) + 0.13, 0.2), 0.0).b;
    float patches = smoothstep(0.52, 0.72, textureLod(uNoise, vec3(cu * 0.09 + 0.33, 0.83), 0.0).b);
    float cir = smoothstep(0.5, 0.84, a * 0.45 + b * 0.35 + c * 0.35 - 0.075) * patches * smoothstep(0.1, 0.24, rd.y);
    col += (vec3(0.012, 0.018, 0.036) + vec3(0.05, 0.068, 0.11) * pow(max(m, 0.0), 6.0)) * cir;
  }
  if (rd.y > 0.05 && m < 0.995){
    vec2 st = vec2(atan(rd.x, -rd.z), asin(clamp(rd.y, -1.0, 1.0))) / 0.0105;
    vec2 cell = floor(st), rnd = vec2(hash12(cell + 0.5), hash12(cell + 17.3));
    float mag = hash12(cell + 41.7);
    if (mag > 0.82){
      vec2 dp = st - cell - (0.2 + 0.6 * rnd);
      float b = 0.006 + 0.1 * pow((mag - 0.82) / 0.18, 6.0);
      col += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.7), step(0.9, rnd.x)) * b * exp(-dot(dp, dp) / 0.008) *
             smoothstep(0.05, 0.18, rd.y) * (1.0 - smoothstep(0.93, 0.995, m)) * (1.0 - 0.7 * saturate(cloud * 8.0));
    }
  }
  if (m > 0.97) col += vec3(0.07, 0.095, 0.15) * 4.0 * cloud * (1.0 - cloud) * exp(-(1.0 - m) / 0.006);
  col += vec3(0.01, 0.017, 0.038) * pow(max(m, 0.0), 80.0) + vec3(0.04, 0.056, 0.095) * pow(max(m, 0.0), 1400.0);
  const float MR = 0.0132;
  if (m > 0.999){
    vec3 mr = normalize(cross(VMOON, vec3(0.0, 1.0, 0.0))), mu = cross(mr, VMOON);
    vec2 mp = vec2(dot(rd, mr), dot(rd, mu)) / MR;
    float rr = dot(mp, mp);
    if (rr < 1.16){
      float nz = sqrt(max(1.0 - rr, 0.0));
      vec3 n = vec3(mp, nz);
      vec3 sun = normalize(vec3(-0.19, 0.1, 0.977));
      float mu0 = dot(n, sun);
      float lit = (0.55 + 0.45 * smoothstep(-0.12, 0.25, mu0)) * (0.9 + 0.1 * max(mu0, 0.0));
      float warp = textureLod(uNoise, n * 1.7 + 0.21, 0.0).b - 0.5;
      float seas = smoothstep(0.46, 0.58, textureLod(uNoise, n * 0.38 + vec3(0.37, 0.11, 0.6) + warp * 0.16, 0.0).b);
      float c1 = textureLod(uNoise, n * 1.9 + 0.11, 0.0).b, c2 = textureLod(uNoise, n * 4.6 + 0.53, 0.0).b;
      float craters = (c1 - 0.5) * 0.3 + (c2 - 0.5) * 0.16;
      vec2 rel = mp - vec2(0.12, -0.66);
      float ray = smoothstep(0.55, 0.78, textureLod(uNoise, vec3(atan(rel.y, rel.x) * 1.4, 0.3, 0.7), 0.0).b) * exp(-length(rel) * 1.7) * smoothstep(0.05, 0.12, length(rel));
      float albedo = mix(1.0, 0.5, seas) * (0.93 + craters) + ray * 0.3 + 0.45 * exp(-dot(rel, rel) / 0.003);
      albedo = mix(albedo, 0.9, smoothstep(0.55, 0.9, rr));
      vec3 moon = col + vec3(0.46, 0.5, 0.57) * albedo * lit * (0.88 + 0.12 * nz);
      col = mix(col, moon, smoothstep(1.13, 0.87, rr));
    }
  }
  float toMoon = max(dot(normalize(rd.xz), normalize(VMOON.xz)), 0.0);
  col += vec3(0.01, 0.022, 0.05) * exp(-max(rd.y, 0.0) / 0.11) * (0.4 + 0.6 * toMoon * toMoon * toMoon);
  return col;
}
vec3 farSky(vec3 ro, vec3 rd, inout float dist){
  vec3 sky = nightSky(rd);
  float ta; vec4 aq = aqueductFar(ro, rd, ta);
  if (aq.a > 0.0){
    float haze = exp(-max(rd.y, 0.0) / 0.11);
    vec3 air = fxSkyBase(rd) + vec3(0.01, 0.022, 0.05) * exp(-max(rd.y, 0.0) / 0.11);
    sky = mix(sky, mix(aq.rgb + vec3(0.004, 0.01, 0.024) * haze, air, 0.32 + 0.34 * haze), aq.a);
    if (aq.a > 0.5) dist = ta;
  }
  return sky;
}
`;

  const ENV = `
#include <worldlight>
#include <noisetex>
#include <sdf>
${GATE}
${TEAR}
${WORLD}
${NIGHT}
uniform float uNoiseFrame;
vec3 portalView(vec3 rd, vec2 q, float rN){
  float sw = smoothstep(0.86, 1.02, rN);
  vec3 nz = textureLod(uNoise, vec3(q * 0.55, uT * 0.22), 0.0).rgb - 0.5;
  vec2 radq = q / max(length(q), 1e-3), tanq = vec2(-radq.y, radq.x);
  float ac = atan(q.y, q.x) - uSpin * 0.7 + 2.4 * (rN - 1.0);
  vec2 cac = vec2(cos(ac), sin(ac));
  float c1 = textureLod(uNoise, vec3(cac * 1.1, rN * 1.6 - uT * 0.25), 0.0).b - 0.5;
  float c2 = textureLod(uNoise, vec3(cac * 2.6 + 0.4, rN * 3.1 + uT * 0.2), 0.0).b - 0.5;
  vec2 bend = 0.45 * (radq * sw * sw * sw * (-0.022 + 0.038 * c1) + tanq * sw * sw * (0.036 * c2 + 0.012 * c1));
  vec3 d = rd;
  float kc = smoothstep(0.08, 0.62, uColl);
  float edgeR = mix(rN, length(q) / max(uRingR * (1.0 - 0.2 * kc), 0.05), 0.55), edgeW = smoothstep(0.55, 0.95, edgeR);
  vec2 T = vec2(0.42, -0.31) * uRingR * (1.0 - smoothstep(0.7, 0.9, uColl)), rel = (q - T) / max(uRingR, 0.05);
  float rt = length(rel);
  if (uColl > 0.0){
    vec3 dT = portalDir(normalize(vec3(T.x, T.y + CY, 0.0) - uCamPos), 1.0);
    gThroat = vec3(T, 0.0) + dT * (-27.0 / min(dT.z, -0.2));
  }
  if (kc > 0.0){
    vec2 qs = T + rot2(1.45 * kc * kc / (rt + 0.35) * edgeW) * (q - T) * (1.0 + 1.3 * kc * kc / (rt + 0.3) * (0.3 + 0.7 * edgeW));
    d = normalize(vec3(qs.x, qs.y + CY, 0.0) - uCamPos);
  }
  vec3 dn = vec3(nz.xy * 0.001 + bend, 0.0);
  float lowK = uColl > 0.0 ? 1.0 - smoothstep(-0.5, -0.08, q.y / max(uRingR, 0.05)) : 0.0;
  if (lowK > 0.0) dn.xy += (textureLod(uNoise, vec3(q * 2.4, uT * 1.9), 0.0).rg - 0.5) * 0.022 * smoothstep(0.08, 0.3, uColl) * lowK;
  int taps = kc > 0.2 ? 6 : 1;
  float jit = fract(ign(gl_FragCoord.xy) + uNoiseFrame * 0.618034);
  float spread = max(kc - 0.2, 0.0) * 0.6 * smoothstep(0.42, 0.7, edgeR);
  vec3 col = vec3(0.0);
  for (int k = 0; k < taps; k++){
    vec3 dk = d;
    if (taps == 6){
      float ua = (float(k) + jit) / 6.0 - 0.5, ur = fract(float(k) * 0.618034 + jit * 1.7) - 0.5;
      float tw = 1.45 * kc * kc / (rt + 0.35) * (1.0 + ua * spread) * edgeW;
      vec2 qs = T + rot2(tw) * (q - T) * (1.0 + 1.3 * kc * kc / (rt + 0.3) * (0.3 + 0.7 * edgeW)) * (1.0 + ur * spread * 0.8);
      dk = normalize(vec3(qs.x, qs.y + CY, 0.0) - uCamPos);
    }
    col += otherWorld(vec3(q, 0.0), portalDir(dk + dn, 1.0));
  }
  col /= float(taps);
  if (uColl > 0.0){
    vec2 w = T + rot2(2.2 * uColl / (rt + 0.45) + 1.6 * uColl) * (q - T);
    vec2 dw = textureLod(uNoise, vec3(w * 0.9, uT * 0.6), 0.0).rg - 0.5;
    float n1 = textureLod(uNoise, vec3(w.x * 0.9 + dw.x * 0.5, w.y * 1.9 + dw.y * 0.4, uT * 1.1), 0.0).b;
    float n2 = textureLod(uNoise, vec3(w.x * 1.6 + dw.x * 0.8, w.y * 7.5 + dw.y * 0.8, uT * 2.1), 0.0).b;
    float thick = smoothstep(0.28, 0.74, n1 + (n2 - 0.5) * 0.3);
    float veil = lowK * smoothstep(0.1, 0.3, uColl) * (0.58 + 0.28 * thick);
    col = mix(col, mix(vec3(0.74, 0.32, 0.13), vec3(1.05, 0.55, 0.26), thick), veil);
  }
  float a = atan(q.y, q.x);
  float phi = a - uSpin * 0.45 + 2.2 * log(max(rN, 0.05));
  float f = textureLod(uNoise, vec3(cos(phi) * 0.55, sin(phi) * 0.55, rN * 0.9 + uT * 0.35), 0.0).b;
  col *= 1.12;
  col = 0.5 * col / (1.0 + 0.16 * max(col.r, max(col.g, col.b))) + 0.5 * col / (1.0 + 0.16 * col);
  col = max(mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 0.92), 0.0);
  float e = rN + (f - 0.5) * 0.13 + c2 * 0.1;
  col *= 1.0 - 0.6 * smoothstep(0.91, 1.02, e);
  col += mix(vec3(0.004, 0.1, 0.4), vec3(0.01, 0.46, 0.95), smoothstep(0.9, 1.04, e)) * pow(smoothstep(0.88, 1.04, e), 2.4) * min(uRingI, 1.5) * (0.05 + 0.4 * smoothstep(0.42, 0.7, f)) * (1.0 - kc);
  if (uColl > 0.0){
    vec3 wq = textureLod(uNoise, vec3(q * 0.8, uT * 0.5), 0.0).rgb - 0.5;
    float ph = atan(rel.y, rel.x) - 1.7 * log(rt + 0.2) + 1.6 * uColl;
    float fold = textureLod(uNoise, vec3(cos(ph) * 0.45, sin(ph) * 0.45, rt * 0.45 + uT * 0.7), 0.0).b;
    float phl = atan(rel.y, rel.x) - 0.7 * log(rt + 0.2) + 1.6 * uColl;
    float lane = textureLod(uNoise, vec3(cos(phl) * 0.9, sin(phl) * 0.9, rt * 0.22 + uT * 0.9 + 0.4), 0.0).b;
    col *= 1.0 - 0.3 * smoothstep(0.15, 0.65, uColl);
    float funnel = saturate(kc * 1.1) * smoothstep(0.5, 1.0, mix(rN, rt * 0.75, 0.25) + (fold - 0.5) * 0.42 + wq.x * 0.24);
    col = mix(col, vec3(0.004, 0.006, 0.02) + vec3(0.01, 0.034, 0.1) * smoothstep(0.4, 0.68, lane), funnel * 0.9);
    float spin = atan(rel.y, rel.x) + 2.0 * log(rt + 0.14) - 3.4 * uColl - 1.3 * uT;
    float turns = spin * 3.0 + 4.5 * (fold - 0.5) + 3.5 * wq.y + 1.3 * sin(spin * 2.0 + rt * 4.0);
    float crest = 0.5 + 0.5 * cos(turns);
    float armId = mod(floor(turns / TAU + 0.5), 3.0);
    float along = smoothstep(0.36, 0.66, textureLod(uNoise, vec3(armId * 0.29 + 0.13, rt * 1.1 + uT * 0.9, 0.62), 0.0).b);
    float wound = smoothstep(0.03, 0.22, rt) * kc * (1.0 - smoothstep(0.78, 1.0, uColl));
    col += (vec3(0.02, 0.07, 0.24) * pow(crest, 3.0) * (0.15 + 1.1 * along) +
            vec3(0.2, 0.46, 1.0) * pow(crest, 14.0) * along * (0.3 + 0.9 * smoothstep(0.35, 0.65, lane))) * wound * 0.45 * (0.35 + 0.65 * edgeW);
    float last = smoothstep(0.72, 0.92, uColl);
    vec2 kq = rot2(0.62) * (rel - vec2(0.24, -0.2) * (1.0 - 0.45 * last));
    kq += (textureLod(uNoise, vec3(q * 1.0, uT * 1.7), 0.0).rg - 0.5) * 0.14;
    col += vec3(0.06, 0.24, 0.85) * exp(-rt * 6.0) * kc * 0.4 +
           vec3(0.55, 0.8, 1.0) * exp(-length(kq * vec2(0.55, 2.4)) * 9.0) * smoothstep(0.5, 0.95, uColl) * mix(2.0, 3.2, last);
    float pv = atan(rel.y, rel.x) + 1.9 * log(rt + 0.15) - 4.0 * uColl - 1.1 * uT + 1.4 * (fold - 0.5);
    float vn = textureLod(uNoise, vec3(cos(pv) * 0.34 + wq.y * 0.12, sin(pv) * 0.34, rt * 0.85 - uT * 0.9 + wq.x * 0.3), 0.0).b;
    float veins = pow(saturate(1.0 - abs(vn - 0.5) * 6.0), 2.0);
    col += vec3(0.05, 0.3, 1.0) * smoothstep(0.68, 0.94, uColl) * (0.1 + 1.5 * veins);
    float ck = pow(saturate(1.0 - abs(textureLod(uNoise, vec3(q * 4.2 + wq.xy * 0.9, uT * 4.3), 0.0).b - 0.5) * 6.0), 2.0);
    col = mix(col, vec3(0.008, 0.05, 0.3) + vec3(0.8, 1.7, 3.0) * (0.55 * veins + 1.1 * ck), smoothstep(0.86, 0.97, uColl) * 0.88);
  }
  return col;
}

vec3 fxEnvironment(vec3 ro, vec3 rd, out float dist){
  if (uRingR > 0.02 && uOpen > 0.0 && abs(rd.z) > 1e-4){
    float tp = -ro.z / rd.z;
    float tf = rd.y < -1e-4 ? -ro.y / rd.y : 1e9;
    if (tp > 0.0 && tp < tf){
      vec2 q = ro.xy + rd.xy * tp - vec2(0.0, CY);
      float a = atan(q.y, q.x);
      float rN = length(q) / ringRadiusAt(a);
      if (rN < 1.0 && thinsAt(q)){ dist = tp; return portalView(rd, q, rN); }
    }
  }
  dist = -1.0;
  return farSky(ro, rd, dist);
}
`;

  const HEIGHT = `float fxHeight(vec2 p){
  float out_ = smoothstep(8.6, 14.0, max(abs(p.x), abs(p.y + 2.0)) + 1.2 * tfbm(p * 0.17, 3));
  float ring = tstage(p, 30.0, 130.0);
  float far_ = smoothstep(14.5, 19.0, -p.y) * (1.0 - smoothstep(50.0, 72.0, -p.y)) * (1.0 - smoothstep(16.0, 28.0, abs(p.x)));
  float gx = p.x - (2.0 + 0.45 * (p.y + 20.0)) + 6.0 * tfbm(vec2(p.y * 0.07, 0.5), 3);
  float relief = far_ * (clamp(2.4 * tfbm(p * vec2(0.085, 0.17) + 7.3, 4) + 0.55 * tfbm(p * 0.47 + 2.1, 3) + 0.14, -0.5, 0.85) - 0.8 * exp(-gx * gx / 5.0));
  return out_ * (0.55 * tfbm(p * 0.11, 5) + 0.16 * tfbm(p * 0.55, 3) + 0.1) + ring * 17.0 * (0.35 + terode(p * 0.012, 6)) + relief;
}`;

  const FLOORFN = `
float paveD(vec2 p){
  return max(max(abs(p.x) - 6.3, p.y - 5.7), -7.8 - p.y)
    + 0.8 * sin(p.x * 0.83 + 1.7) * sin(p.y * 0.61 + 0.4) + 0.45 * sin(p.x * 1.9 - p.y * 1.3) + 0.3 * sin(p.y * 2.7 + 2.0 * sin(p.x * 1.1));
}
float sealRim(vec2 rel){
  float a = atan(rel.x, rel.y);
  return 2.27 + 0.085 * sin(5.0 * a + 1.3) + 0.05 * sin(11.0 * a + 4.0) + 0.03 * sin(23.0 * a);
}
float sealBite(vec2 p){
  vec2 rel = p - vec2(0.0, FZ); float rho = length(rel);
  if (rho < 1.55 || rho > 2.75) return 0.0;
  float a = atan(rel.x, rel.y);
  float d1 = mod(a - 0.92 + PI, TAU) - PI, d2 = mod(a + 1.35 + PI, TAU) - PI, d3 = mod(a - 2.5 + PI, TAU) - PI, d4 = mod(a + 0.38 + PI, TAU) - PI;
  float deep = 0.5 * exp(-sq(d1 / 0.2)) + 0.66 * exp(-sq(d2 / 0.15)) + 0.4 * exp(-sq(d3 / 0.3)) + 0.27 * exp(-sq(d4 / 0.1));
  float n = textureLod(uNoise, vec3(p * 1.7, 0.67), 0.0).b - 0.5, f = textureLod(uNoise, vec3(p * 6.1, 0.23), 0.0).b - 0.5;
  return smoothstep(-0.012, 0.012, rho - (sealRim(rel) + 0.06 - deep) + n * 0.42 + f * 0.12) * step(0.06, deep);
}
bool paved(vec4 cell){
  float d = paveD(cell.zw), h = hash11(cell.y * 3.17 + 0.7);
  return d < -1.3 || (d < 0.0 && h > 0.24) || (d < 1.2 && h < 0.08);
}
vec4 floorCell(vec2 p){
  vec2 rel = p - vec2(0.0, FZ); float rho = length(rel);
  float rimR = sealRim(rel);
  if (rho < rimR){
    float r0, r1, n;
    if (rho < 0.44){ r0 = -1.0; r1 = 0.44; n = 1.0; }
    else if (rho < 1.1){ r0 = 0.44; r1 = 1.1; n = 6.0; }
    else if (rho < 1.66){ r0 = 1.1; r1 = 1.66; n = 9.0; }
    else { r0 = 1.66; r1 = rimR; n = 13.0; }
    float key = r0 > 1.5 ? 2.26 : r1;
    float a = (atan(rel.x, rel.y) / TAU + 0.5) * n + key * 3.1;
    float cell = floor(a), fa = fract(a);
    float da = n > 1.5 ? min(fa, 1.0 - fa) * TAU * rho / n : 1e3;
    float dr = min(rho - r0, r1 - rho);
    return vec4(min(da, dr), mod(cell, n) + key * 37.0, 0.0, FZ);
  }
  const float H = 0.93, W = 1.38;
  float rz = p.y / H + 0.37, row = floor(rz);
  float a0 = row + 0.44 * (hash11(row * 5.17 + 0.3) - 0.5), a1 = row + 1.0 + 0.44 * (hash11((row + 1.0) * 5.17 + 0.3) - 0.5);
  if (rz < a0){ row -= 1.0; a1 = a0; a0 = row + 0.44 * (hash11(row * 5.17 + 0.3) - 0.5); }
  else if (rz > a1){ row += 1.0; a0 = a1; a1 = row + 1.0 + 0.44 * (hash11((row + 1.0) * 5.17 + 0.3) - 0.5); }
  float rx = p.x / W + hash11(row * 7.31 + 0.5) * 3.0, col = floor(rx);
  float b0 = col + 0.36 * (hash12(vec2(col, row)) - 0.5);
  float b1 = col + 1.0 + 0.36 * (hash12(vec2(col + 1.0, row)) - 0.5);
  if (rx < b0){ col -= 1.0; b1 = b0; b0 = col + 0.36 * (hash12(vec2(col, row)) - 0.5); }
  else if (rx > b1){ col += 1.0; b0 = b1; b1 = col + 1.0 + 0.36 * (hash12(vec2(col + 1.0, row)) - 0.5); }
  vec2 u = vec2((rx - b0) * W, (rz - a0) * H), sz = vec2((b1 - b0) * W, (a1 - a0) * H);
  float id = col + row * 57.0, hs = hash11(id * 0.731 + 5.0);
  if (hs > 0.66){
    float cut = sz.x * (0.36 + 0.28 * hash11(id * 1.93)) + 0.1 * (u.y / sz.y - 0.5);
    if (u.x < cut) sz.x = cut; else { u.x -= cut; sz.x -= cut; id += 0.37; }
  } else if (hs < 0.17){
    float cut = sz.y * (0.4 + 0.2 * hash11(id * 2.71)) + 0.14 * (u.x / sz.x - 0.5);
    if (u.y < cut) sz.y = cut; else { u.y -= cut; sz.y -= cut; id += 0.61; }
  }
  vec2 dm = min(u, sz - u);
  return vec4(min(min(dm.x, dm.y), rho - rimR), id, p + sz * 0.5 - u);
}
float jointW(vec2 p){ return 0.011 + 0.05 * smoothstep(0.55, 0.75, textureLod(uNoise, vec3(p * 0.83, 0.47), 0.0).b); }
float floorHeight(vec2 p, float fk){
  vec2 w = textureLod(uNoise, vec3(p * 0.37, 0.43), 0.0).gb - 0.5;
  vec4 c = floorCell(p + w * 0.06);
  float chip = textureLod(uNoise, vec3(p * 2.1, 0.81), 0.0).r;
  float jw = jointW(p);
  float bevel = smoothstep(jw * 0.35, jw + 0.034, c.x - chip * 0.022);
  float n = textureLod(uNoise, vec3(p * 0.62, 0.17), 0.0).r * 0.024 + mix(0.5, textureLod(uNoise, vec3(p * 2.6, 0.57), 0.0).a, fk) * 0.006;
  float h = 0.02 + hash11(c.y * 1.37 + 0.11) * 0.012 + n;
  vec2 rel = p - vec2(0.0, FZ);
  if (length(rel) > sealRim(rel)) h += (hash11(c.y * 2.93 + 0.7) - 0.5) * 0.026 + dot(p + w * 0.06 - c.zw, vec2(hash11(c.y * 4.7 + 1.0), hash11(c.y * 6.1 + 2.0)) - 0.5) * 0.055;
  return bevel * h * (1.0 - 0.85 * sealBite(p));
}

float gGap = 0.0;
vec4 floorSigils(vec2 p){
  vec2 rel = p - vec2(0.0, FZ);
  float rho = length(rel);
  gGap = 0.0;
  if (rho > 2.65) return vec4(0.0);
  float phi = atan(rel.x, rel.y);
  gRuneD = saturate((length(vec3(p.x, CY, p.y)) - 2.2) / 2.2);
  float sweep = abs(phi) / PI;
  float li = igniteAt(0.34 + 0.85 * sweep);
  float wn = textureLod(uNoise, vec3(p * 1.15, 0.31), 0.0).b, wf = textureLod(uNoise, vec3(p * 5.3, 0.77), 0.0).a;
  float wear = smoothstep(0.355, 0.455, wn * 0.68 + wf * 0.32);
  float vary = (0.18 + 0.92 * smoothstep(0.38, 0.64, textureLod(uNoise, vec3(p * 0.83, 0.12), 0.0).b)) *
               (1.0 - 0.85 * smoothstep(0.57, 0.68, textureLod(uNoise, vec3(p * 0.71, 0.9), 0.0).b));
  float wob = (textureLod(uNoise, vec3(p * 2.3, 0.41), 0.0).b - 0.5) * 0.034;
  float present = 1.0 - sealBite(p);
  float seg = fract((phi + 0.23) / TAU * 9.0);
  float dl = abs(rho + wob - 2.17) + 1.0 - step(0.09, seg) * step(seg, 0.91);
  {
    const float SB[7] = float[7](0.11, 0.86, 1.93, 2.68, 3.74, 4.4, 5.49);
    for (int k = 0; k < 7; k++){
      float a0 = SB[k], a1 = SB[(k + 1) % 7];
      dl = min(dl, segDist(rel + wob * 0.6, 1.5 * vec2(sin(a0), cos(a0)), 1.5 * vec2(sin(a1), cos(a1))));
    }
  }
  float wide = 0.6 + 0.8 * wn;
  float lineM = smoothstep(0.022 * wide, 0.012 * wide, dl);
  float groove = lineM * wear;
  float E = smoothstep(0.016 * wide, 0.004, dl) * li * 0.7 * wear * vary;
  float halo = exp(-dl * 13.0) * li * 0.22 * vary * (0.3 + 0.7 * wear), lip = 0.0;
  gGap = lineM * (1.0 - wear);
  if (rho > 1.7 && rho < 2.18){
    const float N = 26.0;
    float a = (phi + PI) / TAU * N, i = floor(a), pc = (i + 0.5) / N * TAU - PI;
    vec2 uv = vec2((phi - pc) * 1.94, -(rho - 1.94)) / 0.37;
    float d = runeSDF(uv, int(i) + 200);
    float d2 = runeSDF(uv + vec2(0.02, -0.03), int(i) + 200);
    float I = igniteAt(0.42 + 0.85 * abs(pc) / PI) * (0.45 + 0.55 * hash11(i * 7.7 + 2.0));
    float gw = 0.35 + 0.65 * wear;
    float g = smoothstep(0.085, 0.05, d) * gw;
    lip = g - smoothstep(0.085, 0.05, d2) * gw;
    groove = max(groove, g);
    E += (0.34 * smoothstep(0.076, 0.03, d) + 0.8 * smoothstep(0.042, 0.004, d)) * (1.0 - 0.55 * saturate(-lip)) * I * gw;
    halo += exp(-max(d - 0.05, 0.0) * 9.0) * I * 0.26 * gw;
  }
  if (rho < 1.12){
    const float SA[7] = float[7](0.11, 0.86, 1.93, 2.68, 3.74, 4.4, 5.49);
    float d = 1e3, tw = 1.0;
    for (int k = 0; k < 7; k++){
      float a0 = SA[k], a1 = SA[(k + 3) % 7];
      vec2 A = 1.08 * vec2(sin(a0), cos(a0)), B = 1.08 * vec2(sin(a1), cos(a1));
      float u = saturate(dot(rel - A, B - A) / dot(B - A, B - A));
      if ((k == 2 && u > 0.36 && u < 0.63) || (k == 5 && u > 0.55) || (k == 0 && u < 0.24)) continue;
      float dk = segDist(rel, A, B);
      if (dk < d){ d = dk; tw = 1.0 + 0.064 * float(k) + 0.11 * u; }
    }
    if (abs(rho - 0.36) < d && abs(mod(phi - 2.2 + PI, TAU) - PI) > 0.55){ d = abs(rho - 0.36); tw = 1.5 + 0.2 * fract(phi / TAU + 1.0); }
    for (int k = 0; k < 7; k += 2){
      vec2 A = vec2(sin(SA[k] + 0.2), cos(SA[k] + 0.2));
      float dk = segDist(rel, A * 0.88, A * 1.04);
      if (dk < d){ d = dk; tw = 1.45; }
    }
    float I = igniteAt(tw);
    d += wob * 0.35;
    float lm = smoothstep(0.028 * wide, 0.014 * wide, d);
    groove = max(groove, lm * wear);
    E += smoothstep(0.02 * wide, 0.004, d) * I * 0.95 * wear * vary;
    halo += exp(-d * 19.0) * I * 0.3 * vary * (0.3 + 0.7 * wear);
    gGap = max(gGap, lm * (1.0 - wear));
  }
  float flow = smoothstep(0.42, 0.64, textureLod(uNoise, vec3(p * 1.9 - normalize(rel + 1e-4) * uT * 0.45, uT * 0.13), 0.0).b);
  E *= 0.5 + 1.15 * flow;
  halo *= 0.55 + 0.9 * flow;
  gGap *= present;
  return vec4(groove, E, halo, lip) * present;
}

`;
  const STONESHADOW = `
uniform vec4 uStones[40];
uniform int uStoneN;
float stoneShadow(vec3 p){
  vec3 L = vec3(0.0, CY, 0.0) - p; float dl = length(L); vec3 l = L / dl;
  float v = 1.0;
  for (int i = 0; i < uStoneN; i++){
    vec3 oc = uStones[i].xyz - p;
    float t = dot(oc, l);
    if (t <= 0.02 || t >= dl - 0.2) continue;
    float r = uStones[i].w, pen = 0.008 + 0.42 * t / (dl - t);
    float d = length(oc - l * t);
    if (d > r + pen) continue;
    v *= 1.0 - smoothstep(r + pen, r - pen, d) * min(1.0, sq(r / pen) * 2.2);
  }
  return v;
}
float hardShadow(vec3 p){
  vec3 L = vec3(0.0, CY, 0.0) - p; float dl = length(L); vec3 l = L / dl;
  float v = 1.0;
  for (int i = 0; i < uStoneN; i++){
    vec3 oc = uStones[i].xyz - p;
    float t = dot(oc, l);
    if (t <= 0.02 || t >= dl - 0.2) continue;
    float r = uStones[i].w, pen = 0.006 + 0.012 * t;
    v *= smoothstep(r - pen, r + pen, length(oc - l * t));
  }
  return v;
}
float sunPool(vec3 p, vec3 n){
  if (uPortalI <= 0.001 || p.z <= 0.0) return 0.0;
  float ndl = dot(n, GSUN);
  if (ndl <= 0.0) return 0.0;
  float t = -p.z / GSUN.z;
  vec2 q = (p + GSUN * t).xy - vec2(0.0, CY);
  float w = 0.005 + 0.012 * t;
  float vis = 1.0 - smoothstep(-w, w, length(q) - ringRadiusAt(atan(q.y, q.x)));
  if (vis <= 0.0) return 0.0;
  for (int i = 0; i < uStoneN; i++){
    vec3 oc = uStones[i].xyz - p;
    float s = dot(oc, GSUN);
    if (s <= 0.0) continue;
    float r = uStones[i].w, pw = 0.012 + 0.03 * s;
    vis *= smoothstep(r - pw, r + pw, length(oc - GSUN * s));
  }
  return vis * ndl * uPortalI;
}
uniform vec3 uPoolL;
vec3 poolBounce(vec3 p, vec3 n, vec3 alb){
  if (uPoolL.r <= 0.001) return vec3(0.0);
  vec3 L = vec3(3.0, 0.02, 3.35) - p; float d2 = dot(L, L);
  float a = 8.0 / (PI * d2 + 8.0) * saturate(dot(n, L) * inversesqrt(d2 + 1e-4));
  vec3 M = vec3(0.0, 0.02, 1.3) - p; float e2 = dot(M, M);
  float b = 5.0 / (PI * e2 + 5.0) * saturate(dot(n, M) * inversesqrt(e2 + 1e-4));
  float up = (1.0 - saturate(abs(n.y))) * exp(-max(p.y - 0.5, 0.0) * 0.9);
  return alb * uPoolL * (0.2 * a + (0.09 + 0.16 * up) * b);
}

`;

  const splatGLSL = () => `
#include <noisetex>
${GATE}
${RUNES}
${FLOORFN}
float gPave = 0.0, gDamp = 0.0, gPool = 0.0, gMoss = 0.0, gCrept = 0.0, gSeam = 0.0;
vec4 gSig = vec4(0.0);
vec2 gRip = vec2(0.0);
vec2 puddleAt(vec2 p){
  const vec4 PU[4] = vec4[4](vec4(-1.42, 2.7, 1.0, 0.58), vec4(1.52, 1.08, 0.82, 0.48), vec4(0.5, 4.3, 0.95, 0.56), vec4(1.95, 2.85, 1.08, 0.46));
  const float PA[4] = float[4](0.35, -0.5, 0.12, 0.49);
  float rough_ = (textureLod(uNoise, vec3(p * 0.85, 0.21), 0.0).b - 0.5) * 1.1 + (textureLod(uNoise, vec3(p * 3.3, 0.67), 0.0).b - 0.5) * 0.4;
  float d = 1e3;
  for (int i = 0; i < 4; i++) d = min(d, length(rot2(PA[i]) * (p - PU[i].xy) / PU[i].zw) - 1.0);
  d += rough_;
  return vec2(d, smoothstep(0.62, 0.08, d));
}
Surface forestFloor(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  Surface s = fxGround(LAYER_BASE, p, ng, 1.0, dpdx, dpdy);
  float lum = dot(s.albedo, vec3(0.2126, 0.7152, 0.0722));
  s.albedo = mix(vec3(lum), s.albedo, 0.45) * vec3(0.68, 0.76, 0.62);
  float m = smoothstep(-0.08, 0.16, gfbm(vec3(p.xz * 0.16, 2.0), 5) + 0.25 * gfbm(vec3(p.xz * 0.9, 5.0), 3));
  s = fxBlend(s, fxGround(LAYER_PATCH, p, ng, 1.3, dpdx, dpdy), m * 0.9);
  if (ng.y < 0.82) s = fxBlend(s, fxTriplanar(LAYER_CLIFF, p, ng, 2.4, dpdx, dpdy), smoothstep(0.82, 0.6, ng.y));
  return s;
}
Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  vec2 xz = p.xz;
  float dp = paveD(xz);
  if (dp > 1.4) return forestFloor(p, ng, dpdx, dpdy);
  vec2 w = textureLod(uNoise, vec3(xz * 0.37, 0.43), 0.0).gb - 0.5;
  vec4 cell = floorCell(xz + w * 0.06);
  float jag = textureLod(uNoise, vec3(xz * 0.47, 0.19), 0.0).r - 0.5, fine = textureLod(uNoise, vec3(xz * 1.9, 0.37), 0.0).b - 0.5;
  float edgeP = dp + jag * 3.4 + fine * 1.1 + (hash11(cell.y * 5.3 + 2.0) - 0.5) * 1.3;
  float bite = sealBite(xz);
  if (bite > 0.5){
    Surface so = fxGround(MAT_SOIL, p, ng, 1.0, dpdx, dpdy);
    Surface mm = fxGround(MAT_MOSS, p, ng, 0.9, dpdx, dpdy);
    float mk = smoothstep(0.42, 0.6, textureLod(uNoise, vec3(xz * 1.3, 0.51), 0.0).b);
    so.albedo = mix(vec3(dot(so.albedo, vec3(0.2126, 0.7152, 0.0722))), so.albedo, 0.55) * vec3(0.92, 0.95, 0.85);
    so = fxBlend(so, mm, mk);
    so.albedo *= 0.75;
    return so;
  }
  if (length(xz - vec2(0.0, FZ)) > 2.5 && (!paved(cell) || edgeP > -0.3)){
    Surface ff = forestFloor(p, ng, dpdx, dpdy);
    float inCourt = smoothstep(1.3, -0.4, dp + jag * 0.8);
    if (inCourt <= 0.0) return ff;
    Surface so = fxGround(MAT_SOIL, p, ng, 1.0, dpdx, dpdy);
    so.albedo = mix(vec3(dot(so.albedo, vec3(0.2126, 0.7152, 0.0722))), so.albedo, 0.55) * vec3(0.74, 0.78, 0.66);
    Surface mm = fxGround(MAT_MOSS, p, ng, 0.9, dpdx, dpdy);
    mm.albedo *= 0.72;
    so = fxBlend(so, mm, smoothstep(0.4, 0.62, textureLod(uNoise, vec3(xz * 0.9, 0.58), 0.0).b + fine * 0.3));
    return fxBlend(ff, so, inCourt * 0.92);
  }
  float t = length(p - uCamPos);
  float e = max(0.008, t * 0.0012);
  float fk = 1.0 - smoothstep(0.003, 0.008, max(length(dpdx.xz), length(dpdy.xz)));
  float h0 = floorHeight(xz, fk), hx = floorHeight(xz + vec2(e, 0.0), fk), hz = floorHeight(xz + vec2(0.0, e), fk);
  vec3 n = normalize(vec3(-(hx - h0) / e, 1.0, -(hz - h0) / e));
  float id = cell.y, v0 = hash11(id + 3.1), v1 = hash11(id + 17.3);
  float turn = hash11(id * 1.77) * TAU;
  vec2 ruv = rot2(turn) * xz + vec2(v0, v1) * 7.0;
  float kt = 1.0 / uMatInfo[MAT_ASHLAR].x;
  Surface s = fxTexel(MAT_ASHLAR, ruv * kt, rot2(turn) * dpdx.xz * kt * 1.3, rot2(turn) * dpdy.xz * kt * 1.3);
  s.n = normalize(vec3(s.n.x, s.n.z, s.n.y));
  vec2 bn = rot2(-turn) * s.n.xz;
  n = normalize(n + vec3(bn.x, 0.0, bn.y) * 0.9);
  vec4 a = textureLod(uNoise, vec3(xz * 0.19, 0.71), 0.0);
  vec4 b = textureLod(uNoise, vec3(xz * 0.73, 0.29), 0.0);
  vec4 c = textureLod(uNoise, vec3(xz * 2.3, 0.93), 0.0);
  float chip = textureLod(uNoise, vec3(xz * 2.1, 0.81), 0.0).r;
  float jw = jointW(xz);
  float joint = 1.0 - smoothstep(jw * 0.3, jw, cell.x - chip * 0.022);
  vec3 alb = s.albedo * mix(vec3(0.62, 0.62, 0.66), vec3(0.95, 0.9, 0.82), v0) * (0.8 + 0.4 * v1) * (0.65 + 0.7 * a.b);
  float crack = (1.0 - smoothstep(0.0, 0.013, abs(b.b - 0.5 + (c.b - 0.5) * 0.08))) * smoothstep(0.52, 0.64, a.g);
  alb *= 1.0 - 0.7 * crack;
  Surface mo = fxGround(MAT_MOSS, p, vec3(0.0, 1.0, 0.0), 0.8, dpdx, dpdy);
  float mossN = smoothstep(0.46, 0.66, b.g * 0.5 + a.r * 0.5);
  float edgeD = paveD(xz + (vec2(b.b, c.b) - 0.5) * 1.6);
  float moss = mossN * smoothstep(0.11, 0.0, cell.x) * 1.3 + smoothstep(0.6, 0.76, a.r * 0.6 + c.r * 0.4 + (mo.height - 0.5) * 0.04) * 0.85;
  moss += smoothstep(-3.4, -0.4, edgeD) * smoothstep(0.34, 0.56, a.r * 0.45 + b.g * 0.3 + c.r * 0.35 + (mo.height - 0.5) * 0.05);
  moss = saturate(moss * mix(0.5, 1.0, smoothstep(1.2, 2.7, length(xz - vec2(0.0, FZ)))));
  vec2 gap = (xz - vec2(-3.5, 2.5)) / vec2(0.95, 1.25);
  moss = max(moss, smoothstep(0.44, 0.58, b.r * 0.5 + c.g * 0.3 + mo.height * 0.2) * exp(-dot(gap, gap)));
  vec4 grit = textureLod(uNoise, vec3(xz * 4.7, 0.33), 0.0);
  alb = mix(alb, vec3(0.04, 0.03, 0.02) * (0.5 + 1.1 * grit.g) + vec3(0.07, 0.064, 0.05) * smoothstep(0.66, 0.8, grit.r), joint * 0.9);
  n = normalize(n + vec3(grit.g - 0.5, 0.0, grit.b - 0.5) * 0.7 * joint);
  alb = mix(alb, mo.albedo * 0.9, moss);
  n = normalize(mix(n, normalize(n + vec3(mo.n.x, 0.0, mo.n.z) * 1.4), moss));
  float pool = textureLod(uNoise, vec3(xz * 0.145 + 0.37, 0.53), 0.0).r * 0.75 + textureLod(uNoise, vec3(xz * 0.47, 0.13), 0.0).b * 0.42;
  float level = pool - h0 * 4.5 + joint * 0.06 - 0.035 * smoothstep(2.4, 1.6, length(xz - vec2(0.0, FZ))) + (0.5 - s.height) * 0.006 +
                (textureLod(uNoise, vec3(xz * 2.6, 0.41), 0.0).b - 0.5) * 0.22;
  vec2 wet = puddleAt(xz);
  float hw = 0.047 - 0.085 * smoothstep(-0.45, 0.3, wet.x);
  float puddle = max(smoothstep(-0.0015, 0.0035, hw - h0) * step(wet.x, 0.32), smoothstep(0.585, 0.665, level) * (1.0 - moss));
  float damp = max(smoothstep(0.42, 0.58, pool + joint * 0.1) * 0.75, wet.y);
  moss *= 1.0 - 0.95 * max(puddle, smoothstep(0.55, 0.05, wet.x));
  alb *= mix(1.0, 0.68, damp);
  alb *= mix(1.0, 0.5, puddle);
  float rough = mix(mix(clamp(s.rough - 0.12, 0.5, 0.85), 0.78, damp), 0.085, puddle);
  rough = mix(rough, 0.92, moss);
  damp *= 1.0 - 0.9 * moss;
  if (puddle > 0.0){
    float wind = 0.25 + 0.75 * min(uPortalI + uColl, 1.0);
    vec2 wp = xz * vec2(2.3, 5.1);
    float gust = smoothstep(0.52, 0.74, textureLod(uNoise, vec3(wp * 0.09 + vec2(0.0, uT / 9.0), 0.37), 0.0).b);
    gRip = (textureLod(uNoise, vec3(wp * 0.41 + vec2(0.0, uT * 7.0 / 9.0), 0.63), 0.0).gb - 0.5) * gust * wind * 1.6;
  }
  if (length(xz - vec2(0.0, FZ)) > 2.26) n = normalize(n + vec3(hash11(id * 2.71 + 0.3) - 0.5, 0.0, hash11(id * 3.93 + 0.9) - 0.5) * 0.09);
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), max(puddle, damp * 0.7)) + vec3(gRip.x, 0.0, gRip.y) * 0.06 * puddle);
  bool inSeal = length(xz - vec2(0.0, FZ)) < 2.65;
  float deepE = inSeal ? floorSigils(xz + normalize(xz - uCamPos.xz) * 0.022).y : 0.0;
  gSig = floorSigils(xz);
  if (inSeal){
    float jnt = smoothstep(0.003, 0.016, cell.x);
    gSig.y = min(gSig.y, deepE * 1.2 + 0.02) * mix(0.12, 1.0, jnt);
    gSig.z *= mix(0.55, 1.0, jnt);
  }
  float silt = gGap * smoothstep(0.36, 0.55, c.r * 0.6 + a.r * 0.4);
  alb = mix(alb, mo.albedo * 0.75, silt);
  moss = max(moss, silt);
  alb *= 1.0 - 0.55 * gSig.x;
  alb *= 1.0 + 0.9 * max(gSig.w, 0.0);
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), gSig.x * 0.7));
  gPave = 1.0; gDamp = damp; gPool = puddle; gMoss = moss; gSeam = max(joint, crack) * (1.0 - saturate(moss));
  s.albedo = alb; s.n = n; s.rough = rough; s.ao = mix(s.ao, 1.0, puddle) * (1.0 - 0.35 * joint); s.metal = 0.0;
  return s;
}`;

  const modGLSL = () => `
${LIGHT}
${STONESHADOW}
uniform float uNoiseFrame;
uniform sampler2D uRefl, uReflDepth;
vec3 desertDir(vec3 R){
  float yaw = atan(uCamPos.x, abs(uCamPos.z));
  float pitch = -atan(uCamPos.y - CY, length(uCamPos.xz));
  float near = clamp(yaw, -0.35, 0.35), flatP = clamp(pitch, -0.08, 0.08);
  float az = clamp(atan(R.x, abs(R.z)) + 0.7 * near + 0.95 * (yaw - near), -1.36, 1.36);
  float el = clamp(atan(R.y, max(length(R.xz), 1e-4)) + 0.6 * flatP + 0.92 * (pitch - flatP), -1.2, 1.2);
  return normalize(vec3(tan(az) * 1.6, tan(el) / cos(az) * 1.6 + 0.085, -1.0));
}
vec3 desertColor(vec3 d){
  float s = max(dot(normalize(vec2(d.x, d.z)), vec2(-0.5, -0.866)), 0.0);
  vec3 c = mix(vec3(0.74, 0.46, 0.4), vec3(1.45, 0.82, 0.46), pow(s, 1.7));
  c = mix(c, vec3(0.17, 0.30, 0.53), smoothstep(-0.015, 0.1, d.y));
  c = mix(c, vec3(0.045, 0.12, 0.32), smoothstep(0.05, 0.28, d.y));
  vec3 PD = vec3(0.0, 0.1677, -0.98584);
  float pa = length(d - PD * dot(d, PD));
  if (dot(d, PD) > 0.9) c += vec3(0.36, 0.28, 0.24) * smoothstep(0.03, -0.06, d.x - PD.x) * smoothstep(0.116, 0.104, pa);
  float az = atan(d.x, -d.z);
  float n1 = textureLod(uNoise, vec3(az * 0.9, 0.4, 0.2), 0.0).b - 0.5, n2 = textureLod(uNoise, vec3(az * 3.1, d.y * 4.0, 0.7), 0.0).b - 0.5;
  float crest = -0.02 + 0.04 * n1 + 0.065 * exp(-sq((az - 0.02) / 0.24));
  if (d.y < crest){
    float under = crest - d.y;
    float slip = smoothstep(0.015, 0.06, az - 0.05 + n2 * 0.12 + under * 0.6) * smoothstep(0.2, 0.02, under);
    vec3 sand = vec3(1.1, 0.52, 0.22) * (0.8 + 0.6 * n2);
    c = mix(sand, vec3(0.2, 0.11, 0.12), slip) + vec3(0.6, 0.34, 0.14) * exp(-under / 0.006);
  }
  c *= 1.2;
  c /= 1.0 + 0.14 * max(c.r, max(c.g, c.b));
  return max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.94), 0.0);
}
vec3 gateMirror(vec3 p, vec3 R, vec3 base, float rough, out vec3 win, out float wcov){
  vec3 col = base;
  win = vec3(0.0); wcov = 0.0;
  if (uRingR > 0.02 && abs(R.z) > 1e-4){
    float tp = -p.z / R.z;
    if (tp > 0.0){
      vec2 q = (p + R * tp).xy - vec2(0.0, CY);
      float Rr = max(uRingR, 0.05);
      float soft = 0.05 + rough * tp * 0.5;
      float dr = length(q) - Rr;
      if (uOpen > 0.55 && dr < soft * 3.0){
        vec3 acc = vec3(0.0); float cov = 0.0;
        for (int k = -1; k <= 1; k++){
          vec2 qk = q + vec2(0.0, float(k) * soft * 1.8);
          float w = (k == 0 ? 0.5 : 0.25) * (1.0 - smoothstep(-soft, soft, length(qk) - ringRadiusAt(atan(qk.y, qk.x))));
          if (w <= 0.0) continue;
          acc += desertColor(desertDir(normalize(vec3(qk.x, qk.y + CY, 0.0) - p))) * w;
          cov += w;
        }
        if (cov > 0.0){ win = mix(acc / cov, vec3(0.004, 0.008, 0.04), smoothstep(0.1, 0.6, uColl)); wcov = cov; }
      }
      vec2 qw = q + (textureLod(uNoise, vec3(p.xz * 2.7, fract(uSpin * 0.05)), 0.0).gb - 0.5) * vec2(0.22, 0.45);
      float a = atan(qw.y, qw.x), drw = length(qw) - Rr;
      float wr = 0.07 + soft * 0.7;
      col += uRingCol * min(uRingI, 1.6) * 0.65 * (exp(-sq(drw / wr)) * (0.2 + 0.4 * textureLod(uNoise, vec3(cos(a - uSpin), sin(a - uSpin), 0.4), 0.0).b) * (0.045 / wr) + exp(-abs(drw) * 9.0) * 0.04) * traced(mod(a, TAU));
    }
  }
  return col;
}
vec3 wetMirror(vec3 p, vec3 R, float puddle, vec2 off, float rough, out vec3 win, out float wcov){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec2 ruv = clamp(uv + off, vec2(0.002), vec2(0.998));
  vec3 refl = textureLod(uRefl, ruv, 0.0).rgb;
  float rz = textureLod(uReflDepth, ruv, 0.0).r;
  win = vec3(0.0); wcov = 0.0;
  if (puddle < 0.6){
    vec2 px = vec2(1.0, 3.2) / uViewport * (1.0 - puddle) * 4.0;
    refl = refl * 0.4 + 0.15 * (textureLod(uRefl, ruv + px, 0.0).rgb + textureLod(uRefl, ruv - px, 0.0).rgb +
            textureLod(uRefl, ruv + px * vec2(-1.0, 1.0), 0.0).rgb + textureLod(uRefl, ruv - px * vec2(-1.0, 1.0), 0.0).rgb);
  }
  float m = max(refl.r, max(refl.g, refl.b));
  if (m > 0.9) refl *= (0.9 + (m - 0.9) * 0.22) / m;
  if (rz >= 0.99999){
    vec3 sky = fxSkyBase(R) * 1.05;
    vec2 cd = normalize(R.xz + 1e-5);
    float line = 0.1 + 0.34 * textureLod(uNoise, vec3(cd * 2.3, 0.45), 0.0).b * textureLod(uNoise, vec3(cd * 9.0, 0.2), 0.0).a;
    sky *= mix(0.22, 1.0, smoothstep(line - 0.03, line + 0.03, R.y));
    refl += gateMirror(p, R, sky, rough, win, wcov);
  }
  return refl;
}
${PILE_GLSL}
${HEAP_GLSL}
uniform vec4 uTreeSh[24];
void fxGroundMod(inout Surface s, vec3 p, vec3 ng, inout vec3 emission){
  if (p.z < -11.0 && abs(p.x) < 30.0){
    float ragged = 0.7 + 0.6 * textureLod(uNoise, vec3(p.xz * 0.45, 0.33), 0.0).b, sh = 0.0;
    for (int i = 0; i < 24; i++){
      vec4 T = uTreeSh[i];
      if (T.w <= 0.0) break;
      vec2 d = vec2(0.91, 1.22) * T.z, r = p.xz - T.xy;
      float u = clamp(dot(r, d) / dot(d, d), 0.0, 1.0);
      float wide = T.w * (0.12 + 1.3 * smoothstep(0.04, 0.3, u) * (1.0 - u)) * ragged;
      sh = max(sh, smoothstep(wide * 1.25, wide * 0.5, length(r - d * u)) * (1.0 - 0.35 * u));
    }
    s.albedo *= 1.0 - 0.62 * sh * smoothstep(-11.0, -15.0, p.z);
  }
  float seed = fract(ign(gl_FragCoord.xy) + uNoiseFrame * 0.618034);
  vec3 v = normalize(uCamPos - p);
  float pile = sandGrow(uT), pileSl = sandReach(uT);
  float pileSh = 0.0;
  if (pile > 0.001 && p.z > -0.6 && p.z < 3.2 && abs(p.x) < 2.4){
    float c = sandCone(p.xz, pile, pileSl);
    float near = smoothstep(-0.06, -0.004, c);
    s.albedo *= 1.0 - (0.3 * near + 0.45 * exp(-sq((c + 0.012) / 0.014))) * smoothstep(0.0, 0.2, pile);
    float sp1 = textureLod(uNoise, vec3(p.xz * 2.3, 0.7), 0.0).a, sp2 = textureLod(uNoise, vec3(p.xz * 0.9, 0.19), 0.0).b;
    float grains = smoothstep(-0.03, -0.002, c) * smoothstep(0.62, 0.76, textureLod(uNoise, vec3(p.xz * 5.3, 0.7), 0.0).a + (sp2 - 0.5) * 0.5) * smoothstep(0.0, 0.25, pile);
    s.albedo = mix(s.albedo, mix(vec3(0.32, 0.22, 0.132), vec3(0.19, 0.16, 0.12), smoothstep(7.45, 7.88, uT)) * (0.6 + 0.8 * sp1), grains);
    s.rough = mix(s.rough, 0.92, grains);
    gSig *= 1.0 - max(grains, smoothstep(-0.02, 0.0, c));
    gPool *= 1.0 - near; gDamp *= 1.0 - near;
    for (int i = 1; i <= 4; i++){
      float d = 0.06 * float(i);
      pileSh = max(pileSh, smoothstep(-0.006, 0.014, sandCone(p.xz + GSUN.xz * d, pile, pileSl) - GSUN.y * d));
    }
  }
  float frost = smoothstep(7.93, 8.12, uT) * (1.0 - smoothstep(8.5, 8.95, uT));
  if (frost > 0.001 && length(p.xz) < 6.5){
    float n1 = textureLod(uNoise, vec3(p.xz * 0.9, 0.47), 0.0).b, n2 = textureLod(uNoise, vec3(p.xz * 3.3, 0.81), 0.0).b;
    float grow = smoothstep(7.93, 8.2, uT), cov = 0.0;
    const vec4 FR[6] = vec4[6](vec4(-1.18, 4.3, 0.34, 0.0), vec4(-0.42, 1.9, 0.22, 1.0), vec4(0.22, 5.0, 0.3, 2.0),
                              vec4(0.71, 2.4, 0.42, 3.0), vec4(1.37, 3.6, 0.2, 4.0), vec4(2.75, 1.7, 0.3, 5.0));
    vec2 rel = p.xz - vec2(0.05, 0.15);
    for (int k = 0; k < 6; k++){
      vec2 dr = vec2(sin(FR[k].x), cos(FR[k].x));
      float al = dot(rel, dr);
      if (al < 0.0) continue;
      float wig = textureLod(uNoise, vec3(al * 0.55, FR[k].w * 0.17, 0.5), 0.0).b - 0.5;
      float side = abs(dr.x * rel.y - dr.y * rel.x + wig * 1.5 * min(al, 1.6) + (n2 - 0.5) * 0.3);
      float w = FR[k].z * (0.35 + 0.65 * min(al, 1.5)) * max(1.0 - al / (FR[k].y * 1.15), 0.0) + 0.02;
      cov = max(cov, smoothstep(w, w * 0.15, side) * smoothstep(FR[k].y * grow, FR[k].y * grow * 0.5, al + (n1 - 0.5) * 1.2) * smoothstep(0.1, 0.7, al));
    }
    float needle = 1.0 - smoothstep(0.0, 0.075, abs(textureLod(uNoise, vec3(p.xz * 2.6 + n1, 0.19), 0.0).b - 0.5));
    cov *= smoothstep(0.4, 0.66, n2 * 0.6 + n1 * 0.4 + cov * 0.16) * frost * (0.4 + 0.6 * needle);
    cov *= smoothstep(0.55, 1.25, length((p.xz - vec2(-0.08, 0.5)) / vec2(1.35, 1.0)) + (n1 - 0.5) * 0.5);
    float spark = smoothstep(0.62, 0.8, textureLod(uNoise, vec3(p.xz * 9.0, 0.3), 0.0).a);
    s.albedo = mix(s.albedo, vec3(0.24, 0.35, 0.5) * (0.5 + 0.9 * n2), cov);
    s.rough = mix(s.rough, 0.35, cov);
    emission += vec3(0.04, 0.2, 0.55) * cov * (0.05 + 0.9 * spark) * exp(-max(uT - 7.95, 0.0) * 2.6);
  }
  if (p.x < -1.7 && p.x > -6.0 && p.z > 0.6){
    float k = smoothstep(-1.7, -2.4, p.x) * smoothstep(0.6, 1.2, p.z);
    float v0 = fxSunShadow(p, ng);
    float vs = (v0 + fxSunShadow(p + vec3(0.45, 0.0, 0.0), ng, 7.0) + fxSunShadow(p - vec3(0.45, 0.0, 0.0), ng, 7.0)) / 3.0;
    s.albedo *= mix(1.0, 1.15 * (1.0 + 1.2 * vs) / (1.0 + 1.2 * v0), k);
    s.rough = mix(s.rough, max(s.rough, 0.78), k); gDamp *= 1.0 - 0.75 * k;
  }
  if (abs(p.x) < 3.0 && p.z > -0.9 && p.z < 2.8 && p.y < 0.35){
    vec2 f = p.xz - vec2(-0.08, 0.5);
    float n1 = textureLod(uNoise, vec3(p.xz * 1.9, 0.21), 0.0).b - 0.5, n2 = textureLod(uNoise, vec3(p.xz * 6.3, 0.44), 0.0).b - 0.5;
    float half_ = 0.3 + 0.42 * clamp(f.y + 0.4, 0.0, 1.4);
    float area = smoothstep(half_ * 1.25, half_ * 0.2, abs(f.x + n1 * 0.6)) * smoothstep(-0.75, -0.2, f.y) * smoothstep(1.45, 0.15, f.y + n1 * 0.7);
    if (area > 0.0){
      float film = area * smoothstep(0.02, 0.2, n1 + n2 * 0.8);
      float speck = area * smoothstep(0.64, 0.82, textureLod(uNoise, vec3(p.xz * 10.7, 0.7), 0.0).a);
      float sandK = max(film * 0.22, speck * 0.6);
      s.albedo = mix(s.albedo, vec3(0.2, 0.155, 0.11) * (0.7 + 0.6 * textureLod(uNoise, vec3(p.xz * 4.1, 0.3), 0.0).a), sandK);
      s.rough = mix(s.rough, 0.92, sandK); gPool *= 1.0 - sandK; gDamp *= 1.0 - sandK;
    }
    float fresh = smoothstep(7.92, 8.0, uT) * (1.0 - smoothstep(8.62, 8.97, uT));
    float ang = atan(f.y, f.x);
    float ray = textureLod(uNoise, vec3(cos(ang) * 3.1, sin(ang) * 3.1, 0.37), 0.0).b - 0.5;
    float d = length(f / vec2(1.5, 1.05)) + n1 * 1.1 + n2 * 0.55 - ray * 1.4 * smoothstep(0.25, 0.8, length(f));
    float ch = smoothstep(1.05, 0.4, d);
    if (ch > 0.0){
      float keep = 0.28 + 0.72 * fresh;
      s.albedo *= 1.0 - 0.86 * ch * keep;
      s.rough = mix(s.rough, 0.93, ch * keep * 0.7); gPool *= 1.0 - ch * fresh; gDamp *= 1.0 - ch * fresh;
      float ash = ch * smoothstep(0.62, 0.8, textureLod(uNoise, vec3(p.xz * 8.3, 0.83), 0.0).a) * smoothstep(0.42, 0.62, textureLod(uNoise, vec3(p.xz * 1.3, 0.57), 0.0).b);
      s.albedo = mix(s.albedo, vec3(0.22, 0.22, 0.23), ash * fresh * 0.8);
      float e = emberDots(p.xz + n2 * 0.006, 0.15, 0.88, uT) * smoothstep(0.85, 0.3, d)
              + 0.55 * gSeam * smoothstep(0.46, 0.62, textureLod(uNoise, vec3(p.xz * 2.1, 0.41), 0.0).b) * smoothstep(1.05, 0.45, d)
                * smoothstep(0.54, 0.66, textureLod(uNoise, vec3(p.xz * 0.9 + 0.3, 0.17), 0.0).b);
      float glow = smoothstep(7.95, 8.05, uT) * exp(-max(uT - 8.05, 0.0) * 3.0) * (1.0 - smoothstep(8.26, 8.46, uT))
                 * (0.75 + 0.25 * sin(uT * 7.0 + textureLod(uNoise, vec3(p.xz * 3.0, 0.9), 0.0).b * 31.0));
      float bare = 1.0 - smoothstep(-0.035, 0.0, sandCone(p.xz, pile, pileSl)) * step(0.001, pile);
      emission += (vec3(1.0, 0.3, 0.045) * e * ch * 2.6 + vec3(0.5, 0.1, 0.02) * ch * ch * 0.008) * glow * bare;
    }
  }
  float ao = aoAt(p.xz);
  float moonSh = 1.0;
  for (int i = 0; i < uStoneN; i++){
    vec3 d = uStones[i].xyz - p;
    float r = uStones[i].w, h = max(d.y, 0.0), wd = r * 1.25 + h * 0.28;
    float k = min(2.6 * r * r / (r * r + 0.22 * h * h), 1.0) * exp(-dot(d.xz, d.xz) / (wd * wd));
    ao *= 1.0 - 0.72 * k * step(-0.02, d.y);
    float tm = dot(d, uMoonDir);
    if (tm > 0.0 && h < 0.8 && p.y < 0.05) moonSh *= 1.0 - (1.0 - smoothstep(r * 0.6, r * 1.3 + 0.05 * tm, length(d - uMoonDir * tm)));
  }
  s.ao *= mix(1.0, ao, 0.8) * mix(0.4, 1.0, moonSh);
  s.albedo *= mix(1.0, ao, 0.45) * mix(0.5, 1.0, moonSh);
  s.albedo *= 1.0 - 0.14 * smoothstep(2.4, 4.4, p.z);
  if (uScorch[0].w > 0.0){ scorch(p); s.albedo *= 1.0 - 0.6 * gChar; }
  float lush = smoothstep(0.95, 1.3, s.albedo.g / max(s.albedo.r, 1e-3));
  vec3 lampA = mix(s.albedo, vec3(luma(s.albedo)) * vec3(1.02, 1.0, 0.86), 0.62 * lush) * (1.0 - 0.22 * lush) + 0.004;
  if (dot(uWorldLight, vec3(1.0)) > 0.004){
    float pv = portalVis(p + vec3(0.0, 0.014, 0.0), seed) * stoneShadow(p) * mix(1.0, ao, 0.6);
    emission += portalLight(p, s.n, v, lampA, s.rough, gPave > 0.5 ? 0.07 : 0.0) * mix(0.72, 0.46, gDamp) * pv;
  }
  float sp = sunPool(p + vec3(0.0, 0.004, 0.0), s.n) * (1.0 - 0.85 * pileSh);
  if (sp > 0.0) emission += lampA * vec3(8.0, 5.5, 3.5) * sp * mix(1.0, ao, 0.35) * mix(1.0, 0.7, gPool);
  emission += poolBounce(p, s.n, lampA) * ao;
  emission += ringLight(p + vec3(0.0, 0.012, 0.0), s.n, v, s.albedo, s.rough) * mix(1.0, ao, 0.5) * 1.35;
  if (uFlashL.b > 0.003)
    emission += flashLight(p + vec3(0.0, 0.012, 0.0), s.n, v, s.albedo + 0.004, s.rough, seed) * hardShadow(p + vec3(0.0, 0.012, 0.0)) * mix(1.0, ao, 0.5) * (uT < T_SNAP + 0.075 ? 1.0 : 0.35);
  emission += arcLight(p + vec3(0.0, 0.012, 0.0), s.n, v, s.albedo + 0.004, s.rough) * mix(1.0, ao, 0.5);
  if (gPave < 0.5) return;
  float ca = textureLod(uNoise, vec3(p.xz * 2.3, 0.93), 0.0).a, br = textureLod(uNoise, vec3(p.xz * 0.73, 0.29), 0.0).r;
  emission += runeColor(gSig.y) * (0.25 + 2.4 * ca * br) * (1.0 + 0.7 * uOpen);
  emission += vec3(0.04, 0.36, 1.0) * gSig.z * (s.albedo * 2.4 + 0.006 + 0.02 * uOpen);
  float mirror = max(gPool * 0.95, gDamp * 0.24 * (1.0 - gMoss));
  if (mirror > 0.01){
    vec3 R = reflect(-v, s.n);
    R.y = abs(R.y);
    float fres = 0.02 + 0.98 * pow(1.0 - saturate(dot(s.n, v)), 5.0);
    vec3 win; float wcov;
    vec2 ripple = (textureLod(uNoise, vec3(p.x * 1.9, p.z * 2.7, uT * 1.0 / 9.0 + 0.29), 0.0).gb - 0.5) * vec2(0.016, 0.05) * gPool;
    vec3 refl = wetMirror(p, R, gPool, s.n.xz * vec2(0.035, -0.07) * mix(0.2, 0.7, gPool) + gRip * 0.012 + ripple, s.rough, win, wcov);
    emission += refl * mirror * min(fres * 1.6 + 0.03 * gPool, 1.0) * (1.0 - 0.75 * wcov);
    emission += win * wcov * min(fres * 2.0 + 0.03 * gPool, 1.0) * (0.3 + 0.7 * gDamp) * mirror;
  }
}`;

  const STONE_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aXform;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aInfo;
out vec3 vWorld; out vec3 vN; out float vTint; flat out vec4 vInfo; out float vLocalUp; out float vBreak;
out vec3 vObj; out vec3 vObjN;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 w = qrot(aQuat, aPos * aXform.w) + aXform.xyz;
  float len = max(length(aNormal), 1e-4);
  vN = qrot(aQuat, aNormal / len);
  vBreak = step(4.0, len);
  vObj = aPos * aXform.w; vObjN = aNormal / len;
  vTint = (len - 8.0 * vBreak) * aInfo.y;
  vLocalUp = aNormal.y / len;
  vWorld = w; vInfo = aInfo;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const SHARD_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aXform;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aInfo;
out vec3 vWorld; out vec3 vN; out vec3 vLocal; out vec3 vLN; flat out float vHeat;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 w = qrot(aQuat, aPos * aXform.w) + aXform.xyz;
  vWorld = w; vN = qrot(aQuat, aNormal); vLocal = aPos; vLN = aNormal; vHeat = aInfo.y;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;
  const SHARD_FS = `
#include <common>
#include <noisetex>
#include <camera>
${GATE}
in vec3 vWorld; in vec3 vN; in vec3 vLocal; in vec3 vLN; flat in float vHeat;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float heat = vHeat;
  float n1 = textureLod(uNoise, vLocal * 0.55 + heat * 0.05, 0.0).b, n2 = textureLod(uNoise, vLocal * 1.9, 0.0).b;
  float fp = length(fwidth(vLocal));
  float wrinkle = 1.0 - smoothstep(0.05, 0.16, fp * 2.5);
  n = normalize(n + (vec3(n1, textureLod(uNoise, vLocal * 0.7 + 0.7, 0.0).b, textureLod(uNoise, vLocal * 0.6 + 0.4, 0.0).b) - 0.5) * 0.34 * wrinkle);
  float fres = 0.04 + 0.96 * pow(1.0 - saturate(dot(n, v)), 4.0);
  float bevel = step(1.5, length(vLN));
  vec3 R = reflect(-v, n);
  vec3 env = mix(vec3(0.006, 0.014, 0.012), vec3(0.035, 0.07, 0.15), smoothstep(-0.05, 0.4, R.y));
  vec3 col = vec3(0.004, 0.012, 0.034) * (0.7 + 0.6 * n1) + env * (0.3 + 1.2 * fres);
  col += vec3(0.05, 0.16, 0.4) * exp(-sq((dot(vLocal.xy, vec2(0.6, 0.8)) - (R.x + R.y) * 1.2) / 0.16)) * (0.03 + 0.97 * heat);
  float vein = mix(pow(saturate(1.0 - abs(n1 - 0.5) * 16.0), 3.0), 0.08, smoothstep(0.05, 0.2, fp * 2.2));
  float spark = mix(smoothstep(0.44, 0.66, n2), 0.35, smoothstep(0.12, 0.4, fp * 7.6));
  float h2 = heat * heat * heat;
  vec3 hot = mix(vec3(0.02, 0.16, 0.8), vec3(0.2, 0.6, 1.0), smoothstep(0.3, 0.9, heat));
  col += hot * (vein * 0.6 + 0.03) * h2;
  float run = smoothstep(0.46, 0.64, textureLod(uNoise, vec3(vLocal.xy * 0.8 + 0.23, vLocal.z * 0.8), 0.0).r);
  col += mix(hot, vec3(0.7, 0.92, 1.0), h2 * 0.5) * bevel * (0.03 + 0.85 * spark * spark) * h2 * (0.08 + 0.85 * run);
  col += hot * 0.03 * h2 * (0.4 + n2);
  vec3 lf = normalize(vec3(0.0, CY, 0.0) - vWorld);
  float gl = 1.0 - 0.85 * smoothstep(8.15, 8.45, uT);
  float gk = mix(smoothstep(0.5, 0.68, textureLod(uNoise, vec3(dot(vLocal.xy, vec2(1.3, 4.1)), vLocal.z * 2.0 + vLocal.x * 0.4, 0.81), 0.0).b),
                 0.3, smoothstep(0.06, 0.25, fp * 4.0));
  col += vec3(0.5, 0.72, 1.0) * pow(saturate(dot(R, lf)), 60.0) * (3.5 * uFlashI + 0.04 + 0.3 * heat) * gl * gk;
  col += uMoonCol * pow(saturate(dot(R, uMoonDir)), 40.0) * (0.05 + 0.45 * heat) * gl * (0.3 + 0.7 * gk);
  col += vec3(0.05, 0.3, 0.7) * pow(saturate(-R.y), 3.0) * 0.15 * uRuneFade;
  col += uFlashL * 0.012 * saturate(dot(n, lf));
  o = vec4(col, 1.0);
}`;

  const PARA_VS = `
#include <common>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aXform;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aInfo;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 w = qrot(aQuat, aPos * aXform.w) + aXform.xyz;
  vec3 d = w - vec3(0.0, ${CY.toFixed(3)}, 0.0);
  d.z = abs(d.z);
  float r = length(d); vec3 n = d / r;
  gl_Position = vec4(n.xy / (1.0 + n.z), r / 10.0 - 1.0, 1.0);
}`;

  const DEPTH_FS = `
out vec4 o;
void main(){ o = vec4(0.0); }`;

  const STONE_FS = `
#include <worldlight>
#include <noisetex>
${GATE}
${RUNES}
${LIGHT}
${STONESHADOW}
uniform float uNoiseFrame, uSurge;
in vec3 vWorld; in vec3 vN; in float vTint; flat in vec4 vInfo; in float vLocalUp;
out vec4 o;
in float vBreak; in vec3 vObj; in vec3 vObjN;

vec4 glyph(vec2 uv, int id, float t0){
  if (abs(uv.x) > 0.62 || abs(uv.y) > 0.62) return vec4(0.0);
  float idz = float(id) * 0.137;
  vec4 h1 = textureLod(uNoise, vec3(uv * 0.42 + 0.5, idz), 0.0), h2 = textureLod(uNoise, vec3(uv * 0.85 + 0.21, idz + 0.4), 0.0);
  float deep = smoothstep(0.36, 0.62, h2.b);
  vec2 uw = uv + (vec2(h1.b, h2.b) - 0.5) * vec2(0.13, 0.09);
  float worn = (0.5 - deep) * 0.02 + (0.62 - h2.a) * 0.045;
  float d = runeSDF(uw, id) + worn;
  float d2 = runeSDF(uw + vec2(0.022, -0.034), id) + worn;
  float g = smoothstep(0.085, 0.05, d);
  float I = igniteAt(t0);
  float w = g - smoothstep(0.085, 0.05, d2);
  float E = (0.32 * smoothstep(0.066, 0.02, d) + 0.82 * smoothstep(0.036, 0.004, d)) * (1.0 - 0.55 * saturate(-w)) * (1.0 + 0.25 * saturate(w)) * (0.42 + 0.95 * deep);
  return vec4(g, E * I, exp(-max(d - 0.05, 0.0) * 11.0) * smoothstep(0.61, 0.3, max(abs(uv.x), abs(uv.y))) * I, w);
}
float runeLampAt(vec3 p, vec3 n, vec2 c, float t0, float dark){
  vec3 L = vec3(c, 0.6) - p; float d2 = dot(L, L);
  if (d2 > 1.2) return 0.0;
  gRuneD = dark;
  return igniteAt(t0) * saturate(dot(n, L) * inversesqrt(d2) + 0.06) * smoothstep(1.2, 0.05, d2) * 0.05 / (d2 + 0.05);
}
vec3 runeLamp(vec3 p, vec3 n, vec3 alb){
  if (uT < 1.0 || p.z < 0.1 || p.z > 1.0 || abs(p.x) > 3.5 || p.y > CY + 3.1) return vec3(0.0);
  float l = 0.0;
  if (p.y > 1.5){
    vec2 q = p.xy - vec2(0.0, CY);
    float j = clamp(floor(atan(max(q.y, 0.0), q.x) / (PI / 13.0)), 0.0, 12.0), th = (j + 0.5) * PI / 13.0;
    l += runeLampAt(p, n, vec2(cos(th), sin(th)) * (j == 6.0 ? 2.47 : 2.43) + vec2(0.0, CY), j == 6.0 ? 1.98 : 1.42 + 0.085 * min(j, 12.0 - j), 0.12);
  }
  if (p.y < 2.6){
    float k = p.y < 0.8 ? 0.0 : p.y < 1.35 ? 1.0 : 2.0, sx = p.x < 0.0 ? -2.43 : 2.43;
    l += runeLampAt(p, n, vec2(sx, k < 0.5 ? 0.555 : k < 1.5 ? 1.075 : 1.635), 1.05 + 0.13 * k, 0.3);
  }
  return alb * vec3(0.03, 0.34, 1.0) * l;
}

void main(){
  if (int(vInfo.x + 0.5) == 12){
    float seas = smoothstep(0.48, 0.62, textureLod(uNoise, normalize(vObjN) * 0.85 + vec3(0.37, 0.11, 0.6), 0.0).b);
    float mu = max(dot(normalize(vN), normalize(uCamPos - vWorld)), 0.0);
    vec2 uv = gl_FragCoord.xy / uViewport;
    float n1 = textureLod(uNoise, vec3(uv.x * 2.5, uv.y * 6.0 - uT * 0.15, 0.31), 0.0).b - 0.5;
    float n2 = textureLod(uNoise, vec3(uv.x * 4.0 + 0.5, uv.y * 10.0 - uT * 0.3, 0.63), 0.0).b - 0.5;
    float ph = uv.y * 620.0 + uv.x * 90.0 + n1 * 26.0 + n2 * 16.0 - uT * 5.0;
    float rip = mix(smoothstep(-0.3, 1.0, sin(ph)), 0.38, smoothstep(2.0, 3.5, fwidth(ph)));
    o = vec4(vec3(0.85, 0.98, 1.25) * (1.0 - 0.55 * seas) * mu * sqrt(mu) * (0.3 + 0.45 * rip), 1.0);
    return;
  }
  vec3 p = vWorld;
  vec3 ng = normalize(vN);
  vec3 v = normalize(uCamPos - p);
  int group = int(vInfo.x + 0.5);
  float dist = length(uCamPos - p);
  vec3 dpdx = dFdx(p), dpdy = dFdy(p);
  float hue = fract(vTint * 17.31);
  if (vBreak > 0.6){ vec3 fn = normalize(cross(dpdx, dpdy)); ng = dot(fn, ng) < 0.0 ? -fn : fn; }
  else if (group == 6 || group == 13){ vec3 fn = normalize(cross(dpdx, dpdy)); ng = normalize(mix(ng, dot(fn, ng) < 0.0 ? -fn : fn, 0.55)); }
  bool loose = group == 9;
  float aloft = loose ? smoothstep(0.2, 0.35, p.y) : 0.0;
  vec3 tp = loose ? vObj + vec3(vInfo.y * 31.0, vInfo.y * 17.0, vInfo.y * 23.0) : p;
  vec3 tn = loose ? normalize(vObjN) : ng;
  vec3 tdx = loose ? dFdx(tp) : dpdx, tdy = loose ? dFdy(tp) : dpdy;
  vec3 off = loose ? vec3(0.0) : vec3(hue * 3.1, 0.0, hue * 5.7);
  Surface s;
  if (group == 5){
    s = fxTriplanar(MAT_ROCK, p, ng, 0.4, dpdx, dpdy);
    s.albedo *= vec3(0.52, 0.43, 0.33);
  } else if (group == 11){
    s = fxTriplanar(MAT_BARK, p, ng, 0.55, dpdx, dpdy);
    s.albedo *= vec3(0.62, 0.45, 0.3) * (0.55 + 0.9 * textureLod(uNoise, p * 1.3, 0.0).b);
    s.rough = 0.95;
  } else if (group == 10){
    s = fxTriplanar(MAT_MOSS, p, ng, 0.3, dpdx, dpdy);
    float fuzz = textureLod(uNoise, p * 19.0, 0.0).a, tuft = textureLod(uNoise, p * 7.0 + 0.3, 0.0).g;
    s.albedo *= mix(vec3(0.6, 0.7, 0.48), vec3(1.05, 1.0, 0.62), smoothstep(0.45, 0.75, tuft)) * (0.45 + 1.1 * fuzz);
    s.albedo = mix(s.albedo, vec3(dot(s.albedo, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.35, 1.0, 0.62), smoothstep(0.48, 0.66, textureLod(uNoise, p * 1.3 + 0.7, 0.0).b));
    s.n = normalize(mix(s.n, ng, 0.2) + (textureLod(uNoise, p * 31.0, 0.0).rgb - 0.5) * 1.3);
    s.rough = 0.96; s.ao *= mix(0.45, 1.0, smoothstep(-0.3, 0.9, ng.y)) * (0.7 + 0.5 * fuzz);
  } else if (group == 8){
    s = fxTriplanar(MAT_ROCK, p, ng, 0.22, dpdx, dpdy);
    vec3 wp = p + (textureLod(uNoise, p * 2.3 + 0.19, 0.0).rgb - 0.5) * 0.32;
    float peb = textureLod(uNoise, wp * 3.1, 0.0).g * smoothstep(0.38, 0.62, textureLod(uNoise, wp * 1.7 + 0.4, 0.0).b) + 0.12,
          pit = textureLod(uNoise, wp * 11.0, 0.0).a;
    s.albedo = vec3(0.17, 0.155, 0.125) * (0.55 + 1.3 * dot(s.albedo, vec3(0.3333)) * 2.0) * (0.65 + 0.7 * pit);
    s.albedo *= 0.8 + 0.45 * smoothstep(0.55, 0.75, peb);
    s.albedo *= 1.0 - 0.45 * smoothstep(0.3, 0.12, textureLod(uNoise, p * 7.0 + 0.6, 0.0).a);
    s.n = normalize(ng + (s.n - ng) * 2.0); s.rough = 0.92; s.ao *= 0.75;
  } else if (group == 9){
    s = fxTriplanar(MAT_ASHLAR, tp, tn, 1.4, tdx, tdy);
    float h = s.height;
    vec3 r1 = cross(dpdy, ng), r2 = cross(ng, dpdx);
    float det = dot(dpdx, r1);
    s.n = normalize(abs(det) * ng - sign(det) * 0.055 * (1.0 - 0.8 * aloft) * (dFdx(h) * r1 + dFdy(h) * r2));
    s.n = normalize(s.n + (textureLod(uNoise, tp * 6.1 + 0.57, 0.0).rgb - 0.5) * 0.4 * (1.0 - 0.85 * aloft));
  } else if (group == 6 || group == 13){
    s = fxTriplanar(MAT_ASHLAR, p.zyx + 7.3, ng, group == 13 ? 1.7 : 0.9, dpdx * 0.6, dpdy * 0.6);
    Surface rk = fxTriplanar(MAT_ROCK, p, ng, 0.6, dpdx, dpdy);
    float g1 = textureLod(uNoise, p * 0.9 + 0.3, 0.0).b, g2 = textureLod(uNoise, p * 3.7 + 0.6, 0.0).a, g3 = textureLod(uNoise, p * 11.0, 0.0).a;
    float lum = dot(rk.albedo, vec3(0.3333));
    vec2 fine = vec2(0.3, 0.16);
    s.albedo = vec3(0.1, 0.094, 0.082) * (0.6 + 1.6 * lum) * (0.77 + 0.46 * smoothstep(0.38, 0.62, g1)) * (1.0 - 0.5 * fine.x + fine.x * g2) * (1.0 - 0.5 * fine.y + fine.y * g3);
    s.albedo = mix(s.albedo, vec3(0.2, 0.17, 0.09) * (0.6 + g2), smoothstep(0.58, 0.7, textureLod(uNoise, p * 1.6 + 0.8, 0.0).b) * 0.14);
    s.albedo *= 1.0 - 0.2 * smoothstep(0.54, 0.7, textureLod(uNoise, p * 1.3 + 0.55, 0.0).b);
    float bed = textureLod(uNoise, vec3(p.x * 0.11 + p.z * 0.07, p.y * 1.9 + 0.3 * g1, 0.37), 0.0).b - 0.5;
    s.albedo *= 1.0 + 0.45 * bed * (group == 6 ? 1.0 : 0.5);
    float crk = (1.0 - smoothstep(0.0, 0.02, abs(textureLod(uNoise, p * 1.1 + 0.2, 0.0).b - 0.5 + (g2 - 0.5) * 0.1))) * smoothstep(0.5, 0.62, g1);
    s.albedo *= 1.0 - (group == 6 ? 0.14 : 0.3) * crk;
    s.n = normalize(ng + (rk.n - ng) * 0.25);
    s.albedo *= group == 13 ? 1.75 : 2.55;
    if (group == 6) s.albedo = mix(vec3(dot(s.albedo, vec3(0.3333))), s.albedo, 0.55) * vec3(1.05, 1.02, 0.93) * (0.9 + 0.2 * smoothstep(0.3, 0.7, textureLod(uNoise, p * 2.3 + 0.47, 0.0).r));
    if (group == 6) s.albedo *= mix(vec3(0.74, 0.8, 0.88), vec3(1.16, 1.05, 0.88), smoothstep(0.4, 0.6, textureLod(uNoise, vec3(p.x * 0.13 + 0.21, 0.37, p.z * 0.13 + 0.55), 0.0).r));
    if (group == 6) s.albedo *= 1.0 - 0.5 * smoothstep(4.45, 4.65, p.y);
    float kc = (dot(dFdx(vN), dpdx) + dot(dFdy(vN), dpdy)) / max(dot(dpdx, dpdx) + dot(dpdy, dpdy), 1e-9);
    s.albedo *= mix(1.0, 0.72, smoothstep(-3.0, -16.0, kc)) * (1.0 + 0.18 * smoothstep(8.0, 28.0, kc));
    if (group == 13){
      s.albedo = mix(vec3(dot(s.albedo, vec3(0.3333))), s.albedo, 0.5) * vec3(0.94, 0.99, 1.08);
      s.albedo = mix(s.albedo, vec3(0.27, 0.29, 0.25) * (0.8 + 0.4 * g3), smoothstep(0.56, 0.68, textureLod(uNoise, p * 2.1 + 0.15, 0.0).b + (g2 - 0.5) * 0.12) * 0.7);
      s.albedo *= 1.0 - 0.25 * smoothstep(0.34, 0.16, textureLod(uNoise, p * 9.0 + 0.6, 0.0).a);
      float soil = smoothstep(0.16, 0.02, p.y + (textureLod(uNoise, p * 4.0, 0.0).g - 0.5) * 0.14);
      s.albedo = mix(s.albedo, vec3(0.06, 0.047, 0.03) * (0.6 + 0.8 * g3), soil * 0.75);
      if (ng.y > 0.7){
        vec2 dq = rot2(0.6) * (p.xz - vec2(5.25, 1.85));
        float sq_ = max(abs(dq.x), abs(dq.y)) + (g3 - 0.5) * 0.012;
        s.albedo *= mix(0.22, 1.0, smoothstep(0.05, 0.062, sq_)) * (1.0 + 0.4 * smoothstep(0.082, 0.066, sq_) * smoothstep(0.052, 0.066, sq_));
      }
      s.ao /= mix(max(aoAt(p.xz), 0.3), 1.0, 0.45);
    }
    s.rough = 0.82; s.ao = mix(1.0, rk.ao, 0.4) * (1.0 - 0.3 * crk);
  } else {
    s = fxTriplanar(MAT_ASHLAR, p + off, ng, 0.85, dpdx, dpdy);
  }
  vec4 a = textureLod(uNoise, p * 0.16 + 0.5, 0.0);
  vec4 b = textureLod(uNoise, p * 0.58 + 0.13, 0.0);
  vec4 c = textureLod(uNoise, p * 2.1 + 0.71, 0.0);
  if (group < 3 || group == 9){
    s.albedo *= mix(vec3(0.6, 0.65, 0.74), vec3(1.12, 0.98, 0.76), hue) * (loose ? 0.2 + 0.75 * (0.45 + vInfo.y) : -0.1 + 1.06 * vTint) * (0.66 + 0.68 * a.b) * (0.6 + 0.8 * c.a);
    if (!loose) s.albedo *= mix(0.62, 1.0, smoothstep(0.02, 0.55, p.y + (a.g - 0.5) * 0.4));
    float pit = smoothstep(0.42, 0.2, textureLod(uNoise, tp * 4.3 + 0.2, 0.0).a);
    float crack = (1.0 - smoothstep(0.0, 0.022, abs(b.b - 0.5 + (c.b - 0.5) * 0.12))) * smoothstep(0.5, 0.64, a.g);
    s.albedo *= (1.0 - 0.4 * pit) * (1.0 - 0.7 * crack);
    s.albedo = mix(s.albedo, vec3(0.3, 0.33, 0.25) * (0.5 + c.b), smoothstep(0.6, 0.72, b.g * 0.55 + c.r * 0.45) * smoothstep(0.45, 0.62, a.r) * 0.6);
    vec4 lc = textureLod(uNoise, tp * 5.2 + 0.37 + (textureLod(uNoise, tp * 2.9 + 0.83, 0.0).rgb - 0.5) * 1.7, 0.0);
    float colony = smoothstep(0.52, 0.64, textureLod(uNoise, tp * 0.9 + 0.11, 0.0).b) *
                   smoothstep(0.42, 0.62, textureLod(uNoise, tp * 2.6 + 0.29, 0.0).b);
    s.albedo = mix(s.albedo, mix(vec3(0.34, 0.24, 0.07), vec3(0.42, 0.43, 0.38), step(0.5, b.a)), smoothstep(0.68, 0.76, lc.g) * colony * 0.8 * (1.0 - vBreak));
    s.albedo *= 1.0 - 0.45 * smoothstep(0.53, 0.68, textureLod(uNoise, tp * vec3(1.7, 0.9, 1.7) + 0.41, 0.0).b) * smoothstep(1.0, 3.6, p.y + 1.3 * a.r);
    if (!loose) s.n = normalize(ng + (s.n - ng) * 1.7);
    float curv = length(fwidth(ng)) / max(length(fwidth(p)), 1e-5);
    float edge = smoothstep(7.0, 22.0, curv) * smoothstep(0.42, 0.68, c.r) * smoothstep(0.35, 0.65, b.g) * (1.0 - vBreak);
    s.albedo = mix(s.albedo, vec3(0.42, 0.39, 0.33), edge * 0.5);
  }
  if (vBreak > 0.01){
    Surface rk = fxTriplanar(MAT_ROCK, tp, tn, 0.32, tdx, tdy);
    float grain = mix(textureLod(uNoise, tp * 8.3, 0.0).a, 0.5, aloft);
    vec3 fresh = vec3(0.23, 0.22, 0.195) * (0.3 + 2.8 * dot(rk.albedo, vec3(0.3333))) * (0.7 + 0.6 * grain)
      * mix(0.82 + 0.3 * smoothstep(0.38, 0.62, textureLod(uNoise, tp * vec3(1.7, 4.5, 1.7) + 0.6, 0.0).b),
            0.55 + 0.9 * smoothstep(0.38, 0.62, textureLod(uNoise, tp * vec3(0.9, 4.5, 0.9) + 0.6, 0.0).b), loose ? 1.0 : 0.0);
    s.n = normalize(s.n + (textureLod(uNoise, tp * 11.0 + 0.3, 0.0).gba - 0.5) * 0.6 * vBreak * (1.0 - 0.85 * aloft));
    fresh *= 1.0 - 0.5 * smoothstep(0.62, 0.8, textureLod(uNoise, tp * 3.1 + 0.2, 0.0).g) * (1.0 - 0.6 * aloft);
    s.albedo = mix(s.albedo, fresh, vBreak * (loose ? mix(0.6, 0.2, vInfo.z) : 0.2));
    s.rough = mix(s.rough, 0.88, vBreak);
    if (!loose){ float old = smoothstep(0.0, 0.6, vBreak); s.albedo *= 1.0 - 0.3 * old; s.ao *= 1.0 - 0.3 * old; }
  }
  float up = smoothstep(0.35, 0.85, ng.y);
  float mn = textureLod(uNoise, p * 0.71 + 0.2, 0.0).r;
  float streak = textureLod(uNoise, vec3(p.x * 1.9, p.y * mix(0.23, 0.62, smoothstep(4.3, 5.3, abs(p.x))), p.z * 1.9), 0.0).b;
  float wet = smoothstep(0.56, 0.72, streak) * (1.0 - up) * (group == 6 || group > 7 ? 0.0 : 0.65)
              * smoothstep(0.45, 0.6, textureLod(uNoise, p * 0.23 + 0.31, 0.0).b);
  if (group == 13){
    float mk = smoothstep(0.45, 0.9, ng.y) * smoothstep(0.46, 0.6, mn + (c.b - 0.5) * 0.3)
             * smoothstep(0.4, 0.6, textureLod(uNoise, p * 3.3 + 0.4, 0.0).b);
    s.albedo = mix(s.albedo, vec3(0.045, 0.075, 0.024) * (0.5 + 1.2 * c.a), mk * 0.85);
    s.rough = mix(s.rough, 0.93, mk);
    s.ao *= mix(0.62, 1.0, smoothstep(0.0, 0.3, p.y));
  }
  if (group < 3 || group == 6 || group == 8){
    float amount = up * smoothstep(0.2, 0.46, mn) * 1.3 + (group == 6 ? 1.35 : 1.0) * smoothstep(1.4, 0.0, p.y)
                 * smoothstep(0.44, 0.62, textureLod(uNoise, p * 0.71 + 0.2, 0.0).b + (c.r - 0.7) * 0.3)
                 + smoothstep(0.5, 0.64, streak * 0.55 + b.g * 0.45) * smoothstep(0.36, 0.58, a.r) * (group == 6 ? 0.0 : 1.1)
                   * smoothstep(0.46, 0.6, textureLod(uNoise, p * 0.23 + 0.77, 0.0).b)
                 + smoothstep(3.6, 5.4, p.y) * smoothstep(0.42, 0.62, mn + (c.b - 0.5) * 0.4) * (0.55 + 0.75 * smoothstep(0.1, 0.6, ng.y))
                 + smoothstep(0.58, 0.7, textureLod(uNoise, p * 0.83 + 0.57, 0.0).b + (a.r - 0.5) * 0.34) * (group == 6 ? 0.28 : mix(0.46, 0.66, smoothstep(0.15, 0.6, ng.y)))
                   * mix(1.0, 0.3, smoothstep(0.7, 2.6, p.y));
    amount *= (group == 8 ? 0.55 : group < 3 ? 1.25 : 1.0) * (1.0 - (group == 6 && p.y > 2.0 ? 0.2 : 0.75) * vBreak);
    if (p.z > 0.0) amount *= smoothstep(0.09, 0.17, length((p.xy - vec2(-2.655, 0.93)) * vec2(1.0, 0.85)) + (c.b - 0.5) * 0.12);
    if (amount > 0.01){
      Surface m = fxTriplanar(MAT_MOSS, p, ng, 0.75, dpdx, dpdy);
      float fz = textureLod(uNoise, p * 5.7 + 0.19, 0.0).a - 0.5;
      float w = smoothstep(0.14, 0.72, (amount * 1.5 - 0.5) + (m.height - s.height) * 0.9 + fz * 0.8) * saturate(amount * 3.0);
      vec3 cq = p * 1.35 + 0.61;
      float cu = textureLod(uNoise, cq, 0.0).a;
      vec3 cg = (vec3(textureLod(uNoise, cq + vec3(0.016, 0.0, 0.0), 0.0).a, textureLod(uNoise, cq + vec3(0.0, 0.016, 0.0), 0.0).a,
                      textureLod(uNoise, cq + vec3(0.0, 0.0, 0.016), 0.0).a) - cu) * (1.35 / 0.016);
      cg -= ng * dot(cg, ng);
      vec3 mcol = m.albedo * vec3(0.98, 0.95, 0.78) * mix(vec3(0.6, 0.62, 0.62), vec3(1.32, 1.28, 1.08), smoothstep(0.3, 0.68, cu));
      mcol = mix(mcol, vec3(dot(mcol, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.3, 1.02, 0.66), smoothstep(0.46, 0.64, textureLod(uNoise, p * 0.62 + 0.9, 0.0).b));
      s.albedo = mix(s.albedo, mcol, w * 0.92);
      s.n = normalize(mix(s.n, m.n, w) - cg * (0.011 * w));
      s.rough = mix(s.rough, 0.92, w);
      s.ao = mix(s.ao, m.ao, w);
      wet *= 1.0 - w;
    }
  }
  if (group == 9){
    float mk = smoothstep(0.4, 1.0, tn.y + (textureLod(uNoise, tp * 6.0, 0.0).b - 0.5) * 2.0) * smoothstep(0.52, 0.66, textureLod(uNoise, tp * 2.3 + 0.7, 0.0).b) * (1.0 - vBreak)
             * smoothstep(0.35, 0.6, textureLod(uNoise, tp * 9.0 + 0.2, 0.0).g);
    s.albedo = mix(s.albedo, vec3(0.038, 0.058, 0.022) * (0.4 + 1.4 * textureLod(uNoise, tp * 17.0, 0.0).a), mk * 0.8);
    s.rough = mix(s.rough, 0.95, mk);
    s.albedo *= mix(0.74, 1.0, smoothstep(-0.75, 0.25, tn.y));
    s.ao *= mix(0.6, 1.0, smoothstep(0.0, 0.07, p.y));
  }
  if (group == 11){
    float mk = smoothstep(0.3, 0.85, ng.y) * smoothstep(0.42, 0.6, mn + (c.b - 0.5) * 0.3);
    s.albedo = mix(s.albedo, vec3(0.04, 0.07, 0.022) * (0.5 + 1.2 * c.a), mk * 0.85);
    s.ao *= mix(0.5, 1.0, smoothstep(-0.4, 0.7, ng.y));
  }
  if (group == 9) s.albedo = mix(vec3(0.15, 0.14, 0.12) * (0.6 + 0.8 * vInfo.y), s.albedo, 0.6);
  if (group < 3 || group == 8){
    float run = smoothstep(0.52, 0.72, textureLod(uNoise, vec3(p.x * 2.6, p.y * 0.34, p.z * 2.6) + 0.19, 0.0).b + (c.b - 0.5) * 0.22)
              * smoothstep(0.42, 0.62, textureLod(uNoise, p * 0.47 + 0.63, 0.0).b) * (1.0 - up);
    float foot = smoothstep(0.62, 0.0, p.y + (a.b - 0.5) * 0.55) * (1.0 - 0.6 * up);
    s.albedo *= mix(vec3(1.0), vec3(0.52, 0.5, 0.46), max(run * 0.85, foot * 0.5));
  }
  s.albedo *= 1.0 - 0.34 * wet;
  s.rough = mix(s.rough, 0.3, wet);
  float reveal = 0.0;
  if (group == 1 || group == 2){
    vec2 rq = p.xy - vec2(0.0, CY);
    float rr = length(rq);
    reveal = group == 1 ? smoothstep(0.1, 0.55, dot(ng.xy, -rq / max(rr, 0.01))) * step(rr, 2.3)
                        : smoothstep(0.3, 0.72, -ng.x * sign(p.x)) * step(abs(p.x), 2.34);
  }
  if (reveal > 0.01){
    Surface rk = fxTriplanar(MAT_ROCK, p * 1.0 + vTint, ng, 0.55, dpdx, dpdy);
    float th = atan(p.y - CY, p.x), along = group == 1 ? th * 2.1 : p.y;
    float vs = floor(th / (PI / 13.0)) * 3.7 + float(group);
    float zj = p.z - (hash11(vs) - 0.5) * 0.5 - (hash11(vs + 1.3) - 0.5) * 0.5 * (fract(th / (PI / 13.0)) - 0.5) + (c.b - 0.5) * 0.09;
    float joint = (1.0 - smoothstep(0.004, 0.02, abs(zj))) * step(0.45, hash11(vs + 2.9)) * float(group == 1);
    float seam = 1.0 - smoothstep(0.0, 0.02, abs(b.g - 0.5 + (c.b - 0.5) * 0.2));
    float blot = textureLod(uNoise, p * 1.35 + 0.4, 0.0).b, pock = textureLod(uNoise, p * 6.7 + 0.13, 0.0).a;
    vec3 n3 = textureLod(uNoise, p * 4.1 + 0.17, 0.0).rgb - 0.5, n4 = textureLod(uNoise, p * 11.3 + 0.61, 0.0).rgb - 0.5;
    vec3 ra = vec3(mix(0.17, dot(rk.albedo, vec3(0.3333)), 0.35)) * vec3(1.14, 1.12, 1.1) * (0.72 + 0.5 * smoothstep(0.34, 0.68, blot)) * (0.72 + 0.56 * c.a);
    ra *= mix(1.0, 0.72, smoothstep(0.52, 0.68, textureLod(uNoise, vec3(p.x * 1.1, p.y * 1.1, p.z * 0.6) + 0.71, 0.0).b));
    ra *= 1.0 - 0.4 * smoothstep(0.34, 0.16, pock);
    ra = mix(ra, vec3(0.036, 0.05, 0.03) * (0.5 + c.r), smoothstep(0.66, 0.76, a.r * 0.45 + b.r * 0.55) * 0.75);
    ra *= (1.0 - 0.16 * joint) * (1.0 - 0.14 * seam);
    float cut_ = textureLod(uNoise, vec3(along * 3.1 + vs * 0.37, p.z * 0.45 + 0.2, 0.47), 0.0).b - 0.5;
    ra *= 1.0 + 0.45 * cut_;
    s.albedo = mix(s.albedo, ra, reveal);
    float fp = length(fwidth(p));
    n3 *= mix(0.4, 0.85, smoothstep(0.045, 0.012, fp));
    n4 *= 0.45 * smoothstep(0.018, 0.006, fp);
    s.n = normalize(mix(s.n, ng + (rk.n - ng) * mix(0.45, 0.9, smoothstep(0.045, 0.012, fp)) + n3 + n4 + vec3(0.0, 0.0, sign(zj) * joint * 0.25) + (group == 1 ? vec3(-sin(th), cos(th), 0.0) : vec3(0.0, 1.0, 0.0)) * cut_ * 0.6, reveal));
    s.ao *= 1.0 - reveal * (0.14 * joint + 0.1 * seam + 0.2 * smoothstep(0.25, 0.42, abs(p.z)));
    s.rough = mix(s.rough, 0.85, reveal);
  }
  vec4 sig = vec4(0.0);
  if (ng.z > 0.72 && p.z > 0.2){
    if (group == 1){
      vec2 q = p.xy - vec2(0.0, CY);
      float th = atan(q.y, q.x);
      float j = clamp(floor(th / (PI / 13.0)), 0.0, 12.0);
      float thc = (j + 0.5) * PI / 13.0;
      bool key = j == 6.0;
      float rm = key ? 2.47 : 2.43, size = key ? 0.4 : 0.3;
      vec2 uv = vec2(-(th - thc) * rm, length(q) - rm) / size;
      gRuneD = 0.12;
      sig = glyph(uv, int(j) + 300, key ? 1.98 : 1.42 + 0.085 * min(j, 12.0 - j));
      vec2 off = vec2(dot(v.xy, vec2(sin(thc), -cos(thc))), dot(v.xy, vec2(cos(thc), sin(thc)))) / max(v.z, 0.35) * 0.022 / size;
      sig.y = min(sig.y, glyph(uv - off, int(j) + 300, key ? 1.98 : 1.42 + 0.085 * min(j, 12.0 - j)).y * 1.2 + 0.04);
      if (j == 10.0 || j == 1.0) sig.yz *= 1.0 + 2.2 * uSurge;
    } else if (group == 2 && p.y < 1.92 && p.y > 0.3){
      float k = p.y < 0.8 ? 0.0 : (p.y < 1.35 ? 1.0 : 2.0);
      float yc = k < 0.5 ? 0.555 : (k < 1.5 ? 1.075 : 1.635);
      vec2 uv = vec2(p.x - sign(p.x) * 2.43, p.y - yc) / 0.34;
      gRuneD = 0.3;
      sig = glyph(uv, int(k) + (p.x > 0.0 ? 410 : 400), 1.05 + 0.13 * k);
      sig.y = min(sig.y, glyph(uv - v.xy / max(v.z, 0.35) * 0.022 / 0.34, int(k) + (p.x > 0.0 ? 410 : 400), 1.05 + 0.13 * k).y * 1.2 + 0.04);
    }
  }
  s.albedo *= 1.0 - 0.6 * sig.x;
  s.albedo *= 1.0 + 1.1 * max(sig.w, 0.0);
  float seed = fract(ign(gl_FragCoord.xy) + uNoiseFrame * 0.618034);
  float ao = mix(aoAt(p.xz), 1.0, smoothstep(0.0, 0.75, p.y));
  s.ao *= ao;
  if (uScorch[0].w > 0.0){ scorch(p); s.albedo *= 1.0 - 0.6 * gChar; }
  vec3 col = fxWorldLight(s, p, v, fxSunShadow(p, ng));
  col += s.albedo * uWAmbSky * 0.3 * s.ao * (0.6 + 0.4 * saturate(ng.z));
  float rimM = smoothstep(0.6, 0.08, saturate(dot(ng, v))) * saturate(dot(s.n, uWSunDir) * 1.4 + 0.15) * (1.0 - reveal) * (1.0 - smoothstep(0.35, 0.75, ng.y));
  if (rimM > 0.01) col += uWSunColor * 0.033 * rimM * fxSunShadow(p + ng * 0.05, ng) * (0.55 + 0.9 * c.r) * (1.0 - 0.72 * smoothstep(12.0, 18.0, length(p - uCamPos)));
  float farK = smoothstep(4.2, 8.5, length(p - vec3(0.0, CY, 0.0)));
  if (dot(uWorldLight, vec3(1.0)) > 0.004){
    float pv = portalVis(p + ng * 0.04, seed);
    vec3 pw = vec3(p.xy, mix(p.z, (p.z < 0.0 ? -1.0 : 1.0) * max(abs(p.z), 0.2), reveal));
    col += portalLight(pw, s.n, v, s.albedo, s.rough, 0.35 * (1.0 - reveal)) * pv * mix(1.0, s.ao, 0.6 + 0.4 * reveal) * (1.0 - 0.45 * farK);
    col += s.albedo * uWorldLight * 0.005 * reveal * s.ao * (0.35 + 1.3 * smoothstep(0.35, 0.65, b.r)) * exp(-abs(p.z) * 2.2) * smoothstep(0.3, 1.0, uRingR);
  }
  col *= mix(vec3(1.0), vec3(0.74, 0.85, 1.07) * mix(0.3, 1.0, exp(-max(abs(p.z) - 0.04, 0.0) * 3.6)) * (0.8 + 0.4 * smoothstep(0.34, 0.66, b.g * 0.6 + c.r * 0.4)),
             reveal * smoothstep(3.0, 16.0, uWorldLight.r));
  if ((group == 1 || group == 2) && uRingI > 0.0 && uRingR > 0.05){
    vec2 rq = p.xy - vec2(0.0, CY);
    float rr = length(rq), dr = max(rr - uRingR, 0.0), d2r = dr * dr + p.z * p.z * 1.6;
    float face = saturate(dot(s.n.xy, -rq / max(rr, 0.01)) * 0.8 + 0.3 + 0.15 * reveal);
    col += s.albedo * uRingCol * min(uRingI, 1.6) * 0.34 * face * (0.55 + 0.9 * smoothstep(0.35, 0.65, b.r)) / (1.0 + 6.0 * d2r) * mix(1.0, 0.55, reveal * uPortalI) *
           traced(mod(atan(rq.y, rq.x), TAU)) * s.ao * (1.0 - 0.6 * smoothstep(2.6, 3.2, rr));
  }
  col += s.albedo * vec3(7.6, 5.2, 3.3) * sunPool(p + ng * 0.004, s.n) * mix(1.0, s.ao, 0.35);
  col += poolBounce(p, s.n, s.albedo) * s.ao;
  col += s.albedo * uPoolL * 0.026 * s.ao * smoothstep(2.0, 2.5, abs(p.x)) * exp(-max(p.y - 0.2, 0.0) * 1.05) * exp(-max(abs(p.x) - 2.6, 0.0) * 0.6) * smoothstep(2.2, 0.8, abs(p.z)) * (group == 6 ? 0.4 : 1.0);
  col += ringLight(p, s.n, v, s.albedo, s.rough) * s.ao * 1.6;
  if (group == 9) col += s.albedo * uWorldLight * 0.006 * s.ao * saturate(0.65 - 0.5 * s.n.y) * exp(-max(p.y - 0.3, 0.0) * 0.6);
  if (group == 9 && uRingI > 0.0 && uRingR > 0.05){
    vec2 rq = p.xy - vec2(0.0, CY);
    vec3 Ld = vec3(rq / max(length(rq), 0.01) * uRingR, 0.0) - p;
    float d2r = dot(Ld, Ld);
    vec3 fn9 = normalize(mix(ng, s.n, 0.25));
    col += (s.albedo + 0.015) * uRingCol * min(uRingI, 1.6) * 0.3 * saturate((dot(fn9, Ld * inversesqrt(d2r + 1e-4)) + 0.6) / 1.6) / (0.3 + 2.5 * d2r);
    vec3 vr = normalize(p - uCamPos);
    float tg = -uCamPos.z / vr.z;
    if (tg > length(p - uCamPos)){
      vec2 gq = (uCamPos + vr * tg).xy - vec2(0.0, CY);
      col += uRingCol * min(uRingI, 1.6) * 0.2 * exp(-sq((length(gq) - uRingR) / 0.16)) * pow(1.0 - saturate(dot(ng, v)), 1.5) * traced(mod(atan(gq.y, gq.x), TAU));
    }
  }
  if (group == 13) col += s.albedo * (uWAmbSky * 0.4 * saturate(0.35 + 0.65 * ng.z + 0.3 * ng.y) + uPoolL * 0.012 * saturate(0.5 + 0.5 * ng.z)) * s.ao;
  if (uFlashL.b > 0.003) col += (flashLight(p + ng * 0.03, s.n, v, s.albedo, s.rough, seed) * hardShadow(p + ng * 0.03) * (1.0 - 0.45 * reveal) + flashStone(p, s.n, v, s.albedo, s.rough)) * s.ao;
  col += arcLight(p + ng * 0.01, s.n, v, s.albedo, s.rough) * mix(1.0, s.ao, 0.6);
  col += runeColor(sig.y) * 1.15 * (0.35 + 1.3 * c.a * b.r * 1.6) *
         (0.55 + 0.95 * smoothstep(0.4, 0.64, textureLod(uNoise, p * 1.7 + vec3(0.0, -uT * 0.55, uT * 0.11), 0.0).b));
  col += vec3(0.04, 0.36, 1.0) * sig.z * (s.albedo * 1.5 + 0.004);
  if (group < 3 || group == 10) col += runeLamp(p, s.n, s.albedo) * s.ao;
  float fr = length(p.xz - vec2(0.0, FZ));
  col += s.albedo * vec3(0.05, 0.3, 0.7) * exp(-p.y * 2.2) * exp(-abs(fr - 1.95) * 1.7) * igniteAt(1.0) * max(-ng.y + 0.6, 0.0) * 0.5;
  float thrown = uT - T_SNAP;
  if (group == 9 && thrown > 0.0 && thrown < 0.7){
    vec3 Lb = vec3(0.0, CY, 0.0) - p; float d2 = dot(Lb, Lb);
    col += (s.albedo + 0.01) * vec3(0.5, 0.95, 1.9) * exp(-thrown * 6.0) * (0.22 + 0.78 * saturate((dot(s.n, Lb) * inversesqrt(d2 + 1e-4) + 0.45) / 1.45)) / (0.3 + d2);
    aloft *= smoothstep(0.35, 0.7, thrown);
  }
  if (aloft > 0.0){
    col *= 1.0 - 0.5 * aloft;
    float l9 = dot(col, vec3(0.2126, 0.7152, 0.0722)); col /= 1.0 + 8.0 * max(l9 - 0.07, 0.0) * aloft;
  }
  o = vec4(fxAtmos(col, uCamPos, p), 1.0);
}`;

  const SAND_VS = () => `
#include <common>
#include <camera>
#include <noisetex>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
uniform float uT;
${PILE_GLSL}
${HEAP_GLSL}
out vec3 vWorld; out vec3 vN; out float vH;
void main(){
  float g = sandGrow(uT), rk = sandReach(uT), e = 0.012;
  vec2 xz = aPos.xz;
  float h = g > 0.0 ? sandHeap(xz, g, rk) : -1.0;
  vec3 n = vec3(0.0, 1.0, 0.0);
  if (h > -0.05)
    n = normalize(vec3(sandHeap(xz - vec2(e, 0.0), g, rk) - sandHeap(xz + vec2(e, 0.0), g, rk), 2.0 * e,
                       sandHeap(xz - vec2(0.0, e), g, rk) - sandHeap(xz + vec2(0.0, e), g, rk)));
  vec3 w = vec3(xz.x, max(h, -0.03), xz.y);
  vWorld = w; vN = n; vH = h;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const SAND_FS = `
#include <worldlight>
#include <noisetex>
${GATE}
${LIGHT}
${STONESHADOW}
uniform float uNoiseFrame;
${PILE_GLSL}
in vec3 vWorld; in vec3 vN; in float vH;
out vec4 o;
void main(){
  vec3 p = vWorld;
  float grain = textureLod(uNoise, vec3(p.xz * 5.3, 0.7), 0.0).a;
  float coarse = textureLod(uNoise, vec3(p.xz * 2.2, 0.35), 0.0).a;
  if (vH + (coarse - 0.5) * 0.02 + (grain - 0.5) * 0.012 < 0.0045 || p.y < 0.0004) discard;
  vec3 v = normalize(uCamPos - p);
  vec3 n = normalize(vN);
  n = normalize(n + (textureLod(uNoise, vec3(p.xz * 5.3 + 0.37, 0.2), 0.0).rgb - 0.5) * 0.55);
  vec3 alb = vec3(0.34, 0.232, 0.138) * (0.55 + 0.9 * grain);
  alb = mix(alb, vec3(0.13, 0.085, 0.055), 0.65 * smoothstep(0.68, 0.84, textureLod(uNoise, vec3(p.xz * 6.7, 0.91), 0.0).a));
  alb *= 0.84 + 0.32 * textureLod(uNoise, vec3(p.xz * 1.1, 0.47), 0.0).b;
  alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))) * vec3(1.14, 0.98, 0.78), 0.93 * smoothstep(7.45, 7.88, uT));
  alb *= 1.0 - 0.3 * smoothstep(7.45, 7.88, uT);
  vec2 rel = p.xz - vec2(-0.43, 0.24);
  float rr = length(rel), ang = atan(rel.y, rel.x + 1e-5);
  float tongue = textureLod(uNoise, vec3(cos(ang) * 2.9, sin(ang) * 2.9, rr * 1.3 - min(uT, 5.8) * 0.33), 0.0).b;
  alb *= 1.0 + 0.4 * (smoothstep(0.5, 0.62, tongue) - 0.4) * smoothstep(0.015, 0.08, vH) * smoothstep(0.02, 0.1, rr) * (1.0 - smoothstep(7.2, 7.9, uT));
  float ao = 0.55 + 0.45 * smoothstep(0.0, 0.05, vH);
  float near = mix(1.0, 0.72, smoothstep(0.02, 0.45, n.z));
  if (uScorch[0].w > 0.0){ scorch(p); alb *= 1.0 - 0.55 * gChar; }
  float singe = smoothstep(7.92, 8.02, uT) * smoothstep(1.2, 0.4, length((p.xz - vec2(-0.1, 0.3)) / vec2(1.2, 0.7)) +
                (textureLod(uNoise, vec3(p.xz * 2.3, 0.37), 0.0).b - 0.5) * 1.6);
  alb *= 1.0 - 0.4 * singe;
  Surface s = Surface(alb, n, 0.5, 0.95, ao, 0.0);
  float seed = fract(ign(gl_FragCoord.xy) + uNoiseFrame * 0.618034);
  vec3 col = fxWorldLight(s, p, v, fxSunShadow(p, n));
  float pv = 1.0;
  if (dot(uWorldLight, vec3(1.0)) > 0.004){
    pv = portalVis(p + n * 0.03, seed);
    col += portalLight(p, n, v, alb, 0.95, 0.0) * pv * ao * 0.37 * near * (0.45 + 0.85 * saturate(dot(n, normalize(vec3(-0.45, 0.55, -0.7)))));
  }
  float g = sandGrow(uT), rk = sandReach(uT), sh = 0.0;
  float h0 = max(sandCone(p.xz, g, rk), 0.0);
  for (int i = 1; i <= 6; i++){
    float d = 0.022 * float(i) + 0.003 * float(i * i);
    sh = max(sh, smoothstep(-0.006, 0.01, sandCone(p.xz + GSUN.xz * d, g, rk) - (h0 + GSUN.y * d)));
  }
  col += alb * vec3(3.6, 2.45, 1.55) * sunPool(p + n * 0.004, n) * (1.0 - 0.85 * sh);
  col += poolBounce(p, n, alb) * ao * near;
  col += ringLight(p + n * 0.012, n, v, alb, 0.95) * ao * 0.55 * near;
  if (uFlashL.b > 0.003) col += flashLight(p + n * 0.02, n, v, alb, 0.95, seed) * hardShadow(p + n * 0.02) * ao;
  col += arcLight(p + n * 0.012, n, v, alb, 0.95) * ao;
  float rim = pow(1.0 - saturate(dot(n, v)), 3.0) * saturate(0.45 - n.z);
  col += alb * vec3(3.4, 2.4, 1.5) * 0.3 * uPortalI * rim * pv * (0.5 + grain);
  float glint = smoothstep(0.85, 0.93, grain) * smoothstep(0.55, 0.75, textureLod(uNoise, vec3(p.xz * 1.7 + uT * 0.05, 0.21), 0.0).b);
  col += vec3(1.2, 0.85, 0.5) * glint * uPortalI * smoothstep(0.02, 0.08, vH) * 0.3;
  float hot = smoothstep(7.93, 8.05, uT) * exp(-max(uT - 8.0, 0.0) * 4.0) * (1.0 - smoothstep(8.22, 8.42, uT));
  if (hot > 0.01){
    col += vec3(1.0, 0.34, 0.06) * emberDots(p.xz, 0.11, 0.92, uT) * hot * (0.4 + singe) * 5.0;
  }
  o = vec4(fxAtmos(col, uCamPos, p), 1.0);
}`;

  const LEAF_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aXform;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aTint;
out vec3 vWorld; out vec3 vN; out vec3 vLocal; flat out vec4 vTint;
uniform float uFly;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 a = aPos, an = aNormal;
  if (uFly > 0.5){
    float h2 = fract(aTint.w * 57.3), fold = (0.3 + 0.75 * h2) * sign(a.y), bk = 9.0 + 8.0 * fract(aTint.w * 91.7);
    a.z += abs(a.y) * (0.3 + 0.75 * h2) - 0.07 + 0.06 * sin(a.x * bk + aTint.w * 40.0);
    float dx = 0.06 * bk * cos(aPos.x * bk + aTint.w * 40.0);
    an = normalize(an - vec3(dx, fold, 0.0) * an.z);
  }
  if (aTint.w < 1.5){
    float h1 = fract(aTint.w * 13.7) - 0.5, tw = (fract(aTint.w * 29.1) - 0.5) * 1.5 * a.x;
    a.z += h1 * 0.85 * a.x * a.x;
    mat2 R = mat2(cos(tw), sin(tw), -sin(tw), cos(tw));
    a.yz = R * a.yz; an.yz = R * an.yz;
    an = normalize(an - vec3(h1 * 1.7 * a.x * an.z, 0.0, 0.0));
  }
  vec3 w = qrot(aQuat, a * aXform.w) + aXform.xyz;
  vWorld = w; vN = qrot(aQuat, an); vLocal = aPos; vTint = aTint;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const LEAF_FS = `
#include <worldlight>
#include <noisetex>
${GATE}
${RUNES}
${LIGHT}
${STONESHADOW}
uniform float uNoiseFrame, uFly;
in vec3 vWorld; in vec3 vN; in vec3 vLocal; flat in vec4 vTint;
out vec4 o;
void main(){
  vec3 p = vWorld, v = normalize(uCamPos - p);
  vec3 n = normalize(vN);
  float back = step(dot(n, v), 0.0);
  n *= 1.0 - 2.0 * back;
  float mid = smoothstep(0.024, 0.004, abs(vLocal.y)) * (1.0 - 0.5 * uFly);
  float vq = (vLocal.x - abs(vLocal.y) * 0.85) * 6.0;
  float vein = smoothstep(0.09, 0.02, abs(fract(vq) - 0.5)) * smoothstep(0.015, 0.06, abs(vLocal.y)) * smoothstep(0.3, 0.12, fwidth(vq)) * (1.0 - uFly);
  float fw = length(fwidth(vLocal.xy));
  float m = mix(textureLod(uNoise, vec3(vLocal.xy * 1.3, vTint.w), 0.0).r, 0.74, smoothstep(0.05, 0.14, fw));
  float spot = textureLod(uNoise, vec3(vLocal.xy * 4.7, vTint.w + 0.37), 0.0).b * smoothstep(0.07, 0.025, fw);
  float matte0 = step(1.5, vTint.w);
  vec3 alb = vTint.rgb * (0.55 + 0.9 * m);
  alb = mix(alb, alb * vec3(1.55, 1.12, 0.45), smoothstep(0.13, 0.27, abs(vLocal.y)) * smoothstep(0.5, 0.75, m) * 0.7);
  alb *= 1.0 - 0.55 * smoothstep(0.68, 0.78, spot);
  alb = mix(alb, vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.15, 1.3, 1.05), back * 0.5) * (1.0 + 0.25 * back);
  alb *= 1.0 + (0.5 * mid + 0.22 * vein) * (1.0 - 0.3 * back);
  float blot = 0.5 + 0.5 * sin(vLocal.x * 7.0 + vTint.w * 30.0 + sign(vLocal.y) * 1.9) * cos(vLocal.y * 9.0 + vTint.w * 50.0);
  alb *= mix(1.0, 0.45 + 0.85 * blot, uFly * (1.0 - matte0) * smoothstep(0.13, 0.05, fw));
  float seed = fract(ign(gl_FragCoord.xy) + uNoiseFrame * 0.618034);
  float ao = mix(aoAt(p.xz), 1.0, smoothstep(0.0, 0.4, p.y));
  float matte = matte0;
  alb = mix(alb, alb * vec3(0.55, 0.6, 0.7), uFly * (1.0 - matte) * smoothstep(0.12, 0.6, p.y));
  Surface s = Surface(alb, n, mix(mix(0.56, 0.82, back), 0.97, matte), 0.34, ao, 0.0);
  float shadow = fxSunShadow(p, n);
  vec3 col = max(fxWorldLight(s, p, v, shadow), alb * uWAmbSky * 0.2)
           + alb * vec3(0.8, 1.15, 0.7) * uWSunColor * 0.05 * saturate(-dot(n, uWSunDir)) * (0.35 + 0.65 * shadow);
  col += alb * uWSunColor * 0.12 * pow(saturate(dot(-v, uWSunDir)), 2.0);
  if (dot(uWorldLight, vec3(1.0)) > 0.004){
    float pv = portalVis(p + vec3(0.0, 0.02, 0.0), seed);
    col += portalLight(p, n, v, alb, 0.62, 0.1) * pv;
    float back = gDiscLen > 1e-4 ? clippedFF(-dot(n, gDiscDir), gDiscLen) : 0.0;
    col += alb * min(alb * 9.0, vec3(1.0)) * uWorldLight * back * (0.22 + 0.55 * uFly * smoothstep(0.08, 0.35, p.y)) * pv;
  }
  col += alb * vec3(7.6, 5.0, 2.9) * sunPool(p, n) * mix(1.0, ao, 0.35) * mix(1.0, 0.6, matte) * mix(1.0, 0.4, uFly * smoothstep(0.08, 0.3, p.y));
  col += poolBounce(p, n, alb) * ao;
  col += ringLight(p, n, v, alb, 0.5);
  if (uFlashL.b > 0.003) col += flashLight(p, n, v, alb, 0.5, seed) * hardShadow(p);
  col += arcLight(p, n, v, alb, 0.5);
  if (uOpen > 0.0 && uRingR > 0.05 && uCamPos.z > p.z + 0.01){
    vec3 q = uCamPos + (p - uCamPos) * (uCamPos.z / (uCamPos.z - p.z));
    float k = min(uOpen, 1.0) * smoothstep(1.0, 0.84, length(q.xy - vec2(0.0, CY)) / uRingR);
    col = mix(col, alb * vec3(0.05, 0.07, 0.12) + alb * min(alb * 9.0, vec3(1.0)) * vec3(2.2, 1.45, 0.78) * uPortalI * 0.5, k);
  }
  float night = uFly * max(smoothstep(7.95, 8.25, uT), 1.0 - smoothstep(1.9, 2.3, uT));
  col = mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.14, 0.96, 0.74), 0.45 * (uFly - night) * smoothstep(0.1, 0.4, p.y));
  col *= mix(1.0, min(1.0, 0.04 / max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1e-4)), night);
  col = mix(col, max(col, mix(vec3(0.01, 0.022, 0.046), vec3(0.022, 0.05, 0.1), smoothstep(0.4, 1.3, p.y)) + alb * vec3(0.07, 0.1, 0.13)), night);
  float lum_ = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col /= 1.0 + 3.5 * max(lum_ - 0.1, 0.0) * uFly * smoothstep(0.08, 0.3, p.y);
  o = vec4(fxAtmos(col, uCamPos, p), 0.3);
}`;

  const RIM = `
#include <common>
#include <noisetex>
#include <scenedepth>
#include <sdf>
${GATE}
${TEAR}
${FLAKE}
uniform float uFrame, uSpinS;
uniform vec2 uCScreen;
out vec4 o;

vec2 cometLayer(float m, float r, float d, float px, vec4 L, float wid, uint id){
  float dA = TAU / L.x;
  float cell = floor(m / dA);
  float I = 0.0, hot = 0.0;
  for (int k = 0; k < 3; k++){
    float c = cell + float(k);
    vec4 h = hashI4(uvec4(uint(mod(c, L.x)), id, 4177u, 29u));
    if (h.z < 0.42) continue;
    float sb = ((c + h.x) * dA - m) * r;
    if (sb < -0.07 || sb > 2.0 * dA * r) continue;
    float len = L.w * (0.35 + 1.5 * h.y * h.y);
    float env = sb < 0.0 ? exp(sb / 0.018) : exp(-sb / len) * smoothstep(2.0 * dA * r, 1.1 * dA * r, sb);
    float w = wid * (0.55 + 0.9 * fract(h.w * 13.7)) * (1.0 + 0.6 * max(sb, 0.0) / len);
    float wa = max(w, 0.95 * px);
    float x = d - (L.y + (h.w - 0.5) * 0.026 - L.z * clamp(sb, 0.0, 1.2));
    float g = exp(-sq(x / wa)) * (w / wa) * env;
    float z2 = h.z * h.z;
    float b = 0.06 + 2.7 * z2 * z2;
    I += g * b;
    hot += g * b * exp(-max(sb, 0.0) / 0.11) * smoothstep(0.55, 0.8, h.z);
  }
  return vec2(I, hot);
}

${PILE_GLSL}
float gustG(float t){
  return smoothstep(3.55, 3.8, t) * (1.0 - smoothstep(4.98, 5.3, t)) + 0.65 * smoothstep(5.2, 5.34, t) * (1.0 - smoothstep(5.45, 5.7, t)) +
         0.3 * smoothstep(3.65, 3.95, t) * (1.0 - smoothstep(6.95, 7.2, t));
}
float stream(float x, float tau, float xc, float w0, float a){
  float w = w0 * (1.0 + 7.0 * tau);
  return a * exp(-sq((x - xc) / w)) * pow(w0 / w, 0.45);
}
float spillAmt(){
  return max(gustG(uT), max(gustG(uT - 0.3) * 0.75, gustG(uT - 0.7) * 0.4)) * smoothstep(0.02, 0.4, uPortalI) * (1.0 - smoothstep(0.0, 0.2, uColl));
}
float spillAt(float x){
  return saturate(stream(x, 0.03, -0.43, 0.15, 1.0) + stream(x, 0.03, -0.3, 0.05, 0.6) + stream(x, 0.03, -0.02, 0.07, 0.75) +
                  stream(x, 0.03, -0.82, 0.035, 0.6));
}
void sandVeil(vec3 ro, vec3 rd, float sd, inout vec3 col, inout float alpha){
  float amt = spillAmt();
  float strip = smoothstep(7.95, 8.1, uT) * (1.0 - smoothstep(8.4, 8.62, uT));
  if (amt <= 0.004 && strip <= 0.0) return;
  float g = sandGrow(uT), sl = sandReach(uT);
  const float V = 1.3;
  if (amt > 0.004 && rd.z < -1e-3){
    float tc = -ro.z / rd.z;
    vec3 p = ro + rd * tc;
    if (tc > 0.0 && tc < sd + 0.05 && p.x > -1.1 && p.x < 0.45){
      float Ra = ringRadiusAt(-PI * 0.5 + p.x / 1.9);
      float h = p.y - (CY - sqrt(max(Ra * Ra - p.x * p.x, 0.0)));
      float env = stream(p.x, 0.02, -0.43, 0.12, 1.0) + stream(p.x, 0.02, -0.03, 0.05, 0.7) + stream(p.x, 0.02, -0.82, 0.03, 0.5);
      float n = textureLod(uNoise, vec3(p.x * 4.0, uT * 0.9, 0.43), 0.0).b - 0.5;
      float top = 0.034 * saturate(env) * (1.0 + 0.8 * n) * min(amt, 1.0);
      float g3 = textureLod(uNoise, vec3(p.x * 21.0, h * 30.0 + uT * 4.0, 0.19), 0.0).a;
      float cov = smoothstep(top, top * 0.3, h + (g3 - 0.5) * 0.008) * smoothstep(-0.035, -0.008, h) * smoothstep(0.08, 0.4, env) * smoothstep(0.02, 0.4, amt);
      if (cov > 0.0){
        vec3 lit = vec3(0.07, 0.08, 0.13) + vec3(1.8, 1.3, 0.88) * uPortalI * (0.5 + 0.35 * smoothstep(0.0, top, h) + 0.3 * smoothstep(0.66, 0.84, g3));
        col = mix(col, vec3(0.42, 0.295, 0.19) * (0.9 + 0.2 * g3) * lit, cov * 0.92);
        alpha = alpha + (1.0 - alpha) * cov * 0.92;
      }
    }
  }
  if (amt > 0.004 && rd.z < -1e-3){
    float xm = clamp(ro.x + rd.x * (0.15 - ro.z) / rd.z, -1.3, 1.0);
    float Ra = ringRadiusAt(-PI * 0.5 + xm / 1.9);
    float lip = CY - sqrt(max(Ra * Ra - xm * xm, 0.0));
    float A = 4.9 / (V * V), B = 0.1 / V;
    float a2 = A * rd.z * rd.z, a1 = rd.y + B * rd.z + 2.0 * A * ro.z * rd.z, a0 = ro.y - lip - 0.012 + B * ro.z + A * ro.z * ro.z;
    float disc = a1 * a1 - 4.0 * a2 * a0;
    if (disc > 0.0 && a2 > 1e-6){
      float root = sqrt(disc);
      for (int k = 1; k >= 0; k--){
        float tc = (-a1 + (k == 0 ? -root : root)) / (2.0 * a2);
        if (tc <= 0.0 || tc >= sd) continue;
        vec3 p = ro + rd * tc;
        if (p.z < -0.03 || p.z > 0.62 || p.x < -1.12 || p.x > 0.5) continue;
        float surf = max(sandCone(p.xz, g, sl), 0.0);
        if (p.y < surf - 0.006) continue;
        float tau = max(p.z, 0.0) / V;
        float fall = tau - uT;
        float low = smoothstep(0.01, 0.11, tau);
        float sway = textureLod(uNoise, vec3(p.x * 1.3, fall * 1.6, 0.29), 0.0).b - 0.5;
        float edge = textureLod(uNoise, vec3(p.x * 4.0, fall * 6.0, 0.53), 0.0).b - 0.5;
        float x = p.x + (sway * 0.035 + edge * 0.03) * low;
        float body = mix(spillAt(x) * 1.15, stream(x, tau, -0.43, 0.11, 1.1) + stream(x, tau, -0.03, 0.04, 0.5) +
                         stream(x, tau, -0.82, 0.024, 0.32), low);
        if (body < 0.02) continue;
        float n1 = textureLod(uNoise, vec3(x * 5.5, fall * 3.0, 0.37), 0.0).b;
        float n2 = textureLod(uNoise, vec3(x * 17.0 + 0.5, fall * 9.0, 0.71), 0.0).a;
        float clumps = smoothstep(0.3, 0.7, n1 + (n2 - 0.5) * 0.18);
        float dens = sqrt(min(amt, 1.0)) * body * (0.84 + 0.32 * clumps) * (1.0 + 1.5 * (1.0 - low)) *
                     smoothstep(-0.03, 0.01, p.z) * smoothstep(-0.006, 0.016, p.y - surf);
        float a_ = (1.0 - exp(-dens * 2.6 * (0.4 + 0.6 * amt))) * 0.96;
        float thin = 1.0 - saturate(body * 1.2 - 0.2);
        vec3 lit = vec3(0.07, 0.08, 0.13) + vec3(1.8, 1.3, 0.88) * uPortalI * (0.4 + 0.34 * thin + 0.3 * smoothstep(0.68, 0.86, n2) + 0.16 * clumps);
        lit += uRingCol * 0.09 * exp(-abs(length(p.xy - vec2(0.0, CY)) - uRingR) * 14.0) * exp(-max(p.z, 0.0) * 9.0);
        vec3 sandC = vec3(0.42, 0.295, 0.19) * (0.9 + 0.2 * n2) * (0.92 + 0.16 * clumps);
        col = col * (1.0 - a_ * mix(0.97, 0.76, low)) + sandC * lit * a_;
        alpha = alpha * (1.0 - a_) + a_;
      }
    }
  }
  vec2 bx = boxHit(ro, rd, vec3(-2.0, 0.0, -0.02), vec3(1.85, 0.6, 2.4));
  float t0 = max(bx.x, 0.0), t1 = min(bx.y, sd);
  if (t1 <= t0) return;
  float ds = (t1 - t0) / 14.0;
  float s = t0 + ds * fract(ign(gl_FragCoord.xy) + uFrame * 0.618034);
  float tr = 1.0; vec3 acc = vec3(0.0);
  float front = mix(0.1, 1.9, smoothstep(7.93, 8.3, uT));
  for (int i = 0; i < 14; i++, s += ds){
    vec3 p = ro + rd * s;
    float surf = max(sandCone(p.xz, g, sl), 0.0), h = p.y - surf;
    if (h < -0.02) break;
    float hh = max(h, 0.0);
    float land = amt * (exp(-sq((p.x + 0.43) / 0.2) - sq((p.z - 0.3) / 0.15)) + 0.6 * exp(-sq((p.x + 0.03) / 0.12) - sq((p.z - 0.33) / 0.13)) +
                        0.4 * exp(-sq((p.x + 0.83) / 0.09) - sq((p.z - 0.33) / 0.12))) * exp(-hh / 0.045);
    float wisp = strip > 0.0 ? exp(-hh / 0.085) * exp(-sq((p.x + 0.1) / 0.85)) * exp(-sq((p.z - front) / 0.32)) : 0.0;
    float low = land * 0.85 + wisp * strip * 2.6;
    if (low < 0.01) continue;
    vec2 out_ = p.xz - vec2(-0.32, 0.3);
    vec3 q = vec3(p.x * 3.4, p.y * 6.0 - uT * 0.5, p.z * 3.4) - vec3(normalize(out_ + 1e-4).x, 0.0, normalize(out_ + 1e-4).y) * uT * 1.6;
    float n1 = textureLod(uNoise, q, 0.0).b;
    float n2 = textureLod(uNoise, q * 2.7 + 0.31, 0.0).a;
    float dens = low * smoothstep(0.42, 0.72, n1 + (n2 - 0.5) * 0.45);
    if (dens <= 0.001) continue;
    vec3 lit = vec3(0.05, 0.07, 0.12) + vec3(1.55, 1.05, 0.58) * uPortalI * (0.3 + 0.55 * smoothstep(0.55, 0.76, n2));
    lit += uRingCol * 0.05 * exp(-abs(length(p.xy - vec2(0.0, CY)) - uRingR) * 9.0) * exp(-abs(p.z) * 5.0);
    lit = mix(lit, vec3(0.2, 0.23, 0.3), saturate(wisp * strip * 6.0));
    lit += uFlashL * 0.04;
    float a_ = 1.0 - exp(-dens * ds * 1.4);
    acc += tr * a_ * mix(vec3(0.48, 0.35, 0.21), vec3(0.3, 0.28, 0.25), smoothstep(7.9, 8.04, uT)) * lit;
    tr *= 1.0 - a_;
  }
  col = col * tr + acc;
  alpha = alpha * tr + (1.0 - tr);
}

vec3 membrane(vec3 ro, vec3 rd, vec2 q, float r, float E){
  vec3 c = vec3(0.002, 0.008, 0.045) * (0.15 + 0.5 * pow(r, 4.0)) * E;
  float hotT = smoothstep(2.36, 2.58, uT);
  for (int k = 2; k >= 0; k--){
    float fk = float(k), depth = k == 0 ? 0.25 : (k == 1 ? 1.6 : 5.0);
    vec2 qd = ro.xy + rd.xy * ((-depth - ro.z) / rd.z) - vec2(0.0, CY);
    qd += vec2(0.13, -0.09) * depth;
    vec3 st = curlT(vec3(qd * 0.17 + 0.27 * fk + vec2(0.71, 0.29), uT * 0.1 + 0.31 * fk));
    qd += st.xy * 0.34;
    qd += curlT(vec3(qd * 0.45 + 0.71, uT * 0.16 + 0.13 * fk)).xy * 0.13;
    float rl = length(qd) / (uRingR * (1.0 - 0.08 * fk));
    if (rl > 1.25) continue;
    float lr = log(max(rl, 0.04));
    float phi = atan(qd.y, qd.x) - uSpin * 0.08 - (1.5 + 0.35 * fk) * lr;
    float arms = k == 1 ? 4.0 : 3.0, cs = cos(phi), sn = sin(phi);
    float wid = textureLod(uNoise, vec3(cs * 0.8 + 0.3 * fk, sn * 0.8, lr * 0.2 + uT * 0.2), 0.0).b;
    float turn = arms * phi + st.z * 2.4 + 2.1 * fk;
    float wave = clamp(0.5 + 0.5 * cos(turn), 1e-4, 1.0);
    float armK = 0.3 + 1.1 * hashI3(ivec3(int(mod(floor(turn / TAU + 0.5), arms)), k, 5)).x;
    float arm = pow(wave, mix(1.15, 2.9, smoothstep(0.38, 0.62, wid))) * armK;
    float body = textureLod(uNoise, vec3(cs * 0.5, sn * 0.5, lr * 0.38 + uT * 0.35 + 0.37 * fk), 0.0).b;
    float env = smoothstep(0.1, 0.62, rl) * smoothstep(1.2, 0.93, rl);
    vec3 ac = k == 0 ? vec3(0.055, 0.2, 0.82) : (k == 1 ? vec3(0.06, 0.12, 0.66) : vec3(0.07, 0.055, 0.44));
    c *= 1.0 - 0.45 * min(arm, 1.0) * env * (k < 2 ? 1.0 : 0.0);
    float run = textureLod(uNoise, vec3(cs * 1.5, sn * 1.5, lr * 0.55 + uT * 0.6 + 0.23 * fk), 0.0).b;
    float cloud = textureLod(uNoise, vec3(qd * 0.9, uT * 0.25 + 0.37 * fk), 0.0).b;
    float wisp = textureLod(uNoise, vec3(qd * 2.7 + vec2(0.3, 0.0), uT * 0.22 + 0.17 * fk), 0.0).b;
    float den = run * 0.36 + cloud * 0.4 + wisp * 0.24;
    c += ac * arm * smoothstep(0.3, 0.7, body) * env * (1.15 - 0.2 * fk) * E * (0.1 + 1.45 * smoothstep(0.35, 0.71, den));
    c += vec3(0.24, 0.52, 1.0) * sq(min(arm, 1.2)) * smoothstep(0.5, 0.72, den) * smoothstep(0.36, 0.62, body) * env * (0.9 - 0.2 * fk) * E * 0.52 * hotT;
  }
  return c * (0.16 + 0.84 * smoothstep(0.05, 0.6, r));
}

void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float sd = sceneDistance(uv);
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float jit = fract(ign(gl_FragCoord.xy) + uFrame * 0.618034);
  float E = min(uRingI, 1.8);
  float tp = abs(rd.z) > 1e-4 ? -ro.z / rd.z : -1.0;
  vec2 qp = ro.xy + rd.xy * tp - vec2(0.0, CY);
  vec2 fw = fwidth(qp);
  float bw = clamp((fw.x + fw.y) * 2.5, 0.01, 0.06);
  if (uRingR > 0.02 && uRingI > 0.0 && uT < T_SHATTERED + 0.6){
    if (tp > 0.0 && tp < sd + 0.05){
      vec2 q = qp;
      float len = length(q), a = atan(q.y, q.x), r = len / ringRadiusAt(a);
      if (r < 1.02){
        vec4 A = tearA(tearUV(q));
        vec4 B = textureLod(uTearB, tearUV(q), 0.0);
        bool torn = tornAt(q);
        float charge = smoothstep(T_RING + 0.12, T_RING + 0.5, uT);
        float nf = textureLod(uNoise, vec3(q * 1.1, 0.41), 0.0).b - 0.5;
        float aFrac = mod(a - TRACE_A0, TAU) / TAU;
        float aGap = aFrac <= uTrace ? 0.0 : min(aFrac - uTrace, 1.0 - aFrac);
        float ahead = smoothstep(0.0, 0.05, aGap);
        float tear = textureLod(uNoise, vec3(q * 1.9 + vec2(0.19, 0.0), 0.77), 0.0).b - 0.5;
        float nearK = mix(0.6, 1.0, smoothstep(0.1, 0.8, r));
        float struckA = uTrace >= 1.0 ? 1.0 : smoothstep(0.07, 0.0, (aGap + (nf * 0.1 + tear * 0.12) * ahead) * nearK) * smoothstep(0.075, 0.035, aGap * nearK);
        float mid_ = smoothstep(0.72, 0.2, r + nf * 0.63) * smoothstep(0.2, 0.04, aGap * TAU * r + nf * 0.14 + tear * 0.1 * ahead);
        float lag = (1.0 - r) * max(1.0 + 2.0 * dot(q, vec2(-0.178, 0.984)) / uRingR, 0.0);
        float form = smoothstep(0.0, 0.3, (uT - 2.08) * 3.4 - lag * 0.9 - nf * mix(0.25, 0.9, smoothstep(0.2, 0.62, r)) - 0.02) * charge * mix(mid_, 1.0, struckA);
        float ln = textureLod(uNoise, vec3(q * 2.3, uT * 1.4), 0.0).b;
        vec3 hotC = mix(vec3(0.12, 0.3, 1.0), vec3(0.7, 0.93, 1.0), smoothstep(0.45, 0.62, ln));
        float grown = smoothstep(0.0, 0.18, (uT - 2.4) * 6.6 - A.g);
        vec2 qj = q + (textureLod(uNoise, vec3(q * 4.3, 0.23), 0.0).rb - 0.5) * 0.034;
        vec4 Aj = tearA(tearUV(qj));
        float patchy = smoothstep(0.38, 0.62, textureLod(uNoise, vec3(q * 4.7, 0.87), 0.0).b);
        float hit = length(q - vec2(IMPACT_X, IMPACT_Y)), atHit = smoothstep(0.09, 0.27, hit);
        float crk = (0.55 * exp(-Aj.r / (Aj.b * 0.16 + 0.0044)) * smoothstep(0.0, 0.0022, Aj.b) + 0.03 * exp(-Aj.r / 0.03)) * grown *
                    mix(0.3, 1.0, smoothstep(0.04, 0.45, hit + nf * 0.3)) * (0.18 + 0.82 * patchy) * atHit;
        float lipFade = 1.0 - smoothstep(T_SHATTERED - 0.25, T_SHATTERED + 0.05, uT);
        float inner = smoothstep(1.02, 0.93, r);
        float cling = 0.0;
        if (uOpen > 0.0 && uT < 3.75 && B.a <= 0.0 && len <= uRingR)
          cling = (1.0 - smoothstep(-0.07, 0.0, B.a)) * smoothstep(0.0, 0.2, r - 0.8 - 1.3 * max(uT - B.g, 0.0) + (textureLod(uNoise, vec3(q * 0.7 + 0.43, uT * 0.4), 0.0).b - 0.5) * 0.6) * smoothstep(0.28, 0.1, uT - B.g);
        float thick = smoothstep(0.0, 1.0, (uT - 2.33) / 0.13 - 0.65 * (1.0 + dot(q, vec2(-0.178, 0.984)) / uRingR)) * smoothstep(3.08, 2.88, uT);
        if (!torn && form > 0.0){
          float left = B.g - uT;
          float thin = 1.0;
          if (uOpen > 0.0 && left < 0.14)
            thin = max(cling, smoothstep(0.0, 0.05, left + 0.07 * (textureLod(uNoise, vec3(q * 1.6 + 0.19, uT * 0.9), 0.0).b - 0.65 + 0.5 * (textureLod(uNoise, vec3(q * 4.3 + 0.5, uT * 1.3), 0.0).b - 0.5))));
          alpha = form * smoothstep(0.05, 0.9, form) * inner * thin * (uOpen > 0.0 ? mix(1.0, 0.93, smoothstep(0.1, 0.16, left) * smoothstep(2.7, 2.65, uT)) : 0.93);
          vec3 skin = membrane(ro, rd, q, r, E);
          alpha *= mix(min(dot(skin, vec3(0.2126, 0.7152, 0.0722)) * 3.0, 1.0), 1.0, thick);
          col += skin * form * thin;
          col += vec3(0.2, 0.55, 1.0) * crk * (0.8 + 0.9 * exp(-max(uT - 2.45, 0.0) * 6.0)) * form * inner * (0.5 + 1.1 * smoothstep(0.35, 0.72, ln));
        }
        if (torn && cling > 0.0){
          vec3 skin = membrane(ro, rd, q, r, E);
          float a_ = 0.93 * cling * inner * mix(min(dot(skin, vec3(0.2126, 0.7152, 0.0722)) * 3.0, 1.0), 1.0, thick);
          col = col * (1.0 - a_) + skin * cling;
          alpha = alpha * (1.0 - a_) + a_;
        }
        float since = uT - B.g;
        float passing = uOpen > 0.0 ? (since < 0.0 ? exp(since / 0.018) : exp(-since / 0.04)) : 0.0;
        float wide = 1.0 + 2.2 * saturate(since / 0.15);
        col += hotC * ((exp(-A.r / (0.014 * wide)) * 0.34 + exp(-A.r / (0.05 * wide)) * 0.07) * passing * smoothstep(0.0, 0.002, A.b) * (0.12 + 1.4 * smoothstep(0.5, 0.74, ln)) / sqrt(wide) +
                       0.2 * exp(-abs(since + 0.03) / 0.009) * smoothstep(0.46, 0.68, ln)) * (0.15 + 0.85 * patchy) * lipFade * inner * step(0.001, uOpen) * atHit;
        if (torn)
          col += hotC * crk * exp(-max(uT - B.g, 0.0) * 30.0) * inner;
        vec2 gq = rot2(0.7) * (q - vec2(IMPACT_X, IMPACT_Y)) + (textureLod(uNoise, vec3(q * 2.5, uT * 3.0), 0.0).gb - 0.5) * 0.07;
        col += vec3(0.7, 0.9, 1.0) * exp(-length(gq * vec2(0.5, 1.8)) * 38.0) * 3.0 * smoothstep(2.45, 2.53, uT) * exp(-max(uT - 2.36, 0.0) * 9.0) * form;
      }
    }
  }
  if (uFlakeN > 0 && flakesNear(ro, rd)){
    for (int i = 0; i < uFlakeN; i++){
      vec3 nrm; vec2 qs; float u, th; int k;
      if (!flakeHit(i, ro, rd, nrm, qs, u, th, k) || th > sd + 0.05) continue;
      vec4 Bs = textureLod(uTearB, tearUV(qs), 0.0);
      if (int(Bs.r + 0.5) != k) continue;
      float held = flakeHeld(qs, k);
      if (held <= 0.0) continue;
      vec4 As = tearA(tearUV(qs));
      vec3 ch = chipCell(qs + (textureLod(uNoise, vec3(qs * 4.0, 0.21), 0.0).rg - 0.5) * 0.2 + (textureLod(uNoise, vec3(qs * 13.0, 0.63), 0.0).rg - 0.5) * 0.08, 4.6);
      float gap = smoothstep(0.02, 0.7, u) * 0.022;
      if (ch.x < gap || chipHash(ch.yz * 31.7 + float(k)).y < smoothstep(0.3, 1.0, u)) continue;
      float facing = abs(dot(nrm, rd));
      float fres = pow(max(1.0 - facing, 0.0), 4.0);
      vec3 rr = reflect(rd, normalize(nrm + vec3(textureLod(uNoise, vec3(qs * 3.3, float(k) * 0.13), 0.0).rg - 0.5, 0.0) * 0.45));
      vec3 hp = ro + rd * th;
      float gm = pow(max(dot(rr, uMoonDir), 0.0), 220.0);
      vec3 toG = normalize(vec3(0.0, CY, -0.001) - hp);
      float gr = pow(max(dot(rr, toG), 0.0), 40.0);
      float fade = 1.0 - smoothstep(0.75, 1.0, u);
      float edge = exp(-As.r / 0.0045) * smoothstep(0.42, 0.66, textureLod(uNoise, vec3(qs * 3.7 + 0.53, float(k) * 0.19), 0.0).b);
      float lit = smoothstep(0.46, 0.66, textureLod(uNoise, vec3(qs * 8.0, float(k) * 0.071 + 0.4), 0.0).r);
      float facet = smoothstep(0.52, 0.66, textureLod(uNoise, vec3(dot(qs, vec2(5.5, 3.0)), dot(qs, vec2(-0.7, 1.3)), float(k) * 0.31), 0.0).b);
      col += (uMoonCol * gm * 1.1 * facet + uRingCol * gr * (0.04 + 0.26 * facet) + vec3(0.2, 0.42, 1.0) * (edge * (0.02 + 1.7 * fres) * lit * 0.9 + exp(-(ch.x - gap) / 0.003) * fres * 0.4)) * fade * held;
      col += vec3(0.3, 0.62, 1.0) * edge * (0.05 + 0.8 * lit) * exp(-max(uT - uShard[k].z, 0.0) * 7.0) * 0.8 * fade * held *
             (0.12 + 0.88 * smoothstep(0.2, 0.65, length(qs - vec2(IMPACT_X, IMPACT_Y))));
    }
  }
  if (uRingR > 0.02 && uRingI > 0.0 && abs(rd.z) > 1e-4){
    vec3 ring = vec3(0.0);
    float cover = 0.0;
    if (tp > 0.0 && tp < sd + 0.12){
      vec2 q = qp;
      float r = length(q), a = atan(q.y, q.x);
      float Ra = ringRadiusAt(a);
      float dr = r - Ra;
      if (dr > -0.5 && dr < 0.62){
        vec3 hp = headParts(a);
        float tr0 = traced(a), th0 = min(traceHead(a), 1.0);
        float knot = min(hp.x * tr0 + 0.5 * th0, 1.15), tail = min(hp.y * tr0 + 0.4 * th0, 1.2);
        float on = max(tr0, th0);
        float px = clamp(max(fw.x, fw.y), 0.004, 0.03);
        float fail = uColl > 0.0 ? 1.0 - 0.5 * smoothstep(0.1, 0.9, uColl) : 1.0;
        float ph = a - uSpin * 0.6;
        vec2 cph = vec2(cos(ph), sin(ph));
        float w1 = textureLod(uNoise, vec3(cph * 0.8, uT * 0.4), 0.0).b - 0.5;
        float w2 = textureLod(uNoise, vec3(cph * 2.2 + 0.37, uT * 0.65), 0.0).b - 0.5;
        float w3 = textureLod(uNoise, vec3(cph * 6.3 + 0.19, uT * 1.3 + 0.57), 0.0).b - 0.5;
        float d = dr - w1 * 0.095 - w2 * 0.05 - w3 * 0.022;
        if (uColl > 0.0) d *= 1.0 + 1.6 * smoothstep(0.05, 0.6, uColl);
        float swell = smoothstep(0.36, 0.64, textureLod(uNoise, vec3(cph * 1.45 + 0.11, uT * 0.38), 0.0).r);
        float clump = 0.3 + 1.35 * smoothstep(0.34, 0.66, textureLod(uNoise, vec3(cph * 0.95 + 0.63, uT * 0.35), 0.0).b);
        float T = (0.022 + 0.085 * swell * swell + 0.035 * knot + 0.02 * min(tail, 1.0)) * fail;
        float glow = (0.55 + 0.55 * tail + 0.7 * knot) * clump * on * fail;

        const vec4 L[14] = vec4[14](vec4(19.0, -0.014, 0.0, 0.42), vec4(29.0, -0.001, 0.006, 0.3), vec4(23.0, 0.012, 0.0, 0.5),
          vec4(31.0, 0.025, 0.012, 0.26), vec4(17.0, 0.04, 0.025, 0.46), vec4(15.0, 0.082, 0.085, 0.75), vec4(13.0, 0.14, 0.15, 0.6),
          vec4(9.0, 0.06, 0.1, 1.05), vec4(11.0, 0.22, 0.23, 0.48), vec4(15.0, -0.05, -0.09, 0.4), vec4(9.0, -0.1, -0.17, 0.3),
          vec4(13.0, 0.09, 0.3, 0.36), vec4(11.0, 0.12, 0.46, 0.3), vec4(17.0, 0.05, 0.2, 0.34));
        const vec3 W[14] = vec3[14](vec3(0.008, 1.22, 2.4), vec3(0.0085, 1.11, 2.9), vec3(0.0095, 1.0, 2.7), vec3(0.0068, 0.93, 2.1),
          vec3(0.0062, 0.86, 1.8), vec3(0.0058, 0.9, 3.4), vec3(0.0052, 0.76, 2.8), vec3(0.0088, 0.66, 2.4), vec3(0.0046, 0.8, 2.2),
          vec3(0.0056, 1.3, 1.1), vec3(0.0048, 1.45, 0.8),
          vec3(0.011, 0.95, 1.7), vec3(0.008, 1.05, 1.5), vec3(0.0064, 1.18, 2.0));
        float dense = 0.0;
        for (int j = 0; j < 14; j++){
          float m = mod(a - uSpinS * W[j].y - 2.39996 * float(j), TAU);
          vec2 cl = cometLayer(m, r, d, px, L[j], W[j].x * 0.78, uint(j)) * W[j].z * 0.66 * (1.0 - 0.45 * smoothstep(0.05, 0.14, L[j].y));
          if (cl.x <= 0.0) continue;
          bool inner = j < 5, mid = (j >= 5 && j < 9) || j >= 11;
          vec3 base = inner ? mix(vec3(0.02, 0.24, 1.0), vec3(0.1, 0.6, 1.0), saturate(cl.x * 0.6)) :
                      mid ? vec3(0.035, 0.3, 1.0) : vec3(0.02, 0.09, 0.95);
          vec3 hotC = inner ? vec3(0.5, 0.78, 1.0) : mid ? vec3(0.4, 0.72, 1.0) : vec3(0.18, 0.4, 1.0);
          ring += (base * cl.x * 0.5 + hotC * cl.y * 0.62) * glow;
          if (j < 5) dense += cl.x;
        }

        float lift = textureLod(uNoise, vec3(cos(a - uSpinS * 0.72) * 1.9, sin(a - uSpinS * 0.72) * 1.9, uT * 0.85 + 0.5), 0.0).b - 0.5;
        float kink = textureLod(uNoise, vec3(cos(a - uSpinS * 1.06) * 4.2, sin(a - uSpinS * 1.06) * 4.2, d * 2.0 + uT * 1.3), 0.0).b - 0.5;
        float tongue = smoothstep(0.0, 0.2, lift);
        for (int j = 0; j < 3; j++){
          float dj = d - (j == 0 ? 0.008 : j == 1 ? 0.06 + 0.07 * tongue : 0.13 + 0.14 * tongue) - kink * (j == 0 ? 0.016 : 0.035);
          float crack_ = textureLod(uNoise, vec3(cos(a - uSpinS * 0.9) * 9.0, sin(a - uSpinS * 0.9) * 9.0, uT * 4.3 + float(j) * 0.41), 0.0).b - 0.5;
          dj += crack_ * (j == 0 ? 0.015 : 0.03);
          float we = j == 0 ? 0.046 : j == 1 ? 0.07 : 0.095;
          float env = exp(-sq(dj / we));
          if (env < 0.015) continue;
          float phi = a - uSpinS * (j == 0 ? 1.1 : j == 1 ? 0.84 : 0.6) + d * (j == 0 ? 1.4 : j == 1 ? 3.0 : 4.4);
          float run = j == 0 ? 1.25 : j == 1 ? 1.5 : 1.15;
          float n = textureLod(uNoise, vec3(cos(phi) * run + float(j) * 0.31, sin(phi) * run,
                               (d - kink * 0.02 - lift * 0.04) * (j == 0 ? 5.5 : j == 1 ? 4.5 : 3.5) + float(j) * 0.37 + uT * 0.11), 0.0).b;
          float line = sq(saturate(1.0 - abs(n - 0.5) * 17.0));
          float body = smoothstep(0.42, 0.7, n);
          float gaps = 0.3 + 1.25 * smoothstep(0.4, 0.62, textureLod(uNoise, vec3(cos(phi) * 2.4 - 0.29 * float(j), sin(phi) * 2.4, 0.61 + uT * 0.3), 0.0).b);
          float amp = (j == 0 ? 1.1 : j == 1 ? 1.0 : 0.75) * env * (0.35 + 0.65 * swell + 0.6 * knot + 0.35 * tail) * (0.45 + 0.55 * clump) * on * fail;
          gaps *= 0.45 + 1.1 * smoothstep(0.36, 0.6, textureLod(uNoise, vec3(cos(phi) * 5.2 + 0.19 * float(j), sin(phi) * 5.2, 0.27 + uT * 0.9), 0.0).b);
          float soft_ = sq(saturate(1.0 - abs(n - 0.5) * 3.2));
          vec3 lc = j == 0 ? mix(vec3(0.05, 0.28, 1.0), vec3(0.5, 0.74, 1.0), line * saturate(0.15 + knot + swell * 0.6)) :
                    j == 1 ? mix(vec3(0.02, 0.17, 1.0), vec3(0.2, 0.62, 1.0), line) : mix(vec3(0.05, 0.03, 0.8), vec3(0.08, 0.22, 1.0), line);
          ring += lc * (line * 1.6 + soft_ * 0.12 + body * 0.02) * amp * gaps;
          if (j == 0) dense += line * env * 0.6;
        }
        if (d > -0.02 && d < 0.42){
          float pt = a - uSpinS * 0.74 - 6.0 * d - kink * 0.5;
          float n4 = textureLod(uNoise, vec3(cos(pt) * 2.3, sin(pt) * 2.3, d * 1.6 - uT * 0.55 + 0.83), 0.0).b;
          float n5 = textureLod(uNoise, vec3(cos(pt) * 6.1 + 0.4, sin(pt) * 6.1, d * 4.0 - uT * 1.1), 0.0).b;
          float flame = smoothstep(0.54, 0.76, n4 + (n5 - 0.5) * 0.45);
          float fe = smoothstep(-0.02, 0.04, d) * exp(-max(d - 0.04, 0.0) / (0.05 + 0.1 * tongue + 0.05 * knot));
          ring += mix(vec3(0.02, 0.12, 0.95), vec3(0.2, 0.62, 1.0), saturate(flame * 1.2 - 0.3 - d * 2.0)) * flame * fe * (0.4 + 0.45 * swell + 0.6 * tail) * on * fail;
        }

        float heat = smoothstep(0.38, 0.68, textureLod(uNoise, vec3(cos(a - uSpin * 0.8) * 1.7, sin(a - uSpin * 0.8) * 1.7, uT * 0.55 + 0.3), 0.0).b);
        float ca_ = a - uSpinS * 1.02;
        float fib = textureLod(uNoise, vec3(cos(ca_) * 1.2, sin(ca_) * 1.2, d * 12.0 + 0.2), 0.0).b;
        float wv = smoothstep(0.38, 0.62, textureLod(uNoise, vec3(cos(ca_) * 5.1 + 0.41, sin(ca_) * 5.1, uT * 0.9 + 0.7), 0.0).b);
        float wc = (0.0045 + 0.007 * heat * heat + 0.005 * knot) * (0.5 + 1.1 * wv), wca = max(wc, 0.7 * px);
        float jag = textureLod(uNoise, vec3(cos(ca_) * 3.3, sin(ca_) * 3.3, uT * 1.2), 0.0).b - 0.5;
        float brk = smoothstep(0.4, 0.6, textureLod(uNoise, vec3(cos(ca_) * 2.6 + 0.57, sin(ca_) * 2.6, uT * 0.8), 0.0).b);
        float tq = floor(uT * 24.0), cs_ = a - 0.155 * tq;
        vec2 cq = vec2(cos(cs_), sin(cs_));
        float kk = textureLod(uNoise, vec3(cq * 2.6, tq * 0.37 + 0.4), 0.0).b - 0.5;
        float kk2 = textureLod(uNoise, vec3(cq * 6.5 + 0.3, tq * 0.61), 0.0).b - 0.5;
        float kk3 = textureLod(uNoise, vec3(cq * 15.0 + 0.7, tq * 0.23), 0.0).b - 0.5;
        float xw = d + 0.006 - jag * 0.03 - kk * 0.075 - kk2 * 0.034 - kk3 * 0.013;
        float power = (0.08 + 2.4 * heat * heat + 1.0 * knot) * (0.3 + 1.4 * smoothstep(0.4, 0.62, fib)) * (0.4 + 0.6 * clump) * (0.2 + 1.1 * brk);
        float core = exp(-sq(xw / wca)) * sqrt(wc / wca) * 1.05 * power * (1.12 - 0.3 * wv);
        core /= 1.0 + 0.4 * max(core - 0.7, 0.0);
        vec3 wire = mix(vec3(0.08, 0.45, 1.0), vec3(0.72, 0.91, 1.0), saturate(heat * 0.85 + 0.45 * knot - 0.1)) * core * on * fail;
        wire += vec3(0.1, 0.45, 1.0) * (exp(-abs(xw) / 0.022) * 0.16 + exp(-sq(xw / 0.055)) * 0.07) * power * on * fail;
        float d2 = d - 0.02 - (textureLod(uNoise, vec3(cq * 1.7 + 0.7, tq * 0.29 + 0.1), 0.0).b - 0.5) * 0.24 + kk2 * 0.03 + kk3 * 0.022;
        float fork = smoothstep(0.47, 0.62, textureLod(uNoise, vec3(cph * 2.1 + 0.2, uT * 0.9), 0.0).b);
        wire += vec3(0.42, 0.74, 1.0) * (exp(-sq(d2 / (0.0028 + 0.0045 * wv))) * (1.5 - 0.7 * wv) + exp(-abs(d2) / 0.016) * 0.14) * fork * on * fail;
        for (int j = 0; j < 2; j++){
          vec4 h = hashI4(uvec4(uint(floor(uT * 24.0)), uint(j), 911u, 5u));
          float sa = a - uSpinS * 0.9 - h.x * TAU;
          vec2 cs = vec2(cos(sa), sin(sa));
          float off = (h.y - 0.4) * 0.13 + (textureLod(uNoise, vec3(cs * 0.7 + h.z, h.w + float(j) * 0.31), 0.0).b - 0.5) * 0.17
                    + (textureLod(uNoise, vec3(cs * 2.6, h.x + float(j) * 0.17), 0.0).b - 0.5) * 0.05
                    + (textureLod(uNoise, vec3(cs * 11.0, h.y + uT * 2.0), 0.0).b - 0.5) * 0.022;
          float gate = smoothstep(0.5, 0.53, textureLod(uNoise, vec3(cs * 0.5 + h.yz, h.x * 2.0), 0.0).b);
          if (gate <= 0.0) continue;
          float sw = max(0.0022, 0.6 * px), x = (dr - w1 * 0.095 - off) / sw;
          wire += vec3(0.32, 0.64, 1.0) * exp(-x * x) * gate * sqrt(0.0022 / sw) * (0.5 + 0.8 * h.w) * (0.2 + 0.8 * wv) * clump * smoothstep(0.42, 0.6, textureLod(uNoise, vec3(cs * 0.3 + 0.61, uT * 0.17), 0.0).b) * on * fail;
        }

        float dws = dr - w1 * 0.095 - w2 * 0.012;
        float phs = a - uSpinS * 1.12 + dws * 3.3;
        vec2 cs2 = vec2(cos(phs), sin(phs));
        float s1 = textureLod(uNoise, vec3(cs2 * 0.5, dws * 2.2 + uT * 0.12 + 0.2), 0.0).b;
        float s2 = textureLod(uNoise, vec3(cs2 * 1.05 + 0.5, dws * 6.2 + uT * 0.35), 0.0).b;
        float s3 = textureLod(uNoise, vec3(cs2 * 2.3 + 0.21, dws * 8.0 + uT * 0.7), 0.0).b;
        float streak = pow(saturate(1.0 - abs(s1 - 0.5) * 6.0), 2.6) + 0.75 * pow(saturate(1.0 - abs(s2 - 0.52) * 6.0), 3.0) + 0.35 * pow(saturate(1.0 - abs(s3 - 0.5) * 7.0), 3.0);
        float mass = smoothstep(0.36, 0.66, s1 * 0.55 + s2 * 0.45);
        float thick = 0.022 + 0.11 * swell * swell + 0.025 * min(tail, 1.0) + 0.02 * knot;
        float env = exp(-sq(d / (d > 0.0 ? thick * 1.2 + 0.012 : thick * 0.7 + 0.008)));
        float smear = sq(saturate(1.0 - abs(s1 - 0.5) * 2.6)) * (0.6 + 0.8 * s2);
        vec3 deepC = mix(vec3(0.12, 0.08, 0.9), vec3(0.03, 0.26, 0.98), saturate(0.55 - d * 5.0 + mass * 0.6));
        vec3 bodyC = mix(deepC, vec3(0.16, 0.66, 1.0), smoothstep(0.45, 1.1, streak * (0.4 + mass)));
        ring += bodyC * env * (0.012 + 0.06 * mass + 0.3 * streak + 0.1 * smear) * (0.5 + 0.55 * tail * tail + 0.8 * knot) * clump * on * fail;
        float lane = textureLod(uNoise, vec3(cos(a - uSpinS * 0.98) * 1.6 + 0.19, sin(a - uSpinS * 0.98) * 1.6, d * 7.0 + kink * 0.5 + uT * 0.2), 0.0).b;
        float secN = textureLod(uNoise, vec3(cos(a - uSpinS * 0.3) * 0.2 + 0.61, sin(a - uSpinS * 0.3) * 0.2 + 0.13, uT * 0.17 + 0.8), 0.0).b
                   + (textureLod(uNoise, vec3(cos(a - uSpinS * 0.52) * 0.55 + 0.27, sin(a - uSpinS * 0.52) * 0.55, uT * 0.29 + 0.35), 0.0).b - 0.5) * 0.45;
        float sec = mix(0.2 + 1.7 * smoothstep(0.39, 0.63, secN), 1.2, saturate(knot));
        ring *= 0.56 * (0.2 + 1.2 * smoothstep(0.4, 0.62, lane)) * sec * (0.25 + 0.75 * smoothstep(0.25, 0.75, uRingR));
        ring *= 0.3 + 0.7 * smoothstep(0.02, 0.5, max(ring.b, ring.g));
        if (uColl > 0.0) ring *= 1.0 - 0.6 * smoothstep(0.08, 0.45, uColl);
        ring += wire * 1.45 * (0.4 + 0.6 * min(sec, 1.4));
        cover = saturate(env * (0.2 + 0.45 * swell) + exp(-sq(d / 0.032)) * 0.5 + 0.22 * dense) * on * saturate(0.35 + 0.65 * sec);

        float ad = abs(d);
        float glit = (0.4 + 0.6 * min(sec, 1.4)) * on;
        ring += vec3(0.012, 0.2, 1.0) * exp(-ad / (0.04 + 0.45 * T)) * (0.02 + 0.03 * tail + 0.05 * knot) * (0.5 + 0.8 * swell) * glit;
        ring += vec3(0.02, 0.085, 1.0) * exp(-ad / (d < 0.0 ? 0.13 : 0.085)) * (0.2 + tail) * 0.012 * glit;
        float lipK = 1.0 - 0.7 * smoothstep(1.94, 2.1, r) * smoothstep(0.0, 0.06, d);
        ring *= lipK; cover *= lipK;
        ring /= 1.0 + 0.3 * max(max(ring.b, max(ring.r, ring.g)) - 0.7, 0.0);
        float solid = mix(smoothstep(-0.05, 0.01, sd - tp), 1.0, smoothstep(1.98, 2.06, r) * (1.0 - smoothstep(0.58, 0.64, ro.z + rd.z * sd)));
        ring *= solid; cover *= solid;
      }
    }
    float ta = (-0.24 - ro.z) / rd.z, tb = (0.24 - ro.z) / rd.z;
    float t0 = max(min(ta, tb), 0.0), t1 = min(max(ta, tb), sd + 0.02);
    if (t1 > t0){
      vec2 qa = ro.xy + rd.xy * t0 - vec2(0.0, CY), qb = ro.xy + rd.xy * t1 - vec2(0.0, CY);
      float la = length(qa), lb = length(qb);
      if (max(la, lb) > uRingR - 0.7 && min(la, lb) < uRingR + 0.55){
        float ds = (t1 - t0) / 16.0;
        float wgt = min(ds, 0.09);
        float inW = mix(0.13, 0.1, uOpen);
        for (int i = 0; i < 16; i++){
          vec3 p = ro + rd * (t0 + (float(i) + jit) * ds);
          vec2 q = p.xy - vec2(0.0, CY);
          float r = length(q), a = atan(q.y, q.x);
          float Ra = ringRadiusAt(a);
          float dr = r - Ra;
          if (dr > 0.3 || dr < -0.5) continue;
          float on = traced(a);
          if (on <= 0.0) continue;
          vec3 hp = headParts(a) * vec3(on, on, 1.0);
          float hg = min(hp.y + 0.6 * hp.x, 1.15);
          float z = p.z;
          float lr = log(max(r, 0.1) / max(Ra, 0.1));
          float phi = a - uSpin * 0.55 - 2.6 * lr;
          vec3 nc = vec3(cos(phi) * 0.55, sin(phi) * 0.55, r * 0.6 + uT * 0.33 + z * 0.7);
          float n1 = textureLod(uNoise, nc, 0.0).b;
          float n2 = textureLod(uNoise, nc * 2.6 + 0.31, 0.0).b;
          float fil = 0.55 * smoothstep(0.56, 0.74, n1) + 0.6 * smoothstep(0.6, 0.78, n2);
          float bx = dr + 0.6 * inW;
          float band = exp(-sq(bx / (bx > 0.0 ? 0.08 : inW))) * exp(-z * z * 34.0);
          vec3 e = mix(vec3(0.008, 0.07, 0.75), vec3(0.006, 0.34, 1.0), saturate(1.5 + dr * 6.0)) * fil * band * (0.03 + 0.5 * hg * hg);
          float po = a - uSpin * 0.55 - 5.0 * lr;
          float n3 = textureLod(uNoise, vec3(cos(po) * 1.25, sin(po) * 1.25, r * 1.3 - uT * 0.45), 0.0).b;
          float fl = pow(saturate(1.0 - abs(n3 - 0.5) * 8.0), 2.0) * exp(-sq((dr - 0.09) / 0.07)) * exp(-z * z * 60.0);
          e += vec3(0.04, 0.42, 1.0) * fl * (0.25 * hg + 1.2 * hp.x) * 1.4;
          ring += e * wgt * 4.5 * on * (0.25 + 0.75 * smoothstep(0.25, 0.75, uRingR));
        }
      }
    }
    if (uColl > 0.0){
      float aw = atan(qp.y, qp.x);
      float hold = textureLod(uNoise, vec3(cos(aw - uSpin * 0.35) * 1.6, sin(aw - uSpin * 0.35) * 1.6, uT * 2.3), 0.0).b;
      float g = mix(1.0, 0.45 + 0.95 * smoothstep(0.36, 0.7, hold), saturate(uColl * 2.5));
      ring *= g; cover *= saturate(g);
    }
    float sg = sandGrow(uT);
    if (sg > 0.0 && tp > 0.0 && abs(qp.x) < 1.7 && qp.y < -0.9 && rd.z < -0.2){
      float srk = sandReach(uT), hid = 0.0;
      for (int i = 0; i < 7; i++){
        vec3 sp = ro + rd * ((0.62 - 0.1 * float(i) - ro.z) / rd.z);
        hid = max(hid, smoothstep(-0.015, 0.02, sandCone(sp.xz, sg, srk) - sp.y));
      }
      ring *= 1.0 - 0.93 * hid;
      cover *= 1.0 - hid;
    }
    if (uColl > 0.0 && uRingR < 0.8 && tp > 0.0){
      float k = smoothstep(0.8, 0.4, uRingR);
      vec2 wp = qp * 3.4 + (textureLod(uNoise, vec3(qp * 1.9, uT * 2.2), 0.0).rg - 0.5) * 1.3;
      float nk = textureLod(uNoise, vec3(wp, uT * 3.7), 0.0).b;
      float nk2 = textureLod(uNoise, vec3(wp * 2.3 + 0.37, uT * 5.1), 0.0).b;
      float thread = pow(saturate(1.0 - abs(nk - 0.5) * 6.0), 2.0) + 0.6 * pow(saturate(1.0 - abs(nk2 - 0.5) * 6.0), 3.0);
      float torn = mix(1.0, 0.1 + 1.25 * thread, k);
      ring *= torn; cover *= saturate(torn);
    }
    if (tp > 0.0 && uOpen > 0.0){
      float inside = smoothstep(0.03, -0.04, length(qp) - ringRadiusAt(atan(qp.y, qp.x)));
      float a_ = saturate(cover) * 0.6 * inside * min(uPortalI, 1.0);
      col *= 1.0 - a_;
      alpha = alpha + (1.0 - alpha) * a_;
    }
    if (tp > 0.0 && qp.y < -1.1 && qp.x > -1.15 && qp.x < 0.45){
      float occ = spillAt(qp.x) * min(spillAmt(), 1.0) * smoothstep(-1.1, -1.45, qp.y);
      ring *= 1.0 - 0.72 * occ;
    }
    col += ring * E;
  }
  if (uFlashI > 0.001){
    vec2 d = (uv - uCScreen) * vec2(uViewport.x / uViewport.y, 1.0);
    vec2 w1 = textureLod(uNoise, vec3(d * 4.3 + vec2(uT * 0.9, -uT * 0.6), uT * 1.7), 0.0).rg - 0.5;
    vec2 w2 = textureLod(uNoise, vec3(d * 12.0 - uT * 0.8, uT * 2.9), 0.0).rg - 0.5;
    vec2 dw = d + w1 * 0.07 + w2 * 0.028;
    vec2 el = rot2(0.66) * dw;
    float l = length(el * vec2(0.62, 1.7)) * 1.35;
    float quick = uFlashI * uFlashI;
    float n = textureLod(uNoise, vec3(dw * 8.0, uT * 3.1), 0.0).b;
    float fil = pow(saturate(1.0 - abs(n - 0.5) * 9.0), 4.0) * exp(-l * 33.0) * 7.0;
    float hole = smoothstep(0.38, 0.62, textureLod(uNoise, vec3(dw * 17.0, uT * 2.3), 0.0).b);
    col += vec3(0.62, 0.84, 1.0) * (exp(-l * 100.0) * 5.0 * (0.35 + 1.3 * hole) + fil * 0.6) * quick;
    col += vec3(0.22, 0.42, 1.0) * (exp(-length(d + w1 * 0.1) * 18.0) * 0.25 * quick + exp(-length(d) * 3.2) * 0.04 * uFlashI);
    float since = uT - T_SNAP, grow = 1.0 + 3.0 * since;
    float rag = textureLod(uNoise, vec3(dw * 5.0 / grow + 0.3, uT * 1.1), 0.0).b + (textureLod(uNoise, vec3(dw * 15.0 / grow, uT * 1.9), 0.0).b - 0.5) * 0.5;
    col += mix(vec3(0.42, 0.66, 1.0), vec3(0.1, 0.24, 0.9), smoothstep(0.0, 0.12, since)) * exp(-since * 9.0) * 0.85 * smoothstep(0.42, 0.78, rag) * exp(-sq(length(el * vec2(0.8, 1.2)) / (0.075 * grow)));
  }
  sandVeil(ro, rd, sd, col, alpha);
  o = vec4(col, saturate(alpha));
}`;

  const MIST = `
#include <common>
#include <noisetex>
#include <scenedepth>
#include <sdf>
${GATE}
uniform sampler2D uParaMap;
uniform float uFrame, uSteam;
uniform vec4 uBeamS[6];
uniform vec4 uWisp[4];
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float sd = sceneDistance(uv);
  vec2 h = boxHit(ro, rd, vec3(-8.0, -0.1, -6.0), vec3(8.0, 5.0, 8.5));
  float t0 = max(h.x, 0.0), t1 = min(h.y, sd);
  vec3 col = vec3(0.0);
  if (t1 > t0){
    float jit = fract(ign(gl_FragCoord.xy) + uFrame * 0.618034);
    float ds = (t1 - t0) / 26.0, T = 1.0;
    float R = max(uRingR, 0.05);
    float tg = abs(rd.z) > 1e-4 ? -ro.z / rd.z : -1.0;
    float clearView = 1.0 - 0.6 * (tg > 0.0 ? smoothstep(1.03, 0.9, length(ro.xy + rd.xy * tg - vec2(0.0, CY)) / R) : 0.0);
    for (int i = 0; i < 26; i++){
      vec3 p = ro + rd * (t0 + (float(i) + jit) * ds);
      vec3 C = vec3(0.0, CY, 0.0);
      vec3 rel = p - C;
      float suck = uPortalI * 1.6 / (1.0 + 0.16 * dot(rel, rel));
      vec2 sw = rot2(suck * 1.3) * rel.xy;
      vec3 np = vec3(sw.x, sw.y + CY, rel.z + suck * (uT - 3.0) * 0.55);
      vec3 q = np * 0.21 + vec3(sin(uT * TAU / 9.0), 0.0, cos(uT * TAU / 9.0)) * vec3(0.045, 0.0, 0.03);
      float n = textureLod(uNoise, q, 0.0).r * 0.7 + textureLod(uNoise, q * 3.1 + 0.3, 0.0).b * 0.45;
      float low = exp(-max(p.y, 0.0) * 2.7) * smoothstep(0.4, 0.82, n);
      float dens = 0.012 + 0.34 * low + 0.008 * uPortalI * smoothstep(4.2, 2.0, length(rel));
      float tongue = 0.0;
      if (uPortalI > 0.5 && p.y < 0.75 && p.z > 0.0 && p.z < 2.2 && uT < 7.3){
        for (int k = 0; k < 4; k++){
          float fk = float(k), x0 = k == 0 ? -0.92 : (k == 1 ? -0.24 : (k == 2 ? 0.52 : 1.04));
          float xc = x0 * (0.6 + 0.4 * smoothstep(0.0, 1.8, p.z)), yc = 0.22 + 0.2 * smoothstep(1.2, 0.0, p.z);
          if (abs(p.x - xc) > 0.37 || abs(p.y - yc) > 0.2) continue;
          vec3 tc = vec3(fk * 0.37, p.z * 0.8 + uT * (0.55 + 0.1 * fk), 0.5);
          float wig = textureLod(uNoise, tc, 0.0).b - 0.5;
          vec2 dd = vec2(p.x - xc - wig * 0.45, (p.y - yc - wig * 0.2) * 1.5);
          float core = exp(-dot(dd, dd) / 0.0055);
          if (core > 0.03) tongue += core * smoothstep(0.42, 0.66, textureLod(uNoise, tc * vec3(1.0, 2.6, 1.0) + 0.3, 0.0).b);
        }
        tongue *= smoothstep(2.2, 1.0, p.z) * smoothstep(0.02, 0.25, p.z) * smoothstep(0.5, 1.0, uPortalI);
      }
      dens += 0.9 * tongue;
      vec3 L = vec3(0.012, 0.019, 0.036) + vec3(0.05, 0.08, 0.14) * tongue;
      if (uPortalI > 0.001){
        vec3 l = C - p; float d2 = dot(l, l); vec3 ld = l / sqrt(d2);
        vec3 dn = -ld; dn.z = abs(dn.z);
        float vis = step(sqrt(d2) - 0.08, textureLod(uParaMap, dn.xy / (1.0 + dn.z) * 0.5 + 0.5, 0.0).r * 20.0);
        float emit = 0.1 + 0.9 * sq(saturate(dn.z));
        float ray = vis > 0.0 ? textureLod(uNoise, -ld * 1.9 + vec3(uT * 0.03, 0.0, uT * 0.05), 0.0).b : 0.0;
        L += uWorldLight * R * R / (R * R + d2) * emit * vis * (0.0014 + 0.075 * sq(smoothstep(0.42, 0.74, ray))) * smoothstep(0.1, 0.9, p.y) * clearView;
      }
      if (uRingI > 0.001){
        float dr = length(vec2(length(p.xy - C.xy) - R, p.z));
        L += uRingCol * uRingI * 0.006 / (dr * dr + 0.06);
      }
      L += uFlashL * 0.028 / (1.0 + dot(rel, rel));
      col += T * dens * L * ds;
      T *= exp(-dens * ds * 0.35);
    }
  }
  if (uPortalI > 0.001){
    vec2 bb = boxHit(ro, rd, vec3(-1.8, 0.0, 0.03), vec3(4.8, 3.9, 6.0));
    float s0 = max(bb.x, 0.0), s1 = min(bb.y, sd);
    if (s1 > s0){
      float jit = fract(ign(gl_FragCoord.xy) + uFrame * 0.445);
      float ds = (s1 - s0) / 22.0, shaft = 0.0;
      for (int i = 0; i < 22; i++){
        vec3 p = ro + rd * (s0 + (float(i) + jit) * ds);
        float t = -p.z / GSUN.z;
        vec2 q = (p + GSUN * t).xy - vec2(0.0, CY);
        float rq = length(q);
        if (rq > uRingR * 1.05) continue;
        float vis = smoothstep(0.035, -0.035, rq - ringRadiusAt(atan(q.y, q.x)));
        for (int k = 0; k < 6; k++){
          if (uBeamS[k].w <= 0.0) break;
          vec3 oc = uBeamS[k].xyz - p;
          float al = dot(oc, GSUN);
          if (al > 0.0) vis *= smoothstep(uBeamS[k].w * 0.7, uBeamS[k].w * 1.3, length(oc - GSUN * al));
        }
        if (vis <= 0.0) continue;
        float n = textureLod(uNoise, vec3(p.x * 0.55, p.y * 0.7 - uT * 0.04, p.z * 0.42 - uT * 0.3), 0.0).r * 0.65 +
                  textureLod(uNoise, vec3(p.x * 1.7, p.y * 1.9, p.z * 1.4 - uT * 0.9), 0.0).b * 0.55;
        shaft += vis * (0.45 + 1.1 * smoothstep(0.38, 0.8, n)) * smoothstep(5.8, 2.2, t) * smoothstep(0.02, 0.3, p.z) * ds;
      }
      float mu = dot(rd, GSUN), g = 0.55;
      float tw = abs(rd.z) > 1e-4 ? -ro.z / rd.z : -1.0;
      shaft *= 1.0 - 0.85 * (tw > 0.0 ? smoothstep(1.03, 0.9, length(ro.xy + rd.xy * tw - vec2(0.0, CY)) / max(uRingR, 0.05)) : 0.0);
      col += vec3(1.0, 0.64, 0.36) * uPortalI * shaft * 0.024 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.6;
    }
  }
  if (uSteam > 0.001){
    for (int k = 0; k < 4; k++){
      vec4 W = uWisp[k];
      if (W.w <= 0.0) continue;
      vec2 wh = boxHit(ro, rd, W.xyz - vec3(0.32, 0.05, 0.32), W.xyz + vec3(0.32, 1.15, 0.32));
      float a0 = max(wh.x, 0.0), a1 = min(wh.y, sd);
      if (a1 <= a0) continue;
      float jit = fract(ign(gl_FragCoord.xy) + uFrame * 0.2718);
      float ds = (a1 - a0) / 10.0, age = uT - T_SNAP, Tw = 1.0;
      for (int i = 0; i < 10; i++){
        vec3 p = ro + rd * (a0 + (float(i) + jit) * ds) - W.xyz;
        float h = p.y;
        if (h < -0.02 || h > age * 1.1 + 0.12) continue;
        vec3 wn = textureLod(uNoise, vec3(h * 0.9 - age * 0.55 + float(k) * 0.3, float(k) * 0.21, 0.4), 0.0).rgb - 0.5;
        vec2 dd = p.xz - wn.xy * (0.05 + 0.3 * h);
        float rr = 0.018 + 0.1 * h;
        float dens = exp(-dot(dd, dd) / (rr * rr)) * smoothstep(1.1, 0.3, h) *
                     smoothstep(0.35, 0.65, textureLod(uNoise, vec3(p.x * 3.0, h * 2.2 - age * 1.5, p.z * 3.0), 0.0).b) * W.w * uSteam * 7.0;
        vec3 L = vec3(0.03, 0.038, 0.06) + vec3(0.06, 0.045, 0.036) * exp(-h * 6.0) * exp(-age * 4.0) + uFlashL * 0.08;
        col += Tw * dens * L * ds;
        Tw *= exp(-dens * ds * 1.2);
      }
    }
  }
  {
    const vec4 BANKS[5] = vec4[5](vec4(-6.2, 0.55, 0.45, 0.13), vec4(-13.8, 1.15, 0.45, 0.41), vec4(-23.0, 1.7, 0.55, 0.67),
                                  vec4(-38.0, 2.8, 0.65, 0.29), vec4(-72.0, 7.5, 1.5, 0.83));
    float toMoon = max(dot(normalize(rd.xz + 1e-5), vec2(-0.1306, -0.9914)), 0.0);
    for (int i = 0; i < 5; i++){
      vec4 B = BANKS[i];
      float tl = (B.x - ro.z) / (abs(rd.z) < 1e-4 ? 1e-4 : rd.z);
      if (tl <= 0.0 || tl > sd) continue;
      vec3 p = ro + rd * tl;
      float ground = max(-B.x - 30.0, 0.0) * 0.07;
      float drift = sin(uT * TAU / 9.0 + B.w * 7.0) * 0.02;
      float fs = 1.0 / (1.0 + max(-B.x - 6.0, 0.0) * 0.035);
      float n1 = textureLod(uNoise, vec3(p.x * 0.035 * fs + drift + B.w, p.y * 0.11, B.w), 0.0).r;
      float n2 = textureLod(uNoise, vec3(p.x * 0.075 * fs - drift + B.w * 3.0, p.y * 0.4 * fs + B.w, B.w * 2.0), 0.0).b;
      float crest = B.y * (0.35 + 1.5 * smoothstep(0.35, 0.72, n1 + (n2 - 0.5) * 0.45));
      float dens = smoothstep(crest, crest * 0.25, p.y - ground) * smoothstep(-0.4, 0.3, p.y - ground + 0.3);
      dens *= (0.72 + 0.56 * smoothstep(0.3, 0.72, n2)) * smoothstep(28.0 + abs(B.x) * 0.3, 12.0, abs(p.x + 2.0));
      if (i >= 1 && i <= 3) dens *= mix(0.2, 1.15, smoothstep(0.4, 0.6, textureLod(uNoise, vec3(p.x * 0.05 * fs + drift * 2.0 + B.w * 5.0, B.w * 1.7, 0.2), 0.0).r));
      dens *= smoothstep(0.0, 1.4, sd - tl);
      if (i == 4) dens *= mix(0.35, 1.0, smoothstep(0.0, 1.0, (p.y - ground) / 3.4 + (n2 - 0.5) * 2.2 + (n1 - 0.5) * 1.6)) * (0.62 + 0.62 * smoothstep(0.36, 0.64, n1));
      col += vec3(0.0098, 0.0195, 0.041) * B.z * dens * (0.7 + 0.8 * toMoon * toMoon * toMoon) + uFlashL * 0.0012 * dens;
    }
    vec3 g = ro + rd * sd;
    float brow = sd < 160.0 ? smoothstep(20.0, 40.0, -g.z) * smoothstep(9.0, 4.0, g.y) : 0.0;
    if (brow > 0.0){
      float s1 = textureLod(uNoise, vec3(g.x * 0.05 + 0.21, -g.z * 0.016 + uT * 0.004, 0.37), 0.0).r, s2 = textureLod(uNoise, vec3(g.x * 0.14, g.y * 0.35, 0.61), 0.0).b;
      col += vec3(0.0098, 0.0195, 0.041) * 1.15 * brow * smoothstep(0.36, 0.66, s1 * 0.75 + s2 * 0.3) * (0.7 + 0.8 * toMoon * toMoon * toMoon);
    }
  }
  if (uSteam > 0.001){
    vec2 hs = boxHit(ro, rd, vec3(-5.0, 0.0, -1.6), vec3(5.0, 1.5, 4.6));
    float a0 = max(hs.x, 0.0), a1 = min(hs.y, sd);
    if (a1 > a0){
      float jit = fract(ign(gl_FragCoord.xy) + uFrame * 0.381966);
      float ds = (a1 - a0) / 22.0, Ts = 1.0, age = uT - T_SNAP;
      for (int i = 0; i < 22; i++){
        vec3 p = ro + rd * (a0 + (float(i) + jit) * ds);
        float where = textureLod(uNoise, vec3(p.x * 0.27 + 0.31, p.z * 0.27, 0.6), 0.0).r;
        vec3 w = textureLod(uNoise, vec3(p.x * 0.4, p.y * 0.5 - age * 0.3, p.z * 0.4), 0.0).rgb - 0.5;
        vec3 wp = p + w * vec3(0.9, 0.5, 0.9);
        float n = textureLod(uNoise, vec3(wp.x * 0.9 + age * 0.12, wp.y * 0.75 - age * 0.6, wp.z * 0.9), 0.0).b * 0.7 +
                  textureLod(uNoise, vec3(wp.x * 2.4, wp.y * 2.0 - age * 1.4, wp.z * 2.4), 0.0).b * 0.4;
        float top = 0.15 + 1.25 * smoothstep(0.5, 0.8, where);
        float dens = smoothstep(0.55, 0.8, n) * smoothstep(0.5, 0.68, where) * smoothstep(top, top * 0.2, p.y) *
                     smoothstep(4.8, 2.0, length(vec2(p.x * 0.85, p.z - 1.3))) * uSteam * 2.5 * (1.0 - 0.9 * exp(-sq((p.x + 0.08) / 1.15) - sq((p.z - 0.65) / 0.85)));
        if (dens <= 0.0) continue;
        vec3 l = vec3(0.0, CY, 0.0) - p;
        vec3 L = uFlashL * 0.2 / (1.0 + 0.3 * dot(l, l)) + vec3(0.022, 0.034, 0.062) + vec3(0.012, 0.08, 0.24) * exp(-p.y * 3.5) * uRuneFade;
        col += Ts * dens * L * ds;
        Ts *= exp(-dens * ds * 1.6);
      }
    }
  }
  o = vec4(col, min(sd, 1000.0));
}`;

  const MIST_UP = `
#include <scenedepth>
uniform sampler2D uVol;
uniform vec2 uLowRes;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float d0 = min(sceneDistance(uv), 1000.0);
  vec2 lp = uv * uLowRes - 0.5, b = floor(lp), f = lp - b;
  vec3 sum = vec3(0.0); float wt = 0.0;
  for (int k = 0; k < 16; k++){
    vec2 off = vec2(k & 3, k >> 2) - 1.0;
    vec4 s = texelFetch(uVol, ivec2(clamp(b + off, vec2(0.0), uLowRes - 1.0)), 0);
    vec2 tw = max(2.0 - abs(off - f), vec2(0.0));
    float w = tw.x * tw.y;
    w = w / (1.0 + 30.0 * abs(s.a - d0) / max(min(s.a, d0), 0.1)) + 1e-6;
    sum += s.rgb * w; wt += w;
  }
  o = vec4(sum / wt, 0.0);
}`;

  const WARP = `
#include <common>
#include <noisetex>
#include <scenedepth>
${GATE}
${TEAR}
${FLAKE}
uniform vec2 uCScreen;
out vec4 o;
float freeAt(vec2 s){
  float d = sceneDistance(s);
  if (d > 400.0) return 1.0;
  vec3 p = uCamPos + rayDir(s * uViewport) * d;
  if (abs(p.z) < 0.04 && length(p.xy - vec2(0.0, CY)) < uRingR * 1.05) return 1.0;
  if (abs(p.x) < 1.9 && p.y > 0.3 && p.z > -0.9 && (p.z > 0.62 || length(p.xy - vec2(0.0, CY)) < 1.95)) return 1.0;
  return smoothstep(-0.9, -1.4, p.z);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  vec2 asp = vec2(uViewport.x / uViewport.y, 1.0);
  vec2 radial = (uv - uCScreen) * asp;
  float sl = length(radial);
  radial /= max(sl, 1e-4);
  vec2 off = vec2(0.0);
  float sd = sceneDistance(uv);
  if (uRingR > 0.02 && uRingI > 0.0 && abs(rd.z) > 1e-4){
    float tp = -ro.z / rd.z;
    if (tp > 0.0 && tp < sd + 0.6){
      vec2 q = ro.xy + rd.xy * tp - vec2(0.0, CY);
      float r = length(q) / uRingR;
      vec3 n = textureLod(uNoise, vec3(q * 1.25, uT * 0.8), 0.0).rgb - 0.5;
      vec3 n2 = textureLod(uNoise, vec3(q * 3.1 - vec2(0.0, uT * 0.7), uT * 1.3), 0.0).rgb - 0.5;
      if (tp < sd + 0.25){
        float round_ = 1.0 - smoothstep(0.06, 0.36, uColl);
        float band = exp(-sq((r - 1.09) / 0.14)) * min(uRingI, 2.0) * round_;
        vec2 tang = vec2(-radial.y, radial.x);
        off += (n.xy * 0.003 + tang * n.z * 0.002) * band;
        off += n.xy * 0.01 * smoothstep(1.02, 0.7, r) * (1.0 - smoothstep(0.6, 1.1, uOpen)) * min(uRingI, 1.0);
        float lip = smoothstep(0.95, 1.02, r) * (1.0 - smoothstep(1.06, 1.22, r)) * round_;
        off += radial / asp * (0.0035 + 0.005 * n.z + 0.002 * n2.z) * lip * min(uRingI, 1.0);
      }
    }
  }
  if (uFlakeN > 0 && flakesNear(ro, rd)){
    for (int i = 0; i < uFlakeN; i++){
      vec3 nrm; vec2 qs; float u, th; int k;
      if (!flakeHit(i, ro, rd, nrm, qs, u, th, k) || th > sd + 0.05) continue;
      if (int(textureLod(uTearB, tearUV(qs), 0.0).r + 0.5) != k) continue;
      if (chipCell(qs, 4.6).x < smoothstep(0.02, 0.7, u) * 0.022) continue;
      off += nrm.xy * 0.0035 * (1.0 - smoothstep(0.03, 0.2, u)) * flakeHeld(qs, k) / asp;
    }
  }
  vec2 sp = (uv - uCScreen) * asp;
  if (uColl > 0.0){
    vec2 wob = textureLod(uNoise, vec3(sp * 2.6, uT * 0.9), 0.0).rg - 0.5;
    off += (sp * exp(-dot(sp, sp) / 0.035) * 0.11 + wob * 0.012 * exp(-dot(sp, sp) / 0.05)) / asp * uColl * uColl;
  }
  if (uT > T_SNAP){
    float age = uT - T_SNAP;
    vec3 n3 = textureLod(uNoise, vec3(sp * 2.4 + vec2(0.0, -age * 0.4), age * 0.6), 0.0).rgb - 0.5;
    float blob = smoothstep(0.02, -0.05, length(sp + (n3.xy) * 0.14) - 0.17) * smoothstep(-0.08, 0.14, n3.z);
    off += n3.xy * 0.008 * blob * exp(-age * 2.6);
  }
  off *= 1.0 - smoothstep(0.999, 0.9997, dot(rd, vec3(-0.1242, 0.3090, -0.9429)));
  if (dot(off, off) > 1e-10){
    vec2 px = 2.0 / uViewport;
    float f = freeAt(uv);
    if (f > 0.0) f = min(f, min(min(freeAt(uv + vec2(px.x, 0.0)), freeAt(uv - vec2(px.x, 0.0))), min(freeAt(uv + vec2(0.0, px.y)), freeAt(uv - vec2(0.0, px.y)))));
    if (f > 0.0) f = min(f, freeAt(uv + off));
    off *= f;
  }
  o = vec4(off, 0.0, 0.0);
}`;

  const SPARK_UPDATE = `
${GATE}
#define IMPACT_X (${IMPACT[0].toFixed(3)})
#define IMPACT_Y (${IMPACT[1].toFixed(3)})
uniform float uOmega, uEmit, uTearT, uSnapT;
uniform vec4 uContacts[8];
uniform vec4 uDrop[12];
const float CRACK_A[7] = float[7](-0.34, -0.9, -1.55, -2.5, 2.7, 1.5, 0.42);
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  vec4 h = rnd4(id, 11);
  vec3 C = vec3(0.0, CY, 0.0);
  bool dead = life <= 0.0 || age >= life;
  vec4 g = hashI4(uvec4(uint(id), uint(uStepIndex), 173u, 9u));
  vec4 g2 = hashI4(uvec4(uint(id), uint(uStepIndex), 31u, 4021u));
  if (h.x >= 0.9){
    if (h.y < 0.3){
      int br = min(int(h.z * 7.0), 6);
      float along = 0.34 + h.w * h.w * 1.56;
      float when = uTearT + 0.03 + 0.24 * along + 0.06 * fract(h.y * 37.0);
      if (t >= when && t < when + dt * 1.5 && dead && fract(h.y * 57.0) < 0.42){
        vec2 d = vec2(cos(CRACK_A[br]), sin(CRACK_A[br]));
        vec2 q = vec2(IMPACT_X, IMPACT_Y) + d * along + (g.xy - 0.5) * (0.14 + 0.5 * along);
        if (length(q) > uRingR * 0.97) return;
        pos = C + vec3(q, 0.03);
        vec2 sd = d * (g.z - 0.3) * 2.6 + vec2(-d.y, d.x) * (g.w - 0.5) * 2.2;
        vel = vec3(sd, 0.6 + 4.2 * g2.x * g2.x);
        life = 0.22 + 0.75 * g2.y * g2.y;
        age = 0.0;
        data = vec4(0.0, g2.z, 1.0, g2.w * g2.w);
        return;
      }
    } else if (h.y < 0.5){
      if (dead){
        vec4 D = uDrop[min(int(g.x * 12.0), 11)];
        if (D.w <= 0.0 || g.y > D.w * 6.0 * dt) return;
        pos = C + vec3(D.xy + (g.zw - 0.5) * 0.08, 0.02);
        vel = vec3((g2.x - 0.5) * 0.8, (g2.y - 0.55) * 0.7, 0.05 + 0.6 * g2.z);
        life = 0.25 + 0.55 * g2.w;
        age = 0.0;
        data = vec4(5.0, g2.x, 1.0, g.w);
        return;
      }
    } else {
      int jet = h.w < 0.2 ? int(h.z * h.z * 6.999) : -1;
      float when = uSnapT + (jet < 0 ? 0.03 * fract(h.y * 91.0) : 0.014 * float((jet * 3) % 5));
      if (t >= when && t < when + dt * 1.5){
        vec3 d = sphereDir(g.xy), from = C + (g2.xyz - 0.5) * vec3(0.3, 0.3, 0.1);
        float sp;
        if (jet >= 0){
          const vec3 JD[7] = vec3[7](vec3(-0.78, 0.6, 0.18), vec3(0.6, -0.66, 0.45), vec3(0.93, 0.3, 0.1), vec3(-0.36, -0.72, 0.6),
                                     vec3(0.1, 0.98, -0.06), vec3(-0.9, -0.2, -0.38), vec3(0.3, 0.12, 0.95));
          const float JR[7] = float[7](13.0, 11.0, 6.0, 8.5, 7.0, 4.0, 5.0);
          d = normalize(JD[jet] + d * (0.1 + 0.42 * g.w * g.w));
          sp = JR[jet] * (0.1 + 0.9 * g.z);
          life = 0.22 + 0.55 * g2.x;
          data = vec4(0.0, g2.y, 1.0, 0.2 + 0.65 * g2.z);
        } else if (h.w < 0.5){
          uint cl = uint(h.z * 13.0);
          vec4 c4 = hashI4(uvec4(cl, 71u, 5u, 3u));
          vec3 cd = sphereDir(c4.xy); cd.z = cd.z * 0.6 + 0.2; cd.y += 0.15;
          d = normalize(cd + d * 0.24);
          sp = (1.2 + 8.0 * c4.z * c4.z) * (0.45 + 0.8 * g.z);
          life = 0.25 + 0.75 * g2.x * g2.x;
          data = vec4(0.0, g2.y, 1.0, g2.z * 0.7);
        } else {
          sp = 0.3 + 3.6 * g.z * g.z;
          d.z = d.z * 0.6 + 0.2;
          life = 0.45 + 1.0 * g2.x * g2.x;
          data = vec4(3.0, g2.y, 1.0, g2.z * 0.55);
          from = C + sphereDir(g2.xy) * vec3(1.0, 1.0, 0.2) * (0.3 + 1.3 * g2.z * g2.w);
        }
        pos = from;
        vel = d * sp;
        age = 0.0;
        return;
      }
    }
    if (dead) return;
  } else if (dead){
    if (h.x >= 0.82){
      vec4 K = uContacts[min(int(g.z * 8.0), 7)];
      if (K.w <= 0.0 || g.x > K.w * 0.45 * dt) return;
      pos = K.xyz + (g2.xyz - 0.5) * 0.03;
      vec3 d = sphereDir(g.yw); d.y = abs(d.y) * 0.8 + 0.1; d.z = d.z * 0.7 + 0.45;
      vel = normalize(d) * (0.4 + 2.6 * g2.w * g2.w);
      life = 0.18 + 0.55 * g2.x;
      age = 0.0;
      data = vec4(6.0, g2.y, 1.0, 0.2 + 0.7 * g2.z);
      return;
    }
    if (uRingR < 0.05 || uEmit <= 0.0) return;
    bool body = h.x < 0.45, struck = false;
    float rate = (body ? 0.55 : 1.5) * uEmit * (uTrace < 1.05 ? 2.2 : 1.0);
    if (g.x > rate * dt) return;
    float a;
    if (g.y < 0.9){
      int k = min(int(g.z * 7.0), 6);
      float tail = -log(max(1.0 - g.w, 1e-3)) * uHeads[k].y * 0.6;
      a = uHeads[k].x - tail;
    } else a = g.z * TAU;
    if (uTrace < 1.0) a = TRACE_A0 + fract((a - TRACE_A0) / TAU) * uTrace * TAU;
    float since = 0.0;
    if (uTrace < 1.05 && g2.z < 0.04){
      float x = (t - ${T_RING.toFixed(2)}) / 0.55;
      since = g2.w * dt;
      a = TRACE_A0 + (uTrace - since / 0.55 * (x < 1.0 ? x * (3.2 - 1.8 * x) : 0.35)) * TAU;
      body = false; struck = true;
    }
    float Ra = ringRadiusAt(a);
    vec2 rad = vec2(cos(a), sin(a)), tg = vec2(-rad.y, rad.x);
    float gr = g2.x + g2.y - 1.0;
    if (body){
      float r = Ra + 0.02 + gr * (0.025 + 0.12 * g2.z * g2.z * g2.z) + 0.24 * g2.z * g2.z * g2.z;
      pos = C + vec3(rad * r, (g2.w - 0.5) * 0.11);
      float w = uOmega * (0.95 + 0.75 * g2.z);
      vel = vec3(tg * w * r, 0.0);
      data = vec4(w, g2.x, 0.0, g.w);
      life = 0.045 + 0.2 * g2.y * g2.y;
    } else {
      float r = Ra + 0.02 * gr;
      pos = C + vec3(rad * r, (g2.w - 0.5) * 0.07);
      vec4 g3 = hashI4(uvec4(uint(id), uint(uStepIndex), 55u, 77u));
      float sp = min(uOmega, 4.6) * Ra * (0.2 + 0.58 * g2.z * g2.z) * (0.6 + 0.8 * g3.x);
      float outw = 0.1 + 2.4 * g2.y * g2.y * g2.y;
      vel = vec3(tg * sp + rad * outw, (g2.x - 0.4) * 1.3);
      vel.xy += (vec2(fract(g3.x * 13.7), fract(g3.z * 7.3)) - 0.5) * sp * 0.55;
      data = vec4(2.0, g2.x, 1.0, g.w);
      life = 0.08 + 0.45 * g2.w * g2.w * g2.w;
      if (struck){
        pos.z += 0.42 + 0.1 * g3.z;
        float fan = 0.45 + (g3.y - 0.5) * 1.6 + (g2.x - 0.5) * 0.3, v = 1.2 + 3.8 * g3.x * g3.x;
        vec2 dir = tg * cos(fan) + rad * sin(fan);
        vel = vec3(dir * v, (g2.w - 0.35) * 2.2);
        life = 0.16 + 0.6 * g3.w * g3.w;
        data.x = 1.0;
        pos += vel * since;
      } else if (g3.w < 0.1 && uTrace >= 1.05){
        pos.z += 0.5 + 0.1 * g3.z;
        vel = vec3(tg * sp * 0.9 + rad * (0.5 + 2.3 * g3.x * g3.x), 0.2 + 1.3 * g3.z);
        data = vec4(7.0, g2.x, 1.0, g.w);
        life = 0.25 + 0.45 * g2.w;
      } else if (g3.y < 0.19 && uTrace >= 1.05){
        if (g3.z < 0.7){
          a = -1.5708 + (g3.w - 0.5) * 2.1;
          Ra = ringRadiusAt(a); rad = vec2(cos(a), sin(a)); tg = vec2(-rad.y, rad.x);
          pos = C + vec3(rad * Ra, (g2.w - 0.5) * 0.07);
        }
        vel = vec3(tg * (1.6 + 4.2 * g2.z * g2.z) + rad * (0.2 + 0.9 * g3.x), (g2.x - 0.35) * 1.4);
        life = 0.6 + 0.6 * g2.w;
        data.x = 4.0;
      }
    }
    age = since;
    return;
  }
  age += dt * 3.0 * smoothstep(8.45, 8.9, t);
  if (t > 8.93){ age = life; return; }
  if (data.z < 0.5){
    if (t >= uSnapT && t < uSnapT + dt * 1.5){ age = life; return; }
    vec2 q = pos.xy - C.xy;
    q = rot2(data.x * dt) * q;
    float vr = (h.w - 0.3) * 1.5;
    q *= 1.0 + vr * dt / max(length(q), 0.5);
    if (uColl > 0.0){
      float r = length(q);
      q *= mix(1.0, (ringRadiusAt(atan(q.y, q.x)) + 0.02) / max(r, 1e-3), min(1.0, 16.0 * dt));
      age += life * uColl * 5.0 * dt;
    }
    pos.xy = C.xy + q;
    vel = vec3(-q.y, q.x, 0.0) * data.x + vec3(q / max(length(q), 1e-3) * vr, 0.0);
  } else {
    if (t >= uSnapT && t < uSnapT + dt * 1.5 && (data.x == 1.0 || data.x == 2.0 || data.x == 7.0)){ age = life; return; }
    int cls = int(data.x + 0.5);
    bool ember = cls == 3;
    float grav = ember ? 4.2 : (cls == 2 || cls == 7 ? 3.2 : (cls == 5 ? 6.0 : (cls == 4 || cls == 6 ? 9.8 : 7.5)));
    float drag = ember ? 2.2 : (cls == 4 ? 0.3 : (cls == 6 ? 0.6 : 1.05));
    float curl = ember ? 16.0 : (cls == 2 ? 14.0 : (cls == 1 ? 3.0 : (cls == 4 || cls == 5 ? 2.0 : (cls == 6 ? 1.0 : 7.0))));
    if (cls == 7) curl = 13.0;
    if (t > uSnapT && cls != 6){ drag *= 0.35 + 2.0 * fract(h.w * 17.0 + h.z * 3.0); grav *= 1.4; }
    vel.y -= grav * dt;
    vel *= exp(-drag * dt);
    vel += curlT(pos * (ember ? 1.3 : 0.9) + vec3(0.0, 0.0, t * 0.4) + h.w * 0.6) * curl * dt;
    if (uColl > 0.0 && cls != 6){
      vec3 d = C - pos; float dl = length(d);
      float take = 0.3 + 1.4 * fract(h.w * 13.0 + h.z);
      vel += (d / max(dl, 0.35) * 40.0 * take + vec3(-d.y, d.x, 0.0) / max(dl, 0.35) * 26.0 * (1.7 - take)) * uColl * uColl * dt;
    }
    pos += vel * dt;
    if (pos.y < 0.012 && vel.y < 0.0){ pos.y = 0.012; vel.y *= -0.34; vel.xz *= 0.66; age += 0.07 * life; }
  }
}`;

  const SPARK_LOOK = `
uniform float uBright, uRingR, uClear;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  vec3 hot = vec3(0.57, 0.87, 1.0) * 8.5, mid = vec3(0.05, 0.5, 1.0) * 7.5, cool = vec3(0.14, 0.1, 1.0) * 3.2;
  vec3 c = mix(hot, mid, smoothstep(0.02, 0.2, u));
  c = mix(c, cool, smoothstep(0.34, 0.95, u));
  float br = 0.1 + 2.6 * pow(data.w, 6.0);
  float flick = 0.78 + 0.22 * sin(age * 31.0 + data.y * 60.0);
  color = c * br * flick * (1.0 - smoothstep(0.68, 1.0, u)) * uBright;
  float striking = 1.0 - smoothstep(2.35, 2.75, t);
  if (data.z < 0.5){
    float k1 = fract(data.y * 5.7), k2 = fract(data.y * 17.3), k3 = fract(data.y * 41.9);
    size = 0.0018 + 0.0056 * k1 * k1 * k1; stretch = k2 < 0.6 ? 0.1 + 0.5 * k2 : 0.5 + 2.4 * pow(fract(k2 * 7.3), 4.0);
    color *= (0.04 + 1.2 * k3 * k3 * k3) * step(0.42, fract(data.y * 23.1));
  }
  else {
    size = 0.0026 + 0.0052 * data.y * data.y * data.y;
    stretch = 1.9 + 1.3 * fract(data.y * 7.31);
    if (data.x == 1.0){
      float w4 = data.w * data.w; w4 *= w4;
      color = mix(hot * 0.8, mid, smoothstep(0.0, 0.35, u)) * (0.08 + 2.8 * w4) * flick * (1.0 - smoothstep(0.55, 1.0, u)) * uBright * 1.7;
      float k = fract(data.y * 3.7);
      size *= 0.55; stretch = 0.7 + 5.2 * k * k * k;
    }
    else if (data.x == 2.0){
      float k1 = fract(data.y * 3.3), k2 = fract(data.y * 19.7);
      color *= 1.3 * k1 * k1 * k1 * step(0.4, fract(data.y * 31.7)) + 0.45 * k1 * k1 + 0.05;
      stretch = k2 < 0.5 ? 0.1 + 0.6 * k2 : 0.45 + 1.5 * pow(fract(k2 * 5.1), 3.0); size *= 0.6 + 1.5 * pow(fract(data.y * 11.3), 2.0);
      color *= 1.0 - 0.62 * smoothstep(0.22, 0.62, length(pos.xy - vec2(0.0, ${CY.toFixed(2)})) - uRingR);
    }
    else if (data.x == 3.0){
      float k = fract(data.y * 13.7);
      color = mix(mix(hot, mid, smoothstep(0.02, 0.2, u)) * 0.55, vec3(1.0, 0.34, 0.07) * 3.0, smoothstep(0.1 + 0.3 * k, 0.32 + 0.3 * k, u)) *
              br * flick * (1.0 - smoothstep(0.6, 1.0, u)) * uBright * step(0.4, fract(data.y * 29.3));
      size *= 0.45 + 0.8 * k * k; stretch = 1.3 + 1.6 * fract(data.y * 5.3);
    }
    else if (data.x == 4.0){ float k = fract(data.y * 5.9); color = mix(mid, cool, smoothstep(0.1, 0.8, u)) * br * flick * (1.0 - smoothstep(0.7, 1.0, u)) * uBright * 0.55; size *= 0.75; stretch = 1.4 + 2.6 * k * k; }
    else if (data.x == 5.0){ color = mix(mid, cool, u) * (0.25 + 0.9 * data.w * data.w) * (1.0 - smoothstep(0.6, 1.0, u)) * uBright * 0.6; size = 0.0032 + 0.004 * data.y; stretch = 1.0; }
    else if (data.x == 7.0){
      color = mix(hot, mid, smoothstep(0.0, 0.5, u)) * (0.14 + 0.7 * pow(data.w, 3.0)) * flick * (1.0 - smoothstep(0.6, 1.0, u)) * uBright * step(0.3, fract(data.y * 27.7));
      float k1 = fract(data.y * 9.1);
      size = 0.0022 + 0.0048 * data.y * data.y; stretch = 0.5 + 1.8 * k1 * k1 * k1;
    }
    else if (data.x == 6.0){ color = mix(vec3(0.7, 0.85, 1.0) * 3.0, vec3(1.0, 0.42, 0.14) * 1.6, smoothstep(0.05, 0.4, u)) * data.w * (1.0 - smoothstep(0.55, 1.0, u)) * uBright * (1.0 - 0.7 * smoothstep(8.2, 8.45, t)); size = 0.0018 + 0.0022 * data.y * data.y; stretch = 1.3; }
  }
  if (t > 8.0 && pos.y < 0.06 && data.z >= 0.5) color *= mix(1.0, step(0.94, fract(data.y * 91.7)) * 1.5, smoothstep(8.0, 8.25, t));
  color *= 1.0 - (data.x == 1.0 ? 0.15 : 0.68) * striking;
  color *= mix(1.0, smoothstep(0.012, 0.075, age), striking);
  color *= 0.55 + 0.75 * sq(0.5 + 0.5 * sin(age * (23.0 + 51.0 * fract(data.y * 61.7)) + data.y * 97.0));
  if (t > 2.6 && t < 3.5){
    vec4 cp = uViewProj * vec4(pos, 1.0);
    vec2 sp = cp.xy / max(cp.w, 1e-3) * 0.5 + 0.5;
    color *= 0.06 + 0.94 * smoothstep(0.85, 1.3, length((sp - vec2(0.435 + 0.023 * (t - 2.8), 0.476)) / vec2(0.0265, 0.044)));
  }
  {
    float down = smoothstep(0.35, 0.85, -vel.y / max(length(vel), 1e-3)) * (1.0 - 0.7 * smoothstep(2.4, 3.2, length(pos - vec3(0.0, ${CY.toFixed(2)}, 0.0)))) * step(2.75, t);
    down = max(down, smoothstep(1.5, 0.7, pos.y) * step(2.75, t) * smoothstep(0.1, 0.5, -vel.y / max(length(vel), 1e-3)));
    stretch *= 1.0 - 0.88 * down;
    color *= (1.0 - 0.55 * down) * mix(1.0, step(0.45, fract(data.y * 71.3)) * 1.4, down);
  }
  if ((data.z < 0.5 || data.x == 2.0) && abs(pos.x) > 1.9 && pos.y < 2.5) color *= step(0.5, fract(data.y * 57.3)) * 1.2;
  if (data.z >= 0.5) color *= 1.0 - 0.72 * (1.0 - smoothstep(0.02, 0.1, pos.y)) * smoothstep(0.06, 0.18, age);
  if (t > 7.45){
    float kq = smoothstep(7.45, 7.75, t) * (1.0 - smoothstep(${T_SNAP.toFixed(2)}, ${(T_SNAP + 0.18).toFixed(2)}, t));
    float kl = fract(data.y * 13.7); kl *= kl * kl;
    stretch = mix(stretch, min(stretch, 0.4 + 2.4 * kl), kq);
    color *= mix(1.0, 0.8 * step(0.5, fract(data.y * 37.9)), kq);
  }
  if (data.z >= 0.5 && data.x != 6.0 && t > ${T_SNAP.toFixed(2)}){
    float m0 = fract(data.y * 43.7), m1 = fract(data.y * 77.1), m2 = fract(data.y * 23.7);
    stretch = min(stretch, 0.12 + 0.75 * m0 * m0 * m0);
    size = 0.0014 + 0.0078 * m1 * m1 * m1 * m1 * m1;
    color *= step(data.x == 3.0 ? 0.35 : 0.66, m2) * mix(1.5, 0.5, m1);
  }
  if (data.z >= 0.5 && t > ${T_SNAP.toFixed(2)}){
    float k = smoothstep(${(T_SNAP + 0.14).toFixed(2)}, ${(T_SNAP + 0.55).toFixed(2)}, t + 0.18 * (fract(data.y * 11.1) - 0.5));
    color = mix(color, vec3(1.0, 0.37, 0.08) * dot(color, vec3(0.25, 0.5, 0.25)) * 0.8, k) * (1.0 - 0.8 * k) * (1.0 - smoothstep(8.2, 8.48, t));
    stretch *= 1.0 - 0.8 * k;
  }
  color *= 0.4 + 0.6 * smoothstep(0.1, 1.0, pos.y);
  if (uClear > 0.0 && uRingR > 0.05){
    float r = 9.0;
    for (int k = 0; k < 4; k++){
      vec3 q = pos - vel * (stretch / 60.0) * (float(k) / 3.0);
      if (uCamPos.z <= q.z + 0.01) continue;
      vec3 p = uCamPos + (q - uCamPos) * (uCamPos.z / (uCamPos.z - q.z));
      r = min(r, length(p.xy - vec2(0.0, ${CY.toFixed(3)})) / uRingR);
    }
    color *= 1.0 - uClear * smoothstep(1.02, 0.94, r);
  }
}`;

  const SAND_UPDATE = `
uniform float uT, uColl;
uniform vec4 uSlab[4];
uniform vec4 uContacts[8];
${PILE_GLSL}
float lipY(float x, float t){
  float a = -1.5707963 + x / 1.9;
  float env = 0.25 + 0.75 * smoothstep(-0.2, 0.9, sin(4.0 * a + 1.7 * t + sin(7.0 * a - 2.3 * t)));
  float wob = 0.9 * (0.015 * sin(2.0 * a - 2.5 * t + 0.7) + 0.021 * sin(3.0 * a + 3.9 * t) + 0.014 * sin(5.0 * a + 2.0 - 5.9 * t) +
    env * (0.012 * sin(11.0 * a - 8.1 * t + 2.0 * sin(3.0 * a + t)) + 0.009 * sin(19.0 * a + 12.1 * t) + 0.0068 * sin(31.0 * a - 15.3 * t + 1.1) + 0.0045 * sin(47.0 * a + 19.7 * t + 2.3)));
  float Ra = ${R0.toFixed(3)} * (1.0 + wob);
  return ${CY.toFixed(3)} - sqrt(max(Ra * Ra - x * x, 0.0));
}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  vec4 h = rnd4(id, 41);
  bool dead = life <= 0.0 || age >= life;
  vec4 g = hashI4(uvec4(uint(id), uint(uStepIndex), 613u, 11u));
  vec4 g2 = hashI4(uvec4(uint(id), uint(uStepIndex), 97u, 131u));
  vec4 g3 = hashI4(uvec4(uint(id), uint(uStepIndex), 211u, 7u));
  const float R = ${R0.toFixed(3)}, CYc = ${CY.toFixed(3)};
  if (dead){
    if (h.x < 0.7){
      float gust = smoothstep(3.55, 3.8, t) * (1.0 - smoothstep(4.98, 5.3, t)) + 0.65 * smoothstep(5.2, 5.34, t) * (1.0 - smoothstep(5.45, 5.7, t)) +
                   0.3 * smoothstep(3.65, 3.95, t) * (1.0 - smoothstep(6.95, 7.2, t));
      float back = smoothstep(7.2, 7.4, t) * (1.0 - smoothstep(7.75, 7.88, t));
      if (g.x > (gust * 1.7 + back * 0.3) * dt) return;
      bool spray = g3.x < 0.1;
      float x = -0.32 + (g.z + g.w + g.y - 1.5) * 0.62 + (spray ? (g3.z - 0.5) * 0.5 : 0.0);
      float pick = g3.w, jx = g.z + g.y - 1.0;
      if (!spray && pick < 0.42) x = -0.43 + jx * 0.1;
      else if (!spray && pick < 0.6) x = -0.03 + jx * 0.05;
      else if (!spray && pick < 0.68) x = -0.82 + jx * 0.03;
      if (back > 0.0 && g2.w < back){
        float edge = mix(-0.25, 0.62, smoothstep(7.25, 7.95, t));
        pos = vec3((g3.y - 0.5) * 1.1 + (g3.z - 0.5) * 0.3 + x * 0.2, 0.015 + 0.04 * g2.y, max(0.05, edge + (g2.x - 0.5) * 0.3));
        vec3 to = normalize(vec3(0.0, CYc - 0.4, -0.1) - pos);
        vel = to * (1.1 + 1.8 * g2.z) + vec3((g3.w - 0.5) * 0.7, 0.1 * g3.y, (g2.y - 0.5) * 0.4);
        life = 0.6 + 0.5 * h.y;
        data = vec4(0.0, h.z, 0.0, 1.0 + h.y);
      } else {
        float yl = lipY(x, t);
        pos = vec3(x, yl + 0.004 + g2.x * g2.x * (spray ? 0.2 : 0.022), -0.02 + 0.05 * g2.y);
        float w = fract(g2.w * 7.31);
        vel = spray ? vec3((g2.z - 0.5) * 0.7 + x * 0.14, 0.12 - 0.4 * g2.w * g2.w, 0.8 + 1.4 * w * w)
                    : vec3((g2.z - 0.5) * 0.12 + x * 0.04, -0.05 - 0.2 * g2.w, 1.05 + 0.5 * w);
        life = 0.35 + 0.55 * h.y;
        data = vec4(0.0, h.z, 0.0, h.y);
      }
    } else if (h.x < 0.8){
      float tg = 5.8 + 0.12 * h.y * h.y;
      if (t < tg || t >= tg + dt * 1.5) return;
      float th = g.x < 0.6 ? 2.537 : 0.362;
      pos = vec3(cos(th) * 2.3 + (g.y - 0.5) * 0.3, CYc + sin(th) * 2.3 + (g.z - 0.5) * 0.3, 0.45);
      vel = vec3((g2.x - 0.5) * 2.6 - cos(th) * 0.6, (g2.y - 0.35) * 2.6, 0.3 + 2.0 * g2.z * g2.z);
      life = 0.6 + 1.1 * g2.w;
      data = vec4(1.0, h.z, 0.0, g.w);
    } else if (h.x < 0.92){
      int k = int(h.y * 3.999);
      vec4 S = uSlab[k];
      if (t < 3.0 || t > 7.7 || S.y < 0.3 || g.x > 2.4 * dt) return;
      float a = g.y * 6.2832, rr = sqrt(g.z) * 0.8;
      pos = S.xyz + vec3(cos(a) * rr, -0.22 - 0.1 * g.w, sin(a) * rr * 0.8) * S.w * 1.3;
      vel = vec3((g2.x - 0.5) * 0.22, -0.05 - 0.35 * g2.y, (g2.z - 0.5) * 0.22);
      life = 0.45 + 0.6 * g2.w;
      data = vec4(2.0, h.z, 0.0, step(0.97, h.w) + g.w * 0.99);
    } else if (h.x < 0.96){
      vec4 K = uContacts[min(int(g.z * 8.0), 7)];
      if (K.w <= 0.0 || g.x > K.w * 0.6 * dt) return;
      pos = K.xyz + (g2.xyz - 0.5) * 0.05;
      vel = vec3((g2.x - 0.5) * 0.45, 0.06 + 0.3 * g2.y, (g2.z - 0.3) * 0.4);
      life = 0.45 + 0.6 * g2.w;
      data = vec4(3.0, h.z, 0.0, g.w);
    } else {
      if (t < 1.2 || t > 2.3 || g.x > 1.4 * dt) return;
      float a = g.y * 6.2832, rr = 0.9 + 2.2 * g.z;
      pos = vec3(cos(a) * rr * 1.2, 0.012, max(0.15, 0.6 + sin(a) * rr));
      vel = vec3(-pos.x, 0.0, 0.2 - pos.z) * (0.08 + 0.22 * g2.x * g2.x);
      life = 0.5 + 0.7 * g2.y;
      data = vec4(4.0, h.z, 0.0, g.w);
    }
    age = 0.0;
    return;
  }
  age += dt * (1.0 + 4.0 * smoothstep(8.3, 8.8, t));
  if (t > 8.93){ age = life; return; }
  int cls = int(data.x + 0.5);
  bool puff = data.z > 0.5;
  if (cls == 4){
    vel.xz *= exp(0.6 * dt);
    pos += (vel + vec3(0.0, 0.0, 0.0)) * dt;
    return;
  }
  if (puff){
    vel.y -= 0.25 * dt;
    vel *= exp(-2.2 * dt);
    vel += curlT(pos * 1.3 + vec3(0.0, -t * 0.4, 0.0) + h.w) * 1.2 * dt;
  } else {
    vel.y -= 9.8 * dt;
    vel *= exp(-(cls == 2 ? 0.3 : 0.15) * dt);
    vel += curlT(pos * 1.7 + vec3(0.0, 0.0, -t * 0.8) + h.w) * (cls == 0 ? 0.55 : 0.35) * dt;
  }
  if (cls == 0 && data.w > 0.99 && !puff){
    vec3 to = vec3(0.0, CYc - 0.4, -0.1) - pos;
    vel += normalize(to) * (6.0 + 22.0 * uColl) * dt;
    if (pos.z < 0.0 && pos.y > 0.35){ age = life; return; }
  }
  if (t >= 7.92 && t < 7.92 + dt * 1.5) vel += normalize(pos - vec3(0.0, CYc, 0.0)) * 1.8;
  pos += vel * dt;
  float ground = 0.012;
  if (cls == 0 && !puff){
    float sg = sandGrow(t), ssl = sandReach(t);
    if (sg > 0.0) ground = max(0.012, sandCone(pos.xz, sg, ssl) + 0.01);
    if (pos.y < ground && ground > 0.035){
      vec2 e = vec2(0.02, 0.0);
      vec2 gr = vec2(sandCone(pos.xz + e.xy, sg, ssl) - sandCone(pos.xz - e.xy, sg, ssl), sandCone(pos.xz + e.yx, sg, ssl) - sandCone(pos.xz - e.yx, sg, ssl));
      vec2 down = -gr / max(length(gr), 1e-4);
      vel.xz = mix(vel.xz, down * min(length(vel.xz) * 0.3 + 0.08, 0.4), 0.85);
      vel.y = -length(vel.xz) * 0.62;
      pos.y = ground;
      age += dt * (pos.z > 0.31 ? 18.0 : 7.0);
      return;
    }
  }
  if (pos.y < 0.012){
    pos.y = 0.012;
    bool clod = cls == 2 && data.w >= 1.0 || cls == 1;
    if (cls == 0 && !puff && data.w < 0.45 && vel.y < -1.5){
      vel.y *= -(0.14 + 0.24 * g2.z);
      vel.xz = vec2((g2.x - 0.5) * 0.9, vel.z * 0.35 + (g2.y - 0.5) * 0.6);
    } else vel.y = clod && vel.y < -1.0 ? -vel.y * 0.24 : 0.0;
    vel.xz *= exp(-(cls == 0 ? 7.0 : 5.0) * dt);
  }
}`;

  const SAND_LOOK = `
uniform vec3 uWarm, uFlashL;
uniform float uRingR, uSun;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  vec3 rel = pos - vec3(0.0, ${CY.toFixed(3)}, 0.0);
  float d2 = dot(rel, rel);
  int cls = int(data.x + 0.5);
  bool puff = data.z > 0.5;
  vec3 alb = cls == 0 ? mix(vec3(0.25, 0.16, 0.085), vec3(0.47, 0.34, 0.2), data.y) : mix(vec3(0.15, 0.12, 0.085), vec3(0.3, 0.24, 0.17), data.y);
  if (cls == 3) alb = vec3(0.2, 0.19, 0.18);
  if (cls == 0) alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))) * vec3(1.1, 0.98, 0.8), smoothstep(7.45, 7.88, t));
  vec3 lit = vec3(0.05, 0.08, 0.14) + uWarm * 3.0 / (1.4 + 0.6 * d2) * (cls == 0 ? 0.72 : 0.6) + uFlashL * 0.06 / (1.0 + 0.3 * d2);
  const vec3 SD = normalize(vec3(-0.60, 0.43, -0.67));
  if (uSun > 0.0 && pos.z > 0.0){
    vec2 q = (pos + SD * (-pos.z / SD.z)).xy - vec2(0.0, ${CY.toFixed(3)});
    lit += vec3(5.0, 3.0, 1.4) * uSun * (cls == 0 ? 0.11 : 0.1) * smoothstep(0.05, -0.05, length(q) - uRingR);
  }
  if (cls == 0 && !puff && pos.y > 0.025) lit *= data.y < 0.7 ? 0.7 : 1.35;
  if (puff){
    size = 0.03 + (cls == 3 ? 0.12 : 0.17) * u;
    stretch = 0.0;
    alpha = (cls == 3 ? 0.09 : 0.042) * smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.55, 1.0, u));
  } else {
    float w = fract(data.w * 7.13);
    size = cls == 2 && data.w >= 1.0 ? 0.008 + 0.006 * w : cls == 0 ? 0.0045 + 0.0058 * w * w * w : 0.0019 + 0.0046 * w * w * w;
    stretch = cls == 4 ? 0.0 : (cls == 0 ? 0.65 + 0.5 * fract(data.y * 13.1) : (cls == 3 ? 0.6 : 1.6));
    alpha = (cls == 2 ? 0.7 : 0.9) * smoothstep(0.0, 0.03, u) * (1.0 - smoothstep(0.75, 1.0, u));
  }
  if (cls != 0 && uRingR > 0.05 && uCamPos.z > pos.z + 0.01){
    vec3 p = uCamPos + (pos - uCamPos) * (uCamPos.z / (uCamPos.z - pos.z));
    alpha *= 1.0 - smoothstep(0.0, 0.5, uSun) * smoothstep(0.96, 0.84, length(p.xy - vec2(0.0, ${CY.toFixed(3)})) / uRingR);
  }
  if (cls == 0 && t > 7.92) alpha *= 1.0 - smoothstep(8.06, 8.3, t) * (1.0 - smoothstep(0.02, 0.07, pos.y));
  color = alb * lit * alpha;
}`;

  const DUST_UPDATE = `
${GATE}
uniform float uSuck;
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  vec4 h = rnd4(id, 21);
  vec3 C = vec3(0.0, CY, 0.0);
  bool dead = life <= 0.0 || age >= life;
  if (h.x < 0.1){
    if (dead){
      vec4 g = hashI4(uvec4(uint(id), uint(uStepIndex), 907u, 3u));
      if (t < ${(T_TEAR + 0.6).toFixed(2)} || t > 7.3 || g.x > 0.8 * dt) return;
      float r = sqrt(g.y) * 1.6, a = g.z * TAU;
      pos = vec3(r * cos(a), CY + r * sin(a), 0.0) - GSUN * (0.6 + 4.2 * g.w);
      if (pos.y < 0.05) pos.y = 0.05 + g.w * 0.4;
      vel = vec3((g.w - 0.5) * 0.08, (g.z - 0.5) * 0.05, (g.y - 0.3) * 0.14);
      age = 0.0; life = 1.4 + 2.0 * h.y; data = vec4(h.z, h.w, 1.0, 0.0);
      return;
    }
    age += life * dt * 2.5 * smoothstep(8.3, 8.8, t);
    vel += curlT(pos * 1.2 + vec3(0.0, -t * 0.15, 0.0) + h.w * 3.0) * 0.12 * dt;
    pos += vel * dt;
    return;
  }
  if (dead){
    if (uSuck <= 0.001) return;
    vec4 g = hashI4(uvec4(uint(id), uint(uStepIndex), 907u, 3u));
    if (g.x > 0.85 * dt * (0.4 + uSuck)) return;
    if (h.x < 0.62) pos = vec3((g.y - 0.5) * 7.5, 0.015 + g.z * g.z * 0.45, 0.35 + g.w * 4.2);
    else {
      vec3 d = sphereDir(g.yz); d.z = abs(d.z) * 0.8 + 0.08;
      pos = C + normalize(d) * (1.9 + 2.6 * g.w);
      pos.y = max(pos.y, 0.05);
    }
    vel = vec3(0.0); age = 0.0; life = 1.1 + 2.2 * h.y; data = vec4(h.z, h.w, 0.0, 0.0);
    return;
  }
  age += life * dt * 2.5 * smoothstep(8.3, 8.8, t);
  vec3 rel = pos - C;
  float dl = length(rel);
  vec3 tg = vec3(-rel.y, rel.x, 0.0) / max(length(rel.xy), 0.05);
  vec3 target = -rel / max(dl, 0.05) * (0.55 + 6.0 / (1.0 + dl * dl * 0.4)) + tg * (3.2 / (0.55 + dl * 0.55)) + vec3(0.0, 0.0, -rel.z * 0.5);
  vel = mix(vel, target * uSuck, 1.0 - exp(-1.9 * dt * (0.5 + data.x)));
  vel.y -= 0.5 * dt * (1.0 - uSuck);
  vel += curlT(pos * 0.55 + vec3(0.0, -t * 0.21, 0.0)) * 1.7 * dt;
  pos += vel * dt;
  if (pos.y < 0.01){ pos.y = 0.01; vel.y = 0.0; }
  if (pos.z < 0.06 && length(pos.xy - C.xy) < uRingR * 0.96) age = life;
}`;

  const DUST_LOOK = `
uniform vec3 uDustWarm, uDustCold;
uniform float uBright, uRingR, uClear, uSun;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  vec3 rel = pos - vec3(0.0, ${CY.toFixed(3)}, 0.0);
  float d2 = dot(rel, rel);
  vec3 lit = uDustWarm * (2.6 / (1.6 + d2)) + uDustCold * exp(-abs(length(rel.xy) - 1.7) * 2.2) * exp(-abs(rel.z) * 1.4) + vec3(0.01, 0.016, 0.03);
  const vec3 SD = normalize(vec3(-0.60, 0.43, -0.67));
  if (uSun > 0.0 && pos.z > 0.0){
    vec2 q = (pos + SD * (-pos.z / SD.z)).xy - vec2(0.0, ${CY.toFixed(3)});
    lit += vec3(5.0, 3.3, 1.8) * uSun * 0.09 * smoothstep(0.05, -0.05, length(q) - uRingR);
  }
  float tw = 0.6 + 0.4 * sin(age * (5.0 + 9.0 * data.x) + data.y * 40.0);
  color = lit * tw * smoothstep(0.0, 0.2, u) * (1.0 - smoothstep(0.75, 1.0, u)) * (0.35 + 1.4 * data.y * data.y) * uBright;
  size = 0.0028 + 0.0085 * data.x * data.x * data.x;
  stretch = 0.7 + 0.5 * data.y;
  if (data.z < 0.5){
    float k1 = fract(data.x * 17.1 + data.y * 3.7), k2 = fract(data.y * 29.7 + data.x * 7.9);
    color *= (0.1 + 2.4 * k1 * k1 * k1) * step(0.3, fract(k1 * 13.3 + k2));
    size *= 0.6 + 0.9 * k2 * k2;
    stretch = 0.15 + 1.1 * k2 * k2 * k2;
  }
  if (uClear > 0.0 && uRingR > 0.05 && uCamPos.z > pos.z + 0.01){
    vec3 p = uCamPos + (pos - uCamPos) * (uCamPos.z / (uCamPos.z - pos.z));
    color *= 1.0 - uClear * smoothstep(0.96, 0.84, length(p.xy - vec2(0.0, ${CY.toFixed(3)})) / uRingR);
  }
}`;

  const EMBER_UPDATE = `
${GATE}
float glyphTime(int g, out vec3 at, out vec3 spread){
  if (g < 26){
    float pc = (float(g) + 0.5) / 26.0 * TAU - PI;
    at = vec3(sin(pc) * 1.94, 0.02, FZ + cos(pc) * 1.94); spread = vec3(0.16, 0.0, 0.16);
    return 0.42 + 0.85 * abs(pc) / PI;
  }
  if (g < 39){
    float j = float(g - 26), th = (j + 0.5) * PI / 13.0, rm = j == 6.0 ? 2.47 : 2.43;
    at = vec3(cos(th) * rm, CY + sin(th) * rm, 0.44); spread = vec3(0.15, 0.15, 0.01);
    return j == 6.0 ? 1.98 : 1.42 + 0.085 * min(j, 12.0 - j);
  }
  int k = g - 39; float kk = float(k % 3);
  at = vec3(k < 3 ? -2.43 : 2.43, kk < 0.5 ? 0.555 : (kk < 1.5 ? 1.075 : 1.635), 0.46); spread = vec3(0.14, 0.17, 0.01);
  return 1.05 + 0.13 * kk;
}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (life <= 0.0){
    vec3 at, spread;
    int g = id % 45;
    float t0 = glyphTime(g, at, spread);
    vec4 h = rnd4(id, 31), k = rnd4(id, 32);
    float when = t0 + h.x * h.x * 0.35;
    if (t >= when && t < when + dt * 1.5){
      pos = at + (vec3(h.y, h.z, h.w) - 0.5) * 2.0 * spread;
      vel = vec3((k.x - 0.5) * 0.55, -0.1 - 0.3 * k.y, 0.06 + (k.z - 0.3) * 0.45);
      age = 0.0; life = 0.35 + 1.2 * k.w * k.w; data = vec4(h.y, k.x, h.w, step(0.667, k.z));
    }
    return;
  }
  if (age >= life) return;
  vel.y -= 9.8 * dt;
  vel += curlT(pos * (1.8 + 1.4 * data.z) + vec3(data.x * 3.0, -t * 0.4, 0.0)) * (0.6 + 0.8 * data.y) * dt;
  vel *= exp(-0.7 * dt);
  if (uColl > 0.0){ vec3 d = vec3(0.0, CY, 0.0) - pos; vel += d / max(length(d), 0.4) * uColl * 14.0 * dt; }
  pos += vel * dt;
  if (pos.y < 0.008){
    pos.y = 0.008;
    vel = vec3(vel.x * 0.55, vel.y < -0.5 ? -vel.y * 0.26 : 0.0, vel.z * 0.55);
  }
}`;

  const EMBER_LOOK = `
uniform float uBright;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float tw = 0.7 + 0.3 * sin(age * (7.0 + 9.0 * data.x) + data.y * 30.0);
  color = mix(vec3(0.16, 0.78, 1.0) * 2.2, vec3(0.08, 0.22, 1.0) * 0.64, smoothstep(0.0, 0.7, u)) * tw * (0.45 + 1.1 * data.z * data.z) * (1.0 - smoothstep(0.6, 1.0, u)) * uBright;
  if (data.w > 0.5) color = vec3(0.035, 0.07, 0.12) * (1.0 - smoothstep(0.6, 1.0, u)) * uBright;
  size = 0.0022 + 0.004 * data.x * data.x * data.x;
  stretch = 0.5 + 0.5 * data.y;
}`;

  const AO_FS = `
#include <common>
uniform sampler2D uTop;
out vec4 o;
float H(vec2 uv){ float z = textureLod(uTop, uv, 0.0).r; return z >= 0.9999 ? 0.0 : (1.0 - z) * 10.0; }
void main(){
  vec2 uv = gl_FragCoord.xy / 1024.0;
  float occ = 0.0;
  float rot = ign(gl_FragCoord.xy) * TAU;
  for (int i = 0; i < 48; i++){
    float r = 0.035 + 0.78 * pow((float(i) + 0.5) / 48.0, 1.4);
    float a = float(i) * 2.39996 + rot;
    float h = H(uv + vec2(cos(a), sin(a)) * r / 16.0);
    occ += min(h / (h + r * 1.1), 1.0) * step(0.02, h);
  }
  float ao = 1.0 - 1.25 * occ / 48.0;
  o = vec4(clamp(ao, 0.18, 1.0));
}`;

  const hashJ = (x, y, z) => {
    let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x5bd1e995)) | 0;
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  const noise3 = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const f = (t) => t * t * (3 - 2 * t);
    const u = f(x - xi), v = f(y - yi), w = f(z - zi);
    const L = FX.lerp;
    return L(L(L(hashJ(xi, yi, zi), hashJ(xi + 1, yi, zi), u), L(hashJ(xi, yi + 1, zi), hashJ(xi + 1, yi + 1, zi), u), v),
      L(L(hashJ(xi, yi, zi + 1), hashJ(xi + 1, yi, zi + 1), u), L(hashJ(xi, yi + 1, zi + 1), hashJ(xi + 1, yi + 1, zi + 1), u), v), w);
  };
  const fbm3 = (x, y, z) => noise3(x, y, z) * 0.57 + noise3(x * 2.03 + 5.1, y * 2.03, z * 2.03) * 0.29 + noise3(x * 4.1, y * 4.1 + 2.7, z * 4.1) * 0.14;

  const finishGeo = (pos, tris) => {
    const nrm = new Float64Array(pos.length * 3);
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i], b = tris[i + 1], c = tris[i + 2];
      const A = pos[a], B = pos[b], C = pos[c];
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [a, b, c]) { nrm[k * 3] += nx; nrm[k * 3 + 1] += ny; nrm[k * 3 + 2] += nz; }
    }
    return { pos, nrm, tris };
  };

  const axisSamples = (half, r, seg) => {
    const inner = half - r;
    const s = [-half, -half + r * 0.13, -half + r * 0.45];
    const n = Math.max(1, Math.round((2 * inner) / seg));
    for (let i = 0; i <= n; i++) s.push(-inner + (2 * inner * i) / n);
    s.push(half - r * 0.45, half - r * 0.13, half);
    return s;
  };

  const blockGeo = ({ half, r = 0.035, seg = 0.06, seed = 1, amp = 0.012, chips = 3, chip = 0.13, map, planes }) => {
    const flags = [];
    const rr = Math.min(r, 0.45 * Math.min(...half));
    const rnd = FX.rng(seed * 7919 + 17);
    const cuts = [];
    for (let i = 0; i < chips; i++) {
      const c = [0, 1, 2].map((k) => (rnd() < 0.5 ? -1 : 1) * half[k]);
      const ax = Math.floor(rnd() * 3);
      c[ax] = (rnd() * 2 - 1) * half[ax];
      cuts.push([c, chip * (0.35 + rnd() * 0.9)]);
    }
    const index = new Map(), pos = [], tris = [];
    const vert = (p) => {
      const key = Math.round(p[0] * 2e4) + ',' + Math.round(p[1] * 2e4) + ',' + Math.round(p[2] * 2e4);
      let i = index.get(key);
      if (i !== undefined) return i;
      const q = [FX.clamp(p[0], -(half[0] - rr), half[0] - rr), FX.clamp(p[1], -(half[1] - rr), half[1] - rr), FX.clamp(p[2], -(half[2] - rr), half[2] - rr)];
      const n = v3.norm(v3.sub(p, q));
      let w = v3.add(q, v3.scale(n, rr));
      let d = (fbm3(w[0] * 4.1 + seed * 3.7, w[1] * 4.1, w[2] * 4.1) - 0.52) * amp * 3.4 + (noise3(w[0] * 16 + seed, w[1] * 16, w[2] * 16) - 0.5) * amp * 0.9;
      for (const [c, cr] of cuts) {
        const dist = v3.len(v3.sub(w, c)) + (noise3(w[0] * 14, w[1] * 14 + seed, w[2] * 14) - 0.5) * cr * 0.8;
        if (dist < cr) d -= (cr - dist) * 0.5;
      }
      w = v3.add(w, v3.scale(n, d));
      let broke = 0;
      if (planes) {
        for (const [pn, pd, rough] of planes) {
          const s = v3.dot(w, pn) - pd;
          if (s <= -rough * 1.5) continue;
          const f = v3.sub(w, v3.scale(pn, s));
          const bump = (fbm3(f[0] * 7.3 + seed, f[1] * 7.3, f[2] * 7.3) - 0.5) * rough * 3.0 + (noise3(f[0] * 23, f[1] * 23 + seed, f[2] * 23) - 0.5) * rough * 0.8;
          if (s > bump) { w = v3.add(f, v3.scale(pn, bump)); broke = 1; }
        }
      }
      i = pos.length;
      pos.push(map ? map(w) : w);
      flags.push(broke);
      index.set(key, i);
      return i;
    };
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      const su = axisSamples(half[u], rr, seg), sv = axisSamples(half[v], rr, seg);
      for (const s of [-1, 1]) {
        const grid = sv.map((cv) => su.map((cu) => { const p = [0, 0, 0]; p[a] = s * half[a]; p[u] = cu; p[v] = cv; return vert(p); }));
        for (let j = 0; j + 1 < sv.length; j++) {
          for (let i = 0; i + 1 < su.length; i++) {
            const A = grid[j][i], B = grid[j][i + 1], C = grid[j + 1][i + 1], D = grid[j + 1][i];
            if (s > 0) tris.push(A, B, C, A, C, D);
            else tris.push(A, C, B, A, D, C);
          }
        }
      }
    }
    const out = finishGeo(pos, tris);
    if (planes) out.flags = flags;
    return out;
  };

  const breaks = (seed, half, list, rough) => {
    const rnd = FX.rng(seed);
    return list.map(([ax, lo, hi]) => {
      const axis = ax <= -10 ? -ax - 10 : ax, sgn = ax <= -10 ? -1 : (ax === 0 || ax === 2 ? 1 : (rnd() < 0.5 ? -1 : 1));
      const n = [(rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9];
      n[axis] = sgn;
      const nn = v3.norm(n), pt = [0, 0, 0];
      pt[axis] = sgn * (half[axis] - (lo + (hi - lo) * rnd()));
      return [nn, v3.dot(nn, pt), rough];
    });
  };

  const columnGeo = ({ radius, height, seed, broken = 0.3, flutes = 16, map, deep = 1, regular = false, bumpy = 1 }) => {
    const N = flutes * 8, K = 9;
    const pos = [], tris = [];
    const joints = [];
    for (let y = 0.22 + 0.42 * hashJ(seed, 1, 2), k = 0; y < height && k < 16; y += 0.34 + 0.52 * hashJ(seed, k, 6), k++) joints.push(y);
    const drumOf = (y) => { let i = 0; while (i < joints.length && y >= joints[i]) i++; return i; };
    const lean = hashJ(seed, 4, 4) * 6.28;
    const facets = [0, 1, 2].map((i) => [hashJ(seed, 11 + i, 3) * 6.28, 0.1 + 0.4 * hashJ(seed, 13 + i, 5), 0.5 + 0.5 * hashJ(seed, 17 + i, 1)]);
    const topAt = (x, z) => {
      const u = x / radius, w = z / radius;
      let y = height + (u * Math.cos(lean) + w * Math.sin(lean)) * broken * 0.3;
      for (const [fa, off, k] of facets) y = Math.min(y, height + broken * 0.14 - Math.max(0, u * Math.cos(fa) + w * Math.sin(fa) - off) * broken * k * 2.0);
      const step_ = Math.floor(noise3(x * 6.5 + seed * 2.1, z * 6.5, seed * 0.37) * 4.999) / 4 - 0.5;
      return y + step_ * 0.19 * broken + (fbm3(x * 4 + seed, z * 4, seed * 0.7) - 0.5) * 0.06 * broken + (noise3(x * 13, z * 13, seed) - 0.5) * 0.034 * broken;
    };
    const top = (a) => topAt(Math.cos(a) * radius * 0.92, Math.sin(a) * radius * 0.92);
    const low = Math.max(height - broken * 1.4, height * 0.5);
    const ys = [];
    for (let y = 0; y < low - 0.03; y += 0.085) {
      const next = drumOf(y) < joints.length ? joints[drumOf(y)] : Infinity;
      ys.push(y);
      if (next - y < 0.085 && next + 0.03 < low) { ys.push(next - 0.022, next, next + 0.022); y = next + 0.022; }
    }
    const rows = ys.length - 1 + 8;
    const yAt = (j, a) => (j < ys.length ? Math.min(ys[j], top(a)) : FX.lerp(Math.min(low, top(a)), top(a), (j - ys.length + 1) / 8));
    const crackA = hashJ(seed, 9, 2) * 6.28;
    const rad = (a, y) => {
      const di = drumOf(y);
      const phase = a + (hashJ(di, seed, 5) - 0.5) * 0.24;
      const ca = Math.cos(a), sa = Math.sin(a);
      let r = radius * (1 - 0.09 * (y / height));
      const fi = Math.floor((phase * flutes) / (Math.PI * 2));
      const worn = FX.smoothstep(0.5, 0.6, fbm3(ca * 1.7 + seed * 1.9, y * 1.6, sa * 1.7));
      const arris = Math.abs(Math.sin((phase * flutes) / 2));
      r -= deep * (0.027 * radius / 0.36) * Math.pow(arris, 0.55) * (regular ? 0.95 + 0.1 * hashJ(fi, seed, 21) : 0.9 + 0.2 * hashJ(fi, seed, 21)) * (1 - 0.92 * worn);
      r -= worn * deep * (0.014 * radius / 0.36);
      r += ((noise3(ca * 23 + seed, y * 23, sa * 23) - 0.5) * 0.011 * worn + (noise3(ca * 11 + seed, y * 11, sa * 11) - 0.5) * 0.002) * bumpy;
      if (arris < 0.3) r -= Math.max(0, noise3(a * 11, y * 7, seed) - 0.62) * 0.05;
      r += (fbm3(ca * 1.5 + seed, y * 1.5, sa * 1.5) - 0.52) * 0.022 * bumpy;
      let joint = 1e9;
      for (const jy of joints) joint = Math.min(joint, Math.abs(y - jy));
      if (y > 0.1 && joint < 0.014) r -= 0.04 + 0.04 * noise3(a * 9, di, seed);
      else if (joint < 0.09) r -= Math.max(0, noise3(ca * 8 + seed, y * 9, sa * 8) - 0.56) * 0.22 * (1 - joint / 0.09);
      const bite = fbm3(ca * 1.4 + seed * 2.3, y * 1.7, sa * 1.4);
      if (bite > 0.6) r -= (bite - 0.6) * radius * 1.25;
      let da = a - crackA - (noise3(y * 2.7, seed, 0.5) - 0.5) * 0.5 - (noise3(y * 11, seed, 1.5) - 0.5) * 0.08;
      da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
      if (da < 0.045 && noise3(y * 1.4, seed, 7.5) > 0.38) r -= 0.04 * (1 - da / 0.045);
      return r;
    };
    const shift = (y) => {
      const di = drumOf(y + 0.01);
      return di > 0 ? [(hashJ(di, seed, 7) - 0.5) * 0.065, (hashJ(di, seed, 8) - 0.5) * 0.065] : [0, 0];
    };
    const ys_ = [];
    const put = (p) => { ys_.push(p[1]); pos.push(map ? map(p) : p); return pos.length - 1; };
    const side = [];
    for (let j = 0; j <= rows; j++) {
      side.push([]);
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2, y = yAt(j, a), r = rad(a, y), sh = shift(y);
        side[j].push(put([Math.cos(a) * r + sh[0], y, Math.sin(a) * r + sh[1]]));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) {
      const k = (i + 1) % N;
      tris.push(side[j][i], side[j + 1][i], side[j + 1][k], side[j][i], side[j + 1][k], side[j][k]);
    }
    const cap = [side[rows]];
    const csh = shift(height);
    for (let k = 1; k <= K; k++) {
      const f = k / K, ring = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2, r = rad(a, top(a)) * Math.max(1 - f, 0.02);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const rough = (noise3(x * 19, z * 19, seed) - 0.5) * 0.04 + (Math.abs(noise3(x * 9 + 3.1, z * 9, seed * 0.7) - 0.5) - 0.13) * 0.11;
        const y = FX.lerp(top(a), topAt(x, z), FX.smoothstep(0, 0.3, f)) + rough * Math.min(broken * 1.6, 1) * Math.min(1, f * 3);
        ring.push(put([x + csh[0], y, z + csh[1]]));
      }
      cap.push(ring);
    }
    for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      tris.push(cap[k][i], cap[k + 1][j], cap[k][j], cap[k][i], cap[k + 1][i], cap[k + 1][j]);
    }
    const foot = [];
    for (let k = 0; k <= 5; k++) {
      const f = k / 5, ring = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2, r = rad(a, 0.02) * Math.max(1 - f, 0.02);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        ring.push(put([x, (fbm3(x * 5 + seed, z * 5, seed * 0.3) - 0.5) * 0.07 * Math.min(1, f * 3), z]));
      }
      foot.push(ring);
    }
    for (let k = 0; k < 5; k++) for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      tris.push(foot[k + 1][i], foot[k][i], foot[k][j], foot[k + 1][i], foot[k][j], foot[k + 1][j]);
    }
    const geo = finishGeo(pos, tris);
    geo.flags = new Array(pos.length).fill(0);
    if (broken > 0.05) for (let k = 1; k <= K; k++) for (const v of cap[k]) geo.flags[v] = 1;
    geo.tv = ys_.map((y) => 0.84 + 0.3 * hashJ(drumOf(y + 0.01), seed, 31));
    return geo;
  };

  const mergeGeo = (list) => {
    let nv = 0, ni = 0;
    for (const [g] of list) { nv += g.pos.length; ni += g.tris.length; }
    const positions = new Float32Array(nv * 3), normals = new Float32Array(nv * 3), indices = new Uint32Array(ni);
    let ov = 0, oi = 0;
    for (const [g, tint] of list) {
      for (let i = 0; i < g.pos.length; i++) {
        positions.set(g.pos[i], (ov + i) * 3);
        const x = g.nrm[i * 3], y = g.nrm[i * 3 + 1], z = g.nrm[i * 3 + 2];
        const l = (tint * (g.tv ? g.tv[i] : 1) + (g.flags && g.flags[i] ? 8 : 0)) / (Math.hypot(x, y, z) || 1);
        normals[(ov + i) * 3] = x * l;
        normals[(ov + i) * 3 + 1] = y * l;
        normals[(ov + i) * 3 + 2] = z * l;
      }
      for (let i = 0; i < g.tris.length; i++) indices[oi + i] = g.tris[i] + ov;
      ov += g.pos.length;
      oi += g.tris.length;
    }
    return { positions, normals, indices };
  };

  const place = (c, yaw = 0, pitch = 0, roll = 0) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    return (p) => {
      let x = p[0] * cr - p[1] * sr, y = p[0] * sr + p[1] * cr, z = p[2];
      const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2;
      const x2 = x * cy + z * sy; z = -x * sy + z * cy; x = x2;
      return [x + c[0], y + c[1], z + c[2]];
    };
  };

  function shardGeo(seed) {
    const rnd = FX.rng(seed * 131 + 7);
    const n = 7 + Math.floor(rnd() * 3);
    const rim = Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.2 + 0.6 * rnd()) / n) * Math.PI * 2;
      const r = (i % 2 ? 0.24 + 0.3 * rnd() : 0.55 + 0.4 * rnd()) * (1 + 0.5 * Math.pow(Math.abs(Math.cos(a)), 6));
      return [Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.42, (rnd() - 0.5) * 0.13];
    });
    const th = 0.045 + 0.04 * rnd();
    const face = (z) => rim.map((p) => [p[0] * 0.82, p[1] * 0.66, p[2] + z]);
    const front = face(th), back = face(-th);
    const positions = [], normals = [];
    const tri = (a, b, c, wall = 1) => {
      let nn = v3.norm(v3.cross(v3.sub(b, a), v3.sub(c, a)));
      const m = v3.add(a, v3.add(b, c));
      if (v3.dot(nn, m) < 0) nn = v3.scale(nn, -1);
      nn = v3.scale(nn, wall);
      for (const p of [a, b, c]) { positions.push(...p); normals.push(...nn); }
    };
    const cf = [0.1 * (rnd() - 0.5), 0.03 * (rnd() - 0.5), th * 1.6], cb = [0.08 * (rnd() - 0.5), 0, -th * 1.2];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(cf, front[i], front[j]);
      tri(cb, back[j], back[i]);
      tri(front[i], rim[i], rim[j], 2); tri(front[i], rim[j], front[j], 2);
      tri(rim[i], back[i], back[j], 2); tri(rim[i], back[j], rim[j], 2);
    }
    return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: Uint32Array.from({ length: positions.length / 3 }, (_, i) => i) };
  }

  function bladeGeo() {
    const pos = [], tris = [];
    for (let i = 0; i <= 5; i++) {
      const y = i / 5, w = 0.095 * (1 - y * y) + 0.012, z = 0.42 * y * y;
      pos.push([-w, y, z], [0, y, z + w * 0.7], [w, y, z]);
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 3, b = a + 3;
      tris.push(a, a + 1, b + 1, a, b + 1, b, a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
    }
    return mergeGeo([[finishGeo(pos, tris), 1]]);
  }

  function sprigGeo() {
    const rnd = FX.rng(424), pos = [], tris = [];
    const quad = (a, b, c, d) => { const k = pos.length; pos.push(a, b, c, d); tris.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    quad([-0.5, 0.012, 0.006], [0.5, 0.008, 0.002], [0.5, 0.008, -0.002], [-0.5, 0.012, -0.006]);
    for (let i = 0; i < 34; i++) {
      const u = -0.48 + (i / 34) * 0.98, side = i % 2 ? 1 : -1, len = 0.11 + 0.13 * rnd() * (1 - Math.max(u, 0));
      const lean = 0.55 + 0.5 * rnd(), tip = [u + Math.cos(lean) * len, 0.01 + (rnd() - 0.4) * 0.07, side * Math.sin(lean) * len];
      quad([u - 0.014, 0.012, 0], [u + 0.018, 0.012, 0], [tip[0] + 0.006, tip[1], tip[2]], [tip[0] - 0.006, tip[1], tip[2]]);
    }
    return mergeGeo([[finishGeo(pos, tris), 1]]);
  }

  function buildFracture(N = 512) {
    const rnd = FX.rng(5150);
    const E = TEAR_E, I = IMPACT;
    const segs = [];
    const push = (pts, arcs, ws) => {
      for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], arcs[i], arcs[i + 1], ws[i], ws[i + 1]]);
    };
    const walk = (from, heading, maxLen, stopR, wander) => {
      const pts = [from.slice()], arc = [0];
      let h = heading, len = 0, p = from.slice();
      while (len < maxLen && Math.hypot(p[0], p[1]) < stopR) {
        const step = 0.06 + rnd() * 0.1;
        h += (rnd() - 0.5) * wander;
        if (rnd() < 0.14) h += (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.45);
        h += Math.atan2(Math.sin(heading - h), Math.cos(heading - h)) * 0.42;
        p = [p[0] + Math.cos(h) * step, p[1] + Math.sin(h) * step];
        len += step;
        pts.push(p); arc.push(len);
      }
      return { pts, arc, len };
    };
    const at = (br, s) => {
      let i = 1;
      while (i < br.arc.length - 1 && br.arc[i] < s) i++;
      const u = FX.sat((s - br.arc[i - 1]) / Math.max(br.arc[i] - br.arc[i - 1], 1e-6));
      return [FX.lerp(br.pts[i - 1][0], br.pts[i][0], u), FX.lerp(br.pts[i - 1][1], br.pts[i][1], u)];
    };
    const angles = [-0.34, -0.9, -1.22, -1.55, -2.0, -2.5, -3.05, 2.7, 2.1, 1.5, 0.95, 0.42];
    const short = [false, false, true, false, true, false, true, false, true, false, true, false];
    const mains = angles.map((a, i) => walk(I, a + (rnd() - 0.5) * 0.12, short[i] ? 0.55 + rnd() * 0.75 : 3.6, R0 * 1.08, 0.75));
    const lag = [0.0, 0.22, 0.3, 0.05, 0.18, 0.4, 0.35, 0.28, 0.2, 0.55, 0.25, 0.12];
    for (let j = 0; j < mains.length; j++) {
      const br = mains[j];
      push(br.pts, br.arc.map((s) => s + lag[j]), br.arc.map((s) => FX.lerp(0.018, 0.003, Math.pow(FX.sat(s / br.len), 0.6))));
      const forks = br.len > 1.4 ? (short[j] ? 1 : 2) : 1;
      for (let f = 0; f < forks; f++) {
        const s0 = br.len * (0.12 + 0.72 * (f + rnd()) / forks);
        const i = br.arc.findIndex((a) => a >= s0);
        const d = [br.pts[i][0] - br.pts[i - 1][0], br.pts[i][1] - br.pts[i - 1][1]];
        const h = Math.atan2(d[1], d[0]) + (rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 0.55);
        const tw = walk(br.pts[i], h, 0.15 + rnd() * 0.55, R0 * 1.05, 1.0);
        push(tw.pts, tw.arc.map((s) => br.arc[i] + lag[j] + s), tw.arc.map((s) => FX.lerp(0.011, 0.0, s / tw.len)));
      }
    }
    for (let k = 0; k < mains.length; k++) {
      const A = mains[k], B = mains[(k + 1) % mains.length];
      const base = k % 2 ? [0.27, 0.6, 1.05, 1.7, 2.15] : [0.42, 0.85, 1.35, 1.95];
      for (const r of base) {
        const d1 = r * (0.82 + rnd() * 0.36);
        const d2 = d1 * (rnd() < 0.5 ? 0.62 + rnd() * 0.24 : 1.16 + rnd() * 0.3);
        if (d1 > A.len * 0.95 || d2 > B.len * 0.95) continue;
        const P = at(A, d1), Q = at(B, d2);
        const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
        const nx = -(Q[1] - P[1]) / L, ny = (Q[0] - P[0]) / L;
        const bulge = (rnd() - 0.5) * 0.36 * L;
        let pts = [P, [(P[0] + Q[0]) / 2 + nx * bulge, (P[1] + Q[1]) / 2 + ny * bulge], Q];
        for (let l = 0; l < 3; l++) {
          const next = [pts[0]];
          for (let i = 0; i + 1 < pts.length; i++) {
            const a = pts[i], b = pts[i + 1];
            const sx = -(b[1] - a[1]), sy = b[0] - a[0];
            const j = (rnd() - 0.5) * 0.34;
            next.push([(a[0] + b[0]) / 2 + sx * j, (a[1] + b[1]) / 2 + sy * j], b);
          }
          pts = next;
        }
        const s = [0];
        for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const tot = s[s.length - 1];
        push(pts, s.map((v) => Math.min(d1 + lag[k] + v, d2 + lag[(k + 1) % mains.length] + tot - v) + 0.1),
          s.map((v) => 0.001 + 0.0065 * FX.smoothstep(0, 0.25, v / tot) * FX.smoothstep(1, 0.75, v / tot)));
      }
    }

    const px = (2 * E) / N;
    const A = new Float32Array(N * N * 4);
    for (let i = 0; i < N * N; i++) A[i * 4] = 1;
    const reach = 0.2;
    for (const [ax, ay, bx, by, s0, s1, w0, w1] of segs) {
      const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach + E) / px)), x1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + reach + E) / px));
      const y0 = Math.max(0, Math.floor((Math.min(ay, by) - reach + E) / px)), y1 = Math.min(N - 1, Math.ceil((Math.max(ay, by) + reach + E) / px));
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
      for (let y = y0; y <= y1; y++) {
        const qy = (y + 0.5) * px - E;
        for (let x = x0; x <= x1; x++) {
          const qx = (x + 0.5) * px - E;
          let u = ((qx - ax) * dx + (qy - ay) * dy) / l2;
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          const d = Math.hypot(qx - ax - dx * u, qy - ay - dy * u);
          const o = (y * N + x) * 4;
          if (d < A[o]) { A[o] = d; A[o + 1] = s0 + (s1 - s0) * u; A[o + 2] = w0 + (w1 - w0) * u; }
        }
      }
    }

    const label = new Int32Array(N * N).fill(-1);
    const stack = new Int32Array(N * N);
    const comps = [];
    const wall = px * 0.9, open = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) {
      const qx = ((i % N) + 0.5) * px - E, qy = (((i / N) | 0) + 0.5) * px - E;
      open[i] = A[i * 4] >= wall && Math.hypot(qx, qy) <= R0 * 1.02 ? 1 : 0;
    }
    for (let seed = 0; seed < N * N; seed++) {
      if (label[seed] !== -1 || !open[seed]) continue;
      const id = comps.length;
      const cells = [];
      let sp = 0;
      stack[sp++] = seed; label[seed] = id;
      while (sp) {
        const c = stack[--sp];
        cells.push(c);
        const x = c % N, y = (c / N) | 0;
        for (const n of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, y > 0 ? c - N : -1, y < N - 1 ? c + N : -1]) {
          if (n >= 0 && label[n] === -1 && open[n]) { label[n] = id; stack[sp++] = n; }
        }
      }
      comps.push(cells);
    }
    const keep = comps.map((c, i) => [c.length, i]).filter((c) => c[0] > 60).sort((a, b) => b[0] - a[0]).slice(0, 48).map((c) => c[1]);
    const remap = new Int32Array(comps.length).fill(-1);
    keep.forEach((old, i) => { remap[old] = i; });
    let queue = [];
    for (let i = 0; i < N * N; i++) {
      label[i] = label[i] >= 0 ? remap[label[i]] : -1;
      if (label[i] >= 0) queue.push(i);
    }
    for (let head = 0; head < queue.length; head++) {
      const c = queue[head], x = c % N, y = (c / N) | 0;
      for (const n of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, y > 0 ? c - N : -1, y < N - 1 ? c + N : -1]) {
        if (n >= 0 && label[n] < 0) { label[n] = label[c]; queue.push(n); }
      }
    }

    const count = keep.length;
    const sum = Array.from({ length: count }, () => [0, 0, 0, 0, 0, 0]);
    const rim = new Int32Array(count);
    for (let i = 0; i < N * N; i++) {
      const s = sum[label[i]];
      const qx = ((i % N) + 0.5) * px - E, qy = (((i / N) | 0) + 0.5) * px - E;
      s[3] += qx; s[4] += qy; s[5]++;
      const rr = qx * qx + qy * qy;
      if (rr < R0 * R0 * 1.05) { s[0] += qx; s[1] += qy; s[2]++; }
      if (rr > R0 * R0 * 0.88 && rr < R0 * R0) rim[label[i]]++;
    }
    const centre = sum.map((s) => (s[2] > 20 ? [s[0] / s[2], s[1] / s[2]] : [s[3] / s[5], s[4] / s[5]]));
    const dist = centre.map((c) => Math.hypot(c[0] - I[0], c[1] - I[1]));
    const frontT = (x, y, ahead) => {
      const a = Math.atan2(y - I[1], x - I[0]), c = Math.cos(a), s = Math.sin(a);
      const teeth = (noise3(c * 3.5 + 7, s * 3.5, 0.3) - 0.5) * 0.3 + (noise3(c * 11 + 3, s * 11, 2.1) - 0.5) * 0.24;
      const d = Math.hypot(x - I[0], y - I[1]), young = 1 - FX.smoothstep(0.12, 0.75, d);
      const lx = (x - I[0]) * 0.8 + (y - I[1]) * 0.6, ly = (y - I[1]) * 0.8 - (x - I[0]) * 0.6;
      const rr = Math.hypot(lx * (1 - 0.12 * young), ly * (1 + 0.16 * young)) * (1 + teeth * (1 - 0.8 * young)) + (noise3(x * 7, y * 7, 1.7) - 0.5) * 0.14 - ahead * (1 - 0.85 * young);
      return 2.575 + 0.55 * Math.pow(FX.sat(rr / 2.75), 0.8);
    };
    const beyond = (x, y) => {
      const a = Math.atan2(y, x), c = Math.cos(a), s = Math.sin(a);
      const deep = 0.16 + 0.42 * Math.max(noise3(c * 2.6 + 1.3, s * 2.6, 6.6) - 0.4, 0) + 0.22 * (noise3(x * 4.3, y * 4.3, 2.9) - 0.5) +
        0.12 * (noise3(x * 13, y * 13, 5.1) - 0.5);
      return R0 - Math.hypot(x, y) - deep;
    };
    const clingT = (x, y) => {
      const over = beyond(x, y);
      return over <= 0 ? 9 : 3.09 - 0.24 * Math.pow(FX.sat(over / 1.1), 0.7) + 0.04 * (noise3(x * 6, y * 6, 1.2) - 0.5);
    };
    const shards = new Float32Array(48 * 4);
    const times = new Float32Array(count);
    let first = 0;
    for (let i = 0; i < count; i++) if (dist[i] < dist[first]) first = i;
    for (let i = 0; i < count; i++) {
      rnd();
      const t = i === first ? 2.575 : Math.min(frontT(centre[i][0], centre[i][1], 0), clingT(centre[i][0], centre[i][1]));
      times[i] = t;
      const spinK = (rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 1.3);
      shards.set([centre[i][0], centre[i][1], t, rim[i] > 30 ? 0 : spinK], i * 4);
    }

    const other = new Int32Array(N * N).fill(-1);
    queue = [];
    const depth = new Uint8Array(N * N);
    for (let c = 0; c < N * N; c++) {
      const x = c % N, y = (c / N) | 0;
      for (const n of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, y > 0 ? c - N : -1, y < N - 1 ? c + N : -1]) {
        if (n >= 0 && label[n] !== label[c]) { other[c] = label[n]; queue.push(c); break; }
      }
    }
    for (let head = 0; head < queue.length; head++) {
      const c = queue[head], x = c % N, y = (c / N) | 0;
      if (depth[c] >= 16) continue;
      for (const n of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, y > 0 ? c - N : -1, y < N - 1 ? c + N : -1]) {
        if (n >= 0 && other[n] < 0 && label[n] === label[c]) { other[n] = other[c]; depth[n] = depth[c] + 1; queue.push(n); }
      }
    }
    const span = new Float32Array(48), near = new Float32Array(48).fill(9);
    for (let i = 0; i < N * N; i++) {
      const me = label[i];
      const qx = ((i % N) + 0.5) * px - E, qy = (((i / N) | 0) + 0.5) * px - E;
      if (qx * qx + qy * qy > R0 * R0 * 1.02) continue;
      span[me] = Math.max(span[me], Math.hypot(qx - centre[me][0], qy - centre[me][1]));
      near[me] = Math.min(near[me], Math.hypot(qx - I[0], qy - I[1]));
    }
    const B = new Float32Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      const me = label[i], nb = other[i] < 0 ? me : other[i];
      const qx = ((i % N) + 0.5) * px - E, qy = (((i / N) | 0) + 0.5) * px - E;
      B[i * 4] = me; B[i * 4 + 1] = Math.min(frontT(qx, qy, 0.09 * Math.exp(-A[i * 4] / 0.03)), clingT(qx, qy)); B[i * 4 + 2] = times[nb];
      B[i * 4 + 3] = beyond(qx, qy);
    }
    let soft = Float32Array.from({ length: N * N }, (_, i) => Math.min(B[i * 4 + 1], 3.35));
    for (let pass = 0; pass < 3; pass++) for (const [step, line] of [[1, N], [N, 1]]) {
      const next = new Float32Array(N * N), at = (l, k) => l * line + FX.clamp(k, 0, N - 1) * step;
      for (let l = 0; l < N; l++) {
        let s = 0;
        for (let k = -4; k <= 4; k++) s += soft[at(l, k)];
        for (let k = 0; k < N; k++) { next[at(l, k)] = s / 9; s += soft[at(l, k + 5)] - soft[at(l, k - 4)]; }
      }
      soft = next;
    }
    for (let i = 0; i < N * N; i++) B[i * 4 + 1] = soft[i];
    const reached = (g, from) => {
      const r = new Float32Array(N * N).fill(1e9);
      for (let i = 0; i < N * N; i++) if (from(((i % N) + 0.5) * px - E, (((i / N) | 0) + 0.5) * px - E)) r[i] = g[i];
      for (let moved = true, pass = 0; moved && pass < 90; pass++) {
        moved = false;
        for (let y = 1; y < N; y++) for (let i = y * N + 1, end = i + N - 1; i < end; i++) {
          const m = r[i - 1] < r[i - N] ? r[i - 1] : r[i - N];
          if (m < r[i] && g[i] < r[i]) { r[i] = m > g[i] ? m : g[i]; moved = true; }
        }
        for (let y = N - 2; y >= 0; y--) for (let i = y * N + N - 2, end = y * N; i >= end; i--) {
          const m = r[i + 1] < r[i + N] ? r[i + 1] : r[i + N];
          if (m < r[i] && g[i] < r[i]) { r[i] = m > g[i] ? m : g[i]; moved = true; }
        }
      }
      return r;
    };
    const opens = reached(Float32Array.from({ length: N * N }, (_, i) => B[i * 4 + 1]), (x, y) => Math.hypot(x - I[0], y - I[1]) < 0.03);
    const holds = reached(opens.map((v) => -v), (x, y) => Math.hypot(x, y) > R0 * 0.985);
    for (let i = 0; i < N * N; i++) B[i * 4 + 1] = Math.min(-holds[i], 9);
    return { a: A, b: B, shards, reach: span, count, mains: mains.map((m) => m.pts) };
  }

  const paveD = (x, z) => Math.max(Math.abs(x) - 6.3, z - 5.7, -7.8 - z) +
    0.8 * Math.sin(x * 0.83 + 1.7) * Math.sin(z * 0.61 + 0.4) + 0.45 * Math.sin(x * 1.9 - z * 1.3) + 0.3 * Math.sin(z * 2.7 + 2 * Math.sin(x * 1.1));

  function buildSet(detail) {
    let rng = FX.rng(90210);
    const rnd = () => rng();
    const vouss = [], pillar = [], plain = [];
    const tint = () => 0.74 + rnd() * 0.5;
    let seed = 1;
    const seg = 0.062 / detail;
    const add = (list, half, map, opts = {}) => list.push([blockGeo({ half, seed: seed++, seg, map, ...opts }), tint()]);
    const laid = [];
    const extrados = (x) => (Math.abs(x) < ROUT - 0.02 ? CY + Math.sqrt(ROUT * ROUT - x * x) : -1e9);
    const held = (x0, x1, bottom) => {
      let n = 0;
      for (let i = 0; i < 12; i++) {
        const x = x0 + ((i + 0.5) / 12) * (x1 - x0);
        if (bottom < 0.06 || extrados(x) >= bottom - 0.05 || laid.some((b) => x >= b.x0 && x <= b.x1 && Math.abs(b.top - bottom) < 0.07)) n++;
      }
      return n / 12;
    };

    for (const s of [-1, 1]) {
      const x = s * 2.43;
      add(pillar, [0.5, 0.15, 0.56], place([x, 0.14, 0], rnd() * 0.04 - 0.02), { r: 0.05, chips: 5 });
      const ys = [0.3, 0.78, 1.24, 1.93];
      for (let k = 0; k < 3; k++) {
        add(pillar, [0.335, (ys[k + 1] - ys[k]) / 2 - 0.007, 0.42], place([x + (rnd() - 0.5) * 0.02, (ys[k] + ys[k + 1]) / 2, (rnd() - 0.5) * 0.015], (rnd() - 0.5) * 0.02), { chips: 4, chip: 0.11 });
      }
      add(pillar, [0.4, 0.11, 0.52], place([x, 2.035, 0]), { r: 0.04, chips: 4 });
    }
    const N = 13, dth = Math.PI / N;
    for (let j = 0; j < N; j++) {
      const key = j === 6;
      const r0 = RIN, r1 = key ? 2.98 : ROUT - (j % 3) * 0.035;
      const rm = (r0 + r1) / 2, thc = (j + 0.5) * dth;
      const zo = (key ? 0.05 : 0) + (rnd() - 0.5) * 0.015;
      add(vouss, [dth * 0.5 * rm - 0.008, (r1 - r0) / 2, key ? 0.46 : 0.4], (p) => {
        const th = thc - p[0] / rm, r = rm + p[1];
        return [Math.cos(th) * r, CY + Math.sin(th) * r, p[2] + zo];
      }, { amp: 0.011, chips: 3, chip: 0.1 });
    }
    const COURSES = [0, 0.42, 0.78, 1.24, 1.56, 2.03, 2.36, 2.8, 3.1, 3.52, 3.86, 4.28, 4.62, 5.06, 5.36, 5.82, 6.2];
    const core = [], rubble = [];
    const coreBox = (hx, hy, hz, map, planes) => core.push([blockGeo({ half: [hx, hy, hz], seed: seed++, seg: 0.2 / detail, r: 0.03, amp: 0.03, chips: 4, chip: 0.12, map, planes }), 0.9]);
    const chunkAt = (list, c, size, t = 0.9) => list.push([blockGeo({ half: [size, size * (0.5 + 0.3 * rnd()), size * (0.6 + 0.4 * rnd())], seed: seed++, seg: Math.max(size * 0.45, 0.035), r: size * 0.2, amp: size * 0.16, chips: 3, chip: size * 0.6,
      map: place(c, rnd() * 6.3, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9), planes: breaks(seed * 13 + 1, [size, size * 0.65, size * 0.8], [[0, 0.02 * size, 0.5 * size], [2, 0.0, 0.3 * size]], size * 0.12) }), t * (0.8 + 0.35 * rnd())]);
    const stone = (x0, x1, y, hh, z, o = {}) => {
      const w = x1 - x0, cx = (x0 + x1) / 2, cy = y + hh / 2;
      const hx = w / 2 - 0.012, hy = hh / 2 - 0.01, hz = 0.235 + rnd() * 0.045;
      const planes = [];
      let cut = null;
      if (o.prof) {
        const sl = (o.prof(cx + 0.15) - o.prof(cx - 0.15)) / 0.3, py = o.prof(cx) - cy;
        if (py < hy - 0.015) {
          const n = v3.norm([-FX.clamp(sl, -0.45, 0.45) + (rnd() - 0.5) * 0.4, 1, (rnd() - 0.5) * 0.55]);
          cut = [n, n[1] * Math.max(py, -hy * 0.45)];
          planes.push([cut[0], cut[1], 0.04]);
        }
      }
      if (o.end) {
        const n = v3.norm([o.end, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.7]);
        planes.push([n, v3.dot(n, [o.end * (hx - 0.03 - rnd() * 0.13), 0, 0]), 0.045]);
      }
      const j = o.jitter ?? 0.05, tilt = planes.length && rnd() < 0.75 ? (0.05 + rnd() * 0.11) * (rnd() < 0.5 ? -1 : 1) : 0;
      const yaw = (rnd() - 0.5) * j + tilt * 0.3, pitch = (rnd() - 0.5) * j * 0.4, roll = (rnd() - 0.5) * j * 0.35 + tilt * 0.55;
      add(plain, [hx, hy, hz], place([cx, cy, z], yaw, pitch, roll), { chips: 4, chip: 0.09 + rnd() * 0.07, amp: 0.015 + rnd() * 0.012, seg: seg * 1.2, r: 0.02 + rnd() * 0.035, planes });
      const headY = (x) => (cut ? cy + FX.clamp((cut[1] - cut[0][0] * (x - cx)) / cut[0][1], -hy, hy) : y + hh);
      laid.push({ x0, x1, bottom: y, top: y + hh, z: z + hz, tall: !!o.tall, side: Math.sign(cx), headY });
      coreBox(hx + 0.02, hy + 0.012, hz - 0.055, place([cx, cy, z - 0.01]), cut ? [[cut[0], cut[1] - 0.035, 0.05]] : undefined);
      if (cut && rnd() < 0.55) {
        const lx = (rnd() - 0.5) * hx, lz = (rnd() - 0.5) * 0.18, [n, d] = cut;
        const ly = Math.min((d - n[0] * lx - n[2] * lz) / n[1], hy);
        chunkAt(rubble, [cx + lx, cy + ly - 0.012, z + lz - 0.03], 0.035 + rnd() * 0.045);
      }
    };
    for (const s of [-1, 1]) {
      const hump = (ax, c, w, h) => h * Math.exp(-(((ax - c) / w) ** 2));
      const prof = (x) => (s < 0 ? 3.55 - (Math.abs(x) - 2.9) * 0.62 + hump(Math.abs(x), 5.05, 0.42, 1.5) - hump(Math.abs(x), 4.2, 0.34, 0.7) + hump(Math.abs(x), 3.3, 0.35, 0.55)
        : 2.75 - (Math.abs(x) - 2.9) * 0.45 - hump(Math.abs(x), 4.35, 0.4, 0.9) + hump(Math.abs(x), 3.45, 0.3, 0.6))
        + (noise3(x * 1.3, 3.1 + s, 0.5) - 0.5) * 0.8 + (noise3(x * 3.4, 1.2, 2.2 + s) - 0.5) * 0.4;
      for (let c = 0; c < 13; c++) {
        const y = COURSES[c], h = COURSES[c + 1] - y;
        let ax = 2.93 + rnd() * 0.14;
        while (ax < 5.6) {
          const span = (b) => (b.side === s ? [Math.min(Math.abs(b.x0), Math.abs(b.x1)), Math.max(Math.abs(b.x0), Math.abs(b.x1))] : null);
          const here = laid.find((b) => b.tall && b.side === s && y < b.top - 0.05 && y >= b.bottom && ax >= span(b)[0] - 0.05 && ax < span(b)[1] - 0.03);
          if (here) { ax = span(here)[1]; continue; }
          let w = rnd() < 0.13 ? 0.95 + rnd() * 0.32 : 0.32 + rnd() * 0.6;
          const next = laid.find((b) => b.tall && b.side === s && y < b.top - 0.05 && y >= b.bottom && span(b)[0] > ax && span(b)[0] < ax + w);
          if (next) w = span(next)[0] - ax;
          if (w < 0.18) { ax += w + 0.001; continue; }
          const two = rnd() < 0.11 && c < 10 && w < 0.7 && prof(s * (ax + w / 2)) > COURSES[c + 2] + 0.1;
          const x0 = s > 0 ? ax : -(ax + w), x1 = x0 + w, pm = prof((x0 + x1) / 2);
          const gap = rnd() < 0.05 && c > 1 && y + h > pm - 0.7;
          if (!gap && y + 0.13 < pm && held(x0, x1, y) >= 0.6) {
            stone(x0, x1, y, two ? COURSES[c + 2] - y : h, -0.28 + (rnd() - 0.5) * 0.11 - (rnd() < 0.08 ? 0.085 : 0), { prof, tall: two, end: ax + w > 5.55 ? s : 0 });
          } else if (gap && y + h < pm) coreBox(w / 2, h / 2, 0.19, place([(x0 + x1) / 2, y + h / 2, -0.3]));
          ax += w;
        }
      }
    }
    {
      const keepRng = rng, keepSeed = seed;
      rng = FX.rng(4242); seed = 9000;
      for (const s of [-1, 1]) for (let c = 0; c < 5; c++) {
        const y = COURSES[c], h = COURSES[c + 1] - y;
        const row = laid.filter((b) => b.side === s && y + 0.05 < b.top && y >= b.bottom - 0.01);
        const inner = Math.min(3.15, ...row.map((b) => Math.min(Math.abs(b.x0), Math.abs(b.x1))));
        const a = c === 4 || !(c % 2) ? 2.72 : 2.66, b = inner + 0.02;
        if (b - a < 0.08) continue;
        stone(s > 0 ? a : -b, s > 0 ? b : -a, y, h, -0.22 + (rnd() - 0.5) * 0.04, { jitter: 0.025 });
      }
      for (const s of [-1, 1]) for (let c = 5; c < 9; c++) {
        const y = COURSES[c], h = COURSES[c + 1] - y;
        const row = laid.filter((b) => b.side === s && y + 0.05 < b.top && y >= b.bottom - 0.01 && Math.min(Math.abs(b.x0), Math.abs(b.x1)) > 2.8);
        if (!row.length) continue;
        const inner = Math.min(...row.map((b) => Math.min(Math.abs(b.x0), Math.abs(b.x1))));
        const r = ROUT - 0.12, dy = y + h - CY;
        if (inner > 3.35 || dy >= r - 0.1) continue;
        const a = Math.sqrt(r * r - dy * dy), b = inner + 0.02;
        if (b - a < 0.08) continue;
        stone(s > 0 ? a : -b, s > 0 ? b : -a, y, h, -0.24 + (rnd() - 0.5) * 0.04, { jitter: 0.02 });
      }
      stone(-4.6, -3.92, 1.76, 0.8, -0.37, { jitter: 0.02 }); laid.pop();
      stone(-3.86, -3.5, 0.42, 0.36, -0.32, { jitter: 0.02 }); laid.pop();
      rng = keepRng; seed = keepSeed;
    }
    const HEAD = [[-3.4, 4.45], [-2.6, 4.55], [-1.7, 5.15], [-0.9, 5.36], [-0.2, 5.18], [0.45, 5.05], [1.15, 5.15], [1.75, 5.62], [2.1, 5.45], [2.45, 4.9], [3.0, 4.3]];
    const headAt = (x) => {
      let i = 1;
      while (i < HEAD.length - 1 && x > HEAD[i][0]) i++;
      const [ax, ay] = HEAD[i - 1], [bx, by] = HEAD[i];
      const h = FX.lerp(ay, by, FX.sat((x - ax) / (bx - ax))) + (noise3(x * 2.3, 8.1, 0.7) - 0.5) * 0.45 + (noise3(x * 7.1, 2.4, 5.0) - 0.5) * 0.18;
      return x > -1.9 && x < 1.35 ? Math.min(h, 5.42) : h;
    };
    for (let c = 9; c < 15; c++) {
      let x = -3.35 + rnd() * 0.2;
      const y = COURSES[c], h = COURSES[c + 1] - y;
      while (x < 2.9) {
        const w = 0.34 + rnd() * 0.5;
        const nx = FX.clamp(0, x, x + w), ny = Math.max(y - CY, 0);
        const over = y + 0.14 > headAt(x + w / 2);
        const taken = laid.some((b) => b.bottom < y + h - 0.05 && b.top > y + 0.05 && x < b.x1 - 0.03 && x + w > b.x0 + 0.03);
        if (Math.hypot(nx, ny) > 2.22 && !over && !taken && held(x, x + w, y) >= 0.58) {
          stone(x, x + w, y, h, -0.3 + (rnd() - 0.5) * 0.05, { prof: headAt, jitter: 0.028 });
        }
        x += w;
      }
    }
    {
      const keepRng = rng, keepSeed = seed;
      rng = FX.rng(5151); seed = 9600;
      const left = laid.filter((o) => o.side === -1);
      for (const o of left.filter((o) => o.bottom > 0.7 && o.x0 < -2.9)) {
        const x0 = o.x0 - 0.1;
        if (left.some((q) => q !== o && Math.abs(q.bottom - o.bottom) < 0.07 && x0 >= q.x0 && x0 <= q.x1)) continue;
        const b = left.find((q) => Math.abs(q.top - o.bottom) < 0.07 && x0 >= q.x0 && x0 <= q.x1);
        if (!b || rnd() < 0.25) continue;
        for (let i = 0, n = 2 + Math.floor(rnd() * 3); i < n; i++) {
          const size = 0.042 + rnd() * (i ? 0.035 : 0.07);
          const x = Math.max(b.x0 + size, o.x0 - size * 0.6 - rnd() * 0.12 * i);
          chunkAt(rubble, [x, b.headY(x) + size * 0.4 + (i ? 0 : rnd() * 0.04), b.z - 0.11 - rnd() * 0.2], size, 0.82);
        }
      }
      rng = keepRng; seed = keepSeed;
    }
    for (const s of [-1, 1]) coreBox(0.27, 0.95, 0.35, place([s * 2.43, 1.12, 0]));
    const archCore = blockGeo({ half: [Math.PI * 2.43 / 2 - 0.05, 0.25, 0.36], seed: seed++, seg: 0.13 / detail, r: 0.03, amp: 0.012, chips: 0,
      map: (p) => { const th = Math.PI / 2 - p[0] / 2.43, r = 2.44 + p[1]; return [Math.cos(th) * r, CY + Math.sin(th) * r, p[2]]; } });
    const talus = (cx, cz, n, rx, rz) => {
      for (let i = 0; i < n; i++) {
        const big = i < n * 0.45;
        const hx = big ? 0.16 + rnd() * 0.14 : 0.06 + rnd() * 0.08, hy = big ? 0.1 + rnd() * 0.07 : 0.04 + rnd() * 0.05, hz = big ? 0.12 + rnd() * 0.08 : 0.05 + rnd() * 0.06;
        const x = cx + (rnd() - 0.5) * 2 * rx, z = cz + (rnd() - 0.5) * 2 * rz;
        const planes = rnd() < 0.75 ? breaks(seed * 7 + 3, [hx, hy, hz], [[0, 0.0, hx * 0.45], [rnd() < 0.5 ? 1 : 2, 0.0, hy * 0.5]], 0.025) : undefined;
        add(big ? plain : rubble, [hx, hy, hz], place([x, hy * (0.35 + rnd() * 0.35), z], rnd() * 6.3, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.8), { r: 0.025 + rnd() * 0.03, seg: seg * 1.3, chips: 4, chip: 0.1, amp: 0.016, planes });
      }
    };
    talus(-4.6, 0.42, 9, 0.9, 0.32); talus(4.4, 0.38, 8, 0.8, 0.3);
    talus(-3.3, -1.05, 6, 0.8, 0.35); talus(3.7, -1.1, 6, 0.8, 0.35); talus(-5.9, 0.15, 5, 0.4, 0.4);
    const drums = [];
    for (const [bx, bz, head, len, r, br, up] of [[7.1, 1.45, -0.35, 0.82, 0.33, 0.12, 0], [5.25, 1.85, -2.95, 0.54, 0.32, 0.04, 1], [6.15, 2.15, 2.31, 0.7, 0.3, 0.05, 0]]) {
      const map = up ? place([bx, -0.05, bz], head, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.12)
        : place([bx + Math.cos(head) * len * 0.5, r - 0.07, bz - Math.sin(head) * len * 0.5], head, (rnd() - 0.5) * 0.08, Math.PI / 2 + (rnd() - 0.5) * 0.08);
      drums.push([columnGeo({ radius: r, height: len, seed: seed++, broken: br, flutes: 16, deep: 1.0, map, regular: true, bumpy: 0.45 }), 1.25 + rnd() * 0.25]);
    }
    const cap_ = place([4.55, -0.02, 1.05], 0.5, 0.2, -0.15);
    add(drums, [0.4, 0.075, 0.4], (p_) => cap_([p_[0], p_[1] + 0.2, p_[2]]), { r: 0.018, chips: 6, chip: 0.14, planes: breaks(91, [0.4, 0.075, 0.4], [[0, 0.05, 0.16]], 0.03) });
    add(drums, [0.31, 0.08, 0.31], (p_) => cap_([p_[0], p_[1] + 0.06, p_[2]]), { r: 0.079, chips: 3, chip: 0.1 });
    const piece = (P, half, c, planes, opts = {}) => add(drums, half, (p_) => P([p_[0] + c[0], p_[1] + c[1], p_[2] + c[2]]),
      { r: 0.02, seg: seg * 0.85, chips: 9, chip: 0.16, amp: 0.014, planes, ...opts });
    const pA = place([-5.18, 0.0, 3.1], 0.36, -0.1, -0.15), pB = place([-4.14, -0.035, 2.82], 0.2, 0.06, 0.025);
    piece(pA, [0.52, 0.165, 0.17], [0, 0.23, 0], breaks(7001, [0.52, 0.165, 0.17], [[0, 0.04, 0.3], [-10, 0.02, 0.12], [1, 0.0, 0.07]], 0.045));
    piece(pB, [0.42, 0.165, 0.17], [0, 0.158, 0], breaks(7002, [0.42, 0.165, 0.17], [[-10, 0.04, 0.26], [0, 0.03, 0.18], [2, 0.0, 0.08]], 0.045));
    piece(pB, [0.34, 0.036, 0.235], [-0.03, 0.352, 0.045], breaks(7003, [0.34, 0.036, 0.235], [[-10, 0.04, 0.2], [0, 0.02, 0.14]], 0.02), { chips: 6, chip: 0.1, r: 0.008 });
    seed += 1; rnd();
    for (const [x, y, z, hx, hy, hz, ry] of [[-5.62, 0.07, 3.22, 0.14, 0.1, 0.13, 0.7], [-4.68, 0.035, 3.12, 0.09, 0.05, 0.07, 2.1], [-4.55, 0.02, 2.98, 0.05, 0.035, 0.05, 4.0], [-4.86, 0.025, 3.27, 0.06, 0.04, 0.045, 1.2]]) {
      drums.push([blockGeo({ half: [hx, hy, hz], seed: 7100 + Math.round(ry * 10), seg: seg * 1.2, r: 0.02, chips: 5, chip: 0.14, amp: 0.016, map: place([x, y, z], ry, (ry % 1) - 0.5, 0.2) }), 1.05]);
    }
    talus(-5.9, 2.85, 4, 0.35, 0.4);

    const surface = (x, y) => {
      let z = -1e9;
      for (const b of laid) if (x >= b.x0 && x <= b.x1 && y >= b.bottom && y <= b.headY(x) - 0.02) z = Math.max(z, b.z + 0.012);
      for (const s of [-1, 1]) if (Math.abs(x - s * 2.43) < 0.34 && y < 1.92) z = Math.max(z, 0.43);
      for (const s of [-1, 1]) if (Math.abs(x - s * 2.43) < 0.4 && y >= 1.92 && y < 2.15) z = Math.max(z, 0.53);
      const r = Math.hypot(x, y - CY);
      if (y > CY && r >= RIN && r <= ROUT) z = Math.max(z, 0.41);
      return z;
    };
    const stemPos = [], stemTris = [], ivy = [];
    const tube = (pts, r0, r1) => {
      const base = stemPos.length;
      for (let i = 0; i < pts.length; i++) {
        const d = v3.norm(v3.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
        const u = v3.norm(v3.cross(d, [0, 0, 1])), w = v3.cross(d, u), r = FX.lerp(r0, r1, i / (pts.length - 1));
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          stemPos.push(v3.add(pts[i], v3.add(v3.scale(u, Math.cos(a) * r), v3.scale(w, Math.sin(a) * r))));
        }
      }
      for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 5; k++) {
        const A = base + i * 5 + k, B = base + i * 5 + ((k + 1) % 5);
        stemTris.push(A, B, B + 5, A, B + 5, A + 5);
      }
    };
    const ivyRng = FX.rng(3131), keepRng = rng;
    rng = ivyRng;
    const leaf = (lx, ly, fade) => {
      const sz = surface(lx, ly);
      if (sz < -100) return;
      const roll = -Math.PI / 2 + (rnd() - 0.5) * 2.4;
      const q = qMul(qAxis([1, 0, 0], 0.15 + (rnd() - 0.5) * 0.9), qMul(qAxis([0, 1, 0], (rnd() - 0.5) * 0.9), qAxis([0, 0, 1], roll)));
      const g = 0.45 + rnd() * 0.95, size = (0.042 + rnd() * rnd() * 0.04) * (0.65 + 0.35 * fade);
      const cx = lx + Math.cos(roll) * size * 0.45, cy = ly + Math.sin(roll) * size * 0.45;
      ivy.push([cx, cy, sz + 0.01 + rnd() * 0.024, size, ...q, 0.058 * g, 0.116 * g, 0.03 * g, rnd()]);
      if (rnd() < 0.4) rnd();
    };
    const twig = (x, y, fade) => {
      const a = (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.6) * 1.3, len = (0.05 + rnd() * 0.09) * fade;
      const pts = [];
      for (let i = 0; i <= 3; i++) {
        const u = i / 3, tx = x + Math.cos(a) * len * u, ty = y + Math.sin(a) * len * u - 0.02 * u * u;
        const sz = surface(tx, ty);
        if (sz < -100) break;
        pts.push([tx, ty, sz + 0.004]);
        if (i > 0) for (let l = 0; l < 2; l++) if (rnd() < 0.8) leaf(tx + (rnd() - 0.5) * 0.035, ty + (rnd() - 0.5) * 0.035, fade);
      }
      if (pts.length > 2) tube(pts, 0.0022, 0.0012);
    };
    const vine = (x0, y0, len, r0, depth, up = false) => {
      let x = x0, y = y0, drift = (rnd() - 0.5) * 0.9, run = 0, k = 0;
      const pts = [];
      while (run < len) {
        const step = 0.042;
        drift += (rnd() - 0.5) * 0.7;
        drift *= 0.86;
        let nx = x + drift * step, ny = y + (up ? 1 : -1) * step * (0.75 + 0.3 * rnd());
        if (surface(nx, ny) < -100) { nx = x - drift * step * 1.4; drift = -drift * 0.5; }
        if (ny < 0.02 || surface(nx, ny) < -100) break;
        x = nx; y = ny; run += step; k++;
        pts.push([x, y, surface(x, y) + 0.003 + r0]);
        const fade = 1 - (run / len) * (up ? 0.75 : 0.55);
        for (let l = 0; l < 3; l++) if (rnd() < 0.66 * fade + 0.08) leaf(x + (rnd() - 0.5) * 0.055, y + (rnd() - 0.5) * 0.05, fade);
        if (k % 4 === 2) twig(x, y, fade);
        if (depth === 0 && rnd() < 0.035 && run < len * 0.7) vine(x, y, len * (0.25 + rnd() * 0.3), r0 * 0.6, 1, up);
      }
      if (pts.length > 2) tube(pts, r0, r0 * 0.35);
    };
    const topAt = (x) => {
      let y = -1;
      for (const b of laid) if (x >= b.x0 && x <= b.x1) y = Math.max(y, b.headY(x) - 0.02);
      return y;
    };
    for (const [x, len] of [[-3.05, 2.9], [-3.3, 1.7], [-4.25, 2.0], [-4.6, 1.4], [-2.45, 1.5], [-1.45, 0.7], [1.2, 0.9], [1.95, 1.2], [3.1, 2.1], [3.95, 1.5], [-2.75, 1.1]]) {
      const y = topAt(x);
      if (y > 0.3) vine(x, y - 0.02, len, 0.0085, 0);
    }
    for (const [x, len] of [[-2.05, 1.6], [-1.7, 0.9], [2.3, 1.1], [0.95, 0.55]]) vine(x, CY + Math.sqrt(ROUT * ROUT - x * x) - 0.04, len, 0.0075, 0);
    vine(2.66, 2.1, 1.5, 0.005, 0);
    vine(-2.7, 2.12, 0.9, 0.0045, 0);
    for (const [x, len] of [[-1.25, 0.55], [-2.42, 1.15], [1.62, 0.6], [2.44, 0.95], [-1.95, 0.75], [1.42, 0.45], [2.12, 1.3], [-2.66, 1.5]]) vine(x, CY + Math.sqrt(Math.max(ROUT * ROUT - x * x, 0.04)) - 0.02, len, 0.006, 0);
    for (const [x, len] of [[-3.75, 1.3], [-5.0, 0.9], [-2.4, 0.8], [2.95, 1.1], [4.55, 0.8]]) vine(x, 0.03, len, 0.0055, 0, true);
    rng = keepRng;

    const moss = [];
    const cushion = (x, y, z, k, on) => {
      const keep_ = (v, a) => { const m = on ? Math.min(a * 1.05, (on.x1 - on.x0) / 2) : 0; return on ? FX.clamp(v, on.x0 + m, on.x1 - m) : v; };
      const n = 1 + Math.floor(rnd() * 3.5);
      for (let i = 0; i < n; i++) {
        const a = (0.022 + rnd() * rnd() * 0.07) * k, hy = a * (0.22 + rnd() * 0.22), c = a * (0.45 + rnd() * 0.55);
        moss.push([blockGeo({ half: [a, hy, c], seed: seed++, seg: Math.max(a * 0.42, 0.014), r: hy * 0.95, amp: hy * 0.55, chips: 2, chip: a * 0.7,
          map: place([keep_(x + (rnd() - 0.5) * 0.14 * k, a), y + hy * (0.25 - rnd() * 0.3), z + (rnd() - 0.5) * 0.08 * k], rnd() * 6.3, (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.25) }), 1]);
      }
    };
    const covered = (b) => laid.some((o) => o !== b && Math.abs(o.bottom - b.top) < 0.08 && o.x0 < b.x1 - 0.08 && o.x1 > b.x0 + 0.08);
    for (const b of laid) {
      const m = (b.x0 + b.x1) / 2;
      if (!covered(b)) for (let j = 0; j < 2; j++) if (rnd() < 0.66) { const x = m + (rnd() - 0.5) * (b.x1 - b.x0) * 0.8; cushion(x, b.headY(x) - 0.024, b.z - 0.05 - rnd() * 0.2, 1.2, b); }
      if (rnd() < 0.09) cushion(m + (rnd() - 0.5) * 0.2, b.bottom + 0.02, b.z - 0.005, 0.55);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 18; i++) cushion(s * (2.0 + rnd() * 2.9), 0.012, (rnd() < 0.7 ? 0.02 : -0.55) + rnd() * 0.5, 0.75 + rnd() * 0.5);
    for (let i = 0; i < 10; i++) cushion(3.7 + rnd() * 2.6, 0.02 + rnd() * 0.3 * (rnd() < 0.4 ? 1 : 0), 0.85 + rnd() * 1.5, 0.7);

    const rootPos = [], rootTris = [];
    const root = (pts, r0, r1) => {
      const base = rootPos.length, K = 9, path = [];
      for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 8; k++) {
        const u = k / 8, p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
        const cr = (a, b, c, d) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
        path.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
      }
      path.push(pts[pts.length - 1]);
      for (let i = 0; i < path.length; i++) {
        const f = i / (path.length - 1), r = FX.lerp(r0, r1, Math.pow(f, 0.8)) * (0.65 + 0.55 * noise3(f * 13, r0 * 40, 1.3) + 0.35 * noise3(f * 41, r0 * 23, 2.9));
        const [x, z] = path[i], [ax, az] = path[Math.max(i - 1, 0)], [bx, bz] = path[Math.min(i + 1, path.length - 1)];
        const d = v3.norm([bx - ax, 0, bz - az]), side = [-d[2], 0, d[0]];
        const lift = r * (0.25 + 0.7 * noise3(f * 5.0, r0 * 90, 7.1) - 0.45 * f - 1.9 * FX.smoothstep(0.62, 0.96, f));
        for (let k = 0; k < K; k++) {
          const a = (k / K) * Math.PI * 2, rr = r * (1 + 0.45 * (noise3(Math.cos(a) * 2.3 + f * 19, Math.sin(a) * 2.3, r0 * 17) - 0.5));
          rootPos.push([x + side[0] * Math.cos(a) * rr, lift + Math.sin(a) * rr * 0.8, z + side[2] * Math.cos(a) * rr]);
        }
      }
      for (let i = 0; i + 1 < path.length; i++) for (let k = 0; k < K; k++) {
        const A = base + i * K + k, B = base + i * K + ((k + 1) % K);
        rootTris.push(A, A + K, B + K, A, B + K, B);
      }
    };
    root([[-7.6, 0.4], [-6.0, 1.3], [-5.2, 2.2], [-4.35, 2.15]], 0.12, 0.008);
    root([[-7.0, 4.6], [-5.6, 5.0], [-4.7, 4.55], [-3.6, 5.05], [-2.9, 4.9]], 0.085, 0.01);
    root([[7.4, 4.4], [6.0, 3.55], [5.2, 3.75], [4.4, 3.2], [3.7, 3.35]], 0.095, 0.01);
    root([[5.2, 3.75], [4.85, 4.5], [3.95, 5.1]], 0.04, 0.006);
    root([[6.6, -2.8], [5.3, -2.1], [4.25, -2.35], [3.3, -1.55]], 0.08, 0.01);

    const litter = [], sprigs = [];
    const drift = (cx, cz, n, rx, rz, y = 0.012) => {
      const tints = [[0.12, 0.085, 0.038], [0.16, 0.122, 0.048], [0.085, 0.06, 0.033], [0.095, 0.085, 0.036], [0.14, 0.108, 0.062]];
      for (let i = 0; i < n; i++) {
        const rad = Math.pow(rnd(), 1.6), a = rnd() * 6.3;
        const x = cx + Math.cos(a) * rad * rx, z = cz + Math.sin(a) * rad * rz;
        const q = qMul(qAxis([0, 1, 0], rnd() * 6.3), qAxis([1, 0, 0], -Math.PI / 2 + (rnd() - 0.5) * 0.9));
        if (i % 3) litter.push([x, y + rnd() * 0.04 * (1 - rad), z, 0.045 + rnd() * rnd() * 0.075, ...q, ...tints[Math.floor(rnd() * tints.length)].map((v) => v * (0.7 + 0.6 * rnd())), rnd() + 2.0]);
        else sprigs.push([x, y + rnd() * 0.05 * (1 - rad), z, 0.1 + rnd() * 0.13, ...qMul(qAxis([0, 1, 0], rnd() * 6.3), qAxis([1, 0, 0], (rnd() - 0.5) * 0.35)), ...[0.07, 0.065, 0.028].map((v) => v * (0.6 + 0.9 * rnd())), rnd() + 2.0]);
      }
    };
    for (const s of [-1, 1]) {
      drift(s * 3.2, 0.22, 110, 0.75, 0.22); drift(s * 4.6, 0.3, 90, 0.6, 0.3); drift(s * 2.0, 0.35, 45, 0.3, 0.2);
      drift(s * 5.6, 1.6, 80, 0.7, 0.9); drift(s * 3.4, -0.8, 60, 0.8, 0.3);
    }
    drift(5.2, 1.7, 90, 1.0, 0.7); drift(-4.6, 3.35, 70, 1.0, 0.35); drift(-6.0, 4.6, 60, 0.9, 0.6); drift(6.1, 4.9, 70, 0.9, 0.7);

    return { vouss: mergeGeo(vouss), pillar: mergeGeo(pillar), plain: mergeGeo(plain.concat(rubble)), drums: mergeGeo(drums),
      core: mergeGeo(core), archCore: mergeGeo([[archCore, 0.9]]), moss: mergeGeo(moss), roots: mergeGeo([[finishGeo(rootPos, rootTris), 1]]), stems: mergeGeo([[finishGeo(stemPos, stemTris), 1]]), ivy, litter, sprigs };
  }

  function buildOuter(heightAt, detail) {
    const rnd = FX.rng(60606);
    const cols = [], walls = [];
    const tint = () => 0.66 + rnd() * 0.5;
    let seed = 500;
    const block = (list, half, map, opts = {}) => list.push([blockGeo({ half, seed: seed++, seg: 0.17 / detail, map, chips: 5, chip: 0.14, amp: 0.02, ...opts }), tint()]);
    for (const [x, z, h, r, broken, flutes, deep, regular, lean, shade] of [[-6.6, -0.6, 3.5, 0.36, 0.55, 20, 1.0, false, 0.028, 1.04], [6.5, -0.2, 2.7, 0.35, 0.35, 16, 1.1, true, -0.02, 0.86],
      [-6.2, -6.8, 4.3, 0.37, 0, 18, 1.05, true, 0.006, 0.95], [6.4, -7.0, 3.7, 0.37, 0.5, 14, 0.95, false, -0.035, 1.1],
      [5.0, -12.6, 2.6, 0.29, 0, 18, 1.05, true, 0.004, 0.95], [6.5, -13.0, 2.6, 0.29, 0, 18, 1.05, true, -0.006, 1.03],
      [8.2, -13.5, 0.95, 0.3, 0.16, 18, 1.05, true, 0.012, 0.9]]) {
      const y = heightAt(x, z) - 0.05;
      block(cols, [r * 1.55, 0.14, r * 1.55], place([x, y + 0.13, z], rnd() * 0.2 - 0.1), { r: 0.05 });
      block(cols, [r * 1.3, 0.09, r * 1.3], place([x, y + 0.34, z], rnd() * 0.2 - 0.1), { r: 0.07 });
      cols.push([columnGeo({ radius: r, height: h, seed: seed++, broken, flutes, deep, regular, bumpy: regular ? 0.3 : 0.55, map: place([x, y + 0.4, z], rnd() * 6, 0, lean) }), tint() * shade]);
      if (broken === 0) {
        block(cols, [r * 1.18, 0.11, r * 1.18], place([x, y + 0.4 + h + 0.09, z], 0.2), { r: 0.1 });
        block(cols, [r * 1.45, 0.1, r * 1.45], place([x, y + 0.4 + h + 0.29, z], 0.06), { r: 0.04 });
      } else if (!(x > 0 && z > -1)) {
        const dx = x + (x < 0 ? 1.0 : -1.0), dz = z + 1.0, dy = heightAt(dx, dz) + r * 0.62;
        cols.push([columnGeo({ radius: r * 0.96, height: 0.85, seed: seed++, broken: 0.22, flutes: 18, deep: 1.05, regular: true, bumpy: 0.3, map: place([dx, dy, dz], rnd() * 6, 0, Math.PI / 2 + 0.06) }), tint()]);
      }
    }
    block(cols, [1.12, 0.17, 0.3], place([5.67, heightAt(5.75, -12.8) - 0.05 + 0.4 + 2.6 + 0.39 + 0.17, -12.8], 0.26, 0, -0.012),
      { r: 0.04, planes: breaks(9127, [1.12, 0.17, 0.3], [[0, 0.1, 0.28]], 0.02) });
    const far = FX.rng(4417);
    for (const [ax, az, bx, bz, n] of [[-5.5, -23.6, 0.6, -22.2, 9], [3.4, -30.5, 8.2, -33.0, 7], [-3.0, -17.4, -0.4, -18.3, 4]]) {
      for (let i = 0; i < n; i++) {
        const u = (i + 0.15 + 0.7 * far()) / n, x = FX.lerp(ax, bx, u), z = FX.lerp(az, bz, u) + (far() - 0.5) * 0.5;
        const half = [0.2 + far() * 0.28, 0.13 + far() * far() * 0.3, 0.2 + far() * 0.1];
        if (far() < 0.14) continue;
        block(cols, half, place([x, heightAt(x, z) + half[1] * (0.35 + 0.4 * far()), z], Math.atan2(-(bz - az), bx - ax) + (far() - 0.5) * 0.5, (far() - 0.5) * 0.2, (far() - 0.5) * 0.22),
          { r: 0.04, seg: 0.2 / detail, planes: breaks(4500 + i, half, [[0, 0, half[0] * 0.3], [1, 0, half[1] * 0.4]], 0.03) });
      }
    }
    for (const [x, z, yaw, r, h] of [[1.3, -19.6, 0.35, 0.34, 0.9], [2.6, -20.3, -0.2, 0.33, 0.7], [-1.8, -27.5, 0.9, 0.36, 1.0], [5.6, -24.0, -0.45, 0.3, 1.3]]) {
      cols.push([columnGeo({ radius: r, height: h, seed: seed++, broken: 0.3, flutes: 18, deep: 1.0, regular: true, bumpy: 0.3, map: place([x, heightAt(x, z) + r * 0.55, z], yaw, 0, Math.PI / 2 + (far() - 0.5) * 0.2) }), 0.9 * tint()]);
    }
    const stemPos = [], stemTris = [], ivy = [];
    const core = [], moss = [];
    for (const [wx, wz, yaw, len, hgt, windows, breach] of [[-9.3, -5.0, 1.42, 7, 2.7, 0], [9.6, -4.4, -1.4, 6, 2.3, 0], [-2.4, -11.2, 0.07, 8, 2.8, 2, [-0.8, 4.6]], [6.8, -10.6, -0.16, 5, 2.0, 0]]) {
      const base = heightAt(wx, wz) - 0.1, W = place([wx, base, wz], yaw);
      const local = (c, ry, rx, rz) => { const f = place(c, ry, rx, rz); return (p) => W(f(p)); };
      const low = (u) => (breach ? FX.smoothstep(breach[0] - 0.5, breach[0] + 0.3, u) * (1 - FX.smoothstep(breach[1] - 0.3, breach[1] + 0.5, u)) : 0);
      const top = (u) => FX.lerp((hgt * (0.42 + 0.75 * noise3(u * 0.55 + wx, 1.7, wz) + 0.25 * noise3(u * 2.1, wx, 3.1)) + (noise3(u * 6.3, wz, 0.4) - 0.5) * 0.25)
        * (1 - 0.3 * FX.smoothstep(0.62, 1, Math.abs(u) / (len / 2))), 0.48 + 0.5 * noise3(u * 1.3, 4.4, 2.2), low(u));
      const stones = [];
      let y = 0;
      for (let c = 0; y < hgt * 1.25; c++) {
        const ch = 0.27 + 0.22 * hashJ(c, len, 3) + (c === 0 ? 0.08 : 0);
        let u = -len / 2 + rnd() * 0.3;
        while (u < len / 2) {
          const w = rnd() < 0.18 ? 0.24 + rnd() * 0.16 : 0.46 + rnd() * 0.72;
          const m = u + w / 2;
          const inWindow = windows && y > 0.85 && y < 1.85 && Math.abs(Math.abs(m) - 1.5) < 0.42 + w * 0.2;
          const under = c === 0 || stones.some((s) => Math.abs(s.top - y) < 0.02 && s.x1 > u + w * 0.2 && s.x0 < u + w * 0.8);
          if (under && !inWindow && y + 0.11 < top(m) && !(c > 1 && rnd() < 0.06)) {
            const z = (rnd() - 0.5) * 0.11, t = 0.21 + rnd() * 0.08, hx = w / 2 - 0.012, hy = ch / 2 - 0.01;
            const planes = [], py = top(m) - (y + ch / 2);
            let cut = null;
            if (py < hy - 0.01) {
              const sl = (top(m + 0.12) - top(m - 0.12)) / 0.24;
              const n = v3.norm([-FX.clamp(sl, -1, 1) + (rnd() - 0.5) * 0.5, 1, (rnd() - 0.5) * 0.5]);
              cut = [n, n[1] * Math.max(py, -hy * 0.45), 0.04];
              planes.push(cut);
            }
            if (u + w > len / 2 - 0.3 || u < -len / 2 + 0.3) {
              const sd = m > 0 ? 1 : -1, n = v3.norm([sd, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.6]);
              planes.push([n, v3.dot(n, [sd * (hx - 0.03 - rnd() * 0.14), 0, 0]), 0.045]);
            }
            stones.push({ x0: u, x1: u + w, bottom: y, top: y + ch, z: z + t, cut });
            const tilt = cut && rnd() < 0.6 ? (rnd() - 0.5) * 0.18 : 0;
            block(walls, [hx, hy, t], local([m, y + ch / 2, z], (rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.025, (rnd() - 0.5) * 0.025 + tilt), { r: 0.022 + rnd() * 0.035, seg: (cut ? 0.1 : 0.17) / detail, planes });
            core.push([blockGeo({ half: [hx + 0.02, hy + 0.012, t - 0.06], seed: seed++, seg: 0.3 / detail, r: 0.03, amp: 0.03, chips: 3, chip: 0.12, map: local([m, y + ch / 2, z], 0, 0, 0),
              planes: cut ? [[cut[0], cut[1] - 0.04, 0.05]] : undefined }), 0.9]);
          }
          u += w;
        }
        y += ch;
      }
      for (let i = 0; i < 20; i++) {
        const u = (rnd() - 0.5) * len * 1.05, out = 0.42 + rnd() * rnd() * 1.3;
        const big = i < 11;
        const hw = big ? 0.15 + rnd() * 0.22 : 0.05 + rnd() * 0.09, hh = big ? 0.09 + rnd() * 0.09 : 0.04 + rnd() * 0.05, hd = big ? 0.12 + rnd() * 0.12 : 0.05 + rnd() * 0.07;
        const q = W([u, 0, out * (i % 5 === 4 ? -1 : 1)]);
        const gy = heightAt(q[0], q[2]);
        block(walls, [hw, hh, hd], place([q[0], gy + hh * (0.3 + rnd() * 0.35), q[2]], rnd() * 6, (rnd() - 0.5) * 0.65, (rnd() - 0.5) * 0.65),
          { r: 0.035, chips: 5, seg: 0.1 / detail, planes: rnd() < 0.7 ? breaks(seed * 5 + 2, [hw, hh, hd], [[0, 0, hw * 0.4], [1, 0, hh * 0.45]], 0.025) : undefined });
      }
      for (let i = 0; i < 26; i++) {
        const u = (rnd() - 0.5) * len, head = i >= 16;
        let yy = 0.02;
        if (head) {
          for (const s of stones) if (u >= s.x0 && u <= s.x1) {
            const cy = (s.bottom + s.top) / 2, hy = (s.top - s.bottom) / 2;
            const h = s.cut ? cy + FX.clamp((s.cut[1] - s.cut[0][0] * (u - (s.x0 + s.x1) / 2)) / s.cut[0][1], -hy, hy) : s.top;
            yy = Math.max(yy, h - 0.03);
          }
          if (yy < 0.1) continue;
        }
        const a = 0.04 + rnd() * rnd() * 0.11, hy = a * (0.25 + rnd() * 0.2);
        const z = head ? (rnd() - 0.5) * 0.25 : (rnd() < 0.7 ? 0.26 : -0.26) + rnd() * 0.08;
        moss.push([blockGeo({ half: [a, hy, a * (0.5 + rnd() * 0.5)], seed: seed++, seg: Math.max(a * 0.45, 0.02), r: hy * 0.95, amp: hy * 0.55, chips: 2, chip: a * 0.7, map: local([u, yy + hy * 0.3, z], rnd() * 6, (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.25) }), 1]);
      }
      const surfZ = (x, yy) => { let z = -1e9; for (const s of stones) if (x >= s.x0 && x <= s.x1 && yy >= s.bottom && yy <= s.top) z = Math.max(z, s.z); return z; };
      for (let v = 0; v < 7; v++) {
        let x = (rnd() - 0.5) * len * 0.85;
        let yy = -1;
        for (const s of stones) if (x >= s.x0 && x <= s.x1) yy = Math.max(yy, s.top);
        if (yy < 0.6) continue;
        yy -= 0.02;
        const pts = [], run = 0.6 + rnd() * 1.6;
        let drift = (rnd() - 0.5) * 0.8;
        for (let d = 0; d < run && yy > 0.1; d += 0.07) {
          drift = drift * 0.85 + (rnd() - 0.5) * 0.7;
          x += drift * 0.06; yy -= 0.06;
          const z = surfZ(x, yy);
          if (z < -100) break;
          pts.push(W([x, yy, z + 0.015]));
          for (let l = 0; l < 4; l++) {
            if (rnd() > 0.75) continue;
            const lx = x + (l % 2 ? 1 : -1) * (0.01 + rnd() * 0.08), ly = yy + (rnd() - 0.5) * 0.08;
            const q = qMul(qAxis([0, 1, 0], yaw), qMul(qAxis([1, 0, 0], 0.2 + (rnd() - 0.5) * 0.9), qAxis([0, 0, 1], rnd() * 6.3)));
            const g = 0.45 + rnd() * 0.8;
            ivy.push([...W([lx, ly, Math.max(surfZ(lx, ly), z) + 0.02 + rnd() * 0.03]), 0.036 + rnd() * rnd() * 0.038, ...q, 0.058 * g, 0.116 * g, 0.03 * g, rnd()]);
          }
        }
        for (let i = 0; i + 1 < pts.length; i++) {
          const b = stemPos.length, d = v3.norm(v3.sub(pts[i + 1], pts[i])), u = v3.norm(v3.cross(d, [0.3, 0.1, 1])), w = v3.cross(d, u);
          for (const p of [pts[i], pts[i + 1]]) for (let k = 0; k < 4; k++) stemPos.push(v3.add(p, v3.add(v3.scale(u, Math.cos(k * 1.571) * 0.006), v3.scale(w, Math.sin(k * 1.571) * 0.006))));
          for (let k = 0; k < 4; k++) { const A = b + k, B = b + ((k + 1) % 4); stemTris.push(A, B, B + 4, A, B + 4, A + 4); }
        }
      }
    }
    return { cols: mergeGeo(cols), walls: mergeGeo(walls), core: mergeGeo(core), moss: mergeGeo(moss), stems: mergeGeo([[finishGeo(stemPos, stemTris), 1]]), ivy };
  }

  function leafGeo() {
    const xs = [-0.5, -0.33, -0.1, 0.15, 0.36, 0.52];
    const ws = [0.015, 0.2, 0.29, 0.24, 0.11, 0.0];
    const pos = [], tris = [];
    xs.forEach((x, i) => {
      const w = ws[i];
      pos.push([x, w, w * w * 1.3 + 0.012 * Math.sin(i * 2.1)]);
      pos.push([x, 0, -0.015 + 0.03 * Math.sin(i * 1.3)]);
      pos.push([x, -w, w * w * 0.9 - 0.014 * Math.sin(i * 1.7)]);
    });
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = i * 3, b = a + 3;
      tris.push(a + 1, b + 1, b, a + 1, b, a);
      tris.push(a + 2, b + 2, b + 1, a + 2, b + 1, a + 1);
    }
    const g = finishGeo(pos, tris);
    return mergeGeo([[g, 1]]);
  }

  function flyGeo() {
    const xs = [-0.5, -0.42, -0.3, -0.21, -0.09, 0.02, 0.13, 0.24, 0.35, 0.44, 0.54];
    const ws = [0.015, 0.14, 0.27, 0.2, 0.31, 0.21, 0.26, 0.14, 0.16, 0.05, 0.0];
    const pos = [], tris = [];
    xs.forEach((x, i) => {
      const w = ws[i];
      pos.push([x, w, w * w * 1.3 + 0.012 * Math.sin(i * 1.2)]);
      pos.push([x, 0, -0.015 + 0.03 * Math.sin(i * 0.7)]);
      pos.push([x, -w * (0.8 + 0.12 * ((i * 5) % 4)), w * w * 0.9 - 0.014 * Math.sin(i * 1.0)]);
    });
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = i * 3, b = a + 3;
      tris.push(a + 1, b + 1, b, a + 1, b, a);
      tris.push(a + 2, b + 2, b + 1, a + 2, b + 1, a + 1);
    }
    const n = pos.length;
    pos.push([-0.74, 0.04, 0.03], [-0.74, 0.016, 0.03], [-0.5, 0.012, -0.012], [-0.5, -0.012, -0.012]);
    tris.push(n + 1, n + 3, n + 2, n + 1, n + 2, n);
    return mergeGeo([[finishGeo(pos, tris), 1]]);
  }

  const qAxis = (ax, ang) => { const a = v3.norm(ax), s = Math.sin(ang / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(ang / 2)]; };
  const qMul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qNorm = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };

  const SETTLE = T_SNAP + 0.22, HOME_BY = 8.95;
  const qToward = (a, b, k) => {
    const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
    return qNorm([FX.lerp(a[0] * s, b[0], k), FX.lerp(a[1] * s, b[1], k), FX.lerp(a[2] * s, b[2], k), FX.lerp(a[3] * s, b[3], k)]);
  };

  const gateAir = (p) => {
    const rx = p[0], ry = p[1] - CY, rz = p[2];
    const d = Math.hypot(rx, ry, rz) || 1e-3, dr = Math.hypot(rx, ry) || 1e-3;
    const pull = 5.2 / (1 + d * d * 0.13), swirl = 3.4 / (1 + d * 0.45);
    return [(-rx / d) * pull + (-ry / dr) * swirl, (-ry / d) * pull + (rx / dr) * swirl, (-rz / d) * pull - rz * 0.35];
  };

  function makeLeaves(n) {
    const rnd = FX.rng(5150);
    const tints = [[0.17, 0.085, 0.03], [0.2, 0.14, 0.05], [0.12, 0.055, 0.025], [0.13, 0.115, 0.045], [0.075, 0.085, 0.035]];
    const list = [];
    for (let i = 0; i < n; i++) {
      let x, z;
      do {
        x = (rnd() - 0.5) * 12;
        z = -1.5 + rnd() * 8.5;
      } while ((Math.abs(Math.abs(x) - 2.43) < 0.55 && Math.abs(z) < 0.6) || (rnd() > 0.45 && Math.hypot(x, z - FZ) < 2.3));
      const q = qMul(qAxis([0, 1, 0], rnd() * 6.3), qAxis([1, 0, 0], -Math.PI / 2 + (rnd() - 0.5) * 0.35));
      list.push({
        p: [x, 0.012 + rnd() * 0.02, z], v: [0, 0, 0], q, w: [0, 0, 0], size: 0.055 + rnd() * rnd() * 0.09,
        tint: tints[Math.floor(rnd() * tints.length)], seed: rnd(), delay: rnd(), mode: 0, back: 0, flat: q.slice(),
      });
      const L = list[list.length - 1];
      L.home = L.p.slice();
      L.from = null;
    }
    return list;
  }

  function stepLeaves(list, t, dt) {
    const suck = suckAmount(t), R = ringRadius(t);
    const caught = t >= T_SNAP + 0.017 && t < T_SNAP + 0.017 + dt * 1.5;
    for (let i = 0; i < list.length; i++) {
      const L = list[i];
      if (caught && (L.mode === 2 || (L.mode === 1 && L.p[1] > 0.4))) {
        L.mode = 0; L.p = L.home.slice(); L.q = L.flat.slice(); L.v = [0, 0, 0]; L.w = [0, 0, 0];
        continue;
      }
      if (t >= SETTLE) {
        if (!L.from) {
          if (L.mode === 0 && v3.len(v3.sub(L.p, L.home)) < 0.01) continue;
          if (L.mode === 2) { L.mode = 0; L.p = L.home.slice(); continue; }
          L.from = L.p.slice();
          L.q0 = L.q.slice();
          L.mode = 1;
          L.t0 = t;
        }
        const u = FX.sat((t - L.t0) / Math.max(HOME_BY - L.t0, 0.1));
        const su = FX.smoothstep(0, 1, u);
        const sway = Math.sin(Math.PI * u) * 0.22;
        L.p = [FX.lerp(L.from[0], L.home[0], su) + Math.sin(u * 7 + L.seed * 20) * sway,
          Math.max(0.012, FX.lerp(L.from[1], L.home[1], u * u) + Math.sin(Math.PI * u) * 0.1 * L.delay),
          FX.lerp(L.from[2], L.home[2], su) + Math.cos(u * 6 + L.delay * 20) * sway];
        const sp = v3.len(L.w);
        if (sp > 1e-3 && u < 0.7) L.q0 = qNorm(qMul(qAxis(L.w, sp * dt * 0.5), L.q0));
        L.q = qToward(L.q0, L.flat, FX.smoothstep(0.45, 1, u));
        continue;
      }
      if (L.mode === 2) {
        if (t > L.back && t < T_COLL - 0.3 && suck > 0.6) {
          const h = hashJ(i, Math.floor(t * 60), 5), k = hashJ(i, Math.floor(t * 60), 9), m = hashJ(i, Math.floor(t * 60), 13);
          const side = h < 0.5 ? -1 : 1;
          L.p = [side * (4.0 + 2.2 * k), 1.2 + m * 1.6, 0.8 + hashJ(i, 7, Math.floor(t * 60)) * 4.5];
          L.v = [-side * 1.5, 0.6 * m, -0.4];
          L.mode = 1;
          L.w = [(k - 0.5) * 16, (m - 0.5) * 16, (h - 0.5) * 16];
        }
        continue;
      }
      const rel = v3.sub(L.p, CENTRE);
      const dist = v3.len(rel);
      if (L.mode === 0) {
        const reach = suck * (7.5 - dist) * 0.3;
        const sill = Math.abs(L.home[0]) < 2.6 && L.home[2] < 7.5 && t > 3.2 && t < T_COLL;
        const lifted = !sill && suck > 0.02 && t > 2.45 + L.delay * 2.2 + dist * 0.12 && reach > L.delay * 0.55;
        const blown = t >= T_SNAP && t < T_SNAP + dt * 1.5 && Math.hypot(L.p[0], L.p[2]) < 5;
        if (lifted || blown) {
          L.mode = 1;
          L.v = [FX.noise1(L.seed * 50, 3) * 0.5, 0.9 + L.seed * 1.4, FX.noise1(L.seed * 50, 4) * 0.5];
          L.w = [(L.seed - 0.5) * 14, (L.delay - 0.5) * 14, FX.noise1(L.seed * 90, 5) * 9];
          if (blown) { const h = Math.hypot(L.p[0], L.p[2]) || 1; L.v = [(L.p[0] / h) * 3.5 / (0.5 + h * 0.3), 1.6, (L.p[2] / h) * 3.5 / (0.5 + h * 0.3)]; }
        } else if (t > 1.7 && t < 2.8 && L.delay < 0.35) {
          L.q = qNorm(qMul(qAxis([1, 0, 0], Math.sin(t * 31 + i) * 0.015), L.q));
        }
        continue;
      }
      const air = gateAir(L.p);
      const flut = [FX.noise1(t * 2.3 + L.seed * 40, i % 17), FX.noise1(t * 2.7 + L.seed * 11, (i % 13) + 3), FX.noise1(t * 2.1 + L.delay * 30, (i % 11) + 7)];
      const lip = gustAt(t) * FX.smoothstep(2.0, 1.2, Math.abs(L.p[0])) * FX.smoothstep(1.8, 0.8, L.p[2]) * FX.smoothstep(1.6, 0.9, L.p[1]);
      const sk = suck * (1 - 0.95 * FX.sat(lip * 1.5));
      for (let k = 0; k < 3; k++) {
        const target = air[k] * sk + flut[k] * 1.3 * (0.25 + sk) + (k === 2 ? 2.4 * lip : 0);
        L.v[k] += (target - L.v[k]) * Math.min(1, (0.9 + 1.6 * L.seed) * dt * (0.35 + suck));
      }
      L.v[1] -= (1 - sk) * 2.2 * dt;
      L.v = v3.scale(L.v, Math.exp(-(1 - sk) * 0.7 * dt));
      if (t >= T_SNAP && t < T_SNAP + dt * 1.5) {
        const h = v3.norm(v3.add(rel, [0, 0, 0.6]));
        L.v = v3.add(L.v, v3.scale(h, 5 / (0.6 + dist * 0.5)));
      }
      L.p = v3.add(L.p, v3.scale(L.v, dt));
      const sp = v3.len(L.w);
      if (sp > 1e-3) L.q = qNorm(qMul(qAxis(L.w, sp * dt), L.q));
      if (L.p[1] < 0.014) {
        L.p[1] = 0.014;
        L.v = [L.v[0] * 0.6, 0, L.v[2] * 0.6];
        L.w = v3.scale(L.w, 0.6);
        if (suck < 0.05 && v3.len(L.v) < 0.35) { L.mode = 0; L.q = qMul(qAxis([0, 1, 0], L.seed * 6), L.flat); }
      }
      if (sk > 0.2 && Math.abs(L.p[2]) < 0.18 && Math.hypot(L.p[0], L.p[1] - CY) < R * 0.86) {
        L.mode = 2;
        L.back = t + 0.2 + L.delay * 1.5;
      }
    }
  }

  function makeStones(n) {
    const rnd = FX.rng(31337);
    const list = [];
    const half = Math.ceil(n / 2);
    const order = Array.from({ length: half }, (_, k) => [(k * 7 + 3) % half, (k * 11 + 5) % half]);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? -1 : 1, k = i >> 1;
      const x = side * (1.15 + ((k + 0.15 + 0.6 * rnd()) / half) * 2.7), z = 0.4 + ((order[k][0] + rnd()) / half) * 3.3;
      const size = 0.02 + Math.pow(rnd(), 3) * 0.11;
      const q = qAxis([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], rnd() * 6);
      const raw = 0.14 + 1.45 * Math.pow((order[k][1] + rnd() * 0.7) / half, 1.6);
      const lift = raw < 0.45 || (size > 0.1 && z > 2.5) || (size > 0.055 && Math.abs(x) > 2.3) || (Math.abs(x) > 1.55 && Math.abs(x) < 3.2 && z < 2.2) ? 0 : 0.75 * raw;
      list.push({ home: [x, size * 0.45, z], p: [x, size * 0.45, z], v: [0, 0, 0], q, q0: q.slice(), from: null, size, lift, delay: rnd(), axis: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], spin: 0.4 + rnd() * 1.6 });
    }
    return list;
  }

  function stepStones(list, t, dt) {
    for (let i = 0; i < list.length; i++) {
      const s = list[i], rest = (s.rest || 0.45) * s.size;
      if (s.gone && t >= T_SNAP) {
        s.gone = false;
        s.p = [(s.delay - 0.5) * 0.8, CY + (s.spin - 1.2) * 0.45, 0.25];
        s.v = [(s.axis[0]) * 4.5, 1.2 + s.axis[1] * 3, 2.0 + s.delay * 2.5];
      }
      if (t >= SETTLE - 0.12) {
        if (!s.from) { s.from = s.p.slice(); s.q1 = s.q.slice(); }
        const u = FX.sat((t - (SETTLE - 0.12)) / (0.38 + s.delay * 0.4));
        const drop = u < 0.72 ? (u / 0.72) * (u / 0.72) : 1 - 0.09 * Math.sin(((u - 0.72) / 0.28) * Math.PI);
        const su = FX.smoothstep(0, 1, u);
        s.p = [FX.lerp(s.from[0], s.home[0], su), FX.lerp(s.from[1], s.home[1], drop), FX.lerp(s.from[2], s.home[2], su)];
        s.q = qToward(s.q1, s.q0, su);
        continue;
      }
      if (s.gone) continue;
      const up = s.lift === 0 ? 0 : FX.smoothstep(T_TEAR - 0.35 + s.delay * 1.2, T_TEAR + 0.9 + s.delay * 1.6, t) * (t < T_SNAP ? 1 : 0);
      if (up > 0.001) {
        const small = FX.sat((0.12 - s.size) / 0.1);
        const bob = Math.sin(t * (1.2 + s.delay) + s.delay * 9) * 0.05;
        const goal = [s.home[0] * (1 - up * 0.1), s.home[1] + up * (s.lift + bob), s.home[2] - up * 0.25 * s.delay];
        const hold = 1.0 + 1.6 * (1 - small);
        for (let k = 0; k < 3; k++) { s.v[k] += ((goal[k] - s.p[k]) * hold - s.v[k] * 1.4) * dt; }
        const eater = small > 0.7 && s.delay > 0.45;
        const d = v3.sub([0, CY, eater ? -0.5 : 0.9], s.p), l = Math.max(v3.len(d), 0.35);
        const drawn = up * FX.smoothstep(2.9, 5.6, t);
        const pull = drawn * (0.4 + (eater ? 2.6 : 1.1) * small) / (0.45 + 0.11 * l * l);
        const rx = s.p[0], ry = s.p[1] - CY, rl = Math.max(Math.hypot(rx, ry), 0.3);
        const swirl = up * (0.3 + 0.75 * small) / (1 + 0.1 * l * l);
        const n = [FX.noise1(t * 0.9 + i * 7.1, 3), FX.noise1(t * 0.8 + i * 3.7, 11), FX.noise1(t * 0.85 + i * 5.3, 19)];
        s.v[0] += ((d[0] / l) * pull - (ry / rl) * swirl + n[0] * 0.55) * dt;
        s.v[1] += ((d[1] / l) * pull + (rx / rl) * swirl + n[1] * 0.45) * dt;
        s.v[2] += ((d[2] / l) * pull + n[2] * 0.45) * dt;
        const sp = v3.len(s.v);
        if (t < T_COLL && sp > 0.8) s.v = v3.scale(s.v, 0.8 / sp);
        if (t > T_COLL) {
          const c = v3.sub(CENTRE, s.p), cl = v3.len(c) || 1;
          s.v = v3.add(s.v, v3.scale(c, (collapseK(t) ** 2 * (6 + 20 * small) * dt) / cl));
        }
        s.q = qNorm(qMul(qAxis(s.axis, s.spin * dt * up * (0.6 + 1.4 * small) * (0.45 + 1.9 * Math.min(v3.len(s.v), 1.3))), s.q));
      } else {
        s.v[1] -= 9.0 * dt;
      }
      s.p = v3.add(s.p, v3.scale(s.v, dt));
      if (Math.abs(s.p[0]) > 1.95 && Math.abs(s.p[0]) < 2.95 && s.p[2] < 0.55 + s.size && s.p[1] < 4.4) { s.p[2] = 0.55 + s.size; s.v[2] = Math.max(s.v[2], 0); }
      if (up > 0.5 && s.p[2] < 0.06 && Math.hypot(s.p[0], s.p[1] - CY) < ringRadius(t) * 0.92) {
        s.gone = true; s.p = [0, -30, 0]; s.v = [0, 0, 0];
        continue;
      }
      if (s.p[1] < rest) {
        s.p[1] = rest;
        s.v = [s.v[0] * 0.55, s.v[1] < -0.8 ? -s.v[1] * 0.28 : 0, s.v[2] * 0.55];
      }
    }
  }

  const FLING_DT = 1 / 120;
  function makeFlings(n) {
    const rnd = FX.rng(41771);
    const heads = Array.from({ length: 6 }, (_, i) => { const a = i * 2.39996 + 0.9 + (rnd() - 0.5) * 0.9; return v3.norm([Math.cos(a), Math.sin(a) * 0.8 + 0.22, 0.1 + 0.8 * rnd()]); });
    return Array.from({ length: n }, () => {
      const loose = rnd() < 0.45 ? 1.9 : 0.6, big = rnd() < 0.2;
      const d = v3.norm(v3.add(heads[Math.floor(rnd() * 6)], [(rnd() - 0.5) * loose, (rnd() - 0.5) * loose, (rnd() - 0.5) * loose * 0.8]));
      const sp = 1.3 + 8.5 * rnd() * rnd(), drag = 2.4 + 3.6 * rnd(), grav = 4.6 + 5.0 * rnd(), life = 0.24 + 0.62 * Math.pow(rnd(), 1.5);
      const w0 = (rnd() < 0.5 ? -1 : 1) * (4 + 15 * rnd()), w1 = (rnd() - 0.5) * 9, start = 0.05 + 0.32 * rnd(), late = rnd() < 0.8 ? 0.02 * rnd() : 0.1 + 0.08 * rnd();
      let q = [d[0] * start, CY + d[1] * start, d[2] * start * 0.4 + 0.05], v = v3.scale(d, sp);
      const way = [q];
      for (let i = 0; i * FLING_DT < life + 0.02; i++) {
        const tau = i * FLING_DT, a = w0 * Math.exp(-tau * 5) * FLING_DT, b = w1 * Math.exp(-tau * 4) * FLING_DT;
        v = [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
        v = [v[0] * Math.cos(b) - v[2] * Math.sin(b), v[1], v[0] * Math.sin(b) + v[2] * Math.cos(b)];
        v = v3.scale(v, Math.exp(-drag * FLING_DT)); v[1] -= grav * FLING_DT;
        q = v3.add(q, v3.scale(v, FLING_DT));
        const r = Math.hypot(q[0], Math.max(q[1] - CY, 0));
        if (Math.abs(q[2]) < 0.6 && r > RIN - 0.04 && r < ROUT) {
          const nx = q[0] / r, ny = Math.max(q[1] - CY, 0) / r, vn = v[0] * nx + v[1] * ny;
          if (vn > 0) v = [v[0] - 1.4 * vn * nx, v[1] - 1.4 * vn * ny, v[2] * 0.8];
          q = [nx * (RIN - 0.04), ny > 0 ? CY + ny * (RIN - 0.04) : q[1], q[2]];
        }
        if (q[1] < 0.016) { q = [q[0], 0.016, q[2]]; v = [v[0] * 0.6, Math.abs(v[1]) * 0.34, v[2] * 0.6]; }
        way.push(q);
      }
      return { way, life, late, tail: 0.035 + 0.07 * rnd() * rnd(), r: big ? 0.0036 + 0.002 * rnd() : 0.0018 + 0.0018 * rnd(), b: big ? 0.8 + 0.6 * rnd() : 0.2 + 0.8 * rnd() * rnd(), k: rnd() };
    });
  }
  function drawFlings(seg, list, t) {
    if (t < T_SNAP || t > T_SNAP + 1) return;
    const mix = (a, b, k) => [FX.lerp(a[0], b[0], k), FX.lerp(a[1], b[1], k), FX.lerp(a[2], b[2], k)];
    for (const s of list) {
      const tau = t - T_SNAP - s.late, u = tau / s.life;
      if (tau <= 0 || u >= 1) continue;
      const at = (x) => { const f = Math.max(x, 0) / FLING_DT, i = Math.min(Math.floor(f), s.way.length - 2); return v3.lerp(s.way[i], s.way[i + 1], Math.min(f - i, 1)); };
      const cool = 0.3 + 0.3 * s.k;
      const c = mix(mix([5.2, 8.4, 12.0], [0.9, 3.4, 8.6], FX.smoothstep(0.02, 0.22, u)), [2.5, 0.82, 0.2], FX.smoothstep(cool, cool + 0.22, u));
      const I = s.b * (1 - 0.55 * FX.smoothstep(0.05, 0.4, u)) * (1 - FX.smoothstep(0.62, 1, u)) * (0.8 + 0.2 * Math.sin(tau * 70 + s.k * 40));
      const n = 8, tail = Math.min(s.tail, tau);
      let prev = at(tau);
      for (let j = 1; j <= n; j++) {
        const p = at(tau - (tail * j) / n), k0 = 1 - (j - 1) / n, k1 = 1 - j / n;
        seg.push(p, prev, s.r * (0.25 + 0.75 * k1), s.r * (0.25 + 0.75 * k0), v3.scale(c, I * k0 * k0), 3.5);
        prev = p;
      }
    }
  }

  function makeShards(n) {
    const rnd = FX.rng(8899);
    const clumps = Array.from({ length: 9 }, () => {
      const a = rnd() * Math.PI * 2, up = rnd();
      return v3.norm([Math.cos(a) * (0.5 + 0.5 * rnd()), Math.sin(a) * 0.8 + 0.25, -0.2 + 1.1 * up]);
    });
    return Array.from({ length: n }, (_, idx) => {
      const big = idx < 8;
      const c = clumps[Math.floor(rnd() * rnd() * 9)];
      let d = v3.norm(v3.add(c, [(rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9]));
      let sp = 4.5 + 9.0 * rnd() * rnd() + rnd();
      let p0 = [d[0] * (0.15 + 0.6 * rnd()), CY + d[1] * (0.15 + 0.6 * rnd()), d[2] * 0.2];
      if (big) {
        const a = idx * 2.39996 + 0.7, r = 0.14 + 0.36 * rnd();
        d = v3.norm([Math.cos(a) * 0.8, Math.sin(a) * 0.6 + 0.28, 0.25 + 0.7 * rnd()]);
        sp = 2.4 + 3.6 * rnd();
        p0 = [Math.cos(a) * r, CY + Math.sin(a) * r, 0.05 + 0.1 * rnd()];
      }
      return {
        p0, v0: v3.scale(d, sp), big,
        q0: qNorm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), axis: v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]),
        spin0: big ? 9 + rnd() * 7 : 4 + rnd() * 16, size: big ? 0.122 - 0.0078 * idx - 0.01 * rnd() : 0.011 + 0.062 * Math.pow(rnd(), 4), delay: rnd() * rnd() * 0.09, cool: big ? 0.8 + rnd() * 0.5 : 1.4 + rnd() * 1.4,
        kind: Math.floor(rnd() * 5), on: false, p: null, v: null, q: null, spin: 0, born: 0,
      };
    }).filter((s) => !s.big);
  }

  function stepShards(list, t, dt) {
    for (const s of list) {
      if (t < T_SNAP + s.delay) { s.on = false; continue; }
      if (!s.on) { s.on = true; s.p = s.p0.slice(); s.v = s.v0.slice(); s.q = s.q0.slice(); s.spin = s.spin0; s.born = t; }
      s.v[1] -= 9.8 * dt;
      s.v = v3.scale(s.v, Math.exp(-0.7 * dt));
      s.p = v3.add(s.p, v3.scale(s.v, dt));
      if (Math.abs(s.p[2]) < 0.5 && s.p[1] > 0.1) {
        const rx = s.p[0], ry = Math.max(s.p[1] - CY, 0), r = Math.hypot(rx, ry) || 1e-4;
        if (r > RIN - 0.05 && r < ROUT) {
          const nx = rx / r, ny = ry / r, vn = s.v[0] * nx + s.v[1] * ny;
          if (vn > 0) { s.v[0] -= 1.5 * vn * nx; s.v[1] -= 1.5 * vn * ny; s.spin *= 0.7; }
        }
      }
      s.q = qNorm(qMul(qAxis(s.axis, s.spin * dt), s.q));
      const floor = s.size * 0.3;
      if (s.p[1] < floor) {
        s.p[1] = floor;
        const vy = s.v[1];
        s.v = [s.v[0] * 0.62, vy < -0.7 ? -vy * 0.36 : 0, s.v[2] * 0.62];
        s.spin *= vy < -0.7 ? 0.6 : 0.85;
      }
    }
  }

  const bolt = (a, b, rnd, levels, disp, fine) => {
    let pts = [a, b];
    for (let l = 0; l < levels; l++) {
      const R = fine && l >= levels - 2 ? fine : rnd;
      const next = [pts[0]];
      for (let i = 0; i + 1 < pts.length; i++) {
        const A = pts[i], B = pts[i + 1];
        const d = v3.sub(B, A), len = v3.len(d) || 1e-4;
        let n = v3.cross(d, [R() - 0.5, R() - 0.5, R() - 0.5]);
        n = v3.norm(n);
        next.push(v3.add(v3.lerp(A, B, 0.4 + R() * 0.2), v3.scale(n, (R() - 0.5) * 2 * len * disp)));
        next.push(B);
      }
      pts = next;
    }
    return pts;
  };
  const bolt2 = (path, rnd, levels, disp) => {
    let pts = path;
    for (let l = 0; l < levels; l++) {
      const next = [pts[0]];
      for (let i = 0; i + 1 < pts.length; i++) {
        const A = pts[i], B = pts[i + 1];
        const d = v3.sub(B, A), len = v3.len(d) || 1e-4;
        const nn = v3.norm(v3.cross(d, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]));
        next.push(v3.add(v3.lerp(A, B, 0.34 + rnd() * 0.32), v3.scale(nn, (rnd() - 0.5) * 2 * len * disp)), B);
      }
      pts = next;
    }
    return pts;
  };
  const hashP = (p, k) => { const v = Math.sin(p[0] * 127.1 + p[1] * 311.7 + p[2] * 74.7 + k) * 43758.5453; return v - Math.floor(v); };
  const pushBolt = (seg, pts, r0, r1, color, halo) => {
    const n = pts.length - 1;
    const whole = 0.55 + 0.6 * hashP(pts[n >> 1], 3.1);
    const h1 = hashP(pts[n >> 1], 7.3) * 6.3, h2 = hashP(pts[n >> 1], 11.9) * 6.3;
    const gauge = (i) => FX.clamp(0.82 + 0.45 * Math.sin((i / n) * 11 + h1) + 0.26 * Math.sin((i / n) * 27 + h2), 0.24, 1.35) * (0.8 + 0.4 * hashP(pts[i], 1.7));
    let w0 = gauge(0);
    for (let i = 0; i < n; i++) {
      const w1 = gauge(i + 1), k = whole * (0.55 + 0.6 * (w0 + w1) * 0.5) * (0.82 + 0.36 * hashP(pts[i], 5.7));
      const tip = 1 - 0.45 * FX.smoothstep(0.82, 1.0, (i + 0.5) / n);
      seg.push(pts[i], pts[i + 1], FX.lerp(r0, r1, i / n) * w0 * tip, FX.lerp(r0, r1, (i + 1) / n) * w1 * tip, [color[0] * k, color[1] * k, color[2] * k], halo * 0.75);
      w0 = w1;
    }
  };

  const liveBolt = (a, b, seed, levels, disp, t, rate) => {
    let pts = [a, b], n = 0;
    const slow = Math.max(1, levels - 2);
    const strikeN = Math.floor(t * 23 + seed * 0.37);
    const jump = FX.rng((Math.floor(Math.abs(seed) * 89) * 613 + strikeN * 5851 + 29) % 2147483629);
    for (let l = 0; l < slow; l++) {
      const next = [pts[0]], f = rate * (1 + 0.18 * l);
      for (let i = 0; i + 1 < pts.length; i++, n++) {
        const A = pts[i], B = pts[i + 1];
        const d = v3.sub(B, A), len = v3.len(d) || 1e-4, u = v3.scale(d, 1 / len);
        const h = seed + n * 7.31;
        const rv = [noise1(t * f + h) - 0.5 + (jump() - 0.5) * 0.75, noise1(t * f + h + 31.7) - 0.5 + (jump() - 0.5) * 0.75, noise1(t * f + h + 67.3) - 0.5 + (jump() - 0.5) * 0.6];
        const off = v3.sub(rv, v3.scale(u, v3.dot(rv, u)));
        const m = v3.lerp(A, B, 0.38 + 0.24 * ((h * 0.618) % 1));
        next.push(v3.add(m, v3.scale(off, len * disp * 2.6)), B);
      }
      pts = next;
    }
    const rnd = FX.rng((Math.floor(Math.abs(seed) * 131) * 977 + strikeN * 7919 + 11) % 2147483629);
    return bolt2(pts, rnd, levels + 1 - slow + (levels >= 4 ? 1 : 0), disp * 1.05);
  };

  const hop = (p, axis, seed, t, near, far) => {
    const a = FX.rng((Math.floor(Math.abs(seed) * 61) * 977 + Math.floor(t * 23 + seed * 0.37) * 5231 + 7) % 2147483629);
    const b = FX.rng((Math.floor(Math.abs(seed) * 53) * 691 + Math.floor(t * 7 + seed * 0.61) * 3571 + 3) % 2147483629);
    const q = p.slice(), du = (b() - 0.5) * 2 * far + (a() - 0.5) * 2 * near, dz = (b() - 0.5) * far * 0.5 + (a() - 0.5) * near;
    if (axis === 0) { q[0] += du; q[2] = Math.max(0.05, q[2] + dz); }
    else { q[1] = Math.max(0.05, q[1] + du); q[2] = Math.max(0.05, q[2] + dz); }
    return q;
  };
  const ringAt = (a, t) => {
    const k = t < T_SNAP ? collapseK(t) : 0;
    const env = 0.25 + 0.75 * FX.smoothstep(-0.2, 0.9, Math.sin(4 * a + 1.7 * t + Math.sin(7 * a - 2.3 * t)));
    const wob = 0.9 * (0.015 * Math.sin(2 * a - 2.5 * t + 0.7) + 0.021 * Math.sin(3 * a + 3.9 * t) + 0.014 * Math.sin(5 * a + 2 - 5.9 * t) +
      env * (0.012 * Math.sin(11 * a - 8.1 * t + 2 * Math.sin(3 * a + t)) + 0.009 * Math.sin(19 * a + 12.1 * t) + 0.0068 * Math.sin(31 * a - 15.3 * t + 1.1) + 0.0045 * Math.sin(47 * a + 19.7 * t + 2.3)));
    const bite = FX.lerp(0.55, 1.2, FX.smoothstep(0.68, 0.95, k)) * FX.clamp(0.22 + 0.13 * Math.sin(2 * a + 0.7 + 2.1 * t) + 0.09 * Math.sin(3 * a - 1.9 - 2.9 * t) + 0.065 * Math.sin(5 * a + 4 + 5.1 * t)
      + 0.045 * Math.sin(9 * a + 1.3 - 7.3 * t) + 0.026 * Math.sin(17 * a + 2.2 + 11 * t) + 0.012 * Math.sin(29 * a - 13 * t), 0, 0.48);
    return ringRadius(t) * (1 + wob) * (k > 0 ? 1 - FX.smoothstep(0.05, 0.6, k) * bite : 1);
  };
  const strokeChannels = (si) => {
    const rnd = FX.rng(8831 + si * 977);
    const m = si === 0 ? 4 : 2 + Math.floor(rnd() * 2);
    const at = (a) => {
      const dx = Math.cos(a), dy = Math.sin(a);
      const reach = dy >= 0 ? RIN + 0.04 : Math.min((CY - 0.02) / Math.max(-dy, 1e-3), (RIN + 0.04) / Math.max(Math.abs(dx), 1e-3));
      return [dx * reach, CY + dy * reach];
    };
    let forks = null;
    if (si === 0) {
      const e0 = at(2.5), e1 = at(-0.62), along = (e, k) => [e[0] * k, CY + (e[1] - CY) * k];
      forks = [[[0, CY], e0], [[0.02, CY - 0.02], e1], [along(e1, 0.46), at(0.42)], [along(e0, 0.56), at(3.62)]];
    }
    return Array.from({ length: m }, (_, c) => {
      const a = ((c + 0.2 + 0.6 * rnd()) / m) * Math.PI * 2 + si * 1.9 + 0.55;
      let [ex, ey] = at(a), ox = 0, oy = CY, spread = 0.22;
      if (forks) { [ox, oy] = forks[c][0]; [ex, ey] = forks[c][1]; spread = 0.06; }
      const l = Math.hypot(ex - ox, ey - oy) || 1;
      return { dx: (ex - ox) / l, dy: (ey - oy) / l, end: [ex, ey, 0.2 + 0.28 * rnd()], root: [ox + (rnd() - 0.5) * spread, oy + (rnd() - 0.5) * spread, 0.06 + 0.1 * rnd()] };
    });
  };
  const noise1 = (x) => {
    const i = Math.floor(x), f = x - i;
    const h = (n) => { const v = Math.sin(n * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
    return FX.lerp(h(i), h(i + 1), f * f * (3 - 2 * f));
  };
  function planArcs(t) {
    const bolts = [], lights = [];
    const add = (pts, r0, r1, color, halo) => bolts.push([pts, r0, r1, color, halo]);
    const light = (p, k, contact) => { if (k > 0.02) lights.push({ p, k, contact: contact ? 1 : 0 }); };
    const E = ringEnergy(t), R = ringRadius(t);
    const face = (th, r, z = 0.47) => [Math.cos(th) * r, Math.max(0.03, CY + Math.sin(th) * r), z];
    const ringPt = (a, z = 0) => [Math.cos(a) * ringAt(a, t), CY + Math.sin(a) * ringAt(a, t), z];
    if (t > 1.2 && t < 2.15) {
      const ramp = FX.smoothstep(1.2, 1.7, t) * (1 - FX.smoothstep(1.95, 2.15, t));
      for (let i = 0; i < 22; i++) {
        const n = Math.floor(t * 13 + i * 0.61);
        const rn = FX.rng(n * 3571 + i * 211 + 7);
        if (rn() > 0.3 * ramp) continue;
        const fix = FX.rng(i * 7919 + 101);
        let root, out;
        const dir = rn() < 0.5 ? -1 : 1;
        if (i < 10) {
          const th = 0.12 + fix() * (Math.PI - 0.24) + (rn() - 0.5) * 0.12;
          root = face(th, RIN + 0.04 + 0.12 * fix(), 0.475);
          out = [-Math.sin(th) * dir, Math.cos(th) * dir, 0];
        } else if (i < 15) {
          const side = fix() < 0.5 ? -1 : 1;
          root = [side * (2.14 + 0.1 * fix()), 0.15 + fix() * 1.85 + (rn() - 0.5) * 0.1, 0.475];
          out = [0, root[1] < 0.7 ? 1 : dir, 0];
        } else {
          const th = ((Math.floor(fix() * 13) + 0.5) / 13) * Math.PI;
          root = face(th + (rn() - 0.5) * 0.09, 2.43 + (rn() - 0.5) * 0.3, 0.49);
          const a = rn() * Math.PI * 2;
          out = [Math.cos(a), Math.abs(Math.sin(a)), 0];
        }
        const len = 0.17 + 0.32 * rn() * rn();
        const tip = v3.add(root, v3.scale(v3.norm([out[0] + (rn() - 0.5) * 0.6, out[1] + (rn() - 0.5) * 0.6, 0]), len));
        const c = v3.scale([0.6, 1.5, 3.4], (0.45 + 0.8 * rn()) * ramp);
        const pts = bolt(root, tip, rn, 4, 0.22);
        add(pts, 0.0024, 0.0005, c, 4);
        const at = pts[5 + Math.floor(rn() * 6)];
        add(bolt(at, v3.add(at, v3.scale(v3.norm([out[0] + (rn() - 0.5) * 1.2, out[1] + (rn() - 0.5) * 1.2, 0]), len * 0.3)), rn, 2, 0.22), 0.0011, 0.0004, v3.scale(c, 0.55), 3);
        if (i % 4 === 0) light(root, 0.16 * ramp, true);
      }
    }
    if (t > 1.72 && t < 2.32) {
      const k = FX.smoothstep(1.72, 2.0, t) * (1 - FX.smoothstep(2.12, 2.32, t));
      for (let i = 0; i < 4; i++) {
        const P = 0.098 + 0.017 * i, off = i * 0.037, n = Math.floor((t + off) / P), frac = t + off - n * P;
        if (frac > 0.052) continue;
        const ep = FX.rng(Math.floor(n / 2) * 131 + i * 977 + 5), rnd = FX.rng(n * 7919 + i * 13 + 1);
        let a, b;
        if (t >= T_RING && i < 2) {
          const th = ((i === 0 ? 6 : Math.floor(ep() * 13)) + 0.5) / 13 * Math.PI;
          a = face(th, 2.14, 0.5);
          const behind = i === 0 ? 0 : Math.min(Math.max(traceAt(t), 0) * Math.PI * 2, 0.25 + ep() * 2.4);
          const ha = TRACE_A0 + Math.min(traceAt(t), 1.25) * Math.PI * 2 - behind, hr = R0 * 0.985;
          b = [Math.cos(ha) * hr, CY + Math.sin(ha) * hr, 0.03];
        } else if (ep() < 0.3) {
          const side = ep() < 0.5 ? -1 : 1;
          a = [side * (2.14 + ep() * 0.3), 0.45 + ep() * 1.1, 0.52];
          b = [side * (1.5 + ep() * 1.2), 0.02, 0.6 + ep() * 0.8];
        } else {
          const j1 = Math.floor(ep() * 13), j2 = FX.clamp(j1 + (ep() < 0.5 ? -1 : 1) * (2 + Math.floor(ep() * 3)), 0, 12);
          a = face(((j1 + 0.3 + 0.4 * ep()) / 13) * Math.PI, 2.14 + ep() * 0.2);
          b = face((((j2 === j1 ? (j1 + 6) % 13 : j2) + 0.3 + 0.4 * ep()) / 13) * Math.PI, 2.2 + ep() * 0.45);
        }
        const mid = v3.add(v3.lerp(a, b, 0.4 + 0.2 * rnd()), [(rnd() - 0.5) * 0.15, (rnd() - 0.5) * 0.15, 0.16 + 0.22 * rnd()]);
        const pts = bolt(a, mid, rnd, 5, 0.17).concat(bolt(mid, b, rnd, 5, 0.17).slice(1));
        const s = k * (0.55 + 0.55 * rnd()) * (1 - 0.4 * frac / 0.052);
        add(pts, 0.0075, 0.0028, v3.scale([1.6, 4.2, 7.5], s), 6);
        for (let f = 0; f < 3; f++) {
          const at = 6 + Math.floor(rnd() * (pts.length - 12));
          add(bolt(pts[at], v3.add(pts[at], [(rnd() - 0.5) * 0.45, (rnd() - 0.5) * 0.45, (rnd() - 0.35) * 0.22]), rnd, 4, 0.2), 0.0022, 0.0006, v3.scale([1.0, 2.6, 6.0], s * 0.6), 4);
        }
        light(a, s, true); light(b, s, !(t >= T_RING && i < 2)); light(mid, s * 0.55, false);
      }
    }
    if (t >= T_SNAP && t < T_SNAP + 0.34) {
      const age = t - T_SNAP;
      STROKES.forEach(([start, dur, kS], si) => {
        const x = age - start;
        if (x < 0) return;
        const v = x < dur ? kS * (1 - 0.3 * x / dur) : 0;
        const glow = x >= dur && x < dur + 0.13 ? kS * Math.exp(-(x - dur) / 0.03) : 0;
        if (v <= 0 && glow < 0.03) return;
        const trunks = [];
        strokeChannels(si).forEach(({ dx, dy, end, root }, c) => {
          const path = FX.rng(si * 6151 + c * 131 + 17);
          if (si === 0 && c >= 2) { const from = trunks[c === 2 ? 1 : 0]; root = from[Math.round((c === 2 ? 0.46 : 0.56) * (from.length - 1))]; }
          const wp = v3.add(v3.lerp(root, end, 0.33 + 0.2 * path()), [(path() - 0.5) * 0.75, (path() - 0.5) * 0.75, (path() - 0.3) * 0.45]);
          const wq = v3.add(v3.lerp(root, end, 0.66 + 0.14 * path()), [(path() - 0.5) * 0.5, (path() - 0.5) * 0.5, (path() - 0.4) * 0.3]);
          const pts = bolt(root, wp, path, 5, 0.23).concat(bolt(wp, wq, path, 5, 0.23).slice(1), bolt(wq, end, path, 5, 0.2).slice(1));
          trunks.push(pts);
          if (v > 0) add(pts, 0.016 * Math.sqrt(kS), 0.006, v3.scale([5.5, 9.5, 17.0], v), 4);
          else add(pts, 0.006, 0.003, v3.scale([0.55, 0.75, 2.4], glow), 4);
          for (let f = 0; f < 7; f++) {
            const at = 6 + Math.floor(path() * (pts.length - 20));
            const reachF = 0.12 + 0.62 * path() * path();
            const tip = v3.add(pts[at], [dx * reachF * 0.5 + (path() - 0.5) * reachF * 1.6, dy * reachF * 0.5 + (path() - 0.5) * reachF * 1.6, (path() - 0.4) * 0.35]);
            if (tip[1] < 0.02) tip[1] = 0.02;
            const fork = bolt(pts[at], tip, path, 5, 0.26);
            const sub = bolt(fork[14], v3.add(fork[14], [(path() - 0.5) * reachF, (path() - 0.5) * reachF, (path() - 0.5) * 0.15]), path, 4, 0.3);
            if (v > 0) {
              add(fork, 0.0058 * Math.sqrt(kS), 0.0007, v3.scale([2.4, 4.6, 9.0], v * 0.75), 4);
              add(sub, 0.0028, 0.0005, v3.scale([2.2, 4.0, 8.5], v * 0.45), 3);
            }
          }
          light(end, v * 3.2 + glow * 0.6, true);
        });
      });
    }
    if (t >= T_SNAP && t < T_SNAP + 0.45) {
      const age = t - T_SNAP, rnd = FX.rng(Math.floor(t * 20) * 6151 + 3);
      const n = Math.round(8 * (1 - FX.smoothstep(0.1, 0.45, age)));
      for (let i = 0; i < n; i++) {
        const slot = FX.rng(Math.floor(t * 4 + i * 0.61) * 977 + i * 53);
        const kind = slot();
        let a, b;
        if (kind < 0.55) {
          const th = slot() * Math.PI, r = RIN + 0.08 + slot() * 0.5;
          const th2 = th + (slot() - 0.5) * 0.34, r2 = r + (slot() - 0.5) * 0.3;
          a = face(th, r); b = face(th2, r2);
        } else if (kind < 0.75) {
          const x = (slot() < 0.5 ? -1 : 1) * (2.15 + slot() * 0.5), y = 0.15 + slot() * 1.9;
          a = [x, y, 0.5]; b = [x + (slot() - 0.5) * 0.35, Math.max(0.02, y - 0.1 - slot() * 0.4), 0.5];
        } else if (age < 0.16) {
          const th = slot() * Math.PI * 2, r = 0.3 + slot() * 1.9;
          a = [Math.sin(th) * r, 0.015, FZ + Math.cos(th) * r];
          b = [a[0] + (slot() - 0.5) * 0.8, 0.015, a[2] + (slot() - 0.5) * 0.8];
        } else continue;
        if (rnd() < 0.35) continue;
        const s = (0.35 + rnd() * 0.8) * (1 - age * 1.8);
        add(bolt(a, b, rnd, 5, 0.22), 0.0026, 0.0008, v3.scale([0.5, 1.6, 4.0], s), 4);
        light(a, s * 0.35, true);
      }
    }
    if (t >= T_SNAP || R <= 0.05 || E <= 0 || traceAt(t) < 1.0) return { bolts, lights };
    const surge = surgeAt(t);
    if (t >= T_SURGE && t < T_SURGE + 0.45) SURGE.forEach(([start, dur, w, j, a0], si) => {
      const x = t - T_SURGE - start;
      if (x < 0) return;
      const on = x < dur, v = on ? w * (1 - 0.35 * x / dur) : w * 0.4 * Math.exp(-(x - dur) / 0.03);
      if (v < 0.04) return;
      const rnd = FX.rng(Math.floor(t * 30) * 2711 + 9 + si * 101), path = FX.rng(si * 5309 + 71);
      const th = ((j + 0.5) / 13) * Math.PI, to = face(th, 2.4);
      const from = ringPt(a0 + (path() - 0.5) * 0.16);
      const mid = v3.add(v3.lerp(from, to, 0.4 + 0.2 * path()), [(path() - 0.5) * 0.45, (path() - 0.5) * 0.45, 0.3 + 0.2 * path()]);
      const pts = bolt(from, mid, rnd, 5, 0.23).concat(bolt(mid, to, rnd, 5, 0.23).slice(1));
      const c = v3.scale(on ? [1.8, 4.6, 8.0] : [0.7, 0.9, 2.8], Math.min(1.2, v * (0.8 + 0.4 * rnd()) * (on ? 1 : 1.6)));
      add(pts, (on ? 0.029 : 0.01) * w, on ? 0.006 : 0.002, c, 5);
      for (let b = 0; b < (on ? 4 : 0); b++) {
        const at = 6 + Math.floor(rnd() * (pts.length - 12));
        const end = v3.add(pts[at], [(rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.8, (rnd() - 0.6) * 0.4]);
        add(bolt(pts[at], end, rnd, 4, 0.24), 0.0075 * w, 0.0007, v3.scale(c, 0.55), 4);
      }
      for (let b = 0; b < (on ? 2 : 0); b++) {
        const a = rnd() * 6.3, r = 0.1 + rnd() * 0.3;
        add(bolt(to, [to[0] + Math.cos(a) * r, to[1] + Math.sin(a) * r, 0.47], rnd, 4, 0.26), 0.0032, 0.0006, v3.scale(c, 0.45), 4);
      }
      light(to, v * 2.0 * (on ? 1 : 0.4), true); light(mid, v * w, false);
    });
    if (t >= T_SURGE && t < T_SURGE + 0.7) for (const [start, , w, j] of SURGE.slice(0, 2)) {
      const lit = FX.smoothstep(start, start + 0.02, t - T_SURGE);
      if (lit > 0) light(face(((j + 0.5) / 13) * Math.PI, 2.4, 0.85), surge * w * 2.6 * lit, false);
    }
    const fine = FX.rng(Math.floor(t * 480) * 193 + 7);
    const k = collapseK(t);
    const count = Math.round(6 + 4 * FX.pulse(t, T_TEAR, 0.05, 0.35) + 8 * k);
    if (k > 0.3) {
      const n = Math.floor(t * 12), pick = FX.rng(n * 5779 + 11), a1 = (pick() < 0.5 ? 0 : Math.PI) + (pick() - 0.5) * 1.4 + 0.2;
      if (t - n / 12 < 0.045 + 0.012 * pick()) {
        const dx = Math.cos(a1), dy = Math.sin(a1);
        const reach = dy >= 0 ? RIN : Math.min((CY - 0.02) / Math.max(-dy, 1e-3), RIN / Math.max(Math.abs(dx), 1e-3));
        const to = [dx * reach, Math.max(0.02, CY + dy * reach), CY + dy * reach < 0.05 ? 0.25 + 0.45 * pick() : 0.44];
        const s = (0.6 + 0.5 * pick()) * Math.min(E, 1.6);
        const pts = bolt(ringPt(a1 + (pick() - 0.5) * 0.4), to, pick, 6, 0.27, fine);
        add(pts, 0.0065, 0.0016, v3.scale([1.6, 4.0, 7.5], s), 5);
        for (let f = 0; f < 3; f++) {
          const at = 8 + Math.floor(pick() * (pts.length - 24));
          add(bolt(pts[at], v3.add(pts[at], [(pick() - 0.5) * 0.7, (pick() - 0.5) * 0.7, (pick() - 0.4) * 0.25]), pick, 4, 0.22, fine), 0.0024, 0.0005, v3.scale([1.4, 3.4, 7.0], s * 0.55), 4);
        }
        light(to, s, true);
      }
    }
    for (let i = 0; k > 0.3 && i < count; i++) {
      const fix = FX.rng(i * 4099 + 17);
      const D = 0.25 + 0.24 * fix(), off = fix() * D;
      const n = Math.floor((t + off) / D), u = (t + off) / D - n;
      const slot = FX.rng(n * 131 + i * 7919 + 5);
      const env = FX.smoothstep(0, 0.14, u) * (1 - FX.smoothstep(0.66, 1, u));
      if (env < 0.04) continue;
      const seed = 1 + slot() * 900;
      const I = (0.55 + 0.75 * slot()) * env * (0.74 + 0.52 * noise1(t * 27 + seed)) * Math.min(E, 2);
      const a0 = i * 2.39996 + (slot() - 0.5) * 1.3 + spin(t) * 0.35;
      const from = ringPt(a0, (slot() - 0.5) * 0.08);
      const span = (slot() < 0.5 ? -1 : 1) * (0.2 + slot() * 0.45);
      if (slot() < 0.35) continue;
      const c = v3.scale([1.5, 3.8, 7.2], I * 0.7);
      let prev = from;
      for (let j = 1; j <= 3; j++) {
        const aj = a0 + (span * j) / 3, rr = ringAt(aj, t) * (1 + (noise1(t * 9 + seed + j * 5.1) - 0.5) * 0.14);
        const next = [Math.cos(aj) * rr, CY + Math.sin(aj) * rr, (noise1(t * 7 + seed + j * 9.7) - 0.5) * 0.2];
        add(liveBolt(prev, next, seed + j * 41, 3, 0.24, t, 9), 0.0042, 0.0022, c, 4);
        prev = next;
      }
    }
    for (let i = 0; i < 9; i++) {
      const fix = FX.rng(i * 4099 + 17);
      const D = 0.3 + 0.26 * fix(), off = fix() * D;
      const n = Math.floor((t + off) / D), u = (t + off) / D - n, born = n * D - off;
      const slot = FX.rng(n * 131 + i * 7919 + 5);
      if (k > 0.3 || slot() > 0.5 + 0.35 * FX.pulse(t, T_TEAR, 0.05, 0.35)) continue;
      const env = FX.smoothstep(0, 0.12, u) * (1 - FX.smoothstep(0.55, 1, u));
      if (env < 0.04) continue;
      const seed = 1 + slot() * 900;
      const I = (0.55 + 0.6 * slot()) * env * (0.72 + 0.56 * noise1(t * 23 + seed)) * Math.min(E, 2);
      const aB = i * 2.39996 + (slot() - 0.5) * 1.3 + spin(born) * 0.35;
      const a1 = aB + (slot() - 0.5) * 0.32, c1 = Math.cos(a1), s1 = Math.sin(a1);
      const zs = 0.12 + 0.3 * slot();
      let to;
      if (s1 > -0.05) {
        const onFace = slot() < 0.25, r = onFace ? RIN + 0.06 + 0.1 * slot() : RIN + 0.012;
        const a2 = a1 + (FX.rng((Math.floor(t * 17 + seed) * 7919 + 13) % 2147483629)() - 0.5) * 0.2;
        to = [Math.cos(a2) * r, CY + Math.sin(a2) * r, onFace ? 0.47 : zs + (noise1(t * 13 + seed) - 0.5) * 0.16];
      } else if (s1 < -0.9) to = [c1 * R * 0.9 + (slot() - 0.5) * 0.25, 0.015, 0.02 + 0.2 * slot()];
      else if (Math.abs(c1) > 0.55) to = [Math.sign(c1) * (RIN + 0.005), Math.max(0.08, CY + s1 * 2.15), zs];
      else continue;
      if (s1 <= -0.05) to = hop(to, s1 < -0.9 ? 0 : 1, seed, t, 0.11, 0.2);
      const aF = a1 - (a1 - aB) * 0.6 + (spin(t) - spin(born)) * 0.12;
      const from = ringPt(aF + (noise1(t * 4.3 + seed) - 0.5) * 0.18, 0.02);
      const span = v3.len(v3.sub(to, from));
      if (span > 1.05) continue;
      const bow = v3.add(v3.lerp(from, to, 0.5), [0, 0, 0.05 + 0.18 * span * slot()]);
      const pts = liveBolt(from, bow, seed, 4, 0.2, t, 4).concat(liveBolt(bow, to, seed + 301, 4, 0.2, t, 4).slice(1));
      const col = v3.scale([0.85, 2.7, 6.6], I);
      add(pts, 0.0048, 0.0026, col, 5);
      for (let b = 0; b < 3; b++) {
        const at = Math.floor((0.15 + 0.6 * slot()) * (pts.length - 2));
        const P = pts[at], Dv = v3.sub(to, P);
        const end = v3.add(P, [Dv[0] * 0.45 + (slot() - 0.5) * 0.24, Dv[1] * 0.45 + (slot() - 0.5) * 0.24, Dv[2] * 0.45 + (slot() - 0.4) * 0.12]);
        if (end[1] < 0.02) end[1] = 0.02;
        add(liveBolt(P, end, seed + 601 + b * 97, 4, 0.24, t, 6), 0.0026, 0.0005, v3.scale(col, 0.4), 4);
      }
      light(to, I * 0.6, true);
      light(pts[pts.length >> 1], I * 0.2, false);
    }
    if (k <= 0.3) for (let i = 0; i < 4; i++) {
      const onFloor = i >= 2;
      const D = onFloor ? 0.43 + 0.08 * (i - 2) : 0.74 + 0.13 * i, off = i * 0.29;
      const n = Math.floor((t + off) / D), u = (t + off) / D - n;
      const slot = FX.rng(n * 593 + i * 2311 + 41);
      const env = FX.smoothstep(0, 0.1, u) * (1 - FX.smoothstep(onFloor ? 0.55 : 0.8, onFloor ? 0.75 : 1, u));
      if (env < 0.04 || slot() < (onFloor ? 0.5 : 0.56)) continue;
      const seed = 3 + slot() * 800;
      const I = (onFloor ? 0.3 + 0.75 * noise1(t * 29 + seed) : 0.6 + 0.7 * noise1(t * 19 + seed)) * env * Math.min(E, 2);
      const a = [3.4, -0.28, 4.22, 5.08][i] + (slot() - 0.5) * (onFloor ? 0.55 : 0.3);
      const to = hop(onFloor ? [(i === 2 ? -1 : 1) * (1.42 + 0.4 * slot()), 0.015, 0.06 + 0.2 * slot()]
        : [(i === 0 ? -1 : 1) * 2.085, 0.75 + 1.1 * slot(), 0.1 + 0.3 * slot()], onFloor ? 0 : 1, seed, t, 0.13, onFloor ? 0.18 : 0.32);
      const from = ringPt(a + (noise1(t * 3.7 + seed) - 0.5) * 0.3, 0.02);
      const bow = v3.add(v3.lerp(from, to, 0.5), [(slot() - 0.5) * 0.12, (slot() - 0.5) * 0.12, 0.06 + 0.1 * slot()]);
      const pts = liveBolt(from, bow, seed, 4, 0.22, t, 5).concat(liveBolt(bow, to, seed + 301, 4, 0.22, t, 5).slice(1));
      const col = v3.scale([0.95, 2.9, 7.0], I * 0.8);
      add(pts, onFloor ? 0.0024 : 0.0036, onFloor ? 0.0034 : 0.0032, col, 5);
      for (let b = 0; b < (onFloor ? 2 : 4); b++) {
        const P = pts[Math.floor((pts.length - 1) * (1 - (2 + b * 4) / 64))];
        const end = onFloor ? [to[0] + (slot() - 0.5) * 0.55, 0.015, to[2] + (slot() - 0.35) * 0.4]
          : [to[0], Math.max(0.05, to[1] + (slot() - 0.5) * 0.6), to[2] + (slot() - 0.3) * 0.3];
        add(liveBolt(P, end, seed + 901 + b * 61, 4, 0.3, t, 5), 0.0022, 0.0005, v3.scale(col, 0.4), 4);
      }
      light(to, I * 0.8, true);
    }
    if (k <= 0.3) for (let i = 0; i < 8; i++) {
      const fix = FX.rng(i * 3307 + 29);
      const D = 0.34 + 0.3 * fix(), off = fix() * D;
      const n = Math.floor((t + off) / D), u = (t + off) / D - n, born = n * D - off;
      const slot = FX.rng(n * 197 + i * 5171 + 3);
      const env = FX.smoothstep(0, 0.15, u) * (1 - FX.smoothstep(0.55, 1, u));
      if (env < 0.04 || slot() < 0.25) continue;
      const seed = 2 + slot() * 700;
      const a0 = i * 2.39996 + slot() * 1.4 + spin(born) * 0.3 + (spin(t) - spin(born)) * 0.62;
      const a1 = a0 + 0.2 + 0.34 * slot(), am = (a0 + a1) / 2;
      const rm = ringAt(am, t) + 0.05 + 0.11 * slot();
      const from = ringPt(a0, 0.03), to = ringPt(a1, 0.03);
      const mid = [Math.cos(am) * rm, CY + Math.sin(am) * rm, 0.05 + 0.06 * slot()];
      const pts = liveBolt(from, mid, seed, 4, 0.19, t, 3).concat(liveBolt(mid, to, seed + 211, 4, 0.19, t, 3).slice(1));
      const I = (0.28 + 0.55 * slot()) * env * (0.75 + 0.5 * noise1(t * 17 + seed)) * Math.min(E, 2);
      const col = v3.scale([1.5, 4.0, 8.2], I);
      add(pts, 0.0048, 0.0016, col, 5);
      for (let b = 0; b < 2; b++) {
        const P = pts[5 + Math.floor(slot() * (pts.length - 10))];
        const out = v3.norm([P[0], P[1] - CY, 0]);
        const end = v3.add(P, [out[0] * (0.05 + 0.1 * slot()) - out[1] * (slot() - 0.5) * 0.2, out[1] * (0.05 + 0.1 * slot()) + out[0] * (slot() - 0.5) * 0.2, 0.04 * slot()]);
        add(liveBolt(P, end, seed + 401 + b * 53, 3, 0.26, t, 4), 0.0022, 0.0005, v3.scale(col, 0.55), 3);
      }
    }
    if (k <= 0.3) for (let i = 0; i < 9; i++) {
      const fix = FX.rng(i * 2713 + 61);
      const D = 0.4 + 0.42 * fix(), off = fix() * D;
      const n = Math.floor((t + off) / D), u = (t + off) / D - n, born = n * D - off;
      const slot = FX.rng(n * 419 + i * 6007 + 17);
      const env = FX.smoothstep(0, 0.14, u) * (1 - FX.smoothstep(0.4, 1, u));
      if (env < 0.04 || slot() < 0.22) continue;
      const seed = 5 + slot() * 600, wide = slot(), out = slot(), dz = slot(), I0 = 0.35 + 0.8 * slot() * slot();
      const a0 = i * 2.39996 + slot() * 1.7 + spin(born) * 0.3 + (spin(t) - spin(born)) * 0.55, len = 0.26 + 0.42 * wide;
      const open_ = Math.sin(a0 + len * 0.7) < -0.3 && Math.abs(Math.cos(a0 + len)) < 0.86;
      const reach = (open_ ? 0.12 + 0.34 * out : out < 0.4 ? -0.05 - 0.12 * out : 0.06 + 0.07 * out) * (0.6 + 0.4 * u);
      const I = I0 * env * (0.72 + 0.56 * noise1(t * 21 + seed)) * Math.min(E, 2);
      let prev = ringPt(a0, 0.03);
      for (let j = 1; j <= 4; j++) {
        const s = j / 4, a = a0 + len * s, rr = ringAt(a, t) + reach * Math.pow(s, 1.6) + (noise1(t * 6 + seed + j * 7.3) - 0.5) * 0.05 * s;
        const next = [Math.cos(a) * rr, CY + Math.sin(a) * rr, 0.03 + (0.04 + 0.16 * dz) * s];
        const left = Math.pow(1 - (j - 0.7) / 4, 1.3);
        add(liveBolt(prev, next, seed + j * 53, 3, 0.2, t, 4), 0.0046 * (1.15 - s * 0.85), 0.0046 * (1.15 - Math.min(s + 0.25, 1.0) * 0.98), v3.scale([1.5, 4.0, 8.2], I * left), 5);
        prev = next;
      }
    }
    return { bolts, lights };
  }
  const arcLights = (plan) => {
    const top = plan.lights.slice().sort((a, b) => b.k - a.k).slice(0, 8);
    const P = new Float32Array(32), I = new Float32Array(32), C = new Float32Array(32);
    top.forEach((l, i) => {
      const stone = l.contact && l.p[1] > 0.06 && Math.hypot(l.p[0], l.p[1] - CY) > RIN - 0.06 && Math.abs(l.p[0]) < 3.0;
      P.set([l.p[0], l.p[1], stone ? Math.max(l.p[2], 0.5) : l.p[2], l.contact], i * 4);
      I.set([0.075 * l.k, 0.11 * l.k, 0.24 * l.k, 0], i * 4);
      if (l.contact) C.set([l.p[0], l.p[1], l.p[2], Math.min(l.k, 1.2)], i * 4);
    });
    return { P, I, C, top };
  };
  function buildArcs(seg, plan) {
    seg.clear();
    for (const b of plan.bolts) pushBolt(seg, ...b);
  }

  FX.register({
    id: 'portal',
    title: 'Arcane portal',
    orbit: { yaw: [-1.1, 1.1], pitch: [-0.1, 1.45], zoom: [0.55, 1.2] },
    order: 6,
    blurb: 'Carved sigils wake in a ruin in a moonlit forest and a ring of sparks tears a window into another world: ray-marched dunes and floating isles behind the membrane, its light across mossed stone, wet flagstones and ferns, leaves and dust dragged in.',
    duration: 9,
    simRate: 60,
    taa: 0.72,
    lens: { radius: 0.006 },
    ao: { radius: 0.5, strength: 0.85, contact: 0.3, reach: 0.3 },
    create(ctx) {
      const G = ctx.G;
      const detail = ctx.pick({ low: 0.6, medium: 0.8, high: 1.0, ultra: 1.2 });
      const set = buildSet(detail);

      const hooks = { draw: null, shadow: null };
      FX.worldItem('portalSet', {
        order: 0.5,
        materials: () => ['ashlar', 'moss', 'rock', 'sand', 'soil', 'bark'],
        create: () => ({ drawShadow: (w, f) => hooks.shadow(w, f), draw: (w, f) => hooks.draw(w, f) }),
      });
      const terrainU = {};
      const open = (x, z) => {
        const rim = paveD(x, z) + (noise3(x * 1.3, 2.2, z * 1.3) - 0.5) * 3.2;
        if (rim > -0.2) return 1;
        const foot = Math.abs(x) > 3.1 && Math.abs(x) < 5.6 && z > -1.5 && z < 1.0 && Math.abs(z + 0.05) > 0.4;
        return foot && noise3(x * 2.1, 7.7, z * 2.1) > 0.45 ? 1 : 0;
      };
      const world = ctx.world({
        preset: 'night', shadowCenter: [0, 1, -3], shadowRadius: 17,
        sky: {
          sunDir: MOON, sun: [1.55, 2.05, 3.25], ambSky: [0.17, 0.248, 0.445], ambGround: [0.058, 0.062, 0.072],
          top: [0.004, 0.009, 0.028], horizon: [0.04, 0.064, 0.116], fog: [0.024, 0.17, 0, 0.84],
          disc: 0, stars: 0.6, galaxy: 0.2, clouds: 0.16, ridge: [0.12, 0.055, 0.02, 1.4], snow: 0.12,
          forest: 0.8,
        },
        terrain: {
          size: 400, inner: 28, height: HEIGHT,
          layers: { base: 'litter', patch: 'moss', cliff: 'rock' }, scale: [1, 1.3, 2.4, 1], cliff: [0.6, 0.8], macro: 0.16,
          splat: splatGLSL(), mod: modGLSL(), uniforms: terrainU,
        },
        portalSet: {},
        rocks: {
          style: 'granite', cover: 'moss', coverAmount: 0.8, wet: 0.25, layout: 'boulders', stage: 11.5, density: 0.55,
          avoid: [[0, 12, 5], [0, 7, 4]],
          place: [
            { kind: 'outcrop', pos: [-17, -15], scale: 3.0, variant: 2 }, { kind: 'outcrop', pos: [18, -20], scale: 3.4, variant: 1 },
          ],
        },
        grass: { species: 'meadow', density: 0.62, sparse: 0.05, height: [0.3, 0.72], width: 1.9, stems: 0.0, twist: 0.35, dryness: 0.06, stands: 0.45, vary: 0.8, follow: false, clearing: 2.6, mask: open,
          colors: { root: [0.007, 0.011, 0.005], mid: [0.025, 0.044, 0.021], tip: [0.072, 0.104, 0.052], dry: [0.15, 0.12, 0.072], trans: [0.13, 0.18, 0.06] } },
        plants: { set: { fern: 1.7, broadleaf: 0.35, shrub: 0.2, forbs: 0.5 }, clearing: 2.6, maxDist: 42, mask: open,
          tint: [0.82, 0.66, 0.82] },
        trees: {
          species: { spruce: 2.9, pine: 2.0, birch: 0.04, juniper: 0.45, snag: 0.2, log: 0.18, stump: 0.1 }, variants: 4,
          inner: 14.5, radius: 115, spacing: 4.2, coverage: 0.6,
          tint: [0.58, 0.5, 0.74],
          corridor: { from: [0, 13], to: [-7, -90], width: 15 },
          positions: [[-12.4, -8.0, 'spruce', 0.92], [-15.6, -3.2, 'spruce', 1.08], [-10.2, -15.0, 'spruce', 0.68], [14.6, -10.5, 'pine', 1.28],
            [16.9, -2.4, 'spruce', 1.2], [11.4, -16.4, 'spruce', 0.78], [-13.6, 5.8, 'spruce', 0.84], [16.2, 7.0, 'pine', 0.92],
            [-11.9, -21.8, 'spruce', 1.38], [12.8, -21.0, 'pine', 1.1], [-13.5, -33.0, 'spruce', 0.9], [13.2, -35.0, 'spruce', 1.3],
            [-17.0, -46.0, 'pine', 1.15], [15.5, -50.0, 'spruce', 0.78], [-9.6, -27.0, 'snag', 0.82], [-5.5, -30.0, 'stump', 1.0],
            [-11.0, -5.0, 'pine', 0.8], [-12.4, -12.6, 'birch', 0.94], [-15.2, -13.6, 'spruce', 0.72], [-16.6, -23.5, 'pine', 0.86],
            [11.4, -12.0, 'spruce', 0.74], [12.9, -6.0, 'juniper', 1.25], [18.0, -12.5, 'pine', 0.9], [-18.4, -6.5, 'birch', 1.0],
            [19.5, -20.5, 'pine', 1.32], [-21.5, -16.5, 'spruce', 1.36], [12.4, -31.0, 'spruce', 0.62], [-10.4, -40.0, 'pine', 0.74]],
        },
      });

      if (world.trees) world.trees.trees = world.trees.trees.filter((t) => {
        const sp = world.trees.variants[t.vi].species;
        if ((t.auto || t.sap) && (t.x - 2) * 0.5736 + (t.z + 80) * 0.8192 < 3.5 && Math.abs((t.x - 2) * 0.8192 - (t.z + 80) * 0.5736) < 52) return false;
        if ((t.auto || t.sap) && t.z < -55 && Math.abs(t.x - 4) < 40 && (sp === 'snag' || sp === 'juniper' || sp === 'stump' || sp === 'log' || t.sap || t.h < 6.5)) return false;
        if (!t.auto) return true;
        const rel = [t.x - 1.9, t.y - 2.5, t.z - 10.0], depth = -0.186 * rel[0] - 0.022 * rel[1] - 0.982 * rel[2];
        if (depth < 1 || depth > 85) return true;
        const across = (0.982 * rel[0] - 0.186 * rel[2]) / depth / 0.718, wide = t.r / depth / 0.718;
        return !(across + wide > 0.37 && across - wide < 0.6 && (rel[1] + t.h) / depth / 0.404 > 0.3);
      });
      const stand = (x, z) => world.trees && world.trees.trees.find((q) => !q.auto && !q.sap && Math.abs(q.x - x) < 0.01 && Math.abs(q.z - z) < 0.01);
      for (const [x, z, nx, nz, k] of [[-12.4, -12.6, -21.0, -26.5, 1.1]]) {
        const q = stand(x, z);
        if (q) Object.assign(q, { x: nx, z: nz, scale: q.scale * k, h: q.h * k, r: q.r * k, y: world.heightAt(nx, nz) - 0.22 * q.scale * k });
      }
      if (world.trees) for (const q of world.trees.trees) { const w = q.rnd * 7.13, n = Math.floor(w); q.rnd = (n + 0.4 * (w - n)) / 7.13; }
      if (stand(19.5, -20.5)) stand(19.5, -20.5).rnd = 0.003;
      if (world.plants) {
        const spare = world.plants.items.filter((p) => p.z > 14);
        const spots = [['broadleaf', -3.45, 4.75, 0.95], ['fern', -4.3, 3.8, 1.15], ['forbs', -2.8, 5.55, 1.1], ['fern', -5.2, 4.9, 0.9],
          ['fern', 4.25, 3.6, 0.9], ['forbs', 4.75, 4.6, 1.2], ['forbs', 3.55, 5.35, 1.0], ['broadleaf', 5.35, 3.1, 0.85]];
        for (const [kind, x, z, scale] of spots) {
          const i = spare.findIndex((p) => world.plants.variants[p.vi].kind === kind);
          if (i < 0) continue;
          Object.assign(spare.splice(i, 1)[0], { x, z, y: world.heightAt(x, z) - 0.025 * scale, scale });
        }
      }
      terrainU.uTreeSh = new Float32Array(96);
      (world.trees ? world.trees.trees : []).filter((t) => t.h > 2.5 && t.z < -9 && t.z > -48 && Math.abs(t.x - 0.3 * t.z) < 24)
        .sort((a, b) => Math.hypot(a.x + 3, a.z + 24) - Math.hypot(b.x + 3, b.z + 24)).slice(0, 24)
        .forEach((t, i) => terrainU.uTreeSh.set([t.x, t.z, t.h, t.r], i * 4));
      const outer = buildOuter((x, z) => world.heightAt(x, z), detail);
      set.ivy.push(...outer.ivy);
      const staticMeshes = [[set.vouss, 1], [set.pillar, 2], [set.plain, 0], [set.drums, 13], [set.core, 8], [set.archCore, 8, false, true], [set.moss, 10], [set.roots, 11],
        [outer.walls, 0, true], [outer.core, 8, true], [outer.moss, 10, true], [outer.cols, 6, true], [set.stems, 5], [outer.stems, 5, true]]
        .map(([geo, group, far, noTop]) => [ctx.mesh(geo, { attribs: [4, 4, 4], max: 1 }), group, far, noTop]);
      staticMeshes.forEach(([m, group]) => m.data.set([0, 0, 0, 1, 0, 0, 0, 1, group, 1, 0, 0]));

      const gravelN = ctx.pick({ low: 250, medium: 450, high: 700, ultra: 900 });
      const chunk = (seed, seg) => mergeGeo([[blockGeo({ half: [1.0, 0.56, 0.74], r: 0.07, seg, seed: 400 + seed, amp: 0.05, chips: 5, chip: 0.35, planes: breaks(9000 + seed, [1.0, 0.56, 0.74], [[0, 0.2, 0.55], [2, 0.12, 0.4], [1, 0.06, 0.2]], 0.06) }), 1]]);
      const rock = (seed) => {
        const half = [1.0, 0.6 + 0.25 * hashJ(seed, 2, 5), 0.66 + 0.2 * hashJ(seed, 7, 3)];
        const [h1, h2, h3, h4] = [1, 2, 3, 4].map((k) => hashJ(seed, k, 31) - 0.5);
        const wrench = ([x, y, z]) => {
          const kx = 1 + 0.55 * h1 * y + 0.7 * (noise3(y * 1.6 + seed, z * 1.6, 0.5) - 0.5);
          const kz = 1 + 0.5 * h2 * x + 0.7 * (noise3(x * 1.6, y * 1.6 + seed, 0.8) - 0.5);
          return [x * kx + 0.4 * h3 * y, y * (1 + 0.45 * h4 * x) + 0.7 * (noise3(x * 1.4, z * 1.4 + seed, 0.2) - 0.5) - 0.3 * h1 * z, z * kz];
        };
        return mergeGeo([[blockGeo({ half, r: 0.05, seg: 0.2, seed: 700 + seed, amp: 0.09, chips: 8, chip: 0.6, map: wrench,
          planes: breaks(11000 + seed, half, [[0, 0.15, 0.6], [-10, 0.15, 0.6], [1, 0.08, 0.34], [-11, 0.08, 0.3], [2, 0.1, 0.45], [-12, 0.1, 0.45]], 0.07) }), 1]]);
      };
      const gravel = [3, 8, 11].map((s) => ctx.mesh(chunk(s, 0.5), { attribs: [4, 4, 4], max: 400 }));
      const gravelCount = [0, 0, 0];
      const floaters = [1, 5, 9, 13].map((s) => ctx.mesh(rock(s), { attribs: [4, 4, 4], max: 16 }));
      {
        const rnd = FX.rng(2468);
        const feet = [[-3.7, 0.2, 1.0, 0.18], [3.7, 0.2, 1.0, 0.18], [-2.43, 0.62, 0.55, 0.12], [2.43, 0.62, 0.55, 0.12], [-4.9, 0.5, 0.45, 0.35], [4.9, 0.45, 0.45, 0.3],
          [5.3, 2.1, 1.1, 0.5], [-4.7, 2.95, 1.1, 0.3], [-3.2, -0.6, 0.9, 0.2], [3.2, -0.6, 0.9, 0.2], [-5.9, 1.6, 0.4, 1.0], [6.2, 2.8, 0.5, 0.9]];
        for (let i = 0; i < gravelN; i++) {
          const k = i % 3;
          let x, z, drifted = i % 10 < 7;
          if (drifted) {
            const [cx, cz, hw, hd] = feet[Math.floor(rnd() * feet.length)];
            x = cx + (rnd() - 0.5) * 2 * hw * (rnd() < 0.8 ? 1 : 1.8); z = cz + (rnd() - 0.5) * 2 * hd + rnd() * rnd() * rnd() * 0.6;
          } else {
            x = (rnd() - 0.5) * 12.5; z = -3 + rnd() * 10;
          }
          let s = 0.007 + Math.pow(rnd(), 3) * (drifted ? 0.07 : 0.032);
          if (Math.hypot(x, z - FZ) < 2.25) s *= 0.4;
          const q = qMul(qAxis([0, 1, 0], rnd() * 6.3), qAxis([rnd() - 0.5, 0, rnd() - 0.5], (rnd() - 0.5) * 1.1));
          gravel[k].data.set([x, s * 0.18, z, s, ...q, 9, 0.2 + rnd() * 0.3, 1, 0], gravelCount[k] * 12);
          gravelCount[k]++;
        }
      }
      const stonesN = ctx.pick({ low: 16, medium: 24, high: 32, ultra: 40 });

      const shardsN = ctx.pick({ low: 28, medium: 44, high: 64, ultra: 80 });
      const shardMeshes = [3, 7, 12, 19, 23].map((s) => ctx.mesh(shardGeo(s), { attribs: [4, 4, 4], max: shardsN }));

      const leavesN = ctx.pick({ low: 70, medium: 100, high: 130, ultra: 170 });
      const leafMesh = ctx.mesh(flyGeo(), { attribs: [4, 4, 4], max: 512 });
      const ivyMesh = ctx.mesh(leafGeo(), { attribs: [4, 4, 4], max: 10000 });
      const ivyCount = Math.min(set.ivy.length, 10000);
      for (let i = 0; i < ivyCount; i++) ivyMesh.data.set(set.ivy[i], i * 12);

      const litterMesh = ctx.mesh(leafGeo(), { attribs: [4, 4, 4], max: 1200 }), sprigMesh = ctx.mesh(sprigGeo(), { attribs: [4, 4, 4], max: 600 });
      const litterCount = Math.min(set.litter.length, 1200), sprigCount = Math.min(set.sprigs.length, 600);
      for (let i = 0; i < litterCount; i++) litterMesh.data.set(set.litter[i], i * 12);
      for (let i = 0; i < sprigCount; i++) sprigMesh.data.set(set.sprigs[i], i * 12);

      const tuftMesh = ctx.mesh(bladeGeo(), { attribs: [4, 4, 4], max: 1600 });
      let tuftCount = 0;
      {
        const rnd = FX.rng(1717);
        const spots = [];
        for (const [a0, deep, wide] of [[0.92, 0.44, 0.2], [-1.35, 0.6, 0.14], [2.5, 0.34, 0.26], [-0.38, 0.22, 0.08]]) {
          for (let i = 0; i < 9; i++) { const a = a0 + (rnd() - 0.5) * wide * 2.2, r = 2.36 - rnd() * deep * 0.8; spots.push([Math.sin(a) * r, FZ + Math.cos(a) * r, 0.6 + rnd() * 0.7]); }
        }
        for (const [cx, cz, k] of [[-3.62, 1.55, 1.15], [-3.05, 2.55, 0.9], [-3.85, 2.95, 1.25], [-3.3, 3.55, 0.75], [-2.75, 1.7, 0.7]]) {
          for (let i = 0; i < 7; i++) spots.push([cx + (rnd() - 0.5) * 0.55, cz + (rnd() - 0.5) * 0.3, (0.45 + rnd() * 0.8) * k]);
        }
        for (let i = 0; i < 70; i++) { const a = rnd() * Math.PI * 2, r = 2.3 + rnd() * rnd() * 0.42; spots.push([Math.sin(a) * r, FZ + Math.cos(a) * r, 0.35 + rnd() * 0.7]); }
        for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, r = [1.1, 1.66][i % 2] + (rnd() - 0.5) * 0.06; spots.push([Math.sin(a) * r, FZ + Math.cos(a) * r, 0.22 + rnd() * 0.3]); }
        for (const [x, z, k] of spots) {
          const blades = 4 + Math.floor(rnd() * 5);
          for (let b = 0; b < blades && tuftCount < 1600; b++) {
            const q = qMul(qAxis([0, 1, 0], rnd() * 6.3), qAxis([1, 0, 0], 0.1 + rnd() * 0.85));
            const g = 0.55 + rnd() * 0.8;
            tuftMesh.data.set([x + (rnd() - 0.5) * 0.09, 0.0, z + (rnd() - 0.5) * 0.09, (0.05 + rnd() * 0.11) * k, ...q, 0.055 * g, 0.088 * g, 0.027 * g, rnd() + 2.0], tuftCount * 12);
            tuftCount++;
          }
        }
      }
      const sandN = ctx.pick({ low: 6000, medium: 11000, high: 18000, ultra: 26000 });
      const sand = ctx.particles({ count: sandN, update: SAND_UPDATE, look: SAND_LOOK, blend: 'alpha', shutter: 1 / 50, soft: 0.05, hard: 0.55, minPx: 0.8 });
      const sandMesh = ctx.mesh(SAND_GRID, { attribs: [4], max: 1 });
      const ragged = ([x, y, z]) => [x * (1 + 0.55 * (noise3(z * 2.1, y * 1.5, 7.3) - 0.5)) + 0.22 * z,
        y * (1 - 0.28 * x) + 0.22 * (noise3(x * 1.3, z * 1.3, 2.9) - 0.5), z * (1 + 0.2 * x + 0.6 * (noise3(x * 2.1, y * 1.5, 4.1) - 0.5))];
      const slabMesh = ctx.mesh(mergeGeo([[blockGeo({ half: [1.25, 0.27, 0.86], r: 0.05, seg: 0.09, seed: 777, amp: 0.05, chips: 8, chip: 0.5, map: ragged, planes: breaks(5511, [1.25, 0.27, 0.86], [[0, 0.1, 0.5], [-10, 0.08, 0.42], [2, 0.06, 0.34], [-12, 0.1, 0.4], [0, 0.0, 0.14]], 0.06) }), 1]]), { attribs: [4, 4, 4], max: 8 });

      const sparks = ctx.particles({ count: ctx.pick({ low: 12000, medium: 24000, high: 38000, ultra: 56000 }), update: SPARK_UPDATE, look: SPARK_LOOK, shutter: 1 / 60, soft: 0.04, minPx: 0.95 });
      const dust = ctx.particles({ count: ctx.pick({ low: 2500, medium: 4500, high: 7000, ultra: 10000 }), update: DUST_UPDATE, look: DUST_LOOK, shutter: 1 / 40, soft: 0.1, minPx: 0.7 });
      const embers = ctx.particles({ count: 2250, update: EMBER_UPDATE, look: EMBER_LOOK, shutter: 1 / 45, soft: 0.03 });
      for (const [p, s] of [[sand, 1 / 56], [sparks, 1 / 40], [dust, 1 / 64], [embers, 1 / 60]]) p.opts.shutter = s;
      const arcs = ctx.segments(8192);

      const env = ctx.environment(world.defines + ENV);
      const stoneProg = ctx.program(world.defines + STONE_FS, { vs: STONE_VS, name: 'portal/stone' });
      const leafProg = ctx.program(world.defines + LEAF_FS, { vs: LEAF_VS, name: 'portal/leaf' });
      const depthProg = ctx.program(DEPTH_FS, { vs: STONE_VS, name: 'portal/depth' });
      const shardProg = ctx.program(SHARD_FS, { vs: SHARD_VS, name: 'portal/shard' });
      const sandProg = ctx.program(world.defines + SAND_FS, { vs: SAND_VS(), name: 'portal/sandfan' });
      const paraProg = ctx.program(DEPTH_FS, { vs: PARA_VS, name: 'portal/para' });
      const aoProg = ctx.program(AO_FS, { name: 'portal/ao' });
      const frac = buildFracture(512);
      const tearA = G.tex2D(512, 512, { format: 'rgba32f', data: frac.a, filter: 'nearest' });
      const tearB = G.tex2D(512, 512, { format: 'rgba32f', data: frac.b, filter: 'nearest' });
      const duneMap = G.target(2048, 2048, ['rgba16f']);
      G.pass(ctx.program(DUNE_BAKE, { name: 'portal/dune' }), duneMap, { uRes: 2048 });
      const rimProg = ctx.program(RIM, { name: 'portal/rim' });
      const mistProg = ctx.program(MIST, { name: 'portal/mist' });
      const mistUp = ctx.program(MIST_UP, { name: 'portal/mistUp' });
      const warpProg = ctx.program(WARP, { name: 'portal/warp' });
      const noise = ctx.noise;

      const shadowTarget = (size) => G.fbo([], G.tex2D(size, size, { format: 'depth32f' }));
      const paraMap = shadowTarget(1536);
      const topMap = shadowTarget(1024);
      const aoMap = G.target(1024, 1024, ['rgba8']);
      const topVP = new Float32Array([1 / 8, 0, 0, 0, 0, 0, -1 / 5, 0, 0, 1 / 8, 0, 0, 0, -1 / 8, 1, 1]);
      const fake = (target, vp, eye, w, h) => ({ scene: target, width: w, height: h, camera: { uniforms: () => ({ uViewProj: vp, uCamPos: eye, uViewport: [w, h] }) } });
      const bake = () => {
        for (const [target, prog, size] of [[paraMap, paraProg, 1536], [topMap, depthProg, 1024]]) {
          G.clear(target, [0, 0, 0, 0], 1.0);
          const f = fake(target, topVP, [0, 0, 0], size, size);
          for (const [m, group, , noTop] of staticMeshes) {
            if (target === topMap && (group === 1 || noTop)) continue;
            m.draw(f, prog, {}, 1, { cull: false });
          }
          gravel.forEach((m, k) => m.draw(f, prog, {}, gravelCount[k], { cull: false }));
        }
        G.pass(aoProg, aoMap, { uTop: topMap.depth });
      };
      bake();

      let refl = null, reflColor = null, mist = null, sizeW = 0, sizeH = 0;
      const resize = (w, h) => {
        if (w === sizeW && h === sizeH) return;
        if (refl) {
          G.gl.deleteFramebuffer(reflColor.fb);
          G.fbos.delete(reflColor);
          G.destroyTarget(refl);
          G.destroyTarget(mist);
        }
        sizeW = w; sizeH = h;
        const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
        refl = G.target(hw, hh, ['rgba16f'], { depth: true });
        reflColor = G.fbo([refl.colors[0]]);
        reflColor.tex = refl.colors[0];
        mist = G.target(hw, hh, ['rgba16f']);
      };

      let leaves = makeLeaves(leavesN);
      let stones = makeStones(stonesN);
      const makeSlabs = () => [[-3.35, 0.19, 1.5, 0.2, 0], [3.5, 0.24, 1.1, 0.23, 0], [-2.7, 0.15, 3.3, 0.16, 0], [2.45, 0.14, 3.7, 0.14, 0]].map(([x, size, z, , lift], i) => {
        const q = qMul(qAxis([0, 1, 0], i * 2.3), qAxis([1, 0, 0], 0.08));
        return { home: [x, size * 0.3, z], p: [x, size * 0.3, z], v: [0, 0, 0], q, q0: q.slice(), from: null, size, lift, rest: 0.3, delay: 0.3 + 0.17 * i, axis: [0.5 - 0.3 * i, 0.4, 0.3 * i - 0.4], spin: 0.28 + 0.07 * i };
      });
      let slabs = makeSlabs();
      let shards = makeShards(shardsN);
      const flings = makeFlings(ctx.pick({ low: 24, medium: 32, high: 44, ultra: 52 }));

      const moonCol = [0.82, 1.12, 1.8];

      const hung = [];
      for (let y = 4; y < 512; y += 9) for (let x = 4; x < 512; x += 9) {
        const i = (y * 512 + x) * 4, qx = ((x + 0.5) / 512) * 2 * TEAR_E - TEAR_E, qy = ((y + 0.5) / 512) * 2 * TEAR_E - TEAR_E;
        if (Math.hypot(qx, qy) > R0 * 0.99 || frac.shards[Math.round(frac.b[i]) * 4 + 3] !== 0) continue;
        hung.push([qx, qy, Math.hypot(qx - IMPACT[0], qy - IMPACT[1])]);
      }
      const dropPoints = (t) => {
        const U = new Float32Array(48);
        if (t < 2.75 || t > 3.55) return U;
        const front = 3.0 * (t - 2.72) - 0.15;
        const near = hung.filter((h) => Math.abs(h[2] - front) < 0.09);
        const spread = FX.smoothstep(0.45, 1.1, front);
        for (let i = 0; i < 12 && near.length; i++) {
          const h = near[Math.floor(((i * 0.618 + Math.floor(t * 30) * 0.377) % 1) * near.length)];
          U.set([h[0], h[1], 0, (1 - FX.smoothstep(3.35, 3.55, t)) * spread], i * 4);
        }
        return U;
      };

      const wisps = new Float32Array(16);
      strokeChannels(0).forEach((c, i) => { if (i < 4) wisps.set([c.end[0], c.end[1], c.end[2], 0.55 + 0.45 * ((i * 0.618) % 1)], i * 4); });
      const beamStones = () => {
        const S = new Float32Array(24);
        const cut = [...slabs, ...stones].filter((s) => {
          if (s.p[2] <= 0 || s.p[1] < s.size) return false;
          const t = s.p[2] / 0.672, qx = s.p[0] - 0.602 * t, qy = s.p[1] + 0.431 * t - CY;
          return Math.hypot(qx, qy) < R0;
        }).sort((a, b) => b.size - a.size).slice(0, 6);
        cut.forEach((s, i) => S.set([s.p[0], s.p[1], s.p[2], s.size * 0.95], i * 4));
        return S;
      };

      const struck = strokeChannels(0).map((c) => c.end);
      const scorchNow = (t) => {
        const S = new Float32Array(16), age = t - T_SNAP;
        if (age < 0) {
          if (t < 7.1) SURGE.slice(0, 2).forEach(([start, , w, j], i) => {
            const since = t - T_SURGE - start - 0.02;
            if (since <= 0) return;
            const th = ((j + 0.5) / 13) * Math.PI, heat = 0.95 * w * Math.exp(-since / 0.75) * (1 - FX.smoothstep(6.8, 7.1, t));
            S.set([Math.cos(th) * 2.4, CY + Math.sin(th) * 2.4, 0.47, heat], i * 4);
          });
          return S;
        }
        if (age > 0.9) return S;
        const heat = Math.exp(-age * 5.2) * (1 - FX.smoothstep(0.45, 0.7, age));
        struck.forEach((p, i) => { if (i < 4) S.set([p[0], p[1], p[2], heat * (0.75 + 0.25 * ((i * 0.618) % 1))], i * 4); });
        return S;
      };
      const uniforms = (f, plan) => {
        const t = f.time;
        const pi = portalIntensity(t);
        const flash = flashAmount(t);
        const vortex = FX.smoothstep(2.15, 2.6, t) * (1 - FX.smoothstep(2.75, 3.4, t));
        const al = arcLights(plan);
        const live = pi * (1 + 0.06 * FX.noise1(t * 5.3, 3) + 0.035 * FX.noise1(t * 13.7, 8));
        const day = FX.smoothstep(T_TEAR + 0.1, T_OPEN, t) * (1 - FX.smoothstep(T_COLL + 0.1, T_COLL + 0.55, t));
        return {
          uT: t, uSurge: surgeAt(t), uRingR: ringRadius(t), uRingI: ringEnergy(t), uSpin: spin(t), uOpen: openProgress(t), uPortalI: pi,
          uFlashI: flash, uRuneFade: runeFade(t), uColl: t < T_SNAP ? collapseK(t) : 0, uHeads: headUniform(t), uTrace: traceAt(t),
          uMoonDir: MOON, uMoonCol: moonCol,
          uWorldLight: [22 * live + 1.2 * vortex, 12.4 * live + 1.7 * vortex, 6.2 * live + 4.6 * vortex],
          uPoolL: [9 * live, 5.8 * live, 3.2 * live],
          uRingCol: v3.scale([0.3, 1.9, 4.2], 1 - 0.5 * day),
          uFlashL: v3.add(v3.scale([2.1, 3.4, 6.8], flashEnv(t)), v3.scale([0.24, 0.32, 0.95], afterGlow(t))), uSteam: t < T_SNAP ? 0 : FX.smoothstep(0.02, 0.3, t - T_SNAP) * (1 - FX.smoothstep(0.6, 1.05, t - T_SNAP)),
          uArcP: al.P, uArcI: al.I, uWisp: wisps, uScorch: scorchNow(t),
          uParaMap: paraMap.depth, uAOMap: aoMap.tex, uDune: duneMap.tex, uTearA: tearA, uTearB: tearB, uShard: frac.shards, uShardR: frac.reach, ...flakeNow(t),
          uNoise: noise.noise, uCurl: noise.curl, uNoiseFrame: f.noiseFrame, uFrame: f.noiseFrame,
        };
      };

      const flakeNow = (t) => {
        const P = new Float32Array(192), A = new Float32Array(192), Q = new Float32Array(192), live = [];
        const S = frac.shards;
        let n = 0;
        for (let k = 0; k < frac.count; k++) {
          const sx = S[k * 4], sy = S[k * 4 + 1], tau = t - S[k * 4 + 2], spin = S[k * 4 + 3];
          if (spin === 0 || tau <= 0 || tau >= 0.85) continue;
          const r = FX.rng(k * 977 + 4231), hx = r(), hy = r(), hz = r();
          const out = 0.35 + 0.5 * hx;
          const c = [sx + (sx - IMPACT[0]) * out * tau, sy + CY + ((sy - IMPACT[1]) * out + 0.2 + 0.4 * hy) * tau - 2.2 * tau * tau, (0.45 + 1.1 * hz) * tau];
          const u = tau / 0.85, sc = 1 / (1 + 0.2 * u);
          const ax = v3.norm([hz - 0.5 + 0.013, hx - 0.5, hy - 0.5]);
          P.set([c[0], c[1], c[2], k], n * 4);
          A.set([ax[0], ax[1], ax[2], (2.5 + 5 * hy) * tau * Math.sign(spin)], n * 4);
          Q.set([sx, sy, sc, u], n * 4);
          live.push([c, frac.reach[k] * sc]);
          n++;
        }
        const mid = [0, 0, 0];
        for (const [c] of live) for (let j = 0; j < 3; j++) mid[j] += c[j] / n;
        const rad = live.reduce((m, [c, rr]) => Math.max(m, v3.len(v3.sub(c, mid)) + rr), 0);
        return { uFlakeP: P, uFlakeA: A, uFlakeQ: Q, uFlakeB: [...mid, rad], uFlakeN: n };
      };

      const gateLights = (t, plan) => {
        const pi = portalIntensity(t), e = ringEnergy(t), fl = flashEnv(t), L = [];
        const glyphs = FX.smoothstep(0.6, 1.9, t) * runeFade(t);
        if (pi > 0.001) {
          const flick = 0.94 + 0.06 * FX.noise1(t * 7, 3);
          for (const x of [-0.9, 0.9]) L.push({ pos: [x, CY + 0.2, 1.1], color: v3.scale([30, 16.5, 8.2], pi * flick), radius: 1.2 });
          L.push({ pos: [0, CY + 0.3, -1.3], color: v3.scale([26, 14.3, 7.1], pi * flick), radius: 1.2 });
          L.push({ pos: [3.0, 1.15, 3.1], color: v3.scale([4.6, 2.6, 1.15], pi), radius: 1.5 });
        }
        if (e > 0.001) L.push({ pos: [0, CY + 0.4, 0.55], color: v3.scale([1.6, 8, 20], e), radius: 1.4 });
        if (glyphs > 0.001) L.push({ pos: [0, 0.7, FZ], color: v3.scale([0.12, 0.9, 2.6], glyphs), radius: 1.6 });
        if (fl > 0.003) L.push({ pos: [0, CY, 0.4], color: v3.scale([50, 82, 160], fl), radius: 0.6 });
        const su = surgeAt(t);
        if (su > 0.01) for (const th of [2.537, 0.362]) L.push({ pos: [Math.cos(th) * 2.3, CY + Math.sin(th) * 2.3, 0.9], color: v3.scale([3, 14, 34], su), radius: 0.7 });
        for (const c of plan.lights.filter((l) => l.contact).sort((x, y) => y.k - x.k).slice(0, 2)) {
          L.push({ pos: [c.p[0], c.p[1] + 0.05, c.p[2] + 0.12], color: v3.scale([0.7, 1.3, 3.2], Math.min(c.k, 2)), radius: 0.4 });
        }
        const power = (l) => l.color[0] + l.color[1] + l.color[2];
        return L.sort((x, y) => power(y) - power(x)).slice(0, 8);
      };

      const stir = (t) => {
        const suck = suckAmount(t), blast = t < T_SNAP ? 0 : FX.smoothstep(0, 0.08, t - T_SNAP) * Math.exp(-(t - T_SNAP) * 2.6) * (1 - FX.smoothstep(8.6, 8.95, t));
        if (world.veg) {
          world.veg.wind = { dir: blast > suck * 0.5 ? [0.15, 1] : [-0.1, -1], strength: 0.32 + 0.65 * suck + 1.2 * blast, gust: 1 + 0.6 * suck };
          const amt = Math.min(1, 0.45 * suck + 0.8 * blast), sign = blast > suck * 0.5 ? -1 : 1;
          world.veg.patches = amt < 0.02 ? [] : [[-9.6, 2.4, 2.6], [9.8, 1.8, 3.0], [-8.6, 6.6, 2.0], [8.4, 7.0, 2.2], [-10.4, -3.0, 2.4], [10.6, -5.0, 2.5]]
            .map(([x, z, r], i) => ({ pos: [x, z], radius: r, flatten: amt * (0.7 + 0.3 * ((i * 0.37) % 1)), dir: [-x * sign * 0.1, -z * sign * 0.1 - 0.15 * sign], seed: 3 + i }));
        }
      };

      const stoneU = () => ({ ...world.uniforms(), ...current });
      let current = {}, plan = { bolts: [], lights: [] };
      let ahead = 0;
      const movers = () => [leaves, stones, slabs, shards];
      const markTravel = () => { for (const list of movers()) for (const o of list) o.prev = o.p; };
      const noteTravel = () => {
        for (const list of movers()) for (const o of list) {
          const d = o.p && o.prev ? v3.sub(o.p, o.prev) : null;
          o.dp = d && v3.len(d) < 0.6 ? d : null;
        }
      };
      const smear = (o, k, sweep) => (o.dp ? Math.min(k, sweep / Math.max(v3.len(o.dp), 1e-6)) : k);
      const posed = (o, blur = 2.5) => (ahead && o.dp ? [o.p[0] + o.dp[0] * ahead * blur, o.p[1] + o.dp[1] * ahead * blur, o.p[2] + o.dp[2] * ahead * blur] : o.p);
      const clearOfWindow = (p, size, t, frame, small) => {
        const eye = frame.camera.eye, open = FX.smoothstep(2.62, 2.95, t) * (t < T_SNAP ? 1 : 0), R = ringRadius(t);
        if (!eye || open <= 0 || R <= 0.05 || p[2] <= 0.05 || p[2] >= eye[2] - 0.5) return 1;
        const k = eye[2] / (eye[2] - p[2]);
        const rr = Math.hypot(eye[0] + (p[0] - eye[0]) * k, eye[1] + (p[1] - eye[1]) * k - CY) / R;
        return 1 - open * (1 - FX.smoothstep(0.98, 1.14, rr)) * (1 - FX.smoothstep(small, small * 1.3, size));
      };
      const moonMesh = ctx.mesh(mergeGeo([[blockGeo({ half: [1, 1, 1], r: 0.999, seg: 0.14, seed: 1, amp: 0, chips: 0 }), 1]]), { attribs: [4, 4, 4], max: 1 });
      const drawStones = (frame, U, extra) => {
        if (extra) {
          const e = frame.camera.uniforms(1, 1).uCamPos;
          moonMesh.data.set([e[0] - 200 * 0.1242, e[1] + 200 * 0.309, e[2] - 200 * 0.9429, 3.24, 0, 0, 0, 1, 12, 0, 0, 0], 0);
          moonMesh.draw(frame, stoneProg, { ...U, ...extra }, 1, extra.state);
        }
        for (const [m, , far] of staticMeshes) if (!(far && extra)) m.draw(frame, stoneProg, { ...U, ...extra }, 1, extra && extra.state);
        gravel.forEach((m, k) => m.draw(frame, stoneProg, { ...U, ...extra }, gravelCount[k], extra && extra.state));
        const counts = [0, 0, 0, 0];
        stones.forEach((s, i) => {
          const k = i % 4;
          const at = posed(s), shown = s.size * (extra ? 1 : clearOfWindow(at, s.size, U.uT, frame, 0.2));
          floaters[k].data.set([...at, shown, ...s.q, 9, s.size < 0.05 ? 0.14 + s.delay * 0.1 : 0.24 + s.delay * 0.2, 1, 0], counts[k] * 12);
          counts[k]++;
        });
        floaters.forEach((m, k) => m.draw(frame, stoneProg, { ...U, ...extra }, counts[k], extra && extra.state));
        slabs.forEach((s, i) => slabMesh.data.set([...posed(s), s.size, ...s.q, 9, 0.3 + 0.07 * i, 1, 0], i * 12));
        slabMesh.draw(frame, stoneProg, { ...U, ...extra }, slabs.length, extra && extra.state);
      };

      const heatOf = (s, t) => Math.exp(-(t - s.born) * s.cool);
      const drawShards = (frame, U, t, extra) => {
        const counts = [0, 0, 0, 0, 0];
        for (const s of shards) {
          if (!s.on || t < T_SNAP) continue;
          const size = s.size * (1 - FX.smoothstep(8.08, 8.3, t));
          if (size <= 1e-3) continue;
          shardMeshes[s.kind].data.set([...posed(s, smear(s, 1, 0.14)), size, ...s.q, 4, heatOf(s, t), 0, 0], counts[s.kind]++ * 12);
        }
        shardMeshes.forEach((m, k) => { if (counts[k]) m.draw(frame, shardProg, { ...U, ...extra }, counts[k], { cull: false }); });
      };
      const shardTrails = (seg, t) => {
        for (const s of shards) {
          if (!s.on || t < T_SNAP) continue;
          const h = heatOf(s, t), sp = v3.len(s.v), going = 1 - FX.smoothstep(8.12, 8.3, t);
          if (h < 0.08 || sp < 0.6 || going <= 0 || s.size < 0.03) continue;
          const own = (s.delay * 173.0 + s.size * 91.0) % 1;
          const head = posed(s, smear(s, 1, 0.14)), span = Math.min(0.008 + 0.045 * own * own, t - s.born);
          const warm = FX.smoothstep(8.0, 8.25, t);
          const c = v3.scale([FX.lerp(1.2, 4.2, warm), FX.lerp(3.4, 1.7, warm), FX.lerp(7.0, 0.5, warm)], h * h * Math.min(sp / 3, 1) * going * (0.25 + 0.5 * (1 - own)));
          let prev = head;
          for (let j = 1; j <= 3; j++) {
            const tau = (span * j) / 3;
            const wob = Math.sin(tau * 190 + own * 40) * 0.008 * (j / 3);
            const pt = [head[0] - s.v[0] * tau + wob, head[1] - s.v[1] * tau - 4.9 * tau * tau + wob, head[2] - s.v[2] * tau];
            seg.push(pt, prev, 0.0006 + s.size * 0.1 * (1 - j / 3), 0.0006 + s.size * 0.1 * (1 - (j - 1) / 3), v3.scale(c, 1 - (j - 1) * 0.33), 3);
            prev = pt;
          }
        }
      };

      const drawLeaves = (frame, U, mirrored) => {
        let n = 0;
        for (const L of leaves) {
          if (L.mode === 2) continue;
          const at = posed(L, smear(L, 1.2, 0.08));
          const lone = FX.smoothstep(0.35, 0.8, at[1]);
          leafMesh.data.set([...at, L.size * (1 - lone) * (mirrored ? 1 : clearOfWindow(at, L.size, U.uT, frame, 0.12)), ...L.q, ...L.tint, L.seed], n * 12);
          n++;
        }
        leafMesh.draw(frame, leafProg, { ...U, uFly: 1 }, n, { cull: false });
        const still = { ...U, uFly: 0 };
        ivyMesh.draw(frame, leafProg, still, ivyCount, { cull: false });
        if (!mirrored) tuftMesh.draw(frame, leafProg, still, tuftCount, { cull: false });
        if (!mirrored) { litterMesh.draw(frame, leafProg, still, litterCount, { cull: false }); sprigMesh.draw(frame, leafProg, still, sprigCount, { cull: false }); }
      };

      hooks.shadow = (w) => {
        for (const [m] of staticMeshes) m.drawShadow(w.shadow, depthProg, {}, 1);
      };
      hooks.draw = (w, f) => {
        const U = stoneU();
        drawStones(f, U);
        drawLeaves(f, U);
        drawShards(f, U, f.time);
        if (f.time > 3.58 && f.time < 8.97) sandMesh.draw(f, sandProg, U, 1, { cull: false });
        w.lights = gateLights(f.time, plan);
      };

      const mirrorPass = (f, U) => {
        const cam = f.camera;
        const mirrorM = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
        const vpR = FX.mat4.mul(cam.viewProj, mirrorM);
        const eyeR = [cam.eye[0], -cam.eye[1], cam.eye[2]];
        const invR = FX.mat4.invert(vpR);
        const rw = refl.w, rh = refl.h;
        const mcam = {
          uniforms: (w, h) => ({ uViewProj: vpR, uInvViewProj: invR, uCamPos: eyeR, uViewport: [w, h] }),
          pixelScale: cam.pixelScale * (rh / f.height),
        };
        G.clear(refl, [0, 0, 0, 0], 1.0);
        const meshFrame = { scene: refl, width: rw, height: rh, camera: mcam };
        drawStones(meshFrame, U, { state: { cull: false } });
        drawLeaves(meshFrame, U, true);
        drawShards(meshFrame, U, f.time);
        const fxFrame = { transparent: () => reflColor, camera: mcam, width: rw, height: rh, time: f.time, depth: refl.depth };
        sparks.draw(fxFrame, { uBright: 0.42, uRingR: 0, uClear: 0 });
        embers.draw(fxFrame, { uBright: 0.8 });
        arcs.draw(fxFrame, { soft: 0.05, haloGain: 0.08 });
      };

      return {
        reset() {
          world.reset();
          world.lights = [];
          sparks.reset();
          dust.reset();
          embers.reset();
          leaves = makeLeaves(leavesN);
          stones = makeStones(stonesN);
          slabs = makeSlabs();
          sand.reset();
          shards = makeShards(shardsN);
        },
        step(t, dt) {
          stir(t);
          world.step(t, dt);
          const k = collapseK(t);
          const emit = t >= T_RING && t < T_SNAP ? FX.smoothstep(T_RING, T_RING + 0.05, t) * (1 + 0.4 * FX.pulse(t, T_TEAR, 0.05, 0.3) + 0.8 * k) : 0;
          const gateU = { uT: t, uRingR: ringRadius(t), uSpin: spin(t), uColl: t < T_SNAP ? k : 0, uHeads: headUniform(t), uTrace: traceAt(t) };
          const contacts = arcLights(planArcs(t)).C;
          sparks.step(t, dt, { ...gateU, uOmega: omega(t), uEmit: emit, uTearT: T_TEAR, uSnapT: T_SNAP, uContacts: contacts, uDrop: dropPoints(t) });
          dust.step(t, dt, { ...gateU, uSuck: suckAmount(t) });
          embers.step(t, dt, gateU);
          markTravel();
          stepLeaves(leaves, t, dt);
          stepStones(stones, t, dt);
          stepStones(slabs, t, dt);
          const slabU = new Float32Array(16);
          slabs.forEach((s, i) => slabU.set([...s.p, s.size], i * 4));
          sand.step(t, dt, { uT: t, uSlab: slabU, uContacts: contacts, uColl: gateU.uColl });
          stepShards(shards, t, dt);
          noteTravel();
        },
        camera(t) {
          const w = (Math.PI * 2 * t) / 9;
          const swing = 0.5 - 0.5 * Math.cos(w);
          const a = -0.25 + 0.44 * swing + 0.045 * Math.sin(2 * w);
          const R = 10.55 - 0.45 * swing + 0.1 * Math.cos(2 * w);
          const pose = {
            eye: [Math.sin(a) * R, 2.42 + 0.05 * swing + 0.04 * Math.sin(w), Math.cos(a) * R],
            target: [0, 2.28, 0],
            fov: 44,
          };
          const kick = (t0, k) => (t > t0 ? k * Math.exp(-(t - t0) * 14) : 0);
          const amp = 0.012 * FX.smoothstep(1.7, 2.3, t) * (1 - FX.smoothstep(2.5, 2.6, t)) +
            (t > T_TEAR ? 0.055 * Math.exp(-(t - T_TEAR) * 4.5) : 0) +
            0.02 * collapseK(t) * (t < T_SNAP ? 1 : 0) +
            (t > T_SNAP ? 0.12 * Math.exp(-(t - T_SNAP) * 5.0) : 0) +
            (t > T_SURGE ? 0.04 * Math.exp(-(t - T_SURGE) * 7.0) : 0) +
            kick(T_SNAP + 0.09, 0.05) + kick(T_SNAP + 0.17, 0.035);
          if (amp <= 0) return pose;
          const jolt = [0, 1, 2].map((i) => FX.noise1(t * 12, 4 + i) * amp * 0.6);
          return { ...pose, target: v3.add(pose.target, jolt) };
        },
        render(f) {
          resize(f.width, f.height);
          const t = f.time;
          ahead = (f.time - f.frameTime) / f.dt;
          plan = planArcs(t);
          const U = uniforms(f, plan);
          const stoneData = new Float32Array(160);
          let sn = 0;
          for (const st of slabs) { if (st.p[1] > st.size * 0.6) stoneData.set([...st.p, st.size * 0.85], 4 * sn++); }
          for (const st of stones) { if (st.p[1] > st.size * 0.6 && sn < 40) stoneData.set([...st.p, st.size * 0.95], 4 * sn++); }
          U.uStones = stoneData; U.uStoneN = sn; U.uBeamS = beamStones();
          current = U;
          const cam = f.camera;
          buildArcs(arcs, plan);
          shardTrails(arcs, t);
          drawFlings(arcs, flings, t);
          stir(t);

          Object.assign(terrainU, U, { uRefl: refl.colors[0], uReflDepth: refl.depth });

          world.lights = [];
          world.render(f, {
            environment: () => {
              mirrorPass(f, stoneU());
              f.environment(env, { ...world.uniforms(), ...U });
            },
          });

          sand.draw(f, { uWarm: v3.scale(U.uWorldLight, 0.025), uFlashL: U.uFlashL, uRingR: U.uRingR, uSun: U.uPortalI });
          dust.draw(f, { uDustWarm: v3.scale(U.uWorldLight, 0.011), uDustCold: v3.scale([0.05, 0.3, 0.7], U.uRingI * 0.35), uBright: 1.0, uRingR: U.uRingR, uClear: FX.smoothstep(T_TEAR + 0.2, T_OPEN, t), uSun: U.uPortalI });
          embers.draw(f, { uBright: 1.0 });
          sparks.opts.minPx = f.capture ? 0.5 : 0.95;
          sparks.draw(f, { uBright: f.capture ? 1.4 : 1.0, uRingR: U.uRingR, uClear: FX.smoothstep(T_TEAR + 0.2, T_OPEN, t) });
          arcs.draw(f, { soft: 0.05, haloGain: 0.08 });

          const vp = cam.viewProj;
          const cx = vp[0] * 0 + vp[4] * CY + vp[12], cy = vp[1] * 0 + vp[5] * CY + vp[13], cw = vp[3] * 0 + vp[7] * CY + vp[15];
          const cScreen = [(cx / cw) * 0.5 + 0.5, (cy / cw) * 0.5 + 0.5];

          G.pass(mistProg, mist, { ...U, ...cam.uniforms(mist.w, mist.h), uSceneDepth: f.depth });
          f.overlay(mistUp, { uVol: mist.tex, uLowRes: [mist.w, mist.h] });
          f.overlay(rimProg, { ...U, uCScreen: cScreen, uSpinS: spin(f.frameTime + (t - f.frameTime) * 2.3) }, 'premult');
          f.distortion(warpProg, { ...U, uCScreen: cScreen });
        },
        look(t) {
          const open = FX.smoothstep(T_TEAR, T_OPEN + 0.3, t) * (1 - FX.smoothstep(T_COLL + 0.3, T_SNAP, t));
          const flash = t >= T_SNAP ? Math.max(strokeAt(t), 0.25 * Math.exp(-(t - T_SNAP) * 11)) : 0;
          const pop = FX.pulse(t, T_TEAR, 0.04, 0.18);
          return {
            exposure: 1.43 - 0.35 * open,
            tonemap: 'film',
            bloom: 0.062 + 0.1 * flash + 0.01 * pop,
            bloomRadius: 1.0,
            streak: 0.02 + 0.04 * flash + 0.02 * pop,
            streakThreshold: 6.0,
            streakTint: [0.35, 0.6, 1.0],
            flash: [0.008 * flash, 0.014 * flash, 0.028 * flash],
            saturation: 1.0,
            contrast: 1.0,
            lift: [0.0, 0.002, 0.006],
            vignette: 0.42,
            aberration: 0.0002 + 0.0006 * flash + 0.0004 * pop,
          };
        },
      };
    },
  });
})();
