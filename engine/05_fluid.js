(() => {
  'use strict';
  const FX = window.FX;

  const makeGrid = (n) => {
    const [x, y, z] = n;
    const tx = Math.max(1, Math.min(z, Math.ceil(Math.sqrt((z * y) / x))));
    const ty = Math.ceil(z / tx);
    return { n: [x, y, z], tiles: [tx, ty], w: x * tx, h: y * ty };
  };
  const gu = (g) => ({ uN: g.n, uTile: g.tiles });

  FX.glsl.medium_default = `
uniform float uDensity;
uniform vec3 uAlbedo;
uniform vec2 uTempRange;
uniform vec2 uKelvin;
uniform float uEmit;
uniform float uFlame;
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  sigmaT = uDensity * s.z;
  albedo = uAlbedo;
  float T = s.x * mix(0.7, 1.3, n);
  float x = saturate((T - uTempRange.x) / max(uTempRange.y - uTempRange.x, 1e-3));
  float K = mix(uKelvin.x, uKelvin.y, x);
  emission = blackbodyColor(K) * (x * x * x) * uEmit * (sigmaT + 1.5) + blackbodyColor(K * 1.12) * min(s.w, 4.0) * uFlame * mix(0.4, 1.6, n);
}
`;
  FX.mediumDefaults = {
    uFxEdgeFade: 0.07,
    uDensity: 18, uAlbedo: [0.55, 0.52, 0.5], uTempRange: [0.25, 2.6], uKelvin: [1100, 3000], uEmit: 6, uFlame: 3,
  };

  const VEL_LIB = `
#include <common>
#include <grid>
uniform sampler2D uVel;
vec3 velAt(vec3 g){
  return vec3(gridSample(uVel, g + vec3(0.5, 0.0, 0.0)).x,
              gridSample(uVel, g + vec3(0.0, 0.5, 0.0)).y,
              gridSample(uVel, g + vec3(0.0, 0.0, 0.5)).z);
}
vec3 centreVel(ivec3 c){
  vec3 a = cellFetch(uVel, c).xyz;
  return 0.5 * (a + vec3(cellFetch(uVel, c + ivec3(1,0,0)).x, cellFetch(uVel, c + ivec3(0,1,0)).y, cellFetch(uVel, c + ivec3(0,0,1)).z));
}
`;

  const ADVECT_VEL = `
${VEL_LIB}
uniform sampler2D uSrc;
uniform float uDtH;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 r = vec3(0.0);
  for (int a = 0; a < 3; a++){
    vec3 pos = vec3(c) + 0.5; pos[a] -= 0.5;
    vec3 v = velAt(pos);
    v = velAt(pos - 0.5 * uDtH * v);
    vec3 off = vec3(0.0); off[a] = 0.5;
    r[a] = gridSample(uSrc, pos - uDtH * v + off)[a];
  }
  o = vec4(r, 0.0);
}`;

  const CORRECT_VEL = `
${VEL_LIB}
uniform sampler2D uHat;
uniform sampler2D uBar;
uniform float uDtH;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 orig = cellFetch(uVel, c).xyz, hat = cellFetch(uHat, c).xyz, bar = cellFetch(uBar, c).xyz;
  vec3 r = hat + 0.5 * (orig - bar);
  for (int a = 0; a < 3; a++){
    vec3 pos = vec3(c) + 0.5; pos[a] -= 0.5;
    vec3 v = velAt(pos);
    v = velAt(pos - 0.5 * uDtH * v);
    vec3 off = vec3(0.0); off[a] = 0.5;
    ivec3 b = ivec3(floor(pos - uDtH * v + off - 0.5));
    float mn = 1e9, mx = -1e9;
    for (int k = 0; k < 8; k++){
      float s = cellFetch(uVel, b + ivec3(k & 1, (k >> 1) & 1, k >> 2))[a];
      mn = min(mn, s); mx = max(mx, s);
    }
    if (r[a] < mn || r[a] > mx) r[a] = hat[a];
  }
  o = vec4(r, 0.0);
}`;

  const BACKTRACE = `
${VEL_LIB}
uniform float uDtH;
vec3 backtrace(ivec3 c){
  vec3 pos = vec3(c) + 0.5;
  vec3 v = centreVel(c);
  v = velAt(pos - 0.5 * uDtH * v);
  return pos - uDtH * v;
}
float openMask(vec3 g){
  vec3 lo = smoothstep(vec3(-1.0), vec3(0.5), g);
  vec3 hi = 1.0 - smoothstep(vec3(uN) - 0.5, vec3(uN) + 1.0, g);
  return lo.x * lo.z * hi.x * hi.y * hi.z;
}
`;

  const ADVECT_SCAL = `
${BACKTRACE}
#include <domain>
uniform sampler2D uScal;
uniform sampler2D uRest0;
uniform sampler2D uRest1;
uniform vec2 uReset;
layout(location = 0) out vec4 oScal;
layout(location = 1) out vec4 oRest0;
layout(location = 2) out vec4 oRest1;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { oScal = vec4(0.0); oRest0 = vec4(0.0); oRest1 = vec4(0.0); return; }
  vec3 b = backtrace(c);
  float m = openMask(b);
  oScal = gridSample(uScal, b) * m;
  vec3 here = unitToWorld((vec3(c) + 0.5) / vec3(uN));
  vec3 from = unitToWorld(b / vec3(uN));
  bool outside = any(lessThan(b, vec3(0.0))) || any(greaterThan(b, vec3(uN)));
  oRest0 = vec4(uReset.x > 0.5 ? here : (outside ? from : gridSample(uRest0, b).xyz), 1.0);
  oRest1 = vec4(uReset.y > 0.5 ? here : (outside ? from : gridSample(uRest1, b).xyz), 1.0);
}`;

  const ADVECT_BACK = `
${BACKTRACE}
uniform sampler2D uSrc;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  o = gridSample(uSrc, backtrace(c));
}`;

  const CORRECT_SCAL = `
${BACKTRACE}
uniform sampler2D uOrig;
uniform sampler2D uHat;
uniform sampler2D uBar;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 b = backtrace(c);
  vec4 hat = cellFetch(uHat, c);
  vec4 r = hat + 0.5 * (cellFetch(uOrig, c) - cellFetch(uBar, c));
  ivec3 i = ivec3(floor(b - 0.5));
  vec4 mn = vec4(1e9), mx = vec4(-1e9);
  for (int k = 0; k < 8; k++){
    vec4 s = cellFetch(uOrig, i + ivec3(k & 1, (k >> 1) & 1, k >> 2));
    mn = min(mn, s); mx = max(mx, s);
  }
  r = clamp(r, mn, mx);
  if (openMask(b) < 0.999) r = hat;
  o = max(r, vec4(0.0));
}`;

  const reactShader = (source) => `
#include <common>
#include <noise>
#include <noisetex>
${VEL_LIB}
#include <domain>
uniform sampler2D uScal;
uniform float uTime;
uniform float uDt;
uniform float uVoxel;
uniform vec4 uBurn;
uniform vec4 uBurn2;
uniform vec3 uDiss;
uniform float uInsulate;
layout(location = 0) out vec4 oScal;
layout(location = 1) out vec4 oForce;
${source || 'void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 scal, inout vec3 addVel, inout float expand){}'}
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { oScal = vec4(0.0); oForce = vec4(0.0); return; }
  vec3 p = unitToWorld((vec3(c) + 0.5) / vec3(uN));
  vec4 s = cellFetch(uScal, c);
  vec3 addVel = vec3(0.0); float expand = 0.0;
  fxSource(p, uTime, uDt, centreVel(c), s, addVel, expand);
  float dt = uDt;
  if (s.x > uBurn.x && s.y > 1e-4){
    float burn = s.y * (1.0 - exp(-uBurn.y * dt));
    s.y -= burn;
    s.x += burn * uBurn.z;
    s.z += burn * uBurn.w;
    expand += uBurn2.x * burn / max(dt, 1e-4);
    s.w = max(s.w, burn / max(dt, 1e-4) * 0.25);
  }
  s.w *= exp(-uBurn2.y * dt);
  float tn = s.x / max(uDiss.z, 1e-3);
  s.x /= 1.0 + dt * (uBurn2.z * tn * tn * tn / (1.0 + uInsulate * s.z) + uBurn2.w);
  s.z *= exp(-uDiss.x * dt);
  s.y *= exp(-uDiss.y * dt);
  oScal = clamp(s, vec4(0.0), vec4(40.0));
  oForce = vec4(addVel, expand);
}`;

  const CURL = `
${VEL_LIB}
uniform float uVoxel;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 xp = centreVel(c + ivec3(1,0,0)), xm = centreVel(c - ivec3(1,0,0));
  vec3 yp = centreVel(c + ivec3(0,1,0)), ym = centreVel(c - ivec3(0,1,0));
  vec3 zp = centreVel(c + ivec3(0,0,1)), zm = centreVel(c - ivec3(0,0,1));
  vec3 w = vec3((yp.z - ym.z) - (zp.y - zm.y), (zp.x - zm.x) - (xp.z - xm.z), (xp.y - xm.y) - (yp.x - ym.x)) / (2.0 * uVoxel);
  o = vec4(w, length(w));
}`;

  const CONFINE = `
#include <common>
#include <grid>
#include <domain>
#include <noisetex>
uniform sampler2D uCurlW;
uniform sampler2D uScal;
uniform float uVoxel;
uniform float uTime;
uniform float uVort;
uniform vec3 uTurb;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 w = cellFetch(uCurlW, c).xyz;
  vec3 g = vec3(cellFetch(uCurlW, c + ivec3(1,0,0)).w - cellFetch(uCurlW, c - ivec3(1,0,0)).w,
                cellFetch(uCurlW, c + ivec3(0,1,0)).w - cellFetch(uCurlW, c - ivec3(0,1,0)).w,
                cellFetch(uCurlW, c + ivec3(0,0,1)).w - cellFetch(uCurlW, c - ivec3(0,0,1)).w);
  float gl = length(g);
  vec3 f = gl > 1e-5 ? uVort * uVoxel * cross(g / gl, w) : vec3(0.0);
  vec4 s = cellFetch(uScal, c);
  float mat = saturate(s.z * 1.5 + s.x * 0.6 + s.y);
  if (uTurb.x > 0.0 && mat > 0.001){
    vec3 p = unitToWorld((vec3(c) + 0.5) / vec3(uN));
    vec3 q = p * uTurb.y + vec3(0.0, -uTime * uTurb.z, uTime * uTurb.z * 0.37);
    f += uTurb.x * mat * (curlT(q) + 0.5 * curlT(q * 2.31 + 0.37));
  }
  o = vec4(f, 0.0);
}`;

  const FORCES = `
#include <common>
#include <grid>
uniform sampler2D uVel;
uniform sampler2D uConf;
uniform sampler2D uScal;
uniform sampler2D uForce;
uniform float uDt;
uniform float uBuoy;
uniform float uWeight;
uniform float uDamp;
uniform vec4 uWind;
uniform float uMaxSpeed;
uniform int uFloor;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 v = cellFetch(uVel, c).xyz;
  vec4 s0 = cellFetch(uScal, c);
  vec3 f0 = cellFetch(uConf, c).xyz, a0 = cellFetch(uForce, c).xyz;
  for (int a = 0; a < 3; a++){
    ivec3 cm = c; cm[a] = max(cm[a] - 1, 0);
    float f = 0.5 * (f0[a] + cellFetch(uConf, cm)[a]);
    vec4 s = 0.5 * (s0 + cellFetch(uScal, cm));
    if (a == 1) f += uBuoy * s.x - uWeight * s.z;
    f += uWind.w * (uWind[a] - v[a]) * saturate(s.z * 2.0 + s.x);
    v[a] += uDt * f + 0.5 * (a0[a] + cellFetch(uForce, cm)[a]);
  }
  v *= exp(-uDamp * uDt);
  float sp = length(v);
  if (sp > uMaxSpeed) v *= uMaxSpeed / sp;
  if (uFloor == 1 && c.y == 0) v.y = 0.0;
  o = vec4(v, 0.0);
}`;

  const DIVERGENCE = `
#include <common>
#include <grid>
uniform sampler2D uVel;
uniform sampler2D uForce;
uniform float uVoxel;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 v = cellFetch(uVel, c).xyz;
  float d = (cellFetch(uVel, c + ivec3(1,0,0)).x - v.x + cellFetch(uVel, c + ivec3(0,1,0)).y - v.y + cellFetch(uVel, c + ivec3(0,0,1)).z - v.z) / uVoxel;
  o = vec4(d - cellFetch(uForce, c).w, 0.0, 0.0, 0.0);
}`;

  const P_LIB = `
#include <common>
#include <grid>
uniform sampler2D uP;
uniform sampler2D uRhs;
uniform float uH2;
uniform int uFloor;
vec2 stencil(ivec3 c){
  float sum = 0.0, diag = 6.0;
  for (int i = 0; i < 6; i++){
    ivec3 q = c; int a = i >> 1; q[a] += (i & 1) == 0 ? -1 : 1;
    if (q[a] < 0 || q[a] >= uN[a]){
      if (uFloor == 1 && a == 1 && q.y < 0) diag -= 1.0; else diag += 1.0;
    } else sum += texelFetch(uP, atlasPx(q), 0).x;
  }
  return vec2(sum, diag);
}
`;

  const JACOBI = `
${P_LIB}
uniform float uOmega;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  float pc = texelFetch(uP, atlasPx(c), 0).x;
  float r = texelFetch(uRhs, atlasPx(c), 0).x;
  vec2 s = stencil(c);
  o = vec4(mix(pc, (s.x - uH2 * r) / s.y, uOmega), 0.0, 0.0, 0.0);
}`;

  const RESIDUAL = `
${P_LIB}
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  float pc = texelFetch(uP, atlasPx(c), 0).x;
  vec2 s = stencil(c);
  o = vec4(texelFetch(uRhs, atlasPx(c), 0).x - (s.x - s.y * pc) / uH2, 0.0, 0.0, 0.0);
}`;

  const RESTRICT = `
#include <common>
#include <grid>
uniform sampler2D uFine;
uniform ivec3 uNf;
uniform ivec2 uTilef;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  float s = 0.0;
  for (int k = 0; k < 8; k++){
    ivec3 f = min(c * 2 + ivec3(k & 1, (k >> 1) & 1, k >> 2), uNf - 1);
    s += texelFetch(uFine, ivec2(f.z % uTilef.x, f.z / uTilef.x) * uNf.xy + f.xy, 0).x;
  }
  o = vec4(s / 8.0, 0.0, 0.0, 0.0);
}`;

  const PROLONG = `
#include <common>
#include <grid>
uniform sampler2D uP;
uniform sampler2D uCoarse;
uniform ivec3 uNc;
uniform ivec2 uTilec;
uniform int uFloor;
out vec4 o;
vec4 coarseAt(vec3 g){
  g = clamp(g, vec3(0.5), vec3(uNc) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf;
  int z0 = int(zf), z1 = min(z0 + 1, uNc.z - 1);
  vec2 size = vec2(uNc.xy * uTilec);
  vec2 a = vec2(ivec2(z0 % uTilec.x, z0 / uTilec.x) * uNc.xy) + g.xy;
  vec2 b = vec2(ivec2(z1 % uTilec.x, z1 / uTilec.x) * uNc.xy) + g.xy;
  return mix(textureLod(uCoarse, a / size, 0.0), textureLod(uCoarse, b / size, 0.0), fz);
}
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 g = (vec3(c) + 0.5) * 0.5;
  vec3 lo = saturate(2.0 * g), hi = saturate(2.0 * (vec3(uNc) - g));
  float edge = lo.x * hi.x * lo.z * hi.z * hi.y * (uFloor == 1 ? 1.0 : lo.y);
  o = vec4(texelFetch(uP, atlasPx(c), 0).x + coarseAt(g).x * edge, 0.0, 0.0, 0.0);
}`;

  const SCALE = `
uniform sampler2D uSrc;
uniform float uScale;
out vec4 o;
void main(){ o = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0) * uScale; }`;

  const PROJECT = `
#include <common>
#include <grid>
uniform sampler2D uVel;
uniform sampler2D uP;
uniform float uVoxel;
uniform int uFloor;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 v = cellFetch(uVel, c).xyz;
  float p = texelFetch(uP, atlasPx(c), 0).x;
  for (int a = 0; a < 3; a++){
    ivec3 cm = c; cm[a] -= 1;
    float pm = cm[a] < 0 ? -p : texelFetch(uP, atlasPx(cm), 0).x;
    v[a] -= (p - pm) / uVoxel;
  }
  if (uFloor == 1 && c.y == 0) v.y = 0.0;
  o = vec4(v, 0.0);
}`;

  const INIT_REST = `
#include <common>
#include <grid>
#include <domain>
layout(location = 0) out vec4 oScal;
layout(location = 1) out vec4 oRest0;
layout(location = 2) out vec4 oRest1;
void main(){
  ivec3 c = cellCoord();
  vec4 w = vec4(unitToWorld((vec3(c) + 0.5) / vec3(uN)), 1.0);
  oScal = vec4(0.0); oRest0 = w; oRest1 = w;
}`;

  const emissionShader = (medium) => `
#include <common>
#include <color>
#include <grid>
#include <domain>
${medium}
uniform sampler2D uScal;
uniform ivec3 uNf;
uniform ivec2 uTilef;
uniform float uFxEdgeFade, uFxEdgeBottom;
out vec4 o;
vec4 fineAt(vec3 g){
  g = clamp(g, vec3(0.5), vec3(uNf) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf;
  int z0 = int(zf), z1 = min(z0 + 1, uNf.z - 1);
  vec2 size = vec2(uNf.xy * uTilef);
  vec2 a = vec2(ivec2(z0 % uTilef.x, z0 / uTilef.x) * uNf.xy) + g.xy;
  vec2 b = vec2(ivec2(z1 % uTilef.x, z1 / uTilef.x) * uNf.xy) + g.xy;
  return mix(textureLod(uScal, a / size, 0.0), textureLod(uScal, b / size, 0.0), fz);
}
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 sum = vec3(0.0); float dens = 0.0;
  for (int k = 0; k < 8; k++){
    vec3 u = (vec3(c) + 0.25 + 0.5 * vec3(k & 1, (k >> 1) & 1, k >> 2)) / vec3(uN);
    vec4 s = fineAt(u * vec3(uNf));
    float sig; vec3 alb, em;
    fxMedium(s, unitToWorld(u), 0.5, sig, alb, em);
    float fade = fxDomainFade(u, uFxEdgeFade, uFxEdgeBottom, 0.5);
    sum += em * fade; dens += sig * fade;
  }
  vec3 em = sum / 8.0; float sg = dens / 8.0;
  float h = uDomSize.x / float(uN.x);
  o = vec4(em * (sg > 1e-3 ? (1.0 - exp(-sg * h)) / sg : h), sg);
}`;

  const SPREAD = `
#include <common>
#include <grid>
uniform sampler2D uSrc;
uniform int uOff;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec4 a = cellFetch(uSrc, c);
  vec3 s = vec3(0.0);
  for (int i = 0; i < 6; i++){
    ivec3 d = ivec3(0); d[i >> 1] = (i & 1) == 0 ? uOff : -uOff;
    ivec3 q = c + d;
    if (any(lessThan(q, ivec3(0))) || any(greaterThanEqual(q, uN))) continue;
    s += cellFetch(uSrc, q).rgb;
  }
  o = vec4(a.rgb * 0.34 + s * 0.11, a.a);
}`;

  const lightShader = (medium) => `
#include <common>
#include <color>
#include <grid>
#include <domain>
${medium}
uniform sampler2D uScal;
uniform ivec3 uNf;
uniform ivec2 uTilef;
uniform vec3 uSunDir;
uniform float uFxEdgeFade, uFxEdgeBottom;
out vec4 o;
float sigmaAt(vec3 w){
  vec3 u = (w - uDomMin) / uDomSize;
  if (any(lessThan(u, vec3(0.0))) || any(greaterThan(u, vec3(1.0)))) return 0.0;
  vec3 g = clamp(u * vec3(uNf), vec3(0.5), vec3(uNf) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf;
  int z0 = int(zf), z1 = min(z0 + 1, uNf.z - 1);
  vec2 size = vec2(uNf.xy * uTilef);
  vec2 a = vec2(ivec2(z0 % uTilef.x, z0 / uTilef.x) * uNf.xy) + g.xy;
  vec2 b = vec2(ivec2(z1 % uTilef.x, z1 / uTilef.x) * uNf.xy) + g.xy;
  vec4 s = mix(textureLod(uScal, a / size, 0.0), textureLod(uScal, b / size, 0.0), fz);
  float sig; vec3 alb, em; fxMedium(s, w, 0.5, sig, alb, em);
  return sig * fxDomainFade(u, uFxEdgeFade, uFxEdgeBottom, 0.5);
}
float depthToward(vec3 p, vec3 dir, int steps, float jit){
  float od = 0.0, ds = uDomSize.x / float(uNf.x) * 1.4;
  float t = ds * (jit - 0.5);
  for (int i = 0; i < 40; i++){
    if (i >= steps) break;
    float len = ds * (1.0 + 0.09 * float(i));
    od += sigmaAt(p + dir * (t + 0.5 * len)) * len;
    t += len;
    if (od > 12.0) break;
  }
  return od;
}
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec3 p = unitToWorld((vec3(c) + 0.5) / vec3(uN));
  float jit = ign(vec2(c.xy) + 5.588238 * float(c.z));
  o = vec4(depthToward(p, uSunDir, 34, jit), depthToward(p, vec3(0.0, 1.0, 0.0), 24, fract(jit + 0.5)), 0.0, 1.0);
}`;

  const LIGHT_BLUR = `
#include <grid>
uniform sampler2D uSrc;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec4 s = vec4(0.0);
  for (int k = 0; k < 8; k++) s += gridSample(uSrc, vec3(c) + vec3(k & 1, (k >> 1) & 1, k >> 2));
  o = s * 0.125;
}`;

  const OCCUPANCY = `
#include <common>
#include <grid>
uniform sampler2D uScal;
uniform ivec3 uNf;
uniform ivec2 uTilef;
out vec4 o;
void main(){
  ivec3 c = cellCoord();
  if (c.z >= uN.z) { o = vec4(0.0); return; }
  vec4 m = vec4(0.0);
  for (int z = -2; z < 10; z++) for (int y = -2; y < 10; y++) for (int x = -2; x < 10; x++){
    ivec3 f = c * 8 + ivec3(x, y, z);
    if (any(lessThan(f, ivec3(0))) || any(greaterThanEqual(f, uNf))) continue;
    m = max(m, texelFetch(uScal, ivec2(f.z % uTilef.x, f.z / uTilef.x) * uNf.xy + f.xy, 0));
  }
  o = m;
}`;

  const LIGHTS = `
#include <common>
#include <grid>
#include <domain>
uniform sampler2D uEmis;
out vec4 o;
void main(){
  int i = int(gl_FragCoord.x), row = int(gl_FragCoord.y);
  ivec3 blocks = ivec3(4, 2, 4);
  ivec3 b = ivec3(i % 4, (i / 16), (i / 4) % 4);
  ivec3 sz = uN / blocks;
  vec3 col = vec3(0.0), pos = vec3(0.0); float w = 0.0;
  for (int z = 0; z < 64; z++){ if (z >= sz.z) break;
    for (int y = 0; y < 64; y++){ if (y >= sz.y) break;
      for (int x = 0; x < 64; x++){ if (x >= sz.x) break;
        ivec3 c = b * sz + ivec3(x, y, z);
        vec3 e = texelFetch(uEmis, atlasPx(c), 0).rgb;
        float l = luma(e);
        col += e; w += l; pos += l * (vec3(c) + 0.5);
      }
    }
  }
  vec3 cell = uDomSize / vec3(uN);
  if (row == 0){
    vec3 g = w > 1e-6 ? pos / w : (vec3(b) + 0.5) * vec3(sz);
    o = vec4(unitToWorld(g / vec3(uN)), float(sz.x) * cell.x * 0.6);
  } else {
    o = vec4(col * cell.x * cell.y / float(sz.x), 1.0);
  }
}`;

  const DEFAULTS = {
    buoyancy: 3.0, weight: 0.25, vorticity: 9.0, turbulence: 0.6, turbFreq: 1.4, turbScroll: 0.35,
    damping: 0.06, wind: [0, 0, 0], windRate: 0.0, maxSpeed: 12.0,
    ignition: 0.45, burnRate: 7.0, heat: 2.2, soot: 0.9, expansion: 2.0, flameDecay: 9.0,
    cooling: 1.6, coolingLinear: 0.08, smokeDissipation: 0.05, fuelDissipation: 0.1, tempRef: 2.0,
    restPeriod: 1.6, vcycles: 2, smooth: 2, coarseIters: 24, omega: 0.85, insulation: 0,
  };

  class Fluid {
    constructor(G, opts) {
      this.G = G;
      const size = opts.size || [96, 96, 96];
      for (const s of size) if (s % 8) throw new Error('fluid size must be a multiple of 8, got ' + size);
      this.size = size.slice();
      this.voxel = opts.voxel || 3 / size[0];
      this.domSize = size.map((s) => s * this.voxel);
      this.min = opts.min || [-this.domSize[0] / 2, 0, -this.domSize[2] / 2];
      this.floor = opts.floor === false ? 0 : 1;
      this.params = { ...DEFAULTS, ...(opts.params || {}) };
      this.medium = opts.medium || '#include <medium_default>';
      this.grid = makeGrid(size);
      const g = this.grid;

      const pp = () => G.pingpong(g.w, g.h, ['rgba16f']);
      const tg = () => G.target(g.w, g.h, ['rgba16f']);
      this.vel = pp();
      this.velHat = tg();
      this.velBar = tg();
      this.scal = pp();
      this.fwd = [0, 1].map(() => G.target(g.w, g.h, ['rgba16f', 'rgba16f', 'rgba16f']));
      this.restIdx = 0;
      this.scalBar = tg();
      this.react = G.target(g.w, g.h, ['rgba16f', 'rgba16f']);
      this.curlW = tg();
      this.conf = tg();

      this.levels = [];
      let n = size.slice(), h = this.voxel;
      for (let l = 0; l < 4; l++) {
        const lg = makeGrid(n);
        this.levels.push({
          g: lg, h,
          p: G.pingpong(lg.w, lg.h, ['r32f'], { filter: 'linear' }),
          rhs: G.target(lg.w, lg.h, ['r32f'], { filter: 'nearest' }),
          res: l < 3 ? G.target(lg.w, lg.h, ['r32f'], { filter: 'nearest' }) : null,
        });
        if (Math.min(...n) <= 8 || n.some((v) => v % 2)) break;
        n = n.map((v) => v / 2);
        h *= 2;
      }

      const half = size.map((s) => s / 2), quarter = size.map((s) => s / 4), eighth = size.map((s) => s / 8);
      this.gHalf = makeGrid(half);
      this.gQuarter = makeGrid(quarter);
      this.gEighth = makeGrid(eighth);
      this.lightVol = G.target(this.gHalf.w, this.gHalf.h, ['rgba16f']);
      this.lightRaw = G.target(this.gHalf.w, this.gHalf.h, ['rgba16f']);
      this.emis = G.target(this.gQuarter.w, this.gQuarter.h, ['rgba16f']);
      this.radiance = G.pingpong(this.gQuarter.w, this.gQuarter.h, ['rgba16f']);
      this.occ = G.target(this.gEighth.w, this.gEighth.h, ['rgba16f'], { filter: 'nearest' });
      this.lightData = G.target(32, 2, ['rgba32f'], { filter: 'nearest' });

      const P = (fs, name) => G.program(fs, { name: 'fluid/' + name });
      this.prog = {
        advVel: P(ADVECT_VEL, 'advectVel'),
        corVel: P(CORRECT_VEL, 'correctVel'),
        advScal: P(ADVECT_SCAL, 'advectScal'),
        advBack: P(ADVECT_BACK, 'advectBack'),
        corScal: P(CORRECT_SCAL, 'correctScal'),
        react: P(reactShader(opts.source), 'react+source'),
        curl: P(CURL, 'curl'),
        confine: P(CONFINE, 'confine'),
        forces: P(FORCES, 'forces'),
        div: P(DIVERGENCE, 'divergence'),
        jacobi: P(JACOBI, 'jacobi'),
        residual: P(RESIDUAL, 'residual'),
        restrict: P(RESTRICT, 'restrict'),
        prolong: P(PROLONG, 'prolong'),
        scale: P(SCALE, 'scale'),
        project: P(PROJECT, 'project'),
        initRest: P(INIT_REST, 'initRest'),
        emission: P(emissionShader(this.medium), 'emission'),
        spread: P(SPREAD, 'spread'),
        light: P(lightShader(this.medium), 'lightVolume'),
        lightBlur: P(LIGHT_BLUR, 'lightBlur'),
        occ: P(OCCUPANCY, 'occupancy'),
        lights: P(LIGHTS, 'lightList'),
      };
      this.noise = FX.bakeNoise(G);
      this.restW = [1, 0];
      this.reset();
    }

    domainUniforms() {
      return { uDomMin: this.min, uDomSize: this.domSize, uVoxel: this.voxel, uFxEdgeBottom: 1 - this.floor };
    }

    reset() {
      const G = this.G;
      const zero = [this.vel.read, this.vel.write, this.velHat, this.velBar, this.scal.read, this.scal.write,
        this.scalBar, this.react, this.curlW, this.conf, this.lightVol, this.lightRaw, this.emis, this.radiance.read,
        this.radiance.write, this.occ, this.lightData];
      for (const t of zero) G.clear(t);
      for (const L of this.levels) for (const t of [L.p.read, L.p.write, L.rhs, L.res]) if (t) G.clear(t);
      for (const f of this.fwd) G.pass(this.prog.initRest, f, { ...gu(this.grid), ...this.domainUniforms() });
      this.restIdx = 0;
      this.restW = [1, 0];
      this._phase = [null, null];
      this.steps = 0;
      this.preparedStep = -1;
    }

    get rest0() { return this.fwd[this.restIdx].colors[1]; }
    get rest1() { return this.fwd[this.restIdx].colors[2]; }
    get scalTex() { return this.scal.read.tex; }
    get velTex() { return this.vel.read.tex; }

    step(t, dt, uniforms = {}) {
      const G = this.G, P = this.params, g = this.grid;
      const base = { ...gu(g), ...this.domainUniforms(), uNoise: this.noise.noise, uCurl: this.noise.curl };
      const dtH = dt / this.voxel;

      G.pass(this.prog.advVel, this.velHat, { ...base, uVel: this.vel.read.tex, uSrc: this.vel.read.tex, uDtH: dtH });
      G.pass(this.prog.advVel, this.velBar, { ...base, uVel: this.vel.read.tex, uSrc: this.velHat.tex, uDtH: -dtH });
      G.pass(this.prog.corVel, this.vel.write, { ...base, uVel: this.vel.read.tex, uHat: this.velHat.tex, uBar: this.velBar.tex, uDtH: dtH });
      this.vel.swap();

      const period = P.restPeriod;
      const ph = [t / period, t / period + 0.5];
      const reset = [0, 0];
      for (let k = 0; k < 2; k++) {
        const cyc = Math.floor(ph[k]);
        if (this._phase[k] !== null && cyc !== this._phase[k]) reset[k] = 1;
        this._phase[k] = cyc;
      }
      const f0 = ph[0] - Math.floor(ph[0]);
      this.restW = [1 - Math.abs(2 * f0 - 1), Math.abs(2 * f0 - 1)];
      const fwd = this.fwd[1 - this.restIdx];
      G.pass(this.prog.advScal, fwd, {
        ...base, uVel: this.vel.read.tex, uScal: this.scal.read.tex, uRest0: this.rest0, uRest1: this.rest1, uDtH: dtH, uReset: reset,
      });
      this.restIdx = 1 - this.restIdx;
      G.pass(this.prog.advBack, this.scalBar, { ...base, uVel: this.vel.read.tex, uSrc: fwd.colors[0], uDtH: -dtH });
      G.pass(this.prog.corScal, this.scal.write, {
        ...base, uVel: this.vel.read.tex, uOrig: this.scal.read.tex, uHat: fwd.colors[0], uBar: this.scalBar.tex, uDtH: dtH,
      });
      this.scal.swap();

      G.pass(this.prog.react, this.react, {
        ...base, ...uniforms, uVel: this.vel.read.tex, uScal: this.scal.read.tex, uTime: t, uDt: dt,
        uBurn: [P.ignition, P.burnRate, P.heat, P.soot],
        uBurn2: [P.expansion, P.flameDecay, P.cooling, P.coolingLinear],
        uDiss: [P.smokeDissipation, P.fuelDissipation, P.tempRef], uInsulate: P.insulation,
      });
      G.pass(this.prog.scale, this.scal.write, { uSrc: this.react.colors[0], uScale: 1 });
      this.scal.swap();

      G.pass(this.prog.curl, this.curlW, { ...base, uVel: this.vel.read.tex });
      G.pass(this.prog.confine, this.conf, {
        ...base, uCurlW: this.curlW.tex, uScal: this.scal.read.tex, uTime: t, uVort: P.vorticity,
        uTurb: [P.turbulence, P.turbFreq, P.turbScroll],
      });
      G.pass(this.prog.forces, this.vel.write, {
        ...base, uVel: this.vel.read.tex, uConf: this.conf.tex, uScal: this.scal.read.tex, uForce: this.react.colors[1],
        uDt: dt, uBuoy: P.buoyancy, uWeight: P.weight, uDamp: P.damping,
        uWind: [...P.wind, P.windRate], uMaxSpeed: P.maxSpeed, uFloor: this.floor,
      });
      this.vel.swap();

      const L0 = this.levels[0];
      G.pass(this.prog.div, L0.rhs, { ...base, uVel: this.vel.read.tex, uForce: this.react.colors[1] });
      G.pass(this.prog.scale, L0.p.write, { uSrc: L0.p.read.tex, uScale: 0.9 });
      L0.p.swap();
      for (let i = 0; i < P.vcycles; i++) this._vcycle(0);
      G.pass(this.prog.project, this.vel.write, { ...base, uVel: this.vel.read.tex, uP: L0.p.read.tex, uFloor: this.floor });
      this.vel.swap();
      this.steps++;
    }

    _smooth(l, iters) {
      const G = this.G, L = this.levels[l];
      for (let i = 0; i < iters; i++) {
        G.pass(this.prog.jacobi, L.p.write, {
          ...gu(L.g), uP: L.p.read.tex, uRhs: L.rhs.tex, uH2: L.h * L.h, uFloor: this.floor, uOmega: this.params.omega,
        });
        L.p.swap();
      }
    }

    _vcycle(l) {
      const G = this.G, L = this.levels[l];
      if (l === this.levels.length - 1) {
        this._smooth(l, this.params.coarseIters);
        return;
      }
      this._smooth(l, this.params.smooth);
      G.pass(this.prog.residual, L.res, { ...gu(L.g), uP: L.p.read.tex, uRhs: L.rhs.tex, uH2: L.h * L.h, uFloor: this.floor });
      const C = this.levels[l + 1];
      G.pass(this.prog.restrict, C.rhs, { ...gu(C.g), uFine: L.res.tex, uNf: L.g.n, uTilef: L.g.tiles });
      G.clear(C.p.read);
      this._vcycle(l + 1);
      G.pass(this.prog.prolong, L.p.write, { ...gu(L.g), uP: L.p.read.tex, uCoarse: C.p.read.tex, uNc: C.g.n, uTilec: C.g.tiles, uFloor: this.floor });
      L.p.swap();
      this._smooth(l, this.params.smooth);
    }

    prepare(opts = {}) {
      const G = this.G;
      this.preparedStep = this.steps;
      const med = { ...FX.mediumDefaults, ...(opts.medium || {}) };
      const fine = { uNf: this.grid.n, uTilef: this.grid.tiles, uScal: this.scal.read.tex };
      const dom = this.domainUniforms();
      G.pass(this.prog.occ, this.occ, { ...gu(this.gEighth), ...fine });
      G.pass(this.prog.emission, this.emis, { ...gu(this.gQuarter), ...fine, ...dom, ...med });
      let src = this.emis.tex;
      for (const off of [1, 2, 3, 5]) {
        G.pass(this.prog.spread, this.radiance.write, { ...gu(this.gQuarter), uSrc: src, uOff: off });
        this.radiance.swap();
        src = this.radiance.read.tex;
      }
      const sun = FX.v3.norm(opts.sunDir || [0.4, 0.8, 0.3]);
      G.pass(this.prog.light, this.lightRaw, { ...gu(this.gHalf), ...fine, ...dom, ...med, uSunDir: sun });
      G.pass(this.prog.lightBlur, this.lightVol, { ...gu(this.gHalf), uSrc: this.lightRaw.tex });
      G.pass(this.prog.lights, this.lightData, { ...gu(this.gQuarter), ...dom, uEmis: this.emis.tex });
    }

    ensurePrepared(opts) {
      if (this.preparedStep !== this.steps) this.prepare(opts);
    }

    uniforms() {
      return {
        uN: this.grid.n, uTile: this.grid.tiles, ...this.domainUniforms(),
        uScal: this.scal.read.tex, uVel: this.vel.read.tex, uRest0: this.rest0, uRest1: this.rest1, uRestW: this.restW,
        uLightVol: this.lightVol.tex, uRadiance: this.radiance.read.tex, uOcc: this.occ.tex,
        uNHalf: this.gHalf.n, uTileHalf: this.gHalf.tiles,
        uNQuarter: this.gQuarter.n, uTileQuarter: this.gQuarter.tiles,
        uNOcc: this.gEighth.n, uTileOcc: this.gEighth.tiles,
        uLightData: this.lightData.tex, uNoise: this.noise.noise, uCurl: this.noise.curl,
      };
    }

    stats() {
      const G = this.G, g = this.grid;
      const s = G.readFloat(this.scal.read);
      const v = G.readFloat(this.vel.read);
      let maxT = 0, maxS = 0, maxF = 0, sumS = 0, maxV = 0, nan = 0;
      for (let i = 0; i < s.length; i += 4) {
        if (!Number.isFinite(s[i] + s[i + 1] + s[i + 2] + s[i + 3])) nan++;
        if (s[i] > maxT) maxT = s[i];
        if (s[i + 1] > maxF) maxF = s[i + 1];
        if (s[i + 2] > maxS) maxS = s[i + 2];
        sumS += s[i + 2];
        const sp = Math.hypot(v[i], v[i + 1], v[i + 2]);
        if (!Number.isFinite(sp)) nan++;
        else if (sp > maxV) maxV = sp;
      }
      return { maxTemp: +maxT.toFixed(3), maxFuel: +maxF.toFixed(3), maxSmoke: +maxS.toFixed(3), totalSmoke: +(sumS * this.voxel ** 3).toFixed(4), maxSpeed: +maxV.toFixed(3), nonFinite: nan, atlas: [g.w, g.h] };
    }
  }

  FX.Fluid = Fluid;
  FX.makeGrid = makeGrid;
})();
