(() => {
  'use strict';
  const FX = window.FX;

  FX.glsl.terrainnoise = `
#include <noise>
vec3 tnoised(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0), du = 30.0*f*f*(f*(f-2.0)+1.0);
  ivec2 c = ivec2(i);
  float a = hashI3(ivec3(c, 5)).x, b = hashI3(ivec3(c + ivec2(1,0), 5)).x, d = hashI3(ivec3(c + ivec2(0,1), 5)).x, e = hashI3(ivec3(c + ivec2(1,1), 5)).x;
  float k1 = b - a, k2 = d - a, k4 = a - b - d + e;
  return vec3(2.0 * (a + k1*u.x + k2*u.y + k4*u.x*u.y) - 1.0, 2.0 * du * (vec2(k1, k2) + k4 * u.yx));
}
float tfbm(vec2 p, int oct){ float a = 0.5, s = 0.0; mat2 m = mat2(1.6,1.2,-1.2,1.6); for (int i = 0; i < oct; i++){ s += a * tnoised(p).x; p = m * p + 3.7; a *= 0.5; } return s; }
float terode(vec2 p, int oct){
  float s = 0.0, a = 0.5; vec2 d = vec2(0.0); mat2 m = mat2(1.6,1.2,-1.2,1.6);
  for (int i = 0; i < oct; i++){ vec3 n = tnoised(p); d += n.yz; s += a * n.x / (1.0 + dot(d, d) * 0.35); p = m * p; a *= 0.5; }
  return s;
}
float tridge(vec2 p, int oct){
  float s = 0.0, a = 0.5, w = 1.0; mat2 m = mat2(1.6,1.2,-1.2,1.6);
  for (int i = 0; i < oct; i++){ float n = 1.0 - abs(tnoised(p).x); n *= n * w; w = clamp(n * 2.0, 0.0, 1.0); s += a * n; p = m * p + 1.9; a *= 0.5; }
  return s;
}
vec3 tgullies(vec2 p, vec2 side){
  ivec2 ip = ivec2(floor(p)); vec2 f = fract(p);
  vec3 sum = vec3(0.0); float total = 0.0;
  for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++){
    vec3 h = hashI3(ivec3(ip + ivec2(i, j), 23));
    vec2 d = f - vec2(i, j) - (h.xy - 0.5) * 0.9;
    float w = exp(-dot(d, d) * 2.0), k = 6.2831853 * (0.62 + 0.76 * h.z), a = dot(d, side) * k;
    sum += vec3(cos(a), -sin(a) * k * side) * w;
    total += w;
  }
  return sum / total;
}
vec3 tcarve(vec2 p, vec3 hg, float L, float bite, int oct){
  vec2 bend = vec2(tnoised(p / L * 0.7 + 3.1).x, tnoised(p / L * 0.7 + 8.7).x) * 0.4;
  for (int i = 0; i < oct; i++){
    float s = length(hg.yz);
    vec2 up = hg.yz / max(s, 1e-4);
    vec3 c = tgullies(p / L + bend + float(i) * 7.3, vec2(-up.y, up.x));
    float k = sqrt(1.0 - saturate(c.x * 0.5 + 0.5) + 0.012), a = bite * L * smoothstep(0.05, 0.6, s);
    hg.x += (0.66 - k) * a;
    hg.yz += c.yz * (0.25 / k) * a / L;
    L *= 0.5; bend *= 1.3; bite *= 0.94;
  }
  return hg;
}
float tdunes(vec2 p, vec2 wind){
  vec2 w = normalize(wind), q = vec2(dot(p, w), dot(p, vec2(-w.y, w.x)));
  q.x += 1.6 * tnoised(q * vec2(0.23, 0.31)).x + 0.5 * tnoised(q * 0.9).x;
  float x = fract(q.x);
  float ridge = x < 0.72 ? smoothstep(0.0, 0.72, x) : 1.0 - smoothstep(0.72, 1.0, x);
  return ridge * (0.45 + 0.55 * saturate(0.6 + tnoised(q * vec2(0.6, 0.45)).x));
}
float tstage(vec2 p, float r0, float r1){ return smoothstep(r0, r1, length(p)); }
`;

  const HEIGHT_BAKE = (height) => `
#include <common>
#include <noise>
#include <terrainnoise>
${height}
uniform vec3 uMap;
uniform float uRes;
out vec4 o;
void main(){
  vec2 p = uMap.xy + gl_FragCoord.xy / uRes * uMap.z;
  o = vec4(fxHeight(p), 0.0, 0.0, 1.0);
}`;

  const LOOKUP = `
uniform sampler2D uTNear, uTFar;
uniform vec3 uTNearMap, uTFarMap;
float _texH(sampler2D s, vec3 m, vec2 xz){
  ivec2 size = textureSize(s, 0);
  vec2 t = (xz - m.xy) / m.z * vec2(size) - 0.5;
  ivec2 i = ivec2(floor(t)); vec2 f = t - vec2(i); ivec2 lim = size - 1;
  float a = texelFetch(s, clamp(i, ivec2(0), lim), 0).r, b = texelFetch(s, clamp(i + ivec2(1, 0), ivec2(0), lim), 0).r;
  float c = texelFetch(s, clamp(i + ivec2(0, 1), ivec2(0), lim), 0).r, d = texelFetch(s, clamp(i + ivec2(1, 1), ivec2(0), lim), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
vec2 fxTerrainH(vec2 xz){
  vec2 q = abs((xz - uTNearMap.xy) / uTNearMap.z - 0.5) * 2.0;
  float w = smoothstep(0.86, 0.97, max(q.x, q.y));
  float tn = uTNearMap.z / float(textureSize(uTNear, 0).x), tf = uTFarMap.z / float(textureSize(uTFar, 0).x);
  if (w <= 0.0) return vec2(_texH(uTNear, uTNearMap, xz), tn);
  if (w >= 1.0) return vec2(_texH(uTFar, uTFarMap, xz), tf);
  return vec2(mix(_texH(uTNear, uTNearMap, xz), _texH(uTFar, uTFarMap, xz), w), mix(tn, tf, w));
}
`;

  const VS = (hooks) => `
#include <common>
#include <noise>
#include <camera>
${LOOKUP}
${hooks}
uniform int uTGrid;
uniform vec4 uTShape;
out vec3 vPos;
void main(){
  vec2 u = vec2(gl_VertexID % uTGrid, gl_VertexID / uTGrid) / float(uTGrid - 1) * 2.0 - 1.0;
  vec2 xz = sign(u) * (uTShape.y * abs(u) + (uTShape.x - uTShape.y) * abs(u * u * u)) + uTShape.zw;
  float h = fxTerrainH(xz).x + fxDisplace(xz);
  vPos = vec3(xz.x, h, xz.y);
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;

  const DEFAULT_SPLAT = `
Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  Surface s = fxGround(LAYER_BASE, p, ng, uTScale.x, dpdx, dpdy);
#ifdef LAYER_PATCH
  float n = gfbm(vec3(p.xz * uTPatch.x, 11.0), 5) + 0.25 * gfbm(vec3(p.xz * uTPatch.x * 6.0, 3.0), 3);
  float k = smoothstep(-uTPatch.z, uTPatch.z, n + uTPatch.y);
  if (k > 0.001) s = fxBlend(s, fxGround(LAYER_PATCH, p, ng, uTScale.y, dpdx, dpdy), k);
#endif
#ifdef LAYER_CLIFF
  float flatness = smoothstep(uTCliff.x, uTCliff.y, ng.y + 0.09 * gfbm(p * 0.8, 3));
  if (flatness < 0.999){
    Surface c = fxTriplanar(LAYER_CLIFF, p, ng, uTScale.z, dpdx, dpdy);
    fxFracture(c, p, ng, vec4(2.4, 0.9, 0.17, 0.045), 0.5, 1.0 - flatness, uWSunDir, dpdx, dpdy);
    s = fxBlend(c, s, flatness);
  }
#endif
#ifdef LAYER_PEAK
  float high = smoothstep(uTPeak.x, uTPeak.x + uTPeak.y, p.y + uTPeak.y * 1.4 * gfbm(vec3(p.xz * 0.06, 2.0), 4)) * smoothstep(0.45, 0.82, ng.y);
  if (high > 0.001) s = fxBlend(s, fxGround(LAYER_PEAK, p, ng, uTScale.w, dpdx, dpdy), high);
#endif
  return s;
}
`;

  const FS = (splat, hooks) => `
#include <worldlight>
${LOOKUP}
uniform vec4 uTScale, uTPatch;
uniform vec2 uTCliff, uTPeak;
uniform vec3 uTFlood, uTTint;
uniform float uTMacro, uTWet;
uniform vec2 uTDetail;
in vec3 vPos;
out vec4 o;
${splat}
${hooks}
void main(){
  vec2 h0 = fxTerrainH(vPos.xz);
  float e = max(h0.y, length(fwidth(vPos.xz)) * 0.7);
  float hl = fxTerrainH(vPos.xz - vec2(e, 0)).x + fxDisplace(vPos.xz - vec2(e, 0)), hr = fxTerrainH(vPos.xz + vec2(e, 0)).x + fxDisplace(vPos.xz + vec2(e, 0));
  float hd = fxTerrainH(vPos.xz - vec2(0, e)).x + fxDisplace(vPos.xz - vec2(0, e)), hu = fxTerrainH(vPos.xz + vec2(0, e)).x + fxDisplace(vPos.xz + vec2(0, e));
  vec3 ng = normalize(vec3(hl - hr, 2.0 * e, hd - hu));
  vec3 dpdx = dFdx(vPos), dpdy = dFdy(vPos);
  float flood = uTFlood.x + uTFlood.z * gfbm(vec3(vPos.xz * uTFlood.y, 9.0), 4);
  float sunSeen = fxSunShadow(vPos, ng);
  float direct = sunSeen * max(dot(uWSunDir, ng), 0.0) * luma(uWSunColor) / PI;
  fxGroundDetail(vPos, ng, dpdx, dpdy, uWSunDir, direct / max(direct + luma(uWAmbSky), 1e-5), flood, uTDetail);
  Surface s = fxSplat(vPos, ng, dpdx, dpdy);
  float m1 = gfbm(vec3(vPos.xz * 0.031, 7.0), 4), m2 = gfbm(vec3(vPos.xz * 0.19, 3.0), 3);
  s.albedo *= uTTint * max(1.0 + uTMacro * (m1 * 1.1 + m2 * 0.45), 0.35);
  float dist = length(vPos - uCamPos);
  float far = smoothstep(18.0, 110.0, dist);
  s.n = normalize(mix(s.n, ng, far * 0.6));
  s.rough = mix(s.rough, max(s.rough, 0.72), far);
  float water = fxWet(s, ng, uTWet, flood);
  vec3 emission = vec3(0.0);
  fxGroundMod(s, vPos, ng, emission);
  vec3 v = normalize(uCamPos - vPos);
  float sh = sunSeen * fxGroundShadow(vPos);
  vec3 col = fxWorldLight(s, vPos, v, sh) + emission;
  if (water > 0.001){
    vec3 r = reflect(-v, s.n); r.y = max(r.y, 0.01);
    float F = 0.02 + 0.98 * pow(1.0 - saturate(dot(s.n, v)), 5.0);
    col = mix(col, fxSky(r), water * F);
  }
  o = vec4(fxAtmos(col, uCamPos, vPos), 1.0);
}`;

  class Terrain {
    constructor(world, o) {
      const G = world.G, gl = G.gl, ctx = world.ctx;
      this.o = o;
      this.size = o.size || 400;
      this.inner = Math.min(o.inner || 40, this.size / 4);
      this.center = o.center || [0, 0];
      this.uniforms = o.uniforms || {};
      this.grid = o.grid || (ctx.capture && ctx.quality !== 'low' && ctx.quality !== 'medium' ? 1024 : ctx.pick({ low: 256, medium: 384, high: 512, ultra: 768 }));
      const height = o.height || 'float fxHeight(vec2 p){ return 0.0; }';
      const bake = G.program(HEIGHT_BAKE(height), { name: 'terrain/height' });
      const res = o.mapRes || (ctx.capture && ctx.quality !== 'low' && ctx.quality !== 'medium' ? 2048 : 1024);
      const make = (extent) => {
        const origin = [this.center[0] - extent / 2, this.center[1] - extent / 2];
        const tex = G.tex2D(res, res, { format: 'r32f', filter: 'nearest' });
        const fbo = G.fbo([tex]);
        for (let y = 0; y < res; y += 256) {
          G.pass(bake, fbo, { ...this.uniforms, uMap: [origin[0], origin[1], extent], uRes: res }, { viewport: [0, y, res, 256] });
          G.finish();
        }
        const px = new Float32Array(res * res * 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.fb);
        gl.readPixels(0, 0, res, res, gl.RGBA, gl.FLOAT, px);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        const data = new Float32Array(res * res);
        for (let i = 0; i < data.length; i++) data[i] = px[i * 4];
        return { tex, data, res, origin, extent, map: [origin[0], origin[1], extent] };
      };
      this.near = make(Math.min(this.inner * 5, this.size * 1.04));
      this.far = make(this.size * 1.04);

      const n = this.grid;
      const idx = new Uint32Array((n - 1) * (n - 1) * 6);
      let k = 0;
      for (let z = 0; z < n - 1; z++) {
        for (let x = 0; x < n - 1; x++) {
          const i = z * n + x;
          idx[k++] = i; idx[k++] = i + n; idx[k++] = i + 1;
          idx[k++] = i + 1; idx[k++] = i + n; idx[k++] = i + n + 1;
        }
      }
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      this.count = idx.length;

      const layers = { base: 'rock', ...(o.layers || {}) };
      const defines = Object.entries(layers).filter(([, v]) => v).map(([role, name]) => `#define LAYER_${role.toUpperCase()} MAT_${name.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`).join('\n') + '\n';
      const mod = o.mod || '';
      const has = (fn) => new RegExp(`\\b${fn}\\s*\\(`).test(mod);
      const displace = (o.displace || 'float fxDisplace(vec2 p){ return 0.0; }') + '\n';
      const fsHooks = (has('fxGroundMod') ? '' : 'void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){}\n') +
        (has('fxGroundShadow') ? '' : 'float fxGroundShadow(vec3 p){ return 1.0; }\n') + mod;
      const vs = VS(displace);
      this.prog = G.program(world.defines + defines + FS(o.splat || DEFAULT_SPLAT, displace + fsHooks), { vs: world.defines + vs, name: 'terrain/draw' });
      this.depthProg = G.program('void main(){}', { vs: world.defines + vs, name: 'terrain/depth' });
      this.castShadow = o.castShadow !== false;
    }

    _uniforms() {
      const o = this.o;
      return {
        uTNear: this.near.tex, uTFar: this.far.tex, uTNearMap: this.near.map, uTFarMap: this.far.map,
        uTGrid: this.grid, uTShape: [this.size / 2, this.inner, this.center[0], this.center[1]],
        uTScale: [...(o.scale || []), 1, 1, 1, 1].slice(0, 4), uTPatch: [...(o.patch || [0.12, 0, 0.1]), 0].slice(0, 4),
        uTCliff: o.cliff || [0.62, 0.8], uTPeak: o.peak || [1e4, 4], uTMacro: o.macro ?? 0.35,
        uTWet: o.wet ?? 0, uTFlood: o.flood || [-1, 0.2, 0.1], uTTint: o.tint || [1, 1, 1],
        uTDetail: [o.parallax ?? 1, o.detail ?? 1],
        ...this.uniforms,
      };
    }

    heightAt(x, z) {
      const inside = (m) => Math.abs((x - m.origin[0]) / m.extent - 0.5) < 0.46 && Math.abs((z - m.origin[1]) / m.extent - 0.5) < 0.46;
      const m = inside(this.near) ? this.near : this.far;
      const tx = FX.clamp(((x - m.origin[0]) / m.extent) * m.res - 0.5, 0, m.res - 1.001), tz = FX.clamp(((z - m.origin[1]) / m.extent) * m.res - 0.5, 0, m.res - 1.001);
      const ix = Math.floor(tx), iz = Math.floor(tz), fx = tx - ix, fz = tz - iz, d = m.data, w = m.res;
      const a = d[iz * w + ix], b = d[iz * w + ix + 1], c = d[(iz + 1) * w + ix], e = d[(iz + 1) * w + ix + 1];
      return FX.lerp(FX.lerp(a, b, fx), FX.lerp(c, e, fx), fz);
    }

    drawShadow(world, f) {
      if (!this.castShadow) return;
      const G = world.G, gl = G.gl;
      G.use(this.depthProg, { ...this._uniforms(), uViewProj: world.shadow.vp, uTime: f.time });
      gl.bindVertexArray(this.vao);
      gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    }

    draw(world, f) {
      const G = world.G, gl = G.gl;
      G.bind(f.scene);
      G.setState({ depthTest: true, depthWrite: true, cull: true });
      G.use(this.prog, { ...f.camera.uniforms(f.width, f.height), ...world.uniforms(), ...this._uniforms(), uTime: f.time });
      gl.bindVertexArray(this.vao);
      gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      G.setState({});
    }
  }

  FX.worldItem('terrain', {
    order: 0,
    materials: (o) => Object.values({ base: 'rock', ...(o.layers || {}) }).filter(Boolean),
    create: (world, o) => new Terrain(world, o),
  });
  FX.Terrain = Terrain;
})();
