(() => {
  'use strict';
  const FX = window.FX;
  const { v3, smoothstep, sat, lerp } = FX;

  const T_STRIKE = 2.28;
  const T_IMPACT = 2.5;
  const T_OFF = 5.9;
  const T_DEAD = 6.55;
  const T_ESC = 4.36;
  const TAU = Math.PI * 2;

  const SUN = v3.norm([-0.74, 0.17, -0.5]);
  const BEAM_TINT = [0.36, 0.68, 1.0];
  const SLAG_SMOKE = 26;

  const JET = [
    [0.30, 0.30, 1.00, 5.2, 0.00, 1.00],
    [2.88, 0.22, 0.85, 4.4, 0.04, 0.70],
    [4.12, 0.34, 0.70, 4.8, 0.07, 1.25],
    [5.62, 0.17, 0.60, 3.6, 0.02, 0.85],
    [1.02, 0.15, 0.45, 3.0, 0.09, 0.55],
  ];
  const TOPPLE_AT = T_ESC - T_IMPACT + 0.06, TOPPLE_DIR = [-0.9315, -0.3638], TOPPLE_LAND = TOPPLE_AT + 1.45;
  const toppleAt = (age) => {
    const u = sat((age - TOPPLE_AT) / 1.45), b = age - TOPPLE_LAND;
    return 1.33 * (u ** 2.3 - (b > 0 ? 0.06 * Math.exp(-5 * b) * Math.abs(Math.sin(10 * b)) : 0));
  };
  const TOPPLE_GLSL = `
float mastTopple(float age){
  float u = clamp((age - ${TOPPLE_AT.toFixed(4)}) / 1.45, 0.0, 1.0), b = age - ${TOPPLE_LAND.toFixed(4)};
  return 1.33 * (pow(u, 2.3) - (b > 0.0 ? 0.06 * exp(-5.0 * b) * abs(sin(10.0 * b)) : 0.0));
}
const vec3 TOPPLE_DIR = vec3(${TOPPLE_DIR[0]}, 0.0, ${TOPPLE_DIR[1]});`;
  const nums = (v) => v.map((x) => x.toFixed(4)).join(', ');
  const JETS_GLSL = `
const vec4 JA[5] = vec4[5](${JET.map(([a, w, s]) => `vec4(${nums([Math.cos(a), Math.sin(a), w, s])})`).join(', ')});
const vec4 JB[5] = vec4[5](${JET.map(([a, , , reach, delay, lift]) => `vec4(${nums([reach, delay, lift, a])})`).join(', ')});
float jetWeight(float a){
  float w = 0.0;
  for (int j = 0; j < 5; j++){
    float x = acos(clamp(cos(a - JB[j].w), -1.0, 1.0)) / (JA[j].z * 1.2);
    w = max(w, JA[j].w * exp(-x * x));
  }
  return w;
}
`;
  function jetWeight(a) {
    let w = 0;
    for (const [c, half, s] of JET) {
      const d = Math.atan2(Math.sin(a - c), Math.cos(a - c)) / (half * 1.2);
      w = Math.max(w, s * Math.exp(-d * d));
    }
    return w;
  }

  const MEDIUM = `
#include <fxdetail>
uniform float uDensity;
uniform float uBeamLight;
uniform float uBeamShadow;
uniform vec3 uViewPos;
uniform float uHeatGlow;
uniform float uPlume;
uniform vec4 uHeal, uHeal2;
uniform vec4 uDrumFire;
uniform sampler2D uBeamScal;
uniform ivec3 uBeamN;
uniform ivec2 uBeamTile;
float beamDensity(vec3 p){
  vec3 u = (p - uDomMin) / uDomSize;
  if (any(lessThan(u, vec3(0.0))) || any(greaterThan(u, vec3(1.0)))) return 0.0;
  vec3 g = clamp(u * vec3(uBeamN), vec3(0.5), vec3(uBeamN) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf; int z0 = int(zf), z1 = min(z0 + 1, uBeamN.z - 1);
  vec2 size = vec2(uBeamN.xy * uBeamTile);
  float a = textureLod(uBeamScal, (vec2(ivec2(z0 % uBeamTile.x, z0 / uBeamTile.x) * uBeamN.xy) + g.xy) / size, 0.0).z;
  float b = textureLod(uBeamScal, (vec2(ivec2(z1 % uBeamTile.x, z1 / uBeamTile.x) * uBeamN.xy) + g.xy) / size, 0.0).z;
  return mix(a, b, fz);
}
float healAt(vec4 at, vec3 p){
  if (at.w <= 0.001) return 0.0;
  vec3 rd = normalize(at.xyz - uViewPos), q = p - at.xyz;
  float along = dot(q, rd);
  q -= rd * along;
  return at.w * exp(-dot(q, q) / 0.32 - along * along / 4.0);
}
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  float r = length(p.xz);
  float heal = 0.0;
  if (uBeamShadow > 0.5){
    float h2 = healAt(uHeal2, p);
    if (h2 > 0.002) h2 *= smoothstep(0.02, 0.12, beamDensity(p));
    heal = max(healAt(uHeal, p), h2);
  }
  if (heal > 0.002){
    float c = 0.874 * saturate(1.0 - (fxDetail.x * 0.72 + fxDetail.y * 0.28));
    s.z = mix(s.z, s.z / (1.0 + 0.8 * c) + c, heal);
    fxDetail.xy = mix(fxDetail.xy, vec2(0.72, 0.65), heal);
  }
  sigmaT = uDensity * smoothstep(0.04, 0.36, s.z) * (0.3 + min(s.z, 1.8));
  sigmaT *= mix(0.45 + 1.1 * fxDetail.y, 1.0, uPlume);
  float thin = max(uPlume * smoothstep(-0.2, 0.8, p.y), smoothstep(0.0, 0.85, uPlume) * smoothstep(2.0, 4.0, p.y));
  sigmaT *= 1.0 - 0.9 * thin * (1.0 - smoothstep(2.8, 4.8, length(p.xz - vec2(0.35 + 0.075 * max(p.y, 0.0), -1.55))));
  float crease = 1.0 - smoothstep(0.2, 0.62, fxDetail.x * 0.7 + fxDetail.y * 0.3);
  float soot = smoothstep(4.8, 3.0, r + (fxDetail.z - 0.5) * 2.6);
  soot = max(soot, smoothstep(2.0, 3.8, p.y + (fxDetail.z - 0.5) * 1.6) * smoothstep(5.6, 3.8, r));
  float fire = smoothstep(3.6, 4.4, r);
  soot = max(soot, fire * smoothstep(0.02, 0.35, s.x));
  soot = max(soot, uPlume * (0.62 - 0.22 * smoothstep(4.5, 9.0, p.y)) * smoothstep(5.6, 3.6, r - 0.45 * p.y));
  albedo = mix(vec3(0.215, 0.165, 0.122), vec3(0.08, 0.063, 0.055), soot) * (0.35 + 1.3 * mix(fxDetail.w, 0.5 + 0.55 * (fxDetail.w - 0.5), uPlume * smoothstep(3.0, 8.0, p.y)));
  albedo *= 1.0 - 0.56 * crease * (1.0 - 0.6 * uPlume);
  vec3 em = vec3(0.0);
  if (uBeamLight > 0.001 && sigmaT > 0.001){
    float irr = uBeamLight / (0.6 + r * 0.3 + 0.062 * r * r);
    vec3 tint = vec3(0.64, 0.77, 1.0);
    if (uBeamShadow > 0.5){
      vec3 toA = vec3(0.0, p.y + 0.7, 0.0) - p; float dist = length(toA); toA /= max(dist, 1e-3);
      float od = 0.0, stepL = min(0.3, dist / 5.0);
      for (int i = 1; i <= 5; i++) od += beamDensity(p + toA * stepL * (float(i) - 0.4));
      od *= stepL * uDensity;
      irr *= 0.9 * exp(-od * 0.62) + 0.1 * exp(-od * 0.07);
      float cs = dot(-toA, normalize(uViewPos - p));
      float ph = 0.64 / pow(1.36 - 1.2 * cs, 1.5);
      irr *= 0.55 + 0.45 * min(ph, 5.0);
      tint = mix(tint, vec3(0.62, 0.8, 1.0), smoothstep(0.6, 3.0, ph));
    }
    em += albedo * tint * irr * (1.0 - 0.5 * crease * (1.0 - uPlume));
  }
  float x = saturate((s.x * (0.6 + 0.8 * fxDetail.z) - 0.4) / 1.3);
  vec3 hot = blackbodyColor(1000.0 + mix(1100.0, 850.0, fire) * x) * x * x * mix(2.3, 2.8, fire) * uHeatGlow * mix(0.07 + 0.93 * crease * crease, 0.45 + 0.75 * crease, fire);
  hot *= 1.0 - 0.55 * uPlume * (1.0 - fire);
  if (uBeamShadow > 0.5){
    vec3 q = p - uDrumFire.xyz;
    q.x -= clamp(q.x, 0.0, uDrumFire.w);
    hot *= smoothstep(0.85, 1.25, length(vec3(q.x, max(q.y - 0.25, 0.0) * 0.55, q.z)));
  }
  float under = 1.0 / (1.0 + r * r * 0.34 + p.y * p.y * 0.24);
  em += albedo * vec3(1.0, 0.36, 0.09) * uHeatGlow * 1.65 * under * (0.35 + 1.1 * crease) * (0.6 + 0.4 * soot) * (1.0 - 0.6 * uPlume * smoothstep(1.0, 2.6, r));
  em += vec3(1.0, 0.36, 0.08) * uHeatGlow * 0.27 * (1.0 - 0.5 * uPlume) * exp(-(0.45 + 0.4 * uPlume) * max(p.y, 0.0)) / (1.0 + (0.15 + 0.6 * uPlume) * r * r) * (0.3 + 1.2 * crease);
  if (uPlume > 0.001){
    float low = exp(-max(p.y, 0.0) * 0.8) / (1.0 + r * r * 0.5);
    em += vec3(1.0, 0.32, 0.06) * uPlume * uHeatGlow * 0.4 * low * crease * (0.4 + 1.2 * fxDetail.x);
    float sunward = smoothstep(-1.6, 2.2, dot(p.xz - vec2(0.35 * max(p.y - 2.0, 0.0), 0.0), vec2(-0.83, -0.56)) + (fxDetail.z - 0.5) * 3.0);
    em += vec3(0.5, 0.31, 0.17) * uPlume * smoothstep(1.5, 5.5, p.y) * sunward * (1.0 - crease) * (0.3 + 1.4 * fxDetail.w) * 0.45;
  }
  em += albedo * vec3(0.45, 0.28, 0.15) * heal;
  emission = (em + hot) * (sigmaT + 0.04) + hot * 2.2 * fire * smoothstep(0.1, 0.65, x);
}
`;

  const SOURCE = `
uniform float uImpact;
uniform float uBeamOn;
uniform float uChargeS;
uniform float uAfter;
uniform vec4 uSlagPos[${SLAG_SMOKE}];
uniform vec4 uSlagPrev[${SLAG_SMOKE}];
uniform vec4 uFire[4];
uniform vec4 uCFire[5];
${JETS_GLSL}
vec2 plumeAxis(float y){ y = max(y, 0.0); return vec2(0.35 + 0.12 * y + 0.0105 * y * y, -2.45 - 0.04 * y); }
float plumeRad(float y){ return 1.1 + 0.17 * max(y, 0.0); }
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  float r = length(p.xz);
  vec2 rad = p.xz / max(r, 1e-3);
  vec2 tang = vec2(-rad.y, rad.x);
  float n1 = gnoise(p * 1.45 + vec3(0.0, -t * 1.5, 0.0));
  float n2 = gnoise(p * 2.9 + 13.0 + t * 0.7);
  float n3 = gnoise(vec3(rad * 3.3, t * 0.9 + r * 0.2));
  if (uChargeS > 0.05 && uImpact < 0.0 && p.y < 0.45){
    float lane = smoothstep(0.22, 0.5, gnoise(vec3(rot2(r * 0.42) * rad * 3.1, 4.1)));
    float flow = smoothstep(-0.1, 0.45, gnoise(vec3(rad * 7.0, r * 1.9 + t * 5.0)));
    float m = lane * flow * smoothstep(8.2, 6.4, r) * smoothstep(3.6, 4.6, r) * smoothstep(0.28, 0.02, p.y);
    s.z += 0.75 * m * uChargeS * dt;
    addVel.xz -= rad * 7.0 * m * uChargeS * dt;
    addVel.y += 0.8 * m * uChargeS * dt;
  }
  if (uImpact > 0.0 && uImpact < 0.95){
    const vec3 DJ[5] = vec3[5](vec3(1.0, 1.1, 0.0), vec3(0.6, 0.45, 0.16), vec3(1.0, 1.45, 0.0), vec3(0.75, 0.7, 0.07), vec3(0.95, 0.55, 0.02));
    for (int j = 0; j < 5; j++){
      vec2 d = JA[j].xy;
      float along = dot(p.xz, d);
      float u = uImpact - JB[j].y - DJ[j].z;
      if (along < 1.2 || u <= 0.0) continue;
      float quick = 1.0 + 0.35 * sin(float(j) * 2.7 + 0.6);
      float R = 2.6 + JB[j].x * 1.2 * quick * (1.0 - exp(-u * 4.6));
      if (along > R + 0.6) continue;
      float across = dot(p.xz, vec2(-d.y, d.x)) - 0.45 * sin(along * 0.9 + JB[j].w * 5.0) - 0.25 * sin(along * 2.6 + float(j));
      float wide = (0.2 + JA[j].z * along * 0.62) * (1.0 + 0.9 * n1);
      float q = saturate(along / R);
      float hgt = JB[j].z * DJ[j].y * (0.4 + 1.7 * q * q) * (0.6 + 0.4 * JA[j].w) + 0.55 * n2 + 0.14;
      float m = smoothstep(wide, wide * 0.3, abs(across)) * smoothstep(R + 0.5, R - 1.5, along) * smoothstep(1.2, 2.3, along)
              * smoothstep(hgt, hgt * 0.35, p.y);
      if (m <= 0.001) continue;
      float k = exp(-u * 3.4) * (0.5 + 0.5 * JA[j].w);
      float wander = 0.7 * gnoise(vec3(p.xz * 0.75, t * 2.3 + float(j) * 4.1));
      float ray = smoothstep(-0.35, 0.5, gnoise(vec3((across + wander) / (0.3 + along * 0.14) * 1.8, along * 0.7 - t * 9.0, float(j) * 3.7)) + 0.35 * n2);
      float grain = smoothstep(-0.35, 0.35, n2 + 0.55 * n1 + 0.4 * gnoise(p * 4.3 - vec3(d.x, 0.0, d.y) * t * 6.0));
      s.z = max(s.z, 5.6 * DJ[j].x * m * k * ray * grain);
      vec3 target = vec3(d.x, 0.0, d.y) * (8.0 + 12.0 * q) * quick * (0.55 + 0.45 * JA[j].w) * (1.0 + 0.5 * n3);
      target.y = (0.8 + 8.0 * q * q) * JB[j].z;
      vec3 curl = vec3(gnoise(p * 2.6 + t * 3.0), gnoise(p * 2.6 + 17.0 - t * 2.0), gnoise(p * 2.6 + 31.0 + t * 2.5));
      addVel += (target + curl * 8.0 - vel) * m * k * min(1.0, 16.0 * dt);
      s.x = max(s.x, 0.32 * m * k * smoothstep(2.0, 0.0, along - 2.6));
    }
  }
  if (uImpact > 0.02 && uImpact < 0.7){
    const vec4 BL[3] = vec4[3](vec4(0.55, 4.7, 1.9, 0.09), vec4(2.8, 4.3, 1.5, 0.17), vec4(4.75, 5.0, 1.2, 0.12));
    for (int b = 0; b < 3; b++){
      vec4 B = BL[b];
      float u = uImpact - B.w;
      if (u <= 0.0) continue;
      vec2 dir = vec2(cos(B.x), sin(B.x)), c = dir * (B.y + 1.4 * u);
      vec3 rel = p - vec3(c.x, 0.3, c.y);
      float al = dot(rel.xz, dir), ac = dot(rel.xz, vec2(-dir.y, dir.x));
      float d = length(vec3(al / 1.45, rel.y * 1.45, ac / 0.8)) / (B.z * (0.35 + 0.65 * smoothstep(0.0, 0.22, u))) + 0.55 * n1 + 0.32 * n2
        + 0.4 * gnoise(p * 3.3 - vec3(dir.x, 0.6, dir.y) * t * 4.0);
      float m = smoothstep(1.0, 0.35, d);
      if (m <= 0.001) continue;
      float env = smoothstep(0.0, 0.1, u) * exp(-u * 3.2);
      float finger = smoothstep(-0.25, 0.35, gnoise(vec3(ac * 2.6 + 0.6 * n2, rel.y * 2.4, al * 0.55 - t * 5.5 + float(b) * 9.0)));
      s.z = max(s.z, 3.4 * m * env * (0.25 + 0.75 * finger) * smoothstep(-0.22, 0.22, n1 + 0.6 * n2 + 0.55 * gnoise(p * 4.1 + t)));
      vec3 throw_ = vec3(dir.x * 4.5, 8.8 + 3.0 * n3, dir.y * 4.5) + vec3(n1, n2, n3) * 10.0;
      addVel += (throw_ - vel) * m * env * min(1.0, 14.0 * dt);
    }
  }
  float ue = uImpact - ${(T_ESC - T_IMPACT).toFixed(3)};
  if (ue > 0.0 && ue < 0.75){
    const vec4 BE[3] = vec4[3](vec4(0.12, 3.8, 2.1, 0.0), vec4(3.55, 4.2, 2.35, 0.08), vec4(5.15, 3.6, 1.9, 0.16));
    for (int b = 0; b < 3; b++){
      vec4 B = BE[b];
      float u = ue - B.w;
      if (u <= 0.0) continue;
      vec2 dir = vec2(cos(B.x), sin(B.x)), c = dir * (B.y + 1.2 * u);
      vec3 rel = p - vec3(c.x, 0.4, c.y);
      float al = dot(rel.xz, dir), ac = dot(rel.xz, vec2(-dir.y, dir.x));
      float d = length(vec3(al / 1.3, rel.y * 1.15, ac / 0.85)) / B.z + 0.55 * n1 + 0.32 * n2;
      float m = smoothstep(1.0, 0.35, d);
      if (m <= 0.001) continue;
      float env = smoothstep(0.0, 0.06, u) * exp(-u * 2.3);
      float finger = smoothstep(-0.25, 0.35, gnoise(vec3(ac * 2.2 + 0.6 * n2, al * 1.6, rel.y * 0.6 - t * 5.0 + float(b) * 7.0)));
      s.z = max(s.z, 3.4 * m * env * (0.3 + 0.7 * finger) * smoothstep(-0.2, 0.24, n1 + 0.6 * n2 + 0.55 * gnoise(p * 3.7 + t)));
      vec3 throw_ = vec3(dir.x * 3.0, 12.0 + 3.0 * n3, dir.y * 3.0) + vec3(n1, n2, n3) * 9.0;
      addVel += (throw_ - vel) * m * env * min(1.0, 14.0 * dt);
    }
  }
  if (ue > 0.0 && ue < 0.45){
    for (int j = 0; j < 3; j++){
      vec2 d = JA[j].xy;
      float along = dot(p.xz, d);
      float R = 3.2 + 3.6 * (1.0 - exp(-ue * 5.0));
      if (along < 2.0 || along > R + 0.5) continue;
      float across = dot(p.xz, vec2(-d.y, d.x)) - 0.5 * sin(along * 1.3 + JB[j].w * 3.0);
      float m = smoothstep(0.35 + 0.16 * along * (1.0 + n1), 0.1, abs(across)) * smoothstep(R + 0.4, R - 1.2, along) * smoothstep(2.0, 2.9, along)
              * smoothstep(0.5 + along * 0.22 + 0.4 * n2, 0.15, p.y);
      if (m <= 0.001) continue;
      float k = exp(-ue * 5.0);
      float ray = smoothstep(-0.3, 0.45, gnoise(vec3(across / (0.25 + along * 0.12) * 2.4, along * 0.7 - t * 9.0, float(j) * 5.1)) + 0.3 * n2);
      s.z = max(s.z, (j == 1 ? 2.4 : 5.0) * m * k * ray * smoothstep(-0.3, 0.3, n2 + 0.6 * n1));
      addVel += (vec3(d.x * 9.0, 2.0 + 0.9 * along, d.y * 9.0) - vel) * m * k * min(1.0, 14.0 * dt);
    }
  }
  if (uBeamOn > 0.01 && uImpact > 0.75 && r > 1.4 && r < 4.2 && p.y < 1.1){
    for (int g = 0; g < 3; g++){
      float ph = t * (1.55 + 0.47 * float(g)) + float(g) * 0.37, i = floor(ph), f = fract(ph);
      if (f > 0.55) continue;
      float an = fract(sin(i * 12.9898 + float(g) * 78.233) * 43758.5453) * TAU;
      vec2 d = vec2(cos(an), sin(an));
      vec2 q = vec2(dot(p.xz, d) - 2.5, dot(p.xz, vec2(-d.y, d.x)));
      float m = smoothstep(0.85, 0.2, length(q * vec2(1.0, 1.3)) + 0.35 * n2) * smoothstep(1.1, 0.3, p.y);
      if (m <= 0.001) continue;
      float env = smoothstep(0.0, 0.05, f) * smoothstep(0.55, 0.3, f) * uBeamOn;
      s.z = max(s.z, 4.8 * m * env * smoothstep(-0.35, 0.25, n1 + 0.6 * n2));
      vec3 throw_ = vec3(d.x * (4.0 + 3.0 * n3), 9.0 + 5.0 * n1, d.y * (4.0 + 3.0 * n3));
      addVel += (throw_ - vel) * m * env * min(1.0, 14.0 * dt);
    }
  }
  if (uBeamOn > 0.01 && uImpact > 0.55 && p.z < 2.5){
    for (int b = 0; b < 2; b++){
      float ph = (uImpact - 0.55) * (b == 0 ? 1.15 : 0.92) + float(b) * 0.47, i = floor(ph), u = fract(ph) / (b == 0 ? 1.15 : 0.92);
      if (u > 0.55) continue;
      float h1 = fract(sin(i * 91.7 + float(b) * 37.3) * 43758.5453), h2 = fract(h1 * 57.31);
      float an = 3.14159265 * (b == 0 ? 1.02 + 0.4 * h1 : 1.98 - 0.4 * h1);
      vec2 dir = vec2(cos(an), sin(an)), c = dir * (2.7 + 0.9 * h2 + 1.5 * u);
      vec3 rel = p - vec3(c.x, 0.5, c.y);
      float d = length(rel * vec3(1.0, 1.1, 1.0)) / (1.5 + 0.9 * h2) + 0.5 * n1 + 0.3 * n2;
      float m = smoothstep(1.0, 0.35, d);
      if (m <= 0.001) continue;
      float env = smoothstep(0.0, 0.07, u) * smoothstep(0.55, 0.2, u) * uBeamOn;
      s.z = max(s.z, (3.2 + 1.8 * h2) * m * env * smoothstep(-0.25, 0.2, n1 + 0.6 * n2 + 0.55 * gnoise(p * 3.5 + t)));
      vec3 throw_ = vec3(dir.x * 3.0, 10.5 + 5.0 * h2 + 3.0 * n3, dir.y * 3.0) + vec3(n1, n2, n3) * 9.0;
      addVel += (throw_ - vel) * m * env * min(1.0, 14.0 * dt);
    }
  }
  if (uImpact > 0.05 && uImpact < 3.4 && r > 2.2 && p.y < 4.5 && s.z > 0.06){
    vec3 q = p * 1.6 + vec3(0.0, -t * 2.2, 0.0);
    addVel += vec3(gnoise(q + 3.0), 0.55 * gnoise(q + 11.0), gnoise(q + 29.0)) * 28.0 * smoothstep(2.2, 3.0, r) * dt;
    s.z *= exp(-0.9 * smoothstep(-0.1, -0.55, gnoise(p * 2.4 + vec3(t * 1.3, -t * 2.6, 0.0))) * smoothstep(3.0, 4.0, r) * dt * 8.0);
  }
  if (uBeamOn > 0.02){
    const vec4 VENT[3] = vec4[3](vec4(2.9, 1.15, 0.95, 0.0), vec4(1.75, 2.85, 0.55, 2.1), vec4(-1.35, -3.0, 0.72, 4.2));
    for (int v = 0; v < 3; v++){
      vec4 V = VENT[v];
      float d = length(p.xz - V.xy) + 0.25 * n1;
      if (d > V.z) continue;
      float m = smoothstep(V.z, V.z * 0.2, d) * smoothstep(1.0, 0.25, p.y) * smoothstep(0.04, 0.16, uImpact);
      float puff = smoothstep(-0.12, 0.45, n1 + 0.6 * n2 + 0.6 * gnoise(vec3(V.w, t * 2.4, 0.5)));
      s.z += 30.0 * m * puff * dt;
      s.x = max(s.x, 0.85 * m * puff * smoothstep(0.0, 0.5, n2 + 0.2));
      addVel.y += 10.5 * m * puff * dt;
      addVel.xz += (vec2(-V.y, V.x) / length(V.xy) * 3.2 - rad * 0.8) * m * dt;
      expand += 1.4 * m * puff * smoothstep(-0.4, 0.6, n2);
    }
    for (int j = 0; j < 3; j += 2){
      vec2 d = JA[j].xy;
      float along = dot(p.xz, d), across = dot(p.xz, vec2(-d.y, d.x));
      if (along < 2.5) continue;
      float m2 = exp(-sq((along - 4.6 - 0.9 * n3) / 0.7) - sq(across / (0.35 + 0.12 * along))) * smoothstep(0.36, 0.0, p.y);
      s.z += 4.0 * m2 * smoothstep(-0.05, 0.5, n1) * dt;
      addVel.xz += d * 7.0 * m2 * dt;
      addVel.y += 2.2 * m2 * dt;
    }
    float cm = smoothstep(1.75, 0.9, r) * uBeamOn;
    s.z *= exp(-9.0 * cm * dt);
    s.x *= exp(-4.0 * cm * dt);
    addVel.xz += (rad * 9.0 + tang * 7.0) * cm * dt;
    float back = smoothstep(0.25, 0.7, uImpact) * uBeamOn;
    if (back > 0.0){
      float in_ = smoothstep(2.0, 2.8, r) * smoothstep(7.4, 6.0, r) * smoothstep(1.35, 0.5, p.y);
      addVel.xz += (-rad * 6.0 + tang * 3.0) * in_ * back * dt;
      float up = exp(-sq((r - 1.95 - 0.3 * n3) / 0.6)) * smoothstep(9.8, 7.6, p.y) * (0.55 + 0.45 * smoothstep(-0.3, 0.4, n3));
      addVel.y += (10.0 - vel.y) * up * back * min(1.0, 2.6 * dt);
      addVel.xz += tang * 2.6 * up * back * dt;
      float lobe = smoothstep(0.12, 0.55, gnoise(vec3(rad * 1.7, t * 0.35 + 3.0)) + 0.2 * n1);
      float feed = smoothstep(2.6, 3.4, r) * smoothstep(5.5, 4.3, r) * smoothstep(0.46, 0.06, p.y) * lobe;
      s.z = min(s.z + 9.0 * feed * back * smoothstep(-0.3, 0.4, n2) * dt, 3.0);
    }
  }
  if (uAfter > -1.9){
    float cs = uAfter + 1.9;
    float k = smoothstep(0.0, 0.8, cs) * exp(-max(cs - 4.2, 0.0) * 0.1);
    const vec4 PV[5] = vec4[5](vec4(0.6, 0.25, 0.85, 1.0), vec4(-0.8, -0.8, 0.62, 0.75), vec4(-2.1, 0.8, 0.5, 0.6), vec4(1.5, -1.7, 0.45, 0.55), vec4(-0.2, 1.8, 0.42, 0.45));
    for (int v = 0; v < 5; v++){
      vec4 V = PV[v];
      float fv = float(v);
      float d = length(p.xz - V.xy) + n2 * 0.4;
      float m = smoothstep(V.z, V.z * 0.2, d) * smoothstep(1.2, 0.2, p.y);
      if (m <= 0.001) continue;
      float flick = smoothstep(-0.35, 0.35, gnoise(vec3(fv * 9.7 + 1.3, cs * 1.7 + fv * 1.7, 0.5)) + 0.12);
      float puff = smoothstep(-0.45, 0.35, n1 + 0.5 * gnoise(vec3(p.xz * 1.8, t * 2.8 + fv)));
      float amt = V.w * (0.4 + 0.6 * flick) * k;
      float handOver = 1.0 - smoothstep(-0.8, -0.2, uAfter);
      s.z = min(s.z + 4.0 * m * puff * amt * handOver * dt, 0.8);
      s.x = max(s.x, 1.8 * m * amt * smoothstep(-0.2, 0.5, n2));
      addVel.y += 6.0 * m * amt * dt;
      addVel.xz += vec2(n1, n2) * 2.5 * m * dt;
    }
    vec2 axis = plumeAxis(p.y) + 0.45 * vec2(sin(t * 1.9 - p.y * 0.8), cos(t * 1.5 + p.y * 0.6));
    float d = length(p.xz - axis) / plumeRad(p.y) + 0.35 * n2;
    float chim = exp(-d * d) * k * smoothstep(11.0, 9.0, p.y);
    if (chim > 0.02){
      float up = 5.2 - 0.12 * p.y;
      vec3 target = vec3(up * (0.12 + 0.021 * p.y) + 2.8 * n1, up + 2.4 * n3, -0.022 * up + 2.8 * n2);
      addVel += (target - vel) * chim * min(1.0, 5.0 * dt);
      s.x = max(s.x, 0.7 * chim * smoothstep(2.0, 0.3, p.y));
    }
    float gust = smoothstep(-0.3, 0.35, gnoise(vec3(p.xz * 0.9, t * 1.3)) + 0.5 * n1);
    s.z = max(s.z, 0.45 * k * (1.0 - smoothstep(-0.8, -0.2, uAfter)) * (0.3 + 0.7 * gust) * smoothstep(1.7, 0.6, length(p.xz - plumeAxis(0.5))) * smoothstep(1.2, 0.3, p.y));
  }
  if (uAfter > -0.65){
    float since = uAfter + 0.65;
    if (since < 0.45) s.z *= exp(-4.0 * dt * smoothstep(4.5, 2.5, r) * smoothstep(0.8, 2.2, p.y)
                                * (1.0 - smoothstep(1.5, 0.8, length(p.xz - plumeAxis(p.y)) / plumeRad(p.y))));
    s.z *= exp(-((1.0 + 1.2 * smoothstep(5.0, 8.0, p.y)) * smoothstep(0.02, -0.4, gnoise(p * 1.3 + vec3(-t * 1.1, -t * 2.6, 0.0))) * smoothstep(1.0, 2.5, p.y)
                 + 0.08 * smoothstep(3.0, 7.0, p.y) + 1.5 * smoothstep(7.8, 10.6, p.y)) * dt);
  }
  if (uAfter > -0.3 && p.y > 1.4 && s.z > 0.05){
    vec3 q = p * 0.85 - vec3(0.0, t * 2.4, 0.0);
    addVel += vec3(gnoise(q), 0.5 * gnoise(q + 19.0), gnoise(q + 41.0)) * 18.0 * smoothstep(1.4, 3.0, p.y) * dt;
    vec3 q2 = p * 2.1 - vec3(t * 0.7, t * 3.1, 0.0);
    addVel += vec3(gnoise(q2 + 5.0), 0.6 * gnoise(q2 + 23.0), gnoise(q2 + 47.0)) * 13.0 * smoothstep(1.6, 3.4, p.y) * dt;
  }
  for (int i = 0; i < ${SLAG_SMOKE}; i++){
    float rr = uSlagPos[i].w;
    if (rr <= 0.0) continue;
    vec3 a = uSlagPrev[i].xyz, b = uSlagPos[i].xyz;
    vec3 ab = b - a, ap = p - a;
    float h = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float heat = uSlagPrev[i].w;
    vec3 off = ap - ab * h;
    bool splash = heat < 0.0;
    if (splash) off.y *= 2.6;
    float d = length(off) + (splash ? 0.3 : 0.09) * n2;
    if (d > rr) continue;
    float m = saturate(1.0 - d / rr);
    float clump = smoothstep(-0.3, 0.4, gnoise(p * 1.3 + vec3(float(i) * 7.1, -t * 1.4, 0.0)));
    s.z = max(s.z, (splash ? 1.3 : 2.4) * m * (0.5 + 0.7 * clump) * smoothstep(0.02, 0.34, rr));
    s.x = max(s.x, 1.7 * m * max(heat, 0.0) * clump);
    if (splash) addVel.xz += vec2(n1, n2) * 16.0 * m * dt;
  }
  for (int i = 0; i < 4; i++){
    float k = uFire[i].w;
    if (k <= 0.0) continue;
    vec3 d = p - uFire[i].xyz;
    if (dot(d, d) > 1.3) continue;
    for (int j = 0; j < 2; j++){
      vec2 off = rot2(float(i) * 1.9) * (j == 0 ? vec2(0.24, -0.09) : vec2(-0.19, 0.2));
      vec3 q = d - vec3(off.x, 0.02, off.y);
      float fl = smoothstep(-0.3, 0.45, gnoise(vec3(float(i) * 3.1 + float(j) * 5.7, t * 12.0, 0.7)));
      float m = smoothstep(1.0, 0.25, length(q * vec3(3.6, 2.6, 3.6)) + 0.35 * n2) * k * (j == 0 ? 1.0 : 0.65);
      s.x = max(s.x, 2.4 * m * (0.25 + 0.75 * fl));
      s.z = max(s.z, 0.3 * m * (1.0 - smoothstep(-1.3, -0.75, uAfter)) * step(uAfter, -1.0));
      addVel.y += (3.0 + 4.0 * fl - vel.y) * m * min(1.0, 12.0 * dt);
      addVel.xz += vec2(n1, n2) * 10.0 * m * dt;
    }
  }
  for (int i = 0; i < 5; i++){
    float k = uCFire[i].w;
    if (k <= 0.0) continue;
    vec3 d = p - uCFire[i].xyz;
    if (dot(d, d) > 4.0) continue;
    for (int j = 0; j < 3; j++){
      vec2 off = rot2(float(i) * 2.3 + float(j) * 2.1) * vec2(0.34 + 0.12 * float(j), 0.0);
      vec3 q = d - vec3(off.x, 0.08 * float(j), off.y);
      float fl = smoothstep(-0.35, 0.4, gnoise(vec3(float(i) * 3.7 + float(j) * 5.1, t * (9.0 + float(j)), 0.3)));
      float m = smoothstep(1.0, 0.2, length(q * vec3(2.5, 1.9, 2.5)) + 0.55 * n2) * k * (j == 0 ? 1.0 : 0.7);
      s.x = max(s.x, 2.6 * m * (0.15 + 0.85 * fl));
      s.z = max(s.z, 0.12 * m * (1.0 - smoothstep(-1.3, -0.75, uAfter)));
      addVel.y += (3.5 + 4.5 * fl - vel.y) * m * min(1.0, 12.0 * dt);
      addVel.xz += vec2(n1, n2) * 12.0 * m * dt;
    }
  }
  float inPlume = smoothstep(1.5, 0.8, length(p.xz - plumeAxis(p.y)) / plumeRad(p.y)) * smoothstep(-1.7, -1.3, uAfter);
  float inner = mix(0.34, 1.0, smoothstep(3.5, 4.5, r));
  if (uImpact > 0.2 && uAfter < -0.6) s.z *= exp(-4.0 * inner * smoothstep(3.6, 2.4, r) * smoothstep(1.0, 0.35, p.y) * dt);
  if (uImpact > 1.1){
    float nearSide = smoothstep(-0.5, 2.5, p.z + 2.0 * n3) * smoothstep(6.4, 4.0, r + 1.5 * n1) * smoothstep(2.4, 1.0, p.y);
    s.z *= exp(-1.7 * inner * nearSide * dt);
  }
  if (uImpact > 0.6){
    float rn = r + 1.2 * n3;
    float settle = 0.25 * smoothstep(6.4, 8.6, rn) + 0.45 * smoothstep(5.2, 7.2, rn) * smoothstep(2.0, 4.0, p.y);
    settle += 1.4 * smoothstep(-0.2, 0.8, uAfter) * smoothstep(2.9, 4.2, rn) * smoothstep(3.8, 1.2, p.y);
    settle += 3.0 * smoothstep(-0.5, 0.35, uAfter) * smoothstep(1.8, 3.2, rn) * smoothstep(4.5, 2.0, p.y) * smoothstep(-0.45, 0.25, gnoise(p * vec3(0.8, 2.3, 0.8) + vec3(t * 0.45, 0.0, 0.0)));
    settle += 0.85 * smoothstep(0.8, -2.8, p.x + 1.2 * n3) * smoothstep(1.8, 3.6, rn) * smoothstep(5.0, 2.5, p.y);
    settle += 1.6 * smoothstep(-0.4, 0.5, uAfter) * smoothstep(3.0, 4.4, rn) * smoothstep(0.35, 1.0, p.y);
    settle += 2.0 * smoothstep(-0.7, -0.3, uAfter) * smoothstep(-0.8, -2.6, p.x) * smoothstep(2.6, 3.8, rn) * smoothstep(0.8, 1.8, p.y);
    settle += 3.0 * smoothstep(-1.0, -0.6, uAfter) * smoothstep(-1.2, -3.0, p.x) * smoothstep(2.6, 3.8, rn) * smoothstep(3.5, 5.0, p.y);
    s.z *= exp(-(settle * inner + 4.5 * inPlume * smoothstep(-1.0, -0.3, uAfter) * smoothstep(0.5, 1.6, p.y)) * dt);
  }
  if (uImpact > 0.5 && s.z > 0.05){
    addVel.x += 1.6 * dt * smoothstep(0.1, 1.3, p.y);
    if (uAfter > -0.4){
      addVel.x += (1.6 * smoothstep(1.0, 5.0, p.y) + 2.6 * smoothstep(3.0, 10.0, p.y)) * (1.0 - 0.7 * inPlume) * dt;
      addVel.z += 0.8 * dt * smoothstep(3.0, 7.5, p.y) * (0.5 + n3);
      s.z *= exp(-1.3 * smoothstep(6.5, 10.0, p.y) * smoothstep(-0.35, 0.3, n2 + 0.7 * n3) * dt);
    }
  }
  if (uAfter > -0.3 && p.y < 2.4 && r > 2.6 && r < 8.2){
    float tatter = smoothstep(-0.2, 0.28, gnoise(vec3((p.x - t * 0.8) * 0.42, p.y * 0.9, p.z * 0.55 + t * 0.1)) + 0.3 * n1 + 0.15 * n2);
    float where_ = (0.6 + 0.4 * smoothstep(-3.0, 2.0, p.x - 0.3 * p.z)) * smoothstep(8.2, 6.4, r) * smoothstep(2.6, 3.6, r) * smoothstep(2.3, 0.4, p.y);
    where_ *= 1.0 - 0.9 * smoothstep(-0.5, 1.5, p.z) * smoothstep(5.5, 3.0, abs(p.x)) * smoothstep(9.5, 7.0, p.z);
    s.z = max(s.z, 0.27 * tatter * where_ * smoothstep(-0.3, 0.5, uAfter));
  }
  float edge = smoothstep(7.6, 8.7, max(abs(p.x), abs(p.z))) + smoothstep(9.3, 11.4, p.y);
  s.z *= exp(-edge * 9.0 * dt);
}
`;
  FX.defineMaterial('hardpan', {
    tile: 3.2, relief: 0.048,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = pwarp(pwarp(uv, 4, 0.07, 103u), 17, 0.012, 105u);
  vec4 plate = pcell(w, 5, 107u, 1.0), shard = pcell(pwarp(w, 11, 0.022, 109u), 13, 111u, 1.0), tiny = pcell(pwarp(w, 23, 0.008, 110u), 37, 112u, 1.0);
  float big = pfbm(uv, 3, 5, 115u), mid = pfbm(uv, 11, 4, 116u), fine = pfbm(uv, 64, 3, 117u);
  float gv = pvalue(uv, 7, 119u), gap = 0.006 + 0.052 * gv * gv;
  float crack = (1.0 - smoothstep(gap * 0.25, gap, plate.w)) * smoothstep(-0.32, 0.02, pfbm(uv, 9, 3, 121u));
  float second = (1.0 - smoothstep(0.004, 0.022, shard.w)) * smoothstep(0.46, 0.72, pvalue(uv, 6, 123u) + (plate.z - 0.5) * 0.4);
  float hair = (1.0 - smoothstep(0.003, 0.02, tiny.w)) * smoothstep(0.62, 0.82, pvalue(uv, 11, 125u));
  float drift = smoothstep(0.0, 0.3, pfbm(uv, 4, 5, 127u));
  crack *= 1.0 - 0.85 * drift; second *= 1.0 - drift; hair *= 1.0 - drift;
  vec4 st = pcell(pwarp(uv, 31, 0.014, 131u), 47, 133u, 1.0);
  float lag = smoothstep(-0.02, 0.28, pfbm(uv, 7, 4, 135u));
  float size = 0.08 + 0.26 * fract(st.z * 5.7) * fract(st.z * 5.7);
  float stone = smoothstep(size, size * 0.55, st.x + 0.08 * pfbm(uv, 160, 2, 137u)) * step(1.0 - 0.3 * lag, fract(st.z * 7.31));
  float dome = stone * sqrt(max(0.0, 1.0 - st.x * st.x / max(size * size, 1e-4)));
  float curl = exp(-plate.w * 9.0) * (0.06 + 0.14 * fract(plate.z * 7.7)) * (1.0 - crack);
  height = 0.5 + big * 0.14 + mid * 0.05 + fine * 0.05 + (plate.z - 0.5) * 0.13 + curl - crack * 0.44 - second * 0.16 - hair * 0.07 + dome * 0.24;
  vec3 c = mix(vec3(0.34, 0.215, 0.115), vec3(0.52, 0.37, 0.215), saturate(0.5 + big * 1.2 + (plate.z - 0.5) * 0.55));
  c = mix(c, c * 1.16, exp(-plate.w * 9.0) * (1.0 - crack));
  c = mix(c, vec3(0.5, 0.34, 0.17), drift * 0.75);
  c *= 0.9 + 0.3 * fine + 0.22 * mid;
  c = mix(c, vec3(0.1, 0.06, 0.035), max(crack * 0.9, max(second * 0.62, hair * 0.3)));
  c = mix(c, vec3(0.3, 0.18, 0.1) * (0.45 + 1.1 * fract(st.z * 3.7)), stone * 0.85);
  albedo = c;
  rough = 0.86 + 0.1 * crack;
  ao = 1.0 - 0.6 * crack - 0.28 * second - 0.1 * hair;
}`,
  });

  const CSPAN = 9, CRES = 384;
  function craterMap() {
    const h2 = (x, y) => {
      let v = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
      v = Math.imul(v ^ (v >>> 13), 1103515245);
      return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
    };
    const mixn = (x, y, fx, fy) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      return lerp(lerp(h2(ix, iy), h2(ix + 1, iy), fx), lerp(h2(ix, iy + 1), h2(ix + 1, iy + 1), fx), fy);
    };
    const quint = (f) => f * f * f * (f * (f * 6 - 15) + 10);
    const vn = (x, y) => mixn(x, y, quint(x - Math.floor(x)), quint(y - Math.floor(y)));
    const vfbm = (x, y) => 0.5 + (vn(x, y) - 0.5) * 0.5 + (vn(x * 2.03 + 7.1, y * 2.03 + 7.1) - 0.5) * 0.25;
    const step3 = (f) => { const t = sat((f - 0.5) * 3 + 0.5); return t * t * (3 - 2 * t); };
    const vblk = (x, y) => mixn(x, y, step3(x - Math.floor(x)), step3(y - Math.floor(y)));
    const out = new Float32Array(CRES * CRES);
    for (let j = 0; j < CRES; j++) {
      for (let i = 0; i < CRES; i++) {
        const x = ((i + 0.5) / CRES) * 2 * CSPAN - CSPAN, z = ((j + 0.5) / CRES) * 2 * CSPAN - CSPAN;
        const r = Math.max(Math.hypot(x, z), 1e-3), dx = x / r, dz = z / r;
        const az = Math.atan2(dz, dx) < 0 ? Math.atan2(dz, dx) + TAU : Math.atan2(dz, dx);
        const nearPipe = Math.exp(-(((az - 3.46) / 0.4) ** 2));
        const CR = lerp(Math.min(Math.max(3.8 + 1.6 * jetWeight(az) + (vfbm(dx * 1.3 + 8, dz * 1.3 + 2) - 0.5) * 3.0 + (vn(dx * 3.1 + 4, dz * 3.1 + 7) - 0.5) * 1.1, 3.1), 5.8), 3.85, nearPipe);
        const rn = r * (1 - (vfbm(dx * 2.1 + 3, dz * 2.1 + 3) - 0.5) * 0.55 - (vn(dx * 7.3 + 1, dz * 7.3 + 4) - 0.5) * 0.2);
        const along = (k) => dx * Math.cos(JET[k][0]) + dz * Math.sin(JET[k][0]);
        const breach = Math.max(smoothstep(0.9, 0.985, along(0)), smoothstep(0.93, 0.99, along(2)), smoothstep(0.95, 0.995, along(1)));
        let bowl = -1.15 * Math.max(0, 1 - (rn / CR) ** 2);
        bowl -= 0.45 * breach * smoothstep(CR * 0.55, CR * 0.95, rn) * (1 - smoothstep(CR * 0.95, CR * 1.75, rn));
        const xl = rn - CR * 1.08;
        const lip = Math.exp(-((xl / (xl > 0 ? 0.85 : 0.38)) ** 2));
        const c = Math.cos(0.6), s = Math.sin(0.6), wx = vn(x * 0.9, z * 0.9) * 0.8, wz = vn(x * 0.9 + 5, z * 0.9 + 5) * 0.8;
        const bk = vblk((c * x - s * z) * 1.55 + wx, (s * x + c * z) * 1.55 + wz);
        const far = smoothstep(-0.3, 0.55, -dz), near = smoothstep(0.25, 0.85, dz);
        const bk2 = vblk((c * x + s * z) * 3.6 - wz, (c * z - s * x) * 3.6 + wx);
        const heap = smoothstep(0.36, 0.68, vfbm(dx * 2.4 + 11, dz * 2.4 + 4) + 0.35 * (vn(dx * 6.1 + 2, dz * 6.1 + 9) - 0.5));
        const outer = smoothstep(CR * 1.0, CR * 1.15, rn);
        const sector = 0.12 + 1.2 * smoothstep(0.4, 0.62, vfbm(dx * 1.6 + 5.3, dz * 1.6 + 9.1) + 0.3 * (vn(dx * 4.3 + 2.2, dz * 4.3 + 0.7) - 0.5));
        const rim = lip * (0.22 + (0.72 * bk + 0.55 * bk2 * bk2) * outer + 0.14 * bk2) * (0.2 + 1.7 * heap) * (0.45 + 0.85 * vfbm(x * 0.42 + 2, z * 0.42 + 2)) * (1 - 0.9 * breach) * (1 - 0.6 * near) * (1 - 0.75 * nearPipe) * sector;
        let h = bowl * (1.38 - 0.42 * smoothstep(-0.15, 0.75, dz)) + Math.min(rim, 0.72 + 0.18 * far);
        const clodW = smoothstep(CR * 0.55, CR * 0.85, rn) * (1 - smoothstep(CR * 1.3, CR * 1.75, rn)) * (1 - 0.7 * nearPipe);
        const open = 1 - 0.75 * corridor(x, z);
        if (clodW > 0) h += ((vblk((c * x - s * z) * 2.3 + wx * 2.1, (s * x + c * z) * 2.3 + wz * 2.1) - 0.5) * 0.19
          + (vn((c * x + s * z) * 4.6 + wz * 3.1, (c * z - s * x) * 4.6 + wx * 3.1) - 0.5) * 0.035) * clodW * open;
        const out_ = smoothstep(CR * 1.05, CR * 1.35, rn) * (1 - smoothstep(CR * 1.3, CR * 2.1, rn));
        if (out_ > 0) h += out_ * smoothstep(0.45, 0.9, jetWeight(az + (vn(x * 0.6, z * 0.6) - 0.5) * 0.5)) * (0.1 + 0.45 * vblk(x * 2.2 + 3, z * 2.2 + 7) * vfbm(x * 0.9, z * 0.9)) * (1 - 0.8 * nearPipe);
        h += (vblk(x * 1.15 + 9, z * 1.15 + 9) - 0.45) * 0.34 * smoothstep(CR, CR * 1.3, r) * (1 - smoothstep(CR * 1.3, 7.4, r)) * open;
        h += (vn(x * 2.3, z * 2.3) - 0.5) * 0.11 * (1 - smoothstep(2, 7.5, r));
        if (h > 0.12) h = lerp(h, 0.12 + (h - 0.12) * 0.18, corridor(x, z));
        out[j * CRES + i] = h * (1 - smoothstep(7.5, 8.8, r));
      }
    }
    return out;
  }
  const corridor = (x, z) => smoothstep(2.7, 3.3, z) * (1 - smoothstep(7.6, 8.4, z)) * (1 - smoothstep(0.9, 1.5, Math.abs(x - 0.16 * z)));
  const craterAt = (map, x, z) => {
    if (Math.abs(x) >= CSPAN - 0.05 || Math.abs(z) >= CSPAN - 0.05) return 0;
    const tx = ((x + CSPAN) / (2 * CSPAN)) * CRES - 0.5, tz = ((z + CSPAN) / (2 * CSPAN)) * CRES - 0.5;
    const ix = Math.max(Math.floor(tx), 0), iz = Math.max(Math.floor(tz), 0), fx = tx - ix, fz = tz - iz, k = iz * CRES + ix;
    return lerp(lerp(map[k], map[k + 1], fx), lerp(map[k + CRES], map[k + CRES + 1], fx), fz);
  };
  const DISPLACE = `
uniform sampler2D uCraterTex;
uniform float uCrater;
float fxDisplace(vec2 p){
  if (uCrater <= 0.001 || max(abs(p.x), abs(p.y)) >= ${(CSPAN - 0.05).toFixed(2)}) return 0.0;
  vec2 t = (p + ${CSPAN.toFixed(1)}) / ${(2 * CSPAN).toFixed(1)} * ${CRES.toFixed(1)} - 0.5;
  ivec2 i = max(ivec2(floor(t)), ivec2(0)); vec2 f = t - vec2(i);
  float a = texelFetch(uCraterTex, i, 0).r, b = texelFetch(uCraterTex, i + ivec2(1, 0), 0).r;
  float c = texelFetch(uCraterTex, i + ivec2(0, 1), 0).r, d = texelFetch(uCraterTex, i + ivec2(1, 1), 0).r;
  float an = atan(p.y, p.x);
  float lag = 0.5 + 0.3 * sin(an * 3.0 + 1.7) + 0.2 * sin(an * 7.0 + 0.4 + length(p) * 0.9);
  return smoothstep(0.0, 1.0, (uCrater - 0.42 * min(length(p) / 6.5, 1.0) - 0.12 * lag) / 0.46) * mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`;

  const LAYOUT = `
const vec3 ROAD[14] = vec3[14](vec3(-300.0, -4.0, -0.0882), vec3(-232.0, -10.0, -0.0164), vec3(-178.0, -6.0, -0.0278), vec3(-142.0, -12.5, -0.0565), vec3(-116.0, -9.5, -0.049), vec3(-91.0, -15.0, -0.0814), vec3(-73.0, -13.0, 0.2303), vec3(-58.0, -7.4, 0.2429), vec3(-45.0, -6.2, -0.075), vec3(-34.0, -9.2, -0.1073), vec3(-24.5, -8.4, 0.2057), vec3(-16.5, -5.6, 0.4857), vec3(-10.5, -1.6, 0.64), vec3(-6.5, 0.8, 0.6));
vec2 fxRoadX(float z){
  z = clamp(z, ROAD[0].x, ROAD[13].x);
  int i = 0;
  for (int k = 1; k < 13; k++) if (z >= ROAD[k].x) i = k;
  vec3 a = ROAD[i], b = ROAD[i + 1];
  float h = b.x - a.x, t = (z - a.x) / h, t2 = t * t, t3 = t2 * t;
  float x = (2.0 * t3 - 3.0 * t2 + 1.0) * a.y + (t3 - 2.0 * t2 + t) * h * a.z + (-2.0 * t3 + 3.0 * t2) * b.y + (t3 - t2) * h * b.z;
  float dx = ((6.0 * t2 - 6.0 * t) * a.y + (3.0 * t2 - 4.0 * t + 1.0) * h * a.z + (-6.0 * t2 + 6.0 * t) * b.y + (3.0 * t2 - 2.0 * t) * h * b.z) / h;
  return vec2(x, dx);
}
const int NWASH = 7;
const vec4 WSEG[31] = vec4[31](vec4(-110.0, -188.0, -72.0, -136.0), vec4(-72.0, -136.0, -48.0, -104.0), vec4(-48.0, -104.0, -39.0, -76.0), vec4(-39.0, -76.0, -27.0, -54.0), vec4(-27.0, -54.0, -28.0, -33.0), vec4(-28.0, -33.0, -39.0, -15.0), vec4(-39.0, -15.0, -55.0, 1.0), vec4(-55.0, 1.0, -84.0, 14.0), vec4(-84.0, 14.0, -130.0, 30.0), vec4(78.0, -128.0, 46.0, -99.0), vec4(46.0, -99.0, 22.0, -80.0), vec4(22.0, -80.0, 4.0, -66.0), vec4(4.0, -66.0, -11.0, -62.0), vec4(-11.0, -62.0, -27.0, -54.0), vec4(96.0, -36.0, 61.0, -29.0), vec4(61.0, -29.0, 41.0, -10.0), vec4(41.0, -10.0, 36.0, 14.0), vec4(36.0, 14.0, 47.0, 44.0), vec4(47.0, 44.0, 72.0, 70.0), vec4(-74.0, -58.0, -57.0, -52.0), vec4(-57.0, -52.0, -44.0, -57.0), vec4(-44.0, -57.0, -38.0, -64.0), vec4(-66.0, -24.0, -52.0, -27.0), vec4(-52.0, -27.0, -41.0, -22.0), vec4(-41.0, -22.0, -33.0, -28.0), vec4(40.0, -52.0, 27.0, -61.0), vec4(27.0, -61.0, 21.0, -72.0), vec4(21.0, -72.0, 21.0, -80.0), vec4(-2.0, -98.0, -7.0, -84.0), vec4(-7.0, -84.0, -4.0, -72.0), vec4(-4.0, -72.0, -9.0, -62.0));
const vec3 WRUN[7] = vec3[7](vec3(0.0, 9.0, 4.6), vec3(9.0, 14.0, 3.0), vec3(14.0, 19.0, 2.6), vec3(19.0, 22.0, 1.3), vec3(22.0, 25.0, 1.1), vec3(25.0, 28.0, 1.2), vec3(28.0, 31.0, 1.0));
const vec4 WBOX[7] = vec4[7](vec4(-141.6, -199.6, -15.4, 41.6), vec4(-37.0, -138.0, 88.0, -44.0), vec4(26.4, -45.6, 105.6, 79.6), vec4(-82.3, -72.3, -29.7, -43.7), vec4(-74.1, -36.1, -24.9, -13.9), vec4(12.8, -88.2, 48.2, -43.8), vec4(-17.0, -106.0, 6.0, -54.0));
vec2 fxWashWarp(vec2 p){
  return vec2(p.x + 2.6 * sin(p.y * 0.11 + 1.4 * sin(p.x * 0.07 + 0.5)) + 1.1 * sin(p.y * 0.31 + p.x * 0.17 + 2.0) + 0.5 * sin(p.y * 0.77 - p.x * 0.41),
              p.y + 2.4 * sin(p.x * 0.097 + 1.3 * sin(p.y * 0.061 + 2.1)) + 1.0 * sin(p.x * 0.29 - p.y * 0.13) + 0.45 * sin(p.x * 0.83 + p.y * 0.37 + 1.0));
}
vec3 fxWash(int k, vec2 w){
  vec3 r = WRUN[k];
  float d = 1e9;
  for (int i = int(r.x); i < int(r.y); i++){
    vec4 g = WSEG[i];
    vec2 v = g.zw - g.xy;
    float t = clamp(dot(w - g.xy, v) / dot(v, v), 0.0, 1.0);
    d = min(d, length(w - g.xy - v * t));
  }
  float half_ = r.z * 0.5 * (0.85 + 0.45 * sin(w.x * 0.13 + float(k) * 2.0) * sin(w.y * 0.11 + 1.0));
  float bar = r.z > 2.0 ? exp(-sq((d - 0.15 * half_) / (0.3 * half_))) * smoothstep(0.05, 0.3, sin(w.x * 0.21 + w.y * 0.17 + float(k)) * sin(w.y * 0.13 - w.x * 0.08)) : 0.0;
  return vec3(d, half_, bar);
}
`;
  const HEIGHT = LAYOUT + `
const vec4 LEDGE[8] = vec4[8](vec4(-34.0, -44.0, 2.75, 19.0), vec4(26.0, -53.0, 0.35, 20.0), vec4(-52.0, -78.0, 2.45, 25.0), vec4(44.0, -96.0, 0.15, 27.0), vec4(-58.0, -22.0, 2.3, 14.0), vec4(1.0, -66.0, 0.05, 13.0), vec4(34.0, -70.0, 0.3, 13.0), vec4(-22.0, -126.0, 2.95, 24.0));
const vec2 LEDGE2[8] = vec2[8](vec2(3.2, 0.7), vec2(2.6, 2.9), vec2(3.9, 4.1), vec2(3.4, 1.3), vec2(2.1, 5.2), vec2(1.9, 2.0), vec2(2.4, 3.6), vec2(2.7, 0.2));
float fxMesaF(vec2 p, int oct){
  vec2 q = p + 9.0 * vec2(tfbm(p * 0.022 + 4.0, 3), tfbm(p * 0.022 + 9.0, 3));
  return tfbm(q * 0.0125 + 2.3, oct);
}
float fxBox(vec2 p, vec2 c, vec2 h, float ang, float r){
  vec2 cs = vec2(cos(ang), sin(ang)), q = p - c;
  q = vec2(dot(q, cs), dot(q, vec2(-cs.y, cs.x)));
  vec2 a = abs(q) - h + r;
  return -(length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - r);
}
float fxHeight(vec2 p){
  vec2 w = p + 13.0 * vec2(tfbm(p * 0.035 + 1.7, 3), tfbm(p * 0.035 + 8.3, 3));
  float lw = length(w), near_ = smoothstep(16.0, 35.0, lw), mid = smoothstep(28.0, 80.0, lw);
  float h = 0.025 * tfbm(p * 0.25, 4) + near_ * (0.3 * tfbm(p * 0.055, 4) + 0.22 * tdunes(p * 0.07, vec2(1.0, 0.45)));
  h += mid * (1.9 * tfbm(p * 0.017 + 4.0, 4) + 0.45 * tfbm(p * 0.07 + 2.0, 3));
  h += smoothstep(18.0, 30.0, lw) * 0.14 * smoothstep(0.05, 0.4, tfbm(p * 0.19 + 21.0, 3));
  float dm = smoothstep(0.04, 0.2, tfbm(p * 0.012 + 5.3, 3));
  vec2 q = p + 16.0 * vec2(tfbm(p * 0.028 + 2.0, 3), tfbm(p * 0.028 + 7.0, 3));
  float br = smoothstep(-0.15, 0.25, tfbm(p * 0.05 + 3.0, 3));
  h += mid * dm * br * 1.7 * tdunes(q * 0.028, vec2(1.0, 0.35));
  vec2 j = p + 1.6 * vec2(tfbm(p * 0.16 + 1.0, 3), tfbm(p * 0.16 + 6.0, 3));
  for (int k = 0; k < 8; k++){
    vec4 g = LEDGE[k];
    vec2 t = vec2(cos(g.z), sin(g.z)), n = vec2(-t.y, t.x);
    if (dot(n, g.xy) < 0.0) n = -n;
    float u = dot(j - g.xy, t), v = dot(j - g.xy, n);
    if (abs(u) > g.w || v < -5.0 || v > 30.0) continue;
    float ph = LEDGE2[k].y;
    float s = v - 2.4 * sin(u * 0.17 + ph) - 1.1 * sin(u * 0.41 + 2.0 * ph) + 0.6 * tfbm(p * 0.28, 3);
    float ends = 1.0 - smoothstep(0.62, 1.0, abs(u) / g.w);
    float run = smoothstep(-0.2, 0.14, tfbm(p * 0.09 + 11.0 + float(k), 3));
    float amp = LEDGE2[k].x * ends * (0.08 + 0.92 * run);
    float step_ = 0.64 * smoothstep(-1.0, 1.0, s) + 0.36 * smoothstep(-0.9, 0.9, s - 3.0 - 1.4 * tfbm(p * 0.12 + 3.0, 2));
    float back = exp(-max(s - 3.0, 0.0) / 11.0) * (1.0 - smoothstep(16.0, 24.0, s));
    float foot = 0.22 * exp(-sq((s + 1.5) / 1.3)) * (1.0 - smoothstep(-0.2, 0.3, s));
    h += amp * (step_ * back + foot);
  }
  if (p.y < -6.0){
    vec2 rx = fxRoadX(p.y);
    float rd = abs(p.x - rx.x) / sqrt(1.0 + rx.y * rx.y);
    float road = (1.0 - smoothstep(2.0, 6.0, rd)) * smoothstep(14.0, 30.0, lw);
    float graded = near_ * 0.3 * tfbm(p * 0.055, 4) + mid * 1.9 * tfbm(p * 0.017 + 4.0, 4) - 0.15;
    h = mix(h, graded, road);
  }
  vec2 ww = fxWashWarp(p);
  for (int k = 0; k < 7; k++){
    vec4 bx = WBOX[k];
    if (ww.x < bx.x || ww.y < bx.y || ww.x > bx.z || ww.y > bx.w) continue;
    vec3 wd = fxWash(k, ww);
    float e = wd.x - wd.y + 0.45 * tfbm(p * 0.6, 3);
    float depth = WRUN[k].z > 2.0 ? 1.0 : 0.55;
    h -= near_ * depth * ((1.0 - smoothstep(-0.6, 0.9, e)) * (1.0 - 0.6 * wd.z) - 0.16 * exp(-sq((e - 1.5) / 0.9)));
  }
  float band = smoothstep(62.0, 105.0, length(p)) * (0.28 + 0.72 * smoothstep(12.0, 60.0, abs(p.x - 0.12 * p.y)));
  float d = -60.0, Hm = 0.0;
  bool pick = false, far3 = false;
  if (band > 0.001){
    float fv = fxMesaF(p, 4), e2 = 2.0;
    vec2 grad = vec2(fxMesaF(p + vec2(e2, 0.0), 4) - fv, fxMesaF(p + vec2(0.0, e2), 4) - fv) / e2;
    float gap = exp(-sq(sq((p.x + 2.0) / 44.0))) * smoothstep(80.0, 125.0, -p.y);
    float level = 0.052 + (1.0 - band) * 0.22 + 0.9 * gap;
    d = clamp((fv - level) / max(length(grad), 0.0055), -60.0, 60.0);
    d = mix(d, min(d, -30.0), 1.0 - smoothstep(-0.1, -0.02, fxMesaF(p, 2) - level));
    Hm = 17.0 + 6.0 * tnoised(p * 0.007 + 3.0).x;
  }
  d -= 40.0 * (1.0 - smoothstep(0.85, 1.15, length((p - vec2(-58.0, -250.0)) / vec2(22.0, 55.0))));
  float db = fxBox(p, vec2(-66.0, -112.0), vec2(13.0, 8.0), 0.35, 4.0) + 2.5 * tfbm(p * 0.09 + 31.0, 3);
  if (db > d){ d = db; Hm = 13.5; pick = true; }
  float db2 = fxBox(p, vec2(36.0, -163.0), vec2(17.0, 9.0), -0.12, 4.0) + 3.0 * tfbm(p * 0.08 + 61.0, 3);
  if (db2 > d){ d = db2; Hm = 17.5; pick = true; }
  float db3 = fxBox(p, vec2(-66.0, -234.0), vec2(17.0, 8.0), 0.3, 4.0) + 2.5 * tfbm(p * 0.09 + 17.0, 3);
  if (db3 > d){ d = db3; Hm = 14.5; pick = true; far3 = true; }
  if (!pick) d -= 34.0 * (1.0 - smoothstep(0.0, 0.2, band));
  if (d > -45.0){
    vec2 fw = p + 5.5 * vec2(tfbm(p * 0.085 + 1.0, 3), tfbm(p * 0.085 + 4.0, 3));
    d += 3.2 * (tridge(p * 0.085, 3) - 0.45)
       + (far3 ? 0.25 : 1.0) * (0.1 + 1.35 * smoothstep(-0.15, 0.3, tfbm(p * 0.045 + 3.0, 3))) * (tridge(fw * 0.21 + 5.0, 2) - 0.45);
    float top = Hm + 0.6 * tfbm(p * 0.09, 3) + 2.4 * smoothstep(5.0, 7.0, d + 2.0 * tfbm(p * 0.06 + 8.0, 3));
    float cb = 0.47 * Hm, mh;
    if (far3){
      float u3 = dot(p - vec2(-66.0, -234.0), vec2(0.955, 0.296)) + 2.0 * tfbm(p * 0.13 + 7.0, 3);
      top = Hm + 1.5 + 0.35 * tfbm(p * 0.09, 3) - 3.4 * smoothstep(5.0, 8.5, u3) - 1.9 * exp(-sq((u3 + 5.5) / 2.6))
          - 2.2 * (1.0 - smoothstep(-14.5, -11.0, u3));
      cb = 0.42 * (Hm + 1.5);
    }
    if (d > -1.1) mh = cb + (top - cb) * (far3 ? smoothstep(-1.6, 1.8, d) : 0.7 * smoothstep(-1.1, 0.3, d) + 0.3 * smoothstep(1.8, 3.0, d));
    else {
      float dt = -d - 1.1, u = clamp(dt / (cb * 2.1), 0.0, 1.0);
      mh = cb * pow(1.0 - u, 1.55);
      float rib = tridge(p * 0.19 + 2.0, 3);
      mh -= 0.22 * cb * smoothstep(0.25, 0.75, rib) * smoothstep(0.0, 0.25, u) * (1.0 - smoothstep(0.6, 0.95, u));
    }
    mh *= smoothstep(0.0, 0.012, pick ? 1.0 : band);
    if (mh > 0.0) h = mix(h, max(h, mh + 0.3 * h), smoothstep(0.0, 1.5, mh));
  }
  return h;
}
`;

  const BURNS = [[-6.6, 11.6, 2.2], [4.8, 12.8, 1.15], [10.2, 8.4, 0.55], [-11.0, 8.0, 2.6]];
  const POLES = [[-11.21, -19.5], [-11.26, -41.5], [-13.65, -63.5], [-19.34, -85.5], [-15.3, -107.5], [-15.42, -129.5],
    [-15.44, -151.5], [-10.65, -173.5], [-11.13, -195.5], [-13.64, -217.5], [-14.06, -239.5], [-12.38, -261.5]];
  const POLE_H = 8.6;
  const GROVES = [];
  const WASH_BEDS = [[4.6, [[-110, -188], [-72, -136], [-48, -104], [-39, -76], [-27, -54], [-28, -33], [-39, -15], [-55, 1], [-84, 14], [-130, 30]]],
    [3.0, [[78, -128], [46, -99], [22, -80], [4, -66], [-11, -62], [-27, -54]]], [2.6, [[96, -36], [61, -29], [41, -10], [36, 14], [47, 44], [72, 70]]]];
  const vegMask = (x, z) => {
    const r = Math.hypot(x, z);
    if (r < 6.8) return 0;
    if (z > 4 && r < 36) return 0.95;
    const wx = x + 2.6 * Math.sin(z * 0.11 + 1.4 * Math.sin(x * 0.07 + 0.5)) + 1.1 * Math.sin(z * 0.31 + x * 0.17 + 2.0) + 0.5 * Math.sin(z * 0.77 - x * 0.41);
    const wz = z + 2.4 * Math.sin(x * 0.097 + 1.3 * Math.sin(z * 0.061 + 2.1)) + 1.0 * Math.sin(x * 0.29 - z * 0.13) + 0.45 * Math.sin(x * 0.83 + z * 0.37 + 1.0);
    let e = 1e9;
    for (const [w, pts] of WASH_BEDS) {
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, az] = pts[i], vx = pts[i + 1][0] - ax, vz = pts[i + 1][1] - az;
        const t = Math.max(0, Math.min(1, ((wx - ax) * vx + (wz - az) * vz) / (vx * vx + vz * vz)));
        e = Math.min(e, Math.hypot(wx - ax - vx * t, wz - az - vz * t) - w * 0.5);
      }
    }
    return e < 0 ? 0.04 : 0.66 + 0.8 * Math.exp(-(((e - 1.5) / 2.0) ** 2));
  };
  const strip = (pts, w) => pts.slice(1).map((p, i) => [pts[i][0], pts[i][1], p[0], p[1], w]);
  const VEG_PATHS = [
    ...strip([[0.8, -6.5], [-1.6, -10.5], [-5.6, -16.5], [-8.4, -24.5], [-9.2, -34], [-6.2, -45], [-7.4, -58], [-13, -73], [-15, -91], [-9.5, -116], [-12.5, -142]], 4.8),
    ...strip([[11.5, 44], [8.6, 26], [7, 17], [5.4, 11], [4, 7.4], [2.6, 5.2]], 3.0), ...strip([[-13, 44], [-9.4, 27], [-6.8, 18], [-5.2, 12], [-4.2, 8], [-2.9, 5.3]], 3.0),
  ];
  const ROAD_KEEP = [[-1.2, -10, 2.6], [-4.6, -15, 2.6], [-6.8, -20, 2.6], [-8.6, -26, 2.6], [-9.3, -32, 2.6], [-8.2, -40, 2.6], [-6.2, -46, 2.6], [-6.4, -53, 2.6],
    [-9.4, -63, 2.6], [-13.2, -73, 2.6], [-11.2, -19.5, 1.2], [-11.3, -41.5, 1.2], [-13.7, -63.5, 1.2]];
  const FOOTS = [[-8.1, -2.4, 1.1], [-10.6, 1.3, 0.9], [7.8, -4.6, 1.3], [12.7, 7.1, 1.5], [-12.9, 6.6, 1.5], [10.6, -1.9, 0.55], [-6.7, 4.4, 0.75],
    [-9.8, 5.6, 0.65], [12.6, 0.8, 0.55], [-9.2, 8.6, 1.0], [9.6, 9.4, 1.0], [9.6, 1.6, 0.8], [-13.2, -8.6, 1.9], [11.6, -11.0, 1.6], [-12.8, -5.0, 0.7], [12.6, -8.0, 0.7]];
  const CABLES = [
    [[-5.7, -2.4], [-8.2, -4.5], [-10.5, -4.2], [-12.5, -4.9]], [[4.7, -4.3], [6.3, -6.9], [9.9, -6.8], [12.3, -7.8]],
    [[5.8, -2.3], [6.6, -3.7], [7.4, -3.9]], [[6.2, 0.5], [7.3, 2.0], [8.6, 1.4], [9.3, 1.7]], [[-4.3, -4.5], [-6.3, -7.6], [-9.7, -7.1], [-11.7, -8.3]],
  ];
  const CABLE_SEGS = CABLES.flatMap((c) => c.slice(1).map((b, i) => [...c[i], ...b]));
  const bounds2 = (pts, pad) => [[0, 1].map((k) => Math.min(...pts.map((p) => p[k])) - pad), [0, 1].map((k) => Math.max(...pts.map((p) => p[k])) + pad)];
  const CABLE_BOX = bounds2(CABLES.flat(), 1.0), POLE_BOX = bounds2(POLES, 2.5);
  const GROVE_SET = GROVES.length ? GROVES : [[4000, 4000, 'juniper', 0.01, 0]];
  const GROVE_BOX = bounds2(GROVE_SET.map((g) => [g[0], g[1]]), 2.5 * Math.max(...GROVE_SET.map((g) => g[3])) + 0.6);
  const GROVE_LEN = Math.max(...GROVE_SET.map((g) => 13.5 * g[3])) + 1.0;
  const ENV_GROUND = LAYOUT + `
const int NPROP = ${FOOTS.length};
const vec3 PROPS[NPROP] = vec3[NPROP](${FOOTS.map((v) => `vec3(${nums(v)})`).join(', ')});
const int NCABLE = ${CABLE_SEGS.length};
const vec4 CABLE[NCABLE] = vec4[NCABLE](${CABLE_SEGS.map((v) => `vec4(${nums(v)})`).join(', ')});
const int NPOLE = ${POLES.length};
const int NGROVE = ${GROVE_SET.length};
const vec4 GROVE[NGROVE] = vec4[NGROVE](${GROVE_SET.map((g) => `vec4(${nums(g.slice(0, 2))}, ${(1.25 * g[3]).toFixed(2)}, ${(13.5 * g[3]).toFixed(1)})`).join(', ')});
const vec2 POLE[NPOLE] = vec2[NPOLE](${POLES.map((v) => `vec2(${nums(v)})`).join(', ')});
const vec2 CABLE_LO = vec2(${nums(CABLE_BOX[0])}), CABLE_HI = vec2(${nums(CABLE_BOX[1])});
const vec2 POLE_LO = vec2(${nums(POLE_BOX[0])}), POLE_HI = vec2(${nums(POLE_BOX[1])});
const vec2 GROVE_LO = vec2(${nums(GROVE_BOX[0])}), GROVE_HI = vec2(${nums(GROVE_BOX[1])});
const float GROVE_LEN = ${GROVE_LEN.toFixed(2)};
vec4 fxCell(vec2 c, uint salt){ return hashI4(uvec4(uvec2(ivec2(c) + 4096), salt, 7u)); }

vec3 fxBed(float y){
  const float T = 1.3;
  float i = floor(y / T);
  float a = (i + 0.78 * (hash11(i + 40.0) - 0.5)) * T;
  if (y < a){ i -= 1.0; a = (i + 0.78 * (hash11(i + 40.0) - 0.5)) * T; }
  float b = (i + 1.0 + 0.78 * (hash11(i + 41.0) - 0.5)) * T;
  if (y >= b){ i += 1.0; a = b; b = (i + 1.0 + 0.78 * (hash11(i + 41.0) - 0.5)) * T; }
  return vec3(i, (y - a) / (b - a), b - a);
}

float fxLine(float d, float w, float f){ return clamp((w - d) / f + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / f + 0.25); }

void fxTrack(vec2 p, vec2 a, vec2 b, float s0, inout vec3 best){
  vec2 v = b - a;
  float l = length(v), t = clamp(dot(p - a, v) / (l * l), 0.0, 1.0);
  vec2 q = p - a - v * t;
  float d = length(q);
  if (d < abs(best.x)) best = vec3(d * sign(v.x * q.y - v.y * q.x + 1e-6), s0 + t * l, atan(v.y, v.x));
}

void fxRuts(inout Surface s, vec2 p, float d, float along, vec2 perp, float k, float lod){
  float a = abs(d);
  if (a > 2.4 || k <= 0.0) return;
  k *= 0.45 + 0.55 * smoothstep(0.3, 0.55, nz(p * 0.23 + 0.7));
  float wob = (nz(p * 0.21 + 3.0) - 0.5) * 0.22;
  float rut = exp(-sq((a - 0.92 - wob) / 0.2)), berm = exp(-sq((a - 1.38 - wob) / 0.2)), crown = exp(-sq(d / 0.45));
  float soft = saturate(1.0 - lod * 3.0);
  s.albedo *= 1.0 + k * (-0.26 * rut + 0.14 * berm + 0.05 * crown);
  float near_ = saturate(1.0 - lod * 30.0);
  if (near_ > 0.0){
    float lug = smoothstep(0.1, 0.22, abs(fract(along * 5.5 + abs(a - 0.92) * 7.0) - 0.5));
    s.albedo *= 1.0 - 0.16 * rut * (1.0 - lug) * near_ * k;
  }
  float slope = (2.0 * (a - 0.92 - wob) * rut * 1.1 - (a - 1.38 - wob) * berm * 0.6) * sign(d) * k * soft;
  s.n = normalize(s.n + vec3(perp.x, 0.0, perp.y) * slope);
}

void fxClumps(inout Surface s, vec2 p, float lod, float fade, float nearBank, vec2 away, float lit){
  if (fade <= 0.0) return;
  vec2 side = vec2(-away.y, away.x);
  float bush = 0.0, shade = 0.0, stone = 0.0, sshade = 0.0;
  vec2 bq = vec2(0.0), sq_ = vec2(0.0);
  float brad = 1.0, srad = 1.0, dry = 0.0;
  const vec2 OFF[4] = vec2[4](vec2(0.0), vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(1.0, 1.0));
  vec2 g = p / 2.3;
  float fine = 1.0 - smoothstep(0.18, 0.42, lod);
  if (fine > 0.0){
    for (int k = 0; k < 4; k++){
      vec2 c = floor(g) - OFF[k];
      vec4 h = fxCell(c, 1u);
      vec2 m = (c + 0.15 + 0.7 * h.yz) * 2.3;
      float dens = 0.04 + 0.5 * smoothstep(0.42, 0.66, nz(m * 0.035 + 0.2)) + 0.45 * nearBank;
      if (h.x > dens) continue;
      float rad = 0.16 + 0.42 * h.w * h.w;
      vec2 q = p - m;
      float ragged = 1.0 + (nz(p * 1.7 + h.yz) - 0.5) * 1.2 + (nzr(p * 4.3 + h.zy) - 0.6) * 0.8 * saturate(1.0 - lod * 5.0);
      float cov = 1.0 - smoothstep(rad - lod, rad + lod, length(q) * ragged);
      if (cov > bush){ bush = cov; bq = q; brad = rad; dry = step(h.w, 0.4); }
      float al = dot(q, away), ac = dot(q, side), L = rad * 6.0;
      if (al > 0.0) shade = max(shade, 1.0 - smoothstep(0.7, 1.15, length(vec2((al - L * 0.42) / (L * 0.58), ac / (rad * 0.85 * ragged)))));
    }
    vec2 gs = p / 6.5;
    for (int k = 0; k < 4; k++){
      vec2 c = floor(gs) - OFF[k];
      vec4 h = fxCell(c, 2u);
      vec2 m = (c + 0.2 + 0.6 * h.yz) * 6.5;
      float dens = 0.55 * smoothstep(0.52, 0.72, nz(m * 0.019 + 5.1));
      if (h.x > dens) continue;
      float rad = 0.3 + 1.1 * h.w * h.w * h.w;
      vec2 q = p - m;
      float ragged = 1.0 + (nz(p * 0.9 + h.zy) - 0.5) * 0.8;
      float cov = 1.0 - smoothstep(rad - lod, rad + lod, max(abs(q.x * 0.9 + q.y * 0.45), abs(q.y * 0.9 - q.x * 0.45)) * ragged);
      if (cov > stone){ stone = cov; sq_ = q; srad = rad; }
      float al = dot(q, away), ac = dot(q, side), L = rad * 6.5;
      if (al > 0.0) sshade = max(sshade, 1.0 - smoothstep(0.8, 1.15, length(vec2((al - L * 0.4) / (L * 0.6), ac / (rad * 0.9 * ragged)))));
    }
  }
  float tone = nz(p * 0.6 + 0.1);
  vec3 live = mix(vec3(0.06, 0.058, 0.024), vec3(0.12, 0.125, 0.085), step(0.55, fract(brad * 37.0)));
  vec3 bushCol = mix(live, vec3(0.25, 0.165, 0.065), dry) * (0.7 + 0.7 * tone);
  bushCol *= mix(1.0, 0.45 + 1.1 * nzr(p * 7.0), saturate(1.0 - lod * 6.0));
  s.albedo = mix(s.albedo, bushCol, bush * (0.72 + 0.28 * nz(p * 2.6)) * fine * fade);
  s.albedo = mix(s.albedo, vec3(0.2, 0.1, 0.055) * (0.6 + 0.9 * tone), stone * fine * fade);
  float sh = max(shade * (1.0 - bush), sshade * (1.0 - stone));
  s.albedo *= mix(vec3(1.0), vec3(0.3, 0.44, 0.78), sh * fine * fade);
  vec3 dome = bush > stone ? vec3(bq.x, brad * 0.55, bq.y) : vec3(sq_.x, srad * 0.45, sq_.y);
  float solid = max(bush, stone) * fine * fade;
  if (solid > 0.0) s.n = normalize(mix(s.n, normalize(dome), solid * 0.85 * lit));
  float coarse = (1.0 - fine) * fade;
  if (coarse > 0.0){
    float clump = smoothstep(0.52, 0.7, nz(p * 0.09 + 0.6)) * (0.5 + 0.5 * smoothstep(0.42, 0.66, nz(p * 0.035 + 0.2))) + nearBank * 0.6;
    s.albedo *= mix(vec3(1.0), vec3(0.66, 0.68, 0.7), saturate(clump) * coarse * saturate(1.3 - lod * 0.5));
  }
}

float fxSite(inout Surface s, vec3 p, float lod){
  vec2 q = p.xz;
  float r = length(q);
  float worn = 0.0;
  if (r < 50.0 && q.y > 0.0){
    vec3 t = vec3(99.0, 0.0, 0.0);
    const vec2 A[6] = vec2[6](vec2(11.5, 44.0), vec2(8.6, 26.0), vec2(7.0, 17.0), vec2(5.4, 11.0), vec2(4.0, 7.4), vec2(2.6, 5.2));
    const vec2 B[6] = vec2[6](vec2(-13.0, 44.0), vec2(-9.4, 27.0), vec2(-6.8, 18.0), vec2(-5.2, 12.0), vec2(-4.2, 8.0), vec2(-2.9, 5.3));
    float sa = 0.0, sb = 0.0;
    for (int i = 0; i < 5; i++){
      if (abs(q.x - A[i].x) < 8.0) fxTrack(q, A[i], A[i + 1], sa, t);
      if (abs(q.x - B[i].x) < 8.0) fxTrack(q, B[i], B[i + 1], sb, t);
      sa += length(A[i + 1] - A[i]); sb += length(B[i + 1] - B[i]);
    }
    vec2 perp = vec2(-sin(t.z), cos(t.z));
    fxRuts(s, q, t.x, t.y, perp, smoothstep(5.6, 8.0, r), lod);
    worn = max(worn, 1.0 - smoothstep(1.3, 2.4, abs(t.x)));
  }
  worn = max(worn, smoothstep(10.5, 7.0, r + (nz(q * 0.14) - 0.5) * 4.0));
  if (r < 22.0){
    const vec2 WIND = vec2(0.912, 0.41);
    float drift = 0.0, side = 0.0;
    for (int i = 0; i < NPROP; i++){
      vec3 P = PROPS[i];
      vec2 d = q - P.xy;
      if (dot(d, d) > 36.0) continue;
      worn = max(worn, 1.0 - smoothstep(P.z * 1.1, P.z * 2.1, length(d)));
      float al = dot(d, WIND), ac = dot(d, vec2(-WIND.y, WIND.x));
      float wid = P.z * 1.05 - max(al, 0.0) * 0.3 + (nz(q * 0.9 + float(i) * 0.17) - 0.5) * 0.3;
      float m = smoothstep(P.z * 3.4, P.z * 0.9, al) * smoothstep(-P.z * 0.9, 0.0, al) * smoothstep(wid, wid * 0.35, abs(ac));
      if (m > drift){ drift = m; side = clamp(ac / max(wid, 0.1), -1.0, 1.0); }
    }
    if (drift > 0.001){
      vec3 sand = vec3(0.47, 0.31, 0.165) * (0.86 + 0.28 * nz(q * 2.1));
      s.albedo = mix(s.albedo, sand, drift * 0.7);
      s.rough = mix(s.rough, 0.92, drift);
      s.n = normalize(s.n + vec3(-WIND.y, 0.0, WIND.x) * side * drift * 0.45);
    }
    if (lod < 0.06){
      vec2 c = floor(q / 0.42);
      vec4 h = fxCell(c, 3u);
      if (h.x < 0.2 * worn){
        vec2 m = (c + 0.25 + 0.5 * h.yz) * 0.42, d = q - m;
        float an = h.w * 6.283;
        d = mat2(cos(an), -sin(an), sin(an), cos(an)) * d;
        vec2 ext = vec2(0.018 + 0.07 * fract(h.y * 7.0), 0.008 + 0.028 * fract(h.z * 5.0));
        float cov = fxLine(max(abs(d.x) - ext.x + ext.y, abs(d.y)), ext.y, lod);
        float kind = fract(h.x * 37.0);
        vec3 col = kind < 0.35 ? vec3(0.13, 0.05, 0.022) : kind < 0.55 ? vec3(0.16, 0.14, 0.12) : kind < 0.85 ? vec3(0.46, 0.34, 0.21) : vec3(0.018, 0.016, 0.015);
        s.albedo = mix(s.albedo, col, cov * 0.92);
        if (kind >= 0.35 && kind < 0.55){ s.metal = max(s.metal, cov * 0.2); s.rough = mix(s.rough, 0.65, cov); }
      }
    }
    if (all(greaterThan(q, CABLE_LO)) && all(lessThan(q, CABLE_HI))){
      vec2 away = -normalize(uWSunDir.xz);
      float dc = 1e3, ds = 1e3, sd = 0.0;
      for (int i = 0; i < NCABLE; i++){
        vec4 g = CABLE[i];
        vec2 v = g.zw - g.xy;
        float t = clamp(dot(q - g.xy, v) / dot(v, v), 0.0, 1.0);
        vec2 c = g.xy + v * t + vec2(-v.y, v.x) / length(v) * sin(t * 6.283) * 0.12;
        float d = length(q - c);
        if (d < dc){ dc = d; sd = dot(q - c, vec2(-v.y, v.x)) / length(v); }
        ds = min(ds, length(q - away * 0.13 - c));
      }
      float w = 0.036, f = max(lod, 0.008);
      float cab = fxLine(dc, w, f);
      s.albedo *= mix(vec3(1.0), vec3(0.35, 0.45, 0.7), fxLine(ds, w * 1.4, f) * (1.0 - cab) * 0.9);
      if (cab > 0.0){
        s.albedo = mix(s.albedo, vec3(0.016, 0.014, 0.013), cab);
        s.rough = mix(s.rough, 0.45, cab);
        s.n = normalize(mix(s.n, normalize(vec3(0.0, 1.0, 0.0) + vec3(away.y, 0.0, -away.x) * clamp(sd / w, -1.0, 1.0)), cab * 0.8));
      }
    }
  }
  return worn;
}

void fxCountry(inout Surface s, vec3 p, vec3 ng, float lod){
  vec2 q = p.xz;
  float r = length(q);
  float level = smoothstep(0.8, 0.95, ng.y);
  float valley = 1.0 - smoothstep(4.5, 7.0, p.y);
  float road = 0.0;
  if (q.y < -5.5 && abs(q.x) < 40.0){
    vec2 rx = fxRoadX(q.y);
    float nl = sqrt(1.0 + rx.y * rx.y), d = (q.x - rx.x) / nl;
    road = 1.0 - smoothstep(1.4, 2.6, abs(d));
    float fade = smoothstep(5.5, 8.0, r);
    s.albedo = mix(s.albedo, vec3(0.46, 0.32, 0.19) * (0.9 + 0.2 * nz(q * 0.7)), road * fade * 0.55);
    fxRuts(s, q, d, q.y, vec2(1.0, -rx.y) / nl, fade, lod);
    float shoulder = exp(-sq((abs(d) - 2.05 - (nz(q * 0.31) - 0.5) * 0.6) / 0.34)) * fade;
    if (shoulder > 0.001){
      s.albedo *= 1.0 - 0.28 * shoulder * (0.55 + 0.9 * nzr(q * 2.2));
      vec2 perp = vec2(1.0, -rx.y) / nl;
      s.n = normalize(s.n + vec3(perp.x, 0.0, perp.y) * sign(d) * (abs(d) - 2.05) * shoulder * 1.3);
    }
  }
  float e = 1e3, across = 0.0;
  vec2 ww = fxWashWarp(q);
  for (int k = 0; k < NWASH; k++){
    vec4 bx = WBOX[k];
    if (ww.x < bx.x || ww.y < bx.y || ww.x > bx.z || ww.y > bx.w) continue;
    vec3 wd = fxWash(k, ww);
    float ek = wd.x - wd.y;
    if (ek < e){ e = ek; across = wd.x; }
  }
  float bank = 0.0;
  if (e < 3.0){
    float j = e + (nz(q * 0.85) - 0.5) * 0.8;
    float low = (1.0 - smoothstep(2.6, 4.0, p.y)) * smoothstep(0.7, 0.88, ng.y);
    float bed = (1.0 - smoothstep(-0.2, 0.3, j)) * smoothstep(12.0, 18.0, r) * low;
    bank = exp(-sq((j - 0.75) / 0.65)) * smoothstep(12.0, 18.0, r) * low;
    float braid = nz(vec2(across * 0.9 + nz(q * 0.08) * 1.6, (q.x + q.y) * 0.04));
    vec3 sand = vec3(0.5, 0.36, 0.22) * (0.72 + 0.55 * braid) * (0.9 + 0.2 * nz(q * 2.6));
    s.albedo = mix(s.albedo, sand, bed * 0.85);
    s.rough = mix(s.rough, 0.9, bed);
    s.n = normalize(mix(s.n, ng, bed * 0.5));
    if (bed > 0.1 && lod < 0.1){
      vec3 w2 = worley2(q * 6.5);
      float peb = (1.0 - smoothstep(0.14, 0.3, w2.x)) * step(0.62, fract(w2.z * 5.0)) * bed * saturate(1.3 - lod * 13.0);
      s.albedo = mix(s.albedo, vec3(0.2, 0.13, 0.08) * (0.5 + fract(w2.z * 11.0)), peb);
      s.n = normalize(s.n + vec3(w2.z - 0.5, 0.0, fract(w2.z * 3.0) - 0.5) * peb);
    }
    s.albedo *= 1.0 - 0.18 * bank;
    e = max(e, 0.0);
  }
  float remote = smoothstep(95.0, 190.0, r) * level * (1.0 - road) * valley;
  if (remote > 0.0){
    float an = atan(q.x, q.y), lr = log(r);
    float tone = nz(vec2(an * 2.6 + (nz(q * 0.004) - 0.5) * 0.5, lr * 0.8)) + (nzr(vec2(an * 8.0, lr * 2.4)) - 0.6) * 0.4;
    s.albedo *= mix(vec3(1.0), mix(vec3(0.62, 0.6, 0.56), vec3(1.26, 1.18, 1.06), smoothstep(0.4, 0.6, tone)), remote);
  }
  vec2 away = -normalize(uWSunDir.xz);
  float climb = mix(smoothstep(0.74, 0.9, ng.y), level, smoothstep(2.6, 4.6, p.y));
  float fade = smoothstep(24.0, 44.0, r) * climb * (1.0 - road) * smoothstep(-0.3, 0.6, e) * valley;
  float swell = smoothstep(0.72, 0.86, ng.y) * (1.0 - smoothstep(0.955, 0.99, ng.y)) * smoothstep(20.0, 34.0, r)
              * (1.0 - smoothstep(2.6, 4.6, p.y)) * (1.0 - road);
  if (swell > 0.001) s.albedo *= mix(vec3(1.0), vec3(0.9, 0.77, 0.63) * (0.72 + 0.3 * nz(q * 0.31 + 0.7) + 0.26 * nzr(q * 1.3)), swell);
  float pave = smoothstep(0.54, 0.68, nz(q * 0.017 + 3.3) + (nz(q * 0.11) - 0.5) * 0.25) * smoothstep(20.0, 40.0, r) * level * (1.0 - road) * valley;
  s.albedo *= mix(vec3(1.0), vec3(0.7, 0.62, 0.58), pave);
  fxClumps(s, q, lod, fade, bank, away, smoothstep(0.02, 0.14, dot(ng, uWSunDir)));
  vec2 side = vec2(-away.y, away.x);
  float cast_ = 0.0, L = ${(POLE_H / 0.173).toFixed(1)};
  vec2 reach = away * (L + 2.0);
  if (all(greaterThan(q, POLE_LO + min(reach, vec2(0.0)))) && all(lessThan(q, POLE_HI + max(reach, vec2(0.0))))){
    for (int i = 0; i < NPOLE; i++){
      vec2 d = q - POLE[i];
      float al = dot(d, away);
      if (al < -0.5 || al > L + 2.0) continue;
      float ac = abs(dot(d, side)), w = 0.12 + al * 0.004 + lod * 0.5;
      cast_ = max(cast_, (1.0 - smoothstep(w * 0.5, w * 1.5, ac)) * min(1.0, 0.24 / w) * (1.0 - smoothstep(L * 0.8, L + 1.0, al)));
      vec2 e = d - away * (L - 2.3);
      float u = clamp(e.x, -0.95, 0.95);
      cast_ = max(cast_, (1.0 - smoothstep(0.1, 0.3 + lod, length(e - vec2(u, 0.0)))) * 0.8);
    }
  }
  vec2 long_ = away * GROVE_LEN;
  if (all(greaterThan(q, GROVE_LO + min(long_, vec2(0.0)))) && all(lessThan(q, GROVE_HI + max(long_, vec2(0.0))))){
    for (int i = 0; i < NGROVE; i++){
      vec4 g = GROVE[i];
      vec2 d = q - g.xy;
      float al = dot(d, away), ac = dot(d, side);
      if (al < -g.z || al > g.w + 1.0 || abs(ac) > g.z * 2.0 + 0.5) continue;
      float e = length(vec2((al - 0.5 * g.w) / (0.52 * g.w), ac / g.z)) + (nzr(q * 1.4) - 0.5) * 0.8;
      float trunk = (1.0 - smoothstep(0.08, 0.2 + lod, abs(ac))) * step(0.0, al) * step(al, g.w * 0.3);
      cast_ = max(cast_, max((1.0 - smoothstep(0.7, 1.15, e)) * 0.85, trunk * 0.8));
    }
  }
  s.albedo *= mix(vec3(1.0), vec3(0.34, 0.46, 0.78), cast_);
}
`;
  const GROUND_MOD = `
#include <noisetex>
#include <color>
uniform float uImpactAge, uHeat, uBeamPow, uTime, uBurn, uBurnGlow, uGain;
uniform sampler2D uLightVol, uScal;
uniform ivec3 uNHalf, uN; uniform ivec2 uTileHalf, uTile;
uniform vec3 uDomMin, uDomSize;
${JETS_GLSL}
float nz(vec2 p){ return textureLod(uNoise, vec3(p, 0.317), 0.0).b; }
float nzr(vec2 p){ return textureLod(uNoise, vec3(p, 0.731), 0.0).r; }
float boxAtlas(sampler2D s, vec3 g, ivec3 n, ivec2 tiles, int ch){
  g = clamp(g, vec3(0.5), vec3(n) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf; int z0 = int(zf), z1 = min(z0 + 1, n.z - 1);
  vec2 size = vec2(n.xy * tiles);
  float a = textureLod(s, (vec2(ivec2(z0 % tiles.x, z0 / tiles.x) * n.xy) + g.xy) / size, 0.0)[ch];
  float b = textureLod(s, (vec2(ivec2(z1 % tiles.x, z1 / tiles.x) * n.xy) + g.xy) / size, 0.0)[ch];
  return mix(a, b, fz);
}
float gSoot = 0.0;
uniform vec4 uArcSeg[8];
uniform float uArcI[8];
uniform vec4 uScorch[48];
uniform vec4 uChunk[64];
uniform int uNChunk;
uniform float uTipY, uTipPow;
float plumeSun(vec3 p){
  vec3 L = uWSunDir;
  vec3 ir = 1.0 / (L + vec3(equal(L, vec3(0.0))) * 1e-6);
  vec3 a0 = (uDomMin - p) * ir, a1 = (uDomMin + uDomSize - p) * ir;
  vec3 mn = min(a0, a1), mx = max(a0, a1);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.0)), t1 = min(min(mx.x, mx.y), mx.z);
  if (t1 <= t0) return 1.0;
  t1 = min(t1, t0 + 18.0);
  float ds = (t1 - t0) / 14.0, od = 0.0;
  for (int i = 0; i < 14; i++){
    vec3 q = (p + L * (t0 + (float(i) + 0.5) * ds) - uDomMin) / uDomSize;
    float edge = smoothstep(0.0, 0.14, min(q.x, 1.0 - q.x)) * smoothstep(0.0, 0.14, min(q.z, 1.0 - q.z));
    od += max(min(boxAtlas(uScal, q * vec3(uN), uN, uTile, 2), 1.4) - 0.1, 0.0) * edge;
  }
  return exp(-od * ds * 1.5);
}
float fxGroundShadow(vec3 p){
  float k = 1.0 - 0.82 * gSoot;
  if (uImpactAge <= 0.0) return k;
  return k * plumeSun(p);
}
const vec4 OCC[22] = vec4[22](vec4(-8.1, -2.4, 1.1, 2.9), vec4(-10.5, 1.3, 0.9, 2.3), vec4(7.8, -4.6, 1.3, 2.0), vec4(9.6, 1.6, 0.6, 2.6),
  vec4(-12.8, -5.0, 0.45, 5.0), vec4(12.6, -8.0, 0.45, 5.0), vec4(12.7, 7.1, 1.3, 1.6), vec4(-12.9, 6.6, 1.35, 2.8),
  vec4(-13.2, -8.6, 1.8, 3.2), vec4(11.6, -11.0, 1.6, 2.7), vec4(-6.6, 4.4, 0.6, 0.9),
  vec4(10.6, -1.9, 0.5, 0.9), vec4(-9.8, 5.6, 0.7, 1.7), vec4(12.6, 0.8, 0.65, 1.2), vec4(-9.2, 8.6, 1.2, 0.85), vec4(9.6, 9.4, 1.2, 0.85),
  vec4(-13.4, 14.2, 1.2, 1.3), vec4(14.3, 12.6, 0.9, 1.0), vec4(-25.0, 6.0, 2.3, 2.4), vec4(25.0, 3.0, 2.5, 2.6), vec4(-24.0, -17.0, 3.0, 3.2),
  vec4(23.0, -21.0, 3.4, 3.6));
${TOPPLE_GLSL}
float setShade(vec3 p, float H){
  float vis = 1.0;
  for (int i = 0; i < 22; i++){
    vec4 O = OCC[i];
    if (i == 4) O.w = max(O.w * cos(mastTopple(uImpactAge)), 1.0);
    float d = length(O.xy); vec2 u = O.xy / d;
    float along = dot(p.xz, u), across = abs(dot(p.xz, vec2(-u.y, u.x)));
    if (along < d - O.z * 0.3) continue;
    float len = O.w < H - 0.5 ? min(O.w * d / (H - O.w), 30.0) : 30.0;
    float w = O.z * along / d;
    vis *= 1.0 - 0.87 * smoothstep(w * 1.05, w * 0.7, across) * (1.0 - smoothstep(d + len * 0.6, d + len, along)) * smoothstep(d - O.z * 0.3, d + O.z * 0.4, along);
  }
  return vis;
}
float columnShade(vec3 p){
  float r = length(p.xz);
  float vis = setShade(p, 6.0);
  float rw = r + (nz(p.xz * 0.13) - 0.5) * 6.0 + (nz(p.xz * 0.37 + 0.6) - 0.5) * 2.5;
  float win = smoothstep(11.5, 5.0, rw) * smoothstep(0.6, 2.4, r);
  if (win > 0.001){
    vec3 L = vec3(0.0, clamp(1.2 + r * 0.2, 1.4, 6.0), 0.0) - p; float len = length(L); L /= len;
    float reach = clamp(len - 1.6, 0.0, 9.0);
    float od = 0.0, ds = reach / 6.0;
    for (int i = 0; i < 6; i++){
      vec3 q = (p + L * (float(i) + 0.5) * ds - uDomMin) / uDomSize;
      if (all(greaterThan(q, vec3(0.0))) && all(lessThan(q, vec3(1.0)))){
        float edge = smoothstep(0.0, 0.2, min(q.x, 1.0 - q.x)) * smoothstep(0.0, 0.2, min(q.z, 1.0 - q.z));
        od += max(min(boxAtlas(uScal, q * vec3(uN), uN, uTile, 2), 1.1) - 0.14, 0.0) * edge;
      }
    }
    vis *= exp(-od * ds * 1.25 * win);
  }
  return vis;
}
${ENV_GROUND}
void fxGroundMod(inout Surface s, vec3 p, vec3 ng, inout vec3 emission){
  vec3 emis0 = emission;
  float r = length(p.xz);
  vec3 dpdx = dFdx(p), dpdy = dFdy(p);
  float lod = length(fwidth(p.xz)) * 0.7;
  float mid = nz(p.xz * 0.11 + 1.7), flatness = smoothstep(0.86, 0.97, ng.y);
  float big = nz(p.xz * 0.021 + 0.4);
  s.albedo *= mix(1.0, 0.62 + 0.8 * smoothstep(0.36, 0.66, big), flatness);
  {
    float pn = gfbm(vec3(p.xz * uTPatch.x, 11.0), 5) + 0.25 * gfbm(vec3(p.xz * uTPatch.x * 6.0, 3.0), 3);
    float sandW = (1.0 - smoothstep(0.7, 1.0, smoothstep(-uTPatch.z, uTPatch.z, pn + uTPatch.y))) * flatness;
    float calm = sandW * (0.84 + 0.15 * smoothstep(0.34, 0.62, nz(p.xz * 0.16 + 4.4) + (nzr(p.xz * 0.5) - 0.6) * 0.3));
    s.n = normalize(mix(s.n, ng, calm));
    s.ao = mix(s.ao, 1.0, calm);
  }
  float worn = fxSite(s, p, lod);
  float apr = max(max(abs(p.x), abs(p.z)), (abs(p.x) + abs(p.z)) * 0.7071) + (nz(p.xz * 0.2) - 0.5) * 1.6;
  float sandy = flatness * smoothstep(6.4, 7.4, apr) * (1.0 - 0.92 * worn) * (1.0 - uCrater * smoothstep(9.0, 6.0, r));
  if (sandy > 0.001){
    float pn = gfbm(vec3(p.xz * uTPatch.x, 11.0), 3);
    sandy *= 1.0 - smoothstep(-uTPatch.z - 0.04, uTPatch.z * 0.4, pn + uTPatch.y);
  }
  if (sandy > 0.001){
    vec2 q = p.xz + (vec2(nz(p.xz * 0.06), nz(p.xz * 0.06 + 0.5)) - 0.5) * 4.5 + (vec2(nz(p.xz * 0.23 + 0.3), nz(p.xz * 0.23 + 0.8)) - 0.5) * 1.6
      + (vec2(nz(p.xz * 0.71 + 0.11), nz(p.xz * 0.71 + 0.57)) - 0.5) * 0.45;
    float ph = dot(q, vec2(0.91, 0.41)) * 16.0 + nz(q * 0.17) * 6.0 + nz(q * 0.6) * 1.6;
    float ph2 = dot(q, vec2(0.79, 0.61)) * 12.5 + nz(q * 0.14 + 0.37) * 7.0 + nz(q * 0.5) * 1.6;
    float other = smoothstep(0.42, 0.58, nz(p.xz * 0.21 + 7.7));
    float wave = mix(cos(ph + 0.7 * sin(ph)), cos(ph2 + 0.7 * sin(ph2)), other);
    float rip = wave * saturate(1.0 - lod * 15.0) * smoothstep(0.48, 0.72, nz(p.xz * 0.07 + 9.0)) * smoothstep(0.4, 0.62, nz(p.xz * 0.35 + 2.7))
      * (0.35 + 0.65 * smoothstep(0.36, 0.62, nz(p.xz * 0.9 + 1.9))) * sandy;
    float seg = smoothstep(0.42, 0.62, nz(vec2(dot(p.xz, vec2(-0.41, 0.91)) * 0.13, dot(p.xz, vec2(0.91, 0.41)) * 0.33) + 0.31));
    rip *= 0.15 + 0.85 * seg;
    s.n = normalize(s.n + vec3(0.91, 0.0, 0.41) * rip * 0.085);
    s.albedo *= 1.0 + 0.035 * mix(sin(ph), sin(ph2), other) * saturate(abs(rip) * 2.0);
  }
  float drift_ = smoothstep(0.5, 0.64, nz(p.xz * vec2(0.19, 0.27) + 0.47) + (nzr(p.xz * 1.3 + 0.7) - 0.6) * 0.35)
    * smoothstep(7.2, 9.5, r) * smoothstep(48.0, 30.0, r) * flatness * (1.0 - 0.9 * worn);
  if (drift_ > 0.0){
    s.albedo = mix(s.albedo, vec3(0.31, 0.19, 0.095) * (0.85 + 0.3 * nzr(p.xz * 2.7)), drift_ * 0.8);
    s.n = normalize(mix(s.n, ng, drift_ * 0.85));
    s.ao = mix(s.ao, 1.0, drift_);
  }
  float site_ = smoothstep(6.2, 8.2, r) * smoothstep(34.0, 22.0, r) * flatness * (1.0 - 0.85 * worn);
  if (site_ > 0.0){
    float skin = smoothstep(0.5, 0.63, nz(p.xz * vec2(0.47, 0.71) + 0.13) + (nzr(p.xz * 2.1 + 0.2) - 0.6) * 0.32) * site_;
    float soil = smoothstep(0.46, 0.66, nz(p.xz * 0.31 + 0.9) + (nzr(p.xz * 0.93 + 0.4) - 0.6) * 0.3) * site_;
    s.albedo *= mix(vec3(1.0), vec3(0.74, 0.66, 0.6), soil);
    s.albedo = mix(s.albedo, vec3(0.3, 0.183, 0.092) * (0.85 + 0.3 * nzr(p.xz * 3.3)), skin * 0.82);
    s.n = normalize(mix(s.n, ng, skin * 0.85));
    s.ao = mix(s.ao, 1.0, skin);
  }
  float grav = smoothstep(0.5, 0.66, nz(p.xz * 0.075 + 6.3) + (nzr(p.xz * 0.6) - 0.6) * 0.35) * smoothstep(8.0, 13.0, r) * flatness * saturate(1.3 - lod * 14.0) * (1.0 - 0.8 * worn);
  if (grav > 0.0){
    vec3 peb = worley2(p.xz * 9.0);
    float stone = (1.0 - smoothstep(0.16, 0.34, peb.x)) * step(0.45, fract(peb.z * 5.3));
    s.albedo = mix(s.albedo * (1.0 - 0.28 * grav), vec3(0.11, 0.07, 0.045) * (0.5 + 1.6 * fract(peb.z * 7.3)), stone * grav);
    s.n = normalize(s.n + vec3(peb.z - 0.5, 0.0, fract(peb.z * 3.7) - 0.5) * stone * grav * 0.9);
  }
  float steep = 1.0 - smoothstep(0.55, 0.81, ng.y + (nz(p.xz * 0.35) - 0.5) * 0.16);
  if (p.y > 0.7 && steep > 0.1){
    float lift = smoothstep(0.7, 2.0, p.y) * smoothstep(0.1, 0.55, steep);
    vec2 nh = ng.xz * ng.xz; nh /= max(nh.x + nh.y, 1e-4);
    float yb = p.y + (nz(p.xz * 0.02) - 0.5) * 1.8 + (nz(p.xz * 0.09) - 0.5) * 0.9 + (nz(p.xz * 0.27) - 0.5) * 0.45;
    float farK = smoothstep(50.0, 130.0, r);
    vec3 bd = fxBed(yb);
    vec4 h = fxCell(vec2(bd.x, 3.0), 4u);
    vec3 col = h.x < 0.3 ? vec3(0.6, 0.3, 0.2) : h.x < 0.55 ? vec3(1.3, 1.07, 0.82) : h.x < 0.7 ? vec3(0.45, 0.27, 0.22) : h.x < 0.87 ? vec3(0.95, 0.44, 0.25) : vec3(1.42, 1.19, 0.9);
    col = mix(col, vec3(0.9, 0.64, 0.47), max(0.4 * smoothstep(55.0, 140.0, r), 0.5 * smoothstep(190.0, 330.0, r)));
    col *= (0.86 + 0.28 * h.y) * (1.0 + 0.22 * (nz(vec2(yb * 1.9, 0.21)) - 0.5) * saturate(1.0 - lod * 4.0));
    float hard = step(0.45, h.z);
    float top = smoothstep(0.76, 0.96, bd.y), under = 1.0 - smoothstep(0.03, 0.24, bd.y);
    float relief = saturate(1.6 - lod * 1.2 / max(bd.z, 0.3));
    s.n = normalize(s.n + vec3(0.0, (top * (0.5 + hard) - under * (0.4 + 0.8 * hard)) * 0.75 * relief * lift, 0.0));
    col *= 1.0 - 0.34 * under * hard * relief;
    vec2 fwp = vec2(nz(vec2(p.z * 0.11, p.y * 0.13)), nz(vec2(p.x * 0.11 + 0.5, p.y * 0.13))) * 1.6 - 0.8;
    float fa = nz(vec2(p.z * 0.34 + fwp.x, p.y * 0.06)), fb = nz(vec2(p.x * 0.34 + 0.37 + fwp.y, p.y * 0.06));
    float flute = fa * nh.x + fb * nh.y;
    col *= mix(0.8 + 0.4 * smoothstep(0.3, 0.68, flute), 1.0, 0.55 * farK);
    float streak = nz(vec2(p.z * 0.8 + fwp.x * 3.0, p.y * 0.05 + 0.6)) * nh.x + nz(vec2(p.x * 0.8 + 0.2 + fwp.y * 3.0, p.y * 0.05 + 0.6)) * nh.y;
    float varnish = smoothstep(0.45, 0.66, nz(vec2((p.x + p.z) * 0.055 + 0.3, p.y * 0.17)));
    col *= mix(vec3(1.0), vec3(0.6, 0.52, 0.52), smoothstep(0.6, 0.74, streak) * varnish * (1.0 - 0.7 * farK));
    vec3 tang = normalize(vec3(-ng.z, 0.0, ng.x) + vec3(1e-4, 0.0, 0.0));
    float dfl = ((nz(vec2(p.z * 0.34 + 0.016 + fwp.x, p.y * 0.06)) - fa) * tang.z * nh.x + (nz(vec2(p.x * 0.34 + 0.386 + fwp.y, p.y * 0.06)) - fb) * tang.x * nh.y) / 0.047;
    s.n = normalize(s.n - tang * dfl * 0.22 * relief * lift * (1.0 - 0.7 * smoothstep(32.0, 90.0, r)));
    float gully = smoothstep(0.42, 0.62, nz(vec2(p.x + p.z, p.x - p.z) * 0.085));
    s.albedo *= mix(vec3(1.0), col * (0.8 + 0.35 * gully), lift);
  }
  float talus = smoothstep(0.985, 0.9, ng.y + (nz(p.xz * 0.11 + 2.0) - 0.5) * 0.06) * (1.0 - smoothstep(0.1, 0.4, steep)) * smoothstep(1.6, 4.2, p.y + (nz(p.xz * 0.23) - 0.5) * 1.6);
  if (talus > 0.001){
    vec3 big = worley2(p.xz * 0.7), small = worley2(p.xz * 2.4 + 7.1);
    float blk = (1.0 - smoothstep(0.26, 0.42, big.x)) * step(0.55, fract(big.z * 7.7)) * saturate(1.4 - lod * 2.0);
    float stn = (1.0 - smoothstep(0.2, 0.36, small.x)) * step(0.4, fract(small.z * 5.1)) * saturate(1.4 - lod * 7.0);
    s.albedo = mix(s.albedo, vec3(0.2, 0.082, 0.042) * (0.55 + 1.0 * nzr(p.xz * 0.3)), talus * 0.68);
    s.rough = mix(s.rough, 0.95, talus);
    float solid = talus * (1.0 - smoothstep(90.0, 150.0, r));
    s.albedo *= 1.0 + talus * (blk * (fract(big.z * 3.1) - 0.3) * 0.9 + stn * (fract(small.z * 9.7) - 0.45) * 0.8);
    s.n = normalize(s.n + solid * (vec3(big.z - 0.5, 0.0, fract(big.z * 5.7) - 0.5) * blk * 1.5 + vec3(small.z - 0.5, 0.0, fract(small.z * 4.3) - 0.5) * stn));
  }
  float apron = smoothstep(6.5, 6.3, apr) * (1.0 - uCrater * smoothstep(7.5, 4.8, r));
  if (apron > 0.001){
    vec2 g = abs(fract(p.xz / 1.9 + 0.5) - 0.5) * 1.9;
    float joint = 1.0 - smoothstep(0.012, 0.022 + lod * 1.4, min(g.x, g.y));
    Surface c = fxGround(MAT_CONCRETE, p, ng, 1.0, dpdx, dpdy);
    c.albedo *= vec3(0.56, 0.39, 0.25) * (1.0 - 0.7 * joint);
    c.albedo = mix(c.albedo, s.albedo * vec3(1.0, 0.88, 0.76) * (1.0 - 0.5 * joint), 0.55 + 0.25 * smoothstep(0.3, 0.7, nz(p.xz * 0.55 + 1.3)));
    c.rough = max(c.rough, 0.93);
    float scuffA = smoothstep(0.56, 0.7, nz(vec2(dot(p.xz, vec2(0.93, 0.36)) * 0.09, dot(p.xz, vec2(-0.36, 0.93)) * 0.85) + 2.1));
    float scuffB = smoothstep(0.6, 0.72, nz(vec2(dot(p.xz, vec2(0.42, -0.91)) * 0.11, dot(p.xz, vec2(0.91, 0.42)) * 1.05) + 5.7));
    c.albedo *= 1.0 - 0.3 * max(scuffA, scuffB * 0.8);
    float fineK = saturate(1.0 - lod * 14.0);
    if (fineK > 0.001){
      vec3 ag = worley2(p.xz * 13.0 + 0.3);
      c.albedo *= 1.0 + fineK * step(0.55, fract(ag.z * 7.1)) * (1.0 - smoothstep(0.18, 0.34, ag.x)) * (fract(ag.z * 3.3) - 0.45) * 1.1;
    }
    float stoneK = saturate(1.0 - lod * 7.0);
    if (stoneK > 0.001){
      vec2 sq_ = p.xz * 3.3 + (vec2(nz(p.xz * 0.9), nz(p.xz * 0.9 + 0.4)) - 0.5) * 0.8;
      vec3 st = worley2(sq_), sh_ = worley2(sq_ + vec2(-0.83, -0.56) * 0.22);
      float has = step(0.8, fract(st.z * 5.7)), stone = has * (1.0 - smoothstep(0.1, 0.17, st.x));
      float shadowed = step(0.8, fract(sh_.z * 5.7)) * (1.0 - smoothstep(0.1, 0.19, sh_.x)) * (1.0 - stone);
      c.albedo *= 1.0 - 0.55 * shadowed * stoneK;
      c.albedo = mix(c.albedo, vec3(0.2, 0.12, 0.07) * (0.6 + 1.1 * fract(st.z * 9.7)), stone * stoneK);
      c.n = normalize(c.n + vec3(st.z - 0.5, 0.0, fract(st.z * 3.1) - 0.5) * 1.6 * stone * stoneK);
    }
    float drift = smoothstep(0.47, 0.6, nz(p.xz * 0.13 + 3.0) + (nzr(p.xz * 0.7) - 0.6) * 0.3);
    s = fxBlend(s, c, apron * (1.0 - drift * 0.92));
  }
  fxCountry(s, p, ng, lod);
  float columnLit = 1.0;
  if (uCrater > 0.001){
    float sn = nz(p.xz * 0.09 + 5.0) - 0.5;
    vec2 dr = p.xz / max(r, 1e-3);
    float tongue = (nz(dr * 0.55 + 3.1) - 0.5) * 7.0 + (nz(dr * 1.7 + p.xz * 0.02) - 0.5) * 3.0;
    float scorch = (1.0 - smoothstep(4.0, 8.2, r - tongue + sn * 5.0 + (nzr(p.xz * 0.45) - 0.6) * 3.0)) * uCrater;
    float fan = 0.0;
    for (int j = 0; j < 5; j++){
      vec2 d = JA[j].xy;
      float along = dot(p.xz, d);
      if (along < 2.5) continue;
      float across = dot(p.xz, vec2(-d.y, d.x)) + (nz(p.xz * 0.14 + float(j) * 0.37) - 0.5) * 2.2;
      float reach = 3.0 + JB[j].x * 1.75;
      float w = 0.25 + JA[j].z * along * 0.62;
      float m = smoothstep(w, w * 0.2, abs(across)) * smoothstep(reach + 1.5, reach - 3.0, along + (nz(p.xz * 0.5) - 0.5) * 5.0);
      fan = max(fan, m * JA[j].w);
    }
    float spoil = fan * uCrater * smoothstep(0.32, 0.6, nz(p.xz * 0.55 + 0.2) + (nzr(p.xz * 1.6) - 0.6) * 0.5);
    float rays = 0.0;
    for (int j = 0; j < 4; j++){
      vec4 Q = j == 0 ? vec4(0.95, 17.0, 0.55, 0.17) : j == 1 ? vec4(2.62, 12.5, 0.85, 0.45) : j == 2 ? vec4(3.75, 19.0, 0.42, 0.71) : vec4(5.62, 14.0, 0.66, 0.93);
      vec2 d = vec2(cos(Q.x), sin(Q.x));
      float along = dot(p.xz, d);
      if (along < 3.5 || along > Q.y + 4.0) continue;
      float across = dot(p.xz, vec2(-d.y, d.x)) + (nz(p.xz * 0.12 + Q.w) - 0.5) * 2.6 + (nzr(p.xz * 0.5 + Q.w) - 0.6) * 1.3;
      float w = Q.z * (1.0 + 0.2 * along);
      rays = max(rays, smoothstep(w, w * 0.2, abs(across)) * smoothstep(Q.y + 2.0, Q.y * 0.45, along + (nz(p.xz * 0.45) - 0.5) * 7.0));
    }
    rays *= uCrater * (0.3 + 0.7 * smoothstep(0.3, 0.62, nz(p.xz * 0.62 + 0.37) + (nzr(p.xz * 2.1) - 0.6) * 0.4)) * smoothstep(3.0, 6.0, r);
    float soot = max(max(saturate(scorch * 1.35) * 0.96, spoil * (1.0 - smoothstep(3.5, 9.0, r))), rays * 0.72);
    gSoot = soot;
    vec2 dom = ng.y > 0.62 ? p.xz : abs(ng.x) > abs(ng.z) ? vec2(p.z, p.y * 1.3 + 7.3) : vec2(p.x + 3.1, p.y * 1.3);
    float hgt = smoothstep(0.3, 0.8, s.height + (nzr(p.xz * 1.1) - 0.6) * 0.5);
    s.albedo = mix(s.albedo, vec3(1.0, 0.76, 0.58) * mix(0.018, 0.095, hgt), soot);
    s.rough = mix(s.rough, 1.0, soot);
    s.n = normalize(mix(s.n, ng, soot * 0.1));
    float fresh = smoothstep(0.12, 0.62, uCrater);
    float lipZone = smoothstep(2.0, 3.0, r) * smoothstep(7.4, 5.4, r + sn * 2.0) * fresh;
    s.albedo *= mix(vec3(1.0), vec3(0.78, 0.58, 0.44) * (0.55 + 0.9 * nzr(p.xz * 1.1 + 0.7)), lipZone * 0.8);
    s.albedo *= 1.0 + lipZone * (nzr(dom * 11.0 + 0.2) - 0.6) * 0.9 * saturate(1.0 - lod * 4.0);
    s.n = normalize(s.n + (vec3(nzr(dom * 3.7 + 0.1), 0.6, nzr(dom * 3.7 + 0.6)) - 0.6) * 1.4 * lipZone);
    float gk = max(soot, lipZone * 0.7) * saturate(1.0 - lod * 5.0);
    if (gk > 0.001){
      vec3 pb = worley2(dom * 5.0 + (vec2(nz(dom * 1.3), nz(dom * 1.3 + 0.5)) - 0.5) * 1.4);
      float chunk = (1.0 - smoothstep(0.2, 0.34, pb.x)) * step(0.55, fract(pb.z * 5.3)) * gk;
      s.albedo *= 1.0 + gk * (nzr(dom * 8.0 + 0.3) - 0.6) * 1.1;
      s.albedo = mix(s.albedo, vec3(0.17, 0.095, 0.052) * (0.3 + 1.3 * fract(pb.z * 9.1)), chunk);
      s.n = normalize(s.n + vec3(pb.z - 0.5, 0.0, fract(pb.z * 3.7) - 0.5) * chunk * 2.2);
    }
    float torn = smoothstep(0.9, 0.66, ng.y) * smoothstep(6.6, 5.0, r) * smoothstep(1.6, 2.6, r) * fresh;
    float bedY = p.y + (nz(p.xz * 0.35) - 0.5) * 0.5 + (nz(p.xz * 1.4) - 0.5) * 0.7;
    float bed = smoothstep(0.4, 0.6, nz(vec2(bedY * 0.75, 0.21)));
    float bed2 = smoothstep(0.42, 0.58, nz(vec2(bedY * 2.1, 0.63)));
    vec3 rawCol = mix(vec3(0.14, 0.062, 0.032), vec3(0.3, 0.17, 0.088), bed) * (0.75 + 0.5 * bed2) * (0.55 + 0.9 * s.height);
    float brk = torn * smoothstep(0.3, 0.52, nz(dom * 0.8) + (s.height - 0.5) * 0.3);
    s.albedo = mix(s.albedo, rawCol, brk);
    gSoot *= 1.0 - brk;
    float clods = smoothstep(1.4, 2.4, r) * smoothstep(7.6, 5.4, r + sn * 2.0) * fresh * max(max(torn, smoothstep(0.02, 0.3, p.y)), lipZone * 0.9);
    if (clods > 0.001){
      vec3 c1 = worley2(dom * 2.6 + (nz(p.xz * 0.9) - 0.5) * 1.5);
      vec3 c2 = worley2(dom * 7.0);
      float wy = ng.y > 0.62 ? 0.0 : 1.0;
      vec3 f1 = vec3(c1.z - 0.5, (fract(c1.z * 3.7) - 0.5) * wy, fract(c1.z * 7.3) - 0.5), f2 = vec3(c2.z - 0.5, (fract(c2.z * 3.7) - 0.5) * wy, fract(c2.z * 7.3) - 0.5);
      float lodk = saturate(1.0 - lod * 6.0);
      s.n = normalize(s.n + (f1 * 1.3 + f2 * 0.8 * lodk) * clods);
      float crev = (1.0 - smoothstep(0.02, 0.12 + lod, c1.y - c1.x)) * 0.6 + (1.0 - smoothstep(0.02, 0.1 + lod * 2.0, c2.y - c2.x)) * 0.35 * lodk;
      s.albedo *= 1.0 - clods * crev;
      s.albedo *= mix(1.0, 0.65 + 0.7 * fract(c1.z * 3.1), clods);
      s.albedo *= 1.0 + clods * lodk * (nzr(dom * 9.0) - 0.6) * 1.1;
      s.n = normalize(s.n + (vec3(nzr(dom * 6.5 + 0.3), 0.6, nzr(dom * 6.5 + 0.7)) - 0.6) * 1.2 * clods * lodk);
      s.ao *= 1.0 - 0.45 * clods * crev;
    }
    float since = max(uImpactAge - ${(T_OFF - T_IMPACT).toFixed(2)}, 0.0);
    float openK = exp(-since * 0.26), crackK = exp(-since * 0.085);
    float inner = smoothstep(4.3, 3.0, r + sn * 1.5) * smoothstep(0.35, -0.15, p.y) * smoothstep(0.96, 0.8, ng.y);
    float seamG = (1.0 - smoothstep(0.02, 0.1, abs(nz(vec2(bedY * 1.3, 0.47)) - 0.5))) * smoothstep(0.34, 0.62, nz(p.xz * 0.5 + 0.9))
      * smoothstep(0.44, 0.66, nz(p.xz * 1.9 + 0.57));
    float lobes = smoothstep(0.47, 0.64, nz(dr * 0.8 + 0.37)) * (0.35 + 0.65 * smoothstep(0.3, -0.6, dr.y));
    emission += blackbodyColor(1350.0) * inner * seamG * lobes * uHeat * uCrater * (1.6 + 3.0 * saturate(uBeamPow / 20.0)) * (0.3 + 0.7 * openK);
    float crk = abs(nz(dom * vec2(0.55, 1.25) + (vec2(nz(dom * 1.9), nz(dom * 1.9 + 0.5)) - 0.5) * 0.45) - 0.5);
    float hotEdge = torn * smoothstep(0.1, 0.45, p.y) * (1.0 - smoothstep(0.008, 0.028 + lod, crk)) * smoothstep(0.5, 0.68, nz(dom * 0.6 + 0.15));
    emission += blackbodyColor(1350.0) * hotEdge * uHeat * (0.5 + 2.2 * saturate(uBeamPow / 20.0)) * (0.75 + 0.25 * sin(uTime * 3.1 + nz(p.xz * 2.0) * 30.0));
    s.albedo = mix(s.albedo, vec3(0.3, 0.17, 0.085) * (0.6 + 0.8 * mid), spoil * smoothstep(4.5, 7.5, r) * 0.6);
    float glass = smoothstep(5.2, 2.6, r + sn * 3.0) * uCrater * smoothstep(0.42, 0.55, nz(p.xz * 0.24));
    s.rough = mix(s.rough, 0.8, glass * smoothstep(3.6, 2.4, r));
    gSoot *= 1.0 - 0.3 * glass;
    if (r < 6.4 && uBeamPow > 0.002){
      vec3 q0 = p + vec3(0.0, 0.04, 0.0);
      vec3 Lb = normalize(vec3(0.0, clamp(p.y + 1.2 + r * 0.2, 1.4, 6.0), 0.0) - q0);
      float tb = 0.14, sb = 1.0;
      for (int i = 0; i < 6; i++){ vec3 q = q0 + Lb * tb; sb = min(sb, saturate(0.45 + (q.y - fxDisplace(q.xz)) * 7.0 / tb)); tb += 0.16 + tb * 0.45; }
      columnLit = mix(1.0, 0.25 + 0.75 * sb, uCrater);
    }
    vec2 w = vec2(nz(p.xz * 0.12), nz(p.xz * 0.12 + 0.5)) - 0.5;
    vec3 cr = worley2(p.xz * 1.05 + w * 3.0);
    float crack = 1.0 - smoothstep(0.02, 0.1 + lod * 1.5, cr.y - cr.x);
    float fis = 0.0, rift = 0.0;
    if (r < 12.0) for (int j = 0; j < 7; j++){
      float fj = float(j);
      float an = fj * 0.93 + 0.31 + (fract(fj * 0.618 + 0.17) - 0.5) * 0.8;
      vec2 d = vec2(cos(an), sin(an));
      float along = dot(p.xz, d);
      if (along < 1.5) continue;
      float len = 5.0 + 5.5 * fract(fj * 0.381 + 0.6);
      float side_ = dot(p.xz, vec2(-d.y, d.x));
      if (abs(side_) > 4.0 || along > len) continue;
      float across = side_ + (nz(p.xz * 0.21 + fj * 0.21) - 0.5) * 3.2 + (nz(p.xz * 0.83 + fj * 0.4) - 0.5) * 0.7 + (nzr(p.xz * 2.6) - 0.6) * 0.16;
      float taper = 1.0 - smoothstep(len * 0.35, len, along);
      float wd = 0.17 * taper * (0.45 + 1.1 * smoothstep(0.3, 0.7, nz(p.xz * 0.7 + fj * 0.13)));
      fis = max(fis, smoothstep(wd + lod * 0.6, wd * 0.25, abs(across)) * taper);
      rift = max(rift, smoothstep(wd * 4.0 + 0.08, wd, abs(across)) * taper);
      for (int k = 0; k < 2; k++){
        float fk = float(k), from = 2.4 + fk * 1.7 + 0.9 * fract(fj * 0.77 + fk * 0.31);
        float t_ = along - from;
        if (t_ < 0.0 || t_ > 2.6) continue;
        float turn = (k == 0 ? 1.0 : -1.0) * (0.45 + 0.4 * fract(fj * 0.53 + fk * 0.29));
        float off = across - t_ * turn - (nz(p.xz * 1.3 + fj * 0.7 + fk) - 0.5) * 0.45;
        float wb = 0.07 * taper * (1.0 - t_ / 2.6);
        fis = max(fis, smoothstep(wb + lod * 0.6, wb * 0.25, abs(off)) * 0.8 * (1.0 - t_ / 2.6));
      }
    }
    rift *= uCrater * (1.0 - smoothstep(0.03, 0.12, lod));
    s.albedo *= 1.0 - 0.45 * rift;
    s.ao *= 1.0 - 0.35 * rift;
    float stretch_ = smoothstep(0.44, 0.6, nz(p.xz * 0.42 + 0.83)) * smoothstep(8.5, 3.6, r);
    float T = (fis * fis * fis * 0.62 * stretch_ + crack * smoothstep(4.4, 1.8, r + sn * 2.4) * 0.55 * smoothstep(0.35, 0.6, nz(p.xz * 0.19)) * (1.0 - 0.7 * smoothstep(0.04, 0.11, lod)))
      * (0.55 + 0.6 * smoothstep(0.36, 0.64, nz(p.xz * 1.15 + 0.41)));
    float pool = smoothstep(4.1, 2.0, r + (nz(p.xz * 0.21) - 0.5) * 2.4 + (nzr(p.xz * 0.9) - 0.6) * 0.6);
    float molten = 0.0;
    if (pool > 0.0){
      vec2 flow = vec2(nz(p.xz * 0.25 + uTime * 0.025), nz(p.xz * 0.25 + 0.5 - uTime * 0.025)) - 0.5;
      float fed = saturate(uBeamPow / 20.0);
      float cool = 1.0 - openK * openK;
      vec2 q = p.xz + flow * 2.0 + vec2(uTime * 0.05, -uTime * 0.03);
      vec2 bend = (vec2(nz(q * 0.3 + 0.13), nz(q * 0.3 + 0.61)) - 0.5) * 2.2 + (vec2(nzr(q * 1.1), nzr(q * 1.1 + 0.5)) - 0.6) * 0.34;
      vec2 pa = rot2(0.42) * (q + bend) * vec2(1.05, 0.52);
      vec3 wc = worley2(pa * 0.72);
      vec3 wf = worley2(pa * 1.9 + 3.1);
      float core = smoothstep(4.0, 0.3, r + (nz(p.xz * 0.36 + 0.2) - 0.5) * 2.6);
      float churn = nz(pa * vec2(0.3, 0.75) + flow * 1.2 - uTime * 0.03) * 0.7 + nzr(pa * vec2(0.5, 1.2) + 0.3) * 0.3;
      float liquid = mix(0.56, 0.9, core) * (0.74 + 0.52 * churn) * (0.8 + 0.2 * openK) + 0.06 * fed;
      float cover = saturate(mix(0.98, 0.3, core) + 0.35 * cool - 0.22 * fed);
      float gap = mix(0.05, 0.3, nz(p.xz * 0.5 + 0.77)) * mix(0.7, 1.5, core);
      float raft = smoothstep(gap, gap + 0.09 + lod * 1.5, wc.y - wc.x) * step(fract(wc.z * 7.13), cover);
      float gapF = 0.05 + 0.22 * nz(p.xz * 0.8 + 0.27);
      float chip = smoothstep(gapF, gapF + 0.12 + lod * 3.0, wf.y - wf.x) * step(fract(wf.z * 5.31), cover * 0.72) * (1.0 - smoothstep(0.05, 0.13, lod));
      float skin = max(raft, chip * 0.9);
      float edge = exp(-max(wc.y - wc.x - gap, 0.0) * 5.0);
      float crustT = mix(0.12, 0.3, core) * (0.55 + 0.9 * fract(wc.z * 3.7)) + 0.17 * edge * (0.5 + 0.9 * churn) + 0.1 * (nzr(p.xz * 0.9 + 0.4) - 0.5);
      molten = pool * mix(liquid, max(crustT, 0.04) * (0.55 + 0.45 * crackK), skin);
      float wall = smoothstep(0.97, 0.85, ng.y) * smoothstep(1.2, 2.0, r);
      if (wall > 0.0){
        vec2 ring = p.xz / max(r, 1e-3) + (vec2(nz(p.xz * 0.45 + 0.7), nz(p.xz * 0.45 + 0.2)) - 0.5) * 0.34;
        float low = smoothstep(0.25, -1.1, p.y + (nz(p.xz * 0.6 + 0.35) - 0.5) * 0.7);
        float hollow = smoothstep(0.66, 0.38, nzr(p.xz * 0.8 + 0.23) * 0.6 + nz(p.xz * 1.7 + 0.6) * 0.4);
        float tongue = smoothstep(0.5, 0.66, nz(ring * 0.9 + 0.13)) * smoothstep(0.3, 0.6, nz(p.xz * 0.7 + 0.41 + uTime * 0.012));
        float wallT = low * (0.1 + 0.26 * hollow + 0.26 * tongue * (0.4 + 0.6 * churn)) * (0.35 + 0.65 * openK) + 0.05 * hollow * crackK;
        molten = mix(molten, pool * wallT, wall);
        skin = mix(skin, 1.0, wall);
      }
      float away = r + (nz(p.xz * 0.5 + 0.33) - 0.5) * 2.2 + (nzr(p.xz * 1.6 + 0.2) - 0.6) * 0.8;
      molten *= mix(1.0 - 0.42 * smoothstep(0.7, 3.4, away), 0.8 - 0.3 * smoothstep(0.6, 3.2, away), smoothstep(0.0, 0.9, since));
      T = mix(T, max(molten, T * 0.35), pool);
      s.albedo = mix(s.albedo, vec3(0.02, 0.016, 0.014) * (0.5 + 1.4 * fract(wc.z * 3.3) * (1.0 - wall)), pool);
      s.rough = mix(s.rough, 0.3 + 0.34 * fract(wc.z * 9.1), pool);
      s.n = normalize(s.n + (vec3(wc.z - 0.5, 0.0, fract(wc.z * 7.1) - 0.5) * 0.6 + vec3(bend.x, 0.0, bend.y) * 0.3) * pool * skin);
      s.ao *= 1.0 - 0.3 * pool * skin * edge;
    }
    T = saturate(T * uHeat * (0.85 + 0.3 * nz(p.xz * 0.4 + uTime * 0.05))) * mix(0.15, 1.0, smoothstep(0.4, -0.05, p.y));
    T *= 1.0 - 0.9 * smoothstep(0.85, 0.4, length(p.xz - vec2(-2.45, 3.05)) + (nz(p.xz * 2.3) - 0.5) * 0.3);
    emission += blackbodyColor(800.0 + 1500.0 * T) * pow(T, 2.4) * 6.8 * uCrater;
    emission += vec3(0.8, 0.9, 1.0) * 9.0 * sq(saturate(uBeamPow / 20.0)) * uCrater * exp(-sq(r / 1.25));
    s.ao *= mix(1.0, 0.55 + 0.45 * smoothstep(-0.9, 0.2, p.y), uCrater);
  }
  float live = smoothstep(0.0, 0.35, uImpactAge) * uBeamPow / (uBeamPow + 6.0);
  float rs = r + (nz(p.xz * 0.11 + 4.0) - 0.5) * 7.0;
  if (live > 0.001 && r > 3.6 && rs < 17.0){
    float an = atan(p.z, p.x);
    float lane = smoothstep(0.12, 0.6, jetWeight(an + (nz(p.xz * 0.1) - 0.5) * 0.9));
    if (lane > 0.0){
      vec2 wq = vec2(nz(p.xz * 0.16), nz(p.xz * 0.16 + 0.5)) - 0.5;
      float s1 = textureLod(uNoise, vec3(an / TAU * 9.0 + wq.x * 0.3, r * 0.085 - uTime * 1.25, 0.21), 0.0).b;
      float s2 = textureLod(uNoise, vec3(an / TAU * 23.0 + wq.y * 0.5, r * 0.21 - uTime * 2.3, 0.67), 0.0).b;
      float skate = smoothstep(0.5, 0.72, s1 * 0.62 + s2 * 0.52 - 0.07) * smoothstep(3.6, 5.5, r) * exp(-max(r - 6.0, 0.0) * 0.22) * smoothstep(17.0, 10.0, rs) * live * lane;
      s.albedo = mix(s.albedo, vec3(0.62, 0.43, 0.24), skate * 0.7);
      emission += vec3(0.36, 0.68, 1.0) * uBeamPow * 0.0035 * skate;
    }
  }
  if (uBurn > 0.001){
    const vec4 BURN[4] = vec4[4](${BURNS.map(([x, z, a]) => `vec4(${nums([x, z, Math.cos(a), Math.sin(a)])})`).join(', ')});
    for (int i = 0; i < 4; i++){
      vec2 q = p.xz - BURN[i].xy, d = BURN[i].zw;
      if (dot(q, q) > 25.0) continue;
      vec2 b = vec2(dot(q, d), dot(q, vec2(-d.y, d.x)));
      b += (vec2(nz(p.xz * 0.33 + float(i) * 0.2), nz(p.xz * 0.33 + 0.5)) - 0.5) * vec2(2.4, 2.0)
         + (vec2(nz(p.xz * 1.3), nz(p.xz * 1.3 + 0.7)) - 0.5) * vec2(0.6, 0.55);
      float along = (b.x + 1.5) / 4.6;
      float wd = 0.95 * (1.0 - saturate(along)) + 0.18;
      float fingers = smoothstep(0.36, 0.6, nz(vec2(b.y * 2.1 + float(i), b.x * 0.22)) + (1.0 - along) * 0.4);
      float ch = smoothstep(wd, wd * 0.35, abs(b.y)) * smoothstep(-0.05, 0.12, along) * smoothstep(1.05, 0.6, along) * fingers * uBurn;
      s.albedo *= 1.0 - 0.6 * ch;
      s.albedo = mix(s.albedo, vec3(0.2, 0.17, 0.15), ch * smoothstep(0.52, 0.72, nzr(p.xz * 5.0 + 0.6)) * 0.45);
      float rim = ch * (1.0 - ch) * 4.0;
      float embers = rim * smoothstep(0.64, 0.8, nzr(p.xz * 3.4 + 0.2)) * smoothstep(0.6, 0.74, nz(p.xz * 2.3 + uTime * 0.04)) * 0.6;
      embers += ch * smoothstep(0.8, 0.9, nz(p.xz * 3.7 + 0.3)) * 0.25;
      emission += blackbodyColor(1150.0) * embers * uBurn * uBurnGlow * (0.7 + 0.3 * sin(uTime * 4.0 + nz(p.xz * 5.0) * 40.0));
    }
  }
  if (uImpactAge > 0.015 && r > 3.3 && r < 13.0){
    float an = atan(p.z, p.x) + (nz(p.xz * 0.32 + 0.2) - 0.5) * 0.35 + (nz(p.xz * 0.6) - 0.5) * 0.08;
    float u = an / TAU;
    float n1 = textureLod(uNoise, vec3(u * 7.0, 0.31, 0.77), 0.0).b, n2 = textureLod(uNoise, vec3(u * 5.0, r * 0.05, 0.13), 0.0).b;
    float jw = jetWeight(an);
    float reach = 3.6 + (9.0 * smoothstep(0.42, 0.78, n1) + 4.0 * jw) * (1.0 - exp(-(uImpactAge - 0.015) * 14.0));
    float ray = smoothstep(0.5 - 0.1 * jw, 0.68, n2 * 0.75 + n1 * 0.35) * smoothstep(reach, reach * 0.5, r + (nz(p.xz * 0.8) - 0.5) * 2.2);
    float clot = smoothstep(0.5, 0.75, nz(p.xz * 0.55 + 0.3) * 0.6 + nzr(p.xz * 0.42) * 0.45);
    float m = ray * (0.55 + 0.45 * clot) * smoothstep(3.3, 4.2, r) * smoothstep(0.015, 0.06, uImpactAge);
    s.albedo = mix(s.albedo, vec3(0.062, 0.035, 0.022), m * 0.8);
    s.rough = mix(s.rough, 0.95, m);
  }
  if (uImpactAge >= 0.03 && uImpactAge < 0.8){
    float pf = smoothstep(4.15, 3.3, apr + (nz(p.xz * 0.9) - 0.5) * 0.9 + (nzr(p.xz * 2.1) - 0.6) * 0.35) * smoothstep(0.03, 0.2, uImpactAge);
    if (pf > 0.0){
      s.albedo *= 1.0 - 0.7 * pf;
      vec3 cw = worley2(p.xz * 0.55 + (vec2(nz(p.xz * 0.7), nz(p.xz * 0.7 + 0.5)) - 0.5) * 1.8);
      float split_ = (1.0 - smoothstep(0.02, 0.14 + lod * 2.0, cw.y - cw.x)) * (1.0 - 0.6 * smoothstep(0.03, 0.09, lod));
      float melt = smoothstep(0.54, 0.72, nz(p.xz * 0.62 + 0.31) + 0.4 * (nz(p.xz * 1.9) - 0.5) + 0.35 * (nzr(p.xz * 4.6) - 0.6))
        * (0.25 + 1.5 * smoothstep(0.35, 0.7, nz(p.xz * 3.3 + 0.6)));
      emission += blackbodyColor(1550.0) * (split_ * 2.4 * smoothstep(0.35, 0.6, nz(p.xz * 0.45 + 0.2)) + melt * 1.5)
        * pf * (1.0 - smoothstep(0.08, 0.8, uImpactAge));
    }
  }
  if (uNChunk > 0 && r < 13.0){
    float occ = 1.0;
    for (int i = 0; i < uNChunk; i++){
      vec4 c = uChunk[i];
      vec2 q = p.xz - c.xy;
      float R = c.z * (1.25 + 0.6 * c.w);
      if (dot(q, q) > R * R) continue;
      occ *= 1.0 - 0.6 * smoothstep(1.0, 0.25, length(q) / R) * exp(-c.w * 0.85);
    }
    s.albedo *= 0.25 + 0.75 * occ;
    s.ao *= occ;
  }
  float shade = 1.0;
  if (uBeamPow > 0.3){
    float w = saturate(uBeamPow / 12.0) * smoothstep(30.0, 14.0, r);
    shade = columnShade(p) * columnLit;
    s.albedo *= mix(1.0, 0.2 + 0.8 * shade, w);
  }
  if (uTipPow > 1.0){
    float w = saturate(uTipPow / 60.0) * smoothstep(34.0, 14.0, r);
    s.albedo *= mix(1.0, 0.3 + 0.7 * setShade(p, max(uTipY, 1.6)), w);
  }
  if (uBeamPow > 0.3){
    vec3 Ln = normalize(vec3(-p.x / max(r, 1e-3), 0.5, -p.z / max(r, 1e-3)));
    float ndl = max(dot(s.n, Ln), 0.0);
    float near_ = 3.6 / (r * r + 9.0) * smoothstep(16.0, 8.0, r);
    float far_ = (1.0 - smoothstep(0.55, 0.85, ng.y)) * smoothstep(12.0, 24.0, r)
      * 2.2 / (r + 5.0 + 0.045 * r * r) * (1.0 + 0.55 * smoothstep(18.0, 75.0, r));
    emission += s.albedo / PI * uBeamPow * (vec3(0.3, 0.5, 1.0) * near_ * ndl * sqrt(ndl) + vec3(0.24, 0.46, 0.9) * far_ * ndl)
      * (1.0 - 0.45 * uCrater * smoothstep(9.0, 5.0, r + (nz(p.xz * 0.45) - 0.5) * 3.0))
      * shade * smoothstep(2.0, 4.5, r);
  }
  float glow = 0.0;
  if (r > 3.4 && r < 11.5){
    float burn = 0.0, hot = 0.0;
    vec2 rd = p.xz / r, td = vec2(-rd.y, rd.x);
    float rag = (nz(p.xz * 1.15 + 2.0) - 0.5) + (nzr(p.xz * 0.8) - 0.5) * 0.7;
    for (int i = 0; i < 48; i++){
      vec4 S = uScorch[i];
      if (S.z <= 0.0) break;
      vec2 q = p.xz - S.xy;
      if (dot(q, q) > 1.8) continue;
      float d = length(vec2(dot(q, rd) * 0.62, dot(q, td) * 1.2)) + rag * S.z * 2.0;
      burn = max(burn, smoothstep(S.z, S.z * 0.15, d));
      hot = max(hot, smoothstep(S.z * 0.6, 0.0, d) * exp(-S.w * 2.6));
    }
    s.albedo *= 1.0 - 0.6 * burn;
    emission += vec3(1.0, 0.33, 0.06) * hot * (0.2 + 2.0 * smoothstep(0.55, 0.72, nz(p.xz * 2.2)));
  }
  for (int i = 0; i < 8; i++){
    if (uArcI[i] <= 0.001) continue;
    vec4 a = uArcSeg[i];
    vec2 pa = p.xz - a.xy, ba = a.zw - a.xy;
    float d2 = dot(pa - ba * saturate(dot(pa, ba) / max(dot(ba, ba), 1e-4)), pa - ba * saturate(dot(pa, ba) / max(dot(ba, ba), 1e-4)));
    glow += uArcI[i] * (0.6 * exp(-d2 / 0.03) + 0.1 / (1.0 + d2 * 7.0));
  }
  emission += (s.albedo * 1.6 + 0.02) * vec3(0.3, 0.52, 1.0) * glow;
  emission = emis0 + (emission - emis0) * uGain;
}`;

  const SET_SDF = `
#include <noise>
#include <noisetex>
#include <sdf>
uniform float uCharge, uImpactAge, uWreck;
uniform vec4 uCurb[4];
const vec3 BMIN = vec3(-20.6, -0.7, -12.5), BMAX = vec3(15.6, 10.0, 7.0);
const vec4 SL[7] = vec4[7](vec4(0.95, 4.5, 1.05, 0.4), vec4(1.2, 5.2, 0.35, 1.9), vec4(0.72, 5.5, -0.2, 0.9),
                           vec4(3.05, 4.7, -0.75, 2.6), vec4(3.35, 5.0, 0.18, 0.2), vec4(4.75, 4.4, 0.55, 1.2), vec4(5.0, 5.6, -0.12, 2.9));
vec3 plateLocal(int i, vec3 p, float a, out vec3 sz){
  float fi = float(i);
  vec4 S = SL[i];
  sz = vec3(0.3 + 0.42 * hash12(vec2(fi, 2.2)), 0.12 + 0.07 * hash12(vec2(fi, 6.1)), 0.22 + 0.32 * hash12(vec2(fi, 4.4))) * 1.2;
  vec3 c1 = vec3(cos(S.x) * S.y, 0.1 + 0.4 * abs(sin(S.z)) * sz.x, sin(S.x) * S.y);
  vec3 c0 = vec3(cos(S.x + 0.14) * 2.2, 0.28, sin(S.x + 0.14) * 2.2);
  float aa = clamp(a, 0.0, 0.85), u = aa / 0.85;
  vec3 v = (c1 - c0) / 0.85 + vec3(0.0, 4.165, 0.0);
  vec3 c = p - (c0 + v * aa - vec3(0.0, 4.9 * aa * aa, 0.0));
  c.xz = rot2(S.w * u) * c.xz;
  c.xy = rot2(S.z * u + sin(3.14159 * u) * (hash12(vec2(fi, 7.7)) - 0.5) * 4.8) * c.xy;
  c.yz = rot2(sin(3.14159 * u) * (hash12(vec2(fi, 9.3)) - 0.5) * 3.6 + (hash12(vec2(fi, 8.2)) - 0.5) * 0.35) * c.yz;
  return c;
}
float sdPlate(vec3 c, vec3 sz){
  float d = sdBox(c, sz);
  d = max(d, dot(c.xz, vec2(0.62, 0.78)) - sz.x * 0.72 + 0.06 * sin(c.x * 11.0 + c.z * 3.0) + 0.03 * sin(c.y * 23.0 + c.x * 7.0));
  d = max(d, dot(c, normalize(vec3(0.4, 0.8, -0.45))) - sz.y * 0.7 - sz.x * 0.25 + 0.045 * sin(c.x * 17.0 + c.z * 19.0));
  d = max(d, dot(c, normalize(vec3(-0.55, -0.6, 0.58))) - sz.y * 0.7 - sz.z * 0.2 + 0.04 * sin(c.z * 21.0 - c.x * 9.0));
  return max(d, -dot(c.xz, vec2(0.93, -0.37)) - sz.x * 0.74 + 0.07 * sin(c.z * 13.0) + 0.04 * sin(c.z * 29.0 + 1.0));
}
vec3 curbLocal(int i, vec3 p){
  float fi = float(i);
  vec4 C = uCurb[i];
  float u = clamp((uImpactAge - fract(fi * 0.37 + 0.02) * 0.16) / (0.46 + 0.5 * fract(fi * 0.61 + 0.13)), 0.0, 1.0), fly = 4.0 * u * (1.0 - u);
  vec3 c0 = vec3(normalize(C.xz).x * 4.0, 0.35, normalize(C.xz).y * 4.0);
  vec3 c = p - (mix(c0, C.xyz, u) + vec3(0.0, fly * (0.7 + 0.5 * hash12(vec2(fi, 1.9))), 0.0));
  c.xz = rot2(C.w + (1.0 - u) * (hash12(vec2(fi, 2.6)) - 0.5) * 2.4) * c.xz;
  c.xy = rot2(fly * (hash12(vec2(fi, 6.4)) - 0.5) * 3.0) * c.xy;
  c.yz = rot2((hash12(vec2(fi, 3.1)) - 0.5) * 0.9) * c.yz;
  c.xy = rot2((hash12(vec2(fi, 5.3)) - 0.5) * 0.5) * c.xy;
  return c;
}
float sdMast(vec3 p, float H){
  float y = clamp(p.y, 0.0, H);
  float hw = mix(0.6, 0.14, y / H);
  vec2 a = abs(p.xz);
  float leg = length(a - hw) - 0.036;
  float cell = 1.27;
  float k = mod(p.y, cell);
  float face = max(a.x, a.y) - hw;
  float along = a.x > a.y ? p.z : p.x;
  float ring = length(vec2(face, min(k, cell - k))) - 0.023;
  float u = (k / cell * 2.0 - 1.0) * hw, lean = cell / sqrt(cell * cell + 4.0 * hw * hw);
  float diag = min(length(vec2(face, (along - u) * lean)), length(vec2(face, (along + u) * lean))) - 0.018;
  return max(min(leg, min(ring, diag)) * 0.75, max(p.y - H, -p.y));
}
${TOPPLE_GLSL}
float bMargin = 0.3;
float fxJolt(){ float a = uImpactAge - 0.04; return a > 0.0 ? 1.0 - exp(-6.0 * a) * cos(6.2832 * 3.5 * a) : 0.0; }
float fxShiver(){ float a = uImpactAge - 0.04; return a > 0.0 ? exp(-2.6 * a) * sin(6.2832 * 6.5 * a) : 0.0; }
vec3 dishLocal(vec3 p){
  float a = uImpactAge - 0.04;
  float k = a > 0.0 ? (1.0 - exp(-3.2 * a) * cos(6.2832 * 1.2 * a)) * smoothstep(0.0, 0.18, a) : 0.0;
  vec3 n = normalize(mix(vec3(-0.35, 0.82, 0.45), vec3(-0.5, 0.56, 0.66), k));
  vec3 u = normalize(cross(n, vec3(0.0, 0.0, 1.0))), w = cross(u, n);
  vec3 r = p - vec3(9.6, 1.55, 1.6);
  vec3 q = vec3(dot(r, u), dot(r, n), dot(r, w));
  if (k > 0.0) q.y += k * (0.07 * sin(q.x * 2.9 + 0.5) * cos(q.z * 2.4 - 0.3) - 0.24 * max(q.x - 0.45, 0.0) + 0.028 * sin(q.z * 6.3 + q.x * 3.1));
  return q;
}
#define GROUP(c, R) bd = length(p - (c)) - (R); if (bd > bMargin){ d = min(d, bd); } else
#define HIT(v, m) { q = (v); if (q < d){ d = q; mat = m; } }
float mapScene(vec3 p, out int mat){
  float d = 1e5, q, bd; mat = 0;
  GROUP(vec3(0.0, 0.3, 0.0), 7.7){
    if (uImpactAge < -0.004){
      float ag = max(uImpactAge + 0.006, 0.0), lift = max(ag - 0.018, 0.0) * 1.35, rr = length(p.xz);
      vec3 pd = p;
      float crackD = 1e3, gapD = 1e3;
      if (ag > 0.0){
        float sec = TAU / 5.0, an = atan(p.z, p.x) + 0.22 * sin(rr * 2.3 + 1.0) + 0.11 * sin(rr * 5.7);
        float si = floor(an / sec), fa = an / sec - si;
        float h1 = hash12(vec2(mod(si, 5.0), 3.7)), mid = (si + 0.5) * sec;
        pd.y -= max(4.1 - rr, 0.0) * min(lift * (1.6 + 4.0 * h1), 0.42) + (h1 - 0.45) * min(lift * 8.0, 0.7);
        pd.y -= (rr - 2.6) * (hash12(vec2(mod(si, 5.0), 9.1)) - 0.5) * min(lift * 9.0, 0.6);
        gapD = (abs(fract(fa * 2.7 + h1 * 3.0) - 0.5) * sec / 2.7) * rr - min(lift * 3.6, 0.42);
        gapD += (textureLod(uNoise, p * vec3(0.55, 0.9, 0.55) + 0.31, 0.0).r - 0.5) * 0.55 * smoothstep(0.0, 0.03, ag);
        pd.xz -= vec2(cos(mid), sin(mid)) * min(lift * (3.0 + 4.0 * h1), 0.6);
        crackD = min(fa, 1.0 - fa) * sec * rr - (0.025 + lift * 5.5);
      }
      vec2 a = abs(pd.xz);
      float oct = max(max(a.x, a.y), (a.x + a.y) * 0.70710678) - 4.1;
      float deck = max(oct, abs(pd.y - 0.17) - 0.17);
      deck = min(deck, max(max(abs(oct + 0.14) - 0.09, abs(pd.y - 0.4) - 0.07), -gapD));
      if (ag > 0.0) deck = max(deck, -gapD - 0.05 - 0.6 * smoothstep(2.0, 3.0, 4.6 - rr));
      if (ag > 0.0) deck = max(max(deck, -crackD), 0.4 + ag * 20.0 + smoothstep(0.1, 0.16, ag) * 2.0 - rr - 0.25 * sin(atan(p.z, p.x) * 7.0) - 0.18 * sin(atan(p.z, p.x) * 3.0 + 1.0)) * 0.7;
      HIT(deck, 1)
    }
  }
  if (uImpactAge < -0.006){
    GROUP(vec3(0.0, 1.0, 0.0), 2.4){
      float b = sdCylinder(p - vec3(0.0, 0.66, 0.0), 1.25, 0.34);
      b = min(b, sdSphere(p - vec3(0.0, 0.95, 0.0), 0.7));
      vec3 h1 = vec3(dot(p.xz, vec2(0.92, 0.39)), p.y, dot(p.xz, vec2(-0.39, 0.92)));
      vec3 h2 = vec3(dot(p.xz, vec2(-0.77, 0.64)), p.y, dot(p.xz, vec2(-0.64, -0.77)));
      vec3 h3 = vec3(dot(p.xz, vec2(-0.29, -0.96)), p.y, dot(p.xz, vec2(0.96, -0.29)));
      b = min(b, sdRoundBox(h1 - vec3(1.42, 0.56, 0.08), vec3(0.3, 0.25, 0.42), 0.04));
      b = min(b, sdRoundBox(h2 - vec3(1.36, 0.49, -0.11), vec3(0.24, 0.17, 0.26), 0.03));
      b = min(b, sdRoundBox(h3 - vec3(1.4, 0.62, 0.0), vec3(0.28, 0.3, 0.2), 0.05));
      HIT(b, 2)
      HIT(sdTorus(p - vec3(0.0, 1.06, 0.0), 1.02, 0.055), 10)
      float cage = 1e9;
      const float STRUT[7] = float[7](0.21, 1.02, 2.27, 2.98, 3.93, 4.74, 5.72);
      for (int i = 0; i < 7; i++){
        float a = STRUT[i];
        vec3 c = vec3(cos(a) * p.x + sin(a) * p.z, p.y, cos(a) * p.z - sin(a) * p.x);
        cage = min(cage, min(sdCapsule(c, vec3(1.32, 0.9, 0.0), vec3(1.2, 1.5, 0.0), 0.07), sdCapsule(c, vec3(1.2, 1.5, 0.0), vec3(0.78, 1.82, 0.0), 0.06)));
      }
      cage = min(cage, sdTorus(p - vec3(0.0, 1.5, 0.0), 1.2, 0.04));
      cage = min(cage, sdTorus(p - vec3(0.0, 1.82, 0.0), 0.78, 0.075));
      cage = min(cage, sdCylinder(p - vec3(0.0, 1.66, 0.0), 0.24, 0.17));
      vec3 cs = vec3(cos(2.6) * p.x + sin(2.6) * p.z, p.y, cos(2.6) * p.z - sin(2.6) * p.x);
      cage = min(cage, sdCapsule(cs, vec3(0.2, 1.6, 0.0), vec3(0.76, 1.82, 0.0), 0.035));
      HIT(cage, 5)
    }
  }
  { GROUP(vec3(9.6, 1.35, 1.6), 2.25){
    float jolt = fxJolt(), shiver = fxShiver();
    HIT(sdRoundBox(p - vec3(9.6, 0.07, 1.6), vec3(0.95, 0.15, 0.95), 0.03), 8)
    HIT(min(sdCylinder(p - vec3(9.6, 0.66, 1.6), 0.24, 0.46), sdCylinder(p - vec3(9.6, 1.1, 1.6), 0.36, 0.08)), 9)
    vec3 yk = p - vec3(9.6, 1.3, 1.6);
    float yoke = sdRoundBox(vec3(yk.x, yk.y, abs(yk.z) - 0.44), vec3(0.11, 0.2, 0.045), 0.02);
    yoke = min(yoke, sdRoundBox(yk + vec3(0.0, 0.14, 0.0), vec3(0.13, 0.05, 0.47), 0.012));
    HIT(yoke, 9)
    HIT(sdCapsule(p, vec3(9.6, 1.44, 1.06), vec3(9.6, 1.44, 2.14), 0.045), 5)
    HIT(sdRoundBox(p - vec3(10.18, 0.36, 2.08), vec3(0.14, 0.2, 0.1), 0.02), 9)
    float drop = sdCapsule(p, vec3(9.86, 1.3, 1.86), vec3(10.12, 0.74, 2.12), 0.024);
    HIT(min(drop, sdCapsule(p, vec3(10.12, 0.74, 2.12), vec3(10.18, 0.52, 2.08), 0.024)), 9)
    vec3 q2 = dishLocal(p);
    float Rd = 1.9, rq = length(q2.xz);
    float shell = abs(length(q2 - vec3(0.0, Rd, 0.0)) - Rd) - 0.045;
    float bent = smoothstep(0.04, 0.2, uImpactAge);
    float bowl = max(shell, max(rq - 1.25 + bent * 0.018 * sin(atan(q2.z, q2.x) * 5.0 + 1.3), q2.y - 0.7));
    float an = atan(q2.z, q2.x), sec = TAU / 7.0, am = mod(an, sec) - sec * 0.5;
    float back = Rd - sqrt(max(Rd * Rd - min(rq, 1.2) * min(rq, 1.2), 0.0));
    float rib = max(length(vec2(rq * sin(am), q2.y - back + 0.075)) - 0.032, rq - 1.22);
    HIT(rib * mix(1.0, 0.6, bent), 9)
    if (uImpactAge > 0.07){
      float tear = dot(q2.xz, vec2(0.91, 0.41)) - 1.0 + 0.05 * sin(q2.z * 9.0 + q2.x * 4.0);
      bowl = max(bowl, tear);
    }
    HIT(bowl * mix(1.0, 0.6, bent), 4)
    vec3 tip = vec3(0.07 * shiver, 1.05, 0.05 * shiver);
    float feed = sdCapsule(q2, vec3(0.0), tip, 0.035);
    feed = min(feed, sdRoundBox(q2 - tip, vec3(0.085, 0.1, 0.085), 0.02));
    feed = min(feed, sdCapsule(q2, vec3(1.1, 0.53, 0.0), tip, 0.022));
    feed = min(feed, sdCapsule(q2, vec3(-1.1, 0.53, 0.0), tip, 0.022));
    HIT(feed, 5)
  } }
  { float th = mastTopple(uImpactAge);
    GROUP(vec3(-12.8, 0.0, -5.0) + (TOPPLE_DIR * sin(th) + vec3(0.0, cos(th), 0.0)) * 3.8, 4.9){
    vec3 mp = p - vec3(-12.8, 0.0, -5.0);
    HIT(sdRoundBox(vec3(abs(mp.x) - 0.6, p.y - 0.05, abs(mp.z) - 0.6), vec3(0.2, 0.11, 0.2), 0.02), 8)
    if (th > 0.0){
      float al = dot(mp.xz, TOPPLE_DIR.xz), sd = dot(mp.xz, vec2(-TOPPLE_DIR.z, TOPPLE_DIR.x));
      float al2 = al * cos(th) - mp.y * sin(th);
      mp = vec3(TOPPLE_DIR.x * al2 - TOPPLE_DIR.z * sd, al * sin(th) + mp.y * cos(th), TOPPLE_DIR.z * al2 + TOPPLE_DIR.x * sd);
    }
    float lean = 0.008 * fxShiver();
    mp.xy = rot2(lean) * mp.xy;
    float fold = smoothstep(${(TOPPLE_LAND - 0.07).toFixed(4)}, ${(TOPPLE_LAND + 0.13).toFixed(4)}, uImpactAge);
    if (fold > 0.0){
      float sd = dot(mp.xz, vec2(-TOPPLE_DIR.z, TOPPLE_DIR.x)), al = dot(mp.xz, TOPPLE_DIR.xz);
      vec2 b = rot2(0.76 * fold) * vec2(al, mp.y - 5.1);
      vec3 up = vec3(TOPPLE_DIR.x * b.x - TOPPLE_DIR.z * sd, 5.1 + b.y, TOPPLE_DIR.z * b.x + TOPPLE_DIR.x * sd);
      HIT(min(max(sdMast(mp, 7.6), mp.y - 4.95), max(sdMast(up, 7.6), 5.22 - up.y)), 5)
    } else { HIT(sdMast(mp, 7.6), 5) }
  } }
  { GROUP(vec3(12.6, 4.6, -8.0), 5.0){
    vec3 mp = p - vec3(12.6, 0.0, -8.0);
    float lean = 0.11 * uWreck + 0.012 * fxShiver();
    mp.xy = rot2(lean) * mp.xy;
    HIT(sdMast(mp, 9.2), 5)
    HIT(sdRoundBox(vec3(abs(mp.x) - 0.6, p.y - 0.05, abs(mp.z) - 0.6), vec3(0.2, 0.11, 0.2), 0.02), 8)
  } }
  { GROUP(vec3(-13.2, 2.1, -8.6), 3.5){
    float b = sdRoundBox(p - vec3(-13.2, 1.44, -8.6), vec3(2.0, 1.46, 1.24), 0.08);
    b = min(b, sdRoundBox(p - vec3(-14.0, 3.18, -8.6), vec3(0.65, 0.34, 0.65), 0.06));
    b = min(b, sdRoundBox(p - vec3(-13.2, 2.95, -8.6), vec3(2.24, 0.06, 1.48), 0.02));
    HIT(b, 7)
    float ac = sdRoundBox(p - vec3(-11.7, 2.4, -7.23), vec3(0.34, 0.24, 0.13), 0.03);
    ac = min(ac, sdRoundBox(p - vec3(-13.0, 3.15, -8.2), vec3(0.34, 0.14, 0.26), 0.03));
    HIT(ac, 4)
    float pipe = sdCapsule(p, vec3(-15.06, 0.0, -7.28), vec3(-15.06, 2.74, -7.28), 0.045);
    pipe = min(pipe, sdCapsule(p, vec3(-15.06, 2.66, -7.29), vec3(-12.25, 2.66, -7.29), 0.028));
    pipe = min(pipe, sdCylinder(p - vec3(-12.6, 3.13, -9.1), 0.13, 0.14));
    HIT(pipe, 5)
    HIT(sdCapsule(p, vec3(-11.9, 2.9, -8.6), vec3(-11.9, 4.7, -8.6), 0.045), 5)
    float age = uImpactAge - 0.09;
    float lift = age > 0.0 ? 0.75 * (1.0 - exp(-7.0 * age) * cos(11.0 * age)) : 0.035;
    vec3 sh = p - vec3(-12.15, 3.04, -7.9);
    float cl = cos(lift), sl = sin(lift);
    vec3 sq3 = vec3(sh.x, sh.y * cl - sh.z * sl, sh.y * sl + sh.z * cl);
    HIT(sdBox(sq3 - vec3(0.0, 0.0, 0.36), vec3(0.56, 0.012, 0.37)), 6)
  } }
  { GROUP(vec3(11.6, 1.5, -11.0), 2.9){
    float b = sdRoundBox(p - vec3(11.6, 1.3, -11.0), vec3(1.8, 1.32, 1.08), 0.07);
    b = min(b, sdRoundBox(p - vec3(11.6, 2.66, -11.0), vec3(2.0, 0.06, 1.28), 0.02));
    HIT(b, 7)
    HIT(sdRoundBox(p - vec3(12.3, 2.9, -10.9), vec3(0.36, 0.18, 0.34), 0.03), 4)
    float pipe = sdCapsule(p, vec3(10.0, 0.0, -9.86), vec3(10.0, 2.6, -9.86), 0.045);
    HIT(min(pipe, sdCylinder(p - vec3(10.8, 2.88, -11.2), 0.12, 0.18)), 5)
  } }
  return d;
}
bool nearSet(vec3 ro, vec3 rd){
  const vec4 B[7] = vec4[7](vec4(0.0, 0.3, 0.0, 7.0), vec4(9.6, 1.35, 1.6, 2.3), vec4(-15.2, 2.8, -5.9, 7.2), vec4(12.6, 4.6, -8.0, 5.1),
    vec4(-13.2, 2.1, -8.6, 3.5), vec4(11.6, 1.5, -11.0, 2.9), vec4(0.0, 1.0, 0.0, 2.4));
  for (int i = 0; i < 7; i++){
    vec3 oc = ro - B[i].xyz; float b = dot(oc, rd), c = dot(oc, oc) - B[i].w * B[i].w;
    if (c < 0.0 || (b < 0.0 && b * b > c)) return true;
  }
  return false;
}
float traceSet(vec3 ro, vec3 rd, float tmax, out int mat){
  mat = 0;
  vec2 h = boxHit(ro, rd, BMIN, BMAX);
  float t = max(h.x, 0.0), t1 = min(h.y, tmax);
  if (t1 <= t || !nearSet(ro, rd)) return -1.0;
  for (int i = 0; i < 100; i++){
    int m; float d = mapScene(ro + rd * t, m);
    if (d < 0.0006 * t){ mat = m; return t; }
    t += d;
    if (t > t1) break;
  }
  return -1.0;
}`;

  const SET_ENV = `
#include <worldlight>
#include <color>
${SET_SDF}
uniform float uCrater, uHeat, uBeamPow, uPowerOn, uHole, uNow, uDim, uScud, uGain;
uniform float uSmokeBounce;
uniform vec3 uBeamCol;
uniform sampler2D uLightVol;
uniform ivec3 uNHalf; uniform ivec2 uTileHalf;
uniform vec3 uDomMin, uDomSize;
vec3 sceneNormal(vec3 p){
  const vec2 k = vec2(1.0, -1.0); int m;
  const float e = 0.006;
  return normalize(k.xyy * mapScene(p + k.xyy * e, m) + k.yyx * mapScene(p + k.yyx * e, m) +
                   k.yxy * mapScene(p + k.yxy * e, m) + k.xxx * mapScene(p + k.xxx * e, m));
}
float softShadow(vec3 ro, vec3 rd, float tmax, float k){
  float t = 0.05, res = 1.0;
  for (int i = 0; i < 28; i++){
    if (t >= tmax) break;
    bMargin = max(0.3, t / k);
    int m; float d = mapScene(ro + rd * t, m);
    res = min(res, k * d / t);
    if (res < 0.01) break;
    t += clamp(d, 0.07, 2.0);
  }
  bMargin = 0.3;
  return res < 0.01 ? 0.0 : saturate(res);
}
float smokeShadow(vec3 p){
  vec3 u = (p - uDomMin) / uDomSize;
  if (any(lessThan(u.xz, vec2(0.0))) || any(greaterThan(u.xz, vec2(1.0))) || u.y > 1.0) return 1.0;
  vec3 g = clamp(u * vec3(uNHalf), vec3(0.5), vec3(uNHalf) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf; int z0 = int(zf), z1 = min(z0 + 1, uNHalf.z - 1);
  vec2 size = vec2(uNHalf.xy * uTileHalf);
  float a = textureLod(uLightVol, (vec2(ivec2(z0 % uTileHalf.x, z0 / uTileHalf.x) * uNHalf.xy) + g.xy) / size, 0.0).x;
  float b = textureLod(uLightVol, (vec2(ivec2(z1 % uTileHalf.x, z1 / uTileHalf.x) * uNHalf.xy) + g.xy) / size, 0.0).x;
  return exp(-mix(a, b, fz) * 0.7);
}
vec3 shadeSet(vec3 p, vec3 rd, float t, int mat){
  vec3 n = sceneNormal(p), v = -rd;
  vec3 dpdx, dpdy;
  fxRayFootprint(rd, n, t, dpdx, dpdy);
  float g2 = textureLod(uNoise, p * 0.9, 0.0).r;
  vec3 emis = vec3(0.0);
  Surface s;
  float deckScorch = 0.0;
  if (mat == 1 || mat == 11 || mat == 12){
    vec3 c = p, sz = vec3(1.0); float kerb = 0.0, plate = 0.0;
    if (mat == 1 && uImpactAge >= 0.0){
      vec2 w = vec2(textureLod(uNoise, p * 0.7 + 0.37, 0.0).b, textureLod(uNoise, p * 0.7 + 0.81, 0.0).b) - 0.5;
      vec2 w2 = vec2(textureLod(uNoise, p * 2.4 + 0.13, 0.0).r, textureLod(uNoise, p * 2.4 + 0.59, 0.0).r) - 0.5;
      vec2 q = p.xz + w * 1.3 + w2 * 0.34;
      float r = length(p.xz), crack = 0.0, aw = length(dpdx) + length(dpdy);
      for (int i = 0; i < 9; i++){
        float fi = float(i);
        float ang = fi * 0.698 + (hash12(vec2(fi, 3.7)) - 0.5) * 0.6;
        vec2 d = vec2(cos(ang), sin(ang));
        float along = dot(q, d), across = abs(dot(q, vec2(-d.y, d.x)));
        float len = 2.2 + 2.6 * hash12(vec2(fi, 9.1));
        float wd = 0.2 * saturate(1.0 - along / len) + 0.045 + uImpactAge * 1.6;
        if (along > 0.3 && along < len){
          crack = max(crack, 1.0 - smoothstep(wd * 0.4, wd + aw * 0.5, across));
          deckScorch = max(deckScorch, 1.0 - smoothstep(wd, wd * 2.6 + aw, across));
        }
      }
      emis += vec3(1.0, 0.45, 0.12) * crack * 11.0 * exp(-0.12 * r) * exp(-uImpactAge * 4.0)
            + vec3(1.0, 0.8, 0.66) * 2.4 * exp(-r * r * 0.9);
    }
    if (mat == 1){
      float oct = max(max(abs(p.x), abs(p.z)), (abs(p.x) + abs(p.z)) * 0.7071) - 4.1;
      kerb = step(-0.4, oct); plate = step(0.7, n.y) * (1.0 - kerb);
    } else if (mat == 12){
      float best = 1e5;
      for (int i = 0; i < 7; i++){
        vec3 z; vec3 q = plateLocal(i, p, uImpactAge, z);
        float d = sdPlate(q, z);
        if (d < best){ best = d; c = q; sz = z; }
      }
      kerb = 0.0; plate = step(sz.y * 0.8, c.y);
    } else {
      float best = 1e5;
      for (int i = 0; i < 4; i++){
        vec3 q = curbLocal(i, p);
        float d = dot(q, q);
        if (d < best){ best = d; c = q; }
      }
      kerb = 1.0;
    }
    if (plate > 0.5){
      s = fxTriplanar(MAT_METALPLATE, c, n, 0.8, dpdx, dpdy);
      s.albedo = mix(s.albedo, vec3(dot(s.albedo, vec3(0.3, 0.6, 0.1))), 0.72) * vec3(0.74, 0.72, 0.69);
    } else {
      s = fxTriplanar(MAT_CONCRETE, c, n, 0.7, dpdx, dpdy);
      s.albedo *= 0.55;
    }
    float grime = textureLod(uNoise, c * 0.45 + 0.2, 0.0).b, chip = textureLod(uNoise, c * 2.3 + 0.6, 0.0).r;
    if (kerb > 0.5){
      float st = smoothstep(0.46, 0.54, fract((c.x + c.z + c.y * 1.5) * 1.6));
      vec3 paint = mix(vec3(0.055, 0.046, 0.04), vec3(0.2, 0.135, 0.055), st) * (0.65 + 0.55 * g2);
      float worn = smoothstep(0.52, 0.74, chip + (grime - 0.5) * 0.7) * 0.95;
      paint = mix(paint, vec3(0.04, 0.028, 0.022), smoothstep(0.42, 0.62, grime + 0.3 * g2) * smoothstep(0.06, 0.55, uImpactAge));
      s.albedo = mix(paint, s.albedo, saturate(worn));
      if (mat == 1){
        float joint = abs(fract(atan(c.z, c.x) / TAU * 18.0 + 0.5) - 0.5) * 1.45;
        s.albedo *= 1.0 - 0.75 * (1.0 - smoothstep(0.012, 0.035, joint));
        if (c.y > 0.285 && plate < 0.5){
          float edge = smoothstep(0.285, 0.3, c.y) * smoothstep(-0.14, -0.1, max(max(abs(c.x), abs(c.z)), (abs(c.x) + abs(c.z)) * 0.7071) - 4.1);
          s.albedo = mix(s.albedo, vec3(0.19, 0.17, 0.15) * (0.6 + 0.8 * grime), edge);
          s.rough = mix(s.rough, 0.38, edge); s.metal = mix(s.metal, 0.7, edge);
        }
      }
    } else {
      float scuff = smoothstep(0.6, 0.7, textureLod(uNoise, vec3(c.x * 1.6 + c.z * 0.4, c.y, c.z * 0.14) + 0.37, 0.0).b);
      s.albedo = mix(s.albedo, vec3(0.3, 0.27, 0.23), scuff * 0.35);
      s.rough = mix(s.rough, 0.35, scuff * 0.6);
      s.albedo = mix(s.albedo, vec3(0.19, 0.18, 0.17), smoothstep(0.73, 0.82, chip) * 0.45);
      if (mat == 1){
        vec2 pq = vec2(0.924 * c.x + 0.383 * c.z, -0.383 * c.x + 0.924 * c.z) / 1.35;
        vec2 gd = (0.5 - abs(fract(pq) - 0.5)) * 1.35;
        s.albedo *= 1.0 - 0.6 * (1.0 - smoothstep(0.012, 0.03, min(gd.x, gd.y)));
        float bolt = 1.0 - smoothstep(0.026, 0.038, length(gd - 0.12));
        s.albedo = mix(s.albedo, vec3(0.3, 0.26, 0.22), bolt * 0.7);
        s.albedo = mix(s.albedo, vec3(0.11, 0.055, 0.025), 0.6 * smoothstep(0.09, 0.02, min(gd.x, gd.y)) * smoothstep(0.45, 0.7, grime));
      }
    }
    s.albedo *= 1.0 - 0.35 * smoothstep(0.52, 0.68, grime);
    s.albedo *= 1.0 - 0.8 * deckScorch;
    if (uCrater > 0.0){
      float r = length(p.xz);
      s.albedo *= 1.0 - 0.65 * smoothstep(6.0, 3.5, r) * smoothstep(0.06, 0.5, uImpactAge);
      float torn = 1.0 - smoothstep(0.5, 0.8, abs(n.y));
      float side = mat == 12 ? smoothstep(0.15, 0.75, dot(c.xz / max(length(c.xz), 1e-3), vec2(-0.93, 0.37))) : 1.0;
      emis += blackbodyColor(1200.0) * torn * side * smoothstep(5.4, 3.4, r + (g2 - 0.6) * 1.6) * uHeat * uCrater * (mat == 12 ? 0.9 : 2.0) * smoothstep(0.55, 0.74, textureLod(uNoise, c * 1.7 + 0.1, 0.0).r) * smoothstep(0.58, 0.72, textureLod(uNoise, c * 5.0, 0.0).r);
    }
  } else if (mat == 2){
    s = fxTriplanar(MAT_METALPLATE, p, n, 0.45, dpdx, dpdy);
    s.albedo *= vec3(0.6, 0.66, 0.74);
    s.albedo *= 1.0 - 0.45 * smoothstep(0.45, 0.65, textureLod(uNoise, p * vec3(1.4, 0.5, 1.4), 0.0).b);
    float ang = atan(p.z, p.x), rr = length(p.xz);
    const vec4 SLOT[4] = vec4[4](vec4(0.52, 0.035, 0.66, 0.21), vec4(1.33, 0.085, 0.71, 0.3), vec4(2.42, 0.022, 0.6, 0.12), vec4(4.1, 0.06, 0.7, 0.24));
    float wd = 1e9, core = 0.0;
    for (int i = 0; i < 4; i++){
      vec4 q = SLOT[i];
      float across = atan(sin(ang - q.x), cos(ang - q.x)) * rr, y = p.y - q.z;
      float d = max(abs(across) - q.y * 1.25, abs(y) - q.w);
      if (d < wd){ wd = d; core = max(1.0 - 0.6 * sq(across / (q.y * 1.25)) - 0.25 * sq(y / q.w), 0.0); }
    }
    float aa = length(dpdx) + length(dpdy) + 0.004;
    float on_ = step(0.95, rr) * (1.0 - smoothstep(0.4, 0.65, abs(n.y)));
    float lit = (1.0 - smoothstep(-aa, aa, wd)) * on_;
    float h1 = hash12(vec2(floor(ang * 1.7), 3.7));
    float frost = 0.55 + 0.9 * textureLod(uNoise, p * vec3(7.0, 11.0, 7.0), 0.0).r;
    float bezel = (1.0 - smoothstep(-aa, aa, wd - 0.035)) * on_ - lit;
    s.albedo *= 1.0 - 0.8 * saturate(bezel);
    s.albedo *= 1.0 - lit * 0.7;
    float coil = 0.18 + 0.82 * smoothstep(-0.4, 0.8, sin(p.y * TAU * 15.0 + 1.6 * sin(ang * 7.0 + h1 * 6.0)));
    float streak = textureLod(uNoise, p * vec3(2.3, 0.3, 2.3) + 0.4, 0.0).g;
    s.albedo = mix(s.albedo, vec3(0.09, 0.042, 0.018), 0.85 * smoothstep(0.48, 0.7, streak + (g2 - 0.6) * 0.5));
    emis += vec3(0.2, 0.68, 1.0) * lit * core * frost * coil * smoothstep(0.25, 0.6, streak) * (0.6 + 1.9 * uCharge * uCharge) * uDim;
  } else if (mat == 10){
    s = fxTriplanar(MAT_METALPLATE, p, n, 0.4, dpdx, dpdy);
    s.albedo *= 0.15;
    float ang = atan(p.z, p.x);
    float off_ = atan(sin(ang - 2.25), cos(ang - 2.25));
    float run = (1.0 - smoothstep(0.22, 0.34, abs(off_))) * smoothstep(0.42, 0.58, textureLod(uNoise, vec3(ang * 1.9, 0.3, 0.7), 0.0).b);
    float pulse = 0.85 + 0.3 * textureLod(uNoise, vec3(uNow * 0.7, 0.2, 0.3), 0.0).b;
    emis = vec3(0.18, 0.55, 1.0) * (0.55 + 2.8 * uCharge * uCharge) * (0.06 + 0.8 * run) * pulse * (1.0 + 0.3 * sin(uNow * 34.0) * uCharge) * uDim;
  } else if (mat == 4){
    s = fxTriplanar(MAT_METALPLATE, p, n, 0.6, dpdx, dpdy);
    float k = luma(s.albedo);
    s.albedo = vec3(0.46, 0.44, 0.41) * (0.55 + 2.2 * k);
    s.albedo = mix(s.albedo, vec3(0.2, 0.09, 0.035), smoothstep(0.55, 0.75, textureLod(uNoise, p * vec3(0.9, 0.12, 0.9), 0.0).b + (g2 - 0.6) * 0.4));
    s.metal = 0.0; s.rough = 0.48;
    vec3 q2 = dishLocal(p);
    float rr = length(q2.xz), an = atan(q2.z, q2.x);
    float seam = max(1.0 - smoothstep(0.008, 0.02, abs(rr - 0.64)), 1.0 - smoothstep(0.008, 0.02, abs(fract(an / TAU * 8.0 + 0.5) - 0.5) * rr * 0.785));
    s.albedo *= 1.0 - 0.55 * seam * step(rr, 1.21) * step(0.14, rr);
    s.albedo = mix(s.albedo, vec3(0.34, 0.22, 0.12) * (0.7 + 0.6 * g2), smoothstep(0.6, 0.1, length(q2.xz + vec2(-0.5, 0.0))) * step(0.0, q2.y) * 0.75);
  } else if (mat == 5){
    s = fxTriplanar(MAT_RUST, p, n, 0.5, dpdx, dpdy);
    float bled = smoothstep(0.42, 0.7, textureLod(uNoise, p * vec3(1.3, 0.35, 1.3) + 0.4, 0.0).b + (g2 - 0.6) * 0.5);
    s.albedo = mix(vec3(0.3, 0.305, 0.3) * (0.7 + 0.5 * g2), s.albedo * 0.75, bled * 0.85);
    s.metal = 0.15; s.rough = 0.55;
  } else if (mat == 6){
    s = fxTriplanar(MAT_METALPLATE, p, n, 0.7, dpdx, dpdy);
    float k = luma(s.albedo);
    s.albedo = vec3(0.24, 0.24, 0.23) * (0.55 + 1.9 * k);
    s.albedo = mix(s.albedo, vec3(0.19, 0.075, 0.025) * (0.6 + g2), smoothstep(0.5, 0.66, textureLod(uNoise, p * 0.8 + 0.2, 0.0).b + (g2 - 0.6) * 0.5));
    s.n = normalize(s.n + vec3(sin(p.x * TAU * 8.0) * 0.45, 0.0, 0.0));
    s.metal = 0.45; s.rough = 0.45;
  } else if (mat == 8){
    s = fxTriplanar(MAT_CONCRETE, p, n, 0.8, dpdx, dpdy);
    s.albedo *= vec3(0.72, 0.66, 0.58) * (0.75 + 0.5 * g2);
    s.albedo = mix(s.albedo, vec3(0.3, 0.19, 0.1), smoothstep(0.16, 0.0, p.y) * 0.7);
  } else if (mat == 9){
    s = fxTriplanar(MAT_METALPLATE, p, n, 0.5, dpdx, dpdy);
    s.albedo = vec3(0.075, 0.08, 0.085) * (0.6 + 1.6 * luma(s.albedo));
    s.albedo = mix(s.albedo, vec3(0.14, 0.055, 0.02), smoothstep(0.55, 0.72, textureLod(uNoise, p * 1.7 + 0.6, 0.0).b + (g2 - 0.6) * 0.4));
    s.metal = 0.35; s.rough = 0.5;
  } else {
    s = fxTriplanar(MAT_METALPLATE, p, n, 0.9, dpdx, dpdy);
    float k = luma(s.albedo);
    bool left = p.x < 0.0;
    bool zWall = abs(n.z) > abs(n.x);
    vec2 hc = left ? vec2(-13.2, -8.6) : vec2(11.6, -11.0), hs = left ? vec2(2.0, 1.24) : vec2(1.8, 1.08);
    float along = zWall ? p.x - hc.x : p.z - hc.y;
    float hw = zWall ? hs.x : hs.y, top_ = left ? 2.9 : 2.62;
    float wall = step(abs(n.y), 0.5) * step(p.y, top_) * step(abs(along), hw + 0.03);
    float rib = sin(along * TAU * 3.2);
    n = normalize(n + (zWall ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0)) * rib * 0.5 * wall);
    s.n = normalize(mix(s.n, n, 0.6));
    vec3 paint = left ? vec3(0.36, 0.27, 0.17) : vec3(0.22, 0.27, 0.27);
    s.albedo = paint * (0.55 + 2.0 * k) * (0.86 + 0.14 * rib * wall);
    float g3 = textureLod(uNoise, p * vec3(1.9, 0.16, 1.9), 0.0).b + (g2 - 0.6) * 0.45;
    float rust = smoothstep(0.52, 0.68, textureLod(uNoise, p * vec3(0.55, 0.3, 0.55) + 0.3, 0.0).b + (g2 - 0.6) * 0.5 + 0.12 * smoothstep(0.5, 0.0, p.y));
    s.albedo = mix(s.albedo, vec3(0.17, 0.065, 0.022) * (0.6 + 1.1 * g2), rust);
    float run = smoothstep(0.53, 0.66, g3) * smoothstep(0.15, top_, p.y) * wall;
    s.albedo = mix(s.albedo, vec3(0.11, 0.045, 0.018), run * 0.8);
    float dust = smoothstep(0.55, 0.0, p.y + (textureLod(uNoise, p * 0.9 + 0.5, 0.0).b - 0.5) * 0.9);
    s.albedo = mix(s.albedo, vec3(0.4, 0.25, 0.13) * (0.7 + 0.6 * g2), dust * 0.85);
    s.metal = 0.0; s.rough = mix(0.55, 0.88, max(rust, dust));
    for (int i = 0; i < 3; i++){
      float fi = float(i) + (left ? 0.0 : 5.0) + (zWall ? 0.0 : 2.0);
      vec2 pc = vec2((hash11(fi + 1.3) * 1.6 - 0.8) * hw, 0.35 + hash11(fi + 4.7) * (top_ - 0.6)), ph2 = vec2(0.16 + 0.22 * hash11(fi + 2.9), 0.12 + 0.2 * hash11(fi + 7.7));
      vec2 dq = abs(vec2(along, p.y) - pc) - ph2;
      if (wall > 0.5 && max(dq.x, dq.y) < 0.0){
        vec3 pp = hash11(fi + 8.1) < 0.55 ? vec3(0.2, 0.2, 0.19) : vec3(0.2, 0.09, 0.05);
        float edge = 1.0 - smoothstep(0.0, 0.018, -max(dq.x, dq.y));
        float rivet = 1.0 - smoothstep(0.008, 0.016, length(vec2(fract(along * 7.0) - 0.5, (dq.y + 0.03) * 7.0) / 7.0));
        s.albedo = pp * (0.55 + 1.8 * k) * (1.0 - 0.45 * edge) * (1.0 - 0.5 * rivet);
      }
    }
    if (n.y > 0.5 && p.y > top_ - 0.05){
      float ridge = sin(p.x * TAU * 3.4);
      s.n = normalize(s.n + vec3(ridge * 0.1, 0.0, 0.0));
      s.albedo *= (0.93 + 0.07 * ridge) * (1.0 - 0.4 * (1.0 - smoothstep(0.01, 0.03, abs(fract(p.x * 1.05 + 0.3) - 0.5) / 1.05)));
      s.albedo = mix(s.albedo, vec3(0.2, 0.08, 0.03), smoothstep(0.5, 0.65, textureLod(uNoise, p * vec3(1.6, 1.0, 0.25), 0.0).b + (g2 - 0.6) * 0.3));
    }
    s.ao *= 1.0 - 0.45 * smoothstep(top_ - 0.28, top_, p.y) * wall;
    if (wall > 0.5){
      vec2 dq = vec2(along - (-0.6 * hw), p.y - 1.06);
      float dd = max(abs(dq.x) - min(0.48, hw * 0.34), abs(dq.y) - 1.04);
      if (dd < 0.06){
        float frame = step(0.0, dd);
        s.albedo = mix(vec3(0.09, 0.055, 0.035) * (0.6 + 1.4 * k) * (1.0 - 0.3 * step(0.8, fract(p.y * 3.1))), vec3(0.3, 0.27, 0.22) * (0.6 + k), frame);
        s.albedo = mix(s.albedo, vec3(0.55, 0.5, 0.4), step(length(dq - vec2(0.15, -0.02)), 0.035));
        s.albedo = mix(s.albedo, vec3(0.3, 0.19, 0.1), dust * 0.7);
        s.n = n;
      }
      for (int i = 0; i < 2; i++){
        float cx = (i == 0 ? 0.06 : 0.64) * hw, cy = top_ * 0.6;
        vec2 wq = vec2(along - cx, p.y - cy), half_ = vec2(min(0.42, hw * 0.22), 0.4);
        float wd = max(abs(wq.x) - half_.x, abs(wq.y) - half_.y);
        if (wd > 0.065) continue;
        if (wd > 0.0){
          s.albedo = vec3(0.34, 0.3, 0.24) * (0.6 + 1.2 * k) * (wq.y < -half_.y ? 1.5 : 1.0);
          s.n = n; s.rough = 0.6;
        } else {
          float recess = smoothstep(0.45, 1.0, wq.y / half_.y) + 0.7 * smoothstep(0.7, 1.0, (zWall ? -wq.x : wq.x) / half_.x);
          float bar = max(step(abs(wq.x), 0.016), step(abs(wq.y - 0.04), 0.012));
          float lit = step(0.45, hash12(vec2(float(i) * 3.7 + (zWall ? 1.0 : 5.0), left ? 2.0 : 9.0)));
          s.albedo = mix(vec3(0.02, 0.026, 0.036), vec3(0.12, 0.1, 0.08), bar);
          s.rough = 0.12; s.n = n;
          float blind = 0.75 + 0.25 * step(0.35, fract(wq.y * 16.0));
          float blown = step(0.09, uImpactAge);
          float shard = step(0.72, max(abs(wq.x) / half_.x, abs(wq.y) / half_.y) + (textureLod(uNoise, p * 4.0, 0.0).b - 0.5) * 0.9);
          if (blown > 0.5){ s.albedo = mix(vec3(0.004), vec3(0.05, 0.06, 0.07), max(shard, bar)); s.rough = mix(0.9, 0.08, shard); }
          emis += vec3(1.0, 0.58, 0.22) * lit * (1.0 - bar) * (1.0 - 0.75 * saturate(recess)) * blind * (0.45 + 0.55 * smoothstep(-0.2, 0.2, wq.y)) * 0.17 * uPowerOn * (0.75 + 0.5 * g2) * (1.0 - blown);
        }
      }
    }
  }
  if (uImpactAge >= 0.0 && uImpactAge < 0.05 && (mat == 2 || mat == 10 || mat == 5) && p.y < 2.2){
    float hit = smoothstep(1.35, 0.15, length(p.xz) + (textureLod(uNoise, p * 1.9, 0.0).b - 0.5) * 0.8) * smoothstep(0.5, 1.5, p.y);
    emis += mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.95, 0.88), hit * hit) * hit * 8.0 * (0.12 + 0.88 * smoothstep(0.42, 0.62, textureLod(uNoise, p * 3.1 + 0.3, 0.0).r));
  }
  if (uCrater > 0.0){
    float hd = length(p.xz);
    float facing = saturate(dot(n, vec3(-p.x, 0.0, -p.z) / max(hd, 1e-3)) * 1.3 + 0.18);
    float char_ = smoothstep(0.1, 0.6, uImpactAge) * mix(0.25, 1.0, smoothstep(3.1, 4.1, uImpactAge)) * facing * smoothstep(17.0, 6.0, hd + (textureLod(uNoise, p * 0.21, 0.0).b - 0.6) * 9.0);
    if (mat == 4) char_ *= 0.3;
    s.albedo = mix(s.albedo, vec3(0.011, 0.009, 0.008), char_ * 0.85);
    s.rough = mix(s.rough, 0.8, char_ * 0.7); s.metal *= 1.0 - char_; emis *= 1.0 - char_;
    emis += blackbodyColor(1200.0) * smoothstep(0.5, 0.85, char_) * smoothstep(0.76, 0.83, textureLod(uNoise, p * 1.3 + 0.4, 0.0).b) * uHeat * 0.45 * smoothstep(11.0, 6.0, hd);
  }
  int m;
  float ao = 0.35 + 0.65 * saturate(mapScene(p + n * 0.14, m) / 0.14) * (0.5 + 0.5 * saturate(mapScene(p + n * 0.5, m) / 0.5));
  s.ao *= ao * (0.55 + 0.45 * smoothstep(0.0, 0.55, p.y));
  float sh = fxSunShadow(p + n * 0.03, n) * smokeShadow(p);
  if (uBeamPow > 0.3){
    vec3 L = vec3(0.0, clamp(p.y + 1.2 + length(p.xz) * 0.2, 1.4, 6.0), 0.0) - p; float ld = length(L);
    float bsh = softShadow(p + n * 0.03, L / ld, ld - 1.4, 14.0);
    s.albedo *= mix(1.0, 0.55 + 0.45 * bsh, saturate(uBeamPow / 12.0));
    float r = length(p.xz);
    vec3 Ln = normalize(vec3(-p.x, 0.75 * r + 1e-3, -p.z));
    emis += s.albedo / PI * vec3(0.32, 0.52, 1.0) * 0.55 * uBeamPow / (r + 5.0) * max(dot(s.n, Ln), 0.0) * bsh;
  }
  if (uSmokeBounce > 0.0){
    vec3 Lp = normalize(vec3(0.3 - p.x, max(6.0 - p.y, 1.0), -1.6 - p.z));
    emis += s.albedo * vec3(1.0, 0.45, 0.18) * 0.6 * uSmokeBounce * max(dot(s.n, Lp) * 0.7 + 0.3, 0.0) * s.ao / (1.0 + dot(p.xz, p.xz) * 0.012);
  }
  return fxWorldLight(s, p, v, sh) + emis * uGain;
}
float scudBody(vec2 w){
  float a = textureLod(uNoise, vec3(w * 0.024, 0.317), 0.0).b;
  return a + (textureLod(uNoise, vec3(w * 0.066 + a * 0.22, 0.731), 0.0).r - 0.6) * 0.55;
}
vec3 scud(vec3 col, vec3 ro, vec3 rd){
  float k = uScud;
  if (k <= 0.001 || rd.y <= 0.02) return col;
  float t = (16.0 - ro.y) / rd.y;
  vec3 cp = ro + rd * t;
  float d = length(cp.xz);
  if (d > 34.0) return col;
  float swirl = uScud * 0.45 * exp(-d * 0.11) * (1.0 + 0.1 * uNow);
  mat2 turn = rot2(swirl + uNow * 0.012);
  vec2 q = turn * cp.xz;
  vec2 w = q + vec2(uNow * 0.35, 0.0);
  w += (vec2(textureLod(uNoise, vec3(w * 0.018 + 0.3, 0.317), 0.0).b, textureLod(uNoise, vec3(w * 0.018 + 0.8, 0.317), 0.0).b) - 0.5) * 10.0;
  vec2 ws = rot2(0.5) * w; ws.x *= 0.78;
  float body = scudBody(ws);
  float dens = smoothstep(0.43, 0.76, body);
  float rag = (textureLod(uNoise, vec3(q * 0.06, 0.317), 0.0).b - 0.5) * 1.6 + (textureLod(uNoise, vec3(q * 0.17, 0.731), 0.0).r - 0.6) * 0.8;
  vec2 rp = rot2(0.55) * cp.xz;
  float d2 = length(rp * vec2(rp.x > 0.0 ? 0.55 : 0.85, 1.45)) * max(1.0 + rag, 0.35);
  dens *= mix(1.0, smoothstep(uHole * 0.55, uHole * 1.55, d2 + rag * 3.0), step(0.05, uHole));
  dens *= smoothstep(34.0, 12.0, d + rag * 9.0) * smoothstep(0.02, 0.12, rd.y) * k;
  if (dens <= 0.001) return col;
  vec2 sunStep = turn * uWSunDir.xz * 3.0; sunStep = rot2(0.5) * sunStep; sunStep.x *= 0.62;
  float toward = scudBody(ws + sunStep);
  float shade = saturate((toward - 0.42) * 3.2 + (body - 0.55) * 1.6);
  vec3 cc = mix(vec3(0.5, 0.17, 0.12), vec3(0.04, 0.022, 0.072), shade);
  cc = mix(cc, vec3(0.16, 0.065, 0.14), smoothstep(0.55, 0.8, body) * (1.0 - shade));
  cc += uBeamCol * uBeamPow * uGain * 0.016 / (1.0 + sq(d / 5.5)) * (0.25 + 1.3 * smoothstep(0.45, 0.85, body));
  return mix(col, cc, saturate(dens * 0.7));
}
vec3 fxEnvironment(vec3 ro, vec3 rd, out float dist){
  int mat; float t = traceSet(ro, rd, 90.0, mat);
  if (t < 0.0){ dist = -1.0; return scud(fxSky(rd), ro, rd); }
  dist = t;
  vec3 p = ro + rd * t;
  return fxAtmos(shadeSet(p, rd, t, mat), ro, p);
}`;

  const SET_SHADOW = `
#include <common>
${SET_SDF}
uniform mat4 uSunVP, uSunInvVP;
uniform float uSize;
out vec4 o;
void main(){
  o = vec4(1.0);
  vec2 ndc = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  vec4 a = uSunInvVP * vec4(ndc, -1.0, 1.0), b = uSunInvVP * vec4(ndc, 1.0, 1.0);
  vec3 ro = a.xyz / a.w, rd = b.xyz / b.w - ro;
  float len = length(rd); rd /= len;
  int mat; float t = traceSet(ro, rd, len, mat);
  if (t < 0.0) return;
  vec4 c = uSunVP * vec4(ro + rd * (t + 0.02), 1.0);
  o = vec4(c.z / c.w * 0.5 + 0.5);
}`;
  const SHADOW_COPY = `
uniform sampler2D uSrc;
uniform float uSize;
void main(){
  float d = texelFetch(uSrc, ivec2(gl_FragCoord.xy / uSize * vec2(textureSize(uSrc, 0))), 0).r;
  if (d >= 1.0) discard;
  gl_FragDepth = d;
}`;
  FX.worldItem('beamShadow', {
    order: 6,
    create: (world, o) => ({ draw() {}, drawShadow(w, f) { o.cast(w, f); } }),
  });

  const CHAR = `
#include <common>
#include <noisetex>
#include <scenedepth>
uniform float uCrater;
uniform vec4 uScorch[4];
out vec4 o;
vec3 at(vec2 off){ return uCamPos + rayDir(gl_FragCoord.xy + off) * min(sceneDistance((gl_FragCoord.xy + off) / uViewport), 200.0); }
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float dist = sceneDistance(uv);
  vec3 p = uCamPos + rayDir(gl_FragCoord.xy) * min(dist, 200.0);
  vec3 xa = at(vec2(1.0, 0.0)) - p, xb = p - at(vec2(-1.0, 0.0)), ya = at(vec2(0.0, 1.0)) - p, yb = p - at(vec2(0.0, -1.0));
  vec3 n = cross(dot(xa, xa) < dot(xb, xb) ? xa : xb, dot(ya, ya) < dot(yb, yb) ? ya : yb);
  o = vec4(0.0);
  float hd = length(p.xz);
  if (dist > 60.0 || hd > 22.0 || p.y < 0.12) return;
  n = normalize(n);
  if (dot(n, uCamPos - p) < 0.0) n = -n;
  float up = smoothstep(0.12, 0.4, p.y);
  float facing = saturate(dot(n, vec3(-p.x, 0.0, -p.z) / max(hd, 1e-3)) * 1.3 + 0.2);
  float k = uCrater * up * facing * smoothstep(18.0, 6.0, hd + (textureLod(uNoise, p * 0.21, 0.0).b - 0.6) * 9.0);
  k *= 1.0 - 0.7 * smoothstep(1.9, 1.3, length(p - vec3(9.6, 1.8, 1.6)));
  float a = k * 0.82;
  for (int i = 0; i < 4; i++){
    vec3 d = (p - uScorch[i].xyz) * vec3(1.0, 0.55, 1.0);
    float r = length(d) + (textureLod(uNoise, p * vec3(2.3, 0.6, 2.3), 0.0).b - 0.6) * 0.9;
    a = max(a, uScorch[i].w * 0.78 * smoothstep(0.85, 0.15, r));
  }
  o = vec4(vec3(0.0022, 0.0016, 0.0014) * a, a);
}`;

  const PALL = `
#include <common>
#include <noisetex>
#include <scenedepth>
uniform float uT, uAmt, uBeam;
out vec4 o;
float dens(vec3 p){
  vec2 c = p.xz - vec2(1.6, -0.6);
  float r = length(c);
  if (r > 24.0 || p.y > 3.2) return 0.0;
  vec3 q = vec3(p.x * 0.052 - uT * 0.022, p.y * 0.12 - uT * 0.009, p.z * 0.064);
  float n = textureLod(uNoise, q, 0.0).b;
  float foot = smoothstep(1.0, 0.35, r / (9.0 + 22.0 * max(n - 0.3, 0.0))) * (0.1 + 0.9 * smoothstep(3.0, 7.0, r));
  float wisp = smoothstep(0.34, 0.72, textureLod(uNoise, q * vec3(1.1, 3.3, 3.3) + vec3(0.21, -uT * 0.014, 0.37), 0.0).b);
  foot *= 1.0 - 0.85 * smoothstep(-0.5, 1.8, p.z) * smoothstep(6.0, 3.0, abs(p.x)) * smoothstep(10.5, 7.0, p.z);
  return foot * (0.3 + 0.7 * wisp) * exp(-max(p.y, 0.0) / (0.32 + 1.1 * n * n)) * smoothstep(24.0, 17.0, r);
}
void main(){
  o = vec4(0.0);
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float far = min(sceneDistance(gl_FragCoord.xy / uViewport), 120.0);
  float t0 = 0.0, t1 = far;
  if (abs(rd.y) > 1e-4){
    float a = (3.0 - ro.y) / rd.y, b = (-0.4 - ro.y) / rd.y;
    t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b));
  }
  vec2 oc = ro.xz - vec2(1.6, -0.6);
  float A = dot(rd.xz, rd.xz), B = dot(oc, rd.xz), C = dot(oc, oc) - 576.0, D = B * B - A * C;
  if (D <= 0.0) return;
  D = sqrt(D);
  t0 = max(t0, (-B - D) / A); t1 = min(t1, (-B + D) / A);
  if (t1 <= t0) return;
  float ds = (t1 - t0) / 22.0, T = 1.0;
  vec3 col = vec3(0.0);
  vec3 sun = normalize(vec3(-0.74, 0.17, -0.5));
  for (int i = 0; i < 22; i++){
    vec3 p = ro + rd * (t0 + (float(i) + 0.5) * ds);
    float d = dens(p) * uAmt;
    if (d <= 0.001) continue;
    float lit = exp(-2.2 * dens(p + sun * 1.3) * uAmt);
    vec3 c = vec3(0.4, 0.23, 0.11) * (vec3(0.06, 0.07, 0.17) + vec3(1.3, 0.66, 0.27) * (0.18 + 0.82 * lit * lit));
    c += vec3(0.012, 0.035, 0.085) * uBeam * exp(-length(p.xz) * 0.18);
    float a = 1.0 - exp(-d * ds * 0.36);
    col += T * a * c;
    T *= 1.0 - a;
    if (T < 0.03) break;
  }
  o = vec4(col, 1.0 - T);
}`;

  const PLUME = `
#include <common>
#include <strata>
#include <noisetex>
#include <scenedepth>
uniform float uT, uAmt, uDustAmt, uBeamL, uHeat, uJitter, uStep;
uniform vec4 uPuffC[48];
uniform vec4 uPuffB[48];
uniform int uNPuff;
uniform vec3 uBoxMin, uBoxMax;
out vec4 o;
const vec3 SUNW = vec3(-0.813, 0.187, -0.55);

float nearest(vec3 p){
  float d1 = 9.0;
  for (int k = 0; k < uNPuff; k++){
    vec4 c = uPuffC[k];
    vec3 r = p - c.xyz;
    if (abs(r.y) > c.w * 1.7) continue;
    d1 = min(d1, length(r * vec3(1.0, 1.15, 1.0)) / c.w + (1.0 - uPuffB[k].y) * 0.7);
  }
  return d1;
}
float smax_(float a, float b, float k){ float h = saturate(0.5 + 0.5 * (a - b) / k); return mix(b, a, h) + k * h * (1.0 - h); }
float gDusty = 0.0;
float dens(vec3 p, bool fine, out float deep, out vec3 nrm, out float young){
  deep = 0.0; nrm = vec3(0.0, 1.0, 0.0); young = 0.0; gDusty = 0.0;
  float F = -1.0, wsum = 0.0, ysum = 0.0, psum = 0.0, tsum = 0.0, dsum = 0.0;
  vec3 nsum = vec3(0.0);
  for (int k = 0; k < uNPuff; k++){
    vec4 c = uPuffC[k], b = uPuffB[k];
    vec3 rel = p - c.xyz;
    if (abs(rel.y) > c.w * 1.7) continue;
    float d = length(rel * vec3(1.0, 1.15, 1.0)) / c.w + (1.0 - b.y) * 0.7;
    if (d > 1.9) continue;
    vec3 r = rel / c.w;
    float h = length(r.xz);
    vec2 dir = r.xz / max(h, 1e-4);
    float an = b.x * 0.85 * (0.7 + 0.6 * fract(b.z * 5.3));
    vec2 v = vec2(h - 0.45, r.y);
    float ca = cos(an), sa = sin(an);
    v = vec2(ca * v.x - sa * v.y, sa * v.x + ca * v.y);
    vec3 q = vec3(dir.x * (v.x + 0.45), v.y, dir.y * (v.x + 0.45));
    float n1 = textureLod(uNoise, q * 0.21 + vec3(b.z * 7.1, b.z * 3.7, b.z * 9.3), 0.0).r;
    float f1 = 1.0 - d + (n1 - 0.6) * 1.55;
    F = smax_(F, f1, 0.35);
    float w = exp(4.0 * clamp(f1, -1.5, 1.0)) * smoothstep(1.9, 1.5, d);
    wsum += w;
    nsum += w * rel / max(length(rel), 1e-3);
    ysum += w * exp(-b.x * 0.9);
    float sand_ = step(1.5, b.z);
    psum += w * b.y * mix(uAmt, uDustAmt, sand_);
    dsum += w * sand_;
    tsum += w * b.w * smoothstep(0.5, 1.0, d);
  }
  if (wsum <= 1e-6) return 0.0;
  gDusty = dsum / wsum;
  nrm = normalize(nsum + vec3(0.0, 1e-4, 0.0));
  young = ysum / wsum;
  float f = F;
  if (fine){
    float n2 = textureLod(uNoise, p * 0.31 - vec3(0.0, uT * 0.4, 0.0) + 0.37, 0.0).r;
    float n3 = textureLod(uNoise, p * 0.47 - vec3(0.0, uT * 0.55, 0.0) + (n2 - 0.5) * 0.6, 0.0).b;
    float n4 = textureLod(uNoise, p * 1.21 - vec3(uT * 0.2, uT * 0.9, 0.0), 0.0).b;
    float edge = saturate(1.0 - f * 1.3);
    float n5 = textureLod(uNoise, p * 2.9 - vec3(uT * 0.35, uT * 1.7, 0.2) + (n3 - 0.5) * 0.4, 0.0).b;
    f += (n2 - 0.6) * 1.2 + (n3 - 0.5) * 0.7 * (0.4 + edge) + (n4 - 0.5) * 0.55 * edge + (n5 - 0.5) * 0.34 * edge;
  }
  deep = saturate(f * 1.3);
  return smoothstep(0.0, 0.13, f) * (psum / wsum) * smoothstep(-0.4, 0.9, p.y) * (1.0 - 0.65 * tsum / wsum);
}
void main(){
  o = vec4(0.0);
  if (uNPuff == 0) return;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float far = min(sceneDistance(gl_FragCoord.xy / uViewport) + 0.2, 90.0);
  vec3 ir = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
  vec3 a0 = (uBoxMin - ro) * ir, a1 = (uBoxMax - ro) * ir;
  vec3 mn = min(a0, a1), mx = max(a0, a1);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.0)), t1 = min(min(mx.x, mx.y), min(mx.z, far));
  if (t1 <= t0) return;
  float jit = uJitter > 0.0 ? fxStratum(gl_FragCoord.xy, uJitter) : 0.5;
  float mu = dot(rd, SUNW);
  float phase = 0.55 * (1.0 - 0.3) / pow(1.0 + 0.3 - 1.1 * mu * sqrt(0.3), 1.5) + 0.45;
  float ds = uStep, t = t0 + ds * jit, T = 1.0;
  vec3 col = vec3(0.0);
  float deep, dd, young, yy; vec3 nrm, nn;
  for (int i = 0; i < 160; i++){
    if (t >= t1 || T < 0.03) break;
    vec3 p0 = ro + rd * t;
    vec3 p = p0 + curlT(p0 * 0.12 - vec3(0.0, uT * 0.075, 0.0)) * 1.25 + curlT(p0 * 0.34 - vec3(uT * 0.04, uT * 0.21, 0.0) + 0.5) * 0.42;
    float d = dens(p, true, deep, nrm, young);
    if (d <= 0.002){
      t += nearest(p0) > 2.5 ? ds * 2.5 : ds;
      continue;
    }
    float sand_ = gDusty;
    float tau = dens(p + SUNW * 0.5, false, dd, nn, yy) * 0.9 + dens(p + SUNW * 1.4, false, dd, nn, yy) * 1.4 + dens(p + SUNW * 3.2, false, dd, nn, yy) * 2.0;
    float lit = exp(-tau * 1.35);
    float face = saturate(dot(nrm, SUNW) * 0.65 + 0.45);
    float h = saturate(p.y / 13.0);
    float var_ = textureLod(uNoise, p * 0.09 + 0.4, 0.0).b - 0.5;
    vec3 alb = mix(vec3(0.046, 0.042, 0.04), vec3(0.168, 0.142, 0.12), saturate(h * 1.25 + var_ * 1.6));
    alb = mix(alb, mix(vec3(0.13, 0.095, 0.066), vec3(0.225, 0.168, 0.118), saturate(0.5 + var_ * 2.4)), sand_);
    vec3 sun = vec3(4.4, 2.75, 1.45) * lit * face * face * phase + vec3(0.15, 0.105, 0.08) * exp(-tau * 0.25);
    float above = exp(-2.2 * dens(p + vec3(-0.3, 0.9, 0.12), false, dd, nn, yy));
    vec3 sky = mix(vec3(0.085, 0.1, 0.132), vec3(0.17, 0.205, 0.285), h) * (1.0 - 0.55 * deep) * (0.35 + 1.0 * above) * (0.7 + 0.5 * saturate(nrm.y))
      + vec3(0.07, 0.048, 0.03) * (1.0 - h) * (1.0 - 0.5 * deep);
    vec3 fl = p - vec3(0.45, 0.35, -0.6);
    float fd = dot(fl, fl);
    vec3 melt = vec3(1.0, 0.36, 0.08) * uHeat * 2.6 / (1.0 + 0.42 * fd + 0.05 * fd * fd)
      * (1.0 - 0.35 * deep) * (0.3 + 0.9 * saturate(0.35 - dot(nrm, fl) / sqrt(fd + 1e-3)));
    vec3 beamLit = vec3(0.08, 0.26, 1.0) * uBeamL / (1.0 + dot(p.xz, p.xz) * 0.45) * (1.0 - 0.55 * deep)
      * (0.35 + 0.65 * saturate(dot(nrm, -normalize(vec3(p.x, -0.3, p.z))) * 0.7 + 0.5));
    vec3 c = alb * (sun * 1.12 + sky * 1.3 + melt * 4.0 + beamLit * mix(2.5, 6.0, sand_)) + melt * 0.01;
    float a = 1.0 - exp(-d * ds * 2.0);
    col += T * a * c;
    T *= 1.0 - a;
    t += ds;
  }
  o = vec4(col, 1.0 - T);
}`;
  const PUFF_DT = 0.32, PUFF_T0 = T_IMPACT + 0.95;
  const puffHash = (k, j) => { const x = Math.sin((k + 1) * 12.9898 + j * 78.233) * 43758.5453; return x - Math.floor(x); };
  const DUST_LOBES = [[0.36, 0.38, 0.6, 0.18], [2.86, 1.0, 0.85, 0.1], [4.2, 0.5, 1.0, 0.2], [1.2, 0.3, 0.36, 0.34]];
  const DUST_END = T_OFF + 1.3;
  function puffs(t, C, B, box) {
    let n = 0;
    box[0] = 1e9; box[1] = -0.5; box[2] = 1e9; box[3] = -1e9; box[4] = 0; box[5] = -1e9;
    const add = (x, y, z, R, age, k, seed, torn) => {
      if (n >= 48 || k <= 0.001) return;
      C.set([x, y, z, R], n * 4);
      B.set([age, k, seed, torn], n * 4);
      n++;
      box[0] = Math.min(box[0], x - R * 1.6); box[2] = Math.min(box[2], z - R * 1.6);
      box[3] = Math.max(box[3], x + R * 1.6); box[4] = Math.max(box[4], y + R * 1.5); box[5] = Math.max(box[5], z + R * 1.6);
    };
    const age = t - T_IMPACT;
    if (age > 0.1 && t < DUST_END){
      DUST_LOBES.forEach(([az, str, reach, delay], l) => {
        for (let i = 0; i < (l === 3 ? 2 : 3); i++) {
          const born = delay + 0.26 * i, a = age - born;
          if (a <= 0) continue;
          const h1 = puffHash(l * 7 + i, 21), h2 = puffHash(l * 7 + i, 22), h3 = puffHash(l * 7 + i, 23);
          const drift = Math.max(t - 4.0, 0), aa = az + (h1 - 0.5) * 0.55;
          const d = 1.5 + reach * (1.0 + 1.9 * (2 - i)) * (1 - Math.exp(-a * (1.15 - 0.12 * i)));
          const x = Math.cos(aa) * d + drift * drift * 0.1 + drift * 0.25, z = Math.sin(aa) * d - drift * 0.18;
          const y = 0.35 + (0.25 + 0.75 * i + 0.8 * h2) * (1 - Math.exp(-a * 0.7)) * str + drift * 0.3;
          const R = (0.4 + (0.45 + 0.3 * h3 + 0.14 * i) * (1 - Math.exp(-a * 0.85)) * 1.6) * (0.7 + 0.3 * str);
          const k = smoothstep(0, 0.3, a) * (1 - smoothstep(T_OFF - 0.5, DUST_END, t)) * (0.6 + 0.4 * str) * (1 - 0.3 * smoothstep(1.8, 3.4, a));
          add(x, y, z, R, a, 0.46 * k, 2 + h1, 0.3 + 0.65 * smoothstep(0.6, 2.6, a));
        }
      });
    }
    if (t <= T_OFF - 0.45) return n;
    [[0.55, 1.5, -1.35, 1.2], [1.75, 1.25, -1.7, 0.85], [-0.55, 1.75, -1.5, 0.95], [0.9, 2.6, -1.4, 1.35]].forEach(([x, y, z, R], i) => {
      const born = T_IMPACT + 1.0 + 0.25 * i;
      const k = smoothstep(born, born + 1.2, t);
      add(x + 0.25 * Math.sin(t * 0.9 + i * 2.1), y + 0.2 * Math.sin(t * 1.3 + i), z, R * (0.9 + 0.12 * Math.sin(t * 1.1 + i * 1.7)), t - born + 0.4 * i, (i % 3 ? 0.8 : 1.15) * k, puffHash(i, 9), 0);
    });
    [[2.6, 0.9, -3.6, 1.25, 0.05], [4.9, 0.55, -2.4, 0.85, 0.5], [5.8, 1.5, -4.9, 1.5, 0.7], [8.4, 0.7, -5.2, 1.0, 1.25], [7.2, 2.3, -6.8, 1.7, 1.6], [10.6, 1.2, -7.9, 1.35, 2.1]]
      .forEach(([x, y, z, R, d], i) => {
        const born = T_OFF - 0.25 + d, a = t - born;
        if (a <= 0) return;
        add(x + a * (0.55 + 0.25 * puffHash(i, 31)), y + a * 0.3 * puffHash(i, 32), z - a * 0.4, R * (0.55 + 0.45 * smoothstep(0, 1.6, a)), a + 0.5,
          (i < 2 ? 0.42 : 0.2) * smoothstep(0, 0.8, a) * (1 - smoothstep(1.6, 3.4, a)), puffHash(i, 33) * 0.99, 0.4 + 0.5 * smoothstep(0.3, 1.8, a));
      });
    for (let i = 0; i < 40; i++) {
      const born = PUFF_T0 + i * PUFF_DT, a = t - born;
      if (a < 0 || a > 7.0) continue;
      const h1 = puffHash(i, 1), h2 = puffHash(i, 2), h3 = puffHash(i, 3), h4 = puffHash(i, 4);
      const y = (a < 4.0 ? 0.9 + 4.9 * a - 0.46 * a * a : 0.9 + 4.9 * 4.0 - 0.46 * 16.0 + (a - 4.0) * 0.9) + (puffHash(i, 5) - 0.5) * 0.45 * Math.min(a, 3.0);
      const shown = smoothstep(0, 0.5, t - (T_OFF - 0.4) - 0.07 * y);
      const wind = Math.max(a - 1.0, 0);
      const x = 0.3 + 0.13 * y + 0.011 * y * y + (h1 - 0.5) * (0.5 + 0.37 * y) + wind * wind * 0.3;
      const z = -0.75 - 0.17 * y + (h2 - 0.5) * (0.5 + 0.29 * y) - wind * 0.3;
      const R = (0.95 + 0.27 * Math.min(a, 5.5)) * (0.6 + 0.75 * h3);
      const k = smoothstep(0, 0.3, a) * (1 - smoothstep(3.6, 6.2, a)) * (1 - 0.3 * smoothstep(1.8, 4.0, a)) * shown;
      add(x, y, z, R, a, k, h4, smoothstep(0.9, 4.0, a));
      const side = (puffHash(i, 6) < 0.5 ? -1 : 1) * (0.75 + 0.55 * puffHash(i, 7));
      add(x + side * R, y + (puffHash(i, 8) - 0.25) * 1.2 * R, z + (puffHash(i, 9) - 0.5) * R, R * (0.42 + 0.2 * puffHash(i, 10)), a + 0.7,
        k * 0.85 * smoothstep(0.5, 1.2, a) * (1 - smoothstep(2.6, 3.8, a)), puffHash(i, 11), smoothstep(0.6, 3.0, a));
    }
    const fill = smoothstep(7.0, 7.32, t) * (1 - smoothstep(7.8, 8.3, t));
    if (fill > 0.01) add(0.35, 5.85 + 2.4 * (t - 7.45), -1.15, 1.15 * fill, t - 5.85, 0.7, 0.53, 0.35);
    return n;
  }

  const SPILL = [-5.25, 4.1];
  const FLAME = `
#include <common>
#include <color>
#include <strata>
#include <noisetex>
#include <scenedepth>
uniform vec4 uSeat;
uniform float uT, uGrow, uJitter;
out vec4 o;
float nz(vec3 p){ return textureLod(uNoise, p, 0.0).b; }
void main(){
  o = vec4(0.0);
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  vec3 ir = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
  vec3 a0 = (uSeat.xyz - vec3(0.65, 0.15, 0.65) - ro) * ir, a1 = (uSeat.xyz + vec3(0.65, 1.3, 0.65) - ro) * ir;
  vec3 mn = min(a0, a1), mx = max(a0, a1);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.0)), t1 = min(min(mx.x, mx.y), mx.z);
  if (t1 <= t0) return;
  t1 = min(t1, sceneDistance(gl_FragCoord.xy / uViewport));
  const float ds = 0.03;
  float t = t0 + ds * fxStratum(gl_FragCoord.xy, uJitter);
  vec3 col = vec3(0.0);
  const vec4 TONGUE[3] = vec4[3](vec4(-0.02, 0.01, 0.82, 0.19), vec4(0.21, -0.1, 0.56, 0.14), vec4(0.04, -0.2, 0.46, 0.13));
  float tall[3];
  for (int j = 0; j < 3; j++) tall[j] = TONGUE[j].z * uGrow * (0.45 + 1.1 * nz(vec3(uT * 0.85 + float(j) * 0.37, float(j) * 0.21, 0.5)));
  for (int i = 0; i < 80 && t < t1; i++, t += ds){
    vec3 q = ro + rd * t - uSeat.xyz;
    q.y += 0.14;
    vec3 m = q * vec3(1.5, 1.0, 1.5) - vec3(0.0, uT * 1.8, 0.0);
    q.xz += (vec2(nz(m), nz(m + 0.43)) - 0.5) * (0.08 + 0.55 * max(q.y, 0.0));
    float f = 0.85 - length(vec3(q.x - 0.05, q.y * 2.4, q.z + 0.06) / (0.31 * uGrow));
    for (int j = 0; j < 3; j++){
      float s = q.y / max(tall[j], 0.05);
      if (s > 1.4) continue;
      float R = TONGUE[j].w * uGrow * (1.0 - 0.72 * smoothstep(0.1, 1.1, s));
      f = max(f, 1.0 - length(q.xz - TONGUE[j].xy) / R - max(s - 0.3, 0.0) * 1.15);
    }
    vec3 e = q * vec3(3.1, 1.7, 3.1) - vec3(0.0, uT * 5.0, 0.0);
    f += ((nz(e) - 0.5) * 1.7 + (nz(e * 2.2 + 0.29) - 0.5) * 0.8) * (0.55 + 1.0 * smoothstep(0.05, 0.6, q.y));
    f -= (1.0 - smoothstep(-0.04, 0.07, q.y + (nz(q * 4.0 - vec3(0.0, uT * 1.3, 0.0)) - 0.5) * 0.14)) * 2.0;
    float d = smoothstep(0.02, 0.38, f);
    if (d <= 0.0) continue;
    float heat = saturate(f * 1.05 - max(q.y, 0.0) * 0.6 + 0.12);
    col += blackbodyColor(mix(1100.0, 1950.0, heat)) * d * (0.9 + 6.5 * heat * heat) * ds;
  }
  o = vec4(col * uSeat.w, 0.0);
}`;

  const TONGUES = [[0.15, -0.5, 3.5, 0.78, 0.83, 0.1], [1.25, -0.9, 2.6, 0.56, 1.07, 0.55], [-0.95, -0.75, 2.1, 0.54, 0.97, 0.8], [0.75, 0.85, 1.5, 0.44, 1.31, 0.3],
    [-0.55, 1.1, 1.05, 0.4, 1.19, 0.05], [2.05, 0.35, 1.3, 0.38, 1.43, 0.7], [-1.95, 0.25, 0.9, 0.34, 1.37, 0.4], [0.45, -1.95, 2.0, 0.5, 0.91, 0.65], [1.4, 1.75, 0.7, 0.32, 1.49, 0.2]];
  function fireUniforms(t, e) {
    const grow = smoothstep(T_IMPACT + 0.02, T_IMPACT + 0.3, t), blow = e.on ? 1 - smoothstep(0.1, 0.8, e.collapse) : 0;
    return {
      uT: t, uGlow: Math.max(e.heat, e.crater * 0.75) * grow, uBlow: blow, uPit: e.crater,
      uTongue: TONGUES.flatMap(([x, z, H, R, hz, ph], i) => {
        const u = (t * hz + ph) % 1, swell = smoothstep(0, 0.5, u) * (1 - smoothstep(0.7, 1.0, u));
        const h = H * (0.62 + 0.3 * swell + 0.18 * FX.noise1(t * 1.9 + i * 7.3, 90 + i)) * grow * (1 - blow);
        return [x * (1 + 0.5 * blow), z * (1 + 0.5 * blow), Math.max(h, 0.05), R * (0.92 + 0.16 * swell)];
      }),
    };
  }
  const PITFIRE = `
#include <common>
#include <color>
#include <strata>
#include <noisetex>
#include <scenedepth>
uniform vec4 uTongue[${TONGUES.length}];
uniform float uT, uGlow, uBlow, uPit, uJitter, uStep;
out vec4 o;
const vec3 LO = vec3(-3.7, -1.75, -3.7), HI = vec3(5.2, 3.8, 2.9);
void main(){
  o = vec4(0.0);
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  vec3 ir = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
  vec3 a0 = (LO - ro) * ir, a1 = (HI - ro) * ir;
  vec3 mn = min(a0, a1), mx = max(a0, a1);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.0)), t1 = min(mx.x, min(mx.y, mx.z));
  if (t1 <= t0) return;
  float ground = sceneDistance(gl_FragCoord.xy / uViewport);
  t1 = min(t1, ground);
  float t = t0 + uStep * fxStratum(gl_FragCoord.xy, uJitter), T = 1.0;
  vec3 col = vec3(0.0);
  for (int i = 0; i < 200; i++){
    if (t >= t1 || T < 0.02) break;
    vec3 p = ro + rd * t;
    float soft = smoothstep(0.0, 0.9, ground - t);
    t += uStep;
    float y = p.y + uPit * (1.42 - 0.085 * min(dot(p.xz, p.xz), 9.0)), yy = max(y, 0.0);
    if (uBlow > 0.004){
      float r = length(p.xz), h = y - 0.1 * r * smoothstep(2.4, 4.4, r);
      vec2 d = p.xz / max(r, 1e-3);
      vec3 w = textureLod(uCurl, vec3(p.x * 0.17, h * 0.2 - uT * 0.7, p.z * 0.17) - vec3(d.x, 0.0, d.y) * uT * 0.45, 0.0).xyz - 0.5;
      vec3 w2 = textureLod(uCurl, vec3(p.x * 0.45, h * 0.5 - uT * 1.6, p.z * 0.45) - vec3(d.x, 0.0, d.y) * uT * 1.3, 0.0).xyz - 0.5;
      vec2 g = d * (0.75 + 0.25 * r) + w.xz * 1.5 + w2.xz * 0.55;
      h += w.y * 1.1 * smoothstep(0.4, 2.5, r);
      float fl = (r + 0.22 * r * r) / 13.0 - uT;
      float far = 1.9 + 5.4 * saturate(textureLod(uNoise, vec3(d.x * 0.3, uT * 0.5, d.y * 0.3) + 0.23, 0.0).b - 0.22);
      float th = 0.35 + 0.2 * r + 0.9 * abs(w.y);
      float open_ = 0.95 - 0.8 * sq(max(h, 0.0) / th) - 1.0 * sq(r / far);
      if (open_ < -1.25){ if (uBlow > 0.996) continue; }
      else {
      float b1 = textureLod(uNoise, vec3(g.x * 0.4, fl * 1.2 - h * 0.22, g.y * 0.4), 0.0).b - 0.5;
      float b2 = textureLod(uNoise, vec3(g.x * 0.95, fl * 2.8 - h * 0.6, g.y * 0.95) + 0.43, 0.0).b - 0.5;
      float b3 = textureLod(uNoise, vec3(g.x * 2.3, fl * 6.0 - h * 1.5, g.y * 2.3) + 0.77, 0.0).b - 0.5;
      float f = open_ + b1 * 2.6 + b2 * 2.0 + b3 * 1.0;
      float body = smoothstep(0.0, 0.2, f) * soft * uBlow;
      if (body > 0.003){
        float near_ = exp(-sq(r / 1.05)), hot = saturate(1.05 - 0.6 * r / far - 0.12 * max(h, 0.0) + 0.6 * (f - 0.6) + b2 * 1.1);
        vec3 glow = blackbodyColor(mix(1350.0, 2700.0, hot * hot)) * mix(0.7, 8.0, hot * hot * hot) + vec3(0.62, 0.82, 1.0) * 12.0 * near_;
        float sg = body * mix(0.7, 2.4, hot);
        float al = 1.0 - exp(-sg * uStep);
        col += T * al * glow * uGlow;
        T *= 1.0 - al;
      }
      }
    }
    if (uBlow > 0.996) continue;
    vec2 q = p.xz - vec2(0.2, -0.08) * yy * (1.0 + 0.32 * yy);
    if (y < -0.2 || dot(q, q) > 11.0) continue;
    float flight = (sqrt(5.0 + 13.0 * yy) - 2.236) / 6.5 - uT;
    vec3 c1 = textureLod(uCurl, vec3(q.x * 0.13, flight * 0.42, q.y * 0.13) + 0.17, 0.0).xyz - 0.5;
    vec3 c2 = textureLod(uCurl, vec3(q.x * 0.37, flight * 1.05, q.y * 0.37) + 0.61, 0.0).xyz - 0.5;
    float sway = min(yy, 1.3);
    q += c1.xz * (0.3 + 1.35 * sway) * 0.62 + c2.xz * (0.25 + 0.5 * sway) * 0.6;
    float e = -3.0, tip = 1.0;
    for (int j = 0; j < ${TONGUES.length}; j++){
      vec4 g = uTongue[j];
      float k = max(y, 0.0) / g.z;
      if (k > 1.5) continue;
      float R = g.w * (1.0 - 0.5 * smoothstep(0.15, 1.2, k));
      vec2 d = (q - g.xy * (1.0 - 0.16 * k)) / R;
      float f = 1.0 - dot(d, d) * 0.9 - 1.05 * k * k - 4.5 * sq(max(k - 0.65, 0.0));
      if (f > e){ e = f; tip = k; }
    }
    if (e < -0.9) continue;
    float n1 = textureLod(uNoise, vec3(q.x * 0.34, flight * 0.75, q.y * 0.34), 0.0).b - 0.5;
    float n2 = textureLod(uNoise, vec3(q.x * 0.85, flight * 1.7, q.y * 0.85) + 0.37, 0.0).b - 0.5;
    float n3 = textureLod(uNoise, vec3(q.x * 2.1, flight * 3.6, q.y * 2.1) + 0.71, 0.0).b - 0.5;
    float up = smoothstep(0.0, 1.0, tip);
    float f = e + n1 * (2.4 + 1.9 * up) + n2 * (1.4 + 1.1 * up) + n3 * 0.8;
    float body = smoothstep(0.0, 0.1, f) * soft;
    float soot = smoothstep(-0.7, -0.05, f) * (1.0 - body) * smoothstep(0.35, 0.9, tip) * soft * (1.0 - uBlow);
    if (body + soot < 0.004) continue;
    float skin = exp(-sq((f - 0.08) / 0.08)), heart = smoothstep(0.0, 1.15, f + 0.9 * n2 - 0.42 * up);
    float hot = saturate(0.06 + 0.95 * heart + 0.7 * n3 - 0.15 * up);
    vec3 glow = blackbodyColor(mix(1330.0, 2080.0, hot)) * (0.55 + 0.9 * skin + 1.9 * heart + 3.4 * heart * heart * heart) * (1.0 - 0.35 * up);
    vec3 dark = vec3(0.034, 0.028, 0.025) + vec3(0.34, 0.1, 0.02) * exp(-1.6 * max(tip - 0.5, 0.0));
    float gb = body * (0.7 + 2.9 * heart) * (0.35 + 0.65 * smoothstep(0.0, 0.5, y)), gs = soot * 2.2, sg = gb + gs + 1e-4;
    float a = 1.0 - exp(-sg * uStep);
    col += T * a * (glow * uGlow * body * (1.3 + 2.0 * heart) + dark * gs) / sg;
    T *= 1.0 - a;
  }
  o = vec4(col, 1.0 - T);
}`;

  const COLUMN = `
#include <common>
#include <camera>
#include <sky>
#include <strata>
#include <noisetex>
#include <scenedepth>
uniform float uT, uPower, uWidth, uCollapse, uJitter, uFoot, uAge, uGain, uThread;
uniform vec4 uSurge[5];
uniform vec4 uDustC[16];
uniform float uDustK[16];
uniform int uNDust;
uniform sampler2D uScal;
uniform ivec3 uN;
uniform ivec2 uTile;
uniform vec3 uDomMin, uDomSize;
uniform float uDensity;
uniform float uLive;
#ifdef MARCH_ONLY
const bool MARCH = true;
layout(location = 0) out vec4 oS;
layout(location = 1) out vec4 oB;
#else
const bool MARCH = false;
uniform sampler2D uMarchS, uMarchB;
out vec4 o;
#endif
${JETS_GLSL}
uniform vec2 uKink[64];
vec2 kinkAt(float s){
  int i = int(floor(s)); float f = s - floor(s);
  vec2 p0 = uKink[(i - 1) & 63], p1 = uKink[i & 63], p2 = uKink[(i + 1) & 63], p3 = uKink[(i + 2) & 63];
  return p1 + 0.5 * f * (p2 - p0 + f * (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3 + f * (3.0 * (p1 - p2) + p3 - p0)));
}
vec2 axisOff(float y){
  vec2 k = kinkAt((y + uT * 16.0) / 3.4) * 0.17 + kinkAt((y + uT * 23.0) / 7.7 + 31.4) * 0.3;
  return k * (1.0 + 1.6 * uCollapse) * smoothstep(0.3, 4.0, y);
}
float nb(vec3 p){ return textureLod(uNoise, p, 0.0).b; }

float widthAt(float y, vec2 dirn, float su, out float surge){
  surge = 0.0;
  for (int i = 0; i < 5; i++){
    vec4 q = uSurge[i];
    if (q.y <= 0.0) continue;
    float lean = dot(dirn, vec2(cos(q.z), sin(q.z)));
    float d = (y - q.x - q.w * lean * 2.2) / 0.8;
    surge += q.y * exp(-d * d * 0.6) * (0.2 + 0.8 * max(lean, 0.0));
  }
  float l1 = nb(vec3(0.31 + 0.11 * su, (y + uT * 13.0) * 0.038, 0.62)) - 0.5;
  float l2 = nb(vec3(0.77 + 0.17 * su, (y + uT * 17.0) * 0.1, 0.18)) - 0.5;
  float neck = smoothstep(0.54, 0.72, nb(vec3(0.13 + 0.07 * su, (y + uT * 15.0) * 0.072, 0.41)));
  float foot = 0.62 * exp(-max(y + 1.0, 0.0) * 0.75) * uFoot;
  return uWidth * clamp(1.0 + foot + 0.12 * surge + l1 * 1.1 + l2 * 0.75 - 0.4 * neck, 0.5, 1.6);
}

float scalZ(vec3 u){
  vec3 g = clamp(u * vec3(uN), vec3(0.5), vec3(uN) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf; int z0 = int(zf), z1 = min(z0 + 1, uN.z - 1);
  vec2 size = vec2(uN.xy * uTile);
  float a = textureLod(uScal, (vec2(ivec2(z0 % uTile.x, z0 / uTile.x) * uN.xy) + g.xy) / size, 0.0).z;
  float b = textureLod(uScal, (vec2(ivec2(z1 % uTile.x, z1 / uTile.x) * uN.xy) + g.xy) / size, 0.0).z;
  return mix(a, b, fz);
}
float stretchAt(float y, float swell01){ return saturate((nb(vec3(0.53, (y + uT * 9.0) * 0.085, 0.27)) - 0.3) * 2.5) + swell01; }
float leftAt(float y, float swell01){
  float cut = uCollapse * 1.2, open01 = saturate(uCollapse * 6.0), s = 0.0;
  for (int i = -2; i <= 2; i++) s += smoothstep(cut - 0.2 - 0.08 * open01, cut + 0.08 * open01, stretchAt(y + float(i) * 0.2 * open01, swell01));
  return pow(s * 0.2, 1.6);
}
float narrowAt(float y, float swell01){
  float cut = uCollapse * 1.2, open01 = saturate(uCollapse * 6.0), s = 0.0;
  for (int i = -2; i <= 2; i++) s += smoothstep(cut - 0.2 - 0.08 * open01, cut + 0.3, stretchAt(y + float(i) * 0.35 * open01, swell01));
  return s * 0.2;
}
float smokeT(vec3 ro, vec3 rd, float tEnd, float jit){
  vec3 ir = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
  vec3 a0 = (uDomMin - ro) * ir, a1 = (uDomMin + uDomSize - ro) * ir;
  vec3 mn = min(a0, a1), mx = max(a0, a1);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.0)), t1 = min(min(mx.x, mx.y), min(mx.z, tEnd));
  if (t1 <= t0) return 1.0;
  float ds = (t1 - t0) / 14.0, od = 0.0;
  for (int i = 0; i < 14; i++){
    vec3 u = (ro + rd * (t0 + (float(i) + jit) * ds) - uDomMin) / uDomSize;
    float z = scalZ(u);
    od += smoothstep(0.08, 0.5, z) * (0.3 + min(z, 1.8));
  }
  return exp(-od * ds * uDensity * 0.45);
}

float knots(float y){
  float v = 0.0;
  for (int k = 0; k < 2; k++){
    float sp = k == 0 ? 5.3 : 3.4, vel = k == 0 ? 23.0 : 31.0;
    float s = (y + uT * vel) / sp + float(k) * 0.37;
    float h = hash11(floor(s) + float(k) * 57.0);
    float f = (fract(s) - 0.5 + (h - 0.5) * 0.36) * sp;
    float d = f < 0.0 ? f / 0.3 : f / 1.0;
    v += smoothstep(0.2, 0.75, fract(h * 7.31)) * exp(-d * d);
  }
  return min(v, 1.15);
}
float wisps(vec3 p, vec2 off, float R, float speed, float seed){
  vec2 d = p.xz - off;
  float th = atan(d.y, d.x) + p.y * 0.11;
  float yy = p.y + uT * speed;
  vec2 c = vec2(cos(th), sin(th)) * R;
  vec3 warp = textureLod(uNoise, vec3(c * 0.19, yy * 0.053) + seed + 0.21, 0.0).rgb - 0.5;
  vec3 q = vec3(c.x * 0.2, yy * 0.029, c.y * 0.2) + seed * 1.7 + warp * vec3(0.24, 0.085, 0.24);
  float n = textureLod(uNoise, q, 0.0).b;
  float n2 = textureLod(uNoise, q * vec3(2.63, 1.7, 2.63) + warp * 0.21 + 0.43, 0.0).b;
  float m = n * 0.62 + n2 * 0.38;
  float alive = smoothstep(0.4, 0.66, textureLod(uNoise, vec3(c * 0.12, yy * 0.017 + uT * 0.31) + seed + 0.61, 0.0).b);
  float torn = smoothstep(0.36, 0.64, textureLod(uNoise, vec3(c * 0.33, yy * 0.105) + seed * 0.7 + 0.37, 0.0).b);
  return sq(smoothstep(0.5, 0.72, m)) * (0.25 + 0.75 * alive) * (0.12 + 1.45 * torn);
}

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec3 ro = uCamPos, rd = rayDir(frag);
  vec2 uv = frag / uViewport;
  float scene = sceneDistance(uv);
  float pix = length(fwidth(rd)) * 0.7;
  float a = max(dot(rd.xz, rd.xz), 1e-5), b = dot(ro.xz, rd.xz);
  float tc = -b / a;
  bool marched = MARCH || uLive < 0.5;
  float jit = marched && !MARCH ? fxStratum(frag, uJitter) : 0.5;
  vec3 col = vec3(0.0);
  float T = 1.0;
#ifndef MARCH_ONLY
  if (!marched){ vec4 S = texture(uMarchS, uv); col = S.rgb; T = S.a; }
#endif
  float dmin = length(ro.xz + rd.xz * tc);
  float tsmoke = 1.0;
  if (dmin < 7.0 && tc > 0.0) tsmoke = mix(smokeT(ro, rd, min(tc, scene), jit), 1.0, smoothstep(4.5, 7.0, dmin));
  float through = 0.22 + 0.78 * tsmoke;
  float veil = 0.0;
  if (uNDust > 0 && tc > 0.0){
    float od = 0.0;
    for (int k = 0; k < uNDust; k++){
      vec4 c = uDustC[k];
      vec3 rel = c.xyz - ro; float tp = dot(rel, rd);
      float R = c.w * 0.95, d2 = dot(rel, rel) - tp * tp;
      if (d2 >= R * R * 1.5) continue;
      vec3 q = ro + rd * tp - c.xyz;
      d2 *= 1.0 + 1.2 * (nb(q * 0.45 + vec3(float(k) * 0.37, -uT * 0.18, 0.0)) - 0.5) + 0.6 * (nb(q * 1.3 + float(k)) - 0.5);
      if (d2 >= R * R) continue;
      od += uDustK[k] * 2.0 * sqrt(R * R - max(d2, 0.0)) * smoothstep(-0.6 * R, 0.6 * R, tc - tp);
    }
    veil = 1.0 - exp(-od * 0.3);
    through *= 1.0 - 0.72 * veil;
  }

  if (uWidth > 0.0 && tc > 0.0){
    float yg = ro.y + rd.y * tc;
    vec2 off = axisOff(yg);
    vec2 q = ro.xz - off;
    float tcc = -dot(q, rd.xz) / a;
    float y = ro.y + rd.y * tcc;
    float u = (q.x * rd.z - q.y * rd.x) / sqrt(a);
    vec2 dirn = normalize(vec2(rd.z, -rd.x)) * (u < 0.0 ? -1.0 : 1.0);
    float su = clamp(u / max(0.6 * uWidth, 0.05), -1.0, 1.0);
    float surge; float W = widthAt(y, dirn, su, surge);
    float side = u < 0.0 ? 0.0 : 0.43;
    float keep = 1.0, swell01 = 0.0;
    if (uCollapse > 0.0 && abs(u) < 6.0 * uWidth){
      swell01 = (W / max(uWidth, 1e-3) - 1.0) * 0.5;
      W *= mix(1.0, 0.55 + 0.45 * narrowAt(y, swell01), saturate(uCollapse * 5.0));
      float x = u / max(uWidth, 0.05);
      float yk = y + (nb(vec3(x * 0.33 + 0.31, (y + uT * 14.0) * 0.16, 0.55)) - 0.5) * 2.4
        + (nb(vec3(x * 0.9 + 0.12, (y + uT * 22.0) * 0.5, 0.2)) - 0.5) * 1.4;
      keep = leftAt(yk, swell01);
    }

    if (!MARCH && W > 0.02){
      vec3 acc = vec3(0.0);
      for (int sl = 0; sl < 2; sl++){
        float R = W * (sl == 0 ? 1.0 : 1.75)
                * (1.0 + (nb(vec3(0.27 + 0.4 * float(sl) + 0.13 * su, (y + uT * (sl == 0 ? 26.0 : 21.0)) * 0.07, 0.44)) - 0.5) * 0.85);
        float C = dot(q, q) - R * R, B = dot(q, rd.xz), disc = B * B - a * C;
        if (disc <= 0.0) continue;
        float h = sqrt(disc) / a, mid = -B / a;
        float soft = smoothstep(R, R * (sl == 0 ? 0.4 : 0.05), abs(u));
        for (int f = 0; f < 2; f++){
          float th = mid + (f == 0 ? -h : h);
          if (th <= 0.0 || th > scene) continue;
          vec3 p = ro + rd * th;
          if (p.y < -1.3 || p.y > 48.0) continue;
          float l = wisps(p, axisOff(p.y), R, sl == 0 ? 58.0 : 41.0, 0.13 + 0.31 * float(sl) + 0.19 * float(f));
          if (uCollapse > 0.0){
            vec2 d_ = p.xz - axisOff(p.y);
            float a_ = atan(d_.y, d_.x) + p.y * 0.11;
            vec2 c_ = vec2(cos(a_), sin(a_));
            float own = (nb(vec3(c_ * 0.45 + vec2(0.21 + 0.37 * float(sl), 0.63 + 0.19 * float(f)), uT * 0.8)) - 0.5) * 4.0
              + (nb(vec3(c_ * 1.2 + vec2(0.4 * float(sl), 0.3 * float(f)), uT * 1.5)) - 0.5) * 1.6;
            l *= leftAt(p.y + own * saturate(uCollapse * 6.0), swell01);
          }
          float kn = knots(p.y);
          vec3 cl = sl == 0 ? vec3(0.1, 1.15, 3.3) : vec3(0.02, 0.34, 1.75);
          acc += cl * l * soft * (0.85 + 1.0 * kn) * (f == 0 ? 1.0 : 0.6) * (sl == 0 ? 1.0 : 0.6) * smoothstep(-1.3, -0.3, p.y);
        }
      }
      col += acc * uPower * (1.0 + 0.8 * surge) * through * smoothstep(-1.4, -0.5, y);
    }

    if (!MARCH && tcc > 0.0 && y > -1.7 && y < 64.0){
      float kn = knots(y), kn2 = knots(y * 0.41 + 7.3);
      float kinkc = (nb(vec3(0.63, (y + uT * 37.0) * 0.21, 0.21)) - 0.5) * 0.11 + (nb(vec3(0.19, (y + uT * 53.0) * 0.83, 0.77)) - 0.5) * 0.06;
      float uc = u - kinkc * W;
      float px = pix * tcc;
      float swell = nb(vec3(0.22, (y + uT * 44.0) * 0.05, 0.5)) - 0.5 + 0.55 * (nb(vec3(0.86, (y + uT * 57.0) * 0.14, 0.3)) - 0.5);
      float Rc = W * max(0.34 * (1.0 + 0.75 * swell + 0.22 * kn), 0.2);
      float axh = abs(uc) / (W * 0.34 * (1.0 + 0.3 * swell));
      float st = nb(vec3(uc / Rc * 0.23 + 0.5, (y + uT * 60.0) * 0.03, 0.6)) - 0.5;
      float st2 = nb(vec3(uc / Rc * 0.78 + 0.1, (y + uT * 80.0) * 0.072, 0.12)) - 0.5;
      float s = st * 2.3 + st2 * 1.8;
      float ax = abs(uc) / Rc;
      float edge = ax + 0.4 * (nb(vec3(uc * 0.6 + side, (y + uT * 41.0) * 0.45, 0.7)) - 0.5) - 0.14 * s;
      float solid = 1.0 - smoothstep(0.55, 1.12, edge);
      float load = 0.62 + 0.85 * smoothstep(0.34, 0.66, nb(vec3(0.44, (y + uT * 61.0) * 0.022, 0.9)));
      float heart = exp(-sq((uc + 0.12 * Rc * st * 2.0) / max(0.3 * Rc, px * 1.3)));
      float pulse = smoothstep(0.42, 0.66, nb(vec3(0.71, (y + uT * 55.0) * 0.031, 0.23)));
      float lane = smoothstep(-0.55, 0.6, s);
      vec3 E = mix(vec3(0.08, 0.34, 1.7), vec3(1.55, 2.45, 4.6), lane * lane) * solid * load * (0.7 + 0.6 * pulse)
             + vec3(2.5, 2.85, 3.5) * heart * (0.08 + 0.42 * load + 0.62 * pulse + 0.25 * kn)
             + vec3(0.1, 0.85, 3.1) * exp(-sq(max(axh - 0.7, 0.0) / 0.8)) * (1.0 - 0.8 * solid) * max(0.75 + 0.8 * s, 0.15)
             + vec3(0.012, 0.19, 1.2) * exp(-max(axh - 1.0, 0.0) / 0.75) * (1.0 - solid) * max(0.62 + 0.45 * s, 0.25)
             + vec3(0.008, 0.1, 0.52) * exp(-sq(axh / 3.0)) * (0.42 + 0.14 * s) * (1.0 - solid);
      float tend = 0.0;
      for (int k = 0; k < 3; k++){
        float fk = float(k);
        float snap = floor(uT * (13.0 + 2.0 * fk) + fk * 0.37);
        float hs = hash11(snap * 1.31 + fk * 17.7);
        float yy = y + hs * 61.0 + uT * 1.5;
        vec4 n1 = textureLod(uNoise, vec3(0.11 + 0.23 * fk, yy * 0.038, 0.4 + 0.13 * fk + hs), 0.0);
        vec4 n2 = textureLod(uNoise, vec3(0.57 + 0.17 * fk, yy * 0.31, 0.2 + hs * 3.0), 0.0);
        float th = y * 0.05 + hs * 40.0 + fk * 2.1 + (n1.b - 0.5) * 8.0 + (n2.r - 0.5) * 1.1;
        float rr = Rc * (1.05 + 2.6 * saturate(n1.r - 0.3) + (n2.g - 0.5) * 1.5 + (n2.a - 0.5) * 0.5);
        float us = uc - rr * cos(th) - (n2.g - n2.r) * Rc * 0.7;
        vec4 n3 = textureLod(uNoise, vec3(0.57 + 0.17 * fk, (yy + 0.05) * 0.31, 0.2 + hs * 3.0), 0.0);
        float us2 = uc - rr * cos(th + 0.0025 + (n3.r - n2.r) * 1.1) - (n3.g - n3.r) * Rc * 0.7;
        us /= sqrt(1.0 + sq((us2 - us) / 0.05));
        float wd = max(Rc * 0.05, px * 1.05);
        float alive = smoothstep(0.53, 0.68, nb(vec3(0.2 + 0.23 * fk, yy * 0.075, hs * 5.0 + fk * 0.31)));
        tend += (exp(-sq(us / wd)) + 0.16 * exp(-sq(us / (wd * 4.5)))) * alive * (0.4 + 0.6 * (0.5 + 0.5 * sin(th)));
      }
      float seamN = nb(vec3(uc / Rc * 0.34 + 0.71, (y + uT * 52.0) * 0.045, 0.83));
      float seam = (1.0 - smoothstep(0.004, 0.05, abs(seamN - 0.5))) * smoothstep(0.4, 0.62, nb(vec3(uc / Rc * 0.21 + 0.23, (y + uT * 52.0) * 0.066, 0.35)));
      E *= 1.0 - 0.62 * seam * solid;
      E += vec3(0.8, 1.9, 4.3) * tend;
      float flick = 1.0 + 0.22 * (nb(vec3(0.5, uT * 9.0, 0.2)) - 0.5);
      E *= (0.82 + 0.75 * kn + 0.45 * kn2) * flick * (1.0 + 0.7 * surge) * (1.0 + 0.4 * exp(-max(y, 0.0) / 4.5)) * (1.0 - 0.32 * smoothstep(7.0, 24.0, y)) * uPower * keep;
      if (uThread > 0.001){
        float wob = (nb(vec3(0.41, (y + uT * 31.0) * 0.16, 0.66)) - 0.5) * 0.55 + (nb(vec3(0.13, (y + uT * 47.0) * 0.55, 0.2)) - 0.5) * 0.2
          + (nb(vec3(0.83, (y + uT * 53.0) * 1.7, 0.37)) - 0.5) * 0.1;
        float gap = smoothstep(0.34, 0.6, nb(vec3(0.72, (y + uT * 17.0) * 0.12, 0.48)));
        float wd = max(0.03 * (0.4 + 0.6 * gap), px * 0.9), burn = 0.25 + 1.6 * smoothstep(0.36, 0.66, nb(vec3(0.29, (y + uT * 29.0) * 0.6, 0.71)));
        E += vec3(0.95, 0.62, 1.75) * (exp(-sq((u - wob) / wd)) + 0.1 * exp(-sq((u - wob) / (wd * 6.0)))) * gap * burn * uThread;
      }
      float vis = smoothstep(-1.65, -1.1, y) * smoothstep(-0.35, 0.15, scene - tcc);
      col += E * vis * through;
      T *= 1.0 - 0.72 * saturate(solid + 0.6 * tend) * vis * min(uPower, 1.0) * keep;
    }
  }

  if (marched && uFoot > 0.001){
    float RF = 7.0;
    float dF = b * b - a * (dot(ro.xz, ro.xz) - RF * RF);
    if (dF > 0.0 && abs(rd.y) > 1e-4){
      float h = sqrt(dF) / a;
      float ya = (-0.2 - ro.y) / rd.y, yb = (3.8 - ro.y) / rd.y;
      float t0 = max(max(tc - h, min(ya, yb)), 0.0), t1 = min(min(tc + h, max(ya, yb)), scene);
      if (t1 > t0){
        int NSP = MARCH ? SPLASH * 4 : SPLASH;
        float ds = (t1 - t0) / float(NSP);
        float spread = 1.0 - exp(-max(uAge, 0.0) * 8.0);
        float young = exp(-max(uAge, 0.0) * 2.2);
        for (int i = 0; i < NSP; i++){
          vec3 p = ro + rd * (t0 + (float(i) + jit) * ds);
          float acc = 0.0, best = 0.0, bAlong = 0.0; vec2 flow = vec2(1.0, 0.0);
          for (int j = 0; j < 5; j++){
            vec2 d = JA[j].xy;
            float along = dot(p.xz, d);
            if (along < 0.3) continue;
            float L = JB[j].x * (0.55 + 0.45 * young + 0.14 * sin(uT * (5.0 + float(j)) + JB[j].w * 3.0)) * spread;
            float u = (along - 0.4) / max(L, 0.1);
            if (u > 1.15) continue;
            float bend = (nb(vec3(along * 0.17 - uT * 1.3, float(j) * 0.31, 0.57)) - 0.5) * 0.9 * along;
            float across = dot(p.xz, vec2(-d.y, d.x)) - sin(along * 1.3 + JB[j].w * 4.0 + uT * 3.0) * 0.11 * along - bend;
            float wd = 0.14 + JA[j].z * max(along, 0.0) * 0.42;
            float hc = 0.1 + JB[j].z * (1.1 + 1.0 * young) * u * (1.45 - u);
            float th = 0.1 + 0.3 * max(u, 0.0);
            float clump = smoothstep(0.34, 0.66, nb(vec3((along - uT * 14.0) * 0.23, float(j) * 0.43 + 0.2, across * 0.3)));
            float dn = exp(-sq(across / wd) - sq((p.y - hc) / th)) * (1.0 - smoothstep(0.65, 1.15, u)) * JA[j].w * (0.15 + 1.7 * clump);
            acc += dn;
            if (dn > best){ best = dn; flow = d; bAlong = along; }
          }
          acc *= 1.0 - smoothstep(5.2, 6.8, length(p.xz));
          if (acc < 0.01) continue;
          float n = nb(vec3(p.xz * 0.7 - flow * uT * 2.4, p.y * 1.2));
          float n2 = nb(vec3(p.xz * 2.1 - flow * uT * 6.5, p.y * 3.0 + 0.3));
          float streak = smoothstep(0.5, 0.66, n + (n2 - 0.5) * 0.95);
          vec3 c = mix(vec3(0.05, 0.22, 1.0), vec3(0.74, 0.88, 1.0), exp(-bAlong * 0.6));
          col += c * acc * (0.001 + 1.3 * streak * streak * streak) * (0.5 + 2.4 * young) * uFoot * uPower * ds * through;
        }
      }
    }
  }

  vec3 burst = vec3(0.0); float Tb = 1.0;
  if (marched && uAge >= 0.0 && uAge < 0.22){
    float R = 0.55 + 0.95 * (1.0 - exp(-uAge * 18.0));
    vec3 fc = vec3(0.0, 0.25, 0.0);
    vec3 oc = ro - fc;
    float Bq = dot(oc, rd), Cq = dot(oc, oc) - sq(R * 1.7), dq = Bq * Bq - Cq;
    if (dq > 0.0){
      float h = sqrt(dq), t0 = max(-Bq - h, 0.0), t1 = min(-Bq + h, scene + 0.4);
      int NB = MARCH ? 112 : (uFxStrata.z > 1.5 ? 48 : 28);
      float ds = max(t1 - t0, 0.0) / float(NB);
      float heat_ = exp(-uAge * 9.0);
      float thick = 3.5 + 3.5 * smoothstep(0.012, 0.045, uAge);
      float grow = 1.0 + uAge * 7.0;
      vec3 sunw = normalize(vec3(-0.74, 0.35, -0.5));
      for (int i = 0; i < NB; i++){
        vec3 p = ro + rd * (t0 + (float(i) + jit) * ds);
        if (p.y < -0.6) continue;
        vec3 rel = (p - fc) * vec3(1.0, 1.4, 1.0);
        float d = length(rel); vec3 dr = rel / max(d, 1e-3);
        float lobe = nb(dr * 0.85 + 0.2) + 0.7 * (nb(dr * 2.2 + 0.6) - 0.5);
        float Rl = R * (0.38 + 0.66 * smoothstep(0.36, 0.66, lobe) + 0.4 * jetWeight(atan(p.z, p.x)) * smoothstep(0.7, 0.1, dr.y));
        if (d > Rl * 1.2) continue;
        vec3 q = (p - fc) / grow;
        float billow = textureLod(uNoise, q * 0.62 + 0.13, 0.0).r;
        float fine = nb(q * 1.9 + vec3(0.0, -uAge * 3.0, 0.0));
        float grit = nb(q * 5.3 + 0.41);
        float f = (Rl - d) / R * 1.15 + (billow - 0.62) * 1.6 + (fine - 0.5) * 0.75 + (grit - 0.5) * 0.3 - uAge * 2.4;
        float dens = smoothstep(0.0, 0.14, f);
        if (dens <= 0.001) continue;
        float inner_ = saturate(1.4 - 6.0 * uAge - d / Rl * 1.15 - (billow - 0.62) * 3.0 - (fine - 0.5) * 1.3);
        float hot = smoothstep(0.03, 0.4, inner_) * heat_;
        float al = (1.0 - exp(-dens * ds * thick)) * mix(0.22, 1.0, saturate(hot * 1.7));
        float toSun = textureLod(uNoise, (q + sunw * 0.45 / grow) * 0.62 + 0.13, 0.0).r;
        float lit = saturate((billow - toSun) * 4.0 + 0.3);
        vec3 c = mix(vec3(0.028, 0.022, 0.022), vec3(0.17, 0.09, 0.045), lit * lit);
        c = mix(c, vec3(1.0, 0.34, 0.055) * 2.8, smoothstep(0.08, 0.45, inner_) * heat_);
        c = mix(c, vec3(1.0, 0.8, 0.56) * 6.0, smoothstep(0.55, 0.98, inner_) * heat_);
        c = mix(c, vec3(0.42, 0.7, 1.0) * 3.0, (1.0 - smoothstep(0.2, 0.9, d / R)) * exp(-uAge * 30.0));
        burst += Tb * al * c;
        Tb *= 1.0 - al * 0.9;
        if (Tb < 0.02) break;
      }
    }
  }
#ifdef MARCH_ONLY
  oS = vec4(col, T);
  oB = vec4(burst, Tb);
  return;
#else
  if (uAge >= 0.0 && uAge < 0.22){
    if (!marched){ vec4 B = texture(uMarchB, uv); burst = B.rgb; Tb = B.a; }
    float fade = smoothstep(0.22, 0.08, uAge);
    col = col * mix(1.0, 0.35 + 0.65 * Tb, fade) + burst * fade;
    T *= mix(1.0, Tb, fade);
  }
  if (uAge >= 0.0){
    vec3 fp = vec3(0.0, 0.45, 0.0);
    float th = max(dot(fp - ro, rd), 0.0);
    vec3 dv = ro + rd * th - fp;
    float behind = smoothstep(-3.0, 0.5, scene - th);
    float lump = smoothstep(0.34, 0.7, nb(dv * 0.55 + vec3(0.2, -uT * 2.0, 0.7)) + 0.6 * (nb(dv * 1.6 + 0.4) - 0.5));
    col += vec3(0.75, 0.86, 1.0) * exp(-uAge * 22.0) * 2.4 * exp(-dot(dv, dv * vec3(0.9, 2.2, 0.9)) / 0.08) * (0.25 + 1.5 * lump) * behind;
    col += vec3(0.95, 0.97, 1.0) * exp(-uAge * 16.0) * 3.2 * exp(-dot(dv, dv * vec3(1.6, 0.9, 1.6)) / 0.02) * behind * (0.2 + 1.5 * lump * lump);
    col += vec3(1.0, 0.86, 0.66) * exp(-uAge * 34.0) * 1.7 * exp(-dot(dv, dv * vec3(0.7, 1.6, 0.7)) / 0.18) * lump * lump * behind;
    col += vec3(0.55, 0.74, 1.0) * exp(-uAge * 18.0) * 0.11 / sq(1.0 + dot(dv, dv * vec3(0.6, 1.1, 0.6)) * 0.9);
    col += vec3(0.25, 0.55, 1.0) * 0.2 * uFoot * uPower * exp(-dot(dv, dv * vec3(1.4, 4.0, 1.4)) / 0.22) * (0.2 + 1.6 * nb(vec3(dv.xz * 1.6, uT * 4.0))) * behind;
    col += vec3(1.0, 0.92, 0.82) * 2.2 * uFoot * uPower * exp(-dot(dv, dv * vec3(1.0, 3.2, 1.0)) / 0.07) * (0.4 + 1.4 * nb(vec3(dv.xz * 2.2, uT * 7.0))) * behind;
    col += vec3(1.0, 0.44, 0.11) * 0.62 * uFoot * uPower * exp(-dot(dv, dv * vec3(0.4, 2.4, 0.4)) / 0.35) * smoothstep(0.3, 0.75, nb(vec3(dv.xz * 0.9 + 0.5, uT * 3.0))) * 1.8 * behind;
  }

  if (uWidth > 0.0 && tc > 0.0 && scene > 400.0 && rd.y > 0.0){
    float near = exp(-sq(dmin / max(tc, 1.0) / 0.2));
    float open_ = near > 0.003 ? 1.0 - fxRidges(rd).a : 0.0;
    if (open_ > 0.01){
      vec4 cl = fxClouds(rd);
      float body = cl.a * (0.35 + 1.6 * luma(cl.rgb));
      col += vec3(0.09, 0.3, 0.95) * body * near * open_ * min(uPower, 1.6) * (0.55 + 0.45 * smoothstep(0.02, 0.3, rd.y)) * 0.9;
    }
  }

  if (uWidth > 0.0){
    float sa = sqrt(a);
    float e1 = 0.8 * uWidth, e2 = 4.0;
    float s1 = sqrt(dmin * dmin + e1 * e1), s2 = sqrt(dmin * dmin + e2 * e2);
    float i1 = (atan(sa * (scene - tc) / s1) + atan(sa * tc / s1)) / (sa * s1);
    float i2 = (atan(sa * (scene - tc) / s2) + atan(sa * tc / s2)) / (sa * s2);
    float yc = ro.y + rd.y * clamp(tc, 0.0, scene);
    float stk = nb(vec3(dmin * 0.16 - uT * 1.1, (yc + uT * 9.0) * 0.03, 0.4));
    col += (vec3(0.03, 0.3, 1.0) * i1 * e1 * e1 * e1 / (s1 * s1) * 0.09 + vec3(0.006, 0.07, 0.3) * i2 * e2 * 0.0028) * (0.3 + 1.4 * stk) * uPower * min(uWidth, 1.2);
  }
  if (veil > 0.0) col += vec3(0.04, 0.13, 0.5) * veil * exp(-sq(dmin / 3.2)) * uPower * 0.9;
  o = vec4(col * uGain, 1.0 - T);
#endif
}
`;
  const MOTE_UPDATE = `
vec4 streamHash(float k, float n, uint salt){ return hashI4(uvec4(uint(k), uint(n + 64.0), salt, 5u)); }
vec2 slotClock(float k){ vec4 h = hashI4(uvec4(uint(k), 3u, 3u, 29u)); return vec2(0.42 + 0.55 * h.x, h.y); }
vec3 streamPath(float k, float n, float s){
  vec4 a = streamHash(k, n, 17u), b = streamHash(k, n, 91u);
  float az = a.x * TAU;
  float R = 0.3 + (2.4 + 7.5 * a.y * a.y) * s;
  az += (a.z - 0.5) * 1.6 * s * s + 0.14 * sin(s * 12.0 + b.x * 30.0) * s + 0.06 * sin(s * 31.0 + b.w * 50.0) * s;
  float high = b.y * b.y * b.y * 4.5;
  float y = mix(1.95, 0.1 + high * smoothstep(0.1, 0.8, s), smoothstep(0.02, 0.34, s)) + 0.16 * sin(s * 19.0 + b.z * 20.0) * s;
  return vec3(cos(az) * R, max(y, 0.07), sin(az) * R);
}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  bool dead = life <= 0.0 || age >= life;
  int kind = id % 8;
  if (dead){
    vec4 g = rnd4(id, uStepIndex + 101);
    vec4 h = rnd4(id, uStepIndex + 7777);
    if (t > 0.4 && t < 2.12){
      float charge = smoothstep(0.5, 1.9, t);
      if (kind < 5){
        if (g.x > (0.6 + 3.2 * charge) * dt) return;
        float k = floor(h.x * 23.0);
        vec2 c = slotClock(k);
        float n = floor(t / c.x + c.y);
        float tb = (n - c.y) * c.x;
        vec4 a = streamHash(k, n, 17u);
        if (streamHash(k, n, 53u).x > 0.35 + 0.65 * charge) return;
        float dur = c.x * (0.65 + 0.35 * a.w);
        if (t > tb + dur * 0.8) return;
        data = vec4(k, n, h.y, h.z);
        age = 0.0; life = tb + dur - t;
        pos = streamPath(k, n, 1.0); vel = vec3(0.0);
      } else {
        if (g.x > (0.3 + 1.0 * charge) * dt) return;
        float lane = floor(h.x * 17.0);
        vec4 L = hashI4(uvec4(uint(lane), 41u, 7u, 13u));
        float az = L.x * TAU + (h.y - 0.5) * 0.12, R = 4.6 + 7.0 * h.z;
        pos = vec3(cos(az) * R, 0.04 + 0.1 * h.w * h.w, sin(az) * R);
        vel = vec3(0.0);
        age = 0.0; life = 0.5 + 0.8 * g.y; data = vec4(-1.0, az, L.y, g.z);
      }
    } else if (t > ${(T_IMPACT + 0.12).toFixed(2)} && t < ${T_OFF.toFixed(2)}){
      if (g.x < 0.4 * dt){
        float an = h.x * TAU; float R = 1.5 + 3.4 * h.y * h.y;
        pos = vec3(cos(an) * R, 0.2 + 2.0 * h.z * h.z, sin(an) * R);
        vel = vec3(0.0);
        age = 0.0; life = 0.8 + 1.4 * g.y; data = vec4(-2.0, R, h.w, g.z);
      }
    }
    return;
  }
  if (data.x >= 0.0){
    vec2 c = slotClock(data.x);
    float tb = (data.y - c.y) * c.x;
    vec4 a = streamHash(data.x, data.y, 17u);
    float u = saturate((t - tb) / (c.x * (0.65 + 0.35 * a.w)));
    float s = 1.0 - 1.02 * u * u + data.z * data.z * (0.08 + 0.22 * a.z);
    if (s < 0.015 || t > 2.2){ age = life; return; }
    vec3 j = (hashI4(uvec4(uint(id), 5u, 1u, 2u)).xyz - 0.5) * (0.05 + 0.22 * data.z) * min(s, 1.0);
    vec3 np = streamPath(data.x, data.y, min(s, 1.15)) + j;
    vel = dot(pos - np, pos - np) > 9.0 ? vec3(0.0) : (np - pos) / dt;
    pos = np;
  } else if (data.x > -1.5){
    float R = length(pos.xz);
    float sp = (1.2 + 3.6 * data.z) * (1.0 + 1.5 * smoothstep(1.2, 2.2, t)) * (1.0 + 2.0 / max(R - 2.0, 1.0));
    float az = data.y + 0.035 * sin(R * 2.3 + data.z * 20.0);
    float nR = R - sp * dt;
    vec3 np = vec3(cos(az) * nR, pos.y + dt * 0.12 * data.w, sin(az) * nR);
    vel = (np - pos) / dt;
    pos = np;
    if (nR < 3.9 || t > 2.2) age = life;
  } else {
    float R = length(pos.xz);
    float an = atan(pos.z, pos.x) + dt * (6.0 / (0.6 + R * 0.7));
    R += dt * ((1.35 + 1.4 * data.z) - R) * 1.4;
    float y = pos.y + dt * (2.5 + 11.0 * data.z * data.z) * (0.35 + smoothstep(0.0, 1.0, age));
    vec3 np = vec3(cos(an) * R, y, sin(an) * R);
    vel = (np - pos) / dt;
    pos = np;
    if (t > ${T_OFF.toFixed(2)} + 0.2) age = life;
  }
}`;
  const MOTE_LOOK = `
uniform float uGain;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float in_ = smoothstep(0.0, 0.14, age) * (1.0 - smoothstep(life - 0.12, life, age));
  if (data.x >= 0.0){
    float near = smoothstep(5.0, 0.6, length(pos - vec3(0.0, 1.95, 0.0)));
    float u = data.w * data.w * data.w;
    float tail = 1.0 - data.z;
    color = mix(vec3(0.1, 0.34, 1.0), vec3(0.72, 0.9, 1.0), near * near * tail) * (0.35 + 2.2 * u + 1.6 * near) * in_ * (1.0 - smoothstep(2.13, 2.19, t)) * (0.05 + 0.95 * tail * tail);
    size = (0.007 + 0.016 * u) * (0.45 + 0.55 * tail);
    float close_ = smoothstep(3.6, 1.2, length(pos - vec3(0.0, 1.95, 0.0)));
    color *= 0.08 + 0.42 * close_; size *= 0.4 + 0.25 * close_;
    stretch = 1.6;
    alpha = 0.001;
  } else if (data.x > -1.5){
    float a = 0.34 * in_ * (1.0 - smoothstep(2.14, 2.3, t));
    color = vec3(0.34, 0.17, 0.08) * (0.7 + 0.6 * data.w) * a;
    size = 0.025 + 0.05 * data.w * data.w;
    stretch = 2.6;
    alpha = a;
  } else {
    float a = 0.85 * in_ * (1.0 - smoothstep(4.5, 9.0, pos.y)) * (1.0 - smoothstep(${(T_OFF - 0.15).toFixed(2)}, ${(T_OFF + 0.05).toFixed(2)}, t));
    float near = 1.0 / (1.0 + dot(pos.xz, pos.xz) * 0.3);
    color = (vec3(0.028, 0.019, 0.014) + vec3(0.05, 0.1, 0.3) * near) * a;
    size = 0.014 + 0.055 * data.w * data.w * data.w;
    stretch = 2.2;
    alpha = a;
  }
  color *= uGain;
}`;

  const DUST_UPDATE = `
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (!(life <= 0.0 || age >= life)){
    vel *= exp(-2.4 * dt);
    vel.y -= 0.7 * dt;
    vel += (fluidVel(pos) - vel) * (inFluid(pos) ? 0.8 : 0.0) * dt;
    pos += vel * dt;
    if (pos.y < 0.04){ pos.y = 0.04; vel.y = 0.0; }
    return;
  }
  {
    vec4 g = rnd4(id, uStepIndex + 101);
    vec4 h = rnd4(id, uStepIndex + 7777);
    if (t >= ${(T_IMPACT + TOPPLE_LAND).toFixed(3)} && t < ${(T_IMPACT + TOPPLE_LAND + 0.04).toFixed(3)} && id % 3 == 1){
      if (h.x > 0.6 || t >= ${(T_IMPACT + TOPPLE_LAND).toFixed(3)} + dt * 1.01) return;
      float al = 0.8 + 6.4 * g.y, side = (g.z - 0.5) * 1.4;
      pos = vec3(-12.8 + (${TOPPLE_DIR[0]}) * al - (${TOPPLE_DIR[1]}) * side, 0.05 + 0.25 * g.w * g.w, -5.0 + (${TOPPLE_DIR[1]}) * al + (${TOPPLE_DIR[0]}) * side);
      vel = vec3((h.y - 0.5) * 3.0, 0.5 + 2.2 * h.z * h.z, (h.w - 0.5) * 3.0);
      age = 0.0; life = 0.8 + 1.5 * h.w; data = vec4(-3.0, h.y, h.z, g.x);
      return;
    }
    if (t >= ${T_IMPACT.toFixed(2)} && t < ${(T_IMPACT + 0.2).toFixed(2)} && id % 3 == 0){
      vec4 m = rnd4(id, 4321);
      float a = m.x * TAU, rr = 0.6 + 4.4 * sqrt(m.y);
      float born = ${T_IMPACT.toFixed(3)} + 0.008 * rr + 0.09 * m.z * m.z;
      if (t < born || t >= born + dt * 1.01) return;
      vec2 d = vec2(cos(a), sin(a));
      pos = vec3(d.x * rr, 0.12 + 0.5 * h.x * h.x, d.y * rr);
      float sp = 1.0 + 7.5 * h.y * h.y * h.y;
      vel = vec3(d.x * sp + (g.x - 0.5) * 1.6, 0.8 + 4.5 * h.z * h.z, d.y * sp + (g.y - 0.5) * 1.6);
      age = 0.0; life = 0.5 + 1.3 * h.w * h.w; data = vec4(-4.0, h.y, m.w, g.x);
      return;
    }
    if (t >= ${T_IMPACT.toFixed(2)} && t < ${(T_IMPACT + 0.3).toFixed(2)}){
      const vec4 KICK[10] = vec4[10](vec4(9.6, 1.6, 1.1, 0.0), vec4(-8.1, -2.4, 1.1, 0.0), vec4(-10.6, 1.3, 0.9, 0.0), vec4(7.8, -4.6, 1.1, 1.6),
        vec4(-6.7, 4.4, 0.75, 0.0), vec4(10.6, -1.9, 0.65, 0.0), vec4(12.7, 7.1, 0.8, 1.9), vec4(-12.9, 6.6, 0.75, 1.5), vec4(-12.8, -5.0, 0.75, 0.0), vec4(12.6, -8.0, 0.75, 0.0));
      const float KYAW[10] = float[10](0.0, 0.0, 0.0, 2.8, 0.0, 0.0, -0.8, 0.55, 0.0, 0.0);
      int ki = id % 10;
      vec4 K = KICK[ki];
      float arrive = ${(T_IMPACT + 0.02).toFixed(2)} + length(K.xy) / 140.0;
      if (t < arrive || t >= arrive + dt * 1.01 || h.x > 0.6) return;
      vec2 ax = vec2(cos(KYAW[ki]), -sin(KYAW[ki])), pp = vec2(sin(KYAW[ki]), cos(KYAW[ki])), xz, out_;
      if (K.w > 0.0){
        float side = g.z < 0.5 ? -1.0 : 1.0;
        xz = K.xy + ax * (g.y - 0.5) * 2.0 * K.w + pp * side * K.z * (1.15 + 0.35 * g.w);
        out_ = pp * side;
      } else {
        out_ = vec2(cos(g.y * TAU), sin(g.y * TAU));
        xz = K.xy + out_ * K.z * (1.1 + 0.35 * g.z);
      }
      pos = vec3(xz.x, 0.03 + 0.12 * sq(fract(g.w * 7.1)), xz.y);
      vec2 away = normalize(K.xy) * (1.5 + 6.0 * h.y * h.y);
      vec2 flung = out_ * (0.7 + 1.5 * h.y) + away * (dot(normalize(K.xy), out_) > 0.0 ? 1.0 : 0.15);
      vel = vec3(flung.x, 0.15 + 0.9 * h.z * h.z, flung.y);
      if (K.w > 2.0 && h.x < 0.12){
        xz = K.xy + ax * (g.y - 0.5) * 5.0 + pp * (g.z - 0.5) * 1.9;
        pos = vec3(xz.x, 2.42 + 0.1 * g.w, xz.y);
        vel = vec3(away.x * 0.7, 0.5 + 1.6 * h.z, away.y * 0.7);
      }
      age = 0.0; life = 0.9 + 1.7 * h.w; data = vec4(-3.0, h.y, h.z, g.x);
      return;
    }
  }
}`;

  const DUST_LOOK = `
uniform float uGain;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float a = 0.28 * smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.3, 1.0, u));
  float near = 1.0 / (1.0 + dot(pos.xz, pos.xz) * 0.015);
  bool shaken = data.x > -3.5 && data.x < -2.5;
  if (shaken) a *= 0.66;
  color = (vec3(0.27, 0.165, 0.092) * (0.75 + 0.45 * data.w) + vec3(0.015, 0.035, 0.085) * near * step(t, ${T_OFF.toFixed(2)})) * a;
  size = (0.11 + 0.08 * data.z * data.z) * (1.0 + 2.2 * u);
  if (shaken) size *= 0.75;
  stretch = 0.35;
  if (data.x < -3.5){
    a = 0.3 * smoothstep(0.0, 0.03, age) * (1.0 - smoothstep(0.25, 1.0, u)) * (0.5 + data.z);
    vec3 under = vec3(0.9, 0.32, 0.06) * exp(-dot(pos.xz, pos.xz) / 14.0 - max(pos.y, 0.0) * 0.9) * (0.5 + data.y);
    color = (vec3(0.2, 0.135, 0.085) * (0.6 + 0.8 * data.w) + under * 0.5 + vec3(0.02, 0.05, 0.11) * near) * a;
    size = (0.05 + 0.28 * data.z * data.z * data.z) * (1.0 + 2.6 * u);
  }
  alpha = a;
  color *= uGain;
}`;

  const SPARK_UPDATE = `
${JETS_GLSL}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  bool dead = life <= 0.0 || age >= life;
  if (dead){
    if (t < ${T_IMPACT.toFixed(2)} || t > ${T_OFF.toFixed(2)} + 0.05) return;
    vec4 h = rnd4(id, 21), g = rnd4(id, uStepIndex + 999);
    if (h.x >= 0.9 && h.x < 0.93 && t < ${(T_IMPACT + 0.45).toFixed(2)}){
      const vec4 HIT_[4] = vec4[4](vec4(-12.8, 7.6, -5.0, 0.035), vec4(-8.1, 2.95, -2.4, 0.05), vec4(12.6, 9.2, -8.0, 0.07), vec4(9.0, 2.4, 1.6, 0.092));
      int k = int((h.x - 0.9) / 0.015);
      float at = ${T_IMPACT.toFixed(2)} + HIT_[k].w + 0.22 * rnd4(id, 22).x * rnd4(id, 22).y;
      if (t >= at && t < at + dt * 1.01){
        vec4 q = rnd4(id, uStepIndex + 61);
        float an = q.x * TAU, up = 0.85 - 1.3 * q.y * q.y;
        vec3 d = vec3(cos(an) * sqrt(max(1.0 - up * up, 0.0)), up, sin(an) * sqrt(max(1.0 - up * up, 0.0)));
        pos = HIT_[k].xyz + d * 0.06; vel = d * (0.8 + 4.2 * q.z * q.z); age = 0.0;
        life = 0.35 + 0.9 * q.w * q.w;
        data = vec4(q.w, q.z, fract(q.x * 7.31), 0.6);
        return;
      }
    }
    float born = ${T_IMPACT.toFixed(2)} + 0.35 * h.z * h.z * h.z;
    bool burst = h.x < 0.3 && t >= born && t < born + dt * 1.01;
    bool again = t >= ${T_ESC.toFixed(2)} && t < ${(T_ESC + 0.2).toFixed(2)} && g.x < 0.4 * exp(-(t - ${T_ESC.toFixed(2)}) * 14.0);
    bool spit = !burst && !again && g.x < dt * 0.13;
    if (!burst && !again && !spit) return;
    float pick = spit ? g.y : h.y;
    int j = pick < 0.46 ? 0 : pick < 0.72 ? 1 : pick < 0.9 ? 2 : 3;
    vec4 q = rnd4(id, uStepIndex + 5);
    float az = JB[j].w + (q.x + q.y - 1.0) * JA[j].z * 1.5;
    float el, sp, R;
    if (spit){
      float cough = max(sin(t * 9.0 + float(j) * 4.1) * sin(t * 5.3 + float(j) * 2.3), 0.0);
      if (fract(q.w * 17.3) > 0.18 + 0.82 * cough) return;
      el = mix(0.44, 1.05, q.z); sp = 6.0 + 12.0 * q.w * q.w; R = 2.8 + 1.2 * fract(q.x * 7.3);
      az = JB[j].w + 0.42 * sin(floor(t * 4.0 + float(j) * 0.3) * 2.39 + float(j)) + (q.x - 0.5) * 0.16;
    } else {
      el = 0.12 + 0.6 * q.z + 0.3 * JB[j].z * q.y; sp = (4.0 + 17.0 * pow(q.w, 1.6)) * (0.5 + 0.6 * JA[j].w); R = 0.5 + 1.4 * fract(q.x * 5.7);
      if (fract(h.x * 5.3) < 0.65){
        float bn = floor(fract(q.x * 3.7) * 3.0), bh = fract(sin(bn * 17.3 + float(j) * 7.7 + (burst ? 1.0 : 0.0)) * 43758.5453);
        az = JB[j].w + (bh - 0.5) * JA[j].z * 2.4 + (q.y - 0.5) * 0.09;
        el = 0.14 + 0.85 * fract(bh * 7.3) + (q.z - 0.5) * 0.12;
      }
      if (fract(h.x * 9.1) > 0.8){ az = q.x * TAU; el = 0.5 + q.y; sp = 3.0 + 6.0 * q.w; }
    }
    vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
    pos = vec3(cos(az) * R, 0.15, sin(az) * R); vel = d * sp; age = 0.0;
    life = 0.45 + 1.4 * q.y * q.y;
    data = vec4(q.z, q.w, fract(q.x * 7.31), burst && fract(h.x * 13.7) < 0.3 ? 0.1 : 0.6);
    return;
  }
  vec3 wind = fluidVel(pos);
  vel += (wind - vel) * (inFluid(pos) ? 0.35 : 0.04) * dt;
  vel *= exp(-0.3 * dt);
  vel.y -= 9.8 * dt;
  pos += vel * dt;
  if (pos.y < 0.03 && vel.y < 0.0 && length(pos.xz) > 3.4){
    pos.y = 0.03;
    if (data.x < 1.0){ vel.y *= -0.32; vel.xz *= 0.6; data.x += 1.0; age += 0.1 * life; }
    else { vel = vec3(0.0); age += 0.4 * life; }
  }
}`;
  const SPARK_LOOK = `
uniform float uGain;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float ph = fract(data.x);
  float flick = 0.7 + 0.3 * sin(age * (30.0 + 40.0 * ph) + data.y * 40.0);
  float bright = 0.3 + 1.3 * ph * ph * ph;
  if (data.w < 0.2 && age < 0.05) color = vec3(0.6, 0.82, 1.0) * 7.0;
  else color = blackbodyColor(mix(2600.0, 1150.0, sqrt(u))) * mix(7.5, 0.5, sqrt(u));
  color *= bright * flick * (1.0 - smoothstep(0.7, 1.0, u));
  float r = fract(data.z * 7.13);
  size = 0.006 + 0.028 * r * r * r * r;
  stretch = 1.0 + 2.4 * fract(data.z * 3.7);
  color *= uGain;
}`;

  const EMBER_UPDATE = `
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  bool dead = life <= 0.0 || age >= life;
  if (dead){
    if (t < ${(T_OFF - 0.3).toFixed(2)}) return;
    vec4 g = rnd4(id, uStepIndex + 55), h = rnd4(id, uStepIndex + 4040);
    float slot = floor(h.x * 7.0);
    vec4 c = hashI4(uvec4(uint(slot), uint(floor(t * 1.9 + slot * 0.37)), 31u, 7u));
    if (c.x > 0.5) return;
    if (g.x > 0.4 * c.y * exp(-max(t - ${T_DEAD.toFixed(2)}, 0.0) * 0.45) * dt) return;
    float an = c.z * TAU, R = 0.3 + 2.4 * c.w * c.w;
    pos = vec3(cos(an) * R, 0.1, sin(an) * R) + (h.yzw - 0.5) * vec3(0.45, 0.2, 0.45);
    vec2 lean = vec2(fract(c.y * 7.7), fract(c.z * 13.1)) - 0.5;
    vel = vec3(lean.x * 2.2 + (h.w - 0.5) * 0.7, 1.3 + 4.4 * g.y * g.y * (0.6 + 0.8 * c.w), lean.y * 2.2 + (h.y - 0.5) * 0.7);
    age = 0.0; life = 0.9 + 1.4 * g.z; data = vec4(g.w, h.z, h.w, 0.0);
    return;
  }
  vec3 flow = fluidVel(pos);
  vec3 target = inFluid(pos) ? flow + vec3(0.0, 0.5, 0.0) : vec3(0.5, 0.45, 0.15);
  vel += (target - vel) * min(1.0, 1.6 * dt);
  vel += curlT(pos * 1.2 + data.y * 5.0 + vec3(0.0, -t * 0.25, 0.0)) * 6.5 * dt;
  vel.y -= 0.9 * dt;
  pos += vel * dt;
  if (pos.y < 0.03){ pos.y = 0.03; vel *= 0.3; age += 5.0 * dt; }
}`;
  const EMBER_LOOK = `
uniform float uGain;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float tw = 0.55 + 0.45 * sin(age * (7.0 + 13.0 * data.x) + data.y * 60.0);
  float big = step(0.93, fract(data.x * 17.3)), spread = fract(data.y * 13.7);
  color = blackbodyColor(mix(2000.0, 1150.0, u)) * (0.55 + 7.5 * spread * spread * spread) * tw * (1.0 - smoothstep(0.45, 1.0, u))
    * smoothstep(0.0, 0.15, age) / (1.0 + max(length(pos.xz) - 4.0, 0.0) * 0.35);
  size = 0.0032 + 0.032 * data.z * data.z * data.z * data.z + 0.02 * big;
  stretch = 3.2 + 2.8 * data.x - 1.6 * big;
  color *= uGain;
}`;

  const TRAIL_UPDATE = `
uniform vec4 uSlagPos[${SLAG_SMOKE}];
uniform vec4 uSlagPrev[${SLAG_SMOKE}];
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  bool dead = life <= 0.0 || age >= life;
  if (dead){
    int i = id % ${SLAG_SMOKE};
    vec4 a = uSlagPos[i];
    if (a.w <= 0.0 || uSlagPrev[i].w < 0.05) return;
    vec4 h = rnd4(id, uStepIndex + 313);
    if (h.x > dt * 7.0) return;
    vec3 b = uSlagPrev[i].xyz;
    pos = mix(b, a.xyz, h.y) + sphereDir(h.zw) * a.w * 0.45;
    vel = (a.xyz - b) * 7.0 + sphereDir(h.wz) * 0.6;
    age = 0.0; life = 0.2 + 0.6 * h.y * h.y; data = vec4(uSlagPrev[i].w, h.z, h.w, 0.0);
    return;
  }
  vel *= exp(-2.4 * dt);
  vel.y -= 2.4 * dt;
  pos += vel * dt;
}`;
  const TRAIL_LOOK = `
uniform float uGain;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  color = blackbodyColor(mix(2200.0, 1100.0, sqrt(u))) * 4.0 * sq(1.0 - u) * data.x * (0.4 + 1.2 * data.y);
  size = 0.007 + 0.018 * data.z * data.z * data.z;
  stretch = 2.8;
  color *= uGain;
}`;
  const EJECTA_UPDATE = `
${JETS_GLSL}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  bool dead = life <= 0.0 || age >= life;
  if (dead){
    vec4 h = rnd4(id, 71);
    float born = h.x < 0.68 ? ${T_IMPACT.toFixed(3)} + 0.14 * h.y * h.y : ${T_ESC.toFixed(3)} + 0.16 * h.y * h.y;
    if (t < born || t >= born + dt * 1.01) return;
    vec4 q = rnd4(id, uStepIndex + 11), w = rnd4(id, uStepIndex + 313);
    int j = q.x < 0.38 ? 0 : q.x < 0.66 ? 2 : q.x < 0.82 ? 1 : q.x < 0.92 ? 4 : 3;
    vec4 B = hashI4(uvec4(uint(j), uint(q.y * 7.0), h.x < 0.68 ? 0u : 1u, 77u));
    float az = JB[j].w + (B.x - 0.5) * JA[j].z * 2.4 + (q.z - 0.5) * 0.22;
    float el = 0.3 + 0.95 * B.y * B.y + (q.w - 0.5) * 0.22;
    float sp = (4.0 + 11.0 * B.z) * (0.55 + 0.9 * w.z * w.z) * (h.x < 0.68 ? 1.0 : 0.8);
    if (w.x < 0.25){ az = w.y * TAU; el = 0.5 + 0.8 * q.w; sp = 3.0 + 8.0 * w.z; }
    float R = 1.0 + 2.6 * w.w;
    pos = vec3(cos(az) * R, 0.05 + 0.3 * w.z, sin(az) * R);
    vel = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)) * sp;
    age = 0.0; life = 4.0; data = vec4(q.w, w.x, fract(q.y * 13.7 + w.w * 5.3), 0.0);
    return;
  }
  vel *= exp(-(0.2 + 0.9 * (1.0 - data.z)) * dt);
  vel.y -= 9.8 * dt;
  pos += vel * dt;
  if (pos.y < 0.0 && vel.y < 0.0) age = life;
}`;
  const EJECTA_LOOK = `
uniform float uGain, uBlue, uFire;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float a = smoothstep(0.0, 0.02, age);
  vec3 alb = mix(vec3(0.045, 0.03, 0.022), vec3(0.17, 0.108, 0.064), data.x * data.x);
  float near = 1.0 / (1.0 + dot(pos.xz, pos.xz) * 0.12 + pos.y * pos.y * 0.03);
  vec3 lit = vec3(0.85, 0.52, 0.3) * (0.35 + 0.9 * fract(data.y * 7.7)) + vec3(0.2, 0.55, 1.8) * uBlue * near
           + vec3(2.6, 0.75, 0.12) * uFire * near * smoothstep(3.0, 0.2, pos.y);
  a *= mix(0.3, 1.0, smoothstep(0.25, 0.75, data.z));
  a *= 1.0 - smoothstep(4.5, 9.0, pos.y);
  color = alb * lit * a * uGain;
  size = 0.012 + 0.085 * data.z * data.z * data.z;
  stretch = 2.0;
  alpha = a;
}`;
  const DEBRIS_VS = `
#include <common>
#include <camera>
#include <strata>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aOffset;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aData;
uniform float uFlat;
uniform vec3 uCenter, uWedge;
out vec3 vWorld; out vec3 vLocal; out vec3 vNL; out vec3 vTex; out float vHeat;
out float vAir;
flat out vec4 vQuat;
flat out float vSeed;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 pos = aPos, nor = aNormal;
  if (uFlat > 0.0 && uWedge.x > 0.0){
    vec2 wp = aPos.xz + uCenter.xz;
    float inw = smoothstep(0.0, 0.6, 4.1 - max(max(abs(wp.x), abs(wp.y)), (abs(wp.x) + abs(wp.y)) * 0.70711));
    float slope = dot(uWedge.yz, aPos.xz);
    float top = mix(0.17, 0.17 * (0.55 + 0.45 * min(uWedge.x, 1.15)) + slope, inw);
    float bot = mix(-0.17, min(-0.17 * uWedge.x + 0.35 * slope, top - 0.07), inw);
    float k = clamp((aPos.y - bot) / max(top - bot, 0.01), 0.0, 1.0);
    pos.y = mix(aPos.y, mix(-0.17, 0.17, k), uFlat);
    float l = length(aNormal);
    if (l < 1.2 && aNormal.y > 0.3) nor = normalize(mix(aNormal / l, vec3(0.0, 1.0, 0.0), uFlat)) * l;
  }
  vec3 arm = qrot(aQuat, pos * aOffset.w);
  float speed = length(aData.yzw);
  vec3 dir = aData.yzw / max(speed, 1e-4);
  float along = dot(arm, dir) / max(length(arm), 1e-5);
  float smear = uFxStrata.z > 1.5 ? 0.0 : 0.0055;
  vec3 w = arm + dir * clamp(along * 3.0, -1.0, 1.0) * speed * smear + aOffset.xyz;
  vWorld = w; vQuat = aQuat; vLocal = aPos; vNL = nor; vHeat = aData.x;
  vAir = smoothstep(0.35, 1.5, speed);
  vSeed = fract(aOffset.w * 91.7);
  vTex = aPos * aOffset.w + vec3(aOffset.w * 17.0);
  gl_Position = uViewProj * vec4(w, 1.0);
}`;
  const DEBRIS_FS = `
#include <worldlight>
#include <color>
uniform float uKind;
uniform float uBite, uChar, uColPow, uNow, uGain;
uniform vec3 uCenter;
in vec3 vWorld; in vec3 vLocal; in vec3 vNL; in vec3 vTex; in float vHeat;
in float vAir;
flat in vec4 vQuat;
flat in float vSeed;
out vec4 o;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 calmBlue(vec3 c){
  float b = saturate(((c.b - c.r) / max(c.b, 1e-4) - 0.2) * 1.4);
  return mix(c, vec3(dot(c, vec3(0.25, 0.6, 0.15))) * vec3(0.99, 0.98, 1.05), b);
}
float gdot(vec3 p){ return 0.5 + 0.62 * gnoise(vec3(dot(p, vec3(0.8, 0.36, -0.48)), dot(p, vec3(-0.6, 0.48, -0.64)), dot(p, vec3(0.0, 0.8, 0.6)))); }
vec3 meltLight(Surface s, vec3 p){
  float age = uNow - ${T_IMPACT.toFixed(2)};
  if (age < 0.01) return vec3(0.0);
  vec3 L = vec3(0.0, -0.5, 0.0) - p; float d = length(L); L /= max(d, 1e-3);
  float a = smoothstep(0.01, 0.08, age) * (0.45 + 0.55 * exp(-age * 0.45));
  return uGain * vec3(1.0, 0.36, 0.075) * a * (s.albedo * (max(dot(s.n, L), 0.0) * 13.0 + 0.6) + 0.002) / (1.0 + d * d * 0.3);
}
void airSoot(inout Surface s, float air, float grit){ s.albedo = max(s.albedo, vec3(0.09, 0.063, 0.047) * (0.65 + 0.7 * grit) * air); }
vec3 airLight(Surface s, vec3 v, float air, float grit){
  float rim = pow(1.0 - saturate(dot(s.n, v)), 3.0), side = saturate(dot(s.n, vec3(-0.5, 0.33, 0.8)));
  return air * (0.75 + 0.5 * grit) * (vec3(0.015, 0.01, 0.0075) * side + vec3(0.004, 0.004, 0.008) * (0.5 + 0.5 * s.n.y) + vec3(0.042, 0.021, 0.009) * rim);
}
void fragmentMain(){
  vec3 c = vLocal + uCenter, nl = normalize(vNL), v = normalize(uCamPos - vWorld);
  bool rebar = dot(vNL, vNL) > 4.0, broken = !rebar && dot(vNL, vNL) > 1.5;
  float oct = max(max(abs(c.x), abs(c.z)), (abs(c.x) + abs(c.z)) * 0.7071) - 4.1;
  vec3 dpx = dFdx(c), dpy = dFdy(c);
  Surface s;
  float g2 = vnoise(c * 0.9);
  if (rebar){
    s = fxTriplanar(MAT_RUST, c * 2.2, nl, 0.6, dpx * 2.2, dpy * 2.2);
    s.albedo *= 0.4;
  } else if (!broken && nl.y > 0.6){
    bool kerb = oct > -0.4;
    if (!kerb){
      s = fxTriplanar(MAT_METALPLATE, c, nl, 0.8, dpx, dpy);
      s.albedo = mix(s.albedo, vec3(dot(s.albedo, vec3(0.3, 0.6, 0.1))), 0.72) * vec3(0.74, 0.72, 0.69);
      float scuff = smoothstep(0.55, 0.75, vnoise(vec3(c.x * 1.6 + c.z * 0.4, c.y, c.z * 0.14) * 4.0 + 1.5));
      s.albedo = mix(s.albedo, vec3(0.3, 0.27, 0.23), scuff * 0.35);
      vec2 pq = vec2(0.924 * c.x + 0.383 * c.z, -0.383 * c.x + 0.924 * c.z) / 1.35;
      vec2 gd = (0.5 - abs(fract(pq) - 0.5)) * 1.35;
      float intact = 1.0 - smoothstep(0.0, 0.05, uNow - ${T_IMPACT.toFixed(2)});
      s.albedo *= 1.0 - 0.6 * intact * (1.0 - smoothstep(0.012, 0.03, min(gd.x, gd.y)));
      float bolt = 1.0 - smoothstep(0.026, 0.038, length(gd - 0.12));
      s.albedo = mix(s.albedo, vec3(0.3, 0.26, 0.22), bolt * 0.7 * intact);
      s.albedo = mix(s.albedo, vec3(0.11, 0.055, 0.025), 0.6 * smoothstep(0.09, 0.02, min(gd.x, gd.y)) * smoothstep(0.45, 0.7, g2));
    } else {
      s = fxTriplanar(MAT_CONCRETE, c, nl, 0.7, dpx, dpy);
      s.albedo *= 0.55;
      float st = smoothstep(0.46, 0.54, fract((c.x + c.z + c.y * 1.5) * 1.6));
      vec3 paint = mix(vec3(0.06, 0.047, 0.038), vec3(0.17, 0.115, 0.05), st) * (0.65 + 0.55 * g2);
      float worn = saturate(smoothstep(0.4, 0.66, vnoise(c * 2.3 + 0.6) + (vnoise(c * 0.45 + 0.2) - 0.5) * 0.7) * 0.95 + 0.75 * uChar
        + smoothstep(0.0, 0.045, uNow - ${T_IMPACT.toFixed(2)}));
      s.albedo = mix(paint, s.albedo, saturate(worn));
      s.albedo *= 1.0 - 0.75 * (1.0 - smoothstep(0.012, 0.035, abs(fract(atan(c.z, c.x) / TAU * 18.0 + 0.5) - 0.5) * 1.45));
    }
    s.albedo *= 1.0 - 0.35 * smoothstep(0.55, 0.75, vnoise(c * 0.45 + 0.2));
  } else if (!broken){
    s = fxTriplanar(MAT_RUST, c * 1.3, nl, 0.6, dpx * 1.3, dpy * 1.3);
    s.albedo *= 0.55;
    if (oct > -0.12 && abs(nl.y) < 0.5){
      Surface k = fxTriplanar(MAT_CONCRETE, c * 1.2, nl, 0.6, dpx * 1.2, dpy * 1.2);
      float joint = abs(fract(atan(c.z, c.x) / TAU * 18.0 + 0.5) - 0.5) * 1.45;
      s.albedo = mix(s.albedo, k.albedo * vec3(0.5, 0.45, 0.4) * (0.7 + 0.6 * vnoise(c * vec3(3.0, 9.0, 3.0))), 0.8);
      s.albedo *= 1.0 - 0.7 * (1.0 - smoothstep(0.012, 0.032, min(joint, abs(c.y - 0.2))));
      float lip = smoothstep(0.27, 0.29, c.y);
      float bolt = (1.0 - smoothstep(0.024, 0.036, length(vec2(joint - 0.13, c.y - 0.12)))) * (1.0 - smoothstep(0.0, 0.05, uNow - ${T_IMPACT.toFixed(2)}));
      s.albedo = mix(s.albedo, vec3(0.2, 0.17, 0.14) * (0.6 + 0.8 * g2), max(lip * 0.8, bolt));
      s.rough = mix(s.rough, 0.4, max(lip, bolt)); s.metal = mix(s.metal, 0.6, max(lip, bolt));
    }
  } else {
    s = fxTriplanar(MAT_CONCRETE, c * 1.6, nl, 0.5, dpx * 1.6, dpy * 1.6);
    s.albedo = mix(s.albedo * vec3(0.62, 0.5, 0.4), vec3(0.2, 0.155, 0.118) * (0.65 + 0.7 * vnoise(c * 8.0)), 0.6);
    vec3 q = c * 7.0;
    float h0 = vnoise(q) + 0.5 * vnoise(q * 2.7);
    vec3 grad = vec3(vnoise(q + vec3(0.2, 0.0, 0.0)) + 0.5 * vnoise(q * 2.7 + vec3(0.54, 0.0, 0.0)),
                     vnoise(q + vec3(0.0, 0.2, 0.0)) + 0.5 * vnoise(q * 2.7 + vec3(0.0, 0.54, 0.0)),
                     vnoise(q + vec3(0.0, 0.0, 0.2)) + 0.5 * vnoise(q * 2.7 + vec3(0.0, 0.0, 0.54))) - h0;
    s.n = normalize(s.n - (grad - nl * dot(grad, nl)) * 2.2);
    s.albedo *= 0.7 + 0.5 * h0;
    s.albedo = mix(s.albedo, vec3(0.06, 0.045, 0.035), smoothstep(0.66, 0.8, gdot(c * 5.0 + 7.0)) * 0.45);
  }
  float near_ = smoothstep(3.4, 0.8, length(c.xz) + (vnoise(c * 1.7) - 0.5) * 1.4);
  float seed = fract(sin(dot(uCenter.xz, vec2(12.99, 78.23))) * 437.5);
  s.albedo = mix(s.albedo, vec3(0.045, 0.033, 0.025) * (0.5 + vnoise(c * 9.0 + 2.0)), saturate(near_ * uChar * 1.2 + uChar * 0.4 * smoothstep(0.4, 0.7, gdot(c * 1.3 + seed * 7.0))));
  s.albedo = mix(s.albedo, vec3(0.24, 0.165, 0.1) * (0.55 + 0.9 * vnoise(c * 11.0)), 0.25 * smoothstep(0.52, 0.82, vnoise(c * 1.4 + 5.0) + 0.25 * vnoise(c * 6.0)));
  s.albedo = mix(s.albedo, vec3(0.022, 0.017, 0.013) * (0.5 + 1.2 * vnoise(c * 7.0 + 4.0)), uChar * smoothstep(5.6, 3.2, length(vWorld.xz)) * 0.62);
  bool steel = !rebar && !broken && nl.y > 0.6 && oct <= -0.4;
  float struck = step(0.0, uNow - ${T_IMPACT.toFixed(2)}) * smoothstep(5.5, 3.0, length(c.xz));
  s.albedo *= mix(1.0, broken ? 0.36 : steel ? 0.17 : 0.26, struck);
  s.rough = max(s.rough, rebar ? 0.5 : steel ? mix(0.5, 0.36, struck) + 0.35 * vnoise(c * 2.6 + 3.0) : 0.85);
  s.metal *= rebar ? 0.5 : steel ? mix(0.55, 0.8, struck) : 0.0;
  float sand = smoothstep(0.16, 0.0, vWorld.y + (vnoise(vWorld * 9.0) - 0.5) * 0.12) * smoothstep(4.6, 6.0, length(vWorld.xz));
  s.albedo = mix(s.albedo, vec3(0.3, 0.18, 0.09), sand * 0.85);
  float air = vAir * smoothstep(0.35, 1.2, vWorld.y), grit = vnoise(c * 4.0 + 1.7);
  float flying = air;
  if (!rebar){
    float mark = broken ? vnoise(c * 6.5 + 3.0) : vnoise(vec3(dot(c.xz, vec2(0.92, 0.38)) * 7.0, c.y * 7.0, dot(c.xz, vec2(-0.38, 0.92)) * 1.3));
    s.n = normalize(s.n + air * 0.6 * (vec3(vnoise(c * 4.5 + 1.3), vnoise(c * 4.5 + 7.7), vnoise(c * 4.5 + 3.1)) - 0.5));
    air *= 1.35 * (1.0 + 0.9 * (mark - 0.5));
  }
  airSoot(s, air, grit);
  if (!rebar){
    float band = vnoise(vec3(dot(c.xz, vec2(0.6, 0.8)) * 4.5, c.y * 4.5, dot(c.xz, vec2(-0.8, 0.6)) * 1.3) + 2.0);
    float wide = vnoise(c * 1.7 + 5.0);
    s.albedo *= mix(1.0, (0.6 + 0.85 * smoothstep(0.32, 0.72, wide)) * (0.8 + 0.45 * smoothstep(0.4, 0.75, band)), flying);
  }
  s.n = normalize(qrot(vQuat, s.n));
  vec3 ng = qrot(vQuat, nl);
  if (dot(s.n, v) < -0.2) s.n = reflect(s.n, v);
  vec3 col = fxWorldLight(s, vWorld, v, fxSunShadow(vWorld, ng)) + airLight(s, v, air, grit);
  col += s.albedo * vec3(0.3, 0.16, 0.09) * (0.55 - 0.45 * s.n.y);
  col += s.albedo * vec3(0.4, 0.3, 0.23) * flying * (1.0 - smoothstep(-0.3, 0.25, qrot(vQuat, vLocal).y));
  if (uColPow > 0.01){
    float r = max(length(vWorld.xz), 1.0);
    vec3 L = normalize(vec3(-vWorld.x / r, 0.35, -vWorld.z / r));
    float ndl = max(dot(s.n, L), 0.0), rim = pow(1.0 - saturate(dot(s.n, v)), 4.0) * saturate(dot(s.n, L) + 0.3);
    col += uGain * vec3(0.3, 0.5, 1.0) * uColPow / (1.0 + r * r * 0.12) * (s.albedo * 0.13 * ndl + 0.028 * rim);
  }
  col += meltLight(s, vWorld);
  float first = struck * (1.0 - smoothstep(0.0, 0.1, uNow - ${T_IMPACT.toFixed(2)}));
  if (first > 0.0 && !rebar && nl.y > 0.6){
    vec2 pq = vec2(0.924 * c.x + 0.383 * c.z, -0.383 * c.x + 0.924 * c.z) / 1.35;
    vec2 gd = (0.5 - abs(fract(pq) - 0.5)) * 1.35;
    float joint = 1.0 - smoothstep(0.02, 0.07, min(gd.x, gd.y));
    float shade = (0.32 + 0.36 * hash12(floor(pq) + 0.5)) * (1.0 - 0.5 * joint);
    col *= mix(1.0, shade, first * smoothstep(0.7, 2.8, length(c.xz)));
  }
  if (broken && vHeat > 0.02){
    float patch_ = smoothstep(0.58, 0.8, gdot(c * 2.4 + seed * 7.0) + 0.3 * vnoise(c * 11.0) - 0.15);
    float seam = 1.0 - smoothstep(0.004, 0.018, abs(vnoise(c * 4.3 + 3.0 + (vnoise(c * 13.0) - 0.5) * 0.12) - 0.5));
    float hot = max(patch_ * 0.28, seam) * smoothstep(4.6, 1.2, length(c.xz));
    col += uGain * blackbodyColor(mix(1100.0, 1750.0, vHeat * patch_)) * hot * vHeat * vHeat * 2.4;
  }
  if (rebar) col += uGain * blackbodyColor(1300.0) * vHeat * vHeat * 1.2 * smoothstep(3.5, 1.0, length(c.xz));
  float hotAge = uNow - ${T_IMPACT.toFixed(2)};
  if (!rebar && hotAge >= 0.0 && hotAge < 0.8){
    float rr = length(c.xz), an = atan(c.z, c.x);
    float fan = 0.0;
    fan = max(fan, exp(-sq(atan(sin(an - 0.3), cos(an - 0.3)) / 0.5)));
    fan = max(fan, 0.7 * exp(-sq(atan(sin(an - 2.9), cos(an - 2.9)) / 0.32)));
    fan = max(fan, 0.85 * exp(-sq(atan(sin(an - 4.3), cos(an - 4.3)) / 0.22)));
    float tempK = mix(2300.0, 1100.0, saturate((rr - 1.0 - fan * 0.8 + (vnoise(c * 2.6) - 0.5) * 1.1) / 3.0));
    vec2 out_ = c.xz / max(rr, 1e-3);
    float streak = vnoise(vec3(out_ * 12.0 + (vnoise(c * 2.6 + 4.0) - 0.5) * 0.9, rr * 0.8 + c.y * 2.0));
    float I = smoothstep(0.63, 0.8, streak * 0.74 + vnoise(c * 14.0) * 0.26 + fan * 0.12 - rr * 0.025);
    col += uGain * blackbodyColor(tempK) * I * sq(sq(tempK / 2300.0)) * 1.9 * exp(-hotAge * 6.0) * smoothstep(4.8, 3.6, rr);
  }
  o = vec4(fxAtmos(calmBlue(col), uCamPos, vWorld), 1.0);
}
void main(){
  if (uKind > 3.5){ fragmentMain(); return; }
  bool rebar = dot(vNL, vNL) > 4.0;
  vec3 nl = normalize(vNL);
  vec3 v = normalize(uCamPos - vWorld);
  float top = uKind > 0.5 && uKind < 1.5 && !rebar ? smoothstep(0.6, 0.85, nl.y) : 0.0;
  float side = 1.0 - smoothstep(0.45, 0.85, abs(nl.y));
  if (uBite > 0.5 && !rebar){
    float rimR = length(vLocal.xz * vec2(0.87, 1.22));
    if (rimR > 0.82 && vnoise(vLocal * vec3(7.0, 3.0, 7.0) + 2.0) + 0.35 * vnoise(vLocal * 19.0) > 1.0 - 0.2 * (rimR - 0.82)) discard;
  }
  Surface s;
  if (rebar || (uKind > 1.5 && uKind < 2.5)) s = fxTriplanar(MAT_RUST, vTex * 2.2, nl, 0.6, dFdx(vTex * 2.2), dFdy(vTex * 2.2));
  else if (uKind > 2.5){
    s = fxTriplanar(MAT_METALPLATE, vTex * 0.55, nl, 0.5, dFdx(vTex * 0.55), dFdy(vTex * 0.55));
    s.albedo = mix(s.albedo, vec3(0.2, 0.21, 0.23) * (0.6 + 0.8 * vnoise(vTex * 3.0)), 0.6);
    s.n = normalize(mix(nl, s.n, 0.35));
  }
  else if (top > 0.5) s = fxTriplanar(MAT_CONCRETE, vTex, nl, 0.5, dFdx(vTex), dFdy(vTex));
  else s = fxTriplanar(MAT_SANDSTONE, vTex * 2.0, nl, 0.6, dFdx(vTex * 2.0), dFdy(vTex * 2.0));
  if (rebar) s.albedo *= 0.4;
  else if (uKind > 2.5) s.albedo *= vec3(0.42, 0.45, 0.5);
  else if (uKind > 1.5) s.albedo *= vec3(0.55, 0.45, 0.4);
  else if (top > 0.5) s.albedo *= vec3(0.5, 0.43, 0.36);
  else if (uKind > 0.5) s.albedo = mix(s.albedo * vec3(0.56, 0.44, 0.34), vec3(0.21, 0.165, 0.125) * (0.5 + 1.0 * vnoise(vTex * 17.0)), 0.55);
  else s.albedo *= vec3(1.0, 0.82, 0.66);
  if (uKind > 0.1 && uKind < 0.5) s.albedo = mix(s.albedo * 0.55, mix(vec3(0.12, 0.064, 0.036), vec3(0.24, 0.14, 0.07), vnoise(vTex * 2.3 + vSeed * 5.0)), 0.72) * (0.6 + 0.8 * vnoise(vTex * 14.0));
  float h0 = 0.5;
  if (!rebar && uKind < 1.5){
    vec3 q = vTex * 8.0;
    h0 = vnoise(q) + 0.5 * vnoise(q * 2.7);
    vec3 grad = vec3(vnoise(q + vec3(0.2, 0.0, 0.0)) + 0.5 * vnoise(q * 2.7 + vec3(0.54, 0.0, 0.0)),
                     vnoise(q + vec3(0.0, 0.2, 0.0)) + 0.5 * vnoise(q * 2.7 + vec3(0.0, 0.54, 0.0)),
                     vnoise(q + vec3(0.0, 0.0, 0.2)) + 0.5 * vnoise(q * 2.7 + vec3(0.0, 0.0, 0.54))) - h0;
    grad -= nl * dot(grad, nl);
    s.n = normalize(s.n - grad * (top > 0.5 ? 1.5 : 1.9));
    float agg = smoothstep(0.66, 0.76, vnoise(vTex * 13.0 + 7.0)) * (1.0 - 0.7 * top);
    s.albedo = mix(s.albedo, mix(vec3(0.07, 0.05, 0.04), vec3(0.34, 0.25, 0.17), vnoise(vTex * 27.0)), agg * 0.45);
    s.albedo *= 0.74 + 0.42 * h0;
    s.albedo *= 1.0 - 0.7 * (1.0 - smoothstep(0.012, 0.04, abs(vnoise(vTex * 2.6 + 11.0) - 0.5)));
    s.albedo *= 1.0 - 0.4 * smoothstep(0.5, 0.75, vnoise(vTex * 1.7 + 5.0));
    s.albedo *= mix(1.0, (0.6 + 0.8 * vnoise(vTex * 2.2 + 2.0)) * (0.9 + 0.2 * vnoise(vTex * 7.1)), top);
    s.albedo = mix(s.albedo, vec3(0.2, 0.12, 0.062), top * smoothstep(0.52, 0.74, vnoise(vTex * 1.3 + 21.0)) * 0.7);
  }
  if (uKind > 1.5){
    float scr = smoothstep(0.62, 0.8, vnoise(vTex * vec3(30.0, 4.0, 9.0)));
    s.albedo = mix(s.albedo, vec3(0.32, 0.3, 0.28), scr * 0.45);
    s.albedo *= 0.7 + 0.6 * vnoise(vTex * 6.0 + 2.0);
  }
  float char_ = uChar * (uKind > 0.5 ? 0.45 : 0.3) * smoothstep(0.3, 0.66, vnoise(vLocal * 1.6 + vSeed * 9.0) + 0.3 * vnoise(vLocal * 5.0));
  s.albedo = mix(s.albedo, vec3(0.012, 0.01, 0.009), char_);
  s.rough = max(s.rough, uKind > 1.5 ? 0.5 : 0.92);
  s.metal *= uKind > 1.5 ? 0.5 : 0.0;
  if (!rebar) s.albedo = mix(s.albedo, vec3(0.27, 0.165, 0.085) * (0.55 + 0.9 * vnoise(vTex * 11.0)), (uKind > 1.5 ? 0.35 : 0.55) * smoothstep(0.46, 0.7, vnoise(vTex * 3.1 + 5.0) + 0.3 * vnoise(vTex * 9.0)));
  float sand = smoothstep(0.16, 0.0, vWorld.y + (vnoise(vWorld * 9.0) - 0.5) * 0.12) * smoothstep(4.6, 6.0, length(vWorld.xz));
  s.albedo = mix(s.albedo, vec3(0.3, 0.18, 0.09), sand * (uKind > 1.5 ? 0.35 : 0.85));
  float baked = uChar * smoothstep(6.3, 3.6, length(vWorld.xz));
  s.albedo = mix(s.albedo, vec3(0.022, 0.017, 0.013) * (0.5 + 1.2 * vnoise(vTex * 7.0 + 4.0)), baked * (uKind > 1.5 ? 0.65 : 0.4));
  float air = vAir * smoothstep(0.35, 1.2, vWorld.y), grit = vnoise(vTex * 5.0 + 1.7);
  airSoot(s, air, grit);
  s.n = normalize(qrot(vQuat, s.n));
  vec3 ng = qrot(vQuat, nl);
  if (dot(s.n, v) < -0.2) s.n = reflect(s.n, v);
  vec3 col = fxWorldLight(s, vWorld, v, fxSunShadow(vWorld, ng)) + airLight(s, v, air, grit);
  col += s.albedo * vec3(0.3, 0.16, 0.09) * (0.55 - 0.45 * s.n.y);
  if (uColPow > 0.01){
    float r = max(length(vWorld.xz), 1.0);
    vec3 L = normalize(vec3(-vWorld.x / r, 0.35, -vWorld.z / r));
    float ndl = max(dot(s.n, L), 0.0), rim = pow(1.0 - saturate(dot(s.n, v)), 4.0) * saturate(dot(s.n, L) + 0.3);
    col += uGain * vec3(0.3, 0.5, 1.0) * uColPow / (1.0 + r * r * 0.12) * (s.albedo * 0.13 * ndl + 0.035 * rim);
  }
  col += meltLight(s, vWorld);
  if (uKind < 0.5 && vHeat > 0.25){
    float net = 1.0 - smoothstep(0.012, 0.08, abs(vnoise(vLocal * 3.1 + vSeed * 13.0) - 0.5));
    float mass = smoothstep(0.52, 0.8, vnoise(vLocal * 1.7 + vSeed * 5.0));
    float own = 0.25 + 0.95 * smoothstep(0.2, 0.9, fract(vSeed * 5.77));
    col *= 1.0 - 0.45 * smoothstep(0.25, 0.7, vHeat) * (1.0 - mass);
    col += uGain * blackbodyColor(mix(1000.0, 1550.0, saturate(vHeat) * (0.5 + 0.5 * mass))) * smoothstep(0.25, 0.7, vHeat) * own * (0.02 + 1.5 * net * (0.3 + mass) + 0.3 * mass * mass) * 1.1;
  }
  if (rebar){
    col += uGain * blackbodyColor(1250.0) * smoothstep(0.85, 1.35, length(vLocal.xz * vec2(0.87, 1.22))) * vHeat * vHeat * 2.0;
  } else if (vHeat > 0.02){
    float ang = vSeed * TAU;
    vec2 hd = vec2(cos(ang), sin(ang));
    float edge = smoothstep(0.35, 0.75, dot(normalize(vLocal.xz + 1e-4), hd)) * max(side, smoothstep(0.55, 0.9, length(vLocal.xz)));
    float broken = smoothstep(0.4, 0.62, vnoise(vLocal * 3.3 + vSeed * 7.0)) * (0.55 + 0.9 * vnoise(vLocal * 11.0));
    float crack = 1.0 - smoothstep(0.004, 0.018, abs(vnoise(vLocal * 4.3 + 3.0 + (vnoise(vLocal * 13.0) - 0.5) * 0.12) - 0.5));
    float hot = max(edge * broken * 0.25, crack * edge);
    col += uGain * blackbodyColor(mix(1150.0, 1600.0, vHeat)) * hot * vHeat * vHeat * 1.1 * (uKind > 2.5 ? 1.0 : 0.3 + 0.7 * smoothstep(0.2, 0.7, fract(vSeed * 7.31)));
    if (uKind > 0.5 && uKind < 1.5) col += uGain * blackbodyColor(1200.0) * smoothstep(0.45, 0.85, -nl.y) * smoothstep(0.5, 0.72, vnoise(vLocal * 2.7 + vSeed * 3.0)) * vHeat * vHeat * vHeat * 1.3;
  }
  o = vec4(fxAtmos(calmBlue(col), uCamPos, vWorld), 1.0);
}`;
  const PINCH = `
#include <common>
#include <noisetex>
#include <scenedepth>
uniform vec3 uCentre;
uniform float uStrength, uPhase;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec4 cc = uViewProj * vec4(uCentre, 1.0);
  vec2 c = cc.xy / cc.w * 0.5 + 0.5;
  float asp = uViewport.x / uViewport.y;
  vec2 d = (uv - c) * vec2(asp, 1.0);
  float r = length(d);
  float wob = 0.35 + 1.3 * textureLod(uNoise, vec3(d / max(r, 1e-3) * 0.6, r * 2.0 + uPhase * 0.4), 0.0).b;
  vec2 off = d * uStrength * 0.5 * exp(-r * r / 0.022) * smoothstep(0.0, 0.05, r) * wob;
  o = vec4(off / vec2(asp, 1.0), 0.0, 0.0);
}`;
  const HAZE = `
#include <common>
#include <noisetex>
#include <scenedepth>
uniform float uColumn, uGround, uTime;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float scene = sceneDistance(uv);
  float a = max(dot(rd.xz, rd.xz), 1e-5);
  float tc = -dot(ro.xz, rd.xz) / a;
  float d = length(ro.xz + rd.xz * tc);
  float behind = smoothstep(-0.6, 0.6, scene - tc);
  float kc = uColumn * smoothstep(0.7, 1.4, d) * smoothstep(4.2, 2.0, d) * behind;
  float k = kc;
  float yc = ro.y + rd.y * tc;
  k += uGround * smoothstep(4.2, 1.6, d) * smoothstep(5.5, 0.8, yc) * smoothstep(-1.5, 0.5, yc) * behind;
  if (k <= 0.001){ o = vec4(0.0); return; }
  vec2 q = uv * vec2(uViewport.x / uViewport.y, 1.0) * 19.0;
  vec2 n = vec2(textureLod(uNoise, vec3(q.x, q.y - uTime * 2.5, 0.2), 0.0).b, textureLod(uNoise, vec3(q.x + 0.4, q.y - uTime * 2.8, 0.7), 0.0).b) - 0.5;
  n += 0.5 * (vec2(textureLod(uNoise, vec3(q.x * 2.3 + 0.2, q.y * 2.3 - uTime * 6.5, 0.45), 0.0).b, textureLod(uNoise, vec3(q.x * 2.3 + 0.7, q.y * 2.3 - uTime * 7.1, 0.9), 0.0).b) - 0.5);
  o = vec4(n * min(k, 1.0) * (0.0026 + 0.0006 * saturate(kc)) / (1.0 + max(scene - tc - 14.0, 0.0) * 0.06), 0.0, 0.0);
}`;

  const qmul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const qaxis = (ax, an) => { const s = Math.sin(an / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(an / 2)]; };
  const qnorm = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
  const qrot = (q, v) => {
    const t = v3.scale(v3.cross([q[0], q[1], q[2]], v3.add(v3.cross([q[0], q[1], q[2]], v), v3.scale(v, q[3]))), 2);
    return v3.add(v, t);
  };
  const qslerp = (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    const c = d < 0 ? [-b[0], -b[1], -b[2], -b[3]] : b;
    d = Math.abs(d);
    if (d > 0.999) return qnorm([lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t), lerp(a[3], c[3], t)]);
    const th = Math.acos(d), s = Math.sin(th), ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
    return [a[0] * ka + c[0] * kb, a[1] * ka + c[1] * kb, a[2] * ka + c[2] * kb, a[3] * ka + c[3] * kb];
  };
  const reachDown = (q, ext) => {
    const [x, y, z, w] = q;
    return Math.abs(2 * (x * y + w * z)) * ext[0] + Math.abs(1 - 2 * (x * x + z * z)) * ext[1] + Math.abs(2 * (y * z - w * x)) * ext[2];
  };
  const reachPts = (q, pts) => {
    const [x, y, z, w] = q, a = 2 * (x * y + w * z), b = 1 - 2 * (x * x + z * z), c = 2 * (y * z - w * x);
    let lo = 0;
    for (const p of pts) { const h = a * p[0] + b * p[1] + c * p[2]; if (h < lo) lo = h; }
    return -lo;
  };
  const restPose = (q, ext, tilt, heading) => {
    const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    let pick = 1, best = Infinity;
    for (let i = 0; i < 3; i++) {
      const up = Math.abs(qrot(q, axes[i])[1]);
      const score = ext[i] - 0.18 * up * Math.min(...ext);
      if (score < best) { best = score; pick = i; }
    }
    let a = qrot(q, axes[pick]);
    if (a[1] < 0) a = v3.scale(a, -1);
    const cr = v3.cross(a, [0, 1, 0]), l = Math.hypot(...cr);
    const align = l > 1e-4 ? qaxis(v3.scale(cr, 1 / l), Math.acos(Math.min(a[1], 1))) : [0, 0, 0, 1];
    return qnorm(qmul(qaxis([Math.cos(heading), 0, Math.sin(heading)], tilt), qmul(align, q)));
  };

  const lie = (x, z, yaw, half, y, R) => [[x - Math.cos(yaw) * half, y, z + Math.sin(yaw) * half], [x + Math.cos(yaw) * half, y, z - Math.sin(yaw) * half], R];
  const stand = (x, z, h, R) => [[x, 0, z], [x, h, z], R];
  const SOLIDS = [[[-8.1, 0, -2.4], [-8.1, 2.5, -2.4], 1.05], [[-10.6, 0, 1.3], [-10.6, 1.9, 1.3], 0.85], [[9.2, 1.2, -4.1], [6.4, 1.2, -5.1], 1.05],
    lie(-9.2, 8.6, 0.25, 3.1, 0.35, 0.5), lie(9.6, 9.4, -0.66, 3.1, 0.35, 0.5), lie(12.7, 7.1, -0.8, 0.9, 0.45, 0.6),
    lie(12.7, 7.1, -0.8, 1.25, 1.05, 0.62),
    lie(-12.9, 6.6, 0.55, 1.3, 0.65, 0.85), lie(-12.9, 6.6, 0.55, 1.3, 1.95, 0.85), stand(-9.8, 5.6, 1.4, 0.7), stand(12.6, 0.8, 0.9, 0.65),
    stand(-6.7, 4.4, 0.6, 0.6), stand(10.6, -1.9, 0.6, 0.55), stand(9.6, 1.6, 1.9, 1.2)];

  function throwClear(x, z, v, near, far, spread, k) {
    const T = Math.max(v[1] / 4.0, 0.35) * 0.85;
    const lx = x + v[0] * T, lz = z + v[2] * T, l = Math.hypot(lx, lz);
    const need = lz > 0 ? lerp(far, near, smoothstep(0, 0.6, lz / Math.max(l, 1e-3))) : far;
    if (l >= need) return v;
    const out = need + spread * (lz > 0 ? 1.35 * Math.sqrt(k) : k);
    let a = l > 0.2 ? Math.atan2(lz, lx) : Math.atan2(v[2], v[0]);
    if (Math.sin(a) > 0.35) a = (Math.cos(a) >= 0 ? 0 : Math.PI) + (k - 0.6) * 0.7;
    return [(Math.cos(a) * out - x) / T, v[1], (Math.sin(a) * out - z) / T];
  }

  const lob = (v) => (v < 7.5 ? v : 7.5 + 4.2 * (1 - Math.exp(-(v - 7.5) / 7)));

  function makeRocks() {
    const rnd = FX.rng(911);
    const list = [];
    const randomQ = () => qaxis(v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), rnd() * TAU);
    const spinVec = (k) => v3.scale(v3.norm([rnd() - 0.5, (rnd() - 0.5) * 0.6, rnd() - 0.5]), k);
    for (let i = 0; i < 30; i++) {
      const a = rnd() * TAU, r = 4.6 + rnd() * rnd() * 5.0, size = 0.05 + rnd() * rnd() * 0.15;
      list.push({ kind: 0, shape: i % 4, a, r0: r, r1: 0.3 + rnd(), r2: rnd(), p: [Math.cos(a) * r, size * 0.55, Math.sin(a) * r], v: [0, 0, 0],
        q: randomQ(), w: [0, 0, 0], size, heat: 0, bob: rnd() * 6 });
    }
    for (let i = 30; i < 46; i++) {
      const j = JET[Math.floor(rnd() * 5)];
      const az = rnd() < 0.7 ? j[0] + (rnd() - 0.5) * j[1] * 2.4 : rnd() * TAU;
      const late = i >= 40, sp = (4.0 + rnd() * 5.5) * (late ? 0.75 : 1), el = late ? 0.45 + rnd() * 0.45 : 0.6 + rnd() * 0.7;
      list.push({ kind: 1, shape: i % 4, p: [Math.cos(az) * 1.6, 0.3, Math.sin(az) * 1.6], v: [Math.cos(az) * Math.cos(el) * sp * 1.25, Math.sin(el) * sp * 1.15, Math.sin(az) * Math.cos(el) * sp * 1.25],
        q: randomQ(), w: spinVec(4 + rnd() * 10), size: 0.08 + rnd() * rnd() * 0.16, heat: 0.7 + rnd() * 0.3,
        start: T_IMPACT + (late ? 0.6 + rnd() * 2.4 : rnd() * 0.08), smoke: i < 36 ? 14 + (i - 30) : undefined });
    }
    const taken = [];
    const azimuth = (jet) => {
      let a = 0;
      for (let k = 0; k < 30; k++) {
        a = jet[0] + (rnd() - 0.5) * jet[1] * 3.0 + (k > 6 ? (rnd() - 0.5) * 3.0 : 0);
        if (taken.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 0.37)) break;
      }
      taken.push(a);
      return a;
    };
    const DECK = [[0, 1.05, 0], [1, 0.9, 4], [2, 0.8, 2], [3, 0.6, 5], [0, 0.55, 1], [4, 0.52, 3], [2, 0.68, 0], [1, 0.46, 1],
      [3, 0.42, 5], [0, 0.58, 3], [2, 0.36, 1], [4, 0.44, 0], [1, 0.34, 5], [0, 0.3, 1]];
    DECK.forEach(([jet, size0, shape], i) => {
      let size = size0;
      const a = i < 8 ? azimuth(JET[jet]) : JET[jet][0] + (rnd() - 0.5) * JET[jet][1] * 2.4;
      const el = 0.68 + rnd() * 0.5, sp = (8.4 + rnd() * 5.2) * (0.75 + 0.3 * JET[jet][2]), r0 = 1.0 + rnd() * 2.3;
      if (shape !== 2 && shape !== 3) size *= 0.72;
      list.push({ kind: 2, shape, p: [Math.cos(a) * r0, 0.45, Math.sin(a) * r0], v: [Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp, Math.sin(a) * Math.cos(el) * sp],
        q: qmul(qaxis([0, 1, 0], rnd() * TAU), qaxis([1, 0, 0], (rnd() - 0.5) * 0.6)), w: spinVec(2.0 + rnd() * 5.5), size, heat: 0.75 + rnd() * 0.25,
        start: T_IMPACT + 0.004 + (i % 5) * 0.028 + rnd() * 0.02, smoke: i });
    });
    { const d = list.find((q) => q.kind === 2); d.v = [d.v[0] * 1.08, d.v[1] * 0.72, d.v[2] * 1.08]; }
    for (let i = 0; i < 6; i++) {
      const [a0, half] = JET[[0, 2, 1, 0, 3, 2][i]];
      const a = a0 + (rnd() - 0.5) * half * 2.0;
      const el = 0.9 + rnd() * 0.4, sp = 7.0 + rnd() * 3.0, r0 = 2.0 + rnd() * 0.8;
      list.push({ kind: 2, shape: [1, 0, 1, 5, 4, 1][i], p: [Math.cos(a) * r0, 0.3, Math.sin(a) * r0], v: [Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp, Math.sin(a) * Math.cos(el) * sp],
        q: randomQ(), w: spinVec(2 + rnd() * 5), size: 0.16 + rnd() * 0.22, heat: 1, start: T_ESC + rnd() * 0.07, smoke: 20 + i });
    }
    for (let i = 0; i < 10; i++) {
      const j = JET[i % 5];
      const a = j[0] + (rnd() - 0.5) * 1.6, el = 0.2 + rnd() * 0.5, sp = 7.5 + rnd() * 7.5, r0 = 0.4 + rnd() * 1.0;
      list.push({ kind: 3, shape: i % 3 === 2 ? 1 : 0, p: [Math.cos(a) * r0, 0.7 + rnd() * 1.0, Math.sin(a) * r0], v: [Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp, Math.sin(a) * Math.cos(el) * sp],
        q: randomQ(), w: spinVec(3 + rnd() * 7), size: 0.26 + rnd() * rnd() * 0.32, heat: 0.7, start: T_IMPACT - 0.022 + rnd() * 0.012 });
    }
    list.filter((d) => d.kind === 2 && d.size > 0.34).forEach((d) => {
      for (let k = 0; k < 3; k++) {
        list.push({ kind: 0, chip: d, hidden: true, shape: (k + list.length) % 4, p: [0, 0, 0], v: [0, 0, 0], q: randomQ(), w: spinVec(6 + rnd() * 8),
          size: 0.035 + rnd() * 0.05, heat: 0, r1: rnd(), r2: rnd(), r3: rnd() });
      }
    });
    const BURSTS = [0.42, 0.7, 0.98, 1.31, 1.62, 1.86, 2.02, 2.31, 2.64, 2.95, 3.22];
    for (let i = 0; i < 80; i++) {
      const b = i % BURSTS.length, j = JET[(b * 3 + (i % 2)) % 5];
      let az = j[0] + (rnd() - 0.5) * j[1] * 2.2 + (rnd() < 0.2 ? (rnd() - 0.5) * 2.4 : 0);
      if (b > 8 && Math.sin(az) > 0.1) az = -az;
      const sp = 5.0 + rnd() * rnd() * 8.0, el = 0.7 + rnd() * 0.65, r0 = 0.8 + rnd() * 1.6;
      list.push({ kind: 1, shape: i % 4, p: [Math.cos(az) * r0, 0.15, Math.sin(az) * r0], v: throwClear(Math.cos(az) * r0, Math.sin(az) * r0, [Math.cos(az) * Math.cos(el) * sp, Math.sin(el) * sp, Math.sin(az) * Math.cos(el) * sp], 5.6, 4.8, 3.6, ((i * 0.618034) % 1) ** 2),
        q: randomQ(), w: spinVec(5 + rnd() * 12), size: 0.06 + rnd() * rnd() * rnd() * 0.36, heat: 0.45 + rnd() * 0.45,
        start: T_IMPACT + BURSTS[b] + rnd() * 0.14 });
    }
    for (let i = 0; i < 56; i++) {
      const j = JET[(i * 2) % 5];
      const az = j[0] + (rnd() - 0.5) * j[1] * 2.8 + (rnd() < 0.25 ? (rnd() - 0.5) * 2.8 : 0);
      const sp = 6.0 + rnd() * rnd() * 7.5, el = 0.75 + rnd() * 0.6, r0 = 0.6 + rnd() * 1.6;
      list.push({ kind: 1, shape: i % 4, p: [Math.cos(az) * r0, 0.2, Math.sin(az) * r0], v: throwClear(Math.cos(az) * r0, Math.sin(az) * r0, [Math.cos(az) * Math.cos(el) * sp, Math.sin(el) * sp, Math.sin(az) * Math.cos(el) * sp], 5.6, 4.8, 3.6, ((i * 0.381966) % 1) ** 2),
        q: randomQ(), w: spinVec(4 + rnd() * 10), size: 0.07 + rnd() * rnd() * 0.34, heat: 0.6 + rnd() * 0.4,
        start: T_ESC - 0.04 + rnd() * rnd() * 0.3 });
    }
    FRAGS.forEach((f, i) => {
      const [x, , z] = f.center, r = Math.hypot(x, z), a = Math.atan2(z, x), u = Math.min(r / 4.1, 1), w = jetWeight((a + TAU) % TAU);
      let vv = lerp(16.0, 5.0, u) * (0.45 + 1.0 * rnd());
      let vh = lerp(2.0, 6.0, u) * (0.5 + 1.0 * rnd()) * (0.75 + 0.6 * w), az = a + (rnd() - 0.5) * 0.8;
      let spin = lerp(13.0, 5.0, u) * (0.4 + 1.2 * rnd());
      const way = rnd();
      if (r >= 1.15 && way < 0.42){ vh = (7.0 + 7.0 * rnd()) * (0.85 + 0.3 * w); vv = 3.5 + 5.5 * rnd(); }
      else if (r >= 1.15 && way < 0.6){ vh = -(0.3 + 1.6 * rnd()); vv = 1.2 + 4.0 * rnd(); }
      else if (r >= 2.4){ vh = 0.6 + 4.0 * rnd(); vv = 1.8 + 4.6 * rnd() * rnd(); spin *= 0.7; }
      if (vh > 0 && Math.sin(az) > 0.3 && rnd() < 0.65) az = (Math.cos(az) >= 0 ? 0 : Math.PI) + (rnd() - 0.6) * 0.5;
      if (vh > 0) vh *= 1 - 0.3 * Math.max(0, Math.sin(az));
      vv = Math.min(vv, 9.5 + 1.5 * u);
      const axis = v3.norm([rnd() - 0.5, (rnd() - 0.5) * 0.4, rnd() - 0.5]);
      const start = T_IMPACT - 0.008 + 0.003 * r + rnd() * 0.012 + (r > 2.6 ? rnd() * rnd() * 0.028 : 0);
      let v = [Math.cos(az) * vh + (rnd() - 0.5) * 1.6, vv, Math.sin(az) * vh + (rnd() - 0.5) * 1.6];
      if (vh > 0 && !(r < 1.15 && !f.curb)) v = throwClear(x, z, v, f.curb ? 6.0 : 5.6, 4.9, 3.4, rnd() ** 2);
      if (i === 46) v[0] -= 1.5;
      if (i === 49) v[0] -= 1.5;
      if (i === 72) v[1] *= 0.82;
      let until = f.curb ? 1e9 : r < 1.15 ? start + 0.02 + 0.05 * rnd() : r < 2.1 && way >= 0.6 ? start + 0.04 + 0.12 * rnd()
        : f.radius > 0.34 && f.radius < 0.62 && vh > 0 && FX.rng(i * 7177 + 5)() < 0.18 ? start + 0.02 + 0.07 * FX.rng(i * 33 + 1)() : 1e9;
      if (i === 17) until = start + 0.06;
      if (i === 107) until = start + 0.06;
      list.push({ kind: 4, shape: i, p: f.center.slice(), v,
        q: [0, 0, 0, 1], w: v3.scale(axis, spin), size: 1, rad: f.radius, heat: lerp(1.0, 0.55, u),
        start, until,
        jolt: { up: (rnd() - 0.2) * 0.75 * u, q: qaxis(v3.norm([rnd() - 0.5, (rnd() - 0.5) * 0.3, rnd() - 0.5]), (rnd() - 0.5) * 1.3 * u) } });
    });
    for (let i = 0; i < 200; i++) {
      const a = rnd() * TAU, r = 0.3 + 3.8 * Math.sqrt(rnd());
      const j = JET[i % 5];
      let az = rnd() < 0.35 ? j[0] + (rnd() - 0.5) * j[1] * 2.0 : a + (rnd() - 0.5) * 1.2;
      if (Math.sin(az) > 0.3 && rnd() < 0.5) az = (Math.cos(az) >= 0 ? 0 : Math.PI) + (rnd() - 0.6) * 0.6;
      const fast = rnd() < 0.3;
      const sp = fast ? 8.0 + 9.0 * rnd() : 2.0 + 7.0 * rnd() * rnd(), el = fast ? 0.25 + 0.75 * rnd() : 0.35 + 1.0 * rnd();
      const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r;
      const v = throwClear(x0, z0, [Math.cos(az) * Math.cos(el) * sp, lob(Math.sin(el) * sp), Math.sin(az) * Math.cos(el) * sp], 5.6, 4.8, 4.2, rnd() ** 2);
      list.push({ kind: 5, shape: i % 4, p: [x0, 0.14 + 0.2 * rnd(), z0],
        v,
        q: randomQ(), w: spinVec(6 + rnd() * 14), size: 0.035 + rnd() * rnd() * rnd() * 0.19, heat: r < 1.8 ? 0.55 + 0.3 * rnd() : 0.15 + 0.2 * rnd(),
        start: T_IMPACT - 0.004 + 0.011 * r + rnd() * 0.05 });
    }
    const fz = FX.rng(3191);
    for (let i = 0; i < 150; i++) {
      const j = JET[i % 7 < 3 ? 0 : i % 7 < 5 ? 1 : 2];
      const az = j[0] + (fz() - 0.5) * j[1] * 1.9 + (fz() < 0.12 ? (fz() - 0.5) * 1.6 : 0);
      const sp = 9.0 + 21.0 * fz() * fz(), el = 0.18 + 0.95 * fz(), r0 = 0.4 + 2.2 * fz();
      const x0 = Math.cos(az) * r0, z0 = Math.sin(az) * r0;
      list.push({ kind: 5, shape: i % 4, p: [x0, 0.2 + 0.3 * fz(), z0],
        v: throwClear(x0, z0, [Math.cos(az) * Math.cos(el) * sp, lob(Math.sin(el) * sp), Math.sin(az) * Math.cos(el) * sp], 5.6, 4.8, 4.2, fz() ** 2),
        q: qnorm([fz() - 0.5, fz() - 0.5, fz() - 0.5, fz() - 0.5]), w: v3.scale(v3.norm([fz() - 0.5, fz() - 0.5, fz() - 0.5]), 9 + fz() * 16),
        size: 0.028 + fz() * fz() * 0.085, heat: 0.3 + 0.5 * fz(), start: T_IMPACT - 0.004 + fz() * 0.05 });
    }
    for (const d of list) {
      if (!((d.kind === 2 && (d.shape === 2 || d.shape === 3)) || (d.kind === 3 && d.shape === 1))) continue;
      const m = Math.hypot(d.w[0], d.w[1], d.w[2]) * (d.w[1] < 0 ? -1 : 1);
      d.w = [0.1 * m, m, 0.1 * m];
      d.q = qmul(qaxis([0, 1, 0], Math.atan2(d.w[0], d.w[2]) + d.v[0]), qaxis([1, 0, 0], d.v[2] * 0.3));
    }
    list.filter((q) => q.kind === 2)[9].size *= 0.68;
    return list;
  }

  const soup = () => {
    const positions = [], normals = [];
    const tri = (a, b, c, len = 1) => {
      const n = v3.norm(v3.cross(v3.sub(b, a), v3.sub(c, a)));
      for (const p of [a, b, c]) { positions.push(...p); normals.push(n[0] * len, n[1] * len, n[2] * len); }
    };
    const quad = (a, b, c, d, len) => { tri(a, b, c, len); tri(a, c, d, len); };
    const smooth = (tris) => {
      const acc = new Map(), id = (p) => p[0].toFixed(4) + ',' + p[1].toFixed(4) + ',' + p[2].toFixed(4);
      for (const [a, b, c] of tris) {
        const n = v3.cross(v3.sub(b, a), v3.sub(c, a));
        for (const p of [a, b, c]) acc.set(id(p), v3.add(acc.get(id(p)) || [0, 0, 0], n));
      }
      for (const t of tris) for (const p of t) { positions.push(...p); normals.push(...v3.norm(acc.get(id(p)))); }
    };
    const rod = (a, b, r, sides = 6, len = 3) => {
      const ax = v3.norm(v3.sub(b, a));
      const u = v3.norm(v3.cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = v3.cross(ax, u);
      const off = (k) => v3.add(v3.scale(u, Math.cos((k * TAU) / sides) * r), v3.scale(w, Math.sin((k * TAU) / sides) * r));
      for (let k = 0; k < sides; k++) quad(v3.add(a, off(k)), v3.add(a, off(k + 1)), v3.add(b, off(k + 1)), v3.add(b, off(k)), len);
      for (let k = 1; k < sides - 1; k++) { tri(v3.add(b, off(0)), v3.add(b, off(k)), v3.add(b, off(k + 1)), len); tri(v3.add(a, off(0)), v3.add(a, off(k + 1)), v3.add(a, off(k)), len); }
    };
    const done = () => {
      const indices = new Uint32Array(positions.length / 3);
      for (let i = 0; i < indices.length; i++) indices[i] = i;
      const ext = [0, 0, 0];
      for (let i = 0; i < positions.length; i++) ext[i % 3] = Math.max(ext[i % 3], Math.abs(positions[i]));
      const uniq = new Map();
      for (let i = 0; i < positions.length; i += 3) uniq.set(positions[i].toFixed(3) + ',' + positions[i + 1].toFixed(3) + ',' + positions[i + 2].toFixed(3), [positions[i], positions[i + 1], positions[i + 2]]);
      return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices, ext, pts: [...uniq.values()] };
    };
    return { tri, quad, smooth, rod, done };
  };
  function plateGeometry(seed, rx, rz, thick, bar) {
    const rnd = FX.rng(seed * 7001), g = soup();
    const n = 8 + Math.floor(rnd() * 3);
    const top = [], bot = [], inner = [];
    const bend = (rnd() - 0.5) * 0.2;
    for (let i = 0; i < n; i++) {
      const a = ((i + (rnd() - 0.5) * 0.8) / n) * TAU;
      const r = i === 3 || i === 6 ? 0.34 + rnd() * 0.2 : 0.55 + rnd() * 0.62 + (rnd() < 0.2 ? 0.25 : 0);
      const x = Math.cos(a) * r * rx, z = Math.sin(a) * r * rz;
      const y = (rnd() - 0.5) * 0.06 + x * x * bend;
      top.push([x, y + thick * 0.45 + rnd() * 0.04, z]);
      const kb = 0.72 + rnd() * 0.3;
      bot.push([x * kb, y - thick * (0.45 + rnd() * 0.5), z * kb]);
      const ki = 0.4 + rnd() * 0.3;
      inner.push([x * ki, y * ki + thick * 0.45 + rnd() * 0.08, z * ki]);
    }
    const cT = [0, thick * 0.6, 0], cB = [0, -thick * 0.8, 0], face = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      face.push([cT, inner[j], inner[i]], [inner[i], inner[j], top[j]], [inner[i], top[j], top[i]]);
      g.quad(top[i], top[j], bot[j], bot[i]);
      g.tri(cB, bot[i], bot[j]);
    }
    g.smooth(face);
    if (bar) {
      const a = bot[2], out = v3.norm([a[0], 0, a[2]]);
      const elbow = v3.add(a, [out[0] * 0.28, 0.06, out[2] * 0.28]);
      g.rod(v3.scale(a, 0.7), elbow, 0.045, 5);
      g.rod(elbow, v3.add(elbow, [out[0] * 0.08 + 0.1, 0.24, out[2] * 0.08 - 0.06]), 0.04, 5);
    }
    return g.done();
  }
  function chunkGeometry(seed, sx, sy, sz, wedge) {
    const rnd = FX.rng(seed * 331), g = soup();
    const N = 4;
    const grid = new Map();
    const taper = [0.25 + 0.3 * rnd(), 0.15 + 0.3 * rnd()], shear = [(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6];
    const vert = (i, j, k) => {
      const key = i * 100 + j * 10 + k;
      if (!grid.has(key)) {
        let x = (i / N) * 2 - 1, y = (j / N) * 2 - 1, z = (k / N) * 2 - 1;
        const round = 1 - 0.14 * (Math.abs(x * y) + Math.abs(y * z) + Math.abs(x * z));
        x *= round; y *= round; z *= round;
        x += (rnd() - 0.5) * 0.4; y += (rnd() - 0.5) * 0.4; z += (rnd() - 0.5) * 0.4;
        const bite = rnd() < 0.16 ? 0.62 + 0.16 * rnd() : 1;
        x *= bite; y *= bite; z *= bite;
        const narrow = Math.max(0, Math.min(1, (x + 1) / 2));
        y *= 1 - taper[0] * narrow; z *= 1 - taper[1] * narrow;
        x += shear[0] * y; z += shear[1] * y;
        if (wedge) y *= 0.25 + 0.75 * Math.max(0, Math.min(1, (x + 1) / 2));
        grid.set(key, [x * sx, y * sy, z * sz]);
      }
      return grid.get(key);
    };
    for (let a = 0; a < N; a++) {
      for (let b = 0; b < N; b++) {
        g.quad(vert(0, a, b), vert(0, a, b + 1), vert(0, a + 1, b + 1), vert(0, a + 1, b));
        g.quad(vert(N, a, b), vert(N, a + 1, b), vert(N, a + 1, b + 1), vert(N, a, b + 1));
        g.quad(vert(a, 0, b), vert(a + 1, 0, b), vert(a + 1, 0, b + 1), vert(a, 0, b + 1));
        g.quad(vert(a, N, b), vert(a, N, b + 1), vert(a + 1, N, b + 1), vert(a + 1, N, b));
        g.quad(vert(a, b, 0), vert(a, b + 1, 0), vert(a + 1, b + 1, 0), vert(a + 1, b, 0));
        g.quad(vert(a, b, N), vert(a + 1, b, N), vert(a + 1, b + 1, N), vert(a, b + 1, N));
      }
    }
    return g.done();
  }
  function girderGeometry(seed) {
    const rnd = FX.rng(seed * 57), g = soup();
    const prism = (y0, y1, z0, z1) => {
      const xs = [-1.25, -0.45, 0.4, 1.2];
      const bend = [0.0, 0.0, 0.03, 0.14];
      const ring = xs.map((x, i) => {
        const jx = i === 0 || i === 3 ? () => (rnd() - 0.5) * 0.22 : () => 0;
        return [[x + jx(), y0 + bend[i], z0], [x + jx(), y1 + bend[i], z0], [x + jx(), y1 + bend[i], z1], [x + jx(), y0 + bend[i], z1]];
      });
      for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) g.quad(ring[i][k], ring[i][(k + 1) % 4], ring[i + 1][(k + 1) % 4], ring[i + 1][k]);
      g.quad(ring[0][0], ring[0][3], ring[0][2], ring[0][1]);
      g.quad(ring[3][0], ring[3][1], ring[3][2], ring[3][3]);
    };
    prism(-0.02 - 0.14, -0.14 + 0.02, -0.17, 0.17);
    prism(0.14 - 0.02, 0.14 + 0.02, -0.17, 0.17);
    prism(-0.14, 0.14, -0.022, 0.022);
    return g.done();
  }
  function pipeGeometry(seed) {
    const rnd = FX.rng(seed * 83), g = soup(), N = 12;
    const ring = (x) => Array.from({ length: N }, () => x + (rnd() - 0.5) * 0.26);
    const xs = [ring(-1.05), ring(0.08), ring(1.05)];
    const flat = [0.46, 0.86, 0.4], lift = [-0.02, 0.17, -0.06];
    const P = (s, k, r) => {
      const a = (k / N) * TAU;
      return [xs[s][k], Math.cos(a) * r * flat[s] + lift[s], Math.sin(a) * r * (1.3 - 0.3 * flat[s])];
    };
    for (let k = 0; k < N; k++) {
      const j = (k + 1) % N;
      for (let s = 0; s < 2; s++) {
        g.quad(P(s, k, 0.3), P(s, j, 0.3), P(s + 1, j, 0.3), P(s + 1, k, 0.3));
        g.quad(P(s, k, 0.23), P(s + 1, k, 0.23), P(s + 1, j, 0.23), P(s, j, 0.23));
      }
      g.quad(P(0, k, 0.23), P(0, j, 0.23), P(0, j, 0.3), P(0, k, 0.3));
      g.quad(P(2, k, 0.3), P(2, j, 0.3), P(2, j, 0.23), P(2, k, 0.23));
    }
    const out = g.done();
    out.ext[1] = Math.min(out.ext[1], out.ext[2] * 0.9);
    return out;
  }
  function panelGeometry(seed) {
    const rnd = FX.rng(seed * 149), g = soup();
    const N = 7, thick = 0.09, top = [], bot = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + (rnd() - 0.5) * 0.55, R = 0.52 + 0.3 * rnd() + (i % 3 === 0 ? 0.14 : 0);
      const x = Math.cos(a) * R, z = Math.sin(a) * R * 0.85;
      const y = (rnd() - 0.45) * 0.36 + 0.24 * x * z;
      top.push([x, y + thick / 2, z]);
      bot.push([x, y - thick / 2, z]);
    }
    const ct = [0.07, 0.1 + thick / 2, -0.04], cb = [0.07, 0.1 - thick / 2, -0.04];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      g.tri(ct, top[j], top[i]);
      g.tri(cb, bot[i], bot[j]);
      g.quad(top[i], top[j], bot[j], bot[i]);
    }
    g.rod([-0.52, 0.14, -0.2], [0.55, 0.06, -0.3], 0.065, 5, 1);
    g.rod([-0.36, 0.05, 0.22], [0.28, 0.17, 0.36], 0.055, 5, 1);
    return g.done();
  }
  function strutGeometry() {
    const g = soup();
    g.rod([-0.86, 0.0, -0.42], [0.8, 0.02, -0.4], 0.075, 6, 1);
    g.rod([-0.84, -0.02, 0.4], [0.62, 0.0, 0.42], 0.075, 6, 1);
    g.rod([0.62, 0.0, 0.42], [0.86, 0.14, 0.38], 0.06, 5, 1);
    for (const x of [-0.82, -0.12, 0.58]) g.rod([x, 0.0, -0.46], [x + 0.03, 0.0, 0.46], 0.06, 5, 1);
    g.rod([-0.82, 0.0, -0.4], [-0.12, 0.0, 0.4], 0.04, 4, 1);
    g.rod([-0.12, 0.0, -0.4], [0.58, 0.0, 0.4], 0.04, 4, 1);
    const a = [-0.86, 0.035, -0.4], b = [-0.42, 0.035, -0.4], c = [-0.52, 0.035, 0.02], d = [-0.84, 0.035, 0.14];
    const low = (p) => [p[0], p[1] - 0.07, p[2]];
    g.quad(a, d, c, b);
    g.quad(low(a), low(b), low(c), low(d));
    return g.done();
  }
  const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  function deckFragments() {
    const rnd = FX.rng(4242), APO = 4.1, S = APO * (Math.SQRT2 - 1);
    const octD = (x, z) => Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * Math.SQRT1_2) - APO;
    const OCT = [[APO, -S], [APO, S], [S, APO], [-S, APO], [-APO, S], [-APO, -S], [-S, -APO], [S, -APO]];
    const clip = (poly, nx, nz, c) => {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const da = nx * a[0] + nz * a[1] - c, db = nx * b[0] + nz * b[1] - c;
        if (da <= 1e-9) out.push(a);
        if ((da < -1e-9 && db > 1e-9) || (da > 1e-9 && db < -1e-9)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      return out;
    };
    const seeds = [[0.14, -0.09]];
    for (let k = 0; k < 30000 && seeds.length < 96; k++) {
      const x = (rnd() * 2 - 1) * APO, z = (rnd() * 2 - 1) * APO;
      if (octD(x, z) > -0.16) continue;
      const dmin = (0.3 + 0.13 * Math.hypot(x, z)) * (0.55 + 1.0 * rnd() * rnd() + 0.25 * rnd());
      if (seeds.every(([a, b]) => Math.hypot(x - a, z - b) > dmin)) seeds.push([x, z]);
    }
    const key = (p) => Math.round(p[0] * 400) + '_' + Math.round(p[1] * 400);
    const onRim = (x, z) => Math.abs(octD(x, z)) < 2e-3;
    const vert = (p) => {
      if (onRim(p[0], p[1])) return { top: p, mid: p };
      const r = FX.rng(hashStr('v' + key(p))), an = r() * TAU, d = r() * 0.05, e = (r() - 0.5) * 0.12;
      const top = [p[0] + Math.cos(an) * d, p[1] + Math.sin(an) * d];
      return { top, mid: [top[0] + Math.cos(an) * e, top[1] + Math.sin(an) * e] };
    };
    const edge = (a, b) => {
      const rim = onRim(a[0], a[1]) && onRim(b[0], b[1]) && onRim((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      const flip = key(a) > key(b), p0 = flip ? b : a, p1 = flip ? a : b;
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1e-6, n = Math.max(1, Math.round(len / 0.17));
      const px = -(p1[1] - p0[1]) / len, pz = (p1[0] - p0[0]) / len, r = FX.rng(hashStr(key(p0) + '|' + key(p1)));
      const pts = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = lerp(p0[0], p1[0], t), z = lerp(p0[1], p1[1], t);
        const o = (r() - 0.5) * 0.11 + (r() < 0.12 ? (r() - 0.5) * 0.2 : 0), m = (r() - 0.5) * 0.19, ym = (r() - 0.5) * 0.14;
        if (k === 0 || k === n) { const v = vert(k === 0 ? p0 : p1); pts.push({ top: v.top, mid: v.mid, ym: 0 }); continue; }
        if (rim) pts.push({ top: [x, z], mid: [x, z], ym: 0 });
        else pts.push({ top: [x + px * o, z + pz * o], mid: [x + px * (o + m), z + pz * (o + m)], ym });
      }
      if (flip) pts.reverse();
      return { pts: pts.slice(0, -1), rim };
    };
    const frags = [];
    seeds.forEach((p, i) => {
      let poly = OCT;
      seeds.forEach((q, j) => {
        if (j === i) return;
        const dx = q[0] - p[0], dz = q[1] - p[1];
        poly = clip(poly, dx, dz, (dx * (p[0] + q[0]) + dz * (p[1] + q[1])) / 2);
      });
      poly = poly.filter((v, k) => Math.hypot(v[0] - poly[(k + 1) % poly.length][0], v[1] - poly[(k + 1) % poly.length][1]) > 1e-4);
      if (poly.length < 3) return;
      let area = 0, cx = 0, cz = 0;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length], w = a[0] * b[1] - b[0] * a[1];
        area += w; cx += (a[0] + b[0]) * w; cz += (a[1] + b[1]) * w;
      }
      if (area < 0.05) return;
      cx /= 3 * area; cz /= 3 * area;
      const g = soup(), ring = [];
      for (let k = 0; k < poly.length; k++) {
        const e = edge(poly[k], poly[(k + 1) % poly.length]);
        e.pts.forEach((q) => ring.push({ ...q, rim: e.rim }));
      }
      const tk = 0.45 + 0.75 * rnd() * rnd() + 0.15 * rnd(), wx = (rnd() - 0.5) * 0.36, wz = (rnd() - 0.5) * 0.36;
      const inward = (x, z) => smoothstep(0.0, 0.6, -octD(x + cx, z + cz));
      const topY = (x, z) => lerp(0.17, 0.17 * (0.55 + 0.45 * Math.min(tk, 1.15)) + wx * x + wz * z, inward(x, z));
      const botY = (x, z) => lerp(-0.17, Math.min(-0.17 * tk + 0.35 * (wx * x + wz * z), topY(x, z) - 0.07), inward(x, z));
      const at = (q, k) => [lerp(q.top[0], q.mid[0], k) - cx, lerp(q.top[1], q.mid[1], k) - cz];
      const T = (q) => { const [x, z] = at(q, 0); return [x, topY(x, z), z]; }, B = (q) => { const [x, z] = at(q, 0); return [x, botY(x, z) - q.yb, z]; };
      const M1 = (q) => { const [x, z] = at(q, 1.0); return [x, lerp(botY(x, z), topY(x, z), 0.68) + q.ym * 0.6, z]; };
      const M2 = (q) => { const [x, z] = at(q, -0.8); return [x, lerp(botY(x, z), topY(x, z), 0.3) - q.ym * 0.7, z]; };
      ring.forEach((q) => {
        const t = 0.35 + 0.3 * rnd();
        q.yb = rnd() * 0.05;
        const x = (q.top[0] - cx) * t, z = (q.top[1] - cz) * t;
        q.it = [x, topY(x, z) + (rnd() - 0.5) * 0.08, z];
        q.ib = [x, botY(x, z) - 0.02 - rnd() * 0.08, z];
      });
      const ct = [0, topY(0, 0) + (rnd() - 0.5) * 0.09, 0], cb = [0, botY(0, 0) - rnd() * 0.07, 0], face = [];
      for (let k = 0; k < ring.length; k++) {
        const a = ring[k], b = ring[(k + 1) % ring.length], len = a.rim ? 1 : 1.5;
        face.push([ct, b.it, a.it], [a.it, b.it, T(b)], [a.it, T(b), T(a)]);
        g.tri(cb, a.ib, b.ib, 1.5);
        g.tri(a.ib, B(a), B(b), 1.5);
        g.tri(a.ib, B(b), b.ib, 1.5);
        if (a.rim) {
          g.quad(T(a), T(b), B(b), B(a), len);
        } else {
          g.quad(T(a), T(b), M1(b), M1(a), len);
          g.quad(M1(a), M1(b), M2(b), M2(a), len);
          g.quad(M2(a), M2(b), B(b), B(a), len);
        }
        if (!a.rim && rnd() < 0.05) {
          const s = M1(a), out = v3.norm([s[0], 0, s[2]]), l = 0.16 + 0.3 * rnd();
          const e1 = [s[0] + out[0] * l * 0.6, s[1] + (rnd() - 0.5) * 0.14, s[2] + out[2] * l * 0.6];
          g.rod([s[0] - out[0] * 0.1, s[1], s[2] - out[2] * 0.1], e1, 0.022, 4);
          g.rod(e1, [e1[0] + out[0] * l * 0.3, e1[1] + (rnd() - 0.3) * 0.28, e1[2] + out[2] * l * 0.3], 0.02, 4);
        }
      }
      g.smooth(face);
      const geo = g.done();
      frags.push({ center: [cx, 0.17, cz], geo, radius: Math.sqrt(area / 2 / Math.PI), wedge: [tk, wx, wz] });
    });
    for (let k = 0; k < 8; k++) {
      const th = (k * Math.PI) / 4, nx = Math.cos(th), nz = Math.sin(th), tx = -nz, tz = nx;
      const half = S;
      let s0 = -half;
      while (s0 < half - 0.05) {
        let s1 = s0 + 0.24 + 0.5 * rnd() * rnd() + 0.12 * rnd();
        if (s1 > half - 0.22) s1 = half;
        const r0 = APO - 0.23, r1 = APO - 0.004;
        const at = (rad, s, y) => [nx * rad + tx * s, y, nz * rad + tz * s];
        const mid = (s0 + s1) / 2;
        const c = at((r0 + r1) / 2, mid, 0.4);
        const rel = (p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
        const miter = (rad, s) => (Math.abs(s) > half - 1e-6 ? Math.sign(s) * rad * (Math.SQRT2 - 1) : s);
        const corner = (s) => Math.abs(s) > half - 1e-6;
        const secs = [s0, lerp(s0, s1, 0.3 + 0.15 * rnd()), lerp(s0, s1, 0.62 + 0.15 * rnd()), s1].map((sv, k) => {
          const end = k === 0 || k === 3, bite = end && !corner(sv);
          return [[r0, 0.47], [r1, 0.47], [r1, 0.33], [r0, 0.33]].map(([rad, y]) => {
            const along = (end ? miter(rad, sv) : sv) + (bite ? (rnd() - 0.5) * 0.3 : 0);
            const jr = corner(sv) && end ? 0 : (rnd() - 0.5) * 0.13, jy = corner(sv) && end ? 0 : (rnd() - 0.5) * 0.12;
            return rel(at(rad + jr, along, y + jy * 0.75 - (y > 0.4 && rnd() < 0.3 ? 0.05 * rnd() : 0)));
          });
        });
        const g = soup();
        for (let k = 0; k < 3; k++) {
          const A = secs[k], B = secs[k + 1];
          g.quad(A[0], B[0], B[1], A[1]);
          g.quad(A[3], A[2], B[2], B[3], 1.5);
          g.quad(A[1], B[1], B[2], A[2]);
          g.quad(A[0], A[3], B[3], B[0]);
        }
        for (const [sec, way] of [[secs[0], -1], [secs[3], 1]]) {
          const m = [0, 1, 2].map((i) => (sec[0][i] + sec[1][i] + sec[2][i] + sec[3][i]) / 4);
          const out = (rnd() - 0.4) * 0.16 * way;
          m[0] += tx * out; m[2] += tz * out;
          for (let q = 0; q < 4; q++) {
            if (way < 0) g.tri(m, sec[q], sec[(q + 1) % 4], 1.5); else g.tri(sec[q], m, sec[(q + 1) % 4], 1.5);
          }
        }
        frags.push({ center: c, geo: g.done(), radius: (s1 - s0) * 0.3, curb: true });
        s0 = s1;
      }
    }
    return frags;
  }
  const FRAGS = deckFragments();
  function shardGeometry(seed, ring, thick, torn) {
    const rnd = FX.rng(seed * 977), g = soup(), h = thick / 2;
    const top = ring.map(([x, z]) => [x, h, z]);
    const mid = ring.map(([x, z]) => { const k = 0.9 + 0.16 * rnd(); return [x * k, (rnd() - 0.5) * 0.3 * thick, z * k]; });
    const bot = ring.map(([x, z]) => { const k = 0.78 + 0.14 * rnd(); return [x * k, -h * (0.85 + 0.3 * rnd()), z * k]; });
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      g.tri([0, h, 0], top[j], top[i]);
      g.tri([0, -h, 0], bot[i], bot[j], torn);
      g.quad(top[i], top[j], mid[j], mid[i], torn);
      g.quad(mid[i], mid[j], bot[j], bot[i], torn);
    }
    return g.done();
  }
  for (const [i, ring, thick, torn] of [[31, [[0.33, -0.03], [0.12, 0.27], [-0.26, 0.2], [-0.24, -0.21], [0.15, -0.26]], 0.28, 1.5],
    [55, [[0.52, 0.12], [-0.42, 0.12], [-0.52, -0.1], [0.38, -0.13], [0.5, -0.02]], 0.13, 1]]) {
    const whole = { geo: FRAGS[i].geo, wedge: FRAGS[i].wedge };
    Object.assign(FRAGS[i], { geo: shardGeometry(i, ring, thick, torn), wedge: [0, 0, 0], whole });
  }

  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const sq = (x) => x * x;
  const scaled = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const blackbody = (K) => {
    const r = [610, 549, 468].map((l) => (Math.exp(1.4388e7 / (l * 6500)) - 1) / (Math.exp(1.4388e7 / (l * Math.max(K, 600))) - 1));
    const m = Math.max(...r);
    return [r[0] / m, r[1] / m, r[2] / m];
  };

  const ANCHORS = [
    [-12.8, 7.6, -5.0], [12.6, 9.2, -8.0], [-8.1, 2.95, -2.4], [-10.5, 2.35, 1.3], [9.0, 2.4, 1.6], [7.0, 1.85, -4.8],
    [-4.1, 0.45, 0.0], [4.1, 0.45, 0.0], [0.0, 0.45, 4.1], [0.0, 0.45, -4.1], [2.9, 0.45, 2.9], [-2.9, 0.45, 2.9], [2.9, 0.45, -2.9], [-2.9, 0.45, -2.9],
  ];

  const KINKS = (() => {
    const r = FX.rng(5171), out = new Float32Array(128);
    for (let i = 0; i < 128; i++) { const v = r() * 2 - 1; out[i] = v * (0.4 + 0.6 * v * v); }
    return out;
  })();

  const scorchBuf = new Float32Array(16);
  function scorchAt(t) {
    [[2, 0.048], [4, 0.09]].forEach(([a, born], i) => {
      scorchBuf.set(ANCHORS[a], i * 4);
      scorchBuf[i * 4 + 3] = smoothstep(T_IMPACT + born, T_IMPACT + born + 0.06, t);
    });
    return scorchBuf;
  }

  function kinkAt(s) {
    const i = Math.floor(s), f = s - i, out = [0, 0];
    for (let c = 0; c < 2; c++) {
      const p0 = KINKS[((i - 1) & 63) * 2 + c], p1 = KINKS[(i & 63) * 2 + c], p2 = KINKS[((i + 1) & 63) * 2 + c], p3 = KINKS[((i + 2) & 63) * 2 + c];
      out[c] = p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
    }
    return out;
  }
  function axisOff(y, t, collapse) {
    const a = kinkAt((y + t * 16) / 3.4), b = kinkAt((y + t * 23) / 7.7 + 31.4);
    const k = (1 + 1.6 * collapse) * smoothstep(0.3, 4.0, y);
    return [(a[0] * 0.17 + b[0] * 0.3) * k, (a[1] * 0.17 + b[1] * 0.3) * k];
  }

  function bolt(seg, a, b, rnd, radius, color, opts = {}) {
    const levels = opts.levels ?? 5;
    let pts = [a, b];
    let amp = v3.len(v3.sub(b, a)) * (opts.jag ?? 0.2);
    for (let l = 0; l < levels; l++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const m = lerp3(pts[i - 1], pts[i], 0.35 + rnd() * 0.3);
        next.push([m[0] + (rnd() - 0.5) * amp, m[1] + (rnd() - 0.5) * amp, m[2] + (rnd() - 0.5) * amp], pts[i]);
      }
      pts = next;
      amp *= 0.55;
    }
    const n = pts.length - 1;
    const fine = (v3.len(v3.sub(b, a)) * (opts.jag ?? 0.2)) / (n + 4);
    for (let i = 1; i < n; i += 2) pts[i] = [pts[i][0] + (rnd() - 0.5) * fine * 1.6, pts[i][1] + (rnd() - 0.5) * fine * 1.6, pts[i][2] + (rnd() - 0.5) * fine * 1.6];
    let swell = 0.4 + rnd() * 1.2;
    for (let i = 0; i < n; i++) {
      const ta = 1 - 0.76 * (i / n), tb = 1 - 0.76 * ((i + 1) / n);
      swell = lerp(swell, 0.15 + rnd() * rnd() * 2.6, 0.45);
      seg.push(pts[i], pts[i + 1], radius * ta * (0.6 + 0.4 * swell), radius * tb * (0.6 + 0.4 * swell), [color[0] * swell, color[1] * swell, color[2] * swell], opts.halo ?? 6);
    }
    const branches = opts.branches ?? 2;
    for (let k = 0; k < branches; k++) {
      const at = 2 + Math.floor(rnd() * Math.max(n - 6, 1));
      const from = pts[Math.min(at, n)];
      const dir = v3.sub(pts[Math.min(n, at + 6)], from);
      const len = v3.len(v3.sub(b, a)) * (0.14 + rnd() * 0.22);
      const d = v3.norm([dir[0] + (rnd() - 0.5) * 1.4, dir[1] + (rnd() - 0.5) * 1.4, dir[2] + (rnd() - 0.5) * 1.4]);
      const to = v3.add(from, v3.scale(d, len));
      if (to[1] < 0.03) to[1] = 0.03;
      bolt(seg, from, to, rnd, radius * 0.45, [color[0] * 0.55, color[1] * 0.55, color[2] * 0.55], { levels: 3, branches: 0, halo: opts.halo ?? 6, jag: 0.28 });
    }
  }
  function arc(seg, a, b, id, t, radius, color, o = {}) {
    const rate = o.rate ?? 17;
    const who = Math.floor(t * rate + ((id * 0.618034) % 1));
    const rnd = FX.rng(((id * 7919) ^ (who * 104729) ^ 0x5bd1) >>> 0);
    const tick = Math.floor(t * 240);
    const jit = FX.rng(((id * 1931) ^ (tick * 977) ^ 0x2f) >>> 0);
    let pts = [a, b];
    const len = v3.len(v3.sub(b, a));
    let amp = len * (o.jag ?? 0.24) * 0.82;
    const levels = o.levels ?? 6;
    for (let l = 0; l < levels; l++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const m = lerp3(pts[i - 1], pts[i], 0.32 + rnd() * 0.36);
        next.push([m[0] + (rnd() - 0.5) * amp, m[1] + (rnd() - 0.5) * amp * (o.ground ? 0.2 : 1), m[2] + (rnd() - 0.5) * amp], pts[i]);
      }
      pts = next;
      if (l === 0 && o.bow) {
        const side = (rnd() - 0.5) * o.bow * len;
        pts[1] = [pts[1][0] + side, pts[1][1] + o.bow * len * (0.5 + rnd()), pts[1][2] - side];
      }
      amp *= 0.6;
    }
    const n = pts.length - 1;
    const shiver = Math.min(len * 0.014, 0.07, (0.3 * len) / n) * (levels >= 6 ? 0.4 : 1), sway = Math.min(len * 0.045, 0.22);
    for (let i = 1; i < n; i++) {
      const u = i / n, hold = Math.sin(Math.PI * u), k = u * Math.min(len, 9) * 2.3 + (id % 53) * 7.1;
      pts[i] = [pts[i][0] + FX.noise1(k + t * 7.3, 131) * sway * hold + (jit() - 0.5) * shiver,
        pts[i][1] + FX.noise1(k * 1.13 + t * 8.9, 137) * sway * hold * (o.ground ? 0.2 : 1) + (jit() - 0.5) * shiver,
        pts[i][2] + FX.noise1(k * 0.91 - t * 6.7, 139) * sway * hold + (jit() - 0.5) * shiver];
    }
    const V = o.ground ? 2 : 1;
    const side = (p, q, r) => (q[0] - p[0]) * (r[V] - p[V]) - (q[V] - p[V]) * (r[0] - p[0]);
    for (let i = 0; i < n - 2; i++) {
      for (let j = Math.min(n - 1, i + 30); j > i + 1; j--) {
        if (side(pts[i], pts[i + 1], pts[j]) * side(pts[i], pts[i + 1], pts[j + 1]) >= 0 || side(pts[j], pts[j + 1], pts[i]) * side(pts[j], pts[j + 1], pts[i + 1]) >= 0) continue;
        for (let k = i + 1; k <= j; k++) pts[k] = lerp3(pts[i], pts[j + 1], (k - i) / (j + 1 - i));
        i = j;
        break;
      }
    }
    if (o.floor) for (let i = 0; i <= n; i++) pts[i] = [pts[i][0], Math.max(pts[i][1], o.floor(pts[i][0], pts[i][2]) + 0.04), pts[i][2]];
    if (o.ground) {
      for (let i = o.freeStart ? 1 : 0; i <= n; i++) {
        const h = o.ground(pts[i][0], pts[i][2]) + 0.05 + (o.hop ?? 0.28) * Math.abs(FX.noise1(i * (o.hopRate ?? 0.31) + who * 3.1, id % 997));
        const y = o.freeStart && i < 10 ? lerp(pts[i][1], h, smoothstep(0, 10, i)) : h;
        pts[i] = [pts[i][0], y, pts[i][2]];
      }
    }
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const bead = 0.34 + 1.3 * sq(FX.noise1(u * 8 + tick * 0.23, (id % 991) + 3));
      const root = o.taper ? 0.32 + 1.25 * Math.pow(1 - u, 2.2) : 1 - 0.55 * u;
      const soft = o.softRoot ? 0.2 + 0.8 * smoothstep(0, 0.09, u) : 1;
      const w = soft * radius * root * (0.45 + 1.15 * sq(FX.noise1(u * 9 + who * 1.7, (id % 983) + 7)) + 0.14 * Math.abs(FX.noise1(u * 37 + tick * 0.11, (id % 977) + 9)));
      const die = o.fadeTip ? 1 - smoothstep(0.3, 1.0, u) : 1;
      seg.push(pts[i], pts[i + 1], w, w * 0.9, scaled(color, soft * die * bead * (o.taper ? 0.6 + 0.7 * (1 - u) : 1)), o.halo ?? 5);
    }
    for (let q = 0; q < (o.branches ?? 1); q++) {
      const at = 3 + Math.floor(rnd() * Math.max(Math.floor(n * (o.forkWithin ?? 1)) - 8, 1));
      const from = pts[Math.min(at, n)];
      const dir = v3.sub(pts[Math.min(n, at + Math.max(6, n >> 3))], from);
      const d = v3.norm([dir[0] + (rnd() - 0.5) * 1.6 * v3.len(dir), o.ground ? 0.05 : dir[1] + (rnd() - 0.5) * 1.6 * v3.len(dir), dir[2] + (rnd() - 0.5) * 1.6 * v3.len(dir)]);
      const to = v3.add(from, v3.scale(d, len * (0.14 + rnd() * 0.2)));
      arc(seg, from, to, id * 31 + q + 1, t, radius * 0.4, scaled(color, 0.45), { ...o, levels: Math.max(levels - 2, 4), jag: (o.jag ?? 0.2) * 1.35, bow: 0, branches: 0, rate, freeStart: false, taper: true, fadeTip: true });
    }
    return pts;
  }

  function lash(slot, i, born) {
    const age = born - T_IMPACT, early = age < 0.15;
    if (i > (early ? 2 : 1)) return null;
    const r = FX.rng((slot * 311 + i * 751 + 3) >>> 0);
    if (r() > (early ? 0.24 + 0.46 * Math.exp(-age * 3.2) : i === 0 ? 0.7 : 0.34)) return null;
    const j = JET[(i + Math.floor(r() * 2) * 2) % 5];
    const a = j[0] + (r() - 0.5) * j[1] * 3.2, R = 4.4 + r() * r() * 5.5;
    const y0 = early || i === 0 ? 2.8 + r() * r() * 4.4 : 1.1 + r() * 1.2;
    return { a, R, y0, weight: early || i === 0 ? 1 : 0.28 };
  }

  function scorchMarks(t, out) {
    out.fill(0);
    if (t <= T_IMPACT) return;
    const marks = [], end = Math.min(t, T_OFF);
    for (let i = 0; i < 4; i++) {
      for (let slot = Math.floor(T_IMPACT * 11 + i * 0.37); slot <= Math.floor(end * 11 + i * 0.37); slot++) {
        const born = Math.max((slot - i * 0.37) / 11, T_IMPACT);
        if (born >= end) continue;
        const L = lash(slot, i, born);
        if (!L) continue;
        marks.push([Math.cos(L.a) * L.R, Math.sin(L.a) * L.R, (0.24 + 0.3 * FX.rng(slot * 13 + i * 7 + 1)()) * (0.5 + 0.5 * L.weight), t - born]);
      }
    }
    marks.sort((a, b) => a[3] - b[3]).slice(0, 48).forEach((m, k) => out.set(m, k * 4));
  }

  function buildArcs(seg, t, e, ground, out) {
    out.ground.length = 0;
    out.contacts.length = 0;
    out.mids.length = 0;
    const flick = (s) => 0.6 + 0.8 * Math.abs(FX.noise1(t * 47 + s * 7.1, 3));
    const soil = (pts, I) => {
      const n = pts.length - 1, m = pts[n >> 1], q = pts[(n * 3) >> 2];
      out.ground.push([pts[n >> 3][0], pts[n >> 3][2], m[0], m[2], I], [m[0], m[2], q[0], q[2], I * 0.8]);
    };
    if (t > 0.7 && t < 2.24) {
      const c = smoothstep(0.7, 2.1, t), off = 1 - smoothstep(2.14, 2.2, t);
      if (off > 0.01) {
        const lashes = 2 + Math.floor(c * 4.8);
        for (let i = 0; i < lashes; i++) {
          const slot = Math.floor(t * 5 + i * 0.41);
          const r = FX.rng((slot * 313 + i * 71 + 5) >>> 0);
          if (r() > 0.45 + 0.5 * c) continue;
          const a = r() * TAU, R = 5.2 + r() * r() * 5.5, a2 = a + (r() - 0.5) * 0.8;
          const A = [Math.cos(a) * 3.9, 0.42, Math.sin(a) * 3.9], B = [Math.cos(a2) * R, 0.1, Math.sin(a2) * R];
          const k = flick(i) * (0.35 + 0.75 * c) * off;
          const pts = arc(seg, A, B, 40 + i, t, 0.006 + 0.007 * c, [1.1 * k, 3.0 * k, 6.6 * k], { ground, freeStart: true, jag: 0.22, branches: 3, hop: 0.07, hopRate: 0.11, taper: true });
          soil(pts, 0.6 * k);
          out.contacts.push([B[0], ground(B[0], B[2]) + 0.35, B[2], 0.5 * k]);
        }
        const leaps = Math.floor(c * c * 4.99);
        for (let i = 0; i < leaps; i++) {
          const slot = Math.floor(t * 8 + i * 0.73);
          const r = FX.rng((slot * 911 + i * 137 + 9) >>> 0);
          if (r() > 0.3 + 0.55 * c) continue;
          const A = ANCHORS[Math.floor(r() * 6)];
          const B = [(r() - 0.5) * 0.5, 1.72 + r() * 0.2, (r() - 0.5) * 0.5];
          const k = flick(i + 20) * (0.25 + 0.8 * c) * off;
          const pts = arc(seg, A, B, 80 + i, t, 0.006 + 0.008 * c, [1.3 * k, 3.6 * k, 7.6 * k], { jag: 0.21, branches: 3 });
          for (const u of [0.3, 0.62]) out.mids.push([...pts[Math.round((pts.length - 1) * u)], k]);
          out.contacts.push([A[0], A[1], A[2], 0.9 * k]);
        }
        for (let i = 0; i < 3; i++) {
          const slot = Math.floor(t * 13 + i * 0.29);
          const r = FX.rng((slot * 431 + i * 211 + 1) >>> 0);
          if (r() > 0.25 + 0.6 * c) continue;
          const A = ANCHORS[6 + Math.floor(r() * 8)], a = r() * TAU;
          const B = [Math.cos(a) * 1.3, 0.55 + r() * 0.5, Math.sin(a) * 1.3];
          const k = flick(i + 30) * (0.3 + 0.6 * c) * off;
          arc(seg, A, B, 120 + i, t, 0.006 + 0.006 * c, [1.0 * k, 2.8 * k, 6.0 * k], { jag: 0.22, branches: 1, levels: 4 });
        }
        const tips = [[-12.8, 7.66, -5.0], [12.6, 9.26, -8.0], [10.2, 2.76, 1.6], [9.28, 1.9, 2.85]];
        for (let i = 0; i < tips.length; i++) {
          for (let q = 0; q < 3; q++) {
            const r = FX.rng((Math.floor(t * 30 + q * 0.33) * 61 + i * 17 + q * 5) >>> 0);
            if (r() > 0.2 + 0.7 * c) continue;
            const A = tips[i];
            const B = [A[0] + (r() - 0.5) * 0.55, A[1] + r() * 0.4 - 0.1, A[2] + (r() - 0.5) * 0.55];
            const k = (0.4 + 0.6 * r()) * c * off;
            bolt(seg, A, B, r, 0.006, [1.8 * k, 0.9 * k, 4.4 * k], { branches: 1, jag: 0.45, levels: 3, halo: 5 });
          }
        }
      }
    }
    const W = Math.max(e.width, 0);
    if (t >= T_IMPACT && t < T_OFF) {
      const burst = Math.exp(-(t - T_IMPACT) * 3.2), early = t - T_IMPACT < 0.15;
      for (let i = 0; i < (early ? 4 : 2); i++) {
        const slot = Math.floor(t * 14 + i * 0.61);
        const r = FX.rng((slot * 263 + i * 569 + 11) >>> 0);
        if (r() > (early ? 0.42 : 0.6)) continue;
        const a = r() * TAU, y0 = 0.6 + r() * r() * 12, ax = axisOff(y0, t, e.collapse);
        const a2 = a + (r() - 0.5) * 1.1, y1 = y0 + 0.8 + r() * 2.6, R0 = 1.0 * W, R1 = (1.25 + r() * 1.1) * W;
        const k = flick(i + 40) * (0.55 + burst) * (early || i === 0 ? 1 : 0.35);
        arc(seg, [ax[0] + Math.cos(a) * R0 * 0.35, y0, ax[1] + Math.sin(a) * R0 * 0.35], [ax[0] + Math.cos(a2) * R1, y1, ax[1] + Math.sin(a2) * R1],
          140 + i, t, (0.008 + 0.012 * r()) * (early || i === 0 ? 1 : 0.7), [1.3 * k, 3.5 * k, 7.2 * k], { branches: 1, jag: 0.36, levels: 5, rate: 9, taper: true, fadeTip: true, softRoot: true });
      }
      for (let i = 0; i < 4; i++) {
        const slot = Math.floor(t * 11 + i * 0.37), born = Math.max((slot - i * 0.37) / 11, T_IMPACT);
        const before = born > T_IMPACT ? lash(slot - 1, i, Math.max((slot - 1 - i * 0.37) / 11, T_IMPACT)) : null;
        const decay = Math.exp(-(t - born) / 0.075);
        if (before && decay > 0.08) {
          const bx = Math.cos(before.a) * before.R, bz = Math.sin(before.a) * before.R;
          out.contacts.push([bx, ground(bx, bz) + 0.34, bz, 1.2 * before.weight * decay]);
          out.ground.push([bx * (1 - 0.9 / before.R), bz * (1 - 0.9 / before.R), bx, bz, 0.9 * before.weight * decay]);
        }
        const L = lash(slot, i, born);
        if (!L) continue;
        const { a, R, y0, weight } = L;
        const r = FX.rng((slot * 977 + i * 131 + 7) >>> 0);
        const ax = axisOff(y0, t, e.collapse);
        const A = [ax[0] + Math.cos(a) * 0.2 * W, y0, ax[1] + Math.sin(a) * 0.2 * W];
        const B = [Math.cos(a) * R, ground(Math.cos(a) * R, Math.sin(a) * R) + 0.04, Math.sin(a) * R];
        const k = flick(i + 7) * (0.55 + burst) * weight;
        arc(seg, A, B, 160 + i, t, (0.009 + 0.013 * r()) * (weight < 1 ? 0.6 : 1), [1.3 * k, 3.7 * k, 7.6 * k], { floor: ground, jag: 0.34, bow: 0.16, branches: weight < 1 ? 1 : 2, taper: true, levels: 7, rate: 7, softRoot: true });
        const back = 0.9 / Math.max(R, 1);
        out.ground.push([B[0] * (1 - back), B[2] * (1 - back), B[0], B[2], 1.15 * k]);
        out.contacts.push([B[0], B[1] + 0.3, B[2], 1.3 * k]);
        const fz = FX.rng((Math.floor(t * 60) * 31 + i * 577 + 5) >>> 0);
        for (let q = 0; q < 7; q++) {
          const az = fz() * TAU, d = v3.norm([Math.cos(az), 0.25 + fz() * 1.6, Math.sin(az)]), l0 = 0.05 + 0.4 * fz() * fz(), l1 = l0 + 0.03 + 0.14 * fz(), w = fz();
          const at = (l) => [B[0] + d[0] * l, B[1] + d[1] * l - 0.9 * l * l, B[2] + d[2] * l];
          seg.push(at(l0), at(l1), 0.007, 0.002, w < 0.35 ? [3.0 * k, 4.0 * k, 6.0 * k] : [5.5 * k, 2.6 * k, 0.8 * k], 3);
        }
        for (let q = 0; q < 2; q++) {
          const az = fz() * TAU, reach = 0.25 + 0.5 * fz();
          const C = [B[0] + Math.cos(az) * reach, 0, B[2] + Math.sin(az) * reach];
          C[1] = ground(C[0], C[2]) + 0.03;
          arc(seg, B, C, 400 + i * 4 + q, t, 0.004, [1.0 * k, 2.6 * k, 5.6 * k], { ground, jag: 0.45, branches: 0, levels: 3, rate: 22, taper: true, fadeTip: true });
        }
      }
      if (t < T_IMPACT + 0.02) {
        const k = 1 - smoothstep(T_IMPACT + 0.008, T_IMPACT + 0.02, t);
        for (let i = 0; i < 6; i++) {
          const r = FX.rng(i * 911 + Math.floor(t * 40) * 37 + 5);
          const a = (i + r() * 0.8) * (TAU / 6), R = 1.0 + 0.8 * r();
          arc(seg, [Math.cos(a) * 0.2, 1.85 + 0.3 * r(), Math.sin(a) * 0.2], [Math.cos(a) * R, 0.35 + 0.7 * r() * r(), Math.sin(a) * R],
            230 + i, t, 0.007 + 0.006 * r(), [1.5 * k, 4.0 * k, 8.4 * k], { branches: 2, jag: 0.4, levels: 5, taper: true, fadeTip: true });
        }
      }
      if (t < T_IMPACT + 0.45) {
        const LEAPS = [[0, 0.03, 0.2, 14.5, 1.0], [2, 0.052, 0.2, 6.0, 0.7], [1, 0.155, 0.27, 13.4, 0.8], [4, 0.09, 0.22, 4.6, 0.55]];
        for (let i = 0; i < LEAPS.length; i++) {
          const [a, born, lasts, y0, str] = LEAPS[i];
          const u = (t - T_IMPACT - born) / lasts;
          if (u <= 0 || u >= 1) continue;
          const k = str * smoothstep(0, 0.12, u) * Math.pow(1 - u, 1.3) * (0.85 + 0.3 * flick(i + 17));
          const lean = 0.11 * smoothstep(T_IMPACT, T_IMPACT + 0.3, t);
          const A = a === 1 ? [12.6 + 9.2 * Math.sin(lean), 9.2 * Math.cos(lean), -8.0] : ANCHORS[a], h = Math.max(Math.hypot(A[0], A[2]), 1);
          const ax = axisOff(y0, t, e.collapse);
          const from = [ax[0] + (A[0] / h) * 0.2 * W, y0, ax[1] + (A[2] / h) * 0.2 * W];
          arc(seg, from, A, 190 + i, t, 0.012 + 0.009 * str, [1.6 * k, 4.4 * k, 9.0 * k], { branches: 2, forkWithin: 0.55, jag: 0.32, levels: 7, taper: true, halo: 3.0, softRoot: true });
          out.contacts.push([A[0], A[1] + 0.2, A[2], 2.2 * k]);
          const kk = str * smoothstep(0, 0.05, u) * (1 - smoothstep(0.7, 1.0, u));
          const fr = FX.rng((Math.floor(t * 60) * 17 + i * 911 + 3) >>> 0);
          seg.push([A[0], A[1] - 0.03, A[2]], [A[0], A[1] + 0.08, A[2]], 0.09 * str, 0.06 * str, [1.3 * kk, 2.2 * kk, 4.2 * kk], 6);
          {
            const d = v3.norm([fr() - 0.5, 0.6 + fr() * 0.5, fr() - 0.5]), reach = (0.12 + 0.2 * fr()) * str;
            seg.push([A[0], A[1] + 0.04, A[2]], [A[0] + d[0] * reach, A[1] + 0.04 + d[1] * reach, A[2] + d[2] * reach], 0.04 * str, 0.008, [1.0 * kk, 1.9 * kk, 4.0 * kk], 5);
          }
          const fz = FX.rng(i * 131 + 7);
          for (let q = 0; q < 14; q++) {
            const az = fz() * TAU, el = 0.2 + fz() * 1.2, sp = 1.5 + 4.5 * fz(), born = fz() * 0.6 * lasts;
            const a0 = t - T_IMPACT - born - LEAPS[i][1], a1 = a0 - 0.03;
            if (a1 < 0 || a0 > 0.45) continue;
            const at = (u) => [A[0] + Math.cos(az) * Math.cos(el) * sp * u, A[1] + Math.sin(el) * sp * u - 4.9 * u * u, A[2] + Math.sin(az) * Math.cos(el) * sp * u];
            const fade = 1 - smoothstep(0.2, 0.45, a0);
            seg.push(at(a0), at(a1), 0.009, 0.006, scaled(blackbody(lerp(2600, 1300, a0 / 0.45)), 5.0 * fade * str), 3);
          }
        }
      }
    }
    if (t >= T_OFF && t < T_DEAD + 0.08) {
      const die = sat((t - T_OFF) / (T_DEAD - T_OFF)), fade = 1 - smoothstep(0.75, 1.1, die);
      for (let i = 0; i < 3; i++) {
        const slot = Math.floor(t * 10 + i * 0.37);
        const r = FX.rng((slot * 613 + i * 197 + 41) >>> 0);
        if (r() > 0.75 - 0.3 * die) continue;
        const k = flick(i + 60) * fade * (i === 0 ? 1.0 : 0.55);
        const y0 = (i === 2 ? 1.2 : 2.0 + 7.0 * r()), a = r() * TAU, ax = axisOff(y0, t, die);
        const A = [ax[0], y0, ax[1]];
        if (i === 2) {
          const R = 1.6 + 2.6 * r(), B = [Math.cos(a) * R, ground(Math.cos(a) * R, Math.sin(a) * R) + 0.04, Math.sin(a) * R];
          arc(seg, A, B, 260 + i, t, 0.009, [1.6 * k, 2.6 * k, 7.0 * k], { floor: ground, jag: 0.4, branches: 1, levels: 6, taper: true });
          out.contacts.push([B[0], B[1] + 0.3, B[2], 0.7 * k]);
        } else {
          const y1 = y0 + 0.7 + 2.2 * r(), bx = axisOff(y1, t, die);
          arc(seg, [A[0] + Math.cos(a) * 0.18, y0, A[2] + Math.sin(a) * 0.18], [bx[0] - Math.cos(a) * 0.3, y1, bx[1] - Math.sin(a) * 0.3], 250 + i, t, 0.01, [1.7 * k, 2.4 * k, 7.6 * k], { branches: 1, jag: 0.42, levels: 5, rate: 14 });
        }
      }
    }
    if (t >= T_OFF + 0.1 && t < T_OFF + 2.4) {
      const fade = Math.exp(-(t - T_OFF) * 1.5);
      for (let i = 0; i < 4; i++) {
        const r = FX.rng((Math.floor(t * 9 + i * 0.47) * 97 + i * 331 + 23) >>> 0);
        if (r() > 0.6 * fade) continue;
        const a = r() * TAU, R = 0.8 + r() * 3.2;
        const A = [Math.cos(a) * R, 0, Math.sin(a) * R];
        const th = r() * TAU, len = 1.6 + 2.2 * r();
        const B = [A[0] + Math.cos(th) * len, 0, A[2] + Math.sin(th) * len];
        const k = fade * (0.6 + r());
        const pts = arc(seg, A, B, 220 + i, t, 0.0035, [0.7 * k, 1.8 * k, 4.0 * k], { ground, jag: 0.3, branches: 1, levels: 6, hop: 0.1, taper: true, fadeTip: true });
        soil(pts, 0.35 * k);
      }
    }
  }

  const STEPS_DOWN = [[0.0, 31.0], [0.028, 24.6], [0.05, 20.7], [0.088, 14.6], [0.117, 11.3], [0.152, 7.1], [0.188, 3.7]];
  const LEADER = (() => {
    const rnd = FX.rng(50021);
    const nodes = [[1.9, 46, -1.2]];
    for (const y of [38, 31, 27.6, 24.6, 20.7, 17.7, 14.6, 11.3, 9.1, 7.1, 5.4, 3.7, 1.95]) {
      const k = Math.min(y / 31, 1);
      nodes.push([(rnd() - 0.5) * 5.6 * k + 1.3 * k * Math.sin(y * 0.3), y, (rnd() - 0.5) * 4.2 * k]);
    }
    nodes[nodes.length - 1] = [0, 1.95, 0];
    const pts = [];
    for (let i = 1; i < nodes.length; i++) {
      let sub = [nodes[i - 1], nodes[i]];
      let amp = v3.len(v3.sub(nodes[i], nodes[i - 1])) * 0.3;
      for (let l = 0; l < 3; l++) {
        const next = [sub[0]];
        for (let q = 1; q < sub.length; q++) {
          const m = lerp3(sub[q - 1], sub[q], 0.34 + rnd() * 0.32);
          next.push([m[0] + (rnd() - 0.5) * amp, m[1] + (rnd() - 0.5) * amp * 0.5, m[2] + (rnd() - 0.5) * amp], sub[q]);
        }
        sub = next;
        amp *= 0.55;
      }
      for (let q = i === 1 ? 0 : 1; q < sub.length; q++) pts.push(sub[q]);
    }
    const branches = [];
    for (const [at, side] of [[0.36, 0.3], [0.56, 3.5], [0.74, 1.9], [0.22, 5.2], [0.65, 0.9], [0.83, 4.3]]) {
      const i0 = Math.floor(pts.length * at);
      let p = pts[i0];
      const br = [p], n = 8 + Math.floor(rnd() * 5);
      for (let q = 0; q < n; q++) {
        p = [p[0] + Math.cos(side) * 0.42 + (rnd() - 0.5) * 0.7, p[1] - 0.3 + (rnd() - 0.5) * 0.45, p[2] + Math.sin(side) * 0.42 + (rnd() - 0.5) * 0.7];
        br.push(p);
      }
      branches.push([i0, br]);
    }
    return { pts, branches };
  })();
  const leaderTip = (t) => {
    let y = 46;
    for (const [at, h] of STEPS_DOWN) if (t - T_STRIKE >= at) y = h;
    return t >= T_IMPACT ? 1.95 : y;
  };

  function buildLeader(seg, t) {
    if (t < T_STRIKE || t >= T_IMPACT) return;
    let stepAt = T_STRIKE;
    for (const [at] of STEPS_DOWN) if (t - T_STRIKE >= at) stepAt = T_STRIKE + at;
    const tip = leaderTip(t), fresh = Math.exp(-(t - stepAt) * 90);
    const u = sat((t - T_STRIKE) / (T_IMPACT - T_STRIKE));
    const { pts, branches } = LEADER;
    let i = 1;
    for (; i < pts.length; i++) {
      if (pts[i - 1][1] < tip) break;
      const near = Math.exp(-Math.max(pts[i][1] - tip, 0) * 0.2);
      const k = (0.4 + 0.5 * u) * (1 + near * (1.4 + 2.4 * fresh)) * (0.8 + 0.4 * Math.abs(FX.noise1(i * 0.7 + t * 40, 3)));
      const w = (0.018 + 0.016 * near + 0.018 * smoothstep(8, 34, pts[i][1])) * (0.7 + 0.6 * Math.abs(FX.noise1(i * 0.37, 9)));
      seg.push(pts[i - 1], pts[i], w, w, [0.55 * k, 0.85 * k, 2.3 * k], 6);
    }
    const tp = pts[Math.min(i - 1, pts.length - 1)];
    const g = (0.85 + 0.8 * u) * (0.6 + 0.8 * fresh);
    seg.push(tp, [tp[0] + 0.02, tp[1] - 0.16, tp[2]], 0.055, 0.025, [2.6 * g, 3.6 * g, 7.0 * g], 6);
    branches.forEach(([i0, br], b) => {
      if (pts[i0][1] < tip + 1.0) return;
      const thin = b < 3 ? 1 : 0.6;
      for (let q = 1; q < br.length; q++) {
        const u0 = 1 - (q - 1) / br.length, u1 = 1 - q / br.length;
        const k = (0.35 + 0.35 * u) * u1 * (0.6 + 0.8 * Math.abs(FX.noise1(q * 3.1 + t * 50, i0))) * (0.5 + 0.5 * thin);
        seg.push(br[q - 1], br[q], (0.003 + 0.012 * u0 * u0) * thin, (0.003 + 0.012 * u1 * u1) * thin, [0.5 * k, 0.8 * k, 2.3 * k], 5);
      }
    });
  }

  const SHELLS = [
    { r: 0.74, v: 10, n: 1, w: 0.032, c: [2.6, 5.6, 9.6], halo: 4.5, jag: 0.2 },
    { r: 1.22, v: 17, n: 2, w: 0.02, c: [0.5, 2.2, 7.0], halo: 5, jag: 0.27 },
    { r: 1.8, v: 26, n: 1, w: 0.015, c: [0.2, 1.1, 5.0], halo: 6, jag: 0.34 },
  ];
  function buildFilaments(seg, t, e) {
    if (!e.on || e.width <= 0.05 || e.collapse >= 0.99) return;
    const W = e.width, born = smoothstep(0.0, 0.08, e.age) * (1 - e.collapse) * (1 - e.collapse);
    let k = 0;
    for (const sh of SHELLS) {
      for (let j = 0; j < sh.n; j++, k++) {
        const s = 101 + k * 13, th0 = k * 2.51 + 0.7, wind = (k % 2 ? -1 : 1) * 0.12;
        const at = (y) => {
          const c = y + t * sh.v;
          const th = th0 + c * wind + FX.noise1(c * 0.09, s) * 3.4 + FX.noise1(c * 0.37 + t * 1.6, s + 1) * 1.3;
          const r = sh.r * W * (1 + 0.32 * FX.noise1(c * 0.23 + t * 0.8, s + 2) + 0.2 * FX.noise1(c * 0.9 - t * 2.4, s + 3));
          const jx = FX.noise1(c * 2.1 + t * 5, s + 4) * sh.jag + FX.noise1(c * 5.7 - t * 11, s + 5) * sh.jag * 0.5;
          const jz = FX.noise1(c * 2.4 - t * 4, s + 6) * sh.jag + FX.noise1(c * 6.3 + t * 9, s + 7) * sh.jag * 0.5;
          const ax = axisOff(y, t, e.collapse);
          return [ax[0] + Math.cos(th) * r + jx, y + FX.noise1(c * 3.3, s + 8) * 0.09, ax[1] + Math.sin(th) * r + jz];
        };
        let prev = null, prevI = 0;
        for (let y = 0.2 + 0.05 * k; y < 25; y += 0.19) {
          const c = y + t * sh.v;
          const p = at(y);
          const alive = smoothstep(-0.1, 0.34, FX.noise1(c * 0.13 + t * 0.5, s + 9));
          const fl = 0.65 + 0.7 * Math.abs(FX.noise1(c * 1.1 + t * 23, s + 10));
          const I = alive * fl * born * smoothstep(0.1, 1.2, y) * (1 - smoothstep(15, 25, y));
          if (prev && (I > 0.02 || prevI > 0.02)) {
            const m = 0.5 * (I + prevI), w = sh.w * (0.45 + 0.6 * m) * (0.45 + 1.3 * Math.abs(FX.noise1(c * 0.55 + t * 3, s + 12)));
            seg.push(prev, p, w, w, scaled(sh.c, m), sh.halo);
          }
          prev = p;
          prevI = I;
        }
        const span = 2.7;
        for (let m = Math.ceil((0.6 + t * sh.v) / span); m * span - t * sh.v < 17; m++) {
          const r = FX.rng(((m * 7919) ^ (s * 104729)) >>> 0);
          if (r() > 0.6) continue;
          const yb = m * span + r() * 1.1 - t * sh.v;
          if (yb < 0.5) continue;
          let p = at(yb);
          const ax = axisOff(yb, t, e.collapse);
          let out = Math.atan2(p[2] - ax[1], p[0] - ax[0]) + (r() - 0.5) * 1.4;
          const n = 4 + Math.floor(r() * 4), lift = 0.14 + r() * 0.2, reach = 0.1 + r() * 0.12;
          const phase = Math.abs(FX.noise1(t * 14 + m * 1.7, s + 11));
          const root = smoothstep(-0.1, 0.34, FX.noise1((yb + t * sh.v) * 0.13 + t * 0.5, s + 9));
          const I = (0.35 + 0.9 * phase) * born * (1 - smoothstep(12, 20, yb)) * root;
          if (I < 0.02) continue;
          for (let q = 1; q <= n; q++) {
            const u = q / n;
            out += (r() - 0.5) * 1.5;
            const zig = (q % 2 ? 1 : -1) * (0.05 + 0.13 * r());
            const np = [p[0] + Math.cos(out) * reach * (0.6 + u) - Math.sin(out) * zig, p[1] + lift * (0.3 + 1.4 * r()), p[2] + Math.sin(out) * reach * (0.6 + u) + Math.cos(out) * zig];
            const w = sh.w * 0.65 * (1 - 0.7 * u), leg = v3.len(v3.sub(np, p)) * 0.34, col = scaled(sh.c, I * (1 - u * 0.9));
            let from = p;
            for (let h = 1; h <= 3; h++) {
              const to = h === 3 ? np : lerp3(p, np, h / 3 + (r() - 0.5) * 0.14).map((x) => x + (r() - 0.5) * leg);
              seg.push(from, to, w, w * 0.85, col, sh.halo);
              from = to;
            }
            p = np;
          }
        }
      }
    }
  }

  function buildBeads(seg, t) {
    const u = t - (T_DEAD - 0.22);
    if (u < 0 || u > 0.55) return;
    for (let i = 0; i < 3; i++) {
      const r = FX.rng(i * 313 + 19);
      const life = 0.06 + 0.08 * r(), a = u / life;
      const ang = r() * TAU, rad = 0.2 + r() * 1.3, spread = 1.0 + 3.4 * r(), lean = r() * TAU;
      if (a >= 1) continue;
      const col = a < 0.3 ? [2.2, 3.8, 6.4] : [0.4, 1.3, 3.8];
      const f = 0.55 * sq(1 - a) * (i === 0 ? 1.5 : 0.7);
      const fine = (p, q, depth, k, w) => {
        if (depth === 0) {
          const y = (p[1] + q[1]) * 0.5;
          const lit = smoothstep(1.7 * a - 0.2, 1.7 * a + 0.05, 0.55 + 1.0 * FX.noise1(y * 0.21 + i * 9.1, 41));
          const g = 0.45 + 1.1 * Math.abs(FX.noise1(y * 1.3 + i * 3.1 + u * 9.0, 5));
          const gap = smoothstep(-0.25, 0.2, FX.noise1(y * 0.24 + i * 4.3 + u * 2.0, 23)) * (0.3 + 0.7 * Math.exp(-y / 14));
          if (lit * gap > 0.03 && q[1] > 0.1 && p[1] > 0.1) seg.push(p, q, w * lit * (0.6 + 0.5 * g), w * lit * (0.6 + 0.5 * g), scaled(col, f * k * lit * g * gap), 9);
          return;
        }
        const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        const m = [(p[0] + q[0]) / 2 + (r() - 0.5) * l * 0.5, (p[1] + q[1]) / 2 + (r() - 0.5) * l * 0.16, (p[2] + q[2]) / 2 + (r() - 0.5) * l * 0.5];
        fine(p, m, depth - 1, k, w);
        fine(m, q, depth - 1, k, w);
      };
      const width = 0.012 + 0.028 * (1 - a);
      let y = 0.3, jx = 0, jz = 0, prev = null;
      while (y < 17) {
        y += 0.9 + r() * r() * 2.2;
        jx = jx * 0.75 + (r() - 0.5) * 1.3;
        jz = jz * 0.75 + (r() - 0.5) * 1.3;
        const ax = axisOff(y, T_OFF, 0), out = rad + spread * u * (1 - 0.5 * u), sway = Math.sin(y * 0.37 + lean + u * 5.0) * 0.35;
        const q = [ax[0] + Math.cos(ang) * out + jx + Math.cos(lean) * sway, y - 0.5 * u - 2.4 * u * u, ax[1] + Math.sin(ang) * out + jz + Math.sin(lean) * sway];
        const fork = r(), turn = r() * TAU, len = 0.6 + r() * 1.6;
        if (prev) fine(prev, q, 3, 1, width);
        if (fork < 0.34) fine(q, [q[0] + Math.cos(turn) * len, q[1] - len * 0.7, q[2] + Math.sin(turn) * len], 3, 0.42, width * 0.5);
        prev = q;
      }
    }
  }

  function buildSpatter(seg, t) {
    if (t < T_IMPACT || t > T_OFF + 1.0) return;
    if (t < T_IMPACT + 0.22) {
      for (let i = 0; i < 130; i++) {
        const r = FX.rng(i * 2741 + 13);
        const t0 = T_IMPACT - 0.004 + r() * r() * 0.05, age = t - t0, life = 0.06 + 0.16 * r();
        if (age <= 0 || age > life) continue;
        const j = JET[i % 5];
        const az = r() < 0.7 ? j[0] + (r() - 0.5) * j[1] * 3.0 : r() * TAU;
        const el = 0.06 + r() * r() * 1.4, sp = 7 + 34 * r() * r() * (0.6 + 0.5 * j[2]), r0 = 0.3 + 0.8 * r();
        const d = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
        const at = (u) => { const k = r0 + sp * (1 - Math.exp(-6 * u)) / 6; return [d[0] * k, Math.max(0.3 + d[1] * k - 5 * u * u, 0.05), d[2] * k]; };
        const f = 1 - smoothstep(0.35, 1.0, age / life);
        const hot = blackbody(lerp(5200, 1700, Math.min(age / life, 1)));
        seg.push(at(age), at(Math.max(age - 0.012, 0)), 0.016 + 0.022 * r(), 0.006, scaled(hot, 7.0 * f), 3);
      }
    }
    for (let i = 0; i < 52; i++) {
      const r = FX.rng(i * 313 + 7);
      const first = i < 26;
      let t0, life, n = 0;
      if (first) {
        t0 = i < 12 ? T_IMPACT - 0.006 - r() * 0.03 : T_IMPACT + r() * 0.07;
        life = 0.45 + r() * 0.55;
      } else {
        const period = 0.45 + r() * 0.55, off = r() * period;
        n = Math.floor((t - T_IMPACT - 0.3 - off) / period);
        if (n < 0) continue;
        t0 = T_IMPACT + 0.3 + off + n * period;
        life = 0.3 + r() * 0.35;
        if (t0 > T_OFF) continue;
      }
      const age = t - t0;
      if (age < 0 || age > life) continue;
      const s = FX.rng(i * 7919 + n * 104729 + 17);
      const j = JET[Math.floor(s() * 5)];
      const az = s() < 0.75 ? j[0] + (s() - 0.5) * j[1] * 2.4 : s() * TAU;
      const el = 0.35 + s() * 0.95;
      const sp = first ? 7 + s() * 12 * (0.6 + 0.5 * j[2]) : 4.5 + s() * 5.5;
      const vx = Math.cos(az) * Math.cos(el) * sp, vy = Math.sin(el) * sp, vz = Math.sin(az) * Math.cos(el) * sp;
      const at = (u) => {
        const d = (1 - Math.exp(-0.9 * u)) / 0.9;
        return [Math.cos(az) * 0.6 + vx * d, Math.max(0.15 + vy * d - 4.9 * u * u, 0.04), Math.sin(az) * 0.6 + vz * d];
      };
      const fade = 1 - smoothstep(0.55, 1.0, age / life);
      let prev = at(age);
      for (let q = 1; q <= 6; q++) {
        const u = age - q * 0.011;
        if (u < 0) break;
        const p = at(u);
        const f = fade * (1 - q / 7);
        const w = (first ? 0.034 : 0.022) * (0.25 + 0.75 * f);
        const hot = blackbody(lerp(2600, 1150, Math.min(u / life, 1)));
        seg.push(prev, p, w, w * 0.85, scaled(hot, 5.2 * f), q < 2 ? 4 : 0);
        prev = p;
      }
    }
  }

  function buildTargeting(seg, t) {
    if (t < 0.15 || t >= T_STRIKE) return;
    const c = smoothstep(0.3, 2.1, t);
    const off = 1 - smoothstep(2.14, 2.2, t);
    const ramp = smoothstep(0.15, 0.25, t);
    const stutter = 1 - 0.55 * (Math.exp(-sq((t - 0.3) / 0.022)) + Math.exp(-sq((t - 0.43) / 0.028)));
    const scint = 1 + 0.15 * FX.noise1(t * 10, 12);
    const k = ramp * stutter * scint * off * (0.45 + 0.75 * c);
    const dusty = (top, bot, w, col, halo, n, seed) => {
      let p = top, wp = w;
      for (let i = 1; i <= n; i++) {
        const u = i / n, q = [lerp(top[0], bot[0], u), lerp(top[1], bot[1], u), lerp(top[2], bot[2], u)];
        const m = (p[1] + q[1]) * 0.5;
        const air = (0.02 + 1.2 * Math.exp(-m / 4.6)) * Math.max(0.06, 0.6 + 0.85 * FX.noise1(m * 0.42 + t * 0.7, seed) + 0.55 * FX.noise1(m * 1.5 + t * 2.3, seed + 1));
        const wq = w * Math.max(0.35, 1 + 0.55 * FX.noise1(q[1] * 0.6 + t * 3.1, seed + 2) + 0.35 * FX.noise1(q[1] * 2.3 - t * 1.7, seed + 3));
        seg.push(p, q, wp, wq, scaled(col, air), halo);
        p = q; wp = wq;
      }
    };
    if (off > 0.01) {
      dusty([0, 26, 0], [0, 1.9, 0], 0.008 + 0.01 * c, [0.6 * k, 1.5 * k, 3.1 * k], 6, 60, 51);
      for (let i = 0; i < 26; i++) {
        const h = (n) => { const x = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
        const y = 2.0 + 11 * h(1) * h(1) - ((t * (0.12 + 0.2 * h(2))) % 1.5), a = h(3) * TAU + t * (h(4) - 0.5) * 1.4, r = 0.03 + 0.2 * h(5) * h(5);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const flare = Math.pow(Math.max(0, 0.5 + 0.8 * FX.noise1(t * (2.0 + 3.0 * h(6)) + i * 7.3, 17)), 3) * Math.exp(-r * r / 0.025) * k;
        if (flare > 0.02) seg.push([x, y, z], [x + 0.006, y - 0.012, z], 0.004 + 0.006 * h(7), 0.004, [1.3 * flare, 3.4 * flare, 6.5 * flare], 2);
      }
    }
    if (t > 0.45 && off > 0.01) {
      const u = smoothstep(0.45, 2.14, t);
      const g = smoothstep(0.45, 0.7, t) * off;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 2.4 * (1 - Math.pow(1 - u, 2)) + 0.3;
        const R = 11 * Math.pow(1 - u, 1.4) + 0.05;
        const top = [Math.cos(a) * R * 1.6, 40, Math.sin(a) * R * 1.6];
        const bot = [Math.cos(a) * R * 0.34, 0.42, Math.sin(a) * R * 0.34];
        const q = g * (0.8 + 0.2 * FX.noise1(t * 11 + i * 5, 4));
        const own = [1.0, 0.55, 0.75][i];
        dusty(lerp3(bot, top, 0.55), bot, 0.0055, [0.3 * q * own, 0.95 * q * own, 2.1 * q * own], 5, 44, 61 + i * 3);
        seg.push(bot, [bot[0], bot[1] + 0.001, bot[2]], 0.04, 0.04, [1.6 * q, 4 * q, 7.5 * q], 6);
      }
    }
    const gk = Math.max(k * (0.4 + 1.6 * c * c), t > 2.14 ? 0.12 : 0);
    const gr = 0.03 + 0.09 * c * c * off;
    seg.push([0, 1.9, 0], [0, 1.901, 0], gr, gr, [2.6 * gk, 5.2 * gk, 8 * gk], 9);
  }

  function buildLights(seg, t, wreck) {
    const dim = 1 - 0.92 * smoothstep(2.14, 2.2, t) * (1 - smoothstep(T_IMPACT, T_IMPACT + 0.3, t));
    if (t < T_IMPACT) {
      const fl = t > 1.6 ? (FX.noise1(t * 40, 21) > -0.2 ? 1 : 0.15) : 1;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + TAU / 16;
        const p = [Math.cos(a) * 4.3, 0.52, Math.sin(a) * 4.3];
        const k = dim * fl * (0.8 + 0.2 * Math.sin(t * 6 + i * 2));
        seg.push(p, [p[0], p[1] + 0.001, p[2]], 0.04, 0.04, [5 * k, 2.3 * k, 0.45 * k], 5);
      }
    }
    const beacon = (Math.sin(t * 4.2) > 0.2 ? 1 : 0.12) * dim;
    const th = toppleAt(t - T_IMPACT), lit = beacon * (1 - smoothstep(0.2, 0.3, th));
    const tip = [-12.8 + TOPPLE_DIR[0] * 7.72 * Math.sin(th), 7.72 * Math.cos(th), -5.0 + TOPPLE_DIR[1] * 7.72 * Math.sin(th)];
    seg.push(tip, [tip[0], tip[1] + 0.001, tip[2]], 0.07, 0.07, [7 * lit, 0.45 * lit, 0.2 * lit], 6);
    const lean = 0.11 * wreck;
    const bx = 12.6 + Math.sin(lean) * 9.32, by = Math.cos(lean) * 9.32;
    const b2 = Math.max(1.12 * dim - beacon, 0.1) * (t > T_IMPACT + 0.2 && FX.noise1(t * 9, 4) < 0.1 ? 0.15 : 1);
    seg.push([bx, by, -8.0], [bx, by + 0.001, -8.0], 0.075, 0.075, [7 * b2, 0.45 * b2, 0.2 * b2], 6);
  }

  function envelope(t) {
    const age = t - T_IMPACT;
    const on = t >= T_IMPACT && t < T_DEAD + 0.02;
    const collapse = sat((t - T_OFF) / (T_DEAD - T_OFF));
    const stumble = (c, w) => Math.exp(-(((collapse - c) / w) ** 2));
    const fade = collapse <= 0 ? 1 : Math.pow(1 - collapse, 1.4) * (1 - 0.18 * stumble(0.2, 0.06) - 0.2 * stumble(0.52, 0.07));
    const flick = 1 + 0.06 * FX.noise1(t * 26, 5);
    const pinch = Math.exp(-(((t - (T_ESC - 0.17)) / 0.15) ** 2));
    const surge = smoothstep(T_ESC - 0.02, T_ESC + 0.07, t) * Math.exp(-Math.max(t - T_ESC, 0) * 1.25);
    const breathe = 1 + 0.06 * Math.sin(age * 4.1) + 0.04 * Math.sin(age * 9.7 + 1.0);
    const grow = smoothstep(0.0, 0.058, age);
    const width = on ? 1.14 * (0.74 + 0.26 * grow) * (1 + 0.2 * Math.exp(-Math.max(age, 0) * 2.6)) * (1 - 0.6 * smoothstep(0, 1, collapse)) * flick * breathe * (1 - 0.5 * pinch) * (1 + 0.55 * surge) : 0;
    const power = on ? (1 + 0.5 * Math.exp(-Math.max(age, 0) * 16) + 0.35 * Math.exp(-Math.max(age, 0) * 3.5) + 0.3 * surge - 0.12 * pinch) * fade * (2 - flick) : 0;
    const charge = t < T_IMPACT ? smoothstep(0.3, 2.2, t) : 0;
    const off = 1 - smoothstep(2.14, 2.2, t);
    const glint = t < T_IMPACT ? charge * charge * (0.9 + 0.2 * FX.noise1(t * 33, 8)) * off : 0;
    const crater = 0.28 * smoothstep(T_IMPACT - 0.006, T_IMPACT + 0.07, t) + 0.72 * smoothstep(T_IMPACT + 0.03, T_IMPACT + 0.48, t);
    const heat = crater * (t < T_OFF ? 1 : Math.exp(-(t - T_OFF) * 0.17));
    const beamLight = on ? Math.min(power * (0.35 + 0.65 * width), 1.25) : 0;
    const wreck = smoothstep(T_IMPACT, T_IMPACT + 0.3, t);
    const descent = t >= T_STRIKE && t < T_IMPACT ? sat((t - T_STRIKE) / (T_IMPACT - T_STRIKE)) : 0;
    return { age, on, collapse, width, power, charge, crater, heat, glint, beamLight, wreck, descent };
  }
  const exposureAt = (t) => {
    const age = t - T_IMPACT;
    if (age < 0) return lerp(1.0 - 0.06 * smoothstep(2.14, 2.26, t), 0.72, smoothstep(2.27, 2.4, t));
    return (0.63 + 0.1 * (1 - Math.exp(-2.0 * age)) + 0.26 * smoothstep(T_OFF, 7.4, t)) * (1 + 0.1 * Math.exp(-30.0 * age));
  };
  const gainAt = () => 1;

  const SURGES = [[2.86, 1.0, 0.6, 0.5], [3.27, 0.75, 3.6, -0.45], [3.75, 1.0, 2.1, 0.6], [4.42, 1.7, 5.1, -0.5], [4.93, 1.0, 1.2, 0.45], [5.36, 0.8, 4.4, -0.6], [5.95, 1.2, 0.2, 0.5]];
  function surgeData(t, out) {
    out.fill(0);
    let n = 0;
    for (const [t0, s, head, tilt] of SURGES) {
      const y = (t0 - t) * 22;
      if (y > 30 || y < -1.5 || n >= 5) continue;
      out.set([y, s * (y < 0 ? Math.exp(y * 1.5) : 1), head + (t - t0) * 2.5, tilt], n * 4);
      n++;
    }
    return out;
  }

  const LINE_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aA;
layout(location = 1) in vec3 aB;
layout(location = 2) in vec4 aQ;
layout(location = 3) in vec4 aC;
uniform float uTime;
out vec3 vPos, vSide, vToCam;
out float vD, vR, vAlong, vHalf;
out vec4 vC;
${TOPPLE_GLSL}
void main(){
  vec3 p = aA;
  float kind = aQ.x;
  if (kind < 0.5){
    float age = uTime - ${T_IMPACT.toFixed(3)} - length(p.xz) / 343.0;
    float swing = age > 0.0 ? sin(age * 7.3 + p.z * 0.05) * exp(-age * 0.75) * smoothstep(0.0, 0.08, age) : 0.0;
    vec3 out_ = normalize(vec3(p.x, 0.0, p.z) + 1e-4);
    p += out_ * swing * aQ.w * 0.55 / (1.0 + length(p.xz) * 0.012);
  } else {
    float age = uTime - ${T_IMPACT.toFixed(3)}, a = age - 0.04;
    float shiver = a > 0.0 ? exp(-2.6 * a) * sin(6.2832 * 6.5 * a) : 0.0;
    float lean = kind < 1.5 ? 0.008 * shiver : 0.11 * smoothstep(0.0, 0.3, age) + 0.012 * shiver;
    float h = kind < 1.5 ? 5.6 : 6.6;
    float th = kind < 1.5 ? mastTopple(age) : 0.0;
    if (th > 0.0){
      vec2 away = normalize(-aB.xz + 1e-5);
      vec3 base = vec3(-12.8, 0.0, -5.0), peg = base + vec3(away.x * 3.2, 0.04, away.y * 3.2);
      bool slack = dot(away, TOPPLE_DIR.xz) > 0.5;
      float a = slack ? th : min(th, 0.25), u = aQ.w;
      vec3 top = base + (TOPPLE_DIR * sin(a) + vec3(0.0, cos(a), 0.0)) * h;
      vec3 q = mix(peg, top, u);
      q.y -= 0.16 * u * (1.0 - u);
      float drop;
      if (slack){
        float L0 = length(vec2(3.2, h)), L1 = length(top - peg);
        drop = 2.0 * sqrt(max(L0 * L0 - L1 * L1, 0.0)) * u * (1.0 - u);
      } else {
        float fall = max(age - ${(2.62).toFixed(2)}, 0.0);
        drop = 7.8 * fall * fall * u;
      }
      float down = clamp(drop / max(q.y - 0.035, 0.05), 0.0, 1.0);
      q.y = max(q.y - drop, 0.035);
      q.xz += vec2(sin(u * 9.0), sin(u * 13.0 + 1.0)) * 0.9 * u * (1.0 - u) * down;
      p = q;
    }
    else if (kind < 2.5 || age < 0.1) p += vec3(sin(lean) * h, (cos(lean) - 1.0) * h, 0.0) * aQ.w;
    else {
      float fall = age - 0.1, drop = 4.9 * fall * fall * aQ.w * 1.6, y0 = p.y;
      p.y = max(y0 - drop, 0.035);
      float down = clamp(drop / max(y0 - 0.035, 0.05), 0.0, 1.0);
      p.xz += vec2(sin(aQ.w * 9.0), sin(aQ.w * 13.0 + 1.0)) * 0.9 * aQ.w * (1.0 - aQ.w) * down;
    }
  }
  vec3 t = normalize(aB), toCam = normalize(uCamPos - p);
  vec3 side = normalize(cross(t, toCam));
  float px = (uViewProj * vec4(p, 1.0)).w * 2.0 / (length(vec3(uViewProj[0][1], uViewProj[1][1], uViewProj[2][1])) * uViewport.y);
  vR = aQ.z / px;
  vHalf = max(vR, 0.5) + 1.0;
  vD = aQ.y * vHalf;
  p += side * aQ.y * vHalf * px;
  vPos = p; vSide = side; vToCam = toCam; vC = aC;
  vAlong = dot(aA, t);
  gl_Position = uViewProj * vec4(p, 1.0);
}`;
  const LINE_FS = `
#include <worldlight>
#include <noisetex>
in vec3 vPos, vSide, vToCam;
in float vD, vR, vAlong, vHalf;
in vec4 vC;
out vec4 o;
void main(){
  float cover = clamp((min(vD + 0.75, vR) - max(vD - 0.75, -vR)) / 1.5, 0.0, 1.0);
  if (cover <= 0.001) discard;
  float u = clamp(vD / max(vR, 0.5), -1.0, 1.0);
  vec3 v = normalize(vToCam);
  u = mix(0.45 * sign(dot(vSide, uWSunDir)), u, smoothstep(0.7, 1.6, vR));
  vec3 n = normalize(vSide * u + v * sqrt(max(1.0 - u * u, 0.0)));
  vec3 alb = vC.rgb;
  if (vC.a > 0.7) alb *= 0.65 + 0.8 * textureLod(uNoise, vec3(u * 0.35 + vPos.x * 0.7, vAlong * 0.12, vPos.z * 0.7), 0.0).b
                       * (0.7 + 0.6 * textureLod(uNoise, vec3(u * 1.7, vAlong * 0.6, 0.3), 0.0).b);
  Surface s = Surface(alb, n, 0.5, vC.a, 1.0, vC.a < 0.4 ? 0.6 : 0.0);
  vec3 col = fxWorldLight(s, vPos, v, fxSunShadow(vPos, n));
  o = vec4(fxAtmos(col, uCamPos, vPos), cover);
}`;
  FX.worldItem('beamPowerLine', {
    order: 2.2,
    create: (world) => {
      const G = world.G, gl = G.gl;
      const A = [], B = [], Q = [], C = [], idx = [];
      const ribbon = (pts, r, col, rough, swing = null, kind = 0) => {
        const n = A.length / 3;
        pts.forEach((p, i) => {
          const t = v3.sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]);
          const rad = Array.isArray(r) ? r[i] : r;
          for (const side of [-1, 1]) { A.push(...p); B.push(...t); Q.push(kind, side, rad, swing ? swing[i] : 0); C.push(...col, rough); }
        });
        for (let i = 0; i + 1 < pts.length; i++) { const a = n + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
      };
      const seg = (a, b, r, col, rough) => ribbon([a, b], r, col, rough);
      const WOOD = [0.085, 0.052, 0.033], GLASS = [0.05, 0.12, 0.11], WIRE = [0.09, 0.07, 0.055];
      const ground = ([x, z]) => world.heightAt(x, z);
      const heads = POLES.map((p, i) => {
        const prev = POLES[Math.max(0, i - 1)], next = POLES[Math.min(POLES.length - 1, i + 1)];
        const dir = v3.norm([next[0] - prev[0], 0, next[1] - prev[1]]), across = [-dir[2], 0, dir[0]];
        const lx = (FX.noise1(i * 1.7, 41) * 0.03), lz = (FX.noise1(i * 2.3, 43) * 0.03);
        const base = [p[0], ground(p) - 0.3, p[1]], top = [p[0] + lx * POLE_H, ground(p) + POLE_H, p[1] + lz * POLE_H];
        const at = (f) => v3.add(base, v3.scale(v3.sub(top, base), f));
        ribbon([0, 0.25, 0.5, 0.75, 1].map(at), [0.15, 0.138, 0.126, 0.114, 0.1], WOOD, 0.9);
        const arm = at(0.962), a0 = v3.add(arm, v3.scale(across, -0.98)), a1 = v3.add(arm, v3.scale(across, 0.98));
        seg(a0, a1, 0.085, WOOD, 0.85);
        const low = at(0.905);
        seg(low, v3.add(arm, v3.scale(across, -0.48)), 0.022, WOOD, 0.85);
        seg(low, v3.add(arm, v3.scale(across, 0.48)), 0.022, WOOD, 0.85);
        const pins = [-0.84, 0, 0.84].map((k) => {
          const c = k === 0 ? v3.add(top, [0, 0.04, 0]) : v3.add(arm, v3.add(v3.scale(across, k), [0, 0.06, 0]));
          seg(c, v3.add(c, [0, 0.15, 0]), 0.042, GLASS, 0.12);
          return v3.add(c, [0, 0.13, 0]);
        });
        if (i === 0) {
          const c = v3.add(at(0.8), v3.scale(across, 0.34));
          seg(c, v3.add(c, [0, 0.72, 0]), 0.25, [0.17, 0.18, 0.18], 0.45);
          seg(v3.add(c, [0, 0.72, 0]), v3.add(c, [0, 0.8, 0]), 0.2, [0.1, 0.1, 0.1], 0.5);
        }
        return { pins, top, at };
      });
      const span = (p, q, sag, r, seed) => {
        const n = 16, us = Array.from({ length: n + 1 }, (_, k) => k / n);
        const pts = us.map((u) => { const m = v3.add(p, v3.scale(v3.sub(q, p), u)); return [m[0], m[1] - 4 * sag * u * (1 - u), m[2]]; });
        ribbon(pts, r, WIRE, 0.3, us.map((u) => Math.sin(Math.PI * u) * seed));
      };
      for (let i = 0; i + 1 < heads.length; i++) heads[i].pins.forEach((p, k) => span(p, heads[i + 1].pins[k], 0.42 + 0.16 * FX.noise1(i * 3.1 + k, 47), 0.017, 0.7 + 0.3 * FX.noise1(i + k * 5.3, 53)));
      const guy = (base, h, az, reach, kind) => {
        const peg = [base[0] + Math.cos(az) * reach, 0.04, base[2] + Math.sin(az) * reach], top = [base[0], h, base[2]];
        const us = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
        ribbon(us.map((u) => { const m = v3.add(peg, v3.scale(v3.sub(top, peg), u)); return [m[0], m[1] - 0.16 * u * (1 - u), m[2]]; }), 0.016, WIRE, 0.45, us, kind);
        seg(peg, v3.add(peg, [0, 0.16, 0]), 0.035, [0.05, 0.045, 0.04], 0.6);
      };
      for (const az of [3.6, 1.75, -0.35]) guy([-12.8, 0, -5.0], 5.6, az, 3.2, 1);
      for (const az of [1.2, 2.8]) guy([12.6, 0, -8.0], 6.6, az, 3.55, 2);
      guy([12.6, 0, -8.0], 6.6, -0.9, 3.4, 3);
      span(heads[0].pins[0], [-11.9, 3.25, -8.2], 0.32, 0.009, 0.6);
      span(heads[0].pins[1], [-11.9, 3.15, -8.6], 0.4, 0.009, 0.5);

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = (data, size, loc) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      };
      buf(A, 3, 0); buf(B, 3, 1); buf(Q, 4, 2); buf(C, 4, 3);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const prog = G.program(world.defines + LINE_FS, { vs: world.defines + LINE_VS, name: 'beam/power-line' });
      return {
        draw(w, f) {
          G.bind(f.scene);
          G.setState({ depthTest: true, depthWrite: true, blend: 'alpha' });
          G.use(prog, { ...f.camera.uniforms(f.width, f.height), ...w.uniforms(), uTime: f.time });
          gl.bindVertexArray(vao);
          gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
          gl.bindVertexArray(null);
          G.setState({});
        },
      };
    },
  });

  const LAND_SHADE = `
#include <common>
#include <camera>
#include <scenedepth>
uniform sampler2D uTFar;
uniform vec3 uTFarMap, uSunL;
uniform vec4 uFogL;
uniform float uBeam;
uniform float uFill;
out vec4 o;
float hAt(vec2 xz){
  ivec2 size = textureSize(uTFar, 0);
  vec2 t = (xz - uTFarMap.xy) / uTFarMap.z * vec2(size) - 0.5;
  ivec2 i = ivec2(floor(t)), lim = size - 1;
  vec2 f = t - vec2(i);
  float a = texelFetch(uTFar, clamp(i, ivec2(0), lim), 0).r, b = texelFetch(uTFar, clamp(i + ivec2(1, 0), ivec2(0), lim), 0).r;
  float c = texelFetch(uTFar, clamp(i + ivec2(0, 1), ivec2(0), lim), 0).r, d = texelFetch(uTFar, clamp(i + ivec2(1, 1), ivec2(0), lim), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
void main(){
  o = vec4(1.0);
  float dist = sceneDistance(gl_FragCoord.xy / uViewport);
  vec3 rd = rayDir(gl_FragCoord.xy), p = uCamPos + rd * dist;
  float r = length(p.xz);
  if (uFill > 0.5){
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    float jump = max(abs(dFdx(dist)), abs(dFdy(dist)));
    o = vec4(0.0);
    if (dist > 420.0 || r < 20.0 || p.y > 90.0 || jump > 0.5 + 0.03 * dist) return;
    if (dot(n, rd) > 0.0) n = -n;
    float facing = saturate((dot(n, normalize(vec3(-p.x / r, 0.35, -p.z / r))) - 0.15) * 1.2);
    float air = min(1.0 - exp(-uFogL.x * exp(-uFogL.y * (max(p.y, 0.0) - uFogL.z)) * dist), uFogL.w);
    o = vec4(vec3(0.05, 0.13, 0.46) * (uBeam / 30.0) * 6.0 / (r + 15.0) * facing * smoothstep(20.0, 40.0, r) * (1.0 - air), 0.0);
    return;
  }
  if (dist > 500.0) return;
  if (r < 21.0 || r > 190.0 || p.y > 27.0) return;
  float h0 = hAt(p.xz), lit = 1.0;
  ivec2 lim = textureSize(uTFar, 0) - 1, ci = ivec2((p.xz - uTFarMap.xy) / uTFarMap.z * vec2(lim + 1));
  vec3 n = normalize(vec3(texelFetch(uTFar, clamp(ci - ivec2(1, 0), ivec2(0), lim), 0).r - texelFetch(uTFar, clamp(ci + ivec2(1, 0), ivec2(0), lim), 0).r,
    2.0 * uTFarMap.z / float(lim.x + 1), texelFetch(uTFar, clamp(ci - ivec2(0, 1), ivec2(0), lim), 0).r - texelFetch(uTFar, clamp(ci + ivec2(0, 1), ivec2(0), lim), 0).r));
  if (n.y < 0.82 || (p.y - h0 >= 1.2 && dist > 90.0)) return;
  if (p.y - h0 < 1.2) lit = smoothstep(-0.02, 0.2, dot(n, uSunL));
  if (lit <= 0.0) return;
  vec2 dir = uSunL.xz;
  float hl = length(dir);
  dir /= hl;
  float rise = uSunL.y / hl, t = 3.0, sh = 1.0, y0 = max(p.y, h0) + 0.8 + dist * 0.004;
  for (int i = 0; i < 12; i++){
    float ry = y0 + rise * t;
    if (ry > 28.0) break;
    sh = min(sh, saturate(0.5 + (ry - hAt(p.xz + dir * t)) / (0.07 * t + 0.6)));
    if (sh <= 0.0) break;
    t = t * 1.3 + 1.4;
  }
  float k = (1.0 - sh) * lit * smoothstep(21.0, 30.0, r) * (1.0 - smoothstep(145.0, 190.0, r));
  k *= 1.0 - 0.6 * saturate(uBeam / 28.0) * smoothstep(120.0, 35.0, r);
  k *= smoothstep(2.4, 4.5, length((p - vec3(-54.8, 11.4, -102.7)) * vec3(1.0, 1.6, 1.0)));
  float air = min(1.0 - exp(-uFogL.x * exp(-uFogL.y * (max(p.y, 0.0) - uFogL.z)) * dist), uFogL.w);
  o = vec4(mix(vec3(1.0), vec3(0.4, 0.5, 0.74), k * (1.0 - air)), 1.0);
}`;
  FX.worldItem('beamLandShade', {
    order: 4,
    create: (world) => {
      const G = world.G, gl = G.gl, prog = G.program(LAND_SHADE, { name: 'beam/land-shade' });
      return {
        landShade: true,
        draw(w, f) {
          if (!w.terrain) return;
          G.bind(f.hdr);
          G.setState({ blend: 'premult' });
          gl.blendFunc(gl.DST_COLOR, gl.ZERO);
          const u = { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uTFar: w.terrain.far.tex, uTFarMap: w.terrain.far.map, uSunL: v3.norm(w.look.sunDir), uFogL: w.look.fog, uBeam: w.beamPow || 0 };
          G.use(prog, { ...u, uFill: 0 });
          gl.bindVertexArray(G.vao);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          if (w.beamPow > 0.01) {
            gl.blendFunc(gl.ONE, gl.ONE);
            G.use(prog, { ...u, uFill: 1 });
            gl.bindVertexArray(G.vao);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
          }
          gl.bindVertexArray(null);
          G.setState({});
        },
      };
    },
  });

  const along = (dx, dz) => Math.atan2(-dz, dx);
  const CLEAR = [[0, 0, 9.5, 0], [-9.5, -1, 4.5, 0], [8.6, -2.5, 4.2, 0], [12.7, 7.1, 2.4, 0], [-12.9, 6.6, 2.6, 0], [-12.5, -8, 3.5, 0], [11.6, -10.5, 3.2, 0], [-5.5, 4.5, 2.6, 0]];
  const AMB_SKY = [0.16, 0.19, 0.25];
  const worldOptions = (ctx, uniforms, cast, grid) => ({
    preset: 'dusk', shadowRadius: 25, lightShadows: { size: ctx.pick({ low: 384, medium: 512, high: 512, ultra: 768 }) },
    sky: {
      sunDir: [-0.74, 0.17, -0.5], sun: [3.95, 1.97, 0.72], ambSky: AMB_SKY, ambGround: [0.21, 0.122, 0.07],
      top: [0.008, 0.042, 0.135], horizon: [0.15, 0.1, 0.17], sunHorizon: [1.15, 0.4, 0.07], band: [0.065, 0.02, 0.04],
      stars: 0, cloudSeed: 9,
      air: { haze: 2.0, dust: 1, warm: 0.9, elevation: 2.6, albedo: 0.28, gain: 0.42 }, weather: { kind: 'cumulus', cover: 0.36, seed: 1, high: 0.55 },
      ridge: [0.062, 0.0, 0.0, 0.64], ridgeStyle: 'mesa', ridgeCol: [0.07, 0.028, 0.026], snow: 0, forest: 0, lakes: 0, rockAlb: 0.85,
      plain: [0.3, 0.18, 0.085], plainB: [0.2, 0.12, 0.065], cloudType: 'stratocu', clouds: 0.3, cloudBank: 0, cirrus: 0.5, cloudScale: 0.75, fog: [0.0028, 0.09, 0, 0.82], shafts: 0.35,
    },
    materials: ['concrete', 'metalplate', 'rust', 'sandstone'],
    terrain: {
      size: 560, inner: 30, height: HEIGHT, mapRes: 640, grid,
      layers: { base: 'sand', patch: 'hardpan', cliff: 'sandstone' },
      patch: [0.075, -0.02, 0.045], cliff: [0.62, 0.84], scale: [1.25, 1.0, 2.6, 1], macro: 0.22,
      displace: DISPLACE, mod: GROUND_MOD, uniforms,
    },
    rocks: {
      style: 'sandstone', cover: 'sand', coverAmount: 0.22, stage: 10, seed: 7,
      place: [
        { kind: 'cliff', pos: [-36, -36], scale: 8.5, yaw: 0.75, sink: 0.16, variant: 1 }, { kind: 'cliff', pos: [-46, -20], scale: 7.0, yaw: 1.25, sink: 0.2 },
        { kind: 'cliff', pos: [31, -42], scale: 9.5, yaw: -0.55, sink: 0.14 }, { kind: 'cliff', pos: [44, -27], scale: 8.0, yaw: 2.0, sink: 0.18, variant: 0 },
        { kind: 'outcrop', pos: [-24, -17], scale: 3.3, yaw: 2.35, apron: false, talus: false }, { kind: 'outcrop', pos: [23, -21], scale: 3.8, yaw: -0.2, variant: 1 },
        { kind: 'outcrop', pos: [25, 3], scale: 2.6, yaw: -1.6 }, { kind: 'outcrop', pos: [-25, 6], scale: 2.4, yaw: 1.4 },
        { kind: 'boulder', pos: [-13.4, 14.2], scale: 1.15, yaw: 0.6 }, { kind: 'boulder', pos: [-11.6, 15.8], scale: 0.5 },
        { kind: 'slab', pos: [11.8, 14.4], scale: 1.2, yaw: 2.2 }, { kind: 'boulder', pos: [14.3, 12.6], scale: 0.85, yaw: 1.7 },
        { kind: 'slab', pos: [5.6, 12.6], scale: 0.4, yaw: 2.3, sink: 0.4 }, { kind: 'stone', pos: [5.2, 12.1], scale: 0.16, yaw: 0.4 },
        { kind: 'stone', pos: [6.15, 13.0], scale: 0.12, yaw: 2.0 }, { kind: 'boulder', pos: [-4.6, 13.6], scale: 0.4 },
        { kind: 'slab', pos: [-22.4, -46.7], scale: 0.84, yaw: -2.44, sink: 0.37, apron: false, talus: false}, {kind: 'slab', pos: [-24.7, -45.6], scale: 1.39, yaw: -3.02, sink: 0.3, apron: false, talus: false}, {kind: 'stone', pos: [-24.0, -43.6], scale: 0.33, yaw: 2.85, sink: 0.35, apron: false, talus: false},
        {kind: 'stone', pos: [-23.0, -41.7], scale: 0.25, yaw: 4.21, sink: 0.35, apron: false, talus: false}, {kind: 'slab', pos: [-28.7, -45.6], scale: 0.24, yaw: -2.48, sink: 0.43, apron: false, talus: false}, {kind: 'block', pos: [-32.9, -46.4], scale: 0.71, yaw: -2.95, sink: 0.46, apron: false, talus: false},
        {kind: 'block', pos: [-31.3, -44.7], scale: 0.19, yaw: 5.94, sink: 0.35, apron: false, talus: false}, {kind: 'stone', pos: [-30.6, -43.6], scale: 0.3, yaw: 1.07, sink: 0.35, apron: false, talus: false}, {kind: 'block', pos: [-36.9, -46.9], scale: 0.73, yaw: -2.59, sink: 0.41, apron: false, talus: false},
        {kind: 'stone', pos: [-35.4, -42.9], scale: 0.26, yaw: 5.95, sink: 0.35, apron: false, talus: false}, {kind: 'block', pos: [-39.7, -44.1], scale: 0.83, yaw: -2.54, sink: 0.32, apron: false, talus: false}, {kind: 'stone', pos: [-39.6, -40.7], scale: 0.43, yaw: 3.87, sink: 0.35, apron: false, talus: false},
        {kind: 'block', pos: [-38.6, -41.8], scale: 0.48, yaw: 0.64, sink: 0.35, apron: false, talus: false}, {kind: 'slab', pos: [-42.1, -42.4], scale: 0.89, yaw: -2.48, sink: 0.48, apron: false, talus: false}, {kind: 'stone', pos: [-41.9, -40.4], scale: 0.25, yaw: 0.49, sink: 0.35, apron: false, talus: false},
        {kind: 'stone', pos: [-41.6, -39.8], scale: 0.21, yaw: 5.47, sink: 0.35, apron: false, talus: false}, {kind: 'slab', pos: [-45.2, -41.1], scale: 0.85, yaw: -2.68, sink: 0.49, apron: false, talus: false}, {kind: 'stone', pos: [-43.0, -38.6], scale: 0.22, yaw: 4.38, sink: 0.35, apron: false, talus: false},
        {kind: 'slab', pos: [15.3, -59.8], scale: 1.13, yaw: -0.14, sink: 0.46, apron: false, talus: false}, {kind: 'stone', pos: [14.0, -58.0], scale: 0.18, yaw: 0.45, sink: 0.35, apron: false, talus: false}, {kind: 'stone', pos: [14.5, -55.6], scale: 0.45, yaw: 4.88, sink: 0.35, apron: false, talus: false},
        {kind: 'slab', pos: [18.7, -59.6], scale: 0.9, yaw: -0.36, sink: 0.45, apron: false, talus: false}, {kind: 'block', pos: [17.2, -58.1], scale: 0.21, yaw: 1.24, sink: 0.35, apron: false, talus: false}, {kind: 'stone', pos: [16.8, -58.3], scale: 0.52, yaw: 4.37, sink: 0.35, apron: false, talus: false},
        {kind: 'slab', pos: [20.8, -57.0], scale: 1.38, yaw: -0.12, sink: 0.4, apron: false, talus: false}, {kind: 'block', pos: [18.9, -55.6], scale: 0.26, yaw: 0.94, sink: 0.35, apron: false, talus: false}, {kind: 'slab', pos: [23.1, -54.9], scale: 1.08, yaw: -0.51, sink: 0.5, apron: false, talus: false},
        {kind: 'block', pos: [21.1, -52.9], scale: 0.34, yaw: 4.83, sink: 0.35, apron: false, talus: false}, {kind: 'block', pos: [21.9, -52.3], scale: 0.3, yaw: 3.43, sink: 0.35, apron: false, talus: false}, {kind: 'block', pos: [25.7, -53.0], scale: 0.45, yaw: -0.63, sink: 0.44, apron: false, talus: false},
        {kind: 'block', pos: [28.8, -52.3], scale: 0.61, yaw: -0.41, sink: 0.47, apron: false, talus: false}, {kind: 'slab', pos: [30.8, -51.5], scale: 0.94, yaw: -0.22, sink: 0.34, apron: false, talus: false}, {kind: 'stone', pos: [30.9, -44.7], scale: 0.36, yaw: 3.07, sink: 0.35, apron: false, talus: false},
        {kind: 'stone', pos: [31.8, -44.3], scale: 0.2, yaw: 1.16, sink: 0.35, apron: false, talus: false}, {kind: 'slab', pos: [-52.2, -28.5], scale: 1.34, yaw: -1.98, sink: 0.43, apron: false, talus: false}, {kind: 'slab', pos: [-53.8, -24.8], scale: 0.86, yaw: -2.11, sink: 0.35, apron: false, talus: false},
        {kind: 'slab', pos: [-55.3, -21.2], scale: 1.39, yaw: -2.35, sink: 0.48, apron: false, talus: false}, {kind: 'stone', pos: [-51.0, -19.3], scale: 0.51, yaw: 5.04, sink: 0.35, apron: false, talus: false}, {kind: 'stone', pos: [-53.0, -17.5], scale: 0.23, yaw: 4.27, sink: 0.35, apron: false, talus: false},
        {kind: 'slab', pos: [-56.6, -19.3], scale: 1.34, yaw: -2.45, sink: 0.48, apron: false, talus: false}, {kind: 'slab', pos: [-60.8, -18.2], scale: 0.98, yaw: -2.11, sink: 0.46, apron: false, talus: false}, {kind: 'slab', pos: [-64.4, -17.5], scale: 1.39, yaw: -2.1, sink: 0.45, apron: false, talus: false},
        {kind: 'slab', pos: [26.7, -73.7], scale: 0.71, yaw: -0.01, sink: 0.33, apron: false, talus: false}, {kind: 'block', pos: [29.2, -71.3], scale: 0.78, yaw: -0.61, sink: 0.49, apron: false, talus: false}, {kind: 'slab', pos: [31.6, -71.0], scale: 1.4, yaw: -0.17, sink: 0.45, apron: false, talus: false},
        {kind: 'slab', pos: [34.7, -69.8], scale: 0.93, yaw: -0.1, sink: 0.35, apron: false, talus: false}, {kind: 'stone', pos: [35.2, -66.4], scale: 0.53, yaw: 4.53, sink: 0.35, apron: false, talus: false}, {kind: 'block', pos: [34.2, -65.8], scale: 0.43, yaw: 6.25, sink: 0.35, apron: false, talus: false},
        {kind: 'slab', pos: [37.7, -67.8], scale: 1.49, yaw: -0.07, sink: 0.45, apron: false, talus: false}, {kind: 'slab', pos: [39.6, -65.9], scale: 0.94, yaw: -0.15, sink: 0.41, apron: false, talus: false}, {kind: 'stone', pos: [37.7, -63.5], scale: 0.44, yaw: 3.41, sink: 0.35, apron: false, talus: false },
      ],
      avoid: ROAD_KEEP,
      scatter: [
        { kind: 'stone', count: 60, ring: [9, 30], scale: [0.07, 0.32], bias: 2.2, cluster: 3, spread: 2.4 },
        { kind: 'scree', count: 260, ring: [7.5, 26], scale: [0.022, 0.1], bias: 2.0, cluster: 8, spread: 5 },
        { kind: 'block', count: 12, ring: [17, 34], scale: [0.45, 0.9], cluster: 3, sink: 0.4 },
        { kind: 'boulder', count: 12, ring: [20, 40], scale: [0.5, 1.8], cluster: 3 },
        { kind: 'block', count: 34, ring: [27, 60], scale: [0.5, 1.2], cluster: 5, spread: 3.4, sink: 0.4 },
      ],
    },
    props: {
      stage: 6, emit: 0, seed: 5, dirt: 0.85,
      place: [
        { kind: 'tank', type: 'vertical', pos: [-8.1, -2.4], scale: 0.79, yaw: 0.5, color: 'white' },
        { kind: 'tank', type: 'vertical', pos: [-10.6, 1.3], scale: 0.62, yaw: 1.3, color: 'orange' },
        { kind: 'tank', type: 'horizontal', pos: [7.8, -4.6], scale: 0.85, yaw: along(-2.8, -1.0), color: 'white' },
        { kind: 'container', pos: [12.7, 7.1], scale: 0.6, yaw: -0.8, color: 'red' },
        { kind: 'container', pos: [-12.9, 6.6], scale: 0.54, yaw: 0.55, color: 'blue', stack: 2, cover: 'sand', coverAmount: 0.15 },
        { kind: 'pipe', pos: [0, 0], points: [[-7.3, -2.2], [-5.6, -1.7], [-3.9, -1.3]], radius: 0.15, height: 0.42, color: 'yellow' },
        { kind: 'barrel', type: 'steel', pos: [-6.7, 4.4], count: 5, color: 'orange', toppled: 0.2 },
        { kind: 'barrel', type: 'steel', pos: [10.6, -1.9], count: 3, color: 'blue' },
        { kind: 'crate', pos: [-9.8, 5.6], stack: 3, yaw: 0.4 }, { kind: 'crate', pos: [12.6, 0.8], stack: 2, yaw: -0.35 },
        { kind: 'barrier', pos: [-9.2, 8.6], yaw: 0.25, count: 3, style: 'hazard', ragged: true },
        { kind: 'barrier', pos: [9.6, 9.4], yaw: -0.66, count: 3, style: 'hazard', ragged: true },
        { kind: 'fence', type: 'wire', pos: [0, 0], path: [[-16.8, 9.8], [-17.5, 0], [-17, -9], [-13, -13]], height: 1.25 },
        { kind: 'fence', type: 'timber', pos: [0, 0], path: [[15.5, 9.5], [17.5, 1], [16.5, -7], [14.5, -13]], height: 1.25 },
      ],
    },
    clutter: { center: [0, 13], radius: 17, count: 3200, size: [0.05, 0.24], stone: 'sandstone', seed: 29, avoid: [[0, 0, 5]] },
    grass: { species: 'savanna', density: 0.36, blades: 34, clump: 0.2, height: [0.22, 0.68], cluster: 0.85, clearing: CLEAR, mask: vegMask, paths: VEG_PATHS, seed: 3 },
    plants: { set: 'desert', density: 1.15, clearing: CLEAR, mask: vegMask, paths: VEG_PATHS, maxDist: 62 },
    ...(GROVES.length ? { trees: { species: { juniper: 1 }, spacing: 0, positions: GROVES, moss: 0, seed: 11, tint: [1.5, 1.45, 1.22] } } : {}),
    beamShadow: { cast },
    beamLandShade: {},
    beamPowerLine: {},
  });

  const VEG_PATCHES = [];
  JET.forEach(([a, , s, reach], j) => {
    for (let k = 0; k < 2; k++) {
      const off = a + (k ? 0.17 : -0.09) * (j % 2 ? 1 : -1), r = 9.6 + k * (2.4 + reach * 0.55);
      VEG_PATCHES.push({ pos: [Math.cos(off) * r, Math.sin(off) * r], radius: (1.3 + 1.7 * s) * (k ? 0.75 : 1), dir: [Math.cos(a), Math.sin(a)], seed: j * 2 + k + 3, strength: s, delay: 0.16 + k * 0.2 });
    }
  });

  BURNS.forEach(([x, z, a], i) => VEG_PATCHES.push({ pos: [x, z], radius: 1.9 - 0.15 * i, dir: [Math.cos(a), Math.sin(a)], seed: 17 + i, strength: 1, ember: 0.025, delay: 0.22 + 0.09 * i }));

  FX.register({
    id: 'beam',
    title: 'Ion cannon',
    order: 7,
    blurb: 'An orbital beam strikes a desert outpost under the mesas at dusk: charge, a ray-marched plasma column, a molten crater, thrown slabs, scorched scrub, and dust and smoke simulated in 3-D.',
    duration: 9,
    simRate: 60,
    pivot: [0, 1.5, 0],
    ao: { radius: 0.7, strength: 1, contact: 0.4, reach: 0.45 },
    create(ctx) {
      const size = ctx.pick({ low: [96, 64, 96], medium: [120, 80, 120], high: [136, 88, 136], ultra: [160, 112, 160] });
      const fluid = ctx.fluid({
        size, voxel: 17.6 / size[0], source: SOURCE, medium: MEDIUM,
        params: {
          buoyancy: 1.7, weight: 0.08, vorticity: 16, turbulence: 2.4, turbFreq: 1.25, turbScroll: 0.3, damping: 0.42,
          cooling: 0.85, coolingLinear: 0.28, smokeDissipation: 0.12, maxSpeed: 13, tempRef: 2.0, restPeriod: 1.1, expansion: 1.5,
          insulation: 0.6,
        },
      });
      const vol = ctx.volume(fluid, {
        medium: { uDensity: 10.5, uBeamLight: 0, uBeamShadow: 1, uViewPos: [0, 6, 30], uHeatGlow: 1, uPlume: 0, uBeamN: [1, 1, 1], uBeamTile: [1, 1], uDrumFire: [-6.0, 0.12, 3.9, 0.9], uHeal2: [0, 0, 0, 0] },
        params: {
          sunDir: SUN, sunColor: [2.64, 1.62, 0.93], skyColor: [0.135, 0.138, 0.16], groundColor: [0.19, 0.122, 0.076],
          g1: 0.5, g2: -0.2, phaseBlend: 0.35,
          detailScale: 0.46, detail: 0.95, erodeRef: 0.46, warp: 0.09, tempDetail: 0.4, fireScatter: 0.4, stepVoxels: 1.05, resolution: 0.5,
          densityCut: 0.015,
        },
      });
      const motes = ctx.particles({ count: ctx.pick({ low: 2000, medium: 3200, high: 5000, ultra: 7000 }), update: MOTE_UPDATE, look: MOTE_LOOK, fluid, blend: 'alpha', shutter: 1 / 80, occlusion: 1.5, soft: 0.1 });
      const dust = ctx.particles({ count: ctx.pick({ low: 2000, medium: 3200, high: 5000, ultra: 7000 }), update: DUST_UPDATE, look: DUST_LOOK, fluid, blend: 'alpha', shutter: 1 / 80, occlusion: 1.5, soft: 0.7 });
      const sparks = ctx.particles({ count: ctx.pick({ low: 2500, medium: 4500, high: 7000, ultra: 11000 }), update: SPARK_UPDATE, look: SPARK_LOOK, fluid, shutter: 1 / 90, occlusion: 2.5, soft: 0.05 });
      const embers = ctx.particles({ count: ctx.pick({ low: 900, medium: 1500, high: 2500, ultra: 4000 }), update: EMBER_UPDATE, look: EMBER_LOOK, fluid, shutter: 1 / 80, occlusion: 2.5 });
      const trails = ctx.particles({ count: ctx.pick({ low: 1200, medium: 2000, high: 3200, ultra: 4800 }), update: TRAIL_UPDATE, look: TRAIL_LOOK, fluid, shutter: 1 / 80, occlusion: 2.0, soft: 0.08 });
      const ejecta = ctx.particles({ count: ctx.pick({ low: 2000, medium: 3200, high: 5000, ultra: 7000 }), update: EJECTA_UPDATE, look: EJECTA_LOOK, blend: 'alpha', shutter: 1 / 60, occlusion: 1.5, soft: 0.04 });
      const columnDefines = { STEPS: ctx.pick({ low: 40, medium: 56, high: 70, ultra: 104 }), SPLASH: ctx.pick({ low: 14, medium: 16, high: 20, ultra: 34 }) };
      const column = ctx.program(COLUMN, { name: 'beam/column', defines: columnDefines });
      const columnMarch = ctx.program(COLUMN, { name: 'beam/column-march', defines: { ...columnDefines, MARCH_ONLY: 1 } });
      const noMarch = ctx.G.tex2D(1, 1, { format: 'rgba16f' });
      let marchRT = null;
      const crater = craterMap();
      const craterTex = ctx.G.tex2D(CRES, CRES, { format: 'r32f', filter: 'nearest', data: crater });
      const arcSegU = new Float32Array(32), arcIU = new Float32Array(8), scorchU = new Float32Array(192);
      const chunks = new Float32Array(256);
      const ground = { uChunk: chunks, uNChunk: 0, uCraterTex: craterTex, uCrater: 0, uBurn: 0, uBurnGlow: 0, uArcSeg: arcSegU, uArcI: arcIU, uScorch: scorchU, uTipY: 30, uTipPow: 0, uGain: 1 };
      const casters = { set: {}, debris: null };
      const world = ctx.world(worldOptions(ctx, ground, (w) => {
        const G = ctx.G, c = casters.set;
        const fly = c.uImpactAge >= 0 && c.uImpactAge <= 1.5 ? Math.round(c.uImpactAge * 60) : '';
        let key = `${c.uImpactAge < -0.004}/${c.uImpactAge < -0.006}/${c.uImpactAge < 0}/${Math.round(c.uWreck * 24)}/${fly}/${Math.round(toppleAt(c.uImpactAge ?? -1) * 40)}/${Math.round(smoothstep(TOPPLE_LAND - 0.07, TOPPLE_LAND + 0.13, c.uImpactAge ?? -1) * 10)}`, depth = setDepth, stale;
        if (w.shadow.light) {
          const i = w.shadow.slot * 6 + w.shadow.face;
          key += `/${w.shadow.eye.map((x) => x.toFixed(2))}`;
          depth = lightSet[i] || (lightSet[i] = G.target(256, 256, ['r32f'], { filter: 'nearest' }));
          stale = key !== lightKey[i];
          lightKey[i] = key;
        } else { stale = key !== setKey; setKey = key; }
        if (stale) {
          G.pass(setShadow, depth, { ...c, uSunVP: w.shadow.vp, uSunInvVP: FX.mat4.invert(w.shadow.vp), uSize: depth.w });
          G.bind(w.shadow.target);
        }
        G.pass(shadowCopy, w.shadow.target, { uSrc: depth.colors[0], uSize: w.shadow.size }, { depthTest: true, depthWrite: true });
        casters.debris?.(w.shadow);
      }, ctx.pick({ low: 256, medium: 352, high: 448, ultra: 768 })));
      if (world._edge) world._edge = [0, 0, 0, 0];
      const eared = world.rocks.placed.find((p) => p.kind === 'cliff' && Math.hypot(p.x + 36, p.z + 36) < 0.5);
      if (eared) {
        world.rocks.remove(eared);
        world.rocks.add('cliff', { pos: [-36, -36], scale: 8.5, yaw: 1.35, sink: 0.16, variant: 2, squash: [1.12, 0.86, 1.2] });
      }
      for (const it of world.items) if (it.variants && it.items) it.items = it.items.filter((p) => !(Math.hypot(p.x - 0.3, p.z + 13.6) < 0.7));
      const dug = (x, z, c) => c <= 0 ? 0 : smoothstep(0, 1, (c - 0.42 * Math.min(Math.hypot(x, z) / 6.5, 1) - 0.12 * (0.5 + 0.3 * Math.sin(Math.atan2(z, x) * 3 + 1.7)
        + 0.2 * Math.sin(Math.atan2(z, x) * 7 + 0.4 + Math.hypot(x, z) * 0.9))) / 0.46);
      const H = (x, z, c) => world.heightAt(x, z) + dug(x, z, c) * craterAt(crater, x, z);
      const puffC = new Float32Array(192), puffB = new Float32Array(192), puffBox = [0, 0, 0, 0, 0, 0];
      const dustC = new Float32Array(64), dustK = new Float32Array(16);
      const curbs = new Float32Array(16);
      [[0.22, 6.2], [2.8, 5.5], [3.64, 5.05], [5.49, 6.0]].forEach(([a, r], i) => {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        curbs.set([x, H(x, z, 1) + 0.04, z, -(a + Math.PI / 2) + (i % 2 ? 0.35 : -0.25)], i * 4);
      });
      const makeClods = () => {
        const rnd = FX.rng(5150), out = [];
        const crest = [];
        for (let k = 0; k < 72; k++) {
          const a = (k / 72) * TAU;
          let best = 3.5, hi = -1e9;
          for (let r = 2.4; r < 7.0; r += 0.12) { const h = craterAt(crater, Math.cos(a) * r, Math.sin(a) * r); if (h > hi) { hi = h; best = r; } }
          crest.push([best, Math.max(hi, 0)]);
        }
        const HEAPS = [[0.25, 1.0], [1.15, 0.35], [2.45, 0.9], [3.05, 0.3], [3.75, 0.75], [4.5, 1.0], [5.6, 0.45]];
        const total = HEAPS.reduce((n, h) => n + h[1], 0);
        for (let i = 0; i < 230; i++) {
          let pick = rnd() * total, j = 0;
          while (j < HEAPS.length - 1 && pick > HEAPS[j][1]) pick -= HEAPS[j++][1];
          const stray = i % 8 === 0;
          const a = (stray ? rnd() * TAU : HEAPS[j][0] + (rnd() + rnd() - 1) * 0.3 + TAU) % TAU;
          const k = Math.floor((a / TAU) * 72) % 72;
          const inner = rnd() < 0.08;
          const r = crest[k][0] + (inner ? -0.3 - 2.0 * rnd() * rnd() : (rnd() - 0.4) * 1.3 + (stray ? 2.5 * rnd() : 1.6 * rnd() ** 3));
          if (r < 1.4) continue;
          const x = Math.cos(a) * r, z = Math.sin(a) * r;
          if (z > 0.45 * r && rnd() < 0.65) continue;
          if (inner && z > -0.3 * r) continue;
          let size = 0.05 + rnd() * rnd() * rnd() * 0.3 + (rnd() < 0.05 ? 0.14 : 0);
          let lift = size * (0.05 - 0.45 * rnd()), q = qnorm(qaxis(v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), rnd() * TAU));
          if (corridor(x, z) > 0.3) { size = Math.min(size, 0.12); lift = -0.4 * size; q = qnorm(qaxis([0, 1, 0], q[1] * 7.0)); }
          out.push({ kind: 6, static: true, shape: i % 4, p: [x, 0, z], lift, v: [0, 0, 0],
            q, w: [0, 0, 0], size,
            heat: r < 3.4 && rnd() < 0.45 ? 0.45 + 0.4 * rnd() : 0, start: T_IMPACT + 0.006 + 0.012 * (r - 2.0) + rnd() * 0.07 });
        }
        [[2, 0.55, 5.3, 0.85, 0.42, 1.1], [3, 1.92, 6.1, 0.8, 0.14, 0.3], [1, 2.5, 5.4, 1.0, 0.3, 0.7], [2, 3.05, 4.4, 0.7, -0.22, 2.0],
          [2, 4.9, 3.8, 0.9, 0.2, 0.6], [3, 2.0, 5.9, 0.55, 0.08, 1.3]].forEach(([shape, a, r, size, pitch, turn], i) => {
          const x = Math.cos(a) * r, z = Math.sin(a) * r;
          const q = qnorm(qmul(qaxis([0, 1, 0], -a + turn), qmul(qaxis([0, 0, 1], pitch), qaxis([1, 0, 0], (rnd() - 0.5) * 0.8))));
          out.push({ kind: 7, static: true, shape: shape === 1 ? 1 : shape === 2 ? 2 : 3, p: [x, 0, z], lift: size * (shape === 1 ? 0.02 : 0.08), v: [0, 0, 0],
            q, w: [0, 0, 0], size, heat: r < 3.2 ? 0.7 : 0.35, start: T_IMPACT + 0.3 + 0.09 * i });
        });
        return out;
      };
      const CLODS = makeClods();
      const spawn = () => makeRocks().concat(CLODS.map((d) => ({ ...d, p: d.p.slice() })));
      const env = ctx.environment(world.defines + SET_ENV);
      const setShadow = ctx.program(SET_SHADOW, { name: 'beam/set-shadow' });
      const shadowCopy = ctx.program(SHADOW_COPY, { name: 'beam/shadow-copy' });
      const setDepth = ctx.G.target(1024, 1024, ['r32f'], { filter: 'nearest' });
      let setKey = '';
      const lightSet = [], lightKey = [];
      const charProg = ctx.program(CHAR, { name: 'beam/char' });
      const pallProg = ctx.program(PALL, { name: 'beam/pall' });
      const plumeProg = ctx.program(PLUME, { name: 'beam/plume' });
      const flameProg = ctx.program(FLAME, { name: 'beam/flame' });
      const pitFireProg = ctx.program(PITFIRE, { name: 'beam/pit-fire' });
      const debrisProg = ctx.program(world.defines + DEBRIS_FS, { vs: DEBRIS_VS, name: 'beam/debris' });
      const debrisDepth = ctx.program('void main(){}', { vs: DEBRIS_VS, name: 'beam/debris-depth' });
      const rockGeo = [['stone', 0], ['scree', 1], ['stone', 1], ['stone', 2]].map(([kind, v]) => {
        const g = FX.rockGeometry(kind, v, 1);
        const k = 1 / g.radius;
        const positions = g.positions.map((x) => x * k * 1.15);
        return { positions, normals: g.normals, indices: g.indices, ext: [0.7, 0.55, 0.7] };
      });
      const deckGeo = [plateGeometry(1, 1.0, 0.74, 0.2, false), chunkGeometry(2, 0.82, 0.5, 0.6, false), girderGeometry(3), pipeGeometry(4), plateGeometry(5, 0.9, 0.68, 0.18, true), chunkGeometry(6, 0.95, 0.34, 0.7, true)];
      const reactorGeo = [panelGeometry(1), strutGeometry()];
      const batch = (geo, mat, bite, max) => ({ geo, mat, bite, mesh: ctx.mesh(geo, { attribs: [4, 4, 4], max }), n: 0 });
      const rockBatch = rockGeo.map((g) => batch(g, 0, 0, 160));
      const rubbleBatch = rockGeo.map((g) => batch(g, 1, 0, 160));
      const clodBatch = rockGeo.map((g) => batch(g, 0.25, 0, 160));
      const torn = [null, reactorGeo[1], deckGeo[2], deckGeo[3]].map((g) => g && batch(g, 2, 0, 16));
      const deckBatch = deckGeo.map((g, i) => batch(g, i === 2 || i === 3 ? 2 : 1, i === 0 || i === 4 ? 1 : 0, 16));
      const reactorBatch = reactorGeo.map((g, i) => batch(g, i === 0 ? 3 : 2, 0, 16));
      const fragBatch = FRAGS.map((fr) => ({ ...batch(fr.geo, 4, 0, 1), center: fr.center, wedge: fr.wedge }));
      const wholeBatch = FRAGS.map((fr) => fr.whole && { ...batch(fr.whole.geo, 4, 0, 1), center: fr.center, wedge: fr.whole.wedge });
      const batches = [...rockBatch, ...rubbleBatch, ...clodBatch, ...torn.filter(Boolean), ...deckBatch, ...reactorBatch, ...fragBatch,
        ...wholeBatch.filter(Boolean)];
      const batchOf = (d) => (d.kind === 2 ? deckBatch[d.shape] : d.kind === 3 ? reactorBatch[d.shape] : d.kind === 4 ? fragBatch[d.shape]
        : d.kind === 5 ? rubbleBatch[d.shape] : d.kind === 6 ? clodBatch[d.shape] : d.kind === 7 ? torn[d.shape] : rockBatch[d.shape]);
      const seg = ctx.segments(16384);
      const pinch = ctx.program(PINCH, { name: 'beam/pinch' });
      const haze = ctx.program(HAZE, { name: 'beam/haze' });

      let rocks = spawn();
      const slagPos = new Float32Array(SLAG_SMOKE * 4), slagPrev = new Float32Array(SLAG_SMOKE * 4);
      const fires = new Float32Array(16), pitFires = new Float32Array(20);
      const PIT_FIRES = [[2.05, 2.9, 0.16], [4.2, 2.4, 0.3], [5.55, 3.1, 0.22], [3.25, 2.1, 0.55], [4.85, 2.8, 0.75]].map(([a, r, at]) => {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        return [x, H(x, z, 1) + 0.12, z, at];
      });
      const surges = new Float32Array(20);
      const arcOut = { ground: [], contacts: [], mids: [] };

      const stepRocks = (t, dt) => {
        let nFire = 0;
        fires.fill(0);
        for (const d of rocks) {
          if (d.static) continue;
          const prev = d.p;
          const big = d.kind >= 2 && d.kind <= 4;
          if (d.chip) {
            if (d.hidden) {
              const c = d.chip;
              if (c.landed === undefined || t < c.landed) continue;
              d.hidden = false;
              d.flying = true;
              d.p = [c.p[0] + (d.r1 - 0.5) * c.size, c.p[1] + 0.05, c.p[2] + (d.r2 - 0.5) * c.size];
              d.v = [c.hit[0] * 0.55 + (d.r2 - 0.5) * 3.0, 1.2 + 2.4 * d.r3, c.hit[2] * 0.55 + (d.r1 - 0.5) * 3.0];
              continue;
            }
          } else if (d.kind === 0) {
            if (t < T_IMPACT) {
              const u = smoothstep(0.6 + 0.6 * d.r2, T_IMPACT - 0.3, t) * (1 - 0.7 * smoothstep(2.14, 2.2, t));
              const hop = Math.abs(Math.sin((t * (8 + 4 * d.r2) + d.bob) * Math.PI));
              const walk = (0.25 + 0.6 * d.r1) * smoothstep(0.8, 2.45, t) ** 2;
              const jx = FX.noise1(t * 11 + d.bob * 3.1, 61) * 0.028 * u, jz = FX.noise1(t * 11 + d.bob * 1.7, 62) * 0.028 * u;
              const x = Math.cos(d.a) * (d.r0 - walk) + jx, z = Math.sin(d.a) * (d.r0 - walk) + jz;
              d.p = [x, H(x, z, 0) + d.size * 0.45 + (0.015 + 0.03 * d.r1) * hop * u, z];
              d.v = d.seen ? v3.scale(v3.sub(d.p, prev), 1 / dt) : [0, 0, 0];
              d.seen = true;
              const rolled = Math.hypot(d.p[0] - prev[0], d.p[2] - prev[2]) / Math.max(d.size, 0.05);
              if (rolled < 1) d.q = qnorm(qmul(qaxis([-Math.sin(d.a), 0, Math.cos(d.a)], rolled + 0.5 * dt * u * (hop - 0.5)), d.q));
              continue;
            }
            if (!d.flying) {
              d.flying = true;
              const w = jetWeight(d.a);
              const sp = (0.8 + 13 * w * d.r1) / (0.6 + d.r0 * 0.1);
              d.v = [Math.cos(d.a) * sp, 0.8 + 1.4 * d.r2 + 6 * w * d.r2, Math.sin(d.a) * sp];
              d.w = [(d.r2 - 0.5) * 14, (d.r1 - 0.5) * 7, Math.sin(d.bob) * 9];
              d.heat = 0.2 + 0.4 * w;
            }
          } else {
            if (t < d.start) continue;
            if (d.jolt){ d.p = [d.p[0], d.p[1] + d.jolt.up, d.p[2]]; d.q = qmul(d.jolt.q, d.q); d.jolt = null; }
            d.flying = true;
          }
          if (d.kind !== 0 && !d.chip && d.landed !== undefined && t > d.landed + (Math.hypot(d.p[0], d.p[2]) < 3 ? 0.1 : 0.35) && Math.hypot(d.p[0], d.p[2]) < (d.p[2] > 0 ? 4.6 : 3.4)) {
            d.rest = true;
            d.v = [0, 0, 0];
            const under = 1 + 7 * (1 - smoothstep(2.6, 3.4, Math.hypot(d.p[0], d.p[2])));
            d.p = [d.p[0], d.p[1] - (0.22 + 0.3 * ((d.size * 71.3) % 1)) * under * dt, d.p[2]];
            if (d.p[1] < H(d.p[0], d.p[2], 1) - (d.rad ?? d.size)) d.hidden = true;
          }
          if (!d.rest) {
            d.v = [d.v[0], d.v[1] - 9.8 * dt, d.v[2]];
            d.v = v3.scale(d.v, Math.exp(-0.22 * dt));
            d.p = v3.add(d.p, v3.scale(d.v, dt));
            const outline = d.rad ?? (big ? d.size * Math.max(1, ...batchOf(d).geo.ext) : d.size);
            for (const [a, b, R0] of SOLIDS) {
              const ab = v3.sub(b, a), h = sat(v3.dot(v3.sub(d.p, a), ab) / v3.dot(ab, ab));
              const c = v3.add(a, v3.scale(ab, h)), off = v3.sub(d.p, c), l = v3.len(off), R = R0 + outline * 1.15;
              if (l >= R || l < 1e-4) continue;
              const n = v3.scale(off, 1 / l), vn = v3.dot(d.v, n);
              d.p = v3.add(c, v3.scale(n, R));
              if (vn < -1.5) { d.v = v3.scale(v3.sub(d.v, v3.scale(n, vn * 1.35)), 0.6); d.w = v3.scale(d.w, 0.6); }
              else if (vn < 0) d.v = v3.sub(d.v, v3.scale(n, vn));
              if (n[1] > 0.6 && Math.hypot(d.v[0], d.v[2]) < 1.5) {
                const up = Math.abs(ab[1]) > 0.1;
                const sx = up ? (d.p[0] - a[0]) || 0.01 : -ab[2], sz = up ? d.p[2] - a[2] : ab[0];
                const sl = Math.hypot(sx, sz) || 1, way = off[0] * sx + off[2] * sz < 0 ? -1.8 : 1.8;
                d.v = [d.v[0] + (sx / sl) * way, d.v[1], d.v[2] + (sz / sl) * way];
              }
            }
            const spin = Math.hypot(d.w[0], d.w[1], d.w[2]);
            const s = d.settle;
            if (s) {
              const u = (t - s.t0) / s.dur;
              let q = qslerp(s.from, s.to, u >= 1 ? 1 : 1 - (1 - u) * (1 - u));
              if (u < 2.4) q = qnorm(qmul(qaxis(s.axis, s.amp * Math.exp(-u * 2.4) * Math.sin(u * 10)), q));
              d.q = q;
            } else if (spin > 1e-3) d.q = qnorm(qmul(qaxis([d.w[0] / spin, d.w[1] / spin, d.w[2] / spin], spin * dt), d.q));
            const reach = d.kind === 4 ? reachPts(d.q, batchOf(d).geo.pts) : big ? reachDown(d.q, batchOf(d).geo.ext) * d.size : d.size * 0.5;
            const seat = (d.size * 137.7 + (d.shape ?? 0) * 0.618) % 1;
            const floor = H(d.p[0], d.p[2], 1) + reach - (d.kind === 4 ? reach * (0.3 + 0.55 * seat) : (big ? 0.03 + 0.2 * seat : 0.22) * d.size)
              - (d.kind !== 0 && !d.chip && corridor(d.p[0], d.p[2]) > 0.3 ? Math.min(reach * 0.9, 0.45 * (d.rad ?? d.size)) : 0);
            if (d.p[1] < floor) {
              d.p = [d.p[0], floor, d.p[2]];
              if (d.v[1] < 0) {
                if (d.landed === undefined) {
                  d.landed = t;
                  d.hit = d.v.slice();
                  if (big) {
                    const frac = seat;
                    const head = Math.atan2(d.v[2], d.v[0]) + Math.PI / 2;
                    const soon = spin > 1e-3 ? qnorm(qmul(qaxis([d.w[0] / spin, d.w[1] / spin, d.w[2] / spin], Math.min(spin * 0.1, 1.2)), d.q)) : d.q;
                    d.settle = { t0: t, dur: 0.28 + 0.24 * frac, from: d.q, to: restPose(soon, batchOf(d).geo.ext, 0.1 + 0.55 * frac * frac, head), axis: [Math.cos(head), 0, Math.sin(head)], amp: 0.16 + 0.12 * frac };
                  }
                }
                const bounce = big ? 0.17 : 0.28;
                d.v = [d.v[0] * (big ? 0.55 : 0.45), d.v[1] < -2.2 ? -d.v[1] * bounce : 0, d.v[2] * (big ? 0.55 : 0.45)];
                d.w = v3.scale(d.w, 0.35);
              }
              const f = Math.exp(-(big ? 3.6 : 5.0) * dt);
              d.v = [d.v[0] * f, d.v[1], d.v[2] * f];
              const settled = !d.settle || t - d.settle.t0 > d.settle.dur * 2.4;
              if (d.landed !== undefined && settled && Math.hypot(d.v[0], d.v[1], d.v[2]) < 0.4) {
                let low = null, around = 0;
                if (!big) for (let j = 0; j < 6; j++) {
                  const c = Math.cos(j * 1.047), s = Math.sin(j * 1.047), h = H(d.p[0] + c * 0.35, d.p[2] + s * 0.35, 1);
                  around += h / 6;
                  if (!low || h < low[0]) low = [h, c, s];
                }
                if (low && H(d.p[0], d.p[2], 1) - around > 0.045) d.v = [low[1] * 1.3, 0, low[2] * 1.3];
                else {
                  d.rest = true;
                  d.v = [0, 0, 0];
                }
              }
            }
          }
          if (d.smoke !== undefined) {
            const age = t - d.start, since = d.landed === undefined ? -1 : t - d.landed;
            let radius = 0, heat = 0;
            if (d.kind === 2 && since >= 0 && since < 0.1 && d.landed < T_ESC + 0.3) { radius = 0.4 + d.size * 0.6; heat = -1; }
            else if (!d.rest && age < 2.4 && !(d.kind === 2 && d.smoke % 3 === 2)) {
              const cough = 0.75 + 0.55 * Math.abs(FX.noise1(t * 3.3 + d.smoke * 3.7, 12));
              radius = (d.kind === 2 ? 0.13 + d.size * 0.24 : 0.07 + d.size * 0.35) * cough * Math.exp(-age * 0.35);
              heat = d.heat * Math.exp(-age * (d.kind === 2 ? 0.8 : 1.6));
            } else if (d.kind === 2 && d.smoke % 2 === 0 && age < 6.0) {
              radius = (0.06 + d.size * 0.045) * (1 - smoothstep(T_OFF - 1.6, T_OFF - 1.0, t));
              heat = 0.4 * Math.exp(-age * 0.4);
            }
            slagPos.set([...d.p, radius], d.smoke * 4);
            slagPrev.set([...prev, heat], d.smoke * 4);
          }
          if (d.kind === 2 && nFire < 3 && d.landed !== undefined && d.size > 0.38) {
            const r = Math.hypot(d.p[0], d.p[2]);
            if (r > 3.6 && r < 7.0) {
              fires.set([d.p[0], d.p[1] + 0.14 + 0.25 * d.size, d.p[2] + 0.12, 0.85 * smoothstep(0, 0.35, t - d.landed) * Math.exp(-Math.max(t - 7.5, 0) * 0.3)], nFire * 4);
              nFire++;
            }
          }
        }
        if (nFire < 4 && t > T_IMPACT + 0.7) {
          fires.set([-6.0, H(-6.0, 3.9, 1) + 0.12, 3.9, 0.6 * smoothstep(T_IMPACT + 0.7, T_IMPACT + 1.4, t) * Math.exp(-Math.max(t - 7.5, 0) * 0.3)], nFire * 4);
          nFire++;
        }
      };

      const fillDebris = (t, e, lag) => {
        for (const b of batches) b.n = 0;
        for (const d of rocks) {
          if (d.hidden || (d.kind === 4 ? t < T_IMPACT - 0.004 || t > d.until : d.kind !== 0 && !d.chip && t < d.start)) continue;
          const b = d.kind === 4 && wholeBatch[d.shape] && t < T_IMPACT + 0.034 ? wholeBatch[d.shape] : batchOf(d);
          if (d.static) {
            const grow = 0.35 + 0.65 * smoothstep(d.start, d.start + 0.22, t);
            const y = H(d.p[0], d.p[2], e.crater) + d.lift - (1 - grow) * d.size;
            const heat = d.heat * Math.exp(-Math.max(t - d.start, 0) * (d.kind === 7 ? 0.55 : 0.7));
            b.mesh.data.set([d.p[0], y, d.p[2], d.size * grow, d.q[0], d.q[1], d.q[2], d.q[3], heat, 0, 0, 0], b.n * 12);
            b.n++;
            continue;
          }
          const heat = d.kind === 0 ? d.heat * Math.exp(-Math.max(e.age, 0) * 1.1) : d.heat * Math.exp(-Math.max(t - d.start, 0) * (d.kind === 1 ? 0.8 : d.kind === 3 ? 0.9 : d.kind === 4 ? 2.0 : d.kind === 5 ? 1.5 : 1.15));
          const v = d.rest ? [0, 0, 0] : d.v;
          b.mesh.data.set([d.p[0] + v[0] * lag, d.p[1] + v[1] * lag, d.p[2] + v[2] * lag, d.size, d.q[0], d.q[1], d.q[2], d.q[3], heat, v[0], v[1], v[2]], b.n * 12);
          b.n++;
        }
        for (const b of batches) b.mesh.count = b.n;
        const near = [];
        for (const d of rocks) {
          if (d.hidden || d.kind < 2 || d.kind > 4 || (d.kind === 4 ? t < T_IMPACT - 0.004 || t > d.until : t < d.start)) continue;
          const x = d.p[0] + (d.rest ? 0 : d.v[0] * lag), y = d.p[1] + (d.rest ? 0 : d.v[1] * lag), z = d.p[2] + (d.rest ? 0 : d.v[2] * lag);
          if (x * x + z * z > 160) continue;
          const rad = d.kind === 4 ? d.rad : d.size * 0.9;
          const h = Math.max(y - rad * 0.4 - H(x, z, e.crater), 0);
          if (h < 3) near.push([x, z, rad * 1.1, h]);
        }
        near.sort((a, b) => b[2] - a[2]);
        const n = Math.min(near.length, 64);
        for (let i = 0; i < n; i++) chunks.set(near[i], i * 4);
        ground.uNChunk = e.age > 0.02 ? n : 0;
      };

      return {
        fluid,
        reset() {
          fluid.reset();
          motes.reset();
          dust.reset();
          sparks.reset();
          embers.reset();
          trails.reset();
          ejecta.reset();
          vol.reset();
          rocks = spawn();
          world.reset();
          setKey = '';
          lightKey.length = 0;
          slagPos.fill(0);
          slagPrev.fill(0);
          fires.fill(0);
          pitFires.fill(0);
        },
        step(t, dt) {
          const e = envelope(t);
          world.step(t, dt);
          stepRocks(t, dt);
          PIT_FIRES.forEach(([x, y, z, at], i) => {
            const k = smoothstep(T_IMPACT + at, T_IMPACT + at + 0.4, t) * (0.75 + 0.25 * smoothstep(T_OFF, T_OFF + 0.6, t)) * Math.exp(-Math.max(t - 7.6, 0) * 0.25);
            pitFires.set([x, y, z, k], i * 4);
          });
          const calm = smoothstep(T_OFF - 0.1, T_OFF + 0.3, t);
          fluid.params.vorticity = lerp(16, 7, calm);
          fluid.params.turbulence = lerp(2.4, 1.2, calm);
          fluid.params.damping = lerp(0.42, 0.22, calm);
          fluid.step(t, dt, {
            uImpact: t - T_IMPACT, uBeamOn: t >= T_IMPACT ? 1 - smoothstep(T_OFF, T_DEAD, t) : 0, uChargeS: e.charge, uAfter: t - T_DEAD,
            uSlagPos: slagPos, uSlagPrev: slagPrev, uFire: fires, uCFire: pitFires,
          });
          motes.step(t, dt);
          dust.step(t, dt);
          sparks.step(t, dt);
          embers.step(t, dt);
          trails.step(t, dt, { uSlagPos: slagPos, uSlagPrev: slagPrev });
          ejecta.step(t, dt);
        },
        camera(t) {
          const k = FX.easeInOut(sat(t / 9));
          const push = smoothstep(0.0, 2.45, t);
          const kick = smoothstep(2.45, 4.0, t);
          const reveal = smoothstep(5.7, 8.5, t);
          const a = -0.2 + 0.36 * k;
          const R = 31.5 - 2.8 * push + 3.6 * kick - 5.5 * reveal;
          const rise = smoothstep(2.75, 4.7, t);
          const h = 6.4 - 1.0 * push + 1.3 * kick + 0.8 * reveal + 3.2 * rise * (1 - 0.45 * reveal);
          const pose = {
            eye: [Math.sin(a) * R, h, Math.cos(a) * R],
            target: [0, 5.6 + 0.7 * kick - 0.6 * reveal - 0.55 * rise * (1 - reveal) + 1.0 * smoothstep(2.5, 4.4, t), 0],
            fov: 40,
          };
          const lag = Math.hypot(...pose.eye) / 343, age = t - T_IMPACT - lag, esc = t - T_ESC - lag;
          const quake = t - T_IMPACT - 0.012;
          const jolt = (age > 0 ? 0.8 * Math.exp(-3 * age) * smoothstep(0, 0.03, age) : 0) + (esc > 0 ? 0.42 * Math.exp(-3.6 * esc) * smoothstep(0, 0.03, esc) : 0)
            + (quake > 0 ? 0.55 * Math.exp(-6 * quake) * smoothstep(0, 0.012, quake) : 0);
          const rumble = age > 0 ? 0.07 * smoothstep(0, 0.1, age) * (1 - smoothstep(T_OFF, T_DEAD, t - lag)) : 0.012 * smoothstep(1.4, 2.1, t) * (1 - smoothstep(2.14, 2.24, t));
          if (jolt + rumble <= 0) return pose;
          const n = (f, seed) => (FX.noise1(t * f, seed) + 0.45 * FX.noise1(t * f * 2.1, seed + 17)) / 1.45;
          const yaw = (0.6 * jolt * n(19, 3) + rumble * n(4.5, 5)) * (Math.PI / 180);
          const pitch = (jolt * n(21, 4) + rumble * n(5, 6)) * (Math.PI / 180);
          const fwd = v3.sub(pose.target, pose.eye), dist = v3.len(fwd);
          const right = v3.norm(v3.cross(fwd, [0, 1, 0])), up = v3.norm(v3.cross(right, fwd));
          return { ...pose, target: v3.add(pose.target, v3.add(v3.scale(right, yaw * dist), v3.scale(up, pitch * dist))) };
        },
        render(f) {
          const liveView = !f.capture;
          const t = f.time;
          const e = envelope(t);
          const g = gainAt(t);
          const dim = 1 - 0.92 * smoothstep(2.14, 2.2, t) * (t < T_IMPACT ? 1 : 0);
          const med = vol.medium;
          med.uBeamLight = (e.beamLight * 8.0 + e.glint * 0.5 + 1.2 * e.descent * e.descent) * g;
          med.uHeatGlow = e.heat * g;
          med.uPlume = smoothstep(T_OFF - 0.15, T_DEAD - 0.05, t);
          med.uHeal = [-4.37, 2.07 + 0.85 * (t - 3.77), -1.0, smoothstep(3.55, 3.75, t) * (1 - smoothstep(4.1, 4.35, t))];
          med.uHeal2 = [-5.66 + 1.5 * (t - 4.6), 1.58 + 0.75 * (t - 4.6), -1.0, smoothstep(4.48, 4.545, t) * (1 - smoothstep(4.63, 4.72, t))];
          med.uDensity = 10.5 * (1 - 0.5 * smoothstep(T_OFF - 0.1, T_OFF + 0.9, t));
          med.uBeamScal = fluid.scalTex;
          med.uBeamN = fluid.grid.n;
          med.uBeamTile = fluid.grid.tiles;
          med.uViewPos = f.camera.eye;
          med.uDrumFire = [-6.0, H(-6.0, 3.9, 1) + 0.12, 3.9, 0.9];
          fluid.ensurePrepared({ sunDir: vol.params.sunDir, medium: { ...med, uBeamShadow: 0 } });

          seg.clear();
          buildArcs(seg, f.frameTime ?? t, envelope(f.frameTime ?? t), (x, z) => H(x, z, e.crater), arcOut);
          buildTargeting(seg, t);
          buildLeader(seg, t);
          buildFilaments(seg, f.frameTime ?? t, e);
          buildBeads(seg, t);
          buildSpatter(seg, t);
          buildLights(seg, t, e.wreck);
          for (let i = 0, d = seg.data; i < seg.n; i++) { d[i * 12 + 8] *= g; d[i * 12 + 9] *= g; d[i * 12 + 10] *= g; }
          if (liveView) {
            const eye = f.camera.eye, ps = f.camera.pixelScale;
            for (let i = 0, d = seg.data; i < seg.n; i++) {
              const o = i * 12;
              const rp = Math.max(d[o + 3] * ps / Math.hypot(d[o] - eye[0], d[o + 1] - eye[1], d[o + 2] - eye[2]),
                d[o + 7] * ps / Math.hypot(d[o + 4] - eye[0], d[o + 5] - eye[1], d[o + 6] - eye[2]));
              if (rp > 0 && rp < 0.85) { const k = rp / 0.85; d[o + 8] *= k; d[o + 9] *= k; d[o + 10] *= k; d[o + 3] /= k; d[o + 7] /= k; }
            }
          }

          const beamPow = e.beamLight * 30.0;
          arcSegU.fill(0);
          arcIU.fill(0);
          arcOut.ground.sort((a, b) => b[4] - a[4]).slice(0, 8).forEach((c, i) => {
            arcSegU.set(c.slice(0, 4), i * 4);
            arcIU[i] = c[4];
          });
          const tipY = leaderTip(t);
          const tipPow = t >= T_STRIKE && t < T_IMPACT ? 4 + 210 * e.descent * e.descent : 0;
          const flashPow = e.age >= 0 && e.age < 0.3 ? 130 * Math.exp(-20 * e.age) : 0;

          scorchMarks(t, scorchU);
          ground.uCrater = e.crater;
          Object.assign(ground, fluid.uniforms(), { uImpactAge: e.age, uHeat: e.heat, uBeamPow: beamPow, uGain: g,
              uBurn: smoothstep(T_IMPACT + 0.2, T_IMPACT + 1.0, t), uBurnGlow: (0.8 + 0.2 * FX.noise1(t * 7, 31)) * Math.exp(-Math.max(t - 5.0, 0) * 0.16),
              uArcSeg: arcSegU, uArcI: arcIU, uTipY: t < T_IMPACT ? tipY : 1.5, uTipPow: tipPow + flashPow });
          casters.set = { uCharge: e.charge, uImpactAge: e.age, uWreck: e.wreck, uNoise: ctx.noise.noise, uCurb: curbs };

          const P = e.beamLight, lights = [];
          const tint = (k, c = BEAM_TINT) => [c[0] * k, c[1] * k, c[2] * k];
          const late = P * (1 - 0.45 * Math.exp(-Math.max(t - T_IMPACT, 0) * 6));
          if (P > 0.001) lights.push({ pos: [0, 3.6, 0], color: tint(350 * late, [0.28, 0.48, 1.0]), radius: 4, shadow: 2, shadowNear: 0.6, jitter: [0.6, 1.5, 0.6] }, { pos: [0, 12, 0], color: tint(150 * late, [0.28, 0.48, 1.0]), radius: 6, shadow: 1, shadowNear: 0.6, jitter: [0.8, 2.5, 0.8] });
          const warm = smoothstep(T_IMPACT - 0.01, T_IMPACT + 0.05, t) * (1 - smoothstep(T_OFF, T_DEAD + 0.4, t));
          world.look.ambSky = [AMB_SKY[0] * (1 + 0.3 * warm), AMB_SKY[1] * (1 - 0.08 * warm), AMB_SKY[2] * (1 - 0.34 * warm)];
          if (tipPow > 0) lights.push({ pos: [0, tipY, 0], color: tint(tipPow, [0.62, 0.72, 1.0]), radius: 1.5, shadow: true });
          if (flashPow > 2) lights.push({ pos: [0, 4.5, 0], color: tint(flashPow, [1.0, 0.74, 0.56]), radius: 2.0, shadow: true });
          const lone = smoothstep(T_OFF - 0.2, T_DEAD, t);
          if (e.heat > 0.01) lights.push({ pos: [0.3 * lone * (1 + FX.noise1(t * 3.1, 14)), 0.55 + 0.5 * lone + 0.25 * lone * FX.noise1(t * 4.3, 15), -0.45 * lone], color: tint(42 * e.heat * (1 + 0.35 * lone) * (1 + (0.14 + 0.1 * lone) * FX.noise1(t * 9, 17) + (0.07 + 0.07 * lone) * FX.noise1(t * 23, 18)), [1, 0.36, 0.08]), radius: 2.6 });
          if (t < T_IMPACT + 0.06) lights.push({ pos: [0, 1.72, 0], color: tint((2 + 13 * e.charge * e.charge) * dim, [0.14, 0.62, 1.0]), radius: 0.35 });
          if (e.glint > 0.01) lights.push({ pos: [0, 2.3, 0], color: tint(32 * e.glint, [0.28, 0.62, 1.0]), radius: 0.6 });
          const leaping = e.age >= 0 && e.age < 0.45;
          arcOut.contacts.sort((a, b) => b[3] - a[3]).slice(0, P > 0.001 ? (leaping ? 3 : 1) : 2).forEach((c) => {
            if (c[3] <= 0.05 || lights.length >= 8) return;
            const onMetal = !leaping && c[1] > 1.2, back = onMetal ? 0.91 : 1;
            lights.push({ pos: [c[0] * back, c[1] + (leaping ? 0.45 : onMetal ? 0.55 : 0.0), c[2] * back], color: tint((leaping ? 7 : onMetal ? 5 : 9) * c[3], [0.35, 0.55, 1.0]), radius: leaping ? 0.6 : onMetal ? 0.7 : 0.3 });
          });
          for (let i = 0; i < 4 && lights.length < 8; i++) {
            const k = fires[i * 4 + 3];
            const spilt = fires[i * 4] === -6.0 && fires[i * 4 + 2] === Math.fround(3.9);
            const x = spilt ? SPILL[0] : fires[i * 4], z = spilt ? SPILL[1] : fires[i * 4 + 2];
            if (k > 0.02) lights.push({ pos: [x, fires[i * 4 + 1] + 0.5, z], color: tint(5.5 * k * (0.75 + 0.25 * FX.noise1(t * 13 + i * 7, 6)), [1, 0.4, 0.1]), radius: 0.4 });
          }
          const power = (1 - smoothstep(T_IMPACT - 0.02, T_IMPACT + 0.12, t)) * dim;
          arcOut.mids.sort((a, b) => b[3] - a[3]).forEach((m) => {
            if (lights.length < 8 && m[3] > 0.05) lights.push({ pos: [m[0], m[1] + 0.2, m[2]], color: tint(26 * m[3], [0.46, 0.64, 1.0]), radius: 0.9 });
          });
          world.lights = lights.slice(0, 8).map((l) => ({ ...l, color: l.color.map((c) => c * g) }));
          world.beamPow = beamPow;
          world.glow = [0.0, 0.0, 0.0, Math.PI];
          if (e.on) {
            const eye = f.camera.eye, back = v3.norm([-eye[0], 0, -eye[2]]), side = [-back[2], 0, back[0]];
            const toward = (x, y) => v3.norm(v3.sub(v3.add(v3.scale(side, x), [0, y, 0]), eye));
            const k = Math.min(e.power, 1.3) * g;
            world.flashes = [{ dir: toward(-9, 16), color: [0.014 * k, 0.045 * k, 0.16 * k], size: 0.36 },
              { dir: toward(13, 23), color: [0.008 * k, 0.026 * k, 0.095 * k], size: 0.27 }];
          } else world.flashes = [];

          const age = e.age;
          const Pw = envelope(t - 0.08).beamLight;
          world.veg.wind = { dir: [1, 0.35], strength: 0.45 + 1.5 * Pw + 0.5 * e.charge, gust: 1 + Pw };
          world.veg.patches = age < 0 ? [] : VEG_PATCHES.map((p) => {
            const late = Math.hypot(p.pos[0], p.pos[1]) / 343;
            const k = smoothstep(p.delay * 0.4 + late, p.delay + 0.3 + late, age);
            return { pos: p.pos, radius: p.radius * (0.55 + 0.45 * k), dir: p.dir, seed: p.seed, flatten: k, char: 0.85 * p.strength * smoothstep(p.delay, p.delay + 1.4, age),
              burn: p.strength * smoothstep(p.delay + 0.2, p.delay + 0.9, age) * Math.exp(-Math.max(t - T_OFF, 0) * 0.45) * (p.ember ?? 0.12) * g };
          });

          const lag = f.time - f.frameTime;
          fillDebris(t, e, lag);
          casters.debris = (shadow) => {
            for (const b of batches) if (b.n) b.mesh.drawShadow(shadow, debrisDepth, { uFxStrata: FX.strata }, b.n);
          };

          const common = { ...world.uniforms(), ...fluid.uniforms() };
          world.render(f, {
            environment: () => f.environment(env, {
              ...common, ...casters.set, uCrater: e.crater, uHeat: e.heat, uBeamPow: beamPow, uBeamCol: BEAM_TINT, uNow: t, uDim: dim,
              uHole: t < T_IMPACT ? 1.8 * e.charge * e.charge : 1.8 + 5.5 * (1 - Math.exp(-(t - T_IMPACT) * 2.2)),
              uPowerOn: power, uGain: g, uSmokeBounce: smoothstep(T_OFF - 0.15, T_OFF + 1.2, t), uScud: 0,
            }),
          });
          const debrisU = { ...world.uniforms(), uChar: smoothstep(T_IMPACT + 0.1, T_IMPACT + 1.6, t), uColPow: beamPow, uNow: t, uGain: g,
            uFlat: 1 - smoothstep(T_IMPACT, T_IMPACT + 0.09, t) };
          for (const b of batches) if (b.n) b.mesh.draw(f, debrisProg, { ...debrisU, uKind: b.mat, uBite: b.bite, uCenter: b.center || [0, 0, 0], uWedge: b.wedge || [0, 0, 0] }, b.n);
          if (e.crater > 0.01) {
            ctx.G.pass(charProg, f.hdr, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uNoise: ctx.noise.noise, uCrater: e.crater * smoothstep(0.1, 0.6, e.age) * (0.25 + 0.75 * smoothstep(T_OFF - 0.3, T_OFF + 0.7, t)),
              uScorch: scorchAt(t) }, { blend: 'premult' });
          }
          const column_ = smoothstep(T_OFF - 0.45, T_OFF + 0.05, t);
          const dusty = smoothstep(T_IMPACT + 0.12, T_IMPACT + 0.5, t) * (t < DUST_END ? 1 : 0);
          if (column_ > 0.002 || dusty > 0.002) {
            const nPuff = puffs(t, puffC, puffB, puffBox);
            if (!(window.PROF_SKIP || '').includes('u')) ctx.G.pass(plumeProg, f.hdr, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uNoise: ctx.noise.noise, uCurl: ctx.noise.curl, uT: t, uAmt: column_, uDustAmt: dusty, uBeamL: e.on ? Math.min(e.power, 1.3) * g : 0,
              uHeat: e.heat * g, uPuffC: puffC, uPuffB: puffB, uNPuff: nPuff, uBoxMin: [puffBox[0], puffBox[1], puffBox[2]], uBoxMax: [puffBox[3], puffBox[4], puffBox[5]], uStep: f.capture ? 0.2 : 0.64,
              uJitter: f.noiseFrame + 1, uFxStrata: FX.strata }, { blend: 'premult' });
          }
          const pall = smoothstep(T_IMPACT + 0.25, T_IMPACT + 1.5, t) * (0.4 + 0.08 * smoothstep(T_OFF - 0.2, T_OFF + 1.4, t));
          if (pall > 0.002 && !(window.PROF_SKIP || '').includes('a')) {
            ctx.G.pass(pallProg, f.hdr, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uNoise: ctx.noise.noise, uT: t,
              uAmt: pall, uBeam: e.on ? e.power * g : 0 }, { blend: 'premult' });
          }
          const fuel = 0.6 * smoothstep(T_IMPACT + 0.7, T_IMPACT + 1.4, t) * Math.exp(-Math.max(t - 7.5, 0) * 0.3);
          const burn = smoothstep(0.34, 0.6, fuel);
          if (burn > 0.002) {
            ctx.G.pass(flameProg, f.hdr, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uNoise: ctx.noise.noise, uT: t,
              uSeat: [SPILL[0], H(SPILL[0], SPILL[1], 1) + 0.12, SPILL[1], burn * e.heat * g], uGrow: 0.6 + 0.4 * burn, uJitter: f.noiseFrame + 1, uFxStrata: FX.strata }, { blend: 'premult' });
          }

          if (!(window.PROF_SKIP || '').includes('v')) f.volume(vol);

          const pit = fireUniforms(t, e);
          if (pit.uGlow > 0.01 && !(window.PROF_SKIP || '').includes('f')) {
            ctx.G.pass(pitFireProg, f.hdr, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uNoise: ctx.noise.noise, uCurl: ctx.noise.curl, ...pit,
              uGlow: pit.uGlow * g, uStep: f.capture ? 0.09 : 0.16, uJitter: f.noiseFrame + 1, uFxStrata: FX.strata }, { blend: 'premult' });
          }

          let nDust = 0;
          if (e.on && dusty > 0.002) {
            const nP = puffs(t, puffC, puffB, puffBox);
            for (let i = 0; i < nP && nDust < 16; i++) {
              if (puffB[i * 4 + 2] < 1.5) continue;
              dustC.set(puffC.subarray(i * 4, i * 4 + 4), nDust * 4);
              dustK[nDust++] = puffB[i * 4 + 1] * dusty;
            }
          }
          if (e.on && !(window.PROF_SKIP || '').includes('c')) {
            const u = {
              ...world.uniforms(), ...fluid.uniforms(), uDensity: med.uDensity, uT: t, uPower: e.power, uWidth: e.width, uCollapse: e.collapse,
              uFoot: sq(1 - e.collapse), uThread: smoothstep(0.04, 0.3, e.collapse) * (1 - smoothstep(0.68, 1.0, e.collapse)), uAge: e.age, uKink: KINKS,
              uSurge: surgeData(t, surges), uJitter: f.capture ? f.noiseFrame + 1 : 0, uNoise: ctx.noise.noise, uGain: g,
              uDustC: dustC, uDustK: dustK, uNDust: nDust,
              uLive: liveView ? 1 : 0,
            };
            if (liveView) {
              const w2 = Math.ceil(f.width / 2), h2 = Math.ceil(f.height / 2);
              if (!marchRT || marchRT.w !== w2 || marchRT.h !== h2) {
                if (marchRT) ctx.G.destroyTarget(marchRT);
                marchRT = ctx.G.target(w2, h2, ['rgba16f', 'rgba16f'], { filter: 'linear' });
              }
              ctx.G.pass(columnMarch, marchRT, { ...f.camera.uniforms(w2, h2), uSceneDepth: f.depth, uTime: f.time, uFxStrata: FX.strata, ...u });
            }
            f.overlay(column, { ...u, uMarchS: liveView ? marchRT.colors[0] : noMarch, uMarchB: liveView ? marchRT.colors[1] : noMarch }, 'premult');
          }

          if (!(window.PROF_SKIP || '').includes('p')) {
            ejecta.draw(f, { uGain: g, uBlue: e.on ? Math.min(e.power, 1) : 0, uFire: e.heat });
            motes.draw(f, { uGain: g });
            dust.draw(f, { uGain: g });
            sparks.draw(f, { uGain: g });
            embers.draw(f, { uGain: g });
            trails.draw(f, { uGain: g });
          }

          seg.draw(f, { soft: 0.25, haloGain: 0.08, minPx: 1.0 });

          if (t > 0.5 && t < T_IMPACT) {
            const s = Math.pow(smoothstep(0.6, 2.2, t), 2) * (1 - smoothstep(2.16, 2.3, t));
            f.distortion(pinch, { uCentre: [0, 1.9, 0], uStrength: s * 0.26, uPhase: t * 1.3 + t * t * 0.35, uNoise: ctx.noise.noise });
          }
          if (e.age >= 0) {
            f.distortion(haze, { uColumn: e.on ? e.width * 0.8 * (1 - e.collapse) : 0, uGround: 0.8 * e.heat, uNoise: ctx.noise.noise });
          }
        },
        motion: (t) => (t > T_STRIKE - 0.02 && t < 2.8 ? { samples: 64 }
          : (t >= 2.8 && t < 3.3) || (t > T_ESC - 0.02 && t < T_ESC + 0.45) ? { samples: 32 } : null),
        look(t) {
          const age = t - T_IMPACT;
          const gather = t < T_IMPACT ? smoothstep(1.2, 2.1, t) : 0;
          const g = gainAt(t);
          const dark = t < T_IMPACT ? smoothstep(2.14, 2.26, t) : 0;
          const live = t >= T_IMPACT ? 1 - smoothstep(T_OFF, T_DEAD, t) : 0;
          return {
            exposure: exposureAt(t),
            tonemap: 'film',
            saturation: 1.0,
            contrast: 1.0,
            lift: [0.0012, 0.0018, 0.0046],
            vignette: 0.32 + 0.04 * live,
            bloom: 0.046 + (age >= 0 ? 0.01 * Math.exp(-age * 4.0) : 0) + 0.002 * live,
            streak: age < 0 ? 0.03 * gather * (1 - dark) : 0.02 * live + 0.12 * Math.exp(-age * 5),
            streakThreshold: 3.5 * g,
            streakTint: [0.45, 0.65, 1.0],
            flash: age >= 0 && age < 0.5 ? [0.006 * g * Math.exp(-age * 14), 0.01 * g * Math.exp(-age * 14), 0.02 * g * Math.exp(-age * 14)] : [0, 0, 0],
            aberration: 0,
          };
        },
      };
    },
  });
})();
