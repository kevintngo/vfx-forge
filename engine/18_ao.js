(() => {
  'use strict';
  const FX = window.FX;

  const DEPTH = `
uniform sampler2D uSceneDepth;
uniform vec4 uProjA;
uniform vec2 uProjB;
uniform vec2 uFull;
float viewZ(ivec2 q){ return uProjB.y / (2.0 * texelFetch(uSceneDepth, q, 0).r - 1.0 + uProjB.x); }
`;

  const AO_FS = `
#include <common>
#include <shadowmap>
${DEPTH}
uniform sampler2D uColor;
uniform mat3 uViewRot;
uniform vec3 uEye;
uniform vec3 uSunV;
uniform vec4 uParams;
uniform float uPower;
uniform vec4 uRange;
uniform vec4 uWFog;
uniform vec4 uPhase;
uniform vec4 uRelief;
uniform vec2 uSunSky;
uniform vec2 uAoSize;
uniform float uShadowed;
out vec2 o;

vec3 viewAt(vec2 px, float z){ return vec3((px / uFull * 2.0 - 1.0 + uProjA.zw) / uProjA.xy * z, -z); }
vec3 posAt(vec2 px){ ivec2 q = clamp(ivec2(px), ivec2(0), ivec2(uFull) - 1); return viewAt(vec2(q) + 0.5, viewZ(q)); }
float shareAt(vec2 px){ return clamp(texelFetch(uColor, clamp(ivec2(px), ivec2(0), ivec2(uFull) - 1), 0).a, 0.0, 1.0); }
float fogThrough(vec3 ro, vec3 p){
  if (uWFog.x <= 0.0) return 1.0;
  vec3 d = p - ro; float len = length(d), k = max(uWFog.y, 1e-4), dy = d.y / max(len, 1e-4);
  float run = abs(dy) < 1e-4 ? len : (1.0 - exp(-k * dy * len)) / (k * dy);
  return 1.0 - min(1.0 - exp(-uWFog.x * exp(-k * (ro.y - uWFog.z)) * max(run, 0.0)), uWFog.w);
}
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

void main(){
  ivec2 p = ivec2(gl_FragCoord.xy / uAoSize * uFull), lim = ivec2(uFull) - 1;
  float depth = texelFetch(uSceneDepth, p, 0).r;
  if (depth >= 0.999999){ o = vec2(1.0, 6e4); return; }
  float z = viewZ(p);
  vec2 pc = vec2(p) + 0.5;
  vec3 P = viewAt(pc, z);
  vec3 xr = posAt(pc + vec2(1.0, 0.0)) - P, xl = P - posAt(pc - vec2(1.0, 0.0));
  vec3 yu = posAt(pc + vec2(0.0, 1.0)) - P, yd = P - posAt(pc - vec2(0.0, 1.0));
  bool right = p.x <= 0 || (p.x < lim.x && abs(xr.z) < abs(xl.z));
  bool up = p.y <= 0 || (p.y < lim.y && abs(yu.z) < abs(yd.z));
  vec3 N = normalize(cross(right ? xr : xl, up ? yu : yd));
  vec3 V = normalize(-P);
  if (dot(N, V) < 0.0) N = -N;

  ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
  float turn = fract((BAYER[cell.x + 4 * cell.y] + 0.5) / 16.0 + uPhase.x);
  float start = fract((float((cell.x - cell.y) & 3) + 0.5) * 0.25 + uPhase.y);

  float rPx = clamp(uParams.x * uPhase.z / z, uRange.x, uRange.y);
  float R = rPx * z / uPhase.z;
  float vis = 0.0;
  for (int s = 0; s < 2; s++){
    float phi = (float(s) + turn) * PI * 0.5;
    vec2 dir = vec2(cos(phi), sin(phi));
    vec3 dirV = vec3(dir, 0.0);
    vec3 ortho = dirV - V * dot(dirV, V);
    vec3 axis = normalize(cross(ortho, V));
    vec3 projN = N - axis * dot(N, axis);
    float projLen = length(projN);
    float cosN = clamp(dot(projN, V) / max(projLen, 1e-5), -1.0, 1.0);
    float n = (dot(ortho, projN) < 0.0 ? -1.0 : 1.0) * acos(cosN);
    float low0 = cos(n + PI * 0.5), low1 = cos(n - PI * 0.5);
    float h0 = low0, h1 = low1;
    for (int k = 0; k < 6; k++){
      float t = (float(k) + start) / 6.0;
      vec2 off = dir * (1.5 + t * t * max(rPx - 1.5, 0.0));
      vec3 a = posAt(pc + off) - P, b = posAt(pc - off) - P;
      float la = length(vec3(a.xy, a.z * (1.0 + uPhase.w))), lb = length(vec3(b.xy, b.z * (1.0 + uPhase.w)));
      float wa = clamp((R - la) / (R * 0.6), 0.0, 1.0), wb = clamp((R - lb) / (R * 0.6), 0.0, 1.0);
      if (wa > 0.0) wa *= mix(uRelief.z, 1.0, shareAt(pc + off));
      if (wb > 0.0) wb *= mix(uRelief.z, 1.0, shareAt(pc - off));
      h0 = max(h0, mix(low0, dot(a, V) / max(length(a), 1e-5), wa));
      h1 = max(h1, mix(low1, dot(b, V) / max(length(b), 1e-5), wb));
    }
    float a1 = acos(clamp(h0, -1.0, 1.0)), a0 = -acos(clamp(h1, -1.0, 1.0));
    a0 = n + max(a0 - n, -PI * 0.5);
    a1 = n + min(a1 - n, PI * 0.5);
    float arc = (cosN + 2.0 * a0 * sin(n) - cos(2.0 * a0 - n)) + (cosN + 2.0 * a1 * sin(n) - cos(2.0 * a1 - n));
    vis += projLen * arc * 0.25;
  }
  vis = vis * 0.5 / 0.97;

  float occ = 0.0, facing = dot(N, uSunV);
  if (uParams.z > 0.0 && facing > 0.05 && z < uRange.w){
    float reach = uParams.w, jit = fract(turn * 3.0 + start);
    vec3 from = P + N * (0.002 + z * 0.001);
    for (int i = 0; i < 10; i++){
      float t = (float(i) + jit) / 10.0 * reach;
      vec3 q = from + uSunV * (t + 0.006);
      if (q.z > -0.06) break;
      vec2 uv = (uProjA.xy * q.xy / -q.z - uProjA.zw) * 0.5 + 0.5;
      if (any(lessThan(uv, vec2(0.0))) || any(greaterThanEqual(uv, vec2(1.0)))) break;
      float behind = -q.z - viewZ(ivec2(uv * uFull));
      if (behind > 0.004 + z * 0.0025 && behind < 0.05 + reach * 0.35){ occ = 1.0 - 0.6 * t / reach; break; }
    }
    if (occ > 0.0){
      occ *= smoothstep(0.05, 0.25, facing);
      if (uShadowed > 0.5) occ *= smoothstep(0.3, 0.8, fxSunShadow(uEye + P * uViewRot, N * uViewRot, 1.5));
    }
  }

  vec4 scene = texelFetch(uColor, p, 0);
  float lum = max(luma(scene.rgb), 0.6 * max(scene.r, max(scene.g, scene.b)));
  float keep = fogThrough(uEye, uEye + P * uViewRot) * (1.0 - smoothstep(uRange.z, uRange.w, z)) * clamp(scene.a, 0.0, 1.0);
  float lit = 0.0;
  if (uRelief.x > 0.0 && facing > 0.0 && uShadowed > 0.5){
    vec4 c = uShadowVP * vec4(uEye + P * uViewRot + (N * uViewRot) * uShadowInfo.y * 2.0, 1.0);
    vec3 q = c.xyz / c.w * 0.5 + 0.5;
    lit = all(greaterThan(q.xy, vec2(0.0))) && all(lessThan(q.xy, vec2(1.0))) && q.z < 1.0
        ? texture(uShadowMap, vec3(q.xy, q.z - uShadowInfo.z * 2.0)) : 1.0;
  }
  float sun = uSunSky.x * max(facing, 0.0) * lit;
  float relief = 1.0 - uRelief.x * sun / max(sun + uSunSky.y, 1e-4);
  float deep = mix(1.0 - uRelief.y, 1.0, smoothstep(0.0, 0.035, lum * uRelief.w));

  float g = uParams.y * relief * deep * keep * (1.0 - smoothstep(0.35, 1.2, lum));
  float x = mix(1.0, vis, g);
  float c = uParams.z * occ * deep * keep * (1.0 - smoothstep(1.0, 2.5, lum));
  o = vec2(x * pow(max(1.0 - c, 0.0), 1.0 / uPower), z);
}`;

  const RESOLVE_FS = `
${DEPTH}
uniform sampler2D uAo;
uniform float uHalf, uPower, uBounce;
out vec4 o;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), lim = ivec2(uFull) - 1;
  float m = 1.0;
  if (texelFetch(uSceneDepth, p, 0).r < 0.999999){
    float iz = 1.0 / viewZ(p);
    float xr = 1.0 / viewZ(min(p + ivec2(1, 0), lim)) - iz, xl = iz - 1.0 / viewZ(max(p - ivec2(1, 0), ivec2(0)));
    float yu = 1.0 / viewZ(min(p + ivec2(0, 1), lim)) - iz, yd = iz - 1.0 / viewZ(max(p - ivec2(0, 1), ivec2(0)));
    vec2 slope = vec2(p.x <= 0 || (p.x < lim.x && abs(xr) < abs(xl)) ? xr : xl,
                      p.y <= 0 || (p.y < lim.y && abs(yu) < abs(yd)) ? yu : yd);
    ivec2 size = textureSize(uAo, 0);
    ivec2 first = ivec2(floor(gl_FragCoord.xy * (uHalf > 0.5 ? 0.5 : 1.0) - 0.5)) - 1;
    float sum = 0.05, w = 0.05;
    for (int k = 0; k < 16; k++){
      ivec2 c = clamp(first + ivec2(k & 3, k >> 2), ivec2(0), size - 1);
      vec2 s = texelFetch(uAo, c, 0).rg;
      ivec2 q = uHalf > 0.5 ? min(c * 2 + 1, lim) : c;
      float zp = 1.0 / max(iz + dot(vec2(q - p), slope), 1e-6);
      float b = max(1.0 - abs(s.g - zp) / (0.02 + zp * 0.025), 0.0);
      sum += s.r * b;
      w += b;
    }
    m = pow(clamp(sum / w, 0.0, 1.0), uPower);
    if (uBounce > 0.0){
      float a = 2.0404 * uBounce - 0.3324, b = 0.6417 - 4.7951 * uBounce, c = 2.7552 * uBounce + 0.6903;
      m = max(m, ((m * a + b) * m + c) * m);
    }
  }
  o = vec4(vec3(m), 1.0);
}`;

  const DEFAULTS = { radius: 0.6, strength: 1, power: 1.5, contact: 0.4, reach: 0.35, fade: [25, 60], thin: 0.5,
    direct: 0.6, deep: 0.55, foliageOcc: 0.25, bounce: 0.35 };
  const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  class Occlusion {
    constructor(G) {
      this.G = G;
      this.pAo = G.program(AO_FS, { name: 'ao/horizon' });
      this.pResolve = G.program(RESOLVE_FS, { name: 'ao/resolve' });
      this.own = null;
    }
    _target(f, w, h) {
      if (f.distort && f.distort.w === w && f.distort.h === h) return f.distort;
      const G = this.G;
      if (!this.own || this.own.w !== w || this.own.h !== h) {
        if (this.own) G.destroyTarget(this.own);
        this.own = G.target(w, h, ['rg16f'], { filter: 'nearest' });
      }
      return this.own;
    }
    apply(f, options, world) {
      const G = this.G, o = { ...DEFAULTS, ...options }, cam = f.camera, P = cam.proj, v = cam.view;
      const half = !f.capture, full = [f.width, f.height];
      const w = half ? Math.ceil(f.width / 2) : f.width, h = half ? Math.ceil(f.height / 2) : f.height;
      const ao = this._target(f, w, h);
      const shadow = world?.shadow, look = world?.look;
      const s = FX.v3.norm(shadow?.dir || look?.sunDir || [0.3, 0.8, 0.3]);
      const sunV = [v[0] * s[0] + v[4] * s[1] + v[8] * s[2], v[1] * s[0] + v[5] * s[1] + v[9] * s[2], v[2] * s[0] + v[6] * s[1] + v[10] * s[2]];
      const k = f.capture ? f.sample : 0;
      const depth = { uSceneDepth: f.depth, uProjA: [P[0], P[5], P[8], P[9]], uProjB: [P[10], P[14]], uFull: full };
      G.pass(this.pAo, ao, {
        ...(shadow ? shadow.uniforms() : {}), ...depth, uColor: f.scene.colors[0], uAoSize: [w, h],
        uViewRot: [v[0], v[1], v[2], v[4], v[5], v[6], v[8], v[9], v[10]], uEye: cam.eye, uSunV: sunV,
        uParams: [o.radius, o.strength, world ? o.contact : 0, o.reach], uPower: o.power,
        uRange: [4, Math.max(f.height * 0.08, 5), o.fade[0], o.fade[1]],
        uWFog: look?.fog || [0, 0, 0, 0],
        uPhase: [(k * 0.7548776662) % 1, (k * 0.569840291) % 1, cam.pixelScale, o.thin],
        uRelief: [look?.sun && look?.ambSky ? o.direct : 0, o.deep, o.foliageOcc, look?.exposure ?? 1],
        uSunSky: look?.sun && look?.ambSky ? [luma(look.sun) / Math.PI, luma(look.ambSky)] : [0, 1],
        uShadowed: shadow ? 1 : 0, uFxStrata: FX.strata,
      });
      G.pass(this.pResolve, f.hdr, { ...depth, uAo: ao.colors[0], uHalf: half ? 1 : 0, uPower: o.power, uBounce: o.bounce }, { blend: 'mul' });
      if (ao === f.distort) G.clear(ao, [0, 0, 0, 0]);
    }
  }

  FX.Occlusion = Occlusion;

  const AIR_FS = `
#include <camera>
#include <common>
#include <strata>
#include <lightshadow>
uniform sampler2D uSceneDepth;
uniform vec4 uWPointPos[8], uWPointCol[8];
uniform vec4 uAir;
uniform float uBase;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float depth = texture(uSceneDepth, uv).r;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float t1 = depth < 0.999999 ? length(worldFromNdc(vec3(uv * 2.0 - 1.0, depth * 2.0 - 1.0)) - ro) : 400.0;
  float jit = fxStratum(gl_FragCoord.xy, 7.0);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 8; i++){
    vec4 C = uWPointCol[i];
    if (C.a <= 0.0 || C.r + C.g + C.b <= 0.0) continue;
    vec3 q = uWPointPos[i].xyz - ro;
    float r = max(uWPointPos[i].w, uAir.z);
    float b = dot(q, rd), h = sqrt(max(dot(q, q) - b * b, 0.0) + r * r);
    float th0 = atan(-b / h), th1 = atan((t1 - b) / h);
    float I = (th1 - th0) / h;
    float x = ro.y + rd.y * clamp(b, 0.0, t1);
    float mu = dot(rd, normalize(q)), g = uAir.y;
    I *= exp(-uAir.w * max(x - uBase, 0.0)) * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * C.a;
    float fade = smoothstep(5e-4, 1.5e-3, I * uAir.x * max(C.r, max(C.g, C.b)));
    if (fade <= 0.0) continue;
    I *= fade;
    int s = int(uLSPos[0].w + 0.5) == i + 1 ? 0 : int(uLSPos[1].w + 0.5) == i + 1 ? 1 : -1;
    if (s >= 0){
      float vis = 0.0;
      for (int k = 0; k < 16; k++){
        float th = mix(th0, th1, (float(k) + jit) / 16.0);
        vis += fxLightVis(s, ro + rd * (b + h * tan(th)));
      }
      I *= vis / 16.0;
    }
    sum += C.rgb * I;
  }
  o = vec4(sum * uAir.x, 0.0);
}`;

  const AIR_ADD_FS = `
${DEPTH}
uniform sampler2D uAirTex;
uniform float uHalf;
out vec4 o;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (uHalf < 0.5){ o = vec4(texelFetch(uAirTex, p, 0).rgb, 0.0); return; }
  vec2 hp = gl_FragCoord.xy * 0.5 - 0.5; ivec2 c0 = ivec2(floor(hp)), size = textureSize(uAirTex, 0); vec2 f = hp - vec2(c0);
  float z = viewZ(p);
  vec3 sum = vec3(0.0); float ws = 1e-5;
  for (int k = 0; k < 4; k++){
    ivec2 o2 = ivec2(k & 1, k >> 1), c = clamp(c0 + o2, ivec2(0), size - 1);
    float w = mix(1.0 - f.x, f.x, float(o2.x)) * mix(1.0 - f.y, f.y, float(o2.y));
    w /= 1.0 + 40.0 * abs(viewZ(min(c * 2 + 1, ivec2(uFull) - 1)) - z) / z;
    sum += texelFetch(uAirTex, c, 0).rgb * w;
    ws += w;
  }
  o = vec4(sum / ws, 0.0);
}`;

  class AirLight {
    constructor(G) {
      this.G = G;
      this.pMarch = G.program(AIR_FS, { name: 'air/scatter' });
      this.pAdd = G.program(AIR_ADD_FS, { name: 'air/add' });
      this.rt = null;
    }
    apply(f, world) {
      const G = this.G, look = world.look, sigma = look.airLight;
      if (!(sigma > 0) || !world.lights.some((l) => (l.air ?? 1) > 0 && Math.max(...l.color) > 0)) return;
      const half = !f.capture, w = half ? Math.ceil(f.width / 2) : f.width, h = half ? Math.ceil(f.height / 2) : f.height;
      if (!this.rt || this.rt.w !== w || this.rt.h !== h) {
        if (this.rt) G.destroyTarget(this.rt);
        this.rt = G.target(w, h, ['rgba16f'], { filter: 'nearest' });
      }
      const u = world.uniforms(), cam = f.camera, P = cam.proj, fog = look.fog || [0, 0, 0, 0];
      G.pass(this.pMarch, this.rt, {
        ...cam.uniforms(w, h), ...(world._lightShadow ? world._lightShadow.uniforms() : {}), uSceneDepth: f.depth,
        uWPointPos: u.uWPointPos, uWPointCol: u.uWPointCol, uFxStrata: FX.strata,
        uAir: [sigma, look.airForward ?? 0.4, look.airCore ?? 0.6, look.airFall ?? fog[1]], uBase: fog[2],
      });
      G.pass(this.pAdd, f.hdr, {
        uAirTex: this.rt.colors[0], uHalf: half ? 1 : 0, uSceneDepth: f.depth, uProjA: [P[0], P[5], P[8], P[9]], uProjB: [P[10], P[14]], uFull: [f.width, f.height],
      }, { blend: 'add' });
    }
  }
  FX.AirLight = AirLight;
})();
