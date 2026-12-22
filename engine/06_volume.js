(() => {
  'use strict';
  const FX = window.FX;

  const MARCH = (medium, lookup) => `
#include <common>
#include <color>
#include <noisetex>
#include <scenedepth>
#include <sdf>
#include <domain>
#include <fxdetail>
#include <strata>
${medium}
${lookup || ''}
uniform ivec3 uN;          uniform ivec2 uTile;
uniform ivec3 uNHalf;      uniform ivec2 uTileHalf;
uniform ivec3 uNQuarter;   uniform ivec2 uTileQuarter;
uniform ivec3 uNOcc;       uniform ivec2 uTileOcc;
uniform sampler2D uScal, uRest0, uRest1, uLightVol, uRadiance, uOcc;
uniform vec2 uRestW;
uniform float uVoxel;
uniform vec3 uSunDir, uSunColor, uSkyColor, uGroundColor;
uniform vec3 uPhase;
uniform vec4 uDet;
uniform float uErodeRef;
uniform float uStepVox;
uniform float uFrame;
uniform float uFireScatter;
uniform float uDensityCut;
uniform float uFxEdgeFade, uFxEdgeBottom;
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

void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  oColor = vec4(0.0, 0.0, 0.0, 1.0);
  oAux = vec4(1e4, 0.0, 0.0, 1.0);
  vec2 hit = boxHit(ro, rd, uDomMin, uDomMin + uDomSize);
  float tn = max(hit.x, 0.0), tf = min(hit.y, sceneDistance(uv));
  if (tf <= tn) return;

  float ds = uStepVox * uVoxel;
  float jit = fxStratum(gl_FragCoord.xy, uFrame);
  float t = tn + ds * jit;
  float mu = dot(rd, uSunDir);
  vec3 cellSize = uDomSize / vec3(uNOcc);
  vec3 invRd = 1.0 / (sign(rd) * max(abs(rd), vec3(1e-5)) + vec3(equal(rd, vec3(0.0))) * 1e-5);
  float ph0 = phaseFn(mu, 1.0), ph1 = phaseFn(mu, 0.55), ph2 = phaseFn(mu, 0.3);
  vec2 rw = uRestW / max(length(uRestW), 1e-4);
  vec3 col = vec3(0.0);
  float T = 1.0, wsum = 0.0, dsum = 0.0, heat = 0.0;

  for (int i = 0; i < 700; i++){
    if (t >= tf || T < 0.004) break;
    vec3 p = ro + rd * t;
    vec3 u = (p - uDomMin) / uDomSize;
    ivec3 oc = clamp(ivec3(u * vec3(uNOcc)), ivec3(0), uNOcc - 1);
    vec4 occ = texelFetch(uOcc, ivec2(oc.z % uTileOcc.x, oc.z / uTileOcc.x) * uNOcc.xy + oc.xy, 0);
    if (occ.z + occ.w + occ.y * 0.25 + max(occ.x - 0.2, 0.0) < max(uDensityCut, 0.001)){
      vec3 cellMin = uDomMin + vec3(oc) * cellSize;
      vec3 far = (cellMin + step(vec3(0.0), rd) * cellSize - ro) * invRd;
      float exit = min(far.x, min(far.y, far.z));
      t += ds * max(1.0, ceil((exit - t) / ds));
      continue;
    }

    vec3 r0 = atlas(uRest0, u, uN, uTile).xyz;
    vec3 r1 = atlas(uRest1, u, uN, uTile).xyz;
    vec3 cw = (textureLod(uCurl, r0 * uDet.x * 0.62, 0.0).xyz - 0.5) * rw.x + (textureLod(uCurl, r1 * uDet.x * 0.62 + 0.37, 0.0).xyz - 0.5) * rw.y;
    vec3 uw = u + cw * 2.0 * uDet.z / uDomSize;
${lookup ? '    vec4 ride; uw += fxLookup(p, ride) / uDomSize;\n' : ''}    vec4 s = atlas(uScal, uw, uN, uTile);
${lookup ? `    if (ride.w > 0.001){
      vec3 e = ride.w * uVoxel / uDomSize;
      s = s * 0.5 + 0.125 * (atlas(uScal, uw + e, uN, uTile) + atlas(uScal, uw + e * vec3(1.0, -1.0, -1.0), uN, uTile)
        + atlas(uScal, uw + e * vec3(-1.0, 1.0, -1.0), uN, uTile) + atlas(uScal, uw + e * vec3(-1.0, -1.0, 1.0), uN, uTile));
    }
` : ''}    if (s.z + s.w + max(s.x - 0.2, 0.0) < uDensityCut){ t += ds; continue; }

    vec4 n0 = textureLod(uNoise, r0 * uDet.x, 0.0), n1 = textureLod(uNoise, r1 * uDet.x + 0.5, 0.0);
    vec4 nz = saturate(vec4(0.5) + (n0 - 0.5) * rw.x + (n1 - 0.5) * rw.y);
    float billow = linstep(0.2, 0.85, nz.r);
    float fine = linstep(0.15, 0.8, nz.a);
${lookup ? '    billow = mix(billow, ride.x, ride.z); fine = mix(fine, ride.y, ride.z);\n' : ''}
    vec4 m0 = textureLod(uNoise, r0 * uDet.x * 0.43 + 0.21, 0.0), m1 = textureLod(uNoise, r1 * uDet.x * 0.43 + 0.71, 0.0);
    vec2 big = saturate(vec2(0.5) + (vec2(m0.b, m0.g) - 0.5) * rw.x + (vec2(m1.b, m1.g) - 0.5) * rw.y);
    fxDetail = vec4(billow, fine, linstep(0.34, 0.66, big.x), linstep(0.25, 0.75, big.y));
    float carve = uDet.y * uErodeRef * saturate(1.0 - (billow * 0.72 + fine * 0.28)) * 2.0;
    float dens = max(s.z - carve, 0.0) * (1.0 + carve * 0.8);
    float det = (billow * 0.65 + fine * 0.35) - 0.5;
    s.z = dens;
    s.x *= max(0.0, 1.0 + det * 2.0 * uDet.w);
    s.w *= max(0.0, 1.0 + det * 3.0 * uDet.w);

    float sig; vec3 alb, em;
    fxMedium(s, p, saturate(0.5 + det), sig, alb, em);
    float fade = fxDomainFade(u, uFxEdgeFade, uFxEdgeBottom, billow);
    sig *= fade; em *= fade;
    float emL = maxc(em);
    if (sig < 1e-3 && emL < 1e-3){ t += ds; continue; }

    vec3 lu = u;
    if (uFxStrata.z > 1.5) lu += (fract(vec3(0.8191725, 0.6710436, 0.5497005) * (uFxStrata.y + 0.5)) - 0.5) * 1.3 / vec3(uNHalf);
    vec4 L = atlas(uLightVol, lu, uNHalf, uTileHalf);
    float od = L.x * mix(1.35, 0.7, billow);
    float sun = ph0 * exp(-od) + 0.45 * ph1 * exp(-od * 0.3) + 0.2 * ph2 * exp(-od * 0.09);
    float sky = 0.2 + 0.8 * exp(-L.y * 0.45);
    float upness = saturate(u.y * 1.5);
    vec3 amb = uSkyColor * sky * mix(0.6, 1.0, upness) + uGroundColor * (1.0 - upness);
    vec3 fire = atlas(uRadiance, u, uNQuarter, uTileQuarter).rgb * uFireScatter;

    vec3 S = alb * sig * (uSunColor * sun + amb + fire) + em;
    float se = max(sig, 1e-4);
    float tr = exp(-se * ds);
    col += T * (S - S * tr) / se;
    float w = T * (1.0 - tr) + T * emL * ds * 0.05;
    wsum += w; dsum += w * t;
    heat += max(s.x - 0.35, 0.0) * ds * T * fade;
    T *= tr;
    t += ds;
  }
  oColor = vec4(col, T);
  oAux = vec4(wsum > 1e-5 ? dsum / wsum : min(tf, tn + 0.5 * (tf - tn)), heat, 0.0, 1.0);
}`;

  const TEMPORAL = `
#include <camera>
uniform sampler2D uCur, uAux, uHist;
uniform mat4 uPrevViewProj;
uniform float uKeep;
out vec4 o;
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 cur = texelFetch(uCur, px, 0);
  float d = texelFetch(uAux, px, 0).r;
  vec3 p = uCamPos + rayDir(gl_FragCoord.xy) * min(d, 200.0);
  vec4 c = uPrevViewProj * vec4(p, 1.0);
  vec2 uv = c.xy / c.w * 0.5 + 0.5;
  if (c.w <= 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))){ o = cur; return; }
  vec4 mn = cur, mx = cur, m1 = vec4(0.0), m2 = vec4(0.0);
  ivec2 lim = textureSize(uCur, 0) - 1;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec4 s = texelFetch(uCur, clamp(px + ivec2(x, y), ivec2(0), lim), 0);
    mn = min(mn, s); mx = max(mx, s); m1 += s; m2 += s * s;
  }
  m1 /= 9.0;
  vec4 sd = sqrt(max(m2 / 9.0 - m1 * m1, vec4(0.0)));
  vec4 hist = clamp(textureLod(uHist, uv, 0.0), max(mn, m1 - 1.25 * sd), min(mx, m1 + 1.25 * sd));
  o = mix(cur, hist, uKeep);
}`;

  const UPSAMPLE = `
#include <scenedepth>
uniform sampler2D uVol;
uniform vec2 uLowRes;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float d0 = sceneDistance(uv);
  vec2 lp = uv * uLowRes - 0.5;
  vec2 b = floor(lp), f = lp - b;
  vec4 sum = vec4(0.0); float wt = 0.0;
  for (int k = 0; k < 4; k++){
    vec2 off = vec2(k & 1, k >> 1);
    vec2 tc = clamp(b + off, vec2(0.0), uLowRes - 1.0);
    float d = sceneDistance((tc + 0.5) / uLowRes);
    float w = mix(1.0 - f.x, f.x, off.x) * mix(1.0 - f.y, f.y, off.y);
    w *= 1.0 / (1.0 + 60.0 * abs(d - d0) / max(min(d, d0), 0.1));
    w += 1e-6;
    sum += texelFetch(uVol, ivec2(tc), 0) * w; wt += w;
  }
  o = sum / wt;
}`;

  FX.glsl.flame = `
#include <common>
#include <noisetex>
vec2 fxFlame(vec3 p, float heat, float t, float size, float rise){
  if (heat < 0.04) return vec2(0.0);
  vec3 lean = textureLod(uCurl, vec3(p.x, p.y * 0.45 - t * rise * 0.42, p.z) / (size * 26.0) + 0.31, 0.0).xyz - 0.5;
  vec3 q = vec3(p.x, 0.0, p.z) + vec3(lean.x, 0.0, lean.z) * size * 4.2;
  vec3 a = vec3(q.x, (p.y - t * rise) * 0.24, q.z) / (size * 9.0);
  float n1 = textureLod(uNoise, a, 0.0).b - 0.5;
  float n2 = textureLod(uNoise, vec3(q.x, (p.y - t * rise * 1.25) * 0.27, q.z) / (size * 3.9) + 0.37, 0.0).b - 0.5;
  float f = heat * (1.0 + 3.9 * n1 + 1.5 * n2);
  float skin = exp(-sq((f - 0.5) / 0.115)), heart = smoothstep(0.5, 1.5, f);
  return vec2(0.8 * skin + 0.2 * heart + 0.7 * heart * heart, saturate(0.1 + 0.95 * heart + 1.0 * n2));
}
`;

  FX.glsl.strata = `
#include <common>
uniform vec3 uFxStrata;
float fxStratum(vec2 px, float seed){
  if (uFxStrata.z < 1.5) return ign(px + 5.588238 * seed);
  return fract(ign(px + 5.588238 * uFxStrata.x) + (uFxStrata.y + 0.5) / uFxStrata.z);
}
`;

  FX.glsl.volumeview = `
#include <strata>
#include <grid>
#include <domain>
#include <sdf>
uniform sampler2D uScal;
uniform float uNoiseFrame;
uniform float uFxEdgeFade, uFxEdgeBottom;
vec4 fxVolumeView(vec3 ro, vec3 rd, float tmax, int steps, vec3 ambient){
  vec2 h = boxHit(ro, rd, uDomMin, uDomMin + uDomSize);
  float t0 = max(h.x, 0.0), t1 = min(h.y, tmax);
  if (t1 <= t0) return vec4(0.0, 0.0, 0.0, 1.0);
  float ds = (t1 - t0) / float(steps), T = 1.0;
  vec3 col = vec3(0.0);
  float j = fxStratum(gl_FragCoord.xy, uNoiseFrame);
  for (int i = 0; i < 96; i++){
    if (i >= steps || T < 0.02) break;
    vec3 p = ro + rd * (t0 + (float(i) + j) * ds);
    vec4 s = gridSample(uScal, (p - uDomMin) / uDomSize * vec3(uN));
    float sig; vec3 alb, em; fxMedium(s, p, 0.5, sig, alb, em);
    float fade = fxDomainFade((p - uDomMin) / uDomSize, uFxEdgeFade, uFxEdgeBottom, 0.5);
    sig *= fade; em *= fade;
    float se = max(sig, 1e-4), tr = exp(-se * ds);
    col += T * (alb * sig * ambient + em) * (1.0 - tr) / se;
    T *= tr;
  }
  return vec4(col, T);
}
`;

  const DEFAULTS = {
    sunDir: [0.5, 0.65, 0.35], sunColor: [1.6, 1.5, 1.4], skyColor: [0.16, 0.2, 0.3], groundColor: [0.05, 0.04, 0.035],
    g1: 0.55, g2: -0.2, phaseBlend: 0.3,
    detailScale: 0.9, detail: 0.55, erodeRef: 0.45, warp: 0.035, tempDetail: 0.5,
    stepVoxels: 0.85, fireScatter: 1.0, densityCut: 0.008, resolution: 0.75, temporal: 0.82,
  };

  class VolumeRenderer {
    constructor(G, fluid, opts = {}) {
      this.G = G;
      this.fluid = fluid;
      this.params = { ...DEFAULTS, ...(opts.params || {}) };
      this.medium = { ...FX.mediumDefaults, ...(opts.medium || {}) };
      const med = opts.mediumGLSL || fluid.medium;
      this.march = G.program(MARCH(med, opts.lookup), { name: 'volume/march' });
      this.temporalProg = G.program(TEMPORAL, { name: 'volume/temporal' });
      this.upsample = G.program(UPSAMPLE, { name: 'volume/upsample' });
      this.w = 0;
      this.h = 0;
      this.frameIndex = 0;
      this.hasHistory = false;
    }

    _resize(w, h) {
      if (w === this.w && h === this.h) return;
      const G = this.G;
      for (const t of [this.cur, this.hist?.read, this.hist?.write]) G.destroyTarget(t);
      this.w = w;
      this.h = h;
      this.cur = G.target(w, h, ['rgba16f', 'rgba16f']);
      this.hist = G.pingpong(w, h, ['rgba16f']);
      this.hasHistory = false;
    }

    reset() {
      this.hasHistory = false;
      this.frameIndex = 0;
    }

    draw(frame) {
      const G = this.G, P = this.params, F = this.fluid;
      const scale = frame.capture ? Math.max(P.resolution, frame.volumeScale || 1) : P.resolution * (frame.volumeScale || 1);
      const w = Math.max(1, Math.round(frame.width * Math.min(scale, 1)));
      const h = Math.max(1, Math.round(frame.height * Math.min(scale, 1)));
      this._resize(w, h);
      const sun = FX.v3.norm(P.sunDir);
      F.ensurePrepared({ sunDir: sun, medium: this.medium });

      const cam = frame.camera;
      const u = {
        ...F.uniforms(), ...this.medium, ...cam.uniforms(w, h),
        uSceneDepth: frame.depth,
        uSunDir: sun, uSunColor: P.sunColor, uSkyColor: P.skyColor, uGroundColor: P.groundColor,
        uPhase: [P.g1, P.g2, P.phaseBlend],
        uDet: [P.detailScale, P.detail, P.warp, P.tempDetail],
        uErodeRef: P.erodeRef,
        uStepVox: P.stepVoxels * (frame.capture ? 0.65 : 1),
        uFrame: this.frameIndex % 64,
        uFxStrata: FX.strata,
        uFireScatter: P.fireScatter,
        uDensityCut: P.densityCut,
      };
      this.frameIndex++;
      G.pass(this.march, this.cur, u);

      let result = this.cur.colors[0];
      if (!frame.capture && P.temporal > 0) {
        G.pass(this.temporalProg, this.hist.write, {
          ...cam.uniforms(w, h), uCur: this.cur.colors[0], uAux: this.cur.colors[1], uHist: this.hist.read.tex,
          uPrevViewProj: cam.prevViewProj || cam.viewProj, uKeep: this.hasHistory ? P.temporal : 0,
        });
        this.hist.swap();
        this.hasHistory = true;
        result = this.hist.read.tex;
      }
      this.result = result;
      this.aux = this.cur.colors[1];
      G.pass(this.upsample, frame.hdr, {
        ...cam.uniforms(frame.width, frame.height), uSceneDepth: frame.depth, uVol: result, uLowRes: [w, h],
      }, { blend: 'volume' });
    }
  }

  FX.VolumeRenderer = VolumeRenderer;
  FX.volumeDefaults = DEFAULTS;
})();
