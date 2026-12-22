(() => {
  'use strict';
  const FX = window.FX;

  const SPAN = 128;
  const RANGE = [3.0, 1.5];

  FX.glsl.cloudpack = `
float fxPackSun(float x){
  x = clamp(x, 0.0, 12.0);
  float e = min(sqrt(x / 3.0), 1.0);
  for (int i = 0; i < 6; i++){ float e2 = e * e, e6 = e2 * e2 * e2; e -= (e2 * (3.0 + 9.0 * e6) - x) / (6.0 * e + 72.0 * e6 * e + 1e-5); }
  return saturate(e);
}
`;

  const KINDS = {
    cumulus: { id: 0, base: 1.25, ext: 46, cells: [8.53, 4.0, 1.88, 0.89], tall: 0.95, lean: 0.22, a: [0.3, 0.085, 0.022], soft: 0.045 },
    stratocu: { id: 1, base: 1.5, ext: 34, cells: [8.53, 4.0, 1.88, 0.89], tall: 0.5, lean: 0.35, a: [0.17, 0.07, 0.02], soft: 0.07 },
    storm: { id: 2, base: 0.75, ext: 30, cells: [8.53, 4.0, 1.88, 0.89], tall: 1, lean: 0.3, a: [0.34, 0.12, 0.03], soft: 0.09 },
  };

  const MAP_FS = `
#include <common>
#include <noisetex>
uniform vec4 uKind;
uniform vec4 uCells;
uniform vec4 uShape;
out vec4 o;
const float SPAN = ${SPAN}.0;
int SEED;
float smax(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }
float lift(vec2 q){
  vec2 u = q / SPAN;
  float a = noiseT(vec3(u * 2.0 + uKind.z * 0.371, 0.21 + uKind.z * 0.13)).b;
  float b = noiseT(vec3(u.yx * 5.0 + 0.5, 0.63 + uKind.z * 0.07)).b;
  float c = noiseT(vec3(u * 13.0 + 0.2, 0.37)).b;
  float n = 0.5 * a + 0.32 * b + 0.18 * c;
  return saturate((n - 0.5) * (1.0 + 2.6 * uKind.w) + 0.5);
}
ivec2 wrapC(ivec2 c, int n){ return ((c % n) + n) % n; }
float dome(vec2 d, float R, float H){ float r2 = dot(d, d) / (R * R); return r2 < 1.0 ? H * pow(1.0 - r2, 0.6) : 0.0; }

vec3 heaps(vec2 q){
  float top = 0.0, away = 9.0, size = 0.0;
  for (int k = 0; k < 4; k++){
    int n = int(SPAN / uCells[k] / uShape.y + 0.5);
    float S = SPAN / float(n);
    vec2 g = q / S; ivec2 c = ivec2(floor(g));
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
      ivec2 cc = c + ivec2(x, y), id = wrapC(cc, n);
      vec3 h = hashI3(ivec3(id, k * 31 + SEED)), h2 = hashI3(ivec3(id, k * 31 + SEED + 7));
      vec2 ctr = (vec2(cc) + 0.14 + 0.72 * h.xy) * S;
      float w = lift(ctr);
      float need = 1.02 - uKind.y * 1.0 - (k == 0 ? -0.1 : k == 1 ? 0.0 : k == 2 ? 0.05 : 0.1);
      float alive = w + (h.z - 0.5) * 0.5 - need;
      if (alive <= 0.0) continue;
      float grown = saturate(alive / 0.34);
      float R = S * mix(0.13, 0.46, grown * (0.45 + 0.55 * h2.x));
      vec2 d = q - ctr;
      float l = length(d);
      away = min(away, max(l - R * 1.1, 0.0));
      if (l > R * 1.7) continue;
      float H = R * uShape.x * mix(0.75, 1.55, h2.y) * (0.6 + 0.4 * grown);
      float ang = h2.z * 3.14159; mat2 M = rot2(ang); d = M * d; d.x *= 0.72; d.y *= 1.12;
      float heap = dome(d, R, H * 0.34);
      int towers = k == 0 ? 11 : k == 1 ? 8 : k == 2 ? 5 : 2;
      for (int i = 0; i < towers; i++){
        vec3 t = hashI3(ivec3(id, k * 31 + SEED + 101 + i * 13));
        float a = t.x * TAU, rr = sqrt(t.y) * 0.72;
        float r = R * mix(0.2, 0.46, t.z) * (1.0 - 0.3 * rr);
        float hh = H * mix(0.42, 1.0, fract(t.z * 5.7 + t.x)) * (1.0 - 0.62 * rr * rr);
        hh = min(hh, H * 0.3 + r * 1.5);
        heap = smax(heap, dome(d - R * rr * vec2(cos(a), sin(a)), r, hh), 0.1 * R);
      }
      top = smax(top, heap, 0.06 * R);
      size = max(size, saturate(R / 2.2));
    }
  }
  return vec3(top, away, size);
}
vec4 sheet(vec2 q){
  float w = lift(q);
  vec2 u = q / SPAN;
  vec4 a = noiseT(vec3(u * vec2(26.0, 17.0) + curlT(vec3(u * 9.0, 0.4)).xy * 0.05, 0.11 + uKind.z * 0.19));
  vec4 b = noiseT(vec3(u * vec2(61.0, 43.0) + curlT(vec3(u * 23.0, 0.8)).xy * 0.05, 0.71));
  float cells = a.g * 0.62 + b.g * 0.38;
  float n = cells * 0.75 + w * 0.9 + (a.b - 0.5) * 0.5;
  float thick = (n - (1.32 - uKind.y * 0.95)) * 1.5;
  float base = (noiseT(vec3(u * 11.0, 0.53)).b - 0.5) * 0.42 + (b.b - 0.5) * 0.1;
  return vec4(min(thick, 0.35 + 0.35 * thick) * uShape.x * 1.7, saturate(-thick * 1.6), 0.45, base);
}
vec4 deck(vec2 q){
  vec2 u = q / SPAN;
  float w = lift(q);
  vec4 a = noiseT(vec3(u * 9.0 + curlT(vec3(u * 5.0, 0.2)).xy * 0.06, 0.33 + uKind.z * 0.17));
  vec4 b = noiseT(vec3(u * 27.0 + curlT(vec3(u * 14.0, 0.6)).xy * 0.06, 0.57));
  vec4 c = noiseT(vec3(u * 71.0, 0.83));
  float sag = (a.b - 0.5) * 1.5 + (b.g - 0.45) * 0.62 + (c.g - 0.45) * 0.24 + (w - 0.5) * 0.5;
  return vec4(3.2 + 1.5 * (a.r - 0.6), 0.0, 1.0, -sag * 0.62);
}
void main(){
  SEED = int(uKind.z * 977.0) + 3;
  vec2 q = (gl_FragCoord.xy / ${'${size}'}.0) * SPAN;
  vec2 u = q / SPAN;
  vec2 warp = curlT(vec3(u * 12.0, 0.31)).xy * 0.42 + curlT(vec3(u * 37.0, 0.77)).xy * 0.17;
  int kind = int(uKind.x + 0.5);
  vec4 m;
  if (kind == 0){ vec3 h = heaps(q + warp); m = vec4(h.x > 0.0 ? h.x : -h.y, 1.0, h.z, 0.0); }
  else if (kind == 1) m = sheet(rot2(uShape.z) * (q + warp * 0.5));
  else m = deck(q + warp);
  if (kind == 1) m.r = m.r > 0.0 ? m.r : -m.g;
  vec2 grad = vec2(dFdx(max(m.r, 0.0)), dFdy(max(m.r, 0.0))) * (${'${size}'}.0 / SPAN);
  m.g = 1.0 / sqrt(1.0 + min(dot(grad, grad), 9.0));
  o = m;
}`;

  const LOW_FS = `
#include <common>
uniform sampler2D uSrc;
uniform int uR;
out vec4 o;
void main(){
  ivec2 s = textureSize(uSrc, 0), p = ivec2(gl_FragCoord.xy);
  float m = 1e3;
  for (int y = -uR; y <= uR; y++) for (int x = -uR; x <= uR; x++){
    if (x * x + y * y > uR * uR + 1) continue;
    m = min(m, texelFetch(uSrc, (p + ivec2(x, y) + s) % s, 0).r);
  }
  o = vec4(max(m, 0.0));
}`;
  const TRIM_FS = `
#include <common>
uniform sampler2D uSrc, uLow;
uniform int uR;
uniform float uRise, uTexel;
uniform float uScraps;
out vec4 o;
void main(){
  ivec2 s = textureSize(uSrc, 0), p = ivec2(gl_FragCoord.xy);
  float m = 0.0;
  for (int y = -uR; y <= uR; y++) for (int x = -uR; x <= uR; x++){
    if (x * x + y * y > uR * uR + 1) continue;
    m = max(m, texelFetch(uLow, (p + ivec2(x, y) + s) % s, 0).r);
  }
  o = texelFetch(uSrc, p, 0);
  if (o.r > 0.0 && m < 0.004){
    o.b = 0.0;
    if (uScraps < 0.5){
      float big = 0.0;
      for (int k = 0; k < 40; k++){
        float a = float(k) * 2.399963, r = float(uR) * (1.2 + 2.4 * float(k) / 40.0);
        big = max(big, texelFetch(uLow, (p + ivec2(vec2(cos(a), sin(a)) * r) + s * 2) % s, 0).r);
      }
      if (big < 0.004) o.r = -0.08;
    }
  }
  if (o.r > 0.0) o.r = min(o.r, m + uRise);
  vec2 grad = vec2(dFdx(max(o.r, 0.0)), dFdy(max(o.r, 0.0))) / uTexel;
  o.g = 1.0 / sqrt(1.0 + min(dot(grad, grad), 9.0));
}`;

  const CLOUD_FS = `
#include <common>
#include <noisetex>
uniform sampler2D uMap;
uniform vec4 uView;
uniform vec4 uRect;
uniform vec3 uSun;
uniform vec4 uW0;
uniform vec4 uW1;
uniform vec4 uW2;
uniform vec4 uW3;
uniform vec4 uPass;
out vec4 o;
const float SPAN = ${SPAN}.0;
const float RP = 1500.0;
float shell(vec3 rd, float h){ float b = RP * rd.y; return -b + sqrt(b * b + h * (2.0 * RP + h)); }
float altitude(vec3 p){ return (dot(p.xz, p.xz) + p.y * (p.y + 2.0 * RP)) / (length(p + vec3(0.0, RP, 0.0)) + RP); }

float bulk(vec3 p, out float y, out vec4 m){
  float alt = altitude(p);
  y = alt - uW0.y;
  vec2 q = p.xz - uW2.xy * y;
  m = textureLod(uMap, q / SPAN + uPass.z * vec2(0.137, 0.271), 0.0);
  y -= m.a;
  if (m.r <= 0.0) return -length(vec2(max(-m.r, 0.02), y));
  return min((m.r - y) * m.g, y);
}
float gFold;
float density(vec3 p, int fine){
  float y; vec4 m;
  float sd = bulk(p, y, m);
  float reach = uW1.x * 0.9 + 0.05;
  if (sd < -reach || y < -0.35 || y > uW1.w + 0.5) return 0.0;
  float alt = y + uW0.y;
  vec2 q = p.xz - uW2.xy * y;
  vec3 pp = vec3(q.x, alt * 1.06, q.y) + uPass.z * vec3(3.1, 0.0, 5.7);
  int kind = int(uW0.x + 0.5);
  vec3 cw = curlT(pp / 5.1 + 0.31);
  pp += cw * 0.12;
  float grow = mix(0.45, 1.15, m.b);
  vec4 n1 = noiseT(pp / 2.7);
  float low = 1.0 - smoothstep(0.02, 0.32, y);
  float up = kind == 2 ? 1.0 : 1.0 - 0.8 * low;
  float push = (n1.g - 0.46) * uW1.x * 2.0 * grow * up;
  sd += push > 0.0 && kind == 0 ? push * 0.5 : push;
  if (kind != 2) sd = min(sd, (y - (n1.b - 0.5) * 0.12) * 0.9 + 0.012);
  if (sd < -uW1.y * 1.3 - 0.02) return 0.0;
  float fray = 0.5;
  float slight = kind < 2 ? 1.0 - smoothstep(0.08, 0.34, m.b) : 0.0;
  gFold = (n1.g - 0.46) * 0.5 * grow;
  if (fine > 0){
    vec4 n2 = noiseT(pp / 0.71 + cw * 0.11);
    float wisp = saturate(low + 0.55 * smoothstep(0.52, 0.72, n1.b) + 0.8 * slight);
    float lobe = mix(n2.g - 0.46, 0.5 - n2.a, wisp * 0.7);
    sd += lobe * uW1.y * 2.2 * (0.55 + 0.45 * grow) * (1.0 + 0.9 * slight);
    gFold += lobe * 1.5;
    if (fine > 1){
      vec4 n3 = noiseT(pp / 0.173 - cw * 0.23);
      float bud = mix(n3.g - 0.46, 0.5 - n3.a, wisp * 0.75);
      sd += bud * uW1.z * 2.4;
      gFold += bud * 1.1;
      fray = n3.b;
    }
  }
  if (sd <= 0.0) return 0.0;
  float soft = uW0.w * (0.75 + 1.8 * low + 0.7 * smoothstep(0.55, 0.75, n1.b)) * (0.7 + 0.6 * fray) * (1.0 + 2.2 * slight);
  float d = sd / soft; d = d >= 1.0 ? 1.0 : d * d * (3.0 - 2.0 * d);
  return d * (kind == 2 ? 0.8 : 0.42 + 0.58 * smoothstep(0.0, 0.55, y)) * (1.0 - 0.72 * slight);
}
float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / (12.56637 * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5)); }
float sunLit(float tau, float mu){
  float once = exp(-tau) * (0.8 * hg(mu, 0.86) + 0.2 * hg(mu, -0.12));
  float e = once, a = 0.62, b = 0.3, g = 0.62;
  for (int i = 0; i < 7; i++){
    e += a * exp(-tau * b) * mix(hg(mu, g), hg(mu, -0.3 * g), 0.3);
    a *= 0.6; b *= 0.5; g *= 0.55;
  }
  return e * 3.14159;
}
float sunDepth(vec3 p, float jit){
  float tau = 0.0, s = 0.016, t = 0.0;
  for (int i = 0; i < 13; i++){
    float d = density(p + uSun * (t + s * jit), i < 4 ? 2 : i < 8 ? 1 : 0);
    tau += d * s;
    t += s; s *= 1.52;
    if (tau * uW0.z > 60.0) break;
  }
  return tau * uW0.z;
}
float skyDepth(vec3 p, vec3 out_){
  vec3 d = normalize(vec3(0.0, 1.0, 0.0) + out_ * 0.55);
  float tau = density(p + d * 0.05, 1) * 0.09 + density(p + d * 0.17, 1) * 0.16 + density(p + d * 0.42, 0) * 0.34;
  float y; vec4 m; bulk(p, y, m);
  tau += saturate((m.r - y - 0.6) / 0.6) * max(m.r - y - 0.6, 0.0) * 0.75;
  return tau * uW0.z;
}

vec4 midSheet(vec3 rd, float mu, float jit){
  float amount = uW3.x, h0 = uW3.y;
  vec4 acc = vec4(0.0); float T = 1.0;
  float c = cos(uW3.w + 0.5), s = sin(uW3.w + 0.5);
  mat2 M = mat2(c, s, -s, c);
  float dist = 0.0;
  for (int i = 0; i < 12; i++){
    float f = (float(i) + jit) / 12.0;
    float t = shell(rd, h0 + f * 0.42);
    float dt = (shell(rd, h0 + 0.42) - shell(rd, h0)) / 12.0;
    vec2 q = M * (rd.xz * t + uPass.z * vec2(11.0, 23.0));
    vec2 w = curlT(vec3(q / 31.0, 0.2)).xy * 0.9 + curlT(vec3(q / 7.0, 0.6)).xy * 0.14;
    q += w;
    float patch_ = noiseT(vec3(q / vec2(47.0, 29.0), 0.13)).b * 0.6 + noiseT(vec3(q / vec2(15.0, 10.0), 0.47)).b * 0.4;
    float cover = smoothstep(0.62 - 0.26 * amount, 0.8 - 0.2 * amount, patch_);
    if (cover <= 0.0) continue;
    float rows = 0.5 + 0.5 * sin(q.x * 5.1 + 2.0 * noiseT(vec3(q / 9.0, 0.9)).b * 6.0);
    vec4 n = noiseT(vec3(q / vec2(2.4, 3.3), f * 0.12 + 0.3)), n2 = noiseT(vec3(q / 0.66, f * 0.6 + 0.7));
    float puff = n.g * 0.72 + n2.g * 0.28 + 0.1 * rows;
    float arch = 1.0 - sq(f * 2.0 - 0.9);
    float d = smoothstep(0.0, 0.2, puff * (0.6 + 0.4 * arch) - mix(0.62, 0.3, cover)) * arch;
    if (d <= 0.0) continue;
    d *= mix(0.06, 1.0, smoothstep(0.12, 0.62, cover));
    float n3 = noiseT(vec3((q + M * uSun.xz * 0.22) / vec2(2.4, 3.3), f * 0.12 + 0.3)).g;
    float tau = (d * 1.2 + max(n3 - 0.36, 0.0) * 5.0 * cover) * (1.0 - f * 0.7) * 1.7;
    float a = 1.0 - exp(-d * 11.0 * dt);
    acc.rgb += T * a * vec3(sunLit(tau, mu), 0.55 + 0.45 * f, t);
    T *= 1.0 - a;
  }
  acc.a = 1.0 - T;
  if (acc.a > 1e-3) acc.b /= acc.a;
  return acc;
}
vec4 cirrus(vec3 rd, float mu, float jit){
  float t = shell(rd, 8.6);
  vec2 q = rd.xz * t + uPass.z * vec2(31.0, 57.0);
  float c = cos(uW3.w), s = sin(uW3.w);
  vec2 dir = vec2(c, s);
  float patch_ = noiseT(vec3(q / vec2(118.0), 0.15)).b * 0.62 + noiseT(vec3(q.yx / 43.0, 0.55)).b * 0.38;
  float cover = smoothstep(0.66 - 0.3 * uW3.z, 0.86 - 0.22 * uW3.z, patch_);
  if (cover <= 0.002) return vec4(0.0);
  float sum = 0.0, wsum = 0.0, veil = 0.0, fib = 0.0, fsum = 0.0;
  float drawn = mix(0.16, 1.0, smoothstep(0.42, 0.63, noiseT(vec3(q / 53.0, 0.83)).b));
  vec2 x = q + curlT(vec3(q / 11.0, 0.7)).xy * 0.5 + curlT(vec3(q / 3.1, 0.95)).xy * 0.13;
  for (int i = 0; i < 40; i++){
    float f = (float(i) + jit) / 40.0;
    float w = exp(-f * 2.6);
    float n = noiseT(vec3(x / 3.1, 0.31)).g * 0.6 + noiseT(vec3(x / 0.83, 0.77)).g * 0.4;
    sum += smoothstep(0.5, 0.78, n + (noiseT(vec3(x / 14.0, 0.62)).b - 0.5) * 0.7) * w;
    veil += noiseT(vec3(x / 5.3, 0.13)).b * w; wsum += w;
    float wf = 1.0 - f;
    fib += (noiseT(vec3(x / 0.41, 0.53)).g * 0.6 + noiseT(vec3(x / 0.17, 0.87)).g * 0.4 - 0.45) * wf; fsum += wf;
    vec2 bend = curlT(vec3(x / 61.0, 0.4)).xy * 0.95 + curlT(vec3(x / 17.0, 0.1)).xy * 0.42 + curlT(vec3(x / 4.7, 0.25)).xy * 0.24;
    x += normalize(dir + bend + vec2(-s, c) * f * f * 0.9) * mix(0.1, 0.46, f) * drawn * (i == 0 ? 2.0 * jit : 1.0);
  }
  float d = sum / wsum; veil /= wsum;
  d = d * 1.6 + smoothstep(0.42, 0.72, veil) * 0.3;
  d *= clamp(1.0 + fib / fsum * mix(3.0, 5.2, drawn), 0.45, 1.65) * cover;
  float slant = min(1.0 / max(rd.y, 0.09), 5.0);
  float a = 1.0 - exp(-d * uW3.z * 0.55 * slant);
  float sun = (0.62 * hg(mu, 0.72) + 0.38 * hg(mu, 0.05)) * 3.14159 * 1.35 + 0.05;
  return vec4(sun, 0.62, t, a);
}
void main(){
  vec2 cell = gl_FragCoord.xy - uRect.xy;
  float k = uPass.x, n = uPass.y;
  vec2 sub = n > 1.0 ? fract(vec2(k * 0.754877666, k * 0.569840291) + 0.5) - 0.5 : vec2(0.0);
  float az = uView.x + (cell.x + sub.x) / uRect.z * uView.y;
  float v = saturate((cell.y + sub.y - 0.5) / (uRect.w - 1.0));
  float el = uView.w > 0.0 ? uView.z + v * uView.w : pow(v, 1.0 / 0.7) * PI * 0.5;
  vec3 rd = vec3(cos(el) * sin(az), sin(el), cos(el) * cos(az));
  o = vec4(0.0);
  if (rd.y < -0.006) return;
  float jit = fract(ign(gl_FragCoord.xy) + k * 0.61803399), jit2 = fract(ign(gl_FragCoord.yx + 31.0) + k * 0.7548777);
  float mu = dot(rd, uSun);
  float T = 1.0, sunSum = 0.0, skySum = 0.0, airSum = 0.0;
  if (uW0.z > 0.0){
    float t = shell(rd, max(uW0.y - 0.45, 0.05)), t1 = min(shell(rd, uW0.y + uW1.w + 0.45), t + 62.0);
    vec3 side = normalize(vec3(-rd.x, 0.0, -rd.z) + 1e-5);
    float finest = uPass.w * 1.1;
    float edge = 0.0;
    t += finest * t * jit;
    for (int i = 0; i < 460; i++){
      if (t > t1 || T < 0.004) break;
      vec3 p = rd * t;
      float y; vec4 m;
      float sd = bulk(p, y, m);
      float pix = max(t * finest, 0.007);
      float reach = uW1.x * 0.9 + 0.05;
      if (sd < -reach || y < -0.35){
        t += max((-sd - reach) * 0.8, 0.06 + t * 0.0022) * (0.85 + 0.3 * jit);
        edge = 0.0;
        continue;
      }
      int fine = pix > 0.05 ? 1 : 2;
      float d = density(p, fine);
      float ds = max(pix * 1.7, 0.016 + 0.0011 * t);
      if (d <= 0.002){ t += max(ds, min(0.05 + 0.002 * t, max(-sd, 0.0) * 0.35)); continue; }
      float a = 1.0 - exp(-d * uW0.z * ds), fold = clamp(1.0 + gFold * 1.1, 0.5, 1.35);
      float tau = sunDepth(p + uSun * 0.004, jit2);
      float sun = sunLit(tau, mu);
      float above = skyDepth(p, side);
      float sky = 0.75 / (1.0 + 0.42 * above) + 0.25 * exp(-above * 0.35);
      float under = uW2.z * (0.35 + 0.65 * exp(-max(y, 0.0) * 3.2)) * (0.55 + 0.45 * exp(-d * 2.0));
      float w = T * a;
      sunSum += w * sun * mix(1.0, fold, 0.55); skySum += w * (sky * mix(0.62, 1.0, saturate(y * 1.4)) + under) * fold;
      airSum += w * (1.0 - exp(-t * uW2.w));
      T *= 1.0 - a;
      t += ds * (0.9 + 0.2 * jit2);
    }
    if (T < 0.02){ float all_ = 1.0 - T; sunSum /= all_; skySum /= all_; airSum /= all_; T = 0.0; }
  }
  if (uW3.x > 0.0 && T > 0.01){
    vec4 m = midSheet(rd, mu, jit);
    sunSum += T * m.r; skySum += T * m.g; airSum += T * m.a * (1.0 - exp(-m.b * uW2.w * 0.62)); T *= 1.0 - m.a;
  }
  if (uW3.z > 0.0 && T > 0.01){
    vec4 c = cirrus(rd, mu, jit2);
    sunSum += T * c.r * c.a; skySum += T * c.g * c.a; airSum += T * c.a * (1.0 - exp(-c.b * uW2.w * 0.4)); T *= 1.0 - c.a;
  }
  float alpha = 1.0 - T;
  airSum = mix(airSum, alpha, 1.0 - smoothstep(0.0, 0.02, rd.y));
  o = vec4(sunSum, skySum, airSum, alpha) / n;
}`;

  const ENCODE_FS = `
#include <common>
#include <cloudpack>
uniform sampler2D uSrc;
uniform vec4 uRect;
out vec4 o;
void main(){
  ivec2 size = textureSize(uSrc, 0), p = ivec2(gl_FragCoord.xy - uRect.xy);
  vec4 c = texelFetch(uSrc, clamp(p, ivec2(0), size - 1), 0), m = vec4(0.0);
  float lo = 1.0, hi = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec4 q = texelFetch(uSrc, clamp(p + ivec2(x, y), ivec2(0), size - 1), 0);
    m += q; lo = min(lo, q.a); hi = max(hi, q.a);
  }
  vec4 s = mix(m / 9.0, c, 0.6 * smoothstep(0.35, 0.8, hi - lo));
  vec4 e = vec4(fxPackSun(s.r), sqrt(saturate(s.g / ${RANGE[1].toFixed(1)})), saturate(s.b), saturate(s.a));
  vec4 n = vec4(hash12(gl_FragCoord.xy), hash12(gl_FragCoord.xy + 17.0), hash12(gl_FragCoord.xy + 41.0), hash12(gl_FragCoord.xy + 67.0)) - 0.5;
  o = saturate(e + n / 255.0 * step(1e-4, e));
}`;

  const programs = (G) => G._cloudAir || (G._cloudAir = { map: new Map(), low: G.program(LOW_FS, { name: 'sky/weather-low' }), trim: G.program(TRIM_FS, { name: 'sky/weather-trim' }), march: G.program(CLOUD_FS, { name: 'sky/clouds-march' }), encode: G.program(ENCODE_FS, { name: 'sky/clouds-pack' }) });

  FX.Clouds = {
    RANGE,
    KINDS,
    params(L) {
      const w = L.weather || {}, K = KINDS[w.kind ?? 'cumulus'] || null;
      const f = (v, d) => +(v ?? d).toFixed(4);
      const cover = K ? f(w.cover, 0.4) : 0;
      if (!K && !(w.mid > 0) && !(w.high > 0)) return null;
      return {
        kind: K ? w.kind ?? 'cumulus' : 'none', cover, base: f(w.base, K ? K.base : 1.3), tall: f(w.tall, 1), size: f(w.size, 1), seed: w.seed ?? 1,
        ext: f(w.ext, K ? K.ext : 0), lean: f(w.lean, K ? K.lean : 0), soft: f(w.soft, 1), clump: f(w.clump, 0.5),
        mid: f(w.mid, 0), midHeight: f(w.midHeight, 4.6), high: f(w.high, 0), wind: f(w.wind, 0.6), bounce: f(w.bounce, 0.3), rough: f(w.rough, 1), ...(w.scraps === undefined ? {} : { scraps: +w.scraps }),
        haze: f(w.haze, 0.012 + 0.0035 * (L.air?.haze ?? 1)), sunY: w.sunY ?? null,
      };
    },

    map(world, c) {
      const G = world.G, P = programs(G), size = 2048, K = KINDS[c.kind];
      if (!P.map.has(size)) P.map.set(size, G.program(MAP_FS.replaceAll('${size}', String(size)), { name: 'sky/weather' }));
      const t = G.target(size, size, ['rgba16f'], { filter: 'linear', wrap: 'repeat' });
      G.pass(P.map.get(size), t, {
        uNoise: world.noise.noise, uCurl: world.noise.curl,
        uKind: [K ? K.id : 0, c.cover, c.seed, c.clump], uCells: K ? K.cells : [8, 4, 2, 1], uShape: [K ? K.tall * c.tall : 1, c.size, c.wind, 0],
      });
      G.finish();
      if (!K || K.id > 1) return t;
      const [wide, rise] = K.id === 0 ? [0.36 * c.size, 0.07 * c.size] : [0.24, 0.02];
      const low = G.target(size, size, ['r16f'], { filter: 'nearest' }), out = G.target(size, size, ['rgba16f'], { filter: 'linear', wrap: 'repeat' });
      const uR = Math.max(1, Math.round(wide / (SPAN / size)));
      G.pass(P.low, low, { uSrc: t.colors[0], uR });
      G.pass(P.trim, out, { uSrc: t.colors[0], uLow: low.colors[0], uR, uRise: rise, uTexel: SPAN / size, uScraps: c.scraps ?? 1 });
      G.finish();
      G.destroyTarget(t);
      G.destroyTarget(low);
      return out;
    },

    bake(world, sky, c, map, rect, view, samples) {
      const G = world.G, P = programs(G), K = KINDS[c.kind];
      const [x0, y0, w, h] = rect;
      const tmp = G.target(w, h, ['rgba16f'], { filter: 'nearest' });
      G.clear(tmp);
      const sun = world.look.sunDir.slice();
      if (c.sunY !== null) sun[1] = c.sunY;
      const top = K ? (c.kind === 'cumulus' ? 8.53 * c.size * 0.46 * K.tall * c.tall * 1.55 : c.kind === 'stratocu' ? 1.1 * c.tall : 5.0) : 0;
      const a = K ? K.a.map((v) => v * c.rough) : [0, 0, 0];
      const u = {
        uNoise: world.noise.noise, uCurl: world.noise.curl, uMap: map.colors[0], uSun: FX.v3.norm(sun),
        uView: view ? [view.az, view.width, view.lo, view.range] : [0, Math.PI * 2, 0, 0], uRect: [0, 0, w, h],
        uW0: [K ? K.id : 0, c.base, K && c.cover > 0 ? c.ext : 0, K ? K.soft * c.soft : 0.05],
        uW1: [a[0], a[1], a[2], Math.min(top, 6)],
        uW2: [Math.cos(c.wind) * c.lean, Math.sin(c.wind) * c.lean, c.bounce, c.haze],
        uW3: [c.mid, c.midHeight, c.high, c.wind],
      };
      const texel = view ? Math.max(view.width / w, view.range / h) : (Math.PI * 2) / w;
      const slice = Math.max(8, Math.round(48000 / w));
      for (let s = 0; s < samples; s++) {
        u.uPass = [s, samples, c.seed, texel];
        for (let y = 0; y < h; y += slice) {
          G.pass(P.march, tmp, u, { viewport: [0, y, w, Math.min(slice, h - y)], blend: 'add' });
          G.finish();
        }
      }
      G.pass(P.encode, sky.atlas, { uSrc: tmp.colors[0], uRect: [x0, y0, w, h] }, { viewport: [x0, y0, w, h] });
      G.finish();
      return tmp;
    },
  };
})();
