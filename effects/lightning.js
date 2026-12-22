(() => {
  'use strict';
  const FX = window.FX;
  const { v3, clamp, sat, lerp, smoothstep } = FX;
  const TAU = Math.PI * 2;

  const F = (n) => n / 60;
  const LEAD1 = F(147);
  const STRIKE1 = F(157);
  const STROKES1 = [[157, 1.0, 0.012], [165, 0.55, 0.012], [182, 0.75, 0.012]].map(([f, a, tau]) => ({ t: F(f), a, tau }));
  const LEAD2 = F(356);
  const STRIKE2 = F(368);
  const STROKES2 = [[368, 1.0, 0.012], [389, 0.65, 0.012]].map(([f, a, tau]) => ({ t: F(f), a, tau }));
  const stepTable = (rows) => {
    const tb = new Float32Array(480);
    for (const [from, to, v] of rows) for (let f = from; f <= to; f++) tb[f] = v;
    return tb;
  };
  const TABLE1 = stepTable([[157, 157, 1.0], [158, 158, 0.55], [159, 159, 0.24], [160, 164, 0.12], [165, 165, 0.8], [166, 166, 0.36], [167, 170, 0.085], [171, 174, 0.045], [182, 182, 0.75], [183, 183, 0.3], [184, 192, 0.032]]);
  const TABLE2 = stepTable([[368, 368, 1.0], [369, 369, 0.5], [370, 370, 0.2], [371, 376, 0.06], [389, 389, 0.65], [390, 390, 0.25], [391, 394, 0.05]]);
  const TABLE3 = stepTable([[420, 420, 1.0], [421, 421, 0.45], [422, 422, 0.18], [423, 425, 0.07], [427, 427, 0.6], [428, 428, 0.2], [429, 431, 0.05]]);
  const BRANCH_FADE = [1.0, 0.7, 0.48, 0.33, 0.24, 0.19, 0.13, 0.08];
  const frameOf = (t) => Math.floor(t * 60 + 1e-3);
  const NEAR_K = 18;
  const nearRadius = (I, E) => 0.25 + 0.72 * Math.pow(Math.max(I, E * 0.4), 0.7);
  const tableAt = (t, tb) => tb[Math.min(479, Math.max(0, frameOf(t)))] || 0;
  const STROKES3 = [{ t: F(420), a: 1.0 }, { t: F(427), a: 0.6 }];
  const glowAt = (t, strokes, tau = 0.13) => {
    let v = 0;
    for (const s of strokes) if (t >= s.t - 1e-4) v = Math.max(v, s.a * Math.exp(-Math.max(t - s.t, 0) / tau));
    return Math.max(v - 0.025, 0) / 0.975;
  };
  const STROKE_FRAMES = new Set([157, 165, 182, 368, 389]);

  const FLASHES = [].concat(...[
    [0.22, [-865, 330, -1070], [170, 25, -60], 3.7, 360, [0.55, 0.57, 1.0], [260, -70, 30], 0.5],
    [0.95, [900, 130, -1650], [-240, 14, 40], 3.3, 340, [0.62, 0.6, 1.0], [-380, 20, 0], 0.55],
    [1.62, [690, 500, -960], [-150, 20, -40], 3.1, 330, [0.6, 0.62, 1.0], [-230, -90, -60], 0.45],
    [4.45, [120, 980, -1150], [-260, 20, 20], 2.8, 420, [0.6, 0.59, 1.0], [280, -100, 0], 0.5],
    [5.14, [-680, 420, -720], [150, 30, 0], 2.9, 300, [0.52, 0.62, 1.0], [-30, -90, 180], 0.55],
    [7.15, [822, 346, -935], [20, 0, -60], 4.3, 340, [0.62, 0.58, 1.0], [210, 90, 40], 0.45],
  ].map(([t, p, d, I, r, c, o, k]) => [
    { t, p, d, I, r, c },
    { t: t + 0.035, p: v3.add(p, o), d: v3.scale(d, -0.5), I: I * k, r: r * 0.7, c },
  ]));

  const TREE = { x: -12.0, z: 0.0 };
  const KEY1 = [TREE.x + 10, 26, -8];
  const PEAK_AT = [150, -330];
  const FARK = 0.55;
  const SHADOW_AT = [-4, 0, 8];
  const SUN_DIR = v3.norm([-0.4, 0.2, -0.89]);
  const FILL_DIR = v3.norm([0.72, 0.5, -0.36]);
  const FILL = [0.5, 0.64, 1.02];

  const ihash = (x, y, s) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const vn2 = (x, y, s = 0) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = ihash(ix, iy, s), b = ihash(ix + 1, iy, s), c = ihash(ix, iy + 1, s), d = ihash(ix + 1, iy + 1, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const pcgX = (x, y, z) => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0; y = (Math.imul(y, 1664525) + 1013904223) >>> 0; z = (Math.imul(z, 1664525) + 1013904223) >>> 0;
    x = (x + Math.imul(y, z)) >>> 0; y = (y + Math.imul(z, x)) >>> 0; z = (z + Math.imul(x, y)) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0; y = (y ^ (y >>> 16)) >>> 0; z = (z ^ (z >>> 16)) >>> 0;
    x = (x + Math.imul(y, z)) >>> 0;
    return (x >>> 8) / 16777216;
  };
  const gvnoise2 = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), q = (f) => f * f * f * (f * (f * 6 - 15) + 10);
    const ux = q(x - ix), uy = q(y - iy), h = (i, j) => pcgX(i >>> 0, j >>> 0, 3);
    return lerp(lerp(h(ix, iy), h(ix + 1, iy), ux), lerp(h(ix, iy + 1), h(ix + 1, iy + 1), ux), uy);
  };
  const vn3 = (x, y, z, s = 0) => {
    const iz = Math.floor(z), fz = z - iz, uz = fz * fz * (3 - 2 * fz);
    return lerp(vn2(x, y, s + iz * 131), vn2(x, y, s + (iz + 1) * 131), uz);
  };
  const KBOX = { x: -28, z: -14, w: 34, h: 32, n: 320 };
  function knollRock(x, z) {
    const kr = Math.hypot((x - TREE.x) * 0.85, (z - TREE.z - 1.5) * 1.05);
    const reg = smoothstep(11.5, 6.0, kr + 6.0 * (vn2(x * 0.33, z * 0.33, 201) - 0.5) + 2.5 * (vn2(x * 1.1, z * 1.1, 202) - 0.5));
    if (reg <= 0) return 0;
    const u = x * 0.92 + z * 0.39, v = -x * 0.39 + z * 0.92;
    const bed = 0.56 * vn2(u * 0.3, v * 0.95, 203) + 0.3 * vn2(u * 0.9, v * 2.3, 204) + 0.14 * vn2(u * 3.1, v * 4.3, 205);
    return reg * smoothstep(0.45, 0.56, bed);
  }
  function knollMap(G) {
    const n = KBOX.n, data = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        data[(j * n + i) * 4] = Math.round(255 * knollRock(KBOX.x + ((i + 0.5) / n) * KBOX.w, KBOX.z + ((j + 0.5) / n) * KBOX.h));
      }
    }
    return G.tex2D(n, n, { format: 'rgba8', filter: 'linear', data });
  }

  const HEIGHT = `
uniform sampler2D uKnoll;
uniform vec4 uKnollBox;
float range(vec2 p, float d, float D, float w, float A, float seed){
  float x = (d - D) / w;
  float crest = exp(-x * x * (x < 0.0 ? 1.0 : 1.7));
  float gaps = 0.16 + 0.84 * smoothstep(-0.22, 0.2, tfbm(p * 4.0 / D + seed, 4));
  vec2 wp = p + D * 0.085 * vec2(tfbm(p * 3.1 / D + seed * 2.3, 3), tfbm(p * 3.1 / D + seed * 4.1, 3));
  float broken = smoothstep(0.0, 0.22, tfbm(p * 3.3 / D + seed * 6.1, 2));
  float crag = mix(tridge(wp * 4.6 / D + seed * 1.7, 3), tridge(wp * 4.6 / D + seed * 1.7, 6), 0.15 + 0.4 * broken);
  float teeth = (tridge(wp * 13.0 / D + seed * 3.1, 4) - 0.5) * (0.07 + 0.2 * broken);
  float lift = 0.64 + 0.55 * smoothstep(-0.25, 0.3, tfbm(p * 1.8 / D + seed * 5.3, 3));
  return A * crest * gaps * (lift * min(0.3 + 1.1 * crag * crag + 0.26 * tfbm(p * 2.2 / D + seed, 3) + 0.22 * teeth * smoothstep(0.3, 0.9, crag), 1.2)
       + 0.14 * terode(wp * 9.0 / D + seed, 4));
}
float glenGap(vec2 p){
  vec2 q = p - vec2(1.0, 37.0);
  float along = dot(q, vec2(-0.41, -0.912));
  float perp = abs(q.x * -0.912 - q.y * -0.41) + 18.0 * tfbm(p * 0.011 + 3.0, 4);
  float w = 10.0 + 0.14 * max(along, 0.0);
  return (1.0 - smoothstep(w * 0.7, w * 2.0, perp)) * smoothstep(60.0, 120.0, along);
}
float lochMask(vec2 p){
  vec2 w = p + 14.0 * vec2(tfbm(p * 0.031 + 1.0, 4), tfbm(p * 0.031 + 7.0, 4)) + 3.0 * vec2(tfbm(p * 0.14 + 2.0, 3), tfbm(p * 0.14 + 9.0, 3));
  float basin = length((w - vec2(10.0, -74.0)) / vec2(52.0, 42.0));
  vec2 a = w - vec2(-55.0, -130.0);
  float arm = length(vec2(dot(a, vec2(0.912, -0.41)) / 17.0, dot(a, vec2(-0.41, -0.912)) / 64.0));
  return 1.0 - smoothstep(0.84, 1.08, min(basin, arm));
}
float skerry(vec2 p, vec2 c, vec2 r, float top){
  vec2 q = (p - c) / r + 0.5 * vec2(tfbm(p * 0.14 + c.x, 3), tfbm(p * 0.14 + c.y, 3));
  float e = smoothstep(1.2, 0.2, length(q));
  return e > 0.0 ? e * top * (0.5 + 0.8 * tridge(p * 0.19, 4)) - 0.3 : -2.0;
}
float fell(vec2 p){
  vec2 q = p - vec2(${PEAK_AT[0].toFixed(1)}, ${PEAK_AT[1].toFixed(1)});
  float r = length(q);
  if (r > 260.0) return -50.0;
  q += smoothstep(8.0, 70.0, r) * 26.0 * vec2(tfbm(p * 0.0085 + 4.0, 3), tfbm(p * 0.0085 + 9.0, 3));
  float x = q.x * 0.96 + q.y * 0.28, y = q.y * 0.96 - q.x * 0.28;
  float c = 86.0 * exp(-pow(abs(x) / 78.0, 1.45));
  c = max(c, 58.0 * exp(-pow(abs(x + 104.0) / 66.0, 2.2)));
  c = max(c, 45.0 * exp(-pow(abs(x - 98.0) / 84.0, 2.4)));
  float broken = smoothstep(0.02, 0.2, tfbm(vec2(x * 0.019, 6.3), 2));
  c += smoothstep(5.0, 30.0, abs(x)) * (4.0 * tfbm(vec2(x * 0.024, 1.7), 2) + broken * 8.0 * (tridge(vec2(x * 0.047, 3.7), 3) - 0.45));
  float s = abs(y + 9.0 * tfbm(vec2(x * 0.021, 8.4), 2) * smoothstep(6.0, 40.0, abs(x))) / (0.72 * c + 44.0);
  float h = c * pow(max(1.0 - s, 0.0), 1.5);
  float n = x * 0.02 + 1.5 * tfbm(p * 0.0095 + 2.0, 2);
  h += c * 0.36 * (tridge(vec2(n, y * 0.0055 + 5.0), 3) - 0.44) * smoothstep(0.02, 0.34, s) * smoothstep(1.0, 0.5, s);
  float b = (h + 13.0 * tfbm(p * 0.017 + 7.0, 4) + 0.07 * x) / 8.0, f = fract(b);
  h += (smoothstep(0.12, 0.6, f) - f) * 8.0 * 0.32 * smoothstep(7.0, 20.0, h) * smoothstep(-0.02, 0.2, tfbm(p * 0.021 + 1.0, 3));
  return h * smoothstep(260.0, 180.0, r) - 1.0;
}
float hagLine(vec2 p){
  vec2 w = p + 7.0 * vec2(tfbm(p * 0.07, 3), tfbm(p * 0.07 + 5.0, 3));
  return 1.0 - smoothstep(0.03, 0.075, abs(tfbm(w * 0.066 + 2.0, 3)));
}
float moor(vec2 p){
    float kr = length((p - vec2(${TREE.x.toFixed(1)}, ${TREE.z.toFixed(1)})) * vec2(0.85, 1.2)) * (1.0 + 0.6 * tfbm(p * 0.2, 3));
    float knoll = smoothstep(13.0, 2.0, kr);
    float h = 0.55 + 0.6 * tfbm(p * 0.09, 5) + 0.09 * tfbm(p * 0.9, 3) + knoll * 3.8 + knoll * 1.0 * (tridge(p * 0.35, 4) - 0.38);
    float lt = tridge(p * 0.22, 4) * 4.0;
    h += smoothstep(14.0, 5.0, kr) * 0.62 * (floor(lt) / 4.0 + smoothstep(0.72, 1.0, fract(lt)) / 4.0 - 0.3);
    float km = textureLod(uKnoll, clamp((p - uKnollBox.xy) * uKnollBox.zw, 0.0, 1.0), 0.0).r;
    h += smoothstep(0.12, 0.6, km) * (0.16 + 0.3 * tridge(p * vec2(0.8, 1.3), 4));
    float spine = smoothstep(9.0, 0.0, abs(p.y + 6.0 + (p.x + 24.0) * 0.25 + 3.0 * tfbm(p * 0.15, 3))) * smoothstep(-8.0, -30.0, p.x);
    h += spine * (2.0 + 1.5 * tridge(p * 0.2, 4));
    float te = length((p - vec2(1.5, 18.5)) / vec2(14.0, 10.0)) + 0.5 * tfbm(p * 0.12, 4) + 0.3 * tfbm(p * 0.34 + 5.0, 3)
             + 0.14 * tfbm(p * 0.9, 3) + 0.07 * tfbm(p * 2.6, 2);
    float tarn = smoothstep(1.2, 0.6, te);
    vec2 b1 = (p - vec2(-7.8, 26.8)) / vec2(3.6, 3.0), b2 = (p - vec2(8.6, 26.0)) / vec2(3.2, 2.8);
    float bank = max(exp(-dot(b1, b1)), exp(-dot(b2, b2))) * (1.0 + 0.5 * tfbm(p * 0.7, 3));
    tarn *= 1.0 - smoothstep(0.18, 0.55, bank);
    h = mix(h, -0.6, tarn);
    h += 0.75 * smoothstep(0.08, 0.95, bank) + 0.22 * smoothstep(0.2, 0.6, bank) * pow(tridge(p * 0.9, 3), 2.0);
    float rr = length(p);
    float dip = smoothstep(-6.0, -26.0, p.y) * (1.0 - knoll) * (1.0 - spine) * smoothstep(95.0, 70.0, rr);
    h -= 0.34 * dip;
    float loch = lochMask(p);
    h = mix(h, -1.4, loch);
    if (loch > 0.0 && length(p) < 150.0){
      h = max(h, max(skerry(p, vec2(30.0, -58.0), vec2(17.0, 3.6), 2.1), max(skerry(p, vec2(6.0, -82.0), vec2(5.5, 4.0), 1.7),
                 skerry(p, vec2(-30.0, -66.0), vec2(12.0, 4.5), 2.4))));
    }
    float d = rr + 34.0 * tfbm(p * 0.008 + 2.0, 4);
    float gap = glenGap(p);
    float swell = smoothstep(0.05, 0.4, tfbm(p * 0.016 + 8.0, 4)) * smoothstep(80.0, 118.0, rr) * smoothstep(170.0, 130.0, rr);
    h += 3.6 * swell * (1.0 - loch) * (1.0 - gap);
    float out1 = smoothstep(95.0, 138.0, rr) * (1.0 - loch);
    h += out1 * ((range(p, d, 154.0, 24.0, 14.0, 11.7) + range(p, d, 256.0, 40.0, 33.0, 23.9)) * (1.0 - 0.94 * gap)
       + 0.9 * tfbm(p * 0.045, 4) + 0.2 * tfbm(p * 0.19, 3));
    float farR = mix(tridge(p * 0.0065, 3), tridge(p * 0.0065, 7), 0.2 + 0.8 * smoothstep(0.0, 0.22, tfbm(p * 0.006 + 3.0, 2)));
    float at_ = atan(p.x, 36.7 - p.y), ears = smoothstep(0.63, 0.68, at_) * smoothstep(0.9, 0.82, at_) * smoothstep(150.0, 190.0, rr);
    h += smoothstep(300.0, 450.0, d) * (farR * farR * 88.0 - 10.0) * (1.0 - 0.9 * gap);
    h = mix(h, min(h, 6.0 + 0.3 * max(h - 6.0, 0.0)), ears);
    float hat = smoothstep(0.24, 0.31, at_) * smoothstep(0.5, 0.42, at_) * smoothstep(165.0, 195.0, rr);
    h = mix(h, min(h, 13.0 + 0.34 * max(h - 13.0, 0.0)), hat);
    float split = smoothstep(-0.13, -0.08, at_) * smoothstep(0.06, 0.02, at_) * smoothstep(120.0, 150.0, rr);
    h = mix(h, min(h, 9.0 + 0.36 * max(h - 9.0, 0.0)), split);
    float twin = smoothstep(-0.245, -0.215, at_) * smoothstep(-0.105, -0.135, at_) * smoothstep(120.0, 150.0, rr), lim = 4.4 + 0.031 * length(p - vec2(0.2, 36.7));
    h = mix(h, min(h, lim + 0.22 * max(h - lim, 0.0)), twin);
    if (d > 240.0) h = max(h, (8.5 + 4.0 * tfbm(p * 0.02 + 5.0, 3) + 3.0 * (tridge(p * 0.035 + 2.0, 4) - 0.5)) * smoothstep(250.0, 350.0, d) - 0.5);
    float open = (1.0 - loch) * (1.0 - tarn);
    h = max(h, mix(h, max(0.14, 0.6 + 0.8 * tfbm(p * 0.05, 3) - 0.34 * dip), smoothstep(90.0, 40.0, rr) * open));
    float bog = smoothstep(9.0, 14.0, kr) * smoothstep(1.28, 1.6, te) * (1.0 - loch) * smoothstep(72.0, 48.0, rr) * smoothstep(34.0, 22.0, p.y);
    float cut = bog > 0.0 ? hagLine(p) * bog : 0.0;
    h = mix(h, min(h, 0.1 + 0.08 * tfbm(p * 0.9, 3)), cut);
    float hum = (1.0 - knoll) * smoothstep(1.12, 1.42, te) * (1.0 - loch) * (1.0 - cut) * smoothstep(95.0, 55.0, rr) * (1.0 - spine);
    if (hum > 0.0) h += hum * 0.36 * pow(tridge(p * 0.55, 3), 2.0);
    if (loch < 0.05 && rr < 60.0) h = max(h, mix(0.07, -2.0, smoothstep(0.18, 0.5, tarn)));
    if (tarn > 0.18 && rr < 60.0) h -= 0.4 * smoothstep(0.17, 0.03, h);
    h = mix(h, min(h, -0.55), smoothstep(1.35, 0.75, length((p - vec2(-10.05, 19.05)) / vec2(1.25, 0.95))));
    return max(h, fell(p));
  }
float fxHeight(vec2 p){
  float h = moor(p), w = smoothstep(100.0, 145.0, length(p)) * smoothstep(3.0, 14.0, h);
  if (w <= 0.0) return h;
  const float e = 3.0;
  vec2 g = vec2(moor(p + vec2(e, 0.0)) - moor(p - vec2(e, 0.0)), moor(p + vec2(0.0, e)) - moor(p - vec2(0.0, e))) / (2.0 * e);
  return tcarve(p, vec3(h, g), 31.0, w * mix(0.17, 0.5, smoothstep(16.0, 46.0, h)) * (0.3 + 0.7 * smoothstep(-0.12, 0.16, tfbm(p * 0.0125 + 23.0, 3))), 5).x;
}`;

  const MIRROR = `
uniform vec4 uRfl[16];
uniform vec3 uRflC;
uniform vec4 uRflFire;
float fxRip(vec2 q, vec2 w){
  float fine = smoothstep(0.35, 0.9, max(w.x, w.y));
  return fine < 1.0 ? mix(vnoise2(q), 0.5, fine) : 0.5;
}
vec3 fxStormImage(vec3 p, vec3 R, vec2 fw){
  float azR = atan(R.x, -R.z), elR = asin(clamp(R.y, -1.0, 1.0));
  vec3 sum = vec3(0.0);
  float ph = uTime * 0.7853982;
  vec2 r1 = vec2(cos(ph * 5.0), sin(ph * 5.0)) * 2.3, r2 = vec2(sin(ph * 8.0), cos(ph * 8.0)) * 2.1;
  float n1 = fxRip(p.xz * vec2(1.3, 3.1) + r1, fw * vec2(1.3, 3.1));
  float n2 = fxRip(p.xz * vec2(3.9, 9.5) - r2, fw * vec2(3.9, 9.5));
  float dash = smoothstep(0.4, 0.7, 0.45 * n1 + 0.55 * n2);
  float farF = smoothstep(0.35, 0.9, max(fw.x * 1.3, fw.y * 3.1));
  if (farF > 0.0) dash = mix(dash, smoothstep(0.34, 0.72, fxRip(p.xz * vec2(0.45, 0.07) + r1 * 0.2, fw * vec2(0.45, 0.07))), farF);
  float shift = (n1 - 0.5) * 0.02 + (n2 - 0.5) * 0.022;
  if (uRflC.b > 0.001){
    float glow = 0.0;
    vec2 x = vec2(shift, 0.0);
    vec2 W = vec2(1.0 / (0.006 + 0.012 * clamp(elR, 0.0, 0.5)), 1.0 / 0.2);
    vec2 prev = vec2(0.0);
    float prevOn = 0.0;
    for (int i = 0; i < 16; i++){
      vec3 d = uRfl[i].xyz - p;
      float on = uRfl[i].w > 0.0 && dot(d.xz, R.xz) > 0.0 ? 1.0 : 0.0;
      d = normalize(d);
      vec2 cur = vec2(atan(d.z * R.x - d.x * R.z, dot(d.xz, R.xz)), asin(clamp(d.y, -1.0, 1.0)) - elR);
      if (on > 0.0 && prevOn > 0.0){
        vec2 ab = (cur - prev) * W, ax = (x - prev) * W;
        vec2 q = ax - ab * clamp(dot(ax, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
        float d2 = dot(q, q);
        glow = max(glow, exp(-0.5 * d2) + 0.018 / (1.0 + d2 / 9.0));
      }
      prev = cur;
      prevOn = on;
    }
    sum += uRflC * glow * (0.06 + 2.8 * dash);
  }
  if (uRflFire.w > 0.0){
    vec3 a = uRflFire.xyz - p;
    if (dot(a.xz, R.xz) > 0.0){
      a = normalize(a);
      float daz = atan(a.z * R.x - a.x * R.z, dot(a.xz, R.xz)) - 0.6 * shift, del = elR - asin(a.y);
      sum += vec3(1.0, 0.34, 0.06) * uRflFire.w * 0.00036 * exp(-daz * daz / 0.0002) * exp(-del * del / 0.0065) * (0.05 + 1.8 * dash);
    }
  }
  return sum;
}`;

  const STRIKE_GROUND = `
uniform vec4 uPeak;
uniform sampler2D uPeakH;
uniform vec3 uPeakMap;
uniform sampler2D uFarH;
uniform vec3 uFarMap;
float fxPeakH(vec2 p){ return textureLod(uPeakH, clamp((p - uPeakMap.xy) / uPeakMap.z, 0.0, 1.0), 0.0).r; }
void fxStrikeLight(Surface s, vec3 p, vec3 n, inout vec3 emission){
  if (uPeak.w <= 0.0) return;
  vec3 rel = p - uPeak.xyz;
  float d2 = dot(rel, rel);
  if (d2 > 140.0 * 140.0) return;
  vec2 cam = normalize(uCamPos.xz - uPeak.xz);
  vec3 L = uPeak.xyz + vec3(cam.x * 11.0, 15.0, cam.y * 11.0) - p;
  float dl = length(L); vec3 l = L / dl;
  vec3 g1 = vec3(gnoise(p * 0.07), gnoise(p * 0.07 + 31.0), gnoise(p * 0.07 + 57.0));
  vec3 g2 = vec3(gnoise(p * 0.23 + 5.0), gnoise(p * 0.23 + 41.0), gnoise(p * 0.23 + 77.0));
  vec3 nG = normalize(n + g1 * 0.8 + g2 * 0.8);
  float ndl = max(dot(nG, l), 0.0);
  float shade = 1.0;
  if (ndl > 0.0){
    for (int i = 1; i <= 18; i++){
      float u = float(i) / 19.0;
      vec3 q = p + L * u * u * 0.6 + L * u * 0.4;
      shade = min(shade, smoothstep(-2.2, 0.4, q.y - fxPeakH(q.xz)));
      if (shade < 0.01) break;
    }
  }
  vec3 gw = p + 5.0 * g1;
  float gully = smoothstep(0.22, 0.8, vnoise(gw * vec3(0.19, 0.03, 0.19)));
  float beds = smoothstep(0.25, 0.75, vnoise(vec3(p.x * 0.11, p.y * 0.34 + g1.x + 0.7 * g2.x, p.z * 0.11)));
  vec3 alb = vec3(0.05, 0.05, 0.055) * (0.35 + 1.1 * vnoise2(p.xz * 0.23 + p.y * 0.1)) * (0.2 + 0.8 * gully) * (0.45 + 0.8 * beds);
  vec3 v = normalize(uCamPos - p);
  float spec = pow(max(dot(reflect(-l, nG), v), 0.0), 20.0) * 0.006;
  emission += (alb * ndl * vec3(1.05, 0.98, 0.9) + spec) * vec3(0.66, 0.64, 1.0) * uPeak.w * 1.5 * shade / (1.0 + d2 / 900.0);
}`;

  function farRelief(G, ground, map) {
    const N = 640, cell = map[2] / N, H = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = ground(map[0] + (i + 0.5) * cell, map[1] + (j + 0.5) * cell);
    const LV = 8192, bin = (h) => LV - 1 - Math.max(0, Math.min(LV - 1, Math.floor((h + 2) * 80)));
    const count = new Uint32Array(LV + 1), order = new Uint32Array(N * N);
    for (let k = 0; k < N * N; k++) count[bin(H[k]) + 1]++;
    for (let b = 0; b < LV; b++) count[b + 1] += count[b];
    for (let k = 0; k < N * N; k++) order[count[bin(H[k])]++] = k;
    const flow = new Float32Array(N * N).fill(1);
    const NB = [[-1, -1, 0.7071], [0, -1, 1], [1, -1, 0.7071], [-1, 0, 1], [1, 0, 1], [-1, 1, 0.7071], [0, 1, 1], [1, 1, 0.7071]];
    const part = new Float64Array(8);
    for (let n = 0; n < N * N; n++) {
      const k = order[n], i = k % N, j = (k / N) | 0;
      if (i < 1 || j < 1 || i > N - 2 || j > N - 2 || H[k] < 1) continue;
      let sum = 0;
      for (let q = 0; q < 8; q++) {
        const g = (H[k] - H[k + NB[q][0] + NB[q][1] * N]) * NB[q][2];
        part[q] = g > 0 ? g * g * g : 0;
        sum += part[q];
      }
      if (sum > 0) for (let q = 0; q < 8; q++) if (part[q] > 0) flow[k + NB[q][0] + NB[q][1] * N] += (flow[k] * part[q]) / sum;
    }
    const blur = (r) => {
      const a = new Float32Array(N * N), b = new Float32Array(N * N), w = 1 / (2 * r + 1), c = (x) => Math.max(0, Math.min(N - 1, x));
      for (let j = 0; j < N; j++) { let m = 0; for (let i = -r; i <= r; i++) m += H[j * N + c(i)]; for (let i = 0; i < N; i++) { a[j * N + i] = m * w; m += H[j * N + c(i + r + 1)] - H[j * N + c(i - r)]; } }
      for (let i = 0; i < N; i++) { let m = 0; for (let j = -r; j <= r; j++) m += a[c(j) * N + i]; for (let j = 0; j < N; j++) { b[j * N + i] = m * w; m += a[c(j + r + 1) * N + i] - a[c(j - r) * N + i]; } }
      return b;
    };
    const fine = blur(3), wide = blur(9);
    const M = N / 2, sky = new Float32Array(M * M), DIRS = [], az0 = Math.atan2(SUN_DIR[2], SUN_DIR[0] - 0.35);
    for (let d = 0; d < 16; d++) { const a = (d / 16) * TAU; DIRS.push([Math.cos(a), Math.sin(a), 0.35 + 2.4 * Math.pow(Math.max(Math.cos(a - az0), 0), 2)]); }
    const wsum = DIRS.reduce((t, d) => t + d[2], 0), REACH = [2.5, 5, 9, 16, 28, 48];
    for (let j = 0; j < M; j++) {
      for (let i = 0; i < M; i++) {
        const x = i * 2 + 1, y = j * 2 + 1, h = H[y * N + x];
        let t = 0;
        if (h < 1.5) { sky[j * M + i] = 1; continue; }
        for (const [dx, dy, w] of DIRS) {
          let up = 0;
          for (const r of REACH) {
            const u = Math.round(x + (dx * r) / cell), v = Math.round(y + (dy * r) / cell);
            if (u < 0 || v < 0 || u >= N || v >= N) break;
            up = Math.max(up, (H[v * N + u] - h) / r);
          }
          t += w * (1 - up / Math.sqrt(1 + up * up));
        }
        sky[j * M + i] = t / wsum;
      }
    }
    const data = new Float32Array(N * N * 4);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i, u = Math.max(0, Math.min(M - 1.001, i / 2 - 0.25)), v = Math.max(0, Math.min(M - 1.001, j / 2 - 0.25)), a = u | 0, b = v | 0, fu = u - a, fv = v - b;
        data[k * 4] = H[k];
        data[k * 4 + 1] = lerp(lerp(sky[b * M + a], sky[b * M + a + 1], fu), lerp(sky[(b + 1) * M + a], sky[(b + 1) * M + a + 1], fu), fv);
        data[k * 4 + 2] = clamp((H[k] - fine[k]) * 0.9 + (H[k] - wide[k]) * 0.28, -1.5, 1.5);
        let burn = 0;
        if (i > 2 && j > 2 && i < N - 3 && j < N - 3 && flow[k] > 24) {
          let m = 0;
          for (let v2 = -2; v2 <= 2; v2++) for (let u2 = -2; u2 <= 2; u2++) m += Math.log2(flow[k + u2 + v2 * N]);
          burn = smoothstep(0.9, 2.4, Math.log2(flow[k]) - m / 25) * smoothstep(4.6, 7.5, Math.log2(flow[k]));
        }
        data[k * 4 + 3] = burn;
      }
    }
    return G.tex2D(N, N, { format: 'rgba32f', filter: 'linear', data });
  }

  const GROUND_MOD = `
uniform float uTime;
uniform vec4 uScorch;
uniform sampler2D uKnoll;
uniform vec4 uKnollBox;
uniform vec4 uSkirt[24];
uniform float uFlashFar;
uniform float uNearDim;
uniform float uFarDim;
uniform vec3 uFarLit;
${MIRROR}
${STRIKE_GROUND}
void fxMoorFloor(inout Surface s, vec3 p, vec3 n, float near){
  vec3 dpx = dFdx(p), dpy = dFdy(p);
  float fineK = 1.0 - smoothstep(20.0, 34.0, distance(uCamPos, p));
  float lum = dot(s.albedo, vec3(0.3, 0.55, 0.15));
  float grain = clamp(0.35 + 14.0 * lum, 0.45, 1.6);
  float mott = gfbm(vec3(p.xz * 0.75, 3.0), 4) + 0.45 * gfbm(vec3(p.xz * 3.1, 8.0), 3);
  float straw = smoothstep(-0.02, 0.3, mott);
  float turn = 2.6 * gfbm(vec3(p.xz * 0.55, 19.0), 3) + 0.5;
  vec2 fq = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz;
  float fibre = 0.24;
  if (fineK > 0.0) fibre = mix(0.24, smoothstep(0.0, 0.34, gfbm(vec3(fq.x * 3.5, fq.y * 26.0, 5.0), 3)), fineK);
  vec3 peat = vec3(0.016, 0.011, 0.008) * grain;
  vec3 thatch = mix(vec3(0.03, 0.021, 0.01), vec3(0.105, 0.072, 0.03), fibre) * mix(0.8, grain, 0.4);
  vec3 floorCol = mix(peat, thatch, straw * (0.35 + 0.65 * fibre));
  float grit = 0.0;
  if (fineK > 0.0 && straw < 1.0) grit = smoothstep(0.34, 0.5, gfbm(vec3(p.xz * 9.0, 2.0), 2)) * (1.0 - straw) * fineK;
  floorCol = mix(floorCol, vec3(0.045, 0.042, 0.038), grit * 0.7);
  float s0 = gfbm(vec3(p.xz * 0.9, 61.0), 4);
  if (s0 > -0.12){
    float sph = smoothstep(0.1, 0.24, s0 + 0.3 * gfbm(vec3(p.xz * 4.0, 3.0), 3));
    if (sph > 0.0){
      vec3 moss = mix(vec3(0.045, 0.016, 0.016), vec3(0.052, 0.066, 0.012), smoothstep(-0.2, 0.08, gfbm(vec3(p.xz * 0.5, 71.0), 3)));
      floorCol = mix(floorCol, moss * mix(1.0, 0.55 + 0.9 * vnoise2(p.xz * 31.0), fineK), sph * 0.85);
    }
  }
  s.albedo = mix(s.albedo, floorCol, near * 0.88);
  float soak = smoothstep(-0.12, 0.22, gfbm(vec3(p.xz * 0.6, 27.0), 4));
  s.albedo *= 1.0 - 0.3 * soak * near;
  s.rough = mix(s.rough, mix(mix(0.82, 0.55, soak), 0.93, straw), near);
  vec2 clod = vec2(vnoise2(p.xz * 11.0) - 0.5, vnoise2(p.xz * 11.0 + 37.0) - 0.5);
  if (fineK > 0.0) clod += 0.6 * fineK * vec2(vnoise2(p.xz * 27.0) - 0.5, vnoise2(p.xz * 27.0 + 19.0) - 0.5);
  vec2 lump = vec2(gfbm(vec3(p.xz * 2.4, 41.0), 3), gfbm(vec3(p.xz * 2.4, 57.0), 3));
  s.n = normalize(s.n + near * (0.55 * vec3(lump.x, 0.0, lump.y) + 0.25 * (fibre - 0.5) * vec3(-sin(turn), 0.0, cos(turn)) + 0.55 * vec3(clod.x, 0.0, clod.y)));
  float kr = length((p.xz - vec2(${TREE.x.toFixed(1)}, ${(TREE.z + 1.5).toFixed(1)})) * vec2(0.85, 1.05));
  float km = textureLod(uKnoll, clamp((p.xz - uKnollBox.xy) * uKnollBox.zw, 0.0, 1.0), 0.0).r;
  float rock = 0.0;
  if (kr < 17.0 || km > 0.06){
    float region = smoothstep(14.0, 8.0, kr + 3.0 * gfbm(vec3(p.xz * 0.45, 11.0), 4));
    float ragged = 0.55 * gfbm(vec3(p.xz * 2.2, p.y * 3.0), 4);
    rock = smoothstep(0.3, 0.55, km + ragged * 0.6);
    rock = max(rock, smoothstep(0.9, 0.74, n.y + 0.12 * ragged) * region);
  }
  if (rock > 0.001){
    Surface rk = fxTriplanar(MAT_GRANITE, p, n, 1.3, dpx, dpy);
    float rl = dot(rk.albedo, vec3(0.3, 0.55, 0.15));
    float tone = 0.82 + 0.5 * vnoise2(vec2(p.y * 3.1 + 0.5 * gnoise(p * 0.6), 3.7));
    rk.albedo = vec3(0.066, 0.064, 0.062) * clamp(0.5 + 2.6 * rl, 0.6, 1.5) * tone;
    vec3 smoothN = rk.n;
    fxFracture(rk, p, n, vec4(1.35, 0.5, 0.13, 0.03), 0.35, 1.0, uWSunDir, dpx, dpy);
    float hollow = saturate(1.0 - rk.ao * 1.05) + 0.6 * saturate(0.5 - rk.height);
    float lichen = 0.0;
    float ros = mix(0.12, smoothstep(0.55, 0.75, vnoise2(p.xz * 23.0)), fineK);
    if (ros > 0.0) lichen = ros * smoothstep(-0.02, 0.2, gfbm(vec3(p.xz * 1.9, p.y * 1.9) + 4.0, 4));
    rk.albedo = mix(rk.albedo, vec3(0.07, 0.08, 0.055) * mix(1.0, 0.6 + 0.8 * vnoise2(p.xz * 17.0), fineK), lichen * 0.45 * saturate(n.y));
    float moss = saturate(hollow * 1.6) * saturate(n.y * 1.4 - 0.3);
    if (moss > 0.0) moss *= smoothstep(0.08, 0.28, gfbm(vec3(p.xz * 1.1, 23.0), 4));
    rk.albedo = mix(rk.albedo, vec3(0.03, 0.042, 0.01), moss);
    float wetR = smoothstep(-0.2, 0.2, gfbm(vec3(p.xz * 1.3, p.y * 2.0) + 7.0, 4));
    rk.albedo *= mix(1.0, 0.66, wetR);
    rk.rough = clamp(mix(0.88, 0.68, wetR) + 0.25 * max(lichen, moss), 0.66, 0.95);
    float face = smoothstep(0.96, 0.82, n.y);
    float across = dot(p.xz, vec2(0.92, 0.39)) + 0.16 * gfbm(vec3(p.xz * 2.6, p.y * 1.7), 3);
    float lane = floor(across * 2.4);
    float thread = (1.0 - smoothstep(0.015, 0.06, abs(fract(across * 2.4) - 0.3 - 0.4 * vnoise2(vec2(lane, p.y * 2.3))))) * smoothstep(0.4, 0.62, vnoise2(vec2(lane * 1.7, 5.0))) * face
                   * (1.0 - smoothstep(18.0, 28.0, distance(uCamPos, p)));
    float flow = 0.5 + 0.5 * sin(p.y * 37.0 + 11.0 * vnoise2(vec2(across * 6.0, p.y * 3.0)) + uTime * 0.7853982 * 30.0);
    rk.rough = mix(rk.rough, 0.38 + 0.2 * (1.0 - flow), thread);
    rk.albedo *= 1.0 - 0.4 * thread;
    rk.n = normalize(rk.n + thread * (flow - 0.5) * 0.25 * vec3(0.3, 0.9, 0.1));
    s = fxLerp(s, rk, rock);
  }
  for (int i = 0; i < 24; i++){
    vec4 K = uSkirt[i];
    if (K.z <= 0.0) continue;
    vec2 q = p.xz - K.xy;
    if (dot(q, q) > K.z * K.z * 4.0) continue;
    float e = length(q) / K.z + 0.9 * gfbm(vec3(p.xz * 1.6, 31.0), 4);
    float k = smoothstep(1.35, 0.75, e) * near;
    float mossy = smoothstep(0.0, 0.25, gfbm(vec3(p.xz * 4.0, 15.0), 3));
    s.albedo = mix(s.albedo, mix(vec3(0.011, 0.008, 0.006), vec3(0.028, 0.04, 0.009), mossy), k * 0.85);
    s.ao *= 1.0 - 0.35 * k;
  }
}
void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){
  vec2 d = p.xz - uScorch.xy;
  float r = length(d);
  if (r < 11.0){
    vec2 q = d + 2.0 * vec2(gfbm(vec3(p.xz * 0.5, 1.0), 4), gfbm(vec3(p.xz * 0.5, 7.0), 4));
    float burnt = smoothstep(3.8, 0.9, length(q) + 1.6 * gfbm(vec3(p.xz * 1.7, 3.0), 4));
    vec2 dir = q / max(length(q), 1e-3);
    float tongue = smoothstep(0.12, 0.34, gfbm(vec3(dir * 3.4, r * 0.22 + 5.0), 4)) * smoothstep(10.0, 2.0, r + 3.0 * gfbm(vec3(p.xz * 0.8, 9.0), 3));
    float k = max(burnt, tongue * 0.8) * uScorch.z;
    s.albedo *= 1.0 - 0.78 * k;
    s.rough = mix(s.rough, 0.85, k);
    float crack = 1.0 - smoothstep(0.01, 0.055, abs(gfbm(vec3(p.xz * 2.6, 4.0), 4)));
    float hot = smoothstep(0.08, 0.3, gfbm(vec3(p.xz * 1.1, uTime * 0.125), 3));
    emission += vec3(0.7, 0.12, 0.012) * crack * crack * smoothstep(0.35, 0.8, hot) * burnt * uScorch.w;
  }
  float away = smoothstep(30.0, 75.0, length(p.xz));
  if (away < 1.0 && p.y > 0.04) fxMoorFloor(s, p, n, (1.0 - away) * smoothstep(0.04, 0.2, p.y));
  vec3 toEye = uCamPos - p;
  float dist = length(toEye);
  vec3 view = toEye / max(dist, 1e-3);
  float dry = max(smoothstep(0.995, 0.95, n.y), smoothstep(0.02, 0.14, p.y));
  s.rough = mix(s.rough, max(s.rough, 0.6 + 0.24 * smoothstep(0.75, 0.95, s.rough)), dry * (1.0 - away));
  s.ao *= 1.0 - 0.25 * dry * (1.0 - away);
  float level = smoothstep(0.96, 0.99, n.y) * smoothstep(12.0, 22.0, dist) * (1.0 - smoothstep(60.0, 80.0, dist)) * max(step(0.06, s.rough), smoothstep(20.0, 30.0, dist));
  s.rough = mix(s.rough, max(s.rough, 0.6), level);
  s.n = normalize(mix(s.n, view, 0.32 * level));
  float strk = saturate(max(2.4 * uNearDim, uFarDim)) * smoothstep(12.0, 30.0, dist) * (1.0 - away);
  if (strk > 0.0){
    s.n = normalize(mix(s.n, n, 0.65 * strk));
    s.rough = mix(s.rough, max(s.rough, 0.9), strk);
  }
  float te = length((p.xz - vec2(1.5, 18.5)) / vec2(14.0, 10.0));
  float margin = smoothstep(1.48, 1.12, te);
  if (margin > 0.0) margin *= smoothstep(0.36, 0.02, p.y + 0.09 * gfbm(vec3(p.xz * 2.3, 1.0), 3));
  s.albedo = mix(s.albedo, s.albedo * 0.3 + vec3(0.004, 0.003, 0.002), margin);
  s.rough = mix(s.rough, 0.52 + 0.3 * vnoise2(p.xz * 3.1), margin);
  if (margin > 0.0) s.n = normalize(s.n + 0.9 * margin * vec3(vnoise2(p.xz * 7.0) - 0.5, 0.0, vnoise2(p.xz * 7.0 + 9.0) - 0.5));
  float mid = smoothstep(9.0, 14.0, length(p.xz - uScorch.xy)) * (1.0 - away) * smoothstep(1.25, 1.6, te);
  float wall = 0.0;
  if (mid > 0.0) wall = smoothstep(0.9, 0.72, n.y + 0.06 * gfbm(vec3(p.xz * 3.0, p.y * 6.0), 3)) * mid;
  s.albedo = mix(s.albedo, vec3(0.014, 0.009, 0.006) * (0.7 + 0.6 * vnoise2(vec2(p.x * 9.0 + p.z * 7.0, p.y * 3.0))), wall);
  s.rough = mix(s.rough, 0.42, wall);
  float pool = smoothstep(0.26, 0.16, p.y) * smoothstep(0.92, 0.985, n.y) * mid;
  if (pool > 0.0) pool *= smoothstep(-0.1, 0.1, gfbm(vec3(p.xz * 0.9, 33.0), 3) + 0.08);
  if (pool > 0.0){
    s.albedo *= 1.0 - 0.8 * pool;
    s.rough = mix(s.rough, 0.09, pool);
    s.n = normalize(mix(s.n, vec3(0.0, 1.0, 0.0), pool));
    vec3 r = reflect(-view, s.n); r.y = max(r.y, 0.01);
    emission += fxSky(r) * pool * 0.6 * (0.03 + 0.97 * pow(1.0 - saturate(dot(s.n, view)), 5.0)) * (1.0 - 0.72 * smoothstep(24.0, 38.0, dist))
              * (1.0 - 0.6 * saturate(2.4 * uNearDim) * smoothstep(14.0, 30.0, dist));
  }
  if (away > 0.0){
    vec2 q = p.xz + 14.0 * vec2(gfbm(vec3(p.xz * 0.03, 2.0), 4), gfbm(vec3(p.xz * 0.03, 8.0), 4));
    float heath = smoothstep(-0.05, 0.16, gfbm(vec3(q * 0.055, 12.0), 4));
    float sedge = smoothstep(0.04, 0.24, gfbm(vec3(q * 0.095, 31.0), 4));
    float bracken = 0.0;
    if (p.y < 34.0) bracken = smoothstep(0.08, 0.22, gfbm(vec3(q * 0.041, 83.0), 4) + 0.3 * gfbm(vec3(q * 0.21, 7.0), 3)) * smoothstep(34.0, 6.0, p.y);
    float peat = smoothstep(0.1, 0.3, gfbm(vec3(q * 0.14, 47.0), 4));
    float bare = smoothstep(0.95, 0.76, n.y + 0.14 * gfbm(vec3(p.xz * 0.16, 5.0), 4)) + smoothstep(0.16, 0.36, gfbm(vec3(q * 0.04, 61.0), 4));
    bare = max(bare, smoothstep(22.0, 40.0, p.y));
    vec3 tone = vec3(0.03, 0.034, 0.017);
    tone = mix(tone, vec3(0.04, 0.022, 0.032), heath);
    tone = mix(tone, vec3(0.074, 0.058, 0.023), sedge);
    tone = mix(tone, vec3(0.062, 0.03, 0.013), bracken);
    tone = mix(tone, vec3(0.011, 0.009, 0.008), peat);
    float grain = 0.6 + 0.8 * saturate(0.5 + gfbm(vec3(p.xz * 0.6, 3.0), 4));
    float gully = 0.0, beds = 0.5;
    if (bare > 0.0){
      gully = smoothstep(0.02, 0.2, gfbm(vec3(p.x * 0.16, p.y * 0.028, p.z * 0.16), 4));
      beds = smoothstep(-0.2, 0.2, gfbm(vec3(p.x * 0.05, p.y * 0.2, p.z * 0.05), 4));
    }
    vec3 stone = vec3(0.03, 0.033, 0.042) * grain * (0.75 + 0.5 * beds) * (1.0 - 0.7 * gully);
    float scree = smoothstep(0.93, 0.86, n.y) * smoothstep(0.74, 0.84, n.y);
    if (scree > 0.0) scree *= smoothstep(0.05, 0.2, gfbm(vec3(p.x * 0.07, p.y * 0.02, p.z * 0.07) + 3.0, 4));
    tone = mix(tone * grain, stone, saturate(bare));
    tone = mix(tone, vec3(0.042, 0.044, 0.05) * grain, scree * 0.45);
    s.albedo = mix(s.albedo, tone * 0.66, away);
    s.rough = mix(s.rough, 0.92, away);
    s.ao = mix(s.ao, 1.0 - 0.45 * gully * saturate(bare), away);
    float bk = away * 0.5 * (1.0 - smoothstep(75.0, 190.0, length(p.xz)));
    vec2 bump = vec2(0.0);
    if (bk > 0.0) bump = vec2(gfbm(vec3(p.xz * 0.34, 21.0), 4), gfbm(vec3(p.xz * 0.34, 77.0), 4));
    float ck = away * (1.0 - smoothstep(220.0, 460.0, length(p.xz)));
    vec3 crags = vec3(0.0);
    if (ck > 0.0) crags = vec3(gfbm(vec3(p.x * 0.11, p.y * 0.2, p.z * 0.11) + 13.0, 5), 0.0, gfbm(vec3(p.x * 0.11, p.y * 0.2, p.z * 0.11) + 29.0, 5));
    vec3 nf = n;
    float smoothK = away * smoothstep(90.0, 160.0, dist);
    vec4 relief = vec4(0.0, 1.0, 0.0, 0.0);
    if (smoothK > 0.0){
      float e = clamp(dist * 0.012, 2.2, 6.0);
      vec2 fu = (p.xz - uFarMap.xy) / uFarMap.z;
      smoothK *= step(abs(fu.x - 0.5), 0.49) * step(abs(fu.y - 0.5), 0.49);
      float de = e / uFarMap.z;
      float hl = textureLod(uFarH, fu - vec2(de, 0.0), 0.0).r, hr = textureLod(uFarH, fu + vec2(de, 0.0), 0.0).r;
      float hd = textureLod(uFarH, fu - vec2(0.0, de), 0.0).r, hu = textureLod(uFarH, fu + vec2(0.0, de), 0.0).r;
      nf = normalize(mix(n, normalize(vec3(hl - hr, 2.0 * e, hd - hu)), smoothK));
      s.n = normalize(mix(s.n, nf, smoothK));
      relief = mix(relief, textureLod(uFarH, fu, 0.0), smoothK);
      float hi = smoothK * smoothstep(9.0, 20.0, p.y);
      if (hi > 0.0){
        float patchy = gfbm(vec3(p.xz * 0.085, 41.0), 4);
        float rib = relief.b + 0.9 * gfbm(vec3(p.x * 0.15, p.y * 0.06, p.z * 0.15) + 9.0, 4);
        float crag = smoothstep(-0.12, 0.3, rib * 0.45 + (0.83 - nf.y) * 2.6 + smoothstep(34.0, 76.0, p.y) * 0.4 - 0.12 + 0.7 * patchy);
        vec3 turf = mix(vec3(0.052, 0.05, 0.022), vec3(0.094, 0.073, 0.034), smoothstep(-0.12, 0.2, patchy + 0.4 * gfbm(vec3(p.xz * 0.31, 12.0), 3)));
        turf = mix(turf, vec3(0.044, 0.026, 0.034), smoothstep(0.02, 0.2, gfbm(vec3(p.xz * 0.045, 66.0), 3)) * 0.8);
        vec3 rockC = mix(vec3(0.02, 0.022, 0.028), vec3(0.082, 0.082, 0.084), smoothstep(-0.35, 0.75, rib));
        rockC *= 0.8 + 0.4 * beds;
        s.albedo = mix(s.albedo, mix(turf, rockC, crag) * grain, hi);
      }
    }
    s.n = normalize(mix(s.n, nf, away * 0.35) + bk * vec3(bump.x, 0.0, bump.y) + 0.6 * ck * crags);
    s.n = normalize(mix(s.n, view, away * (0.18 + 0.2 * smoothstep(120.0, 300.0, dist))));
    if (smoothK > 0.0){
      float rib = gfbm(vec3(p.x * 0.22, p.y * 0.035, p.z * 0.22) + 0.8 * crags, 3);
      s.albedo *= 1.0 + smoothK * clamp(1.1 * rib, -0.35, 0.45);
      float slope = smoothstep(0.985, 0.93, nf.y) * smoothK * smoothstep(13.0, 24.0, p.y);
      if (slope > 0.0){
        float run = smoothstep(0.3, 0.85, relief.a + 0.7 * gfbm(vec3(p.x * 0.07, p.y * 0.16, p.z * 0.07) + 21.0, 3)) * slope;
        s.albedo = mix(s.albedo, vec3(0.2, 0.22, 0.25), run * 0.6);
        emission += vec3(0.085, 0.097, 0.118) * run;
      }
    }
    s.ao *= 1.0 - 0.3 * away;
    float seen = smoothstep(0.18, 0.92, relief.g);
    s.ao *= mix(1.0, 0.3 + 0.7 * seen, smoothK);
    s.albedo *= max(1.0 + 0.6 * ck * (crags.x + crags.z), 0.4);
    if (uFarLit.z > 0.0){
      float ndl = max(dot(nf, vec3(-0.5, 0.4, 0.77)), 0.0);
      emission += s.albedo * uFarLit * ndl * ndl * away * smoothstep(110.0, 230.0, dist);
    }
    float lee = max(dot(normalize(nf + 0.5 * crags), normalize(vec3(-0.86, 0.34, 0.12))), 0.0);
    emission += s.albedo * vec3(0.86, 0.83, 0.75) * lee * seen * seen * away * smoothstep(110.0, 210.0, dist);
  }
  float farF = uFlashFar * smoothstep(55.0, 260.0, dist);
  s.n = normalize(mix(s.n, view, farF));
  float midF = uNearDim * smoothstep(26.0, 80.0, dist) * (1.0 - smoothstep(180.0, 300.0, dist));
  s.rough = mix(s.rough, max(s.rough, 0.8), saturate(2.0 * midF));
  s.albedo *= (1.0 - farF) * (1.0 - midF) * (1.0 - 0.45 * smoothstep(70.0, 190.0, dist)) * mix(1.0, 0.75, smoothstep(150.0, 350.0, dist));
  float gloss = 1.0 - smoothstep(0.05, 0.16, s.rough);
  vec2 fw = fwidth(p.xz);
  if (gloss > 0.0){
    vec3 v = normalize(uCamPos - p), rr = reflect(-v, s.n); rr.y = max(rr.y, 0.01);
    emission += fxStormImage(p, rr, fw) * gloss * 0.45;
  }
  fxStrikeLight(s, p, s.n, emission);
}`;

  const WATER_SKY = 0.08;
  const WATER_REFLECT = `
${MIRROR}
uniform vec4 uTreeA[24];
uniform vec4 uTreeB[24];
uniform int uTreeN;
float fxTreeImage(vec3 ro, vec3 rd){
  float cov = 0.0;
  for (int i = 0; i < 24; i++){
    if (i >= uTreeN) break;
    vec3 a = uTreeA[i].xyz, ba = uTreeB[i].xyz - a, oa = ro - a;
    float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa);
    float den = baba - bard * bard;
    float h = den > 1e-6 ? clamp((baoa - rdoa * bard) / den, 0.0, 1.0) : 0.0;
    float t = dot(a + ba * h - ro, rd);
    if (t <= 0.0) continue;
    h = clamp(dot(ro + rd * t - a, ba) / max(baba, 1e-6), 0.0, 1.0);
    float d = length(ro + rd * t - a - ba * h), rad = uTreeA[i].w * 1.15;
    float wide = 0.004 * t;
    cov = max(cov, smoothstep(rad + wide, rad - wide * 0.5, d) * min(1.0, rad / wide));
    if (cov > 0.98) break;
  }
  return cov;
}
vec3 fxWaterReflect(vec3 p, vec3 r, float rough, vec3 env){
  vec2 fw = fwidth(p.xz);
  if (p.z > 4.0){
    vec2 g = p.xz / 0.17;
    vec2 cell = floor(g);
    float tc = uTime * 9.0 + hashI4(uvec4(uint(int(cell.x) + 4096), uint(int(cell.y) + 4096), 31u, 3u)).x * 9.0;
    vec4 h = hashI4(uvec4(uint(int(cell.x) + 4096), uint(int(cell.y) + 4096), uint(int(floor(tc))), 17u));
    if (h.x < 0.22){
      float size = 0.13 + 0.17 * h.w;
      vec2 d = (fract(g) - 0.5 - (h.yz - 0.5) * 0.45) / size;
      float pit = exp(-dot(d, d)) * (1.0 - fract(tc));
      env *= max(1.0 + 1.6 * pit * dot(d, normalize(uCamPos.xz - p.xz)), 0.2);
      r = normalize(r + vec3(d.x, 0.0, d.y) * pit * 0.12);
    }
  }
  if (uWSkyB.z > 0.5) env += uWAmbSky * ${(0.22 / WATER_SKY - 0.22).toFixed(4)} * mix(0.25, 1.0, smoothstep(-30.0, -4.0, p.z));
  float farK = 1.0 - smoothstep(-60.0, -26.0, p.z);
  if (farK > 0.0){
    vec2 q = vec2(p.x * 0.07 + p.z * 0.028, p.z * 0.09 - p.x * 0.05);
    float lane = smoothstep(0.3, 0.7, vnoise2(q + vnoise2(q * 2.7) * 1.6) * 0.62 + 0.38 * vnoise2(q * 3.1 + 7.0));
    env = mix(env, dot(env, vec3(0.3, 0.55, 0.15)) * vec3(0.82, 0.96, 1.22), 0.8 * farK);
    env *= mix(1.0, 0.84 + 0.22 * lane, farK);
    vec4 rid = fxRidges(normalize(vec3(r.x, max(r.y, 0.004), r.z)));
    env = mix(env, rid.rgb, rid.a * farK);
  }
  env *= mix(0.95, 0.62, smoothstep(-30.0, -4.0, p.z));
  float tree_ = 0.0;
  float paw = 0.0;
  if (p.z > -4.0){
    vec2 along = vec2(dot(p.xz, vec2(0.94, 0.33)), dot(p.xz, vec2(-0.33, 0.94)));
    float a = vnoise2(along * vec2(0.23, 0.62) + 3.7) * 0.62 + vnoise2(along * vec2(0.71, 2.1) + 11.3) * 0.38;
    paw = smoothstep(0.36, 0.72, a);
    env *= mix(0.6, 1.42, paw);
  }
  if (p.z > -4.0){
    vec3 m_ = normalize(p - uCamPos); m_.y = -m_.y;
    vec2 roll = vec2(cos(uTime * 0.7853982), sin(uTime * 0.7853982)) * 3.0;
    vec2 wob = vec2(vnoise2(p.xz * vec2(1.3, 4.0) + roll), vnoise2(p.xz * vec2(1.7, 5.0) - roll.yx)) - 0.5;
    wob *= 0.35 + 1.5 * vnoise2(p.xz * vec2(0.45, 0.9) + 21.0);
    wob += (0.25 + 0.75 * paw) * (vec2(vnoise2(p.xz * vec2(3.1, 9.0) + roll * 2.0), vnoise2(p.xz * vec2(3.7, 11.0) - roll.yx * 2.0)) - 0.5);
    wob += 0.6 * paw * (vec2(vnoise2(p.xz * vec2(8.0, 21.0) + roll * 3.0), vnoise2(p.xz * vec2(9.0, 25.0) - roll.yx * 3.0)) - 0.5);
    vec3 w_ = normalize(m_ + vec3(wob.x * 0.03, wob.y * 0.018, 0.0));
    float knoll_ = 0.0;
    for (int j = 0; j < 7; j++){
      vec3 q = p + w_ * (7.0 + 2.4 * float(j));
      knoll_ = max(knoll_, smoothstep(-0.25, 0.15, seaBed(q.xz) - q.y));
    }
    env = mix(env, env * 0.3 + vec3(0.0012, 0.0011, 0.0012) + uRflC * 0.003, knoll_ * 0.9);
    tree_ = fxTreeImage(p, w_) * (1.0 - (0.2 + 0.6 * paw) * smoothstep(0.52, 0.76, vnoise2(p.xz * vec2(2.2, 8.0) + roll * 2.4) * 0.6 + 0.4 * vnoise2(p.xz * vec2(5.1, 19.0) - roll.yx * 2.0)));
    env = mix(env, env * 0.15 + vec3(0.0016, 0.0017, 0.0027) + uRflC * 0.004, tree_);
  }
  float bank = 0.0;
  if (p.z > -30.0){
    for (int i = 1; i <= 6; i++){
      vec3 q = p + r * (0.16 * float(i * i));
      bank = max(bank, smoothstep(-0.03, 0.08, seaBed(q.xz) - q.y));
    }
    env = mix(env, env * 0.14 + vec3(0.0011, 0.0013, 0.0011), bank);
  }
  return env + fxStormImage(p, r, fw) * 0.8 * (1.0 - 0.9 * bank) * (1.0 - 0.92 * tree_);
}`;

  const ROCKS = [
    { kind: 'outcrop', pos: [-19.8, 1.0], scale: 3.0, coverAmount: 0.2, variant: 1, squash: [1.45, 0.62, 1.05], sink: 0.34, tint: [0.4, 0.4, 0.41] },
    { kind: 'boulder', pos: [-10.0, 5.4], scale: 1.4, coverAmount: 0.2, variant: 1, squash: [1.3, 0.85, 1], sink: 0.44, tilt: 0.3, wet: 0.05 },
    { kind: 'outcrop', pos: [-15.8, 4.2], yaw: 2.4, scale: 1.8, coverAmount: 0.2, variant: 2, squash: [1.25, 0.8, 1], sink: 0.42, tilt: 0.2, wet: 0.05, tint: [0.36, 0.36, 0.37] },
    { kind: 'outcrop', pos: [-8.2, 2.2], scale: 1.45, coverAmount: 0.2, variant: 0, squash: [1.2, 0.8, 1], sink: 0.45, tilt: 0.32, wet: 0.05 },
    { kind: 'block', pos: [-12.9, 6.9], scale: 0.95, variant: 1, squash: [1.3, 0.65, 1], sink: 0.4 },
    { kind: 'boulder', pos: [-18.6, 7.6], yaw: 0.6, scale: 1.45, coverAmount: 0.2, variant: 1, squash: [1.3, 0.7, 1.1], sink: 0.62, tilt: 0.08, wet: 0.05 },
    { kind: 'block', pos: [-5.6, 5.2], scale: 0.85, variant: 2, squash: [1.25, 0.7, 1], sink: 0.42 },
    { kind: 'boulder', pos: [-6.6, 1.0], scale: 1.1, variant: 2, squash: [1.2, 0.75, 1], sink: 0.42 },
    { kind: 'outcrop', pos: [-16.8, -2.5], scale: 1.7, variant: 2, squash: [1.3, 0.7, 1], sink: 0.55, tint: [0.34, 0.34, 0.35] },
    { kind: 'boulder', pos: [13.8, 20.0], yaw: 2.9, scale: 1.75, variant: 3, squash: [1.2, 0.66, 1.05], sink: 0.52, tilt: 0.12, cover: null, tint: [0.23, 0.23, 0.24] },
    { kind: 'block', pos: [15.8, 22.8], scale: 0.9, sink: 0.42, tilt: 0.3 },
    { kind: 'slab', pos: [-14.5, 23.5], scale: 2.0, variant: 2, sink: 0.45 },
    { kind: 'outcrop', pos: [21, -3], scale: 2.6, variant: 2, squash: [1.3, 0.7, 1], sink: 0.36 },
    { kind: 'slab', pos: [-9.4, 26.4], scale: 1.4, variant: 0, sink: 0.45 },
    { kind: 'boulder', pos: [8.2, 5.2], scale: 1.15, variant: 1, sink: 0.45, tilt: 0.25 },
    { kind: 'outcrop', pos: [-31, -7], scale: 3.0, coverAmount: 0.2, variant: 2, squash: [1.3, 0.62, 1], sink: 0.5, talus: false, wet: 0.04, tint: [0.27, 0.27, 0.29] },
    { kind: 'boulder', pos: [11.6, 27.0], scale: 0.9, variant: 2, sink: 0.42 },
    { kind: 'outcrop', pos: [4.5, -5.5], scale: 1.8, coverAmount: 0.25, variant: 0, squash: [1.2, 0.95, 1], sink: 0.46, tilt: 0.34 },
    { kind: 'boulder', pos: [7.4, -3.2], scale: 0.85, variant: 3, sink: 0.4, tilt: 0.3 },
    { kind: 'outcrop', pos: [15.5, -14], scale: 3.0, coverAmount: 0.25, variant: 0, squash: [1.5, 0.66, 1], sink: 0.36, talus: false },
    { kind: 'outcrop', pos: [-4.0, -17], scale: 2.2, coverAmount: 0.25, variant: 1, squash: [1.3, 0.62, 1], sink: 0.42, talus: false },
  ];

  let planted = null;
  FX.worldItem('lightningGround', { order: 0.5, create: (world) => { planted = world; return { draw() {}, step() {}, reset() {} }; } });

  function moor(knoll) {
    const kbox = [KBOX.x, KBOX.z, 1 / KBOX.w, 1 / KBOX.h];
    const clear = [[TREE.x, TREE.z, 5.2, 0.06]];
    const above = (x, z, lo, hi) => (planted ? smoothstep(lo, hi, planted.heightAt(x, z)) : 1);
    const bare = (x, z) => (1 - smoothstep(0.08, 0.4, knollRock(x, z))) * above(x, z, -0.02, 0.05);
    const CLUMPS = [198, 224, 247, 281, 306, 334, 12].map((deg, i) => {
      const a = (deg * Math.PI) / 180, k = 0.94 + 0.12 * ihash(i, 3, 71);
      return [1.5 + 14 * k * Math.cos(a), 18.5 + 10 * k * Math.sin(a), 0.9 + 1.1 * ihash(i, 7, 72)];
    });
    CLUMPS.push([-6.4, 27.8, 1.4], [-8.6, 25.6, 2.2], [7.4, 27.0, 1.3], [9.2, 24.8, 1.9]);
    const rim = (x, z) => {
      let m = 0;
      const n = 0.7 * (vn2(x * 1.3, z * 1.3, 61) - 0.5) + 0.3 * (vn2(x * 3.1, z * 3.1, 62) - 0.5);
      for (const [cx, cz, r] of CLUMPS) m = Math.max(m, smoothstep(1.25, 0.55, Math.hypot(x - cx, (z - cz) * 1.6) / r + n));
      return m * (z > 24 && Math.abs(x - 1) < 8 ? 0.15 : 1) * above(x, z, -0.2, -0.08);
    };
    const straw = { root: [0.022, 0.017, 0.007], mid: [0.085, 0.061, 0.023], tip: [0.152, 0.112, 0.056], dry: [0.192, 0.158, 0.098], trans: [0.16, 0.112, 0.027] };
    return {
      preset: 'storm', shadowRadius: 30, shadowCenter: SHADOW_AT, lightShadows: true, lightningGround: true,
      sky: {
        air: { haze: 2.2, elevation: 6, albedo: 0.1, gain: 0.46, saturation: 0.75, tint: [0.96, 0.99, 1.08] }, weather: { kind: 'storm', cover: 1, seed: 3 },
        sunDir: SUN_DIR, sun: [1.25, 1.3, 1.6], ambSky: [0.4, 0.475, 0.645], ambGround: [0.116, 0.11, 0.104], horizon: [0.088, 0.093, 0.118],
        slot: [0.096, 0.094, 0.1], sunHorizon: [0.064, 0.063, 0.072], cloudCol: [0.074, 0.081, 0.112], emberFall: 7, cloudSeed: 22, cloudSun: 0.07,
        fog: [0.0036, 0.033, 0, 0.6], lakes: 0, ridge: [0.064, 0.026, 0.004, 0.82], ridgeSeed: 19, ridgeStyle: 'jagged', rain: 1.4, drift: 0.02, snow: 0, rockAlb: 0.4, ridgeLit: 0.1, ridgeCol: [0.004, 0.0055, 0.01], ridgeAmb: [0.12, 0.14, 0.21],
      },
      terrain: {
        size: 1100, inner: 40, center: [-2, 17], height: HEIGHT,
        layers: { base: 'soil', patch: 'grass', cliff: 'rock' }, patch: [0.1, 0.1, 0.15], cliff: [0.66, 0.84], scale: [1, 1, 2.4, 1],
        wet: 0.36, flood: [-0.08, 0.22, 0.15], materials: ['granite'], tint: [0.78, 0.76, 0.73], mod: GROUND_MOD,
        uniforms: { uRfl: new Float32Array(64), uRflC: [0, 0, 0], uRflFire: [0, 0, 0, 0], uScorch: [TREE.x, TREE.z, 0.8, 0], uKnoll: knoll, uKnollBox: kbox, uSkirt: new Float32Array(96), uFlashFar: 0, uNearDim: 0, uFarDim: 0 },
      },
      rocks: {
        style: 'granite', cover: 'moss', coverAmount: 0.3, wet: 0.24, tint: [0.36, 0.36, 0.37], layout: 'none',
        place: ROCKS,
        scatter: [
          { kind: 'stone', count: 70, ring: [4, 34], scale: [0.3, 0.6], cluster: 0.6, center: [-2, 12], sink: 0.46 },
          { kind: 'boulder', count: 26, ring: [18, 62], scale: [0.5, 1.8], cluster: 0.6, sink: 0.46 },
        ],
      },
      grass: [
        { species: 'tundra', density: 1.25, tussock: 0.2, cluster: 0.55, sparse: 0.6, height: 0.95, width: 1.05, follow: false, dryness: 0.7, stems: 0, clearing: clear, mask: bare, ground: [0.8, 0.68, 0.45],
          colors: { root: [0.014, 0.012, 0.006], mid: [0.052, 0.042, 0.017], tip: [0.118, 0.087, 0.038], dry: [0.165, 0.124, 0.064], trans: [0.15, 0.102, 0.022] } },
        { species: 'savanna', density: 0.82, tussock: 0.3, cluster: 0.85, height: 0.98, width: 1.15, dryness: 0.55, clearing: [[TREE.x, TREE.z, 6.6, 0.08]], mask: bare, colors: straw, stems: 0.012, head: [0.11, 0.084, 0.046], headSize: 1.6 },
        { species: 'reeds', density: 1.7, height: 1.08, width: 0.85, follow: false, mask: rim, dryness: 0.6, stems: 0.022, head: [0.11, 0.084, 0.048], headSize: 2.2, colors: { root: [0.012, 0.014, 0.007], mid: [0.07, 0.072, 0.03], tip: [0.211, 0.167, 0.075], dry: [0.3, 0.22, 0.106], trans: [0.245, 0.28, 0.056] } },
      ],
      plants: {
        set: { heather: 1.0, deadshrub: 0.25 }, tint: [0.52, 0.53, 0.48], clearing: [[TREE.x, TREE.z, 3.6, 0.3]], density: 0.95, maxDist: 42,
        mask: (x, z) => bare(x, z) * Math.max(smoothstep(0.42, 0.74, 0.7 * vn2(x * 0.17 + z * 0.05, z * 0.21, 91) + 0.3 * vn2(x * 0.62, z * 0.62, 92)),
          smoothstep(3.6, 1.6, Math.min(Math.hypot(x + 7.2, z - 28.0), Math.hypot(x - 7.9, z - 27.4))) * smoothstep(0.3, 0.6, vn2(x * 1.4, z * 1.4, 93))),
      },
      water: {
        kind: 'lake', level: 0, wind: [2.6, 0.9], waveHeight: 0.013, mss: 0.0032, absorb: [1.7, 1.55, 1.85], body: [0.006, 0.0058, 0.004], turbidity: 0.7, caustics: 0, shoreFoam: 0, wet: 0, reflect: WATER_REFLECT, uniforms: { uRfl: new Float32Array(64), uRflC: [0, 0, 0], uRflFire: [0, 0, 0, 0], uTreeA: new Float32Array(96), uTreeB: new Float32Array(96), uTreeN: 0 } },
    };
  }

  const CAST_VS = `
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
void main(){ gl_Position = uViewProj * vec4(aPos, 1.0); }`;

  function buildTree(ground) {
    const R = FX.rng(20071);
    const P = [], E = [], I = [];
    const caps = [];
    const SC = 1.22;
    const base = [TREE.x, ground(TREE.x, TREE.z) - 0.25, TREE.z];
    const at = (q) => [base[0] + q[0] * SC, base[1] + q[1] * SC, base[2] + q[2] * SC, q[3] * 1.12];
    const tips = [];
    let trunkSp = null, strikeSp = null, strikeTop = null;

    const spline = (ctrl, spacing) => {
      const out = [];
      for (let i = 0; i < ctrl.length - 1; i++) {
        const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
        const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
        const n = Math.max(2, Math.ceil(len / spacing));
        for (let k = 0; k < n; k++) {
          const u = k / n, u2 = u * u, u3 = u2 * u;
          out.push([0, 1, 2, 3].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u3)));
        }
      }
      out.push(ctrl[ctrl.length - 1].slice());
      for (const q of out) q[3] = Math.max(q[3], 0.008);
      return out;
    };
    const gnarl = (pts, amp, seed) => {
      let s = 0;
      for (let i = 1; i < pts.length; i++) {
        s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
        const k = amp * Math.min(1, i / 4) * (i === pts.length - 1 ? 0.4 : 1);
        for (let c = 0; c < 3; c++) {
          pts[i][c] += k * ((vn2(s * 1.1, c * 7.3, seed) - 0.5) * 2 + (vn2(s * 3.4, c * 3.1, seed + 9) - 0.5) * 0.8);
        }
      }
      return pts;
    };

    const splinterEnd = (lr, sides, axis, r, s, tall, seed, thin = 0.1) => {
      const RR = FX.rng(seed * 733 + Math.round(tall * 97));
      let mx = 0, my = 0, mz = 0;
      for (let j = 0; j < sides; j++) { mx += P[(lr + j) * 3]; my += P[(lr + j) * 3 + 1]; mz += P[(lr + j) * 3 + 2]; }
      mx /= sides; my /= sides; mz /= sides;
      const at3 = (k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]];
      const add = (p, len, rad, j = 0) => {
        P.push(p[0], p[1], p[2]);
        E.push(E[(lr + j) * 4], E[(lr + j) * 4 + 1], len, rad);
        return P.length / 3 - 1;
      };
      const snapped = tall >= 1.5;
      const up = v3.norm(v3.sub([1, 0, 0.35], v3.scale(axis, v3.dot([1, 0, 0.35], axis))));
      const side = [];
      const rim = [];
      for (let j = 0; j < sides; j++) {
        const p = at3(lr + j);
        const lean = v3.dot(v3.norm([p[0] - mx, p[1] - my, p[2] - mz]), up);
        side.push(lean);
        const h = r * (0.05 + 0.6 * Math.pow(RR(), 2) + (snapped ? 1.5 * Math.pow(sat(0.5 + 0.5 * lean), 2) : 0));
        rim.push([p[0] + axis[0] * h, p[1] + axis[1] * h, p[2] + axis[2] * h]);
      }
      const rimAt = P.length / 3;
      rim.forEach((p, j) => { P.push(p[0], p[1], p[2]); E.push(E[(lr + j) * 4], E[(lr + j) * 4 + 1], s + r * 0.3, Math.max(r * 0.4, thin)); });
      for (let j = 0; j < sides; j++) {
        const a = lr + j, b = lr + ((j + 1) % sides), c = rimAt + j, d = rimAt + ((j + 1) % sides);
        I.push(a, b, c, b, d, c);
      }
      const heart = add([mx - axis[0] * r * 0.35, my - axis[1] * r * 0.35, mz - axis[2] * r * 0.35], s, Math.max(r * 0.5, thin));
      for (let j = 0; j < sides; j++) I.push(rimAt + j, rimAt + ((j + 1) % sides), heart);
      const blades = Math.max(4, Math.round(sides * 0.5));
      let main = 0;
      for (let j = 1; j < sides; j++) if (side[j] > side[main]) main = j;
      if (!snapped) main = Math.floor(RR() * sides);
      main = (main + sides - 1) % sides;
      for (let bi = 0; bi < blades; bi++) {
        const j = bi === 0 ? main : Math.floor(RR() * sides);
        const span = bi === 0 ? 3 : 1;
        const climb = sat(0.5 + 0.5 * side[(j + 1) % sides]);
        const h = r * (snapped ? (bi === 0 ? tall : 0.3 + 1.5 * climb * climb * RR()) : 0.15 + tall * RR()) * (0.85 + 0.3 * RR());
        const A = rim[j], B = rim[(j + span) % sides], M = rim[(j + Math.ceil(span / 2)) % sides];
        const lean = (RR() - 0.35) * 0.3, u = 0.2 + 0.6 * RR();
        const apex = [
          lerp(A[0], B[0], u) + axis[0] * h + (M[0] - mx) * lean,
          lerp(A[1], B[1], u) + axis[1] * h,
          lerp(A[2], B[2], u) + axis[2] * h + (M[2] - mz) * lean,
        ];
        const notch = [lerp(M[0], apex[0], 0.45) + (M[0] - mx) * 0.3, lerp(M[1], apex[1], 0.45), lerp(M[2], apex[2], 0.45) + (M[2] - mz) * 0.3];
        const foot = [lerp(M[0], mx, 0.6), M[1], lerp(M[2], mz, 0.6)];
        const w = Math.max(r * 0.35, thin);
        const j1 = (j + span) % sides;
        const va = add(A, s, w, j), vb = add(B, s, w, j1), vn = add(notch, s + h * 0.45, w, j1), vt = add(apex, s + h, w, j), vf = add(foot, s, w, j);
        I.push(va, vn, vt, va, vb, vn, vb, vt, vn);
        I.push(vf, va, vt, vb, vf, vt, va, vf, vb);
      }
    };

    const raw = [];
    const upShard = [];
    let breakTop = null;
    const shatterEnd = (lr, sides, axis, r, s, seed, pts) => {
      const RR = FX.rng(seed * 997 + 5);
      let m = [0, 0, 0];
      for (let j = 0; j < sides; j++) m = [m[0] + P[(lr + j) * 3] / sides, m[1] + P[(lr + j) * 3 + 1] / sides, m[2] + P[(lr + j) * 3 + 2] / sides];
      const at3 = (k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]];
      const vert = (p, j, len, w, inner) => {
        const e = (lr + ((j % sides) + sides) % sides) * 4;
        P.push(p[0], p[1], p[2]);
        E.push(E[e], E[e + 1], len, w);
        const v = P.length / 3 - 1;
        if (inner) raw.push(v);
        return v;
      };
      const radialOf = (p) => v3.norm(v3.sub(v3.sub(p, m), v3.scale(axis, v3.dot(v3.sub(p, m), axis))));
      const hi = v3.norm(v3.sub([0.75, 0, -0.66], v3.scale(axis, v3.dot([0.75, 0, -0.66], axis))));
      const rimH = [], lean = [];
      for (let j = 0; j < sides; j++) {
        lean.push(v3.dot(radialOf(at3(lr + j)), hi));
        const up = sat(0.5 + 0.5 * lean[j]);
        rimH.push(r * (0.1 + 0.85 * up * up * up + 0.6 * Math.pow(RR(), 3)));
      }
      const rim = rimH.map((h, j) => v3.add(at3(lr + j), v3.scale(axis, h)));
      {
        const top = rim.reduce((a, p) => (p[1] > a[1] ? p : a), rim[0]);
        breakTop = v3.lerp(top, v3.add(m, v3.scale(axis, r * 0.9)), 0.3);
      }
      const rimAt = [];
      for (let j = 0; j < sides; j++) rimAt.push(vert(rim[j], j, s + rimH[j], Math.max(r * 0.4, 0.1), false));
      for (let j = 0; j < sides; j++) {
        const j1 = (j + 1) % sides;
        I.push(lr + j, lr + j1, rimAt[j], lr + j1, rimAt[j1], rimAt[j]);
      }
      const inner = rim.map((p, j) => v3.add(v3.lerp(p, v3.add(m, v3.scale(axis, rimH[j] * 0.35)), 0.55), v3.scale(axis, r * 0.45 * (RR() - 0.6))));
      const heart = v3.add(m, v3.scale(axis, r * 0.2));
      const fr = [], fi = [], fh = vert(heart, 0, s - r * 0.2, 0.12, true);
      for (let j = 0; j < sides; j++) {
        fr.push(vert(rim[j], j, s + rimH[j], 0.12, true));
        fi.push(vert(inner[j], j, s + rimH[j] * 0.5, 0.12, true));
      }
      for (let j = 0; j < sides; j++) {
        const j1 = (j + 1) % sides;
        I.push(fr[j], fr[j1], fi[j], fr[j1], fi[j1], fi[j], fi[j], fi[j1], fh);
      }
      const blade = (A, B, F, apex, j, span, levels, jag, opened = false, long = false) => {
        const faces = [[A, B, opened], [B, F, true], [F, A, true]];
        const ring = [];
        for (let k = 0; k <= levels; k++) {
          const u = k / (levels + 1);
          ring.push([A, B, F].map((q, c) => {
            const p = v3.lerp(q, apex, Math.pow(u, 1.15) * (c === 2 ? 1.04 : 1));
            const kick = k > 0 ? jag * (1 - u) : 0;
            return [p[0] + kick * (RR() - 0.5), p[1] + kick * (RR() - 0.5) * 1.6, p[2] + kick * (RR() - 0.5)];
          }));
        }
        const idx = [A, B, F];
        faces.forEach(([p0, p1, torn]) => {
          const c0 = idx.indexOf(p0), c1 = idx.indexOf(p1);
          const n = v3.cross(v3.sub(p1, p0), v3.sub(apex, p0)), mid = v3.scale(v3.add(v3.add(p0, p1), apex), 1 / 3);
          const out = v3.sub(mid, v3.scale(v3.add(v3.add(A, B), F), 1 / 3));
          const flip = v3.dot(n, out) < 0;
          const [a, b] = flip ? [c1, c0] : [c0, c1];
          const h = Math.hypot(apex[0] - p0[0], apex[1] - p0[1], apex[2] - p0[2]);
          let prev = null;
          for (let k = 0; k <= levels; k++) {
            const u = k / (levels + 1);
            const va = vert(ring[k][a], j + (a === 1 ? span : 0), s + h * u, Math.max(r * 0.28, 0.075), torn);
            const vb = vert(ring[k][b], j + (b === 1 ? span : 0), s + h * u, Math.max(r * 0.28, 0.075), torn);
            if (long) upShard.push([va, u], [vb, u]);
            if (prev) I.push(prev[0], prev[1], va, prev[1], vb, va);
            prev = [va, vb];
          }
          const tipV = vert(apex, j, s + h, Math.max(r * 0.28, 0.075), torn);
          if (long) upShard.push([tipV, 1]);
          I.push(prev[0], prev[1], tipV);
        });
      };
      let main = 0;
      for (let j = 1; j < sides; j++) if (lean[j] > lean[main]) main = j;
      const splinter = (at_, span, tall, out, bend, levels, opened = false, long = false) => {
        const j = ((at_ % sides) + sides) % sides;
        const A = rim[j], B = rim[(j + span) % sides];
        const mid = v3.scale(v3.add(A, B), 0.5);
        const F = v3.lerp(rim[(j + 1) % sides], v3.add(m, v3.scale(axis, rimH[(j + 1) % sides] * 0.6)), 0.55);
        const rad = radialOf(mid), side = v3.cross(axis, rad);
        const apex = v3.add(v3.add(v3.lerp(A, B, 0.3 + 0.4 * RR()), v3.scale(axis, tall)), v3.add(v3.scale(rad, out), v3.scale(side, bend)));
        blade(A, B, F, apex, j, span, levels, r * 0.36, opened, long);
      };
      splinter(main - 1, 2, r * 4.6, r * 0.9, r * 0.35, 5, true, true);
      splinter(main + 1, 2, r * 1.5, r * 0.45, -r * 0.15, 3, true);
      splinter(main + Math.round(sides * 0.5), 2, r * 0.6, r * 0.5, -r * 0.3, 2, true);
      splinter(main + 3, 1, r * 0.3, r * 0.1, r * 0.15, 1);
      splinter(main + Math.round(sides * 0.5) + 3, 1, r * 1.05, r * 0.15, r * 0.35, 2, true);
      splinter(main - 4, 1, r * 0.45, -r * 0.1, r * 0.1, 1);
      splinter(main + Math.round(sides * 0.5) - 2, 1, r * 0.4, r * 0.3, -r * 0.1, 1);
      let acc = 0, k = pts.length - 1;
      while (k > 1 && acc < r * 4.0) { acc += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]); k--; }
      const at = [pts[k][0], pts[k][1], pts[k][2]], rk = pts[k][3];
      const away = v3.norm(v3.sub(v3.scale(hi, -1), v3.scale(axis, -v3.dot(hi, axis))));
      const tang = v3.norm(v3.cross(axis, away));
      const c = v3.add(at, v3.scale(away, rk * 0.92));
      const A = v3.add(c, v3.scale(tang, rk * 0.35)), B = v3.add(c, v3.scale(tang, -rk * 0.3)), F = v3.add(at, v3.scale(away, rk * 0.55));
      blade(A, B, F, v3.add(c, [away[0] * r * 1.1, -r * 3.0, away[2] * r * 1.1 + r * 0.3]), main + Math.round(sides * 0.5), 1, 4, r * 0.22);
    };

    const rootAng = [0.3, 1.35, 2.3, 3.4, 4.4, 5.5];
    const tube = (pts, sides, { twist = 0.35, ridge = 0.16, broken = false, seed = 1, tall = 2, stiff = false, flare = 0, squash = 1, shatter = false, grain = 2.6, plates = 0, along = 0.45, knots = 0.45 } = {}) => {
      const start = P.length / 3;
      let n0 = null, s = 0;
      const rings = pts.length;
      let tEnd = [0, 1, 0];
      for (let i = 0; i < rings; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(rings - 1, i + 1)];
        const t = v3.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
        if (!n0) n0 = v3.norm(v3.cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
        n0 = v3.norm(v3.sub(n0, v3.scale(t, v3.dot(n0, t))));
        const bn = v3.cross(t, n0);
        if (i > 0) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
        const r = pts[i][3];
        for (let j = 0; j < sides; j++) {
          const ang = (j / sides) * TAU, tw = ang + s * twist;
          const fur = 1 - Math.abs(vn3(Math.cos(tw) * grain + 5, Math.sin(tw) * grain + 5, s * along, seed) * 2 - 1);
          const knot = vn3(Math.cos(ang) * 1.6 + 9, Math.sin(ang) * 1.6 + 9, s * 1.3, seed + 3) - 0.5;
          let rr = r * (1 + ridge * (0.55 - fur * fur) * 2.2 + knot * knots * sat(r * 2.5));
          if (plates) rr *= 1 + plates * (smoothstep(0.38, 0.62, vn3(Math.cos(ang) * 3.4 + 2, Math.sin(ang) * 3.4 + 2, s * 2.4, seed + 9)) - 0.5) * sat(r * 2.5);
          const dx = n0[0] * Math.cos(ang) + bn[0] * Math.sin(ang), dy = n0[1] * Math.cos(ang) + bn[1] * Math.sin(ang), dz = n0[2] * Math.cos(ang) + bn[2] * Math.sin(ang);
          if (flare) {
            const up = Math.max(pts[i][1] - base[1] - 0.25, 0), wa = Math.atan2(dz, dx);
            let lobe = 0;
            for (const a of rootAng) lobe = Math.max(lobe, Math.pow(Math.max(0, Math.cos(wa - a)), 12));
            rr *= 1 + flare * Math.exp(-up / 0.42) * (0.25 + lobe);
          }
          P.push(pts[i][0] + dx * rr, pts[i][1] + dy * rr * squash, pts[i][2] + dz * rr);
          E.push(Math.cos(tw), Math.sin(tw), s + seed * 3.7, stiff ? Math.max(r, 0.25) : r);
        }
        tEnd = t;
      }
      for (let i = 0; i < rings - 1; i++) {
        for (let j = 0; j < sides; j++) {
          const a = start + i * sides + j, b = start + i * sides + ((j + 1) % sides), c = a + sides, d = b + sides;
          I.push(a, b, c, b, d, c);
        }
      }
      const last = pts[rings - 1], r = last[3], lr = start + (rings - 1) * sides;
      if (broken) {
        if (shatter) shatterEnd(lr, sides, tEnd, r, s, seed, pts);
        else splinterEnd(lr, sides, tEnd, r, s, tall, seed, stiff ? 0.25 : 0.1);
        return [last[0], last[1], last[2], r];
      }
      const c = P.length / 3;
      const end = [last[0] + tEnd[0] * r * 2, last[1] + tEnd[1] * r * 2, last[2] + tEnd[2] * r * 2];
      P.push(end[0], end[1], end[2]);
      E.push(1, 0, s, stiff ? 0.25 : r * 0.5);
      for (let j = 0; j < sides; j++) I.push(lr + j, lr + ((j + 1) % sides), c);
      return [end[0], end[1], end[2], r * 0.5];
    };

    const addCaps = (ctrl) => {
      for (let i = 0; i < ctrl.length - 1; i++) {
        const a = at(ctrl[i]), b = at(ctrl[i + 1]);
        caps.push([a.slice(0, 3), b.slice(0, 3), (a[3] + b[3]) * 0.5]);
      }
    };

    const shoots = [];
    const sprout = (pts, level, from, spacing, lenK, upTo = 1) => {
      let acc = 0, side = R() < 0.5 ? 1 : -1;
      let total = 0;
      for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      let s = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
        s += d;
        acc += d;
        const u = s / total;
        if (u < from || u > upTo || acc < spacing) continue;
        acc = R() * spacing * 0.5;
        const t = v3.norm([pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1], pts[i + 1][2] - pts[i - 1][2]]);
        let perp = v3.norm(v3.cross(t, v3.norm([R() - 0.5, R() - 0.5, R() - 0.5])));
        side = -side;
        if (perp[0] * side < 0 && Math.abs(t[1]) > 0.6) perp = v3.scale(perp, -1);
        const dir = v3.norm([t[0] * 0.55 + perp[0] * 0.9, t[1] * 0.4 + perp[1] * 0.7 + 0.42, t[2] * 0.55 + perp[2] * 0.75]);
        const len = lenK * SC * (0.45 + 0.8 * R()) * (1.15 - 0.6 * u);
        const r0 = Math.min(pts[i][3] * 0.72, level === 1 ? 0.13 : 0.05);
        const c = [pts[i].slice()];
        c[0][3] = r0;
        let p = [pts[i][0], pts[i][1], pts[i][2]], dv = dir;
        const nseg = level === 1 ? 4 : 3;
        for (let k = 1; k <= nseg; k++) {
          dv = v3.norm([dv[0] + (R() - 0.5) * 0.9, dv[1] + (R() - 0.45) * 0.8, dv[2] + (R() - 0.5) * 0.9]);
          p = v3.add(p, v3.scale(dv, len / nseg));
          c.push([p[0], p[1], p[2], lerp(r0, 0.01, Math.pow(k / nseg, 0.8))]);
        }
        const sp = gnarl(spline(c, level === 1 ? 0.16 : 0.12), level === 1 ? 0.09 : 0.05, 100 + i + level * 37 + Math.floor(R() * 999));
        tube(sp, level === 1 ? 6 : 4, { ridge: 0.08, seed: 2 + level, broken: level === 1 && R() < 0.25, tall: 1.6 });
        shoots.push([sp, level]);
        if (level === 1) sprout(sp, 2, 0.25, 0.34, 0.75);
      }
    };

    const trunk = [[0, -0.6, 0.0, 1.25], [0.05, 0.5, 0.05, 0.92], [0.22, 1.7, 0.08, 0.74], [-0.18, 3.3, 0.14, 0.66], [-0.02, 4.9, 0.0, 0.6], [0.36, 6.3, -0.05, 0.52]];
    addCaps(trunk);
    trunkSp = gnarl(spline(trunk.map(at), 0.18), 0.07, 5);
    for (let pass = 0; pass < 6; pass++) for (let i = 1; i < trunkSp.length - 1; i++) for (let c = 0; c < 3; c++) trunkSp[i][c] = 0.5 * trunkSp[i][c] + 0.25 * (trunkSp[i - 1][c] + trunkSp[i + 1][c]);
    tube(trunkSp, 36, { twist: 0.04, ridge: 0.095, seed: 5, flare: 0.55, grain: 5.2, plates: 0.11, along: 0.6, knots: 0.1 });
    const marked = [[0, P.length / 3]];

    const limbs = [
      { c: [[0.36, 6.0, -0.05, 0.48], [0.1, 7.7, 0.15, 0.42], [0.55, 9.2, 0.1, 0.37], [0.3, 10.7, 0.0, 0.33], [0.44, 11.7, -0.1, 0.3]], broken: true, shoots: 0.3, upTo: 0.58, len: 2.3 },
      { c: [[0.15, 5.6, 0.0, 0.34], [-1.25, 6.9, -0.4, 0.27], [-2.15, 8.8, -0.2, 0.2], [-1.95, 10.1, 0.3, 0.13], [-3.0, 11.3, 0.2, 0.03]], shoots: 0.3, len: 2.4 },
      { c: [[0.0, 4.6, 0.0, 0.36], [1.55, 5.65, 0.35, 0.27], [3.3, 5.95, 0.2, 0.21], [4.45, 7.25, -0.2, 0.15], [6.3, 7.5, 0.0, 0.08], [7.4, 8.4, 0.2, 0.025]], shoots: 0.28, len: 2.2 },
      { c: [[-0.15, 3.3, 0.05, 0.32], [-1.75, 4.25, 0.4, 0.23], [-3.45, 4.35, 0.2, 0.17], [-4.45, 5.6, 0.0, 0.1], [-6.1, 5.9, 0.3, 0.03]], shoots: 0.3, len: 1.9 },
      { c: [[0.3, 6.1, -0.1, 0.3], [1.5, 7.3, -0.8, 0.22], [2.1, 9.0, -1.2, 0.15], [3.5, 9.55, -1.0, 0.09], [4.1, 10.9, -1.4, 0.025]], shoots: 0.3, len: 2.0 },
      { c: [[-0.1, 5.3, 0.2, 0.22], [-0.65, 6.7, 1.3, 0.14], [-0.2, 7.9, 2.1, 0.08], [-0.75, 8.8, 2.6, 0.02]], shoots: 0.35, len: 1.4 },
    ];
    limbs.forEach((L, li) => {
      addCaps(L.c);
      const sp = gnarl(spline(L.c.map(at), 0.18), li === 0 ? 0.07 : 0.1, 40 + li);
      if (li === 0) strikeSp = sp;
      const v0 = P.length / 3;
      const end = tube(sp, li === 0 ? 14 : 11, { twist: li === 0 ? 0.08 : 0.22, ridge: 0.13, seed: 11 + li, broken: !!L.broken, tall: 2.3, shatter: li === 0, along: 0.9, knots: 0.3 });
      if (li === 0) {
        marked.push([v0, P.length / 3]);
        strikeTop = breakTop;
      }
      sprout(sp, 1, L.shoots, 0.68, L.len, L.upTo ?? 1);
      if (!L.broken) shoots.push([sp, 0]);
      tips.push(end);
    });
    {
      const TR = FX.rng(40817);
      const twig = (from, dir, len, r0, depth) => {
        const n = len > 0.7 ? 6 : len > 0.35 ? 5 : 4, c = [[from[0], from[1], from[2], r0]];
        const bend = [(TR() - 0.5) * 0.3, (TR() - 0.62) * 0.34, (TR() - 0.5) * 0.3];
        let p = from, d = dir;
        for (let k = 1; k <= n; k++) {
          d = v3.norm([d[0] + bend[0] + (TR() - 0.5) * 0.24, d[1] + bend[1] + (TR() - 0.5) * 0.2, d[2] + bend[2] + (TR() - 0.5) * 0.24]);
          p = v3.add(p, v3.scale(d, (len / n) * (0.75 + 0.5 * TR())));
          c.push([p[0], p[1], p[2], lerp(r0, 0.0016, Math.pow(k / n, 0.7))]);
        }
        tube(c, 3, { ridge: 0, twist: 0, seed: 3 + depth, knots: 0 });
        if (depth >= 2 || len < 0.2) return;
        for (let k = 1; k < n; k++) {
          if (TR() < 0.36) continue;
          const t = v3.norm(v3.sub(c[k + 1], c[k - 1])), side = v3.norm(v3.cross(t, v3.norm([TR() - 0.5, TR() - 0.5, TR() - 0.5])));
          twig(c[k], v3.norm(v3.add(v3.scale(t, 0.85), v3.scale(side, 0.55))), len * (0.36 + 0.36 * TR()) * (1.15 - 0.5 * (k / n)), c[k][3] * 0.7, depth + 1);
        }
      };
      for (const [pts, level] of shoots) {
        const end = pts.length - 1, reach = [1.15, 0.95, 0.68][level], gap = [0.46, 0.4, 0.34][level];
        let acc = gap * TR();
        for (let i = Math.max(1, Math.floor(end * [0.5, 0.3, 0.25][level])); i < end; i++) {
          acc += v3.len(v3.sub(pts[i], pts[i - 1]));
          if (acc < gap) continue;
          acc = gap * 0.5 * TR();
          const t = v3.norm(v3.sub(pts[i + 1], pts[i - 1])), side = v3.norm(v3.cross(t, v3.norm([TR() - 0.5, TR() - 0.5, TR() - 0.5])));
          const u = i / end;
          twig(pts[i].slice(0, 3), v3.norm([t[0] * 0.95 + side[0] * 0.8, t[1] * 0.85 + side[1] * 0.8 + 0.22, t[2] * 0.95 + side[2] * 0.8]), reach * (0.4 + 0.8 * TR()) * (1.1 - 0.4 * u), Math.min(pts[i][3] * 0.5, 0.0125), 0);
        }
        const t = v3.norm(v3.sub(pts[end], pts[end - 1])), n = level === 2 ? 2 : 3;
        for (let k = 0; k < n; k++) {
          const a = v3.norm(v3.cross(t, v3.norm([TR() - 0.5, TR() - 0.5, TR() - 0.5])));
          twig(pts[end].slice(0, 3), v3.norm(v3.add(t, v3.scale(a, k === 0 ? 0.1 : 0.42))), reach * (k === 0 ? 1.1 : 0.75) * (0.7 + 0.5 * TR()), Math.min(pts[end][3] * 0.9, 0.0095), 0);
        }
      }
    }
    for (const c of [[[0.12, 2.3, 0.14, 0.17], [0.55, 2.85, 0.4, 0.09], [0.72, 3.35, 0.46, 0.055]], [[-0.12, 4.4, -0.22, 0.22], [-0.5, 4.75, -0.55, 0.18], [-0.66, 4.98, -0.7, 0.16]]]) {
      tube(gnarl(spline(c.map(at), 0.14), 0.04, 77), 9, { ridge: 0.22, seed: 23, broken: true, tall: 0.6 });
    }
    rootAng.forEach((a, k) => {
      const c = [[base[0], base[1] + 0.85, base[2], 0.5]];
      let x = base[0], z = base[2];
      for (let j = 1; j <= 5; j++) {
        const rr = 0.45 + j * (0.52 + 0.2 * R()), an = a + (R() - 0.5) * 0.32 * j;
        x = base[0] + Math.cos(an) * rr;
        z = base[2] + Math.sin(an) * rr;
        const back = Math.sin(a) < -0.5;
        const rad = [0, 0.46, 0.31, 0.21, 0.12, 0.045][j] * (back ? [1, 0.9, 0.7, 0.55, 0.4, 0.4][j] : 1);
        const arch = [0, 0.2, 0.19, 0.1, 0.06, -0.1][j] * (0.6 + 0.8 * R());
        c.push([x, ground(x, z) - rad * (back ? 0.7 : 0.3) + (back ? Math.min(arch, 0) : arch), z, rad]);
      }
      tube(gnarl(spline(c, 0.18), 0.07, 200 + k), 9, { ridge: 0.2, seed: 31 + k, stiff: true });
      const m = c[2], an = a + (k % 2 ? 0.9 : -0.9), thin = Math.sin(a) < -0.5 ? 0.65 : 1;
      const x1 = m[0] + Math.cos(an) * 0.7, z1 = m[2] + Math.sin(an) * 0.7, x2 = x1 + Math.cos(an) * 0.6, z2 = z1 + Math.sin(an) * 0.6;
      tube(gnarl(spline([[m[0], m[1], m[2], 0.16 * thin], [x1, ground(x1, z1) + (thin < 1 ? -0.04 : 0.02), z1, 0.09 * thin], [x2, ground(x2, z2) - 0.12, z2, 0.04 * thin]], 0.16), 0.05, 260 + k), 6, { ridge: 0.14, seed: 41 + k, stiff: true });
    });

    const RR = FX.rng(9127);
    const clearOf = (x, z) => ROCKS.every((q) => Math.hypot(x - q.pos[0], z - q.pos[1]) > q.scale * 0.55);
    const lie = (x, z, r) => ground(x, z) + r * 0.45 - 0.03;
    const FALLEN = [[-14.4, 3.0, 2.8, 0.45, 0.15], [-9.2, 3.1, 2.0, 2.3, 0.1], [-13.9, -1.9, 2.3, 1.2, 0.12], [-10.4, -2.6, 1.5, -0.3, 0.07],
      [-16.0, 0.9, 1.3, 2.9, 0.06], [-8.4, -0.8, 3.1, -0.9, 0.16], [-11.4, 4.5, 1.2, 0.9, 0.05], [-7.0, 3.5, 1.7, 1.9, 0.09],
      [-17.2, 3.4, 1.9, -0.5, 0.1], [-3.3, 3.2, 1.0, 1.4, 0.05]];
    FALLEN.forEach(([x, z, len, yaw, r], k) => {
      if (!clearOf(x, z)) return;
      const c = [];
      for (let j = 0; j <= 4; j++) {
        const u = j / 4 - 0.5, side = (RR() - 0.5) * 0.35;
        const px = x + Math.cos(yaw) * len * u - Math.sin(yaw) * side, pz = z + Math.sin(yaw) * len * u + Math.cos(yaw) * side;
        const rad = r * (1 - 0.7 * (j / 4));
        c.push([px, lie(px, pz, rad) + (j === 2 ? r * 0.4 : 0), pz, rad]);
      }
      const sp = gnarl(spline(c, 0.16), 0.06, 500 + k);
      tube(sp, r > 0.11 ? 10 : 7, { ridge: 0.2, seed: 51 + k, broken: r > 0.08, tall: 0.9, stiff: true });
      for (let b = 0; b < (r > 0.09 ? 2 : 1); b++) {
        const q = sp[Math.floor((0.2 + 0.6 * RR()) * (sp.length - 1))], a = yaw + (RR() < 0.5 ? 1.4 : -1.4) + (RR() - 0.5) * 0.8;
        const l = 0.25 + 0.5 * RR();
        tube([[q[0], q[1], q[2], q[3] * 0.55], [q[0] + Math.cos(a) * l * 0.5, q[1] + l * (0.1 + 0.4 * RR()), q[2] + Math.sin(a) * l * 0.5, q[3] * 0.4],
          [q[0] + Math.cos(a) * l, q[1] + l * (0.15 + 0.5 * RR()), q[2] + Math.sin(a) * l, q[3] * 0.25]], 5, { seed: 71 + k, broken: true, tall: 0.7, stiff: true });
      }
    });
    for (let k = 0; k < 24; k++) {
      const a = RR() * TAU, d = 0.9 + 3.6 * Math.pow(RR(), 1.5), x = TREE.x + Math.cos(a) * d, z = TREE.z + Math.sin(a) * d;
      if (!clearOf(x, z)) continue;
      const yaw = RR() * TAU, l = 0.22 + 0.4 * RR(), r = 0.055 + 0.08 * RR();
      const c = [-0.5, 0, 0.5].map((u) => {
        const px = x + Math.cos(yaw) * l * u, pz = z + Math.sin(yaw) * l * u;
        return [px, ground(px, pz) + 0.015 + 0.04 * RR(), pz, r * (u === 0 ? 1 : 0.6)];
      });
      tube(c, 7, { ridge: 0.3, seed: 91 + k, broken: true, tall: 0.35, stiff: true, squash: 0.22 });
    }

    const N = new Float32Array(P.length);
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; }
    }
    for (let i = 0; i < N.length; i += 3) {
      const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
      N[i] /= l; N[i + 1] /= l; N[i + 2] /= l;
    }
    const mark = new Float32Array(P.length / 3);
    for (const [a, b] of marked) mark.fill(1, a, b);
    for (const v of raw) mark[v] = 1.5;
    for (const [v, u] of upShard) mark[v] = 1.5 + u;
    const crotch = at([0.28, 6.25, 0.45, 0]);
    const spine = [...strikeSp.slice().reverse(), ...trunkSp.slice().reverse()].filter((q) => q[1] > base[1] + 0.3);
    return {
      positions: new Float32Array(P), normals: N, extra: new Float32Array(E), mark, indices: new Uint32Array(I),
      caps: caps.slice(0, 24), tip: [strikeTop[0], strikeTop[1] + 0.02, strikeTop[2]], crotch: crotch.slice(0, 3), tips, base, spine,
    };
  }

  function buildBolt({ seed, trunk, forks = [], rough = 0.2, minLen, branchGap, radius, randomLen, coarseAbove = 1e9, fineBelow = 0, screen = null,
    maxLevel = 2, gapAt = null, br = [1, 0.11, 0.04], rad = [1, 0.45, 0.3] }) {
    const R = FX.rng(seed);
    const segs = [];
    let branches = 0;
    const drawn = [];
    const rndDir = () => {
      const z = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - z * z);
      return [s * Math.cos(a), z, s * Math.sin(a)];
    };
    const mpd = (a, b, ro, ml, out) => {
      const d = v3.sub(b, a), L = v3.len(d);
      if (L < ml * (Math.min(a[1], b[1]) > coarseAbove ? 4.5 : 1)) { out.push(b); return; }
      const dh = v3.scale(d, 1 / L);
      let r = rndDir();
      r = v3.norm(v3.sub(r, v3.scale(dh, v3.dot(r, dh))));
      const split = 0.5 + (R() - 0.5) * 0.46, q = R(), w = R(), e = R();
      const m = v3.add(v3.lerp(a, b, split), v3.scale(r, L * ro * (0.14 + 1.5 * q * q * (0.4 + 0.6 * w) + 0.3 * e)));
      mpd(a, m, ro, ml, out);
      mpd(m, b, ro, ml, out);
    };
    const path = (ctrl, ro, ml) => {
      const out = [ctrl[0]];
      for (let i = 0; i < ctrl.length - 1; i++) mpd(ctrl[i], ctrl[i + 1], ro, ml, out);
      return out;
    };
    const arcsOf = (pts, base) => {
      const a = [base];
      for (let i = 1; i < pts.length; i++) a.push(a[i - 1] + v3.len(v3.sub(pts[i], pts[i - 1])));
      return a;
    };
    const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const boxOf = (s) => {
      const bb = [1e9, 1e9, -1e9, -1e9];
      for (const p of s) {
        if (!p) continue;
        bb[0] = Math.min(bb[0], p[0]); bb[1] = Math.min(bb[1], p[1]); bb[2] = Math.max(bb[2], p[0]); bb[3] = Math.max(bb[3], p[1]);
      }
      return bb;
    };
    const take = (s) => drawn.push({ s, bb: boxOf(s) });
    const crosses = (s) => {
      const bb = boxOf(s);
      for (const d of drawn) {
        if (bb[0] > d.bb[2] || bb[2] < d.bb[0] || bb[1] > d.bb[3] || bb[3] < d.bb[1]) continue;
        for (let i = 3; i < s.length; i++) {
          const a = s[i - 1], b = s[i];
          if (!a || !b) continue;
          for (let j = 1; j < d.s.length; j++) {
            const c = d.s[j - 1], e = d.s[j];
            if (c && e && side(a, b, c) * side(a, b, e) < 0 && side(c, e, a) * side(c, e, b) < 0) return true;
          }
        }
      }
      return false;
    };
    const knotted = (s) => {
      for (let i = 3; i < s.length; i++) {
        const a = s[i - 1], b = s[i];
        if (!a || !b) continue;
        for (let j = 1; j < i - 1; j++) {
          const c = s[j - 1], e = s[j];
          if (c && e && side(a, b, c) * side(a, b, e) < 0 && side(c, e, a) * side(c, e, b) < 0) return true;
        }
      }
      return false;
    };
    const addSegs = (pts, arcs, level, root, id) => {
      const n = pts.length - 1;
      const taper = (u) => Math.pow(Math.max(1 - u, 0), 0.8);
      for (let i = 0; i < n; i++) {
        const u0 = i / n, u1 = (i + 1) / n;
        const wob = (arc) => 0.34 + 0.95 * vn2(arc * 0.8, 1, seed) + 0.45 * vn2(arc * 3.3, 2, seed);
        segs.push({
          a: pts[i], b: pts[i + 1], level, arc0: arcs[i], arc1: arcs[i + 1], root, id, u0, u1,
          ra: radius * rad[level] * (level === 0 ? wob(arcs[i]) : 0.15 + 0.85 * taper(u0)),
          rb: radius * rad[level] * (level === 0 ? wob(arcs[i + 1]) : 0.15 + 0.85 * taper(u1)),
          bright: br[level] * (level === 0 ? 0.75 + 0.5 * vn2(arcs[i] * 0.55, 7, seed)
            : taper(u0 * 0.5 + u1 * 0.5) * (0.6 + 0.8 * vn2(arcs[i] * 0.9, 9, seed))),
          rnd: R(),
        });
      }
    };
    const grow = (from, aim, baseArc, level, ro, root, tries) => {
      for (let k = 0; k < tries; k++) {
        const to = aim(k);
        const L = v3.len(v3.sub(to, from));
        const mid = v3.add(v3.lerp(from, to, 0.5), v3.scale(rndDir(), L * 0.12));
        const pts = path([from, mid, to], ro, Math.max(minLen * (level >= 3 ? 0.7 : 1 + level * 0.1), L / 70));
        if (screen) {
          const s = pts.map(screen);
          if (level < 3 ? crosses(s) || (k < tries - 1 && knotted(s)) : knotted(s)) continue;
          take(s);
        }
        const arcs = arcsOf(pts, baseArc);
        addSegs(pts, arcs, level, root, ++branches);
        return { pts, arcs, level, len: L, root };
      }
      return null;
    };
    const spawn = ({ pts, arcs, level, len, root }, queue) => {
      let acc = R() * (level === 0 ? branchGap : Math.max(len / 5, minLen * 2));
      for (let i = 2; i < pts.length - 2; i++) {
        acc += arcs[i] - arcs[i - 1];
        const gap = level === 0 ? (gapAt ? gapAt(pts[i][1]) : branchGap) : Math.max(len / 5, minLen * (level >= 2 ? 1.6 : 2.6));
        if (acc < gap) continue;
        acc = R() * gap * 0.7;
        const t = v3.norm(v3.sub(pts[i + 2], pts[i - 2]));
        let L;
        if (level > 0) L = len * (0.18 + R() * 0.32);
        else if (gapAt && R() < 0.55) L = 1.2 + 4.2 * R();
        else L = randomLen * (0.25 + R() * R());
        if (L < minLen * (level >= 2 ? 1.2 : 2.4)) continue;
        const aim = () => {
          let perp = rndDir();
          perp = v3.norm(v3.sub(perp, v3.scale(t, v3.dot(perp, t))));
          const ang = 0.3 + R() * 0.5;
          const dir = v3.add(v3.scale(t, Math.cos(ang)), v3.scale(perp, Math.sin(ang)));
          return v3.add(pts[i], v3.scale(v3.norm([dir[0], dir[1] - 0.3, dir[2] * 0.6]), L));
        };
        const g = grow(pts[i], aim, arcs[i], level + 1, rough * (level === 0 ? 1.05 : 0.8), level === 0 ? pts[i][1] : root, screen ? 5 : 1);
        if (g && g.level < maxLevel) queue.push(g);
      }
    };

    let tr = path(trunk, rough, minLen);
    if (fineBelow > 0) {
      const out = [tr[0]];
      for (let i = 1; i < tr.length; i++) {
        const a = tr[i - 1], b = tr[i];
        if (Math.max(a[1], b[1]) < fineBelow) {
          const d = v3.sub(b, a), len = v3.len(d), dh = v3.scale(d, 1 / Math.max(len, 1e-5));
          let r = rndDir();
          r = v3.norm(v3.sub(r, v3.scale(dh, v3.dot(r, dh))));
          out.push(v3.add(v3.lerp(a, b, 0.3 + 0.4 * R()), v3.scale(r, len * rough * (0.15 + 0.5 * R()))));
        }
        out.push(b);
      }
      tr = out;
    }
    const arcs = arcsOf(tr, 0);
    const total = arcs[arcs.length - 1];
    if (screen) take(tr.map(screen));
    addSegs(tr, arcs, 0, 0, 0);
    const queue = [{ pts: tr, arcs, level: 0, len: total, root: 0 }];
    for (const fk of forks) {
      let best = 0, bd = 1e9;
      for (let i = 0; i < tr.length; i++) {
        const dd = v3.len(v3.sub(tr[i], fk.from));
        if (dd < bd) { bd = dd; best = i; }
      }
      const span = v3.len(v3.sub(fk.to, tr[best]));
      const g = grow(tr[best], (k) => (k ? v3.add(fk.to, v3.scale(rndDir(), span * 0.03 * k)) : fk.to), arcs[best], 1, rough * 1.1, tr[best][1], screen ? 12 : 1);
      if (g && g.level < maxLevel) queue.push(g);
    }
    for (let q = 0; q < queue.length && q < 600; q++) spawn(queue[q], queue);
    let maxArc = 0;
    for (const s of segs) maxArc = Math.max(maxArc, s.arc1);
    const trunkAt = (y) => {
      for (let i = tr.length - 1; i > 0; i--) if (tr[i][1] >= y) return tr[i];
      return tr[0];
    };
    const arcAtY = (y) => {
      for (let i = 0; i < tr.length; i++) if (tr[i][1] <= y) return arcs[i];
      return total;
    };
    return { segs, trunk: tr, arcs, total, maxArc, trunkAt, arcAtY };
  }

  const screenOf = (() => {
    const eye = [0.2, 4.45, 36.7], fwd = v3.norm(v3.sub([1.0, 8.9, 0], eye)), rt = v3.norm(v3.cross(fwd, [0, 1, 0])), up = v3.cross(rt, fwd);
    return (p) => {
      const d = v3.sub(p, eye), z = v3.dot(d, fwd);
      return z > 1 ? [v3.dot(d, rt) / z, v3.dot(d, up) / z] : null;
    };
  })();
  function nearBoltSpec(tip) {
    const off = (dx, y, dz) => [tip[0] + dx, y, tip[2] + dz];
    return {
      seed: 1217, radius: 0.1, screen: screenOf,
      br: [1, 0.088, 0.036, 0.018], rad: [1, 0.55, 0.38, 0.27], randomLen: 15,
      gapAt: (y) => (y < 36 ? 1.15 : y < 52 ? 3.0 : 11),
      trunk: [[2, 372, -200], [-18, 250, -112], [-2, 150, -56], [20, 84, -26], [15, 46, -10], off(16, 33.5, -3), off(12.4, 30.2, -1.4), off(8.6, 29.4, -0.4), off(5.6, 26.2, 0.8), off(2.0, 25.4, -0.2), off(1.5, 22.2, 0.5), tip],
      forks: [
        { from: off(12.4, 30.2, -1.4), to: [10, 15.5, -8] },
        { from: off(16, 33.5, -3), to: [27, 19, -17] },
        { from: off(8.6, 29.4, -0.4), to: [-24, 19.5, -6] },
        { from: off(5.6, 26.2, 0.8), to: [-3.6, 19.0, 2.2] },
        { from: off(12.4, 30.2, -1.4), to: [-30, 31, -8] },
      ],
    };
  }

  function buildDendrite({ seed, radius, screen, br, rad, randomLen, gapAt, trunk, forks }) {
    const R = FX.rng(seed);
    const rndUnit = () => {
      const z = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - z * z);
      return [s * Math.cos(a), z, s * Math.sin(a)];
    };
    const perpTo = (d) => {
      const r = rndUnit();
      return v3.norm(v3.sub(r, v3.scale(d, v3.dot(r, d))));
    };
    const split = (a, b, out, depth) => {
      const d = v3.sub(b, a), L = v3.len(d), low = Math.min(a[1], b[1]);
      if (L < (low > 62 ? 2.0 : low > 45 ? 0.45 : 0.17) || depth > 16) { out.push(b); return; }
      const dh = v3.scale(d, 1 / L), f = 0.28 + 0.44 * R();
      const m0 = v3.lerp(a, b, f);
      const stretch = 0.3 + 1.4 * vn2(m0[1] * 0.19, m0[0] * 0.23 + 7.0, seed);
      const q = R(), e = R();
      let k = (0.05 + 0.2 * q * q + (e < 0.08 ? 0.2 : 0)) * stretch * (L < 1.2 ? 0.75 : 1);
      k = Math.min(k, 0.85 * Math.min(f, 1 - f));
      const m = v3.add(m0, v3.scale(perpTo(dh), L * k));
      split(a, m, out, depth + 1);
      split(m, b, out, depth + 1);
    };
    let fine = [trunk[0]];
    for (let i = 1; i < trunk.length; i++) split(trunk[i - 1], trunk[i], fine, 0);
    const S0 = fine.map(screen);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < fine.length - 1; i++) {
        const a = S0[i - 1], b = S0[i], c = S0[i + 1];
        if (!a || !b || !c) continue;
        const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
        if ((ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) + 1e-12) < -0.25) {
          fine[i] = v3.lerp(fine[i], v3.lerp(fine[i - 1], fine[i + 1], 0.5), 0.65);
          S0[i] = screen(fine[i]);
        }
      }
    }
    const arcs = [0];
    for (let i = 1; i < fine.length; i++) arcs.push(arcs[i - 1] + v3.len(v3.sub(fine[i], fine[i - 1])));
    const total = arcs[arcs.length - 1];

    const CELL = 0.04, grid = new Map();
    const cells = (a, b, fn) => {
      const x0 = Math.floor(Math.min(a[0], b[0]) / CELL), x1 = Math.floor(Math.max(a[0], b[0]) / CELL);
      const y0 = Math.floor(Math.min(a[1], b[1]) / CELL), y1 = Math.floor(Math.max(a[1], b[1]) / CELL);
      for (let x = x0; x <= x1 && x - x0 < 40; x++) for (let y = y0; y <= y1 && y - y0 < 40; y++) if (fn(x * 4096 + y)) return true;
      return false;
    };
    const take = (a, b, owner) => {
      if (!a || !b) return;
      const s = [a, b, owner];
      cells(a, b, (key) => { (grid.get(key) || grid.set(key, []).get(key)).push(s); return false; });
    };
    const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const crosses = (a, b, self, parent) => cells(a, b, (key) => (grid.get(key) || []).some(([c, e, o]) =>
      o !== self && o !== parent && side(a, b, c) * side(a, b, e) < 0 && side(c, e, a) * side(c, e, b) < 0));
    for (let i = 1; i < fine.length; i++) take(screen(fine[i - 1]), screen(fine[i]), 0);

    const segs = [];
    const share = (id) => 0.5 + 1.2 * Math.pow(ihash(id, 3, seed), 2.0);
    for (let i = 0; i < fine.length - 1; i++) {
      const w = (arc) => 0.82 + 0.3 * vn2(arc * 0.11, 1, seed) + 0.08 * vn2(arc * 0.55, 3, seed);
      segs.push({
        a: fine[i], b: fine[i + 1], level: 0, arc0: arcs[i], arc1: arcs[i + 1], root: 0, id: 0, u0: i / fine.length, u1: (i + 1) / fine.length,
        ra: radius * w(arcs[i]), rb: radius * w(arcs[i + 1]), bright: 0.85 + 0.3 * vn2(arcs[i] * 0.16, 7, seed), rnd: R(),
      });
    }

    const tipS = screen(fine[fine.length - 1]);
    let ids = 0;
    const queue = [];
    const grow = ({ p0, h0, len, level, B, W, arc0, root, parent, aim = null }) => {
      const ds = level === 1 ? 0.34 : level === 2 ? 0.25 : 0.18;
      const n = Math.max(3, Math.round(len / ds));
      const id = ++ids;
      let h = h0, p = p0, low = p0[1];
      const pts = [p0];
      for (let i = 1; i <= n && i < 160; i++) {
        h = v3.add(h, v3.add(v3.scale(rndUnit(), 0.14), aim ? v3.scale(v3.norm(v3.sub(aim, p)), 0.12) : [0, -0.05, 0]));
        if (R() < 0.05) h = v3.add(h, v3.scale(perpTo(v3.norm(h)), 0.35 + 0.45 * R()));
        h = v3.norm(h);
        const st = v3.norm(v3.add(h, v3.scale(rndUnit(), 0.55)));
        const q = v3.add(p, v3.scale(st, ds * (0.55 + 0.9 * R())));
        if (!aim && q[1] > low + 0.07 * len + 0.35) break;
        low = Math.min(low, q[1]);
        const sq = screen(q);
        if (sq && tipS && sq[1] < tipS[1] - (level === 1 ? 0.012 : 0.05) && Math.abs(sq[0] - tipS[0]) < 0.22) break;
        if (i > 2 && level < 3 && !aim) {
          const a = screen(p), b = screen(q);
          if (a && b && crosses(a, b, id, i < 8 ? parent : -1)) break;
        }
        const mid = v3.add(v3.lerp(p, q, 0.35 + 0.3 * R()), v3.scale(perpTo(st), ds * 0.3 * (R() - 0.5) * 2));
        pts.push(mid, q);
        p = q;
      }
      const m = pts.length - 1;
      if (m < 2) return;
      if (level < 3) for (let i = 0; i < m; i++) take(screen(pts[i]), screen(pts[i + 1]), id);
      const arc = [arc0];
      for (let i = 1; i <= m; i++) arc.push(arc[i - 1] + v3.len(v3.sub(pts[i], pts[i - 1])));
      const bAt = (u) => B * Math.pow(Math.max(1 - u, 0), 1.45);
      const wAt = (u) => W * (0.14 + 0.86 * Math.pow(Math.max(1 - u, 0), 1.1));
      for (let i = 0; i < m; i++) {
        const u0 = i / m, u1 = (i + 1) / m;
        segs.push({
          a: pts[i], b: pts[i + 1], level, arc0: arc[i], arc1: arc[i + 1], root, id, u0, u1,
          ra: wAt(u0), rb: wAt(u1), bright: bAt((u0 + u1) * 0.5) * (0.75 + 0.55 * vn2(arc[i] * 0.9, 9, seed)) + 1e-4, rnd: R(),
        });
      }
      if (level < 3) queue.push({ pts, arc, level, len: arc[m] - arc0, root, id, bAt, wAt });
    };
    const offshoot = (t, lo, hi, droop = 0.3) => {
      const ang = lo + (hi - lo) * R(), d = v3.add(v3.scale(t, Math.cos(ang)), v3.scale(perpTo(t), Math.sin(ang)));
      return v3.norm([d[0], d[1] - droop, d[2] * 0.6]);
    };
    const tangent = (pts, i, k = 3) => v3.norm(v3.sub(pts[Math.min(pts.length - 1, i + k)], pts[Math.max(0, i - k)]));
    for (const fk of forks) {
      let best = 0, bd = 1e9;
      for (let i = 0; i < fine.length; i++) {
        const dd = v3.len(v3.sub(fine[i], fk.from));
        if (dd < bd) { bd = dd; best = i; }
      }
      const from = fine[best], span = v3.len(v3.sub(fk.to, from));
      const h0 = v3.norm(v3.add(tangent(fine, best), v3.scale(v3.norm(v3.sub(fk.to, from)), 1.4)));
      grow({ p0: from, h0, len: span * 1.2, level: 1, B: br[1] * 1.25, W: radius * rad[1], arc0: arcs[best], root: from[1], parent: 0, aim: fk.to });
    }
    {
      let acc = R() * 2, longs = 0;
      for (let i = 2; i < fine.length - 2; i++) {
        acc += arcs[i] - arcs[i - 1];
        const gap = gapAt(fine[i][1]);
        if (acc < gap) continue;
        acc = R() * gap * 0.6;
        if (v3.len(v3.sub(fine[i], fine[fine.length - 1])) < 3) continue;
        const len = R() < 0.55 ? 1.0 + 4.0 * R() : randomLen * (0.3 + R() * R());
        const t = tangent(fine, i, 8);
        let h0 = offshoot(t, 0.45, 1.05);
        if (len > 5) {
          const o = screen(fine[i]), a = screen(v3.add(fine[i], t)), b = screen(v3.add(fine[i], h0));
          if (o && a && b && (side(o, a, b) > 0) !== (longs++ % 2 === 0)) h0 = v3.norm(v3.sub(v3.scale(t, 2 * v3.dot(h0, t)), h0));
        }
        grow({ p0: fine[i], h0, len, level: 1,
          B: br[1] * share(ids + 1), W: radius * rad[1] * (len > 5 ? 1 : 0.8), arc0: arcs[i], root: fine[i][1], parent: 0 });
      }
    }
    for (let q = 0; q < queue.length && q < 1500; q++) {
      const { pts, arc, level, len, root, id, bAt, wAt } = queue[q];
      const every = level === 1 ? 0.95 : 0.55;
      let acc = R() * every;
      for (let i = 4; i < pts.length - 4; i++) {
        acc += arc[i] - arc[i - 1];
        if (acc < every) continue;
        acc = R() * every * 0.55;
        const u = i / (pts.length - 1), rest = len * (1 - u);
        const cl = level === 1 ? Math.max(0.5, rest * (0.16 + 0.5 * R())) : 0.25 + 1.2 * R() * Math.min(1, rest / 2);
        grow({ p0: pts[i], h0: offshoot(tangent(pts, i, 4), 0.5, 1.1, 0.12), len: cl, level: level + 1,
          B: Math.min(bAt(u) * 0.66, br[level + 1] * share(ids + 1)), W: Math.min(wAt(u) * 0.8, radius * rad[level + 1]), arc0: arc[i], root, parent: id });
      }
    }

    const inView = (p) => { const s = screen(p); return !s || (Math.abs(s[0]) < 1.08 && Math.abs(s[1]) < 0.68); };
    for (let i = segs.length - 1; i >= 0; i--) if (segs[i].level > 0 && !inView(segs[i].a) && !inView(segs[i].b)) segs.splice(i, 1);
    let maxArc = 0;
    for (const s of segs) maxArc = Math.max(maxArc, s.arc1);
    const trunkAt = (y) => {
      for (let i = fine.length - 1; i > 0; i--) if (fine[i][1] >= y) return fine[i];
      return fine[0];
    };
    const arcAtY = (y) => {
      for (let i = 0; i < fine.length; i++) if (fine[i][1] <= y) return arcs[i];
      return total;
    };
    return { segs, trunk: fine, arcs, total, maxArc, trunkAt, arcAtY };
  }

  const LIT = `
uniform vec4 uTLP[8];
uniform vec3 uTLC[8];
uniform vec4 uFlP[3];
uniform vec3 uFlC[3];
uniform vec3 uFlAmb;
uniform vec3 uKeyPos;
uniform vec4 uFire;
uniform vec4 uCapA[24];
uniform vec4 uCapB[24];
uniform int uCapN;
const vec3 MOON_DIR = vec3(-0.5, 0.66, 0.56);
const vec3 MOON_COL = vec3(0.222, 0.262, 0.345);
const vec3 SKY_AMB = vec3(0.078, 0.094, 0.121);
const vec3 HOR_DIR = vec3(-0.4, 0.2, -0.89);
const vec3 HOR_COL = vec3(0.12, 0.07, 0.045);

float limbShadow(vec3 p, vec3 d, float L){
  float res = 1.0;
  for (int i = 0; i < 24; i++){
    if (i >= uCapN) break;
    vec3 r = raySegment(p, d, uCapA[i].xyz, uCapB[i].xyz);
    if (r.y > 0.12 && r.y < L){
      float rad = uCapA[i].w;
      res *= smoothstep(rad * 0.55, rad * 1.2 + r.y * 0.004, r.x);
    }
  }
  return res;
}
vec3 stormLight(vec3 p, vec3 n, vec3 v, vec3 alb, float rough, vec3 f0, float key, float ao){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 8; i++){
    vec3 C = uTLC[i];
    if (C.r + C.g + C.b < 1e-3) continue;
    vec3 L = uTLP[i].xyz - p;
    float d2 = dot(L, L) + uTLP[i].w * uTLP[i].w;
    vec3 l = normalize(L);
    float r2 = max(rough, clamp(uTLP[i].w * inversesqrt(d2) * 0.5, 0.0, 0.6));
    sum += shadeGGX(n, v, l, alb, r2, f0) * C / d2;
  }
  sum *= key;
  for (int i = 0; i < 3; i++){
    vec3 C = uFlC[i];
    if (C.r + C.g + C.b < 1e-4) continue;
    vec3 l = normalize(uFlP[i].xyz - p);
    sum += (shadeGGX(n, v, l, alb, max(rough, 0.32), f0) + alb * 0.05) * C * ao;
  }
  if (uFire.w > 0.0){
    vec3 L = uFire.xyz - p;
    float d2 = dot(L, L);
    sum += shadeGGX(n, v, L * inversesqrt(d2), alb, max(rough, 0.22), f0) * vec3(1.0, 0.37, 0.085) * uFire.w / (d2 + 4.0) * ao;
  }
  sum += shadeGGX(n, v, MOON_DIR, alb, max(rough, 0.3), f0) * MOON_COL * mix(0.35, 1.0, ao);
  sum += shadeGGX(n, v, HOR_DIR, alb, max(rough, 0.34), f0) * HOR_COL * ao;
  sum += alb * (SKY_AMB + uFlAmb) * (0.55 + 0.45 * n.y) * ao;
  return sum;
}`;

  const TREE_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aBark;
layout(location = 3) in float aMark;
uniform float uTime, uPixel;
uniform vec3 uFxStrata;
out vec3 vW; out vec3 vN; out vec4 vB; out float vMark;
void main(){
  vMark = aMark;
  vec3 p = aPos;
  float d = length(p - uCamPos);
  float minR = d * uPixel * (uFxStrata.z > 1.5 ? 0.26 : 0.52);
  if (aBark.w < minR) p += aNormal * (minR - aBark.w);
  float flex = smoothstep(0.08, 0.012, aBark.w), limb = smoothstep(0.24, 0.05, aBark.w), w = uTime * 0.7853982;
  float gust = 1.0 + 0.45 * sin(uTime * 2.3561945 + aPos.x * 0.08);
  float ju = uTime - 2.6166667, jolt = ju > 0.0 ? exp(-ju / 0.35) * sin(ju * 37.7) : 0.0;
  vec3 sway = vec3(sin(w * 6.0 + aPos.y * 0.7 + aPos.z * 0.9), 0.35 * sin(w * 7.0 + aPos.x * 0.8), 0.6 * sin(w * 5.0 + aPos.x * 0.6));
  vec3 shiver = vec3(sin(w * 20.0 + aPos.y * 3.1 + aPos.z * 2.3), sin(w * 23.0 + aPos.x * 2.9 + aPos.y * 1.7), sin(w * 18.0 + aPos.y * 2.2 + aPos.x * 2.6));
  p += limb * gust * 0.024 * sway + flex * gust * shiver * vec3(0.04, 0.03, 0.03) + (0.4 * limb + flex) * jolt * vec3(0.05, 0.02, 0.03);
  vW = p; vN = aNormal; vB = aBark;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

  const TREE_FS = `
#include <noise>
#include <noisetex>
#include <color>
#include <camera>
#include <sdf>
#include <pbr>
#include <shadowmap>
${LIT}
uniform float uTime, uChar, uEmber, uTipHeat, uSince, uFresh, uI1, uHand;
uniform vec3 uTip, uCrotch, uBase;
uniform vec4 uStrikeLamp;
uniform vec4 uSpine[14];
in vec3 vW; in vec3 vN; in vec4 vB; in float vMark;
out vec4 o;
vec3 spineAt(float h){
  vec3 c = uSpine[0].xyz;
  for (int i = 1; i < 14; i++){
    c = mix(c, uSpine[i].xyz, saturate((h - uSpine[i - 1].w) / max(uSpine[i].w - uSpine[i - 1].w, 1e-3)));
  }
  return c;
}
float crackLine(vec3 q, float w){
  float n = textureLod(uNoise, q, 0.0).b - 0.5;
  float fw = fwidth(n);
  return (1.0 - smoothstep(w * 0.5, w + fw * 1.2, abs(n))) * saturate(1.3 - fw * 14.0);
}
void main(){
  vec3 v = normalize(uCamPos - vW);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = reflect(n, v);
  vec3 nGeo = n;
  float detail = saturate(1.0 - (length(fwidth(vW)) - 0.02) / 0.06);
  vec3 bp = vec3(vB.x * 0.55, vB.y * 0.55, vB.z * 0.085);
  float e = 0.012;
  float g0 = textureLod(uNoise, bp * 0.5, 0.0).g;
  float gx = textureLod(uNoise, (bp + vec3(e, 0.0, 0.0)) * 0.5, 0.0).g;
  float fine = textureLod(uNoise, bp * 1.7 + 0.3, 0.0).a;
  vec3 pq = vec3(vB.x * 1.25, vB.y * 1.25, vB.z * 0.34) + 0.11;
  float plate = textureLod(uNoise, pq, 0.0).b;
  float grit = textureLod(uNoise, vW * 2.6, 0.0).a;
  vec3 wg = vec3(0.0);
  {
    const float h = 0.02;
    vec3 q = vW * vec3(2.3, 0.55, 2.3);
    float c = textureLod(uNoise, q * 0.25, 0.0).b;
    wg = vec3(textureLod(uNoise, (q + vec3(h * 4.0, 0.0, 0.0)) * 0.25, 0.0).b - c, textureLod(uNoise, (q + vec3(0.0, h * 4.0, 0.0)) * 0.25, 0.0).b - c,
              textureLod(uNoise, (q + vec3(0.0, 0.0, h * 4.0)) * 0.25, 0.0).b - c) / (h * 4.0);
  }
  float thick = smoothstep(0.02, 0.2, vB.w);
  vec3 tangentish = normalize(cross(n, vec3(0.0, 1.0, 0.0)) + 1e-4);
  float furrow = smoothstep(0.6, 0.34, g0);
  float gap = smoothstep(0.47, 0.4, plate) * thick;
  vec3 gj = vec3(textureLod(uNoise, vW * 3.1, 0.0).b, textureLod(uNoise, vW * 3.1 + 0.37, 0.0).b, textureLod(uNoise, vW * 3.1 + 0.71, 0.0).b) - 0.5;
  n = normalize(n - (wg - n * dot(wg, n)) * 0.12 * thick + tangentish * (gx - g0) / e * 0.09 * thick * (0.4 + 0.6 * detail) + (gj - n * dot(gj, n)) * 1.1 * thick * detail);
  float patchN = textureLod(uNoise, vW * 0.11, 0.0).r;
  vec3 alb = mix(vec3(0.03, 0.025, 0.022), vec3(0.092, 0.086, 0.08), smoothstep(0.45, 0.68, patchN));
  alb *= (0.55 + 0.9 * fine) * mix(1.0, 0.45, furrow) * (1.0 - 0.75 * gap) * (0.6 + 0.8 * grit);
  float across2 = crackLine(vec3(vB.x * 0.9, vB.y * 0.9, vB.z * 0.62) + 0.41, 0.022) * thick;
  alb *= 1.0 - 0.6 * across2;
  float fib = textureLod(uNoise, vec3(vB.x * 5.5, vB.y * 5.5, vB.z * 0.22) + 0.37, 0.0).g;
  alb *= mix(1.0, 0.45 + 1.25 * smoothstep(0.36, 0.64, fib), thick * (0.35 + 0.65 * detail));
  n = normalize(n + tangentish * (fib - 0.5) * 1.1 * thick * detail);
  float rough = mix(0.82, 0.62, smoothstep(0.45, 0.75, fine));
  float runs = smoothstep(0.52, 0.72, textureLod(uNoise, vec3(vB.x * 1.9, vB.y * 1.9, vB.z * 0.11) + 0.63, 0.0).r) * thick;
  rough = mix(rough, mix(0.52, 0.3, detail), runs);

  vec3 axA = uBase + vec3(0.0, 0.2, 0.0), ax = uCrotch - axA;
  float axL = length(ax); ax /= axL;
  vec3 rel = vW - axA;
  float hgt = dot(rel, ax);
  vec3 radial = vW - spineAt(hgt);
  radial -= ax * dot(radial, ax);
  vec3 e1 = normalize(cross(ax, vec3(0.0, 0.0, 1.0))), e2 = cross(e1, ax);
  float ang = atan(dot(radial, e1), dot(radial, e2));
  float rr = max(length(radial), 0.05);
  float wig = vnoise2(vec2(hgt * 0.75, 4.3)) - 0.5;
  float centre = 0.1 + (hgt - 3.0) * 0.15 + wig * 0.9;
  float across = atan(sin(ang - centre), cos(ang - centre)) * rr;
  float tear = (textureLod(uNoise, vec3(hgt * 0.9, across * 0.8, 0.19), 0.0).a - 0.5) * 0.1 + (textureLod(uNoise, vec3(hgt * 0.45, across * 0.5, 0.43), 0.0).b - 0.5) * 0.24
             + (vnoise2(vec2(hgt * 6.0, across * 3.0)) - 0.5) * 0.04;
  float halfW = 0.055 + 0.12 * smoothstep(0.25, 0.75, vnoise2(vec2(hgt * 1.7, 2.3)));
  float along = smoothstep(0.1, 0.7, hgt) * smoothstep(axL + 8.4, axL + 7.4, hgt);
  float struck = smoothstep(0.9, 1.0, vMark);
  float scarMask = smoothstep(0.17, 0.24, vB.w) * along * smoothstep(1.35, 0.8, length(radial)) * struck
                   * smoothstep(0.2, 0.34, vnoise2(vec2(hgt * 1.5, across * 1.5) + 3.1));
  float edge = abs(across + tear) - halfW;
  float fw = fwidth(edge) + 0.004;
  float scar = (1.0 - smoothstep(-fw, fw, edge)) * scarMask;
  float lip = (1.0 - smoothstep(0.025, 0.055 + fw, edge)) * smoothstep(-fw, fw, edge) * scarMask;
  float fibres = textureLod(uNoise, vec3(across * 9.0, hgt * 0.7, 0.37), 0.0).g;
  vec3 oldWood = vec3(0.075, 0.068, 0.062) * (0.55 + 0.9 * fibres);
  float scorch = smoothstep(0.5, 0.68, textureLod(uNoise, vec3(across * 2.2 + 0.31, hgt * 0.13, 0.71), 0.0).r);
  float grain = textureLod(uNoise, vec3(across * 3.2 + 0.53, hgt * 0.1, 0.23), 0.0).g;
  vec3 newWood = mix(vec3(0.14, 0.09, 0.048), vec3(0.4, 0.3, 0.18), smoothstep(0.38, 0.64, grain)) * (0.9 + 0.2 * grit) * (1.0 - 0.6 * scorch);
  alb = mix(alb, mix(oldWood, newWood, uFresh), scar);
  rough = mix(rough, mix(0.6, 0.48, uFresh), scar);
  alb *= 1.0 - 0.8 * lip;
  n = normalize(n + normalize(radial + 1e-4) * 0.5 * lip);
  n = normalize(mix(n, nGeo, 0.92 * scar));
  n = normalize(n + tangentish * (textureLod(uNoise, vec3(across * 3.2 + 0.56, hgt * 0.1, 0.23), 0.0).g - grain) * 4.0 * scar);

  float dTip = length((vW - uTip) * vec3(1.0, 0.75, 1.0)), dCr = length((vW - uCrotch) * vec3(1.0, 0.7, 1.0));
  float top = smoothstep(2.3, 0.7, dTip + (patchN - 0.5) * 1.2);
  float ch = max(top, smoothstep(1.35, 0.25, dCr + (patchN - 0.5) * 1.6)) * uChar * (1.0 - scar * 0.75);
  alb = mix(alb, vec3(0.0055) * (0.5 + grit), ch * 0.92);
  alb = mix(alb, vec3(0.006) * (0.5 + grit), scar * smoothstep(3.8, 1.2, dTip + (patchN - 0.5) * 1.6) * 0.85);
  rough = mix(rough, 0.6, ch);
  float ao = mix(0.55, 1.0, smoothstep(0.0, 1.0, furrow < 0.5 ? 1.0 : 0.4)) * (1.0 - 0.3 * gap);
  ao = mix(ao, 1.0, scar);
  ao *= mix(1.0, 0.3, top);
  float torn = smoothstep(1.15, 1.45, vMark);
  if (torn > 0.0){
    float f1 = textureLod(uNoise, vec3(vB.x * 2.6, vB.y * 2.6, vB.z * 0.16) + 0.19, 0.0).g;
    float f2 = textureLod(uNoise, vec3(vB.x * 8.0, vB.y * 8.0, vB.z * 0.3) + 0.57, 0.0).a;
    float streak = smoothstep(0.34, 0.68, f1);
    vec3 wood = mix(mix(vec3(0.02, 0.014, 0.01), vec3(0.12, 0.11, 0.1), streak), mix(vec3(0.03, 0.015, 0.007), vec3(0.17, 0.105, 0.052), streak), uFresh) * (0.45 + 1.0 * f2);
    float burnt = smoothstep(0.5, 0.66, textureLod(uNoise, vec3(vB.x * 1.7, vB.y * 1.7, vB.z * 0.11) + 0.83, 0.0).r + 0.12 * smoothstep(1.4, 0.0, dTip)) * uChar;
    alb = mix(alb, mix(wood, vec3(0.007), burnt * 0.85), torn);
    rough = mix(rough, 0.7, torn);
    ao = mix(ao, 0.6 + 0.4 * f1, torn);
    n = normalize(mix(n, nGeo + tangentish * (f1 - 0.55) * 0.9, torn));
  }
  vec3 kd = uKeyPos - vW; float kl = length(kd); kd /= kl;
  float key = limbShadow(vW + n * 0.06 + kd * 0.04, kd, kl);
  key = mix(key, 1.0, 0.12);
  float smap = mix(1.0, fxSunShadow(vW, n, 1.6), uHand);
  key *= mix(0.25, 1.0, smap);
  vec3 col = stormLight(vW, n, v, alb, rough, vec3(0.028 + 0.012 * runs), key, ao);
  vec3 sl = uStrikeLamp.xyz - vW;
  float sd2 = dot(sl, sl);
  col += shadeGGX(n, v, sl * inversesqrt(sd2), alb, max(rough, 0.26), vec3(0.04)) * vec3(0.7, 0.72, 1.0) * uStrikeLamp.w / (sd2 + 0.6) * mix(1.0, ao, 0.5);
  float NoV = max(dot(nGeo, v), 0.0);
  vec3 rimL = vec3(0.0);
  for (int i = 0; i < 8; i++){
    vec3 C = uTLC[i];
    if (C.r + C.g + C.b < 1e-3) continue;
    vec3 L = uTLP[i].xyz - vW;
    float d2 = dot(L, L) + uTLP[i].w * uTLP[i].w;
    vec3 l = normalize(L);
    rimL += C / d2 * saturate(dot(n, l) + 0.45) * (0.35 + saturate(-dot(v, l)));
  }
  for (int i = 0; i < 3; i++){
    vec3 l = normalize(uFlP[i].xyz - vW);
    rimL += uFlC[i] * saturate(dot(n, l) + 0.5) * (0.4 + saturate(-dot(v, l)));
  }
  col += pow(1.0 - NoV, 3.5) * (rimL * 0.018 + HOR_COL * 0.022) * mix(1.0, 0.25, top) * smoothstep(0.008, 0.04, vB.w);
  vec3 rimDir = normalize(vec3(0.82, 0.42, -0.1));
  col += vec3(0.0175, 0.0215, 0.0285) * smoothstep(-0.1, 0.85, dot(n, rimDir)) * (0.65 + 0.35 * (1.0 - NoV)) * ao * (1.0 - 0.7 * max(ch, top))
         * smoothstep(0.008, 0.04, vB.w) * (1.0 - uI1);
  vec3 mirrorDir = reflect(-v, n);
  vec3 skyR = mix(vec3(0.057, 0.064, 0.082), vec3(0.028, 0.033, 0.045), saturate(mirrorDir.y)) + uFlAmb * 1.5;
  col += (0.035 + 0.3 * pow(1.0 - NoV, 3.0)) * skyR * ao * (1.0 - 0.8 * max(ch, top)) * smoothstep(0.008, 0.04, vB.w);
  col *= mix(vec3(1.0), vec3(3.2, 2.6, 2.0), scar * uFresh * (1.0 - 0.35 * scorch) * (1.0 - top) * (1.0 - uI1));
  float z1 = (vnoise2(vec2(hgt * 4.0, 1.1)) - 0.5) * 0.07 + (vnoise2(vec2(hgt * 1.4, 7.7)) - 0.5) * 0.06;
  float z2 = z1 + (vnoise2(vec2(hgt * 1.1, 2.9)) - 0.45) * 0.14;
  float cw = fwidth(across) * 0.6 + 0.004;
  float crk = max(1.0 - smoothstep(0.006, 0.006 + cw * 2.0, abs(across - z1)),
                  (1.0 - smoothstep(0.004, 0.004 + cw * 2.0, abs(across - z2))) * smoothstep(0.5, 0.6, textureLod(uNoise, vec3(hgt * 0.45, 0.5, 0.9), 0.0).r)) * scar;
  float breatheS = textureLod(uNoise, vec3(across * 3.0, hgt * 0.8 - uTime * 0.35, 0.4), 0.0).r;
  float broke = smoothstep(0.36, 0.72, 0.75 * vnoise2(vec2(hgt * 0.9, 1.7)) + 0.25 * vnoise2(vec2(hgt * 2.7, 4.2)));
  if (uI1 > 0.15){
    float k = pow(uI1, 1.7) * struck * along * smoothstep(1.35, 0.8, length(radial));
    float zag = across - z1 * 1.6;
    float spill = exp(-abs(zag) / 0.24) * (0.35 + 0.45 * broke) + 0.2 * exp(-abs(zag) / 0.6);
    col += (min(alb, vec3(0.04)) * 4.5 + 0.005) * vec3(0.62, 0.55, 1.0) * spill * k;
  }
  col += blackbodyColor(940.0 + 480.0 * smoothstep(0.45, 0.7, breatheS)) * crk * broke * uEmber * uFresh * (0.05 + 0.55 * smoothstep(0.5, 0.72, breatheS))
         * smoothstep(0.2, 1.0, uSince) * smoothstep(axL - 3.8, axL - 0.5, hgt)
         * smoothstep(1.7, 3.0, dTip);
  vec3 cp = vW - uCrotch;
  float zig = (textureLod(uNoise, vec3(0.31, cp.y * 0.3, 0.73), 0.0).b - 0.5) * 0.5 + (textureLod(uNoise, vec3(0.73, cp.y * 1.9, 0.21), 0.0).a - 0.5) * 0.11;
  float wid = 0.13 * smoothstep(1.35, 0.15, abs(cp.y + 0.05)) * (0.65 + 0.5 * grit) * (0.35 + 1.3 * smoothstep(0.35, 0.65, textureLod(uNoise, vec3(cp.y * 0.9, 0.61, 0.17), 0.0).g));
  float sx = abs(cp.x - zig), sw = fwidth(sx) + 0.006;
  float zone = smoothstep(-0.5, 0.0, cp.z) * smoothstep(1.3, 0.7, length(cp.xz)) * struck;
  float split = (1.0 - smoothstep(max(wid - sw, 0.0) * 0.4, wid + sw, sx)) * smoothstep(0.0, 0.03, wid) * zone;
  col *= 1.0 - 0.9 * split;
  float breathe = textureLod(uNoise, vec3(cp.x * 1.3, cp.y * 0.9 - uTime * 0.5, cp.z), 0.0).r;
  float deep = saturate(1.0 - sx / max(wid, 1e-3));
  float jit = textureLod(uNoise, vec3(cp.y * 2.3, cp.x * 4.1, 0.5), 0.0).g - 0.5;
  float checks = max(crackLine(vec3(cp.x * 1.9, cp.y * 1.1 + jit * 0.2, cp.z * 1.9) + 0.13, 0.03),
                     0.7 * crackLine(vec3(cp.x * 3.3, cp.y * 2.3, cp.z * 3.3 + jit * 0.1) + 0.71, 0.026));
  float heart = smoothstep(0.45, 0.95, deep) * (0.35 + 0.65 * smoothstep(0.35, 0.65, textureLod(uNoise, vec3(cp.x * 1.3, cp.y * 0.7, cp.z * 1.3), 0.0).b));
  float ember2 = 0.2 + 1.6 * textureLod(uNoise, vec3(cp.x * 0.8, cp.y * 0.5 - uTime * 0.25, cp.z * 0.8), 0.0).b;
  vec3 splitCol = blackbodyColor(900.0 + 480.0 * deep * deep + 260.0 * smoothstep(0.45, 0.65, breathe)) * (heart + 0.12 * checks * (0.25 + deep)) * ember2;
  float gaps = 0.35 + 0.65 * smoothstep(0.35, 0.65, vnoise2(vec2(cp.y * 1.3, 2.7)));
  col += splitCol * split * gaps * uEmber * (0.3 + 1.0 * smoothstep(0.42, 0.68, breathe)) * smoothstep(0.15, 1.4, uSince);
  float coal = gnoise(vec3(vB.x * 2.8, vB.y * 2.8, vB.z * 2.0) + 2.7) + 0.45 * gnoise(vec3(vB.x * 6.0, vB.y * 6.0, vB.z * 4.5) + 5.1);
  float draw = saturate(0.7 + 0.9 * gnoise(vec3(vW.x * 1.6, vW.y * 0.8 - uTime * 1.1, vW.z * 1.6)));
  float lie = smoothstep(0.05, 0.7, coal) * draw;
  float net = max(crackLine(vec3(vB.x * 0.62, vB.y * 0.62, vB.z * 0.85) + 0.57, 0.05), 0.7 * crackLine(vec3(vB.x * 1.1, vB.y * 1.1, vB.z * 0.5) + 0.21, 0.035));
  float atFire = smoothstep(1.8, 0.5, length(vec3(cp.x, (cp.y - 0.45) * 0.55, cp.z)));
  col = mix(col, col * 0.45, atFire * uEmber);
  col += blackbodyColor(1000.0 + 500.0 * lie) * ch * lie * lie * (0.15 + 1.3 * net) * (1.0 - atFire) * uEmber * smoothstep(2.0, 4.0, dTip) * smoothstep(0.35, 1.3, uSince);
  col += blackbodyColor(1000.0 + 550.0 * lie) * atFire * (lie * (0.14 + 0.35 * lie + 1.6 * net * (0.45 + lie)) + 0.012 + 0.06 * net) * uEmber * smoothstep(0.4, 1.4, uSince);
  float crT = crackLine(vec3(vB.x * 0.3, vB.y * 0.3, vB.z * 0.07) + 0.29, 0.03);
  vec3 heatCol = mix(vec3(0.8, 0.75, 1.0), blackbodyColor(1600.0) * 0.7, smoothstep(0.03, 0.7, uSince));
  float thinK = 1.0 - smoothstep(0.22, 0.4, vMark - 1.5);
  col += heatCol * uTipHeat * smoothstep(1.9, 0.2, dTip) * (crT * 1.2 * thinK + 0.02 * fine);
  o = vec4(col, 1.0);
}`;

  const SLOT_GLSL = `const vec3 SLOT_SUN = vec3(${SUN_DIR.map((x) => x.toFixed(4)).join(', ')}); `;
  const PART_LIGHT = `
${SLOT_GLSL}
uniform vec4 uTLP[8]; uniform vec3 uTLC[8];
uniform vec4 uFlP[3]; uniform vec3 uFlC[3];
uniform vec3 uFlAmb;
uniform vec4 uFire;
vec3 boltScatter(vec3 p){
  vec3 V = normalize(p - uCamPos);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 8; i++){
    vec3 d = uTLP[i].xyz - p;
    float d2 = dot(d, d) + 25.0;
    float mu = max(dot(V, normalize(d)), 0.0);
    sum += uTLC[i] / d2 * (0.22 + 1.8 * pow(mu, 10.0) + 0.4 * mu * mu + 3.0 * pow(mu, 30.0) + 7.0 * pow(mu, 90.0));
  }
  return sum;
}
vec3 dropLight(vec3 p){
  vec3 V = normalize(p - uCamPos);
  vec3 sum = boltScatter(p);
  for (int i = 0; i < 3; i++){
    float mu = max(dot(V, normalize(uFlP[i].xyz - p)), 0.0);
    sum += uFlC[i] * (0.25 + 1.2 * pow(mu, 6.0));
  }
  vec3 fd = uFire.xyz - p;
  float fd2 = dot(fd, fd);
  sum += vec3(1.0, 0.4, 0.1) * uFire.w / (fd2 + 4.0) * exp(-sqrt(fd2) / 4.5) * 2.2;
  float sm = max(dot(V, SLOT_SUN), 0.0);
  sm *= sm;
  sum += vec3(0.12, 0.09, 0.08) * sm * sm * sm;
  return sum;
}`;

  const DROP_HEAD = `
#include <common>
#include <noise>
#include <camera>
uniform float uTime, uStretch, uBright, uPixelScale, uRainFlash;
uniform sampler2D uNearH;
uniform vec4 uNearBox;
${PART_LIGHT}
out vec3 vColor;
out vec2 vLocal;
flat out float vLen;
flat out float vRad;
flat out float vSoft;
out float vDist;
float groundH(vec2 xz){ return max(textureLod(uNearH, clamp((xz - uNearBox.xy) * uNearBox.zw, 0.0, 1.0), 0.0).x, 0.0); }
void cull(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vColor = vec3(0.0); vLocal = vec2(0.0); vLen = 0.0; vRad = 1.0; vSoft = 0.0; vDist = 1.0; }
void capsule(vec3 head, vec3 tail, float wr, float coc, vec3 color){
  vec4 ch = uViewProj * vec4(head, 1.0), ct = uViewProj * vec4(tail, 1.0);
  if (ch.w < 0.3 || ct.w < 0.3){ cull(); return; }
  vec2 sh = (ch.xy / ch.w * 0.5 + 0.5) * uViewport, st = (ct.xy / ct.w * 0.5 + 0.5) * uViewport;
  float r = wr * uPixelScale / ch.w;
  float soft = 0.0;
  if (coc > r){ color *= pow(max(r, 0.05) / coc, 0.8); r = coc; soft = 1.0; }
  if (r < 0.6){ color *= r / 0.6; r = 0.6; }
  vec2 d = sh - st; float len = length(d);
  color *= (2.0 * r) / (2.0 * r + len * 0.45);
  vec2 ax = len > 1e-3 ? d / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  float ext = r * 1.8 + 1.0;
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext, ext, corner.y));
  vec2 pos = st + ax * local.x + ay * local.y;
  vColor = color; vLocal = local; vLen = len; vRad = r; vSoft = soft; vDist = length(head - uCamPos);
  gl_Position = vec4((pos / uViewport * 2.0 - 1.0) * ch.w, ch.z, ch.w);
}`;

  const RAIN_VS = `
${DROP_HEAD}
uniform int uNearN;
uniform vec3 uCurtainAt;
uniform vec3 uChanA, uChanB;
const float GW = 2.35619449;
void main(){
  uint id = uint(gl_InstanceID);
  vec4 h = hashI4(uvec4(id, 11u, 977u, 131u));
  int band = gl_InstanceID < uNearN ? 0 : (gl_InstanceID % 8 < 5 ? 1 : 2);
  vec3 lo = vec3(-42.0, -1.0, -30.0), sz = vec3(72.0, 28.0, 46.0);
  if (band == 0){ lo = vec3(-9.0, 0.0, 23.0); sz = vec3(19.0, 12.0, 10.0); }
  else if (band == 1){ lo = vec3(-17.0, -0.5, 12.0); sz = vec3(32.0, 16.0, 19.0); }
  float v = 8.5 + 3.5 * h.x;
  float n = max(1.0, floor(8.0 * v / sz.y + h.y));
  float P = 8.0 / n; v = sz.y / P;
  float tt = uTime + h.z * P;
  float cyc = floor(tt / P), tau = tt - cyc * P;
  vec4 s = hashI4(uvec4(id, uint(int(mod(cyc, n))) + 7u, 1289u, 77u));
  float x0 = lo.x + s.x * sz.x - 1.7 * P, z0 = lo.z + s.z * sz.z - 0.5 * P;
  float born = uTime - tau;
  float gx = 0.45 / GW * (cos(GW * born + 0.08 * x0) - cos(GW * uTime + 0.08 * x0));
  vec2 eddy = (vec2(s.w, fract(s.w * 17.0 + h.w * 5.0)) - 0.5) * 1.3;
  eddy.x += 1.0 * (vnoise2(vec2(x0 * 0.11 + born * 0.0, lo.y + z0 * 0.09)) - 0.5);
  vec3 pos = vec3(x0 + 3.4 * (tau + gx) + eddy.x * (tau - 0.5 * P), lo.y + sz.y - v * tau, z0 + tau + eddy.y * (tau - 0.5 * P));
  if (pos.y < groundH(pos.xz)){ cull(); return; }
  vec3 vel = vec3(3.4 * (1.0 + 0.45 * sin(GW * uTime + 0.08 * x0)) + eddy.x, -v, 1.0 + eddy.y);
  float len = 0.55 + 1.5 * h.w * h.w;
  vec3 head = pos + vel / 240.0, tail = head - vel / 120.0 * uStretch * len * (band == 0 ? 1.6 : 1.0);
  float b = s.y, b2 = b * b;
  float wr = 0.001 + 0.0032 * b2 * b2 * b;
  if (band == 0) wr *= 1.7;
  float dist = length(pos - uCamPos);
  float coc = 0.011 * uViewport.y * max(1.0 / dist - 1.0 / 30.0, 0.0);
  if (band == 0) coc = max(coc, 0.0027 * uViewport.y);
  float near = smoothstep(2.2, 4.0, dist);
  vec2 drift = vec2(cos(0.7853982 * uTime), sin(0.7853982 * uTime)) * 2.4;
  float sheet = 0.2 + 1.75 * smoothstep(0.4, 0.7, vnoise2(vec2(pos.x * 0.15, pos.z * 0.11) + drift));
  if (band == 2) sheet = 0.1 + 2.0 * smoothstep(0.48, 0.74, vnoise2(vec2(pos.x * 0.075, pos.z * 0.02) + drift));
  float mu = max(dot(normalize(pos - uCamPos), normalize(uCurtainAt + vec3(0.0, 22.0, 0.0) - uCamPos)), 0.0);
  vec3 ab = uChanB - uChanA;
  float cr = length(pos - uChanA - ab * clamp(dot(pos - uChanA, ab) / dot(ab, ab), 0.0, 1.0));
  vec3 flash = vec3(0.12, 0.125, 0.2) * uRainFlash * (0.35 + 2.0 * b2 * b) * (0.8 + 2.4 * pow(mu, 16.0) + 2.6 * exp(-cr * cr / 120.0));
  vec3 bl = dropLight(pos) * 0.3;
  bl /= 1.0 + 1.6 * max(bl.r, bl.b);
  vec3 color = (bl + vec3(0.017, 0.027, 0.042) + uFlAmb * 0.45 + flash)
             * (0.13 + 0.45 * b2 + 2.5 * b2 * b2 * b) * near * sheet * exp(-max(dist - 14.0, 0.0) / 19.0) * uBright * (band == 0 ? 2.9 : (band == 2 ? 0.55 : 1.0))
             * (0.45 + 0.7 * len);
  color /= 1.0 + dot(color, vec3(0.6));
  capsule(head, tail, wr, coc, color);
}`;

  const DROP_FS = `
#include <common>
#include <scenedepth>
in vec3 vColor;
in vec2 vLocal;
flat in float vLen;
flat in float vRad;
flat in float vSoft;
in float vDist;
out vec4 o;
void main(){
  float dx = vLocal.x - clamp(vLocal.x, 0.0, vLen);
  float d = length(vec2(dx, vLocal.y)) / vRad;
  float prof = vSoft > 0.5 ? 0.75 * exp(-d * d * 1.8) * (1.0 - 0.7 * sq(clamp(2.0 * vLocal.x / max(vLen, 1.0) - 1.0, -1.0, 1.0))) : exp(-d * d * 2.0);
  if (prof < 0.004) discard;
  float fade = saturate((sceneDistance(gl_FragCoord.xy / uViewport) - vDist) / 0.3);
  o = vec4(vColor * prof * fade, 0.0);
}`;

  const SPLASH_VS = `
${DROP_HEAD}
uniform vec4 uRock[16];
uniform int uRockN;
void main(){
  int grp = gl_InstanceID / 6, j = gl_InstanceID % 6;
  vec4 a = hashI4(uvec4(uint(grp), 3u, 5u, 9u));
  float n = floor(16.0 + a.x * 24.0), P = 8.0 / n;
  float tt = uTime + a.y * P, cyc = floor(tt / P), tau = tt - cyc * P;
  int k = int(mod(cyc, n));
  vec4 c = hashI4(uvec4(uint(grp), uint(k) + 101u, 7u, 3u));
  vec4 b = hashI4(uvec4(uint(gl_InstanceID), uint(k) + 31u, 11u, 13u));
  float born = uTime - tau, loop = born * 0.7853982;
  bool rock = a.z < 0.3 && uRockN > 0, pool = a.z > 0.68;
  vec3 p0;
  if (rock){
    vec4 R = uRock[min(int(c.x * float(uRockN)), uRockN - 1)];
    float an = c.y * TAU, rr = sqrt(c.z) * 0.6;
    p0 = vec3(R.x + cos(an) * rr * R.z, R.w - 0.05 - rr * rr * min(R.z, 1.2) * 0.45, R.y + sin(an) * rr * R.z);
  } else if (pool){
    vec2 xz = vec2(1.5, 18.5) + vec2(cos(c.y * TAU), sin(c.y * TAU)) * sqrt(c.x) * vec2(13.0, 9.5);
    if (textureLod(uNearH, clamp((xz - uNearBox.xy) * uNearBox.zw, 0.0, 1.0), 0.0).x > -0.02){ cull(); return; }
    p0 = vec3(xz.x, 0.012, xz.y);
  } else {
    vec2 xz = vec2(mix(-25.0, 22.0, c.x), mix(34.0, -2.0, c.y * c.y * 0.6 + c.y * 0.4));
    if (vnoise2(xz * vec2(0.19, 0.27) - vec2(cos(loop), sin(loop)) * 1.7) < 0.45){ cull(); return; }
    p0 = vec3(xz.x, groundH(xz) + 0.012, xz.y);
  }
  float life = (0.07 + 0.11 * c.w) * (rock ? 0.75 : 1.0);
  float u = tau / life;
  if (u >= 1.0){ cull(); return; }
  if (rock && j == 0){
    vec3 q = p0 + vec3(0.0, 0.07 + 0.05 * u, 0.0);
    vec3 lg = dropLight(q) * 0.06;
    lg *= min(1.0, 0.045 / (max(lg.r, max(lg.g, lg.b)) + 1e-4));
    vec3 col = (lg + vec3(0.02, 0.03, 0.045) + uFlAmb * 0.15) * sin(u * PI) * 0.35;
    capsule(q, q - vec3(0.02, 0.0, 0.0), 0.11 * (0.6 + u), 0.0, col);
    vSoft = 1.0;
    return;
  }
  float an = b.x * TAU;
  vec3 v0 = vec3(cos(an) * 0.6 * b.y + 0.25, (rock ? 1.1 : 0.55) + b.z * (rock ? 0.9 : 1.15), sin(an) * 0.6 * b.y);
  vec3 pos = p0 + v0 * tau + vec3(0.0, -4.9 * tau * tau, 0.0), vel = v0 + vec3(0.0, -9.8 * tau, 0.0);
  float wr = (rock ? 0.011 : 0.01) * (0.5 + b.w);
  vec3 color = (dropLight(pos + vec3(0.0, 0.1, 0.0)) * 0.2 + vec3(0.056, 0.084, 0.13) + uFlAmb * 0.45) * (1.0 - u) * (0.4 + 1.2 * b.w) * 0.66 * uBright;
  if (rock) color *= 0.45;
  if (pool){
    float big = c.w * c.w * c.w;
    color *= 0.25 + 1.1 * b.w * b.w;
    if (j == 0){
      if (c.w < 0.62){ cull(); return; }
      vec3 lean = vec3(0.3 * c.x - 0.04, 1.0, 0.25 * (b.y - 0.5));
      capsule(p0 + lean * (0.012 + 0.035 * big + 0.09 * big * big) * sin(u * PI), p0, 0.005 + 0.006 * big, 0.0, color * (0.8 + 1.1 * big)); return;
    }
    if (j == 1 && big > 0.55){
      vec3 q = p0 + vec3(0.02 + 0.05 * c.x, 0.04 + 0.14 * big * sin(min(u * 1.25, 1.0) * PI * 0.8), 0.0);
      capsule(q, q - vec3(0.0, 0.008, 0.0), 0.009 * (0.5 + big), 0.0, color * 1.4);
      return;
    }
    float reach = (0.3 + 1.5 * b.z * b.z) * (0.6 + 0.9 * big);
    pos = p0 + (pos - p0) * vec3(0.75, 0.3, 0.75) * reach + vec3(0.04 * u, 0.0, 0.0);
    vel *= vec3(0.75, 0.3, 0.75) * reach;
  }
  capsule(pos, pos - vel / 120.0 * uStretch * (rock ? 2.4 : 1.6), wr * 0.8, 0.0, color);
}`;

  const SPARK_UPDATE = `
uniform vec3 uTip, uCrotch;
uniform float uS1, uS4;
uniform int uN1, uN2;
uniform sampler2D uNearH;
uniform vec4 uNearBox;
float groundH(vec2 xz){ return max(textureLod(uNearH, clamp((xz - uNearBox.xy) * uNearBox.zw, 0.0, 1.0), 0.0).x, 0.0); }
const vec3 JET[5] = vec3[5](vec3(0.45, 1.0, 0.1), vec3(0.8, 0.65, 0.4), vec3(-0.55, 0.8, 0.25), vec3(0.3, -0.75, 0.6), vec3(-0.75, 0.4, 0.5));
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  vec4 h = rnd4(id, 1), g = rnd4(id, 2);
  if (id < uN2){
    float when = (id < uN1 ? uS1 : uS4) + h.x * h.x * 0.07;
    if (life <= 0.0){
      if (t >= when && t < when + dt * 1.01){
        int j = h.w < 0.38 ? 0 : (h.w < 0.68 ? 1 : (h.w < 0.8 ? 2 : (h.w < 0.94 ? 3 : 4)));
        if (id >= uN1) j = h.w < 0.55 ? 1 : (h.w < 0.8 ? 4 : 0);
        vec3 axis = normalize(JET[j]);
        vec3 r = sphereDir(h.yz);
        vec3 d = normalize(axis + r * (j == 0 ? 0.24 : 0.34) * sqrt(g.x));
        float sp = 2.5 + 15.0 * g.y * g.y * (j < 2 ? 1.0 : 0.65);
        pos = uTip + r * 0.09 - vec3(0.0, g.w * g.w * 1.2, 0.0);
        vel = d * sp;
        age = 0.0;
        life = (0.2 + 0.6 * g.z * g.z) * (id >= uN1 ? 0.55 : 1.0);
        float lies = h.y < 0.045 ? 1.0 : 0.0;
        if (lies > 0.5){ life = 1.4 + 1.6 * g.z; vel *= vec3(0.6, 0.5, 0.6); }
        data = vec4(g.w, h.x, 0.0, lies);
      }
      return;
    }
  } else {
    int grp = id / 14;
    float period = 0.3 + rnd4(grp, 5).x * 0.35;
    float tt = t - uS1 - 0.2 - rnd4(grp, 6).x * period;
    float cyc = floor(tt / period);
    bool born = tt >= 0.0 && tt - cyc * period < dt * 1.01 && hashI4(uvec4(uint(grp), uint(int(cyc)), 41u, 7u)).x < 0.12;
    if (born && t < 6.6 && (life <= 0.0 || age >= life)){
      vec4 r = rnd4(id, uStepIndex + 7), r2 = rnd4(id, uStepIndex + 31), c = hashI4(uvec4(uint(grp), uint(int(cyc)), 43u, 9u));
      pos = uCrotch + (c.xyz - 0.5) * vec3(0.2, 1.1, 0.2) + (r.xyz - 0.5) * 0.12 + vec3(0.0, 0.35, 0.3);
      vel = vec3((c.w - 0.3) * 1.4 + (r.w - 0.5) * 0.7, 1.4 + 2.8 * r2.x * r2.x, (r2.y - 0.45) * 0.8);
      age = 0.0;
      life = min(0.4 + 2.2 * r.z * r.z * r.z, max(7.75 - t, 0.05));
      data = vec4(r2.z, r2.w, 1.0, 0.0);
      return;
    }
  }
  if (life <= 0.0 || age >= life) return;
  if (data.z > 0.5){
    vel += (vec3(1.9, 2.2, 0.25) - vel) * 0.9 * dt + curlT(pos * 0.55 + data.x * 9.0 + vec3(0.0, -t * 0.5, data.y * 5.0)) * 6.0 * dt;
  } else {
    float drag = data.w > 0.5 ? 0.8 : 3.0;
    vel.y -= 9.8 * dt;
    vel *= exp(-drag * dt);
    vel.x += 3.4 * drag * 0.5 * dt;
    vel += curlT(pos * 0.8 + data.x * 3.0) * 4.0 * dt;
  }
  pos += vel * dt;
  float gh = groundH(pos.xz);
  if (pos.y < gh + 0.02 && vel.y < 0.0){
    pos.y = gh + 0.02;
    if (data.w > 0.5 && data.z < 0.5){ vel.y *= -0.25; vel.xz *= 0.5; if (vel.y < 0.5) vel = vec3(0.0); }
    else age = life;
  }
}`;

  const SPARK_LOOK = `
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float flick = 0.65 + 0.35 * sin(age * (21.0 + 50.0 * data.x) + data.y * 40.0);
  if (data.z > 0.5){
    float b = data.y * data.y * data.y;
    color = blackbodyColor(mix(1950.0, 1100.0, u)) * (0.4 + 4.5 * b) * flick * (1.0 - smoothstep(0.45, 1.0, u)) * smoothstep(0.0, 0.08, age);
    size = 0.004 + 0.016 * data.x * data.x * data.x * data.x;
    stretch = 2.8;
    return;
  }
  vec3 hot = blackbodyColor(mix(2200.0, 1100.0, pow(u, 0.6)));
  color = mix(hot, vec3(0.85, 0.85, 1.0), 0.6 * exp(-age * 60.0)) * mix(1.6, 0.25, pow(u, 0.45)) * (0.008 + 1.5 * pow(data.y, 6.0)) * flick * (1.0 - smoothstep(0.6, 1.0, u));
  size = 0.0028 + 0.013 * data.x * data.x * data.x;
  stretch = 2.6;
  if (data.w > 0.5){
    float rest = 1.0 - smoothstep(0.1, 1.2, length(vel));
    color = mix(color, blackbodyColor(1250.0 + 250.0 * flick) * (0.1 + 0.7 * data.y * data.y) * flick * (1.0 - smoothstep(0.35, 0.9, u)), max(rest, smoothstep(0.25, 0.7, u)));
    stretch = mix(stretch, 0.6, rest);
  }
}`;

  const SPLINTER_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aOff;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aInfo;
layout(location = 5) in vec4 aVel;
uniform float uPixelScale;
out vec3 vW; out vec3 vN; out vec3 vL; out vec3 vLN; out vec4 vI;
out float vEnd;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  float len = min(aOff.w, mix(19.0, 46.0, aInfo.w) * length(aOff.xyz - uCamPos) / uPixelScale);
  vec3 view = normalize(aOff.xyz - uCamPos), axis = qrot(aQuat, vec3(1.0, 0.0, 0.0));
  float seen = len * length(axis - view * dot(axis, view)) * uPixelScale / length(aOff.xyz - uCamPos);
  vec3 q = qrot(aQuat, aPos * len * smoothstep(3.5, 7.0, seen));
  float aligned = dot(axis, aVel.xyz) / max(length(aVel.xyz), 1e-3);
  q += aVel.xyz * (dot(q, aVel.xyz) > 0.0 ? 0.011 : -0.011) * aligned * aligned;
  vec3 p = q + aOff.xyz;
  vW = p; vN = qrot(aQuat, aNormal); vL = aPos; vLN = aNormal; vI = aInfo;
  vEnd = smoothstep(0.6, 0.95, abs(dot(qrot(aQuat, vec3(1.0, 0.0, 0.0)), normalize(aOff.xyz - uCamPos))));
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

  const SPLINTER_FS = `
#include <noise>
#include <noisetex>
#include <color>
#include <camera>
#include <sdf>
#include <pbr>
${LIT}
uniform vec4 uStrikeLamp;
in vec3 vW; in vec3 vN; in vec3 vL; in vec3 vLN; in vec4 vI; in float vEnd;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vW);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float bark = max(smoothstep(0.55, 0.85, vLN.y), 0.85 * step(0.62, fract(vI.y * 5.37)) * (1.0 - vI.w));
  float grain = textureLod(uNoise, vec3(vL.x * 0.9, vL.y * 9.0, vL.z * 9.0) + vI.y, 0.0).g;
  float split = textureLod(uNoise, vec3(vL.x * 0.6, vL.y * 30.0, vL.z * 30.0) + vI.y * 1.7, 0.0).b;
  vec3 wood = mix(vec3(0.05, 0.043, 0.035), mix(vec3(0.095, 0.066, 0.04), vec3(0.14, 0.1, 0.058), vI.w), vI.z) * (0.3 + 1.4 * grain) * (0.45 + 1.1 * smoothstep(0.3, 0.7, split));
  float endFace = smoothstep(0.6, 0.85, abs(vLN.x));
  wood = mix(wood, mix(vec3(0.07, 0.058, 0.045), vec3(0.24, 0.18, 0.11), vI.z) * (0.45 + 1.1 * textureLod(uNoise, vec3(vL.y * 40.0, vL.z * 40.0, vI.y), 0.0).a), 0.3 * endFace);
  vec3 alb = mix(wood, vec3(0.034, 0.025, 0.018) * (0.35 + 1.4 * grain) * (0.6 + 0.8 * split), bark);
  vec3 col = stormLight(vW, n, v, alb, 0.62, vec3(0.03), 1.0, 0.75);
  vec3 sl = uStrikeLamp.xyz - vW;
  float sd2 = dot(sl, sl);
  col += shadeGGX(n, v, sl * inversesqrt(sd2), alb, 0.7, vec3(0.03)) * vec3(0.7, 0.72, 1.0) * uStrikeLamp.w * 0.55 / (sd2 + 0.8);
  vec3 wrap = vec3(0.0);
  for (int i = 0; i < 3; i++){
    vec3 L = uTLP[i].xyz - vW;
    wrap += uTLC[i] / (dot(L, L) + 30.0);
  }
  col += alb * wrap * 0.09 * (0.5 + 0.5 * dot(n, v)) * (0.6 + 0.4 * n.y);
  col += alb * vec3(0.7, 0.72, 1.0) * uStrikeLamp.w * vI.w * 0.009 * (0.25 + 1.5 * sq(1.0 - abs(dot(n, v))));
  col += alb * vec3(0.8, 0.8, 1.0) * uStrikeLamp.w * (1.0 - vI.w) * vI.z * (1.0 - bark) * 0.04;
  col += (vec3(0.005, 0.005, 0.0065) + uFlAmb * 0.6 + uTLC[0] * 0.0015) * (0.25 + 1.5 * grain) * (0.6 + 0.8 * split) * (0.65 + 0.35 * max(n.y, 0.0));
  col *= (1.0 - 0.65 * endFace) * (1.0 - 0.6 * vEnd);
  col /= 1.0 + col * mix(6.0, 2.2, vI.w);
  float spot = smoothstep(0.7, 0.96, textureLod(uNoise, vec3(vL.x * 3.0, vL.y * 40.0, vL.z * 40.0) + vI.y * 3.1, 0.0).r);
  col += blackbodyColor(1250.0) * vI.x * spot * smoothstep(0.36, 0.47, -vL.x) * 0.16 * (1.0 - vI.w);
  o = vec4(col, 1.0);
}`;

  const FIRE_SOURCE = `
uniform vec3 uFireA, uTipP;
uniform float uStrikeT;
uniform vec4 uVent[12];
uniform vec4 uScar[4];
uniform vec4 uCapA[24]; uniform vec4 uCapB[24]; uniform int uCapN;
float clearOfLimbs(vec3 p){
  float d = 1e3;
  for (int i = 0; i < 24; i++){
    if (i >= uCapN) break;
    vec3 pa = p - uCapA[i].xyz, ba = uCapB[i].xyz - uCapA[i].xyz;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    d = min(d, length(pa - ba * h) - uCapA[i].w);
  }
  return smoothstep(0.0, 0.2, d);
}
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  float since = t - uStrikeT;
  if (since < 0.0) return;
  float n = gnoise(p * 6.0 + vec3(0.0, -t * 3.0, 0.0));
  float n2 = gnoise(p * 11.0 + vec3(t * 2.0, -t * 4.0, 0.0));
  if (since < 1.6 && s.x < 0.2) s.z *= exp(-1.3 * dt);
  if (since < 0.22){
    vec3 a = uTipP, b = uFireA + vec3(0.0, 0.8, 0.0);
    vec3 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    float d = length(pa - ba * h) - 0.3 - 0.3 * n;
    float m = smoothstep(0.18, -0.06, d) * smoothstep(-0.25, 0.45, n) * smoothstep(0.3, 0.02, (pa - ba * h).z);
    if (m > 0.0){
      s.z = max(s.z, m * 0.45 * clearOfLimbs(p) * smoothstep(0.0, 0.4, n2 + 0.3));
      vec3 out3 = normalize(pa - ba * h + vec3(0.001, 0.2, 0.2));
      addVel += (out3 + vec3(n, n2, n - n2) * 2.4) * 9.0 * m * dt / 0.16;
    }
  }
  if (since > 0.12 && since < 3.0){
    float k = smoothstep(0.12, 0.3, since) * (1.0 - smoothstep(1.7, 3.0, since));
    for (int i = 0; i < 4; i++){
      float fi = float(i);
      float puff = smoothstep(-0.05, 0.45, gnoise(vec3(t * 2.7, fi * 4.1, 0.2)));
      float m = smoothstep(0.2, 0.03, length((p - uScar[i].xyz) * vec3(1.0, 0.8, 1.0)) + 0.06 * n2) * k * puff;
      if (m > 0.0){
        s.z = max(s.z, 0.34 * m);
        addVel += vec3(1.0 + n, 3.2, 0.7 + 0.5 * n2) * m * dt * 3.0;
      }
    }
  }
  float ramp = smoothstep(0.08, 0.75, since) * (1.0 - 0.36 * smoothstep(4.8, 6.7, t)) * (1.0 - smoothstep(7.0, 7.7, t));
  if (ramp <= 0.0) return;
  for (int i = 0; i < 12; i++){
    vec4 V = uVent[i];
    float fi = float(i);
    vec3 c = V.xyz + vec3(0.05 * sin(t * 3.1 + fi * 2.0), 0.07 * sin(t * 2.3 + fi * 1.7), 0.03 * sin(t * 2.9 + fi));
    vec3 q = (p - c) * vec3(1.25, 0.7, 1.25);
    float m = smoothstep(V.w, V.w * 0.3, length(q) + 0.07 * n) * (1.0 - 0.55 * smoothstep(1.1, 2.4, V.y - uFireA.y));
    if (m > 0.0){
      float beat = 0.5 + 2.1 * sq(saturate(0.4 + 1.1 * gnoise(vec3(t * 3.1, fi * 7.1, 0.37))));
      float pat = smoothstep(-0.5, 0.4, gnoise(vec3(p.x * 4.0, p.y * 1.3 - t * 2.6, p.z * 4.0)));
      s.y += 36.0 * m * beat * pat * ramp * dt;
      s.x = max(s.x, (0.78 + 0.6 * pat) * m * sqrt(ramp) * saturate(0.2 + 1.2 * beat));
      s.z += m * (0.5 + 1.6 * smoothstep(6.1, 6.8, t)) * dt * ramp * (0.3 + pat);
      addVel.y += 34.0 * m * dt * beat;
      addVel.x += 6.0 * m * dt * beat * saturate(0.3 + n);
      addVel.z += 0.9 * m * dt;
    }
  }
  float high = p.y - uFireA.y;
  float lift = smoothstep(2.1, 3.8, high + 0.9 * gnoise(vec3(p.x * 1.7, p.y * 0.5 - t * 1.7, p.z * 1.7)));
  if (lift > 0.0){ s.x *= exp(-dt * 8.0 * lift); s.y *= exp(-dt * 6.0 * lift); }
  if (high > 2.2) s.z *= exp(-dt * 2.6 * smoothstep(2.2, 4.6, high));
  float on = smoothstep(0.6, 1.9, since) * (1.0 - smoothstep(6.6, 7.4, t));
  if (on <= 0.0) return;
  vec3 A = uFireA + vec3(0.1, 1.15, -0.1), ba = vec3(3.0, 4.0, -0.3);
  float h = clamp(dot(p - A, ba) / dot(ba, ba), 0.0, 1.0);
  vec3 off = vec3(gnoise(p * 1.1 + vec3(0.0, -t * 1.4, 0.0)), 0.6 * gnoise(p * 1.4 + vec3(3.0, -t * 1.2, 5.0)), gnoise(p * 1.1 + vec3(7.0, -t * 1.4, 0.0)));
  float r = length(p - A - ba * h + off * (0.06 + 0.75 * h * h));
  float wide = 0.18 + 0.46 * h;
  float column = smoothstep(wide, wide * 0.3, r) * (1.0 - smoothstep(0.3, 0.85, h)) * on;
  if (column > 0.0){
    vec3 rise = p - vec3(1.15, 1.3, 0.0) * t;
    float puff = smoothstep(-0.25, 0.45, gnoise(rise * 1.9) + 0.6 * gnoise(rise * 4.1));
    s.z = max(s.z, column * (0.35 + 1.35 * puff) * (1.0 - 0.6 * h));
    addVel += vec3(2.4, 4.0, 0.0) * column * dt;
  }
}`;

  const FIRE_MEDIUM = `
#include <fxdetail>
#include <noisetex>
#include <flame>
uniform float uDensity;
uniform vec3 uGlowCol;
uniform vec3 uGlowPos;
uniform float uEmit;
uniform vec3 uFirePos;
uniform float uFireI;
uniform float uFireT;
uniform float uBurst;
uniform float uGrey;
uniform float uBig;
uniform float uMod, uHot;
uniform float uSpread;
uniform vec2 uSplit, uSide;
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  float high = p.y - uFirePos.y;
  float smoke = uDensity * smoothstep(0.02, 0.4, s.z) * (0.12 + min(s.z, 1.3)) * (1.0 - 0.6 * smoothstep(1.8, 5.2, high));
  sigmaT = smoke;
  vec3 wood = mix(vec3(0.13, 0.12, 0.115), vec3(0.045, 0.036, 0.03), smoothstep(0.04, 0.45, s.x));
  vec3 vp = p * vec3(1.6, 1.1, 1.6) - vec3(1.6, 1.9, 0.0) * uFireT;
  float steam = smoothstep(0.45, 0.66, textureLod(uNoise, vp * 0.27, 0.0).b) * (1.0 - smoothstep(0.05, 0.3, s.x)) * smoothstep(0.0, 0.004, uFireI)
              * (1.0 - smoothstep(1.3, 2.6, high));
  albedo = mix(mix(wood, vec3(0.06, 0.06, 0.068), uGrey), vec3(0.085, 0.085, 0.098), max(steam * (1.0 - 0.4 * uGrey), uBurst * (1.0 - smoothstep(0.05, 0.3, s.x))));
  vec3 Fp = uFirePos + vec3(0.0, -0.2, 0.3) - p;
  emission = albedo * sigmaT * vec3(1.0, 0.36, 0.08) * uFireI / (0.5 + dot(Fp, Fp));
  vec3 D = uGlowPos - p;
  emission += albedo * sigmaT * uGlowCol * (8.0 / (8.0 + dot(D, D)) + 0.25);
  if (s.x < 0.14 && s.w < 0.02) return;
  vec2 fl = fxFlame(p, s.x, uFireT, 0.115, 2.5);
  float body = fl.x * smoothstep(0.1, 0.34, s.x) * (1.0 - smoothstep(uSpread, uSpread + 0.25, abs(dot(p.xz - uSplit, uSide))));
  float up = max(high + 0.25, 0.0);
  vec3 tq = vec3(p.x - 0.35 * up, (p.y - uFireT * 2.3) * 0.3, p.z);
  float tongue = textureLod(uNoise, tq * 0.31 + 0.13, 0.0).b * 0.72 + textureLod(uNoise, tq * vec3(0.83, 1.0, 0.83) + 0.57, 0.0).b * 0.28;
  body *= smoothstep(0.0, 0.085, tongue - 0.36 - 0.2 * smoothstep(0.1, 2.5, up));
  vec3 flame = blackbodyColor(mix(1330.0, 1980.0, fl.y)) * uEmit * (0.2 + 0.8 * fl.y);
  float fe = 1.5 * min(body, 1.0);
  albedo = albedo * smoke / max(smoke + fe, 1e-4);
  sigmaT = smoke + fe;
  emission += flame * 2.3 * body;
}`;

  const AIRSCATTER = `
#include <common>
#include <noise>
#include <camera>
#include <scenedepth>
uniform vec4 uSP[64];
uniform vec4 uSC[64];
uniform int uSN;
uniform float uTime;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 rd = rayDir(gl_FragCoord.xy);
  float sd = min(sceneDistance(uv), 3000.0);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 64; i++){
    if (i >= uSN) break;
    vec3 L = uSP[i].xyz - uCamPos;
    float t0 = dot(L, rd);
    float h = sqrt(max(dot(L, L) - t0 * t0, 0.0) + uSP[i].w * uSP[i].w);
    float lam = uSC[i].w;
    float reach = exp(-h / lam) + 0.1 * exp(-h / (lam * 4.0));
    if (reach < 0.012) continue;
    float m = clamp(t0, 0.0, sd);
    float fm = atan((m - t0) / h);
    float I = (1.3 * (fm - atan(-t0 / h)) + 0.45 * (atan((sd - t0) / h) - fm)) / h;
    sum += uSC[i].rgb * I * reach;
  }
  vec3 q = uCamPos + rd * min(sd, 35.0);
  float sheet = vnoise2(vec2(q.x * 0.22 + q.z * 0.07 - uTime * 0.75, q.y * 0.045 + uTime * 0.4));
  o = vec4(sum * (0.8 + 0.4 * sheet), sd);
}`;

  const AIR_UP = `
#include <common>
#include <scenedepth>
uniform sampler2D uTex;
uniform vec2 uHalf;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float d = min(sceneDistance(uv), 3000.0);
  vec2 hp = uv * uHalf - 0.5;
  vec2 base = floor(hp), f = hp - base;
  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  for (int j = 0; j < 4; j++){
    vec2 k = vec2(float(j & 1), float(j >> 1));
    vec4 s = texelFetch(uTex, ivec2(clamp(base + k, vec2(0.0), uHalf - 1.0)), 0);
    float w = (k.x > 0.5 ? f.x : 1.0 - f.x) * (k.y > 0.5 ? f.y : 1.0 - f.y) / (0.03 + abs(s.a - d) / max(d, 1.0)) + 1e-5;
    sum += s.rgb * w;
    wsum += w;
  }
  o = vec4(sum / wsum, 0.0);
}`;

  const MIST = `
#include <common>
#include <noise>
#include <noisetex>
#include <camera>
#include <scenedepth>
uniform float uTime;
uniform vec3 uBase, uFlAmb;
uniform vec3 uStrikeVeil;
uniform vec4 uFlP[3], uTLP[8];
uniform vec3 uFlC[3], uTLC[8];
out vec4 o;
const vec3 SUN = vec3(-0.4, 0.2, -0.89);
float shaft(float az, float el, float c, float w){
  float lean = (0.16 - el) * 0.45;
  float x = (az - c - lean) / w;
  if (abs(x) > 2.0) return 0.0;
  float ragged = textureLod(uNoise, vec3((az - lean) * 3.1, el * 0.9, 0.19), 0.0).r;
  float fall = textureLod(uNoise, vec3((az - lean) * 17.0, el * 1.8 + uTime * 0.11, 0.71), 0.0).g;
  float fall2 = textureLod(uNoise, vec3((az - lean) * 17.0, el * 1.8 + (uTime - 8.0) * 0.11, 0.71), 0.0).g;
  fall = mix(fall, fall2, smoothstep(6.5, 8.0, uTime));
  return exp(-x * x * 1.6) * smoothstep(0.22, 0.8, ragged) * (0.8 + 0.4 * fall) * smoothstep(0.19, 0.05, el) * smoothstep(-0.006, 0.014, el);
}
float mistAt(vec3 p, float tm){
  float r = length(p.xz);
  float tarn = smoothstep(1.35, 0.55, length((p.xz - vec2(1.5, 18.5)) / vec2(15.0, 11.0)));
  float farK = smoothstep(40.0, 85.0, r);
  float top = mix(0.95, 2.2 + 3.0 * smoothstep(70.0, 200.0, r), farK);
  if (farK > 0.0) top *= mix(1.0, clamp(1.0 + 1.7 * (textureLod(uNoise, vec3(p.x * 0.028 - tm * 0.016, 0.57, p.z * 0.024), 0.0).r - 0.5), 0.55, 1.75), farK);
  float h = p.y / top;
  float valley = smoothstep(165.0, 195.0, r) * (1.0 - smoothstep(228.0, 262.0, r));
  if (valley > 0.0 && p.y < 18.0){
    vec3 w = vec3(p.x * 0.013 - tm * 0.012, p.y * 0.05, p.z * 0.02);
    float vb = smoothstep(0.4, 0.72, textureLod(uNoise, w, 0.0).b + 0.35 * (textureLod(uNoise, w * 3.7, 0.0).r - 0.5));
    return valley * vb * 0.056 * exp(-pow(max(p.y - 1.0, 0.0) / 7.5, 2.0)) * smoothstep(-0.3, 0.3, p.y);
  }
  if (h > 1.6 || (tarn <= 0.0 && farK <= 0.0)) return 0.0;
  vec3 q = vec3(p.x * 0.06 - tm * 0.07, p.y * 0.12, p.z * 0.11 - tm * 0.02) * mix(1.6, 0.45, farK);
  float bank = textureLod(uNoise, q * 0.5, 0.0).b;
  float wisp = textureLod(uNoise, q * 1.9 + vec3(tm * 0.03, 0.0, 0.37), 0.0).r;
  float d = smoothstep(0.5, 0.78, bank + 0.45 * (wisp - 0.5));
  d *= exp(-h * h * 2.2) * smoothstep(-0.3, 0.15, p.y);
  float loch = smoothstep(1.3, 0.8, length((p.xz - vec2(10.0, -74.0)) / vec2(54.0, 44.0)));
  float streak = smoothstep(0.6, 0.86, textureLod(uNoise, vec3(p.x * 0.011 - tm * 0.035, 0.31, p.z * 0.07), 0.0).r);
  return d * (tarn * (1.0 - farK) * 0.034 + farK * 0.037 * (1.0 - smoothstep(230.0, 320.0, r)) * (1.0 - loch * (0.65 - 0.45 * streak)));
}
float rag(vec3 q, vec3 c, vec3 r){ q = (q - c) / r; return exp(-1.4 * dot(q, q)); }
float scudAt(vec3 p, float tm){
  vec3 q = p - vec3(150.0, 0.0, -330.0);
  if (q.y < 6.0 || q.y > 120.0) return 0.0;
  vec3 w = vec3(p.x - tm * 4.0, p.y - tm * 0.4, p.z);
  vec3 bend = (textureLod(uNoise, w * vec3(0.0052, 0.009, 0.0052) + 0.21, 0.0).rgb - vec3(0.74, 0.48, 0.5)) * vec3(70.0, 34.0, 40.0);
  q += bend;
  float env = rag(q, vec3(58.0, 78.0, -26.0), vec3(86.0, 17.0, 34.0)) * 0.8;
  env = max(env, rag(q, vec3(92.0, 41.0, 46.0), vec3(80.0, 13.0, 30.0)));
  env = max(env, rag(q, vec3(-62.0, 33.0, 34.0), vec3(62.0, 11.0, 28.0)));
  env = max(env, rag(q, vec3(8.0, 24.0, 62.0), vec3(60.0, 9.0, 24.0)) * 0.7);
  if (env < 0.03) return 0.0;
  vec4 a = textureLod(uNoise, w * vec3(0.009, 0.017, 0.012), 0.0), b = textureLod(uNoise, w * vec3(0.026, 0.045, 0.034) + 0.31, 0.0), c = textureLod(uNoise, w * vec3(0.075, 0.12, 0.09) + 0.67, 0.0);
  float n = (a.b - 0.5) * 1.1 + (b.g - 0.48) * 0.6 + (c.g - 0.48) * 0.32 + (b.b - 0.5) * 0.4;
  return env * smoothstep(0.24, -0.3, 0.5 - env * 0.86 - n);
}
uniform int uScudN;
vec4 scud(vec3 rd, float tmax, float seam){
  float az = atan(rd.x, -rd.z), el = rd.y;
  if (az < 0.02 || az > 0.95 || el < 0.03 || el > 0.3) return vec4(0.0);
  int N = uScudN;
  float t0 = 270.0, t1 = min(tmax, 470.0), T = 1.0;
  if (t1 <= t0) return vec4(0.0);
  float dt = 200.0 / float(N);
  vec3 col = vec3(0.0);
  vec3 L1 = normalize(vec3(-0.8, 0.45, 0.1));
  for (int i = 0; i < N; i++){
    float t = t0 + (float(i) + 0.5) * dt;
    if (t > t1 || T < 0.02) break;
    vec3 p = uCamPos + rd * t;
    float d = scudAt(p, uTime);
    if (seam > 0.0) d = mix(d, scudAt(p, uTime - 8.0), seam);
    if (d <= 0.0) continue;
    float s1 = scudAt(p + L1 * 7.0, uTime);
    vec3 L = uBase * 0.78 + vec3(0.024, 0.0235, 0.021) * exp(-2.6 * s1);
    vec3 hot = uStrikeVeil * 1.2;
    for (int j = 0; j < 8; j++){
      vec3 v = uTLP[j].xyz - p;
      hot += uTLC[j] * 0.05 / (dot(v, v) + 400.0);
    }
    L += hot * exp(-1.1 * s1) / (1.0 + dot(hot, vec3(0.2126, 0.7152, 0.0722)) / 0.12);
    float a = 1.0 - exp(-d * dt * 0.052);
    col += T * a * L;
    T *= 1.0 - a;
  }
  float in_ = smoothstep(0.02, 0.09, az) * smoothstep(0.95, 0.85, az) * smoothstep(0.03, 0.05, el);
  return vec4(col, 1.0 - T) * in_ * 0.86;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 rd = rayDir(gl_FragCoord.xy);
  float tmax = min(sceneDistance(uv), 300.0);
  float t0 = 9.0, t1 = tmax;
  if (abs(rd.y) > 1e-4){
    float a = (-0.4 - uCamPos.y) / rd.y, b = (17.0 - uCamPos.y) / rd.y;
    t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b));
  }
  vec3 veil = vec3(0.0);
  float veilA = 0.0;
  if (sceneDistance(uv) > 420.0 && rd.y > -0.01 && rd.y < 0.22){
    float az = atan(rd.x, -rd.z), el = asin(clamp(rd.y, -1.0, 1.0));
    veilA = saturate(0.45 * shaft(az, el, -0.62, 0.11) + 0.35 * shaft(az, el, -0.24, 0.05) + 0.55 * shaft(az, el, 0.64, 0.13));
    if (veilA > 0.0){
      vec3 L = uBase * 0.3 + uFlAmb * 1.2;
      for (int j = 0; j < 3; j++){
        float mu = max(dot(rd, normalize(uFlP[j].xyz - uCamPos)), 0.0);
        L += uFlC[j] * 0.8 * pow(mu, 12.0);
      }
      veil = L * veilA;
    }
  }
  {
    vec4 rag = scud(rd, sceneDistance(uv), smoothstep(6.5, 8.0, uTime));
    veil = rag.rgb + veil * (1.0 - rag.a);
    veilA = 1.0 - (1.0 - rag.a) * (1.0 - veilA);
  }
  if (t1 <= t0){ o = vec4(veil, veilA); return; }
  const int N = 30;
  const float jit = 0.5;
  float seam = smoothstep(6.5, 8.0, uTime);
  float ratio = t1 / t0;
  float T = 1.0, prev = t0;
  vec3 col = vec3(0.0);
  for (int i = 0; i < N; i++){
    float next = t0 * pow(ratio, float(i + 1) / float(N));
    float t = mix(prev, next, jit);
    float len = next - prev;
    prev = next;
    vec3 p = uCamPos + rd * t;
    float d = mistAt(p, uTime);
    if (seam > 0.0) d = mix(d, mistAt(p, uTime - 8.0), seam);
    if (d <= 0.0) continue;
    float mu0 = max(dot(rd, SUN), 0.0);
    vec3 L = uBase * mix(0.5, 0.8, smoothstep(50.0, 140.0, length(p.xz))) + vec3(0.036, 0.026, 0.022) * mu0 * mu0 * mu0 * smoothstep(20.0, 60.0, length(p.xz));
    float farMix = mix(0.25, 1.0, smoothstep(30.0, 70.0, length(p.xz)));
    vec3 flashL = uFlAmb * 0.95;
    for (int j = 0; j < 3; j++){
      vec3 v = uFlP[j].xyz - p;
      float mu = max(dot(rd, normalize(v)), 0.0);
      flashL += uFlC[j] * (0.28 + 0.75 * mu * mu * mu * mu) * farMix;
    }
    L += flashL / (1.0 + dot(flashL, vec3(0.2126, 0.7152, 0.0722)) / 0.03);
    vec3 lit = vec3(0.0);
    for (int j = 0; j < 8; j++){
      vec3 v = uTLP[j].xyz - p;
      lit += uTLC[j] * 0.09 / (dot(v, v) + 80.0);
    }
    L += lit * farMix;
    L += uStrikeVeil * smoothstep(110.0, 190.0, length(p.xz));
    float a = 1.0 - exp(-d * len);
    col += T * a * L;
    T *= 1.0 - a;
  }
  o = vec4(col + T * veil, 1.0 - T * (1.0 - veilA));
}`;

  const COMPOSITE = `
uniform sampler2D uTex;
uniform vec2 uViewport;
out vec4 o;
void main(){ o = textureLod(uTex, gl_FragCoord.xy / uViewport, 0.0); }`;

  const HAZE = `
#include <noise>
uniform sampler2D uAux;
uniform vec2 uViewport;
uniform float uTime, uStrength;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float heat = max(textureLod(uAux, uv, 0.0).g, 0.6 * textureLod(uAux, uv - vec2(0.0, 0.035), 0.0).g);
  float k = smoothstep(0.02, 0.6, heat) * uStrength;
  vec2 q = uv * vec2(uViewport.x / uViewport.y, 0.6) * 55.0 + vec2(0.0, -uTime * 7.0);
  vec2 n = vec2(vnoise2(q) - 0.5, vnoise2(q + 31.0) - 0.5) + 0.5 * vec2(vnoise2(q * 2.3 + vec2(0.0, -uTime * 11.0)) - 0.5, vnoise2(q * 2.3 + 17.0) - 0.5);
  o = vec4(n * vec2(1.0, 0.6) * k * 0.0045, 0.0, 0.0);
}`;

  const PLUME = `
#include <common>
#include <noisetex>
#include <camera>
#include <scenedepth>
#include <sdf>
${SLOT_GLSL}
uniform vec3 uA, uB;
uniform float uTime, uAmount;
uniform vec3 uFirePos, uFireCol, uSky, uFlashPos, uFlashCol;
out vec4 o;
float dens(vec3 p, out float steam){
  vec3 ba = uB - uA;
  float h = clamp(dot(p - uA, ba) / dot(ba, ba), 0.0, 1.0);
  vec3 q = p - vec3(2.3, 1.25, -0.3) * uTime;
  vec3 w = textureLod(uCurl, q * 0.12, 0.0).xyz - 0.5 + 0.5 * (textureLod(uCurl, q * 0.33 + 0.5, 0.0).xyz - 0.5);
  float R = 0.3 + 2.5 * h;
  float rad = length(p - uA - ba * h + w * (0.6 + 4.4 * h));
  float shape = 1.0 - smoothstep(R * 0.2, R, rad);
  steam = 0.0;
  if (shape <= 0.0) return 0.0;
  vec4 n = textureLod(uNoise, q * 0.21, 0.0);
  float m = textureLod(uNoise, q * 0.61 + 0.31, 0.0).a;
  steam = smoothstep(0.55, 0.68, textureLod(uNoise, q * 0.33 + 0.67, 0.0).b);
  float roll = 0.5 + 0.45 * smoothstep(0.3, 0.75, n.r * 0.7 + m * 0.4 - 0.05);
  return shape * roll * smoothstep(0.0, 0.14, h) * (1.0 - smoothstep(0.35, 1.0, h)) * uAmount;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 rd = rayDir(gl_FragCoord.xy);
  vec3 r = raySegment(uCamPos, rd, uA, uB);
  float reach = 1.4 + 4.8 * r.z;
  o = vec4(0.0);
  if (r.x > reach) return;
  float half_ = sqrt(reach * reach - r.x * r.x);
  float t0 = r.y - half_, t1 = min(r.y + half_, sceneDistance(uv));
  if (t1 <= t0) return;
  const int N = 22;
  float dt = (t1 - t0) / float(N);
  float T = 1.0;
  vec3 col = vec3(0.0);
  float fwd = max(dot(rd, SLOT_SUN), 0.0);
  vec3 slotLight = vec3(0.05, 0.041, 0.032) * (0.3 + 1.6 * fwd * fwd * fwd * fwd);
  for (int i = 0; i < N; i++){
    vec3 p = uCamPos + rd * (t0 + (float(i) + 0.5) * dt);
    float steam, dummy;
    float d = dens(p, steam);
    if (d <= 0.002) continue;
    float a = 1.0 - exp(-d * mix(2.1, 0.8, smoothstep(2.0, 12.0, length(p - uA))) * dt);
    vec3 alb = mix(vec3(0.115, 0.108, 0.102), vec3(0.18, 0.187, 0.196), steam);
    vec3 F = uFirePos - p, Lf = uFlashPos - p;
    float sf = exp(-2.2 * dens(p + normalize(F) * 0.55, dummy));
    float ss = exp(-1.8 * dens(p + vec3(0.0, 0.6, 0.0), dummy));
    vec3 light = uSky * (0.35 + 0.75 * ss) + uFireCol * (0.3 + 0.9 * sf) / (2.0 + dot(F, F))
               + uFlashCol * (0.4 + 0.6 * ss) / (30.0 + dot(Lf, Lf)) + slotLight * (0.35 + 0.65 * ss);
    col += T * a * alb * light;
    T *= 1.0 - a;
    if (T < 0.03) break;
  }
  o = vec4(col, 1.0 - T);
}`;

  const CHAN_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec4 aA;
layout(location = 1) in vec4 aB;
layout(location = 2) in vec4 aC;
layout(location = 3) in vec4 aH;
layout(location = 4) in vec4 aW;
uniform float uPixelScale, uCoreOnly;
out vec2 vLocal;
flat out float vLen;
flat out vec2 vRad;
flat out vec3 vCore;
flat out vec3 vHalo;
flat out vec4 vP;
flat out vec2 vArc;
flat out vec2 vDist;
void main(){
  vec4 ca = uViewProj * vec4(aA.xyz, 1.0), cb = uViewProj * vec4(aB.xyz, 1.0);
  if (ca.w < 0.05 || cb.w < 0.05){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = (ca.xy / ca.w * 0.5 + 0.5) * uViewport, sb = (cb.xy / cb.w * 0.5 + 0.5) * uViewport;
  float ra = aA.w * uPixelScale / ca.w, rb = aB.w * uPixelScale / cb.w;
  vec3 core = aC.rgb;
  float rmax = max(ra, rb);
  const float RMIN = 0.7;
  if (rmax < RMIN){ core *= rmax / RMIN; ra = RMIN; rb = RMIN; rmax = RMIN; }
  ra = max(ra, 0.4); rb = max(rb, 0.4);
  vec2 d = sb - sa; float len = length(d);
  vec2 ax = len > 1e-3 ? d / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  float ext = rmax * 3.0 + 3.0;
  if (uCoreOnly < 0.5){
    if (aW.x > 0.0) ext = max(ext, (rmax * 3.0 + 2.0) * 2.5);
    if (aW.y > 0.0) ext = max(ext, (rmax * 9.0 + 9.0) * 2.3);
  }
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext, ext, corner.y));
  vec2 p = sa + ax * local.x + ay * local.y;
  float z = mix(ca.z / ca.w, cb.z / cb.w, corner.x), w = mix(ca.w, cb.w, corner.x);
  float full = length(aB.xyz - aA.xyz) * uPixelScale / (0.5 * (ca.w + cb.w));
  core *= mix(1.0, 1.45, smoothstep(1.3, 3.0, full / max(len, 1.0)));
  vLocal = local; vLen = len; vRad = vec2(ra, rb); vCore = core; vHalo = aH.rgb; vP = aW;
  vArc = vec2(aC.w, aH.w); vDist = vec2(length(aA.xyz - uCamPos), length(aB.xyz - uCamPos));
  gl_Position = vec4((p / uViewport * 2.0 - 1.0) * w, z * w, w);
}`;

  const CHAN_HEAD = `
#include <common>
#include <noise>
#include <camera>
#include <sky>
#include <scenedepth>
in vec2 vLocal;
flat in float vLen;
flat in vec2 vRad;
flat in vec3 vCore;
flat in vec3 vHalo;
flat in vec4 vP;
flat in vec2 vArc;
flat in vec2 vDist;
out vec4 o;
float seen(float h){
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  return saturate((sd - mix(vDist.x, vDist.y, h)) / abs(vP.w) + 0.5);
}
float openSky(){ return vP.w < 0.0 ? 1.0 - fxRidges(rayDir(gl_FragCoord.xy)).a : 1.0; }`;

  const CHAN_FS = CHAN_HEAD + `
float erfA(float x){ float a = abs(x); float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108))); t *= t; t *= t; return sign(x) * (1.0 - 1.0 / t); }
float lineK(float x, float len, float y, float k){ return exp(-sq(y * k)) * 0.5 * (erfA(x * k) + erfA((len - x) * k)); }
void main(){
  float h = vLen > 1e-3 ? clamp(vLocal.x / vLen, 0.0, 1.0) : 0.0;
  float r = mix(vRad.x, vRad.y, h);
  float g1 = vP.x > 0.0 ? lineK(vLocal.x, vLen, vLocal.y, 1.0 / (r * 3.0 + 2.0)) : 0.0;
  float g2 = vP.y > 0.0 ? lineK(vLocal.x, vLen, vLocal.y, 1.0 / (r * 9.0 + 9.0)) : 0.0;
  o = vec4(vHalo * (g1 * vP.x + g2 * vP.y) * mix(0.35, 1.0, seen(h)) * openSky(), 0.0);
}`;

  const CORE_FS = CHAN_HEAD + `
void main(){
  float h = vLen > 1e-3 ? clamp(vLocal.x / vLen, 0.0, 1.0) : 0.0;
  float r = mix(vRad.x, vRad.y, h);
  float arc = mix(vArc.x, vArc.y, h);
  float far = step(0.0, vP.z);
  float kink = far * ((vnoise2(vec2(arc * 4.0, vP.z)) - 0.5) + 0.55 * (vnoise2(vec2(arc * 11.0, vP.z + 3.7)) - 0.5) + 0.6 * (vnoise2(vec2(arc * 1.3, vP.z + 9.1)) - 0.5));
  float swell = far > 0.5 ? 0.62 + 0.76 * vnoise2(vec2(arc * 2.1, vP.z + 7.3)) : 0.92 + 0.16 * vnoise2(vec2(arc * 0.6, vP.z + 7.3));
  float y = vLocal.y + kink * min(r * 1.7 + 0.45, 4.0);
  float rc = max(r * swell, 0.35);
  float dx = max(max(-vLocal.x, vLocal.x - vLen), 0.0);
  float core = exp(-mix(2.4, 1.6, far) * (dx * dx + y * y) / (rc * rc));
  if (core < 0.002) discard;
  o = vec4(vCore * core * seen(h) * openSky(), 1.0);
}`;

  const CLUSTER = [[0, 0], [0.035, 1], [0.075, 0.83], [0.12, 0.97], [0.18, 0.84], [0.23, 0.93], [0.29, 0.8]];
  const swell = (u) => {
    if (u <= 0) return 0;
    for (let i = 1; i < CLUSTER.length; i++) {
      const [a, va] = CLUSTER[i - 1], [b, vb] = CLUSTER[i];
      if (u < b) return lerp(va, vb, (u - a) / (b - a));
    }
    return 0.8 * Math.exp(-(u - 0.29) / 0.15);
  };
  const flashLevel = (t, e) => {
    const u = (((t - e.t) % 8) + 8) % 8;
    if (u <= 0 || u > 1.2) return null;
    const I = swell(u) * (0.95 + 0.05 * FX.noise1(t * 31, 17));
    if (I < 0.01) return null;
    return { I: I * e.I, pos: v3.add(e.p, v3.scale(e.d, smoothstep(0, 0.55, u))), c: e.c, r: e.r };
  };

  FX.register({
    id: 'lightning',
    title: 'Thunderstrike',
    order: 2,
    blurb: 'A storm at last light over high moorland: stepped leaders and branching return strokes light the cloud deck, the rain, the water and wet granite, and set a dead tree burning.',
    duration: 8,
    simRate: 60,
    preroll: 0.6,
    taa: 0.7,
    ao: { radius: 0.6, strength: 0.85, contact: 0.3, reach: 0.4 },
    create(ctx) {
      const G = ctx.G, gl = G.gl;

      const land = moor(knollMap(G));
      land.terrain.grid = ctx.pick({ low: 256, medium: 384, high: 640, ultra: 900 });
      const world = ctx.world(land);
      {
        const k = world.terrain.uniforms.uSkirt;
        world.rocks.placed.filter((q) => q.fixed && q.big).slice(0, 24).forEach((q, i) => k.set([q.x, q.z, q.radius * 1.05, 0], i * 4));
      }
      for (const [name, key] of [['uWAmbSky', 'ambSky'], ['uWSkyHorizon', 'horizon'], ['uWSunColor', 'sun']]) {
        Object.defineProperty(world.water.uniforms, name, { configurable: true, enumerable: true, get: () => world.look[key].map((x) => x * WATER_SKY) });
      }
      for (const [x, z, k, yaw] of [[30, -45, 1.1, 0.1], [44, -35, 0.8, -0.3], [56, -64, 1.4, 0.25], [-44, -50, 1.0, -0.15]]) {
        const c = Math.cos(yaw), n = Math.sin(yaw);
        const at = (u, w) => [x + (c * u - n * w) * k, z + (n * u + c * w) * k];
        const crag = (kind, [px, pz], o) => world.rocks.add(kind, { pos: [px, pz], fixed: true, align: 0.2, talus: false, tint: [0.34, 0.34, 0.36], ...o });
        crag('outcrop', at(0, 0), { yaw, scale: 2.9 * k, variant: 0, squash: [1.7, 0.6, 1.1], sink: 0.48, tilt: 0.14 });
        crag('outcrop', at(4.6, 1.1), { yaw: yaw - 0.55, scale: 1.7 * k, variant: 2, squash: [1.4, 0.55, 1.0], sink: 0.52, tilt: 0.2 });
        crag('boulder', at(-4.4, 1.6), { yaw: yaw + 0.8, scale: 1.1 * k, variant: 2, squash: [1.3, 0.62, 1.0], sink: 0.5 });
      }
      const slabFoot = world.rocks.add('slab', { pos: [4.75, 28.43], fixed: false, scale: 0.68, yaw: 2.2, sink: 0.4, tilt: 0.14, squash: [1.15, 1, 0.95], talus: false, apron: false, cover: null, tint: [0.3, 0.3, 0.31] });
      for (const q of world.rocks.placed) {
        const near = q.fixed && q.z > 18 && q.x > 6;
        const k = near ? 0.54 : q.fixed ? 0.82 : 0.55;
        q.data[15] = near ? 0.14 : 0.12;
        if (q !== slabFoot && !q.fixed && q.big && Math.hypot(q.x - 4.75, q.z - 28.43) < 0.3) q.data[3] = 0;
        for (let i = 16; i < 19; i++) q.data[i] *= k;
        q.batch.dirty = true;
      }
      const terra = world.terrain;
      const nearTex = terra.near.tex;
      const nearBox = [terra.near.origin[0], terra.near.origin[1], 1 / terra.near.extent, 1 / terra.near.extent];
      const ground = (x, z) => world.heightAt(x, z);
      const floorAt = (x, z) => Math.max(ground(x, z), 0);
      const L = world.look;
      const BASE = { sunDir: L.sunDir.slice(), sun: L.sun.slice(), ambSky: L.ambSky.slice(), ambGround: L.ambGround.slice() };
      const FLASH_TINT = [0.66, 0.7, 1.0];
      const SKY_BASE = { cloudCol: L.cloudCol.slice(), ridgeAmb: (L.ridgeAmb || L.ambSky).slice(), horizon: L.horizon.slice(), top: L.top.slice() };
      const skyFlash = (s) => {
        const W = s.W1 + 0.3 * s.W2 + (s.lead1 >= 0 ? 0.015 * s.lead1 : 0);
        const lit = (base, k) => base.map((c, i) => c + FLASH_TINT[i] * k * W);
        L.cloudCol = lit(SKY_BASE.cloudCol, 0.03);
        L.cloudFlash = FLASH_TINT.map((c) => c * 0.06 * W);
        L.ridgeAmb = lit(SKY_BASE.ridgeAmb, 0.08);
        L.horizon = lit(SKY_BASE.horizon, 0.018);
        L.top = lit(SKY_BASE.top, 0.005);
      };
      const skyCalm = () => { for (const k in SKY_BASE) L[k] = SKY_BASE[k].slice(); L.cloudFlash = null; };
      let summit = [PEAK_AT[0], -1e9, PEAK_AT[1]];
      for (let x = PEAK_AT[0] - 30; x <= PEAK_AT[0] + 30; x += 2) {
        for (let z = PEAK_AT[1] - 25; z <= PEAK_AT[1] + 25; z += 2) {
          const h = ground(x, z);
          if (h > summit[1]) summit = [x, h, z];
        }
      }
      summit = [summit[0], summit[1] + 0.4, summit[2]];
      const Y2 = (y) => summit[1] + (y - 84) * FARK;
      const at2 = (x, y, z) => [summit[0] + (x - 300) * FARK, Y2(y), summit[2] + (z + 640) * FARK];

      const tree = buildTree(ground);
      const treeProg = ctx.program(TREE_FS, { vs: TREE_VS, name: 'lightning/tree' });
      const treeVao = gl.createVertexArray();
      gl.bindVertexArray(treeVao);
      const vbo = (loc, data, size) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      };
      vbo(0, tree.positions, 3);
      vbo(1, tree.normals, 3);
      vbo(2, tree.extra, 4);
      vbo(3, tree.mark, 1);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tree.indices, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const capA = new Float32Array(96), capB = new Float32Array(96);
      tree.caps.forEach(([a, b, r], i) => {
        capA.set([...a, r], i * 4);
        capB.set([...b, r], i * 4);
      });
      Object.assign(world.water.uniforms, { uTreeA: capA, uTreeB: capB, uTreeN: tree.caps.length });

      const castProg = ctx.program('void main(){}', { vs: CAST_VS, name: 'lightning/cast' });
      let drawTree = null;
      world.items.splice(world.items.indexOf(world.water), 0, {
        drawShadow() {
          G.use(castProg, { uViewProj: world.shadow.vp });
          gl.bindVertexArray(treeVao);
          gl.drawElements(gl.TRIANGLES, tree.indices.length, gl.UNSIGNED_INT, 0);
          gl.bindVertexArray(null);
        },
        draw(w, f) { drawTree?.(f); },
      });

      const tip = tree.tip;
      const bolt1 = buildDendrite(nearBoltSpec(tip));
      const EYE0 = [0.2, 4.45, 36.7];
      const skyline = (az, zMin = -1e9) => {
        let best = -1, at = null;
        const dx = Math.sin(az), dz = -Math.cos(az);
        for (let d = 60; d < 520; d += 3) {
          const x = EYE0[0] + dx * d, z = EYE0[2] + dz * d;
          if (z < zMin) break;
          const h = ground(x, z);
          const e = (h - EYE0[1]) / d;
          if (e > best) { best = e; at = [x, h, z]; }
        }
        return { e: best, at };
      };
      const azOf = (x, z) => Math.atan2(x - EYE0[0], -(z - EYE0[2]));
      const SKY_N = 96, az0 = azOf(summit[0] - 110, summit[2]), az1 = azOf(summit[0] + 110, summit[2]);
      const skyProfile = new Float32Array(SKY_N);
      for (let i = 0; i < SKY_N; i++) skyProfile[i] = skyline(lerp(az0, az1, i / (SKY_N - 1))).e;
      const skylineFade = (x, y, z) => {
        const u = sat((azOf(x, z) - az0) / (az1 - az0)) * (SKY_N - 1);
        const i = Math.min(SKY_N - 2, Math.floor(u));
        const e = lerp(skyProfile[i], skyProfile[i + 1], u - i);
        return smoothstep(0.001, 0.016, (y - EYE0[1]) / Math.hypot(x - EYE0[0], z - EYE0[2]) - e);
      };
      {
        const N = 128, a0_ = -1.1, a1_ = 1.1, prof = new Float32Array(N);
        for (let i = 0; i < N; i++) prof[i] = skyline(lerp(a0_, a1_, i / (N - 1))).e;
        for (const sg of bolt1.segs) {
          if (sg.level === 0) continue;
          const m = v3.lerp(sg.a, sg.b, 0.5);
          const u = sat((azOf(m[0], m[2]) - a0_) / (a1_ - a0_)) * (N - 1), i = Math.min(N - 2, Math.floor(u));
          const e = Math.max(lerp(prof[i], prof[i + 1], u - i), 0.03);
          sg.sky = smoothstep(0.012, 0.09, (m[1] - EYE0[1]) / Math.max(Math.hypot(m[0] - EYE0[0], m[2] - EYE0[2]), 1) - e);
        }
      }
      let strikePt = [summit[0], summit[1], summit[2]];
      {
        const toCam = v3.norm([EYE0[0] - summit[0], 0, EYE0[2] - summit[2]]);
        let best = -1e9;
        for (let a = -1.0; a <= 1.001; a += 0.1) {
          for (let d = 3; d <= 45; d += 1.5) {
            const c = Math.cos(a), sn = Math.sin(a);
            const x = summit[0] + (toCam[0] * c - toCam[2] * sn) * d, z = summit[2] + (toCam[0] * sn + toCam[2] * c) * d, h = ground(x, z);
            const drop = summit[1] - h;
            if (drop < 5.5 || drop > 10) continue;
            let seen = true;
            for (let u = 0.15; u < 0.97; u += 0.02) {
              if (ground(lerp(EYE0[0], x, u), lerp(EYE0[2], z, u)) > lerp(EYE0[1], h + 0.6, u)) { seen = false; break; }
            }
            const score = -Math.abs(drop - 7.5) - d * 0.12 - Math.abs(a) * 5;
            if (seen && score > best) { best = score; strikePt = [x, h + 0.3, z]; }
          }
        }
      }
      const bolt2 = buildBolt({
        seed: 4049, radius: 0.8 * FARK, minLen: 6.5 * FARK, rough: 0.22, branchGap: 50 * FARK, randomLen: 95 * FARK,
        trunk: [at2(258, 500, -705), at2(322, 372, -668), at2(266, 282, -652), at2(322, 206, -655), v3.add(strikePt, [-9, 30, 2]), v3.add(strikePt, [3, 13, 4]), v3.add(strikePt, [-0.8, 4.5, 2]), strikePt],
        forks: [
          { from: at2(266, 282, -652), to: at2(146, 176, -660) },
          { from: at2(322, 206, -655), to: at2(425, 118, -650) },
          { from: at2(322, 372, -668), to: at2(470, 300, -720) },
          { from: at2(284, 138, -640), to: at2(232, 100, -630) },
        ],
      });
      const bolt3 = (() => {
        const az = -0.58, D = 900;
        const x = EYE0[0] + Math.sin(az) * D, z = EYE0[2] - Math.cos(az) * D;
        const e = Math.max(skyline(az).e, 0.012);
        const b = buildBolt({
          seed: 7741, radius: 0.55, minLen: 4, rough: 0.32, branchGap: 38, randomLen: 90,
          trunk: [[x - 52, 440, z + 30], [x + 18, 300, z + 10], [x - 22, 205, z], [x + 14, 140, z - 10], [x - 8, 80, z + 6], [x + 6, EYE0[1] + e * D - 6, z]],
          forks: [{ from: [x + 14, 140, z - 10], to: [x + 74, 62, z] }, { from: [x - 22, 205, z], to: [x - 96, 128, z + 12] }],
        });
        for (const sg of b.segs) {
          const m = v3.lerp(sg.a, sg.b, 0.5), d = Math.hypot(m[0] - EYE0[0], m[2] - EYE0[2]);
          sg.seen = (m[1] - EYE0[1]) / d > e - 0.0015;
        }
        b.mid = b.trunkAt(EYE0[1] + e * D + 90);
        b.floorY = EYE0[1] + e * D;
        b.top = b.trunkAt(250);
        return b;
      })();
      const PEAK_N = 256, PEAK_SPAN = 240;
      const peakMap = [summit[0] - PEAK_SPAN / 2, summit[2] - PEAK_SPAN / 2, PEAK_SPAN];
      {
        const data = new Float32Array(PEAK_N * PEAK_N);
        for (let j = 0; j < PEAK_N; j++) {
          for (let i = 0; i < PEAK_N; i++) data[j * PEAK_N + i] = ground(peakMap[0] + ((i + 0.5) / PEAK_N) * PEAK_SPAN, peakMap[1] + ((j + 0.5) / PEAK_N) * PEAK_SPAN);
        }
        world.terrain.uniforms.uPeakH = G.tex2D(PEAK_N, PEAK_N, { format: 'r32f', filter: 'linear', data });
        world.terrain.uniforms.uPeakMap = peakMap;
        world.terrain.uniforms.uPeak = [strikePt[0], strikePt[1], strikePt[2], 0];
      }
      {
        const map = [-400, -650, 800];
        world.terrain.uniforms.uFarH = farRelief(G, ground, map);
        world.terrain.uniforms.uFarMap = map;
      }
      const jag = (R, pts, rough, depth, flat) => {
        for (let d = 0; d < depth; d++) {
          const out = [pts[0]];
          for (let i = 0; i + 1 < pts.length; i++) {
            const a = pts[i], b = pts[i + 1];
            const L = v3.len(v3.sub(b, a));
            const m = v3.lerp(a, b, 0.35 + 0.3 * R());
            m[0] += (R() - 0.5) * L * rough;
            m[1] += (R() - 0.5) * L * rough * (flat ? 0.15 : 1);
            m[2] += (R() - 0.5) * L * rough;
            out.push(m, b);
          }
          pts = out;
        }
        return pts;
      };
      const visibleTip = (p) => {
        let best = -1e9, at = [p[0], p[1], p[2], p[3]];
        for (let i = 0; i < tree.positions.length / 3; i++) {
          const rad = tree.extra[i * 4 + 3];
          if (rad < 0.035) continue;
          const x = tree.positions[i * 3], y = tree.positions[i * 3 + 1], z = tree.positions[i * 3 + 2];
          const d = Math.hypot(x - p[0], y - p[1], z - p[2]);
          if (d < 1.4 && y - 0.6 * d > best) { best = y - 0.6 * d; at = [x, y - 0.04, z, rad]; }
        }
        return at;
      };
      const streamers = [];
      {
        const r = FX.rng(555);
        const boulders = world.rocks.placed.filter((q) => q.fixed && q.big && q.radius < 3)
          .sort((a, b) => Math.hypot(a.x - TREE.x, a.z - TREE.z) - Math.hypot(b.x - TREE.x, b.z - TREE.z)).slice(0, 2);
        const sources = [
          ...[1, 2, 4, 3].map((ti) => ({ p: visibleTip(tree.tips[ti]), len: 0.45 + 0.55 * r() })),
          ...boulders.map((q) => ({ p: [q.x, q.top - 0.08, q.z, 0.5], len: 0.4 + 0.25 * r() })),
        ];
        for (const src of sources) {
          const p = src.p, lean = (r() - 0.5) * 0.6, L = src.len * 1.6;
          const main = jag(r, [[p[0], p[1] - 0.08, p[2]], [p[0] + lean * L * 0.4 + (r() - 0.5) * 0.1, p[1] + L * 0.5, p[2] + (r() - 0.5) * 0.12],
            [p[0] + lean * L + 0.12, p[1] + L, p[2] + (r() - 0.5) * 0.2]], 0.22, 2, false);
          streamers.push({ pts: main, root: p, w: 1 });
          const k = 2 + Math.floor(r() * (main.length - 5));
          const q = main[k], sL = L * (0.2 + 0.18 * r());
          streamers.push({ pts: jag(r, [q, [q[0] + (r() < 0.5 ? -1 : 1) * sL * 0.55, q[1] + sL * 0.8, q[2] + (r() - 0.5) * sL * 0.5]], 0.28, 2, false), root: p, w: 0.45 });
        }
      }
      const groundArcs = [];
      {
        const lift = (pts, h) => pts.map((p, i) => [p[0], floorAt(p[0], p[2]) + h * (0.4 + 1.2 * ihash(i, 3, 11)), p[2]]);
        for (let stroke = 0; stroke < 3; stroke++) {
          const r = FX.rng(909 + stroke * 77);
          const run = (x, z, a, len, rough) => {
            const ctrl = [[x, 0, z]];
            const n = Math.max(2, Math.round(len / 0.8));
            for (let k = 1; k <= n; k++) {
              a += (r() - 0.5) * 1.2;
              x += Math.cos(a) * (len / n);
              z += Math.sin(a) * (len / n);
              ctrl.push([x, 0, z]);
            }
            return lift(jag(r, ctrl, rough * 0.85, 3, true), 0.1);
          };
          const set = [];
          const toTarn = Math.atan2(18.5 - TREE.z, 1.5 - TREE.x);
          const clusters = [toTarn + (r() - 0.5) * 0.4, toTarn + 1.7 + 1.6 * r()];
          clusters.forEach((ca, c) => {
            const n = 1 + Math.floor(r() * (c === 0 ? 2 : 1.6));
            for (let i = 0; i < n; i++) {
              const a = ca + (r() - 0.5) * 0.9, len = c === 0 && i === 0 ? 6 + 1.5 * r() : 1.6 + 3 * Math.pow(r(), 1.4);
              const main = run(tree.base[0] + Math.cos(a) * 1.0, tree.base[2] + Math.sin(a) * 1.0, a, len, 0.6);
              set.push({ pts: main, w: 1, from: 0 });
              const forks = 1 + Math.floor(r() * 3);
              for (let f = 0; f < forks; f++) {
                const k = 4 + Math.floor(r() * (main.length - 8));
                const p = main[k], a2 = a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.8), fl = len * (0.18 + 0.25 * r());
                const br = run(p[0], p[2], a2, fl, 0.6);
                set.push({ pts: br, w: 0.5, from: k / main.length });
                if (r() < 0.6 && br.length > 12) {
                  const q = br[3 + Math.floor(r() * (br.length - 8))];
                  set.push({ pts: run(q[0], q[2], a2 + (r() - 0.5) * 2.0, fl * 0.4, 0.6), w: 0.28, from: k / main.length + 0.2 });
                }
              }
            }
          });
          groundArcs.push(set);
        }
      }
      const crackle = (R, pts, rough, depth) => {
        for (let d = 0; d < depth; d++) {
          const out = [pts[0]];
          for (let i = 0; i + 1 < pts.length; i++) {
            const a = pts[i], b = pts[i + 1], ab = v3.sub(b, a), L = v3.len(ab), dh = v3.scale(ab, 1 / Math.max(L, 1e-6));
            let u = [R() - 0.5, R() - 0.5, R() - 0.5];
            u = v3.norm(v3.sub(u, v3.scale(dh, v3.dot(u, dh))));
            out.push(v3.add(v3.lerp(a, b, 0.35 + 0.3 * R()), v3.scale(u, L * rough * (0.12 + 0.55 * R() * R()))), b);
          }
          pts = out;
        }
        return pts;
      };
      const spineU = new Float32Array(56);
      const barkRun = [];
      const trunkPaths = [];
      {
        const r = FX.rng(4471);
        const axA = [tree.base[0], tree.base[1] + 0.2, tree.base[2]];
        const axis = v3.norm(v3.sub(tree.crotch, axA));
        const e1 = v3.norm(v3.cross(axis, [0, 0, 1])), e2 = v3.cross(e1, axis);
        const hgtOf = (p) => v3.dot(v3.sub(p, axA), axis);
        const sp = [...tree.spine, [tip[0], tip[1], tip[2], 0.33]].map((q) => [q[0], q[1], q[2], q[3], hgtOf(q)]).sort((a, b) => a[4] - b[4]);
        const at = (h) => {
          let i = 1;
          while (i < sp.length - 1 && sp[i][4] < h) i++;
          const a = sp[i - 1], b = sp[i], u = sat((h - a[4]) / Math.max(b[4] - a[4], 1e-3));
          return [0, 1, 2, 3].map((c) => lerp(a[c], b[c], u));
        };
        const top = sp[sp.length - 1][4];
        for (let i = 0; i < 14; i++) {
          const h = lerp(0, top, i / 13), q = at(h);
          spineU.set([q[0], q[1], q[2], h], i * 4);
        }
        const outward = (h, extra) => {
          const q = at(h);
          const a = 0.1 + (h - 3.0) * 0.15 + (gvnoise2(h * 0.75, 4.3) - 0.5) * 0.9 + extra;
          return { q, d: v3.add(v3.scale(e1, Math.sin(a)), v3.scale(e2, Math.cos(a))) };
        };
        const run = [];
        for (let i = 0; i <= 56; i++) {
          const h = lerp(top - 0.05, 0.25, i / 56), { q, d } = outward(h, (r() - 0.5) * 0.24);
          const p = v3.add([q[0], q[1], q[2]], v3.scale(d, q[3] * 1.05 + 0.04));
          run.push(v3.lerp(tip, p, smoothstep(0, 1.1, top - h)));
        }
        const path = crackle(r, run, 0.6, 2);
        path.forEach((p) => barkRun.push(p));
        const toCam = v3.norm([0.2 - tree.base[0], 0, 36.7 - tree.base[2]]);
        for (let set = 0; set < 3; set++) {
          const rr = FX.rng(6113 + set * 131);
          const spurs = [];
          for (let n = 0; n < 7; n++) {
            const k = Math.floor((0.04 + 0.82 * (n + rr()) / 7) * (path.length - 2)), p = path[k];
            const out = v3.norm([p[0] - at(hgtOf(p))[0], -0.25 - 0.5 * rr(), p[2] - at(hgtOf(p))[2]]);
            const len = 0.14 + 0.3 * rr() * rr();
            const e = v3.add(p, v3.add(v3.scale(out, len), [(rr() - 0.5) * 0.18, 0, (rr() - 0.5) * 0.1]));
            spurs.push({ u: k / (path.length - 1), pts: crackle(rr, [p, e], 0.7, 3) });
          }
          const k = Math.floor(path.length * [0.9, 0.87, 0.92][set]), p = path[k];
          const a = [0.75, -0.95, 0.45][set] + (rr() - 0.5) * 0.3;
          const dir = v3.norm([toCam[0] * Math.cos(a) - toCam[2] * Math.sin(a), 0, toCam[0] * Math.sin(a) + toCam[2] * Math.cos(a)]);
          const reach = 0.7 + 0.35 * rr();
          const ex = p[0] + dir[0] * reach, ez = p[2] + dir[2] * reach, e = [ex, floorAt(ex, ez) + 0.05, ez];
          const m = v3.add(v3.lerp(p, e, 0.45), [dir[0] * 0.2, 0.18 + 0.12 * rr(), dir[2] * 0.2]);
          const leap = crackle(rr, [p, m, e], 0.6, 4);
          const fork = leap[Math.floor(leap.length * 0.55)];
          const fx = e[0] + (rr() - 0.5) * 0.7, fz = e[2] + (rr() - 0.5) * 0.7;
          trunkPaths.push({ pts: path, spurs, leap, fork: crackle(rr, [fork, [fx, floorAt(fx, fz) + 0.04, fz]], 0.6, 3), cut: k / (path.length - 1) });
        }
      }

      const claws = [];
      {
        const r = FX.rng(7219);
        for (let set = 0; set < 3; set++) {
          const c = [];
          for (let i = 0; i < 5; i++) {
            const a = (i + 0.4 * r()) / 5 * TAU + set * 1.3, L = 0.35 + 0.65 * r() * r();
            const end = [tip[0] + Math.cos(a) * L * 0.8, tip[1] - L * (0.3 + 0.7 * r()), tip[2] + Math.sin(a) * L * 0.45 + 0.22];
            const mid = v3.add(v3.lerp(tip, end, 0.45), [(r() - 0.5) * 0.16, 0.05 + 0.14 * r(), (r() - 0.5) * 0.12]);
            c.push({ pts: crackle(r, [[tip[0], tip[1] + 0.08, tip[2] + 0.06], mid, end], 0.65, 3), w: 0.45 + 0.55 * r() });
          }
          claws.push(c);
        }
      }

      const burst = [];
      {
        const r = FX.rng(9137);
        const onCap = (i, u) => {
          const [a, b, rad] = tree.caps[i];
          const p = v3.lerp(a, b, u);
          return [p[0], p[1] + rad * 0.3, p[2] + rad];
        };
        const lands = [onCap(8, 0.55), onCap(12, 0.55), onCap(tree.caps.length - 1, 0.7), onCap(7, 0.8)];
        const SET = [0, 1, 2, 0];
        lands.forEach((end, i) => {
          const o = [tree.tip[0] + (r() - 0.5) * 0.15, tree.tip[1] - r() * 0.2, tree.tip[2] + 0.1];
          const mid = v3.add(v3.lerp(o, end, 0.5), [(r() - 0.5) * 0.9, 0.3 + 0.8 * r(), (r() - 0.5) * 0.6]);
          const main = jag(r, [o, mid, end], 0.6, 4, false);
          burst.push({ pts: main, w: i === 0 ? 1.0 : 0.55 + 0.4 * r(), set: SET[i] });
          const p = main[Math.floor(main.length * (0.35 + 0.3 * r()))];
          burst.push({ pts: jag(r, [p, [p[0] + (r() - 0.5) * 1.3, p[1] + (r() - 0.6) * 1.2, p[2] + (r() - 0.5) * 0.6]], 0.6, 3, false), w: 0.35, set: SET[i] });
        });
      }

      const corona = [];
      {
        const r = FX.rng(2718);
        const aims = [[-1.0, 0.45, 0.2], [-0.6, -0.5, 0.5], [0.95, 0.15, 0.3], [0.45, 0.8, -0.2], [0.8, -0.65, 0.4]];
        aims.forEach((a) => {
          const o = [tree.tip[0] + (r() - 0.5) * 0.2, tree.tip[1] - r() * 0.25, tree.tip[2] + 0.12];
          const d = v3.norm([a[0] + (r() - 0.5) * 0.4, a[1] + (r() - 0.5) * 0.4, a[2] + (r() - 0.5) * 0.4]);
          const len = 0.6 + 2.4 * r() * r() * r() + 0.3;
          const end = v3.add(o, v3.scale(d, len));
          const main = jag(r, [o, v3.add(v3.lerp(o, end, 0.5), [(r() - 0.5) * 0.5, (r() - 0.3) * 0.5, (r() - 0.5) * 0.4]), end], 0.65, 4, false);
          corona.push({ pts: main, w: 0.5 + 0.5 * r() });
          const q = main[Math.floor(main.length * (0.3 + 0.4 * r()))];
          corona.push({ pts: jag(r, [q, v3.add(q, [(r() - 0.5) * 1.1, (r() - 0.4) * 1.0, (r() - 0.5) * 0.6])], 0.7, 3, false), w: 0.3 });
        });
      }

      const frags = [];
      {
        const r = FX.rng(6203);
        const FJ = [[0.45, 1.0, 0.1], [0.75, 0.8, 0.35], [-0.5, 0.9, 0.3], [-0.65, 0.6, 0.55], [0.3, 0.15, 0.95]];
        for (let i = 0; i < 72; i++) {
          const late = i >= 54, w = r();
          const d0 = FJ[late ? (w < 0.65 ? 1 : 4) : w < 0.36 ? 0 : w < 0.66 ? 1 : w < 0.82 ? 2 : w < 0.92 ? 3 : 4];
          const dir = v3.norm([d0[0] + (r() - 0.5) * 0.9, d0[1] + (r() - 0.5) * 0.9, d0[2] + (r() - 0.5) * 0.9]);
          const sp = 3.0 + 14 * Math.pow(r(), 2.0);
          frags.push({
            p: [tip[0] + (r() - 0.5) * 0.5, tip[1] - r() * r() * 1.8, tip[2] + (r() - 0.5) * 0.4], v: v3.scale(dir, sp),
            t0: (late ? F(182) : STRIKE1) + r() * r() * 0.12, life: 0.35 + 1.2 * r() * r() * r(), w: 0.005 + 0.02 * r() * r() * r(), b: 0.05 + 1.7 * r() * r() * r(),
          });
        }
      }
      function drawFragments(t) {
        const K = 1.5, G0 = -9.8 / K, W0 = 1.6 / K;
        for (const q of frags) {
          const age = t - q.t0;
          if (age <= 0 || age >= q.life) continue;
          const at = (a) => {
            const e = (1 - Math.exp(-K * a)) / K;
            return [q.p[0] + W0 * a + (q.v[0] - W0) * e, q.p[1] + G0 * a + (q.v[1] - G0) * e, q.p[2] + q.v[2] * e];
          };
          const u = age / q.life, tail = Math.max(0, age - 0.05), N = 5;
          const k = (3.0 * Math.pow(1 - u, 1.7) + 0.2) * q.b * (1 - smoothstep(0.8, 1, u));
          let a = at(tail);
          for (let j = 1; j <= N; j++) {
            const b = at(lerp(tail, age, j / N)), h = j / N;
            if (b[1] < floorAt(b[0], b[2])) break;
            const kk = k * Math.pow(h, 1.6), hot = h * h * (1 - u);
            core.push(a, b, q.w * (0.2 + 0.8 * (j - 1) / N), q.w * (0.2 + 0.8 * h), [kk, kk * (lerp(0.55, 0.22, u) + 0.3 * hot), kk * (lerp(0.16, 0.03, u) + 0.35 * hot)], 2.0);
            a = b;
          }
        }
      }

      const mistProg = ctx.program(MIST, { name: 'lightning/mist' });
      const mistComp = ctx.program(COMPOSITE, { name: 'lightning/mist-up' });
      let mistRT = null;
      const airProg = ctx.program(AIRSCATTER, { name: 'lightning/air-scatter' });
      const airUp = ctx.program(AIR_UP, { name: 'lightning/air-up' });
      let airRT = null;
      const hazeProg = ctx.program(HAZE, { name: 'lightning/heat' });
      const plumeProg = ctx.program(PLUME, { name: 'lightning/plume' });
      let plumeRT = null;
      const chanProg = ctx.program(CHAN_FS, { vs: CHAN_VS, name: 'lightning/channel' });
      const coreProg = ctx.program(CORE_FS, { vs: CHAN_VS, name: 'lightning/channel-core' });
      let coreRT = null;
      const rainProg = ctx.program(DROP_FS, { vs: RAIN_VS, name: 'lightning/rain' });
      const splashProg = ctx.program(DROP_FS, { vs: SPLASH_VS, name: 'lightning/splash' });
      const noise = ctx.noise;

      const rainN = ctx.pick({ low: 10000, medium: 18000, high: 30000, ultra: 44000 });
      const nearN = Math.round(rainN * 0.018);
      const splashN = ctx.pick({ low: 3600, medium: 6000, high: 10800, ultra: 15000 });
      const rockTops = new Float32Array(64);
      let rockN = 0;
      world.rocks.placed.filter((q) => q.fixed && q.big && q.z > -6 && Math.hypot(q.x - TREE.x, q.z - TREE.z) < 24)
        .slice(0, 16).forEach((q) => rockTops.set([q.x, q.z, q.radius, q.top], 4 * rockN++));
      const sparkCount = ctx.pick({ low: 500, medium: 900, high: 1400, ultra: 2000 });
      const sparks = ctx.particles({ count: sparkCount, update: SPARK_UPDATE, look: SPARK_LOOK, shutter: 1 / 44, soft: 0.05, minPx: 0.7 });
      const sparkU = { uTip: tip, uCrotch: tree.crotch, uS1: STRIKE1, uS4: F(182), uN1: Math.floor(sparkCount * 0.44), uN2: Math.floor(sparkCount * 0.62), uNearH: nearTex, uNearBox: nearBox };
      function drawWeather(f, pl, s) {
        const gl = G.gl;
        G.bind(f.transparent());
        G.setState({ blend: 'add' });
        const flashing = STROKE_FRAMES.has(frameOf(f.frameTime));
        const common = { ...f.cameraUniforms(), ...pl, uTime: f.frameTime + 1 / 240, uPixelScale: f.camera.pixelScale, uNearH: nearTex, uNearBox: nearBox, uSceneDepth: f.depth, uRainFlash: s.W1 * 1.25 + s.W2 * 0.35 };
        const channel = { uCurtainAt: [tip[0], 0, tip[2]], uChanA: tip, uChanB: bolt1.trunkAt(tip[1] + 30) };
        G.use(rainProg, { ...common, ...channel, uNearN: nearN, uStretch: flashing ? 3.5 : 5.0, uBright: flashing ? 1.7 : 1.8 });
        gl.bindVertexArray(G.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rainN);
        G.use(splashProg, { ...common, uRock: rockTops, uRockN: rockN, uStretch: flashing ? 0.5 : 1, uBright: flashing ? 1.0 : 1 });
        gl.bindVertexArray(G.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, splashN);
        gl.bindVertexArray(null);
        G.setState({});
      }

      const CH = 20, CH_MAX = 20000;
      const chData = new Float32Array(CH_MAX * CH);
      let chN = 0;
      const chVao = gl.createVertexArray(), chBuf = gl.createBuffer();
      gl.bindVertexArray(chVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, chBuf);
      gl.bufferData(gl.ARRAY_BUFFER, chData.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 5; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, CH * 4, i * 16);
        gl.vertexAttribDivisor(i, 1);
      }
      gl.bindVertexArray(null);
      function chan(a, b, ra, rb, core, halo, tight, wide, s0, s1, seed, soft = 0.2) {
        if (chN >= CH_MAX) return;
        const o = chN++ * CH, d = chData;
        d[o] = a[0]; d[o + 1] = a[1]; d[o + 2] = a[2]; d[o + 3] = ra;
        d[o + 4] = b[0]; d[o + 5] = b[1]; d[o + 6] = b[2]; d[o + 7] = rb;
        d[o + 8] = core[0]; d[o + 9] = core[1]; d[o + 10] = core[2]; d[o + 11] = s0;
        d[o + 12] = halo[0]; d[o + 13] = halo[1]; d[o + 14] = halo[2]; d[o + 15] = s1;
        d[o + 16] = tight; d[o + 17] = wide; d[o + 18] = seed; d[o + 19] = soft;
      }
      function drawChannel(f) {
        if (!chN) return;
        const gl = G.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, chBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, chData, 0, chN * CH);
        const u = { ...world.uniforms(), ...f.camera.uniforms(f.width, f.height), uPixelScale: f.camera.pixelScale, uSceneDepth: f.depth };
        f.transparent();
        if (!coreRT || coreRT.tex.w !== f.width || coreRT.tex.h !== f.height) {
          if (coreRT) G.destroyTarget(coreRT);
          coreRT = G.target(f.width, f.height, ['rgba16f'], { filter: 'nearest' });
        }
        G.clear(coreRT, [0, 0, 0, 0]);
        G.bind(coreRT);
        G.setState({ blend: 'add' });
        gl.blendEquation(gl.MAX);
        G.use(coreProg, { ...u, uCoreOnly: 1 });
        gl.bindVertexArray(chVao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, chN);
        gl.bindVertexArray(null);
        G.setState({});
        f.overlay(mistComp, { uTex: coreRT.tex }, 'add');
        G.bind(f.transparent());
        G.setState({ blend: 'add' });
        G.use(chanProg, { ...u, uCoreOnly: 0 });
        gl.bindVertexArray(chVao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, chN);
        gl.bindVertexArray(null);
        G.setState({});
      }

      const voxel = ctx.pick({ low: 5.3 / 40, medium: 5.3 / 56, high: 5.3 / 72, ultra: 5.3 / 96 });
      const size = ctx.pick({ low: [56, 56, 24], medium: [72, 72, 32], high: [96, 96, 40], ultra: [128, 128, 56] });
      const fireMin = [tree.crotch[0] - 2.5, tree.crotch[1] - 1.7, tree.crotch[2] - 1.22];
      const fluid = ctx.fluid({
        size, voxel, min: fireMin, floor: false, source: FIRE_SOURCE, medium: FIRE_MEDIUM,
        params: {
          buoyancy: 13, weight: 0.12, vorticity: 11, turbulence: 2.8, turbFreq: 2.6, turbScroll: 2.5, damping: 0.25,
          wind: [1.7, 0.3, 0.3], windRate: 1.05, ignition: 0.35, burnRate: 3.1, heat: 2.1, soot: 1.8, expansion: 0.6, flameDecay: 2.1,
          cooling: 1.4, coolingLinear: 0.3, smokeDissipation: 0.3, fuelDissipation: 0.2, tempRef: 1.5, restPeriod: 0.9, maxSpeed: 12,
        },
      });
      const vol = ctx.volume(fluid, {
        medium: { uDensity: 4.6, uEmit: 2.7, uGlowCol: [0, 0, 0], uGlowPos: tip, uFirePos: tree.crotch, uFireI: 0, uFireT: 0, uBurst: 0, uGrey: 0, uBig: 0.75, uMod: 0.95, uHot: 0.55, uSpread: 99, uSplit: [0, 0], uSide: [1, 0] },
        params: {
          sunDir: [0.2, 0.9, -0.3], sunColor: [0.05, 0.07, 0.12], skyColor: [0.07, 0.095, 0.15], groundColor: [0.09, 0.04, 0.014],
          detailScale: 0.9, detail: 0.8, erodeRef: 0.5, warp: 0.07, tempDetail: 0.18, fireScatter: 1.0, stepVoxels: 0.95, resolution: 0.65,
        },
      });
      const ventU = new Float32Array(48);
      {
        const sp = [...tree.spine].sort((a, b) => a[1] - b[1]);
        const at = (y) => {
          let i = 1;
          while (i < sp.length - 1 && sp[i][1] < y) i++;
          const a = sp[i - 1], b = sp[i], u = sat((y - a[1]) / Math.max(b[1] - a[1], 1e-3));
          return [0, 1, 2, 3].map((c) => lerp(a[c], b[c], u));
        };
        const V = [[-0.9, -0.3, 0.11], [-0.35, 0.45, 0.15], [0.0, -1.0, 0.17], [0.2, 1.45, 0.17], [0.55, 2.6, 0.18], [0.8, -2.2, 0.17],
          [1.05, 0.2, 0.13], [1.55, -1.5, 0.12], [2.15, 1.2, 0.11], [3.05, 0.1, 0.075]];
        V.forEach(([dh, a, r], i) => {
          const q = at(tree.crotch[1] + dh);
          ventU.set([q[0] + Math.sin(a) * q[3], q[1], q[2] + Math.cos(a) * q[3], r], i * 4);
        });
        [[9, 0.14], [22, 0.18]].forEach(([c, u], i) => {
          const [a, b, rad] = tree.caps[c], p = v3.lerp(a, b, u);
          ventU.set([p[0], p[1] + rad * 0.5, p[2] + rad * 0.6, 0.1], (V.length + i) * 4);
        });
      }
      const scarU = new Float32Array(16);
      {
        const run = barkRun;
        for (let i = 0; i < 4; i++) {
          const want = tree.crotch[1] - 1.35 + 0.55 * i;
          const q = run.reduce((a, b) => (Math.abs(b[1] - want) < Math.abs(a[1] - want) ? b : a));
          scarU.set([q[0], q[1], q[2] + 0.04, 1], i * 4);
        }
      }
      const fireU = { uFireA: tree.crotch, uTipP: tip, uStrikeT: STRIKE1, uCapA: capA, uCapB: capB, uCapN: tree.caps.length, uVent: ventU, uScar: scarU };

      const slabGeo = (seed) => {
        const r = FX.rng(seed);
        const xs = [-0.5, -0.31, -0.09, 0.13, 0.33, 0.5];
        const taper = [0.1, 0.72, 1.0, 0.86, 0.62, 0.07];
        const W = 0.05 + 0.035 * r(), H = 0.034 + 0.022 * r(), kink = (r() - 0.5) * 0.09;
        const V = [], Q = [];
        xs.forEach((x, i) => {
          const end = i === 0 || i === xs.length - 1;
          const w = taper[i] * W * (0.88 + 0.24 * r()), h = taper[i] * H * (0.88 + 0.24 * r()), cz = (r() - 0.5) * 0.03;
          const j = () => (end ? (r() - 0.5) * 0.15 : (r() - 0.5) * 0.05);
          const e = () => (end ? 1 : 0.7 + 0.6 * r());
          const ring = [[x + j(), h, -w * e()], [x + j(), h, w * 0.85 * e()], [x + j(), -h, w * e()], [x + j(), -h * 0.7, -w * 0.8 * e()]];
          const tw = 1.5 * x + 0.3 * (r() - 0.5), ct = Math.cos(tw), st = Math.sin(tw);
          for (const q of ring) V.push([q[0], q[1] * ct - q[2] * st + 0.07 * (x * x - 0.08), cz + q[1] * st + q[2] * ct + 0.04 * Math.sin(3.4 * x + 0.6) + (i === 2 ? kink : 0)]);
        });
        for (let i = 0; i + 1 < xs.length; i++) {
          for (let k = 0; k < 4; k++) {
            const a = i * 4 + k, b = i * 4 + ((k + 1) % 4);
            Q.push([a, b, b + 4, a + 4]);
          }
        }
        const n = (xs.length - 1) * 4;
        Q.push([3, 2, 1, 0], [n, n + 1, n + 2, n + 3]);
        return FX.geom.flatten(V, Q);
      };
      const splinterGeo = (seed, forked, [wide, thick, long] = [1, 1, 1]) => {
        const r = FX.rng(seed);
        const sec = [[0.051, 0.089], [0.057, -0.078], [-0.003, -0.12], [-0.048, -0.029], [-0.029, 0.1]];
        const xs = [-0.5, -0.2, 0.14, forked ? 0.24 : 0.5];
        const taper = [0.42, 1.0, 0.8, forked ? 0.9 : 0.34];
        const V = [], Q = [], M = sec.length;
        const face = sec.map(() => [0.5 + 0.34 * r(), 0.5 + 0.34 * r()]);
        xs.forEach((x, i) => {
          const end = i === 0 || i === xs.length - 1;
          sec.forEach(([y, z], k) => V.push([x + (r() - 0.5) * (end ? 0.22 : 0.04), y * taper[i] * face[k][0] * (0.8 + 0.4 * r()), z * taper[i] * face[k][1] * (0.8 + 0.4 * r())]));
        });
        for (let i = 0; i + 1 < xs.length; i++) {
          for (let k = 0; k < M; k++) {
            const a = i * M + k, b = i * M + ((k + 1) % M);
            Q.push([a, b, b + M, a + M]);
          }
        }
        Q.push([4, 3, 2, 1, 0]);
        const l = (xs.length - 1) * M;
        if (!forked) Q.push([l, l + 1, l + 2, l + 3, l + 4]);
        else {
          const notch = V.length;
          V.push([0.19, 0.0, 0.0]);
          for (let k = 0; k < M; k++) Q.push([l + k, l + ((k + 1) % M), notch]);
          const tipA = V.length;
          V.push([0.5, 0.025 + 0.02 * r(), -0.08 - 0.04 * r()]);
          const tipB = V.length;
          V.push([0.37 + 0.06 * r(), -0.025, 0.09 + 0.04 * r()]);
          Q.push([l + 1, l + 2, tipA], [l + 2, l + 3, tipA], [l + 3, l + 1, tipA]);
          Q.push([l + 4, l, tipB], [l, l + 3, tipB], [l + 3, l + 4, tipB]);
        }
        for (const p of V) { p[0] *= long; p[1] *= thick * (1 + 0.45 * Math.sin(p[0] * 9 + seed)); p[2] *= wide; }
        return FX.geom.flatten(V, Q);
      };
      const splProg = ctx.program(SPLINTER_FS, { vs: SPLINTER_VS, name: 'lightning/splinter' });
      const SPL_N = 60, SPL_SHAPES = 4, SPL_DT = 1 / 60;
      const SPL_STEPS = Math.ceil((8 - STRIKE1) / SPL_DT) + 2;
      const splMeshes = [];
      const SHAPES = [[0.95, 1.0, 1.1], [0.75, 0.9, 1.3], [1.2, 0.85, 0.95], [1.25, 1.2, 0.7]];
      for (let m = 0; m < SPL_SHAPES; m++) splMeshes.push(ctx.mesh(splinterGeo(311 + m, false, SHAPES[m]), { attribs: [4, 4, 4, 4], max: (SPL_N / SPL_SHAPES) * 2 }));
      const SLABS = 7, PEELS = 5;
      for (const seed of [977, 2311]) splMeshes.push(ctx.mesh(slabGeo(seed), { attribs: [4, 4, 4, 4], max: (SLABS + PEELS) * 2 }));
      const qmul = (a, b) => [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
      ];
      const qnorm = (q) => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l); };
      const qrot = (q, v) => {
        const t = v3.add(v3.cross(q, v), v3.scale(v, q[3]));
        return v3.add(v, v3.scale(v3.cross(q, t), 2));
      };
      const splinters = [];
      {
        const r = FX.rng(8080);
        const JETS = [[0.82, 0.52, 0.22], [-0.88, 0.22, 0.34], [0.2, 1.0, 0.05], [0.45, -0.05, 0.85]];
        for (let i = 0; i < SPL_N; i++) {
          const late = i >= SPL_N * 0.78;
          const t0 = late ? F(182) : STRIKE1;
          const fromTop = r() < 0.68;
          const w = r();
          const d0 = JETS[late ? (w < 0.6 ? 1 : 2) : w < 0.5 ? 0 : w < 0.8 ? 1 : w < 0.93 ? 2 : 3];
          const dir = v3.norm([d0[0] + (r() - 0.5) * 0.5, d0[1] + (r() - 0.5) * 0.5, d0[2] + (r() - 0.5) * 0.5]);
          const len = i % 9 === 4 ? 0.6 + 0.6 * r() : 0.1 + 0.36 * Math.pow(r(), 2.2);
          const speed = (4.0 + 19.0 * Math.pow(r(), 1.2)) * (len > 0.8 ? 0.6 : 1);
          const src = fromTop ? tip : tree.crotch;
          let p = [src[0] + (r() - 0.5) * 0.35, src[1] - r() * (fromTop ? 0.8 : 1.4), src[2] + (r() - 0.5) * 0.3 + (fromTop ? 0 : 0.25)];
          let v = v3.scale(dir, speed);
          v[1] *= 0.45;
          let om = v3.scale(v3.norm([r() - 0.5, r() - 0.5, r() - 0.5]), 3 + 13 * r());
          let q = qnorm([r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5]);
          const track = new Float32Array(SPL_STEPS * 7);
          const first = Math.max(0, Math.round((t0 - STRIKE1) / SPL_DT));
          let down = false;
          for (let k = first; k < SPL_STEPS; k++) {
            track.set([...p, ...q], k * 7);
            const fall = 21 + 22 * smoothstep(0.12, 0.45, k * SPL_DT - (t0 - STRIKE1));
            v = [v[0] * 0.984, (v[1] - fall * SPL_DT) * 0.995, v[2] * 0.984];
            p = v3.add(p, v3.scale(v, SPL_DT));
            const floor = floorAt(p[0], p[2]) + 0.012 + len * 0.02;
            if (p[1] < floor) {
              p[1] = floor;
              if (v[1] < 0) v = [v[0] * 0.55, -v[1] * 0.26, v[2] * 0.55];
              om = v3.scale(om, 0.55);
              if (v[1] < 0.7) { down = true; v[1] = 0; }
            }
            if (down) {
              v = [v[0] * 0.9, v[1], v[2] * 0.9];
              om = v3.scale(om, 0.82);
              const nrm = qrot(q, [0, 1, 0]);
              const up = [0, nrm[1] >= 0 ? 1 : -1, 0];
              const ax = v3.cross(nrm, up), sl = v3.len(ax);
              if (sl > 1e-4) {
                const ang = Math.atan2(sl, v3.dot(nrm, up)) * 0.16;
                const s = Math.sin(ang / 2) / sl;
                q = qnorm(qmul([ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)], q));
              }
            }
            const dq = qmul([om[0] * SPL_DT * 0.5, om[1] * SPL_DT * 0.5, om[2] * SPL_DT * 0.5, 0], q);
            q = qnorm([q[0] + dq[0], q[1] + dq[1], q[2] + dq[2], q[3] + dq[3]]);
          }
          splinters.push({ track, t0, len, first, seed: r(), fresh: 0.45 + 0.55 * r(), shape: i % SPL_SHAPES });
        }
        const THROW = [[1.0, 0.1, 0.4, 17], [0.75, 0.75, 0.2, 11], [0.5, 0.2, 0.85, 13], [1.0, 0.4, -0.25, 7], [0.7, -0.1, 0.1, 10],
          [-0.9, 0.45, 0.25, 13], [-0.45, 1.0, 0.1, 9], [-0.75, 0.05, 0.65, 18], [-0.2, 0.75, 0.6, 6]];
        for (let i = 0; i < SLABS; i++) {
          const T = THROW[i % THROW.length];
          const len = 0.55 + 1.15 * Math.pow(r(), 1.8);
          const dir = v3.norm([T[0] + (r() - 0.5) * 0.2, T[1] + (r() - 0.5) * 0.2, T[2] + (r() - 0.5) * 0.2]);
          let p = [tip[0] + (r() - 0.5) * 0.3, tip[1] - 0.3 - 2.4 * r(), tip[2] + 0.2 + r() * 0.2];
          let v = v3.scale(dir, T[3] * (1.25 - 0.25 * len) * (0.55 + 0.45 * r()));
          let om = v3.scale(v3.norm([r() - 0.5, r() - 0.5, r() - 0.5]), 2 + 4 * r());
          let q = qnorm([r() * 0.3, r() * 0.3, 0.6 + 0.3 * r(), 0.7]);
          const t0 = STRIKE1 + 0.05 * r() * r();
          const track = new Float32Array(SPL_STEPS * 7);
          let down = false;
          const first = Math.max(0, Math.round((t0 - STRIKE1) / SPL_DT));
          for (let k = first; k < SPL_STEPS; k++) {
            track.set([...p, ...q], k * 7);
            const fall = 20 + 18 * smoothstep(0.15, 0.55, k * SPL_DT - (t0 - STRIKE1));
            v = [v[0] * 0.988, (v[1] - fall * SPL_DT) * 0.994, v[2] * 0.988];
            p = v3.add(p, v3.scale(v, SPL_DT));
            const floor = floorAt(p[0], p[2]) + 0.05 + len * 0.025;
            if (p[1] < floor) {
              p[1] = floor;
              if (v[1] < 0) v = [v[0] * 0.5, -v[1] * 0.22, v[2] * 0.5];
              om = v3.scale(om, 0.5);
              if (v[1] < 0.8) { down = true; v[1] = 0; }
            }
            if (down) {
              v = [v[0] * 0.88, v[1], v[2] * 0.88];
              om = v3.scale(om, 0.78);
              const nrm = qrot(q, [0, 1, 0]);
              const ax = v3.cross(nrm, [0, nrm[1] >= 0 ? 1 : -1, 0]), sl = v3.len(ax);
              if (sl > 1e-4) {
                const ang = Math.atan2(sl, Math.abs(nrm[1])) * 0.18;
                const sn = Math.sin(ang / 2) / sl;
                q = qnorm(qmul([ax[0] * sn, ax[1] * sn, ax[2] * sn, Math.cos(ang / 2)], q));
              }
            }
            const dq = qmul([om[0] * SPL_DT * 0.5, om[1] * SPL_DT * 0.5, om[2] * SPL_DT * 0.5, 0], q);
            q = qnorm([q[0] + dq[0], q[1] + dq[1], q[2] + dq[2], q[3] + dq[3]]);
          }
          splinters.push({ track, t0, len, first, seed: r(), fresh: 0.8 + 0.2 * r(), shape: SPL_SHAPES + (i % 2), slab: true });
        }
        for (let i = 0; i < PEELS; i++) {
          const want = tree.base[1] + 0.7 + 0.55 * i;
          const src = barkRun.reduce((a, b) => (Math.abs(b[1] - want) < Math.abs(a[1] - want) ? b : a));
          let p = [src[0] + (r() - 0.5) * 0.3, src[1], src[2] + 0.12];
          let v = [(r() - 0.5) * 2.6, 0.6 + 1.2 * r(), 1.0 + 1.4 * r()];
          let om = v3.scale(v3.norm([r() - 0.5, r() - 0.5, r() - 0.5]), 1.5 + 2.5 * r());
          let q = qnorm([0.05 * r(), 0.05 * r(), 0.68 + 0.1 * r(), 0.7]);
          const len = 0.5 + 0.45 * r(), t0 = STRIKE1 + 0.04 * r();
          const track = new Float32Array(SPL_STEPS * 7);
          let down = false;
          const first = Math.max(0, Math.round((t0 - STRIKE1) / SPL_DT));
          for (let k = first; k < SPL_STEPS; k++) {
            track.set([...p, ...q], k * 7);
            v = [v[0] * 0.98, (v[1] - 16 * SPL_DT) * 0.99, v[2] * 0.98];
            p = v3.add(p, v3.scale(v, SPL_DT));
            const floor = floorAt(p[0], p[2]) + 0.06;
            if (p[1] < floor) { p[1] = floor; down = true; v = [v[0] * 0.6, 0, v[2] * 0.6]; }
            if (down) {
              v = [v[0] * 0.85, 0, v[2] * 0.85];
              om = v3.scale(om, 0.7);
              const nrm = qrot(q, [0, 1, 0]);
              const ax = v3.cross(nrm, [0, nrm[1] >= 0 ? 1 : -1, 0]), sl = v3.len(ax);
              if (sl > 1e-4) {
                const ang = Math.atan2(sl, Math.abs(nrm[1])) * 0.2;
                const sn = Math.sin(ang / 2) / sl;
                q = qnorm(qmul([ax[0] * sn, ax[1] * sn, ax[2] * sn, Math.cos(ang / 2)], q));
              }
            }
            const dq = qmul([om[0] * SPL_DT * 0.5, om[1] * SPL_DT * 0.5, om[2] * SPL_DT * 0.5, 0], q);
            q = qnorm([q[0] + dq[0], q[1] + dq[1], q[2] + dq[2], q[3] + dq[3]]);
          }
          splinters.push({ track, t0, len, first, seed: [0.15, 0.335, 0.52, 0.71, 0.89][i], fresh: 0.35, shape: SPL_SHAPES + (i % 2), peel: true });
        }
      }
      const splCount = new Int32Array(SPL_SHAPES + 2);
      for (const sp of splinters) {
        const T = sp.track;
        const first = Math.max(1, Math.round((sp.t0 - STRIKE1) / SPL_DT) + 2);
        sp.hit = null;
        for (let k = first; k < SPL_STEPS - 1; k++) {
          if (T[k * 7 + 1] > T[(k - 1) * 7 + 1] && T[(k - 1) * 7 + 1] < floorAt(T[(k - 1) * 7], T[(k - 1) * 7 + 2]) + 0.12) {
            sp.hit = { t: STRIKE1 + (k - 1) * SPL_DT, p: [T[(k - 1) * 7], T[(k - 1) * 7 + 1], T[(k - 1) * 7 + 2]] };
            break;
          }
        }
      }
      const WEATHERED = 0.12;
      function drawSplinters(f, t, lit) {
        splCount.fill(0);
        const put = (s, a, u, heat, fresh, scale = 1, vel = null) => {
          const b = a + 7, T = s.track;
          const sign = T[a + 3] * T[b + 3] + T[a + 4] * T[b + 4] + T[a + 5] * T[b + 5] + T[a + 6] * T[b + 6] < 0 ? -1 : 1;
          let q = qnorm([lerp(T[a + 3], sign * T[b + 3], u), lerp(T[a + 4], sign * T[b + 4], u), lerp(T[a + 5], sign * T[b + 5], u), lerp(T[a + 6], sign * T[b + 6], u)]);
          const speed = vel ? Math.hypot(vel[0], vel[1], vel[2]) : 0;
          const radial = speed > 2 ? 1 - smoothstep(0.1, 0.34, t - s.t0) : 0;
          if (radial > 0) {
            const d = [vel[0] / speed, vel[1] / speed, vel[2] / speed], roll = s.seed * TAU;
            const to = d[0] < -0.999 ? [0, 1, 0, 0] : qnorm([0, -d[2], d[1], 1 + d[0]]);
            const along = qmul(to, [Math.sin(roll / 2), 0, 0, Math.cos(roll / 2)]);
            const side = q[0] * along[0] + q[1] * along[1] + q[2] * along[2] + q[3] * along[3] < 0 ? -1 : 1;
            const lay = s.seed * 7.31;
            q = qnorm(q.map((x, i) => lerp(x, side * along[i], radial * (0.1 + 0.5 * (lay - Math.floor(lay))))));
          }
          const mesh = splMeshes[s.shape];
          mesh.data.set([lerp(T[a], T[b], u), lerp(T[a + 1], T[b + 1], u) + (heat >= 0 && fresh !== WEATHERED ? 0.005 : 0), lerp(T[a + 2], T[b + 2], u), s.len * scale * (fresh !== WEATHERED ? 1.004 : 1), ...q, heat, s.seed, fresh, s.slab ? 1 : 0, ...(vel || [0, 0, 0]), 0], splCount[s.shape] * 16);
          splCount[s.shape]++;
        };
        const age = 1 - smoothstep(6.2, 7.5, t);
        for (const s of splinters) {
          const e = (SPL_STEPS - 2) * 7, stays = Math.hypot(s.track[e] - tree.base[0], s.track[e + 2] - tree.base[2]) < 4.2;
          if (stays) put(s, e, 1, 0, WEATHERED);
          if (t < s.t0 || t > 7.6) continue;
          const x = (t - STRIKE1) / SPL_DT;
          const k = Math.min(SPL_STEPS - 2, Math.max(s.first, Math.floor(x))), u = sat(x - k);
          const heat = smoothstep(0.02, 0.22, t - s.t0) * Math.exp(-(t - s.t0) / 0.2) * age;
          const a = k * 7, T = s.track;
          const vel = [(T[a + 7] - T[a]) / SPL_DT, (T[a + 8] - T[a + 1]) / SPL_DT, (T[a + 9] - T[a + 2]) / SPL_DT];
          const high = T[a + 1] - floorAt(T[a], T[a + 2]) > 0.35;
          const lost = high && !s.peel ? smoothstep(s.slab ? 0.36 : 0.26, s.slab ? 0.5 : 0.4, t - s.t0) : 0;
          if (lost >= 1) continue;
          put(s, a, u, heat, lerp(WEATHERED, s.fresh, age), (stays ? 1 : 1 - smoothstep(6.6, 7.55, t)) * (1 - lost), vel);
        }
        const woodLit = { ...lit, uNoise: noise.noise, uFire: [fire[0], fire[1], fire[2], fire[3] * 0.3], uPixelScale: f.camera.pixelScale, uStrikeLamp: strikeLamp };
        for (let m = 0; m < splMeshes.length; m++) splMeshes[m].draw(f, splProg, woodLit, splCount[m], { cull: false });
      }
      function splinterSplashes(t) {
        for (const s of splinters) {
          if (!s.hit) continue;
          const a = t - s.hit.t;
          if (a < 0 || a > 0.22) continue;
          const p = s.hit.p, u = a / 0.22;
          for (let j = 0; j < 5; j++) {
            const an = s.seed * 40 + j * 1.3, vr = 0.5 + 0.9 * ihash(j, 5, s.shape), vy = 1.0 + 1.4 * ihash(j, 9, s.shape + 3);
            const at = (w) => [p[0] + Math.cos(an) * vr * w, Math.max(p[1] + vy * w - 4.9 * w * w, p[1] - 0.05), p[2] + Math.sin(an) * vr * w];
            const k = (1 - u) * (0.12 + 1.2 * lightNow);
            core.push(at(Math.max(a - 0.012, 0)), at(a), 0.006, 0.008, [k * 0.55, k * 0.65, k * 0.95], 0);
          }
        }
      }

      const core = ctx.segments(4096);
      const tlp = new Float32Array(32), tlc = new Float32Array(24);
      const fire = new Float32Array(4);
      const strikeLamp = new Float32Array(4);
      const flp = new Float32Array(12), flc = new Float32Array(9);
      const refl = new Float32Array(64);
      const airP = new Float32Array(256), airC = new Float32Array(256);
      let lightNow = 0;

      const farArcs = [], farFrags = [];
      {
        const r = FX.rng(3131);
        for (let g = 0; g < 3; g++) {
          let p = [strikePt[0], strikePt[1], strikePt[2]], dx = (g - 1) * 0.6, dz = 0.8;
          const pts = [p];
          const steps = 8 + Math.floor(r() * 7);
          for (let i = 0; i < steps; i++) {
            const gx = ground(p[0] + 1.5, p[2]) - ground(p[0] - 1.5, p[2]), gz = ground(p[0], p[2] + 1.5) - ground(p[0], p[2] - 1.5);
            const gl2 = Math.hypot(gx, gz) || 1;
            dx = 0.5 * dx - 0.5 * (gx / gl2) + (r() - 0.5) * 1.1;
            dz = 0.5 * dz - 0.5 * (gz / gl2) + (r() - 0.5) * 1.1 + 0.15;
            const len = Math.hypot(dx, dz) || 1;
            const x = p[0] + (dx / len) * 2.6, z = p[2] + (dz / len) * 2.6;
            p = [x, ground(x, z) + 0.45, z];
            pts.push(p);
          }
          farArcs.push({ pts: jag(r, pts, 0.45, 2, false), w: g === 1 ? 1 : 0.6 });
        }
        for (let i = 0; i < 18; i++) {
          const a = r() * TAU, v = v3.norm([Math.cos(a), 0.3 + r(), Math.abs(Math.sin(a)) * 0.8 + 0.1]);
          farFrags.push({ v: v3.scale(v, 16 + 30 * r()), k: 3 + 6 * r() });
        }
      }

      const WHITE = [0.62, 0.66, 1.0], VIOLET = [0.55, 0.42, 1.0];
      const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
      const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
      const whiten = (E) => smoothstep(0.08, 0.25, E);

      function storm(t) {
        const s = {};
        s.E1 = Math.pow(tableAt(t, TABLE1), 0.65);
        s.E2 = tableAt(t, TABLE2);
        s.E3 = tableAt(t, TABLE3);
        s.W1 = Math.max(s.E1, 0.92 * glowAt(t, STROKES1));
        s.W2 = Math.max(s.E2, 0.92 * glowAt(t, STROKES2));
        s.W3 = Math.max(s.E3, glowAt(t, STROKES3, 0.11));
        s.I1 = s.E1 * (0.9 + 0.1 * FX.noise1(t * 90, 5));
        s.I2 = s.E2 * (0.9 + 0.1 * FX.noise1(t * 90, 6));
        s.I3 = s.E3 * (0.9 + 0.1 * FX.noise1(t * 90, 7));
        s.blast1 = t >= STRIKE1 - 1e-4 ? Math.exp(-Math.max(t - STRIKE1, 0) / 0.07) : 0;
        s.blast2 = t >= STRIKE2 - 1e-4 ? Math.exp(-Math.max(t - STRIKE2, 0) / 0.07) : 0;
        s.lead1 = t >= LEAD1 && t < STRIKE1 - 1e-4 ? sat((t - LEAD1) / (STRIKE1 - LEAD1)) : -1;
        s.lead2 = t >= LEAD2 && t < STRIKE2 - 1e-4 ? sat((t - LEAD2) / (STRIKE2 - LEAD2)) : -1;
        s.flashes = [];
        for (const e of FLASHES) {
          const f = flashLevel(t, e);
          if (f) s.flashes.push(f);
        }
        s.flashes.sort((a, b) => b.I - a.I);
        return s;
      }

      function setLights(t, s) {
        tlp.fill(0); tlc.fill(0); flp.fill(0); flc.fill(0);
        const put = (arrP, arrC, i, p, w, c, k) => {
          arrP.set([p[0], p[1], p[2], w], i * 4);
          arrC.set([c[0] * k, c[1] * k, c[2] * k], i * 3);
        };
        const k1 = s.W1 + (s.lead1 >= 0 ? 0.012 + 0.05 * s.lead1 * s.lead1 : 0);
        const y1 = s.lead1 >= 0 ? lerp(48, 20, s.lead1) : 0;
        const c1 = s.lead1 >= 0 ? VIOLET : mix3(VIOLET, WHITE, whiten(s.W1));
        const hit1 = 1 + 1.7 * s.blast1;
        put(tlp, tlc, 0, [tip[0] + 0.5, tip[1] + 1.3, tip[2] - 1.1], 1.6, c1, k1 * 55 * hit1);
        put(tlp, tlc, 1, bolt1.trunkAt(Math.max(y1, 30)), 4, c1, k1 * 250 * hit1);
        put(tlp, tlc, 2, bolt1.trunkAt(Math.max(y1, 52)), 7, c1, k1 * 650 * hit1);
        put(tlp, tlc, 3, bolt1.trunkAt(Math.max(y1, 120)), 20, c1, k1 * 2300 * hit1);
        const k2 = s.W2 + (s.lead2 >= 0 ? 0.008 + 0.018 * s.lead2 : 0);
        const y2 = s.lead2 >= 0 ? lerp(420, 110, s.lead2) : 0;
        const c2 = s.lead2 >= 0 ? VIOLET : mix3(VIOLET, [0.66, 0.62, 1.0], whiten(s.W2));
        const q = FARK * FARK;
        put(tlp, tlc, 4, bolt2.trunkAt(Y2(Math.max(y2, 110))), 14 * FARK, c2, k2 * 15000 * q);
        put(tlp, tlc, 5, bolt2.trunkAt(Y2(Math.max(y2, 180))), 40 * FARK, c2, k2 * 90000 * q);
        put(tlp, tlc, 6, bolt2.trunkAt(Y2(Math.max(y2, 300))), 70 * FARK, c2, k2 * 150000 * q);
        if (k1 >= k2) put(tlp, tlc, 7, KEY1, 3, c1, k1 * 2100 * hit1);
        else put(tlp, tlc, 7, [strikePt[0] - 4, strikePt[1] + 8, strikePt[2] + 9], 4, c2, s.W2 * 900);
        const amb = [0, 0, 0];
        s.flashes.slice(0, 3).forEach((f, i) => {
          put(flp, flc, i, f.pos, 1, f.c, f.I * 0.027);
          for (let k = 0; k < 3; k++) amb[k] += f.c[k] * f.I * 0.0046;
        });
        for (let k = 0; k < 3; k++) amb[k] += WHITE[k] * (s.W1 * 0.009 + s.W2 * 0.02 + s.W3 * 0.01);
        s.amb = amb;
        s.k1 = k1;
        s.k2 = k2;
        s.key = k2 * 0.9 > k1 ? bolt2.trunkAt(Y2(190)) : KEY1;
        strikeLamp.set([tree.crotch[0] + 0.9, tree.crotch[1] - 0.2, tree.crotch[2] + 2.2, 19 * Math.pow(s.W1, 0.7) * (1 + 1.4 * s.blast1)]);
      }

      function lightWorld(t, s, eye, fire) {
        const near = s.k2 * 0.9 <= s.k1;
        const kn = s.W1 * (1 + 1.4 * s.blast1) + (s.lead1 >= 0 ? 0.01 + 0.04 * s.lead1 * s.lead1 : 0);
        const kf = s.W2 * (1 + 0.5 * s.blast2) + (s.lead2 >= 0 ? 0.008 + 0.02 * s.lead2 : 0);
        const tint = mix3([0.76, 0.78, 1.0], [0.86, 0.9, 1.0], whiten(near ? s.W1 : s.W2));
        const key = near ? kn * 4.3 : kf * 1.1;
        const dir = near ? v3.norm([0.42, 0.6, -0.68]) : v3.norm(v3.sub(bolt2.trunkAt(Y2(200)), SHADOW_AT));
        const hand = key > 0.55;
        const keyDir = hand ? dir : FILL_DIR.slice();
        const keySun = FILL.map((c, i) => (hand ? c * 0.45 + tint[i] * key : c));
        const cc = sat(s.E1 * 14) * (1 - smoothstep(0.1, 0.5, s.E1));
        const sky = kn * 0.11 + kf * 0.36 + s.W3 * 0.05 + 0.006 * cc;
        const fl = [0, 0, 0];
        for (const q of s.flashes) for (let i = 0; i < 3; i++) fl[i] += q.c[i] * q.I * 0.02;
        L.ambSky = BASE.ambSky.map((c, i) => c + tint[i] * sky + fl[i] + (hand ? FILL[i] * 0.12 : 0));
        L.ambGround = BASE.ambGround.map((c, i) => c + tint[i] * sky * 0.3 + fl[i] * 0.3);

        const lamps = [];
        const lamp = (i, k = 1, far = false) => {
          if (tlc[i * 3 + 2] * k < 0.01) return;
          lamps.push({ pos: [tlp[i * 4], tlp[i * 4 + 1], tlp[i * 4 + 2]], color: [tlc[i * 3] * k, tlc[i * 3 + 1] * k, tlc[i * 3 + 2] * k], radius: tlp[i * 4 + 3], far });
        };
        lamp(0, 0.6); lamp(1, 0.18); lamp(2, 0.12); lamp(4, 0.5, true); lamp(5, 0.35, true); lamp(7, near ? 0 : 1, !near);
        if (near && kn > 0.02) lamps.push({ pos: [tip[0] + 2.2, tip[1] - 3.0, tip[2] + 5.0], color: scale3(tint, kn * 30), radius: 1.2, nearTip: true });
        if (fire[3] > 0) lamps.push({ pos: [fire[0], fire[1], fire[2] + 0.5], color: scale3([1.3, 0.47, 0.11], fire[3] * 1.6), radius: 1.6, flame: true });
        if (kn > 0.02) lamps.push({ pos: [6, 26, 30], color: scale3(tint, kn * 2.3), radius: 6 });
        const foot = near ? s.W1 * (1 + 1.6 * s.blast1) * 6 : 0;
        if (foot > 0.3) lamps.splice(1, 0, { pos: [tree.base[0] + 0.6, tree.base[1] + 2.6, tree.base[2] + 2.2], color: scale3(tint, foot), radius: 0.8, shadow: 2, foot: true });
        const stroke = [157, 165, 182].indexOf(frameOf(t));
        if (stroke >= 0) {
          groundArcs[stroke].filter((a) => a.w === 1).slice(0, 2).forEach((a) => {
            const p = a.pts[a.pts.length >> 1];
            lamps.push({ pos: [p[0], p[1] + 0.4, p[2]], color: scale3([0.55, 0.45, 1.0], 1.6 * STROKES1[stroke].a), radius: 0.4, arc: true });
          });
        }
        world.lights = lamps.slice(0, 8);

        const flashes = [];
        const toward = (p) => v3.norm(v3.sub(p, eye));
        if (s.k1 > 0.004) {
          const c = mix3([0.55, 0.45, 1.0], [0.7, 0.72, 1.0], whiten(s.W1));
          flashes.push({ dir: toward(bolt1.trunkAt(46)), color: scale3(c, s.k1 * 1.1), size: 0.22 });
          flashes.push({ dir: toward(bolt1.trunkAt(150)), color: scale3(c, s.k1 * 1.4 * (1 + 0.5 * s.blast1)), size: 0.55 });
        }
        if (s.k2 > 0.004) flashes.push({ dir: toward(bolt2.trunkAt(Y2(360))), color: scale3(mix3([0.55, 0.45, 1.0], [0.7, 0.72, 1.0], whiten(s.W2)), s.k2 * 1.6), size: 0.36 });
        if (s.W3 > 0.004) flashes.push({ dir: toward(v3.add(bolt3.top, [-70, 0, 0])), color: scale3([0.6, 0.57, 1.0], s.W3 * 0.44), size: 0.36 });
        for (const q of s.flashes) flashes.push({ dir: toward(q.pos), color: q.c.map((c) => c * q.I * 0.11), size: 0.24 });
        world.flashes = flashes.slice(0, 4);
        return { keyDir, keySun, hand };
      }

      const LINK = 4.2;
      const leaderFront = (bolt, far, u) => (far
        ? lerp(bolt.arcAtY(Y2(420)), bolt.total * 1.01, Math.pow(u, 0.85))
        : lerp(bolt.arcAtY(42), bolt.total - LINK, u));
      const steppedFront = (bolt, far, lead) => {
        const q = lead * 7, f = Math.floor(q), frac = q - f;
        const jit = (k) => clamp((k + 0.7 * (ihash(k, 7, far ? 98 : 99) - 0.5)) / 7, 0, 1);
        return leaderFront(bolt, far, lerp(jit(f), jit(f + 1), smoothstep(0.0, 0.4, frac)));
      };
      const trunkPoint = (bolt, arc) => {
        const tr = bolt.trunk, a = bolt.arcs;
        let i = 1;
        while (i < tr.length - 1 && a[i] < arc) i++;
        return v3.lerp(tr[i - 1], tr[i], sat((arc - a[i - 1]) / Math.max(a[i] - a[i - 1], 1e-5)));
      };

      const vis2 = new Uint8Array(bolt2.segs.length).fill(1);
      let eyeNow = [0, 2.6, 37];
      const reel = (p, r) => {
        const dx = p[0] - eyeNow[0], dy = p[1] - eyeNow[1], dz = p[2] - eyeNow[2];
        const d = Math.hypot(dx, dy, dz);
        if (d <= 440) return [p, r];
        const k = 440 / d;
        return [[eyeNow[0] + dx * k, eyeNow[1] + dy * k, eyeNow[2] + dz * k], r * k];
      };
      const lastStroke = (list, t) => {
        let n = 0, at = 0;
        for (const q of list) if (t >= q.t - 1e-4) { n++; at = q.t; }
        return { n, at };
      };
      const windOf = (far, t) => {
        const { n, at } = lastStroke(far ? STROKES2 : STROKES1, t);
        const dx = n > 1 ? 5 * (at - (far ? STRIKE2 : STRIKE1)) : 0, y0 = far ? strikePt[1] : tip[1];
        return dx === 0 ? (p) => p : (p) => [p[0] + dx * smoothstep(y0, y0 + 20, p[1]), p[1], p[2]];
      };

      function emitBolt(bolt, t, st, far) {
        const { lead, I, E, blast = 0 } = st;
        let radiusAt = 0.1, brightAt = 1;
        const since = frameOf(t) - frameOf(far ? STRIKE2 : STRIKE1);
        const branches = lead < 0 && since >= 0 && since < BRANCH_FADE.length ? BRANCH_FADE[since] : 0;
        if (lead < 0 && I < 0.004 && E < 0.004 && branches < 0.004) return;
        const front = lead >= 0 ? steppedFront(bolt, far, lead) : 1e9;
        const link = !far && lead >= 0 ? smoothstep(0.72, 0.92, lead) * LINK : 0;
        const restrike = lastStroke(far ? STROKES2 : STROKES1, t).n;
        const wind = windOf(far, t);
        const w = whiten(E);
        const coreCol = lead >= 0 ? [0.72, 0.64, 1.0] : mix3([0.82, 0.76, 1.08], [1.0, 0.95, 1.06], w);
        const haloCol = lead >= 0 ? [0.42, 0.3, 1.0] : mix3([0.55, 0.46, 1.0], [0.55, 0.45, 1.0], w);
        const seed = far ? 9.3 : -1.7, soft = far ? 8 : 0.25;
        for (let i = 0; i < bolt.segs.length; i++) {
          const sg = bolt.segs[i];
          const upward = link > 0 && sg.level === 0 && sg.arc0 >= bolt.total - link;
          if (sg.arc0 > front && !upward) continue;
          if (far && !vis2[i]) continue;
          let k, rk = 1, hk = 0, wide = 0;
          if (lead >= 0) {
            const nearTip = upward ? 0 : smoothstep(front - (far ? 45 * FARK : 3.5), front, sg.arc1);
            if (sg.level === 0) {
              k = (upward ? 0.5 : 0.42) * (0.85 + 0.3 * sg.rnd) * (0.6 + 0.6 * lead) * (1 + 2.2 * nearTip * nearTip);
              rk = upward ? 0.5 : 0.72;
              hk = 0.05 * nearTip * nearTip;
            } else {
              const flick = Math.max(0.15, 0.7 + 0.9 * FX.noise1(t * 30 + sg.root * 1.7 + sg.id * 3.1, 21));
              k = 0.32 * Math.sqrt(sg.bright / 0.11) * flick * (0.6 + 0.5 * lead) * (1 + 1.6 * nearTip * nearTip) * (sg.level > 1 ? 0.55 : 1);
              rk = 0.65;
              if (!far && sg.root > 40) k *= 0.12;
            }
          } else {
            if (restrike > 1 && sg.level > 0) continue;
            if (sg.level === 0) {
              k = sg.bright * I * (far ? 28 : NEAR_K) * lerp(0.2, 1, smoothstep(0.1, 0.4, I));
              rk = far ? 0.34 + 1.2 * Math.pow(Math.max(I, E * 0.4), 0.7) : nearRadius(I, E);
              if (!far) {
                const grip = smoothstep(bolt.total - 1.6, bolt.total, sg.arc1);
                rk *= 1 + 0.7 * grip * grip;
                k *= 1 + 0.6 * grip;
              }
            } else {
              k = sg.bright * branches * 28 * (!far && sg.root > 46 ? 0.15 : 1);
              rk = 0.62 + 0.6 * Math.sqrt(branches);
            }
            if (restrike > 1) { k *= far ? 0.8 : 0.88; rk *= far ? 0.85 : 0.88; }
            if (sg.level < 2) {
              hk = sg.bright * (sg.level === 0 ? E * (far ? 1.05 : 0.46) * lerp(0.4, 1, smoothstep(0.06, 0.3, E)) * (1 + 0.55 * blast) * (0.75 + 0.5 * vn2(sg.arc0 * 0.22, 3, 57)) : branches * branches * 0.7);
              wide = sg.level === 0 ? (far ? 0.12 : 0.22) + 0.05 * blast : 0;
            }
          }
          const deck = (1 - 0.9 * smoothstep(far ? Y2(255) : 255, far ? Y2(390) : 390, sg.a[1])) * (sg.sky ?? 1);
          k *= deck;
          hk *= deck;
          if (far && sg.level > 0) {
            const sk = skylineFade((sg.a[0] + sg.b[0]) * 0.5, (sg.a[1] + sg.b[1]) * 0.5, (sg.a[2] + sg.b[2]) * 0.5);
            k *= sk;
            hk *= sk;
          }
          if (k < 0.004 && hk < 0.004) continue;
          let a = wind(sg.a), b = wind(sg.b);
          if (sg.level === 0 && sg.arc1 >= bolt.total - 1e-3) { radiusAt = sg.rb; brightAt = sg.bright; }
          let ra = sg.ra * rk, rb = sg.rb * rk;
          if (far) {
            const A = reel(a, ra * 1.25), B = reel(b, rb * 1.25);
            a = A[0]; ra = A[1]; b = B[0]; rb = B[1];
          }
          const unit = far ? 0.12 : 1;
          chan(a, b, ra, rb, scale3(coreCol, k), scale3(haloCol, hk), hk > 0 ? 1 : 0, hk > 0 ? wide : 0, sg.arc0 * unit, sg.arc1 * unit, far ? seed + sg.id * 0.37 : seed - sg.id * 0.37, soft);
        }
        if (!far && lead < 0 && I > 0.02) {
          const tr = bolt.trunk, n = tr.length - 1, end = tr[n], dir = v3.norm(v3.sub(end, tr[Math.max(0, n - 4)]));
          const k = brightAt * I * NEAR_K * lerp(0.2, 1, smoothstep(0.1, 0.4, I)) * (restrike > 1 ? 0.8 : 1);
          const r = radiusAt * nearRadius(I, E) * (restrike > 1 ? 0.76 : 1) * 1.5;
          chan(end, v3.add(end, v3.scale(dir, 0.5)), r, r * 0.5, scale3(coreCol, k * 1.4), [0, 0, 0], 0, 0, bolt.total, bolt.total + 0.5, seed, 0.2);
        }
        if (link > 0.5) {
          const base = trunkPoint(bolt, bolt.total - link * 0.45);
          strand([base, [base[0] - 0.7, base[1] + 0.9, base[2] + 0.2], [base[0] - 0.9, base[1] + 1.7, base[2] + 0.3]], 0.35, [0.6, 0.45, 1.0], 0.02, 0.004);
          const base2 = trunkPoint(bolt, bolt.total - link * 0.8);
          strand([base2, [base2[0] + 0.6, base2[1] + 0.6, base2[2] - 0.1], [base2[0] + 1.0, base2[1] + 0.8, base2[2] - 0.2]], 0.25, [0.6, 0.45, 1.0], 0.015, 0.003);
        }
      }

      function emitDistant(t, s) {
        if (s.I3 < 0.004) return;
        const again = t >= F(427) - 1e-4;
        for (const sg of bolt3.segs) {
          if (!sg.seen || sg.level > 1 || (sg.level === 1 && (sg.id > 2 || again))) continue;
          const y = (sg.a[1] + sg.b[1]) * 0.5;
          const up = 1 - smoothstep(130, 292, y);
          const veil = 0.18 + 0.82 * smoothstep(-6, 110, y - bolt3.floorY);
          const uneven = 0.5 + 1.0 * vn2(sg.arc0 * 0.045, 5, 71);
          const k = sg.bright * s.I3 * (sg.level === 0 ? 10 : 30) * up * up * veil * uneven;
          if (k < 0.004) continue;
          const A = reel(sg.a, sg.ra * (again ? 1.2 : 1.4)), B = reel(sg.b, sg.rb * (again ? 1.2 : 1.4));
          const main = sg.level === 0;
          chan(A[0], B[0], A[1], B[1], scale3([0.8, 0.78, 1.0], k * 0.12), scale3([0.5, 0.43, 1.0], s.E3 * (main ? 0.17 : 0.06) * up * veil * uneven), 1, main ? 0.42 : 0.22,
            sg.arc0 * 0.035, sg.arc1 * 0.035, 13.7 + sg.id * 0.31, -8);
        }
      }

      function trunkCurrent(set, kTop, rTop, col, kf, leaps) {
        const { pts, spurs, leap, fork, cut } = trunkPaths[set], n = pts.length - 1;
        const open = (u) => Math.max(
          1 - smoothstep(0.1, 0.17, u),
          smoothstep(0.25, 0.28, u - 0.05 * set) * (1 - smoothstep(0.37, 0.42, u - 0.05 * set)),
          0.8 * smoothstep(0.55, 0.58, u + 0.03 * set) * (1 - smoothstep(0.64, 0.68, u + 0.03 * set)),
          0.7 * smoothstep(0.81, 0.84, u));
        let total = 0;
        for (let i = 0; i < n; i++) total += v3.len(v3.sub(pts[i + 1], pts[i]));
        let acc = 0;
        for (let i = 0; i < n; i++) {
          const a = pts[i], b = pts[i + 1], s1 = acc + v3.len(v3.sub(b, a)), u = (acc + s1) * 0.5 / total;
          if (u > cut) break;
          const o = open(u) * smoothstep(0.22, 0.42, vn2(u * 31.0 + set * 3.1, 1.3 + set * 0.6, 44) + 0.4 * (1 - smoothstep(0.08, 0.14, u)));
          const kk = kTop * kf * o * (0.45 + 1.1 * vn2(u * 67.0, 2.0 + set * 1.7, 91)) * lerp(1.0, 0.5, smoothstep(0.06, 0.2, u));
          const r = lerp(rTop * 0.75, 0.014, smoothstep(0.0, 0.2, u)) * (0.55 + 0.9 * vn2(u * 83.0, 5.0 + set, 17));
          if (kk >= 0.02) chan(a, b, r, r * (0.7 + 0.6 * ihash(i, 3, 29)), scale3(col, kk), scale3([0.55, 0.46, 1.0], kk * 0.012), 1, 0, -(acc + 1.0), -(s1 + 1.0), -3.3, 0.12);
          acc = s1;
        }
        spurs.forEach((sp) => {
          const o = open(sp.u) * (sp.u < cut ? 1 : 0);
          if (o > 0.3) strand(sp.pts, kTop * kf * 0.3 * o, col, 0.011, 0.002, 0.1, (v) => Math.pow(1 - v, 1.2), null, 1, 0.12);
        });
        if (leaps) {
          strand(leap, kTop * kf * 0.55, col, 0.02, 0.012, 0.25, (v) => 1 - 0.35 * v, null, 1, 0.15);
          strand(fork, kTop * kf * 0.25, col, 0.01, 0.002, 0.1, (v) => Math.pow(1 - v, 1.1), null, 1, 0.15);
        }
      }

      function strand(pts, k, col, r0, r1, halo = 0.3, win = null, off = null, grown = 1, soft = 0.2) {
        const n = pts.length - 1;
        let s = 0;
        for (let i = 0; i < n; i++) {
          const u = i / n;
          if (u >= grown) break;
          const a = off ? v3.add(pts[i], off) : pts[i], b = off ? v3.add(pts[i + 1], off) : pts[i + 1];
          const s1 = s + v3.len(v3.sub(b, a));
          const kk = k * (win ? win(u) : 1 - 0.6 * u);
          if (kk >= 0.004) chan(a, b, lerp(r0, r1, u), lerp(r0, r1, (i + 1) / n), scale3(col, kk), scale3(col, kk * halo * 0.12), halo > 0 ? 1 : 0, 0, s, s1, 4.4, soft);
          s = s1;
        }
      }
      const flexAt = (p, t) => {
        const flex = smoothstep(0.08, 0.012, p[3]), limb = smoothstep(0.24, 0.05, p[3]), w = t * (TAU / 8);
        const gust = 1 + 0.45 * Math.sin(t * 2.3561945 + p[0] * 0.08);
        const ju = t - 2.6166667, jolt = ju > 0 ? Math.exp(-ju / 0.35) * Math.sin(ju * 37.7) : 0;
        const sway = [Math.sin(w * 6 + p[1] * 0.7 + p[2] * 0.9), 0.35 * Math.sin(w * 7 + p[0] * 0.8), 0.6 * Math.sin(w * 5 + p[0] * 0.6)];
        const shiver = [Math.sin(w * 20 + p[1] * 3.1 + p[2] * 2.3), Math.sin(w * 23 + p[0] * 2.9 + p[1] * 1.7), Math.sin(w * 18 + p[1] * 2.2 + p[0] * 2.6)];
        const sh = [0.04, 0.03, 0.03], jl = [0.05, 0.02, 0.03];
        return [0, 1, 2].map((i) => p[i] + limb * gust * 0.024 * sway[i] + flex * gust * shiver[i] * sh[i] + (0.4 * limb + flex) * jolt * jl[i]);
      };

      function airSamples(t, s, fireAmt) {
        let n = 0;
        const put = (p, R, col, k, lam) => {
          if (n >= 64 || k <= 2e-5) return;
          airP.set([p[0], p[1], p[2], R], n * 4);
          airC.set([col[0] * k, col[1] * k, col[2] * k, lam], n * 4);
          n++;
        };
        const along = (bolt, a0, a1, ds, J, col, lam, R, wind) => {
          for (let a = a1; a > a0 + 0.5; a -= ds) {
            const len = Math.min(ds, a - a0);
            put(wind(trunkPoint(bolt, a - len * 0.5)), R, col, J * len, lam);
          }
        };
        const G1 = Math.max(s.E1, 0.55 * s.W1);
        if (G1 > 0.004 || s.lead1 >= 0) {
          const front = s.lead1 >= 0 ? leaderFront(bolt1, false, s.lead1) : bolt1.total;
          const J = s.lead1 >= 0 ? 0.0009 : 0.012 * G1 * (1 + 0.6 * s.blast1);
          const col = s.lead1 >= 0 ? [0.45, 0.25, 0.95] : mix3([0.45, 0.24, 0.95], [0.55, 0.52, 1.1], whiten(s.E1));
          const wind = windOf(false, t);
          along(bolt1, bolt1.arcAtY(58), front, 2.6, J, col, 5, 2.2, wind);
          along(bolt1, bolt1.arcAtY(150), Math.min(front, bolt1.arcAtY(58)), 9, J, col, 6, 5, wind);
          if (s.lead1 < 0) put(tip, 1.3, [0.75, 0.66, 1.2], 0.08 * s.E1 * (1 + 1.5 * s.blast1), 4);
        }
        if (s.E2 > 0.004 || s.lead2 >= 0) {
          const front = s.lead2 >= 0 ? leaderFront(bolt2, true, s.lead2) : bolt2.total;
          const J = s.lead2 >= 0 ? 0.0008 : 0.01 * s.E2 * (1 + 0.5 * s.blast2);
          const col = mix3([0.45, 0.24, 0.95], [0.55, 0.52, 1.1], whiten(s.E2));
          along(bolt2, bolt2.arcAtY(Y2(420)), front, 11, J, col, 40, 6, windOf(true, t));
          if (s.lead2 < 0) put([strikePt[0], strikePt[1] + 2, strikePt[2] + 1], 2.5, [0.7, 0.6, 1.2], 0.12 * s.E2, 14);
        }
        if (fireAmt > 0) {
          const c = tree.crotch;
          put([c[0], c[1] + 0.7, c[2] + 0.3], 0.7, [1.0, 0.38, 0.09], 0.027 * fireAmt, 3);
          put([c[0] + 0.3, c[1] + 1.6, c[2] + 0.3], 0.9, [1.0, 0.38, 0.09], 0.015 * fireAmt, 3);
        }
        return n;
      }

      let visEye = null;
      function updateVisibility(eye) {
        if (visEye && Math.hypot(eye[0] - visEye[0], eye[1] - visEye[1], eye[2] - visEye[2]) < 3) return;
        visEye = eye.slice();
        bolt2.segs.forEach((sg, i) => {
          const m = v3.lerp(sg.a, sg.b, 0.5);
          let ok = 1;
          for (let k = 1; k < 40; k++) {
            const u = 0.2 + (k / 40) * 0.78;
            const x = lerp(eye[0], m[0], u), y = lerp(eye[1], m[1], u), z = lerp(eye[2], m[2], u);
            if (y < ground(x, z) - 1 && Math.hypot(m[0] - strikePt[0], m[2] - strikePt[2]) > 16) { ok = 0; break; }
          }
          vis2[i] = ok;
        });
      }

      let lastState = null;
      return {
        fluid,
        reset() {
          fluid.reset();
          vol.reset();
          sparks.reset();
          world.reset();
          visEye = null;
        },
        step(t, dt) {
          if (t > STRIKE1 - 0.1) {
            const g = 1 + 0.35 * Math.sin(TAU * t * 7 / 8 + 0.6) + 0.2 * Math.sin(TAU * t * 13 / 8 + 2.1) + 0.1 * Math.sin(TAU * t * 23 / 8);
            fluid.params.wind = [2.7 * g, 0.3, 0.3];
            fluid.step(t, dt, fireU);
          }
          sparks.step(t, dt, sparkU);
          world.step(t, dt);
        },
        camera(t) {
          const k = 0.5 - 0.5 * Math.cos((TAU * t) / 8);
          const pose = {
            eye: [1.4 - 2.4 * k, 4.3 + 0.25 * k, 38.2 - 3.0 * k],
            target: [1.6 - 1.2 * k, 8.85 - 0.2 * k, 0],
            fov: 54,
          };
          let jx = 0, jy = 0, roll = 0;
          const jolt = (u, a) => {
            if (u <= 0 || u > 1.2) return;
            const e = a * Math.exp(-u / 0.16) * smoothstep(0, 0.05, u);
            jx += 0.008 * Math.sin(TAU * 9 * u) * e;
            jy += 0.028 * Math.sin(TAU * 10 * u) * e;
            roll += 0.0006 * Math.sin(TAU * 7 * u) * e;
          };
          for (const s of STROKES1) jolt(t - (s.t + 0.12), s.a);
          jolt(t - (STRIKE2 + 1.15), 0.25);
          pose.target = [pose.target[0] + jx, pose.target[1] + jy, pose.target[2]];
          pose.up = [roll, 1, 0];
          return pose;
        },
        render(f) {
          const t = f.time;
          const s = storm(t);
          lastState = s;
          setLights(t, s);
          lightNow = s.W1 + s.W2 * 0.3 + (s.flashes.length ? 0.1 * s.flashes[0].I : 0);

          refl.fill(0);
          let reflC = [0, 0, 0];
          {
            const near = s.E1 + (s.lead1 >= 0 ? 0.015 : 0) >= s.E2 + (s.lead2 >= 0 ? 0.015 : 0);
            const bolt = near ? bolt1 : bolt2;
            const I = near ? (s.E1 > 0.004 ? Math.max(s.E1, 0.6 * s.W1) : 0) + (s.lead1 >= 0 ? 0.02 : 0) : (s.E2 > 0.004 ? Math.max(s.E2, 0.6 * s.W2) : 0) + (s.lead2 >= 0 ? 0.02 : 0);
            if (I > 0.004) {
              const tr = bolt.trunk, n = tr.length - 1, wind = windOf(!near, t);
              const lead = near ? s.lead1 : s.lead2;
              const front = lead >= 0 ? steppedFront(bolt, !near, lead) : 1e9;
              for (let i = 0; i < 16; i++) {
                if (near) {
                  const y = tip[1] + 30 * Math.pow(i / 15, 1.15);
                  refl.set([...wind(bolt.trunkAt(y)), bolt.arcAtY(y) <= front ? 1 : 0], i * 4);
                } else {
                  const idx = Math.round(n - (i / 15) * n * 0.45);
                  refl.set([...wind(tr[idx]), bolt.arcs[idx] <= front ? 1 : 0], i * 4);
                }
              }
              reflC = [9 * I, 8 * I, 15 * I];
            } else if (s.E3 > 0.004) {
              const tr = bolt3.trunk, n = tr.length - 1;
              for (let i = 0; i < 16; i++) refl.set([...tr[Math.round(n - (i / 15) * n * 0.45)], 1], i * 4);
              reflC = [0.75 * s.E3, 0.65 * s.E3, 1.2 * s.E3];
            }
          }

          const since = t - STRIKE1;
          const u = t < STRIKE1 ? t + 8 : t, aft = u - STRIKE1;
          const tailOut = 1 - smoothstep(8.4, 9.6, u);
          const flicker = (0.8 + 0.2 * FX.noise1(t * 9, 12)) * (0.9 + 0.1 * FX.noise1(t * 27, 13));
          const fireAmt = since > 0 ? smoothstep(0.2, 1.5, since) * flicker * (1 - 0.3 * smoothstep(4.8, 6.7, t)) * (1 - smoothstep(7.0, 7.75, t)) : 0;
          fire[0] = tree.crotch[0]; fire[1] = tree.crotch[1] + 0.6; fire[2] = tree.crotch[2] + 0.45;
          fire[3] = 150 * fireAmt;
          const lit = {
            uTLP: tlp, uTLC: tlc, uFlP: flp, uFlC: flc, uFlAmb: s.amb, uKeyPos: s.key, uCapA: capA, uCapB: capB, uCapN: tree.caps.length, uFire: fire,
          };

          const breath = 0.6 * Math.sin((t / 8) * Math.PI * 26) + 0.4 * Math.sin((t / 8) * Math.PI * 58 + 1);
          const ember = smoothstep(0, 0.4, aft) * (0.85 + 0.15 * breath) * (1 - 0.4 * smoothstep(5.0, 6.8, u)) * (1 - 0.35 * smoothstep(6.6, 7.8, u)) * tailOut;
          const tipHeat = (s.I1 + 0.4 * Math.exp(-aft * 2.0)) * tailOut * smoothstep(-0.001, 0, aft);
          fire[3] += 9 * ember * smoothstep(6.0, 7.2, u);
          const age = 1 - smoothstep(8.6, 9.6, u);
          const fresh = smoothstep(0, 0.02, aft) * age;
          let hand = false;
          drawTree = () => {
            G.bind(f.scene);
            G.setState({ depthTest: true, depthWrite: true });
            G.use(treeProg, {
              ...f.cameraUniforms(), ...lit, uFire: [fire[0], fire[1], fire[2], fire[3] * 0.5], ...(world.shadow ? world.shadow.uniforms() : { uShadowInfo: [0, 0, 0, 0] }),
              uNoise: noise.noise, uTime: t, uPixel: 1 / f.camera.pixelScale,
              uTip: tip, uCrotch: tree.crotch, uBase: tree.base, uChar: 0.8 + 0.2 * smoothstep(0, 0.12, aft) * age, uEmber: ember, uTipHeat: tipHeat,
              uSince: Math.max(aft, 0), uFresh: fresh, uI1: since >= 0 ? s.I1 : 0, uHand: hand ? 1 : 0, uStrikeLamp: strikeLamp, uSpine: spineU,
            });
            gl.bindVertexArray(treeVao);
            gl.drawElements(gl.TRIANGLES, tree.indices.length, gl.UNSIGNED_INT, 0);
            gl.bindVertexArray(null);
            G.setState({});
            drawSplinters(f, t, lit);
          };

          const w = lightWorld(t, s, f.camera.eye, fire);
          const clearing = 1 - smoothstep(8.6, 9.6, u);
          const struck = smoothstep(0, 0.09, aft) * clearing;
          if (world.veg) {
            world.veg.wind = { dir: [1, 0.3], strength: 1.2 + 0.5 * struck * Math.exp(-aft * 2), gust: 2.0 };
            const lay = struck * Math.exp(-Math.max(aft - 0.3, 0) / 2.5);
            const patch = (x, z, radius, [f0, f1], [c0, c1], seed) => {
              const char = lerp(c0, c1, struck);
              return { pos: [TREE.x + x, TREE.z + z], radius, flatten: lerp(f0, f1, lay), char: char * 0.42, burn: 0, seed };
            };
            world.veg.patches = [
              patch(0.6, 0.8, 3.2, [0.3, 0.88], [0.62, 0.9], 3), patch(3.4, 2.2, 2.2, [0.24, 0.8], [0.36, 0.55], 8), patch(-2.8, 3.0, 1.8, [0.2, 0.7], [0.3, 0.5], 12),
              patch(2.0, 5.2, 2.4, [0.22, 0.75], [0.14, 0.24], 17), patch(-4.6, -0.6, 2.0, [0.18, 0.6], [0.2, 0.34], 23),
            ];
          }
          hand = w.hand;
          const scorch = [TREE.x, TREE.z, 0.66 + 0.34 * smoothstep(0, 0.1, aft) * age, struck * (0.3 + 0.7 * Math.exp(-Math.max(aft, 0) * 0.7))];
          const rflFire = [fire[0], fire[1], fire[2], fire[3] * Math.max(fireAmt, 0.3)];
          for (const u of [world.terrain.uniforms, world.water.uniforms]) {
            u.uRfl = refl;
            u.uRflC = reflC;
            u.uRflFire = rflFire;
          }
          world.terrain.uniforms.uScorch = scorch;
          {
            const wl = new Float32Array(32);
            const farSeen = Math.max(0.12, sat(s.E2 * 12 + (s.lead2 >= 0 ? 0.3 : 0)));
            world.lights.slice(0, 8).forEach((l, i) => {
              const g = l.flame ? 0.42 : l.nearTip || l.foot ? 0 : l.arc ? 0.06 : l.far ? farSeen : 0.12;
              wl.set([l.color[0] * g, l.color[1] * g, l.color[2] * g, 1], i * 4);
            });
            world.water.uniforms.uWPointCol = wl;
          }
          world.terrain.uniforms.uFlashFar = Math.max(0.78 * sat(2.0 * (s.W1 + (s.lead1 >= 0 ? 0.01 + 0.03 * s.lead1 : 0))), 0.35 * sat(2.0 * s.W2));
          world.terrain.uniforms.uNearDim = 0.42 * sat(2.0 * (s.W1 + (s.lead1 >= 0 ? 0.01 + 0.03 * s.lead1 : 0)));
          world.terrain.uniforms.uFarDim = 0.77 * sat(2.0 * s.W2);
          world.terrain.uniforms.uFarLit = scale3([0.66, 0.7, 1.0], 2.6 * (0.16 * s.W1 + 0.6 * s.W2));
          world.terrain.uniforms.uPeak = [strikePt[0], strikePt[1], strikePt[2], s.W2 * (1 + 0.6 * s.blast2) * 9];

          world.time = t;
          skyFlash(s);
          world.drawSky(f);
          L.sunDir = w.keyDir;
          L.sun = w.keySun;
          world.drawShadows(f);
          world.drawItems(f);
          L.sunDir = BASE.sunDir.slice();
          L.sun = BASE.sun.slice();
          skyCalm();

          const gk = s.W1 * 2.4 + s.W2 * 0.3;
          const fl = s.flashes.length ? s.flashes[0].I : 0;
          const channelKey = gk > 0.02;
          vol.params.sunDir = channelKey ? v3.norm(v3.sub(s.key, tree.crotch)) : SUN_DIR;
          vol.params.sunColor = channelKey ? [0.035 + gk * 0.16 + fl * 0.02, 0.052 + gk * 0.165 + fl * 0.023, 0.09 + gk * 0.26 + fl * 0.04]
            : [0.085 + fl * 0.02, 0.062 + fl * 0.023, 0.05 + fl * 0.04];
          vol.medium.uGlowCol = [0.008 * gk + 0.036, 0.009 * gk + 0.047, 0.016 * gk + 0.08];
          vol.medium.uFirePos = [fire[0], fire[1], fire[2]];
          vol.medium.uFireI = fire[3] * 0.011;
          vol.medium.uFireT = t;
          vol.medium.uSpread = -0.25 + 0.35 * smoothstep(0.33, 0.43, since) + 1.6 * smoothstep(0.58, 0.94, since) + 8 * smoothstep(0.94, 1.14, since);
          const bx = ventU[24] - f.camera.eye[0], bz = ventU[26] - f.camera.eye[2], bl = Math.hypot(bx, bz) || 1;
          vol.medium.uSplit = [ventU[24], ventU[26]];
          vol.medium.uSide = [-bz / bl, bx / bl];
          const clear = 1 - smoothstep(7.15, 7.9, t);
          vol.medium.uDensity = 4.4 * clear * (1 - 0.3 * smoothstep(6.0, 6.9, t));
          vol.medium.uGrey = smoothstep(5.6, 6.8, t);
          vol.medium.uEmit = 3.8 * clear;
          vol.medium.uBurst = since > 0 ? 0.35 * smoothstep(0.01, 0.05, since) * Math.exp(-since / 0.3) : 0;
          if (t > STRIKE1 - 0.01 && clear > 0) f.volume(vol);

          {
            const amount = smoothstep(0.9, 2.4, aft) * (1 - 0.65 * smoothstep(6.5, 7.6, u)) * tailOut;
            if (amount > 0) {
              const half = f.capture ? 1 : 0.5, w2 = Math.ceil(f.width * half), h2 = Math.ceil(f.height * half);
              if (!plumeRT || plumeRT.tex.w !== w2 || plumeRT.tex.h !== h2) {
                if (plumeRT) G.destroyTarget(plumeRT);
                plumeRT = G.target(w2, h2, ['rgba16f'], { filter: 'linear' });
              }
              const c = tree.crotch;
              G.pass(plumeProg, plumeRT, {
                ...f.camera.uniforms(w2, h2), uSceneDepth: f.depth, uNoise: noise.noise, uCurl: noise.curl, uTime: t, uAmount: amount,
                uA: [c[0] - 0.3, c[1] + 0.9, c[2] - 0.15], uB: [c[0] + 14.0, c[1] + 10.0, c[2] - 3.0], uFirePos: [c[0], c[1] + 1.2, c[2] + 0.4],
                uFireCol: scale3([1.0, 0.36, 0.09], fire[3] * 0.038 * (1 - 0.6 * smoothstep(4.8, 6.7, t))), uSky: [0.09 + s.amb[0], 0.11 + s.amb[1], 0.16 + s.amb[2]],
                uFlashPos: bolt1.trunkAt(30), uFlashCol: scale3([0.62, 0.66, 1.0], s.W1 * 45),
              });
              f.overlay(mistComp, { uTex: plumeRT.tex }, 'premult');
            }
          }

          {
            const half = f.capture ? 1 : 0.5, w2 = Math.ceil(f.width * half), h2 = Math.ceil(f.height * half);
            if (!mistRT || mistRT.tex.w !== w2 || mistRT.tex.h !== h2) {
              if (mistRT) G.destroyTarget(mistRT);
              mistRT = G.target(w2, h2, ['rgba16f'], { filter: 'linear' });
            }
            G.pass(mistProg, mistRT, { ...f.camera.uniforms(w2, h2), uSceneDepth: f.depth, uNoise: noise.noise, uTime: t, uBase: [0.043, 0.056, 0.073], uFlAmb: s.amb, uStrikeVeil: scale3([0.018, 0.019, 0.033], s.W1 + 0.5 * s.W2), uFlP: flp, uFlC: flc, uTLP: tlp, uTLC: tlc, uScudN: f.capture ? 40 : 18 });
            f.overlay(mistComp, { uTex: mistRT.tex }, 'premult');
          }

          drawWeather(f, { uTLP: tlp, uTLC: tlc, uFlP: flp, uFlC: flc, uFlAmb: s.amb, uFire: fire }, s);
          sparks.draw(f);

          core.clear();
          chN = 0;
          updateVisibility(f.camera.eye);
          eyeNow = f.camera.eye;
          emitBolt(bolt1, t, { lead: s.lead1, I: s.I1, E: s.E1, blast: s.blast1 }, false);
          emitBolt(bolt2, t, { lead: s.lead2, I: s.I2, E: s.E2, blast: s.blast2 }, true);
          emitDistant(t, s);
          const frame = frameOf(t);
          if (frame >= 154 && frame <= 157) {
            const k = [0.45, 0.75, 1.1, 1.4][frame - 154], grown = [0.4, 0.65, 0.9, 1][frame - 154];
            streamers.forEach((st, i) => {
              const off = v3.sub(flexAt(st.root, t), st.root.slice(0, 3));
              const fk = 0.6 + 0.5 * Math.max(0, FX.noise1(t * 40 + Math.floor(i / 2) * 13, i >> 1) + 0.4);
              strand(st.pts, 1.1 * k * fk * st.w, [0.66, 0.55, 1.0], 0.012 * st.w, 0.001, 0.12, (u) => Math.pow(1 - u, 1.1), off, grown, 0.15);
            });
          }
          if (t > LEAD1 - 0.45 && t < STRIKE1) {
            const k = smoothstep(LEAD1 - 0.45, STRIKE1, t);
            tree.tips.forEach((p, i) => {
              const q = flexAt(p, t);
              for (let j = 0; j < 3; j++) {
                const fk = Math.max(0, FX.noise1(t * 19 + i * 7 + j * 31, i + j + 3));
                const a = j * 2.1 + i, L2 = 0.08 + 0.12 * fk;
                core.push(q, [q[0] + Math.cos(a) * L2 * 0.7, q[1] + L2 * 0.8, q[2] + Math.sin(a) * L2 * 0.4], 0.009, 0.001, [0.6 * k * fk, 0.42 * k * fk, 1.7 * k * fk], 0.7);
              }
            });
          }
          if (s.lead1 < 0 && s.I1 > 0.02) {
            const foot = bolt1.segs.reduce((m, sg) => (sg.level === 0 && (!m || sg.arc1 > m.arc1) ? sg : m), null);
            const restrike = lastStroke(STROKES1, t).n > 1;
            const rf = foot.rb * nearRadius(s.I1, s.E1) * (restrike ? 0.76 : 1);
            const kf = foot.bright * s.I1 * NEAR_K * lerp(0.2, 1, smoothstep(0.1, 0.4, s.I1)) * (restrike ? 0.8 : 1);
            const cc = mix3([0.82, 0.76, 1.08], [1.0, 0.95, 1.06], whiten(s.E1));
            const set = frame < 165 ? 0 : frame < 182 ? 1 : 2;
            const show = { 157: 1.0, 158: 0.55, 165: 0.7, 166: 0.3, 182: 0.8, 183: 0.3 }[frame] || 0;
            if (show) trunkCurrent(set, kf, rf, cc, show, frame === 157 || frame === 158 || frame === 165);
            const grip = kf * (0.55 + 1.2 * s.blast1) * smoothstep(0.02, 0.12, s.I1);
            claws[set].forEach((c) => strand(c.pts, grip * c.w, cc, rf * 0.42 * c.w, 0.0015, 0.2, (u) => Math.pow(1 - u, 1.25), null, 1, 0.12));
            const hk = s.E1 * smoothstep(0.12, 0.5, s.I1) * (1 + 0.6 * s.blast1);
            if (hk > 0.02) {
              const heart = v3.lerp(tip, [tree.spine[0][0], tree.spine[0][1], tree.spine[0][2]], 0.12);
              chan(v3.add(tip, [0, 0.12, 0.05]), heart, rf * 1.5, rf * 1.1, scale3(cc, kf * 1.2), scale3([0.66, 0.56, 1.0], hk * 0.75), 1, 0.9,
                -(bolt1.total + 0.1), -(bolt1.total + 0.4), -2.4, 0.3);
            }
            const k = [157, 158, 165, 166, 182].indexOf(frame);
            if (k >= 0) {
              const hot = s.I1 * (1 + 1.2 * s.blast1);
              const reach = (u) => Math.pow(1 - u, 3.2) * (0.35 + smoothstep(-0.35, 0.35, FX.noise1(u * 11 + frame * 3.7, 29)));
              burst.filter((b) => b.set === set && b.w > 0.5).forEach((b) => strand(b.pts, 1.6 * hot * b.w, [0.74, 0.66, 1.0], 0.009 * b.w, 0.0012, 0.3, reach, null, 1, 0.1));
              if (k < 2) corona.forEach((b) => strand(b.pts, (k ? 0.8 : 1.4) * hot * b.w, [0.82, 0.76, 1.05], 0.01 * b.w, 0.0012, 0.2, (u) => Math.pow(1 - u, 1.6), null, 1, 0.12));
            }
          }
          {
            const stroke = [157, 165, 182].indexOf(frame);
            if (stroke >= 0) {
              const k = 2.6 * STROKES1[stroke].a;
              groundArcs[stroke].forEach((a, i) => {
                const win = (u) => (1 - 0.7 * u) * smoothstep(-0.2, 0.35, FX.noise1(u * 17 + i * 7.3 + stroke * 3, 61 + i));
                strand(a.pts, k * a.w, [0.68, 0.6, 1.0], 0.011 * (0.45 + 0.55 * a.w), 0.003, 0.12, win, null, 1, 1.2);
              });
            }
          }
          {
            const fr = frame;
            if (fr === 368 || fr === 369 || fr === 389) {
              const k = fr === 369 ? 4 : 10;
              farArcs.forEach((a) => strand(a.pts, k * a.w, [0.6, 0.48, 1.0], 0.28, 0.1, 0.5, (u) => 1 - 0.6 * u, null, 1, 6));
            }
            if (fr === 368 || fr === 369) {
              const k = fr === 368 ? 1 : 0.5;
              core.push(strikePt, [strikePt[0], strikePt[1] + 1.2, strikePt[2]], 2.4 * k, 1.4 * k, [9 * k, 8 * k, 11 * k], 2.2);
            }
            const a = t - STRIKE2;
            if (a >= 0 && a < 0.25) {
              farFrags.forEach((q, i) => {
                const life = 0.07 + 0.17 * ihash(i, 2, 41);
                if (a >= life) return;
                const at = (w) => [strikePt[0] + q.v[0] * w, strikePt[1] + q.v[1] * w - 4.9 * w * w * 3.0, strikePt[2] + q.v[2] * w];
                const fade = (1 - a / life) * (i < 6 ? 1 : 0.5);
                core.push(at(Math.max(a - 0.03, 0)), at(a + 0.008), 0.12, 0.2, [q.k * 0.9 * fade, q.k * 0.55 * fade, q.k * 0.3 * fade], 0.8);
              });
            }
          }
          splinterSplashes(t);
          drawFragments(t);
          drawChannel(f);
          core.draw(f, { haloGain: 0.1, minPx: 0.9, soft: 0.3 });

          const gn = airSamples(t, s, fireAmt);
          if (gn > 0) {
            const w2 = Math.ceil(f.width / 2), h2 = Math.ceil(f.height / 2);
            if (!airRT || airRT.tex.w !== w2 || airRT.tex.h !== h2) {
              if (airRT) G.destroyTarget(airRT);
              airRT = G.target(w2, h2, ['rgba16f'], { filter: 'nearest' });
            }
            G.pass(airProg, airRT, { ...f.camera.uniforms(w2, h2), uSceneDepth: f.depth, uSP: airP, uSC: airC, uSN: gn, uTime: t });
            f.overlay(airUp, { uTex: airRT.tex, uHalf: [w2, h2] }, 'add');
          }
          if (since > 0.2) f.distortion(hazeProg, { uAux: vol.aux, uStrength: 1.0, uViewport: [f.distort.w, f.distort.h] });
        },
        look(t) {
          const s = storm(t);
          const hot = Math.max(s.E1, s.E2 * 0.5);
          return {
            exposure: 2.35 * (1.13 - 0.13 * sat(hot * 4)),
            tonemap: 'film',
            saturation: 1.0 - 0.14 * sat(hot),
            contrast: 1.0,
            lift: [0.0055, 0.0075, 0.013],
            bloom: 0.06 + 0.078 * hot,
            bloomThreshold: 0.6,
            streak: 0.005 + 0.006 * hot,
            streakThreshold: 8.0,
            streakTint: [0.55, 0.55, 1.0],
            flash: [0.0028, 0.0028, 0.0045].map((c) => c * s.E1),
            vignette: 0.36,
            aberration: 0,
          };
        },
        stats() {
          return { segments: bolt1.segs.length + bolt2.segs.length, treeTris: tree.indices.length / 3, lights: lastState ? lastState.flashes.length : 0 };
        },
      };
    },
  });
})();
