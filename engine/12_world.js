(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;

  FX.worlds = {
    day: { sunDir: [0.45, 0.62, 0.35], sun: [4.6, 4.3, 3.8], top: [0.07, 0.19, 0.6], horizon: [0.48, 0.62, 0.85], below: [0.2, 0.19, 0.17], ambSky: [0.4, 0.55, 0.85], ambGround: [0.2, 0.17, 0.12], disc: 1, stars: 0, clouds: 0.4, drift: 0.01, cloudCol: [0.62, 0.7, 0.86], cloudScale: 1, ridge: [0.1, 0.044, 0.007, 0.55], ridgeCol: [0.1, 0.095, 0.09], fog: [0.0015, 0.08, 0, 0.9], exposure: 1.0, cloudType: 'cumulus', cirrus: 0.3, snow: 0.22 },
    desert: { sunDir: [0.5, 0.5, 0.3], sun: [5.2, 4.5, 3.5], top: [0.055, 0.16, 0.55], horizon: [0.62, 0.6, 0.62], below: [0.3, 0.2, 0.1], ambSky: [0.42, 0.52, 0.8], ambGround: [0.34, 0.24, 0.13], disc: 1, stars: 0, clouds: 0.14, drift: 0.006, cloudCol: [0.68, 0.7, 0.8], cloudScale: 1.3, ridge: [0.064, 0.034, 0.0, 0.4], ridgeCol: [0.2, 0.1, 0.06], fog: [0.0012, 0.07, 0, 0.9], exposure: 0.95, cloudType: 'cumulus', cirrus: 0.34, ridgeStyle: 'mesa' },
    golden: { sunAngle: 0.5, sunDir: [0.75, 0.16, 0.25], sun: [4.6, 2.5, 1.0], top: [0.085, 0.16, 0.42], horizon: [0.52, 0.42, 0.42], below: [0.14, 0.09, 0.06], ambSky: [0.24, 0.27, 0.45], ambGround: [0.2, 0.12, 0.06], disc: 1, stars: 0, clouds: 0.4, drift: 0.008, cloudCol: [0.3, 0.26, 0.34], cloudScale: 1, ridge: [0.085, 0.04, 0.009, 0.55], ridgeCol: [0.1, 0.06, 0.07], fog: [0.0026, 0.09, 0, 0.85], exposure: 1.0, cloudType: 'cumulus', cirrus: 0.55, snow: 0.2, sunHorizon: [0.72, 0.33, 0.11], band: [0.09, 0.045, 0.02], belt: 0.3, shafts: 0.7, cloudSunY: 0.1, aureole: 0.45 },
    dawn: { sunAngle: 0.8, sunDir: [-0.7, 0.12, -0.5], sun: [2.6, 1.55, 1.2], top: [0.075, 0.15, 0.36], horizon: [0.42, 0.45, 0.56], below: [0.09, 0.08, 0.09], ambSky: [0.2, 0.24, 0.42], ambGround: [0.12, 0.09, 0.08], disc: 1, stars: 0.25, clouds: 0.56, drift: 0.008, cloudCol: [0.23, 0.25, 0.34], cloudScale: 1, ridge: [0.08, 0.035, 0.012, 0.52], ridgeCol: [0.06, 0.05, 0.09], fog: [0.0045, 0.18, 0, 0.8], exposure: 1.1, cloudType: 'stratus', cirrus: 0.45, cloudBank: 0.7, snow: 0.3, sunHorizon: [1.0, 0.66, 0.42], band: [0.09, 0.055, 0.06], belt: 0.45, emberFall: 2.5, shafts: 0.55, cloudSunY: -0.03, galaxy: 0, aureole: 0.6 },
    dusk: { sunAngle: 0.8, sunDir: [-0.8, 0.09, 0.2], sun: [1.6, 0.68, 0.34], top: [0.004, 0.013, 0.062], horizon: [0.07, 0.075, 0.17], below: [0.04, 0.03, 0.035], ambSky: [0.08, 0.1, 0.2], ambGround: [0.06, 0.04, 0.035], disc: 1, stars: 0.45, clouds: 0.4, drift: 0.008, cloudCol: [0.07, 0.05, 0.11], cloudScale: 1, ridge: [0.085, 0.04, 0.012, 0.45], ridgeCol: [0.016, 0.014, 0.028], fog: [0.0035, 0.1, 0, 0.85], exposure: 1.15, cloudType: 'stratocu', cirrus: 0.55, cloudBank: 0.6, snow: 0.2, sunHorizon: [1.0, 0.27, 0.045], band: [0.045, 0.012, 0.035], belt: 0.9, emberFall: 6.0, cloudSunY: -0.07, galaxy: 0, aureole: 0.7 },
    night: { sunAngle: 0.5, sunDir: [-0.42, 0.52, -0.5], sun: [0.85, 1.08, 1.65], top: [0.0025, 0.005, 0.015], horizon: [0.019, 0.03, 0.056], below: [0.004, 0.005, 0.008], ambSky: [0.05, 0.075, 0.14], ambGround: [0.022, 0.02, 0.022], disc: 1, stars: 1, clouds: 0.3, drift: 0.006, cloudCol: [0.014, 0.019, 0.034], cloudScale: 1, ridge: [0.085, 0.04, 0.014, 0.45], ridgeCol: [0.003, 0.005, 0.01], fog: [0.0055, 0.12, 0, 0.8], exposure: 1.2, cloudType: 'stratocu', cirrus: 0.25, snow: 0.3, galaxy: 1, cloudSun: 0.16, ridgeLit: 0.55, ridgeAmb: [0.022, 0.033, 0.064] },
    storm: { sunAngle: 0.5, sunDir: [-0.35, 0.6, -0.4], sun: [0.4, 0.48, 0.68], top: [0.006, 0.008, 0.014], horizon: [0.088, 0.108, 0.136], below: [0.006, 0.007, 0.009], ambSky: [0.065, 0.082, 0.12], ambGround: [0.026, 0.026, 0.027], disc: 0, stars: 0, clouds: 0.95, drift: 0.035, cloudCol: [0.068, 0.084, 0.114], cloudScale: 1, ridge: [0.09, 0.04, 0.012, 0.6], ridgeCol: [0.005, 0.007, 0.012], fog: [0.01, 0.1, 0, 0.85], exposure: 1.25, cloudType: 'storm', cirrus: 0, cloudSun: 0.15, ridgeLit: 0.3, rain: 1 },
    overcast: { sunAngle: 1.5, sunDir: [0.3, 0.75, 0.3], sun: [1.1, 1.12, 1.15], top: [0.3, 0.34, 0.4], horizon: [0.46, 0.5, 0.55], below: [0.14, 0.14, 0.13], ambSky: [0.55, 0.6, 0.68], ambGround: [0.18, 0.17, 0.15], disc: 0, stars: 0, clouds: 0.95, drift: 0.02, cloudCol: [0.6, 0.64, 0.72], cloudScale: 0.9, ridge: [0.085, 0.045, 0.007, 0.65], ridgeCol: [0.09, 0.11, 0.13], fog: [0.007, 0.07, 0, 0.9], exposure: 1.0, cloudType: 'overcast', cirrus: 0, snow: 0.7, cloudSun: 0.4, rain: 0.25 },
    volcanic: { sunAngle: 0.8, sunDir: [0.5, 0.35, -0.55], sun: [1.3, 0.8, 0.58], top: [0.018, 0.015, 0.022], horizon: [0.17, 0.066, 0.034], below: [0.02, 0.012, 0.01], ambSky: [0.07, 0.05, 0.055], ambGround: [0.08, 0.03, 0.015], disc: 0, stars: 0, clouds: 0.8, drift: 0.02, cloudCol: [0.05, 0.03, 0.026], cloudScale: 0.9, ridge: [0.1, 0.05, 0.0, 0.45], ridgeCol: [0.01, 0.006, 0.006], fog: [0.007, 0.06, 0, 0.8], exposure: 1.55, cloudType: 'ash', cirrus: 0, cloudSun: 0.11, ridgeStyle: 'jagged', volcano: 3.6, ridgeLit: 0.5 },
    alien: { sunAngle: 0.8, sunDir: [-0.65, 0.2, -0.45], sun: [1.9, 1.15, 1.7], top: [0.003, 0.02, 0.042], horizon: [0.085, 0.085, 0.19], below: [0.03, 0.02, 0.04], ambSky: [0.07, 0.11, 0.2], ambGround: [0.07, 0.04, 0.07], disc: 1, stars: 0.8, clouds: 0.17, drift: 0.006, cloudCol: [0.075, 0.05, 0.12], cloudScale: 1.15, ridge: [0.1, 0.05, 0.0, 0.5], ridgeCol: [0.022, 0.016, 0.042], fog: [0.0055, 0.09, 0, 0.8], exposure: 1.15, cloudType: 'stratocu', cirrus: 0.8, cloudBank: 1, ridgeStyle: 'spires', sunHorizon: [0.36, 0.13, 0.22], band: [0.0, 0.06, 0.07], emberFall: 3.0, galaxy: 0.7, cloudSun: 0.55,
      planet: { dir: [0.3, 0.33, -0.9], radius: 0.13, ring: 1, axis: [0.3, 0.93, 0.2], a: [0.36, 0.16, 0.24], b: [0.72, 0.5, 0.46], c: [0.2, 0.28, 0.42], light: [-0.5, 0.3, 0.8] } },
    space: { sunDir: [0.7, 0.35, 0.45], sun: [5.0, 4.8, 4.5], top: [0, 0, 0], horizon: [0, 0, 0], below: [0, 0, 0], ambSky: [0.02, 0.025, 0.045], ambGround: [0.012, 0.01, 0.014], disc: 1, stars: 1.5, clouds: 0, drift: 0, cloudCol: [0, 0, 0], cloudScale: 1, ridge: [0, 0, 0, 0], ridgeCol: [0, 0, 0], fog: [0, 0, 0, 0], exposure: 1.0, nebula: 1.15, cloudType: 'none', galaxy: 0.5,
      planet: { dir: [-0.62, -0.12, -0.78], radius: 0.2, ring: 0, axis: [0.25, 0.94, -0.23], a: [0.1, 0.12, 0.17], b: [0.34, 0.36, 0.4], c: [0.18, 0.13, 0.12], light: [0.92, 0.22, -0.22] } },
  };

  const BIOME = {
    day: { rockAlb: 0.72, plain: [0.068, 0.1, 0.032], plainB: [0.135, 0.11, 0.058], wood: [0.028, 0.044, 0.016], forest: 0.5, lakes: 0.4 },
    desert: { plain: [0.4, 0.275, 0.145], plainB: [0.32, 0.205, 0.11], wood: [0.05, 0.06, 0.03], forest: 0, lakes: 0, rockAlb: 1.05 },
    golden: { plain: [0.14, 0.11, 0.04], plainB: [0.23, 0.155, 0.068], wood: [0.035, 0.042, 0.016], forest: 0.45, lakes: 0.5 },
    dawn: { plain: [0.075, 0.095, 0.05], plainB: [0.17, 0.13, 0.09], wood: [0.025, 0.04, 0.03], forest: 0.5, lakes: 0.55 },
    dusk: { plain: [0.09, 0.08, 0.05], plainB: [0.16, 0.11, 0.08], wood: [0.028, 0.032, 0.024], forest: 0.45, lakes: 0.5 },
    night: { plain: [0.07, 0.085, 0.07], plainB: [0.13, 0.12, 0.1], wood: [0.022, 0.036, 0.028], forest: 0.55, lakes: 0.45 },
    storm: { plain: [0.08, 0.085, 0.06], plainB: [0.15, 0.13, 0.1], wood: [0.025, 0.035, 0.025], forest: 0.45, lakes: 0.35, slot: [0.3, 0.36, 0.44] },
    overcast: { plain: [0.72, 0.75, 0.8], plainB: [0.42, 0.43, 0.45], wood: [0.045, 0.055, 0.048], forest: 0.35, lakes: 0.3 },
    volcanic: { plain: [0.045, 0.037, 0.035], plainB: [0.12, 0.095, 0.085], wood: [0.02, 0.018, 0.016], forest: 0, lakes: 0, rockAlb: 0.5 },
    alien: { plain: [0.085, 0.055, 0.14], plainB: [0.17, 0.09, 0.12], wood: [0.018, 0.055, 0.065], forest: 0.3, lakes: 0.45, rockAlb: 0.85 },
    space: { plain: [0.1, 0.1, 0.11], plainB: [0.06, 0.06, 0.07], wood: [0.03, 0.03, 0.035], forest: 0, lakes: 0 },
  };
  for (const [name, fields] of Object.entries(BIOME)) Object.assign(FX.worlds[name], fields);

  const CLOUD_TYPES = {
    cumulus: { id: 0, base: 1.3, top: 3.6, ext: 19, shape: 5.2, detail: 1.05, erode: 0.52, warp: 0.32, weather: 36, soft: 0.12, occl: 0.6, haze: 60 },
    stratocu: { id: 1, base: 1.5, top: 2.5, ext: 18, shape: 4.2, detail: 0.85, erode: 0.44, warp: 0.36, weather: 30, soft: 0.14, occl: 0.6, haze: 60 },
    stratus: { id: 2, base: 1.1, top: 1.9, ext: 11, shape: 7.0, detail: 1.4, erode: 0.25, warp: 0.4, weather: 40, soft: 0.2, occl: 0.6, haze: 50 },
    overcast: { id: 3, base: 0.9, top: 2.3, ext: 13, shape: 5.0, detail: 1.2, erode: 0.32, warp: 0.55, weather: 26, soft: 0.22, occl: 1.2, haze: 34 },
    storm: { id: 4, base: 0.8, top: 4.6, ext: 16, shape: 6.4, detail: 1.35, erode: 0.34, warp: 0.75, weather: 30, soft: 0.16, occl: 1.0, haze: 34 },
    ash: { id: 5, base: 1.0, top: 4.4, ext: 13, shape: 5.6, detail: 1.0, erode: 0.46, warp: 1.15, weather: 24, soft: 0.2, occl: 0.95, haze: 30 },
    none: null,
  };

  const SKY_SIZE = { low: [2048, 1152, 640], medium: [3072, 1920, 960], high: [4096, 2560, 1280], ultra: [4096, 2560, 1280],
    video: [5120, 2560, 1280] };
  const HERO_ROWS = { low: 0, medium: 480, high: 640, ultra: 800, video: 1080 };
  const NO_AIR = new Float32Array(144);
  const R0 = 0.9, R1 = 24.0;

  FX.glsl.skywoods = `
#include <noisetex>
float fxBlot(float n, float at, float soft){ return smoothstep(at - soft, at + soft, n); }
vec2 fxPlainWarp(vec2 p, float keep){
  return p + (noiseT(vec3(p * 1.1, 0.31)).bg - 0.5) * 0.05 + (noiseT(vec3(p * 6.0, 0.47)).bg - 0.5) * 0.018 * keep;
}
float fxWoods(vec2 q, float amount, float keep, float soft){
  float wn = noiseT(vec3(q * 0.37, 0.91)).b * 0.66 + noiseT(vec3(q * 2.3, 0.81)).b * 0.2 * keep + 0.1 * (1.0 - keep)
           + noiseT(vec3(q * 1.5, 0.07)).b * 0.14;
  return fxBlot(wn, 0.66 - amount * 0.21, soft);
}
`;

  FX.glsl.sky = `
#include <common>
#include <noise>
#include <strata>
#include <skywoods>
#include <air>
uniform vec3 uWSunDir, uWSunColor, uWSkyTop, uWSkyHorizon, uWSkyBelow, uWCloudCol, uWRidgeCol;
uniform vec3 uWCloudSun;
uniform vec4 uWHero;
uniform vec4 uWHeroAt;
uniform vec4 uWSkyA;
uniform vec4 uWSkyB;
uniform vec4 uWRidge;
uniform vec4 uWGlow;
uniform vec4 uWSunHor;
uniform vec4 uWBand;
uniform vec4 uWDusk;
uniform vec4 uWSkyC;
uniform vec4 uWSkyD;
uniform vec4 uWSkyE;
uniform vec4 uWSkyF;
uniform vec4 uWAtlas;
uniform vec3 uWRidgeAmb;
uniform vec4 uWPlain;
uniform vec4 uWWood;
uniform vec3 uWPlainB;
uniform vec4 uWSlot;
uniform vec4 uWVolcano;
uniform sampler2D uWSkyTex;
uniform sampler2D uWSpaceTex;
uniform vec4 uWFlashDir[4];
uniform vec4 uWFlashCol[4];
uniform vec4 uWPlanet;
uniform vec4 uWPlanetRing;
uniform vec3 uWPlanetA, uWPlanetB, uWPlanetC, uWPlanetLight;
uniform float uWLoop;

vec2 fxSkyCircle(float speed){
  float t = uWSkyB.w;
  if (uWLoop <= 0.0) return vec2(speed * t, 0.0);
  float w = TAU / uWLoop;
  return speed / w * vec2(sin(w * t), cos(w * t) - 1.0);
}
float fxSkyFreq(float w){ return uWLoop > 0.0 ? max(1.0, floor(w * uWLoop / TAU + 0.5)) * TAU / uWLoop : w; }

vec3 fxSkyBase(vec3 rd){
  float y = rd.y;
  if (uWAir.x > 0.5){
    vec3 c = mix(_airSky(rd, uWSunDir), uWSkyBelow, saturate(-y * 5.0));
    if (uWGlow.r + uWGlow.g + uWGlow.b > 0.0)
      c += uWGlow.rgb * pow(saturate(0.5 + 0.5 * cos(atan(rd.x, rd.z) - uWGlow.a)), 6.0) * exp(-max(y, 0.0) * 9.0);
    return c;
  }
  float toward = 0.5 + 0.5 * dot(rd.xz, uWSunDir.xz) / max(length(rd.xz) * length(uWSunDir.xz), 1e-4);
  float flatness = saturate(1.0 - y * y);
  vec3 hor = mix(uWSkyHorizon, uWSunHor.rgb, uWSunHor.a * toward * toward * toward * flatness * exp(-max(y, 0.0) * uWDusk.x));
  vec3 c = mix(hor, uWSkyTop, pow(saturate(y), 0.42));
  c += uWBand.rgb * exp(-sq((y - 0.17) / 0.13)) * (0.25 + 0.75 * toward * toward) * flatness;
  if (uWBand.a > 0.0){
    float anti = sq(1.0 - toward) * uWBand.a * flatness;
    c *= mix(vec3(1.0), vec3(1.38, 0.92, 1.02), anti * exp(-sq((y - 0.105) / 0.06)));
    c *= mix(vec3(1.0), vec3(0.62, 0.72, 0.92), anti * smoothstep(0.09, 0.012, y));
  }
  c = mix(c, uWSkyBelow, saturate(-y * 5.0));
  float mu = max(dot(rd, uWSunDir), 0.0), mu2 = mu * mu;
  float air = uWSkyB.y > 0.0 ? 0.0 : 1.0;
  c += uWSunColor * (0.012 * mu2 * mu2 * mu2 * air + 0.035 * pow(mu, 48.0) * mix(0.12, 1.0, air)) * (0.25 + 0.75 * uWSkyA.x) * uWSkyF.x;
  float az = atan(rd.x, rd.z) - uWGlow.a;
  c += uWGlow.rgb * pow(saturate(0.5 + 0.5 * cos(az)), 6.0) * exp(-max(y, 0.0) * 9.0);
  return c;
}

vec3 _starTint(float h){
  return h < 0.5 ? mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.98, 0.95), h * 2.0) : mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.72, 0.5), h * 2.0 - 1.0);
}
vec3 _starLayer(vec3 rd, float scale, float keep, float px, float gain, int layer){
  vec3 p = rd * scale; ivec3 c = ivec3(floor(p)); vec3 h = hashI3(c + ivec3(layer * 37, layer, 0));
  if (h.x < keep) return vec3(0.0);
  vec3 f = fract(p) - 0.5 - (h.yzx - 0.5) * 0.55;
  f -= rd * dot(f, rd);
  float r = max(px * scale * 0.62, 0.024);
  vec3 h2 = hashI3(c + ivec3(11, 5 + layer, 3));
  float m = h2.x * h2.x; m *= m; m *= m;
  float b = gain * (0.07 + 2.6 * m);
  float twinkle = 1.0 + 0.32 * sin(uWSkyB.w * fxSkyFreq(3.0 + 6.0 * h2.z) + h2.y * 47.0) * smoothstep(0.55, 0.05, rd.y) * step(uWSkyB.y, 0.0);
  float d2 = dot(f, f);
  vec3 s = _starTint(h2.y) * b * twinkle * exp(-d2 / (r * r)) * min(1.0, sq(0.095 / r));
  if (m > 0.55 && layer == 0) s += _starTint(h2.y) * b * 0.018 * exp(-d2 / (r * r * 14.0));
  return s;
}
vec3 _stars(vec3 rd, float px, float dense){
  vec3 col = _starLayer(rd, 46.0, 0.93, px, 1.15, 0) + _starLayer(rd, 118.0, 0.93, px, 0.5, 1);
  col += _starLayer(rd, 270.0, 0.94 - 0.16 * dense, px, 0.2 + 0.16 * dense, 2);
  return col;
}
vec3 fxStarField(vec3 rd){ return _stars(rd, length(fwidth(rd)), 0.0); }

vec3 fxNebula(vec3 rd){
  vec2 uv = vec2(atan(rd.x, rd.z) / TAU, asin(clamp(rd.y, -1.0, 1.0)) / PI + 0.5);
  return textureLod(uWSpaceTex, uv, 0.0).rgb;
}

float _moonCraters(vec3 n, float scale, float sharp, out vec3 slope){
  vec3 p = n * scale; ivec3 c = ivec3(floor(p)); vec3 f = fract(p);
  float albedo = 0.0; slope = vec3(0.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    ivec3 o = ivec3(x, y, z); vec3 h = hashI3(c + o + ivec3(int(scale) * 7, 3, 1));
    if (h.z < 0.45) continue;
    vec3 d = f - vec3(o) - h;
    d -= n * dot(d, n);
    float r = 0.18 + 0.42 * h.x * h.x, l = length(d), q = l / r;
    if (q > 1.9) continue;
    float rim = exp(-sq((q - 1.0) * sharp));
    float bowl = 1.0 - smoothstep(0.55, 1.0, q);
    float young = step(0.88, h.y);
    albedo += rim * (0.08 + 0.16 * young) - bowl * 0.05 + young * 0.2 * exp(-max(q - 1.0, 0.0) * 3.0) * step(1.0, q);
    float dh = q < 1.0 ? 1.6 * q : -1.1 * exp(-(q - 1.0) * 3.0);
    slope += d / max(l, 1e-4) * dh * min(r * 1.6, 1.0);
  }
  return albedo;
}
vec3 _moon(vec2 q, float d, float aa){
  vec3 n = vec3(q, sqrt(max(1.0 - d * d, 0.0)));
  vec3 m = n; m.xz = rot2(0.42) * m.xz; m.yz = rot2(-0.18) * m.yz;
  float big = gfbm(m * 1.55 + vec3(1.3, 4.2, 2.2), 5) + 0.35 * gfbm(m * 4.3 + 7.0, 4);
  float mare = smoothstep(-0.02, 0.2, big + 0.16 * dot(m, vec3(-0.35, 0.45, 0.3)));
  float alb = mix(0.78 + 0.22 * gfbm(m * 7.0, 4), 0.36 + 0.16 * gfbm(m * 9.0 + 2.0, 3), mare);
  vec3 s1, s2, s3 = vec3(0.0);
  alb += _moonCraters(m, 3.3, 5.0, s1) * (1.0 - 0.55 * mare);
  alb += _moonCraters(m, 7.5, 4.0, s2) * 0.7 * (1.0 - 0.5 * mare);
  if (aa < 0.075) alb += _moonCraters(m, 17.0, 3.2, s3) * 0.45;
  for (int i = 0; i < 2; i++){
    vec3 c = normalize(i == 0 ? vec3(-0.12, -0.72, 0.68) : vec3(-0.52, 0.12, 0.84));
    vec3 t = normalize(cross(c, vec3(0.0, 1.0, 0.0))), b = cross(c, t);
    float ang = acos(clamp(dot(m, c), -1.0, 1.0)), th = atan(dot(m, t), dot(m, b));
    float ray = smoothstep(0.55, 0.85, vnoise(vec3(cos(th) * 7.0, sin(th) * 7.0, ang * 1.6 + float(i) * 9.0)));
    alb += ray * (i == 0 ? 0.2 : 0.12) * exp(-ang * (i == 0 ? 1.5 : 3.0)) * smoothstep(0.03, 0.1, ang);
    alb += (i == 0 ? 0.34 : 0.22) * exp(-sq(ang / 0.045));
  }
  vec3 slope = s1 + s2 * 0.6 + s3 * 0.3;
  slope -= n * dot(slope, n);
  vec3 nb = normalize(n - slope * 0.16);
  float ph = uWSkyE.w;
  vec3 L = normalize(vec3(sin(ph), 0.22 * sin(ph) + 0.05, cos(ph)));
  float mu0 = max(dot(nb, L), 0.0), mu = max(n.z, 0.05);
  float lit = mix(1.7 * mu0 / (mu0 + mu + 0.08), mu0 * 1.1, 0.25);
  lit *= smoothstep(-0.03, 0.09, dot(n, L));
  vec3 tone = vec3(1.04, 1.0, 0.93) * mix(vec3(1.0), vec3(0.93, 0.97, 1.05), mare);
  return max(alb, 0.05) * (tone * lit + vec3(0.02, 0.028, 0.045));
}
vec3 _disc(vec3 rd, float px){
  if (uWSkyA.x <= 0.0) return vec3(0.0);
  float mu = dot(rd, uWSunDir);
  bool moon = uWSkyB.z > 0.5;
  float radius = moon ? 0.019 * uWSkyD.z : 0.0095 * uWSkyD.w;
  if (mu < cos(min(radius * (moon ? 7.0 : 45.0), 0.6))) return vec3(0.0);
  vec3 r = normalize(cross(uWSunDir, vec3(0.0, 1.0, 0.0))), u = cross(r, uWSunDir);
  vec2 q = vec2(dot(rd, r), dot(rd, u)) / radius;
  float d = length(q), aa = max(px / radius, 0.015);
  float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
  if (moon){
    vec3 col = vec3(0.0);
    vec3 moonCol = mix(uWSunColor, vec3(luma(uWSunColor)), 0.65) * 0.95 * uWSkyA.x;
    if (inside > 0.0) col = moonCol * _moon(q / max(d, 1.0), min(d, 1.0), aa) * inside;
    col += moonCol * 0.016 * exp(-max(d - 1.0, 0.0) * 1.3) * (1.0 - inside);
    return col;
  }
  float soft = max(2.0 * px / radius, 0.03);
  inside = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, d);
  float limb = 1.0 - 0.55 * (1.0 - sqrt(max(1.0 - d * d, 0.0)));
  vec3 col = uWSunColor * 6.0 * uWSkyA.x * limb * inside * inside;
  float o = max(d - 1.0, 0.0);
  float glare = 0.1 * exp(-o * 1.7) + 0.012 * exp(-o * 0.45) + 0.004 * exp(-o * 0.12) * smoothstep(44.0, 24.0, o);
  col += uWSunColor * uWSkyA.x * glare * (1.0 - inside);
  return col;
}
vec3 fxDisc(vec3 rd){ return _disc(rd, length(fwidth(rd))); }

vec4 _ringAt(float r, vec3 k){
  float zc = smoothstep(1.235, 1.265, r) - smoothstep(1.515, 1.535, r);
  float zb = smoothstep(1.515, 1.535, r) - smoothstep(1.935, 1.955, r);
  float zd = smoothstep(1.935, 1.955, r) - smoothstep(2.015, 2.035, r);
  float za = (smoothstep(2.015, 2.035, r) - smoothstep(2.255, 2.275, r)) * (1.0 - 0.85 * (1.0 - smoothstep(0.007, 0.015, abs(r - 2.195))));
  float zf = 1.0 - smoothstep(0.006, 0.018, abs(r - 2.335));
  float dens = zc * 0.26 + zb * mix(0.72, 1.0, smoothstep(1.54, 1.74, r)) + zd * 0.07 + za * 0.8 + zf * 0.55;
  if (dens <= 0.0) return vec4(0.0);
  float wide = k.x < 1.0 ? mix(vnoise2(vec2(r * 17.0, 3.0)), 0.5, k.x) : 0.5;
  float thin = k.y < 1.0 ? mix(vnoise2(vec2(r * 57.0, 7.0)), 0.5, k.y) : 0.5;
  dens = saturate(dens * (0.5 + 1.0 * wide) * (0.66 + 0.68 * thin));
  float pale = vnoise2(vec2(r * 9.0, 1.0));
  float grain = k.z < 1.0 ? mix(vnoise2(vec2(r * 37.0, 4.0)), 0.5, k.z) : 0.5;
  vec3 ice = vec3(0.8, 0.74, 0.68);
  vec3 tone = mix(uWPlanetB, ice, saturate(pale + 0.45 * zb - 0.5 * zc - 0.15 * za)) * (1.0 - 0.45 * zc - 0.4 * zd + 0.08 * zb - 0.1 * za);
  return vec4(tone * (0.58 + 0.66 * grain) * dens, dens);
}
vec4 _ringSample(float r, float w){
  if (r + 0.5 * w < 1.22 || r - 0.5 * w > 2.36) return vec4(0.0);
  vec3 k = smoothstep(vec3(0.3), vec3(0.7), w * vec3(17.0, 57.0, 37.0) / 8.0);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 8; i++) sum += _ringAt(r + w * ((float(i) + 0.5) / 8.0 - 0.5), k);
  return sum * 0.125;
}
vec4 _planet(vec3 rd, float px){
  if (uWPlanet.w <= 0.0) return vec4(0.0);
  vec3 C = uWPlanet.xyz; float mu = dot(rd, C);
  if (mu < cos(min(uWPlanet.w * 2.7, 1.5))) return vec4(0.0);
  float R = sin(uWPlanet.w);
  vec3 A = uWPlanetRing.xyz, L = uWPlanetLight;
  float off = sqrt(max(1.0 - mu * mu, 0.0));
  float cover = saturate((R - off) / max(px, 1e-5) + 0.5);
  vec3 body = vec3(0.0); float tS = 1e9;
  if (cover > 0.0){
    tS = mu - sqrt(max(R * R - off * off, 0.0));
    vec3 N = normalize(rd * tS - C);
    vec3 X = normalize(cross(A, vec3(0.0, 0.0, 1.0))), Z = cross(X, A);
    vec3 s = vec3(dot(N, X), dot(N, A), dot(N, Z));
    float turb = gfbm(s * 2.6 + 4.0, 5);
    vec3 eddy = vec3(gfbm(s * 7.0, 4), gfbm(s * 7.0 + 5.0, 4), gfbm(s * 7.0 + 9.0, 4));
    float lat = s.y + turb * 0.045 + 0.035 * gfbm(s * vec3(9.0, 26.0, 9.0) + eddy * 1.8, 4);
    float band = vnoise2(vec2(lat * 9.0, 2.0)) * 0.55 + vnoise2(vec2(lat * 21.0 + 5.0, 7.0)) * 0.3 + vnoise2(vec2(lat * 57.0, 3.0)) * 0.15;
    vec3 albedo = mix(uWPlanetA, uWPlanetB, smoothstep(0.3, 0.72, band));
    albedo = mix(albedo, uWPlanetC, smoothstep(0.55, 0.75, vnoise2(vec2(lat * 13.0 + 11.0, 4.0))) * 0.65);
    albedo = mix(albedo, uWPlanetC * 0.8, smoothstep(0.45, 0.92, abs(s.y) + turb * 0.2));
    vec2 st = vec2(atan(s.x, s.z) + 0.6, (lat + 0.27) * 3.4);
    float storm = exp(-dot(st * vec2(2.2, 2.0), st * vec2(2.2, 2.0)));
    float swirl = vnoise(s * 16.0 + vec3(turb * 4.0));
    albedo = mix(albedo, uWPlanetB * 1.15 * (0.7 + 0.6 * swirl), storm * 0.85);
    albedo *= 0.9 + 0.22 * gfbm(s * vec3(14.0, 34.0, 14.0) + eddy * 3.0, 4);
    float NoL = dot(N, L), NoV = saturate(dot(N, -rd));
    float lit = smoothstep(-0.08, 0.35, NoL) * pow(saturate(NoL * 0.8 + 0.2), 0.8);
    float ringShine = uWPlanetRing.w > 0.5 ? saturate(dot(N, A * sign(dot(L, A))) * 0.5 + 0.5) : 0.0;
    body = albedo * (lit * 1.25 + 0.035 + 0.06 * ringShine) * (0.3 + 0.7 * pow(NoV, 0.45));
    body += mix(uWPlanetC, vec3(0.5, 0.65, 1.0), 0.5) * pow(1.0 - NoV, 3.0) * 0.07;
    body += mix(uWPlanetC, vec3(0.55, 0.7, 1.0), 0.4) * pow(1.0 - NoV, 3.0) * smoothstep(-0.2, 0.5, NoL) * 0.55;
    if (uWPlanetRing.w > 0.5){
      vec3 S = rd * tS;
      float den = dot(L, A);
      if (abs(den) > 1e-3){
        float s0 = dot(C - S, A) / den;
        if (s0 > 0.0) body *= 1.0 - 0.75 * _ringSample(length(S + L * s0 - C) / R, 2.0 * px / R).a;
      }
    }
  }
  vec3 halo = vec3(0.0);
  if (cover < 1.0 && off < R * 1.12){
    vec3 n = normalize(rd * mu - C);
    halo = mix(uWPlanetC, vec3(0.5, 0.65, 1.0), 0.5) * exp(-max(off - R, 0.0) / (R * 0.025)) * smoothstep(-0.3, 0.6, dot(n, L)) * 0.22 * (1.0 - cover);
  }
  vec3 ring = vec3(0.0); float ra = 0.0, tR = 1e9;
  if (uWPlanetRing.w > 0.5){
    float den = dot(rd, A);
    if (abs(den) > 1e-4){
      tR = dot(C, A) / den;
      if (tR > 0.0){
        vec3 P = rd * tR - C;
        float rr = length(P) / R;
        vec3 dr = tR * (P - A * (dot(P, rd) / den)) / (R * max(length(P), 1e-5));
        vec4 rs = _ringSample(rr, clamp(length(dr) * px * 0.75, 0.002, 0.8));
        ra = rs.a;
        if (ra > 0.001){
          float b = dot(P, L), h = b * b - dot(P, P) + R * R;
          float shade = 1.0 - 0.8 * smoothstep(-R * R * 0.9, R * R * 0.55, h) * (1.0 - smoothstep(-0.3 * R, 0.3 * R, b));
          float side = abs(dot(L, A)) * 0.6 + 0.45;
          ring = rs.rgb / ra * side * shade;
        }
      }
    }
  }
  vec3 col; float a;
  if (tR < tS){
    a = ra + cover * (1.0 - ra);
    col = ring * ra + body * cover * (1.0 - ra);
  } else {
    a = cover + ra * (1.0 - cover);
    col = body * cover + ring * ra * (1.0 - cover);
  }
  col += halo;
  return vec4(col, a);
}

vec3 _aurora(vec3 rd){
  if (uWSkyD.y <= 0.0 || rd.y < 0.02) return vec3(0.0);
  float j = fxStratum(gl_FragCoord.xy, 0.0);
  vec2 d1 = fxSkyCircle(0.004), d2 = fxSkyCircle(0.005), d3 = fxSkyCircle(0.003), d4 = fxSkyCircle(0.02);
  float stretch = 0.115 / (rd.y + 0.09);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 72; i++){
    float f = (float(i) + 0.25 + 0.5 * j) / 72.0;
    vec2 q = rd.xz * ((1.0 + f * 0.9) * stretch);
    vec4 w = noiseT(vec3(q * 0.7 + d1, 0.33));
    q += (vec2(w.z, w.y) - 0.5) * 0.75;
    float n = noiseT(vec3(q * 0.62 + vec2(d2.y, 0.0), 0.71 + d2.x)).b;
    float ribbon = exp(-abs(n - 0.5) * 58.0) + 0.5 * exp(-abs(n - 0.63) * 46.0);
    if (ribbon < 0.015) continue;
    float patchy = smoothstep(0.36, 0.62, noiseT(vec3(q * 0.23 + vec2(d3.y, 0.0), 0.12 + d3.x)).b);
    float striae = noiseT(vec3(mat2(0.8, 0.6, -0.6, 0.8) * q * 5.5 + vec2(0.0, d4.y), d4.x)).b;
    float top = mix(0.28, 1.0, smoothstep(0.36, 0.64, noiseT(vec3(q * 1.7, 0.4)).b));
    float hem = smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(top * 0.4, top, f));
    float glow = ribbon * patchy * hem * (0.22 + 2.3 * sq(smoothstep(0.42, 0.66, striae))) * (exp(-f * 2.6) + 1.3 * exp(-f * 14.0));
    vec3 cc = mix(vec3(0.08, 1.0, 0.42), vec3(0.1, 0.55, 0.65), smoothstep(0.12, 0.45, f));
    cc = mix(cc, vec3(0.5, 0.1, 0.55), smoothstep(0.4, 0.85, f));
    acc += cc * glow;
  }
  return acc * (uWSkyD.y * 0.0175) * smoothstep(0.02, 0.22, rd.y);
}

vec3 _drift(vec3 d){
  float rate = uWSkyA.w * 0.15, a = uWSkyB.w * rate, el = 0.0;
  if (uWLoop > 0.0){
    float w = TAU / uWLoop, A = rate / w;
    a = A * sin(w * uWSkyB.w);
    el = 0.3 * A * (cos(w * uWSkyB.w) - 1.0);
  }
  float c = cos(a), s = sin(a);
  vec3 r = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
  return el != 0.0 ? normalize(r + vec3(0.0, el, 0.0)) : r;
}
vec4 _cloudTexel(vec3 d){
  float el = asin(clamp(d.y, 0.0, 1.0)), az = atan(d.x, d.z), in_ = 0.0;
  vec4 fine = vec4(0.0);
  if (uWHero.y > 0.0){
    float x = az - uWHero.x; x = (x - TAU * floor(x / TAU + 0.5)) / uWHero.y;
    float v = (el - uWHero.z) / uWHero.w;
    in_ = smoothstep(1.0, 0.965, abs(x)) * smoothstep(1.0, 0.95, v);
    if (in_ > 0.0) fine = textureLod(uWSkyTex, (uWHeroAt.xy + vec2((x * 0.5 + 0.5) * uWHeroAt.z, 0.5 + clamp(v, 0.0, 1.0) * (uWHeroAt.w - 1.0))) / uWAtlas.xy, 0.0);
    if (in_ >= 1.0) return fine;
  }
  vec4 t = textureLod(uWSkyTex, vec2(az / TAU, (pow(el / (PI * 0.5), 0.7) * (uWAtlas.z - 1.0) + 0.5) / uWAtlas.y), 0.0);
  return mix(t, fine, in_);
}
vec3 _cloudLit(vec2 rg){
  rg *= rg;
  if (uWAir.x > 0.5) return uWCloudSun * (rg.x * (3.0 + 9.0 * rg.x * rg.x * rg.x) * uWSkyE.x) + uWCloudCol * (rg.y * 1.5 * uWSkyE.y);
  return uWCloudCol * (rg.y * 2.5 * uWSkyE.y * 1.2) + uWSunColor * (rg.x * 8.0 * uWSkyE.x * 0.11);
}
float _shade4(vec3 d, vec3 t1, vec3 t2){
  float amb = 0.0, cover = 0.0;
  for (int i = 0; i < 4; i++){
    vec4 t = _cloudTexel(normalize(d + ((i & 1) == 0 ? t1 : -t1) * 0.0022 + (i < 2 ? t2 : -t2) * 0.0022));
    amb += t.g * t.g * 2.5; cover += t.a;
  }
  if (uWAir.x > 0.5) amb *= 0.6;
  return amb / max(cover, 0.2);
}
vec4 _deck(vec3 rd, vec3 behind){
  if (uWSkyA.z <= 0.0 || uWSkyC.w <= 0.0 || rd.y < -0.004) return vec4(0.0);
  vec3 d = _drift(rd), col; vec4 t; float a, amb, haze;
  if (uWAir.x > 0.5){
    t = _cloudTexel(d);
    a = t.a;
    if (a < 0.002) return vec4(0.0);
    amb = t.g * t.g * 1.5; haze = saturate(t.b / a);
    col = _cloudLit(t.rg);
  } else {
    vec4 wob = noiseT(d * 21.0), wob2 = noiseT(d * 59.0);
    vec3 tear = noiseT(d * 8.3 + 0.19).rgb - 0.5;
    d = normalize(d + (wob.rgb - 0.5) * 0.0042 + (wob2.rgb - 0.5) * 0.0017 + tear * (0.022 * smoothstep(0.04, 0.45, d.y)));
    t = _cloudTexel(d);
    a = t.a;
    if (a < 0.002) return vec4(0.0);
    float edge = a * (1.0 - a);
    a = saturate(a + ((wob.a - 0.48) * 0.7 + (wob2.a - 0.48) * 0.6) * edge);
    float keep = a / max(t.a, 1e-4);
    float sun = t.r * t.r * 8.0 * keep; amb = t.g * t.g * 2.5 * keep; haze = saturate(t.b / max(t.a, 1e-4));
    col = uWCloudCol * amb * uWSkyE.y * 1.2 + uWSunColor * sun * uWSkyE.x * 0.11;
    float thin = 1.0 - smoothstep(0.15, 0.7, t.a);
    float lining = uWSkyA.x > 0.0 ? pow(0.5 + 0.5 * dot(rd, uWSunDir), 180.0) : 0.0;
    float lowSun = uWSkyB.z > 0.5 ? 1.0 : 1.0 - smoothstep(0.1, 0.35, uWSunDir.y);
    float paleEdge = smoothstep(1.05, 2.0, luma(col / max(a, 1e-3)) / max(luma(behind), 1e-4));
    col *= 1.0 - 0.27 * thin * (1.0 - lining) * paleEdge * lowSun;
    col += uWSunColor * (lining * (1.0 - smoothstep(0.1, 0.95, t.a)) * a * 0.14 * uWSkyE.x * uWSkyA.x);
    if (uWSunHor.a > 0.0 && uWSkyB.z < 0.5){
      float toward = saturate(dot(normalize(rd.xz + 1e-5), normalize(uWSunDir.xz + 1e-5)));
      col *= mix(vec3(1.0), vec3(1.2, 0.97, 0.8), sq(sq(toward)) * lowSun * 0.8);
    }
  }
  if (uWGlow.r + uWGlow.g + uWGlow.b > 0.0){
    float gz = atan(rd.x, rd.z) - uWGlow.a;
    float below = _cloudTexel(normalize(d + vec3(0.0, -0.02, 0.0))).g;
    float hang = saturate((t.g - below) * 6.0 + 0.35);
    float lump = smoothstep(0.36, 0.68, noiseT(d * 4.6 + 0.37).b * 0.65 + noiseT(d * 15.0).b * 0.35);
    col += uWGlow.rgb * (0.2 + 0.8 * pow(saturate(0.5 + 0.5 * cos(gz)), 3.0)) * exp(-max(rd.y, 0.0) * 5.5)
         * saturate(1.2 - amb / max(a, 0.05)) * a * (0.12 + 0.55 * hang + 0.6 * lump * lump) * 0.55;
  }
  float sheet = -1.0, here = 0.0;
  vec3 t1 = vec3(0.0), t2 = vec3(0.0);
  for (int i = 0; i < 4; i++){
    vec4 F = uWFlashCol[i];
    if (F.r + F.g + F.b <= 0.0) continue;
    vec4 D = uWFlashDir[i];
    vec3 push = vec3(noiseT(rd * 1.7 + D.xyz).b, noiseT(rd * 1.7 + D.xyz + 0.37).b, noiseT(rd * 1.7 + D.xyz + 0.71).b) - 0.5;
    vec3 delta = (rd - D.xyz) * vec3(1.0, 1.4, 1.0) + push * D.w * 2.4;
    float dist2 = dot(delta, delta) / (D.w * D.w);
    if (dist2 > 10.0) continue;
    if (sheet < 0.0){
      sheet = 0.7 + 0.6 * smoothstep(0.36, 0.66, noiseT(d * vec3(0.9, 2.1, 0.9)).b);
      t1 = normalize(cross(d, vec3(0.0, 1.0, 0.0)) + vec3(1e-5, 0.0, 0.0)); t2 = cross(d, t1);
      here = _shade4(d, t1, t2);
    }
    vec3 source = _drift(D.xyz), toward = source - d * dot(source, d);
    float there = _shade4(d + toward * (0.022 / max(length(toward), 0.022)), t1, t2);
    float pale = saturate(here * 0.75 - 0.08), rim = saturate((here - there) * 2.4);
    float core = exp(-dist2 * 2.4), wide = exp(-dist2 * 0.5) * (1.0 - smoothstep(7.0, 10.0, dist2));
    col += F.rgb * a * (core * (0.1 * sheet + 1.3 * pale * pale + 1.2 * rim) + wide * sheet * (0.025 + 0.2 * pale * pale + 0.28 * rim));
  }
  col = col * (1.0 - haze) + behind * a * haze;
  return vec4(col, a);
}
vec4 _clouds(vec3 rd, vec3 behind){ return _deck(rd, behind); }
vec4 fxClouds(vec3 rd){
  vec4 c = _clouds(rd, fxSkyBase(rd));
  return vec4(c.rgb / max(c.a, 1e-4), c.a);
}

vec3 _horizonAir(vec3 rd){
  vec3 low = fxSkyBase(normalize(vec3(rd.x, clamp(rd.y * 0.6, 0.02, 0.2), rd.z)));
  if (uWSkyA.z <= 0.0 || uWSkyC.w <= 0.0) return low * 0.92;
  vec3 w = _drift(rd);
  vec4 t = textureLod(uWSkyTex, vec2(atan(w.x, w.z) / TAU, (uWAtlas.y - 1.0) / uWAtlas.y), 0.0);
  float a = t.a, haze = saturate(t.b / max(a, 1e-4));
  vec3 deck = _cloudLit(t.rg);
  if (uWAir.x > 0.5) low = mix(low, deck / max(a, 0.25) * 1.25 + low * 0.06, 0.9 * smoothstep(0.7, 0.95, uWSkyA.z));
  deck = deck * (1.0 - haze) + low * a * haze;
  return mix(low * 0.92, deck + low * (1.0 - a), a * 0.8);
}

float _toSun(vec3 rd){
  if (uWAir.z <= 0.0) return 0.0;
  float mu = max(dot(normalize(rd.xz + 1e-5), normalize(uWSunDir.xz + 1e-5)), 0.0);
  return uWAir.z * mu * mu * mu * mu * mu * mu;
}
vec3 _farAir(vec3 rd, float m){
  vec3 air = _horizonAir(uWAir.x > 0.5 ? vec3(rd.x, max(rd.y, 0.36 * (1.0 - smoothstep(0.05, 0.95, m)) * (1.0 - _toSun(rd))), rd.z) : rd);
  if (uWSkyA.x > 0.0 && uWSkyB.z < 0.5){
    float mu = max(dot(rd, uWSunDir), 0.0), mu3 = mu * mu * mu;
    air *= 1.0 + 0.22 * mu3 * mu3 * (1.0 - m * m) * smoothstep(-0.02, 0.05, uWSunDir.y);
  }
  return air;
}
float _hazeMix(float haze, float el, float banks, float most){
  float air = saturate(haze * uWRidge.w * 1.05);
  float fog = saturate(uWSkyC.x * banks) * exp(-max(el, 0.0) / 0.022);
  return min(1.0 - (1.0 - air) * (1.0 - fog), most);
}
vec3 _hue(vec3 c){ return c / max(luma(c), 1e-4); }
vec3 _landFlash(vec3 rd){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++){
    vec4 F = uWFlashCol[i];
    if (F.r + F.g + F.b <= 0.0) continue;
    float facing = 0.5 + 0.5 * dot(normalize(rd.xz + 1e-5), normalize(uWFlashDir[i].xz + 1e-5));
    sum += F.rgb * (0.015 + 0.13 * facing * facing * facing * facing);
  }
  return sum;
}

vec4 _ridges(vec3 rd){
  if (uWRidge.x <= 0.0 || uWSkyC.w <= 0.0) return vec4(0.0);
  float el = asin(clamp(rd.y, -1.0, 1.0));
  if (el >= uWSkyC.z || el <= uWSkyC.y) return vec4(0.0);
  float az = fract(atan(rd.x, rd.z) / TAU) * 2.0;
  float strip = min(floor(az), 1.0);
  float u = (1.0 + (az - strip) * (uWAtlas.x - 2.0)) / uWAtlas.x;
  float row = uWAtlas.z + strip * uWAtlas.w + 0.5 + saturate((el - uWSkyC.y) / (uWSkyC.z - uWSkyC.y)) * (uWAtlas.w - 1.0);
  vec4 t = textureLod(uWSkyTex, vec2(u, row / uWAtlas.y), 0.0);
  float cov = t.a;
  if (cov < 0.003) return vec4(0.0);
  float sun = t.r * t.r * 2.0, sky = t.g * t.g, haze = saturate(t.b / cov);
  float lum = sky / cov;
  float snowy = smoothstep(0.3, 0.52, lum);
  float wood = (1.0 - smoothstep(0.045, 0.08, lum)) * saturate(uWPlain.a * 4.0);
  vec3 rock = mix(vec3(1.0), _hue(uWRidgeCol), 0.6) * uWSkyF.z;
  float scree = smoothstep(0.52, 0.66, noiseT(rd * vec3(17.0, 41.0, 17.0) + 0.11).b);
  float scrub = smoothstep(0.55, 0.68, noiseT(rd * vec3(37.0, 71.0, 37.0) + 0.47).b) * saturate(uWPlain.a * 4.0);
  rock *= mix(vec3(1.0), vec3(1.2, 1.1, 0.94), scree * 0.75);
  rock = mix(rock, _hue(uWWood.rgb) * 0.8, scrub * 0.55);
  vec3 tint = mix(rock, _hue(uWWood.rgb) * 0.9, wood);
  tint = mix(tint, vec3(1.0), snowy);
  vec3 light = uWSunColor * sun * 0.3 * uWSkyE.z + (uWRidgeAmb + _landFlash(rd)) * sky * 0.9;
  vec3 land = tint * light + uWRidgeCol * 0.08 * cov * (1.0 - snowy);
  float banks = 0.75 + 0.5 * smoothstep(0.34, 0.66, noiseT(vec3(rd.x * 1.1 + 0.2, rd.y * 7.0, rd.z * 1.1)).b);
  float m = max(_hazeMix(haze, el, banks, 0.9), min(0.02 + 0.3 * haze, 0.9));
  return vec4(mix(land, _farAir(rd, m) * 0.93 * cov, m), cov);
}
vec4 fxRidges(vec3 rd){
  vec4 r = _ridges(rd);
  return vec4(r.rgb / max(r.a, 1e-4), r.a);
}

float _near(float foot, float size){ return saturate(1.5 - foot / size); }
vec3 _plain(vec3 rd, float px){
  float el = asin(clamp(rd.y, -1.0, -0.0004));
  float r = min(0.035 / tan(-el), 60.0);
  vec2 p = normalize(rd.xz + 1e-6) * r;
  float rise = (vnoise2(p * 0.9 + 5.0) - 0.5) * 0.018 + (vnoise2(p * 3.1 + 2.0) - 0.5) * 0.007;
  r = min((0.035 - rise * smoothstep(0.3, 1.5, r)) / tan(-el), 60.0);
  p = normalize(rd.xz + 1e-6) * r;
  float foot = r * r / 0.035 * px * 0.3 + r * px;
  float deep = r * r / 0.035 * px;
  float keepM = _near(max(foot, deep * 0.6), 0.3), keepS = _near(max(foot, deep * 0.6), 0.075), keepF = _near(max(foot, deep * 0.6), 0.02), keepG = _near(foot, 0.004);
  vec2 q = fxPlainWarp(p, keepS);
  float farmed = step(0.001, uWPlain.a);
  vec2 sunward = normalize(uWSunDir.xz + 1e-5);
  float big = noiseT(vec3(q * 0.13, 0.17)).b, mid = noiseT(vec3(q * 0.55, 0.53)).b, small = noiseT(vec3(q * 2.3, 0.81)).b;
  vec4 fine = noiseT(vec3(q * 9.0, 0.29)), grain = noiseT(vec3(q * 41.0, 0.66));
  float keepH = _near(foot, 0.0022), tus = 0.5, stones = 0.5;
  if (keepH > 0.0){
    vec2 m = mat2(0.8, 0.6, -0.6, 0.8) * p * 1000.0;
    tus = vnoise2(m * 0.31) * 0.62 + vnoise2(mat2(0.6, -0.8, 0.8, 0.6) * m * 0.93 + 7.0) * 0.38;
    float fineEnough = _near(foot, 0.0004);
    if (fineEnough > 0.0) stones = mix(0.5, vnoise2(m * 2.3 + 19.0), fineEnough);
  }
  float patchy = big * 0.42 + mid * 0.36 * keepM + small * 0.22 * keepS + 0.18 * (1.0 - keepM) + 0.11 * (1.0 - keepS)
               + (fine.r - 0.72) * 0.2 * keepF + (grain.r - 0.72) * 0.08 * keepG + (tus - 0.5) * 0.07 * keepH;
  vec3 alb = mix(uWPlain.rgb, uWPlainB, fxBlot(patchy, 0.515, 0.04 + 0.05 * (1.0 - keepS) + 0.02 * keepF));
  float parcel = noiseT(vec3(q * 1.7, 0.64)).g;
  alb *= 1.0 + (fxBlot(parcel, 0.47, 0.03) - 0.5) * 0.3 * keepS + (mid - 0.5) * 0.45 * keepM;
  alb *= 1.0 + (fxBlot(fine.a, 0.5, 0.05) - 0.5) * 0.5 * keepF + (grain.a - 0.47) * 0.9 * keepG;
  alb *= 1.0 + ((smoothstep(0.3, 0.7, tus) - 0.5) * 0.7 + (smoothstep(0.55, 0.85, stones) - smoothstep(0.45, 0.15, stones)) * 0.3) * keepH;
  float wn0 = noiseT(vec3(q * 4.4, 0.22)).r + (fine.a - 0.5) * 0.2 * keepF;
  float scrub = fxBlot(wn0, 0.825, 0.02) * keepF * farmed;
  alb = mix(alb, uWWood.rgb * (1.0 + 1.2 * (grain.a - 0.4) * keepG), scrub * 0.8);
  float fields = 1.0 - uWDusk.y;
  float keepP = _near(max(deep * 0.5, foot), 0.16) * fields;
  if (keepP > 0.0){
    vec2 cw = q * 4.2 + (noiseT(vec3(q * 0.8, 0.21)).bg - 0.5) * 2.2 + (noiseT(vec3(q * 3.7, 0.37)).bg - 0.5) * 0.55;
    ivec2 cell = ivec2(floor(cw)); vec2 cf = fract(cw);
    float d1 = 9.0, d2 = 9.0; vec3 id = vec3(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
      vec3 h = hashI3(ivec3(cell + ivec2(x, y), 41));
      vec2 d = vec2(x, y) + 0.15 + 0.7 * h.xy - cf;
      float l = dot(d, d);
      if (l < d1){ d2 = d1; d1 = l; id = h; } else if (l < d2) d2 = l;
    }
    float kind = fract(id.z * 7.13), tone = fract(id.x * 11.7 + id.y * 5.3);
    vec3 field = kind < 0.3 ? uWPlain.rgb * 0.72 : kind < 0.55 ? uWPlainB * 1.18 : kind < 0.75 ? mix(uWPlain.rgb, uWPlainB, 0.5) * 1.1 : alb;
    float grainy = clamp(luma(alb) / max(luma(mix(uWPlain.rgb, uWPlainB, 0.5)), 1e-4), 0.7, 1.3);
    alb = mix(alb, field * (0.78 + 0.44 * tone) * mix(1.0, grainy, 0.35), keepP * (0.45 + 0.4 * farmed));
    float edge = (sqrt(d2) - sqrt(d1)) / 4.2;
    float wide = 0.0035 + foot * 0.5;
    float hedge = (1.0 - smoothstep(wide * 0.5, wide * 1.6, edge)) * step(0.45, fract(id.y * 3.7)) * farmed * fields * _near(deep * 0.5, 0.04) * min(1.0, 0.005 / wide)
                * smoothstep(0.34, 0.62, fine.a + 0.45 * (small - 0.5));
    alb = mix(alb, uWWood.rgb * (0.8 + 0.7 * fine.a), hedge * 0.85);
  }
  float sn = noiseT(vec3(q * 0.62 + (noiseT(vec3(q * 2.1, 0.9)).bg - 0.5) * 0.09, 0.73)).b;
  float sd = abs(sn - 0.5);
  float spread = fwidth(sn);
  float bankW = 0.02 + spread, lineW = 0.0035 + spread * 0.5;
  float damp = (1.0 - smoothstep(bankW * 0.3, bankW, sd + (fine.a - 0.5) * 0.02 * keepF)) * min(1.0, 0.03 / bankW);
  float bed = (1.0 - smoothstep(lineW * 0.4, lineW, sd)) * min(1.0, 0.004 / lineW) * _near(deep * 0.3, 0.06)
            * smoothstep(0.3, 0.6, fine.b + 0.4 * (mid - 0.5));
  if (farmed * fields > 0.0){
    alb = mix(alb, uWWood.rgb * (0.9 + 0.8 * grain.a * keepG + 0.4 * (1.0 - keepG)), damp * (0.25 + 0.65 * fxBlot(small, 0.5, 0.08)));
    alb = mix(alb, uWWood.rgb * 0.45, bed);
  } else {
    alb = mix(alb, uWPlainB * 1.22, bed * 0.8 + damp * 0.12);
    alb = mix(alb, uWPlain.rgb * 0.7, damp * (1.0 - bed) * fxBlot(fine.a, 0.55, 0.08) * 0.6 * keepF);
  }
  float wood = 0.0, cast_ = 0.0;
  if (uWPlain.a > 0.0){
    float soft = 0.006 + 0.02 * (1.0 - keepS);
    wood = fxWoods(q, uWPlain.a, keepS, soft);
    float reach = clamp(0.012 / max(uWSunDir.y, 0.1), 0.012, 0.07);
    cast_ = fxWoods(q + sunward * reach, uWPlain.a, keepS, soft) * (1.0 - wood);
    float rimLit = wood * (1.0 - fxWoods(q + sunward * 0.022, uWPlain.a, keepS, soft));
    float keepC = _near(max(foot, deep * 0.25), 0.03);
    float crown = noiseT(vec3(p * 7.0, 0.43)).g, up = noiseT(vec3((p + sunward * 0.004) * 7.0, 0.43)).g;
    float lumps = mix(1.0, saturate(0.85 + (crown - up) * 2.6) * (0.45 + 1.5 * crown * crown), keepC);
    float stand = 0.62 + 0.75 * smoothstep(0.34, 0.66, noiseT(vec3(q * 3.3, 0.14)).b);
    alb = mix(alb, uWWood.rgb * lumps * stand * (1.0 + 0.8 * (grain.a - 0.45) * keepG), wood);
    alb *= 1.0 + 0.7 * rimLit;
  }
  vec2 toSun = normalize(uWSunDir.xz + 1e-5) * 0.12;
  float roll = noiseT(vec3(q * 0.3, 0.12)).b - noiseT(vec3((q + toSun) * 0.3, 0.12)).b;
  float relief = clamp(1.0 + roll * (1.5 + 3.0 * (1.0 - saturate(uWSunDir.y * 1.6))), 0.6, 1.4);
  float shade = 1.0;
  if (uWSkyA.z > 0.0 && uWSkyA.z < 0.85)
    shade = 1.0 - 0.45 * smoothstep(0.56 - 0.22 * uWSkyA.z, 0.76 - 0.22 * uWSkyA.z, noiseT(vec3(p * 0.085 + fxSkyCircle(0.0008).x, 0.05)).b);
  vec3 amb = uWRidgeAmb + _landFlash(rd);
  vec3 sunlit = uWSunColor * max(uWSunDir.y, 0.0) * shade * relief * 0.3 * uWSkyE.z * (1.0 - 0.8 * cast_);
  vec3 land = alb * (sunlit + amb * (0.6 - 0.25 * wood) * mix(1.0, relief, 0.4)) * 0.85 + uWRidgeCol * 0.08;
  float bank = smoothstep(0.34, 0.66, noiseT(vec3(q * 0.42 + 0.5, 0.36)).b);
  float banks = mix(1.0, 0.35 + 1.15 * bank, smoothstep(0.25, 1.1, r)) * smoothstep(-0.05, 0.4, r);
  if (uWWood.a > 0.0){
    float ln = noiseT(vec3(q * 0.23 + 0.37, 0.44)).b + (noiseT(vec3(q * 1.4, 0.71)).b - 0.5) * 0.12;
    float water = fxBlot(ln, 0.71 - uWWood.a * 0.15, 0.004) * smoothstep(0.35, 0.9, r);
    if (water > 0.0){
      vec2 ripple = fxSkyCircle(0.02);
      float wave = (noiseT(vec3(p * 23.0 + vec2(0.0, ripple.y), ripple.x)).b - 0.5) * 0.04;
      vec3 rr = normalize(vec3(rd.x, max(-rd.y + wave, 0.002), rd.z));
      vec3 refl = fxSkyBase(rr) * 0.85 + uWSunColor * pow(max(dot(rr, uWSunDir), 0.0), 220.0) * 0.6 * shade;
      float F = 0.04 + 0.96 * pow(1.0 - saturate(-rd.y), 6.0);
      land = mix(land, mix(alb * amb * 0.2, refl, F), water);
      land = mix(land, uWWood.rgb * amb * 0.4, water * (1.0 - water) * 2.0);
    }
  }
  float mist = smoothstep(1.2, 5.0, r) * (0.1 + r * 0.075) * (0.3 + 1.4 * bank);
  float haze = 1.0 - exp(-max(r - 0.5, 0.0) / 14.0 - mist);
  float m = _hazeMix(haze, el, banks, 0.97);
  return mix(land, _farAir(rd, m), m);
}

vec4 _plume(vec3 rd){
  if (uWVolcano.w <= 0.0) return vec4(0.0);
  float az = atan(rd.x, rd.z) - uWVolcano.x;
  az -= TAU * floor(az / TAU + 0.5);
  float el = asin(clamp(rd.y, -1.0, 1.0)), h = el - uWVolcano.y;
  if (h < -0.04 || abs(az) > 0.9) return vec4(0.0);
  float up = max(h, 0.0);
  float x = az - up * 0.35 - up * up * 1.6;
  float rad = 0.009 + up * 0.36 + 0.02 * smoothstep(0.0, 0.08, up);
  if (abs(x) > rad * 2.4 && (abs(az) > 0.19 || h > 0.11)) return vec4(0.0);
  float t = uWSkyB.w;
  float rise = up > 0.0 ? log(1.0 + up * 40.0) * 1.4 : h * 50.0;
  vec3 q = vec3((x / rad) * 0.2, rise * 0.4 - t * 0.02, 0.37);
  vec4 n = noiseT(q), m = noiseT(q * 2.6 + vec3(0.31, -t * 0.03, 0.2));
  float lumps = (n.r - 0.66) * 2.2 + (m.r - 0.7) * 1.1 + (noiseT(q * 7.0).a - 0.45) * 0.5;
  float body = 1.0 - abs(x) / rad + lumps * 0.9;
  float a = smoothstep(0.0, 0.4, body) * smoothstep(-0.006, 0.012, h) * (1.0 - smoothstep(0.22, 0.34, h));
  float side = sign(sin(atan(uWSunDir.x, uWSunDir.z) - uWVolcano.x));
  float lit = saturate((n.r - noiseT(q + vec3(0.035 * side, 0.025, 0.0)).r) * 6.0 + 0.3);
  vec3 ash = uWCloudCol * (0.25 + 0.6 * saturate(body)) + uWSunColor * lit * 0.014 + uWRidgeAmb * 0.06;
  vec3 fire = vec3(1.0, 0.27, 0.045);
  float foot = exp(-up / 0.028) * (0.3 + 1.4 * smoothstep(0.45, 0.78, m.r));
  ash += fire * foot * 0.45;
  vec4 col = vec4(ash * a, a);
  float crater = exp(-sq(az / 0.011) - sq((h - 0.002) / 0.0045)) * (0.6 + 0.7 * noiseT(vec3(az * 30.0, h * 40.0 - t * 0.2, 0.1)).b);
  col.rgb += fire * (crater * 1.2 + 0.04 * exp(-sq(az / 0.06) - sq(h / 0.035)));
  col.rgb *= uWVolcano.z;
  col.a *= uWVolcano.z;
  return col;
}

vec3 _rain(vec3 rd, vec3 c){
  if (uWSkyF.y <= 0.0 || rd.y > 0.2) return c;
  float az = atan(rd.x, rd.z) - fxSkyCircle(0.004).x, y = max(rd.y, -0.02);
  vec2 k0 = vec2(cos(az), sin(az));
  float lean = vnoise(vec3(k0 * 2.6, 2.0));
  float shear = vnoise(vec3(k0 * 6.0, y * 17.0)) - 0.5;
  float a2 = az + y * (-0.15 + 1.1 * lean) + sq(y) * 2.4 * (lean - 0.45) + shear * 0.07;
  vec2 k = vec2(cos(a2), sin(a2));
  float body = vnoise(vec3(k * 5.0, 4.0)) * 0.68 + vnoise(vec3(k * 15.0, y * 11.0 + 9.0)) * 0.24 + vnoise(vec3(k * 41.0, y * 30.0)) * 0.08;
  float cell = smoothstep(0.5, 0.8, body), core = smoothstep(0.64, 0.86, body);
  if (cell <= 0.0) return c;
  float falling = vnoise(vec3(k * 46.0, y * 7.0 + uWSkyB.w * 0.6));
  if (uWLoop > 0.0) falling = mix(falling, vnoise(vec3(k * 46.0, y * 7.0 + (uWSkyB.w - uWLoop) * 0.6)), smoothstep(uWLoop - 1.5, uWLoop, uWSkyB.w));
  float streak = 0.91 + 0.18 * falling;
  float foot = 0.006 + 0.075 * sq(vnoise(vec3(k * 7.0, 5.0)));
  float fall = smoothstep(0.19, 0.045, rd.y) * smoothstep(-0.025, foot, rd.y);
  vec3 murk = fxSkyBase(normalize(vec3(rd.x, 0.05, rd.z))) * 0.72;
  return mix(c, murk, saturate((cell * 0.75 + core * 0.55) * streak * fall * uWSkyF.y));
}
vec3 _slot(vec3 rd){
  if (uWSlot.a <= 0.0 || rd.y > 0.16) return vec3(0.0);
  vec3 turned = _drift(rd);
  float az = atan(turned.x, turned.z);
  vec3 ring = vec3(cos(az), sin(az), 0.0);
  float n = noiseT(ring * 1.3 + vec3(0.21, 0.4, uWSkyF.w * 0.1)).b;
  float high = 0.02 + 0.13 * saturate((n - 0.36) * 2.4);
  float pale = smoothstep(0.5, 0.72, noiseT(ring * 1.1 + vec3(0.6, 0.1, 0.4)).b);
  float mottled = 0.7 + 0.6 * smoothstep(0.35, 0.68, noiseT(vec3(ring.xy * 2.4, rd.y * 9.0)).b);
  vec3 tone = uWSlot.rgb * mix(vec3(0.17, 0.22, 0.3), vec3(0.68, 0.68, 0.68), pale);
  return tone * uWSlot.a * mottled * (1.0 - smoothstep(high * 0.25, high * 1.2, rd.y)) * smoothstep(-0.01, 0.012, rd.y);
}
vec2 _starsOut(vec3 rd, vec3 behind, bool space){
  if (space) return vec2(1.0, 0.0);
  float k = 1.0 - smoothstep(0.025, 0.13, luma(behind));
  bool moon = uWSkyB.z > 0.5;
  float up = moon ? 0.0 : smoothstep(-0.03, 0.06, uWSunDir.y);
  if (uWSkyA.x > 0.0){
    float radius = moon ? 0.019 * uWSkyD.z : 0.0095 * uWSkyD.w;
    k *= smoothstep(radius * 1.6, radius * 4.5, acos(clamp(dot(rd, uWSunDir), -1.0, 1.0)));
  }
  return vec2(k, 0.15 * up);
}
vec3 fxFarLand(vec3 rd, float px){
  vec4 hill = _ridges(rd);
  vec3 ground = hill.a < 0.999 ? _plain(rd, px) : vec3(0.0);
  return _rain(rd, ground * (1.0 - hill.a) + hill.rgb);
}
vec3 fxSky(vec3 rd){
  float px = max(length(fwidth(rd)), 3e-4);
  if (uWRidge.x > 0.0 && uWSkyC.w > 0.0 && rd.y < -0.0004) return fxFarLand(rd, px);
  vec3 c = fxSkyBase(rd) + _slot(rd);
  vec4 cloud = _clouds(rd, c);
  float through = 1.0 - cloud.a;
  vec4 ridge = _ridges(rd);
  if (ridge.a > 0.999) return _rain(rd, ridge.rgb);
  if (through > 0.003){
    bool space = uWSkyB.y > 0.0;
    float air = space ? 1.0 : smoothstep(-0.01, 0.2, rd.y);
    float wide = uWSkyB.y > 0.0 ? uWSkyB.y : uWSkyD.x;
    vec3 far = vec3(0.0);
    float dense = 0.0;
    if (wide > 0.0){
      vec3 neb = fxNebula(rd);
      if (space) neb *= 0.72 + 0.56 * noiseT(rd * 37.0).b;
      dense = saturate(luma(neb) * 55.0) * min(wide, 1.0);
      far += neb * wide;
    }
    float glare = saturate(luma(uWSkyHorizon) * 7.0);
    if (uWSkyA.y > 0.0 && rd.y > -0.05){
      vec2 out_ = _starsOut(rd, c, space);
      vec3 stars = max(_stars(rd, px, dense) * uWSkyA.y - out_.y, 0.0);
      far += stars * (space ? 1.0 : smoothstep(0.17 * glare, 0.25 + 0.25 * glare, rd.y)) * out_.x;
    }
    vec4 pl = _planet(rd, px);
    if (!space && pl.a + pl.r + pl.g + pl.b > 0.0){
      float low = 1.0 - smoothstep(0.0, 0.32, rd.y);
      vec3 hue = clamp(uWSkyHorizon / max(luma(uWSkyHorizon), 1e-4), 0.0, 1.6);
      pl.rgb *= mix(vec3(1.0), hue * 0.62, low * 0.85);
    }
    if (pl.a > 0.0 || dot(pl.rgb, pl.rgb) > 0.0) far = far * (1.0 - pl.a) + pl.rgb;
    far += _aurora(rd);
    c += far * air * (1.0 - smoothstep(0.0, 0.5, cloud.a) * 0.3);
  }
  c = c * through + cloud.rgb;
  if (uWDusk.w < 0.5) c += _disc(rd, px) * (through * through * through);
  vec4 plume = _plume(rd);
  c = c * (1.0 - plume.a) + plume.rgb;
  c = c * (1.0 - ridge.a) + ridge.rgb;
  return _rain(rd, c);
}
`;

  FX.glsl.atmos = `
#include <sky>
uniform vec4 uWFog;
uniform vec4 uWEdge;
vec3 _fog(vec3 col, vec3 ro, vec3 p){
  if (uWFog.x <= 0.0) return col;
  vec3 d = p - ro; float len = length(d); vec3 rd = d / max(len, 1e-4);
  float k = max(uWFog.y, 1e-4), dy = rd.y;
  float run = abs(dy) < 1e-4 ? len : (1.0 - exp(-k * dy * len)) / (k * dy);
  float amount = uWFog.x * exp(-k * (ro.y - uWFog.z)) * max(run, 0.0);
  float f = min(1.0 - exp(-amount), uWFog.w);
  float lift = uWAir.x > 0.5 ? mix(0.24, 0.015, smoothstep(0.05, 0.95, f)) * (1.0 - _toSun(rd)) : 0.015;
  vec3 air = fxSkyBase(normalize(vec3(rd.x, max(rd.y, lift), rd.z)));
  float heavy = smoothstep(0.55, 0.85, uWSkyA.z);
  if (heavy > 0.0) air = mix(air, _horizonAir(rd), heavy);
  return mix(col, air, f);
}
vec3 fxAtmos(vec3 col, vec3 ro, vec3 p){
  col = _fog(col, ro, p);
  if (uWEdge.y <= 0.0 || uWRidge.x <= 0.0 || uWSkyC.w <= 0.0) return col;
  vec2 off = p.xz - uWEdge.zw;
  float reach = length(off);
  if (reach <= uWEdge.x * 0.85) return col;
  vec3 rd = normalize(p - ro);
  reach += (vnoise2(p.xz * 0.045) - 0.5) * uWEdge.x * 0.22 + (vnoise2(p.xz * 0.19) - 0.5) * uWEdge.x * 0.08;
  float e = smoothstep(uWEdge.x, uWEdge.y, reach) * (1.0 - smoothstep(-0.004, 0.028, rd.y));
  if (e <= 0.0) return col;
  vec3 low = normalize(vec3(rd.x, min(rd.y, -0.007), rd.z));
  float level = smoothstep(-0.02, -0.008, rd.y);
  vec3 land = level < 1.0 ? fxFarLand(low, 0.0015) : vec3(0.0);
  if (level > 0.0) land = mix(land, _plain(low, 0.0015), level);
  return mix(col, land, e);
}
`;

  FX.glsl.worldlight = `
#include <surface>
#include <shadowmap>
#include <lightshadow>
#include <volumelights>
#include <atmos>
uniform vec3 uWAmbSky, uWAmbGround;
uniform vec4 uWPointPos[8];
uniform vec4 uWPointCol[8];
vec3 fxWorldLight(Surface s, vec3 p, vec3 v, float shadow){
  vec3 col = fxSunLight(s, v, uWSunDir, uWSunColor) * shadow * gFxShade + fxAmbient(s, v, uWAmbSky, uWAmbGround);
  vec3 albedo = s.albedo * (1.0 - s.metal), f0 = mix(vec3(0.04), s.albedo, s.metal);
  for (int i = 0; i < 8; i++){
    vec4 C = uWPointCol[i];
    if (C.r + C.g + C.b <= 0.0) continue;
    vec3 L = uWPointPos[i].xyz - p; float w = uWPointPos[i].w, d2 = dot(L, L) + w * w + 1e-4;
    float wide = sqrt(saturate(s.rough * s.rough + w / (2.0 * sqrt(d2))));
    vec3 lit = shadeGGX(s.n, v, normalize(L), albedo, wide, f0) * C.rgb / d2 * mix(1.0, s.ao, 0.5);
    if (lit.r + lit.g + lit.b > 2e-4) lit *= fxPointShadow(i, p, s.n);
    col += lit;
  }
  if (uLightGain > 0.0) col += volumeLights(p, s.n, v, albedo, s.rough, f0) * mix(1.0, s.ao, 0.5);
  return col;
}
`;

  const CLOUD_FS = `
#include <common>
#include <noisetex>
uniform vec2 uSize;
uniform vec3 uSun;
uniform vec4 uC0;
uniform vec4 uC1;
uniform vec4 uC2;
uniform vec4 uC3;
out vec4 o;
const float RP = 1500.0;
int TYPE;
float shell(vec3 rd, float h){ float b = RP * rd.y; return -b + sqrt(b * b + h * (2.0 * RP + h)); }
float altitude(vec3 p){ return (dot(p.xz, p.xz) + p.y * (p.y + 2.0 * RP)) / (length(p + vec3(0.0, RP, 0.0)) + RP); }
float weather(vec2 q){
  float a = noiseT(vec3(q / uC3.x + uC2.z * 0.371, 0.21 + uC2.z * 0.13)).b;
  vec2 r = mat2(0.8, 0.6, -0.6, 0.8) * q;
  float b = noiseT(vec3(r / (uC3.x * 0.37) + 0.5, 0.63)).b;
  return 0.64 * a + 0.36 * b;
}
float density(vec3 p, bool fine){
  float alt = altitude(p);
  float base = uC0.x, top = uC0.y;
  vec2 q = p.xz + vec2(uC2.z * 17.3, uC2.z * 9.1);
  float w = weather(q);
  if (TYPE < 3) w += (noiseT(vec3(q / (uC3.x * 2.7) + 0.37 + uC2.z * 0.11, 0.87)).b - 0.5) * 0.3;
  float away = length(p.xz);
  if (TYPE < 2) w -= 0.085 * smoothstep(16.0, 55.0, away);
  if (uC3.w > 0.0) w += uC3.w * (0.26 * smoothstep(7.0, 26.0, away) - 0.2);
  float cov = saturate((w - (0.5 + (0.5 - uC0.z) * 0.24)) / uC3.y + 0.5);
  if (TYPE == 3) cov = saturate(0.55 + 0.45 * cov);
  if (TYPE == 4) cov = saturate(0.34 + 0.8 * cov);
  if (cov <= 0.0) return 0.0;
  if (TYPE >= 3){
    vec3 c1 = curlT(vec3(q / 8.5, alt / 4.0 + 0.61)), c2 = curlT(vec3(q / 2.7, alt / 2.0 + 0.23));
    vec2 cq = q + c1.xy * (TYPE == 5 ? 1.7 : 1.0) + c2.xy * 0.42;
    float ca = alt + c2.z * 0.35 + c1.z * 0.5;
    vec4 u1 = noiseT(vec3(cq / (uC1.x * 1.05), ca / (uC1.x * 0.55) + 0.47)), u2 = noiseT(vec3(cq / (uC1.x * 0.36), ca / (uC1.x * 0.22) + 0.83));
    float bump = (u1.b - 0.5) * 1.25 + (u2.r - 0.74) * 0.75 + (u2.a - 0.48) * 0.3;
    base += bump * (TYPE == 4 ? 1.45 : TYPE == 5 ? 1.3 : 0.62);
  }
  if (TYPE == 0) top = mix(base + 0.55, uC0.y, saturate((w - 0.42) * 4.5));
  if (TYPE == 1 || TYPE == 2){
    base += noiseT(vec3(q / 11.0, 0.31)).b * 0.3 - 0.08;
    base = max(base, uC0.x);
    top = mix(base + 0.3, uC0.y, saturate((noiseT(vec3(q / 7.5, 0.57)).b - 0.36) * 2.6 + (w - 0.5) * 2.0));
  }
  float h = (alt - base) / (top - base);
  if (h <= 0.0 || h >= 1.0) return 0.0;
  vec3 cw = curlT(vec3(q / (uC1.x * 1.9), alt / (uC1.x * 1.9) + 0.31));
  vec3 pp = vec3(q.x, alt, q.y) + cw * uC1.w;
  vec4 n = noiseT(pp / uC1.x + vec3(0.13, 0.37, 0.71));
  float shape = saturate((n.r - 0.6) / 0.28) * 0.72 + saturate((n.g - 0.28) / 0.44) * 0.36;
  float prof;
  if (TYPE == 0) prof = smoothstep(0.0, 0.09, h) * smoothstep(1.0, 0.18, h);
  else if (TYPE == 1) prof = smoothstep(0.0, 0.14, h) * smoothstep(1.0, 0.35, h);
  else if (TYPE == 2) prof = smoothstep(0.0, 0.2, h) * smoothstep(1.0, 0.5, h);
  else if (TYPE == 3) prof = smoothstep(0.0, 0.16, h) * smoothstep(1.0, 0.45, h);
  else prof = smoothstep(0.0, 0.08, h) * smoothstep(1.0, 0.55, h);
  if (TYPE >= 2) shape = mix(shape, 0.72, TYPE == 2 ? 0.45 : TYPE == 3 ? 0.3 : 0.12);
  float d = saturate((shape * prof - (1.0 - cov)) / max(cov, 0.08));
  if (d <= 0.0) return 0.0;
  if (fine){
    float core = smoothstep(0.22, 0.6, d);
    vec4 m = noiseT(pp / uC1.y + cw * 0.17);
    float e = m.g * 0.62 + m.a * 0.38;
    float er = mix(e, 1.0 - e, saturate(h * 3.5));
    float amount = min(uC1.z * (TYPE < 2 ? 1.0 + 1.25 * (1.0 - cov) : 1.0), 0.9) * (1.0 - (TYPE < 3 ? 0.88 : 0.3) * core);
    d = saturate((d - er * amount) / (1.0 - er * amount));
    vec4 m2 = noiseT(pp / (uC1.y * 0.34) - cw * 0.23);
    float e2 = 1.0 - (m2.g * 0.55 + m2.a * 0.45);
    d = saturate(d - e2 * e2 * (TYPE < 2 ? 0.24 : 0.16) * (1.0 - d * 0.8) * (1.0 - (TYPE < 3 ? 1.0 : 0.4) * core));
  }
  if (TYPE < 2) d *= mix(0.18, 1.0, smoothstep(0.06, 0.62, cov));
  return d;
}
float sunDepth(vec3 p){
  float tau = 0.0, s = 0.07, t = 0.0;
  for (int i = 0; i < 7; i++){
    t += s * 0.5;
    tau += density(p + uSun * t, i < 4) * s;
    t += s * 0.5; s *= 1.6;
  }
  return tau * uC0.w;
}
float upDepth(vec3 p){
  return (density(p + vec3(0.0, 0.12, 0.0), true) * 0.2 + density(p + vec3(0.0, 0.38, 0.0), false) * 0.34 + density(p + vec3(0.0, 0.9, 0.0), false) * 0.55) * uC0.w;
}
float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * mu, 1.5); }
float sunEnergy(float tau, float mu){
  float e = 0.0, a = 1.0, b = 1.0, c = 1.0;
  for (int i = 0; i < 3; i++){
    e += a * exp(-tau * b) * mix(hg(mu, -0.22 * c), hg(mu, 0.66 * c), 0.55);
    a *= 0.55; b *= 0.32; c *= 0.55;
  }
  return e;
}
vec4 cirrus(vec3 rd, float mu){
  float t = shell(rd, 8.5);
  vec2 q = rd.xz * t + vec2(uC2.z * 31.0, uC2.z * 57.0);
  vec2 w = vec2(0.8, 0.6);
  vec2 s = vec2(dot(q, w), dot(q, vec2(-w.y, w.x)));
  vec2 sweep = curlT(vec3(s / 130.0, 0.7)).xy * 1.3, curl = curlT(vec3(s / 41.0, 0.2)).xy * 0.3;
  vec2 a = s + sweep + curl;
  float hook = 2.2 * sq(saturate(noiseT(vec3(s / vec2(75.0, 44.0), 0.3)).b * 2.4 - 1.0));
  a.y += hook;
  float big = noiseT(vec3(a / vec2(190.0, 95.0), 0.15)).b;
  float mid = noiseT(vec3(a / vec2(75.0, 16.0), 0.55)).b;
  float fib = noiseT(vec3(a / vec2(48.0, 3.2), 0.85)).b;
  float hair = noiseT(vec3((s + sweep * 1.1 + curlT(vec3(s / 29.0, 0.5)).xy * 0.22 + vec2(0.0, hook * 0.6)) / vec2(27.0, 2.2), 0.35)).g;
  float fine = noiseT(vec3((s + sweep * 0.8 + curlT(vec3(s / 19.0, 0.9)).xy * 0.2 + vec2(0.0, hook * 1.2)) / vec2(16.0, 1.2), 0.6)).g;
  float torn = smoothstep(0.34, 0.68, noiseT(vec3(a / vec2(31.0, 19.0), 0.45)).b);
  float tuft = noiseT(vec3(a / vec2(24.0, 9.0), 0.05)).b;
  float cov = smoothstep(0.62 - uC2.y * 0.2, 0.74, big * 0.6 + mid * 0.4) * (0.2 + 0.8 * smoothstep(0.34, 0.62, tuft));
  float d = cov * smoothstep(0.46, 0.84, fib * 0.6 + (hair * 0.3 + fine * 0.26) * (0.35 + 0.85 * torn) + 0.06) * (0.55 + 0.7 * smoothstep(0.4, 0.65, mid));
  d = saturate(d * 1.15) * saturate(uC2.y * 1.7) * 0.72;
  float sun = 0.22 * mix(hg(mu, -0.2), hg(mu, 0.55), 0.5) + 0.62;
  return vec4(sun, 0.85, t, d);
}
void main(){
  TYPE = int(uC2.x + 0.5);
  float u = gl_FragCoord.x / uSize.x;
  float v = saturate((gl_FragCoord.y - 0.5) / (uSize.y - 1.0));
  float el = pow(v, 1.0 / 0.7) * PI * 0.5;
  float az = u * TAU;
  vec3 rd = vec3(cos(el) * sin(az), sin(el), cos(el) * cos(az));
  float mu = dot(rd, uSun);
  float t0 = shell(rd, max(uC0.x - (TYPE >= 3 ? 0.75 : 0.0), 0.05)), t1 = shell(rd, uC0.y);
  t1 = min(t1, t0 + 46.0);
  int steps = int(mix(150.0, 72.0, smoothstep(0.02, 0.6, rd.y)));
  float ds = (t1 - t0) / float(steps);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float T = 1.0, sunSum = 0.0, ambSum = 0.0, distSum = 0.0, aSum = 0.0;
  for (int i = 0; i < 150; i++){
    if (i >= steps || T < 0.012) break;
    float t = t0 + (float(i) + jit) * ds;
    vec3 p = rd * t;
    float d = density(p, true);
    if (d <= 0.001) continue;
    float a = 1.0 - exp(-d * uC0.w * ds);
    float tau = sunDepth(p);
    float powder = 1.0 - exp(-d * 6.0 - tau * 0.55);
    float e = sunEnergy(tau, mu) * mix(1.0, 0.45 + 0.85 * powder, saturate(0.65 - 0.65 * mu));
    float h = saturate((altitude(p) - uC0.x) / (uC0.y - uC0.x));
    float up = upDepth(p);
    float amb = mix(0.34, 1.0, sqrt(h)) * (0.22 + 0.78 * exp(-up * uC3.z * 0.55));
    if (TYPE >= 3){
      float alt = altitude(p);
      vec2 cq = p.xz + curlT(vec3(p.xz / 14.0, 0.17)).xy * 3.0 + curlT(vec3(p.xz / 4.0, alt / 3.0)).xy * 1.1;
      float thick = smoothstep(0.36, 0.66, noiseT(vec3(cq / 13.0, alt / 9.0 + 0.29)).b * 0.56 + noiseT(vec3(cq / 4.6, alt / 3.5 + 0.71)).b * 0.3 + noiseT(vec3(cq / 1.7, alt / 1.3 + 0.13)).b * 0.14);
      vec2 range = TYPE == 4 ? vec2(2.3, 0.34) : TYPE == 5 ? vec2(1.8, 0.45) : vec2(1.45, 0.6);
      amb = (0.24 + 0.82 * exp(-up * uC3.z * 0.7 - d * 0.6)) * (0.72 + 0.28 * h) * mix(range.x, range.y, thick);
    }
    float w = T * a;
    sunSum += w * e; ambSum += w * amb; distSum += w * t; aSum += w;
    T *= 1.0 - a;
  }
  float alpha = 1.0 - T;
  float haze = 0.0;
  if (aSum > 1e-4) haze = 1.0 - exp(-sq(distSum / aSum / uC2.w) * 1.1);
  float sunOut = sunSum, ambOut = ambSum, hazeOut = haze * alpha;
  if (uC2.y > 0.0 && T > 0.02){
    vec4 c = cirrus(rd, mu);
    float ca = c.a * T;
    float ch = 1.0 - exp(-sq(c.z / (uC2.w * 2.4)) * 1.1);
    sunOut += c.x * ca; ambOut += c.y * ca; hazeOut += ch * ca;
    alpha += ca;
  }
  float low = 1.0 - smoothstep(0.0, 0.035, rd.y);
  hazeOut = mix(hazeOut, alpha, low);
  if (TYPE == 4){
    float n = noiseT(vec3(cos(az), sin(az), 0.0) * 1.3 + vec3(0.21, 0.4, uC2.z * 0.1)).b;
    float open = mix(0.14, 1.0, smoothstep(0.004, 0.018 + 0.13 * saturate((n - 0.36) * 2.4), rd.y));
    sunOut *= open; ambOut *= open; hazeOut *= open; alpha *= open;
  }
  o = vec4(sunOut, ambOut, hazeOut, alpha);
}`;

  const CLOUD_ENCODE_FS = `
#include <common>
uniform sampler2D uSrc;
out vec4 o;
void main(){
  ivec2 size = textureSize(uSrc, 0), p = ivec2(gl_FragCoord.xy);
  int kw = max(5, size.x * 5 / 4096), kn = max(2, size.x * 2 / 4096);
  vec4 s = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    ivec2 q = ivec2((p.x + x + size.x) % size.x, clamp(p.y + y, 0, size.y - 1));
    s += texelFetch(uSrc, q, 0) * float((2 - abs(x)) * (2 - abs(y)));
  }
  s /= 16.0;
  if (s.a > 0.9){
    vec4 wide = vec4(0.0);
    for (int y = -5; y <= 5; y++) for (int x = -5; x <= 5; x++){
      ivec2 q = ivec2((p.x + x * kw + size.x) % size.x, clamp(p.y + y * kw, 0, size.y - 1));
      wide += texelFetch(uSrc, q, 0);
    }
    float inside = smoothstep(0.7, 0.95, wide.a / 121.0) * smoothstep(0.9, 1.0, s.a);
    if (inside > 0.0){
      vec2 here = s.rg / s.a, cap = wide.rg / max(wide.a, 1e-3);
      vec2 held = min(here, cap) + max(here - cap, 0.0) * 0.18;
      vec4 near_ = vec4(0.0);
      for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++){
        ivec2 q = ivec2((p.x + x * kn + size.x) % size.x, clamp(p.y + y * kn, 0, size.y - 1));
        near_ += texelFetch(uSrc, q, 0) * float((5 - abs(x)) * (5 - abs(y)));
      }
      held = mix(held, near_.rg / max(near_.a, 1e-3), 0.55);
      s.rg = mix(here, held, inside) * s.a;
    }
  }
  vec4 e = vec4(sqrt(saturate(s.r / 8.0)), sqrt(saturate(s.g / 2.5)), saturate(s.b), saturate(s.a));
  vec4 n = vec4(hash12(gl_FragCoord.xy), hash12(gl_FragCoord.xy + 17.0), hash12(gl_FragCoord.xy + 41.0), hash12(gl_FragCoord.xy + 67.0)) - 0.5;
  o = saturate(e + n / 255.0 * step(1e-4, e));
}`;

  const CLOUD_HORIZON_FS = `
#include <common>
#include <cloudpack>
uniform sampler2D uSrc;
uniform float uWidth;
uniform vec2 uRange;
out vec4 o;
void main(){
  ivec2 size = textureSize(uSrc, 0);
  float u = gl_FragCoord.x / uWidth;
  vec4 acc = vec4(0.0); float total = 0.0;
  int centre = int(u * float(size.x)), stride = max(2, size.x * 2 / 4096);
  for (int i = -128; i <= 128; i++){
    float w = 1.0 - abs(float(i)) / 129.0;
    int x = (centre + i * stride + size.x * 2) % size.x;
    for (int j = 0; j < 4; j++){
      float el = 0.012 + 0.022 * float(j);
      int y = int(pow(el / (PI * 0.5), 0.7) * float(size.y - 1) + 0.5);
      acc += texelFetch(uSrc, ivec2(x, y), 0) * w; total += w;
    }
  }
  vec4 s = acc / total;
  vec4 e = vec4(uRange.x < 4.0 ? fxPackSun(s.r) : sqrt(saturate(s.r / uRange.x)), sqrt(saturate(s.g / uRange.y)), saturate(s.b), saturate(s.a));
  o = saturate(e + (hash12(vec2(gl_FragCoord.x, 3.0)) - 0.5) / 255.0 * step(1e-4, e));
}`;

  const LAND_NOISE = `
vec3 vnd(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  ivec2 c = ivec2(i);
  float a = hashI3(ivec3(c, 5)).x, b = hashI3(ivec3(c + ivec2(1, 0), 5)).x, d = hashI3(ivec3(c + ivec2(0, 1), 5)).x, e = hashI3(ivec3(c + ivec2(1, 1), 5)).x;
  float k1 = b - a, k2 = d - a, k4 = a - b - d + e;
  return vec3(2.0 * (a + k1 * u.x + k2 * u.y + k4 * u.x * u.y) - 1.0, 2.0 * du * (vec2(k1, k2) + k4 * u.yx));
}
const mat2 ROT = mat2(1.6, 1.2, -1.2, 1.6);
float crags(vec2 p, int oct, float erosion){
  float s = 0.0, a = 0.56, w = 1.0; vec2 d = vec2(0.0);
  for (int i = 0; i < oct; i++){
    vec3 n = vnd(p);
    float r = 1.0 - abs(n.x); r *= r;
    d += n.yz * 0.5;
    s += a * r * w / (1.0 + dot(d, d) * erosion);
    w = clamp(r * 1.7, 0.25, 1.0);
    p = ROT * p + 1.7; a *= 0.5;
  }
  return s;
}
vec3 gullies(vec2 p, vec2 side){
  ivec2 ip = ivec2(floor(p)); vec2 f = fract(p);
  vec3 sum = vec3(0.0); float total = 0.0;
  for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++){
    vec3 h = hashI3(ivec3(ip + ivec2(i, j), 23));
    vec2 d = f - vec2(i, j) - (h.xy - 0.5) * 0.9;
    float w = exp(-dot(d, d) * 2.0);
    float k = TAU * (0.62 + 0.76 * h.z), a = dot(d, side) * k;
    sum += vec3(cos(a), -sin(a) * k * side) * w;
    total += w;
  }
  return sum / total;
}
`;

  const HEIGHT_FS = `
#include <common>
#include <noise>
${LAND_NOISE}
uniform vec2 uSize;
uniform vec4 uRidge;
uniform vec4 uStyle;
out vec4 o;
float band(float r, float a, float b, float c, float d){ return smoothstep(a, b, r) * (1.0 - smoothstep(c, d, r)); }
float massif(vec2 dir, float seed){ return smoothstep(0.22, 0.78, vnoise2(dir * 2.6 + seed * 7.31) * 0.72 + vnoise2(dir * 6.1 + seed) * 0.28); }
float terrace(float h, float k, float w, float cone){
  float t = h * k, f = fract(t);
  float a = saturate((f - 0.2) / 0.29), c = 0.22 + 0.24 * cone;
  return (floor(t) + c * a * a + (1.0 - c) * smoothstep(0.507 - w, 0.507 + w, f)) / k;
}
float shapeOf(vec2 q, int style, int oct, float erosion, float texel){
  vec2 w = vec2(vnd(q * 0.6).x, vnd(q * 0.6 + 4.3).x);
  float h = crags(q + w * 0.45, oct, erosion);
  if (style == 1){
    float bite = (crags(q * 2.6 + w * 0.8, 4, 0.3) - 0.5) * 0.15 + (vnd(q * 9.0 + w * 2.0).x) * 0.018;
    float m = terrace(saturate(crags(q * 0.62 + w * 0.3, 4, 0.1) * 1.25 - 0.12 + bite), 2.0, clamp(texel * 3.0, 0.015, 0.06), vnoise2(q * 7.0 + w * 3.0));
    return m * 0.92 * (0.86 + 0.28 * vnoise2(q * 2.3 + 5.0)) + h * 0.1 + 0.03 * crags(q * 5.0, 4, 0.5) + 0.008 * vnoise2(q * 19.0);
  }
  if (style == 2) return pow(h, 1.45) * 1.3 + 0.07 * crags(q * 6.0, 4, 0.2);
  return h;
}
float mass_(vec2 p, int band_, int style, float seed){
  float r = length(p); vec2 dir = p / r;
  float amp, size, m;
  if (band_ == 1){
    float r1 = r + (vnoise2(p * 2.1 + seed) - 0.5) * 0.5 + (vnoise2(p * 6.3) - 0.5) * 0.14;
    m = band(r1, 1.05, 1.75, 2.9, 4.0); amp = uRidge.y * 2.3 * (0.25 + 1.05 * massif(dir, seed + 1.0)); size = 0.95;
  } else if (band_ == 2){
    m = band(r, 3.6, 4.9, 6.4, 8.6); amp = mix(uRidge.y, uRidge.x, 0.62) * 5.6 * (0.2 + 1.05 * massif(dir, seed + 2.0)); size = 1.9;
  } else {
    m = band(r, 8.0, 11.5, 17.5, 23.0); amp = uRidge.x * 13.5 * (0.15 + 1.15 * massif(dir, seed + 3.0)); size = 4.1;
  }
  if (m <= 0.0) return 0.0;
  vec2 q = p / size + seed * (band_ == 1 ? 3.0 : band_ == 2 ? 5.0 : 11.0);
  vec2 w = vec2(vnd(q * 0.6).x, vnd(q * 0.6 + 4.3).x);
  float h = crags(q + w * 0.45, 4, band_ == 1 ? 0.5 : 0.32);
  if (style == 2) h = pow(h, 1.3) * 1.2;
  return h * amp * m;
}
vec3 erode(vec2 p, vec3 hg, float L, float bite, float texel){
  vec2 bend = vec2(vnd(p / L * 0.7 + 3.1).x, vnd(p / L * 0.7 + 8.7).x) * 0.4;
  for (int i = 0; i < 7; i++){
    if (L < texel * 2.4) break;
    float s = length(hg.yz);
    vec2 up = hg.yz / max(s, 1e-4);
    vec3 c = gullies(p / L + bend + float(i) * 7.3, vec2(-up.y, up.x));
    float v = saturate(c.x * 0.5 + 0.5), k = sqrt(1.0 - v + 0.05);
    float own = 0.12 + 1.1 * smoothstep(0.24, 0.76, vnoise2(p / L * 0.29 + float(i) * 5.7 + 1.3));
    float a = bite * L * smoothstep(0.06, 0.62, s) * own * smoothstep(1.6, 6.0, L / texel);
    hg.x += (0.66 - k) * a;
    hg.yz += c.yz * (0.25 / k) * a / L;
    L *= 0.5; bend *= 1.3; bite *= 0.94;
  }
  return hg;
}
float eroded(vec2 p, int band_, int style, float seed, float texel){
  float size = band_ == 1 ? 0.95 : band_ == 2 ? 1.9 : 4.1, e = 0.012 * size;
  float h = mass_(p, band_, style, seed);
  if (h <= 0.0) return 0.0;
  vec2 g = vec2(mass_(p + vec2(e, 0.0), band_, style, seed) - h, mass_(p + vec2(0.0, e), band_, style, seed) - h) / e;
  vec3 hg = erode(p, vec3(h, g), size * 0.42, style == 2 ? 0.3 : 0.25, texel);
  float rough = crags(p / size * 9.0 + 2.0, 4, 0.15) - 0.45;
  return hg.x + rough * 0.012 * size * smoothstep(0.25, 0.9, length(hg.yz)) * smoothstep(0.0, 0.03 * size, h);
}
void main(){
  float az = gl_FragCoord.x / uSize.x * TAU + uRidge.w;
  float r = ${R0.toFixed(3)} * pow(${(R1 / R0).toFixed(5)}, gl_FragCoord.y / uSize.y);
  vec2 p = vec2(sin(az), cos(az)) * r, dir = p / r;
  int style = int(uStyle.x + 0.5);
  float seed = uStyle.y;
  float h = 0.0;
  float r1 = r + (vnoise2(p * 2.1 + seed) - 0.5) * 0.5 + (vnoise2(p * 6.3) - 0.5) * 0.14;
  float m1 = band(r1, 1.05, 1.75, 2.9, 4.0), m2 = band(r, 3.6, 4.9, 6.4, 8.6), m3 = band(r, 8.0, 11.5, 17.5, 23.0);
  float texel = r * max(TAU / uSize.x, ${Math.log(R1 / R0).toFixed(5)} / uSize.y);
  if (style == 0 || style == 2){
    if (m1 > 0.0) h = max(h, eroded(p, 1, 0, seed, texel));
    if (m2 > 0.0) h = max(h, eroded(p, 2, style, seed, texel));
    if (m3 > 0.0) h = max(h, eroded(p, 3, style, seed, texel));
    m1 = m2 = m3 = 0.0;
  }
  if (m1 > 0.0){
    float amp = uRidge.y * 2.3 * (0.25 + 1.05 * massif(dir, seed + 1.0));
    float n = shapeOf(p / 0.95 + seed * 3.0, style == 1 ? 1 : 0, 7, 0.55, texel / 0.95);
    h = max(h, n * amp * m1);
  }
  if (m2 > 0.0){
    float amp = mix(uRidge.y, uRidge.x, 0.62) * 5.6 * (0.2 + 1.05 * massif(dir, seed + 2.0));
    float n = shapeOf(p / 1.9 + seed * 5.0, style, 8, 0.4, texel / 1.9);
    h = max(h, n * amp * m2);
  }
  if (m3 > 0.0){
    float amp = uRidge.x * 13.5 * (0.15 + 1.15 * massif(dir, seed + 3.0));
    float n = shapeOf(p / 4.1 + seed * 11.0, style, 9, 0.3, texel / 4.1);
    h = max(h, n * amp * m3);
  }
  if (style == 3){
    float zone = band(r, 1.3, 2.0, 6.4, 8.2);
    if (zone > 0.0){
      vec2 wq = p + 0.2 * vec2(vnd(p * 2.3).x, vnd(p * 2.3 + 5.7).x) + 0.055 * vec2(vnd(p * 9.0).x, vnd(p * 9.0 + 2.2).x);
      float group = smoothstep(0.42, 0.7, vnoise2(p * 0.8 + seed * 3.0));
      vec2 fq = vec2(dot(wq, vec2(0.8, 0.6)), dot(wq, vec2(-0.6, 0.8)) * 2.3);
      float n = vnoise2(fq * 2.7 + seed) * 0.6 + vnoise2(fq * 6.4) * 0.27 + vnoise2(fq * 15.0) * 0.13;
      float stem = 0.2 * smoothstep(0.5, 0.64, n) + 0.55 * smoothstep(0.62, 0.72, n) + 0.25 * smoothstep(0.72, 0.9, n);
      float top = 0.18 + 1.0 * crags(wq * 3.0, 5, 0.2) + 0.14 * (vnoise2(wq * 17.0) - 0.5);
      float broken = 0.72 + 0.55 * crags(wq * 11.0 + 3.0, 4, 0.2);
      h = max(h, h * 0.6 + stem * top * broken * group * zone * uRidge.y * r * 1.7);
    }
  }
  if (uStyle.w > 0.5){
    vec2 v = vec2(sin(uStyle.z), cos(uStyle.z)) * 13.0;
    float d = length(p - v), R = 5.6;
    if (d < R){
      float H = uRidge.x * 13.0 * 1.75;
      float th = atan(p.x - v.x, p.y - v.y);
      float gully = vnoise2(vec2(cos(th), sin(th)) * 9.0 + d * 0.5) * 0.6 + vnoise2(vec2(cos(th), sin(th)) * 23.0 + d) * 0.4;
      float cone = H * pow(1.0 - d / R, 1.55) * (0.88 + 0.24 * gully);
      float crater = 0.62;
      if (d < crater) cone -= (1.0 - sq(d / crater)) * H * 0.09 * (0.6 + 0.8 * gully);
      h = max(h, cone);
    }
  }
  o = vec4(h, 0.0, 0.0, 1.0);
}`;

  const SPIRES_FS = `
#include <common>
uniform sampler2D uSrc;
uniform float uKeep;
out vec4 o;
void main(){
  ivec2 size = textureSize(uSrc, 0), p = ivec2(gl_FragCoord.xy);
  float h0 = texelFetch(uSrc, p, 0).r, best = 0.0;
  for (int d = 0; d < 4; d++){
    ivec2 D = d == 0 ? ivec2(1, 0) : d == 1 ? ivec2(0, 1) : d == 2 ? ivec2(1, 1) : ivec2(1, -1);
    float v[13];
    for (int j = 0; j < 13; j++){
      ivec2 q = p + D * (j - 6);
      v[j] = texelFetch(uSrc, ivec2((q.x + size.x) % size.x, clamp(q.y, 0, size.y - 1)), 0).r;
    }
    for (int k = 0; k < 7; k++){
      float m = v[k];
      for (int j = 1; j < 7; j++) m = min(m, v[k + j]);
      best = max(best, m);
    }
  }
  o = vec4(mix(min(best, h0), h0, uKeep), 0.0, 0.0, 1.0);
}`;

  const LAND_FS = `
#include <common>
#include <noise>
#include <skywoods>
uniform float uForest;
${LAND_NOISE}
uniform sampler2D uHeight;
uniform vec2 uSize;
uniform vec4 uRidge;
uniform vec4 uStyle;
uniform vec3 uSun;
uniform vec2 uElev;
out vec4 o;
const float EYE = 0.035;
const float LR = ${Math.log(R1 / R0).toFixed(6)};
float ground(float az01, float r){ return textureLod(uHeight, vec2(az01, log(r / ${R0.toFixed(3)}) / LR), 0.0).r; }
float canopy(vec2 p, float r, float g0){
  if (r > 4.6) return 0.0;
  float high = smoothstep(0.004, 0.02, g0);
  float stand = 0.0;
  if (uStyle.w > 0.0 && high > 0.0) stand = smoothstep(0.42, 0.62, vnoise2(p * 3.3) * 0.7 + vnoise2(p * 9.0) * 0.3) * uStyle.w * high;
  if (uForest > 0.0 && high < 1.0) stand = max(stand, fxWoods(fxPlainWarp(p, 1.0), uForest, 1.0, 0.012) * 0.85 * (1.0 - high));
  stand *= smoothstep(0.43, 0.8, r + (vnoise2(p * 11.0) - 0.5) * 0.3 + (vnoise2(p * 4.0 + 2.0) - 0.5) * 0.7);
  float tallness = 0.4 + 0.75 * smoothstep(0.3, 0.7, vnoise2(p * 3.4 + 4.0));
  stand *= smoothstep(0.17, 0.3, vnoise2(p * 6.3 + 9.0) * 0.75 + vnoise2(p * 17.0) * 0.25);
  if (stand <= 0.0) return 0.0;
  vec2 g = p / 0.0095; ivec2 c = ivec2(floor(g));
  float crumple = 1.0 + (vnoise2(p * 420.0) - 0.5) * 0.8;
  float best = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    ivec2 k = c + ivec2(x, y); vec3 h = hashI3(ivec3(k, 7));
    vec2 d = g - (vec2(k) + 0.1 + 0.8 * h.xy);
    float l = length(d) * crumple, rad = 0.45 + 0.45 * h.z;
    float in_ = saturate(1.0 - sq(l / rad));
    float crown = mix(sqrt(in_), in_ * in_, step(0.68, fract(h.z * 7.3)));
    best = max(best, crown * (0.3 + 0.75 * h.z * h.z + 0.25 * fract(h.z * 13.7)));
  }
  return best * stand * min(tallness, 1.0);
}
float surface(float az01, float r){
  float g = ground(az01, r);
  vec2 p = vec2(sin(az01 * TAU), cos(az01 * TAU)) * r;
  return g + canopy(p, r, g) * 0.024;
}
vec4 shade(float az01, float el){
  float te = tan(el), r = 0.42, prev = r;
  if (el > uRidge.x * 1.75 + 0.02) return vec4(0.0);
  bool hit = false;
  float jump = int(uStyle.x + 0.5) == 1 ? 0.012 : 10.0;
  for (int i = 0; i < 1000; i++){
    float y = EYE + r * te;
    if (te > 0.0 && y > 2.8) break;
    float g = ground(az01, r);
    bool wood = r < 4.6 && (uForest > 0.0 || (uStyle.w > 0.0 && g > 0.003));
    float clear = y - g - (wood ? 0.028 : 0.0);
    if (clear < 0.0 && y < surface(az01, r)){ hit = true; break; }
    prev = r;
    r += clear < 0.0 ? r * (wood ? 0.0013 : 0.0028) : max(r * 0.0028, min(clear * 0.55 / (1.0 + abs(te)), jump * r));
    if (r > ${R1.toFixed(3)}) break;
  }
  if (!hit) return vec4(0.0);
  float a = prev, b = r;
  for (int i = 0; i < 7; i++){
    float m = 0.5 * (a + b);
    if (EYE + m * te < surface(az01, m)) b = m; else a = m;
  }
  r = b;
  float az = az01 * TAU;
  vec2 radial = vec2(sin(az), cos(az)), tang = vec2(cos(az), -sin(az));
  vec2 p = radial * r;
  float g = ground(az01, r);
  float tall = max(EYE + r * te - g, 0.0);
  float stands = el < 0.0 ? max(smoothstep(0.001, 0.008, g), smoothstep(0.0006, 0.0028, tall)) : 1.0;
  if (stands <= 0.0) return vec4(0.0);
  float dr = r * 0.0036, da = TAU / float(textureSize(uHeight, 0).x) * 1.2;
  float hr = (ground(az01, r + dr) - ground(az01, r - dr)) / (2.0 * dr);
  float ha = (ground(az01 + da / TAU, r) - ground(az01 - da / TAU, r)) / (2.0 * da * r);
  vec2 grad = radial * hr + tang * ha;
  float ny0 = inversesqrt(1.0 + dot(grad, grad));
  int style = int(uStyle.x + 0.5);
  float amp = r < 3.9 ? uRidge.y * 2.3 : r < 8.6 ? mix(uRidge.y, uRidge.x, 0.62) * 5.6 : uRidge.x * 13.5;
  const float D = 0.045;
  vec2 fall = radial * (ground(az01, r + D) - ground(az01, r - D))
            + tang * (ground(az01 + D / (r * TAU), r) - ground(az01 - D / (r * TAU), r));
  fall /= 2.0 * D;
  float slope = length(fall);
  vec2 up = fall / max(slope, 1e-4);
  float foot = r * max(TAU * 0.5 / (uSize.x - 2.0), 1.5 * (uElev.y - uElev.x) / (uSize.y - 1.0));
  float talus = 0.0;
  if (slope > 0.3 && slope < 1.4){
    vec2 a1 = p + up * 0.07, a2 = p + up * 0.15;
    float up1 = (ground(atan(a1.x, a1.y) / TAU, length(a1)) - g) / 0.07, up2 = (ground(atan(a2.x, a2.y) / TAU, length(a2)) - g) / 0.15;
    float above = max(up1, up2) + (vnoise2(p * 31.0) - 0.5) * 0.3;
    talus = smoothstep(0.12, 0.55, above - slope) * smoothstep(1.4, 0.95, slope) * smoothstep(0.3, 0.55, slope);
  }
  float steepW = smoothstep(0.16, 0.6, slope);
  float k1 = smoothstep(2.0, 4.0, 1.0 / 6.0 / foot) * steepW, k2 = smoothstep(2.0, 4.0, 1.0 / 17.0 / foot) * steepW;
  k1 *= 0.15 + 1.5 * smoothstep(0.3, 0.72, vnoise2(p * 1.7 + 6.0));
  k2 *= 0.15 + 1.5 * smoothstep(0.3, 0.72, vnoise2(p * 4.9 + 2.0));
  vec3 g1 = vec3(0.0), g2 = vec3(0.0);
  float deep1 = clamp(amp * 0.08, 0.004, 0.024), deep2 = deep1 * 0.32;
  if (k1 + k2 > 0.0){
    vec2 bend = vec2(vnd(p * 2.3 + 3.1).x, vnd(p * 2.3 + 8.7).x) * 0.35 + vec2(vnd(p * 13.0 + 5.3).x, vnd(p * 13.0 + 1.9).x) * 0.16;
    g1 = gullies(p * 6.0 + bend, vec2(-up.y, up.x));
    vec2 f2 = fall + g1.yz * 6.0 * deep1 * k1;
    g2 = gullies(p * 17.0 + bend * 2.7 + 11.0, normalize(vec2(-f2.y, f2.x) + 1e-5));
    grad += (g1.yz * 6.0 * deep1 * k1 + g2.yz * 17.0 * deep2 * k2) * (1.0 - 0.75 * talus) * (style == 1 ? 0.7 : 1.0);
  }
  float channel = (saturate(-g1.x * 1.4) * k1 + 0.5 * saturate(-g2.x * 1.4) * k2) * (1.0 - 0.7 * talus);
  float rib = (saturate(g1.x * 1.4) * k1 + 0.5 * saturate(g2.x * 1.4) * k2) * (1.0 - 0.7 * talus);
  vec3 f1 = vnd(p * 11.0), f2n = vnd(p * 31.0);
  grad += (f1.yz * 11.0 * 0.009 + f2n.yz * 31.0 * 0.0028) * (1.0 - 0.6 * talus);
  float k4 = smoothstep(2.0, 4.0, 1.0 / 97.0 / foot), k5 = smoothstep(2.0, 4.0, 1.0 / 270.0 / foot);
  if (k4 > 0.0) grad += vnd(p * 97.0 + 5.0).yz * 97.0 * 0.0009 * k4 * (1.0 - 0.75 * talus);
  if (k5 > 0.0) grad += vnd(p * 270.0 + 9.0).yz * 270.0 * 0.0003 * k5 * (1.0 - 0.75 * talus);
  if (style == 3){ vec3 f3 = vnd(p * 67.0), f4 = vnd(p * 24.0 + 7.0); grad += f3.yz * 67.0 * 0.0034 + f4.yz * 24.0 * 0.006; }
  vec3 n = normalize(vec3(-grad.x, 1.0, -grad.y));
  float y = EYE + r * te;
  float vis = 1.0;
  if (uSun.y > -0.02 && dot(n, uSun) > 0.0){
    vec3 s0 = vec3(p.x, max(g, y) + 0.004, p.y);
    float t = 0.02;
    for (int i = 0; i < 46; i++){
      vec3 q = s0 + uSun * t;
      float rq = length(q.xz);
      if (rq < ${R0.toFixed(3)} || rq > ${R1.toFixed(3)} || q.y > 2.6) break;
      float c = q.y - ground(atan(q.x, q.z) / TAU, rq);
      vis = min(vis, saturate(0.5 + c / (t * 0.06)));
      if (vis <= 0.0) break;
      t *= 1.13; t += 0.004;
    }
  }
  float rel = g / max(amp, 1e-3);
  float e = dr * 1.6, ea = da * 1.6 / TAU;
  float hollow = clamp((ground(az01, r + e) + ground(az01, r - e) + ground(az01 + ea, r) + ground(az01 - ea, r) - 4.0 * g) / e * 2.2, -1.0, 1.0);
  float tone = vnoise2(p * 17.0) * 0.6 + vnoise2(p * 53.0) * 0.4;
  float strata = vnoise2(vec2(y * 70.0 + dot(p, vec2(5.0, -3.2)) + vnoise2(p * 0.4 + 2.0) * 12.0 + vnoise2(p * 1.6) * 3.0 + vnoise2(p * 5.0) * 2.0, 3.0));
  float steep = 1.0 - n.y;
  float alb = 0.125 + 0.075 * (tone - 0.5) - 0.05 * hollow + 0.06 * (strata - 0.4) * smoothstep(0.1, 0.35, steep);
  alb *= 1.0 - 0.14 * smoothstep(0.55, 0.95, vnoise2(p * 2.1 + 9.0));
  float bench = 0.0;
  if (style == 1 || style == 3){
    float yy = y * 75.0 + 7.0 * (vnoise2(vec2(y * 13.0, 4.0)) - 0.5) + 2.0 * floor(3.0 * vnoise2(p * 0.8)) / 3.0 + vnoise2(p * 1.3) * 0.6
             + (vnoise2(vec2(y * 31.0, 9.0)) - 0.5) * 1.6;
    int bed = int(floor(yy));
    float tone0 = hashI3(ivec3(bed, 2, 9)).x, tone1 = hashI3(ivec3(bed + 1, 2, 9)).x;
    float beds = mix(tone0, tone1, smoothstep(0.82, 0.98, fract(yy))) - 0.5;
    float thin = vnoise2(vec2(yy * 4.3, 1.0)) - 0.5;
    float wall = smoothstep(0.08, 0.4, steep);
    float shown = 0.5 + 0.85 * smoothstep(0.3, 0.7, vnoise2(p * 3.1 + vec2(y * 9.0, 0.0)));
    alb *= 1.0 + (beds * 0.72 + thin * 0.18) * shown * (0.25 + 0.75 * wall) * (style == 3 ? 0.35 : 1.0) * (1.0 - 0.8 * talus);
    if (style == 1) bench = smoothstep(0.56, 0.68, vnoise2(vec2(yy * 0.23, 5.0))) * min(shown, 1.0) * wall * (1.0 - talus);
    alb *= 1.0 + 0.24 * bench;
    alb *= 1.0 - 0.34 * wall * (1.0 - talus) * smoothstep(0.62, 0.8, vnoise2(p * 46.0 + vnoise2(p * 13.0) * 2.0))
         * smoothstep(0.3, 0.68, vnoise2(p * 5.3 + 8.0));
  }
  alb *= 1.0 - 0.18 * channel;
  alb = mix(alb, alb * 1.3 + 0.02 + 0.09 * (vnoise2(p * 190.0) - 0.5) * smoothstep(2.0, 4.0, 1.0 / 190.0 / foot), talus);
  alb = max(alb, 0.088);
  float forest = 0.0;
  if (uStyle.w > 0.0){
    float level = rel - hollow * 0.2 + (vnoise2(p * 9.0) - 0.5) * 0.2 + (vnoise2(p * 41.0) - 0.5) * 0.3;
    forest = smoothstep(0.62, 0.48, level) * smoothstep(0.55, 0.75, n.y + (tone - 0.5) * 0.3);
  }
  float crown = r < 4.6 ? canopy(p, r, g) : 0.0;
  forest = max(forest, saturate(crown * 3.0));
  if (forest > 0.0) alb = mix(alb, (0.03 + 0.035 * vnoise2(p * 90.0) * vnoise2(p * 23.0) + 0.01 * tone) * (0.6 + 0.6 * smoothstep(0.3, 0.7, vnoise2(p * 3.4 + 1.0))), forest);
  if (uStyle.z > 0.0){
    float snowLine = 1.05 - uStyle.z;
    float ragged = (vnoise2(p * 53.0 + 2.0) - 0.5) * 0.07 * smoothstep(1.5, 3.0, 1.0 / 53.0 / foot);
    float lee = dot(up, vec2(0.55, -0.84)) * smoothstep(0.12, 0.5, slope);
    float level = rel + hollow * 0.26 + channel * 0.15 - rib * 0.08 + lee * 0.11 + (vnoise2(p * 2.3 + 3.0) - 0.5) * 0.16
                + (strata - 0.5) * 0.2 * smoothstep(0.12, 0.4, steep)
                + (vnoise2(p * 7.0) - 0.5) * 0.1 + (vnoise2(p * 19.0) - 0.5) * 0.05 + ragged;
    float snow = smoothstep(snowLine - 0.08, snowLine + 0.14, level);
    float cling = mix(ny0, n.y, 0.3) + hollow * 0.3 + channel * 0.3 - rib * 0.1 + (vnoise2(p * 23.0) - 0.5) * 0.1 + ragged;
    snow *= smoothstep(0.52, 0.72, cling) * step(3.9, r);
    snow *= 1.0 - 0.75 * smoothstep(0.25, 0.85, rib) * smoothstep(0.12, 0.4, steep);
    vec2 sb = vec2(vnoise2(p * 6.0), vnoise2(p * 6.0 + 5.0)) - 0.5;
    float twig = (1.0 - abs(vnd(p * 8.0 + sb * 2.2).x)) * 0.65
               + mix(0.5, 1.0 - abs(vnd(p * 23.0 + sb * 4.0).x), smoothstep(1.5, 3.0, 1.0 / 23.0 / foot)) * 0.35;
    float bare = smoothstep(0.7, 0.9, twig + rib * 0.2 - hollow * 0.3 - channel * 0.25 + (steep - 0.25) * 0.4);
    snow *= 1.0 - 0.65 * bare * smoothstep(0.08, 0.28, steep);
    float finger = smoothstep(0.3, 0.75, channel) * smoothstep(snowLine - 0.34, snowLine - 0.02, level) * smoothstep(0.4, 0.62, ny0 + channel * 0.15) * step(3.9, r)
                 * smoothstep(0.24, 0.56, vnoise2(p * 9.0 + 3.0) + channel * 0.22 - bare * 0.25 + ragged);
    snow = saturate(max(snow, finger * 0.85));
    alb = mix(alb, 0.66, snow * (1.0 - 0.6 * forest));
  }
  float ndl = max(dot(n, uSun), 0.0);
  float sunTerm = alb * ndl * vis;
  float cav = saturate(0.6 + 0.4 * smoothstep(0.0, 0.75, rel) - 0.25 * hollow);
  float skyTerm = alb * (0.55 + 0.45 * n.y) * mix(1.0, cav, 0.6) * (1.0 + 0.45 * bench);
  if (crown > 0.05){
    float frac = saturate(tall / max(crown * 0.024, 1e-4));
    float leaves = vnoise(vec3(p * 520.0, y * 700.0)) * 0.65 + vnoise(vec3(p * 1300.0, y * 1500.0)) * 0.35;
    float clump = 0.25 + 1.5 * smoothstep(0.3, 0.72, leaves);
    sunTerm *= (0.3 + 1.2 * frac * frac) * clump;
    skyTerm *= (0.45 + 0.65 * frac) * mix(1.0, clump, 0.4);
    if (forest > 0.5) skyTerm = min(skyTerm, 0.05);
  }
  float tau = max(r - 0.5, 0.0) / 14.0;
  float mist = exp(-max(y, 0.0) / max(amp * 0.33, 0.012)) * smoothstep(1.2, 5.0, r);
  float banks = 0.55 + 0.9 * vnoise2(p * 0.9 + 3.0);
  tau += mist * (0.1 + r * 0.075) * banks;
  float haze = 1.0 - exp(-tau);
  return vec4(sunTerm, skyTerm, haze, 1.0) * stands;
}
void main(){
  float strip = floor((gl_FragCoord.y - 0.5) / uSize.y);
  float row = gl_FragCoord.y - 0.5 - strip * uSize.y;
  float az01 = fract((strip + (gl_FragCoord.x - 1.0) / (uSize.x - 2.0)) * 0.5);
  float step_ = (uElev.y - uElev.x) / (uSize.y - 1.0);
  float el = uElev.x + row * step_, du = 0.25 / (uSize.x - 2.0);
  vec4 a = shade(fract(az01 - du), el - 0.25 * step_), b = shade(fract(az01 + du), el + 0.25 * step_);
  vec4 sum = a + b;
  float n = 2.0;
  if (abs(a.a - b.a) > 0.05 || abs(a.g - b.g) > 0.06){
    sum += shade(fract(az01 - du), el + 0.25 * step_) + shade(fract(az01 + du), el - 0.25 * step_);
    n = 4.0;
  }
  o = sum / n;
}`;

  const LAND_ENCODE_FS = `
#include <common>
uniform sampler2D uSrc;
uniform float uTop;
out vec4 o;
void main(){
  vec4 s = texelFetch(uSrc, ivec2(gl_FragCoord.xy - vec2(0.0, uTop)), 0);
  vec4 e = vec4(sqrt(saturate(s.r / 2.0)), sqrt(saturate(s.g)), saturate(s.b), saturate(s.a));
  vec4 n = vec4(hash12(gl_FragCoord.xy), hash12(gl_FragCoord.xy + 17.0), hash12(gl_FragCoord.xy + 41.0), hash12(gl_FragCoord.xy + 67.0)) - 0.5;
  o = saturate(e + n / 255.0 * step(1e-4, e));
}`;

  const ENV_FS = `
#include <common>
#include <sky>
uniform vec2 uSize;
out vec4 o;
void main(){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++){
    vec2 uv = (gl_FragCoord.xy + vec2(float(i & 1), float(i >> 1)) * 0.5 - 0.25) / uSize;
    float az = (uv.x - 0.5) * TAU, el = max((uv.y - 0.5) * PI, 0.004);
    sum += fxSky(vec3(cos(el) * sin(az), sin(el), cos(el) * cos(az)));
  }
  o = vec4(min(sum * 0.25, vec3(24.0)), 1.0);
}`;

  const SPACE_FS = `
#include <common>
#include <noise>
uniform vec2 uSize;
uniform vec3 uAxis, uCore;
uniform vec2 uMode;
out vec4 o;
float ridged(vec3 p, int oct){
  float s = 0.0, a = 0.55, w = 1.0;
  for (int i = 0; i < oct; i++){ float n = 1.0 - abs(gnoise(p)); n *= n; s += a * n * w; w = saturate(n * 1.6); p = p * 2.07 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s;
}
vec3 warp3(vec3 p){ return vec3(gfbm(p, 4), gfbm(p + vec3(5.2, 1.3, 8.7), 4), gfbm(p + vec3(9.1, 4.4, 2.8), 4)); }
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  float az = uv.x * TAU, el = (uv.y - 0.5) * PI;
  vec3 d = vec3(cos(el) * sin(az), sin(el), cos(el) * cos(az));
  vec3 col = vec3(0.0);
  vec3 wp = d + 0.11 * warp3(d * 2.7);
  float g = dot(wp, uAxis);
  float core = exp(-(1.0 - dot(d, uCore)) * 3.6);
  float band = exp(-g * g / (0.008 + 0.024 * core)) + 0.2 * exp(-g * g / 0.1);
  if (band > 0.002){
    float clouds = smoothstep(-0.4, 0.6, gfbm(wp * 5.0 + uMode.y, 6));
    float knots = smoothstep(0.0, 0.5, gfbm(wp * 14.0 - 3.0, 6));
    float grain = smoothstep(0.45, 0.95, vnoise(wp * 130.0)) * vnoise(wp * 47.0) * 0.7 + 0.3 * smoothstep(0.6, 1.0, vnoise(wp * 260.0));
    float bright = band * (0.55 + 1.9 * core) * (0.55 + 0.75 * clouds + 0.6 * knots * clouds) * (0.85 + 0.9 * grain);
    vec3 dq = wp * 6.0 + 0.6 * warp3(wp * 7.0);
    float wander = 0.05 * gfbm(d * 3.3 + 4.0, 4);
    float rift = exp(-sq(g - wander) / (0.0007 + 0.0016 * core));
    float body = smoothstep(-0.12, 0.3, gfbm(dq * 1.9 + 11.0, 7));
    float lanes = smoothstep(0.52, 0.85, ridged(dq * 1.3, 6));
    float plane = exp(-sq(g - wander * 0.6) / (0.004 + 0.008 * core));
    float dust = saturate(rift * (0.35 + 0.9 * body) + lanes * plane * 0.8 + body * plane * 0.55);
    vec3 tint = mix(vec3(0.58, 0.7, 1.0), vec3(1.0, 0.9, 0.76), saturate(core * 1.3));
    vec3 light = tint * bright * 0.018;
    light *= mix(vec3(1.0), vec3(0.42, 0.39, 0.4), dust * smoothstep(-0.32, 0.28, gfbm(wp * 11.0 + 5.0, 5)));
    float hii = smoothstep(0.5, 0.68, gfbm(wp * 13.0 + 21.0, 5)) * plane;
    light += vec3(0.018, 0.004, 0.007) * hii * (1.0 - dust * 0.6);
    col += light;
  }
  if (uMode.x > 0.5){
    for (int k = 0; k < 3; k++){
      vec3 c = normalize(k == 0 ? vec3(-0.25, 0.18, -0.95) : k == 1 ? vec3(0.72, -0.05, -0.55) : vec3(-0.8, 0.45, 0.35));
      float size = k == 0 ? 0.82 : k == 1 ? 0.62 : 0.72;
      float ang = acos(clamp(dot(d, c), -1.0, 1.0));
      if (ang > size * 1.5) continue;
      float s = float(k) * 13.7 + uMode.y;
      vec3 q = d * (2.5 + float(k) * 0.35) + s;
      vec3 w1 = warp3(q * 1.3);
      vec3 p = q + w1 * 0.42 + 0.1 * warp3(q * 5.0);
      float env = saturate(1.0 - ang / size + gfbm(q * 1.5 + w1 * 0.6, 6) * 0.85);
      if (env <= 0.0) continue;
      float body = smoothstep(-0.3, 0.55, gfbm(p * 2.1, 8));
      float fine = smoothstep(-0.25, 0.45, gfbm(p * 7.0 + 4.0, 6));
      float fil = pow(saturate(ridged(p * 3.1 + w1 * 0.8, 6) * 1.05), 4.0);
      float knot = exp(-sq((ang - size * 0.08 + w1.x * 0.35) / (size * 0.3)));
      float mixer = smoothstep(-0.2, 0.25, gfbm(q * 1.2 + 3.0, 4) + (ang / size - 0.42) * 0.8);
      vec3 inner = k == 0 ? vec3(0.03, 0.12, 0.17) : k == 1 ? vec3(0.17, 0.085, 0.03) : vec3(0.03, 0.07, 0.19);
      vec3 outer = k == 0 ? vec3(0.19, 0.03, 0.055) : k == 1 ? vec3(0.02, 0.085, 0.095) : vec3(0.1, 0.028, 0.14);
      vec3 gas = mix(inner, outer, mixer);
      float e2 = env * env;
      vec3 light = gas * e2 * (0.14 + 1.3 * body * body) * (0.55 + 0.7 * fine);
      light += mix(gas, vec3(0.16, 0.13, 0.12), 0.35) * fil * env * (0.15 + body) * 0.75;
      light += mix(gas, vec3(0.24, 0.22, 0.24), 0.5) * knot * env * (0.15 + body * fine) * 0.95;
      vec3 toward = normalize(c - d * dot(c, d) + 1e-4) * size * 0.13;
      float dn = gfbm(p * 2.3 + 17.0, 8), dn2 = gfbm((p + toward) * 2.3 + 17.0, 8);
      float big = gfbm(q * 1.1 + 31.0, 4);
      float dust = smoothstep(0.05, 0.19, dn + big * 0.35 - 0.04) * saturate(env * 2.2);
      float rim = saturate((dn - dn2) * 5.0) * smoothstep(-0.04, 0.09, dn + big * 0.35) * (1.0 - smoothstep(0.12, 0.3, dn + big * 0.35));
      vec3 dustTint = mix(vec3(0.1, 0.075, 0.07), vec3(0.04), fine);
      col *= 1.0 - 0.85 * dust;
      light = mix(light, light * dustTint, dust);
      light += mix(gas, vec3(0.34, 0.2, 0.1), 0.6) * rim * env * (0.12 + 1.1 * knot) * 0.9;
      col += light;
    }
    float wisp = smoothstep(-0.05, 0.6, gfbm(d * 4.0 + warp3(d * 3.0) * 1.4, 7));
    col += mix(vec3(0.0035, 0.005, 0.013), vec3(0.012, 0.0036, 0.008), smoothstep(-0.3, 0.3, gfbm(d * 1.7, 4))) * wisp;
  }
  vec3 n = vec3(hash12(gl_FragCoord.xy), hash12(gl_FragCoord.xy + 31.0), hash12(gl_FragCoord.xy + 71.0));
  o = vec4(max(col * (1.0 + (n - 0.5) * 0.035), vec3(0.0)), 1.0);
}`;

  const SHAFT_FS = `
#include <camera>
#include <sky>
uniform sampler2D uSceneDepth;
uniform vec2 uSunUV;
out vec4 o;
float cloudCover(vec3 d){
  if (uWSkyA.z <= 0.0 || uWSkyC.w <= 0.0) return 0.0;
  d = _drift(d);
  float el = asin(clamp(d.y, 0.0, 1.0)) / (PI * 0.5);
  float row = pow(el, 0.7) * (uWAtlas.z - 1.0) + 0.5;
  return textureLod(uWSkyTex, vec2(atan(d.x, d.z) / TAU, row / uWAtlas.y), 0.0).a;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec2 d = uSunUV - uv;
  float len = length(d * vec2(uViewport.x / uViewport.y, 1.0));
  d *= min(1.0, 0.85 / max(len, 1e-4));
  float j = fxStratum(gl_FragCoord.xy + 3.0, 0.0);
  float acc = 0.0, w = 1.0, sum = 0.0;
  for (int i = 0; i < 40; i++){
    vec2 s = uv + d * (float(i) + j) / 40.0;
    float open_ = 0.0;
    if (all(greaterThan(s, vec2(0.0))) && all(lessThan(s, vec2(1.0)))){
      if (textureLod(uSceneDepth, s, 0.0).r >= 0.999999){
        vec3 rd = rayDir(s * uViewport);
        float mu = max(dot(rd, uWSunDir), 0.0);
        float mu4 = mu * mu * mu * mu;
        if (mu4 > 0.02 && _ridges(rd).a < 0.5) open_ = (1.0 - cloudCover(rd)) * (pow(mu, 60.0) * 1.1 + 0.16 * mu4 * mu4);
      }
    } else open_ = 0.04;
    acc += open_ * w; sum += w; w *= 0.965;
  }
  o = vec4(acc / sum, 0.0, 0.0, 1.0);
}`;

  const SHAFT_ADD_FS = `
#include <camera>
#include <common>
uniform sampler2D uSrc, uSceneDepth;
uniform vec3 uColor;
uniform vec3 uSunDirection;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec2 t = 1.0 / vec2(textureSize(uSrc, 0));
  float s = textureLod(uSrc, uv, 0.0).r * 0.4;
  s += (textureLod(uSrc, uv + vec2(t.x, t.y), 0.0).r + textureLod(uSrc, uv - vec2(t.x, t.y), 0.0).r + textureLod(uSrc, uv + vec2(t.x, -t.y), 0.0).r + textureLod(uSrc, uv - vec2(t.x, -t.y), 0.0).r) * 0.15;
  float z = textureLod(uSceneDepth, uv, 0.0).r;
  float near = 1.0;
  if (z < 0.999999){
    vec4 w = uInvViewProj * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0);
    near = saturate(length(w.xyz / w.w - uCamPos) / 70.0);
  }
  float mu = max(dot(rayDir(gl_FragCoord.xy), uSunDirection), 0.0);
  o = vec4(uColor * s * near * (0.35 + 0.65 * mu * mu), 0.0);
}`;

  FX.worldItems = FX.worldItems || {};
  FX.worldItem = (kind, def) => { FX.worldItems[kind] = def; };

  const luma = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  const LIGHT_JITTER = [[0.58, 0.58, 0.58], [-0.58, -0.58, -0.58], [-0.58, 0.58, -0.58], [0.58, -0.58, 0.58]];

  class World {
    constructor(ctx, opts = {}) {
      this.ctx = ctx;
      this.G = ctx.G;
      const base = FX.worlds[opts.preset || 'day'];
      if (!base) throw new Error(`unknown world preset "${opts.preset}" (have: ${Object.keys(FX.worlds).join(', ')})`);
      this.look = { ...base, ...(opts.sky || {}) };
      this.look.sunDir = v3.norm(this.look.sunDir);
      this.look.fields ??= ['desert', 'volcanic', 'space', 'alien'].includes(opts.preset) || this.look.ridgeStyle === 'mesa' ? 0 : 1;
      this.moon = opts.preset === 'night' || opts.preset === 'storm' || !!this.look.moon;
      this.glow = [0, 0, 0, 0];
      this.lights = [];
      this.flashes = [];
      this.fluid = null;
      this.lightGain = 1;
      this.time = 0;
      this.loop = ctx.loop || 0;
      this.noise = ctx.noise;
      this._pos = new Float32Array(32);
      this._col = new Float32Array(32);
      this._flashDir = new Float32Array(16);
      this._flashCol = new Float32Array(16);
      this._sky = null;
      this._edge = [0, 0, 0, 0];
      this._plain = null;

      const kinds = Object.keys(FX.worldItems).filter((k) => opts[k]).sort((a, b) => (FX.worldItems[a].order ?? 5) - (FX.worldItems[b].order ?? 5));
      const unknown = Object.keys(opts).filter((k) => !['preset', 'sky', 'materials', 'shadow', 'shadowCenter', 'shadowRadius', 'lightShadows'].includes(k) && !FX.worldItems[k]);
      if (unknown.length) throw new Error(`ctx.world: unknown option(s) ${unknown.join(', ')}`);
      const names = new Set(opts.materials || []);
      const list = (k) => (Array.isArray(opts[k]) ? opts[k] : [opts[k]]);
      for (const k of kinds) for (const o of list(k)) for (const n of FX.worldItems[k].materials?.(o) || []) n && names.add(n);
      this.materials = names.size ? ctx.materials([...names]) : null;
      this.shadow = opts.shadow === false ? null : ctx.shadowMap();
      this.shadowCenter = opts.shadowCenter || [0, 0, 0];
      this.shadowRadius = opts.shadowRadius || 14;
      this.shadow?.fit(this.look.sunDir, this.shadowCenter, this.shadowRadius);
      const ls = opts.lightShadows;
      this._lightShadow = ls && this.shadow ? new FX.LightShadow(ctx.G, { size: ctx.pick({ low: 384, medium: 512, high: 768, ultra: 768 }), slots: ctx.capture ? 2 : 1, ...(ls === true ? {} : ls) }) : null;
      this._lsDraws = 0;
      this.skyProg = this.G._skyProg || (this.G._skyProg = ctx.program(`
#include <camera>
#include <sky>
out vec4 o;
void main(){ o = vec4(fxSky(rayDir(gl_FragCoord.xy)), 1.0); gl_FragDepth = 1.0; }`, { name: 'world/sky' }));
      this._ensureSky();
      this.items = [];
      this.terrain = null;
      for (const k of kinds) {
        for (const o of list(k)) {
          const item = FX.worldItems[k].create(this, o);
          this.items.push(item);
          if (k === 'terrain') this.terrain = item;
          else if (!this[k]) this[k] = item;
        }
      }
      if (this.terrain) this._joinGround(opts);
    }

    _joinGround(opts) {
      const t = this.terrain, o = t.o, L = this.look;
      const sea = [].concat(opts.water || []).some((w) => w && w.kind === 'ocean' && !w.area);
      if (!sea) {
        const half = t.size / 2;
        this._edge = [half * 0.56, half * 0.96, t.center[0], t.center[1]];
      }
      const layers = { base: 'rock', ...(o.layers || {}) };
      const wet = 1 - 0.3 * Math.min(1, o.wet || 0), tint = o.tint || [1, 1, 1];
      const from = (name, preset) => {
        const c = name && this._meanAlbedo(name);
        return c ? preset.map((v, i) => FX.lerp(v, c[i] * tint[i] * wet, 0.8)) : preset;
      };
      const a = L.plain || [0.1, 0.1, 0.07], b = L.plainB || [0.18, 0.15, 0.1];
      if (!o.splat) this._plain = { a: from(layers.base, a), b: from(layers.patch || layers.base, b) };
    }

    _meanAlbedo(name) {
      const m = this.materials, i = m ? m.index(name) : -1;
      if (i < 0) return null;
      const gl = this.G.gl, fb = gl.createFramebuffer(), px = new Uint8Array(4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, m.albedo.tex, Math.log2(m.albedo.w || 1024), i);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (ok) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      if (!ok) return null;
      return [0, 1, 2].map((k) => { const v = px[k] / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    }

    _skyParams() {
      const L = this.look;
      const sun = v3.norm(L.sunDir);
      const real = L.air && FX.Clouds ? FX.Clouds.params(L) : null;
      const type = !L.air && L.clouds > 0 ? CLOUD_TYPES[L.cloudType === undefined ? 'cumulus' : L.cloudType] : null;
      const q = (x, k = 100) => Math.round(x * k) / k;
      const sd = [q(sun[0]), q(sun[1]), q(sun[2])];
      const cloud = real ? { real, sd } : type ? { type: L.cloudType || 'cumulus', cover: q(L.clouds, 50), scale: q(L.cloudScale || 1), seed: L.cloudSeed ?? 3, cirrus: q(L.cirrus || 0, 50), bank: q(L.cloudBank || 0), sunY: L.cloudSunY ?? null, sd } : null;
      const land = L.ridge && L.ridge[0] > 0 ? { ridge: L.ridge.slice(0, 3).map((x) => q(x, 1000)), style: L.ridgeStyle || 'mountains', snow: q(L.snow || 0), seed: L.ridgeSeed ?? 1, volcano: L.volcano ?? null, forest: q(L.forest ?? 0.4), sd, ...(L.ridgeTurn ? { turn: q(L.ridgeTurn, 1000) } : {}) } : null;
      const nebula = (L.nebula || 0) > 0, galaxy = (L.galaxy || 0) > 0;
      const space = nebula || galaxy ? { nebula, axis: (L.galaxyAxis || [0.668, -0.651, -0.36]).slice(), seed: L.spaceSeed ?? 2 } : null;
      return { cloud, land, space, key: JSON.stringify([cloud, land, space]) };
    }

    airUniforms() {
      const a = this.air;
      return { uWAir: a ? [1, this.look.air.glow ?? 1, this.look.air.gold ?? 0, 0] : [0, 0, 0, 0], uWAirA: a ? a.A : NO_AIR, uWAirB: a ? a.B : NO_AIR };
    }
    _solveAir() {
      const L = this.look;
      if (!L.air) { this.air = null; return; }
      const key = JSON.stringify([L.air, L.sunDir, L.sun]);
      if (this._airKey !== key) { this.air = FX.solveAir(L); this._airKey = key; }
    }

    _ensureSky() {
      this._solveAir();
      const p = this._skyParams();
      if (this._sky && this._sky.key === p.key) { this._ensureHero(p); return; }
      const G = this.G;
      const q = this.ctx.quality || 'high';
      const most = G.gl.getParameter(G.gl.MAX_TEXTURE_SIZE);
      let size = (this.ctx.capture && (q === 'high' || q === 'ultra') ? SKY_SIZE.video : SKY_SIZE[q]) || SKY_SIZE.high;
      if (size[0] > most) size = SKY_SIZE.medium[0] > most ? SKY_SIZE.low : SKY_SIZE.medium;
      const [w, h0, cloudRows] = size;
      const ridgeRows = (h0 - cloudRows - 2) >> 1;
      const heroRows = p.cloud?.real ? HERO_ROWS[size === SKY_SIZE.video ? 'video' : q] ?? 640 : 0, h = h0 + heroRows;
      const old = this._sky;
      const sky = { key: p.key, w, h, cloudRows, ridgeRows, heroRows, hero: null, atlas: null, space: null, elev: [-0.085, 0.2], ready: 0, parts: {} };
      if (old) { sky.atlas = old.atlas; sky.space = old.space; sky.parts = old.parts; sky.env = old.env; }
      if (sky.atlas && (sky.atlas.w !== w || sky.atlas.h !== h)) { G.destroyTarget(sky.atlas); sky.atlas = null; sky.parts = {}; }
      const same = (name, value) => sky.parts[name] === JSON.stringify(value);
      const need = p.cloud || p.land;
      if (need && !sky.atlas) sky.atlas = G.target(w, h, ['rgba8'], { filter: 'linear', wrap: 'repeat' });
      if (p.land) {
        const top = Math.max(0.2, p.land.ridge[0] * 1.9 + 0.03);
        sky.elev = [-0.085, top];
      }
      if (p.cloud && !same('cloud', p.cloud)) this._bakeClouds(sky, p.cloud);
      if (p.land && !same('land', p.land)) this._bakeLand(sky, p.land);
      if (p.space && !same('space', p.space)) this._bakeSpace(sky, p.space);
      sky.parts = { cloud: JSON.stringify(p.cloud), land: JSON.stringify(p.land), space: JSON.stringify(p.space) };
      sky.ready = sky.atlas ? 1 : 0;
      if (!p.cloud && !p.land && sky.atlas) { G.destroyTarget(sky.atlas); sky.atlas = null; sky.ready = 0; }
      if (!p.space && sky.space) { G.destroyTarget(sky.space); sky.space = null; }
      sky.hasClouds = !!p.cloud;
      sky.hasLand = !!p.land;
      this._sky = sky;
      this._bakeEnv(sky);
      this._ensureHero(p);
      G.setState({});
    }

    _cameraView() {
      const at = this.ctx.cameraAt, D = this.ctx.loop || 8;
      if (this.look.weather?.view) return this.look.weather.view;
      if (!at) return null;
      let mid = null, a0 = 0, a1 = 0, lo = 9, hi = -9;
      for (let i = 0; i <= 48; i++) {
        const c = at((D * i) / 48);
        if (!c || !c.eye) return null;
        const f = v3.norm(v3.sub(c.target, c.eye)), r = v3.norm(v3.cross(f, c.up || [0, 1, 0])), u = v3.cross(r, f), k = Math.tan(((c.fov || 40) * Math.PI) / 360);
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
          const d = v3.norm(v3.add(f, v3.add(v3.scale(r, (x / 2) * k * (16 / 9)), v3.scale(u, (y / 2) * k))));
          let az = Math.atan2(d[0], d[2]);
          if (mid === null) mid = Math.atan2(f[0], f[2]);
          az -= mid; az -= Math.PI * 2 * Math.round(az / (Math.PI * 2));
          a0 = Math.min(a0, az); a1 = Math.max(a1, az);
          const el = Math.asin(d[1]);
          lo = Math.min(lo, el); hi = Math.max(hi, el);
        }
      }
      if (hi < 0.01) return null;
      const rate = (this.look.drift || 0) * 0.15, turn = this.loop > 0 ? (rate * this.loop) / (2 * Math.PI) : rate * D;
      const half = (a1 - a0) / 2 + 0.03 + turn;
      if (half > 2.2) return null;
      return { az: mid + (a0 + a1) / 2, half, lo: Math.max(lo - 0.01, 0), range: Math.min(hi + 0.02, Math.PI / 2) - Math.max(lo - 0.01, 0) };
    }

    _ensureHero(p) {
      const sky = this._sky, c = p.cloud?.real;
      if (!sky || !sky.heroRows || sky.hero || !c || !(this.ctx.cameraAt || this.look.weather?.view)) return;
      const v = this._cameraView();
      if (!v) { sky.hero = { half: 0 }; return; }
      const video = sky.w > 4096;
      const cols = Math.min(sky.w, Math.round((sky.heroRows * 2 * v.half * (video ? 1.35 : 1.15)) / v.range / 16) * 16);
      const y0 = sky.cloudRows + sky.ridgeRows * 2;
      const map = FX.Clouds.map(this, c);
      const tmp = FX.Clouds.bake(this, sky, c, map, [0, y0, cols, sky.heroRows], { az: v.az - v.half, width: 2 * v.half, lo: v.lo, range: v.range }, video ? 6 : 2);
      this.G.destroyTarget(tmp);
      this.G.destroyTarget(map);
      sky.hero = { ...v, at: [0, y0, cols, sky.heroRows] };
      this.G.setState({});
    }

    _bakeEnv(sky) {
      const G = this.G;
      const prog = G._skyEnvProg || (G._skyEnvProg = G.program(ENV_FS, { name: 'sky/env' }));
      if (!sky.env) {
        sky.env = G.target(256, 128, ['rgba16f'], { filter: 'mipmap', wrap: 'repeat' });
        G.gl.bindTexture(G.gl.TEXTURE_2D, sky.env.tex.tex);
        G.gl.texParameteri(G.gl.TEXTURE_2D, G.gl.TEXTURE_WRAP_T, G.gl.CLAMP_TO_EDGE);
      }
      const u = this.uniforms();
      u.uWSkyA = [u.uWSkyA[0], 0, u.uWSkyA[2], u.uWSkyA[3]];
      u.uWSkyF = [u.uWSkyF[0], 0, u.uWSkyF[2], u.uWSkyF[3]];
      u.uWDusk = [u.uWDusk[0], u.uWDusk[1], u.uWDusk[2], 1];
      u.uWFlashCol = new Float32Array(16);
      u.uSkyEnv = null;
      G.pass(prog, sky.env, { ...u, uSize: [256, 128] });
      G.generateMipmap(sky.env.tex);
    }

    _programs() {
      const G = this.G;
      return G._skyBake || (G._skyBake = {
        cloud: G.program(CLOUD_FS, { name: 'sky/clouds' }),
        cloudEncode: G.program(CLOUD_ENCODE_FS, { name: 'sky/clouds-encode' }),
        cloudHorizon: G.program(CLOUD_HORIZON_FS, { name: 'sky/clouds-horizon' }),
        height: G.program(HEIGHT_FS, { name: 'sky/land-height' }),
        spires: G.program(SPIRES_FS, { name: 'sky/land-spires' }),
        land: G.program(LAND_FS, { name: 'sky/land' }),
        landEncode: G.program(LAND_ENCODE_FS, { name: 'sky/land-encode' }),
        space: G.program(SPACE_FS, { name: 'sky/space' }),
      });
    }

    _sliced(prog, target, uniforms, width, height, slice = 96) {
      for (let y = 0; y < height; y += slice) {
        this.G.pass(prog, target, uniforms, { viewport: [0, y, width, Math.min(slice, height - y)] });
        this.G.finish();
      }
    }

    _bakeClouds(sky, c) {
      if (c.real) {
        const G = this.G, map = FX.Clouds.map(this, c.real);
        const tmp = FX.Clouds.bake(this, sky, c.real, map, [0, 0, sky.w, sky.cloudRows], null, sky.w > 4096 ? 2 : 1);
        G.pass(this._programs().cloudHorizon, sky.atlas, { uSrc: tmp.colors[0], uWidth: sky.w, uRange: FX.Clouds.RANGE }, { viewport: [0, sky.h - 2, sky.w, 2] });
        G.finish();
        G.destroyTarget(tmp);
        G.destroyTarget(map);
        return;
      }
      const G = this.G, P = this._programs(), T = CLOUD_TYPES[c.type] || CLOUD_TYPES.cumulus;
      const tmp = G.target(sky.w, sky.cloudRows, ['rgba16f'], { filter: 'nearest' });
      let sun = this.look.sunDir.slice();
      if (c.sunY !== null && c.sunY !== undefined) sun[1] = c.sunY;
      sun = v3.norm(sun);
      this._sliced(P.cloud, tmp, {
        uNoise: this.noise.noise, uCurl: this.noise.curl, uSize: [sky.w, sky.cloudRows], uSun: sun,
        uC0: [T.base, T.top, c.cover, T.ext],
        uC1: [T.shape / c.scale, T.detail / c.scale, T.erode, T.warp],
        uC2: [T.id, c.cirrus, c.seed, T.haze],
        uC3: [T.weather / c.scale, T.soft, T.occl, c.bank],
      }, sky.w, sky.cloudRows, sky.w > 4096 ? 32 : 64);
      this._sliced(P.cloudEncode, sky.atlas, { uSrc: tmp.colors[0] }, sky.w, sky.cloudRows, 160);
      G.pass(P.cloudHorizon, sky.atlas, { uSrc: tmp.colors[0], uWidth: sky.w, uRange: [8, 2.5] }, { viewport: [0, sky.h - 2, sky.w, 2] });
      G.finish();
      G.destroyTarget(tmp);
    }

    _bakeLand(sky, l) {
      const G = this.G, P = this._programs();
      const fine = sky.w >= 4096;
      const hw = Math.min(fine ? 8192 : Math.min(4096, sky.w), G.gl.getParameter(G.gl.MAX_TEXTURE_SIZE)), hh = fine ? 1536 : 1024;
      const map = () => {
        const t = G.target(hw, hh, ['r16f'], { filter: 'linear', wrap: 'repeat' });
        gl.bindTexture(gl.TEXTURE_2D, t.tex.tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      };
      const gl = G.gl;
      let height = map();
      const style = { mountains: 0, mesa: 1, jagged: 2, spires: 3 }[l.style] || 0;
      this._sliced(P.height, height, {
        uSize: [hw, hh], uRidge: [...l.ridge, l.turn || 0], uStyle: [style, l.seed, l.volcano ?? 0, l.volcano !== null ? 1 : 0],
      }, hw, hh, fine ? 64 : 128);
      if (style === 0 || style === 2){
        const clean = map();
        this._sliced(P.spires, clean, { uSrc: height.colors[0], uKeep: 0.15 }, hw, hh, fine ? 128 : 256);
        G.destroyTarget(height);
        height = clean;
      }
      const rows = sky.ridgeRows * 2;
      const tmp = G.target(sky.w, rows, ['rgba16f'], { filter: 'nearest' });
      const uniforms = {
        uNoise: this.noise.noise, uForest: l.forest,
        uHeight: height.colors[0], uSize: [sky.w, sky.ridgeRows], uRidge: [...l.ridge, 0],
        uStyle: [style, l.seed, l.snow, Math.min(1.6, l.ridge[2] / 0.012)], uSun: v3.norm(this.look.sunDir), uElev: sky.elev,
      };
      this._sliced(P.land, tmp, uniforms, sky.w, rows, sky.w > 4096 ? 24 : 48);
      G.pass(P.landEncode, sky.atlas, { uSrc: tmp.colors[0], uTop: sky.cloudRows }, { viewport: [0, sky.cloudRows, sky.w, rows] });
      G.finish();
      G.destroyTarget(tmp);
      G.destroyTarget(height);
    }

    _bakeSpace(sky, s) {
      const G = this.G, P = this._programs(), gl = G.gl;
      const big = s.nebula && (this.ctx.quality === 'high' || this.ctx.quality === 'ultra');
      const w = big ? 4096 : 2048, h = w / 2;
      if (sky.space && sky.space.w !== w) { G.destroyTarget(sky.space); sky.space = null; }
      if (!sky.space) {
        sky.space = G.target(w, h, ['r11g11b10f'], { filter: 'linear', wrap: 'repeat' });
        gl.bindTexture(gl.TEXTURE_2D, sky.space.tex.tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      const axis = v3.norm(s.axis);
      let core = v3.sub([-0.35, 0.15, -0.92], v3.scale(axis, v3.dot([-0.35, 0.15, -0.92], axis)));
      core = v3.norm(core);
      this._sliced(P.space, sky.space, { uSize: [w, h], uAxis: axis, uCore: core, uMode: [s.nebula ? 1 : 0, s.seed] }, w, h, s.nebula ? 64 : 128);
    }

    destroy() {
      FX.vegetation?.destroy(this);
      const G = this.G, s = this._sky;
      if (s) {
        if (s.atlas) G.destroyTarget(s.atlas);
        if (s.space) G.destroyTarget(s.space);
        if (s.env) G.destroyTarget(s.env);
        this._sky = null;
      }
      if (this._shafts) { G.destroyTarget(this._shafts); this._shafts = null; }
      if (this._lightShadow) { this._lightShadow.destroy(); this._lightShadow = null; }
      if (this.materials) { G.destroyTexture(this.materials.albedo); G.destroyTexture(this.materials.param); }
      if (this.shadow) G.destroyTexture(this.shadow.depth);
      if (this.terrain) { G.destroyTexture(this.terrain.near?.tex); G.destroyTexture(this.terrain.far?.tex); }
    }

    heightAt(x, z) {
      return this.terrain ? this.terrain.heightAt(x, z) : 0;
    }

    get defines() {
      return this.materials ? this.materials.defines : '';
    }

    uniforms() {
      const L = this.look, pos = this._pos, col = this._col;
      pos.fill(0);
      col.fill(0);
      this.lights.slice(0, 8).forEach((l, i) => {
        pos.set([l.pos[0], l.pos[1], l.pos[2], l.radius ?? 0.15], i * 4);
        col.set([l.color[0], l.color[1], l.color[2], l.air ?? 1], i * 4);
      });
      const fd = this._flashDir, fc = this._flashCol;
      fd.fill(0);
      fc.fill(0);
      this.flashes.slice(0, 4).forEach((l, i) => {
        const d = v3.norm(l.dir || l.pos || [0, 1, 0]);
        fd.set([d[0], d[1], d[2], l.size || 0.3], i * 4);
        fc.set([l.color[0], l.color[1], l.color[2], 1], i * 4);
      });
      const sky = this._sky, air = this.air, hero = sky?.hero?.half ? sky.hero : null;
      const fog = L.fog || [0, 0, 0, 0];
      const floor = fog[0] > 0 ? Math.min(1 - Math.exp(-fog[0] * Math.exp(-fog[1] * (3 - fog[2])) * 260), fog[3]) * 0.52 : 0;
      const sh = L.sunHorizon, band = L.band || [0, 0, 0], pl = L.planet;
      const ridgeAmb = L.ridgeAmb || L.ambSky;
      const vent = L.volcano !== undefined && L.volcano !== null && L.ridge && L.ridge[0] > 0;
      const summit = vent ? Math.atan((L.ridge[0] * 13 * 1.75 * 0.93 - 0.035) / 12.6) : 0;
      return {
        ...(this.materials ? this.materials.uniforms() : {}),
        ...(this.shadow ? this.shadow.uniforms() : { uShadowInfo: [0, 0, 0, 0] }),
        uNoise: this.noise.noise, uCurl: this.noise.curl, uFxStrata: FX.strata, uWLoop: this.loop,
        uWSunDir: L.sunDir, uWSunColor: L.sun, uWSkyTop: air ? air.top : L.top, uWSkyHorizon: air ? air.low : L.horizon, uWSkyBelow: L.below,
        uWCloudCol: air ? (L.cloudFlash ? air.sky.map((c, i) => c + L.cloudFlash[i]) : air.sky) : L.cloudCol, uWRidgeCol: L.ridgeCol,
        uWAir: air ? [1, L.air.glow ?? 1, L.air.gold ?? 0, 0] : [0, 0, 0, 0], uWAirA: air ? air.A : NO_AIR, uWAirB: air ? air.B : NO_AIR,
        uWCloudSun: air ? air.high : L.sun,
        uWHero: hero ? [hero.az, hero.half, hero.lo, hero.range] : [0, 0, 0, 1], uWHeroAt: hero ? hero.at : [0, 0, 1, 1],
        uWSkyA: [L.disc, L.stars, sky && sky.hasClouds ? (air ? Math.max(L.weather?.cover ?? 0.4, 0.05) : L.clouds) : 0, L.drift], uWSkyB: [L.cloudScale, L.nebula || 0, this.moon ? 1 : 0, this.time],
        uWRidge: L.ridge, uWGlow: this.glow, uWFog: L.fog, uWEdge: this._edge, uWAmbSky: L.ambSky, uWAmbGround: L.ambGround,
        uWSunHor: sh && !air ? [sh[0], sh[1], sh[2], 1] : [0, 0, 0, 0],
        uWBand: [band[0], band[1], band[2], L.belt || 0],
        uWDusk: [L.emberFall || 0, L.fields ? 0 : 1, 0, 0],
        uSkyEnv: sky && sky.env ? sky.env.tex : null,
        uSkyEnvInfo: [sky && sky.env ? L.envSpec ?? 0.7 : 0, ...L.ambSky],
        uWSkyC: [floor, sky ? sky.elev[0] : 0, sky ? sky.elev[1] : 0.2, sky ? sky.ready : 0],
        uWSkyD: [L.galaxy || 0, L.aurora || 0, L.moonSize || 1, L.sunSize || 1],
        uWSkyE: [L.cloudSun ?? 1, L.cloudAmb ?? 1, L.ridgeLit ?? 1, L.moonPhase ?? 0.72],
        uWSkyF: [L.aureole ?? 1, L.rain || 0, L.rockAlb ?? 1, L.cloudSeed ?? 3],
        uWPlain: [...(this._plain?.a || L.plain || [0.1, 0.1, 0.07]), L.forest ?? 0.4],
        uWPlainB: this._plain?.b || L.plainB || [0.18, 0.15, 0.1],
        uWWood: [...(L.wood || [0.03, 0.045, 0.025]), L.lakes ?? 0],
        uWSlot: L.slot && sky && sky.hasClouds && L.cloudType === 'storm' ? [...L.slot.slice(0, 3), 1] : [0, 0, 0, 0],
        uWVolcano: vent ? [L.volcano, summit, L.plume ?? 1, 1] : [0, 0, 0, 0],
        uWAtlas: sky ? [sky.w, sky.h, sky.cloudRows, sky.ridgeRows] : [4, 4, 2, 1],
        uWRidgeAmb: ridgeAmb,
        uWSkyTex: sky && sky.atlas ? sky.atlas.colors[0] : null,
        uWSpaceTex: sky && sky.space ? sky.space.colors[0] : null,
        uWFlashDir: fd, uWFlashCol: fc,
        uWPlanet: pl ? [...v3.norm(pl.dir), pl.radius ?? 0.12] : [0, 1, 0, 0],
        uWPlanetRing: pl ? [...v3.norm(pl.axis || [0.2, 0.95, 0.2]), pl.ring ? 1 : 0] : [0, 1, 0, 0],
        uWPlanetA: pl ? pl.a || [0.3, 0.2, 0.2] : [0, 0, 0],
        uWPlanetB: pl ? pl.b || [0.7, 0.55, 0.45] : [0, 0, 0],
        uWPlanetC: pl ? pl.c || [0.2, 0.25, 0.4] : [0, 0, 0],
        uWPlanetLight: pl ? v3.norm(pl.light || L.sunDir) : [1, 0, 0],
        uWPointPos: pos, uWPointCol: col,
        ...(this._lightShadow ? this._lightShadow.uniforms() : {}),
        uLightData: this.fluid ? this.fluid.lightData.tex : null, uLightGain: this.fluid ? this.lightGain : 0,
      };
    }

    drawSky(f) {
      this._ensureSky();
      f.environment(this.skyProg, this.uniforms());
    }

    drawShadows(f) {
      if (f?.shared) f.shared.world = this;
      if (!this.shadow) return;
      this.shadow.fit(FX.sunDisc(this.look.sunDir, this.look.sunAngle ?? 0.3), this.shadowCenter, this.shadowRadius);
      this.shadow.begin();
      for (const it of this.items) it.drawShadow?.(this, f);
      this.shadow.end();
      this.drawLightShadows(f);
    }

    drawLightShadows(f) {
      const ls = this._lightShadow;
      if (!ls) return;
      const capture = !!f?.capture, most = capture ? ls.slots : 1;
      const want = [];
      this.lights.slice(0, 8).forEach((l, i) => {
        if (l.shadow && Math.max(...l.color) > 1e-3) want.push({ l, i, rank: +l.shadow * 1e7 + luma(l.color) });
      });
      want.sort((a, b) => b.rank - a.rank);
      const points = capture && f.samples > 1 ? Math.min(4, f.samples) : 1;
      const group = points > 1 ? Math.floor((f.sample * points) / f.samples) : 0;
      const jit = points > 1 ? LIGHT_JITTER[group] : [0, 0, 0];
      if (want.length) this._lsDraws++;
      for (let s = 0; s < ls.slots; s++) {
        const pick = s < most ? want[s] : null;
        if (!pick) { ls.pos[s * 4 + 3] = 0; continue; }
        const { l, i } = pick, r = l.radius ?? 0.15;
        const spread = Array.isArray(l.jitter) ? l.jitter : new Array(3).fill(l.jitter ?? (r > 0.3 ? r * 0.6 : 0));
        const eye = [0, 1, 2].map((k) => l.pos[k] + jit[k] * spread[k]);
        const key = capture ? `${f.videoFrame}:${group}` : null, last = ls.drawn[s];
        const moved = !last || Math.hypot(eye[0] - last.eye[0], eye[1] - last.eye[1], eye[2] - last.eye[2]) > (capture ? 0.05 : 0.08);
        if (moved || (capture ? last.key !== key : this._lsDraws - last.draws >= 3)) {
          const sun = this.shadow;
          try {
            ls.render(s, eye, {
              near: l.shadowNear ?? Math.max(0.05, 1.2 * r), far: l.shadowFar ?? 60,
              soft: l.soft ?? FX.clamp(1.2 + r, 1.5, 3.5), up: !!l.up, view: f?.camera?.viewProj,
            }, (proxy) => {
              this.shadow = proxy;
              for (const it of this.items) if (it !== this.terrain || l.ground) it.drawShadow?.(this, f);
            });
          } finally {
            this.shadow = sun;
          }
          ls.drawn[s] = { key, eye, draws: this._lsDraws };
        }
        ls.pos[s * 4 + 3] = i + 1;
      }
    }

    drawItems(f) {
      for (const it of this.items) it.draw(this, f);
    }

    drawShafts(f) {
      const L = this.look, strength = L.shafts || 0;
      if (strength <= 0 || !L.disc || !f.hdr || !f.camera.viewProj) return;
      const cam = f.camera, s = v3.norm(L.sunDir);
      const facing = v3.dot(cam.forward, s);
      if (facing < 0.25) return;
      const m = cam.viewProj;
      const x = m[0] * s[0] + m[4] * s[1] + m[8] * s[2], y = m[1] * s[0] + m[5] * s[1] + m[9] * s[2], w = m[3] * s[0] + m[7] * s[1] + m[11] * s[2];
      if (w <= 0) return;
      const uv = [(x / w) * 0.5 + 0.5, (y / w) * 0.5 + 0.5];
      const fade = FX.smoothstep(0.25, 0.6, facing) * FX.smoothstep(1.5, 0.75, Math.max(Math.abs(uv[0] - 0.5), Math.abs(uv[1] - 0.5)));
      if (fade <= 0) return;
      const G = this.G;
      const hw = Math.ceil(f.width / 2), hh = Math.ceil(f.height / 2);
      if (!this._shafts || this._shafts.w !== hw || this._shafts.h !== hh) {
        if (this._shafts) G.destroyTarget(this._shafts);
        this._shafts = G.target(hw, hh, ['rgba16f']);
      }
      const progs = G._shaftProgs || (G._shaftProgs = {
        march: G.program(SHAFT_FS, { name: 'sky/shafts' }),
        add: G.program(SHAFT_ADD_FS, { name: 'sky/shafts-add' }),
      });
      const u = { ...this.uniforms(), ...cam.uniforms(hw, hh), uSceneDepth: f.depth, uSunUV: uv };
      G.pass(progs.march, this._shafts, u);
      const k = strength * fade * 0.085;
      G.pass(progs.add, f.hdr, {
        ...cam.uniforms(f.width, f.height), uSrc: this._shafts.colors[0], uSceneDepth: f.depth,
        uColor: [L.sun[0] * k, L.sun[1] * k, L.sun[2] * k], uSunDirection: s,
      }, { blend: 'add' });
    }

    render(f, { environment } = {}) {
      this.time = f.time;
      this.frameTime = f.frameTime ?? f.time;
      this._ensureSky();
      this.drawShadows(f);
      if (environment) environment();
      else this.drawSky(f);
      this.drawItems(f);
      this.drawShafts(f);
    }

    step(t, dt) {
      for (const it of this.items) it.step?.(t, dt);
    }

    reset() {
      for (const it of this.items) it.reset?.();
    }
  }
  FX.World = World;
})();
