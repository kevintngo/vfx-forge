(() => {
  'use strict';
  const FX = window.FX;

  const PERIODIC = `
#include <common>
uniform float uZ;
uniform float uSize;
ivec3 wrapI(ivec3 c, int per){ return (c + per * 4) % per; }
vec3 grad3(ivec3 c, int per, uint seed){
  uvec3 h = pcg3(uvec3(wrapI(c, per)) + uvec3(seed, seed * 7u, seed * 13u));
  return normalize(vec3(u2f(h.x), u2f(h.y), u2f(h.z)) * 2.0 - 1.0 + 1e-4);
}
float pnoise(vec3 p, int per, uint seed){
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); vec3 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  float v[8];
  for (int k = 0; k < 8; k++){
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    v[k] = dot(grad3(i + o, per, seed), f - vec3(o));
  }
  return 1.5 * mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
float worley(vec3 p, int per, uint seed){
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    ivec3 o = ivec3(x, y, z);
    uvec3 h = pcg3(uvec3(wrapI(i + o, per)) + uvec3(seed * 3u, seed, seed * 5u));
    vec3 r = vec3(o) + vec3(u2f(h.x), u2f(h.y), u2f(h.z)) - f;
    d = min(d, dot(r, r));
  }
  return 1.0 - saturate(sqrt(d));
}
`;

  const NOISE_FS = `
${PERIODIC}
out vec4 o;
void main(){
  vec3 p = vec3(gl_FragCoord.xy / uSize, uZ);
  float pf = 0.55 * pnoise(p * 4.0, 4, 1u) + 0.28 * pnoise(p * 8.0, 8, 2u) + 0.17 * pnoise(p * 16.0, 16, 3u);
  pf = saturate(0.5 + 0.62 * pf);
  float w1 = worley(p * 5.0, 5, 4u), w2 = worley(p * 10.0, 10, 5u), w3 = worley(p * 20.0, 20, 6u);
  float wf = w1 * 0.625 + w2 * 0.25 + w3 * 0.125;
  float pw = saturate(remap(pf, 0.0, 1.0, wf, 1.0));
  float fine = w2 * 0.55 + w3 * 0.3 + worley(p * 32.0, 32, 7u) * 0.15;
  o = vec4(pw, wf, pf, fine);
}`;

  const CURL_FS = `
${PERIODIC}
out vec4 o;
vec3 potential(vec3 p){
  return vec3(
    pnoise(p * 4.0, 4, 11u) + 0.45 * pnoise(p * 8.0, 8, 12u),
    pnoise(p * 4.0, 4, 23u) + 0.45 * pnoise(p * 8.0, 8, 24u),
    pnoise(p * 4.0, 4, 37u) + 0.45 * pnoise(p * 8.0, 8, 38u));
}
void main(){
  vec3 p = vec3(gl_FragCoord.xy / uSize, uZ);
  float e = 0.5 / uSize;
  vec3 dx0 = potential(p - vec3(e,0,0)), dx1 = potential(p + vec3(e,0,0));
  vec3 dy0 = potential(p - vec3(0,e,0)), dy1 = potential(p + vec3(0,e,0));
  vec3 dz0 = potential(p - vec3(0,0,e)), dz1 = potential(p + vec3(0,0,e));
  vec3 c = vec3((dy1.z - dy0.z) - (dz1.y - dz0.y), (dz1.x - dz0.x) - (dx1.z - dx0.z), (dx1.y - dx0.y) - (dy1.x - dy0.x)) / (2.0 * e);
  o = vec4(saturate(c / 22.0 * 0.5 + 0.5), 1.0);
}`;

  FX.bakeNoise = (G, size = 128) => {
    if (G._noise) return G._noise;
    const gl = G.gl;
    const make = (fs, name) => {
      const prog = G.program(fs, { name });
      const tex = G.tex3D(size, size, size, { format: 'rgba8', wrap: 'repeat' });
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, size, size);
      G.setState({});
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      for (let z = 0; z < size; z++) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex.tex, 0, z);
        G.use(prog, { uZ: (z + 0.5) / size, uSize: size });
        gl.bindVertexArray(G.vao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (z % 16 === 15) gl.flush();
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      return tex;
    };
    G._noise = { noise: make(NOISE_FS, 'bake-noise'), curl: make(CURL_FS, 'bake-curl') };
    return G._noise;
  };
})();
