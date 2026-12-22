(() => {
  'use strict';
  const FX = window.FX;
  const { v3, mat4 } = FX;
  const TAU = Math.PI * 2;
  const { clamp, lerp } = FX;
  const sstep = FX.smoothstep;
  const occShield = (f) => (f.ao ? 1 - (f.ao.foliage ?? 0.3) : 0);

  const _h = new Float64Array(3);
  function hash3(ix, iy, iz) {
    let x = (Math.imul(ix, 1664525) + 1013904223) | 0;
    let y = (Math.imul(iy, 1664525) + 1013904223) | 0;
    let z = (Math.imul(iz, 1664525) + 1013904223) | 0;
    x = (x + Math.imul(y, z)) | 0; y = (y + Math.imul(z, x)) | 0; z = (z + Math.imul(x, y)) | 0;
    x ^= x >>> 16; y ^= y >>> 16; z ^= z >>> 16;
    x = (x + Math.imul(y, z)) | 0; y = (y + Math.imul(z, x)) | 0; z = (z + Math.imul(x, y)) | 0;
    _h[0] = (x >>> 8) / 16777216; _h[1] = (y >>> 8) / 16777216; _h[2] = (z >>> 8) / 16777216;
    return _h;
  }
  const quint = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function grad(ix, iy, iz, dx, dy, dz) {
    const h = hash3(ix, iy, iz);
    return (h[0] * 2 - 1) * dx + (h[1] * 2 - 1) * dy + (h[2] * 2 - 1) * dz;
  }
  function gnoise(px, py, pz) {
    const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz), fx = px - ix, fy = py - iy, fz = pz - iz;
    const ux = quint(fx), uy = quint(fy), uz = quint(fz);
    const a = lerp(grad(ix, iy, iz, fx, fy, fz), grad(ix + 1, iy, iz, fx - 1, fy, fz), ux);
    const b = lerp(grad(ix, iy + 1, iz, fx, fy - 1, fz), grad(ix + 1, iy + 1, iz, fx - 1, fy - 1, fz), ux);
    const c = lerp(grad(ix, iy, iz + 1, fx, fy, fz - 1), grad(ix + 1, iy, iz + 1, fx - 1, fy, fz - 1), ux);
    const d = lerp(grad(ix, iy + 1, iz + 1, fx, fy - 1, fz - 1), grad(ix + 1, iy + 1, iz + 1, fx - 1, fy - 1, fz - 1), ux);
    return 1.6 * lerp(lerp(a, b, uy), lerp(c, d, uy), uz);
  }
  function gfbm(x, y, z, oct) {
    let a = 0.5, s = 0;
    for (let i = 0; i < oct; i++) {
      s += a * gnoise(x, y, z);
      x = x * 2.02 + 5.2; y = y * 2.02 + 1.3; z = z * 2.02 + 8.7;
      a *= 0.5;
    }
    return s;
  }
  function vn(x, z, s) {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const a = hash3(ix, iz, s)[0], b = hash3(ix + 1, iz, s)[0], c = hash3(ix, iz + 1, s)[0], d = hash3(ix + 1, iz + 1, s)[0];
    const u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
    return lerp(lerp(a, b, u), lerp(c, d, u), w);
  }
  function ragged(x, z, cx, cz, r, seed, rough = 0) {
    if (r <= 0) return 1;
    const dx = x - cx, dz = z - cz;
    if (Math.abs(dx) > r * 2.8 || Math.abs(dz) > r * 2.8) return 1;
    const a = seed * 2.39996, s = 1.6 / Math.max(r, 0.6);
    const px = dx + (vn(x * s, z * s, seed) - 0.5) * r * 1.15, pz = dz + (vn(x * s + 7.3, z * s + 2.1, seed + 3) - 0.5) * r * 1.15;
    const rx = px * Math.cos(a) - pz * Math.sin(a), rz = px * Math.sin(a) + pz * Math.cos(a);
    let d = Math.hypot(rx * 0.78, rz * 1.12) / r;
    d += (vn(x * s * 2.9, z * s * 2.9, seed + 5) - 0.5) * 0.75 + (vn(x * 2.7, z * 2.7, seed + 7) - 0.5) * 0.35;
    if (rough > 0) {
      const g = vn(x * s * 1.35 + 3.1, z * s * 1.35 + 8.7, seed + 9) - 0.5;
      d += rough * (g * 1.3 + (vn(x * s * 4.3, z * s * 4.3, seed + 11) - 0.5) * 0.5) * sstep(0.2, 0.8, d);
    }
    return sstep(0.72, 1.16, d);
  }
  function segDist(x, z, ax, az, bx, bz) {
    const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / Math.max(vx * vx + vz * vz, 1e-6), 0, 1);
    return Math.hypot(x - ax - vx * t, z - az - vz * t);
  }

  const GRASSY = new Set(['grass', 'moss']);
  function terrainInfo(world) {
    const o = world.terrain?.o;
    if (!o) return null;
    const layers = { base: 'rock', ...(o.layers || {}) };
    return { o, layers, patch: [...(o.patch || [0.12, 0, 0.1]), 0].slice(0, 3), cliff: o.cliff || [0.62, 0.8], peak: o.peak || [1e4, 4], flood: o.flood || [-1, 0.2, 0.1] };
  }
  function patchAmount(t, x, z) {
    const f = t.patch[0];
    const n = gfbm(x * f, z * f, 11, 5) + 0.25 * gfbm(x * f * 6, z * f * 6, 3, 3);
    return sstep(-t.patch[2], t.patch[2], n + t.patch[1]);
  }
  function floodAt(t, x, z) {
    return t.flood[0] > 0 ? t.flood[0] + t.flood[2] * gfbm(x * t.flood[1], z * t.flood[1], 9, 4) : 0;
  }
  function groundNormal(world, x, z, e = 0.35) {
    const hl = world.heightAt(x - e, z), hr = world.heightAt(x + e, z), hd = world.heightAt(x, z - e), hu = world.heightAt(x, z + e);
    return v3.norm([hl - hr, 2 * e, hd - hu]);
  }
  function makeMask(o) {
    let clearings = o.clearing ?? [];
    const cx = o.center?.[0] ?? 0, cz = o.center?.[1] ?? 0;
    if (typeof clearings === 'number') clearings = [[cx, cz, clearings, 0.58]];
    else if (!Array.isArray(clearings)) clearings = [[clearings.center?.[0] ?? cx, clearings.center?.[1] ?? cz, clearings.radius, clearings.keep ?? 0.58]];
    const avoid = o.avoid || [], areas = o.areas || null, paths = o.paths || [];
    return (x, z) => {
      let h = 1;
      clearings.forEach((c, i) => {
        const tuft = sstep(0.6, 0.8, vn(x * 1.15, z * 1.15, 17) * 0.72 + vn(x * 3.1, z * 3.1, 18) * 0.28) * 0.9;
        h *= lerp(c[3] ?? 0.58, 1, Math.max(ragged(x, z, c[0], c[1], c[2], 3 + i * 11, 1), tuft));
      });
      avoid.forEach((c, i) => { h *= ragged(x, z, c[0], c[1], c[2], 41 + i * 7); });
      if (areas) {
        let m = 0;
        areas.forEach((c, i) => { m = Math.max(m, 1 - ragged(x, z, c[0], c[1], c[2], 71 + i * 5)); });
        h *= m;
      }
      for (const p of paths) {
        const d = segDist(x, z, p[0], p[1], p[2], p[3]) + (vn(x * 1.7, z * 1.7, 13) - 0.5) * p[4] * 0.7 + (vn(x * 0.35, z * 0.35, 14) - 0.5) * p[4] * 0.6;
        h *= sstep(p[4] * 0.42, p[4] * 0.62, d);
      }
      return o.mask ? h * o.mask(x, z) : h;
    };
  }
  const centerOf = (world, o) => o.center || [world.shadowCenter[0], world.shadowCenter[2]];

  const CLASSIC_EFFECTS = new Set(['autocannon', 'beam', 'blades', 'explosion', 'lightning', 'teleport', 'water']);
  const CLASSIC_DEFS = { VEG_CLASSIC: 1 };
  const isClassic = (world) => !!world.ctx.classicFoliage;
  const register = FX.register;
  FX.register = (def) => {
    const create = def?.create;
    if (typeof create === 'function' && CLASSIC_EFFECTS.has(def.id)) def.create = (ctx) => { ctx.classicFoliage = true; return create.call(def, ctx); };
    return register(def);
  };

  function frustum(m) {
    const row = (i) => [m[i], m[4 + i], m[8 + i], m[12 + i]];
    const r0 = row(0), r1 = row(1), r2 = row(2), r3 = row(3);
    const add = (a, b, s) => a.map((x, i) => x + s * b[i]);
    return [add(r3, r0, 1), add(r3, r0, -1), add(r3, r1, 1), add(r3, r1, -1), add(r3, r2, 1), add(r3, r2, -1)].map((p) => {
      const l = Math.hypot(p[0], p[1], p[2]) || 1;
      return p.map((x) => x / l);
    });
  }
  function boxVisible(planes, mn, mx) {
    for (const p of planes) if (p[0] * (p[0] > 0 ? mx[0] : mn[0]) + p[1] * (p[1] > 0 ? mx[1] : mn[1]) + p[2] * (p[2] > 0 ? mx[2] : mn[2]) + p[3] < 0) return false;
    return true;
  }
  function sphereVisible(planes, x, y, z, r) {
    for (const p of planes) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false;
    return true;
  }
  const boxDist = (e, mn, mx) => Math.hypot(Math.max(mn[0] - e[0], 0, e[0] - mx[0]), Math.max(mn[1] - e[1], 0, e[1] - mx[1]), Math.max(mn[2] - e[2], 0, e[2] - mx[2]));

  FX.glsl.vegpatch = `
#include <noise>
float fxVegPatch(vec2 p, vec2 c, float r, float seed){
  vec2 q = p - c;
  if (max(abs(q.x), abs(q.y)) > r * 2.8) return 0.0;
  float s = 1.7 / max(r, 0.45);
  q += (vec2(vnoise2(p * s + seed * 7.13), vnoise2(p * s + seed * 3.7 + 19.0)) - 0.5) * r * 1.25;
  q = rot2(seed * 2.39996) * q;
  float d = length(q * vec2(0.78, 1.12)) / max(r, 1e-3);
  d += (fbm2(p * s * 2.7 + seed * 11.0, 4) - 0.47) * 1.05 + (vnoise2(p * 8.0 + seed) - 0.5) * 0.3;
  d += (vnoise2(q / max(length(q), 1e-3) * 2.3 + seed * 5.3) - 0.5) * 0.95 * smoothstep(0.25, 0.8, d);
  return 1.0 - smoothstep(0.7, 1.12, d);
}
`;

  FX.glsl.vegloop = `
#include <common>
uniform float uVegLoop;
float fxVegFreq(float w){ return uVegLoop > 0.0 ? max(1.0, floor(w * uVegLoop / TAU + 0.5)) * TAU / uVegLoop : w; }
float fxVegScroll(float speed, float scale){ return uVegLoop > 0.0 ? max(1.0, floor(speed * scale * uVegLoop + 0.5)) / (scale * uVegLoop) : speed; }
vec2 fxVegCircle(float speed, float t){
  if (uVegLoop <= 0.0) return vec2(speed * t, 0.0);
  float w = TAU / uVegLoop;
  return speed / w * vec2(sin(w * t), cos(w * t) - 1.0);
}
`;

  FX.glsl.vegfield = `
#include <common>
#include <noise>
#include <noisetex>
#include <vegloop>
uniform vec4 uVegWind;
uniform float uVegTime;
uniform vec4 uVegBox;
uniform sampler2D uVegMapA;
uniform sampler2D uVegMapB;
void fxVegField(vec2 p, out vec4 a, out vec4 b){
  a = vec4(0.0); b = vec4(0.0);
  if (uVegBox.w < 0.5) return;
  vec2 uv = (p - uVegBox.xy) / uVegBox.z;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return;
  a = textureLod(uVegMapA, uv, 0.0); b = textureLod(uVegMapB, uv, 0.0);
}
float fxVegScorch(vec2 p, float ch){
  if (ch <= 0.001) return 0.0;
  float g = vnoise2(p * 31.0);
  float n = vnoise2(p * 2.6 + 11.0) * 0.5 + vnoise2(p * 9.0) * 0.3 + g * 0.2;
  float e = smoothstep(0.24, 0.8, ch * 1.02 + (n - 0.5) * 1.2);
  return e * (1.0 - 0.8 * smoothstep(0.62, 0.86, vnoise2(p * 2.1 + 37.0) + (g - 0.5) * 0.25));
}
vec2 fxVegGust(vec2 p, float t){
  vec2 d = uVegWind.xy, q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x)));
  float a = textureLod(uNoise, vec3((q.x - t * fxVegScroll(4.5, 0.024)) * 0.024, q.y * 0.04, 0.31), 0.0).b;
  float b = textureLod(uNoise, vec3((q.x - t * fxVegScroll(6.5, 0.1)) * 0.1, q.y * 0.12, 0.73), 0.0).b;
  float c = textureLod(uNoise, vec3(q.x * 0.17 - t * fxVegScroll(0.9, 1.0), q.y * 0.2 + t * fxVegScroll(0.1, 1.0), 0.57), 0.0).b;
  return vec2(smoothstep(0.44, 0.68, a * 0.7 + b * 0.36 - 0.03), c * 2.0 - 1.0);
}
vec2 fxVegBend(vec2 p, float t){
  vec2 g = fxVegGust(p, t), d = uVegWind.xy;
  return (d * (0.12 + 0.6 * g.x * uVegWind.w) + vec2(-d.y, d.x) * g.y * 0.16) * uVegWind.z;
}
`;

  FX.glsl.vegshadow = `
#ifndef FX_SHADOW_UNIFORMS
#define FX_SHADOW_UNIFORMS
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowVP;
uniform vec4 uShadowInfo;
#endif
float fxVegShadow(vec3 p){
  if (uShadowInfo.w <= 0.0) return 1.0;
  vec4 c = uShadowVP * vec4(p, 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.003))) || any(greaterThan(q.xy, vec2(0.997))) || q.z > 1.0) return 1.0;
  float e = 2.2 * uShadowInfo.x, z = q.z - uShadowInfo.z * 1.5;
  float s = textureLod(uShadowMap, vec3(q.xy + vec2(e, 0.45 * e), z), 0.0) + textureLod(uShadowMap, vec3(q.xy + vec2(-0.45 * e, e), z), 0.0)
          + textureLod(uShadowMap, vec3(q.xy + vec2(-e, -0.45 * e), z), 0.0) + textureLod(uShadowMap, vec3(q.xy + vec2(0.45 * e, -e), z), 0.0);
  return mix(1.0, s * 0.25, uShadowInfo.w);
}
`;

  FX.glsl.veglight = `
#include <atmos>
#include <volumelights>
#include <lightshadow>
uniform vec3 uWAmbSky, uWAmbGround;
uniform vec4 uWPointPos[8];
uniform vec4 uWPointCol[8];
float fxNight(){
#ifdef VEG_CLASSIC
  return 0.0;
#else
  return smoothstep(1.1, 1.45, uWSunColor.b / max(uWSunColor.r, 1e-3)) * (1.0 - smoothstep(6.0, 9.0, luma(uWSunColor)));
#endif
}
vec3 fxLeafLight(vec3 albedo, vec3 trans, vec3 p, vec3 n, vec3 v, float shadow, float sunAo, float ao, float rough){
  vec3 L = uWSunDir;
  float NoL = dot(n, L);
  float wrap = saturate((NoL + 0.35) / 1.35);
  float night = fxNight();
  float greenish = smoothstep(0.0, 0.25, (albedo.g - max(albedo.r, albedo.b)) / max(albedo.g, 1e-4));
  float leafDark = 1.0 - smoothstep(0.14, 0.34, luma(albedo));
  float pull = night * greenish * leafDark;
  vec3 dim = albedo * mix(vec3(1.0), vec3(0.84, 0.97, 1.12), pull);
  vec3 dimT = trans * mix(vec3(1.0), vec3(0.76, 0.88, 1.05), night * greenish);
  vec3 direct = dim / PI * wrap * wrap * 1.35;
  float toSun = saturate(dot(-v, L));
  float through = saturate(0.25 - NoL * 0.75);
  float day = smoothstep(1.0, 3.0, luma(uWSunColor));
  direct += dimT / PI * (through * 0.5 + toSun * toSun * toSun * toSun * 1.5) * mix(0.55, 1.0, day);
  vec3 h = normalize(v + L);
  direct += (dim * 0.6 + 0.02) * D_GGX(saturate(dot(n, h)), max(rough * rough, 0.3)) * 0.06 * saturate(NoL * 2.0 + 0.3);
  vec3 col = uWSunColor * direct * shadow * sunAo;
  col += dim * mix(uWAmbGround, uWAmbSky, saturate(n.y * 0.5 + 0.5)) * ao;
  col += dimT * uWAmbSky * 0.12 * ao;
  for (int i = 0; i < 8; i++){
    vec4 C = uWPointCol[i];
    if (C.r + C.g + C.b <= 0.0) continue;
    vec3 d = uWPointPos[i].xyz - p; float w = uWPointPos[i].w, d2 = dot(d, d) + w * w + 1e-4;
    float nl = dot(n, d * inversesqrt(d2));
    vec3 lit = (albedo * saturate((nl + 0.5) / 1.5) + trans * (saturate(-nl) * 0.6 + 0.15)) / PI * C.rgb / d2 * mix(1.0, ao, 0.5);
    if (lit.r + lit.g + lit.b > 2e-4) lit *= fxPointVis(i, p + normalize(d) * 0.12);
    col += lit;
  }
  if (uLightGain > 0.0) col += (albedo + trans * 0.3) / PI * volumeIrradiance(p) * ao;
  return col;
}
`;

  const FIELD_FS = `
#include <vegpatch>
uniform vec3 uBox;
uniform float uRes;
uniform int uCount;
uniform vec4 uP[32];
uniform vec4 uK[32];
uniform vec4 uD[32];
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
void main(){
  vec2 p = uBox.xy + gl_FragCoord.xy / uRes * uBox.z;
  float fl = 0.0, ch = 0.0, burn = 0.0; vec2 dir = vec2(0.0);
  for (int i = 0; i < 32; i++){
    if (i >= uCount) break;
    vec4 P = uP[i], K = uK[i], D = uD[i];
    float c = fxVegPatch(p, P.xy, P.z, P.w);
    if (c <= 0.0) continue;
    float f = c * K.x;
    if (f > 0.0){
      vec2 org = P.xy + vec2(cos(P.w * 4.7), sin(P.w * 4.7)) * 0.35 * P.z;
      vec2 away = (p - org) / max(length(p - org), 1e-3);
      vec2 lay = vec2(cos(P.w * 2.4), sin(P.w * 2.4));
      away = normalize(mix(lay, away, 0.47 * smoothstep(0.25, 1.0, length(p - org) / P.z)));
      away = rot2((fbm2(p * 0.55 + P.w * 5.0, 3) - 0.47) * 2.4) * away;
      vec2 wob = vec2(vnoise2(p * 1.7 + P.w), vnoise2(p * 1.7 + P.w + 31.0)) - 0.5;
      dir += f * normalize(mix(D.xy, away, D.z) + wob * 0.9 + vec2(1e-4, 0.0));
    }
    fl = max(fl, f);
    ch = max(ch, c * K.y);
    burn = max(burn, c * K.z);
  }
  oA = vec4(fl, length(dir) > 1e-4 ? normalize(dir) : vec2(1.0, 0.0), ch);
  oB = vec4(burn, 0.0, 0.0, 1.0);
}`;

  const GROUND_FS = `
#include <common>
#include <camera>
#include <noise>
#include <atmos>
#include <vegfield>
#include <vegshadow>
uniform sampler2D uSceneDepth, uGround, uCanopy;
uniform vec4 uGroundBox, uCanopyBox;
uniform vec3 uWAmbSky, uCoverTint;
uniform float uMatGain;
uniform float uPatchGate;
out vec4 o;
vec3 fxScenePos(vec2 c){
  return worldFromNdc(vec3(c / uViewport, texelFetch(uSceneDepth, ivec2(c), 0).r) * 2.0 - 1.0);
}
float fxPatchGate(vec3 p){
  if (uPatchGate < 0.5) return 1.0;
  vec2 gv = (p.xz - uGroundBox.xy) / uGroundBox.z;
  float h = all(greaterThan(gv, vec2(0.0))) && all(lessThan(gv, vec2(1.0))) ? p.y - textureLod(uGround, gv, 0.0).g : 0.0;
  float low = 1.0 - smoothstep(0.15, 0.55, h);
  if (low <= 0.0) return 0.0;
  vec2 c = gl_FragCoord.xy;
  vec3 xl = fxScenePos(c - vec2(1.0, 0.0)), xr = fxScenePos(c + vec2(1.0, 0.0));
  vec3 yl = fxScenePos(c - vec2(0.0, 1.0)), yr = fxScenePos(c + vec2(0.0, 1.0));
  vec3 dx = dot(xr - p, xr - p) < dot(p - xl, p - xl) ? xr - p : p - xl;
  vec3 dy = dot(yr - p, yr - p) < dot(p - yl, p - yl) ? yr - p : p - yl;
  vec3 n = normalize(cross(dx, dy));
  float up = smoothstep(0.3, 0.65, dot(n, uCamPos - p) < 0.0 ? -n.y : n.y);
  float px = length(worldFromNdc(vec3((c + vec2(1.0, 0.0)) / uViewport, texelFetch(uSceneDepth, ivec2(c), 0).r) * 2.0 - 1.0) - p);
  float solid = 1.0 - smoothstep(6.0, 14.0, max(length(dx), length(dy)) / max(px, 1e-5));
  return low * mix(1.0, up, solid * smoothstep(0.08, 0.2, h));
}
void main(){
  float z = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r;
  if (z >= 0.99999) discard;
  vec3 p = worldFromNdc(vec3(gl_FragCoord.xy / uViewport, z) * 2.0 - 1.0);
  vec3 fog = fxAtmos(vec3(0.0), uCamPos, p);
  float through = saturate((fxAtmos(vec3(1.0), uCamPos, p) - fog).g);
  vec4 F, F2; fxVegField(p.xz, F, F2);
#ifdef GLOW
  if (F.a <= 0.001 && F2.r <= 0.001) discard;
  float gate = fxPatchGate(p);
  if (gate <= 0.0) discard;
  float burnt = fxVegScorch(p.xz, F.a);
  vec2 gv = (p.xz - uGroundBox.xy) / uGroundBox.z;
  float fuel = saturate(textureLod(uGround, clamp(gv, 0.0, 1.0), 0.0).r * 2.5);
  float drift = smoothstep(0.5, 0.78, vnoise2(p.xz * 1.6 + 3.0) * 0.55 + vnoise2(p.xz * 6.5) * 0.45) * smoothstep(0.55, 0.95, burnt);
  float flake = smoothstep(0.48, 0.82, vnoise2(p.xz * 43.0) * 0.55 + vnoise2(p.xz * 131.0) * 0.45);
  vec3 light = uWAmbSky + uWSunColor / PI * max(uWSunDir.y, 0.1) * fxVegShadow(p + vec3(0.0, 0.05, 0.0));
  vec3 add = vec3(0.17, 0.152, 0.132) * light * mix(0.45, 1.0, fuel) * (drift * (0.06 + 1.05 * flake) + burnt * 0.3 * smoothstep(0.7, 0.95, flake));
  if (F2.r > 0.001){
    float where = smoothstep(0.38, 0.72, vnoise2(p.xz * 2.3 + 4.0) * 0.6 + vnoise2(p.xz * 6.1) * 0.4);
    float fleck = smoothstep(0.74, 0.93, vnoise2(p.xz * 31.0 - fxVegCircle(0.25, uVegTime)) * 0.55 + vnoise2(p.xz * 83.0 + fxVegCircle(0.4, uVegTime)) * 0.45);
    vec2 wq = p.xz + (vec2(vnoise2(p.xz * 7.0), vnoise2(p.xz * 7.0 + 9.0)) - 0.5) * 0.14;
    float coal = vnoise2(wq * 9.0) * 0.55 + vnoise2(wq * 23.0 + fxVegCircle(0.15, uVegTime).yx) * 0.3 + vnoise2(wq * 57.0) * 0.15;
    float bed = smoothstep(0.6, 0.8, coal), hot = smoothstep(0.72, 0.86, coal);
    add += (vec3(2.6, 0.7, 0.08) * fleck * 0.8 + vec3(0.7, 0.09, 0.008) * bed + vec3(1.3, 0.45, 0.06) * hot) * where * F2.r * mix(0.1, 1.0, fuel) * smoothstep(0.2, 0.75, vnoise2(p.xz * 97.0)) * 1.3;
  }
  o = vec4(add * through * gate, 1.0);
#else
  vec3 m = vec3(1.0);
  float fuel = 0.0;
  vec2 uv = (p.xz - uGroundBox.xy) / uGroundBox.z;
  if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))){
    vec4 g = textureLod(uGround, uv, 0.0);
    float reach = length(uv - 0.5) * uGroundBox.z + (vnoise2(p.xz * 0.11) - 0.5) * 12.0;
    g.rb *= 1.0 - smoothstep(uGroundBox.z * 0.36, uGroundBox.z * 0.49, reach);
    fuel = saturate(g.r * 2.5 + g.b * 2.0);
    float near = 1.0 - smoothstep(0.15, 0.55, p.y - g.g);
    float grain = 0.65 + 0.7 * vnoise2(p.xz * 7.0);
    float cover = saturate(g.r * 1.5) * near;
    m = mix(m, uCoverTint, saturate(cover * grain));
#ifdef VEG_CLASSIC
    m *= 1.0 - saturate((g.r * 0.45 + g.b * 0.46) * near * grain);
#else
    m *= 1.0 - saturate((g.r * 0.62 + g.b * 0.46) * near * grain);
#endif
    float lit = g.a * near * (1.0 - smoothstep(uGroundBox.z * 0.36, uGroundBox.z * 0.49, reach));
    if (lit > 0.01){
      float d = length(p - uCamPos);
      vec2 q1 = rot2(0.7 + 2.5 * vnoise2(p.xz * 1.3)) * p.xz, q2 = rot2(2.3) * q1;
      float s1 = smoothstep(0.66, 0.8, vnoise2(q1 * vec2(9.0, 90.0))), s2 = smoothstep(0.68, 0.82, vnoise2(q2 * vec2(11.0, 75.0) + 5.0));
      float fleck = mix(0.22, max(s1, s2), 1.0 - smoothstep(5.0, 16.0, d));
      float patchy = smoothstep(0.1, 0.7, lit + (vnoise2(p.xz * 5.0) - 0.5) * 0.6);
      m = mix(m, m * vec3(0.72, 0.6, 0.43), patchy * (0.55 + 0.45 * fleck));
      m *= 1.0 + patchy * (vnoise2(p.xz * 17.0) - 0.5) * 0.3;
      m = mix(m, vec3(1.5, 1.22, 0.7), lit * smoothstep(9.0, 36.0, d) * 0.6);
    }
  }
  vec2 cv = (p.xz - uCanopyBox.xy) / uCanopyBox.z;
  if (all(greaterThan(cv, vec2(0.0))) && all(lessThan(cv, vec2(1.0)))){
    float far = smoothstep(42.0, 72.0, length(p.xz - (uCanopyBox.xy + 0.5 * uCanopyBox.z)) + (vnoise2(p.xz * 0.13) - 0.5) * 14.0);
    float c = textureLod(uCanopy, cv, 0.0).r * far;
    c = saturate(c * (0.6 + 0.8 * (vnoise2(p.xz * 0.45) * 0.6 + vnoise2(p.xz * 1.6) * 0.4)));
    m *= mix(vec3(1.0), vec3(0.3, 0.33, 0.3), c);
  }
  float gate = F.r > 0.02 || (uPatchGate > 1.5 && F.a > 0.001) ? fxPatchGate(p) : 1.0;
  if (F.r > 0.02 && fuel > 0.0){
    vec2 d = F.gb / max(length(F.gb), 1e-3);
    float lic = 0.0;
    for (int i = -3; i <= 3; i++) lic += vnoise2((p.xz + d * (float(i) * 0.028)) * 46.0 + float(i) * 0.13);
    lic = mix(0.5, lic / 7.0, saturate(1.6 - length(p - uCamPos) / 22.0));
    float pressed = saturate(F.r * 1.3) * saturate(fuel * 1.7) * (1.0 - saturate(F.a * 1.6));
    vec3 straw = mix(mix(vec3(1.0), vec3(0.62, 0.6, 0.45), 0.4 + 0.6 * uMatGain), mix(vec3(1.0), vec3(2.3, 2.0, 1.05), uMatGain), smoothstep(0.42, 0.62, lic));
    m = mix(m, straw, pressed * 0.75 * gate);
  }
  if (F.a > 0.001){
    float burnt = fxVegScorch(p.xz, F.a);
    float grain = vnoise2(p.xz * 19.0) * 0.65 + vnoise2(p.xz * 61.0) * 0.35;
    float hard = smoothstep(0.45, 0.95, burnt * mix(0.8, 1.0, fuel) + (vnoise2(p.xz * 3.3 + 5.0) - 0.5) * 0.9);
    vec3 soot = mix(vec3(0.48, 0.35, 0.25), vec3(0.17, 0.155, 0.145), hard) * (0.35 + 1.3 * grain);
    float ashy = smoothstep(0.5, 0.74, vnoise2(p.xz * 1.5 + 9.0) * 0.55 + vnoise2(p.xz * 4.7) * 0.3 + grain * 0.15);
    soot = mix(soot, vec3(0.92, 0.88, 0.82) * (0.35 + 1.3 * grain), ashy * hard * 0.8);
    m = mix(m, soot, burnt * mix(0.68, 1.0, fuel) * (uPatchGate > 1.5 ? gate : 1.0));
  }
  o = vec4(mix(vec3(1.0), m, through), 1.0);
#endif
}`;

  class VegField {
    constructor(world) {
      this.world = world;
      this.G = world.G;
      const c = world.shadowCenter || [0, 0, 0];
      const classic = isClassic(world), progKey = classic ? '_vegFieldClassic' : '_vegField', defines = classic ? CLASSIC_DEFS : {};
      this.center = [c[0], c[2]];
      this.wind = { dir: [0.92, 0.39], strength: 0.6, gust: 1 };
      this.patches = [];
      this.patchGate = true;
      this.glowing = false;
      this.extent = 64;
      this.res = 512;
      this.map = null;
      this.sig = '';
      this.active = false;
      const n = 768;
      this.ground = { n, extent: 144, origin: [c[0] - 72, c[2] - 72], data: new Float32Array(n * n * 4), tex: null, dirty: true };
      this.canopy = { n: 256, extent: 500, origin: [c[0] - 250, c[2] - 250], data: new Float32Array(256 * 256), tex: null, dirty: true };
      this.coverTint = [1, 1, 1];
      this.matGain = 0.7;
      this.token = null;
      const G = this.G;
      this.progs = G[progKey] || (G[progKey] = {
        field: G.program(FIELD_FS, { name: 'veg/field' }),
        ground: G.program(GROUND_FS, { name: 'veg/ground', defines }),
        glow: G.program(GROUND_FS, { name: 'veg/ground-glow', defines: { GLOW: 1, ...defines } }),
      });
    }
    uniforms() {
      const wind = this.wind || {}, d = wind.dir || [1, 0], l = Math.hypot(d[0], d[1]) || 1, g = this.ground;
      return {
        uVegWind: [d[0] / l, d[1] / l, wind.strength ?? 0.6, wind.gust ?? 1],
        uVegTime: this.world.time, uVegLoop: this.world.loop || 0,
        uVegBox: [this.center[0] - this.extent / 2, this.center[1] - this.extent / 2, this.extent, this.active ? 1 : 0],
        uVegMapA: this.map ? this.map.colors[0] : null, uVegMapB: this.map ? this.map.colors[1] : null,
        uGround: g.tex, uGroundBox: [g.origin[0], g.origin[1], g.extent, 0],
        uCanopy: this.canopy.tex, uCanopyBox: [this.canopy.origin[0], this.canopy.origin[1], this.canopy.extent, 0],
      };
    }
    splat(ch, x, z, radius, value) {
      const g = this.ground, s = g.n / g.extent;
      const cx = (x - g.origin[0]) * s, cz = (z - g.origin[1]) * s, r = Math.max(radius * s, 0.75);
      if (cx < -r || cz < -r || cx > g.n + r || cz > g.n + r) return;
      for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(g.n - 1, Math.ceil(cz + r)); j++) {
        for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(g.n - 1, Math.ceil(cx + r)); i++) {
          const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / r;
          if (d >= 1) continue;
          const k = (j * g.n + i) * 4 + ch;
          g.data[k] = 1 - (1 - g.data[k]) * (1 - value * (1 - d * d));
        }
      }
      g.dirty = true;
    }
    splatCanopy(x, z, radius, value) {
      const g = this.canopy, s = g.n / g.extent;
      const cx = (x - g.origin[0]) * s, cz = (z - g.origin[1]) * s, r = Math.max(radius * s, 1.2);
      for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(g.n - 1, Math.ceil(cz + r)); j++) {
        for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(g.n - 1, Math.ceil(cx + r)); i++) {
          const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / r;
          if (d >= 1) continue;
          g.data[j * g.n + i] = 1 - (1 - g.data[j * g.n + i]) * (1 - value * (1 - d * d));
        }
      }
      g.dirty = true;
    }
    _upload() {
      const far = this.canopy;
      if (far.dirty) {
        if (far.tex) this.G.destroyTexture(far.tex);
        far.tex = this.G.tex2D(far.n, far.n, { format: 'r32f', filter: 'linear', data: far.data });
        far.dirty = false;
      }
      const g = this.ground;
      if (!g.dirty) return;
      const s = g.extent / g.n, world = this.world;
      for (let j = 0; j < g.n; j++) for (let i = 0; i < g.n; i++) g.data[(j * g.n + i) * 4 + 1] = world.heightAt(g.origin[0] + (i + 0.5) * s, g.origin[1] + (j + 0.5) * s);
      if (g.tex) this.G.destroyTexture(g.tex);
      g.tex = this.G.tex2D(g.n, g.n, { format: 'rgba32f', filter: 'linear', data: g.data });
      g.dirty = false;
    }
    _patches() {
      const P = this.patches || [];
      this.active = P.length > 0;
      this.glowing = P.slice(0, 32).some((p) => p.burn > 0 || p.char > 0);
      if (!this.active) return;
      const sig = JSON.stringify(P);
      if (sig === this.sig) return;
      this.sig = sig;
      if (!this.map) this.map = this.G.target(this.res, this.res, ['rgba16f', 'rgba16f']);
      const a = new Float32Array(128), k = new Float32Array(128), d = new Float32Array(128);
      P.slice(0, 32).forEach((p, i) => {
        const pos = p.pos || [0, 0], x = pos[0], z = pos.length > 2 ? pos[2] : pos[1];
        a.set([x, z, p.radius ?? 2, p.seed ?? i + 1], i * 4);
        k.set([p.flatten || 0, p.char || 0, p.burn || 0, 0], i * 4);
        const l = p.dir ? Math.hypot(p.dir[0], p.dir[1]) || 1 : 1;
        d.set([p.dir ? p.dir[0] / l : 0, p.dir ? p.dir[1] / l : 0, p.dir ? 0 : 1, 0], i * 4);
      });
      this.G.pass(this.progs.field, this.map, {
        uBox: [this.center[0] - this.extent / 2, this.center[1] - this.extent / 2, this.extent], uRes: this.res,
        uCount: Math.min(P.length, 32), uP: a, uK: k, uD: d,
      });
    }
    frame(world, f) {
      if (this.token === f.camera.viewProj) return;
      this.token = f.camera.viewProj;
      this._patches();
      this._upload();
      const G = this.G, gl = G.gl;
      const u = { ...world.uniforms(), ...this.uniforms(), ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uCoverTint: this.coverTint, uMatGain: this.matGain,
        uPatchGate: this.patchGate === false ? 0 : this.patchGate === 'all' ? 2 : 1 };
      G.bind(f.hdr);
      G.setState({});
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      G.use(this.progs.ground, u);
      gl.bindVertexArray(G.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      G.setState({});
      if (this.active && this.glowing) G.pass(this.progs.glow, f.hdr, u, { blend: 'add' });
    }
    destroy() {
      if (this.map) this.G.destroyTarget(this.map);
      if (this.ground.tex) this.G.destroyTexture(this.ground.tex);
      if (this.canopy.tex) this.G.destroyTexture(this.canopy.tex);
      this.canopy.tex = null;
      this.map = null;
      this.ground.tex = null;
    }
  }
  const vegOf = (world) => world.veg || (world.veg = new VegField(world));

  const GRASS = {
    meadow: { density: 30, blades: 20, height: [0.1, 0.34], width: 0.007, thatch: 0.16, vary: 1, clump: 0.12, lean: 0.55, droop: 0.62, flex: 1.0, twist: 0.9,
      root: [0.01, 0.018, 0.004], mid: [0.042, 0.088, 0.012], tip: [0.13, 0.2, 0.032], dry: [0.34, 0.23, 0.075], dryness: 0.13, trans: [0.32, 0.4, 0.035],
      stems: 0.05, stemHeight: 1.75, head: [0.13, 0.11, 0.05], headSize: 1.9, broken: 0.02, follow: true, ground: [0.66, 0.85, 0.5], sparse: 0.4, bare: 0, leafy: 0.12, cluster: 0, tussock: 0.05, stands: 1, shade: 0.2, mat: 1.0 },
    savanna: { density: 9, blades: 22, height: [0.18, 0.62], width: 0.0058, clump: 0.12, lean: 0.7, droop: 0.45, flex: 1.15, twist: 1.3,
      thatch: 0.08, rootAo: 0.44, rootSun: 0.4, litter: 0.85, bySize: 1, root: [0.14, 0.1, 0.045], mid: [0.2, 0.13, 0.045], tip: [0.44, 0.31, 0.11], dry: [0.5, 0.38, 0.18], dryness: 0.3, trans: [0.45, 0.3, 0.06],
      stems: 0.1, stemHeight: 1.35, head: [0.42, 0.31, 0.15], headSize: 2.2, broken: 0.06, follow: false, ground: [0.88, 0.8, 0.62], sparse: 0.3, bare: 0.2, leafy: 0, cluster: 0.7, tussock: 0.11, stands: 0.6, shade: 0.46, mat: 0.3 },
    tundra: { density: 20, blades: 18, height: [0.04, 0.16], width: 0.0055, thatch: 0.14, vary: 0.7, clump: 0.12, lean: 0.85, droop: 0.5, flex: 0.55, twist: 1.0,
      root: [0.018, 0.013, 0.006], mid: [0.085, 0.066, 0.022], tip: [0.22, 0.13, 0.042], dry: [0.3, 0.22, 0.09], dryness: 0.34, trans: [0.28, 0.19, 0.04],
      stems: 0.04, stemHeight: 1.6, head: [0.2, 0.12, 0.06], headSize: 1.6, broken: 0.05, follow: false, ground: [0.72, 0.74, 0.5], sparse: 0.3, bare: 0.22, leafy: 0.12, cluster: 0.35, tussock: 0.08, stands: 0.5, shade: 0.28, mat: 0.75 },
    reeds: { density: 7, blades: 11, height: [0.6, 1.35], width: 0.012, rootAo: 0.25, rootSun: 0.2, clump: 0.18, lean: 0.26, droop: 0.32, flex: 0.65, twist: 0.6,
      root: [0.022, 0.032, 0.012], mid: [0.1, 0.15, 0.045], tip: [0.28, 0.3, 0.11], dry: [0.42, 0.32, 0.15], dryness: 0.3, trans: [0.35, 0.4, 0.08],
      stems: 0.13, stemHeight: 1.12, head: [0.26, 0.17, 0.09], headSize: 3.0, broken: 0.06, follow: false, ground: [0.7, 0.8, 0.55], sparse: 0.3, bare: 0.2, water: true, leafy: 0, cluster: 0.5, tussock: 0, stands: 0.4, shade: 0.38, mat: 0.8 },
    ash: { density: 11, blades: 10, height: [0.04, 0.2], width: 0.007, clump: 0.08, lean: 0.95, droop: 0.9, flex: 0.3, twist: 1.2,
      root: [0.028, 0.026, 0.024], mid: [0.095, 0.088, 0.08], tip: [0.2, 0.19, 0.17], dry: [0.25, 0.21, 0.16], dryness: 0.25, trans: [0.05, 0.04, 0.03],
      stems: 0, stemHeight: 1, head: [0.1, 0.09, 0.08], headSize: 1, broken: 0.45, follow: false, ground: [0.78, 0.76, 0.74], sparse: 0.3, bare: 0.3, leafy: 0, cluster: 0.5, tussock: 0, stands: 0, shade: 0.24, mat: 0.35 },
    crop: { density: 1, blades: 9, height: [0.6, 0.72], width: 0.0052, rootAo: 0.27, rootSun: 0.23, litter: 0.75, vary: 0, clump: 0.03, lean: 0.12, droop: 0.14, flex: 0.7, twist: 0.7,
      root: [0.05, 0.04, 0.012], mid: [0.3, 0.21, 0.058], tip: [0.5, 0.36, 0.1], dry: [0.46, 0.34, 0.13], dryness: 0.16, trans: [0.55, 0.38, 0.08],
      stems: 0.72, stemHeight: 1.12, head: [0.52, 0.34, 0.095], headSize: 3.1, broken: 0.015, follow: false, ground: [0.85, 0.72, 0.48], sparse: 0.1, bare: 0, rows: true, rowSpacing: 0.3, along: 0.13, leafy: 0, cluster: 0, tussock: 0, stands: 0, shade: 0.2, mat: 0.7 },
  };

  const CLASSIC_ROOTS = { savanna: [0.55, 0.5], reeds: [0.3, 0.25], crop: [0.32, 0.28] };

  const GRASS_VS = (displace) => `
#include <common>
#include <camera>
#include <vegfield>
#include <vegshadow>
${displace}
layout(location = 0) in uint aClump;
uniform sampler2D uClumpA, uClumpB, uGround;
uniform vec4 uGroundBox;
uniform int uSegs, uRows, uTexW;
uniform float uBladesFull, uPixelScale, uMinPx;
uniform vec4 uGShape;
uniform vec4 uGPose;
uniform vec4 uGExtra;
uniform float uGLeafy;
uniform vec4 uGBase;
uniform vec4 uGDist;
uniform vec4 uGRow;
uniform vec4 uGHead;
uniform vec3 uGRoot, uGMid, uGTip, uGDry, uGTrans;
uniform vec3 uWSunDir;
out vec3 vPos, vNor, vTan, vAlbedo, vTrans;
out vec4 vInfo;
out vec3 vLeaf;

void cull(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vPos = vec3(0.0); vNor = vec3(0.0, 1.0, 0.0); vTan = vec3(1.0, 0.0, 0.0); vAlbedo = vec3(0.0); vTrans = vec3(0.0); vInfo = vec4(0.0); vLeaf = vec3(0.0); }

void main(){
  int V = uSegs * 2 + 1;
  int blade = gl_VertexID / V, v = gl_VertexID - blade * V;
  int id = int(aClump);
  ivec2 tc = ivec2(id % uTexW, id / uTexW);
  vec4 A = texelFetch(uClumpA, tc, 0), B = texelFetch(uClumpB, tc, 0);
  vec3 C = A.xyz;
  float dist = length(C - uCamPos);
  float frac = dist < uGDist.x ? 1.0 : pow(uGDist.x / dist, uGDist.y);
  frac = max(frac, 0.035) * (1.0 - smoothstep(uGDist.z, uGDist.w, dist));
  float grow = saturate((frac - B.w) * 6.0 + 0.5);
  float blades = uBladesFull * mix(1.5, 1.0, smoothstep(5.8, 8.0, dist)) * mix(1.0, 0.62, smoothstep(10.0, 16.0, dist)) * mix(1.0, 0.6, smoothstep(26.0, 36.0, dist));
  grow *= saturate(blades - float(blade));
  if (grow <= 0.01){ cull(); return; }
  uvec4 key = uvec4(aClump, uint(blade), 1213u, 17u);
  vec4 h = hashI4(key), h2 = hashI4(key + uvec4(0u, 0u, 7u, 5u));

  float turf = uRows == 1 ? 0.0 : saturate((0.85 - A.w) * 1.8);
  vec2 off;
  if (uRows == 1) off = uGRow.xy * (h.x - 0.5) * uGRow.z + vec2(-uGRow.y, uGRow.x) * (h.y - 0.5) * uGRow.w;
  else off = vec2(cos(h.x * TAU), sin(h.x * TAU)) * sqrt(h.y) * uGShape.w * (1.0 + 0.5 * turf);
  off *= mix(1.0, clamp(A.w * A.w, 0.35, 2.4), uGBase.w);
  vec3 ng = vec3(B.x, sqrt(max(1.0 - dot(B.xy, B.xy), 0.1)), B.y);
  vec3 root = C + vec3(off.x, -(ng.x * off.x + ng.z * off.y) / ng.y - 0.012, off.y);
  root.y += fxDisplace(root.xz);

  vec2 ld = normalize(off + (h.zw - 0.5) * uGShape.w * 1.4 + vec2(1e-4, 0.0));
  float spread = saturate(length(off) / max(uGShape.w, 1e-3));
  float lean = uGPose.x * (0.2 + 1.1 * h2.x) * (0.5 + 0.6 * spread);
  bool stem = h2.w < uGExtra.x;
  float hr = h2.y * h2.y * 0.55 + h2.y * 0.45;
  float height = mix(uGShape.x, uGShape.y, hr) * A.w * grow;
  bool leafy = !stem && fract(h2.w * 7.77 + h.y * 3.1) < uGLeafy;
  if (leafy){
    off *= 1.5;
    root = C + vec3(off.x, -(ng.x * off.x + ng.z * off.y) / ng.y - 0.008, off.y);
    root.y += fxDisplace(root.xz);
    height = uGShape.x * (0.55 + 0.6 * h2.y) * A.w * grow;
    lean = 0.75 + 0.55 * h2.x;
  }
  if (stem){ height = mix(uGShape.x, uGShape.y, 0.55 + 0.45 * h2.y) * A.w * grow * uGExtra.z; lean *= 0.4; }
#ifdef VEG_CLASSIC
  bool broad = false;
#else
  bool broad = !stem && !leafy && fract(h.w * 23.7 + h2.z * 7.1) > 0.93;
#endif
  if (broad) height *= 0.82;

  bool thatch = !stem && !leafy && dist < 22.0 && fract(h.w * 13.7 + h2.x * 5.3) < uGBase.x;
  if (thatch){
    off = off * 2.4 + (h2.xy - 0.5) * 0.07;
    root = C + vec3(off.x, -(ng.x * off.x + ng.z * off.y) / ng.y - 0.006, off.y);
    root.y += fxDisplace(root.xz);
    height = mix(uGShape.x, uGShape.y, 0.15 + 0.35 * h2.y) * min(A.w, 1.2) * grow;
    lean = 1.3 + 0.35 * h2.x;
    ld = normalize(h.zw - 0.5 + vec2(1e-4, 0.0));
  }

  float tall = saturate((uGShape.y * (stem ? uGExtra.z : 1.0) - 0.35) * 2.2);
  if (tall > 0.0) height *= mix(1.0, smoothstep(0.8, 1.6 + 3.2 * uGShape.y, length(root.xz - uCamPos.xz)), tall * 0.92);
  vec4 F, F2; fxVegField(root.xz, F, F2);
  float charred = fxVegScorch(root.xz, F.a), fire = F2.r;
  bool straw = fract(h2.z * 5.31 + h.x * 3.7) > 0.9;
  height *= mix(1.0, straw ? 0.75 : 0.2 + 0.45 * h.z, charred);

  vec3 up = vec3(0.0, 1.0, 0.0), ldir = vec3(ld.x, 0.0, ld.y);
  vec3 tipDir = normalize(up * cos(lean) + ldir * sin(lean));
  float droop = uGPose.y * (0.12 + 1.2 * h.w * h.w) * (stem ? 0.35 : 1.0);
  vec3 p0 = root;
  vec3 p1 = root + (up * 0.56 + ldir * 0.07) * height;
  vec3 p2 = root + tipDir * height + (ldir * droop * 0.4 - up * droop * 0.32) * height;
  if (thatch){
    vec3 curl = vec3(-ldir.z, 0.0, ldir.x) * (h.x - 0.5) * 0.8;
    p1 = root + (ldir * 0.5 + curl * 0.6 + up * (0.08 + 0.14 * h2.y)) * height;
    p2 = root + (ldir * 0.9 - curl * 0.3 + up * 0.02) * height;
  }
  if (!thatch && h2.z < uGExtra.w){
    p1 = root + (up * 0.66 + ldir * 0.05) * height;
    p2 = p1 + (ldir * 0.45 - up * 0.22) * height;
  }

  float flex = uGPose.z * (0.6 + 0.8 * h.z) * (stem ? 1.25 : 1.0) * (1.0 - 0.7 * charred);
  vec2 bend = fxVegBend(root.xz, uVegTime) * flex;
  bend += vec2(-uVegWind.y, uVegWind.x) * sin(uVegTime * fxVegFreq(4.0 + 5.0 * h2.x) + h.x * 41.0 + root.x * 2.3) * (0.015 + 0.03 * h.y) * uVegWind.z * flex;
  if (thatch) bend *= 0.05;
  p2.xz += bend * height; p2.y -= dot(bend, bend) * height * 0.4;
  p1.xz += bend * height * 0.3;

  float flatten = saturate(F.r * (0.82 + 0.4 * h.y));
  flatten *= mix(0.35, 1.0, smoothstep(0.25, 0.55, vnoise2(root.xz * 2.3)));
  float lodge = 0.0;
  if (uRows == 1){
    lodge = smoothstep(0.66, 0.8, vnoise2(root.xz * 0.33 + 17.0) * 0.75 + vnoise2(root.xz * 1.1) * 0.25);
  }
  float len = height;
  float trampled = flatten;
  flatten = max(flatten, lodge * (0.3 + 0.35 * h.z));
  if (flatten > 0.01){
    vec2 fd = F.gb / max(length(F.gb), 1e-3);
    if (lodge * 0.55 > F.r){ float a = vnoise2(root.xz * 0.4) * 9.0; fd = vec2(cos(a), sin(a)); }
    vec3 fdir = normalize(vec3(fd.x, 0.0, fd.y) + ldir * 0.3);
    float lift = (0.008 + 0.018 * h2.z) * flatten;
    root.y += lift; p0.y += lift;
    len = height * mix(1.0, 1.4, flatten);
    p2 = mix(p2 + vec3(0.0, lift, 0.0), root + (fdir * 0.97 + up * (0.02 + 0.14 * h2.y * h2.y)) * len, flatten);
    p1 = mix(p1 + vec3(0.0, lift, 0.0), root + (fdir * 0.47 + up * (0.07 + 0.1 * h2.y)) * len, flatten);
  }
  vec2 hv = p2.xz - root.xz; float hl = length(hv);
  float lim = len * 0.96;
  if (hl > lim){ hv *= lim / hl; p2.xz = root.xz + hv; hl = lim; }
  float top = sqrt(max(len * len - hl * hl, 0.0));
  p2.y = root.y + clamp(p2.y - root.y, (thatch ? 0.005 : mix(0.05, 0.015, flatten)) * len, max(top, 0.07 * len));

  int seg = v / 2;
  float side = v < uSegs * 2 ? ((v % 2 == 0) ? -1.0 : 1.0) : 0.0;
  float t = float(seg) / float(uSegs);
  if (stem && uSegs >= 3) t = seg >= uSegs ? 1.0 : seg == uSegs - 1 ? 0.86 : float(seg) / float(uSegs - 2) * 0.72;
  vec3 a = mix(p0, p1, t), b = mix(p1, p2, t);
  vec3 pos = mix(a, b, t);
  vec3 tan = normalize(b - a + vec3(0.0, 1e-4, 0.0));
  vec2 w2 = rot2((h.w - 0.5) * 2.4) * vec2(-ld.y, ld.x);
  vec3 wd = vec3(w2.x, 0.0, w2.y);
  wd = normalize(wd - tan * dot(wd, tan));
  if (flatten > 0.01) wd = normalize(mix(wd, normalize(cross(up, tan) + vec3(1e-4, 0.0, 0.0)) * (dot(cross(up, tan), wd) < 0.0 ? -1.0 : 1.0), flatten * 0.85));
  vec3 nrm = normalize(cross(tan, wd));
  float tw = uGPose.w * (h2.x - 0.5) * 2.0 * t * (1.0 - 0.8 * flatten);
  wd = wd * cos(tw) + nrm * sin(tw);
  nrm = normalize(cross(tan, wd));

  float width = uGShape.z * (0.65 + 0.7 * h2.z) * (1.0 - 0.55 * t * t) * (0.72 + 0.28 * smoothstep(0.0, 0.22, t));
  if (leafy) width = uGShape.z * (0.9 + 0.7 * h2.z) * (0.25 + 0.75 * sin(PI * clamp(t * 0.88 + 0.06, 0.0, 1.0)));
  width *= 1.0 + 0.55 * turf;
  if (broad) width *= 1.9;
  width *= leafy ? mix(1.0, 0.42, flatten) : 1.0 + 0.45 * flatten;
  float head = 0.0;
  if (stem){
    width = uGShape.z * 0.42;
    if (t > 0.8){ head = 1.0; width = uGShape.z * uGHead.w * (0.7 + 0.5 * h.z) * (t > 0.99 ? 0.6 : 1.0); }
  }
  float comp = clamp(sqrt(uBladesFull / max(blades * max(frac, 0.06), 1.0)), 1.0, 3.0);
  width *= comp;
  float px = width * uPixelScale / max(dist, 0.1);
  if (px < uMinPx) width *= min(uMinPx / max(px, 1e-3), 3.0);
  pos += wd * side * width * 0.5;
  vec3 n = normalize(nrm + wd * side * 0.55);

  float big = textureLod(uNoise, vec3(root.xz * 0.018, 0.11), 0.0).b;
  float mid = textureLod(uNoise, vec3(root.xz * 0.11, 0.67), 0.0).b;
  float r1 = fract(h.z * 17.31 + h2.w * 5.7), r2 = fract(h.x * 31.7 + h2.z * 3.1);
  vec3 col = mix(uGRoot, uGMid, smoothstep(0.0, 0.45, t));
  col = mix(col, uGTip, smoothstep(0.4, 1.0, t));
  float farAway = smoothstep(9.0, 34.0, dist);
  float dryness = uGExtra.y + (big - 0.5) * 1.5 + (B.z - 0.5) * 0.5 + (mid - 0.5) * 0.9;
  bool dead = r1 < dryness;
  if (dead) col = mix(col, uGDry * (0.28 + 0.85 * t), 0.9);
  if (leafy && !dead) col = mix(uGMid, uGTip, 0.25 + 0.45 * t) * vec3(0.82, 1.02, 0.9);
  if (broad && !dead) col *= vec3(0.78, 0.96, 0.82);
  if (thatch) col = mix(uGDry, uGRoot * 2.0, 0.25 + 0.6 * r1) * (0.3 + 0.55 * h2.y);
  col *= mix(0.72 + 0.56 * r2, 1.0, farAway * 0.8);
  col *= mix(vec3(0.86, 0.98, 1.1), vec3(1.18, 1.03, 0.8), smoothstep(0.36, 0.64, mid));
  col *= mix(vec3(1.0), vec3(0.74, 0.9, 0.82), smoothstep(1.18, 1.7, A.w));
  float tone = vnoise2(root.xz * 0.47 + 3.0) * 0.68 + vnoise2(root.xz * 1.37) * 0.32;
  col *= mix(vec3(0.66, 0.76, 0.8), vec3(1.3, 1.2, 0.96), smoothstep(0.24, 0.74, tone));
  vec3 trans = uGTrans * (0.3 + 0.9 * t) * (dead ? 0.55 : 1.0) * (0.75 + 0.5 * r2);
  if (thatch) trans *= 0.25;
  if (head > 0.5){ col = mix(uGHead.rgb * (0.65 + 0.7 * r2), col, 0.35 + 0.5 * farAway); trans = uGHead.rgb * mix(0.7, 0.2, farAway); }

  if (charred > 0.001){
    vec3 browned = vec3(0.11, 0.066, 0.028) * (0.55 + 0.9 * r2);
    vec3 burnt = vec3(0.022, 0.019, 0.017) + vec3(0.18) * step(0.84, r2) * t * t;
    col = mix(col, mix(browned, burnt, smoothstep(0.3, 0.95, charred + (h.y - 0.5) * 0.5) * (straw ? 0.3 : 1.0)), saturate(charred * 1.5));
    trans *= 1.0 - saturate(charred * 1.3);
  }
  float ember = 0.0;
  if (fire > 0.01){
    col = mix(col, vec3(0.025, 0.012, 0.006), saturate(fire * 0.75));
    trans *= 1.0 - saturate(fire);
    float flick = 0.55 + 0.45 * sin(uVegTime * fxVegFreq(9.0 + 11.0 * h.x) + h2.y * 43.0 + t * 6.0);
    float hot = smoothstep(0.35, 0.7, textureLod(uNoise, vec3(root.xz * 0.21 + vec2(fxVegCircle(0.004, uVegTime).y, 0.0), 0.37 + fxVegCircle(0.004, uVegTime).x), 0.0).b);
    ember = step(r2, fire * 0.45 * hot) * smoothstep(0.55, 1.0, t) * flick * fire;
  }

  float canopy = 0.0;
  vec2 guv = (root.xz - uGroundBox.xy) / uGroundBox.z;
  if (guv.x > 0.0 && guv.y > 0.0 && guv.x < 1.0 && guv.y < 1.0) canopy = textureLod(uGround, guv, 0.0).b;
  float ao = mix(uGBase.y, 1.0, smoothstep(0.0, 0.85, t)) * (0.75 + 0.25 * h2.y) * (1.0 - 0.38 * canopy);
  float shade = fxVegShadow(pos + uWSunDir * 0.1);
  float sun = shade * mix(uGBase.z, 1.0, smoothstep(0.02, 0.72, t)) * (0.8 + 0.2 * h.y);
  if (thatch){ ao = 0.55 + 0.35 * h2.y; sun = shade * (0.35 + 0.45 * h2.z); }
  float pressed = max(trampled, flatten * 0.35) * (1.0 - saturate(charred * 2.0));
  if (pressed > 0.01){
    col = mix(col, col * vec3(1.32, 1.22, 0.96) + vec3(0.016, 0.012, 0.003), pressed * (0.35 + 0.55 * h.z));
    col *= mix(1.0, 0.72 + 0.56 * h2.z, pressed);
    ao = mix(ao, mix(0.42, 0.9, h2.z) * (1.0 - 0.4 * canopy), pressed);
    sun = mix(sun, shade * (0.45 + 0.5 * h2.z), pressed);
  }

  vPos = pos; vNor = n; vTan = tan; vAlbedo = col; vTrans = trans;
  vInfo = vec4(t, ao, sun, ember);
  vLeaf = vec3(side, dist < 16.0 ? head : 0.0, r2);
  gl_Position = uViewProj * vec4(pos, 1.0);
}`;

  const GRASS_FS = `
#include <common>
#include <camera>
#include <veglight>
in vec3 vPos, vNor, vTan, vAlbedo, vTrans;
in vec4 vInfo;
in vec3 vLeaf;
uniform vec3 uGBounce;
uniform float uOccShield;
out vec4 o;
void main(){
  float t = vInfo.x, x = vLeaf.x;
  vec3 albedo = vAlbedo, trans = vTrans;
  if (vLeaf.y > 0.25){
    float u = t * 34.0 + vLeaf.z * 7.0 + (x > 0.0 ? 0.5 : 0.0);
    float f = fract(u);
    float reach = 0.16 + 0.84 * sin(3.14159 * f) * step(0.12, f);
    if (abs(x) > reach) discard;
    albedo *= 0.6 + 0.9 * f;
  } else {
    float near = 1.0 - smoothstep(6.0, 18.0, length(uCamPos - vPos));
    float rib = 0.8 + 0.2 * smoothstep(0.0, 0.3, abs(x));
    float veins = 0.91 + 0.11 * sin(x * 15.0 + vLeaf.z * 3.0);
    albedo *= mix(1.0, rib * veins * (0.9 + 0.2 * fract(vLeaf.z * 9.0 + floor(t * 9.0 + x) * 0.37)), near);
    float tipped = step(0.62, fract(vLeaf.z * 13.7)) * smoothstep(0.0, 0.08, t - (0.62 + 0.3 * fract(vLeaf.z * 31.0)) + 0.05 * x);
    albedo = mix(albedo, vec3(0.16, 0.095, 0.032) * (0.6 + luma(vAlbedo) * 3.0), tipped * 0.85);
    trans *= 1.0 - 0.6 * tipped;
  }
  vec3 v = normalize(uCamPos - vPos);
  vec3 n = normalize(vNor);
  if (dot(n, v) < 0.0) n = -n;
  vec3 col = fxLeafLight(albedo, trans, vPos, n, v, vInfo.z, 1.0, vInfo.y, 0.45);
  col += albedo * uGBounce * uWSunColor / PI * max(uWSunDir.y, 0.0) * sq(1.0 - t) * smoothstep(0.0, 0.5, vInfo.z);
  vec3 h = normalize(v + uWSunDir);
  float th = dot(normalize(vTan), h);
  col += uWSunColor * pow(max(1.0 - th * th, 0.0), 70.0) * 0.022 * vInfo.z * vInfo.x * smoothstep(-0.2, 0.4, dot(n, uWSunDir));
  col += vec3(3.0, 0.8, 0.1) * vInfo.w;
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0 - uOccShield);
}`;

  class Grass {
    constructor(world, opts) {
      const o = opts === true ? {} : opts || {};
      const sp = GRASS[o.species || 'meadow'];
      if (!sp) throw new Error(`grass: unknown species "${o.species}" (have ${Object.keys(GRASS).join(', ')})`);
      this.o = o;
      const p = { ...sp };
      const col = o.colors || {};
      for (const k of ['root', 'mid', 'tip', 'dry', 'trans']) if (col[k]) p[k] = col[k];
      for (const k of ['blades', 'clump', 'lean', 'droop', 'flex', 'twist', 'dryness', 'stems', 'stemHeight', 'head', 'headSize', 'broken', 'follow', 'sparse', 'bare', 'rowSpacing', 'along', 'leafy', 'cluster', 'tussock', 'stands', 'shade', 'thatch', 'vary', 'litter', 'bySize']) if (o[k] !== undefined) p[k] = o[k];
      if (Array.isArray(o.height)) p.height = o.height;
      else if (o.height) p.height = [sp.height[0] * o.height, sp.height[1] * o.height];
      if (o.width) p.width = sp.width * o.width;
      this.classic = isClassic(world);
      if (this.classic) {
        const root = CLASSIC_ROOTS[o.species || 'meadow'] || [0.2, 0.14];
        p.rootAo = root[0];
        p.rootSun = root[1];
      }
      this.p = p;
      this.world = world;
      this.veg = vegOf(world);
      if (!this.veg.coverSet) { this.veg.coverSet = true; this.veg.coverTint = o.ground || p.ground; this.veg.matGain = p.mat ?? 0.7; }
      const q = world.ctx.quality || 'high';
      this.q = { low: 0.4, medium: 0.68, high: 1, ultra: 1.25 }[q] ?? 1;
      this.bladeCount = Math.max(3, Math.round(p.blades * (q === 'low' ? 0.7 : 1)));
      this._place();
      this._build();
    }

    _place() {
      const p = this.p, o = this.o, world = this.world;
      const R = FX.rng((o.seed ?? 1) * 7919 + 101 + Object.keys(GRASS).indexOf(o.species || 'meadow') * 313);
      const center = centerOf(world, o), radius = o.radius ?? 75;
      const ti = terrainInfo(world);
      let follow = null;
      if (ti && p.follow !== false) {
        if (o.follow === 'patch' || o.follow === 'base') follow = o.follow;
        else if (ti.layers.patch && GRASSY.has(ti.layers.patch)) follow = 'patch';
        else if (GRASSY.has(ti.layers.base)) follow = 'base';
      }
      const mask = makeMask({ ...o, center });
      const trunks = world.trees?.trunks || null;
      const A = [], B = [], tiles = [];
      const sun = world.look.sunDir, cast = world.look.disc ? 0.45 / Math.max(sun[1], 0.25) : 0;
      const density = p.density * (o.density ?? 1) * this.q;
      const clump = (x, z, out) => {
        const rc = Math.hypot(x - center[0], z - center[1]);
        const edge = vn(x * 0.09, z * 0.09, 91);
        let h = 1 - sstep(radius * (0.68 + 0.2 * edge), radius * (0.9 + 0.14 * edge), rc);
        if (h < 0.08) return;
        h *= mask(x, z);
        if (h < 0.08) return;
        h *= 0.68 + 0.64 * vn(x * 0.17, z * 0.17, 7);
        h *= 0.8 + 0.4 * vn(x * 0.75, z * 0.75, 8);
        if (p.bare > 0) {
          const bare = vn(x * 0.33, z * 0.33, 9) * 0.65 + vn(x * 0.95, z * 0.95, 10) * 0.35;
          if (bare < p.bare) { if (R() > 0.12) return; h *= 0.6; }
        }
        if (p.cluster > 0) {
          const c = vn(x * 0.27, z * 0.27, 21) * 0.6 + vn(x * 0.95, z * 0.95, 22) * 0.4;
          const k = sstep(0.5 - 0.22 * p.cluster, 0.5 + 0.2, c);
          if (R() > lerp(1, k, p.cluster)) return;
          h *= lerp(1, 0.55 + 0.95 * k * (0.5 + R()), p.cluster);
        }
        if (R() < p.tussock) h *= 1.45 + 0.35 * R();
        else if (p.bySize) h *= 0.62 + 0.5 * R() * R();
        if (p.bySize && vn(x * 0.8, z * 0.8, 29) > 0.74 && R() < 0.3) h *= 1.7;
        if (p.vary) h *= lerp(1, 0.5 + 1.15 * sstep(0.22, 0.8, vn(x * 0.55, z * 0.55, 25) * 0.7 + vn(x * 1.4, z * 1.4, 26) * 0.3), p.vary);
        if (p.rows) h *= 0.76 + 0.5 * sstep(0.2, 0.8, vn(x * 0.7, z * 0.7, 27) * 0.65 + vn(x * 0.19, z * 0.19, 28) * 0.35);
        if (p.stands) h *= 1 + Math.max(0, vn(x * 0.62, z * 0.62, 23) * 0.75 + vn(x * 1.9, z * 1.9, 24) * 0.25 - 0.62) * 2.1 * p.stands;
        let cover = 1;
        const y = world.heightAt(x, z), n = groundNormal(world, x, z);
        if (ti) {
          if (follow === 'patch') cover = lerp(p.sparse, 1, patchAmount(ti, x, z));
          else if (follow === 'base') cover = lerp(1, p.sparse, patchAmount(ti, x, z));
          cover *= ti.layers.cliff ? sstep(ti.cliff[0], ti.cliff[1], n[1]) : sstep(0.6, 0.8, n[1]);
          if (ti.layers.peak) cover *= 1 - sstep(ti.peak[0] - 3, ti.peak[0] + ti.peak[1], y);
          const wet = floodAt(ti, x, z);
          if (p.water) cover *= o.areas ? 1 : sstep(0.18, 0.34, wet) || (ti.flood[0] > 0 ? 0.04 : 1);
          else if (wet > 0.3) cover *= 1 - 0.85 * sstep(0.3, 0.44, wet);
        }
        if (R() > cover) return;
        h *= 0.6 + 0.4 * cover;
        if (trunks) for (const t of trunks) if ((x - t[0]) ** 2 + (z - t[1]) ** 2 < t[2] * t[2]) return;
        if (h < 0.1) return;
        out.push([x, y, z, h, n[0], n[2], clamp(vn(x * 0.45, z * 0.45, 12) * 0.65 + R() * 0.35, 0, 1), 0, R()]);
      };

      const nx = Math.ceil((radius + 4) / 8);
      const along = [Math.cos(o.rowAngle ?? 0.35), Math.sin(o.rowAngle ?? 0.35)], across = [-along[1], along[0]];
      this.row = along;
      for (let gz = -nx; gz < nx; gz++) {
        for (let gx = -nx; gx < nx; gx++) {
          const x0 = center[0] + gx * 8, z0 = center[1] + gz * 8;
          const dc = Math.hypot(x0 + 4 - center[0], z0 + 4 - center[1]);
          if (dc > radius + 6) continue;
          const split = dc < 30 ? 2 : 1, s = 8 / split;
          for (let jj = 0; jj < split; jj++) {
            for (let ii = 0; ii < split; ii++) {
              const tx = x0 + ii * s, tz = z0 + jj * s;
              const tc = Math.hypot(tx + s / 2 - center[0], tz + s / 2 - center[1]);
              const D = lerp(1, 0.32, sstep(20, 58, tc));
              const list = [];
              if (p.rows) {
                const corners = [[tx, tz], [tx + s, tz], [tx, tz + s], [tx + s, tz + s]];
                const us = corners.map((c) => c[0] * along[0] + c[1] * along[1]), vs = corners.map((c) => c[0] * across[0] + c[1] * across[1]);
                const step = p.along / Math.sqrt(D * (o.density ?? 1)), row = p.rowSpacing / Math.sqrt(Math.min(1, D * 1.6));
                for (let vv = Math.ceil(Math.min(...vs) / row) * row; vv <= Math.max(...vs); vv += row) {
                  for (let uu = Math.ceil(Math.min(...us) / step) * step; uu <= Math.max(...us); uu += step) {
                    const ju = uu + (R() - 0.5) * step * 0.9, jv = vv + (R() - 0.5) * 0.09 + (vn(uu * 0.5, vv * 2.1, 63) - 0.5) * 0.08;
                    const x = along[0] * ju + across[0] * jv, z = along[1] * ju + across[1] * jv;
                    if (x < tx || x >= tx + s || z < tz || z >= tz + s) continue;
                    clump(x, z, list);
                  }
                }
              } else {
                const m = Math.max(1, Math.round(s * Math.sqrt(density * D))), cell = s / m;
                for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) clump(tx + (i + 0.05 + 0.9 * R()) * cell, tz + (j + 0.05 + 0.9 * R()) * cell, list);
              }
              if (!list.length) continue;
              list.sort((a, b) => a[8] - b[8]);
              const start = A.length / 4;
              let y0 = Infinity, y1 = -Infinity;
              list.forEach((c, i) => {
                A.push(c[0], c[1], c[2], c[3]);
                B.push(c[4], c[5], c[6], (i + 0.5) / list.length);
                y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]);
                this.veg.splat(0, c[0], c[2], 0.1 + p.clump * c[3], p.shade * Math.min(c[3], 1.3));
                if (p.litter) this.veg.splat(3, c[0], c[2], 0.2 + p.clump * c[3] * 1.7, p.litter * Math.min(c[3], 1.2));
                if (cast > 0) {
                  const k = Math.min(cast * p.height[1] * c[3], 0.9);
                  this.veg.splat(0, c[0] - sun[0] * k, c[2] - sun[2] * k, 0.14 + 0.12 * c[3], 0.13 * c[3]);
                }
              });
              const top = y1 + p.height[1] * p.stemHeight * 1.5 + 0.2;
              tiles.push({ start, count: list.length, min: [tx - 0.4, y0 - 0.3, tz - 0.4], max: [tx + s + 0.4, top, tz + s + 0.4] });
            }
          }
        }
      }
      this.tiles = tiles;
      this.total = A.length / 4;
      const W = 1024, H = Math.max(1, Math.ceil(this.total / W));
      const fill = (src) => { const d = new Float32Array(W * H * 4); d.set(src); return d; };
      this.texA = world.G.tex2D(W, H, { format: 'rgba32f', filter: 'nearest', data: fill(A) });
      this.texB = world.G.tex2D(W, H, { format: 'rgba32f', filter: 'nearest', data: fill(B) });
    }

    _build() {
      const world = this.world, G = world.G, gl = G.gl, p = this.p;
      const displace = world.terrain?.o?.displace || 'float fxDisplace(vec2 p){ return 0.0; }';
      this.prog = G.program(GRASS_FS, { vs: world.defines + GRASS_VS(displace), name: 'veg/grass', defines: this.classic ? CLASSIC_DEFS : {} });
      const B = this.bladeCount;
      const segs = p.height[1] > 0.5 ? 5 : 4;
      this.lods = [{ blades: Math.ceil(B * 1.5), segs, max: 8 }, { blades: B, segs: 4, max: 16 }, { blades: Math.ceil(B * 0.62), segs: 3, max: 36 }, { blades: Math.ceil(B * 0.6 * 0.62), segs: 2, max: 1e9 }];
      for (const l of this.lods) {
        const V = l.segs * 2 + 1, idx = [];
        for (let b = 0; b < l.blades; b++) {
          const o = b * V;
          for (let s = 0; s < l.segs - 1; s++) { const a = o + s * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
          const a = o + (l.segs - 1) * 2;
          idx.push(a, a + 1, a + 2);
        }
        l.vao = gl.createVertexArray();
        gl.bindVertexArray(l.vao);
        l.ib = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, l.ib);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
        l.count = idx.length;
        l.buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, l.buf);
        gl.bufferData(gl.ARRAY_BUFFER, Math.max(4, this.total * 4), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0);
        gl.vertexAttribDivisor(0, 1);
        gl.bindVertexArray(null);
        l.list = new Uint32Array(Math.max(1, this.total));
      }
      const o = this.o;
      this.dist = [o.near ?? 10, 1.45, o.fadeStart ?? 70, o.fadeEnd ?? 115];
    }

    draw(world, f) {
      this.veg.frame(world, f);
      if (!this.total) return;
      const G = world.G, gl = G.gl, cam = f.camera, p = this.p;
      const planes = frustum(cam.viewProj), [d0, pw, fs, fe] = this.dist;
      const n = [0, 0, 0, 0];
      for (const t of this.tiles) {
        if (!boxVisible(planes, t.min, t.max)) continue;
        const d = boxDist(cam.eye, t.min, t.max);
        const frac = Math.max(d < d0 ? 1 : Math.pow(d0 / d, pw), 0.035) * (1 - sstep(fs, fe, d));
        if (frac <= 0) continue;
        const count = Math.min(t.count, Math.ceil(t.count * Math.min(1, frac + 0.09)));
        let lod = 0;
        while (d >= this.lods[lod].max) lod++;
        const list = this.lods[lod].list;
        let k = n[lod];
        for (let i = 0; i < count; i++) list[k++] = t.start + i;
        n[lod] = k;
      }
      this.drawn = n;
      const u = {
        ...world.uniforms(), ...this.veg.uniforms(), ...cam.uniforms(f.width, f.height), ...(world.terrain?.uniforms || {}),
        uClumpA: this.texA, uClumpB: this.texB, uTexW: this.texA.w, uRows: p.rows ? 1 : 0,
        uPixelScale: cam.pixelScale, uMinPx: this.classic ? 1.15 : 1.3,
        uGShape: [p.height[0], p.height[1], p.width, p.clump], uGPose: [p.lean, p.droop, p.flex, p.twist],
        uGExtra: [p.stems, p.dryness, p.stemHeight, p.broken], uGLeafy: p.leafy || 0, uGDist: this.dist,
        uGBase: [p.thatch || 0, p.rootAo ?? 0.13, p.rootSun ?? 0.1, p.bySize || 0],
        uGBounce: p.litter && !p.rows ? [0.45, 0.33, 0.19] : [0.06, 0.055, 0.03],
        uGRow: [this.row[0], this.row[1], (p.along || 0.1) * 1.3, 0.05], uGHead: [...p.head, p.headSize],
        uGRoot: p.root, uGMid: p.mid, uGTip: p.tip, uGDry: p.dry, uGTrans: p.trans,
        uOccShield: occShield(f),
      };
      G.bind(f.scene);
      G.setState({ depthTest: true, depthWrite: true });
      this.lods.forEach((l, i) => {
        if (!n[i]) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, l.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, l.list, 0, n[i]);
        G.use(this.prog, { ...u, uSegs: l.segs, uBladesFull: this.bladeCount });
        gl.bindVertexArray(l.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, l.count, gl.UNSIGNED_INT, 0, n[i]);
      });
      gl.bindVertexArray(null);
      G.setState({});
    }

    destroy() {
      const G = this.world.G, gl = G.gl;
      G.destroyTexture(this.texA);
      G.destroyTexture(this.texB);
      for (const l of this.lods) { gl.deleteVertexArray(l.vao); gl.deleteBuffer(l.buf); gl.deleteBuffer(l.ib); }
    }
  }

  const LAYER = { spruce: 0, pine: 1, oak: 2, birch: 3, shrub: 4, sage: 5, fern: 6, broad: 7, heather: 8, flowers: 9, twigs: 10, juniper: 11, stem: 12, agave: 13, poplar: 14, fernDry: 15 };
  const ATLAS_FS = `
#include <common>
#include <noise>
uniform int uKind;
uniform float uSize;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oN;
struct Hit { float z; vec3 col; vec3 n; float thick; float ao; };
Hit hit;
void stem(vec2 p, vec2 a, vec2 b, float wa, float wb, vec3 col, float z){
  if (z <= hit.z) return;
  vec2 pa = p - a, ba = b - a; float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  vec2 q = pa - ba * t; float d = length(q), w = mix(wa, wb, t);
  if (d >= w) return;
  float c = d / w; vec2 nq = q / max(d, 1e-5);
  hit = Hit(z, col * (0.7 + 0.6 * vnoise2(p * 110.0)), normalize(vec3(nq * c, sqrt(max(1.0 - c * c, 0.0)) + 0.25)), 0.0, 0.85);
}
void needle(vec2 p, vec2 a, vec2 dir, float len, float w, vec3 col, float z){
  if (z <= hit.z) return;
  vec2 pa = p - a; float t = clamp(dot(pa, dir) / len, 0.0, 1.0); vec2 q = pa - dir * len * t; float d = length(q);
  float ww = w * (1.0 - 0.6 * t * t);
  if (d >= ww) return;
  float c = d / ww; vec2 nq = q / max(d, 1e-5);
  hit = Hit(z, col * (0.75 + 0.5 * t), normalize(vec3(nq * c * 0.7 + dir * 0.2, sqrt(max(1.0 - c * c * 0.49, 0.0)))), 0.35, 0.7 + 0.3 * t);
}
float leafWidth(int shape, float a){
  if (shape == 0) return pow(max(sin(PI * pow(a, 0.72)), 0.0), 0.8);
  if (shape == 1) return pow(max(sin(PI * pow(a, 0.85)), 0.0), 0.9) * (1.0 - 0.2 * a);
  if (shape == 2) return pow(max(sin(PI * pow(a, 0.8)), 0.0), 0.6) * (0.68 + 0.32 * pow(abs(sin(a * 15.0)), 0.6));
  if (shape == 3) return pow(max(sin(PI * pow(a, 0.6)), 0.0), 0.85) * (0.9 + 0.1 * fract(a * 10.0));
  if (shape == 4) return sqrt(max(1.0 - sq(2.0 * a - 1.0), 0.0));
  return pow(max(sin(PI * pow(a, 0.7)), 0.0), 0.7) * (1.0 - 0.3 * a) * (0.7 + 0.3 * abs(sin(a * 23.0)));
}
void leaf(vec2 p, vec2 o, float ang, float L, float W, int shape, vec3 base, float seed, float z){
  if (z <= hit.z) return;
  vec2 d = vec2(cos(ang), sin(ang)), r = p - o;
  float a = dot(r, d) / L; if (a <= 0.0 || a >= 1.0) return;
  float b = dot(r, vec2(-d.y, d.x));
  float w = leafWidth(shape, a) * W; if (abs(b) >= w) return;
  float bn = b / max(W, 1e-5);
  vec3 hh = hashI3(ivec3(int(seed), 41, 5));
  float mid = 1.0 - smoothstep(0.03, 0.1, abs(bn));
  float vein = smoothstep(0.75, 0.98, sin((a * 7.0 - abs(bn) * 2.6) * TAU)) * (1.0 - mid) * smoothstep(0.06, 0.25, abs(bn));
  vec3 col = base * (0.62 + 0.76 * hh.x);
  col = mix(col, col * vec3(1.7, 1.35, 0.6), smoothstep(0.8, 1.0, hh.y));
  col = mix(col, col * 1.55 + 0.01, max(mid * 0.7, vein * 0.55));
  col *= 0.74 + 0.42 * a + 0.3 * (vnoise2(p * 45.0) - 0.5);
  col *= (b > 0.0 ? 1.14 : 0.82) * (1.0 - 0.28 * smoothstep(0.62, 1.0, abs(b) / max(w, 1e-5)));
  col = mix(col, col * vec3(0.9, 0.55, 0.3), smoothstep(0.7, 0.82, vnoise2(p * 75.0 + seed * 3.1)) * 0.75);
  vec3 n = vec3((a - 0.5) * 0.7 + (hh.y - 0.5) * 0.8, sign(b) * 0.55 * (1.0 - mid) + (hh.z - 0.5) * 0.85, 1.0);
  n.xy = mat2(d.x, d.y, -d.y, d.x) * n.xy;
  hit = Hit(z, col, normalize(n), 1.0 - 0.55 * mid - 0.25 * vein, 0.7 + 0.3 * smoothstep(0.0, 0.5, a));
}
void disc(vec2 p, vec2 c, float r, vec3 col, float z){
  if (z <= hit.z) return;
  vec2 q = p - c; float d = length(q) / r; if (d >= 1.0) return;
  float grain = vnoise2(p * 160.0);
  hit = Hit(z, col * (0.7 + 0.6 * grain), normalize(vec3(q / r * 0.8, sqrt(max(1.0 - d * d, 0.0)) + 0.2)), 0.2, 0.9);
}

#ifdef VEG_CLASSIC
void paintSpruce(vec2 p){
  vec3 gc = vec3(0.028, 0.056, 0.029), tc = vec3(0.078, 0.128, 0.048), wood = vec3(0.07, 0.045, 0.025);
  for (int k = 0; k < 11; k++){
    vec2 a, b; float wid;
    if (k == 0){ a = vec2(0.01, 0.5); b = vec2(0.93, 0.5); wid = 0.012; }
    else {
      int i = k - 1; float side = (i % 2 == 0) ? 1.0 : -1.0;
      float s = 0.05 + 0.145 * float(i / 2) + 0.045 * float(i % 2);
      vec3 h = hashI3(ivec3(k, 3, 1));
      float len = 0.46 * (1.0 - s * 0.9) * (0.8 + 0.4 * h.x);
      float ang = side * (0.7 + 0.35 * h.y);
      a = vec2(s, 0.5); b = a + vec2(cos(ang), sin(ang)) * len; wid = 0.007;
    }
    stem(p, a, b, wid, wid * 0.4, wood, 0.15);
    vec2 t = b - a; float L = length(t); vec2 u = t / L, nv = vec2(-u.y, u.x);
    vec2 q = vec2(dot(p - a, u), dot(p - a, nv));
    if (q.x < -0.08 || q.x > L + 0.09 || abs(q.y) > 0.085) continue;
    float sp = 0.0135;
    for (int side = -1; side <= 1; side += 2){
      int i0 = int(floor((q.x - abs(q.y) * 0.75) / sp));
      for (int j = -2; j <= 2; j++){
        int i = i0 + j;
        vec3 h = hashI3(ivec3(i + 64 * k, side + 2, 7));
        float base = (float(i) + 0.5 + (h.x - 0.5) * 0.7) * sp;
        if (base < 0.0 || base > L) continue;
        float ang = 0.85 + (h.y - 0.5) * 0.45;
        vec2 dir = normalize(u * cos(ang) + nv * float(side) * sin(ang));
        float len = 0.07 * (0.75 + 0.5 * h.z) * (1.0 - 0.45 * smoothstep(0.75, 1.0, base / L));
        needle(p, a + u * base, dir, len, 0.0066, mix(gc, tc, max(smoothstep(0.72, 1.0, base / L), step(0.88, h.x))), 0.3 + 0.6 * h.y);
      }
    }
  }
}
void paintPine(vec2 p){
  stem(p, vec2(0.0, 0.5), vec2(0.6, 0.52), 0.017, 0.008, vec3(0.1, 0.055, 0.028), 0.1);
  for (int c = 0; c < 6; c++){
    vec3 hc = hashI3(ivec3(c, 11, 3));
    vec2 o = vec2(0.2 + 0.095 * float(c), 0.5 + (hc.x - 0.5) * 0.12);
    for (int i = 0; i < 26; i++){
      vec3 h = hashI3(ivec3(c * 40 + i, 13, 5));
      float ang = (h.x - 0.5) * 3.2;
      needle(p, o, vec2(cos(ang), sin(ang)), (0.2 + 0.18 * h.y), 0.0046, mix(vec3(0.04, 0.072, 0.033), vec3(0.11, 0.15, 0.052), h.z), 0.2 + h.z * 0.7);
    }
  }
}
#else
void paintSpruce(vec2 uv){
  vec2 p = vec2(uv.x, (uv.y - 0.5) * 0.5);
  vec3 gc = vec3(0.027, 0.054, 0.029), tc = vec3(0.08, 0.13, 0.048), wood = vec3(0.07, 0.045, 0.025);
  for (int k = 0; k < 25; k++){
    vec2 a, b; float wid;
    if (k == 0){ a = vec2(0.01, 0.0); b = vec2(0.95, 0.0); wid = 0.0085; }
    else {
      int i = k - 1; float side = (i % 2 == 0) ? 1.0 : -1.0;
      vec3 h = hashI3(ivec3(k, 3, 1));
      float s = 0.035 + 0.0355 * float(i) + (h.z - 0.5) * 0.02;
      float len = 0.285 * (1.0 - s * 0.86) * (0.62 + 0.62 * h.x);
      float ang = 0.62 + 0.45 * h.y;
      len = min(len, 0.215 / sin(ang));
      a = vec2(s, 0.0); b = a + vec2(cos(ang), side * sin(ang)) * len; wid = 0.0048;
    }
    stem(p, a, b, wid, wid * 0.45, wood, 0.15);
    vec2 t = b - a; float L = length(t); vec2 u = t / L, nv = vec2(-u.y, u.x);
    vec2 q = vec2(dot(p - a, u), dot(p - a, nv));
    if (q.x < -0.02 || q.x > L + 0.036 || abs(q.y) > 0.038) continue;
    vec3 ht = hashI3(ivec3(k, 9, 4));
    float sp = 0.0058;
    for (int side = -1; side <= 1; side += 2){
      int i0 = int(floor((q.x - abs(q.y)) / sp));
      for (int j = -4; j <= 4; j++){
        int i = i0 + j;
        vec3 h = hashI3(ivec3(i + 256 * k, side + 2, 7));
        float base = (float(i) + 0.5 + (h.x - 0.5) * 0.7) * sp;
        if (base < 0.0 || base > L) continue;
        float ang = 0.86 + (h.y - 0.5) * 0.55;
        vec2 dir = u * cos(ang) + nv * float(side) * sin(ang);
        float len = 0.03 * (0.72 + 0.56 * h.z) * (1.0 - 0.35 * smoothstep(0.78, 1.0, base / L));
        float z = 0.3 + 0.6 * h.y;
        vec3 col = mix(gc, tc, max(smoothstep(0.7, 1.0, base / L) * (0.45 + 0.55 * ht.x), step(0.9, h.x))) * (0.68 + 0.5 * z);
        needle(p, a + u * base, dir, len, 0.0025, col, z);
      }
    }
    if (length(p - b) < 0.03){
      for (int j = 0; j < 4; j++){
        float a2 = (float(j) - 1.5) * 0.42 + (ht.y - 0.5) * 0.2;
        needle(p, b - u * 0.004, vec2(u.x * cos(a2) - u.y * sin(a2), u.x * sin(a2) + u.y * cos(a2)), 0.022, 0.0024, tc * (0.8 + 0.3 * ht.z), 0.85);
      }
    }
  }
}
void paintPine(vec2 p){
  vec3 wood = vec3(0.1, 0.055, 0.028);
  for (int k = 0; k < 15; k++){
    vec3 h = hashI3(ivec3(k, 31, 7));
    vec2 a, b;
    if (k == 0){ a = vec2(0.0, 0.5); b = vec2(0.84, 0.5 + (h.x - 0.5) * 0.05); }
    else {
      float side = (k % 2 == 0) ? 1.0 : -1.0, s = 0.06 + 0.046 * float(k) + (h.z - 0.5) * 0.03;
      float ang = 0.42 + 0.62 * h.y, len = 0.46 * (1.0 - 0.78 * s) * (0.66 + 0.56 * h.x);
      len = min(len, 0.4 / sin(ang));
      a = vec2(s, 0.5); b = a + vec2(cos(ang), side * sin(ang)) * len;
    }
    vec2 t = b - a; float L = length(t); vec2 u = t / L, nv = vec2(-u.y, u.x);
    stem(p, a, b, k == 0 ? 0.013 : 0.008, 0.005, wood, 0.1);
    vec2 q = vec2(dot(p - a, u), dot(p - a, nv));
    if (q.x < 0.0 || q.x > L + 0.1 || abs(q.y) > 0.085) continue;
    vec3 ht = hashI3(ivec3(k, 9, 6));
    float bare = L * (k == 0 ? 0.24 : 0.3), sp = 0.0074;
    for (int side = -1; side <= 1; side += 2){
      int i0 = int(floor(q.x / sp));
      for (int j = -13; j <= 1; j++){
        int i = i0 + j;
        vec3 n = hashI3(ivec3(i + 256 * k, side + 2, 17));
        float base = (float(i) + 0.5 + (n.x - 0.5) * 0.8) * sp;
        if (base < bare || base > L) continue;
        float end = smoothstep(L - 0.05, L, base);
        float ang = mix(0.72, 0.3, end) + (n.y - 0.5) * 0.62;
        vec2 dir = u * cos(ang) + nv * float(side) * sin(ang);
        float len = 0.092 * (0.7 + 0.5 * n.z), z = 0.25 + 0.65 * fract(n.z * 7.31);
        vec3 col = mix(vec3(0.036, 0.067, 0.034), vec3(0.1, 0.142, 0.056), 0.65 * fract(n.z * 3.7) + 0.35 * end * ht.x) * (0.66 + 0.5 * z);
        needle(p, a + u * base, dir, len, 0.0023, col, z);
      }
    }
  }
}
#endif
void paintOak(vec2 p){
  vec3 wood = vec3(0.07, 0.045, 0.02);
  stem(p, vec2(0.0, 0.5), vec2(0.5, 0.5), 0.013, 0.006, wood, 0.05);
  for (int i = 0; i < 26; i++){
    vec3 h = hashI3(ivec3(i, 17, 2));
    float side = (i % 2 == 0) ? 1.0 : -1.0;
    int row = (i / 2) % 2;
    float s = 0.03 + 0.024 * float(i);
    vec2 o = vec2(min(s, 0.68), 0.5);
    float ang = side * ((row == 0 ? 0.45 : 1.2) + 0.6 * (h.x - 0.5)) * (i > 22 ? 0.35 : 1.0);
    float L = 0.17 + 0.07 * h.y;
    vec2 base = o + vec2(cos(ang), sin(ang)) * (row == 0 ? 0.1 : 0.04);
    stem(p, o, base, 0.005, 0.0035, wood, 0.1);
    leaf(p, base, ang + (h.z - 0.5) * 0.6, L, L * 0.33, 2, vec3(0.052, 0.105, 0.017), float(i), 0.2 + h.z * 0.7 + float(i) * 0.001);
  }
}
void paintBirch(vec2 p){
  vec3 wood = vec3(0.075, 0.05, 0.03);
  for (int k = 0; k < 4; k++){
    vec3 h = hashI3(ivec3(k, 23, 1));
    vec2 a = vec2(0.02, 0.5), m = vec2(0.36, 0.5 + (float(k) - 1.5) * 0.13 + (h.x - 0.5) * 0.08);
    vec2 b = vec2(0.82 - 0.12 * h.y, 0.5 + (float(k) - 1.5) * 0.2);
    stem(p, a, m, 0.006, 0.004, wood, 0.1); stem(p, m, b, 0.004, 0.0028, wood, 0.1);
    for (int i = 0; i < 10; i++){
      float s = (float(i) + 0.5) / 10.0;
      vec2 o = s < 0.45 ? mix(a, m, s / 0.45) : mix(m, b, (s - 0.45) / 0.55);
      vec3 h2 = hashI3(ivec3(k * 11 + i, 29, 4));
      float side = (i % 2 == 0) ? 1.0 : -1.0;
      leaf(p, o, side * (0.45 + 0.9 * h2.x), 0.095 + 0.045 * h2.y, 0.036 + 0.014 * h2.z, 3, vec3(0.072, 0.125, 0.028), float(k * 11 + i), 0.2 + 0.7 * h2.z);
    }
  }
}
void paintSmallLeaves(vec2 p, int count, int per, float L, float W, int shape, vec3 base, vec3 wood){
  for (int k = 0; k < 6; k++){
    if (k >= count) break;
    vec3 h = hashI3(ivec3(k, 51, 3 + per));
    vec2 a = vec2(0.02, 0.5), b = vec2(0.66 + 0.2 * h.x, 0.5 + (float(k) - float(count - 1) * 0.5) * (0.66 / float(count)) + (h.y - 0.5) * 0.08);
    vec2 m = mix(a, b, 0.5) + vec2(0.0, (h.z - 0.5) * 0.12);
    stem(p, a, m, 0.008, 0.005, wood, 0.05); stem(p, m, b, 0.005, 0.0028, wood, 0.05);
    for (int i = 0; i < 16; i++){
      if (i >= per) break;
      float s = (float(i) + 0.7) / float(per);
      vec2 o = s < 0.5 ? mix(a, m, s * 2.0) : mix(m, b, s * 2.0 - 1.0);
      vec3 h2 = hashI3(ivec3(k * 23 + i, 53, 9));
      float ang = (((i & 1) == 0) ? 1.0 : -1.0) * (0.55 + 0.85 * h2.x) + (h2.y - 0.5) * 0.4;
      if (i == per - 1) ang = (h2.y - 0.5) * 0.6;
      leaf(p, o, ang, L * (0.8 + 0.45 * h2.y), W * (0.8 + 0.4 * h2.z), shape, base, float(k * 23 + i), 0.2 + 0.7 * h2.z);
    }
  }
}
void paintFern(vec2 p, bool dry){
  stem(p, vec2(0.0, 0.5), vec2(0.96, 0.5), 0.011, 0.0025, dry ? vec3(0.1, 0.055, 0.02) : vec3(0.07, 0.075, 0.016), 0.95);
  float sp = 0.033;
  for (int side = -1; side <= 1; side += 2){
    float off = side > 0 ? 0.0 : 0.5;
    int i0 = int(floor((p.x - abs(p.y - 0.5) * 0.45) / sp - off));
    for (int j = -3; j <= 4; j++){
      int i = i0 + j;
      float s = (float(i) + off + 0.5) * sp;
      if (s < 0.06 || s > 0.95) continue;
      vec3 h = hashI3(ivec3(i, side + 3, 71));
      if (h.y > (dry ? 0.7 : 0.9)) continue;
      float env = pow(max(sin(PI * clamp(s * 0.9 + 0.08, 0.0, 1.0)), 0.0), 0.8) * (1.0 - 0.3 * s);
      float L = 0.45 * env * (0.72 + 0.45 * h.x);
      float ang = float(side) * (1.3 - 0.55 * s + (h.y - 0.5) * 0.3);
      vec3 base = dry ? mix(vec3(0.075, 0.042, 0.016), vec3(0.13, 0.09, 0.035), h.z) : vec3(0.05, 0.1, 0.017);
      leaf(p, vec2(s, 0.5), ang, L, 0.021 * (0.85 + 0.35 * h.z) * (0.55 + env * 0.55), 5, base, float(i * 3 + side + 9), 0.3 + 0.4 * h.z);
    }
  }
}
void paintBroad(vec2 p){
  stem(p, vec2(0.0, 0.5), vec2(0.16, 0.5), 0.022, 0.018, vec3(0.06, 0.08, 0.02), 0.9);
  float a = (p.x - 0.08) / 0.9;
  if (a <= 0.0 || a >= 1.0) return;
  float b = p.y - 0.5;
  float w = 0.44 * pow(max(sin(PI * pow(a, 0.68)), 0.0), 0.8) * (1.0 + 0.035 * sin(a * 37.0) + 0.08 * (vnoise2(p * 21.0) - 0.5));
  if (abs(b) >= w || 0.5 <= hit.z) return;
  float bn = b / max(w, 1e-4);
  float mid = 1.0 - smoothstep(0.004, 0.018, abs(b) - 0.007 * (1.0 - a));
  float vc = (a - abs(b) * 0.75 + 0.03 * sin(abs(b) * 20.0)) * 6.5;
  float vein = (1.0 - smoothstep(0.02, 0.1, abs(fract(vc) - 0.5))) * (1.0 - mid);
  float spot = smoothstep(0.64, 0.82, vnoise2(p * 13.0 + 3.0)) * smoothstep(0.55, 0.95, abs(bn));
  vec3 col = vec3(0.04, 0.09, 0.02) * (0.75 + 0.5 * vnoise2(p * 9.0) + 0.14 * vnoise2(p * 80.0));
  col = mix(col, vec3(0.12, 0.2, 0.05), max(mid, vein * 0.55));
  col = mix(col, vec3(0.17, 0.1, 0.03), spot);
  vec3 n = vec3((a - 0.5) * 0.4 + (fract(vc) - 0.5) * 0.4, sign(b) * (0.3 - 0.5 * mid) + (vnoise2(p * 15.0) - 0.5) * 0.45, 1.0);
  hit = Hit(0.5, col, normalize(n), 1.0 - 0.6 * max(mid, vein), 0.8 + 0.2 * a);
}
void paintHeather(vec2 p){
  for (int k = 0; k < 9; k++){
    vec3 h = hashI3(ivec3(k, 81, 2));
    vec2 a = vec2(0.01, 0.5 + (h.x - 0.5) * 0.08);
    vec2 b = vec2(0.64 + 0.32 * h.y, 0.5 + (float(k) - 4.0) * 0.095 + (h.z - 0.5) * 0.06);
    vec2 m = mix(a, b, 0.5) + vec2(0.02, (h.y - 0.5) * 0.07);
    stem(p, a, m, 0.007, 0.005, vec3(0.06, 0.035, 0.025), 0.1);
    stem(p, m, b, 0.005, 0.0028, vec3(0.05, 0.04, 0.02), 0.1);
    for (int i = 0; i < 13; i++){
      float s = 0.16 + 0.84 * float(i) / 13.0;
      vec2 o = s < 0.5 ? mix(a, m, s * 2.0) : mix(m, b, s * 2.0 - 1.0);
      vec3 h2 = hashI3(ivec3(k * 17 + i, 83, 4));
      float side = (i & 1) == 0 ? 1.0 : -1.0;
      if (s > 0.6 && h.x > 0.3)
        disc(p, o + vec2(0.0, side * 0.016) + (h2.xy - 0.5) * 0.02, 0.01 + 0.006 * h2.z, mix(vec3(0.11, 0.025, 0.08), vec3(0.27, 0.085, 0.19), h2.x), 0.4 + 0.5 * h2.z);
      else
        leaf(p, o, side * (0.5 + 0.5 * h2.x), 0.055, 0.013, 1, vec3(0.032, 0.056, 0.02), float(k * 17 + i), 0.2 + 0.5 * h2.y);
    }
  }
}
void paintFlowers(vec2 p){
  vec2 cell = floor(p * 2.0), q = p * 2.0 - cell - 0.5;
  int k = int(cell.x) + 2 * int(cell.y);
  if (k == 0){
    for (int i = 0; i < 17; i++){
      vec3 h = hashI3(ivec3(i, 61, 1)); float a = float(i) / 17.0 * TAU + (h.x - 0.5) * 0.2;
      leaf(q, vec2(cos(a), sin(a)) * 0.06, a, 0.36 + 0.06 * h.y, 0.05, 1, vec3(0.72, 0.71, 0.66), float(i), 0.3 + 0.3 * h.z);
    }
    disc(q, vec2(0.0), 0.11, vec3(0.75, 0.46, 0.02), 0.9);
  } else if (k == 1){
    for (int i = 0; i < 5; i++){
      float a = float(i) / 5.0 * TAU + 0.3;
      leaf(q, vec2(cos(a), sin(a)) * 0.02, a, 0.42, 0.21, 4, vec3(0.8, 0.56, 0.015), float(i) + 20.0, 0.3 + 0.01 * float(i));
    }
    disc(q, vec2(0.0), 0.09, vec3(0.55, 0.3, 0.0), 0.9);
  } else if (k == 2){
    for (int i = 0; i < 24; i++){
      vec3 h = hashI3(ivec3(i, 63, 1)); float a = float(i) / 24.0 * TAU + (h.x - 0.5) * 0.15;
      leaf(q, vec2(cos(a), sin(a)) * 0.06, a, 0.39, 0.028, 1, vec3(0.17, 0.07, 0.42), float(i) + 40.0, 0.3 + 0.3 * h.y);
    }
    disc(q, vec2(0.0), 0.11, vec3(0.7, 0.34, 0.02), 0.9);
  } else {
    for (int i = 0; i < 40; i++){
      vec3 h = hashI3(ivec3(i, 67, 3)); float r = sqrt((float(i) + 0.5) / 40.0) * 0.4, a = float(i) * 2.39996;
      vec2 o = vec2(cos(a), sin(a)) * r + (h.xy - 0.5) * 0.05;
      stem(q, vec2(0.0), o, 0.007, 0.005, vec3(0.1, 0.16, 0.04), 0.1);
      disc(q, o, 0.036 + 0.016 * h.z, vec3(0.74, 0.73, 0.64), 0.5 + 0.4 * h.z);
    }
  }
}
void paintTwigs(vec2 p){
  vec3 wood = vec3(0.12, 0.094, 0.07);
  for (int k = 0; k < 6; k++){
    vec3 h = hashI3(ivec3(k, 91, 5));
    vec2 a = vec2(0.01, 0.5), b = vec2(0.55 + 0.3 * h.x, 0.5 + (float(k) - 2.5) * 0.13);
    stem(p, a, b, 0.011, 0.005, wood, 0.3 + 0.05 * h.y);
    for (int j = 0; j < 5; j++){
      vec3 h2 = hashI3(ivec3(k * 7 + j, 93, 6));
      vec2 o = mix(a, b, 0.3 + 0.7 * float(j) / 5.0);
      float ang = atan(b.y - a.y, b.x - a.x) + (((j & 1) == 0) ? 1.0 : -1.0) * (0.5 + 0.6 * h2.x);
      vec2 e = o + vec2(cos(ang), sin(ang)) * (0.08 + 0.14 * h2.y);
      stem(p, o, e, 0.0058, 0.0038, wood, 0.25);
      for (int m = 0; m < 2; m++){
        vec2 o2 = mix(o, e, 0.45 + 0.35 * float(m));
        float a2 = ang + (m == 0 ? 0.7 : -0.7);
        stem(p, o2, o2 + vec2(cos(a2), sin(a2)) * 0.055 * (0.6 + h2.z), 0.004, 0.0032, wood, 0.2);
      }
    }
  }
}
void paintJuniper(vec2 p){
  for (int k = 0; k < 11; k++){
    vec3 h = hashI3(ivec3(k, 101, 7));
    float ang = (float(k) / 10.0 - 0.5) * 2.5 + (h.x - 0.5) * 0.3;
    vec2 d = vec2(cos(ang), sin(ang)), o = vec2(0.04 + 0.22 * h.y, 0.5 + (h.z - 0.5) * 0.06);
    float L = (0.34 + 0.42 * h.z) * (1.0 - 0.3 * abs(ang) / 1.3);
    stem(p, vec2(0.02, 0.5), o, 0.012, 0.007, vec3(0.07, 0.045, 0.032), 0.05);
    stem(p, o, o + d * L * 0.9, 0.006, 0.002, vec3(0.06, 0.042, 0.028), 0.08);
    for (int j = 0; j < 3; j++){
      float a2 = ang + (j == 0 ? 0.0 : (j == 1 ? 0.75 : -0.7));
      float s0 = j == 0 ? 0.0 : (j == 1 ? 0.3 : 0.55), len = j == 0 ? L : L * 0.34;
      vec2 b = o + d * L * s0, d2 = vec2(cos(a2), sin(a2));
      vec2 q = vec2(dot(p - b, d2), dot(p - b, vec2(-d2.y, d2.x)));
      if (q.x < -0.03 || q.x > len + 0.04 || abs(q.y) > 0.05) continue;
      int n = int(len / 0.02) + 1;
      for (int i = 0; i < 40; i++){
        if (i >= n) break;
        float t = float(i) / float(n);
        float side = (i & 1) == 0 ? 1.0 : -1.0;
        leaf(p, b + d2 * len * t, a2 + side * 0.42, 0.04 * (1.0 - 0.35 * t), 0.0105, 0,
             mix(vec3(0.036, 0.05, 0.034), vec3(0.07, 0.085, 0.04), smoothstep(0.6, 1.0, t)), float(k * 97 + j * 41 + i), 0.2 + 0.7 * fract(h.x * 7.0 + t * 0.3 + float(j) * 0.37));
      }
    }
  }
}
void paintStem(vec2 p){
  float g = vnoise2(vec2(p.x * 9.0, p.y * 30.0)) * 0.6 + vnoise2(vec2(p.x * 30.0, p.y * 90.0)) * 0.4;
  hit = Hit(0.5, mix(vec3(0.035, 0.024, 0.014), vec3(0.14, 0.1, 0.055), g), normalize(vec3((g - 0.5) * 0.6, (p.y - 0.5) * 1.6, 1.0)), 0.05, 0.9);
}
void paintAgave(vec2 p){
  float edge = smoothstep(0.34, 0.49, abs(p.y - 0.5));
  float st = vnoise2(vec2(p.x * 4.0, p.y * 46.0));
  vec3 col = mix(vec3(0.085, 0.14, 0.12), vec3(0.19, 0.25, 0.19), st * 0.7 + 0.3 * vnoise2(p * 7.0));
  col = mix(col, vec3(0.34, 0.3, 0.19), edge * 0.8);
  col = mix(col, vec3(0.06, 0.03, 0.018), smoothstep(0.86, 0.97, p.x));
  hit = Hit(0.5, col, normalize(vec3((st - 0.5) * 0.25, (p.y - 0.5) * 0.9, 1.0)), 0.12, 0.75 + 0.25 * smoothstep(0.0, 0.5, p.x));
}
void paint(vec2 p){
  if (uKind == 0) paintSpruce(p);
  else if (uKind == 1) paintPine(p);
  else if (uKind == 2) paintOak(p);
  else if (uKind == 3) paintBirch(p);
  else if (uKind == 4) paintSmallLeaves(p, 6, 11, 0.1, 0.034, 0, vec3(0.04, 0.08, 0.02), vec3(0.055, 0.035, 0.02));
  else if (uKind == 5) paintSmallLeaves(p, 6, 14, 0.092, 0.017, 1, vec3(0.13, 0.165, 0.11), vec3(0.13, 0.1, 0.07));
  else if (uKind == 6) paintFern(p, false);
  else if (uKind == 14) paintSmallLeaves(p, 6, 14, 0.085, 0.036, 4, vec3(0.04, 0.078, 0.016), vec3(0.06, 0.042, 0.026));
  else if (uKind == 15) paintFern(p, true);
  else if (uKind == 7) paintBroad(p);
  else if (uKind == 8) paintHeather(p);
  else if (uKind == 9) paintFlowers(p);
  else if (uKind == 10) paintTwigs(p);
  else if (uKind == 11) paintJuniper(p);
  else if (uKind == 12) paintStem(p);
  else paintAgave(p);
}
vec3 backing(){
  if (uKind == 0) return vec3(0.04, 0.074, 0.033);
  if (uKind == 1) return vec3(0.06, 0.09, 0.035);
  if (uKind == 2) return vec3(0.055, 0.105, 0.018);
  if (uKind == 3) return vec3(0.072, 0.125, 0.028);
  if (uKind == 14) return vec3(0.04, 0.078, 0.016);
  if (uKind == 15) return vec3(0.1, 0.065, 0.025);
  if (uKind == 4) return vec3(0.045, 0.085, 0.022);
  if (uKind == 5) return vec3(0.13, 0.16, 0.105);
  if (uKind == 6 || uKind == 7) return vec3(0.05, 0.1, 0.019);
  if (uKind == 8) return vec3(0.1, 0.05, 0.06);
  if (uKind == 9) return vec3(0.5, 0.45, 0.3);
  if (uKind == 10) return vec3(0.12, 0.094, 0.07);
  if (uKind == 11) return vec3(0.046, 0.06, 0.037);
  return vec3(0.08);
}
void main(){
  vec3 col = vec3(0.0), n = vec3(0.0); float cov = 0.0, th = 0.0, ao = 0.0;
  for (int s = 0; s < 4; s++){
    vec2 p = (gl_FragCoord.xy + vec2(float(s & 1), float(s >> 1)) * 0.5 - 0.25) / uSize;
    hit = Hit(-1.0, vec3(0.0), vec3(0.0, 0.0, 1.0), 0.0, 1.0);
    paint(p);
    if (hit.z >= 0.0){ cov += 1.0; col += hit.col; n += hit.n; th += hit.thick; ao += hit.ao; }
  }
  if (cov > 0.0){ col /= cov; n /= cov; th /= cov; ao /= cov; }
#ifndef VEG_CLASSIC
  else if (uKind < 2){ col = backing(); n = vec3(0.0, 0.0, 1.0); th = 0.45; ao = 0.95; }
#endif
  else { col = backing(); n = vec3(0.0, 0.0, 1.0); th = 0.5; ao = 1.0; }
  oA = vec4(col, cov / 4.0);
  n = normalize(n);
  oN = vec4(n.xy * 0.5 + 0.5, th, ao);
}`;

  function keepCoverage(G, tex, cut, dense = {}) {
    const gl = G.gl, fb = gl.createFramebuffer(), levels = Math.floor(Math.log2(tex.w)) + 1;
    const pass = Math.ceil(cut * 255), px = new Uint8Array(tex.w * tex.h * 4), hist = new Uint32Array(256);
    for (let layer = 0; layer < tex.d; layer++) {
      const [floor = 0, gain = 1, close = 6.5] = dense[layer] || [];
      const keep = layer === LAYER.twigs ? 0.12 : 0.3;
      let want = 0, scale = 1;
      for (let l = 0; l < levels; l++) {
        const w = Math.max(1, tex.w >> l), h = Math.max(1, tex.h >> l), size = w * h;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex.tex, l, layer);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        hist.fill(0);
        for (let k = 3; k < size * 4; k += 4) hist[px[k]]++;
        if (l === 0) {
          let c = 0;
          for (let a = pass; a < 256; a++) c += hist[a];
          want = c > 0 ? Math.max(c / size, floor) : 0;
          if (want > 0.9) break;
          continue;
        }
        if (w >= 4 && want > 0) {
          const target = Math.min(0.9, want * (1 + (gain - 1) * sstep(4, 6.5, l))) * size;
          let c = 0, a = 255;
          while (a > 1 && c + hist[a] < target) c += hist[a--];
          if (target - c < c + hist[a] - target && a < 255) a++;
          scale = clamp(pass / a, 0.5, 8);
        }
        const s = Math.max(scale, (1 + keep * Math.max(0, l - 0.32)) * sstep(close - 0.5, close + 0.5, l) * (w <= 2 ? 1.4 : 1));
        if (Math.abs(s - 1) < 0.004) continue;
        for (let k = 3; k < size * 4; k += 4) px[k] = Math.min(255, (px[k] * s + 0.5) | 0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex.tex);
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, layer, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
  }

  function foliageAtlas(G, classic) {
    const key = classic ? '_vegAtlasClassic' : '_vegAtlas';
    if (G[key]) return G[key];
    const gl = G.gl, size = classic ? 512 : 640, n = Object.keys(LAYER).length;
    const albedo = G.tex2DArray(size, size, n, { format: 'srgb8a8', anisotropy: 4, wrap: 'clamp' });
    const nsize = classic ? 512 : 256;
    const normal = G.tex2DArray(nsize, nsize, n, { format: 'rgba8', anisotropy: 4, wrap: 'clamp' });
    const prog = G.program(ATLAS_FS, { name: 'veg/atlas', defines: classic ? CLASSIC_DEFS : {} });
    const fb = gl.createFramebuffer();
    for (let i = 0; i < n; i++) {
      for (const [tex, out] of [[albedo, 0], [normal, 1]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, out === 0 ? tex.tex : null, 0, i);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, out === 1 ? tex.tex : null, 0, i);
        gl.drawBuffers(out === 0 ? [gl.COLOR_ATTACHMENT0, gl.NONE] : [gl.NONE, gl.COLOR_ATTACHMENT1]);
        gl.viewport(0, 0, tex.w, tex.h);
        G.setState({});
        G.use(prog, { uKind: i, uSize: tex.w });
        gl.bindVertexArray(G.vao);
        gl.enable(gl.SCISSOR_TEST);
        for (let y = 0; y < tex.h; y += 512) {
          for (let x = 0; x < tex.w; x += 512) {
            gl.scissor(x, y, 512, 512);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            G.finish();
            gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
          }
        }
        gl.disable(gl.SCISSOR_TEST);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    G.generateMipmap(albedo);
    G.generateMipmap(normal);
    if (!classic) keepCoverage(G, albedo, 0.46, {
      [LAYER.spruce]: [0.31, 1.35], [LAYER.pine]: [0.25, 1.45], [LAYER.juniper]: [0.2, 1.2],
      [LAYER.shrub]: [0.26, 1.15, 6], [LAYER.sage]: [0.25, 1.15, 6], [LAYER.heather]: [0.21, 1.25, 6],
      [LAYER.fern]: [0.3, 1.15, 6], [LAYER.fernDry]: [0.27, 1.15, 6], [LAYER.twigs]: [0.14, 1.1], [LAYER.flowers]: [0.42, 1.1],
    });
    return (G[key] = { albedo, normal });
  }

  class Geo {
    constructor(stride) { this.stride = stride; this.v = []; this.idx = []; this.n = 0; }
    vert(a) { for (let i = 0; i < a.length; i++) this.v.push(a[i]); return this.n++; }
    quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
    tri(a, b, c) { this.idx.push(a, b, c); }
  }
  const BARK_STRIDE = 17, LEAF_STRIDE = 19;
  const bez = (a, b, c, s) => { const u = 1 - s; return [0, 1, 2].map((i) => u * u * a[i] + 2 * u * s * b[i] + s * s * c[i]); };
  const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]]; };
  const rotAxis = (v, k, a) => {
    const c = Math.cos(a), s = Math.sin(a), d = v3.dot(k, v), x = v3.cross(k, v);
    return [v[0] * c + x[0] * s + k[0] * d * (1 - c), v[1] * c + x[1] * s + k[1] * d * (1 - c), v[2] * c + x[2] * s + k[2] * d * (1 - c)];
  };
  const dirOf = (az, el) => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
  const anyPerp = (d) => v3.norm(v3.cross(d, Math.abs(d[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0]));

  function tube(m, pts, radii, sides, o) {
    const n = pts.length, rings = [];
    let nrm = null, len = o.v0 || 0;
    const uRep = o.uRep || Math.max(1, Math.round(TAU * radii[0]));
    for (let i = 0; i < n; i++) {
      const t = v3.norm(v3.sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
      if (!nrm) nrm = anyPerp(t);
      nrm = v3.norm(v3.sub(nrm, v3.scale(t, v3.dot(nrm, t))));
      const bin = v3.cross(t, nrm);
      if (i) len += v3.len(v3.sub(pts[i], pts[i - 1]));
      const ring = [];
      for (let k = 0; k <= sides; k++) {
        const kk = k % sides, a = (kk / sides) * TAU;
        const r = radii[i] * (o.lump ? o.lump(i, kk) : 1);
        const dir = v3.add(v3.scale(nrm, Math.cos(a)), v3.scale(bin, Math.sin(a)));
        const p = v3.add(pts[i], v3.scale(dir, r));
        const tg = v3.add(v3.scale(nrm, -Math.sin(a)), v3.scale(bin, Math.cos(a)));
        const sw = o.sway ? o.sway(p, i) : [0, 0];
        ring.push(m.vert([p[0], p[1], p[2], dir[0], dir[1], dir[2], tg[0], tg[1], tg[2], (k / sides) * uRep, len * (o.vScale || 1),
          sw[0], sw[1], o.phase || 0, o.ao ? o.ao(p, i) : 1, o.kind || 0, o.h01 ? o.h01(p) : 0]));
      }
      rings.push(ring);
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) m.quad(rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]);
    return rings;
  }

  function smoothTube(m, rings) {
    const S = m.stride, at = (i) => [m.v[i * S], m.v[i * S + 1], m.v[i * S + 2]], sides = rings[0].length - 1;
    const normals = rings.map((ring, j) => ring.map((id, k) => {
      const a = at(ring[(k + 1) % sides]), b = at(ring[(k + sides - 1) % sides]);
      const c = at(rings[Math.min(j + 1, rings.length - 1)][k]), d = at(rings[Math.max(j - 1, 0)][k]);
      let n = v3.norm(v3.cross(v3.sub(a, b), v3.sub(c, d)));
      const radial = [m.v[id * S + 3], m.v[id * S + 4], m.v[id * S + 5]];
      if (v3.dot(n, radial) < 0) n = v3.scale(n, -1);
      return v3.norm(v3.lerp(radial, n, 0.85));
    }));
    rings.forEach((ring, j) => ring.forEach((id, k) => { for (let c = 0; c < 3; c++) m.v[id * S + 3 + c] = normals[j][k][c]; }));
  }

  function card(m, base, U, W, o) {
    const segs = o.segs || (o.droop || o.lift ? 2 : 1);
    const uv = o.uv || [0, 0, 1, 1];
    const tg = v3.norm(U), rows = [];
    for (let i = 0; i <= segs; i++) {
      const s = i / segs;
      let c = v3.add(base, v3.scale(U, s));
      if (o.lift) c = v3.add(c, v3.scale(o.lift, 4 * s * (1 - s)));
      if (o.droop) c = [c[0], c[1] - o.droop * s * s, c[2]];
      const row = [];
      for (let k = 0; k < 2; k++) {
        const p = v3.add(c, v3.scale(W, k - 0.5));
        const n = o.nrm(p), sw = o.sway ? o.sway(p) : [0, 0];
        row.push(m.vert([p[0], p[1], p[2], n[0], n[1], n[2], tg[0], tg[1], tg[2],
          lerp(uv[0], uv[2], s), lerp(uv[1], uv[3], k), sw[0], sw[1], o.phase || 0, (o.flutter || 0) * (0.3 + 0.7 * s),
          o.layer, o.ao ? o.ao(p) : 1, o.rnd ?? 0.5, o.crown ?? 0.5]));
      }
      rows.push(row);
    }
    for (let i = 0; i < segs; i++) m.quad(rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]);
  }

  function strip(m, pts, widths, sides, o) {
    const rows = [], n = pts.length;
    const lay = o.fold ? [[-1, 0], [0, -o.fold], [1, 0]] : [[-1, 0], [1, 0]];
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1);
      const t = v3.norm(v3.sub(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)]));
      const side = v3.norm(v3.sub(sides[i], v3.scale(t, v3.dot(sides[i], t))));
      let up = v3.norm(v3.cross(side, t));
      if (up[1] < 0) up = v3.scale(up, -1);
      const w = widths[i] * 0.5;
      rows.push(lay.map(([x, y]) => {
        const p = v3.add(pts[i], v3.add(v3.scale(side, x * w), v3.scale(up, y * w)));
        const nn = v3.norm(v3.add(up, v3.scale(side, x * (o.cup ?? 0.3))));
        return m.vert([p[0], p[1], p[2], nn[0], nn[1], nn[2], t[0], t[1], t[2], lerp(o.u0 ?? 0, o.u1 ?? 1, s), 0.5 + 0.5 * x,
          0, (o.sway || 0) * s * s, o.phase || 0, (o.flutter || 0) * s, o.layer, o.ao ? o.ao(s) : 1, o.rnd ?? 0.5, o.crown ?? 0.15]);
      }));
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < lay.length - 1; k++) m.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]);
  }

  const treeSway = (H) => (y) => Math.pow(Math.max(y, 0) / H, 2) * H * 0.022;

  function roots(bark, R, rb, count, o) {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * TAU + R() * 0.9, len = rb * (1.7 + 1.5 * R());
      const p0 = [Math.cos(a) * rb * 0.55, rb * 0.75, Math.sin(a) * rb * 0.55];
      const p1 = [Math.cos(a) * len * 0.62, rb * 0.03, Math.sin(a) * len * 0.62];
      const p2 = [Math.cos(a + 0.3) * len, -rb * 0.5, Math.sin(a + 0.3) * len];
      const bow = [Math.cos(a + 0.12) * len * 0.34, rb * 0.26, Math.sin(a + 0.12) * len * 0.34];
      tube(bark, [p0, bow, p1, p2], [rb * 0.3, rb * 0.19, rb * 0.1, rb * 0.03], 8, { kind: o.kind, uRep: 2, vScale: 1.5, lump: (i, j) => 1 + 0.16 * Math.sin(j * 2.4 + i * 3.1 + k * 5), ao: (p) => 0.35 + 0.4 * sstep(-0.1, 0.4, p[1]) });
    }
  }

  function buildSpruce(seed, lod) {
    const R = FX.rng(seed), H = 9 + R() * 4.5, rb = H * 0.0185, S = LAYER.spruce;
    const Rt = FX.rng(seed * 71 + 5);
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE), sway = treeSway(H), swayTop = (p) => [sway(p[1]), 0.02];
    const N = lod ? 6 : 12, pts = [], rad = [];
    for (let i = 0; i <= N; i++) {
      const f = i / N, y = -0.35 + (H + 0.3) * f;
      pts.push([(R() - 0.5) * 0.08 * f, y, (R() - 0.5) * 0.08 * f]);
      rad.push(Math.max(rb * 0.7 * Math.pow(Math.max(0, 1 - Math.max(0, y) / H), 0.9), 0.006) * (1 + 0.8 * Math.exp(-Math.max(y, 0) / 0.2)));
    }
    tube(bark, pts, rad, lod ? 6 : 11, { kind: 0, sway: (p) => [sway(p[1]), 0], ao: (p) => 0.3 + 0.55 * sstep(-0.1, 1.4, p[1]), h01: (p) => p[1] / H, lump: (i, k) => (i < 2 ? 1 + 0.3 * Math.pow(Math.max(0, Math.sin(k * 1.9 + seed)), 2) : 1) });
    if (!lod) roots(bark, R, rb * 0.75, 5, { kind: 0 });
    const trunkAt = (y) => {
      const f = clamp((y + 0.35) / (H + 0.3), 0, 1) * N, i = Math.min(N - 1, Math.floor(f)), k = f - i;
      return [lerp(pts[i][0], pts[i + 1][0], k), y, lerp(pts[i][2], pts[i + 1][2], k)];
    };
    const y0 = H * (0.05 + R() * 0.08), Lmax = H * (0.168 + R() * 0.056), taper = 0.84 + 0.2 * R();
    const lightSide = R() * TAU, skew = 0.05 + 0.13 * R();
    const above = (y) => clamp((H - y) / (H - y0), 0, 1), reach = (y) => Lmax * Math.pow(above(y), taper);
    const crownAo = (p) => (0.26 + 0.74 * sstep(0.12, 0.92, Math.hypot(p[0], p[2]) / (reach(p[1]) + 0.12))) * (1 - 0.24 * above(p[1]));

    const bough = (y, az, L, weak) => {
      const up = 1 - above(y), root = trunkAt(y), el = lerp(-0.2, 0.9, Math.pow(up, 1.6)) + (R() - 0.5) * 0.26;
      const d = dirOf(az, el), out = [Math.cos(az), 0, Math.sin(az)], across = [-Math.sin(az), 0, Math.cos(az)];
      const sag = 0.1 * L * L * (1 - up) * (0.7 + 0.6 * R()), lift = L * (0.07 + 0.15 * R());
      const mid = [root[0] + d[0] * L * 0.55, root[1] + d[1] * L * 0.55 - sag, root[2] + d[2] * L * 0.55];
      const tip = [root[0] + d[0] * L, root[1] + d[1] * L - sag + lift, root[2] + d[2] * L];
      const on = (s) => bez(root, mid, tip, s), along = (s) => v3.norm(v3.sub(on(Math.min(1, s + 0.08)), on(Math.max(0, s - 0.08))));
      const flat = L * Math.cos(el) + 1e-3, thick = 0.09 + 0.13 * L;
      const over = (p) => clamp((p[1] - on(clamp(Math.hypot(p[0] - root[0], p[2] - root[2]) / flat, 0, 1))[1]) / thick, -1, 1);
      const nrm = (p) => {
        const h = over(p), lat = clamp(((p[0] - root[0]) * across[0] + (p[2] - root[2]) * across[2]) / (0.34 * L + 0.1), -1, 1);
        return v3.norm([out[0] * 0.62 + across[0] * lat * 0.5, 0.5 + 0.46 * h, out[2] * 0.62 + across[2] * lat * 0.5]);
      };
      const ao = (p) => crownAo(p) * (0.76 + 0.24 * over(p)), phase = R() * TAU, bs = (s) => s * s * L * 0.035;
      const tone = R(), rnd = () => clamp(tone * 0.62 + R() * 0.38, 0, 1);
      const opt = { layer: S, nrm, ao, phase, flutter: 0.45, crown: 0.62 };
      if (!lod && L > 0.7) tube(bark, [root, on(0.36), on(0.7)], [0.017 * L, 0.01 * L, 0.0035], 4, { kind: 0, uRep: 1, phase, sway: (p, i) => [sway(p[1]), bs(i * 0.35)], ao: () => 0.5 });
      const n = L < 0.2 ? 0 : lod ? Math.max(2, Math.round(L / 0.42)) : Math.max(2, Math.round(L / 0.17));
      const flip = R() < 0.5 ? 1 : 0;
      for (let k = 0; k < n; k++) {
        const s = 0.04 + 0.88 * (k + 0.2 + 0.6 * R()) / n, T = along(s), side = (k + flip) & 1 ? 1 : -1;
        const ang = lerp(1.02, 0.55, s) + (R() - 0.5) * 0.36, c = Math.cos(ang), q = Math.sin(ang) * side;
        const len = Math.min(0.84, 0.1 + L * 0.46) * (0.34 + 0.66 * Math.pow(1 - s, 0.7)) * (0.72 + 0.56 * R()) * (lod ? 1.3 : 1);
        const U = v3.scale(v3.norm([T[0] * c + across[0] * q, T[1] * c - 0.05 - 0.16 * (1 - up) * R(), T[2] * c + across[2] * q]), len);
        const W = rotAxis(v3.norm(v3.cross(U, [0, 1, 0])), v3.norm(U), (R() - 0.5) * (lod ? 0.9 : 1.0 + 1.7 * s));
        card(leaf, on(s), U, v3.scale(W, len * (lod ? 0.66 : 0.52)), { ...opt, sway: (p) => [sway(p[1]), bs(s)], rnd: rnd(), droop: len * (0.05 + 0.24 * (1 - up) * R()) });
      }
      const m = L < 0.42 ? 0 : lod ? 1 : Math.round(L / 0.3);
      for (let k = 0; k < m; k++) {
        const s = 0.12 + 0.76 * (k + 0.15 + 0.7 * R()) / m, T = along(s);
        const h = (0.13 + 0.2 * R()) * (0.55 + 0.55 * L) * (1 - 0.55 * up) * (1 - 0.45 * s) * (lod ? 1.7 : 1);
        const W = rotY(T, (R() - 0.5) * 2.0), U = [T[0] * h * 0.3, -h, T[2] * h * 0.3];
        card(leaf, on(s), U, v3.scale(v3.norm([W[0], 0, W[2]]), h * 0.8), { ...opt, sway: (p) => [sway(p[1]), bs(s)], flutter: 0.6, rnd: rnd() * 0.7, crown: 0.75 });
      }
      if (L > 0.5 && !weak) {
        const h = Math.min(0.75, 0.2 + 0.26 * L) * (lod ? 1.2 : 1), c = on(0.12 + 0.2 * R());
        card(leaf, [c[0], c[1] + h * 0.3, c[2]], [d[0] * h * 0.45, -h * 0.7, d[2] * h * 0.45], v3.scale(across, h * 0.66), { ...opt, ao: (p) => crownAo(p) * 0.66, sway: (p) => [sway(p[1]), bs(0.2)], flutter: 0.2, rnd: rnd() * 0.6, crown: 0.85 });
      }
      const T = along(0.97), len = Math.min(0.52, 0.1 + 0.34 * L) * (0.8 + 0.4 * R()) * (lod ? 1.25 : 1);
      card(leaf, on(L < 0.2 ? 0.25 : 0.84), v3.scale(T, len), v3.scale(rotAxis(across, T, (R() - 0.5) * 0.8), len * 0.5), { ...opt, sway: (p) => [sway(p[1]), bs(1)], flutter: 0.7, rnd: rnd() * 0.7 + 0.3, crown: 0.55, droop: len * 0.08 * R() });
      if (!lod && L > 0.22) {
        const l2 = len * (0.72 + 0.3 * Rt());
        card(leaf, on(0.8), v3.scale(T, l2), v3.scale(rotAxis(across, T, 1.35 + 0.5 * Rt()), l2 * 0.46), { ...opt, sway: (p) => [sway(p[1]), bs(1)], flutter: 0.7, rnd: tone * 0.5 + 0.3 * Rt(), crown: 0.55, droop: l2 * 0.16 * Rt() });
      }
    };

    let y = H - 0.36 - 0.12 * R(), turn = R() * TAU;
    while (y > y0) {
      const w = above(y), nB = Math.round(4.2 + 1.1 * w + R() * 0.8), year = 0.84 + 0.3 * R();
      const gap = (lod ? 1.5 : 1) * lerp(0.36, 0.31, w) * (0.72 + 0.56 * R()), skirt = 0.6 + 0.4 * sstep(0, 0.1, 1 - w);
      turn += 0.9 + R();
      for (let j = 0; j < nB; j++) {
        const az = turn + (j / nB) * TAU + (R() - 0.5) * 0.6, u = R(), v = R();
        if (v < 0.07 && w > 0.1) continue;
        const L = 0.05 + reach(y) * skirt * year * (0.72 + 0.46 * u) * (1 + skew * Math.cos(az - lightSide)) * (v > 0.95 ? 1.2 : 1);
        bough(y + (R() - 0.5) * 0.12, az, L, false);
      }
      if (w < 0.86) for (let j = 0; j < (lod ? 2 : 5); j++) {
        const a = R() * TAU, h = (0.2 + 0.16 * R()) * (0.6 + 0.9 * w) * (lod ? 1.5 : 1), c = trunkAt(y - gap * R()), U = v3.scale(dirOf(a, 0.5 + 0.5 * R()), h);
        const off = Math.min(0.06, 0.3 * reach(y));
        card(leaf, [c[0] + Math.cos(a) * off, c[1] - 0.3 * h, c[2] + Math.sin(a) * off], U, v3.scale([-Math.sin(a), 0, Math.cos(a)], h * 0.62), { layer: S, nrm: (p) => v3.norm([Math.cos(a), 0.5, Math.sin(a)]), ao: (p) => 0.3 + 0.7 * crownAo(p) * (1 - 0.5 * w), sway: (p) => [sway(p[1]), 0.004], phase: a, flutter: 0.2, rnd: R() * 0.6, crown: 0.7 });
      }
      if (!lod) for (let j = 0; j < 3; j++) bough(y - gap * (0.25 + 0.5 * R()), R() * TAU, 0.04 + reach(y) * (0.28 + 0.36 * R()), true);
      y -= gap;
    }
    const base = trunkAt(H - 0.46), nTop = (p) => v3.norm([p[0] - base[0], 0.05, p[2] - base[2]]);
    for (let k = 0; k < 2; k++) card(leaf, base, [0, 0.5, 0], k ? [0, 0, 0.085] : [0.085, 0, 0], { layer: S, nrm: nTop, ao: () => 1, sway: swayTop, phase: k * 2.0, flutter: 0.3, rnd: 0.7, crown: 0.5, uv: [0.1, 0.37, 1, 0.63] });
    return { bark, leaf, height: H, trunk: rb };
  }

  function clump(leaf, R, c, rx, ry, count, size, layer, o) {
    for (let i = 0; i < count; i++) {
      const u = R() * 2 - 0.6, a = R() * TAU, s = Math.sqrt(Math.max(0, 1 - clamp(u, -1, 1) ** 2));
      const d = v3.norm([Math.cos(a) * s, clamp(u, -0.6, 1), Math.sin(a) * s]);
      const p = [c[0] + d[0] * rx * (0.35 + 0.55 * R()), c[1] + d[1] * ry * (0.35 + 0.55 * R()), c[2] + d[2] * rx * (0.35 + 0.55 * R())];
      const U0 = v3.norm([d[0] + (R() - 0.5) * 0.9, d[1] * 0.6 + 0.25 + (R() - 0.5) * 0.7, d[2] + (R() - 0.5) * 0.9]);
      const len = size * (0.75 + 0.55 * R());
      const W = v3.scale(rotAxis(anyPerp(U0), U0, R() * TAU), len * 0.85);
      card(leaf, v3.sub(p, v3.scale(U0, len * 0.35)), v3.scale(U0, len), W, {
        layer, nrm: (q) => v3.norm([q[0] - c[0], (q[1] - c[1]) * 1.3 + ry * 0.45, q[2] - c[2]]),
        ao: (q) => 0.38 + 0.62 * sstep(-0.9, 0.8, (q[1] - c[1]) / ry + Math.hypot(q[0] - c[0], q[2] - c[2]) / rx * 0.5),
        sway: o.sway, phase: o.phase + R(), flutter: 0.5, rnd: R(), crown: 0.55,
      });
    }
  }

  function buildPine(seed, lod) {
    const R = FX.rng(seed), H = 9 + R() * 4, rb = H * 0.019;
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE), sway = treeSway(H);
    const la = R() * TAU, lean = 0.25 + R() * 0.55;
    const axis = (f) => [Math.cos(la) * lean * f * f + Math.sin(f * 4.3 + seed) * 0.12 * f, -0.35 + (H * 0.92 + 0.35) * f, Math.sin(la) * lean * f * f + Math.cos(f * 3.1 + seed) * 0.12 * f];
    const N = lod ? 7 : 13, pts = [], rad = [];
    for (let i = 0; i <= N; i++) { const f = i / N; pts.push(axis(f)); rad.push(rb * (1 - 0.72 * f) * (1 + 0.65 * Math.exp(-Math.max(0, pts[i][1]) / 0.22))); }
    tube(bark, pts, rad, lod ? 6 : 11, { kind: 1, sway: (p) => [sway(p[1]), 0], ao: (p) => 0.35 + 0.6 * sstep(-0.1, 1.4, p[1]), h01: (p) => p[1] / H });
    if (!lod) roots(bark, R, rb, 4, { kind: 1 });
    for (let k = 0; k < (lod ? 0 : 5); k++) {
      const f = 0.2 + R() * 0.32, a = R() * TAU, p = axis(f), d = dirOf(a, -0.1 + R() * 0.4), L = 0.15 + R() * 0.45;
      tube(bark, [p, v3.add(p, v3.scale(d, L * 0.5)), v3.add(p, v3.scale(d, L))], [rb * 0.22, rb * 0.13, 0.012], 4, { kind: 3, uRep: 1, sway: (q) => [sway(q[1]), 0], ao: () => 0.6 });
    }
    const nB = 13 + Math.floor(R() * 4);
    const Rx = FX.rng(seed * 53 + 11);
    const puff = (c, rx, ry, count, size, o) => {
      if (lod) return clump(leaf, R, c, rx, ry, count, size * 1.05, LAYER.pine, o);
      clump(leaf, R, c, rx, ry, Math.round(count * 1.6), size * 0.8, LAYER.pine, o);
      clump(leaf, Rx, c, rx, ry, Math.round(count * 0.9), size * 0.82, LAYER.pine, o);
    };
    let az = R() * TAU;
    for (let k = 0; k < nB; k++) {
      const f = 0.5 + 0.48 * (k + R() * 0.8) / nB;
      az += 2.39996 + (R() - 0.5) * 0.8;
      const rel = (f - 0.5) / 0.5;
      const L = (0.9 + 2.5 * R() * R() + 0.5 * R()) * (1 - 0.5 * rel) * (H / 11);
      const p0 = axis(f), d0 = dirOf(az, 0.05 + 0.55 * rel + (R() - 0.5) * 0.3);
      const p1 = v3.add(p0, v3.scale(d0, L * 0.45));
      const d1 = dirOf(az + (R() - 0.5) * 1.1, 0.15 + 0.5 * rel + (R() - 0.3) * 0.5);
      const p2 = v3.add(p1, v3.scale(d1, L * 0.33));
      const d2 = dirOf(az + (R() - 0.5) * 0.9, 0.35 + 0.5 * R());
      const p3 = v3.add(p2, v3.scale(d2, L * 0.25));
      const phase = R() * TAU, bs = [0, 0.02 * L, 0.05 * L, 0.08 * L];
      const r = rb * 0.34 * (1 - 0.4 * rel);
      tube(bark, [p0, p1, p2, p3], [r, r * 0.68, r * 0.42, r * 0.18], lod ? 4 : 6, { kind: 1, uRep: 1, phase, sway: (q, i) => [sway(q[1]), bs[i] * 0.5], ao: () => 0.6, h01: () => 0.8 });
      const o = { sway: (q) => [sway(q[1]), 0.05 * L], phase };
      const wide = (0.55 + 0.5 * R()) * (H / 11) * (0.75 + 0.25 * Math.min(1.4, L));
      puff([p3[0], p3[1] + 0.1, p3[2]], wide, 0.2 + 0.14 * R(), lod ? 11 : 28, lod ? 0.95 : 0.6, o);
      const side = v3.norm([-d1[2], 0, d1[0]]), off = (R() < 0.5 ? -1 : 1) * (0.25 + 0.4 * R());
      if (L > 0.9) puff(v3.add(p2, [side[0] * off, 0.08 + 0.3 * R(), side[2] * off]), 0.42 + 0.24 * R(), 0.2 + 0.08 * R(), lod ? 6 : 16, lod ? 0.85 : 0.54, o);
      if (!lod && R() < 0.4) puff(v3.add(p1, [side[0] * -off, -0.05 + 0.3 * R(), side[2] * -off]), 0.3, 0.16, 7, 0.48, o);
      if (!lod && L > 1.3) {
        for (const [a, b] of [[p1, p2], [p2, p3]]) {
          const q = v3.lerp(a, b, 0.15 + 0.5 * Rx());
          clump(leaf, Rx, [q[0], q[1] + 0.12, q[2]], 0.27, 0.14, 7, 0.4, LAYER.pine, o);
        }
      }
    }
    const top = axis(1), crownSway = { sway: (q) => [sway(q[1]), 0.03], phase: R() * TAU };
    puff([top[0] + (R() - 0.5) * 0.5, top[1] + 0.05, top[2] + (R() - 0.5) * 0.5], 0.7, 0.34, lod ? 8 : 20, lod ? 0.9 : 0.58, crownSway);
    puff([top[0], top[1] + 0.48, top[2]], 0.42, 0.34, lod ? 6 : 12, lod ? 0.8 : 0.52, crownSway);
    if (!lod) for (let k = 0; k < 11; k++) {
      const f = 0.58 + 0.4 * (k + Rx()) / 11, a = Rx() * TAU, q = axis(f), out = 0.15 + 0.4 * Rx();
      clump(leaf, Rx, [q[0] + Math.cos(a) * out, q[1] + 0.2 * (Rx() - 0.3), q[2] + Math.sin(a) * out], 0.4, 0.2, 14, 0.44, LAYER.pine,
        { sway: (s) => [sway(s[1]), 0.03], phase: Rx() * TAU });
    }
    return { bark, leaf, height: H, trunk: rb };
  }

  function buildBroadleaf(seed, lod, cfg) {
    const R = FX.rng(seed), H = cfg.height[0] + R() * (cfg.height[1] - cfg.height[0]), rb = cfg.radius * (0.85 + R() * 0.35);
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE), sway = treeSway(H);
    const trunkH = H * cfg.trunk * (0.85 + R() * 0.3);
    const clusters = [];
    const grow = (origin, dir, len, rad, depth, phase, swayBase) => {
      const pts = [origin], radii = [rad];
      let p = origin, d = dir;
      const steps = lod ? 2 : 4;
      for (let i = 1; i <= steps; i++) {
        d = v3.norm([d[0] + (R() - 0.5) * cfg.gnarl, d[1] + (R() - 0.5) * cfg.gnarl * 0.6 + cfg.up, d[2] + (R() - 0.5) * cfg.gnarl]);
        p = v3.add(p, v3.scale(d, len / steps));
        pts.push(p);
        radii.push(rad * (1 - 0.42 * (i / steps)));
      }
      const bsway = (i) => swayBase + (i / steps) * len * 0.016 * depth;
      if (!lod || depth < 2) tube(bark, pts, radii, depth === 0 ? (lod ? 7 : 12) : depth === 1 ? (lod ? 5 : 7) : 4, { kind: cfg.bark, phase, uRep: depth === 0 ? Math.max(1, Math.round(TAU * rad)) : 1, sway: (q, i) => [sway(q[1]), bsway(i) * 0.6], ao: (q) => (depth === 0 ? 0.35 + 0.55 * sstep(-0.1, 1.2, q[1]) : 0.55), h01: (q) => q[1] / H });
      const at = (s) => { const x = s * steps, i = Math.min(steps - 1, Math.floor(x)); return v3.lerp(pts[i], pts[i + 1], x - i); };
      if (depth < cfg.depth) {
        const n = cfg.split[depth] + (R() < 0.45 ? 1 : 0);
        let a = R() * TAU;
        for (let k = 0; k < n; k++) {
          const s = k === 0 ? 1 : 0.42 + 0.55 * R();
          a += 2.39996 + (R() - 0.5) * 0.7;
          const side = anyPerp(d);
          const axis = rotAxis(side, d, a);
          const spread = cfg.spread * (0.65 + 0.6 * R()) * (k === 0 ? 0.55 : 1);
          let cd = v3.norm(rotAxis(d, axis, spread));
          cd = v3.norm([cd[0], cd[1] + cfg.lift, cd[2]]);
          grow(at(s), cd, len * (0.66 + 0.18 * R()), rad * (1 - 0.42 * s) * (k === 0 ? 0.85 : 0.68), depth + 1, phase + R(), bsway(Math.round(s * steps)));
        }
      }
      if (depth >= cfg.depth - 1 || (cfg.fill && depth === cfg.depth - 2)) {
        const n = depth === cfg.depth ? 3 : 1;
        for (let k = 0; k < n; k++) clusters.push({ p: at(depth === cfg.depth ? 0.45 + 0.55 * (k / (n - 1 || 1)) : 0.85), sway: bsway(steps), phase: phase + k });
      }
    };
    const base = [0, -0.35, 0], mid = [(R() - 0.5) * 0.2, trunkH * 0.5, (R() - 0.5) * 0.2], crownBase = [(R() - 0.5) * 0.35, trunkH, (R() - 0.5) * 0.35];
    tube(bark, [base, [0, 0.12, 0], mid, crownBase], [rb * 1.75, rb * 1.18, rb * 0.95, rb * 0.85], lod ? 7 : 12, { kind: cfg.bark, sway: (p) => [sway(p[1]), 0], ao: (p) => 0.3 + 0.6 * sstep(-0.1, 1.1, p[1]), h01: (p) => p[1] / H, lump: (i, k) => (i < 2 ? 1 + 0.28 * Math.pow(Math.max(0, Math.sin(k * 1.7 + seed)), 2) : 1 + 0.07 * Math.sin(k * 3.1 + i)) });
    if (!lod) roots(bark, R, rb, 5, { kind: cfg.bark });
    let a = R() * TAU;
    for (let k = 0; k < cfg.limbs; k++) {
      a += TAU / cfg.limbs + (R() - 0.5) * 0.6;
      const el = k === 0 ? 1.35 : cfg.limbEl[0] + R() * (cfg.limbEl[1] - cfg.limbEl[0]);
      grow(v3.lerp(mid, crownBase, 0.4 + 0.6 * R()), dirOf(a, el), (H - trunkH) * cfg.limbLen * (0.85 + 0.3 * R()), rb * (k === 0 ? 0.72 : 0.55), 1, R() * TAU, 0.01);
    }
    let cx = 0, cy = 0, cz = 0;
    for (const c of clusters) { cx += c.p[0]; cy += c.p[1]; cz += c.p[2]; }
    cx /= clusters.length; cy /= clusters.length; cz /= clusters.length;
    let ext = 1, extY = 1;
    for (const c of clusters) { ext = Math.max(ext, Math.hypot(c.p[0] - cx, c.p[2] - cz)); extY = Math.max(extY, Math.abs(c.p[1] - cy)); }
    const nrm = (p) => v3.norm([(p[0] - cx) / ext, (p[1] - cy) / extY + 0.3, (p[2] - cz) / ext]);
    const ao = (p) => 0.26 + 0.74 * sstep(0.35, 1.05, Math.hypot((p[0] - cx) / (ext + 0.4), (p[1] - cy + 0.25 * extY) / (extY + 0.4), (p[2] - cz) / (ext + 0.4)));
    const per = lod ? cfg.cards[1] : cfg.cards[0], size = cfg.size * (lod ? 1.75 : 1);
    for (const c of clusters) {
      const nrmC = (p) => v3.norm(v3.lerp(nrm(p), v3.norm([p[0] - c.p[0], p[1] - c.p[1] + 0.15, p[2] - c.p[2]]), 0.55));
      const aoC = (p) => ao(p) * (0.45 + 0.55 * sstep(-0.6, 0.6, (p[1] - c.p[1]) / cfg.cluster));
      for (let k = 0; k < per; k++) {
        const u = R() * 2 - 1, t = R() * TAU, s = Math.sqrt(1 - u * u);
        const d = [Math.cos(t) * s, u * 0.8, Math.sin(t) * s];
        const p = v3.add(c.p, v3.scale(d, cfg.cluster * (0.25 + 0.75 * R())));
        const U0 = v3.norm([d[0] + (R() - 0.5), d[1] * 0.5 - cfg.hang + (R() - 0.5), d[2] + (R() - 0.5)]);
        const len = size * (0.75 + 0.5 * R());
        const W = v3.scale(rotAxis(anyPerp(U0), U0, (R() - 0.5) * 2.4), len * 0.9);
        card(leaf, v3.sub(p, v3.scale(U0, len * 0.45)), v3.scale(U0, len), W, { layer: cfg.layer, nrm: nrmC, ao: aoC, sway: (q) => [sway(q[1]), c.sway], phase: c.phase + R(), flutter: 1, rnd: R(), crown: 0.45 });
      }
    }
    return { bark, leaf, height: H, trunk: rb };
  }

  const OAK = { height: [7.5, 10], radius: 0.42, trunk: 0.3, limbs: 5, limbEl: [0.2, 0.95], limbLen: 0.43, depth: 3, split: [0, 2, 2], spread: 0.9, lift: 0.1, up: 0.05, gnarl: 0.45, bark: 0, layer: LAYER.oak, cards: [34, 14], size: 0.42, cluster: 0.85, hang: 0.1, fill: 1 };

  function buildPoplar(seed, lod) {
    const R = FX.rng(seed), H = 10.5 + R() * 3.5, rb = H * 0.022;
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE), sway = treeSway(H);
    const axis = (f) => [Math.sin(f * 4 + seed) * 0.1 * f, -0.3 + (H * 0.95 + 0.3) * f, Math.cos(f * 3 + seed) * 0.1 * f];
    const pts = [], rad = [], N = lod ? 6 : 10;
    for (let i = 0; i <= N; i++) { const f = i / N; pts.push(axis(f)); rad.push(Math.max(rb * (1 - 0.9 * f), 0.015) * (1 + 0.6 * Math.exp(-Math.max(0, pts[i][1]) / 0.2))); }
    tube(bark, pts, rad, lod ? 6 : 10, { kind: 0, sway: (p) => [sway(p[1]), 0], ao: (p) => 0.35 + 0.55 * sstep(-0.1, 1.2, p[1]), h01: (p) => p[1] / H });
    const Rc = (f) => H * 0.115 * Math.pow(Math.max(0, Math.sin(Math.PI * clamp(f * 0.86 + 0.09, 0, 1))), 0.6);
    const nrm = (p) => v3.norm([p[0], 0.25 * Math.hypot(p[0], p[2]) + 0.15, p[2]]);
    const ao = (p) => 0.45 + 0.55 * sstep(0.15, 1.0, Math.hypot(p[0], p[2]) / Rc(clamp(p[1] / H, 0.05, 0.95)));
    let az = R() * TAU;
    const nB = lod ? 30 : 64;
    for (let k = 0; k < nB; k++) {
      const f = 0.1 + 0.86 * (k + R() * 0.8) / nB;
      az += 2.39996 + (R() - 0.5) * 0.8;
      const r = Rc(f) * (0.75 + 0.45 * R()), p0 = axis(f);
      const p1 = v3.add(p0, [Math.cos(az) * r * 0.75, r * 0.75, Math.sin(az) * r * 0.75]);
      const p2 = v3.add(p1, [Math.cos(az) * r * 0.25, r * 0.8, Math.sin(az) * r * 0.25]);
      const phase = R() * TAU;
      if (!lod) tube(bark, [p0, bez(p0, p1, p2, 0.3), bez(p0, p1, p2, 0.55)], [rb * 0.17 * (1 - f * 0.6), rb * 0.1 * (1 - f * 0.6), 0.006], 4, { kind: 0, uRep: 1, phase, sway: (q, i) => [sway(q[1]), i * 0.01], ao: () => 0.6 });
      const hub = bez(p0, p1, p2, 0.65);
      const nrmC = (q) => v3.norm(v3.lerp(nrm(q), v3.norm([q[0] - hub[0], q[1] - hub[1] + 0.1, q[2] - hub[2]]), 0.55));
      const aoC = (q) => ao(q) * (0.4 + 0.6 * sstep(-0.55, 0.45, q[1] - hub[1]));
      for (let j = 0; j < (lod ? 10 : 24); j++) {
        const s = 0.2 + 0.8 * R();
        const c = bez(p0, p1, p2, s);
        const p = [c[0] + (R() - 0.5) * 0.55, c[1] + (R() - 0.5) * 0.6, c[2] + (R() - 0.5) * 0.55];
        const U0 = v3.norm([(R() - 0.5) * 0.9 + Math.cos(az) * 0.3, 0.5 + R(), (R() - 0.5) * 0.9 + Math.sin(az) * 0.3]);
        const len = (lod ? 0.72 : 0.5) * (0.75 + 0.5 * R());
        card(leaf, v3.sub(p, v3.scale(U0, len * 0.4)), v3.scale(U0, len), v3.scale(rotAxis(anyPerp(U0), U0, R() * TAU), len * 0.85), { layer: LAYER.poplar, nrm: nrmC, ao: aoC, sway: (q) => [sway(q[1]), 0.03 * s], phase: phase + j, flutter: 1.2, rnd: R(), crown: 0.45 });
      }
    }
    return { bark, leaf, height: H, trunk: rb };
  }

  function buildBirch(seed, lod) {
    const R = FX.rng(seed), H = 8 + R() * 3, rb = 0.11 + R() * 0.05;
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE), sway = treeSway(H);
    const la = R() * TAU, lean = 0.3 + R() * 0.6;
    const axis = (f) => [Math.cos(la) * lean * f * f + Math.sin(f * 5 + seed) * 0.07, -0.3 + (H + 0.3) * f, Math.sin(la) * lean * f * f + Math.cos(f * 4 + seed) * 0.07];
    const N = lod ? 7 : 12, pts = [], rad = [];
    for (let i = 0; i <= N; i++) { const f = i / N; pts.push(axis(f)); rad.push(Math.max(rb * (1 - 0.86 * f), 0.012) * (1 + 0.5 * Math.exp(-Math.max(0, pts[i][1]) / 0.18))); }
    tube(bark, pts, rad, lod ? 6 : 10, { kind: 2, sway: (p) => [sway(p[1]) * 1.3, 0], ao: (p) => 0.45 + 0.55 * sstep(-0.1, 1.0, p[1]), h01: (p) => p[1] / H });
    const nB = 20;
    let az = R() * TAU;
    const clusters = [];
    for (let k = 0; k < nB; k++) {
      const f = 0.34 + 0.64 * (k + R() * 0.7) / nB;
      az += 2.39996 + (R() - 0.5) * 0.6;
      const L = (0.7 + 1.5 * R()) * (1.15 - f * 0.7) * 1.5;
      const p0 = axis(f), p1 = v3.add(p0, v3.scale(dirOf(az, 0.75 + 0.3 * R()), L * 0.55));
      const p2 = v3.add(p1, v3.scale(dirOf(az + (R() - 0.5), 0.0 + 0.4 * R()), L * 0.45));
      const r = Math.max(0.008, rb * 0.34 * (1 - f));
      const phase = R() * TAU;
      tube(bark, [p0, p1, p2], [r, r * 0.6, 0.006], lod ? 3 : 4, { kind: f > 0.6 ? 0 : 2, uRep: 1, phase, sway: (q, i) => [sway(q[1]), i * 0.02 * L], ao: () => 0.7, h01: (q) => q[1] / H });
      for (const s of [0.55, 0.85, 1.0]) clusters.push({ p: bez(p0, p1, p2, s), phase: phase + s, sway: 0.05 * L * s });
    }
    clusters.push({ p: axis(1), phase: 0, sway: 0.03 });
    const cy = H * 0.66;
    const nrm = (p) => v3.norm([p[0] - Math.cos(la) * lean * 0.4, (p[1] - cy) * 0.55 + 0.3, p[2] - Math.sin(la) * lean * 0.4]);
    const ao = (p) => 0.45 + 0.55 * sstep(0.1, 1.5, Math.hypot(p[0], p[2]) + Math.max(0, p[1] - cy) * 0.5);
    for (const c of clusters) {
      const nrmC = (q) => v3.norm(v3.lerp(nrm(q), v3.norm([q[0] - c.p[0], q[1] - c.p[1] + 0.2, q[2] - c.p[2]]), 0.55));
      const aoC = (q) => ao(q) * (0.45 + 0.55 * sstep(-0.5, 0.35, q[1] - c.p[1]));
      for (let k = 0; k < (lod ? 3 : 10); k++) {
        const p = v3.add(c.p, [(R() - 0.5) * 0.6, (R() - 0.65) * 0.55, (R() - 0.5) * 0.6]);
        const U0 = v3.norm([(R() - 0.5) * 0.7, -1, (R() - 0.5) * 0.7]);
        const len = (lod ? 0.62 : 0.33) * (0.8 + 0.45 * R());
        card(leaf, v3.sub(p, v3.scale(U0, len * 0.3)), v3.scale(U0, len), v3.scale(rotAxis(anyPerp(U0), U0, R() * TAU), len * 0.85), { layer: LAYER.birch, nrm: nrmC, ao: aoC, sway: (q) => [sway(q[1]), c.sway], phase: c.phase + R(), flutter: 1.4, rnd: R(), crown: 0.45 });
      }
    }
    return { bark, leaf, height: H, trunk: rb };
  }

  function slab(m, R, base, across, up, out, w, th, h, taper, ao) {
    const at = (q, d) => { const x = q[0] * w * (1 - taper * q[1]); return [0, 1, 2].map((i) => base[i] + across[i] * x + up[i] * q[1] * h + out[i] * d); };
    const outline = [[-0.5, 0], [0.5, 0], [0.4 + 0.15 * R(), 0.4 + 0.25 * R()], [0.12 + 0.2 * R(), 1], [0.02, 0.6 + 0.2 * R()], [-0.2 - 0.15 * R(), 0.72 + 0.22 * R()], [-0.45, 0.3 + 0.2 * R()]];
    const vert = (q, d, n, a) => { const p = at(q, d); return m.vert([p[0], p[1], p[2], n[0], n[1], n[2], across[0], across[1], across[2], q[0] * w + base[2], q[1] * h, 0, 0, 0, a, 6, 0.3]); };
    const n2 = outline.length, back = v3.scale(out, -1);
    for (const [d, n] of [[th / 2, out], [-th / 2, back]]) {
      const mid = vert([0, 0.3], d, n, ao * 0.8);
      const ring = outline.map((q) => vert(q, d, n, ao * (0.62 + 0.42 * q[1])));
      for (let i = 0; i < n2; i++) m.tri(mid, ring[i], ring[(i + 1) % n2]);
    }
    for (let i = 1; i < n2; i++) {
      const a = outline[i], b = outline[(i + 1) % n2];
      const e = v3.add(v3.scale(across, (b[0] - a[0]) * w), v3.scale(up, (b[1] - a[1]) * h));
      const n = v3.norm(v3.cross(e, out));
      m.quad(vert(a, th / 2, n, ao), vert(b, th / 2, n, ao), vert(b, -th / 2, n, ao), vert(a, -th / 2, n, ao));
    }
  }

  function buildSnag(seed, lod, short) {
    const R = FX.rng(seed), H = short ? 0.3 + R() * 0.34 : 3.4 + R() * 3.8, rb = short ? 0.2 + R() * 0.09 : 0.2 + R() * 0.15;
    const taper = short ? 0.08 : 0.45, flare = short ? 0.38 : 0.85;
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE), sway = treeSway(Math.max(H, 3));
    const la = R() * TAU, lean = short ? 0.02 : 0.2 + R() * 0.7;
    const axis = (f) => [Math.cos(la) * lean * f * f + Math.sin(f * 6 + seed) * 0.1 * f, -0.3 + (H + 0.3) * f, Math.sin(la) * lean * f * f + Math.cos(f * 4.7 + seed * 2) * 0.1 * f];
    const N = short ? (lod ? 3 : 8) : lod ? 7 : 16, pts = [], rad = [];
    for (let i = 0; i <= N; i++) { const f = i / N; pts.push(axis(f)); rad.push(rb * (1 - taper * f) * (1 + flare * Math.exp(-Math.max(0, pts[i][1]) / (short ? 0.2 : 0.22)))); }
    const knots = Array.from({ length: 4 }, () => [R() * (N + 1), R(), 0.25 + 0.4 * R()]);
    const lumps = (i, k) => {
      const a = k / sides;
      let v = 1 + 0.07 * Math.sin(k * (TAU / sides) * 3 + i * 0.7 + seed) + 0.12 * (vn(i * 0.9, a * 9, seed + 2) - 0.5) + 0.07 * (vn(i * 2.1, a * 19, seed + 4) - 0.5);
      for (const [ki, ka, kh] of knots) { const du = Math.min(Math.abs(a - ka), 1 - Math.abs(a - ka)) * 6, dv = (i - ki) * (short ? 0.6 : 0.9); v += kh * (short ? 0.5 : 1) * Math.max(0, 1 - du * du - dv * dv); }
      if (i < 2) v += (short ? 0.16 : 0.34) * Math.pow(Math.max(0, Math.sin(k * (TAU / sides) * 4 + seed)), 2);
      return v;
    };
    const sides = short ? (lod ? 9 : 23) : lod ? 7 : 14;
    const shard = R() * TAU;
    const wood = short ? 0 : 3;
    const rings = tube(bark, pts, rad, sides, { kind: wood, uRep: short ? 3 : 0, vScale: short ? 2.6 : 1, sway: (p) => [short ? 0 : sway(p[1]) * 0.5, 0], ao: (p) => (short ? 0.62 + 0.38 * sstep(-0.05, 0.3, p[1]) : 0.45 + 0.55 * sstep(-0.1, 1.1, p[1])), h01: (p) => p[1] / (short ? 3 : H), lump: lumps });
    smoothTube(bark, rings);
    const top = pts[N];
    const vertOf = (i) => bark.v.slice(i * BARK_STRIDE, i * BARK_STRIDE + BARK_STRIDE);
    if (short) {
      const lift = [], inset = [], torn = [];
      const hinge = 0.16 + 0.22 * R();
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * TAU;
        const t = sstep(-0.35, 0.85, Math.cos(a - shard) + (vn(k * 0.7, seed, 5) - 0.5) * 0.5);
        torn.push(t);
        lift.push(0.012 + 0.04 * R() * R() + t * hinge * (0.55 + 0.75 * vn(k * 0.45, seed + 1, 9)) + (k & 1 ? 0.045 * R() * t : 0));
        inset.push(0.02 + 0.08 * R());
      }
      const rim = rings[N].map((i, j) => {
        const k = j % sides, v = vertOf(i);
        v[0] = lerp(v[0], top[0], inset[k]); v[1] += lift[k]; v[2] = lerp(v[2], top[2], inset[k]);
        v[10] += lift[k]; v[14] = 1;
        return bark.vert(v);
      });
      for (let k = 0; k < sides; k++) bark.quad(rings[N][k], rings[N][k + 1], rim[k + 1], rim[k]);
      const lattice = Array.from({ length: 1024 }, () => R());
      const vn2 = (x, z) => {
        const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
        const at = (a, b) => lattice[((a & 31) << 5) | (b & 31)];
        return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), w);
      };
      const edge = rim.slice(0, sides).map((r) => vertOf(r).slice(0, 3));
      const na = sides * (lod ? 1 : 3), nr = lod ? 2 : 7, C = [top[0] - Math.cos(shard) * rb * 0.2, top[1] - 0.14, top[2] - Math.sin(shard) * rb * 0.2];
      const pos = [], shade = [], tris = [];
      for (let j = 0; j <= nr; j++) {
        for (let i = 0; i < na; i++) {
          const u = (i / na) * sides, k = Math.floor(u), B = v3.lerp(edge[k % sides], edge[(k + 1) % sides], u - k);
          const t = j / (nr + 0.6), q = v3.lerp(B, C, t);
          const open = Math.sin(Math.min(1, t * 2.4) * Math.PI / 2);
          const ridge = Math.pow(1 - Math.abs(2 * vn2(q[0] * 27 + vn2(q[2] * 7, q[0] * 7), q[2] * 5) - 1), 2);
          const lump = (vn2(q[0] * 9 + 7, q[2] * 9) - 0.5) * 0.12 + (vn2(q[0] * 23, q[2] * 23 + 3) - 0.5) * 0.045;
          const d = open * (ridge * 0.07 + lump - 0.03 + (R() - 0.5) * 0.045);
          const bundle = open * ((vn2(u * 1.9, seed * 3 + t * 1.5) - 0.5) * 0.3 + (vn2(u * 4.7, t * 4) - 0.5) * 0.14);
          pos.push([lerp(q[0], top[0], bundle), lerp(B[1], C[1], Math.pow(t, 0.42)) + d, lerp(q[2], top[2], bundle)]);
          shade.push(clamp(1 - 0.35 * t + d * 2.5, 0.5, 1));
        }
      }
      pos.push(C); shade.push(0.55);
      for (let i = 0; i < na; i++) {
        const i1 = (i + 1) % na;
        for (let j = 0; j < nr; j++) {
          const a = j * na + i, b = j * na + i1, c = (j + 1) * na + i1, e = (j + 1) * na + i;
          tris.push([a, b, c], [a, c, e]);
        }
        tris.push([nr * na + i, nr * na + i1, pos.length - 1]);
      }
      const nrm = pos.map(() => [0, 0, 0]);
      for (const [a, b, c] of tris) {
        let n = v3.cross(v3.sub(pos[b], pos[a]), v3.sub(pos[c], pos[a]));
        if (n[1] < 0) n = v3.scale(n, -1);
        for (const v of [a, b, c]) for (let k = 0; k < 3; k++) nrm[v][k] += n[k];
      }
      const heart = pos.map((p, i) => { const n = v3.norm(nrm[i]); return bark.vert([p[0], p[1], p[2], n[0], n[1], n[2], 1, 0, 0, p[0] - top[0], (p[2] - top[2]) * 0.6 + (p[1] - top[1]) * 0.35, 0, 0, 0, shade[i], 7, 0.25]); });
      for (const [a, b, c] of tris) bark.tri(heart[a], heart[b], heart[c]);
      for (let i = 0, n = lod ? 0 : 90; i < n; i++) {
        const j = Math.floor(R() * nr), k = Math.floor(R() * na), p = pos[j * na + k];
        const a = shard + (R() - 0.5) * 0.9, out = [Math.cos(a), 0, Math.sin(a)], across = [-out[2], 0, out[0]];
        slab(bark, R, [p[0], p[1] - 0.012, p[2]], across, v3.norm([(R() - 0.5) * 0.5, 1, (R() - 0.5) * 0.5]), out, 0.018 + 0.028 * R(), 0.005, 0.022 + 0.07 * R() * R(), 0.6, 0.75);
      }
      for (let i = 0, n = lod ? 10 : 46; i < n; i++) {
        const onArc = i < n * 0.65;
        const a = onArc ? shard + (R() - 0.5) * 2.6 : R() * TAU;
        const k = ((Math.round((a / TAU) * sides) % sides) + sides) % sides;
        const v = vertOf(rim[k]), inward = R() * (onArc ? 0.14 : 0.3), t = torn[k];
        const base = [lerp(v[0], top[0], inward), v[1] - 0.05 - inward * 0.12 - 0.04 * t, lerp(v[2], top[2], inward)];
        const out = v3.norm([v[0] - top[0] + (R() - 0.5) * 0.2, 0, v[2] - top[2] + (R() - 0.5) * 0.2]);
        const across = [-out[2], 0, out[0]];
        const h = 0.05 + 0.045 * R() + t * t * (0.05 + 0.13 * R() * R());
        const ln = (R() - 0.55) * 0.35;
        slab(bark, R, base, across, v3.norm([out[0] * ln, 1, out[2] * ln]), out, 0.035 + 0.05 * R(), 0.007 + 0.008 * R(), h, 0.55 + 0.3 * R(), 0.95);
      }
    } else {
      for (let k = 0; k < sides; k++) {
        const a = rings[N][k], b = rings[N][k + 1];
        const m = v3.lerp(vertOf(a), vertOf(b), 0.5);
        const hgt = 0.5 * Math.pow(R(), 1.6) * (k % 4 === 0 ? 2.2 : 1);
        const tip = [lerp(m[0], top[0], 0.25 + 0.3 * R()), m[1] + hgt, lerp(m[2], top[2], 0.25 + 0.3 * R())];
        const out = v3.norm([m[0] - top[0], 0.2, m[2] - top[2]]);
        const t = bark.vert([...tip, ...out, ...anyPerp(out), k / sides, H + hgt, sway(H) * 0.5, 0, 0, 0.85, wood, 1]);
        bark.tri(a, b, t);
        const c = bark.vert([top[0], top[1] - 0.04, top[2], 0, 1, 0, 1, 0, 0, 0, 0, sway(H) * 0.5, 0, 0, 0.3, 3, 1]);
        bark.tri(b, a, c);
        bark.tri(a, t, c);
        bark.tri(t, b, c);
      }
    }
    roots(bark, R, rb, short ? 5 : 4, { kind: wood });
    if (!short) {
      const nL = 4 + Math.floor(R() * 3);
      let az = R() * TAU;
      const snapped = (tip, from, r) => {
        const d = v3.norm(v3.sub(tip, from)), s1 = anyPerp(d), s2 = v3.cross(d, s1);
        for (let i = 0; i < (lod ? 0 : 5); i++) {
          const a = i * 1.257 + R(), o = v3.add(v3.scale(s1, Math.cos(a)), v3.scale(s2, Math.sin(a)));
          slab(bark, R, v3.add(tip, v3.scale(o, r * 0.55)), v3.cross(d, o), d, o, r * 0.9, r * 0.22, r * (0.8 + 2.4 * R() * R()), 0.75, 0.9);
        }
      };
      for (let k = 0; k < nL; k++) {
        const f = 0.3 + 0.62 * (k + 0.2 + 0.7 * R()) / nL;
        az += 2.39996 + (R() - 0.5) * 0.9;
        const L = (0.55 + 1.7 * R() * R() + 0.35) * (1.1 - 0.4 * f);
        const p0 = axis(f), el = 0.5 + 0.7 * R();
        const p1 = v3.add(p0, v3.scale(dirOf(az, el), L * 0.42));
        const p2 = v3.add(p1, v3.scale(dirOf(az + (R() - 0.5) * 1.8, el + (R() - 0.4) * 1.3), L * 0.34));
        const p3 = v3.add(p2, v3.scale(dirOf(az + (R() - 0.5) * 2.2, el + (R() - 0.2) * 1.2), L * 0.22));
        const r = rb * (0.34 + 0.24 * R()) * (1 - 0.35 * f), endR = r * 0.36;
        const limbOpt = { kind: 3, uRep: 1, sway: (q) => [sway(q[1]) * 0.5, 0], ao: () => 0.8, h01: (q) => q[1] / H, lump: (i, j) => 1 + 0.2 * Math.sin(j * 3.1 + i * 2.3 + k) };
        tube(bark, [p0, v3.lerp(p0, p1, 0.18), p1, p2, p3], [r * 1.6, r * 0.95, r * 0.7, r * 0.52, endR], lod ? 4 : 7, limbOpt);
        snapped(p3, p2, endR);
        const twigs = lod ? 1 : 2 + Math.floor(R() * 2);
        for (let j = 0; j < twigs; j++) {
          const q0 = j === 0 ? v3.lerp(p0, p1, 0.5 + 0.5 * R()) : v3.lerp(p1, p2, R());
          const side = az + (j & 1 ? 1 : -1) * (0.7 + 0.8 * R()), l = L * (0.2 + 0.2 * R());
          const q1 = v3.add(q0, v3.scale(dirOf(side, el + (R() - 0.3) * 0.8), l * 0.55));
          const q2 = v3.add(q1, v3.scale(dirOf(side + (R() - 0.5) * 1.6, el + (R() - 0.2) * 1.1), l * 0.45));
          tube(bark, [q0, q1, q2], [r * 0.34, r * 0.22, r * 0.1], 4, limbOpt);
        }
      }
    }
    return { bark, leaf, height: H + 0.6, trunk: rb };
  }

  function buildLog(seed, lod) {
    const R = FX.rng(seed), L = 2.4 + R() * 2.6, r = 0.17 + R() * 0.14;
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE);
    const N = lod ? 5 : 11, pts = [], rad = [];
    for (let i = 0; i <= N; i++) { const f = i / N; pts.push([(f - 0.5) * L, r * 0.68 + Math.sin(f * 3.4 + seed) * 0.07, Math.sin(f * 2.3 + seed * 3) * 0.2 + Math.sin(f * 7.1 + seed) * 0.04]); rad.push(r * (1.08 - 0.3 * f) * (i === 0 || i === N ? 0.9 : 1) * (0.93 + 0.14 * R())); }
    const sides = lod ? 7 : 13;
    const rings = tube(bark, pts, rad, sides, { kind: 4, ao: (p) => 0.25 + 0.75 * sstep(0.0, r * 1.5, p[1]), h01: () => 0.02, lump: (i, k) => 1 + 0.12 * Math.sin(k * 2.3 + i * 2.1 + seed) + 0.09 * Math.sin(k * 5.1 - i * 1.3) });
    smoothTube(bark, rings);
    for (const [end, s] of [[0, -1], [N, 1]]) {
      const c = pts[end];
      const torn = R() * TAU, nr = lod ? 2 : 6, na = lod ? sides : sides * 3, re = rad[end];
      const edge = rings[end].slice(0, sides).map((i) => [bark.v[i * BARK_STRIDE], bark.v[i * BARK_STRIDE + 1], bark.v[i * BARK_STRIDE + 2]]);
      const pos = [], shade = [], tris = [];
      for (let j = 0; j <= nr; j++) {
        for (let i = 0; i < na; i++) {
          const u = (i / na) * sides, k = Math.floor(u), B = v3.lerp(edge[k % sides], edge[(k + 1) % sides], u - k);
          const t = j / (nr + 0.7), q = v3.lerp(B, c, t);
          const open = Math.sin(Math.min(1, t * 3) * Math.PI / 2);
          const side = Math.max(0, Math.cos((i / na) * TAU - torn));
          const d = open * ((vn(q[1] * 14, q[2] * 14, seed) - 0.5) * 0.05 + (vn(q[1] * 55, q[2] * 55, seed + 1) - 0.5) * 0.035 + (R() - 0.5) * 0.014 + side * side * 0.04 * (1 - t));
          pos.push([q[0] + s * d, q[1], q[2]]);
          shade.push(clamp(0.95 - 0.2 * t + d * 2, 0.55, 1));
        }
      }
      pos.push([c[0] - s * 0.04, c[1], c[2]]); shade.push(0.6);
      for (let i = 0; i < na; i++) {
        const i1 = (i + 1) % na;
        for (let j = 0; j < nr; j++) {
          const a = j * na + i, b = j * na + i1, e = (j + 1) * na + i, d = (j + 1) * na + i1;
          tris.push([a, b, d], [a, d, e]);
        }
        tris.push([nr * na + i, nr * na + i1, pos.length - 1]);
      }
      const nrm = pos.map(() => [0, 0, 0]);
      for (const [a, b, d] of tris) {
        let n = v3.cross(v3.sub(pos[b], pos[a]), v3.sub(pos[d], pos[a]));
        if (n[0] * s < 0) n = v3.scale(n, -1);
        for (const v of [a, b, d]) for (let k = 0; k < 3; k++) nrm[v][k] += n[k];
      }
      const ids = pos.map((p, i) => { const n = v3.norm(nrm[i]); return bark.vert([p[0], p[1], p[2], n[0], n[1], n[2], 0, 0, 1, p[2] - c[2], p[1] - c[1], 0, 0, 0, shade[i], 5, re]); });
      for (const [a, b, d] of tris) bark.tri(ids[a], ids[b], ids[d]);
      for (let i = 0, n = lod ? 4 : 18; i < n; i++) {
        const a = i < 12 ? torn + (R() - 0.5) * 2.0 : R() * TAU;
        const radial = [0, Math.sin(a), Math.cos(a)], across = [0, Math.cos(a), -Math.sin(a)];
        const rr = re * (i < 12 ? 0.68 + 0.26 * R() : 0.2 + 0.7 * R());
        const base = [c[0] - s * 0.04, c[1] + radial[1] * rr, c[2] + radial[2] * rr];
        const h = i < 12 ? 0.05 + 0.17 * R() * R() : 0.012 + 0.028 * R();
        slab(bark, R, base, across, v3.norm([s, radial[1] * 0.08, radial[2] * 0.08]), radial, 0.016 + 0.034 * R(), 0.012 + 0.012 * R(), h, 0.85, 0.5);
      }
    }
    for (let k = 0; k < 3; k++) {
      const f = 0.14 + 0.26 * k + 0.2 * R(), i = Math.min(N, Math.round(f * N)), side = R() < 0.5 ? -1 : 1;
      const p0 = [pts[i][0], pts[i][1] + rad[i] * 0.15, pts[i][2] + side * rad[i] * 0.55];
      const d = v3.norm([(R() - 0.3) * 1.3, 0.15 + 0.55 * R(), side * (0.7 + 0.5 * R())]);
      const l = rad[i] * 0.6 + 0.05 + R() * 0.12;
      tube(bark, [p0, v3.add(p0, v3.scale(d, l * 0.55)), v3.add(p0, v3.scale([d[0] + (R() - 0.5) * 0.5, d[1], d[2]], l))], [r * 0.46, r * 0.3, r * 0.2], 6, { kind: 4, uRep: 1, ao: () => 0.8 });
    }
    return { bark, leaf, height: r * 2.2, trunk: r, low: true };
  }

  function buildJuniper(seed, lod) {
    const R = FX.rng(seed), H = 1.8 + R() * 1.4, rb = 0.085 + R() * 0.055;
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE), sway = treeSway(H * 2);
    const ns = 3 + Math.floor(R() * 2);
    let a = R() * TAU;
    for (let k = 0; k < ns; k++) {
      a += TAU / ns + (R() - 0.5);
      const h = H * (k === 0 ? 1 : 0.55 + 0.4 * R()), r = k === 0 ? 0.16 : 0.34;
      const p0 = [0, -0.2, 0], p1 = [Math.cos(a) * h * r * 0.6, h * 0.3, Math.sin(a) * h * r * 0.6];
      const p2 = [Math.cos(a + 0.7) * h * r, h * 0.56, Math.sin(a + 0.7) * h * r], p3 = [Math.cos(a + 0.4) * h * r * 1.25, h * 0.84, Math.sin(a + 0.4) * h * r * 1.25];
      const NJ = lod ? 4 : 14, jp = [], jr = [];
      for (let i = 0; i <= NJ; i++) {
        const f = i / NJ, u = 1 - f;
        const q = [0, 1, 2].map((c) => u * u * u * p0[c] + 3 * u * u * f * p1[c] + 3 * u * f * f * p2[c] + f * f * f * p3[c]);
        const kink = lod ? 0 : h * 0.028 * Math.sin(Math.PI * f);
        jp.push([q[0] + kink * Math.sin(f * 17 + k * 3 + seed), q[1], q[2] + kink * Math.cos(f * 13 + k * 5 + seed)]);
        jr.push(rb * (1.2 - 1.04 * Math.pow(f, 0.8)) * (1 + 0.5 * Math.exp(-Math.max(0, q[1]) / 0.12)) * (0.86 + 0.3 * R()));
      }
      tube(bark, jp, jr, lod ? 5 : 11, { kind: 8, uRep: 1, sway: (p) => [sway(p[1]), 0], ao: (p) => 0.5 + 0.45 * sstep(0, 0.8, p[1]), h01: (p) => p[1] / H, lump: (i, j) => 1 + 0.16 * Math.sin(j * 1.14 + i * 1.3 + k) + 0.26 * (vn(i * 1.7, j * 1.3, seed + k) - 0.5) + (vn(i * 0.8, j * 0.6, seed + 7 + k) > 0.78 ? 0.3 : 0) });
      const o = { sway: (q) => [sway(q[1]), 0.02], phase: R() * TAU };
      const jit = () => (R() - 0.5) * h * 0.22;
      clump(leaf, R, [p3[0], p3[1] + 0.08, p3[2]], h * 0.23, h * 0.22, lod ? 16 : 56, lod ? 0.52 : 0.33, LAYER.juniper, o);
      clump(leaf, R, [p2[0] + jit(), p2[1] + 0.05, p2[2] + jit()], h * 0.27, h * 0.2, lod ? 14 : 48, lod ? 0.5 : 0.32, LAYER.juniper, o);
      clump(leaf, R, [p2[0] * 1.3 + jit(), h * 0.4, p2[2] * 1.3 + jit()], h * 0.24, h * 0.18, lod ? 11 : 36, lod ? 0.48 : 0.3, LAYER.juniper, o);
      if (k > 0) clump(leaf, R, [p1[0] * 1.9 + jit(), h * 0.22, p1[2] * 1.9 + jit()], h * 0.22, h * 0.15, lod ? 9 : 30, lod ? 0.45 : 0.29, LAYER.juniper, o);
    }
    return { bark, leaf, height: H + 0.25, trunk: rb * 1.4 };
  }

  function buildSpruceClassic(seed, lod) {
    const R = FX.rng(seed), H = 9 + R() * 4.5, rb = H * 0.0185;
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE), sway = treeSway(H);
    const N = lod ? 6 : 12, pts = [], rad = [];
    for (let i = 0; i <= N; i++) {
      const f = i / N, y = -0.35 + (H + 0.3) * f;
      pts.push([(R() - 0.5) * 0.08 * f, y, (R() - 0.5) * 0.08 * f]);
      rad.push(Math.max(rb * Math.pow(Math.max(0, 1 - Math.max(0, y) / H), 0.85), 0.012) * (1 + 0.8 * Math.exp(-Math.max(y, 0) / 0.2)));
    }
    tube(bark, pts, rad, lod ? 6 : 11, { kind: 0, sway: (p) => [sway(p[1]), 0], ao: (p) => 0.3 + 0.55 * sstep(-0.1, 1.4, p[1]), h01: (p) => p[1] / H, lump: (i, k) => (i < 2 ? 1 + 0.3 * Math.pow(Math.max(0, Math.sin(k * 1.9 + seed)), 2) : 1) });
    if (!lod) roots(bark, R, rb, 5, { kind: 0 });
    const y0 = H * (0.07 + R() * 0.09), Lmax = H * (0.16 + R() * 0.055);
    const Rc = (y) => Lmax * Math.pow(clamp(1 - (y - y0) / (H - y0), 0, 1), 0.8) + 0.22;
    const nrm = (p) => { const r = Math.hypot(p[0], p[2]) + 1e-4; return v3.norm([p[0] / r, 0.42, p[2] / r]); };
    const ao = (p) => (0.3 + 0.7 * sstep(0.1, 0.95, Math.hypot(p[0], p[2]) / Rc(p[1]))) * (0.72 + 0.28 * clamp((p[1] - y0) / (H - y0), 0, 1));
    let y = y0, turn = R() * TAU;
    while (y < H - 0.5) {
      const rel = (y - y0) / (H - y0);
      const nB = (lod ? 4 : 5) + Math.floor(R() * 2);
      turn += 1.0 + R();
      for (let j = 0; j < nB; j++) {
        const az = turn + (j / nB) * TAU + (R() - 0.5) * 0.7;
        const L = Rc(y) * (0.7 + 0.55 * R());
        const el = lerp(-0.45, 0.55, Math.pow(rel, 1.3)) + (R() - 0.5) * 0.25;
        const d = dirOf(az, el);
        const start = [0, y + (R() - 0.5) * 0.2, 0];
        const mid = v3.add(start, v3.scale(d, L * 0.55));
        const tip = [mid[0] + d[0] * L * 0.45, mid[1] + (d[1] + 0.34) * L * 0.45, mid[2] + d[2] * L * 0.45];
        const phase = R() * TAU, bs = (s) => s * s * L * 0.035;
        if (!lod && L > 0.8) tube(bark, [start, bez(start, mid, tip, 0.35), bez(start, mid, tip, 0.66)], [0.019 * L, 0.011 * L, 0.004], 4, { kind: 0, uRep: 1, phase, sway: (p, i) => [sway(p[1]), bs(i / 2)], ao: () => 0.55 });
        const count = Math.max(2, Math.round(L / (lod ? 0.58 : 0.31)));
        for (let k = 0; k < count; k++) {
          const s = (k + 0.4) / count * 0.9;
          const c = bez(start, mid, tip, s), T = v3.norm(v3.sub(bez(start, mid, tip, Math.min(1, s + 0.08)), bez(start, mid, tip, Math.max(0, s - 0.08))));
          const side = (k & 1 ? 1 : -1) * (0.5 + R() * 0.4);
          const U0 = rotY(T, side);
          U0[1] -= 0.12 + 0.2 * R();
          const len = (0.42 + 0.55 * (1 - s)) * Math.min(1.25, 0.42 + L * 0.42) * (lod ? 1.4 : 1);
          const U = v3.scale(v3.norm(U0), len);
          const Wd = rotAxis(v3.norm(v3.cross(U, [0, 1, 0])), v3.norm(U), (R() - 0.5) * 1.1);
          card(leaf, c, U, v3.scale(Wd, len * 0.74), { layer: LAYER.spruce, nrm, ao, sway: (p) => [sway(p[1]), bs(s)], phase, flutter: 0.45, rnd: R(), crown: 0.6, droop: len * 0.1 });
        }
        const T = v3.norm(v3.sub(tip, mid)), len = (0.38 + R() * 0.3) * (lod ? 1.45 : 1);
        const Wd = v3.norm(v3.cross(T, [0, 1, 0]));
        card(leaf, bez(start, mid, tip, 0.82), v3.scale(T, len), v3.scale(rotAxis(Wd, T, (R() - 0.5) * 0.6), len * 0.66), { layer: LAYER.spruce, nrm, ao, sway: (p) => [sway(p[1]), bs(1)], phase, flutter: 0.7, rnd: R(), crown: 0.55 });
        if (!lod && L > 0.7) {
          const c = bez(start, mid, tip, 0.5 + 0.3 * R()), U = [T[0] * len * 0.55, -len * 0.75, T[2] * len * 0.55];
          card(leaf, c, U, v3.scale(Wd, len * 0.6), { layer: LAYER.spruce, nrm, ao: (p) => ao(p) * 0.7, sway: (p) => [sway(p[1]), bs(0.7)], phase, flutter: 0.6, rnd: R(), crown: 0.7 });
        }
      }
      y += (lod ? 0.56 : 0.34) * (1 - 0.3 * rel) * (0.82 + 0.36 * R());
    }
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + R(), s = k / 9;
      const base = [0, H - 0.95 + 0.85 * s, 0];
      const U = v3.scale(dirOf(a, 0.55 + 0.6 * s), 0.55 - 0.2 * s);
      card(leaf, base, U, v3.scale(anyPerp(U), 0.3), { layer: LAYER.spruce, nrm, ao: () => 1, sway: (p) => [sway(p[1]), 0.02], phase: R() * TAU, flutter: 0.6, rnd: R(), crown: 0.5 });
    }
    return { bark, leaf, height: H, trunk: rb };
  }

  function buildPineClassic(seed, lod) {
    const R = FX.rng(seed), H = 9 + R() * 4, rb = H * 0.019;
    const bark = new Geo(BARK_STRIDE), leaf = new Geo(LEAF_STRIDE), sway = treeSway(H);
    const la = R() * TAU, lean = 0.25 + R() * 0.55;
    const axis = (f) => [Math.cos(la) * lean * f * f + Math.sin(f * 4.3 + seed) * 0.12 * f, -0.35 + (H * 0.92 + 0.35) * f, Math.sin(la) * lean * f * f + Math.cos(f * 3.1 + seed) * 0.12 * f];
    const N = lod ? 7 : 13, pts = [], rad = [];
    for (let i = 0; i <= N; i++) { const f = i / N; pts.push(axis(f)); rad.push(rb * (1 - 0.72 * f) * (1 + 0.65 * Math.exp(-Math.max(0, pts[i][1]) / 0.22))); }
    tube(bark, pts, rad, lod ? 6 : 11, { kind: 1, sway: (p) => [sway(p[1]), 0], ao: (p) => 0.35 + 0.6 * sstep(-0.1, 1.4, p[1]), h01: (p) => p[1] / H });
    if (!lod) roots(bark, R, rb, 4, { kind: 1 });
    for (let k = 0; k < (lod ? 0 : 5); k++) {
      const f = 0.2 + R() * 0.32, a = R() * TAU, p = axis(f), d = dirOf(a, -0.1 + R() * 0.4), L = 0.15 + R() * 0.45;
      tube(bark, [p, v3.add(p, v3.scale(d, L * 0.5)), v3.add(p, v3.scale(d, L))], [rb * 0.22, rb * 0.13, 0.012], 4, { kind: 3, uRep: 1, sway: (q) => [sway(q[1]), 0], ao: () => 0.6 });
    }
    const nB = 13 + Math.floor(R() * 4);
    let az = R() * TAU;
    for (let k = 0; k < nB; k++) {
      const f = 0.5 + 0.48 * (k + R() * 0.8) / nB;
      az += 2.39996 + (R() - 0.5) * 0.8;
      const rel = (f - 0.5) / 0.5;
      const L = (0.9 + 2.5 * R() * R() + 0.5 * R()) * (1 - 0.5 * rel) * (H / 11);
      const p0 = axis(f), d0 = dirOf(az, 0.05 + 0.55 * rel + (R() - 0.5) * 0.3);
      const p1 = v3.add(p0, v3.scale(d0, L * 0.45));
      const d1 = dirOf(az + (R() - 0.5) * 1.1, 0.15 + 0.5 * rel + (R() - 0.3) * 0.5);
      const p2 = v3.add(p1, v3.scale(d1, L * 0.33));
      const d2 = dirOf(az + (R() - 0.5) * 0.9, 0.35 + 0.5 * R());
      const p3 = v3.add(p2, v3.scale(d2, L * 0.25));
      const phase = R() * TAU, bs = [0, 0.02 * L, 0.05 * L, 0.08 * L];
      const r = rb * 0.34 * (1 - 0.4 * rel);
      tube(bark, [p0, p1, p2, p3], [r, r * 0.68, r * 0.42, r * 0.18], lod ? 4 : 6, { kind: 1, uRep: 1, phase, sway: (q, i) => [sway(q[1]), bs[i] * 0.5], ao: () => 0.6, h01: () => 0.8 });
      const o = { sway: (q) => [sway(q[1]), 0.05 * L], phase };
      const wide = (0.55 + 0.5 * R()) * (H / 11) * (0.75 + 0.25 * Math.min(1.4, L));
      clump(leaf, R, [p3[0], p3[1] + 0.1, p3[2]], wide, 0.2 + 0.14 * R(), lod ? 11 : 28, lod ? 0.95 : 0.6, LAYER.pine, o);
      const side = v3.norm([-d1[2], 0, d1[0]]), off = (R() < 0.5 ? -1 : 1) * (0.25 + 0.4 * R());
      if (L > 0.9) clump(leaf, R, v3.add(p2, [side[0] * off, 0.08 + 0.3 * R(), side[2] * off]), 0.42 + 0.24 * R(), 0.2 + 0.08 * R(), lod ? 6 : 16, lod ? 0.85 : 0.54, LAYER.pine, o);
      if (!lod && R() < 0.4) clump(leaf, R, v3.add(p1, [side[0] * -off, -0.05 + 0.3 * R(), side[2] * -off]), 0.3, 0.16, 7, 0.48, LAYER.pine, o);
    }
    const top = axis(1), crownSway = { sway: (q) => [sway(q[1]), 0.03], phase: R() * TAU };
    clump(leaf, R, [top[0] + (R() - 0.5) * 0.5, top[1] + 0.05, top[2] + (R() - 0.5) * 0.5], 0.7, 0.34, lod ? 8 : 20, lod ? 0.9 : 0.58, LAYER.pine, crownSway);
    clump(leaf, R, [top[0], top[1] + 0.48, top[2]], 0.42, 0.34, lod ? 6 : 12, lod ? 0.8 : 0.52, LAYER.pine, crownSway);
    return { bark, leaf, height: H, trunk: rb };
  }

  const TREES = {
    spruce: { build: buildSpruce, variants: 5 },
    pine: { build: buildPine, classic: buildPineClassic, variants: 2 },
    oak: { build: (s, l) => buildBroadleaf(s, l, OAK), variants: 2 },
    poplar: { build: buildPoplar, variants: 2 },
    birch: { build: buildBirch, variants: 2 },
    juniper: { build: buildJuniper, variants: 2 },
    snag: { build: buildSnag, variants: 2 },
    stump: { build: (s, l) => buildSnag(s, l, true), variants: 2, low: true },
    log: { build: buildLog, variants: 2, low: true },
  };

  const INSTANCE_VS = `
#include <common>
#include <camera>
#include <vegfield>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aTan;
layout(location = 3) in vec2 aUV;
layout(location = 4) in vec4 aData;
layout(location = 5) in vec4 aExtra;
layout(location = 6) in vec4 aI0;
layout(location = 7) in vec4 aI1;
vec3 fxTreeShape(vec3 local){
  if (aI1.w <= 0.1 || aI1.w > 0.14) return local;
  float a = fract(aI1.z * 37.1) * TAU;
  local.xz *= 0.76 + 0.48 * fract(aI1.z * 11.3);
  local.y *= 0.8 + 0.4 * fract(aI1.z * 23.7);
  local.xz += vec2(cos(a), sin(a)) * max(local.y, 0.0) * 0.055 * fract(aI1.z * 53.0);
  return local;
}
vec3 sway(vec3 pos, vec3 local, out vec2 g){
  float ph = aData.z + aI1.z * 6.3;
  g = fxVegGust(aI0.xz + local.xz, uVegTime);
  vec2 d = uVegWind.xy;
  float power = uVegWind.z * (0.3 + 0.7 * g.x * uVegWind.w);
  pos.xz += d * aData.x * aI0.w * power * (0.85 + 0.3 * sin(uVegTime * fxVegFreq(1.1) + aI1.z * 40.0));
  float swing = sin(uVegTime * fxVegFreq(1.7) + ph) * 0.7 + sin(uVegTime * fxVegFreq(2.9) + ph * 1.7) * 0.3;
  pos += vec3(d.x, 0.0, d.y) * aData.y * aI0.w * power * (0.6 + 0.7 * swing);
  pos.y += aData.y * aI0.w * power * 0.4 * sin(uVegTime * fxVegFreq(2.3) + ph * 2.0);
  vec4 F, F2; fxVegField(aI0.xz, F, F2);
  float up = max(local.y, 0.0);
  if (aI1.w > 0.14){
    float press = F.r * (0.52 + 0.3 * aI1.w);
    pos.y -= up * press - 0.025 * press;
    pos.xz += (F.gb * up * 0.85 + local.xz * 0.18) * press;
  } else {
    pos.xz += F.gb * F.r * up * aI1.w;
    pos.y -= F.r * up * aI1.w * 0.55;
  }
  return pos;
}
`;

  const LEAF_VS = `
${INSTANCE_VS}
#ifndef VEG_DEPTH
#include <vegshadow>
uniform vec3 uWSunDir;
#endif
out vec3 vPos, vNor, vTan;
out vec2 vUV;
out vec4 vInfo;
flat out float vLayer;
out vec3 vFx;
out float vStand;
void main(){
  float c = aI1.x, s = aI1.y;
  mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 local = fxTreeShape(R * aPos * aI0.w);
  vec2 g;
  vec3 pos = sway(aI0.xyz + local, local, g);
  vStand = vnoise2(aI0.xz * 0.035) * 0.75 + vnoise2(aI0.xz * 0.13) * 0.25;
  pos += vec3(sin(uVegTime * fxVegFreq(7.0) + aData.z * 5.0 + pos.x * 3.0), sin(uVegTime * fxVegFreq(8.5) + aData.z * 3.0 + pos.z * 3.0), sin(uVegTime * fxVegFreq(6.2) + aData.z * 7.0 + pos.y * 3.0))
       * aData.w * aI0.w * uVegWind.z * (0.004 + 0.013 * g.x);
  vec3 nor = R * aNor;
  vec4 F, F2; fxVegField(pos.xz, F, F2);
  float ember = 0.0;
  if (F2.r > 0.01){
    float flick = 0.5 + 0.5 * sin(uVegTime * fxVegFreq(8.0 + 9.0 * aExtra.z) + aExtra.z * 60.0);
    ember = step(fract(aExtra.z * 7.31 + aI1.z), F2.r * 0.6) * flick * F2.r;
  }
  vPos = pos; vNor = nor; vTan = R * aTan; vUV = aUV;
  float sun = 1.0;
#ifndef VEG_DEPTH
  sun = fxVegShadow(pos + uWSunDir * 0.16 + nor * 0.06);
#endif
  vInfo = vec4(aExtra.y, sun, fract(aExtra.z + aI1.z * 3.7), ember);
  vLayer = aExtra.x;
  vFx = vec3(aExtra.w, max(F.a, F2.r * 0.8) * mix(1.0, 0.45, smoothstep(1.5, 8.0, local.y)), aI1.z);
  gl_Position = uViewProj * vec4(pos, 1.0);
}`;

  FX.glsl.vegleaf = `
#include <noise>
#include <strata>
float fxLeafCut(float cut){
  if (uFxStrata.z < 1.5) return cut;
  return mix(cut * 0.28, mix(cut, 1.0, 0.82), fract(0.61803399 * uFxStrata.y + ign(gl_FragCoord.xy + 31.0)));
}
vec3 fxCardNormal(vec3 ng, vec3 tang, vec4 nt){
  vec3 T = normalize(tang - ng * dot(tang, ng)), B = cross(ng, T);
  vec2 n = nt.xy * 2.0 - 1.0;
  return normalize(T * n.x + B * n.y + ng * sqrt(max(1.0 - dot(n, n), 0.0)));
}
vec3 fxLeafTint(float leafRnd, float plantRnd){
  vec3 t = mix(vec3(0.82, 0.92, 1.08), vec3(1.22, 1.05, 0.78), fract(plantRnd * 7.13));
  return t * (0.72 + 0.56 * leafRnd) * (0.82 + 0.36 * fract(plantRnd * 3.77));
}
vec3 fxStandTint(float stand){ return mix(vec3(0.72, 0.84, 0.98), vec3(1.26, 1.1, 0.8), smoothstep(0.22, 0.78, stand)); }
`;

  const LEAF_FS = `
#include <common>
#include <noise>
#include <camera>
#include <veglight>
#include <vegleaf>
uniform sampler2DArray uFol, uFolN;
uniform vec3 uTint;
#include <vegloop>
uniform float uVegTime;
uniform float uSnow, uOccShield;
in vec3 vPos, vNor, vTan;
in vec2 vUV;
in vec4 vInfo;
flat in float vLayer;
in vec3 vFx;
in float vStand;
out vec4 o;
void main(){
  vec2 dx = dFdx(vUV), dy = dFdy(vUV);
  vec3 px = dFdx(vPos), py = dFdy(vPos);
  float dry = step(1.0, vFx.z) * step(0.5, abs(vLayer - 12.0));
  float pick = fract(vInfo.z * 13.7);
  float layer = dry > 0.5 && pick < 0.25 ? 10.0 : vLayer;
  vec4 tex = textureGrad(uFol, vec3(vUV, layer), dx, dy);
  float cut = mix(0.46, 0.8, saturate(vFx.y * 1.1));
#ifdef VEG_CLASSIC
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) * 262144.0));
  float boost = 1.0 + lod * (abs(vLayer - 10.0) < 0.5 ? 0.12 : 0.3);
#else
  float boost = 1.0;
#endif
  if (tex.a * boost < fxLeafCut(cut)) discard;
  if (vFx.y > 0.01 && fract(vInfo.z * 17.0) < vFx.y * 0.6) discard;
  if (dry > 0.5 && pick > 0.9) discard;
  vec4 nt = textureGrad(uFolN, vec3(vUV, layer), dx, dy);
  vec3 v = normalize(uCamPos - vPos);
  vec3 ng = normalize(cross(px, py));
  if (dot(ng, v) < 0.0) ng = -ng;
  vec3 crown = normalize(vNor);
  vec3 card = normalize(mix(fxCardNormal(ng, vTan, nt), crown, vFx.x));
  float dist = length(uCamPos - vPos), farOff = smoothstep(24.0, 60.0, dist) * fxNight();
  vec3 n = normalize(mix(card, crown, 0.6 * farOff));
  n = normalize(n + v * max(0.0, 0.12 - dot(n, v)));
  bool flower = abs(layer - 9.0) < 0.5, twig = abs(layer - 10.0) < 0.5;
  vec3 albedo = tex.rgb * (flower ? vec3(mix(1.0, 0.42, smoothstep(5.0, 28.0, dist))) : uTint * fxLeafTint(mix(vInfo.z, 0.5, 0.65 * farOff), vFx.z) * fxStandTint(vStand));
  vec3 trans = albedo * (flower ? vec3(0.6) : abs(layer - 11.0) < 0.5 ? vec3(0.55, 0.65, 0.3) : vec3(1.5, 1.7, 0.5)) * nt.b;
  if (dry > 0.5 && !twig){
    vec3 hue = mix(vec3(1.22, 1.0, 0.55), vec3(0.94, 0.95, 0.6), fract(vFx.z * 5.3 + pick * 2.7));
    albedo = mix(albedo, luma(albedo) * hue, 0.75);
    trans *= 0.45;
  }
  albedo = mix(albedo, vec3(0.02, 0.016, 0.014), saturate(vFx.y * 1.2));
  trans *= 1.0 - saturate(vFx.y * 1.4);
  if (uSnow > 0.0 && !flower){
#ifdef VEG_CLASSIC
    float facing = n.y;
#else
    float facing = card.y;
#endif
    float lie = 0.55 * crown.y + 0.45 * facing + 0.75 * (vnoise2(vPos.xz * 3.1 + vPos.y * 1.7) - 0.5)
              + 0.35 * (vnoise2(vPos.xz * 11.0 - vPos.y * 7.0) - 0.5) * (1.0 - smoothstep(18.0, 45.0, dist) * fxNight());
    float snow = smoothstep(0.12 - 0.18 * farOff, 0.42 + 0.2 * farOff, lie) * saturate(uSnow) * (1.0 - saturate(vFx.y * 3.0));
    albedo = mix(albedo, vec3(0.66, 0.72, 0.82), snow);
    trans *= 1.0 - snow;
  }
  float sunAo = mix(0.22, 1.0, smoothstep(-0.6, 0.65, dot(crown, uWSunDir))) * (0.55 + 0.45 * vInfo.x);
  sunAo = mix(1.0, sunAo, smoothstep(0.1, 0.45, vFx.x));
  sunAo = mix(sunAo, 1.0, 0.3 * farOff);
  vec3 col = fxLeafLight(albedo, trans, vPos, n, v, vInfo.y, sunAo, mix(vInfo.x * nt.a, 1.0, 0.3 * farOff), 0.52);
  if (vInfo.w > 0.001){
    float rim = 1.0 - smoothstep(cut, cut + 0.22, tex.a * boost);
    float run = smoothstep(0.42, 0.7, vnoise2(vUV * vec2(7.0, 5.0) + fxVegCircle(0.6, uVegTime).yx + vInfo.z * 13.0));
    float heart = smoothstep(0.7, 0.92, vnoise2(vUV * 11.0 - fxVegCircle(0.35, uVegTime) + vInfo.z * 7.0));
    col += (vec3(2.4, 0.5, 0.05) * rim * run + vec3(1.2, 0.26, 0.02) * heart) * vInfo.w;
  }
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0 - uOccShield);
}`;

  const LEAF_DEPTH_FS = `
uniform sampler2DArray uFol;
in vec2 vUV;
in vec4 vInfo;
flat in float vLayer;
in vec3 vFx;
void main(){
#ifdef VEG_CLASSIC
  if (textureLod(uFol, vec3(vUV, vLayer), 1.5).a < mix(0.4, 0.75, clamp(vFx.y * 1.1, 0.0, 1.0))) discard;
  if (vFx.y > 0.01 && fract(vInfo.z * 17.0) < vFx.y * 0.6) discard;
#else
  float dry = step(1.0, vFx.z) * step(0.5, abs(vLayer - 12.0)), pick = fract(vInfo.z * 13.7);
  vec2 dx = dFdx(vUV), dy = dFdy(vUV);
  float fit = min(1.0, exp2(5.5 - 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)) * 409600.0, 1.0))));
  if (textureGrad(uFol, vec3(vUV, dry > 0.5 && pick < 0.25 ? 10.0 : vLayer), dx * fit, dy * fit).a < mix(0.42, 0.76, clamp(vFx.y * 1.1, 0.0, 1.0))) discard;
  if (vFx.y > 0.01 && fract(vInfo.z * 17.0) < vFx.y * 0.6) discard;
  if (dry > 0.5 && pick > 0.9) discard;
#endif
}`;

  const BARK_VS = `
${INSTANCE_VS}
uniform float uFat;
out vec3 vPos, vNor, vTan;
out vec2 vUV;
out vec4 vInfo;
out vec2 vFx;
void main(){
  float c = aI1.x, s = aI1.y;
  mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 local = fxTreeShape(R * (aPos + aNor * uFat * (aExtra.x < 0.5 ? max(0.0, 1.0 - 1.25 * aExtra.y) : 1.0)) * aI0.w);
  vec2 g;
  vec3 pos = sway(aI0.xyz + local, local, g);
  vec4 F, F2; fxVegField(pos.xz, F, F2);
  float low = 1.0 - smoothstep(0.6, 3.2, local.y);
  vPos = pos; vNor = R * aNor; vTan = R * aTan;
  vUV = aExtra.x > 4.5 && aExtra.x < 7.5 ? aUV : aUV * vec2(1.0, aI0.w) + vec2(aI1.z * 3.0, aI1.z * 7.0);
  vInfo = vec4(aData.w, aExtra.x, aExtra.y, aI1.z);
  vFx = vec2(F.a, F2.r) * low;
  gl_Position = uViewProj * vec4(pos, 1.0);
}`;

  FX.glsl.vegbark = `
uniform float uMoss;
Surface fxBarkSurface(vec3 ng, vec3 tang, vec2 uv, float kind, float h01, float rnd){
  vec2 q = uv * vec2(1.0, 0.75);
  Surface s = fxTile(MAT_BARK, q, dFdx(q), dFdy(q));
  vec3 n = s.n;
  int k = int(kind + 0.5);
  if (k == 1){
    float up = smoothstep(0.32, 0.62, h01 + 0.18 * (vnoise2(uv * 3.0) - 0.5));
    s.albedo = mix(s.albedo * vec3(0.95, 0.82, 0.76), s.albedo * vec3(1.35, 0.92, 0.68) + vec3(0.014, 0.008, 0.004), up);
    n.xy *= 1.0 - 0.4 * up;
  } else if (k == 2){
    float dash = smoothstep(0.6, 0.76, vnoise2(vec2(uv.x * 5.0, uv.y * 34.0)) * (0.55 + 0.75 * vnoise2(uv * vec2(3.0, 7.0))));
    float scar = smoothstep(0.66, 0.8, vnoise2(uv * vec2(2.2, 3.3) + 7.0));
    float low = smoothstep(0.16, 0.0, h01);
    vec3 white = vec3(0.46, 0.44, 0.4) * (0.82 + 0.36 * vnoise2(uv * 17.0));
    s.albedo = mix(white, s.albedo * 0.55, max(max(dash, scar * 0.92), low));
    n.xy *= 0.3;
    s.rough = 0.68;
  } else if (k == 3){
    vec2 w = uv + vec2((fbm2(uv * vec2(2.0, 1.5), 3) - 0.47) * 0.22, 0.0);
    float grain = vnoise2(vec2(w.x * 34.0 + vnoise2(uv * 4.0) * 3.0, w.y * 3.2)) * 0.55 + vnoise2(vec2(w.x * 90.0, w.y * 11.0)) * 0.3 + vnoise2(uv * 23.0) * 0.15;
    vec3 wood = mix(vec3(0.11, 0.095, 0.078), vec3(0.24, 0.215, 0.18), smoothstep(0.2, 0.85, grain));
    float crack = smoothstep(0.1, 0.015, abs(vnoise2(vec2(w.x * 12.0, w.y * 1.6)) - 0.5));
    float check = smoothstep(0.07, 0.01, abs(vnoise2(vec2(w.x * 3.0 + 9.0, w.y * 17.0)) - 0.5)) * smoothstep(0.5, 0.7, vnoise2(uv * vec2(7.0, 4.0)));
    wood *= (1.0 - 0.6 * crack) * (1.0 - 0.55 * check);
    float lichen = smoothstep(0.64, 0.74, vnoise2(uv * vec2(9.0, 6.0) + rnd * 5.0) * 0.65 + vnoise2(uv * 31.0) * 0.35);
    wood = mix(wood, mix(vec3(0.17, 0.2, 0.13), vec3(0.31, 0.3, 0.2), vnoise2(uv * 70.0)), lichen * 0.8);
    float left = smoothstep(0.55, 0.66, vnoise2(uv * vec2(2.0, 1.1) + rnd * 9.0));
    s.albedo = mix(wood, s.albedo * 0.75, left);
    n.xy = mix(vec2((grain - 0.5) * 1.1, -check * 0.5), n.xy, left);
    s.ao *= 1.0 - 0.4 * crack * (1.0 - left);
    s.rough = 0.92;
  } else if (k == 4){
    float peeled = smoothstep(0.58, 0.7, vnoise2(uv * vec2(1.7, 0.9) + rnd * 11.0) + 0.12 * (vnoise2(uv * 9.0) - 0.5));
    float fibre = vnoise2(vec2(uv.x * 60.0, uv.y * 3.0)) * 0.6 + vnoise2(vec2(uv.x * 17.0, uv.y * 1.3)) * 0.4;
    s.albedo = mix(s.albedo * vec3(0.95, 0.9, 0.84), mix(vec3(0.13, 0.095, 0.065), vec3(0.34, 0.27, 0.19), fibre), peeled);
    n.xy = mix(n.xy, vec2((fibre - 0.5) * 0.8, 0.0), peeled);
  } else if (k == 8){
    vec2 w = uv + vec2((fbm2(uv * vec2(3.0, 2.2), 3) - 0.47) * 0.3, 0.0);
    vec2 cell = vec2(w.x * 17.0, w.y * 4.5);
    float col = floor(cell.x), y = cell.y + hash12(vec2(col, 3.0)) * 7.0;
    float tone = hash12(vec2(col, floor(y)));
    float lengthwise = fract(y), acrossw = fract(cell.x);
    float strip = smoothstep(0.0, 0.16, acrossw) * (1.0 - smoothstep(0.84, 1.0, acrossw)) * smoothstep(0.0, 0.12, lengthwise);
    float fibre = vnoise2(vec2(w.x * 110.0, w.y * 7.0)) * 0.6 + vnoise2(vec2(w.x * 45.0, w.y * 2.5)) * 0.4;
    vec3 wood = mix(vec3(0.075, 0.048, 0.032), vec3(0.2, 0.15, 0.105), fibre * 0.7 + tone * 0.3);
    wood = mix(wood, vec3(0.24, 0.22, 0.19) * (0.5 + fibre), smoothstep(0.5, 0.75, vnoise2(uv * vec2(4.0, 1.6) + rnd * 7.0)) * 0.7);
    float deep = 1.0 - strip;
    s.albedo = wood * (1.0 - 0.35 * deep) * (0.88 + 0.24 * lengthwise);
    n = normalize(vec3((acrossw - 0.5) * 0.5 + (fibre - 0.5) * 1.1, (0.4 - lengthwise) * 0.35, 0.8));
    s.ao = 1.0 - 0.4 * deep;
    s.rough = 0.93;
  } else if (k == 5){
    float R0 = max(h01, 0.05);
    vec2 w = uv + (vec2(vnoise2(uv * 13.0 + rnd), vnoise2(uv * 13.0 + 7.0)) - 0.5) * 0.04;
    vec2 q = w - vec2(0.18, -0.12) * R0;
    float d = length(q) / R0, a = atan(q.y, q.x);
    float speck = vnoise2(uv * 90.0) * 0.55 + vnoise2(uv * 33.0) * 0.45;
    float rings = sin((d + 0.03 * vnoise2(q * 19.0) + 0.012 * vnoise2(q * 55.0)) * 70.0);
    vec3 wood = mix(vec3(0.07, 0.042, 0.022), vec3(0.2, 0.14, 0.08), smoothstep(-0.3, 0.7, rings) * 0.22 + speck * 0.5 + vnoise2(q * vec2(31.0, 37.0)) * 0.28);
    wood *= 0.75 + 0.5 * vnoise2(uv * 17.0 + rnd);
    wood = mix(wood, vec3(0.19, 0.165, 0.135) * (0.6 + 0.8 * speck), smoothstep(0.3, 0.62, vnoise2(uv * 6.0 + rnd * 3.0) * 0.7 + vnoise2(uv * 19.0) * 0.3) * 0.85);
    wood *= 0.45 + 0.55 * smoothstep(-0.6, 0.5, uv.y / R0 + (vnoise2(uv * 14.0) - 0.5));
    float ca = a * 2.4 + vnoise2(q * 9.0) * 1.3 + rnd * 6.0;
    float check = smoothstep(0.17, 0.02, abs(fract(ca) - 0.5) - 0.05 * d) * smoothstep(0.1, 0.35, d) * step(0.3, hash12(vec2(floor(ca), rnd * 31.0)));
    float rot = 1.0 - smoothstep(0.18, 0.52, d + (vnoise2(uv * 22.0) - 0.5) * 0.35 + (vnoise2(uv * 9.0 + 3.0) - 0.5) * 0.4);
    float rim = smoothstep(0.82, 0.92, length(uv) / R0 + (vnoise2(uv * 40.0) - 0.5) * 0.12);
    wood = mix(wood, vec3(0.04, 0.026, 0.015) * (0.5 + speck * 1.4), rot);
    s.albedo = mix(wood * (1.0 - 0.75 * check), vec3(0.05, 0.034, 0.022) * (0.5 + speck), rim);
    n = normalize(vec3((vec2(vnoise2(uv * 70.0), vnoise2(uv * 70.0 + 9.0)) - 0.5) * 0.9 + q / R0 * cos(d * 62.0) * 0.12, 0.85));
    s.rough = 0.9;
    s.ao = (1.0 - 0.5 * check) * (1.0 - 0.35 * rot);
  } else if (k == 6){
    float f1 = vnoise2(vec2(uv.x * 70.0 + vnoise2(uv * 9.0) * 3.0, uv.y * 5.0));
    float fibre = smoothstep(0.28, 0.72, f1 * 0.6 + vnoise2(vec2(uv.x * 26.0, uv.y * 2.2 + 7.0)) * 0.4);
    float crevice = smoothstep(0.1, 0.01, abs(vnoise2(vec2(uv.x * 38.0 + vnoise2(uv * 13.0) * 1.5, uv.y * 3.0)) - 0.5));
    float speck = vnoise2(uv * 80.0) * 0.6 + vnoise2(uv * 33.0 + 4.0) * 0.4;
    float weather = smoothstep(0.42, 0.68, vnoise2(uv * 7.0 + rnd * 5.0));
    float decay = smoothstep(0.55, 0.72, vnoise2(uv * 9.0 + 11.0 + rnd) * 0.7 + speck * 0.3);
    vec3 wood = mix(vec3(0.06, 0.035, 0.018), vec3(0.45, 0.31, 0.165), fibre * 0.75 + speck * 0.25);
    wood = mix(wood, vec3(0.2, 0.175, 0.145) * (0.35 + 1.3 * fibre), weather * 0.75);
    s.albedo = mix(wood, vec3(0.03, 0.02, 0.012), decay) * (1.0 - 0.7 * crevice);
    n = normalize(vec3((f1 - 0.5) * 2.4 + (speck - 0.5) * 0.8, (speck - 0.5) * 1.1, 0.75));
    s.rough = 0.9;
    s.ao = (1.0 - 0.45 * decay) * (1.0 - 0.45 * crevice);
  }
  if (k == 7){
    vec2 w = uv + (vec2(vnoise2(uv * 17.0), vnoise2(uv * 17.0 + 7.0)) - 0.5) * 0.045;
    vec2 cell = w * vec2(105.0, 62.0);
    float tuft = vnoise2(cell), grain = vnoise2(uv * 190.0 + 5.0);
    float high = tuft * 0.65 + grain * 0.35;
    float broad = vnoise2(w * vec2(16.0, 9.0) + rnd * 3.0);
    float weather = smoothstep(0.35, 0.75, vnoise2(uv * 6.0 + rnd * 5.0));
    float rot = smoothstep(0.2, 0.04, length(uv * vec2(1.0, 1.5)) + 0.18 * (vnoise2(uv * 11.0 + 3.0) - 0.5) + 0.04 * (grain - 0.5));
    vec3 wood = mix(vec3(0.15, 0.098, 0.052), vec3(0.42, 0.31, 0.175), smoothstep(0.15, 0.85, high * 0.6 + broad * 0.4));
    wood = mix(wood, vec3(0.19, 0.175, 0.15) * (0.6 + 0.8 * high), weather * 0.6);
    s.albedo = mix(wood, vec3(0.045, 0.03, 0.018) * (0.6 + high), rot);
    vec2 slope = vec2(vnoise2(cell + vec2(0.4, 0.0)) - tuft, vnoise2(cell + vec2(0.0, 0.4)) - tuft);
    n = normalize(vec3(-slope * 1.8 + (grain - 0.5) * 0.6, 0.8));
    s.rough = 0.92;
    s.ao = (0.7 + 0.3 * high) * (1.0 - 0.3 * rot);
  }
  float mn = vnoise2(uv * vec2(5.0, 2.4) + rnd * 3.0) * 0.65 + vnoise2(uv * 19.0) * 0.35;
  float where = k == 5 ? 0.0 : saturate(ng.y * 1.4 + 0.45 - h01 * 4.0 + (k == 4 ? 0.55 : k > 5 ? -0.5 : 0.0) + max(ng.x * -0.3 + ng.z * -0.45, 0.0));
  float moss = smoothstep(0.66 - uMoss * 0.3, 0.8 - uMoss * 0.2, mn) * where * saturate(uMoss * 1.6);
  s.albedo = mix(s.albedo, mix(vec3(0.02, 0.042, 0.008), vec3(0.085, 0.12, 0.022), vnoise2(uv * 37.0)), moss);
  s.rough = mix(s.rough, 0.95, moss);
  vec3 T = normalize(tang - ng * dot(tang, ng)), B = cross(ng, T);
  s.n = normalize(T * n.x + B * n.y + ng * n.z);
  return s;
}
`;

  const BARK_FS = `
#include <worldlight>
#include <vegbark>
in vec3 vPos, vNor, vTan;
in vec2 vUV;
in vec4 vInfo;
in vec2 vFx;
#include <vegloop>
uniform float uVegTime;
uniform float uSnow;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vPos);
  vec3 ng = normalize(vNor);
  if (vInfo.y > 4.5 && vInfo.y < 7.5 ? dot(ng, v) < 0.0 : !gl_FrontFacing) ng = -ng;
  Surface s = fxBarkSurface(ng, vTan, vUV, vInfo.y, vInfo.z, vInfo.w);
  s.ao *= vInfo.x;
  float charred = saturate(vFx.x * 1.2);
  float crackle = vnoise2(vUV * vec2(23.0, 9.0));
  s.albedo = mix(s.albedo, vec3(0.014, 0.012, 0.011) + 0.02 * step(0.7, crackle), charred);
  if (uSnow > 0.0){
    float lie = s.n.y + 0.5 * (vnoise2(vPos.xz * 7.0 + vPos.y * 3.0) - 0.5);
    float snow = smoothstep(0.35, 0.7, lie) * saturate(uSnow) * (1.0 - charred);
    s.albedo = mix(s.albedo, vec3(0.66, 0.72, 0.82), snow);
    s.rough = mix(s.rough, 0.65, snow);
  }
  float sh = fxSunShadow(vPos, ng) * mix(0.55, 1.0, vInfo.x);
  vec3 col = fxWorldLight(s, vPos, v, sh);
  if (vFx.y > 0.01){
    float seam = smoothstep(0.07, 0.0, abs(vnoise2(vUV * vec2(17.0, 5.0) + fxVegCircle(0.12, uVegTime).yx) - 0.5));
    float e = seam * smoothstep(0.5, 0.75, vnoise2(vUV * vec2(3.0, 1.7) - fxVegCircle(0.3, uVegTime).yx));
    col += vec3(2.2, 0.55, 0.06) * e * vFx.y;
  }
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
}`;

  const EMPTY_FS = 'void main(){}';

  const BAKE_LEAF_FS = `
#include <common>
#include <vegleaf>
uniform sampler2DArray uFol, uFolN;
uniform vec3 uTint;
in vec3 vPos, vNor, vTan;
in vec2 vUV;
in vec4 vInfo;
flat in float vLayer;
in vec3 vFx;
uniform vec3 uBakeDir;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oN;
void main(){
  vec3 px = dFdx(vPos), py = dFdy(vPos);
  vec4 tex = texture(uFol, vec3(vUV, vLayer));
#ifdef VEG_CLASSIC
  vec2 dx = dFdx(vUV), dy = dFdy(vUV);
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) * 262144.0));
  if (tex.a * (1.0 + lod * 0.42) < 0.4) discard;
#else
  if (tex.a < 0.46) discard;
#endif
  vec4 nt = texture(uFolN, vec3(vUV, vLayer));
  vec3 ng = normalize(cross(px, py));
  if (dot(ng, uBakeDir) < 0.0) ng = -ng;
  vec3 n = normalize(mix(fxCardNormal(ng, vTan, nt), normalize(vNor), min(vFx.x + 0.12, 1.0)));
  oA = vec4(tex.rgb * uTint * (0.72 + 0.56 * vInfo.z), 1.0);
  oN = vec4(n * 0.5 + 0.5, vInfo.x * nt.a);
}`;

  const BAKE_BARK_FS = `
#include <common>
#include <noise>
#include <surface>
#include <vegbark>
in vec3 vPos, vNor, vTan;
in vec2 vUV;
in vec4 vInfo;
in vec2 vFx;
uniform vec3 uBakeDir;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oN;
void main(){
  vec3 ng = normalize(vNor);
  if (vInfo.y > 4.5 && vInfo.y < 7.5 ? dot(ng, uBakeDir) < 0.0 : !gl_FrontFacing) ng = -ng;
  Surface s = fxBarkSurface(ng, vTan, vUV, vInfo.y, vInfo.z, vInfo.w);
  oA = vec4(s.albedo, 1.0);
  oN = vec4(s.n * 0.5 + 0.5, s.ao * vInfo.x);
}`;

  const SHRINK_FS = `
uniform sampler2D uA, uN;
uniform vec2 uOrigin;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oN;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy - uOrigin) * 2;
  vec4 a = vec4(0.0), n = vec4(0.0); float w = 0.0;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++){
    vec4 c = texelFetch(uA, p + ivec2(x, y), 0), m = texelFetch(uN, p + ivec2(x, y), 0);
    a += vec4(c.rgb * c.a, c.a); n += m * c.a; w += c.a;
  }
  oA = a * 0.25;
  oN = w > 0.0 ? n / w : vec4(0.5, 0.75, 0.75, 1.0);
}`;

  const IMPOSTOR_VS = `
#include <common>
#include <camera>
#include <vegfield>
layout(location = 0) in vec4 aI0;
layout(location = 1) in vec4 aI1;
uniform vec4 uImp[24];
uniform vec2 uCell;
out vec3 vPos;
out vec2 vUV0, vUV1;
out float vMix;
out vec3 vInfo;
out vec2 vFx;
out float vY;
out float vStand;
void main(){
  int row = int(aI1.y + 0.5);
  vec4 D = uImp[row];
  D.x *= 0.76 + 0.48 * fract(aI1.z * 11.3);
  D.yz *= 0.8 + 0.4 * fract(aI1.z * 23.7);
  float la = fract(aI1.z * 37.1) * TAU;
  vec3 lean = vec3(cos(la), 0.0, sin(la)) * 0.055 * fract(aI1.z * 53.0);
  vStand = vnoise2(aI0.xz * 0.035) * 0.75 + vnoise2(aI0.xz * 0.13) * 0.25;
  vec3 center = aI0.xyz + vec3(0.0, D.z * aI0.w, 0.0);
  vec3 toCam = uCamPos - center;
  float az = atan(toCam.x, toCam.z), el = clamp(atan(toCam.y, length(toCam.xz)), 0.0, 0.75);
  vec3 r = vec3(cos(az), 0.0, -sin(az)), d = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)), u = cross(d, r);
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vY = q.y;
  vec2 off = (q * 2.0 - 1.0) * D.xy * aI0.w;
  vec3 pos = center + r * off.x + u * off.y;
  pos += lean * max(pos.y - aI0.y, 0.0);
  vec2 bend = fxVegBend(aI0.xz, uVegTime);
  pos.xz += bend * q.y * q.y * D.y * aI0.w * 0.018 * (1.0 + 0.4 * sin(uVegTime * fxVegFreq(1.3) + aI1.z * 40.0));
  float k = mod((az - aI1.x) / TAU * 8.0, 8.0);
  float k0 = floor(k), k1 = mod(k0 + 1.0, 8.0), e = el > 0.34 ? 8.0 : 0.0;
  vUV0 = (vec2(k0 + e, float(row)) + q) * uCell;
  vUV1 = (vec2(k1 + e, float(row)) + q) * uCell;
  vMix = smoothstep(0.32, 0.68, k - k0);
  vPos = pos;
  vInfo = vec3(aI1.x, aI1.z, aI1.w);
  vec4 F, F2; fxVegField(aI0.xz, F, F2);
  vFx = vec2(F.a, F2.r);
  gl_Position = uViewProj * vec4(pos, 1.0);
}`;

  const IMPOSTOR_FS = `
#include <common>
#include <noise>
#include <camera>
#include <veglight>
#include <vegleaf>
uniform sampler2D uImpA, uImpN;
uniform vec3 uTint;
#include <vegloop>
uniform float uVegTime;
uniform float uSnow, uOccShield;
in vec3 vPos;
in vec2 vUV0, vUV1;
in float vMix;
in vec3 vInfo;
in vec2 vFx;
in float vY;
in float vStand;
out vec4 o;
float fxTreeLick(float t){
  vec2 q = vec2(dot(vPos.xz, vec2(0.83, 0.56)), vPos.y * 0.8 - t * 0.6);
  q += (vec2(vnoise2(q * 1.9), vnoise2(q * 1.9 + 7.3)) - 0.5) * 1.1;
  return vnoise2(q * 1.7) * 0.55 + vnoise2(mat2(0.8, 0.6, -0.6, 0.8) * q * 4.1) * 0.3 + vnoise2(mat2(0.6, -0.8, 0.8, 0.6) * q * 9.0) * 0.15;
}
void main(){
  vec2 dx = dFdx(vUV0), dy = dFdy(vUV0);
  vec4 a0 = textureGrad(uImpA, vUV0, dx, dy), a1 = textureGrad(uImpA, vUV1, dx, dy);
  vec4 a = mix(a0, a1, vMix);
  vec2 size = vec2(textureSize(uImpA, 0));
  float lod = max(0.0, 0.5 * log2(max(dot(dx * size, dx * size), dot(dy * size, dy * size))));
  if (a.a * (1.0 + lod * 0.22) < fxLeafCut(0.42)) discard;
  vec3 albedo = a.rgb / max(a.a, 1e-3);
  vec4 nm = mix(textureGrad(uImpN, vUV0, dx, dy), textureGrad(uImpN, vUV1, dx, dy), vMix);
  vec3 n = normalize(nm.xyz * 2.0 - 1.0);
  float c = cos(vInfo.x), s = sin(vInfo.x);
  n = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
  vec3 v = normalize(uCamPos - vPos);
  vec3 nv = normalize(n + v * max(0.0, 0.1 - dot(n, v)));
  float leafy = vInfo.z;
  albedo *= mix(vec3(1.0), fxLeafTint(0.5, vInfo.y) * fxStandTint(vStand), leafy) * mix(vec3(1.0), uTint, leafy);
  albedo = mix(albedo, vec3(0.02, 0.016, 0.014), saturate(vFx.x));
  vec3 trans = albedo * vec3(1.3, 1.45, 0.5) * leafy * (1.0 - saturate(vFx.x));
  if (uSnow > 0.0){
    float lie = n.y + 0.7 * (vnoise2(vPos.xz * 1.9 + vPos.y * 2.3) - 0.5);
    float snow = smoothstep(0.1, 0.55, lie) * saturate(uSnow) * (1.0 - saturate(vFx.x));
    albedo = mix(albedo, vec3(0.66, 0.72, 0.82), snow);
    trans *= 1.0 - snow;
  }
  float open = smoothstep(0.08, 0.72, vY);
  float sunAo = mix(0.25, 1.0, smoothstep(-0.45, 0.75, dot(n, uWSunDir))) * (0.5 + 0.5 * nm.a) * mix(0.42, 1.0, open);
  float lift = 0.3 * fxNight();
  vec3 col = fxLeafLight(albedo, trans, vPos, nv, v, 1.0, mix(sunAo, 1.0, lift), mix(nm.a * mix(0.62, 1.0, open), 1.0, lift), 0.6);
  if (vFx.y > 0.01){
    float lick = fxTreeLick(uVegTime);
    if (uVegLoop > 0.0) lick = mix(lick, fxTreeLick(uVegTime - uVegLoop), smoothstep(uVegLoop - 1.0, uVegLoop, uVegTime));
    col += vec3(1.1, 0.27, 0.03) * smoothstep(0.6, 0.82, lick) * vFx.y * (1.0 - 0.75 * vY) * smoothstep(0.35, 0.95, a.a);
  }
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0 - uOccShield);
}`;

  function vao(gl, geo, sizes, instBuf, instAttribs = [6, 7]) {
    const a = gl.createVertexArray();
    gl.bindVertexArray(a);
    const vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.v), gl.STATIC_DRAW);
    let off = 0;
    sizes.forEach((s, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, s, gl.FLOAT, false, geo.stride * 4, off * 4);
      off += s;
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(geo.idx), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    instAttribs.forEach((loc, k) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 32, k * 16);
      gl.vertexAttribDivisor(loc, 1);
    });
    gl.bindVertexArray(null);
    return { vao: a, count: geo.idx.length, tris: geo.idx.length / 3, buffers: [vb, ib] };
  }
  const BARK_SIZES = [3, 3, 3, 2, 4, 2], LEAF_SIZES = [3, 3, 3, 2, 4, 4];

  class Batch {
    constructor(gl, max) {
      this.data = new Float32Array(Math.max(1, max) * 8);
      this.buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
      this.n = 0;
    }
    push(a, b, c, d, e, f, g, h) {
      const i = this.n++ * 8, D = this.data;
      D[i] = a; D[i + 1] = b; D[i + 2] = c; D[i + 3] = d; D[i + 4] = e; D[i + 5] = f; D[i + 6] = g; D[i + 7] = h;
    }
    upload(gl) {
      if (!this.n) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * 8);
    }
  }

  function vegPrograms(world) {
    const G = world.G, classic = isClassic(world), defines = classic ? CLASSIC_DEFS : {};
    const key = '_vegProg' + (classic ? 'Classic' : '') + (world.materials ? world.materials.index('bark') : -1);
    return G[key] || (G[key] = {
      leaf: G.program(LEAF_FS, { vs: LEAF_VS, name: 'veg/leaf', defines }),
      leafDepth: G.program(LEAF_DEPTH_FS, { vs: LEAF_VS, name: 'veg/leaf-depth', defines: { VEG_DEPTH: 1, ...defines } }),
      bark: world.materials && world.materials.index('bark') >= 0 ? G.program(world.defines + BARK_FS, { vs: BARK_VS, name: 'veg/bark' }) : null,
      barkDepth: G.program(EMPTY_FS, { vs: BARK_VS, name: 'veg/bark-depth' }),
      bakeLeaf: G.program(BAKE_LEAF_FS, { vs: LEAF_VS, name: 'veg/bake-leaf', defines: { VEG_DEPTH: 1, ...defines } }),
      bakeBark: world.materials && world.materials.index('bark') >= 0 ? G.program(world.defines + BAKE_BARK_FS, { vs: BARK_VS, name: 'veg/bake-bark' }) : null,
      shrink: G.program(SHRINK_FS, { name: 'veg/bake-shrink' }),
      impostor: G.program(IMPOSTOR_FS, { vs: IMPOSTOR_VS, name: 'veg/impostor', defines }),
    });
  }

  const GROWS = new Set(['spruce', 'pine', 'oak', 'birch', 'juniper', 'poplar']);
  class Trees {
    constructor(world, opts) {
      const o = opts === true ? {} : opts || {};
      this.o = o;
      this.world = world;
      this.veg = vegOf(world);
      const G = world.G, gl = G.gl;
      this.classic = isClassic(world);
      this.atlas = foliageAtlas(G, this.classic);
      this.prog = vegPrograms(world);
      const q = world.ctx.quality || 'high';
      this.lodDist = q === 'low' ? [14, 36] : q === 'medium' ? [20, 48] : q === 'ultra' ? [38, 80] : [28, 62];
      let species = o.species || { spruce: 1 };
      if (Array.isArray(species)) species = Object.fromEntries(species.map((s) => [s, 1]));
      for (const s of Object.keys(species)) if (!TREES[s]) throw new Error(`trees: unknown species "${s}" (have ${Object.keys(TREES).join(', ')})`);
      for (const p of o.positions || []) if (p[2] && !(p[2] in species)) species[p[2]] = 0;
      this.species = species;
      this.tint = o.tint || [1, 1, 1];
      this.moss = o.moss ?? (world.look.sun[0] < 1.5 ? 0.7 : 0.35);
      this._variants();
      this._place();
      this._bake();
    }

    _variants() {
      const G = this.world.G, gl = G.gl, o = this.o;
      this.variants = [];
      for (const name of Object.keys(this.species)) {
        const def = TREES[name];
        const nv = o.variants ?? def.variants;
        for (let k = 0; k < nv; k++) {
          const seed = (o.seed ?? 1) * 1000 + k * 37 + name.length * 911 + name.charCodeAt(0) * 17;
          const build = (this.classic && def.classic) || def.build;
          const full = build(seed, 0), far = build(seed, 1);
          let rad = 0.5, y0 = 0, y1 = 0.5;
          for (const geo of [full.bark, full.leaf]) {
            for (let i = 0; i < geo.v.length; i += geo.stride) {
              rad = Math.max(rad, Math.hypot(geo.v[i], geo.v[i + 2]));
              y0 = Math.min(y0, geo.v[i + 1]);
              y1 = Math.max(y1, geo.v[i + 1]);
            }
          }
          this.variants.push({ species: name, full, far, rad, y0: Math.max(y0, -0.4), y1, height: full.height, trunk: full.trunk, low: !!def.low, leafy: full.leaf.n > 0 ? 1 : 0 });
        }
      }
    }

    _place() {
      const o = this.o, world = this.world;
      const R = FX.rng((o.seed ?? 1) * 104729 + 7);
      const center = centerOf(world, o), inner = o.inner ?? 16, radius = o.radius ?? 170, spacing = o.spacing ?? 4.2, coverage = o.coverage ?? 0.45;
      const ti = terrainInfo(world);
      const mask = makeMask({ ...o, clearing: o.clearing ?? [], center });
      const names = Object.keys(this.species), total = names.reduce((s, n) => s + this.species[n], 0) || 1;
      const byName = Object.fromEntries(names.map((n) => [n, this.variants.map((v, i) => [v, i]).filter(([v]) => v.species === n).map(([, i]) => i)]));
      const trees = [];
      const corridor = o.corridor;
      const add = (x, z, name, scale, yaw, extra) => {
        const list = byName[name];
        const vi = list[Math.floor(R() * list.length)];
        const v = this.variants[vi];
        const y = world.heightAt(x, z);
        const dist = Math.hypot(x - center[0], z - center[1]);
        const sink = (v.low ? 0.02 : 0.08) + 0.35 * sstep(50, 150, dist) + (1 - groundNormal(world, x, z, 0.6)[1]) * 0.7;
        trees.push({ x, y: y - sink * scale, z, scale, yaw, c: Math.cos(yaw), s: Math.sin(yaw), rnd: R(), vi, h: v.height * scale, r: v.rad * scale, ...extra });
      };
      for (const p of o.positions || []) add(p[0], p[1], p[2] || names[0], p[3] ?? 1, p[4] ?? R() * TAU);
      const n = Math.ceil(radius / spacing);
      if (total > 0 && o.spacing !== 0) {
        for (let j = -n; j <= n; j++) {
          for (let i = -n; i <= n; i++) {
            const x = center[0] + (i + (R() - 0.5) * 0.92) * spacing, z = center[1] + (j + (R() - 0.5) * 0.92) * spacing;
            const pick = R(), sc = R(), yaw = R() * TAU;
            const dc = Math.hypot(x - center[0], z - center[1]);
            if (dc < inner * (0.82 + 0.36 * vn(x * 0.09, z * 0.09, 29)) || dc > radius) continue;
            const grove = vn(x * 0.034, z * 0.034, 31) * 0.66 + vn(x * 0.105, z * 0.105, 33) * 0.34;
            if (grove < 1 - coverage) continue;
            const fits = (x, z) => {
              if (mask(x, z) < 0.6) return false;
              if (corridor) {
                const w = corridor.width * (0.7 + 0.6 * vn(x * 0.13, z * 0.13, 35));
                if (segDist(x, z, corridor.from[0], corridor.from[1], corridor.to[0], corridor.to[1]) < w) return false;
              }
              if (groundNormal(world, x, z, 0.8)[1] < (o.maxSlope ?? 0.72)) return false;
              const line = o.treeline ?? (ti && ti.layers.peak ? ti.peak[0] - 2 : 1e4);
              if (world.heightAt(x, z) > line + vn(x * 0.07, z * 0.07, 37) * 6 - 3) return false;
              return !(ti && floodAt(ti, x, z) > 0.34);
            };
            if (!fits(x, z)) continue;
            let u = clamp((vn(x * 0.06, z * 0.06, 39) - 0.5) * 1.4 + 0.5 + (pick - 0.5) * 0.7, 0, 0.999) * total, name = names[names.length - 1];
            for (const k of names) { u -= this.species[k]; if (u < 0) { name = k; break; } }
            const small = 1 - sstep(0, 0.14, grove - (1 - coverage));
            let scale = (0.58 + 0.76 * sc * Math.sqrt(sc) + 0.14 * grove) * (1 - 0.35 * small) * (o.scale ?? 1);
            let foot = (0.78 + 0.42 * sc * sc + 0.14 * grove) * (1 - 0.35 * small) * (o.scale ?? 1);
            if (this.classic) scale = foot;
            if (name === 'snag') { scale = Math.max(scale, 0.95 * (o.scale ?? 1)); foot = Math.max(foot, 0.95 * (o.scale ?? 1)); }
            add(x, z, name, scale, yaw, { auto: true, foot });
            if (small > 0.25 && o.saplings !== false && GROWS.has(name)) {
              for (let k = 1 + Math.floor(R() * 3); k > 0; k--) {
                const a = R() * TAU, d = spacing * (0.35 + 0.95 * R()), sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
                const size = (0.16 + 0.3 * R() * R()) * (o.scale ?? 1), turn = R() * TAU;
                if (Math.hypot(sx - center[0], sz - center[1]) < inner || !fits(sx, sz)) continue;
                add(sx, sz, name, size, turn, { sap: true });
              }
            }
            if (trees.length >= (o.max ?? 11000)) break;
          }
          if (trees.length >= (o.max ?? 11000)) break;
        }
      }
      this.trees = trees.filter((t) => !(t.auto && this.variants[t.vi].species === 'snag')
        || trees.some((q) => q !== t && !q.sap && !this.variants[q.vi].low && (q.x - t.x) ** 2 + (q.z - t.z) ** 2 < 100));
      for (const t of this.trees) {
        const v = this.variants[t.vi];
        if (!v.low && !t.sap) this.veg.splatCanopy(t.x, t.z, t.r * 1.35 + 1.0, v.leafy && v.species !== 'birch' ? 0.8 : 0.35);
      }
      this.trunks = [];
      for (const t of this.trees) {
        const v = this.variants[t.vi];
        if (t.sap) { this.veg.splat(2, t.x, t.z, t.r * 0.9, 0.4); continue; }
        if (Math.hypot(t.x - center[0], t.z - center[1]) > 70) continue;
        const foot = t.foot ?? t.scale;
        if (v.species === 'log') {
          for (let k = -2; k <= 2; k++) {
            this.veg.splat(2, t.x + t.c * k * 0.55 * t.scale, t.z - t.s * k * 0.55 * t.scale, 0.6 * t.scale, 0.7);
            this.trunks.push([t.x + t.c * k * 0.55 * foot, t.z - t.s * k * 0.55 * foot, v.trunk * foot * 1.05]);
          }
          continue;
        }
        this.trunks.push([t.x, t.z, v.trunk * foot * 1.5]);
        this.veg.splat(2, t.x, t.z, Math.max(0.5, v.trunk * t.scale * 3.4), 0.85);
        if (!v.low) this.veg.splat(2, t.x, t.z, v.rad * t.scale * 0.95, v.leafy && v.species !== 'birch' ? 0.62 : 0.25);
      }
    }

    _bake() {
      const world = this.world, G = world.G, gl = G.gl, P = this.prog;
      let rows = 0;
      for (const v of this.variants) v.row = v.low ? -1 : rows++;
      if (rows > 24) throw new Error('trees: more than 24 standing variants');
      rows = Math.max(1, rows);
      const TW = 128, TH = 192;
      this.impA = G.tex2D(TW * 16, TH * rows, { format: 'srgb8a8', filter: 'mipmap' });
      this.impN = G.tex2D(TW * 16, TH * rows, { format: 'rgba8', filter: 'mipmap' });
      const atlasFbo = G.fbo([this.impA, this.impN]);
      const big = [G.tex2D(TW * 2, TH * 2, { format: 'srgb8a8' }), G.tex2D(TW * 2, TH * 2, { format: 'rgba8' }), G.tex2D(TW * 2, TH * 2, { format: 'depth32f' })];
      const bigFbo = G.fbo([big[0], big[1]], big[2]);
      const one = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, one);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, 1, 0, 0.37, 0]), gl.STATIC_DRAW);
      G.clear(atlasFbo, [0, 0, 0, 0]);
      this.imp = new Float32Array(96);
      const still = { ...this.veg.uniforms(), uVegWind: [1, 0, 0, 0], uVegBox: [0, 0, 1, 0] };
      this.variants.forEach((v) => {
        const row = v.row;
        if (row < 0) return;
        const bark = vao(gl, v.full.bark, BARK_SIZES, one), leaf = v.full.leaf.n ? vao(gl, v.full.leaf, LEAF_SIZES, one) : null;
        const mid = (v.y0 + v.y1) / 2;
        let hh = 0;
        for (const e of [0.13, 0.55]) hh = Math.max(hh, ((v.y1 - v.y0) / 2) * Math.cos(e) + v.rad * Math.sin(e));
        hh *= 1.05;
        let hw = v.rad * 1.07;
        if (hh < hw * 1.5) hh = hw * 1.5; else hw = hh / 1.5;
        this.imp.set([hw, hh, mid, 0], row * 4);
        [0.13, 0.55].forEach((el, ei) => {
          for (let k = 0; k < 8; k++) {
            const az = (k / 8) * TAU, d = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
            const eye = [d[0] * 60, mid + d[1] * 60, d[2] * 60];
            const proj = new Float32Array([1 / hw, 0, 0, 0, 0, 1 / hh, 0, 0, 0, 0, -2 / 119, 0, 0, 0, -121 / 119, 1]);
            const vp = mat4.mul(proj, mat4.lookAt(eye, [0, mid, 0], [0, 1, 0]));
            G.bind(bigFbo);
            G.setState({ depthTest: true, depthWrite: true });
            gl.clearColor(0, 0, 0, 0);
            gl.clearDepth(1);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            const u = { ...world.uniforms(), ...still, uViewProj: vp, uCamPos: eye, uMoss: this.moss, uTint: this.tint, uFol: this.atlas.albedo, uFolN: this.atlas.normal, uBakeDir: d, uShadowInfo: [0, 0, 0, 0], uFat: (hh * 2 / TH) * 0.9 };
            if (P.bakeBark) {
              G.use(P.bakeBark, u);
              gl.bindVertexArray(bark.vao);
              gl.drawElementsInstanced(gl.TRIANGLES, bark.count, gl.UNSIGNED_INT, 0, 1);
            }
            if (leaf) {
              G.use(P.bakeLeaf, u);
              gl.bindVertexArray(leaf.vao);
              gl.drawElementsInstanced(gl.TRIANGLES, leaf.count, gl.UNSIGNED_INT, 0, 1);
            }
            gl.bindVertexArray(null);
            const x = (k + ei * 8) * TW, y = row * TH;
            G.pass(P.shrink, atlasFbo, { uA: big[0], uN: big[1], uOrigin: [x, y] }, { viewport: [x, y, TW, TH] });
          }
        });
        G.finish();
        for (const m of [bark, leaf]) if (m) { gl.deleteVertexArray(m.vao); m.buffers.forEach((b) => gl.deleteBuffer(b)); }
      });
      gl.deleteBuffer(one);
      gl.deleteFramebuffer(atlasFbo.fb);
      G.fbos.delete(atlasFbo);
      gl.deleteFramebuffer(bigFbo.fb);
      G.fbos.delete(bigFbo);
      big.forEach((t) => G.destroyTexture(t));
      G.generateMipmap(this.impA);
      G.generateMipmap(this.impN);
      this.cell = [1 / 16, 1 / rows];

      const count = (vi) => this.trees.filter((t) => t.vi === vi).length;
      this.variants.forEach((v, vi) => {
        const n = count(vi);
        v.batch = [new Batch(gl, n), new Batch(gl, n), new Batch(gl, n)];
        v.mesh = [v.full, v.far].map((m, l) => ({ bark: vao(gl, m.bark, BARK_SIZES, v.batch[l].buf), leaf: m.leaf.n ? vao(gl, m.leaf, LEAF_SIZES, v.batch[l].buf) : null }));
        v.shadow = { bark: vao(gl, v.far.bark, BARK_SIZES, v.batch[2].buf), leaf: v.far.leaf.n ? vao(gl, v.far.leaf, LEAF_SIZES, v.batch[2].buf) : null };
        v.full = v.far = null;
      });
      this.impBatch = new Batch(gl, this.trees.length);
      this.impVao = gl.createVertexArray();
      gl.bindVertexArray(this.impVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.impBatch.buf);
      for (let k = 0; k < 2; k++) {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, k * 16);
        gl.vertexAttribDivisor(k, 1);
      }
      gl.bindVertexArray(null);
    }

    _uniforms(world) {
      return { ...world.uniforms(), ...this.veg.uniforms(), uFol: this.atlas.albedo, uFolN: this.atlas.normal, uMoss: this.moss, uTint: this.tint, uFat: 0, uSnow: this.o.snow ?? 0 };
    }

    drawShadow(world, f) {
      if (this.o.shadows === false || !world.shadow) return;
      const G = world.G, gl = G.gl, lit = frustum(world.shadow.vp);
      for (const v of this.variants) v.batch[2].n = 0;
      for (const t of this.trees) {
        if (!sphereVisible(lit, t.x, t.y + t.h * 0.5, t.z, Math.max(t.h * 0.6, t.r) * 1.3 + 0.5)) continue;
        const v = this.variants[t.vi];
        v.batch[2].push(t.x, t.y, t.z, t.scale, t.c, t.s, t.rnd, v.low ? 0.095 : 0.12);
      }
      const u = { ...this._uniforms(world), uViewProj: world.shadow.vp, uCamPos: f.camera.eye };
      delete u.uShadowMap;
      for (const v of this.variants) {
        const b = v.batch[2];
        if (!b.n) continue;
        b.upload(gl);
        G.use(this.prog.barkDepth, u);
        gl.bindVertexArray(v.shadow.bark.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, v.shadow.bark.count, gl.UNSIGNED_INT, 0, b.n);
        if (v.shadow.leaf) {
          G.use(this.prog.leafDepth, u);
          gl.bindVertexArray(v.shadow.leaf.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, v.shadow.leaf.count, gl.UNSIGNED_INT, 0, b.n);
        }
      }
      gl.bindVertexArray(null);
    }

    draw(world, f) {
      this.veg.frame(world, f);
      const G = world.G, gl = G.gl, cam = f.camera, planes = frustum(cam.viewProj);
      const deep = f.capture && this.lodDist[1] >= 62, d0 = deep ? 200 : this.lodDist[0], d1 = deep ? 200 : this.lodDist[1];
      for (const v of this.variants) v.batch[0].n = v.batch[1].n = 0;
      this.impBatch.n = 0;
      for (const t of this.trees) {
        const cy = t.y + t.h * 0.5, rr = Math.max(t.h * 0.6, t.r) * 1.3 + 0.5;
        if (!sphereVisible(planes, t.x, cy, t.z, rr)) continue;
        const d = Math.hypot(t.x - cam.eye[0], cy - cam.eye[1], t.z - cam.eye[2]);
        const v = this.variants[t.vi];
        const limit = v.low ? d1 * 0.9 : d1;
        const give = v.low ? 0.095 : 0.12;
        if (d < d0 && !t.sap) v.batch[0].push(t.x, t.y, t.z, t.scale, t.c, t.s, t.rnd, give);
        else if (d < limit) v.batch[1].push(t.x, t.y, t.z, t.scale, t.c, t.s, t.rnd, give);
        else if (!v.low && !this.o.nearOnly) this.impBatch.push(t.x, t.y, t.z, t.scale, t.yaw, v.row, t.rnd, v.leafy);
      }
      const u = { ...this._uniforms(world), ...cam.uniforms(f.width, f.height), uOccShield: occShield(f) };
      G.bind(f.scene);
      G.setState({ depthTest: true, depthWrite: true });
      for (let pass = 0; pass < 2; pass++) {
        for (const v of this.variants) {
          for (let l = 0; l < 2; l++) {
            const b = v.batch[l], m = pass === 0 ? v.mesh[l].bark : v.mesh[l].leaf;
            if (!b.n || !m) continue;
            if (pass === 0 && !this.prog.bark) continue;
            b.upload(gl);
            G.use(pass === 0 ? this.prog.bark : this.prog.leaf, u);
            gl.bindVertexArray(m.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, b.n);
          }
        }
      }
      if (this.impBatch.n) {
        this.impBatch.upload(gl);
        G.use(this.prog.impostor, { ...u, uImpA: this.impA, uImpN: this.impN, uImp: this.imp, uCell: this.cell });
        gl.bindVertexArray(this.impVao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.impBatch.n);
      }
      gl.bindVertexArray(null);
      G.setState({});
    }

    destroy() {
      const G = this.world.G, gl = G.gl;
      G.destroyTexture(this.impA);
      G.destroyTexture(this.impN);
      for (const v of this.variants) {
        for (const m of [...v.mesh.flatMap((x) => [x.bark, x.leaf]), v.shadow.bark, v.shadow.leaf]) if (m) { gl.deleteVertexArray(m.vao); m.buffers.forEach((b) => gl.deleteBuffer(b)); }
        v.batch.forEach((b) => gl.deleteBuffer(b.buf));
      }
      gl.deleteBuffer(this.impBatch.buf);
      gl.deleteVertexArray(this.impVao);
    }
  }

  const pn = (p) => v3.norm([p[0], p[1] * 0.6 + 0.35, p[2]]);

  function plantFern(R) {
    const m = new Geo(LEAF_STRIDE);
    const n = 9 + Math.floor(R() * 5);
    let a = R() * TAU;
    for (let i = 0; i < n; i++) {
      a += 2.39996 + (R() - 0.5) * 0.9;
      const young = i === n - 1, dead = i < 2 || (i < 4 && R() < 0.3);
      const L = young ? 0.3 + R() * 0.12 : 0.4 + R() * 0.55, W = L * (young ? 0.16 : 0.3 + R() * 0.1);
      const el0 = young ? 1.35 : dead ? 0.15 + R() * 0.3 : 0.6 + R() * 0.8;
      const fall = young ? -2.6 : dead ? el0 + 0.2 : el0 + 0.3 + R() * 0.6;
      const S = 8, pts = [], widths = [], sides = [];
      let p = [Math.cos(a) * 0.04, 0.02, Math.sin(a) * 0.04];
      for (let k = 0; k <= S; k++) {
        const s = k / S;
        pts.push(p);
        widths.push(W);
        const roll = (R() - 0.5) * 0.25;
        sides.push([-Math.sin(a), roll, Math.cos(a)]);
        const el = el0 - (young ? s * s * s : s) * fall;
        p = v3.add(p, v3.scale(dirOf(a + (R() - 0.5) * 0.2, el), L / S));
        if (p[1] < 0.015) p[1] = 0.015;
      }
      strip(m, pts, widths, sides, { layer: dead ? LAYER.fernDry : LAYER.fern, fold: 0.16, cup: 0.35, sway: dead ? 0.01 : 0.06, flutter: dead ? 0.1 : 0.6, phase: R() * TAU, rnd: R(), crown: 0.12, ao: (s) => 0.3 + 0.7 * sstep(0, 0.75, s) });
    }
    return { geo: m, radius: 0.6 };
  }

  function plantForbs(R) {
    const m = new Geo(LEAF_STRIDE);
    for (let i = 0, n = 9 + Math.floor(R() * 8); i < n; i++) {
      const a = R() * TAU, r = Math.sqrt(R()) * 0.24, head = [Math.cos(a) * r, 0.025 + 0.06 * R(), Math.sin(a) * r];
      const size = 0.018 + 0.016 * R(), turn = R() * TAU, tone = R();
      for (let k = 0; k < 3; k++) {
        const b = turn + (k / 3) * TAU, U = [Math.cos(b) * size, size * (0.1 + 0.3 * R()), Math.sin(b) * size];
        card(m, head, U, [-Math.sin(b) * size * 1.05, 0, Math.cos(b) * size * 1.05], { layer: LAYER.broad, uv: [0.1, 0, 1, 1], nrm: pn, ao: () => 0.65 + 2 * head[1], sway: () => [0, 0.008], phase: a, rnd: tone, crown: 0.3 });
      }
    }
    for (let i = 0, n = 5 + Math.floor(R() * 6); i < n; i++) {
      const a = i * 2.39996 + R(), L = 0.05 + 0.07 * R();
      const U = [Math.cos(a) * L, L * (0.15 + 0.5 * R()), Math.sin(a) * L];
      card(m, [Math.cos(a) * 0.02, 0.008, Math.sin(a) * 0.02], U, [-Math.sin(a) * L * 0.55, 0, Math.cos(a) * L * 0.55], { layer: LAYER.broad, nrm: pn, ao: () => 0.6, sway: () => [0, 0.006], phase: a, rnd: R(), crown: 0.25, lift: [0, L * 0.12, 0] });
    }
    return { geo: m, radius: 0.3 };
  }

  function plantHedge(R, H, sapling) {
    const m = new Geo(LEAF_STRIDE);
    const half = sapling ? 0.45 : 0.62, wide = sapling ? 0.45 : 0.46, ph = R() * TAU;
    const stemTo = (x, z, h, w) => {
      const mid = [x + (R() - 0.5) * 0.2, h * 0.5, z + (R() - 0.5) * 0.2], tip = [x + (R() - 0.5) * 0.35, h, z + (R() - 0.5) * 0.35];
      const side = [Math.cos(ph + x * 9), 0, Math.sin(ph + x * 9)];
      strip(m, [[x, -0.04, z], mid, tip], [w, w * 0.65, w * 0.25], [side, side, side], { layer: LAYER.stem, sway: 0.015, phase: ph, rnd: R(), ao: (s) => 0.35 + 0.45 * s });
      strip(m, [[x, -0.04, z], mid, tip], [w, w * 0.65, w * 0.25], [[-side[2], 0, side[0]], [-side[2], 0, side[0]], [-side[2], 0, side[0]]], { layer: LAYER.stem, sway: 0.015, phase: ph, rnd: R(), ao: (s) => 0.35 + 0.45 * s });
    };
    if (sapling) stemTo(0, 0, H * 0.85, 0.075);
    else for (let k = 0; k < 7; k++) stemTo(((k + R()) / 7 - 0.5) * half * 1.8, (R() - 0.5) * wide, H * (0.55 + 0.35 * R()), 0.035 + 0.025 * R());
    const lo = sapling ? H * 0.42 : 0.04;
    const topAt = (x) => (sapling ? H : H * (0.88 + 0.14 * Math.sin(x * 6.5 + ph) + 0.09 * Math.sin(x * 15 + ph * 2)));
    const nrm = (p) => v3.norm([sapling ? p[0] / half : (p[0] / half) * 0.25, sapling ? ((p[1] - (lo + H) / 2) / (H - lo)) * 2 + 0.3 : (p[1] / H - 0.45) * 1.5, p[2] / wide]);
    const lumps = Array.from({ length: 9 }, () => [(R() - 0.5) * 2 * half, lo + R() * (H - lo), (R() < 0.5 ? -1 : 1) * wide * (0.6 + 0.4 * R()), 0.14 + 0.16 * R()]);
    for (let i = 0, n = sapling ? 300 : Math.round(380 + 110 * H); i < n; i++) {
      let p, q;
      if (i % 2) {
        const c = lumps[i % lumps.length];
        const d = v3.norm([R() - 0.5, R() - 0.5, R() - 0.5]), r = c[3] * Math.pow(R(), 0.4);
        p = [c[0] + d[0] * r, clamp(c[1] + d[1] * r, 0.03, topAt(c[0]) + 0.12), c[2] + d[2] * r];
        q = 0.35 + 0.65 * sstep(-0.6, 0.7, d[1] * 0.7 + d[2] * Math.sign(c[2]) * 0.7);
      } else {
        const x = (R() - 0.5) * 2 * half, y = lerp(lo, topAt(x), Math.pow(R(), 0.85));
        const w = wide * (sapling ? Math.sin(Math.PI * clamp((y - lo) / (H - lo) * 0.85 + 0.08, 0, 1)) : 1 - 0.35 * sstep(0.6, 1.0, y / H) + 0.12 * Math.sin(y * 7 + x * 5 + ph));
        const z = (R() < 0.5 ? -1 : 1) * w * (0.35 + 0.65 * Math.sqrt(R()));
        p = [x, y, z];
        q = 0.3 + 0.7 * sstep(0.35, 1.0, Math.max(Math.abs(z) / wide, y / topAt(x)));
      }
      const out = nrm(p);
      const U0 = v3.norm([out[0] * 0.5 + (R() - 0.5), out[1] * 0.4 + 0.35 + (R() - 0.5), out[2] * 0.7 + (R() - 0.5)]);
      const len = 0.15 * (0.75 + 0.5 * R());
      const ao = q * (0.45 + 0.55 * sstep(0.0, 0.55, p[1] / H));
      card(m, v3.sub(p, v3.scale(U0, len * 0.4)), v3.scale(U0, len), v3.scale(rotAxis(anyPerp(U0), U0, (R() - 0.5) * 2.6), len * 0.9), { layer: LAYER.shrub, nrm: () => out, ao: () => ao, sway: (v) => [0, 0.03 * clamp(v[1] / 2, 0, 1)], phase: R() * TAU, flutter: 0.45, rnd: R(), crown: 0.45 });
    }
    for (let i = 0; i < (sapling ? 14 : 34); i++) {
      const x = (R() - 0.5) * 2 * half * 0.9, up = i % 3 === 0, z = (R() < 0.5 ? -1 : 1) * wide * 0.6;
      const base = up ? [x, topAt(x) * 0.82, z * 0.4] : [x, lo + R() * (H - lo) * 0.85, z];
      const U = v3.scale(v3.norm([(R() - 0.5) * 0.8, up ? 1 : (R() - 0.3) * 0.7, up ? (R() - 0.5) * 0.6 : Math.sign(z)]), 0.24 + 0.22 * R());
      card(m, base, U, v3.scale(rotAxis(anyPerp(U), v3.norm(U), R() * TAU), v3.len(U) * 0.7), { layer: LAYER.twigs, nrm: pn, ao: () => 0.7, sway: (v) => [0, 0.035 * clamp(v[1] / 2, 0, 1)], phase: R() * TAU, rnd: R(), crown: 0.25 });
    }
    return { geo: m, radius: 0.62 };
  }

  function plantBroad(R) {
    const m = new Geo(LEAF_STRIDE);
    const n = 8 + Math.floor(R() * 5);
    let a = R() * TAU;
    for (let i = 0; i < n; i++) {
      a += 2.39996 + (R() - 0.5) * 0.6;
      const stalk = 0.07 + R() * 0.2, L = 0.17 + R() * 0.2, W = L * (0.7 + 0.15 * R());
      const base = [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], head = [Math.cos(a) * stalk * 0.8, stalk, Math.sin(a) * stalk * 0.8];
      const side = [-Math.sin(a), 0, Math.cos(a)];
      strip(m, [base, v3.lerp(base, head, 0.5), head], [0.014, 0.012, 0.01], [side, side, side], { layer: LAYER.stem, sway: 0.02, phase: a, rnd: R(), ao: (s) => 0.35 + 0.4 * s });
      const S = 5, pts = [], widths = [], sides = [];
      let p = head;
      const el0 = 0.35 + R() * 0.45, tilt = (R() - 0.5) * 0.5;
      for (let k = 0; k <= S; k++) {
        const s = k / S;
        pts.push(p); widths.push(W); sides.push([side[0], tilt, side[2]]);
        p = v3.add(p, v3.scale(dirOf(a, el0 - s * (el0 + 0.7)), L * 1.15 / S));
      }
      strip(m, pts, widths, sides, { layer: LAYER.broad, fold: 0.18, cup: 0.42, sway: 0.035, flutter: 0.5, phase: R() * TAU, rnd: R(), crown: 0.1, ao: (s) => 0.55 + 0.45 * s });
    }
    return { geo: m, radius: 0.42 };
  }

  function plantBush(R, o) {
    const m = new Geo(LEAF_STRIDE);
    const rx = o.rx[0] + R() * (o.rx[1] - o.rx[0]), ry = o.ry[0] + R() * (o.ry[1] - o.ry[0]);
    const c = [0, ry * o.lift, 0];
    const nrm = (p) => v3.norm([(p[0] - c[0]) / rx, (p[1] - c[1]) / ry + 0.3, (p[2] - c[2]) / rx]);
    const ao = (p) => 0.22 + 0.78 * sstep(0.2, 1.05, Math.hypot(p[0] / rx, (p[1] - c[1] * 0.3) / (ry + c[1]) * 1.25, p[2] / rx));
    for (let k = 0; k < o.stems; k++) {
      const a = (k / o.stems) * TAU + R(), el = 0.5 + R() * 0.9;
      const tip = [Math.cos(a) * Math.cos(el) * rx * 0.85, Math.sin(el) * ry * 1.3, Math.sin(a) * Math.cos(el) * rx * 0.85];
      const mid = [tip[0] * 0.35, tip[1] * 0.62, tip[2] * 0.35];
      const side = [-Math.sin(a), 0, Math.cos(a)];
      strip(m, [[0, -0.03, 0], mid, tip], [o.stem, o.stem * 0.7, o.stem * 0.35], [side, side, side], { layer: o.stemLayer ?? LAYER.stem, sway: 0.03, phase: a, rnd: R(), ao: (s) => 0.3 + 0.5 * s });
    }
    for (let i = 0; i < o.cards; i++) {
      const u = R() * 1.25 - 0.3, a = R() * TAU, s = Math.sqrt(Math.max(0, 1 - u * u));
      const d = [Math.cos(a) * s, u, Math.sin(a) * s];
      const k = 0.45 + 0.55 * Math.pow(R(), 0.5);
      const bump = 1 + 0.3 * Math.sin(a * 3 + u * 5 + R());
      const p = [c[0] + d[0] * rx * k * bump, Math.max(0.02, c[1] + d[1] * ry * k * bump), c[2] + d[2] * rx * k * bump];
      const U0 = v3.norm([d[0] * o.out + (R() - 0.5) * 0.8, d[1] * 0.5 + o.upward + (R() - 0.5) * 0.6, d[2] * o.out + (R() - 0.5) * 0.8]);
      const len = o.size * (0.7 + 0.6 * R());
      const W = v3.scale(rotAxis(anyPerp(U0), U0, (R() - 0.5) * 2.6), len * o.aspect);
      card(m, v3.sub(p, v3.scale(U0, len * 0.4)), v3.scale(U0, len), W, { layer: o.layer, nrm, ao, sway: (q) => [0, 0.05 * clamp(q[1] / (ry * 2), 0, 1)], phase: R() * TAU, flutter: 0.45, rnd: R(), crown: 0.55 });
    }
    for (let i = 0; i < (o.twigs || 0); i++) {
      const a = R() * TAU, el = 0.2 + R() * 1.0, len = rx * (0.55 + 0.6 * R());
      const U = v3.scale(dirOf(a, el), len);
      card(m, [Math.cos(a) * 0.04, 0.0, Math.sin(a) * 0.04], U, v3.scale(rotAxis(anyPerp(U), v3.norm(U), R() * TAU), len * 0.75), { layer: LAYER.twigs, nrm, ao: (q) => 0.35 + 0.5 * clamp(q[1] / (ry + 0.1), 0, 1), sway: (q) => [0, 0.03 * clamp(q[1] / (ry * 2), 0, 1)], phase: R() * TAU, rnd: R(), crown: 0.35 });
    }
    return { geo: m, radius: rx };
  }

  function plantFlowers(R, kind) {
    const m = new Geo(LEAF_STRIDE);
    const n = 8 + Math.floor(R() * 11);
    const cell = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]][kind];
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, r = Math.sqrt(R()) * 0.3;
      const base = [Math.cos(a) * r, 0, Math.sin(a) * r];
      const hgt = 0.17 + R() * 0.24, lx = (R() - 0.5) * 0.1, lz = (R() - 0.5) * 0.1;
      const head = [base[0] + lx, hgt, base[2] + lz];
      const side = [-Math.sin(a), 0, Math.cos(a)];
      strip(m, [base, [base[0] + lx * 0.3, hgt * 0.6, base[2] + lz * 0.3], head], [0.006, 0.005, 0.004], [side, side, side], { layer: LAYER.stem, sway: 0.08, phase: a, rnd: R(), ao: (s) => 0.4 + 0.6 * s });
      const size = (kind === 3 ? 0.085 : 0.054) * (0.75 + 0.55 * R());
      const nn = v3.norm([lx * 3 + (R() - 0.5) * 0.7, 1, lz * 3 + (R() - 0.5) * 0.7]);
      const U = v3.scale(anyPerp(nn), size), W = v3.scale(v3.norm(v3.cross(nn, U)), size);
      card(m, v3.sub(head, v3.scale(U, 0.5)), U, W, { layer: LAYER.flowers, uv: [cell[0], cell[1], cell[0] + 0.5, cell[1] + 0.5], nrm: () => nn, ao: () => 1, sway: () => [0, 0.08], phase: a, flutter: 0.35, rnd: R(), crown: 0.7 });
    }
    for (let i = 0; i < 6; i++) {
      const a = R() * TAU, len = 0.07 + R() * 0.07;
      const U0 = v3.norm([Math.cos(a), 0.55 + R() * 0.6, Math.sin(a)]);
      card(m, [Math.cos(a) * 0.04 * R(), 0, Math.sin(a) * 0.04 * R()], v3.scale(U0, len), v3.scale(anyPerp(U0), len * 0.7), { layer: LAYER.shrub, nrm: pn, ao: () => 0.6, sway: () => [0, 0.02], phase: a, rnd: R(), crown: 0.3 });
    }
    return { geo: m, radius: 0.34 };
  }

  function plantDead(R) {
    const m = new Geo(LEAF_STRIDE);
    const n = 9 + Math.floor(R() * 6);
    let a = R() * TAU;
    for (let i = 0; i < n; i++) {
      a += 2.39996;
      const el = 0.25 + R() * 1.1, len = 0.28 + R() * 0.34;
      const U = v3.scale(dirOf(a, el), len);
      card(m, [Math.cos(a) * 0.03, 0.0, Math.sin(a) * 0.03], U, v3.scale(rotAxis(anyPerp(U), v3.norm(U), R() * TAU), len * 0.8), { layer: LAYER.twigs, nrm: pn, ao: (p) => 0.45 + 0.55 * clamp(p[1] / 0.3, 0, 1), sway: (p) => [0, 0.03 * clamp(p[1] / 0.4, 0, 1)], phase: R() * TAU, rnd: R(), crown: 0.25 });
    }
    return { geo: m, radius: 0.4 };
  }

  function plantAgave(R) {
    const m = new Geo(LEAF_STRIDE);
    const n = 20 + Math.floor(R() * 10);
    let a = R() * TAU;
    for (let i = 0; i < n; i++) {
      a += 2.39996;
      const inner = i / n, el = 0.18 + 1.15 * inner + (R() - 0.5) * 0.18, L = (0.3 + 0.26 * R()) * (1 - 0.3 * inner);
      const S = 5, pts = [], widths = [], sides = [];
      let p = [Math.cos(a) * 0.04, 0.03, Math.sin(a) * 0.04];
      for (let k = 0; k <= S; k++) {
        const s = k / S;
        pts.push(p);
        widths.push(0.085 * (1 - s * s * 0.96) * (0.75 + 0.25 * Math.sin(Math.min(1, s * 2.2) * Math.PI / 2)));
        sides.push([-Math.sin(a), 0, Math.cos(a)]);
        p = v3.add(p, v3.scale(dirOf(a, el + s * 0.35), L / S));
      }
      strip(m, pts, widths, sides, { layer: LAYER.agave, fold: 0.55, cup: 0.75, sway: 0.004, phase: R(), rnd: 0.3 + 0.4 * R(), crown: 0.12, ao: (s) => 0.35 + 0.65 * sstep(0, 0.7, s) });
    }
    return { geo: m, radius: 0.45 };
  }

  const PLANTS = {
    fern: { build: (R) => plantFern(R), variants: 3, size: [0.7, 1.25], clump: 0.58, push: 0.6, shade: 0.55 },
    broadleaf: { build: (R) => plantBroad(R), variants: 2, size: [0.7, 1.3], clump: 0.6, push: 0.6, shade: 0.5 },
    shrub: { build: (R) => plantBush(R, { rx: [0.4, 0.65], ry: [0.32, 0.55], lift: 0.7, stems: 7, stem: 0.028, cards: 280, size: 0.16, aspect: 0.9, out: 1, upward: 0.3, layer: LAYER.shrub }), variants: 3, size: [0.65, 1.35], clump: 0.55, push: 0.35, shade: 0.62, power: true, dry: 0.12 },
    sage: { build: (R) => plantBush(R, { rx: [0.32, 0.52], ry: [0.2, 0.34], lift: 0.75, stems: 12, stem: 0.022, cards: 250, size: 0.115, aspect: 0.8, out: 0.7, upward: 0.65, layer: LAYER.sage, twigs: 16 }), variants: 3, size: [0.6, 1.4], clump: 0.45, push: 0.3, shade: 0.55, power: true, dry: 0.14 },
    heather: { build: (R) => plantBush(R, { rx: [0.3, 0.52], ry: [0.11, 0.2], lift: 0.55, stems: 6, stem: 0.016, cards: 170, size: 0.13, aspect: 0.72, out: 0.35, upward: 0.9, layer: LAYER.heather }), variants: 3, size: [0.7, 1.35], clump: 0.5, push: 0.5, shade: 0.6, power: true, dry: 0.12 },
    flowers: { build: (R, k) => plantFlowers(R, [0, 1, 2, 3][k % 4]), variants: 4, size: [0.75, 1.2], clump: 0.62, push: 0.85, shade: 0.2 },
    deadshrub: { build: (R) => plantDead(R), variants: 2, size: [0.7, 1.4], clump: 0.35, push: 0.4, shade: 0.35, tint: [0.5, 0.46, 0.42] },
    forbs: { build: (R) => plantForbs(R), variants: 3, size: [0.7, 1.3], clump: 0.55, push: 0.7, shade: 0.3, maxDist: 24, noShadow: true },
    hedge: { build: (R, k) => plantHedge(R, [1.05, 1.35, 1.7, 2.9][k], k === 3), variants: 4, size: [0.9, 1.1], clump: 0.4, push: 0.2, shade: 0.7 },
    agave: { build: (R) => plantAgave(R), variants: 2, size: [0.65, 1.3], clump: 0.4, push: 0.15, shade: 0.55 },
  };

  const PLANT_SETS = {
    alpine: { flowers: 0.3, shrub: 0.012, forbs: 0.9 },
    forest: { fern: 0.42, broadleaf: 0.16, shrub: 0.07, deadshrub: 0.03 },
    desert: { sage: 0.085, deadshrub: 0.035, agave: 0.014 },
    moor: { heather: 0.85, deadshrub: 0.035, shrub: 0.015 },
    farm: { flowers: 0.05, shrub: 0.006, forbs: 0.5 },
  };

  class Plants {
    constructor(world, opts) {
      const o = opts === true ? {} : opts || {};
      this.o = o;
      this.world = world;
      this.veg = vegOf(world);
      const G = world.G;
      this.classic = isClassic(world);
      this.atlas = foliageAtlas(G, this.classic);
      this.prog = vegPrograms(world);
      const set = typeof o.set === 'object' ? o.set : PLANT_SETS[o.set || 'alpine'];
      if (!set) throw new Error(`plants: unknown set "${o.set}" (have ${Object.keys(PLANT_SETS).join(', ')})`);
      this.tint = o.tint || [1, 1, 1];
      this.bleached = o.set === 'desert';
      this.maxDist = o.maxDist ?? 48;
      this._place(set);
    }

    _place(set) {
      const o = this.o, world = this.world, gl = world.G.gl;
      const center = centerOf(world, o), radius = o.radius ?? 42;
      const ti = terrainInfo(world);
      const mask = makeMask({ ...o, center });
      const trunks = world.trees?.trunks || [];
      const q = { low: 0.45, medium: 0.7, high: 1, ultra: 1.2 }[world.ctx.quality || 'high'] ?? 1;
      const kinds = Object.keys(set);
      if (o.hedges && !kinds.includes('hedge')) kinds.push('hedge');
      this.variants = [];
      this.items = [];
      for (const kind of kinds) {
        const def = PLANTS[kind];
        if (!def) throw new Error(`plants: unknown kind "${kind}" (have ${Object.keys(PLANTS).join(', ')})`);
        const R = FX.rng((o.seed ?? 1) * 6151 + kind.charCodeAt(0) * 131 + kind.length);
        const first = this.variants.length;
        for (let k = 0; k < def.variants; k++) {
          const built = def.build(R, k), g = built.geo;
          let reach = 0.5;
          for (let i = 0; i < g.v.length; i += g.stride) reach = Math.max(reach, Math.hypot(g.v[i], g.v[i + 1] - 0.3, g.v[i + 2]));
          const tint = kind === 'deadshrub' && this.bleached ? [0.85, 0.76, 0.62] : def.tint || [1, 1, 1];
          this.variants.push({ kind, def, ...built, reach, tint: this.tint.map((c, i) => c * tint[i]) });
        }
        const add = (x, z, scale, vi, turn) => {
          const n = groundNormal(world, x, z);
          if (n[1] < 0.7) return;
          const y = world.heightAt(x, z);
          if (ti && ti.layers.peak && y > ti.peak[0]) return;
          if (ti && floodAt(ti, x, z) > 0.36) return;
          for (const t of trunks) if ((x - t[0]) ** 2 + (z - t[1]) ** 2 < t[2] * t[2]) return;
          const yaw = turn ?? R() * TAU;
          let rnd = R();
          if (def.dry && !this.classic && hash3(Math.round(x * 97), Math.round(z * 97), 5)[0] < def.dry) rnd += 1;
          this.items.push({ x, y: y - 0.025 * scale, z, scale, c: Math.cos(yaw), s: Math.sin(yaw), rnd, vi, push: def.push });
          this.veg.splat(0, x, z, this.variants[vi].radius * scale * 1.05, def.shade);
        };
        const per = (set[kind] || 0) * (o.density ?? 1) * q;
        if (per > 0) {
          const spacing = 1 / Math.sqrt(per / def.clump), n = Math.ceil(radius / spacing);
          for (let j = -n; j <= n; j++) {
            for (let i = -n; i <= n; i++) {
              const x = center[0] + (i + (R() - 0.5) * 0.95) * spacing, z = center[1] + (j + (R() - 0.5) * 0.95) * spacing;
              const sc = R(), pick = R();
              const dc = Math.hypot(x - center[0], z - center[1]);
              if (dc > radius * (0.8 + 0.3 * vn(x * 0.11, z * 0.11, 43))) continue;
              const drift = vn(x * 0.16, z * 0.16, 47 + kind.length * 3 + kind.charCodeAt(0)) * 0.7 + vn(x * 0.55, z * 0.55, 53 + kind.length) * 0.3;
              if (drift < 1 - def.clump) continue;
              if (pick > mask(x, z)) continue;
              const hue = Math.floor(vn(x * 0.11, z * 0.11, 59) * 9.7) % def.variants;
              const vi = first + (kind === 'flowers' ? hue : Math.floor(R() * def.variants));
              const size = def.power && !this.classic ? def.size[0] * 0.85 * Math.pow((def.size[1] * 1.2) / (def.size[0] * 0.85), Math.pow(sc, 1.6)) : lerp(def.size[0], def.size[1], sc * sc);
              add(x, z, size * (o.scale ?? 1), vi);
            }
          }
        }
        if (kind === 'hedge') {
          for (const h of o.hedges || []) {
            const len = Math.hypot(h[2] - h[0], h[3] - h[1]), w = h[4] ?? 1.4, ux = (h[2] - h[0]) / len, uz = (h[3] - h[1]) / len;
            const turn = Math.atan2(-uz, ux);
            for (let d = 0.3; d < len; d += 0.62) {
              const tall = vn(d * 0.27, h[0], 71) * 0.75 + vn(d * 0.9, h[1], 72) * 0.25;
              if (vn(d * 0.42, h[0] + h[1], 73) > 0.83) continue;
              const side = (vn(d * 0.5, h[0], 74) - 0.5) * w * 0.5 + (R() - 0.5) * 0.14;
              const x = h[0] + ux * d - uz * side, z = h[1] + uz * d + ux * side;
              add(x, z, lerp(0.88, 1.14, R()) * clamp(w / 1.5, 0.8, 1.25), first + (tall < 0.4 ? 0 : tall < 0.6 ? 1 : 2), turn + (R() < 0.5 ? Math.PI : 0) + (R() - 0.5) * 0.3);
              if (R() < 0.06) add(x + (R() - 0.5) * 0.3, z + (R() - 0.5) * 0.3, 0.85 + 0.4 * R(), first + 3);
            }
          }
        }
      }
      for (const [vi, v] of this.variants.entries()) {
        const n = this.items.filter((p) => p.vi === vi).length;
        v.batch = new Batch(gl, n);
        v.shadowBatch = new Batch(gl, n);
        v.mesh = vao(gl, v.geo, LEAF_SIZES, v.batch.buf);
        v.shadowMesh = vao(gl, v.geo, LEAF_SIZES, v.shadowBatch.buf);
        v.geo = null;
      }
    }

    _uniforms(world) {
      return { ...world.uniforms(), ...this.veg.uniforms(), uFol: this.atlas.albedo, uFolN: this.atlas.normal, uTint: this.tint, uSnow: this.o.snow ?? 0 };
    }

    _drawList(world, key, meshKey, prog, u) {
      const G = world.G, gl = G.gl;
      for (const v of this.variants) {
        const b = v[key];
        if (!b.n) continue;
        b.upload(gl);
        G.use(prog, { ...u, uTint: v.tint });
        gl.bindVertexArray(v[meshKey].vao);
        gl.drawElementsInstanced(gl.TRIANGLES, v[meshKey].count, gl.UNSIGNED_INT, 0, b.n);
      }
      gl.bindVertexArray(null);
    }

    drawShadow(world, f) {
      if (this.o.shadows === false || !world.shadow) return;
      const lit = frustum(world.shadow.vp);
      for (const v of this.variants) v.shadowBatch.n = 0;
      for (const p of this.items) {
        const v = this.variants[p.vi];
        if (v.def.noShadow || !sphereVisible(lit, p.x, p.y + 0.3 * p.scale, p.z, p.scale * v.reach)) continue;
        v.shadowBatch.push(p.x, p.y, p.z, p.scale, p.c, p.s, p.rnd, p.push);
      }
      const u = { ...this._uniforms(world), uViewProj: world.shadow.vp, uCamPos: f.camera.eye };
      delete u.uShadowMap;
      this._drawList(world, 'shadowBatch', 'shadowMesh', this.prog.leafDepth, u);
    }

    draw(world, f) {
      this.veg.frame(world, f);
      const G = world.G, cam = f.camera, planes = frustum(cam.viewProj), far = this.maxDist;
      for (const v of this.variants) v.batch.n = 0;
      for (const p of this.items) {
        const v = this.variants[p.vi];
        const d = Math.hypot(p.x - cam.eye[0], p.y - cam.eye[1], p.z - cam.eye[2]), end = Math.min(far, v.def.maxDist ?? far);
        const size = (1 - sstep(end * 0.78, end, d)) * lerp(0.25, 1, sstep(0.7, 2.4, Math.hypot(p.x - cam.eye[0], p.z - cam.eye[2])));
        if (size <= 0.02 || !sphereVisible(planes, p.x, p.y + 0.3 * p.scale, p.z, p.scale * v.reach)) continue;
        v.batch.push(p.x, p.y, p.z, p.scale * size * (v.kind === 'flowers' ? lerp(1, 0.72, sstep(9, 32, d)) : 1), p.c, p.s, p.rnd, p.push);
      }
      G.bind(f.scene);
      G.setState({ depthTest: true, depthWrite: true });
      this._drawList(world, 'batch', 'mesh', this.prog.leaf, { ...this._uniforms(world), ...cam.uniforms(f.width, f.height), uOccShield: occShield(f) });
      G.setState({});
    }

    destroy() {
      const gl = this.world.G.gl;
      for (const v of this.variants) {
        for (const m of [v.mesh, v.shadowMesh]) { gl.deleteVertexArray(m.vao); m.buffers.forEach((b) => gl.deleteBuffer(b)); }
        gl.deleteBuffer(v.batch.buf);
        gl.deleteBuffer(v.shadowBatch.buf);
      }
    }
  }

  FX.worldItem('trees', { order: 2.5, materials: () => ['bark'], create: (world, o) => new Trees(world, o) });
  FX.worldItem('plants', { order: 3, create: (world, o) => new Plants(world, o) });
  FX.worldItem('grass', { order: 3.5, create: (world, o) => new Grass(world, o) });

  FX.vegetation = {
    grass: Object.keys(GRASS), trees: Object.keys(TREES), plants: Object.keys(PLANTS), plantSets: Object.keys(PLANT_SETS),
    destroy(world) {
      for (const it of world.items) if (it instanceof Grass || it instanceof Trees || it instanceof Plants) it.destroy();
      world.veg?.destroy();
    },
  };
})();
