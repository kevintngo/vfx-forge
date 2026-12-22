(() => {
  'use strict';
  const FX = window.FX;

  FX.glsl.pnoise = `
#include <common>
ivec2 pwrap(ivec2 c, ivec2 f){ return (c + f * 512) % f; }
vec4 phash(ivec2 c, uint seed){ uvec4 h = pcg4(uvec4(uint(c.x), uint(c.y), seed, seed ^ 2654435769u)); return vec4(u2f(h.x), u2f(h.y), u2f(h.z), u2f(h.w)); }
float pvalue(vec2 uv, ivec2 f, uint seed){
  vec2 x = uv * vec2(f); ivec2 i = ivec2(floor(x)); vec2 t = fract(x); t = t * t * (3.0 - 2.0 * t);
  float a = phash(pwrap(i, f), seed).x, b = phash(pwrap(i + ivec2(1, 0), f), seed).x;
  float c = phash(pwrap(i + ivec2(0, 1), f), seed).x, d = phash(pwrap(i + ivec2(1, 1), f), seed).x;
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
float pvalue(vec2 uv, int f, uint seed){ return pvalue(uv, ivec2(f), seed); }
float pgrad(vec2 uv, ivec2 f, uint seed){
  vec2 x = uv * vec2(f); ivec2 i = ivec2(floor(x)); vec2 t = fract(x); vec2 u = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  float v[4];
  for (int k = 0; k < 4; k++){
    ivec2 o = ivec2(k & 1, k >> 1); float a = phash(pwrap(i + o, f), seed).x * TAU;
    v[k] = dot(vec2(cos(a), sin(a)), t - vec2(o));
  }
  return 1.41 * mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
}
float pgrad(vec2 uv, int f, uint seed){ return pgrad(uv, ivec2(f), seed); }
float pfbm(vec2 uv, ivec2 f, int oct, uint seed){ float s = 0.0, a = 0.5; for (int i = 0; i < oct; i++){ s += a * pgrad(uv, f, seed + uint(i) * 131u); f *= 2; a *= 0.5; } return s; }
float pfbm(vec2 uv, int f, int oct, uint seed){ return pfbm(uv, ivec2(f), oct, seed); }
float pridge(vec2 uv, ivec2 f, int oct, uint seed){ float s = 0.0, a = 0.5; for (int i = 0; i < oct; i++){ float n = 1.0 - abs(pgrad(uv, f, seed + uint(i) * 71u)); s += a * n * n; f *= 2; a *= 0.5; } return s; }
float pridge(vec2 uv, int f, int oct, uint seed){ return pridge(uv, ivec2(f), oct, seed); }
vec2 pwarp(vec2 uv, int f, float amp, uint seed){ return uv + amp * vec2(pfbm(uv, f, 4, seed), pfbm(uv, f, 4, seed + 997u)); }
vec4 pcell(vec2 uv, ivec2 f, uint seed, float jitter){
  vec2 x = uv * vec2(f); ivec2 i = ivec2(floor(x)); vec2 t = fract(x);
  float f1 = 8.0, f2 = 8.0, id = 0.0; vec2 mr = vec2(0.0); ivec2 mg = ivec2(0);
  for (int y = -1; y <= 1; y++) for (int xx = -1; xx <= 1; xx++){
    ivec2 g = ivec2(xx, y); vec4 h = phash(pwrap(i + g, f), seed);
    vec2 r = vec2(g) + 0.5 + (h.xy - 0.5) * jitter - t; float d = dot(r, r);
    if (d < f1){ f2 = f1; f1 = d; id = h.z; mr = r; mg = g; } else if (d < f2) f2 = d;
  }
  float border = 8.0;
  for (int y = -2; y <= 2; y++) for (int xx = -2; xx <= 2; xx++){
    ivec2 g = mg + ivec2(xx, y); vec4 h = phash(pwrap(i + g, f), seed);
    vec2 r = vec2(g) + 0.5 + (h.xy - 0.5) * jitter - t, d = r - mr;
    if (dot(d, d) > 1e-5) border = min(border, dot(0.5 * (mr + r), normalize(d)));
  }
  return vec4(sqrt(f1), sqrt(f2), id, border);
}
vec4 pcell(vec2 uv, int f, uint seed, float jitter){ return pcell(uv, ivec2(f), seed, jitter); }
`;

  FX.materialDefs = FX.materialDefs || {};
  FX.defineMaterial = (name, def) => { FX.materialDefs[name] = def; };

  const BAKE = (body) => `
#include <common>
#include <noise>
#include <pnoise>
${body}
uniform float uSize;
layout(location = 0) out vec4 oAH;
layout(location = 1) out vec4 oRA;
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 albedo = vec3(0.2); float rough = 0.8, height = 0.5, ao = 1.0;
  material(uv, albedo, rough, height, ao);
  oAH = vec4(clamp(albedo, 0.0, 1.0), clamp(height, 0.0, 1.0));
  oRA = vec4(clamp(rough, 0.02, 1.0), clamp(ao, 0.0, 1.0), 0.0, 0.0);
}`;

  const DERIVE = `
#include <common>
uniform sampler2D uAH, uRA;
uniform float uSize, uRelief;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oP;
int N;
float H(ivec2 p){ return texelFetch(uAH, (p + N) % N, 0).a; }
void main(){
  N = int(uSize);
  ivec2 p = ivec2(gl_FragCoord.xy);
  float h = H(p);
  float dx = (H(p + ivec2(1, -1)) + 2.0 * H(p + ivec2(1, 0)) + H(p + ivec2(1, 1))) - (H(p + ivec2(-1, -1)) + 2.0 * H(p + ivec2(-1, 0)) + H(p + ivec2(-1, 1)));
  float dy = (H(p + ivec2(-1, 1)) + 2.0 * H(p + ivec2(0, 1)) + H(p + ivec2(1, 1))) - (H(p + ivec2(-1, -1)) + 2.0 * H(p + ivec2(0, -1)) + H(p + ivec2(1, -1)));
  vec3 n = normalize(vec3(-dx * uSize / 8.0 * uRelief, -dy * uSize / 8.0 * uRelief, 1.0));
  float occ = 0.0;
  for (int k = 0; k < 8; k++){
    float a = (float(k) + 0.5) * 0.785398;
    vec2 d = vec2(cos(a), sin(a));
    float horizon = 0.0, r = 2.0 * uSize / 1024.0;
    for (int j = 0; j < 4; j++){
      float dh = H(p + ivec2(floor(d * r + 0.5))) - h;
      horizon = max(horizon, dh * uRelief * uSize / r);
      r *= 2.6;
    }
    occ += horizon / sqrt(1.0 + horizon * horizon);
  }
  vec4 ra = texelFetch(uRA, p, 0);
  oA = vec4(texelFetch(uAH, p, 0).rgb, h);
  oP = vec4(n.xy * 0.5 + 0.5, ra.x, clamp(1.0 - 0.85 * occ / 8.0, 0.0, 1.0) * ra.y);
}`;

  class Materials {
    constructor(G, names, opts = {}) {
      const gl = G.gl;
      const size = opts.size || 1024;
      if (!names.length || names.length > 16) throw new Error('materials: 1 to 16 names');
      this.names = names.slice();
      this.defines = names.map((n, i) => `#define MAT_${n.toUpperCase().replace(/[^A-Z0-9]/g, '_')} ${i}`).join('\n') + '\n';
      this.albedo = G.tex2DArray(size, size, names.length, { format: 'srgb8a8', anisotropy: 8 });
      this.param = G.tex2DArray(size, size, names.length, { format: 'rgba8', anisotropy: 8 });
      this.info = new Float32Array(64);
      const tmp = G.target(size, size, ['rgba16f', 'rgba16f'], { filter: 'nearest' });
      const derive = G.program(DERIVE, { name: 'material/derive' });
      const fb = gl.createFramebuffer();
      names.forEach((name, i) => {
        const def = FX.materialDefs[name];
        if (!def) throw new Error(`unknown material "${name}" (have: ${Object.keys(FX.materialDefs).join(', ')})`);
        const relief = def.relief ?? 0.03, tile = def.tile || 2;
        const loose = def.parallax ?? (!def.metal && relief * tile >= 0.045);
        const grain = def.grain ?? loose;
        this.info.set([tile, def.metal || 0, relief * tile, (loose ? 1 : 0) + (grain ? 2 : 0) + (def.stones ? 4 : 0)], i * 4);
        G.pass(G.program(BAKE(def.glsl), { name: 'material/' + name }), tmp, { uSize: size });
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.albedo.tex, 0, i);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, this.param.tex, 0, i);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.viewport(0, 0, size, size);
        G.setState({});
        G.use(derive, { uAH: tmp.colors[0], uRA: tmp.colors[1], uSize: size, uRelief: relief });
        gl.bindVertexArray(G.vao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        G.finish();
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      G.destroyTarget(tmp);
      G.generateMipmap(this.albedo);
      G.generateMipmap(this.param);
    }
    index(name) {
      return this.names.indexOf(name);
    }
    uniforms() {
      return { uMatA: this.albedo, uMatP: this.param, uMatInfo: this.info };
    }
  }
  FX.Materials = Materials;

  FX.glsl.surface = `
#include <common>
#include <noise>
#include <pbr>
#include <camera>
#include <strata>
uniform sampler2DArray uMatA;
uniform sampler2DArray uMatP;
uniform vec4 uMatInfo[16];
uniform sampler2D uSkyEnv;
uniform vec4 uSkyEnvInfo;
struct Surface { vec3 albedo; vec3 n; float height; float rough; float ao; float metal; };

Surface fxTexel(int m, vec2 uv, vec2 dx, vec2 dy){
  vec4 a = textureGrad(uMatA, vec3(uv, float(m)), dx, dy), p = textureGrad(uMatP, vec3(uv, float(m)), dx, dy);
  vec2 nxy = p.xy * 2.0 - 1.0;
  float metal = uMatInfo[m].y * (1.0 - smoothstep(0.42, 0.62, p.z));
  return Surface(a.rgb, vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.0))), a.a, p.z, p.w, metal);
}
Surface fxLerp(Surface a, Surface b, float w){
  return Surface(mix(a.albedo, b.albedo, w), mix(a.n, b.n, w), mix(a.height, b.height, w), mix(a.rough, b.rough, w), mix(a.ao, b.ao, w), mix(a.metal, b.metal, w));
}
float fxHeightWeight(float ha, float hb, float w){
  float ma = ha + (1.0 - w), mb = hb + w, m = max(ma, mb) - 0.2;
  float a = max(ma - m, 0.0) * step(0.001, 1.0 - w), b = max(mb - m, 0.0) * step(0.001, w);
  return b / max(a + b, 1e-5);
}
Surface fxBlend(Surface a, Surface b, float w){
  Surface r = fxLerp(a, b, fxHeightWeight(a.height, b.height, saturate(w)));
  r.n = normalize(r.n);
  return r;
}
Surface fxTile(int m, vec2 uv, vec2 dx, vec2 dy){
  float k = vnoise2(uv * 0.63) * 7.0, i = floor(k), f = k - i;
  vec2 o0 = hashI3(ivec3(int(i), 7, 13)).xy, o1 = hashI3(ivec3(int(i) + 1, 7, 13)).xy;
  Surface a = fxTexel(m, uv + o0, dx, dy), b = fxTexel(m, uv + o1, dx, dy);
  Surface r = fxLerp(a, b, smoothstep(0.2, 0.8, f + (b.height - a.height) * 0.45));
  r.n = normalize(r.n);
  return r;
}
vec4 gFxGround = vec4(0.0);
float gFxShift = 0.0;
vec3 gFxEye = vec3(0.0, 1.0, 0.0), gFxSun = vec3(0.0, 1.0, 0.0);
vec2 gFxRise = vec2(1.0);
vec3 gFxWx = vec3(0.0), gFxWy = vec3(0.0);
float gFxFlood = 0.0;
bool gFxWalked = false;
void fxGroundDetail(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy, vec3 sun, float sunPart, float flood, vec2 amount){
  vec3 to = uCamPos - p;
  float dist = length(to);
  gFxEye = to / max(dist, 1e-4);
  gFxSun = sun; gFxWx = dpdx; gFxWy = dpdy; gFxFlood = flood;
  gFxRise = vec2(dot(gFxEye, ng), dot(sun, ng)) / max(ng.y, 0.5);
  float relief = amount.x * smoothstep(0.75, 0.86, ng.y) * (1.0 - smoothstep(12.0, 18.0, dist));
  float shade = saturate(sunPart) * smoothstep(0.02, 0.2, dot(sun, ng)) * step(0.02, sun.y);
  float level = smoothstep(0.75, 0.92, ng.y);
  gFxGround = vec4(relief, amount.y * level * (1.0 - smoothstep(6.0, 10.0, dist)), amount.y, shade);
  gFxShift = smoothstep(0.86, 0.95, ng.y) * smoothstep(0.1, 0.35, gFxRise.x);
}
float fxHeightAt(int m, vec2 uv, float lod){
  float k = vnoise2(uv * 0.63) * 7.0, i = floor(k), f = k - i;
  vec2 o0 = hashI3(ivec3(int(i), 7, 13)).xy, o1 = hashI3(ivec3(int(i) + 1, 7, 13)).xy;
  float a = textureLod(uMatA, vec3(uv + o0, float(m)), lod).a, b = textureLod(uMatA, vec3(uv + o1, float(m)), lod).a;
  return mix(a, b, smoothstep(0.2, 0.8, f + (b - a) * 0.45));
}
float fxRelief(int m, vec2 uv, float lod, float depth, float mean){
  return depth * (max(fxHeightAt(m, uv, lod), gFxFlood) - mean);
}
vec2 fxInFrame(vec2 d, vec2 lx, vec2 ly){
  vec2 wx = gFxWx.xz, wy = gFxWy.xz;
  float det = wx.x * wy.y - wy.x * wx.y;
  if (abs(det) < 1e-14) return d;
  vec2 a = vec2(wy.y * d.x - wy.x * d.y, wx.x * d.y - wx.y * d.x) / det;
  vec2 l = lx * a.x + ly * a.y;
  return l * (length(d) / max(length(l), 1e-9));
}
float fxParallax(int m, vec2 uv, float depth, float mean, float lod, float k, vec2 lx, vec2 ly){
  float top = depth * (1.0 - mean), bottom = -depth * mean;
  vec2 slide = fxInFrame(gFxEye.xz, lx, ly) * k / max(gFxRise.x, 0.28);
  int steps = int(mix(18.0, 8.0, smoothstep(0.15, 0.75, gFxRise.x)));
  float stride = (top - bottom) / float(steps);
  float jit = uFxStrata.z > 1.5 ? (uFxStrata.y + 0.5) / uFxStrata.z : 1.0;
  float y0 = top, d0 = top - fxRelief(m, uv + slide * top, lod, depth, mean), y1 = top, d1 = d0;
  for (int i = 0; i <= steps; i++){
    y1 = max(top - stride * (float(i) + jit), bottom);
    d1 = y1 - fxRelief(m, uv + slide * y1, lod, depth, mean);
    if (d1 <= 0.0) break;
    y0 = y1; d0 = d1;
  }
  for (int i = 0; i < 3; i++){
    float y = mix(y0, y1, d0 / max(d0 - d1, 1e-7)), d = y - fxRelief(m, uv + slide * y, lod, depth, mean);
    if (d > 0.0){ y0 = y; d0 = d; } else { y1 = y; d1 = d; }
  }
  return mix(y0, y1, d0 / max(d0 - d1, 1e-7));
}
float fxReliefShade(int m, vec2 uv, float depth, float mean, float lod, float k, vec2 lx, vec2 ly){
  float y = fxRelief(m, uv, lod, depth, mean), top = depth * (1.0 - mean);
  vec2 sun = fxInFrame(gFxSun.xz, lx, ly) * k;
  float sy = max(gFxRise.y, 0.06), reach = min((top - y) / sy, 0.6), occ = 0.0;
  for (int i = 1; i <= 8; i++){
    float t = float(i) / 8.0, r = reach * t * t + 0.003;
    float over = fxRelief(m, uv + sun * r, lod, depth, mean) - (y + sy * r);
    occ = max(occ, over / (0.05 * r + 0.002));
    if (occ >= 1.0) break;
  }
  return saturate(occ);
}
void fxGroundGrain(inout Surface s, int m, vec2 uv, vec2 dx, vec2 dy){
  vec3 mean = max(textureLod(uMatA, vec3(0.5, 0.5, float(m)), 20.0).rgb, vec3(1e-3));
  if (gFxGround.z > 0.0){
    float size = float(textureSize(uMatA, 0).x);
    float lod = max(log2(size / 10.0), log2(size * max(length(dx), length(dy)) / 3.7));
    vec4 w = textureLod(uMatA, vec3(uv / 3.7 + vec2(0.61, 0.13), float(m)), lod);
    s.albedo *= mix(vec3(1.0), clamp(w.rgb / mean, 0.5, 1.8), 0.5 * gFxGround.z);
    s.height = mix(s.height, w.a, 0.2 * gFxGround.z);
  }
  if (gFxGround.y > 0.0){
    const mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
    vec2 gu = R * uv / 0.22 + vec2(0.37, 0.71), gx = R * dx / 0.22, gy = R * dy / 0.22;
    float blur = max(16.0 / float(textureSize(uMatA, 0).x), max(length(gx), length(gy)));
    Surface g = fxTile(m, gu, gx, gy), b = fxTile(m, gu, vec2(blur, 0.0), vec2(0.0, blur));
    float w = gFxGround.y;
    s.albedo *= mix(1.0, clamp(luma(g.albedo) / max(luma(b.albedo), 1e-3), 0.6, 1.5), 0.55 * w);
    s.n.xy += ((g.n.xy - b.n.xy) * R) * 0.55 * w;
    s.ao = min(s.ao * mix(1.0, clamp(g.ao / max(b.ao, 0.2), 0.6, 1.25), 0.5 * w), 1.0);
  }
  s.n = normalize(s.n);
}
Surface fxGround(int m, vec3 p, vec3 ng, float scale, vec3 dpdx, vec3 dpdy){
  float k = 1.0 / (uMatInfo[m].x * scale);
  vec2 uv = p.xz * k, dx = dpdx.xz * k, dy = dpdy.xz * k;
  int kind = int(uMatInfo[m].w + 0.5);
  float depth = min(uMatInfo[m].z * scale, 0.12) * gFxGround.x * float(kind & 1);
  float shaded = 0.0, lift = 0.0;
  if (depth > 0.006 && (!gFxWalked || kind >= 4)){
    float lod = max(log2(float(textureSize(uMatA, 0).x) * max(min(length(dx), length(dy)), 1e-9)) + 0.5, 0.0);
    float mean = textureLod(uMatA, vec3(0.5, 0.5, float(m)), 20.0).a;
    if (!gFxWalked && depth * gFxShift > 0.006){
      float y = fxParallax(m, uv, depth * gFxShift, mean, lod, k, dpdx.xz, dpdy.xz);
      uv += fxInFrame(gFxEye.xz, dpdx.xz, dpdy.xz) * k * y / max(gFxRise.x, 0.28);
    }
    if (gFxGround.w > 0.0) shaded = gFxGround.w * fxReliefShade(m, uv, depth, mean, lod, k, dpdx.xz, dpdy.xz);
    if (kind >= 4) lift = 0.26 * gFxGround.w * gFxGround.x * exp(-3.0 * max(gFxSun.y, 0.0));
    gFxWalked = true;
  }
  Surface s = fxTile(m, uv, dx, dy);
  if ((kind & 2) != 0 && (gFxGround.y > 0.0 || gFxGround.z > 0.0)) fxGroundGrain(s, m, uv, dx, dy);
  s.albedo *= (1.0 - 0.75 * shaded) * (1.0 + lift);
  s.n = normalize(vec3(s.n.x + ng.x, s.n.z * ng.y, s.n.y + ng.z));
  return s;
}
Surface fxTriplanar(int m, vec3 p, vec3 ng, float scale, vec3 dpdx, vec3 dpdy){
  float k = 1.0 / (uMatInfo[m].x * scale);
  vec3 w = pow(abs(ng), vec3(6.0)); w /= w.x + w.y + w.z;
  w = max(w - 0.02, 0.0); w /= w.x + w.y + w.z;
  Surface r = Surface(vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0, 0.0);
  if (w.x > 0.0){
    Surface s = fxTile(m, p.zy * k, dpdx.zy * k, dpdy.zy * k);
    r.albedo += s.albedo * w.x; r.height += s.height * w.x; r.rough += s.rough * w.x; r.ao += s.ao * w.x; r.metal += s.metal * w.x;
    r.n += vec3(s.n.z * ng.x, s.n.y + ng.y, s.n.x + ng.z) * w.x;
  }
  if (w.y > 0.0){
    Surface s = fxTile(m, p.xz * k, dpdx.xz * k, dpdy.xz * k);
    r.albedo += s.albedo * w.y; r.height += s.height * w.y; r.rough += s.rough * w.y; r.ao += s.ao * w.y; r.metal += s.metal * w.y;
    r.n += vec3(s.n.x + ng.x, s.n.z * ng.y, s.n.y + ng.z) * w.y;
  }
  if (w.z > 0.0){
    Surface s = fxTile(m, p.xy * k, dpdx.xy * k, dpdy.xy * k);
    r.albedo += s.albedo * w.z; r.height += s.height * w.z; r.rough += s.rough * w.z; r.ao += s.ao * w.z; r.metal += s.metal * w.z;
    r.n += vec3(s.n.x + ng.x, s.n.y + ng.y, s.n.z * ng.z) * w.z;
  }
  r.n = normalize(r.n);
  return r;
}
float gFxShade = 1.0;
vec3 fxCut(float x, int seed){
  float i = floor(x), c[4];
  for (int k = 0; k < 4; k++) c[k] = i + float(k - 1) + (hashI3(ivec3(int(i) + k - 1, seed, 71)).x - 0.5) * 0.7;
  int s = x < c[1] ? 0 : x < c[2] ? 1 : 2;
  float lo = x - c[s], hi = c[s + 1] - x, id = i + float(s - 1);
  return hi < lo ? vec3(id, hi, id + 1.0) : vec3(id, -lo, id - 1.0);
}
float fxBlockOut(float x, float y, float z, int seed){ return hashI3(ivec3(int(x) * 7 + seed, int(y), int(z) * 5 + 3)).y; }
struct FxCrag { vec3 g; float h; float ao; float open; float tone; };
float gFxJoint = 1.0;
void fxBlocks(inout FxCrag c, vec3 p, vec3 n, vec3 L, float out_, float round_, int seed, float px, vec3 sun, float amount){
  float seen = smoothstep(1.5, 5.0, min(L.x, L.y) / px) * amount;
  if (seen <= 0.0) return;
  vec3 q = p / L;
  q.y += 0.3 * sin(q.y * 1.7 + float(seed)) + 0.22 * sin(q.y * 0.61 + 2.0);
  vec3 y = fxCut(q.y, seed);
  vec3 a0 = hashI3(ivec3(int(y.x), seed, 5)) * 9.0, a1 = hashI3(ivec3(int(y.z), seed, 5)) * 9.0;
  int s0 = seed + 31 + int(y.x) * 17, s1 = seed + 31 + int(y.z) * 17;
  vec3 x = fxCut(q.x + a0.x, s0), z = fxCut(q.z + a0.z, s0 + 7);
  float e = fxBlockOut(x.x, y.x, z.x, seed);
  float xn = fxCut(q.x + a1.x, s1).x, zn = fxCut(q.z + a1.z, s1 + 7).x;
  vec3 e1 = vec3(fxBlockOut(x.z, y.x, z.x, seed), fxBlockOut(xn, y.z, zn, seed), fxBlockOut(x.x, y.x, z.z, seed));
  vec3 own = hashI3(ivec3(int(x.x) * 7 + seed + 5, int(y.x) * 3 + 1, int(z.x) * 5 + 9)) - 0.5;
  c.g += own * vec3(0.52, 0.7, 0.52) * seen;
  c.tone *= 1.0 + (own.x * 0.34 + (hashI3(ivec3(int(y.x), seed, 77)).x - 0.5) * 0.3) * seen;
  float worn = gnoise(p * 2.3 / L.x + float(seed) * 0.37), ajar = smoothstep(-0.1, 0.34, worn);
  round_ *= 0.55 + 2.6 * smoothstep(0.02, 0.36, gnoise(p * 3.9 / L.x + float(seed) * 0.61 + 7.0));
  vec3 dist = abs(vec3(x.y, y.y, z.y)) * L, dir = sign(vec3(x.y, y.y, z.y));
  float w = max(round_, 0.8 * px), rise = max(dot(sun, n), 0.06), lit = 1.0, corner = 1.0;
  for (int k = 0; k < 3; k++){
    float flat_ = 1.0 - n[k] * n[k];
    float d = dist[k], step_ = (e1[k] - e) * out_ * flat_, u = saturate(1.0 - d / w);
    c.g[k] += dir[k] * step_ * u / w * seen;
    c.h += 0.5 * (e1[k] - e) * u * u * seen;
    float up = max(step_, 0.0);
    corner *= 1.0 - 0.5 * saturate(up / 0.07) * exp(-d / (up * 0.9 + 0.6 * px + 0.004)) * seen;
    float run = up * max(sun[k] * dir[k], 0.0) / rise;
    lit *= 1.0 - smoothstep(-0.5, 0.5, (run - d) / (0.12 * run + px + 0.004)) * step(0.004, run) * seen;
    float gap = 0.002 + 0.034 * pow(hashI3(ivec3(int(k == 0 ? max(x.x, x.z) : x.x) + 7 * k + seed, int(k == 1 ? max(y.x, y.z) : y.x), int(k == 2 ? max(z.x, z.z) : z.x) + 19)).z, 4.0);
    gap = 0.0015 + (gap - 0.0015) * ajar;
    float dark = (1.0 - smoothstep(gap * 0.4, gap + 0.7 * px, d)) * min(1.0, 1.1 * gap / px) * flat_;
    c.open = max(c.open, dark * seen * gFxJoint);
  }
  c.h += (e - 0.5) * seen;
  c.ao *= corner * mix(1.0, 0.8 + 0.3 * e, seen);
  gFxShade *= lit;
}
void fxScoops(inout FxCrag c, vec3 p, float size, float amp, int seed, float px){
  float seen = smoothstep(2.0, 6.0, size / px);
  if (seen <= 0.0) return;
  vec3 q = p / size; ivec3 ip = ivec3(floor(q)); vec3 f = q - vec3(ip);
  float best = 1e9; vec3 bg = vec3(0.0);
  ivec3 lo = uFxStrata.z < 1.5 ? ivec3(step(0.5, f)) - 1 : ivec3(-1), hi = uFxStrata.z < 1.5 ? lo + 1 : ivec3(1);
  for (int z = lo.z; z <= hi.z; z++) for (int y = lo.y; y <= hi.y; y++) for (int x = lo.x; x <= hi.x; x++){
    ivec3 o = ivec3(x, y, z);
    vec3 h = hashI3(ip + o + seed), t = fract(h.zxy * 57.31 + h * 13.7) - 0.5, d = f - vec3(o) - 0.05 - 0.9 * h;
    float v = 0.9 * dot(d, d) + 1.1 * dot(t, d) + 0.3 * fract(h.x * 91.7);
    if (v < best){ best = v; bg = 1.8 * d + 1.1 * t; }
  }
  c.g += bg * amp * seen;
  c.h += (best - 0.22) * amp * 1.6 * seen;
}
void fxFracture(inout Surface s, vec3 p, vec3 ng, vec4 form, float soft, float amount, vec3 sun, vec3 dpdx, vec3 dpdy){
  float px = 0.75 * max(length(dpdx), length(dpdy));
  FxCrag c = FxCrag(vec3(0.0), 0.0, 1.0, 0.0, 1.0);
  float k = 1.0 / form.x;
  vec3 bend = vec3(gnoise(p * k * 0.55 + 3.1), gnoise(p * k * 0.4 + 17.3), gnoise(p * k * 0.55 + 41.7)) * form.xyx * vec3(0.5, 0.65, 0.5)
            + vec3(gnoise(p * k * 2.6 + 7.7), gnoise(p * k * 2.3 + 23.9), gnoise(p * k * 2.6 + 51.1)) * form.xyx * vec3(0.1, 0.16, 0.1);
  vec3 q = p + bend;
  gFxShade = 1.0;
  fxBlocks(c, q, ng, vec3(form.x, form.y, form.x * 0.8), form.z, form.w, 11, px, sun, 1.0);
  float shattered = smoothstep(-0.12, 0.22, gnoise(vec3(q.x * k * 0.45, q.y / form.y * 0.55, q.z * k * 0.45) + 9.0));
  if (shattered > 0.0) fxBlocks(c, q + 5.3, ng, vec3(form.x * 0.46, form.y * 0.33, form.x * 0.39), form.z * 0.34, form.w * 0.5, 211, px, sun, shattered);
  fxScoops(c, p + bend * 0.4, form.x * 0.21, mix(0.34, 0.16, soft), 401, px);
  fxScoops(c, p + bend * 0.2, form.x * 0.067, mix(0.3, 0.12, soft), 601, px);
  c.g -= ng * dot(c.g, ng);
  s.n = normalize(s.n - c.g * amount);
  float h = clamp(c.h, -0.9, 0.9);
  s.albedo *= mix(1.0, (1.0 + 0.24 * h) * (1.0 - 0.72 * c.open) * clamp(c.tone, 0.6, 1.45), amount);
  s.ao *= mix(1.0, c.ao * (1.0 - 0.6 * c.open), amount);
  s.height = saturate(s.height + 0.3 * h * amount);
  gFxShade = mix(1.0, gFxShade, amount);
}
void fxChips(inout Surface s, vec3 p, vec3 ng, float size, float amount, vec3 dpdx, vec3 dpdy){
  float px = 0.75 * max(length(dpdx), length(dpdy));
  FxCrag c = FxCrag(vec3(0.0), 0.0, 1.0, 0.0, 1.0);
  vec3 q = p + vec3(gnoise(p / size * 0.6 + 3.1), gnoise(p / size * 0.6 + 17.3), gnoise(p / size * 0.6 + 41.7)) * size * 0.35;
  fxScoops(c, q, size, 0.3, 431, px);
  fxScoops(c, q * 1.02 + 0.7, size * 0.31, 0.26, 631, px);
  c.g -= ng * dot(c.g, ng);
  s.n = normalize(s.n - c.g * amount);
  float h = clamp(c.h, -0.6, 0.6);
  s.albedo *= 1.0 + 0.3 * h * amount;
  s.height = saturate(s.height + 0.3 * h * amount);
}
void fxRayFootprint(vec3 rd, vec3 n, float t, out vec3 dpdx, out vec3 dpdy){
  vec3 rx = rayDir(gl_FragCoord.xy + vec2(1.0, 0.0)), ry = rayDir(gl_FragCoord.xy + vec2(0.0, 1.0));
  float d = dot(rd, n), a = dot(rx, n), b = dot(ry, n);
  d = d < 0.0 ? min(d, -0.08) : max(d, 0.08);
  a = d < 0.0 ? min(a, -0.08) : max(a, 0.08);
  b = d < 0.0 ? min(b, -0.08) : max(b, 0.08);
  dpdx = rx * (t * d / a) - rd * t;
  dpdy = ry * (t * d / b) - rd * t;
}
float fxWet(inout Surface s, vec3 ng, float wet, float flood){
  float porous = saturate((s.rough - 0.25) * 2.0);
  s.albedo *= mix(1.0, 0.5, wet * porous);
  s.rough = mix(s.rough, max(s.rough * 0.3, 0.07), wet);
  float water = flood > 0.001 ? smoothstep(flood + 0.035, flood - 0.015, s.height) : 0.0;
  s.rough = mix(s.rough, 0.02, water);
  s.n = normalize(mix(s.n, ng, water));
  s.albedo *= mix(1.0, 0.7, water);
  s.ao = mix(s.ao, 1.0, water);
  return water;
}
vec3 fxSunLight(Surface s, vec3 v, vec3 l, vec3 lightColor){
  vec3 f0 = mix(vec3(0.04), s.albedo, s.metal);
  return shadeGGX(s.n, v, l, s.albedo * (1.0 - s.metal), max(s.rough, 0.045), f0) * lightColor * mix(1.0, s.ao, 0.35);
}
vec3 fxAmbient(Surface s, vec3 v, vec3 skyColor, vec3 groundColor){
  vec3 f0 = mix(vec3(0.04), s.albedo, s.metal);
  float NoV = max(dot(s.n, v), 1e-3);
  vec3 F = f0 + (max(vec3(1.0 - s.rough), f0) - f0) * pow(1.0 - NoV, 5.0);
  vec3 irr = mix(groundColor, skyColor, s.n.y * 0.5 + 0.5);
  vec3 r = reflect(-v, s.n);
  vec3 env = mix(groundColor, skyColor, smoothstep(-0.25, 0.35, r.y));
  if (uSkyEnvInfo.x > 0.0){
    float open = uSkyEnvInfo.x * (1.0 - smoothstep(0.55, 1.1, length(skyColor - uSkyEnvInfo.yzw) / max(luma(uSkyEnvInfo.yzw), 1e-3)));
    open *= 1.0 - 0.6 * s.metal;
    open *= 1.0 - smoothstep(0.3, 0.72, s.rough);
    if (open > 0.0){
      vec2 uv = vec2(atan(r.x, r.z) / TAU + 0.5, asin(clamp(r.y, -1.0, 1.0)) / PI + 0.5);
      vec3 seen = textureLod(uSkyEnv, uv, s.rough * 6.0).rgb;
      seen /= 1.0 + max(luma(seen) / max(4.0 * luma(skyColor), 1e-3) - 1.0, 0.0) * 0.6;
      env = mix(env, mix(groundColor, seen, smoothstep(-0.22, 0.18, r.y)), open);
    }
  }
  return (s.albedo * (1.0 - s.metal) * irr * (1.0 - F) + env * F * (1.0 - 0.65 * s.rough)) * s.ao;
}
`;

  FX.defineMaterial('rock', {
    tile: 2.4, relief: 0.07,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = pwarp(uv, 4, 0.07, 11u);
  vec4 block = pcell(w, 4, 3u, 0.95), chip = pcell(pwarp(uv, 16, 0.02, 5u), 15, 7u, 0.9);
  float form = pfbm(uv, 3, 6, 31u), grain = pfbm(uv, 48, 4, 47u);
  float crack = smoothstep(0.05, 0.0, block.w) * smoothstep(0.3, 0.65, pvalue(uv, 9, 41u));
  float fine = smoothstep(0.07, 0.0, chip.w) * smoothstep(0.55, 0.8, pvalue(uv, 13, 43u));
  float facet = (block.z - 0.5) * 0.22 + (chip.z - 0.5) * 0.07;
  height = 0.55 + form * 0.45 + facet + grain * 0.07 - crack * 0.3 - fine * 0.1 + pridge(w, 8, 4, 19u) * 0.14 - 0.07;
  vec3 c = mix(vec3(0.13, 0.112, 0.095), vec3(0.3, 0.275, 0.24), smoothstep(-0.25, 0.35, form + facet));
  c = mix(c, vec3(0.2, 0.12, 0.07), smoothstep(0.08, 0.42, pfbm(uv, 5, 5, 61u)) * 0.65);
  vec4 sp = pcell(uv, 170, 71u, 1.0);
  c *= 0.82 + 0.36 * step(0.5, sp.z) * smoothstep(0.55, 0.2, sp.x) + 0.12 * grain;
  float lichen = smoothstep(0.2, 0.34, pfbm(uv, 7, 5, 83u) + 0.4 * pfbm(uv, 31, 3, 89u) - 0.05);
  c = mix(c, mix(vec3(0.3, 0.33, 0.2), vec3(0.42, 0.42, 0.36), pvalue(uv, 40, 97u)), lichen * 0.7);
  c *= 1.0 - 0.6 * crack - 0.3 * fine;
  albedo = c;
  rough = 0.84 - 0.1 * step(0.5, sp.z) + 0.08 * lichen;
  ao = 1.0 - 0.5 * crack - 0.2 * fine;
}`,
  });

  FX.defineMaterial('concrete', {
    tile: 2.0, relief: 0.018,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float broad = pfbm(uv, 3, 6, 5u), mid = pfbm(uv, 12, 5, 13u), grain = pfbm(uv, 96, 3, 19u);
  vec4 agg = pcell(uv, 44, 29u, 0.9);
  float stone = smoothstep(0.44, 0.3, agg.x) * step(0.6, agg.z);
  vec4 pore = pcell(uv, 80, 37u, 1.0);
  float hole = smoothstep(0.2, 0.08, pore.x) * step(0.84, pore.z);
  vec4 k = pcell(pwarp(uv, 7, 0.05, 41u), 3, 47u, 1.0);
  float crack = smoothstep(0.012, 0.0, k.w) * smoothstep(0.45, 0.6, pvalue(uv, 5, 53u));
  float stain = smoothstep(0.02, 0.45, pfbm(uv, 4, 6, 59u));
  float wear = smoothstep(0.1, 0.4, pfbm(uv, 6, 5, 67u));
  height = 0.62 + broad * 0.1 + mid * 0.07 + grain * 0.06 + stone * 0.05 * wear - hole * 0.35 - crack * 0.3;
  vec3 c = vec3(0.245, 0.236, 0.22) * (1.0 + 0.4 * broad + 0.2 * mid + 0.18 * grain);
  c = mix(c, mix(vec3(0.13, 0.12, 0.11), vec3(0.4, 0.36, 0.3), fract(agg.z * 7.0)), stone * (0.25 + 0.6 * wear));
  c = mix(c, c * vec3(0.62, 0.55, 0.45), stain);
  c *= 1.0 - 0.55 * hole - 0.5 * crack;
  albedo = c;
  rough = 0.8 - 0.16 * stain + 0.12 * grain - 0.1 * stone;
  ao = 1.0 - 0.6 * hole - 0.4 * crack;
}`,
  });
})();
