(() => {
  'use strict';
  const FX = window.FX;
  const { mat4, v3 } = FX;

  const ortho = (r, near, far) => new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]);

  class SunShadow {
    constructor(G, opts = {}) {
      this.G = G;
      this.size = opts.size || 2048;
      this.depth = G.depthTex(this.size, this.size, { compare: true });
      this.target = G.depthFbo(this.depth);
      this.vp = mat4.identity();
      this.info = [1 / this.size, 0.01, 0.0005, 1];
      this.fit([0.4, 0.8, 0.3], [0, 0, 0], 6);
    }
    fit(dir, center, radius) {
      const d = v3.norm(dir), up = Math.abs(d[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
      const right = v3.norm(v3.cross(up, d)), top = v3.cross(d, right), texel = (2 * radius) / this.size;
      const snap = (x) => Math.round(x / texel) * texel;
      const c = v3.add(v3.add(v3.scale(right, snap(v3.dot(center, right))), v3.scale(top, snap(v3.dot(center, top)))), v3.scale(d, v3.dot(center, d)));
      const eye = v3.add(c, v3.scale(d, radius * 3));
      this.vp.set(mat4.mul(ortho(radius, 0.01, radius * 6), mat4.lookAt(eye, c, up)));
      this.info[0] = 1 / this.size;
      this.info[1] = texel;
      this.info[2] = 0.0006;
      this.info[3] = 1;
      this.dir = d;
    }
    begin() {
      const G = this.G, gl = G.gl;
      G.bind(this.target);
      G.setState({ depthTest: true, depthWrite: true });
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 3.0);
    }
    end() {
      const gl = this.G.gl;
      gl.disable(gl.POLYGON_OFFSET_FILL);
      this.G.setState({});
    }
    uniforms() {
      return { uShadowMap: this.depth, uShadowVP: this.vp, uShadowInfo: this.info, uFxStrata: FX.strata };
    }
  }
  FX.SunShadow = SunShadow;

  FX.sunDisc = (dir, deg = 0.3) => {
    const [, s, n] = FX.strata;
    if (!(n > 1) || !(deg > 0)) return dir;
    const [x, y] = FX.discSample(s, n, 13), k = (deg * Math.PI) / 180;
    const d = v3.norm(dir), right = v3.norm(v3.cross(Math.abs(d[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0], d)), up = v3.cross(d, right);
    return v3.norm(v3.add(d, v3.add(v3.scale(right, x * k), v3.scale(up, y * k))));
  };

  const FACES = [
    [[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]],
    [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]],
  ].map(([f, up]) => ({ f, up, r: v3.cross(f, up), u: v3.cross(v3.cross(f, up), f) }));
  const UP_FACE = 2;
  const vec3s = (k) => `vec3[6](${FACES.map((x) => `vec3(${x[k].map((c) => c.toFixed(1)).join(', ')})`).join(', ')})`;

  const frustumOf = (m) => {
    const row = (i) => [m[i], m[4 + i], m[8 + i], m[12 + i]];
    const r = [row(0), row(1), row(2), row(3)];
    const planes = [];
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
      const p = r[3].map((x, k) => x + s * r[i][k]), l = Math.hypot(p[0], p[1], p[2]) || 1;
      planes.push(p.map((x) => x / l));
    }
    const inv = mat4.invert(m), corners = [];
    for (let i = 0; i < 8; i++) {
      const n = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
      const c = [0, 1, 2, 3].map((k) => inv[k] * n[0] + inv[4 + k] * n[1] + inv[8 + k] * n[2] + inv[12 + k]);
      corners.push([c[0] / c[3], c[1] / c[3], c[2] / c[3]]);
    }
    return { planes, corners };
  };

  class LightShadow {
    constructor(G, { size = 768, slots = 2 } = {}) {
      this.G = G;
      this.size = size;
      this.slots = slots;
      this.atlas = G.depthTex(size * 3, size * 2 * slots, { compare: true });
      this.atlasFbo = G.depthFbo(this.atlas);
      this.faceTex = G.depthTex(size, size, { compare: true });
      this.faceFbo = G.depthFbo(this.faceTex);
      this.k = size / (size - 12);
      this.pos = new Float32Array(4 * 2);
      this.info = new Float32Array(4 * 2);
      this.shape = new Float32Array([size, this.k, 1 / (size * 3), 1 / (size * 2 * slots)]);
      this.drawn = new Array(slots).fill(null);
      this.frame = 0;
      this.proxy = { light: true, vp: mat4.identity(), dir: [0, 1, 0], size, depth: this.faceTex, target: this.faceFbo,
        info: [1 / size, 0.01, 0.0006, 1], begin() {}, end() {}, uniforms: () => ({}) };
    }

    render(s, eye, { near = 0.1, far = 60, soft = 2, up = false, view = null }, draw) {
      const G = this.G, gl = G.gl, size = this.size, cam = view && frustumOf(view);
      this.pos.set([eye[0], eye[1], eye[2]], s * 4);
      this.info.set([far / (far - near), (far * near) / (far - near), soft, far], s * 4);
      const proj = mat4.perspective(2 * Math.atan(this.k), 1, near, far);
      for (let i = 0; i < 6; i++) {
        const face = FACES[i];
        G.bind(this.faceFbo);
        G.setState({ depthTest: true, depthWrite: true });
        gl.clearDepth(1);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        if ((i !== UP_FACE || up) && (!cam || this._seen(cam, eye, face, far))) {
          this.proxy.vp.set(mat4.mul(proj, mat4.lookAt(eye, v3.add(eye, face.f), face.up)));
          this.proxy.dir = v3.scale(face.f, -1);
          Object.assign(this.proxy, { slot: s, face: i, eye });
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(1.5, 3.0);
          draw(this.proxy);
          gl.disable(gl.POLYGON_OFFSET_FILL);
          G.setState({});
        }
        const x = (i % 3) * size, y = (Math.floor(i / 3) + 2 * s) * size;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.faceFbo.fb);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.atlasFbo.fb);
        gl.blitFramebuffer(0, 0, size, size, x, y, x + size, y + size, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      }
      G.setState({});
    }

    _seen(cam, eye, face, far) {
      const k = this.k * far, pts = [eye];
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
        pts.push([0, 1, 2].map((c) => eye[c] + face.f[c] * far + (face.r[c] * a + face.u[c] * b) * k));
      for (const p of cam.planes) if (pts.every((q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] < 0)) return false;
      for (const side of [face.r, face.u]) for (const s of [1, -1]) {
        const n = [0, 1, 2].map((c) => face.f[c] * this.k + s * side[c]);
        if (cam.corners.every((q) => v3.dot(n, v3.sub(q, eye)) < 0)) return false;
      }
      return true;
    }

    uniforms() {
      return { uLSMap: this.atlas, uLSPos: this.pos, uLSInfo: this.info, uLSShape: this.shape, uFxStrata: FX.strata };
    }

    destroy() {
      for (const f of [this.atlasFbo, this.faceFbo]) { this.G.gl.deleteFramebuffer(f.fb); this.G.fbos.delete(f); }
      this.G.destroyTexture(this.atlas);
      this.G.destroyTexture(this.faceTex);
    }
  }
  FX.LightShadow = LightShadow;

  FX.glsl.lightshadow = `
#include <common>
#include <strata>
uniform sampler2DShadow uLSMap;
uniform vec4 uLSPos[2];
uniform vec4 uLSInfo[2];
uniform vec4 uLSShape;
const vec3 LS_F[6] = ${vec3s('f')};
const vec3 LS_R[6] = ${vec3s('r')};
const vec3 LS_U[6] = ${vec3s('u')};
bool _lsNone(){ return textureSize(uLSMap, 0).x < 8; }
bool _lsLookup(int s, vec3 d, out vec2 tile, out vec2 q, out float ref){
  vec3 a = abs(d);
  int f = a.x >= a.y && a.x >= a.z ? (d.x > 0.0 ? 0 : 1) : a.y >= a.z ? (d.y > 0.0 ? 2 : 3) : (d.z > 0.0 ? 4 : 5);
  float z = max(a.x, max(a.y, a.z)), size = uLSShape.x;
  if (z >= uLSInfo[s].w) return false;
  q = (vec2(dot(d, LS_R[f]), dot(d, LS_U[f])) / (z * uLSShape.y) * 0.5 + 0.5) * size;
  tile = vec2(float(f % 3), float(f / 3 + 2 * s)) * size;
  ref = uLSInfo[s].x - uLSInfo[s].y / max(z - 2.0 * z * uLSShape.y / size - 0.012, 0.01);
  return true;
}
float fxLightVis(int s, vec3 p){
  vec2 tile, q; float ref;
  if (_lsNone() || !_lsLookup(s, p - uLSPos[s].xyz, tile, q, ref)) return 1.0;
  return texture(uLSMap, vec3((tile + clamp(q, vec2(0.5), vec2(uLSShape.x - 0.5))) * uLSShape.zw, ref));
}
float fxLightShadow(int s, vec3 p, vec3 n){
  if (uLSPos[s].w < 0.5 || _lsNone()) return 1.0;
  vec3 d = p - uLSPos[s].xyz;
  float far = max(abs(d.x), max(abs(d.y), abs(d.z)));
  d += n * far * uLSShape.y * 3.0 / uLSShape.x;
  vec2 tile, q; float ref;
  if (!_lsLookup(s, d, tile, q, ref)) return 1.0;
  float rot = ign(gl_FragCoord.xy + 17.0) * TAU + 2.399963 * uFxStrata.y, sum = 0.0;
  for (int i = 0; i < 8; i++){
    float r = sqrt((float(i) + 0.5) / 8.0) * uLSInfo[s].z, th = float(i) * 2.399963 + rot;
    vec2 t = clamp(q + vec2(cos(th), sin(th)) * r, vec2(0.5), vec2(uLSShape.x - 0.5));
    sum += texture(uLSMap, vec3((tile + t) * uLSShape.zw, ref));
  }
  return sum * 0.125;
}
float fxPointVis(int i, vec3 p){
  int s = int(uLSPos[0].w + 0.5) == i + 1 ? 0 : int(uLSPos[1].w + 0.5) == i + 1 ? 1 : -1;
  return s < 0 ? 1.0 : fxLightVis(s, p);
}
float fxPointShadow(int i, vec3 p, vec3 n){
  if (int(uLSPos[0].w + 0.5) == i + 1) return fxLightShadow(0, p, n);
  if (int(uLSPos[1].w + 0.5) == i + 1) return fxLightShadow(1, p, n);
  return 1.0;
}
`;

  FX.glsl.shadowmap = `
#include <common>
#include <strata>
#ifndef FX_SHADOW_UNIFORMS
#define FX_SHADOW_UNIFORMS
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowVP;
uniform vec4 uShadowInfo;
#endif
float fxSunShadow(vec3 p, vec3 n, float soft){
  vec4 c = uShadowVP * vec4(p + n * uShadowInfo.y * 2.0, 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0))) || q.z > 1.0) return 1.0;
  float a = ign(gl_FragCoord.xy) * TAU + 2.399963 * uFxStrata.y, s = 0.0;
  for (int i = 0; i < 12; i++){
    float r = sqrt((float(i) + 0.5) / 12.0), th = float(i) * 2.399963 + a;
    s += texture(uShadowMap, vec3(q.xy + vec2(cos(th), sin(th)) * r * soft * uShadowInfo.x, q.z - uShadowInfo.z));
  }
  return mix(1.0, s / 12.0, uShadowInfo.w);
}
float fxSunShadow(vec3 p, vec3 n){ return fxSunShadow(p, n, 2.5); }
`;

  FX.glsl.shadowmapvs = `
#ifndef FX_SHADOW_UNIFORMS
#define FX_SHADOW_UNIFORMS
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowVP;
uniform vec4 uShadowInfo;
#endif
float fxSunShadowVS(vec3 p, vec3 n){
  if (uShadowInfo.w <= 0.0) return 1.0;
  vec4 c = uShadowVP * vec4(p + n * uShadowInfo.y * 2.0, 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.003))) || any(greaterThan(q.xy, vec2(0.997))) || q.z > 1.0) return 1.0;
  float e = 2.2 * uShadowInfo.x, z = q.z - uShadowInfo.z * 1.5;
  float s = textureLod(uShadowMap, vec3(q.xy + vec2(e, 0.45 * e), z), 0.0) + textureLod(uShadowMap, vec3(q.xy + vec2(-0.45 * e, e), z), 0.0)
          + textureLod(uShadowMap, vec3(q.xy + vec2(-e, -0.45 * e), z), 0.0) + textureLod(uShadowMap, vec3(q.xy + vec2(0.45 * e, -e), z), 0.0);
  return mix(1.0, s * 0.25, uShadowInfo.w);
}
`;
})();
