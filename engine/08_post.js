(() => {
  'use strict';
  const FX = window.FX;

  const TAA = `
#include <camera>
#include <common>
uniform sampler2D uCur, uHist, uSceneDepth;
uniform mat4 uPrevViewProj;
uniform float uKeep;
out vec4 o;
vec3 toYC(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromYC(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 tm(vec3 c){ return c / (1.0 + maxc(c)); }
vec3 itm(vec3 c){ return c / max(1.0 - maxc(c), 1e-4); }
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec3 cur = tm(texelFetch(uCur, px, 0).rgb);
  vec2 uv = gl_FragCoord.xy / uViewport;
  float z = texelFetch(uSceneDepth, px, 0).r;
  vec3 world = worldFromNdc(vec3(uv, min(z, 0.99999)) * 2.0 - 1.0);
  vec4 c = uPrevViewProj * vec4(world, 1.0);
  vec2 pv = c.xy / c.w * 0.5 + 0.5;
  if (c.w <= 0.0 || any(lessThan(pv, vec2(0.0))) || any(greaterThan(pv, vec2(1.0)))){ o = vec4(itm(cur), 1.0); return; }
  vec3 mn = vec3(1e9), mx = vec3(-1e9), m1 = vec3(0.0), m2 = vec3(0.0);
  ivec2 lim = textureSize(uCur, 0) - 1;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec3 s = toYC(tm(texelFetch(uCur, clamp(px + ivec2(x, y), ivec2(0), lim), 0).rgb));
    mn = min(mn, s); mx = max(mx, s); m1 += s; m2 += s * s;
  }
  m1 /= 9.0;
  vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, vec3(0.0)));
  vec3 h = toYC(tm(textureLod(uHist, pv, 0.0).rgb));
  h = clamp(h, max(mn, m1 - 1.2 * sd), min(mx, m1 + 1.2 * sd));
  o = vec4(itm(mix(cur, fromYC(h), uKeep)), 1.0);
}`;

  const COPY = `
uniform sampler2D uSrc;
uniform float uScale;
uniform vec2 uViewport;
out vec4 o;
void main(){ o = vec4(textureLod(uSrc, gl_FragCoord.xy / uViewport, 0.0).rgb * uScale, 1.0); }`;

  const DOWN = `
#include <common>
uniform sampler2D uSrc;
uniform vec2 uViewport;
uniform float uFirst, uThreshold;
out vec4 o;
vec3 S(vec2 uv){ return textureLod(uSrc, uv, 0.0).rgb; }
vec3 kw(vec3 c){ return c / (1.0 + luma(c)); }
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec2 t = 1.0 / vec2(textureSize(uSrc, 0));
  vec3 a = S(uv + t*vec2(-2, 2)), b = S(uv + t*vec2(0, 2)), c = S(uv + t*vec2(2, 2));
  vec3 d = S(uv + t*vec2(-2, 0)), e = S(uv), f = S(uv + t*vec2(2, 0));
  vec3 g = S(uv + t*vec2(-2,-2)), h = S(uv + t*vec2(0,-2)), i = S(uv + t*vec2(2,-2));
  vec3 j = S(uv + t*vec2(-1, 1)), k = S(uv + t*vec2(1, 1)), l = S(uv + t*vec2(-1,-1)), m = S(uv + t*vec2(1,-1));
  vec3 r;
  if (uFirst > 0.5){
    vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
    float w0 = 0.5 / (1.0 + luma(g0)), w1 = 0.125 / (1.0 + luma(g1)), w2 = 0.125 / (1.0 + luma(g2)), w3 = 0.125 / (1.0 + luma(g3)), w4 = 0.125 / (1.0 + luma(g4));
    r = (g0*w0 + g1*w1 + g2*w2 + g3*w3 + g4*w4) / (w0 + w1 + w2 + w3 + w4);
    if (uThreshold > 0.0){ float br = maxc(r); r *= max(br - uThreshold, 0.0) / max(br, 1e-4); }
  } else {
    r = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  }
  o = vec4(max(r, vec3(0.0)), 1.0);
}`;

  const UP = `
uniform sampler2D uSrc;
uniform vec2 uViewport;
uniform float uRadius, uWeight;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec2 t = uRadius / vec2(textureSize(uSrc, 0));
  vec3 r = textureLod(uSrc, uv, 0.0).rgb * 4.0;
  r += (textureLod(uSrc, uv + vec2(t.x, 0), 0.0).rgb + textureLod(uSrc, uv - vec2(t.x, 0), 0.0).rgb + textureLod(uSrc, uv + vec2(0, t.y), 0.0).rgb + textureLod(uSrc, uv - vec2(0, t.y), 0.0).rgb) * 2.0;
  r += textureLod(uSrc, uv + t, 0.0).rgb + textureLod(uSrc, uv - t, 0.0).rgb + textureLod(uSrc, uv + vec2(t.x, -t.y), 0.0).rgb + textureLod(uSrc, uv + vec2(-t.x, t.y), 0.0).rgb;
  o = vec4(r / 16.0 * uWeight, 1.0);
}`;

  const STREAK = `
#include <common>
uniform sampler2D uSrc;
uniform vec2 uViewport;
uniform float uStride, uThreshold;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float tx = uStride / float(textureSize(uSrc, 0).x);
  vec3 sum = vec3(0.0); float wt = 0.0;
  for (int i = -6; i <= 6; i++){
    float w = exp(-float(i * i) / 14.0);
    vec3 c = textureLod(uSrc, uv + vec2(float(i) * tx, 0.0), 0.0).rgb;
    if (uThreshold > 0.0){ float br = maxc(c); c *= max(br - uThreshold, 0.0) / max(br, 1e-4); }
    sum += c * w; wt += w;
  }
  o = vec4(sum / wt, 1.0);
}`;

  const FINAL = `
#include <common>
uniform sampler2D uHdr, uBloom, uStreak, uDistort;
uniform vec2 uViewport;
uniform vec4 uTone;
uniform vec3 uLift, uGain;
uniform vec4 uLens;
uniform vec4 uStreakCol;
uniform vec3 uFlash;
uniform float uFrame, uHasDistort;
out vec4 o;

vec3 aces(vec3 c){
  const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = I * (c / 0.6);
  vec3 a = c * (c + 0.0245786) - 0.000090537;
  vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
  c = clamp(O * (a / b), 0.0, 1.0);
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 film(vec3 c){
  const vec3 w = vec3(0.30, 0.55, 0.15);
  vec3 x = max(mix(c, vec3(dot(c, w)), 0.14), vec3(1e-7));
  vec3 p = pow(x, vec3(1.6)), y = p / (p + 0.26388);
  float hi = max(x.r, max(x.g, x.b)), lo = min(x.r, min(x.g, x.b)), top = max(y.r, max(y.g, y.b)), low = min(y.r, min(y.g, y.b));
  y = mix(y, low + (x - lo) / max(hi - lo, 1e-6) * (top - low), 0.35);
  y = clamp((y - 0.112 * dot(y, w)) / 0.888, 0.0, 1.0);
  return mix(12.92 * y, 1.055 * pow(max(y, vec3(1e-9)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, y));
}
vec3 agx(vec3 c){
  const mat3 In = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 Out = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312639708, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  c = In * max(c, vec3(1e-10));
  c = clamp(log2(c), -12.47393, 4.026069);
  c = (c + 12.47393) / 16.5;
  vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  c = pow(max(c, vec3(0.0)), vec3(1.2));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = l + 1.22 * (c - l);
  return clamp(Out * c, 0.0, 1.0);
}
void main(){
  vec2 at = gl_FragCoord.xy;
  if (uTone.y > 8.5) at.x = floor(at.x * 0.5) * 2.0 + 0.5;
  vec2 uv = at / uViewport;
  if (uHasDistort > 0.5) uv += textureLod(uDistort, uv, 0.0).rg;
  vec2 cd = uv - 0.5;
  vec2 ca = cd * dot(cd, cd) * uLens.z * 4.0;
  vec3 col = vec3(textureLod(uHdr, uv - ca, 0.0).r, textureLod(uHdr, uv, 0.0).g, textureLod(uHdr, uv + ca, 0.0).b);
  vec3 bloom = vec3(textureLod(uBloom, uv - ca, 0.0).r, textureLod(uBloom, uv, 0.0).g, textureLod(uBloom, uv + ca, 0.0).b);
  col += bloom * uLens.w;
  if (uStreakCol.a > 0.0) col += textureLod(uStreak, uv, 0.0).rgb * uStreakCol.rgb * uStreakCol.a;
  col += uFlash;
  col *= uTone.x;
  float asp = uViewport.x / uViewport.y;
  float r = length((at / uViewport - 0.5) * vec2(asp, 1.0)) / length(vec2(asp, 1.0) * 0.5);
  col *= 1.0 - uLens.x * smoothstep(0.35, 1.05, r);
  if (uTone.y > 8.5){
    vec3 v = floor(clamp((log2(max(col, vec3(1e-6))) + 14.0) / 24.0, 0.0, 1.0) * 65535.0 + 0.5), hi = floor(v / 256.0);
    o = vec4((mod(floor(gl_FragCoord.x), 2.0) < 0.5 ? hi : v - hi * 256.0) / 255.0, 1.0);
    return;
  }
  col = uTone.y < 0.5 ? agx(col) : uTone.y < 1.5 ? aces(col) : film(col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(l + (col - l) * uTone.z, 0.0);
  col = clamp((col - 0.5) * uTone.w + 0.5, 0.0, 1.0);
  col = clamp(col * uGain + uLift * (1.0 - col), 0.0, 1.0);
  float n = ign(gl_FragCoord.xy + 5.588238 * mod(uFrame, 64.0));
  float n2 = hash12(gl_FragCoord.xy + 17.0 * mod(uFrame, 97.0));
  col += (n2 - 0.5) * uLens.y * (1.0 - 0.6 * l) * (0.4 + 0.6 * smoothstep(0.0, 0.2, l));
  col += (n - 0.5) / 255.0;
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  const LOOK = {
    exposure: 1.0, tonemap: 'film', saturation: 1.0, contrast: 1.0, lift: [0, 0, 0], gain: [1, 1, 1],
    vignette: 0.32, aberration: 0.0022, bloom: 0.09, bloomRadius: 1.0, bloomThreshold: 0,
    streak: 0, streakTint: [0.45, 0.6, 1.0], streakThreshold: 1.0, flash: [0, 0, 0],
  };

  class Post {
    constructor(G) {
      this.G = G;
      this.w = 0;
      this.h = 0;
      this.p = {
        taa: G.program(TAA, { name: 'post/taa' }),
        copy: G.program(COPY, { name: 'post/copy' }),
        down: G.program(DOWN, { name: 'post/down' }),
        up: G.program(UP, { name: 'post/up' }),
        streak: G.program(STREAK, { name: 'post/streak' }),
        final: G.program(FINAL, { name: 'post/final' }),
      };
      this.frameCount = 0;
    }

    resize(w, h) {
      if (w === this.w && h === this.h) return;
      const G = this.G;
      this._free();
      this.w = w;
      this.h = h;
      const color = G.tex2D(w, h, { format: 'rgba16f' });
      this.depth = G.tex2D(w, h, { format: 'depth32f' });
      this.scene = G.fbo([color], this.depth);
      this.sceneColor = G.fbo([color]);
      this.distort = G.target(Math.ceil(w / 2), Math.ceil(h / 2), ['rg16f']);
      this.history = G.pingpong(w, h, ['rgba16f']);
      this.resolved = G.target(w, h, ['rgba16f']);
      this.accum = G.target(w, h, ['rgba16f']);
      this.down = [];
      this.up = [];
      let bw = w, bh = h;
      for (let i = 0; i < 7; i++) {
        bw = Math.max(1, Math.floor(bw / 2));
        bh = Math.max(1, Math.floor(bh / 2));
        this.down.push(G.target(bw, bh, ['rgba16f']));
        this.up.push(G.target(bw, bh, ['rgba16f']));
        if (Math.min(bw, bh) <= 8) break;
      }
      this.streakA = G.target(this.down[1].w, this.down[1].h, ['rgba16f']);
      this.streakB = G.target(this.down[1].w, this.down[1].h, ['rgba16f']);
      this.hasHistory = false;
    }

    _free() {
      if (!this.scene) return;
      const G = this.G;
      for (const f of [this.sceneColor, this.scene]) {
        G.gl.deleteFramebuffer(f.fb);
        G.fbos.delete(f);
      }
      G.destroyTexture(this.scene.colors[0]);
      G.destroyTexture(this.depth);
      for (const t of [this.distort, this.history.read, this.history.write, this.resolved, this.accum, this.streakA, this.streakB, ...this.down, ...this.up]) G.destroyTarget(t);
      this.scene = null;
    }

    beginFrame() {
      this.G.clear(this.scene, [0, 0, 0, 1], 1.0);
      this.G.clear(this.distort, [0, 0, 0, 0]);
    }

    resolveTemporal(camera, keep) {
      const G = this.G;
      G.pass(this.p.taa, this.history.write, {
        ...camera.uniforms(this.w, this.h), uCur: this.scene.colors[0], uHist: this.history.read.tex, uSceneDepth: this.depth,
        uPrevViewProj: camera.prevViewProj || camera.viewProj, uKeep: this.hasHistory ? keep : 0,
      });
      this.history.swap();
      this.hasHistory = true;
      G.pass(this.p.copy, this.resolved, { uSrc: this.history.read.tex, uScale: 1, uViewport: [this.w, this.h] });
      return this.resolved;
    }

    accumulate(src, weight, first) {
      const G = this.G;
      if (first) G.clear(this.accum);
      G.pass(this.p.copy, this.accum, { uSrc: src, uScale: weight, uViewport: [this.w, this.h] }, { blend: 'add' });
    }

    present(src, look = {}) {
      const G = this.G, p = this.p;
      const L = { ...LOOK, ...look, ...(FX.lookOverride || {}) };
      this.lastLook = L;
      let tex = src;
      for (let i = 0; i < this.down.length; i++) {
        const t = this.down[i];
        G.pass(p.down, t, { uSrc: tex, uViewport: [t.w, t.h], uFirst: i === 0 ? 1 : 0, uThreshold: L.bloomThreshold });
        tex = t.tex;
      }
      const n = this.down.length;
      let low = this.down[n - 1].tex;
      for (let i = n - 2; i >= 0; i--) {
        const t = this.up[i];
        G.pass(p.copy, t, { uSrc: this.down[i].tex, uScale: 1, uViewport: [t.w, t.h] });
        G.pass(p.up, t, { uSrc: low, uViewport: [t.w, t.h], uRadius: L.bloomRadius, uWeight: 1 }, { blend: 'add' });
        low = t.tex;
      }
      const bloomStrength = L.bloom / Math.max(1, n * 0.6);

      let streakTex = null;
      if (L.streak > 0) {
        const A = this.streakA, B = this.streakB;
        G.pass(p.streak, A, { uSrc: this.down[1].tex, uViewport: [A.w, A.h], uStride: 1.5, uThreshold: L.streakThreshold });
        G.pass(p.streak, B, { uSrc: A.tex, uViewport: [B.w, B.h], uStride: 7, uThreshold: 0 });
        G.pass(p.streak, A, { uSrc: B.tex, uViewport: [A.w, A.h], uStride: 24, uThreshold: 0 });
        streakTex = A.tex;
      }

      const gl = G.gl;
      const target = null;
      G.pass(p.final, target, {
        uHdr: src, uBloom: low, uStreak: streakTex, uDistort: this.distort.tex, uHasDistort: 1,
        uViewport: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        uTone: [L.exposure, { light: 9, agx: 0, aces: 1 }[L.tonemap] ?? 2, L.saturation, L.contrast],
        uLift: L.lift, uGain: L.gain,
        uLens: [L.vignette, 0, L.aberration, bloomStrength],
        uStreakCol: [...L.streakTint, L.streak],
        uFlash: L.flash,
        uFrame: this.frameCount++,
      });
    }
  }

  FX.Post = Post;
  FX.lookDefaults = LOOK;
})();
