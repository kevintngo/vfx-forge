(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;

  const T0 = 0.6;
  const DURATION = 9;
  const BLAST = [0, 0.36, 0];
  const VIEW = [1.2, 1.12, 1.2];
  const SMOKE_SUN = v3.norm([-0.84, 0.22, -0.05]);
  const maxOf = (c) => Math.max(c[0], c[1], c[2]);
  const DEBRIS = 30, SPLINTERS = 20, EJECTA = 14, PUFF_MAX = 2048, FLAME_MAX = 144, NFIRES = 7, NRUB = 16;
  const WAVE = 340.0;
  const GROUND_PERIOD = 24;

  const JETS = [[-0.86, 0.36, 0.36], [0.55, 0.78, -0.3], [0.92, 0.2, 0.34], [-0.3, 0.83, -0.47], [-0.6, 0.16, -0.78],
    [0.12, 0.62, 0.78], [-0.97, 0.12, -0.2], [0.68, 0.46, 0.57], [-0.45, 0.55, 0.71], [0.31, 0.93, 0.19], [0.77, 0.35, -0.54],
    [-0.72, 0.68, -0.13], [0.04, 0.29, -0.96]].map(v3.norm);
  const TONGUES = [[0.3, 2.2, 0.13, 1.0], [1.12, 1.1, 0.09, 0.7], [2.18, 2.7, 0.12, 0.9], [2.66, 0.9, 0.08, 0.6],
                   [3.72, 1.9, 0.16, 1.0], [4.33, 3.0, 0.1, 0.85], [5.55, 1.5, 0.12, 0.75]];
  const TIMBERS = [[1.78, -0.52, 1.0, 2.1], [2.0, -0.7, 0.8, 0], [1.62, -0.3, 0.6, 0.9], [2.06, -0.36, 0.5, 0],
                   [-2.15, -0.6, 0.9, 1.0], [-1.95, -0.84, 0.6, 0], [-2.36, -0.82, 0.5, 0.55],
                   [-0.9, 1.45, 0.55, 0.75], [-0.66, 1.62, 0.4, 0],
                   [2.72, 0.9, 0.42, 0], [0.72, -1.72, 0.55, 0], [-3.05, -1.25, 0.75, 0], [1.5, 1.95, 0.32, 0], [-1.6, -1.85, 0.5, 0]];
  const CRATER = [[0.2, 0.22, 1.0], [-0.5, -0.08, 0.6], [0.04, -0.52, 0.36]];
  const POOL_AT = [0.04, 0.34];
  const POOL = (() => {
    const rnd = FX.rng(3301), out = [];
    for (let tries = 0; tries < 400 && out.length < 20; tries++) {
      const u = rnd() * 2 - 1, v = rnd() * 2 - 1, d = Math.hypot(u, v);
      if (d > 1) continue;
      const x = POOL_AT[0] + u * 0.82 + 0.12 * v * v, z = POOL_AT[1] + v * 0.46 - 0.1 * u * u;
      if (out.some((t) => Math.hypot(t[0] - x, (t[1] - z) * 1.4) < 0.17)) continue;
      const tall = (1 - 0.55 * d) * (0.55 + 0.75 * rnd());
      out.push([x, z, 0.085 + 0.1 * rnd() * (1.2 - 0.6 * d), tall, rnd() * 50]);
    }
    return out.sort((a, b) => a[1] - b[1]);
  })();
  const RUNS = [[[0.72, 0.2], [0.98, 0.04], [1.13, -0.17], [1.38, -0.2], [1.52, -0.36], [1.72, -0.5]],
                [[-0.66, 0.26], [-0.92, 0.04], [-1.22, 0.03], [-1.4, -0.22], [-1.72, -0.34], [-2.02, -0.58]]];

  FX.defineMaterial('padconcrete', {
    tile: 2.0, relief: 0.012,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float broad = pfbm(uv, 3, 6, 5u), mid = pfbm(uv, 12, 5, 13u), grain = pfbm(uv, 96, 3, 19u);
  vec4 agg = pcell(uv, 44, 29u, 0.9);
  float stone = smoothstep(0.42, 0.3, agg.x) * step(0.7, agg.z);
  float stain = smoothstep(0.02, 0.45, pfbm(uv, 4, 6, 59u));
  float wear = smoothstep(0.1, 0.4, pfbm(uv, 6, 5, 67u));
  height = 0.6 + broad * 0.1 + mid * 0.08 + grain * 0.07 + stone * 0.07 * wear;
  vec3 c = vec3(0.24, 0.231, 0.214) * (1.0 + 0.42 * broad + 0.24 * mid + 0.22 * grain);
  c = mix(c, mix(vec3(0.15, 0.14, 0.125), vec3(0.38, 0.345, 0.29), fract(agg.z * 7.0)), stone * (0.12 + 0.7 * wear));
  c = mix(c, c * vec3(0.66, 0.6, 0.5), stain);
  albedo = c;
  rough = 0.8 - 0.18 * stain + 0.12 * grain - 0.1 * stone;
  ao = 1.0 - 0.12 * smoothstep(0.0, -0.3, grain);
}`,
  });

  const CRATERY = `
float craterY(vec2 w){
  if (dot(w, w) > 3.0) return 0.0;
  vec2 q = w + 0.24 * vec2(gnoise(vec3(w * 1.9, 3.0)), gnoise(vec3(w * 1.9, 9.0)));
  float r = length(q);
  float R = 0.86 + 0.4 * gnoise(vec3(q * 1.6, 1.0)) + 0.17 * gnoise(vec3(q * 4.7, 5.0)) + 0.1 * gnoise(vec3(q * 10.0, 7.0));
  float inside = smoothstep(R + 0.1, R - 0.17, r);
  return -(0.11 * inside + 0.23 * smoothstep(R * 0.95, 0.1, r)) + inside * gnoise(vec3(w * 9.0, 2.0)) * 0.05;
}
`;
  const DISPLACE = `
uniform float uPit;
${CRATERY}
float fxDisplace(vec2 p){ return uPit > 0.0 ? craterY(p) * uPit : 0.0; }
`;

  const glv3 = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(', ')})`;
  const glv4 = (a) => `vec4(${a.map((x) => x.toFixed(4)).join(', ')})`;
  const SHARED = `
const vec3 JETS[13] = vec3[13](${JETS.map(glv3).join(', ')});
const vec4 TONGUES[7] = vec4[7](${TONGUES.map(glv4).join(', ')});
const vec3 CRATER[3] = vec3[3](${CRATER.map(glv3).join(', ')});
`;

  const MEDIUM_MODEL = `
uniform float uDensity;
uniform vec2 uTempRange;
uniform vec2 uKelvin;
uniform float uEmit;
uniform float uFlame;
uniform float uAge;
uniform vec2 uCrust;
uniform float uHot;
uniform float uSlope;
uniform float uSunSoft;
uniform vec3 uViewS;

const vec3 SOOT_ALB = vec3(0.0475, 0.0455, 0.0395);
const vec3 DUST_ALB = vec3(0.265, 0.207, 0.152);
float dustMix(vec4 s, vec3 p){
  float cold = max(smoothstep(0.55, 0.14, s.x), smoothstep(0.75, 1.3, length(p.xz / max(uViewS.xz, vec2(0.5)))) * smoothstep(0.95, 0.45, s.x));
  return smoothstep(0.62, 0.12, p.y / max(uViewS.y, 0.5)) * cold * (1.0 - smoothstep(0.9, 2.0, uAge));
}
float sootSigma(float soot){ return uDensity * smoothstep(0.012, 0.26, soot) * (0.4 + min(soot, 1.6)); }
float tempX(float T){ return saturate((T - uTempRange.x) / (uTempRange.y - uTempRange.x)); }
vec3 fireRadiance(float x){
  vec3 c = blackbodyColor(mix(uKelvin.x, uKelvin.y, x));
  return c * uEmit * exp(uSlope * (x - 1.0)) * smoothstep(0.015, 0.16, x) * (1.0 + uHot * smoothstep(0.55, 0.92, x));
}
`;

  const MEDIUM = `
${MEDIUM_MODEL}
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  float dust = dustMix(s, p);
  float sig = sootSigma(max(s.z - 0.025, 0.0)) * mix(1.0, 0.45, dust);
  sigmaT = sig;
  albedo = mix(SOOT_ALB, DUST_ALB, dust);
  float x = tempX(s.x + min(s.w, 2.0) * 0.25);
  float crust = smoothstep(uCrust.x - 0.22, uCrust.x + 0.22, 0.5 + (0.62 - x) * 0.45);
  float tx = x * mix(1.0, 0.5, crust);
  emission = fireRadiance(tx) * 1.3 * (sig + 0.2) * (1.0 - 0.7 * dust)
           + blackbodyColor(1750.0) * min(s.w, 2.5) * uFlame * 0.12 * (1.0 - crust);
}
`;

  const FIRE_MARCH = `
#include <common>
#include <color>
#include <noisetex>
#include <scenedepth>
#include <sdf>
#include <domain>
#include <strata>
${MEDIUM_MODEL}
uniform ivec3 uN;          uniform ivec2 uTile;
uniform ivec3 uNHalf;      uniform ivec2 uTileHalf;
uniform ivec3 uNQuarter;   uniform ivec2 uTileQuarter;
uniform ivec3 uNOcc;       uniform ivec2 uTileOcc;
uniform sampler2D uScal, uRest0, uRest1, uLightVol, uRadiance, uOcc;
uniform vec2 uRestW;
uniform float uVoxel, uStepVox, uFrame, uDensityCut, uFireScatter, uErodeRef;
uniform vec3 uSunDir, uSunColor, uSkyColor, uGroundColor;
uniform vec3 uPhase;
uniform vec4 uDet;
uniform float uFxEdgeFade, uFxEdgeBottom;
uniform vec3 uVFirePos;
uniform vec4 uVFires[7];
uniform vec4 uCore;
uniform vec2 uCoreI;
uniform vec4 uFingA[28];
uniform vec4 uFingB[28];
uniform float uFingI;
uniform float uLate;
uniform sampler2D uVel;
uniform float uLag;
uniform vec4 uGrow;
uniform float uYoung;
uniform float uRoll;
#define BALL_A 0.58
#define BALL_C 0.88
#define BALL_B 1.04
const mat3 SMOKE_ROT = mat3(0.36, -0.8, 0.48, 0.48, 0.6, 0.64, -0.8, 0.0, 0.6);
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oAux;

vec4 atlas(sampler2D s, vec3 u, ivec3 n, ivec2 tile){
  vec3 g = clamp(u * vec3(n), vec3(0.5), vec3(n) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf;
  int z0 = int(zf), z1 = min(z0 + 1, n.z - 1);
  vec2 size = vec2(n.xy * tile);
  vec2 a = vec2(ivec2(z0 % tile.x, z0 / tile.x) * n.xy) + g.xy;
  vec2 b = vec2(ivec2(z1 % tile.x, z1 / tile.x) * n.xy) + g.xy;
  return mix(textureLod(s, a / size, 0.0), textureLod(s, b / size, 0.0), fz);
}
float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * mu, 1e-3), 1.5); }
float phaseFn(float mu, float k){ return mix(hg(mu, uPhase.x * k), hg(mu, uPhase.y * k), uPhase.z); }

const vec4 NMEAN = vec4(0.745, 0.478, 0.5, 0.48);
vec4 flowNoise(vec3 r0, vec3 r1, vec2 w, float f, vec3 off){
  vec4 a = textureLod(uNoise, r0 * f + off, 0.0);
  if (w.y <= 0.0) return a;
  vec4 b = textureLod(uNoise, r1 * f + off + vec3(0.37, 0.61, 0.19), 0.0);
  return NMEAN + (a - NMEAN) * w.x + (b - NMEAN) * w.y;
}
vec3 gWq;
float gWW;
float gRe;
#define LATE_F (0.6 / 0.95)
vec4 detail(vec3 e, vec3 r0, vec3 r1, vec3 sh, vec2 w, float f, vec3 off){
  if (uYoung >= 0.999) return textureLod(uNoise, (e + sh) * f + off, 0.0);
  vec4 b;
  float wf = f * LATE_F * mix(1.45, 1.1, smoothstep(2.4, 5.2, uAge));
  if (gWW >= 0.999) b = textureLod(uNoise, (gWq + sh) * wf + off, 0.0);
  else {
    b = flowNoise(r0 + sh, r1 + sh, w, f, off);
    if (gWW > 0.001){
      vec4 c = textureLod(uNoise, (gWq + sh) * wf + off, 0.0);
      b = NMEAN + ((b - NMEAN) * (1.0 - gWW) + (c - NMEAN) * gWW) * inversesqrt(gWW * gWW + (1.0 - gWW) * (1.0 - gWW));
    }
  }
  if (uYoung <= 0.001) return b;
  vec4 a = textureLod(uNoise, (e + sh) * f + off, 0.0);
  float k = inversesqrt(uYoung * uYoung + (1.0 - uYoung) * (1.0 - uYoung));
  return NMEAN + ((a - NMEAN) * uYoung + (b - NMEAN) * (1.0 - uYoung)) * k;
}
#define SEED_FACE vec3(0.79, 0.73, 0.57)
vec4 reseed(vec4 a, vec4 o, float k){ return NMEAN + ((a - NMEAN) * (1.0 - k) + (o - NMEAN) * k) * inversesqrt(k * k + (1.0 - k) * (1.0 - k)); }
vec4 det(vec3 e, vec3 r0, vec3 r1, vec3 sh, vec2 w, float f, vec3 off){
  vec4 a = detail(e, r0, r1, sh, w, f, off);
  if (gRe > 0.001) a = reseed(a, detail(e, r0, r1, sh, w, f, off + SEED_FACE), gRe);
  return a;
}
vec3 churn(vec3 q){
  return vec3(textureLod(uNoise, q, 0.0).b, textureLod(uNoise, q + vec3(0.31, 0.57, 0.13), 0.0).b, textureLod(uNoise, q + vec3(0.67, 0.17, 0.79), 0.0).b) - 0.5;
}
vec3 rollBall(vec3 e, float turn){
  float rho = length(e.xz);
  vec2 d = vec2(rho - 0.62, e.y - 0.05);
  float a = turn * exp(-dot(d, d) * 1.3), ca = cos(a), sa = sin(a);
  d = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y);
  e.xz += e.xz / max(rho, 0.2) * (max(0.62 + d.x, 0.0) - rho) * smoothstep(0.0, 0.35, rho);
  e.y = 0.05 + d.y;
  return e;
}
float relief(vec4 A){ return linstep(0.62, 0.86, A.r) * 0.62 + linstep(0.3, 0.68, A.g) * 0.38; }
vec3 billows(vec4 m, vec4 a, vec4 c){
  return vec3(linstep(0.3, 0.68, m.g) * 0.6 + linstep(0.6, 0.88, m.r) * 0.4,
              linstep(0.3, 0.68, a.g) * 0.6 + linstep(0.62, 0.86, a.r) * 0.4,
              linstep(0.3, 0.68, c.g) * 0.7 + linstep(0.62, 0.86, c.r) * 0.3);
}
float bodySigma(float z, float b){
  float d = z - (0.34 + 0.6 * saturate(z - 0.35)) * (1.0 - b);
  return uDensity * 0.9 * smoothstep(0.0, 0.1, d) * (0.5 + clamp(d, 0.0, 1.0));
}

void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  oColor = vec4(0.0, 0.0, 0.0, 1.0);
  oAux = vec4(1e4, 0.0, 0.0, 1.0);
  vec2 hit = boxHit(ro, rd, uDomMin, uDomMin + uDomSize);
  float tn = max(hit.x, 0.0), tf = min(hit.y, sceneDistance(uv));
  if (tf <= tn) return;

  float ds = uStepVox * uVoxel;
  float jit = uFxStrata.z > 1.5 ? (uFxStrata.y + 0.5) / uFxStrata.z : fxStratum(gl_FragCoord.xy, uFrame);
  float t = tn + ds * jit;
  float smk = smoothstep(0.85, 1.3, uAge);
  vec3 sunU = vec3(0.0), sunQ = SMOKE_ROT * (uSunDir * vec3(1.0, 0.9, 1.0)) * 0.65;
  float mu = dot(rd, uSunDir);
  float ph0 = phaseFn(mu, 1.0), ph1 = phaseFn(mu, 0.55), ph2 = phaseFn(mu, 0.3);
  vec3 cellSize = uDomSize / vec3(uNOcc);
  vec3 invRd = 1.0 / (sign(rd) * max(abs(rd), vec3(1e-5)) + vec3(equal(rd, vec3(0.0))) * 1e-5);
  float solo = smoothstep(0.5, 0.98, uLate);
  float young = 1.0 - smoothstep(0.6, 1.4, uAge);
  vec2 rw = solo >= 1.0 ? vec2(1.0, 0.0) : mix(uRestW, vec2(1.0, 0.0), solo);
  rw /= max(length(rw), 1e-4);
  float fA = uDet.x, fB = uDet.x * 2.5;
  bool coreOn = uCoreI.x > 0.01, fingOn = uFingI > 0.01;
  vec3 col = vec3(0.0);
  float T = 1.0, wsum = 0.0, dsum = 0.0, heat = 0.0;
  float hkOn = smoothstep(0.2, 0.27, uAge) * (1.0 - smoothstep(0.52, 0.62, uAge));
  float puffW = smoothstep(0.17, 0.24, uAge) * (1.0 - smoothstep(0.5, 0.64, uAge));
  vec3 puffDir = normalize(vec3(1.58 + 2.7 * (uAge - 0.3), 1.86 - 0.3 * (uAge - 0.3), 0.2) - ro);
  vec3 hkDir = normalize(vec3(1.87 + 1.3 * (uAge - 0.4), 1.3 + 0.4 * (uAge - 0.4), 1.0) - ro);
  vec3 hkDir2 = normalize(vec3(1.22 + 1.43 * (uAge - 0.367), 2.19 + 1.9 * (uAge - 0.367), 0.5) - ro);
  float cut = 1.0;
  float faceW = smoothstep(0.23, 0.265, uAge) * (1.0 - smoothstep(0.345, 0.38, uAge));
  vec3 faceDir = normalize(vec3(-0.46, 1.9, 1.0) - ro);
  float earOn = smoothstep(0.2, 0.27, uAge) * (1.0 - smoothstep(0.62, 0.76, uAge));
  vec3 earDir = normalize(vec3(0.0, 2.73, 0.5) + vec3(1.2, 2.0, 0.0) * (uAge - 0.3) - ro);
  vec3 earDir2 = normalize(vec3(-0.9, 2.62, 0.5) + vec3(0.4, 1.5, 0.0) * (uAge - 0.3) - ro);
  float spotW = smoothstep(0.13, 0.23, uAge) * (1.0 - smoothstep(0.36, 0.46, uAge));
  float orbW = smoothstep(0.52, 0.64, uAge) * (1.0 - smoothstep(1.05, 1.2, uAge));
  vec3 orbDir = normalize(vec3(-0.86 - 0.45 * (uAge - 0.83), 1.61 + 0.95 * (uAge - 0.83), 1.0) - ro);
  float lampW = smoothstep(1.02, 1.09, uAge) * (1.0 - smoothstep(1.24, 1.32, uAge));
  vec3 lampDir = normalize(vec3(0.24, 0.84, 1.0) - ro);
  float ringW = smoothstep(1.1, 1.2, uAge) * (1.0 - smoothstep(1.45, 1.58, uAge));
  vec3 ringDir = normalize(vec3(1.28, 2.89 + 1.0 * (uAge - 1.32), 1.0) - ro);
  float twinW = smoothstep(1.3, 1.4, uAge) * (1.0 - smoothstep(1.72, 1.82, uAge));
  vec3 twinL = normalize(vec3(1.2, 1.39, 1.0) - ro), twinR = normalize(vec3(1.6 + 0.55 * (uAge - 1.55), 1.4, 1.0) - ro);
  float blazeW = smoothstep(0.32, 0.5, uAge) * (1.0 - smoothstep(0.95, 1.2, uAge));
  vec3 blazeDir = normalize(vec3(0.1 + 0.55 * (uAge - 0.5), 1.28 + 0.15 * (uAge - 0.5), 0.6) - ro);
  float scrapW = 0.0, scrapR = 0.0;
  vec3 scrapDir = vec3(0.0);
  if (uAge > 1.2 && uAge < 3.2){
    vec3 at = uAge < 1.66 ? vec3(1.36, 4.85, 0.11) : uAge < 2.2 ? vec3(2.96, 3.9, 0.17) : vec3(4.41, 7.32, 0.12);
    vec2 when = uAge < 1.66 ? vec2(1.43, 0.15) : uAge < 2.2 ? vec2(1.8, 0.07) : vec2(3.0, 0.08);
    scrapW = smoothstep(when.y + 0.075, when.y, abs(uAge - when.x));
    scrapDir = normalize(vec3(at.xy + vec2(0.2, 0.75) * (uAge - when.x), 0.0) - ro);
    scrapR = at.z;
  }
  float lidW = smoothstep(3.35, 3.65, uAge) * (1.0 - smoothstep(4.25, 4.5, uAge));
  float lid = rd.y / max(-rd.z, 0.1) - (0.875 + 0.15 * max(uAge - 4.0, 0.0) - 1.1 * sq(rd.x / max(-rd.z, 0.1) - 0.22));
  float goutW = smoothstep(2.2, 2.6, uAge) * (1.0 - smoothstep(3.5, 4.0, uAge));
  vec3 goutDir = normalize(vec3(0.96 + 0.6 * (uAge - 3.0), 3.77 + 0.3 * (uAge - 3.0), 1.0) - ro);
  float crownW = smoothstep(2.0, 2.6, uAge) * (1.0 - smoothstep(3.2, 4.2, uAge));
  float bent0 = -1e4;
  vec2 pulse0 = vec2(0.0), pulse1 = vec2(0.0);
  for (int i = 0; i < 520; i++){
    if (t >= tf || T < 0.006) break;
    vec3 p = ro + rd * t;
    vec3 ps = p;
    float wid = 1.0, midX = 0.17 * max(uAge - 0.8, 0.0);
    if (uLate > 0.001){
      float axis = (clamp(0.2 * (uAge - 0.8), 0.0, 1.0) + 0.4 * smoothstep(1.0, 3.8, p.y) * smoothstep(2.0, 4.0, uAge)) * uViewS.x;
      axis = mix(0.05, axis, smoothstep(0.4, 3.2, p.y));
      float high = max(p.y - 1.2, 0.0);
      float yb = floor(p.y * 4.0);
      if (yb != bent0){
        bent0 = yb;
        float y0 = yb * 0.25, y1 = y0 + 0.25;
        pulse0 = vec2(textureLod(uNoise, vec3(0.37, y0 * 0.075 - uAge * 0.067, 0.61), 0.0).b, textureLod(uNoise, vec3(0.71, y0 * 0.06 - uAge * 0.052, 0.23), 0.0).b) - 0.5;
        pulse1 = vec2(textureLod(uNoise, vec3(0.37, y1 * 0.075 - uAge * 0.067, 0.61), 0.0).b, textureLod(uNoise, vec3(0.71, y1 * 0.06 - uAge * 0.052, 0.23), 0.0).b) - 0.5;
      }
      vec2 ps2 = mix(pulse0, pulse1, p.y * 4.0 - yb);
      float pulse = ps2.x, sway = ps2.y;
      wid = mix(1.0, mix(1.12, 1.38, smoothstep(0.5, 4.8, p.y)) * (1.0 + 0.72 * pulse), uLate);
      float bent = axis + uLate * (0.07 * high * sqrt(high) + 0.7 * sway * smoothstep(0.8, 2.5, p.y));
      bent -= 0.6 * smoothstep(3.6, 6.5, uAge) * (1.0 - smoothstep(0.5, 2.6, p.y));
      midX = mix(midX, bent, uLate);
      ps.x = mix(p.x, axis + (p.x - bent) / wid, uLate);
      ps.z = mix(p.z, p.z / wid, uLate);
      if (crownW > 0.0 && p.y > 3.5)
        ps.y += 0.8 * crownW * smoothstep(3.5, 6.0, p.y) * exp(-sq((p.x + 1.5) / 1.1));
    }
    float dsw = ds * mix(1.0, clamp(wid, 1.0, 1.35), uLate);
    vec3 u = (ps - uDomMin) / uDomSize;
    vec3 pc = ps / max(uViewS, vec3(0.5));
    bool nearCore = (coreOn && dot(pc - uCore.xyz, pc - uCore.xyz) < sq(uCore.w * 2.35)) || (fingOn && dot(pc - uCore.xyz, pc - uCore.xyz) < 10.0);
    ivec3 oc = clamp(ivec3(u * vec3(uNOcc)), ivec3(0), uNOcc - 1);
    vec4 occ = texelFetch(uOcc, ivec2(oc.z % uTileOcc.x, oc.z / uTileOcc.x) * uNOcc.xy + oc.xy, 0);
    if (!nearCore && occ.z + occ.w + occ.y * 0.25 + max(occ.x - 0.2, 0.0) < max(uDensityCut, 0.001)){
      vec3 cellMin = uDomMin + vec3(oc) * cellSize;
      vec3 far = (cellMin + step(vec3(0.0), rd) * cellSize - ro) * invRd;
      float ex = min(far.x, min(far.y, far.z));
      if (uLate > 0.001){
        float k = mix(1.0, 1.0 / wid, uLate);
        vec3 rw1 = rd * vec3(k, 1.0, k);
        far = (cellMin + step(vec3(0.0), rw1) * cellSize - ps) / (sign(rw1) * max(abs(rw1), vec3(1e-5)) + vec3(equal(rw1, vec3(0.0))) * 1e-5);
        ex = t + max(min(far.x, min(far.y, far.z)), 0.0) * (crownW > 0.0 ? 0.6 : 0.85);
      }
      t += ds * max(1.0, ceil((ex - t) / ds));
      continue;
    }
    if (uLag > 1e-5) u -= atlas(uVel, u, uN, uTile).xyz * uViewS * uLag / uDomSize;
    vec3 us = u;
    float ragged = max(uLate, smoothstep(1.2, 1.8, uAge));
    if (ragged > 0.001) us += clamp(textureLod(uNoise, p * 0.8 - vec3(0.0, uAge * 0.18, 0.0), 0.0).gba - vec3(0.48, 0.5, 0.48), -0.3, 0.3) * 0.42 * ragged / uDomSize;
    vec4 s = atlas(uScal, us, uN, uTile);
    float support = s.z + s.w + max(s.x - 0.3, 0.0) + s.y * 0.2;
    if (!nearCore && support < uDensityCut){ t += dsw; continue; }
    vec3 e = vec3(0.0), eC = vec3(0.0), eB = vec3(0.0);
    if (uYoung > 0.001){
      vec3 e0 = (pc - uGrow.xyz) / uGrow.w;
      float turn = min(uAge, 0.9);
      e = rollBall(e0, uRoll);
      eC = rollBall(e0, uRoll + 0.2 * turn);
      eB = rollBall(e0, uRoll + 0.4 * turn);
      eC.y -= 0.3 * turn; eB.y -= 0.6 * turn;
    }

    vec3 r0 = vec3(0.0), r1 = vec3(0.0);
    gWW = max(max(uLate, smk > 0.0 ? smoothstep(0.8, 1.32, uAge) : 0.0), mix(0.92, 0.85, smoothstep(0.9, 2.0, p.y)) * smoothstep(1.0, 1.5, uAge));
    if (gWW < 0.999){
      r0 = atlas(uRest0, u, uN, uTile).xyz; r1 = atlas(uRest1, u, uN, uTile).xyz;
      r0.y *= 1.6; r1.y *= 1.6;
    }
    if (gWW > 0.001){
      vec3 curl = smk < 0.999 ? textureLod(uNoise, p * 0.23 + vec3(0.0, uAge * 0.05, 0.31), 0.0).bga - vec3(0.5, 0.48, 0.48) : vec3(0.0);
      if (smk > 0.0) curl = mix(curl, curlT(p * 0.1 + vec3(0.13, uAge * 0.03, 0.31)) * 0.12, smk);
      gWq = SMOKE_ROT * ((p - vec3(0.22, 0.6, 0.0) * uAge + curl * 0.35) * vec3(1.0, 0.9, 1.0)) * 0.65 + vec3(0.43, 0.19, 0.71);
    }
    float spot = 0.0;
    if (spotW > 0.0){
      vec3 q = p - ro;
      spot = spotW * (1.0 - smoothstep(0.16, 0.35, length(q - faceDir * dot(q, faceDir))));
    }
    gRe = spot;
    vec4 A = det(e * BALL_A, r0, r1, vec3(0.0), rw, fA, vec3(0.0));
    vec3 sw = vec3(A.b - 0.5, A.a - 0.48, A.g - 0.48);
    vec4 C = det(eC * BALL_C, r0, r1, sw * 0.13, rw, fA * 2.2, vec3(0.44, 0.12, 0.6));
    vec4 B = uLate >= 1.0 ? NMEAN : det(eB * BALL_B, r0, r1, sw * 0.08, rw, fB, vec3(0.17, 0.66, 0.33));
    vec4 M = det(e, r0, r1, sw * 0.1, rw, fA * 0.36, vec3(0.53, 0.19, 0.83));
    float mass = linstep(0.55, 0.86, M.r), massK = 1.0 - 0.3 * uLate;
    vec3 bendA = mix(vec3(A.b, C.b, A.a) - vec3(0.5, 0.5, 0.48), vec3(A.b - 0.5, (A.g - 0.478) * 0.75, (A.r - 0.745) * 1.4), uLate);
    float ripe = smoothstep(0.8, 1.5, uAge);
    vec3 warp = bendA * uDet.z * (1.0 - 0.3 * uLate) + (vec3(C.a, B.b, C.g) - vec3(0.48, 0.5, 0.48)) * uDet.z * 0.45 * (1.0 - 0.85 * uLate) * (1.0 - 0.6 * ripe);
    float wrench = uYoung * smoothstep(0.08, 0.24, uAge);
    vec3 lf = vec3(0.0);
    if (wrench > 0.001){
      lf = vec3(textureLod(uNoise, e * 0.23 + vec3(0.71, 0.13, 0.47), 0.0).b, textureLod(uNoise, e * 0.23 + vec3(0.19, 0.61, 0.89), 0.0).b,
                     textureLod(uNoise, e * 0.23 + vec3(0.43, 0.97, 0.07), 0.0).b) - 0.5;
      warp += lf * 1.05 * wrench;
    }
    warp *= 1.0 - 0.6 * smk;
    if (smk > 0.0) warp += curlT(p * 0.06 - vec3(0.2, uAge * 0.085, 0.45)) * mix(0.5, 0.9, smoothstep(3.2, 4.6, uAge)) * smk * mix(1.0, smoothstep(0.4, 1.6, p.y), uLate);
    vec3 br = vec3(0.5), outw = vec3(0.0);
    float push = smoothstep(0.15, 0.45, uAge);
    if (push > 0.0){
      br = billows(M, A, C);
      outw = vec3(p.x - midX, (p.y - mix(1.3, 4.8, smoothstep(0.3, 3.0, uAge))) * 0.55, p.z);
      outw *= push / max(length(outw), 0.7);
      float swell = (br.x - 0.5) * 0.8 + (br.y - 0.5) * 0.45;
      warp -= outw * swell * (swell < 0.0 ? 0.6 : 1.0);
    }
    if (spot > 0.001) warp += churn((p - vec3(0.0, 0.6, 0.0) * uAge) * 0.45 + SEED_FACE.zxy) * 0.45 * spot;
    float z0 = s.z;
    s = atlas(uScal, u + warp / uDomSize, uN, uTile);

    float lump = linstep(0.62, 0.86, A.r), knob = linstep(0.3, 0.68, A.g);
    float cauli = linstep(0.62, 0.86, C.r) * 0.55 + linstep(0.3, 0.68, C.g) * 0.45;
    float grain = linstep(0.3, 0.66, B.a), micro = linstep(0.62, 0.86, B.r);
    float h0 = lump * 0.62 + knob * 0.38;
    float h = h0 * (0.5 + 0.18 * ripe) + cauli * 0.29 * (1.0 - 0.4 * ripe) + micro * 0.11 * (1.0 - 0.75 * ripe) + mix(0.1, mass * 0.2, massK);
    float x = tempX(s.x + min(s.w, 2.0) * 0.25);
    float fresh = 1.0 - smoothstep(0.22, 0.30, uAge);
    if (fresh > 0.001 && x < 0.6){
      vec3 uw = u + warp / uDomSize, reach = 0.42 / uDomSize;
      float around = 0.0;
      for (int k = 0; k < 4; k++){
        vec3 o = vec3(k < 2 ? 1.0 : -1.0, k == 0 || k == 3 ? 1.0 : -1.0, k == 0 || k == 2 ? 1.0 : -1.0) * 0.577;
        vec4 nb = atlas(uScal, uw + o * reach, uN, uTile);
        around += tempX(nb.x + min(nb.w, 2.0) * 0.25);
      }
      x = max(x, around * 0.300 * fresh);
    }
    float blot = linstep(0.32, 0.68, M.b);
    float dust = dustMix(s, p);
    dust = max(dust, 0.85 * smoothstep(0.75, 0.15, p.y) * smoothstep(3.2, 1.5, s.x) * smoothstep(0.02, 0.15, uAge) * (1.0 - smoothstep(0.9, 1.6, uAge)) * (0.3 + 0.7 * blot)
                     * mix(0.6, 1.0, smoothstep(0.4, 1.2, length(p.xz))));
    float carve = uDet.y * uErodeRef * (1.0 - h) * mix(1.0, 0.6, dust) * mix(1.0, 0.9 * saturate(s.z * 1.4), uLate);
    float bite = (1.0 - mass) * (0.11 * smoothstep(0.12, 0.34, uAge) + 0.05 * smoothstep(1.0, 1.6, uAge)) * (1.0 - uLate) * (1.0 - dust);
    float soot = max(s.z - carve - bite - (1.0 - grain) * uDet.y * 0.11 * (1.0 - 0.8 * uLate) * (1.0 - 0.65 * ripe), 0.0) * (1.0 + carve);
    soot = max(soot - 0.13 * smoothstep(0.25, 0.6, uAge) * (1.0 - uLate) * (1.0 - 0.6 * ripe) * (1.0 - dust) * smoothstep(0.6, 0.15, s.z)
               * smoothstep(0.62, 0.3, micro * 0.45 + cauli * 0.55), 0.0);
    if (earOn > 0.0){
      vec3 q = p - ro, o1 = q - earDir * dot(q, earDir), o2 = q - earDir2 * dot(q, earDir2);
      float k = earOn * max(exp(-dot(o1, o1) * 9.0), 0.6 * exp(-dot(o2, o2) * 9.0));
      if (k > 0.01) soot = max(soot - k * (0.14 + 0.72 * smoothstep(0.62, 0.34, cauli * 0.6 + lump * 0.2 + grain * 0.2)), 0.0);
    }
    float sig = sootSigma(max(soot - 0.03 * uLate - (1.0 - mass) * 0.035 * (1.0 - uLate) * (1.0 - dust), 0.0)) * mix(1.0, 0.55 * (0.05 + 1.75 * smoothstep(0.32, 0.72, mix(lump * 0.35 + cauli * 0.45 + grain * 0.2, lump * 0.6 + knob * 0.3 + cauli * 0.1, ripe))), dust) * mix(1.0, smoothstep(0.015, 0.2, s.z), uLate)
              * (1.0 + 0.4 * uLate * smoothstep(0.12, 0.4, s.z)) * mix(1.0, 0.2 + 1.45 * mass, 0.7 * uLate);
    sig *= 1.0 - 0.45 * dust * smoothstep(1.9, 2.9, length(p.xz)) * smoothstep(0.45, 1.0, uAge);

    cut = 1.0;
    if (puffW > 0.0){
      vec3 off = p - ro - puffDir * dot(p - ro, puffDir);
      float k = puffW * exp(-dot(off, off) * 3.6) * smoothstep(1.1, 1.42, p.x);
      cut = 1.0 - k * mix(0.55, 1.0, smoothstep(0.66, 0.34, cauli * 0.6 + micro * 0.4));
      sig *= cut;
    }

    if (scrapW > 0.0){
      vec3 q = p - ro, o = q - scrapDir * dot(q, scrapDir);
      cut *= 1.0 - scrapW * smoothstep(scrapR + 0.07, scrapR, length(o) + (cauli - 0.5) * 0.08);
    }
    sig *= mix(1.0, smoothstep(0.24, 0.62, cauli * 0.55 + micro * 0.2 + saturate(s.z * 1.7) * 0.48), uLate * 0.85);
    sig *= mix(1.0, smoothstep(0.05, 0.5, mass * 0.6 + saturate(s.z * 1.5) * 0.45), uLate * 0.9);
    sig *= mix(1.0, (1.0 - 0.3 * smoothstep(3.0, 5.8, p.y)) / max(wid, 0.8), uLate);

    vec3 bw = vec3(0.0);
    float hb = 0.5, clean = smk * (1.0 - 0.1 * dust);
    if (clean > 0.0){
      bw = mix(vec3(0.22, 0.46, 0.32), vec3(0.38, 0.36, 0.26), smoothstep(0.8, 4.2, p.y));
      hb = dot(bw, br);
      float sg = bodySigma(s.z, hb) * mix(1.0, 0.6, dust) * mix(smoothstep(0.1, 0.42, s.z), 1.0, smoothstep(0.15, 1.1, p.y))
               * smoothstep(0.05, 0.2, s.z) * smoothstep(0.07, 0.3, z0) * mix(1.0, 1.0 / max(wid, 0.8), uLate) * cut;
      if (lidW > 0.0) sg *= mix(1.0, exp(-max(lid + (hb - 0.5) * 0.05, 0.0) * 50.0), lidW);
      sig = mix(sig, sg, clean);
      h = mix(h, hb, clean);
    }
    float fineK = 1.0 - 0.45 * uYoung;
    float field = 0.5 + (h0 - 0.49) * 0.6 + (cauli - 0.49) * 0.66 + (micro - 0.5) * 0.22 * fineK + (grain - 0.5) * 0.06 * fineK
                + (0.55 - x) * 0.22 + (blot - 0.5) * 0.3 + (mass - 0.45) * mix(0.5, 0.82, uYoung) * massK
                + 0.2 * smoothstep(1.1, 2.0, uAge) * smoothstep(0.42, 0.62, h);
    if (blazeW > 0.0){
      vec3 q = p - ro, o = q - blazeDir * dot(q, blazeDir);
      field -= 0.4 * blazeW * exp(-dot(o, o) * 3.0);
    }
    vec3 hc = e - vec3(0.0, -0.22, 0.0);
    float heart = exp(-dot(hc, hc) * 1.6);
    float crustW = uCrust.y * mix(1.0, 0.6, young);
    float crust = smoothstep(uCrust.x - crustW, uCrust.x + crustW, field);
    float fold = smoothstep(0.09, 0.0, abs(C.b - 0.5));
    float seam = smoothstep(0.085, 0.0, abs(B.b - 0.5));
    float rim = exp(-sq((field - uCrust.x + uCrust.y) / 0.07));
    float thread = smoothstep(0.075, 0.0, abs(B.g - 0.47)) * smoothstep(0.35, 0.65, micro + grain * 0.4);
    float Tx = x * mix(1.0, mix(0.3, 0.17, young) * mix(1.0, 0.55 + 1.15 * smoothstep(0.3, 0.75, micro * 0.6 + knob * 0.4), young), crust)
             + uDet.w * ((grain - 0.5) * 0.12 * (1.0 - ripe) + (0.45 - cauli) * 0.32 * (1.0 - 0.6 * ripe) - (fold * 0.2 * (1.0 - crust) - seam * 0.13 * crust * (1.0 - 0.85 * smoothstep(1.2, 2.0, uAge))) * (1.0 - 0.7 * ripe)
                         - (blot - 0.5) * 0.12 - thread * 0.22 * (1.0 - crust) * (1.0 - ripe)) * smoothstep(0.08, 0.45, x)
             + rim * x * 0.08 * (1.0 - 0.7 * ripe);
    Tx += ((linstep(0.35, 0.65, B.g) - 0.5) * 0.14 + (linstep(0.62, 0.86, C.r) - 0.5) * 0.09) * young * smoothstep(0.08, 0.45, x);
    Tx = max(Tx, crust * x * (0.3 + 0.24 * mix(grain, blot, ripe)) * smoothstep(0.75, 0.2, mass) * (1.0 - smoothstep(0.9, 1.8, uAge)));
    Tx = max(Tx, x * 0.86 * (1.0 - smoothstep(0.20, 0.30, uAge)));
    Tx = saturate(mix(Tx, x * 0.55, uLate));
    float gap = (1.0 - crust) * wrench * (1.0 - dust);
    sig *= 1.0 - 0.78 * gap;
    Tx = saturate(Tx + (0.5 * heart + 0.9 * ((cauli - 0.5) * 0.5 + (micro - 0.5) * 0.35 + (grain - 0.5) * 0.25)) * gap);
    float mid = smoothstep(0.7, 1.3, uAge) * (1.0 - smoothstep(1.85, 2.6, uAge));
    float lick = mid * smoothstep(0.54, 0.76, blot * 0.45 + M.g * 0.55) * mix(0.45, 1.0, smoothstep(0.02, 0.15, x)) * (1.0 - dust)
               * mix(0.75, 1.0, smoothstep(0.2, 0.75, h0))
               * smoothstep(0.34, 0.68, A.a * 0.45 + M.b * 0.55)
               * smoothstep(0.18, 0.56, cauli * 0.86 + micro * 0.14)
               * mix(1.0, 0.55, smoothstep(2.0, 4.0, p.y));
    lick *= 1.0 - smoothstep(0.15, 0.45, uLate);
    if (ringW > 0.0){
      vec3 off = p - ro - ringDir * dot(p - ro, ringDir);
      float k = ringW * exp(-dot(off, off) * 16.0);
      lick *= 1.0 - 0.9 * k;
      Tx *= 1.0 - 0.45 * k;
    }
    float twinK = 0.0;
    if (twinW > 0.0){
      vec3 o1 = p - ro - twinL * dot(p - ro, twinL), o2 = p - ro - twinR * dot(p - ro, twinR);
      twinK = twinW * max(exp(-dot(o1, o1) * 24.0), exp(-dot(o2, o2) * 24.0));
      lick *= 1.0 - 0.95 * twinK;
    }
    lick *= smoothstep(0.04, 0.22, lick);
    Tx = max(Tx, min(lick * (0.58 + 0.42 * smoothstep(0.45, 0.95, lick) + 0.12 * (1.0 - C.r)), 0.84));
    Tx *= 1.0 - 0.35 * twinK;
    sig *= (1.0 - 0.16 * mid) * (1.0 - 0.65 * lick);

    float wetGrit = mix(1.0, 0.68, smoothstep(0.9, 2.2, length(p.xz)));
    vec3 alb = mix(SOOT_ALB * mix(0.75, 1.3, knob) * mix(1.0, 0.68, young) * mix(1.0, 0.66, uLate), DUST_ALB * mix(0.8, 1.15, mix(grain, knob, ripe)) * wetGrit, dust);
    alb *= mix(1.0, 0.6 + 0.62 * mass, 0.85 * uLate);
    alb *= mix(1.0, 0.74 + 0.52 * smoothstep(0.3, 0.72, cauli * 0.55 + micro * 0.25 + knob * 0.2), uLate);
    alb *= mix(1.0, 0.5 + 1.0 * smoothstep(0.25, 0.75, cauli * 0.6 + micro * 0.4), young * (1.0 - dust));
    float aged0 = smoothstep(1.0, 1.7, uAge);
    float midK = aged0 * (1.0 - uLate) * (1.0 - dust);
    alb *= mix(1.0, 0.6 + 0.75 * smoothstep(0.28, 0.72, knob * 0.45 + cauli * 0.35 + lump * 0.2), 0.7 * midK);
    alb *= mix(1.0, 0.62, midK);
    float turning = aged0 * (1.0 - smoothstep(0.7, 1.0, uLate)) * (1.0 - dust);
    alb = mix(alb, min(alb, SOOT_ALB * 1.2), turning);
    alb = mix(alb, mix(SOOT_ALB * 0.5, DUST_ALB * 0.38, dust), clean);
    float ragg = 0.5, wr = 0.0, gn = 0.5;
    if (dust > 0.05 && uAge < 1.3 && p.y < 1.2){
      float rr = length(p.xz);
      vec4 n = textureLod(uNoise, vec3(atan(p.z, p.x) * (11.0 / TAU), rr * 0.2 - uAge * 0.65, p.y * 1.2), 0.0);
      ragg = linstep(0.34, 0.68, n.g) * 0.6 + linstep(0.62, 0.86, n.r) * 0.4;
      wr = dust * smoothstep(1.2, 0.4, p.y) * smoothstep(0.45, 1.1, rr) * (1.0 - smoothstep(0.7, 1.3, uAge));
      vec2 out2 = p.xz / max(rr, 1e-3);
      gn = linstep(0.3, 0.72, textureLod(uNoise, p * 1.5 - vec3(out2.x, 0.0, out2.y) * uAge * 2.4, 0.0).a);
      sig *= mix(1.0, 0.03 + 2.9 * smoothstep(0.36, 0.72, ragg * 0.6 + micro * 0.2 + gn * 0.2), wr);
      alb *= mix(1.0, 0.4 + 1.15 * smoothstep(0.2, 0.8, ragg + 0.45 * (grain - 0.5) + 0.55 * (gn - 0.5)), wr);
    }
    if (hkOn > 0.0){
      vec3 off = p - ro - hkDir * dot(p - ro, hkDir), off2 = p - ro - hkDir2 * dot(p - ro, hkDir2);
      Tx *= 1.0 - hkOn * (0.55 * exp(-dot(off, off) * 30.0) + 0.5 * exp(-dot(off2, off2) * 25.0));
    }
    if (orbW > 0.0){
      vec3 off = p - ro - orbDir * dot(p - ro, orbDir);
      float k = orbW * exp(-dot(off, off) * 9.0);
      Tx *= 1.0 - k * (0.12 + 0.42 * smoothstep(0.62, 0.3, cauli * 0.55 + micro * 0.45));
    }
    if (lampW > 0.0){
      vec3 off = p - ro - lampDir * dot(p - ro, lampDir);
      Tx *= 1.0 - 0.42 * lampW * exp(-dot(off, off) * 35.0);
    }
    if (faceW > 0.0){
      vec3 off = p - ro - faceDir * dot(p - ro, faceDir);
      Tx *= 1.0 - faceW * 0.45 * exp(-dot(off, off) * 12.0);
    }
    Tx = min(Tx, mix(1.0, 0.72, smoothstep(0.95, 1.5, uAge)));
    vec3 em = fireRadiance(Tx) * (sig + mix(0.25, 0.16, smoothstep(0.9, 1.7, uAge))) * (1.0 - 0.75 * dust) * (1.0 + 1.3 * lick * smoothstep(0.2, 0.7, cauli * 0.6 + micro * 0.4));
    em *= cut * (1.0 + 0.55 * wrench);
    em *= mix(1.0, 0.3 + 1.6 * smoothstep(0.34, 0.66, micro * 0.45 + grain * 0.35 + knob * 0.2), ripe * (1.0 - smoothstep(0.45, 0.66, Tx)));
    em = mix(em, maxc(em) * vec3(1.0, 0.81, 0.53), 0.16 * young * smoothstep(0.88, 1.0, Tx));
    float sheet = min(s.w, 2.5) * smoothstep(0.35, 1.0, grain) * (1.0 - crust) * (1.0 - h * 0.7);
    em += blackbodyColor(1800.0) * sheet * uFlame * (1.0 - uLate);

    if (fingOn && nearCore){
      vec3 rel = pc - uCore.xyz; float len = length(rel); vec3 dn = rel / max(len, 1e-4);
      vec3 bend = textureLod(uNoise, pc * 0.45 + vec3(uCoreI.y * 0.2), 0.0).bga - vec3(0.5, 0.48, 0.48);
      float best = 1.0, along = 0.0, heatF = 0.0;
      for (int k = 0; k < 28; k++){
        vec4 Fa = uFingA[k], Fb = uFingB[k];
        if (dot(dn, Fa.xyz) < 0.82 && len > 0.45) continue;
        float q = uAge - Fb.z;
        if (q <= 0.0) continue;
        float head = 0.22 + Fa.w * (1.0 - exp(-Fb.x * q)) / Fb.x;
        float h = clamp(dot(rel, Fa.xyz), 0.15, head);
        vec3 c = Fa.xyz * h - vec3(0.0, Fb.w * h * h * 0.07, 0.0) + bend * h * 0.34;
        float u01 = saturate((h - 0.15) / max(head - 0.15, 0.05));
        float rad = Fb.y * (0.16 + 0.62 * pow(1.0 - u01, 0.7) + 0.1 * smoothstep(0.75, 0.98, u01));
        float d = (length(rel - c) - rad) / max(rad, 0.02);
        if (d < best){ best = d; along = u01; heatF = 1.0 - 0.45 * sq(1.0 - u01); }
      }
      if (best < 1.0){
        float tat = textureLod(uNoise, (rel - dn * uAge * 14.0) * 2.4, 0.0).a;
        float tat2 = textureLod(uNoise, rel * 7.0 - dn * uAge * 60.0, 0.0).a;
        float m = smoothstep(0.4, -0.45, best + (0.52 - tat) * 1.25 + (0.48 - tat2) * 0.8);
        if (m > 0.0){
          float Tx = saturate(heatF * (0.55 + (tat - 0.5) * 0.9 + 0.3 * smoothstep(0.72, 1.0, along)));
          float sg = 14.0 * m;
          em += fireRadiance(Tx) * uFingI * sg;
          sig += sg * (0.55 + 0.45 * (1.0 - along));
        }
      }
    }
    if (coreOn && nearCore){
      vec3 d = (pc - uCore.xyz) * vec3(0.84, 1.3, 0.84); float len = length(d); vec3 dn = d / max(len, 1e-4);
      float rg = textureLod(uNoise, dn * 0.75 + d * 0.9 + vec3(uCoreI.y, 0.3, 0.7), 0.0).g;
      float rg2 = textureLod(uNoise, d * 2.6 + vec3(0.2, uCoreI.y * 1.7, 0.1), 0.0).a;
      float lobe = textureLod(uNoise, dn * 0.55 + vec3(0.41, 0.13, 0.67), 0.0).g;
      float R = uCore.w * (0.25 + 0.75 * linstep(0.32, 0.66, rg) + 0.45 * linstep(0.32, 0.64, rg2) + 0.65 * linstep(0.38, 0.72, lobe));
      float c = smoothstep(R, R * 0.72, len);
      float inner = smoothstep(R * 0.8, 0.0, len);
      float hot = mix(0.1, 1.0, smoothstep(R * 0.95, R * 0.45, len));
      em += mix(blackbodyColor(2100.0), vec3(1.0, 0.95, 0.86), inner) * uCoreI.x * c * hot * (7.0 + sig);
      sig += 7.0 * c;
    }

    float fade = fxDomainFade(u, uFxEdgeFade, uFxEdgeBottom, lump) * (nearCore ? 1.0 : smoothstep(uDensityCut, uDensityCut + 0.07, support));
    sig *= fade; em *= fade;
    if (p.y < 0.9 && uAge > 1.1 && uAge < 3.8){
      float needle = exp(-sq((p.x + 0.21) / 0.11)) * smoothstep(0.95, 1.15, p.z) * smoothstep(2.15, 1.95, p.z)
                   * smoothstep(0.9, 0.6, p.y) * smoothstep(1.1, 1.4, uAge) * (1.0 - smoothstep(3.3, 3.8, uAge));
      sig *= 1.0 - 0.92 * needle; em *= 1.0 - 0.92 * needle;
    }
    float emL = maxc(em);
    if (sig < 0.02 && emL < 0.004){ heat += max(s.x - 0.35, 0.0) * dsw * T * fade; t += dsw; continue; }

    bool film = uFxStrata.z > 1.5;
    if (clean > 0.0) sunU = uSunDir / (vec3(mix(1.0, wid, uLate), 1.0, mix(1.0, wid, uLate)) * uDomSize);
    vec4 L = atlas(uLightVol, clean > 0.0 ? u + sunU * (film ? 0.65 : 0.3) * clean : u, uNHalf, uTileHalf);
    float litS = 0.5, litF = 0.5;
    float aged = max(uLate, smoothstep(1.0, 1.7, uAge));
    vec3 fireR = atlas(uRadiance, u, uNQuarter, uTileQuarter).rgb;
    if (T > 0.08){
      if (L.x < 7.0 && clean < 0.999){
        vec3 toSun = mix(uSunDir, SMOKE_ROT * uSunDir, uLate) * 0.075;
        float dl = (h0 - relief(det(e * BALL_A, r0, r1, toSun, rw, fA, vec3(0.0)))) * mix(2.2, 3.0, uLate);
        dl += (M.r - det(e, r0, r1, toSun * 3.6, rw, fA * 0.36, vec3(0.53, 0.19, 0.83)).r) * 2.6 * mix(0.45, 1.0, aged);
        if (clean < 0.999){
          vec4 Cy = det(eC * BALL_C, r0, r1, sw * 0.13 + toSun * 0.5, rw, fA * 2.2, vec3(0.44, 0.12, 0.6));
          dl += (cauli - linstep(0.62, 0.86, Cy.r) * 0.55 - linstep(0.3, 0.68, Cy.g) * 0.45) * 1.5;
        }
        litS = saturate(0.5 + dl / (1.0 + 1.4 * aged * abs(dl)));
      }
      if (maxc(fireR) > 0.02){
        vec3 F = uVFirePos - p; F *= inversesqrt(dot(F, F) + 1e-4);
        F = mix(F, SMOKE_ROT * F, uLate) * 0.075;
        float dl = (h0 - relief(det(e * BALL_A, r0, r1, F, rw, fA, vec3(0.0)))) * mix(2.2, 1.6, uLate);
        litF = saturate(0.5 + dl / (1.0 + 1.4 * aged * abs(dl)));
      }
    }
    float od = L.x * mix(1.45, 0.65, litS);
    float odN = 0.0;
    if (clean > 0.0 && T > 0.04){
      vec3 u1 = u + warp / uDomSize;
      for (int k = 0; k < 3; k++){
        if (!film && k > 0) break;
        float at = film ? (k == 0 ? 0.055 : k == 1 ? 0.17 : 0.42) : 0.13, len = film ? (k == 0 ? 0.11 : k == 1 ? 0.18 : 0.36) : 0.3;
        vec4 A2 = det(e * BALL_A, r0, r1, sunQ * at, rw, fA, vec3(0.0));
        vec4 C2 = det(eC * BALL_C, r0, r1, sw * 0.13 + sunQ * at, rw, fA * 2.2, vec3(0.44, 0.12, 0.6));
        vec3 b2 = billows(M, A2, C2);
        odN += bodySigma(atlas(uScal, u1 + sunU * at + outw * ((br.y - b2.y) * 0.45) / uDomSize, uN, uTile).z, dot(bw, b2)) * len;
      }
      od = mix(od, odN + L.x * 0.7, clean);
      litS = mix(litS, 0.5, clean);
    }
    float sun = (ph0 * exp(-od) + 0.45 * ph1 * (1.0 - 0.25 * uLate) * exp(-od * 0.3) + 0.2 * ph2 * (1.0 - 0.6 * uLate) * exp(-od * 0.09)) * mix(mix(0.3, 0.7, uSunSoft), mix(mix(1.5, 1.1, uSunSoft), 1.0, 0.3 * aged), litS);
    float knobby = 0.15 * smoothstep(2.0, 2.6, uAge);
    sun *= mix(1.0, 0.2 + 1.6 * smoothstep(0.25, 0.75, h0 * (0.85 - knobby) + cauli * (0.15 + knobby)), aged * (1.0 - dust) * (0.55 + 0.45 * (1.0 - uLate)) * (1.0 - clean));
    sun *= mix(1.0, 0.5 + 1.1 * smoothstep(0.3, 0.7, h0 * 0.7 + cauli * 0.3), ripe * (1.0 - uLate) * (1.0 - clean));
    sun *= mix(1.0, mix(1.4, 2.9, smoothstep(1.6, 3.0, uAge)), clean);
    if (goutW > 0.0){
      vec3 off = p - ro - goutDir * dot(p - ro, goutDir);
      sun *= 1.0 - 0.7 * goutW * exp(-dot(off, off) * 1.6);
    }
    float upness = saturate(u.y * 1.5);
    vec3 amb = uSkyColor * (0.32 + 0.68 * exp(-L.y * 0.45)) * mix(0.6, 1.0, upness) * mix(0.45 + 1.1 * h, 0.13 + 1.3 * h, clean)
             + uGroundColor * (1.0 - upness);
    vec3 fire = fireR * uFireScatter * mix(0.35, 1.65, litF);
    float farOut = smoothstep(1.6, 2.8, length(p.xz)) * smoothstep(0.4, 0.9, uAge);
    fire *= 1.0 + dust * (2.3 + 3.2 * young) * (1.0 - 0.68 * farOut) + 0.7 * young * (1.0 - smoothstep(0.2, 0.9, p.y / max(uViewS.y, 0.5)));
    fire *= mix(1.0, 0.2 + 1.15 * smoothstep(0.3, 0.75, ragg * 0.55 + gn * 0.45), wr);
    float grit = dust * young * (1.0 - uLate);
    if (grit > 0.01){
      fire = mix(fire, vec3(dot(fire, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.45, 0.98, 0.66), 0.4 * grit);
      fire *= mix(1.0, 0.3 + 1.5 * smoothstep(0.25, 0.75, h0 * 0.7 + cauli * 0.3), grit);
    }
    for (int k = 0; k < 7; k++){
      vec4 f = uVFires[k]; if (f.w <= 0.002) continue;
      vec3 d = f.xyz - p; float d2 = dot(d, d);
      fire += mix(vec3(1.0, 0.42, 0.1), vec3(0.7, 0.245, 0.0455), clean) * f.w * (0.45 + 1.1 * litF) / (0.15 + d2) * 0.35 * (1.0 + 2.0 * uLate + 1.6 * ripe * (1.0 - uLate));
    }
    vec3 lit = alb * (uSunColor * sun * (1.0 - 0.6 * dust * farOut) + amb), warm = alb * fire;
    float lm = maxc(lit), le = max(lm - 0.14, 0.0), wm = maxc(warm), we = max(wm - 0.24, 0.0);
    float soft = max(turning, dust * smoothstep(1.4, 2.4, length(p.xz)));
    lit = lit * mix(1.0, (lm - le + le / (1.0 + 2.5 * le)) / max(lm, 1e-4), soft)
        + warm * mix(1.0, (wm - we + we / (1.0 + 1.5 * we)) / max(wm, 1e-4), soft);
    vec3 floorL = mix(vec3(0.0055, 0.0048, 0.0044) * (0.5 + h) * (1.0 + 0.9 * smoothstep(1.0, 2.0, uAge)), vec3(0.0060, 0.0057, 0.0060) * (0.7 + 3.4 * h * h) * (0.7 + 0.6 * upness), uLate);
    vec3 S = sig * lit + sig * floorL * (1.0 - dust) * (1.0 - 0.5 * young) + em;
    float se = max(sig, 1e-4);
    float dsk = sig * dsw > 0.22 && x > 0.12 && uLate < 0.5 ? dsw * 0.55 : dsw;
    float tr = exp(-se * dsk);
    col += T * (S - S * tr) / se;
    float w = T * (1.0 - tr) + T * emL * dsk * 0.04;
    wsum += w; dsum += w * t;
    heat += max(s.x - 0.35, 0.0) * dsk * T * fade;
    T *= tr;
    t += dsk;
  }
  oColor = vec4(col, T);
  oAux = vec4(wsum > 1e-5 ? dsum / wsum : min(tf, tn + 0.5 * (tf - tn)), heat, 0.0, 1.0);
}`;

  const FINGERS = (() => {
    const rnd = FX.rng(2719), list = [];
    for (let i = 0; i < 46; i++) {
      const az = i * 2.39996 + (rnd() - 0.5) * 1.7;
      const el = Math.asin(Math.min(0.97, 0.03 + Math.pow(rnd(), 1.25)));
      const d = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
      const big = Math.pow(rnd(), 2.6);
      list.push({ d, speed: 14 + 24 * big + 5 * rnd(), k: 17 + 9 * rnd(), r: 0.05 + 0.11 * Math.pow(rnd(), 2.0) + 0.04 * big, birth: rnd() * rnd() * 0.022, droop: 0.4 + rnd() });
    }
    return list;
  })();
  const POCKETS = [
    [0.62, 0.78, 0.18, 0.3, 0.035, 1.0], [-0.34, 1.12, -0.22, 0.24, 0.052, 0.9], [-0.86, 0.46, 0.34, 0.2, 0.068, 1.0],
    [0.48, 1.4, 0.3, 0.27, 0.09, 1.0], [0.92, 0.36, -0.52, 0.17, 0.104, 0.8], [-0.18, 0.62, 0.72, 0.16, 0.13, 0.9],
    [0.5, 1.33, -0.46, 0.21, 0.16, 0.9], [-0.95, 1.05, -0.1, 0.14, 0.2, 0.7], [1.12, 0.92, 0.22, 0.12, 0.235, 0.7],
    [-0.8, 1.55, 0.12, 0.16, 0.29, 0.8], [0.52, 1.68, -0.14, 0.1, 0.37, 0.6],
    [-0.66, 1.3, -0.08, 0.33, 0.046, 1.0], [-0.42, 1.62, 0.12, 0.21, 0.066, 0.9], [-0.9, 1.52, 0.02, 0.13, 0.1, 0.8],
    [0.18, 1.78, -0.16, 0.24, 0.078, 0.9], [0.1, 1.98, 0.08, 0.2, 0.098, 0.85], [0.62, 1.52, 0.34, 0.2, 0.094, 0.8], [-0.12, 1.74, 0.16, 0.15, 0.092, 0.7],
    [1.16, 1.22, -0.12, 0.19, 0.072, 0.85], [-1.14, 0.74, -0.26, 0.21, 0.058, 0.8], [1.3, 0.55, 0.3, 0.14, 0.128, 0.7],
  ];
  const vec4s = (list) => `vec4[${list.length}](${list.map(glv4).join(', ')})`;

  const SOURCE = () => `
uniform vec4 uDebrisPos[${DEBRIS}];
uniform vec4 uDebrisPrev[${DEBRIS}];
uniform vec4 uDebrisBound;
uniform float uT0;
${SHARED}
const vec4 FING_A[${FINGERS.length}] = ${vec4s(FINGERS.map((f) => [f.d[0], f.d[1], f.d[2], f.speed]))};
const vec4 FING_B[${FINGERS.length}] = ${vec4s(FINGERS.map((f) => [f.k, f.r, f.birth, f.droop]))};
const vec4 POCK_A[${POCKETS.length}] = ${vec4s(POCKETS.map((q) => [q[0], q[1], q[2], q[3]]))};
const vec2 POCK_B[${POCKETS.length}] = vec2[${POCKETS.length}](${POCKETS.map((q) => `vec2(${q[4].toFixed(4)}, ${q[5].toFixed(4)})`).join(', ')});
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  float tau = t - uT0;
  if (tau < -1e-4) return;
  float r = length(p.xz);
  vec3 n = vec3(0.0), bend = vec3(0.0);
  bool haveN = false, haveB = false;
#define NEED_N if (!haveN){ haveN = true; n = vec3(gnoise(p * 5.1 + 3.1), gnoise(p * 5.1 + 17.7), gnoise(p * 5.1 + 41.3)); }
#define NEED_B if (!haveB){ haveB = true; bend = vec3(gnoise(p * 2.3 + 1.3), gnoise(p * 2.3 + 9.1), gnoise(p * 2.3 + 5.7)) * 0.2; }
  if (tau < 0.07 && dot(p - vec3(0.0, 0.42, 0.0), p - vec3(0.0, 0.42, 0.0)) < 6.0){
    NEED_N NEED_B
    float R = 0.34 + 0.6 * (1.0 - exp(-tau / 0.035));
    vec3 q = (p - vec3(0.0, 0.42, 0.0) + bend) * vec3(1.0, 1.15, 1.0);
    vec3 qd = q / max(length(q), 1e-4);
    float lobes = gnoise(qd * 2.2 + 7.3) * 0.75 + gnoise(qd * 4.5 + 1.9) * 0.35;
    float d = length(q) - R * (1.0 + 0.3 * n.x + lobes) - 0.11 * gnoise(p * 11.0);
    float m = smoothstep(0.08, -0.08, d);
    if (m > 0.0){
      float clump = smoothstep(-0.35, 0.45, gnoise(p * 5.6 + 7.0));
      s.y = max(s.y, mix(0.5, 2.3, clump) * m);
      s.x = max(s.x, mix(0.8, 3.0, clump) * m);
      s.z = max(s.z, mix(0.85, 0.1, clump) * m);
      vec3 dir = normalize(p + 0.3 * n);
      addVel += dir * (6.8 + 4.0 * n.y) * m * dt / 0.05 * (1.0 - smoothstep(0.03, 0.07, tau));
      expand += 6.0 * m;
    }
  }
  if (tau < 0.09){
    vec3 rel = p - vec3(0.0, 0.42, 0.0);
    float len = length(rel);
    vec3 dn = rel / max(len, 1e-4);
    if (len < 3.3) for (int i = 0; i < ${FINGERS.length}; i++){
      vec4 A = FING_A[i], B = FING_B[i];
      float q = tau - B.z;
      if (q <= 0.0 || q > 0.065 || (dot(dn, A.xyz) < 0.75 && len > 0.55)) continue;
      float head = 0.25 + A.w * (1.0 - exp(-B.x * q)) / B.x;
      NEED_N NEED_B
      float tail = max(0.2, head - 0.55);
      float h = clamp(dot(rel, A.xyz), tail, head);
      vec3 c = A.xyz * h - vec3(0.0, B.w * h * h * 0.05, 0.0) + bend * 0.45;
      float taper = 1.0 - 0.55 * saturate((h - 0.25) / max(head - 0.25, 0.1));
      float d = length(rel - c) - B.y * taper * (1.0 + 0.7 * n.x);
      float m = smoothstep(0.045, -0.035, d) * smoothstep(-0.55, 0.15, gnoise(p * 8.0 + 29.0));
      if (m <= 0.0) continue;
      s.y = max(s.y, 0.8 * m);
      s.x = max(s.x, 2.0 * m);
      s.z = max(s.z, 0.45 * m);
      addVel += (A.xyz * A.w * 0.55 * exp(-B.x * q) - vel) * m * min(1.0, dt * 45.0);
    }
  }
  if (tau < 0.05 && p.y < 0.55 && r > 0.3){
    for (int i = 0; i < 7; i++){
      vec4 G = TONGUES[i];
      vec2 d = vec2(cos(G.x + 0.55), sin(G.x + 0.55));
      float along = dot(p.xz, d), side = abs(dot(p.xz, vec2(-d.y, d.x)));
      if (along < 0.35) continue;
      float reach = 0.6 + 0.75 * G.y * (1.0 - exp(-tau / 0.02));
      float m = smoothstep(reach, reach - 0.35, along) * smoothstep(0.12 + 0.2 * along, 0.04, side) * smoothstep(0.34, 0.08, p.y) * smoothstep(-0.25, 0.35, gnoise(p * 6.0 + 17.0));
      if (m <= 0.0) continue;
      s.y = max(s.y, 0.42 * m * G.w);
      addVel.xz += d * 14.0 * m * dt / 0.05;
    }
  }
  for (int i = 0; i < ${POCKETS.length}; i++){
    vec2 B = POCK_B[i];
    if (tau < B.x || tau >= B.x + 0.045) continue;
    vec4 A = POCK_A[i];
    if (dot(p - A.xyz, p - A.xyz) > sq(A.w * 1.5 + 0.3)) continue;
    NEED_N NEED_B
    float d = length(p - A.xyz + bend * 0.7) - A.w * (1.0 + 0.45 * n.x);
    float m = smoothstep(0.06, -0.05, d);
    if (m <= 0.0) continue;
    s.y = max(s.y, 1.5 * B.y * m);
    s.x = max(s.x, 2.2 * m);
    s.z = max(s.z, 0.3 * m);
    addVel += normalize(A.xyz - vec3(0.0, 0.05, 0.0) + 0.35 * n.yzx) * 3.3 * m * dt / 0.045;
  }
  if (p.y < 0.36 && r < 1.1){
    NEED_N
    float m = smoothstep(0.45, 0.06, r + 0.12 * n.y) * smoothstep(0.32, 0.0, p.y);
    float k = 1.0 - smoothstep(0.6, 1.6, tau);
    if (m > 0.0 && k > 0.0){
      s.y += 1.9 * m * k * dt * smoothstep(-0.1, 0.5, n.x + 0.3);
      s.x = max(s.x, 0.9 * m * k);
      s.z += 0.8 * m * k * dt;
      addVel.y += 3.5 * m * k * dt;
    }
    if (tau > 0.8){
      float die = exp(-max(tau - 3.5, 0.0) * 0.09);
      for (int i = 0; i < 3; i++){
        vec3 c = CRATER[i];
        float fm = smoothstep(0.12 * c.z + 0.04 * n.x, 0.0, length(p.xz - c.xy)) * smoothstep(0.13, 0.0, p.y);
        if (fm <= 0.0) continue;
        float flick = smoothstep(-0.45, 0.4, gnoise(vec3(float(i) * 3.1, tau * 2.6, 0.5)));
        s.y += 3.0 * fm * flick * die * c.z * dt;
        s.x = max(s.x, 0.95 * fm * die * c.z * (0.4 + 0.6 * flick));
        s.z += 0.22 * fm * die * dt;
        addVel.y += 1.5 * fm * dt;
      }
    }
  }
  if (tau > 0.9 && p.y < 1.05 && r < 1.7){
    NEED_N
    float lift = smoothstep(1.5, 2.6, tau);
    float band = mix(smoothstep(0.34, 0.02, p.y), smoothstep(0.08, 0.36, p.y) * smoothstep(1.02, 0.6, p.y), lift);
    float gust = smoothstep(-0.2, 0.28, gnoise(vec3(7.3, 1.9, tau * 1.15))), late_ = smoothstep(2.4, 3.4, tau);
    vec2 seat = vec2(0.04, 0.16 * lift) + vec2(gnoise(vec3(tau * 0.85, 3.1, 0.7)), gnoise(vec3(0.4, tau * 0.75, 5.7))) * 0.24 * late_;
    float ws = smoothstep(0.64 + 0.2 * late_ * (gust - 0.5), 0.08, length((p.xz - seat) * vec2(0.9, 1.15)) + 0.3 * n.z - 0.1 * clamp(p.x * 1.6, -1.0, 1.0))
             * band * smoothstep(0.9, 1.6, tau) * exp(-max(tau - 5.5, 0.0) * 0.05);
    if (ws > 0.0){
      float puff = 0.2 + 0.8 * smoothstep(-0.3, 0.5, gnoise(vec3(p.xz * 2.6, tau * 2.4)));
      puff *= mix(1.0, 0.45 + 1.1 * gust, late_);
      s.z += 2.6 * ws * puff * dt;
      s.x = max(s.x, 1.05 * ws * puff);
      addVel.y += 4.4 * ws * dt * mix(1.0, 0.45 + 1.1 * gust, late_);
    }
  }
  if (tau > 2.4 && p.y < 0.45){
    float m = smoothstep(1.15, 0.25, length((p.xz - vec2(0.75, 0.15)) * vec2(0.65, 1.0))) * smoothstep(0.42, 0.06, p.y);
    if (m > 0.0){
      float puff = smoothstep(-0.05, 0.55, gnoise(vec3(p.x * 2.4 - tau * 1.5, p.z * 2.4, tau * 0.8 + 3.7)));
      float k = smoothstep(2.4, 3.6, tau);
      s.z += 0.42 * m * puff * k * dt;
      addVel.x += 1.8 * m * puff * k * dt;
    }
  }
  if (tau > 0.012 && tau < 1.1 && p.y < 0.8){
    for (int i = 0; i < 7; i++){
      vec4 G = TONGUES[i];
      vec2 d = vec2(cos(G.x), sin(G.x));
      float along = dot(p.xz, d);
      if (along < 0.25) continue;
      float reach = 0.4 + 1.85 * G.y * (1.0 - exp(-tau * (2.6 + 0.5 * float(i % 3))));
      if (along > reach + 0.25) continue;
      NEED_N
      float u = saturate((along - 0.3) / (1.85 * G.y));
      float wide = G.z * (0.7 + 1.6 * u);
      float curve = 0.22 * sin(along * 1.8 + float(i) * 2.1) * u;
      float side = abs(dot(p.xz, vec2(-d.y, d.x)) - curve);
      float m = smoothstep(wide * (1.0 + 0.9 * n.y), wide * 0.2, side) * smoothstep(0.28, 0.55, along) * smoothstep(reach + 0.2, reach - 0.35, along);
      m *= smoothstep(0.12 + 0.34 * u + 0.12 * n.x, 0.0, p.y);
      if (m <= 0.002) continue;
      float k = exp(-tau * 2.2) * G.w;
      float clod = smoothstep(-0.2, 0.3, gnoise(vec3(p.x * 3.3, p.z * 3.3, along * 0.7 - tau * 4.0)));
      s.z += 9.0 * m * k * dt * smoothstep(-0.5, 0.4, n.z) * (0.25 + 1.5 * clod);
      addVel.xz += d * 10.0 * m * k * dt;
      float head = smoothstep(reach - 0.6, reach, along);
      addVel.y += (0.6 + 4.6 * head) * m * k * dt;
      addVel.xz -= d * 7.0 * head * smoothstep(0.1, 0.35, p.y) * m * k * dt;
    }
  }
  vec3 pw = p;
  bool bent = false;
  float clumps = -1.0;
  bool near = distance(p, uDebrisBound.xyz) < uDebrisBound.w;
  if (near) for (int i = 0; i < ${DEBRIS}; i++){
    float rad = uDebrisPos[i].w;
    if (rad <= 0.0) continue;
    vec3 a = uDebrisPrev[i].xyz, b = uDebrisPos[i].xyz;
    vec3 ab = b - a, ap = p - a;
    if (length(ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0)) > rad + 0.16) continue;
    if (!bent){ NEED_N pw = p + n * 0.08; bent = true; }
    ap = pw - a;
    float h = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float d = length(ap - ab * h);
    if (d > rad) continue;
    if (clumps < 0.0) clumps = smoothstep(-0.22, 0.34, gnoise(p * 4.6 + vec3(5.0, -tau * 1.3, 11.0)));
    float m = (1.0 - d / rad) * clumps;
    float heat = uDebrisPrev[i].w;
    s.z = max(s.z, 1.7 * m * heat + 0.3 * m);
    s.x = max(s.x, 2.1 * m * heat * heat);
    addVel += n.yzx * 5.0 * m * dt;
  }
  if (tau < 0.9){
    addVel -= vel * min(length(vel) * 0.22, 3.6) * dt * smoothstep(0.05, 0.16, tau);
  }
  if (tau > 0.08 && tau < 0.75) addVel.y += 3.2 * smoothstep(0.7, 1.6, s.x) * smoothstep(0.08, 0.2, tau) * (1.0 - smoothstep(0.45, 0.75, tau)) * dt;
  if (tau > 0.1 && tau < 1.2 && p.y > 1.2 && s.z + s.x > 0.03){
    vec3 c2 = curlT(vec3(p.x * 0.85 + 0.37, p.y * 0.85 - tau * 1.1, p.z * 0.85 + 0.61));
    float wc = smoothstep(1.0, 2.0, p.y) * (1.0 - smoothstep(0.8, 1.2, tau)) * smoothstep(0.1, 0.22, tau);
    addVel += (c2 * vec3(6.5, 2.6, 6.5) + vec3(1.1, 0.0, 0.0)) * wc * dt;
  }
  float cx = clamp(0.2 * (tau - 0.8), 0.0, 1.0) + 0.4 * smoothstep(1.0, 3.8, p.y) * smoothstep(2.0, 4.0, tau);
  vec2 cq = p.xz - vec2(cx, 0.0);
  float cr = length(cq);
  if (tau > 0.3 && tau < 6.0 && cr > 1e-3){
    float yc = 0.85 + 2.8 * (1.0 - exp(-(tau - 0.3) / 2.2));
    vec2 d = vec2(cr - 1.15, p.y - yc);
    float wgt = exp(-dot(d, d) / 1.1) * smoothstep(0.3, 0.8, tau) * (1.0 - smoothstep(3.5, 6.0, tau)) * smoothstep(0.02, 0.25, s.z + s.x * 0.2);
    if (wgt > 0.002){
      vec2 o = cq / cr;
      wgt *= 0.55 + 0.9 * saturate(0.5 + curlT(vec3(o * 0.42, tau * 0.075 + 0.3)).y);
      addVel.xz += o * clamp(d.y, -1.2, 1.2) * 3.6 * wgt * dt;
      addVel.y -= clamp(d.x, -1.2, 1.2) * 3.6 * wgt * dt;
    }
  }
  if (tau > 1.2 && tau < 5.5 && p.y > 4.4 && vel.y > 0.0){
    addVel.y -= vel.y * smoothstep(4.4, 5.6, p.y) * (1.0 - smoothstep(4.5, 5.5, tau)) * 2.0 * dt;
  }
  if (cr > 1.6){
    vec2 out2 = cq / cr;
    float o = smoothstep(1.6, 2.9, cr);
    addVel.xz -= out2 * (max(dot(vel.xz, out2), 0.0) * o * 2.4 + o * o * 2.6) * dt;
  }
  if (tau > 1.5 && s.z > 0.05){
    vec3 eddy = curlT(vec3(cq.x * 0.42, p.y * 0.4 - tau * 0.3, cq.y * 0.42));
    addVel += eddy * vec3(2.2, 2.0, 2.2) * smoothstep(1.7, 0.3, cr) * dt;
    addVel.x += sin(p.y * 2.1 - tau * 1.3) * 0.04 * smoothstep(3.0, 1.0, p.y) * dt;
    addVel.z += sin(p.y * 1.6 - tau * 0.9 + 2.4) * 0.04 * smoothstep(3.0, 1.0, p.y) * dt;
    addVel += curlT(vec3(cq.x * 1.1, p.y * 0.9 - tau * 0.7, cq.y * 1.1)) * 1.3 * smoothstep(0.15, 0.7, cr) * smoothstep(2.0, 1.2, cr) * smoothstep(1.8, 3.0, tau) * dt;
    float swell = 0.25 + 1.5 * smoothstep(-0.25, 0.4, gnoise(vec3(p.x * 0.5 + 4.0, p.y * 0.85 - tau * 1.25, p.z * 0.5)));
    expand += 0.46 * swell * (smoothstep(0.9, 2.8, p.y) + 0.7 * smoothstep(2.6, 4.8, p.y)) * (1.0 - smoothstep(uDomSize.y - 2.0, uDomSize.y - 1.0, p.y)) * smoothstep(0.03, 0.2, s.z) * smoothstep(1.9, 1.0, cr) * smoothstep(2.3, 3.2, tau);
    addVel += curlT(vec3(cq.x * 0.72 + 3.1, p.y * 0.55 - tau * 0.5, cq.y * 0.72 + 1.7)) * 2.8 * smoothstep(0.9, 3.4, p.y) * smoothstep(1.9, 0.4, cr) * smoothstep(2.1, 3.0, tau) * dt;
    addVel.x += (0.42 * smoothstep(0.3, 1.2, p.y) + 0.4 * smoothstep(1.2, 3.4, p.y) - vel.x) * 0.5 * smoothstep(1.6, 2.8, tau) * dt;
  }
  if (tau > 1.0 && tau < 3.0 && p.y < 1.6 && s.z > 0.02){
    vec2 out1 = p.xz - vec2(0.04, 0.16);
    float l1 = length(out1);
    addVel.xz -= out1 * 1.6 * smoothstep(0.7, 1.1, l1) * smoothstep(2.3, 1.6, l1) * smoothstep(1.6, 0.6, p.y) * smoothstep(1.0, 1.6, tau) * dt;
  }
  if (tau > 1.8 && p.y < 3.8 && s.z > 0.04){
    vec2 axisAt = mix(vec2(0.04, 0.16), vec2(cx, 0.0), smoothstep(0.5, 3.0, p.y));
    float len = length(p.xz - axisAt);
    addVel.xz -= (p.xz - axisAt) * 1.3 * smoothstep(1.0, 0.4, len) * smoothstep(1.7, 0.4, p.y) * smoothstep(1.8, 2.8, tau) * dt;
    float core = smoothstep(0.55, 0.15, len);
    if (core > 0.0){
      float gustUp = smoothstep(-0.3, 0.3, gnoise(vec3(2.1, p.y * 1.2 - tau * 2.9, 4.4)));
      addVel.y += max(1.7 + 1.5 * gustUp - vel.y, 0.0) * 2.2 * core * smoothstep(1.8, 2.8, tau) * smoothstep(3.8, 2.4, p.y) * smoothstep(0.05, 0.3, s.z) * dt;
    }
  }
  float top = uDomSize.y;
  addVel.y -= max(vel.y, 0.0) * smoothstep(top - 1.6, top - 0.4, p.y) * 2.5 * dt;
  if (p.y > top - 1.6){ NEED_N }
  s.z *= exp(-dt * (0.02 * smoothstep(1.4, 3.0, tau) + 2.2 * smoothstep(top - 1.3, top - 0.3, p.y + 0.4 * n.y)));
  s.z *= exp(-dt * 1.5 * smoothstep(1.15, 2.2, cr) * smoothstep(2.2, 3.4, tau));
  s.z = max(s.z - dt * (0.022 + 0.05 * smoothstep(1.5, 2.8, cr)) * smoothstep(2.6, 4.2, tau), 0.0);
  if (tau > 0.5 && tau < 2.4 && p.y < 0.9){
    float away = smoothstep(1.35, 2.0, length(p.xz));
    s.z *= exp(-dt * 3.0 * away * smoothstep(0.5, 0.9, tau) * smoothstep(0.9, 0.45, p.y));
  }
  if (tau > 1.2 && tau < 3.0 && p.y < 1.0 && p.x < -0.6 && s.z > 0.02){
    NEED_B
    float skirt = smoothstep(-0.6, -1.0, p.x) * smoothstep(1.0, 0.45, p.y);
    s.z *= exp(-dt * 4.5 * skirt * smoothstep(-0.03, 0.05, bend.y) * smoothstep(1.2, 1.7, tau));
  }
  if (tau > 0.12 && tau < 2.0 && p.y > 0.7){
    float dc = length(p - vec3(0.0, 0.5 + 2.1 * (1.0 - exp(-0.75 * tau)), 0.0));
    float stray = smoothstep(2.05 + 0.45 * tau, 2.6 + 0.45 * tau, dc);
    if (stray > 0.0) s *= exp(-dt * 6.0 * stray);
  }
#undef NEED_N
#undef NEED_B
}
`;

  const JOINTS = `
float jointAt(float k, float seed){ return (k + 0.5) * 1.5 + (fract(sin(mod(k, 16.0) * 127.1 + mod(seed, 16.0) * 311.7 + 17.0) * 4375.85) - 0.5) * 0.72; }
vec2 jointNear(float x, float seed){
  float k0 = floor(x / 1.5), d = 9.0, bay = k0 - 1.0;
  for (int j = -1; j <= 1; j++){
    float k = k0 + float(j), L = jointAt(k, seed);
    d = min(d, abs(x - L));
    if (x > L) bay = k + 1.0;
  }
  return vec2(d, bay);
}
`;

  const BAKE_LIB = `
#include <common>
uniform float uRes, uPeriod;
float hsh(ivec2 c, int s){ return hashI3(ivec3(c, s)).x; }
float pvn(vec2 w, float f, int seed){
  float per = floor(uPeriod * f + 0.5);
  vec2 p = w * f, i = floor(p), fr = fract(p), u = fr * fr * (3.0 - 2.0 * fr);
  ivec2 a = ivec2(mod(i, per)), b = ivec2(mod(i + 1.0, per));
  return mix(mix(hsh(a, seed), hsh(ivec2(b.x, a.y), seed), u.x), mix(hsh(ivec2(a.x, b.y), seed), hsh(b, seed), u.x), u.y);
}
float pfbm(vec2 w, float f, int oct, int seed){
  float a = 0.5, s = 0.0, n = 0.0;
  for (int i = 0; i < 6; i++){
    if (i >= oct) break;
    s += a * pvn(w, f, seed + i); n += a; f *= 2.0; a *= 0.5;
  }
  return s / n;
}
vec3 pworley(vec2 p, float per, int seed){
  vec2 i = floor(p), f = fract(p); float f1 = 8.0, f2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 o = vec2(float(x), float(y));
    vec3 h = hashI3(ivec3(ivec2(mod(i + o, per)), seed));
    vec2 d = o + h.xy - f; float r = dot(d, d);
    if (r < f1){ f2 = f1; f1 = r; id = h.z; } else if (r < f2) f2 = r;
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}
`;

  const BAKE_GROUND = `
${BAKE_LIB}${JOINTS}layout(location = 0) out vec4 oAlbedo;
layout(location = 1) out vec4 oHeight;
float crackNet(vec2 w, float f, int seed, float width){
  vec2 ww = w + (vec2(pfbm(w, 1.0, 3, 40), pfbm(w, 1.0, 3, 50)) - 0.5) * 0.8 + (vec2(pvn(w, 8.0, 55), pvn(w, 8.0, 56)) - 0.5) * 0.07;
  float v = pfbm(ww, f, 3, seed) - 0.5;
  float e = 0.01;
  vec2 g = vec2(pfbm(ww + vec2(e, 0.0), f, 3, seed), pfbm(ww + vec2(0.0, e), f, 3, seed)) - 0.5 - v;
  float d = abs(v) / max(length(g) / e, 0.25);
  return 1.0 - smoothstep(width * 0.35, width, d);
}
float vnP(float x, float per, int seed){
  float i = floor(x), f = fract(x);
  return mix(hsh(ivec2(int(mod(i, per)), 3), seed), hsh(ivec2(int(mod(i + 1.0, per)), 3), seed), f * f * (3.0 - 2.0 * f));
}
float fracture(vec2 w){
  float r = length(w);
  if (r > 2.3) return 0.0;
  float a = atan(w.y, w.x), c = 0.0;
  for (int i = 0; i < 9; i++){
    vec3 h = hashI3(ivec3(i, 31, 7));
    float ai = (float(i) + 0.95 * h.x) / 9.0 * TAU;
    float len = 0.35 + 1.8 * h.y * h.y;
    float wob = (vnP(r * 4.0 + float(i) * 11.0, 4096.0, 61) - 0.5) * 0.7 + (vnP(r * 15.0 + float(i) * 37.0, 4096.0, 62) - 0.5) * 0.22;
    float da = atan(sin(a - ai - wob), cos(a - ai - wob));
    float width = 0.02 * max(1.0 - r / len, 0.0) + 0.002;
    c = max(c, (1.0 - smoothstep(width * 0.4, width, r * abs(da))) * step(r, len) * step(abs(da), 1.2));
  }
  return c;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 w = (uv - 0.5) * uPeriod;
  const float S = 1.5;
  vec2 jx = jointNear(w.x, 0.0), jy = jointNear(w.y, jx.y + 5.0);
  vec2 cell = vec2(jx.y, jy.y), jd = vec2(jx.x, jy.x);
  float chip = pfbm(w, 8.0, 3, 60) - 0.5;
  float dj = min(jd.x, jd.y) + min(chip, 0.0) * 0.022 + max(chip, 0.0) * 0.006;
  float joint = 1.0 - smoothstep(0.004, 0.012, dj);
  float tone = hsh(ivec2(mod(cell, floor(uPeriod / S + 0.5))), 5);

  float big = pfbm(w, 0.5, 4, 1), mid = pfbm(w, 2.0, 4, 8), fine = pvn(w, 24.0, 15), agg = pvn(w, 48.0, 22);
  vec3 albedo = vec3(0.13, 0.122, 0.11) * (0.6 + 0.8 * big) * (0.8 + 0.4 * mid) * (0.86 + 0.28 * tone) * (0.86 + 0.28 * fine);
  albedo *= 1.0 + 0.45 * smoothstep(0.74, 0.95, agg) - 0.3 * smoothstep(0.26, 0.05, agg);
  float oil = smoothstep(0.66, 0.77, pfbm(w + (vec2(pfbm(w, 1.0, 3, 70), pfbm(w, 1.0, 3, 72)) - 0.5) * 0.9, 1.0, 5, 30));
  albedo = mix(albedo, albedo * vec3(0.62, 0.59, 0.55), oil);
  float rust = smoothstep(0.66, 0.82, pfbm(w, 2.0, 4, 35)) * smoothstep(0.45, 0.65, pvn(w, 0.5, 36));
  albedo = mix(albedo, albedo * vec3(1.35, 0.88, 0.58), rust * 0.45 * smoothstep(0.3, 0.7, pvn(w, 24.0, 37)) * 1.5);
  float salt = smoothstep(0.64, 0.8, pfbm(w, 1.0, 5, 44));
  albedo = mix(albedo, albedo * 1.35 + 0.012, salt * 0.55);
  float scuff = 0.0;
  for (int k = 0; k < 2; k++){
    vec2 c0 = k == 0 ? vec2(7.0, 4.5) : vec2(-9.0, -6.0);
    float rad = length(w - c0) - (k == 0 ? 6.2 : 8.4);
    float ribs = smoothstep(0.35, 0.75, 0.5 + 0.5 * sin(rad * 120.0));
    scuff = max(scuff, (smoothstep(0.13, 0.08, abs(rad)) + smoothstep(0.13, 0.08, abs(rad - 0.75))) * (0.45 + 0.55 * ribs) * smoothstep(0.3, 0.7, pfbm(w, 1.0, 3, 74 + k)));
  }
  albedo *= 1.0 - 0.42 * scuff;
  float taper = smoothstep(0.34, 0.68, pfbm(w, 2.0, 3, 130));
  float cr = crackNet(w, 0.5, 80, 0.005 + 0.028 * taper * taper) * smoothstep(0.48, 0.6, pfbm(w, 0.25, 2, 90));
  float cr2 = crackNet(w + 3.7, 1.5, 81, 0.0035 + 0.008 * smoothstep(0.4, 0.65, pfbm(w, 3.0, 2, 131))) * smoothstep(0.55, 0.66, pfbm(w, 0.5, 2, 91));
  float crack = max(cr, cr2 * 0.8);
  float spall = smoothstep(0.58, 0.7, pfbm(w, 3.0, 3, 132)) * smoothstep(0.02, 0.0, min(jd.x, jd.y) + (pfbm(w, 12.0, 3, 134) - 0.55) * 0.14);
  albedo = mix(albedo, vec3(0.19, 0.172, 0.145) * (0.55 + 0.9 * pvn(w, 32.0, 135)), spall);
  albedo *= (1.0 - 0.58 * crack) * (1.0 - 0.55 * joint);
  albedo = mix(albedo, albedo * vec3(0.72, 0.66, 0.54), smoothstep(0.09, 0.0, dj) * pfbm(w, 4.0, 3, 95) * 0.9);
  float rough = 0.66 + (hsh(ivec2(mod(cell, floor(uPeriod / S + 0.5))), 9) - 0.5) * 0.24 - 0.16 * mid + 0.1 * crack + 0.16 * joint - 0.22 * oil + 0.1 * salt - 0.08 * scuff;

  float h = (pfbm(w, 6.0, 4, 100) - 0.5) * 0.009 + (tone - 0.5) * 0.004 - joint * 0.011 - crack * 0.006 - spall * 0.01 + smoothstep(0.75, 0.95, agg) * 0.0012;
  float water = pfbm(w, 0.75, 4, 110) + (pfbm(w, 4.0, 2, 115) - 0.5) * 0.06 + joint * 0.035 + crack * 0.025 + smoothstep(0.08, 0.0, dj) * 0.01;
  oAlbedo = vec4(sqrt(clamp(albedo, 0.0, 1.0)), clamp(rough, 0.05, 0.95));
  oHeight = vec4(h, water, fracture(w), joint);
}`;

  const BAKE_NORMAL = `
#include <common>
uniform sampler2D uH;
uniform float uRes, uPeriod;
out vec4 o;
float H(ivec2 p){ int N = int(uRes); return texelFetch(uH, ivec2((p.x + N) % N, (p.y + N) % N) * 2, 0).x; }
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 g = vec2(H(px + ivec2(1, 0)) - H(px - ivec2(1, 0)), H(px + ivec2(0, 1)) - H(px - ivec2(0, 1))) / (2.0 * uPeriod / uRes);
  vec4 c = texelFetch(uH, px * 2, 0);
  vec2 n = clamp(-g * 0.5, -1.0, 1.0) * 0.5 + 0.5;
  o = vec4(n, clamp(c.y, 0.0, 1.0), c.z);
}`;

  const MAST_H = 9.0;
  const MASTS = [
    { at: [-11.6, -17.6], aim: [-2.5, 0, -4.0], col: [0.52, 0.76, 1.0], power: 640, spill: 55 },
    { at: [19.0, -28.0], aim: [3.0, 0, -4.0], col: [1.0, 0.6, 0.24], power: 1500, spill: 45 },
    { at: [-17.0, 21.0], aim: [0.5, 0, -0.5], col: [1.0, 0.72, 0.44], power: 420 },
  ];
  const headOf = (m) => [m.at[0], MAST_H + 0.45, m.at[1]];
  const CORD = (() => {
    const way = [[0.468, 0.566], [0.92, 0.86], [1.46, 0.72], [2.25, 1.42], [3.55, 2.85], [5.2, 3.55]];
    const at = (i) => way[Math.max(0, Math.min(way.length - 1, i))], out = [way[0]];
    let run = 0;
    for (let i = 0; i + 1 < way.length; i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      const len = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.max(3, Math.round(len / 0.13));
      const nx = -(c[1] - b[1]) / len, nz = (c[0] - b[0]) / len;
      for (let j = 1; j <= k; j++) {
        const u = j / k, u2 = u * u, u3 = u2 * u;
        const cr = (n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * u + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * u2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * u3);
        const wave = j === k && i + 2 === way.length ? 0 : 0.035 * FX.noise1((run + len * u) * 2.3, 911);
        out.push([cr(0) + nx * wave, cr(1) + nz * wave]);
      }
      run += len;
    }
    return out;
  })();

  const NP = 11;
  const SETLIB = `
#define FX_MIRROR
${MEDIUM}
#include <volumeview>
#define NP ${NP}
uniform float uTau, uScorch, uEmbers, uLed, uSpot;
uniform vec3 uVolSun, uFirePos, uKey, uFlashL;
uniform vec3 uBlaze;
const vec3 BLAZEPOS = vec3(0.15, 1.2, 0.3);
uniform vec4 uFires[${NFIRES}];
uniform vec4 uRub[${NRUB}];
uniform sampler2D uLightVol;
uniform ivec3 uNHalf; uniform ivec2 uTileHalf;
uniform vec4 uProp[NP];
uniform vec4 uTilt[NP];
uniform vec4 uPivot[NP];
uniform vec4 uBound[NP];
${SHARED}
float lightOD(vec3 q){
  vec3 u = (q - uDomMin) / uDomSize;
  vec3 g = clamp(u * vec3(uNHalf), vec3(0.5), vec3(uNHalf) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf; int z0 = int(zf), z1 = min(z0 + 1, uNHalf.z - 1);
  vec2 size = vec2(uNHalf.xy * uTileHalf);
  float a = textureLod(uLightVol, (vec2(ivec2(z0 % uTileHalf.x, z0 / uTileHalf.x) * uNHalf.xy) + g.xy) / size, 0.0).x;
  float b = textureLod(uLightVol, (vec2(ivec2(z1 % uTileHalf.x, z1 / uTileHalf.x) * uNHalf.xy) + g.xy) / size, 0.0).x;
  return mix(a, b, fz);
}
float smokeShadow(vec3 p){
  vec3 q = p + uVolSun * max(0.3 - p.y, 0.0) / uVolSun.y;
  vec2 h = boxHit(q, uVolSun, uDomMin, uDomMin + uDomSize);
  if (h.y <= max(h.x, 0.0)) return 1.0;
  float s = exp(-lightOD(q + uVolSun * (max(h.x, 0.0) + 0.03)) * 0.75);
  return mix(s, 1.0, smoothstep(6.0, 9.0, length(p.xz)));
}

mat2 yawM(float a){ return mat2(cos(a), -sin(a), sin(a), cos(a)); }
vec3 rotAx(vec3 v, vec3 a, float ang){ float c = cos(ang), s = sin(ang); return v * c + cross(a, v) * s + a * dot(a, v) * (1.0 - c); }
vec3 toLocal(vec3 p, int i){
  vec3 q = p - uProp[i].xyz;
  if (uTilt[i].w != 0.0) q = rotAx(q - uPivot[i].xyz, uTilt[i].xyz, -uTilt[i].w) + uPivot[i].xyz;
  q.xz = yawM(uProp[i].w) * q.xz;
  return q;
}
float sdBarrier(vec3 p, bool detail){
  float w = p.y < 0.075 ? 0.28 : p.y < 0.26 ? mix(0.28, 0.15, (p.y - 0.075) / 0.185) : mix(0.15, 0.085, saturate((p.y - 0.26) / 0.56));
  float d = max(abs(p.z) - w, max(p.y - 0.82, -p.y));
  d = max(d, abs(p.x) - 0.95);
  d = max(d, -sdBox(vec3(abs(p.x) - 0.56, p.y - 0.02, p.z), vec3(0.11, 0.045, 1.0)));
  d = d * 0.8 - 0.01;
  if (d < 0.08){
    float chips = min(min(length(p - vec3(0.97, 0.83, 0.05)) - 0.11, length((p - vec3(-0.34, 0.85, -0.1)) * vec3(0.55, 1.0, 1.0)) - 0.052),
                      length(p - vec3(-0.97, 0.46, 0.16)) - 0.075);
    if (detail){ chips += 0.035 * (vnoise(p * 21.0) - 0.5); d += 0.005 * (vnoise(p * 19.0) - 0.5); }
    d = max(d, -chips);
  }
  vec3 h = vec3(abs(p.x) - 0.48, p.y - 0.822, p.z);
  float loop = max(length(vec2(length(h.xy) - 0.042, h.z)) - 0.0085, -h.y - 0.01);
  return min(d, loop);
}
float sdDrum(vec3 p){
  float r = length(p.xz);
  float rr = r - 0.27 - 0.011 * (smoothstep(0.03, 0.0, abs(p.y - 0.3)) + smoothstep(0.03, 0.0, abs(p.y - 0.59)));
  rr -= 0.009 * smoothstep(0.022, 0.0, abs(abs(p.y - 0.445) - 0.438));
  rr += 0.045 * smoothstep(0.19, 0.0, length(p - vec3(0.2, 0.52, -0.19)));
  vec2 d = vec2(rr, abs(p.y - 0.445) - 0.445);
  float body = min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - 0.005;
  body = max(body, -max(r - 0.248, abs(p.y - 0.9) - 0.03));
  body = max(body, -max(r - 0.25, abs(p.y + 0.004) - 0.024));
  float bung = min(sdCylinder(p - vec3(0.13, 0.875, 0.06), 0.036, 0.012), sdCylinder(p - vec3(-0.12, 0.875, -0.1), 0.022, 0.009));
  return min(body, bung) * 0.9;
}
#define WAVE_SPEED ${WAVE.toFixed(1)}
float sdCases(vec3 p){
  float lo = sdRoundBox(p - vec3(0.0, 0.2, 0.0), vec3(0.42, 0.2, 0.27), 0.035);
  lo = min(lo, sdRoundBox(p - vec3(0.0, 0.29, 0.0), vec3(0.428, 0.012, 0.278), 0.006));
  vec3 u = p - vec3(-0.05, 0.545, 0.01); u.xz = yawM(0.18) * u.xz;
  float up = sdRoundBox(u, vec3(0.33, 0.14, 0.22), 0.03);
  up = min(up, sdRoundBox(u - vec3(0.0, 0.05, 0.0), vec3(0.337, 0.01, 0.227), 0.005));
  float latch = min(sdRoundBox(p - vec3(-0.25, 0.27, 0.283), vec3(0.032, 0.045, 0.012), 0.005), sdRoundBox(u - vec3(0.2, 0.03, 0.232), vec3(0.026, 0.036, 0.01), 0.004));
  vec3 a = p - vec3(0.63, 0.1, 0.08); a.xz = yawM(-0.42) * a.xz;
  float can = sdRoundBox(a, vec3(0.15, 0.1, 0.078), 0.012);
  float lid = sdRoundBox(a - vec3(0.0, 0.105, 0.0), vec3(0.156, 0.012, 0.084), 0.005);
  float grip = sdCapsule(a, vec3(-0.07, 0.128, 0.0), vec3(0.07, 0.128, 0.0), 0.009);
  return min(min(lo, up), min(latch, min(can, min(lid, grip))));
}
float boardTime(int i){ return uTau - (length(uProp[i].xz) - 0.3) / WAVE_SPEED; }
float punct(vec2 p, vec2 c, float r, float seed){
  vec2 along = normalize(c - vec2(0.06, 0.4)), d = p - c;
  vec2 q = vec2(dot(d, along) * 0.86, dot(d, vec2(-along.y, along.x)) * 1.08);
  float a = atan(q.y, q.x + 1e-5) + seed;
  vec2 c2 = vec2(cos(a), sin(a));
  float edge = r * (0.6 + 0.5 * vnoise2(c2 * 2.1 + seed * 7.0) + 0.42 * vnoise2(c2 * 6.5 + seed * 3.0) + 0.3 * (vnoise2(c2 * 15.0 + seed * 5.0) - 0.4));
  return length(q) - edge + (vnoise2(p * 150.0 + seed) - 0.5) * 0.007;
}
float splitAt(vec2 p, vec2 c, float len, float seed){
  vec2 d = p - c;
  d.x += (vnoise2(vec2(d.y * 27.0, seed * 9.0)) - 0.5) * 0.022;
  float t = d.y / len;
  return max(abs(d.x) - 0.0034 * saturate(1.0 - t), abs(t - 0.5) * abs(len) - 0.5 * abs(len));
}
float boardHoles(vec2 p){
  float h = punct(p, vec2(0.24, 0.74), 0.066, 8.1);
  h = min(h, punct(p, vec2(0.285, 0.7), 0.026, 2.4));
  h = min(h, splitAt(p, vec2(0.235, 0.795), 0.07, 3.0));
  h = min(h, punct(p, vec2(-0.37, 1.34), 0.031, 1.7));
  h = min(h, splitAt(p, vec2(-0.37, 1.35), 0.09, 7.0));
  h = min(h, punct(p, vec2(-0.14, 1.12), 0.012, 2.9));
  h = min(h, punct(p, vec2(0.45, 0.96), 0.021, 5.3));
  h = min(h, punct(p, vec2(-0.43, 0.6), 0.015, 4.1));
  h = min(h, punct(p, vec2(0.13, 1.45), 0.009, 6.7));
  h = min(h, punct(p, vec2(0.36, 1.29), 0.007, 3.3));
  h = min(h, punct(p, vec2(-0.25, 0.93), 0.008, 9.1));
  h = min(h, punct(p, vec2(0.05, 0.61), 0.006, 2.2));
  return h;
}
float sdPanel(vec3 p, float x0, float x1, float y0, float y1, float seed){
  float jx = 0.034 * abs(vnoise(vec3(p.y * 8.0 + seed * 7.0, seed, 0.5)) - 0.5);
  float jy = 0.11 * abs(vnoise(vec3(p.x * 7.0 + seed * 5.0, 1.5, seed)) - 0.5) + 0.03 * abs(vnoise(vec3(p.x * 17.0, 2.5, seed * 3.0)) - 0.5);
  float dx = max(x0 + (x0 > -0.6 ? jx : 0.0) - p.x, p.x - x1 + (x1 < 0.6 ? jx : 0.0));
  float dy = max(y0 + (y0 > 0.4 ? jy : 0.0) - p.y, p.y - y1 + (y1 < 1.56 ? jy : 0.0));
  return max(max(dx, dy), abs(p.z) - 0.0095) - 0.0015;
}
vec3 hingeBack(vec3 p, float hy, float th){ float c = cos(th), s = sin(th), y = p.y - hy; return vec3(p.x, hy + y * c - p.z * s, y * s + p.z * c); }
float sdBoardParts(vec3 p, int i, out vec3 w, out int kind){
  float s = boardTime(i);
  float brk = i == 7 ? smoothstep(0.0, 0.2, s) : 0.0;
  vec3 g = p;
  g.x -= brk * 0.2 * sq(min(p.y, 1.7) / 1.6);
  g.y -= brk * 0.1 * g.x * smoothstep(0.3, 1.5, p.y);
  vec3 f = vec3(abs(g.x) - 0.58, g.y, g.z + brk * 0.16 * sq(min(p.y, 1.7) / 1.6));
  float d = sdBox(f - vec3(0.0, 0.81, -0.03), vec3(0.022, 0.81, 0.022));
  d = min(d, sdBox(f - vec3(0.0, 0.022, -0.05), vec3(0.024, 0.022, 0.34)));
  d = min(d, sdCapsule(f, vec3(0.0, 0.95, -0.04), vec3(0.0, 0.04, -0.36), 0.014));
  d = min(d, sdBox(g - vec3(0.0, 0.42, -0.028 - brk * 0.012), vec3(0.58, 0.022, 0.016)));
  d = min(d, sdBox(g - vec3(0.0, 1.54, -0.028 - brk * 0.148), vec3(0.58, 0.022, 0.016)));
  kind = 1; w = p;
  if (brk > 0.0){
    vec3 q;
    float dp;
    q = hingeBack(p + vec3(0.0, 0.0, 0.02 * brk), 0.42, 0.55 * brk); dp = sdPanel(q, -0.61, -0.28, 0.38, 1.58, 0.1); if (dp < d){ d = dp; kind = 0; w = q; }
    q = hingeBack(p, 0.42, 0.14 * brk); dp = sdPanel(q, -0.28, 0.04, 0.38, 0.9, 1.3); if (dp < d){ d = dp; kind = 0; w = q; }
    q = hingeBack(p + vec3(0.0, 0.0, 0.045 * brk), 0.9, 2.35 * brk); dp = sdPanel(q, -0.28, 0.04, 0.9, 1.55, 2.2); if (dp < d){ d = dp; kind = 0; w = q; }
    q = hingeBack(p, 0.42, -0.09 * brk); dp = sdPanel(q, 0.04, 0.29, 0.38, 1.16, 3.4); if (dp < d){ d = dp; kind = 0; w = q; }
    q = p - vec3(0.45, 0.42, 0.0); q.xy = yawM(0.2 * brk) * q.xy; q += vec3(0.45, 0.42, 0.0);
    q = hingeBack(q, 0.42, 1.02 * brk); dp = sdPanel(q, 0.29, 0.61, 0.38, 1.58, 4.6); if (dp < d){ d = dp; kind = 0; w = q; }
  } else {
    float dp = sdPanel(p, -0.61, 0.61, 0.38, 1.58, 0.0);
    if (i == 8 && s > 0.0) dp = max(dp, -boardHoles(p.xy));
    if (dp < d){ d = dp; kind = 0; w = p; }
  }
  return d * 0.7;
}
float sdBoard(vec3 p, int i){ vec3 w; int k; return sdBoardParts(p, i, w, k); }
float sdCan(vec3 q){
  vec3 b = q - vec3(0.0, -0.022, 0.0);
  float body = sdRoundBox(b, vec3(0.1725, 0.205, 0.0825), 0.032);
  if (body > 0.09) return body - 0.07;
  float cut = (q.x - 0.1725) * 0.7071 + (q.y - 0.118) * 0.7071;
  body = max(body, cut);
  vec2 f = vec2(q.x + 0.012, q.y + 0.032);
  float rect = max(abs(f.x) - 0.13, abs(f.y) - 0.148);
  float diag = abs(abs(f.x) * 0.751 - abs(f.y) * 0.66) - 0.012;
  float groove = max(min(max(rect, diag), abs(rect) - 0.0055), 0.0745 - abs(q.z));
  float roll = max(0.009 - abs(body + groove), 0.0);
  body = max(body, -groove) + roll * roll * 27.8;
  float seam = max(max(sdRoundBox(b, vec3(0.1785, 0.211, 0.0048), 0.0036), cut - 0.007), -sdBox(b, vec3(0.158, 0.19, 0.02)));
  body = min(body, seam);
  body += 0.006 * smoothstep(0.075, 0.0, length(q - vec3(-0.09, -0.13, 0.095))) + 0.004 * smoothstep(0.055, 0.0, length(q - vec3(0.06, 0.05, -0.09)));
  float hz = q.z - clamp(floor(q.z / 0.047 + 0.5), -1.0, 1.0) * 0.047;
  float bar = sdCapsule(vec3(q.x, q.y, hz), vec3(-0.112, 0.222, 0.0), vec3(0.052, 0.222, 0.0), 0.0105);
  float post = sdBox(vec3(abs(q.x + 0.03) - 0.077, q.y - 0.199, hz), vec3(0.009, 0.022, 0.0072)) - 0.002;
  vec3 sp = q - vec3(0.14, 0.1505, 0.0);
  float a = (sp.x + sp.y) * 0.7071, t = (sp.y - sp.x) * 0.7071, rr = length(vec2(t, sp.z));
  float neck = max(rr - 0.022, abs(a - 0.012) - 0.02);
  float cap = max(rr - 0.029, abs(a - 0.039) - 0.009) - 0.002;
  float lever = sdBox(vec3(a - 0.053, t + 0.016, sp.z), vec3(0.004, 0.026, 0.006));
  return min(body, min(min(bar, post), min(neck, min(cap, lever))));
}
float sdPallet(vec3 p){
  float ax = abs(p.x), az = abs(p.z);
  float dx = min(ax, abs(ax - 0.5275)), dz = min(az, abs(az - 0.3275));
  float top = sdBox(vec3(p.x, p.y - 0.133, min(az, min(abs(az - 0.17), abs(az - 0.3275)))), vec3(0.598, 0.0095, 0.058)) - 0.0022;
  float cross = sdBox(vec3(dx, p.y - 0.111, p.z), vec3(0.07, 0.0095, 0.396)) - 0.0022;
  float block = sdBox(vec3(dx, p.y - 0.061, dz), vec3(0.068, 0.0375, 0.068)) - 0.003;
  float foot = sdBox(vec3(p.x, p.y - 0.011, dz), vec3(0.596, 0.0092, 0.058)) - 0.002;
  return min(min(top, cross), min(block, foot));
}
float chargeParts(vec3 p, out int part){
  float wood = sdPallet(p);
  float ix = clamp(floor(p.x / 0.362 + 0.5), -1.0, 1.0), iz = p.z < 0.0 ? -1.0 : 1.0;
  float h = fract(sin(ix * 12.9898 + iz * 78.233) * 43758.5453);
  vec3 q = p - vec3(ix * 0.362 + (h - 0.5) * 0.007, 0.371, iz * 0.099);
  q.xz = yawM((h - 0.5) * 0.045 + (iz < 0.0 ? 3.14159265 : 0.0)) * q.xz;
  float can = sdCan(q);
  wood = min(wood, sdRoundBox(p - vec3(0.0, 0.607, 0.0), vec3(0.53, 0.009, 0.175), 0.002));
  vec3 qa = p - vec3(-0.2, 0.845, 0.025), qb = p - vec3(0.19, 0.845, -0.035);
  qa.xz = yawM(0.24) * qa.xz; qb.xz = yawM(3.14159265 - 0.16) * qb.xz;
  can = min(can, min(sdCan(qa), sdCan(qb)));
  vec2 sb = abs(p.xz) - vec2(0.54, 0.187) + 0.04;
  float ring = length(max(sb, 0.0)) + min(max(sb.x, sb.y), 0.0) - 0.04;
  float band = max(abs(ring + 0.0035) - 0.0035, abs(p.y - 0.3) - 0.022);
  vec3 o = vec3(abs(p.x) - 0.181, p.y - 0.35, p.z);
  vec2 ob = abs(o.zy) - vec2(0.187, 0.214) + 0.04;
  float loop_ = length(max(ob, 0.0)) + min(max(ob.x, ob.y), 0.0) - 0.04;
  float over = max(max(abs(loop_ + 0.0035) - 0.0035, abs(o.x) - 0.022), 0.144 - p.y);
  float buckle = sdRoundBox(p - vec3(-0.25, 0.3, 0.194), vec3(0.042, 0.03, 0.01), 0.005);
  float box = sdRoundBox(p - vec3(-0.03, 0.335, 0.205), vec3(0.062, 0.046, 0.022), 0.01);
  float aerial = sdCapsule(p, vec3(0.015, 0.37, 0.218), vec3(0.052, 0.76, 0.2), 0.004);
  float led = length(p - vec3(-0.03, 0.345, 0.229)) - 0.0115;
  vec3 pq = p - vec3(0.362, 0.338, 0.19);
  float placard = sdBox(vec3((pq.x + pq.y) * 0.7071, (pq.y - pq.x) * 0.7071, pq.z), vec3(0.056, 0.056, 0.003));
  float cx = clamp(p.x, -0.5, 0.5);
  vec4 sp_ = cx < -0.24 ? vec4(-0.5, -0.24, 0.262, 0.247) : cx < 0.19 ? vec4(-0.24, 0.19, 0.247, 0.268) : vec4(0.19, 0.5, 0.268, 0.25);
  float su = (cx - sp_.x) / (sp_.y - sp_.x);
  float cord = length(vec3(p.x - cx, p.y - (mix(sp_.z, sp_.w, su) - 0.05 * su * (1.0 - su)), p.z - 0.189)) * 0.92 - 0.0046;
  float tape = min(sdBox(p - vec3(-0.243, 0.249, 0.188), vec3(0.019, 0.013, 0.0068)), sdBox(p - vec3(0.192, 0.266, 0.188), vec3(0.017, 0.012, 0.0068)));
  cord = min(cord, sdCapsule(p, vec3(-0.06, 0.3, 0.218), vec3(-0.11, 0.246, 0.189), 0.0046));
  cord = min(cord, sdCapsule(p, vec3(0.5, 0.25, 0.189), vec3(0.54, 0.155, 0.27), 0.0046));
  cord = min(cord, sdCapsule(p, vec3(0.54, 0.155, 0.27), vec3(0.566, 0.152, 0.405), 0.0046));
  cord = min(cord, sdCapsule(p, vec3(0.566, 0.152, 0.405), vec3(0.58, 0.006, 0.452), 0.0046));
  float d = wood; part = 0;
  if (can < d){ d = can; part = 1; }
  float st = min(min(band, over), min(min(buckle, aerial), tape)); if (st < d){ d = st; part = 2; }
  if (led < d){ d = led; part = 3; }
  if (cord < d){ d = cord; part = 4; }
  if (box < d){ d = box; part = 5; }
  if (placard < d){ d = placard; part = 6; }
  return d;
}
float sdCanBent(vec3 q){
  vec3 d = q;
  vec2 c1 = q.xy - vec2(-0.05, -0.07), c2 = q.xy - vec2(0.07, 0.09);
  d.z += sign(q.z) * (0.034 * exp(-dot(c1, c1) * 140.0) * step(0.0, q.z) + 0.026 * exp(-dot(c2, c2) * 220.0) * step(q.z, 0.0));
  d.x += 0.02 * smoothstep(-0.05, 0.22, q.y) * sin(q.y * 9.0 + 0.6) + 0.012 * q.z * 8.0 * smoothstep(0.0, 0.2, q.y);
  d.y += 0.014 * sin(q.x * 14.0 + 1.0) * smoothstep(0.06, 0.2, q.y);
  return (sdCan(d) + 0.009 * (vnoise(q * 19.0) - 0.5)) * 0.72;
}
float sdProp(int i, vec3 q, bool detail){
  if (i < 3) return sdBarrier(i == 1 ? vec3(-q.x, q.y, q.z) : q, detail);
  if (i < 6) return sdDrum(q);
  if (i == 6) return sdCases(q);
  if (i < 9) return sdBoard(q, i);
  if (i == 10) return sdCanBent(q);
  int part; return chargeParts(q, part);
}
int traceProps(vec3 ro, vec3 rd, float tmax, out float thit){
  int best = -1; float bt = tmax;
  for (int i = 0; i < NP; i++){
    float R = uBound[i].w; if (R <= 0.0) continue;
    vec3 oc = ro - uBound[i].xyz;
    float b = dot(oc, rd), h = b * b - dot(oc, oc) + R * R;
    if (h < 0.0) continue;
    h = sqrt(h);
    float t0 = max(-b - h, 0.0), t1 = min(-b + h, bt);
    if (t1 <= t0) continue;
    float t = t0;
    for (int j = 0; j < 72; j++){
      float d = sdProp(i, toLocal(ro + rd * t, i), true);
      if (d < 0.0006 * t){ best = i; bt = t; break; }
      t += d;
      if (t > t1) break;
    }
  }
  thit = bt;
  return best;
}
vec3 propNormal(vec3 p, int i){
  float e = i == 10 ? 0.0055 : 0.0016;
  const vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * sdProp(i, toLocal(p + k.xyy * e, i), true) + k.yyx * sdProp(i, toLocal(p + k.yyx * e, i), true) +
                   k.yxy * sdProp(i, toLocal(p + k.yxy * e, i), true) + k.xxx * sdProp(i, toLocal(p + k.xxx * e, i), true));
}
float propShadow(vec3 ro, vec3 rd, float tmax, float k){
  float res = 1.0;
  for (int i = 0; i < NP; i++){
    float R = uBound[i].w; if (R <= 0.0) continue;
    vec3 oc = ro - uBound[i].xyz;
    float b = dot(oc, rd), h = b * b - dot(oc, oc) + sq(R + 0.12);
    if (h < 0.0) continue;
    float rim = smoothstep(0.0, 0.24 * R + 0.0144, h), r1 = 1.0;
    h = sqrt(h);
    float t1 = min(-b + h, tmax), t = max(-b - h, 0.025);
    if (t1 <= t) continue;
    for (int j = 0; j < 20; j++){
      float d = sdProp(i, toLocal(ro + rd * t, i), false);
      r1 = min(r1, k * d / t + smoothstep(tmax - 0.45, tmax, t));
      t += clamp(d, 0.035, 0.22);
      if (r1 < 0.02 || t > t1) break;
    }
    res = min(res, mix(1.0, saturate(r1), rim));
    if (res < 0.02) break;
  }
  res = saturate(res);
  return res * res * (3.0 - 2.0 * res);
}

vec3 fireLights(vec3 p, vec3 n, vec3 v, vec3 albedo, float rough, vec3 f0, out vec3 centre){
  vec3 sum = vec3(0.0), cw = vec3(0.0); float ws = 0.0;
  for (int i = 0; i < 32; i++){
    vec4 C = texelFetch(uLightData, ivec2(i, 1), 0);
    float e = C.r + C.g + C.b;
    if (e < 1e-4) continue;
    vec4 P = texelFetch(uLightData, ivec2(i, 0), 0);
    vec3 L = P.xyz - p; float d2 = dot(L, L) + P.w * P.w;
    sum += shadeGGX(n, v, L * inversesqrt(dot(L, L) + 1e-6), albedo, rough, f0) * C.rgb / d2;
    cw += P.xyz * (e / d2); ws += e / d2;
  }
  centre = ws > 0.0 ? cw / ws : uFirePos;
  return sum * uLightGain;
}
vec3 smallFires(vec3 p, vec3 n, vec3 v, vec3 albedo, float rough, vec3 f0){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${NFIRES}; i++){
    if (uFires[i].w <= 0.002) continue;
    vec3 l = uFires[i].xyz - p; float d2 = dot(l, l);
    sum += shadeGGX(n, v, l * inversesqrt(d2 + 1e-5), albedo, max(rough, 0.24), f0) * vec3(1.0, 0.4, 0.095) * uFires[i].w / (0.09 + d2);
  }
  return sum;
}
vec3 smallFiresDiffuse(vec3 p, vec3 n, vec3 albedo){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${NFIRES}; i++){
    if (uFires[i].w <= 0.002) continue;
    vec3 l = uFires[i].xyz - p; float d2 = dot(l, l);
    sum += albedo / PI * max(dot(n, l * inversesqrt(d2 + 1e-5)), 0.0) * vec3(1.0, 0.4, 0.095) * uFires[i].w / (0.09 + d2);
  }
  return sum;
}
const vec3 FLASHPOS = vec3(0.0, 0.75, 0.0);
const vec3 FILLDIR = vec3(0.3511, 0.4389, 0.8272);
const vec3 FILLCOL = vec3(0.12, 0.198, 0.408);
const vec3 WESTDIR = vec3(-0.789, 0.316, -0.526);
const vec3 WESTCOL = vec3(0.7, 0.305, 0.113);
const vec3 LEDPOS = vec3(-0.075, 0.345, 0.235);

const vec3 FLOODPOS[3] = vec3[3](${MASTS.map((m) => glv3(headOf(m))).join(', ')});
const vec3 FLOODAIM[3] = vec3[3](${MASTS.map((m) => glv3(m.aim)).join(', ')});
const vec3 FLOODCOL[3] = vec3[3](${MASTS.map((m) => glv3(m.col.map((c) => c * m.power))).join(', ')});
vec3 floodLight(int k, vec3 p, out vec3 l){
  l = FLOODPOS[k] - p; float d2 = dot(l, l); l *= inversesqrt(d2);
  vec3 axis = normalize(FLOODPOS[k] - FLOODAIM[k]);
  vec2 pq = p.xz * 0.33 + float(k) * 7.3;
  float c = dot(l, axis) + (vnoise2(pq) - 0.5) * 0.02 + (vnoise2(pq * 3.1) - 0.5) * 0.007;
  float pool = smoothstep(0.915, 0.992, c) * (0.72 + 0.56 * vnoise2(pq * 1.9 + 3.0));
  return FLOODCOL[k] * pool / d2;
}
vec3 fireShade(vec3 p, vec3 ps, vec3 n, vec3 v, vec3 albedo, float rough, vec3 f0){
  vec3 fc; vec3 lamps = fireLights(p, n, v, albedo, rough, f0, fc);
  vec3 key = vec3(0.0);
  if (maxc(uKey) > 0.02){
    vec3 l = uFirePos - ps; float d2 = dot(l, l);
    key = shadeGGX(n, v, l * inversesqrt(d2), albedo, max(rough, 0.45), f0) * uKey / (1.0 + d2);
  }
  if (uFlashL.r > 0.02){
    vec3 l = FLASHPOS - ps; float d2 = dot(l, l);
    key += shadeGGX(n, v, l * inversesqrt(d2), albedo, max(rough, 0.45), f0) * uFlashL / (7.0 + d2);
  }
  vec3 sum = (lamps + key) * vec3(1.0, 0.84, 0.68) / (1.0 + 0.17 * sq(max(length(uFirePos - ps) - 1.6, 0.0)));
  if (maxc(sum) > 0.004){
    vec3 l = (maxc(lamps) > maxc(key) ? fc : uFirePos) - ps;
    float d = length(l);
    sum *= propShadow(ps, l / d, max(d - 1.0, 0.0), 7.0);
  }
  if (uBlaze.r > 0.02){
    vec3 l = BLAZEPOS - ps; float d2 = dot(l, l), d = sqrt(d2);
    vec3 b = shadeGGX(n, v, l / d, albedo, max(rough, 0.45), f0) * uBlaze / (1.2 + d2);
    if (maxc(b) > 0.004) b *= propShadow(ps, l / d, max(d - 0.8, 0.0), 9.0);
    sum += b;
  }
  return sum;
}

float flameSym(vec2 p){
  float bulb = length(p - vec2(0.0, -0.17)) - 0.23;
  float main = max(abs(p.x - 0.07 * sin(p.y * 11.0)) - (0.44 - p.y) * 0.34, max(-p.y - 0.17, p.y - 0.44));
  float side = max(abs(p.x + 0.2 - 0.35 * (p.y + 0.1)) - (0.2 - p.y) * 0.22, max(-p.y - 0.17, p.y - 0.2));
  return min(bulb, min(main, side));
}
vec3 flameLabel(vec2 p){
  float dia = abs(p.x) + abs(p.y);
  vec3 red = vec3(0.4, 0.016, 0.009), white = vec3(0.7, 0.68, 0.63);
  vec3 c = dia > 0.82 && dia < 0.9 ? white : red;
  if (flameSym(p) < 0.0 && length((p - vec2(0.02, -0.23)) * vec2(1.0, 0.75)) > 0.095) c = white;
  if (abs(p.y + 0.5) < 0.035 && abs(p.x) < 0.24) c = white;
  return c;
}
struct Mat { vec3 albedo; float rough; vec3 f0; vec3 emit; vec3 dn; };
Mat propMaterial(int i, vec3 q, vec3 n, vec3 p){
  Mat m = Mat(vec3(0.2), 0.7, vec3(0.04), vec3(0.0), vec3(0.0));
  float g = fbm(q * 5.0 + float(i) * 3.7, 4);
  vec3 ln = n; ln.xz = yawM(uProp[i].w) * ln.xz;
  float px = 0.0011 * length(p - uCamPos);
  if (i < 3){
    vec3 b = i == 1 ? vec3(-q.x, q.y, q.z) : q;
    vec3 bn = i == 1 ? vec3(-ln.x, ln.y, ln.z) : ln;
    vec3 bo = float(i) * vec3(7.31, 3.17, 5.53);
    Surface cs = fxTriplanar(MAT_PRECAST, b + vec3(1.7, 0.4, 0.9) * float(i), bn, 1.0, vec3(px, 0.0, 0.0), vec3(0.0, px, 0.0));
    vec3 sn = cs.n; if (i == 1) sn.x = -sn.x; sn.xz = yawM(-uProp[i].w) * sn.xz;
    m.dn = (sn - n) * 0.7;
    float tone = fbm(b * 2.2 + float(i) * 3.7, 4), grain = vnoise(b * 70.0);
    m.albedo = cs.albedo * (0.72 + 0.56 * tone) * 0.9;
    m.albedo *= 1.0 - 0.22 * smoothstep(0.009, 0.003, abs(abs(b.x) - 0.3));
    m.albedo *= 1.0 - 0.38 * smoothstep(0.48, 0.75, vnoise(vec3(b.x * 14.0, b.y * 1.3, b.z * 14.0) + bo)) * smoothstep(0.25, 0.8, b.y);
    m.albedo = mix(m.albedo, m.albedo * vec3(0.72, 0.58, 0.45), smoothstep(0.32, 0.05, b.y + 0.12 * (tone - 0.5)));
    m.albedo *= 1.0 - 0.45 * smoothstep(0.6, 0.73, fbm(b * 3.1 + 7.0 + bo, 4));
    vec3 bc = i == 2 ? vec3(-b.x * 0.9, b.y * 0.93, b.z) : b;
    float chip = min(length(bc - vec3(0.97, 0.83, 0.05)) - 0.125, length((bc - vec3(-0.34, 0.85, -0.1)) * vec3(0.55, 1.0, 1.0)) - 0.066);
    chip += (vnoise(b * 31.0 + bo) - 0.5) * 0.05;
    if (chip < 0.0){
      float deep = smoothstep(0.0, -0.045, chip);
      vec3 inside = mix(m.albedo * 1.05 + 0.015, vec3(0.07, 0.058, 0.047), smoothstep(0.55, 0.75, vnoise(b * 55.0))) * (0.8 + 0.4 * grain);
      float up = fract((b.y + 0.02 * vnoise(b * 23.0)) * 9.0);
      inside *= mix(1.0, 0.55 + 0.75 * smoothstep(0.75, 0.2, up), deep);
      m.albedo = mix(m.albedo, inside, smoothstep(0.0, -0.008, chip));
      m.dn += (vec3(vnoise(b * 40.0), vnoise(b * 40.0 + 3.0), vnoise(b * 40.0 + 9.0)) - 0.5) * 1.1 * deep;
    }
    float paint = smoothstep(0.6, 0.62, abs(b.x)) * smoothstep(0.3, 0.315, b.y) * smoothstep(0.765, 0.75, b.y);
    paint *= 1.0 - smoothstep(0.585, 0.63, fbm(b * 44.0 + 3.0 + bo, 3)) * smoothstep(0.35, 0.62, fbm(b * 7.0 + bo, 3));
    paint *= 0.78 + 0.22 * smoothstep(0.3, 0.6, fbm(b * 19.0 + bo + 5.0, 3));
    float stripe = step(0.5, fract((b.x * sign(b.x) + b.y) * 4.2));
    m.albedo = mix(m.albedo, (stripe > 0.5 ? vec3(0.55, 0.32, 0.018) : vec3(0.018)) * (0.75 + 0.5 * tone), paint);
    m.rough = mix(cs.rough, 0.46, paint);
    if (b.y < 0.07 && abs(abs(b.x) - 0.56) < 0.112 && abs(b.z) < 0.262) m.albedo *= 0.15;
    if (length(vec2(abs(b.x) - 0.48, b.y - 0.822)) < 0.055 && b.y > 0.815){ m.albedo = vec3(0.09, 0.05, 0.03); m.rough = 0.5; m.f0 = vec3(0.2); }
  } else if (i < 6){
    vec3 base = i == 3 ? vec3(0.2, 0.024, 0.014) : i == 4 ? vec3(0.038, 0.075, 0.038) : vec3(0.022, 0.058, 0.13);
    float ang = atan(q.z, q.x);
    m.albedo = base * (0.75 + 0.5 * g);
    float bands = max(smoothstep(0.004, 0.0, abs(q.y - 0.755) - 0.022), smoothstep(0.004, 0.0, abs(q.y - 0.135) - 0.022));
    m.albedo = mix(m.albedo, vec3(0.4, 0.38, 0.32) * (0.8 + 0.4 * g), bands);
    float front = i == 3 ? 1.9 : i == 4 ? 2.7 : 0.7;
    vec2 lab = vec2(atan(sin(ang - front), cos(ang - front)) * 0.27, q.y - 0.445);
    float dia = abs(lab.x) + abs(lab.y);
    if (dia < 0.125 && n.y < 0.5){
      m.albedo = dia > 0.114 ? vec3(0.45, 0.43, 0.38) : flameLabel(lab / 0.114);
      m.albedo *= 0.72 + 0.5 * g;
    }
    float rust = smoothstep(0.53, 0.68, fbm(q * 9.0 + 5.0, 4) + 0.22 * smoothstep(0.1, 0.0, abs(q.y - 0.02)) + 0.16 * smoothstep(0.05, 0.0, abs(q.y - 0.88)));
    m.albedo = mix(m.albedo, vec3(0.12, 0.045, 0.014) * (0.5 + vnoise(q * 60.0)), rust);
    m.rough = mix(0.3 + 0.2 * vnoise(q * 14.0), 0.85, rust);
    float weep = smoothstep(0.55, 0.8, vnoise(vec3(ang * 14.0, q.y * 2.0, float(i)))) * smoothstep(0.9, 0.6, q.y) * smoothstep(0.25, 0.85, q.y);
    m.albedo = mix(m.albedo, vec3(0.1, 0.042, 0.013), weep * 0.6);
    if (abs(ln.y) > 0.7){
      float re = length(q.xz);
      float ring = smoothstep(0.014, 0.004, abs(re - 0.19)) + smoothstep(0.012, 0.003, abs(re - 0.1));
      m.albedo *= 1.0 - 0.5 * ring - 0.3 * smoothstep(0.215, 0.245, re) * step(re, 0.249);
      m.albedo = mix(m.albedo, vec3(0.19, 0.165, 0.135) * (0.6 + 0.6 * g), smoothstep(0.25, 0.258, re) + 0.5 * smoothstep(0.008, 0.0, abs(re - 0.204)));
      m.albedo = mix(m.albedo, vec3(0.05, 0.042, 0.036), smoothstep(0.038, 0.032, length(q.xz - vec2(0.13, 0.06))));
    }
    float dust = saturate(ln.y * 1.6 - 0.4) * (0.5 + 0.5 * vnoise(q * 17.0));
    m.albedo = mix(m.albedo, vec3(0.17, 0.125, 0.08), dust * 0.6); m.rough = mix(m.rough, 0.9, dust);
    m.f0 = vec3(0.05);
  } else if (i == 6){
    bool can = q.x > 0.45;
    vec3 base = can ? vec3(0.052, 0.068, 0.022) : vec3(0.11, 0.098, 0.048);
    float scuff = smoothstep(0.56, 0.78, fbm(q * vec3(9.0, 30.0, 9.0), 4));
    m.albedo = mix(base * (0.75 + 0.5 * g), vec3(0.2, 0.18, 0.13), scuff * 0.5);
    if (!can && ln.z > 0.6 && abs(q.x - 0.17) < 0.11 && abs(q.y - 0.13) < 0.013 && fract(q.x * 19.0) > 0.3) m.albedo = vec3(0.48, 0.31, 0.03) * (0.7 + 0.5 * g);
    if (can && ln.z > 0.6 && abs(q.y - 0.11) < 0.016 && abs(q.x - 0.62) < 0.1) m.albedo = vec3(0.48, 0.31, 0.03) * (0.7 + 0.5 * g);
    m.rough = 0.55;
    if (length((q - vec3(-0.25, 0.27, 0.29)) / vec3(0.04, 0.055, 0.02)) < 1.0 || (can && q.y > 0.214)){ m.albedo = vec3(0.09, 0.085, 0.078); m.rough = 0.38; m.f0 = vec3(0.35); }
    float dust = saturate(ln.y * 1.5 - 0.3) * (0.4 + 0.6 * vnoise(q * 23.0));
    m.albedo = mix(m.albedo, vec3(0.19, 0.14, 0.09), dust * 0.55); m.rough = mix(m.rough, 0.9, dust);
  } else if (i < 9){
    vec3 w; int kind; sdBoardParts(q, i, w, kind);
    if (kind == 0){
      vec2 u = w.xy + (i == 8 ? vec2(3.1, 1.7) : vec2(0.0));
      float wob = (fbm2(u * vec2(2.3, 1.1) + 3.0, 3) - 0.5) * 0.16;
      float fig = fbm2(vec2((u.x + wob) * 7.5, u.y * 0.8), 4);
      float late = smoothstep(0.52, 0.7, fbm2(vec2((u.x + 1.6 * wob) * 31.0, u.y * 1.3 + 5.0), 3));
      float fine = (vnoise2(vec2((u.x + wob) * 110.0, u.y * 7.0)) - 0.5) * (1.0 - smoothstep(0.004, 0.011, px));
      vec3 ply = mix(vec3(0.33, 0.228, 0.128), vec3(0.2, 0.128, 0.066), saturate(smoothstep(0.38, 0.66, fig) * 0.75 + late * 0.5));
      ply *= 1.0 + 0.45 * fine;
      float wx = fbm2(u * 1.8 + 9.0, 4);
      ply = mix(ply, vec3(0.2, 0.18, 0.148) * (0.8 + 0.4 * late), smoothstep(0.46, 0.72, wx) * 0.75);
      ply *= mix(0.5, 1.0, smoothstep(0.36, 0.74, w.y + 0.34 * (fbm2(u * 3.3 + 1.0, 3) - 0.5)));
      ply *= 1.0 - 0.3 * smoothstep(0.56, 0.8, vnoise2(vec2(u.x * 23.0, u.y * 1.4))) * smoothstep(0.6, 1.4, w.y);
      vec2 a1 = abs(w.xy - vec2(-0.05, 1.43)) - vec2(0.045, 0.03), a2 = abs(w.xy - vec2(0.37, 0.55)) - vec2(0.03, 0.05), a3 = abs(w.xy - vec2(-0.47, 0.76)) - vec2(0.036);
      if (max(a1.x, a1.y) < 0.0 || max(a2.x, a2.y) < 0.0 || max(a3.x, a3.y) < 0.0) ply = vec3(0.43, 0.29, 0.16) * (0.75 + 0.5 * vnoise2(w.xy * 60.0));
      vec2 m1 = i == 7 ? vec2(-0.31, 1.3) : vec2(0.27, 1.37), m2 = i == 7 ? vec2(0.22, 0.72) : vec2(-0.25, 0.83);
      for (int k = 0; k < 2; k++){
        vec2 a = w.xy - (k == 0 ? m1 : m2);
        float e = (length(a) + (vnoise2(w.xy * 57.0) - 0.5) * 0.007) / 1.2;
        if (e < 0.112){
          vec3 mark = e > 0.095 || a.x * a.y > 0.0 ? vec3(0.012) : vec3(0.6, 0.4, 0.035);
          float flake = smoothstep(0.46, 0.57, fbm2(w.xy * 19.0 + float(k) * 5.0 + float(i), 4));
          mark *= 1.0 - 0.45 * smoothstep(0.35, 0.75, fbm2(w.xy * vec2(11.0, 2.3) + 7.0, 3));
          mark = mix(mark, vec3(0.12, 0.085, 0.055), 0.6 * smoothstep(0.42, 0.7, fbm2(w.xy * vec2(26.0, 4.0) + float(k) * 3.0, 3)));
          ply = mix(ply, mark, smoothstep(0.112, 0.106, e) * (0.95 - 0.35 * flake));
        }
      }
      if (abs(ln.z) < 0.45) ply = vec3(0.34, 0.23, 0.12) * (0.55 + 0.45 * step(0.5, fract(w.z * 210.0)));
      if (i == 8 && boardTime(i) > 0.0){
        float bh = boardHoles(w.xy);
        float fib = smoothstep(0.56, 0.82, vnoise2(w.xy * vec2(230.0, 26.0))) * smoothstep(0.022, 0.002, bh) * smoothstep(0.35, 0.6, vnoise2(w.xy * 31.0));
        ply = mix(ply, vec3(0.4, 0.27, 0.14) * (0.7 + 0.6 * vnoise2(w.xy * vec2(140.0, 30.0))), fib * 0.8);
        ply *= mix(0.22, 1.0, smoothstep(-0.001, 0.007, bh)) * (1.0 - 0.45 * smoothstep(0.08, 0.0, bh) * smoothstep(0.3, 0.72, vnoise2(w.xy * 17.0 + 4.0)));
        if (abs(ln.z) < 0.45 && bh < 0.012) ply = vec3(0.045, 0.03, 0.018) * (0.6 + 0.8 * vnoise2(w.xy * 90.0));
      }
      m.albedo = ply; m.rough = 0.74;
      if (length(vec2(abs(w.x) - 0.575, min(abs(w.y - 0.42), abs(w.y - 1.54)))) < 0.017){ m.albedo = vec3(0.12, 0.085, 0.06); m.rough = 0.4; m.f0 = vec3(0.35); }
    } else if (kind == 1){
      float rust = smoothstep(0.45, 0.66, fbm(q * 13.0 + float(i), 4));
      m.albedo = mix(vec3(0.04, 0.046, 0.052), vec3(0.15, 0.055, 0.016) * (0.6 + vnoise(q * 80.0)), rust);
      m.rough = mix(0.42, 0.85, rust); m.f0 = mix(vec3(0.18), vec3(0.04), rust);
    } else { m.albedo = vec3(0.05, 0.048, 0.045) * (0.6 + 0.8 * g); m.rough = 0.45; m.f0 = vec3(0.18); }
  } else if (i == 10){
    float wear = smoothstep(0.62, 0.78, fbm(q * 28.0, 3));
    m.albedo = mix(vec3(0.2, 0.026, 0.016), vec3(0.1, 0.085, 0.07), wear) * (0.7 + 0.6 * g);
    m.rough = 0.36; m.f0 = vec3(0.05);
    float cooked = max(uScorch, 0.85 * smoothstep(0.02, 0.18, uTau));
    float burnt = smoothstep(0.3, 0.58, fbm(q * 11.0 + 3.0, 4) + 0.1) * cooked;
    m.albedo = mix(m.albedo * mix(1.0, 0.56, cooked), vec3(0.03, 0.022, 0.016), burnt);
    m.rough = mix(m.rough, 0.66, max(burnt, 0.9 * cooked)); m.f0 = mix(m.f0, vec3(0.03), cooked);
    float charEnd = smoothstep(0.155, 0.19, q.y) * smoothstep(0.02, 0.12, uTau);
    m.albedo = mix(m.albedo, vec3(0.013, 0.011, 0.01), charEnd); m.rough = mix(m.rough, 0.85, charEnd); m.f0 *= 1.0 - 0.6 * charEnd;
    float edgeOn = smoothstep(0.03, 0.22, dot(n, normalize(uCamPos - p)));
    m.albedo *= edgeOn; m.f0 *= edgeOn; m.rough = mix(1.0, m.rough, edgeOn);
    float blister = smoothstep(0.56, 0.82, fbm(q * vec3(8.0, 7.0, 8.0) + 2.0, 4)) * smoothstep(-0.14, 0.18, q.y) * (0.5 + 0.8 * vnoise(q * 14.0 + uTau * 6.0));
    m.emit = blackbodyColor(1100.0) * blister * 0.6 * burnt * (1.0 - charEnd) * exp(-max(uTau - 0.3, 0.0) * 0.45);
    vec3 kl = uFirePos - p; float kd2 = dot(kl, kl);
    m.emit += m.albedo * uKey * 0.3 * saturate((dot(n, kl * inversesqrt(kd2)) + 0.7) / 1.7) / (1.0 + kd2);
  } else {
    int part; chargeParts(q, part);
    if (part == 0){
      Surface ws = fxTriplanar(MAT_TIMBER, q + vec3(0.37, 0.0, 0.11), ln, 0.8, vec3(px, 0.0, 0.0), vec3(0.0, px, 0.0));
      m.albedo = ws.albedo * vec3(1.14, 1.02, 0.88) * (0.85 + 0.35 * g); m.rough = 0.86;
      m.albedo = mix(m.albedo, vec3(0.17, 0.145, 0.12) * (0.7 + 0.6 * g), 0.55 * smoothstep(0.42, 0.66, fbm(q * vec3(7.0, 19.0, 7.0) + 2.0, 3)));
      vec3 sn = ws.n; sn.xz = yawM(-uProp[i].w) * sn.xz; m.dn = (sn - n) * 0.6;
      vec2 nl = vec2(min(abs(q.x), abs(abs(q.x) - 0.5275)), min(abs(q.z), abs(abs(q.z) - 0.3275)));
      if (q.y > 0.14 && q.y < 0.2 && length(vec2(nl.x - 0.035, nl.y)) < 0.007){ m.albedo = vec3(0.06, 0.035, 0.02); m.rough = 0.45; m.f0 = vec3(0.3); }
    } else if (part == 1){
      float idx = clamp(floor(q.x / 0.362 + 0.5), -1.0, 1.0);
      bool upper = q.y > 0.6;
      bool red = upper ? q.x < 0.0 : (q.z > 0.0 && idx > 0.5) || (q.z < 0.0 && idx < -0.5);
      vec3 paintc = (red ? vec3(0.3, 0.033, 0.017) : vec3(0.062, 0.092, 0.03)) * (0.72 + 0.56 * g + 0.2 * vnoise(q * 3.0 + idx));
      float edge = smoothstep(0.11, 0.17, abs(q.x - (upper ? (q.x < 0.0 ? -0.2 : 0.19) : idx * 0.362))) + smoothstep(0.15, 0.2, abs(q.y - (upper ? 0.83 : 0.36)));
      float chip = smoothstep(0.68, 0.74, fbm(q * 34.0, 4) + 0.08 * edge);
      float rust = smoothstep(0.52, 0.72, fbm(q * 17.0 + 4.0, 4) + 0.06 * edge) * chip;
      m.albedo = mix(paintc, vec3(0.085, 0.074, 0.062), chip);
      m.albedo = mix(m.albedo, vec3(0.14, 0.055, 0.015), rust);
      float mud = smoothstep(0.36, 0.17, q.y - 0.14 * (fbm(q * 13.0 + 3.0, 3) - 0.5)) * smoothstep(0.35, 0.65, fbm(q * 41.0, 3) + 0.08);
      m.albedo = mix(m.albedo, vec3(0.17, 0.125, 0.082), mud * 0.7);
      float run = smoothstep(0.62, 0.8, vnoise(vec3((q.x + q.z) * 40.0, q.y * 2.5, idx))) * smoothstep(0.57, 0.37, q.y);
      m.albedo *= 1.0 - 0.35 * run;
      float dust = saturate(ln.y * 1.7 - 0.55) * (0.4 + 0.8 * vnoise(q * 30.0));
      m.albedo = mix(m.albedo, vec3(0.2, 0.15, 0.1), dust * 0.6);
      m.rough = mix(mix(0.3 + 0.2 * vnoise(q * 22.0), 0.42, chip), 0.9, max(dust, rust));
      m.rough = mix(mix(m.rough, 0.18, run * 0.5), 0.9, mud);
      m.f0 = mix(vec3(0.05), vec3(0.19, 0.175, 0.155), chip * (1.0 - rust));
    } else if (part == 2){
      if (q.x < -0.2 && q.x > -0.3 && q.z > 0.18 && abs(q.y - 0.3) < 0.033){ m.albedo = vec3(0.2, 0.18, 0.15); m.rough = 0.34; m.f0 = vec3(0.5, 0.47, 0.42); }
      else { m.albedo = vec3(0.022, 0.026, 0.038) * (0.6 + 0.9 * vnoise(q * 250.0)); m.rough = 0.55; m.f0 = vec3(0.04); }
    } else if (part == 3){
      m.albedo = vec3(0.05, 0.005, 0.0); m.emit = vec3(1.0, 0.06, 0.02) * uLed * 22.0;
    } else if (part == 4){
      m.albedo = mix(vec3(0.34, 0.15, 0.035), vec3(0.2, 0.145, 0.085), smoothstep(0.42, 0.75, vnoise(q * 11.0))) * (0.75 + 0.5 * vnoise(q * 70.0)); m.rough = 0.62;
    } else if (part == 5){
      vec2 bl = q.xy - vec2(-0.03, 0.335);
      m.albedo = bl.y < -0.014 && abs(bl.x) < 0.05 ? vec3(0.45, 0.32, 0.025) : vec3(0.045, 0.05, 0.042) * (0.8 + 0.4 * g); m.rough = 0.45;
      if (min(length(bl - vec2(-0.048, 0.032)), length(bl - vec2(0.048, -0.004))) < 0.0055){ m.albedo = vec3(0.2); m.f0 = vec3(0.45); }
    } else {
      vec2 lab = vec2(q.x - 0.362, q.y - 0.338);
      float dia = abs(lab.x) + abs(lab.y);
      m.albedo = flameLabel(lab / 0.079) * (0.68 + 0.55 * g);
      m.albedo = mix(m.albedo, vec3(0.16, 0.12, 0.08), 0.55 * smoothstep(0.45, 0.75, fbm(q * 31.0 + 7.0, 3)));
      m.rough = 0.45;
    }
  }
  float facing = saturate(dot(n.xz, -normalize(p.xz + vec2(1e-4))) * 1.2);
  if (i < 9){
    float blot = smoothstep(0.3, 0.68, fbm(q * 3.0 + 11.0 + float(i) * 4.7, 4));
    float soot = 0.6 * blot;
    if (i < 3){
      facing = saturate(dot(n.xz, -normalize(p.xz + vec2(1e-4))) * 1.7 + 0.12);
      float mott = smoothstep(0.34, 0.72, fbm(q * vec3(8.0, 6.5, 8.0) + float(i) * 2.3, 4)) * smoothstep(1.0, 0.2, q.y);
      float near_ = smoothstep(4.1, 2.5, length(p.xz) + 0.5 * (blot - 0.5));
      soot = 0.08 + 0.32 * near_ + 0.3 * blot + 0.22 * mott;
    }
    m.albedo *= 1.0 - uScorch * facing * min(soot, 0.8);
    m.rough = mix(m.rough, 0.9, uScorch * facing * min(soot, 0.8));
  }
  if (i < 3 && uScorch > 0.0){
    float tongue = smoothstep(0.55, 0.1, q.y - 0.5 * (fbm(vec3(q.x * 7.0, q.y * 1.4, float(i) * 3.0), 3) - 0.5));
    m.albedo *= 1.0 - 0.55 * uScorch * facing * tongue;
    vec2 cell = floor(q.xy / 0.31), ch = hash22(cell + float(i) * 17.0);
    vec2 d = q.xy - (cell + 0.28 + 0.44 * ch) * 0.31;
    float rad = 0.012 + 0.036 * sq(fract(ch.x * 13.7));
    float a = 6.2831 * fract(ch.x * 29.3), ca = cos(a), sa = sin(a);
    vec2 g = mat2(ca, -sa, sa, ca) * d;
    float ang = atan(g.y, g.x);
    float spiky = 1.0 + 0.62 * (vnoise(vec3(ang * 2.4, ch.x * 57.0, ch.y * 31.0)) - 0.5) + 0.3 * (vnoise(vec3(ang * 6.5, ch.y * 71.0, 0.5)) - 0.5);
    float rr = (length(g * vec2(0.8, 1.32)) / spiky + 0.02 * (vnoise(q * 45.0) - 0.5) * 2.0 + 0.01 * (vnoise(q * 130.0) - 0.5) * 2.0) / rad;
    float live = 0.4 * step(0.62, fract(ch.y * 7.3)) * smoothstep(0.0, 0.35, facing) * smoothstep(0.02, 0.1, uTau);
    float cx = (cell.x + 0.28 + 0.44 * ch.x) * 0.31, cy = (cell.y + 0.28 + 0.44 * ch.y) * 0.31;
    live *= 1.0 - step(0.52, abs(cx)) * step(0.24, cy) * step(cy, 0.83);
    float crater = (1.0 - smoothstep(0.9, 1.02, rr)) * live;
    vec3 face0 = m.albedo;
    vec3 fresh = (face0 * 0.9 + 0.028) * (0.78 + 0.44 * vnoise(q * 210.0));
    fresh = mix(fresh, vec3(0.24, 0.19, 0.13), smoothstep(0.58, 0.74, vnoise(q * 72.0)) * 0.7);
    fresh = mix(fresh, vec3(0.045, 0.038, 0.033), smoothstep(0.4, 0.22, vnoise(q * 55.0 + 5.0)) * 0.85);
    float under = smoothstep(-0.15, 0.75, d.y / rad + 0.6 * (vnoise(q * 34.0 + 2.0) - 0.5));
    fresh *= mix(1.15, 0.45, under) * mix(0.62, 1.0, smoothstep(0.05, 0.5, rr + 0.35 * (vnoise(q * 60.0 + 3.0) - 0.5)));
    m.albedo = mix(m.albedo, fresh, crater);
    m.albedo = mix(m.albedo, face0 * 1.35 + 0.02, live * (1.0 - smoothstep(0.02, 0.1, abs(rr - 1.0))) * smoothstep(0.1, -0.5, d.y / rad) * 0.6);
    vec2 wx = yawM(-uProp[i].w) * vec2(d.x, 0.0);
    m.dn -= vec3(wx.x, d.y, wx.y) / rad * 0.95 * crater * smoothstep(0.1, 0.8, rr);
    m.dn += (vec3(vnoise(q * 90.0), vnoise(q * 90.0 + 3.0), vnoise(q * 90.0 + 9.0)) - 0.5) * 1.4 * crater;
    m.rough = mix(m.rough, 0.95, crater);
  }
  return m;
}
vec3 shadeProp(vec3 p, vec3 rd, int i){
  vec3 n = propNormal(p, i), v = -rd;
  vec3 q = toLocal(p, i);
  Mat m = propMaterial(i, q, n, p);
  n = normalize(n + m.dn);
  vec3 ps = p + n * 0.01;
  float ao = mix(0.35, 1.0, smoothstep(0.0, 0.3, p.y)) * (0.75 + 0.25 * saturate(n.y * 0.5 + 0.7));
  float ms = dot(n, uWSunDir) > 0.0 ? smokeShadow(p) * propShadow(ps, uWSunDir, 6.0, 14.0) * fxSunShadow(p, n) : 0.0;
  vec3 col = shadeGGX(n, v, uWSunDir, m.albedo, m.rough, m.f0) * uWSunColor * ms;
  col += m.albedo * mix(uWAmbGround, uWAmbSky, 0.5 + 0.5 * n.y) * 0.75 * ao;
  col += vec3(0.008, 0.013, 0.024) * pow(1.0 - saturate(dot(n, v)), 3.0) * ao;
  col += shadeGGX(n, v, FILLDIR, m.albedo, m.rough, m.f0) * FILLCOL * ao;
  float west = saturate(dot(n, WESTDIR) * 0.7 + 0.3);
  if (west > 0.0){
    float wsh = mix(1.0, propShadow(ps, WESTDIR, 2.0, 5.0), 0.8);
    col += (m.albedo / PI * west * west + shadeGGX(n, v, WESTDIR, vec3(0.0), max(m.rough, 0.25), m.f0) * 0.8) * WESTCOL * wsh * ao;
    col += WESTCOL * 0.045 * pow(1.0 - saturate(dot(n, v)), 5.0) * saturate(dot(n, WESTDIR) + 0.5) * wsh * ao;
  }
  vec3 hot = fireShade(p, ps, n, v, m.albedo, m.rough, m.f0) * mix(0.6, 1.0, ao);
  vec3 sf = smallFires(ps, n, v, m.albedo, m.rough, m.f0) * 6.0;
  hot += sf / (1.0 + 0.8 * maxc(sf)) * ao;
  if (i == 10){ hot += m.emit; m.emit = vec3(0.0); hot /= 1.0 + 1.5 * max(maxc(hot) - 0.25, 0.0); }
  col += hot;
  for (int k = 0; k < 3; k++){
    vec3 l; vec3 sl = floodLight(k, p, l);
    if (max(sl.r, sl.b) > 0.004 && dot(n, l) > 0.0) col += shadeGGX(n, v, l, m.albedo, max(m.rough, 0.3), m.f0) * sl * (i == 9 && k == 2 ? 3.4 : 1.0) * propShadow(ps, l, 4.0, 20.0) * mix(0.6, 1.0, ao);
  }
  if (uLed > 0.0){
    vec3 l = LEDPOS - p; float d2 = dot(l, l);
    col += m.albedo * vec3(1.0, 0.07, 0.02) * uLed * 0.01 * saturate(dot(n, l * inversesqrt(d2)) * 0.7 + 0.3) / (0.01 + d2);
  }
  if (i == 10) col *= mix(0.1, 1.0, smoothstep(0.6, 0.78, uTau));
  return col + m.emit;
}
vec3 reflProp(vec3 p, vec3 rd, int i){
  vec3 n = propNormal(p, i);
  Mat m = propMaterial(i, toLocal(p, i), n, p);
  vec3 fc; vec3 fl = fireLights(p, n, -rd, m.albedo, 0.8, m.f0, fc);
  vec3 kl = uFirePos - p; float kd2 = dot(kl, kl);
  fl += m.albedo / PI * saturate(dot(n, kl * inversesqrt(kd2))) * uKey / (1.0 + kd2);
  fl += m.albedo / PI * saturate(dot(n, WESTDIR) * 0.7 + 0.3) * WESTCOL;
  for (int k = 0; k < 3; k++){ vec3 l; vec3 sl = floodLight(k, p, l); fl += m.albedo / PI * saturate(dot(n, l)) * sl; }
  return fl + m.albedo * (max(dot(n, uWSunDir), 0.0) / PI * uWSunColor + uWAmbSky * 0.6) + m.emit;
}
float contactAO(vec3 p){
  float ao = 1.0;
  for (int i = 0; i < NP; i++){
    float R = uBound[i].w; if (R <= 0.0) continue;
    vec2 d = p.xz - uBound[i].xz; if (dot(d, d) > sq(R + 0.25)) continue;
    float s = sdProp(i, toLocal(vec3(p.x, 0.045, p.z), i), false);
    ao *= mix(0.42, 1.0, smoothstep(-0.02, 0.3, s));
  }
  for (int i = 0; i < ${NRUB}; i++){
    vec4 R = uRub[i];
    if (R.w <= 0.0) continue;
    vec2 d = p.xz - R.xy;
    float rr = R.z * R.z;
    if (dot(d, d) < rr * 3.0) ao *= 1.0 - 0.7 * R.w * exp(-dot(d, d) / rr * 1.6);
  }
  return ao;
}
`;

  const PROPENV = `
#include <color>
#include <sdf>
#include <domain>
#include <worldlight>
uniform float uTime;
${SETLIB}
vec3 fxEnvironment(vec3 ro, vec3 rd, out float dist){
  float tg = rd.y < -1e-4 ? -ro.y / rd.y : -1.0;
  float tp;
  int pid = traceProps(ro, rd, tg > 0.0 ? tg + 0.02 : 60.0, tp);
  if (pid < 0){
    dist = -1.0;
    vec3 jag = vec3(vnoise(rd * 190.0), vnoise(rd * 190.0 + 17.0), vnoise(rd * 190.0 + 31.0)) - 0.5;
    jag += 0.6 * (vec3(vnoise(rd * 470.0), vnoise(rd * 470.0 + 5.0), vnoise(rd * 470.0 + 11.0)) - 0.5);
    jag += 0.45 * (vec3(vnoise(rd * 64.0), vnoise(rd * 64.0 + 23.0), vnoise(rd * 64.0 + 41.0)) - 0.5);
    vec3 rj = normalize(rd + jag * 0.0022 * (1.0 - smoothstep(0.17, 0.3, rd.y)));
    vec3 rs = uWAir.x > 0.5 ? rd : rj;
    vec2 pl = rs.xy / max(-rs.z, 0.05);
    if (pl.y > 0.0992 && pl.y < 0.107) rs.y = mix(rs.y, -rs.z * 0.107, smoothstep(0.0095, 0.0082, abs(pl.x - 0.3563)));
    vec3 sky = fxSky(rs);
    vec4 rock = _ridges(rj);
    if (rock.a > 0.02){
      float az = atan(rj.x, -rj.z), el = rj.y;
      vec2 wob = vec2(vnoise2(vec2(az * 31.0, el * 57.0)), vnoise2(vec2(az * 53.0 + 7.0, el * 23.0))) - 0.5;
      float gully = (vnoise2(vec2((az + wob.x * 0.018) * 120.0 + el * 40.0 * wob.y, el * 19.0)) - 0.5)
                  + 0.55 * (vnoise2(vec2((az + wob.y * 0.009) * 330.0, el * 61.0 + wob.x * 3.0)) - 0.5);
      float ledgeAt = (el + wob.x * 0.004 + 0.012 * vnoise2(vec2(az * 17.0, el * 9.0))) * 170.0;
      float ledge = smoothstep(0.62, 0.8, vnoise2(vec2(az * 45.0 + wob.y * 2.0, ledgeAt))) - smoothstep(0.62, 0.8, vnoise2(vec2(az * 45.0 + wob.y * 2.0, ledgeAt - 0.45)));
      float talus = smoothstep(0.62, 0.8, vnoise2(vec2(az * 520.0, el * 700.0))) * smoothstep(0.035, 0.008, el);
      float k = rock.a * smoothstep(0.002, 0.022, el) * (0.4 + 0.9 * smoothstep(0.3, 0.75, vnoise2(vec2(az * 26.0 + 3.0, el * 41.0))));
      sky *= 1.0 + k * (0.26 * gully + 0.16 * ledge - 0.18 * talus);
    }
    float lone = smoothstep(cos(0.05), cos(0.028), dot(rd, vec3(-0.6052, 0.274, -0.7474)));
    return lone > 0.0 && uWAir.x < 0.5 ? mix(sky, fxSkyBase(rd), lone) : sky;
  }
  dist = tp;
  return fxAtmos(shadeProp(ro + rd * tp, rd, pid), ro, ro + rd * tp);
}
`;

  const PUDDLES = `
const vec4 PUD[3] = vec4[3](vec4(-1.45, 2.1, 1.12, 0.56), vec4(1.82, 1.64, 0.6, 0.4), vec4(0.5, 3.12, 0.95, 0.37));
float puddleAt(vec2 w, float fw, out float pd){
  pd = 9.0;
  for (int k = 0; k < 3; k++) pd = min(pd, length((w - PUD[k].xy) / PUD[k].zw));
  if (pd >= 2.4) return 0.0;
  float fine = 1.0 - smoothstep(0.012, 0.034, fw);
  pd += (fbm2(w * 2.0, 4) - 0.5) * 0.9 + (vnoise2(w * 7.0) - 0.5) * 0.16 + (vnoise2(w * 31.0) - 0.5) * 0.05 * fine;
  return smoothstep(1.05 + 1.4 * fw, 0.9 - 1.4 * fw, pd) * (1.0 - smoothstep(0.66, 0.73, vnoise2(w * 19.0 + 3.0)) * smoothstep(0.45, 0.95, pd) * fine);
}
`;
  const SPLAT = `
#include <color>
#include <sdf>
#include <domain>
uniform float uTime, uPeriod;
uniform sampler2D uGroundA, uGroundB;
${SETLIB}${JOINTS}${PUDDLES}float segDist(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * saturate(dot(pa, ba) / dot(ba, ba))); }
float footD(vec2 w, vec3 c, vec2 h){
  vec2 d = w - c.xy; float cs = cos(c.z), sn = sin(c.z);
  vec2 q = abs(vec2(cs * d.x + sn * d.y, cs * d.y - sn * d.x)) - h;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}
float markings(vec2 p, float aw){
  vec2 a = abs(p);
  float cheb = max(a.x, a.y);
  float corner = smoothstep(0.035 + aw, 0.035, abs(cheb - 2.05)) * step(1.35, min(a.x, a.y));
  float tick = smoothstep(0.022 + aw, 0.022, min(a.x, a.y)) * step(2.2, cheb) * step(cheb, 2.75);
  float farE = smoothstep(0.03 + aw, 0.03, abs(cheb - 4.8)) * step(0.45, fract(min(a.x, a.y) * 1.4));
  return saturate(corner + tick + farE * 0.8);
}

float craterY(vec2 w);
float gWet = 0.0, gDamp = 0.0, gSlab = 0.0, gRoad = 0.0, gScorch = 0.0, gSoot = 0.0, gCoal = 0.0, gCoalT = 0.0, gFiss = 0.0, gBed = 0.0;
uniform vec4 uFireSrc[12];
float gPuddle = 0.0, gDepth = 1.0; vec3 gPuddleN = vec3(0.0, 1.0, 0.0);
float gPud = 0.0, gFilm = 0.0;
Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  vec2 w = p.xz; float r = length(w);
  vec2 gx = dpdx.xz, gy = dpdy.xz;
  float pit = uTau > 0.004 && r < 1.75 ? craterY(w) : 0.0;
  vec4 A = textureGrad(uGroundA, w / uPeriod + 0.5, gx / uPeriod, gy / uPeriod);
  vec4 B = textureGrad(uGroundB, w / uPeriod + 0.5, gx / uPeriod, gy / uPeriod);
  float rag = gfbm(vec3(w * 0.9, 1.0), 4), fray = gfbm(vec3(w * 4.3, 6.0), 3);
  float slabE = max(abs(w.x) - 6.7, max(-6.0 - w.y, w.y - 13.0)) + rag * 0.5 + fray * 0.14;
  gSlab = 1.0 - smoothstep(-0.015, 0.015, slabE);
  vec2 rel = w - vec2(1.0, -6.4);
  float along = dot(rel, vec2(-0.3, -0.954));
  float side = dot(rel, vec2(0.954, -0.3)) - 0.9 * sin(along * 0.055 + 0.4) + 0.35;
  float roadE = max(abs(side) - 2.0 + rag * 0.5 + fray * 0.28, -0.6 - along);
  gRoad = (1.0 - smoothstep(-0.12, 0.1, roadE)) * (1.0 - gSlab);
  float rutW = 0.0;
  float shoulder = 1.0 - smoothstep(0.4, 4.5, min(max(slabE, 0.0), max(roadE, 0.0)) + rag * 2.6);

  Surface s = fxGround(MAT_SOIL, p, ng, 1.0, dpdx, dpdy);
  s.albedo *= vec3(1.75, 1.42, 1.08);
  float pale = smoothstep(-0.08, 0.22, gfbm(vec3(w * 0.21, 3.0), 5) + 0.3 * fray);
  if (pale > 0.001){ Surface d = fxGround(MAT_SOIL, p, ng, 2.7, dpdx, dpdy); d.albedo *= vec3(3.0, 2.5, 1.95); d.rough = 0.95; s = fxBlend(s, d, pale * 0.85); }
  float stony = max(shoulder, smoothstep(0.08, 0.3, gfbm(vec3(w * 0.33, 17.0), 5)));
  if (stony > 0.001){ Surface g = fxGround(MAT_GRAVEL, p, ng, 1.0, dpdx, dpdy); g.albedo *= vec3(1.12, 1.02, 0.9); s = fxBlend(s, g, stony); }
  float wander = w.x + 0.32 * w.y + 1.7 * sin(w.y * 0.11 + 1.0) + 9.6;
  float rut = (1.0 - smoothstep(0.16, 0.34, abs(abs(wander) - 0.85) + fray * 0.22)) * (1.0 - gSlab) * (1.0 - gRoad) * smoothstep(-40.0, -30.0, w.y) * (1.0 - smoothstep(16.0, 28.0, r));
  float farK = smoothstep(14.0, 24.0, r);
  if (farK > 0.0){
    vec2 wl = w + vec2(2.3, 5.1) * p.y;
    float m1 = fbm2(wl * 0.085 + 4.0, 4), m2 = fbm2(wl * 0.31 + 11.0, 3);
    s.albedo *= mix(1.0, mix(0.5, 1.5, smoothstep(0.32, 0.68, m1)), farK);
    s.albedo = mix(s.albedo, vec3(0.26, 0.21, 0.15), farK * smoothstep(0.62, 0.74, m2) * 0.6);
    float steep = smoothstep(0.015, 0.12, 1.0 - ng.y) * farK;
    float scrub = smoothstep(0.56, 0.68, fbm2(wl * 1.25, 4) + 0.35 * (fbm2(wl * 0.11 + 31.0, 3) - 0.5) + 0.07 * steep) * farK;
    s.albedo = mix(s.albedo, vec3(0.022, 0.026, 0.012) * (0.5 + 1.3 * vnoise2(wl * 7.0)), scrub * 0.9);
    s.height += 0.3 * scrub;
    float raised = max(steep, smoothstep(0.6, 1.8, p.y) * farK);
    if (raised > 0.0){
      float t = w.x + 0.45 * w.y + 2.5 * fbm2(vec2(w.x * 0.11, w.y * 0.11), 3) + 2.2 * fbm2(vec2(p.y * 0.9, w.x * 0.19), 3);
      float rill = smoothstep(0.5, 0.72, vnoise2(vec2((t + 0.8 * p.y) * 0.85, p.y * 1.7)) * 0.65 + 0.35 * vnoise2(vec2(t * 2.4, p.y * 3.1)));
      float layer = smoothstep(0.45, 0.7, vnoise2(vec2(p.y * 2.6 + 0.6 * vnoise2(w * 0.2), 3.0)));
      vec2 cq = vec2(t * 1.5, p.y * 2.6 + 0.5 * t);
      float clod = vnoise2(cq), under = vnoise2(cq + vec2(0.0, 0.3));
      float slump = fbm2(vec2(t * 0.33, p.y * 0.8), 3);
      s.albedo *= 1.0 + steep * (0.2 * layer - 0.07 * rill) + raised * (0.6 * (clod - 0.5) + 0.5 * (clod - under) + 0.8 * (slump - 0.5));
      s.albedo = mix(s.albedo, vec3(dot(s.albedo, vec3(0.34))) * vec3(1.05, 0.96, 0.92), raised * 0.3);
      s.albedo *= 1.0 - 0.34 * raised;
      s.n = normalize(s.n + vec3((vnoise2(vec2(t * 0.85 + 0.3, p.y * 2.3)) - 0.5) * 0.4, (clod - under) * 1.2, (slump - 0.5) * 0.8) * raised);
    }
  }
  s.albedo *= 1.0 - 0.42 * rut; s.height -= 0.3 * rut; s.ao *= 1.0 - 0.3 * rut;
  float flatness = smoothstep(0.62, 0.82, ng.y + 0.09 * fray);
  if (r < 1.6) flatness = 1.0;
  flatness = max(flatness, smoothstep(35.0, 55.0, r) * (1.0 - smoothstep(5.0, 8.0, p.y)));
  if (flatness < 0.999) s = fxBlend(fxTriplanar(MAT_GRANITE, p, ng, 2.4, dpdx, dpdy), s, flatness);

  if (gRoad > 0.001){
    Surface a = fxGround(MAT_GRAVEL, p, ng, 0.75, dpdx, dpdy);
    a.albedo *= vec3(1.85, 1.55, 1.24) * (0.8 + 0.4 * vnoise2(w * 1.7));
    float off = abs(abs(side + 0.07 * sin(along * 0.9)) - 0.86);
    float ruts = 1.0 - smoothstep(0.16, 0.33, off + fray * 0.16);
    if (ruts > 0.001){
      Surface c2 = fxGround(MAT_SOIL, p, ng, 0.8, dpdx, dpdy);
      c2.albedo *= vec3(1.75, 1.36, 0.98); c2.rough = 0.8;
      a = fxBlend(a, c2, ruts * 0.9);
      float tread = step(0.56, fract(along * 6.5 + off * 4.0)) * (1.0 - smoothstep(0.1, 0.2, off));
      a.albedo *= 1.0 - 0.22 * tread; a.height -= 0.3 * ruts + 0.1 * tread;
    }
    rutW = ruts;
    float crown = 1.0 - smoothstep(0.2, 0.55, abs(side) + fray * 0.25);
    a.albedo = mix(a.albedo, vec3(0.15, 0.118, 0.048) * (0.5 + 1.1 * vnoise2(w * 23.0)), crown * smoothstep(0.42, 0.62, fbm2(w * 3.5, 4)));
    s = fxBlend(s, a, gRoad);
  }
  s.height += 0.25 * (1.0 - smoothstep(0.05, 0.42, abs(roadE - 0.2))) * step(-0.5, along) * (1.0 - gSlab);
  if (gSlab > 0.001){
    Surface c = fxGround(MAT_PADCONCRETE, p, ng, 1.25, dpdx, dpdy);
    vec3 hist = A.rgb * A.rgb;
    c.albedo = max(c.albedo, vec3(0.1));
    c.albedo *= clamp(hist / vec3(0.125, 0.117, 0.105), 0.3, 1.8) * 0.92;
    vec2 slope = B.rg * 2.0 - 1.0;
    c.n = normalize(c.n + vec3(slope.x, 0.0, slope.y) * 0.8);
    c.rough = mix(c.rough, A.a, 0.55);
    float bay = jointNear(w.x, 0.0).y;
    vec2 cell = vec2(bay, jointNear(w.y, bay + 5.0).y);
    float h1 = hash12(cell + 7.0);
    vec2 bd = h1 < 0.5 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec2 bq = w + (vec2(vnoise2(w * 2.1), vnoise2(w * 2.1 + 9.0)) - 0.5) * 0.09;
    float across = dot(bq, bd) * 46.0, along2 = dot(bq, bd.yx) * 2.3;
    float fadeK = 1.0 - smoothstep(0.008, 0.02, max(length(gx), length(gy)));
    float broom = (vnoise2(vec2(across, along2 + h1 * 40.0)) - 0.5) * fadeK * smoothstep(0.25, 0.6, vnoise2(w * 1.1 + 3.0));
    c.albedo *= 1.0 + 0.13 * broom;
    c.n = normalize(c.n + vec3(bd.x, 0.0, bd.y) * broom * 0.22);
    float sw = fbm2(w * 1.7 + 2.2 * vec2(fbm2(w * 1.2 + 5.0, 3), fbm2(w * 1.2 + 13.0, 3)), 4) - 0.5;
    c.albedo *= 1.0 + 0.55 * sw;
    c.rough = clamp(c.rough - 0.45 * sw + (h1 - 0.5) * 0.14, 0.12, 0.95);
    float worn = smoothstep(0.3, 0.62, vnoise2(w * 3.0) * 0.6 + vnoise2(w * 17.0) * 0.4);
    float aw = (abs(dot(gx, w)) + abs(dot(gy, w))) / max(r, 1e-3) + 0.004;
    float paint = markings(w, aw) * worn;
    c.albedo = mix(c.albedo, vec3(0.46, 0.3, 0.028), paint * 0.85);
    c.albedo *= 1.0 - 0.4 * smoothstep(-0.14, 0.0, slabE);
    const vec4 PATCH[3] = vec4[3](vec4(-3.35, 1.9, 0.72, 0.46), vec4(2.95, -2.15, 0.48, 0.78), vec4(-1.15, -4.2, 0.95, 0.52));
    for (int k = 0; k < 3; k++){
      vec2 d = abs(w - PATCH[k].xy) - PATCH[k].zw;
      float e = max(d.x, d.y) + fray * 0.02;
      if (e < 0.02){
        float inside = smoothstep(0.004, -0.004, e);
        c.albedo = mix(c.albedo, c.albedo * (k == 1 ? vec3(0.72, 0.72, 0.74) : vec3(1.24, 1.2, 1.12)), inside);
        c.albedo *= 1.0 - 0.6 * smoothstep(0.012, 0.004, abs(e));
        c.rough = mix(c.rough, 0.86, inside * 0.5);
      }
    }
    const vec4 OLD[3] = vec4[3](vec4(-2.55, -2.35, 0.95, 0.6), vec4(3.35, 2.35, 0.75, 2.4), vec4(0.85, -4.7, 0.65, 4.3));
    for (int k = 0; k < 3; k++){
      vec2 d = (w - OLD[k].xy) / OLD[k].z;
      if (dot(d, d) > 4.0) continue;
      float ca = cos(OLD[k].w), sa = sin(OLD[k].w);
      d = vec2(ca * d.x - sa * d.y, (sa * d.x + ca * d.y) * 1.6);
      float e = length(d) + (fbm2(w * 3.1 + float(k) * 9.0, 4) - 0.5) * 1.6 + (vnoise2(w * 11.0) - 0.5) * 0.3;
      float st = smoothstep(1.1, 0.3, e) * smoothstep(0.25, 0.6, fbm2(w * 6.0 + 3.0, 4) + 0.15);
      c.albedo = mix(c.albedo, c.albedo * vec3(0.36, 0.3, 0.25), st * 0.85);
      c.rough = mix(c.rough, 0.92, st);
    }
    vec2 cid = floor(w / 0.41);
    float hh = hash12(cid + 31.0);
    float pool = min(min(length((w - vec2(-1.4, 2.1)) / vec2(1.0, 0.5)), length((w - vec2(1.8, 1.62)) / vec2(0.56, 0.38))), length((w - vec2(0.45, 3.12)) / vec2(0.82, 0.33)));
    if (hh > 0.85 && pool > 1.9){
      vec2 cc = (cid + 0.2 + 0.6 * vec2(hash12(cid + 5.0), hash12(cid + 17.0))) * 0.41;
      vec2 out_ = normalize(cc + 1e-3), d = w - cc + (vec2(vnoise2(w * 41.0), vnoise2(w * 41.0 + 11.0)) - 0.5) * 0.022;
      vec2 lp = vec2(dot(d, out_), dot(d, vec2(-out_.y, out_.x)));
      float h9 = hash12(cid + 9.0), sz = 0.004 + 0.022 * h9 * h9 * h9 + 0.004 * hash12(cid + 3.0);
      float stretch = hh > 0.965 ? 0.2 : mix(0.42, 0.95, hash12(cid + 13.0));
      float e = length(lp * vec2(stretch, 1.0)) - sz + (vnoise2(w * 90.0) - 0.5) * 0.012 + (vnoise2(w * 230.0) - 0.5) * 0.006;
      float hole = smoothstep(0.0035, -0.002, e);
      c.albedo = mix(c.albedo, vec3(0.085, 0.07, 0.054) * (0.7 + 0.6 * vnoise2(w * 140.0)), hole * 0.72);
      float lip = smoothstep(0.016, 0.0, e) * (1.0 - hole) * smoothstep(-0.1, 0.9, lp.x * stretch / sz) * smoothstep(0.38, 0.68, vnoise2(w * 70.0));
      c.albedo *= 1.0 + 0.7 * lip;
      c.n = normalize(c.n - vec3(d.x, 0.0, d.y) * (hole * 0.4 / sz));
    }
    const vec3 ANCHOR[4] = vec3[4](vec3(-1.65, -1.05, 0.2), vec3(1.55, -1.3, -0.12), vec3(-2.15, 3.35, 0.45), vec3(2.75, 0.95, 0.05));
    for (int k = 0; k < 4; k++){
      vec2 d = w - ANCHOR[k].xy;
      if (dot(d, d) > 0.04) continue;
      float ca = cos(ANCHOR[k].z), sa = sin(ANCHOR[k].z);
      d = vec2(ca * d.x + sa * d.y, ca * d.y - sa * d.x);
      float e = max(abs(d.x), abs(d.y)) - 0.072;
      float pocket = smoothstep(0.003, -0.003, e), rim = smoothstep(0.014, 0.008, abs(e - 0.004));
      c.albedo = mix(c.albedo, vec3(0.04, 0.032, 0.024) * (0.6 + 0.8 * vnoise2(w * 60.0)), pocket);
      c.albedo = mix(c.albedo, mix(vec3(0.12, 0.11, 0.1), vec3(0.14, 0.07, 0.03), vnoise2(w * 35.0)), rim);
      vec2 rp = d - vec2(0.0, -0.008);
      float rr = length(rp), ring = smoothstep(0.004, -0.002, abs(rr - 0.038) - 0.008);
      ring = max(ring, smoothstep(0.003, -0.002, max(abs(d.x) - 0.012, abs(d.y - 0.038) - 0.016)));
      c.albedo = mix(c.albedo, mix(vec3(0.1, 0.085, 0.07), vec3(0.2, 0.11, 0.045), vnoise2(w * 80.0)), ring);
      c.albedo *= 1.0 - 0.45 * smoothstep(0.012, 0.0, abs(rr - 0.052)) * pocket * step(d.y, 0.0);
      c.n = normalize(c.n + vec3(rp.x, 0.0, rp.y) / max(rr, 1e-3) * (ring * (rr > 0.038 ? 0.8 : -0.8)));
      c.rough = mix(c.rough, 0.45, max(ring, rim));
    }
    vec2 fk = w - vec2(3.5, 2.6);
    float fr_ = length(fk), fth = atan(fk.y, fk.x), trk = min(abs(fr_ - 3.62), abs(fr_ - 4.66));
    float span = smoothstep(-2.55, -2.3, fth) * (1.0 - smoothstep(-0.95, -0.55, fth));
    if (span > 0.0 && trk < 0.14){
      float lug = step(0.45, fract(fth * fr_ * 11.0 + trk * 9.0));
      float mark = smoothstep(0.11, 0.075, trk + fray * 0.035) * span * smoothstep(0.3, 0.66, fbm2(w * 2.3 + 7.0, 4));
      c.albedo *= 1.0 - mark * (0.24 + 0.16 * lug);
      c.rough = mix(c.rough, 0.72, mark * 0.6);
    }
    float close = 1.0 - smoothstep(0.005, 0.014, max(length(gx), length(gy)));
    vec2 pc = floor(w / 0.075);
    float ph = hash12(pc + 71.0);
    if (close > 0.0 && ph > 0.84){
      vec2 cc = (pc + 0.25 + 0.5 * vec2(hash12(pc + 3.0), hash12(pc + 4.0))) * 0.075;
      float h8 = hash12(pc + 8.0), sz = 0.004 + 0.013 * h8 * h8;
      vec2 d = (w - cc) * vec2(1.0, 1.35);
      float stone = smoothstep(0.0025, -0.0025, length(d) - sz) * close;
      float shade = smoothstep(0.006, 0.0, length(d - vec2(0.006, 0.004)) - sz) * (1.0 - stone) * close;
      c.albedo *= 1.0 - 0.45 * shade;
      c.albedo = mix(c.albedo, mix(vec3(0.07, 0.055, 0.042), vec3(0.3, 0.245, 0.18), hash12(pc + 12.0)), stone);
      c.n = normalize(c.n + vec3(d.x, 0.0, d.y) * (stone * 0.8 / sz));
    }
    float fd = min(min(footD(w, vec3(-3.2, 0.55, -0.68), vec2(0.96, 0.27)), footD(w, vec3(3.45, -0.75, 0.62), vec2(0.96, 0.27))),
                   footD(w, vec3(-2.6, -3.5, -0.16), vec2(0.96, 0.27)));
    fd = min(fd, min(min(length(w - vec2(2.35, -3.05)), length(w - vec2(3.0, -2.95))), length(w - vec2(-4.15, -1.3))) - 0.31);
    fd = min(fd, min(footD(w, vec3(-4.7, -4.4, -0.82), vec2(0.66, 0.26)), footD(w, vec3(5.3, -6.1, 0.72), vec2(0.66, 0.26))));
    fd = min(fd, footD(w, vec3(5.8, -2.6, -0.55), vec2(0.62, 0.36)));
    if (fd < 0.3){
      float bank = smoothstep(0.17, -0.02, fd + (fbm2(w * 6.0 + 2.0, 4) - 0.5) * 0.3) * smoothstep(0.3, 0.6, fbm2(w * 1.6 + 3.0, 3));
      vec2 sc = floor(w / 0.035);
      float crumb = step(0.82, hash12(sc + 5.0)) * smoothstep(0.24, 0.0, fd) * (1.0 - smoothstep(0.004, 0.012, max(length(gx), length(gy))));
      vec3 grime = vec3(0.1, 0.068, 0.042) * (0.55 + 0.9 * vnoise2(w * 47.0));
      c.albedo = mix(c.albedo, grime, max(bank * 0.88, crumb * 0.8));
      c.albedo = mix(c.albedo, vec3(0.2, 0.16, 0.11), crumb * step(0.55, hash12(sc + 9.0)));
      c.rough = mix(c.rough, 0.95, bank);
    }
    s = fxBlend(s, c, gSlab);
  }

  float level = B.b + 0.035 * fray - 0.02 * s.height;
  float keep = smoothstep(1.0, 1.9, r + (vnoise2(w * 3.0) - 0.5) * 0.9) * max(max(gSlab, gRoad), rut * 0.9 * (1.0 - smoothstep(10.0, 15.0, r))) * step(0.9, ng.y);
  level += (vnoise2(w * 23.0) - 0.5) * 0.007 + ((vnoise2(w * 6.5 + 4.0) - 0.5) * 0.009 + (vnoise2(w * 13.0 + 2.0) - 0.5) * 0.005) * gSlab + 0.11 * rutW * smoothstep(0.36, 0.56, vnoise2(vec2(along * 0.22, side * 0.5)));
  float pd;
  float pud = puddleAt(w, max(length(gx), length(gy)), pd);
  float pdm = 0.0;
  if (pd < 2.4){
    pdm = smoothstep(1.42, 1.02, pd);
    gPuddle = pud;
    gDepth = smoothstep(1.0, 0.42, pd);
    gPud = gPuddle;
  }
  float mud = 0.0, mudRim = 0.0;
  if (w.y < -7.0 && r < 46.0){
    float hollow = fbm2(w * 0.19 + vec2(7.0, 31.0), 4) + 0.22 * (fbm2(w * 1.1, 3) - 0.5) + 0.05 * (vnoise2(w * 7.0) - 0.5);
    float open_ = (1.0 - gSlab) * (1.0 - gRoad) * smoothstep(-7.0, -8.5, w.y) * smoothstep(46.0, 32.0, r) * smoothstep(0.95, 0.985, ng.y);
    mud = smoothstep(0.656, 0.672, hollow) * open_;
    mudRim = smoothstep(0.6, 0.656, hollow) * open_;
    gPuddle = max(gPuddle, mud);
  }
  float soak = level + (vnoise2(w * 55.0) - 0.5) * 0.018 + (vnoise2(w * 17.0 + 9.0) - 0.5) * 0.014;
  gDamp = max(max(smoothstep(0.588, 0.644, soak) * keep, pdm), mudRim);
  gWet = max(smoothstep(0.636, 0.656, level) * keep, gPuddle);
  gFilm = smoothstep(0.643, 0.7, level);
  s.albedo *= mix(1.0, 0.66, gDamp) * mix(1.0, 0.58, gWet);
  s.albedo *= 1.0 - 0.1 * smoothstep(0.633, 0.64, level) * (1.0 - smoothstep(0.644, 0.651, level)) * keep;
  s.rough = mix(mix(s.rough, 0.34, gDamp), 0.14, gWet);
  s.n = normalize(mix(s.n, ng, max(0.6 * gDamp, 0.96 * gWet)));
  if (gWet > 0.0){
    s.n = normalize(mix(s.n, ng, gPuddle));
    vec2 q = w * 11.0;
    vec2 chop = (vec2(vnoise2(q + uTime * 0.8), vnoise2(q + 17.0 - uTime * 0.7)) - 0.5) * mix(0.016, 0.009, gPuddle);
    float jolt = uTau > 0.0 ? exp(-uTau * 3.0) : 0.0;
    if (jolt > 0.01) chop += (vec2(vnoise2(w * 7.0 + uTau * 11.0), vnoise2(w * 7.0 - uTau * 9.0 + 5.0)) - 0.5) * 0.045 * jolt;
    s.n = normalize(s.n + vec3(chop.x, 0.0, chop.y) * gWet);
    gPuddleN = s.n;
  }

  if (uTau > 0.004 && r < 7.4){
    float sn = fbm2(w * 4.0, 4);
    vec2 cs = r > 1e-3 ? w / r : vec2(1.0, 0.0);
    vec2 sw = (vec2(vnoise2(w * 1.6), vnoise2(w * 1.6 + 19.0)) - 0.5) * 2.2;
    float streak = fbm(vec3(cs * 5.5 + sw, r * 1.4), 4);
    float blotch = fbm2(w * 1.9 + 7.0, 4);
    float ray = fbm(vec3(cs * 9.0 + sw * 0.35, r * 0.55), 4) + 0.35 * (vnoise(vec3(cs * 27.0 + sw, r * 1.1)) - 0.5);
    float rays = smoothstep(0.51, 0.66, ray) * smoothstep(5.3, 1.6, r + (blotch - 0.5) * 2.2) * smoothstep(0.5, 1.2, r);
    rays *= 0.72 + 0.28 * smoothstep(0.3, 0.65, fbm2(w * 5.0 + 3.0, 4));
    gScorch = max(smoothstep(2.6, 0.85, r + (sn - 0.5) * 1.1 - (streak - 0.5) * 2.4 - (blotch - 0.5) * 1.6),
                  smoothstep(2.0, 1.15, r + (sn - 0.5) * 1.3)) * uScorch;
    vec2 wq = w + (vec2(fbm2(w * 1.4 + 2.0, 3), fbm2(w * 1.4 + 8.0, 3)) - 0.5) * 1.1;
    float tails = 0.0;
    for (int i = 0; i < 7; i++){
      vec4 T = TONGUES[i];
      vec2 d = vec2(cos(T.x), sin(T.x));
      float along = dot(wq, d), side = dot(wq, vec2(-d.y, d.x));
      if (along < 0.2) continue;
      float L = 1.5 + 1.75 * T.y;
      float wide = (T.z * 0.8 + 0.07 * along) * (0.5 + 1.1 * vnoise2(vec2(along * 2.6, float(i) * 7.0)));
      tails = max(tails, smoothstep(wide * 1.5, 0.0, abs(side)) * smoothstep(L, L * 0.35, along) * T.w);
    }
    tails *= smoothstep(0.28, 0.6, fbm2(w * 6.0 + 21.0, 4)) * 1.55;
    float spokes = 0.0;
    vec2 wr = mix(w, wq, 0.3);
    float sect = floor(atan(wr.y, wr.x) * (14.0 / TAU));
    for (int j = -1; j <= 1; j++){
      float k = mod(sect + float(j), 14.0);
      vec3 h = fract(sin(vec3(k * 12.9898 + 4.1, k * 78.233 + 1.7, k * 39.425 + 9.2)) * 43758.5453);
      if (h.z < 0.2) continue;
      float az = (k + 0.5 + (h.x - 0.5) * 0.95) * (TAU / 14.0);
      vec2 d = vec2(cos(az), sin(az));
      float along = dot(wr, d), side = dot(wr, vec2(-d.y, d.x));
      if (along < 0.7) continue;
      side += (vnoise2(vec2(along * 1.7, k * 3.7 + 0.5)) - 0.5) * 0.36 * smoothstep(0.8, 2.0, along) + (vnoise2(vec2(along * 5.5, k * 9.1)) - 0.5) * 0.09;
      float len = (2.0 + 4.6 * h.y * h.y) * (0.72 + 0.34 * max(abs(d.x), max(d.y, 0.0)));
      float wide = (0.05 + 0.15 * h.z * h.z) * (0.75 + 0.18 * along) * (0.3 + 1.45 * vnoise2(vec2(along * 2.6, k * 5.3)));
      float gap = smoothstep(0.24, 0.46, vnoise2(vec2(along * 3.1, k * 13.7)));
      spokes = max(spokes, smoothstep(wide, wide * 0.15, abs(side)) * smoothstep(len, len * 0.45, along) * smoothstep(0.7, 1.4, along) * (0.6 + 0.4 * h.x) * mix(0.3, 1.0, gap));
    }
    spokes *= saturate(smoothstep(0.2, 0.55, fbm2(w * 4.0 + 31.0, 3)) * 1.15);
    float spat = smoothstep(0.64, 0.74, fbm2(w * 7.5 + 4.0, 3)) * smoothstep(4.3, 1.6, r + (blotch - 0.5) * 2.4);
    float fling = smoothstep(0.66, 0.78, vnoise(vec3(cs * 17.0 + 1.5 * sn, r * 2.7 + 2.3 * blotch))) * smoothstep(0.4, 0.62, vnoise(vec3(cs * 2.6, 1.7)))
                * smoothstep(0.9, 1.5, r) * smoothstep(4.6, 2.2, r + (streak - 0.5) * 1.8);
    float soot = saturate(max(gScorch, max(max(tails, max(rays * 0.85, spokes * 0.92)), max(spat * 0.8, fling * 0.9)) * uScorch));
    float halo = smoothstep(3.3, 0.9, r - (streak - 0.5) * 2.6 - (blotch - 0.5) * 2.2) * uScorch;
    s.albedo *= (1.0 - 0.93 * soot) * (1.0 - 0.6 * halo);
    s.albedo *= 1.0 + 0.3 * (1.0 - saturate(soot * 1.6)) * smoothstep(0.5, 0.36, ray) * smoothstep(4.6, 2.0, r + (blotch - 0.5) * 1.6) * uScorch;
    gSoot = soot;
    s.ao *= 1.0 - 0.4 * soot;
    s.rough = mix(s.rough, 0.95, soot);
    gWet *= 1.0 - 0.45 * halo; gDamp *= 1.0 - 0.35 * halo;
    float stain = smoothstep(0.6, 0.65, fbm2(w * 2.3 + 9.0 + 1.5 * vec2(sn), 4)) * smoothstep(3.6, 1.1, r + (blotch - 0.5) * 2.0) * uScorch * (1.0 - gScorch);
    s.albedo = mix(s.albedo, s.albedo * vec3(0.34, 0.25, 0.18), stain);
    s.rough = mix(s.rough, 0.22, stain);
    vec3 wk = worley2(w * 23.0 + vec2(vnoise2(w * 31.0), vnoise2(w * 31.0 + 5.0)) * 1.3 + vec2(vnoise2(w * 7.0)) * 0.8);
    float chip = smoothstep(0.3, 0.2, wk.x + (vnoise2(w * 67.0) - 0.5) * 0.3) * step(0.945, wk.z) * smoothstep(3.4, 0.9, r + (streak - 0.5) * 2.0) * step(0.004, uTau);
    s.albedo = mix(s.albedo, s.albedo * (0.45 + 1.5 * fract(wk.z * 37.0)), chip);
    s.n = normalize(s.n + vec3(fract(wk.z * 31.0) - 0.5, 0.0, fract(wk.z * 57.0) - 0.5) * 0.7 * chip);
    gWet *= 1.0 - max(gScorch, soot); gDamp *= 1.0 - max(gScorch, soot);
    float dry = smoothstep(4.2, 1.8, r + (blotch - 0.5) * 2.0 + (streak - 0.5) * 0.9) * smoothstep(4.55, 3.5, r) * uScorch;
    gWet *= 1.0 - 0.8 * dry; gDamp *= 1.0 - 0.65 * dry;
    gPuddle *= 1.0 - 0.6 * smoothstep(3.8, 2.0, r + (blotch - 0.5) * 1.6) * uScorch * (1.0 - smoothstep(0.2, 0.7, gPud));
    float film = dry * smoothstep(0.36, 0.66, fbm2(w * 2.6 + 61.0, 4)) * (1.0 - soot);
    s.albedo = mix(s.albedo, vec3(0.15, 0.118, 0.085), film * 0.4);
    s.rough = mix(s.rough, 0.85, film * 0.65);
    float depth = -pit;
    float wall = smoothstep(0.012, 0.05, depth) * smoothstep(0.82, 0.96, 1.0 - abs(ng.y - 0.72));
    float inPit = smoothstep(0.01, 0.05, depth);
    if (inPit > 0.0){
      vec3 wc = worley2(w * 15.0 + (vec2(vnoise2(w * 9.0), vnoise2(w * 9.0 + 4.0)) - 0.5));
      float stone = smoothstep(0.5, 0.28, wc.x) * step(0.45, wc.z);
      vec3 rubbleC = mix(vec3(0.028, 0.022, 0.017), mix(vec3(0.06, 0.052, 0.043), vec3(0.16, 0.135, 0.105), fract(wc.z * 9.0)), stone) * (0.45 + 0.7 * vnoise2(w * 31.0));
      s.albedo = mix(s.albedo, rubbleC, inPit);
      s.albedo = mix(s.albedo, vec3(0.11, 0.095, 0.078) * (0.45 + 1.1 * vnoise2(w * 24.0)), wall * 0.7);
      s.n = normalize(mix(s.n, ng, inPit * 0.7) + (vec3(fract(wc.z * 13.0) - 0.5, 0.0, fract(wc.z * 29.0) - 0.5) * 1.5 * stone + vec3(vnoise2(w * 61.0) - 0.5, 0.0, vnoise2(w * 61.0 + 7.0) - 0.5) * 0.9) * inPit);
      s.ao *= 1.0 - 0.45 * smoothstep(0.08, 0.2, depth);
      s.rough = mix(s.rough, 0.9, inPit);
    }
    float lip = smoothstep(0.002, 0.012, depth) * smoothstep(0.05, 0.02, depth);
    s.albedo = mix(s.albedo, vec3(0.13, 0.115, 0.096) * (0.5 + vnoise2(w * 40.0)), lip * smoothstep(0.35, 0.6, vnoise2(w * 5.0 + 17.0)));
    float ash = smoothstep(0.55, 0.72, fbm2(w * 3.4 + 41.0, 5)) * smoothstep(2.0, 0.4, r + (blotch - 0.5) * 1.6) * uScorch;
    s.albedo = mix(s.albedo, vec3(0.13, 0.122, 0.11) * (0.55 + 0.9 * vnoise2(w * 47.0)), ash * 0.7 * (1.0 - 0.6 * inPit));
    float pr = r * (1.0 + (fbm2(w * 2.3 + 3.0, 3) - 0.5) * 0.9);
    float rub = smoothstep(1.25, 0.3, pr) * uScorch;
    vec2 slope = (vec2(vnoise2(w * 23.0), vnoise2(w * 23.0 + 9.0)) - 0.5) * 1.3 * rub;
    s.n = normalize(s.n + vec3(slope.x, 0.0, slope.y));
    gFiss = B.a * smoothstep(1.6, 0.4, r + (sn - 0.5) * 0.8) * smoothstep(0.4, 0.66, vnoise2(w * 5.0 + 3.0)) * uScorch;
    gBed = smoothstep(0.85, 0.1, pr + (sn - 0.5) * 0.6) * uScorch;
    vec2 cq = w + (vec2(vnoise2(w * 11.0), vnoise2(w * 11.0 + 31.0)) - 0.5) * 0.16;
    vec3 wc = worley2(cq * 21.0);
    float rc = mix(0.14, 0.56, wc.z * wc.z);
    gCoal = smoothstep(rc, rc * 0.45, wc.x + (vnoise2(cq * 57.0) - 0.5) * 0.34) * step(0.5, fract(wc.z * 7.31)) * gBed;
    gCoal = max(gCoal, 0.35 * smoothstep(0.62, 0.78, fbm2(cq * 7.0, 4)) * smoothstep(0.4, 0.7, vnoise2(cq * 49.0)) * gBed);
    gCoalT = vnoise2(cq * 4.5 + 3.0);
    s.albedo = mix(s.albedo, s.albedo * 0.55 + vec3(0.01) * vnoise2(cq * 27.0), gBed * (1.0 - ash));
  }
  if (uTau > 0.3 && r < 2.7){
    float rd = 9.0;
    ${RUNS.map((run) => run.slice(1).map((p, i) => `rd = min(rd, segDist(w, vec2(${run[i][0].toFixed(3)}, ${run[i][1].toFixed(3)}), vec2(${p[0].toFixed(3)}, ${p[1].toFixed(3)})));`).join('\n    ')).join('\n    ')}
    rd += (vnoise2(w * 9.0) - 0.5) * 0.09;
    float run_ = smoothstep(0.15, 0.04, rd) * smoothstep(0.3, 1.2, uTau);
    s.albedo *= 1.0 - 0.75 * run_;
    gPuddle *= 1.0 - run_; gWet *= 1.0 - run_; gDamp *= 1.0 - run_;
    float crumb = smoothstep(0.075, 0.02, rd) * smoothstep(0.55, 0.75, vnoise2(w * 23.0 + 5.0)) * smoothstep(0.3, 1.2, uTau);
    if (crumb > gCoal){ gCoal = 0.55 * crumb; gCoalT = vnoise2(w * 5.0 + 9.0); }
  }
  for (int k = 3; k < 12; k++){
    vec4 S = uFireSrc[k];
    if (S.w <= 0.0 || uTau < S.w - 0.1) continue;
    vec2 d = w - S.xz;
    if (dot(d, d) > 0.36) continue;
    float e = length(d) + (vnoise2(w * 9.0 + float(k)) - 0.5) * 0.24 + (vnoise2(w * 27.0) - 0.5) * 0.09;
    float m = smoothstep(0.36, 0.1, e) * smoothstep(-0.1, 0.5, uTau - S.w);
    s.albedo *= 1.0 - 0.8 * m;
    s.rough = mix(s.rough, 0.92, m);
    gSoot = max(gSoot, m);
    gWet *= 1.0 - m; gDamp *= 1.0 - m;
    float crumb = smoothstep(0.27, 0.06, e) * smoothstep(0.54, 0.74, vnoise2(w * 31.0 + float(k) * 7.0)) * smoothstep(-0.1, 0.5, uTau - S.w);
    if (crumb > gCoal){ gCoal = 0.6 * crumb; gCoalT = vnoise2(w * 8.0 + float(k)); }
  }
  return s;
}
`;

  const SPILL = `
uniform vec3 uSpillP[3], uSpillC[3], uSpillF;
vec3 shedSpill(vec3 p, vec3 n, vec3 albedo){
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 3; k++){
    vec3 d = p - uSpillP[k]; float d2 = dot(d, d);
    if (d2 > 90.0) continue;
    vec3 dn = d * inversesqrt(d2 + 1e-4);
    float out_ = smoothstep(-0.05, 0.45, dot(dn, uSpillF));
    sum += uSpillC[k] * out_ * saturate(dot(n, -dn) + 0.08) * 6.0 / (1.0 + 0.55 * d2);
  }
  return albedo * sum;
}
`;
  const GROUNDMOD = `
${SPILL}const vec2 CORDP[${CORD.length}] = vec2[${CORD.length}](${CORD.map(([x, z]) => `vec2(${x.toFixed(4)}, ${z.toFixed(4)})`).join(', ')});
void storeBox(vec3 ro, vec3 rd, vec3 c, vec3 h, float yaw, vec3 col, inout float best, inout vec3 hit){
  float cy = cos(yaw), sy = sin(yaw);
  vec3 o = ro - c; o = vec3(cy * o.x - sy * o.z, o.y, sy * o.x + cy * o.z);
  vec3 d = vec3(cy * rd.x - sy * rd.z, rd.y, sy * rd.x + cy * rd.z);
  vec3 inv = 1.0 / (d + vec3(equal(d, vec3(0.0))) * 1e-6);
  vec3 a = (-h - o) * inv, b = (h - o) * inv, mn = min(a, b), mx = max(a, b);
  float tn = max(max(mn.x, mn.y), mn.z), tf = min(min(mx.x, mx.y), mx.z);
  if (tf < max(tn, 0.0) || tn > best || tn < 0.0) return;
  best = tn;
  vec3 q = o + d * tn;
  float side = mn.x > max(mn.y, mn.z) ? 0.65 : mn.y > mn.z ? 1.1 : 1.0;
  float rib = 0.82 + 0.18 * step(0.0, sin((mn.x > mn.z ? q.z : q.x) * 22.0));
  vec3 kl = uFirePos - (ro + rd * tn);
  hit = col * side * rib * (uWAmbSky * 0.7 + uKey * 0.5 / (20.0 + dot(kl, kl)) + 0.012) * (0.7 + 0.3 * smoothstep(-h.y, h.y, q.y));
}
float traceStores(vec3 ro, vec3 rd, out vec3 col){
  float t = 60.0; col = vec3(0.0);
  storeBox(ro, rd, vec3(-15.5, 1.3, -21.0), vec3(3.03, 1.3, 1.22), 0.3, vec3(0.04, 0.13, 0.24), t, col);
  storeBox(ro, rd, vec3(-15.5, 3.77, -21.0), vec3(3.03, 1.3, 1.22), 0.3, vec3(0.3, 0.13, 0.035), t, col);
  storeBox(ro, rd, vec3(-23.0, 1.3, -34.0), vec3(3.03, 1.3, 1.22), -0.2, vec3(0.22, 0.04, 0.025), t, col);
  storeBox(ro, rd, vec3(15.0, 1.3, -24.0), vec3(3.03, 1.3, 1.22), -1.0, vec3(0.12, 0.13, 0.05), t, col);
  storeBox(ro, rd, vec3(11.2, 1.3, -12.6), vec3(3.03, 1.3, 1.22), -0.95, vec3(0.05, 0.14, 0.08), t, col);
  storeBox(ro, rd, vec3(-19.5, 1.3, 4.0), vec3(3.03, 1.3, 1.22), 1.48, vec3(0.16, 0.16, 0.16), t, col);
  storeBox(ro, rd, vec3(17.5, 1.3, 7.0), vec3(3.03, 1.3, 1.22), 1.66, vec3(0.22, 0.04, 0.025), t, col);
  storeBox(ro, rd, vec3(-12.5, 2.59, 15.0), vec3(3.03, 2.59, 1.22), -0.42, vec3(0.05, 0.11, 0.22), t, col);
  storeBox(ro, rd, vec3(8.5, 1.3, 18.0), vec3(3.03, 1.3, 1.22), 0.18, vec3(0.12, 0.13, 0.05), t, col);
  storeBox(ro, rd, vec3(6.5, 1.42, -22.5), vec3(2.05, 0.85, 0.85), 0.1, vec3(0.055, 0.17, 0.165), t, col);
  storeBox(ro, rd, vec3(-18.4, 1.75, -8.5), vec3(1.2, 1.75, 1.2), 0.4, vec3(0.2, 0.2, 0.2), t, col);
  storeBox(ro, rd, vec3(15.0, 0.62, -38.0), vec3(23.0, 0.24, 0.24), 1.21, vec3(0.2, 0.2, 0.2), t, col);
  for (int k = 0; k < 2; k++){
    vec2 m = k == 0 ? vec2(-11.6, -17.6) : vec2(19.0, -28.0);
    for (int side = -1; side <= 1; side += 2)
      storeBox(ro, rd, vec3(m.x + float(side) * 0.48, 4.5, m.y), vec3(0.08, 4.5, 0.08), 0.0, vec3(0.05, 0.05, 0.06), t, col);
    storeBox(ro, rd, vec3(m.x, 9.45, m.y), vec3(1.15, 0.16, 0.12), 0.0, vec3(0.05, 0.05, 0.06), t, col);
  }
  return t;
}

uniform float uMirror;
uniform vec4 uKeyLamp;
uniform vec3 uKeyPos;
uniform vec3 uLampP[${NFIRES}], uLampC[${NFIRES}];
#include <noisetex>
uniform vec4 uGrow;
uniform float uYoung, uRoll;
float mirrorBillow(vec3 p){
  vec3 e = (p / max(uViewS, vec3(0.5)) - uGrow.xyz) / uGrow.w;
  if (uYoung > 0.001){
    float rho = length(e.xz);
    vec2 d = vec2(rho - 0.62, e.y - 0.05);
    float a = uRoll * exp(-dot(d, d) * 1.3), ca = cos(a), sa = sin(a);
    d = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y);
    e.xz += e.xz / max(rho, 0.2) * (max(0.62 + d.x, 0.0) - rho) * smoothstep(0.0, 0.35, rho);
    e.y = 0.05 + d.y;
  }
  vec4 A = textureLod(uNoise, uYoung > 0.5 ? e * (0.58 * 0.95) : p * 0.62 - vec3(0.0, uTau * 0.5, 0.0), 1.5);
  return mix(0.5, linstep(0.62, 0.86, A.r) * 0.62 + linstep(0.3, 0.68, A.g) * 0.38, 0.6);
}
vec4 fireMirror(vec3 ro, vec3 rd, float tmax, int steps, vec3 ambient){
  vec2 h = boxHit(ro, rd, uDomMin, uDomMin + uDomSize);
  float t0 = max(h.x, 0.0), t1 = min(h.y, tmax);
  if (t1 <= t0) return vec4(0.0, 0.0, 0.0, 1.0);
  float ds = (t1 - t0) / float(steps), T = 1.0;
  vec3 col = vec3(0.0);
  float j = uFxStrata.z > 1.5 ? (uFxStrata.y + 0.5) / uFxStrata.z : 0.5;
  for (int i = 0; i < 32; i++){
    if (i >= steps || T < 0.02) break;
    vec3 p = ro + rd * (t0 + (float(i) + j) * ds);
    vec4 gas = gridSample(uScal, (p - uDomMin) / uDomSize * vec3(uN));
    if (gas.z < 0.02 && gas.x < 0.15 && gas.w < 0.01) continue;
    float sig; vec3 alb, em; fxMedium(gas, p, 0.5, sig, alb, em);
    float fade = fxDomainFade((p - uDomMin) / uDomSize, uFxEdgeFade, uFxEdgeBottom, 0.5);
    float h = mirrorBillow(p);
    sig *= fade * (0.45 + 1.2 * h); em *= fade * (0.14 + 1.9 * smoothstep(0.22, 0.82, h));
    float se = max(sig, 1e-4), tr = exp(-se * ds);
    col += T * (alb * sig * ambient + em) * (1.0 - tr) / se;
    T *= tr;
  }
  return vec4(col, T);
}
void fxGroundMod(inout Surface s, vec3 p, vec3 ng, inout vec3 emission){
  float r = length(p.xz);
  vec3 v = normalize(uCamPos - p), ps = p + vec3(0.0, 0.015, 0.0);
  if (p.z < -55.0) emission += shedSpill(p, s.n, s.albedo);
  float ao = contactAO(p);
  if (gPuddle > 0.0){ gWet = max(gWet, gPuddle); gDamp = max(gDamp, gPuddle); s.rough = mix(s.rough, 0.1, gPuddle); s.n = normalize(mix(s.n, gPuddleN, gPuddle)); }
  s.rough = mix(s.rough, max(s.rough, 0.46), max(gWet, gDamp) * (1.0 - smoothstep(0.05, 0.5, gPuddle)));
  float cd = 1e3;
  vec2 cn = vec2(0.0, 1.0);
  if (uTau <= 0.004 && p.x > 0.2 && p.x < 5.6 && p.z > 0.25 && p.z < 3.9)
    for (int k = 0; k < ${CORD.length - 1}; k++){
      float d = segDist(p.xz, CORDP[k], CORDP[k + 1]);
      if (d < cd){ cd = d; cn = normalize(CORDP[k + 1] - CORDP[k]).yx * vec2(-1.0, 1.0); }
    }
  vec2 gpx = dFdx(p.xz), gpy = dFdy(p.xz);
  float wpx = 0.016 / max(length(gpx), 1e-4);
  float cord = cd < 0.2 ? saturate(0.5 * wpx + 0.5 - cd / max(length(vec2(dot(gpx, cn), dot(gpy, cn))), 1e-5)) * min(wpx, 1.0) : 0.0;
  if (cd < 0.2) ao *= 1.0 - 0.5 * smoothstep(0.03, 0.007, cd);
  s.albedo *= mix(0.35, 1.0, ao);
  s.ao *= ao;
  if (cord > 0.001){
    s.albedo = mix(s.albedo, vec3(0.05, 0.034, 0.022) * (0.86 + 0.28 * vnoise2(p.xz * 3.0)), cord);
    s.rough = mix(s.rough, 0.6, cord);
    s.n = normalize(mix(s.n, vec3(0.0, 1.0, 0.0), cord));
    gWet *= 1.0 - cord; gDamp *= 1.0 - cord; gPuddle *= 1.0 - cord;
  }
  if (uTau <= 0.004 && r < 1.5){
    float fs = smoothstep(0.64, 0.42, length((p.xz - vec2(0.14, 0.12)) * vec2(0.82, 1.15)) + (fbm2(p.xz * 3.1 + 4.0, 4) - 0.5) * 0.62);
    fs = max(fs, smoothstep(0.075, 0.03, length(p.xz - vec2(0.72, 0.52)) + (vnoise2(p.xz * 19.0) - 0.5) * 0.06));
    s.albedo *= mix(vec3(1.0), vec3(0.5, 0.43, 0.35), fs);
    s.rough = mix(s.rough, 0.16, 0.85 * fs);
  }
  float fireVis = 1.0;
  if (uKeyLamp.w > 0.0 && r < 9.0){
    vec3 l = uKeyPos - ps; float d = length(l);
    fireVis = propShadow(ps, l / d, max(d - 1.0, 0.0), 9.0);
  }
  if (uTau > 0.6 && uTau < 4.0 && r < 8.0){
    vec2 q = p.xz - uFirePos.xz + (vec2(vnoise2(p.xz * 0.9 + 3.0), vnoise2(p.xz * 0.9 + 17.0)) - 0.5) * 1.8;
    s.ao *= 1.0 - 0.22 * exp(-dot(q, q) / 7.5) * smoothstep(0.6, 1.2, uTau) * (1.0 - smoothstep(2.4, 3.4, uTau));
  }
  float lensWet = max(gWet, max(0.5 * gDamp, 0.16 * max(gSlab, gRoad))) * (1.0 - max(gScorch, gSoot));
  vec3 lr = reflect(-v, normalize(vec3((s.n.x - ng.x) * 0.5, 1.0, (s.n.z - ng.z) * 0.5)));
  vec3 across = normalize(cross(lr, vec3(0.0, 1.0, 0.0)) + vec3(1e-5, 0.0, 0.0)), down = cross(across, lr);
  for (int k = 0; k < 3; k++){
    vec3 l; vec3 sl = floodLight(k, ps, l);
    float pool = max(sl.r, sl.b);
    float shade = k < 2 && r < 8.5 && (pool > 0.012 || dot(l, lr) > 0.95) ? propShadow(ps, l, 5.0, 20.0) : 1.0;
    if (pool > 0.003) emission += s.albedo / PI * saturate(dot(s.n, l)) * sl * shade * ao;
    if (dot(l, lr) > 0.95){
      vec2 off = vec2(dot(l, across), dot(l, down)) / mix(vec2(0.012, 0.055), vec2(0.0045, 0.009), gPuddle);
      float rag = vnoise2(p.xz * vec2(9.0, 34.0) + float(k) * 3.0), spark = vnoise2(p.xz * vec2(41.0, 67.0) + float(k) * 11.0);
      off.x += (rag - 0.5) * 2.2 * (1.0 - gPuddle);
      float g = exp(-0.5 * dot(off, off)) * mix(0.25 + 1.3 * rag + 2.2 * smoothstep(0.62, 0.9, spark), 1.0, gPuddle);
      vec3 tint = FLOODCOL[k] / max(FLOODCOL[k].r, max(FLOODCOL[k].g, FLOODCOL[k].b));
      g *= 0.4 + 1.2 * smoothstep(0.25, 0.75, vnoise2(vec2(dot(p.xz, down.xz) * 26.0 + float(k) * 5.0, dot(p.xz, across.xz) * 7.0 + uTime * 0.7)));
      vec3 smear = tint * vec3(1.0, 0.9, 0.78) * g * lensWet * mix(0.55, 1.05, gPuddle) * shade;
      emission += smear / (1.0 + 1.1 * maxc(smear));
    }
  }
  vec3 nCalm = s.n;
  float shaken = uTau > 0.0 ? smoothstep(7.5, 2.5, r) * gWet : 0.0;
  if (shaken > 0.0){
    vec2 w = p.xz;
    vec2 chop = (vec2(vnoise2(w * 13.0 + uTime * 2.1), vnoise2(w * 13.0 - uTime * 1.8 + 9.0)) - 0.5) * 0.028
              + (vec2(vnoise2(w * 5.3 + 3.0 + uTime * 0.6), vnoise2(w * 5.3 + 21.0 - uTime * 0.5)) - 0.5) * 0.045;
    s.n = normalize(s.n + vec3(chop.x, 0.0, chop.y) * shaken);
    s.rough = mix(s.rough, max(s.rough, 0.22), shaken);
  }
  float ndv = max(dot(s.n, v), 0.0);
  float fres = 0.022 + 0.978 * pow(1.0 - ndv, 5.0);
  float shallow = gPuddle > 0.01 ? 0.5 + 0.5 * gDepth
                : mix(0.3, 0.92, gFilm) * (1.0 - (0.8 - 0.32 * gFilm) * smoothstep(0.42, 0.7, vnoise2(p.xz * 10.0) * 0.62 + vnoise2(p.xz * 27.0) * 0.38))
                  * (0.58 + 0.68 * smoothstep(0.25, 0.75, vnoise2(p.xz * 2.3 + 11.0)));
  float mirror = max(gWet * shallow, max(gDamp * 0.32, 0.06 * max(gSlab, gRoad) * (1.0 - gScorch)));
  vec3 fireImg = vec3(0.0);
  if (mirror > 0.02){
    vec3 rr = reflect(-v, s.n); rr.y = max(rr.y, 0.004); rr = normalize(rr);
    vec3 refl = fxSky(rr) * mix(0.55, 0.82, smoothstep(0.1, 0.3, rr.y));
    if (gWet > 0.05){
      float ridge = 0.085 + 0.09 * vnoise2(vec2(atan(rr.z, rr.x) * 5.0, 1.0)) + 0.025 * vnoise2(vec2(atan(rr.z, rr.x) * 23.0, 4.0));
      float az = atan(rr.x, -rr.z);
      vec2 cs = vec2(az * 4.0 + rr.y * 7.0 + 3.0, rr.y * 30.0 - az * 2.6);
      float bank = vnoise2(cs) * 0.62 + vnoise2(cs * vec2(2.7, 2.3) + 7.0) * 0.38;
      refl = mix(vec3(dot(refl, vec3(0.2126, 0.7152, 0.0722))), refl, mix(0.6, 0.92, smoothstep(0.1, 0.6, gPud)))
           * mix(vec3(0.62, 0.62, 0.76), mix(vec3(1.14, 1.08, 1.1), vec3(1.26, 1.14, 1.08), smoothstep(0.1, 0.6, gPud)), smoothstep(0.44, 0.62, bank));
      refl = mix(vec3(0.028, 0.017, 0.02), refl, smoothstep(ridge - 0.006, ridge + 0.006, rr.y));
      vec2 acr = normalize(uCamPos.xz - p.xz);
      float fp = max(length(vec2(dot(gpx, acr), dot(gpy, acr))), 1e-4);
      float streak = 0.5 + (vnoise2(vec2(dot(p.xz, vec2(-acr.y, acr.x)) * 4.0, dot(p.xz, acr) * 15.0)) - 0.5) * smoothstep(0.4, 0.16, 15.0 * fp);
      refl *= mix(0.3 + 0.95 * streak, 1.0, smoothstep(0.1, 0.6, gPud));
    }
    vec3 rp = reflect(-v, normalize(mix(nCalm, s.n, 0.3)));
    if (uFxStrata.z > 1.5) rp.y += ((uFxStrata.y + 0.5) / uFxStrata.z - 0.5) * 0.06;
    rp.x += (vnoise2(vec2(p.x * 4.0, p.z * 2.6 + uTime * 0.25)) - 0.5) * 0.05 + (vnoise2(vec2(p.x * 11.0, p.z * 7.0 - uTime * 0.4)) - 0.5) * 0.025;
    rp.y = max(rp.y, 0.004); rp = normalize(rp);
    float th; int rid = gWet > 0.12 && r < 12.0 ? traceProps(ps, rp, 24.0, th) : -1;
    if (rid >= 0){
      vec3 pc = reflProp(ps + rp * th, rp, rid);
      float pl = dot(pc, vec3(0.2126, 0.7152, 0.0722));
      refl = mix(refl, uTau <= 0.001 ? pc * 0.85 : mix(vec3(pl), pc, 0.62) / (1.0 + 0.8 * pl) * 0.4, smoothstep(0.12, 0.55, gWet));
    } else if (gWet > 0.05){
      vec3 sc;
      if (traceStores(ps, rr, sc) < 59.0) refl = sc;
    }
    vec2 across = normalize(uCamPos.xz - p.xz);
    float al = dot(p.xz, across), ax = dot(p.xz, vec2(-across.y, across.x));
    float fpx = max(length(vec2(dot(gpx, across), dot(gpy, across))), 1e-4);
    float ripple = 0.5 + (vnoise2(vec2(ax * 2.1, al * 4.4 + uTime * 0.7)) - 0.5) * smoothstep(0.4, 0.16, 4.4 * fpx)
                 + (vnoise2(vec2(ax * 4.7 + 7.0, al * 9.5 - uTime * 0.9)) - 0.5) * 0.55 * smoothstep(0.4, 0.16, 9.5 * fpx);
    vec3 rf = normalize(rr + vec3((ripple - 0.5) * 0.018, (ripple - 0.5) * 0.05, 0.0));
    if (uFxStrata.z > 1.5) rf.y += ((uFxStrata.y + 0.5) / uFxStrata.z - 0.5) * 0.075;
    rf.y = max(rf.y, 0.004);
    vec4 vv = r < 11.0 ? fireMirror(ps, rf, rid >= 0 ? th : 20.0, gWet > 0.3 ? (uTau < 1.5 ? 32 : 22) : 10, vec3(0.004)) : vec4(0.0, 0.0, 0.0, 1.0);
    float k = mirror * min(fres * 1.25 + 0.022, 1.0) * mix(0.5, 1.0, ao);
    s.albedo *= (1.0 - 0.6 * k) * (1.0 - 0.3 * gWet);
    emission += refl * vv.a * (k + 0.5 * gPuddle * (1.0 - gPuddle) * mirror);
    float pool = smoothstep(0.4, 0.95, gPuddle);
    float early = uTau > 0.004 ? exp(-max(uTau - 0.02, 0.0) * 9.0) : 0.0;
    float blaze = pool * (1.0 - smoothstep(0.5, 1.5, uTau)) * step(0.004, uTau);
    vec3 img = vv.rgb * mix(0.45, 1.05, pool) * mix(vec3(1.0, 0.76, 0.52), vec3(1.0, 0.86, 0.66), early) * (1.0 + 0.5 * early);
    float fk = uTau > 0.004 ? exp(-max(uTau - 0.017, 0.0) * 85.0) : 0.0;
    if (fk > 0.02){
      vec3 o = vec3(0.0, 0.45, 0.0) - ps, off = o - rf * max(dot(o, rf), 0.0);
      float R = 0.26 + 0.34 * (1.0 - exp(-uTau / 0.025));
      img += vec3(1.0, 0.82, 0.55) * 1.7 * fk * smoothstep(R * 1.4, R * 0.2, length(off * vec3(0.84, 1.3, 0.84)));
    }
    img /= 1.0 + max(img.r, max(img.g, img.b)) * mix(0.9, 0.34, pool);
    img *= 0.45 + 1.1 * smoothstep(0.22, 0.78, ripple);
    float wetK = max(gWet * shallow, gDamp * 0.14);
    vec3 seen = img * wetK * min(fres * 1.6, 1.0) * 0.7 * mix(mix(1.0, 2.4, max(gPuddle, smoothstep(0.5, 0.9, gWet))), 3.3, pool);
    seen *= 1.0 + 0.5 * blaze;
    fireImg += seen / (1.0 + mix(1.25, 0.45, max(early, blaze)) * max(seen.r, max(seen.g, seen.b)))
             * (1.0 - 0.96 * smoothstep(0.0, 0.5, max(gPuddle, gWet)) * uMirror * gSlab);
  }
  if (uTau > 0.3 && r < 9.0){
    vec3 glow = smallFiresDiffuse(ps, s.n, s.albedo);
    vec3 gl = smallFires(ps, s.n, v, vec3(0.0), max(s.rough, 0.35), vec3(0.04));
    vec2 tc = normalize(uCamPos.xz - p.xz);
    float br = vnoise2(vec2(dot(p.xz, vec2(-tc.y, tc.x)) * 9.0, dot(p.xz, tc) * 3.5 + uTime * 0.6)) * 0.75 + vnoise2(p.xz * 13.0) * 0.25;
    gl *= mix(1.0, 0.1 + 1.25 * smoothstep(0.36, 0.72, br), smoothstep(0.1, 0.5, max(gWet, gDamp)));
    vec3 glint = gl * (1.0 - 0.9 * gSoot) * 0.3 * vec3(1.0, 0.82, 0.62);
    glint /= 1.0 + 1.3 * max(glint.r, max(glint.g, glint.b));
    emission += glow * (1.0 - 0.6 * gSoot) * 5.0 * mix(1.0, s.ao, 0.5);
    fireImg += glint * mix(1.0, s.ao, 0.5);
    float wetI = max(gWet * shallow, 0.3 * gDamp) * (1.0 - 0.85 * gSoot);
    if (wetI > 0.02){
      vec3 rm = reflect(-v, normalize(vec3((s.n.x - ng.x) * 0.5, 1.0, (s.n.z - ng.z) * 0.5)));
      vec3 ax = normalize(cross(rm, vec3(0.0, 1.0, 0.0)) + vec3(1e-5, 0.0, 0.0)), dn = cross(ax, rm);
      float broken = 0.16 + 1.35 * smoothstep(0.34, 0.72, br), f = min(fres * 1.9 + 0.06, 0.65);
      vec3 sum = vec3(0.0);
      for (int i = 0; i < ${NFIRES}; i++){
        float w = uFires[i].w;
        if (w <= 0.004) continue;
        vec3 l = uFires[i].xyz - vec3(0.0, 0.08, 0.0) - ps; float d = length(l); l /= d;
        if (dot(l, rm) < 0.72) continue;
        vec2 off = vec2(dot(l, ax) + (br - 0.5) * 0.012, dot(l, dn)) / vec2(0.07 / d + 0.008, 0.62 / d + 0.055);
        sum += vec3(1.0, 0.36, 0.065) * (0.5 + 1.25 * min(w, 1.0)) * exp(-0.5 * dot(off, off));
      }
      sum *= broken * f * wetI;
      fireImg += sum / (1.0 + 1.3 * max(sum.r, max(sum.g, sum.b)));
    }
  }
  float hot = max(fireImg.r, max(fireImg.g, fireImg.b)), knee = mix(0.5, 1.6, uTau > 0.004 ? exp(-max(uTau - 0.02, 0.0) * 9.0) : 0.0);
  knee += 0.9 * smoothstep(0.4, 0.95, gPuddle) * (1.0 - smoothstep(0.5, 1.5, uTau)) * step(0.004, uTau);
  if (hot > knee) fireImg *= (knee + (hot - knee) / (1.0 + 3.0 * (hot - knee))) / hot;
  emission += fireImg;
  if (gCoal + gFiss > 0.0){
    float flick = 0.6 + 0.8 * vnoise2(p.xz * 8.0 + vec2(uTime * 1.9, -uTime * 1.4));
    emission += (blackbodyColor(1020.0 + 750.0 * gCoalT * flick) * gCoal * (0.3 + 3.2 * gCoalT * gCoalT * gCoalT * gCoalT) + blackbodyColor(1300.0) * gFiss * 0.6) * uEmbers * flick;
  }
  if (uKeyLamp.w > 0.0){
    float R = uKeyLamp.w;
    vec3 L = uKeyPos - p; float d2 = dot(L, L) + R * R + 1e-4;
    float wide = sqrt(saturate(s.rough * s.rough + R / (2.0 * sqrt(d2))));
    vec3 l = normalize(L), Ei = uKeyLamp.rgb / d2 * mix(1.0, s.ao, 0.5) * fxPointShadow(0, p, s.n);
    vec3 spec = shadeGGX(s.n, v, l, vec3(0.0), wide, vec3(0.04)) * Ei;
    emission -= spec * mix(0.85, 1.0, smoothstep(0.15, 0.6, max(gWet, gDamp)));
    if (fireVis < 0.999)
      emission -= (shadeGGX(s.n, v, l, s.albedo * (1.0 - s.metal), wide, mix(vec3(0.04), s.albedo, s.metal)) * Ei - spec) * (1.0 - fireVis);
  }
  for (int i = 0; i < ${NFIRES}; i++){
    if (uLampC[i].r <= 0.0) continue;
    vec3 L = uLampP[i] - p; float d2 = dot(L, L) + 0.38 * 0.38 + 1e-4;
    float wide = sqrt(saturate(s.rough * s.rough + 0.38 / (2.0 * sqrt(d2))));
    emission -= shadeGGX(s.n, v, normalize(L), vec3(0.0), wide, vec3(0.04)) * uLampC[i] / d2 * mix(1.0, s.ao, 0.5)
              * mix(0.6, 1.0, smoothstep(0.15, 0.6, max(gWet, gDamp)));
  }
  if (uFlashL.r > 0.02){
    vec3 L = vec3(0.0, 0.75, 0.0) - p; float d2 = dot(L, L) + 2.65 * 2.65 + 1e-4;
    float wide = sqrt(saturate(s.rough * s.rough + 2.65 / (2.0 * sqrt(d2))));
    emission -= shadeGGX(s.n, v, normalize(L), vec3(0.0), wide, vec3(0.04)) * uFlashL / d2 * mix(1.0, s.ao, 0.5) * mix(0.6, 1.0, smoothstep(0.15, 0.6, max(gWet, gDamp)));
  }
  float wetL = smoothstep(0.15, 0.6, max(gWet, gDamp));
  float sheenOff = max(wetL, 0.85 * gSoot);
  if (fireVis < 0.999 && uLightGain > 0.0)
    emission -= (volumeLights(p, s.n, v, s.albedo, s.rough, vec3(0.04)) - volumeLights(p, s.n, v, vec3(0.0), s.rough, vec3(0.04))) * mix(1.0, s.ao, 0.5) * (1.0 - fireVis) * 0.88;
  if (sheenOff > 0.0 && uLightGain > 0.0) emission -= volumeLights(p, s.n, v, vec3(0.0), s.rough, vec3(0.04)) * mix(1.0, s.ao, 0.5) * sheenOff;
}
float fxGroundShadow(vec3 p){
  float s = smokeShadow(p);
  if (length(p.xz) < 12.0) s *= propShadow(p + vec3(0.0, 0.01, 0.0), uWSunDir, 7.0, 14.0);
  return s;
}
`;

  const HEIGHT = `
float bermAt(vec2 p, vec2 a, vec2 b, float h, float w){
  vec2 pa = p - a, ba = b - a; float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  float d = length(pa - ba * t) + 0.8 * tfbm(p * 0.13, 2);
  float crest = 0.82 + 0.8 * tfbm(vec2(t * length(ba) * 0.12, h * 3.1), 3);
  return h * crest * (0.3 + 0.7 * smoothstep(0.0, 0.14, t) * smoothstep(1.0, 0.86, t)) * smoothstep(w, w * 0.1, d);
}
float fxHeight(vec2 p){
  float far = smoothstep(13.0, 22.0, length((p - vec2(0.0, -1.0)) * vec2(1.0, 0.95)) + 2.5 * tfbm(p * 0.09, 3));
  float ring = tstage(p, 90.0, 220.0);
  float swell = (0.22 + 0.55 * smoothstep(30.0, 75.0, length(p))) * tfbm(p * 0.12, 4) + 0.06 * tfbm(p * 0.8, 3);
  float berms = max(bermAt(p, vec2(-52.0, -88.0), vec2(-19.0, -106.0), 4.2, 11.0), bermAt(p, vec2(9.0, -140.0), vec2(62.0, -123.0), 3.8, 11.0));
  berms = max(berms, max(bermAt(p, vec2(-41.0, -44.0), vec2(-32.0, -61.0), 1.4, 9.5), bermAt(p, vec2(24.0, -50.0), vec2(40.0, -45.0), 1.8, 5.5)));
  float hills = 1.5 + 9.0 * max(0.2 + terode(p * 0.017 + 4.0, 7), 0.0) + 4.0 * tridge(p * 0.028 + 7.0, 5);
  return far * (swell + berms) + ring * hills * smoothstep(0.0, 0.7, ring);
}`;

  const SPARK_UPDATE = `
uniform vec3 uBlast;
uniform float uT0;
${SHARED}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  float tau = t - uT0;
  if (life <= 0.0){
    if (tau < -1e-4) return;
    vec4 h = rnd4(id, 1), g = rnd4(id, 2);
    bool late = h.x >= 0.86, burst = h.x < 0.2;
    float when = burst ? h.x / 0.2 * 0.03 : (late ? 0.9 + 5.5 * (h.x - 0.86) / 0.14 : 0.04 + 0.66 * sq((h.x - 0.2) / 0.66));
    if (tau >= when && tau < when + dt * 1.5){
      bool inJet = burst && h.w < 0.85;
      vec3 d;
      float sp;
      if (burst){
        if (inJet){
          int jet = min(int(floor(g.w * g.w * 13.0)), 12);
          d = normalize(JETS[jet] + sphereDir(h.yz) * 0.2 * (0.2 + 1.6 * g.y * g.y));
          sp = (6.0 + 15.0 * pow(g.x, 2.2)) * 1.2;
        } else {
          d = sphereDir(h.yz); d.y = abs(d.y) * 1.4 + 0.15; d = normalize(d);
          sp = 2.0 + 10.0 * g.x * g.x;
        }
        pos = uBlast + d * (0.1 + 0.3 * g.y);
        vel = d * sp;
        life = 0.3 + 1.8 * g.z * g.z * g.z;
      } else if (late){
        vec3 c = CRATER[int(floor(g.w * 3.0))];
        d = normalize(vec3((h.y - 0.5) * 2.4, 0.55 + 0.8 * g.y, (h.z - 0.5) * 2.4));
        pos = vec3(c.x + (g.y - 0.5) * 0.3, 0.06, c.y + (h.y - 0.5) * 0.3);
        vel = d * (0.6 + 2.8 * g.x * g.x);
        life = 0.4 + 1.8 * g.z * g.z;
      } else {
        vec3 n = sphereDir(h.yz);
        float R = 0.4 + 1.1 * (1.0 - exp(-when * 2.6));
        pos = vec3(0.0, 0.42 + 0.36 * when, 0.0) + n * R * (0.65 + 0.45 * g.y);
        pos.y = max(pos.y, 0.05 + 0.2 * g.y);
        vec3 tang = normalize(cross(n, sphereDir(rnd4(id, 5).xy) + 1e-3));
        vel = n * (0.4 + 2.4 * g.x * g.x) + tang * (0.5 + 1.8 * g.w) + vec3(0.0, 0.7 + 1.5 * g.z, 0.0);
        life = 0.35 + 1.7 * g.z * g.z;
      }
      age = 0.0;
      data = vec4(rnd4(id, 3).x, rnd4(id, 3).y, late ? 1.0 : 0.0, inJet ? 1.0 : 0.0);
    }
    return;
  }
  if (age >= life) return;
  vec3 wind = fluidVel(pos);
  vel += (wind - vel) * (inFluid(pos) ? mix(1.8, 0.7, data.z) : 0.2) * dt;
  vel *= exp(-(1.0 + 3.4 * (1.0 - data.x)) * dt);
  vel.y -= 9.81 * dt;
  vel += curlT(pos * 0.8 + data.y * 3.0) * (0.6 + 1.2 * (1.0 - data.x)) * dt;
  vel += curlT(pos * 2.1 + data.x * 19.0) * 2.4 * fract(data.y * 5.7) * dt;
  if (data.z > 0.5) vel += curlT(pos * 2.6 + data.y * 11.0 + vec3(0.0, -t * 0.7, 0.0)) * 4.0 * dt;
  pos += vel * dt;
  if (pos.y < 0.01 && vel.y < 0.0){
    pos.y = 0.01;
    vel.y *= -0.34;
    vel.xz *= 0.55;
    age += 0.12 * life;
  }
  if (pos.y < 0.03 && dot(vel, vel) < 0.6) age += dt * 3.0;
}`;

  const SPARK_LOOK = `
uniform vec3 uBlast;
uniform float uT0;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float tau = t - uT0;
  float u = age / life;
  float K = mix(2400.0, 1150.0, pow(u, 0.6));
  float flick = 0.62 + 0.38 * sin(age * (25.0 + 70.0 * data.x) + data.y * 40.0) * (0.6 + 0.4 * sin(age * 13.0 + data.x * 29.0));
  float bright = 0.1 + 4.2 * data.y * data.y * data.y * data.y;
  color = blackbodyColor(K) * mix(3.6, 0.7, pow(u, 0.5)) * bright * flick * (1.0 - smoothstep(0.65, 1.0, u)) * smoothstep(0.0, 0.012, age);
  size = mix(0.0022, 0.0095, data.x * data.x * data.x) * (1.0 - 0.45 * u);
  stretch = data.z > 0.5 ? 0.45 + 0.9 * data.x : mix(0.18, 1.3, sq(fract(data.y * 7.31 + data.x * 3.7)));
  float most = 0.07 + 0.26 * sq(fract(data.x * 5.13 + data.y * 2.9));
  stretch = min(stretch, most * 50.0 / max(length(vel), 1e-3));
}`;

  const GRIT_UPDATE = `
uniform float uT0;
${SHARED}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  float tau = t - uT0;
  if (life <= 0.0){
    if (tau < -1e-4) return;
    vec4 h = rnd4(id, 11), g = rnd4(id, 12);
    float when = 0.008 + 0.14 * h.x * h.x;
    if (tau >= when && tau < when + dt * 1.5){
      vec3 d;
      float sp = 3.0 + 10.0 * g.x * g.x, spray = 0.0;
      if (h.y < 0.48){
        int j = min(int(floor(g.w * 13.0)), 12);
        d = normalize(JETS[j] + sphereDir(h.zw) * 0.32);
        d.y = abs(d.y) + 0.08;
      } else if (h.y < 0.64){
        d = sphereDir(h.zw); d.y = abs(d.y) * 1.6 + 0.25;
      } else {
        float a = 6.2832 * h.z;
        d = vec3(cos(a), 0.06 + 0.5 * h.w * h.w, sin(a));
        sp = (4.0 + 8.0 * g.x) * (0.7 + 0.6 * step(0.45, fract(floor(a * 2.2) * 0.618)));
        spray = 1.0;
      }
      d = normalize(d);
      pos = vec3(0.0, 0.1, 0.0) + d * (0.2 + 0.45 * g.y);
      vel = d * sp;
      age = 0.0; life = 1.4 + 2.4 * g.z;
      data = vec4(rnd4(id, 13).xyz, spray);
    }
    return;
  }
  if (age >= life) return;
  vel *= exp(-(0.5 + 1.8 * (1.0 - data.x)) * dt);
  vel.y -= 9.81 * dt;
  if (pos.y > 2.5 && data.z < 0.62) age += dt * 5.0;
  if (inFluid(pos)) vel += (fluidVel(pos) - vel) * 0.45 * dt;
  pos += vel * dt;
  if (pos.y < 0.012 && vel.y < 0.0){ pos.y = 0.012; vel *= vec3(0.45, -0.22, 0.45); }
  if (pos.y < 0.02 && dot(vel, vel) < 0.25){ vel = vec3(0.0); life = 1e7; }
}`;

  const GRIT_LOOK = `
uniform vec3 uFirePos, uKey, uFlashL;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  vec3 toF = uFirePos - pos; float d2 = dot(toF, toF);
  float back = saturate(dot(normalize(pos - uCamPos), toF * inversesqrt(d2 + 1e-4)) * 1.5);
  vec3 lit = vec3(0.016, 0.022, 0.036) + (uKey * 0.05 / (1.0 + d2) + uFlashL * 0.02 / (1.0 + dot(pos, pos))) * mix(1.0, 0.07, back);
  vec3 alb = mix(vec3(0.09, 0.075, 0.062), vec3(0.24, 0.22, 0.19), data.y);
  alb = mix(alb, vec3(0.2, 0.13, 0.075), data.w);
  bool lying = dot(vel, vel) < 1e-6;
  if (lying) lit += vec3(0.17, 0.13, 0.13);
  alpha = (1.0 - smoothstep(0.7, 1.0, age / life)) * (lying ? 0.45 : 0.9);
  color = alb * lit * alpha;
  size = mix(mix(0.0025, 0.016, data.z * data.z * data.z), 0.004 + 0.014 * data.z * data.z, data.w) * (lying ? 0.7 : 1.0);
  stretch = mix(0.55, 1.3, data.w);
}`;

  const EMBER_UPDATE = `
uniform float uT0;
uniform vec4 uFireSrc[12];
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  float tau = t - uT0;
  if (id % 5 < 2 && (life <= 0.0 || age >= life)){
    if (tau < 1.0) return;
    vec4 h = rnd4(id, 2000 + uStepIndex);
    if (h.x > dt * 0.6) return;
    vec4 S = uFireSrc[min(int(h.y * 12.0), 11)];
    if (S.w <= 0.0 || tau < S.w + 0.3) return;
    vec4 g = rnd4(id, 3000 + uStepIndex);
    pos = S.xyz + vec3((g.x - 0.5) * 0.3, 0.05 + 0.2 * g.z, (g.y - 0.5) * 0.3);
    vel = vec3((h.z - 0.5) * 2.0 + 0.3, 0.2 + 1.6 * g.w * g.w, (h.w - 0.5) * 2.0);
    age = 0.0; life = 0.4 + 2.2 * g.w * h.w;
    data = vec4(rnd4(id, 4).xyz, 1.0);
    return;
  }
  if (life <= 0.0){
    if (tau < 0.15 || tau > 4.5) return;
    vec4 h = rnd4(id, 1000 + uStepIndex);
    if (h.w > 0.02) return;
    vec3 d = sphereDir(h.xy);
    vec3 c = vec3(0.0, 0.25 + min(tau, 1.8) * 1.05, 0.0) + d * vec3(1.3, 0.9, 1.2) * pow(h.z, 0.4);
    if (tau > 2.0) c = vec3(d.x * 0.3, 0.12 + abs(d.y) * 0.5, d.z * 0.3);
    c.y = max(c.y, 0.05);
    if (fluidScal(c).x < 0.35) return;
    vec4 g = rnd4(id, 4);
    pos = c; vel = fluidVel(c) + d * 0.35; age = 0.0; life = 0.6 + 2.8 * g.w * g.w;
    data = vec4(g.xyz, 0.0);
    return;
  }
  if (age >= life) return;
  bool inside = inFluid(pos) && fluidScal(pos).z > 0.03;
  vec3 target = inside ? fluidVel(pos) : vec3(0.28, -0.4, 0.07);
  vel += (target - vel) * min(1.0, (inside ? 1.9 : 1.1) * dt);
  vel += curlT(pos * 2.3 + data.y * 9.0 + vec3(0.0, -t * 0.6, 0.0)) * (inside ? 4.5 : 3.6) * dt;
  if (data.w > 0.5) vel.y += 2.0 * max(1.0 - age / 0.9, 0.0) * dt;
  pos += vel * dt;
  if (pos.y < 0.008){ pos.y = 0.008; vel = vec3(0.0); }
}`;

  const EMBER_LOOK = `
uniform float uT0;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float tw = data.w > 0.5 ? 0.75 + 0.25 * sin(age * (7.0 + 9.0 * data.x) + data.y * 60.0) : 0.45 + 0.55 * sin(age * (7.0 + 15.0 * data.x) + data.y * 60.0);
  float big = data.z * data.z * data.z * data.z;
  color = blackbodyColor(mix(2050.0, 1150.0, u)) * (0.25 + 5.5 * big) * max(tw, 0.0) * (1.0 - smoothstep(0.55, 1.0, u)) * smoothstep(0.0, 0.15, age);
  size = 0.0016 + 0.0085 * big;
  stretch = 0.35 + 1.1 * data.x * data.x;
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
out vec3 vWorld; out vec3 vN; out vec3 vLocal; out float vHeat; flat out float vId; flat out float vPaint;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 arm = qrot(aQuat, aPos * aOffset.w);
  float speed = length(aData.yzw);
  vec3 dir = aData.yzw / max(speed, 1e-4);
  float along = dot(arm, dir) / max(length(arm), 1e-5);
    float smear = uFxStrata.z > 1.5 ? 0.0055 / uFxStrata.z : 0.0048;
  vec3 w = arm + dir * clamp(along * 3.0, -1.0, 1.0) * speed * smear + aOffset.xyz;
  vWorld = w; vN = qrot(aQuat, aNormal); vLocal = aPos; vId = float(gl_InstanceID);
  vPaint = step(5.0, aData.x); vHeat = aData.x - 10.0 * vPaint;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const DEBRIS_FS = `
#include <noise>
#include <color>
#include <camera>
#include <volumelights>
#include <atmos>
uniform vec3 uMoonDir, uMoonColor, uFlashL, uFirePos, uKey;
uniform vec3 uWAmbSky, uWAmbGround;
uniform vec4 uFires[${NFIRES}];
uniform float uWood, uTau;
in vec3 vWorld; in vec3 vN; in vec3 vLocal; in float vHeat; flat in float vId; flat in float vPaint;
out vec4 o;
void main(){
  float fp = length(fwidth(vLocal));
  vec3 gq = vLocal * vec3(3.0, 30.0, 30.0), hq = vLocal * vec3(2.0, 60.0, 9.0) + vId;
  float wgrain = mix(vnoise(gq), 0.5, smoothstep(0.4, 1.1, length(fwidth(gq))));
  float fiber = mix(vnoise(hq), 0.5, smoothstep(0.4, 1.1, length(fwidth(hq))));
  vec3 n = normalize(vN + (vec3(vnoise(vLocal * 3.0), vnoise(vLocal * 3.0 + 7.0), vnoise(vLocal * 3.0 + 13.0)) - 0.5) * 0.75 * (1.0 - smoothstep(0.3, 0.8, fp * 3.0))
                        + (vec3(vnoise(vLocal * 8.0 + 3.0), vnoise(vLocal * 8.0 + 11.0), vnoise(vLocal * 8.0 + 19.0)) - 0.5) * 0.35 * (1.0 - smoothstep(0.3, 0.8, fp * 8.0)));
  vec3 v = normalize(uCamPos - vWorld);
  if (dot(n, v) < 0.0) n = reflect(n, v);
  vec3 wood = vec3(0.19, 0.122, 0.064) * (0.4 + 1.2 * wgrain)
            * mix(1.0, 0.22, smoothstep(0.5, 0.68, vnoise(vLocal * vec3(1.6, 5.0, 5.0) + vId * 2.1)));
  wood *= mix(1.0, 0.8, smoothstep(0.12, 0.6, vWorld.y));
  wood = mix(wood, vec3(0.36, 0.25, 0.14) * (0.6 + 0.8 * fiber), smoothstep(1.2, 1.9, abs(vLocal.x) + 0.8 * fiber) * uWood * 0.8);
  vec3 albedo = mix(vec3(0.045, 0.04, 0.036) * (0.5 + vnoise(vLocal * 9.0)), wood, uWood);
  float kind = fract(vId * 0.618 + 0.13);
  vec3 paint = vec3(0.07, 0.016, 0.01) * mix(1.0, 0.25, smoothstep(0.42, 0.66, vnoise(vLocal * 5.5 + vId * 3.0)));
  albedo *= mix(1.0, 0.7 + 0.6 * fiber, uWood);
  albedo = mix(albedo, paint, (1.0 - uWood) * step(kind, 0.4) * smoothstep(0.62, 0.42, vnoise(vLocal * 1.7 + vId)));
  albedo = mix(albedo, vec3(0.034, 0.048, 0.017), (1.0 - uWood) * step(0.62, kind) * smoothstep(0.6, 0.4, vnoise(vLocal * 1.9 - vId)));
  float ribs = (1.0 - uWood) * (1.0 - smoothstep(0.3, 0.8, fp * 4.0));
  n = normalize(n + vec3(cos(vLocal.x * 7.0 + vId), 0.0, sin(vLocal.z * 9.0 + vId * 2.0)) * 0.35 * ribs);
  albedo *= mix(0.3 + 0.75 * smoothstep(0.3, 0.68, vnoise(vLocal * 2.6 + vId * 1.9)) * (0.6 + 0.8 * vnoise(vLocal * 11.0 + vId)), 1.0, uWood);
  if (vPaint > 0.5){
    vec3 red = vec3(0.15, 0.032, 0.014) * (0.75 + 0.5 * vnoise(vLocal * 13.0));
    albedo = mix(vec3(0.028, 0.022, 0.018), red, smoothstep(0.36, 0.58, vnoise(vLocal * 2.3 + 5.0)));
    albedo = mix(albedo, vec3(0.12, 0.1, 0.085), smoothstep(0.7, 0.8, vnoise(vLocal * 4.0 + 11.0)));
  }
  float rough = 0.65; vec3 f0 = vec3(0.04);
  vec3 col = shadeGGX(n, v, uMoonDir, albedo, rough, f0) * uMoonColor
           + albedo * mix(uWAmbGround, uWAmbSky, 0.5 + 0.5 * n.y) * 0.75;
  col += volumeLights(vWorld, n, v, albedo, 0.6, vec3(0.03)) * mix(0.4, mix(1.0, 0.75, smoothstep(0.12, 0.6, vWorld.y)), uWood);
  vec3 kl = uFirePos - vWorld; float kd2 = dot(kl, kl);
  col += shadeGGX(n, v, kl * inversesqrt(kd2), albedo, rough * 0.9, f0) * uKey / (1.0 + kd2);
  vec3 l = vec3(0.0, 0.75, 0.0) - vWorld; float d2 = dot(l, l);
  col += shadeGGX(n, v, l * inversesqrt(d2), albedo, 0.5, vec3(0.04)) * uFlashL / (7.0 + d2);
  col += vec3(0.02, 0.03, 0.055) * pow(1.0 - abs(dot(n, v)), 3.0);
  col += albedo * uKey * 0.09 * saturate(0.35 - 0.65 * n.y) / (0.8 + kd2);
  col += uKey * vec3(1.0, 0.62, 0.34) * mix(0.018, 0.007, uWood) * pow(1.0 - abs(dot(n, v)), 2.0) * saturate(0.3 - dot(v, kl * inversesqrt(kd2))) / (0.8 + kd2);
  for (int i = 0; i < ${NFIRES}; i++){
    vec3 fl = uFires[i].xyz - vWorld;
    col += albedo * vec3(1.0, 0.4, 0.095) * uFires[i].w * 0.14 / (0.3 + dot(fl, fl));
  }
  if (vPaint > 0.5) col += volumeLights(vWorld, n, v, albedo, 0.6, vec3(0.03)) * 0.6 + albedo * volumeIrradiance(vWorld) * 0.12 * (0.65 - 0.35 * n.y);
  if (uWood < 0.5){
    float rip = smoothstep(0.82, 1.08, max(abs(vLocal.x) / 1.25, abs(vLocal.z) / 0.8));
    vec3 steel = vec3(0.45, 0.4, 0.36);
    col += min(rip * (shadeGGX(n, v, kl * inversesqrt(kd2), steel * 0.3, 0.52, steel * 0.7) * uKey / (1.0 + kd2) + steel * uKey * 0.007 / (0.8 + kd2)
         + shadeGGX(n, v, uMoonDir, steel * 0.3, 0.55, steel * 0.6) * uMoonColor), vec3(0.2, 0.11, 0.055));
  }
  float end = smoothstep(0.7, 1.35, abs(vLocal.x));
  col *= 1.0 - 0.75 * end * smoothstep(0.3, 0.6, fbm(vLocal * 3.3 + vId, 3));
  float hot = smoothstep(0.56, 0.82, fbm(vLocal * vec3(3.0, 9.0, 9.0) + vId * 1.7, 4)) * end * vHeat;
  col += blackbodyColor(1350.0) * (hot * 1.3 + vHeat * vHeat * 0.02 * end);
  if (uWood > 0.5){
    float up = smoothstep(0.1, 0.5, vWorld.y);
    col *= mix(1.0, 0.85, up);
    col += albedo * uWAmbSky * 0.5 * up * (0.5 + 0.5 * n.y);
    vec3 cq = vLocal * vec3(3.5, 12.0, 12.0) + vId * 7.0;
    float crack = mix(1.0 - smoothstep(0.03, 0.14, abs(vnoise(cq) - 0.5)), 0.2, smoothstep(0.5, 1.2, length(fwidth(cq))));
    float spread = smoothstep(0.42, 0.7, fbm(vLocal * vec3(1.2, 4.0, 4.0) + vId * 3.1, 3));
    float ends = smoothstep(0.8, 1.7, abs(vLocal.x));
    col += blackbodyColor(1300.0) * up * exp(-max(uTau - 0.9, 0.0) * 0.9) * (crack * spread * 0.55 + ends * spread * 0.45);
  }
  col += uKey * vec3(1.0, 0.48, 0.18) * 0.0022 / (0.35 + kd2);
  col /= 1.0 + max(col.r, max(col.g, col.b)) * mix(1.3, mix(0.3, 1.3, smoothstep(0.15, 0.7, vWorld.y)), uWood);
  float back = saturate(dot(normalize(vWorld - uCamPos), normalize(uFirePos - vWorld)) * 1.5 - 0.15);
  col *= mix(1.0, mix(0.34, 0.6, uWood) + 0.25 * (1.0 - smoothstep(0.5, 1.6, vWorld.y)), back * smoothstep(0.2, 0.55, vWorld.y) * (1.0 - smoothstep(1.2, 2.2, uTau)));
  col += albedo * vec3(1.0, 0.56, 0.3) * uKey * 0.012 * back * saturate(0.55 - 0.6 * n.y) * (1.0 - smoothstep(0.4, 1.6, vWorld.y));
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const SET_VS = `
#include <common>
#include <noise>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aC;
layout(location = 3) in vec4 aS;
layout(location = 4) in vec4 aQ;
out vec3 vWorld, vN, vLocal, vNl, vT, vB;
flat out float vMat, vTint;
uniform float uPit;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
${CRATERY}
void main(){
  vec3 l = aPos * aS.xyz;
  vec3 w = qrot(aQ, l) + aC.xyz;
  w.y += craterY(aC.xz) * uPit;
  vWorld = w; vLocal = l;
  vNl = normalize(aNormal / max(aS.xyz, vec3(1e-3)));
  vN = qrot(aQ, vNl); vT = qrot(aQ, vec3(1.0, 0.0, 0.0)); vB = qrot(aQ, vec3(0.0, 0.0, 1.0));
  vMat = aC.w; vTint = aS.w;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

  const SET_FS = `
#include <noise>
#include <color>
#include <camera>
#include <volumelights>
#include <surface>
#include <atmos>
${SPILL}uniform vec3 uMoonDir, uMoonColor, uFlashL, uFirePos, uKey;
uniform vec4 uFires[${NFIRES}];
uniform float uNear, uScorch, uEmbers, uTime;
in vec3 vWorld, vN, vLocal, vNl, vT, vB;
flat in float vMat, vTint;
out vec4 o;
uniform float uTau;
void main(){
  vec3 n = normalize(vN);
  vec3 v = normalize(uCamPos - vWorld);
  int mat = int(vMat + 0.5);
  vec3 albedo = vec3(0.1), f0 = vec3(0.04), emit = vec3(0.0);
  float rough = 0.7;
  float grime = fbm(vLocal * 2.3 + vTint * 7.0, 4);
  if (mat == 0){
    vec3 paint = vTint < 0.5 ? vec3(0.17, 0.042, 0.026) : vTint < 1.5 ? vec3(0.028, 0.068, 0.13) : vTint < 2.5 ? vec3(0.045, 0.085, 0.052) : vec3(0.14, 0.14, 0.13);
    float side = step(abs(vNl.y), 0.5);
    float along = abs(vNl.z) > 0.5 ? vLocal.x : vLocal.z;
    float phase = along * 22.0;
    float ridge = clamp(cos(phase) * 2.0, -1.0, 1.0);
    vec3 tg = abs(vNl.z) > 0.5 ? vT : vB;
    n = normalize(n + tg * sin(phase) * 0.55 * side * step(abs(vLocal.y), 1.18));
    albedo = paint * (0.55 + 0.9 * grime) * (1.0 + 0.12 * ridge * side);
    float rust = smoothstep(0.55, 0.72, fbm(vec3(vLocal.x * 2.0, vLocal.y * 0.6, vLocal.z * 2.0) + vTint, 4) + 0.3 * smoothstep(0.8, 1.25, -vLocal.y));
    albedo = mix(albedo, vec3(0.09, 0.038, 0.014), rust);
    if (abs(vLocal.y) > 1.2) albedo = paint * 0.45;
    rough = 0.55;
  } else if (mat == 1){
    albedo = vec3(0.048, 0.058, 0.03) * (0.6 + 0.8 * grime);
    albedo = mix(albedo, vec3(0.08, 0.065, 0.045), smoothstep(0.55, 0.8, fbm(vWorld * 3.0, 3)) * smoothstep(1.6, 0.6, vWorld.y));
    rough = 0.5;
  } else if (mat == 2){
    float tread = step(0.5, fract(atan(vLocal.z, vLocal.x) * 4.5));
    albedo = vec3(0.012) * (0.7 + 0.6 * tread); rough = 0.85;
  } else if (mat == 3){
    albedo = vec3(0.075, 0.072, 0.043) * (0.65 + 0.7 * grime);
    n = normalize(n + vT * sin(vLocal.x * 7.5) * 0.25 + (vec3(vnoise(vLocal * 5.0), vnoise(vLocal * 5.0 + 3.0), vnoise(vLocal * 5.0 + 9.0)) - 0.5) * 0.35);
    rough = 0.92;
  } else if (mat == 4){
    albedo = vec3(0.006); rough = 0.06; f0 = vec3(0.05);
    emit = vec3(0.012, 0.02, 0.035) * pow(1.0 - abs(dot(n, v)), 2.0);
  } else if (mat == 5){
    albedo = vec3(0.17, 0.16, 0.145) * (0.6 + 0.8 * grime) * (0.85 + 0.3 * vnoise(vWorld * 30.0));
    rough = 0.85;
  } else if (mat == 6){
    albedo = vec3(0.105, 0.104, 0.1) * (0.6 + 0.8 * grime); rough = 0.5; f0 = vec3(0.25);
    if (vTint < 0.0){ albedo *= 0.2; rough = 0.8; f0 = vec3(0.02); }
    if (vTint > 1.5){ albedo = vec3(0.12, 0.052, 0.022) * (0.55 + 0.9 * grime); rough = 0.6; f0 = vec3(0.09); }
  } else if (mat == 7){
    vec2 l2 = vLocal.xz / vec2(0.14, 0.082);
    albedo = vec3(0.03); rough = 0.12; f0 = vec3(0.08);
    float ax = l2.x * l2.x / 0.34;
    float tube = exp(-ax * ax - l2.y * l2.y * 30.0);
    float trough = (0.62 + 0.38 * cos(l2.y * 7.5)) * (1.0 - smoothstep(0.45, 0.95, max(abs(l2.x), abs(l2.y))));
    float rib = 0.78 + 0.22 * cos(vLocal.x * 165.0);
    float spill = 0.05 + 0.3 * exp(-dot(l2 * vec2(0.9, 1.3), l2 * vec2(0.9, 1.3)) * 1.8);
    emit = (vTint < 0.0 ? vec3(0.62, 0.82, 1.0) : vec3(1.0, 0.62, 0.27)) * abs(vTint)
         * (2.8 * tube + spill * trough * rib + 0.012) * step(0.5, vNl.y);
  } else if (mat == 8){
    albedo = vec3(0.01); emit = vec3(1.0, 0.55, 0.2) * 0.25;
  } else if (mat == 13){
    if (uTau > 0.004) discard;
    albedo = vec3(0.2, 0.11, 0.045) * (0.86 + 0.28 * vnoise(vWorld * 3.0));
    rough = 0.6;
  } else if (mat == 14){
    albedo = vec3(0.012); rough = 0.2;
    vec2 g2 = vLocal.xy / (vTint > 1.8 ? vec2(0.82, 0.5) : vec2(0.42, 0.55));
    float frame = max(step(0.9, max(abs(g2.x), abs(g2.y))), step(abs(g2.x + 0.04), 0.045));
    float room = 0.55 + 0.45 * smoothstep(0.9, -0.6, g2.y) - 0.35 * step(0.2, g2.x) * step(g2.y, -0.25) + 0.3 * (vnoise(vLocal * 6.0 + 3.0) - 0.5);
    emit = vec3(1.0, 0.56, 0.2) * vTint * room * (1.0 - frame) * step(0.5, vNl.z);
  } else if (mat == 15){
    float roof = step(0.5, vNl.y);
    vec3 paint = vTint > 0.75 ? mix(vec3(0.24, 0.11, 0.045), vec3(0.34, 0.33, 0.29), saturate((vTint - 0.8) * 6.0)) : vTint > 0.25 ? vec3(0.16, 0.055, 0.03) : vec3(0.07, 0.12, 0.11);
    float ph = (abs(vNl.z) > 0.5 ? vLocal.x : vLocal.z) * 26.0;
    float rib = 1.0 - smoothstep(1.1, 2.4, fwidth(ph));
    float corr = vTint > 0.75 ? 0.0 : sin(ph) * (1.0 - roof) * rib;
    float streak = smoothstep(0.55, 0.8, vnoise(vec3(vWorld.x * 1.7, vWorld.y * 0.22, vWorld.z * 1.7)));
    albedo = paint * (0.7 + 0.6 * grime) * (1.0 + 0.16 * corr);
    albedo = mix(albedo, vec3(0.12, 0.05, 0.018), streak * 0.6);
    if (vTint > 0.75) albedo *= 1.0 - 0.3 * step(0.93, fract(vWorld.y * 0.42));
    n = normalize(n + (abs(vNl.z) > 0.5 ? vT : vB) * cos(ph) * 0.35 * rib * (1.0 - roof) * step(vTint, 0.75));
    rough = 0.6;
  } else if (mat == 16){
    albedo = vec3(0.02); emit = vec3(1.0, 0.5, 0.13) * vTint;
  } else if (mat == 10){
    float fibre = vnoise(vLocal * vec3(8.0, 90.0, 90.0));
    float charred = smoothstep(0.35, 0.65, fbm(vLocal * 14.0 + vTint, 3));
    albedo = mix(vec3(0.13, 0.08, 0.035) * (0.5 + fibre), vec3(0.012), charred);
    vec3 cq = vLocal * vec3(15.0, 32.0, 32.0) + vTint * 11.0;
    float crack = mix(1.0 - smoothstep(0.04, 0.14, abs(vnoise(cq) - 0.5)), 0.22, smoothstep(0.45, 1.1, length(fwidth(cq))));
    float glow = charred * (smoothstep(0.56, 0.82, fbm(vLocal * vec3(17.0, 40.0, 40.0) + vTint * 9.0, 4))
               + 0.45 * crack * smoothstep(0.32, 0.62, vnoise(vLocal * vec3(6.0, 20.0, 20.0) + vTint * 4.0)));
    emit = blackbodyColor(1200.0) * glow * 1.5 * uEmbers * (0.7 + 0.5 * sin(uTime * 7.0 + vTint * 20.0));
    rough = 0.85;
  } else if (mat == 17){
    albedo = vec3(0.016, 0.013, 0.011); rough = 0.9; f0 = vec3(0.015);
  } else if (mat == 11){
    vec3 sp = vLocal + vTint * 5.0;
    albedo = vec3(0.092, 0.085, 0.077) * (0.6 + 0.8 * grime) * (0.7 + 0.6 * vnoise(sp * 40.0));
    n = normalize(n + (vec3(vnoise(sp * 21.0), vnoise(sp * 21.0 + 3.0), vnoise(sp * 21.0 + 9.0)) - 0.5) * 0.75);
    albedo *= (0.55 + 0.9 * fbm(sp * 33.0, 3)) * (1.0 - 0.6 * smoothstep(0.35, 0.65, fbm(vWorld * 4.0, 3)) * uScorch);
    albedo *= 1.0 - 0.55 * smoothstep(0.62, 0.8, vnoise(sp * 70.0));
    n = normalize(n + (vec3(vnoise(sp * 63.0), vnoise(sp * 63.0 + 5.0), vnoise(sp * 63.0 + 11.0)) - 0.5) * 0.4);
    rough = 0.85;
  }
  if (mat == 12){
    Surface cs = fxTriplanar(MAT_PADCONCRETE, vLocal * 1.5 + vTint * 5.0, normalize(vNl), 1.0, dFdx(vLocal * 1.5), dFdy(vLocal * 1.5));
    float top = smoothstep(0.55, 0.8, vNl.y);
    float stones = smoothstep(0.55, 0.75, vnoise(vLocal * 38.0 + vTint * 9.0));
    vec3 broken = mix(vec3(0.2, 0.175, 0.145), vec3(0.34, 0.3, 0.245), stones) * (0.7 + 0.6 * vnoise(vLocal * 17.0));
    albedo = mix(broken, cs.albedo * 0.62, top) * (1.0 - 0.6 * smoothstep(0.42, 0.7, fbm(vWorld * 4.3, 4)) * uScorch)
           * (1.0 - uScorch * (0.08 + 0.34 * smoothstep(0.3, 0.7, vnoise(vLocal * 13.0 + vTint * 5.0))));
    rough = 0.88;
    n = normalize(n + (vec3(vnoise(vLocal * 31.0), vnoise(vLocal * 31.0 + 3.0), vnoise(vLocal * 31.0 + 9.0)) - 0.5) * mix(0.9, 0.25, top));
  }
  if (mat == 5 || mat == 11){
    Surface cs = fxTriplanar(MAT_PADCONCRETE, vLocal + vTint * 5.0, normalize(vNl), mat == 11 ? 0.45 : 1.3, dFdx(vLocal), dFdy(vLocal));
    albedo = (mat == 11 ? mix(vec3(0.16, 0.146, 0.128), cs.albedo * 0.65, 0.5) * (0.85 + 0.4 * vTint) : cs.albedo * 1.1) * (1.0 - 0.6 * smoothstep(0.35, 0.65, fbm(vWorld * 4.0, 3)) * uScorch * uNear);
    rough = cs.rough;
    n = normalize(n + (vec3(vnoise(vLocal * 40.0), vnoise(vLocal * 40.0 + 3.0), vnoise(vLocal * 40.0 + 9.0)) - 0.5) * (mat == 11 ? 0.28 : 0.3));
    if (mat == 11 && uNear > 0.5){
      float agg = smoothstep(0.56, 0.74, vnoise(vLocal * 34.0 + vTint * 9.0)), pit = smoothstep(0.62, 0.3, vnoise(vLocal * 19.0 + vTint * 4.0));
      albedo *= mix(1.0, 2.1, agg) * mix(1.0, 0.55, pit) * mix(0.85, 1.35, smoothstep(0.35, 0.9, vNl.y));
      n = normalize(n + (vec3(vnoise(vLocal * 17.0), vnoise(vLocal * 17.0 + 3.0), vnoise(vLocal * 17.0 + 9.0)) - 0.5) * 0.7);
    }
  }
  float ao = mix(0.45, 1.0, smoothstep(0.0, 0.35, vWorld.y));
  if (uNear > 0.5) ao = mix(0.5, 1.0, smoothstep(0.0, 0.07, vWorld.y));
  vec3 col = shadeGGX(n, v, uMoonDir, albedo, rough, f0) * uMoonColor;
  col += albedo * mix(vec3(0.006, 0.007, 0.009), vec3(0.02, 0.029, 0.05), 0.5 + 0.5 * n.y) * ao;
  col += shadeGGX(n, v, vec3(0.3511, 0.4389, 0.8272), albedo, rough, f0) * mix(vec3(0.46, 0.54, 0.7) * 0.82, vec3(0.12, 0.198, 0.408), uNear) * ao;
  float west = saturate(dot(n, vec3(-0.789, 0.316, -0.526)) * 0.7 + 0.3);
  col += albedo / PI * west * west * vec3(0.7, 0.305, 0.113) * ao * uNear;
  col += vec3(0.008, 0.013, 0.024) * pow(1.0 - saturate(dot(n, v)), 3.0) * ao;
  vec3 kl = uFirePos - vWorld; float kd2 = dot(kl, kl);
  float falloff = uNear > 0.5 ? 1.0 / (1.0 + kd2) : 4.5 / (1.0 + 0.3 * kd2);
  col += shadeGGX(n, v, kl * inversesqrt(kd2), albedo, max(rough, 0.45), f0) * uKey * falloff;
  if (uNear > 0.5) col += albedo * uKey * 0.08 * saturate(0.35 - 0.65 * n.y) / (0.8 + kd2);
  vec3 fl = vec3(0.0, 0.75, 0.0) - vWorld; float fd2 = dot(fl, fl);
  col += shadeGGX(n, v, fl * inversesqrt(fd2), albedo, max(rough, 0.45), f0) * uFlashL / (7.0 + 0.6 * fd2);
  if (uNear > 0.5) col += volumeLights(vWorld, n, v, albedo, max(rough, 0.4), f0) * ao;
  for (int i = 0; i < ${NFIRES}; i++){
    if (uFires[i].w <= 0.002) continue;
    vec3 l = uFires[i].xyz - vWorld; float d2 = dot(l, l);
    col += shadeGGX(n, v, l * inversesqrt(d2 + 1e-5), albedo, max(rough, 0.3), f0) * vec3(1.0, 0.4, 0.095) * uFires[i].w / (0.09 + d2);
    col += albedo * vec3(1.0, 0.4, 0.095) * uFires[i].w * 0.1 * (0.7 - 0.3 * n.y) / (0.35 + d2);
  }
  col += emit;
  if (mat == 17) col *= 0.45;
  if (uNear > 0.5 && uTau < 2.2){
    float back = saturate(dot(normalize(vWorld - uCamPos), normalize(uFirePos - vWorld)) * 1.5 - 0.15);
    col *= mix(1.0, 0.16, back * smoothstep(0.2, 0.55, vWorld.y) * (1.0 - smoothstep(1.2, 2.2, uTau)));
  }
  if (vWorld.z < -55.0 && mat != 14 && mat != 16) col += shedSpill(vWorld, n, albedo);
  if (uNear > 0.5) col += uKey * vec3(1.0, 0.48, 0.18) * 0.0018 / (0.35 + kd2);
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const PUFF_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aCentre;
layout(location = 3) in vec4 aParams;
layout(location = 4) in vec4 aTint;
layout(location = 5) in vec4 aAxis;
uniform vec3 uCamRight, uCamUp;
uniform ivec3 uN; uniform ivec2 uTile;
uniform vec3 uDomMin, uDomSize;
uniform sampler2D uScal;
out vec2 vUv;
out vec3 vWorld;
out float vVis;
flat out vec4 vParams;
flat out vec4 vTint;
flat out float vRadius;
float smokeAt(vec3 w){
  vec3 u = (w - uDomMin) / uDomSize;
  if (any(lessThan(u, vec3(0.0))) || any(greaterThan(u, vec3(1.0)))) return 0.0;
  vec3 g = clamp(u * vec3(uN), vec3(0.5), vec3(uN) - 0.5);
  int z = int(g.z);
  return textureLod(uScal, (vec2(ivec2(z % uTile.x, z / uTile.x) * uN.xy) + g.xy) / vec2(uN.xy * uTile), 0.0).z;
}
void main(){
  vec3 c = aCentre.xyz;
  vec3 wp = c + (uCamRight * aPos.x + uCamUp * aPos.y) * aCentre.w;
  if (aAxis.w > 0.0){
    vec3 side = normalize(cross(c - uCamPos, aAxis.xyz));
    vec3 along = normalize(cross(side, c - uCamPos));
    wp = c + along * aPos.x * (aCentre.w + aAxis.w) + side * aPos.y * aCentre.w;
  }
  vec3 rd = c - uCamPos; float dist = length(rd); rd /= dist;
  vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
  vec3 a0 = (uDomMin - uCamPos) * inv, a1 = (uDomMin + uDomSize - uCamPos) * inv;
  vec3 mn = min(a0, a1), mx = max(a0, a1);
  float tn = max(max(mn.x, mn.y), max(mn.z, 0.0)), tf = min(min(mx.x, mx.y), min(mx.z, dist - aCentre.w * 0.5));
  float od = 0.0;
  if (tf > tn){
    float ds = (tf - tn) / 14.0;
    for (int k = 0; k < 14; k++){
      vec3 q = uCamPos + rd * (tn + (float(k) + 0.5) * ds);
      if (q.y > 0.3) od += smokeAt(q) * ds;
    }
  }
  vVis = exp(-od * 9.0);
  vUv = aPos.xy; vWorld = wp; vParams = aParams; vTint = aTint; vRadius = aCentre.w;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

  const PUFF_FS = `
#include <common>
#include <color>
#include <noisetex>
#include <scenedepth>
uniform vec3 uCamRight, uCamUp, uMoonDir, uMoonColor, uFirePos, uKey, uFlashL;
in vec2 vUv;
in vec3 vWorld;
in float vVis;
flat in vec4 vParams;
flat in vec4 vTint;
flat in float vRadius;
out vec4 o;
void main(){
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0 || vVis < 0.01) discard;
  float seed = vParams.z;
  vec2 ruv = rot2(vParams.y) * vUv;
  float qs = vTint.a < 0.65 ? 0.12 : 0.27;
  vec3 q = vec3(ruv * qs + seed * vec2(1.73, 3.11), seed * 0.77 + vRadius * 0.6);
  float fp = length(fwidth(ruv * qs)) * 128.0;
  vec4 mean = vec4(0.745, 0.478, 0.5, 0.48);
  vec4 n0 = mix(mean, textureLod(uNoise, q, 0.0), 1.0 - smoothstep(1.2, 3.0, fp));
  vec4 n1 = mix(mean, textureLod(uNoise, q * 2.6 + 0.37, 0.0), 1.0 - smoothstep(1.0, 2.2, fp * 2.6));
  float shape = (1.0 - sqrt(r2)) * 1.7 - (1.0 - n0.r) * 1.0 - (1.0 - n1.r) * 0.45 + 0.28;
  float edgeW = 0.55, grain = 1.0;
  float ragged = vTint.a;
  if (ragged > 0.0){
    vec4 n2 = mix(mean, textureLod(uNoise, q * 3.6 + 0.19, 0.0), 1.0 - smoothstep(0.7, 1.6, fp * 3.6));
    vec4 n3 = mix(mean, textureLod(uNoise, q * 9.0 + 0.71, 0.0), 1.0 - smoothstep(0.6, 1.5, fp * 9.0));
    shape += ((n2.g - 0.5) * 1.55 + (n3.a - 0.5) * 0.4 - 0.05) * ragged;
    edgeW = mix(0.55, 0.45, ragged);
    grain = mix(1.0, 0.5 + 1.05 * smoothstep(0.34, 0.66, n3.g * 0.45 + n2.a * 0.55), saturate((ragged - 0.6) * 2.5));
  }
  float grit = 0.5;
  if (ragged > 0.8){
    vec2 gq = ruv * vRadius * 1.5;
    float fg = length(fwidth(gq)) * 128.0;
    vec4 gn = textureLod(uNoise, vec3(gq + seed * 5.3, seed * 2.1), max(log2(max(fg, 1e-3)) - 1.0, 0.0));
    grit = mix(smoothstep(0.3, 0.7, gn.g * 0.55 + gn.a * 0.45), 0.5, smoothstep(2.5, 5.0, fg));
    shape += (grit - 0.5) * 0.8;
    grain *= 0.55 + 0.8 * grit;
  }
  float a = smoothstep(0.0, edgeW, shape) * vParams.x * vVis * (0.7 + 0.6 * grit);
  float rr = sqrt(r2);
  a *= smoothstep(1.0, 0.68, rr) * smoothstep(1.02, 0.6, rr + (n0.g - 0.5) * 0.5 + (n1.r - 0.75) * 0.3);
  if (a < 0.004) discard;
  vec3 view = vWorld - uCamPos; float dist = length(view);
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  a *= saturate((sd - dist + vRadius * 0.25) / (vRadius * 0.7 + 0.02));
  a *= saturate((dist - 0.5) / 1.0);
  vec3 toCam = -view / dist;
  vec3 n = normalize(uCamRight * (vUv.x + (n0.g - 0.5) * 1.1 + (n1.g - 0.5) * 0.6) + uCamUp * (vUv.y + (n0.b - 0.5) * 1.1 + (n1.a - 0.5) * 0.6) + toCam * sqrt(max(1.0 - r2, 0.0)) * 0.9);
  float thick = saturate(shape);
  float moon = saturate((dot(n, uMoonDir) + 0.55) / 1.55);
  vec3 toF = uFirePos - vWorld; float d2 = dot(toF, toF);
  float fw = saturate((dot(n, toF * inversesqrt(d2)) + 0.65) / 1.65);
  vec2 l2 = vec2(dot(toF, uCamRight), dot(toF, uCamUp));
  l2 *= min(1.0, length(l2) / (0.3 + 0.5 * sqrt(d2))) / max(length(l2), 1e-4);
  vec2 uvL = vUv + l2 * 0.34;
  vec2 rl = rot2(vParams.y) * uvL;
  float nL = textureLod(uNoise, vec3(rl * qs + seed * vec2(1.73, 3.11), seed * 0.77 + vRadius * 0.6), 0.0).r;
  float behind = max((1.0 - length(uvL)) * 1.7 - (1.0 - nL) - 0.22 + 0.28, 0.0);
  fw *= mix(1.0, 1.15, saturate(1.0 - behind * 2.0)) * exp(-behind * 1.6);
  vec3 light = uMoonColor * moon * mix(0.3, 0.12, step(vTint.a, 0.65)) + vec3(0.016, 0.022, 0.038) * (0.7 + 0.5 * n.y);
  float soot = step(vTint.a, 0.65);
  light += uKey * mix(mix(0.16, 0.3, step(0.9, vTint.a)), 0.01, soot) * fw * fw / (1.0 + d2) * mix(1.0, 0.55, thick);
  float fwd = saturate(dot(view / dist, toF * inversesqrt(d2)));
  light += uKey * mix(0.17, 0.008, soot) * fwd * fwd * fwd * (1.0 - 0.6 * thick) / (1.0 + d2);
  vec3 lf = vec3(0.0, 0.75, 0.0) - vWorld; float df = dot(lf, lf);
  light += uFlashL * saturate((dot(n, lf * inversesqrt(df)) + 0.6) / 1.6) / (1.2 + df) * mix(0.3, 0.09, vTint.a);
  if (ragged > 0.8) light *= mix(0.25, 1.6, smoothstep(-0.45, 0.7, n.y + (n1.r - 0.5) * 1.5 + (n0.g - 0.5) * 0.8));
  if (ragged > 0.8) light += uKey * 0.04 * (1.0 - soot) * smoothstep(0.85, 0.2, vWorld.y) * smoothstep(-0.75, 0.55, n.y + (n1.r - 0.5) * 1.6 + (n0.g - 0.5) * 1.1) / (1.0 + 0.3 * d2);
  light += step(vParams.w, -0.5) * vec3(0.8, 0.5, 0.56) * (0.8 + 0.35 * n.y);
  vec3 col = vTint.rgb * light * (0.65 + 0.7 * n1.r) * grain;
  if (ragged > 0.8) col /= 1.0 + 1.6 * max(col.r, max(col.g, col.b));
  col += blackbodyColor(1500.0) * max(vParams.w, 0.0) * thick * thick * (0.65 + 0.8 * smoothstep(0.42, 0.95, n0.g * 0.6 + n1.g * 0.4)) * 1.5;
  o = vec4(col * a, a);
}`;

  const FLAME_VS = `
#include <common>
#include <noise>
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aBase;
layout(location = 3) in vec4 aAxis;
layout(location = 4) in vec4 aParams;
uniform ivec3 uN; uniform ivec2 uTile;
uniform vec3 uDomMin, uDomSize;
uniform sampler2D uScal;
out vec3 vWorld;
out float vVis;
flat out vec4 vParams;
flat out vec3 vBase, vUp;
flat out vec3 vShape;
uniform float uPit;
${CRATERY}
float smokeAt(vec3 w){
  vec3 u = (w - uDomMin) / uDomSize;
  if (any(lessThan(u, vec3(0.0))) || any(greaterThan(u, vec3(1.0)))) return 0.0;
  vec3 g = clamp(u * vec3(uN), vec3(0.5), vec3(uN) - 0.5);
  int z = int(g.z);
  return textureLod(uScal, (vec2(ivec2(z % uTile.x, z / uTile.x) * uN.xy) + g.xy) / vec2(uN.xy * uTile), 0.0).z;
}
void main(){
  bool smoke = aParams.w < 0.0;
  vec3 base = aBase.xyz; float w = aBase.w, h = aAxis.w * (smoke ? 1.0 : 1.25);
  if (base.y < 0.05) base.y += craterY(base.xz) * uPit;
  vec3 up = normalize(aAxis.xyz);
  float R = smoke ? w * 5.6 + 0.08 : w * 2.7;
  float len = h * (smoke ? 1.05 : 1.3);
  vec3 mid = base + up * len * 0.45;
  vec3 toCam = normalize(uCamPos - mid);
  vec3 side = normalize(cross(up, toCam) + vec3(1e-4, 0.0, 0.0));
  vec3 tall = normalize(cross(toCam, side));
  float halfH = len * 0.62 + R * 0.6;
  vec3 wp = mid + side * aPos.x * R + tall * aPos.y * halfH + toCam * min(R, 0.4);
  vWorld = wp; vParams = aParams; vBase = base; vUp = up; vShape = vec3(w, h, R);
  vec3 rd = mid - uCamPos; float dist = length(rd); rd /= dist;
  vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
  vec3 a0 = (uDomMin - uCamPos) * inv, a1 = (uDomMin + uDomSize - uCamPos) * inv;
  vec3 mn = min(a0, a1), mx = max(a0, a1);
  float tn = max(max(mn.x, mn.y), max(mn.z, 0.0)), tf = min(min(mx.x, mx.y), min(mx.z, dist - 0.12));
  float od = 0.0;
  if (tf > tn){
    float ds = (tf - tn) / 12.0;
    for (int k = 0; k < 12; k++) od += smokeAt(uCamPos + rd * (tn + (float(k) + 0.5) * ds)) * ds;
  }
  vVis = exp(-od * 4.0);
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

  const FLAME_FS = `
#include <common>
#include <color>
#include <noisetex>
#include <scenedepth>
uniform float uTime;
uniform vec3 uSunD, uSunC, uSkyC;
uniform vec3 uFxStrata;
uniform sampler2D uVolOut, uVolAux;
in vec3 vWorld;
in float vVis;
flat in vec4 vParams;
flat in vec3 vBase, vUp;
flat in vec3 vShape;
out vec4 o;
void main(){
  float seed = vParams.x, I = vParams.y, speed = vParams.z;
  float w = vShape.x, h = vShape.y, R = vShape.z;
  bool smoke = vParams.w < 0.0;
  vec3 rd = vWorld - uCamPos; rd = normalize(rd);
  vec3 oc = uCamPos - vBase;
  vec3 da = rd - vUp * dot(rd, vUp), oa = oc - vUp * dot(oc, vUp);
  float qa = max(dot(da, da), 1e-4), qb = dot(da, oa), qc = dot(oa, oa) - R * R;
  float disc = qb * qb - qa * qc;
  if (disc <= 0.0) discard;
  disc = sqrt(disc);
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  float t0 = max((-qb - disc) / qa, 0.05), t1 = (-qb + disc) / qa;
  bool strat = uFxStrata.z > 1.5;
  int N = smoke ? 18 : 20;
  float ds = 0.0;
  if (!strat){
    float h0 = dot(oc, vUp), hv = dot(rd, vUp), lo = (smoke ? -0.02 : -0.05) * h, hi = (smoke ? 1.0 : 1.3) * h;
    if (abs(hv) > 1e-4){
      float ta = (lo - h0) / hv, tb = (hi - h0) / hv;
      t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb));
    }
    ds = max(2.0 * R / (smoke ? 20.0 : 32.0), (t1 - t0) / (smoke ? 32.0 : 48.0));
  }
  t1 = min(t1, sd + 0.01);
  if (t1 <= t0) discard;
  if (strat) ds = (t1 - t0) / float(N);
  float jit = strat ? (uFxStrata.y + 0.5) / uFxStrata.z : 0.5;
  float from = t0, ts = t0 + ds * jit;
  vec3 col = vec3(0.0); float T = 1.0;
  for (int i = 0; i < 48; i++, from += ds, ts += ds){
    if (strat ? i >= N : from >= t1) break;
    float dl = strat ? ds : min(ds, t1 - from);
    float t = strat ? ts : from + dl * jit;
    vec3 p = uCamPos + rd * t;
    vec3 q = p - vBase;
    float along = dot(q, vUp);
    float y = along / h;
    if (y <= (smoke ? -0.02 : -0.05) || y >= (smoke ? 1.0 : 1.3)) continue;
    vec3 radial = q - vUp * along;
    float edge = smoothstep(R, R * 0.66, length(radial));
    vec3 np = (p - vUp * uTime * speed) * (smoke ? 1.1 : 1.9) + seed * vec3(0.137, 0.311, 0.219);
    vec4 n0 = textureLod(uNoise, np * (smoke ? 0.55 : 0.62), 0.0);
    vec4 n1 = textureLod(uNoise, np * (smoke ? 1.9 : 1.15) + vec3(0.31, -uTime * 0.37, 0.17), 0.0);
    if (!smoke){
      radial += (vec3(n0.b, n1.b, n0.a) - vec3(0.5, 0.5, 0.48)) * w * 3.8 * smoothstep(-0.12, 0.5, y);
      float rr = length(radial);
      float prof = w * max(1.15 - 1.0 * smoothstep(0.0, 1.05, y), 0.05) * (0.62 + 0.38 * sqrt(saturate(y * 5.0 + 0.1))) * (0.45 + 1.2 * smoothstep(0.55, 0.9, n0.r));
      if (rr > prof) continue;
      float body = smoothstep(prof, prof * 0.3, rr);
      float lick = n0.r * 0.55 + mix(n1.g, n0.g, smoothstep(0.02, 0.28, y)) * 0.75;
      float tongue = smoothstep(y * 0.95 - 0.17, y * 0.95 + 0.11, lick);
      if (body * tongue * edge * smoothstep(-0.05, 0.05, y) * smoothstep(-0.01, 0.04 + 0.6 * w, sd - t) * 1.31 <= 0.002) continue;
      vec4 n2 = textureLod(uNoise, (np + radial * 0.9) * vec3(0.86, 0.4, 0.86) + vec3(0.7, -uTime * 0.85, 0.2), 0.0);
      float fil = smoothstep(0.34, 0.66, n2.b * 0.65 + n1.b * 0.35);
      float thread = mix(mix(0.22, 1.3, fil), 0.74, smoothstep(0.28, 0.75, y));
      float roll = smoothstep(0.3, 0.62, n0.g * 0.6 + n1.r * 0.45);
      float dens = body * tongue * smoothstep(-0.05, 0.05, y) * edge * thread * mix(0.35, 1.0, max(roll, 1.0 - smoothstep(0.1, 0.35, y)));
      dens *= smoothstep(-0.01, 0.04 + 0.6 * w, sd - t);
      if (dens <= 0.002) continue;
      float temp = saturate(dens * (1.14 - 0.82 * y) * (1.0 - 0.3 * rr / prof) * (0.3 + 1.3 * (0.17 * n1.b + 0.83 * n0.g)));
      float seam = smoothstep(0.11, 0.0, abs(n1.b - 0.5)) * body * (1.0 - smoothstep(0.1, 0.6, y));
      vec3 e = blackbodyColor(mix(860.0, 1760.0, temp)) * (temp * temp * temp * 3.6 + temp * 0.42) * I * 1.0 / max(w, 0.035)
             + blackbodyColor(1600.0) * seam * 0.17 * I / max(w, 0.035) * saturate(dens * 3.0);
      float a = 1.0 - exp(-dens * dl * 3.0 / max(w * 6.0, 0.3));
      col += T * e * dl;
      T *= 1.0 - a;
    } else {
      float grow = w * (1.0 + 4.2 * sqrt(saturate(y)));
      radial += (vec3(n0.b, n1.b, n0.a) - vec3(0.5, 0.5, 0.48)) * grow * 2.6;
      float rr = length(radial);
      if (rr > grow) continue;
      float puff = smoothstep(0.34, 0.74, n0.r * 0.62 + n1.g * 0.5);
      float dens = smoothstep(grow, grow * 0.35, rr) * puff * smoothstep(-0.02, 0.09, y) * (1.0 - smoothstep(0.3, 1.0, y)) * edge;
      if (dens <= 0.002) continue;
      float lee = saturate(0.5 - 0.9 * dot(radial / max(rr, 1e-3), uSunD));
      vec3 lit = uSkyC * 0.55 + uSunC * (0.08 + 0.5 * lee) + vec3(1.0, 0.42, 0.1) * I * 1.6 * exp(-max(along, 0.0) * 4.5);
      float a = 1.0 - exp(-dens * dl * 6.5 * I / max(grow * 3.0, 0.35));
      col += T * a * lit * 0.075;
      T *= 1.0 - a;
    }
    if (T < 0.02) break;
  }
  col /= 1.0 + 0.2 * maxc(col);
  vec2 suv = gl_FragCoord.xy / uViewport;
  float dAxis = dot(vBase + vUp * h * 0.45 - uCamPos, rd), vis = 0.0;
  const vec2 TAP[5] = vec2[5](vec2(0.0), vec2(3.6, 1.3), vec2(-3.6, -1.3), vec2(-1.3, 3.6), vec2(1.3, -3.6));
  for (int k = 0; k < 5; k++){
    vec2 u = suv + TAP[k] / uViewport;
    vis += mix(vVis, textureLod(uVolOut, u, 0.0).a, smoothstep(0.3, 1.3, dAxis - textureLod(uVolAux, u, 0.0).r));
  }
  o = vec4(col, 1.0 - T) * vis * 0.2;
}`;

  const MIRROR = `
#include <common>
#include <noise>
#include <scenedepth>
uniform sampler2D uVolOut, uVolAux, uGroundB;
uniform float uTau, uTime, uPeriod, uScorch;
uniform vec3 uFireAt;
out vec4 o;
${PUDDLES}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float dist = sceneDistance(uv);
  if (dist > 22.0) discard;
  vec3 rd = rayDir(gl_FragCoord.xy);
  vec3 p = uCamPos + rd * dist;
  if (abs(p.y) > 0.02 || rd.y > -0.012) discard;
  vec2 w = p.xz; float r = length(w);
  float slabE = max(abs(w.x) - 6.7, max(-6.0 - w.y, w.y - 13.0));
  if (slabE > 0.6) discard;
  float fw = dist * length(rayDir(gl_FragCoord.xy + vec2(1.0, 0.0)) - rd) / sqrt(max(-rd.y, 0.02));
  float pd, pud = puddleAt(w, fw * 0.6, pd);
  float rag = gfbm(vec3(w * 0.9, 1.0), 4), fray = gfbm(vec3(w * 4.3, 6.0), 3);
  float slab = 1.0 - smoothstep(-0.015, 0.015, slabE + rag * 0.5 + fray * 0.14);
  float level = textureLod(uGroundB, w / uPeriod + 0.5, 0.0).b + 0.035 * fray - 0.012;
  level += (vnoise2(w * 23.0) - 0.5) * 0.007 + (vnoise2(w * 6.5 + 4.0) - 0.5) * 0.009 + (vnoise2(w * 13.0 + 2.0) - 0.5) * 0.005;
  float keep = smoothstep(1.0, 1.9, r + (vnoise2(w * 3.0) - 0.5) * 0.9) * slab;
  float dry = smoothstep(4.2, 1.8, r) * uScorch;
  float film = smoothstep(0.622, 0.658, level) * keep * (1.0 - 0.75 * dry);
  float damp = max(smoothstep(0.588, 0.644, level) * keep * (1.0 - 0.6 * dry), smoothstep(1.42, 1.02, pd));
  float wet = max(pud, film * 0.5);
  float sheen = max(wet, damp * 0.16);
  if (sheen < 0.01) discard;
  vec2 toCam = normalize(uCamPos.xz - w), side = vec2(-toCam.y, toCam.x);
  float al = dot(w, toCam), ax = dot(w, side);
  float rip = (vnoise2(vec2(ax * 2.3, al * 5.5 + uTime * 0.7)) - 0.5) * smoothstep(0.45, 0.15, 5.5 * fw)
            + (vnoise2(vec2(ax * 5.0 + 7.0, al * 12.0 - uTime * 0.9)) - 0.5) * 0.55 * smoothstep(0.45, 0.15, 12.0 * fw);
  float lat = vnoise2(vec2(ax * 4.0 + 3.0, al * 3.0 + uTime * 0.5)) - 0.5;
  float jolt = uTau > 0.0 ? exp(-uTau * 3.0) : 0.0;
  float amp = mix(0.012, 0.022, jolt) * (1.0 + 2.6 * (1.0 - pud));
  vec3 n = normalize(vec3((toCam.x * rip + side.x * lat * 0.35) * amp, 1.0, (toCam.y * rip + side.y * lat * 0.35) * amp));
  vec3 rr = reflect(rd, n); rr.y = max(rr.y, 0.01); rr = normalize(rr);
  vec2 face = normalize(uCamPos.xz - uFireAt.xz);
  float along = dot(rr.xz, face);
  float sr = along < -0.05 ? clamp(dot(uFireAt.xz - w, face) / along, 0.25, 24.0) : 4.0;
  vec2 uvs = vec2(0.0);
  for (int it = 0; it < 3; it++){
    vec4 c = uViewProj * vec4(p + rr * sr, 1.0);
    uvs = c.xy / max(c.w, 1e-3) * 0.5 + 0.5;
    if (it == 2 || any(greaterThan(abs(uvs - 0.5), vec2(0.5)))) break;
    float d = textureLod(uVolAux, uvs, 0.0).r;
    if (d < 100.0) sr = clamp(dot(uCamPos + rayDir(uvs * uViewport) * d - p, rr), 0.25, 24.0);
  }
  if (any(greaterThan(abs(uvs - 0.5), vec2(0.5)))) discard;
  float spread = mix(0.02, 0.0038, pud);
  vec3 img = vec3(0.0);
  float wsum = 0.0;
  for (int k = -3; k <= 3; k++){
    float g = exp(-float(k * k) / 4.5);
    img += textureLod(uVolOut, uvs + vec2(0.0, float(k) * spread + (vnoise2(vec2(ax * 30.0, al * 3.0)) - 0.5) * spread), 0.0).rgb * g;
    wsum += g;
  }
  img /= wsum;
  float cosT = max(dot(-rd, n), 0.0);
  float F = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);
  vec3 col = img * vec3(1.0, 0.78, 0.56) * min(F * 1.75 + 0.09, 0.75) * (pud + 0.62 * film * (1.0 - pud) + 0.2 * damp * (1.0 - film) * (1.0 - pud));
  col *= mix(0.45 + 1.1 * smoothstep(0.3, 0.72, vnoise2(vec2(ax * 11.0, al * 26.0)) * 0.6 + vnoise2(w * 17.0) * 0.4), 1.0, pud);
  col *= 0.78 + 0.44 * smoothstep(0.22, 0.78, 0.5 + rip);
  col /= 1.0 + 0.45 * maxc(col);
  o = vec4(col * textureLod(uVolOut, uv, 0.0).a, 0.0);
}`;

  const HAZE = `
#include <noise>
uniform sampler2D uAux, uVol;
uniform vec2 uViewport;
uniform float uTime, uStrength;
uniform vec4 uPlume[7];
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float heat = textureLod(uAux, uv, 0.0).g;
  heat = max(heat, textureLod(uAux, uv - vec2(0.0, 0.018), 0.0).g);
  heat = max(heat, 0.85 * textureLod(uAux, uv - vec2(0.01, 0.007), 0.0).g);
  heat = max(heat, 0.85 * textureLod(uAux, uv + vec2(0.01, -0.007), 0.0).g);
  heat = max(heat, 0.55 * textureLod(uAux, uv - vec2(-0.012, 0.055), 0.0).g);
  heat = max(heat, 0.32 * textureLod(uAux, uv - vec2(0.018, 0.11), 0.0).g);
  heat = max(heat, 0.28 * textureLod(uAux, uv - vec2(-0.02, 0.17), 0.0).g);
  heat = max(heat, 0.6 * max(textureLod(uAux, uv + vec2(0.035, -0.02), 0.0).g, textureLod(uAux, uv - vec2(0.035, 0.02), 0.0).g));
  float plume = 0.0, aspect = uViewport.x / uViewport.y;
  for (int i = 0; i < 7; i++){
    vec4 P = uPlume[i];
    if (P.w <= 0.0) continue;
    float dy = (uv.y - P.y) / (P.z * aspect * 6.0);
    float dx = (uv.x - P.x) / (P.z * (0.9 + 1.2 * saturate(dy)));
    if (dy > 0.0 && dy < 1.0 && abs(dx) < 1.0) plume = max(plume, P.w * (1.0 - dx * dx) * (1.0 - dy) * smoothstep(0.0, 0.15, dy));
  }
  float k = max(smoothstep(0.02, 0.7, heat), 0.55 * plume) * uStrength * mix(0.2, 1.0, smoothstep(0.15, 0.75, textureLod(uVol, uv, 0.0).a));
  vec2 q = uv * vec2(uViewport.x / uViewport.y, 1.0) * 24.0 + vec2(0.0, -uTime * 7.0);
  vec2 n = vec2(vnoise2(q) - 0.5, vnoise2(q + 31.0) - 0.5) + 0.5 * vec2(vnoise2(q * 2.3 + 5.0) - 0.5, vnoise2(q * 2.3 + 77.0) - 0.5);
  o = vec4(n * k * 0.0068, 0.0, 0.0);
}`;

  const qAxis = (axis, a) => { const n = v3.norm(axis), s = Math.sin(a / 2); return [n[0] * s, n[1] * s, n[2] * s, Math.cos(a / 2)]; };
  const qMul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const qRot = (q, v) => {
    const u = [q[0], q[1], q[2]];
    return v3.add(v, v3.scale(v3.cross(u, v3.add(v3.cross(u, v), v3.scale(v, q[3]))), 2));
  };
  const qSlerp = (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    const s = d < 0 ? -1 : 1;
    d *= s;
    const o = [0, 1, 2, 3].map((i) => a[i] + (b[i] * s - a[i]) * t);
    const l = Math.hypot(o[0], o[1], o[2], o[3]) || 1;
    return o.map((x) => x / l);
  };

  const CAN_BITS = new Set([0, 1, 2, 3, 21, 22]);
  const BIRDS = new Set([11, 16, 17, 18, 20, 24, 27, 28]), BIRD_SHARDS = new Set([10, 32, 36, 43, 47]);
  function makeDebris() {
    const rnd = FX.rng(4021);
    const list = [];
    for (let i = 0; i < DEBRIS; i++) {
      const a = rnd() * Math.PI * 2;
      const up = 0.2 + rnd() * 0.75;
      const d = v3.norm([Math.cos(a), up * 1.25, Math.sin(a)]);
      const hero = i < 5;
      const speed = ((hero ? 6.6 : 5.6) + rnd() * rnd() * (hero ? 6.0 : 11.0)) * 1.28;
      const axis = v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
      list.push({
        p: v3.add(BLAST, v3.scale(d, 0.18)), v: v3.scale(d, speed), axis, spin: 3 + rnd() * 13, angle: rnd() * 6,
        size: (hero ? 0.058 + rnd() * 0.042 : 0.008 + 0.04 * Math.pow(rnd(), 3)) * (CAN_BITS.has(i) ? 1.5 : 1),
        heat: rnd() < 0.6 ? 0.55 + rnd() * 0.45 : rnd() * 0.25,
        trail: (hero ? 0.085 + rnd() * 0.04 : 0.035 + rnd() * 0.045) * (CAN_BITS.has(i) ? 0 : 1), start: rnd() * 0.035, rest: false,
      });
    }
    const low = FX.rng(6007);
    for (let k = 0; k < 3; k++) {
      const az = (0.425 + k * 0.055 + (low() - 0.5) * 0.02) * Math.PI;
      const el = [0.21, 0.43, 0.27, 0.36][k] + 0.04 * low(), speed = 9.4 + 2.8 * low();
      const d = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
      Object.assign(list[20 + k], { p: v3.add(BLAST, v3.scale(d, 0.3)), v: v3.scale(d, speed), spin: 7 + low() * 12,
        size: [0.074, 0.044, 0.058, 0.082][k], heat: k === 1 ? 0.6 + 0.2 * low() : 0.08 + 0.2 * low(), trail: 0, start: 0.008 });
    }
    list[23].v[2] = -Math.abs(list[23].v[2]);
    list[23].p[2] = BLAST[2] - Math.abs(list[23].p[2] - BLAST[2]);
    Object.assign(list[20], { axis: v3.norm([0.121, -0.85, -0.513]), angle: 0.175, painted: true });
    return list;
  }

  function makeSplinters() {
    const rnd = FX.rng(887);
    const list = [];
    for (let i = 0; i < SPLINTERS; i++) {
      const j = JETS[(i * 5) % JETS.length];
      const d = v3.norm([j[0] + (rnd() - 0.5) * 0.9, Math.abs(j[1]) * 0.6 + rnd() * 0.8, j[2] + (rnd() - 0.5) * 0.9]);
      const speed = (5.5 + rnd() * rnd() * 9.0) * 1.28;
      list.push({
        p: v3.add([0, 0.14, 0], v3.scale(d, 0.25)), v: v3.scale(d, speed), axis: v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]),
        spin: 6 + rnd() * 16, angle: rnd() * 6, size: 0.022 + rnd() * rnd() * 0.05, heat: ((h) => (h < 0.55 ? 0.04 + h * 0.2 : 0.3 + (h - 0.55) * 1.35))(rnd()), trail: 0, start: rnd() * 0.02, rest: false, plank: true,
      });
    }
    for (const [az, el, speed, size] of [[0.5, 0.62, 10.2, 0.17], [2.75, 0.85, 8.6, 0.15], [3.7, 0.45, 11.4, 0.13], [5.6, 1.05, 9.6, 0.16],
      [1.15, 0.2, 10.5, 0.13], [2.15, 0.14, 9.2, 0.11]]) {
      const d = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
      list.push({
        p: v3.add([0, 0.16, 0], v3.scale(d, 0.3)), v: v3.scale(d, speed), axis: v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]),
        spin: 4 + rnd() * 5, angle: rnd() * 6, size, heat: 0.2 + rnd() * 0.2, trail: 0, start: 0.01, rest: false, plank: true,
      });
      const b = list[list.length - 1]; b.axis = v3.norm([b.axis[0] * 0.2, 1, b.axis[2] * 0.2]);
    }
    return list;
  }

  function splinterGeometry(seed = 131) {
    const rnd = FX.rng(seed);
    const v = [], f = [], NX = 7, NS = 5;
    const bow = (rnd() - 0.5) * 0.2, twist = (rnd() - 0.5) * 0.9, skew = (rnd() - 0.5) * 0.16;
    const sec = [[0.2, 1.0], [1.0, 0.45], [0.75, -0.95], [-0.7, -1.0], [-1.0, 0.55]];
    for (let i = 0; i < NX; i++) {
      const u = i / (NX - 1), end = i === 0 || i === NX - 1;
      const w = 0.4 * (0.8 + 0.4 * rnd()), th = 0.24 * (0.75 + 0.5 * rnd()), a = twist * (u - 0.5), ca = Math.cos(a), sa = Math.sin(a);
      for (const [cy, cz] of sec) {
        const x = (u * 2 - 1) * 1.55 + (end ? (rnd() - 0.5) * 0.9 : (rnd() - 0.5) * 0.2);
        const y = cy * th * (0.7 + 0.6 * rnd()), z = cz * w * (0.75 + 0.5 * rnd());
        v.push([x, y * ca - z * sa + bow * Math.sin(u * Math.PI), y * sa + z * ca + skew * (u - 0.5) * 2]);
      }
    }
    for (let i = 0; i < NX - 1; i++) {
      const a = i * NS, b = a + NS;
      for (let k = 0; k < NS; k++) f.push([a + k, a + ((k + 1) % NS), b + ((k + 1) % NS), b + k]);
    }
    f.push([...Array(NS).keys()].reverse(), [...Array(NS).keys()].map((k) => (NX - 1) * NS + k));
    for (const [base, dir] of [[0, -1], [(NX - 1) * NS, 1]]) {
      for (let q = 0; q < 1; q++) {
        const k = Math.floor(rnd() * NS), p0 = v[base + k], p1 = v[base + ((k + 1) % NS)], p2 = v[base + ((k + 3) % NS)];
        const tip = [p0[0] + dir * (0.1 + 0.22 * rnd()), p0[1] + (rnd() - 0.5) * 0.1, p0[2] + (rnd() - 0.5) * 0.14];
        const at = v.length;
        v.push([p0[0] - dir * 0.15, p0[1], p0[2]], [p1[0] - dir * 0.3, p1[1], p1[2]], [p2[0] * 0.35 + p0[0] * 0.65 - dir * 0.2, p2[1] * 0.35 + p0[1] * 0.65, p2[2] * 0.35 + p0[2] * 0.65], tip);
        f.push([at, at + 1, at + 3], [at + 1, at + 2, at + 3], [at + 2, at, at + 3], [at, at + 2, at + 1]);
      }
    }
    return FX.geom.flatten(v, f);
  }

  function makeEjecta() {
    const rnd = FX.rng(911);
    const G = 9.81;
    const list = [];
    for (let i = 0; i < EJECTA; i++) {
      const a = ((i + (rnd() - 0.5) * 1.6) / EJECTA) * Math.PI * 2;
      const el = 0.25 + rnd() * rnd() * 0.95;
      let d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
      if (d[2] > 0.55) d = v3.norm([d[0], d[1], d[2] * 0.45]);
      const speed = (8 + rnd() * 8) * 1.15;
      const e = { p0: v3.add(BLAST, v3.scale(d, 0.2)), v0: v3.scale(d, speed), k: 1.7 + rnd() * 1.1, birth: rnd() * 0.03, heat: 0.6 + rnd() * 0.6, wob: [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28], amp: 0.05 + rnd() * 0.13, size: 0.6 + rnd() * 0.8, G, hit: 9 };
      for (let s = 0.02; s < 4; s += 0.01) if (ejectaPos(e, s)[1] < 0.04) { e.hit = s; break; }
      list.push(e);
    }
    return list;
  }
  function ejectaPos(e, s) {
    s = Math.min(s, e.hit);
    const k = e.k, q = (1 - Math.exp(-k * s)) / k;
    const x = e.p0[0] + e.v0[0] * q, z = e.p0[2] + e.v0[2] * q;
    const y = e.p0[1] + (e.v0[1] + e.G / k) * q - (e.G / k) * s;
    const w = e.amp * 0.6 * Math.min(s * 2.5, 1);
    return [x + Math.sin(s * 4.2 + e.wob[0]) * w, y, z + Math.sin(s * 3.6 + e.wob[2]) * w];
  }

  function wreckSites(ejecta) {
    const sites = [];
    const order = ejecta.map((e, i) => i).sort((a, b) => ejecta[b].heat * ejecta[b].size - ejecta[a].heat * ejecta[a].size);
    for (const i of order) {
      const e = ejecta[i];
      if (e.hit > 3) continue;
      const p = ejectaPos(e, e.hit);
      const r = Math.hypot(p[0], p[2]);
      if (r < 0.8 || r > 4.4 || p[2] > 2.6) continue;
      if (sites.some((s) => Math.hypot(s.p[0] - p[0], s.p[2] - p[2]) < 0.9)) continue;
      sites.push({ p: [p[0], 0.0, p[2]], t: e.birth + e.hit, size: (0.55 + 0.45 * Math.min(1, e.size)) * (sites.length ? 0.8 : 1.18), heat: e.heat, seed: i });
      if (sites.length >= 2) break;
    }
    return sites;
  }

  const CAN = (() => {
    const g = 9.81, p0 = [0.24, 0.3, 0.08], v0 = [2.95, 4.6, 1.03], rest = 0.084;
    const t1 = (v0[1] + Math.sqrt(v0[1] * v0[1] + 2 * g * (p0[1] - rest))) / g;
    const v1 = [v0[0] * 0.32, 1.15, v0[2] * 0.32];
    const t2 = (2 * v1[1]) / g;
    const hit = [p0[0] + v0[0] * t1, rest, p0[2] + v0[2] * t1];
    const end = [hit[0] + v1[0] * t2, rest, hit[2] + v1[2] * t2];
    const spin = v3.norm([0.3, 0.15, 0.94]), face = qAxis([0, 1, 0], 0.45);
    const turn = (s) => qMul(qAxis(spin, -(9.5 + 2 * Math.PI / t1) * s), face);
    const flat = qMul(qAxis([0, 1, 0], 0.7), qAxis([1, 0, 0], Math.PI / 2));
    const onSlab = ({ p, q }) => {
      const [a, b, c] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((k) => Math.abs(qRot(q, k)[1]));
      return { p: [p[0], Math.max(p[1], 0.001 + 0.1785 * a + 0.2325 * b + 0.083 * c - 0.03 * (a + b + c - 1)), p[2]], q };
    };
    return {
      t1, t2, end,
      pose: (s) => onSlab(CAN.path(s)),
      path(s) {
        if (s < t1) return { p: [p0[0] + v0[0] * s, p0[1] + v0[1] * s - 0.5 * g * s * s, p0[2] + v0[2] * s], q: turn(s) };
        const u = Math.min((s - t1) / t2, 1);
        const q = qSlerp(turn(t1), flat, FX.smoothstep(0, 1, u));
        if (u < 1) {
          const k = s - t1;
          return { p: [hit[0] + v1[0] * k, rest + v1[1] * k - 0.5 * g * k * k + 0.05 * Math.sin(u * Math.PI), hit[2] + v1[2] * k], q };
        }
        return { p: end, q: flat };
      },
    };
  })();

  function makePuffs(ejecta, share, sites) {
    const rnd = FX.rng(5177);
    const out = [];
    const runs = TONGUES.concat([[0.78, 0.9, 0.26, 0.7], [1.75, 1.5, 0.3, 0.55], [3.15, 0.8, 0.34, 0.8], [4.95, 1.2, 0.28, 0.6]]);
    runs.forEach(([az, reach, wide, strength]) => {
      const n = Math.round(66 * strength * share);
      for (let i = 0; i < n; i++) {
        const along = 0.35 + rnd() * 0.5;
        out.push({
          kind: 0, born: rnd() * 0.14, az: az + (rnd() - 0.5) * wide * 3.0, along, far: along + reach * (0.3 + 1.55 * Math.pow(rnd(), 0.8)), side: (rnd() - 0.5) * wide * 2.6,
          h: 0.06 + 0.62 * rnd() * rnd() * rnd(), size: 0.065 + 0.11 * rnd() * rnd(), grow: 0.11 + 0.33 * rnd() * rnd(), life: 0.7 + 1.9 * rnd() * rnd(),
          seed: rnd() * 10, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 0.9, alpha: (0.34 + 0.62 * rnd()) * Math.min(1, strength + 0.1), warm: rnd(),
        });
      }
    });
    TONGUES.forEach(([az, reach, wide, strength], k) => {
      for (let i = 0, n = Math.round(11 * strength * share); i < n; i++) {
        const along = 0.85 + rnd() * 1.3 * reach, side = (rnd() - 0.5) * (wide * 4 + 0.5), c = Math.cos(az), s = Math.sin(az);
        const downwind = 0.6 + 0.4 * Math.max(c, 0);
        out.push({ kind: 5, born: 0.25 + 0.7 * rnd(), base: [c * along - s * side, 0.05 + 0.2 * rnd() * rnd(), s * along + c * side], size: 0.18 + 0.14 * rnd(), grow: 0.35 + 0.45 * rnd(), life: 4.5 + 3.5 * rnd(), seed: rnd() * 10, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 0.25, alpha: (0.07 + 0.09 * rnd()) * strength * downwind, warm: rnd(), drift: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5] });
      }
    });
    for (const e of ejecta) {
      const step = 0.022 / share;
      for (let s = 0.03; s < Math.min(e.hit, 1.5); s += step) {
        const base = ejectaPos(e, s), ahead = ejectaPos(e, s + step);
        const seg = v3.sub(ahead, base), len = v3.len(seg);
        const clump = Math.max(0.4, 0.75 + 1.4 * FX.noise1(s * 17 + e.wob[0] * 9, 23));
        out.push({ kind: 1, born: e.birth + s, base, axis: v3.scale(seg, 1 / Math.max(len, 1e-5)), half: len * 0.65, size: (0.018 + 0.05 * rnd() * rnd()) * e.size, grow: (0.06 + 0.24 * rnd() * rnd()) * e.size, life: 1.1 + 2.1 * rnd(), seed: rnd() * 10, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 1.8, alpha: (0.42 + 0.3 * rnd()) * Math.exp(-s * 0.9) * e.heat * clump, warm: rnd(), head: 0.22 * Math.exp(-s * 1.6) * e.heat, drift: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], curl: [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28] });
      }
    }
    for (let s = 0.04; s < CAN.t1 + CAN.t2; s += 0.018 / share) {
      const base = CAN.pose(s).p, ahead = CAN.pose(s + 0.018).p;
      const seg = v3.sub(ahead, base), len = v3.len(seg);
      const clump = Math.max(0.35, 0.75 + 1.4 * FX.noise1(s * 13, 29));
      out.push({ kind: 1, born: s + 0.02, base, axis: v3.scale(seg, 1 / Math.max(len, 1e-5)), half: len * 0.65, size: 0.055 + 0.05 * rnd(), grow: 0.14 + 0.22 * rnd(), life: 1.2 + 1.8 * rnd(), seed: rnd() * 10, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 1.6, alpha: 0.56 * clump * Math.exp(-s * 0.4), warm: rnd(), head: 0.1 * Math.exp(-s * 1.2), drift: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], curl: [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28] });
    }
    for (const P of PROPS) {
      if (P.type !== 'bar') continue;
      const at = Math.max(Math.hypot(P.pos[0], P.pos[2]) - 0.3, 0) / WAVE;
      const X = [Math.cos(P.yaw), 0, Math.sin(P.yaw)], away = v3.norm([P.pos[0], 0, P.pos[2]]);
      for (let i = 0, n = Math.round(30 * share); i < n; i++) {
        const along = (rnd() - 0.5) * 1.85, out2 = 0.1 + 0.55 * rnd();
        out.push({ kind: 3, born: at + rnd() * rnd() * 0.16, base: [P.pos[0] + X[0] * along, 0.83, P.pos[2] + X[2] * along], vel: [away[0] * out2 + (rnd() - 0.5) * 0.3, 0.1 + 0.7 * rnd() * rnd(), away[2] * out2 + (rnd() - 0.5) * 0.3], size: 0.02 + 0.035 * rnd(), grow: 0.05 + 0.15 * rnd() * rnd(), life: 0.6 + 1.3 * rnd(), seed: rnd() * 10, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 0.9, alpha: 0.16 + 0.3 * rnd() * rnd(), warm: rnd() });
      }
    }
    const roof = [];
    for (const [cx, cz, yaw, top] of [[-15.5, -21, 0.3, 5.13], [11.2, -12.6, -0.95, 2.54], [15, -24, -1.0, 2.54], [-23, -34, -0.2, 2.54]]) {
      const at = Math.max(Math.hypot(cx, cz) - 1.5, 0) / WAVE;
      const X = [Math.cos(yaw), 0, -Math.sin(yaw)], Z = [Math.sin(yaw), 0, Math.cos(yaw)];
      for (let i = 0, n = Math.round(24 * share); i < n; i++) {
        const along = (rnd() - 0.5) * 5.8 * (0.5 + 0.5 * rnd()), edge = (rnd() < 0.7 ? 1.2 : -1.2) * (Z[2] >= 0 ? 1 : -1);
        roof.push({ kind: 3, born: at + rnd() * rnd() * 0.2, base: [cx + X[0] * along + Z[0] * edge, top, cz + X[2] * along + Z[2] * edge], vel: [(rnd() - 0.3) * 0.7, 0.2 + 1.1 * rnd() * rnd(), (rnd() - 0.3) * 0.5], size: 0.14 + 0.18 * rnd(), grow: 0.3 + 0.6 * rnd() * rnd(), life: 1.2 + 2.2 * rnd(), seed: rnd() * 10, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 0.7, alpha: 0.34 + 0.4 * rnd() * rnd(), warm: rnd() });
      }
    }
    for (let k = 0; k < 9; k++) {
      const az = k * 2.39996 + rnd(), rad = 1.25 + 1.6 * rnd(), from = 0.12 + 1.4 * rnd() * rnd();
      for (let i = 0, n = Math.round(9 * share); i < n; i++) {
        out.push({ kind: 4, born: from + i * (0.13 + 0.06 * rnd()), base: [Math.cos(az) * rad + (rnd() - 0.5) * 0.16, 0.02, Math.sin(az) * rad + (rnd() - 0.5) * 0.16], size: 0.025 + 0.02 * rnd(), grow: 0.1 + 0.16 * rnd(), life: 0.7 + 0.8 * rnd(), seed: rnd() * 10, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 1.2, alpha: (0.05 + 0.07 * rnd()) * (1 - i / (n + 2)), warm: rnd(), drift: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5] });
      }
    }
    const sources = CRATER.map(([x, z, size]) => ({ p: [x, 0.25 * size, z], from: 1.0, size }))
      .concat(sites.map((s) => ({ p: [s.p[0], 0.2, s.p[2]], from: s.t + 0.2, size: s.size * 0.8 })))
      .concat([{ p: [CAN.end[0], 0.2, CAN.end[2]], from: CAN.t1 + CAN.t2 + 0.2, size: 0.55 }])
      .concat(TIMBERS.filter((t) => t[3] > 0.7).map(([x, z, size, flame]) => ({ p: [x, 0.16, z], from: 1.3, size: size * 0.45 * (0.7 + 0.4 * flame) })))
      .concat([[0.9, 0.35], [-0.7, -0.75], [1.35, -1.15], [-1.3, 0.3], [0.25, 1.15]].map(([x, z], i) => ({ p: [x, 0.02, z], from: 1.8 + 0.2 * i, size: 0.3 + 0.06 * (i % 3) })));
    sources.forEach((src, si) => {
      const step = 0.13 / share;
      for (let s = src.from + si * 0.05; s < DURATION - T0 + 0.5; s += step) {
        out.push({ kind: 2, born: s + rnd() * 0.06, base: [src.p[0] + (rnd() - 0.5) * 0.08, src.p[1], src.p[2] + (rnd() - 0.5) * 0.08], size: 0.035 * src.size + 0.01, grow: (0.11 + 0.14 * rnd()) * src.size, life: 1.7 + 1.5 * rnd(), seed: rnd() * 10, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 0.9, alpha: (0.15 + 0.17 * rnd()) * src.size, warm: rnd(), drift: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5] });
      }
    });
    const falls = [[CAN.t1, CAN.pose(CAN.t1).p, Math.atan2(1.03, 2.95), 1], [CAN.t1 + CAN.t2, CAN.end, Math.atan2(1.03, 2.95), 0.6]]
      .concat(sites.map((s) => [s.t, s.p, Math.atan2(s.p[2], s.p[0]), 0.9]));
    for (const [at, p, az, k] of falls) {
      for (let i = 0, n = Math.round(16 * share * k); i < n; i++) {
        const a = az + (rnd() - 0.5) * 2.4, v = 0.25 + 1.1 * rnd() * rnd();
        out.push({ kind: 3, born: at + rnd() * 0.035, base: [p[0] + Math.cos(a) * 0.05, 0.05, p[2] + Math.sin(a) * 0.05], vel: [Math.cos(a) * v, 0.08 + 0.6 * rnd() * rnd(), Math.sin(a) * v], size: 0.025 + 0.035 * rnd(), grow: 0.07 + 0.17 * rnd() * rnd(), life: 0.5 + 0.9 * rnd(), seed: rnd() * 10, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 1.1, alpha: (0.2 + 0.24 * rnd()) * k, warm: rnd() });
      }
    }
    return out;
  }

  const PROPS = [
    { type: 'bar', pos: [-3.2, 0, 0.55], yaw: -0.68 },
    { type: 'bar', pos: [3.45, 0, -0.75], yaw: 0.62 },
    { type: 'bar', pos: [-2.6, 0, -3.5], yaw: -0.16 },
    { type: 'drum', pos: [2.35, 0, -3.05], yaw: 0.3, tips: true },
    { type: 'drum', pos: [3.0, 0, -2.95], yaw: 1.2 },
    { type: 'drum', pos: [-4.15, 0, -1.3], yaw: 4.1 },
    { type: 'cases', pos: [5.8, 0, -2.6], yaw: -0.55 },
    { type: 'board', pos: [-4.7, 0, -4.4], yaw: -0.82, rest: 0.28 },
    { type: 'board', pos: [5.3, 0, -6.1], yaw: 0.72, rest: 0.48 },
    { type: 'charge', pos: [0, 0, 0], yaw: 0.22 },
    { type: 'can', pos: [0.24, 0.3, 0.08], yaw: 0 },
  ];
  const BOUNDS = { bar: [0.44, 1.1], drum: [0.45, 0.57], cases: [0.45, 0.98], board: [0.8, 1.3], charge: [0.5, 0.92], can: [0, 0.34] };

  function rotAxis(v, a, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), cr = v3.cross(a, v), d = v3.dot(a, v) * (1 - c);
    return [v[0] * c + cr[0] * s + a[0] * d, v[1] * c + cr[1] * s + a[1] * d, v[2] * c + cr[2] * s + a[2] * d];
  }

  function placeSet(tau, uProp, uTilt, uPivot, uBound) {
    PROPS.forEach((P, i) => {
      let pos = P.pos.slice(), axis = [1, 0, 0], angle = 0, pivot = [0, 0, 0];
      const dist = Math.hypot(P.pos[0], P.pos[2]) || 1;
      const away = [P.pos[0] / dist, 0, P.pos[2] / dist];
      const s = tau - (dist - 0.3) / WAVE;
      if (s > 0 && P.type === 'bar') {
        const z = [-Math.sin(P.yaw), 0, Math.cos(P.yaw)];
        const side = v3.dot(z, P.pos) >= 0 ? z : v3.scale(z, -1);
        axis = v3.norm(v3.cross([0, 1, 0], side));
        pivot = v3.scale(side, 0.27);
        angle = 0.085 * Math.exp(-s * 3.2) * Math.abs(Math.sin(s * 13));
      } else if (s > 0 && P.type === 'drum' && P.tips) {
        axis = v3.norm(v3.cross([0, 1, 0], away));
        pivot = v3.scale(away, 0.27);
        const fall = 1.7 * s + 6.5 * s * s, flat = Math.PI / 2;
        const sl = (-1.7 + Math.sqrt(1.7 * 1.7 + 4 * 6.5 * flat)) / 13;
        angle = s < sl ? fall : flat - 0.13 * Math.exp(-(s - sl) * 5) * Math.abs(Math.sin((s - sl) * 13));
        pos = v3.add(pos, v3.scale(away, 0.45 * (1 - Math.exp(-s * 2.2))));
      } else if (s > 0 && P.type === 'drum') {
        axis = v3.norm(v3.cross([0, 1, 0], away));
        pivot = v3.scale(away, 0.27);
        angle = 0.16 * Math.exp(-s * 2.4) * Math.abs(Math.sin(s * 9));
      } else if (s > 0 && P.type === 'board') {
        axis = v3.norm(v3.cross([0, 1, 0], away));
        pivot = v3.scale(away, 0.3);
        const rest = P.rest, sl = Math.sqrt(rest / 9);
        angle = s < sl ? 9 * s * s : rest - 0.35 * rest * Math.exp(-(s - sl) * 6) * Math.abs(Math.sin((s - sl) * 12));
        pos = v3.add(pos, v3.scale(away, 0.15 * (1 - Math.exp(-s * 2.5))));
      }
      const b = BOUNDS[P.type];
      let r = b[1];
      if (P.type === 'charge' && tau > 0.005) r = 0;
      if (P.type === 'can') {
        if (tau <= 0.03) r = 0;
        else {
          const c = CAN.pose(tau - 0.02);
          pos = c.p;
          const w = Math.max(-1, Math.min(1, c.q[3]));
          angle = 2 * Math.acos(w);
          const sn = Math.sqrt(Math.max(1 - w * w, 0));
          axis = sn > 1e-4 ? [c.q[0] / sn, c.q[1] / sn, c.q[2] / sn] : [1, 0, 0];
          pivot = [0, 0, 0];
        }
      }
      const c = v3.add(pos, v3.add(pivot, rotAxis(v3.sub([0, b[0], 0], pivot), axis, angle)));
      uProp.set([pos[0], pos[1], pos[2], P.yaw], i * 4);
      uTilt.set([axis[0], axis[1], axis[2], angle], i * 4);
      uPivot.set([pivot[0], pivot[1], pivot[2], 0], i * 4);
      uBound.set([c[0], c[1], c[2], r], i * 4);
    });
  }

  function cylinderGeometry(sides = 14) {
    const v = [[0, -1, 0], [0, 1, 0]], f = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      v.push([Math.cos(a), -1, Math.sin(a)], [Math.cos(a), 1, Math.sin(a)]);
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides, bi = 2 + i * 2, ti = 3 + i * 2, bj = 2 + j * 2, tj = 3 + j * 2;
      f.push([bi, ti, tj, bj], [1, tj, ti], [0, bi, bj]);
    }
    return FX.geom.flatten(v, f);
  }

  function makeFarSet(ground) {
    const boxes = [], cyls = [], rounds = [];
    const low = (x, z, r) => Math.min(...[[0, 0], [-r, -r], [r, -r], [-r, r], [r, r]].map(([a, b]) => ground(x + a, z + b))) - 0.04;
    const add = (list, c, s, mat, tint = 0, q = [0, 0, 0, 1]) => list.push({ c, s, mat, tint, q });
    const at = (origin, yaw) => {
      const qy = qAxis([0, 1, 0], yaw);
      return (list, local, s, mat, tint = 0, q = null) => add(list, v3.add(origin, qRot(qy, local)), s, mat, tint, q ? qMul(qy, q) : qy);
    };
    const bar = (list, a, b, half, mat, tint = 0) => {
      const d = v3.sub(b, a), len = v3.len(d), dir = v3.scale(d, 1 / len);
      const ax = v3.cross([0, 1, 0], dir), al = v3.len(ax);
      const q = al > 1e-4 ? qAxis(ax, Math.acos(FX.clamp(dir[1], -1, 1))) : [0, 0, 0, 1];
      add(list, v3.scale(v3.add(a, b), 0.5), [half, len / 2, half], mat, tint, q);
    };
    MASTS.forEach((M, m) => {
      const [tx, tz] = M.at, H = MAST_H, wide = (y) => 0.75 - 0.45 * (y / H);
      const legAt = (sx, sz, y) => [tx + sx * wide(y), y, tz + sz * wide(y)];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        bar(boxes, legAt(sx, sz, 0), legAt(sx, sz, H), 0.05, 6);
        add(boxes, [tx + sx * 0.75, 0.0, tz + sz * 0.75], [0.22, 0.24, 0.22], 5, 0.4);
      }
      for (let k = 0; k <= 5; k++) {
        const y = (k / 5) * H, y2 = ((k + 1) / 5) * H;
        for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
          bar(boxes, legAt(a[0], a[1], y), legAt(b[0], b[1], y), 0.022, 6);
          if (k < 5) bar(boxes, legAt(a[0], a[1], y), legAt(b[0], b[1], y2), 0.016, 6);
        }
      }
      const side = tz < 0 ? 1 : -1, rung = (y) => [tz + side * (wide(y) + 0.06), y];
      for (const x of [-0.17, 0.17]) bar(boxes, [tx + x, 0.25, rung(0.25)[0]], [tx + x, H + 0.1, rung(H)[0]], 0.022, 6);
      for (let y = 0.5; y < H; y += 0.31) bar(boxes, [tx - 0.17, y, rung(y)[0]], [tx + 0.17, y, rung(y)[0]], 0.012, 6);
      add(boxes, [tx, H + 0.02, tz], [0.46, 0.022, 0.46], 6);
      const yaw = Math.atan2(-tx, -tz), qy = qAxis([0, 1, 0], yaw), face = at([tx, H, tz], yaw);
      const wp = (l) => v3.add([tx, H, tz], qRot(qy, l));
      face(boxes, [0, 0.4, -0.04], [0.055, 0.4, 0.055], 6);
      face(boxes, [0, 0.3, 0], [1.08, 0.05, 0.05], 6);
      face(boxes, [0, 0.74, -0.05], [1.08, 0.035, 0.035], 6);
      for (const s of [-1, 1]) bar(boxes, wp([s * 0.7, 0.28, -0.02]), wp([s * 0.04, -0.34, -0.02]), 0.024, 6);
      for (let k = 0; k < 4; k++) {
        const x = -0.75 + k * 0.5, tilt = Math.PI / 2 + 0.38 + (k % 2) * 0.07;
        const q = qAxis([1, 0, 0], tilt);
        const at3 = (y, up) => v3.add([x, 0.5, 0.08], qRot(q, [0, y, up]));
        const dead = (m === 0 && k === 2) || (m === 1 && k === 0), dim = (m === 1 && k === 3) || (m === 2 && k === 1);
        const lit = (dead ? 0.02 : dim ? 0.35 : 2.0) * (m === 0 ? -1 : 1);
        face(boxes, at3(0, 0), [0.19, 0.085, 0.135], 6, 0, q);
        for (const fx of [-0.11, 0, 0.11]) face(boxes, v3.add(at3(-0.12, 0), [fx, 0, 0]), [0.018, 0.04, 0.1], 6, 0, q);
        face(boxes, at3(0.09, 0), [0.14, 0.006, 0.082], 7, lit, q);
        face(boxes, at3(0.17, -0.128), [0.2, 0.095, 0.008], 6, -1, q);
        for (const e of [-0.168, 0.168]) face(boxes, v3.add(at3(0.13, 0), [e, 0, 0]), [0.008, 0.052, 0.12], 6, -1, q);
        face(boxes, [x, 0.34, 0.06], [0.025, 0.12, 0.025], 6);
      }
    });

    let tankTop = 0;
    for (const [x, z, R, H, tone] of [[33, -104, 4.4, 7.4, 1], [46, -114, 5.4, 6.0, 0.78]]) {
      const y0 = low(x, z, R), h = y0 + H;
      if (!tankTop) tankTop = h;
      add(rounds, [x, y0 + H / 2, z], [R, H / 2, R], 15, tone);
      add(rounds, [x, h + 0.14, z], [R * 1.03, 0.14, R * 1.03], 6);
      for (const f of [0.34, 0.67]) add(rounds, [x, y0 + H * f, z], [R * 1.006, 0.035, R * 1.006], 6);
      add(rounds, [x, h + 0.5, z], [R * 0.66, 0.24, R * 0.66], 15, tone);
      add(rounds, [x, h + 0.86, z], [R * 0.2, 0.14, R * 0.2], 15, tone);
      const ang = Math.atan2(-x, -z) - 0.5, lx = x + Math.sin(ang) * (R + 0.08), lz = z + Math.cos(ang) * (R + 0.08);
      for (const o of [-0.3, 0.3]) bar(boxes, [lx + Math.cos(ang) * o, y0, lz - Math.sin(ang) * o], [lx + Math.cos(ang) * o, h + 1.0, lz - Math.sin(ang) * o], 0.06, 6);
      const rim = (k, y) => [x + Math.cos((k / 20) * Math.PI * 2) * R * 0.98, y, z + Math.sin((k / 20) * Math.PI * 2) * R * 0.98];
      for (let k = 0; k < 20; k++) {
        bar(boxes, rim(k, h + 0.2), rim(k, h + 1.15), 0.035, 6);
        for (const y of [h + 0.7, h + 1.15]) bar(boxes, rim(k, y), rim(k + 1, y), 0.03, 6);
      }
    }
    const rack = ground(38, -104);
    bar(rounds, [25, rack + 1.1, -108], [52, rack + 1.1, -100], 0.3, 6);
    for (let k = 0; k <= 6; k++) add(boxes, [25 + k * 4.5, ground(25 + k * 4.5, -108 + k * 1.333) + 0.5, -108 + k * 1.333], [0.12, 0.62, 0.12], 5, 0.3);

    const SHED_AT = [-13, low(-13, -73, 4), -73], SHED_YAW = -0.34;
    const shed = at(SHED_AT, SHED_YAW);
    const inShed = (l) => v3.add(SHED_AT, qRot(qAxis([0, 1, 0], SHED_YAW), l));
    const front = qRot(qAxis([0, 1, 0], SHED_YAW), [0, 0, 1]);
    const spill = [[[-2.7, 1.62, 2.75], [1.05, 0.55, 0.2]], [[1.05, 1.7, 2.75], [0.32, 0.17, 0.065]], [[3.35, 2.25, 2.9], [0.75, 0.36, 0.1]]]
      .map(([l, c]) => ({ pos: inShed(l), color: c, front }));
    for (const x of [2.45, 4.3]) shed(boxes, [x, 1.2, 3.75], [0.055, 1.2, 0.055], 6, 0);
    shed(boxes, [3.37, 2.52, 3.2], [1.2, 0.04, 0.78], 15, 0.5, qAxis([1, 0, 0], 0.16));
    shed(boxes, [5.215, 1.9, -0.55], [0.4, 0.52, 0.02], 14, 0.55, qAxis([0, 1, 0], Math.PI / 2));
    shed(boxes, [0, 1.45, 0], [5.2, 1.45, 2.5], 15, 0);
    for (const s of [-1, 1]) shed(boxes, [0, 3.35, s * 1.33], [5.45, 0.06, 1.46], 6, 0, qAxis([1, 0, 0], s * 0.33));
    shed(boxes, [0, 3.12, 0], [5.18, 0.24, 1.2], 15, 0);
    shed(boxes, [-2.7, 1.62, 2.52], [0.82, 0.5, 0.03], 14, 2.2);
    shed(boxes, [1.05, 1.7, 2.52], [0.42, 0.55, 0.03], 14, 0.4);
    for (const [x, w] of [[-2.7, 0.9], [1.05, 0.5]]) shed(boxes, [x, 1.06, 2.54], [w, 0.04, 0.05], 5, 0.5);
    shed(boxes, [3.35, 1.02, 2.52], [0.5, 1.02, 0.025], 6, 0);
    shed(boxes, [3.35, 2.32, 2.6], [0.14, 0.09, 0.08], 16, 3.0);
    shed(boxes, [-6.3, 0.75, 1.2], [0.75, 0.75, 1.1], 15, 0.5);
    shed(boxes, [0, 2.9, 2.72], [5.4, 0.055, 0.06], 6, 0);
    for (const x of [-5.18, 5.18]) shed(boxes, [x, 1.45, 2.56], [0.05, 1.45, 0.05], 6, 0);
    shed(cyls, [-1.6, 3.95, 0], [0.22, 0.22, 0.22], 6, 0);
    shed(cyls, [4.35, 0.45, 2.95], [0.3, 0.45, 0.3], 15, 0.5);
    shed(cyls, [4.9, 0.45, 2.65], [0.3, 0.45, 0.3], 15, 0);
    bar(cyls, [-17.2, low(-13, -73, 4) + 2.9, -75.5], [-17.2, low(-13, -73, 4) + 5.0, -75.5], 0.18, 6);

    {
      const end = (y) => [-4.8, ground(-4.8, -43) + y, -43];
      const post = (x, z, lean) => {
        const y0 = ground(x, z) - 0.05, top = [x - Math.sin(lean) * 1.6, y0 + Math.cos(lean) * 1.6, z + 0.25 * Math.sin(lean)];
        bar(boxes, [x, y0, z], top, 0.035, 15, 0.5);
        return (f) => v3.add([x, y0, z], v3.scale(v3.sub(top, [x, y0, z]), f));
      };
      const a = post(-5.15, -42.45, 1.36), b = post(-7.6, -41.7, 1.32);
      for (const [h, f] of [[1.45, 0.92], [0.95, 0.6]]) {
        const run = [end(h), a(f), b(f * 0.9), [-8.7, ground(-8.7, -41.1) + 0.03, -41.1]];
        for (let i = 0; i < 3; i++) {
          const p0 = run[i], p1 = run[i + 1], mid = v3.scale(v3.add(p0, p1), 0.5);
          mid[1] = Math.max(mid[1] - 0.14 - 0.1 * i, ground(mid[0], mid[2]) + 0.02);
          bar(boxes, p0, mid, 0.011, 6); bar(boxes, mid, p1, 0.011, 6);
        }
      }
    }

    add(boxes, [33.0, tankTop + 1.3, -103.0], [0.16, 0.12, 0.16], 16, 2.4);
    add(boxes, [52.3, rack + 1.55, -100.3], [0.14, 0.11, 0.14], 16, 1.6);
    for (const [x, z, w, k] of [[-58, -96, 1.8, 2.0], [96, -176, 2.6, 3.4], [13, -192, 2.2, 2.6]]) {
      const y0 = low(x, z, w);
      add(boxes, [x, y0 + 1.15, z], [w, 1.15, 1.0], 15, 0.5);
      add(boxes, [x, y0 + 2.34, z], [w + 0.15, 0.06, 1.15], 6);
      add(boxes, [x + w * 0.45, y0 + 2.02, z + 1.04], [0.17, 0.13, 0.06], 16, k);
    }
    return { boxes, cyls, rounds, spill };
  }

  function makeRubble() {
    const rnd = FX.rng(6011);
    const slabs = [], stones = [], planks = [], foot = [], lifted = [];
    const clump = [0.55, 2.45, 3.95, 5.2];
    for (let i = 0; i < 11; i++) {
      const a = clump[i % 4] + (rnd() - 0.5) * 0.9, r = 0.5 + rnd() * rnd() * 1.7;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const sx = 0.035 + rnd() * rnd() * 0.11, sz = 0.03 + rnd() * 0.062, sy = 0.018 + rnd() * 0.022;
      const tilt = 0.12 + rnd() * 0.45;
      const q = qMul(qAxis([0, 1, 0], -a + (rnd() - 0.5) * 1.2), qAxis([0, 0, 1], tilt));
      slabs.push({ c: [x, sy + Math.sin(tilt) * sx * 0.55, z], s: [sx, sy, sz], mat: 11, tint: rnd(), q });
      foot.push([x, z, Math.max(sx, sz) * 1.1, 0.62]);
    }
    for (const [a, r, sx, sz, tilt] of [[-0.62, 1.1, 0.23, 0.17, 0.52], [-0.4, 1.34, 0.13, 0.1, 0.28], [-2.55, 1.16, 0.21, 0.15, 0.66],
      [-2.32, 1.42, 0.12, 0.09, 0.24], [-1.56, 0.92, 0.16, 0.12, 0.42], [-3.05, 1.5, 0.12, 0.09, 0.3], [0.1, 1.45, 0.14, 0.1, 0.25], [-1.1, 1.55, 0.1, 0.08, 0.18]]) {
      const x = Math.cos(a) * r, z = Math.sin(a) * r, sy = 0.058 + rnd() * 0.022;
      const q = qMul(qAxis([0, 1, 0], -a + (rnd() - 0.5) * 1.1), qMul(qAxis([0, 0, 1], -tilt), qAxis([1, 0, 0], (rnd() - 0.5) * 0.6)));
      slabs.push({ c: [x, Math.sin(tilt) * sx * 0.6 - 0.02, z], s: [sx, sy, sz], mat: 12, tint: rnd(), q, flat: qAxis([0, 1, 0], -a) });
      if (sx > 0.19) lifted.push(slabs[slabs.length - 1]);
      if (sx > 0.11) foot.push([x, z, sx * 1.15, 0.6]);
    }
    for (let i = 0; i < 90; i++) {
      const a = rnd() < 0.7 ? clump[i % 4] + (rnd() - 0.5) * 1.3 : rnd() * Math.PI * 2, r = 0.35 + rnd() * rnd() * 2.6;
      const s = 0.01 + rnd() * rnd() * rnd() * 0.075;
      stones.push({ c: [Math.cos(a) * r, s * 0.3, Math.sin(a) * r], s: [s * 1.18, s * 0.72, s * 1.02], mat: 11, tint: rnd(), q: qMul(qAxis([0, 1, 0], rnd() * 6.3), qAxis([1, 0, 0], rnd() * 2)) });
      if (s > 0.05 && foot.length < NRUB - 3) foot.push([Math.cos(a) * r, Math.sin(a) * r, s * 1.3, 0.55]);
    }
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2, r = 0.25 + rnd() * rnd() * 2.0;
      const len = 0.05 + rnd() * 0.13;
      planks.push({ c: [Math.cos(a) * r, 0.014 + rnd() * 0.03, Math.sin(a) * r], s: [len, 0.01 + rnd() * 0.008, 0.018 + rnd() * 0.014], mat: 10, tint: rnd(), q: qMul(qAxis([0, 1, 0], rnd() * 6.3), qAxis([0, 0, 1], (rnd() - 0.5) * 0.4)) });
    }
    const burn = TIMBERS.map(([x, z, size, flame]) => {
      const yaw = rnd() * Math.PI * 2, len = 0.06 + 0.06 * size;
      const b = { c: [x, 0.03, z], s: [len / 0.6, 0.0275, 0.03], mat: 10, tint: 0.05, q: qMul(qAxis([0, 1, 0], yaw), qAxis([0, 0, 1], (rnd() - 0.5) * 0.3)) };
      planks.push(b);
      const lk = FX.rng(8111 + Math.round(x * 100) * 7 + Math.round(z * 100));
      const licks = (size > 0.6 ? [1, 0.4, 0.66, 0.2, 0.52, 0.14] : [1, 0.26, 0.55, 0.16]).map((t) => ({ at: (lk() - 0.5) * 2.9 * len, side: (lk() - 0.5) * 0.16 * (0.4 + size), tall: t * (0.7 + 0.6 * lk()), wide: 0.55 + 0.85 * lk() }));
      return { x, z, size, flame, licks, dir: qRot(b.q, [1, 0, 0]), ref: b };
    });
    for (const b of slabs.concat(stones, planks)) {
      const r = Math.hypot(b.c[0], b.c[2]) || 1;
      b.from = [(b.c[0] / r) * 0.18, (b.c[2] / r) * 0.18];
      b.delay = 0.02 + rnd() * 0.06 + (b.mat === 12 ? 0.07 : 0);
      b.fly = 0.26 + 0.2 * r + rnd() * 0.2;
      b.hop = 0.04 + 0.32 * rnd() * rnd();
      b.turns = 4 + rnd() * 10;
      b.axis = v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
    }
    const rim = FX.rng(7717);
    const thrown = (b) => {
      const r = Math.hypot(b.c[0], b.c[2]) || 1;
      Object.assign(b, { from: [(b.c[0] / r) * 0.18, (b.c[2] / r) * 0.18], delay: 0.02 + rim() * 0.06 + (b.mat === 12 ? 0.07 : 0),
        fly: 0.26 + 0.2 * r + rim() * 0.2, hop: 0.04 + 0.32 * rim() * rim(), turns: 4 + rim() * 10, axis: v3.norm([rim() - 0.5, rim() - 0.5, rim() - 0.5]) });
      return b;
    };
    for (const [a, r, sx, sz, tilt] of [[0.62, 1.2, 0.21, 0.15, 0.5], [0.9, 1.42, 0.11, 0.09, 0.2], [1.86, 1.02, 0.12, 0.1, 0.34], [2.48, 1.3, 0.22, 0.15, 0.55], [2.82, 1.1, 0.11, 0.08, 0.36], [1.2, 1.6, 0.09, 0.07, 0.2]]) {
      const x = Math.cos(a) * r, z = Math.sin(a) * r, sy = 0.058 + rim() * 0.02;
      const q = qMul(qAxis([0, 1, 0], -a + (rim() - 0.5) * 1.2), qMul(qAxis([0, 0, 1], -tilt), qAxis([1, 0, 0], (rim() - 0.5) * 0.7)));
      const plate = thrown({ c: [x, Math.sin(tilt) * sx * 0.6 - 0.02, z], s: [sx, sy, sz], mat: 12, tint: rim(), q, flat: qAxis([0, 1, 0], -a) });
      if (a !== 1.2) slabs.push(plate);
      if (a !== 1.2 && sx > 0.19) lifted.push(plate);
    }
    for (let i = 0; i < 54; i++) {
      const c = [0.62, 1.3, 2.3][i % 3], a = c + (rim() - 0.5) * 0.55, r = 0.78 + rim() * rim() * 0.42;
      const s = 0.016 + rim() * rim() * 0.062;
      stones.push(thrown({ c: [Math.cos(a) * r, s * 0.45, Math.sin(a) * r], s: [s * 1.2, s * 0.8, s], mat: 11, tint: rim(), q: qMul(qAxis([0, 1, 0], rim() * 6.3), qAxis([1, 0, 0], rim() * 2)) }));
    }
    const torn = FX.rng(5151);
    const toward = (d) => {
      const ax = [0, -d[2], d[1]], L = Math.hypot(ax[1], ax[2]);
      return L < 1e-4 ? [0, 0, 0, 1] : qAxis([0, ax[1] / L, ax[2] / L], Math.acos(FX.clamp(d[0], -1, 1)));
    };
    for (const plate of lifted.slice(0, 3)) {
      for (let k = 0; k < 2; k++) {
        const at = [-plate.s[0] * 0.86, (torn() - 0.5) * plate.s[1], ((k - 0.5) * 0.8 + (torn() - 0.5) * 0.3) * plate.s[2]];
        let root = v3.add(plate.c, qRot(plate.q, at));
        let d = v3.norm(qRot(plate.q, [-1, (torn() - 0.3) * 0.7, (torn() - 0.5) * 0.5]));
        const len = 0.07 + torn() * 0.11;
        for (let part = 0; part < 2; part++) {
          const half = len * (part ? 0.32 : 0.5);
          slabs.push({ c: v3.add(root, v3.scale(d, half)), s: [half, 0.009, 0.009], mat: 6, tint: 2 + torn(), q: toward(d), flat: plate.flat, delay: plate.delay, lever: true });
          root = v3.add(root, v3.scale(d, half * 2));
          d = v3.norm([d[0] + (torn() - 0.5) * 0.9, d[1] - 0.3 - torn() * 0.8, d[2] + (torn() - 0.5) * 0.9]);
        }
      }
    }
    return { slabs, stones, planks, burn, foot: foot.slice(0, NRUB) };
  }

  function setGap(p) {
    let m = 9;
    for (const P of PROPS) {
      if (P.type !== 'bar' && P.type !== 'drum') continue;
      const x = p[0] - P.pos[0], z = p[2] - P.pos[2], c = Math.cos(P.yaw), s = Math.sin(P.yaw);
      m = Math.min(m, P.type === 'drum' ? Math.max(Math.hypot(x, z) - 0.29, p[1] - 0.9)
        : Math.max(Math.abs(c * z - s * x) - 0.1 - 0.2 * (1 - FX.smoothstep(0.06, 0.62, p[1])), p[1] - 0.84, Math.abs(c * x + s * z) - 0.97));
    }
    return m;
  }
  function makeFlung() {
    const rnd = FX.rng(3391), list = [];
    for (let i = 0; i < 64; i++) {
      const a = rnd() * Math.PI * 2, el = 0.22 + 0.95 * rnd() * rnd() + 0.2 * rnd(), speed = 4.5 + 8.5 * rnd();
      let d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
      const size = 0.013 + Math.pow(rnd(), 3) * 0.07;
      if (size > 0.045 && Math.abs(d[0]) > 0.5 && d[1] < 0.6) d = v3.norm([d[0], 0.9 * Math.hypot(d[0], d[2]), d[2]]);
      const e = { p0: [d[0] * 0.3, 0.06, d[2] * 0.3], v0: v3.scale(d, speed), k: 0.35 + rnd() * 0.5, birth: 0.01 + rnd() * 0.04, G: 9.81, hit: 9,
        wob: [0, 0, 0], amp: 0, size, tint: rnd(), spin: 5 + rnd() * 14, axis: v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]),
        q: qMul(qAxis([0, 1, 0], rnd() * 6.3), qAxis([1, 0, 0], rnd() * 2)) };
      const land = () => { e.hit = 9; for (let s = 0.03; s < 3; s += 0.01) if (ejectaPos(e, s)[1] < size * 0.45) { e.hit = s; break; } };
      land();
      const end = ejectaPos(e, e.hit);
      if (end[2] > 4.4 || Math.hypot(end[0], end[2]) < 1.0) continue;
      e.hidden = BIRD_SHARDS.has(list.length);
      const clear = () => {
        for (let s = 0.02; s < e.hit; s += 0.01) if (setGap(ejectaPos(e, s)) < size * 1.3) return false;
        const a = ejectaPos(e, e.hit), b = ejectaPos(e, e.hit - 0.02);
        return setGap(a.map((x, j) => x + (x - b[j]) * 3.5)) > size * 2.2;
      };
      for (let k = 0; k < 9 && !clear(); k++) { e.v0 = v3.scale(e.v0, 0.88); land(); }
      const qh = qMul(qAxis(e.axis, e.spin * e.hit), e.q), u = qRot(qh, [0, 1, 0]), k = u[1] < 0 ? -1 : 1;
      e.lie = qMul(qAxis([1e-6 - k * u[2], 0, k * u[0]], 0.9 * Math.acos(Math.min(1, k * u[1]))), qh);
      list.push(e);
    }
    return list;
  }
  function placeFlung(mesh, list, tau) {
    let n = 0;
    for (const e of list) {
      const s = tau - e.birth;
      if (s <= 0 || e.hidden) continue;
      const fl = Math.min(s, e.hit), p = ejectaPos(e, fl);
      let x = p[0], y = Math.max(p[1], e.size * 0.45), z = p[2], q = qMul(qAxis(e.axis, e.spin * fl), e.q);
      const long_ = 0.95 + 0.95 * e.tint, flat_ = 0.42 + 0.38 * ((e.tint * 7.3) % 1), wide_ = 1.08 - 0.5 * e.tint;
      if (s > e.hit) {
        const after = s - e.hit, b = ejectaPos(e, e.hit - 0.02), vx = (p[0] - b[0]) / 0.02, vz = (p[2] - b[2]) / 0.02;
        const slide = 0.07 * (1 - Math.exp(-after * 6));
        x += vx * slide; z += vz * slide;
        if (after < 0.16) y += 0.05 * 4 * (after / 0.16) * (1 - after / 0.16);
        const r = FX.smoothstep(0, 0.2, after);
        q = qSlerp(q, e.lie, r); y += e.size * (0.74 * flat_ + 0.04 - 0.45) * r;
      }
      const up = y > 0.16, k = up ? 0.78 : 1;
      mesh.data.set([x, y, z, up ? 17 : 11, e.size * long_ * k, e.size * flat_ * k, e.size * wide_ * k, e.tint, q[0], q[1], q[2], q[3]], n * 12);
      n++;
    }
    return n;
  }
  function placeRubble(mesh, list, tau) {
    let n = 0;
    for (const b of list) {
      if (tau < b.delay) continue;
      const since = tau - b.delay;
      let x, y, z, q = b.q;
      if (b.mat === 12 || b.lever) {
        const u = FX.clamp(since / 0.34, 0, 1), k = FX.smoothstep(0, 1, u);
        x = b.c[0]; z = b.c[2];
        y = b.c[1] * k + 0.1 * Math.sin(Math.PI * u) * (1 - 0.4 * u);
        if (k < 0.999) q = qSlerp(b.flat, b.q, k);
      } else {
        const u = FX.clamp(since / b.fly, 0, 1);
        const after = Math.max(since - b.fly, 0), bt = 0.12 + b.hop * 0.5;
        const slide = 0.12 * b.hop + 0.04;
        const e = 1 - Math.pow(1 - u, 1.6), dx = b.c[0] - b.from[0], dz = b.c[2] - b.from[1], L = Math.hypot(dx, dz) || 1;
        const back = u < 1 ? slide : slide * Math.exp(-after * 9);
        x = b.from[0] + dx * e - (dx / L) * back * e; z = b.from[1] + dz * e - (dz / L) * back * e;
        const hopH = b.hop * 1.6 + 0.04;
        y = u < 1 ? 0.2 + (b.c[1] - 0.2) * u + hopH * 4 * u * (1 - u)
          : b.c[1] + (after < bt ? hopH * 0.22 * 4 * (after / bt) * (1 - after / bt) : 0);
        const spin = (1 - e) * b.turns + (after < bt && u >= 1 ? 0.25 * Math.sin((after / bt) * Math.PI) : 0);
        if (Math.abs(spin) > 0.001) q = qMul(qAxis(b.axis, spin), b.q);
      }
      mesh.data.set([x, y, z, b.mat, b.s[0], b.s[1], b.s[2], b.tint, q[0], q[1], q[2], q[3]], n * 12);
      n++;
    }
    return n;
  }

  function rubbleGeometry(seed) {
    const rnd = FX.rng(seed * 7919 + 5), planes = [];
    for (let k = 0; k < 10; k++) planes.push([v3.norm([rnd() - 0.5, (rnd() - 0.5) * (k < 2 ? 0.25 : 1), rnd() - 0.5]), 0.56 + 0.34 * rnd()]);
    const geo = FX.geom.rock(seed, 3, 0), P = geo.positions, N = geo.normals;
    const half = [0, 1, 2].map((a) => { let m = 0; for (let i = a; i < P.length; i += 3) m = Math.max(m, Math.abs(P[i])); return m; });
    const h3 = (x, y, z) => { const q = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 13.3) * 43758.5453; return q - Math.floor(q); };
    const vn = (x, y, z) => {
      const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t));
      const mix = FX.lerp, at = (a, b, c) => h3(i + a, j + b, k + c);
      return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), f[0]), mix(at(0, 1, 0), at(1, 1, 0), f[0]), f[1]), mix(mix(at(0, 0, 1), at(1, 0, 1), f[0]), mix(at(0, 1, 1), at(1, 1, 1), f[0]), f[1]), f[2]) - 0.5;
    };
    for (let i = 0; i < P.length; i += 3) {
      const d = v3.norm([P[i] / half[0], P[i + 1] / half[1], P[i + 2] / half[2]]);
      let r = 1;
      for (const [n, h] of planes) { const c = v3.dot(d, n); if (c > 0.05) r = Math.min(r, h / c); }
      r *= 1 + 0.2 * vn(d[0] * 2.7, d[1] * 2.7, d[2] * 2.7) + 0.16 * vn(d[0] * 6.5, d[1] * 6.5, d[2] * 6.5) + 0.07 * vn(d[0] * 14, d[1] * 14, d[2] * 14);
      for (let a = 0; a < 3; a++) P[i + a] = d[a] * r * half[a];
    }
    for (let i = 0; i < P.length; i += 9) {
      const a = [P[i], P[i + 1], P[i + 2]], b = [P[i + 3], P[i + 4], P[i + 5]], c = [P[i + 6], P[i + 7], P[i + 8]];
      const n = v3.norm(v3.cross(v3.sub(b, a), v3.sub(c, a)));
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) N[i + k * 3 + j] = n[j];
    }
    return geo;
  }
  function slabGeometry() {
    const rnd = FX.rng(353), N = 34, v = [], f = [];
    const cuts = [];
    for (let k = 0; k < 5; k++) {
      const a = ((k + rnd() * 0.7) / 5) * Math.PI * 2;
      cuts.push([Math.cos(a), Math.sin(a), 0.74 + 0.36 * rnd()]);
    }
    const outline = [];
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      let r = 1.2 / Math.max(Math.abs(c), Math.abs(s));
      for (const [cx, cz, h] of cuts) { const d = c * cx + s * cz; if (d > 0.25) r = Math.min(r, h / d); }
      outline.push([c, s, r * (1 + 0.16 * (rnd() - 0.55))]);
    }
    const ring = (scale, y, jagR, jagY) => {
      const base = v.length;
      for (let i = 0; i < N; i++) {
        const [c, s, r] = outline[i], rr = r * scale * (1 + jagR * (rnd() - 0.5));
        v.push([c * rr, y + jagY * (rnd() - 0.5), s * rr]);
      }
      return base;
    };
    const top = ring(0.93, 1.0, 0.1, 0.28), lip = ring(1.0, 0.55, 0.16, 0.6), belly = ring(0.98, -0.25, 0.3, 0.8), bot = ring(0.8, -1.0, 0.26, 0.7);
    const topIn = [ring(0.6, 1.02, 0.14, 0.32), ring(0.28, 1.0, 0.16, 0.34)], botIn = [ring(0.55, -1.08, 0.3, 0.9), ring(0.25, -1.12, 0.3, 0.9)];
    const ct = v.length; v.push([0, 1.0, 0]);
    const cb = v.length; v.push([0, -1.1, 0]);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      for (const [a, b] of [[top, lip], [lip, belly], [belly, bot]]) f.push([a + i, a + j, b + j, b + i]);
      let o = top;
      for (const inner of topIn) { f.push([o + i, inner + i, inner + j, o + j]); o = inner; }
      f.push([o + i, ct, o + j]);
      o = bot;
      for (const inner of botIn) { f.push([o + i, o + j, inner + j, inner + i]); o = inner; }
      f.push([o + i, o + j, cb]);
    }
    return FX.geom.flatten(v, f);
  }
  function rodGeometry() {
    const n = 6, v = [], f = [];
    for (const x of [-1, -0.33, 0.33, 1]) for (let k = 0; k < n; k++) v.push([x, Math.cos((k / n) * Math.PI * 2), Math.sin((k / n) * Math.PI * 2)]);
    for (let i = 0; i < 3; i++) for (let k = 0; k < n; k++) {
      const a = i * n + k, b = i * n + ((k + 1) % n);
      f.push([a, b, b + n, a + n]);
    }
    f.push([...Array(n).keys()].reverse(), [...Array(n).keys()].map((k) => 3 * n + k));
    return FX.geom.flatten(v, f);
  }

  function bakeGround(G) {
    const gl = G.gl;
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const finish = (tex) => {
      G.generateMipmap(tex);
      if (aniso) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex.tex);
        gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      }
    };
    const size = 2048;
    const bakeG = G.program(BAKE_GROUND, { name: 'explosion/bake-ground' });
    const bakeN = G.program(BAKE_NORMAL, { name: 'explosion/bake-normal' });
    const albedo = G.tex2D(size, size, { format: 'rgba8', filter: 'mipmap', wrap: 'repeat' });
    const height = G.tex2D(size, size, { format: 'rgba16f', filter: 'nearest' });
    const fbA = G.fbo([albedo, height]);
    G.pass(bakeG, fbA, { uRes: size, uPeriod: GROUND_PERIOD });
    finish(albedo);
    const normal = G.target(size / 2, size / 2, ['rgba8'], { filter: 'mipmap', wrap: 'repeat' });
    G.pass(bakeN, normal, { uH: height, uRes: size / 2, uPeriod: GROUND_PERIOD });
    finish(normal.colors[0]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbA.fb);
    G.fbos.delete(fbA);
    G.destroyTexture(height);
    return { uGroundA: albedo, uGroundB: normal.colors[0] };
  }

  const onRoad = (x, z) => {
    const rx = x - 1.0, rz = z + 6.4, along = -0.3 * rx - 0.954 * rz;
    return along < -0.6 ? 99 : Math.abs(0.954 * rx - 0.3 * rz - 0.9 * Math.sin(along * 0.055 + 0.4) + 0.35);
  };
  const STORE_FEET = [[-8.7, -7.5, 0.25, 1.0], [-6.6, -8.3, -0.06, 1.0], [-4.6, -9.2, -0.42, 1.0], [-6.4, -10.4, 0, 0.3], [4.6, -10.6, -0.3, 0.7], [-10.6, -9.2, 0, 0.9], [7.7, -6.3, -1.22, 1.0]];
  const hugs = (x, z) => STORE_FEET.some(([cx, cz, yaw, half]) => {
    const dx = x - cx, dz = z - cz, u = dx * Math.cos(yaw) - dz * Math.sin(yaw), v = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const d = Math.hypot(Math.max(Math.abs(u) - half, 0), v);
    return d > 0.32 && d < 0.62;
  });
  const inView = (x, z) => z < -20 && Math.abs(Math.atan2(x, 9 - z)) < 0.66;
  const farClear = (x, z) => (onRoad(x, z) < 5 || Math.hypot(x + 13, z + 73) < 11 || (x > 22 && x < 58 && z < -94 && z > -138) ? 0 : 1);

  FX.register({
    id: 'explosion',
    title: 'Detonation',
    order: 1,
    blurb: 'A fuel charge on a wet proving-ground pad at last light: burning gas simulated in 3-D, black soot rolling through the fireball, tongues of dust, burning fragments, and a column that leans away over the wreckage.',
    duration: DURATION,
    simRate: 60,
    ao: { radius: 0.6, strength: 1, contact: 0.45, reach: 0.4 },
    pivot: [0, 1.2, 0],
    create(ctx) {
      const G = ctx.G, gl = G.gl;
      const size = ctx.pick({ low: [80, 80, 72], medium: [112, 112, 96], high: [128, 128, 112], ultra: [160, 168, 144] });
      const voxel = 7.2 / size[0];
      const fluid = ctx.fluid({
        size, voxel, min: [-3.3, 0, (-size[2] * voxel) / 2], source: SOURCE(), medium: MEDIUM,
        params: {
          buoyancy: 1.4, weight: 0.16, vorticity: 14, turbulence: 2.0, turbFreq: 1.8, turbScroll: 0.22, damping: 0.55,
          ignition: 0.45, burnRate: 2.8, heat: 1.9, soot: 0.8, expansion: 1.35, flameDecay: 6,
          cooling: 1.15, coolingLinear: 0.1, insulation: 1.9, smokeDissipation: 0.04, tempRef: 2.0, restPeriod: 1.2, maxSpeed: 11,
          wind: [0.42, 0, 0.05], windRate: 0.3,
        },
      });
      const simMin = fluid.min.slice(), simSize = fluid.domSize.slice(), simVoxel = fluid.voxel;
      fluid.min = simMin.map((v, i) => v * VIEW[i]);
      fluid.domSize = simSize.map((v, i) => v * VIEW[i]);
      let inSolver = false;
      fluid.domainUniforms = () => ({ uDomMin: inSolver ? simMin : fluid.min, uDomSize: inSolver ? simSize : fluid.domSize,
        uVoxel: simVoxel * (inSolver ? 1 : 1.2), uFxEdgeBottom: 1 - fluid.floor });
      const solve = (f) => { inSolver = true; try { return f(); } finally { inSolver = false; } };
      const rawStep = fluid.step.bind(fluid), rawReset = fluid.reset.bind(fluid);
      fluid.step = (t, dt, u) => solve(() => rawStep(t, dt, u));
      fluid.reset = () => solve(() => rawReset());
      const fingA = new Float32Array(112), fingB = new Float32Array(112);
      [...FINGERS].sort((a, b) => b.speed * b.r - a.speed * a.r).slice(0, 28).forEach((f, i) => {
        fingA.set([f.d[0], f.d[1], f.d[2], f.speed * 1.15], i * 4);
        fingB.set([f.k * 0.8, f.r * 1.05, f.birth * 0.6, f.droop], i * 4);
      });
      const vol = ctx.volume(fluid, {
        medium: {
          uDensity: 15.5, uViewS: VIEW, uTempRange: [1.0, 3.85], uKelvin: [860, 1900], uEmit: 5.5, uFlame: 1.0, uAge: 0, uCrust: [1.2, 0.09], uHot: 0, uSlope: 5.6, uSunSoft: 0, 
          uVFirePos: [0, 0.6, 0], uVFires: new Float32Array(28), uCore: [0, 0.4, 0, 0.3], uCoreI: [0, 0],
          uFingA: fingA, uFingB: fingB, uFingI: 0, uLate: 0, uGrow: [0, 0.42, 0, 1], uRoll: 0, uYoung: 1, uLag: 0,
        },
        params: {
          sunDir: SMOKE_SUN, sunColor: [5.0, 2.45, 1.2], skyColor: [0.23, 0.275, 0.36], groundColor: [0.1, 0.064, 0.042], g1: 0.6, g2: -0.15, phaseBlend: 0.32,
          detailScale: 0.85, detail: 0.62, erodeRef: 0.85, warp: 0.4, tempDetail: 0.85, fireScatter: 0.38, stepVoxels: 0.8, resolution: 0.64,
        },
      });
      vol.march = ctx.program(FIRE_MARCH, { name: 'explosion/march' });
      const sparks = ctx.particles({ count: ctx.pick({ low: 1100, medium: 1700, high: 2400, ultra: 3200 }), update: SPARK_UPDATE, look: SPARK_LOOK, fluid, shutter: 1 / 50, occlusion: 8, soft: 0.02 });
      const embers = ctx.particles({ count: ctx.pick({ low: 350, medium: 600, high: 900, ultra: 1300 }), update: EMBER_UPDATE, look: EMBER_LOOK, fluid, shutter: 1 / 35, occlusion: 9 });
      const grit = ctx.particles({ count: ctx.pick({ low: 500, medium: 900, high: 1500, ultra: 2200 }), update: GRIT_UPDATE, look: GRIT_LOOK, fluid, blend: 'alpha', hard: 0.3, shutter: 1 / 50, occlusion: 10, soft: 0.02 });
      const textures = bakeGround(G);
      const groundU = { uPeriod: GROUND_PERIOD, uPit: 0 };
      const world = ctx.world({
        preset: 'dusk', shadowRadius: 26, shadowCenter: [0, 0, -7],
        lightShadows: { slots: 1, size: 512 },
        sky: { sunDir: [-0.74, 0.13, -0.5], sun: [2.4, 1.1, 0.65], ambSky: [0.17, 0.2, 0.26], ambGround: [0.062, 0.047, 0.042],
          air: { haze: 1.35, dust: 1, warm: 0.9, elevation: 2.2, albedo: 0.25, gain: 0.42, tint: [1.03, 0.97, 1.02] }, weather: { kind: 'cumulus', cover: 0.33, seed: 10, high: 0.28 },
          ridge: [0.094, 0.018, 0.0, 0.6], ridgeSeed: 5, ridgeStyle: 'mesa', ridgeCol: [0.047, 0.028, 0.0185], ridgeLit: 1.05, fields: 0, forest: 0,
          clouds: 0.34, cloudSeed: 9, cloudType: 'stratocu', cloudScale: 1.6, cloudBank: 0.9, cirrus: 0.5, snow: 0,
          fog: [0.0035, 0.1, 0, 0.85], stars: 0, exposure: 1.15, plain: [0.075, 0.055, 0.04], plainB: [0.115, 0.085, 0.058] },
        materials: ['padconcrete'],
        terrain: { size: 500, inner: 12, height: HEIGHT, layers: { base: 'soil', patch: 'gravel', cliff: 'granite' }, splat: SPLAT, mod: GROUNDMOD, displace: DISPLACE, uniforms: groundU },
        rocks: { style: 'granite', layout: 'rubble', density: 0.8, stage: 13, seed: 5, place: [
          [-31, -47, 1.5], [-34, -50, 0.7], [23, -75, 2.0], [26, -72, 0.8], [-57, -74, 2.4],
          [56, -88, 1.6], [-7, -97, 1.2], [17, -43, 0.7], [39, -64, 1.1], [-44, -30, 0.9], [-46, -33, 0.5],
        ].map(([x, z, scale]) => ({ kind: 'boulder', pos: [x, z], scale })) },
        clutter: { center: [0, 0.5], radius: 10, count: 4200, size: [0.018, 0.1], stone: 'granite', stoneShare: 0.7, seed: 37, avoid: [[0, 0, 2.3]], mask: (x, z) => (Math.abs(x) < 6.7 && z > -6 && z < 13 ? 0.42 : 1) },
        props: {
          stage: 7, cover: null, emit: 0,
          place: [
            { kind: 'container', pos: [-15.5, -21], yaw: 0.3, color: [0.03, 0.13, 0.24] }, { kind: 'container', pos: [-15.5, 2.47, -21], yaw: 0.3, color: [0.33, 0.14, 0.035] }, { kind: 'container', pos: [-23, -34], yaw: -0.2, color: 'red' },
            { kind: 'container', pos: [15, -24], yaw: -1.0, color: 'olive' }, { kind: 'container', pos: [-19.5, 4], yaw: 1.48, color: 'grey' },
            { kind: 'container', pos: [17.5, 7], yaw: 1.66, color: 'red' }, { kind: 'container', pos: [-12.5, 15], yaw: -0.42, color: 'blue', stack: 2 }, { kind: 'container', pos: [8.5, 18], yaw: 0.18, color: 'olive' },
            { kind: 'container', pos: [31, -50], yaw: -0.7, color: 'grey' }, { kind: 'container', pos: [-35, -63], yaw: 0.5, color: 'blue' },
            { kind: 'tank', pos: [6.5, -22.5], yaw: 0.1, type: 'horizontal', color: [0.055, 0.17, 0.165] },
            { kind: 'pipe', pos: [0, 0], points: [[2.6, -13.4], [9.6, -19.5], [11.2, -31.5], [17, -45], [24, -60]], radius: 0.24, height: 0.62, color: 'grey' },
            { kind: 'barrier', pos: [-8.7, -7.5], yaw: 0.25, style: 'plain' }, { kind: 'barrier', pos: [-6.6, -8.3], yaw: -0.06, style: 'hazard' },
            { kind: 'barrier', pos: [-4.6, -9.2], yaw: -0.42, style: 'plain' }, { kind: 'barrier', pos: [7.7, -6.3], yaw: -1.22, style: 'hazard' },
            { kind: 'barrier', pos: [10.4, 0.6], yaw: -1.36, style: 'hazard' }, { kind: 'barrier', pos: [8.3, 0.27, -9.2], yaw: -0.85, tilt: [1.52, 0], style: 'plain' },
            { kind: 'barrier', pos: [-11.4, 0.5], yaw: 1.3, count: 3, style: 'hazard', ragged: 0.5 },
            { kind: 'barrel', pos: [-6.4, -10.4], type: 'steel', count: 5, color: 'orange', toppled: 0.25 }, { kind: 'barrel', pos: [13.2, -13.4], type: 'steel', count: 4, color: 'grey', toppled: 0.3 },
            { kind: 'crate', pos: [-10.3, -9.8], yaw: 0.5, stack: 2, variant: 1 }, { kind: 'crate', pos: [-11.7, -8.5], yaw: -0.2, variant: 0 },
            { kind: 'crate', pos: [4.0, -10.2], yaw: -0.5, stack: 2, variant: 0 }, { kind: 'crate', pos: [5.4, -11.0], yaw: 0.2, variant: 2 },
            { kind: 'container', pos: [11.2, -12.6], yaw: -0.95, color: 'green', open: true },
            { kind: 'tank', pos: [-18.4, -8.5], yaw: 0.4, type: 'vertical', color: 'grey' }, { kind: 'barrel', pos: [8.9, -12.2], type: 'steel', count: 3, color: 'red' },
            { kind: 'fence', pos: [0, 0], type: 'wire', path: [[-44, -14], [-13.6, -38.4]], height: 1.6 },
            { kind: 'fence', pos: [0, 0], type: 'wire', path: [[-4.8, -43], [20, -56], [48, -78]], height: 1.6 },
          ],
        },
        trees: { species: { juniper: 1, snag: 0.1 }, inner: 24, radius: 150, spacing: 6.5, coverage: 0.22, seed: 4, mask: (x, z) => (inView(x, z) ? 0 : farClear(x, z)) },
        grass: { species: 'savanna', density: 0.46, height: 0.62, dryness: 0.85, sparse: 0.05, follow: false, radius: 60, clearing: 3, vary: 0.8, stands: 0.25,
          mask: (x, z) => (onRoad(x, z) < 2.3 ? 0 : z < -12.2 || Math.abs(x) > 8.6 || z > 15 ? 1
            : Math.abs(Math.abs(x) - 6.85) < 0.25 || Math.abs(z + 6.15) < 0.22 ? 0.35 : hugs(x, z) ? 0.7 : 0) },
        plants: { set: { sage: 0.09, deadshrub: 0.045, forbs: 0.05 }, maxDist: 70, mask: (x, z) => (onRoad(x, z) > 2.6 && (z < -12.6 || Math.abs(x) > 9.2 || z > 15) ? 1 : 0) },
      });
      for (const r of world.rocks.placed.filter((r) => Math.hypot(r.x - 19.4, r.z + 16.87) < 1.2)) world.rocks.remove(r);
      G.destroyTexture(world.shadow.depth);
      world.shadow = new FX.SunShadow(G, { size: 1536 });
      world.fluid = fluid;
      world.lightGain = 2.9;
      const env = ctx.environment(world.defines + PROPENV);
      const debrisProg = ctx.program(DEBRIS_FS, { vs: DEBRIS_VS, name: 'explosion/debris' });
      const chunks = [tornShell(63, 0.72, 0, 0.45), tornShell(84, 0.6, 0.62, 0.5), bentPlate(91, 0.3), tornShell(149, 0.55, 0, 0.55)].map((g) => ctx.mesh(g, { attribs: [4, 4, 4], max: DEBRIS }));
      const splinterMeshes = [131, 517].map((seed) => ctx.mesh(splinterGeometry(seed), { attribs: [4, 4, 4], max: SPLINTERS }));
      const setProg = ctx.program(world.defines + SET_FS, { vs: SET_VS, name: 'explosion/set' });
      const farSet = makeFarSet((x, z) => world.heightAt(x, z)), rubble = makeRubble();
      const spillP = new Float32Array(9), spillC = new Float32Array(9);
      farSet.spill.forEach((sp, i) => { spillP.set(sp.pos, i * 3); spillC.set(sp.color, i * 3); });
      const setMesh = (geo, list) => {
        const m = ctx.mesh(geo, { attribs: [4, 4, 4], max: Math.max(list.length, 1) });
        list.forEach((b, i) => m.data.set([b.c[0], b.c[1], b.c[2], b.mat, b.s[0], b.s[1], b.s[2], b.tint, b.q[0], b.q[1], b.q[2], b.q[3]], i * 12));
        m.count = list.length;
        return m;
      };
      const farMeshes = [setMesh(FX.geom.box(), farSet.boxes), setMesh(cylinderGeometry(), farSet.cyls), setMesh(cylinderGeometry(48), farSet.rounds)];
      const ejecta = makeEjecta();
      const sites = wreckSites(ejecta);
      const heap = (x, z, R, n, delay, fly, seed) => {
        const hr = FX.rng(seed);
        for (let k = 0; k < n; k++) {
          const a = hr() * 6.28, r = R * Math.sqrt(hr()), len = (0.022 + 0.07 * hr() * hr()) * (0.6 + R * 3);
          const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
          const tip = hr() < 0.3 ? 0.25 + 0.4 * hr() : (hr() - 0.5) * 0.18;
          rubble.planks.push({ c: [px, 0.012 + Math.sin(Math.abs(tip)) * len * 0.9 + 0.014 * hr(), pz], s: [len / 0.6, 0.018 + 0.014 * hr(), 0.016 + 0.016 * hr()], mat: 10,
            tint: hr() < 0.7 ? 0.05 : 0.4 + 0.4 * hr(), q: qMul(qAxis([0, 1, 0], hr() * 6.28), qAxis([0, 0, 1], tip)),
            from: [x * 0.6 + (px - x), z * 0.6 + (pz - z)], delay: delay + 0.03 * hr(), fly, hop: 0.03 + 0.05 * hr(), turns: 0.6 + 2 * hr(), axis: v3.norm([hr() - 0.5, 1, hr() - 0.5]) });
        }
      };
      sites.forEach((s, i) => heap(s.p[0], s.p[2], 0.16 * (0.6 + 0.5 * s.size), 7, s.t - 0.22, 0.22, 5200 + i));
      rubble.burn.forEach((w, i) => { if (w.flame > 0) heap(w.x, w.z, 0.13 * (0.6 + 0.6 * w.size), 5, w.ref.delay, w.ref.fly, 5300 + i); });
      const planks = rubble.planks.map((p) => ({ ...p, s: [p.s[0] * 0.6, p.s[1] * 4, p.s[2] * 3] }));
      const plates = rubble.slabs.filter((b) => b.mat !== 6), rods = rubble.slabs.filter((b) => b.mat === 6);
      const rubbleSets = [
        { mesh: setMesh(slabGeometry(), plates), list: plates },
        { mesh: setMesh(rodGeometry(), rods), list: rods },
        ...[11, 23, 37].map((seed, k) => {
          const list = rubble.stones.filter((_, i) => i % 3 === k);
          return { mesh: setMesh(rubbleGeometry(seed), list), list };
        }),
        { mesh: setMesh(splinterGeometry(), planks), list: planks },
      ];
      const flung = makeFlung(), flungMesh = ctx.mesh(rubbleGeometry(41), { attribs: [4, 4, 4], max: Math.max(flung.length, 1) });
      const hazeProg = ctx.program(HAZE, { name: 'explosion/haze' });
      const mirrorProg = ctx.program(MIRROR, { name: 'explosion/mirror' });
      const puffProg = ctx.program(PUFF_FS, { vs: PUFF_VS, name: 'explosion/puffs' });
      const flameProg = ctx.program(FLAME_FS, { vs: FLAME_VS, name: 'explosion/flames' });
      const quad = { positions: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), normals: new Float32Array(12), indices: new Uint16Array([0, 1, 2, 0, 2, 3]) };
      const puffMesh = ctx.mesh(quad, { attribs: [4, 4, 4, 4], max: PUFF_MAX });
      const flameMesh = ctx.mesh(quad, { attribs: [4, 4, 4], max: FLAME_MAX });
      const trails = ctx.segments(2048);

      const emberSrc = new Float32Array(48).fill(-1);
      [...CRATER.map(([x, z]) => [x, 0.1, z, 1.0]),
        ...sites.map((s) => [s.p[0], 0.06, s.p[2], s.t + 0.2]),
        [CAN.end[0], 0.16, CAN.end[2], CAN.t1 + CAN.t2 + 0.1],
        ...rubble.burn.filter((w) => w.flame > 0.7).map((w) => [w.x, 0.06, w.z, w.ref.delay + w.ref.fly + 0.3]),
      ].slice(0, 12).forEach((s, i) => emberSrc.set(s, i * 4));
      const share = ctx.pick({ low: 0.45, medium: 0.7, high: 1, ultra: 1.2 });
      const puffs = makePuffs(ejecta, share, sites);
      const uProp = new Float32Array(NP * 4), uTilt = new Float32Array(NP * 4), uPivot = new Float32Array(NP * 4), uBound = new Float32Array(NP * 4);
      const uFires = new Float32Array(NFIRES * 4), uRub = new Float32Array(NRUB * 4), uPlume = new Float32Array(28);
      const uFirePos_ = new Float32Array(NFIRES * 3), uFireCol_ = new Float32Array(NFIRES * 3);
      let debris = makeDebris(), splinters = makeSplinters();
      const dPos = new Float32Array(DEBRIS * 4), dPrev = new Float32Array(DEBRIS * 4), dBound = new Float32Array(4);
      const sPos = new Float32Array(DEBRIS * 4), sPrev = new Float32Array(DEBRIS * 4), sBound = new Float32Array(4);
      const order = [];
      const flames = [];

      const moveChunk = (d, tau, dt, restitution) => {
        if (tau < d.start) return false;
      if (d.rest) {
        if (d.q) {
          const long = qRot(d.q, [1, 0, 0]);
          d.q = qSlerp(d.q, qAxis([0, 1, 0], Math.atan2(-long[2], long[0])), Math.min(1, 16 * dt));
        }
        return false;
      }
        d.v[1] -= 9.81 * dt;
        d.v = v3.scale(d.v, Math.exp(-(0.3 + 0.006 / Math.max(d.size, 0.006)) * dt));
        const was = d.p, room = d.size * (d.plank ? 1.8 : 0.9);
        d.p = v3.add(d.p, v3.scale(d.v, dt));
        d.angle += d.spin * dt;
        if (setGap(d.p) < room && setGap(was) >= room) {
          const g = setGap(was), n = v3.norm([0, 1, 2].map((k) => setGap(was.map((x, j) => x + (j === k ? 0.01 : 0))) - g));
          d.p = was;
          d.v = v3.scale(v3.add(d.v, v3.scale(n, -1.35 * Math.min(v3.dot(d.v, n), 0))), 0.7);
        }
        const floor = d.size * (d.plank ? 0.14 : 0.5);
        if (d.q) {
          const long = qRot(d.q, [1, 0, 0]);
          d.q = qSlerp(d.q, qAxis([0, 1, 0], Math.atan2(-long[2], long[0])), Math.min(1, 16 * dt));
        }
        if (d.p[1] < floor && d.v[1] < 0) {
          if (!d.q) d.q = qAxis(d.axis, d.angle);
          d.p[1] = floor;
          d.v = [d.v[0] * 0.45, -d.v[1] * restitution, d.v[2] * 0.45];
          d.spin *= 0.4;
          if (v3.len(d.v) < 0.5) d.rest = true;
        }
        return true;
      };
      const stepDebris = (tau, dt) => {
        debris.forEach((d, i) => {
          const prev = d.p.slice();
          const active = moveChunk(d, tau, dt, 0.25);
          const cooled = d.heat * Math.exp(-Math.max(tau, 0) * 0.85);
          const moving = active && v3.len(d.v) > 0.8 && tau < 2.6;
          dPos.set([...d.p, moving ? d.trail * (1 - FX.smoothstep(1.4, 2.6, tau)) : 0], i * 4);
          dPrev.set([...prev, cooled], i * 4);
        });
        const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        let pad = 0;
        for (let i = 0; i < DEBRIS; i++) {
          if (dPos[i * 4 + 3] <= 0) continue;
          for (let a = 0; a < 3; a++) {
            lo[a] = Math.min(lo[a], dPos[i * 4 + a], dPrev[i * 4 + a]);
            hi[a] = Math.max(hi[a], dPos[i * 4 + a], dPrev[i * 4 + a]);
          }
          pad = Math.max(pad, dPos[i * 4 + 3]);
        }
        if (hi[0] < lo[0]) dBound.set([0, 0, 0, -1]);
        else dBound.set([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + pad + 0.3]);
        splinters.forEach((d) => moveChunk(d, tau, dt, 0.3));
      };

      const instanceChunks = (mesh, list, tau, pick, lag = 0) => {
        let n = 0;
        list.forEach((d, i) => {
          if (!pick(i) || tau < d.start) return;
          const s = Math.sin(d.angle / 2);
          const vel = d.rest ? [0, 0, 0] : d.v;
          const q = d.q || [d.axis[0] * s, d.axis[1] * s, d.axis[2] * s, Math.cos(d.angle / 2)];
          mesh.data.set([d.p[0] + vel[0] * lag, d.p[1] + vel[1] * lag, d.p[2] + vel[2] * lag, d.size, ...q, d.heat * Math.exp(-tau * 0.5) + (d.painted ? 10 : 0), ...vel], n * 12);
          n++;
        });
        return n;
      };

      const gatherPuffs = (tau, eye) => {
        order.length = 0;
        for (const p of puffs) {
          const age = tau - p.born;
          if (age <= 0 || age >= p.life) continue;
          const u = age / p.life;
          let x, y, z, r, a, heat = 0, tint, axis = null, half = 0;
          if (p.kind === 0) {
            const run = 1 - Math.exp(-2.4 * age);
            const c = Math.cos(p.az), s = Math.sin(p.az);
            const toward = Math.max(s, 0);
            const along = p.along + (p.far - p.along) * run * (1 - 0.45 * toward);
            const side = p.side * (1 + 1.4 * run);
            x = c * along - s * side; z = s * along + c * side;
            const lead = FX.sat((along - 0.4) / 2.2);
            y = 0.04 + p.h * (1 - Math.exp(-3.2 * age)) * (0.15 + 0.85 * lead) + 0.05 * age;
            x += 0.1 * age;
            x *= 1.44; z *= 1.44;
            r = 1.24 * (p.size + p.grow * (1 - Math.exp(-2.0 * age)) + 0.04 * age);
            a = 0.82 * p.alpha * Math.min(1, age / 0.05) * Math.pow(1 - u, 1.6) * (1 - 0.66 * toward) / (1 + 1.3 * Math.max(age - 0.45, 0))
              * (1 - (0.4 + 0.6 * toward) * FX.smoothstep(0.7, 1.6, age));
            a *= 1 - 0.6 * FX.smoothstep(0.45, 0.95, tau) * FX.smoothstep(1.9, 2.9, Math.hypot(x, z));
            const dim = 1 / (1 + 0.6 * Math.max(age - 0.6, 0));
            const pale = 1 - FX.smoothstep(0.35, 0.9, tau);
            tint = [(FX.lerp(0.092, 0.15, pale) + 0.028 * p.warm) * dim, FX.lerp(0.066, 0.114, pale) * dim, (FX.lerp(0.046, 0.084, pale) - 0.007 * p.warm) * dim, 1];
            axis = [c, 0.45, s]; half = 0.005 + 0.035 * (p.far - p.along) * Math.exp(-2.4 * age);
          } else if (p.kind === 1) {
            const slow = 1 - Math.exp(-1.6 * age);
            const k = Math.min(1, age * 1.7) * (0.07 + 0.05 * age);
            const along = p.born * 19;
            x = p.base[0] + p.drift[0] * slow * 0.42 + 0.1 * age + k * Math.sin(along + p.curl[0] * 0.15 + age * 2.1);
            y = Math.max(p.base[1] + p.drift[1] * slow * 0.3 + 0.17 * age + k * Math.sin(along * 1.3 + 2.0 + age * 1.7), 0.04);
            z = p.base[2] + p.drift[2] * slow * 0.42 + k * Math.sin(along * 0.8 + 4.0 - age * 1.9);
            r = p.size + p.grow * (1 - Math.exp(-2.4 * age)) + 0.035 * age;
            a = 0.6 * p.alpha * Math.min(1, age / 0.025) * Math.pow(1 - u, 1.4) * (1 - 0.45 * Math.min(1, age / 0.8)) * Math.exp(-Math.max(age - 0.45, 0) * 1.5);
            heat = p.head * Math.exp(-age * 11);
            tint = [0.032, 0.028, 0.026, 0.6];
            axis = p.axis; half = p.half * (1 - 0.6 * Math.min(1, age / 0.9));
          } else if (p.kind === 3) {
            const run = (1 - Math.exp(-2.6 * age)) / 2.6;
            x = p.base[0] + p.vel[0] * run + 0.09 * age;
            y = Math.max(p.base[1] + p.vel[1] * run - 0.11 * age * age, 0.05);
            z = p.base[2] + p.vel[2] * run;
            r = p.size + p.grow * (1 - Math.exp(-2.2 * age)) + 0.03 * age;
            a = p.alpha * Math.min(1, age / 0.04) * (1 - u) * (1 - u) / (1 + 0.8 * age);
            tint = [0.15 + 0.025 * p.warm, 0.126, 0.104, 0.95];
            if (p.base[0] * p.base[0] + p.base[2] * p.base[2] > 64) { heat = -1; a *= 0.62; axis = v3.norm([p.vel[0] + 0.5, 0.25 * p.vel[1], p.vel[2]]); half = r * 1.6; r *= 0.55; }
          } else if (p.kind === 5) {
            const settle = 1 - Math.exp(-0.7 * age);
            x = p.base[0] + p.drift[0] * settle * 0.3 + 0.2 * age;
            y = p.base[1] + 0.05 * age * (1 + p.drift[1]);
            z = p.base[2] + p.drift[2] * settle * 0.3;
            r = p.size + p.grow * settle;
            a = p.alpha * Math.min(1, age / 1.1) * Math.pow(1 - u, 1.5) * (0.3 + 0.7 * FX.smoothstep(0.8, 1.9, Math.hypot(x - POOL_AT[0], z - POOL_AT[1])));
            tint = [0.13, 0.096, 0.07, 0.9];
          } else if (p.kind === 4) {
            x = p.base[0] + p.drift[0] * age * 0.2 + 0.08 * age;
            y = p.base[1] + age * (0.3 + 0.16 * p.drift[1]) + 0.04;
            z = p.base[2] + p.drift[2] * age * 0.2;
            r = p.size + p.grow * u;
            a = p.alpha * Math.min(1, age / 0.18) * (1 - u);
            tint = [0.22, 0.22, 0.25, 0.8];
          } else {
            const sway = 0.11 * Math.min(age, 1.6);
            x = p.base[0] + p.drift[0] * age * 0.09 + 0.14 * age * age * 0.5 + sway * Math.sin(p.born * 3.1 - age * 0.7 + p.base[0] * 5.0);
            y = p.base[1] + age * (0.46 + 0.12 * p.drift[1]);
            z = p.base[2] + p.drift[2] * age * 0.09 + sway * Math.sin(p.born * 2.3 + age * 0.9 + p.base[2] * 7.0);
            r = p.size + p.grow * u + 0.03 * age;
            a = p.alpha * Math.min(1, age / 0.25) * (1 - u) * (1 - u) * FX.smoothstep(0.9, 2.0, tau);
            heat = 0.14 * Math.exp(-age * 6);
            tint = [0.14, 0.13, 0.125, 0.72];
          }
          a *= FX.smoothstep(0.03, 0.15, tau);
          if (a < 0.004) continue;
          order.push({ d: (x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2, x, y, z, r, a, rot: p.kind === 0 ? p.rot : p.rot + p.spin * age, seed: p.seed, heat, tint, axis, half });
        }
        order.sort((q, w) => w.d - q.d);
        const n = Math.min(order.length, PUFF_MAX), skip = order.length - n;
        for (let i = 0; i < n; i++) {
          const q = order[i + skip];
          const ax = q.axis;
          puffMesh.data.set([q.x, q.y, q.z, q.r, q.a, q.rot, q.seed, q.heat, q.tint[0], q.tint[1], q.tint[2], q.tint[3] || 0, ax ? ax[0] : 0, ax ? ax[1] : 0, ax ? ax[2] : 0, ax ? q.half : 0], i * 16);
        }
        return n;
      };
      const drawSprites = (f, mesh, prog, count, uniforms) => {
        if (!count) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.ibuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.data, 0, count * mesh.stride);
        G.bind(f.transparent());
        G.setState({ blend: 'premult' });
        G.use(prog, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uCamRight: f.camera.right, uCamUp: f.camera.upVec, uTime: f.time, ...uniforms });
        gl.bindVertexArray(mesh.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, mesh.indexType, 0, count);
        gl.bindVertexArray(null);
        G.setState({});
      };

      const gatherFlames = (tau) => {
        flames.length = 0;
        uFires.fill(0);
        const push = (p, w, axis, h, seed, I, speed, stiff = 0.42) => {
          if (I > 0.02 && h > 0.01 && flames.length < FLAME_MAX) flames.push([p[0], p[1], p[2], w, axis[0], axis[1], axis[2], h, seed, I, speed, stiff]);
        };
        const flick = (s, k) => 0.72 + 0.28 * FX.noise1(tau * s + k * 9.1, 41);
        const grow = FX.smoothstep(0.95, 2.5, tau), die = Math.exp(-Math.max(tau - 5.5, 0) * 0.045);
        const puffing = 1 + 0.16 * Math.sin(tau * 8.4 + 1.6 * Math.sin(tau * 2.3));
        if (grow > 0.01) POOL.forEach(([x, z, w, tall, ph], k) => {
          const surge = 0.45 + 0.75 * FX.sat(0.5 + 1.1 * FX.noise1(tau * (1.6 + 0.29 * (k % 5)) + ph, 39));
          const h = 1.02 * tall * grow * die * surge * puffing * (0.85 + 0.22 * flick(3.1 + 0.3 * (k % 7), ph));
          const lean = v3.norm([0.24 + 0.5 * FX.noise1(tau * 2.1 + ph, 34), 1, 0.34 * FX.noise1(tau * 1.7 + ph, 35)]);
          const ox = FX.noise1(tau * 0.8 + ph, 32) * 0.05, oz = FX.noise1(tau * 0.7 + ph, 33) * 0.04;
          push([x + ox, 0.0, z + oz], w * (0.9 + 0.45 * grow), lean, h, ph, Math.min(1, grow * 1.4) * die, 2.1 + 0.15 * (k % 4), 0.5);
        });
        const light = grow * die * puffing;
        uFires.set([POOL_AT[0] + 0.1 * FX.noise1(tau * 4.3, 63), 0.42 + 0.07 * FX.noise1(tau * 5.1, 64), POOL_AT[1] + 0.12 + 0.08 * FX.noise1(tau * 3.7, 65), 1.15 * light * (0.88 + 0.24 * flick(7.0, 2.3))], 0);
        rubble.burn.forEach((w, i) => {
          if (!w.flame) return;
          const since = tau - (w.ref.delay + w.ref.fly);
          if (since <= 0) return;
          const s = FX.smoothstep(0.05, 0.9 + 0.12 * (i % 4), since) * Math.exp(-Math.max(tau - 4.0 - 1.3 * (i % 3), 0) * 0.16);
          w.licks.forEach((l, k) => {
            const ph = 120 + i * 4.9 + k * 2.3;
            const along = l.at + 0.025 * FX.noise1(tau * 0.7 + ph, 44);
            const surge = 0.35 + 0.85 * FX.sat(0.5 + 1.2 * FX.noise1(tau * (1.8 + 0.37 * k) + ph, 45));
            const h = (0.18 + 0.24 * w.size) * l.tall * s * surge * (0.8 + 0.3 * flick(5.0 + k, ph)) * w.flame;
            const lean = v3.norm([0.24 + 0.34 * FX.noise1(tau * 2.2 + ph, 46) + (k % 3 - 1) * 0.3, 1, 0.22 * FX.noise1(tau * 1.7 + ph, 47)]);
            push([w.x + w.dir[0] * along - w.dir[2] * l.side, 0.02 + 0.03 * (k % 3 === 1 ? 1 : 0), w.z + w.dir[2] * along + w.dir[0] * l.side],
              (0.032 + 0.036 * w.size) * l.wide * (0.6 + 0.4 * Math.min(1, l.tall)) * (0.5 + 0.5 * w.flame), lean, h, ph, Math.min(1, s * 1.6) * 0.85, 1.6 + 0.21 * k, 0.6);
          });
          if (i === 0 || i === 4 || i === 7) uFires.set([w.x, 0.22, w.z, 0.42 * w.flame * s * flick(9.0, i + 2)], (i === 0 ? 3 : i === 4 ? 5 : 6) * 4);
        });
        if (grow > 0.01) RUNS.forEach((run, ri) => run.slice(1).forEach(([x, z], j) => {
          const ph = 300 + ri * 17 + j * 3.1;
          const surge = 0.3 + 0.95 * FX.sat(0.5 + 1.1 * FX.noise1(tau * (1.9 + 0.3 * (j % 3)) + ph, 53));
          const tall = [0.13, 0.06, 0.17, 0.08, 0.05][(j + ri * 2) % 5];
          push([x + FX.noise1(tau * 0.6 + ph, 54) * 0.03, 0.0, z], 0.03 + 0.012 * (j % 2), v3.norm([0.3 + 0.3 * FX.noise1(tau * 2.0 + ph, 55), 1, 0]), tall * grow * die * surge, ph, 0.8 * grow * die, 1.6, 0.6);
        }));
        sites.forEach((site, i) => {
          const since = tau - site.t;
          if (since <= 0) return;
          const s = FX.smoothstep(0, 0.45, since) * Math.exp(-Math.max(tau - 3.2, 0) * (i ? 0.14 : 0.07)) * site.heat;
          for (let k = 0; k < 3; k++) {
            const ph = 40 + i * 5.7 + k * 1.9;
            const tall = [1.0, 0.55, 0.75, 0.4, 0.62][k];
            const h = 0.52 * tall * s * site.size * (0.6 + 0.65 * flick(4.6 + 0.8 * k, ph));
            const lean = v3.norm([0.24 + 0.26 * FX.noise1(tau * 2.1 + ph, 36), 1, 0.2 * FX.noise1(tau * 1.6 + ph, 37)]);
            push([site.p[0] + Math.cos(k * 2.6 + i) * 0.1 * (k > 0 ? 1 : 0), 0.015, site.p[2] + Math.sin(k * 2.6 + i) * 0.08 * (k > 0 ? 1 : 0)], (0.042 + 0.036 * tall) * site.size, lean, h, ph, Math.min(1, s * 1.4) * 0.85, 1.8 + 0.2 * k, 0.5);
          }
          uFires.set([site.p[0], 0.2, site.p[2], 0.55 * s * site.size * flick(9.0, i + 7)], (1 + i) * 4);
        });
        const cs = tau - (CAN.t1 + CAN.t2);
        if (tau > 0.04) {
          const pose = CAN.pose(tau - 0.02);
          if (cs <= 0) {
            for (let k = 0; k < 4; k++) {
              const p0 = CAN.pose(Math.max(tau - 0.02 - 0.02 * k, 0)).p, p1 = CAN.pose(Math.max(tau - 0.02 - 0.02 * (k + 1), 0)).p;
              const back = v3.norm(v3.add(v3.sub(p1, p0), [0, 0.03, 0]));
              push(p0, 0.09 - 0.012 * k, back, (0.48 - 0.05 * k) * Math.min(1, tau * 8), 77 + k * 5.1, 1.0 - 0.14 * k, 3.4, 0.6);
            }
          } else {
            const s = Math.exp(-Math.max(tau - 3.0, 0) * 0.08);
            const spout = v3.add(pose.p, qRot(pose.q, [0.168, 0.178, 0]));
            [[spout, 0.03, 0.26], [v3.add(pose.p, [-0.03, 0.088, -0.02]), 0.05, 0.3], [v3.add(pose.p, [0.05, 0.086, -0.035]), 0.036, 0.2], [v3.add(spout, [0.02, -0.02, -0.01]), 0.022, 0.13]].forEach(([at, w, h], k) => {
              const ph = 80 + k * 3.3;
              push(at, w, v3.norm([0.22 + 0.2 * FX.noise1(tau * 2 + ph, 38), 1, 0]), h * s * (0.66 + 0.55 * flick(7.0 + k, ph)), ph, 0.85 * s, 2.0 + 0.2 * k);
            });
          }
          uFires.set([pose.p[0], pose.p[1] + 0.2, pose.p[2], 0.38 * flick(8.0, 3) * Math.exp(-Math.max(tau - 3.0, 0) * 0.08)], 4 * 4);
        }
        [sites[0] && [sites[0].p[0], sites[0].p[2], sites[0].t + 0.85, 1], [CAN.end[0], CAN.end[2], CAN.t1 + CAN.t2 + 0.6, 4]].forEach((c, ci) => {
          if (!c) return;
          const [x, z, at, lampK] = c, since = tau - at;
          if (since <= 0 || since > 1.2) return;
          const k = FX.smoothstep(0, 0.06, since) * Math.exp(-since * 3.2);
          for (let j = 0; j < 4; j++) {
            const ph = 210 + ci * 11 + j * 2.7;
            const lean = v3.norm([0.2 + 0.4 * FX.noise1(since * 5 + ph, 51) + (j - 1.5) * 0.4, 1, 0.45 * FX.noise1(since * 4 + ph, 52)]);
            push([x + (j - 1.5) * 0.06, 0.01, z + (j % 2) * 0.06], 0.055 + 0.022 * (j % 3), lean, (0.2 + 0.62 * [1, 0.55, 0.8, 0.4][j]) * k * (1 + 0.9 * since), ph, Math.min(1, 1.7 * k), 2.8, 0.5);
          }
          uFires[lampK * 4 + 3] += 0.55 * k;
        });
        ejecta.forEach((e, i) => {
          const s = tau - e.birth;
          if (i % 3 !== 1 || s <= 0.03 || s >= Math.min(e.hit, 1.3) || ejectaPos(e, s)[1] < 1.7) return;
          const life = FX.smoothstep(0.03, 0.08, s) * (1 - FX.smoothstep(0.7, 1.3, s)) * Math.min(1, e.heat);
          const size = 0.6 + 0.8 * FX.sat(0.5 + FX.noise1(i * 7.7, 65));
          for (let k = 0; k < 2; k++) {
            const p0 = ejectaPos(e, Math.max(s - 0.014 * k, 0)), p1 = ejectaPos(e, Math.max(s - 0.014 * (k + 1), 0));
            const back = v3.norm(v3.add(v3.sub(p1, p0), [0, 0.012 + 0.008 * k, 0]));
            push(p0, (0.04 - 0.01 * k) * size, back, (0.3 - 0.08 * k) * size * life * (0.75 + 0.5 * flick(9.0 + k, i * 3.1 + k)), 600 + i * 5.3 + k * 2.1, 0.85 * life, 3.2, 0.6);
          }
        });
        for (let i = 1; i < NFIRES; i++) {
          const k = uFires[i * 4 + 3];
          if (k <= 0.02 || flames.length >= FLAME_MAX) continue;
          const s = Math.min(1, k * 4.5) * FX.smoothstep(0.5, 1.4, tau);
          if (s > 0.03) flames.push([uFires[i * 4], uFires[i * 4 + 1] + 0.04, uFires[i * 4 + 2], 0.1 + 0.05 * Math.min(1, k * 2), 1.0, 0.72, 0.1, 1.5, 200 + i * 13.7, 0.5 * s, 1.5, -1]);
        }
        for (let i = 0; i < flames.length; i++) flameMesh.data.set(flames[i], i * 12);
        return flames.length;
      };

      const drawTrails = (f, tau) => {
        trails.clear();
        for (const e of ejecta) {
          const s = tau - e.birth;
          if (s <= 0) continue;
          const cool = e.heat * Math.exp(-s * 1.1) * FX.smoothstep(0.04, 0.14, s) * (e.size < 0.95 ? 0.45 : 1);
          if (s >= e.hit + 0.3 || cool <= 0.02) continue;
          let prev = ejectaPos(e, s);
          const n = 8, dur = f.capture && f.samples > 1 ? 0.012 : 0.024;
          const fade = s > e.hit ? 1 - (s - e.hit) / 0.3 : 1;
          for (let j = 1; j <= n; j++) {
            const sj = s - (j / n) * dur;
            if (sj < 0) break;
            const p = ejectaPos(e, sj);
            const k = 1 - j / (n + 1);
            const hot = cool * fade * Math.pow(k, 1.5) * (0.92 + 0.16 * FX.noise1(sj * 40 + e.wob[1] * 10, 5));
            const rad = 0.0085 * e.size * (0.25 + 0.75 * k);
            trails.push(prev, p, rad, rad * 0.9, [3.2 * hot, 1.2 * hot * (0.35 + 0.65 * k), 0.22 * hot * k * k], j < 2 ? 1.4 : 0);
            prev = p;
          }
        }
        trails.draw(f, { soft: 0.06, haloGain: 0.045, minPx: 0.9 });
      };

      const fireCentre = (tau) => [Math.min(Math.max(tau - 0.8, 0) * 0.14, 0.7) * VIEW[0], (0.5 + 2.1 * (1 - Math.exp(-Math.max(tau, 0) * 0.75))) * VIEW[1], 0];
      const fireColour = (tau) => {
        if (tau <= 0) return [0, 0, 0];
        const k = FX.pulse(tau, 0.0, 0.08, 0.95) + 0.04 * Math.exp(-Math.max(tau - 1, 0) * 0.12) * (1 + 0.3 * FX.noise1(tau * 9, 11)) * FX.smoothstep(0.8, 1.6, tau);
        return [8 * k, 3.2 * k, 0.9 * k];
      };
      const LIGHT = [[0.004, 0], [0.03, 540], [0.2, 440], [0.5, 365], [0.9, 165], [1.5, 62], [2.5, 22], [4.0, 9], [6.0, 5], [9.0, 4]];
      const fireLevel = (tau) => {
        if (tau <= LIGHT[0][0]) return 0;
        for (let i = 1; i < LIGHT.length; i++) {
          const [t0, v0] = LIGHT[i - 1], [t1, v1] = LIGHT[i];
          if (tau < t1) return v0 > 0 ? v0 * Math.pow(v1 / v0, (tau - t0) / (t1 - t0)) : v1 * (tau - t0) / (t1 - t0);
        }
        return LIGHT[LIGHT.length - 1][1];
      };
      const lampGain = (tau) => FX.lerp(7.3, 2.0, FX.smoothstep(1.2, 2.8, tau));
      const keyLight = (tau) => {
        const L = fireLevel(tau);
        if (L <= 0) return [0, 0, 0];
        const f = L / lampGain(tau) * (1 + 0.12 * FX.noise1(tau * 13, 21)), k = roar(tau);
        return [f, f * FX.lerp(0.44, 0.385, k), f * FX.lerp(0.13, 0.095, k)];
      };
      const roar = (tau) => FX.smoothstep(0.15, 0.6, tau) * (1 - FX.smoothstep(1.1, 2.1, tau));
      const flashLight = (tau) => {
        if (tau <= 0.004) return [0, 0, 0];
        const k = 220 * Math.exp(-tau * 12);
        return [k, k * 0.82, k * 0.6];
      };
      const ledLevel = (tau) => {
        if (tau > 0.004) return 0;
        const t = tau + T0;
        if (tau > -0.09) return 1.2;
        return (3.2 * t + 7.5 * t * t) % 1 < 0.34 ? 1 : 0.05;
      };

      return {
        fluid,
        reset() {
          world.reset();
          fluid.reset();
          sparks.reset();
          embers.reset();
          grit.reset();
          vol.reset();
          debris = makeDebris();
          splinters = makeSplinters();
          dPos.fill(0);
          dPrev.fill(0);
        },
        step(t, dt) {
          const tau = t - T0;
          const calm = FX.smoothstep(1.1, 3.0, tau);
          const phase = 0.72 * t + 6.2 * (1 - Math.exp(-Math.max(tau, 0) / 0.95)) + 1.1 * FX.smoothstep(1.0, 3.4, tau);
          fluid.params.restPeriod = t > 1e-6 ? t / phase : 1.4;
          fluid.params.vorticity = FX.lerp(13, 3.5, FX.smoothstep(0.15, 1.1, tau)) + 2.5 * FX.smoothstep(2.8, 4.2, tau);
          fluid.params.turbulence = FX.lerp(2.0, 0.6, calm);
          fluid.params.buoyancy = FX.lerp(1.3, 1.56, FX.smoothstep(0.2, 0.7, tau)) * (1 - 0.5 * FX.smoothstep(2.0, 4.0, tau));
          fluid.params.damping = FX.lerp(0.55, 0.62, calm);
          fluid.params.maxSpeed = tau > -dt && tau < 0.15 ? 25 : 11;
          const sub = tau > -dt && tau < 0.15 ? 3 : 1;
          world.step(t, dt);
          stepDebris(tau, dt);
          for (let i = 0; i < DEBRIS * 4; i++) { const a = i % 4; sPos[i] = dPos[i] / (a < 3 ? VIEW[a] : VIEW[0]); sPrev[i] = a < 3 ? dPrev[i] / VIEW[a] : dPrev[i]; }
          for (let a = 0; a < 4; a++) sBound[a] = a < 3 ? dBound[a] / VIEW[a] : dBound[3] > 0 ? dBound[3] / VIEW[1] : dBound[3];
          for (let k = 0; k < sub; k++) fluid.step(t + (k * dt) / sub, dt / sub, { uDebrisPos: sPos, uDebrisPrev: sPrev, uDebrisBound: sBound, uT0: T0 });
          sparks.step(t, dt, { uBlast: BLAST, uT0: T0 });
          embers.step(t, dt, { uT0: T0, uFireSrc: emberSrc });
          grit.step(t, dt, { uT0: T0 });
        },
        camera(t) {
          const tau = t - T0;
          const eye = [0, 1.5, 9], climb = FX.smoothstep(1.6, 3.2, tau);
          const tilt = 0.52 * FX.smoothstep(2.0, 3.6, tau) * (1 - FX.smoothstep(4.4, 5.8, tau));
          const target = [0.3, 1.9 + 0.82 * FX.smoothstep(0.55, 2.4, tau) + 0.92 * climb + tilt, 0];
          const fov = 38 + 7.5 * FX.smoothstep(0.45, 2.2, tau) + 10.8 * climb;
          const s = tau - 0.026;
          if (s > 0) {
            const a = Math.exp(-s * 10), w = 2 * Math.PI * 12 * s;
            const x = a * Math.sin(w * 0.83), y = a * Math.sin(w);
            target[0] += 0.055 * x; target[1] += 0.12 * y;
          }
          return { eye, target, fov };
        },
        render(f) {
          const t = f.time, tau = f.frameTime - T0 > 0.004 ? t - T0 : Math.min(t - T0, 0);
          const late = FX.smoothstep(1.2, 3.2, tau);
          vol.medium.uAge = Math.max(tau, 0);
          {
            const a = Math.max(tau, 0);
            vol.medium.uGrow = [0.08 * a, 0.42 + 0.95 * (1 - Math.exp(-a / 0.6)), 0, 0.46 + 0.8 * (1 - Math.exp(-a / 0.22)) + 0.14 * Math.min(a, 2)];
            vol.medium.uRoll = 0.6 * (1 - Math.exp(-a / 0.55));
            vol.medium.uYoung = 1 - FX.smoothstep(0.85, 1.7, a);
            vol.medium.uLag = f.time - f.frameTime;
          }
          vol.medium.uCrust = [FX.lerp(1.02, 0.505, FX.smoothstep(0.015, 0.35, tau)) - 0.11 * FX.smoothstep(0.6, 2.0, tau), 0.07];
      const young = 1 - FX.smoothstep(0.6, 1.4, tau);
      vol.medium.uSlope = FX.lerp(5.6, 5.95, young);
      vol.medium.uTempRange = [1.0, FX.lerp(3.85, 3.8, young)];
      vol.medium.uEmit = FX.lerp(5.5, 4.4, young) * (1 + 0.45 * (1 - FX.smoothstep(0.12, 0.45, tau)));
      vol.params.fireScatter = FX.lerp(0.38, 0.37, young);
      vol.params.sunColor = [5.0, 2.45, 1.2].map((c) => c * FX.lerp(1, 0.25, young));
      vol.params.warp = FX.lerp(0.4, 0.2, young);
          vol.medium.uHot = 0.85 * (1 - FX.smoothstep(0.8, 1.2, tau));
          vol.medium.uLate = FX.smoothstep(2.0, 3.2, tau);
          vol.params.sunColor = vol.params.sunColor.map((c) => c * FX.lerp(1, 0.72, vol.medium.uLate));
          vol.params.skyColor = [0.23, 0.275, 0.36].map((c) => c * (1 + 0.7 * vol.medium.uLate));
          vol.params.detailScale = 0.95;
          vol.params.detail = FX.lerp(0.62, 0.52, vol.medium.uLate);
          vol.params.tempDetail = FX.lerp(1.0, 0.55, late);
          vol.params.stepVoxels = FX.lerp(0.82, 1.15, FX.smoothstep(1.6, 2.8, tau)) * (f.capture ? 0.82 : 1);
          vol.params.resolution = f.capture ? 0.78 : 0.6;
          vol.params.temporal = tau < 1.5 ? 0.55 : FX.lerp(0.8, 0.6, late);
          {
            const c = tau > 0.004 ? Math.exp(-Math.max(tau - 0.017, 0) * 85) : 0;
            vol.medium.uCore = [0, 0.4, 0, 0.26 + 0.34 * (1 - Math.exp(-Math.max(tau, 0) / 0.025))];
            vol.medium.uCoreI = [c > 0.02 ? 50 * c : 0, 0.13 + 2.1 * Math.max(tau, 0)];
            const fi = tau > 0.004 ? 1.0 * Math.exp(-Math.max(tau - 0.02, 0) * 34) : 0;
            vol.medium.uFingI = fi > 0.08 ? fi : 0;
          }
          const fp = fireCentre(tau), fc = fireColour(tau), key = keyLight(tau), flashL = flashLight(tau);
      const bright = 1 - FX.smoothstep(1.2, 2.8, tau);
      const waver = 1 + 0.14 * FX.noise1(tau * 11.0, 61) + 0.08 * FX.noise1(tau * 27.0, 62);
      const propKey = v3.scale(key, (1 + 1.6 * bright) * waver * (1 + 1.8 * roar(tau)));
          placeSet(tau, uProp, uTilt, uPivot, uBound);
          const nFlames = gatherFlames(tau);
          vol.medium.uVFirePos = fp;
          vol.medium.uVFires.set(uFires);
          const pit = FX.smoothstep(0.004, 0.11, tau), scorch = 0.8 * FX.smoothstep(0.01, 0.16, tau) + 0.2 * FX.smoothstep(0.3, 1.8, tau), embersLevel = tau > 0 ? Math.max(Math.exp(-Math.max(tau - 0.2, 0) * 0.17), 0.6 * FX.smoothstep(0.4, 1.4, tau)) : 0;
          uRub.fill(0);
          const landed = FX.smoothstep(0.3, 0.75, tau);
          if (landed > 0) rubble.foot.forEach((r, i) => uRub.set([r[0], r[1], r[2], r[3] * landed], i * 4));
          const lit = {
            ...fluid.uniforms(), ...vol.medium, ...textures, uVolSun: SMOKE_SUN, uTau: tau, uPeriod: GROUND_PERIOD,
            uScorch: scorch, uEmbers: embersLevel, uFirePos: fp, uKey: propKey, uFlashL: flashL, uLed: ledLevel(tau), uSpot: tau <= 0.004 ? 1 : 0,
            uProp, uTilt, uPivot, uBound, uFires, uRub, uPit: pit, uFireSrc: emberSrc,
            uSpillP: spillP, uSpillC: spillC, uSpillF: farSet.spill[0].front,
          };
          fluid.ensurePrepared({ sunDir: vol.params.sunDir, medium: vol.medium });
          Object.assign(groundU, lit);
          const lamps = [];
          groundU.uKeyLamp = [0, 0, 0, 0];
          lit.uBlaze = [0, 0, 0];
          if (maxOf(key) > 0.02 || tau > 1.4) {
            const seat = FX.smoothstep(1.4, 3.0, tau), flick = 1 + 0.13 * FX.noise1(tau * 8.5, 71) + 0.08 * FX.noise1(tau * 21, 72);
            const ball = v3.scale(key, lampGain(tau) * waver * (1 - 0.1 * roar(tau))), blaze = v3.scale([47, 18.2, 4.3], flick);
            const keyCol = ball.map((c, k) => FX.lerp(c, Math.max(blaze[k], c), seat));
            lit.uBlaze = v3.scale(blaze, seat);
            const keyPos = fp.map((c, k) => FX.lerp(c, [0.15, 1.35, 0.3][k], seat));
            const keyR = FX.lerp(1.9, 1.1, seat);
            keyPos[2] += 1.2 * roar(tau);
            lamps.push({ pos: keyPos, color: keyCol, radius: keyR, shadow: 2 });
            const wide = FX.lerp(0.55, 0.95, FX.smoothstep(0.03, 0.3, tau)) * FX.lerp(1, 0.5, FX.smoothstep(0.55, 1.0, tau)) * (1 - FX.smoothstep(1.5, 2.8, tau));
            if (wide > 0.01) lamps.push({ pos: [fp[0], fp[1] + 1.4, fp[2]], color: v3.scale(ball, wide), radius: 17.0 });
            groundU.uKeyLamp = [keyCol[0], keyCol[1], keyCol[2], keyR];
            groundU.uKeyPos = keyPos;
          }
          if (flashL[0] > 0.02) lamps.push({ pos: [0, 0.75, 0], color: flashL, radius: 2.65 });
          if (tau > 0.004 && tau < 0.12) lamps.push({ pos: [0, 1.5, 1], color: v3.scale(flashL, 2), radius: 30 });
          const led = ledLevel(tau);
          if (led > 0.02) lamps.push({ pos: [-0.075, 0.345, 0.235], color: [0.04 * led, 0.003 * led, 0.001 * led], radius: 0.14 });
          lamps.push(...MASTS.slice(0, 2).map((M) => ({ pos: headOf(M), color: M.col.map((c) => c * M.spill), radius: 6.0 })));
          uFirePos_.fill(0);
          uFireCol_.fill(0);
          let nf = 0;
          for (let i = 0; i < NFIRES && lamps.length < 8; i++) {
            const k = uFires[i * 4 + 3];
            if (k <= 0.002) continue;
            const pos = [uFires[i * 4], uFires[i * 4 + 1] + 0.12, uFires[i * 4 + 2]], color = [3.2 * k, 1.2 * k, 0.27 * k];
            lamps.push({ pos, color, radius: 0.38 });
            uFirePos_.set(pos, nf * 3);
            uFireCol_.set(color, nf * 3);
            nf++;
          }
          groundU.uLampP = uFirePos_;
          groundU.uLampC = uFireCol_;
          world.lights = lamps;
          world.glow = [fc[0] * 0.006, fc[1] * 0.006, fc[2] * 0.006, Math.PI];
          const hit = FX.pulse(tau, 0.02, 0.08, 0.9);
          if (world.veg) {
            world.veg.wind = { dir: [1, 0.3], strength: 0.45 + 2.2 * hit, gust: 1 + 1.5 * hit };
            const flat = 0.65 * FX.smoothstep(0.02, 0.15, tau) * (1 - 0.6 * FX.smoothstep(1.6, 4.0, tau));
            world.veg.patches = flat > 0.01 ? [[-13, -9, 3.6], [12.5, -7, 3.0], [-6, -17.5, 3.4], [9, -17, 2.8], [-14, 2, 3.0]].map(([x, z, r], i) => ({ pos: [x, z], radius: r, flatten: flat * (1 - 0.1 * i), dir: [x, z], seed: 3 + i * 5 })) : [];
          }
          groundU.uMirror = tau > 0.004 ? 1 : 0;
          const worldU = world.uniforms();
          const sun = { uMoonDir: world.look.sunDir, uMoonColor: world.look.sun };
          world.render(f, { environment: () => f.environment(env, { ...worldU, ...lit }) });

          const setU = { ...worldU, ...lit, ...sun, uTime: t };
          farMeshes.forEach((m) => m.draw(f, setProg, { ...setU, uNear: 0 }, m.count, { cull: false }));
          if (tau > 0) rubbleSets.forEach(({ mesh, list }) => mesh.draw(f, setProg, { ...setU, uNear: 1 }, placeRubble(mesh, list, tau), { cull: false }));
          if (tau > 0) flungMesh.draw(f, setProg, { ...setU, uNear: 1 }, placeFlung(flungMesh, flung, tau), { cull: false });

          chunks.forEach((mesh, m) => {
            const n = instanceChunks(mesh, debris, tau, (i) => !CAN_BITS.has(i) && !BIRDS.has(i) && i % chunks.length === m, f.time - f.frameTime);
            mesh.draw(f, debrisProg, { ...worldU, ...lit, ...sun, uKey: key, uWood: 0 }, n);
          });
          splinterMeshes.forEach((mesh, m) => mesh.draw(f, debrisProg, { ...worldU, ...lit, ...sun, uKey: key, uWood: 1 }, tau > 0 ? instanceChunks(mesh, splinters, tau, (i) => i % 2 === m && (i >= SPLINTERS || i % 3 !== 0), f.time - f.frameTime) : 0, { cull: false }));

          f.volume(vol);
          if (tau > 0.004) f.overlay(mirrorProg, { uVolOut: vol.result, uVolAux: vol.aux, uGroundB: textures.uGroundB, uTau: tau, uTime: t, uPeriod: GROUND_PERIOD, uScorch: scorch, uFireAt: fp });
          drawSprites(f, puffMesh, puffProg, gatherPuffs(tau, f.camera.eye), {
            ...fluid.uniforms(), ...sun, uFirePos: fp, uKey: key, uFlashL: flashL,
          });
          drawSprites(f, flameMesh, flameProg, nFlames, { ...fluid.uniforms(), uPit: pit, uSunD: SMOKE_SUN, uSunC: world.look.sun, uSkyC: [0.125, 0.148, 0.19], uFxStrata: FX.strata, uVolOut: vol.result, uVolAux: vol.aux });
          embers.draw(f, { uT0: T0 });
          grit.draw(f, { uFirePos: fp, uKey: key, uFlashL: flashL });
          sparks.draw(f, { uBlast: BLAST, uT0: T0 });
          drawTrails(f, tau);

          const M = f.camera.viewProj, R = f.camera.right;
          const screen = (x, y, z) => { const w = M[3] * x + M[7] * y + M[11] * z + M[15]; return w > 0.1 ? [(M[0] * x + M[4] * y + M[8] * z + M[12]) / w * 0.5 + 0.5, (M[1] * x + M[5] * y + M[9] * z + M[13]) / w * 0.5 + 0.5] : null; };
          uPlume.fill(0);
          for (let i = 0; i < NFIRES; i++) {
            const k = uFires[i * 4 + 3];
            if (k <= 0.02) continue;
            const a = screen(uFires[i * 4], uFires[i * 4 + 1] - 0.12, uFires[i * 4 + 2]), b = screen(uFires[i * 4] + R[0] * 0.2, uFires[i * 4 + 1] - 0.12 + R[1] * 0.2, uFires[i * 4 + 2] + R[2] * 0.2);
            if (a && b) uPlume.set([a[0], a[1], Math.hypot(b[0] - a[0], b[1] - a[1]), Math.min(1, k * 4)], i * 4);
          }
          f.distortion(hazeProg, { uAux: vol.aux, uVol: vol.result, uStrength: 1.0, uViewport: [f.distort.w, f.distort.h], uPlume });
        },
        motion: (t) => (t > T0 && t < 1.25 ? { samples: 48, shutter: 0.32 } : null),
        look(t) {
          const tau = t - T0;
          const hot = tau > 0 ? Math.exp(-tau * 2.6) : 0;
          return {
            exposure: 1.1 * (1 - 0.18 * FX.smoothstep(0.06, 0.2, tau) * (1 - FX.smoothstep(0.75, 1.6, tau))),
            tonemap: 'film',
            bloom: 0.045 + 0.03 * hot + 0.08 * FX.smoothstep(0.02, 0.2, tau) * (1 - FX.smoothstep(0.9, 2.2, tau)),
            streak: tau > 0 ? 0.015 + 0.08 * Math.exp(-tau * 3.0) : 0.012,
            streakThreshold: 4.0,
            streakTint: [0.55, 0.65, 1.0],
            saturation: 1.0,
            contrast: 1.0,
            lift: [0.0, 0.0015, 0.004],
            vignette: 0.38,
            aberration: 0.0004,
                };
        },
      };
    },
  });

  function tornShell(seed, bendX, bendZ, crumple) {
    const rnd = FX.rng(seed), nx = 7, nz = 6, TH = 0.14, pts = [];
    const v3 = FX.v3, R = 0.3;
    const fold = (t, k) => {
      if (t <= k) return [t, 0];
      const a = (t - k) / R;
      return a < Math.PI / 2 ? [k + R * Math.sin(a), -R * (1 - Math.cos(a))] : [k + R, -R - (t - k - R * Math.PI / 2)];
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      let u = (i / (nx - 1)) * 2 - 1, v = (j / (nz - 1)) * 2 - 1;
      if (i === 0 || i === nx - 1 || j === 0 || j === nz - 1) { u *= 1 + (rnd() - 0.62) * 0.5; v *= 1 + (rnd() - 0.62) * 0.5; }
      let x = u * 1.0, y = 0, z = v * 1.12;
      if (bendX) { const [fx, fy] = fold(x, bendX); x = fx; y += fy; }
      if (bendZ) { const [fz, fy] = fold(z, bendZ); z = fz; y += fy; }
      y += Math.sin(x * 3.7 + z * 1.9 + seed) * crumple * 0.22 + Math.sin(z * 5.3 - x * 2.1) * crumple * 0.14 + (rnd() - 0.5) * crumple * 0.36;
      pts.push([x, y + 0.22, z]);
    }
    const N = pts.map((p, k) => {
      const i = k % nx, j = Math.floor(k / nx);
      const a = pts[j * nx + Math.min(i + 1, nx - 1)], b = pts[j * nx + Math.max(i - 1, 0)];
      const c = pts[Math.min(j + 1, nz - 1) * nx + i], d = pts[Math.max(j - 1, 0) * nx + i];
      return v3.norm(v3.cross(v3.sub(c, d), v3.sub(a, b)));
    });
    const verts = pts.concat(pts.map((p, k) => v3.sub(p, v3.scale(N[k], TH)))), faces = [], under = pts.length;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx + 1, d = a + nx;
      faces.push([a, d, c, b], [under + a, under + b, under + c, under + d]);
    }
    const loop = [];
    for (let i = 0; i < nx; i++) loop.push(i);
    for (let j = 1; j < nz; j++) loop.push(j * nx + nx - 1);
    for (let i = nx - 2; i >= 0; i--) loop.push((nz - 1) * nx + i);
    for (let j = nz - 2; j >= 1; j--) loop.push(j * nx);
    for (let k = 0; k < loop.length; k++) {
      const a = loop[k], b = loop[(k + 1) % loop.length];
      faces.push([a, b, under + b, under + a]);
    }
    return FX.geom.flatten(verts, faces);
  }

  function bentPlate(seed, curl) {
    const rnd = FX.rng(seed), verts = [], faces = [], nx = 7, nz = 5, TH = 0.15;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = (i / (nx - 1) - 0.5) * 2.0, z = (j / (nz - 1) - 0.5) * 1.75;
      const rim = i === 0 || i === nx - 1 || j === 0 || j === nz - 1;
      const tear = rim ? 0.78 : 0.3;
      const crease = 0.55 * Math.abs(x * 0.8 + z * 0.6) - 0.5 * Math.abs(x * 0.5 - z * 0.9 + 0.2);
      const bend = x > 0.2 ? curl * 2.4 * (x - 0.2) * (z > -0.2 ? 1.0 : 0.3) : -curl * 0.45 * z;
      verts.push([x * (1 + (rnd() - 0.6) * tear), bend + crease - 0.15 + (rnd() - 0.5) * 0.66, z * (1 + (rnd() - 0.6) * tear)]);
    }
    const under = verts.length;
    for (let k = 0; k < under; k++) verts.push([verts[k][0], verts[k][1] - TH, verts[k][2]]);
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx + 1, d = a + nx;
      faces.push([a, d, c, b], [under + a, under + b, under + c, under + d]);
    }
    const loop = [];
    for (let i = 0; i < nx; i++) loop.push(i);
    for (let j = 1; j < nz; j++) loop.push(j * nx + nx - 1);
    for (let i = nx - 2; i >= 0; i--) loop.push((nz - 1) * nx + i);
    for (let j = nz - 2; j >= 1; j--) loop.push(j * nx);
    for (let k = 0; k < loop.length; k++) {
      const a = loop[k], b = loop[(k + 1) % loop.length];
      faces.push([a, b, under + b, under + a]);
    }
    return FX.geom.flatten(verts, faces);
  }
})();
