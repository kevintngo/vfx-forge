(() => {
  'use strict';
  const FX = window.FX;
  const { v3, smoothstep, sat, lerp } = FX;
  const fract = (x) => x - Math.floor(x);
  const sq = (x) => x * x;

  const T_HIT = 2.35;
  const SPEED = 8.2;
  const DIR = v3.norm([0.66, -0.68, 0.32]);
  const PATH = 27;
  const START = v3.sub([0, 0.05, 0], v3.scale(DIR, PATH));
  const SUN = v3.norm([0.78, 0.205, -0.6]);
  const SUN_COL = [3.45, 2.5, 1.45];
  const SKY_AMB = [0.15, 0.23, 0.48];
  const BLAST_V = 11.0;
  const GRAV = 2.2;
  const BOULDERS = 34;
  const FED = 24;
  const NFIRE = 56, NVENT = 12;
  const NTHERM = 24, NGUST = 16;

  const headAt = (t) => Math.min(PATH - SPEED * (T_HIT - t), PATH);
  const headShown = headAt;
  const FLARES = [1.15, 1.85];
  const flashAt = (ti) => (ti <= 0 ? 0 : smoothstep(0.004, 0.056, ti) * Math.exp(-Math.max(ti - 0.075, 0) * 9));
  const along = (a) => v3.add(START, v3.scale(DIR, a));

  const DOWNRANGE = Math.atan2(DIR[2], DIR[0]);
  const DR = [Math.cos(DOWNRANGE), Math.sin(DOWNRANGE)];
  const wrapAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  const TONGUES = [
    [0.42, 0.44, 1.34, 1.0],
    [2.0, 0.22, 0.72, 0.4],
    [2.85, 0.24, 0.62, 0.4],
    [3.6, 0.2, 0.52, 0.3],
    [-1.86, 0.28, 0.82, 0.62],
    [-0.98, 0.36, 1.16, 0.95],
    [-0.3, 0.2, 0.78, 0.5],
  ];
  const NT = TONGUES.length;
  const TONGUE_DATA = new Float32Array(TONGUES.flatMap(([az, w]) => [Math.cos(az), Math.sin(az), Math.cos(w), Math.cos(w * 0.35)]));
  const TONGUE_REACH = new Float32Array(TONGUES.flatMap(([, , far, str]) => [far, str]));
  const tongueReach = (a) => TONGUES.reduce((reach, [az, w, far]) => {
    const m = smoothstep(Math.cos(w), Math.cos(w * 0.35), Math.cos(a - az));
    return Math.max(reach, 0.42 + (far - 0.42) * m);
  }, 0.42);

  const STREETS = [
    [-5.0, -1.7, -2.5, -1.3, 0.022], [-3.95, -2.45, -3.45, -0.55, 0.02],
    [-5.0, -1.7, -6.5, -2.6, 0.011], [-6.5, -2.6, -7.9, -2.4, 0.011], [-2.5, -1.3, -1.7, -2.3, 0.011], [-1.7, -2.3, -1.9, -3.9, 0.011],
    [-3.45, -0.55, -3.0, 0.7, 0.012], [-3.0, 0.7, -3.3, 2.3, 0.012], [-3.95, -2.45, -3.5, -3.8, 0.011],
  ];

  const WA = 3.6, WB = 4.2, WZA = 4.0, WZ0 = 2.0;
  const ZS = [Math.asinh((-182 - WZ0) / WZA) / WB, Math.asinh((122 - WZ0) / WZA) / WB];

  const EJ_DRAG = 0.62;
  const NFMAX = 46;

  function makeFingers() {
    const rnd = FX.rng(40417);
    const list = [];
    for (let i = 0; i < NFMAX; i++) {
      let az;
      if (i % 7 !== 6) {
        const T = TONGUES[Math.floor(rnd() * NT)];
        az = T[0] + (rnd() - 0.5) * T[1] * 1.7;
      } else az = rnd() * 6.283;
      if (Math.abs(wrapAng(az - DOWNRANGE - Math.PI)) < 0.6 && rnd() < 0.85) az = DOWNRANGE + (rnd() - 0.5) * 2.4;
      const back = [2.75, 3.5, 4.05][[3, 10, 17].indexOf(i)];
      if (back !== undefined) az = back;
      const down = 0.5 + 0.5 * Math.cos(az - DOWNRANGE);
      const li = [0, 4, 8, 11, 15, 19, 23, 26, 28].indexOf(i);
      if (li >= 0){
        list.push({
          az: DOWNRANGE + [-0.1, 2.7, -2.25, 0.75, -1.15, 1.75, -0.6, -2.85, 1.2][li] + (rnd() - 0.5) * 0.2,
          el: [60, 46, 52, 36, 66, 55, 34, 40, 68][li] * Math.PI / 180,
          v: 6.4 + rnd() * 2.2, r0: 0.35 + rnd() * 0.4, tau: 0.3 + rnd() * 0.25, t0: rnd() * 0.02,
          curl: (rnd() - 0.5) * 0.75, w: 0.3 + rnd() * 0.13, seed: rnd() * 0.999, long: true,
        });
        continue;
      }
      list.push({
        az,
        el: (45 + rnd() * 29 - 9 * down) * Math.PI / 180,
        v: (3.7 + 4.5 * Math.pow(rnd(), 1.3)) * (0.82 + 0.34 * down),
        r0: 0.3 + rnd() * 0.85,
        tau: 0.16 + rnd() * 0.42,
        t0: rnd() * rnd() * 0.09,
        curl: (rnd() - 0.5) * 0.42,
        w: back !== undefined ? 0.24 : 0.07 + 0.23 * Math.pow(rnd(), 2.2),
        seed: rnd(),
      });
    }
    return list;
  }

  function fingerPoint(f, u, ti) {
    const a = Math.max(ti - f.t0 - f.tau * (1 - u), 0);
    const drag = f.drag || EJ_DRAG;
    const s = f.v * (0.2 + 0.8 * Math.pow(u, 0.85));
    const el = f.el + 0.3 * (1 - u);
    const az = f.az + f.curl * sq(1 - u) * 2;
    const k = (1 - Math.exp(-drag * a)) / drag;
    const run = f.r0 + s * Math.cos(el) * k;
    return [Math.cos(az) * run, 0.05 + (s * Math.sin(el) + GRAV / drag) * k - GRAV * a / drag, Math.sin(az) * run];
  }

  function landing(f) {
    for (let a = 0.2; a < 8; a += 0.05) {
      const p = fingerPoint(f, 1, f.t0 + a);
      if (p[1] <= 0.02) return { r: Math.hypot(p[0], p[2]), t: f.t0 + a };
    }
    return { r: 6, t: 8 };
  }

  const WORLD = `
#include <common>
#include <noise>
uniform vec2 uZS;
#define WA ${WA.toFixed(3)}
#define WB ${WB.toFixed(3)}
#define WZA ${WZA.toFixed(3)}
#define WZ0 ${WZ0.toFixed(3)}
vec2 warpWorld(vec2 uv){
  float x = WA * sinh(WB * (uv.x * 2.0 - 1.0));
  float s = mix(uZS.x, uZS.y, uv.y);
  return vec2(x, WZ0 + WZA * sinh(WB * s));
}
vec2 warpUV(vec2 p){
  float u = asinh(p.x / WA) / WB * 0.5 + 0.5;
  float s = asinh((p.y - WZ0) / WZA) / WB;
  return vec2(u, (s - uZS.x) / (uZS.y - uZS.x));
}
float riverX(float z){ return 3.45 + 1.15 * sin(z * 0.36 + 0.9) + 0.45 * sin(z * 1.07 + 2.0); }
float riverW(float z){
  float base = 0.212 + 0.058 * sin(z * 0.83 + 4.0) + 0.03 * sin(z * 2.9);
  return max(0.1, base * (0.56 + 0.9 * smoothstep(0.2, 0.8, vnoise2(vec2(z * 1.35, 3.0))))) + 0.17 * exp(-sq((z + 4.3) / 0.55));
}
float islandD(vec2 p){
  vec2 q = vec2(p.x - riverX(p.y) - 0.015 + 0.04 * sin(p.y * 5.0), p.y + 4.3);
  return (length(q / vec2(0.105, 0.46)) - 1.0) * 0.105;
}
float riverDist(vec2 p){ return max(abs(p.x - riverX(p.y)) - riverW(p.y), -islandD(p)); }
float riverOn(vec2 p){ return smoothstep(-62.0, -50.0, p.y) * smoothstep(10.5, 8.0, p.y); }
float segDist(vec2 p, vec2 a, vec2 b){ vec2 ab = b - a; return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0)); }
float streetDist(vec2 p){
  vec2 w = p + vec2(sin(p.y * 4.1), sin(p.x * 3.3)) * 0.035;
  float d = 9.0;
${STREETS.map(([ax, az, bx, bz, half]) => `  d = min(d, segDist(w, vec2(${ax.toFixed(3)}, ${az.toFixed(3)}), vec2(${bx.toFixed(3)}, ${bz.toFixed(3)})) - ${half.toFixed(4)});`).join('\n')}
  return d;
}
float roadDist(vec2 p){ return abs(p.y - (2.35 + 0.9 * sin(p.x * 0.42) + 0.25 * sin(p.x * 1.3))) - 0.04; }

float craterQ(vec2 p){
  float r = length(p);
  vec2 c = p / max(r, 1e-4);
  vec2 dr = vec2(${DR[0].toFixed(5)}, ${DR[1].toFixed(5)});
  vec2 e = vec2(dot(p, dr) * 0.88 - 0.1, dot(p, vec2(-dr.y, dr.x)) * 1.06);
  float irr = 1.0 + 0.36 * (vnoise2(c * 2.1 + 3.0) - 0.5) + 0.22 * (vnoise2(c * 5.3 + 9.0) - 0.5) + 0.08 * (vnoise2(c * 13.0 + 1.0) - 0.5);
  return length(e) / (irr * 1.38);
}
float craterShapeFull(vec2 p){
  float r = length(p);
  if (r > 3.6) return 0.0;
  vec2 c = p / max(r, 1e-4);
  float q = craterQ(p);
  float jit = vnoise2(p * 9.0 + 31.0) - 0.5;
  float x = max(saturate((q - 0.34) / 0.68) * 3.0 + ((vnoise2(p * 7.0 + 23.0) - 0.5) * 0.35 + jit * 0.25) * (1.0 - smoothstep(0.9, 1.04, q)), 0.0);
  float fx = floor(x);
  float stair = saturate((fx + smoothstep(0.15, 1.0, x - fx)) / 3.0);
  stair = mix(stair, saturate(x / 3.0), 0.45);
  float bowl = -0.95 * (1.0 - stair) + (vnoise2(p * 5.0) - 0.5) * 0.09 * (1.0 - smoothstep(0.5, 0.9, q)) + jit * 0.06 * (1.0 - smoothstep(0.9, 1.25, q));
  vec3 w = worley2(p * 5.3 + 14.0);
  float slab = (w.z - 0.42) * smoothstep(0.03, 0.22, w.y - w.x);
  float lip = exp(-sq((q - 1.1) / (q < 1.1 ? 0.15 : 0.55))) * (0.2 + 0.05 * slab) * (0.72 + 0.56 * vnoise2(c * 2.3 + 41.0));
  lip *= 1.0 + 0.45 * smoothstep(-0.1, 0.7, dot(c, vec2(${DR[0].toFixed(5)}, ${DR[1].toFixed(5)})));
  float hum = (vnoise(vec3(c * 6.0, r * 1.7) + 19.0) - 0.42) * 0.17 + (vnoise(vec3(c * 15.0 + 3.0, r * 3.6)) - 0.5) * 0.07;
  vec3 k = worley2(p * 10.0 + 7.0);
  hum += max(0.0, 0.42 - k.x) * 0.06 * step(0.55, k.z);
  return bowl + lip + hum * smoothstep(1.08, 1.35, q) * smoothstep(2.6, 1.55, q);
}
float craterGrow(float ti){ return max(0.2, pow(clamp((ti - 0.05) / 3.5, 0.0, 1.0), 0.4)); }
float craterShapeAt(vec2 p, float ti){ float g = craterGrow(ti); return craterShapeFull(p / g) * g; }
`;

  const TONGUE = `
#define NT ${NT}
uniform vec4 uTongue[NT];
uniform vec2 uTongueB[NT];
float tongueReach(vec2 c){
  float reach = 0.42;
  for (int i = 0; i < NT; i++) reach = max(reach, mix(0.42, uTongueB[i].x, smoothstep(uTongue[i].z, uTongue[i].w, dot(c, uTongue[i].xy))));
  return reach;
}
float surgeR(float ti){ float a = max(ti, 0.0); return 1.0 + 4.2 * (1.0 - exp(-a * 1.05)) + 0.35 * log(1.0 + a); }
vec2 tongue(vec2 c, float r){
  vec2 cw = normalize(c + vec2(-c.y, c.x) * (vnoise2(c * 2.6 + r * 0.6) - 0.5) * 0.7 * smoothstep(0.8, 3.2, r));
  float reach = 0.42, str = 0.0;
  for (int i = 0; i < NT; i++){
    float m = smoothstep(uTongue[i].z, uTongue[i].w, dot(cw, uTongue[i].xy));
    reach = max(reach, mix(0.42, uTongueB[i].x, m));
    str = max(str, m * uTongueB[i].y);
  }
  reach *= 0.84 + 0.32 * vnoise2(c * 7.0 + 3.0);
  return vec2(reach, str);
}
`;

  const FIELDS = `
float forestMask(vec2 p){
  float n = fbm2(p * 0.47 + 7.0, 4) + (vnoise2(p * 0.17 + 21.0) - 0.56) * 0.17;
  float hill = smoothstep(6.0, 10.0, abs(p.x));
  float m = smoothstep(0.524 - 0.08 * hill, 0.566 - 0.08 * hill, n);
  float rd = riverDist(p);
  m = max(m, smoothstep(0.32, 0.12, rd) * smoothstep(0.38, 0.52, fbm2(p * 1.6 + 2.0, 3)) * riverOn(p));
  m *= mix(1.0, smoothstep(0.03, 0.09, rd), riverOn(p));
  return m;
}
struct Field { float crop; float edge; float kind; float ang; float across; float axis; float tone; float along; float endD; };
Field fieldAt(vec2 p){
  vec2 w = p + (vec2(vnoise2(p * 0.8 + 3.0), vnoise2(p * 0.8 + 19.0)) - 0.5) * 0.55 + (vec2(vnoise2(p * 2.3 + 7.0), vnoise2(p * 2.3 + 31.0)) - 0.5) * 0.1;
  vec2 g = w / 2.7, ig = floor(g - 0.5);
  float d1 = 9.0, d2 = 9.0;
  ivec2 id = ivec2(0), id2 = ivec2(0);
  for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++){
    vec2 cell = ig + vec2(float(i), float(j));
    vec3 h = hashI3(ivec3(ivec2(cell), 11));
    float d = length(g - cell - 0.2 - 0.6 * h.xy);
    if (d < d1){ d2 = d1; id2 = id; d1 = d; id = ivec2(cell); }
    else if (d < d2){ d2 = d; id2 = ivec2(cell); }
  }
  float bound = (d2 - d1) * 0.5 * 2.7;
  vec3 k = hashI3(ivec3(id, 23));
  float ang = 0.42 + (k.x - 0.5) * 2.1;
  vec2 q = rot2(ang) * w;
  float H = mix(0.42, 0.95, k.y), W = mix(0.7, 1.75, k.z * k.z);
  float row = floor(q.y / H);
  float qx = q.x / W + hashI3(ivec3(int(row), id.x * 37 + id.y, 5)).x;
  float col = floor(qx);
  ivec3 cid = ivec3(int(col) + id.x * 131, int(row) + id.y * 71, 2);
  vec3 h = hashI3(cid);
  vec2 f = vec2(qx - col, q.y / H - row);
  vec2 sz = vec2(W, H);
  int part = 0;
  if (h.z < 0.3){ part = f.y < 0.5 ? 1 : 2; f.y = fract(f.y * 2.0); sz.y *= 0.5; }
  else if (h.z < 0.55){ float cut = 0.3 + 0.4 * h.y; if (f.x < cut){ part = 3; f.x /= cut; sz.x *= cut; } else { part = 4; f.x = (f.x - cut) / (1.0 - cut); sz.x *= 1.0 - cut; } }
  if (part > 0) h = hashI3(cid + ivec3(0, 0, part));
  float ex = min(f.x, 1.0 - f.x) * sz.x, ey = min(f.y, 1.0 - f.y) * sz.y;
  float edge = min(ex, ey);
  ivec3 line = ex < ey ? ivec3(int(floor((q.x + (f.x < 0.5 ? -ex : ex)) * 9.0 + 0.5)), int(row), id.x * 17 + id.y)
                       : ivec3(int(floor((q.y + (f.y < 0.5 ? -ey : ey)) * 9.0 + 0.5)), int(floor(q.x / 1.6)), id.x * 17 + id.y + 911);
  float e = hashI3(line).y;
  float kind = e < 0.3 ? 0.0 : e < 0.56 ? 1.0 : e < 0.72 ? 2.0 : 3.0;
  if (bound < edge){ edge = bound; kind = hashI3(ivec3(id.x + id2.x, id.y + id2.y, 61)).x < 0.55 ? 3.0 : 2.0; }
  float axis = sz.x > sz.y ? 1.0 : 0.0;
  float across = axis > 0.5 ? q.y : q.x;
  return Field(h.x, edge, kind, ang, across, axis, h.y, axis > 0.5 ? q.x : q.y, axis > 0.5 ? ex : ey);
}
`;

  const AIR_LOOK = { sunDir: SUN, sun: [4.1, 2.35, 1.05], air: { haze: 1.7, warm: 0.4, gain: 0.72, saturation: 1.08 } };
  function airGLSL() {
    const a = FX.solveAir(AIR_LOOK), n = a.A.length / 3, v = (c) => `vec3(${c.map((x) => x.toFixed(4)).join(', ')})`;
    const table = (name, t) => `const vec3 ${name}[${n}] = vec3[${n}](${Array.from({ length: n }, (_, i) => v([t[i * 3], t[i * 3 + 1], t[i * 3 + 2]])).join(', ')});`;
    return FX.glsl.air.replace(/uniform vec3 uWAirA\[[^;]*;/, table('uWAirA', a.A)).replace(/uniform vec3 uWAirB\[[^;]*;/, table('uWAirB', a.B))
      .replace(/uniform vec4 uWAir;/, 'const vec4 uWAir = vec4(1.0, 1.0, 0.0, 0.0);') + `const vec3 AIR_HIGH = ${v(a.high)}, AIR_DOME = ${v(a.sky)};\n`;
  }
  const WEATHER = { kind: 'cumulus', cover: 0.42, base: 1.9, tall: 1.1, size: 1.0, seed: 12, clump: 0.7, mid: 0.2, high: 0.5, wind: 0.4, haze: 0.02, bounce: 0.22, scraps: 0 };
  const CLOUD_WIN = [2.36, 1.62, 0.56];
  const SKY = `
#include <common>
#include <noise>
#include <meteor_air>
uniform vec3 uSunDir;
uniform vec3 uBoom;
uniform float uCloudT;
vec3 skyBase(vec3 rd){ return _airSky(normalize(vec3(rd.x, max(rd.y, 0.0), rd.z)), uSunDir); }
vec3 hazeColor(vec3 rd){
  return skyBase(normalize(vec3(rd.x, max(rd.y, 0.0) * 0.35 + 0.02, rd.z)));
}
float airMean(float y0, float y1, float H){
  float a = max(y0, 0.0) / H, b = max(y1, 0.0) / H;
  return abs(b - a) < 1e-3 ? exp(-a) : (exp(-a) - exp(-b)) / (b - a);
}
vec3 applyHaze(vec3 col, vec3 p, vec3 cam){
  vec3 rd = p - cam;
  float d = length(rd);
  rd /= max(d, 1e-4);
  float len = max(d - 6.0, 0.0);
  float tau = 0.0098 * airMean(cam.y, p.y, 5.0) * len;
  float far = smoothstep(-10.0, -30.0, p.z);
  if (far > 0.0) tau += far * (0.0075 + 0.05 * smoothstep(0.4, 0.75, vnoise2(p.xz * vec2(0.05, 0.13) + vec2(uCloudT * 0.01, 3.0)))) * airMean(cam.y, p.y, 0.55) * len;
  vec3 T = exp(-tau * vec3(0.8, 0.96, 1.28));
  return col * T + (hazeColor(rd) * 0.92 + uBoom * 0.004) * (1.0 - T);
}
float cloudShade(vec3 p){
  vec2 q = p.xz + uSunDir.xz * ((6.0 - p.y) / max(uSunDir.y, 0.05)) + vec2(0.15, 0.05) * uCloudT;
  float n = vnoise2(q * vec2(0.085, 0.13)) * 0.7 + vnoise2(q * vec2(0.23, 0.31) + 7.0) * 0.3;
  float s = mix(0.4, 1.0, smoothstep(0.38, 0.56, n));
  return mix(1.0, s, smoothstep(2.4, 4.8, length(p.xz - vec2(-1.2, -0.5))));
}
vec3 rimLight(vec3 n, vec3 v, vec3 sunCol){
  return sunCol * pow(1.0 - saturate(dot(n, v)), 3.0) * pow(saturate(dot(-v, uSunDir)), 3.0);
}
`;

  const OCCL_DEF = `
#define OCCL_MIN vec2(-11.0, -10.0)
#define OCCL_SIZE vec2(22.0, 24.4)
`;
  const LIGHTS = `
${OCCL_DEF}
uniform vec3 uLP[3];
uniform vec3 uLC[3];
uniform vec4 uFire;
uniform vec3 uFireC;
uniform sampler2D uOccl;
uniform float uFireAge;
uniform float uFlashFar;
vec3 boomLight(vec3 p, vec3 n){
  vec3 L = vec3(0.0, 1.3, 0.0) - p;
  float d2 = dot(L, L);
  return uBoom * saturate((dot(n, L * inversesqrt(max(d2, 1e-4))) + 0.26) / 1.26) / (1.0 + 0.03 * d2);
}
float fireShadow(vec3 p, vec3 lp, float lift){
  vec3 d = lp - p;
  float len = length(d.xz);
  vec2 g = (p.xz - OCCL_MIN) / OCCL_SIZE;
  if (len < 0.1 || any(lessThan(g, vec2(0.0))) || any(greaterThan(g, vec2(1.0)))) return 1.0;
  vec3 dir = d / len;
  float up = dir.y + lift / len;
  bool gone = uFireAge > length(p.xz) / ${(BLAST_V * 1.1).toFixed(2)};
  float s = 0.07, ds = 0.055, vis = 1.0, hi = 1.0;
  for (int i = 0; i < 17; i++){
    if (s >= len - 0.6) break;
    vec3 q = p + dir * s;
    g = (q.xz - OCCL_MIN) / OCCL_SIZE;
    if (any(lessThan(g, vec2(0.0))) || any(greaterThan(g, vec2(1.0)))) break;
    vec2 o = textureLod(uOccl, g, 0.0).rg;
    float h = gone ? o.r : o.g;
    vis *= smoothstep(-0.035, 0.03, q.y - h);
    hi *= smoothstep(-0.035, 0.03, p.y + up * s - h);
    if (vis + hi < 0.04) break;
    s += ds; ds *= 1.17;
  }
  return mix(hi, vis, 0.72);
}
vec3 oneLight(vec3 p, vec3 n, vec3 lp, vec3 c, float soft){
  vec3 L = lp - p;
  float d2 = dot(L, L);
  return c * saturate((dot(n, L * inversesqrt(max(d2, 1e-4))) + 0.3) / 1.3) / (d2 + soft);
}
vec3 pointLights(vec3 p, vec3 n){
  vec3 blast = boomLight(p, n);
  if (uFlashFar > 0.001){
    vec3 L = vec3(uFire.x, 2.0, uFire.z) - p;
    float d = length(L);
    blast += vec3(1.0, 0.72, 0.46) * uFlashFar * saturate(dot(n, L / d) * 1.15 - 0.06) * smoothstep(6.0, 15.0, d) / (1.0 + d * d / 400.0);
  }
  if (uFireC.r > 0.01){
    vec3 L = uFire.xyz - p;
    float d2 = dot(L, L), R = uFire.w;
    blast += uFireC * min(1.0, R * R / max(d2, 1e-4)) * saturate((dot(n, L * inversesqrt(max(d2, 1e-4))) + 0.3) / 1.3);
  }
  vec3 sum = blast.r > 0.012 ? blast * fireShadow(p, uFire.xyz - vec3(0.0, 0.3, 0.0), 0.25 * uFire.w + 0.05) : blast;
  vec3 L0 = uLP[0] - p;
  float d0 = dot(L0, L0);
  vec3 e = uLC[0] * saturate((dot(n, L0 * inversesqrt(max(d0, 1e-4))) + 0.3) / 1.3) * (1.0 / (d0 + 2.5) + 0.075 / (1.0 + 0.045 * d0));
  if (e.r > 0.015) sum += e * fireShadow(p, uLP[0], 0.45);
  sum += uBoom * 0.11 / (1.0 + 0.025 * dot(p.xz, p.xz));
  return sum + oneLight(p, n, uLP[2], uLC[2], 0.3);
}
`;

  const DUSTSHADOW = `
uniform sampler2D uLightVol;
uniform ivec3 uNHalf;
uniform ivec2 uTileHalf;
uniform vec3 uDomMin, uDomSize;
uniform vec4 uTrailA;
uniform vec4 uTrailB;
float trailDepth(vec3 p){
  if (uTrailA.w <= 0.0) return 0.0;
  vec3 ab = uTrailB.xyz - uTrailA.xyz;
  float len = length(ab);
  vec3 u = ab / len, w = p - uTrailA.xyz;
  float b = dot(uSunDir, u), c = dot(uSunDir, w), f = dot(u, w);
  float den = max(1.0 - b * b, 0.04);
  float s = max((b * f - c) / den, 0.0);
  float t = clamp(b * s + f, 0.0, len);
  s = max(dot(uTrailA.xyz + u * t - p, uSunDir), 0.0);
  float d = length(p + uSunDir * s - uTrailA.xyz - u * t);
  float R = uTrailB.w * (0.55 + 0.9 * vnoise2(vec2(t * 1.3, 3.0)));
  return uTrailA.w * 2.0 * sqrt(max(R * R - d * d, 0.0)) / sqrt(den) * smoothstep(0.0, 1.2, t);
}
vec2 lightAt(vec3 w){
  vec3 g = clamp((w - uDomMin) / uDomSize * vec3(uNHalf), vec3(0.5), vec3(uNHalf) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf;
  int z0 = int(zf), z1 = min(z0 + 1, uNHalf.z - 1);
  vec2 size = vec2(uNHalf.xy * uTileHalf);
  vec2 a = textureLod(uLightVol, (vec2(ivec2(z0 % uTileHalf.x, z0 / uTileHalf.x) * uNHalf.xy) + g.xy) / size, 0.0).xy;
  vec2 b = textureLod(uLightVol, (vec2(ivec2(z1 % uTileHalf.x, z1 / uTileHalf.x) * uNHalf.xy) + g.xy) / size, 0.0).xy;
  return mix(a, b, fz);
}
float dustShadow(vec3 p){
  float trail = trailDepth(p);
  vec2 h = boxHit(p, uSunDir, uDomMin, uDomMin + uDomSize);
  float t0 = max(h.x, 0.0);
  if (h.y <= t0) return mix(0.3, 1.0, exp(-trail));
  float od = lightAt(p + uSunDir * (t0 + 0.04)).x;
  od *= 1.6 * smoothstep(0.03, 0.55, od);
  float sun = mix(0.12, 1.0, exp(-od * 2.0 - trail));
  if (p.y < 0.6 && all(lessThan(abs(p.xz - uDomMin.xz - 0.5 * uDomSize.xz), 0.5 * uDomSize.xz))){
    float low = max(lightAt(p + vec3(0.0, 0.1, 0.0)).y - lightAt(p + vec3(0.0, 1.0, 0.0)).y, 0.0);
    sun *= 0.55 + 0.45 * exp(-low * 0.4);
  }
  return sun;
}
float cloudOcc(vec3 p){
  if (p.y > 0.6 || any(greaterThanEqual(abs(p.xz - uDomMin.xz - 0.5 * uDomSize.xz), 0.48 * uDomSize.xz))) return 1.0;
  return mix(0.3, 1.0, exp(-lightAt(p + vec3(0.0, 0.12, 0.0)).y * 0.3));
}
`;

  const TERRAIN_FN = `
float ridged(vec2 p){
  float a = 0.5, s = 0.0, w = 1.0;
  for (int i = 0; i < 6; i++){
    float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0);
    n *= n;
    s += a * n * w;
    w = clamp(n * 1.8, 0.0, 1.0);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7;
    a *= 0.5;
  }
  return s;
}
vec3 rnd2(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  ivec2 c = ivec2(i);
  float a = hashI3(ivec3(c, 5)).x, b = hashI3(ivec3(c + ivec2(1, 0), 5)).x, d = hashI3(ivec3(c + ivec2(0, 1), 5)).x, e = hashI3(ivec3(c + ivec2(1, 1), 5)).x;
  float k1 = b - a, k2 = d - a, k4 = a - b - d + e;
  return vec3(2.0 * (a + k1 * u.x + k2 * u.y + k4 * u.x * u.y) - 1.0, 2.0 * du * (vec2(k1, k2) + k4 * u.yx));
}
vec3 channels(vec2 p, vec2 side){
  ivec2 ip = ivec2(floor(p)); vec2 f = fract(p);
  vec3 sum = vec3(0.0); float total = 0.0;
  for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++){
    vec3 h = hashI3(ivec3(ip + ivec2(i, j), 23));
    vec2 d = f - vec2(i, j) - (h.xy - 0.5) * 0.9;
    float w = exp(-dot(d, d) * 2.0);
    float k = 6.2831853 * (0.62 + 0.76 * h.z), a = dot(d, side) * k;
    sum += vec3(cos(a), -sin(a) * k * side) * w;
    total += w;
  }
  return sum / total;
}
vec3 carve(vec2 p, vec3 hg, float L, float bite, float texel){
  vec2 bend = vec2(rnd2(p / L * 0.7 + 3.1).x, rnd2(p / L * 0.7 + 8.7).x) * 0.4;
  for (int i = 0; i < 8; i++){
    if (L < texel * 2.2) break;
    float s = length(hg.yz);
    vec2 up = hg.yz / max(s, 1e-4);
    vec3 c = channels(p / L + bend + float(i) * 7.3, vec2(-up.y, up.x));
    float k = sqrt(1.0 - saturate(c.x * 0.5 + 0.5) + 0.012), a = bite * L * smoothstep(0.04, 0.5, s);
    hg.x += (0.66 - k) * a;
    hg.yz += c.yz * (0.25 / k) * a / L;
    L *= 0.5; bend *= 1.3; bite *= 0.95;
  }
  return hg;
}
float ridgedBroad(vec2 p, int oct){
  float a = 0.5, s = 0.0, w = 1.0;
  for (int i = 0; i < oct; i++){
    float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0);
    n *= n;
    s += a * n * w;
    w = clamp(n * 1.8, 0.0, 1.0);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7;
    a *= 0.5;
  }
  return s;
}
vec3 reliefAt(vec2 p){
  float r = length(p);
  float ax = abs(p.x + 1.4 * sin(p.y * 0.11));
  float hills = smoothstep(7.2, 17.0, ax) * smoothstep(80.0, 40.0, r);
  float corr = smoothstep(1.0, 0.0, (abs(p.x + 5.0 * sin(p.y * 0.055)) - 5.0 - 0.2 * max(-p.y, 0.0)) / 9.0)
             * smoothstep(-88.0, -52.0, p.y) * smoothstep(-4.0, -16.0, p.y);
  return vec3(smoothstep(32.0, 80.0, r) * (1.0 - corr), hills, 1.0 - 0.7 * corr * smoothstep(14.0, 30.0, r));
}
float rangeMass(vec2 p){ return reliefAt(p).x * (0.6 + 16.0 * pow(ridgedBroad(p * 0.019 + 11.0, 4), 1.7)); }
float hillMass(vec2 p){ vec3 k = reliefAt(p); return k.y * k.z * (0.2 + 4.6 * ridgedBroad(p * 0.075 + 5.0, 3)); }
float terrainHeight(vec2 p){
  float r = length(p);
  float h = (fbm2(p * 0.23 + 3.0, 4) - 0.47) * 0.42 + (fbm2(p * 1.2, 3) - 0.47) * 0.07;
  h *= 0.3 + 0.7 * smoothstep(1.2, 4.0, r);
  vec3 rel = reliefAt(p);
  h *= rel.z;
  vec2 here = warpUV(p);
  float texel = max(length(warpWorld(here + vec2(1.0 / uRes, 0.0)) - p), length(warpWorld(here + vec2(0.0, 1.0 / uRes)) - p));
  if (rel.x > 0.0){
    const float e = 1.7;
    float m = rangeMass(p);
    vec2 g = vec2(rangeMass(p + vec2(e, 0.0)) - rangeMass(p - vec2(e, 0.0)), rangeMass(p + vec2(0.0, e)) - rangeMass(p - vec2(0.0, e))) / (2.0 * e);
    vec3 hg = carve(p, vec3(m, g), 13.0, 0.2, texel);
    h += mix(m, hg.x + (ridged(p * 0.5 + 2.0) - 0.45) * 0.5 * smoothstep(0.25, 0.9, length(hg.yz)), smoothstep(0.3, 2.5, m));
  }
  if (rel.y > 0.0){
    const float e = 0.42;
    float m = hillMass(p);
    vec2 g = vec2(hillMass(p + vec2(e, 0.0)) - hillMass(p - vec2(e, 0.0)), hillMass(p + vec2(0.0, e)) - hillMass(p - vec2(0.0, e))) / (2.0 * e);
    vec3 hg = carve(p, vec3(m, g), 3.8, 0.21, texel);
    h += mix(m, hg.x + (ridged(p * 1.7 + 17.0) - 0.45) * 0.14 * smoothstep(0.25, 0.9, length(hg.yz)), smoothstep(0.1, 0.9, m));
  }
  float fg = smoothstep(6.4, 9.8, p.y) * smoothstep(34.0, 20.0, p.y) * smoothstep(40.0, 22.0, abs(p.x));
  float side = smoothstep(0.7, 4.0, abs(p.x - 0.35));
  h += fg * (0.22 + 2.15 * side) * (0.62 + 0.75 * fbm2(p * 0.9 + 1.3, 4));
  float crag = ridged(p * 0.85 + 3.0);
  float ledge = crag * 4.0;
  ledge = (floor(ledge) + smoothstep(0.35, 0.8, fract(ledge))) / 4.0;
  h += fg * (0.12 + 0.88 * side) * ((ledge - 0.45) * 0.75 + (ridged(p * 3.1 + 9.0) - 0.45) * 0.16);
  float fromRiver = abs(p.x - riverX(p.y));
  for (int k = 0; k < 3; k++){
    float fk = float(k);
    float ring = r + (fbm2(p * 0.07 + 5.0 + fk * 9.0, 3) - 0.47) * 16.0 - (40.0 + 17.0 * fk);
    float band = exp(-sq(ring / (3.2 + 1.2 * fk)));
    if (band < 0.01 || p.y > -8.0) continue;
    float open = smoothstep(1.6 + 2.0 * fk, 8.0 + 4.0 * fk, fromRiver + (vnoise2(p * 0.09 + fk * 5.0) - 0.5) * 7.0);
    h += band * open * smoothstep(-8.0, -18.0, p.y) * (0.45 + 0.35 * fk) * (0.25 + 1.6 * ridged(p * (0.12 - 0.02 * fk) + 3.0 + fk * 7.0));
  }
  h = mix(h, min(h, -0.06), smoothstep(0.34, -0.02, riverDist(p)) * riverOn(p));
  return h;
}
`;

  const HEIGHT_BAKE = `
${WORLD}
uniform float uRes;
${TERRAIN_FN}
out vec4 o;
void main(){
  vec2 p = warpWorld(gl_FragCoord.xy / uRes);
  o = vec4(terrainHeight(p), 0.0, 0.0, 1.0);
}`;

  const INFO_BAKE = `
${WORLD}
${FIELDS}
uniform sampler2D uHeight;
uniform float uRes;
out vec4 o;
void main(){
  vec2 p = gl_FragCoord.xy / uRes * 32.0 - 16.0;
  float h = textureLod(uHeight, warpUV(p), 0.0).r;
  Field fd = fieldAt(p);
  float valley = smoothstep(0.5, 0.25, h) * smoothstep(20.0, 14.0, length(p));
  float water = step(riverDist(p), 0.03) * step(0.5, riverOn(p));
  o = vec4(h, forestMask(p), water, step(fd.edge, 0.04) * step(2.5, fd.kind) * valley);
}`;

  const SHADE_BAKE = `
${WORLD}
${FIELDS}
uniform sampler2D uHeight;
uniform vec3 uSunDir;
uniform float uRes;
out vec4 o;
void main(){
  vec2 p = gl_FragCoord.xy / uRes * 40.0 - 20.0;
  vec3 q = vec3(p.x, textureLod(uHeight, warpUV(p), 0.0).r + 0.015, p.y);
  float vis = 1.0, t = 0.04;
  for (int i = 0; i < 100; i++){
    vec3 s = q + uSunDir * t;
    float h = textureLod(uHeight, warpUV(s.xz), 0.0).r;
    vis = min(vis, saturate((s.y - h) / (0.018 * t + 0.008)));
    if (vis <= 0.0 || s.y > 9.0) break;
    t += 0.025 + t * 0.04;
  }
  float valley = smoothstep(0.5, 0.25, q.y) * smoothstep(20.0, 14.0, length(p))
               * smoothstep(1.25, 1.55, length((p - vec2(-3.75, -1.5)) * vec2(0.8, 1.15)));
  if (valley > 0.0){
    float shade = 0.0;
    for (int k = 0; k < 3; k++){
      vec2 s = p + normalize(uSunDir.xz) * (0.028 + 0.038 * float(k));
      Field fd = fieldAt(s);
      if (fd.kind > 2.5) shade = max(shade, smoothstep(0.026, 0.01, fd.edge) * (1.0 - 0.2 * float(k)) * smoothstep(0.3, 0.55, vnoise2(s * 23.0) + 0.2));
    }
    vis *= 1.0 - 0.62 * shade * valley;
  }
  o = vec4(vis);
}`;

  const FARSHADE_BAKE = `
${WORLD}
uniform sampler2D uHeight;
uniform vec3 uSunDir;
uniform float uRes;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = warpWorld(uv);
  vec3 q = vec3(p.x, textureLod(uHeight, uv, 0.0).r + 0.04, p.y);
  float vis = 1.0, t = 0.12;
  for (int i = 0; i < 90; i++){
    vec3 s = q + uSunDir * t;
    float h = textureLod(uHeight, warpUV(s.xz), 0.0).r;
    vis = min(vis, saturate((s.y - h) / (0.022 * t + 0.03) + 0.1));
    if (vis <= 0.0 || s.y > 20.0) break;
    t += 0.07 + t * 0.045;
  }
  o = vec4(vis);
}`;

  const BRIDGE = { x: 4.11, z: 3.04, yaw: Math.atan(0.133) };

  const NEAR = [-10.5, 5.6, 10.5, 14.2];
  const NEAR_RES = [1536, 640];
  const NEAR_DEF = `
#define NEAR_MIN vec2(${NEAR[0].toFixed(2)}, ${NEAR[1].toFixed(2)})
#define NEAR_MAX vec2(${NEAR[2].toFixed(2)}, ${NEAR[3].toFixed(2)})
`;
  const NEAR_FN = `
${NEAR_DEF}
float shoulderDetail(vec2 p){
  float fg = smoothstep(6.4, 9.8, p.y) * smoothstep(34.0, 20.0, p.y) * smoothstep(40.0, 22.0, abs(p.x));
  if (fg <= 0.0) return 0.0;
  float side = smoothstep(0.7, 4.0, abs(p.x - 0.35));
  vec2 q = p + (vec2(vnoise2(p * 2.1), vnoise2(p * 2.1 + 9.0)) - 0.5) * 0.38;
  float led = ridged(q * 2.3 + 17.0) * 5.0;
  led = (floor(led) + smoothstep(0.52, 0.84, fract(led))) / 5.0;
  float d = (led - 0.5) * 0.15 + (ridged(q * 7.3 + 3.0) - 0.45) * 0.04 + (fbm2(q * 21.0, 3) - 0.45) * 0.014;
  return fg * (0.25 + 0.75 * side) * d;
}
`;
  const NEAR_BAKE = `
${WORLD}
uniform float uRes;
${TERRAIN_FN}
${NEAR_FN}
uniform vec2 uRes2;
out vec4 o;
void main(){
  vec2 p = mix(NEAR_MIN, NEAR_MAX, gl_FragCoord.xy / uRes2);
  o = vec4(terrainHeight(p) + shoulderDetail(p), 0.0, 0.0, 1.0);
}`;
  const NEAR_SHADE_BAKE = `
${WORLD}
${NEAR_DEF}
uniform sampler2D uHeight, uNearH;
uniform vec3 uSunDir;
uniform vec2 uRes2;
out vec4 o;
float ground(vec2 p){
  vec2 u = (p - NEAR_MIN) / (NEAR_MAX - NEAR_MIN);
  if (all(greaterThan(u, vec2(0.001))) && all(lessThan(u, vec2(0.999)))) return textureLod(uNearH, u, 0.0).r;
  return textureLod(uHeight, warpUV(p), 0.0).r;
}
void main(){
  vec2 p = mix(NEAR_MIN, NEAR_MAX, gl_FragCoord.xy / uRes2);
  vec3 q = vec3(p.x, ground(p) + 0.006, p.y);
  float vis = 1.0, t = 0.012;
  for (int i = 0; i < 110; i++){
    vec3 s = q + uSunDir * t;
    vis = min(vis, saturate((s.y - ground(s.xz)) / (0.012 * t + 0.004)));
    if (vis <= 0.0 || s.y > 6.0) break;
    t += 0.008 + t * 0.045;
  }
  o = vec4(vis);
}`;
  const FAR = [-46.0, -66.0, 40.0, 22.0];
  const FARINFO_BAKE = `
${WORLD}
uniform sampler2D uHeight;
uniform vec2 uRes2;
out vec4 o;
float hAt(vec2 p){ return textureLod(uHeight, warpUV(p), 0.0).r; }
void main(){
  vec2 p = mix(vec2(${FAR[0].toFixed(1)}, ${FAR[1].toFixed(1)}), vec2(${FAR[2].toFixed(1)}, ${FAR[3].toFixed(1)}), gl_FragCoord.xy / uRes2);
  float h = hAt(p), e = 0.12;
  float steep = 1.0 - normalize(vec3(hAt(p - vec2(e, 0.0)) - hAt(p + vec2(e, 0.0)), 2.0 * e, hAt(p - vec2(0.0, e)) - hAt(p + vec2(0.0, e)))).y;
  float flank = smoothstep(6.0, 7.6, abs(p.x + 1.4 * sin(p.y * 0.11)));
  float belt = smoothstep(0.43, 0.51, fbm2(p * 0.6 + 3.0, 4) + (steep - 0.12) * 0.25);
  float forest = flank * belt * smoothstep(4.3, 2.7, h + (vnoise2(p * 1.3) - 0.5) * 1.6) * smoothstep(0.43, 0.26, steep) * smoothstep(0.03, 0.3, h);
  float r = length(p);
  float woods = smoothstep(0.5, 0.57, fbm2(p * 0.33 + 7.0, 4)) * smoothstep(12.0, 17.0, r) * smoothstep(0.75, 0.45, h);
  woods = max(woods, smoothstep(0.34, 0.1, riverDist(p)) * smoothstep(0.42, 0.56, fbm2(p * 0.9 + 2.0, 3)) * smoothstep(13.0, 19.0, r) * riverOn(p));
  float wet = step(riverDist(p), 0.06) * step(0.5, riverOn(p));
  o = vec4(h, forest * (1.0 - wet), woods * (1.0 - wet), steep);
}`;
  const PLOT_BAKE = `
${WORLD}
${FIELDS}
uniform float uRes;
out vec4 o;
void main(){
  vec2 p = gl_FragCoord.xy / uRes * 32.0 - 16.0;
  Field fd = fieldAt(p);
  float k = fd.crop;
  float crop = k < 0.2 ? 0.0 : k < 0.34 ? 1.0 : k < 0.5 ? 2.0 : k < 0.6 ? 3.0 : k < 0.74 ? 4.0 : k < 0.82 ? 5.0 : k < 0.93 ? 6.0 : 7.0;
  o = vec4(crop, fd.ang, fd.edge, fd.kind);
}`;

  const TERRAIN_VS = `
#include <camera>
${WORLD}
layout(location = 0) in vec3 aPos;
uniform sampler2D uHeight;
uniform float uHit;
out vec3 vWorld;
void main(){
  vec2 uv = aPos.xy;
  vec2 p = warpWorld(uv);
  float h = textureLod(uHeight, uv, 0.0).r;
  if (uHit > 0.0) h += craterShapeAt(p, uHit) * smoothstep(0.07, 0.3, uHit);
  vWorld = vec3(p.x, h, p.y);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;

  const TERRAIN_FS = `
#include <camera>
#include <color>
#include <sdf>
#include <noisetex>
${WORLD}
${TONGUE}
${FIELDS}
${SKY}
${LIGHTS}
${DUSTSHADOW}
#include <surface>
${NEAR_DEF}
uniform sampler2D uHeight, uShadeT, uShadeO, uShadeF, uGroundAO, uNearH, uNearShade;
uniform float uNear;
uniform float uCrumb;
uniform float uHit, uTime, uGlow;
uniform vec3 uSunCol, uSkyAmb;
uniform vec4 uRocks[${FED}];
#define NRAY ${NFMAX}
uniform vec4 uRay[NRAY];
uniform float uRayT[NRAY];
uniform float uNRay;
uniform vec4 uGlowF[8];
#define NBS 24
uniform vec4 uBlockS[NBS];
in vec3 vWorld;
out vec4 o;

vec3 gullies(vec2 p, vec2 side){
  ivec2 ip = ivec2(floor(p)); vec2 f = fract(p);
  vec3 sum = vec3(0.0); float total = 0.0;
  for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++){
    vec3 h = hashI3(ivec3(ip + ivec2(i, j), 23));
    vec2 d = f - vec2(i, j) - (h.xy - 0.5) * 0.9;
    float w = exp(-dot(d, d) * 2.0);
    float k = 6.2831853 * (0.62 + 0.76 * h.z), a = dot(d, side) * k;
    sum += vec3(cos(a), -sin(a) * k * side) * w;
    total += w;
  }
  return sum / total;
}

float riverMirror(vec3 p, vec3 rr){
  float run = length(rr.xz);
  if (run < 1e-3) return 0.0;
  vec2 dir = rr.xz / run;
  float climb = max(rr.y, 0.02) / run, hit = 0.0, s = 0.03;
  for (int i = 0; i < 6; i++){
    vec2 q = p.xz + dir * s;
    float h = p.y + s * climb;
    vec2 bq = q - vec2(${BRIDGE.x.toFixed(3)}, ${BRIDGE.z.toFixed(3)});
    vec2 ax = vec2(${Math.cos(BRIDGE.yaw).toFixed(5)}, ${Math.sin(BRIDGE.yaw).toFixed(5)});
    if (abs(dot(bq, ax)) < 0.36 && abs(dot(bq, vec2(-ax.y, ax.x))) < 0.045 && h < 0.04) hit = max(hit, 0.85);
    float bd = riverDist(q);
    if (bd > 0.0){
      float woods = forestMask(q) * (0.7 + 0.6 * vnoise2(q * 21.0));
      float canopy = -0.015 + woods * 0.11 * smoothstep(0.0, 0.05, bd);
      hit = max(hit, smoothstep(h - 0.012, h + 0.012, canopy));
    }
    s = s * 1.55 + 0.012;
  }
  return hit;
}

float splash(vec2 p, vec2 c, float r, float around, float along, float seed){
  vec2 w = vec2(vnoise2(p * 1.9 + seed), vnoise2(p * 1.9 + seed + 17.0)) - 0.5;
  w += (vec2(vnoise2(p * 4.7 + seed + 5.0), vnoise2(p * 4.7 + seed + 31.0)) - 0.5) * 0.4;
  return vnoise2(c * around + vec2(r * along, -r * along * 0.73) + w * 3.0 + seed);
}

float craterSun(vec3 p, float form){
  float vis = 1.0, t = 0.06;
  for (int i = 0; i < 11; i++){
    vec3 s = p + uSunDir * t;
    float h = textureLod(uHeight, warpUV(s.xz), 0.0).r + craterShapeAt(s.xz, uHit) * form;
    vis = min(vis, saturate((s.y - h) / (0.02 + 0.035 * t) + 0.35));
    if (vis <= 0.0) break;
    t += 0.06 + t * 0.3;
  }
  return vis;
}

void main(){
  vec3 p = vWorld;
  vec2 uv = warpUV(p.xz);
  vec2 tx = 1.0 / vec2(textureSize(uHeight, 0));
  float hl = textureLod(uHeight, uv - vec2(tx.x, 0.0), 0.0).r, hr = textureLod(uHeight, uv + vec2(tx.x, 0.0), 0.0).r;
  float hd = textureLod(uHeight, uv - vec2(0.0, tx.y), 0.0).r, hu = textureLod(uHeight, uv + vec2(0.0, tx.y), 0.0).r;
  vec2 wl = warpWorld(uv - tx), wr = warpWorld(uv + tx);
  vec2 grad = vec2((hr - hl) / (wr.x - wl.x), (hu - hd) / (wr.y - wl.y));
  vec2 nuv = (p.xz - NEAR_MIN) / (NEAR_MAX - NEAR_MIN);
  bool near = uNear > 0.5;
  float crev = 0.0;
  if (!near && all(greaterThan(p.xz, NEAR_MIN + 0.3)) && all(lessThan(p.xz, NEAR_MAX - 0.3))) discard;
  if (near){
    vec2 ts = 1.0 / vec2(textureSize(uNearH, 0)), du = 0.035 / (NEAR_MAX - NEAR_MIN);
    float edge = smoothstep(0.02, 0.3, min(min(p.x - NEAR_MIN.x, NEAR_MAX.x - p.x), min(p.z - NEAR_MIN.y, NEAR_MAX.y - p.z)));
    vec2 ng2 = vec2(textureLod(uNearH, nuv + vec2(ts.x, 0.0), 0.0).r - textureLod(uNearH, nuv - vec2(ts.x, 0.0), 0.0).r,
                    textureLod(uNearH, nuv + vec2(0.0, ts.y), 0.0).r - textureLod(uNearH, nuv - vec2(0.0, ts.y), 0.0).r)
               / (2.0 * ts * (NEAR_MAX - NEAR_MIN));
    grad = mix(grad, ng2, edge);
    float hc = textureLod(uNearH, nuv, 0.0).r;
    float hav = 0.25 * (textureLod(uNearH, nuv + vec2(du.x, 0.0), 0.0).r + textureLod(uNearH, nuv - vec2(du.x, 0.0), 0.0).r
                      + textureLod(uNearH, nuv + vec2(0.0, du.y), 0.0).r + textureLod(uNearH, nuv - vec2(0.0, du.y), 0.0).r);
    crev = clamp((hav - hc) / 0.009, -1.0, 1.0) * edge;
  }
  float r = length(p.xz);
  float ti = uHit;
  float form = smoothstep(0.07, 0.3, ti);
  float torn = smoothstep(0.1, 0.34, ti + (vnoise2(p.xz * 2.1 + 5.0) - 0.5) * 0.2);
  float q = 9.0, hole = 0.0;
  if (ti > 0.0 && r < 3.6){
    float e = 0.014;
    hole = craterShapeAt(p.xz, ti);
    grad += vec2(craterShapeAt(p.xz + vec2(e, 0.0), ti) - hole, craterShapeAt(p.xz + vec2(0.0, e), ti) - hole) / e * form;
    q = craterQ(p.xz / craterGrow(ti));
  }
  vec3 n = normalize(vec3(-grad.x, 1.0, -grad.y));
  float dist = distance(p, uCamPos);
  float lod = saturate(1.0 - (dist - 7.0) / 28.0);
  vec3 c1 = curlT(vec3(p.x * 0.83, p.z * 0.83, 0.17)), c2 = curlT(vec3(p.x * 3.3, p.z * 3.3, 0.61));
  float rubble = smoothstep(1.8, 1.15, q) * torn;
  n = normalize(n + vec3(c1.x, 0.0, c1.y) * (0.07 + 0.29 * rubble) * lod + vec3(c2.x, 0.0, c2.y) * (0.06 + 0.52 * rubble) * lod * lod);

  float h = textureLod(uHeight, uv, 0.0).r;
  float slope = 1.0 - n.y;
  vec4 nzA = noiseT(vec3(p.xz * 0.29, 0.21));
  vec4 nzB = noiseT(vec3(p.xz * 1.7, 0.73));
  vec4 nzC = noiseT(vec3(p.xz * 6.1, 0.37));

  vec3 dpx = dFdx(vWorld), dpy = dFdy(vWorld);
  float foot = max(length(dpx.xz), length(dpy.xz));
  vec3 ng = normalize(vec3(-grad.x, 1.0, -grad.y));
  float fg = smoothstep(6.3, 8.0, p.z) * smoothstep(40.0, 24.0, abs(p.x)) * smoothstep(34.0, 20.0, p.z);
  float mtn = max(smoothstep(0.3, 0.75, h), smoothstep(0.09, 0.2, 1.0 - ng.y)) * (1.0 - fg) * step(1.8, q);
  float low = (1.0 - mtn) * (1.0 - fg);
  float valley = low * smoothstep(0.75, 0.45, h) * smoothstep(92.0, 60.0, r);
  float rocky = 0.0, forest = 0.0, road = 0.0, snowCap = 0.0, hewn = 1.0;
  vec3 matN = vec3(0.0);
  float matW = 0.0;
  vec2 cut = vec2(0.0);
  vec3 alb = mix(vec3(0.12, 0.14, 0.042), vec3(0.27, 0.2, 0.075), smoothstep(0.4, 0.62, nzA.b));

  if (low > 0.001){
    Surface gs = fxGround(MAT_GRASS, p, ng, 0.55 / 1.5, dpx, dpy);
    float grain = clamp(0.45 + 0.55 * luma(gs.albedo) / 0.085, 0.5, 1.75);
    if (valley > 0.0){
      Field fd = fieldAt(p.xz);
      float k = fd.crop;
      int crop_i = k < 0.2 ? 0 : k < 0.34 ? 1 : k < 0.5 ? 2 : k < 0.6 ? 3 : k < 0.74 ? 4 : k < 0.82 ? 5 : k < 0.93 ? 6 : 7;
      vec3 crop = crop_i == 0 ? vec3(0.4, 0.27, 0.085) : crop_i == 1 ? vec3(0.37, 0.29, 0.15) : crop_i == 2 ? vec3(0.11, 0.172, 0.04)
                : crop_i == 3 ? vec3(0.042, 0.088, 0.027) : crop_i == 4 ? vec3(0.125, 0.071, 0.042) : crop_i == 5 ? vec3(0.12, 0.13, 0.048)
                : crop_i == 6 ? vec3(0.185, 0.163, 0.068) : vec3(0.42, 0.33, 0.052);
      crop *= 0.8 + 0.4 * fd.tone;
      vec2 gdx = rot2(fd.ang) * dpx.xz, gdy = rot2(fd.ang) * dpy.xz;
      float fwX = length(vec2(gdx.x, gdy.x)), fwY = length(vec2(gdx.y, gdy.y));
      float wob = (nzB.r - 0.6) * 0.022 + (vnoise2(vec2(fd.along * 1.9, fd.across * 2.7)) - 0.5) * 0.02;
      float head = smoothstep(0.1, 0.085, fd.endD) * step(0.012, fd.endD);
      float u = mix(fd.across, fd.along, head) + wob;
      float fwu = (fd.axis > 0.5) != (head > 0.5) ? fwY : fwX;
      if (crop_i == 4){
        float fur = sin(u * (TAU / 0.047) + vnoise2(vec2(u * 29.0, fd.along * 3.0)) * 2.4) * smoothstep(0.42, 0.18, fwu / 0.047);
        float lands = sin(u * (TAU / 0.19) + 2.1 * vnoise2(p.xz * 1.3));
        crop *= 1.0 + 0.27 * fur + 0.085 * lands * smoothstep(0.5, 0.2, fwu / 0.19);
      } else if (crop_i <= 3 || crop_i == 7){
        float pair = abs(abs(fract(u / 0.23 + 0.5 + fd.tone) - 0.5) * 0.23 - 0.014);
        float aa = max(fwu * 0.55, 0.0016);
        crop *= 1.0 - (crop_i == 1 ? 0.18 : 0.3) * smoothstep(0.0038 + aa, 0.0038 - aa, pair) * min(1.0, 0.0076 / aa);
        if (crop_i == 1){
          float sw = sin(u * (TAU / 0.068) + vnoise2(vec2(fd.along * 2.3, u * 5.0)) * 3.0);
          crop = mix(crop, vec3(0.52, 0.41, 0.2), smoothstep(0.5, 0.95, sw) * 0.4 * smoothstep(0.45, 0.2, fwu / 0.068));
        }
      }
      crop *= 1.0 - 0.1 * head;
      float soil = vnoise2(p.xz * 1.05 + 9.0) * 0.6 + vnoise2(p.xz * 3.1 + 31.0) * 0.4;
      crop *= 0.66 + 0.68 * soil;
      float chan = 1.0 - smoothstep(0.0, 0.04, abs(vnoise2(p.xz * vec2(1.4, 0.75) + vec2(vnoise2(p.xz * 0.9) * 2.2, 0.0)) - 0.5));
      crop = mix(crop, vec3(0.33, 0.265, 0.16), chan * smoothstep(1.5, 0.35, riverDist(p.xz)) * (crop_i == 4 ? 0.75 : 0.32));
      crop = mix(crop, crop * vec3(0.6, 0.76, 0.62), smoothstep(0.57, 0.73, vnoise2(p.xz * 1.9 + 41.0)) * 0.75);
      crop = mix(crop, vec3(0.25, 0.16, 0.08), smoothstep(0.64, 0.82, vnoise2(p.xz * 3.7 + 71.0)) * (crop_i == 4 ? 0.25 : 0.42));
      crop = mix(crop, vec3(0.095, 0.115, 0.035) * (0.7 + 0.8 * nzC.g), smoothstep(0.028, 0.012, fd.edge + (nzC.b - 0.5) * 0.02) * 0.55 * smoothstep(0.09, 0.025, foot));
      crop *= 0.82 + 0.36 * nzC.r;
      float mott = vnoise2(p.xz * 2.9 + 13.0) * 0.6 + vnoise2(p.xz * 8.5 + 41.0) * 0.4;
      crop = mix(crop, crop * vec3(1.2, 1.08, 0.88), smoothstep(0.55, 0.8, mott));
      crop *= 1.0 - 0.22 * smoothstep(0.42, 0.18, mott);
      if (crop_i == 2 || crop_i == 6) crop *= 1.0 + 0.11 * (smoothstep(-0.35, 0.35, sin(u * (TAU / 0.15))) - 0.5) * smoothstep(0.45, 0.2, fwu / 0.15) * 2.0;
      if (crop_i == 5) crop *= 1.0 + 0.3 * sin((rot2(fd.ang) * p.xz).x * (TAU / 0.082)) * smoothstep(0.4, 0.18, fwX / 0.082);
      float far = smoothstep(0.06, 0.4, foot);
      crop = mix(crop, vec3(0.22, 0.175, 0.062), far * 0.34);
      alb = mix(alb, crop, valley);
      if (fd.kind > 0.5){
        float wid = fd.kind < 1.5 ? 0.012 : fd.kind < 2.5 ? 0.017 : 0.034;
        wid *= 0.55 + 0.9 * nzC.b;
        float aa = max(foot * 0.7, 0.003);
        float ln = smoothstep(wid + aa, wid - aa, fd.edge) * min(1.0, wid * 1.6 / aa);
        ln *= smoothstep(0.3, 0.55, nzB.a * 0.6 + nzC.r * 0.55 + (fd.kind < 2.5 ? 0.2 : 0.0));
        vec3 lc = fd.kind < 1.5 ? vec3(0.05, 0.05, 0.025) : fd.kind < 2.5 ? vec3(0.4, 0.29, 0.16) : vec3(0.028, 0.044, 0.014) * (0.5 + 1.6 * nzC.g);
        alb = mix(alb, lc, ln * valley);
      }
    }
    float sd = streetDist(p.xz);
    float lane = smoothstep(0.008 + foot * 0.6, -0.004, sd) * low;
    float yard = smoothstep(1.35, 1.0, length((p.xz - vec2(-3.75, -1.5)) * vec2(0.8, 1.15)) + (nzB.r - 0.6) * 0.45) * low;
    if (yard > 0.001){
      vec2 gp = rot2(0.19) * p.xz + vec2(vnoise2(p.xz * 5.0), vnoise2(p.xz * 5.0 + 7.0)) * 0.018;
      vec2 cs = vec2(0.115, 0.082);
      gp.x += 0.5 * cs.x * step(0.5, fract(floor(gp.y / cs.y) * 0.5));
      vec2 gid = floor(gp / cs), gf = fract(gp / cs);
      vec3 gh = hashI3(ivec3(ivec2(gid), 71));
      vec3 gc = gh.x < 0.3 ? vec3(0.065, 0.105, 0.03) : gh.x < 0.52 ? vec3(0.155, 0.1, 0.058) : gh.x < 0.82 ? vec3(0.19, 0.165, 0.075) : vec3(0.34, 0.27, 0.18);
      gc *= 0.75 + 0.5 * vnoise2(p.xz * 57.0);
      if (gh.x < 0.52) gc *= 1.0 + 0.3 * sin(gp.y * (TAU / 0.013)) * smoothstep(0.0065, 0.0025, foot);
      vec2 e = min(gf, 1.0 - gf) * cs;
      float wall = smoothstep(0.004 + foot * 0.45, 0.001, min(e.x, e.y));
      gc = mix(gc, gh.y < 0.55 ? vec3(0.33, 0.27, 0.19) : vec3(0.022, 0.035, 0.013), wall * 0.85);
      alb = mix(alb, gc, yard * smoothstep(0.015, 0.045, sd) * 0.92);
    }
    float square = smoothstep(0.02, -0.02, length((p.xz - vec2(-3.66, -1.62)) * vec2(1.0, 1.3)) - 0.1 + (nzC.r - 0.6) * 0.05) * low;
    alb = mix(alb, vec3(0.3, 0.23, 0.15) * (0.8 + 0.4 * nzC.g), smoothstep(0.05, 0.008, sd) * yard * 0.7);
    alb = mix(alb, vec3(0.45, 0.37, 0.26) * (0.8 + 0.4 * nzC.g), max(lane, square));
    alb *= mix(1.0, grain, 0.75 * low);
    matN += gs.n * low * 0.5; matW += low * 0.5;
    forest = max(forestMask(p.xz) * smoothstep(19.0, 13.0, r), 0.0) * low;
    float wood = smoothstep(0.5, 0.57, fbm2(p.xz * 0.33 + 7.0, 4) + (nzB.r - 0.6) * 0.16) * smoothstep(12.0, 17.0, r) * low;
    wood = max(wood, smoothstep(0.34, 0.1, riverDist(p.xz)) * smoothstep(0.42, 0.56, fbm2(p.xz * 0.9 + 2.0, 3)) * smoothstep(13.0, 19.0, r) * riverOn(p.xz));
    float cover = max(forest, wood);
    if (cover > 0.001){
      Surface cs = fxGround(MAT_MOSS, p, ng, 1.5 / 1.1, dpx, dpy);
      vec3 leaf = mix(vec3(0.02, 0.036, 0.014), vec3(0.075, 0.07, 0.018), smoothstep(0.45, 0.7, nzB.g));
      leaf = mix(leaf, vec3(0.15, 0.062, 0.012), smoothstep(0.66, 0.82, nzC.b) * 0.75);
      leaf *= 0.35 + 1.5 * smoothstep(0.25, 0.85, cs.height);
      alb = mix(alb, leaf, max(forest * 0.85, wood * smoothstep(0.22, 0.45, cs.height + wood * 0.35)));
      matN = mix(matN, cs.n, cover); matW = mix(matW, 1.0, cover);
    }
    if (r > 15.0 && valley > 0.5){
      vec2 cell = floor(p.xz / 1.7);
      vec3 hh = hashI3(ivec3(ivec2(cell), 51));
      if (hh.z > 0.55){
        vec2 d = (p.xz - (cell + 0.2 + 0.6 * hh.xy) * 1.7) * rot2(hh.z * 9.0);
        vec3 k = hashI3(ivec3(ivec2(floor(d / 0.17)), 7));
        float roof = step(abs(d.x), 0.34) * step(abs(d.y), 0.22) * step(0.5, k.x) * step(length(fract(d / 0.17) - 0.5), 0.42);
        alb = mix(alb, k.y < 0.5 ? vec3(0.4, 0.11, 0.05) : vec3(0.62, 0.54, 0.42), roof * (1.0 - wood) * 0.85);
      }
    }
    road = smoothstep(0.015, -0.01, roadDist(p.xz)) * smoothstep(0.4, 0.2, h) * smoothstep(17.0, 12.0, r) * low;
    alb = mix(alb, vec3(0.42, 0.32, 0.2), road);
  }

  if (mtn > 0.001){
    float near_ = smoothstep(0.16, 0.03, foot);
    Surface big = fxTriplanar(MAT_ROCK, p, ng, 7.5 / 2.4, dpx, dpy);
    Surface fine = fxTriplanar(MAT_ROCK, p, ng, 1.7 / 2.4, dpx, dpy);
    float relief = mix(big.height, big.height * 0.6 + fine.height * 0.4, near_);
    float steep = 1.0 - ng.y;
    rocky = smoothstep(0.13, 0.27, steep + (relief - 0.6) * 0.42 + (nzA.r - 0.6) * 0.16);
    float fold = (vnoise2(p.xz * 0.16 + 15.0) - 0.5) * 1.7, flt = vnoise2(p.xz * 0.37 + 33.0) * 3.0;
    float bedc = h + 0.23 * p.x - 0.11 * p.z + fold + (floor(flt) + smoothstep(0.85, 1.0, fract(flt))) * 0.27 + (big.height - 0.5) * 0.35;
    float band = sin(bedc * 8.0 + sin(bedc * 3.3) * 1.6);
    vec3 stone = mix(vec3(0.215, 0.15, 0.104), vec3(0.285, 0.208, 0.14), smoothstep(-0.5, 0.5, band));
    stone = mix(stone, vec3(0.15, 0.13, 0.125), smoothstep(0.45, 0.75, nzA.a));
    stone *= clamp(luma(big.albedo) / 0.17, 0.55, 1.6) * mix(1.0, clamp(luma(fine.albedo) / 0.17, 0.55, 1.6), near_ * 0.8);
    Surface gs = fxGround(MAT_GRASS, p, ng, 2.2 / 1.5, dpx, dpy);
    vec3 turf = mix(vec3(0.085, 0.11, 0.032), vec3(0.26, 0.185, 0.062), smoothstep(0.38, 0.66, nzA.b + (nzB.r - 0.6) * 0.4));
    turf *= clamp(0.5 + 0.5 * luma(gs.albedo) / 0.085, 0.6, 1.6);
    float scree = smoothstep(0.08, 0.12, steep) * smoothstep(0.2, 0.13, steep) * smoothstep(0.52, 0.7, nzB.g);
    turf = mix(turf, vec3(0.3, 0.23, 0.16) * (0.7 + 0.8 * fine.height), scree);
    vec3 m = mix(turf, stone, rocky);
    vec3 mn = normalize(mix(gs.n, normalize(mix(big.n, fine.n, 0.45 * near_) + 0.35 * (big.n - ng)), rocky));
    float grove = smoothstep(0.43, 0.51, fbm2(p.xz * 0.6 + 3.0, 4) + (nzB.r - 0.6) * 0.2 + (steep - 0.12) * 0.25)
                * smoothstep(4.6, 2.6, h + (nzA.r - 0.6) * 2.0) * smoothstep(0.42, 0.24, steep);
    if (grove > 0.001){
      Surface cs = fxGround(MAT_MOSS, p, ng, 1.3 / 1.1, dpx, dpy);
      float crown = grove * smoothstep(0.24, 0.48, cs.height + grove * 0.3);
      vec3 leaf = mix(vec3(0.018, 0.033, 0.015), vec3(0.058, 0.062, 0.018), smoothstep(0.5, 0.75, nzC.b)) * (0.35 + 1.5 * smoothstep(0.25, 0.85, cs.height));
      m = mix(m, leaf, crown);
      mn = normalize(mix(mn, cs.n, crown));
      forest = max(forest, crown);
    }
    float cs_ = clamp(dist * 0.008, 0.16, 0.9);
    float he = textureLod(uHeight, warpUV(p.xz + vec2(cs_, 0.0)), 0.0).r, hw_ = textureLod(uHeight, warpUV(p.xz - vec2(cs_, 0.0)), 0.0).r;
    float hn = textureLod(uHeight, warpUV(p.xz + vec2(0.0, cs_)), 0.0).r, hs = textureLod(uHeight, warpUV(p.xz - vec2(0.0, cs_)), 0.0).r;
    float curv = 0.25 * (he + hw_ + hn + hs) - h;
    float gully = clamp(curv / (cs_ * 0.28), -1.0, 1.0);
    m *= 1.0 - 0.38 * saturate(gully) * smoothstep(1.0, 2.5, h) + 0.22 * saturate(-gully);
    vec2 fall = vec2(he - hw_, hn - hs) / (2.0 * cs_);
    float slope = length(fall), deepen = smoothstep(0.18, 0.6, slope) * smoothstep(0.8, 2.2, h);
    float k1 = smoothstep(2.0, 4.0, 1.0 / 0.62 / max(foot, 1e-4)) * deepen, k2 = smoothstep(2.0, 4.0, 1.0 / 1.75 / max(foot, 1e-4)) * deepen;
    float channel = 0.0, rib = 0.0, bed = 0.0, flute = 0.0;
    float k3 = smoothstep(2.0, 4.0, 1.0 / 4.6 / max(foot, 1e-4)) * deepen;
    if (k1 + k2 > 0.0){
      vec2 up = fall / max(slope, 1e-4);
      vec2 bend = vec2(vnoise2(p.xz * 0.23 + 3.1), vnoise2(p.xz * 0.23 + 8.7)) - 0.5
                + (vec2(vnoise2(p.xz * 1.4 + 5.3), vnoise2(p.xz * 1.4 + 1.9)) - 0.5) * 0.4;
      vec3 g1 = gullies(p.xz * 0.62 + bend * 0.7, vec2(-up.y, up.x));
      vec2 f2 = fall + g1.yz * 0.62 * 0.13 * k1;
      vec3 g2 = gullies(p.xz * 1.75 + bend * 1.9 + 11.0, normalize(vec2(-f2.y, f2.x) + 1e-5));
      cut += g1.yz * 0.62 * 0.04 * k1 + g2.yz * 1.75 * 0.028 * k2;
      bed = saturate(-g1.x * 1.4) * k1;
      channel = bed + 0.5 * saturate(-g2.x * 1.4) * k2;
      rib = saturate(g1.x * 1.4) * k1 + 0.5 * saturate(g2.x * 1.4) * k2;
      if (k3 > 0.0){
        vec2 f3 = f2 + g2.yz * 1.75 * 0.045 * k2;
        vec3 g3 = gullies(p.xz * 4.6 + bend * 5.0 + 23.0, normalize(vec2(-f3.y, f3.x) + 1e-5));
        cut += g3.yz * 4.6 * 0.012 * k3 * smoothstep(0.08, 0.3, steep);
        flute = g3.x * k3;
      }
    }
    m *= 1.0 - 0.18 * channel;
    float b1 = smoothstep(2.0, 4.0, 0.42 / max(foot, 1e-4)), b2 = smoothstep(2.0, 4.0, 0.14 / max(foot, 1e-4));
    if (b1 > 0.0) cut += curlT(vec3(p.xz * 0.6, 0.29)).xy * 0.34 * b1 * rocky;
    if (b2 > 0.0) cut += curlT(vec3(p.xz * 1.8, 0.83)).xy * 0.24 * b2 * rocky;
    float ragged = (vnoise2(p.xz * 13.0) - 0.5) * 0.7 * smoothstep(1.5, 3.0, 1.0 / 13.0 / max(foot, 1e-4));
    float drift = (vnoise2(p.xz * 0.17 + 21.0) - 0.5) * 2.9 + (vnoise2(p.xz * 0.43 + 3.0) - 0.5) * 1.5, comb = smoothstep(0.25, 0.75, vnoise2(p.xz * 0.29 + 47.0));
    float level = h + drift + gully * 2.2 + channel * mix(0.7, 2.1, comb) - rib * mix(0.35, 1.2, comb) + (relief - 0.6) * 1.3 + (nzA.r - 0.6) * 0.8 + (vnoise2(p.xz * 4.7) - 0.5) * 0.45 + ragged;
    float snowW = smoothstep(6.35, 7.35, level)
                * smoothstep(0.6, 0.26, steep - gully * 0.2 - channel * 0.2 + (relief - 0.6) * 0.25);
    snowW *= 1.0 - 0.75 * smoothstep(0.25, 0.85, rib) * smoothstep(0.12, 0.4, steep);
    vec2 sb = vec2(vnoise2(p.xz * 0.9), vnoise2(p.xz * 0.9 + 5.0)) - 0.5;
    float twig = (1.0 - abs(vnoise2(p.xz * 1.3 + sb * 2.2) * 2.0 - 1.0)) * 0.65
               + mix(0.5, 1.0 - abs(vnoise2(p.xz * 3.7 + sb * 4.0) * 2.0 - 1.0), smoothstep(1.5, 3.0, 1.0 / 3.7 / max(foot, 1e-4))) * 0.35;
    float scoured = smoothstep(0.72, 0.92, twig - channel * 0.15 - gully * 0.2 + (steep - 0.25) * 0.4);
    snowW *= 1.0 - 0.75 * scoured * smoothstep(0.08, 0.26, steep);
    snowW *= 1.0 - 0.7 * comb * smoothstep(0.15, 0.6, flute + (twig - 0.6) * 0.5) * smoothstep(0.07, 0.24, steep);
    float runs = smoothstep(0.35, 0.8, bed + channel * 0.2) * smoothstep(5.3, 6.6, level) * smoothstep(0.66, 0.4, steep)
               * smoothstep(0.32, 0.62, vnoise2(p.xz * 2.4 + 7.0) - scoured * 0.25 + ragged * 0.3);
    snowW = max(snowW, 0.85 * runs) * smoothstep(4.5, 5.6, h);
    float dg = smoothstep(1.2, 2.4, 1.0 / 7.0 / max(foot, 1e-4));
    float fray = (vnoise2(p.xz * 7.0 + sb * 3.0) - 0.5) * 0.9 + (vnoise2(p.xz * 3.1 + sb * 5.0 + 41.0) - 0.5) * 0.55;
    snowW = saturate(snowW + fray * dg * smoothstep(0.02, 0.25, snowW) * smoothstep(1.0, 0.6, snowW));
    snowW = max(snowW, 0.3 * smoothstep(5.6, 7.0, level) * smoothstep(0.55, 0.8, vnoise2(p.xz * 5.3 + sb * 2.0)) * smoothstep(0.5, 0.2, steep));
    snowCap = snowW * mtn;
    if (snowW > 0.001){
      Surface sn = fxGround(MAT_SNOW, p, ng, 5.0 / 3.0, dpx, dpy);
      snowW *= 0.8 + 0.2 * smoothstep(0.15, 0.75, snowW + (relief - 0.6) * 0.5);
      m = mix(m, vec3(0.74, 0.7, 0.72) * (0.85 + 0.25 * sn.height) * (0.88 + 0.24 * vnoise2(p.xz * 2.1 + 5.0)) * (1.0 - 0.24 * saturate(channel) - 0.16 * saturate(gully) + 0.12 * saturate(rib)) * (0.86 + 0.28 * smoothstep(-0.25, 0.45, dot(ng.xz, normalize(uSunDir.xz)))), snowW);
      mn = normalize(mix(mn, sn.n, snowW * 0.3));
    }
    alb = mix(alb, m, mtn);
    matN = mix(matN, mn * 1.0, mtn); matW = mix(matW, 1.0, mtn);
  }

  if (fg > 0.001){
    Surface rk = fxTriplanar(MAT_GRANITE, p, ng, 0.62 / 2.4, dpx, dpy);
    Surface gs = fxTriplanar(MAT_GRASS, p, ng, 0.24 / 1.5, dpx, dpy);
    Surface so = fxGround(MAT_SOIL, p, ng, 0.4 / 2.0, dpx, dpy);
    Surface turf = fxBlend(so, gs, smoothstep(0.34, 0.6, nzB.b + (nzC.r - 0.5) * 0.5));
    turf.albedo = mix(turf.albedo, vec3(luma(turf.albedo)), 0.42) * mix(vec3(0.98, 0.9, 0.66), vec3(1.75, 1.36, 0.82), smoothstep(0.4, 0.64, nzB.g));
    rk.albedo = mix(rk.albedo, vec3(luma(rk.albedo)), 0.6) * vec3(0.86, 0.755, 0.635);
    float fr = vnoise(p * 4.3) * 0.5 + vnoise(p * 11.0) * 0.3 + vnoise(p * 29.0) * 0.2 - 0.5;
    float bare = smoothstep(0.15, 0.25, 1.0 - ng.y + fr * 0.8 + (rk.height - 0.6) * 0.45);
    Surface fis = fxTriplanar(MAT_ROCK, p, ng, 0.34 / 2.4, dpx, dpy);
    rk.albedo *= clamp(luma(fis.albedo) / 0.17, 0.45, 1.55);
    rk.n = normalize(rk.n + (fis.n - ng) * 0.9);
    rk.albedo = mix(rk.albedo, vec3(0.27, 0.245, 0.205), smoothstep(0.66, 0.8, vnoise(p * 23.0 + 11.0)) * 0.22);
    rk.albedo = mix(rk.albedo, vec3(0.2, 0.13, 0.06), smoothstep(0.74, 0.84, vnoise(p * 41.0 + 47.0)) * smoothstep(0.5, 0.7, vnoise(p * 7.0)) * 0.3);
    gFxJoint = 0.3;
    float flat0 = rk.height;
    fxFracture(rk, p * 20.0, ng, vec4(3.6, 1.5, 0.95, 0.1), 0.25, 1.0, uSunDir, dpx * 20.0, dpy * 20.0);
    float proud = clamp((rk.height - flat0) * 3.4, -1.0, 1.0);
    rk.albedo *= 1.0 + 0.3 * proud;
    rk.ao *= 1.0 + 0.45 * min(proud, 0.0);
    hewn = mix(1.0, gFxShade, bare * fg);
    {
      vec3 cw = p + (vec3(vnoise(p * 6.0), vnoise(p * 6.0 + 4.0), vnoise(p * 6.0 + 8.0)) - 0.5) * 0.14;
      float stain = smoothstep(0.52, 0.74, vnoise(cw * vec3(24.0, 2.4, 24.0) + 5.0)) * smoothstep(0.42, 0.66, vnoise(cw * vec3(3.0, 1.2, 3.0) + 13.0));
      rk.albedo *= 1.0 - 0.38 * stain;
      turf.albedo *= 0.78 + 0.44 * smoothstep(0.25, 0.75, vnoise(p * 55.0 + 3.0));
    }
    Surface g = fxBlend(turf, rk, bare);
    float grit = fxGround(MAT_GRANITE, p, ng, 0.17 / 2.4, dpx, dpy).height;
    alb = mix(alb, g.albedo * (0.4 + 0.6 * g.ao) * (0.5 + 0.85 * grit), fg);
    matN = mix(matN, g.n, fg); matW = mix(matW, 1.0, fg);
    rocky = max(rocky, bare * fg);
    alb = mix(alb, vec3(0.2, 0.185, 0.13), smoothstep(0.6, 0.74, vnoise(p * vec3(6.3, 9.0, 6.3))) * bare * fg * 0.25);
    float tz = 10.3 + 0.62 * sin(p.x * 1.55 + 0.9) + 0.2 * sin(p.x * 4.3);
    float track = smoothstep(0.03 + foot, 0.012, abs(p.z - tz + (nzC.r - 0.6) * 0.02)) * smoothstep(0.55, 0.3, 1.0 - ng.y) * step(p.x, -1.2) * fg;
    alb = mix(alb, vec3(0.36, 0.27, 0.17) * (0.75 + 0.5 * nzC.g), track * 0.85);
  }
  alb *= 0.86 + 0.28 * nzC.g;
  n = normalize(n + (matN - ng * matW) * 0.85);
  cut *= mtn;
  n = normalize(n + vec3(-cut.x, 0.0, -cut.y) * max(n.y, 0.35));
  float xr = p.x - riverX(p.z);
  float fw = max(fwidth(xr), 1e-3);
  float hw = riverW(p.z);
  float rd = max(abs(xr) - max(hw, 0.6 * fw), -islandD(p.xz));
  float water = saturate(0.5 - rd / fw) * min(1.0, 2.0 * hw / fw + 0.35) * riverOn(p.xz);
  if (rd < 0.3 && riverOn(p.xz) > 0.0){
    float bw = 0.035 + 0.11 * smoothstep(0.42, 0.75, vnoise2(p.xz * vec2(2.6, 1.3) + 9.0));
    float bendS = -0.149 * sin(p.z * 0.36 + 0.9) - 0.515 * sin(p.z * 1.07 + 2.0);
    float sand = smoothstep(bw + 0.015 + fw * 0.5, bw - 0.02, rd + (nzC.r - 0.6) * 0.05) * riverOn(p.xz)
               * mix(0.22, 1.0, smoothstep(-0.4, 0.6, (p.x - riverX(p.z)) / riverW(p.z) * sign(bendS)) * smoothstep(0.05, 0.25, abs(bendS)));
    alb = mix(alb, vec3(0.05, 0.075, 0.025) * (0.7 + 0.8 * nzC.g), smoothstep(0.26, 0.1, rd + (nzB.r - 0.6) * 0.12) * riverOn(p.xz) * 0.8 * low);
    alb = mix(alb, mix(vec3(0.33, 0.24, 0.14), vec3(0.17, 0.12, 0.072), smoothstep(0.5, 0.7, nzB.g)) * (0.8 + 0.4 * nzC.g), sand);
    alb = mix(alb, vec3(0.085, 0.062, 0.04), smoothstep(0.03 + fw, 0.0, rd) * sand * 0.7);
    float isl = islandD(p.xz);
    if (isl < 0.02){
      alb = mix(alb, vec3(0.34, 0.28, 0.2) * (0.8 + 0.4 * nzC.g), smoothstep(0.02, -0.004, isl));
      alb = mix(alb, vec3(0.028, 0.045, 0.014) * (0.6 + 1.2 * nzC.r), smoothstep(-0.012, -0.03, isl + (nzB.r - 0.6) * 0.03));
    }
    float bendK = -0.149 * sin(p.z * 0.36 + 0.9) - 0.515 * sin(p.z * 1.07 + 2.0);
    float inner = (p.x - riverX(p.z)) / riverW(p.z) * sign(bendK);
    float bar = smoothstep(0.38, 0.62, inner + (vnoise2(p.xz * vec2(5.0, 1.8)) - 0.5) * 0.34 + (vnoise2(p.xz * 23.0) - 0.5) * 0.12) * smoothstep(0.1, 0.3, abs(bendK))
              * smoothstep(0.02, -0.01, rd) * riverOn(p.xz);
    alb = mix(alb, vec3(0.38, 0.31, 0.22) * (0.9 + 0.2 * vnoise2(p.xz * 30.0)) * (1.0 - 0.3 * smoothstep(0.75, 1.0, inner)), bar);
    water *= 1.0 - bar;
  }

  vec3 emis = vec3(0.0);
  float muddy = 0.0;
  if (ti > 0.0){
    float ang = atan(p.z, p.x);
    vec2 c = p.xz / max(r, 1e-4);
    vec2 tg = tongue(c, r);
    float dmg = max(tg.x, 0.85);
    float edge = surgeR(ti) * dmg * 1.04 + (nzB.b - 0.5) * 0.8 + (nzC.r - 0.5) * 0.35;
    float coat = smoothstep(edge, edge - 1.1, r) * smoothstep(0.1, 1.2, ti) * (0.4 + 0.6 * tg.y);
    coat *= 0.45 + 0.75 * smoothstep(0.25, 0.75, vnoise2(p.xz * 4.3 + 17.0) * 0.6 + nzC.r * 0.55);
    alb = mix(alb, vec3(0.27, 0.19, 0.12) * (0.6 + 0.8 * nzB.b), coat * 0.68);
    water *= 1.0 - coat * 0.45;
    muddy = coat * smoothstep(0.3, 1.4, ti);
    float dusted = smoothstep(9.0, 3.0, r / mix(0.8, 1.22, saturate((dmg - 0.4) * 1.3)) + (nzC.r - 0.5) * 1.8 + (nzA.b - 0.5) * 1.6)
      * saturate((ti - r / (${BLAST_V.toFixed(2)} * (0.65 + 0.7 * nzA.r)) - 0.05) * 1.6);
    muddy = max(muddy, dusted * 0.7 * smoothstep(0.3, 1.4, ti));
    alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))) * vec3(1.18, 0.9, 0.64) + vec3(0.012, 0.007, 0.003), dusted * (0.45 + 0.3 * smoothstep(5.5, 3.0, r)));
    float sc = r / mix(0.75, 1.35, saturate((dmg - 0.4) * 1.3)) + (nzA.g - 0.45) * 1.6 + (nzB.r - 0.6) * 0.9;
    float scorch = smoothstep(3.6, 1.7, sc) * saturate((ti - 0.05 - 0.25 * nzA.r) * 4.0);
    alb = mix(alb, vec3(0.03, 0.022, 0.017), scorch * 0.86);
    float apron = smoothstep(2.5, 1.45, r / mix(0.72, 1.28, saturate(tg.x - 0.3)) + (nzA.r - 0.6) * 1.4 + (nzC.b - 0.5) * 0.5);
    float blanket = apron * saturate((ti - 0.08 - 0.3 * vnoise2(p.xz * 1.7)) * 3.0);
    float pale = 0.0;
    if (r < 8.5){
      float ray = 0.0;
      for (int i = 0; i < NRAY; i++){
        if (float(i) >= uNRay) break;
        vec4 R = uRay[i];
        if (r > R.z + 0.3 || dot(c, R.xy) < 0.76) continue;
        float fi = float(i);
        float lat = abs((c.y * R.x - c.x * R.y) * r + (vnoise2(vec2(r * 2.2, fi * 3.1)) - 0.5) * 0.45);
        float w = R.w * (0.3 + 1.3 * smoothstep(1.0, R.z, r));
        if (lat > w * 1.7) continue;
        w *= 0.3 + 1.4 * vnoise2(vec2(r * 4.0, fi * 7.7));
        float here = smoothstep(w, w * 0.2, lat) * smoothstep(R.z + 0.3, R.z - 0.8, r) * smoothstep(0.9, 1.7, r) * saturate((ti - min(uRayT[i], 1.2) * saturate(r / R.z) * 0.9) * 3.0);
        if (here > ray){ ray = here; pale = step(0.52, fract(fi * 0.618)); }
      }
      float clump = smoothstep(0.38, 0.68, vnoise2(p.xz * 6.5 + 3.0) * 0.65 + vnoise2(p.xz * 17.0) * 0.35);
      ray *= 0.18 + 0.82 * clump;
      pale *= ray;
      blanket = max(blanket, ray);
    }
    alb = mix(alb, mix(vec3(0.055, 0.033, 0.022), vec3(0.22, 0.135, 0.08), saturate(nzC.g * 0.8 + nzB.r * 0.3)), blanket * 0.94);
    alb = mix(alb, vec3(0.38, 0.25, 0.14) * (0.45 + 1.1 * nzC.g), pale * 0.7);
    water *= 1.0 - blanket;

    float mantle = smoothstep(0.0, 0.7, dot(c, vec2(${DR[0].toFixed(5)}, ${DR[1].toFixed(5)}))) * smoothstep(6.6, 2.8, r + (nzA.r - 0.6) * 2.4 + (nzB.g - 0.5) * 1.2)
      * saturate((ti - 0.25 - r * 0.08) * 2.0);
    if (mantle > 0.001){
      float clods = smoothstep(0.56, 0.78, vnoise2(p.xz * 11.0 + 5.0) * 0.6 + vnoise2(p.xz * 29.0) * 0.4);
      alb = mix(alb, vec3(0.22, 0.15, 0.092) * (0.7 + 0.6 * nzC.g), mantle * 0.55);
      alb = mix(alb, mix(vec3(0.05, 0.033, 0.023), vec3(0.36, 0.28, 0.2), smoothstep(0.45, 0.6, vnoise2(p.xz * 7.0 + 31.0))), mantle * clods * 0.85);
      water *= 1.0 - mantle * 0.5;
    }

    float therm = smoothstep(4.8, 2.2, r + (nzA.r - 0.6) * 2.2 + (nzB.b - 0.5) * 1.3) * smoothstep(0.02, 0.3, ti);
    alb *= mix(vec3(1.0), vec3(0.68, 0.5, 0.36), therm * 0.75);
    if (r > 1.9 && r < 8.0){
      float lobe = vnoise2(c * 2.3 + 4.0) + 0.5 * vnoise2(c * 6.1 + 9.0);
      float reach = 2.9 + 3.1 * smoothstep(0.35, 1.15, lobe);
      float outer = smoothstep(reach + 1.0, reach - 0.6, r + (nzA.r - 0.6) * 1.4 + (nzB.b - 0.5) * 0.6)
        * smoothstep(1.9, 2.5, r) * saturate((ti - r / ${BLAST_V.toFixed(2)} - 0.12) * 1.6);
      if (outer > 0.001){
        float patchy = smoothstep(0.3, 0.7, vnoise2(p.xz * 1.6 + 3.0) * 0.6 + nzC.r * 0.45 + (splash(p.xz, c, r, 8.0, 1.3, 41.0) - 0.5) * 0.7);
        float streak = splash(p.xz, c, r, 12.0, 2.3, 31.0) * 0.45 + vnoise2(p.xz * 6.0 + nzB.r * 3.0) * 0.55;
        float m = outer * (0.38 + 0.62 * patchy);
        alb = mix(alb, mix(vec3(0.05, 0.034, 0.025), vec3(0.19, 0.135, 0.093), smoothstep(0.38, 0.72, streak + (nzC.g - 0.5) * 0.35)), m * 0.8);
        forest *= 1.0 - 0.75 * m;
        water *= 1.0 - 0.4 * m;
      }
    }

    if (road > 0.0){
      float buried = smoothstep(3.6, 2.2, r + (nzB.r - 0.6) * 1.8 + (nzC.r - 0.6) * 0.9) * saturate((ti - 0.1) * 4.0);
      alb = mix(alb, mix(vec3(0.06, 0.038, 0.025), vec3(0.2, 0.13, 0.08), nzC.g), road * buried);
    }
    float lipC = smoothstep(1.85, 1.25, q + (nzC.r - 0.6) * 0.5 + (nzB.g - 0.5) * 0.3) * form;
    alb = mix(alb, mix(vec3(0.07, 0.043, 0.028), vec3(0.27, 0.17, 0.1), saturate(nzC.g * 0.9 + nzB.r * 0.4 - 0.12)), lipC * 0.95);
    water *= 1.0 - lipC;
    float churn = smoothstep(0.004, 0.03, abs(hole)) * form;
    float bq = q + (nzA.r - 0.5) * 0.9 + (nzC.b - 0.5) * 0.45 + (vnoise2(p.xz * 9.0 + 2.0) - 0.5) * 0.3;
    churn = max(churn, smoothstep(2.35, 1.45, bq) * saturate((ti - 0.15 - 0.3 * nzA.g) * 2.5));
    if (churn > 0.001){
      vec4 g1 = noiseT(vec3(p.xz * 3.1, 0.37)), g2 = noiseT(vec3(p.xz * 8.0, 0.61));
      float clumps = smoothstep(0.45, 0.75, g1.a * 0.55 + g2.a * 0.55);
      vec3 soil = mix(vec3(0.058, 0.037, 0.025), vec3(0.19, 0.12, 0.072), saturate(g1.r * 1.4 - 0.3));
      soil = mix(soil, vec3(0.34, 0.265, 0.19), clumps * smoothstep(0.52, 0.72, nzB.g));
      alb = mix(alb, soil * (0.65 + 0.7 * g2.r), churn * 0.97);
      vec4 gx = noiseT(vec3((p.xz + vec2(0.025, 0.0)) * 8.0, 0.61)), gz = noiseT(vec3((p.xz + vec2(0.0, 0.025)) * 8.0, 0.61));
      vec3 lumps = vec3(g2.a - gx.a, 0.0, g2.a - gz.a) * 2.4;
      n = normalize(mix(n, normalize(vec3(-grad.x, 1.0, -grad.y)) + vec3(c1.x, 0.0, c1.y) * 0.2 + lumps, churn));
      water *= 1.0 - churn;
      forest *= 1.0 - churn;
    }
    float laid = max(blanket, mantle * 0.85) * smoothstep(1.15, 1.9, r);
    if (laid > 0.001){
      float spray = vnoise2(c * 11.0 + vec2(r * 0.7, 5.0)) * 0.6 + vnoise2(c * 29.0 - vec2(r * 1.3, 2.0)) * 0.4;
      alb *= mix(1.0, 0.66 + 0.82 * smoothstep(0.28, 0.72, spray), laid);
      vec2 hp = p.xz * 3.6 + 11.0;
      float h0 = vnoise2(hp) + 0.45 * vnoise2(hp * 2.7);
      vec2 dh = vec2(vnoise2(hp + vec2(0.14, 0.0)) + 0.45 * vnoise2((hp + vec2(0.14, 0.0)) * 2.7),
                     vnoise2(hp + vec2(0.0, 0.14)) + 0.45 * vnoise2((hp + vec2(0.0, 0.14)) * 2.7)) - h0;
      n = normalize(n - vec3(dh.x, 0.0, dh.y) * 1.7 * laid);
    }
    if (r > 1.4 && r < 6.0 && form > 0.0){
      float lobes = vnoise2(c * 3.1 + 21.0) * 0.65 + vnoise2(c * 8.0 + 5.0) * 0.35;
      float reach = 2.8 + 2.6 * smoothstep(0.3, 0.75, lobes);
      float burnt = smoothstep(reach + 0.7, reach - 0.9, r + (nzA.r - 0.6) * 1.2) * smoothstep(1.45, 1.95, r + (nzC.r - 0.6) * 0.5)
        * saturate((ti - r / ${BLAST_V.toFixed(2)} - 0.1) * 1.8);
      if (burnt > 0.001){
        float ray = splash(p.xz, c, r, 12.0, 0.55, 77.0) * 0.7 + splash(p.xz, c, r, 27.0, 1.4, 13.0) * 0.3;
        float char_ = burnt * (0.45 + 0.45 * smoothstep(0.62, 0.38, ray));
        alb = mix(alb, vec3(0.026, 0.018, 0.014) * (0.7 + 0.6 * nzC.g), char_);
        alb = mix(alb, vec3(0.2, 0.135, 0.085) * (0.7 + 0.6 * nzC.g), burnt * smoothstep(0.62, 0.74, ray) * 0.7);
        float zone = smoothstep(0.4, 0.72, vnoise2(p.xz * 0.85 + 41.0));
        float fire = burnt * form * zone;
        if (fire > 0.001){
          vec2 wp = p.xz + (vec2(vnoise2(p.xz * 3.0 + 3.0), vnoise2(p.xz * 3.0 + 11.0)) - 0.5) * 0.14;
          vec2 st = wp * vec2(1.0, 0.55);
          float area = vnoise2(st * 3.6 + 23.0) * 0.55 + vnoise2(st * 8.6 + 2.0) * 0.3 + vnoise2(st * 19.0 + 4.0) * 0.15;
          float bed = smoothstep(0.5, 0.76, area) * (0.25 + 0.75 * smoothstep(0.3, 0.62, vnoise2(st * 5.5 + 51.0)));
          float px = max(length(dFdx(p.xz)), length(dFdy(p.xz)) * 0.5);
          float c1 = vnoise2(st * 27.0 + 61.0), c2 = vnoise2(st * 58.0 + 3.0), c3 = vnoise2(st * 117.0 + 9.0);
          float k2 = 1.0 - smoothstep(0.25, 0.7, px * 58.0), k3 = 1.0 - smoothstep(0.25, 0.7, px * 117.0);
          float grain = c1 * 0.34 + mix(0.5, c2, k2) * 0.4 + mix(0.5, c3, k3) * 0.26;
          float coals = smoothstep(mix(0.72, 0.52, bed), mix(0.86, 0.72, bed), grain);
          float fl = vnoise2(vec2(uTime * 1.7 + wp.x * 6.0, wp.y * 7.0));
          emis += blackbodyColor(1120.0 + 420.0 * coals * (0.4 + 0.6 * c2)) * coals * (0.12 + 0.88 * bed) * (0.55 + 0.6 * fl) * 1.15 * fire;
          emis += vec3(0.085, 0.0235, 0.005) * bed * (0.35 + 0.9 * c1) * (0.6 + 0.5 * fl) * fire;
        }
      }
    }
    if (q < 1.3){
      float bed = (p.y + 0.05 * p.x - 0.03 * p.z) * 24.0 + vnoise2(p.xz * 2.3 + 1.0) * 1.4 + vnoise2(p.xz * 7.0 + 5.0) * 0.7;
      vec3 strata = mix(vec3(0.16, 0.088, 0.05), vec3(0.3, 0.21, 0.135), smoothstep(-0.6, 0.7, sin(bed)));
      strata = mix(strata, vec3(0.065, 0.043, 0.032), smoothstep(0.35, 0.8, sin(bed * 0.47 + 2.0)) * 0.7);
      strata = mix(strata, vec3(0.25, 0.18, 0.12), smoothstep(0.2, 0.9, sin(bed * 2.7 + 1.0)) * 0.35);
      strata = mix(vec3(0.16, 0.108, 0.073), strata, 0.40);
      float wall = smoothstep(1.25, 1.02, q) * smoothstep(0.35, 0.55, q);
      vec2 sl = vec2(ang * 9.0 + (vnoise2(p.xz * 6.0 + 4.0) - 0.5) * 2.6 + 1.70, r * 3.6 + (vnoise2(p.xz * 3.5) - 0.5) * 2.0);
      float slide = smoothstep(0.55, 0.75, vnoise2(sl) + (nzC.g - 0.5) * 0.4 + (nzB.a - 0.5) * 0.3) * 0.65;
      alb = mix(alb, mix(strata * (0.65 + 0.7 * nzC.g), vec3(0.1, 0.064, 0.042), slide), wall * torn);
      alb = mix(alb, vec3(0.045, 0.028, 0.022), smoothstep(0.72, 0.45, q) * torn);
    }
    if (q < 0.86){
      vec2 mp = p.xz + p.y * vec2(0.83, -0.71);
      vec2 wp = vec2(vnoise2(mp * 2.3 + 4.0), vnoise2(mp * 2.3 + 11.0)) - 0.5;
      vec2 x = mp * 4.0 + wp * 1.7 + c * ti * 0.05;
      vec3 a = worley2(x), b = worley2(x * 2.7 + 5.0);
      float pool = smoothstep(0.68, 0.3, q + (nzB.r - 0.6) * 0.3);
      float seam = 1.0 - smoothstep(0.0, 0.05 + 0.14 * pool, a.y - a.x);
      float crack = (1.0 - smoothstep(0.0, 0.07, b.y - b.x)) * 0.4;
      float molten = smoothstep(0.6, 0.9, a.z) * (1.0 - smoothstep(0.6, 2.8, ti) * 0.92);
      float patchy = smoothstep(0.3, 0.68, vnoise2(mp * 2.7 + 9.0) * 0.7 + nzC.r * 0.45);
      float lake = smoothstep(0.43, 0.66, vnoise2(mp * 1.9 + 21.0)) * smoothstep(0.72, 0.32, q);
      vec3 rf = worley2(mp * 10.0 + wp * 2.6 - c * ti * 0.12);
      float cut = 1.0 - smoothstep(0.02, 0.22, rf.y - rf.x);
      float tear = smoothstep(0.48, 0.72, vnoise2(mp * 7.0 + wp * 1.7 + 31.0) * 0.6 + vnoise2(mp * 19.0 - c * ti * 0.3) * 0.4);
      float open = max(tear * (0.75 + 0.25 * cut), cut * 0.7);
      float heat = saturate(max(seam, crack * pool) * (0.4 + 0.6 * pool) * (0.25 + 0.85 * patchy) + (molten * pool * 0.7 + lake * (0.55 + 0.45 * nzC.g)) * open);
      heat *= smoothstep(0.86, 0.64, q) * mix(1.0, 0.76, smoothstep(0.5, 6.0, ti));
      float flick = 0.85 + 0.3 * vnoise2(mp * 11.0 - c * ti * 1.3);
      emis += blackbodyColor(950.0 + 1250.0 * heat * heat) * (heat * heat * heat * 11.0 + heat * heat * 2.6) * form * flick;
      alb *= 1.0 - pool * 0.55;
    }
    if (r > 1.2 && r < 3.1){
      float core = 0.0;
      for (int i = 0; i < 6; i++){
        vec3 hh = hashI3(ivec3(i, 31, 7));
        float th0 = TAU * (float(i) + 0.8 * hh.x) / 6.0 + 0.3;
        float len = min(2.15 + 0.75 * hh.y, 1.2 + 1.9 * saturate((ti - 0.05 - 0.25 * hh.z) * 2.2));
        if (r > len) continue;
        float da = atan(sin(ang - th0), cos(ang - th0));
        if (abs(da) > 0.9) continue;
        float wob = (vnoise2(vec2(r * 3.1, float(i) * 3.7)) - 0.5) * 0.55 + (vnoise2(vec2(r * 9.5, float(i) * 5.3)) - 0.5) * 0.2;
        float lat = abs(da * r - wob);
        float w = 0.045 * (1.0 - r / len) + 0.008;
        float thin = min(1.0, w / (dist * 0.0012));
        w = max(w, dist * 0.0012);
        core = max(core, smoothstep(w, w * 0.2, lat) * (1.0 - 0.6 * r / len) * thin);
      }
      core *= smoothstep(0.32, 0.62, vnoise2(p.xz * 3.4 + 11.0)) * smoothstep(1.02, 1.2, q);
      float fh = mix(0.2, 1.0, exp(-ti * 0.45));
      emis += blackbodyColor(1150.0 + 450.0 * fh) * core * (0.7 + 3.0 * fh) * fh * form;
      alb *= 1.0 - 0.85 * core;
    }
  }

  vec2 suv = (p.xz + 20.0) / 40.0;
  float terrainVis = textureLod(uShadeF, uv, 0.0).r, objVis = 1.0;
  if (all(greaterThan(suv, vec2(0.001))) && all(lessThan(suv, vec2(0.999)))){
    terrainVis = near ? textureLod(uNearShade, nuv, 0.0).r : textureLod(uShadeT, suv, 0.0).r;
    float obj = dot(textureLod(uShadeO, suv, 0.0), vec4(0.25));
    float gone = 0.0;
    if (ti > 0.0 && r < 6.0){
      float arrive = r / (${BLAST_V.toFixed(2)} * tongueReach(p.xz / max(r, 1e-4)));
      gone = smoothstep(0.0, 0.3, ti - arrive * 1.05) * smoothstep(6.0, 3.5, r);
    }
    objVis = 1.0 - obj * 0.86 * (1.0 - gone);
  }
  float rockVis = 1.0;
  if (ti > 0.0){
    for (int i = 0; i < ${FED}; i++){
      vec4 rk = uRocks[i];
      vec3 d = rk.xyz - p;
      float a = dot(d, uSunDir);
      if (a < 0.0 || rk.w <= 0.0) continue;
      float lat = length(d - uSunDir * a);
      rockVis *= 1.0 - smoothstep(rk.w * 1.35, rk.w * 0.55, lat) * exp(-a * 0.3) * 0.9;
    }
  }
  float blockVis = 1.0;
  if (ti > 0.7 && r < 4.2){
    vec2 sdir = -normalize(uSunDir.xz);
    for (int i = 0; i < NBS; i++){
      vec4 B = uBlockS[i];
      vec2 d = p.xz - B.xy;
      float len = B.z * 4.4;
      float t = clamp(dot(d, sdir), 0.0, len);
      float miss = length(d - sdir * t);
      if (miss < B.z * 1.2) blockVis *= 1.0 - smoothstep(B.z * 1.1, B.z * 0.5, miss) * (1.0 - 0.55 * t / max(len, 1e-4)) * 0.8 * smoothstep(0.7, 1.6, ti);
    }
  }
  float bowlVis = q < 1.55 ? mix(1.0, craterSun(p, form), form) : 1.0;
  float fore = smoothstep(6.8, 9.6, p.z) * smoothstep(20.0, 13.0, abs(p.x)) * smoothstep(34.0, 18.0, p.z);
  float dsh = dustShadow(p + vec3(0.0, 0.03, 0.0));
  float farShade = (1.0 - dsh) * smoothstep(2.6, 4.6, r);
  float vis = terrainVis * objVis * rockVis * blockVis * bowlVis * dsh * (1.0 - 0.3 * fore) * cloudShade(p) * hewn;
  float ndl = dot(n, uSunDir);
  vec3 sun = uSunCol * saturate((ndl + 0.08) / 1.08) * vis;
  vec3 amb = uSkyAmb * (0.5 + 0.5 * n.y) * mix(vec3(1.0), vec3(0.74, 0.86, 1.08), farShade) + vec3(0.062, 0.038, 0.023) * (1.0 - 0.6 * n.y) * (1.0 - 0.6 * farShade)
           + vec3(0.016, 0.018, 0.024) * (1.0 - dsh) * (0.5 + 0.5 * n.y);
  amb *= mix(vec3(1.0), vec3(0.72, 0.9, 1.22), snowCap);
  float contact = 0.0;
  if (all(lessThan(abs(p.xz), vec2(15.95)))) contact = textureLod(uGroundAO, (p.xz + 16.0) / 32.0, 0.0).r * (ti > 0.0 ? smoothstep(3.0, 6.0, r) : 1.0);
  amb *= (1.0 - 0.6 * contact) * (1.0 - 0.45 * max(crev, 0.0)) * (1.0 + 0.15 * max(-crev, 0.0));
  sun *= 1.0 - 0.3 * contact;
  alb *= 1.0 - 0.25 * max(crev, 0.0) + 0.12 * max(-crev, 0.0);
  float deep = saturate(-hole * form / 0.92);
  float occ = ti > 0.0 ? cloudOcc(p) : 1.0;
  vec3 col = alb * (sun * 1.15 + amb * occ * (1.0 - 0.3 * forest) * (1.0 - 0.5 * deep) * (1.0 + 0.8 * fg));
  col += alb * vec3(0.1, 0.13, 0.22) * fg * saturate(0.3 + 0.7 * dot(n, normalize(vec3(-0.6, 0.6, 0.55))));
  col += alb * pointLights(p, n) * mix(occ, 1.0, 0.35);
  if (ti > 0.0 && r > 2.0 && r < 6.5){
    for (int i = 0; i < 8; i++){
      vec4 F = uGlowF[i];
      if (ti < F.w) continue;
      vec3 d = F.xyz - p;
      col += alb * vec3(1.0, 0.4, 0.09) * smoothstep(F.w, F.w + 0.8, ti) * (0.8 + 0.4 * vnoise2(vec2(ti * 7.0, float(i) * 3.1))) * 1.1 / (1.0 + dot(d, d) * 90.0);
    }
  }
  if (q < 1.6 && uGlow > 0.0){
    vec3 L = vec3(0.1, -0.5, 0.05) - p;
    float d2 = dot(L, L);
    col += (alb + 0.02) * vec3(1.0, 0.34, 0.07) * uGlow * form * saturate(dot(n, L * inversesqrt(d2)) * 0.8 + 0.25) / (0.35 + d2 * 0.9);
  }
  if (q < 1.15 && uGlow > 0.0)
    col += alb * vec3(1.0, 0.42, 0.11) * uGlow * form * smoothstep(1.12, 0.8, q) * smoothstep(0.35, 0.6, q) * smoothstep(0.3, -0.7, p.z / max(r, 1e-3)) * 1.1;
  vec3 v = normalize(uCamPos - p);
  col += uSunCol * vec3(0.05, 0.036, 0.018) * pow(1.0 - saturate(dot(n, v)), 3.0) * saturate(dot(-v, uSunDir) + 0.7) * vis * (1.0 - rocky);
  float snowy = smoothstep(0.3, 0.55, luma(alb)) * smoothstep(4.5, 6.5, h);
  float edgy = saturate(rocky + snowy + fg) * smoothstep(0.08, 0.3, 1.0 - n.y);
  col += rimLight(n, v, uSunCol) * (alb * 1.3 + 0.012) * edgy * vis * 1.6 * mix(1.0, 0.22, smoothstep(16.0, 36.0, dist));

  if (water > 0.001){
    vec2 drift = vec2(0.0, uTime * 0.05);
    float farW = smoothstep(16.0, 34.0, dist);
    float gust = mix(smoothstep(0.4, 0.68, vnoise2(p.xz * vec2(2.7, 1.3) + drift * 2.0 + 13.0) * 0.7 + vnoise2(p.xz * vec2(9.0, 4.0) - drift * 3.0) * 0.3), 0.3, farW);
    vec2 flow = curlT(vec3((p.xz + drift) * 4.3, 0.4)).xy;
    vec2 fine = curlT(vec3((p.xz + drift * 1.8) * 12.0, 0.8)).xy * lod;
    float rough = mix(mix(0.014, 0.065, gust), 0.085, muddy * 0.6);
    vec3 wn = normalize(vec3((flow.x + fine.x * 0.75) * rough, 1.0, (flow.y + fine.y * 0.75) * rough));
    vec3 rr = reflect(-v, wn);
    rr.y = abs(rr.y);
    float fres = 0.02 + 0.98 * pow(1.0 - saturate(dot(wn, v)), 5.0);
    float deep = smoothstep(0.0, -0.11, rd + (nzC.r - 0.6) * 0.05);
    float bank = riverMirror(p, rr) * (0.7 + 0.3 * smoothstep(0.25, 0.7, vnoise2(p.xz * vec2(7.0, 2.6) + 4.0))) * (1.0 - 0.7 * farW);
    float mirror = min(fres * 2.6 + 0.07, 0.82) * mix(0.55, 1.0, deep);
    float lane = mix(vnoise2(vec2((p.x - riverX(p.z)) * 17.0, p.z * 2.2 - uTime * 0.25) + curlT(vec3(p.xz * 1.9, 0.3)).xy * 0.8), 0.55, farW);
    vec3 skyR = skyBase(normalize(rr * vec3(1.0, 1.25, 1.0))) * mix(1.05, 0.58, gust) * (0.62 + 0.72 * smoothstep(0.25, 0.75, lane));
    vec3 wc = mix(vec3(0.05, 0.042, 0.018), vec3(0.003, 0.015, 0.021), deep) * (0.55 + 0.45 * vis) + mix(skyR, vec3(0.016, 0.018, 0.008), bank) * mirror;
    float cl = smoothstep(0.34, 0.66, vnoise2(vec2(p.x * 0.9 + flow.x * 0.25, p.z * 0.42 + flow.y * 0.25) + 5.0) * 0.6 + lane * 0.4);
    wc += (mix(vec3(0.3, 0.34, 0.42), vec3(0.88, 0.8, 0.7), smoothstep(-0.2, 0.7, dot(normalize(rr.xz + 1e-4), normalize(uSunDir.xz)))) * 0.62 - skyR) * cl * 0.72 * mirror * (1.0 - bank) * (0.75 + 0.35 * lane);
    float sunTrack = max(dot(rr, uSunDir), 0.0);
    wc += uSunCol * (pow(sunTrack, 30.0) * 0.14 + pow(sunTrack, 420.0) * 9.0 * (0.4 + gust)) * vis * deep;
    float riffle = smoothstep(0.42, 0.78, vnoise2(vec2((p.x - riverX(p.z)) * 9.0, p.z * 3.3 - uTime * 0.6) + flow * 0.7));
    float spark = smoothstep(0.62, 0.9, vnoise2(p.xz * vec2(19.0, 14.0) + drift * 9.0 + fine * 2.0));
    float toSun = pow(saturate(dot(normalize(rr.xz + 1e-4), normalize(uSunDir.xz))), 3.0);
    wc += uSunCol * vec3(1.0, 0.86, 0.6) * riffle * (0.01 + 0.26 * spark) * (0.2 + toSun) * vis * deep;
    if (uFireC.r > 0.01){
      vec3 toF = uFire.xyz - p;
      float tc = dot(toF, rr);
      vec3 q = toF - rr * max(tc, 0.0);
      float qd = length(vec3(q.x, q.y * 0.3, q.z));
      float glit = 0.6 + 0.8 * smoothstep(-0.1, 0.5, curlT(vec3(p.xz * 9.0, uTime * 0.35)).x);
      wc += uFireC * (0.03 + 0.97 * pow(1.0 - saturate(dot(wn, v)), 5.0)) * smoothstep(1.5 * uFire.w, 0.45 * uFire.w, qd) * glit * 0.55;
    }
    wc += pointLights(p, wn) * 0.015;
    if (muddy > 0.001){
      float drifts = smoothstep(0.42, 0.72, vnoise2(vec2((p.x - riverX(p.z)) * 13.0 + flow.x, p.z * 3.0 - uTime * 0.3)) * 0.65 + vnoise2(p.xz * 17.0 + fine * 1.5) * 0.35);
      vec3 mudc = mix(vec3(0.2, 0.135, 0.082), vec3(0.06, 0.042, 0.029), drifts) * (uSunCol * (0.18 + 0.2 * vis) + uSkyAmb * 0.9);
      wc = mix(wc, mudc, muddy * (0.52 + 0.4 * drifts));
    }
    wc *= 1.0 - 0.45 * (1.0 - objVis) * (1.0 - muddy);
    col = mix(col, wc, water);
  }
  col += emis;
  col = applyHaze(col, p, uCamPos);
  o = vec4(col, 1.0);
}`;

  const PROP_VS = (shadow) => `
#include <common>
#include <noise>
${shadow ? '' : '#include <camera>'}
${WORLD}
${TONGUE}
${OCCL_DEF}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aI0;
layout(location = 3) in vec4 aI1;
uniform float uHit;
uniform vec3 uSunDir;
out vec3 vWorld;
out vec3 vN;
out vec4 vInfo;
out float vBurn;
out float vWreck;
vec3 rotAxis(vec3 v, vec3 ax, float a){ float c = cos(a), s = sin(a); return v * c + cross(ax, v) * s + ax * dot(ax, v) * (1.0 - c); }
void main(){
  vec3 base = aI0.xyz;
  float kind = aI1.w;
  mat2 Y = rot2(aI1.x);
  vec3 lp = aPos * aI0.w, n = aNormal;
  if (kind < 1.35){
    lp.y *= 0.76 + 0.52 * fract(aI1.z * 13.7);
    lp.xz *= 0.82 + 0.36 * fract(aI1.y * 7.9);
    lp.xz += lp.y * (vec2(fract(aI1.y * 5.3), fract(aI1.z * 3.1)) - 0.5) * 0.16;
    if (kind < 0.5 && aPos.y > 0.12){
      vec3 q = aPos * vec3(9.0, 13.0, 9.0) + aI1.z * 91.0;
      float lumpy = vnoise(q) - 0.5 + (vnoise(q * 2.2 + 3.0) - 0.5) * 0.5;
      lp.xz += (lp.xz / max(length(lp.xz), 1e-4)) * lumpy * 0.16 * aI0.w * smoothstep(0.02, 0.12, length(aPos.xz));
      lp.y += lumpy * 0.05 * aI0.w;
    }
    if (kind > 0.5 && kind < 1.1 && aPos.y > 0.2){
      vec3 q = aPos * 5.3 + aI1.z * 37.0 + aI1.x * 3.0;
      float lumpy = vnoise(q) - 0.5 + (vnoise(q * 2.3 + 7.0) - 0.5) * 0.6;
      lp += vec3(n.x, n.y * 0.7, n.z) * lumpy * 0.34 * aI0.w;
    }
  }
  lp.xz = Y * lp.xz;
  n.xz = Y * n.xz;
  float d = length(base.xz);
  float scorch = 0.0;
  vWreck = 0.0;
  if (uHit > 0.0){
    float reach = tongueReach(base.xz / max(d, 1e-4));
    float jit = fract(aI1.z * 7.31 + aI1.x);
    float dta = uHit - d / (${BLAST_V.toFixed(2)} * max(reach, 0.85)) * (0.8 + 0.5 * jit) - 0.06 * jit;
    if (kind > 2.5) dta = uHit - aI1.z;
    if (kind < 1.35) vWreck = -smoothstep(5.0, 2.4, d + (jit - 0.5) * 2.2) * smoothstep(0.02, 0.3, uHit);
    if (kind < 2.5 && d < min(1.25 + 0.3 * fract(jit * 5.7), 9.0 * uHit - 0.25)){
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vWorld = vec3(0.0); vN = vec3(0.0); vInfo = vec4(0.0); vBurn = 0.0; return;
    }
    float strip = kind < 1.35 ? smoothstep(3.0, 2.1, d + (jit - 0.5) * 0.9) * smoothstep(0.0, 0.14, dta) : 0.0;
    lp.xz *= 1.0 - 0.62 * strip;
    lp.y *= 1.0 - 0.2 * strip;
    if (kind < 2.5 && d < 3.0) lp *= 1.0 - smoothstep(1.12, 0.92, craterQ(base.xz / craterGrow(uHit)));
    if (dta > 0.0){
      vec3 radial = vec3(base.x, 0.0, base.z) / d;
      float ang = 0.0;
      float dd = d / mix(0.72, 1.18, reach);
      if (kind > 2.5){
        radial = vec3(cos(aI1.y), 0.0, sin(aI1.y));
        float amt = d < 6.0 ? 1.53 : 0.28 * smoothstep(9.0, 6.0, d);
        ang = amt * (1.0 - exp(-dta * 3.5)) + 0.06 * sin(dta * 9.0) * exp(-dta * 1.5) * step(6.0, d);
        } else if (kind > 1.5 && aI0.w > 0.2){
        float k = smoothstep(0.1, 0.2, smoothstep(6.8, 3.4, dd)) * (1.0 - exp(-dta * 9.0));
        if (aPos.y > 0.9 || (aPos.y > 0.6 && max(abs(aPos.x), abs(aPos.z)) > 0.14)){
          lp.y = mix(lp.y, (aPos.y - 0.68) * aI0.w * 0.3 + 0.012, k);
          lp.xz += radial.xz * aI0.w * (0.5 + 0.3 * aPos.y) * k;
          n = normalize(mix(n, vec3(radial.x * 0.5, 1.0, radial.z * 0.5), 0.6 * k));
        } else if (aPos.y > 0.5){
          float ragged = fract(sin(dot(aPos.xz, vec2(12.9898, 78.233))) * 43758.5453);
          lp.y = mix(lp.y, aI0.w * (0.16 + 0.3 * ragged), k);
        }
        vWreck = k;
      } else if (kind > 1.5){
        float k = smoothstep(0.25, 0.65, smoothstep(5.4, 3.0, dd + (jit - 0.5) * 2.4)) * (1.0 - exp(-dta * 9.0));
        vec3 q = aPos * 7.0 + jit * 40.0, fq = aNormal * 13.7 + jit * 57.0;
        vec3 jj = vec3(vnoise(q), vnoise(q + 17.0), vnoise(q + 41.0)) - 0.5;
        vec3 off = vec3(vnoise(fq), vnoise(fq + 23.0), vnoise(fq + 61.0)) - 0.5;
        lp.y *= mix(1.0, jit < 0.45 ? 0.07 + 0.1 * jit : 0.2 + 0.3 * jit, k);
        lp += (jj * vec3(0.9, 0.3, 0.9) + off * vec3(2.2, 0.25, 2.2) + radial * (0.7 * aPos.y + 0.2)) * aI0.w * k;
        lp.y = max(lp.y, 0.0);
        n = normalize(n + (jj + off) * 1.8 * k);
        vWreck = k;
      } else {
        float lean = (jit - 0.5) * 0.9;
        radial.xz = rot2(lean) * radial.xz;
        float amt = 1.5 * smoothstep(7.0, 3.0, dd) + 0.3 * smoothstep(10.0, 6.0, dd);
        amt = max(amt, 1.6 * smoothstep(5.4, 3.6, d + (jit - 0.5) * 1.4));
        ang = amt * (0.8 + 0.4 * aI1.z) * (1.0 - exp(-dta * 11.0)) + 0.32 * sin(dta * 13.0 + aI1.z * 6.0) * exp(-dta * 2.4) * smoothstep(13.0, 5.0, d);
      }
      vec3 axis = normalize(cross(vec3(0.0, 1.0, 0.0), radial));
      ang = min(ang, 1.53);
      lp = rotAxis(lp, axis, ang);
      n = rotAxis(n, axis, ang);
      if (kind < 1.5) lp.y *= 1.0 - 0.55 * smoothstep(0.7, 1.4, ang) * smoothstep(5.4, 3.6, d);
      scorch = max(max(smoothstep(6.4, 3.3, d / (0.35 + 0.75 * max(reach, 0.85)) + (jit - 0.5) * 1.4), smoothstep(6.2, 4.2, d + (jit - 0.5) * 1.4))
        * smoothstep(0.0, 0.25, dta), strip);
    }
    if (kind < 1.5 && base.z > 6.0 && d > 6.0){
      float ds = uHit - d / (${BLAST_V.toFixed(2)} * 0.75) - 0.1 * jit;
      if (ds > 0.0){
        vec3 away = vec3(base.x, 0.0, base.z) / d;
        float bend = 0.34 * (0.6 + 0.8 * jit) * exp(-ds * 2.1) * sin(ds * 8.0);
        vec3 axis = normalize(cross(vec3(0.0, 1.0, 0.0), away));
        lp = rotAxis(lp, axis, bend);
        n = rotAxis(n, axis, bend);
      }
    }
  }
  vec3 w = base + lp;
  vWorld = w;
  vN = n;
  vInfo = vec4(scorch, aPos.y, aI1.z, kind);
  vBurn = step(1.5, aI1.y) * step(kind, 2.5);
${shadow === 'occl'
    ? `  vInfo.x = base.y;
  gl_Position = vec4((w.xz - OCCL_MIN) / OCCL_SIZE * 2.0 - 1.0, -w.y / 8.0, 1.0);`
    : shadow
    ? `  vec3 q = w - uSunDir * (max(w.y - base.y, 0.0) / uSunDir.y);
  gl_Position = vec4(q.xz / 20.0, 0.0, 1.0);`
    : `  gl_Position = uViewProj * vec4(w, 1.0);`}
}`;

  const OCCL_BAKE = `
#include <common>
#include <noise>
${WORLD}
${NEAR_DEF}
${OCCL_DEF}
uniform sampler2D uHeight, uNearH;
uniform float uRes;
out vec4 o;
void main(){
  vec2 p = OCCL_MIN + gl_FragCoord.xy / uRes * OCCL_SIZE;
  float h = textureLod(uHeight, warpUV(p), 0.0).r;
  float edge = smoothstep(0.02, 0.35, min(min(p.x - NEAR_MIN.x, NEAR_MAX.x - p.x), min(p.y - NEAR_MIN.y, NEAR_MAX.y - p.y)));
  if (edge > 0.0) h = mix(h - 0.004, textureLod(uNearH, (p - NEAR_MIN) / (NEAR_MAX - NEAR_MIN), 0.0).r, edge);
  o = vec4(h, h, 0.0, 1.0);
  gl_FragDepth = 0.5 - h / 16.0;
}`;
  const OCCL_FS = `
in vec3 vWorld; in vec3 vN; in vec4 vInfo; in float vBurn;
out vec4 o;
void main(){ o = vec4(vInfo.x, vWorld.y, 0.0, 1.0); }`;

  const PROP_SHADOW_FS = `
in vec3 vWorld; in vec3 vN; in vec4 vInfo; in float vBurn;
out vec4 o;
void main(){ o = vec4(1.0); }`;

  const PROP_FS = `
#include <camera>
#include <color>
#include <sdf>
#include <noise>
${SKY}
${LIGHTS}
${DUSTSHADOW}
${NEAR_DEF}
uniform sampler2D uShadeT, uNearShade;
uniform vec3 uSunCol, uSkyAmb;
uniform float uHit, uTime;
in vec3 vWorld; in vec3 vN; in vec4 vInfo; in float vBurn; in float vWreck;
out vec4 o;
void main(){
  vec3 n = normalize(vN);
  vec3 v = normalize(uCamPos - vWorld);
  float kind = vInfo.w, seed = vInfo.z, scorch = vInfo.x;
  vec3 alb;
  if (kind < 0.5) alb = kind > 0.1 ? mix(vec3(0.15, 0.09, 0.014), vec3(0.26, 0.15, 0.022), fract(seed * 5.1))
                            : mix(vec3(0.018, 0.04, 0.022), vec3(0.06, 0.075, 0.02), sq(fract(seed * 7.3)));
  else if (kind < 1.1) alb = seed < 0.8 ? mix(vec3(0.042, 0.07, 0.018), vec3(0.11, 0.105, 0.022), fract(seed * 9.7))
                           : seed < 0.93 ? vec3(0.16, 0.09, 0.025) : vec3(0.17, 0.13, 0.026);
  else if (kind < 1.35) alb = mix(vec3(0.07, 0.09, 0.024), vec3(0.24, 0.17, 0.055), seed);
  else if (kind < 1.5) alb = mix(vec3(0.34, 0.25, 0.09), vec3(0.45, 0.34, 0.14), seed) * (0.8 + 0.35 * vnoise(vWorld * 160.0));
  else if (kind < 2.5){
    float wx = vWorld.x + vWorld.z * 1.37;
    bool church = kind > 2.1;
    if (church && vInfo.y > 0.695){
      alb = vec3(0.055, 0.062, 0.078) * (0.85 + 0.3 * vnoise(vWorld * 130.0));
    } else if (!church && vInfo.y > 0.965){
      alb = vec3(0.2, 0.085, 0.05) * (0.8 + 0.4 * vnoise(vWorld * 170.0));
    } else if (n.y > 0.35){
      alb = church ? vec3(0.09, 0.085, 0.092) : seed < 0.45 ? vec3(0.23, 0.066, 0.032) : seed < 0.72 ? vec3(0.15, 0.058, 0.034) : vec3(0.075, 0.07, 0.072);
      alb *= (0.7 + 0.6 * vnoise(vWorld * 90.0)) * (0.82 + 0.36 * step(0.5, fract(vInfo.y * 11.0)));
    } else {
      alb = church ? vec3(0.52, 0.44, 0.31) : mix(vec3(0.46, 0.34, 0.21), vec3(0.66, 0.6, 0.49), fract(seed * 3.7)) * (0.62 + 0.55 * fract(seed * 11.3));
      float row = church ? step(0.6, vInfo.y) * step(vInfo.y, 0.655) : step(abs(fract(vInfo.y * 3.4) - 0.55), 0.2) * step(vInfo.y, 0.55);
      float pane = church ? step(0.45, vnoise(vec3(wx * 40.0, 0.0, vWorld.x * 57.0))) : step(0.56, vnoise(vec3(wx * 95.0, floor(vInfo.y * 3.4) * 5.0, seed * 31.0)));
      alb *= (1.0 - 0.75 * row * pane) * (0.7 + 0.3 * smoothstep(0.0, 0.2, vInfo.y)) * (0.85 + 0.3 * vnoise(vWorld * 60.0));
    }
  }
  else alb = vec3(0.058, 0.058, 0.064);
  alb = mix(alb, mix(vec3(0.035, 0.025, 0.019), vec3(0.2, 0.145, 0.1), smoothstep(0.3, 0.72, vnoise(vWorld * 55.0))), max(vWreck, 0.0) * 0.82);
  alb = mix(alb, vec3(0.1, 0.052, 0.018) * (0.6 + 0.8 * vnoise(vWorld * 37.0)), max(-vWreck, 0.0) * 0.75);
  alb = mix(alb, vec3(0.02, 0.014, 0.01), scorch * (kind > 1.5 && kind < 2.5 ? 0.62 : 0.92));
  float burning = vBurn * (kind > 1.5 ? max(smoothstep(0.02, 0.3, scorch), vWreck) : smoothstep(0.25, 0.8, scorch));
  alb = mix(alb, vec3(0.03, 0.022, 0.018), burning * 0.85);
  vec2 suv = (vWorld.xz + 20.0) / 40.0, nuv = (vWorld.xz - NEAR_MIN) / (NEAR_MAX - NEAR_MIN);
  float tvis = (all(greaterThan(suv, vec2(0.0))) && all(lessThan(suv, vec2(1.0)))) ? textureLod(uShadeT, suv, 0.0).r : 1.0;
  if (all(greaterThan(nuv, vec2(0.0))) && all(lessThan(nuv, vec2(1.0))))
    tvis = max(textureLod(uNearShade, nuv, 0.0).r, smoothstep(0.15, 0.85, vInfo.y) * textureLod(uShadeT, suv, 0.0).r);
  float vis = tvis * dustShadow(vWorld) * cloudShade(vWorld) * (1.0 - 0.25 * smoothstep(6.8, 9.6, vWorld.z) * smoothstep(34.0, 18.0, vWorld.z));
  float ndl = dot(n, uSunDir);
  bool leaf = kind < 1.35;
  float crisp = 1.0 - smoothstep(13.0, 26.0, distance(vWorld, uCamPos));
  float ao = 1.0;
  if (leaf){
    vec3 w = vWorld * 42.0;
    float clump = vnoise(vWorld * 34.0), fine = vnoise(vWorld * 95.0);
    n = normalize(n + (vec3(vnoise(w), vnoise(w + 17.0), vnoise(w + 41.0)) - 0.5) * 1.5 * (0.35 + 0.65 * crisp));
    ndl = dot(n, uSunDir);
    float h = saturate(vInfo.y);
    ao = (0.22 + 0.78 * smoothstep(0.05, 0.85, h)) * mix(1.0, 0.45 + 0.95 * smoothstep(0.25, 0.75, clump), 0.35 + 0.65 * crisp);
    if (kind > 1.15) ao = max(ao, 0.8) * mix(1.75, 1.0, vis);
    alb *= mix(1.0, 0.6 + 0.8 * fine, crisp);
  }
  float wrap = leaf ? saturate((ndl + 0.3) / 1.3) : max(ndl, 0.0);
  vec3 col = alb * (uSunCol * wrap * vis * ao * 1.35 + uSkyAmb * ao * (0.6 + 0.4 * n.y));
  if (leaf) col += alb * uSunCol * pow(1.0 - abs(dot(n, v)), 2.0) * 0.9 * vis * saturate(dot(-v, uSunDir) + 0.65);
  else col += rimLight(n, v, uSunCol) * (alb * 0.8 + 0.01) * vis + alb * vec3(0.09, 0.056, 0.032) * (1.0 - 0.6 * n.y);
  if (kind > 1.5 && kind < 2.05) col += uSunCol * vec3(0.05, 0.036, 0.022) * smoothstep(0.86, 0.95, vInfo.y) * step(vInfo.y, 0.965) * vis * (1.0 - vWreck);
  col += alb * pointLights(vWorld, n);
  if (burning > 0.0){
    vec3 q = vWorld * 36.0 + seed * 7.0 - vec3(0.0, uTime * 1.6, 0.0);
    float n1 = vnoise(q) * 0.62 + vnoise(q * 2.3 + 5.0) * 0.38;
    float fl = vnoise(vec3(q.x * 0.7, uTime * 7.0, q.z * 0.7));
    float spot = smoothstep(kind > 1.5 ? 0.52 : 0.66, 0.8, n1);
    float ridge = kind > 1.5 ? smoothstep(0.82, 0.96, vInfo.y) * step(vInfo.y, 1.02) : 0.0;
    float embers = smoothstep(0.62, 0.86, vnoise(vWorld * 34.0 - vec3(0.0, uTime * 2.0, 0.0)));
    float fierce = kind > 1.5 ? 0.2 + 0.9 * pow(fract(seed * 19.3), 3.0) : 0.08 + 1.5 * pow(fract(seed * 19.3), 4.0);
    float K = kind > 1.5 ? 980.0 + 420.0 * fl * spot : 1100.0 + 600.0 * fl * spot;
    col += blackbodyColor(K) * (spot * (0.3 + 1.3 * smoothstep(0.3, 0.75, fl)) * (1.1 + 0.7 * ridge) + 0.14 * embers) * burning * fierce;
  }
  col = applyHaze(col, vWorld, uCamPos);
  o = vec4(col, 1.0);
}`;

  const WIRE_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
out vec3 vWorld;
out vec3 vAxis;
out vec2 vA;
void main(){
  vec3 ab = aB.xyz - aA.xyz;
  vec3 ax = normalize(ab);
  vec3 c = mix(aA.xyz, aB.xyz, aPos.x);
  vec3 side = normalize(cross(ax, c - uCamPos) + vec3(0.0, 1e-5, 0.0));
  vec4 clip = uViewProj * vec4(c, 1.0);
  float px = clip.w * 2.0 / (length(vec3(uViewProj[0][1], uViewProj[1][1], uViewProj[2][1])) * uViewport.y);
  float half_ = max(aA.w, px * 0.6);
  vec3 w = c + side * aPos.y * half_;
  vWorld = w;
  vAxis = ax;
  vA = vec2(clamp(aA.w / half_ * 2.0, 0.42, 1.0), aPos.y);
  gl_Position = uViewProj * vec4(w, 1.0);
}`;
  const WIRE_FS = `
#include <camera>
${SKY}
uniform vec3 uSunCol;
in vec3 vWorld;
in vec3 vAxis;
in vec2 vA;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 h = normalize(v + uSunDir);
  float glint = pow(max(1.0 - sq(dot(h, vAxis)), 0.0), 40.0);
  vec3 col = vec3(0.08, 0.055, 0.042) + uSunCol * vec3(0.12, 0.085, 0.045) * glint;
  col = applyHaze(col, vWorld, uCamPos);
  float a = vA.x * (1.0 - 0.35 * smoothstep(0.55, 1.0, abs(vA.y)));
  o = vec4(col * a, a);
}`;

  const ROCK_VS = `
#include <common>
#include <camera>
#include <strata>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aOffset;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aData;
out vec3 vWorld; out vec3 vN; out vec3 vLocal; out float vHeat;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 arm = qrot(aQuat, aPos * aOffset.w);
  float speed = length(aData.yzw);
  vec3 dir = aData.yzw / max(speed, 1e-4);
  float al = dot(arm, dir) / max(length(arm), 1e-5);
  float smear = uFxStrata.z > 1.5 ? 0.011 : 0.016;
  vec3 w = arm + dir * clamp(al * 3.0, -1.0, 1.0) * speed * smear + aOffset.xyz;
  vWorld = w; vN = qrot(aQuat, aNormal); vLocal = aPos; vHeat = aData.x;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const BLOCK_VS = `
#include <common>
#include <camera>
${WORLD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aOffset;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aData;
uniform sampler2D uHeight;
uniform float uHit;
out vec3 vWorld; out vec3 vN; out vec3 vLocal; out float vHeat;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 squash = vec3(1.0, aData.x, 1.0);
  vec3 hh = hashI3(ivec3(ivec2(aOffset.xy * 997.0), 7));
  float land = 0.5 + 1.1 * hh.x;
  float u = saturate((uHit - 0.05) / (land - 0.05));
  vec2 xz = mix(aOffset.xy * 0.4, aOffset.xy, u);
  float ground = textureLod(uHeight, warpUV(xz), 0.0).r + craterShapeAt(xz, uHit);
  float s = aOffset.w;
  float arc = 4.0 * (0.2 + 0.8 * hh.y) * land * land * u * (1.0 - u) * mix(0.22, 1.0, 1.0 - smoothstep(0.022, 0.065, s));
  float a = (1.0 - u) * (5.0 + 9.0 * hh.z);
  vec3 ax = normalize(hh - 0.5);
  vec4 spin = vec4(ax * sin(a * 0.5), cos(a * 0.5));
  vec3 w = vec3(xz.x, ground + arc + s * (aData.x * 0.5 - aOffset.z * u), xz.y) + qrot(spin, qrot(aQuat, aPos * squash)) * s;
  vWorld = w; vN = normalize(qrot(spin, qrot(aQuat, aNormal / squash))); vLocal = aPos; vHeat = hh.z > 0.82 ? 0.7 * (1.0 - u) : 0.0;
  gl_Position = uHit > 0.05 ? uViewProj * vec4(w, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

  const ROCK_FS = `
#include <camera>
#include <color>
#include <sdf>
#include <noise>
${SKY}
${LIGHTS}
${DUSTSHADOW}
uniform vec3 uSunCol, uSkyAmb;
uniform float uTone;
in vec3 vWorld; in vec3 vN; in vec3 vLocal; in float vHeat;
out vec4 o;
void main(){
  vec3 n = normalize(vN + (vec3(vnoise(vLocal * 4.0), vnoise(vLocal * 4.0 + 7.0), vnoise(vLocal * 4.0 + 13.0)) - 0.5) * 0.9);
  vec3 alb = mix(vec3(0.12, 0.083, 0.055), vec3(0.31, 0.225, 0.15), vnoise(vLocal * 2.0 + 3.0)) * uTone;
  alb *= 0.78 + 0.45 * vnoise(vLocal * 9.0 + 1.0);
  float vis = cloudShade(vWorld) * dustShadow(vWorld) * (1.0 - 0.7 * smoothstep(6.8, 9.6, vWorld.z) * smoothstep(34.0, 18.0, vWorld.z));
  vec3 amb = mix(uSkyAmb, vec3(0.2, 0.15, 0.12), 0.55);
  vec3 col = alb * (uSunCol * saturate((dot(n, uSunDir) + 0.25) / 1.25) * vis * 1.45 + amb * (0.85 + 0.45 * n.y));
  vec3 view = normalize(uCamPos - vWorld);
  col += uSunCol * pow(1.0 - saturate(dot(n, view)), 2.5) * saturate(dot(n, uSunDir) + 0.45) * (uTone < 0.9 ? 0.04 : 0.16) * vis * uTone;
  col += alb * pointLights(vWorld, n);
  float crevice = 1.0 - smoothstep(0.02, 0.13, abs(vnoise(vLocal * 2.4) - 0.5));
  float hot = crevice * smoothstep(0.3, 0.7, vnoise(vLocal * 1.3 + 4.0)) * vHeat;
  col += blackbodyColor(1350.0) * (hot * 1.8 + vHeat * vHeat * 0.04);
  col += vec3(0.026, 0.017, 0.011) * step(uTone, 0.9);
  col = applyHaze(col, vWorld, uCamPos);
  o = vec4(col, 1.0);
}`;

  const CRAG_FS = `
#include <camera>
#include <color>
#include <sdf>
#include <noise>
#include <surface>
${SKY}
${LIGHTS}
${DUSTSHADOW}
${NEAR_DEF}
uniform sampler2D uShadeT, uNearShade;
uniform vec3 uSunCol, uSkyAmb;
in vec3 vWorld; in vec3 vN; in vec3 vLocal; in float vHeat;
out vec4 o;
void main(){
  vec3 ng = normalize(vN);
  vec3 dpx = dFdx(vWorld), dpy = dFdy(vWorld);
  Surface s = fxTriplanar(MAT_GRANITE, vWorld, ng, 0.42 / 2.4, dpx, dpy);
  s.albedo *= vec3(0.86, 0.73, 0.6);
  float fr = vnoise(vWorld * 5.0) * 0.5 + vnoise(vWorld * 13.0) * 0.3 + vnoise(vWorld * 33.0) * 0.2 - 0.5;
  Surface fis = fxTriplanar(MAT_ROCK, vWorld, ng, 0.3 / 2.4, dpx, dpy);
  s.albedo *= clamp(luma(fis.albedo) / 0.17, 0.5, 1.5);
  s.n = normalize(s.n + (fis.n - ng) * 0.9);
  float open = saturate((length(vN) - 0.4) / 0.6);
  float mossW = smoothstep(0.66, 0.74, ng.y + fr * 0.95 + (0.55 - s.height) * 0.4) * (0.25 + 0.75 * smoothstep(0.34, 0.62, vnoise(vWorld * 3.1 + 7.0) + 0.35 * (1.0 - open)));
  if (mossW > 0.001){
    Surface m = fxTriplanar(MAT_GRASS, vWorld, ng, 0.2 / 1.5, dpx, dpy);
    m.albedo *= vec3(1.3, 1.05, 0.7);
    s = fxBlend(s, m, mossW * 0.85);
  }
  vec3 bp = vWorld * 21.0;
  vec3 bump = vec3(vnoise(bp + vec3(0.6, 0.0, 0.0)) - vnoise(bp - vec3(0.6, 0.0, 0.0)), vnoise(bp + vec3(0.0, 0.6, 0.0)) - vnoise(bp - vec3(0.0, 0.6, 0.0)), vnoise(bp + vec3(0.0, 0.0, 0.6)) - vnoise(bp - vec3(0.0, 0.0, 0.6)));
  vec3 wq = vWorld + (vec3(vnoise(vWorld * 11.0), vnoise(vWorld * 11.0 + 5.0), vnoise(vWorld * 11.0 + 9.0)) - 0.5) * 0.07;
  float joint = max(1.0 - smoothstep(0.012, 0.05, abs(vnoise(wq * vec3(12.0, 7.0, 12.0)) - 0.5)),
                    0.7 * (1.0 - smoothstep(0.01, 0.045, abs(vnoise(wq * vec3(28.0, 20.0, 28.0) + 7.0) - 0.5))));
  float bare = 1.0 - mossW;
  s.albedo *= 1.0 - 0.13 * joint * bare;
  s.albedo *= 1.0 + 0.2 * bare * smoothstep(0.56, 0.72, vnoise(wq * vec3(6.0, 9.0, 6.0) + 3.0));
  float fine1 = 1.0 - smoothstep(0.006, 0.03, abs(vnoise(wq * vec3(41.0, 27.0, 41.0) + 19.0) - 0.5));
  float fine2 = 1.0 - smoothstep(0.004, 0.022, abs(vnoise(wq * vec3(19.0, 52.0, 19.0) + 4.0) - 0.5));
  float grain = vnoise(vWorld * 74.0) * 0.6 + vnoise(vWorld * 160.0) * 0.4;
  s.albedo *= 1.0 - bare * (0.24 * fine1 + 0.2 * fine2);
  s.albedo *= 1.0 + bare * (grain - 0.5) * 0.55;
  float lich = smoothstep(0.66, 0.76, vnoise(wq * 23.0 + 31.0)) * smoothstep(0.45, 0.7, vnoise(wq * 5.0 + 2.0)) * bare;
  s.albedo = mix(s.albedo, fract(vnoise(wq * 3.1) * 7.0) > 0.5 ? vec3(0.34, 0.33, 0.25) : vec3(0.3, 0.2, 0.07), lich * 0.6);
  s.albedo *= 1.0 - 0.34 * bare * smoothstep(0.8, 0.4, ng.y) * smoothstep(0.52, 0.74, vnoise(wq * vec3(31.0, 3.5, 31.0) + 11.0));
  vec3 n = normalize(s.n - (bump - ng * dot(bump, ng)) * 0.4);
  {
    vec3 fp = wq * 58.0;
    vec3 fb = vec3(vnoise(fp + vec3(0.7, 0.0, 0.0)) - vnoise(fp - vec3(0.7, 0.0, 0.0)), vnoise(fp + vec3(0.0, 0.7, 0.0)) - vnoise(fp - vec3(0.0, 0.7, 0.0)), vnoise(fp + vec3(0.0, 0.0, 0.7)) - vnoise(fp - vec3(0.0, 0.0, 0.7)));
    n = normalize(n - (fb - ng * dot(fb, ng)) * 0.45 * bare);
  }
  {
    vec3 vp = wq * vec3(8.0, 12.0, 8.0), bi = floor(vp - 0.5), cellH = vec3(0.5);
    float d1 = 8.0, d2 = 8.0;
    for (int k = 0; k < 8; k++){
      vec3 c = bi + vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)), h = hash33(c);
      vec3 r = c + 0.15 + 0.7 * h - vp;
      float d = dot(r, r);
      if (d < d1){ d2 = d1; d1 = d; cellH = h; } else if (d < d2) d2 = d;
    }
    float crack = (1.0 - smoothstep(0.015, 0.11, sqrt(d2) - sqrt(d1))) * smoothstep(0.38, 0.62, vnoise(vWorld * 5.3 + 2.0));
    n = normalize(n + (cellH.zxy - 0.5) * 0.7 * bare);
    s.albedo *= mix(1.0, 0.82 + 0.36 * cellH.x, bare * 0.8) * (1.0 - 0.15 * crack * bare);
  }
  {
    float bed = vWorld.y * 13.0 + vWorld.x * 1.7 + (vnoise(vWorld * 3.7) - 0.5) * 2.2 + (vnoise(vWorld * 12.0) - 0.5) * 0.55;
    float f = fract(bed), steep = smoothstep(0.85, 0.45, ng.y) * bare * smoothstep(0.3, 0.55, vnoise(vWorld * 2.3 + 17.0));
    float lip = smoothstep(0.0, 0.07, f) * (1.0 - smoothstep(0.12, 0.3, f));
    float under = smoothstep(0.7, 0.93, f);
    s.albedo *= 1.0 + steep * (0.3 * lip - 0.42 * under);
    n = normalize(n + vec3(0.0, 0.75 * lip - 0.55 * under, 0.0) * steep);
  }
  {
    vec3 nf = normalize(cross(dpx, dpy));
    nf *= dot(nf, ng) < 0.0 ? -1.0 : 1.0;
    n = normalize(n + (nf - ng) * bare);
  }
  vec2 suv = (vWorld.xz + 20.0) / 40.0, nuv = (vWorld.xz - NEAR_MIN) / (NEAR_MAX - NEAR_MIN);
  float tvis = (all(greaterThan(suv, vec2(0.0))) && all(lessThan(suv, vec2(1.0)))) ? textureLod(uShadeT, suv, 0.0).r : 1.0;
  if (all(greaterThan(nuv, vec2(0.0))) && all(lessThan(nuv, vec2(1.0))))
    tvis = max(textureLod(uNearShade, nuv, 0.0).r, smoothstep(-0.2, 0.7, vLocal.y) * tvis);
  float vis = tvis * dustShadow(vWorld) * cloudShade(vWorld) * (1.0 - 0.25 * smoothstep(6.8, 9.6, vWorld.z));
  float ao = s.ao * (0.38 + 0.62 * smoothstep(-0.75, 0.3, vLocal.y)) * (0.7 + 0.3 * n.y) * (0.3 + 0.7 * open);
  vis *= 0.35 + 0.65 * open;
  vec3 col = s.albedo * (uSunCol * max(dot(n, uSunDir), 0.0) * vis * 1.35 + (uSkyAmb * 1.6 * (0.6 + 0.4 * n.y) + vec3(0.032, 0.023, 0.018) * (1.0 - 0.6 * n.y)) * ao);
  col += s.albedo * vec3(0.09, 0.14, 0.28) * ao * saturate(0.3 + 0.7 * dot(n, normalize(vec3(-0.6, 0.6, 0.55))));
  vec3 view = normalize(uCamPos - vWorld);
  col += uSunCol * vec3(0.09, 0.065, 0.035) * pow(1.0 - saturate(dot(ng, view)), 3.0) * saturate(dot(ng, uSunDir) + 0.55) * vis;
  col += rimLight(n, view, uSunCol) * (s.albedo * 1.4 + 0.02) * vis * 2.6;
  col += s.albedo * pointLights(vWorld, n);
  o = vec4(applyHaze(col, vWorld, uCamPos), 1.0);
}`;
  const CRAG_SHADOW_VS = `
#include <common>
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aOffset;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aData;
uniform vec3 uSunDir;
void main(){
  vec3 v = aPos * aOffset.w;
  vec3 w = aOffset.xyz + v + 2.0 * cross(aQuat.xyz, cross(aQuat.xyz, v) + aQuat.w * v);
  float base = aOffset.y + aData.y;
  vec3 g = w - uSunDir * (max(w.y - base, 0.0) / uSunDir.y);
  gl_Position = vec4(g.xz / 20.0, 0.0, 1.0);
}`;

  const BOLIDE_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aOffset;
layout(location = 3) in vec4 aQuat;
uniform vec3 uDir;
out vec3 vWorld; out vec3 vN; out vec3 vLocal; out float vHeat;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 arm = qrot(aQuat, aPos * aOffset.w);
  float a = dot(arm, uDir);
  vec3 side = arm - uDir * a;
  float k = a > 0.0 ? 1.3 : 1.95;
  side *= 0.82 * (1.0 - 0.3 * clamp(-a / aOffset.w, 0.0, 1.0));
  vec3 w = aOffset.xyz + side + uDir * a * k;
  vec3 n = qrot(aQuat, aNormal);
  float na = dot(n, uDir);
  vN = normalize((n - uDir * na) / 0.8 + uDir * na / k);
  vWorld = w; vLocal = aPos; vHeat = 1.0;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const BOLIDE_FS = `
#include <camera>
#include <color>
#include <noise>
uniform vec3 uDir, uSunDir;
uniform float uTime;
in vec3 vWorld; in vec3 vN; in vec3 vLocal; in float vHeat;
out vec4 o;
void main(){
  vec3 bump = vec3(vnoise(vLocal * 4.0), vnoise(vLocal * 4.0 + 7.0), vnoise(vLocal * 4.0 + 13.0)) - 0.5;
  vec3 n = normalize(vN + bump * 1.1);
  float lead = saturate(dot(n, uDir) * 0.85 + 0.3 * dot(vN, uDir) + 0.12);
  float crack = 1.0 - smoothstep(0.02, 0.11, abs(vnoise(vLocal * 1.6 + 1.0) - 0.5));
  float fine = 1.0 - smoothstep(0.015, 0.09, abs(vnoise(vLocal * 3.6 + 9.0) - 0.5));
  float flow = vnoise(vLocal * vec3(3.0) + uDir * uTime * 11.0);
  float face = smoothstep(-0.55, 0.6, dot(vN, uDir));
  float hot = saturate(smoothstep(0.25, 1.15, lead + (vnoise(vLocal * 2.4 + 3.0) - 0.5) * 0.45) * (0.34 + 0.95 * flow * flow) + max(crack, fine * 0.4) * (0.1 + 0.5 * lead));
  hot *= mix(0.3, 1.0, face);
  float nosef = smoothstep(0.05, 0.75, dot(vN, uDir));
  hot = mix(hot, 1.0, nosef * 0.92);
  vec3 col = vec3(0.028, 0.017, 0.012) * (0.6 + 0.8 * vnoise(vLocal * 11.0));
  col += blackbodyColor(900.0 + 1700.0 * hot) * (hot * hot * hot * hot * 5.5 + hot * hot * 0.9);
  col += vec3(0.14, 0.085, 0.045) * max(dot(n, uSunDir), 0.0);
  col += vec3(1.0, 0.86, 0.66) * 11.0 * nosef * nosef;
  float rim = 1.0 - saturate(dot(normalize(vN), normalize(uCamPos - vWorld)));
  col += vec3(1.0, 0.4, 0.08) * 3.0 * rim * rim * (0.35 + 0.65 * face);
  o = vec4(col, 1.0);
}`;

  const SKY_VS = `
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.9999999, 1.0);
}`;
  const SKY_FS = `
#include <camera>
#include <common>
#include <noise>
${SKY}
uniform float uTime;
uniform vec3 uLP[3];
uniform vec3 uLC[3];
out vec4 o;
uniform sampler2D uCloudMap;
const vec3 CLOUD_WIN = vec3(${CLOUD_WIN.map((v) => v.toFixed(4)).join(', ')});
vec3 clouds(vec3 c, vec3 rd){
  vec2 uv = vec2((PI - atan(rd.x, -rd.z) - CLOUD_WIN.x) / CLOUD_WIN.y, asin(clamp(rd.y, 0.0, 1.0)) / CLOUD_WIN.z);
  float in_ = smoothstep(0.0, 0.02, uv.x) * smoothstep(1.0, 0.98, uv.x) * smoothstep(1.0, 0.94, uv.y);
  if (in_ <= 0.0) return c;
  vec4 t = textureLod(uCloudMap, uv, 0.0) * in_;
  if (t.a < 0.002) return c;
  float e2 = t.r * t.r, sun = e2 * (3.0 + 9.0 * e2 * e2 * e2), sky = t.g * t.g * ${(1.5).toFixed(1)}, air = saturate(t.b / t.a);
  vec3 low = skyBase(normalize(vec3(rd.x, 0.03 + rd.y * 0.4, rd.z)));
  return c * (1.0 - t.a) + (AIR_HIGH * sun + AIR_DOME * sky) * (1.0 - air) + low * t.a * air;
}
void main(){
  vec3 rd = rayDir(gl_FragCoord.xy);
  vec3 c = skyBase(rd);
  float y = rd.y;
  if (y > 0.0){
    c = clouds(c, rd);
    c += vec3(30.0, 19.0, 10.0) * smoothstep(0.99975, 0.9999, dot(rd, uSunDir));
  }
  float toHit = pow(max(dot(rd, normalize(vec3(0.0, 1.5, 0.0) - uCamPos)), 0.0), 6.0);
  c += uBoom * 0.008 * (0.15 + toHit) * smoothstep(0.45, -0.02, y);
  for (int i = 0; i < 2; i++){
    vec3 L = uLP[i] - uCamPos;
    float t = max(dot(L, rd), 0.0);
    float d2 = dot(L - rd * t, L - rd * t);
    c += uLC[i] * 0.0035 / (1.0 + d2 * 0.09);
  }
  o = vec4(c, 1.0);
}`;

  const TRAIL = `
#include <common>
#include <strata>
#include <color>
#include <camera>
#include <scenedepth>
uniform sampler3D uNoise;
uniform vec3 uStart, uDir;
uniform float uHeadA, uPostT, uSpeed, uTime, uFrame, uHeadI;
uniform vec3 uSunDir, uSunCol, uSkyAmb, uBoom;
out vec4 o;
vec3 gE1, gE2;
float trailR(float age){ return 0.12 + 0.58 * (1.0 - exp(-age * 1.65)) + 0.08 * age; }
vec4 trailN(vec3 q){ return textureLod(uNoise, q, 0.0); }
float trailDens(vec3 p, bool fine, out float age, out float rr){
  p.x -= 0.075 * uPostT * smoothstep(0.3, 4.0, p.y);
  float shear = smoothstep(0.2, 4.0, uPostT) * smoothstep(0.6, 2.6, p.y);
  if (shear > 0.0) p.xz += (vec2(0.2, 0.14) * sin(p.y * vec2(1.13, 0.97) + vec2(0.7, 3.9)) + vec2(0.1, 0.08) * sin(p.y * vec2(2.57, 2.21) + vec2(2.1, 0.9))
    + vec2(0.045, 0.032) * sin(p.y * vec2(5.3, 4.9) + vec2(0.4, 2.7)) + vec2(0.016, 0.012) * sin(p.y * vec2(11.7, 13.1) + vec2(1.9, 5.1))) * shear;
  float stir = smoothstep(1.1, 2.8, uPostT) * smoothstep(5.4, 3.0, p.y);
  if (stir > 0.0) p += (trailN( p * 0.43 + vec3(0.19, -uPostT * 0.11, 0.53)).gbr - 0.57) * vec3(1.5, 0.9, 1.0) * stir;
  vec3 rel = p - uStart;
  float a = dot(rel, uDir);
  age = 0.0; rr = 10.0;
  if (a < -0.5 || a > uHeadA + 0.1) return 0.0;
  age = max(uHeadA - a, 0.0) / uSpeed + uPostT;
  float amp = min(age, 2.4) * 0.5 + min(uPostT, 6.0) * 0.07;
  vec3 perp = rel - uDir * a;
  float reach = 2.3 * trailR(age) + 1.3 * amp + 0.08 * age;
  if (dot(perp, perp) > reach * reach) return 0.0;
  vec4 wob2 = trailN( vec3(a * 0.13, 0.64, 0.19));
  vec2 q = vec2(dot(rel, gE1), dot(rel, gE2)) - vec2(0.17, 0.15) * sin(a * vec2(0.83, 0.71) + vec2(1.3, 4.1)) * amp * 1.8
         - vec2(0.13, 0.12) * sin(a * vec2(2.3, 2.7) + vec2(5.2, 0.6)) * amp * 0.6 - vec2(0.07, 0.03) * age;
  float R = trailR(age - 0.45 * max(uPostT - 1.5, 0.0)) * (0.55 + 0.85 * wob2.g) * mix(1.0, 0.86, smoothstep(0.3, 3.0, uPostT));
  R *= 1.0 - 0.3 * smoothstep(0.3, 1.5, uPostT) * (1.0 - smoothstep(1.8, 4.4, p.y));
  float tw = a * 1.9 + age * 0.7 + (wob2.r - 0.55) * 3.0;
  vec2 c = vec2(cos(tw), sin(tw)) * R * 0.55 * smoothstep(0.1, 0.8, age);
  float d = min(length(q - c), length(q + c)) / (R * 0.71);
  rr = d;
  if (d > 1.9) return 0.0;
  vec3 nc = vec3(a * 0.44 - age * 0.05, q / R * 0.55);
  float n1 = trailN( nc * 0.45).r;
  float dens = 1.0 - d + (n1 - 0.62) * (2.2 + min(age, 6.0) * 0.42 + min(uPostT, 3.0) * 0.4) - min(age, 6.0) * 0.065 - min(uPostT, 4.0) * 0.01;
  dens += (trailN( vec3(a * 0.31 + 0.41, 0.17, 0.83)).g - 0.55) * 0.9 * smoothstep(0.12, 0.6, age);
  if (uPostT > 0.0){
    float strand = trailN( p * 0.47 + vec3(0.3, -uPostT * 0.02, 0.7)).g;
    dens -= smoothstep(0.4, 3.5, uPostT) * smoothstep(0.66, 0.36, strand) * 0.5;
  }
  if (fine){
    vec4 n2 = trailN( nc * 1.45 + vec3(0.0, age * 0.02, 0.0));
    float old = smoothstep(0.1, 0.62, age), young = smoothstep(0.07, 0.2, age) * smoothstep(1.5, 0.5, age);
    dens += (n2.r - 0.62) * mix(0.95, 0.6, old) + (n2.a - 0.45) * 0.3;
    dens += ((trailN(p * 0.62 + vec3(0.7, -uPostT * 0.01, 0.2)).g - 0.52) * 1.15 + (trailN(p * 1.55 + vec3(0.1, 0.4, 0.8)).g - 0.5) * 0.62) * old;
    if (young > 0.0){
      vec4 w1 = trailN(p * 1.05 + vec3(0.4, 0.9, 0.3)), w2 = trailN(p * 2.7 + (w1.rgb - 0.6) * 0.22);
      dens += ((w1.g - 0.52) * 1.5 + (w2.g - 0.5) * 0.95 + (w2.a - 0.48) * 0.35) * young;
    }
  }
  float rag = smoothstep(0.5, 2.4, uPostT), ni = 0.0;
  if (rag > 0.0){
    ni = trailN( p * 0.34 + vec3(0.0, -uPostT * 0.015, 0.0)).r;
    dens += (ni - 0.62) * 1.35 * rag;
  }
  float swallowed = 1.0 - smoothstep(0.02, 0.5, uPostT) * smoothstep(2.7, 1.2, length(p - vec3(0.0, 0.9, 0.0)) + (n1 - 0.6) * 1.3);
  float fu = smoothstep(0.6, 3.0, uPostT);
  dens -= smoothstep(0.6, 4.0, uPostT) * 0.07
        + (1.0 - smoothstep(0.7 + 1.6 * fu, 2.4 + 2.4 * fu, p.y + rag * (ni - 0.62) * 2.4)) * smoothstep(0.3, 1.6, uPostT) * 0.24;
  float low = smoothstep(1.3, 3.2, uPostT) * (1.0 - smoothstep(2.9, 5.1, p.y + (n1 - 0.6) * 1.8));
  float late = smoothstep(1.5, 5.0, uPostT);
  return smoothstep(0.06 + 0.17 * late, 0.27 + 0.25 * late, dens) * smoothstep(-0.02, 0.14, uHeadA - a + uPostT * 0.3) * swallowed * (1.0 - 0.96 * low);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float tScene = sceneDistance(uv);
  gE1 = normalize(cross(uDir, vec3(0.0, 1.0, 0.0)));
  gE2 = cross(gE1, uDir);
  vec3 head = uStart + uDir * uHeadA;
  vec3 col = vec3(0.0);
  float T = 1.0;
  float maxAge = uHeadA / uSpeed + uPostT;
  float Rb = trailR(maxAge) * 1.7 + min(maxAge, 2.4) * 0.6 + maxAge * 0.08 + 0.25 + 0.24 * uPostT + 0.45 * smoothstep(1.1, 2.8, uPostT);
  vec3 oc = ro - uStart;
  float b1 = dot(rd, uDir), b2 = dot(oc, uDir);
  vec3 dp = rd - uDir * b1, op = oc - uDir * b2;
  float A = dot(dp, dp), B = dot(op, dp), C = dot(op, op) - Rb * Rb;
  float disc = B * B - A * C;
  if (disc > 0.0 && A > 1e-6){
    float sdisc = sqrt(disc);
    float t0 = (-B - sdisc) / A, t1 = (-B + sdisc) / A;
    if (abs(b1) > 1e-5){
      float ta = (-0.5 - b2) / b1, tb = (uHeadA + 0.15 - b2) / b1;
      t0 = max(t0, min(ta, tb));
      t1 = min(t1, max(ta, tb));
    }
    t0 = max(t0, 0.0);
    t1 = min(t1, tScene);
    if (t1 > t0){
      bool rec = uFxStrata.z > 1.5;
      float ds = max((t1 - t0) / (rec ? 150.0 : 72.0), rec ? 0.017 : 0.035);
      float t = t0 + ds * fxStratum(gl_FragCoord.xy, uFrame);
      float sunT = -1.0, skyT = 1.0;
      for (int i = 0; i < 150; i++){
        if (t >= t1 || T < 0.012) break;
        vec3 p = ro + rd * t;
        float age, rr;
        float dens = trailDens(p, true, age, rr);
        if (dens > 0.003){
          float R = trailR(age);
          float sigma = dens * 9.0 / (1.0 + age * 0.7) * mix(1.0, 0.72, smoothstep(0.0, 4.0, uPostT));
          if (rec || sunT < 0.0 || T * (1.0 - exp(-sigma * ds)) > 0.012){
            float ag2, rr2;
            float s1 = trailDens(p + uSunDir * R * 0.28, true, ag2, rr2);
            float s2 = trailDens(p + uSunDir * R * 0.75, false, ag2, rr2);
            float od = (s1 * 0.34 + s2 * 0.55) * R * 11.0 / (1.0 + age * 0.5) * mix(1.0, 0.6, smoothstep(0.0, 4.0, uPostT));
            sunT = exp(-od) + 0.2 * exp(-od * 0.2);
            vec3 up = vec3(-0.18, 0.95, 0.25);
            float u1 = trailDens(p + up * R * 0.22, true, ag2, rr2), u2 = trailDens(p + up * R * 0.7, false, ag2, rr2);
            skyT = exp(-(u1 * 0.3 + u2 * 0.6) * R * 5.5 / (1.0 + age * 0.4));
          }
          float mu = dot(rd, uSunDir);
          float phase = 0.85 + 0.9 * pow(saturate(mu * 0.5 + 0.5), 4.0);
          vec3 alb = mix(vec3(0.15, 0.115, 0.095), vec3(0.5, 0.455, 0.41), smoothstep(0.08, 0.9, age));
          alb *= 1.0 - 0.26 * smoothstep(2.0, 6.0, age);
          alb = mix(alb, vec3(0.37, 0.31, 0.255), smoothstep(0.3, 4.0, uPostT));
          alb = mix(alb, vec3(0.235, 0.18, 0.135), smoothstep(4.8, 2.0, p.y) * smoothstep(0.6, 2.0, uPostT));
          alb = mix(alb, vec3(0.07, 0.05, 0.04), smoothstep(1.6, 0.6, length(p)) * smoothstep(0.0, 0.3, uPostT));
          vec3 rel = p - uStart;
          float a = dot(rel, uDir);
          vec3 light = uSunCol * sunT * phase * 0.6 * mix(1.0, 0.85, smoothstep(0.0, 1.1, uPostT)) + vec3(0.26, 0.36, 0.5) * (0.3 + 0.95 * skyT) + vec3(0.085, 0.075, 0.05) * (1.0 - 0.5 * skyT);
          light += vec3(3.4, 1.45, 0.5) * exp(-age * 4.6) + uBoom * 0.1;
          if (uPostT > 0.0) light += vec3(3.2, 1.2, 0.3) * sunT * exp(-uPostT * 1.6) / (1.0 + 0.9 * dot(p - vec3(0.0, 0.9, 0.0), p - vec3(0.0, 0.9, 0.0)));
          vec3 L = alb * light;
          float hot = exp(-age * 3.0);
          if (hot > 0.003){
            vec2 q = vec2(dot(rel, gE1), dot(rel, gE2)) / trailR(age);
            float fl = textureLod(uNoise, vec3((a - uTime * 0.4) * 0.55, q * 0.34 + uTime * 0.21), 0.0).a;
            float fl2 = textureLod(uNoise, vec3((a - uTime * 0.4) * 0.21, q * 0.6 - uTime * 0.13), 0.0).g;
            float fl3 = textureLod(uNoise, vec3(a * 1.7 - uTime * 2.0, q * 0.9 + uTime * 0.3) * 0.5, 0.0).r;
            float flame = smoothstep(0.3, 0.8, fl * 0.5 + fl2 * 0.45 + (fl3 - 0.6) * 0.7);
            float K = saturate(hot * (0.16 + 1.62 * flame) * (1.3 - rr * 0.72));
            K = max(K, 0.48 * smoothstep(0.2, 0.05, age) * (1.0 - smoothstep(0.8, 1.6, rr)));
            L *= 1.0 - 0.82 * saturate(hot * 1.6) * smoothstep(0.12, 0.5, age);
            L += vec3(1.0, 0.34, 0.07) * 1.25 * smoothstep(0.45, 0.08, age) * smoothstep(0.35, 1.3, rr);
            L += blackbodyColor(1100.0 + 2150.0 * K) * (K * K * K * 14.0 + K * K * 2.5);
          }
          L += vec3(1.0, 0.3, 0.07) * exp(-age * 2.9) * smoothstep(0.8, 0.15, rr) * 0.85;
          float tr = exp(-sigma * ds);
          col += T * (1.0 - tr) * L;
          T *= tr;
        }
        t += ds;
      }
    }
  }
  if (uHeadI > 0.0){
    vec3 ocf = ro - (head - uDir * 0.8);
    float bf = dot(ocf, rd), cf = dot(ocf, ocf) - 1.6 * 1.6;
    float hf = bf * bf - cf;
    if (hf > 0.0){
      hf = sqrt(hf);
      float t0 = max(-bf - hf, 0.0), t1 = min(-bf + hf, tScene + 0.3);
      if (t1 > t0){
        float ds = (t1 - t0) / 48.0;
        float t = t0 + ds * fxStratum(gl_FragCoord.xy + 17.0, uFrame);
        vec3 fire = vec3(0.0);
        float Tf = 1.0;
        for (int i = 0; i < 48; i++, t += ds){
          vec3 rel = ro + rd * t - head;
          float h = -dot(rel, uDir);
          if (h < -0.8 || h > 2.7) continue;
          vec3 lat = rel + uDir * h;
          float l = length(lat);
          float R = h < 0.1 ? sqrt(max(0.21 - sq(h - 0.1) * 0.3, 0.0)) : 0.46 + 0.06 * h;
          if (l > R * 2.3) continue;
          vec3 q = vec3(h * 1.25 - uTime * 11.0, dot(lat, gE1) * 2.7, dot(lat, gE2) * 2.7);
          float n1 = textureLod(uNoise, q * 0.14, 0.0).a;
          float n2 = textureLod(uNoise, q * vec3(0.16, 0.4, 0.4) + 0.37, 0.0).r;
          float rag = mix(0.42, 1.0, smoothstep(-0.5, 0.6, h));
          float d = 1.0 - l / max(R, 1e-3) + ((n1 - 0.48) * 2.0 + (n2 - 0.62) * 1.7) * (0.3 + rag);
          float nose = smoothstep(-0.75, 0.05, h);
          float dens = smoothstep(0.0, 0.55, d) * smoothstep(2.7, 0.5, h) * mix(0.36, 1.0, nose);
          float core = exp(-sq(l / (0.1 + 0.06 * clamp(h, 0.0, 1.0)))) * smoothstep(-0.4, -0.06, h) * exp(-max(h, 0.0) * 2.2);
          fire += Tf * vec3(1.0, 0.89, 0.72) * core * (0.8 + 0.5 * n1) * 30.0 * ds;
          if (dens <= 0.001) continue;
          float K = saturate(dens * exp(-max(h, 0.0) * 1.15) * (1.02 - 0.45 * l / max(R, 1e-3)));
          fire += Tf * blackbodyColor(1050.0 + 2000.0 * K) * (K * K * K * 7.0 + K * K * 2.0 + K * 0.45) * ds * 1.05 * mix(0.3, 1.0, nose);
          Tf *= exp(-dens * 1.7 * ds);
        }
        float cover = mix(1.0, Tf, 0.14);
        col = col * cover + fire * uHeadI;
        T *= cover;
      }
    }
    vec3 hc = head - ro;
    float th = dot(hc, rd);
    if (th > 0.0 && th < tScene + 0.6){
      float dh = length(hc - rd * th);
      float flick = 0.85 + 0.3 * textureLod(uNoise, vec3(uTime * 1.7, 0.2, 0.4), 0.0).a;
      col += vec3(1.0, 0.54, 0.2) * (0.0022 / (dh * dh + 0.03) + 0.0075 / (dh + 0.12)) * exp(-dh * 1.6) * uHeadI * flick;
    }
  }
  o = vec4(col, 1.0 - T);
}`;

  const HAZE = `
#include <noise>
uniform sampler2D uAux;
uniform vec2 uViewport;
uniform float uTime, uStrength;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float heat = textureLod(uAux, uv, 0.0).g;
  float k = smoothstep(0.05, 1.2, heat) * uStrength;
  vec2 q = uv * vec2(uViewport.x / uViewport.y, 1.0) * 34.0 + vec2(0.0, -uTime * 6.0);
  vec2 n = vec2(vnoise2(q) - 0.5, vnoise2(q + 31.0) - 0.5) + 0.5 * vec2(vnoise2(q * 2.3 + 5.0) - 0.5, vnoise2(q * 2.3 + 77.0) - 0.5);
  o = vec4(n * k * 0.0035, 0.0, 0.0);
}`;

  const FLASH = `
#include <common>
#include <noise>
#include <scenedepth>
uniform float uI;
uniform vec3 uCentre;
out vec4 o;
void main(){
  vec3 rd = rayDir(gl_FragCoord.xy);
  vec3 oc = uCentre - uCamPos;
  float tc = max(dot(oc, rd), 0.0);
  vec3 q = oc - rd * tc;
  float torn = 0.45 + 1.15 * vnoise(q * 2.3 + 3.0);
  float d2 = dot(q, q) * torn * torn;
  float core = 0.1 / (d2 * 8.5 + 0.1);
  float wide = 0.002 / (d2 * 0.6 + 1.0);
  float heart = 0.012 / (d2 * 40.0 + 0.012);
  float seen = smoothstep(-1.0, 0.4, sceneDistance(gl_FragCoord.xy / uViewport) - tc);
  o = vec4((vec3(1.0, 0.66, 0.34) * (core + wide) + vec3(1.0, 0.94, 0.82) * heart * 3.0) * uI * seen, 0.0);
}`;

  const CURT_X0 = 0.55, CURT_K = 1.05, CURT_N = 256;

  function curtainTable(fingers) {
    const rnd = FX.rng(9173);
    const periodic = (n) => {
      const v = Array.from({ length: n }, rnd);
      return (u) => {
        const x = (((u % 1) + 1) % 1) * n, i = Math.floor(x) % n, f = x - Math.floor(x), k = f * f * (3 - 2 * f);
        return v[i] * (1 - k) + v[(i + 1) % n] * k;
      };
    };
    const a1 = periodic(9), a2 = periodic(23), a3 = periodic(61), v1 = periodic(13), v2 = periodic(37), e1 = periodic(11), ph = periodic(17);
    const drAz = Math.atan2(DR[1], DR[0]);
    const tab = new Float32Array(CURT_N * 4);
    for (let i = 0; i < CURT_N; i++) {
      const u = (i + 0.5) / CURT_N, az = (u - 0.5) * Math.PI * 2;
      const down = 0.5 + 0.5 * Math.cos(az - drAz);
      const n = a1(u) * 0.55 + a2(u) * 0.3 + a3(u) * 0.15;
      let mass = sat((n - 0.4) * 2.8) * (0.4 + 0.75 * down) * smoothstep(0.02, 0.3, down);
      let vmax = (3.2 + 2.6 * down + 3.0 * v1(u) + 1.6 * v2(u)) * 1.35;
      let ang = 50 + 14 * (e1(u) - 0.5) - 5 * down;
      for (const q of fingers) {
        let d = Math.abs(wrapAng(az - q.az));
        const w = q.long ? 0.045 : 0.035;
        if (d > w * 3) continue;
        const b = Math.exp(-(d / w) * (d / w)) * smoothstep(0.0, 0.25, down);
        mass = Math.max(mass, b * (q.long ? 0.95 : 0.55));
        vmax = lerp(vmax, q.long ? 8.6 + 2.6 * q.seed : Math.max(vmax, q.v), b);
      }
      tab.set([mass, vmax, Math.tan((ang * Math.PI) / 180), ph(u)], i * 4);
    }
    return tab;
  }

  const CURTAIN_COMP_FS = `
uniform sampler2D uTex;
uniform vec2 uViewport;
out vec4 o;
void main(){ o = textureLod(uTex, gl_FragCoord.xy / uViewport, 0.0); }`;

  const CURTAIN_FS = `
#include <common>
#include <color>
#include <camera>
#include <scenedepth>
#include <strata>
uniform sampler2D uCurt;
uniform highp sampler3D uNoise;
uniform sampler2D uVolC, uVolA;
uniform vec4 uArc;
uniform vec2 uCentre;
uniform vec3 uSunDir, uSunCol, uSkyAmb;
uniform vec3 uFireP, uFireC;
uniform float uHot;
uniform float uFrame;
out vec4 o;
#define X0 ${CURT_X0.toFixed(3)}
#define DROOP 0.062
#define CURT_V 1.250
#define CURT_A 1.200

vec4 sector(vec2 rel){ return textureLod(uCurt, vec2(atan(rel.y, rel.x) / TAU + 0.5, 0.5), 0.0); }

float sheetY(float x, float tanB){ return x * tanB - uArc.y - DROOP * x * x * uArc.x; }

float curtain(vec3 p, out vec3 kind){
  kind = vec3(0.0);
  if (p.y < -0.05) return 0.0;
  vec2 rel = p.xz - uCentre;
  float r = length(rel);
  if (r < X0) return 0.0;
  vec2 ra = rel / r;
  float vb = (r - X0) * 1.56 / max(uArc.x, 1e-3);
  float bendR = (textureLod(uNoise, vec3(ra * 0.75, vb * 0.04 + 0.45), 0.0).b - 0.5) * 0.55
              + (textureLod(uNoise, vec3(ra * 1.4, vb * 0.07 + 0.9), 0.0).b - 0.5) * 0.14;
  float endOn = smoothstep(0.6, 0.9, abs(ra.y));
  if (endOn > 0.0) bendR = mix(bendR, (textureLod(uNoise, vec3(ra * 0.9, vb * 0.075 + 0.5), 0.0).g - 0.55) * 0.5
                                    + (textureLod(uNoise, vec3(ra * 2.3, vb * 0.19 + 1.1), 0.0).r - 0.6) * 0.18, endOn);
  rel = mat2(cos(bendR), sin(bendR), -sin(bendR), cos(bendR)) * rel;
  vec4 tab = sector(rel);
  if (tab.x <= 0.004) return 0.0;
  vec2 c = rel / r;
  float x = r - X0;
  float slope = tab.z - 2.0 * DROOP * x * uArc.x;
  float cosN = inversesqrt(1.0 + slope * slope);
  float v = x * sqrt(1.0 + tab.z * tab.z) / max(uArc.x, 1e-3);
  if (v > tab.y * CURT_V * 1.3) return 0.0;
  float d = (p.y - sheetY(x, tab.z)) * cosN;
  float sig = 0.045 + 0.018 * v * uArc.x + 0.02 * uArc.z;
  float ragged = 0.3 + 0.13 * v * uArc.x;
  if (abs(d) > sig * 2.0 + ragged * 1.5) return 0.0;
  float dm = d * 0.55 / ragged;
  vec4 a = textureLod(uNoise, vec3(c * 0.37, v * 0.07) + tab.w * 0.7, 0.0);
  vec4 b = textureLod(uNoise, vec3(c * 1.55, v * 0.13 + dm * 0.2), 0.0);
  vec4 e = textureLod(uNoise, vec3(c * (0.9 + v * 0.16), v * 0.110 + dm * 0.9), 0.0);
  d += clamp((a.b - 0.5) * ragged * 2.6 + (e.r - 0.5) * ragged * 1.9, -1.5 * ragged, 1.5 * ragged);
  float shell = exp(-sq(d / sig));
  if (shell < 0.02) return 0.0;
  float top = tab.y * CURT_V * (0.7 + 0.6 * b.b);
  float w = smoothstep(0.3, 1.1, v) * smoothstep(top, top * 0.42, v) * 2.2 / (1.0 + 0.25 * v);
  float jets = smoothstep(0.52, 0.74, b.b * 0.7 + e.a * 0.4);
  float sheet = smoothstep(0.46, 0.68, a.r * 0.6 + e.r * 0.5);
  float clod = smoothstep(0.58, 0.76, e.a * 0.7 + e.g * 0.45);
  float breakup = smoothstep(0.2, 0.75, e.r + e.a * 0.5 - 0.25);
  kind = vec3(v, d, clod);
  float dens = tab.x * w * shell * (sheet * (0.25 + 1.5 * jets) + 0.60 * clod * (0.3 + jets)) * (0.25 + 0.75 * breakup);
  return dens * CURT_A * uArc.w * (0.5 / (sig + 0.035)) * smoothstep(-0.02, 0.1, p.y);
}

float sheetDist(vec3 p, out float bound){
  vec2 rel = p.xz - uCentre;
  float x = max(length(rel) - X0, 0.0);
  float tanB = sector(rel).z;
  float slope = tanB - 2.0 * DROOP * x * uArc.x;
  float v = x * sqrt(1.0 + tanB * tanB) / max(uArc.x, 1e-3);
  bound = (0.045 + 0.018 * v * uArc.x + 0.02 * uArc.z) * 2.0 + (0.3 + 0.13 * v * uArc.x) * 1.5;
  return (p.y - sheetY(x, tanB)) * inversesqrt(1.0 + slope * slope);
}

void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  o = vec4(0.0);
  float tMax = sceneDistance(uv);
  float reach = X0 + 0.68 * 16.5 * CURT_V * uArc.x;
  vec3 oc = ro - vec3(uCentre.x, 1.6, uCentre.y);
  float bb = dot(oc, rd), cc = dot(oc, oc) - sq(max(reach, 3.6));
  float disc = bb * bb - cc;
  if (disc < 0.0) return;
  float tEnd = min(sqrt(disc) - bb, tMax);
  if (rd.y < -1e-3) tEnd = min(tEnd, (-0.05 - ro.y) / rd.y);
  float t = max(-bb - sqrt(disc), 0.0);

  float jit = fxStratum(gl_FragCoord.xy, 3.0 + uFrame);
  float mu = dot(rd, uSunDir);
  float g = 0.55;
  float phase = 0.7 + 0.22 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
  float gasD = textureLod(uVolA, uv, 0.0).r, gasT = textureLod(uVolC, uv, 0.0).a;
  vec3 col = vec3(0.0);
  float T = 1.0, alpha = 0.0, sunT = -1.0;
  bool within = false;
  for (int i = 0; i < 128; i++){
    if (t > tEnd || T < 0.02) break;
    vec3 p = ro + rd * t;
    float bound, off = abs(sheetDist(p, bound)) - bound;
    if (off > 0.0){ t += max(off * 0.7, 0.08); within = false; continue; }
    float ds = max(0.05, bound * 0.055);
    if (!within){ within = true; t += jit * ds; continue; }
    vec3 kind;
    float dens = curtain(p, kind);
    if (dens >= 0.01){
        float tr = exp(-dens * ds * 9.0);
        if (sunT < 0.0 || T * (1.0 - tr) > 0.004){
          vec3 k1, k2;
          float od = curtain(p + uSunDir * 0.12, k1) * 0.9 + curtain(p + uSunDir * 0.42, k2) * 2.0;
          sunT = exp(-od) + 0.22 * exp(-od * 0.18);
        }
        float fine = smoothstep(1.5, 7.0, kind.x);
        vec3 alb = mix(vec3(0.047, 0.036, 0.028), vec3(0.108, 0.088, 0.069), fine);
        alb = mix(alb, vec3(0.022, 0.016, 0.012), kind.z * 0.45) * 1.20;
        vec3 toF = uFireP - p;
        float d2 = dot(toF, toF);
        float inner = smoothstep(-0.12, 0.16, kind.y);
        vec3 lit = alb * (uSunCol * phase * sunT * 0.8 + uSkyAmb * (1.0 + 0.6 * saturate(p.y * 0.5))
                          + uFireC * (0.03 + 0.22 * inner) / (1.0 + 0.6 * d2));
        lit += blackbodyColor(1500.0 + 500.0 * kind.z) * uHot * kind.z * saturate(1.4 - kind.x * 0.18) * (0.3 + 1.7 * inner);
        float vis = mix(1.0, gasT, smoothstep(gasD - 0.25, gasD + 0.35, t));
        col += T * (1.0 - tr) * lit * vis;
        alpha += T * (1.0 - tr) * vis;
        T *= tr;
    }
    t += ds;
  }
  o = vec4(col, alpha);
}`;

  const SOURCE = `
uniform float uHit;
uniform vec4 uRockP[${FED}];
uniform vec4 uRockQ[${FED}];
${TONGUE}
vec2 stemKink(float y, float ti, float capH){
  return vec2(gnoise(vec3(y * 0.95 - ti * 0.55, 3.0, 11.0)), gnoise(vec3(y * 0.95 - ti * 0.55, 17.0, 5.0))) * 0.55
       * smoothstep(0.5, 1.6, y) * (1.0 - 0.6 * smoothstep(3.0, 4.6, ti) * smoothstep(capH - 2.0, capH - 0.4, y));
}
float softReach(float R, vec2 dir, float n){
  float L = 5.6 + 0.35 * gnoise(vec3(dir * 2.3, 4.0)) + 0.1 * n, k = 4.6;
  return R > k ? k + (L - k) * tanh((R - k) / (L - k)) : R;
}
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  float ti = uHit;
  if (ti < 0.0) return;
  float r = length(p.xz);
  vec2 rad = r > 1e-3 ? p.xz / r : vec2(1.0, 0.0);
  float n1 = gnoise(p * 2.3 + vec3(3.1, 1.7, 9.2));
  float n2 = gnoise(p * 2.3 + vec3(17.7, 4.4, 2.6));
  float n3 = gnoise(p * 6.0 + 41.3);
  vec2 tg = tongue(rad, r);
  float capH = 1.0 + 4.2 * (1.0 - exp(-ti * 0.56));
  float capV = 4.2 * 0.56 * exp(-ti * 0.56);
  float capR = 0.7 + 1.45 * (1.0 - exp(-ti * 0.75)) + 0.1 * max(ti - 2.0, 0.0);
  float drift = 0.27 * min(max(ti - 0.8, 0.0), 4.5) * (1.0 - 0.3 * smoothstep(3.0, 5.0, ti));
  vec2 axisP = p.xz - vec2(drift * smoothstep(0.5, capH, p.y), 0.0);
  float rc = length(axisP);
  vec2 radc = rc > 1e-3 ? axisP / rc : vec2(1.0, 0.0);
  float lop = 1.0 + 0.3 * dot(radc, vec2(0.825, 0.565)) + 0.3 * gnoise(vec3(radc * 1.7, 13.0 + ti * 0.2));
  float capHt = capH + 0.35 * dot(radc, vec2(-0.88, 0.47)) * smoothstep(0.7, 2.4, ti) * smoothstep(0.3, 1.2, rc)
              + 0.5 * smoothstep(1.6, 3.0, ti) * exp(-sq(rc / max(0.8 * capR, 0.1)))
              - 0.45 * smoothstep(0.35, 1.15, rc / capR) * smoothstep(1.7, 3.2, ti);

  if (ti < 1.2){
    vec2 dr = vec2(${DR[0].toFixed(5)}, ${DR[1].toFixed(5)});
    float grow = 0.12 + 2.05 * pow(min(ti / 0.6, 1.0), 0.45) + 0.3 * smoothstep(0.45, 1.2, ti);
    float Rf = grow * (1.0 + 0.3 * (tg.y - 0.5) * smoothstep(1.4, 0.2, p.y));
    float al = dot(p.xz, dr) - 0.2 * Rf, ac = dot(p.xz, vec2(-dr.y, dr.x));
    vec3 q = vec3(al / 1.22, (p.y - 0.1) * 1.16, ac * 1.04);
    float ql = length(q);
    if (ql < Rf * 1.8){
      vec3 un = q / max(Rf, 0.05);
      vec3 out3 = q / max(ql, 1e-3);
      float jet = smoothstep(-0.12, 0.42, gnoise(out3 * 2.3 + vec3(5.0, 1.0, 8.0)));
      float big = gnoise(un * 2.1 + vec3(2.0, -ti * 0.9, 5.0));
      float mid = gnoise(un * 4.7 + vec3(7.0, -ti * 2.2, 1.0));
      float d = ql - Rf * (0.68 + 0.42 * jet + 0.45 * big + 0.24 * mid);
      float m = smoothstep(0.1, -0.1, d);
      if (m > 0.0){
        float cell = gnoise(un * 3.4 - out3 * ti * 1.6 + 11.0) + 0.55 * gnoise(p * 4.5 + vec3(0.0, -t * 3.0, 0.0));
        float heart = smoothstep(1.05, 0.25, ql / Rf + 0.25 * mid);
        float young = 1.0 - smoothstep(0.55, 1.2, ti);
        float white = 1.0 - smoothstep(0.1, 0.42, ti);
        float hot = smoothstep(-0.3, 0.3, cell + 0.7 * heart - 0.42);
        float born = smoothstep(0.004, 0.05, ti);
        float u01 = ql / max(Rf * (0.68 + 0.42 * jet + 0.45 * big + 0.24 * mid), 0.05);
        float early = 1.0 - smoothstep(0.14, 0.5, ti);
        float glow = mix(4.2, 1.7, smoothstep(0.25, 0.95, u01)) * (1.0 + 0.28 * clamp(cell, -0.7, 0.7));
        float temp = mix(0.35 + (1.9 + 2.1 * white) * hot + 1.3 * heart * hot, glow, early);
        s.x = max(s.x, temp * m * young * born);
        s.w = max(s.w, (0.9 + 1.3 * white) * heart * mix(hot, 0.7 + 0.3 * hot, early) * m * young * born);
        s.z = max(s.z, mix(mix(1.25, 0.3, hot * max(heart, 0.4)), mix(0.55, 1.25, smoothstep(0.45, 1.0, u01)), early) * m);
        if (ti < 0.2){
          vec3 dir = normalize(p + vec3(dr.x * 0.55, 0.7, dr.y * 0.55) + 0.65 * vec3(n1, n2, n3));
          float push = 0.55 + 0.9 * smoothstep(-0.3, 0.4, gnoise(p * 5.0 + 9.0));
          addVel += dir * (2.6 + 6.5 * jet + 3.0 * n2) * push * m * dt / 0.14;
          expand += 0.9 * push * m;
        }
      }
    }
  }
  if (ti < 0.8){
    float born = smoothstep(0.0, 0.12, ti);
    vec2 sway = vec2(0.34, -0.24) * smoothstep(0.2, 0.7, ti);
    float d = length((p - vec3(sway.x, 0.15 + 0.35 * born + ti * 2.6, sway.y)) * vec3(1.0, 1.3, 1.0)) - (0.1 + 0.45 * born + 0.5 * ti + (0.55 * n2 + 0.3 * n3) * born);
    float m = smoothstep(0.12, -0.12, d);
    if (m > 0.0){
      float clump = smoothstep(-0.3, 0.4, gnoise(p * 3.1 + 23.0));
      float patchy = mix(1.0, 1.5 * smoothstep(-0.02, 0.34, gnoise(p * 4.1 + vec3(61.0, -t * 2.0, 0.0))), smoothstep(0.28, 0.5, ti));
      s.x = max(s.x, mix(mix(0.25, 2.6, clump * clump), 1.5 + 0.8 * clump, 1.0 - smoothstep(0.14, 0.45, ti)) * m * (1.0 - 0.8 * ti) * patchy);
      s.z = max(s.z, mix(1.7, 0.4, clump) * m);
      addVel.y += (5.2 - vel.y) * min(1.0, 5.0 * dt) * m;
      addVel.xz += rad * 1.4 * m * dt;
    }
  }
  if (ti < 6.8){
    float k = max(1.0 - smoothstep(3.4, 5.6, ti), 0.4);
    float core = smoothstep(0.76, 0.26, r + 0.3 * n2) * smoothstep(0.7, 0.0, p.y);
    if (core > 0.001){
      float puff = smoothstep(-0.4, 0.4, gnoise(p * 3.6 + vec3(0.0, -t * 4.5, 0.0)));
      s.x = max(s.x, mix(2.8, 1.0, smoothstep(0.1, 2.0, ti)) * core * puff);
      s.z += 5.0 * core * puff * k * dt * mix(1.0, 0.65, smoothstep(2.5, 4.0, ti));
      addVel.y += 6.0 * core * k * dt;
    }
    vec2 kink = stemKink(p.y, ti, capH);
    vec2 off = axisP - kink;
    float girth = (1.0 + 0.5 * gnoise(vec3(p.y * 1.1 - ti * 0.7, 7.0, 2.0))) * (1.0 + 0.6 * smoothstep(capH - 1.8, capH - 0.5, p.y) * smoothstep(3.0, 4.5, ti));
    float ol = length(off);
    float stem = smoothstep(0.52 * girth, 0.16 * girth, ol + 0.18 * n1) * smoothstep(capH, capH - 1.2, p.y) * step(0.25, p.y);
    if (stem > 0.001){
      float up = mix(4.4, 1.9, smoothstep(0.3, 3.0, ti));
      addVel.y += (up - vel.y) * min(1.0, 3.0 * dt) * stem * k;
      addVel.xz -= off / max(ol, 1e-3) * (0.6 + 1.2 * ol) * stem * dt * 3.5;
      float ember = smoothstep(0.05, 0.45, n2) * smoothstep(3.6, 1.4, p.y) * smoothstep(4.4, 1.2, ti)
                  * smoothstep(0.07, 0.3, ol) * smoothstep(-0.1, 0.35, gnoise(vec3(off * 4.0, p.y * 1.3 - ti * 1.6)));
      s.x = max(s.x, stem * min(s.z, 1.0) * (0.2 + 1.7 * ember));
    }
    float pinch = smoothstep(0.35, 0.8, rc) * smoothstep(2.2, 1.3, rc) * smoothstep(capH - 0.7, capH - 1.7, p.y) * smoothstep(0.6, 1.2, p.y);
    addVel.xz -= radc * 2.2 * pinch * k * smoothstep(0.5, 1.2, ti) * (1.0 - smoothstep(3.0, 4.5, ti)) * dt;
  }
  if (ti > 0.2 && ti < 6.5){
    vec2 d = vec2(rc - capR, p.y - capHt - 0.22 * (lop - 1.0));
    float dd = length(d);
    float life = 1.0 - smoothstep(4.5, 6.6, ti);
    if (dd < 1.7){
      vec2 tv = vec2(d.y, -d.x) / max(dd, 0.05) * min(dd / 0.3, 1.0);
      float m = exp(-dd * dd / 0.45);
      float str = 8.2 * exp(-ti * 0.25) * m * (1.0 + 0.6 * n1) * life * lop;
      addVel += vec3(radc.x * tv.x, tv.y, radc.y * tv.x) * str * dt;
      if (ti < 2.0 && dd < 0.5) s.z += 2.2 * (1.0 - dd / 0.5) * smoothstep(-0.25, 0.45, n2) * dt * (2.0 - ti) * 0.7 * lop;
    }
    float mm = exp(-dd * dd / 0.7) * smoothstep(0.35, 0.7, ti) * (1.0 - smoothstep(2.4, 3.4, ti));
    if (mm > 0.02){
      vec3 e = p * 2.6 + vec3(0.0, -ti * 1.9, ti * 1.1);
      addVel += vec3(gnoise(e), gnoise(e + vec3(19.1, 7.7, 3.3)), gnoise(e + vec3(5.5, 31.2, 11.8))) * 6.50 * mm * dt;
    }
    float tw = smoothstep(0.20, 0.45, ti) * (1.0 - smoothstep(1.7, 2.4, ti)) * smoothstep(1.9, 1.3, abs(p.y - capH)) * smoothstep(capR + 1.2, capR + 0.6, rc);
    if (tw > 0.01){
      float band = gnoise(vec3(p.y * 2.2 - ti * 2.4, ti * 0.7, 7.3)), band2 = gnoise(vec3(p.y * 2.6 - ti * 2.8 + 11.0, ti * 0.7, 2.9));
      addVel.xz += (vec2(-radc.y, radc.x) * band + radc * band2 * 0.6) * 5.0 * tw * dt;
    }
    float mb = exp(-dd * dd / 0.9) * smoothstep(0.15, 0.40, ti) * (1.0 - smoothstep(1.8, 2.6, ti));
    if (mb > 0.02){
      vec3 e2 = p * 1.25 + vec3(0.0, -ti * 1.4, ti * 0.6);
      addVel += vec3(gnoise(e2 + 3.7), gnoise(e2 + vec3(9.1, 17.3, 5.5)), gnoise(e2 + vec3(1.3, 8.8, 21.4))) * 5.00 * mb * dt;
    }
    float body = smoothstep(capR + 0.75, capR, rc) * exp(-sq((p.y - capHt) / 0.75));
    if (body > 0.01) addVel.y += (capV - vel.y) * min(1.0, 2.2 * dt) * body * life;
    float disc = smoothstep(capR + 1.3, capR + 0.4, rc) * smoothstep(1.9, 0.9, abs(p.y - capHt));
    addVel.y -= (p.y - capHt) * (p.y > capHt ? 0.45 : 0.75) * disc * smoothstep(1.0, 2.0, ti) * life * dt;
  }
  if (ti > 2.8 && p.y > capH - 1.0){
    float out_ = smoothstep(2.8, 3.8, ti) * smoothstep(0.02, 0.15, s.z) * exp(-sq((p.y - capHt) / 0.9)) * smoothstep(capR * 0.4, capR, rc);
    if (out_ > 0.01) addVel.xz += radc * max(0.2 - dot(vel.xz, radc), 0.0) * min(1.0, 1.5 * dt) * out_;
  }
  if (ti > 0.8 && p.y > 1.7){
    float shear = smoothstep(1.7, 4.6, p.y) * smoothstep(0.02, 0.15, s.z);
    addVel.x += (0.27 * (0.8 + 0.45 * smoothstep(3.6, 6.2, p.y)) - vel.x) * min(1.0, 0.7 * dt) * shear;
  }
  if (ti > 3.6 && p.y > capH - 1.1){
    float anv = smoothstep(3.6, 4.8, ti) * smoothstep(capH - 1.1, capH - 0.3, p.y) * smoothstep(0.02, 0.15, s.z)
              * (1.0 - 0.65 * smoothstep(4.65, 5.3, ti));
    addVel.x += (0.27 * (1.1 + 0.45 * smoothstep(capH - 0.6, capH + 0.8, p.y)) - vel.x) * min(1.0, 0.7 * dt) * anv;
    addVel.y -= (p.y - capHt - 0.1) * 0.25 * anv * dt;
  }
  if (ti > 3.8 && p.y > capH - 1.4){
    addVel.y -= max(vel.y - 0.1, 0.0) * min(1.0, 2.0 * dt) * smoothstep(3.8, 4.6, ti);
  }
  if (ti > 3.0 && p.y > capH - 1.2){
    float cw = smoothstep(3.0, 3.8, ti) * smoothstep(0.02, 0.15, s.z) * exp(-sq((p.y - capHt) / 0.9));
    if (cw > 0.01){
      vec3 e3 = p * 2.1 + vec3(0.0, -ti * 0.7, ti * 0.45);
      float amp = 1.8 - 0.6 * smoothstep(4.3, 5.3, ti);
      addVel += vec3(gnoise(e3 + 1.3), gnoise(e3 + vec3(13.1, 4.7, 8.3)), gnoise(e3 + vec3(2.5, 21.2, 6.8))) * amp * cw * dt;
    }
  }
  float settled = smoothstep(4.65, 5.3, ti);
  if (ti > 2.6 && p.y > capHt + 1.25) s.z *= exp(-1.2 * smoothstep(capHt + 1.25, capHt + 1.8, p.y) * dt * (1.0 - settled));
  if (settled > 0.0 && p.y > capH - 1.1) s.z *= exp(0.26 * settled * smoothstep(0.04, 0.16, s.z) * smoothstep(0.7, 0.25, s.z) * dt);
  if (ti > 2.2){
    float dripH = min(capH, capHt);
    float drip = smoothstep(2.2, 3.0, ti) * smoothstep(0.75, 1.05, rc) * smoothstep(dripH - 0.8, dripH - 1.2, p.y) * smoothstep(1.4, 1.9, p.y);
    s.z *= exp(-2.2 * drip * dt);
  }
  if (ti > 1.6 && p.y > capH + 0.8){
    addVel.y -= max(vel.y - capV - 0.3, 0.0) * min(1.0, 8.0 * dt) * smoothstep(capH + 0.8, capH + 1.4, p.y);
  }
  if (ti > 1.9 && ti < 4.2 && p.y > capH - 1.2){
    float lobe = gnoise(vec3(axisP.x * 1.95, (p.y - capH) * 1.75 + ti * 0.25, axisP.y * 1.95) + 57.0);
    s.z *= exp(-0.35 * smoothstep(-0.02, -0.3, lobe) * smoothstep(0.35, 1.1, rc) * dt);
  }
  if (ti > 0.03 && ti < 3.2){
    float R = softReach(surgeR(ti) * tg.x * (1.0 + 0.08 * n1 + 0.17 * gnoise(vec3(rad * 4.6, 2.0)) + 0.09 * gnoise(vec3(rad * 11.0, 9.0))), rad, n1);
    float str = tg.y;
    float top = 0.1 + 1.05 * str * str * smoothstep(-0.25, 0.45, gnoise(vec3(rad * 5.0, ti * 0.4 + r * 0.5))) + 0.14 * max(n2, 0.0);
    float m = exp(-sq((r - R) / 0.22)) * smoothstep(top, top * 0.2, p.y - 0.14 * n3);
    float k = exp(-ti * 0.6);
    float born = smoothstep(0.04, 0.5, ti);
    m *= born;
    if (born < 1.0 && m > 0.0005) m *= mix(smoothstep(-0.3, 0.3, gnoise(p * 7.5 + 5.0)) * 1.7, 1.0, born);
    if (m > 0.001){
      s.z += 17.0 * m * k * str * dt * smoothstep(-0.55, 0.25, n2);
      addVel.xz += rad * 7.5 * m * k * dt * (0.4 + 0.9 * str);
    }
    vec2 d = vec2(r - R, p.y - 0.42);
    float dd = length(d);
    if (dd < 0.9){
      vec2 tv = vec2(-d.y, d.x) / max(dd, 0.05) * min(dd / 0.2, 1.0);
      float roll = 6.0 * exp(-dd * dd / 0.12) * exp(-ti * 0.6) * (0.15 + 1.25 * str);
      addVel += vec3(rad.x * tv.x, tv.y, rad.y * tv.x) * roll * dt;
    }
  }
  if (ti > 0.15 && ti < 5.6 && r > 1.2 && p.y < 0.6){
    float R = softReach(surgeR(ti) * tg.x * (1.0 + 0.08 * n1), rad, n1);
    float hgt = 0.2 + 0.22 * max(n1 + 0.3, 0.0);
    float sk = smoothstep(hgt, hgt * 0.25, p.y) * smoothstep(R, R - 0.35, r) * smoothstep(0.05, 0.45, tg.y);
    s.z = max(s.z, 1.5 * sk * exp(-max(ti - 1.0, 0.0) * 0.45) * smoothstep(-0.4, 0.3, n3 + 0.5 * n2));
  }
  if (ti < 0.55){
    float H = 0.3 + ti * 3.0;
    if (p.y < H){
      float Rc = 1.0 + p.y * 0.72;
      float d = (r - Rc - 0.35 * n1) / 1.23;
      float m = exp(-sq(d / 0.2)) * smoothstep(H, H * 0.4, p.y);
      if (m > 0.001){
        float ray = smoothstep(0.15, 0.55, gnoise(vec3(rad * 6.0, p.y * 0.7))) * smoothstep(0.3, 0.8, tg.y);
        s.z += 7.0 * m * ray * dt;
        addVel += normalize(vec3(rad.x * 0.72, 0.8, rad.y * 0.72)) * 6.0 * m * ray * dt;
      }
    }
  }
  if (ti > 1.6){
    float m = smoothstep(1.0, 0.3, r + 0.3 * n1) * smoothstep(0.3, 0.0, p.y);
    if (m > 0.0){
      float puff = smoothstep(0.1, 0.55, gnoise(p * 3.2 + vec3(0.0, -t * 2.2, 0.0)));
      s.z += 0.55 * m * puff * dt;
      s.x = max(s.x, 0.55 * m * puff);
      addVel.y += 1.6 * m * dt;
    }
    float vent = smoothstep(2.8, 1.6, r + 0.5 * n1) * smoothstep(0.55, 1.0, r - 0.4 * n2) * smoothstep(1.7, 0.6, p.y) * smoothstep(1.3, 2.4, ti);
    s.z *= exp(-2.6 * vent * dt);
    addVel.xz -= rad * 0.9 * vent * dt;
  }
  if (ti > 0.3 && r > 1.7){
    float low = smoothstep(0.55, 1.3, p.y) * smoothstep(2.9, 1.9, p.y) * smoothstep(1.7, 2.6, r);
    addVel.y -= 1.8 * low * saturate(s.z * 2.0) * dt;
  }
  if (ti > 0.9){
    float wob = n1 * 0.4 + n3 * 0.18;
    float lateM = smoothstep(3.0, 4.6, ti), topM = smoothstep(capH - 2.0, capH - 0.4, p.y);
    float flare = 1.0 + 0.6 * lateM * topM;
    float stemM = smoothstep(1.05 * flare, 0.52 * flare, length(axisP - stemKink(p.y, ti, capH)) - wob * 0.6) * step(p.y, capH + 0.3);
    float wobC = 0.4 * gnoise(p * 2.3 + vec3(3.1, 1.7 - t * 1.2, 9.2));
    float holdY = mix(capHt, max(capHt, capH), settled);
    vec2 cq = vec2(length((axisP - vec2(0.35 * lateM, 0.0)) * vec2(1.0 / (1.0 + 0.4 * lateM), 1.0)) / (capR + 1.05 + 0.7 * smoothstep(3.0, 5.0, ti)), (p.y - holdY - 0.1) / (p.y > holdY + 0.1 ? 1.85 + 0.2 * settled : 1.15 + 0.3 * settled));
    float capM = smoothstep(1.2, 0.85, length(cq) - wobC * 0.35);
    float skirtR = softReach(surgeR(ti) * tg.x, rad, n1);
    float skirtH = 0.3 + 1.05 * tg.y * tg.y;
    float skirtM = smoothstep(skirtH + 0.3, skirtH - 0.3, p.y - wob * 0.9) * smoothstep(skirtR + 0.6, skirtR - 0.3, r) * smoothstep(0.05, 0.4, tg.y);
    float nearM = smoothstep(2.2, 1.4, r + wob) * smoothstep(0.9, 0.4, p.y);
    float keep = max(max(stemM, capM), max(skirtM, nearM * mix(0.75, 0.15, smoothstep(2.4, 3.8, ti))));
    float rate = 1.4 * smoothstep(0.9, 1.9, ti);
    s.z *= exp(-rate * (1.0 - keep) * dt);
    s.x *= exp(-0.6 * rate * (1.0 - keep) * dt);
    if (ti > 2.0 && r > 1.8){
      float lowm = smoothstep(1.4, 0.6, p.y) * smoothstep(1.8, 2.4, r);
      addVel += vec3(rad.x * 0.5, -0.7, rad.y * 0.5) * lowm * smoothstep(2.0, 3.0, ti) * dt;
      s.z *= exp(-(0.04 + 0.12 * smoothstep(3.0, 4.6, ti)) * smoothstep(0.12, 0.8, p.y) * (1.0 + 1.0 * smoothstep(0.5, 1.4, p.y)) * dt);
      float late = smoothstep(3.4, 4.8, ti);
      addVel += vec3(rad.x * 0.35, -0.4, rad.y * 0.35) * late * smoothstep(1.9, 0.8, p.y) * smoothstep(0.15, 0.5, p.y) * dt;
      s.z *= exp(-0.2 * late * smoothstep(0.35, 0.9, p.y) * smoothstep(1.9, 2.8, r) * dt);
    }
  }
  if (ti < 2.2 && s.z > 0.05){
    vec3 q = p * 3.1 + vec3(0.0, -t * 2.6, 0.0);
    vec3 kick = vec3(gnoise(q), gnoise(q + vec3(19.3, 7.1, 2.9)), gnoise(q + vec3(5.2, 31.7, 11.4)));
    addVel += kick * 13.0 * min(s.z, 1.0) * (1.0 - smoothstep(1.3, 2.2, ti)) * dt;
  }
  if (ti > 0.7 && p.y < 0.45 && r > 1.3){
    float R = softReach(surgeR(ti) * tg.x, rad, n1);
    float pall = exp(-p.y / 0.13) * smoothstep(R + 0.3, R - 0.9, r) * smoothstep(1.3, 2.0, r)
               * smoothstep(0.15, 0.6, tg.y) * smoothstep(-0.25, 0.4, gnoise(vec3(p.xz * 1.7, ti * 0.25)) + 0.5 * n3);
    s.z = max(s.z, 0.5 * pall * smoothstep(0.7, 1.6, ti));
    float ahead = exp(-p.y / 0.1) * smoothstep(R + 1.15, R + 0.05, r) * smoothstep(R - 0.7, R - 0.1, r) * smoothstep(0.15, 0.6, tg.y)
                * smoothstep(0.02, 0.5, gnoise(vec3(p.xz * 2.6 - rad * ti * 0.8, ti * 0.4)) + 0.6 * n3);
    s.z = max(s.z, 0.34 * ahead * smoothstep(0.7, 1.4, ti) * smoothstep(5.2, 3.6, ti));
  }
  float wall = max(smoothstep(5.6, 6.2, length(p.xz) + 0.25 * n1), smoothstep(7.1, 7.9, p.y));
  s.z *= exp(-7.0 * wall * dt);
  for (int i = 0; i < ${FED}; i++){
    float brad = uRockP[i].w;
    if (brad <= 0.0) continue;
    vec3 a = uRockQ[i].xyz, b = uRockP[i].xyz;
    vec3 ab = b - a, ap = p - a;
    float hh = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    vec3 off = ap - ab * hh;
    float d = length(off * vec3(1.0, 2.2, 1.0)) * (1.0 + 0.55 * n3 + 0.3 * gnoise(p * 9.0 + float(i)));
    if (d > brad) continue;
    float m = 1.0 - d / brad;
    float grain = smoothstep(-0.12, 0.45, gnoise(p * 5.5 + vec3(0.0, float(i) * 1.7, 0.0)));
    s.z = max(s.z, 1.1 * m * uRockQ[i].w * grain);
  }
}
`;

  const MEDIUM = `
#include <fxdetail>
uniform float uDensity;
uniform float uFireI;
uniform float uCraterI;
uniform float uCraterLow;
uniform float uFlashI;
uniform float uCapFade;
uniform float uCapLobe;
uniform float uFireLift;
uniform vec3 uBoom;
uniform float uSurgeThin;
uniform float uTmax;
uniform float uEarly;
uniform float uGlowMid;
uniform float uGlowLate;
uniform float uSkinG;
uniform float uSkinFade;
uniform float uSoot;
uniform float uHeadK, uHollowK;
uniform float uSide;
uniform float uSoilMix;
uniform float uDustAge;
uniform vec4 uCore;
uniform float uHitCore;
uniform float uThiMin;
uniform float uNewborn;
uniform float uBill;
uniform float uBig;
uniform float uRope, uRopeT;
uniform float uCrisp;
uniform highp sampler3D uVNoise;
vec4 vn4(vec3 p){
  vec3 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return textureLod(uVNoise, (i + f + 0.5) / 32.0, 0.0);
}
uniform float uGlowHigh;
uniform float uLate;
uniform float uCapHold;
uniform vec3 uCapC;
uniform vec2 uRoll;
#include <noise>
uniform sampler2D uHeadLight;
uniform ivec3 uHeadN; uniform ivec2 uHeadTile;
uniform vec3 uHeadSun, uHeadSky, uHeadGround, uHeadEye;
const vec2 HEAD_SHADE = vec2(6.0, 2.5);
const vec3 HEAD_TONE = vec3(0.10, 0.08, 0.02);
vec3 headSpace(vec3 p){
  vec3 q = p - uCapC;
  float a = uRoll.y * 0.8, c = cos(a), s = sin(a);
  vec2 m = vec2(length(q.xz) - uRoll.x, q.y);
  return mat3(0.8, 0.36, -0.48, -0.6, 0.48, -0.64, 0.0, 0.8, 0.6) * vec3(atan(q.x, q.z) * 2.5, m.x * s + m.y * c, m.x * c - m.y * s);
}
float gFold = 1.0;
vec2 headDepth(vec3 u){
  vec3 g = clamp(u * vec3(uHeadN), vec3(0.5), vec3(uHeadN) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc);
  int z0 = int(zf), z1 = min(z0 + 1, uHeadN.z - 1);
  vec2 size = vec2(uHeadN.xy * uHeadTile);
  vec2 a = vec2(ivec2(z0 % uHeadTile.x, z0 / uHeadTile.x) * uHeadN.xy) + g.xy;
  vec2 b = vec2(ivec2(z1 % uHeadTile.x, z1 / uHeadTile.x) * uHeadN.xy) + g.xy;
  return mix(textureLod(uHeadLight, a / size, 0.0).xy, textureLod(uHeadLight, b / size, 0.0).xy, zc - zf);
}
float headPhase(float mu, float k){
  vec2 g = vec2(0.55, -0.2) * k, d = 1.0 + g * g - 2.0 * g * mu;
  vec2 hg = (1.0 - g * g) / pow(max(d, vec2(1e-3)), vec2(1.5));
  return mix(hg.x, hg.y, 0.35);
}
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  float lobeB = 0.5, cleft = 1.0;
  vec4 det = fxDetail;
  float ride = uLate * smoothstep(1.1, 2.0, p.y);
  if (ride > 0.001 && s.z > 0.01) det = mix(det, vn4(mat3(0.8, 0.36, -0.48, -0.6, 0.48, -0.64, 0.0, 0.8, 0.6) * vec3(p.x, p.y - uRopeT * 0.55, p.z) * 2.1 + 19.0), ride);
  if ((uBill > 0.001 || uBig > 0.001) && s.z > 0.01 && p.y > uCapC.y - 2.1){
    vec3 qm = headSpace(p);
    qm += (vn4(qm * 0.9 + 5.0).xyz - 0.5) * 0.7;
    if (ride > 0.001) det = mix(det, vn4(qm * 2.6 + 31.0), ride * smoothstep(uCapC.y - 1.6, uCapC.y - 0.8, p.y));
    float big = abs(vn4(qm * 0.82 + 2.3).w * 2.0 - 1.0) * 0.66 + abs(vn4(qm * 1.9 + 5.0).x * 2.0 - 1.0) * 0.34;
    float solid = smoothstep(0.04, 0.3, s.z);
    float w = uBig * smoothstep(uCapC.y - 2.1, uCapC.y - 1.5, p.y);
    s.z *= mix(1.0, 0.6 + 1.1 * smoothstep(0.04, 0.46, big), w * solid);
    s.z = max(s.z - 0.08 * w * (1.0 - smoothstep(0.02, 0.36, big)), 0.0);
    cleft = mix(1.0, 0.5 + 0.66 * smoothstep(0.02, 0.5, big), w);
    float bh = uBill * smoothstep(2.2, 3.3, p.y) * solid;
    if (bh > 0.001){
      float b = abs(vn4(qm * 2.05 + 7.0).y * 2.0 - 1.0) * 0.52 + abs(vn4(qm * 4.4).z * 2.0 - 1.0) * 0.3 + abs(vn4(qm * 9.3 + 3.0).x * 2.0 - 1.0) * 0.18;
      lobeB = smoothstep(0.02, 0.5, b);
      s.z *= mix(1.0, 0.45 + 1.05 * lobeB, bh);
    }
  }
  if (uRope > 0.001 && p.y > 0.5 && p.y < uCapC.y - 0.6 && s.z > 0.01){
    vec2 ax = p.xz - vec2(uCapC.x * smoothstep(0.5, max(uCapC.y, 1.0), p.y), 0.0);
    float w = uRope * smoothstep(0.5, 1.1, p.y) * smoothstep(uCapC.y - 0.6, uCapC.y - 1.5, p.y) * smoothstep(1.5, 0.7, length(ax));
    if (w > 0.001){
      float tw = p.y * 0.9 - uRopeT * 0.35, c = cos(tw), sn = sin(tw);
      vec2 a2 = vec2(ax.x * c - ax.y * sn, ax.x * sn + ax.y * c);
      float y2 = p.y * 1.7 - uRopeT * 0.9;
      float strand = vn4(vec3(a2 * 2.9, y2)).x * 0.68 + vn4(vec3(a2 * 6.0 + 3.0, y2 * 1.9)).y * 0.32;
      s.z *= mix(1.0, 0.55 + 0.95 * smoothstep(0.3, 0.7, strand), w);
    }
  }
  float hold = uCapHold * smoothstep(uCapC.y - 1.2, uCapC.y - 0.3, p.y);
  float oldCap = uLate * smoothstep(2.0, 3.0, p.y);
  float body = smoothstep(mix(0.03 + 0.05 * uCrisp, 0.014, hold), mix(0.22 - 0.01 * uCrisp, 0.095, hold), s.z);
  sigmaT = uDensity * body * (0.35 + min(s.z, 1.6));
  float soil = smoothstep(0.32, 0.86, det.w * 0.72 + (1.0 - det.z) * 0.28 + smoothstep(0.8, 2.4, s.z) * 0.14);
  soil = mix(soil, 0.3, uSoilMix * smoothstep(2.2, 3.4, p.y));
  albedo = mix(mix(vec3(0.29, 0.226, 0.17), vec3(0.315, 0.272, 0.232), uDustAge), mix(vec3(0.08, 0.06, 0.047), vec3(0.118, 0.1, 0.086), uDustAge), soil);
  albedo = mix(albedo, vec3(0.305, 0.266, 0.232), smoothstep(2.6, 6.0, p.y) * 0.45 * (1.0 - 0.6 * soil));
  albedo *= 1.0 - 0.34 * uDustAge * smoothstep(2.2, 0.5, p.y) * smoothstep(2.4, 0.9, length(p.xz));
  albedo *= 1.0 - 0.45 * smoothstep(1.6, 0.6, length(p.xz)) * smoothstep(4.2, 1.6, p.y);
  albedo *= 1.0 - 0.2 * smoothstep(1.5, 0.3, p.y);
  float floorW = smoothstep(2.0, 1.1, p.y) * smoothstep(1.4, 2.4, length(p.xz));
  albedo *= mix(vec3(1.0), vec3(0.95, 0.9, 0.83), floorW);
  sigmaT *= mix(1.0, smoothstep(0.05, 0.75, fxDetail.y * 0.65 + fxDetail.x * 0.55) * 1.45, floorW * 0.75);
  sigmaT *= 1.0 - uSurgeThin * floorW * smoothstep(0.1, 0.5, p.y);
  sigmaT *= mix(1.0, smoothstep(0.22, 0.72, fxDetail.z * 0.6 + fxDetail.x * 0.4) * 1.65, floorW * min(uSurgeThin * 1.7, 0.62));
  sigmaT *= mix(1.0, smoothstep(0.03, 0.5, s.z), floorW * 0.6);
  albedo *= 1.0 - 0.24 * floorW * smoothstep(1.3, 0.1, p.y);
  float head = uCapLobe * smoothstep(2.4, 3.6, p.y);
  float nH = mix(det.z, det.x, 0.5);
  sigmaT *= mix(1.0, 0.75 + 0.6 * nH, head);
  albedo *= mix(1.0, 0.82 + 0.3 * nH, head);
  sigmaT *= 1.0 + uHeadK * head;
  albedo *= mix(1.0, 0.6 + 0.66 * smoothstep(0.25, 0.75, nH), head * uHollowK);
  albedo *= mix(1.0, 0.56 + 0.7 * lobeB, uBill * smoothstep(2.2, 3.3, p.y) * (1.0 - 0.15 * uLate));
  albedo *= cleft;
  float skin = (1.0 - smoothstep(0.3, 1.2, s.z)) * smoothstep(1.3, 2.4, p.y);
  float grain = mix(det.y, det.x, 0.6 * uLate);
  sigmaT *= mix(1.0, smoothstep(0.28, 0.66, det.x * 0.5 + grain * 0.5) * 1.5, skin * mix(0.8, 0.32, uLate) * (1.0 - 0.45 * oldCap));
  albedo *= mix(1.0, 0.8 + 0.4 * grain, smoothstep(1.3, 2.4, p.y) * 0.7 * (1.0 - 0.6 * uLate));
  float lobe = fxDetail.z;
  float crease = 1.0 - smoothstep(0.2, 0.55, fxDetail.x * 0.7 + fxDetail.y * 0.3);
  float dc = length((p - uCore.xyz) * vec3(1.0, 1.35, 1.0)) / max(uCore.w, 0.05);
  float core = uEarly * smoothstep(1.15, 0.4, dc + (fxDetail.x - 0.5) * 0.9 + (fxDetail.z - 0.5) * 0.5);
  float T = s.x * mix(mix(0.82, 1.2, lobe), 1.0, 0.55 * uEarly) * mix(1.0, mix(0.8, 1.2, fxDetail.x) * mix(0.9, 1.1, fxDetail.y), uSoot * (1.0 - 0.6 * uEarly)) + min(s.w, 2.0) * 0.2;
  float x = saturate((T - 0.34) / 3.0 + 0.5 * core);
  float fire = smoothstep(0.0, 0.5, x * 0.85 + crease * 0.6 * smoothstep(0.0, 0.14, x) + (lobe - 0.5) * 0.35 + (fxDetail.x - 0.5) * 0.4 - 0.5 + uFireLift);
  fire *= mix(0.45, 1.0, smoothstep(0.15, 0.85, s.z));
  float cell = smoothstep(0.66, 0.31, lobe * 0.45 + fxDetail.x * 0.4 + fxDetail.y * 0.25);
  float dark = uSoot * cell * (1.0 - 0.85 * core) * mix(1.0, smoothstep(0.5, 1.05, dc + (fxDetail.y - 0.5) * 0.4), uEarly);
  float clod = uNewborn * smoothstep(0.76, 0.52, lobe * 0.45 + fxDetail.x * 0.4 + fxDetail.y * 0.25) * smoothstep(0.45, 0.95, dc + (fxDetail.y - 0.5) * 0.4) * mix(0.35, 1.25, smoothstep(0.9, 0.2, p.y));
  dark = max(dark, clod);
  fire *= 1.0 - 0.92 * dark;
  fire *= mix(1.0, 0.40 + 0.90 * smoothstep(-0.2, 0.35, p.x - 0.1 + (fxDetail.z - 0.5) * 0.7), uSide);
  float capFade = mix(1.0, uCapFade, smoothstep(1.7, 3.3, p.y));
  fire *= capFade * mix(1.0, smoothstep(2.6, 1.5, p.y), uGlowHigh);
  float x3 = x * x * x;
  float Thi = mix(min(uTmax, uThiMin), uTmax, saturate(core * 1.3 + (x - 0.82) * 2.5));
  vec3 L = blackbodyColor(mix(1100.0, Thi, x * capFade * (0.4 + 0.6 * x))) * fire * (0.1 + 1.9 * x * x + 1.1 * x3 + (7.5 + uHitCore) * core * x3 * (0.25 + 1.5 * smoothstep(0.36, 0.7, fxDetail.x * 0.55 + fxDetail.y * 0.45)) + uGlowMid * smoothstep(0.05, 0.4, x)) * uFireI;
  L *= 1.0 - 0.9 * clod * smoothstep(0.45, 0.85, dc);
  albedo *= 1.0 - 0.55 * uEarly;
  albedo *= 1.0 - 0.8 * fire * smoothstep(0.0, 0.3, x);
  albedo = mix(albedo, vec3(0.032, 0.025, 0.019), min(dark, 1.0));
  L += vec3(1.0, 0.27, 0.035) * uGlowLate * smoothstep(0.3, 0.75, crease * 0.65 + (1.0 - lobe) * 0.35) * smoothstep(0.0, 0.22, x) * smoothstep(3.8, 1.8, p.y);
  vec3 cd = p - vec3(0.0, -0.15, 0.0);
  float cr2 = dot(cd, cd);
  L += vec3(1.0, 0.36, 0.09) * albedo * uCraterI / (0.35 + cr2 * (0.8 + 1.5 * uCraterLow)) * mix(1.0, smoothstep(1.7, 0.4, p.y), uCraterLow);
  L += vec3(1.0, 0.52, 0.2) * albedo * uFlashI / (0.6 + cr2 * 0.6);
  L += uBoom * albedo * 0.3 / (1.0 + cr2 * 0.05);
  float rim = smoothstep(0.02, 0.25, s.z) * (1.0 - smoothstep(0.35, 1.15, s.z));
  L += vec3(1.0, 0.4, 0.07) * uSkinG * rim * (0.6 + 0.8 * fxDetail.y) * (1.0 - 0.8 * dark);
  emission = L * (sigmaT + 0.25 * body) + blackbodyColor(1800.0) * min(s.w, 2.0) * crease * lobe * uFireI * 1.4;
  sigmaT *= (1.0 - uSkinFade * rim) * (1.0 + 1.2 * min(clod, 1.0) * smoothstep(0.45, 0.85, dc));
  vec3 sunV = vec3(${SUN.map((v) => v.toFixed(4)).join(', ')});
  float away = smoothstep(0.55, -0.25, dot(normalize(p - uCapC + 1e-4), sunV));
  if (oldCap * away > 0.001){
    vec3 u = (p - uDomMin) / uDomSize;
    vec2 L0 = headDepth(u);
    vec2 odT = max(L0, HEAD_SHADE * vec2(smoothstep(uCapC.y + 1.25, uCapC.y + 0.7, p.y), smoothstep(uCapC.y + 0.6, uCapC.y - 0.2, p.y)));
    float bm = mix(1.35, 0.7, fxDetail.x), mu = dot(normalize(p - uHeadEye), sunV), upness = saturate(u.y * 1.5);
    vec3 ph = vec3(headPhase(mu, 1.0), 0.45 * headPhase(mu, 0.55), 0.2 * headPhase(mu, 0.3)), oct = vec3(1.0, 0.3, 0.09);
    vec3 sky = uHeadSky * mix(0.6, 1.0, upness), gnd = uHeadGround * (1.0 - upness);
    vec3 was = uHeadSun * dot(ph, exp(-L0.x * bm * oct)) + sky * (0.2 + 0.8 * exp(-L0.y * 0.45)) + gnd;
    vec3 now = uHeadSun * dot(ph, exp(-odT.x * mix(bm, 0.9, 0.5) * oct)) + sky * (0.2 + 0.8 * exp(-odT.y * 0.45)) + gnd;
    albedo *= mix(vec3(1.0), min(now / was, vec3(1.0)), oldCap * away);
  }
  albedo *= 1.0 + HEAD_TONE * oldCap * (0.4 + 0.6 * away);
  albedo *= gFold;
}
`;

  const HEAD_LOOKUP = `
vec3 puffSpace(vec3 p, float head){
  if (head < 0.5){
    vec2 a = p.xz - vec2(uCapC.x * smoothstep(0.5, max(uCapC.y, 1.0), p.y), 0.0);
    float tw = p.y * 0.35 - uRopeT * 0.12, c = cos(tw), s = sin(tw);
    return vec3(a.x * c - a.y * s, p.y - uRopeT * 0.6, a.x * s + a.y * c) + 7.0;
  }
  return headSpace(p);
}
float crown(float w){ w = saturate(w * 1.3 - 0.12); return w * (2.0 - w); }
vec3 puffs(vec3 q){
  return vec3(crown(textureLod(uNoise, q * 0.15 + 0.17, 0.0).g), crown(textureLod(uNoise, q * 0.37 + 0.53, 0.0).g), crown(textureLod(uNoise, q * 0.93 + 0.29, 0.0).g));
}
vec3 fxLookup(vec3 p, out vec4 ride){
  ride = vec4(0.0); gFold = 1.0;
  float w = uBig * smoothstep(1.1, 2.0, p.y);
  if (w < 0.004) return vec3(0.0);
  vec3 q = p - uCapC;
  float k = smoothstep(-2.0, -1.35, q.y);
  vec3 n = normalize(mix(vec3(q.x, 0.0, q.z), vec3(q.x * 0.13, q.y * 0.62, q.z * 0.13), k) + 1e-4);
  const vec3 AMT = vec3(0.5, 0.3, 0.2);
  vec3 swell = mix(vec3(0.66, 0.28, 0.06), AMT, k);
  vec3 lift = normalize(vec3(0.3, 0.9, 0.12)) * 0.17;
  float h = 0.0, side = 0.0, b = 0.0, f = 0.0, out_ = 0.0;
  if (k < 0.999){ vec3 x = puffs(puffSpace(p, 0.0)), y = puffs(puffSpace(p + lift, 0.0)); float g = 1.0 - k; h += g * dot(x, AMT); out_ += g * dot(x, swell); side += g * dot(x - y, vec3(0.45, 0.35, 0.2)); b += g * x.y; f += g * x.z; }
  if (k > 0.001){ vec3 x = puffs(puffSpace(p, 1.0)), y = puffs(puffSpace(p + lift, 1.0)); h += k * dot(x, AMT); out_ += k * dot(x, swell); side += k * dot(x - y, vec3(0.45, 0.35, 0.2)); b += k * x.y; f += k * x.z; }
  b = mix(mix(b, 0.8, 0.5), b, k); f = mix(mix(f, 0.8, 0.6), f, k);
  ride = vec4(0.25 + 0.75 * b, 0.25 + 0.75 * f, 0.85 * w, uLate);
  gFold = mix(1.0, clamp(0.34 + 0.86 * h + 1.5 * side, 0.22, 1.5), w * 0.9);
  return -n * (out_ - 0.56) * mix(0.5, 1.35, k) * w;
}
`;

  const GROUNDFN = `
${WORLD}
uniform sampler2D uHeight;
uniform float uHit;
float groundAt(vec2 p){ return textureLod(uHeight, warpUV(p), 0.0).r + (uHit > 0.0 ? craterShapeAt(p, uHit) : 0.0); }
`;

  const PLUME_UPDATE = `
${GROUNDFN}
#define NFMAX ${NFMAX}
#define DRAG ${EJ_DRAG.toFixed(3)}
#define GRAV ${GRAV.toFixed(3)}
uniform vec4 uFA[NFMAX];
uniform vec4 uFB[NFMAX];
uniform float uNF;
uniform float uTi;
uniform vec3 uSunDirP;
vec3 parcel(vec4 A, vec4 B, float u, float ti, out float a){
  a = ti - B.y - B.x * (1.0 - u);
  float aa = max(a, 0.0);
  float s = A.z * (0.2 + 0.8 * pow(u, 0.85));
  float el = A.y + 0.3 * (1.0 - u);
  float az = A.x + B.z * (1.0 - u) * (1.0 - u) * 2.0;
  float k = (1.0 - exp(-DRAG * aa)) / DRAG;
  float run = A.w + s * cos(el) * k;
  return vec3(cos(az) * run, 0.05 + (s * sin(el) + GRAV / DRAG) * k - GRAV * aa / DRAG, sin(az) * run);
}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  int nf = max(int(uNF), 1);
  int j = id % nf;
  vec4 h = rnd4(id, 4), g = rnd4(id, 5);
  int sub = (id / nf) % 4;
  sub = sub < 2 ? 0 : sub - 1;
  vec4 S = rnd4(j * 3 + sub, 11);
  vec4 A = uFA[j], B = uFB[j];
  if (sub > 0){
    A.x += (S.x - 0.5) * 0.6;
    A.y += (S.y - 0.65) * 0.55;
    A.z *= 0.3 + 0.75 * S.z * S.z;
    B.y += 0.08 * S.w;
    B.w *= 1.5;
  }
  float u = 1.0 - pow(h.x, 0.9);
  bool clod = g.w < 0.03;
  if (clod) { u = 0.92 + 0.12 * h.x; }
  float a, a2;
  vec3 p = parcel(A, B, u, uTi, a);
  if (uTi < 0.0 || a <= 0.0){ life = 0.0; return; }
  vec3 p2 = parcel(A, B, u, uTi + 0.01, a2);
  vec3 jd = sphereDir(h.yz);
  float spread = B.w * (0.08 + 0.36 * sqrt(a)) * (1.0 + 1.1 * (1.0 - u));
  float rr = pow(h.w, 0.7);
  float swell = 0.85 + 0.45 * vnoise(vec3(u * 4.3, float(j * 3 + sub) * 3.7, 0.5)) + 0.25 * vnoise(vec3(u * 13.7 + 2.0, float(j) * 1.3, 4.5));
  swell *= 1.0 + 0.9 * smoothstep(0.45, 1.0, u);
  pos = p + jd * rr * spread * swell * (clod ? 2.4 : 1.0);
  vel = (p2 - p) / 0.01 + jd * rr * B.w * 0.5;
  float fj = float(j * 3 + sub) * 1.71;
  vec3 bend = vec3(vnoise(vec3(u * 3.2, fj, 0.3)), vnoise(vec3(u * 3.2, fj, 7.1)), vnoise(vec3(u * 3.2, fj, 13.7))) - 0.5;
  pos += bend * (0.3 + 0.9 * sqrt(a)) * smoothstep(0.0, 0.35, a) * (0.55 + 0.45 * (1.0 - u));
  float gh = groundAt(pos.xz);
  if (pos.y < gh){ pos.y = gh + 0.02 + 0.08 * g.y; vel *= 0.12; a += 0.5; }
  if (vnoise(vec3(u * 3.1 + 3.0, float(j * 3 + sub) * 2.3, 1.5)) < 0.15 && u < 0.7 && g.z < 0.5){ life = 0.0; return; }
  age = 0.0;
  life = 1.0;
  data = vec4(a, dot(jd, uSunDirP) * rr, u, g.x);
}`;

  const PLUME_LOOK = `
uniform vec3 uSunCol, uSkyAmb, uFireP, uFireC;
uniform float uHit, uPhaseK;
uniform vec3 uSunDirL;
float cloudSun(vec3 p){ return mix(0.3, 1.0, exp(-(fluidScal(p + uSunDirL * 0.2).z * 1.6 + fluidScal(p + uSunDirL * 0.65).z * 2.4))); }
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float a = data.x, lit = data.y, u = data.z, seed = data.w;
  float head = smoothstep(0.82, 0.98, u);
  float tip = smoothstep(0.82, 1.0, u) * step(seed, 0.75);
  float fade = smoothstep(0.0, 0.035, a) * (1.0 - smoothstep(0.55 + 0.6 * seed, 1.3 + 0.8 * seed, a)) * (1.0 - smoothstep(0.95, 1.85, uHit));
  if (fade <= 0.001){ size = 0.0; return; }
  float dust = smoothstep(0.1, 0.9, a) * (1.0 - 0.6 * head);
  vec3 alb = mix(vec3(0.066, 0.046, 0.032), vec3(0.2, 0.158, 0.118), dust);
  alb = mix(alb, vec3(0.035, 0.026, 0.02), head * 0.25 + 0.35 * step(0.86, seed));
  float sun = 0.14 + 0.86 * saturate(0.5 + 0.75 * lit);
  vec3 toF = uFireP - pos;
  float d2 = dot(toF, toF);
  vec3 L = alb * (uSunCol * sun * uPhaseK * cloudSun(pos) + uSkyAmb * (0.8 + 0.5 * saturate(pos.y * 0.4)) + uFireC * 0.18 / (1.0 + 0.7 * d2));
  L += blackbodyColor(1600.0) * step(0.8, fract(seed * 7.13)) * head * exp(-a * 5.0) * 3.0;
  alpha = mix(0.44, 0.2, dust) * fade * (1.0 - 0.55 * tip) * (1.0 - 0.45 * smoothstep(0.5, 0.9, u) * smoothstep(0.12, 0.5, a));
  color = L * alpha;
  size = (0.03 + 0.032 * seed * seed * seed) * (0.9 + 1.7 * min(a, 1.3)) * (1.0 - 0.45 * tip);
  stretch = 0.0;
}`;

  const DIRT_UPDATE = `
${GROUNDFN}
${TONGUE}
#define NFMAX ${NFMAX}
uniform vec4 uFA[NFMAX];
uniform vec4 uFB[NFMAX];
uniform float uNF;
uniform vec4 uLand[NFMAX];
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (life <= 0.0){
    vec4 h = rnd4(id, 1), g = rnd4(id, 2), k = rnd4(id, 3);
    float when, az, el, sp, r0, spread;
    if (h.y > 0.835 && h.y <= 0.855){
      when = 1.5 + h.x * 5.0;
      if (uHit >= when && uHit < when + dt * 1.5){
        float capH = 1.0 + 4.2 * (1.0 - exp(-when * 0.56)), capR = 0.7 + 1.45 * (1.0 - exp(-when * 0.75));
        float drift = 0.27 * min(max(when - 0.8, 0.0), 4.5) * (1.0 - 0.3 * smoothstep(3.0, 5.0, when));
        vec4 j = hashI4(uvec4(uint(floor(g.w * 9.0)) + 3u, 41u, uint(floor(when * 1.3)), 7u));
        az = TAU * j.x + (h.z - 0.5) * (0.9 + 1.1 * j.y);
        float rr = capR * (0.4 + 0.8 * g.y);
        pos = vec3(cos(az) * rr + drift, capH - 0.45 - 0.55 * g.z * g.z + 0.2 * j.z, sin(az) * rr);
        vel = vec3(cos(az) * 0.16 + 0.27, -0.05 - 0.2 * k.x, sin(az) * 0.16);
        age = 0.0;
        life = 0.9 + 1.3 * k.w;
        data = vec4(4.0 + g.x, h.w, j.w, g.w);
      }
      return;
    }
    if (h.y > 0.66){
      when = 0.06 + h.x * h.x * 2.8;
      if (uHit >= when && uHit < when + dt * 1.5){
        az = TAU * h.z;
        vec2 c = vec2(cos(az), sin(az));
        vec2 tg = tongue(c, surgeR(when) * 0.9);
        if (g.x > tg.y) return;
        float R = surgeR(when) * tg.x + (g.y - 0.45) * 0.5;
        float run = 4.6 * 1.05 * exp(-1.05 * when) * tg.x;
        pos = vec3(c.x * R, 0.02 + 0.32 * k.x * k.x, c.y * R);
        vel = vec3(c.x, 0.0, c.y) * (run * (0.8 + 1.0 * g.z) + 0.3) + vec3(k.y - 0.5, 0.15 + 1.3 * k.z * k.z, g.w - 0.5);
        age = 0.0;
        life = 0.35 + 0.8 * k.w;
        data = vec4(2.0 + g.x, h.w, fract(g.y * 7.7), g.w);
      }
      return;
    }
    if (h.y > 0.58 && h.y <= 0.66){
      vec4 L = uLand[min(int(h.z * uNF), NFMAX - 1)];
      bool wet = L.w > 0.5;
      when = wet ? L.z + h.x * h.x * 0.14 : L.z - 0.15 + h.x * h.x * 0.6;
      if (L.z < 7.0 && uHit >= when && uHit < when + dt * 1.5){
        vec2 out2 = normalize(L.xy);
        vec3 jit = sphereDir(k.xy) * pow(k.z, 0.5);
        pos = vec3(L.x, 0.0, L.y) + vec3(jit.x, 0.0, jit.z) * (wet ? 0.03 : 0.12);
        pos.y = groundAt(pos.xz) + 0.015;
        vel = vec3(out2.x, 0.0, out2.y) * (wet ? 0.04 + 0.16 * g.y : 0.15 + 0.6 * g.y) + jit * (wet ? 0.05 : 0.25)
          + vec3(0.0, wet ? 0.2 + 1.1 * g.x : 0.25 + 1.1 * g.x * g.x, 0.0);
        age = 0.0;
        life = wet ? 0.35 + 0.5 * g.z : 0.6 + 1.1 * g.z;
        data = vec4(3.0 + 0.9 * g.x, h.w, L.w, g.w);
      }
      return;
    }
    if (h.y >= 0.50 && h.y < 0.54){
      when = h.x * h.x * 0.1;
      if (uHit >= when && uHit < when + dt * 1.5){
        vec4 j = hashI4(uvec4(uint(floor(g.w * 29.0)), 53u, 59u, 61u));
        az = TAU * j.x + (h.z - 0.5) * 0.75;
        el = radians(mix(2.0, 70.0, j.y * j.y) + (h.w - 0.5) * 24.0);
        float u = fract(g.x * 3.1);
        sp = (8.0 + 9.0 * j.z) * (0.4 + 0.6 * u);
        vec3 d = vec3(cos(az), 0.0, sin(az));
        pos = d * (0.2 + 0.5 * g.y) + vec3(0.0, 0.1 + 0.25 * g.z, 0.0) + sphereDir(k.xy) * 0.14 * k.z;
        vel = vec3(d.x * cos(el), sin(el), d.z * cos(el)) * sp + sphereDir(k.zw) * (0.4 + 2.6 * k.x * k.x);
        age = 0.0;
        life = 0.7 + 0.8 * k.w;
        data = vec4(1.6 + 0.3 * u, h.w, fract(g.y * 7.7), g.w);
      }
      return;
    }
    if (h.y < 0.50){
      int j = min(int(h.z * uNF), NFMAX - 1);
      vec4 A = uFA[j], B = uFB[j];
      float u = pow(h.w, 0.75);
      when = B.y + B.x * (1.0 - u);
      sp = A.z * (0.2 + 0.8 * pow(u, 0.85)) * (0.68 + 0.5 * g.w);
      el = A.y + 0.3 * (1.0 - u) + (k.y - 0.5) * 0.3;
      az = A.x + B.z * (1.0 - u) * (1.0 - u) * 2.0 + (k.x - 0.5) * 0.34;
      r0 = A.w;
      spread = B.w * 2.4;
    } else {
      when = h.x * h.x * 0.12;
      az = h.z < 0.5 ? ${DOWNRANGE.toFixed(4)} + (h.z - 0.25) * 6.0 : TAU * h.z;
      el = radians(mix(18.0, 72.0, h.w));
      sp = 2.5 + 8.0 * g.x * g.x;
      r0 = 0.35 + 0.5 * g.y;
      spread = 0.05;
    }
    if (uHit >= when && uHit < when + dt * 1.5){
      vec3 d = vec3(cos(az), 0.0, sin(az));
      vec3 jit = sphereDir(k.xy) * pow(k.z, 0.6);
      pos = d * r0 + vec3(0.0, 0.05, 0.0) + jit * spread * 1.1;
      vel = vec3(d.x * cos(el), sin(el), d.z * cos(el)) * sp + jit * (0.1 + sp * 0.045);
      age = 0.0;
      life = 0.8 + 1.8 * g.z * k.w;
      data = vec4(h.y >= 0.54 ? 1.05 + 0.4 * g.x : g.x, h.w, fract(g.y * 7.7), g.w);
    }
    return;
  }
  if (age >= life) return;
  float sz = fract(data.w * 7.31);
  float drag = data.x >= 4.0 ? mix(4.2, 2.2, sz * sz) : data.x > 1.55 && data.x < 1.95 ? 2.6 : mix(0.95, 0.42, sz * sz);
  vel *= exp(-drag * dt);
  vel.y -= ${GRAV.toFixed(2)} * dt;
  if (inFluid(pos)) vel += (fluidVel(pos) - vel) * min(1.0, (data.x >= 4.0 ? 0.25 : drag * 0.7) * dt);
  vel += curlT(pos * 0.8 + data.y * 3.0) * (1.0 - sz) * 0.7 * dt;
  if (data.x > 1.55 && data.x < 1.95) vel += curlT(pos * 1.7 + data.z * 11.0) * 11.0 * dt;
  pos += vel * dt;
  if (vel.y < 0.0){
    float gh = groundAt(pos.xz);
    if (pos.y < gh){ pos.y = gh; vel = vec3(0.0); age = max(age, life - 0.2); }
  }
}`;

  const DIRT_LOOK = `
uniform vec3 uSunCol, uSkyAmb;
uniform float uHit;
uniform vec3 uSunDirL;
float cloudSun(vec3 p){ return mix(0.3, 1.0, exp(-(fluidScal(p + uSunDirL * 0.2).z * 1.6 + fluidScal(p + uSunDirL * 0.65).z * 2.4))); }
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float sz = fract(data.w * 7.31);
  vec3 alb = mix(vec3(0.095, 0.067, 0.047), vec3(0.29, 0.222, 0.155), sq(fract(data.w * 3.7)));
  float face = abs(fract(data.y * 13.0 + age * (0.3 + data.x)) * 2.0 - 1.0);
  float cs = cloudSun(pos);
  vec3 lit = alb * (uSunCol * (0.22 + 0.6 * face * face) * cs + mix(vec3(0.34, 0.23, 0.16), uSkyAmb, smoothstep(0.35, 0.95, cs))) + vec3(0.03, 0.019, 0.012);
  float hotG = step(0.965, data.z) * exp(-uHit * 2.6);
  lit += blackbodyColor(1550.0) * hotG * 1.5;
  float fade = smoothstep(0.0, 0.03, age) * (1.0 - smoothstep(0.65, 1.0, age / life));
  float late = smoothstep(1.2, 2.0, uHit) * (data.x > 1.0 && data.x <= 1.5 ? smoothstep(2.0, 3.0, uHit) : 1.0);
  fade *= 1.0 - late * max(1.0 - smoothstep(0.55, 0.85, sz), smoothstep(1.4, 2.4, pos.y));
  float tan_ = step(0.5, fract(data.w * 17.9)) * smoothstep(0.2, 1.0, fract(data.y * 5.3));
  lit = mix(lit, vec3(0.3, 0.19, 0.105) * (uSunCol * 0.28 * cs + 0.35), tan_ * 0.6 * (1.0 - hotG));
  alpha = 0.78 * fade * mix(0.45, 1.0, sq(fract(data.w * 9.7)));
  size = 0.0028 + 0.026 * pow(sz, 7.0) + 0.0045 * sz * sz;
  stretch = hotG > 0.05 ? 2.8 : 0.7;
  float spd = length(vel);
  if (data.x <= 1.0){ alpha *= mix(0.08, 1.0, smoothstep(0.45, 0.92, sz)) * mix(0.4, 1.0, smoothstep(0.9, 4.0, spd)); size *= 0.6 + 0.75 * fract(data.w * 11.3); stretch = mix(1.5, 3.2, smoothstep(1.2, 5.0, spd)); }
  if (data.x >= 4.0){
    float u = age / life;
    alpha = 0.085 * smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.35, 0.95, u)) * smoothstep(0.05, 0.3, pos.y);
    lit = mix(vec3(0.08, 0.054, 0.036), vec3(0.2, 0.15, 0.104), data.z) * (uSunCol * (0.25 + 0.5 * face) * cloudSun(pos) + uSkyAmb * 1.1) + vec3(0.03, 0.022, 0.018);
    size = 0.008 + 0.018 * sz * sz;
    stretch = 1.4;
    color = lit * alpha;
    return;
  }
  if (data.x >= 3.0){
    float u = age / life;
    alpha = (data.z > 0.5 ? 0.34 : 0.21) * smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.35, 1.0, u));
    lit = data.z > 0.5 ? vec3(0.62, 0.64, 0.66) * (uSunCol * 0.3 + uSkyAmb * 1.4) : mix(vec3(0.2, 0.13, 0.08), vec3(0.34, 0.24, 0.15), data.y) * (uSunCol * 0.45 + uSkyAmb);
    size = (data.z > 0.5 ? 0.014 + 0.026 * u : 0.016 + 0.05 * u) * (0.6 + 0.8 * fract(data.w * 5.1));
    stretch = 0.0;
    color = lit * alpha;
    return;
  }
  if (data.x > 1.55 && data.x < 1.95){
    float tip = (data.x - 1.6) / 0.3;
    lit = mix(vec3(0.06, 0.038, 0.024), vec3(0.17, 0.11, 0.07), data.y) * (uSunCol * (0.2 + 0.6 * face) * cloudSun(pos) + uSkyAmb * 1.1) + vec3(0.022, 0.014, 0.009)
        + blackbodyColor(1450.0) * 1.2 * exp(-uHit * 9.0) * (1.0 - tip);
    alpha = 0.66 * fade * (1.0 - smoothstep(0.6, 1.2, uHit)) * mix(0.35, 1.0, sq(fract(data.w * 9.7)));
    size = mix(0.048, 0.012, tip) * (0.4 + 1.1 * sq(fract(data.w * 4.3))) * (1.0 + 0.7 * exp(-uHit * 5.0));
    stretch = 1.3;
    color = lit * alpha;
    return;
  }
  if (data.x > 1.5){
    alpha = 0.6 * fade * mix(0.15, 1.0, smoothstep(0.3, 0.85, sz));
    lit = mix(vec3(0.16, 0.1, 0.062), vec3(0.42, 0.3, 0.18), sz) * (uSunCol * 0.55 + uSkyAmb);
    size = 0.004 + 0.008 * sz * sz;
    stretch = 1.2;
  }
  if (data.x > 1.0 && data.x <= 1.5){
    float hot = step(0.8, data.z) * exp(-uHit * 3.0);
    lit = mix(vec3(0.05, 0.033, 0.022), vec3(0.16, 0.11, 0.07), sq(fract(data.w * 3.7))) * (uSunCol * (0.2 + 0.75 * face * face) * cloudSun(pos) + uSkyAmb) + vec3(0.02, 0.012, 0.008)
        + blackbodyColor(1500.0) * hot * 2.2;
    alpha = 0.96 * fade * (1.0 - smoothstep(2.4, 3.4, uHit));
    size = 0.007 + 0.05 * pow(fract(data.w * 5.3), 4.0) * sqrt(fract(data.w * 2.9));
    alpha *= mix(0.22, 1.0, smoothstep(0.014, 0.028, size)) * mix(0.6, 1.0, smoothstep(0.8, 3.0, spd));
    stretch = mix(1.35, 2.4, smoothstep(2.0, 6.0, spd));
  }
  color = lit * alpha;
}`;

  const SPALL_UPDATE = `
${GROUNDFN}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (life <= 0.0){
    vec4 h = rnd4(id, 5), g = rnd4(id, 6);
    bool jet = h.y > 0.88;
    float when = jet ? h.x * h.x * 0.14 : h.x * h.x * h.x * 0.7;
    if (uHit >= when && uHit < when + dt * 1.5){
      float az, el, sp, span;
      if (jet){
        vec4 j = hashI4(uvec4(uint(floor(g.w * 11.0)), 29u, 31u, 37u));
        az = TAU * j.x + (h.z - 0.5) * (0.18 + 0.3 * j.w);
        el = radians(mix(8.0, 56.0, j.y) + (h.w - 0.5) * 18.0);
        sp = (6.0 + 12.0 * j.z) * (0.4 + 0.6 * g.x);
        span = 0.2 + 0.5 * g.z * g.z;
      } else {
        vec4 j = hashI4(uvec4(uint(floor(g.w * 14.0)), 13u, 17u, 19u));
        az = h.y < 0.55 ? TAU * j.x + (h.z - 0.5) * 0.3 : TAU * h.z;
        el = radians(mix(18.0, 78.0, h.y < 0.55 ? j.y : h.w));
        sp = 2.0 + 6.0 * pow(g.x, 1.5);
        span = 0.4 + 2.6 * g.z * g.z;
      }
      pos = vec3(cos(az) * 0.5 * g.y, 0.1, sin(az) * 0.5 * g.y);
      vel = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)) * sp;
      age = 0.0;
      life = span;
      data = vec4(g.w, h.w, g.y, jet ? 1.0 : 0.0);
    }
    return;
  }
  if (age >= life) return;
  vel *= exp(-(data.w > 0.5 ? 1.7 : 0.5) * dt);
  vel.y -= ${GRAV.toFixed(2)} * dt;
  vel += curlT(pos * 0.9 + data.y * 3.0) * 1.2 * dt;
  pos += vel * dt;
  if (vel.y < 0.0){
    float gh = groundAt(pos.xz);
    if (pos.y < gh){ pos.y = gh; vel.y *= -0.3; vel.xz *= 0.5; age += 0.2 * life; }
  }
}`;

  const SPALL_LOOK = `
uniform float uHit;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  bool jet = data.w > 0.5;
  float bright = 0.3 + 1.6 * data.y * data.y * data.y;
  color = blackbodyColor(mix(jet ? 2100.0 : 2500.0, 1100.0, pow(u, 0.6))) * mix(jet ? 3.0 : 4.0, 0.4, pow(u, 0.45)) * bright * (1.0 - smoothstep(0.6, 1.0, u));
  color *= (1.0 - smoothstep(0.7, 1.5, uHit)) * smoothstep(0.012, 0.06, uHit);
  if (data.x > 0.4 && !jet && uHit > 0.3) { size = 0.0; return; }
  if (!jet) color *= 0.7;
  size = mix(jet ? 0.007 : 0.004, jet ? 0.018 : 0.015, data.x * data.x * data.x) * (1.0 - 0.4 * u);
  stretch = jet ? 2.8 : 2.4;
}`;

  const ABLATE_UPDATE = `
uniform vec3 uStart, uDir;
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (life <= 0.0){
    vec4 h = rnd4(id, 8), g = rnd4(id, 9);
    bool flare = id < 10;
    float when = flare ? (id < 5 ? ${FLARES[0].toFixed(3)} : ${FLARES[1].toFixed(3)}) + 0.03 * h.x : h.x * ${T_HIT.toFixed(3)};
    if (t >= when - dt * 0.5 && t < when + dt){
      float a = ${PATH.toFixed(2)} - ${SPEED.toFixed(2)} * (${T_HIT.toFixed(3)} - t);
      bool frag = h.w > 0.975;
      vec3 sd = sphereDir(g.xy);
      pos = uStart + uDir * (a - 0.24 - 0.2 * h.y) + sd * 0.08 * g.z;
      vel = uDir * ${SPEED.toFixed(2)} * (frag ? 0.45 + 0.4 * g.w : 0.16 * g.w * g.w) + sd * (frag ? 0.7 + 1.1 * h.z : 0.2 + 1.1 * h.z * h.z);
      age = 0.0;
      life = frag ? 0.35 + 0.8 * h.y : 0.15 + 1.3 * g.z * g.z * g.z;
      data = vec4(h.y, h.z, frag ? 1.0 : 0.0, g.w);
      if (flare){
        vel = uDir * ${SPEED.toFixed(2)} * (0.45 + 0.3 * g.w) + sd * (0.5 + 0.6 * h.z);
        life = 0.55 + 0.3 * h.y;
        data.z = 2.0;
      }
    }
    return;
  }
  if (age >= life) return;
  vel *= exp(-(data.z > 1.5 ? 1.3 : data.z > 0.5 ? 0.5 : 2.2) * dt);
  vel.y -= 0.8 * dt;
  vel += curlT(pos * 1.3 + data.y * 4.0) * 1.6 * dt;
  pos += vel * dt;
  if (pos.y < 0.03){ age = life; }
}`;

  const ABLATE_LOOK = `
uniform float uHit;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  bool frag = data.z > 0.5;
  float fl = 0.6 + 0.4 * sin(age * (40.0 + 60.0 * data.x) + data.y * 50.0);
  color = blackbodyColor(mix(2700.0, 1200.0, pow(u, 0.6))) * mix(4.5, 0.4, pow(u, 0.45)) * fl * (1.0 - smoothstep(0.7, 1.0, u));
  color *= 1.0 - smoothstep(0.05, 0.3, uHit);
  if (data.z > 1.5){
    float c = saturate(age / 0.42);
    color = blackbodyColor(mix(2300.0, 1050.0, pow(c, 0.7))) * mix(6.0, 0.6, pow(c, 0.5)) * fl * (1.0 - smoothstep(0.75, 1.0, u)) * (1.0 - smoothstep(0.05, 0.3, uHit));
    size = 0.014 + 0.01 * data.x; stretch = 2.4;
    return;
  }
  if (frag){ color *= 1.5; size = 0.012 + 0.014 * data.x; stretch = 1.5; }
  else { size = data.w > 0.55 ? 0.0 : 0.004 + 0.018 * data.w; stretch = 1.8; }
}`;

  const EMBER_UPDATE = `
${GROUNDFN}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  vec4 h = rnd4(id, 11);
  if (life <= 0.0){
    float when = 0.25 + h.x * h.x * 4.5;
    if (uHit >= when && uHit < when + dt * 1.5){
      vec4 g = rnd4(id, 12);
      vec3 d = sphereDir(g.xy);
      float y = 0.3 + min(when, 2.5) * 1.6 * g.z;
      pos = vec3(0.0, y, 0.0) + d * vec3(1.6, 0.8, 1.6) * pow(g.w, 0.5);
      pos.y = max(pos.y, 0.08);
      vel = fluidVel(pos) + d * 0.7;
      age = 0.0;
      life = 1.5 + 4.0 * h.w;
      data = vec4(h.y, h.z, g.z, 0.0);
    }
    return;
  }
  if (age >= life) return;
  vec3 target = inFluid(pos) ? fluidVel(pos) : vec3(0.25, -0.1, 0.05);
  vel += (target - vel) * min(1.0, 2.0 * dt);
  vel.y -= 0.4 * dt * (0.3 + data.x);
  vel += curlT(pos * 1.1 + data.y * 5.0 + vec3(0.0, -t * 0.25, 0.0)) * 2.4 * dt;
  pos += vel * dt;
  if (vel.y < 0.0){ float gh = groundAt(pos.xz); if (pos.y < gh){ pos.y = gh; vel = vec3(0.0); } }
}`;

  const EMBER_LOOK = `
uniform float uHit;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float tw = 0.5 + 0.5 * sin(age * (6.0 + 12.0 * data.x) + data.y * 60.0);
  color = blackbodyColor(mix(1700.0, 1050.0, u)) * 0.9 * tw * (1.0 - smoothstep(0.55, 1.0, u)) * smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(1.0, 1.7, uHit));
  size = 0.002 + 0.0035 * data.z * data.z;
  stretch = 1.4;
}`;

  const WISP_UPDATE = `
#define NFIRE ${NFIRE}
#define NTHERM ${NTHERM}
#define NGUST ${NGUST}
uniform vec4 uFires[NFIRE];
uniform vec4 uTherm[NTHERM];
uniform vec4 uGust[NGUST];
uniform float uNFire, uHit;
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  int role = id % 8;
  bool dead = life <= 0.0 || age >= life;
  vec4 h = rnd4(id, 21);
  if (role >= 5 && role < 7){
    vec4 F = uTherm[(id / 8) % NTHERM];
    if (dead){
      vec4 g = rnd4(id, 30 + uStepIndex % 499);
      float start = 0.05 + 0.25 * F.w + 0.2 * h.x;
      if (uHit < start || uHit > 1.7 || g.w > dt * 6.0){ life = 0.0; return; }
      pos = F.xyz + (g.xyz - 0.5) * vec3(0.05, 0.02, 0.05);
      vel = vec3(0.02, 0.12 + 0.16 * h.y, 0.0) + (g.zxy - 0.5) * 0.06;
      age = 0.0;
      life = 1.1 + 1.0 * h.z;
      vel.x = 0.05;
      vel.y = 0.17 + 0.2 * h.y;
      data = vec4(g.z, g.x, h.y, 2.0);
      return;
    }
  } else if (role == 7){
    vec4 F = uGust[(id / 8) % NGUST];
    if (dead){
      float arrive = length(F.xz) / (${BLAST_V.toFixed(2)} * 0.75) + 0.12 * F.w + 0.18 * h.x;
      if (uHit < arrive || uHit > arrive + 0.1){ life = 0.0; return; }
      vec4 g = rnd4(id, 30 + uStepIndex % 499);
      vec3 away = normalize(vec3(F.x, 0.0, F.z));
      pos = F.xyz + (g.xyz - 0.5) * vec3(0.5, 0.05, 0.4);
      vel = away * (0.7 + 1.1 * g.w) + vec3(0.0, 0.02 + 0.09 * h.y, 0.0);
      age = 0.0;
      life = 0.7 + 0.9 * h.z;
      data = vec4(g.z, g.x, h.y, 3.0);
      return;
    }
    vel *= exp(-1.6 * dt);
  } else {
    int kf = id / 8 * 5 + role, nf = max(int(uNFire), 1);
    bool big = kf % 2 == 0 && nf > 12;
    vec4 F = uFires[big ? (kf / 2) % 10 : (kf / 2) % nf];
    if (dead){
      if (uNFire < 0.5 || uHit < F.w + h.x * (big ? 5.0 : 3.0)){ life = 0.0; return; }
      vec4 g = rnd4(id, 30 + uStepIndex % 499);
      float vent = step(F.y, -0.2);
      if (big){
        pos = F.xyz + vec3(g.x - 0.5, 0.0, g.y - 0.5) * 0.03;
        vel = vec3(0.02, 0.34 + 0.14 * g.z, 0.01);
        age = 0.0;
        life = 3.6 + 2.0 * g.w;
        data = vec4(g.y, g.x, h.y, -1.0);
        return;
      }
      pos = F.xyz + vec3(g.x - 0.5, 0.0, g.y - 0.5) * (0.03 + 0.18 * vent);
      vel = vec3(0.05, 0.22 + 0.2 * g.z, 0.02);
      age = 0.0;
      life = 3.2 + 2.6 * g.w;
      data = vec4(g.y, g.x, h.y, vent);
      return;
    }
  }
  vel += curlT(pos * 1.9 + data.y * 3.0 - vec3(0.0, t * 0.2, 0.0)) * (role == 7 ? 0.3 : 0.75) * dt;
  if (role < 5) vel += curlT(pos * 0.7 + 7.0 - vec3(0.0, t * 0.1, 0.0)) * 0.6 * dt;
  if (role != 7) vel.x += (0.36 - vel.x) * min(1.0, 0.55 * dt);
  pos += vel * dt;
}`;

  const WISP_LOOK = `
uniform vec3 uSunCol, uSkyAmb;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  vec3 c; float a;
  if (data.w > 2.5){
    a = 0.0;
    c = vec3(0.3, 0.21, 0.13) * (uSunCol * (0.2 + 0.3 * data.y) + uSkyAmb * 1.2);
    size = (0.025 + 0.085 * u) * (0.6 + 0.8 * data.x);
    stretch = 4.0;
  } else if (data.w > 1.5){
    a = 0.34 * smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.4, 1.0, u));
    c = mix(vec3(0.04, 0.032, 0.028), vec3(0.22, 0.19, 0.17), u) * (uSunCol * (0.08 + 0.35 * smoothstep(0.3, 0.8, data.y)) + uSkyAmb * 1.2);
    size = 0.016 + 0.085 * u * (0.6 + 0.8 * data.z);
    stretch = 0.0;
  } else if (data.w < -0.5){
    a = 0.36 * smoothstep(0.0, 0.03, u) * (1.0 - smoothstep(0.3, 1.0, u));
    float lit = 0.3 + 0.25 * data.y;
    c = mix(vec3(0.075, 0.058, 0.048), vec3(0.3, 0.255, 0.225), smoothstep(0.05, 0.85, u)) * (uSunCol * (0.08 + 0.5 * lit) + uSkyAmb * 1.25);
    c += vec3(0.9, 0.26, 0.035) * (1.0 - smoothstep(0.0, 0.1, u)) * 0.9;
    size = mix(0.04, 0.3, pow(u, 0.9)) * (0.6 + 0.9 * data.z);
    stretch = 0.0;
  } else {
    float vent = data.w;
    a = (vent > 0.5 ? 0.24 : 0.34) * smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.35, 1.0, u));
    float lit = smoothstep(0.3, 0.8, data.y);
    c = mix(vec3(0.035, 0.028, 0.025), vec3(0.25, 0.215, 0.195), smoothstep(0.0, 0.8, u)) * (uSunCol * (0.06 + 0.5 * lit) + uSkyAmb * 1.25);
    c += vec3(0.8, 0.22, 0.03) * (1.0 - smoothstep(0.0, 0.1, u)) * (0.6 + 0.8 * vent);
    size = mix(0.034, 0.34, pow(u, 0.8)) * (0.65 + 0.7 * data.z) * (1.0 + 0.5 * vent);
    stretch = 0.0;
  }
  color = c * a;
  alpha = a;
}`;

  const NEAR_VS = `
#include <camera>
${WORLD}
${NEAR_DEF}
layout(location = 0) in vec3 aPos;
uniform sampler2D uHeight, uNearH;
out vec3 vWorld;
void main(){
  vec2 uv = aPos.xy;
  vec2 p = mix(NEAR_MIN, NEAR_MAX, uv);
  float edge = smoothstep(0.02, 0.35, min(min(p.x - NEAR_MIN.x, NEAR_MAX.x - p.x), min(p.y - NEAR_MIN.y, NEAR_MAX.y - p.y)));
  float h = mix(textureLod(uHeight, warpUV(p), 0.0).r - 0.004, textureLod(uNearH, uv, 0.0).r, edge);
  vWorld = vec3(p.x, h, p.y);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;

  const FARTREE_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aI0;
layout(location = 3) in vec4 aI1;
out vec3 vWorld; out vec3 vN; out vec3 vBase; out vec4 vInfo;
void main(){
  mat2 Y = rot2(aI1.x);
  vec3 lp = aPos * aI0.w, n = aNormal;
  lp.xz = Y * lp.xz;
  n.xz = Y * n.xz;
  vWorld = aI0.xyz + lp; vN = n; vBase = aI0.xyz; vInfo = vec4(aPos.y, aI1.y, aI1.z, aI1.w);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;
  const FARTREE_FS = `
#include <camera>
#include <sdf>
${WORLD}
${SKY}
${LIGHTS}
${DUSTSHADOW}
uniform sampler2D uShadeF;
uniform vec3 uSunCol, uSkyAmb;
in vec3 vWorld; in vec3 vN; in vec3 vBase; in vec4 vInfo;
out vec4 o;
void main(){
  vec3 n = normalize(vN);
  vec3 v = normalize(uCamPos - vWorld);
  float t = vInfo.y, kind = vInfo.w;
  vec3 alb = kind < 0.5 ? mix(vec3(0.012, 0.026, 0.016), vec3(0.036, 0.05, 0.02), t)
           : kind < 1.5 ? mix(vec3(0.03, 0.05, 0.015), vec3(0.1, 0.085, 0.02), t) : mix(vec3(0.13, 0.08, 0.014), vec3(0.2, 0.12, 0.022), t);
  float vis = textureLod(uShadeF, warpUV(vBase.xz), 0.0).r * cloudShade(vWorld) * dustShadow(vWorld);
  float ao = 0.28 + 0.72 * smoothstep(0.05, 0.85, vInfo.x);
  vec3 col = alb * (uSunCol * saturate((dot(n, uSunDir) + 0.3) / 1.3) * vis * ao * 1.4 + uSkyAmb * ao * (0.65 + 0.35 * n.y));
  col += alb * uSunCol * pow(1.0 - abs(dot(n, v)), 2.0) * vis * saturate(dot(-v, uSunDir) + 0.55) * 1.1;
  col += alb * pointLights(vWorld, n);
  col = applyHaze(col, vWorld, uCamPos);
  o = vec4(col, 1.0);
}`;

  const BRIDGE_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aOffset;
layout(location = 3) in vec4 aQuat;
out vec3 vWorld; out vec3 vN; out vec3 vLocal;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 w = aOffset.xyz + qrot(aQuat, aPos * aOffset.w);
  vWorld = w; vN = qrot(aQuat, aNormal); vLocal = aPos;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;
  const BRIDGE_FS = `
#include <camera>
#include <color>
#include <sdf>
#include <noise>
${SKY}
${LIGHTS}
${DUSTSHADOW}
uniform vec3 uSunCol, uSkyAmb;
uniform float uWaterY;
in vec3 vWorld; in vec3 vN; in vec3 vLocal;
out vec4 o;
void main(){
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  float course = floor(vLocal.y / 0.0075);
  float block = floor(vLocal.x / 0.019 + 0.5 * mod(course, 2.0));
  vec3 alb = vec3(0.46, 0.36, 0.245) * (0.72 + 0.56 * hashI3(ivec3(int(block) + 400, int(course) + 90, int(vLocal.z > 0.0))).x);
  alb *= 0.82 + 0.36 * vnoise(vWorld * 90.0);
  alb = mix(alb, vec3(0.1, 0.11, 0.05), smoothstep(0.55, 0.75, vnoise(vWorld * 37.0)) * 0.5);
  alb *= 1.0 - 0.55 * smoothstep(0.014, 0.002, vWorld.y - uWaterY);
  if (n.y > 0.7) alb = vec3(0.4, 0.32, 0.22) * (0.85 + 0.3 * vnoise(vWorld * 140.0));
  float ao = n.y < -0.3 ? 0.25 : 1.0;
  float vis = dustShadow(vWorld) * cloudShade(vWorld);
  vec3 col = alb * (uSunCol * max(dot(n, uSunDir), 0.0) * vis * ao * 1.3 + uSkyAmb * ao * (0.8 + 0.3 * n.y) + vec3(0.15, 0.1, 0.06) * ao * (1.0 - 0.6 * n.y));
  vec3 v = normalize(uCamPos - vWorld);
  col += rimLight(n, v, uSunCol) * (alb * 0.8 + 0.01) * vis;
  col += alb * pointLights(vWorld, n);
  o = vec4(applyHaze(col, vWorld, uCamPos), 1.0);
}`;

  const FOOT_VS = `
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aI0;
layout(location = 3) in vec4 aI1;
out vec3 vQ;
void main(){
  vec2 lc = aPos.xy * aI0.zw * 1.5;
  float c = cos(aI1.x), s = sin(aI1.x);
  vec2 w = aI0.xy + vec2(c * lc.x - s * lc.y, s * lc.x + c * lc.y);
  vQ = vec3(aPos.xy * 1.5, aI1.y);
  gl_Position = vec4(w / 16.0, 0.0, 1.0);
}`;
  const FOOT_FS = `
in vec3 vQ;
out vec4 o;
void main(){ o = vec4(vQ.z * smoothstep(1.5, 0.5, length(vQ.xy))); }`;

  const BLAZE_VS = `
#include <camera>
#include <common>
#include <noise>
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aI0;
layout(location = 3) in vec4 aI1;
layout(location = 4) in vec4 aI2;
uniform float uHit;
uniform vec3 uSunDir;
out vec3 vWorld;
out vec4 vQ;
flat out vec4 vC;
flat out vec2 vS;
out vec3 vL;
float riseOf(float seed){ return 0.44 + 0.3 * fract(seed * 5.7); }
float widthAt(float y){ return aI1.y * (1.0 + 2.2 * aI2.w * smoothstep(aI0.w * 0.62, aI0.w, y)) + (0.07 + 0.07 * aI2.w) * max(y, 0.0); }
vec3 column(float y){
  float seed = aI1.x, r = riseOf(seed), k = smoothstep(0.0, 0.7, y);
  float bend = y - 0.35 * (1.0 - exp(-y / 0.35));
  vec3 p = aI0.xyz + vec3(aI2.x * bend, y, aI2.y * bend);
  float f = 1.1 + 1.9 * fract(seed * 3.3), s = (y - uHit * r) * f;
  p.x += (vnoise2(vec2(s, seed * 7.0)) - 0.5) * (0.18 + 0.42 * fract(seed * 9.1)) * k;
  p.x += (vnoise2(vec2(s * 3.1, seed * 3.0 + 4.0)) - 0.5) * 0.08 * k;
  p.z += (vnoise2(vec2(s, seed * 7.0 + 9.0)) - 0.5) * 0.3 * k;
  return p;
}
void main(){
  float H = clamp(riseOf(aI1.x) * (uHit - aI1.z), 0.0, aI0.w);
  float top = H > 0.0 ? max(H + 0.14, 2.6 * min(aI1.y * 1.5 + 0.03, 0.36)) : 0.14;
  float y = mix(-0.14, top, aPos.x);
  vec3 p = column(max(y, 0.0)) + vec3(0.0, min(y, 0.0), 0.0);
  vec3 view = normalize(uCamPos - p);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), view));
  if (side.x < 0.0) side = -side;
  float w = max(widthAt(max(y, 0.0)) * 2.7, 2.1 * min(aI1.y * 1.5 + 0.03, 0.36));
  vec3 wp = p + side * aPos.y * w;
  vWorld = wp;
  vQ = vec4(aPos.y * w, y, aI1.x, H > 0.01 ? aI1.w : 0.0);
  vC = vec4(aI1.y, H, riseOf(aI1.x), aI2.z);
  vS = vec2(aI2.w, aI0.w);
  vL = vec3(dot(uSunDir, side), uSunDir.y, dot(uSunDir, view));
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;
  const BLAZE_FS = `
#include <camera>
#include <common>
#include <color>
#include <noise>
#include <scenedepth>
${SKY}
uniform vec3 uSunCol, uSkyAmb;
uniform float uHit;
uniform sampler2D uVolC, uVolA;
in vec3 vWorld; in vec4 vQ; flat in vec4 vC; flat in vec2 vS; in vec3 vL;
out vec4 o;
vec4 flameAt(float x, float y, float seed, float w, float grow){
  float W = min(w * 1.25 + 0.025, 0.28) * mix(0.35, 1.0, grow) * (0.5 + 0.62 * fract(seed * 4.71) * fract(seed * 4.71)), t = uHit;
  vec2 q = vec2(x, y * 1.4) / W;
  if (abs(q.x) > 2.0 || q.y > 2.2 || q.y < -0.45) return vec4(0.0);
  float c1 = vnoise2(vec2(x * 9.0 + seed * 7.0, y * 6.0 - t * 2.6)) - 0.5;
  float c2 = vnoise2(vec2(x * 21.0 - seed * 5.0, y * 13.0 - t * 4.6)) - 0.5;
  float lick = smoothstep(-0.2, 1.1, q.y);
  vec2 s = vec2(q.x + (c1 * 0.4 + c2 * 0.22) * lick, q.y - c2 * 0.2 * lick);
  float wide = 1.0 - smoothstep(0.5, 1.6, abs(s.x) * (1.0 + 0.4 * saturate(s.y)));
  float tall = vnoise2(vec2(s.x * 3.6 + seed * 13.0, s.y * 0.18 - t * 1.08));
  float heat = 1.3 * wide * (1.0 - max(s.y, 0.0) / (0.6 + 1.5 * smoothstep(0.2, 0.8, tall))) * smoothstep(-0.3, 0.12, q.y + c2 * 0.3);
  float n1 = vnoise2(vec2(s.x * 4.6 + seed * 9.0, s.y * 0.5 - t * 1.9)) - 0.5, n2 = vnoise2(vec2(s.x * 11.0 - seed * 3.0, s.y * 1.2 - t * 3.3)) - 0.5;
  float f0 = max(heat, 0.0) * (1.0 + 1.9 * n1 + 1.1 * n2);
  float heart = smoothstep(0.5, 1.5, f0), glow = 0.75 * exp(-sq((f0 - 0.5) / 0.15)) + 0.22 * heart + 0.5 * heart * heart;
  float hotness = saturate(0.12 + 0.95 * heart + 0.7 * n2), f = saturate(glow);
  float flick = 0.8 + 0.4 * vnoise2(vec2(t * 8.0 + seed * 31.0, seed * 5.0));
  vec3 fire = blackbodyColor(mix(1330.0, 2050.0, hotness)) * glow * (0.3 + 1.1 * hotness) * 0.85 * flick;
  fire += vec3(0.11, 0.032, 0.007) * exp(-dot(q, q) * 1.4) * flick * smoothstep(-0.2, 0.1, q.y);
  return vec4(fire, f * 0.5);
}
void main(){
  if (vQ.w <= 0.0) discard;
  float dist = length(vWorld - uCamPos);
  vec2 uv = gl_FragCoord.xy / uViewport;
  float vis = smoothstep(-0.03, 0.1, sceneDistance(uv) - dist);
  if (vis <= 0.0) discard;
  float x = vQ.x, y = vQ.y, seed = vQ.z;
  float RISE = vC.z, spread = vS.x, full = vS.y;
  float SP = clamp(vC.x * 0.95, 0.048, 0.13);
  float m = y - RISE * uHit, k0 = floor(m / SP);
  float wHere = vC.x * (1.0 + 2.2 * spread * smoothstep(full * 0.62, full, y)) + (0.07 + 0.07 * spread) * max(y, 0.0);
  int J = int(min(ceil(wHere * 2.2 / SP) + 1.0, 11.0));
  float clear = 1.0, wsum = 0.0;
  vec3 nsum = vec3(0.0);
  float S = SP / 0.072;
  for (int j = -J; j <= J; j++){
    float k = k0 + float(j);
    float yk0 = (k + 0.5) * SP + RISE * uHit;
    float keep = mod(k, 2.0) > 0.5 ? 1.0 - smoothstep(0.2 * S, 0.55 * S, yk0) : mod(floor(k * 0.5), 2.0) > 0.5 ? 1.0 - smoothstep(0.75 * S, 1.3 * S, yk0) : 1.0;
    if (keep <= 0.001) continue;
    vec3 h = hash33(vec3(k + 137.0, seed * 17.0 + 3.0, 5.0));
    float yk = yk0 + (h.z - 0.5) * 0.9 * SP;
    if (yk < -0.02 || yk > vC.y) continue;
    float top = smoothstep(full * 0.62, full, yk) * spread;
    float wk = vC.x * (1.0 + 2.2 * top) + (0.07 + 0.07 * spread) * yk;
    float r = wk * (0.5 + 0.85 * h.y * h.y + 0.2 * h.x) * mix(0.55, 1.0, smoothstep(0.0, 0.22, yk)) * (1.0 - 0.3 * smoothstep(vC.y - 0.35, vC.y, yk));
    float cx = (h.x - 0.5) * wk * (1.9 + 1.8 * top);
    vec2 d = vec2(x - cx, y - yk);
    d *= vec2(1.0 / (1.0 + 0.9 * top), 1.0 + 0.6 * top);
    if (dot(d, d) > 2.4 * r * r) continue;
    vec2 q = d / r;
    vec2 n2 = vec2(vnoise2(q * 2.1 + vec2(k * 7.1, seed * 5.0 + uHit * 0.5)), vnoise2(q * 2.1 + vec2(k * 3.7 + 9.0, uHit * 0.7))) - 0.5;
    float fine = vnoise2(q * 5.2 + vec2(k * 3.7 + 4.0, uHit * 0.9)) - 0.5;
    float l = length(q + n2 * 0.7) - fine * 0.42;
    float a = (1.0 - smoothstep(0.62, 1.08, l)) * keep * mix(1.0, 0.4 + 0.65 * fract(h.z * 7.3), smoothstep(0.1, 0.45, yk));
    if (a <= 0.001) continue;
    float nz = sqrt(max(1.0 - min(dot(q, q), 1.0), 0.05));
    float w = a * exp((nz * r + h.z * r * 0.6) * 2.2 / max(vC.x, 0.04));
    nsum += normalize(vec3(q + n2 * 1.3 + fine * 0.6, nz)) * w; wsum += w;
    clear *= 1.0 - a * 0.86;
  }
  float alpha = 1.0 - clear;
  float age = vC.y / max(RISE, 0.1);
  vec4 fl = flameAt(x, y, seed, vC.x, smoothstep(0.0, 0.5, age)) * vQ.w * smoothstep(0.0, 0.4, age);
  if (alpha < 0.004 || wsum <= 0.0){
    if (dot(fl, vec4(1.0)) < 0.004) discard;
    float gD = textureLod(uVolA, uv, 0.0).r, gT = textureLod(uVolC, uv, 0.0).a;
    o = fl * mix(1.0, gT, smoothstep(-0.7, 0.4, dist - gD)) * vis;
    return;
  }
  vec3 N = normalize(nsum / wsum);
  vec2 Ls = normalize(vL.xy + vec2(1e-4, 0.0));
  float toward = dot(N.xy, Ls);
  float diff = saturate(0.34 + 0.8 * toward);
  float rim = pow(1.0 - saturate(N.z), 1.5) * smoothstep(0.15, 0.9, toward);
  float shade = cloudShade(vWorld);
  float soot = vC.w;
  vec3 alb = mix(mix(vec3(0.15, 0.115, 0.085), vec3(0.03, 0.023, 0.019), soot), mix(vec3(0.4, 0.33, 0.265), vec3(0.17, 0.138, 0.118), soot), smoothstep(0.12, 0.85 * full, y));
  float mott = vnoise2(vec2(x * 23.0 + seed * 7.0, (y - RISE * uHit) * 19.0));
  alb *= 0.72 + 0.56 * mott;
  vec3 col = alb * (uSunCol * (0.05 + 0.7 * diff * diff + 0.7 * rim) * shade + mix(uSkyAmb, vec3(0.22, 0.2, 0.2), 0.45) * (0.85 + 0.6 * saturate(0.5 + 0.6 * N.y)) * mix(0.7, 1.0, N.z));
  float flick = 0.75 + 0.5 * vnoise2(vec2(uHit * 9.0 + seed * 31.0, y * 14.0 - uHit * 6.0));
  col += vec3(0.42, 0.12, 0.022) * exp(-max(y, 0.0) * 4.0) * saturate(0.6 - 0.6 * N.y) * flick;
  col = applyHaze(col, vWorld, uCamPos);
  float tail = min(0.45, 0.35 * vC.y + 0.04);
  alpha *= vQ.w * mix(0.99, mix(0.7, 0.9, soot), smoothstep(0.3, full, y)) * (1.0 - smoothstep(vC.y - tail, vC.y + 0.1, y)) * smoothstep(-0.05, 0.02, y) * smoothstep(0.0, 0.45, age);
  float gasD = textureLod(uVolA, uv, 0.0).r, gasT = textureLod(uVolC, uv, 0.0).a;
  float thru = mix(1.0, gasT, smoothstep(-0.7, 0.4, dist - gasD)) * vis;
  alpha *= thru;
  fl *= thru * (1.0 - 0.6 * alpha * smoothstep(0.25, 0.85, y / min(vC.x * 1.5 + 0.03, 0.36)));
  o = vec4(fl.rgb + col * alpha * (1.0 - fl.a), fl.a + alpha * (1.0 - fl.a));
}`;

  const SMOKE_VS = `
#include <camera>
#include <common>
#include <noise>
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aI0;
layout(location = 3) in vec4 aI1;
uniform float uTime, uHit;
out vec3 vWorld;
out vec4 vQ;
vec3 column(float u){
  float H = aI0.w, seed = aI1.x;
  vec3 p = aI0.xyz + vec3(1.0, 0.0, 0.3) * H * 2.2 * pow(u, 1.6) * (0.7 + 0.6 * fract(seed * 7.0)) + vec3(0.0, 0.62 * H * pow(u, 0.6), 0.0);
  float ph = u * 5.5 - uTime * 0.9 + seed * 17.0;
  p.x += (vnoise2(vec2(ph, seed * 3.0)) - 0.5) * 0.2 * u;
  p.z += (vnoise2(vec2(ph, seed * 3.0 + 9.0)) - 0.5) * 0.2 * u;
  p.y += (vnoise2(vec2(ph * 1.3, seed * 3.0 + 17.0)) - 0.5) * 0.11 * u;
  return p;
}
void main(){
  float u = aPos.x;
  vec3 p = column(u);
  vec3 t = normalize(column(min(u + 0.03, 1.0)) - column(max(u - 0.03, 0.0)));
  vec3 side = normalize(cross(t, uCamPos - p) + vec3(0.0, 1e-5, 0.0));
  float w = aI1.y * (0.6 + 8.0 * pow(u, 1.05));
  vec3 wp = p + side * aPos.y * w;
  vWorld = wp;
  float gone = aI1.z > 0.0 ? smoothstep(aI1.z - 0.08, aI1.z + 0.2, uHit) : 0.0;
  vQ = vec4(u, aPos.y, aI1.x, aI1.w * (1.0 - gone));
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;
  const SMOKE_FS = `
#include <camera>
#include <noise>
${SKY}
uniform vec3 uSunCol, uSkyAmb;
uniform float uTime;
in vec3 vWorld; in vec4 vQ;
out vec4 o;
void main(){
  float u = vQ.x, s = vQ.y, seed = vQ.z;
  float n = vnoise(vec3(s * 1.7, u * 10.0 - uTime * 1.8, seed * 11.0)) * 0.6 + vnoise(vec3(s * 4.0, u * 24.0 - uTime * 3.8, seed * 23.0)) * 0.4;
  float puff = vnoise(vec3(u * 4.6 - uTime * 0.9, s * 0.8, seed * 31.0));
  float a = smoothstep(1.0, 0.0, abs(s + (n - 0.5) * 1.9)) * smoothstep(0.0, 0.05, u) * pow(1.0 - u, 1.2) / (1.0 + 1.8 * u)
          * smoothstep(0.2, 0.75, n) * smoothstep(0.18, 0.62, puff + 0.25 * (1.0 - u)) * 2.7 * vQ.w;
  a = clamp(a, 0.0, 0.68);
  if (a < 0.004) discard;
  vec3 col = uSkyAmb * 0.6 + vec3(0.09, 0.078, 0.07) + uSunCol * vec3(0.078, 0.07, 0.063) * (1.0 + 0.8 * s) * cloudShade(vWorld);
  col = applyHaze(col, vWorld, uCamPos);
  o = vec4(col * a, a);
}`;

  function gridGeometry(nx, nz) {
    const pos = new Float32Array(nx * nz * 3), nrm = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      pos.set([i / (nx - 1), j / (nz - 1), 0], (j * nx + i) * 3);
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let k = 0;
    for (let j = nz - 2; j >= 0; j--) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx.set([a, c, b, b, c, d], k);
      k += 6;
    }
    return { positions: pos, normals: nrm, indices: idx };
  }

  function beam(verts, faces, a, b, w) {
    const ax = v3.norm(v3.sub(b, a));
    let s = v3.cross(ax, [0, 0, 1]);
    if (v3.len(s) < 1e-3) s = v3.cross(ax, [1, 0, 0]);
    s = v3.scale(v3.norm(s), w);
    const u = v3.scale(v3.norm(v3.cross(s, ax)), w);
    const o = verts.length;
    for (const p of [a, b]) verts.push(v3.add(p, s), v3.add(p, u), v3.sub(p, s), v3.sub(p, u));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      faces.push([o + i, o + j, o + 4 + j, o + 4 + i]);
    }
  }

  function spruceGeometry(WHORLS = 13, seed = 8117, wide = 1) {
    const rnd = FX.rng(seed);
    const pos = [], nrm = [];
    const tri = (a, b, c) => {
      for (const p of [a, b, c]) {
        pos.push(...p);
        nrm.push(...v3.norm([p[0], Math.hypot(p[0], p[2]) * 0.55 + 0.025, p[2]]));
      }
    };
    for (let k = 0; k < WHORLS; k++) {
      const u = k / (WHORLS - 1);
      const y = lerp(0.13, 0.93, u), r = lerp(0.24, 0.04, Math.pow(u, 0.85)) * wide;
      const n = WHORLS < 9 ? 7 : k < 8 ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const a = ((i + (k % 2) * 0.5 + (rnd() - 0.5) * 0.45) / n) * Math.PI * 2;
        const len = r * (0.72 + 0.55 * rnd());
        const at = (ang, rad, h) => [Math.cos(ang) * rad, h, Math.sin(ang) * rad];
        const root = [0, y + 0.085 * (1 - u * 0.5), 0], tip = at(a, len, y - 0.028 - 0.02 * rnd());
        const spread = 2.6 / n;
        tri(root, at(a - spread, len * 0.55, y - 0.008), tip);
        tri(root, tip, at(a + spread, len * 0.55, y - 0.008));
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2, b = a + Math.PI / 2;
      tri([0, 1.04, 0], [Math.cos(a) * 0.035, 0.9, Math.sin(a) * 0.035], [Math.cos(b) * 0.035, 0.9, Math.sin(b) * 0.035]);
      tri([0, 0.45, 0], [Math.cos(a) * 0.025, 0, Math.sin(a) * 0.025], [Math.cos(b) * 0.025, 0, Math.sin(b) * 0.025]);
    }
    const indices = new Uint32Array(pos.length / 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices };
  }

  function broadleafGeometry(seed, sub = 1) {
    const rnd = FX.rng(seed * 4409);
    const pos = [], nrm = [], idx = [];
    const tall = [1.16, 0.88, 1.0][seed % 3], wide = [1.08, 1.42, 1.26][seed % 3];
    const lobes = [[0, 0.54, 0, 0.42]];
    const n = 5 + (seed % 2);
    for (let i = 0; i < n; i++) {
      const a = ((i + rnd() * 0.7) / n) * Math.PI * 2;
      const rr = 0.1 + rnd() * 0.1;
      lobes.push([Math.cos(a) * rr, 0.36 + rnd() * 0.3 + (i % 3 === 0 ? 0.12 : 0), Math.sin(a) * rr, 0.18 + rnd() * 0.1]);
    }
    const core = [0, 0.48, 0];
    lobes.forEach(([cx, cy, cz, r], k) => {
      const g = FX.geom.rock(seed * 31 + k, sub, 0.36);
      const seen = new Map();
      for (let i = 0; i < g.positions.length; i += 3) {
        const x = g.positions[i], y = g.positions[i + 1], z = g.positions[i + 2];
        const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
        if (!seen.has(key)) {
          seen.set(key, pos.length / 3);
          const p = [(cx + x * r) * wide, core[1] + (cy + y * r * 0.86 - core[1]) * tall, (cz + z * r) * wide];
          pos.push(...p);
          nrm.push(...v3.norm(v3.add(v3.scale(v3.norm([x, y + 0.15, z]), 0.3), v3.scale(v3.norm(v3.sub(p, core)), 0.7))));
        }
        idx.push(seen.get(key));
      }
    });
    const o = pos.length / 3;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      pos.push(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05, Math.cos(a) * 0.035, 0.36, Math.sin(a) * 0.035);
      nrm.push(Math.cos(a), 0, Math.sin(a), Math.cos(a), 0, Math.sin(a));
    }
    for (let i = 0; i < 4; i++) {
      const a = o + i * 2, b = o + ((i + 1) % 4) * 2;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
  }

  function tuftGeometry() {
    const rnd = FX.rng(6613);
    const pos = [], nrm = [];
    for (let i = 0; i < 34; i++) {
      const a = rnd() * 6.283, out = Math.sqrt(rnd()) * 0.75, h = (0.35 + 0.55 * rnd()) * (1.1 - out * 0.6);
      const bx = Math.cos(a) * out * 0.7, bz = Math.sin(a) * out * 0.7, w = 0.1 + rnd() * 0.08;
      const tip = [bx + Math.cos(a) * h * 0.55, h * 0.8, bz + Math.sin(a) * h * 0.55];
      for (const p of [[bx - Math.sin(a) * w, 0, bz + Math.cos(a) * w], [bx + Math.sin(a) * w, 0, bz - Math.cos(a) * w], tip]) {
        pos.push(...p);
        nrm.push(...v3.norm([Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5]));
      }
    }
    const indices = new Uint32Array(pos.length / 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices };
  }

  function houseGeometry() {
    const verts = [], faces = [];
    const quad = (a, b, c, d) => { const o = verts.length; verts.push(a, b, c, d); faces.push([o, o + 1, o + 2, o + 3]); };
    const tri = (a, b, c) => { const o = verts.length; verts.push(a, b, c); faces.push([o, o + 1, o + 2]); };
    const W = 0.7, D = 0.45, E = 0.56, R = 0.96;
    quad([-W, 0, -D], [-W, E, -D], [W, E, -D], [W, 0, -D]);
    quad([W, 0, -D], [W, E, -D], [W, E, D], [W, 0, D]);
    quad([W, 0, D], [W, E, D], [-W, E, D], [-W, 0, D]);
    quad([-W, 0, D], [-W, E, D], [-W, E, -D], [-W, 0, -D]);
    tri([-W, E, -D], [-W, R - 0.03, 0], [-W, E, D]);
    tri([W, E, D], [W, R - 0.03, 0], [W, E, -D]);
    const ex = 0.77, ez = D + 0.09, ey = E - 0.05;
    quad([-ex, ey, -ez], [-ex, R, 0], [ex, R, 0], [ex, ey, -ez]);
    quad([ex, ey, ez], [ex, R, 0], [-ex, R, 0], [-ex, ey, ez]);
    const cx = 0.38, cz = -0.16, c = 0.075, y0 = 0.6, y1 = 1.12;
    quad([cx - c, y0, cz - c], [cx - c, y1, cz - c], [cx + c, y1, cz - c], [cx + c, y0, cz - c]);
    quad([cx + c, y0, cz - c], [cx + c, y1, cz - c], [cx + c, y1, cz + c], [cx + c, y0, cz + c]);
    quad([cx + c, y0, cz + c], [cx + c, y1, cz + c], [cx - c, y1, cz + c], [cx - c, y0, cz + c]);
    quad([cx - c, y0, cz + c], [cx - c, y1, cz + c], [cx - c, y1, cz - c], [cx - c, y0, cz - c]);
    quad([cx - c, y1, cz - c], [cx - c, y1, cz + c], [cx + c, y1, cz + c], [cx + c, y1, cz - c]);
    return FX.geom.flatten(verts, faces);
  }

  function towerGeometry() {
    const verts = [], faces = [];
    const box = (hw, y0, y1) => {
      const o = verts.length;
      verts.push([-hw, y0, -hw], [hw, y0, -hw], [hw, y0, hw], [-hw, y0, hw], [-hw, y1, -hw], [hw, y1, -hw], [hw, y1, hw], [-hw, y1, hw]);
      faces.push([o, o + 4, o + 5, o + 1], [o + 1, o + 5, o + 6, o + 2], [o + 2, o + 6, o + 7, o + 3], [o + 3, o + 7, o + 4, o]);
      faces.push([o + 4, o + 7, o + 6, o + 5]);
      return o;
    };
    box(0.085, 0, 0.56);
    box(0.098, 0.56, 0.58);
    box(0.078, 0.58, 0.68);
    const o = box(0.094, 0.68, 0.7);
    verts.push([0, 1.0, 0]);
    const tip = verts.length - 1;
    faces.push([o + 4, tip, o + 5], [o + 5, tip, o + 6], [o + 6, tip, o + 7], [o + 7, tip, o + 4]);
    return FX.geom.flatten(verts, faces);
  }

  function pylonGeometry() {
    const verts = [], faces = [];
    const W = 0.009;
    const hw = (y) => (y < 0.62 ? lerp(0.15, 0.05, y / 0.62) : lerp(0.05, 0.028, (y - 0.62) / 0.38));
    const corner = (y, i) => [(i === 0 || i === 3 ? -1 : 1) * hw(y), y, (i < 2 ? -1 : 1) * hw(y)];
    const levels = [0, 0.2, 0.38, 0.52, 0.62, 0.74, 0.86, 0.98];
    for (let k = 0; k + 1 < levels.length; k++) {
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        beam(verts, faces, corner(levels[k], i), corner(levels[k + 1], i), W);
        beam(verts, faces, corner(levels[k], i), corner(levels[k + 1], j), W * 0.55);
        beam(verts, faces, corner(levels[k + 1], i), corner(levels[k + 1], j), W * 0.55);
      }
    }
    for (const [y, span] of [[0.84, 0.25], [0.97, 0.17]]) {
      beam(verts, faces, [-span, y, 0], [span, y, 0], W * 0.9);
      beam(verts, faces, [-span, y, 0], [0, y - 0.09, 0], W * 0.5);
      beam(verts, faces, [span, y, 0], [0, y - 0.09, 0], W * 0.5);
    }
    return FX.geom.flatten(verts, faces);
  }

  const hash3 = (x, y, z, s) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1442695041) + Math.imul(s, 1103515245)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const noise3 = (x, y, z, s) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const u = smoothstep(0, 1, x - i), v = smoothstep(0, 1, y - j), w = smoothstep(0, 1, z - k);
    const c = (a, b, d) => hash3(i + a, j + b, k + d, s);
    return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
      lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
  };

  function rockGeometry(seed, sub, { lump = 0.6, cuts = 7, smooth = 0.3, box = false } = {}) {
    const base = FX.geom.rock(seed, sub, 0).positions;
    const rnd = FX.rng(seed * 6007);
    const planes = [];
    if (box) {
      for (let i = 0; i < 6; i++) {
        const n = [0, 0, 0];
        n[i >> 1] = i & 1 ? 1 : -1;
        planes.push([...v3.norm(n.map((c) => c + (rnd() - 0.5) * 0.35)), 0.55 + rnd() * 0.17]);
      }
    }
    for (let i = 0; i < cuts; i++) {
      const z = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - z * z);
      planes.push([r * Math.cos(a), z, r * Math.sin(a), 0.62 + rnd() * 0.34]);
    }
    const stretch = [0.8 + rnd() * 0.45, 0.65 + rnd() * 0.4, 0.8 + rnd() * 0.45];
    const shape = (x, y, z) => {
      const d = v3.norm([x, y, z]);
      const k = 1 + lump * ((noise3(d[0] * 1.7 + 5, d[1] * 1.7, d[2] * 1.7, seed) - 0.5)
        + 0.5 * (noise3(d[0] * 3.9, d[1] * 3.9 + 3, d[2] * 3.9, seed + 1) - 0.5)
        + 0.24 * (noise3(d[0] * 9, d[1] * 9, d[2] * 9 + 7, seed + 2) - 0.5));
      let q = v3.scale(d, k);
      for (const [nx, ny, nz, off] of planes) {
        const h = q[0] * nx + q[1] * ny + q[2] * nz - off;
        if (h > 0) q = [q[0] - nx * h * 0.93, q[1] - ny * h * 0.93, q[2] - nz * h * 0.93];
      }
      return [q[0] * stretch[0], q[1] * stretch[1], q[2] * stretch[2]];
    };
    const count = base.length / 3;
    const pts = [], keys = [], sum = new Map(), face = [];
    for (let i = 0; i < count; i++) {
      pts.push(shape(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]));
      keys.push(`${base[i * 3].toFixed(4)},${base[i * 3 + 1].toFixed(4)},${base[i * 3 + 2].toFixed(4)}`);
    }
    for (let i = 0; i < count; i += 3) {
      const n = v3.norm(v3.cross(v3.sub(pts[i + 1], pts[i]), v3.sub(pts[i + 2], pts[i])));
      face.push(n);
      for (let k = 0; k < 3; k++) sum.set(keys[i + k], v3.add(sum.get(keys[i + k]) || [0, 0, 0], n));
    }
    const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions.set(pts[i], i * 3);
      normals.set(v3.norm(v3.lerp(face[Math.floor(i / 3)], v3.norm(sum.get(keys[i])), smooth)), i * 3);
    }
    const indices = new Uint32Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
    return { positions, normals, indices };
  }

  function ribbonGeometry() {
    return {
      positions: new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]),
      normals: new Float32Array(12),
      indices: new Uint16Array([0, 1, 2, 2, 1, 3]),
    };
  }

  const KEYS = [
    [0.0, [1.1, 4.05, 16.2], [-1.7, 4.0, 0.0], 40],
    [1.4, [0.8, 4.05, 15.6], [-1.0, 2.95, 0.0], 39.5],
    [2.35, [0.5, 4.15, 15.0], [-0.25, 2.05, 0.0], 39],
    [3.7, [0.25, 4.15, 15.3], [0.0, 2.6, 0.0], 39],
    [5.6, [-0.35, 4.1, 16.1], [0.0, 2.75, 0.0], 39],
    [9.0, [-1.15, 4.0, 16.8], [0.1, 2.85, 0.0], 39],
  ];

  function cameraPath(t) {
    let i = 0;
    while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const h = b[0] - a[0], u = sat((t - a[0]) / h);
    const u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const interp = (get) => {
      const slope = (k) => {
        const p = KEYS[Math.max(k - 1, 0)], n = KEYS[Math.min(k + 1, KEYS.length - 1)];
        return (get(n) - get(p)) / Math.max(n[0] - p[0], 1e-3);
      };
      return h00 * get(a) + h10 * h * slope(i) + h01 * get(b) + h11 * h * slope(i + 1);
    };
    return {
      eye: [0, 1, 2].map((c) => interp((k) => k[1][c])),
      target: [0, 1, 2].map((c) => interp((k) => k[2][c])),
      fov: interp((k) => k[3]),
    };
  }

  const VILLAGE = [-3.75, -1.5];
  const PYLONS = [[-7.6, 4.5], [-4.9, 4.2], [-2.15, 3.95], [0.95, 3.8], [2.7, 3.7], [7.3, 3.4]];
  const roadZ = (x) => 2.35 + 0.9 * Math.sin(x * 0.42) + 0.25 * Math.sin(x * 1.3);
  const riverX = (z) => 3.45 + 1.15 * Math.sin(z * 0.36 + 0.9) + 0.45 * Math.sin(z * 1.07 + 2.0);

  const streetDist = (x, z) => STREETS.reduce((d, [ax, az, bx, bz, half]) => {
    const vx = bx - ax, vz = bz - az, u = sat(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz));
    return Math.min(d, Math.hypot(x - ax - vx * u, z - az - vz * u) - half);
  }, 9);

  const COLUMNS = [
    [-3.95, -1.62, 3.0, 0.32, 0.25, 1.0, 0.26, 0.08, 0.96, 0.6, 0.618],
    [-3.45, -1.22, 2.3, 0.23, 0.4, 0.97, 0.5, 0.1, 0.92, 0.45, 0.372],
    [-4.35, -1.82, 2.0, 0.2, 0.55, 0.93, 0.55, 0.02, 0.94, 0.3, 0.836],
    [-7.9, -2.4, 2.8, 0.18, 1.2, 0.95, 0.2, 0.04, 0.8, 1.0, 0.137],
    [8.6, -3.4, 1.4, 0.13, 1.8, 0.9, 0.75, -0.08, 0.85, 0.55, 0.471],
    [7.7, 2.3, 0.85, 0.12, 1.4, 0.85, 1.05, 0.12, 0.75, 0.35, 0.292],
    [-6.2, 2.5, 1.3, 0.09, 2.3, 0.9, 0.75, 0.16, 0.5, 0.0, 0.713],
    [-3.1, 4.3, 0.8, 0.055, 1.1, 0.85, 0.9, 0.1, 0.55, 0.1, 0.244],
    [2.7, 5.0, 0.55, 0.045, 1.6, 0.8, 1.2, 0.0, 0.6, 0.2, 0.901],
    [-12.6, -12.4, 3.6, 0.22, 2.0, 0.95, 0.26, 0.0, 0.55, 1.0, 0.853],
    [14.2, -15.0, 1.8, 0.14, 2.7, 0.9, 0.55, 0.05, 0.5, 0.45, 0.564],
    [-2.31, 3.51, 0.75, 0.06, 0.9, 0.85, 0.95, 0.08, 0.7, 0.15, 0.183],
    [0.07, 4.65, 0.42, 0.04, 1.4, 0.8, 1.1, 0.05, 0.55, 0.1, 0.527],
    [1.95, 4.36, 0.62, 0.05, 1.1, 0.85, 1.0, 0.1, 0.65, 0.2, 0.764],
    [4.3, 2.77, 1.05, 0.075, 1.3, 0.9, 0.85, -0.05, 0.75, 0.3, 0.335],
  ];

  const arrival = (x, z, jit) => Math.hypot(x, z) / (BLAST_V * Math.max(tongueReach(Math.atan2(z, x)), 0.85)) * (0.8 + 0.5 * jit) + 0.06 * jit;

  function placeSet(info) {
    const rnd = FX.rng(90210);
    const conifers = [], broad = [], houses = [], towers = [], pylons = [];
    const addTree = (x, z, h, s, forceType) => {
      const conifer = forceType ?? (FX.noise1(x * 0.7 + 40, 5) + FX.noise1(z * 0.7, 9) + (h > 0.4 ? 0.6 : 0) > 0.1);
      const list = conifer ? conifers : broad;
      list.push([x, h - 0.012, z, conifer ? s * 1.05 : s * 0.82, rnd() * 6.283, rnd(), rnd(), conifer ? 0 : 1]);
    };
    const clear = (x, z) => Math.abs(z - roadZ(x)) > 0.1 && streetDist(x, z) > 0.07
      && Math.hypot(x - VILLAGE[0], (z - VILLAGE[1]) * 1.25) > 1.15 + 0.25 * FX.noise1((x + z) * 3, 71)
      && PYLONS.every(([px, pz]) => Math.hypot(x - px, z - pz) > 0.22);
    const scatter = (x0, x1, z0, z1, step, scale, chance, skip) => {
      for (let z = z0; z < z1; z += step) for (let x = x0; x < x1; x += step) {
        const px = x + (rnd() - 0.5) * step * 0.95, pz = z + (rnd() - 0.5) * step * 0.95;
        const k = rnd(), size = rnd(), many = rnd();
        if (skip && skip(px, pz)) continue;
        const s = info(px, pz);
        let p = smoothstep(0.3, 0.8, s.forest) * chance;
        const bank = Math.abs(px - riverX(pz)) - 0.3;
        const riparian = bank > 0.05 && bank < 0.2 && pz > -20 && pz < 9 && FX.noise1(pz * 2.3 + (px > riverX(pz) ? 17 : 0), 41) > -0.15;
        if (riparian) p = Math.max(p, 0.75);
        if (s.hedge > 0.5) p = Math.max(p, 0.55);
        if (k > p || s.water > 0.5 || !clear(px, pz)) continue;
        const n = s.forest > 0.5 || riparian ? 2 + Math.floor(many * 2.4) : s.hedge > 0.5 ? 2 : 1;
        const sc = scale * (0.6 + 0.8 * size * size);
        addTree(px, pz, s.h, sc);
        for (let j = 1; j < n; j++) {
          const a = many * 40 + j * 2.4, qx = px + Math.cos(a) * sc * 0.55, qz = pz + Math.sin(a) * sc * 0.55;
          const q = info(qx, qz);
          if (q.water < 0.5 && clear(qx, qz)) addTree(qx, qz, q.h, sc * (0.65 + 0.5 * fract(many * 7 * j)));
        }
      }
    };
    scatter(-9, 9, -11, 10, 0.165, 0.125, 0.82, null);
    scatter(-15.8, 15.8, -15.8, 13, 0.32, 0.19, 0.85, (x, z) => x > -9 && x < 9 && z > -11 && z < 10);
    const ridge = [];
    for (let i = 0; i < 14000 && ridge.length < 2400; i++) {
      const x = -10 + rnd() * 20, z = 6.7 + rnd() * 6.6, size = rnd(), seed = rnd(), yaw = rnd() * 6.283;
      if (Math.abs(x - 0.35) < 1.2 + rnd() * 1.1) continue;
      const grove = FX.noise1(x * 1.5, 3) + FX.noise1(z * 1.4, 4) + FX.noise1((x + z) * 3.1, 6) * 0.5;
      if (grove < -0.22 + rnd() * 0.3) continue;
      const h = info(x, z).h;
      if (Math.hypot(info(x + 0.08, z).h - h, info(x, z + 0.08).h - h) > 0.5) continue;
      ridge.push([x, h - 0.035, z, (0.13 + size * size * 0.23) * (0.8 + 0.3 * sat(grove)), yaw, seed * 0.999, seed, 0]);
    }
    for (const [cx, cz, rx, rz, n, tall] of [[-3.6, 10.6, 1.0, 1.3, 90, 0.36], [-2.5, 9.3, 0.6, 0.6, 30, 0.24], [4.0, 10.0, 1.0, 1.4, 110, 0.38], [3.0, 9.0, 0.7, 0.7, 40, 0.24]]) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, rr = Math.sqrt(rnd()), size = rnd(), seed = rnd(), yaw = rnd() * 6.283;
        const x = cx + Math.cos(a) * rr * rx, z = cz + Math.sin(a) * rr * rz;
        ridge.push([x, info(x, z).h - 0.04, z, tall * (0.4 + 0.6 * size * size) * (1.15 - 0.4 * rr), yaw, seed * 0.999, seed, 0]);
      }
    }
    for (const t of ridge) if (FX.noise1(t[0] * 1.3, 17) + FX.noise1(t[2] * 1.9, 29) + (t[6] - 0.5) * 0.9 > 0.42) t[7] = 0.2;
    const tufts = [];
    for (let i = 0; i < 90000 && tufts.length < 2800; i++) {
      const x = -10 + rnd() * 20, z = 6.6 + Math.pow(rnd(), 1.2) * 6.6, size = rnd(), seed = rnd(), yaw = rnd() * 6.283;
      if (Math.abs(x - 0.35) < 1.0 + rnd() * 0.9) continue;
      if (FX.noise1(x * 3.1, 13) + FX.noise1(z * 3.3, 23) < -0.1) continue;
      const h = info(x, z).h;
      if (Math.hypot(info(x + 0.07, z).h - h, info(x, z + 0.07).h - h) > 0.075) continue;
      if (Math.max(info(x + 0.16, z).h, info(x - 0.16, z).h, info(x, z + 0.16).h, info(x, z - 0.16).h) - h > 0.16) continue;
      tufts.push([x, h - 0.008, z, 0.034 + size * size * 0.07, yaw, seed * 0.999, seed, 1.2]);
    }

    const barns = [];
    const roomy = (x, z, gap) => houses.every((h) => Math.hypot(h[0] - x, h[2] - z) > gap) && barns.every((h) => Math.hypot(h[0] - x, h[2] - z) > gap * 1.4);
    const church = [VILLAGE[0] + 0.13, VILLAGE[1] - 0.16];
    const build = (x, z, yawStreet, size, long) => {
      const yaw = yawStreet;
      if (Math.hypot(x - church[0], z - church[1]) < 0.17 || streetDist(x, z) < 0.038) return false;
      if (!roomy(x, z, long ? 0.12 : 0.082)) return false;
      (long ? barns : houses).push([x, info(x, z).h - 0.008, z, size, yaw, rnd() * 0.999, rnd(), 2]);
      return true;
    };
    const along_ = STREETS.slice(0, 2);
    for (let i = 0; i < 700 && houses.length + barns.length < 104; i++) {
      const [ax, az, bx, bz] = along_[i % 3 === 2 ? 1 : 0];
      const u = 0.08 + 0.86 * rnd(), side = rnd() < 0.5 ? -1 : 1, back = rnd();
      const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
      const off = side * (0.066 + (back > 0.6 ? (back - 0.6) * 0.65 : 0));
      const x = lerp(ax, bx, u) + nx * off, z = lerp(az, bz, u) + nz * off;
      if (Math.hypot(x - VILLAGE[0], (z - VILLAGE[1]) * 1.2) > 1.2) continue;
      const yaw = Math.atan2(bz - az, bx - ax) + (rnd() < 0.3 ? Math.PI / 2 : 0) + (rnd() - 0.5) * 0.28;
      const long = back > 0.72 && rnd() < 0.55;
      build(x, z, yaw, long ? 0.062 + rnd() * 0.022 : 0.05 + rnd() * rnd() * 0.038, long);
    }
    for (let i = 0; i < 130; i++) {
      const x = VILLAGE[0] + (rnd() - 0.5) * 2.7, z = VILLAGE[1] + (rnd() - 0.5) * 2.1;
      if (Math.hypot(x - VILLAGE[0], (z - VILLAGE[1]) * 1.25) > 1.25 || streetDist(x, z) < 0.07 || !roomy(x, z, 0.1)) continue;
      addTree(x, z, info(x, z).h, 0.035 + rnd() * 0.045, false);
    }
    towers.push([church[0], info(church[0], church[1]).h - 0.01, church[1], 0.43, -0.25, 0.2, 0.9, 2.2]);
    barns.push([church[0] - 0.13, info(church[0] - 0.13, church[1] + 0.035).h - 0.008, church[1] + 0.035, 0.115, -0.25, 0.9, 0.31, 2.2]);
    for (const [fx, fz] of [[1.4, -3.6], [-6.2, 3.0], [6.3, -1.2], [-1.6, -6.4], [1.6, 7.3], [-5.3, -6.0], [-6.9, -4.3], [1.0, -9.0], [6.6, 4.6], [-7.6, 0.6]]) {
      for (let i = 0; i < 6; i++) {
        const x = fx + (rnd() - 0.5) * 0.5, z = fz + (rnd() - 0.5) * 0.4, long = i % 3 === 1;
        const size = 0.042 + rnd() * 0.028, yaw = (fx * 1.7) % 1.57 + (i % 2) * 1.57 + (rnd() - 0.5) * 0.15;
        const g = info(x, z);
        if (g.water > 0.5 || Math.abs(x - riverX(z)) < 0.45 || !roomy(x, z, 0.085)) continue;
        (long ? barns : houses).push([x, g.h - 0.008, z, size * (long ? 1.25 : 1), yaw, rnd() * 0.999, rnd(), 2]);
      }
      for (let i = 0; i < 16; i++) {
        const x = fx - 0.4 + i * 0.053 + (rnd() - 0.5) * 0.02, z = fz - 0.3 + (rnd() - 0.5) * 0.05;
        const g = info(x, z);
        if (g.water < 0.5 && Math.abs(x - riverX(z)) > 0.4) addTree(x, z, g.h, 0.08 + rnd() * 0.06, i % 4 !== 0);
      }
    }
    for (let i = 0; i < PYLONS.length; i++) {
      const [x, z] = PYLONS[i];
      const p = PYLONS[Math.max(i - 1, 0)], n = PYLONS[Math.min(i + 1, PYLONS.length - 1)];
      const yaw = Math.atan2(n[0] - p[0], -(n[1] - p[1]));
      const fall = Math.atan2(0.4, x < 0 ? -1 : 1);
      pylons.push([x, info(x, z).h - 0.01, z, 0.5, yaw, fall, arrival(x, z, fract(i * 0.61 + 0.17)), 3]);
    }

    const fires = [];
    for (const list of [conifers, broad, houses, barns]) {
      const roof = list === houses || list === barns;
      for (const it of list) {
        const [x, y, z, size, yaw, , seed] = it;
        const d = Math.hypot(x, z);
        if (d < 2.3 || d > (roof ? 5.8 : 5.2)) continue;
        const jit = fract(seed * 7.31 + yaw);
        if (d < 1.7 + 0.8 * fract(jit * 5.7)) continue;
        const scorch = smoothstep(6.4, 3.3, d / (0.35 + 0.75 * Math.max(tongueReach(Math.atan2(z, x)), 0.85)) + (jit - 0.5) * 1.4);
        if (roof ? fract(seed * 13.1) < 0.45 : scorch < 0.5 || fract(seed * 13.1) < 0.72) continue;
        it[5] = 2.0;
        fires.push({ at: [x + x / d * size * 0.3, y + size * 0.25, z + z / d * size * 0.3, arrival(x, z, jit) + 0.3 + 0.9 * fract(seed * 5.1)], rank: fract(seed * 31.7) * (roof ? 0.45 : 1) });
      }
    }
    fires.sort((a, b) => a.rank - b.rank);
    const smoke = fires.slice(0, NFIRE - NVENT).map((f) => f.at);
    const thermal = [houses, barns, broad, conifers].flatMap((list, li) => list.filter((it) => {
      const d = Math.hypot(it[0], it[2]);
      return d > 2.4 && d < 6.0 && (li < 2 || fract(it[6] * 57.3) < 0.06);
    })).map((it) => ({ it, k: fract(it[6] * 91.7) * (it[0] * it[0] + it[2] * it[2]) })).sort((a, b) => a.k - b.k).slice(0, NTHERM)
      .map(({ it }) => [it[0], it[1] + it[3] * 0.6, it[2], fract(it[6] * 23.1)]);
    const seen = cameraPath(4.2), fwd = v3.norm(v3.sub(seen.target, seen.eye));
    const side = v3.norm(v3.cross(fwd, [0, 1, 0])), rise = v3.cross(side, fwd), th = Math.tan(seen.fov * Math.PI / 360);
    const crest = new Array(NGUST).fill(null);
    for (const it of ridge) {
      const d = v3.sub([it[0], it[1], it[2]], seen.eye), z = v3.dot(d, fwd);
      const sx = v3.dot(d, side) / (z * th * 16 / 9), sy = v3.dot(d, rise) / (z * th);
      if (z <= 0 || Math.abs(sx) >= 1 || sy <= -1 || sy >= -0.2) continue;
      const c = Math.floor((sx + 1) * 0.5 * NGUST);
      if (!crest[c] || sy > crest[c][0]) crest[c] = [sy, it];
    }
    const ledges = crest.some(Boolean) ? crest.filter(Boolean).map((c) => c[1]) : ridge;
    const gust = Array.from({ length: NGUST }, (_, i) => ledges[i % ledges.length]).map((it) => [it[0], it[1] + 0.05, it[2], fract(it[6] * 17.7)]);
    for (let i = 0; i < NVENT; i++) {
      const a = rnd() * 6.283, r = 0.12 + 0.62 * Math.sqrt(rnd());
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      smoke.push([x, info(x, z).h - 0.85, z, 0.9 + rnd() * 1.7]);
    }
    const byBridge = (t) => Math.abs(t[0] - BRIDGE.x) < 0.62 && t[2] - BRIDGE.z > -0.18 && t[2] - BRIDGE.z < 0.44;
    const stand = (list) => list.filter((t) => !byBridge(t))
      .map((t) => { t[3] *= 0.86 + 0.38 * sat(0.5 + 0.8 * FX.noise1(t[0] * 2.3 - t[2] * 1.1, 141)); return t; });
    return { conifers: stand(conifers), broad: stand(broad), houses, barns, towers, pylons, ridge, tufts, smoke, thermal, gust };
  }

  const quadGeometry = () => ({
    positions: new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), normals: new Float32Array(12), indices: new Uint16Array([0, 1, 2, 2, 1, 3]),
  });
  function smokeGeometry(n = 24) {
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) pos.push(i / n, -1, 0, i / n, 1, 0);
    for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    return { positions: new Float32Array(pos), normals: new Float32Array(pos.length), indices: new Uint16Array(idx) };
  }
  const soup = (pos, nrm) => {
    const indices = new Uint32Array(pos.length / 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices };
  };
  function jointedRock(kind, variant) {
    const rnd = FX.rng(911 + variant * 131 + kind.length * 17);
    const r2 = () => rnd() - 0.5;
    const blocks = [];
    const add = (c, h, yaw, pitch, roll, cuts, seg) => {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
      const X = [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz];
      const Y = [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz];
      const Z = [sy * cx, -sx, cy * cx];
      const planes = [];
      for (let k = 0; k < cuts; k++) {
        const n = [r2() < 0 ? -(0.35 + rnd()) : 0.35 + rnd(), r2() < 0 ? -(0.35 + rnd()) : 0.35 + rnd(), r2() < 0 ? -(0.35 + rnd()) : 0.35 + rnd()];
        if (k % 3 === 2) n[Math.floor(rnd() * 3)] = 0;
        const u = v3.norm(n), reach = Math.abs(u[0]) * h[0] + Math.abs(u[1]) * h[1] + Math.abs(u[2]) * h[2];
        planes.push([u, reach * (k % 4 === 3 ? 0.9 + 0.07 * rnd() : 0.64 + 0.24 * rnd())]);
      }
      const rough = 0.11 * Math.min(h[0], h[1], h[2]);
      const verts = new Map();
      const vert = (i, j, k) => {
        const key = i * 289 + j * 17 + k;
        let v = verts.get(key);
        if (v) return v;
        v = [h[0] * (2 * i / seg - 1), h[1] * (2 * j / seg - 1), h[2] * (2 * k / seg - 1)];
        for (const [n, d] of planes) {
          const over = v[0] * n[0] + v[1] * n[1] + v[2] * n[2] - d;
          if (over > 0) v = [v[0] - n[0] * over, v[1] - n[1] * over, v[2] - n[2] * over];
        }
        v = [v[0] + r2() * rough, v[1] + r2() * rough, v[2] + r2() * rough];
        v = [0, 1, 2].map((a) => c[a] + X[a] * v[0] + Y[a] * v[1] + Z[a] * v[2]);
        verts.set(key, v);
        return v;
      };
      const tris = [];
      for (const [at, side, au, av] of [[0, seg, 1, 2], [0, 0, 2, 1], [1, seg, 2, 0], [1, 0, 0, 2], [2, seg, 0, 1], [2, 0, 1, 0]]) {
        const point = (u, v) => { const q = [0, 0, 0]; q[at] = side; q[au] = u; q[av] = v; return vert(q[0], q[1], q[2]); };
        for (let u = 0; u < seg; u++) for (let v = 0; v < seg; v++) {
          const a = point(u, v), b = point(u + 1, v), d = point(u + 1, v + 1), e = point(u, v + 1);
          tris.push([a, b, d], [a, d, e]);
        }
      }
      blocks.push({ c, h, X, Y, Z, tris });
    };
    if (kind === 'outcrop') {
      const tall = variant % 2 ? 0.55 : 1;
      for (let col = 0; col < 5; col++) {
        const xc = -0.94 + col * 0.47 + r2() * 0.18;
        for (let row = 0; row < 2; row++) {
          const zc = (row ? 0.2 : -0.22) + r2() * 0.16;
          const top = -0.86 + (0.86 + (0.92 - 0.9 * sq(xc / 1.2)) * (0.45 + 0.65 * rnd())) * tall * (row ? 0.66 : 1);
          let y = -0.86;
          for (let k = 0; k < 6 && y < top - 0.1; k++) {
            const hh = Math.min(0.24 + 0.36 * rnd(), top - y);
            add([xc + r2() * 0.12, y + hh * 0.5, zc + r2() * 0.12], [0.23 + 0.12 * rnd(), hh * 0.56, 0.2 + 0.12 * rnd()], r2() * 0.8, r2() * 0.24, r2() * 0.3, 6, 3);
            y += hh * 0.9;
          }
        }
      }
      for (let k = 0; k < 6; k++) add([r2() * 2.2, -0.8 + 0.12 * rnd(), 0.3 + r2() * 0.3], [0.09 + 0.09 * rnd(), 0.07 + 0.07 * rnd(), 0.09 + 0.08 * rnd()], r2() * 3, r2() * 0.7, r2() * 0.7, 5, 2);
    } else if (kind === 'cliff') {
      for (let col = 0; col < 6; col++) {
        const xc = -0.84 + col * 0.335 + r2() * 0.08;
        const top = 0.26 - 0.45 * rnd() - 0.25 * sq(xc);
        let y = -0.8;
        for (let k = 0; k < 3 && y < top - 0.1; k++) {
          const hh = Math.min(0.42 + 0.5 * rnd(), top - y);
          add([xc + r2() * 0.05, y + hh * 0.5, r2() * 0.14], [0.17 + 0.07 * rnd(), hh * 0.55, 0.24 + 0.12 * rnd()], r2() * 0.45, r2() * 0.12, r2() * 0.16, 6, 3);
          y += hh * 0.94;
        }
      }
    } else if (kind === 'boulder') add([0, 0, 0], [0.98, 0.82, 0.86], rnd() * 3, r2() * 0.4, r2() * 0.4, 16, 6);
    else if (kind === 'slab') add([0, 0, 0], [0.78, 0.31, 0.78], rnd() * 3, r2() * 0.2, r2() * 0.2, 9, 4);
    else add([0, 0, 0], [0.84, 0.47, 0.68], rnd() * 3, r2() * 0.2, r2() * 0.2, 10, 4);
    const inside = (b, q) => {
      const d = [q[0] - b.c[0], q[1] - b.c[1], q[2] - b.c[2]];
      return Math.abs(v3.dot(d, b.X)) < b.h[0] * 0.9 && Math.abs(v3.dot(d, b.Y)) < b.h[1] * 0.9 && Math.abs(v3.dot(d, b.Z)) < b.h[2] * 0.9;
    };
    const pos = [], nrm = [];
    const fit = { outcrop: 0.84, cliff: 0.96, boulder: 0.83 }[kind] || 0.84;
    for (const b of blocks) for (const t of b.tris) {
      const u = v3.sub(t[1], t[0]), w = v3.sub(t[2], t[0]), c = v3.cross(u, w), len = Math.hypot(c[0], c[1], c[2]);
      if (len < 1e-6) continue;
      const n = [c[0] / len, c[1] / len, c[2] / len];
      const mid = [0, 1, 2].map((a) => (t[0][a] + t[1][a] + t[2][a]) / 3);
      for (const p of t) {
        let open = 1;
        if (blocks.length > 1) {
          for (const [e, k] of [[0.04, 0.42], [0.13, 0.26]]) {
            const q = [0, 1, 2].map((a) => p[a] + (mid[a] - p[a]) * 0.12 + n[a] * e);
            if (blocks.some((o) => o !== b && inside(o, q))) open -= k;
          }
        }
        const L = 0.4 + 0.6 * open;
        pos.push(p[0] * fit, p[1] * fit, p[2] * fit);
        nrm.push(n[0] * L, n[1] * L, n[2] * L);
      }
    }
    return soup(pos, nrm);
  }
  function farConiferGeometry() {
    const pos = [], nrm = [];
    const jag = [1.18, 0.78, 1.05, 0.86, 1.22, 0.72];
    for (const [y0, y1, r, turn, lean] of [[0.06, 0.6, 0.28, 0, 0], [0.3, 0.8, 0.21, 0.6, 0.02], [0.52, 1.02, 0.13, 1.3, 0.035]]) {
      for (let i = 0; i < 6; i++) {
        const a = turn + (i / 6) * Math.PI * 2, b = turn + ((i + 1) / 6) * Math.PI * 2;
        const ra = r * jag[(i + Math.round(turn * 3)) % 6], rb = r * jag[(i + 1 + Math.round(turn * 3)) % 6];
        const pa = [Math.cos(a) * ra, y0 + 0.05 * (ra / r - 1), Math.sin(a) * ra], pb = [Math.cos(b) * rb, y0 + 0.05 * (rb / r - 1), Math.sin(b) * rb], top = [lean, y1, -lean * 0.6];
        for (const q of [pb, pa, top]) {
          pos.push(...q);
          nrm.push(...v3.norm(q === top ? [Math.cos((a + b) / 2), 0.55, Math.sin((a + b) / 2)] : [q[0], r * 0.45, q[2]]));
        }
      }
    }
    return soup(pos, nrm);
  }
  function blobGeometry(seed, cy, ry, rx, jitter) {
    const g = FX.geom.rock(seed, 0, jitter);
    const pos = [], nrm = [];
    for (let i = 0; i < g.positions.length; i += 3) {
      const x = g.positions[i], y = g.positions[i + 1], z = g.positions[i + 2];
      pos.push(x * rx, cy + y * ry, z * rx);
      nrm.push(...v3.norm([x, y + 0.25, z]));
    }
    return soup(pos, nrm);
  }
  function baleGeometry(sides = 10) {
    const pos = [], nrm = [];
    const L = 0.55, R = 0.5;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2, b = ((i + 1) / sides) * Math.PI * 2;
      const na = [0, Math.sin(a), Math.cos(a)], nb = [0, Math.sin(b), Math.cos(b)];
      const P = (x, n) => [x, R + n[1] * R, n[2] * R];
      for (const [q, n] of [[P(-L, na), na], [P(L, na), na], [P(L, nb), nb], [P(-L, na), na], [P(L, nb), nb], [P(-L, nb), nb]]) { pos.push(...q); nrm.push(...n); }
      for (const x of [-L, L]) {
        for (const q of [[x, R, 0], P(x, na), P(x, nb)]) { pos.push(...q); nrm.push(Math.sign(x), 0, 0); }
      }
    }
    return soup(pos, nrm);
  }
  function bridgeGeometry(waterY, deckY, groundA, groundB, footA, footB) {
    const verts = [], faces = [];
    const quad = (a, b, c, d) => { const o = verts.length; verts.push(a, b, c, d); faces.push([o, o + 1, o + 2, o + 3]); };
    const box = (x0, x1, y0, y1, z0, z1) => {
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    };
    const L = 0.36, W = 0.034, SPAN = 0.068, C = [-0.17, 0, 0.17], rise = (deckY - waterY) - 0.016;
    const under = (x) => {
      for (const c of C) {
        const u = (x - c) / SPAN;
        if (Math.abs(u) < 1) return waterY + rise * Math.sqrt(1 - u * u);
      }
      return waterY - 0.04;
    };
    const N = 150;
    for (let i = 0; i < N; i++) {
      const x0 = -L + (2 * L * i) / N, x1 = -L + (2 * L * (i + 1)) / N;
      const b0 = under(x0 + 1e-4), b1 = under(x1 - 1e-4);
      quad([x0, b0, W], [x1, b1, W], [x1, deckY, W], [x0, deckY, W]);
      quad([x1, b1, -W], [x0, b0, -W], [x0, deckY, -W], [x1, deckY, -W]);
      quad([x0, b0, -W], [x1, b1, -W], [x1, b1, W], [x0, b0, W]);
    }
    quad([-L, deckY, W], [L, deckY, W], [L, deckY, -W], [-L, deckY, -W]);
    for (const z of [-1, 1]) {
      box(-L, L, deckY - 0.006, deckY - 0.001, z > 0 ? W : -W - 0.004, z > 0 ? W + 0.004 : -W);
      box(-L, L, deckY, deckY + 0.012, z > 0 ? W - 0.006 : -W, z > 0 ? W : -W + 0.006);
    }
    for (const x of [-0.085, 0.085]) {
      for (const z of [-1, 1]) {
        const w = z * W, tip = z * (W + 0.03), top = waterY + rise * 0.6, h = 0.017;
        quad([x - h, waterY - 0.04, w], [x, waterY - 0.04, tip], [x, top, tip], [x - h, top, w]);
        quad([x, waterY - 0.04, tip], [x + h, waterY - 0.04, w], [x + h, top, w], [x, top, tip]);
        quad([x - h, top, w], [x, top, tip], [x + h, top, w], [x, top + 0.012, w]);
      }
    }
    for (const [x0, x1, g, f] of [[-L, -L - 0.1, groundA, footA], [L, L + 0.1, groundB, footB]]) {
      quad([x0, deckY, W], [x1, g + 0.002, W], [x1, g + 0.002, -W], [x0, deckY, -W]);
      for (const z of [-W, W]) quad([x0, f, z], [x1, g - 0.02, z], [x1, g + 0.002, z], [x0, deckY, z]);
    }
    return FX.geom.flatten(verts, faces);
  }

  const noise2 = (x, z, seed) => {
    const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const h = (a, b) => {
      let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(seed, 1442695041);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };
    return lerp(lerp(h(i, j), h(i + 1, j), su), lerp(h(i, j + 1), h(i + 1, j + 1), su), sv);
  };

  function envSet(set, info, plotAt, farAt) {
    const rnd = FX.rng(77137), rndB = FX.rng(5519);
    const farConifers = [], farBroad = [], orchard = [], bales = [], shrubs = [], poplars = [], island = [];
    for (let z0 = -64; z0 < 9; z0 += 0.12) {
      for (let x0 = -44; x0 < 38; x0 += 0.12) {
        const x = x0 + (rnd() - 0.5) * 0.11, z = z0 + (rnd() - 0.5) * 0.11, k = rnd(), size = rnd(), tint = rnd();
        const dx = x - 0.5, dz = 15.5 - z, az = Math.atan2(dx, dz), d = Math.hypot(dx, dz);
        if (az < -0.82 || az > 0.74 || d > 52) continue;
        const F = farAt(x, z);
        const floor = Math.abs(x) < 9 && z > -11 && z < 10;
        const p = Math.max(F.forest * 0.92, floor ? 0 : F.woods * 0.6);
        const thin = sq(0.12 / (0.12 + 0.13 * smoothstep(18, 46, d)));
        if (k > p * thin) continue;
        const low = F.forest < F.woods;
        const larch = !low && noise2(x * 0.9, z * 0.9, 91) * 0.7 + noise2(x * 3.1, z * 3.1, 37) * 0.3 + (size - 0.5) * 0.35 > 0.71;
        const conifer = !low && noise2(x * 1.3, z * 1.3, 3) + (tint - 0.5) * 0.4 > 0.3;
        const h = (conifer ? 0.08 + 0.15 * size * size : 0.065 + 0.075 * size) * (1 - 0.35 * smoothstep(2.2, 3.8, F.h)) * (1 + 0.25 * smoothstep(25, 45, d));
        (conifer ? farConifers : farBroad).push([x, F.h - 0.015, z, h, rnd() * 6.283, tint, rnd(), larch ? 2 : conifer ? 0 : 1]);
      }
    }
    const seen = new Set();
    const clearOf = (x, z) => Math.hypot(x - VILLAGE[0], (z - VILLAGE[1]) * 1.25) > 1.35 && Math.abs(x - riverX(z)) > 0.5
      && Math.abs(z - roadZ(x)) > 0.09 && streetDist(x, z) > 0.06
      && PYLONS.every(([px, pz]) => Math.hypot(x - px, z - pz) > 0.14);
    for (let z = -11; z < 10; z += 0.04) {
      for (let x = -9.5; x < 9.5; x += 0.04) {
        const P = plotAt(x, z);
        if (P.crop !== 5 && P.crop !== 1) continue;
        const cell = P.crop === 5 ? 0.082 : 0.17;
        const c = Math.cos(P.ang), sn = Math.sin(P.ang);
        const gx = Math.floor((c * x - sn * z) / cell), gz = Math.floor((sn * x + c * z) / cell);
        const key = (Math.round(P.ang * 997) * 7919 + gx) * 6007 + gz;
        if (seen.has(key)) continue;
        seen.add(key);
        const jx = rnd() - 0.5, jz = rnd() - 0.5, keep = rnd();
        const cx = (gx + (P.crop === 5 ? 0.75 + jx * 0.3 : 0.5 + jx * 0.55)) * cell, cz = (gz + 0.5 + jz * (P.crop === 5 ? 0.34 : 0.6)) * cell;
        const wx = c * cx + sn * cz, wz = -sn * cx + c * cz;
        const Q = plotAt(wx, wz);
        if (Q.crop !== P.crop || Q.edge < 0.035 || !clearOf(wx, wz)) continue;
        const g = info(wx, wz);
        if (g.h > 0.45 || g.water > 0.5) continue;
        if (P.crop === 5) { if (keep > 0.25) orchard.push([wx, g.h - 0.006, wz, 0.022 + 0.052 * sq(rnd()) + 0.008 * keep, rnd() * 6.283, rnd() * 0.7, rnd() * 0.79, 1]); }
        else if (keep < 0.3 + 0.55 * smoothstep(0.5, 0.75, FX.noise1(wx * 2.7 + wz * 4.1, 91) * 0.5 + 0.5)) {
          const along_ = (rnd() - 0.5) * 0.15, across = (rnd() - 0.5) * 0.09;
          const bx = wx + c * across + sn * along_, bz = wz - sn * across + c * along_, bs = 0.019 + 0.012 * rnd() * rnd(), turn = rnd() - 0.5;
          const yaw = -P.ang + Math.PI / 2 + (rndB() < 0.65 ? turn * 0.9 : turn * 6.283);
          bales.push([bx, g.h - 0.003, bz, bs, yaw, rnd(), rnd(), 1.45]);
          if (rndB() < 0.14) for (let k = rndB() < 0.3 ? 2 : 1, j = 1; j <= k; j++) bales.push([bx + 0.016 * j * (rndB() - 0.3), g.h - 0.003, bz + 0.016 * j * (rndB() - 0.5), bs * (0.85 + 0.3 * rndB()), yaw + (rndB() - 0.5) * 1.2, rndB(), rndB(), 1.45]);
        }
      }
    }
    for (let z = -11; z < 10; z += 0.033) {
      for (let x = -9.5; x < 9.5; x += 0.033) {
        const P = plotAt(x, z);
        if (P.kind < 2.5 || P.edge > 0.017) continue;
        const k = rnd();
        if (k > 0.3 || FX.noise1((x + z) * 2.7, 55) + FX.noise1((x - z) * 2.1, 66) < -0.25 || !clearOf(x, z)) continue;
        const g = info(x, z);
        if (g.h > 0.45 || g.water > 0.5) continue;
        shrubs.push([x + (rnd() - 0.5) * 0.012, g.h - 0.006, z + (rnd() - 0.5) * 0.012, 0.017 + 0.028 * rnd() * rnd(), rnd() * 6.283, rnd(), rnd() * 0.79, 1]);
      }
    }
    for (let x = -12.6; x < -6.2; x += 0.14) {
      for (const side of [-1, 1]) {
        const px = x + (rnd() - 0.5) * 0.03, pz = roadZ(x) + side * 0.085;
        if (rnd() < 0.08) continue;
        const g = info(px, pz);
        if (g.h < 0.5) poplars.push([px, g.h - 0.008, pz, 0.17 + 0.06 * rnd(), rnd() * 6.283, rnd(), rnd() * 0.75, 1]);
      }
    }
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.85, z = -4.3 + Math.sin(a) * r * 0.46, x = riverX(z) + 0.015 - 0.04 * Math.sin(z * 5) + Math.cos(a) * r * 0.105;
      island.push([x, -0.055, z, 0.045 + 0.05 * rnd() * (1 - r * 0.5), rnd() * 6.283, rnd(), rnd() * 0.79, 1]);
    }
    for (const [hx, hz, n] of [[-4.6, -19.5, 34], [5.8, -27.5, 26], [-1.2, -38.0, 30], [-9.5, -13.5, 14]]) {
      const yaw0 = rnd() * 3.14;
      for (let i = 0; i < n; i++) {
        const u = (rnd() - 0.5) * 1.5, v = (rnd() - 0.5) * 0.45 * (1 - Math.abs(u));
        const x = hx + Math.cos(yaw0) * u - Math.sin(yaw0) * v, z = hz + Math.sin(yaw0) * u + Math.cos(yaw0) * v;
        const h = farAt(x, z).h;
        const long = rnd() < 0.2;
        (long ? set.barns : set.houses).push([x, h - 0.01, z, long ? 0.085 : 0.062 + 0.03 * rnd(), yaw0 + (rnd() < 0.35 ? 1.57 : 0) + (rnd() - 0.5) * 0.25, rnd() * 0.999, rnd(), 2]);
        if (rnd() < 0.55) {
          const bx = x + (rnd() - 0.5) * 0.2, bz = z + (rnd() - 0.5) * 0.2;
          farBroad.push([bx, farAt(bx, bz).h - 0.01, bz, 0.07 + 0.05 * rnd(), rnd() * 6.283, rnd(), rnd(), 1]);
        }
      }
      set.towers.push([hx + 0.06, farAt(hx + 0.06, hz).h - 0.01, hz - 0.05, 0.28, -yaw0, 0.2, 0.9, 2.2]);
    }
    const off = (t) => !(Math.abs(t[0] - BRIDGE.x) < 0.62 && t[2] - BRIDGE.z > -0.18 && t[2] - BRIDGE.z < 0.44);
    const stand = (t, i) => FX.noise1(t[0] * 1.7 + 0.6 * t[2], 131) + FX.noise1(t[2] * 1.9 - 0.5 * t[0], 137) > -0.8 || i % 9 === 0;
    return { farConifers: farConifers.filter(stand), farBroad: farBroad.filter(stand), orchard: orchard.filter(off), bales: bales.filter(off), shrubs: shrubs.filter(off), poplars: poplars.filter(off), island };
  }

  function chimneySmoke(set) {
    const rnd = FX.rng(4242);
    const list = [];
    const pick = (h, strength, H) => {
      const [x, y, z, size, yaw, , seed] = h;
      const c = Math.cos(yaw), s = Math.sin(yaw), lx = 0.38 * size, lz = -0.16 * size;
      const jit = fract(seed * 7.31 + yaw);
      list.push([x + c * lx - s * lz, y + 1.1 * size, z + s * lx + c * lz, H, rnd(), 0.009 + 0.005 * rnd(), arrival(x, z, jit), strength]);
    };
    const village = set.houses.filter((h) => Math.hypot(h[0] - VILLAGE[0], h[2] - VILLAGE[1]) < 1.3);
    village.forEach((h, i) => { if (i % 5 === 2 && list.length < 15) pick(h, 0.52 + 0.32 * rnd(), 0.25 + 0.25 * rnd()); });
    const farms = set.houses.filter((h) => Math.hypot(h[0] - VILLAGE[0], h[2] - VILLAGE[1]) > 2.5 && h[0] > -11 && h[0] < 9 && h[2] > -12 && h[2] < 9);
    farms.forEach((h, i) => { if (i % 5 === 1 && list.length < 26) pick(h, 0.45 + 0.3 * rnd(), 0.22 + 0.2 * rnd()); });
    return list;
  }

  function pylonPoint(py, local, ti) {
    const [bx, by, bz, h, yaw, fall, arrive] = py;
    const lx = local[0] * h, ly = local[1] * h, lz = local[2] * h;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let p = [c * lx - s * lz, ly, s * lx + c * lz];
    let ang = 0;
    const d = Math.hypot(bx, bz);
    const dta = ti - arrive;
    if (ti > 0 && dta > 0) {
      const amt = d < 6.0 ? 1.53 : 0.28 * smoothstep(9.0, 6.0, d);
      ang = Math.min(amt * (1 - Math.exp(-dta * 3.5)) + 0.06 * Math.sin(dta * 9) * Math.exp(-dta * 1.5) * (d >= 6.0 ? 1 : 0), 1.53);
      const ax = v3.norm(v3.cross([0, 1, 0], [Math.cos(fall), 0, Math.sin(fall)]));
      const co = Math.cos(ang), si = Math.sin(ang), dt = v3.dot(ax, p) * (1 - co);
      const cr = v3.cross(ax, p);
      p = [p[0] * co + cr[0] * si + ax[0] * dt, p[1] * co + cr[1] * si + ax[1] * dt, p[2] * co + cr[2] * si + ax[2] * dt];
    }
    return { p: [bx + p[0], by + p[1], bz + p[2]], ang };
  }

  const qAxis = (ax, a) => [ax[0] * Math.sin(a / 2), ax[1] * Math.sin(a / 2), ax[2] * Math.sin(a / 2), Math.cos(a / 2)];
  const qMul = (a, b) => [
    a[3] * b[0] + b[3] * a[0] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] + b[3] * a[1] + a[2] * b[0] - a[0] * b[2],
    a[3] * b[2] + b[3] * a[2] + a[0] * b[1] - a[1] * b[0],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];

  function makeBlocks() {
    const rnd = FX.rng(5150);
    const clusters = Array.from({ length: 9 }, (_, i) => (i + rnd() * 0.85) * (6.283 / 9));
    const spokes = makeFingers().slice(0, 16).map((f) => f.az);
    const list = [];
    for (let i = 0; i < 318; i++) {
      const kind = i < 28 ? 0 : i < 93 ? 1 : i < 248 ? 2 : 3;
      const az = kind === 2 ? spokes[Math.floor(rnd() * spokes.length)] + (rnd() - 0.5) * 0.14
        : clusters[Math.floor(rnd() * clusters.length)] + (rnd() - 0.5) * (kind === 0 ? 0.6 : 1.2);
      const r = kind === 0 ? 1.34 + rnd() * rnd() * 0.65 : kind === 1 ? 1.45 + rnd() * rnd() * 1.6 : kind === 2 ? 1.5 + Math.pow(rnd(), 1.3) * 2.6 : 0.7 + rnd() * 0.6;
      const size = kind === 0 ? 0.03 + rnd() * rnd() * 0.055 : kind === 1 ? 0.018 + rnd() * rnd() * 0.045 : kind === 2 ? 0.008 + rnd() * rnd() * 0.026 : 0.012 + rnd() * rnd() * 0.035;
      const q = qMul(qAxis([-Math.sin(az), 0, Math.cos(az)], (rnd() - 0.25) * 0.8), qAxis([0, 1, 0], rnd() * 6.283));
      list.push({ x: Math.cos(az) * r, z: Math.sin(az) * r, bed: 0.3 + rnd() * 0.3, size, q, flat: 0.36 + rnd() * 0.32 });
    }
    return list;
  }

  function makeBoulders() {
    const rnd = FX.rng(1977);
    const list = [];
    const downrange = Math.atan2(DR[1], DR[0]);
    for (let i = 0; i < BOULDERS; i++) {
      const big = i < 14;
      const az = big ? downrange + (rnd() * 2 - 1) * Math.PI * (0.25 + 0.75 * rnd()) : rnd() * Math.PI * 2;
      const el = (30 + rnd() * 44) * (Math.PI / 180);
      const speed = 1.6 + rnd() * 2.3;
      const g = big ? 1.6 : GRAV;
      const size = big ? 0.028 + Math.pow(rnd(), 1.7) * 0.032 : 0.011 + rnd() * rnd() * 0.022;
      const r0 = 0.3 + rnd() * 0.6;
      const axis = v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
      const vy = big ? Math.sqrt(2 * g * (0.5 + rnd() * rnd() * 1.6)) * 1.12 : Math.sin(el) * speed;
      const vh = big ? 0.7 + rnd() * 1.1 : Math.cos(el) * speed;
      list.push({
        p: [Math.cos(az) * r0, 0.1, Math.sin(az) * r0],
        v: [Math.cos(az) * vh, vy, Math.sin(az) * vh],
        axis, spin: big ? 2 + rnd() * 4 : 3 + rnd() * 9, angle: rnd() * 6, size, g, drag: big ? 0.08 : 0.3,
        heat: rnd() < 0.3 ? 0.25 + rnd() * 0.3 : rnd() * 0.1,
        start: 0.09 + rnd() * 0.1, rest: false, puffT: -9, puff: [0, 0, 0], k: 0,
      });
    }
    return list;
  }

  FX.register({
    id: 'meteor',
    title: 'Meteor Strike',
    order: 10,
    blurb: 'A bolide burns into a golden-hour valley: ablating plume and smoke trail, streamers of ejecta, a ragged dust surge and a leaning mushroom cloud over a molten, block-rimmed crater.',
    duration: 9,
    simRate: 60,
    taa: 0.8,
    create(ctx) {
      const G = ctx.G;
      const noise = ctx.noise;
      FX.glsl.meteor_air = airGLSL();

      const fineLand = ctx.capture && ctx.quality !== 'low' && ctx.quality !== 'medium';
      const HRES = fineLand ? 4096 : 2048;
      const floatLinear = !!G.gl.getExtension('OES_texture_float_linear');
      const HFMT = floatLinear ? 'r32f' : 'r16f';
      const heightT = G.target(HRES, HRES, [HFMT]);
      for (let y = 0; y < HRES; y += 256) {
        G.pass(G.program(HEIGHT_BAKE, { name: 'meteor/height' }), heightT, { uZS: ZS, uRes: HRES }, { viewport: [0, y, HRES, 256] });
        G.finish();
      }
      const shadeT = G.target(1024, 1024, ['rgba8']);
      G.pass(G.program(SHADE_BAKE, { name: 'meteor/terrain-shadow' }), shadeT, { uZS: ZS, uRes: 1024, uHeight: heightT.tex, uSunDir: SUN });
      const IRES = 640;
      const infoT = G.target(IRES, IRES, ['rgba32f'], { filter: 'nearest' });
      G.pass(G.program(INFO_BAKE, { name: 'meteor/info' }), infoT, { uZS: ZS, uRes: IRES, uHeight: heightT.tex });
      const infoData = G.readFloat(infoT);
      G.destroyTarget(infoT);
      const info = (x, z) => {
        const fx = FX.clamp((x + 16) / 32 * IRES - 0.5, 0, IRES - 1.001), fz = FX.clamp((z + 16) / 32 * IRES - 0.5, 0, IRES - 1.001);
        const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
        const at = (a, b, c) => infoData[(b * IRES + a) * 4 + c];
        const h = lerp(lerp(at(i, j, 0), at(i + 1, j, 0), u), lerp(at(i, j + 1, 0), at(i + 1, j + 1, 0), u), v);
        const k = (j + (v > 0.5 ? 1 : 0)) * IRES + i + (u > 0.5 ? 1 : 0);
        return { h, forest: infoData[k * 4 + 1], water: infoData[k * 4 + 2], hedge: infoData[k * 4 + 3] };
      };

      const terrain = ctx.mesh(fineLand ? gridGeometry(1300, 1100) : gridGeometry(ctx.pick({ low: 300, medium: 400, high: 520, ultra: 640 }), ctx.pick({ low: 260, medium: 360, high: 480, ultra: 600 })), { attribs: [4], max: 1 });
      const set = placeSet(info);

      const readBake = (frag, name, w, h, uniforms) => {
        const tgt = G.target(w, h, ['rgba32f'], { filter: 'nearest' });
        G.pass(G.program(frag, { name }), tgt, { uZS: ZS, ...uniforms });
        const data = G.readFloat(tgt);
        G.destroyTarget(tgt);
        return data;
      };
      const PRES = 1024, FRES = 640;
      let plotData = readBake(PLOT_BAKE, 'meteor/plots', PRES, PRES, { uRes: PRES });
      let farData = readBake(FARINFO_BAKE, 'meteor/far-info', FRES, FRES, { uRes2: [FRES, FRES], uHeight: heightT.tex });
      const plotAt = (x, z) => {
        const i = FX.clamp(Math.floor((x + 16) / 32 * PRES), 0, PRES - 1), j = FX.clamp(Math.floor((z + 16) / 32 * PRES), 0, PRES - 1);
        const k = (j * PRES + i) * 4;
        return { crop: Math.round(plotData[k]), ang: plotData[k + 1], edge: plotData[k + 2], kind: plotData[k + 3] };
      };
      const farAt = (x, z) => {
        const fx = FX.clamp((x - FAR[0]) / (FAR[2] - FAR[0]) * FRES - 0.5, 0, FRES - 1.001), fz = FX.clamp((z - FAR[1]) / (FAR[3] - FAR[1]) * FRES - 0.5, 0, FRES - 1.001);
        const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
        const at = (a, b) => farData[(b * FRES + a) * 4];
        const h = lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
        const k = ((j + (v > 0.5 ? 1 : 0)) * FRES + i + (u > 0.5 ? 1 : 0)) * 4;
        return { h, forest: farData[k + 1], woods: farData[k + 2], steep: farData[k + 3] };
      };
      const env = envSet(set, info, plotAt, farAt);
      plotData = farData = null;

      const nearT = G.target(NEAR_RES[0], NEAR_RES[1], [HFMT]);
      G.pass(G.program(NEAR_BAKE, { name: 'meteor/near-height' }), nearT, { uZS: ZS, uRes: HRES, uRes2: NEAR_RES });
      const nearShadeT = G.target(NEAR_RES[0], NEAR_RES[1], ['rgba8']);
      G.pass(G.program(NEAR_SHADE_BAKE, { name: 'meteor/near-shadow' }), nearShadeT, { uZS: ZS, uRes2: NEAR_RES, uHeight: heightT.tex, uNearH: nearT.tex, uSunDir: SUN });
      const nearData = G.readFloat(nearT);
      const nearH = (x, z) => {
        const W = NEAR_RES[0], H = NEAR_RES[1];
        const fx = FX.clamp((x - NEAR[0]) / (NEAR[2] - NEAR[0]) * W - 0.5, 0, W - 1.001), fz = FX.clamp((z - NEAR[1]) / (NEAR[3] - NEAR[1]) * H - 0.5, 0, H - 1.001);
        const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
        const at = (a, b) => nearData[(b * W + a) * 4];
        return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
      };
      const inNear = (x, z) => x > NEAR[0] + 0.35 && x < NEAR[2] - 0.35 && z > NEAR[1] + 0.35 && z < NEAR[3] - 0.35;
      const groundAt = (x, z) => (inNear(x, z) ? nearH(x, z) : info(x, z).h);
      for (const list of [set.conifers, set.broad, set.ridge, set.tufts, set.houses, set.barns, env.orchard, env.shrubs, env.bales]) {
        for (const t of list) if (inNear(t[0], t[2])) t[1] += nearH(t[0], t[2]) - info(t[0], t[2]).h;
      }
      for (const g of [...set.gust, ...set.thermal]) if (inNear(g[0], g[2])) g[1] += nearH(g[0], g[2]) - info(g[0], g[2]).h;
      {
        const rnd = FX.rng(90211);
        for (let i = 0, n = 0; i < 12000 && n < 520; i++) {
          const x = -10 + rnd() * 20, z = 6.6 + rnd() * 7, size = rnd(), yaw = rnd() * 6.283, tint = rnd() * 0.79, seed = rnd();
          if (!inNear(x, z) || Math.abs(x - 0.35) < 0.9 || noise2(x * 2.3, z * 2.3, 71) < 0.55) continue;
          const h = nearH(x, z);
          if (Math.hypot(nearH(x + 0.03, z) - h, nearH(x, z + 0.03) - h) > 0.032) continue;
          env.shrubs.push([x, h - 0.006, z, 0.016 + 0.032 * size * size, yaw, tint, seed * 0.95, 1]);
          n++;
        }
      }

      const makeProps = (geo, list) => {
        const m = ctx.mesh(geo, { attribs: [4, 4], max: Math.max(1, list.length) });
        list.forEach((it, i) => m.data.set(it, i * 8));
        m.count = list.length;
        return m;
      };
      const nearLens = (t) => t[2] > -3.5 && Math.abs(t[0]) < 9;
      const third = (list, k) => list.filter((_, i) => i % 3 === k);
      const long = (g) => { for (let i = 0; i < g.positions.length; i += 3) g.positions[i] *= 1.9; return g; };
      const props = [
        ...[0, 1].map((k) => makeProps(spruceGeometry(6 + k, 911 + k * 57, 1.45 + k * 0.3), set.conifers.filter((_, i) => i % 2 === k))),
        ...[0, 1, 2].map((k) => makeProps(broadleafGeometry(3 + k), third(set.broad.filter(nearLens), k))),
        ...[0, 1].map((k) => makeProps(broadleafGeometry(3 + k, 0), set.broad.filter((t) => !nearLens(t)).filter((_, i) => i % 2 === k))),
        makeProps(houseGeometry(), set.houses),
        makeProps(long(houseGeometry()), set.barns),
        makeProps(towerGeometry(), set.towers),
        makeProps(pylonGeometry(), set.pylons),
        makeProps(spruceGeometry(), set.ridge),
        makeProps(tuftGeometry(), set.tufts),
      ];
      const narrow = (g) => { for (let i = 0; i < g.positions.length; i += 3) { g.positions[i] *= 0.42; g.positions[i + 2] *= 0.42; } return g; };
      props.push(
        makeProps(blobGeometry(11, 0.62, 0.42, 0.55, 0.3), env.orchard),
        makeProps(baleGeometry(), env.bales),
        makeProps(blobGeometry(12, 0.4, 0.55, 0.75, 0.34), env.shrubs),
        makeProps(narrow(broadleafGeometry(3, 0)), env.poplars),
        makeProps(broadleafGeometry(5, 0), env.island),
      );
      const mats = new FX.Materials(G, ['rock', 'granite', 'grass', 'moss', 'soil', 'snow'], { size: ctx.pick({ low: 512, medium: 512, high: 1024, ultra: 1024 }) });
      const farShadeT = G.target(2048, 2048, ['rgba8']);
      G.pass(G.program(FARSHADE_BAKE, { name: 'meteor/range-shadow' }), farShadeT, { uZS: ZS, uRes: 2048, uHeight: heightT.tex, uSunDir: SUN });
      const terrainProg = ctx.program(mats.defines + TERRAIN_FS, { vs: TERRAIN_VS, name: 'meteor/terrain' });
      const propProg = ctx.program(PROP_FS, { vs: PROP_VS(false), name: 'meteor/props' });
      const propShadowProg = ctx.program(PROP_SHADOW_FS, { vs: PROP_VS(true), name: 'meteor/prop-shadows' });

      const shadeO = G.target(2048, 2048, ['rgba8']);
      G.clear(shadeO, [0, 0, 0, 0]);
      {
        const fake = { scene: shadeO, width: 2048, height: 2048, camera: { uniforms: () => ({}) } };
        const gl = G.gl;
        [[0, 0], [0.018, 0.012], [-0.016, 0.022], [0.008, -0.02]].forEach(([ja, je], k) => {
          gl.colorMask(k === 0, k === 1, k === 2, k === 3);
          const s = v3.norm([SUN[0] + ja, SUN[1] + je * 0.6, SUN[2] - ja]);
          for (const m of props) m.draw(fake, propShadowProg, { uHit: -1, uSunDir: s }, m.count, { depthTest: false, depthWrite: false, cull: false });
        });
        gl.colorMask(true, true, true, true);
      }

      const crags = [
        ['outcrop', 0, 1, 16, 0.2, 0.5, 0.45], ['outcrop', 1, 1, 14, 0.18, 0.42, 0.45], ['cliff', 0, 1, 7, 0.28, 0.55, 0.5],
        ['block', 0, 1, 70, 0.035, 0.13, 0.35], ['boulder', 2, 1, 60, 0.035, 0.11, 0.4], ['slab', 0, 1, 70, 0.05, 0.17, 0.35],
        ['stone', 0, 1, 260, 0.014, 0.05, 0.25],
      ].map(([kind, variant, lod, count, s0, s1, bed], k) => {
        const geo = kind === 'stone' ? FX.rockGeometry(kind, variant, lod) : jointedRock(kind, variant);
        const mesh = ctx.mesh(geo, { attribs: [4, 4, 4], max: count });
        const rnd = FX.rng(3301 + k * 977);
        let n = 0;
        for (let i = 0; i < count * 40 && n < count; i++) {
          const x = -10 + rnd() * 20, z = 6.6 + Math.pow(rnd(), 1.3) * 6.8, sr = rnd(), yaw = rnd() * 6.283, tx = rnd() - 0.5, tz = rnd() - 0.5;
          const size = lerp(s0, s1, sr * sr);
          if (Math.abs(x - 0.35) < 0.7 + size * 2 + rnd() * 0.8) continue;
          if (FX.noise1(x * 1.9, 31 + k % 3) + FX.noise1(z * 1.8, 47) < 0.05) continue;
          const h = groundAt(x, z);
          const q = qMul(qAxis(v3.norm([tx, 0.001, tz]), 0.35 * Math.hypot(tx, tz)), qAxis([0, 1, 0], yaw));
          mesh.data.set([x, h - size * bed, z, size, ...q, 0, size * bed, 0, 0], n++ * 12);
        }
        mesh.count = n;
        return mesh;
      });
      const cragProg = ctx.program(mats.defines + CRAG_FS, { vs: ROCK_VS, name: 'meteor/crags' });
      {
        const fake = { scene: shadeO, width: 2048, height: 2048, camera: { uniforms: () => ({}) } };
        const cragShadow = ctx.program(PROP_SHADOW_FS.replace('in vec3 vWorld; in vec3 vN; in vec4 vInfo; in float vBurn;', ''), { vs: CRAG_SHADOW_VS, name: 'meteor/crag-shadows' });
        for (let k = 0; k < 4; k++) {
          G.gl.colorMask(k === 0, k === 1, k === 2, k === 3);
          const s = v3.norm([SUN[0] + [0, 0.018, -0.016, 0.008][k], SUN[1] + [0, 0.007, 0.013, -0.012][k], SUN[2]]);
          for (const m of crags) m.draw(fake, cragShadow, { uSunDir: s }, m.count, { depthTest: false, depthWrite: false, cull: false });
        }
        G.gl.colorMask(true, true, true, true);
      }

      const bankH = (u) => info(BRIDGE.x + Math.cos(BRIDGE.yaw) * u, BRIDGE.z + Math.sin(BRIDGE.yaw) * u).h;
      const waterY = -0.06, deckY = Math.max(waterY + 0.085, Math.min(bankH(-0.46), bankH(0.46)) + 0.018);
      const foot = (u) => Math.max(waterY - 0.04, bankH(u) - 0.02);
      const bridge = ctx.mesh(bridgeGeometry(waterY, deckY, bankH(-0.46), bankH(0.46), foot(-0.36), foot(0.36)), { attribs: [4, 4, 4], max: 1 });
      bridge.data.set([BRIDGE.x, 0, BRIDGE.z, 1, ...qAxis([0, 1, 0], -BRIDGE.yaw), 0, waterY, 0, 0], 0);
      bridge.count = 1;
      const bridgeProg = ctx.program(BRIDGE_FS, { vs: BRIDGE_VS, name: 'meteor/bridge' });
      {
        const fake = { scene: shadeO, width: 2048, height: 2048, camera: { uniforms: () => ({}) } };
        const prog = ctx.program('out vec4 o;\nvoid main(){ o = vec4(1.0); }', { vs: CRAG_SHADOW_VS, name: 'meteor/bridge-shadow' });
        for (let k = 0; k < 4; k++) {
          G.gl.colorMask(k === 0, k === 1, k === 2, k === 3);
          const s = v3.norm([SUN[0] + [0, 0.018, -0.016, 0.008][k], SUN[1] + [0, 0.007, 0.013, -0.012][k], SUN[2]]);
          bridge.draw(fake, prog, { uSunDir: s }, 1, { depthTest: false, depthWrite: false, cull: false });
        }
        G.gl.colorMask(true, true, true, true);
      }

      const farMesh = (geo, list) => {
        const max = 26000;
        const kept = list.length > max ? list.filter((_, i) => (i * 0.6180339) % 1 < max / list.length) : list;
        const m = ctx.mesh(geo, { attribs: [4, 4], max: Math.max(1, kept.length) });
        kept.slice().reverse().forEach((it, i) => m.data.set(it, i * 8));
        m.count = kept.length;
        return m;
      };
      const farWoods = [farMesh(farConiferGeometry(), env.farConifers), farMesh(blobGeometry(9, 0.52, 0.5, 0.45, 0.3), env.farBroad)];
      const farTreeProg = ctx.program(FARTREE_FS, { vs: FARTREE_VS, name: 'meteor/far-woods' });

      const chimneys = chimneySmoke(set);
      const columns = ctx.mesh(smokeGeometry(), { attribs: [4, 4], max: Math.max(1, chimneys.length) });
      chimneys.forEach((it, i) => columns.data.set(it, i * 8));
      columns.count = chimneys.length;
      const smokeProg = ctx.program(SMOKE_FS, { vs: SMOKE_VS, name: 'meteor/chimney-smoke' });

      const blazes = ctx.mesh(smokeGeometry(40), { attribs: [4, 4, 4], max: COLUMNS.length });
      COLUMNS.forEach(([x, z, H, w, start, strength, leanX, leanZ, soot, spread, seed], i) =>
        blazes.data.set([x, info(x, z).h + 0.01, z, H, seed, w, start, strength, leanX, leanZ, soot, spread], i * 12));
      blazes.count = COLUMNS.length;
      const blazeProg = ctx.program(BLAZE_FS, { vs: BLAZE_VS, name: 'meteor/fire-columns' });

      const nearGrid = ctx.mesh(gridGeometry(ctx.pick({ low: 360, medium: 520, high: 700, ultra: 840 }), ctx.pick({ low: 150, medium: 220, high: 290, ultra: 345 })), { attribs: [4], max: 1 });
      const nearProg = ctx.program(mats.defines + TERRAIN_FS, { vs: NEAR_VS, name: 'meteor/near-terrain' });

      const aoT = G.target(2048, 2048, ['rgba8']);
      G.clear(aoT, [0, 0, 0, 0]);
      {
        const feet = [];
        const add = (x, z, hx, hz, yaw, k) => { if (Math.abs(x) < 16 && Math.abs(z) < 16) feet.push(x, z, hx, hz, yaw, k, 0, 0); };
        const round = (list, r, k) => { for (const t of list) add(t[0], t[2], t[3] * r, t[3] * r, 0, k); };
        round(set.conifers, 0.3, 0.7);
        round(set.broad, 0.42, 0.7);
        round(set.ridge, 0.24, 0.65);
        round(set.tufts, 0.7, 0.45);
        round(env.orchard, 0.6, 0.6);
        round(env.shrubs, 0.8, 0.6);
        round(env.bales, 0.62, 0.65);
        round(env.poplars, 0.2, 0.6);
        round(env.island, 0.45, 0.6);
        round(env.farConifers, 0.3, 0.55);
        round(env.farBroad, 0.45, 0.55);
        for (const h of set.houses) add(h[0], h[2], h[3] * 0.82, h[3] * 0.58, h[4], 0.75);
        for (const h of set.barns) add(h[0], h[2], h[3] * 1.5, h[3] * 0.6, h[4], 0.75);
        for (const h of set.towers) add(h[0], h[2], h[3] * 0.13, h[3] * 0.13, h[4], 0.75);
        for (const m of crags) for (let i = 0; i < m.count; i++) add(m.data[i * 12], m.data[i * 12 + 2], m.data[i * 12 + 3] * 0.95, m.data[i * 12 + 3] * 0.95, 0, 0.7);
        add(BRIDGE.x, BRIDGE.z, 0.5, 0.05, BRIDGE.yaw, 0.55);
        const quads = ctx.mesh(quadGeometry(), { attribs: [4, 4], max: feet.length / 8 });
        quads.data.set(feet);
        quads.count = feet.length / 8;
        const fake = { scene: aoT, width: 2048, height: 2048, camera: { uniforms: () => ({}) } };
        quads.draw(fake, ctx.program(FOOT_FS, { vs: FOOT_VS, name: 'meteor/contact' }), {}, quads.count, { depthTest: false, depthWrite: false, cull: false, blend: 'premult' });
      }

      const wire = ctx.mesh(ribbonGeometry(), { attribs: [4, 4], max: 420 });
      const wireProg = ctx.program(WIRE_FS, { vs: WIRE_VS, name: 'meteor/wires' });
      const rocks = [11, 12, 13, 14].map((s) => ctx.mesh(rockGeometry(s, 3, { lump: 0.95, cuts: 14, smooth: 0.1 }), { attribs: [4, 4, 4], max: BOULDERS }));
      const rockProg = ctx.program(ROCK_FS, { vs: ROCK_VS, name: 'meteor/boulders' });
      const bolide = ctx.mesh(rockGeometry(7, 5, { lump: 0.95, cuts: 4, smooth: 0.45 }), { attribs: [4, 4, 4], max: 1 });
      const bolideProg = ctx.program(BOLIDE_FS, { vs: BOLIDE_VS, name: 'meteor/bolide' });

      const slabs = makeBlocks();
      const slabMeshes = [31, 32, 33].map((seed) => ctx.mesh(rockGeometry(seed, 2, { box: true, cuts: 6, lump: 0.36, smooth: 0.08 }), { attribs: [4, 4, 4], max: slabs.length }));
      slabMeshes.forEach((mesh, m) => {
        let n = 0;
        slabs.forEach((b, i) => {
          if (i % slabMeshes.length === m) mesh.data.set([b.x, b.z, b.bed, b.size, ...b.q, b.flat, 0, 0, 0], n++ * 12);
        });
        mesh.count = n;
      });
      const slabProg = ctx.program(ROCK_FS, { vs: BLOCK_VS, name: 'meteor/rim-blocks' });
      const blockShadows = new Float32Array(24 * 4);
      slabs.slice().sort((a, b) => b.size - a.size).slice(0, 24).forEach((b, i) => blockShadows.set([b.x, b.z, b.size * 0.8, 0], i * 4));

      const NF = ctx.pick({ low: 24, medium: 30, high: 38, ultra: NFMAX });
      const fingers = makeFingers().slice(0, NF);
      const rays = new Float32Array(NFMAX * 4), rayT = new Float32Array(NFMAX), fingerA = new Float32Array(NFMAX * 4), fingerB = new Float32Array(NFMAX * 4);
      fingers.forEach((q, i) => {
        const L = landing(q);
        rays.set([Math.cos(q.az), Math.sin(q.az), Math.max(L.r, 3.0 + 1.6 * q.seed), Math.min(q.w * 1.2, 0.2)], i * 4);
        rayT[i] = L.t;
        fingerA.set([q.az, q.el, q.v, q.r0], i * 4);
        fingerB.set([q.tau, q.t0, q.curl, q.w], i * 4);
      });
      const landF = new Float32Array(NFMAX * 4);
      fingers.forEach((q, i) => {
        const L = landing(q), x = Math.cos(q.az) * L.r, z = Math.sin(q.az) * L.r;
        landF.set([x, z, L.t, Math.abs(x - riverX(z)) < 0.24 && z < 9 ? 1 : 0], i * 4);
      });
      const curtTex = G.tex2D(CURT_N, 1, { format: 'rgba32f', data: curtainTable(fingers), filter: floatLinear ? 'linear' : 'nearest', wrap: 'repeat' });
      const curtProg = ctx.program(CURTAIN_FS, { name: 'meteor/ejecta-curtain' });
      const curtComp = ctx.program(CURTAIN_COMP_FS, { name: 'meteor/ejecta-curtain-composite' });
      let curtT = null;
      const smoke = new Float32Array(NFIRE * 4), therm = new Float32Array(NTHERM * 4), gust = new Float32Array(NGUST * 4);
      set.thermal.forEach((v, i) => therm.set(v, i * 4));
      set.gust.forEach((v, i) => gust.set(v, i * 4));
      const glowF = new Float32Array(8 * 4);
      set.smoke.slice(0, 8).forEach((v, i) => glowF.set(v, i * 4));
      set.smoke.forEach((s, i) => smoke.set(s, i * 4));

      const skyProg = ctx.program(SKY_FS, { vs: SKY_VS, name: 'meteor/sky' });
      const cloudT = G.target(2816, 976, ['rgba8'], { filter: 'linear' });
      const bakeClouds = (weather = WEATHER, looks = ctx.capture ? 6 : 2) => {
        const stage = { G, noise, look: { sunDir: SUN } }, c = FX.Clouds.params({ weather, air: AIR_LOOK.air });
        const map = FX.Clouds.map(stage, c);
        const tmp = FX.Clouds.bake(stage, { atlas: cloudT }, c, map, [0, 0, cloudT.w, cloudT.h], { az: CLOUD_WIN[0], width: CLOUD_WIN[1], lo: 0, range: CLOUD_WIN[2] }, looks);
        G.destroyTarget(tmp);
        G.destroyTarget(map);
      };
      bakeClouds();
      const trailProg = ctx.program(TRAIL, { name: 'meteor/trail' });
      const hazeProg = ctx.program(HAZE, { name: 'meteor/heat-haze' });
      const flashProg = ctx.program(FLASH, { name: 'meteor/flash' });

      const occlT = G.target(2048, 2048, ['rg16f'], { depth: true });
      {
        G.pass(G.program(OCCL_BAKE, { name: 'meteor/occluder-ground' }), occlT, { uZS: ZS, uRes: 2048, uHeight: heightT.tex, uNearH: nearT.tex }, { depthTest: true, depthWrite: true, depthFunc: 'always' });
        const occlProg = ctx.program(OCCL_FS, { vs: PROP_VS('occl'), name: 'meteor/occluders' });
        const fake = { scene: occlT, width: 2048, height: 2048, camera: { uniforms: () => ({}) } };
        for (const m of props) m.draw(fake, occlProg, { uHit: -1 }, m.count, { depthTest: true, depthWrite: true, cull: false });
      }

      const size = ctx.pick({ low: [96, 64, 96], medium: [120, 80, 120], high: [144, 96, 144], ultra: [168, 112, 168] });
      const fluid = ctx.fluid({
        size, voxel: 12.6 / size[0], source: SOURCE, medium: MEDIUM,
        params: {
          buoyancy: 1.15, weight: 0.12, vorticity: 8.5, turbulence: 1.15, turbFreq: 1.15, turbScroll: 0.2, damping: 0.34,
          ignition: 50, burnRate: 0, heat: 0, soot: 0, expansion: 0, flameDecay: 4.5,
          cooling: 1.0, coolingLinear: 0.035, insulation: 1.25, smokeDissipation: 0.012, fuelDissipation: 1, tempRef: 2.0,
          restPeriod: 0.70, maxSpeed: 10, vcycles: 1, smooth: 3, coarseIters: 20,
        },
      });
      const vnData = new Uint8Array(32 * 32 * 32 * 4), vnRnd = FX.rng(4242);
      for (let i = 0; i < vnData.length; i++) vnData[i] = Math.floor(vnRnd() * 256);
      const vnTex = ctx.G.tex3D(32, 32, 32, { format: 'rgba8', filter: 'linear', wrap: 'repeat', data: vnData });
      const vol = ctx.volume(fluid, {
        lookup: HEAD_LOOKUP,
        medium: { uVNoise: vnTex, uDensity: 15, uFireI: 2.0, uCraterI: 0, uFlashI: 0, uCapFade: 1, uCapLobe: 0, uFireLift: 0, uSurgeThin: 0, uBoom: [0, 0, 0], uTmax: 2350, uEarly: 0, uGlowMid: 0, uGlowLate: 0, uSoot: 0, uDustAge: 0, uCore: [0, 0, 0, 0.5], uSoilMix: 0, uSkinG: 0, uSkinFade: 0, uHitCore: 0, uThiMin: 2150, uNewborn: 0, uHeadK: 0.70, uHollowK: 1.00, uSide: 0, uCraterLow: 0, uBill: 0, uBig: 0, uRope: 0, uRopeT: 0, uCapHold: 0, uCrisp: 0, uGlowHigh: 0, uLate: 0, uCapC: [0, 4, 0], uRoll: [1, 0], uHeadLight: fluid.lightVol.tex, uHeadN: fluid.gHalf.n, uHeadTile: fluid.gHalf.tiles, uHeadSun: [1, 1, 1], uHeadSky: [0, 0, 0], uHeadGround: [0, 0, 0], uHeadEye: [0, 2, 10] },
        params: {
          sunDir: SUN, sunColor: [3.8, 2.4, 1.25], skyColor: [0.3, 0.41, 0.8], groundColor: [0.12, 0.075, 0.042],
          g1: 0.55, g2: -0.2, phaseBlend: 0.35,
          detailScale: 0.98, detail: 0.66, erodeRef: 0.46, warp: 0.035, tempDetail: 0.25,
          stepVoxels: 0.95, fireScatter: 0.8, densityCut: 0.012, resolution: 0.7, temporal: 0.8,
        },
      });

      const pc = (lo, md, hi, ul) => ctx.pick({ low: lo, medium: md, high: hi, ultra: ul });
      const plume = ctx.particles({ count: pc(10000, 16000, 26000, 36000), update: PLUME_UPDATE, look: PLUME_LOOK, fluid, blend: 'alpha', shutter: 1 / 60, occlusion: 3, soft: 0.05, minPx: 0.7 });
      const dirt = ctx.particles({ count: pc(10000, 18000, 30000, 44000), update: DIRT_UPDATE, look: DIRT_LOOK, fluid, blend: 'alpha', hard: 0.3, shutter: 1 / 55, occlusion: 13, soft: 0.02, minPx: 0.75 });
      const spall = ctx.particles({ count: pc(1300, 2600, 4000, 6500), update: SPALL_UPDATE, look: SPALL_LOOK, fluid, shutter: 1 / 45, occlusion: 6, soft: 0.02 });
      const ablate = ctx.particles({ count: pc(1500, 3000, 4500, 7000), update: ABLATE_UPDATE, look: ABLATE_LOOK, shutter: 1 / 55, soft: 0.03 });
      const embers = ctx.particles({ count: pc(700, 1300, 2200, 3200), update: EMBER_UPDATE, look: EMBER_LOOK, fluid, shutter: 1 / 35, occlusion: 7, soft: 0.02 });
      const wisps = ctx.particles({ count: pc(600, 1000, 1600, 2400), update: WISP_UPDATE, look: WISP_LOOK, fluid, blend: 'alpha', shutter: 1 / 24, occlusion: 3.5, soft: 0.03 });

      let boulders = makeBoulders();
      const rockP = new Float32Array(FED * 4), rockQ = new Float32Array(FED * 4), shadowRocks = new Float32Array(FED * 4);
      let tick = 0;

      const groundY = (x, z) => (Math.abs(x) < 15.9 && Math.abs(z) < 15.9 ? groundAt(x, z) : 0);
      const stepBoulders = (t, dt) => {
        const ti = t + dt - T_HIT;
        boulders.forEach((b, i) => {
          const prev = b.p.slice();
          const live = ti >= b.start && !b.rest;
          if (live) {
            b.v[1] -= b.g * dt;
            b.v = v3.scale(b.v, Math.exp(-b.drag * dt));
            b.p = v3.add(b.p, v3.scale(b.v, dt));
            b.angle += b.spin * dt;
            const r = Math.hypot(b.p[0], b.p[2]);
            const floor = groundY(b.p[0], b.p[2]) - 0.85 * (1 - smoothstep(0.55, 1.45, r)) + b.size * 0.45;
            if (b.p[1] < floor && b.v[1] < 0) {
              const hit = -b.v[1];
              b.p[1] = floor;
              b.v = [b.v[0] * 0.42, hit * 0.22, b.v[2] * 0.42];
              b.spin *= 0.5;
              if (hit > 0.7) { b.puffT = t; b.puff = b.p.slice(); b.puffV = [b.v[0], 0, b.v[2]]; }
              if (v3.len(b.v) < 0.35) { b.rest = true; }
            }
          }
          if (i >= FED) return;
          if (t - b.puffT < 0.1) {
            const d = b.puffV || [0, 0, 0], p = b.puff;
            rockP.set([p[0] + d[0] * 0.14, p[1], p[2] + d[2] * 0.14, 0.11 + b.size * 2.2], i * 4);
            rockQ.set([p[0] - d[0] * 0.08, p[1], p[2] - d[2] * 0.08, Math.min(1, 0.45 + b.size * 8)], i * 4);
          } else {
            rockP.set([...b.p, 0], i * 4);
            rockQ.set([...prev, 0], i * 4);
          }
          shadowRocks.set([...b.p, ti >= b.start ? b.size : 0], i * 4);
        });
      };

      const FIRE = { p: [0, 0.7, 0], c: [0, 0, 0], r: 0.2 };
      const fireAt = (ti) => {
        if (ti < 0) { FIRE.c = [0, 0, 0]; FIRE.r = 0; return FIRE; }
        const k = smoothstep(0.004, 0.05, ti) * (1.1 * Math.exp(-ti * 5.5) + 0.85 * Math.exp(-ti * 1.55));
        FIRE.p = [0.2 * DR[0], 0.6 + 0.9 * smoothstep(0, 1.5, ti), 0.2 * DR[1]];
        FIRE.r = 0.2 + 1.9 * Math.pow(Math.min(ti / 0.6, 1), 0.45) + 0.3 * smoothstep(0.45, 1.2, ti);
        const warm = smoothstep(0.08, 1.2, ti);
        const hit = flashAt(ti);
        FIRE.c = [lerp(26, 26, warm) * k + 16 * hit, lerp(17, 11, warm) * k + 12 * hit, lerp(8, 3.0, warm) * k + 8 * hit];
        return FIRE;
      };
      const restPeriodAt = (t) => {
        const P = (u) => 0.7 + 0.12 * smoothstep(T_HIT + 1.7, T_HIT + 2.9, u);
        const a = Math.min(t, T_HIT + 1.7);
        let ph = a / 0.7;
        if (t > a) { const n = 48, h = (t - a) / n; for (let i = 0; i < n; i++) ph += h / P(a + (i + 0.5) * h); }
        return t > 1e-6 ? t / ph : 0.7;
      };

      const boomAt = (ti) => {
        const pre = 0.5 * smoothstep(-0.75, 0.02, ti) ** 2 * Math.exp(-Math.max(ti, 0) * 7);
        if (ti < 0) return [0.7 * pre, 0.39 * pre, 0.17 * pre];
        const a = smoothstep(0.004, 0.056, ti) * Math.exp(-Math.max(ti - 0.07, 0) / 0.17);
        const b = smoothstep(0, 0.1, ti) * Math.exp(-ti * 1.5);
        const c = smoothstep(0, 0.04, ti) * (1 - smoothstep(0.12, 0.75, ti));
        const g = (1 + 0.45 * flashAt(ti)) * (1 + 0.7 * (1 - smoothstep(0.15, 0.6, ti)));
        return [1.2 * a + 0.3 * b + 0.8 * c + 0.7 * pre, 0.72 * a + 0.13 * b + 0.35 * c + 0.39 * pre, 0.4 * a + 0.04 * b + 0.11 * c + 0.17 * pre].map((v) => v * g);
      };

      const lights = (t) => {
        const ti = t - T_HIT;
        const lamp = v3.add(v3.sub(along(headShown(t)), v3.scale(DIR, 0.7)), [0, 0.3, 0]);
        const i0 = 3.4 * (1.0 + 13.0 * Math.pow(sat(t / T_HIT), 3)) * (1.0 - 0.15 * smoothstep(T_HIT - 0.3, T_HIT, t)) * (1 - smoothstep(0, 0.07, ti));
        const floor = ti >= 0 ? Math.exp(-ti * 0.2) * smoothstep(0.2, 1.0, ti) * (1 - 0.6 * smoothstep(1.4, 2.8, ti)) : 0;
        return {
          uLP: [...lamp, ...FIRE.p, 0, 0.35, 0],
          uLC: [i0, i0 * 0.66, i0 * 0.4, FIRE.c[0] * 0.6, FIRE.c[1] * 0.6, FIRE.c[2] * 0.6, 3.0 * floor, 0.95 * floor, 0.2 * floor],
          uFlashFar: 2.8 * flashAt(ti),
          uFire: [...FIRE.p, FIRE.r], uFireC: FIRE.c.map((v) => v * (1 + 1.25 * smoothstep(0.1, 0.3, ti) * (1 - smoothstep(0.8, 2.2, ti)))), uFireAge: Math.max(ti, 0),
        };
      };

      return {
        fluid, clouds: bakeClouds,
        reset() {
          fluid.reset();
          vol.reset();
          dirt.reset();
          plume.reset();
          spall.reset();
          ablate.reset();
          embers.reset();
          wisps.reset();
          boulders = makeBoulders();
          rockP.fill(0);
          rockQ.fill(0);
          shadowRocks.fill(0);
          tick = 0;
        },
        step(t, dt) {
          stepBoulders(t, dt);
          const every = ctx.capture ? 1 : 2;
          if (++tick % every === 0) {
            const t0 = t - dt * (every - 1), sdt = dt * every;
            const hit0 = ctx.capture ? t + dt - T_HIT : t0 - T_HIT;
            fluid.params.restPeriod = restPeriodAt(t0);
            fluid.step(t0, sdt, { uHit: hit0, uRockP: rockP, uRockQ: rockQ, uTongue: TONGUE_DATA, uTongueB: TONGUE_REACH });
          }
          const hit = t - T_HIT;
          plume.step(t, dt, { uHit: t + dt - T_HIT, uTi: t + dt - T_HIT, uHeight: heightT.tex, uZS: ZS, uFA: fingerA, uFB: fingerB, uNF: NF, uSunDirP: SUN });
          dirt.step(t, dt, { uTongue: TONGUE_DATA, uTongueB: TONGUE_REACH, uHit: hit, uHeight: heightT.tex, uZS: ZS, uFA: fingerA, uFB: fingerB, uNF: NF, uLand: landF });
          spall.step(t, dt, { uHit: hit, uHeight: heightT.tex, uZS: ZS });
          ablate.step(t, dt, { uStart: START, uDir: DIR });
          embers.step(t, dt, { uHit: hit, uHeight: heightT.tex, uZS: ZS });
          wisps.step(t, dt, { uHit: hit, uFires: smoke, uNFire: set.smoke.length, uTherm: therm, uGust: gust });
        },
        camera(t) {
          const pose = cameraPath(t);
          const ti = t - T_HIT;
          if (ti <= 0) return pose;
          const fw = v3.norm(v3.sub(pose.target, pose.eye)), right = v3.norm(v3.cross(fw, [0, 1, 0])), up = v3.cross(right, fw);
          let yaw = 0, pitch = 0;
          const jolt = (t0, amp, ramp, decay, seed) => {
            const a = ti - t0;
            if (a <= 0) return;
            const env = amp * smoothstep(0, ramp, a) * Math.exp(-a * decay);
            yaw += env * (0.55 * Math.sin(a * 2 * Math.PI * 11.0) + 0.45 * FX.noise1(t * 17, seed));
            pitch += env * (0.55 * Math.sin(a * 2 * Math.PI * 13.0 + 1.9) + 0.45 * FX.noise1(t * 17, seed + 1));
          };
          const reach = tongueReach(Math.atan2(pose.eye[2], pose.eye[0]));
          const arrive = v3.len(pose.eye) / (BLAST_V * reach);
          jolt(0.4, 0.0018, 0.05, 3.5, 5);
          jolt(arrive, 0.0036, 0.1, 2.6, 11);
          const d = v3.len(v3.sub(pose.target, pose.eye));
          pose.target = v3.add(pose.target, v3.add(v3.scale(right, yaw * d), v3.scale(up, pitch * d)));
          return pose;
        },
        render(f) {
          const t = f.time, ti = t - T_HIT;
          fireAt(ti);
          const L = lights(t);
          const trailHead = along(headShown(t)), trailK = (0.45 + 0.65 * smoothstep(0, 0.3, ti)) * lerp(1, 0.45, smoothstep(0, 4.5, ti));
          const boom = boomAt(ti);
          vol.medium.uCraterI = ti >= 0 ? 2.65 * Math.exp(-ti * 0.42) * smoothstep(0, 0.2, ti) * (1 + 0.4 * smoothstep(0.8, 2.2, ti)) : 0;
          vol.medium.uCraterLow = smoothstep(0.7, 1.7, ti);
          vol.medium.uCapFade = Math.exp(-Math.max(ti - 0.75, 0) * 1.7);
          vol.medium.uCapLobe = smoothstep(0.4, 2.2, ti);
          vol.medium.uGlowHigh = smoothstep(0.8, 1.4, ti);
          {
            const late = Math.max(ti, 0), drift = 0.27 * Math.min(Math.max(late - 0.8, 0), 4.5) * (1 - 0.3 * smoothstep(3, 5, late));
            vol.medium.uCapC = [drift, 1.0 + 4.2 * (1 - Math.exp(-late * 0.56)), 0];
            vol.medium.uRoll = [0.62 * (0.7 + 1.45 * (1 - Math.exp(-late * 0.75)) + 0.1 * Math.max(late - 2, 0)), 2.2 * (1 - Math.exp(-late * 0.45)) + 0.25 * late];
          }
          vol.medium.uBill = smoothstep(1.1, 2.3, ti);
          vol.medium.uBig = smoothstep(1.6, 3.1, ti);
          vol.medium.uRope = smoothstep(1.3, 2.6, ti);
          vol.medium.uRopeT = t;
          vol.medium.uCrisp = 0.3 * smoothstep(1.4, 2.8, ti) * (1 - 0.8 * smoothstep(3.0, 4.2, ti));
          vol.medium.uLate = smoothstep(1.8, 3.4, ti);
          vol.medium.uCapHold = smoothstep(3.8, 6.2, ti);
          vol.medium.uFlashI = ti >= 0 ? 2 * Math.exp(-ti * 6) : 0;
          vol.medium.uFireI = (1.0 + 0.9 * Math.exp(-Math.max(ti - 0.2, 0) * 1.9)) * (1.0 + 0.3 * smoothstep(0.2, 0.42, ti) * (1.0 - smoothstep(0.8, 1.5, ti)));
          vol.medium.uTmax = lerp(4300, 2300, smoothstep(0.05, 0.65, ti));
          vol.medium.uEarly = ti >= 0 ? 1 - smoothstep(0.12, 0.6, ti) : 0;
          vol.medium.uSkinG = ti >= 0 ? 1.2 * (1 - smoothstep(0.03, 0.13, ti)) : 0;
          vol.medium.uSkinFade = ti >= 0 ? 0.8 * (1 - smoothstep(0.15, 0.4, ti)) : 0;
          vol.medium.uSoot = smoothstep(0.04, 0.3, ti) * (1 - smoothstep(0.7, 1.5, ti));
          vol.medium.uSide = smoothstep(0.35, 0.6, ti) * (1 - smoothstep(1.2, 1.7, ti));
          vol.medium.uGlowMid = ti >= 0 ? 2.0 * (1 - smoothstep(0.3, 1.1, ti)) : 0;
          vol.medium.uGlowLate = 1.5 * smoothstep(0.55, 1.0, ti) * (1 - smoothstep(1.5, 2.6, ti));
          vol.medium.uDustAge = smoothstep(0.7, 2.6, ti);
          const evenOut = smoothstep(1.0, 2.0, ti);
          vol.medium.uHollowK = 1.0 - 0.8 * evenOut;
          vol.medium.uSoilMix = 0.8 * evenOut;
          const fwd = 0.2 * smoothstep(0, 0.12, ti);
          vol.medium.uCore = [fwd * DR[0], 0.15 + 0.7 * smoothstep(0, 0.5, ti), fwd * DR[1], 0.55 + 0.75 * smoothstep(0, 0.28, ti)];
          vol.medium.uHitCore = 28 * flashAt(ti) * smoothstep(0.012, 0.05, ti);
          vol.medium.uThiMin = lerp(2600, 2150, smoothstep(0.08, 0.3, ti));
          vol.medium.uNewborn = ti >= 0 ? 0.65 * smoothstep(0.018, 0.075, ti) * (1 - smoothstep(0.15, 0.4, ti)) : 0;
          vol.medium.uFireLift = 0.37 * Math.exp(-Math.max(ti - 0.18, 0) * 3.0);
          vol.medium.uBoom = boom;
          vol.medium.uSurgeThin = 0.3 * smoothstep(1.6, 4.4, ti) + 0.08 * smoothstep(4.4, 6.0, ti);
          const boil = smoothstep(0.45, 0.8, ti) * (1 - smoothstep(1.5, 2.5, ti));
          const old_ = 1.00 * smoothstep(1.4, 2.8, ti);
          const crinkle = smoothstep(0.2, 0.45, ti) * (1 - smoothstep(0.9, 1.5, ti));
          vol.params.warp = 0.035 * (1 - 0.35 * old_) + 0.045 * boil + 0.07 * crinkle;
          vol.params.detail = 0.66 * (1 - 0.27 * old_) * (1 - 0.1 * smoothstep(3.5, 5.5, ti)) + 0.190 * boil + 0.14 * crinkle;
          vol.params.detailScale = lerp(0.98 * (1 - 0.24 * old_), 1.30, boil);
          vol.params.erodeRef = lerp(0.46, 0.60, boil);
          const aged = smoothstep(0.9, 2.6, ti);
          vol.params.sunColor = [lerp(3.5, 3.55, aged), lerp(2.5, 2.72, aged), lerp(1.45, 1.72, aged)];
          vol.params.skyColor = [lerp(0.3, 0.23, aged), lerp(0.41, 0.39, aged), lerp(0.8, 0.95, aged)];
          vol.params.groundColor = [lerp(0.1, 0.055, aged), lerp(0.064, 0.042, aged), lerp(0.04, 0.034, aged)];
          vol.params.stepVoxels = f.capture ? 0.68 : 0.95;
          vol.medium.uDensity = 15 - 3 * boil;
          Object.assign(vol.medium, { uHeadLight: fluid.lightVol.tex, uHeadN: fluid.gHalf.n, uHeadTile: fluid.gHalf.tiles,
            uHeadSun: vol.params.sunColor, uHeadSky: vol.params.skyColor, uHeadGround: vol.params.groundColor, uHeadEye: f.camera.eye });
          fluid.ensurePrepared({ sunDir: vol.params.sunDir, medium: vol.medium });
          const set_ = {
            uCrumb: 1,
            ...fluid.uniforms(), ...mats.uniforms(), uShadeF: farShadeT.tex, ...L, uZS: ZS, uHit: ti, uTime: t, uSunDir: SUN, uSunCol: SUN_COL, uSkyAmb: SKY_AMB,
            uHeight: heightT.tex, uShadeT: shadeT.tex, uShadeO: shadeO.tex, uRocks: shadowRocks, uDir: DIR,
            uBoom: boom, uTongue: TONGUE_DATA, uTongueB: TONGUE_REACH, uRay: rays, uRayT: rayT, uNRay: NF, uBlockS: blockShadows,
            uGlow: ti >= 0 ? 2.4 * Math.exp(-ti * 0.25) * smoothstep(0, 0.15, ti) : 0,
          };
          set_.uOccl = occlT.tex;
          set_.uGlowF = glowF;
          const foot = 2.4 * smoothstep(0.8, 3.0, ti);
          set_.uTrailA = [...v3.sub(trailHead, v3.scale(DIR, foot / -DIR[1])), t > 0.3 ? trailK : 0];
          set_.uTrailB = [...START, 0.55 + 0.05 * Math.max(ti, 0)];
          set_.uCloudT = t;
          set_.uGroundAO = aoT.tex;
          set_.uNearH = nearT.tex;
          set_.uNearShade = nearShadeT.tex;
          set_.uNear = 0;

          for (const m of props) m.draw(f, propProg, set_, m.count, { cull: false });

          for (const m of farWoods) m.draw(f, farTreeProg, set_, m.count);
          bridge.draw(f, bridgeProg, set_, 1, { cull: false });

          for (const m of crags) m.draw(f, cragProg, set_, m.count);

          nearGrid.draw(f, nearProg, { ...set_, uNear: 1 }, 1, { cull: false });
          terrain.draw(f, terrainProg, set_, 1, { cull: false });
          if (ti >= 0) {
            for (const m of slabMeshes) m.draw(f, slabProg, { ...set_, uTone: 0.66 }, m.count);
            const lag = f.time - f.frameTime;
            rocks.forEach((mesh, m) => {
              let n = 0;
              boulders.forEach((b, i) => {
                if (i % rocks.length !== m || ti < b.start) return;
                const s = Math.sin(b.angle / 2);
                const vel = b.rest ? [0, 0, 0] : b.v;
                mesh.data.set([b.p[0] + vel[0] * lag, b.p[1] + vel[1] * lag - (b.rest ? 0.3 * b.size : 0), b.p[2] + vel[2] * lag, b.size, b.axis[0] * s, b.axis[1] * s, b.axis[2] * s, Math.cos(b.angle / 2), b.heat * Math.exp(-ti * 0.4), ...vel], n++ * 12);
              });
              mesh.draw(f, rockProg, { ...set_, uTone: 0.5, uFxStrata: FX.strata }, n);
            });
          }
          if (ti < 0.012) {
            const spin = t * 4.0, s = Math.sin(spin / 2);
            const ax = v3.norm([0.5, 0.3, 0.8]);
            const size = 0.075 * (1 - smoothstep(T_HIT - 0.14, T_HIT - 0.03, t));
            if (size > 0.008) {
              bolide.data.set([...along(headShown(t)), size, ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(spin / 2), 1, 0, 0, 0], 0);
              bolide.draw(f, bolideProg, set_, 1);
            }
          }

          f.opaque(() => G.pass(skyProg, f.scene, { ...f.cameraUniforms(), ...set_, uCloudMap: cloudT.colors[0] }, { depthTest: true }));

          {
            let n = 0;
            const tips = [[-0.25, 0.83, 0], [0.25, 0.83, 0], [-0.17, 0.96, 0], [0.17, 0.96, 0]];
            for (let i = 0; i + 1 < set.pylons.length; i++) {
              for (const tip of tips) {
                const A = pylonPoint(set.pylons[i], tip, ti), B = pylonPoint(set.pylons[i + 1], tip, ti);
                const slack = smoothstep(0.3, 1.45, Math.max(A.ang, B.ang));
                const sag = 0.05 + slack * set.pylons[i][3] * 0.9;
                let prev = A.p;
                for (let k = 1; k <= 12; k++) {
                  const u = k / 12;
                  const p = v3.lerp(A.p, B.p, u);
                  p[1] -= sag * 4 * u * (1 - u);
                  if (slack > 0) p[1] = Math.max(p[1], info(p[0], p[2]).h + 0.004);
                  wire.data.set([...prev, 0.00022, ...p, 0], n++ * 8);
                  prev = p;
                }
              }
            }
            wire.draw(f, wireProg, set_, n, { cull: false, depthWrite: false, blend: 'premult' });
          }
          columns.draw(f, smokeProg, set_, columns.count, { cull: false, depthWrite: false, blend: 'premult' });

          G.pass(trailProg, f.hdr, {
            ...f.cameraUniforms(), uSceneDepth: f.depth, uNoise: noise.noise, uStart: START, uDir: DIR,
            uHeadA: headShown(t), uPostT: Math.max(ti, 0), uSpeed: SPEED, uTime: t, uFrame: f.noiseFrame,
            uHeadI: (0.55 + 0.45 * sat(t / T_HIT)) * (1 + FLARES.reduce((a, c, i) => a + (i ? 0.8 : 1.0) * Math.exp(-sq((t - c) / 0.07)), 0)) * (1 - smoothstep(0, 0.03, ti)), uSunDir: SUN, uSunCol: SUN_COL, uSkyAmb: SKY_AMB, uBoom: boom, uFxStrata: FX.strata,
          }, { blend: 'premult' });

          f.volume(vol);

          if (ti > 0 && ti < 1.95) {
            const S = (1 - Math.exp(-ti * CURT_K)) / CURT_K;
            const hdr = f.hdr, cw = Math.max(1, hdr.w >> 1), ch = Math.max(1, hdr.h >> 1);
            if (!curtT || curtT.w !== cw || curtT.h !== ch) { if (curtT) G.destroyTarget(curtT); curtT = G.target(cw, ch, ['rgba16f']); }
            G.pass(curtProg, curtT, {
              ...f.cameraUniforms(cw, ch), uSceneDepth: f.depth, uFxStrata: FX.strata, uNoise: noise.noise, uCurt: curtTex,
              uVolC: vol.result, uVolA: vol.aux, uArc: [S, (GRAV / CURT_K) * (ti - S), ti, smoothstep(0, 0.04, ti) * (1 - smoothstep(0.80, 1.90, ti))],
              uCentre: [DR[0] * 0.3 * S, DR[1] * 0.3 * S], uSunDir: SUN, uSunCol: SUN_COL, uSkyAmb: SKY_AMB,
              uFireP: FIRE.p, uFireC: FIRE.c.map((v) => v * 0.3), uHot: 5.0 * Math.exp(-ti * 2.6), uFrame: f.noiseFrame,
            });
            G.pass(curtComp, hdr, { uTex: curtT.tex, uViewport: [hdr.w, hdr.h] }, { blend: 'premult' });
          }
          if (ti > 0.2) blazes.draw({ scene: f.transparent(), camera: f.camera, width: f.width, height: f.height }, blazeProg, {
            ...set_, uSceneDepth: f.depth, uViewport: [f.transparent().w, f.transparent().h], uVolC: vol.result, uVolA: vol.aux,
          }, blazes.count, { depthTest: false, depthWrite: false, cull: false, blend: 'premult' });

          if (ti > 0 && ti < 3.0) plume.draw(f, { uSunCol: SUN_COL, uSkyAmb: SKY_AMB, uHit: ti, uFireP: FIRE.p, uFireC: FIRE.c.map((v) => v * 0.3), uPhaseK: 0.9, uSunDirL: SUN });
          dirt.draw(f, { uSunCol: SUN_COL, uSkyAmb: SKY_AMB, uHit: ti, uSunDirL: SUN });
          wisps.draw(f, { uSunCol: SUN_COL, uSkyAmb: SKY_AMB });
          spall.draw(f, { uHit: ti });
          embers.draw(f, { uHit: ti });
          ablate.draw(f, { uHit: ti });

          if (ti > 0 && ti < 0.6) f.overlay(flashProg, { uI: 1.45 * flashAt(ti), uCentre: [0, 0.42, 0] }, 'add');
          if (ti > 0) f.distortion(hazeProg, { uAux: vol.aux, uStrength: Math.exp(-ti * 0.25), uViewport: [f.distort.w, f.distort.h] });
        },
        look(t) {
          const ti = t - T_HIT;
          const flash = Math.max(flashAt(ti), 0.65 * smoothstep(-0.04, 0.0, ti) * (1 - smoothstep(0.05, 0.25, ti)));
          return {
            exposure: 0.82,
            tonemap: 'film',
            saturation: 1.0,
            contrast: 1.0,
            lift: [0.004, 0.009, 0.026],
            gain: [1.035, 1.0, 0.94],
            vignette: 0.18,
            aberration: 0.0004,
            bloom: 0.07 + 0.035 * flash,
            streak: ti < 0 ? 0.045 : 0.018 + 0.027 * Math.exp(-ti * 30) + 0.11 * flash,
            streakThreshold: 5.0,
            streakTint: [1.0, 0.72, 0.46],
            flash: [0.022 * flash, 0.017 * flash, 0.011 * flash],
          };
        },
      };
    },
  });
})();
