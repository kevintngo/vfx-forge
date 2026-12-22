(() => {
  'use strict';
  const FX = window.FX;
  const def = FX.defineMaterial;

  const STROKES = `
vec4 stroke(vec2 uv, int f, uint seed, float len, float wid, float leaf, out float top){
  vec2 x = uv * float(f); ivec2 i = ivec2(floor(x)); vec2 t = fract(x);
  vec4 best = vec4(0.0); top = -1.0;
  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++){
    ivec2 g = ivec2(xx, yy); vec4 h = phash(pwrap(i + g, ivec2(f)), seed), h2 = phash(pwrap(i + g, ivec2(f)), seed + 101u);
    vec2 c = vec2(g) + h.xy - t; float a = h.z * TAU; vec2 d = vec2(cos(a), sin(a));
    float L = len * (0.65 + 0.7 * h.w);
    vec2 r = -c; float u = dot(r, d) / L + 0.5, v = dot(r, vec2(-d.y, d.x));
    if (u < 0.0 || u > 1.0) continue;
    v += (h2.x - 0.5) * 0.35 * sin(u * PI);
    float w = wid * (leaf > 0.5 ? pow(sin(u * PI), 0.7) * (1.0 - 0.25 * u) : 1.0 - 0.85 * u);
    float k = 1.0 - abs(v) / max(w, 1e-4);
    float z = h2.y + u * 0.15;
    if (k > 0.0 && z > top){ top = z; best = vec4(saturate(k * 4.0), u, v / max(w, 1e-4), h2.z); }
  }
  return best;
}
`;

  def('soil', {
    tile: 2.0, relief: 0.045,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 4, 6, 3u), mid = pfbm(uv, 16, 4, 5u), fine = pfbm(uv, 64, 3, 7u);
  vec4 peb = pcell(pwarp(uv, 12, 0.015, 9u), 21, 11u, 0.95);
  float pr = 0.16 + 0.26 * fract(peb.z * 7.0);
  float pebble = smoothstep(pr, pr * 0.62, peb.x) * step(0.7, peb.z);
  vec4 grit = pcell(uv, 96, 13u, 1.0);
  float g = smoothstep(0.34, 0.16, grit.x) * step(0.55, grit.z);
  vec4 clod = pcell(pwarp(uv, 9, 0.03, 15u), 11, 19u, 0.9);
  height = 0.42 + big * 0.4 + mid * 0.16 + fine * 0.07 + (0.5 - clod.x) * 0.14 + pebble * (0.24 - 0.2 * peb.x) + g * 0.05;
  vec3 dirt = mix(vec3(0.05, 0.033, 0.02), vec3(0.15, 0.102, 0.062), smoothstep(-0.3, 0.35, big + mid * 0.6));
  dirt = mix(dirt, vec3(0.028, 0.02, 0.014), smoothstep(0.02, 0.34, pfbm(uv, 6, 5, 17u)));
  vec3 stone = mix(vec3(0.1, 0.092, 0.083), vec3(0.3, 0.25, 0.185), fract(peb.z * 13.0)) * (0.85 + 0.5 * mid);
  albedo = mix(dirt, stone, pebble);
  albedo = mix(albedo, vec3(0.24, 0.19, 0.13), g * 0.55);
  albedo *= 0.86 + fine * 0.55;
  rough = 0.94 - 0.2 * pebble;
  ao = 1.0 - 0.3 * smoothstep(0.1, -0.25, mid) - 0.25 * smoothstep(0.35, 0.6, clod.x) * (1.0 - pebble);
}`,
  });

  def('grass', {
    tile: 1.5, relief: 0.06,
    glsl: `${STROKES}
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 3, 5, 3u), dry = smoothstep(0.0, 0.35, pfbm(uv, 5, 5, 29u));
  vec3 col = mix(vec3(0.03, 0.024, 0.012), vec3(0.075, 0.055, 0.028), pvalue(uv, 40, 4u));
  float h = 0.18 + 0.1 * pfbm(uv, 24, 3, 9u), cover = 0.0;
  for (int l = 0; l < 6; l++){
    float top;
    vec4 b = stroke(uv + vec2(0.137, 0.291) * float(l), 20 + l * 3, 40u + uint(l) * 7u, 1.5, 0.085, 0.0, top);
    if (b.x <= 0.0) continue;
    float bh = 0.3 + 0.1 * float(l) + 0.12 * b.y + 0.08 * (1.0 - abs(b.z)) + 0.1 * big;
    if (bh < h) continue;
    vec3 green = mix(vec3(0.025, 0.07, 0.012), vec3(0.14, 0.23, 0.035), b.w);
    green = mix(green, vec3(0.3, 0.22, 0.08), step(0.86 - 0.5 * dry, b.w) * 0.85);
    col = mix(col, green * (0.55 + 0.75 * b.y) * (0.88 + 0.24 * step(0.0, b.z)), b.x);
    h = mix(h, bh, b.x); cover = max(cover, b.x);
  }
  albedo = col;
  height = h;
  rough = 0.78;
  ao = mix(0.55, 1.0, smoothstep(0.2, 0.75, h));
}`,
  });

  def('moss', {
    tile: 1.1, relief: 0.07,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = pwarp(uv, 6, 0.04, 3u);
  vec4 cush = pcell(w, 9, 5u, 0.95), tuft = pcell(pwarp(uv, 24, 0.01, 7u), 46, 11u, 1.0), leaf = pcell(uv, 150, 13u, 1.0);
  float dome = sqrt(saturate(1.0 - sq(cush.x * 1.25)));
  float big = pfbm(uv, 4, 5, 17u);
  height = 0.2 + dome * 0.5 + (0.55 - tuft.x) * 0.2 + (0.5 - leaf.x) * 0.1 + big * 0.2;
  vec3 c = mix(vec3(0.018, 0.038, 0.01), vec3(0.085, 0.135, 0.028), saturate(dome * 0.8 + (0.5 - tuft.x) * 0.6 + big));
  c = mix(c, vec3(0.15, 0.14, 0.035), smoothstep(0.55, 0.9, fract(cush.z * 3.0)) * saturate(0.6 - tuft.x));
  c = mix(c, vec3(0.075, 0.055, 0.03), smoothstep(0.05, 0.35, pfbm(uv, 7, 5, 23u)));
  c *= 0.75 + 0.55 * smoothstep(0.6, 0.15, leaf.x);
  albedo = c;
  rough = 0.95;
  ao = mix(0.4, 1.0, smoothstep(0.15, 0.7, height));
}`,
  });

  def('sand', {
    tile: 2.6, relief: 0.022,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float warp = pfbm(uv, 3, 5, 3u) * 1.8 + pfbm(uv, 7, 4, 4u) * 0.22 + pfbm(uv, 19, 3, 5u) * 0.05;
  float x = fract(uv.x * 11.0 + uv.y * 3.0 + warp);
  float ripple = x < 0.66 ? smoothstep(0.0, 0.66, x) : 1.0 - smoothstep(0.66, 1.0, x);
  float strength = smoothstep(-0.45, 0.15, pfbm(uv, 4, 4, 7u));
  float crest = strength * mix(0.7, 1.0, smoothstep(-0.2, 0.08, pfbm(uv, 9, 3, 31u)));
  float x2 = fract(uv.x * 5.0 - uv.y * 23.0 + warp * 1.3);
  float cross_ = (1.0 - abs(x2 * 2.0 - 1.0)) * (1.0 - strength) * smoothstep(-0.05, 0.25, pfbm(uv, 6, 3, 37u));
  vec4 grain = pcell(uv, 340, 9u, 1.0);
  float big = pfbm(uv, 3, 6, 11u), fine = pfbm(uv, 48, 3, 13u), mid = pfbm(uv, 13, 4, 17u);
  height = 0.4 + ripple * 0.32 * crest + cross_ * 0.08 + big * 0.3 + mid * 0.05 + fine * 0.04 + (0.5 - grain.x) * 0.03;
  vec3 c = mix(vec3(0.38, 0.245, 0.12), vec3(0.54, 0.38, 0.195), smoothstep(-0.3, 0.3, big + 0.3 * mid + 0.2 * (ripple - 0.5) * crest));
  c *= 0.8 + 0.4 * fract(grain.z * 17.0);
  c = mix(c, vec3(0.09, 0.07, 0.05), step(0.955, grain.z) * 0.8);
  c = mix(c, c * vec3(1.12, 1.08, 1.0), (1.0 - ripple) * 0.42 * crest);
  albedo = c * vec3(0.987, 0.991, 0.984);
  height -= 0.002;
  rough = 0.88 - 0.45 * step(0.985, fract(grain.z * 31.0));
  ao = 1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.3, x)) * crest;
}`,
  });

  def('snow', {
    tile: 3.0, relief: 0.035,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 3, 6, 3u), drift = pridge(pwarp(uv, 4, 0.08, 5u), ivec2(3, 8), 4, 7u);
  vec4 grain = pcell(uv, 300, 13u, 1.0);
  float carve = pridge(pwarp(uv, 6, 0.05, 9u), ivec2(5, 22), 3, 11u) * smoothstep(-0.1, 0.3, pfbm(uv, 4, 4, 15u));
  height = 0.4 + big * 0.35 + drift * 0.2 + carve * 0.14 + (0.5 - grain.x) * 0.025 + 0.035 * pfbm(uv, 40, 3, 17u);
  vec3 c = mix(vec3(0.62, 0.69, 0.8), vec3(0.84, 0.86, 0.89), smoothstep(0.3, 0.8, height));
  c *= 0.96 + 0.08 * fract(grain.z * 7.0);
  albedo = c;
  rough = 0.62 - 0.5 * step(0.975, fract(grain.z * 23.0));
  ao = mix(0.72, 1.0, smoothstep(0.25, 0.7, height));
}`,
  });

  def('gravel', {
    tile: 1.6, relief: 0.06, stones: true,
    glsl: `
vec4 stoneLayer(vec2 uv, int f, uint seed, float share){
  vec2 x = uv * float(f); ivec2 i = ivec2(floor(x)); vec2 t = fract(x);
  vec4 best = vec4(-1.0, 1.0, 0.0, 0.0);
  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++){
    ivec2 g = ivec2(xx, yy);
    vec4 h = phash(pwrap(i + g, ivec2(f)), seed);
    if (h.w > share) continue;
    vec4 h2 = phash(pwrap(i + g, ivec2(f)), seed + 517u);
    vec2 r = t - (vec2(g) + 0.15 + 0.7 * h.xy);
    float a = h.z * PI, el = 1.0 + 0.75 * h2.x * h2.x;
    vec2 ax = vec2(cos(a), sin(a));
    float R = 0.27 + 0.24 * h2.y * h2.y;
    vec2 q = vec2(dot(r, ax) / el, dot(r, vec2(-ax.y, ax.x))) / R;
    float ang = atan(q.y, q.x);
    float rim = 1.0 + 0.1 * sin(2.0 * ang + h2.z * TAU) + 0.08 * sin(3.0 * ang + h2.w * TAU);
    float a1 = h2.w * TAU, a2 = a1 + 2.0 + 1.6 * h.z;
    float side = max(dot(q, vec2(cos(a1), sin(a1))), dot(q, vec2(cos(a2), sin(a2)))) / 0.8;
    float d = max(length(q) / rim, side);
    if (d >= 1.0){ best.w = max(best.w, 1.0 - smoothstep(1.0, 1.4, d)); continue; }
    float top = min(pow(1.0 - d * d, 0.4), 0.82 - 0.55 * dot(q, vec2(cos(a2 + 1.9), sin(a2 + 1.9))));
    top = min(top, 0.9 - 0.5 * dot(q, vec2(cos(a1 + 2.6), sin(a1 + 2.6))));
    float z = R * (0.6 + 0.5 * h2.z) * max(top, 0.0);
    if (z > best.x) best.xyz = vec3(z, d, fract(h2.w * 7.0 + h.w * 13.0));
  }
  return best;
}
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 4, 5, 3u), fine = pfbm(uv, 110, 3, 5u);
  float ripple = 0.5 + 0.5 * sin((uv.x * 17.0 + uv.y * 5.0 + 1.3 * pfbm(uv, 5, 4, 9u)) * TAU);
  float h = 0.2 + big * 0.14 + fine * 0.02 + ripple * 0.012;
  vec3 c = mix(vec3(0.11, 0.086, 0.06), vec3(0.2, 0.165, 0.115), saturate(0.5 + 1.4 * pfbm(uv, 9, 4, 13u)));
  c *= 0.85 + 0.6 * fine + 0.22 * step(0.72, pvalue(uv, 300, 15u));
  float occ = 0.9, rg = 0.95, foot = 0.0;
  for (int l = 0; l < 4; l++){
    int f = l == 0 ? 9 : l == 1 ? 17 : l == 2 ? 37 : 89;
    float share = l == 0 ? 0.3 : l == 1 ? 0.5 : l == 2 ? 0.66 : 0.6;
    vec4 s = stoneLayer(pwarp(uv, f * 2, 0.07 / float(f), 41u + uint(l)), f, 11u + uint(l) * 5u, share);
    foot = max(foot, s.w * (l < 2 ? 1.0 : 0.6));
    if (s.x < 0.0) continue;
    float hs = 0.2 + big * 0.14 + s.x / (float(f) * 0.06) * 1.0 + 0.035 * pfbm(uv, f * 5, 3, 19u);
    if (hs <= h) continue;
    foot = 0.0;
    h = hs;
    float tone = fract(s.z * 13.0);
    vec3 stone = mix(vec3(0.09, 0.083, 0.072), vec3(0.34, 0.3, 0.25), tone);
    stone = mix(stone, vec3(0.22, 0.14, 0.09), step(0.84, fract(s.z * 29.0)));
    stone = mix(stone, vec3(0.08, 0.074, 0.07), step(0.92, fract(s.z * 53.0)));
    stone *= 0.75 + 0.5 * pfbm(uv, f * 5, 3, 23u) + 0.3 * step(0.72, pvalue(uv, 430, 29u));
    c = stone * (1.0 - 0.3 * smoothstep(0.55, 1.0, s.y));
    occ = 0.72 + 0.28 * smoothstep(1.0, 0.45, s.y);
    rg = 0.74 + 0.2 * fract(s.z * 3.0);
  }
  albedo = c * (1.0 - 0.35 * foot) * vec3(1.221, 1.259, 1.348); height = h + 0.265; ao = occ * (1.0 - 0.22 * foot); rough = rg;
}`,
  });

  def('mud', {
    tile: 2.4, relief: 0.035,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = pwarp(pwarp(uv, 5, 0.035, 3u), 19, 0.007, 5u);
  vec4 plate = pcell(w, 6, 7u, 0.9), shard = pcell(w, 17, 11u, 0.9);
  float big = pfbm(uv, 3, 5, 13u), fine = pfbm(uv, 70, 3, 17u);
  float gap = 0.012 + 0.055 * sq(pvalue(uv, 11, 19u));
  float open_ = smoothstep(0.34, 0.56, 0.65 * pvalue(uv, 5, 21u) + 0.35 * pvalue(uv, 13, 22u));
  float crack = (1.0 - smoothstep(gap * 0.4, gap, plate.w)) * open_;
  float small = (1.0 - smoothstep(0.01, 0.045, shard.w)) * smoothstep(0.45, 0.65, pvalue(uv, 7, 23u));
  float curl = exp(-plate.w * 9.0) * 0.16 * open_;
  height = 0.55 + big * 0.18 + fine * 0.04 + (plate.z - 0.5) * 0.16 * open_ + curl - crack * 0.5 - small * 0.14;
  vec3 c = mix(vec3(0.13, 0.085, 0.05), vec3(0.28, 0.2, 0.12), saturate(0.5 + big + (plate.z - 0.5) * 0.7));
  c = mix(c, c * 1.22, exp(-plate.w * 7.0) * (1.0 - crack));
  c *= 0.85 + 0.45 * fine + 0.18 * step(0.7, pvalue(uv, 240, 29u));
  c = mix(c, vec3(0.04, 0.027, 0.018), max(crack, small * 0.6));
  albedo = c * vec3(0.948, 0.939, 0.949);
  rough = 0.82 + 0.14 * crack;
  ao = 1.0 - 0.7 * crack - 0.3 * small;
}`,
  });

  def('basalt', {
    tile: 2.6, relief: 0.07,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = pwarp(uv, 4, 0.14, 3u);
  float ropes = pridge(pwarp(w, 3, 0.09, 6u), ivec2(2, 15), 3, 5u), fold = smoothstep(-0.28, 0.12, pfbm(uv, 3, 4, 7u));
  vec4 slab = pcell(pwarp(uv, 7, 0.04, 9u), 4, 11u, 0.95), ves = pcell(uv, 58, 13u, 1.0), ves2 = pcell(uv, 140, 17u, 1.0);
  float big = pfbm(uv, 3, 6, 19u), grain = pfbm(uv, 80, 3, 23u);
  float hole = smoothstep(0.34, 0.12, ves.x) * step(0.62, ves.z) * (1.0 - fold * 0.7);
  float pin = smoothstep(0.3, 0.12, ves2.x) * step(0.7, ves2.z);
  float crack = smoothstep(0.03, 0.004, slab.w) * smoothstep(0.35, 0.65, pvalue(uv, 5, 33u)) * (1.0 - 0.7 * fold);
  ropes = mix(0.4, ropes, smoothstep(-0.05, 0.25, pfbm(uv, 7, 4, 41u)));
  height = 0.45 + big * 0.3 + (ropes - 0.4) * 0.34 * fold + grain * 0.08 - hole * 0.22 - pin * 0.08 - crack * 0.35 + (slab.z - 0.5) * 0.12;
  vec3 c = mix(vec3(0.022, 0.021, 0.022), vec3(0.085, 0.078, 0.072), smoothstep(-0.2, 0.4, big + (ropes - 0.45) * fold * 0.4));
  c = mix(c, vec3(0.11, 0.06, 0.04), smoothstep(0.12, 0.42, pfbm(uv, 6, 5, 29u)) * 0.6);
  c *= 0.8 + 0.6 * grain + 0.3 * step(0.8, pvalue(uv, 200, 31u));
  c *= 1.0 - 0.5 * hole - 0.6 * crack;
  albedo = c;
  rough = 0.55 + 0.35 * smoothstep(-0.1, 0.25, pfbm(uv, 9, 4, 37u)) - 0.15 * fold * ropes;
  ao = 1.0 - 0.5 * hole - 0.25 * pin - 0.55 * crack - 0.25 * fold * (1.0 - ropes);
}`,
  });

  def('ash', {
    tile: 2.0, relief: 0.03,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 3, 6, 3u), drift = pfbm(pwarp(uv, 5, 0.07, 5u), ivec2(4, 9), 4, 7u), fine = pfbm(uv, 90, 3, 9u);
  vec4 clink = pcell(pwarp(uv, 34, 0.022, 11u), 34, 13u, 1.0), dust = pcell(uv, 220, 17u, 1.0);
  float lump = smoothstep(0.02, 0.09, clink.w) * step(0.8, clink.z) * smoothstep(-0.05, 0.25, pfbm(uv, 7, 4, 19u));
  height = 0.4 + big * 0.35 + drift * 0.25 + fine * 0.05 + lump * 0.22 + (0.5 - dust.x) * 0.04;
  vec3 c = mix(vec3(0.075, 0.07, 0.068), vec3(0.23, 0.215, 0.2), smoothstep(-0.3, 0.35, big + drift));
  c = mix(c, vec3(0.05, 0.045, 0.043) * (0.6 + 1.6 * fract(clink.z * 17.0)), lump);
  c *= 0.82 + 0.4 * fract(dust.z * 9.0);
  c = mix(c, vec3(0.4, 0.37, 0.33), step(0.975, fract(dust.z * 41.0)) * 0.6);
  albedo = c;
  rough = 0.96;
  ao = 1.0 - 0.2 * smoothstep(0.05, -0.3, drift);
}`,
  });

  def('asphalt', {
    tile: 3.0, relief: 0.01,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec4 a = pcell(uv, 120, 3u, 0.95), b = pcell(uv, 260, 5u, 1.0);
  float agg = smoothstep(0.03, 0.12, a.w) * step(0.35, a.z);
  float big = pfbm(uv, 3, 6, 7u), wear = smoothstep(-0.05, 0.3, pfbm(uv, 5, 5, 11u));
  vec4 k = pcell(pwarp(pwarp(uv, 6, 0.05, 13u), 27, 0.006, 15u), 4, 17u, 1.0);
  float crack = smoothstep(0.014, 0.002, k.w) * smoothstep(0.42, 0.62, pvalue(uv, 6, 19u));
  float tar = smoothstep(0.035, 0.012, k.w) * step(0.66, pvalue(uv, 4, 23u));
  height = 0.55 + agg * 0.2 * (0.4 + wear) + (0.5 - b.x) * 0.1 + big * 0.12 - crack * 0.6 + tar * 0.08;
  vec3 c = vec3(0.028, 0.028, 0.03) * (1.0 + 0.6 * big);
  c = mix(c, mix(vec3(0.07, 0.068, 0.065), vec3(0.24, 0.22, 0.19), fract(a.z * 11.0)), agg * (0.35 + 0.65 * wear));
  c += 0.012 * fract(b.z * 7.0);
  c = mix(c, vec3(0.012), max(crack, tar));
  albedo = c;
  rough = 0.86 - 0.2 * agg * wear - 0.5 * tar;
  ao = 1.0 - 0.55 * crack;
}`,
  });

  def('metalplate', {
    tile: 2.0, relief: 0.012, metal: 1,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 g = uv * vec2(3.0, 2.0);
  g.x += 0.5 * step(1.0, mod(g.y, 2.0));
  ivec2 id = pwrap(ivec2(floor(g)), ivec2(3, 2)); vec2 f = fract(g);
  vec2 e = min(f, 1.0 - f) / vec2(3.0, 2.0);
  float edge = min(e.x, e.y);
  float seam = 1.0 - smoothstep(0.0022, 0.0042, edge), bevel = smoothstep(0.004, 0.011, edge);
  vec4 h = phash(id, 7u);
  vec2 bolt = (min(f, 1.0 - f) - vec2(0.075, 0.1)) / vec2(3.0, 2.0);
  float br = length(bolt), head = 1.0 - smoothstep(0.0065, 0.0085, br), slot = head * (1.0 - smoothstep(0.0012, 0.0022, abs(bolt.x + bolt.y) * 0.707));
  float scratch = 0.0;
  for (int i = 0; i < 2; i++){
    vec2 q = uv * float(i == 0 ? 9 : 17); ivec2 c = ivec2(floor(q));
    for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++){
      ivec2 cc = c + ivec2(xx, yy); vec4 r = phash(pwrap(cc, ivec2(i == 0 ? 9 : 17)), 31u + uint(i));
      if (r.w < 0.45) continue;
      vec2 A = vec2(cc) + r.xy, d = vec2(cos(r.z * 7.0), sin(r.z * 7.0)) * (0.3 + 0.8 * fract(r.w * 13.0));
      vec2 pa = q - A; float t = clamp(dot(pa, d) / dot(d, d), 0.0, 1.0);
      scratch = max(scratch, smoothstep(0.022, 0.004, length(pa - d * t)) * sin(t * PI) * fract(r.w * 29.0));
    }
  }
  float grime = smoothstep(-0.05, 0.3, pfbm(uv, 5, 6, 11u)), chips = smoothstep(0.24, 0.3, pfbm(uv, 19, 6, 13u) + 0.3 * (1.0 - bevel));
  float paint = step(0.3, h.x) * (1.0 - chips);
  vec3 metal = vec3(0.27, 0.28, 0.3) * (0.82 + 0.3 * h.y) * (1.0 + 0.3 * pfbm(uv, ivec2(4, 90), 3, 53u));
  vec3 coat = h.z < 0.75 ? vec3(0.085, 0.1, 0.11) : vec3(0.42, 0.25, 0.04);
  vec3 c = mix(metal, coat, paint);
  c *= 1.0 - 0.6 * grime;
  c = mix(c, metal * 1.6, scratch);
  c = mix(c, vec3(0.02), seam);
  c = mix(c, metal * (0.7 + 0.5 * head), head * 0.8) * (1.0 - 0.7 * slot);
  albedo = c;
  rough = mix(0.32, 0.55, paint) + 0.35 * grime - 0.12 * scratch + 0.3 * seam;
  height = 0.5 + 0.3 * bevel - 0.45 * seam + head * 0.3 - slot * 0.15 - chips * 0.03 + 0.02 * pfbm(uv, 4, 4, 51u) - 0.02 * scratch;
  ao = 1.0 - 0.6 * seam - 0.3 * grime * (1.0 - bevel);
}`,
  });

  def('rust', {
    tile: 1.5, relief: 0.02, metal: 1,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = pwarp(uv, 5, 0.06, 3u);
  float patchy = pfbm(w, 4, 7, 5u) + 0.35 * pfbm(uv, 19, 4, 7u);
  float rusty = smoothstep(-0.12, 0.12, patchy);
  vec4 pit = pcell(uv, 90, 11u, 1.0), flake = pcell(w, 26, 13u, 0.95);
  float pits = smoothstep(0.3, 0.1, pit.x) * step(0.72, pit.z) * rusty;
  float peel = smoothstep(0.02, 0.07, flake.w) * step(0.6, flake.z) * smoothstep(0.1, 0.35, patchy);
  float streak = smoothstep(0.05, 0.4, pfbm(vec2(uv.x, uv.y), ivec2(26, 2), 4, 17u));
  vec3 steel = vec3(0.3, 0.3, 0.32) * (0.8 + 0.5 * pfbm(uv, 40, 3, 19u));
  vec3 rc = mix(vec3(0.075, 0.033, 0.019), vec3(0.24, 0.105, 0.038), smoothstep(-0.2, 0.35, pfbm(uv, 12, 6, 23u) + 0.2 * pfbm(uv, 60, 3, 37u)));
  rc = mix(rc, vec3(0.045, 0.022, 0.016), smoothstep(0.1, 0.4, pfbm(w, 9, 5, 29u)));
  vec3 c = mix(steel, rc, rusty);
  c = mix(c, c * vec3(0.75, 0.55, 0.4), streak * 0.6);
  c *= 0.85 + 0.3 * fract(pit.z * 7.0);
  albedo = c;
  rough = mix(0.34, 0.86, rusty);
  height = 0.5 + 0.12 * rusty + 0.2 * peel - 0.25 * pits + 0.06 * pfbm(uv, 60, 3, 31u) * rusty;
  ao = 1.0 - 0.3 * pits;
}`,
  });

  def('bark', {
    grain: false,
    tile: 1.0, relief: 0.09,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = uv + vec2(pfbm(uv, ivec2(4, 3), 5, 3u) * 0.09, pfbm(uv, 7, 3, 5u) * 0.04);
  vec4 ridge = pcell(w, ivec2(11, 3), 7u, 0.9), scale = pcell(w, ivec2(19, 12), 11u, 0.9);
  float furrow = smoothstep(0.02, 0.22, ridge.w);
  float grain = pfbm(uv, ivec2(60, 8), 3, 13u), fine = pfbm(uv, 70, 3, 17u);
  height = 0.15 + furrow * 0.55 + smoothstep(0.0, 0.1, scale.w) * 0.14 + grain * 0.14 + fine * 0.05 + (ridge.z - 0.5) * 0.1;
  vec3 c = mix(vec3(0.035, 0.022, 0.014), vec3(0.17, 0.125, 0.082), furrow * (0.6 + 0.8 * fract(scale.z * 5.0)));
  c = mix(c, vec3(0.2, 0.19, 0.165), smoothstep(0.05, 0.35, pfbm(uv, 5, 5, 19u)) * furrow * 0.7);
  c = mix(c, vec3(0.06, 0.11, 0.02), smoothstep(0.18, 0.4, pfbm(uv, 4, 6, 23u)) * 0.75);
  c *= 0.8 + 0.6 * grain + 0.3 * fine;
  albedo = c;
  rough = 0.93;
  ao = mix(0.4, 1.0, furrow);
}`,
  });

  def('planks', {
    tile: 2.0, relief: 0.012,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float row = floor(uv.y * 9.0); ivec2 id = ivec2(0, int(mod(row, 9.0)));
  vec4 h = phash(id, 3u);
  float x = uv.x + h.x, joint = fract(x * 2.0), board = floor(x * 2.0);
  vec4 b = phash(ivec2(int(mod(board, 2.0)), id.y), 5u);
  float fy = fract(uv.y * 9.0);
  float gap = 1.0 - smoothstep(0.012, 0.035, min(fy, 1.0 - fy));
  gap = max(gap, 1.0 - smoothstep(0.0008, 0.0025, min(joint, 1.0 - joint) * 0.5));
  float warp = pfbm(vec2(uv.x, uv.y + b.x), ivec2(3, 18), 4, 7u);
  float ring = fract((fy * 3.2 + warp * 4.0 + b.y * 5.0) * 1.6);
  float grain = smoothstep(0.0, 0.5, ring) * (1.0 - smoothstep(0.5, 1.0, ring));
  float fibre = pfbm(uv, ivec2(6, 420), 3, 11u);
  vec4 knot = pcell(vec2(uv.x, uv.y), ivec2(5, 9), 13u, 0.8);
  float k = smoothstep(0.16, 0.06, knot.x) * step(0.82, knot.z);
  float weather = smoothstep(-0.1, 0.35, pfbm(uv, 5, 6, 17u));
  vec3 c = mix(vec3(0.07, 0.04, 0.022), vec3(0.24, 0.15, 0.08), saturate(grain * 0.75 + fibre * 0.9 + 0.2 * b.z));
  c = mix(c, vec3(0.16, 0.15, 0.135) * (0.7 + 0.8 * grain), weather * 0.75);
  c = mix(c, vec3(0.035, 0.02, 0.012), k);
  vec2 nail = vec2(min(joint, 1.0 - joint) * 0.5 - 0.012, (fy - 0.5) / 9.0);
  float n = 1.0 - smoothstep(0.004, 0.006, length(nail));
  c = mix(c, vec3(0.05, 0.035, 0.028), n);
  c = mix(c, vec3(0.008), gap);
  albedo = c * (0.8 + 0.4 * b.w);
  rough = 0.72 + 0.2 * weather - 0.3 * n;
  height = 0.6 + grain * 0.07 + fibre * 0.12 - gap * 0.55 - k * 0.04 + n * 0.08 + (b.w - 0.5) * 0.08;
  ao = 1.0 - 0.7 * gap;
}`,
  });

  def('flagstone', {
    grain: false,
    tile: 3.0, relief: 0.03,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = pwarp(pwarp(uv, 6, 0.018, 3u), 23, 0.004, 5u);
  vec4 st = pcell(w, 4, 7u, 0.82);
  float big = pfbm(uv, 3, 6, 11u), grain = pfbm(uv, 90, 3, 13u), pock = pfbm(uv, 24, 4, 17u);
  float gap = 1.0 - smoothstep(0.022, 0.05 + 0.03 * pvalue(uv, 15, 19u), st.w);
  float worn = smoothstep(0.02, 0.22, st.w);
  float crack = smoothstep(0.016, 0.002, pcell(pwarp(uv, 13, 0.02, 23u), 7, 29u, 1.0).w) * step(0.62, pvalue(uv, 5, 31u));
  float moss = smoothstep(0.0, 0.25, pfbm(uv, 6, 5, 37u) + 0.55 * gap - 0.2);
  height = 0.6 + (st.z - 0.5) * 0.18 + worn * 0.12 + pock * 0.1 + grain * 0.04 - gap * 0.45 - crack * 0.2 + big * 0.1;
  vec3 c = mix(vec3(0.11, 0.1, 0.088), vec3(0.3, 0.265, 0.215), saturate(0.5 + big + (fract(st.z * 7.0) - 0.5) * 0.8));
  c *= 0.82 + 0.5 * grain + 0.3 * pock;
  c = mix(c, vec3(0.05, 0.038, 0.025), gap);
  c = mix(c, mix(vec3(0.035, 0.07, 0.012), vec3(0.13, 0.17, 0.03), pvalue(uv, 120, 41u)), moss);
  c *= 1.0 - 0.55 * crack;
  albedo = c;
  rough = 0.78 + 0.18 * moss - 0.12 * worn * (1.0 - moss);
  height += moss * 0.1;
  ao = 1.0 - 0.6 * gap * (1.0 - moss * 0.6) - 0.3 * crack;
}`,
  });

  def('masonry', {
    grain: false,
    tile: 2.4, relief: 0.035,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = uv + vec2(pfbm(uv, 8, 4, 3u), pfbm(uv, 8, 4, 5u)) * 0.012;
  float row = floor(w.y * 7.0); int r = int(mod(row, 7.0));
  vec4 h = phash(ivec2(r, 0), 7u);
  float x = w.x * 3.0 + h.x * 3.0 + 0.5 * mod(row, 2.0), col = floor(x);
  int c0 = int(mod(col, 3.0));
  vec4 b = phash(ivec2(c0, r), 9u);
  vec2 f = vec2(fract(x), fract(w.y * 7.0));
  vec2 e = min(f, 1.0 - f) / vec2(3.0, 7.0);
  float edge = min(e.x, e.y) + 0.006 * pfbm(uv, 30, 3, 11u);
  float joint = 1.0 - smoothstep(0.004, 0.009, edge), round_ = smoothstep(0.004, 0.03, edge);
  float big = pfbm(uv, 4, 6, 13u), grain = pfbm(uv, 80, 3, 17u), pit = pridge(uv, 18, 4, 19u);
  height = 0.3 + round_ * 0.3 + (b.x - 0.5) * 0.2 + big * 0.2 + pit * 0.12 + grain * 0.05 - joint * 0.25;
  vec3 c = mix(vec3(0.12, 0.105, 0.085), vec3(0.32, 0.27, 0.2), saturate(0.45 + big + (b.y - 0.5)));
  c *= 0.82 + 0.45 * grain + 0.35 * (pit - 0.35);
  c = mix(c, vec3(0.2, 0.18, 0.15) * (0.7 + grain), joint);
  float stain = smoothstep(0.05, 0.4, pfbm(uv, ivec2(9, 2), 5, 23u));
  c = mix(c, c * vec3(0.45, 0.42, 0.38), stain * 0.7);
  float moss = smoothstep(0.14, 0.34, pfbm(uv, 5, 6, 29u) + 0.3 * joint - 0.06);
  c = mix(c, vec3(0.06, 0.1, 0.018) * (0.6 + 1.4 * pvalue(uv, 130, 31u)), moss);
  albedo = c;
  rough = 0.86 + 0.1 * moss;
  ao = 1.0 - 0.45 * joint - 0.15 * (1.0 - round_);
}`,
  });

  def('ice', {
    tile: 3.2, relief: 0.01,
    glsl: `
vec2 cracks(vec2 uv, int n, uint seed, float len, float wander){
  vec2 q = uv + wander * vec2(pfbm(uv, 7, 4, seed + 5u), pfbm(uv, 7, 4, seed + 9u));
  float best = 9.0, str = 0.0;
  for (int i = 0; i < n; i++){
    vec4 h = phash(ivec2(i, 3), seed), h2 = phash(ivec2(i, 7), seed);
    float a = h.z * TAU, L = len * (0.4 + h.w);
    vec2 A = h.xy, ab = vec2(cos(a), sin(a)) * L;
    vec2 pa = q - A; pa -= floor(pa - ab * 0.5 + 0.5);
    float t = clamp(dot(pa, ab) / dot(ab, ab), 0.0, 1.0);
    float d = length(pa - ab * t) + 0.004 * sq(2.0 * t - 1.0) ;
    if (d < best){ best = d; str = (0.35 + 0.65 * h2.x) * sin(3.0 * t + 0.14) ; }
  }
  return vec2(best, saturate(str));
}
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 3, 6, 3u), depth = pfbm(pwarp(uv, 4, 0.1, 5u), 5, 6, 7u);
  vec2 k = cracks(uv, 14, 11u, 0.5, 0.05), k2 = cracks(uv, 46, 23u, 0.14, 0.02);
  float crack = smoothstep(0.0035, 0.0004, k.x) * k.y;
  float sheen = exp(-k.x * 70.0) * k.y;
  float hair = smoothstep(0.0018, 0.0002, k2.x) * k2.y * 0.7;
  vec4 bub = pcell(uv, 90, 29u, 1.0);
  float bubble = smoothstep(0.16, 0.07, bub.x) * step(0.86, bub.z) * smoothstep(-0.05, 0.2, pfbm(uv, 6, 4, 31u));
  float frostA = smoothstep(0.02, 0.45, pfbm(uv, 4, 7, 37u) + 0.2 * pfbm(uv, 30, 3, 41u));
  float frost = frostA * (0.55 + 0.6 * pvalue(uv, 220, 43u));
  vec3 c = mix(vec3(0.006, 0.028, 0.05), vec3(0.05, 0.14, 0.2), smoothstep(-0.35, 0.4, depth));
  c += vec3(0.02, 0.05, 0.065) * pfbm(uv, 14, 4, 47u);
  c = mix(c, vec3(0.32, 0.46, 0.55), saturate(sheen * 0.45 + bubble * 0.55 + hair * 0.6));
  c = mix(c, vec3(0.66, 0.74, 0.8), crack * 0.9);
  c = mix(c, vec3(0.55, 0.62, 0.68), saturate(frost) * 0.75);
  albedo = c;
  rough = 0.045 + 0.55 * saturate(frost) + 0.15 * crack;
  height = 0.5 + big * 0.2 + frost * 0.07 - crack * 0.2 - hair * 0.05;
  ao = 1.0;
}`,
  });

  def('litter', {
    tile: 1.3, relief: 0.05,
    glsl: `${STROKES}
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 3, 5, 3u);
  vec3 col = vec3(0.035, 0.022, 0.012) * (0.7 + 1.2 * pvalue(uv, 60, 5u));
  float h = 0.15 + 0.15 * pfbm(uv, 16, 4, 7u);
  for (int l = 0; l < 5; l++){
    float top;
    bool twig = l == 3;
    vec4 b = stroke(uv + vec2(0.211, 0.377) * float(l), twig ? 7 : 10 + l * 2, 60u + uint(l) * 9u, twig ? 1.6 : 1.1, twig ? 0.028 : 0.27, twig ? 0.0 : 1.0, top);
    if (b.x <= 0.0) continue;
    float bh = 0.3 + 0.11 * float(l) + 0.08 * (1.0 - abs(b.z)) + 0.1 * big + 0.04 * b.y;
    if (bh < h) continue;
    vec3 leaf = b.w < 0.4 ? vec3(0.16, 0.075, 0.022) : b.w < 0.7 ? vec3(0.26, 0.16, 0.035) : b.w < 0.88 ? vec3(0.09, 0.05, 0.022) : vec3(0.1, 0.13, 0.025);
    if (twig) leaf = vec3(0.08, 0.055, 0.035);
    leaf *= 0.7 + 0.7 * pvalue(uv, 90, 11u) + 0.25 * b.y;
    float rib = twig ? 0.0 : smoothstep(0.09, 0.02, abs(b.z)) + 0.6 * smoothstep(0.82, 0.95, sin((b.y * 9.0 - abs(b.z) * 2.2) * TAU * 0.5));
    leaf = mix(leaf, leaf * 1.7 + 0.02, saturate(rib) * 0.6);
    col = mix(col, leaf, b.x);
    h = mix(h, bh, b.x);
  }
  albedo = col;
  height = h;
  rough = 0.75;
  ao = mix(0.45, 1.0, smoothstep(0.15, 0.7, h));
}`,
  });
})();
