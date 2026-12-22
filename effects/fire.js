(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;
  const TAU = Math.PI * 2;

  const LOGS = 10, RUBBLE = 6;

  const MEDIUM = `
#include <fxdetail>
#include <noisetex>
uniform float uDensity;
uniform vec3 uAlbedo;
uniform float uFireT;
uniform vec4 uShape;
uniform vec4 uGain;
uniform vec4 uCraft;
uniform vec4 uCraft2;
uniform vec4 uCraft3;
uniform vec4 uPuff;
uniform float uBlue;
uniform vec4 uSmoke;
uniform float uPlume;
uniform float uFine;
uniform float uCheap;
uniform vec4 uTongue[6];
uniform vec4 uTall;
uniform vec4 uHue;
uniform vec4 uFront[4];
uniform vec4 uWhole;
float plume(vec3 p, vec2 q, float choke){
  vec3 c = vec3(p.x * 0.34, p.y * 0.3 - uFireT * 0.375, p.z * 0.34);
  vec3 bend = textureLod(uCurl, c + 0.21, 0.0).xyz - 0.5, fine = textureLod(uCurl, c * 3.0 + vec3(0.4, -uFireT * 0.25, 0.7), 0.0).xyz - 0.5;
  float body = smoothstep(1.2, 0.1, length(q + bend.xz * 2.1 * smoothstep(2.0, 3.0, p.y)));
  vec3 w = vec3(p.x * 0.95, p.y * 0.52 - uFireT * 0.75, p.z * 0.95) + bend * vec3(0.42, 0.2, 0.42) + fine * vec3(0.16, 0.08, 0.16);
  float n1 = textureLod(uNoise, w, 0.0).r, n2 = textureLod(uNoise, w * vec3(2.3, 2.0, 2.3) + vec3(0.37, -uFireT * 0.5, 0.11), 0.0).r;
  float n = n1 * 0.66 + n2 * 0.34;
  return smoothstep(0.0, 0.27, n - (0.93 - (0.4 + 0.08 * choke) * body)) * smoothstep(0.02, 0.3, body);
}
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  vec3 u = (p - uDomMin) / uDomSize;
  float wall = min(min(u.x, 1.0 - u.x), min(u.z, 1.0 - u.z));
  float edge = smoothstep(0.0, 0.15, wall + (fxDetail.x - 0.5) * 0.09) * smoothstep(0.0, 0.12, 1.0 - u.y);

  float smoke = 0.0;
  vec3 smokeLight = vec3(0.0);
  if (p.y > 1.8){
    float up = p.y - 1.9;
    vec2 off = p.xz - vec2(0.11 * up + 0.05 * up * abs(up), -0.05 * up);
    float R = 0.2 + 0.17 * max(up, 0.0);
    if (dot(off, off) < 2.6 * R * R){
      float dens, under = 0.35, rim = 0.5;
      float body = smoothstep(1.25, 0.15, length(off) / R);
      float choke = smoothstep(3.3, 3.6, mod(uFireT, 8.0)) * (1.0 - smoothstep(4.0, 4.7, mod(uFireT, 8.0)));
      if (uCheap > 0.5) dens = 0.3 * body;
      else {
        dens = plume(p, off / R, choke);
        if (dens > 0.004){
          vec3 q1 = p - vec3(0.0, 0.17, 0.0), q2 = p + vec3(-0.15, 0.1, -0.08);
          under = exp(-3.4 * plume(q1, (q1.xz - vec2(0.11, -0.05) * (up - 0.17)) / R, choke));
          rim = exp(-3.0 * plume(q2, (q2.xz - vec2(0.11, -0.05) * (up + 0.1)) / R, choke));
        }
      }
      dens *= smoothstep(1.95, 2.55, p.y + 0.35 * uPuff.z) * mix(1.0, 0.5, smoothstep(2.6, 3.7, p.y)) * smoothstep(4.14, 3.5, p.y);
      smoke = uTall.w * uPlume * dens * edge * (1.0 + 0.7 * choke - 0.3 * uPuff.z) * (1.0 - smoothstep(0.2, 0.65, s.x));
      float e = 1.0 / (1.0 + 3.2 * sq(max(p.y - 2.05 - 0.3 * uPuff.z, 0.0)));
      smokeLight = vec3(1.0, 0.6, 0.31) * uSmoke.x * e * (0.2 + 0.8 * under) * (0.75 + 0.5 * uPuff.z) + vec3(0.6, 0.68, 0.84) * uSmoke.y * (0.3 + 0.7 * rim);
    }
  }
  sigmaT = smoke;
  albedo = uAlbedo * 0.7;
  emission = smokeLight * smoke;
  if (s.x < 0.25 && s.w < 0.02 && (s.y < 0.02 || p.y > 1.36)) return;

  float rr = length(p.xz);
  float basket = 0.44 + clamp(p.y - 0.8, 0.0, 0.38) * 0.79;
  edge *= mix(1.0, smoothstep(basket + 0.03, basket - 0.08, rr), smoothstep(1.3, 1.16, p.y));
  edge *= smoothstep(0.98, 1.14, p.y);
  float ys = p.y > 1.3 ? 1.3 + (p.y - 1.3) * 0.65 : p.y;
  if (p.y > 1.16){
    float rm = 0.64 + 0.09 * uPuff.z - (0.46 - 0.05 * uPuff.z) * max(ys - 1.25, 0.0);
    float ragged = (textureLod(uNoise, vec3(p.x * 1.4, p.y * 0.9 - uFireT * 1.25, p.z * 1.4) + 0.43, 0.0).b - 0.5) * 0.42
                 + (textureLod(uNoise, vec3(p.x * 2.8, p.y * 1.75 - uFireT * 2.5, p.z * 2.8) + 0.13, 0.0).b - 0.5) * 0.14;
    edge *= smoothstep(rm + 0.08, rm - 0.06, rr + ragged);
  }
  float warm = smoothstep(0.1, 0.8, s.x);
  float lo = uShape.x + 0.15 * smoothstep(2.2, 3.1, ys) + mix(0.2, 0.36, smoothstep(0.05, 0.6, uPuff.z)) * smoothstep(1.8, 2.45, ys), hi = uShape.y;
  float lift = 0.2 * uPuff.z;

  if (uCheap > 0.5){
    float T = s.x * edge;
    float body = smoothstep(lo, lo + 0.3, T);
    vec3 c = blackbodyColor(mix(1300.0, 1850.0, smoothstep(lo, hi, T))) * uGain.x * 0.55 * body;
    float fe = uGain.z * 0.6 * body;
    albedo = uAlbedo * sigmaT / max(sigmaT + fe, 1e-4);
    sigmaT += fe;
    emission += c * (fe + uGain.y * body);
    return;
  }

  float h = max(p.y - 0.86, 0.02);
  float rise = 2.2 * sqrt(h) - uFireT * 2.0;
  vec3 q = vec3(p.x * 1.2, rise * uCraft2.y * 0.66666667, p.z * 1.2);
  vec3 fold = textureLod(uCurl, q * vec3(0.45, 0.25, 0.45) + vec3(0.13, -uFireT * 0.5, 0.57), 0.0).xyz - 0.5;
  vec3 fold2 = textureLod(uCurl, q * vec3(1.35, 0.75, 1.35) + vec3(0.61, -uFireT * 1.25, 0.29), 0.0).xyz - 0.5;
  q += fold * 1.45 + fold2 * 0.55;
  vec4 a = textureLod(uNoise, q, 0.0);
  vec4 b = textureLod(uNoise, q * vec3(1.6, 1.5, 1.6) + vec3(0.37, -uFireT * 1.5, 0.71), 0.0);
  float fil = (a.b - 0.5) * 0.96;
  float lobes = textureLod(uNoise, vec3(p.x * 1.3, rise * 0.625, p.z * 1.3) + fold * 0.25, 0.0).r;

  float fhalf = mix(1.0, 0.75, smoothstep(1.6, 1.8, p.y));
  float T = s.x * (1.0 + fil * uShape.z * 0.45 * fhalf) * mix(0.84, 1.18, smoothstep(0.3, 0.72, lobes));
  T += (fxDetail.y - 0.5) * uShape.w * warm * fhalf;

  float up = smoothstep(1.22, 1.6, p.y);
  float heart = 0.0;
  float whole = 0.0;
  if (up > 0.0 && s.x > 0.1){
    vec2 w = p.xz + fold.xz * uTall.x + (a.gr - 0.5) * 0.06;
    float tongue = 0.0, reach = 0.0;
    for (int i = 0; i < 6; i++){
      vec4 g = uTongue[i];
      float k = (p.y - 1.18) / max(g.z - 1.18, 0.2);
      if (k >= 1.48) continue;
      float rad = g.w * sqrt(max(1.0 - 0.78 * k * k, 0.03)) * (1.0 - 0.48 * smoothstep(0.35, 1.05, k));
      float m = smoothstep(rad * 1.15, rad * 0.4, length(w - g.xy * (1.0 - 0.18 * k)));
      tongue = max(tongue, m * smoothstep(1.3, 0.72, k + 0.35 * (a.r - 0.5)));
      reach = max(reach, m * smoothstep(1.1, 0.5, k));
    }
    if (uWhole.z > 0.0) whole = uWhole.z * smoothstep(0.17, 0.06, length(w - uWhole.xy)) * smoothstep(1.38, 1.76, p.y + (a.r - 0.5) * 0.3 + fold.y * 0.2) * smoothstep(2.4, 1.95, p.y);
    tongue = max(tongue, whole * uWhole.w);
    reach = max(reach, whole * uWhole.w);
    float fill = mix(uTall.y + 0.12 * (1.0 - smoothstep(1.45, 1.75, p.y)), 0.45, uPuff.z)
               * (1.0 - 0.6 * smoothstep(1.5, 2.2, p.y));
    T *= mix(1.0, fill + (1.18 - fill) * tongue, up);
    T += uTall.z * reach * up * warm * (0.35 + 1.3 * lobes);
    heart = tongue * up;
  }

  T *= 1.0 + 0.35 * uPuff.z * smoothstep(1.5, 2.3, ys);
  T *= 1.0 + 1.5 * (1.0 - smoothstep(0.0, 0.3, uPuff.w) * (1.0 - smoothstep(0.9, 1.9, uPuff.w))) * smoothstep(1.3, 1.95, ys);

  float eased = (1.0 - 0.4 * heart * (1.0 - smoothstep(1.5, 2.0, ys))) * (1.0 - whole);
  vec3 bq = vec3(p.x * 1.6, rise * 0.375, p.z * 0.875) + fold * 0.68 + fold2 * 0.15;
  float cleft = textureLod(uNoise, bq + vec3(0.21, 0.0, 0.64), 0.0).b + (a.b - 0.5) * 0.06;
  T *= 1.0 - uCraft2.x * (1.0 + 0.3 * uPuff.z) * eased * smoothstep(0.55, 0.4, cleft)
     * mix(mix(0.4, 0.72, uPuff.z), 1.0, smoothstep(1.2, 1.85, ys));
  if (p.y > 1.3){
    float ln = textureLod(uNoise, vec3(p.x * 1.9, rise * 0.3125, p.z * 0.9) + fold * 0.68 + fold2 * 0.16 + 0.37, 0.0).b + (a.b - 0.5) * 0.05;
    T *= 1.0 - mix(0.66, 0.6, uPuff.z) * eased * smoothstep(0.55, 0.42, ln) * smoothstep(mix(1.3, 1.24, uPuff.z), mix(1.82, 1.64, uPuff.z), p.y);
  }

  float az = atan(p.z, p.x + 1e-5);
  float wave = sin(uPuff.x - 5.0 * (p.y - 1.25) + 1.4 * sin(2.0 * az + 0.7) + (a.g - 0.5) * 2.2);
  float neck = smoothstep(0.45, 0.95, wave) * smoothstep(1.3, 1.55, p.y) * smoothstep(2.6, 2.1, ys) * smoothstep(0.05, 0.3, rr) * (1.0 - whole);
  T *= 1.0 - uPuff.y * neck * (1.0 - 0.5 * uPuff.z);

  if (ys > 1.75) T -= 0.9 * smoothstep(0.5, 0.74, textureLod(uNoise, vec3(p.x * 1.7, rise * 0.625, p.z * 1.7) + fold * 0.3 + 0.47, 0.0).g)
                      * smoothstep(1.75 + lift, 2.7 + lift, ys) * (1.0 - 0.75 * heart * smoothstep(2.35, 2.0, ys));
  if (ys > 1.55){
    float fr = b.a;
    if (uFine > 0.5) fr = textureLod(uNoise, vec3(p.x * 1.2, rise * 0.875, p.z * 1.2) + fold * 0.6 + 0.29, 0.0).g;
    T -= 0.2 * smoothstep(0.5, 0.76, fr) * smoothstep(1.55, 2.0, ys) * smoothstep(lo + 0.75, lo + 0.25, T);
  }
  if (ys > 1.8){
    float hn = b.g, st = b.r;
    if (uFine > 0.5){
      hn = textureLod(uNoise, vec3(p.x * 2.6, uFireT * 0.875 - p.y * 0.9, p.z * 2.4) + fold * 0.6 + fold2 * 0.25 + 0.19, 0.0).g;
      st = textureLod(uNoise, vec3(p.x * 2.1, rise * 1.25, p.z * 2.1) + fold * 0.8 + fold2 * 0.3 + 0.71, 0.0).b;
    }
    T -= 0.900 * smoothstep(1.65 + 1.1 * hn + lift, 1.95 + 1.1 * hn + lift, ys);
    T -= 0.120 * smoothstep(0.46, 0.72, st) * smoothstep(1.85, 2.2, ys);
  }
  T -= 0.35 * (1.0 - fxDetail.z) * smoothstep(1.95, 2.85, ys);
  float cone = min(max(0.74 - mix(0.25, 0.42, smoothstep(1.2, 1.3, ys)) * (1.0 + 0.6 * uPuff.z) * (ys - 1.25), 0.19 - 0.08 * uPuff.z) * (0.55 + 0.95 * lobes) + 0.08 * uPuff.z, 0.5 + 0.06 * uPuff.z);
  T *= 1.0 - 0.85 * smoothstep(cone * (0.6 + 0.08 * uPuff.z), cone + 0.18, rr) * smoothstep(1.22, 1.7, ys);
  float taper = mix(0.53, 0.09, smoothstep(1.22, 2.45, p.y)) * (0.7 + 0.6 * lobes) + 0.03 * uPuff.z;
  T *= 1.0 - 0.75 * smoothstep(taper, taper + 0.14, length(p.xz * vec2(1.0, 0.7)) + (a.b - 0.5) * 0.24 + (lobes - 0.5) * 0.2) * smoothstep(1.24, 1.52, p.y) * (1.0 - 0.45 * heart);
  T *= 1.0 - 0.85 * smoothstep(0.5, 0.64, rr) * smoothstep(1.26, 1.4, p.y) * (1.0 - smoothstep(1.75, 1.95, p.y));
  {
    float own = textureLod(uNoise, vec3(p.x * 1.5, p.y * 0.42 - uFireT * 0.875, p.z * 1.5) + fold * 0.35 + 0.57, 0.0).b - 0.5
              + 0.45 * (textureLod(uNoise, vec3(p.x * 3.3, p.y * 0.9 - uFireT * 1.75, p.z * 3.3) + fold2 * 0.4 + 0.19, 0.0).b - 0.5);
    float ends = 2.62 - 2.7 * rr + 2.3 * own + 0.4 * uPuff.z;
    T *= 1.0 - 0.94 * smoothstep(0.09, 0.2, rr) * smoothstep(-0.04, 0.2, p.y - ends) * smoothstep(1.3, 1.44, p.y);
    T *= 1.0 - 0.92 * smoothstep(0.34, 0.46, rr) * smoothstep(1.78, 1.98, ys);
    if (abs(p.x) > 0.12){
      float roll = textureLod(uNoise, vec3(p.x > 0.0 ? 0.23 : 0.71, p.y * 0.74 - uFireT * 0.875, p.z * 0.35 + 0.41), 0.0).b - 0.5
                 + 0.4 * (textureLod(uNoise, vec3(p.x > 0.0 ? 0.87 : 0.37, p.y * 1.7 - uFireT * 2.0, p.z * 0.8 + 0.13), 0.0).b - 0.5);
      float w = max(0.49 - 0.34 * (p.y - 1.3), 0.14) * (1.0 + 2.1 * roll) + 0.09 * uPuff.z;
      T *= 1.0 - 0.93 * smoothstep(w - 0.05, w + 0.07, abs(p.x) + 0.05 * (a.g - 0.5)) * smoothstep(1.3, 1.48, p.y);
    }
  }
  T *= 1.0 - 0.9 * smoothstep(0.4, 0.5, rr) * smoothstep(1.78, 1.94, p.y) * (1.0 - uPuff.z);
  float fine = textureLod(uNoise, vec3(p.x * 3.4, p.y * 1.7 - uFireT * 3.25, p.z * 3.4) + fold * 0.8 + fold2 * 0.3, 0.0).r;
  float side = smoothstep(0.32, 0.48, rr) * smoothstep(1.32, 1.56, p.y);
  if (side > 0.0){
    float slit = textureLod(uNoise, vec3(p.x * 3.4, p.y * 0.8 - uFireT * 1.53, p.z * 3.4) + fold * 0.6 + fold2 * 0.25 + 0.31, 0.0).r;
    float fray = textureLod(uNoise, vec3(p.x * 6.5, p.y * 1.5 - uFireT * 2.79, p.z * 6.5) + fold * 0.9, 0.0).r;
    T *= mix(1.0, smoothstep(0.39, 0.66, mix(slit, fray, 0.45)) * 1.12, side);
  }
  if (ys > 1.52) T *= 1.0 - (0.65 + 0.3 * uPuff.z) * smoothstep(0.52, 0.38, textureLod(uNoise, vec3(p.x * 1.8, rise * 0.5, p.z * 1.6) + fold * 0.55 + fold2 * 0.2 + 0.83, 0.0).b) * smoothstep(1.52, 2.05, ys);
  if (ys > 1.62) T *= 1.0 - 0.9 * smoothstep(0.5, 0.37, textureLod(uNoise, vec3(p.x * 2.9, rise * 0.625, p.z * 2.0) + fold * 0.7 + fold2 * 0.25 + 0.61, 0.0).b) * smoothstep(1.62, 1.95, ys);
  float puffed = smoothstep(0.17, 0.25, uPuff.w) * (1.0 - smoothstep(0.37, 0.47, uPuff.w));
  if (puffed > 0.0) T *= 1.0 - 0.9 * puffed * (1.0 - smoothstep(-0.43, -0.3, p.x + (a.b - 0.5) * 0.16)) * smoothstep(1.55, 1.68, p.y) * (1.0 - smoothstep(1.98, 2.1, p.y));
  T *= 1.0 - 0.22 * smoothstep(0.1, 0.4, p.z) * (1.0 - smoothstep(1.3, 1.7, p.y));
  float bare = 1.0 - 0.95 * smoothstep(0.15, 0.25, p.z) * smoothstep(-0.06, 0.07, p.x) * (1.0 - smoothstep(1.27, 1.37, p.y));
  float screened = 0.0;
  if (p.y > 1.05 && p.y < 1.7 + 0.095 * max(p.z + 0.45, 0.0) && p.z > -0.4 && abs(p.x) < 0.7){
    const vec4 A[5] = vec4[5](vec4(-0.42, 1.19, 0.49, 0.062), vec4(-0.58, 1.25, 0.35, 0.09), vec4(0.57, 1.235, 0.36, 0.082),
                              vec4(-0.55, 1.245, -0.36, 0.066), vec4(0.52, 1.245, -0.44, 0.056));
    const vec3 E[5] = vec3[5](vec3(0.36, 1.175, 0.55), vec3(0.28, 1.31, 0.12), vec3(-0.10, 1.49, 0.08), vec3(0.02, 1.56, -0.20), vec3(0.07, 1.52, -0.30));
    float screen = 0.0;
    for (int i = 0; i < 5; i++){
      vec3 a0 = A[i].xyz, ab = E[i] - a0;
      float k = clamp(dot(p.xy - a0.xy, ab.xy) / dot(ab.xy, ab.xy), 0.0, 1.0);
      vec3 c = a0 + ab * k;
      float r = A[i].w;
      if (p.z <= c.z + 0.3 * r || abs(p.x - c.x) >= 1.3 * r) continue;
      float ends = smoothstep(0.02, 0.14, k) * (i == 2 ? 1.0 : smoothstep(0.98, 0.86, k));
      vec2 d = p.xy - c.xy - vec2(0.0, 0.095 * max(p.z - c.z, 0.0));
      screen = max(screen, smoothstep(c.z + 0.3 * r, c.z + r + 0.02, p.z) * smoothstep(1.3 * r, 0.75 * r, length(d)) * ends * (i > 2 ? 0.65 : 1.0));
    }
    T *= 1.0 - 0.6 * screen * (0.75 + 0.5 * a.g);
    screened = screen;
  }
  T *= bare;
  float cap = 0.45 * uPuff.z * (lobes - 0.5) * 1.6;
  float top = mix(2.55, 3.15, smoothstep(0.45, 0.95, uPuff.z));
  float roof = smoothstep(top + 0.33 + cap, top - 0.17 + cap, ys);
  T *= edge * roof;

  float fr = 0.0;
  if (p.z > 0.2 && p.y > 1.05 && p.y < 2.3){
    vec2 w = p.xz + fold.xz * 0.24 + fold2.xz * 0.1 + (a.gr - 0.5) * 0.05;
    float lick = fine;
    float tip = 0.0;
    for (int i = 0; i < 4; i++){
      vec4 g = uFront[i];
      float k = (p.y - g.z) / max(g.w - g.z, 0.12);
      if (k <= -0.18 || k >= 1.35) continue;
      float r = 0.084 * sqrt(max(1.0 - 0.75 * k * k, 0.05)) * (1.0 - 0.6 * smoothstep(0.35, 1.15, k));
      vec2 bend = 0.06 * max(k, 0.0) * vec2(sin(7.0 * p.y - uFireT * 11.0 * 0.7853982 + float(i) * 2.3), 0.0);
      vec2 d = (w - vec2(g.x, g.y - 0.08 * max(k, 0.0)) - bend) * vec2(1.0, 1.5);
      float m = smoothstep(r * 1.3, r * 0.3, length(d)) * smoothstep(-0.16, 0.24, k) * smoothstep(1.3, 0.5, k + 0.9 * (a.r - 0.5));
      if (m > fr){ fr = m; tip = clamp(k, 0.0, 1.0); }
    }
    if (fr > 0.0){
      fr *= mix(0.3 + 0.7 * smoothstep(0.37, 0.61, lick), smoothstep(0.38, 0.6, lick), smoothstep(0.1, 0.7, tip)) * smoothstep(0.13, 0.34, s.x);
      T = max(T, (lo + 0.8 - 0.45 * tip) * fr * (0.65 + 0.9 * lick) * (1.0 - 0.2 * screened));
    }
  }

  if (p.z > 0.12 && p.z < 0.62 && p.y > 1.14 && p.y < 1.95){
    const vec4 LK[4] = vec4[4](vec4(0.22, 0.36, 1.17, 1.78), vec4(-0.04, 0.34, 1.2, 1.7), vec4(0.41, 0.29, 1.21, 1.62), vec4(-0.31, 0.39, 1.2, 1.58));
    vec2 w = p.xz + fold.xz * 0.2 + fold2.xz * 0.12;
    float wrap = 0.0;
    for (int i = 0; i < 4; i++){
      vec4 g = LK[i];
      float fi = float(i);
      float beat = saturate(textureLod(uNoise, vec3(0.13 + 0.31 * fi, uFireT * 0.875, 0.57), 0.0).b * 2.0 - 0.5);
      float tip = g.z + (g.w - g.z) * (0.45 + 0.7 * beat);
      float k = (p.y - g.z) / max(tip - g.z, 0.1);
      if (k <= 0.0 || k >= 1.2) continue;
      float r = 0.052 * (1.0 - 0.55 * k) * (1.0 + 0.4 * beat);
      vec2 d = (w - g.xy - vec2(0.045 * sin(9.0 * p.y - uFireT * 9.424778 + fi * 2.1), -0.06 * k)) * vec2(0.8, 1.7);
      wrap = max(wrap, smoothstep(r * 1.3, r * 0.3, length(d)) * smoothstep(0.0, 0.25, k) * smoothstep(1.2, 0.55, k + 0.8 * (a.r - 0.5)));
    }
    wrap *= smoothstep(0.34, 0.6, fine) * smoothstep(0.1, 0.34, s.x);
    wrap *= 1.0 - smoothstep(0.02, 0.14, p.x) * (1.0 - smoothstep(1.22, 1.34, p.y)) * smoothstep(0.2, 0.3, p.z);
    T = max(T, (lo + 0.3) * wrap);
    fr = max(fr, wrap);
  }
  {
    float tf = (uFine > 0.5 ? textureLod(uNoise, vec3(p.x * 2.3, rise * 0.625, p.z * 1.4) + fold * 1.3 + fold2 * 0.7 + vec3(0.71, 0.0, 0.29), 0.0).b : b.b) - 0.5;
    T += 0.7 * tf * smoothstep(lo - 0.15, lo + 0.25, T) * smoothstep(1.25, 1.5, p.y);
  }
  {
    float edgeN = uFine > 0.5 ? textureLod(uNoise, vec3(p.x * 4.5, rise * 1.25, p.z * 2.25) + fold * 1.1 + fold2 * 0.5 + 0.11, 0.0).b : b.a;
    T -= 0.24 * smoothstep(0.52, 0.7, edgeN) * smoothstep(lo + 0.42, lo + 0.12, T) * smoothstep(1.3, 1.6, p.y);
  }
  float split = smoothstep(6.02, 6.09, mod(uFireT, 8.0)) * (1.0 - smoothstep(6.17, 6.25, mod(uFireT, 8.0)));
  if (split > 0.0){
    float xx = p.x - 0.05 - (p.y - 1.9) * 0.15 + fold.x * 0.14 + (a.b - 0.5) * 0.08;
    T *= 1.0 - 0.95 * split * smoothstep(0.13, 0.06, abs(xx)) * smoothstep(1.82, 1.94, p.y + (b.g - 0.5) * 0.08);
  }
  float body = smoothstep(lo, lo + mix(0.05, 0.15, smoothstep(1.65, 2.25, ys)), T);
  body *= mix(1.0, body, smoothstep(1.6, 2.15, ys));
  float dying = smoothstep(0.6, 1.1, uPuff.w) * (1.0 - smoothstep(2.5, 3.5, uPuff.w));
  float hv = 0.4 * uPuff.z * (1.0 - dying) - 0.08 * dying + 0.22 * (lobes - 0.5) + 0.1 * (b.g - 0.5);
  body *= 1.0 - smoothstep(2.04 + hv, 2.28 + hv, ys);
  body *= mix(1.0, smoothstep(0.36, 0.6, fine), smoothstep(1.85, 2.2, ys));
  float x = smoothstep(lo, hi, T);
  float sheet = exp(-sq((T - lo - uCraft3.x) / uCraft2.w));
  float core = smoothstep(1.0, 1.95, T + 0.75 * fil) * smoothstep(1.85 + 0.15 * uPuff.z, 1.2, p.y) * (0.45 + 1.0 * smoothstep(0.36, 0.66, b.b)) * (1.0 - 0.3 * uPuff.z);
  core *= 1.0 - smoothstep(0.22, 0.09, length(p - vec3(-0.2, 1.455, 0.16))) * (1.0 - uPuff.z);
  float low = (1.0 - smoothstep(1.16, 1.32, p.y)) * smoothstep(-0.12, 0.04, p.x) * (1.0 - fr) * smoothstep(0.05, 0.2, p.z);
  float slot = smoothstep(0.02, 0.14, p.x) * (1.0 - smoothstep(0.46, 0.58, p.x)) * (1.0 - smoothstep(1.2, 1.32, p.y)) * (1.0 - fr);
  core *= 1.0 - 0.95 * max(low, slot);
  core *= 1.0 - 0.7 * fr;
  float K = max(mix(uHue.x, uHue.y, sqrt(x)) + 540.0 * uHue.w * core - uHue.z * smoothstep(1.5, 2.6, ys) - 320.0 * slot, mix(1250.0, 1350.0, smoothstep(1.55, 2.3, ys)));
  float streak = b.r;
  if (uFine > 0.5) streak = textureLod(uNoise, vec3(q.x * 1.7, q.y, q.z * 1.7) + vec3(0.19, -uFireT, 0.43), 0.0).r;
  float soot = smoothstep(0.52, 0.76, streak + (a.g - 0.5) * 0.5) * mix(0.5, 1.0, smoothstep(1.3, 1.85, ys));
  K = max(K - 260.0 * soot * (1.0 - min(core, 1.0)), mix(1250.0, 1310.0, smoothstep(1.55, 2.3, ys)));
  float inside = smoothstep(lo + 0.02, lo + 0.3, T) * (1.0 - 0.6 * min(core, 1.0)) * mix(0.55, 1.0, smoothstep(1.28, 1.75, p.y));
  vec3 cq = vec3(p.x * 2.6, rise * 0.875, p.z * 1.0) + fold * 0.8 + fold2 * 0.55;
  float sn = textureLod(uNoise, cq, 0.0).b;
  float silk = uFine > 0.5 ? clamp((sn - textureLod(uNoise, cq + vec3(0.0, 0.03, 0.0), 0.0).b) * 16.0, -1.0, 1.0) : 0.0;
  float crease = 1.0 - smoothstep(0.012, 0.072, abs(sn - 0.5));
  float dfold = smoothstep(0.52, 0.66, textureLod(uNoise, vec3(cq.x * 0.62, rise * 0.5, cq.z * 0.62) + fold * 0.45 + vec3(0.41, 0.17, 0.73), 0.0).b);
  K = max(K + inside * (240.0 * crease - 320.0 * dfold + 140.0 * silk), 1250.0);
  float skin = (1.0 - 0.4 * smoothstep(1.7, 2.2, ys)) * (1.0 - 0.88 * smoothstep(1.98, 2.3, ys) * (1.0 - smoothstep(0.05, 0.6, uPuff.z)));
  float I = uGain.x * (1.0 + 0.2 * uPuff.z) * (1.0 - 0.55 * slot) * (uCraft3.y * mix(0.35, 1.0, x) + uCraft.y * sheet * mix(0.3, 1.0, sqrt(x)) * skin + 1.05 * uHue.w * core)
          * (1.0 - uCraft.z * soot) * mix(0.48, 1.38, smoothstep(0.34, 0.68, lobes)) * mix(0.93, 1.07, fxDetail.y)
          * mix(1.0, 0.66, smoothstep(1.5, 2.4, ys)) * (1.0 - 0.72 * low) * roof;
  I *= mix(1.0, mix(0.6, 1.14, smoothstep(0.36, 0.62, cleft)), smoothstep(1.35, 1.7, ys));
  I *= mix(1.0, 0.7 + 0.8 * crease - 0.5 * dfold + 0.45 * silk, inside);
  I *= mix(1.0, 0.82 + 0.4 * crease - 0.4 * dfold + 0.3 * silk, saturate(core));
  {
    float m = uFine > 0.5 ? textureLod(uNoise, vec3(p.x * 3.2, rise * 0.75, p.z * 0.6) + fold * 0.7 + fold2 * 0.4 + vec3(0.19, 0.47, 0.83), 0.0).b : b.b;
    float lane = smoothstep(0.54, 0.4, m) * saturate(core * 1.3 + inside * 0.3) * (1.0 - smoothstep(1.75, 2.1, ys));
    I *= 1.0 - 0.5 * lane;
    K = max(K - 280.0 * lane, 1300.0);
  }
  {
    vec3 lean = textureLod(uCurl, vec3(p.x / 2.6, p.y * 0.173 - uFireT * 0.375, p.z / 2.6) + 0.31, 0.0).xyz - 0.5;
    vec3 fq = vec3(p.x + lean.x * 0.42, 0.0, p.z + lean.z * 0.42);
    float f1 = textureLod(uNoise, vec3(fq.x / 0.9, p.y * 0.267 - uFireT * 0.625, fq.z / 0.9), 0.0).b - 0.5;
    float f2 = textureLod(uNoise, vec3(fq.x / 0.37, p.y * 0.72 - uFireT * 2.0, fq.z / 0.37) + 0.37, 0.0).b - 0.5;
    float ff = T * (0.86 + 3.3 * f1 + 1.5 * f2);
    float skin2 = exp(-sq((ff - 0.62) / 0.15)), heart2 = smoothstep(0.7, 1.7, ff);
    float deep_ = saturate(1.35 - 0.62 * (ys - 1.15));
    I *= mix(1.0, 0.24 + 1.85 * skin2 + (0.5 + 1.5 * deep_) * heart2, 0.85);
    K += 230.0 * heart2 * deep_ + 90.0 * skin2 - 110.0 * (1.0 - max(skin2, heart2));
  }
  I *= (1.0 + 0.7 * fr) * (1.0 - 0.25 * screened);
  K = mix(K, min(K, 1760.0), saturate(max(screened * 1.6, fr * 0.8)));
  {
    float high = smoothstep(2.0, 2.45, ys);
    K += 170.0 * high;
    I *= 1.0 + 0.05 * high;
  }
  float bedTop = 1.6 + 0.3 * uPuff.z;
  if (p.y < bedTop + 0.02){
    float bedN = textureLod(uNoise, vec3(p.x * 3.4, uFireT * 0.625 - p.y * 1.7, p.z * 3.4) + vec3(fold.x, 0.0, fold.z) * 0.7, 0.0).g;
    I *= mix(mix(0.05 + 1.22 * smoothstep(0.45, 0.66, bedN), 1.0, smoothstep(1.2, bedTop, p.y)), 1.0, fr);
  }
  vec3 flame = blackbodyColor(K) * mix(vec3(1.0, 0.9, 0.68), vec3(1.0, 1.0, 0.86), x)
             * mix(vec3(1.0), vec3(1.0, 0.82, 0.62), smoothstep(1.4, 2.1, ys)) * I * body;
  float fe = uGain.z * body * mix(uCraft2.z, 1.0, smoothstep(1.15, 1.75, p.y)) * mix(0.6, 1.0, smoothstep(0.0, 0.6, x))
           * (1.0 + 0.85 * smoothstep(1.45, 1.9, ys)) * (1.0 - 0.45 * smoothstep(2.2, 3.0, ys)) * (1.0 + 1.6 * soot * (1.0 - 0.85 * smoothstep(1.55, 2.15, ys)))
           * mix(1.0, (1.0 - 0.85 * smoothstep(1.75, 2.55, ys)) * mix(0.5, 1.0, smoothstep(0.0, 0.7, x)), 0.4) * roof;
  fe *= 1.0 - 0.4 * smoothstep(lo + 0.4, lo + 0.9, T) * smoothstep(1.35, 1.65, p.y);
  fe *= (1.0 + 1.1 * fr) * (1.0 + 0.6 * smoothstep(2.0, 2.45, ys));
  albedo = uAlbedo * sigmaT / max(sigmaT + fe, 1e-4);
  sigmaT += fe;
  float root = bare * smoothstep(1.36, 1.12, p.y) * smoothstep(0.02, 0.2, s.y) * smoothstep(0.15, 0.6, s.x) * (1.0 - body * 0.7) * edge * smoothstep(0.72, 0.56, rr);
  float fringe = smoothstep(lo - 0.2, lo - 0.02, T) * (1.0 - smoothstep(lo, lo + 0.14, T)) * smoothstep(1.55, 1.2, p.y) * smoothstep(0.3, 0.55, rr) * smoothstep(0.72, 0.56, rr) * edge;
  emission += flame * (fe + uGain.y * body)
            + vec3(0.004, 0.09, 0.55) * root * uCraft3.w
            + vec3(0.006, 0.17, 0.66) * fringe * uCraft3.w
            + blackbodyColor(1850.0) * min(s.w, 3.0) * uGain.w * smoothstep(0.45, 0.75, b.g) * body;
  float bed = bare * smoothstep(1.05, 1.1, p.y) * smoothstep(1.2, 1.13, p.y) * smoothstep(0.62, 0.48, rr);
  if (bed > 0.0){
    float licks = textureLod(uNoise, vec3(p.x * 3.4, p.y * 2.2 - uFireT * 1.5, p.z * 3.4), 0.0).r;
    emission += vec3(0.004, 0.1, 0.42) * smoothstep(0.68, 0.85, licks) * bed * uBlue * 0.3;
  }
}
`;

  const SOURCE = `
uniform vec4 uLogA[${LOGS}];
uniform vec4 uLogB[${LOGS}];
uniform vec4 uTune;
uniform vec2 uEnv;
uniform vec4 uBreakAt;
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  float r = length(p.xz);
  const float W = TAU / 8.0;
  addVel.xz -= (p.xz * min(r, 1.0) * uTune.z * (1.0 + 1.4 * uEnv.y * smoothstep(1.4, 2.4, p.y)) + uTune.xy) * smoothstep(0.15, 0.9, s.x) * dt;
  float az = atan(p.z, p.x + 1e-5);
  float wave = sin(12.0 * W * t - 5.0 * (p.y - 1.25) + 1.4 * sin(2.0 * az + 0.7) + 0.8 * sin(3.0 * az + 5.0 * W * t));
  float band = smoothstep(1.2, 1.45, p.y) * smoothstep(2.15, 1.75, p.y) * smoothstep(0.12, 0.32, r) * smoothstep(0.75, 0.5, r);
  addVel.xz -= p.xz / max(r, 0.1) * smoothstep(0.15, 1.0, wave) * band * 2.4 * smoothstep(0.15, 0.7, s.x) * dt;
  float lim = 0.8 - 0.09 * clamp(p.y - 1.5, 0.0, 2.2) + 0.03 * uEnv.y;
  float stray = smoothstep(lim, lim + 0.28, r) * step(1.3, p.y);
  if (stray > 0.0){ s.x /= 1.0 + 13.0 * stray * dt; s.y /= 1.0 + 6.0 * stray * dt; }
  if (p.y > 1.8 && s.x > 0.05){
    float cold = smoothstep(0.52, 0.7, textureLod(uNoise, vec3(p.x * 1.1, p.y * 0.8 - t * 1.5, p.z * 1.1), 0.0).b);
    float cut = uTune.w * cold * smoothstep(1.8, 2.6, p.y) * dt;
    s.x /= 1.0 + cut; s.y /= 1.0 + 0.5 * cut;
  }
  if (p.y > 2.2 || r > 0.85) return;
  float puff = (1.0 + 0.35 * sin(12.0 * W * t + 0.9 * sin(3.0 * W * t))) * uEnv.x * (1.0 + 1.4 * uEnv.y);
  float lift = 0.45 + 0.55 * uEnv.x + 1.9 * uEnv.y;
  float choke = 1.0 - smoothstep(0.3, 0.64, uEnv.x);
  float layer = exp(-sq((p.y - 1.14) / 0.055));
  if (layer > 0.02){
    const vec4 VENT[11] = vec4[11](vec4(0.02, -0.06, 0.17, 0.0), vec4(-0.29, -0.12, 0.13, 2.4), vec4(0.3, -0.14, 0.13, 4.1),
      vec4(0.07, -0.34, 0.12, 1.2), vec4(-0.17, 0.14, 0.1, 5.3), vec4(0.24, 0.12, 0.09, 3.3), vec4(-0.4, 0.06, 0.08, 0.8),
      vec4(-0.26, 0.41, 0.075, 2.0), vec4(0.37, 0.39, 0.07, 4.7), vec4(0.09, 0.4, 0.06, 1.1), vec4(-0.49, 0.32, 0.055, 3.9));
    vec2 ring = vec2(cos(t * W), sin(t * W));
    float n1 = gnoise(vec3(p.x * 6.0 + 2.9 * ring.x, 2.9 * ring.y, p.z * 6.0));
    float n2 = gnoise(vec3(p.x * 12.0 + 7.0 + 5.2 * ring.x, 5.2 * ring.y, p.z * 12.0));
    float vent = 0.0;
    for (int i = 0; i < 11; i++){
      vec4 v = VENT[i];
      vec2 c = v.xy + 0.05 * vec2(sin(t * 2.0 * W + v.w * 3.0), cos(t * 2.0 * W + v.w * 2.0));
      float lick = sq(sin(12.0 * W * t + v.w) * 0.5 + 0.5);
      float swell = 0.6 + 0.4 * sin(t * floor(3.0 + v.w) * W + v.w * 5.0);
      vent = max(vent, smoothstep(v.z, v.z * 0.35, length(p.xz - c) + 0.05 * n1) * (0.2 + 2.1 * lick) * swell);
    }
    float pat = smoothstep(-0.25, 0.35, n1 + 0.5 * n2);
    float feed = layer * (vent * (0.35 + 0.65 * pat) + 0.035 * smoothstep(0.56, 0.3, r) * smoothstep(0.1, 0.5, n1 + n2));
    s.y += 22.0 * feed * puff * dt;
    s.x = max(s.x, min(0.35 + 0.75 * feed, 1.15) * smoothstep(0.015, 0.16, feed) * (0.55 + 0.45 * uEnv.x));
    addVel.y += 4.2 * feed * lift * dt;
    s.z += 2.4 * choke * feed * dt;
  }
  for (int i = 0; i < ${LOGS}; i++){
    vec3 a = uLogA[i].xyz, b = uLogB[i].xyz; float rad = uLogB[i].w;
    vec3 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    float d = length(pa - ba * h) - rad;
    if (d > 0.06 || d < -0.04) continue;
    float m = smoothstep(0.06, 0.005, d);
    float low = smoothstep(2.05, 1.3, p.y) * smoothstep(0.72, 0.45, r) * (1.0 - 0.5 * smoothstep(0.05, 0.3, p.z));
    float pat = smoothstep(0.02, 0.5, gnoise(p * 6.0 + vec3(float(i) * 3.1, -t * 2.1, 0.0)) + 0.5 * gnoise(p * 12.0 + vec3(0.0, -t * 3.0, float(i))));
    s.y += 9.0 * m * pat * low * puff * dt;
    s.x = max(s.x, 0.85 * m * pat * low * (0.55 + 0.45 * uEnv.x));
    s.z += 1.2 * choke * m * pat * low * dt;
  }
  if (uEnv.y > 0.01){
    const vec3 JET[4] = vec3[4](vec3(-0.2, 1.46, 0.17), vec3(-0.31, 1.18, -0.14), vec3(0.33, 1.18, -0.2), vec3(0.07, 1.19, -0.02));
    for (int i = 0; i < 4; i++){
      vec3 d = (p - JET[i]) * vec3(1.0, 0.7, 1.0);
      float m = smoothstep(0.13, 0.03, length(d));
      if (m <= 0.0) continue;
      float beat = 0.6 + 0.4 * sin(t * (13.0 + 3.0 * float(i)) * W + float(i) * 2.2);
      s.y += 40.0 * m * uEnv.y * beat * dt;
      s.x = max(s.x, 1.05 * m * uEnv.y);
      addVel += vec3(JET[i].x * 0.5, 1.0, JET[i].z * 0.5) * 16.0 * m * uEnv.y * beat * dt;
    }
  }
  float tb = uBreakAt.w;
  if (tb < 0.45){
    vec3 d = p - uBreakAt.xyz;
    float m = exp(-dot(d, d) / 0.007);
    float k = smoothstep(0.0, 0.04, tb) * smoothstep(0.45, 0.15, tb);
    s.y += 30.0 * m * k * dt;
    s.x = max(s.x, 1.5 * m * k);
    s.z += 3.0 * m * k * dt;
    addVel += vec3(-0.35, 1.0, 0.5) * 15.0 * m * k * dt;
  }
  float core = smoothstep(0.45, 0.0, r) * exp(-sq((p.y - 1.27) / 0.16));
  addVel.y += 2.0 * core * (lift + uEnv.y) * dt;
  addVel.xz += vec2(-p.z, p.x) * 1.6 * core * dt;
}
`;

  const FIRE_REF = 0.061;

  const MOON_VIS = [-0.184, 0.204, -0.962];

  const LIGHTING = `
#include <worldlight>
#include <noisetex>
#include <color>
uniform sampler2D uFire;
uniform sampler2D uVis;
uniform vec4 uEmitW;
#define uMoonDir uWSunDir
#define uMoonColor uWSunColor
uniform vec4 uLogA[${LOGS}];
uniform vec4 uLogB[${LOGS}];
uniform vec4 uRubble[${RUBBLE}];
uniform float uFlick;
uniform vec3 uJitter;
uniform float uTime;
const vec3 EMIT[4] = vec3[4](vec3(0.0, 1.46, 0.2), vec3(0.17, 1.6, -0.09), vec3(-0.17, 1.74, -0.09), vec3(0.0, 2.02, 0.0));

vec3 loopDrift(float speed){
  float w = uTime * (TAU / 8.0);
  return speed * (8.0 / TAU) * vec3(0.35 * cos(w), sin(w), cos(w));
}

vec3 flameCentre(){
  vec4 c = texelFetch(uFire, ivec2(0, 0), 0);
  vec3 base = vec3(0.0, 1.75, 0.0);
  float w = 0.75;
  return (c.w > 1e-4 ? mix(base, clamp(c.xyz, vec3(-0.5, 1.3, -0.5), vec3(0.5, 2.3, 0.5)), w) : base) + uJitter;
}
float flickNow(){ return uFlick * texelFetch(uFire, ivec2(1, 0), 0).a; }
float nfbm(vec3 uvw){ return clamp(0.5 + (textureLod(uNoise, uvw, 0.0).b - 0.5) * 1.3, 0.0, 1.0); }
vec3 airGlow(vec3 rd, float tmax){
  vec3 L = flameCentre() - uCamPos;
  float t0 = dot(L, rd);
  float h = sqrt(max(dot(L, L) - t0 * t0, 0.0) + 0.45);
  float a = atan((tmax - t0) / h) + atan(t0 / h);
  return vec3(1.0, 0.4, 0.12) * flickNow() * 0.0052 * a / h;
}
vec2 segSeg(vec3 p, vec3 q, vec3 a, vec3 b){
  vec3 d1 = q - p, d2 = b - a, r = p - a;
  float A = dot(d1, d1), E = dot(d2, d2), F = dot(d2, r), C = dot(d1, r), B = dot(d1, d2);
  float den = A * E - B * B;
  float s = den > 1e-6 ? clamp((B * F - C * E) / den, 0.0, 1.0) : 0.0;
  float t = (B * s + F) / E;
  if (t < 0.0){ t = 0.0; s = clamp(-C / A, 0.0, 1.0); }
  else if (t > 1.0){ t = 1.0; s = clamp((B - C) / A, 0.0, 1.0); }
  return vec2(length(p + d1 * s - a - d2 * t), s);
}
float capVis(vec3 p, vec3 L, vec3 a, vec3 b, float r, float lr){
  vec2 h = segSeg(p, L, a, b);
  float soft = lr * h.y + 0.006;
  return smoothstep(-soft, soft, h.x - r);
}
float ballVis(vec3 p, vec3 L, vec3 c, float r, float lr){
  vec3 d = L - p;
  float s = clamp(dot(c - p, d) / dot(d, d), 0.0, 1.0);
  float soft = lr * s + 0.01;
  return smoothstep(-soft, soft, length(p + d * s - c) - r);
}
float basketVis(vec3 p, vec3 L, float lr, float ringSoft, float ringK){
  vec3 d = L - p;
  float k = 0.789, r0 = 0.44 + (p.y - 0.8) * k;
  float A = dot(d.xz, d.xz) - k * k * d.y * d.y;
  float B = dot(p.xz, d.xz) - r0 * k * d.y;
  float C = dot(p.xz, p.xz) - r0 * r0;
  float h = B * B - A * C;
  if (h < 0.0 || abs(A) < 1e-5) return 1.0;
  h = sqrt(h);
  float vis = 1.0;
  for (int i = 0; i < 2; i++){
    float s = (-B + (i == 0 ? -h : h)) / A;
    if (s <= 0.015 || s >= 1.0) continue;
    vec3 x = p + d * s;
    if (x.y < 0.77 || x.y > 1.22) continue;
    float soft = lr * s + 0.005, softR = ringSoft * s + 0.01;
    float sector = TAU / 16.0;
    float a = atan(x.z, x.x);
    float da = a - sector * floor(a / sector + 0.5);
    float dBar = abs(da) * length(x.xz) - 0.021;
    float dRing = min(abs(x.y - 1.18) - 0.042, min(abs(x.y - 0.99) - 0.022, abs(x.y - 0.8) - 0.038));
    vis *= smoothstep(-soft, soft, dBar) * (1.0 - ringK * (1.0 - smoothstep(-softR, softR, dRing)));
  }
  return vis;
}
float moundVis(vec3 p, vec3 L, float lr){
  vec3 k = vec3(1.0, 2.8, 1.0);
  return ballVis(p * k, L * k, vec3(0.0, 0.95, 0.0) * k, 0.52, lr);
}
float legVis(vec3 p, vec3 L, float lr){
  float v = 1.0;
  for (int i = 0; i < 4; i++){
    float a = float(i) * 1.5707963 + 0.4;
    vec3 c = vec3(cos(a), 0.0, sin(a));
    v *= capVis(p, L, c * 0.45 + vec3(0.0, 0.8, 0.0), c * 0.72 + vec3(0.0, 0.27, 0.0), 0.042, lr);
  }
  return v;
}
float fireVis(vec3 p, vec3 L, float lr, int skipLog, inout float logs){
  float v = 1.0;
  vec3 d = L - p;
  float s = clamp(dot(vec3(0.0, 0.95, 0.0) - p, d) / dot(d, d), 0.0, 1.0);
  if (length(p + d * s - vec3(0.0, 0.95, 0.0)) < 1.15){
    float r2 = dot(p.xz, p.xz);
    float basket = basketVis(p, L, lr * 0.38, lr * 3.0, 0.62);
    v *= mix(1.0, basket, mix(0.9, 0.35, smoothstep(2.0, 9.0, r2)));
    v *= mix(0.02, 1.0, moundVis(p, L, lr * 1.6));
    if (p.y < 0.79 && d.y > 0.0){
      float k = (0.8 - p.y) / d.y;
      if (k < 1.0) v *= smoothstep(-lr * k - 0.01, lr * k + 0.01, length(p.xz + d.xz * k) - 0.45);
    }
    float k = 1.0 - smoothstep(8.0, 20.0, r2);
    if (k > 0.0){
      float w = p.y < 0.8 ? legVis(p, L, lr * 0.5) : 1.0;
      if (logs < 0.0){
        logs = 1.0;
        for (int i = 0; i < 6; i++){
          if (i == skipLog || logs < 0.02) continue;
          logs *= capVis(p, L, uLogA[i].xyz, uLogB[i].xyz, uLogB[i].w, lr);
        }
      }
      v *= mix(1.0, w * (r2 > 0.8 ? mix(0.65, 1.0, logs) : logs), k);
    }
  }
  for (int i = 0; i < ${RUBBLE}; i++){
    vec4 b = uRubble[i];
    vec3 rb = b.xyz - p;
    float rb2 = dot(rb, rb), w2 = b.w * b.w;
    if (b.w > 0.0 && rb2 > w2 * 0.8 && rb2 < w2 * 45.0 && dot(rb, d) > -0.1)
      v *= mix(1.0, mix(0.06, 1.0, ballVis(p, L, b.xyz, b.w * 0.82, lr * 0.6)), smoothstep(0.8, 1.7, rb2 / w2) * (1.0 - smoothstep(20.0, 45.0, rb2 / w2)));
  }
  return v;
}
float columnVis(vec3 p){
  const vec4 COL[3] = vec4[3](vec4(-4.5, -2.7, 0.47, 6.5), vec4(4.25, -4.1, 0.43, 3.3), vec4(-6.7, 2.4, 0.32, 2.3));
  vec3 L = vec3(0.0, 1.9, 0.0);
  float v = 1.0;
  for (int i = 0; i < 3; i++){
    vec4 c = COL[i];
    vec2 a = c.xy;
    if (dot(p.xz, a) < dot(a, a) - 0.6 || length(p.xz - a) < c.z + 0.04) continue;
    v *= mix(0.12, 1.0, capVis(p, L, vec3(a.x, 0.0, a.y), vec3(a.x, c.w, a.y), c.z, 0.28));
  }
  return v;
}
float fireShadow(vec3 p, vec3 po, int skipLog){
  float r2 = dot(p.xz, p.xz);
  float v = 1.0;
  if (p.y < 0.45 && max(abs(p.x), abs(p.z)) < 5.95 && skipLog > -2){
    v = dot(textureLod(uVis, p.xz / 12.0 + 0.5, 0.0), uEmitW);
  } else if (r2 < 0.42 && p.y > 0.86){
    v = 0.8;
  } else if (r2 < 14.0){
    v = 0.0;
    for (int i = 0; i < 4; i++){
      float logs = r2 > 2.0 ? 1.0 : -1.0;
      v += uEmitW[i] * fireVis(po, EMIT[i], 0.25, skipLog, logs);
    }
  }
  v = mix(v, 1.0, smoothstep(9.0, 14.0, r2));
  float raised = step(0.035, p.y) * smoothstep(2.0, 4.0, r2);
  v = mix(v, 1.0, mix(0.34 * smoothstep(3.0, 10.0, r2), 0.85, raised));
  if (r2 > 12.0) v *= columnVis(po);
  vec2 st = p.xz - vec2(3.12, -0.32);
  if (p.y < 0.035 && p.x > 3.1 && dot(st, st) < 5.0) v *= mix(0.3, 1.0, capVis(po, vec3(0.0, 1.75, 0.15), vec3(3.12, 0.0, -0.32), vec3(3.12, 0.33, -0.32), 0.21, 0.12));
  return v;
}
vec3 softLight(vec3 p, vec3 n, vec3 albedo, float ao){
  vec3 L = flameCentre() - p;
  float d2 = dot(L, L);
  vec3 sum = vec3(1.0, 0.43, 0.13) * 58.0 * flickNow() * (0.12 + 0.88 * max(dot(n, L * inversesqrt(d2)), 0.0)) / (d2 + 0.45 + 0.01 * d2 * d2) * (1.0 / PI);
  sum += uMoonColor * max(dot(n, uMoonDir), 0.0) * (0.6 / PI);
  sum += mix(uWAmbGround, uWAmbSky, saturate(n.y * 0.5 + 0.5));
  return albedo * sum * ao;
}
vec3 moonShade(vec3 n, vec3 v, vec3 albedo, float rough, vec3 f0){
  float NoL = dot(n, uMoonDir);
  if (NoL <= 0.0) return vec3(0.0);
  vec3 h = normalize(v + uMoonDir);
  float NoV = max(dot(n, v), 1e-4), a = rough * rough;
  vec3 F = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - saturate(dot(v, h)), 5.0);
  return (albedo / PI * (1.0 - F) + D_GGX(saturate(dot(n, h)), a) * V_Smith(NoV, NoL, a) * F) * NoL;
}
vec3 setLight(vec3 p, vec3 n, vec3 v, vec3 albedo, float rough, vec3 f0, float ao, int skipLog){
  vec3 fc = flameCentre();
  vec3 flameI = mix(vec3(0.98, 0.52, 0.22), vec3(0.82, 0.52, 0.29), smoothstep(8.0, 40.0, dot(p.xz, p.xz))) * 53.0 * flickNow();
  vec3 coalI = vec3(1.0, 0.4, 0.09) * 1.5 * (0.85 + 0.15 * uFlick);
  vec3 sum = vec3(0.0);
  vec3 po = p + n * 0.012;
  float r2 = dot(p.xz, p.xz);
  float m = smoothstep(9.0, 18.0, r2);
  float bathed = (1.0 - smoothstep(0.75, 1.0, sqrt(r2))) * smoothstep(0.66, 0.8, p.y);
  int flames = m < 1.0 ? 2 : 1;
  vec3 fire = vec3(0.0);
  for (int i = 0; i < flames; i++){
    vec3 mid = vec3(0.0, 0.05, 0.0);
    vec3 off = i == 0 ? vec3(-0.16, 0.34, 0.1) : vec3(0.17, -0.28, -0.08);
    vec3 Lp = fc + (flames == 1 ? mid : mix(off, mid, m));
    vec3 L = Lp - p; float d2 = dot(L, L); vec3 l = L * inversesqrt(d2);
    if (dot(n, l) > -0.05) fire += shadeGGX(n, v, l, albedo, rough, f0) * flameI / (float(flames) * (d2 + 0.45 + 2.0 * bathed + 0.0045 * d2 * d2));
  }
  if (dot(fire, vec3(1.0)) > 1e-5) sum += fire * fireShadow(p, po, skipLog) * (p.y < 0.45 ? mix(0.4, 1.0, smoothstep(0.8, 1.8, sqrt(r2))) : 1.0);
  float fall = 1.0 - smoothstep(6.0, 16.0, r2);
  if (fall > 0.0){
    vec3 Lp = vec3(0.0, 0.76, 0.0);
    vec3 L = Lp - p; float d2 = dot(L, L); vec3 l = L * inversesqrt(d2);
    if (dot(n, l) > -0.05) sum += shadeGGX(n, v, l, albedo, rough, f0) * coalI * fall / (d2 + 0.5) * legVis(po, Lp, 0.1);
  }
  if (p.y < 0.45 && r2 > 0.3 && r2 < 9.0 && n.y > 0.0){
    float r = sqrt(r2), az = atan(p.z, p.x), sector = TAU / 16.0;
    float da = abs(az - sector * floor(az / sector + 0.5)) * 0.62;
    float gaps = smoothstep(0.012 + 0.006 * r, 0.048 + 0.035 * r, da);
    float reach = smoothstep(0.55, 1.1, r) / (1.0 + 0.55 * r2) * (1.0 - smoothstep(6.0, 9.0, r2));
    float leg = legVis(po, vec3(p.x / r * 0.55, 1.02, p.z / r * 0.55), 0.07);
    sum += albedo * vec3(1.0, 0.42, 0.13) * 7.0 * flickNow() * reach * mix(0.05 + 1.0 * gaps, 0.6, step(0.035, p.y) * smoothstep(2.0, 4.0, r2)) * leg * n.y;
  }
  float dist2 = dot(p.xz, p.xz);
  float under = p.y < 0.8 ? 1.0 - smoothstep(0.35, 0.95, sqrt(dist2)) : 0.0;
  sum += albedo * vec3(1.0, 0.42, 0.16) * flickNow() * (0.11 * (0.65 + 0.35 * n.y) + 0.13 * (1.0 - abs(n.y))) / (1.0 + 0.16 * dist2) * ao * (1.0 - 0.55 * under);
  if (dot(n, uMoonDir) > 0.0) sum += moonShade(n, v, albedo, max(rough, 0.35), f0) * uMoonColor * fxSunShadow(p, n);
  sum += albedo * mix(uWAmbGround, uWAmbSky, saturate(n.y * 0.5 + 0.5)) * ao;
  if (p.y < 0.33 && dist2 < 1.0){
    for (int i = 0; i < 4; i++){
      float a = float(i) * 1.5707963 + 0.4;
      vec2 d = p.xz - 0.74 * vec2(cos(a), sin(a));
      sum *= 1.0 - 0.6 * exp(-dot(d, d) / 0.005);
    }
  }
  return sum * mix(0.45, 1.0, ao);
}
`;

  const QROT = `vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;

  const BLOCK_VS = `
#include <common>
#include <camera>
#include <noise>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aCentre;
layout(location = 3) in vec4 aHalf;
layout(location = 4) in vec4 aQuat;
out vec3 vWorld; out vec3 vN; out vec3 vObj; out vec3 vLocal; out float vBreak; flat out vec4 vInfo; flat out float vTaper;
${QROT}
void main(){
  vec3 h = aHalf.xyz;
  vTaper = max(aHalf.w, -0.4) * step(-0.5, aHalf.w);
  float crown = step(aHalf.w, -1.5);
  float broken = step(aHalf.w, -0.5) * (1.0 - crown);
  float rb = min(0.017, min(h.x, min(h.y, h.z)) * 0.3);
  vec3 a = abs(aPos);
  vec3 inner = h - rb;
  vec3 s = sign(aPos) * mix(a / 0.7 * inner, inner + (a - 0.7) / 0.3 * rb, step(vec3(0.699), a));
  vec3 c = clamp(s, -inner, inner);
  vec3 d = s - c;
  vec3 n = dot(d, d) > 1e-10 ? normalize(d) : aNormal;
  vec3 local = c + n * rb;
  local.x *= 1.0 + mix(aHalf.w, 0.0, step(aHalf.w, -0.5)) * local.z / h.z;
  vec3 seedOff = vec3(aCentre.w * 13.1, aCentre.w * 7.7, aCentre.w * 3.3);
  vec3 q = local + seedOff;
  float edgeness = max(dot(step(vec3(0.699), a), vec3(1.0)) - 1.0, 0.0);
  float weather = gnoise(q * 4.3) * 0.022 + gnoise(q * 11.0) * 0.009;
  float chip = smoothstep(0.15, 0.55, gnoise(q * 7.0 + 3.0)) * 0.065 * edgeness;
  float belly = gnoise(q * 2.1 + 7.0) * 0.038;
  local += n * (weather + belly - chip) * min(1.0, min(h.x, min(h.y, h.z)) * 12.0);
  vBreak = 0.0;
  vec3 hk = hashI3(ivec3(int(aCentre.w * 65535.0), 41, 5));
  float hmin = min(h.x, min(h.y, h.z));
  if (crown > 0.5 || (broken < 0.5 && hk.x < 0.3 && aCentre.w < 1.5)){
    for (int i = 0; i < 2; i++){
      if (i == 1 && crown < 0.5) break;
      vec3 hv = hashI3(ivec3(int(aCentre.w * 65535.0), i, 23));
      vec3 pn = crown > 0.5 ? vec3((i == 0 ? 1.0 : -1.0) * (0.3 + 0.7 * hv.x), 1.0, (hv.z - 0.5) * 0.9)
                            : vec3(hk.y < 0.5 ? -1.0 : 1.0, (hk.z < 0.5 ? -1.0 : 1.0) * 1.3, hv.x < 0.6 ? 0.8 : -0.8);
      pn = normalize(pn);
      float cut = dot(abs(pn), h) * (crown > 0.5 ? 0.5 + 0.42 * hv.y : 0.78 + 0.16 * hv.y);
      float over = dot(local, pn) - cut;
      if (over > 0.0){
        local -= pn * (over - (gnoise(q * 11.0 + float(i) * 3.0) * 0.12 + gnoise(q * 27.0) * 0.07) * hmin);
        vBreak = 1.0; n = normalize(mix(n, pn, 0.85));
      }
    }
  }
  if (broken > 0.5){
    float rough = min(h.x, min(h.y, h.z));
    for (int i = 0; i < 4; i++){
      vec3 hv = hashI3(ivec3(int(aCentre.w * 65535.0), i, 17));
      vec3 pn = hv * 2.0 - 1.0;
      pn = normalize(sign(pn) * (abs(pn) + vec3(0.3, 0.45, 0.3)) + vec3(0.0, i == 0 ? 0.7 : 0.0, 0.0));
      if (i == 1) pn = normalize(qrot(vec4(-aQuat.xyz, aQuat.w), vec3(0.0, 0.7, 1.0)) + (hv - 0.5) * 0.9);
      float cut = dot(abs(pn), h) * (0.5 + 0.3 * fract(hv.x * 7.3 + hv.y * 3.1));
      float over = dot(local, pn) - cut;
      if (over > 0.0){
        local -= pn * (over - (gnoise(q * 9.0 + float(i) * 3.0) * 0.1 + gnoise(q * 23.0) * 0.05) * rough);
        vBreak = 1.0; n = pn;
      }
    }
  }
  vec3 w = qrot(aQuat, local) + aCentre.xyz;
  vWorld = w; vN = qrot(aQuat, n); vObj = local + seedOff; vLocal = local; vInfo = vec4(aCentre.w, h);
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const SLAB_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aData;
out vec3 vWorld; out vec3 vN; out vec3 vObj; out vec3 vLocal; out float vBreak; flat out vec4 vInfo; flat out float vTaper;
void main(){
  float len = length(aNormal), e = len - 1.0;
  vWorld = aPos; vN = aNormal / len; vObj = aPos; vLocal = vec3(1.0 - e, 1.0 - e, 0.0); vBreak = 0.0; vTaper = 0.0;
  vInfo = vec4(aData.x, 1.0, 1.0, 1.0);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

  const ROCK_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aCentre;
layout(location = 3) in vec4 aHalf;
layout(location = 4) in vec4 aQuat;
out vec3 vWorld; out vec3 vN; out vec3 vObj; out vec3 vLocal; out float vBreak; flat out vec4 vInfo; flat out float vTaper;
${QROT}
void main(){
  vec3 local = aPos * aHalf.xyz;
  vec3 w = qrot(aQuat, local) + aCentre.xyz;
  vWorld = w; vN = qrot(aQuat, normalize(aNormal / aHalf.xyz)); vObj = local; vLocal = vec3(0.0); vBreak = 1.0; vTaper = 0.0;
  vInfo = vec4(aCentre.w, 1.0, 1.0, 1.0);
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const STONE_FS = `
#include <camera>
${LIGHTING}
in vec3 vWorld; in vec3 vN; in vec3 vObj; in vec3 vLocal; in float vBreak; flat in vec4 vInfo; flat in float vTaper;
uniform float uKind;
uniform float uDrum;
out vec4 o;
vec3 flameMirror(vec3 p, vec3 r){
  vec2 d = -p.xz;
  float along = dot(d, r.xz) / max(dot(r.xz, r.xz), 1e-4);
  if (along <= 0.0) return vec3(0.0);
  vec3 x = p + r * along;
  float lick = textureLod(uNoise, vec3(x.x * 0.9, x.y * 0.55 - uTime * 0.75, x.z * 0.9), 0.0).b - 0.5;
  float side = abs(x.x * r.z - x.z * r.x) / max(length(r.xz), 1e-3) + lick * 0.2;
  float top = 1.25 + 1.5 * clamp(flameCentre().y - 1.3, 0.3, 0.9) + lick * 1.1;
  float wide = 0.36 * (1.0 - 0.7 * smoothstep(1.3, top, x.y)) + 0.05;
  float body = exp(-sq(side / wide)) * smoothstep(1.0, 1.3, x.y) * (1.0 - smoothstep(top - 0.6, top + 0.25, x.y));
  float coals = exp(-sq(side / 0.55)) * exp(-sq((x.y - 0.95) / 0.14));
  return (vec3(2.6, 0.95, 0.2) * body * (1.0 + 1.4 * lick) + vec3(0.5, 0.11, 0.015) * coals) * uFlick;
}
float hearthPit(vec3 q){
  q = vec3(0.8 * q.x - 0.6 * q.z, q.y + 0.3 * q.x, 0.6 * q.x + 0.8 * q.z);
  float n2 = gnoise(q.zxy * 2.3 + 7.0);
  return 0.5 + 0.34 * gnoise(q + 0.8 * n2) + 0.16 * n2;
}
float blot(vec2 p, float z){ return (textureLod(uNoise, vec3(p * 0.23, z), 0.0).b - 0.5) * 1.5; }
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 ng = cross(dFdx(vWorld), dFdy(vWorld));
  ng /= max(length(ng), 1e-12);
  if (dot(ng, v) < 0.0) ng = -ng;
  vec3 nm = normalize(mix(normalize(vN), ng, uKind > 2.5 ? (vBreak > 0.5 ? 0.55 : 0.1) : uDrum > 0.5 ? 0.2 : 0.4));
  float seed = vInfo.x;
  vec3 off = vec3(seed * 17.0, seed * 5.0, seed * 29.0);
  vec3 dpx = dFdx(vWorld), dpy = dFdy(vWorld);
  Surface s = fxTriplanar(MAT_ASHLAR, vWorld + off, nm, 1.0, dpx, dpy);
  {
    vec3 fp = (vWorld + off).zxy * 3.9 + 0.31;
    Surface d = fxTriplanar(MAT_ASHLAR, fp, nm.zxy, 1.0, dpx.zxy * 3.9, dpy.zxy * 3.9);
    s.n = normalize(s.n + (d.n.yzx - nm) * 0.85);
    s.albedo *= clamp(d.albedo / vec3(0.262, 0.228, 0.174), vec3(0.45), vec3(1.7));
    s.ao *= mix(1.0, d.ao, 0.8);
    fxChips(s, uDrum > 0.5 || uKind < 2.5 ? vWorld + off : vObj + off, nm, uKind > 2.5 ? 0.16 : 0.12, uDrum > 0.5 ? 0.6 : 0.9, dpx, dpy);
  }
  vec3 hs = hashI3(ivec3(int(seed * 4096.0), 7, 3));
  vec3 tone = mix(vec3(0.81, 0.78, 0.69), vec3(0.86, 0.77, 0.63), hs.x);
  tone = mix(tone, vec3(0.55, 0.56, 0.55), step(0.74, hs.z));
  if (uDrum > 0.5) tone = vec3(0.7, 0.69, 0.64);
  float bright = 0.58 + 0.55 * hs.y;
  if (uKind > 1.5 && uKind < 2.5){ tone = mix(vec3(0.7, 0.69, 0.63), vec3(0.74, 0.66, 0.54), hs.x); bright = 0.72 + 0.34 * hs.y; }
  if (uKind > 2.5){
    tone = mix(vec3(0.82, 0.86, 0.84), vec3(1.0, 0.92, 0.76), hs.x);
    tone = mix(tone, vec3(0.82, 0.64, 0.5), step(0.86, hs.z));
    bright = 1.12 + 0.76 * hs.y;
    if (vInfo.w < 0.9) bright = (0.98 + 1.02 * hs.y) * mix(1.0, 0.62, step(0.84, fract(hs.x * 7.31)));
  }
  s.albedo *= tone * bright;
  if (uKind < 0.5) s.albedo *= mix(0.62, 1.0, smoothstep(0.015, 0.11, vInfo.y));
  if (uKind > 0.5 && uKind < 1.5) s.albedo *= hs.y < 0.12 ? vec3(0.62, 0.66, 0.72) : hs.x > 0.9 ? vec3(1.05, 0.95, 0.87) : vec3(1.0);
  if (vBreak > 0.5 && uKind > 2.5){
    s.albedo = mix(s.albedo, s.albedo * vec3(1.12, 1.08, 1.0), 0.7) * (0.82 + 0.36 * vnoise(vObj * 46.0));
    s.albedo *= mix(0.58, 1.0, smoothstep(0.5, 0.95, vWorld.y)) * mix(1.0, 0.7 + 0.6 * vnoise(vObj * 13.0), 1.0 - smoothstep(0.5, 0.95, vWorld.y));
    s.rough = max(s.rough, 0.9);
  }
  if (uKind > 1.5 && uKind < 2.5){
    vec2 q = vWorld.xz + 0.35 * vec2(gfbm(vec3(vWorld.xz * 2.3, 4.0), 4), gfbm(vec3(vWorld.xz * 2.3, 9.0), 4));
    float split = 1.0 - smoothstep(0.004, 0.022, abs(gfbm(vec3(q * 1.15, 6.0), 3)));
    split *= smoothstep(-0.05, 0.2, gfbm(vec3(q * 0.9, 12.0), 2));
    s.albedo *= (1.0 - 0.75 * split) * (0.9 + 0.22 * fbm2(vWorld.xz * 5.0 + vWorld.y * 7.0, 4));
    vec3 pq = vWorld * 11.0;
    float p0 = hearthPit(pq);
    vec3 pg = vec3(hearthPit(pq + vec3(0.13, 0.0, 0.0)), hearthPit(pq + vec3(0.0, 0.13, 0.0)), hearthPit(pq + vec3(0.0, 0.0, 0.13))) - p0;
    float coarseP = 1.0 - smoothstep(0.02, 0.06, length(fwidth(vWorld)));
    s.n = normalize(s.n - (pg - s.n * dot(pg, s.n)) * 1.6 * coarseP);
    s.albedo *= 1.0 - 0.25 * smoothstep(0.4, 0.28, p0);
    vec2 sq0 = (vWorld.xz - vec2(0.18, 0.16)) * vec2(0.85, 1.05);
    float warp = fbm2(vWorld.xz * 2.2 + 2.0, 4) - 0.5;
    float soot = 1.0 - smoothstep(0.42, 1.2, length(sq0) + 1.9 * warp);
    s.albedo = mix(s.albedo, vec3(0.007, 0.006, 0.0055), 0.93 * soot);
    float heap = soot * smoothstep(0.5, 0.68, fbm2(vWorld.xz * 5.5 + 7.0, 4) + 0.12 * (1.0 - length(sq0)));
    s.albedo = mix(s.albedo, vec3(0.2, 0.19, 0.175) * (0.45 + 1.1 * vnoise2(vWorld.xz * 38.0)), heap * 0.85);
    s.albedo = mix(s.albedo, vec3(0.008, 0.007, 0.006), soot * smoothstep(0.64, 0.74, vnoise2(vWorld.xz * 17.0 + 3.0)));
    s.rough = mix(s.rough, 0.94, soot);
    if (uDrum > 0.5) s.albedo *= 0.3;
  }
  if (uKind > 0.5 && uKind < 1.5){
    s.albedo *= 1.0 - 0.7 * vBreak;
    s.albedo *= 0.82 + 0.36 * vnoise(vec3(vWorld.xz * 3.3, seed * 9.0));
    s.albedo *= 1.0 - 0.3 * smoothstep(0.36, 0.62, gnoise(vec3(vWorld.xz * 31.0, 2.0))) * smoothstep(0.4, 0.7, vnoise2(vWorld.xz * 4.0));
  }
  float stain = blot(vWorld.xz * 0.55, 0.13);
  s.albedo *= 0.9 + 0.55 * stain * (uKind > 1.5 && uKind < 2.5 ? 0.45 : 1.0);
  float edgeD;
  if (uDrum < 0.5){
    vec3 dd = vInfo.yzw - abs(vLocal);
    dd.x = vInfo.y * (1.0 + vTaper * vLocal.z / vInfo.w) - abs(vLocal.x);
    edgeD = max(min(dd.x, dd.y), min(max(dd.x, dd.y), dd.z));
  } else edgeD = min(vLocal.y + 0.05, vInfo.z - vLocal.y);
  float wear = textureLod(uNoise, vWorld * 2.3 + off, 0.0).g;
  float arris = 1.0 - smoothstep(0.006, uKind > 2.5 ? 0.07 : 0.034, edgeD + (wear - 0.5) * (uKind > 2.5 ? 0.07 : 0.05));
  float jointDeep = uKind > 0.5 && uKind < 1.5 ? mix(0.3, 1.2, smoothstep(0.3, 0.7, vnoise2(vWorld.xz * 1.9 + 4.0))) : 1.0;
  s.albedo *= 1.0 - (uKind > 2.5 ? 0.04 : 0.38 * jointDeep) * arris;
  float r = length(vWorld.xz);
  float mossAt = smoothstep(0.02, 0.3, blot(vWorld.xz * 0.8, 0.37) + 0.55 * arris * smoothstep(0.35, 0.7, vnoise2(vWorld.xz * 0.9 + 23.0)) - 0.2 + 0.22 * smoothstep(3.0, 6.0, r) + (uKind > 0.5 && uKind < 1.5 ? 0.3 * step(0.86, hs.y) * smoothstep(0.35, 0.65, vnoise2(vWorld.xz * 7.0)) : 0.0))
               * smoothstep(1.5, 2.9, r + 0.9 * blot(vWorld.xz * 1.7, 0.71)) * smoothstep(0.3, 0.7, nm.y) * step(uKind, 2.5);
  if (uKind < 0.5) mossAt = max(mossAt, smoothstep(0.085, 0.015, vWorld.y) * smoothstep(0.32, 0.66, nfbm(vWorld * 6.0)));
  if (mossAt > 0.001){
    Surface m = fxTriplanar(MAT_MOSS, vWorld, nm, 0.9, dpx, dpy);
    m.albedo *= 0.75;
    s = fxBlend(s, m, mossAt * 0.9);
  }
  if (uKind > 0.5 && uKind < 2.5){
    float drift = exp(-max(vWorld.z + 6.62, 0.0) / 0.3) * step(uKind, 1.5);
    drift = max(drift, exp(-max(length(vWorld.xz - vec2(-4.5, -2.7)) - 0.74, 0.0) / 0.25));
    drift = max(drift, exp(-max(length(vWorld.xz - vec2(4.25, -4.1)) - 0.68, 0.0) / 0.25));
    drift = max(drift, exp(-max(r - 1.6, 0.0) / 0.13) * step(1.555, r) * smoothstep(-0.2, 0.7, vWorld.x / max(r, 0.1)));
    drift *= smoothstep(0.3, 0.68, vnoise2(vWorld.xz * 2.7 + 5.0));
    if (drift > 0.02){
      float fine = 0.0, px = length(fwidth(vWorld.xz));
      for (int k = 0; k < 3; k++){
        vec2 g = vWorld.xz * 24.0 + float(k) * vec2(0.37, 0.71);
        vec3 h = hashI3(ivec3(ivec2(floor(g)) + 1000, 3 + k));
        vec2 q = fract(g) - 0.5 - (h.xy - 0.5) * 0.35;
        float a = h.z * PI;
        vec2 rq = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
        fine = max(fine, (1.0 - smoothstep(0.025, 0.06, abs(rq.y))) * (1.0 - smoothstep(0.36, 0.46, abs(rq.x))) * (0.5 + h.x));
      }
      fine = mix(fine, 0.28, smoothstep(0.004, 0.014, px));
      vec3 needle = mix(vec3(0.12, 0.05, 0.014), vec3(0.2, 0.12, 0.035), vnoise2(vWorld.xz * 19.0));
      s.albedo = mix(s.albedo, needle, saturate(fine * drift * 1.2));
      s.rough = mix(s.rough, 0.85, fine * drift);
    }
    vec2 wd2 = (vWorld.xz - vec2(2.95, 0.02)) * vec2(1.25, 0.9);
    float dust = exp(-dot(wd2, wd2) * 2.6);
    if (dust > 0.03){
      float sp = smoothstep(0.46, 0.7, vnoise2(vWorld.xz * 61.0) * 0.75 + 0.35 * vnoise2(vWorld.xz * 7.0));
      s.albedo = mix(s.albedo, mix(vec3(0.3, 0.19, 0.085), vec3(0.09, 0.05, 0.025), step(0.62, vnoise2(vWorld.xz * 33.0))), saturate(sp * dust * 1.4));
    }
  }
  float ao = mix(1.0, s.ao, 0.8) * (1.0 - (uKind > 2.5 ? 0.15 : 0.4 * jointDeep) * arris);
  if (uKind > 2.5){
    float along = vObj.x + vObj.z + seed * 37.0;
    float level = 1.0 - smoothstep(0.35, 0.85, abs(nm.y));
    float coarse = 1.0 - smoothstep(0.025, 0.07, length(fwidth(vWorld)));
    vec3 bq = vObj * 9.0 + seed * 23.0;
    float b0 = vnoise(bq);
    vec3 bg = vec3(vnoise(bq + vec3(0.25, 0.0, 0.0)), vnoise(bq + vec3(0.0, 0.25, 0.0)), vnoise(bq + vec3(0.0, 0.0, 0.25))) - b0;
    s.n = normalize(s.n - (bg - s.n * dot(bg, s.n)) * 1.6 * coarse);
    s.albedo *= 0.88 + 0.24 * vnoise(vec3(vObj.x * 0.8, vObj.y * 17.0, vObj.z * 0.8));
    float pore = smoothstep(0.34, 0.6, gnoise(vObj * 27.0 + 5.0)) * smoothstep(0.45, 0.7, vnoise(vObj * 3.0)) * (1.0 - smoothstep(0.015, 0.04, length(fwidth(vWorld))));
    s.albedo *= 1.0 - 0.34 * pore;
    float wander = 0.35 * (vnoise(vObj * vec3(4.0, 2.6, 4.0) + 9.0) - 0.5);
    float streak = smoothstep(0.52, 0.8, vnoise2(vec2((along + wander * 0.4) * 6.0, vWorld.y * 1.3)) * 0.7 + 0.45 * vnoise2(vec2((along + wander) * 17.0, vWorld.y * 3.6)))
                 * smoothstep(0.34, 0.7, vnoise(vObj * vec3(2.2, 3.4, 2.2) + 31.0));
    s.albedo *= 1.0 - 0.11 * streak * level * smoothstep(0.3, 0.7, vnoise(vObj * vec3(3.0, 1.7, 3.0) + 3.0));
    s.albedo *= mix(1.0, 0.92 + 0.16 * vnoise(vObj * 34.0 + 5.0), coarse);
    s.albedo *= 0.84 + 0.32 * vnoise(vObj * vec3(4.2, 5.5, 4.2) + 11.0);
    float warm = smoothstep(0.55, 0.8, vnoise(vWorld * 1.7 + 3.0));
    s.albedo *= mix(vec3(1.0), vec3(1.1, 0.93, 0.74), warm * 0.42);
    s.albedo = mix(s.albedo, vec3(luma(s.albedo)) * vec3(0.95, 1.01, 1.08), 0.55 * smoothstep(3.5, 3.95, vWorld.y));
    float patchy = smoothstep(0.52, 0.66, vnoise(vWorld * 1.3 + 0.2));
    if (patchy > 0.0){
      vec2 swirl = vec2(vnoise(vObj * 9.0), vnoise(vObj * 9.0 + 7.0)) - 0.5;
      vec3 lc = worley2(vec2(along, vWorld.y) * 6.0 + swirl * 1.2 + vec2(0.0, seed * 9.0));
      float grown = fract(lc.z * 7.31), rim = 0.08 + 0.5 * grown * grown;
      float crust = (1.0 - smoothstep(0.55 * rim, rim, lc.x + 0.42 * (vnoise(vObj * 23.0) - 0.5) + 0.22 * (vnoise(vObj * 67.0) - 0.5))) * step(0.5, lc.z) * patchy;
      vec3 lcol = lc.z > 0.9 ? vec3(0.3, 0.15, 0.035) : lc.z > 0.7 ? vec3(0.27, 0.29, 0.24) : vec3(0.16, 0.2, 0.15);
      s.albedo = mix(s.albedo, lcol * (0.55 + 0.9 * vnoise(vObj * 57.0)), crust * 0.72);
    }
    float region = vnoise(vWorld * vec3(0.9, 0.65, 0.9) + 4.0) + 0.45 * (vnoise(vWorld * 2.6 + 1.0) - 0.5);
    s.albedo *= mix(0.66, 1.14, smoothstep(0.26, 0.72, region));
    float runs = smoothstep(0.56, 0.82, vnoise2(vec2((vWorld.x + vWorld.z) * 2.3, vWorld.y * 0.45) + 13.0))
               * smoothstep(0.34, 0.66, vnoise(vWorld * vec3(1.3, 0.8, 1.3) + 21.0)) * smoothstep(0.2, 0.9, vWorld.y);
    s.albedo *= 1.0 - 0.36 * runs * level * (0.75 + 0.5 * vnoise(vWorld * 17.0));
    float broad = nfbm(vWorld * 0.31 + 0.55);
    float foot = 1.0 - smoothstep(0.05, 0.85, vWorld.y + 1.3 * (broad - 0.5));
    s.albedo *= 1.0 - 0.4 * foot;
    float nz = 0.65 * vnoise(vWorld * 4.3 + 1.7) + 0.35 * vnoise(vWorld * 11.0);
    float ledge = smoothstep(0.5, 0.82, nm.y + 1.3 * (nz - 0.5));
    float joint = arris * smoothstep(0.55, 0.78, vnoise(vWorld * vec3(2.1, 9.0, 2.1) + 0.3)) * smoothstep(0.35, 0.65, broad + 0.12);
    float creep = foot > 0.0 ? foot * smoothstep(0.55, 0.75, vnoise(vWorld * vec3(7.0, 3.0, 7.0))) : 0.0;
    float green = max(ledge, max(joint * 0.95, creep * 0.8)) * mix(0.22, 1.0, smoothstep(0.45, 0.8, length(vWorld.xz - vec2(4.2, -2.3))))
                * mix(0.22, 1.0, smoothstep(0.45, 0.8, length(vWorld.xz - vec2(3.2, -3.75))));
    if (green > 0.001){
      Surface m = fxTriplanar(MAT_MOSS, vWorld, nm, 0.55, dpx, dpy);
      m.albedo *= 0.62 + 0.55 * vnoise(vWorld * 5.0);
      s = fxLerp(s, m, smoothstep(0.18, 0.82, green + 0.35 * (vnoise(vWorld * 23.0) - 0.5)) * 0.94);
      s.n = normalize(s.n);
    }
    if (seed > 1.5){
      vec3 pk = vWorld * 19.0;
      float peb = vnoise(pk), fine = vnoise(vWorld * 61.0);
      s.albedo = mix(vec3(0.085, 0.072, 0.056), vec3(0.2, 0.175, 0.135), smoothstep(0.35, 0.72, peb)) * (0.65 + 0.7 * fine);
      vec3 pg = vec3(vnoise(pk + vec3(0.2, 0.0, 0.0)), vnoise(pk + vec3(0.0, 0.2, 0.0)), vnoise(pk + vec3(0.0, 0.0, 0.2))) - peb;
      s.n = normalize(s.n - (pg - s.n * dot(pg, s.n)) * 2.2);
      s.rough = 0.95;
      ao *= 0.8;
    }
  }
  float ash = 0.0;
  vec2 lee = vWorld.xz - vec2(0.55, 0.3);
  lee += vec2(blot(vWorld.xz * 1.1, 0.05), blot(vWorld.xz * 1.1, 0.55)) * 1.9;
  float near = 1.0 - smoothstep(0.5, 2.6, length(lee * vec2(0.8, 1.2)));
  float grit = fbm2(vWorld.xz * 7.0, 4);
  vec2 wd = vec2(0.857, 0.515);
  float sal = dot(vWorld.xz, wd), sac = dot(vWorld.xz, vec2(-wd.y, wd.x)) + 0.7 * (fbm2(vWorld.xz * 1.3 + 9.0, 4) - 0.5);
  float drift = smoothstep(0.5, 0.7, fbm2(vec2(sal * 1.7, sac * 6.5) + 3.0, 4) + 0.2 * near);
  ash = drift * smoothstep(0.38, 0.66, grit + 0.3 * near) * near * smoothstep(0.6, 0.9, ng.y);
  float smear = smoothstep(1.0, 1.9, sal) * (1.0 - smoothstep(2.6, 5.2, sal + 2.2 * (fbm2(vWorld.xz * 2.4, 4) - 0.5)))
              * (1.0 - smoothstep(0.15, 0.95, abs(sac))) * smoothstep(0.3, 0.6, fbm2(vec2(sal * 2.0, sac * 7.0), 4));
  s.albedo *= 1.0 - 0.72 * smear * step(uKind, 2.5);
  s.albedo *= 1.0 - 0.45 * near * smoothstep(0.35, 0.65, fbm2(vWorld.xz * 2.1 + 4.0, 4));
  vec2 cg = vWorld.xz * 14.0;
  vec3 chh = hashI3(ivec3(ivec2(floor(cg)) + 3000, 9));
  if (uKind < 2.5 && chh.x < 0.26 * near){
    vec2 cd = fract(cg) - 0.5 - (chh.yz - 0.5) * 0.45;
    float ca = chh.z * 37.0;
    cd = mat2(cos(ca), -sin(ca), sin(ca), cos(ca)) * cd;
    float chip = smoothstep(0.04, -0.02, max(abs(cd.x) * 1.3, abs(cd.y) * 2.4) + 0.2 * (vnoise2(vWorld.xz * 60.0) - 0.5) - 0.2 - 0.14 * chh.y);
    s.albedo = mix(s.albedo, chh.y > 0.62 ? vec3(0.17, 0.158, 0.148) : vec3(0.011, 0.009, 0.008), chip * smoothstep(0.6, 0.9, ng.y));
  }
  s.albedo = mix(s.albedo, vec3(0.19, 0.175, 0.16) * (0.5 + vnoise2(vWorld.xz * 37.0)), ash * 0.75);
  if (uKind > 2.5) ao *= mix(0.55, 1.0, smoothstep(0.0, 0.5, vWorld.y));
  else if (uKind > 1.5) ao = 1.0 - 0.35 * arris;
  else {
    ao *= 1.0 - 0.55 * exp(-max(r - 1.56, 0.0) / 0.09);
    for (int i = 0; i < ${RUBBLE}; i++){
      vec4 b = uRubble[i];
      if (b.w > 0.0 && uKind > 0.5) ao *= 1.0 - 0.55 * exp(-max(length(vWorld.xz - b.xz) - b.w * 0.7, 0.0) / 0.1);
    }
  }
  float pool = 0.0;
  if (uKind > 0.5 && uKind < 1.5){
    const vec4 POOL[5] = vec4[5](vec4(-1.55, 1.6, 0.95, 0.55), vec4(1.6, 1.45, 0.65, 0.45), vec4(-2.75, 0.25, 0.85, 0.55), vec4(2.75, -0.55, 0.9, 0.5), vec4(-1.9, -2.5, 0.75, 0.55));
    vec2 wq = vWorld.xz + 0.3 * (vec2(fbm2(vWorld.xz * 1.3, 3), fbm2(vWorld.xz * 1.3 + 17.0, 3)) - 0.5);
    float low = -1.0;
    for (int i = 0; i < 5; i++) low = max(low, 1.0 - length((wq - POOL[i].xy) / POOL[i].zw));
    low += 0.26 * (fbm2(vWorld.xz * 2.3 + 5.0, 3) - 0.45) + 0.07 * (0.55 - s.height);
    low += 0.025 * (fbm2(vWorld.xz * 11.0 + 2.0, 3) - 0.43);
    pool = smoothstep(0.085, 0.175, low) * smoothstep(1.75, 2.0, r) * smoothstep(0.8, 0.95, ng.y) * (1.0 - 0.6 * mossAt) * (1.0 - smoothstep(0.5, 0.95, arris));
    float damp = smoothstep(-0.2, 0.12, low) * smoothstep(1.6, 2.2, r);
    s.albedo *= 1.0 - 0.5 * damp;
    s.rough = mix(s.rough, 0.34, damp * 0.8);
    s.rough = mix(s.rough, 0.06, pool);
    s.n = normalize(mix(s.n, vec3(0.0, 1.0, 0.0), pool));
    s.albedo *= 1.0 - 0.4 * pool;
  }
  if (uKind > 0.5 && uKind < 1.5) s.rough = max(s.rough, 0.8 * arris * (1.0 - pool));
  if (uKind < 2.5 && pool < 0.01 && s.rough > 0.3) s.rough = max(s.rough, 0.86);
  if (uKind > 1.5 && uKind < 2.5){
    for (int i = 0; i < 4; i++){
      float a = float(i) * 1.5707963 + 0.4;
      vec2 d = vWorld.xz - vec2(cos(a), sin(a)) * 0.745;
      float press = exp(-dot(d, d) / 0.0030);
      s.albedo *= 1.0 - 0.7 * press;
      ao *= 1.0 - 0.6 * press;
    }
  }
  if (uKind > 2.5 && vInfo.w > 0.9){
    vec2 lf = normalize(-vWorld.xz);
    ao *= mix(0.42, 1.0, smoothstep(-0.35, 0.45, dot(normalize(nm.xz + vec2(1e-4)), lf)));
  }
  vec3 col = setLight(vWorld, s.n, v, s.albedo, max(s.rough, 0.06), vec3(0.04), ao, -1);
  float shaft_ = uKind > 2.5 ? step(0.9, vInfo.w) : 0.0;
  if (uKind > 2.5) col += s.albedo * vec3(0.062, 0.096, 0.19) * ao * (mix(0.82, 0.3, shaft_) * (0.45 + 0.55 * saturate(dot(s.n, normalize(vec3(0.3, 0.7, 0.65)))))
                          + 0.8 * pow(saturate(dot(s.n, normalize(vec3(-0.55, 0.82, -0.12)))), 3.0)
                          + shaft_ * 1.5 * pow(saturate(dot(s.n, normalize(vec3(-0.93, 0.25, 0.1)))), 2.0));
  if (uKind > 2.5) col *= 1.0 - 0.65 * smoothstep(0.75, 0.92, vWorld.x) * (1.0 - smoothstep(1.35, 1.65, vWorld.x))
                                 * (1.0 - smoothstep(-7.1, -6.9, vWorld.z)) * (1.0 - smoothstep(1.55, 1.75, vWorld.y));
  if (pool > 0.001){
    float wt = uTime * (TAU / 8.0), ph = 5.0 * vnoise2(vWorld.xz * 3.1);
    vec2 slope = 0.011 * vec2(0.83, 0.56) * cos(dot(vWorld.xz, vec2(21.0, 14.0)) - wt * 11.0 + ph)
               + 0.009 * vec2(-0.45, 0.9) * cos(dot(vWorld.xz, vec2(-12.0, 24.0)) - wt * 9.0 - 0.7 * ph);
    vec3 nw = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 rf = reflect(-v, nw);
    float F = 0.02 + 0.98 * pow(1.0 - saturate(dot(nw, v)), 5.0);
    float el = atan(rf.y, length(rf.xz)), az = atan(rf.x, -rf.z);
    float open = smoothstep(-0.56, -0.44, az) * (1.0 - smoothstep(0.02, 0.12, az));
    float tn = textureLod(uNoise, vec3(az * 1.7, 0.31, 0.77), 0.0).b;
    float crown = mix(0.2 + 0.34 * (tn - 0.5) + 0.08 * (1.0 - abs(fract(az * 8.0 + 3.0 * tn) * 2.0 - 1.0)), -0.05, open);
    float sil = 1.0 - smoothstep(-0.015, 0.015, el - crown);
    float stone = 0.0;
    if (rf.z < -0.05){
      vec3 hw = vWorld + rf * ((-7.2 - vWorld.z) / rf.z);
      float x = hw.x, ax = x + 3.25, ragged = textureLod(uNoise, vec3(x * 0.55, 0.5, 0.2), 0.0).g - 0.5;
      float xr = x + 0.7 * (textureLod(uNoise, vec3(hw.y * 0.6, x * 0.35, 0.8), 0.0).r - 0.5);
      float head = xr < -10.6 || xr > 6.9 ? -9.0 : xr < -5.4 ? 2.4 : xr < -1.1 ? 3.9 : xr < 0.9 ? -9.0 : 2.0;
      float hole = step(abs(ax), 1.3) * step(hw.y, 2.3 + sqrt(max(1.69 - ax * ax, 0.0)));
      stone = smoothstep(0.05, -0.05, hw.y - head - ragged * 0.8) * (1.0 - hole);
    }
    float shaft = 0.0;
    float sway = 0.1 * (vnoise2(vec2(vWorld.x * 6.0 + vWorld.z * 2.0, vWorld.z * 13.0)) - 0.5);
    for (int i = 0; i < 2; i++){
      vec4 c = i == 0 ? vec4(-4.5, -2.7, 0.47, 6.5) : vec4(4.25, -4.1, 0.43, 3.3);
      vec2 d = c.xy - vWorld.xz;
      float tt = dot(d, rf.xz) / max(dot(rf.xz, rf.xz), 1e-4);
      if (tt > 0.0) shaft = max(shaft, (1.0 - smoothstep(c.z - 0.05, c.z + 0.04, length(d - rf.xz * tt) + sway)) * step(vWorld.y + rf.y * tt, c.w));
    }
    float veil = 0.7 + 0.6 * smoothstep(0.35, 0.68, textureLod(uNoise, vec3(rf.xz / max(rf.y, 0.15) * 0.21 + vec2(0.3, 0.7), 0.41), 0.0).b);
    vec3 back = mix((min(fxSkyBase(rf), vec3(0.08)) * 2.2 + vec3(0.009, 0.014, 0.026)) * veil, vec3(0.008, 0.011, 0.015) + vec3(0.016, 0.007, 0.002) * uFlick, sil);
    back = mix(back, vec3(0.012, 0.012, 0.015) + vec3(0.04, 0.018, 0.006) * uFlick, stone);
    back = mix(back, vec3(0.014, 0.014, 0.017) + vec3(0.075, 0.034, 0.011) * uFlick, shaft);
    float seen = fireShadow(vWorld, vWorld + vec3(0.0, 0.02, 0.0), -1);
    col *= 1.0 - 0.55 * pool;
    col += (back * max(F, 0.14) + flameMirror(vWorld, rf) * max(F, 0.3) * seen) * pool;
    col += vec3(1.0, 0.4, 0.09) * uFlick * 0.32 * pow(max(dot(rf, normalize(flameCentre() - vWorld)), 0.0), 20.0) * seen * pool;
  }
  vec2 g = mat2(0.79, 0.61, -0.61, 0.79) * vWorld.xz * 19.0;
  vec3 ch = hashI3(ivec3(ivec2(floor(g)) + 2000, 5));
  float clump = smoothstep(0.52, 0.8, vnoise2(vWorld.xz * 2.6 + 3.1)) * smoothstep(0.35, 0.75, vnoise2(vWorld.xz * 0.9 + 8.0));
  float prob = 0.12 * clump * (1.0 - smoothstep(1.2, 2.8, length(lee))) * smoothstep(0.7, 0.9, ng.y);
  if (ch.x < prob){
    vec2 cd = fract(g) - 0.5 - (ch.yz - 0.5) * 0.6;
    float ca = ch.y * 23.0;
    float d = length(mat2(cos(ca), -sin(ca), sin(ca), cos(ca)) * cd * vec2(0.6, 1.5)) + 0.07 * (vnoise2(g * 7.0) - 0.5);
    float cr = 0.07 + 0.09 * ch.y;
    float age = mod(uTime - ch.z * 8.0, 8.0);
    float fleck = smoothstep(cr, cr * 0.3, d);
    float hot = exp(-age / 0.85) * smoothstep(0.0, 0.05, age);
    col = mix(col, col * 0.55 + vec3(0.012, 0.011, 0.01), fleck * smoothstep(0.3, 2.5, age));
    vec3 glowC = blackbodyColor(800.0 + 720.0 * exp(-age / 0.9)) * hot;
    col += glowC * fleck * (0.6 + 1.0 * smoothstep(0.35, 0.75, vnoise2(g * 11.0 + ch.z * 9.0))) + glowC * 0.07 * exp(-sq(d / (cr * 2.2)));
  }
  if (uKind > 1.5 && uKind < 2.5 && ng.y > 0.6){
    vec2 warpE = vec2(vnoise2(vWorld.xz * 9.0), vnoise2(vWorld.xz * 9.0 + 7.3)) - 0.5;
    vec2 g2 = mat2(0.83, 0.56, -0.56, 0.83) * (vWorld.xz + 0.05 * warpE) * 17.0;
    vec3 h2 = hashI3(ivec3(ivec2(floor(g2)) + 1000, 57));
    float heapE = smoothstep(0.7, 0.15, length((vWorld.xz - vec2(0.14, 0.2)) * vec2(0.9, 1.15)) + 0.6 * (vnoise2(vWorld.xz * 4.0) - 0.5));
    if (h2.x < 0.3 * heapE * smoothstep(0.3, 0.72, vnoise2(vWorld.xz * 6.0 + 3.0))){
      vec2 cd = fract(g2) - 0.5 - (h2.yz - 0.5) * 0.4;
      float ca = h2.z * 31.0, size = 0.11 + 0.27 * sq(fract(h2.z * 17.0));
      float lump = smoothstep(size, size * 0.5, length(mat2(cos(ca), -sin(ca), sin(ca), cos(ca)) * cd * vec2(0.8, 1.3)) + 0.2 * (vnoise2(g2 * 3.0) - 0.5));
      float live = step(h2.y, 0.6);
      float pulse = smoothstep(0.32, 0.72, vnoise(vec3(vWorld.xz * 11.0, h2.y * 9.0) + loopDrift(1.6)));
      col = mix(col, col * 0.35 + vec3(0.012, 0.011, 0.0105) * (1.0 + 2.0 * vnoise2(g2 * 2.0)), lump);
      col += blackbodyColor(900.0 + 330.0 * pulse * fract(h2.y * 7.0)) * lump * live * (0.25 + 1.2 * pulse) * (0.4 + 0.9 * vnoise2(g2 * 1.7 + 5.0));
    }
  }
  vec2 bc = vWorld.xz - vec2(-0.56, 0.8);
  if (uKind > 1.5 && uKind < 2.5 && dot(bc, bc) < 0.2 && ng.y > 0.6){
    vec2 gg = mat2(0.72, -0.69, 0.69, 0.72) * bc * 21.0;
    vec3 h = hashI3(ivec3(ivec2(floor(gg)) + 500, 31));
    if (h.x < 0.3 * exp(-dot(bc, bc) / 0.06)){
      vec2 cd = fract(gg) - 0.5 - (h.yz - 0.5) * 0.4;
      float ca = h.z * 29.0;
      float chip = smoothstep(0.3, 0.14, length(mat2(cos(ca), -sin(ca), sin(ca), cos(ca)) * cd * vec2(0.7, 1.5)));
      float age = mod(uTime - (4.85 + 0.6 * h.y), 8.0);
      col = mix(col, col * 0.5 + vec3(0.01, 0.009, 0.008), chip * smoothstep(0.6, 3.0, age));
      col += blackbodyColor(850.0 + 650.0 * exp(-age / 1.2)) * chip * (0.7 + 1.6 * h.z) * exp(-age / 1.3) * smoothstep(0.0, 0.08, age);
    }
  }
  if (uKind > 1.5 && uKind < 2.5 && ng.y > 0.6){
    float contact = 0.0;
    for (int i = 0; i < 4; i++){
      float a = float(i) * (TAU / 4.0) + 0.4;
      vec2 dir = vec2(cos(a), sin(a));
      float k = clamp(dot(vWorld.xz, dir), 0.69, 0.79);
      contact = max(contact, exp(-dot(vWorld.xz - dir * k, vWorld.xz - dir * k) / 0.0016));
    }
    col *= 1.0 - 0.72 * contact;
  }
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const AIR_FS = `
#include <common>
#include <camera>
#include <scenedepth>
uniform sampler2D uFire;
uniform float uFlick, uTime;
uniform vec3 uJitter;
out vec4 o;
void main(){
  vec4 c = texelFetch(uFire, ivec2(0, 0), 0);
  vec3 centre = (c.w > 1e-4 ? mix(vec3(0.0, 1.75, 0.0), clamp(c.xyz, vec3(-0.5, 1.3, -0.5), vec3(0.5, 2.3, 0.5)), 0.6) : vec3(0.0, 1.75, 0.0)) + uJitter;
  vec3 rd = rayDir(gl_FragCoord.xy), L = centre - uCamPos;
  float tmax = min(sceneDistance(gl_FragCoord.xy / uViewport), 60.0);
  float t0 = dot(L, rd);
  float h = sqrt(max(dot(L, L) - t0 * t0, 0.0) + 0.45);
  float a = atan((tmax - t0) / h) + atan(t0 / h);
  vec3 q = uCamPos + rd * t0 - centre;
  float halo = exp(-(q.x * q.x + q.z * q.z + 0.45 * q.y * q.y) / 0.2);
  float wide = exp(-(q.x * q.x + q.z * q.z + 0.5 * q.y * q.y) / 1.3);
  o = vec4(vec3(1.0, 0.4, 0.12) * uFlick * texelFetch(uFire, ivec2(1, 0), 0).a * (0.0048 * a / h + 0.015 * halo + 0.0048 * wide), 0.0);
}`;

  const DRUM_VS = `
#include <common>
#include <camera>
#include <noise>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aCentre;
layout(location = 3) in vec4 aShape;
layout(location = 4) in vec4 aQuat;
out vec3 vWorld; out vec3 vN; out vec3 vObj; out vec3 vLocal; out float vBreak; flat out vec4 vInfo; flat out float vTaper;
${QROT}
void main(){
  vBreak = 0.0; vTaper = 0.0;
  float a = atan(aPos.z, aPos.x + 1e-6);
  float rad = length(aPos.xz);
  float fl = fract(a / TAU * 20.0) * 2.0 - 1.0;
  float flute = 1.0 - aShape.w * sqrt(max(1.0 - fl * fl, 0.0));
  float flc = clamp(fl, -0.82, 0.82);
  float dflute = aShape.w * flc / sqrt(1.0 - flc * flc) * (40.0 / TAU);
  vec3 local = vec3(aPos.x * aShape.x * flute, aPos.y * aShape.y, aPos.z * aShape.x * flute);
  vec3 seedOff = vec3(aCentre.w * 9.1, aCentre.w * 5.7, aCentre.w * 2.3);
  vec3 q = local + seedOff;
  float edge = smoothstep(0.86, 1.0, rad) * (smoothstep(0.93, 1.0, aPos.y) + smoothstep(0.07, 0.0, aPos.y));
  vec3 radial = vec3(cos(a), 0.0, sin(a));
  float w = gnoise(q * 5.0) * 0.016 + gnoise(q * 13.0) * 0.007 - smoothstep(0.2, 0.6, gnoise(q * 6.0 + 8.0)) * 0.035 * edge;
  local += radial * w * step(0.2, rad);
  if (aShape.z > 0.5 && aPos.y > 0.6){
    float k = smoothstep(0.6, 1.0, aPos.y);
    local.y -= k * aShape.y * (0.5 * vnoise(vec3(local.xz * 7.0, aCentre.w * 20.0)) + 0.22 * vnoise(vec3(local.xz * 19.0, 3.0)) + 0.35 * (local.x / aShape.x * 0.5 + 0.5) - 0.2);
  }
  vec3 world = qrot(aQuat, local) + aCentre.xyz;
  vec3 nl = abs(aNormal.y) > 0.5 ? aNormal : normalize(radial - vec3(-radial.z, 0.0, radial.x) * dflute / flute);
  vWorld = world; vN = qrot(aQuat, nl); vObj = local + seedOff; vLocal = local; vInfo = vec4(aCentre.w, aShape.xyz);
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

  const IRON_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
out vec3 vWorld; out vec3 vN;
void main(){
  vWorld = aPos; vN = aNormal;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

  const IRON_FS = `
#include <camera>
${LIGHTING}
in vec3 vWorld; in vec3 vN;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  vec3 q = vWorld * 72.0;
  float h0 = vnoise(q);
  vec3 g = vec3(vnoise(q + vec3(0.3, 0.0, 0.0)), vnoise(q + vec3(0.0, 0.3, 0.0)), vnoise(q + vec3(0.0, 0.0, 0.3))) - h0;
  n = normalize(n - (g - n * dot(g, n)) * 0.4);
  vec3 fq = vWorld * 13.0;
  float f0n = vnoise(fq);
  vec3 fg = vec3(vnoise(fq + vec3(0.2, 0.0, 0.0)), vnoise(fq + vec3(0.0, 0.2, 0.0)), vnoise(fq + vec3(0.0, 0.0, 0.2))) - f0n;
  n = normalize(n - (fg - n * dot(fg, n)) * 1.0);
  float rust = smoothstep(0.52, 0.72, fbm(vWorld * 11.0, 4));
  vec3 albedo = mix(vec3(0.012, 0.011, 0.0105), vec3(0.038, 0.02, 0.011), rust);
  vec3 f0 = mix(vec3(0.11, 0.104, 0.098), vec3(0.05, 0.034, 0.024), rust);
  float rough = mix(0.55, 0.82, rust) + 0.1 * vnoise(vWorld * 90.0);
  float lick = fbm(vWorld * vec3(9.0, 4.0, 9.0) + 4.0, 4);
  float soot = smoothstep(1.04, 1.2, vWorld.y + 0.34 * (lick - 0.5)) * smoothstep(0.34, 0.6, lick + 0.1 * fbm(vWorld * 37.0, 2));
  albedo *= 1.0 - 0.75 * soot;
  f0 *= 1.0 - 0.72 * soot;
  rough = mix(rough, 0.97, soot);
  vec3 fw = fwidth(n);
  rough = min(1.0, sqrt(rough * rough + min(dot(fw, fw) * 0.6, 0.3)));
  vec3 col = setLight(vWorld, n, v, albedo, max(rough, 0.55), f0 * 0.85, 1.0, -1);
  float inner = smoothstep(0.0, 0.45, dot(n, normalize(flameCentre() - vWorld))) * smoothstep(1.0, 1.14, vWorld.y);
  col += (vec3(0.11, 0.19, 0.36) * f0 + vec3(0.009, 0.017, 0.033)) * pow(1.0 - saturate(dot(n, v)), 2.6) * saturate(0.6 + dot(n, uWSunDir)) * (1.0 - 0.9 * inner);
  vec3 rf = reflect(-v, n);
  vec3 oc = flameCentre() - vWorld;
  float tc = dot(oc, rf), miss = sqrt(max(dot(oc, oc) - tc * tc, 0.0));
  float cover = tc > 0.0 ? smoothstep(0.45 + 0.4 * rough, 0.45 - 0.35 * rough, miss) : 0.0;
  vec3 F = f0 + (vec3(0.12) - f0) * pow(1.0 - saturate(dot(n, v)), 5.0);
  float seen = fireShadow(vWorld, vWorld + n * 0.02, -1);
  float open = mix(0.1, 1.0, smoothstep(0.7, 0.98, vWorld.y));
  col += vec3(2.2, 0.9, 0.28) * uFlick * F * cover * seen * open * (1.0 - 0.6 * soot);
  col += vec3(1.0, 0.45, 0.12) * f0 * pow(max(dot(rf, normalize(oc)), 0.0), 12.0) * 2.2 * uFlick * seen * (1.0 - 0.6 * rust) * open;
  col += F * vec3(0.36, 0.155, 0.052) * uFlick * (1.0 - smoothstep(0.55, 0.8, vWorld.y)) * saturate(0.45 - 1.4 * rf.y);
  float r = length(vWorld.xz);
  float bed = 1.13 - 0.2 * sq(min(r, 0.7) / 0.62);
  float hot = (1.0 - smoothstep(-0.02, 0.15, vWorld.y - bed)) * smoothstep(0.76, 0.86, vWorld.y) * smoothstep(0.86, 0.74, r)
            * smoothstep(0.22, 0.78, fbm(vWorld * 7.0 + 2.3, 3)) * 1.05;
  float Lc = luma(col);
  col /= 1.0 + 0.8 * inner * max(Lc - 0.09, 0.0) / 0.09;
  col *= mix(vec3(1.0), vec3(1.08, 0.82, 0.6), inner * smoothstep(0.02, 0.1, Lc));
  float lip = smoothstep(0.56, 0.68, abs(vWorld.x)) * smoothstep(1.13, 1.18, vWorld.y) * inner;
  col *= 1.0 - lip * (0.8 - 0.4 * smoothstep(0.45, 0.75, vnoise(vWorld * 47.0)));
  float breathe = 0.86 + 0.14 * sin(uTime * (TAU / 8.0) * 3.0 + vWorld.x * 7.0 + vWorld.z * 5.0);
  col = col * (1.0 - 0.45 * min(hot, 1.0)) + vec3(0.085, 0.016, 0.0024) * hot * hot * hot * breathe;
  o = vec4(col, 1.0);
}`;

  const LOG_VS = `
#include <common>
#include <camera>
#include <noise>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
uniform vec4 uBreak;
out vec3 vWorld; out vec3 vN; out vec3 vCoord; flat out vec4 vInfo; out float vCap; out vec2 vWood;
out vec2 vCut;
out float vAcross;
out vec3 vBark;
void main(){
  vec3 axis = aB.xyz - aA.xyz;
  float len = length(axis);
  vec3 t = axis / len;
  vec3 e1 = normalize(cross(t, abs(t.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 e2 = cross(e1, t);
  float a = atan(aPos.z, aPos.x + 1e-6);
  float rad = length(aPos.xz);
  float s = aPos.y * len;
  float seed = aA.w;
  float wood = step(5.0, seed);
  float split = seed > 25.0 ? 2.0 : seed > 15.0 ? 1.0 : 0.0;
  vec3 nq = vec3(cos(a) * 1.7, s * 7.0 + seed * 31.0, sin(a) * 1.7);
  float bumpy = 1.0 + 0.2 * gnoise(nq) + 0.09 * gnoise(nq * 2.9) + 0.14 * gnoise(vec3(s * 3.3, seed * 9.0, 0.0));
  float taper = 1.0 - 0.18 * smoothstep(0.72, 1.0, aPos.y);
  float ridge = 1.0;
  if (wood < 0.5){
    bumpy += 0.22 * smoothstep(0.25, 0.75, gnoise(nq * 0.7 + 17.0)) - 0.2 * smoothstep(0.1, 0.6, gnoise(vec3(s * 6.0, seed * 29.0, a * 0.8)));
    float waist = fract(seed * 5.3) * 0.6 + 0.2;
    if (gl_InstanceID == 8) bumpy += 0.28 * gnoise(vec3(s * 13.0, a * 1.3, 7.0)) - 0.12 * smoothstep(0.6, 1.0, aPos.y);
    taper *= 1.0 - 0.17 * exp(-sq((aPos.y - waist) / 0.11)) - 0.12 * smoothstep(0.22, 0.0, aPos.y);
  }
  if (wood > 0.5){
    ridge = smoothstep(0.0, 0.28, abs(gnoise(vec3(cos(a) * 3.1, s * 4.5 + seed * 3.0, sin(a) * 3.1))));
    bumpy = 1.0 + 0.1 * gnoise(nq) + mix(0.07, 0.2, smoothstep(0.1, 0.16, aB.w)) * (ridge - 0.65) + 0.1 * gnoise(vec3(s * 3.3, seed * 9.0, 0.0));
    taper = 1.0 - 0.04 * smoothstep(0.6, 1.0, aPos.y);
  }
  float r = aB.w * bumpy * taper * rad;
  float endJag = aNormal.y > 0.5 ? 1.0 : aNormal.y < -0.5 ? -1.0 : 0.0;
  float atEnd = aPos.y > 0.999 ? 1.0 : aPos.y < 0.001 ? -1.0 : 0.0;
  float jag = atEnd * (gnoise(vec3(aPos.x * 3.1, seed * 17.0, aPos.z * 3.1)) * 0.045 + 0.016 * gnoise(vec3(aPos.x * 9.0, seed * 5.0, aPos.z * 9.0)) + 0.012) * (wood > 0.5 ? 0.12 : 1.0);
  float roll = wood > 0.5 ? fract(seed * 7.31) * TAU : 0.0;
  vec2 cs = vec2(cos(a), sin(a)) * r;
  float face = 0.0; vec2 fn = vec2(0.0);
  float splinter = 0.006 * gnoise(vec3(rad * aB.w * 90.0, s * 6.0, seed * 5.0));
  if (split > 0.5 && cs.y < splinter){ cs.y = splinter; face = 1.0; fn = vec2(0.0, -1.0); }
  if (split > 1.5 && cs.x < splinter){ cs.x = splinter; face = 1.0; fn = vec2(-1.0, 0.0); }
  mat2 R = mat2(cos(roll), sin(roll), -sin(roll), cos(roll));
  vec2 csr = R * cs, fnr = R * fn;
  vec3 dir = e1 * cos(a + roll) + e2 * sin(a + roll);
  vec3 w = aA.xyz + t * (s + jag) + e1 * csr.x + e2 * csr.y;
  if (wood < 0.5){
    vec2 bow = (vec2(fract(seed * 13.1), fract(seed * 7.7)) - 0.5) * 0.085 * sin(PI * aPos.y)
             + (vec2(fract(seed * 3.3), fract(seed * 11.9)) - 0.5) * 0.03 * sin(3.0 * PI * aPos.y);
    w += e1 * bow.x + e2 * bow.y;
  }
  float along = 10.0;
  if (wood < 0.5 && gl_InstanceID == 2){
    along = s - dot(uBreak.xyz - aA.xyz, t);
    float tb = uBreak.w;
    float sag = tb < 4.1 ? (1.0 - exp(-tb * 16.0)) * (1.0 + 0.7 * exp(-tb * 5.0) * cos(tb * 19.0)) * (1.0 - smoothstep(1.8, 4.1, tb)) : 0.0;
    w.y -= 0.024 * sag * max(0.0, 1.0 - abs(along) / 0.34);
  }
  vN = abs(aNormal.y) > 0.5 ? t * aNormal.y : face > 0.5 ? e1 * fnr.x + e2 * fnr.y : dir;
  float pith = wood > 0.5 && split > 0.5 ? length(cs) / max(aB.w, 1e-4) : rad;
  vWorld = w; vCoord = vec3(a, s, pith); vInfo = vec4(seed, aB.w, len, float(gl_InstanceID)); vCap = endJag;
  vWood = vec2(face, wood > 0.5 ? ridge : along);
  vCut = vec2(1.0);
  vAcross = face > 0.5 ? (abs(fn.y) > 0.5 ? cos(a) : sin(a)) : 0.0;
  vBark = vec3(cos(a) * 3.1, s * 4.5 + seed * 3.0, sin(a) * 3.1);
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const LOG_FS = `
#include <camera>
${LIGHTING}
in vec3 vWorld; in vec3 vN; in vec3 vCoord; flat in vec4 vInfo; in float vCap; in vec2 vWood; in vec3 vBark; in vec2 vCut; in float vAcross;
out vec4 o;
uniform vec4 uBreak;
vec2 charBlocks(vec2 uv, float around, float seed){
  int sd = int(seed * 997.0);
  float row = floor(uv.y);
  float lo = row + (hashI3(ivec3(int(row) + 512, sd, 11)).x - 0.5) * 0.62;
  float hi = row + 1.0 + (hashI3(ivec3(int(row) + 513, sd, 11)).x - 0.5) * 0.62;
  if (uv.y < lo){ row -= 1.0; hi = lo; lo = row + (hashI3(ivec3(int(row) + 512, sd, 11)).x - 0.5) * 0.62; }
  else if (uv.y >= hi){ row += 1.0; lo = hi; hi = row + 1.0 + (hashI3(ivec3(int(row) + 513, sd, 11)).x - 0.5) * 0.62; }
  float x = uv.x + hashI3(ivec3(int(row) + 512, sd, 23)).x * around;
  float col = floor(x);
  float a = col + (hashI3(ivec3(int(mod(col, around)) + 64, int(row) + 512, sd)).x - 0.5) * 0.7;
  float b = col + 1.0 + (hashI3(ivec3(int(mod(col + 1.0, around)) + 64, int(row) + 512, sd)).x - 0.5) * 0.7;
  if (x < a){ col -= 1.0; b = a; a = col + (hashI3(ivec3(int(mod(col, around)) + 64, int(row) + 512, sd)).x - 0.5) * 0.7; }
  else if (x >= b){ col += 1.0; a = b; b = col + 1.0 + (hashI3(ivec3(int(mod(col + 1.0, around)) + 64, int(row) + 512, sd)).x - 0.5) * 0.7; }
  float dx = min(x - a, b - x) * 0.046;
  float dy = min(uv.y - lo, hi - uv.y) * 0.066 * 0.8;
  float id = hashI3(ivec3(int(mod(col, around)) + 64, int(row) + 512, sd + 5)).y;
  return vec2(min(dx, dy), id);
}
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 ng = cross(dFdx(vWorld), dFdy(vWorld));
  ng /= max(length(ng), 1e-12);
  if (dot(ng, v) < 0.0) ng = -ng;
  vec3 n = normalize(mix(normalize(vN), ng, 0.55));
  float seed = fract(vInfo.x), radius = vInfo.y;
  if (vInfo.x > 5.0){
    float cut = min(vCut.x, vCut.y);
    float face = 1.0 - smoothstep(0.0, 0.005, cut);
    bool end = abs(vCap) > 0.5;
    n = normalize(mix(normalize(vN), ng, end ? 0.55 : (radius > 0.15 ? 0.0 : 0.2) * smoothstep(0.004, 0.022, cut)));
    const mat3 TURN = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
    vec3 stretch = radius > 0.15 && !end ? vec3(1.0, 0.24, 1.0) : vec3(1.0);
    vec3 q = TURN * (vWorld * stretch) * 41.0;
    float h0 = gnoise(q);
    vec3 g = (vec3(gnoise(q + vec3(0.3, 0.0, 0.0)), gnoise(q + vec3(0.0, 0.3, 0.0)), gnoise(q + vec3(0.0, 0.0, 0.3))) - h0) * TURN * stretch;
    float tiny = smoothstep(0.009, 0.022, length(fwidth(vWorld)));
    n = normalize(n - (g - n * dot(g, n)) * (end ? 0.3 : face > 0.5 ? (radius > 0.15 ? 0.25 : 0.45) : radius > 0.15 ? 1.1 : 1.15) * (1.0 - 0.9 * tiny * (end || face > 0.5 ? 1.0 : 0.5)));
    float ridged = 0.017 * (vnoise2(vec2(vCoord.z * 3.0 + 0.9 * vnoise2(vec2(vCoord.y * 7.0, seed * 3.0)), vCoord.y * 3.5 + seed * 9.0)) - 0.5)
                 * (1.0 - smoothstep(0.2, 0.45, fwidth(vCoord.z) * 3.0));
    {
      vec3 px = dFdx(vWorld), py = dFdy(vWorld), r1 = cross(py, n), r2 = cross(n, px);
      float det = dot(px, r1);
      vec3 bent = abs(det) * n - sign(det) * (dFdx(ridged) * r1 + dFdy(ridged) * r2);
      if (!end && radius <= 0.15 && dot(bent, bent) > 1e-24) n = normalize(mix(n, normalize(bent), face));
    }
    vec3 wood;
    if (end){
      vec2 c = vec2(cos(vCoord.x), sin(vCoord.x)) * vCoord.z;
      vec2 pc = vInfo.x > 15.0 ? vec2(0.0) : (vec2(fract(seed * 13.7), fract(seed * 29.3)) - 0.5) * 0.62;
      vec2 d = c - pc;
      float rd = length(d * vec2(1.0, 1.18)) + 0.11 * (vnoise2(c * 2.6 + seed * 11.0) - 0.5) + 0.04 * (vnoise2(c * 9.0 + seed) - 0.5);
      float ph = rd * 12.0 + 2.2 * vnoise(vec3(rd * 5.0, seed * 17.0, 0.5));
      float late = smoothstep(0.62, 0.9, fract(ph)) * (1.0 - smoothstep(0.92, 1.0, fract(ph)));
      late = mix(late, 0.17, smoothstep(0.25, 0.8, fwidth(ph)));
      wood = mix(vec3(0.25, 0.17, 0.1), vec3(0.36, 0.28, 0.185), smoothstep(0.2, 0.8, rd)) * (1.0 - 0.34 * late)
           * (0.7 + 0.6 * vnoise2(c * 34.0 + seed * 7.0));
      float sa = fract(seed * 4.37) * 3.14;
      vec2 sdir = vec2(cos(sa), sin(sa));
      wood *= 0.8 + 0.4 * vnoise2(vec2(dot(c, sdir) * 31.0, dot(c, vec2(-sdir.y, sdir.x)) * 3.0));
      float aged = fract(seed * 5.17 + 0.3);
      wood = mix(wood, vec3(luma(wood)) * vec3(1.1, 0.96, 0.8), 0.3 * aged) * (1.0 - 0.14 * aged)
           * (0.82 + 0.36 * vnoise2(c * 5.0 + seed * 3.0));
      float an = atan(d.y, d.x + 1e-6), check = 0.0;
      for (int k = 0; k < 3; k++){
        float ak = fract(seed * (3.7 + 2.9 * float(k))) * TAU, len = 0.45 + 0.55 * fract(seed * (11.3 + 5.0 * float(k)));
        float off = abs(sin(an - ak)) * length(d) + 0.03 * (vnoise2(vec2(length(d) * 9.0, float(k))) - 0.5);
        if (cos(an - ak) > 0.0) check = max(check, smoothstep(0.075 * max(1.0 - length(d) / len, 0.0), 0.0, abs(off)));
      }
      wood *= 1.0 - 0.88 * check;
      if (radius > 0.15){
        for (int k = 0; k < 7; k++){
          float ak = hash11(float(k) * 7.1) * 1.2 - 0.6 + (k < 5 ? 0.5 : 2.0);
          vec2 p0 = (vec2(hash11(float(k) * 3.3), hash11(float(k) * 9.7)) - 0.5) * 1.1;
          vec2 rq = mat2(cos(ak), -sin(ak), sin(ak), cos(ak)) * (c - p0);
          wood *= 1.0 - 0.6 * (1.0 - smoothstep(0.006, 0.022, abs(rq.y))) * (1.0 - smoothstep(0.18, 0.3, abs(rq.x)));
        }
        wood = mix(wood, vec3(luma(wood)) * vec3(1.02, 0.98, 0.92), 0.4) * 0.6;
        wood = mix(wood, vec3(0.06, 0.045, 0.032), 0.6 * smoothstep(0.42, 0.72, vnoise2(c * 4.0 + 3.0)));
      }
      vec3 rind = vec3(0.085, 0.058, 0.038) * (0.6 + vnoise2(c * 41.0));
      if (radius <= 0.15) wood *= mix(0.75, 1.45, smoothstep(0.025, 0.05, radius));
      wood = mix(wood, rind, smoothstep(0.89, 0.95, vCoord.z + 0.07 * (vnoise2(c * 9.0 + seed) - 0.5)) * (1.0 - step(15.0, vInfo.x)));
    } else if (face > 0.01){
      float fz = fwidth(vCoord.z);
      float warp = vnoise2(vec2(vCoord.y * 5.0 + seed * 9.0, vCoord.z * 2.0))
                 + 0.4 * mix(vnoise2(vec2(vCoord.y * 19.0, vCoord.z * 7.0)), 0.5, smoothstep(0.15, 0.45, max(fz * 7.0, fwidth(vCoord.y) * 19.0) + tiny));
      float grain = mix(vnoise2(vec2(vCoord.z * 3.5 + warp * 2.6, vCoord.y * 6.0 + seed * 7.0)), 0.5, smoothstep(0.3, 0.8, fz * 3.5));
      float fibre = mix(vnoise2(vec2(vCoord.z * 9.0 + warp * 2.4, vCoord.y * 17.0)), 0.5, smoothstep(0.18, 0.6, fwidth(vCoord.z) * 9.0 + tiny));
      float stain = vnoise2(vec2(vCoord.z * 3.0 + seed * 5.0, vCoord.y * 6.0));
      wood = mix(vec3(0.078, 0.058, 0.04), vec3(0.138, 0.11, 0.08), grain) * (0.8 + 0.4 * fibre) * (0.76 + 0.48 * stain);
      float torn = vnoise2(vec2(vCoord.y * 38.0 + seed * 13.0, vCoord.z * 9.0 + warp));
      wood *= mix(0.66, 1.0, mix(smoothstep(0.22, 0.48, torn), 0.8, smoothstep(0.3, 0.8, max(fwidth(vCoord.y) * 38.0, fz * 9.0) + tiny)));
      wood *= mix(0.55, 1.0, smoothstep(0.08, 0.45, vCoord.z)) * (1.0 - 0.7 * smoothstep(0.82, 0.95, vCoord.z));
      wood *= 1.0 - 0.34 * mix(smoothstep(0.52, 0.78, vnoise2(vec2(vCoord.z * 7.0 + warp * 1.4, vCoord.y * 5.0 + seed * 5.0))), 0.2, smoothstep(0.25, 0.7, fz * 7.0));
      wood *= 0.8 + 0.4 * mix(smoothstep(0.3, 0.7, vnoise2(vec2(vCoord.z * 6.5 + warp * 1.8, vCoord.y * 2.5 + seed * 3.0))), 0.5, smoothstep(0.2, 0.6, fz * 6.5));
      wood *= (1.0 + 50.0 * ridged) * (0.7 + 0.6 * vnoise2(vec2(vCoord.z * 2.2 + 0.6 * warp, vCoord.y * 5.5 + seed * 11.0)));
      vec2 kd = vec2((vAcross - (fract(seed * 17.3) - 0.5) * 1.1) / 0.2, (vCoord.y - vInfo.z * (0.25 + 0.5 * fract(seed * 19.7))) / 0.034);
      float kr = length(kd), knot = step(0.35, fract(seed * 43.1));
      float zz = vAcross * 4.0 + 0.8 * vnoise2(vec2(vCoord.y * 6.0 + seed * 3.0, vAcross * 1.3))
               + 0.3 * vnoise2(vec2(vCoord.y * 23.0, seed * 29.0 + vAcross * 2.0)) + knot * sign(kd.x) * 0.9 * exp(-0.22 * kr * kr);
      float aa = 0.5 * clamp(fwidth(zz), 0.04, 0.8), fr = fract(zz) - 0.5, id = floor(zz);
      float crack = 1.0 - smoothstep(0.11 - aa, 0.11 + aa, abs(fr)), lip = 1.0 - smoothstep(0.11 - aa, 0.11 + aa, abs(fr - 0.24));
      float runs = smoothstep(0.3, 0.6, vnoise2(vec2(vCoord.y * 12.0 + id * 3.1, id * 7.7 + seed * 13.0)));
      float seen = 1.0 - smoothstep(0.24, 0.55, fwidth(zz));
      wood *= (1.0 - 0.42 * crack * runs * seen) * (1.0 + 0.2 * lip * runs * seen);
      float season = fract(seed * 7.77 + 0.13);
      wood = mix(wood, vec3(luma(wood)) * vec3(1.02, 0.96, 0.9), 0.55 * step(0.55, season)) * (0.62 + 0.7 * fract(seed * 3.31))
           * (1.0 - 0.35 * smoothstep(0.45, 0.75, vnoise2(vec2(vCoord.y * 9.0 + seed, vAcross * 2.5))) * step(0.55, season));
      wood = mix(wood, wood * vec3(0.3, 0.24, 0.2), knot * (1.0 - smoothstep(0.7, 1.15, kr)));
      for (int k = 0; k < 3; k++){
        float zc = 0.18 + 0.55 * fract(seed * (7.3 + 3.1 * float(k))) + 0.08 * (vnoise2(vec2(vCoord.y * 14.0, float(k) + seed)) - 0.5);
        wood *= 1.0 - 0.4 * (0.045 / (0.045 + fz)) * (1.0 - smoothstep(0.01, 0.045 + fz, abs(vCoord.z - zc))) * smoothstep(0.35, 0.55, vnoise2(vec2(vCoord.y * 7.0, seed * 11.0 + float(k) * 5.0)));
      }
    }
    if (!end){
      vec3 fineP = vBark * vec3(2.7, 1.5, 2.7) + 4.0;
      float fine = mix(smoothstep(0.0, 0.22, abs(gnoise(fineP))), 0.7, smoothstep(0.25, 0.7, length(fwidth(fineP))));
      float fur = mix(smoothstep(0.0, 0.3, abs(gnoise(vBark))), 0.72, smoothstep(0.16, 0.5, length(fwidth(vBark)))) * (0.5 + 0.5 * fine);
      float mott = clamp(0.5 + 0.45 * gnoise(vBark * 0.8 + 11.0) + 0.3 * gnoise(vBark * 2.3 + 5.0) * (1.0 - smoothstep(0.25, 0.6, length(fwidth(vBark * 2.3)))), 0.0, 1.0);
      vec3 bark = mix(vec3(0.075, 0.056, 0.042), vec3(0.095, 0.06, 0.035), seed) * (0.35 + 1.3 * mott) * (0.25 + 0.95 * fur);
      float kind = fract(seed * 23.17);
      bark *= 0.55 + 0.9 * fract(seed * 9.73);
      bark = mix(bark, vec3(0.13, 0.12, 0.105) * (0.4 + 1.1 * fur), step(0.72, kind) * 0.7);
      bark *= 0.72 + 0.56 * smoothstep(0.3, 0.7, vnoise(vBark * vec3(1.05, 8.9, 1.05) + seed * 7.0));
      bark = mix(bark, vec3(0.1, 0.11, 0.085), smoothstep(0.22, 0.5, gnoise(TURN * vWorld * 31.0)) * 0.28 * fur);
      if (radius > 0.15){
        vec3 bp = vec3(cos(vCoord.x) * 10.0, vCoord.y * 4.0, sin(vCoord.x) * 10.0);
        float wig = 0.3 * gnoise(bp * vec3(0.6, 4.0, 0.6) + 3.0);
        float furrow = smoothstep(0.02, 0.26, abs(gnoise(bp + vec3(wig, 0.0, wig))));
        float crack = smoothstep(0.01, 0.1, abs(gnoise(bp * vec3(0.22, 7.0, 0.22) + 7.0)));
        float fade = smoothstep(0.3, 0.8, length(fwidth(bp)));
        furrow = mix(furrow * mix(0.55, 1.0, crack), 0.7, fade);
        bark = vec3(0.075, 0.055, 0.04) * (0.14 + 1.2 * furrow) * (0.5 + mix(vnoise(bp * vec3(1.7, 6.5, 1.7)), 0.5, smoothstep(0.3, 0.7, length(fwidth(bp * vec3(1.7, 6.5, 1.7))) * 0.6)));
      }
      wood = face > 0.01 ? mix(bark, wood, face) : bark;
    }
    if (vInfo.x > 40.0){
      float crackle = smoothstep(0.02, 0.09, abs(vnoise(vWorld * 55.0) - 0.5));
      wood = vec3(0.014, 0.012, 0.011) * (0.5 + vnoise(vWorld * 120.0)) * (0.4 + 0.6 * crackle);
      wood = mix(wood, vec3(0.2, 0.19, 0.175), smoothstep(0.52, 0.75, vnoise(vWorld * 23.0) + 0.25 * n.y - 0.1) * 0.8);
    }
    float seat = mix(0.4, 1.0, smoothstep(0.0, 0.22, vWorld.y)) * (0.55 + 0.45 * smoothstep(-0.9, 0.2, n.y));
    float open = smoothstep(0.005, 0.07, luma(wood));
    o = vec4(setLight(vWorld, n, v, wood * vec3(0.9, 0.98, 1.08), mix(1.0, 0.93, open), vec3(0.022 * open), seat, -2), 1.0);
    return;
  }
  float around = floor(TAU * radius / 0.072 + 0.5);
  around = floor(TAU * radius / 0.046 + 0.5);
  vec2 uv = vec2((vCoord.x / TAU + 0.5) * around, vCoord.y / 0.066);
  if (abs(vCap) > 0.5) uv = vec2(vCoord.x / TAU * around + around, vCoord.z * 5.0 + 7.0);
  vec2 wob = vec2(vnoise(vWorld * 29.0), vnoise(vWorld * 29.0 + 7.0)) - 0.5;
  wob += 0.35 * (vec2(vnoise(vWorld * 83.0 + 3.0), vnoise(vWorld * 83.0 + 11.0)) - 0.5);
  wob += 1.1 * (vec2(vnoise(vWorld * 9.0 + 5.0), vnoise(vWorld * 9.0 + 17.0)) - 0.5);
  vec2 c = charBlocks(uv + wob * 0.8, around, seed);
  float fw = min(fwidth(c.x), 0.006);
  float crack = 1.0 - smoothstep(0.001, 0.0042 + fw, c.x);
  vec3 q = vWorld * 46.0;
  float h0 = vnoise(q);
  vec3 g = vec3(vnoise(q + vec3(0.3, 0.0, 0.0)), vnoise(q + vec3(0.0, 0.3, 0.0)), vnoise(q + vec3(0.0, 0.0, 0.3))) - h0;
  n = normalize(n - (g - n * dot(g, n)) * 1.7);
  float grain = vnoise2(vec2(vCoord.x * around * 1.1, vCoord.y * 9.0));
  vec3 albedo = vec3(0.015, 0.012, 0.011) * (0.5 + 1.4 * grain) * (0.7 + 0.6 * c.y) * (1.0 - 0.6 * crack);
  float flake = fbm(vWorld * 17.0 + seed * 9.0, 4) + 0.2 * smoothstep(-0.1, 0.9, n.y) + 0.03 * (vnoise(vWorld * 90.0) - 0.5);
  float ash = smoothstep(0.64, 0.76, flake) * (1.0 - crack) * smoothstep(-0.2, 0.3, n.y) * smoothstep(0.1, 0.55, c.y + 0.6 * (vnoise(vWorld * 31.0) - 0.5));
  if (abs(vInfo.w - 8.0) < 0.5) ash *= 0.3;
  albedo = mix(albedo, vec3(0.19, 0.175, 0.16) * (0.75 + 0.5 * vnoise(vWorld * 60.0)), ash * 0.8);
  float low = smoothstep(1.55, 1.08, vWorld.y);
  float inward = smoothstep(0.66, 0.15, length(vWorld.xz));
  float breath = vnoise(vWorld * 5.0 + loopDrift(2.2));
  float heat = saturate((0.2 + 0.5 * low + 0.5 * inward) * (0.4 + 1.2 * breath));
  float patchy = smoothstep(0.5, 0.8, fbm(vWorld * 6.0 + seed * 5.0, 3) + 0.4 * heat - 0.2 + 0.2 * smoothstep(0.3, -0.7, n.y));
  float flicker = 0.35 + 1.2 * smoothstep(0.3, 0.72, vnoise(vWorld * 17.0 + loopDrift(2.6)));
  float under = smoothstep(0.55, 0.8, fbm(vWorld * 9.0 + seed * 3.0 + 7.0, 3) + 0.25 * smoothstep(0.1, -0.8, n.y)) * smoothstep(0.2, -0.6, n.y);
  float live = smoothstep(0.36, 0.64, vnoise(vWorld * 11.0 + seed * 7.0 + loopDrift(1.1)));
  float gust = 0.45 + 1.1 * smoothstep(0.28, 0.72, vnoise(vWorld * vec3(4.0, 6.0, 4.0) + loopDrift(3.4) + seed * 3.0));
  float glow = crack * patchy * flicker * (0.12 + 1.2 * live) + under * patchy * (0.25 + 0.5 * flicker) * (1.0 - ash);
  float bare = smoothstep(0.62, 0.76, fbm(vWorld * 13.0 + seed * 11.0 + 3.0, 3) + 0.2 * (heat - 0.55) + 0.08 * (c.y - 0.5));
  glow = max(glow, bare * (0.3 + 0.55 * flicker) * (1.0 - ash) * (1.0 - 0.6 * crack));
  glow *= mix(1.0, 0.28, smoothstep(-0.3, 0.6, n.y));
  if (abs(vCap) > 0.5) glow = glow * 0.6 + smoothstep(0.8, 0.2, vCoord.z) * heat * flicker * (0.08 + 0.85 * crack * live + 0.3 * bare)
                              * smoothstep(0.66, 0.46, length(vWorld.xz));
  if (abs(vCap) > 0.5) glow *= 1.0 - smoothstep(0.56, 0.66, length(vWorld.xz));
  float engulfed = smoothstep(1.28, 1.45, vWorld.y) * step(3.5, vInfo.w) * (1.0 - step(5.5, vInfo.w));
  engulfed = max(engulfed, smoothstep(1.36, 1.47, vWorld.y) * step(2.5, vInfo.w) * (1.0 - step(3.5, vInfo.w)));
  glow = max(glow, engulfed * (0.42 * crack * flicker * live + 0.3 * bare * flicker + 0.1 * patchy * (1.0 - ash)));
  heat = max(heat, 0.75 * engulfed);
  glow *= gust;
  vec3 col = setLight(vWorld, n, v, albedo, 0.6, vec3(0.04), 1.0 - 0.7 * crack, int(vInfo.w)) * 0.085;
  col += albedo * vec3(1.0, 0.36, 0.09) * 0.4 * uFlick;
  float T = 880.0 + 340.0 * heat * (0.6 + 0.4 * c.y) + 60.0 * crack;
  col += blackbodyColor(min(T, 1200.0)) * glow * heat * (0.35 + 0.65 * heat) * 1.1 * (1.0 - ash * 0.9);
  float sp = vWood.y + 0.034 * (vnoise(vWorld * 37.0) - 0.5) + 0.018 * (vnoise(vWorld * 97.0) - 0.5);
  float tb = uBreak.w;
  float width = 0.003 + 0.026 * smoothstep(0.34, 0.74, vnoise(vWorld * 21.0 + 4.0));
  float gash = smoothstep(width * 1.5, width * 0.6, abs(sp)) * smoothstep(0.0, 0.05, tb) * (1.0 - smoothstep(6.0, 7.9, tb));
  if (gash > 0.001){
    float cool = exp(-tb / 0.9);
    float deep = smoothstep(0.36, 0.72, vnoise(vWorld * 58.0 + loopDrift(0.6)));
    col = mix(col, vec3(0.004, 0.003, 0.002), gash);
    col += blackbodyColor(900.0 + 460.0 * cool * deep) * gash * smoothstep(width, width * 0.15, abs(sp))
         * (0.06 + 2.2 * cool) * (0.08 + 1.6 * deep * deep);
  }
  o = vec4(col, 1.0 - max(smoothstep(0.02, 0.2, glow * heat * heat), gash));
}`;

  const COAL_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aPosSize;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aData;
out vec3 vWorld; out vec3 vN; out vec3 vLocal; flat out vec4 vData;
${QROT}
void main(){
  float el = 0.45 * fract(aData.y * 7.31);
  vec3 s = vec3(1.0 + el, 1.0 - 0.3 * el, 1.0 - 0.2 * el);
  vec3 w = qrot(aQuat, aPos * s * aPosSize.w) + aPosSize.xyz;
  float rr = length(w.xz);
  w.y = max(w.y, (rr < 0.445 ? 0.806 - 0.035 * (1.0 - sq(rr / 0.445)) : 0.806));
  float lim = 0.418 + 0.789 * max(w.y - 0.8, 0.0) + 0.045 * sin(PI * clamp((w.y - 0.8) / 0.38, 0.0, 1.0));
  if (rr > lim) w.xz *= lim / rr;
  vWorld = w; vN = qrot(aQuat, normalize(aNormal / s)); vLocal = aPos; vData = aData;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const COAL_FS = `
#include <camera>
${LIGHTING}
in vec3 vWorld; in vec3 vN; in vec3 vLocal; flat in vec4 vData;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  float seed = vData.y;
  vec3 q = vLocal * 2.6 + seed * 37.0;
  float h0 = vnoise(q * 2.4);
  vec3 g = vec3(vnoise(q * 2.4 + vec3(0.2, 0.0, 0.0)), vnoise(q * 2.4 + vec3(0.0, 0.2, 0.0)), vnoise(q * 2.4 + vec3(0.0, 0.0, 0.2))) - h0;
  vec3 n = normalize(vN - (g - vN * dot(g, vN)) * 2.2);
  float crust = fbm(q * 1.4, 4);
  float live = smoothstep(0.32, 0.68, fract(seed * 13.7));
  float pocket = smoothstep(0.32, 0.66, vnoise(vWorld * 6.5 + vec3(3.1, 0.0, 1.7)));
  float ash = smoothstep(0.45, 0.66, crust + 0.22 * n.y + 0.14 * (1.0 - live)) * smoothstep(0.36, 0.6, vnoise(vWorld * 34.0) + 0.35 * vnoise(vWorld * 79.0) - 0.17);
  vec3 albedo = mix(vec3(0.011, 0.0095, 0.009), vec3(0.17, 0.155, 0.14), ash * 0.75) * (0.6 + 0.8 * vnoise(q * 7.0));
  float breath = vnoise(vWorld * 4.0 + loopDrift(2.0) + vec3(0.0, 0.0, seed * 11.0));
  breath = clamp(breath + 0.85 * (vnoise(vWorld * 7.5 + loopDrift(7.0) + seed * 3.0) - 0.5), 0.0, 1.0);
  float heat = saturate(vData.x * (0.55 + 0.9 * breath) * mix(0.18, 1.5, live) * (0.32 + 1.05 * pocket));
  float under = smoothstep(0.55, -0.65, n.y);
  float body = smoothstep(0.42, 0.74, vnoise(q * 0.8 + 5.0));
  float fis = 1.0 - smoothstep(0.015, 0.1, abs(vnoise(q * 1.5) - 0.5));
  float glow = (0.07 + 0.93 * body) * (0.2 + 0.8 * under) + fis * 0.18 * (0.35 + 0.65 * under);
  glow *= (1.0 - 0.75 * ash * (1.0 - fis)) * (0.45 + 1.1 * smoothstep(0.34, 0.68, vnoise(vWorld * 4.5 + loopDrift(0.12))));
  vec3 col = setLight(vWorld, n, v, albedo, 0.7, vec3(0.04), 0.45, -1) * (0.09 + 0.1 * ash);
  float T = 840.0 + 500.0 * heat * (0.65 + 0.35 * body);
  col += blackbodyColor(min(T, 1380.0)) * glow * heat * heat * 2.1;
  o = vec4(col, 0.0);
}`;

  const LEAF_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aPosSize;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aData;
out vec3 vWorld; out vec3 vN; out vec2 vUv; flat out vec4 vData;
${QROT}
void main(){
  vec3 local = aPos;
  float s = fract(aData.y * 17.0), bend = 0.14 + 0.2 * s, twist = 0.16 * (fract(aData.y * 43.0) - 0.5);
  local.z = 0.3 * pow(abs(aPos.x), 1.3) - bend * aPos.y * aPos.y + twist * aPos.x * aPos.y;
  vec3 w = qrot(aQuat, local * aPosSize.w) + aPosSize.xyz;
  vWorld = w; vUv = aPos.xy; vData = aData;
  vN = qrot(aQuat, normalize(vec3(-0.39 * sign(aPos.x) * pow(abs(aPos.x) + 0.02, 0.3) - twist * aPos.y, 2.0 * bend * aPos.y - twist * aPos.x, 1.0)));
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const LEAF_FS = `
#include <camera>
${LIGHTING}
in vec3 vWorld; in vec3 vN; in vec2 vUv; flat in vec4 vData;
out vec4 o;
void main(){
  float s1 = fract(vData.y * 31.7), s2 = fract(vData.y * 71.3);
  float a = atan(vUv.x, vUv.y) + 0.35 * (fract(vData.y * 53.1) - 0.5);
  float r = length(vUv * vec2(1.0 + 0.2 * (s1 - 0.5), 0.92));
  float lobe = 0.73 + (0.03 + 0.17 * s1 * s1) * cos(a * (s2 < 0.4 ? 3.0 : 5.0)) + (0.05 + 0.08 * s2) * cos(a * 2.0);
  if (r > lobe) discard;
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float vein = 1.0 - smoothstep(0.0, 0.035, abs(vUv.x));
  vein = max(vein, 1.0 - smoothstep(0.0, 0.03, abs(abs(vUv.x) - vUv.y * 0.6 - 0.12)));
  vec3 albedo = mix(vec3(0.03, 0.08, 0.03), vec3(0.12, 0.2, 0.05), vData.x * vData.x);
  albedo = mix(albedo, vec3(0.13, 0.12, 0.028), step(0.976, vData.y));
  albedo = mix(albedo, vec3(0.085, 0.032, 0.012), step(0.992, vData.y));
  albedo *= (1.0 + 0.9 * vein) * (0.75 + 0.5 * vnoise2(vUv * 3.0 + vData.y * 40.0));
  float ao = saturate(vData.z) * (0.75 + 0.25 * smoothstep(0.0, 0.5, r));
  vec3 col = softLight(vWorld, n, albedo, ao);
  vec3 toF = normalize(flameCentre() - vWorld);
  col += vec3(1.0, 0.45, 0.14) * uFlick * 0.05 * ao * pow(max(dot(reflect(-v, n), toF), 0.0), 14.0);
  vec3 L = flameCentre() - vWorld; float d2 = dot(L, L);
  col += albedo * vec3(1.5, 0.95, 0.2) * uFlick * ao * saturate(0.1 - dot(n, L * inversesqrt(d2))) * 9.0 / (d2 + 0.6 + 0.012 * d2 * d2);
  col += (albedo * 0.6 + 0.012) * vec3(0.09, 0.14, 0.26) * ao * pow(1.0 - saturate(dot(n, v)), 2.0) * 0.55;
  o = vec4(col, 0.3);
}`;

  const STEM_FS = `
#include <camera>
${LIGHTING}
in vec3 vWorld; in vec3 vN;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  float bark = vnoise(vWorld * vec3(120.0, 36.0, 120.0));
  vec3 albedo = vec3(0.038, 0.031, 0.024) * (0.35 + 1.5 * bark) * (0.7 + 0.6 * vnoise(vWorld * 17.0));
  vec3 col = softLight(vWorld, normalize(vN + 0.8 * (vec3(bark, vnoise(vWorld * 90.0), vnoise(vWorld * 77.0 + 3.0)) - 0.5)), albedo, 0.75);
  o = vec4(col, 1.0);
}`;

  const GRASS_FS = `
#include <camera>
${LIGHTING}
in vec3 vWorld; in vec3 vN;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float h = saturate(vWorld.y / 0.16);
  vec3 albedo = mix(vec3(0.022, 0.045, 0.014), vec3(0.14, 0.19, 0.055), h) * (0.6 + 0.8 * vnoise2(vWorld.xz * 9.0));
  albedo = mix(albedo, vec3(0.24, 0.18, 0.08), smoothstep(0.62, 0.8, vnoise2(vWorld.xz * 4.0 + 7.0)) * h);
  vec3 col = softLight(vWorld, normalize(n + vec3(0.0, 0.8, 0.0)), albedo, mix(0.4, 0.9, h));
  vec3 L = flameCentre() - vWorld; float d2 = dot(L, L);
  col += albedo * vec3(1.0, 0.45, 0.13) * 58.0 * uFlick * pow(max(dot(-v, L * inversesqrt(d2)), 0.0), 3.0) * h * (0.3 / PI) / (d2 + 0.45 + 0.01 * d2 * d2);
  o = vec4(col, 0.3);
}`;

  const FIRE_REDUCE = `
uniform sampler2D uLightData;
uniform float uFireRef, uFireFlick;
out vec4 o;
void main(){
  vec3 sum = vec3(0.0), pos = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 32; i++){
    vec4 C = texelFetch(uLightData, ivec2(i, 1), 0);
    vec4 P = texelFetch(uLightData, ivec2(i, 0), 0);
    float l = dot(C.rgb, vec3(0.2126, 0.7152, 0.0722));
    sum += C.rgb; pos += P.xyz * l; w += l;
  }
  float follow = uFireRef > 0.0 ? clamp(pow(max(dot(sum, vec3(0.2126, 0.7152, 0.0722)) / (uFireRef * max(uFireFlick, 0.1)), 1e-3), 0.12), 0.9, 1.12) : 1.0;
  o = int(gl_FragCoord.x) == 0 ? vec4(pos / max(w, 1e-5), w) : vec4(sum, follow);
}`;

  const SIGHT = `
float flameOnSight(vec3 pos){
  vec3 rd = normalize(pos - uCamPos);
  vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
  vec3 a0 = (uDomMin - uCamPos) * inv, a1 = (uDomMin + uDomSize - uCamPos) * inv;
  vec3 mn = min(a0, a1), mx = max(a0, a1);
  float tn = max(max(mn.x, mn.y), max(mn.z, 0.0)), tf = min(mx.x, min(mx.y, mx.z));
  if (tf <= tn) return 0.0;
  float ds = (tf - tn) / 20.0, od = 0.0;
  for (int k = 0; k < 20; k++) od += smoothstep(0.45, 1.2, fluidScal(uCamPos + rd * (tn + (float(k) + 0.5) * ds)).x) * ds;
  return od;
}`;

  const SOLID = `
float solidAlpha(vec3 pos, vec3 vel, float size, float stretch, vec3 color){
  vec4 ch = uViewProj * vec4(pos, 1.0), ct = uViewProj * vec4(pos - vel * uShutter * stretch, 1.0);
  float r = size * uPixelScale / max(ch.w, 0.05);
  float thin = min(r / uMinPx, 1.0);
  r = max(r, uMinPx);
  float len = length((ch.xy / max(ch.w, 0.05) - ct.xy / max(ct.w, 0.05)) * 0.5 * uViewport);
  float cover = thin * 2.0 * r / (2.0 * r + len * 0.6);
  float lit = max(color.r, max(color.g, color.b)) * cover;
  return 0.85 * smoothstep(0.06, 0.45, lit) / max(cover, 0.02);
}
`;

  const EMBER_UPDATE = `
uniform float uSurge;
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (life <= 0.0 || age >= life){
    vec4 g = rnd4(id, 11 + uStepIndex), k = rnd4(id, 517 + uStepIndex);
    float puffAt = floor(t * 1.5 + 0.25) + 1.0 + floor(g.x * g.x * 2.6);
    float wait = life <= 0.0 ? g.x * 3.0 : max((puffAt - 0.25) / 1.5 - t, 0.0) + 0.14 * g.y * g.y;
    int vent = id & 3;
    vec4 gust = vec4(hashI4(uvec4(uint(int(mod(puffAt, 12.0))), uint(vent), 31u, 9u)));
    const vec2 V[4] = vec2[4](vec2(0.02, -0.06), vec2(-0.27, -0.1), vec2(0.29, -0.12), vec2(-0.04, 0.16));
    age = -wait;
    life = (0.3 + 2.5 * g.w * g.w * g.w + 0.35 * gust.w) * (1.0 + 0.6 * uSurge);
    float a = g.z * TAU, r = 0.03 + 0.09 * k.x;
    pos = vec3(V[vent].x + cos(a) * r, 1.2 + 0.6 * k.x * k.x, V[vent].y + sin(a) * r);
    vel = vec3((gust.y - 0.5) * 0.55 + (k.y - 0.5) * 0.4, (0.55 + 1.3 * k.z + 0.5 * gust.x) * (1.0 + 0.6 * uSurge), (gust.z - 0.5) * 0.55 + (k.w - 0.5) * 0.4);
    data = rnd4(id, 901 + uStepIndex);
    return;
  }
  if (age < 0.0) return;
  float u = age / life;
  float core = exp(-dot(pos.xz, pos.xz) / (0.16 + 0.14 * max(pos.y - 1.5, 0.0))) * exp(-max(pos.y - 2.4 - uSurge, 0.0) * 0.7);
  float heavy = step(0.945, data.y);
  vec3 lift = vec3(0.04, 1.9 * core - 0.12 - 0.7 * heavy, 0.01);
  vec3 target = inFluid(pos) ? mix(lift, fluidVel(pos) * 0.95 + vec3(0.0, 0.2 - 0.6 * heavy, 0.0), smoothstep(0.05, 0.4, fluidScal(pos).x)) : lift;
  vel += (target - vel) * min(1.0, (1.6 + 2.2 * data.z) * dt);
  vel.xz -= pos.xz * 0.6 * smoothstep(3.0, 1.6, pos.y) * dt;
  vec3 q = pos * 1.3 + vec3(0.0, -t * 0.8, 0.0);
  vel += (curlT(q) * (3.6 + 2.0 * data.w) + curlT(q * 3.9 + data.x * 7.0) * 4.4) * dt;
  float wph = age * (3.0 + 5.0 * data.x) + data.z * 19.0;
  vel.xz += vec2(cos(wph), sin(wph)) * (1.5 + 4.5 * sq(data.w)) * smoothstep(1.3, 2.0, pos.y) * (1.0 - 0.6 * heavy) * dt;
  vel.y += (0.3 - 1.4 * u - 1.2 * heavy) * dt;
  pos += vel * dt;
  if (pos.y < 0.035){ pos.y = 0.035; vel = vec3(0.0); }
}`;

  const EMBER_LOOK = `
uniform float uSurge;
${SIGHT}
${SOLID}
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float tw = 0.6 + 0.4 * sin(age * (7.0 + 23.0 * data.x) + data.y * 60.0) * sin(age * (3.0 + 5.0 * data.z) + data.w * 30.0);
  float big = pow(data.y, 4.0);
  float dim = mix(0.07, 1.0, exp(-9.0 * flameOnSight(pos))) * mix(1.0, 0.4, smoothstep(0.2, 0.8, fluidScal(pos).x));
  float power = 0.35 + 3.4 * pow(fract(data.w * 5.3 + data.x), 4.0);
  float glow = (1.1 + 4.2 * big + 1.6 * data.w * data.w * data.w) * tw * power * mix(1.0, 0.24 + 0.34 * big, smoothstep(0.1, 0.85, u))
             * (1.0 - smoothstep(0.75, 1.0, u)) * smoothstep(0.0, 0.1, age);
  float high = smoothstep(2.6 + 0.7 * uSurge, 3.5 + 0.7 * uSurge, pos.y);
  glow *= 1.0 - 0.65 * high;
  glow *= 1.0 - smoothstep(0.65, 0.95, length(pos.xz)) * smoothstep(0.3, 0.9, pos.y);
  float K = mix(2300.0, 1250.0, smoothstep(0.0, 0.75, u)) - 160.0 * fract(data.z * 7.7) - 250.0 * high;
  float down = 1.0 - smoothstep(0.036, 0.08, pos.y);
  K = mix(K, 1150.0, 0.6 * down);
  glow *= 1.0 - 0.4 * down;
  color = blackbodyColor(K) * vec3(1.0, 0.9, 0.7) * glow * dim * 1.5;
  color *= smoothstep(0.3, 0.8, glow);
  size = 0.0035 + 0.0019 * big + 0.0008 * data.z * data.z;
  stretch = 0.2 + 1.6 * data.x * data.x + 3.4 * pow(data.x, 9.0);
  alpha = solidAlpha(pos, vel, size, stretch, color) * smoothstep(0.55, 1.0, dim);
}`;

  const SPARK_UPDATE = `
uniform vec4 uLogA[${LOGS}];
uniform vec4 uLogB[${LOGS}];
uniform vec4 uBreakAt;
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  int g = id / 64, j = id - g * 64;
  vec4 hg = hashI4(uvec4(uint(g), 17u, 5u, 3u));
  float period = 1.5 + 2.8 * hg.x;
  float k = floor((t + 40.0 + hg.y * period) / period);
  float prev = floor((t - dt + 40.0 + hg.y * period) / period);
  if (id < 680 && floor((t - 3.9) / 8.0) != floor((t - dt - 3.9) / 8.0)){
    vec4 h = rnd4(id, 71), h2 = rnd4(id, 73);
    if (id >= 260){
      if (id >= 620){ life = 0.0; age = 0.0; return; }
      vec3 d = normalize(vec3((h.x - 0.5) * 0.5, 1.0, (h.y - 0.5) * 0.5));
      pos = vec3((h2.x - 0.5) * 0.5, 1.4 + 0.6 * h2.y, (h2.z - 0.5) * 0.4);
      vel = d * (1.5 + 3.4 * h.w * h.w);
      age = -(0.02 + 1.5 * h2.w);
      life = 0.6 + 1.4 * h.z * h.z;
      data = vec4(fract(h.z * 7.31 + h2.x * 3.7), h.w * h.w, 0.0, 0.3);
      return;
    }
    vec3 d = normalize(vec3(0.12, 1.0, 0.06) + sphereDir(h.xy) * (0.05 + 0.55 * h.z * h.z));
    bool heavy = h2.z < 0.16;
    pos = uBreakAt.xyz + vec3((h2.x - 0.3) * 0.36, (h2.y - 0.1) * 0.24, (h2.z - 0.65) * 0.3);
    vel = d * (heavy ? 1.2 + 2.0 * h.w : 1.1 + 3.6 * h.w * h.w);
    age = -h2.x * 0.42;
    life = heavy ? 0.8 + 1.1 * h2.y : 0.6 + 1.4 * h2.y * h2.y;
    data = vec4(fract(h.z * 7.31 + h2.x * 3.7), heavy ? 0.8 + 0.2 * h.w : h.w * h.w, heavy ? 1.0 : 0.0, 1.0);
    if (id < 9){
      float az = 0.55 + 2.0 * (h.x - 0.35) + float(id) * 0.21;
      d = normalize(vec3(cos(az), 0.9 + 1.1 * h.y, sin(az)));
      vel = d * (2.1 + 1.1 * h.w);
      age = -h2.x * 0.12;
      life = 1.8 + 1.0 * h2.y;
      data = vec4(h2.z, 0.6 + 0.4 * h.w, 1.0, 2.0);
    }
    return;
  }
  if (k != prev && (life <= 0.0 || age >= life)){
    vec4 he = hashI4(uvec4(uint(g), uint(int(k)), 29u, 7u));
    float count = 9.0 + 38.0 * he.y * he.y;
    if (he.x < 0.6 && float(j) < count){
      vec4 h = rnd4(id, 3 + int(k)), h2 = rnd4(id, 41 + int(k));
      int li = int(he.z * 6.0);
      vec3 o = mix(uLogA[li].xyz, uLogB[li].xyz, 0.25 + 0.55 * he.w) + vec3(0.0, uLogB[li].w, 0.0);
      vec3 axis = normalize(vec3(o.x * 0.5 + (hg.z - 0.5) * 0.8, 1.0, o.z * 0.5 + (he.y - 0.5) * 0.8));
      vec3 d = normalize(axis + sphereDir(h.xy) * (0.3 + 0.95 * h.z));
      pos = o + d * 0.03 + (h2.zwx - 0.5) * 0.04;
      vel = d * (0.6 + 2.0 * h.w * h.w + 0.5 * he.w);
      age = -h2.x * h2.x * 0.16;
      life = 0.25 + 1.15 * h2.y * h2.y;
      data = vec4(h2.z, h2.w, step(0.82, h.z), 0.0);
    }
    return;
  }
  if (life <= 0.0 || age >= life || age < 0.0) return;
  float hot = inFluid(pos) ? smoothstep(0.08, 0.5, fluidScal(pos).x) : 0.0;
  float heavy = data.z;
  vel += (fluidVel(pos) - vel) * min(1.0, hot * (data.w > 0.2 && data.w < 0.5 ? 0.6 : heavy > 0.5 ? 1.0 : 2.2) * dt);
  float wph = age * (4.0 + 7.0 * data.x) + data.y * 23.0;
  vel.xz += vec2(cos(wph), sin(wph)) * (2.0 + 5.0 * sq(data.y)) * (1.0 - 0.7 * heavy) * dt;
  vel *= exp(-2.5 * dt * (1.0 - hot));
  float plume = exp(-2.2 * dot(pos.xz, pos.xz)) * exp(-max(pos.y - 1.9, 0.0) * 0.9);
  vel.y += (2.2 * plume * (1.0 - heavy) - 5.0 * (1.0 - max(plume, hot * 0.6))) * dt;
  vec3 q = pos * 1.7 + data.y * 7.0 + vec3(0.0, -t * 0.9, 0.0);
  vel += (curlT(q) * 6.0 + curlT(pos * 5.0 + data.x * 3.0 + vec3(0.0, -t * 1.7, 0.0)) * 8.5) * (1.0 - 0.6 * heavy) * (0.55 + 0.9 * data.x) * mix(1.0, 0.4, smoothstep(2.0, 2.8, pos.y)) * dt;
  pos += vel * dt;
  float floorY = length(pos.xz) < 1.05 ? 0.255 : length(pos.xz) < 1.55 ? 0.13 : 0.015;
  if (pos.y < floorY && vel.y < 0.0){
    pos.y = floorY; vel.y *= -0.32; vel.xz *= 0.6; age += 0.12 * life;
  }
}`;

  const SPARK_LOOK = `
${SIGHT}
${SOLID}
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float spin = 8.0 + 20.0 * fract(data.x * 7.7);
  float fl = mix(0.8 + 0.2 * sin(age * 21.0 + data.x * 90.0), 0.45 + 1.1 * sq(sin(age * spin + data.y * 40.0)), step(0.6, fract(data.y * 5.3)));
  float dim = mix(0.05, 1.0, exp(-10.0 * flameOnSight(pos))) * mix(1.0, 0.4, smoothstep(0.2, 0.8, fluidScal(pos).x));
  dim = max(dim, 0.14 * step(0.5, data.w));
  float K = mix(2350.0, 1550.0, smoothstep(0.0, 0.45, u)) - 300.0 * smoothstep(0.45, 0.95, u) - 300.0 * sq(fract(data.x * 3.1));
  color = blackbodyColor(K) * mix(3.6, 0.6, smoothstep(0.0, 0.6, u))
          * (0.2 + 2.1 * pow(data.x, 3.0)) * fl * (1.0 - smoothstep(0.72, 1.0, u)) * dim * vec3(1.0, 0.92, 0.7);
  color *= mix(1.0, 0.4, smoothstep(2.5, 4.0, pos.y));
  float wide = data.w > 0.2 && data.w < 0.5 ? 0.35 : 0.0;
  color *= 1.0 - smoothstep(0.65 + wide, 0.95 + wide, length(pos.xz)) * smoothstep(0.3, 0.9, pos.y);
  size = 0.0024 + 0.0048 * pow(data.y, 4.0) + 0.0012 * fract(data.x * 13.0);
  color *= 0.6;
  if (data.w > 0.5 && data.w < 1.5){ color *= 1.8; size *= 1.1; }
  if (data.w > 0.2 && data.w < 0.5) color *= 1.8;
  float lum = max(color.r, max(color.g, color.b));
  color *= smoothstep(0.07, 0.3, lum);
  stretch = 0.2 + 1.8 * sq(fract(data.y * 3.7)) + 3.5 * pow(fract(data.y * 3.7), 9.0);
  if (data.w > 1.5){
    float down = 1.0 - smoothstep(0.02, 0.06, pos.y - (length(pos.xz) < 1.05 ? 0.255 : length(pos.xz) < 1.55 ? 0.13 : 0.015));
    color = blackbodyColor(mix(1750.0, 1250.0, smoothstep(0.0, 0.8, u))) * vec3(1.0, 0.92, 0.7)
          * (1.25 - 0.75 * down) * (0.8 + 0.2 * sin(age * 23.0 + data.x * 50.0)) * (1.0 - smoothstep(0.7, 1.0, u)) * dim;
    size = 0.006 + 0.004 * data.x;
    stretch = 0.6;
  }
  alpha = solidAlpha(pos, vel, size, stretch, color) * smoothstep(0.3, 0.9, dim);
}`;

  const HAZE = `
#include <noise>
#include <scenedepth>
uniform sampler2D uAux;
uniform float uTime;
out vec4 o;
vec2 shimmer(vec3 p, float t){
  vec2 q = vec2(p.x * 14.0 + p.z * 8.0, (p.y - t * 2.0) * 13.0);
  vec2 q2 = vec2(p.x * 26.0 - p.z * 14.0, (p.y - t * 2.25) * 24.0);
  return vec2(vnoise2(q) - 0.5, vnoise2(q + 31.0) - 0.5) + 0.5 * vec2(vnoise2(q2 + 5.0) - 0.5, vnoise2(q2 + 77.0) - 0.5);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 rd = rayDir(gl_FragCoord.xy);
  float t = max(0.0, -dot(uCamPos.xz, rd.xz) / max(dot(rd.xz, rd.xz), 1e-4));
  vec3 p = uCamPos + rd * t;
  float r = length(p.xz);
  float column = exp(-sq(sq(r / (0.56 + 0.17 * max(p.y - 1.2, 0.0))))) * smoothstep(1.05, 1.9, p.y) * (1.0 - smoothstep(2.4, 3.4, p.y));
  float behind = sceneDistance(uv) - t;
  float k = column * max(behind, 0.0) / (max(behind, 0.0) + t);
  k *= (1.0 - 0.5 * smoothstep(4.0, 20.0, behind)) * (1.0 - 0.6 * smoothstep(30.0, 300.0, behind));
  float hot = textureLod(uAux, uv, 0.0).g;
  for (int i = 0; i < 8; i++){
    float a = float(i) * 0.7854 + 0.3;
    vec2 d = vec2(cos(a), sin(a) * uViewport.x / uViewport.y);
    hot += textureLod(uAux, uv + d * 0.004, 0.0).g + 0.5 * textureLod(uAux, uv + d * 0.008, 0.0).g;
  }
  k *= 1.0 - smoothstep(0.0, 0.14, hot);
  if (k < 0.003){ o = vec4(0.0); return; }
  float tm = mod(uTime, 8.0), seam = smoothstep(7.4, 8.0, tm);
  vec2 n = shimmer(p, tm);
  if (seam > 0.0) n = mix(n, shimmer(p, tm - 8.0), seam);
  o = vec4(n * k * 0.012, 0.0, 0.0);
}`;

  function mesh(positions, normals, indices) {
    return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices) };
  }
  function merge(list) {
    const P = [], N = [], I = [];
    for (const g of list) {
      const base = P.length / 3;
      for (const x of g.positions) P.push(x);
      for (const x of g.normals) N.push(x);
      for (const i of g.indices) I.push(i + base);
    }
    return mesh(P, N, I);
  }
  function tube(path, radius, radial = 10, closed = false) {
    const P = [], N = [], I = [];
    const n = path.length;
    let normal = null;
    for (let i = 0; i < n; i++) {
      const a = path[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)], b = path[closed ? (i + 1) % n : Math.min(i + 1, n - 1)];
      const t = v3.norm(v3.sub(b, a));
      if (!normal) normal = v3.norm(v3.cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      else normal = v3.norm(v3.sub(normal, v3.scale(t, v3.dot(normal, t))));
      const bin = v3.cross(t, normal);
      const r = typeof radius === 'function' ? radius(i / (n - 1)) : radius;
      for (let j = 0; j < radial; j++) {
        const ang = (j / radial) * TAU;
        const d = v3.add(v3.scale(normal, Math.cos(ang)), v3.scale(bin, Math.sin(ang)));
        P.push(...v3.add(path[i], v3.scale(d, r)));
        N.push(...d);
      }
    }
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radial; j++) {
        const i1 = (i + 1) % n, j1 = (j + 1) % radial;
        const a = i * radial + j, b = i * radial + j1, c = i1 * radial + j1, d = i1 * radial + j;
        I.push(a, b, c, a, c, d);
      }
    }
    return mesh(P, N, I);
  }
  const circle = (R, y, n = 96) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    return [Math.cos(a) * R, y, Math.sin(a) * R];
  });

  function brazierGeometry() {
    const parts = [];
    parts.push(tube(circle(0.74, 1.18), 0.038, 12, true));
    parts.push(tube(circle(0.722, 1.118), 0.013, 8, true));
    parts.push(tube(circle(0.64, 0.99), 0.02, 10, true));
    parts.push(tube(circle(0.44, 0.8), 0.036, 12, true));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const path = [];
      for (let k = 0; k <= 12; k++) {
        const s = k / 12;
        const R = 0.44 + 0.3 * s + 0.045 * Math.sin(s * Math.PI);
        path.push([Math.cos(a) * R, 0.8 + 0.38 * s, Math.sin(a) * R]);
      }
      parts.push(tube(path, 0.018, 8));
    }
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.11, w = Math.sqrt(Math.max(0.44 * 0.44 - x * x, 0));
      parts.push(tube([[x, 0.805, -w], [x, 0.805, w]], 0.013, 6));
    }
    {
      const P = [], N = [], I = [];
      const rings = 6, seg = 64;
      for (let k = 0; k <= rings; k++) {
        const r = 0.445 * (k / rings);
        for (let j = 0; j < seg; j++) {
          const a = (j / seg) * TAU;
          P.push(Math.cos(a) * r, 0.797 - 0.035 * (1 - (k / rings) ** 2), Math.sin(a) * r);
          const slope = 0.07 * r / (0.445 * 0.445), l = Math.hypot(slope, 1);
          N.push(-Math.cos(a) * slope / l, 1 / l, -Math.sin(a) * slope / l);
        }
      }
      for (let k = 0; k < rings; k++) for (let j = 0; j < seg; j++) {
        const a = k * seg + j, b = k * seg + (j + 1) % seg, c = b + seg, d = a + seg;
        I.push(a, b, c, a, c, d, a, c, b, a, d, c);
      }
      parts.push(mesh(P, N, I));
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const c = Math.cos(a), s = Math.sin(a);
      const prof = [[0.773, 0.014], [0.781, 0.0125], [0.786, 0.008], [0.788, 0.0015]];
      parts.push(tube(prof.map(([R]) => [c * R, 1.18, s * R]), (u) => prof[Math.round(u * (prof.length - 1))][1], 10));
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      const c = Math.cos(a), s = Math.sin(a);
      const prof = [[0.43, 0.82], [0.5, 0.72], [0.53, 0.6], [0.54, 0.5], [0.57, 0.4], [0.63, 0.32], [0.7, 0.275], [0.76, 0.27], [0.8, 0.3], [0.795, 0.34], [0.765, 0.35]];
      parts.push(tube(prof.map(([R, y]) => [c * R, y, s * R]), (u) => 0.042 - 0.02 * u * u, 10));
    }
    parts.push(tube(circle(0.535, 0.54), 0.017, 8, true));
    return merge(parts);
  }

  function cylinder(radial, rows, capRings) {
    const P = [], N = [], I = [];
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * TAU;
        P.push(Math.cos(a), i / rows, Math.sin(a));
        N.push(Math.cos(a), 0, Math.sin(a));
      }
    }
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < radial; j++) {
        const j1 = (j + 1) % radial;
        const a = i * radial + j, b = i * radial + j1, c = (i + 1) * radial + j1, d = (i + 1) * radial + j;
        I.push(a, c, b, a, d, c);
      }
    }
    for (const [y, ny] of [[0, -1], [1, 1]]) {
      const base = P.length / 3;
      for (let k = capRings; k >= 1; k--) {
        for (let j = 0; j < radial; j++) {
          const a = (j / radial) * TAU, r = k / capRings;
          P.push(Math.cos(a) * r, y, Math.sin(a) * r);
          N.push(0, ny, 0);
        }
      }
      const centre = P.length / 3;
      P.push(0, y, 0);
      N.push(0, ny, 0);
      for (let k = 0; k < capRings - 1; k++) {
        for (let j = 0; j < radial; j++) {
          const j1 = (j + 1) % radial;
          const a = base + k * radial + j, b = base + k * radial + j1, c = base + (k + 1) * radial + j1, d = base + (k + 1) * radial + j;
          if (ny > 0) I.push(a, c, b, a, d, c);
          else I.push(a, b, c, a, c, d);
        }
      }
      const inner = base + (capRings - 1) * radial;
      for (let j = 0; j < radial; j++) {
        const j1 = (j + 1) % radial;
        if (ny > 0) I.push(inner + j, centre, inner + j1);
        else I.push(inner + j, inner + j1, centre);
      }
    }
    return mesh(P, N, I);
  }

  function blockGeometry(g) {
    const faces = [
      [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
    ];
    const P = [], N = [], I = [];
    const m = g.length;
    for (const [n, u, v] of faces) {
      const base = P.length / 3;
      for (let j = 0; j < m; j++) {
        for (let i = 0; i < m; i++) {
          P.push(n[0] + u[0] * g[i] + v[0] * g[j], n[1] + u[1] * g[i] + v[1] * g[j], n[2] + u[2] * g[i] + v[2] * g[j]);
          N.push(...n);
        }
      }
      for (let j = 0; j < m - 1; j++) {
        for (let i = 0; i < m - 1; i++) {
          const a = base + j * m + i, b = a + 1, c = a + m + 1, d = a + m;
          I.push(a, b, c, a, c, d);
        }
      }
    }
    return mesh(P, N, I);
  }

  const qAxis = (axis, ang) => {
    const a = v3.norm(axis), s = Math.sin(ang / 2);
    return [a[0] * s, a[1] * s, a[2] * s, Math.cos(ang / 2)];
  };
  const qMul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];

  function makeFuel() {
    return [
      [[-0.52, 1.125, 0.25], [0.46, 1.14, 0.12], 0.08],
      [[-0.44, 1.13, -0.32], [0.53, 1.12, -0.14], 0.074],
      [[-0.62, 1.245, -0.02], [0.12, 1.5, 0.3], 0.068],
      [[0.6, 1.25, 0.2], [0.09, 1.66, 0.0], 0.066],
      [[-0.52, 1.245, -0.36], [-0.04, 1.68, -0.13], 0.052],
      [[0.5, 1.245, -0.44], [0.1, 1.6, -0.2], 0.05],
      [[-0.57, 1.07, -0.08], [-0.52, 1.09, 0.09], 0.05],
      [[0.54, 1.06, 0.24], [0.37, 1.07, 0.39], 0.046],
      [[-0.22, 1.10, 0.47], [0.02, 1.105, 0.51], 0.044],
      [[0.50, 1.07, -0.31], [0.34, 1.08, -0.43], 0.048],
    ].map(([a, b, r]) => ({ a, b, r }));
  }

  function makeLogs() {
    return [
      [[-0.52, 1.125, 0.25], [0.46, 1.14, 0.12], 0.08],
      [[-0.44, 1.13, -0.32], [0.53, 1.12, -0.14], 0.074],
      [[-0.58, 1.25, 0.35], [0.28, 1.31, 0.12], 0.09],
      [[0.57, 1.235, 0.36], [-0.10, 1.49, 0.08], 0.082],
      [[-0.55, 1.245, -0.36], [0.02, 1.56, -0.20], 0.066],
      [[0.52, 1.245, -0.44], [0.07, 1.52, -0.30], 0.056],
      [[-0.57, 1.07, -0.08], [-0.52, 1.09, 0.09], 0.05],
      [[0.54, 1.06, 0.24], [0.37, 1.07, 0.39], 0.046],
      [[-0.42, 1.19, 0.49], [0.36, 1.175, 0.55], 0.062],
      [[0.50, 1.07, -0.31], [0.34, 1.08, -0.43], 0.048],
    ].map(([a, b, r]) => ({ a, b, r }));
  }

  function makeWoodpile() {
    const rnd = FX.rng(4471);
    const out = [];
    const seedFor = (kind, roll) => {
      const base = (((roll - kind * 7.31) % 1) + 1) % 1;
      return kind + (base + Math.floor(rnd() * 6)) / 7.31;
    };
    const c = [2.28, 0.0, 0.55], yaw = 1.36;
    const along = [Math.cos(yaw), 0, Math.sin(yaw)], side = [-Math.sin(yaw), 0, Math.cos(yaw)];
    const ground = 0.022;
    const placed = [];
    const reach = (kind, roll) => {
      const span = kind === 30 ? Math.PI / 2 : kind === 20 ? Math.PI : TAU;
      let lo = 0, hi = 0;
      for (let i = 0; i <= 24; i++) { const h = Math.sin(roll * TAU + (i / 24) * span); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      return [-lo, hi];
    };
    const drop = (u, r, kind, roll) => {
      const down = reach(kind, roll)[0];
      let y = ground + r * 0.97 * down;
      for (const q of placed) {
        const du = u - q.u, D = (q.r + r) * 1.1;
        if (Math.abs(du) < D) y = Math.max(y, q.y + Math.sqrt(D * D - du * du) * (q.up * q.r + down * r) / (q.r + r));
      }
      return y;
    };
    const lay = (u, y, r, kind, roll, len = 0.2 + rnd() * 0.21) => {
      placed.push({ u, y, r, up: reach(kind, roll)[1] });
      const shift = (rnd() - 0.5) * 0.15, skew = (rnd() - 0.5) * 0.034, tilt = (rnd() - 0.5) * 0.02;
      const mid = v3.add(v3.add(c, v3.scale(side, u)), v3.scale(along, shift));
      mid[1] = y;
      const a = v3.add(v3.add(mid, v3.scale(along, -len)), v3.scale(side, -skew)), b = v3.add(v3.add(mid, v3.scale(along, len)), v3.scale(side, skew));
      a[1] -= tilt; b[1] += tilt;
      out.push({ a, b, r, seed: seedFor(kind, roll) });
      return { u, y, r };
    };
    const rr = () => 0.052 + rnd() * 0.042;
    const bottom = [];
    let u = -0.3;
    for (let i = 0; i < 4; i++) {
      const halved = i === 1 || i === 3, r = rr() * (halved ? 1.2 : 1);
      if (i) u += (bottom[i - 1].r + r) * 1.1 + 0.006;
      const roll = halved ? (i === 1 ? 0.6 : 0.42) : rnd();
      bottom.push(lay(u, ground + r * 0.95, r, halved ? 20 : 10, roll));
    }
    const middle = [];
    for (let i = 0; i < 3; i++) {
      const kind = [20, 10, 30][i], r = rr() * (kind === 10 ? 0.95 : kind === 30 ? 1.3 : 1.02);
      const q = (bottom[i].u + bottom[i + 1].u) / 2 + (rnd() - 0.5) * 0.02;
      const roll = kind === 20 ? 0.5 : kind === 30 ? 0.625 : rnd();
      middle.push(lay(q, drop(q, r, kind, roll), r, kind, roll));
    }
    for (let i = 0; i < 2; i++) {
      const r = rr() * (i ? 0.95 : 1.25), q = (middle[i].u + middle[i + 1].u) / 2;
      const kind = i ? 20 : 30, roll = i ? 0.5 : 0.0;
      lay(q, drop(q, r, kind, roll), r, kind, roll);
    }
    lay(-0.52, ground + 0.053, 0.053, 10, 0.3, 0.27);
    const stick = (a, b, r, kind, roll = rnd()) => out.push({ a, b, r, seed: seedFor(kind, roll) });
    const S = [3.12, 0, -0.32];
    stick([S[0], -0.02, S[2]], [S[0] + 0.008, 0.33, S[2] - 0.006], 0.22, 10);
    rnd();
    stick([3.04, 0.025, 0.1], [3.23, 0.037, 0.165], 0.05, 30, 0.4);
    for (let i = 0; i < 7; i++) {
      const x = 2.7 + rnd() * 0.75, z = -0.05 + rnd() * 0.55, a = rnd() * TAU, l = 0.08 + rnd() * 0.09, r = 0.022 + rnd() * 0.022;
      stick([x - Math.cos(a) * l, ground + r * 0.3, z - Math.sin(a) * l], [x + Math.cos(a) * l, ground + r * 0.3 + rnd() * 0.01, z + Math.sin(a) * l], r, rnd() < 0.6 ? 30 : 20, rnd() < 0.5 ? 0 : 0.5);
    }
    for (let i = 0; i < 90; i++) {
      const stumpSide = rnd() < 0.65, a = rnd() * TAU, d = 0.12 + Math.pow(rnd(), 1.6) * 0.8;
      const x = (stumpSide ? S[0] : c[0]) + Math.cos(a) * d, z = (stumpSide ? S[2] : c[2]) + Math.sin(a) * d * 0.9;
      const yw = rnd() * TAU, l = 0.014 + rnd() * 0.028, r = 0.006 + rnd() * 0.012;
      stick([x - Math.cos(yw) * l, ground - r * 0.15, z - Math.sin(yw) * l], [x + Math.cos(yw) * l, ground - r * 0.15 + rnd() * 0.008, z + Math.sin(yw) * l], r, 30, rnd() < 0.5 ? 0 : 0.25);
    }
    for (const [x, z, yw, l, r] of [[1.5, 0.93, 0.4, 0.15, 0.028], [1.72, 0.66, 2.3, 0.1, 0.022], [1.38, 1.14, -0.7, 0.11, 0.02], [1.86, 0.98, 1.2, 0.06, 0.018]]) {
      stick([x - Math.cos(yw) * l, ground + r * 0.6, z - Math.sin(yw) * l], [x + Math.cos(yw) * l, ground + r * 0.7, z + Math.sin(yw) * l], r, 40);
    }
    for (const [x, z, yw, l, r, k, roll] of [[2.62, 1.12, 0.35, 0.19, 0.038, 30, 0.55], [1.96, 0.3, 2.05, 0.15, 0.033, 20, 0.45], [2.86, 0.86, -0.75, 0.11, 0.026, 30, 0.8], [1.83, 0.72, 0.9, 0.08, 0.019, 30, 0.3]]) {
      stick([x - Math.cos(yw) * l, ground + r * 0.55, z - Math.sin(yw) * l], [x + Math.cos(yw) * l, ground + r * 0.75, z + Math.sin(yw) * l], r, k, roll);
    }
    return out;
  }

  function makeCoals() {
    const rnd = FX.rng(911);
    const coals = [];
    for (let i = 0; i < 384; i++) {
      const deep = i < 120;
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * (deep ? 0.6 : 0.64);
      const size = deep ? 0.065 + rnd() * 0.038 : 0.032 + rnd() * rnd() * 0.044;
      const top = 1.155 - 0.2 * (r / 0.62) ** 2;
      const y = deep ? 0.85 + (top - 0.12 - 0.85) * rnd() : top - size * 0.55 - rnd() * rnd() * 0.11;
      const maxR = 0.44 + Math.max(y - 0.8, 0) * 0.79 - size * 0.75;
      const rr = Math.min(r, maxR);
      const heat = FX.clamp(1.15 - rr * 1.2 + (rnd() - 0.5) * 0.8 + (y - 0.98) * 0.5, 0.1, 1);
      coals.push({ p: [Math.cos(a) * rr, y, Math.sin(a) * rr], size, q: qAxis([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], rnd() * TAU), heat, seed: rnd() });
    }
    return coals;
  }

  const WALLS = [
    { x: -3.25, z: -7.2, yaw: 0, depth: 0.5, arch: { span: 2.6, spring: 2.3 }, len: 4.3, h: 4.2, ruin: 0.16, seed: 3, fallen: 3 },
    { x: -8.0, z: -7.05, yaw: 0.08, depth: 0.44, len: 5.2, h: 3.2, ruin: 0.5, seed: 11, window: [-0.2, 0.7, 1.05, 1.95], fallen: 8 },
    { x: 3.9, z: -7.2, yaw: -0.1, depth: 0.44, len: 6.0, h: 2.75, ruin: 0.56, seed: 23, fallen: 9 },
    { x: -9.1, z: -2.4, yaw: Math.PI / 2 - 0.1, depth: 0.46, len: 6.5, h: 2.4, ruin: 0.75, seed: 31, fallen: 6 },
    { x: 9.2, z: -1.4, yaw: -Math.PI / 2 + 0.16, depth: 0.46, len: 5.6, h: 2.0, ruin: 0.72, seed: 41, fallen: 6 },
    { x: 10.8, z: -10.5, yaw: -0.7, depth: 0.5, arch: { span: 2.4, spring: 1.9, broken: 0.78 }, len: 4.1, h: 3.7, ruin: 0.3, seed: 47, fallen: 6 },
    { x: -5.3, z: -13.2, yaw: -0.25, depth: 0.45, len: 3.8, h: 1.6, ruin: 0.75, seed: 59, fallen: 0, sink: 0.75 },
  ];
  function makeWalls() {
    const blocks = [], walls = [], rubble = [];
    const lump = (p, r, rnd) => rubble.push({ c: p, half: [r * (0.8 + 0.5 * rnd()), r * (0.55 + 0.35 * rnd()), r * (0.7 + 0.5 * rnd())], q: qMul(qAxis([0, 1, 0], rnd() * TAU), qAxis([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], rnd() * 1.6)), taper: 0, seed: rnd() });
    for (const W of WALLS) {
      const rnd = FX.rng(9000 + W.seed * 131);
      const c = Math.cos(W.yaw), sn = Math.sin(W.yaw);
      const at = (u, y, d) => [W.x + c * u + sn * d, y, W.z - sn * u + c * d];
      const qy = qAxis([0, 1, 0], W.yaw);
      const half = W.len / 2;
      const A = W.arch;
      const profile = (u) => {
        const f = FX.clamp(0.5 + 1.0 * FX.noise1(u * 0.75 + W.seed, 71) + 0.45 * FX.noise1(u * 2.1 + W.seed, 73), 0, 1);
        let t = W.h * (1 - W.ruin * f);
        t -= 0.6 * FX.smoothstep(half - 0.8, half, Math.abs(u)) * (A ? 0.3 : 1);
        if (A && A.broken) t -= 1.7 * FX.smoothstep(-0.3, 0.9, u);
        return t;
      };
      const low = (u) => { let m = 1e9; for (let k = -5; k <= 5; k++) m = Math.min(m, profile(u + k * 0.11)); return m; };
      const top = (u) => {
        let t = -1e9;
        for (let k = -5; k <= 5; k++) t = Math.max(t, low(u + k * 0.11));
        return t - (0.45 * Math.max(0, FX.noise1(u * 3.1 + W.seed * 2, 91)) + 0.18 * FX.noise1(u * 8.3, 93)) * Math.min(1, W.ruin * 2.4);
      };
      const done = [];
      const settle = FX.rng(6100 + W.seed * 37);
      const put = (u, y, d, w, h, depth, loose) => {
        const tilt = loose ? 0.09 : 0.016;
        const q = qMul(qy, qMul(qAxis([0, 0, 1], (rnd() - 0.5) * tilt + (settle() - 0.5) * 0.03), qMul(qAxis([0, 1, 0], (rnd() - 0.5) * tilt * 1.4 + (settle() - 0.5) * 0.05), qAxis([1, 0, 0], (settle() - 0.5) * 0.035))));
        const crownStone = loose && rnd() < 0.7;
        const gw = 0.004 + 0.009 * settle() * settle(), gh = 0.003 + 0.006 * settle() * settle();
        const dz = d + (settle() - 0.5) * 0.065;
        blocks.push({ c: at(u, y, dz), half: [w / 2 - gw, h / 2 - gh, depth / 2], q, taper: crownStone ? -2 : (rnd() - 0.5) * 0.06 + (settle() - 0.5) * 0.06, seed: rnd() });
        done.push([u - w / 2, u + w / 2, y + h / 2, y - h / 2]);
        fronts.push([u - w / 2, u + w / 2, dz + depth / 2]);
      };
      const R = A ? A.span / 2 : 0, Re = A ? R + 0.36 : 0;
      const extrados = (u) => (A && Math.abs(u) < Re && !(A.broken && u > -0.2) ? A.spring + Math.sqrt(Re * Re - u * u) : -1e9);
      let below = null;
      let fronts = [];
      for (let y = -0.08 - (W.sink || 0); y < W.h;) {
        const laid = [];
        fronts = [];
        const rests = (a, b) => {
          if (!below) return true;
          const m = (a + b) / 2;
          let held = 0, left = false, right = false;
          for (const [p, q] of below) {
            const o = Math.min(b, q) - Math.max(a, p);
            if (o <= 0.03) continue;
            held += o; left = left || p < m + 0.02; right = right || q > m - 0.02;
          }
          const under = (u) => y < extrados(u) + 0.18 || below.some(([p, q]) => u > p - 0.02 && u < q + 0.02);
          return (left && right && held > (b - a) * 0.55) || (A && y >= A.spring - 0.1 && under(a + (b - a) * 0.2) && under(b - (b - a) * 0.2));
        };
        const k = rnd();
        const ch = k < 0.22 ? 0.13 + rnd() * 0.05 : k < 0.75 ? 0.24 + rnd() * 0.1 : 0.36 + rnd() * 0.1;
        let segs = [[-half + (rnd() - 0.5) * 0.14, half + (rnd() - 0.5) * 0.14]];
        const cut = (a, b) => { segs = segs.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([m, n]) => n - m > 0.07))); };
        const mid = y + ch / 2;
        if (A) {
          if (mid < A.spring) cut(-R, R);
          else if (y - A.spring < Re) { const x = Math.sqrt(Math.max(Re * Re - (y - A.spring + ch * 0.3) ** 2, 0)); cut(-x, x); }
        }
        if (W.window && mid > W.window[2] && mid < W.window[3]) cut(W.window[0], W.window[1]);
        for (const [u0, u1] of segs) {
          for (let u = u0; u < u1 - 0.01;) {
            let w = 0.2 + Math.pow(rnd(), 1.5) * (ch > 0.3 ? 0.85 : 0.65);
            if (u1 - u - w < 0.19) w = u1 - u;
            const uc = u + w / 2;
            u += w;
            if (y + ch * 0.65 > top(uc) || !rests(uc - w / 2, uc + w / 2)) continue;
            if (y > 0.9 && top(uc - w * 0.9) < y + ch * 0.4 && top(uc + w * 0.9) < y + ch * 0.4) continue;
            const crown = y + ch * 1.7 > top(uc);
            if (crown && y > 1.2 && w < 0.3) continue;
            laid.push([uc - w / 2, uc + w / 2, crown]);
            const depth = W.depth * (0.9 + 0.18 * rnd()), d = (rnd() - 0.5) * 0.075;
            if (ch > 0.29 && rnd() < 0.22 && !crown) {
              const h1 = ch * (0.38 + rnd() * 0.24);
              put(uc, y + h1 / 2, d, w, h1, depth, false);
              const cutAt = w * (0.35 + rnd() * 0.3);
              put(uc - w / 2 + cutAt / 2, y + h1 + (ch - h1) / 2, d * 0.5, cutAt, ch - h1, depth * 0.96, crown);
              put(uc + w / 2 - (w - cutAt) / 2, y + h1 + (ch - h1) / 2, -d * 0.5, w - cutAt, ch - h1, depth * 0.94, crown);
            } else put(uc, y + ch / 2, d, w, ch, depth, crown);
          }
        }
        if (A && !A.broken && mid >= A.spring && y - A.spring < Re) {
          const x = Math.sqrt(Math.max(Re * Re - (y - A.spring + ch * 0.3) ** 2, 0));
          const lo = Math.max(x * 0.4, Math.sqrt(Math.max(R * R - (y - A.spring) ** 2, 0)) + 0.07);
          for (const side of [-1, 1]) {
            const um = side * (x + lo) / 2;
            if (x - lo < 0.07 || y + ch * 0.65 > top(um)) continue;
            put(um, y + ch / 2, -0.012, x - lo + 0.03, ch, W.depth - 0.09, false);
            laid.push([um - (x - lo) / 2, um + (x - lo) / 2, false]);
          }
        }
        {
          const runs = laid.slice().sort((a, b) => a[0] - b[0]).reduce((m, v) => { const l = m[m.length - 1]; if (l && v[0] <= l[1] + 0.02 && l[2] === v[2]) l[1] = Math.max(l[1], v[1]); else m.push([v[0], v[1], v[2]]); return m; }, []);
          for (const [a, b, crown] of runs) {
            const um = (a + b) / 2, hu = (b - a) / 2 - 0.05, hh = crown ? ch * 0.27 : ch / 2 - 0.004;
            const face = fronts.reduce((m, [p0, p1, z]) => (p1 > a + 0.02 && p0 < b - 0.02 ? Math.min(m, z) : m), W.depth / 2);
            if (hu > 0.04) blocks.push({ c: at(um, y + hh - 0.006, 0), half: [hu, hh, Math.max(0.05, Math.min(W.depth / 2 - 0.035, face - 0.05))], q: qy, taper: 0, seed: 2 + rnd() });
          }
        }
        if (W.window && y + ch >= W.window[3] && y < W.window[3] + 0.1 && Math.min(top(W.window[0] - 0.2), top(W.window[1] + 0.2)) > W.window[3] + 0.12) laid.push([W.window[0], W.window[1]]);
        laid.sort((a, b) => a[0] - b[0]);
        below = laid.reduce((m, v) => { const l = m[m.length - 1]; if (l && v[0] <= l[1] + 0.02) l[1] = Math.max(l[1], v[1]); else m.push([v[0], v[1]]); return m; }, []);
        y += ch;
      }
      if (W.window) {
        const [a, b, , y1] = W.window;
        if (Math.min(top(a - 0.2), top(b + 0.2), top((a + b) / 2)) > y1 + 0.12) put((a + b) / 2, y1 + 0.11, 0.01, b - a + 0.5, 0.22, W.depth * 1.08, false);
      }
      if (A) {
        const n = A.span > 2.2 ? 13 : 11;
        for (let i = 0; i < n; i++) {
          const phi = Math.PI * (i + 0.5) / n;
          if (A.broken && phi < Math.PI * A.broken) continue;
          const rm = R + 0.19 + (rnd() - 0.5) * 0.03, hz = 0.19 + (i === (n - 1) / 2 ? 0.05 : 0) + (rnd() - 0.5) * 0.025;
          const hx = rm * Math.tan(Math.PI / n / 2) - 0.006;
          const q = qMul(qy, qMul(qAxis([0, 0, 1], phi - Math.PI / 2), qAxis([1, 0, 0], -Math.PI / 2)));
          blocks.push({ c: at(Math.cos(phi) * rm, A.spring + Math.sin(phi) * rm, 0), half: [hx, W.depth / 2 + 0.02 + rnd() * 0.02, hz], q, taper: hz / rm, seed: rnd() });
        }
        for (const side of [-1, 1]) if (!(A.broken && side > 0)) put(side * (R + 0.2), A.spring - 0.07, 0, 0.5, 0.14, W.depth * 1.14, false);
      }
      for (let i = 0; i < W.fallen; i++) {
        let u = (rnd() - 0.5) * (W.len + 0.8);
        if (A && Math.abs(u) < R + 0.15) u = Math.sign(u || 1) * (R + 0.2 + rnd() * 0.6);
        const d = W.depth / 2 + 0.16 + rnd() * rnd() * 1.0;
        const w = 0.22 + rnd() * 0.42, h = 0.15 + rnd() * 0.2, depth = 0.22 + rnd() * 0.2;
        const q = qMul(qAxis([0, 1, 0], W.yaw + (rnd() - 0.5) * 1.8), qMul(qAxis([0, 0, 1], (rnd() - 0.5) * 0.3), qAxis([1, 0, 0], (rnd() - 0.5) * 0.24)));
        blocks.push({ c: at(u, h * 0.2, d), half: [w / 2, h / 2, depth / 2], q, taper: -2, seed: rnd() });
      }
      for (let u = -half; u < half; u += 0.13) {
        let y1 = 0, on = null;
        for (const laidStone of done) if (u >= laidStone[0] && u <= laidStone[1] && laidStone[2] > y1) { y1 = laidStone[2]; on = laidStone; }
        if (y1 > 0.3 && y1 < W.h * 0.93 && rnd() < 0.5) {
          const um = (on[0] + on[1]) / 2, r = 0.03 + 0.065 * rnd() * rnd();
          lump(at(um + (u - um) * 0.45, y1 + r * 0.4, (rnd() - 0.5) * W.depth * 0.5), r, rnd);
        }
      }
      for (let i = 0; i < (W.sink ? 0 : W.len * 26); i++) {
        const u = (rnd() - 0.5) * (W.len + 0.4);
        if (A && Math.abs(u) < R - 0.1 && rnd() < 0.8) continue;
        const r = 0.012 + 0.06 * Math.pow(rnd(), 3);
        lump(at(u, r * 0.35, W.depth / 2 + 0.01 + rnd() * rnd() * 0.5 - (rnd() < 0.25 ? W.depth + 0.02 : 0)), r, rnd);
      }
      walls.push({ W, at, top, front: W.depth / 2, done });
    }
    const PERCHED = [[11.8, 0.58, -9.645], [-6.436, 2.25, -7.278], [1.237, 1.72, -7.358],
      [4.209, 1.73, -7.186], [6.575, 1.27, -6.912], [4.575, 1.75, -7.15], [3.77, 1.72, -7.21], [1.22, 1.3, -7.36], [-3.55, 3.9, -7.21], [-4.97, 3.1, -7.2], [-4.65, 3.18, -7.2], [-1.75, 3.45, -7.2], [-5.94, 1.9, -7.28],
      [-1.2, 3.2, -7.2], [-5.527, 0.55, -13.167], [-5.709, 0.55, -13.399]];
    const perched = (o) => PERCHED.some(([x, y, z]) => Math.hypot(o.c[0] - x, o.c[2] - z) < 0.2 && o.c[1] > y);
    for (const b of blocks) if (b.taper === -2 && Math.hypot(b.c[0] - 5.486, b.c[2] + 7.045) < 0.2) b.taper = 0.012;
    return { blocks: blocks.filter((o) => !perched(o)), walls, rubble: rubble.filter((o) => !perched(o)) };
  }

  function makeIvy(walls) {
    const rnd = FX.rng(5521);
    const leaves = [], stems = [];
    const flat = (w) => {
      const A = w.W.arch, R = A ? A.span / 2 : 0, front = w.front + 0.028;
      const ring = (u, y) => {
        if (!A || y < A.spring - 0.05 || (A.broken && u > -0.1)) return false;
        const d = Math.hypot(u, y - A.spring);
        return d > R - 0.04 && d < R + 0.42;
      };
      return {
        at: (u, y, d) => w.at(u, y, front + d), yaw: () => w.W.yaw,
        held: (u, y) => ring(u, y) || w.done.some(([a, b, t, l]) => u > a - 0.07 && u < b + 0.07 && y > l - 0.05 && y < t + 0.07),
        crest: (u) => w.done.reduce((m, [a, b, t]) => (u >= a && u <= b ? Math.max(m, t) : m), 0),
      };
    };
    const round = (ox, oz, rad) => ({
      at: (u, y, d) => { const a = u / rad, r = rad * (1 - 0.035 * y) + d; return [ox + Math.sin(a) * r, y, oz + Math.cos(a) * r]; },
      yaw: (u) => u / rad, held: () => true, crest: () => 9,
    });
    const arch = flat(walls[0]), left = flat(walls[1]), right = flat(walls[2]), west = flat(walls[3]), east = flat(walls[4]);
    const column = round(-4.5, -2.7, 0.505);
    const leaf = (face, u, y, d, fade) => {
      if (!face.held(u, y)) return;
      const q = qMul(qAxis([0, 1, 0], face.yaw(u) + (rnd() - 0.5) * 2.0), qMul(qAxis([1, 0, 0], -0.55 + (rnd() - 0.5) * 1.3), qAxis([0, 0, 1], Math.PI + (rnd() - 0.5) * 2.3)));
      const big = rnd(), size = (0.017 + 0.03 * big * big + 0.034 * Math.pow(big, 9)) * (0.72 + 0.28 * fade) * (0.8 + 2.2 * FX.clamp(d, 0, 0.14));
      leaves.push({ p: face.at(u, Math.max(y, 0.025), d), size, q, tint: rnd(), seed: rnd(), ao: 0.34 + 0.8 * Math.pow(FX.clamp(d / 0.09, 0, 1), 1.2) + (rnd() - 0.5) * 0.3 });
    };
    const twig = (face, u, y, a, n, stand, fade, sag = 0.0012) => {
      const path = [face.at(u, y, 0.004 + stand * 0.4)];
      let du = Math.cos(a) * 0.024, dy = Math.sin(a) * 0.024;
      for (let i = 0; i < n; i++) {
        du += (rnd() - 0.5) * 0.012;
        dy += (rnd() - 0.5) * 0.012 - sag;
        const l = Math.hypot(du, dy) || 1;
        du *= 0.024 / l; dy *= 0.024 / l;
        u += du; y += dy;
        if (y < 0.02 || !face.held(u, y)) break;
        const out = stand * (0.4 + 0.6 * Math.sin(Math.min(1, (i + 1) / n) * Math.PI * 0.8));
        path.push(face.at(u, y, 0.004 + out + rnd() * 0.006));
        const k = 1 - 0.55 * (i / n);
        for (const side of [-1, 1]) {
          if (rnd() > 0.86) continue;
          const off = 0.006 + rnd() * 0.018;
          leaf(face, u - (dy / 0.024) * off * side + (rnd() - 0.5) * 0.01, y + (du / 0.024) * off * side, 0.008 + out + rnd() * 0.03, fade * k);
        }
      }
      if (path.length > 2) stems.push(tube(path, (t) => 0.0055 * (1 - t) + 0.0018, 4));
    };
    const cushion = (face, u, y, w, fade) => {
      for (let i = 0, n = Math.round(9 + w * 46); i < n; i++) {
        const a = rnd() * TAU, r = Math.sqrt(rnd()) * w * 0.7;
        const cu = u + Math.cos(a) * r, cy = y + Math.sin(a) * r * 0.65;
        if (!face.held(cu, cy)) continue;
        twig(face, cu, cy, a + (rnd() - 0.5) * 1.2, 3 + Math.floor(rnd() * 6), 0.006 + rnd() * 0.135 * Math.max(0.12, 1 - r / w), fade);
      }
    };
    const vines = [
      [arch, -1.55, 3.3, 0.1, 1.25], [arch, -1.3, 2.4, -0.2, 1], [arch, -1.75, 1.4, -0.05, 0.9], [arch, 1.55, 2.1, 0.06, 1],
      [left, 1.9, 2.4, 0.12, 1.15], [left, -0.9, 1.3, -0.25, 1], [left, -2.1, 1.9, 0.1, 0.9], [right, -2.2, 1.7, 0.25, 1.15], [right, 0.9, 1.2, -0.2, 1], [right, 2.2, 1.0, 0.1, 0.9],
      [west, 1.4, 1.5, -0.2, 1.1], [west, -1.1, 1.1, 0.1, 1], [east, -0.6, 1.3, 0.2, 1.1],
      [column, -0.5, 2.5, 0.5, 0.75], [column, 0.62, 1.5, -0.32, 0.6],
    ];
    const tips = [];
    for (const [face, u0, top, lean, bush] of vines) {
      const strands = 2 + (rnd() < 0.4 ? 1 : 0);
      const paths = Array.from({ length: strands }, () => []);
      let u = u0, y = 0, drift = 0, end = [u0, 0];
      for (let k = 0; y < top; k++) {
        drift = (drift + (rnd() - 0.5) * 0.7) * 0.86;
        const dy = 0.034 * (0.5 + 0.9 * rnd());
        y += dy;
        u += drift * 0.05 + lean * dy;
        if (y > 0.3 && !face.held(u, y)) break;
        const fade = 1 - (y / top) * 0.6;
        end = [u, y];
        paths.forEach((p, i) => p.push(face.at(u + Math.sin(k * 0.33 + i * 2.6) * (0.02 + 0.05 * i) * (0.4 + fade), y, 0.01 + 0.008 * Math.cos(k * 0.33 + i * 2.6))));
        if (rnd() < 0.42 * bush * (0.4 + fade)) twig(face, u, y, (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.4) * 1.5, 5 + Math.floor(rnd() * 13), 0.006 + rnd() * 0.035, fade);
        for (let j = 0; j < 2; j++) if (rnd() < 0.5) leaf(face, u + (rnd() - 0.5) * 0.04, y + (rnd() - 0.5) * 0.03, 0.02 + rnd() * 0.03, fade);
        if (rnd() < 0.1 * bush) cushion(face, u + (rnd() - 0.5) * 0.3, y + (rnd() - 0.5) * 0.2, (0.12 + 0.2 * rnd()) * fade * bush, fade);
      }
      paths.forEach((p, i) => {
        if (p.length < 3) return;
        const knot = p.map((q, k) => [q[0] + 0.008 * noise3(k * 0.7, i * 3.1, 1.5), q[1], q[2] + 0.006 * noise3(k * 0.9, i * 2.3, 4.5)]);
        stems.push(tube(knot, (t) => ((0.022 - 0.005 * i) * (1 - t) + 0.003) * (1 + 0.35 * Math.max(0, noise3(t * p.length * 0.45, i, 7.5))), 6));
      });
      for (let i = 0; i < 3; i++) twig(face, u0, 0.04 + 0.2 * rnd(), (i % 2 ? Math.PI : 0) + 0.2 + (rnd() - 0.5) * 0.5, 8 + Math.floor(rnd() * 10), 0.01, 0.9, 0.0016);
      tips.push([face, end[0], end[1]]);
    }
    for (const [face, u, y] of tips) for (let j = 0; j < 14; j++) {
      leaf(face, u + (rnd() - 0.5) * 0.08, y - 0.04 + rnd() * 0.08, 0.012 + rnd() * 0.035, 0.55);
    }
    const rs = FX.rng(9173);
    const climb = (face, u1, y1) => {
      for (const lean of [0.12, -0.18, 0.3, -0.34, 0.0]) {
        const path = [], n = Math.max(3, Math.ceil(y1 / 0.04)), w = rs() * TAU;
        let ok = true;
        for (let k = 0; k <= n && ok; k++) {
          const f = k / n, y = 0.02 + (y1 - 0.02) * f;
          const u = u1 + lean * (1 - f) * (1 - f) + 0.028 * Math.sin(f * 9.0 + w) * (1 - f * f) + (rs() - 0.5) * 0.012 * (1 - f);
          if (y > 0.3 && !face.held(u, y)) ok = false;
          path.push(face.at(u, y, 0.01));
          if (ok && k > 1 && rs() < 0.4) leaf(face, u + (rs() - 0.5) * 0.07, y + (rs() - 0.5) * 0.03, 0.016 + rs() * 0.022, 0.8 - 0.3 * f);
        }
        if (!ok) continue;
        stems.push(tube(path, (t) => 0.008 * (1 - t) + 0.003, 5));
        return true;
      }
      return false;
    };
    for (const [face, lo, hi] of [[arch, -2.0, 2.0], [left, -2.4, 2.4], [right, -2.6, 2.6], [west, -2.8, 2.8], [east, -2.4, 2.4]]) {
      for (let i = 0; i < 6; i++) {
        const u = lo + rnd() * (hi - lo), y = 0.12 + Math.pow(rnd(), 1.4) * 1.7;
        const dir = (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.7;
        if (!face.held(u, y) || (y > 0.35 && !climb(face, u, y))) continue;
        twig(face, u, y, dir, 9 + Math.floor(rnd() * 18), 0.006 + rnd() * 0.016, 0.85, 0.0005);
        if (rnd() < 0.45) cushion(face, u, y, 0.1 + rnd() * 0.16, 0.8);
      }
    }
    const drape = (face, u, len, spread) => {
      const y = face.crest(u) - 0.04;
      if (y < 0.3) return;
      cushion(face, u, y - spread * 0.2, spread, 1);
      for (let i = 0, n = 4 + Math.floor(rnd() * 3); i < n; i++) {
        twig(face, u + (rnd() - 0.5) * spread * 1.6, y - rnd() * 0.08, -Math.PI / 2 + (rnd() - 0.5) * 0.7, Math.floor((len / 0.024) * (0.4 + rnd() * 0.7)), 0.012 + rnd() * 0.02, 1, 0.003);
      }
    };
    drape(arch, -1.35, 1.0, 0.3);
    drape(arch, -0.55, 0.45, 0.24);
    drape(arch, 1.2, 0.7, 0.22);
    drape(left, -1.7, 0.9, 0.34);
    drape(left, 1.3, 0.7, 0.3);
    drape(right, -2.3, 0.8, 0.3);
    drape(right, 1.7, 0.6, 0.26);
    drape(west, 0.4, 0.8, 0.38);
    drape(east, -1.2, 0.7, 0.34);
    return { leaves, stems: merge(stems) };
  }

  function makeSlabs() {
    const rnd = FX.rng(8123);
    const outline = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      let r = 1.035 + 0.045 * FX.noise1(i * 0.55, 81) + 0.02 * FX.noise1(i * 1.7, 83);
      if (i === 7 || i === 29) r -= 0.1;
      if (i === 30) r -= 0.055;
      outline.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const seeds = [[0.1, -0.06], [-0.66, 0.2], [0.72, 0.3], [0.38, -0.66], [-0.4, -0.62], [0.2, 0.75], [-0.42, 0.68]];
    const clip = (poly, nx, nz, d) => {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        const a = nx * p[0] + nz * p[1] - d, b = nx * q[0] + nz * q[1] - d;
        if (a <= 0) out.push(p);
        if (a * b < 0) out.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]);
      }
      return out;
    };
    return seeds.map((s, k) => {
      let poly = outline;
      seeds.forEach((o, j) => {
        if (j === k) return;
        const dx = o[0] - s[0], dz = o[1] - s[1], l = Math.hypot(dx, dz);
        poly = clip(poly, dx / l, dz / l, (dx / l) * (s[0] + o[0]) / 2 + (dz / l) * (s[1] + o[1]) / 2 - 0.007 - 0.004 * rnd());
      });
      const rim = [];
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.07));
        for (let j = 0; j < n; j++) {
          const x = p[0] + (q[0] - p[0]) * j / n, z = p[1] + (q[1] - p[1]) * j / n;
          rim.push([x + 0.012 * FX.noise1(x * 9 + z * 5, 85), z + 0.012 * FX.noise1(z * 9 - x * 5, 87)]);
        }
      }
      const cx = rim.reduce((a, p) => a + p[0], 0) / rim.length, cz = rim.reduce((a, p) => a + p[1], 0) / rim.length;
      const top = 0.25 + (rnd() - 0.5) * 0.016, tx = (rnd() - 0.5) * 0.016, tz = (rnd() - 0.5) * 0.016;
      const RINGS = [[0, 0.2, 0.0], [0, 0.03, 0.0], [0.006, 0.01, 0.006], [0.022, 0, 0.022], [0.075, -0.002, 0.075], [0.45, -0.002, 0.2], [0.72, -0.002, 0.3]];
      const P = [], I = [], E = [];
      const n = rim.length;
      RINGS.forEach(([shrink, drop, edge], r) => {
        for (const [x, z] of rim) {
          const dx = cx - x, dz = cz - z, l = Math.hypot(dx, dz) || 1;
          const f = shrink >= 0.4 ? shrink : Math.min(shrink / l, 0.4);
          const px = x + dx * f, pz = z + dz * f;
          const rough = r > 2 ? 0.007 * FX.noise1(px * 11 + pz * 3, 89) + 0.005 * FX.noise1(pz * 13 - px * 7, 91) : 0;
          const chip = r > 0 && r < 4 ? Math.max(0, FX.noise1(px * 7 - pz * 11, 93)) * 0.022 : 0;
          P.push([px, drop >= 0.2 ? 0.05 : top - drop + rough - chip + (px - cx) * tx + (pz - cz) * tz, pz]);
          E.push(edge);
        }
      });
      const centre = P.length;
      P.push([cx, top + 0.002, cz]);
      E.push(0.4);
      for (let r = 0; r < RINGS.length - 1; r++) for (let i = 0; i < n; i++) {
        const a = r * n + i, b = r * n + (i + 1) % n, c = b + n, d = a + n;
        I.push(a, b, c, a, c, d);
      }
      for (let i = 0; i < n; i++) I.push((RINGS.length - 1) * n + i, (RINGS.length - 1) * n + (i + 1) % n, centre);
      const N = P.map(() => [0, 0, 0]);
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
        let f = v3.cross(v3.sub(P[b], P[a]), v3.sub(P[c], P[a]));
        const out = [(P[a][0] + P[b][0] + P[c][0]) / 3 - cx, (P[a][1] + P[b][1] + P[c][1]) / 3 - 0.1, (P[a][2] + P[b][2] + P[c][2]) / 3 - cz];
        if (v3.dot(f, out) < 0) f = v3.scale(f, -1);
        for (const i of [a, b, c]) N[i] = v3.add(N[i], f);
      }
      return { geo: mesh(P.flat(), N.flatMap((v, i) => v3.scale(v3.norm(v), 1 + E[i])), I), seed: 0.13 + 0.11 * k };
    });
  }

  const awayFromDais = (x, z) => FX.smoothstep(1.6, 3.4, Math.hypot(x, z));
  const flagBend = (x, z) => 0.12 * FX.noise1(x * 0.45, 61) + 0.04 * FX.noise1(x * 1.3, 67) + (0.07 * FX.noise1(x * 0.45, 61) + 0.11 * x) * awayFromDais(x, z);
  const sideBend = (z, x) => 0.11 * FX.noise1(z * 0.5, 71) + 0.035 * FX.noise1(z * 1.7, 77) + (0.06 * FX.noise1(z * 0.5, 71) - 0.11 * z) * awayFromDais(x, z);
  function makeSet() {
    const rnd = FX.rng(20261);
    const paving = [], rubble = [], stones = [], dais = [], plinth = [], chips = [], holes = [];
    const block = (list, c, half, q, taper = 0) => list.push({ c, half, q, taper, seed: rnd() });
    const reach = (x, z) => Math.max(Math.abs(x) / 7.6, Math.abs(z - 0.6) / 7.6)
      + 0.09 * FX.noise1(x * 0.9 + z * 0.37, 5) + 0.08 * FX.noise1(z * 1.1 - x * 0.53, 9);
    const CELL = 0.22, X0 = -8.6, Z0 = -7.0, NX = 78, NZ = 70, used = new Uint8Array(NX * NZ);
    const free = (i, j) => i < NX && j < NZ && !used[j * NX + i];
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) {
        if (!free(i, j)) continue;
        let run = 1;
        while (run < 8 && free(i + run, j)) run++;
        let w = Math.min(run, 2 + Math.floor(Math.pow(rnd(), 1.5) * 6));
        if (run - w === 1) w = run < 8 ? run : w - 1;
        const want = 2 + Math.floor(Math.pow(rnd(), 1.6) * 4);
        let d = 1;
        for (let ok = true; d < want; d++) {
          for (let k = 0; k < w; k++) ok = ok && free(i + k, j + d);
          if (!ok) break;
        }
        for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) used[(j + b) * NX + i + a] = 1;
        const len = w * CELL, depth = d * CELL;
        const xc = X0 + i * CELL + len / 2, zc = Z0 + j * CELL + depth / 2;
        const edge = reach(xc, zc), r = Math.hypot(xc, zc);
        if (edge > 1.02) continue;
        if (Math.hypot(Math.abs(xc) + len / 2, Math.abs(zc) + depth / 2) < 1.45) continue;
        const lost = r > 2.3 && rnd() < 0.035 + 0.42 * FX.smoothstep(0.72, 1.0, edge) + (r > 3.5 ? 0.05 : 0);
        if (lost) {
          holes.push([xc, zc + flagBend(xc, zc), len / 2, depth / 2]);
          for (let k = 0; k < 2; k++) {
            const s = 0.06 + rnd() * 0.11;
            block(chips, [xc + (rnd() - 0.5) * len * 0.8, -0.004, zc + flagBend(xc, zc) + (rnd() - 0.5) * depth * 0.8], [s * (1 + rnd()), s * 0.35, s], qMul(qAxis([0, 1, 0], rnd() * 6), qAxis([0, 0, 1], (rnd() - 0.5) * 0.7)), -1);
          }
          continue;
        }
        const tip = rnd() < 0.16 ? 3.2 : 1;
        const q = qMul(qAxis([0, 1, 0], (rnd() - 0.5) * 0.04 / len), qMul(qAxis([1, 0, 0], (rnd() - 0.5) * 0.032 * tip), qAxis([0, 0, 1], (rnd() - 0.5) * 0.032 * tip)));
        const split = rnd() < 0.14;
        const gr = rnd();
        const gap = 0.001 + gr * gr * 0.012;
        const place = (cx, pw, qq) => block(paving, [cx, -0.042 + (rnd() - 0.5) * 0.022, zc], [pw / 2, 0.062, depth / 2 - gap], qq, (rnd() - 0.5) * 0.016 / pw);
        if (split && len > 0.85) {
          const k = 0.35 + rnd() * 0.3;
          place(xc - len / 2 + (len * k) / 2, len * k - 0.008, q);
          place(xc + len / 2 - (len * (1 - k)) / 2, len * (1 - k) - 0.008, qMul(q, qAxis([0, 1, 0], (rnd() - 0.5) * 0.012)));
        } else place(xc, len - gap * 2, q);
      }
    }

    const loose = (list, x, z, hx, hy, hz, y, cast) => {
      const tip = list === chips ? 0.4 : 0.16;
      const q = qMul(qAxis([0, 1, 0], rnd() * 6), qMul(qAxis([1, 0, 0], (rnd() - 0.5) * tip), qAxis([0, 0, 1], (rnd() - 0.5) * tip)));
      block(list, [x, y ?? hy * 0.82, z], [hx, hy, hz], q, -1);
      if (cast) rubble.push([x, y ?? hy * 0.82, z, Math.max(hx, hz) * 1.05]);
    };
    loose(stones, -2.75, 1.45, 0.32, 0.17, 0.22, undefined, true);
    loose(stones, -3.3, 2.0, 0.19, 0.13, 0.17, undefined, true);
    loose(stones, -2.45, 2.25, 0.11, 0.08, 0.1, undefined, true);
    loose(stones, 3.2, 2.3, 0.23, 0.13, 0.17, undefined, true);
    loose(stones, 3.55, 1.85, 0.12, 0.08, 0.1, undefined, true);
    rubble.push([2.28, 0.14, 0.55, 0.3]);
    for (let i = 0; i < 300; i++) {
      let x, z;
      const w = rnd();
      if (w < 0.3) { x = (rnd() - 0.5) * 13.8; z = -6.6 + rnd() * rnd() * 1.6; }
      else { const a = rnd() * TAU, r = 1.75 + rnd() * 5.0; x = Math.cos(a) * r; z = Math.sin(a) * r; }
      const s = 0.01 + rnd() * rnd() * rnd() * 0.085;
      loose(chips, x, z, s * (1 + rnd() * 0.7), s * 0.6, s, 0.014 + s * 0.16, false);
    }

    const widths = Array.from({ length: 15 }, () => 0.6 + rnd() * 0.85);
    const total = widths.reduce((m, v) => m + v, 0);
    for (let i = 0, a0 = 0.11; i < widths.length; i++) {
      const da = (widths[i] / total) * TAU, a = a0 + da / 2;
      a0 += da;
      const inner = 1.04, outer = 1.53 + rnd() * 0.07;
      const rm = (inner + outer) / 2;
      const hx = (rm * da) / 2 - 0.004;
      const q = qMul(qAxis([0, 1, 0], Math.PI / 2 - a + (rnd() - 0.5) * 0.02), qAxis([1, 0, 0], (rnd() - 0.5) * 0.02));
      block(dais, [Math.cos(a) * rm, 0.062 + (rnd() - 0.5) * 0.018, Math.sin(a) * rm], [hx, 0.066, (outer - inner) / 2], q, (da / 2) * ((outer - inner) / 2) / hx);
    }
    plinth.push({ c: [0, 0, 0], r: 0.94, h: 0.205, broken: 0, flute: 0, q: [0, 0, 0, 1], seed: 0.37 });
    while (rubble.length < RUBBLE) rubble.push([0, -10, 0, 0]);

    const feet = [[-10.6, -7.0, -5.4, -6.7], [-5.4, -6.8, -4.55, -6.8], [-1.95, -6.8, 0.2, -6.9], [0.9, -6.9, 6.9, -6.6], [-8.7, -5.8, -8.4, 1], [8.6, -4, 8.9, 2]];
    const grows = (x, z) => {
      if (reach(x, z) > 0.98) return 1;
      for (const h of holes) if (Math.abs(x - h[0]) < h[2] * 0.85 && Math.abs(z - h[1]) < h[3] * 0.85) return 1;
      for (const [ax, az, bx, bz] of feet) {
        const vx = bx - ax, vz = bz - az, t = FX.clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
        if (Math.hypot(x - ax - vx * t, z - az - vz * t) < 0.42 + 0.25 * FX.noise1(x * 2.3 + z, 3)) return 1;
      }
      return 0;
    };

    const tufts = (() => {
      const P = [], N2 = [], I = [];
      for (const b of paving) {
        const [x, , z] = b.c;
        if (Math.hypot(x, z) < 2.0 || rnd() > 0.36) continue;
        const cx = x + sideBend(z, x) + (rnd() < 0.5 ? -1 : 1) * (b.half[0] + 0.012), cz = z + (rnd() < 0.5 ? -1 : 1) * (b.half[2] + 0.012) + flagBend(x, z);
        const big = 0.55 + rnd() * rnd() * 1.2;
        if (Math.hypot(cx - 2.3, cz - 0.55) < 0.75 || Math.hypot(cx - 3.12, cz + 0.3) < 0.7) continue;
        for (let j = 0, m = 2 + Math.floor(rnd() * rnd() * rnd() * 46 * big); j < m; j++) {
          const a = rnd() * TAU, lean = 0.3 + rnd() * 0.9, spread = rnd() * rnd() * 0.09 * big;
          const h = (0.035 + rnd() * 0.085) * big, w = 0.0055 + rnd() * 0.005;
          const bx = cx + Math.cos(a) * spread, bz = cz + Math.sin(a) * spread;
          const dx = Math.cos(a), dz = Math.sin(a);
          const base = P.length / 3;
          for (let k = 0; k <= 3; k++) {
            const t = k / 3, out = h * lean * t * t, y = h * (1.25 * t - 0.55 * lean * t * t), ww = w * (1 - 0.76 * t);
            P.push(bx + dx * out - dz * ww, y - 0.004, bz + dz * out + dx * ww, bx + dx * out + dz * ww, y - 0.004, bz + dz * out - dx * ww);
            N2.push(dx, 0.6, dz, dx, 0.6, dz);
          }
          for (let k = 0; k < 3; k++) { const o = base + k * 2; I.push(o, o + 1, o + 3, o, o + 3, o + 2); }
        }
      }
      return mesh(P, N2, I);
    })();
    return { paving, stones, chips, dais, plinth, rubble: rubble.slice(0, RUBBLE), grows, tufts };
  }

  const LAKE_Y = -13.0;

  const ICE_AT = '20.0, 95.0';
  const VISTA_COMMON = `
uniform vec3 uMoonVis;
uniform float uLakeY;
vec3 mistTone(vec3 rd){
  float c = max(dot(normalize(uMoonVis.xz), normalize(rd.xz + vec2(1e-5))), 0.0);
  return vec3(0.0085, 0.021, 0.048) + vec3(0.007, 0.012, 0.022) * pow(c, 6.0) + vec3(0.028, 0.042, 0.072) * pow(c, 90.0);
}
vec4 streakCloud(vec3 rd, float phase){
  if (rd.y < 0.012) return vec4(0.0);
  vec2 q = rd.xz / (rd.y + 0.05) * 8.6 + vec2(${ICE_AT}) + 0.3 * vec2(cos(phase), sin(phase));
  float patch_ = noiseT(vec3(q / 118.0, 0.15)).b * 0.6 + noiseT(vec3(q.yx / 43.0, 0.55)).b * 0.4;
  float cover = smoothstep(0.4, 0.66, patch_) * smoothstep(0.012, 0.09, rd.y);
  if (cover <= 0.004) return vec4(0.0);
  float drawn = mix(0.2, 1.0, smoothstep(0.42, 0.63, noiseT(vec3(q / 53.0, 0.83)).b));
  vec2 x = q + curlT(vec3(q / 11.0, 0.7)).xy * 0.5 + curlT(vec3(q / 3.1, 0.95)).xy * 0.13;
  float sum = 0.0, wsum = 0.0, veil = 0.0, fib = 0.0, fsum = 0.0, jit = ign(gl_FragCoord.xy);
  const int N = 18;
  for (int i = 0; i < N; i++){
    float f = (float(i) + jit) / float(N), w = exp(-f * 2.6), wf = 1.0 - f;
    vec4 n = noiseT(vec3(x / 3.1, 0.31));
    sum += smoothstep(0.5, 0.78, n.g * 0.6 + noiseT(vec3(x / 0.83, 0.77)).g * 0.4 + (noiseT(vec3(x / 14.0, 0.62)).b - 0.5) * 0.7) * w;
    veil += n.b * w; wsum += w;
    fib += (noiseT(vec3(x / 0.36, 0.53)).g - 0.45) * wf; fsum += wf;
    vec2 bend = curlT(vec3(x / 61.0, 0.4)).xy * 0.95 + curlT(vec3(x / 13.0, 0.1)).xy * 0.5;
    x += normalize(vec2(0.86, 0.5) + bend + vec2(-0.5, 0.86) * f * f * 0.9) * mix(0.22, 1.02, f) * drawn * (i == 0 ? 2.0 * jit : 1.0);
  }
  float d = sum / wsum * 1.6 + smoothstep(0.42, 0.72, veil / wsum) * 0.34;
  d *= clamp(1.0 + fib / fsum * mix(2.6, 4.4, drawn), 0.5, 1.6) * cover;
  float a = 1.0 - exp(-d * 0.5 * min(1.0 / max(rd.y, 0.12), 4.0));
  float mu = max(dot(rd, uMoonVis), 0.0);
  a *= 1.0 - 0.55 * smoothstep(0.9975, 0.9996, mu);
  vec3 col = vec3(0.012, 0.019, 0.039) + uWSunColor * (0.008 + 0.022 * pow(mu, 5.0) + 0.05 * pow(mu, 28.0) + 0.12 * pow(mu, 90.0));
  return vec4(col, a * 0.94);
}
float gFarRow = 0.0;
float mistAmount(vec3 ro, vec3 p, float phase){
  float len = length(p - ro), top = uLakeY + 5.0;
  float inside = ro.y > top ? (p.y < top ? len * (top - p.y) / max(ro.y - p.y, 1e-3) : 0.0) : len;
  vec2 q = p.xz * vec2(0.012, 0.017);
  float bank = smoothstep(0.45, 0.8, vnoise2(q + 0.08 * vec2(cos(phase), sin(phase))) * 0.68 + 0.32 * vnoise2(q * 3.1 - 0.14 * vec2(sin(phase), cos(phase)) + 7.0));
  bank = mix(bank, 0.2, smoothstep(5.0, 16.0, gFarRow));
  return 1.0 - exp(-min(inside, 420.0) * (0.0005 + 0.008 * bank));
}
vec3 farAir(vec3 col, vec3 ro, vec3 p, float phase){
  vec3 d = p - ro; float len = length(d); vec3 rd = d / len;
  col = mix(col, fxSkyBase(normalize(vec3(rd.x, 0.025, rd.z))) * 0.9, 1.0 - exp(-max(len - 30.0, 0.0) / 1900.0));
  return mix(col, mistTone(rd), mistAmount(ro, p, phase));
}`;

  const VISTA_FS = `
#include <sky>
uniform float uTime;
${VISTA_COMMON}
const vec2 VO = vec2(0.0, 6.6);
const vec3 RIDGE_R = vec3(240.0, 430.0, 900.0);
float headland(int k, float b){
  if (k == 0) return 19.0 * smoothstep(-0.215, -0.38, b) * (0.72 + 0.56 * vnoise2(vec2(b * 23.0, 3.0))) + 3.0 * smoothstep(-0.215, -0.25, b);
  if (k == 1) return 23.0 * smoothstep(-0.115, 0.09, b) * (0.7 + 0.6 * vnoise2(vec2(b * 17.0, 9.0))) + 3.0 * smoothstep(-0.12, -0.085, b);
  return 9.0 + 24.0 * vnoise2(vec2(b * 6.0, 1.0)) + 7.0 * vnoise2(vec2(b * 31.0, 5.0));
}
vec2 headlandWoods(int k, float s, float y, float base, float soft){
  float cell = k == 0 ? 3.6 : k == 1 ? 3.9 : 4.6, sd = float(k) * 7.0 + 3.0;
  float amp = (k == 0 ? 1.0 : k == 1 ? 0.8 : 0.52) * smoothstep(0.3, 3.0, base);
  if (y > base + amp * cell * 5.0) return vec2(0.0);
  float mass = base + amp * cell * (0.1 + 0.45 * vnoise2(vec2(s * 0.35, sd + 2.0)) + 0.3 * vnoise2(vec2(s * 1.3, sd + 5.0)));
  vec2 w = vec2(smoothstep(-soft, soft, mass - y), 0.0);
  w.y = w.x * smoothstep(1.4, 0.0, mass - y) * 0.5;
  float stand = 0.45 + 1.0 * vnoise2(vec2(s * 0.031, sd));
  float rag = (vnoise2(vec2(s * 2.4, y * 3.1)) - 0.5) * 0.6 + (vnoise2(vec2(s * 6.5, y * 8.0)) - 0.5) * 0.25;
  for (int layer = 0; layer < 2; layer++){
    float c = layer == 0 ? cell : cell * 0.53, shift = layer == 0 ? 0.0 : 1.7;
    float i = floor((s + shift) / c);
    for (int j = -1; j <= 1; j++){
      float n = i + float(j);
      vec3 r = hashI3(ivec3(int(n) + 4096, int(sd) + layer, 31));
      if (r.z < 0.12) continue;
      float H = amp * c * (1.1 + 2.3 * r.y * r.y) * (layer == 0 ? stand : 1.0);
      float h = y - mass + amp * c * 0.3, f = h / H;
      if (f > 1.0 || f < 0.0) continue;
      float sx = s + shift - (n + 0.15 + 0.7 * r.x) * c - (r.z - 0.56) * 0.09 * h;
      float dx = abs(sx), reach = c * 0.4 * pow(1.0 - f, 0.8);
      if (dx > reach * 2.0 + 0.6) continue;
      float at = h / max(0.13 * H, 0.45) + r.z * 7.0 + dx / c * 1.1 + step(0.0, sx) * 0.47;
      float tier = fract(at), own = fract(sin(floor(at) * 12.9898 + n * 78.233 + step(0.0, sx) * 37.7) * 43758.5453);
      float wide = reach * (0.45 + 0.85 * (1.0 - tier)) * (0.62 + 0.76 * own) + 0.1 * (1.0 - f) + rag * min(1.0, 3.0 * (1.0 - f));
      float inside = smoothstep(-soft, soft, wide - dx);
      if (inside > w.x) w = vec2(inside, 0.8 * smoothstep(0.6, 0.95, tier) + 0.5 * smoothstep(0.75, 1.0, f));
    }
  }
  float below = mass - y;
  if (below > 0.0){
    float rowH = amp * cell * 0.42 + 0.25, tw = cell * 0.46;
    int q = int(floor(below / rowH));
    for (int k2 = 1; k2 >= -1; k2--){
      int row = q + k2;
      if (row < 0) continue;
      float n = floor(s / tw + float(row) * 0.37), best = -1.0;
      for (int j = -1; j <= 1; j++){
        vec3 r = hashI3(ivec3(int(n) + j + 4096, row + int(sd) * 64, 57));
        float sx = (n + float(j) + 0.5 + (r.x - 0.5) * 0.8 - float(row) * 0.37) * tw;
        float drop = mass - (float(row) - 0.45 * r.y) * rowH - y;
        if (drop < 0.0 || drop > rowH * 2.4) continue;
        float d = (s - sx) / (drop * (0.3 + 0.2 * r.z) + soft + 0.1);
        if (abs(d) < 1.0){
          float side = k == 0 ? smoothstep(-0.3, 0.3, d) : k == 1 ? smoothstep(0.3, -0.3, d) : 0.5;
          best = max(best, (1.0 - smoothstep(0.0, rowH * 1.2, drop)) * (0.35 + 0.65 * side) * (0.4 + r.z));
        }
      }
      if (best >= 0.0){ w.y = max(w.y, 0.6 * best * smoothstep(0.0, rowH, below)); break; }
    }
  }
  return w;
}
float woodsCrest(int k, float s, float base){
  float cell = k == 0 ? 3.6 : k == 1 ? 3.9 : 4.6, sd = float(k) * 7.0 + 3.0;
  float amp = (k == 0 ? 1.0 : k == 1 ? 0.8 : 0.52) * smoothstep(0.3, 3.0, base);
  return base + amp * cell * (0.45 + 2.2 * vnoise2(vec2(s * 0.3, sd + 2.0)) * vnoise2(vec2(s * 0.031, sd)) + 0.6 * vnoise2(vec2(s * 1.1, sd + 5.0)));
}
vec3 crossRidge(vec3 ro, vec3 rd, int k){
  float R = k == 0 ? RIDGE_R.x : k == 1 ? RIDGE_R.y : RIDGE_R.z;
  vec2 q = ro.xz - VO;
  float a = dot(rd.xz, rd.xz), b = dot(q, rd.xz), c = dot(q, q) - R * R, h = b * b - a * c;
  if (h < 0.0) return vec3(-1.0);
  float t = (-b + sqrt(h)) / a;
  vec2 p = q + rd.xz * t;
  float bear = atan(p.x, -p.y), base = headland(k, bear);
  if (abs(bear) > 1.25 || base < 0.05) return vec3(-1.0);
  return vec3(t, base, bear * R);
}
vec3 woodsTone(int k, float yw, float lit, float s, vec3 rd){
  float clump = vnoise2(vec2(s * 0.3, yw * 0.22) + float(k) * 11.0);
  float fine = vnoise2(vec2(s * 0.9, yw * 1.05) + 5.0);
  vec3 col = mix(vec3(0.0014, 0.0042, 0.0058), vec3(0.0052, 0.0128, 0.0125), smoothstep(0.34, 0.72, clump)) * (0.55 + 0.9 * fine);
  float m = max(dot(normalize(rd.xz), normalize(uMoonVis.xz)), 0.0);
  col += vec3(0.008, 0.015, 0.027) * lit * (0.3 + 1.2 * pow(m, 40.0));
  return col;
}
const float WF_R = 330.0;
const float WF_B = -0.214;
float rockTop(float s){
  float a = abs(s) * (s < 0.0 ? 1.1 : 0.85);
  if (a > 17.0) return -4.0;
  float h = 7.0 * pow(smoothstep(16.5, 6.0, a), 0.45);
  h = max(h, 9.5 * smoothstep(7.0, 3.0, abs(s + 4.5)));
  float step4 = vnoise2(vec2(s * 0.45, 7.0)) * 4.0;
  h += (vnoise2(vec2(s * 0.23, 3.0)) - 0.5) * 3.2 + (floor(step4) + smoothstep(0.7, 1.0, fract(step4)) - 2.0) * 0.9
       + (vnoise2(vec2(s * 1.9, 5.0)) - 0.5) * 1.1;
  return h * smoothstep(17.0, 13.0, a) - 1.0 * smoothstep(14.0, 17.0, a);
}
float firsCover(float s, float yw, float soft){
  float cov = 0.0;
  const vec3 F[16] = vec3[16](vec3(-9.4, 4.6, 6.2), vec3(-11.6, 3.0, 4.6), vec3(-7.6, 6.0, 4.8), vec3(-14.2, 1.4, 3.2),
                              vec3(11.4, 3.4, 4.2), vec3(-5.6, 7.6, 5.2), vec3(-0.4, 6.0, 5.6), vec3(1.6, 6.2, 3.6),
                              vec3(6.6, 5.0, 4.6), vec3(-3.2, 8.2, 4.4), vec3(-4.6, 8.4, 3.2), vec3(3.9, 5.6, 5.0),
                              vec3(-1.8, 7.2, 3.8), vec3(8.8, 4.0, 3.6), vec3(-12.9, 2.6, 3.0), vec3(13.4, 2.2, 2.8));
  for (int i = 0; i < 16; i++){
    float x = s - F[i].x, f = (yw - F[i].y) / F[i].z;
    if (f < -0.2 || f > 1.0) continue;
    float w = F[i].z * 0.22 * (1.0 - f) * (0.6 + 0.75 * fract(f * 5.5 - abs(x) * 0.45 + float(i) * 0.37)) + 0.08;
    cov = max(cov, smoothstep(-soft, soft, w - abs(x)));
  }
  return cov;
}
vec4 rockShade(float s, float yw, float soft){
  float top = rockTop(s);
  float cov = smoothstep(-soft, soft, top - yw);
  float fir = firsCover(s, yw, soft);
  if (cov <= 0.0 && fir <= 0.0) return vec4(0.0);
  float fall = max(13.0 - yw, 0.0);
  float sb = s + 0.6 * (vnoise2(vec2(s * 0.45, yw * 0.35)) - 0.5) + 0.25 * (vnoise2(vec2(s * 1.3, yw * 1.1 + 4.0)) - 0.5);
  const float SLOPE[7] = float[7](-0.9, -0.42, -0.02, 0.36, 0.75, 1.2, 1.8);
  float idx = 0.0;
  for (int j = 0; j < 7; j++){
    float fj = float(j);
    float jag = (vnoise2(vec2(yw * 0.2, fj * 3.7)) - 0.5) * 2.2 + (vnoise2(vec2(yw * 0.8, fj * 5.3 + 2.0)) - 0.5) * 0.6;
    idx += smoothstep(-soft, soft, sb - (-5.0 + SLOPE[j] * fall + jag * smoothstep(0.0, 4.0, fall)));
  }
  float lit = 1.0 - abs(mod(idx + 1.0, 2.0) - 1.0);
  lit = smoothstep(0.2, 0.8, saturate(lit + (vnoise2(vec2((sb + 5.0) * 0.55 + fall * 0.4, fall * 0.12)) - 0.5) * 0.5));
  lit *= smoothstep(-9.0, -5.5, sb + 0.35 * fall) * (0.45 + 0.55 * smoothstep(10.0, -2.0, s));
  vec2 tip = vec2(s * 0.8 + yw * 0.6, yw * 0.8 - s * 0.6) + 1.6 * vec2(vnoise2(vec2(s, yw) * 0.21), vnoise2(vec2(s, yw) * 0.21 + 5.0));
  float strata = vnoise2(tip * vec2(0.25, 0.9));
  float cleft = smoothstep(0.26, 0.4, vnoise2(vec2(s * 0.95 + yw * 0.2 + 2.6 * vnoise2(vec2(s, yw) * 0.3), yw * 0.3 + 9.0)));
  float crack = vnoise2(vec2(s * 1.7 + 0.45 * yw + 1.3 * vnoise2(vec2(s * 0.4, yw * 0.3)), yw * 0.28));
  float blocks = vnoise2(vec2(s * 0.8 + 3.0 * vnoise2(vec2(s, yw) * 0.4), yw * 1.3));
  lit = mix(lit, smoothstep(0.3, 0.7, blocks), 0.55);
  vec3 col = mix(vec3(0.0045, 0.009, 0.019), vec3(0.024, 0.04, 0.074), lit) * (0.82 + 0.36 * strata) * (0.75 + 0.25 * cleft) * (0.72 + 0.56 * crack);
  float ledge = smoothstep(0.6, 0.74, vnoise2(vec2(s * 0.3 + 3.0, (yw + s * 0.22) * 0.75))) * smoothstep(0.35, 0.6, vnoise2(vec2(s * 1.1, yw * 1.1)));
  col += vec3(0.016, 0.028, 0.05) * ledge * (0.35 + 0.65 * lit);
  col *= 1.0 - 0.45 * smoothstep(0.62, 0.72, vnoise2(vec2(s * 0.9, yw * 0.9 + 11.0))) * smoothstep(0.4, 0.6, vnoise2(vec2(s * 0.22, yw * 0.22 + 2.0)));
  col += vec3(0.01, 0.019, 0.036) * smoothstep(1.3, 0.0, top - yw) * smoothstep(0.5, -2.0, s + 4.0);
  col *= 0.55 + 0.45 * smoothstep(0.3, 2.2, yw);
  vec3 tree = vec3(0.0022, 0.0062, 0.0075) + vec3(0.008, 0.015, 0.03) * lit * 0.25;
  col = mix(col, tree, fir);
  col = mix(col, vec3(0.021, 0.032, 0.062), 0.2 + 0.45 * smoothstep(7.0, 0.0, yw + 5.0 * (vnoise2(vec2(s * 0.17, yw * 0.3 + 1.0)) - 0.5)));
  return vec4(col, max(cov, fir));
}
vec2 crossRock(vec3 ro, vec3 rd){
  vec2 q = ro.xz - VO;
  float a = dot(rd.xz, rd.xz), b = dot(q, rd.xz), c = dot(q, q) - WF_R * WF_R, h = b * b - a * c;
  if (h < 0.0) return vec2(-1.0);
  float t = (-b + sqrt(h)) / a;
  vec2 p = q + rd.xz * t;
  float bear = atan(p.x, -p.y);
  if (t <= 0.0 || abs(bear - WF_B) > 0.22) return vec2(-1.0);
  return vec2(t, (bear - WF_B) * WF_R);
}
const vec4 PEAKS[5] = vec4[5](vec4(-0.54, 0.062, 0.34, 0.44), vec4(-0.43, 0.048, 0.42, 0.3), vec4(-0.214, 0.074, 0.6, 0.74),
                              vec4(-0.158, 0.05, 0.34, 0.5), vec4(-0.262, 0.052, 0.52, 0.36));
const float PEAK_HAZE[5] = float[5](0.12, 0.1, 0.08, 0.0, 0.0);
float rotNoise(vec2 x, float k){
  float c = cos(k), s = sin(k);
  return vnoise2(vec2(c * x.x - s * x.y + k * 7.3, s * x.x + c * x.y + k * 3.1));
}
float flank(float b, int k){
  vec4 p = PEAKS[k];
  float h = p.y - (b < p.x ? p.z * (p.x - b) : p.w * (b - p.x));
  float broken = smoothstep(0.0, 0.018, abs(b - p.x)), fk = float(k);
  return h + (vnoise2(vec2(b * 47.0, 2.0 + fk)) - 0.5) * 0.01 * broken
           + (vnoise2(vec2(b * 141.0, 4.0 + fk)) - 0.5) * 0.005 * (0.3 + 0.7 * broken)
           + (vnoise2(vec2(b * 430.0, 6.0 + fk)) - 0.5) * 0.0018;
}
vec3 peakFace(float b, float e, float aa, int k, float h){
  vec4 p = PEAKS[k];
  float fk = float(k), fall = max(p.y - e, 0.0), x = b - p.x;
  float zz = (vnoise2(vec2(fall * 260.0, 1.7 + fk)) - 0.5) * 0.007
           + (vnoise2(vec2(fall * 85.0, 3.1 + fk)) - 0.5) * 0.02 * smoothstep(0.0, 0.012, fall);
  float a0 = x - 0.1 * fall - zz;
  float a1 = x + 0.8 * fall + zz * 1.3;
  float a2 = x - 0.9 * fall - zz * 0.7;
  float w = max(aa, 0.0004);
  float lit = 1.0 - smoothstep(-w, w, a0);
  lit = mix(lit, 0.18, 1.0 - smoothstep(-w, w, a1));
  lit = mix(lit, 0.62, smoothstep(-w, w, a2));
  float u = x + (a0 < 0.0 ? 0.55 : -0.55) * fall + zz * 0.5 + (vnoise2(vec2(x * 95.0, fall * 150.0 + fk)) - 0.5) * 0.007;
  float n1 = 1.0 - abs(2.0 * vnoise2(vec2(u * 170.0 + fk * 9.0, fall * 38.0)) - 1.0);
  float n2 = 1.0 - abs(2.0 * vnoise2(vec2(u * 390.0, fall * 95.0 + 7.0)) - 1.0);
  float rib = 0.68 * n1 * n1 + 0.32 * n2 * n2;
  lit = saturate(lit + 0.42 * (rib - 0.5));
  float grain = vnoise2(vec2(b * 900.0, e * 1100.0)) - 0.5;
  float reach = 0.017 + 0.016 * vnoise2(vec2(x * 110.0, 2.6 + fk)) + 0.022 * smoothstep(0.55, 0.15, rib);
  float snow = smoothstep(reach + 0.004, reach - 0.004, fall + 0.006 * grain);
  float cliff = smoothstep(0.58, 0.8, vnoise2(vec2(u * 300.0 + 3.0, e * 420.0))) * smoothstep(0.003, 0.012, fall) * smoothstep(0.35, 0.7, rib);
  snow *= 1.0 - 0.85 * cliff;
  vec3 rock = mix(vec3(0.004, 0.008, 0.022), vec3(0.028, 0.04, 0.075), lit);
  vec3 ice = mix(vec3(0.018, 0.036, 0.09), vec3(0.17, 0.24, 0.38), lit);
  vec3 col = mix(rock, ice, snow) * (0.92 + 0.16 * grain);
  col += vec3(0.03, 0.042, 0.065) * snow * smoothstep(0.0022, 0.0, max(h - e, 0.0)) * smoothstep(0.006, -0.02, x);
  return col + vec3(0.028, 0.038, 0.06) * snow * smoothstep(1.6 * w, 0.0, abs(a0)) * smoothstep(0.003, 0.012, fall);
}
vec4 mountain(vec3 rd, float aa){
  return vec4(0.0);
  float b = atan(rd.x, -rd.z), e = rd.y;
  if (b < -0.42 || b > 0.02 || e > 0.085 || e < -0.012 || rd.z > 0.0) return vec4(0.0);
  vec3 air = fxSkyBase(normalize(vec3(rd.x, 0.028, rd.z))), acc = vec3(0.0);
  float cov = 0.0, low = 0.3 * smoothstep(0.05, 0.004, e);
  for (int k = 2; k < 5; k++){
    if (e > PEAKS[k].y + 0.01) continue;
    float h = flank(b, k), c = smoothstep(h + aa, h - aa, e);
    if (c <= 0.0) continue;
    vec3 col = mix(peakFace(b, e, aa, k, h), air, min(0.38 + 0.32 * smoothstep(0.056, 0.014, e) + PEAK_HAZE[k] + low, 0.92));
    acc = acc * (1.0 - c) + col * c;
    cov = cov * (1.0 - c) + c;
  }
  if (cov <= 0.0) return vec4(0.0);
  float bank = smoothstep(0.022, 0.001, e + 0.01 * (rotNoise(vec2(b * 22.0, e * 60.0), 2.5) - 0.5) + 0.004 * (rotNoise(vec2(b * 80.0, e * 260.0), 1.5) - 0.5));
  return vec4(mix(acc / cov, mistTone(rd) * 1.6, bank * 0.75), cov);
}

vec3 moonSoften(vec3 rd, float px){
  float radius = 0.019 * uWSkyD.z;
  if (dot(rd, uWSunDir) < cos(radius * 1.2)) return vec3(0.0);
  vec3 r = normalize(cross(uWSunDir, vec3(0.0, 1.0, 0.0))), u = cross(r, uWSunDir);
  vec2 q = vec2(dot(rd, r), dot(rd, u)) / radius;
  float d = length(q), aa = max(px / radius, 0.015);
  float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
  if (inside <= 0.0) return vec3(0.0);
  vec3 n = vec3(q / max(d, 1.0), sqrt(max(1.0 - min(d, 1.0) * min(d, 1.0), 0.0)));
  float ph = uWSkyE.w;
  vec3 L = normalize(vec3(sin(ph), 0.22 * sin(ph) + 0.05, cos(ph)));
  float day = smoothstep(-0.04, 0.2, dot(n, L));
  vec3 surf = _moon(q / max(d, 1.0), min(d, 1.0), aa);
  vec3 moonCol = mix(uWSunColor, vec3(luma(uWSunColor)), 0.65) * 0.95 * uWSkyA.x;
  return moonCol * inside * (mix(vec3(0.0168, 0.0175, 0.019), surf * 0.55, day) - surf);
}

vec3 brightStars(vec3 rd, float px){
  if (rd.y < 0.06) return vec3(0.0);
  vec3 p = rd * 46.0;
  ivec3 c = ivec3(floor(p));
  vec3 h = hashI3(c + ivec3(91, 17, 53));
  if (h.x > 0.16) return vec3(0.0);
  vec3 h2 = hashI3(c + ivec3(5, 131, 7));
  vec3 at = normalize((vec3(c) + 0.2 + 0.6 * h2) / 46.0);
  float ang = length(rd - at);
  float mag = 0.25 + 3.0 * pow(h.y, 4.0);
  float size = max(px * 0.62, 0.00055 + 0.0005 * pow(h.y, 3.0));
  float core = exp(-sq(ang / size));
  vec3 tint = h.z < 0.45 ? vec3(0.66, 0.79, 1.0) : h.z < 0.78 ? vec3(1.0, 0.97, 0.92) : vec3(1.0, 0.76, 0.5);
  float tw = 1.0 + 0.22 * sin(uTime * (TAU / 8.0) * (9.0 + floor(h2.y * 8.0)) + h2.z * 40.0);
  return tint * core * mag * tw * 0.045 * smoothstep(0.06, 0.2, rd.y) * smoothstep(0.985, 0.95, dot(rd, uWSunDir));
}

vec2 ripples(vec2 p, float phase, vec2 fp, out float lost){
  vec2 s = vec2(0.0); lost = 0.0;
  const vec2 W[3] = vec2[3](vec2(11.0, 0.015), vec2(3.6, 0.03), vec2(1.15, 0.032));
  for (int i = 0; i < 3; i++){
    float L = W[i].x;
    float keep = 1.0 - smoothstep(L * 0.22, L * 0.7, max(fp.x, fp.y * 0.8));
    lost += W[i].y * W[i].y * (1.0 - keep * keep) * 1.6;
    if (keep <= 0.0) continue;
    float fi = float(i);
    float an = i == 0 ? 0.12 : i == 1 ? -0.66 : 0.23;
    vec2 pr = mat2(cos(an), sin(an), -sin(an), cos(an)) * p + (i == 0 ? 6.0 : 1.6) * (vec2(vnoise2(p * 0.09 + fi), vnoise2(p * 0.09 + 7.0)) - 0.5);
    vec3 q = vec3(pr / L * (i == 0 ? vec2(5.0, 0.65) : vec2(0.92, 1.18)) + fi * 17.3, fi * 5.0) + 0.55 * vec3(0.0, cos(phase + fi), sin(phase + fi));
    float c = vnoise(q);
    s += vec2(vnoise(q + vec3(0.16, 0.0, 0.0)) - c, vnoise(q + vec3(0.0, 0.16, 0.0)) - c) * (W[i].y / 0.085) * keep;
  }
  return s;
}
vec3 lakeColor(vec3 ro, vec3 rd, float t, float pa, float phase){
  vec3 p = ro + rd * t;
  vec2 fp = vec2(t * pa, t * pa / max(-rd.y, 0.012));
  float lost;
  vec2 s = ripples(p.xz, phase, fp, lost);
  vec2 cq = p.xz * vec2(0.062, 0.013) + 2.6 * (vec2(vnoise2(p.xz * 0.018 + 4.0), vnoise2(p.xz * 0.018 + 9.0)) - 0.5) + 0.25 * vec2(cos(phase), sin(phase));
  float wind = mix(smoothstep(0.34, 0.68, vnoise2(cq + 3.0) * 0.68 + vnoise2(cq * 2.7 + 11.0) * 0.32), 0.5, smoothstep(6.0, 20.0, fp.y));
  float calm = 1.0 - wind;
  s *= 0.18 + 1.4 * wind;
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
  vec3 r = reflect(rd, n);
  r.y = abs(r.y + 0.009 * (vnoise2(p.xz * vec2(0.9, 0.05) + vec2(0.0, 0.4 * sin(phase))) - 0.5) * smoothstep(20.0, 70.0, t) * (1.0 - smoothstep(3.0, 9.0, fp.y))) + 0.0015;
  vec3 sky = fxSkyBase(r);
  vec4 cl = streakCloud(r, phase);
  sky = mix(sky, cl.rgb, cl.a * 0.35);
  vec4 far = vec4(0.0);
  for (int k = 0; k < 5; k++) far += 0.2 * _ridges(vec3(r.x, max(r.y + (float(k) - 2.0) * 0.013, 0.0008), r.z));
  sky = sky * (1.0 - far.a) + far.rgb;
  vec4 mt = mountain(vec3(r.x, max(r.y + 0.004 * (vnoise2(p.xz * vec2(0.5, 0.09) + vec2(0.0, 0.3 * sin(phase))) - 0.5), 0.0005), r.z), 0.0015 + sqrt(lost) * 0.02);
  sky = mix(sky, mt.rgb, mt.a);
  float rad = length(p.xz - VO);
  for (int k = 2; k >= 0; k--){
    if ((k == 0 ? RIDGE_R.x : k == 1 ? RIDGE_R.y : RIDGE_R.z) < rad) continue;
    vec3 c = crossRidge(p, r, k);
    if (c.x < 0.0) continue;
    float yw = r.y * c.x, crest = woodsCrest(k, c.z, c.y);
    float blur = 1.2 + 0.2 * sqrt(lost) * c.x;
    float cov = smoothstep(-blur, blur, crest - yw);
    if (cov > 0.0) sky = mix(sky, farAir(woodsTone(k, yw, smoothstep(3.0, 0.0, crest - yw), c.z, rd), p, p + r * c.x, phase), cov);
  }
  vec2 rr = crossRock(p, r);
  if (rr.x > 0.0){
    float yw = r.y * rr.x, blur = 0.8 + 0.2 * sqrt(lost) * rr.x;
    vec4 rock = rockShade(rr.y, yw, blur);
    if (rock.a > 0.0) sky = mix(sky, rock.rgb, rock.a);
  }
  float F = 0.02 + 0.98 * pow(1.0 - saturate(dot(n, -rd)), 5.0);
  vec3 col = mix(vec3(0.0011, 0.0045, 0.0095), sky * 0.82, F);
  vec3 h = normalize(uMoonVis - rd);
  vec2 need = -h.xz / max(h.y, 0.05) - s;
  float sig2 = 0.0017 + lost * 0.55 + 0.0014 * calm * 0.2;
  float D = exp(-dot(need, need) / (2.0 * sig2)) / (6.2832 * sig2);
  float Fm = 0.02 + 0.98 * pow(1.0 - saturate(dot(h, -rd)), 5.0);
  vec2 vp = p.xz - VO; float range = max(length(vp), 20.0);
  vec2 gp = vec2(atan(vp.x, -vp.y), -(ro.y - uLakeY) / range) / max(pa, 2e-4);
  gp.x += 6.0 * (vnoise2(vec2(gp.y * 0.21, 3.0)) - 0.5);
  float spark = 0.0;
  for (int k = 0; k < 4; k++){
    vec2 cell = k == 0 ? vec2(17.0, 2.2) : k == 1 ? vec2(11.0, 1.7) : k == 2 ? vec2(7.0, 1.35) : vec2(4.0, 1.1);
    vec2 g = gp / cell + vec2(float(k) * 17.3, float(k) * 5.1);
    vec3 h3 = hashI3(ivec3(ivec2(floor(g)) + 4000, 3 + k));
    vec2 o = (fract(g) - 0.5) * cell - (h3.xy - 0.5) * cell * vec2(0.5, 0.4);
    float len = 1.0 + cell.x * 0.18 * h3.z;
    float fleck = exp(-sq(o.x / len) - sq(o.y / 0.55));
    float amp = sq(fract(h3.x * 7.31)) * fract(h3.y * 5.77 + 0.3);
    float tw = sq(0.5 + 0.5 * sin(uTime * (TAU / 8.0) * (4.0 + floor(h3.x * 7.0)) + h3.y * 47.0));
    spark += fleck * amp * tw * (k == 0 ? 3.6 : k == 1 ? 3.0 : k == 2 ? 2.6 : 2.0);
  }
  spark *= 0.35 + 1.3 * smoothstep(0.3, 0.75, vnoise2(gp * vec2(0.035, 0.11) + 8.0));
  vec3 moonTint = mix(uWSunColor, vec3(luma(uWSunColor)), 0.55);
  col += moonTint * min(D * Fm * 0.0105, 0.85) * (0.24 + 1.45 * spark) * (1.0 - 0.3 * calm);
  return col;
}
vec3 fxEnvironment(vec3 ro, vec3 rd, out float dist){
  dist = -1.0;
  float phase = uTime * (TAU / 8.0);
  float pa = max(length(fwidth(rd)), 3e-4);
  if (rd.y < -0.135) return vec3(0.0);
  float tWater = rd.y < -0.0004 ? (uLakeY - ro.y) / rd.y : 1e9;
  float vis = 1.0, hit = -1.0;
  vec3 acc = vec3(0.0);
  vec2 rk = crossRock(ro, rd);
  float drop = ro.y - uLakeY;
  for (int j = 0; j < 4; j++){
    if (vis < 0.01) break;
    if (j == 1){
      if (rk.x <= 0.0 || rk.x >= tWater) continue;
      float yw = ro.y + rd.y * rk.x - uLakeY, soft = rk.x * pa * 0.7 + 0.04;
      vec3 p = ro + rd * rk.x;
      vec4 rock = rockShade(rk.y, yw, soft);
      gFarRow = rk.x * pa / max(drop / rk.x, 0.012);
      if (rock.a > 0.0){
        acc += vis * rock.a * farAir(rock.rgb, ro, p, phase);
        vis *= 1.0 - rock.a;
        if (rock.a > 0.5 && hit < 0.0) hit = rk.x;
      }
      gFarRow = 0.0;
      continue;
    }
    int k = j == 0 ? 0 : j - 1;
    vec3 c = crossRidge(ro, rd, k);
    if (c.x < 0.0 || c.x > tWater) continue;
    float yw = ro.y + rd.y * c.x - uLakeY;
    vec2 w = headlandWoods(k, c.z, yw, c.y, c.x * pa * 0.8 + 0.05);
    float cov = w.x;
    if (cov <= 0.0) continue;
    vec3 p = ro + rd * c.x;
    gFarRow = c.x * pa / max(drop / c.x, 0.012);
    acc += vis * cov * farAir(woodsTone(k, yw, w.y, c.z, rd), ro, p, phase);
    gFarRow = 0.0;
    vis *= 1.0 - cov;
    if (cov > 0.5 && hit < 0.0) hit = c.x;
  }
  if (vis >= 0.01){
    float lake = 0.0;
    vec3 wp = ro + rd * tWater;
    if (tWater < 1500.0){
      vec2 o = wp.xz - VO;
      lake = (1.0 - smoothstep(0.72, 0.98, abs(atan(o.x, -o.y) + 0.19))) * (1.0 - smoothstep(1100.0, 1500.0, tWater)) * step(30.0, length(o));
    }
    vec3 back = vec3(0.0);
    if (lake > 0.0){
      vec3 water = lakeColor(ro, rd, tWater, pa, phase);
      gFarRow = tWater * pa / max(-rd.y, 0.012);
      back = mix(water, farAir(water, ro, wp, phase), 0.7) * lake;
      gFarRow = 0.0;
    }
    if (lake < 1.0){
      vec3 sky = fxSky(rd) + moonSoften(rd, pa) + brightStars(rd, pa) * (1.0 - _ridges(rd).a);
      vec4 cl = streakCloud(rd, phase);
      if (cl.a > 0.0) sky = mix(sky, cl.rgb, cl.a * (1.0 - _ridges(rd).a));
      vec4 mt = mountain(rd, pa * 1.5);
      sky = mix(sky, mt.rgb, mt.a);
      if (rd.y < 0.012 && rd.y > -0.2) sky = mix(sky, mistTone(rd), 0.55 * smoothstep(0.012, -0.004, rd.y));
      back += sky * (1.0 - lake);
    }
    acc += vis * back;
    if (hit < 0.0 && lake > 0.5) hit = tWater;
  }
  dist = hit;
  return acc;
}`;

  const WOOD_VS = `
#include <common>
#include <camera>
#include <noise>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
out vec3 vWorld; out vec3 vN; out vec3 vCoord; flat out vec4 vInfo; out float vCap; out vec2 vWood; out vec3 vBark;
out vec2 vCut;
out float vAcross;
void main(){
  vec3 axis = aB.xyz - aA.xyz;
  float len = length(axis);
  vec3 t = axis / len;
  vec3 e1 = normalize(cross(t, abs(t.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 e2 = cross(e1, t);
  float a = atan(aPos.z, aPos.x + 1e-6);
  float rad = length(aPos.xz);
  float s = aPos.y * len;
  float seed = aA.w;
  float split = seed > 40.0 ? 0.0 : seed > 25.0 ? 2.0 : seed > 15.0 ? 1.0 : 0.0;
  float stump = step(0.15, aB.w);
  vec3 bq = mix(vec3(cos(a) * 2.6, s * 3.5 + seed * 3.0, sin(a) * 2.6), vec3(cos(a) * 3.4, s * 6.0, sin(a) * 3.4), stump);
  float ridge = smoothstep(0.0, 0.3, abs(gnoise(bq)));
  float mid = smoothstep(0.0, 0.12, aPos.y) * smoothstep(1.0, 0.88, aPos.y);
  float bumpy = 1.0 + 0.07 * gnoise(vec3(cos(a) * 1.7, s * 6.0 + seed * 31.0, sin(a) * 1.7)) + mix(0.11, 0.07, stump) * (ridge - 0.7) * (0.35 + 0.65 * mid)
              + 0.04 * gnoise(vec3(cos(a) * 4.2, s * 9.0 + seed * 7.0, sin(a) * 4.2)) * (1.0 - stump)
              + (0.008 + 0.006 * stump) * gnoise(vec3(cos(a) * 6.0, s * mix(12.0, 29.0, stump), sin(a) * 6.0))
              + 0.09 * gnoise(vec3(s * 3.3, seed * 9.0, 0.0)) * (1.0 - stump);
  if (seed > 40.0) bumpy += 0.22 * gnoise(vec3(cos(a) * 2.0, s * 17.0, sin(a) * 2.0));
  if (aB.w > 0.15) bumpy *= 1.0 + (0.16 + 0.34 * max(gnoise(vec3(cos(a) * 2.4, 3.0, sin(a) * 2.4)), 0.0)) * smoothstep(0.42, 0.0, aPos.y);
  bumpy *= 1.0 + 0.16 * (fract(seed * 3.71) - 0.5) * (aPos.y - 0.5) * (1.0 - stump);
  float r = aB.w * bumpy * rad;
  float endJag = aNormal.y > 0.5 ? 1.0 : aNormal.y < -0.5 ? -1.0 : 0.0;
  float atEnd = aPos.y > 0.999 ? 1.0 : aPos.y < 0.001 ? -1.0 : 0.0;
  float roll = fract(seed * 7.31) * TAU;
  vec2 cs = vec2(cos(a), sin(a)) * r;
  float face = 0.0; vec2 fn = vec2(0.0);
  float splinter = 0.007 * gnoise(vec3(rad * aB.w * 45.0, s * 9.0, seed * 5.0));
  if (split > 0.5 && cs.y < splinter){ cs.y = splinter; face = 1.0; fn = vec2(0.0, -1.0); }
  if (split > 1.5 && cs.x < splinter){ cs.x = splinter; face = 1.0; fn = vec2(-1.0, 0.0); }
  mat2 R = mat2(cos(roll), sin(roll), -sin(roll), cos(roll));
  vec2 csr = R * cs, fnr = R * fn;
  vec3 dir = e1 * cos(a + roll) + e2 * sin(a + roll);
  float slant = atEnd * (dot(csr, vec2(sin(seed * 9.0), cos(seed * 13.0))) * mix(0.22, 0.05, stump) + 0.004 * gnoise(vec3(csr * 90.0, seed)));
  vec3 w = aA.xyz + t * (s + slant) + e1 * csr.x + e2 * csr.y;
  vN = abs(aNormal.y) > 0.5 ? t * aNormal.y : face > 0.5 ? e1 * fnr.x + e2 * fnr.y : dir;
  float pith = split > 0.5 ? length(cs) / max(aB.w, 1e-4) : rad;
  if (face > 0.5 && abs(aNormal.y) < 0.5) pith = abs(fn.y) > 0.5 ? abs(cos(a)) : abs(sin(a));
  vWorld = w; vCoord = vec3(a, s, pith); vInfo = vec4(seed, aB.w, len, float(gl_InstanceID)); vCap = endJag;
  vWood = vec2(face, ridge);
  vCut = vec2(split > 1.5 ? cs.x - splinter : 1.0, split > 0.5 ? cs.y - splinter : 1.0);
  vAcross = face > 0.5 ? (abs(fn.y) > 0.5 ? cos(a) : sin(a)) : 0.0;
  vBark = bq;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const FLAG_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aData;
out vec3 vWorld; out vec3 vN; out vec3 vObj; out vec3 vLocal; out float vBreak; flat out vec4 vInfo; flat out float vTaper;
void main(){
  vWorld = aPos; vN = aNormal; vObj = aPos + aData.x * 31.0;
  float e = min(aData.y, 0.9);
  vLocal = vec3(1.0 - e, 1.0 - e, 0.0); vBreak = aData.w; vTaper = 0.0; vInfo = vec4(aData.x, 1.0, 1.0, 1.0);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;
  function makeFlags(paving) {
    const s = soup();
    const rotate = (q, v) => {
      const t = v3.scale(v3.cross(q, v), 2);
      return v3.add(v, v3.add(v3.scale(t, q[3]), v3.cross(q, t)));
    };
    for (const b of paving) {
      const rnd = FX.rng(5000 + Math.floor(b.seed * 1e6));
      const [hx, hy, hz] = b.half, sd = b.seed * 57;
      const pts = [];
      const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => {
        const z = sz * (hz - rnd() * rnd() * 0.075);
        return [sx * (hx - rnd() * rnd() * 0.075) * (1 + (b.taper * z) / hz), z];
      });
      for (let c = 0; c < 4; c++) {
        const p = corner[c], a = corner[(c + 3) % 4], n = corner[(c + 1) % 4];
        if (rnd() < 0.14) {
          const t = 0.05 + rnd() * rnd() * 0.2;
          for (const o of [a, n]) {
            const l = Math.hypot(o[0] - p[0], o[1] - p[1]), k = Math.min(0.4, t * (0.6 + rnd() * 0.8) / l);
            pts.push([p[0] + (o[0] - p[0]) * k, p[1] + (o[1] - p[1]) * k]);
          }
        } else pts.push(p);
      }
      const ring = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], n = pts[(i + 1) % pts.length];
        const l = Math.hypot(n[0] - a[0], n[1] - a[1]), m = Math.max(1, Math.round(l / 0.072));
        const nx = (n[1] - a[1]) / (l || 1), nz = -(n[0] - a[0]) / (l || 1);
        for (let j = 0; j < m; j++) {
          const t = j / m, x = a[0] + (n[0] - a[0]) * t, z = a[1] + (n[1] - a[1]) * t;
          const bite = Math.max(0, noise3(x * 11 + sd, z * 11, 3.1) - 0.3) * 0.05;
          const d = 0.005 * noise3(x * 19 + sd, z * 19, 0.5) - 0.012 * Math.max(0, noise3(x * 4.2, sd, z * 4.2) + 0.15) - bite;
          ring.push([x + nx * d, z + nz * d]);
        }
      }
      const m = ring.length;
      let cx = 0, cz = 0;
      for (const [x, z] of ring) { cx += x / m; cz += z / m; }
      const hollow = rnd() < 0.3 ? 0.002 + rnd() * 0.004 : 0, dish = rnd() * 0.003;
      const crack = rnd() < 0.17 ? { a: rnd() * Math.PI, o: (rnd() - 0.5) * Math.min(hx, hz), w: 0.006 + rnd() * 0.006 } : null;
      const height = (x, z) => {
        const u = x / hx, v = z / hz;
        let y = hy + 0.0038 * noise3(x * 7 + sd, z * 7, 1.3) + 0.0022 * noise3(x * 24, z * 24 + sd, 0.7) - hollow * Math.max(0, 1 - u * u - v * v) - dish * (u * u);
        let cr = 0;
        if (crack) {
          const d = Math.abs(x * Math.sin(crack.a) - z * Math.cos(crack.a) - crack.o + 0.03 * noise3(x * 6, z * 6, sd) + 0.008 * noise3(x * 23, z * 23, sd));
          cr = Math.max(0, 1 - d / crack.w);
          y -= 0.012 * cr;
        }
        return [y, cr];
      };
      const IN = [0.13, 0.3, 0.52, 0.76, 1.0];
      const rows = 3 + IN.length;
      const data = [];
      const point = (i, j) => {
        const [ex, ez] = ring[j % m];
        const len = Math.hypot(cx - ex, cz - ez) || 1;
        let x = ex, z = ez, y, e = 0, cr = 0;
        const inset = (d) => { const k = Math.min(0.5, d / len); x = ex + (cx - ex) * k; z = ez + (cz - ez) * k; e = d; };
        if (i === 0) y = -hy;
        else if (i === 1) { [y, cr] = height(x, z); y -= 0.015; }
        else if (i === 2) { inset(0.007); [y, cr] = height(x, z); y -= 0.0045; }
        else if (i === 3) { inset(0.022); [y, cr] = height(x, z); }
        else {
          const f = IN[i - 4], k0 = Math.min(0.5, 0.022 / len);
          x = ex + (cx - ex) * (k0 + (1 - k0) * f); z = ez + (cz - ez) * (k0 + (1 - k0) * f);
          e = 0.022 + f * len * 0.75;
          [y, cr] = height(x, z);
        }
        data[i * (m + 1) + j] = [b.seed, e, 0, cr];
        const w = v3.add(b.c, rotate(b.q, [x, y, z]));
        return [w[0] + sideBend(w[2], w[0]), w[1], w[2] + flagBend(w[0], w[2])];
      };
      s.grid(rows, m, point, (i, j) => data[i * (m + 1) + j], true, true);
    }
    return s;
  }

  const COLUMN_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aData;
out vec3 vWorld; out vec3 vN; out vec3 vObj; out vec3 vLocal; out float vBreak; flat out vec4 vInfo; flat out float vTaper;
void main(){
  vWorld = aPos; vN = aNormal; vObj = aPos + aData.x * vec3(13.0, 7.0, 3.0);
  float hh = max(aData.y, 0.001);
  vLocal = vec3(aData.z, aData.z, 0.0); vBreak = aData.w; vTaper = 0.0;
  vInfo = vec4(aData.x, hh, hh, 1.0);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;
  const COLUMNS = [
    { x: -4.5, z: -2.7, h: 6.5, r: 0.48, seed: 3 },
    { x: 4.25, z: -4.1, h: 3.5, r: 0.44, broken: true, sheer: 2.2, seed: 8 },
    { x: -6.7, z: 2.4, h: 2.3, r: 0.33, broken: true, seed: 14 },
  ];
  function makeColumns() {
    const s = soup();
    for (const C of COLUMNS) {
      const rnd = FX.rng(600 + C.seed), r = C.r;
      const at = (a, rad, y) => [C.x + Math.cos(a) * rad, y, C.z - Math.sin(a) * rad];
      const N = 160;
      const lathe = (prof, seed, wob = 0.006) => {
        s.grid(prof.length - 1, 96, (i, j) => {
          const a = (j / 96) * TAU, [pr, y] = prof[i];
          const n = noise3(Math.cos(a) * 9 + seed, y * 21, Math.sin(a) * 9);
          const bite = Math.max(0, noise3(Math.cos(a) * 4 + C.seed, y * 9, Math.sin(a) * 4) - 0.42) * 0.09;
          return at(a, pr * r + wob * n - bite, y);
        }, [seed, 1, 0, 0], false, true);
      };
      const slab = (y0, y1, half, seed, turn) => {
        const hy = (y1 - y0) / 2, cy = y0 + hy, ct = Math.cos(turn), st = Math.sin(turn);
        const point = (a, b, c) => {
          let lx = a * half, ly = b * hy, lz = c * half;
          const bev = 0.018;
          const ix = Math.max(-half + bev, Math.min(half - bev, lx)), iy = Math.max(-hy + bev, Math.min(hy - bev, ly)), iz = Math.max(-half + bev, Math.min(half - bev, lz));
          const d = [lx - ix, ly - iy, lz - iz], len = Math.hypot(...d);
          if (len > 1e-6) { lx = ix + d[0] / len * bev; ly = iy + d[1] / len * bev; lz = iz + d[2] / len * bev; }
          let wear = 1 - Math.max(0, noise3(lx * 6 + C.seed * 3, ly * 9, lz * 6) - 0.3) * 0.16 * (Math.abs(a * b) + Math.abs(b * c) + Math.abs(a * c) > 0.9 ? 1 : 0.1);
          if ((Math.abs(a) > 0.8) + (Math.abs(b) > 0.8) + (Math.abs(c) > 0.8) >= 2) wear -= Math.max(0, noise3(lx * 13 + C.seed * 5, ly * 19, lz * 13) - 0.1) * 0.13;
          const n = 0.006 * noise3(lx * 17, ly * 17, lz * 17 + C.seed);
          return [C.x + (lx * ct + lz * st) * wear + n, cy + ly * wear + n, C.z + (-lx * st + lz * ct) * wear + n];
        };
        const g = [-1, -0.96, -0.86, -0.6, -0.3, 0, 0.3, 0.6, 0.86, 0.96, 1], m = g.length - 1;
        const data = [seed, 1, 0, 0];
        for (const side of [-1, 1]) {
          s.grid(m, m, (i, j) => point(side, g[i], g[j]), data, side > 0);
          s.grid(m, m, (i, j) => point(g[j], side, g[i]), data, side > 0);
          s.grid(m, m, (i, j) => point(g[i], g[j], side), data, side > 0);
        }
      };
      slab(-0.03, 0.15, r * 1.46, rnd(), (rnd() - 0.5) * 0.1);
      lathe([[1.28, 0.15], [1.36, 0.17], [1.37, 0.2], [1.32, 0.228], [1.19, 0.245], [1.13, 0.262], [1.12, 0.285], [1.18, 0.3], [1.215, 0.318], [1.19, 0.338], [1.08, 0.35], [1.03, 0.36], [1.02, 0.385]], rnd());
      const Hs = C.broken ? C.h : C.h - 0.4;
      const radiusAt = (y) => r * (1 - 0.17 * Math.pow(Math.max(0, y - 0.38) / (C.h - 0.7), 1.5));
      let y = 0.385, k = 0;
      const crackA = rnd() * TAU;
      while (y < Hs - 0.02) {
        let dh = 0.62 + rnd() * 0.45;
        if (y + dh > Hs - 0.42) dh = Hs - y;
        const last = y + dh >= Hs - 0.01, seed = rnd(), turn = (rnd() - 0.5) * 0.17, ox = (rnd() - 0.5) * 0.05, oz = (rnd() - 0.5) * 0.05;
        const rows = Math.max(6, Math.round(dh / 0.035)), hh = dh / 2;
        const slope = (C.seed * 2.39) % TAU;
        const ragged = (a) => (last && C.broken ? Math.max(0, 0.11 * (C.sheer || 1) * (1 + Math.cos(a - slope)) + 0.13 * noise3(Math.cos(a) * 1.5 + C.seed, Math.sin(a) * 1.5, 2.0)
          + 0.035 * Math.round(2.4 * noise3(Math.cos(a) * 2.6, Math.sin(a) * 2.6, C.seed)) + 0.008 * noise3(Math.cos(a) * 9, Math.sin(a) * 9, 3)) : 0);
        const point = (i, j) => {
          const a = (j / N) * TAU + turn, f = i / rows, yy0 = y + 0.004 + (dh - 0.008) * f;
          const fl = ((j % 8) / 8) * 2 - 1;
          let rad = radiusAt(yy0) * (1 - 0.12 * Math.sqrt(Math.max(0, 1 - fl * fl)));
          const arr = Math.pow(Math.abs(fl), 4);
          rad -= arr * Math.max(0, noise3(Math.cos(a) * 14, yy0 * 7 + C.seed, Math.sin(a) * 14) - 0.34) * 0.075;
          rad -= Math.max(0, noise3(Math.cos(a) * 6 + C.seed, yy0 * 6.5, Math.sin(a) * 6) - 0.4) * 0.05;
          rad += 0.0028 * noise3(Math.cos(a) * 9, yy0 * 11 + C.seed, Math.sin(a) * 9);
          const joint = Math.min(f, 1 - f) * dh;
          if (joint < 0.001) rad -= 0.012;
          rad -= Math.max(0, noise3(Math.cos(a) * 8, (i < rows / 2 ? y : y + dh) * 5 + C.seed, Math.sin(a) * 8) - 0.2) * 0.075 * FX.smoothstep(0.075, 0.0, joint);
          const da = Math.atan2(Math.sin(a - crackA - 0.35 * noise3(yy0 * 2.4, C.seed, 0) - 0.06 * noise3(yy0 * 13, 1, 1)), Math.cos(a - crackA));
          if (Math.abs(da) < 0.035 && yy0 > 0.9 && yy0 < 2.4) rad -= 0.014;
          rad += 0.0045 * noise3(Math.cos(a) * 31, yy0 * 38, Math.sin(a) * 31);
          const rg = ragged(a) * Math.pow(f, 1.5);
          return [C.x + ox + Math.cos(a) * rad, yy0 - rg, C.z + oz - Math.sin(a) * rad];
        };
        s.grid(rows, N, point, (i) => [seed, hh, -hh + dh * (i / rows), 0], false, true);
        if (last && C.broken) {
          s.grid(10, N, (i, j) => {
            const k2 = i / 10, e = point(rows, j);
            const c = [C.x + ox, y + dh - 0.15, C.z + oz];
            const q = [e[0] + (c[0] - e[0]) * k2, e[1] + (c[1] - e[1]) * k2, e[2] + (c[2] - e[2]) * k2];
            q[1] += i ? 0.07 * noise3(q[0] * 9, C.seed, q[2] * 9) + 0.025 * noise3(q[0] * 27, 2, q[2] * 27) : 0;
            return q;
          }, [seed, 1, 0, 1], false, true);
        }
        y += dh; k++;
      }
      s.grid(1, 40, (i, j) => at((j / 40) * TAU, radiusAt(i ? Hs : 0.38) * 0.8, i ? Hs - (C.broken ? 0.45 : 0.01) : 0.38), [2.5, 1, 0, 0], false, true);
      if (!C.broken) {
        const rt = radiusAt(Hs) / r;
        lathe([[rt * 0.99, Hs - 0.004], [rt * 1.05, Hs + 0.006], [rt * 1.04, Hs + 0.03], [rt * 1.1, Hs + 0.055], [rt * 1.3, Hs + 0.12], [1.34, Hs + 0.19], [1.42, Hs + 0.232], [1.4, Hs + 0.245]], rnd(), 0.004);
        slab(Hs + 0.245, C.h, r * 1.47, rnd(), (rnd() - 0.5) * 0.07);
      }
    }
    return s;
  }
  function addDrum(s, c, yaw, r, len, seed) {
    const ax = [Math.cos(yaw), 0.03, Math.sin(yaw)], e1 = v3.norm(v3.cross(ax, [0, 1, 0])), e2 = v3.cross(ax, e1);
    const N = 160, rows = 14, hh = len / 2;
    const point = (i, j, shrink = 1, fluting = 1) => {
      const a = (j / N) * TAU, f = i / rows - 0.5, fl = ((j % 8) / 8) * 2 - 1;
      let rad = r * (1 - 0.11 * fluting * Math.sqrt(Math.max(0, 1 - fl * fl)) - 0.02 * (1 - fluting));
      rad -= Math.max(0, noise3(Math.cos(a) * 4 + seed, f * 5, Math.sin(a) * 4) - 0.36) * 0.085;
      rad -= Math.abs(f) > 0.49 ? 0.014 : 0;
      rad += 0.005 * noise3(Math.cos(a) * 29, f * 33, Math.sin(a) * 29);
      return v3.add(c, v3.add(v3.scale(ax, f * len), v3.add(v3.scale(e1, Math.cos(a) * rad * shrink), v3.scale(e2, Math.sin(a) * rad * shrink))));
    };
    s.grid(rows, N, (i, j) => point(i, j), (i) => [seed % 1, hh, -hh + len * (i / rows), 0], false, true);
    for (const end of [0, rows]) {
      s.grid(6, N, (i, j) => {
        const k = 1 - i / 6, p = point(end, j, k, Math.pow(k, 8));
        const rough = i ? 0.009 * noise3(p[0] * 9, p[1] * 9, p[2] * 9) + 0.004 * noise3(p[0] * 27, p[1] * 27, p[2] * 27) : 0;
        return v3.add(p, v3.scale(ax, rough + (i > 4 ? (end ? -0.018 : 0.018) : 0)));
      }, [seed % 1, 1, 0, 1], end === 0, true);
    }
  }

  const LITTER_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aData;
out vec3 vWorld; out vec3 vN; flat out vec2 vMat; out vec2 vUvL;
void main(){
  vWorld = aPos; vN = aNormal; vMat = aData.xy; vUvL = aData.zw;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;
  const LITTER_FS = `
#include <camera>
${LIGHTING}
in vec3 vWorld; in vec3 vN; flat in vec2 vMat; in vec2 vUvL;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  int m = int(vMat.x + 0.5);
  float seed = vMat.y, ao = 1.0, rough = 0.78;
  vec3 alb;
  if (m == 0){
    alb = seed < 0.4 ? vec3(0.092, 0.058, 0.03) : seed < 0.72 ? vec3(0.066, 0.033, 0.018) : seed < 0.9 ? vec3(0.04, 0.028, 0.018) : vec3(0.11, 0.085, 0.036);
    alb *= 0.6 + 0.8 * vnoise(vWorld * 57.0);
    float rib = 1.0 - smoothstep(0.02, 0.09, abs(vUvL.y));
    float vein = 1.0 - smoothstep(0.05, 0.16, abs(fract(vUvL.x * 5.0 - abs(vUvL.y) * 1.4) - 0.5));
    alb *= 1.0 + 0.4 * rib + 0.18 * vein;
    rough = 0.82;
  } else if (m == 1){
    alb = vec3(0.05, 0.034, 0.022) * (0.55 + 1.1 * vnoise(vWorld * vec3(90.0, 35.0, 90.0)));
  } else if (m == 2){
    float scale = fract(vUvL.x * 7.0 + 0.5 * step(0.5, fract(vUvL.y * 4.0)));
    float lip = fract(vUvL.y * 8.0);
    alb = vec3(0.11, 0.058, 0.026) * (0.45 + 0.75 * lip) * (0.75 + 0.5 * step(0.2, abs(scale - 0.5)));
    ao = 0.55 + 0.45 * lip;
  } else {
    float g = vnoise(vWorld * 140.0);
    alb = mix(vec3(0.075, 0.068, 0.062), vec3(0.19, 0.178, 0.165), vnoise(vWorld * 13.0) * 0.6 + 0.4 * vnoise(vWorld * 47.0)) * (0.75 + 0.5 * g);
    alb = mix(alb, vec3(0.02, 0.016, 0.013), smoothstep(0.72, 0.8, vnoise(vWorld * 83.0 + 3.0)) * 0.85);
    vec3 q = vWorld * 45.0;
    float h0 = vnoise(q);
    vec3 gr = vec3(vnoise(q + vec3(0.3, 0.0, 0.0)), vnoise(q + vec3(0.0, 0.3, 0.0)), vnoise(q + vec3(0.0, 0.0, 0.3))) - h0;
    n = normalize(n - (gr - n * dot(gr, n)) * 1.5);
    alb *= mix(0.55, 1.0, smoothstep(0.0, 0.35, vUvL.x));
    rough = 0.95;
  }
  vec3 col = setLight(vWorld, n, v, alb, rough, vec3(0.03), ao, -1);
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;
  function makeLitter() {
    const rnd = FX.rng(8812), s = soup();
    const floor = (x, z) => {
      const r = Math.hypot(x, z);
      return r < 1.0 ? 0.21 : r < 1.55 ? 0.128 : 0.021;
    };
    const addTube = (path, r0, r1, seed) => {
      const g = tube(path, (u) => r0 + (r1 - r0) * u, 5);
      const base = s.P.length / 3;
      for (let i = 0; i < g.positions.length; i += 3) {
        s.P.push(g.positions[i], g.positions[i + 1], g.positions[i + 2]);
        s.N.push(g.normals[i], g.normals[i + 1], g.normals[i + 2]);
        s.D.push(1, seed, 0, 0);
      }
      for (const i of g.indices) s.I.push(base + i);
    };
    const leaf = (x, z, lift = 0) => {
      const L = 0.022 + rnd() * 0.034, W = L * (0.38 + rnd() * 0.3), a = rnd() * TAU, seed = rnd();
      const cup = (rnd() - 0.35) * 0.55, curl = (rnd() - 0.5) * 0.7, tx = (rnd() - 0.5) * 0.3, tz = (rnd() - 0.5) * 0.3;
      const y0 = floor(x, z) + 0.006 + lift;
      const ca = Math.cos(a), sa = Math.sin(a);
      s.grid(6, 4, (i, j) => {
        const u = (i / 6) * 2 - 1, v = (j / 4) * 2 - 1;
        const w = W * Math.pow(Math.max(0, 1 - u * u), 0.75) * (1 + 0.14 * Math.sin((u + 1) * 9));
        const lx = u * L, lz = v * w;
        const y = y0 + cup * L * v * v + curl * L * u * u * 0.6 + tx * lx + tz * lz;
        return [x + lx * ca - lz * sa, Math.max(floor(x, z) + 0.002, y), z + lx * sa + lz * ca];
      }, (i, j) => [0, seed, i / 6, (j / 4) * 2 - 1], true);
    };
    const twig = (x, z) => {
      const a = rnd() * TAU, l = 0.07 + rnd() * 0.16, seed = rnd(), r = 0.0025 + rnd() * 0.0035;
      const y = floor(x, z) + r * 0.9;
      const path = [];
      let px = x, pz = z, h = a;
      for (let k = 0; k <= 4; k++) {
        path.push([px, y + (rnd() - 0.3) * 0.006, pz]);
        h += (rnd() - 0.5) * 0.6;
        px += Math.cos(h) * l / 4; pz += Math.sin(h) * l / 4;
      }
      addTube(path, r, r * 0.55, seed);
      const b = path[2], t = a + (rnd() < 0.5 ? 0.8 : -0.8);
      addTube([b, [b[0] + Math.cos(t) * l * 0.2, b[1] + 0.008, b[2] + Math.sin(t) * l * 0.2], [b[0] + Math.cos(t + 0.3) * l * 0.36, b[1] + 0.004, b[2] + Math.sin(t + 0.3) * l * 0.36]], r * 0.55, r * 0.25, seed);
    };
    const cone = (x, z) => {
      const a = rnd() * TAU, len = 0.07 + rnd() * 0.035, rad = len * 0.3, seed = rnd();
      const ax = [Math.cos(a), 0.1, Math.sin(a)], e1 = v3.norm(v3.cross(ax, [0, 1, 0])), e2 = v3.cross(ax, e1);
      const c = [x, floor(x, z) + rad * 0.9, z];
      s.grid(16, 20, (i, j) => {
        const f = i / 16, an = (j / 20) * TAU;
        const bump = 1 + 0.22 * ((f * 8 + (j % 2) * 0.5) % 1);
        const rr = rad * Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, f * 0.93 + 0.04))), 0.75) * (1 - 0.3 * f) * bump;
        return v3.add(c, v3.add(v3.scale(ax, (f - 0.5) * len), v3.add(v3.scale(e1, Math.cos(an) * rr), v3.scale(e2, Math.sin(an) * rr))));
      }, (i, j) => [2, seed, j / 20, i / 16], true, true);
    };
    const scatter = (n, fn) => {
      for (let i = 0; i < n; i++) {
        const [x, z] = fn();
        const k = rnd();
        if (k < 0.74) leaf(x, z, rnd() < 0.2 ? 0.008 : 0);
        else if (k < 0.96) twig(x, z);
        else cone(x, z);
      }
    };
    scatter(520, () => [-9 + rnd() * 17.5, -6.78 + rnd() * rnd() * 0.75]);
    for (const [cx, cz, n] of [[-4.5, -2.7, 150], [4.25, -4.1, 130]]) {
      scatter(n, () => { const a = rnd() * TAU, d = 0.48 + rnd() * rnd() * 0.6; return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; });
    }
    scatter(150, () => { const a = -0.9 + rnd() * 2.0, d = 1.585 + rnd() * rnd() * 0.28; return [Math.cos(a) * d, -Math.sin(a) * d]; });
    scatter(90, () => { const a = 2.2 + rnd() * 1.5, d = 1.585 + rnd() * rnd() * 0.3; return [Math.cos(a) * d, -Math.sin(a) * d]; });
    scatter(160, () => [(rnd() < 0.5 ? -1 : 1) * (4.6 + rnd() * rnd() * 3.5), -4.5 + rnd() * 7.5]);
    scatter(120, () => { const a = rnd() * TAU, d = 1.9 + rnd() * 4.5; return [Math.cos(a) * d, Math.sin(a) * d * 0.9 - 0.6]; });
    const ash = (cx, cz, rx, rz, h) => s.grid(14, 40, (i, j) => {
      const f = i / 14, a = (j / 40) * TAU, edge = 1 + 0.3 * noise3(Math.cos(a) * 2.3, Math.sin(a) * 2.3, cx) + 0.12 * noise3(Math.cos(a) * 9, Math.sin(a) * 9, cz);
      const x = cx + Math.cos(a) * rx * edge * (1 - f), z = cz + Math.sin(a) * rz * edge * (1 - f);
      const y = floor(x, z) - 0.004 + h * Math.pow(f, 0.7) * (0.65 + 0.7 * Math.abs(noise3(x * 9, 1, z * 9))) + 0.006 * noise3(x * 31, 2, z * 31);
      return [x, y, z];
    }, (i, j) => [3, 0.5, i / 14, 0], true, true);
    ash(1.6, 0.86, 0.34, 0.26, 0.05);
    ash(1.25, 1.14, 0.14, 0.11, 0.02);
    return s;
  }

  function makeFallen(list) {
    const s = soup();
    const rot = (q, v) => { const t = v3.scale(v3.cross(q, v), 2); return v3.add(v, v3.add(v3.scale(t, q[3]), v3.cross(q, t))); };
    for (const b of list) {
      const rnd = FX.rng(300 + Math.floor(b.seed * 1e6));
      const [hx, hy, hz] = b.half, sd = b.seed * 91;
      const planes = [];
      for (let k = 0; k < 4; k++) {
        const n = v3.norm([(rnd() < 0.5 ? -1 : 1) * (0.35 + rnd()), k < 2 ? 0.4 + rnd() : rnd() - 0.6, (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd())]);
        planes.push([n, (Math.abs(n[0]) * hx + Math.abs(n[1]) * hy + Math.abs(n[2]) * hz) * (0.7 + rnd() * 0.2)]);
      }
      const base = [b.c[0], hy * 0.52, b.c[2]];
      const bev = Math.min(hx, hy, hz) * 0.14;
      const point = (p0) => {
        let p = [p0[0] * hx, p0[1] * hy, p0[2] * hz];
        const inner = [hx - bev, hy - bev, hz - bev];
        const cl = p.map((v, k) => Math.max(-inner[k], Math.min(inner[k], v)));
        const d = v3.sub(p, cl), l = v3.len(d);
        if (l > 1e-6) p = v3.add(cl, v3.scale(d, bev / l));
        let broken = 0;
        for (const [n, o] of planes) {
          const over = v3.dot(p, n) - o;
          if (over > 0) { p = v3.sub(p, v3.scale(n, over)); broken = 1; }
        }
        const bed = (((p[1] * 13 + 0.9 * noise3(p[0] * 5 + sd, p[1] * 3, p[2] * 5)) % 1) + 1) % 1;
        const groove = Math.max(0, 1 - Math.abs(bed - 0.5) / 0.16) * 0.011 * Math.max(0, 0.5 + noise3(p[0] * 9, sd, p[2] * 9));
        const rough = 0.016 * noise3(p[0] * 9 + sd, p[1] * 9, p[2] * 9) + 0.007 * noise3(p[0] * 27, p[1] * 27 + sd, p[2] * 27) + (broken ? 0.02 * Math.abs(noise3(p[0] * 15, p[1] * 15, p[2] * 15 + sd)) : 0);
        const radial = v3.norm([p[0] / hx, 0.001, p[2] / hz]);
        p = v3.add(p, v3.add(v3.scale(radial, rough - groove), [0, rough * 0.5 * (p[1] > 0 ? 1 : 0), 0]));
        return { p, broken, e: Math.min(1, broken ? 0.3 : Math.max(0, [hx - Math.abs(p[0]), hy - Math.abs(p[1]), hz - Math.abs(p[2])].sort((a, c) => a - c)[1])) };
      };
      const n = 26, g = (i) => (i / n) * 2 - 1;
      for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
        const data = [];
        const make = (i, j) => {
          const c = [0, 0, 0];
          c[axis] = side; c[(axis + 1) % 3] = g(i); c[(axis + 2) % 3] = g(j);
          const r = point(c);
          data[i * (n + 1) + j] = [b.seed, 1, 1 - Math.min(r.e, 0.9), r.broken];
          return v3.add(base, rot(b.q, r.p));
        };
        s.grid(n, n, make, (i, j) => data[i * (n + 1) + j], side > 0);
      }
    }
    return s;
  }

  const MIST_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aData;
out vec3 vWorld; out vec4 vSheet;
void main(){
  vWorld = aPos; vSheet = aData;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;
  const MIST_FS = `
#include <sky>
#include <camera>
uniform float uTime;
${VISTA_COMMON}
in vec3 vWorld; in vec4 vSheet;
out vec4 o;
void main(){
  float phase = uTime * (TAU / 8.0);
  vec2 q = vec2(vWorld.x * 0.11 + vSheet.w * 13.0, vWorld.y * 0.55);
  float n = vnoise2(q + 0.22 * vec2(cos(phase), sin(phase))) * 0.62 + vnoise2(q * 2.9 - 0.3 * vec2(sin(phase), cos(phase)) + 7.0) * 0.38;
  float a = smoothstep(0.34, 0.78, n) * vSheet.z;
  a *= smoothstep(0.0, 0.22, vSheet.x) * smoothstep(1.0, 0.7, vSheet.x) * smoothstep(0.0, 0.3, vSheet.y) * smoothstep(1.0, 0.3, vSheet.y);
  vec3 col = mistTone(normalize(vWorld - uCamPos)) * 2.1;
  o = vec4(col * a, a);
}`;
  function makeMist() {
    const s = soup();
    const sheet = (x0, x1, z0, z1, y0, y1, density, seed) => {
      s.grid(1, 8, (i, j) => [x0 + (x1 - x0) * (j / 8), y0 + (y1 - y0) * i, z0 + (z1 - z0) * (j / 8)], (i, j) => [j / 8, i, density, seed]);
    };
    sheet(9, 62, -48, -44, -1.0, 9.5, 0.62, 0.31);
    sheet(6.5, 40, -27, -30, -0.6, 5.2, 0.48, 0.77);
    sheet(5.0, 24, -15.5, -17, -0.4, 2.6, 0.3, 0.13);
    return s;
  }

  const hash3i = (x, y, z) => {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  function noise3(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const s = (t) => t * t * (3 - 2 * t), fx = s(x - ix), fy = s(y - iy), fz = s(z - iz);
    const L = (a, b, t) => a + (b - a) * t;
    const c = (dx, dy, dz) => hash3i(ix + dx, iy + dy, iz + dz);
    return L(L(L(c(0, 0, 0), c(1, 0, 0), fx), L(c(0, 1, 0), c(1, 1, 0), fx), fy), L(L(c(0, 0, 1), c(1, 0, 1), fx), L(c(0, 1, 1), c(1, 1, 1), fx), fy), fz) * 2 - 1;
  }
  function soup() {
    const P = [], N = [], D = [], I = [];
    return {
      P, N, D, I,
      grid(rows, cols, fn, data, flip = false, wrap = false) {
        const base = P.length / 3, pts = [];
        for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) pts.push(fn(i, j));
        const at = (i, j) => pts[i * (cols + 1) + j];
        for (let i = 0; i <= rows; i++) {
          for (let j = 0; j <= cols; j++) {
            const j0 = wrap && j === 0 ? cols - 1 : Math.max(j - 1, 0), j1 = wrap && j === cols ? 1 : Math.min(j + 1, cols);
            const du = v3.sub(at(i, j1), at(i, j0)), dv = v3.sub(at(Math.min(i + 1, rows), j), at(Math.max(i - 1, 0), j));
            let n = v3.cross(du, dv);
            const l = v3.len(n);
            n = l > 1e-9 ? v3.scale(n, (flip ? -1 : 1) / l) : [0, 1, 0];
            P.push(...at(i, j)); N.push(...n);
            D.push(...(typeof data === 'function' ? data(i, j, at(i, j)) : data));
          }
        }
        for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
          const a = base + i * (cols + 1) + j, b = a + 1, c = a + cols + 2, d = a + cols + 1;
          I.push(a, b, c, a, c, d);
        }
      },
      tri(a, b, c, data) {
        const n = v3.norm(v3.cross(v3.sub(b, a), v3.sub(c, a))), base = P.length / 3;
        for (const p of [a, b, c]) { P.push(...p); N.push(...n); D.push(...data); }
        I.push(base, base + 1, base + 2);
      },
    };
  }
  function staticMesh(G, s) {
    const gl = G.gl, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    [[s.P, 3], [s.N, 3], [s.D, 4]].forEach(([data, size], loc) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(s.I), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const count = s.I.length;
    const paint = () => {
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    };
    return {
      count,
      draw(f, prog, uniforms, state = {}) {
        G.bind(f.scene);
        G.setState({ depthTest: true, depthWrite: true, cull: false, ...state });
        G.use(prog, { ...f.camera.uniforms(f.width, f.height), ...uniforms });
        paint();
        G.setState({});
      },
      drawShadow(shadow, prog, uniforms = {}) {
        G.use(prog, { uViewProj: shadow.vp, ...uniforms });
        paint();
      },
    };
  }

  const WORLD = (grows) => ({
    preset: 'night', shadowRadius: 17, shadowCenter: [0, 0, -3],
    materials: ['ashlar', 'moss'],
    sky: {
      sunDir: [-0.68, 0.5, -0.32], sun: [0.65, 1.0, 1.85], ambSky: [0.075, 0.112, 0.235], ambGround: [0.036, 0.036, 0.046],
      disc: 2.6, moonSize: 0.66, moonPhase: 0.85, cloudSeed: 29, stars: 0.24,
      snow: 0.4, ridge: [0.15, 0.05, 0.004, 0.5], ridgeSeed: 2, ridgeTurn: 0.09, ridgeLit: 0.72,
      top: [0.0028, 0.0057, 0.022], horizon: [0.026, 0.042, 0.084], clouds: 0, cloudSun: 0.2, galaxy: 0.3, aureole: 0.72,
      fog: [0.012, 0.16, 0, 0.82], exposure: 1.1, lakes: 0.45,
    },
    terrain: {
      size: 400, inner: 28,
      height: `float fxHeight(vec2 p){
        float ring = tstage(p, 26.0, 115.0);
        float wild = smoothstep(8.6, 13.0, max(abs(p.x), abs(p.y - 0.5)) + 1.2 * tfbm(p * 0.3, 3));
        vec2 c = p - vec2(0.0, 6.6); float bear = atan(c.x, -c.y);
        float open = exp(-pow((bear + 0.2) / 0.25, 4.0)) * step(c.y, 0.0);
        float low = mix(-0.008 + 0.006 * tfbm(p * 2.0, 3), 0.28 * tfbm(p * 0.14, 5), wild);
        float fall = smoothstep(17.5, 44.0, length(c) + 2.6 * tfbm(p * 0.21 + 5.0, 4));
        return low + ring * 13.0 * (0.4 + terode(p * 0.015, 6)) * (1.0 - open) - open * 16.0 * fall; }`,
      layers: { base: 'soil', patch: 'moss' },
      patch: [0.22, 0.02, 0.14], scale: [0.8, 1.1, 1, 1], mapRes: 640, wet: 0.25, tint: [0.85, 0.85, 0.85],
    },
    props: {
      stage: 5, cover: 'moss', coverAmount: 0.68, emit: 0,
      place: [
        { kind: 'rubble', pos: [0.7, -6.4], count: 16, radius: 1.3 },
        { kind: 'rubble', pos: [-7.4, -13.6], count: 10, radius: 1.3 },
        { kind: 'rubble', pos: [-6.4, -5.2], count: 18, radius: 1.5 },
        { kind: 'rubble', pos: [7.4, -5.6], count: 16, radius: 1.6 },
      ],
    },
    grass: { species: 'meadow', follow: false, density: 0.42, height: 0.62, width: 1.35, sparse: 0.02, radius: 46,
      mask: (x, z) => (x > 1.0 && x < 3.9 && z > -0.3 && z < 4.6 ? 0 : grows(x, z)) },
    plants: { set: { fern: 0.5, broadleaf: 0.3, shrub: 0.16, forbs: 0.7 }, maxDist: 40, radius: 38,
      mask: (x, z) => {
        const b = Math.atan2(x, 6.6 - z);
        return Math.hypot(x, z) < 4 || (z > 3 && Math.abs(x) < 4.5) || (z < -7.5 && b > -0.3 && b < -0.1) ? 0 : grows(x, z);
      } },
    trees: {
      species: { spruce: 1, pine: 0.42 }, variants: 7, inner: 24, radius: 100, spacing: 4.3, coverage: 0.62, scale: 0.72,
      mask: (x, z) => { const b = Math.atan2(x, 6.6 - z); return z < 6.6 && b > -0.5 && b < 0.07 ? 0 : 1; },
      corridor: { from: [6, -14], to: [31, -64], width: 2.6 },
      positions: [[-14.5, -12, 'spruce', 0.66], [-16, -5, 'spruce', 0.94], [11.7, -15.2, 'spruce', 0.62], [13.5, -17, 'spruce', 0.98], [15, -4, 'spruce', 0.72], [-15.5, 3, 'spruce', 0.82], [6.2, -20, 'spruce', 0.55], [1.9, -15.6, 'spruce', 0.46],
        [-12.2, -15.4, 'snag', 0.001], [-11.0, -17.8, 'snag', 0.001], [24, -36, 'spruce', 1.3], [33, -46, 'spruce', 1.35]],
    },
  });

  FX.register({
    id: 'fire',
    title: 'Inferno',
    continuous: true,
    order: 3,
    blurb: 'An iron brazier burning hard in a moonlit forest ruin: combustion simulated in 3-D, charred logs and breathing coals, embers on the updraft, flame-lit stone under a cold moon.',
    duration: 8,
    simRate: 60,
    preroll: 4,
    taa: 0.6,
    ao: { radius: 0.55, strength: 0.65, contact: 0.2, reach: 0.3 },
    create(ctx) {
      const G = ctx.G;
      const set = makeSet();
      const world = ctx.world(WORLD(set.grows));
      const logs = makeLogs();
      const logA = new Float32Array(LOGS * 4), logB = new Float32Array(LOGS * 4);
      logs.forEach((l, i) => { logA.set([...l.a, 0], i * 4); logB.set([...l.b, l.r], i * 4); });
      const fuelA = new Float32Array(LOGS * 4), fuelB = new Float32Array(LOGS * 4);
      makeFuel().forEach((l, i) => { fuelA.set([...l.a, 0], i * 4); fuelB.set([...l.b, l.r], i * 4); });

      const size = ctx.pick({ low: [64, 112, 64], medium: [80, 136, 80], high: [104, 152, 104], ultra: [128, 192, 128] });
      const WIDTH = 2.3;
      const voxel = WIDTH / size[0];
      const fluid = ctx.fluid({
        size, voxel, min: [-WIDTH / 2, 0.84, -WIDTH / 2], floor: false, source: SOURCE, medium: MEDIUM,
        params: {
          buoyancy: 10.0, weight: 0.05, vorticity: 17, turbulence: 3.4, turbFreq: 2.6, turbScroll: 4.0, damping: 0.15,
          ignition: 0.3, burnRate: 5.0, heat: 2.0, soot: 0.95, expansion: 1.2, flameDecay: 9,
          cooling: 1.6, coolingLinear: 0.75, smokeDissipation: 0.2, fuelDissipation: 0.2, tempRef: 2.0,
          restPeriod: 0.7, maxSpeed: 7,
        },
      });
      const vol = ctx.volume(fluid, {
        medium: {
          uDensity: 2.2, uAlbedo: [0.09, 0.09, 0.095], uFireT: 0, uFine: 1, uCheap: 0, uPuff: [0, 0.75, 0, 9], uBlue: 1,
          uTongue: new Float32Array(24), uFront: new Float32Array(16), uTall: [0.2, 0.34, 0.42, 7.0], uPlume: 0.5, uHue: [1380, 2100, 850, 1.0],
          uWhole: [0, 0, 0, 0],
          uShape: ctx.pick({ low: [0.54, 2.3, 0.65, 0.09], medium: [0.58, 2.4, 0.7, 0.1], high: [0.6, 2.4, 0.75, 0.1], ultra: [0.6, 2.4, 0.75, 0.1] }),
          uGain: [5.2, 0.05, 6.4, 0.25], uCraft: [0.5, 1.7, 0.8, 0.3], uSmoke: [0.26, 0.15, 0.01, 0.3],
          uCraft2: [0.5, 1.5, 0.75, 0.15], uCraft3: [0.2, 0.13, 150, 0.14], uNoise: ctx.noise.noise, uCurl: ctx.noise.curl,
        },
        params: {
          sunDir: [-0.62, 0.58, -0.53], sunColor: [0.07, 0.1, 0.21], skyColor: [0.02, 0.028, 0.05], groundColor: [0.045, 0.028, 0.02],
          detailScale: 1.7, detail: 0.7, erodeRef: 0.14, warp: 0.042, tempDetail: 0.04, fireScatter: 0.8, stepVoxels: 0.9,
          resolution: 0.68, temporal: 0.65, densityCut: 0.006,
        },
      });

      const prog = (fs, vs, name) => ctx.program(world.defines + fs, { vs, name });
      const depth = (vs, name) => ctx.program('void main(){}', { vs, name });
      const stoneProg = prog(STONE_FS, BLOCK_VS, 'fire/stone');
      const drumProg = prog(STONE_FS, DRUM_VS, 'fire/drum');
      const ironProg = prog(IRON_FS, IRON_VS, 'fire/iron');
      const logProg = prog(LOG_FS, LOG_VS, 'fire/log');
      const coalProg = prog(COAL_FS, COAL_VS, 'fire/coal');
      const leafProg = prog(LEAF_FS, LEAF_VS, 'fire/ivy');
      const grassProg = prog(GRASS_FS, IRON_VS, 'fire/grass');
      const stemProg = prog(STEM_FS, IRON_VS, 'fire/stem');
      const airProg = ctx.program(AIR_FS, { name: 'fire/air' });
      const blockDepth = depth(BLOCK_VS, 'fire/stone-depth'), drumDepth = depth(DRUM_VS, 'fire/drum-depth');
      const flatDepth = depth(IRON_VS, 'fire/iron-depth'), logDepth = depth(LOG_VS, 'fire/log-depth');
      const leafDepth = ctx.program('in vec2 vUv; void main(){ if (length(vUv) > 0.78) discard; }', { vs: LEAF_VS, name: 'fire/ivy-depth' });
      const reduceProg = ctx.program(FIRE_REDUCE, { name: 'fire/lights' });
      const hazeProg = ctx.program(HAZE, { name: 'fire/haze' });
      const masonry = makeWalls();
      const { leaves: ivy, stems } = makeIvy(masonry.walls);
      const slabProg = prog(STONE_FS, SLAB_VS, 'fire/slab'), slabDepth = depth(SLAB_VS, 'fire/slab-depth');
      const slabMeshes = makeSlabs().map((sl) => {
        const m = ctx.mesh(sl.geo, { attribs: [4], max: 1 });
        m.data.set([sl.seed, 0, 0, 0]);
        m.count = 1;
        return m;
      });
      const rockProg = prog(STONE_FS, ROCK_VS, 'fire/chips'), rockDepth = depth(ROCK_VS, 'fire/chips-depth');
      const wallMesh = ctx.mesh(blockGeometry([-1, -0.87, -0.68, -0.24, 0.24, 0.68, 0.87, 1]), { attribs: [4, 4, 4], max: masonry.blocks.length });
      const wallShade = ctx.mesh(blockGeometry([-1, -0.7, 0, 0.7, 1]), { attribs: [4, 4, 4], max: masonry.blocks.length });
      const stemMesh = ctx.mesh(stems, { attribs: [4], max: 1 });
      stemMesh.data.set([0, 0, 0, 0]);
      stemMesh.count = 1;
      const leafGeo = (() => {
        const P = [], N = [], I = [], g = [-1, 0, 1];
        for (const y of g) for (const x of g) { P.push(x, y, 0); N.push(0, 0, 1); }
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; I.push(a, a + 1, a + 4, a, a + 4, a + 3); }
        return mesh(P, N, I);
      })();
      const leafMesh = ctx.mesh(leafGeo, { attribs: [4, 4, 4], max: ivy.length });
      ivy.forEach((l, i) => leafMesh.data.set([...l.p, l.size, ...l.q, l.tint, l.seed, l.ao, 0], i * leafMesh.stride));
      leafMesh.count = ivy.length;
      const grassMesh = ctx.mesh(set.tufts, { attribs: [4], max: 1 });
      grassMesh.data.set([0, 0, 0, 0]);
      grassMesh.count = 1;
      const fireData = G.target(2, 1, ['rgba32f'], { filter: 'nearest' });
      const colSoup = makeColumns();
      addDrum(colSoup, [4.2, 0.22, -2.3], 3.22, 0.29, 0.7, 0.37);
      addDrum(colSoup, [3.2, 0.2, -3.75], 1.25, 0.31, 0.6, 0.61);
      const columnMesh = staticMesh(G, colSoup);
      const flagMesh = staticMesh(G, makeFlags(set.paving));
      const flagProg = prog(STONE_FS, FLAG_VS, 'fire/flags');
      const woodProg = prog(LOG_FS, WOOD_VS, 'fire/firewood'), woodDepth = depth(WOOD_VS, 'fire/firewood-depth');
      const litterMesh = staticMesh(G, makeLitter());
      const litterProg = prog(LITTER_FS, LITTER_VS, 'fire/litter');
      const fallenMesh = staticMesh(G, makeFallen(set.stones));
      const columnProg = prog(STONE_FS, COLUMN_VS, 'fire/column'), columnDepth = depth(COLUMN_VS, 'fire/column-depth');

      const vistaProg = ctx.environment(VISTA_FS);
      const vista = () => ({ ...world.uniforms(), uWSunDir: moonVisDir, uMoonVis: moonVisDir, uSetSun: world.look.sunDir, uLakeY: LAKE_Y });
      const mistMesh = staticMesh(G, makeMist()), mistProg = ctx.program(MIST_FS, { vs: MIST_VS, name: 'fire/mist' });

      const blockGeo = blockGeometry([-1, -0.9, -0.8, -0.7, -0.44, -0.15, 0.15, 0.44, 0.7, 0.8, 0.9, 1]);
      const chipGeo = FX.geom.rock(17, 1, 0.3);
      const fill = (m, list, fn) => { list.forEach((item, i) => m.data.set(fn(item), i * m.stride)); m.count = list.length; };
      const blockInst = (b) => [...b.c, b.seed, ...b.half, b.taper, ...b.q];
      const chips = set.chips.concat(masonry.rubble);
      const chipMesh = ctx.mesh(chipGeo, { attribs: [4, 4, 4], max: chips.length });
      fill(chipMesh, chips, blockInst);
      fill(wallMesh, masonry.blocks, blockInst);
      fill(wallShade, masonry.blocks, blockInst);
      const daisMesh = ctx.mesh(blockGeo, { attribs: [4, 4, 4], max: set.dais.length });
      fill(daisMesh, set.dais, blockInst);
      const drumInst = (d) => [...d.c, d.seed, d.r, d.h, d.broken, d.flute, ...d.q];
      const plinthMesh = ctx.mesh(cylinder(96, 8, 10), { attribs: [4, 4, 4], max: set.plinth.length });
      fill(plinthMesh, set.plinth, drumInst);
      const ironMesh = ctx.mesh(brazierGeometry(), { attribs: [4], max: 1 });
      ironMesh.data.set([0, 0, 0, 0]);
      ironMesh.count = 1;
      const logMesh = ctx.mesh(cylinder(48, 56, 4), { attribs: [4, 4], max: LOGS });
      fill(logMesh, logs, (l) => [...l.a, (l.r * 37.0) % 1, ...l.b, l.r]);
      const pile = makeWoodpile();
      const woodMesh = ctx.mesh(cylinder(64, 28, 4), { attribs: [4, 4], max: pile.length });
      fill(woodMesh, pile, (l) => [...l.a, l.seed, ...l.b, l.r]);
      const coals = makeCoals();
      const coalMeshes = [3, 5, 8, 13].map((s) => ctx.mesh(FX.geom.rock(s, 2, 0.24), { attribs: [4, 4, 4], max: 96 }));
      coalMeshes.forEach((m, k) => {
        fill(m, coals.filter((_, i) => i % 4 === k), (c) => [...c.p, c.size, ...c.q, c.heat, c.seed, 0, 0]);
      });

      const BREAK = [-0.22, 1.365, 0.25];
      const visTex = G.target(768, 768, ['rgba8'], { filter: 'linear' });
      const rubbleB = new Float32Array(RUBBLE * 4);
      set.rubble.forEach((r, i) => rubbleB.set(r, i * 4));
      G.pass(ctx.program(world.defines + `
#include <camera>
${LIGHTING}
out vec4 o;
void main(){
  vec2 xz = (gl_FragCoord.xy / 768.0 - 0.5) * 12.0;
  float r = length(xz);
  vec3 p = vec3(xz.x, (r < 1.04 ? 0.255 : r < 1.56 ? 0.13 : 0.012) + 0.012, xz.y);
  vec4 seen;
  for (int i = 0; i < 4; i++){ float logs = -1.0; seen[i] = fireVis(p, EMIT[i], 0.25, -1, logs); }
  o = seen;
}`, { name: 'fire/floor-shadow' }), visTex, { uLogA: logA, uLogB: logB, uRubble: rubbleB });

      const embers = ctx.particles({ count: ctx.pick({ low: 240, medium: 400, high: 600, ultra: 780 }), update: EMBER_UPDATE, look: EMBER_LOOK, blend: 'alpha', fluid, shutter: 1 / 44, occlusion: 0.2, soft: 0.02, curve: 1 });
      const sparks = ctx.particles({ count: ctx.pick({ low: 720, medium: 1150, high: 1728, ultra: 2160 }), update: SPARK_UPDATE, look: SPARK_LOOK, blend: 'alpha', fluid, shutter: 1 / 60, occlusion: 0.2, soft: 0.02, curve: 1 });

      const rubbleU = new Float32Array(RUBBLE * 4);
      set.rubble.forEach((r, i) => rubbleU.set(r, i * 4));

      const moonVisDir = v3.norm(MOON_VIS);
      const looped = (f, at) => {
        const t = ((at % 8) + 8) % 8;
        const w = FX.smoothstep(7.4, 8.0, t);
        return w > 0 ? f(t) * (1 - w) + f(t - 8) * w : f(t);
      };
      const timeline = (t) => {
        const m = ((t % 8) + 8) % 8, S = FX.smoothstep;
        let level = 0.62 + 0.38 * S(0.1, 1.5, m) * (1 - S(6.7, 7.6, m));
        level *= 1 - 0.58 * S(3.3, 3.55, m) * (1 - S(3.72, 3.9, m));
        return [level, S(3.76, 3.98, m) * (1 - S(4.6, 5.7, m))];
      };
      const breathe = (t) => looped((x) => 1 + 0.095 * FX.noise1(x * 4.4, 3) + 0.028 * Math.sin(x * 8.6 + 1.4 * Math.sin(x * 2.2)), t);
      const lag = (t) => {
        let level = 0, surge = 0;
        for (let k = 0; k < 5; k++) {
          const [l, s] = timeline(t - 0.05 - 0.09 * k);
          level += l / 5; surge += s / 5;
        }
        return [level, surge];
      };
      const flicker = (t) => {
        const [level, surge] = lag(t);
        return breathe(t) * (0.6 + 0.4 * level) * (1 + 0.34 * surge);
      };
      const swell = (t) => {
        const [level, surge] = lag(t);
        return breathe(t) * (0.3 + 0.7 * level) * (1 + 0.6 * surge);
      };
      const jitter = (t) => [
        looped((x) => 0.055 * FX.noise1(x * 2.6, 11), t),
        looped((x) => 0.045 * FX.noise1(x * 2.9, 23), t),
        looped((x) => 0.055 * FX.noise1(x * 2.4, 37), t),
      ];
      const emitWeights = (t) => {
        const w = [0, 1, 2, 3].map((i) => looped((x) => 1 + 0.5 * FX.noise1(x * (2.1 + 0.35 * i), 51 + i), t));
        const sum = w[0] + w[1] + w[2] + w[3];
        return w.map((v) => v / sum);
      };
      const sinceBreak = (t) => (((t - 3.9) % 8) + 8) % 8;
      const TONGUES = [[0.02, -0.06, 3.75, 0.22], [-0.35, -0.08, 3.0, 0.165], [0.37, -0.08, 3.4, 0.18],
        [0.1, -0.34, 2.6, 0.16], [-0.2, 0.17, 2.25, 0.14], [0.24, 0.14, 2.1, 0.14]];
      const tongueData = new Float32Array(24);
      const tongues = (t) => {
        const [level, surge] = lag(t);
        TONGUES.forEach(([x, z, top, rad], i) => {
          const n = (rate, seed) => looped((v) => FX.noise1(v * rate + i * 5.7, seed + i), t);
          const grow = [0.3, 0.14, 0.16, 0.22, 0.05, 0.08][i];
          const h = (top - 1.18) * (0.42 + 0.58 * level) * (1 + grow * surge)
            * (1 + 0.32 * n(2.1, 141) + 0.16 * Math.sin((TAU * (10 + i) * t) / 8 + i * 2.4)
            + 0.2 * surge * Math.sin((TAU * (20 + 3 * i) * t) / 8 + i * 1.7));
          tongueData.set([x + 0.07 * n(1.2, 101), z + 0.05 * n(1.4, 121), 1.18 + h, rad * (0.92 + 0.22 * level) * (1 - 0.1 * surge)], 4 * i);
        });
        return tongueData;
      };
      const FRONT = [[-0.27, 0.43, 1.19, 0.6], [0.36, 0.41, 1.22, 0.54], [0.08, 0.42, 1.2, 0.36], [-0.5, 0.35, 1.2, 0.33]];
      const frontData = new Float32Array(16);
      const frontTongues = (t) => {
        const [level, surge] = lag(t);
        FRONT.forEach(([x, z, foot, reach], i) => {
          const n = (rate, seed) => looped((v) => FX.noise1(v * rate + i * 7.3, seed + i), t);
          const h = reach * (0.7 + 0.3 * level) * (1 + 0.35 * surge)
            * Math.max(0.15, 0.8 + 0.55 * n(2.4, 171) + 0.25 * Math.sin((TAU * (17 + 4 * i) * t) / 8 + i * 1.9));
          frontData.set([x + 0.03 * n(1.6, 181), z + 0.015 * n(1.3, 191), foot, foot + h], 4 * i);
        });
        return frontData;
      };

      const wholeData = new Float32Array(4);
      const wholeAt = (t) => {
        const m = ((t % 8) + 8) % 8;
        const seam = Math.max(1 - FX.smoothstep(0.09, 0.17, m), FX.smoothstep(7.86, 7.93, m));
        if (seam > 0) wholeData.set([-0.075, 0.18, seam, 1]);
        else wholeData.set([-0.31, -0.1, FX.smoothstep(6.84, 6.9, m) * (1 - FX.smoothstep(7, 7.07, m)), 0]);
        return wholeData;
      };

      const tune = new Float32Array([3.4, 2.8, 5.0, 4.0]);

      const dbg = { noVol: false, noEnv: false, noMesh: false, noPart: false, noShadow: false };

      let lit = null;
      world.items.unshift({
        drawShadow(w) {
          const cast = (m, p) => m.drawShadow(w.shadow, p, {});
          cast(daisMesh, blockDepth);
          cast(wallShade, blockDepth);
          columnMesh.drawShadow(w.shadow, columnDepth);
          fallenMesh.drawShadow(w.shadow, columnDepth);
          for (const m of slabMeshes) cast(m, slabDepth);
          cast(chipMesh, rockDepth);
          cast(plinthMesh, drumDepth);
          cast(ironMesh, flatDepth);
          cast(woodMesh, woodDepth);
          cast(stemMesh, flatDepth);
          cast(leafMesh, leafDepth);
        },
        draw(w, f) {
          flagMesh.draw(f, flagProg, { ...lit, uKind: 1, uDrum: 0 });
          fallenMesh.draw(f, columnProg, { ...lit, uKind: 0, uDrum: 0 });
          chipMesh.draw(f, rockProg, { ...lit, uKind: 0, uDrum: 0 });
          wallMesh.draw(f, stoneProg, { ...lit, uKind: 3, uDrum: 0 });
          columnMesh.draw(f, columnProg, { ...lit, uKind: 3, uDrum: 0 });
          daisMesh.draw(f, stoneProg, { ...lit, uKind: 2, uDrum: 0 });
          plinthMesh.draw(f, drumProg, { ...lit, uKind: 2, uDrum: 1 });
          for (const m of slabMeshes) m.draw(f, slabProg, { ...lit, uKind: 2, uDrum: 0 }, 1, { cull: false });
          ironMesh.draw(f, ironProg, lit);
          logMesh.draw(f, logProg, lit);
          woodMesh.draw(f, woodProg, lit);
          litterMesh.draw(f, litterProg, lit);
          stemMesh.draw(f, stemProg, lit);
          leafMesh.draw(f, leafProg, lit, leafMesh.count, { cull: false });
          grassMesh.draw(f, grassProg, lit, 1, { cull: false });
          for (const m of coalMeshes) m.draw(f, coalProg, lit);
        },
      });
      world.items.push({
        draw(w, f) {
          mistMesh.draw(f, mistProg, { ...vista(), uTime: f.time }, { blend: 'premult', depthWrite: false });
        },
      });

      return {
        fluid,
        fireData,
        tune,
        vol,
        dbg,
        world,
        motion() {
          return { shutter: 0.6 };
        },
        reset() {
          fluid.reset();
          embers.reset();
          sparks.reset();
          vol.reset();
          world.reset();
        },
        step(t, dt) {
          const uBreakAt = [...BREAK, sinceBreak(t)];
          fluid.step(t, dt, { uLogA: fuelA, uLogB: fuelB, uTune: tune, uEnv: timeline(t), uBreakAt: [-0.2, 1.455, 0.16, uBreakAt[3]] });
          world.step(t, dt);
          embers.step(t, dt, { uSurge: timeline(t)[1] });
          sparks.step(t, dt, { uLogA: logA, uLogB: logB, uBreakAt });
        },
        camera(t) {
          const w = (t / 8) * TAU;
          const a = -0.03 + 0.05 * Math.sin(w);
          const R = 6.25 - 0.2 * Math.cos(w);
          return { eye: [Math.sin(a) * R, 1.83 + 0.04 * Math.sin(w + 1.0), Math.cos(a) * R], target: [-0.25, 1.74, 0], fov: 38 };
        },
        render(f) {
          const t = f.time;
          const tb = sinceBreak(t), surge = timeline(t)[1];
          vol.params.stepVoxels = f.capture ? 0.52 : 0.7 * (1 + 0.4 * surge);
          vol.params.resolution = f.capture ? 0.68 : 0.6;
          vol.medium.uFireT = t;
          vol.medium.uFine = f.capture ? 1 : 0;
          vol.medium.uPuff = [12 * t * TAU / 8, 0.85, surge, tb];
          vol.medium.uTongue = tongues(t);
          vol.medium.uFront = frontTongues(t);
          vol.medium.uWhole = wholeAt(t);
          fluid.ensurePrepared({ sunDir: vol.params.sunDir, medium: { ...vol.medium, uCheap: 1 } });
          const flick = flicker(t), j = jitter(t), far = swell(t);
          this.lastFlick = flick;
          G.pass(reduceProg, fireData, { uLightData: fluid.lightData.tex, uFireRef: FIRE_REF, uFireFlick: flick });
          world.lights = [
            { pos: [j[0], 1.85 + j[1], j[2]], color: [33 * far, 17 * far, 7.5 * far], radius: 0.6 },
            { pos: [0, 0.76, 0], color: [2.8, 1.0, 0.2], radius: 0.4 },
          ];
          if (world.veg) {
            world.veg.wind = { dir: [1, 0.35], strength: 0.32, gust: 0.9 };
          }
          lit = {
            ...world.uniforms(),
            uFire: fireData.tex, uLogA: logA, uLogB: logB, uRubble: rubbleU, uFlick: flick, uJitter: j, uTime: t,
            uVis: visTex.tex, uEmitW: emitWeights(t), uBreak: [...BREAK, tb],
          };
          world.time = t;
          world.render(f, { environment: () => f.environment(vistaProg, vista()) });

          if (!dbg.noVol) f.volume(vol);
          if (!dbg.noPart){ embers.draw(f, { uSurge: surge }); sparks.draw(f); }
          f.overlay(airProg, { uFire: fireData.tex, uFlick: far, uJitter: j, uTime: t }, 'add');
          f.distortion(hazeProg, { uAux: vol.aux, uTime: t });
        },
        look(t) {
          return {
            exposure: world.look.exposure, tonemap: 'film', saturation: 1.0, contrast: 1.0, vignette: 0.3, lift: [0.007, 0.0095, 0.015], aberration: 0.00006,
            bloom: 0.1, bloomRadius: 1.0, streak: 0.03, streakThreshold: 5.0, streakTint: [1.0, 0.62, 0.35],
          };
        },
      };
    },
  });
})();
