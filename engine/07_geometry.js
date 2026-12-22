(() => {
  'use strict';
  const FX = window.FX;

  const FLUID_LIB = `
uniform ivec3 uN; uniform ivec2 uTile;
uniform vec3 uDomMin, uDomSize;
uniform sampler2D uFluidVel, uFluidScal;
uniform float uHasFluid;
vec4 _atlasF(sampler2D s, vec3 g){
  g = clamp(g, vec3(0.5), vec3(uN) - 0.5);
  float zc = g.z - 0.5, zf = floor(zc), fz = zc - zf;
  int z0 = int(zf), z1 = min(z0 + 1, uN.z - 1);
  vec2 size = vec2(uN.xy * uTile);
  vec2 a = vec2(ivec2(z0 % uTile.x, z0 / uTile.x) * uN.xy) + g.xy;
  vec2 b = vec2(ivec2(z1 % uTile.x, z1 / uTile.x) * uN.xy) + g.xy;
  return mix(textureLod(s, a / size, 0.0), textureLod(s, b / size, 0.0), fz);
}
bool inFluid(vec3 p){ vec3 u = (p - uDomMin) / uDomSize; return uHasFluid > 0.5 && all(greaterThan(u, vec3(0.0))) && all(lessThan(u, vec3(1.0))); }
vec3 fluidVel(vec3 p){
  if (!inFluid(p)) return vec3(0.0);
  vec3 g = (p - uDomMin) / uDomSize * vec3(uN);
  return vec3(_atlasF(uFluidVel, g + vec3(0.5,0,0)).x, _atlasF(uFluidVel, g + vec3(0,0.5,0)).y, _atlasF(uFluidVel, g + vec3(0,0,0.5)).z);
}
vec4 fluidScal(vec3 p){
  if (!inFluid(p)) return vec4(0.0);
  return _atlasF(uFluidScal, (p - uDomMin) / uDomSize * vec3(uN));
}
`;

  const UPDATE = (user) => `
#include <common>
#include <noise>
#include <noisetex>
${FLUID_LIB}
uniform sampler2D uPosAge, uVelLife, uData;
uniform float uTime, uDt;
uniform int uWidth, uCount, uStepIndex;
layout(location = 0) out vec4 oPos;
layout(location = 1) out vec4 oVel;
layout(location = 2) out vec4 oData;
vec4 rnd4(int id, int salt){ return hashI4(uvec4(uint(id), uint(salt), 977u, 131u)); }
vec3 sphereDir(vec2 r){ float z = r.x * 2.0 - 1.0, a = r.y * TAU, s = sqrt(max(1.0 - z*z, 0.0)); return vec3(s*cos(a), z, s*sin(a)); }
${user}
void main(){
  ivec2 px = ivec2(gl_FragCoord.xy);
  int id = px.y * uWidth + px.x;
  vec4 P = texelFetch(uPosAge, px, 0), V = texelFetch(uVelLife, px, 0), D = texelFetch(uData, px, 0);
  vec3 pos = P.xyz, vel = V.xyz; float age = P.w, life = V.w;
  if (id < uCount){
    if (life > 0.0) age += uDt;
    fxUpdate(id, uTime, uDt, pos, age, vel, life, D);
  }
  oPos = vec4(pos, age); oVel = vec4(vel, life); oData = D;
}`;

  const DRAW_VS = (user) => `
#include <common>
#include <noise>
#include <color>
#include <camera>
${FLUID_LIB}
uniform sampler2D uPosAge, uVelLife, uData;
uniform int uWidth;
uniform float uShutter, uPixelScale, uTime, uOccDensity, uMinPx;
uniform sampler2D uVelPrev;
uniform vec2 uCurve;
out vec3 vColor;
out float vAlpha;
out vec2 vLocal;
flat out float vLen;
flat out float vRad;
flat out float vBow;
out float vDist;
vec4 rnd4(int id, int salt){ return hashI4(uvec4(uint(id), uint(salt), 977u, 131u)); }
${user}
void main(){
  int id = gl_InstanceID;
  ivec2 px = ivec2(id % uWidth, id / uWidth);
  vec4 P = texelFetch(uPosAge, px, 0), V = texelFetch(uVelLife, px, 0), D = texelFetch(uData, px, 0);
  float age = P.w, life = V.w;
  vColor = vec3(0.0); vAlpha = 0.0; vLocal = vec2(0.0); vLen = 0.0; vRad = 1.0; vBow = 0.0; vDist = 1.0;
  if (life <= 0.0 || age < 0.0 || age >= life){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 color = vec3(1.0); float size = 0.01, stretch = 1.0, alpha = 1.0;
  fxLook(id, uTime, P.xyz, V.xyz, age, life, D, color, size, stretch, alpha);
  if (size <= 0.0 || (alpha <= 0.0)){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 head = P.xyz, tail = P.xyz - V.xyz * uShutter * stretch, mid = head;
  float past = uShutter * stretch;
  bool bent = uCurve.x > 0.0 && age > 2.0 * uCurve.y && past > 1e-4;
  if (bent){
    vec3 acc = (V.xyz - texelFetch(uVelPrev, px, 0).xyz) / max(uCurve.y, 1e-4) * uCurve.x;
    acc *= min(1.0, 1.1 * length(V.xyz) / max(length(acc) * past, 1e-5));
    past = min(past, age);
    mid = head - V.xyz * 0.5 * past + 0.125 * acc * past * past;
    tail = head - V.xyz * past + 0.5 * acc * past * past;
  }
  vec4 ch = uViewProj * vec4(head, 1.0), ct = uViewProj * vec4(tail, 1.0);
  if (ch.w < 0.05){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (ct.w < 0.05){ ct = ch; }
  vec2 sh = (ch.xy / ch.w * 0.5 + 0.5) * uViewport, st = (ct.xy / ct.w * 0.5 + 0.5) * uViewport;
  float r = size * uPixelScale / ch.w;
  if (r < uMinPx){ float k = r / uMinPx; color *= k; alpha *= k; r = uMinPx; }
  vec2 d = sh - st; float len = length(d);
  vec2 ax = len > 1e-3 ? d / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  float bow = 0.0;
  if (bent && len > 1.0){
    vec4 cm = uViewProj * vec4(mid, 1.0);
    if (cm.w > 0.05) bow = clamp(dot((cm.xy / cm.w * 0.5 + 0.5) * uViewport - 0.5 * (sh + st), ay), -0.5 * len, 0.5 * len);
  }
  float spread = (2.0 * r) / (2.0 * r + len * 0.6);
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  float ext = r * 2.0;
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext + min(bow, 0.0), ext + max(bow, 0.0), corner.y));
  vec2 pos = st + ax * local.x + ay * local.y;
  float vis = 1.0;
  if (uHasFluid > 0.5 && uOccDensity > 0.0){
    vec3 rd = head - uCamPos; float dist = length(rd); rd /= dist;
    vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
    vec3 a0 = (uDomMin - uCamPos) * inv, a1 = (uDomMin + uDomSize - uCamPos) * inv;
    vec3 mn = min(a0, a1), mx = max(a0, a1);
    float tn = max(max(mn.x, mn.y), max(mn.z, 0.0)), tf = min(min(mx.x, mx.y), min(mx.z, dist));
    if (tf > tn){
      float ds = (tf - tn) / 16.0, od = 0.0;
      for (int k = 0; k < 16; k++) od += fluidScal(uCamPos + rd * (tn + (float(k) + 0.5) * ds)).z * ds;
      vis = exp(-od * uOccDensity);
    }
  }
  vColor = color * spread * vis;
  vAlpha = alpha * spread * vis;
  vLocal = local; vLen = len; vRad = r; vBow = bow; vDist = length(head - uCamPos);
  gl_Position = vec4((pos / uViewport * 2.0 - 1.0) * ch.w, ch.z, ch.w);
}`;

  const DRAW_FS = `
#include <common>
#include <scenedepth>
uniform float uSoft, uHard;
in vec3 vColor;
in float vAlpha;
in vec2 vLocal;
flat in float vLen;
flat in float vRad;
flat in float vBow;
in float vDist;
out vec4 o;
void main(){
  float dx = vLocal.x - clamp(vLocal.x, 0.0, vLen);
  float dy = vLocal.y;
  if (vBow != 0.0){
    float u = saturate(vLocal.x / vLen);
    dy = (dy - 4.0 * vBow * u * (1.0 - u)) / sqrt(1.0 + sq(4.0 * vBow * (1.0 - 2.0 * u) / vLen));
  }
  float d = length(vec2(dx, dy)) / vRad;
  float prof = mix(exp(-d * d * 2.2), 1.0 - smoothstep(0.75, 1.05, d), uHard);
  if (prof < 0.004) discard;
  float taper = vLen > 0.5 ? mix(0.25, 1.0, saturate(vLocal.x / vLen)) : 1.0;
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  float fade = saturate((sd - vDist) / max(uSoft, 1e-4) + 0.0);
  float k = prof * taper * fade;
  o = vec4(vColor * k, vAlpha * k);
}`;

  class Particles {
    constructor(G, opts) {
      this.G = G;
      this.count = opts.count || 16384;
      this.width = Math.min(512, Math.ceil(Math.sqrt(this.count)));
      this.height = Math.ceil(this.count / this.width);
      this.opts = opts;
      this.fluid = opts.fluid || null;
      const make = () => G.target(this.width, this.height, ['rgba32f', 'rgba32f', 'rgba32f'], { filter: 'nearest' });
      this.state = [make(), make()];
      this.idx = 0;
      this.noise = FX.bakeNoise(G);
      this.updateProg = G.program(UPDATE(opts.update), { name: 'particles/update' });
      this.drawProg = G.program(DRAW_FS, { vs: DRAW_VS(opts.look), name: 'particles/draw' });
      this.reset();
    }

    reset() {
      for (const s of this.state) this.G.clear(s, [0, 0, 0, 0]);
      this.idx = 0;
      this.stepIndex = 0;
    }

    _fluidUniforms() {
      const f = this.fluid;
      if (!f) return { uHasFluid: 0, uN: [1, 1, 1], uTile: [1, 1], uDomMin: [0, 0, 0], uDomSize: [1, 1, 1] };
      return { uHasFluid: 1, uN: f.grid.n, uTile: f.grid.tiles, uDomMin: f.min, uDomSize: f.domSize, uFluidVel: f.velTex, uFluidScal: f.scalTex };
    }

    step(t, dt, uniforms = {}) {
      const src = this.state[this.idx], dst = this.state[1 - this.idx];
      this.dt = dt;
      this.G.pass(this.updateProg, dst, {
        ...this._fluidUniforms(), ...uniforms, uNoise: this.noise.noise, uCurl: this.noise.curl,
        uPosAge: src.colors[0], uVelLife: src.colors[1], uData: src.colors[2],
        uTime: t, uDt: dt, uWidth: this.width, uCount: this.count, uStepIndex: this.stepIndex++,
      });
      this.idx = 1 - this.idx;
    }

    draw(frame, uniforms = {}) {
      const G = this.G, gl = G.gl, o = this.opts, s = this.state[this.idx];
      G.bind(frame.transparent());
      G.setState({ blend: o.blend === 'alpha' ? 'premult' : 'add' });
      G.use(this.drawProg, {
        ...this._fluidUniforms(), ...frame.camera.uniforms(frame.width, frame.height), ...uniforms,
        uPosAge: s.colors[0], uVelLife: s.colors[1], uData: s.colors[2], uWidth: this.width,
        uVelPrev: this.state[1 - this.idx].colors[1], uCurve: [o.curve || 0, this.dt || 1 / 60],
        uShutter: o.shutter ?? 1 / 60, uPixelScale: frame.camera.pixelScale, uTime: frame.time,
        uSceneDepth: frame.depth, uSoft: o.soft ?? 0.05, uHard: o.hard ?? 0, uMinPx: (o.minPx ?? 0.8),
        uOccDensity: o.occlusion ?? (this.fluid ? 12 : 0),
      });
      gl.bindVertexArray(G.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    }
  }

  const SEG_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec4 aA;
layout(location = 1) in vec4 aB;
layout(location = 2) in vec4 aColor;
uniform float uPixelScale, uMinPx;
out vec2 vLocal;
flat out float vLen;
flat out vec2 vRad;
flat out vec4 vColor;
flat out vec2 vDist;
void main(){
  vec4 ca = uViewProj * vec4(aA.xyz, 1.0), cb = uViewProj * vec4(aB.xyz, 1.0);
  if (ca.w < 0.05 || cb.w < 0.05){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = (ca.xy / ca.w * 0.5 + 0.5) * uViewport, sb = (cb.xy / cb.w * 0.5 + 0.5) * uViewport;
  float ra = aA.w * uPixelScale / ca.w, rb = aB.w * uPixelScale / cb.w;
  vec4 col = aColor;
  float rmax = max(ra, rb);
  if (rmax < uMinPx){ float k = rmax / uMinPx; col.rgb *= k; ra = max(ra, uMinPx * 0.5); rb = max(rb, uMinPx * 0.5); rmax = uMinPx; }
  vec2 d = sb - sa; float len = length(d);
  vec2 ax = len > 1e-3 ? d / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  float ext = max(ra, rb) * max(col.a * 3.0, 2.5) + 1.0;
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext, ext, corner.y));
  vec2 p = sa + ax * local.x + ay * local.y;
  float z = mix(ca.z / ca.w, cb.z / cb.w, corner.x), w = mix(ca.w, cb.w, corner.x);
  vLocal = local; vLen = len; vRad = vec2(ra, rb); vColor = col; vDist = vec2(length(aA.xyz - uCamPos), length(aB.xyz - uCamPos));
  gl_Position = vec4((p / uViewport * 2.0 - 1.0) * w, z * w, w);
}`;

  const SEG_FS = `
#include <common>
#include <scenedepth>
uniform float uSoft, uHaloGain;
in vec2 vLocal;
flat in float vLen;
flat in vec2 vRad;
flat in vec4 vColor;
flat in vec2 vDist;
out vec4 o;
float erfA(float x){ float a = abs(x); float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108))); t *= t; t *= t; return sign(x) * (1.0 - 1.0 / t); }
void main(){
  float h = vLen > 1e-3 ? clamp(vLocal.x / vLen, 0.0, 1.0) : 0.0;
  float r = max(mix(vRad.x, vRad.y, h), 1e-3);
  float d = length(vec2(vLocal.x - h * vLen, vLocal.y));
  float grow = max(2.0 * r - vLen, 0.0) * 0.5;
  float x0 = vLocal.x + grow, x1 = vLen + grow - vLocal.x, y = vLocal.y;
  float k = 1.265 / r;
  float core = exp(-sq(y * k)) * 0.5 * (erfA(x0 * k) + erfA(x1 * k));
  float halo = 0.0;
  if (vColor.a > 0.0){
    float a = r * vColor.a, b = sqrt(y * y + a * a);
    halo = uHaloGain * a / (PI * b) * (atan(x0 / b) + atan(x1 / b)) * (a / b) * (1.0 - smoothstep(0.7 * a, 3.0 * a, d));
  }
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  float fade = saturate((sd - mix(vDist.x, vDist.y, h)) / max(uSoft, 1e-4));
  o = vec4(vColor.rgb * (core + halo) * fade, 0.0);
}`;

  class Segments {
    constructor(G, max = 8192) {
      this.G = G;
      const gl = G.gl;
      this.max = max;
      this.data = new Float32Array(max * 12);
      this.n = 0;
      this.vao = gl.createVertexArray();
      this.buf = gl.createBuffer();
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 3; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16);
        gl.vertexAttribDivisor(i, 1);
      }
      gl.bindVertexArray(null);
      this.prog = G.program(SEG_FS, { vs: SEG_VS, name: 'segments' });
    }
    clear() { this.n = 0; }
    push(a, b, ra, rb, color, halo = 0) {
      if (this.n >= this.max) return;
      const d = this.data, i = this.n++ * 12;
      d[i] = a[0]; d[i + 1] = a[1]; d[i + 2] = a[2]; d[i + 3] = ra;
      d[i + 4] = b[0]; d[i + 5] = b[1]; d[i + 6] = b[2]; d[i + 7] = rb;
      d[i + 8] = color[0]; d[i + 9] = color[1]; d[i + 10] = color[2]; d[i + 11] = halo;
    }
    draw(frame, opts = {}) {
      if (!this.n) return;
      const G = this.G, gl = G.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * 12);
      G.bind(frame.transparent());
      G.setState({ blend: 'add' });
      G.use(this.prog, {
        ...frame.camera.uniforms(frame.width, frame.height), uPixelScale: frame.camera.pixelScale,
        uSceneDepth: frame.depth, uSoft: opts.soft ?? 0.04, uHaloGain: opts.haloGain ?? 0.12, uMinPx: opts.minPx ?? 1.0,
      });
      gl.bindVertexArray(this.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
      gl.bindVertexArray(null);
    }
  }

  class Mesh {
    constructor(G, geo, instance = { attribs: [4, 4], max: 256 }) {
      this.G = G;
      const gl = G.gl;
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      const attrib = (loc, data, size) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      };
      attrib(0, geo.positions, 3);
      attrib(1, geo.normals, 3);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);
      this.indexCount = geo.indices.length;
      this.indexType = geo.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      this.stride = instance.attribs.reduce((a, b) => a + b, 0);
      this.max = instance.max;
      this.data = new Float32Array(this.max * this.stride);
      this.count = 0;
      this.ibuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
      let off = 0;
      instance.attribs.forEach((size, i) => {
        const loc = 2 + i;
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, this.stride * 4, off * 4);
        gl.vertexAttribDivisor(loc, 1);
        off += size;
      });
      gl.bindVertexArray(null);
    }
    draw(frame, prog, uniforms = {}, count = this.count, state = {}) {
      if (!count) return;
      const G = this.G, gl = G.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, count * this.stride);
      G.bind(frame.scene);
      G.setState({ depthTest: true, depthWrite: true, cull: true, ...state });
      G.use(prog, { ...frame.camera.uniforms(frame.width, frame.height), ...uniforms });
      gl.bindVertexArray(this.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.indexCount, this.indexType, 0, count);
      gl.bindVertexArray(null);
      G.setState({});
    }
    drawShadow(shadow, prog, uniforms = {}, count = this.count) {
      if (!count) return;
      const G = this.G, gl = G.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, count * this.stride);
      G.use(prog, { uViewProj: shadow.vp, ...uniforms });
      gl.bindVertexArray(this.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.indexCount, this.indexType, 0, count);
      gl.bindVertexArray(null);
    }
  }

  function flatten(verts, faces) {
    const positions = [], normals = [];
    for (const f of faces) {
      for (let k = 1; k + 1 < f.length; k++) {
        const a = verts[f[0]], b = verts[f[k]], c = verts[f[k + 1]];
        const n = FX.v3.norm(FX.v3.cross(FX.v3.sub(b, a), FX.v3.sub(c, a)));
        for (const p of [a, b, c]) {
          positions.push(...p);
          normals.push(...n);
        }
      }
    }
    const indices = new Uint32Array(positions.length / 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices };
  }

  FX.geom = {
    flatten,
    rock(seed = 1, sub = 1, jitter = 0.35) {
      const t = (1 + Math.sqrt(5)) / 2;
      let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(FX.v3.norm);
      let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      for (let s = 0; s < sub; s++) {
        const cache = new Map(), nf = [];
        const mid = (a, b) => {
          const key = a < b ? a * 100000 + b : b * 100000 + a;
          if (!cache.has(key)) {
            cache.set(key, v.length);
            v.push(FX.v3.norm(FX.v3.add(v[a], v[b])));
          }
          return cache.get(key);
        };
        for (const [a, b, c] of f) {
          const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
          nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
        }
        f = nf;
      }
      const rnd = FX.rng(seed * 7919);
      const sx = 0.7 + rnd() * 0.6, sy = 0.55 + rnd() * 0.5, sz = 0.7 + rnd() * 0.6;
      v = v.map((p) => {
        const r = 1 + (rnd() - 0.5) * 2 * jitter;
        return [p[0] * r * sx, p[1] * r * sy, p[2] * r * sz];
      });
      return flatten(v, f);
    },
    crystal(sides = 6, shoulder = 0.72, seed = 2) {
      const rnd = FX.rng(seed * 104729);
      const v = [], f = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2, r = 0.85 + rnd() * 0.3;
        v.push([Math.cos(a) * r, 0, Math.sin(a) * r]);
        v.push([Math.cos(a) * r * 0.92, shoulder + (rnd() - 0.5) * 0.16, Math.sin(a) * r * 0.92]);
      }
      const tip = v.length;
      v.push([(rnd() - 0.5) * 0.25, 1.0, (rnd() - 0.5) * 0.25]);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        f.push([i * 2, i * 2 + 1, j * 2 + 1, j * 2]);
        f.push([i * 2 + 1, tip, j * 2 + 1]);
      }
      return flatten(v, f);
    },
    box() {
      const v = [];
      for (let i = 0; i < 8; i++) v.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
      return flatten(v, [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]);
    },
  };

  FX.Particles = Particles;
  FX.Segments = Segments;
  FX.Mesh = Mesh;
})();
