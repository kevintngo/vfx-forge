(() => {
  'use strict';
  const G = window.FX.glsl;

  G.common = `
#define PI 3.14159265359
#define TAU 6.28318530718
float saturate(float x){ return clamp(x, 0.0, 1.0); }
vec2 saturate(vec2 x){ return clamp(x, 0.0, 1.0); }
vec3 saturate(vec3 x){ return clamp(x, 0.0, 1.0); }
vec4 saturate(vec4 x){ return clamp(x, 0.0, 1.0); }
float remap(float x, float a, float b, float c, float d){ return c + (x - a) / (b - a) * (d - c); }
float linstep(float a, float b, float x){ return saturate((x - a) / (b - a)); }
float sq(float x){ return x * x; }
float maxc(vec3 v){ return max(v.x, max(v.y, v.z)); }
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
mat2 rot2(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
uvec3 pcg3(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
uvec4 pcg4(uvec4 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; return v; }
float u2f(uint u){ return float(u >> 8u) * (1.0 / 16777216.0); }
float hash11(float p){ return u2f(pcg(floatBitsToUint(p))); }
float hash12(vec2 p){ uvec3 h = pcg3(uvec3(floatBitsToUint(p), 7u)); return u2f(h.x); }
float hash13(vec3 p){ uvec3 h = pcg3(floatBitsToUint(p)); return u2f(h.x); }
vec2 hash22(vec2 p){ uvec3 h = pcg3(uvec3(floatBitsToUint(p), 11u)); return vec2(u2f(h.x), u2f(h.y)); }
vec3 hash33(vec3 p){ uvec3 h = pcg3(floatBitsToUint(p)); return vec3(u2f(h.x), u2f(h.y), u2f(h.z)); }
vec3 hashI3(ivec3 p){ uvec3 h = pcg3(uvec3(p)); return vec3(u2f(h.x), u2f(h.y), u2f(h.z)); }
vec4 hashI4(uvec4 p){ uvec4 h = pcg4(p); return vec4(u2f(h.x), u2f(h.y), u2f(h.z), u2f(h.w)); }

float ign(vec2 px){ return fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715)))); }
`;

  G.noise = `
#include <common>
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); vec3 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  ivec3 c = ivec3(i);
  float a = hashI3(c).x, b = hashI3(c+ivec3(1,0,0)).x, d = hashI3(c+ivec3(0,1,0)).x, e = hashI3(c+ivec3(1,1,0)).x;
  float f1 = hashI3(c+ivec3(0,0,1)).x, g = hashI3(c+ivec3(1,0,1)).x, h = hashI3(c+ivec3(0,1,1)).x, k = hashI3(c+ivec3(1,1,1)).x;
  return mix(mix(mix(a,b,u.x), mix(d,e,u.x), u.y), mix(mix(f1,g,u.x), mix(h,k,u.x), u.y), u.z);
}
float vnoise2(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  ivec2 c = ivec2(i);
  float a = hashI3(ivec3(c,3)).x, b = hashI3(ivec3(c+ivec2(1,0),3)).x, d = hashI3(ivec3(c+ivec2(0,1),3)).x, e = hashI3(ivec3(c+ivec2(1,1),3)).x;
  return mix(mix(a,b,u.x), mix(d,e,u.x), u.y);
}
vec3 _grad(ivec3 c){ return hashI3(c) * 2.0 - 1.0; }
float gnoise(vec3 p){
  ivec3 c = ivec3(floor(p)); vec3 f = fract(p); vec3 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  return 1.6 * mix(mix(mix(dot(_grad(c), f), dot(_grad(c+ivec3(1,0,0)), f-vec3(1,0,0)), u.x),
                 mix(dot(_grad(c+ivec3(0,1,0)), f-vec3(0,1,0)), dot(_grad(c+ivec3(1,1,0)), f-vec3(1,1,0)), u.x), u.y),
             mix(mix(dot(_grad(c+ivec3(0,0,1)), f-vec3(0,0,1)), dot(_grad(c+ivec3(1,0,1)), f-vec3(1,0,1)), u.x),
                 mix(dot(_grad(c+ivec3(0,1,1)), f-vec3(0,1,1)), dot(_grad(c+ivec3(1,1,1)), f-vec3(1,1,1)), u.x), u.y), u.z);
}
float fbm(vec3 p, int oct){ float a = 0.5, s = 0.0; for(int i=0;i<oct;i++){ s += a*vnoise(p); p = p*2.03 + vec3(1.7,9.2,3.1); a *= 0.5; } return s; }
float fbm2(vec2 p, int oct){ float a = 0.5, s = 0.0; mat2 m = mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<oct;i++){ s += a*vnoise2(p); p = m*p + 7.1; a *= 0.5; } return s; }
float gfbm(vec3 p, int oct){ float a = 0.5, s = 0.0; for(int i=0;i<oct;i++){ s += a*gnoise(p); p = p*2.02 + vec3(5.2,1.3,8.7); a *= 0.5; } return s; }
vec3 worley2(vec2 p){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float f1 = 8.0, f2 = 8.0, id = 0.0;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec3 h = hashI3(ivec3(i + ivec2(x,y), 17)); vec2 d = vec2(x,y) + h.xy - f; float r = dot(d,d);
    if(r < f1){ f2 = f1; f1 = r; id = h.z; } else if(r < f2) f2 = r;
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}
`;

  G.noisetex = `
uniform sampler3D uNoise;
uniform sampler3D uCurl;
vec4 noiseT(vec3 p){ return textureLod(uNoise, p, 0.0); }
vec3 curlT(vec3 p){ return textureLod(uCurl, p, 0.0).xyz * 2.0 - 1.0; }
`;

  G.fxdetail = `
vec4 fxDetail = vec4(0.5);
`;

  G.color = `
#include <common>
vec3 blackbodyColor(float K){
  vec3 lambda = vec3(610.0, 549.0, 468.0);
  vec3 x = vec3(1.4388e7) / (lambda * clamp(K, 600.0, 30000.0));
  vec3 x65 = vec3(1.4388e7) / (lambda * 6500.0);
  vec3 r = (exp(x65) - 1.0) / (exp(x) - 1.0);
  return r / max(r.r, max(r.g, r.b));
}
vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), saturate(p - 1.0), c.y); }
`;

  G.camera = `
uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec2 uViewport;
vec3 worldFromNdc(vec3 ndc){ vec4 w = uInvViewProj * vec4(ndc, 1.0); return w.xyz / w.w; }
vec3 rayDir(vec2 fragCoord){
  vec2 ndc = fragCoord / uViewport * 2.0 - 1.0;
  return normalize(worldFromNdc(vec3(ndc, 1.0)) - worldFromNdc(vec3(ndc, -1.0)));
}
float depthOf(vec3 p){ vec4 c = uViewProj * vec4(p, 1.0); return clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0); }
`;

  G.scenedepth = `
#include <camera>
uniform sampler2D uSceneDepth;
float sceneDistance(vec2 uv){
  float z = textureLod(uSceneDepth, uv, 0.0).r;
  if (z >= 0.999999) return 1e9;
  return length(worldFromNdc(vec3(uv, z) * 2.0 - 1.0) - uCamPos);
}
`;

  G.grid = `
uniform ivec3 uN;
uniform ivec2 uTile;
ivec3 cellCoord(){ ivec2 f = ivec2(gl_FragCoord.xy); ivec2 t = f / uN.xy; return ivec3(f - t * uN.xy, t.y * uTile.x + t.x); }
ivec2 atlasPx(ivec3 c){ return ivec2(c.z % uTile.x, c.z / uTile.x) * uN.xy + c.xy; }
vec4 cellFetch(sampler2D s, ivec3 c){ return texelFetch(s, atlasPx(clamp(c, ivec3(0), uN - 1)), 0); }
vec4 gridSample(sampler2D s, vec3 g){
  g = clamp(g, vec3(0.5), vec3(uN) - 0.5);
  float zc = g.z - 0.5; float zf = floor(zc); float fz = zc - zf;
  int z0 = int(zf); int z1 = min(z0 + 1, uN.z - 1);
  vec2 size = vec2(uN.xy * uTile);
  vec2 a = vec2(ivec2(z0 % uTile.x, z0 / uTile.x) * uN.xy) + g.xy;
  vec2 b = vec2(ivec2(z1 % uTile.x, z1 / uTile.x) * uN.xy) + g.xy;
  return mix(textureLod(s, a / size, 0.0), textureLod(s, b / size, 0.0), fz);
}
`;

  G.domain = `
uniform vec3 uDomMin;
uniform vec3 uDomSize;
vec3 worldToUnit(vec3 w){ return (w - uDomMin) / uDomSize; }
vec3 unitToWorld(vec3 u){ return uDomMin + u * uDomSize; }
float fxDomainFade(vec3 u, float width, float bottom, float n){
  if (width <= 0.0) return 1.0;
  float k = n * width * 0.7;
  vec3 lo = smoothstep(vec3(0.0), vec3(width), u - k), hi = smoothstep(vec3(0.0), vec3(width), 1.0 - u - k);
  return lo.x * hi.x * lo.z * hi.z * hi.y * mix(1.0, lo.y, bottom);
}
`;

  G.sdf = `
float sdSphere(vec3 p, float r){ return length(p) - r; }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdRoundBox(vec3 p, vec3 b, float r){ return sdBox(p, b - r) - r; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float sdCylinder(vec3 p, float r, float h){ vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float sdTorus(vec3 p, float R, float r){ return length(vec2(length(p.xz) - R, p.y)) - r; }
float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
vec2 sphereHit(vec3 ro, vec3 rd, vec3 c, float r){ vec3 oc = ro - c; float b = dot(oc, rd); float h = b*b - dot(oc, oc) + r*r; if(h < 0.0) return vec2(-1.0); h = sqrt(h); return vec2(-b - h, -b + h); }
vec2 boxHit(vec3 ro, vec3 rd, vec3 mn, vec3 mx){ vec3 ir = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6); vec3 t0 = (mn - ro) * ir, t1 = (mx - ro) * ir; vec3 a = min(t0, t1), b = max(t0, t1); return vec2(max(a.x, max(a.y, a.z)), min(b.x, min(b.y, b.z))); }
float planeHit(vec3 ro, vec3 rd, float y){ return abs(rd.y) < 1e-5 ? -1.0 : (y - ro.y) / rd.y; }
vec3 raySegment(vec3 ro, vec3 rd, vec3 a, vec3 b){
  vec3 ba = b - a, oa = ro - a; float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa);
  float D = baba - bard * bard; float h = D > 1e-7 ? clamp((baoa - rdoa * bard) / D, 0.0, 1.0) : 0.0;
  float t = max(0.0, dot(a + ba * h - ro, rd)); h = clamp(dot(ro + rd * t - a, ba) / max(baba, 1e-7), 0.0, 1.0);
  return vec3(length(ro + rd * t - a - ba * h), t, h);
}
`;

  G.pbr = `
#include <common>
float D_GGX(float NoH, float a){ float a2 = a*a; float d = NoH*NoH*(a2 - 1.0) + 1.0; return a2 / max(PI*d*d, 1e-7); }
float V_Smith(float NoV, float NoL, float a){ float a2 = a*a; float gv = NoL*sqrt(NoV*NoV*(1.0-a2)+a2); float gl = NoV*sqrt(NoL*NoL*(1.0-a2)+a2); return 0.5 / max(gv + gl, 1e-5); }
vec3 F_Schlick(float c, vec3 f0){ float m = saturate(1.0 - c); float m2 = m*m; return f0 + (1.0 - f0) * (m2*m2*m); }
vec3 shadeGGX(vec3 n, vec3 v, vec3 l, vec3 albedo, float rough, vec3 f0){
  float NoL = dot(n, l); if (NoL <= 0.0) return vec3(0.0);
  vec3 h = normalize(v + l); float NoV = max(dot(n, v), 1e-4), NoH = saturate(dot(n, h)), VoH = saturate(dot(v, h));
  float a = max(rough * rough, 0.002);
  vec3 F = F_Schlick(VoH, f0);
  vec3 spec = D_GGX(NoH, a) * V_Smith(NoV, NoL, a) * F;
  vec3 diff = albedo / PI * (1.0 - F);
  return (diff + spec) * NoL;
}
`;

  G.volumelights = `
#include <pbr>
uniform sampler2D uLightData;
uniform float uLightGain;
vec3 volumeLights(vec3 p, vec3 n, vec3 v, vec3 albedo, float rough, vec3 f0){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 32; i++){
    vec4 C = texelFetch(uLightData, ivec2(i, 1), 0);
    if (C.r + C.g + C.b < 1e-4) continue;
    vec4 P = texelFetch(uLightData, ivec2(i, 0), 0);
    vec3 L = P.xyz - p; float d2 = dot(L, L) + P.w * P.w;
    float wide = sqrt(saturate(rough * rough + P.w / (2.0 * sqrt(d2))));
    sum += shadeGGX(n, v, normalize(L), albedo, wide, f0) * C.rgb / d2;
  }
  return sum * uLightGain;
}
vec3 volumeIrradiance(vec3 p){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 32; i++){
    vec4 C = texelFetch(uLightData, ivec2(i, 1), 0);
    if (C.r + C.g + C.b < 1e-4) continue;
    vec4 P = texelFetch(uLightData, ivec2(i, 0), 0);
    vec3 L = P.xyz - p; sum += C.rgb / (dot(L, L) + P.w * P.w);
  }
  return sum * uLightGain;
}
`;
})();
