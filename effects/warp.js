(() => {
  'use strict';
  const FX = window.FX;
  const { v3, smoothstep, sat, lerp } = FX;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const fract = (x) => x - Math.floor(x);
  const sq = (x) => x * x;

  const DUR = 12;
  const T_CHG = 0.2, T_FULL = 5.3, T_JUMP = 5.55, T_GONE = T_JUMP + 0.4, T_RIFT = 6.9, T_ARR = 8.1, ARR_DUR = 1.45;
  const ARR_LAG = 0.012, ARR_RUSH = 0.6, ARR_D = 14;

  const PR = 1500, ALT = 60, PC = [0, -(PR + ALT), 0];
  const THMAX = 0.36;
  const EYE = [0, 1.6, 0];
  const dirAzEl = (az, el) => [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG)];
  const S0 = v3.add(EYE, v3.scale(dirAzEl(-9.2, -13.0), 13.8));
  const JP = v3.add(EYE, v3.scale(dirAzEl(23.5, -1.6), 250));
  const FWD = v3.norm(v3.sub(JP, S0));
  const RIGHT = v3.norm(v3.cross(FWD, [0, 1, 0]));
  const BANK = 15 * DEG;
  const UP = v3.norm(v3.add(v3.scale(v3.cross(RIGHT, FWD), Math.cos(BANK)), v3.scale(RIGHT, Math.sin(BANK))));
  const PORT = v3.norm(v3.cross(UP, FWD));
  const JDIST = v3.len(v3.sub(JP, S0));
  const SHIP_SUN = v3.norm([0.87, 0.39, 0.03]);
  const P_SUN = v3.norm([0.94, 0.25, -0.22]);
  const PSUN_COL = [5.8, 5.2, 4.5];
  const MAP_ROT = 4.2;
  const FLOW = [0.0026, -0.0054];
  const HZ = [-0.12, -0.41, -0.69, -0.98, -1.42, -1.7, -1.97, -2.25, -2.69, -2.98, -3.25, -3.53];
  const HK = [1.0, 1.3, 0.85, 1.05, 1.0, 0.8, 1.35, 1.0, 1.05, 0.85, 1.25, 1.0];
  const CHARGE_STEPS = [[0.3, 0.85, 0.22], [1.7, 2.3, 0.28], [3.3, 5.3, 0.5]];
  const BANK_AT = [0.45, 1.75, 3.35], BANK_LEN = 0.45;
  const hoopTime = (s) => BANK_AT[Math.floor(s / 4)] + (BANK_LEN * ((s % 4) + 0.6)) / 4;
  const breathAt = (t) => smoothstep(5.37, 5.47, t) * (1 - smoothstep(T_JUMP + 0.03, T_JUMP + 0.14, t));

  const spring = (u) => (u <= 0 ? 0 : 1 - Math.exp(-u * 7.5) * (Math.cos(u * 11) + 0.68 * Math.sin(u * 11)));
  const cameraPose = (t) => {
    const w = (TAU * t) / DUR;
    const push = smoothstep(0.7, 5.4, t) * (1 - smoothstep(6.0, 7.0, t));
    const whip = spring(t - (T_JUMP + 0.08)) * (1 - smoothstep(6.1, 6.95, t));
    const meet = smoothstep(6.05, 6.95, t) * (1 - smoothstep(9.5, 11.5, t));
    const ru = t - (T_JUMP + 0.06);
    const recoil = ru > 0 && ru < 1.4 ? Math.exp(-ru * 5.2) * Math.sin(ru * 12.5) * (1 - smoothstep(1.0, 1.4, ru)) : 0;
    let eye = [EYE[0] + 0.12 * Math.sin(w) - 0.28 * push, EYE[1] + 0.1 * Math.sin(2 * w + 1.0) - 0.1 * push, EYE[2] + 0.12 * Math.cos(w) - 1.05 * push];
    const arc = 3.4 * DEG * Math.sin(w + 0.4), d = v3.sub(eye, S0);
    eye = v3.add(S0, [d[0] * Math.cos(arc) + d[2] * Math.sin(arc), d[1], -d[0] * Math.sin(arc) + d[2] * Math.cos(arc)]);
    const f = dirAzEl(8.5 * whip - 0.7 * push - 18 * meet - arc / DEG, -12.0 - 0.3 * push + 1.8 * whip - 7.0 * meet);
    eye = v3.add(eye, v3.add(v3.scale(f, -7.5 * meet - 0.7 * recoil), [0, 0.6 * meet, 0]));
    return { eye, target: v3.add(eye, v3.scale(f, 12)), fov: 40 - 1.7 * push };
  };

  const EXIT = 9;
  const EXITP = v3.add(v3.sub(S0, v3.scale(FWD, EXIT)), v3.scale(UP, 1.0));
  const TN = (() => {
    const v = v3.sub(cameraPose(T_ARR + 0.5).eye, EXITP);
    return v3.norm(v3.add(FWD, v3.scale(v3.norm(v3.sub(v, v3.scale(FWD, v3.dot(v, FWD)))), 1.5)));
  })();
  const [TU, TR] = (() => {
    const u = v3.norm(v3.sub(UP, v3.scale(TN, v3.dot(UP, TN)))), r = v3.norm(v3.cross(u, TN)), a = 58 * DEG;
    return [v3.add(v3.scale(u, Math.cos(a)), v3.scale(r, Math.sin(a))), v3.sub(v3.scale(r, Math.cos(a)), v3.scale(u, Math.sin(a)))];
  })();
  const TEAR_N = 96;
  const RIPS = [
    [-2.75, -2.35, 0.85, 0.85, -0.3, -0.5, 0.03], [-1.85, -3.05, 0.45, 0.45, 0.11, 0.19, -0.02], [-1.25, -3.55, 0.55, 0.55, -0.2, -0.34, 0.02],
    [-1.4, -1.45, 0.55, 0.45, -0.17, -0.3, 0], [-0.45, -1.98, 0.45, 0.4, 0.18, 0.32, 0],
    [3.25, -1.85, 1.4, 0.68, 1.15, 0, -0.03], [3.7, -1.15, 1.0, 0.3, 0.35, 0, 0], [3.95, -0.4, 1.35, 0.55, -1.05, 0, 0.02], [4.1, 0.55, 1.0, 0.33, 0.4, 0, -0.02],
    [4.3, 1.65, 1.5, 0.68, 1.4, 0, -0.02], [4.1, 2.25, 0.9, 0.28, 0.25, 0, 0], [3.9, 2.8, 1.3, 0.5, -1.0, 0, 0.03], [3.4, 4.05, 1.2, 0.6, 1.1, 0, -0.04],
  ];
  const RIP_A = new Float32Array(RIPS.flatMap(([u, w, ru, rw]) => [u, w, 1 / ru, 1 / rw]));
  const RIP_B = new Float32Array(RIPS.flatMap((r) => [r[4], r[5], r[6], 0]));
  const unrip = (u, w, t) => {
    let x = u, y = w;
    for (let n = 0; n < 24; n++) {
      let du = 0, dw = 0;
      for (const [cu, cw, ru, rw, pu, pw, creep] of RIPS) {
        const a = (x - cu) / ru, b = (y - cw - creep * (t - 8.6)) / rw, e = Math.exp(-a * a - b * b);
        du -= pu * e; dw -= pw * e;
      }
      x = 0.3 * x + 0.7 * (u - du); y = 0.3 * y + 0.7 * (w - dw);
    }
    return [x, y];
  };

  FX.defineMaterial('warpPlate', {
    tile: 2.2, relief: 0.012,
    glsl: `
float wbox(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return max(d.x, d.y); }
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float rows = 7.0; float ry = uv.y * rows; float row = floor(ry); float fy = fract(ry);
  vec4 hr = phash(ivec2(int(row), 3), 71u);
  float n = 3.0 + floor(hr.x * 3.0);
  float cx = (uv.x + hr.y) * n; float col = floor(cx); float fx = fract(cx);
  ivec2 id = ivec2(int(mod(col, n)), int(row));
  vec4 h = phash(id, 17u);
  vec2 cell = vec2(fx, fy); vec2 csize = vec2(1.0 / n, 1.0 / rows);
  if (h.x > 0.62){ if (h.y > 0.5){ cell.x = fract(cell.x * 2.0); csize.x *= 0.5; id.x += 17 * int(step(0.5, fx)); } else { cell.y = fract(cell.y * 2.0); csize.y *= 0.5; id.y += 13 * int(step(0.5, fy)); } }
  vec4 h2 = phash(id, 29u);
  vec2 e2 = min(cell, 1.0 - cell) * csize;
  float edge = min(e2.x, e2.y);
  float seam = 1.0 - smoothstep(0.0011, 0.0026, edge);
  float lip = smoothstep(0.0026, 0.004, edge) * (1.0 - smoothstep(0.0075, 0.010, edge));
  float tone = 0.5 + (h2.x - 0.5) * 0.17;
  if (h2.y > 0.86) tone *= 0.66; else if (h2.y < 0.08) tone *= 1.16;
  vec3 c = vec3(tone) * mix(vec3(1.0, 0.985, 0.95), vec3(0.95, 0.975, 1.02), h2.z);
  float r = 0.4 + 0.16 * h2.w;
  float hgt = 0.55 + (h2.z - 0.5) * 0.12 + lip * 0.08;
  vec2 rv = vec2(uv.x * 64.0, uv.y * 64.0); vec2 rf = fract(rv) - 0.5;
  float near = 1.0 - smoothstep(0.008, 0.0105, abs(edge - 0.0085));
  float riv = near * (1.0 - smoothstep(0.14, 0.22, length(rf))) * step(0.35, phash(id, 3u).x);
  hgt += riv * 0.12; c *= 1.0 - 0.12 * riv; r -= 0.1 * riv;
  if (h.z > 0.72){
    vec2 size = vec2(0.22 + 0.2 * h.w, 0.2 + 0.2 * h2.x);
    vec2 cc = vec2(0.5) + (h2.xy - 0.5) * 0.3;
    float d = wbox(cell, cc, size) * min(csize.x, csize.y);
    float ring = 1.0 - smoothstep(0.0008, 0.002, abs(d));
    seam = max(seam, ring * 0.8);
    float inside = step(d, 0.0); c *= 1.0 - 0.06 * inside; hgt -= 0.05 * inside;
    for (int k = 0; k < 4; k++){
      vec2 s = cc + size * 0.78 * vec2((k & 1) == 0 ? -1.0 : 1.0, (k & 2) == 0 ? -1.0 : 1.0);
      float dd = length((cell - s) * csize);
      float sc = 1.0 - smoothstep(0.0022, 0.0032, dd);
      c *= 1.0 - 0.45 * sc; hgt -= 0.1 * sc;
    }
  }
  if (h.w > 0.86 && h.z < 0.5){
    float d = wbox(cell, vec2(0.5), vec2(0.28, 0.3));
    if (d < 0.0){ float sl = abs(fract(cell.y * 9.0) - 0.5); float slit = 1.0 - smoothstep(0.12, 0.22, sl); c *= 1.0 - 0.7 * slit; hgt -= 0.25 * slit; r = mix(r, 0.6, slit); }
  }
  c *= 1.0 - 0.62 * seam; hgt -= 0.32 * seam; r = mix(r, 0.72, seam);
  float streak = pfbm(uv, ivec2(3, 40), 3, 5u);
  float blot = pfbm(uv, 7, 4, 9u);
  float grime = smoothstep(0.08, 0.42, streak * 0.7 + blot * 0.6 + seam * 0.3);
  c *= 1.0 - 0.2 * grime; r += 0.1 * grime;
  float scr = smoothstep(0.62, 0.8, pvalue(uv, ivec2(6, 420), 23u)) * smoothstep(0.55, 0.75, pvalue(uv, 11, 31u));
  c = mix(c, vec3(0.62), 0.35 * scr); r -= 0.12 * scr;
  vec4 pit = pcell(uv, 90, 41u, 1.0);
  float p = step(0.86, pit.z) * (1.0 - smoothstep(0.08, 0.16, pit.x));
  c *= 1.0 - 0.35 * p; hgt -= 0.08 * p;
  c *= 1.0 + 0.06 * pfbm(uv, 64, 3, 43u);
  albedo = c; rough = r; height = hgt; ao = 1.0 - 0.45 * seam;
}`,
  });
  FX.defineMaterial('warpFoil', {
    tile: 0.9, relief: 0.05,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = pwarp(uv, 5, 0.05, 3u);
  vec4 a = pcell(w, 7, 11u, 0.95), b = pcell(pwarp(uv, 13, 0.02, 7u), 19, 13u, 0.95);
  vec2 ta = vec2(phash(ivec2(int(a.z * 1000.0), 1), 5u).x, phash(ivec2(int(a.z * 1000.0), 2), 5u).x) - 0.5;
  vec2 tb = vec2(phash(ivec2(int(b.z * 1000.0), 3), 9u).x, phash(ivec2(int(b.z * 1000.0), 4), 9u).x) - 0.5;
  vec2 pa = fract(w * 7.0) - 0.5, pb = fract(uv * 19.0) - 0.5;
  height = 0.5 + dot(ta, pa) * 0.55 + dot(tb, pb) * 0.25 + 0.12 * (a.w - 0.2) - 0.1 * (1.0 - smoothstep(0.0, 0.05, a.w));
  albedo = vec3(0.72 + 0.2 * a.z) * (0.92 + 0.16 * pvalue(uv, 40, 21u));
  rough = 0.22 + 0.16 * b.z + 0.2 * (1.0 - smoothstep(0.0, 0.04, b.w));
  ao = 0.85 + 0.15 * smoothstep(0.0, 0.12, a.w);
}`,
  });
  FX.defineMaterial('warpMech', {
    tile: 1.2, relief: 0.035,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec3 c = vec3(0.42); float hgt = 0.35, r = 0.55, occ = 0.75;
  for (int k = 0; k < 2; k++){
    ivec2 f = k == 0 ? ivec2(6, 9) : ivec2(17, 23);
    vec2 x = uv * vec2(f) + (k == 0 ? vec2(0.0) : vec2(0.37, 0.61));
    ivec2 i = ivec2(floor(x)); vec2 q = fract(x);
    vec4 h = phash(pwrap(i, f), 7u + uint(k) * 31u);
    if (h.x < 0.62){
      vec2 half_ = vec2(0.18 + 0.28 * h.y, 0.16 + 0.3 * h.z);
      vec2 d = abs(q - 0.5) - half_;
      float m = max(d.x, d.y);
      float inside = 1.0 - smoothstep(-0.015, 0.015, m);
      hgt = mix(hgt, hgt + 0.18 + 0.25 * h.w, inside);
      c = mix(c, vec3(0.3 + 0.35 * h.w), inside * 0.8);
      occ = mix(occ, 1.0, inside);
      occ *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.08, abs(m - 0.04))) * step(0.0, m);
    }
  }
  for (int k = 0; k < 3; k++){
    float y = (float(k) + 0.3 + 0.4 * phash(ivec2(k, 9), 3u).x) / 3.0;
    float d = abs(fract(uv.y - y - 0.012 * pfbm(uv, 4, 3, 51u + uint(k)) + 0.5) - 0.5);
    float pipe = 1.0 - smoothstep(0.006, 0.01, d);
    float prof = sqrt(max(1.0 - sq(d / 0.01), 0.0));
    hgt = mix(hgt, 0.78 + 0.18 * prof, pipe);
    float clampBand = step(0.85, fract(uv.x * 14.0 + float(k) * 0.3));
    c = mix(c, vec3(0.5 - 0.3 * clampBand), pipe);
    r = mix(r, 0.35, pipe);
  }
  c *= 0.9 + 0.2 * pvalue(uv, 96, 61u);
  albedo = c; rough = r; height = hgt; ao = occ;
}`,
  });

  const M = { PLATE: 0, DARK: 1, ACCENT: 2, FOIL: 3, BELL: 4, SLOT: 5, CORE: 6, RADIATOR: 7, LAMP: 8, MECH: 9, TITAN: 10, PIPE: 11 };
  const LAMPS = [
    [2.1, 0.17, 0.18, 0], [-2.1, 0.17, 0.18, 1], [0, 1.47, -2.33, 2], [0.0, -0.74, -0.7, 2],
    [-0.2, 0.72, 0.48, 3], [-0.93, 0.34, -2.28, 3], [-0.62, 0.18, 2.34, 3], [0.2, 0.72, 0.48, 3], [0.93, 0.34, -2.28, 3],
    [-0.11, 0.82, 1.56, 4], [0.11, 0.82, 1.56, 4], [-0.19, 0.09, 4.35, 4],
    [-2.065, 0.32, -3.39, 5], [-2.065, 0.32, -2.115, 5], [-2.065, 0.32, -0.835, 5], [-2.065, 0.32, -0.265, 5], [-2.0, 0.32, 0.55, 5],
    [2.065, 0.32, -3.39, 5], [2.065, 0.32, -2.115, 5], [2.065, 0.32, -0.835, 5], [2.065, 0.32, -0.265, 5], [2.0, 0.32, 0.55, 5],
    [-0.27, 0.685, -1.55, 5], [-0.27, 0.685, -0.5, 5], [-0.27, 0.685, 0.55, 5], [0.27, 0.685, -1.55, 5], [0.27, 0.685, -0.5, 5], [0.27, 0.685, 0.55, 5],
    [-0.43, 0.3, 3.0, 5], [0.43, 0.3, 3.0, 5],
  ];

  function buildShip(seed) {
    const rnd = FX.rng(seed);
    const data = [], idx = [];
    let nv = 0;
    const { add, sub, scale: mul, dot, cross, norm, len } = v3;
    const mid = (pts) => mul(pts.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / pts.length);
    const vert = (p, n, uv, mat, group, e) => {
      data.push(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1], mat, group, e[0], e[1], e[2], e[3]);
      return nv++;
    };
    const frameOf = (n) => {
      let t = sub([0, 0, 1], mul(n, n[2]));
      if (len(t) < 0.35) t = sub([1, 0, 0], mul(n, n[0]));
      t = norm(t);
      return [t, cross(n, t)];
    };
    const poly = (pts, mat, o = {}) => {
      let n = [0, 0, 0];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        n[0] += (a[1] - b[1]) * (a[2] + b[2]);
        n[1] += (a[2] - b[2]) * (a[0] + b[0]);
        n[2] += (a[0] - b[0]) * (a[1] + b[1]);
      }
      if (len(n) < 1e-9) return;
      n = norm(n);
      if (o.inside && dot(n, sub(mid(pts), o.inside)) < 0) {
        pts = pts.slice().reverse();
        n = mul(n, -1);
      }
      const [tu, tv] = frameOf(n);
      const uv = pts.map((p) => [dot(p, tu), dot(p, tv)]);
      const u0 = Math.min(...uv.map((u) => u[0])), u1 = Math.max(...uv.map((u) => u[0]));
      const w0 = Math.min(...uv.map((u) => u[1])), w1 = Math.max(...uv.map((u) => u[1]));
      const base = nv;
      pts.forEach((p, i) => vert(p, n, uv[i], mat, o.group || 0, o.wear ? [0, 0, 0, 0] : [uv[i][0] - u0, uv[i][1] - w0, u1 - u0, w1 - w0]));
      for (let i = 1; i < pts.length - 1; i++) idx.push(base, base + i, base + i + 1);
    };
    const box = (c, h, mat, o = {}) => {
      const R = o.R || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const r = Math.min(o.bevel ?? 0.022, Math.min(...h) * 0.45);
      const P = (x, y, z) => add(c, add(mul(R[0], x), add(mul(R[1], y), mul(R[2], z))));
      const [a, b, d] = h;
      const vx = (sx, sy, sz) => P(sx * a, sy * (b - r), sz * (d - r));
      const vy = (sx, sy, sz) => P(sx * (a - r), sy * b, sz * (d - r));
      const vz = (sx, sy, sz) => P(sx * (a - r), sy * (b - r), sz * d);
      const q = { inside: c, group: o.group };
      for (const s of [-1, 1]) {
        poly([vx(s, -1, -1), vx(s, 1, -1), vx(s, 1, 1), vx(s, -1, 1)], mat, q);
        poly([vy(-1, s, -1), vy(1, s, -1), vy(1, s, 1), vy(-1, s, 1)], mat, q);
        poly([vz(-1, -1, s), vz(1, -1, s), vz(1, 1, s), vz(-1, 1, s)], mat, q);
      }
      if (r <= 0.0015) return;
      const w = { inside: c, group: o.group, wear: true };
      for (const s1 of [-1, 1])
        for (const s2 of [-1, 1]) {
          poly([vx(s1, s2, -1), vx(s1, s2, 1), vy(s1, s2, 1), vy(s1, s2, -1)], mat, w);
          poly([vy(-1, s1, s2), vy(1, s1, s2), vz(1, s1, s2), vz(-1, s1, s2)], mat, w);
          poly([vx(s1, -1, s2), vx(s1, 1, s2), vz(s1, 1, s2), vz(s1, -1, s2)], mat, w);
          for (const s3 of [-1, 1]) poly([vx(s1, s2, s3), vy(s1, s2, s3), vz(s1, s2, s3)], mat, w);
        }
    };
    const loft = (rings, matOf, o = {}) => {
      for (let k = 0; k < rings.length - 1; k++) {
        const A = rings[k], B = rings[k + 1], n = A.length, inside = mid(A.concat(B));
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          poly([A[i], A[j], B[j], B[i]], matOf(k, i), { inside, group: o.group });
        }
      }
      if (o.cap0 !== false) poly(rings[0].slice(), matOf(-1, 0), { inside: mid(rings[1]) });
      if (o.cap1 !== false) poly(rings[rings.length - 1].slice(), matOf(-2, 0), { inside: mid(rings[rings.length - 2]) });
    };
    const plate = (q, u0, u1, v0, v1, th, mat, inside, group = 0) => {
      const at = (u, v) => v3.lerp(v3.lerp(q[0], q[1], u), v3.lerp(q[3], q[2], u), v);
      let n = norm(cross(sub(at(1, 0.5), at(0, 0.5)), sub(at(0.5, 1), at(0.5, 0))));
      if (dot(n, sub(mid(q), inside)) < 0) n = mul(n, -1);
      const lu = len(sub(at(1, v0), at(0, v0))) || 1, lv = len(sub(at(u0, 1), at(u0, 0))) || 1;
      const du = Math.min((th * 0.9) / lu, (u1 - u0) * 0.3), dv = Math.min((th * 0.9) / lv, (v1 - v0) * 0.3);
      const base = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)].map((p) => add(p, mul(n, -0.004)));
      const top = [at(u0 + du, v0 + dv), at(u1 - du, v0 + dv), at(u1 - du, v1 - dv), at(u0 + du, v1 - dv)].map((p) => add(p, mul(n, th)));
      const c = sub(mid(base), mul(n, 0.3));
      poly(top, mat, { inside: c, group });
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        poly([base[i], base[j], top[j], top[i]], mat, { inside: c, wear: true, group });
      }
    };
    const lathe = (prof, seg, c, mat, o = {}) => {
      const R = o.R || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const P = (r, z, a) => add(c, add(mul(R[0], r * Math.cos(a)), add(mul(R[1], r * Math.sin(a)), mul(R[2], z))));
      for (let k = 0; k < prof.length - 1; k++) {
        const [r0, z0] = prof[k], [r1, z1] = prof[k + 1];
        let nr = z1 - z0, nz = -(r1 - r0);
        const l = Math.hypot(nr, nz) || 1;
        nr /= l;
        nz /= l;
        const flip = Math.abs(nr) > 0.15 ? (nr * (o.inward ? -1 : 1) >= 0 ? 1 : -1) : ((o.endSign ?? 1) * nz >= 0 ? 1 : -1);
        const N = (a) => norm(add(add(mul(R[0], nr * Math.cos(a) * flip), mul(R[1], nr * Math.sin(a) * flip)), mul(R[2], nz * flip)));
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
          const base = nv;
          const e = o.wear ? [0, 0, 0, 0] : [0.5, 0.5, 1, 1];
          vert(P(r0, z0, a0), N(a0), [z0, a0 * r0], mat, o.group || 0, e);
          vert(P(r0, z0, a1), N(a1), [z0, a1 * r0], mat, o.group || 0, e);
          vert(P(r1, z1, a1), N(a1), [z1, a1 * r1], mat, o.group || 0, e);
          vert(P(r1, z1, a0), N(a0), [z1, a0 * r1], mat, o.group || 0, e);
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    };
    const tube = (pts, r, sides, mat, o = {}) => {
      let prevRing = null, dist = 0;
      for (let k = 0; k < pts.length; k++) {
        const d = norm(sub(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]));
        const [a, b] = frameOf(d);
        if (k) dist += len(sub(pts[k], pts[k - 1]));
        const ring = [];
        for (let i = 0; i <= sides; i++) {
          const ang = (i / sides) * TAU;
          const n = add(mul(a, Math.cos(ang)), mul(b, Math.sin(ang)));
          ring.push(vert(add(pts[k], mul(n, r)), n, [dist, ang * r], mat, o.group || 0, [0.5, 0.5, 1, 1]));
        }
        if (prevRing) for (let i = 0; i < sides; i++) idx.push(prevRing[i], prevRing[i + 1], ring[i + 1], prevRing[i], ring[i + 1], ring[i]);
        prevRing = ring;
      }
    };
    const slab = (o0, au, av, outline, th, mat, o = {}) => {
      const w = norm(cross(au, av));
      const cu = outline.reduce((s, p) => s + p[0], 0) / outline.length, cv = outline.reduce((s, p) => s + p[1], 0) / outline.length;
      const P = (u, v, h) => add(o0, add(mul(au, u), add(mul(av, v), mul(w, h))));
      const b = o.bevel ?? Math.min(th * 0.35, 0.028);
      const ins = ([u, v]) => [u + Math.sign(cu - u) * Math.min(b * 1.3, Math.abs(cu - u)), v + Math.sign(cv - v) * Math.min(b * 1.3, Math.abs(cv - v))];
      const inside = P(cu, cv, 0), g = o.group || 0;
      poly(outline.map((p) => P(...ins(p), th / 2)), mat, { inside, group: g });
      poly(outline.map((p) => P(...ins(p), -th / 2)), mat, { inside, group: g });
      for (let i = 0; i < outline.length; i++) {
        const p = outline[i], q = outline[(i + 1) % outline.length];
        const pi = ins(p), qi = ins(q);
        for (const s of [1, -1]) poly([P(...pi, (s * th) / 2), P(...qi, (s * th) / 2), P(...q, s * (th / 2 - b)), P(...p, s * (th / 2 - b))], mat, { inside, wear: true, group: g });
        poly([P(...p, th / 2 - b), P(...q, th / 2 - b), P(...q, -th / 2 + b), P(...p, -th / 2 + b)], o.edgeMat ?? mat, { inside, group: g });
      }
    };
    const fin = (o0, au, av, r0, r1, t1, t0, o = {}) => {
      const w = norm(cross(au, av)), P = (q, h = 0) => add(o0, add(mul(au, q[0]), add(mul(av, q[1]), mul(w, h))));
      const mixq = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      const th = o.th ?? 0.05, mat = o.mat ?? M.PLATE;
      const r0f = mixq(r0, r1, 0.24), t0f = mixq(t0, t1, 0.3);
      slab(o0, au, av, [r0f, r1, t1, t0f], th, mat, { edgeMat: M.TITAN, bevel: th * 0.3 });
      const gap = (q) => [q[0] - 0.024, q[1]];
      slab(o0, au, av, [mixq(r0, t0, 0.07), gap(mixq(r0f, t0f, 0.07)), gap(mixq(r0f, t0f, 0.9)), mixq(r0, t0, 0.9)], th * 0.42, M.DARK, { edgeMat: M.TITAN, bevel: th * 0.1 });
      for (const k of [0.22, 0.72]) box(P([mixq(r0f, t0f, k)[0] - 0.012, mixq(r0f, t0f, k)[1]]), [0.012, 0.022, 0.022], M.MECH, { R: [au, av, w], bevel: 0.004 });
      tube([P(r1), P(t1)], th * 0.6, 8, M.TITAN);
      for (const k of [0.36, 0.68]) slab(o0, au, av, [mixq(r0f, t0f, k - 0.018), mixq(r1, t1, k - 0.018), mixq(r1, t1, k + 0.018), mixq(r0f, t0f, k + 0.018)], th + 0.02, M.TITAN, { bevel: 0.006 });
      const mid_ = mixq(r0, r1, 0.55), L = Math.abs(r1[0] - r0[0]);
      box(P([mid_[0], mid_[1] + 0.022]), [L * 0.46, 0.04, th * 1.15], M.MECH, { R: [au, av, w], bevel: 0.024 });
      for (let i = 0; i < 5; i++) for (const side of [1, -1]) box(P([lerp(r0[0], r1[0], 0.18 + 0.16 * i), r0[1] + 0.045], side * th * 1.18), [0.011, 0.009, 0.005], M.DARK, { R: [au, av, w], bevel: 0.002 });
      const t = mixq(t0, t1, 0.5), lt = Math.max(Math.abs(t1[0] - t0[0]), 0.1);
      tube([P([t[0] - lt * 0.62, t[1]]), P([t[0] + lt * 0.62, t[1]])], th * 0.62, 10, M.MECH);
      box(P([t[0] + lt * 0.66, t[1]]), [0.016, 0.016, 0.016], M.LAMP, { R: [au, av, w], bevel: 0.006, group: o.lamp ?? 4 });
    };
    const greeble = (c, au, av, n, hu, hv, count, o = {}) => {
      for (let i = 0; i < count; i++) {
        const p = add(c, add(mul(au, (rnd() * 2 - 1) * hu), mul(av, (rnd() * 2 - 1) * hv)));
        const s = 0.018 + rnd() * rnd() * (o.size || 0.07);
        const mat = [M.MECH, M.DARK, M.TITAN, M.MECH, M.PLATE][Math.floor(rnd() * 5)];
        const hh = 0.01 + rnd() * (o.height || 0.04);
        const round = rnd() < 0.2;
        const wa = round ? 0 : 0.5 + rnd(), wb = round ? 0 : 0.35 + rnd() * 0.6;
        if (o.avoid && o.avoid.some(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) < r + s * 1.2)) continue;
        if (round) {
          lathe([[s * 0.7, -0.005], [s * 0.7, hh], [s * 0.45, hh + 0.008], [0, hh + 0.008]], 10, p, mat, { R: [au, av, n], endSign: 1 });
        } else {
          box(add(p, mul(n, hh * 0.5)), [s * wa, s * wb, hh * 0.5 + 0.003], mat, { R: [au, av, n], bevel: 0.007 });
        }
      }
    };

    const hullRing = (z, w, ht, hb, y = 0) =>
      [[0.42 * w, ht], [0.82 * w, 0.66 * ht], [w, 0.2 * ht], [w, -0.3 * hb], [0.74 * w, -0.8 * hb], [0.36 * w, -hb], [-0.36 * w, -hb], [-0.74 * w, -0.8 * hb], [-w, -0.3 * hb], [-w, 0.2 * ht], [-0.82 * w, 0.66 * ht], [-0.42 * w, ht]].map(([x, yy]) => [x, yy + y, z]);
    const HS = [[-3.3, 0.7, 0.46, 0.42], [-2.95, 0.86, 0.58, 0.55], [-1.62, 0.84, 0.56, 0.55], [-1.38, 0.54, 0.4, 0.38], [0.18, 0.54, 0.4, 0.38], [0.46, 0.78, 0.52, 0.46], [1.85, 0.73, 0.5, 0.42], [2.25, 0.52, 0.36, 0.3], [3.55, 0.42, 0.28, 0.23], [4.3, 0.25, 0.17, 0.14], [4.72, 0.11, 0.08, 0.07]];
    const rings = HS.map((s) => hullRing(...s));
    loft(rings, (k, i) => {
      if (k === -1) return M.DARK;
      if (k === -2) return M.DARK;
      if (k === 3) return M.DARK;
      if (i === 5 || i === 4 || i === 6) return M.DARK;
      if (k === 9) return M.DARK;
      return M.PLATE;
    });
    const bigK = [1, 5, 7, 0, 2, 4, 6, 8];
    for (const k of bigK) {
      const A = rings[k], B = rings[k + 1], inside = mid(A.concat(B));
      for (let i = 0; i < 12; i++) {
        if (i === 5) continue;
        const j = (i + 1) % 12;
        const q = [A[i], A[j], B[j], B[i]];
        const big = k === 1 || k === 5 || k === 7;
        const n = big ? (rnd() < 0.8 ? 1 : 0) + (rnd() < 0.35 ? 1 : 0) : rnd() < 0.45 ? 1 : 0;
        for (let m = 0; m < n; m++) {
          const u0 = 0.06 + rnd() * 0.3, u1 = u0 + 0.3 + rnd() * (0.9 - u0 - 0.3 > 0 ? 0.9 - u0 - 0.3 : 0.05);
          const v0 = 0.05 + rnd() * 0.45, v1 = v0 + 0.18 + rnd() * Math.max(0.05, 0.93 - v0 - 0.18);
          const mat = rnd() < 0.16 ? M.DARK : M.PLATE;
          plate(q, u0, Math.min(u1, 0.95), v0, Math.min(v1, 0.95), 0.012 + rnd() * 0.022, mat, inside);
        }
      }
    }
    for (const [k, v0, v1] of [[5, 0.72, 0.9], [1, 0.08, 0.2]]) {
      const A = rings[k], B = rings[k + 1], inside = mid(A.concat(B));
      for (const i of [0, 1, 2, 8, 9, 10, 11]) plate([A[i], A[(i + 1) % 12], B[(i + 1) % 12], B[i]], 0.0, 1.0, v0, v1, 0.04, M.ACCENT, inside);
    }
    {
      const A = rings[7], B = rings[8], inside = mid(A.concat(B));
      for (const i of [1, 2, 8, 9]) plate([A[i], A[(i + 1) % 12], B[(i + 1) % 12], B[i]], 0.0, 1.0, 0.56, 0.62, 0.034, M.TITAN, inside);
    }

    for (const sx of [-1, 1]) {
      const n = [sx, 0, 0], au = [0, 0, 1], av = [0, 1, 0];
      box([sx * 0.842, -0.05, -2.29], [0.012, 0.13, 0.6], M.DARK, { bevel: 0.004 });
      greeble([sx * 0.853, -0.05, -2.29], au, av, n, 0.56, 0.1, 46, { size: 0.055, height: 0.045 });
      tube([[sx * 0.89, 0.015, -2.9], [sx * 0.89, 0.015, -1.9], [sx * 0.86, -0.02, -1.66], [sx * 0.86, -0.03, -1.58]], 0.018, 7, M.PIPE);
      tube([[sx * 0.885, -0.1, -2.85], [sx * 0.885, -0.1, -2.0], [sx * 0.885, -0.12, -1.7]], 0.012, 6, M.TITAN);
      box([sx * 0.772, -0.06, 1.15], [0.012, 0.09, 0.48], M.DARK, { bevel: 0.004 });
      greeble([sx * 0.783, -0.06, 1.15], au, av, n, 0.44, 0.07, 26, { size: 0.045, height: 0.035 });
      box([sx * 0.455, -0.03, 2.95], [0.01, 0.055, 0.5], M.DARK, { bevel: 0.003 });
      greeble([sx * 0.463, -0.03, 2.95], au, av, n, 0.46, 0.04, 18, { size: 0.03, height: 0.022 });
    }

    const tank = (c, r, z0, z1) => {
      lathe([[0, z0 - r * 0.55], [r * 0.55, z0 - r * 0.45], [r * 0.85, z0 - r * 0.22], [r, z0], [r, z1], [r * 0.85, z1 + r * 0.22], [r * 0.55, z1 + r * 0.45], [0, z1 + r * 0.55]], 28, c, M.FOIL, { endSign: 1 });
      for (const z of [z0 + 0.12, (z0 + z1) / 2, z1 - 0.12]) lathe([[r + 0.004, z - 0.028], [r + 0.024, z - 0.02], [r + 0.024, z + 0.02], [r + 0.004, z + 0.028]], 28, c, M.TITAN, {});
    };
    tank([-0.6, -0.1, 0], 0.22, -1.08, -0.1);
    tank([0.6, -0.1, 0], 0.22, -1.08, -0.1);
    tank([0, -0.46, 0], 0.17, -1.06, -0.14);
    tank([-0.36, 0.3, 0], 0.11, -1.04, -0.16);
    tank([0.36, 0.3, 0], 0.11, -1.04, -0.16);
    for (const sx of [-1, 1]) {
      box([sx * 0.56, 0.11, -0.6], [0.05, 0.03, 0.62], M.DARK);
      tube([[sx * 0.55, -0.34, -1.36], [sx * 0.6, -0.35, -1.0], [sx * 0.55, -0.33, -0.3], [sx * 0.5, -0.3, 0.3]], 0.026, 8, M.PIPE);
      tube([[sx * 0.82, -0.16, -1.55], [sx * 0.7, -0.33, -1.35], [sx * 0.66, -0.33, -0.55], [sx * 0.66, -0.2, -0.2], [sx * 0.62, -0.18, 0.4]], 0.014, 6, M.TITAN);
      greeble([sx * 0.55, 0.0, -0.6], [0, 0, 1], [0, 1, 0], [sx, 0, 0], 0.7, 0.3, 14, { size: 0.05, height: 0.03 });
    }

    const deckRing = (z, w, y0, y1) => [[w, y0], [w * 0.82, y1], [w * 0.3, y1 + 0.012], [-w * 0.3, y1 + 0.012], [-w * 0.82, y1], [-w, y0]].map(([x, y]) => [x, y, z]);
    loft([deckRing(-2.82, 0.22, 0.45, 0.6), deckRing(-2.55, 0.34, 0.4, 0.68), deckRing(1.3, 0.3, 0.38, 0.67), deckRing(1.8, 0.17, 0.4, 0.58)], (k, i) => (i === 2 ? M.DARK : M.PLATE));
    for (const sx of [-1, 1]) {
      box([sx * 0.4, 0.55, -1.95], [0.07, 0.025, 0.55], M.DARK);
      tube([[sx * 0.33, 0.62, -2.6], [sx * 0.33, 0.62, -0.2], [sx * 0.29, 0.66, 0.2], [sx * 0.29, 0.66, 1.1]], 0.016, 7, M.PIPE);
      for (let z = -2.4; z < 1.2; z += 0.45) box([sx * 0.31, 0.63, z], [0.035, 0.022, 0.03], M.TITAN, { bevel: 0.006 });
    }
    for (let i = 0; i < 9; i++) {
      const z = -2.4 + i * 0.36 + rnd() * 0.08;
      if (Math.abs(z + 2.1) < 0.28 || (z > 0.6 && z < 1.6)) continue;
      box([0, 0.69, z], [0.1 + rnd() * 0.07, 0.014 + rnd() * 0.02, 0.09 + rnd() * 0.07], rnd() < 0.3 ? M.DARK : M.PLATE, { bevel: 0.01 });
    }
    greeble([0, 0.68, -0.6], [1, 0, 0], [0, 0, 1], [0, 1, 0], 0.2, 1.6, 40, { size: 0.045, height: 0.035 });
    box([0, 0.73, 1.12], [0.19, 0.085, 0.36], M.PLATE, { bevel: 0.05 });
    box([0, 0.83, 1.02], [0.12, 0.035, 0.2], M.DARK, { bevel: 0.02 });
    box([0, 0.75, 1.52], [0.14, 0.06, 0.07], M.DARK, { bevel: 0.02 });
    for (const sx of [-1, 1]) {
      lathe([[0.052, 0], [0.052, 0.045], [0.034, 0.055], [0.034, 0.02]], 16, [sx * 0.11, 0.8, 1.55], M.TITAN, { endSign: 1 });
      box([sx * 0.2, 0.73, 1.0], [0.02, 0.05, 0.22], M.ACCENT, { bevel: 0.008 });
    }
    fin([0, 0, 0], [0, 0, 1], [0, 1, 0], [-2.46, 0.66], [-1.95, 0.66], [-2.28, 1.4], [-2.43, 1.4], { th: 0.045, mat: M.TITAN, lamp: 4 });
    slab([0, 0, 0], [0, 0, 1], [0, 1, 0], [[-2.55, 0.66], [-2.45, 0.66], [-2.62, 1.02], [-2.68, 1.02]], 0.025, M.DARK, {});
    tube([[0.18, 0.66, -2.6], [0.22, 1.2, -2.9]], 0.007, 5, M.TITAN);
    tube([[-0.18, 0.66, -2.6], [-0.22, 1.05, -2.82]], 0.006, 5, M.TITAN);

    box([0, -0.6, -2.15], [0.2, 0.1, 0.72], M.DARK, { bevel: 0.05 });
    box([0, -0.53, 1.1], [0.16, 0.07, 0.62], M.PLATE, { bevel: 0.04 });
    for (let i = 0; i < 6; i++) box([0, -0.7, -2.7 + i * 0.22], [0.16, 0.018, 0.06], M.TITAN, { bevel: 0.006 });
    greeble([0, -0.6, 1.1], [1, 0, 0], [0, 0, 1], [0, -1, 0], 0.13, 0.55, 16, { size: 0.04, height: 0.09 });

    for (const sx of [-1, 1]) {
      const out = norm([sx * 0.86, -0.52, 0]);
      const o0 = [sx * 0.66, -0.34, 0];
      const rootZ = [[-2.95, -2.6], [-2.5, -2.15], [-2.05, -1.7]], tipZ = [[-3.17, -2.91], [-2.83, -2.57], [-2.49, -2.23]];
      for (let k = 0; k < 3; k++) {
        const [r0, r1] = rootZ[k], [t0, t1] = tipZ[k];
        const group = 50 + k + (sx > 0 ? 0 : 3);
        slab(o0, [0, 0, 1], out, [[r0, 0.05], [r1, 0.05], [t1, 1.3], [t0, 1.3]], 0.034, M.RADIATOR, { edgeMat: M.TITAN, bevel: 0.01, group });
        tube([add(o0, add([0, 0, r1 - 0.02], mul(out, 0.07))), add(o0, add([0, 0, t1 - 0.02], mul(out, 1.31)))], 0.017, 7, M.TITAN, { group });
        tube([add(o0, add([0, 0, t1 + 0.01], mul(out, 1.33))), add(o0, add([0, 0, t0 - 0.01], mul(out, 1.33)))], 0.022, 7, M.TITAN, { group });
      }
      tube([add(o0, [0, 0.03, -3.0]), add(o0, [0, 0.03, -1.62])], 0.035, 8, M.PIPE);
    }

    const nacRing = (cx, z, w, h) => [[w * 0.45, h], [w, h * 0.45], [w, -h * 0.45], [w * 0.45, -h], [-w * 0.45, -h], [-w, -h * 0.45], [-w, h * 0.45], [-w * 0.45, h]].map(([x, y]) => [cx + x, 0.16 + y, z]);
    for (const sx of [-1, 1]) {
      const cx = sx * 1.75;
      const NS = [[-4.22, 0.2], [-4.02, 0.28], [-3.72, 0.31], [0.34, 0.31], [0.62, 0.27], [0.8, 0.2]];
      loft(NS.map(([z, w]) => nacRing(cx, z, w, w * 1.08)), (k, i) => (k === 0 || k === 4 ? [M.TITAN, M.MECH, M.DARK, M.MECH][i % 4] : k === 1 && i % 2 === 1 ? M.DARK : i === 3 || i === 4 ? M.DARK : M.PLATE), { cap0: false, cap1: false });
      for (const [z, w] of [[-4.12, 0.243], [-3.87, 0.296], [0.48, 0.291]]) {
        loft([nacRing(cx, z - 0.018, w, w * 1.08), nacRing(cx, z - 0.012, w + 0.022, (w + 0.022) * 1.08), nacRing(cx, z + 0.012, w + 0.022, (w + 0.022) * 1.08), nacRing(cx, z + 0.018, w, w * 1.08)], () => M.TITAN, { cap0: false, cap1: false });
      }
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * TAU, dir = [Math.cos(ang), Math.sin(ang), 0], rr = 0.282;
        box([cx + dir[0] * rr, 0.16 + dir[1] * rr * 1.06, -3.99], [0.008, 0.028, 0.13], i % 2 ? M.DARK : M.TITAN, { bevel: 0.004, R: [[-dir[1], dir[0], 0], dir, [0, 0, 1]] });
      }
      for (const [z0, z1, z2] of [[0.8, 0.82, 0.48], [-4.22, -4.24, -3.95]]) {
        const lip = nacRing(cx, z0, 0.2, 0.216), inner = nacRing(cx, z1, 0.155, 0.168), back = nacRing(cx, z2, 0.13, 0.142);
        const cz = [cx, 0.16, (z0 + z2) / 2];
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          poly([lip[i], lip[j], inner[j], inner[i]], M.TITAN, { inside: cz, wear: true });
          poly([inner[i], inner[j], back[j], back[i]], M.DARK, { inside: add(inner[i], sub(inner[i], cz)) });
        }
        poly(back.slice(), M.CORE, { inside: [cx, 0.16, z2 + (z2 - z0)], group: z0 > 0 ? 1 : 2 });
      }
      for (const [px, py, hx, hy] of [[cx + 0.311, 0.16, 0.012, 0.085], [cx - 0.311, 0.16, 0.012, 0.085], [cx, 0.16 + 0.336, 0.075, 0.012]]) {
        box([px, py, -1.7], [hx, hy, 1.92], M.DARK, { bevel: 0.006 });
        const out = [px - cx, py - 0.16, 0], on = norm(out);
        for (let s = 0; s < 12; s++) {
          const front = s === 0 ? 0.2 : HZ[s - 1] - 0.05, back = HZ[s] + 0.05;
          const z = (front + back) / 2, half = Math.min(0.165, (front - back) / 2 - 0.004);
          box(add([px, py, z], mul(on, 0.016)), [hx > hy ? hx * 0.66 : 0.006, hy > hx ? hy * 0.66 : 0.006, half], M.SLOT, { bevel: 0.002, group: s });
        }
      }
      for (let s = 0; s < 12; s++) {
        const z = HZ[s], k = HK[s];
        const prof = [[-0.05, 0.306], [-0.044, 0.338], [-0.033, 0.346], [-0.017, 0.346], [-0.012, 0.328], [0.012, 0.328], [0.017, 0.346], [0.033, 0.346], [0.044, 0.338], [0.05, 0.306]];
        loft(prof.map(([dz, w]) => nacRing(cx, z + dz * k, w, w * 1.08)), (i) => (i >= 3 && i <= 5 ? M.SLOT : M.TITAN), { cap0: false, cap1: false, group: 30 + s });
      }
      for (const [zc, half] of [[0.29, 0.075], [-1.2, 0.165], [-2.47, 0.165], [-3.76, 0.085]]) {
        const prof = [[-half, 0.31], [-half + 0.014, 0.405], [-half * 0.55, 0.428], [-half * 0.45, 0.398], [-half * 0.3, 0.428], [half * 0.3, 0.428], [half * 0.45, 0.398], [half * 0.55, 0.428], [half - 0.014, 0.405], [half, 0.31]];
        loft(prof.map(([dz, w]) => nacRing(cx, zc + dz, w, w * 1.06)), (k) => (k === 2 || k === 6 ? M.MECH : k === 3 || k === 5 ? M.DARK : k === 4 ? M.PLATE : M.TITAN), { cap0: false, cap1: false });
        for (let i = 0; i < 8; i++) {
          const ang = (i + 0.5) / 8 * TAU, dir = [Math.cos(ang), Math.sin(ang), 0];
          box([cx + dir[0] * 0.43, 0.16 + dir[1] * 0.456, zc], [0.03, 0.02, half * 0.26], M.DARK, { bevel: 0.006, R: [[-dir[1], dir[0], 0], dir, [0, 0, 1]] });
        }
        box([cx + sx * 0.13, 0.16 + 0.448, zc], [0.075, 0.04, half * 0.7], M.PLATE, { bevel: 0.014 });
        box([cx + sx * 0.13, 0.16 + 0.492, zc - 0.012], [0.035, 0.012, half * 0.4], M.ACCENT, { bevel: 0.004 });
        if (half > 0.12) {
          for (const dz of [-half * 0.72, half * 0.72]) loft([nacRing(cx, zc + dz - 0.012, 0.432, 0.458), nacRing(cx, zc + dz + 0.012, 0.432, 0.458)], () => M.ACCENT, { cap0: false, cap1: false });
        }
      }
      for (const [ang, r, mat, rad] of [[42, 0.418, M.PIPE, 0.018], [31, 0.428, M.TITAN, 0.009], [-138, 0.42, M.PIPE, 0.015], [-52, 0.425, M.DARK, 0.022]]) {
        const a0 = (sx > 0 ? ang : 180 - ang) * DEG, run = [];
        for (let z = 0.3; z > -3.82; z -= 0.14) {
          const sag = 0.008 * Math.sin(z * 9.1 + ang) + 0.012 * FX.noise1(z * 2.7, ang + 200);
          run.push([cx + Math.cos(a0) * (r + sag), 0.16 + Math.sin(a0) * (r + sag) * 1.04, z]);
        }
        tube(run, rad, 6, mat);
      }
      for (let s = 0; s < 11; s += 2) {
        const z = (HZ[s] + HZ[s + 1]) / 2;
        const a0 = (sx > 0 ? 42 : 138) * DEG;
        box([cx + Math.cos(a0) * 0.41, 0.16 + Math.sin(a0) * 0.425, z], [0.03, 0.03, 0.022], M.TITAN, { bevel: 0.006 });
        if (rnd() < 0.6) box([cx - sx * 0.33, 0.16 - 0.2 - rnd() * 0.04, z], [0.05, 0.06 + rnd() * 0.03, 0.08], rnd() < 0.5 ? M.MECH : M.DARK, { bevel: 0.014 });
      }
      for (let z = -3.55; z < 0.1; z += 0.52) {
        for (const [a, b] of [[0, 1], [6, 7], [3, 2]]) {
          const A = nacRing(cx, z, 0.31, 0.335), B = nacRing(cx, z + 0.46, 0.31, 0.335);
          if (rnd() < 0.75) plate([A[a], A[b], B[b], B[a]], 0.08, 0.92, 0.03 + rnd() * 0.2, 0.75 + rnd() * 0.22, 0.012 + rnd() * 0.012, rnd() < 0.18 ? M.DARK : M.PLATE, [cx, 0.16, z + 0.23]);
        }
      }
      for (const [a, b] of [[0, 1], [6, 7]]) {
        const A = nacRing(cx, 0.08, 0.31, 0.335), B = nacRing(cx, 0.32, 0.31, 0.335);
        plate([A[a], A[b], B[b], B[a]], 0, 1, 0, 1, 0.022, M.ACCENT, [cx, 0.16, 0.2]);
      }
      fin([cx, 0, 0], [0, 0, 1], norm([sx * 0.25, 1, 0]), [-4.02, 0.47], [-2.98, 0.47], [-3.71, 1.04], [-4.04, 1.04], { th: 0.055, lamp: sx > 0 ? 0 : 1 });
      box([sx * 2.08, 0.17, 0.18], [0.03, 0.04, 0.09], M.DARK);
      for (let i = 0; i < 4; i++) lathe([[0.05, 0], [0.05, 0.03], [0.032, 0.04], [0, 0.04]], 12, [cx, 0.16 - 0.335, -3.1 + i * 0.9], M.MECH, { R: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], endSign: 1 });

      const root = [sx * 0.76, -0.02, 0], tip = [sx * 1.45, 0.16, 0];
      const across = norm(sub(tip, root)), span = len(sub(tip, root));
      slab(root, [0, 0, 1], across, [[-2.9, 0], [-1.45, 0], [-2.25, span], [-3.2, span]], 0.13, M.PLATE, { edgeMat: M.TITAN });
      tube([add(root, [0, 0.02, -1.43]), add(tip, [0, 0.02, -2.22])], 0.032, 8, M.SLOT, { group: 20 });
      for (let i = 1; i < 4; i++) {
        const u = i / 4;
        box(add(v3.lerp(root, tip, u), [0, 0.02, lerp(-1.43, -2.22, u)]), [0.03, 0.045, 0.045], M.DARK, { bevel: 0.008 });
      }
      tube([add(root, [0, -0.06, -2.6]), add(tip, [0, -0.06, -2.95])], 0.02, 6, M.PIPE);
    }

    const bell = (c, r0, r1, len_) => {
      const prof = [[r0, 0], [r0 * 1.06, -len_ * 0.06], [lerp(r0, r1, 0.45), -len_ * 0.3], [lerp(r0, r1, 0.78), -len_ * 0.62], [r1, -len_]];
      lathe(prof, 40, c, M.BELL, {});
      const inner = [[r0 * 0.46, -0.02], [r0 * 0.5, -0.06], [r0 * 0.72, -len_ * 0.16], [lerp(r0, r1, 0.45) * 0.9, -len_ * 0.33], [lerp(r0, r1, 0.78) * 0.92, -len_ * 0.63], [r1 * 0.93, -len_]];
      lathe(inner, 40, c, M.CORE, { inward: true, group: 0 });
      lathe([[r0 * 0.46, -0.02], [0, -0.02]], 40, c, M.CORE, { endSign: -1, group: 3 });
      lathe([[r1 * 0.93, -len_], [r1, -len_]], 40, c, M.DARK, { endSign: -1 });
      lathe([[r1 * 0.9, -len_], [r1 * 1.03, -len_ - 0.012], [r1 * 1.05, -len_ + 0.022], [r1, -len_ + 0.035]], 40, c, M.TITAN, { endSign: -1 });
      const outerR = (u) => { let i = 1; while (i < prof.length - 1 && -prof[i][1] < u * len_) i++; const [ra, za] = prof[i - 1], [rb, zb] = prof[i]; return lerp(ra, rb, (-u * len_ - za) / (zb - za)); };
      for (const u of [0.22, 0.5, 0.8]) {
        const du = 0.022 / len_, rt = outerR(u) + 0.018;
        lathe([[outerR(u - du) - 0.003, -len_ * u + 0.022], [rt, -len_ * u + 0.012], [rt, -len_ * u - 0.012], [outerR(u + du) - 0.003, -len_ * u - 0.022]], 40, c, M.TITAN, {});
      }
      lathe([[r0 * 1.5, 0.02], [r0 * 1.5, -0.07], [r0 * 1.1, -0.09]], 24, c, M.MECH, {});
    };
    bell([0, 0.04, -3.3], 0.15, 0.37, 0.78);
    bell([0.58, -0.3, -3.3], 0.095, 0.23, 0.6);
    bell([-0.58, -0.3, -3.3], 0.095, 0.23, 0.6);
    greeble([0, 0.05, -3.31], [1, 0, 0], [0, 1, 0], [0, 0, -1], 0.62, 0.34, 34, { size: 0.06, height: 0.06, avoid: [[0, 0.04, 0.17], [0.58, -0.3, 0.11], [-0.58, -0.3, 0.11]] });
    for (const sx of [-1, 1]) tube([[sx * 0.3, 0.36, -3.3], [sx * 0.46, 0.3, -3.5], [sx * 0.6, 0.0, -3.5], [sx * 0.58, -0.16, -3.42]], 0.025, 8, M.PIPE);

    for (const [x, y, z] of [[-0.47, 0.2, 3.0], [0.47, 0.2, 3.0], [-0.9, 0.33, -2.62], [0.9, 0.33, -2.62], [-0.34, -0.33, 2.7], [0.34, -0.33, 2.7]]) {
      box([x, y, z], [0.055, 0.05, 0.1], M.TITAN, { bevel: 0.015 });
      for (const d of [[Math.sign(x), 0, 0], [0, Math.sign(y), 0]]) {
        const [a, b] = frameOf(d);
        lathe([[0.018, 0.04], [0.032, 0.085], [0.024, 0.085], [0.012, 0.05]], 10, [x, y, z], M.DARK, { R: [a, b, d], endSign: 1 });
      }
    }

    box([0, 0.085, 4.42], [0.09, 0.022, 0.2], M.DARK, { bevel: 0.01 });
    box([0, 0, 4.73], [0.05, 0.035, 0.04], M.TITAN, { bevel: 0.015 });
    tube([[0, 0, 4.74], [0, 0, 5.12]], 0.027, 8, M.TITAN);
    tube([[0, 0, 5.12], [0, 0, 5.52]], 0.018, 7, M.PLATE);
    tube([[0.07, -0.04, 4.62], [0.12, -0.07, 5.15]], 0.014, 6, M.TITAN);
    tube([[-0.07, -0.04, 4.62], [-0.12, -0.07, 5.15]], 0.014, 6, M.TITAN);
    for (const z of [4.95, 5.14]) box([0, 0, z], [0.036, 0.036, 0.016], M.DARK, { bevel: 0.006 });
    for (const sx of [-1, 1]) {
      slab([sx * 0.2, -0.02, 0], norm([sx, 0, 0]), [0, 0, 1], [[0, 3.3], [0.42, 3.45], [0.3, 3.95], [0, 4.15]], 0.04, M.PLATE, { edgeMat: M.TITAN });
      greeble([sx * 0.3, 0.2, 2.9], [0, 0, 1], norm([-sx * 0.55, 0.83, 0]), norm([sx * 0.83, 0.55, 0]), 0.5, 0.07, 12, { size: 0.035, height: 0.025 });
    }

    {
      tube([[0, 0.66, 0.25], [0, 0.9, 0.25]], 0.022, 8, M.TITAN);
      box([0, 0.69, 0.25], [0.07, 0.025, 0.07], M.DARK, { bevel: 0.01 });
      const c = [0, 0.915, 0.25], ax = norm([0, 0.78, 0.62]), R = [[1, 0, 0], cross(ax, [1, 0, 0]), ax];
      lathe([[0.02, -0.004], [0.08, 0.012], [0.135, 0.038], [0.17, 0.07]], 28, c, M.PLATE, { R, endSign: -1, group: 56 });
      lathe([[0.17, 0.07], [0.162, 0.069], [0.128, 0.042], [0.076, 0.019], [0, 0.008]], 28, c, M.TITAN, { R, inward: true, endSign: 1, group: 56 });
      tube([c, add(c, mul(ax, 0.11))], 0.006, 5, M.DARK, { group: 56 });
      box(add(c, mul(ax, 0.115)), [0.018, 0.018, 0.014], M.DARK, { bevel: 0.005, R, group: 56 });
    }

    for (const [x, y, z, g] of LAMPS) {
      const R = g === 4 ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : Math.abs(x) > 1.5 ? [[0, 1, 0], [0, 0, 1], [Math.sign(x), 0, 0]] : [[0, 0, 1], [1, 0, 0], [0, y < 0 ? -1 : 1, 0]];
      const k = y > 0.3 && Math.abs(x) < 1.5 ? 0.5 : 1;
      lathe([[0.026 * k, -0.012], [0.026 * k, 0.006 * k], [0.017 * k, 0.022 * k], [0, 0.028 * k]], 10, [x, y, z], M.LAMP, { R, group: g, endSign: 1 });
      if (k < 1) lathe([[0.023, -0.012], [0.023, 0.006], [0.015, 0.008]], 12, [x, y, z], M.DARK, { R, endSign: 1 });
    }

    {
      const F = 14, MAXZ = 0.3, mids = new Map(), out = [], stack = [];
      const midV = (a, b) => {
        const key = a < b ? a * 1048576 + b : b * 1048576 + a;
        let m = mids.get(key);
        if (m === undefined) {
          for (let k = 0; k < F; k++) data.push((data[a * F + k] + data[b * F + k]) / 2);
          m = nv++;
          mids.set(key, m);
        }
        return m;
      };
      for (let i = idx.length - 3; i >= 0; i -= 3) stack.push(idx[i], idx[i + 1], idx[i + 2]);
      while (stack.length) {
        const c0 = stack.pop(), b0 = stack.pop(), a0 = stack.pop();
        const tri = [a0, b0, c0];
        let best = -1, span = MAXZ;
        for (let k = 0; k < 3; k++) {
          const d = Math.abs(data[tri[k] * F + 2] - data[tri[(k + 1) % 3] * F + 2]);
          if (d > span) { span = d; best = k; }
        }
        if (best < 0) { out.push(a0, b0, c0); continue; }
        const a = tri[best], b = tri[(best + 1) % 3], c = tri[(best + 2) % 3], m = midV(a, b);
        stack.push(a, m, c, m, b, c);
      }
      idx.length = 0;
      for (let i = 0; i < out.length; i++) idx.push(out[i]);
    }

    const VOX = 0.07, mn = [-2.7, -1.5, -5.0], mx = [2.7, 1.9, 5.9];
    const dim = mn.map((v, i) => Math.ceil((mx[i] - v) / VOX));
    const occ = new Uint8Array(dim[0] * dim[1] * dim[2] * 4);
    const mark = (x, y, z) => {
      const i = Math.floor((x - mn[0]) / VOX), j = Math.floor((y - mn[1]) / VOX), k = Math.floor((z - mn[2]) / VOX);
      if (i < 0 || j < 0 || k < 0 || i >= dim[0] || j >= dim[1] || k >= dim[2]) return;
      occ[(i + dim[0] * (j + dim[1] * k)) * 4] = 255;
    };
    const F = 14;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * F, b = idx[t + 1] * F, c = idx[t + 2] * F;
      const e1 = [data[b] - data[a], data[b + 1] - data[a + 1], data[b + 2] - data[a + 2]];
      const e2 = [data[c] - data[a], data[c + 1] - data[a + 1], data[c + 2] - data[a + 2]];
      const n1 = Math.max(1, Math.ceil(Math.hypot(...e1) / (VOX * 0.6))), n2 = Math.max(1, Math.ceil(Math.hypot(...e2) / (VOX * 0.6)));
      for (let i = 0; i <= n1; i++)
        for (let j = 0; j <= n2; j++) {
          const u = i / n1, v = (j / n2) * (1 - u);
          mark(data[a] + e1[0] * u + e2[0] * v, data[a + 1] + e1[1] * u + e2[1] * v, data[a + 2] + e1[2] * u + e2[2] * v);
        }
    }
    return { verts: new Float32Array(data), indices: new Uint32Array(idx), occ, dim, min: mn, size: dim.map((d) => d * VOX) };
  }

  const NEB_MAP = `
vec2 nebUV(vec3 r){
  float l = asin(clamp(r.y, -1.0, 1.0)) / (0.5 * PI), a = abs(l);
  return vec2(atan(r.x, r.z) / TAU, 0.5 + sign(l) * (a < 0.5 ? a * 0.8 : 0.4 + (a - 0.5) * 0.2));
}`;

  const STRETCH = `
uniform vec4 uJump;
float fxStretch(float z){
  float o = 0.0;
  if (uJump.x > 0.0){
    float u = clamp((uJump.x - (5.8 - z) / 10.8 * 0.10) / 0.30, 0.0, 1.0);
    o = (uJump.y - z) * u * u * u * u;
  }
  if (uJump.w > 0.5){
    float k = 1.0 - clamp((uJump.z - (5.8 - z) / 10.8 * ${ARR_LAG.toFixed(3)}) / ${ARR_RUSH.toFixed(3)}, 0.0, 1.0);
    o = -${ARR_D.toFixed(1)} * k * k * k * k * k;
  }
  return o;
}`;
  const stretchJS = (z, tau, arrT, arriving) => {
    let o = 0;
    if (tau > 0) {
      const u = sat((tau - ((5.8 - z) / 10.8) * 0.1) / 0.3);
      o = (JDIST - z) * u * u * u * u;
    }
    if (arriving) {
      const k = 1 - sat((arrT - ((5.8 - z) / 10.8) * ARR_LAG) / ARR_RUSH);
      o = -ARR_D * k * k * k * k * k;
    }
    return o;
  };
  const SHIP_VS = `
#include <common>
#include <camera>
${STRETCH}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec2 aMG;
layout(location = 4) in vec4 aEdge;
uniform mat4 uModel;
uniform vec3 uF;
uniform vec3 uDeploy;
uniform float uTurn;
out vec3 vWorld; out vec3 vLocal; out vec3 vN; out vec3 vNL; out vec2 vUV; flat out vec2 vMG; out vec4 vEdge; out float vStretch; out float vDrawn;
out float vOut; out float vSlotZ;
void main(){
  vec3 pos = aPos, nor = aNor;
  vOut = 1e3; vSlotZ = 0.0;
  if (aMG.y > 49.5 && aMG.y < 55.5){
    int g = int(aMG.y + 0.5) - 50;
    float sx = g < 3 ? 1.0 : -1.0, d = uDeploy[g % 3];
    vec3 along = normalize(vec3(sx * 0.86, -0.52, 0.0));
    float run_ = (1.0 - d) * 1.46;
    pos -= along * run_;
    pos.z += run_ * (g % 3 == 0 ? 0.212 : g % 3 == 1 ? 0.3 : 0.388);
    vOut = dot(pos.xy - vec2(sx * 0.66, -0.34), along.xy);
    vSlotZ = pos.z;
  } else if (aMG.y > 55.5 && aMG.y < 56.5){
    float c = cos(uTurn), s = sin(uTurn);
    vec3 q = pos - vec3(0.0, 0.915, 0.25);
    pos = vec3(c * q.x + s * q.z, q.y, -s * q.x + c * q.z) + vec3(0.0, 0.915, 0.25);
    nor = vec3(c * nor.x + s * nor.z, nor.y, -s * nor.x + c * nor.z);
  }
  vec3 w = (uModel * vec4(pos, 1.0)).xyz;
  float s = fxStretch(aPos.z);
  vStretch = s > 0.0 ? s : -s * 0.22;
  vDrawn = s < 0.0 ? -s : 0.0;
  w += uF * s;
  vWorld = w; vLocal = aPos; vNL = nor; vN = mat3(uModel) * nor; vUV = aUV; vMG = aMG; vEdge = aEdge;
  gl_Position = uViewProj * vec4(w, 1.0);
}`;
  const SLOT = `
in float vOut;
in float vSlotZ;
float fxSlot(float z){
  float w = z < -2.95 ? mix(0.7, 0.86, saturate((z + 3.3) / 0.35)) : mix(0.86, 0.84, saturate((z + 2.95) / 1.33));
  float hb = z < -2.95 ? mix(0.42, 0.55, saturate((z + 3.3) / 0.35)) : 0.55;
  return (0.26 * w * (0.8 * hb - 0.34) - 0.5 * hb * (0.66 - 0.74 * w)) / (0.4278 * hb + 0.1345 * w);
}`;
  const CUT = `
uniform vec4 uClip;
uniform vec2 uRag;
float fxCut(vec3 w){
  float c = dot(w, uClip.xyz) + uClip.w;
  if (uRag.x > 0.001) c -= uRag.x * (max(noiseT(w * 0.17 + vec3(0.0, uRag.y * 0.31, 0.0)).b - 0.42, 0.0) * 0.36 + max(noiseT(w * 0.62 - vec3(uRag.y * 0.55)).b - 0.5, 0.0) * 0.06);
  return c;
}`;
  const SHADOW_FS = `
#include <common>
#include <noisetex>
in vec3 vWorld;
${SLOT}
${CUT}
void main(){ if (vOut < fxSlot(vSlotZ) || fxCut(vWorld) < 0.0) discard; }`;

  const SHIP_FS = `
#include <common>
#include <noise>
#include <noisetex>
#include <pbr>
#include <camera>
#include <surface>
#include <shadowmap>
#include <color>
in vec3 vWorld; in vec3 vLocal; in vec3 vN; in vec3 vNL; in vec2 vUV; flat in vec2 vMG; in vec4 vEdge; in float vStretch; in float vDrawn;
${SLOT}
uniform mat4 uModel;
uniform vec3 uF;
uniform float uBellHeat, uArrHeat;
uniform vec3 uTearA, uTearB, uTearCol;
uniform sampler3D uAO;
uniform vec3 uAOMin, uAOSize;
uniform vec3 uSunDir, uSunCol;
uniform vec3 uCamL;
uniform vec4 uShip;
uniform vec4 uState;
uniform float uBreath;
${CUT}
uniform float uSlit;
uniform float uFresh;
uniform vec4 uJump;
uniform vec4 uLA[20], uLB[20], uLC[20];
uniform sampler2D uPSurf;
uniform float uMapRot;
uniform sampler2D uNeb;
uniform vec3 uPC; uniform float uPR, uThMax;
uniform vec3 uPSunDir, uPSunCol;
out vec4 outColor;

${NEB_MAP}
vec3 nebulaAt(vec3 r, float lod){ return textureLod(uNeb, nebUV(r), lod).rgb; }
vec3 envColor(vec3 o, vec3 r, float rough){
  vec3 oc = o - uPC; float b = dot(oc, r), c = dot(oc, oc) - uPR * uPR, h = b * b - c;
  vec3 space = nebulaAt(r, 1.8 + rough * 6.0) * 1.3 + vec3(0.004, 0.005, 0.01);
  space += uSunCol * pow(max(dot(r, uSunDir), 0.0), mix(900.0, 20.0, rough)) * mix(6.0, 0.25, rough);
  float horizon = saturate(-r.y * 3.2 - 0.7 + rough);
  if (h > 0.0 && b < 0.0){
    float t = -b - sqrt(h);
    vec3 d = normalize(o + r * t - uPC);
    float th = acos(clamp(d.y, -1.0, 1.0)); vec2 hz = d.xz / max(length(d.xz), 1e-5);
    vec2 uv = 0.5 + 0.5 * hz * min(th / uThMax, 1.0);
    vec3 alb = textureLod(uPSurf, uv, 1.2 + rough * 5.0).rgb; alb *= alb;
    float day = saturate(dot(normalize(d * vec3(7.0, 1.0, 1.0)), uPSunDir) * 2.2 + 0.12);
    vec3 col = alb * uPSunCol * day * 0.36 + vec3(0.02, 0.05, 0.11) * (0.1 + day) + vec3(0.002, 0.003, 0.006);
    col += vec3(0.08, 0.2, 0.45) * exp(-max(-r.y - 0.26, 0.0) * 22.0) * (0.2 + day);
    return col;
  }
  return space + vec3(0.05, 0.12, 0.28) * horizon;
}
float aoAt(vec3 p, float lod){ return textureLod(uAO, (p - uAOMin) / uAOSize, lod).r; }
float hullAO(vec3 p, vec3 n){
  vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0))), b = cross(n, t);
  float occ = 0.0;
  occ += aoAt(p + n * 0.11, 0.0) * 0.55;
  occ += aoAt(p + n * 0.24, 1.0) * 0.7;
  occ += aoAt(p + n * 0.55, 2.0) * 0.8;
  float side = 0.0;
  side += aoAt(p + normalize(n + t * 1.2) * 0.26, 1.0) + aoAt(p + normalize(n - t * 1.2) * 0.26, 1.0);
  side += aoAt(p + normalize(n + b * 1.2) * 0.26, 1.0) + aoAt(p + normalize(n - b * 1.2) * 0.26, 1.0);
  occ += side * 0.34;
  return clamp(1.0 - occ * 0.62, 0.08, 1.0);
}
vec3 facets(vec2 p, int seed){
  vec2 i = floor(p), f = p - i;
  float d1 = 9.0, d2 = 9.0; vec2 id = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    ivec2 g = ivec2(x, y);
    vec3 h = hashI3(ivec3(ivec2(i) + g, seed));
    float d = length(vec2(g) + h.xy * 0.9 + 0.05 - f);
    if (d < d1){ d2 = d1; d1 = d; id = hashI3(ivec3(ivec2(i) + g, seed + 7)).xy - 0.5; }
    else if (d < d2) d2 = d;
  }
  return vec3(id, d2 - d1);
}
vec3 heatGlow(float T){
  return vec3(0.42, 0.016, 0.0) * smoothstep(0.1, 0.42, T) * (0.3 + 0.7 * T)
       + vec3(1.15, 0.17, 0.006) * sq(smoothstep(0.3, 0.72, T))
       + vec3(1.25, 0.78, 0.26) * sq(smoothstep(0.66, 1.05, T));
}
float serpent(float u, float v, float w){
  float d = 9.0;
  for (int i = 0; i < 4; i++){
    float c = 0.14 + 0.24 * float(i);
    d = min(d, length(vec2((u - c) * w, v - clamp(v, 0.14, 1.21))));
  }
  float bt = length(vec2((u - clamp(u, 0.14, 0.38)) * w, v - 1.21));
  float bm = length(vec2((u - clamp(u, 0.38, 0.62)) * w, v - 0.14));
  float bt2 = length(vec2((u - clamp(u, 0.62, 0.86)) * w, v - 1.21));
  return min(d, min(bt, min(bm, bt2)));
}
vec3 slatUV(vec3 lp, float group){
  int k = (int(group + 0.5) - 50) % 3;
  float sx = sign(lp.x);
  float v = dot(lp.xy - vec2(sx * 0.66, -0.34), vec2(sx * 0.856, -0.517));
  vec4 zz = k == 0 ? vec4(-2.95, -2.6, -3.17, -2.91) : k == 1 ? vec4(-2.5, -2.15, -2.83, -2.57) : vec4(-2.05, -1.7, -2.49, -2.23);
  float t = (v - 0.05) / 1.25;
  float z0 = mix(zz.x, zz.z, t), w = mix(zz.y - zz.x, zz.w - zz.z, t);
  return vec3((lp.z - z0) / w, v, w);
}
mat3 cotangent(vec3 N, vec3 dp1, vec3 dp2, vec2 duv1, vec2 duv2){
  vec3 dp2perp = cross(dp2, N), dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x, B = dp2perp * duv1.y + dp1perp * duv2.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  return mat3(T * im, B * im, N);
}
void main(){
  int mat = int(vMG.x + 0.5); float group = vMG.y;
  vec3 ng = normalize(vN), nl = normalize(vNL);
  vec3 v = normalize(uCamPos - vWorld);
  float cut = fxCut(vWorld);
  if (cut < 0.0 || vOut < fxSlot(vSlotZ)) discard;
  float tile = mat == ${M.FOIL} ? 0.9 : mat == ${M.MECH} || mat == ${M.PIPE} ? 1.2 : 2.2;
  int layer = mat == ${M.FOIL} ? MAT_WARPFOIL : mat == ${M.MECH} ? MAT_WARPMECH : MAT_WARPPLATE;
  vec2 uv = vUV / tile + vec2(0.13, 0.37) * float(mat);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec3 dp1 = dFdx(vWorld), dp2 = dFdy(vWorld);
  vec3 dnx = dFdx(ng), dny = dFdy(ng);
  float fwS = fwidth(group > 29.5 ? atan(vLocal.y - 0.16, abs(vLocal.x) - 1.75) * 0.36 : group > 15.0 ? abs(vLocal.x) : vLocal.z) / 0.046;
  float fwB = fwidth(vUV.y) * 38.0;
  float fineS = saturate(fwS * 2.2 - 0.55), fineB = saturate(fwB * 2.2 - 0.55);
  Surface s = fxTexel(layer, uv, dx, dy);
  float detailK = mat == ${M.BELL} || mat == ${M.PIPE} || mat == ${M.CORE} || mat == ${M.SLOT} || mat == ${M.LAMP} ? 0.0 : mat == ${M.TITAN} ? 0.45 : 1.0;
  vec3 tn = normalize(mix(vec3(0.0, 0.0, 1.0), s.n, detailK));
  mat3 tbn = cotangent(ng, dp1, dp2, dx, dy);
  vec3 n = normalize(tbn * tn);
  float tone = mix(0.5, s.albedo.r, detailK) * 2.0;
  vec3 tint = s.albedo / max(s.albedo.r, 0.02);

  vec3 albedo = vec3(0.5); float rough = 0.45, metal = 0.0, cav = mix(1.0, s.ao, detailK);
  vec3 lp = vLocal;
  float grimeN = noiseT(vec3(lp.x * 0.55, lp.y * 0.6, lp.z * 0.09)).b;
  float patchN = noiseT(lp * 0.21 + 3.1).r;
  if (mat == ${M.PLATE}){ albedo = vec3(0.41, 0.405, 0.395) * tone * tint; rough = s.rough; metal = 0.14; }
  else if (mat == ${M.DARK}){ albedo = vec3(0.075, 0.082, 0.095) * tone; rough = s.rough * 0.85; metal = 0.75; }
  else if (mat == ${M.ACCENT}){ albedo = vec3(0.62, 0.24, 0.045) * tone; rough = s.rough * 0.95; metal = 0.0; }
  else if (mat == ${M.FOIL}){ albedo = vec3(0.92, 0.6, 0.22) * mix(0.8, 1.05, s.albedo.r); rough = s.rough; metal = 1.0; }
  else if (mat == ${M.MECH}){ albedo = vec3(0.19, 0.185, 0.18) * tone; rough = s.rough; metal = 0.65; }
  else if (mat == ${M.TITAN}){ albedo = vec3(0.36, 0.34, 0.33) * mix(1.0, tone, 0.5); rough = 0.34 + 0.2 * grimeN; metal = 0.95; }
  else if (mat == ${M.PIPE}){ albedo = vec3(0.3, 0.26, 0.2); rough = 0.38; metal = 0.9; }
  else if (mat == ${M.BELL}){
    float h = saturate((-3.3 - lp.z) / 0.75 + (noiseT(lp * 1.7).g - 0.5) * 0.35);
    albedo = mix(vec3(0.3, 0.26, 0.22), vec3(0.34, 0.22, 0.12), smoothstep(0.15, 0.4, h));
    albedo = mix(albedo, vec3(0.19, 0.1, 0.22), smoothstep(0.45, 0.68, h));
    albedo = mix(albedo, vec3(0.08, 0.13, 0.27), smoothstep(0.72, 0.95, h));
    rough = 0.3 + 0.2 * grimeN; metal = 1.0;
    albedo *= 0.93 + 0.14 * mix(smoothstep(0.3, 0.7, abs(fract(vUV.y * 38.0) - 0.5) * 2.0), 0.5, fineB);
  }
  float radTube = 0.0, radFrame = 0.0, radFin = 0.0; vec3 slat = vec3(0.0);
  if (mat == ${M.RADIATOR}){
    slat = slatUV(lp, group);
    float u = slat.x, v = slat.y, w = slat.z, px = max(length(fwidth(lp)), 1e-4);
    float dt = serpent(u, v, w);
    radTube = 1.0 - smoothstep(0.014, 0.014 + px, dt);
    float edge = min(min(u, 1.0 - u) * w, min(v - 0.05, 1.3 - v));
    radFrame = 1.0 - smoothstep(0.026, 0.026 + px, edge);
    float fin = abs(fract(v / 0.026) - 0.5) * 2.0;
    radFin = mix(smoothstep(0.3, 0.8, fin), 0.5, saturate(px / 0.013 - 0.6));
    float seam = 1.0 - smoothstep(0.004, 0.004 + px, abs(fract((v - 0.05) / 0.3125 + 0.5) - 0.5) * 0.3125);
    float bolt = radFrame * (1.0 - smoothstep(0.25, 0.4, length(vec2(fract(v / 0.09) - 0.5, (edge - 0.013) / 0.03))));
    float soil = noiseT(vec3(u * 0.7, v * 1.9, group * 0.37)).b;
    albedo = vec3(0.012, 0.013, 0.017) * mix(0.7, 1.3, radFin) * (0.8 + 0.5 * soil);
    rough = 0.55 + 0.2 * soil; metal = 0.1;
    albedo = mix(albedo, vec3(0.05, 0.046, 0.042), radTube); rough = mix(rough, 0.32, radTube); metal = mix(metal, 0.8, radTube);
    albedo = mix(albedo, vec3(0.085, 0.085, 0.09), radFrame); rough = mix(rough, 0.34, radFrame); metal = mix(metal, 0.85, radFrame);
    albedo = mix(albedo, vec3(0.34, 0.33, 0.31), bolt); albedo *= 1.0 - 0.6 * seam * (1.0 - radFrame);
    n = normalize(mix(ng, n, 0.12));
  }
  else if (mat == ${M.SLOT}){
    float along = group > 29.5 ? atan(lp.y - 0.16, abs(lp.x) - 1.75) * 0.36 : group > 15.0 ? abs(lp.x) : lp.z;
    float turn = abs(fract(along / 0.046) - 0.5) * 2.0;
    float wire = mix(1.0 - smoothstep(0.55, 0.8, turn), 0.66, fineS);
    albedo = mix(vec3(0.012, 0.014, 0.02), vec3(0.42, 0.19, 0.08), wire);
    rough = mix(0.6, 0.3, wire); metal = wire; n = ng;
  }
  else if (mat == ${M.CORE}){
    albedo = vec3(0.02); rough = 0.6; n = ng;
    if (group < 0.5){
      float ridge = smoothstep(0.1, 0.4, abs(fract(atan(nl.y, nl.x) * 44.0 / TAU) - 0.5));
      albedo = vec3(0.085, 0.066, 0.058) * (0.55 + 0.9 * ridge) * (0.7 + 0.6 * noiseT(lp * 3.1).b);
      metal = 0.85; rough = 0.34;
    }
  }
  else if (mat == ${M.LAMP}){ albedo = vec3(0.04); rough = 0.1; n = ng; }
  if (lp.z < -3.7 && abs(lp.x) > 1.3 && (mat == ${M.TITAN} || mat == ${M.MECH})){
    float h = saturate((-3.7 - lp.z) / 0.52 + (noiseT(lp * 3.0).g - 0.5) * 0.7);
    albedo = mix(albedo * 0.85, vec3(0.28, 0.18, 0.1), smoothstep(0.3, 0.55, h));
    albedo = mix(albedo, vec3(0.1, 0.13, 0.24), smoothstep(0.68, 0.95, h));
    rough = 0.4 + 0.24 * noiseT(lp * 9.0).a;
  }

  float edgeD = min(min(vEdge.x, vEdge.z - vEdge.x), min(vEdge.y, vEdge.w - vEdge.y));
  float painted = (mat == ${M.PLATE} || mat == ${M.ACCENT} || mat == ${M.DARK}) ? 1.0 : 0.0;
  float chip = smoothstep(0.46, 0.66, noiseT(lp * 2.3).g * 0.7 + noiseT(lp * 7.0).a * 0.5);
  float wear = painted * (1.0 - smoothstep(0.004, 0.03, edgeD + (1.0 - chip) * 0.02)) * chip;
  albedo = mix(albedo, vec3(0.38, 0.37, 0.36), wear); metal = mix(metal, 0.7, wear); rough = mix(rough, 0.42, wear);
  if (painted > 0.5){
    albedo *= 0.88 + 0.26 * smoothstep(0.25, 0.75, noiseT(lp * 0.7 + 5.7).r);
    albedo = mix(albedo, albedo * vec3(1.06, 0.97, 0.84), smoothstep(0.52, 0.76, noiseT(lp * 0.43 + 1.3).b));
  }
  float grime = smoothstep(0.52, 0.74, grimeN) * (0.5 + 0.5 * smoothstep(0.4, 0.7, patchN));
  albedo *= 1.0 - 0.34 * grime * (painted + (mat == ${M.TITAN} ? 1.0 : 0.0));
  rough = saturate(rough + 0.14 * grime);
  if (mat == ${M.FOIL}){
    float pxu = max(length(fwidth(vUV)), 1e-4);
    vec3 a = facets(vUV / 0.085 + vec2(3.1, 1.7), 11), b = facets(vUV / 0.029 + vec2(9.4, 5.2), 23);
    vec2 tilt = a.xy * 0.42 * saturate(1.6 - pxu / 0.05) + b.xy * 0.16 * saturate(1.6 - pxu / 0.017);
    n = normalize(n + tbn[0] * tilt.x + tbn[1] * tilt.y);
    float crease = 1.0 - smoothstep(0.0, 0.12, a.z);
    albedo *= 1.0 - 0.22 * crease * saturate(1.6 - pxu / 0.04);
    rough = clamp(0.21 + 0.18 * noiseT(lp * 2.7).g + 0.12 * crease, 0.12, 0.5);
  }
  if (mat == ${M.TITAN} || mat == ${M.MECH} || mat == ${M.DARK} || mat == ${M.PIPE})
    rough = clamp(rough + (noiseT(lp * 1.9 + 7.3).r - 0.5) * 0.34 + (noiseT(lp * 8.1).a - 0.5) * 0.14, 0.08, 0.8);
  if (painted > 0.5 || mat == ${M.TITAN}){
    float soot = 0.0;
    for (int i = 0; i < 6; i++){
      vec3 p0 = i < 2 ? vec3(i == 0 ? -0.47 : 0.47, 0.2, 3.0) : i < 4 ? vec3(i == 2 ? -0.9 : 0.9, 0.33, -2.62) : vec3(i == 4 ? -0.34 : 0.34, -0.33, 2.7);
      vec3 q = lp - p0;
      if (dot(q, q) > 0.9) continue;
      float ang = noiseT(vec3(atan(q.y, q.z) * 1.9, length(q) * 1.3, float(i) * 0.31)).g;
      soot += exp(-dot(q, q) / 0.02) * (0.35 + 1.3 * ang);
      float aft = max(-q.z, 0.0);
      soot += exp(-dot(q.xy, q.xy) / (0.004 + aft * 0.012)) * exp(-aft * 2.4) * step(q.z, 0.0) * 0.8;
    }
    soot = saturate(soot) * (0.55 + 0.45 * smoothstep(0.3, 0.7, noiseT(lp * vec3(9.0, 9.0, 1.6)).a));
    float run = smoothstep(0.56, 0.8, noiseT(vec3((lp.x + lp.y) * 4.3, (lp.x - lp.y) * 4.3, lp.z * 0.11)).b);
    float brk = smoothstep(0.35, 0.65, noiseT(lp * 0.9 + 2.0).g);
    albedo = mix(albedo, vec3(0.035, 0.03, 0.028), soot * 0.72);
    albedo *= 1.0 - 0.34 * run * brk * painted;
    rough = mix(rough, 0.7, soot * 0.7);
    metal = mix(metal, 0.05, soot * 0.6);
  }
  if (mat == ${M.PLATE}){
    float pxl = max(length(fwidth(lp)), 1e-4);
    vec3 an = abs(nl);
    float ink = 0.0, ochre = 0.0;
    for (int i = 0; i < 6; i++){
      vec3 c = i == 0 ? vec3(-0.2, 0.58, -2.42) : i == 1 ? vec3(-0.78, 0.3, -2.0) : i == 2 ? vec3(-0.66, 0.33, 0.95) : i == 3 ? vec3(-0.4, 0.3, 3.2) : i == 4 ? vec3(0.21, 0.58, -1.95) : vec3(-0.6, 0.36, -3.02);
      vec3 q = lp - c;
      if (abs(q.z) > 0.13 || length(q.xy) > 0.14) continue;
      float across = an.y > 0.75 ? q.x : length(q.xy) * sign(q.y);
      float cell = floor(q.z / 0.017), h = hash12(vec2(cell, float(i) * 7.0 + 1.0));
      float in1 = (1.0 - smoothstep(0.016 - pxl, 0.016 + pxl, abs(across))) * step(abs(q.z), 0.1);
      float dash = smoothstep(0.5 - pxl / 0.017, 0.5 + pxl / 0.017, h * 0.5 + 0.5 - abs(fract(q.z / 0.017) - 0.5));
      ink = max(ink, in1 * dash * step(0.2, hash12(vec2(cell, 3.0 + float(i)))));
      ink = max(ink, step(abs(q.z), 0.1) * (1.0 - smoothstep(0.003, 0.003 + pxl, abs(abs(across) - 0.03))) * 0.7);
    }
    float hz1 = max(1.0 - smoothstep(0.038, 0.038 + pxl, abs(lp.z + 3.2)), (1.0 - smoothstep(0.03, 0.03 + pxl, abs(lp.z + 1.52))) * step(0.62, abs(lp.x)));
    if (hz1 > 0.0){
      float d = (lp.z + lp.y + abs(lp.x)) / 0.085;
      float stripe = mix(smoothstep(-0.04, 0.04, sin(TAU * d) ), 0.5, saturate(pxl / 0.04 - 0.5));
      ochre = max(ochre, hz1 * stripe);
      ink = max(ink, hz1 * (1.0 - stripe));
    }
    for (int i = 0; i < 5; i++){
      vec3 c = i == 0 ? vec3(-0.84, 0.12, -1.75) : i == 1 ? vec3(-0.3, 0.58, -3.0) : i == 2 ? vec3(-0.76, 0.14, 1.72) : i == 3 ? vec3(-0.36, 0.26, 2.55) : vec3(0.3, 0.5, 0.95);
      vec3 q = lp - c;
      if (dot(q, q) > 0.02) continue;
      vec2 w = an.y > max(an.x, an.z) ? q.xz : an.x > an.z ? q.zy : q.xy;
      float box = max(abs(w.x), abs(w.y));
      ink = max(ink, (1.0 - smoothstep(0.006, 0.006 + pxl, abs(box - 0.045))) * step(0.012, min(abs(w.x), abs(w.y)) + step(0.03, box) * 0.012));
      ochre = max(ochre, 1.0 - smoothstep(0.012, 0.012 + pxl, length(w)));
    }
    float pin = (1.0 - smoothstep(0.007, 0.007 + pxl, abs(lp.y - 0.17 + 0.012 * step(3.0, lp.z)))) * step(2.3, lp.z) * step(lp.z, 3.5) * step(0.8, an.x + an.y * 0.4);
    ochre = max(ochre, pin);
    float worn = 0.62 + 0.38 * smoothstep(0.25, 0.55, noiseT(lp * 6.0).g);
    albedo = mix(albedo, vec3(0.045, 0.05, 0.06), ink * worn);
    albedo = mix(albedo, vec3(0.6, 0.27, 0.05), ochre * worn);
  }
  float scorch = smoothstep(-2.55, -3.55, lp.z + (noiseT(lp * vec3(1.1, 1.1, 0.45)).r - 0.5) * 1.4) * (abs(lp.x) < 1.2 ? 1.0 : 0.35);
  albedo = mix(albedo, albedo * vec3(0.32, 0.27, 0.25), scorch * painted);
  albedo *= 0.88 + 0.24 * smoothstep(0.35, 0.65, patchN);
  if (vEdge.z > 0.0 && vEdge.w > 0.0 && painted + (mat == ${M.TITAN} ? 1.0 : 0.0) > 0.5){
    float own = hash12(floor((vUV - vEdge.xy) * 41.0 + 0.5) + float(mat) * 17.0);
    albedo *= own > 0.9 ? 1.14 : 0.74 + 0.3 * own;
    if (own < 0.12) albedo *= vec3(0.98, 0.91, 0.79);
    else if (own < 0.2 && mat == ${M.PLATE}) albedo = mix(albedo, vec3(0.15, 0.158, 0.155) * tone, 0.8);
    else if (own > 0.44 && own < 0.56) albedo *= vec3(0.93, 0.98, 1.04);
    float seam = (1.0 - smoothstep(0.003, 0.028, edgeD)) * smoothstep(0.35, 0.65, noiseT(lp * 3.7 + 5.0).b);
    albedo *= 1.0 - 0.3 * seam;
    rough = saturate(rough + 0.12 * seam + (own - 0.5) * 0.1);
  }

  float var = dot(dnx, dnx) + dot(dny, dny);
  rough = sqrt(saturate(rough * rough + min(var * 0.6, 0.2)));
  rough = max(rough, 0.07);

  vec3 nAO = transpose(mat3(uModel)) * ng;
  float ao = hullAO(lp, nAO) * cav;
  vec3 f0 = mix(vec3(0.04), albedo, metal);
  vec3 dif = albedo * (1.0 - metal);
  float shadow = fxSunShadow(vWorld, ng, 0.9);
  vec3 col = shadeGGX(n, v, uSunDir, dif, rough, f0) * uSunCol * shadow;
  col += shadeGGX(n, v, uPSunDir, dif, max(rough, 0.22), f0) * uPSunCol * vec3(0.36, 0.2, 0.1) * ao * ao;
  float down = saturate(0.55 - 0.55 * n.y);
  vec3 pshine = mix(vec3(0.018, 0.035, 0.085), vec3(0.25, 0.23, 0.27), saturate(0.45 + 0.75 * n.x - 0.2 * n.z)) * 1.8;
  col += dif * pshine * down * down * ao * 1.0;
  col += dif * (vec3(0.011, 0.01, 0.018) + vec3(0.01, 0.018, 0.036) * saturate(n.z) + vec3(0.022, 0.012, 0.028) * saturate(-n.x * 0.6 + n.y)) * ao;
  float NoV = max(dot(n, v), 1e-3);
  vec3 F = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - NoV, 5.0);
  vec3 R = reflect(-v, n);
  col += envColor(vWorld, R, rough) * F * (1.0 - 0.6 * rough) * mix(0.35, 1.0, ao) * (mat == ${M.CORE} ? 0.0 : 1.0);

  vec3 ln = normalize(transpose(mat3(uModel)) * n);
  vec3 lv = normalize(uCamL - lp);
  for (int i = 0; i < 20; i++){
    vec3 C = uLC[i].rgb; if (C.r + C.g + C.b <= 0.0) continue;
    vec3 a = uLA[i].xyz, b = uLB[i].xyz, ab = b - a;
    float h = saturate(dot(lp - a, ab) / max(dot(ab, ab), 1e-5));
    vec3 Lv = a + ab * h - lp; float rad = uLA[i].w; float d2 = dot(Lv, Lv) + rad * rad;
    float wide = sqrt(saturate(rough * rough + rad / (2.0 * sqrt(d2))));
    col += shadeGGX(ln, lv, normalize(Lv), dif, wide, f0) * C / d2 * mix(1.0, ao, 0.7);
  }
  if (uTearCol.b > 0.0){
    vec3 ab = uTearB - uTearA;
    float h = saturate(dot(vWorld - uTearA, ab) / max(dot(ab, ab), 1e-5));
    vec3 Lv = uTearA + ab * h - vWorld; float d2 = dot(Lv, Lv) + 7.0;
    vec3 Ld = normalize(Lv);
    vec3 E = uTearCol / d2 * mix(1.0, ao, 0.7);
    col += (shadeGGX(n, v, Ld, dif, max(rough, 0.24), f0) + dif * 0.17) * E;
    float graze = 1.0 - max(dot(n, v), 0.0);
    col += graze * graze * graze * saturate(dot(n, Ld) * 0.55 + 0.45) * E * 0.09;
  }

  if (metal > 0.45 && shadow > 0.05){
    vec3 g = lp * 26.0, ci = floor(g);
    vec3 h = hashI3(ivec3(ci) + 41), h2 = hashI3(ivec3(ci) + 97);
    if (h2.x > 0.65){
      vec3 mn = normalize(n + (h - 0.5) * 0.75);
      float spec = pow(max(dot(reflect(-v, mn), uSunDir), 0.0), 320.0);
      float dot1 = 1.0 - smoothstep(0.12, 0.3, length(g - ci - 0.5 - (h2 - 0.5) * 0.3));
      col += uSunCol * f0 * spec * dot1 * 7.0 * shadow * saturate(1.5 - length(fwidth(g)) * 1.1) * (mat == ${M.CORE} || mat == ${M.SLOT} ? 0.0 : 1.0);
    }
  }
  if (lp.y > 0.35 && mat != ${M.LAMP}){
    for (int i = 0; i < 10; i++){
      vec3 c = i < 2 ? vec3(i == 0 ? -0.2 : 0.2, 0.74, 0.48) : i < 4 ? vec3(i == 2 ? -0.93 : 0.93, 0.36, -2.28) : vec3(i < 7 ? -0.27 : 0.27, 0.7, -1.55 + 1.05 * float((i - 4) % 3));
      vec3 q = c - lp; float d2 = dot(q, q);
      if (d2 > 0.09) continue;
      vec3 lc = i < 4 ? vec3(2.6, 1.35, 0.45) : vec3(1.2, 0.95, 0.6) * (1.0 - 0.6 * saturate(uShip.x * 3.0));
      vec3 ln0 = normalize(transpose(mat3(uModel)) * n);
      col += (dif + f0 * 0.15) * lc * (i < 4 ? 0.0016 : 0.0007) / (d2 + 0.0018) * saturate(dot(ln0, q / sqrt(max(d2, 1e-6))) * 0.8 + 0.2) * (1.0 - d2 / 0.09);
    }
  }

  float t = uState.x, charge = uShip.x;
  vec3 emit = vec3(0.0);
  if (mat == ${M.SLOT}){
    bool hoop = group > 29.5;
    float seg = hoop ? group - 30.0 : group;
    float on, pulse, lead = 0.0;
    if (seg < 15.0){
      on = smoothstep(seg / 12.0, seg / 12.0 + 0.07, uShip.y);
      pulse = pow(0.5 + 0.5 * cos(TAU * (seg / 6.0 - uShip.z)), mix(4.0, 9.0, smoothstep(0.6, 0.85, charge)));
      lead = exp(-sq((uShip.y - seg / 12.0 - 0.04) * 12.0)) * step(0.001, uShip.y) * (1.0 - smoothstep(0.96, 1.0, uShip.y));
    } else {
      float along = saturate((abs(lp.x) - 0.76) / 0.69);
      on = smoothstep(0.0, 0.3, uShip.y);
      pulse = pow(0.5 + 0.5 * cos(TAU * (along * 2.0 - uShip.z)), 6.0);
    }
    float along = hoop ? atan(lp.y - 0.16, abs(lp.x) - 1.75) * 0.36 : group > 15.0 ? abs(lp.x) : lp.z;
    float turn = abs(fract(along / 0.046) - 0.5) * 2.0;
    float gap = mix(smoothstep(0.45, 0.85, turn), 0.34, fineS);
    vec3 hot = mix(vec3(0.1, 0.42, 2.2), vec3(0.9, 1.05, 3.2), pulse * charge);
    hot *= (mix(0.55, 0.3, smoothstep(0.6, 0.85, charge)) + 2.4 * pulse) * (0.8 + 0.5 * charge) * (1.0 + 0.9 * (1.0 - smoothstep(0.15, 0.55, charge)));
    float lit = on * max(saturate(charge * 4.0), 0.45);
    float across = hoop || group > 15.0 ? 0.0 : abs(lp.y - 0.16) < 0.12 ? (lp.y - 0.16) / 0.055 : (abs(lp.x) - 1.75) / 0.048;
    float core = exp(-across * across * 4.2);
    emit = vec3(0.003, 0.016, 0.04) * gap + lit * hot * (hoop ? 0.3 + 0.55 * gap : 0.018 + core * (0.3 + 1.9 * gap) + 0.09 * gap);
    emit += vec3(0.45, 0.95, 3.0) * lead * (0.6 + 0.9 * gap) * (hoop ? 1.5 : 1.0);
    if (seg < 15.0){
      float bank = seg < 4.0 ? ${BANK_AT[0].toFixed(3)} : seg < 8.0 ? ${BANK_AT[1].toFixed(3)} : ${BANK_AT[2].toFixed(3)};
      float since = t - (bank + ${BANK_LEN.toFixed(3)} * (mod(seg, 4.0) + 0.6) / 4.0);
      if (since > 0.0 && since < 1.2) emit += vec3(1.2, 2.1, 4.6) * exp(-since * 6.5) * smoothstep(0.0, 0.03, since) * (0.45 + 0.9 * gap) * (hoop ? 1.35 : 0.7);
    }
    emit = mix(emit, vec3(1.05, 1.5, 2.9) * (0.12 + 1.0 * gap) * (0.75 + 0.5 * pulse) * (hoop ? 1.0 : 0.55 + 0.6 * core) * on, uBreath);
    emit *= 0.75 + 0.5 * smoothstep(0.0, 0.5, NoV);
  }
  if (mat == ${M.CORE}){
    float flick = 0.85 + 0.3 * noiseT(vec3(lp.xy * 3.0, t * 2.0)).g;
    float drive = saturate(0.09 + (uShip.w - 0.16) * 1.2) * (1.0 - 0.75 * uBreath * (1.0 - smoothstep(0.0, 0.05, uJump.x)));
    if (group < 0.5){
      float depth = saturate((lp.z + 3.98) / 0.68);
      vec3 lo = (vec3(0.001, 0.003, 0.008) + vec3(0.025, 0.11, 0.4) * drive) * (0.03 + 0.97 * depth * depth * depth);
      float chan = abs(fract(atan(nl.y, nl.x) * 30.0 / TAU) - 0.5);
      emit = mix(lo, vec3(0.55, 0.95, 2.1) * (0.02 + 1.4 * drive), pow(depth, 4.0)) * flick * (0.93 + 0.14 * smoothstep(0.1, 0.44, chan));
      vec2 cs = vec2(lp.x < 0.0 ? -0.58 : 0.58, -0.3);
      vec2 cc = length(lp.xy - vec2(0.0, 0.04)) / 0.37 < length(lp.xy - cs) / 0.23 ? vec2(0.0, 0.04) : cs;
      float wide = abs(cc.x) < 0.1 ? 1.0 : 0.62;
      vec3 los = normalize(lp - uCamL), hearth = vec3(cc, -3.52);
      float miss = length(cross(hearth - uCamL, los));
      float boil = noiseT(vec3(lp.xy * 9.0, t * 3.1)).b;
      emit += (vec3(1.0, 1.35, 2.1) * exp(-sq(miss / (0.075 * wide))) * 2.8 + vec3(0.12, 0.42, 1.5) * exp(-sq(miss / (0.16 * wide))) * 1.3) * (0.1 * step(0.01, drive) + drive * drive) * (0.6 + 0.8 * boil);
    } else if (group < 2.5){
      vec2 cq = vec2(abs(lp.x) - 1.75, lp.y - 0.16) / 0.135;
      float soft = (0.14 + 1.45 * exp(-dot(cq, cq) * 1.7)) * (0.55 + 0.9 * noiseT(vec3(cq * 0.35 + 0.5, t * 1.7)).b);
      emit = (group < 1.5 ? mix(vec3(0.008, 0.03, 0.085), vec3(1.0, 1.6, 4.2), charge * charge)
                          : mix(vec3(0.012, 0.04, 0.11), vec3(1.4, 2.0, 4.0), max(charge * charge, drive))) * soft * flick;
    } else {
      vec2 cc = abs(lp.x) < 0.25 ? vec2(0.0, 0.04) : vec2(sign(lp.x) * 0.58, -0.3);
      float rr = length(lp.xy - cc) / (abs(lp.x) < 0.25 ? 0.138 : 0.087);
      float churn = noiseT(vec3(lp.xy * 7.0, t * 2.3)).b * noiseT(vec3(lp.xy * 19.0 + 0.4, t * 3.7)).g * 2.4;
      float heart = 1.0 - smoothstep(0.05, 0.55, rr);
      emit = (vec3(0.3, 0.6, 1.5) * (0.25 + 1.5 * churn) * (0.15 + 0.85 * (1.0 - smoothstep(0.2, 1.0, rr))) + vec3(1.0, 1.25, 1.6) * heart * 1.2) * (0.012 + 6.0 * drive) * flick;
    }
    if (group > 0.5 && group < 2.5) emit *= 1.0 - 0.65 * smoothstep(0.03, 0.14, uJump.x);
  }
  if (mat == ${M.RADIATOR}){
    float heat = saturate(uState.w + pow(charge, 1.5) * 1.08);
    float u = slat.x, v = slat.y, out01 = saturate((v - 0.2) / 1.1);
    float own = 0.88 + 0.24 * hash11(group * 1.37);
    float mott = noiseT(vec3(u * 0.9, v * 2.3, group * 0.21)).r - 0.5;
    float T = sqrt(heat) * heat * own * 0.25 + heat * own * (1.02 - 1.18 * out01 + 0.22 * out01 * out01) + mott * 0.14 * heat;
    T *= 1.0 - 0.16 * smoothstep(0.02, 0.07, serpent(u, v, slat.z)) * (0.4 + out01);
    T += 0.09 * radTube * heat;
    emit = heatGlow(T) * (0.82 + 0.18 * radFin) * (1.0 - 0.72 * radFrame);
  }
  if (mat == ${M.PIPE} && abs(abs(lp.x) - 0.66) < 0.07 && abs(lp.y + 0.31) < 0.07 && lp.z < -1.6 && lp.z > -3.02){
    float heat = saturate(uState.w + pow(charge, 1.5) * 1.08);
    emit += heatGlow(heat * 1.02) * 0.45;
  }
  if (mat == ${M.LAMP}){
    int g = int(group + 0.5);
    float blink = step(fract(t / 1.5), 0.55);
    vec3 c = g == 0 ? vec3(3.5, 0.15, 0.08) * (0.25 + 0.75 * blink) : g == 1 ? vec3(0.1, 3.2, 0.9) * (0.25 + 0.75 * blink) : g == 2 ? vec3(6.0) * uState.z : g == 3 ? vec3(2.6, 1.35, 0.45) : vec3(0.3, 1.2, 2.2);
    if (g == 5){
      float chase = pow(0.5 + 0.5 * cos(TAU * (lp.z * 0.42 + uShip.z * 0.55)), 8.0) * saturate(charge * 4.0);
      c = vec3(1.5, 1.15, 0.7) * (1.0 - 0.6 * saturate(charge * 3.0)) + vec3(0.9, 2.0, 6.0) * chase;
      if (t > ${T_ARR.toFixed(2)}){
        c *= smoothstep(0.0, 0.08, (t - 9.35) / 0.75 - (4.4 - lp.z) / 8.8);
        for (int k = 0; k < 3; k++){
          float u = (t - 9.35 - float(k) * 0.72) / 0.75;
          if (u > 0.0 && u < 1.0) c += vec3(1.6, 3.2, 5.4) * exp(-sq((lp.z - mix(4.4, -4.4, u)) * 1.15));
        }
      }
    }
    emit = c * (0.5 + 0.5 * NoV);
  }
  float fres = pow(1.0 - saturate(dot(ng, v)), 3.0);
  float rimE = 1.0 - smoothstep(0.002, 0.016, edgeD);
  if (mat == ${M.BELL} && uBellHeat > 0.02){
    float th = saturate((lp.z + 4.1) / 0.8);
    float temp = uBellHeat * (0.5 + 0.5 * th * th) * (0.9 + 0.2 * noiseT(lp * 4.0).r);
    emit += blackbodyColor(700.0 + 760.0 * temp) * pow(temp, 3.0) * 2.4 * (0.6 + 0.4 * NoV);
  }
  if (uArrHeat > 0.002){
    float h = uArrHeat * (0.6 + 0.8 * noiseT(lp * vec3(1.3, 1.3, 0.7)).b);
    float lead = smoothstep(0.15, 0.75, nl.z);
    float patchH = smoothstep(0.46, 0.68, noiseT(lp * 2.1 + 3.3).g);
    emit += mix(vec3(1.2, 0.24, 0.035), vec3(0.8, 0.8, 1.8), saturate(h * h)) * h * (rimE * (0.02 + 0.55 * lead) * patchH + 0.015 * fres) * ao;
  }
  col = col * (mat == ${M.CORE} ? (group < 0.5 ? 0.24 : 0.2) : 1.0) + emit;

  float veil = smoothstep(0.55, 0.9, noiseT(lp * vec3(0.9, 0.9, 0.35) - vec3(0.0, 0.0, -t * 0.9)).r);
  col += vec3(0.1, 0.24, 0.9) * pow(charge, 3.0) * (fres * 0.3 * (1.0 - 0.65 * smoothstep(0.02, 0.12, uJump.x)) + veil * 0.035 * (1.0 - smoothstep(0.0, 0.5, vStretch))) * ao;
  if (uJump.x > 0.0 && uJump.w < 0.5){
    float u = clamp((uJump.x - (5.8 - lp.z) / 10.8 * 0.10) / 0.30, 0.0, 1.0);
    float uneven = noiseT(lp * vec3(1.1, 1.1, 0.45) + 0.21).b - 0.5;
    float band = smoothstep(0.0, 0.55, u + uneven * 0.12) * step(0.002, u) * (0.45 + 0.35 * saturate(0.5 + uneven * 2.0));
    float facing = saturate(dot(n, uF) * 0.8 + 0.25);
    vec3 pull = vec3(0.5, 1.2, 4.0);
    col += (shadeGGX(n, v, uF, dif + vec3(0.03), max(rough, 0.3), f0) * 0.75 + vec3(0.04 * fres * facing)) * pull * band * ao;
    float turn = saturate(log(1.0 + max(vStretch - 1.0, 0.0)) / log(10.0));
    if (turn > 0.0){
      float str = noiseT(vec3(lp.xy * 3.1, lp.z * 0.11) + 0.31).b;
      str = pow(saturate(1.0 - abs(str * 2.0 - 1.0) * 2.6), 3.0);
      str = mix(0.1, str, saturate(1.6 - (fwidth(lp.x) + fwidth(lp.y)) * 12.0));
      float far = saturate(vStretch / 40.0);
      vec3 own = col * mix(vec3(0.98, 0.99, 1.06), vec3(0.74, 0.84, 1.24), far);
      own = mix(own, own * own / (own + 0.16) * 1.3, 0.55 * turn);
      vec3 rim = vec3(0.14, 0.42, 1.7) * (0.45 * fres * fres + 0.55 * str * (0.25 + far) * turn) * (0.4 + 0.55 * far);
      col = mix(col, own + rim, turn * 0.88);
      col += vec3(0.7, 1.2, 2.6) * smoothstep(0.86, 1.0, u) * (0.05 + 0.22 * fres) * (0.3 + 1.2 * str);
    }
  }
  if (uJump.w > 0.5){
    float back = smoothstep(1.5, 9.0, vDrawn);
    col = mix(col, col * vec3(0.55, 0.78, 1.35) + vec3(0.01, 0.04, 0.16), back * 0.28)
        + vec3(0.2, 0.55, 1.9) * back * fres * fres * 0.2 * ao;
    float b = saturate(uState.y);
    col += vec3(0.25, 0.6, 2.0) * b * 0.08 * fres * fres * fres * ao;
  }
  if (uSlit > 0.001){
    float along = dot(vWorld, uF);
    vec3 across = vWorld - uF * along;
    float c1 = noiseT(across * 0.85 + uF * (along * 0.12 - uState.x * 1.2)).b;
    float c2 = noiseT(across * 1.3 + uF * (along * 0.4 - uState.x * 2.9) + 0.37).g;
    float band = max(cut + (c1 - 0.5) * 1.5 + (c2 - 0.5) * 0.6, 0.0);
    float edge = max(cut + (c1 - 0.5) * 0.35 + (c2 - 0.5) * 0.2, 0.0);
    float hot = saturate(uSlit * 1.6);
    float wide = exp(-band / 1.3) * hot;
    float glow = exp(-band / 0.3) * hot;
    float core = exp(-edge * 9.0) * hot;
    float streak = smoothstep(0.44, 0.76, c2);
    float flat_ = smoothstep(0.65, 0.92, abs(dot(ng, uClip.xyz)));
    core *= 1.0 - 0.88 * flat_;
    glow *= 1.0 - 0.55 * flat_;
    core *= 0.2 + 1.1 * smoothstep(0.38, 0.66, c1);
    col = mix(col, col * vec3(0.34, 0.55, 1.12), wide * 0.6);
    col += vec3(0.02, 0.2, 1.05) * glow * (0.25 + 0.55 * streak) + vec3(0.3, 1.05, 2.8) * core * (0.22 + 0.78 * streak);
    if (dot(ng, v) < -0.08) col = mix(col, vec3(0.012, 0.05, 0.3) + vec3(0.3, 0.85, 2.2) * sq(streak) * (0.12 + 0.88 * glow) * (0.25 + 1.3 * smoothstep(0.4, 0.66, c1)), saturate(uSlit * 3.0));
    col = mix(col, col * vec3(0.4, 0.66, 1.25) + vec3(0.0, 0.012, 0.07), uFresh * 0.38);
  }
  outColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

  const STREAK_VS = `
#include <common>
#include <camera>
layout(location = 0) in vec4 aA;
layout(location = 1) in vec4 aB;
layout(location = 2) in vec4 aC;
uniform float uPixelScale;
out vec2 vLocal;
flat out float vLen, vR;
flat out vec3 vCol;
flat out vec2 vDist;
void main(){
  vec4 ca = uViewProj * vec4(aA.xyz, 1.0), cb = uViewProj * vec4(aB.xyz, 1.0);
  if (ca.w < 0.05 || cb.w < 0.05){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = (ca.xy / ca.w * 0.5 + 0.5) * uViewport, sb = (cb.xy / cb.w * 0.5 + 0.5) * uViewport;
  float r = aA.w * uPixelScale / cb.w;
  vec2 d = sb - sa; float len = max(length(d), 1e-3);
  vec2 ax = d / len, ay = vec2(-ax.y, ax.x);
  float ext = max(r, 1.05) * 2.0 + 3.0;
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext, ext, corner.y));
  vec2 p = sa + ax * local.x + ay * local.y;
  float z = mix(ca.z / ca.w, cb.z / cb.w, corner.x), w = mix(ca.w, cb.w, corner.x);
  vLocal = local; vLen = len; vR = r; vCol = aC.rgb; vDist = vec2(length(aA.xyz - uCamPos), length(aB.xyz - uCamPos));
  gl_Position = vec4((p / uViewport * 2.0 - 1.0) * w, z * w, w);
}`;
  const STREAK_FS = `
#include <common>
#include <scenedepth>
in vec2 vLocal;
flat in float vLen, vR;
flat in vec3 vCol;
flat in vec2 vDist;
out vec4 o;
void main(){
  float t = vLocal.x / vLen, tc = saturate(t);
  float hf = clamp(12.0 / vLen, 0.16, 0.6);
  float I = smoothstep(-0.02, 0.55, t) * (1.0 - smoothstep(1.0 - hf, 1.0 + 0.35 * hf, t));
  float r = vR * (0.3 + 0.7 * pow(tc, 0.7));
  float sig = max(0.6 * r, 0.5);
  I *= min(r / 0.6, 1.0) * (exp(-0.5 * sq(vLocal.y / sig)) + 0.08 * exp(-0.5 * sq(vLocal.y / (3.0 * sig))));
  if (I <= 1e-6) discard;
  float fade = saturate(sceneDistance(gl_FragCoord.xy / uViewport) - mix(vDist.x, vDist.y, tc));
  o = vec4(vCol * I * fade, 0.0);
}`;

  const PLANET_MAP = `
uniform float uThMax, uWedge;
const vec4 WEDGE = vec4(-1.0821041, 0.9075712, 0.03, 0.30);
vec2 uvWedge(vec3 d){ return vec2((atan(d.x, -d.z) - WEDGE.x) / (WEDGE.y - WEDGE.x), (acos(clamp(d.y, -1.0, 1.0)) - WEDGE.z) / (WEDGE.w - WEDGE.z)); }
vec2 uvCap(vec3 d){ float th = acos(clamp(d.y, -1.0, 1.0)); float s = length(d.xz); vec2 h = s > 1e-6 ? d.xz / s : vec2(1.0, 0.0); return 0.5 + 0.5 * h * (th / uThMax); }
vec3 dirFromUV(vec2 uv){
  if (uWedge > 0.5){
    float az = mix(WEDGE.x, WEDGE.y, uv.x), th = mix(WEDGE.z, WEDGE.w, uv.y);
    return vec3(sin(th) * sin(az), cos(th), -sin(th) * cos(az));
  }
  vec2 q = (uv - 0.5) * 2.0; float r = length(q); float th = r * uThMax; vec2 h = r > 1e-6 ? q / r : vec2(1.0, 0.0);
  return vec3(sin(th) * h.x, cos(th), sin(th) * h.y);
}
vec2 uvFromDir(vec3 d){ return uWedge > 0.5 ? uvWedge(d) : uvCap(d); }
void tangentsAt(vec3 d, out vec3 eph, out vec3 eth){
  float th = acos(clamp(d.y, -1.0, 1.0)), az = atan(d.x, -d.z);
  eph = vec3(cos(az), 0.0, sin(az));
  eth = vec3(cos(th) * sin(az), -sin(th), -cos(th) * cos(az));
}
vec3 rotY(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z); }
vec2 abOf(vec3 d){ return vec2(atan(d.x, d.y), atan(-d.z, d.y)); }
`;

  const NOISE_D = `
vec4 noised(vec3 x){
  vec3 i = floor(x), f = fract(x);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  ivec3 c = ivec3(i);
  float a = hashI3(c).x, b = hashI3(c + ivec3(1,0,0)).x, cc = hashI3(c + ivec3(0,1,0)).x, d = hashI3(c + ivec3(1,1,0)).x;
  float e = hashI3(c + ivec3(0,0,1)).x, f1 = hashI3(c + ivec3(1,0,1)).x, g = hashI3(c + ivec3(0,1,1)).x, h = hashI3(c + ivec3(1,1,1)).x;
  float k0 = a, k1 = b - a, k2 = cc - a, k3 = e - a, k4 = a - b - cc + d, k5 = a - cc - e + g, k6 = a - b - e + f1, k7 = -a + b + cc - d + e - f1 - g + h;
  return vec4(k0 + k1*u.x + k2*u.y + k3*u.z + k4*u.x*u.y + k5*u.y*u.z + k6*u.z*u.x + k7*u.x*u.y*u.z,
    du * vec3(k1 + k4*u.y + k6*u.z + k7*u.y*u.z, k2 + k5*u.z + k4*u.x + k7*u.z*u.x, k3 + k6*u.x + k5*u.y + k7*u.x*u.y));
}
float eroded(vec3 p, int oct){
  float s = 0.0, b = 0.55; vec3 d = vec3(0.0);
  for (int i = 0; i < oct; i++){ vec4 n = noised(p); float r = 1.0 - abs(n.x * 2.0 - 1.0); d += n.yzw * (n.x > 0.5 ? -2.0 : 2.0) * 0.5; s += b * r * r / (1.0 + 0.45 * dot(d, d)); b *= 0.55; p = p * 2.07 + vec3(1.7, 9.2, 3.1); }
  return s;
}
vec3 warp3(vec3 p, int o){ return vec3(fbm(p, o), fbm(p + vec3(5.2, 1.3, 8.7), o), fbm(p + vec3(9.1, 4.4, 2.8), o)) - 0.47; }
`;

  const PLANET_FIELDS = `
#include <common>
#include <noise>
${PLANET_MAP}
${NOISE_D}
uniform vec2 uSize;
uniform float uMapRot;
out vec4 o;
float blob(vec2 p, vec2 c, vec2 r, float rot){ vec2 q = rot2(rot) * (p - c) / r; return exp(-dot(q, q)); }
float segd(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
void main(){
  vec3 d = rotY(dirFromUV(gl_FragCoord.xy / uSize), uMapRot);
  vec2 ab = abOf(d);
  vec3 q = d * 1.0 + warp3(d * 13.0, 5) * 0.085;
  vec2 abw = ab + (vec2(fbm(q * 31.0, 5), fbm(q * 31.0 + 7.3, 5)) - 0.47) * 0.06;
  float c = fbm(q * 14.0 + 2.3, 8) - 0.47;
  c += (fbm(q * 46.0 + 8.1, 6) - 0.47) * 0.34;
  vec2 E = abw + vec2(0.028, 0.004);
  float design = 0.24 * blob(E, vec2(0.082, 0.118), vec2(0.05, 0.036), 0.75)
               + 0.2 * blob(E, vec2(0.12, 0.17), vec2(0.07, 0.05), 0.4)
               + 0.12 * blob(E, vec2(0.048, 0.078), vec2(0.022, 0.014), 0.6)
               + 0.12 * blob(abw, vec2(0.006, 0.106), vec2(0.012, 0.007), -0.4)
               + 0.11 * blob(abw, vec2(-0.004, 0.09), vec2(0.008, 0.005), 0.3)
               + 0.16 * blob(abw, vec2(-0.085, 0.115), vec2(0.042, 0.03), -0.5)
               + 0.18 * blob(abw, vec2(-0.165, 0.2), vec2(0.09, 0.045), -0.25)
               + 0.09 * blob(abw, vec2(0.0, 0.265), vec2(0.12, 0.03), 0.1)
               - 0.17 * blob(abw, vec2(-0.028, 0.142), vec2(0.04, 0.055), 0.35)
               - 0.14 * blob(abw, vec2(-0.03, 0.066), vec2(0.04, 0.03), 0.0)
               - 0.12 * blob(E, vec2(0.083, 0.076), vec2(0.022, 0.014), 0.2);
  c += design - 0.045;
  float coast = c;
  float land = smoothstep(-0.004, 0.012, c);
  float r1 = min(segd(E, vec2(0.052, 0.086), vec2(0.077, 0.128)), segd(E, vec2(0.077, 0.128), vec2(0.126, 0.156)));
  float r2 = segd(abw, vec2(-0.115, 0.12), vec2(-0.062, 0.105));
  float belt = max(exp(-sq(r1 / 0.0105)), 0.7 * exp(-sq(r2 / 0.008)));
  belt = max(belt, (1.0 - smoothstep(0.0, 0.11, abs(gnoise(q * 11.0 + 3.1)))) * smoothstep(0.02, 0.09, c) * 0.55);
  belt *= smoothstep(-0.02, 0.03, c);
  float er = eroded(q * 95.0 + warp3(q * 60.0, 3) * 0.9, 9);
  float er2 = eroded(q * 260.0 + 5.0, 6);
  float mount = belt * smoothstep(0.25, 0.75, fbm(q * 40.0, 4) * 1.6 - 0.25 + belt * 0.35);
  float hills = smoothstep(0.42, 0.66, fbm(q * 27.0 + 11.0, 5));
  float h = c > 0.0 ? c * 3.0 : c * 16.0;
  h += land * ((er - 0.35) * 1.0 * hills + (er2 - 0.4) * 0.22 + (fbm(q * 170.0, 6) - 0.47) * 0.35);
  h += mount * (er * 4.6 + er2 * 0.8 - 0.2);
  float m = fbm(q * 19.0 + 31.0, 6) + 0.22 * (1.0 - smoothstep(0.0, 0.08, c)) - 0.06;
  m -= 0.32 * blob(E, vec2(0.11, 0.112), vec2(0.042, 0.032), 0.5);
  m -= 0.2 * blob(E, vec2(0.17, 0.17), vec2(0.05, 0.04), 0.0);
  m += 0.2 * blob(E, vec2(0.052, 0.116), vec2(0.02, 0.035), 0.6);
  m += 0.12 * blob(E, vec2(0.09, 0.19), vec2(0.05, 0.035), 0.0);
  vec2 ic = ab - vec2(-0.1224, -0.0025);
  if (dot(ic, ic) < 0.0004){
    vec2 ir2 = rot2(0.7) * ic;
    float ir = length(ir2 * vec2(0.85, 1.6)) + (fbm(q * 420.0, 5) - 0.47) * 0.0095 + (fbm(q * 1300.0, 3) - 0.44) * 0.0032;
    float isle = smoothstep(0.0036, 0.0030, ir);
    float cone = exp(-sq(ir / 0.0014));
    float gully = eroded(q * 900.0 + 3.0, 5);
    h = mix(h, 0.04 + 0.75 * cone * (0.55 + 0.75 * gully) + 0.08 * (gully - 0.4), isle);
    h = mix(h, max(h, -0.12), smoothstep(0.0058, 0.0042, ir) * (1.0 - isle));
    m = mix(m, 0.72, isle);
    coast = mix(coast, 0.02, isle);
    coast = max(coast, mix(coast, -0.002, smoothstep(0.0062, 0.004, ir)));
    mount = max(mount, cone * isle * 0.5);
  }
  o = vec4(h, m, mount, coast);
}`;

  const PLANET_SHADE = `
#include <common>
#include <noise>
${PLANET_MAP}
${NOISE_D}
uniform vec2 uSize;
uniform float uPR, uMapRot;
uniform sampler2D uFields, uRiver;
uniform vec3 uSunDir;
layout(location = 0) out vec4 oSurf;
layout(location = 1) out vec4 oGeo;
float hAt(vec3 w){ return textureLod(uFields, uvFromDir(w), 0.0).x; }
vec3 riverAt(vec3 w, vec2 off){
  vec2 u = uvWedge(w);
  if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) return vec3(0.0);
  return textureLod(uRiver, u + off, 0.0).rgb;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  vec4 f = textureLod(uFields, uv, 0.0);
  vec3 dw = dirFromUV(uv), d = rotY(dw, uMapRot);
  vec3 eph, eth;
  tangentsAt(dw, eph, eth);
  float h = f.x, m = f.y, mount = f.z, c = f.w;
  float eps = uWedge > 0.5 ? (WEDGE.w - WEDGE.z) / uSize.y : 2.0 * uThMax / uSize.y;
  float ds = eps * uPR;
  vec2 slope = vec2(hAt(normalize(dw + eph * eps)) - hAt(normalize(dw - eph * eps)),
                    hAt(normalize(dw + eth * eps)) - hAt(normalize(dw - eth * eps))) / (2.0 * ds);
  float steep = length(slope);
  vec3 q = d + warp3(d * 40.0, 4) * 0.02;
  float n1 = fbm(q * 90.0, 6), n2 = fbm(q * 330.0, 5), n3 = fbm(q * 1100.0, 4);
  float lat = dot(d, normalize(vec3(-0.42, 0.46, -0.78)));
  float temp = 1.0 - smoothstep(0.2, 0.75, lat) * 0.9 - max(h, 0.0) * 0.085 + (n1 - 0.47) * 0.25;
  vec3 alb; float water = 0.0;
  if (h <= 0.0){
    water = 1.0;
    float depth = -h;
    alb = mix(vec3(0.010, 0.050, 0.070), vec3(0.004, 0.018, 0.043), smoothstep(0.02, 0.45, depth));
    alb = mix(alb, vec3(0.0022, 0.0085, 0.028), smoothstep(0.5, 2.0, depth));
    float shelf = 1.0 - smoothstep(0.0, 0.14 + 0.16 * (n2 - 0.3), depth);
    alb = mix(alb, vec3(0.028, 0.15, 0.15) * (0.75 + 0.6 * n3), shelf * smoothstep(0.45, 0.8, temp));
    float rimg = smoothstep(0.44, 0.62, fbm(q * 28.0 + 5.0, 4));
    alb = mix(alb, vec3(0.08, 0.17, 0.14), (1.0 - smoothstep(0.0, 0.006 + 0.08 * rimg * rimg, depth)) * 0.85 * rimg);
    float swirl = fbm(q * 120.0 + warp3(q * 60.0, 4) * 3.0, 6);
    alb *= 0.85 + 0.3 * swirl;
    vec2 pw_ = vec2(gnoise(q * 260.0), gnoise(q * 260.0 + 5.0)) * vec2(0.004, 0.006);
    float silt = riverAt(dw, pw_).b * smoothstep(0.3, 0.6, swirl + 0.1);
    alb = mix(alb, vec3(0.09, 0.12, 0.085), saturate(silt * 1.4) * 0.8);
    float eddy = fbm(q * 58.0 + warp3(q * 36.0, 5) * 4.5 + 17.0, 6);
    alb = mix(alb, vec3(0.008, 0.052, 0.058), smoothstep(0.52, 0.68, eddy) * 0.75);
    alb = mix(alb, vec3(0.06, 0.09, 0.07), smoothstep(0.55, 0.72, swirl) * (1.0 - smoothstep(0.0, 0.35, depth)) * 0.6);
    float ice = smoothstep(0.2, 0.05, temp + (n2 - 0.47) * 0.5);
    float floes = smoothstep(0.35, 0.55, fbm(q * 420.0, 5));
    alb = mix(alb, vec3(0.55, 0.6, 0.66), ice * floes); water *= 1.0 - ice * floes;
  } else {
    float dry = smoothstep(0.56, 0.4, m + (n1 - 0.47) * 0.35);
    float wet = smoothstep(0.5, 0.64, m + (n2 - 0.47) * 0.25);
    vec3 sand = mix(vec3(0.34, 0.2, 0.085), vec3(0.47, 0.31, 0.145), smoothstep(0.35, 0.65, fbm(q * 55.0, 5)));
    sand = mix(sand, vec3(0.25, 0.092, 0.038), smoothstep(0.5, 0.6, fbm(q * 34.0 + 9.0, 6)));
    sand = mix(sand, vec3(0.12, 0.085, 0.062), smoothstep(0.54, 0.66, fbm(q * 75.0 + 19.0, 5)) * 0.8);
    vec2 ab = abOf(d);
    float dunePhase = dot(ab, vec2(0.82, 0.57)) * 1500.0 + fbm(q * 130.0, 4) * 14.0;
    float dunes = smoothstep(0.55, 0.7, fbm(q * 46.0 + 4.0, 5)) * dry;
    sand *= 1.0 + 0.22 * (abs(fract(dunePhase) - 0.5) * 2.0 - 0.5) * dunes;
    vec3 duneDir = rotY(normalize(vec3(1.0, 0.0, 0.0) - d * d.x) * 0.82 + normalize(vec3(0.0, 0.0, -1.0) + d * d.z) * 0.57, -uMapRot);
    slope += vec2(dot(duneDir, eph), dot(duneDir, eth)) * sin(dunePhase * TAU) * 0.09 * dunes;
    vec3 savanna = mix(vec3(0.17, 0.12, 0.048), vec3(0.11, 0.1, 0.038), n2);
    vec3 grass = mix(vec3(0.07, 0.085, 0.028), vec3(0.1, 0.1, 0.035), n3);
    vec3 forest = mix(vec3(0.016, 0.036, 0.012), vec3(0.034, 0.055, 0.019), smoothstep(0.3, 0.7, n2));
    vec3 boreal = vec3(0.022, 0.038, 0.028);
    vec3 tundra = mix(vec3(0.13, 0.105, 0.075), vec3(0.09, 0.08, 0.05), n1);
    vec3 veg = mix(savanna, grass, smoothstep(0.42, 0.55, m));
    float woods = wet * smoothstep(0.36, 0.56, n1 + (n3 - 0.47) * 0.6);
    veg = mix(veg, temp > 0.55 ? forest : boreal, woods);
    veg = mix(veg, tundra, smoothstep(0.42, 0.24, temp));
    alb = mix(veg, sand, dry * smoothstep(0.3, 0.55, temp));
    vec3 pw = worley2(rot2(0.5) * abOf(d) * 1500.0);
    float farm = smoothstep(0.56, 0.62, fbm(q * 64.0 + 40.0, 4)) * (1.0 - dry) * step(h, 0.3) * step(0.5, temp);
    alb = mix(alb, mix(vec3(0.15, 0.13, 0.05), vec3(0.045, 0.07, 0.02), fract(pw.z * 7.0)), farm * 0.7);
    vec3 rock = mix(vec3(0.085, 0.07, 0.06), vec3(0.19, 0.155, 0.125), n2);
    rock = mix(rock, vec3(0.2, 0.1, 0.055), dry * smoothstep(0.45, 0.6, n1));
    alb = mix(alb, rock, saturate(smoothstep(0.55, 1.4, h + (n2 - 0.47) * 1.2) * 0.8 + smoothstep(0.22, 0.6, steep) * 0.7));
    float line = 0.6 + temp * 3.2;
    float snow = smoothstep(line, line + 0.5, h + (n2 - 0.47) * 1.6 + (n3 - 0.47) * 0.8 - steep * 0.5);
    snow = max(snow, smoothstep(0.24, 0.1, temp + (n2 - 0.47) * 0.45));
    alb = mix(alb, vec3(0.72, 0.75, 0.8), snow);
    float sandy = smoothstep(0.5, 0.66, fbm(q * 36.0 + 23.0, 4) + (n3 - 0.47) * 0.3);
    alb = mix(alb, mix(vec3(0.3, 0.24, 0.15), vec3(0.2, 0.17, 0.11), n2), (1.0 - smoothstep(0.0, 0.008 + 0.045 * sandy * sandy, h)) * 0.75 * sandy * smoothstep(0.3, 0.5, temp));
    float fringe = 1.0 - smoothstep(0.006, 0.022, c);
    alb = mix(alb, mix(vec3(0.04, 0.052, 0.028), vec3(0.085, 0.072, 0.042), n2), fringe * 0.72 * (1.0 - snow));
    float pan = dry * smoothstep(0.6, 0.66, fbm(q * 44.0 + 71.0, 5)) * (1.0 - smoothstep(0.12, 0.4, h));
    vec3 salt = vec3(0.56, 0.5, 0.42) * (0.75 + 0.5 * fbm(q * 700.0, 3));
    alb = mix(alb, salt, pan * 0.85);
    vec2 fg = rot2(0.42) * abOf(d) * uPR;
    float zone = smoothstep(0.57, 0.63, fbm(q * 75.0 + 61.0, 4)) * (1.0 - smoothstep(0.15, 0.45, h)) * smoothstep(0.45, 0.6, temp) * (1.0 - pan);
    if (zone > 0.001){
      vec2 cell = floor(fg / vec2(0.66, 0.48));
      vec3 k = hashI3(ivec3(ivec2(cell), 5));
      vec2 in_ = fract(fg / vec2(0.66, 0.48));
      float border = smoothstep(0.0, 0.14, min(in_.x, 1.0 - in_.x)) * smoothstep(0.0, 0.18, min(in_.y, 1.0 - in_.y));
      vec3 crop = k.x < 0.4 ? vec3(0.045, 0.075, 0.018) : k.x < 0.65 ? vec3(0.14, 0.14, 0.045) : k.x < 0.85 ? vec3(0.19, 0.12, 0.055) : vec3(0.08, 0.05, 0.03);
      crop *= 0.8 + 0.4 * k.y;
      float grid = zone * (1.0 - dry * 0.85) * step(0.25, k.z);
      alb = mix(alb, crop, grid * border * 0.85);
      vec2 pc = floor(fg / 0.62);
      vec3 kp = hashI3(ivec3(ivec2(pc), 9));
      float disc = 1.0 - smoothstep(0.2, 0.27, length(fract(fg / 0.62) - 0.5 - (kp.xy - 0.5) * 0.2) * 0.62);
      alb = mix(alb, kp.x < 0.6 ? vec3(0.04, 0.085, 0.022) : vec3(0.21, 0.14, 0.06), disc * zone * dry * step(0.45, kp.z) * 0.9);
    }
    vec2 warpW = vec2(gnoise(q * 620.0), gnoise(q * 620.0 + 11.0)) * 0.55 + vec2(gnoise(q * 190.0 + 3.0), gnoise(q * 190.0 + 7.0));
    vec3 rv = riverAt(dw, warpW * vec2(0.0011, 0.0016));
    float reach = (fbm(q * 240.0 + 13.0, 3) - 0.47) * 1.6;
    float river = smoothstep(0.12, 0.62, rv.r - max(reach, -0.1) * 0.55 + (n3 - 0.47) * 0.25) * smoothstep(0.0, 0.2, rv.r) * smoothstep(0.0, 0.015, h) * (1.0 - pan);
    float valley = rv.g * (1.0 - pan);
    alb = mix(alb, mix(vec3(0.05, 0.08, 0.026), vec3(0.028, 0.05, 0.016), n2), valley * dry * 0.6 * smoothstep(0.35, 0.62, n3 + 0.2 * valley));
    alb = mix(alb, alb * vec3(0.72, 0.86, 0.74), valley * (1.0 - dry) * 0.6);
    float wash = (1.0 - smoothstep(0.0, 0.06, abs(gnoise(q * 420.0 + warp3(q * 210.0, 3) * 2.2)))) * dry * smoothstep(0.35, 0.6, fbm(q * 55.0 + 4.0, 3)) * (1.0 - smoothstep(0.3, 1.2, h));
    alb = mix(alb, alb * 1.45 + vec3(0.03, 0.022, 0.012), wash * 0.5);
    float held = river * mix(1.0, smoothstep(0.68, 0.95, rv.r), smoothstep(0.35, 0.75, dry));
    float bed = max(river - held, 0.0);
    alb = mix(alb, alb * 1.22 + vec3(0.05, 0.036, 0.018), bed * 0.75);
    alb = mix(alb, vec3(0.028, 0.055, 0.05), saturate(held * 1.2) * 0.8);
    water = max(water, held * 0.7);
    alb *= 0.82 + 0.36 * n3;
  }
  vec3 L = uSunDir;
  float mu = dot(normalize(dw * vec3(7.0, 1.0, 1.0)), L);
  vec3 Lh = normalize(L - dw * dot(dw, L));
  float tanE = mu / sqrt(max(1.0 - mu * mu, 1e-3));
  float vis = 1.0;
  if (h > -0.05){
    float dist = ds * 1.5;
    for (int i = 0; i < 40; i++){
      float hh = hAt(normalize(dw + Lh * (dist / uPR)));
      float ray = max(h, 0.0) + dist * max(tanE, 0.02) + dist * dist / (2.0 * uPR);
      vis = min(vis, saturate(1.0 - (hh - ray) * 4.0 / (0.3 + dist * 0.04)));
      if (vis <= 0.0 || ray > 6.0) break;
      dist *= 1.13; dist += max(ds, 0.12) * 0.6;
    }
  }
  float habit = step(0.0, h) * smoothstep(0.45, 0.6, temp) * (1.0 - smoothstep(0.2, 0.7, h)) * (1.0 - smoothstep(0.05, 0.3, mount));
  habit *= 0.35 + 0.65 * (1.0 - smoothstep(0.0, 0.05, c));
  float pop = smoothstep(0.5, 0.7, fbm(q * 120.0 + 55.0, 5));
  vec3 w1 = worley2(abOf(d) * 420.0 + warp3(q * 200.0, 3).xy * 2.0);
  float core = (1.0 - smoothstep(0.05, 0.34, w1.x)) * step(0.45, w1.z);
  vec3 w2 = worley2(abOf(d) * 1300.0 + 7.0);
  float spark = (1.0 - smoothstep(0.08, 0.3, w2.x)) * step(0.6, w2.z);
  float road = (1.0 - smoothstep(0.0, 0.035, abs(gnoise(q * 340.0 + 3.0)))) * smoothstep(0.52, 0.62, fbm(q * 90.0, 4));
  vec3 w3 = worley2(abOf(d) * 3100.0 + warp3(q * 600.0, 2).xy);
  float speck = 1.0 - smoothstep(0.12, 0.48, w3.x);
  float lane = (1.0 - smoothstep(0.0, 0.028, abs(gnoise(q * 820.0 + 9.0)))) * smoothstep(0.47, 0.62, fbm(q * 150.0 + 3.0, 3));
  float shore = step(0.0, h) * (1.0 - smoothstep(0.0, 0.006, c)) * smoothstep(0.47, 0.62, fbm(q * 200.0 + 17.0, 3)) * smoothstep(0.4, 0.55, temp);
  float city = habit * saturate(core * (0.35 + pop) * (0.4 + 1.1 * speck) + spark * pop * 0.6 + road * pop * 0.5 + lane * (0.2 + pop) * 0.6);
  city = max(city, shore * speck * 0.7);
  {
    vec3 rw = riverAt(dw, warp3(d * 90.0 + 4.0, 3).xy * vec2(0.0016, 0.0022));
    float along = max((1.0 - smoothstep(0.002, 0.02, c)) * step(0.0, h), smoothstep(0.15, 0.55, rw.g));
    city = saturate(city * (0.4 + 1.3 * along) + habit * along * smoothstep(0.5, 0.66, fbm(q * 260.0 + 31.0, 3)) * speck * 0.7);
  }
  float town = smoothstep(0.15, 0.6, city) * (1.0 - water);
  alb = mix(alb, vec3(0.13, 0.12, 0.11) * (0.6 + 0.8 * hash13(floor(d * 5200.0))), town * 0.55);
  oSurf = vec4(sqrt(saturate(alb)), water);
  oGeo = vec4(clamp(slope * 0.8, -1.0, 1.0) * 0.5 + 0.5, vis, city);
}`;

  const CLOUDS_BAKE = `
#include <common>
#include <noise>
${PLANET_MAP}
uniform vec2 uSize;
uniform sampler2D uFields;
out vec4 o;
float blob(vec2 p, vec2 c, vec2 r, float rot){ vec2 q = rot2(rot) * (p - c) / r; return exp(-dot(q, q)); }
float heapsAt(vec2 q, float fine){
  float a = worley2(q * 205.0).x, b = worley2(q * 510.0 + 7.3).x, c = worley2(q * 1230.0 + 3.1).x;
  a = saturate(1.0 - a * a * 1.5); b = saturate(1.0 - b * b * 1.5); c = saturate(1.0 - c * c * 1.5);
  return a * 0.42 + b * 0.33 + c * 0.2 + (fine - 0.47) * 0.32;
}
vec2 segd2(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return vec2(length(pa - ba * h), h); }
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 d = dirFromUV(uv);
  vec2 a = abOf(d);
  float wx = fbm(d * 34.0, 4) - 0.47, wy = fbm(d * 34.0 + vec3(5.2, 1.3, 8.7), 4) - 0.47;
  float sx = fbm(d * 170.0, 3) - 0.47, sy = fbm(d * 170.0 + vec3(3.1, 7.4, 2.2), 3) - 0.47;
  vec2 X = a + vec2(wx, wy) * 0.022 + vec2(sx, sy) * 0.0045;
  float weather = fbm(d * 11.0 + 13.0, 5);
  float billow = fbm(d * 210.0 + vec3(wx, wy, 0.0) * 6.0, 5);
  float fine = fbm(d * 720.0 + vec3(3.0, 0.0, 0.0), 3);
  float tex = smoothstep(0.3, 0.7, billow + (fine - 0.47) * 0.45);

  vec2 rv = a - vec2(0.072, 0.151) + vec2(wx, wy) * 0.005 + vec2(sx, sy) * 0.0022;
  float r = length(vec2(rv.x, rv.y * 1.08));
  float th = atan(rv.y, rv.x);
  float spir = th - 2.3 * log(r + 0.002);
  float arm1 = 0.5 + 0.5 * cos(2.0 * spir + (billow - 0.47) * 2.0 + (weather - 0.47) * 3.0);
  float arm2 = 0.5 + 0.5 * cos(5.0 * spir + (fbm(d * 90.0, 4) - 0.47) * 9.0);
  float torn = smoothstep(0.3, 0.62, fbm(d * 330.0 + vec3(5.0, 0.0, 0.0), 4));
  float feath = gfbm(vec3(cos(spir) * 9.0, sin(spir) * 9.0, r * 700.0), 4);
  float bands = pow(saturate(arm1 * 1.5 - 0.45), 1.6) * (0.5 + 0.55 * arm2 * torn + 0.35 * torn) * smoothstep(0.037, 0.016, r) * (0.45 + 0.85 * tex);
  float cdoR = r * (1.0 + 0.32 * cos(th + 0.6)) + (billow - 0.47) * 0.006 + (fine - 0.47) * 0.002;
  float cdo = smoothstep(0.0135, 0.005, cdoR);
  float eyeR = 0.0019 + (fbm(d * 600.0, 3) - 0.47) * 0.0014;
  float wall = smoothstep(eyeR, eyeR + 0.0014, r) * smoothstep(0.0058, 0.003, r) * (0.55 + 0.45 * tex + 0.45 * cos(th - 2.4));
  float storm = max(max(bands * 0.92, cdo * (0.86 + 0.35 * feath + 0.14 * (billow - 0.47))), wall);
  storm *= 0.3 + 0.7 * smoothstep(eyeR * 0.6, eyeR * 1.5, r);
  float stormReg = smoothstep(0.044, 0.028, r);
  float tall = saturate(0.45 * cdo + 0.4 * wall + 0.3 * bands * arm2) * (0.35 + 0.65 * smoothstep(eyeR * 0.8, eyeR * 1.6, r));
  float cirr = smoothstep(0.03, 0.012, r) * smoothstep(0.008, 0.013, r) * saturate(0.35 + 1.9 * feath) * 0.6;

  vec2 q0 = segd2(X, vec2(0.066, 0.183), vec2(0.045, 0.225));
  float d1 = q0.x, s1 = q0.y * 0.04696;
  q0 = segd2(X, vec2(0.045, 0.225), vec2(0.004, 0.236)); if (q0.x < d1){ d1 = q0.x; s1 = 0.04696 + q0.y * 0.04245; }
  q0 = segd2(X, vec2(0.004, 0.236), vec2(-0.038, 0.222)); if (q0.x < d1){ d1 = q0.x; s1 = 0.08941 + q0.y * 0.04427; }
  q0 = segd2(X, vec2(-0.038, 0.222), vec2(-0.075, 0.19)); if (q0.x < d1){ d1 = q0.x; s1 = 0.13368 + q0.y * 0.04892; }
  q0 = segd2(X, vec2(-0.075, 0.19), vec2(-0.1, 0.165)); if (q0.x < d1){ d1 = q0.x; s1 = 0.1826 + q0.y * 0.03536; }
  s1 /= 0.21796;
  float w = 0.0085 * (1.0 - 0.45 * s1) * (0.65 + 1.3 * smoothstep(0.3, 0.7, fbm(d * 55.0, 4)));
  float band = smoothstep(w * 1.25, w * 0.1, d1 + (billow - 0.47) * 0.012 + (fine - 0.47) * 0.004) * (0.25 + 0.85 * tex);
  float big = saturate(band);
  tall = max(tall, band * smoothstep(0.55, 0.72, billow) * 0.6);
  vec2 uf = vec2(X.x * 0.97 - X.y * 0.23, X.x * 0.23 + X.y * 0.97);
  float frag = smoothstep(0.4, 0.66, fbm(d * 260.0 + vec3(9.0, 0.0, 4.0), 4));
  cirr = max(cirr, smoothstep(0.018, 0.006, d1 - 0.004) * smoothstep(-0.05, 0.3, gfbm(vec3(uf.x * 150.0, uf.y * 520.0 + wx * 3.0, 7.0), 5)) * (0.3 + 0.7 * frag) * 0.6);

  vec3 stp = vec3(d.x + wx * 0.04, d.y, (d.z + wy * 0.04) * 2.3);
  float mass = fbm(stp * 19.0 + 4.0, 7) + (weather - 0.47) * 0.8;
  vec2 Q = a + vec2(wx, wy) * 0.010 + vec2(sx, sy) * 0.0032;
  float heapH = heapsAt(Q, fine);
  float much = smoothstep(0.52, 0.86, mass + (billow - 0.47) * 0.22);
  float lim = mix(0.8, 0.02, pow(much, 0.8));
  float patchy = smoothstep(lim, lim + 0.42, heapH) * smoothstep(0.0, 0.1, much);
  big = max(big, saturate(patchy) * (0.62 + 0.36 * much));
  float milk = smoothstep(0.36, 0.86, mass * 0.55 + 0.45 * fbm(stp * 12.0 + 9.0, 4) + (billow - 0.47) * 0.16);
  cirr = max(cirr, milk * (0.2 + 0.34 * smoothstep(0.35, 0.7, fbm(d * 130.0 + vec3(wx, wy, 2.0) * 4.0, 4))));

  float reg = blob(a, vec2(-0.085, 0.14), vec2(0.045, 0.05), 0.3);
  vec3 wo = worley2(X * 330.0 + vec2((billow - 0.47) * 1.6, (fine - 0.47) * 1.6));
  float cells = smoothstep(0.02, 0.5, wo.y - wo.x) * (0.5 + 0.3 * wo.z + 0.5 * (tex - 0.5));
  big = max(big, saturate(smoothstep(0.3, 0.65, reg + (weather - 0.47) * 0.8) * cells) * 0.8);

  big *= 1.0 - 0.92 * stormReg;
  cirr *= 1.0 - 0.5 * stormReg;
  big = max(big, saturate(storm));

  const vec4 HEAD[4] = vec4[4](vec4(0.03, 0.232, 0.0048, 1.0), vec4(-0.024, 0.208, 0.0038, 2.0), vec4(0.118, 0.172, 0.0046, 3.0), vec4(-0.062, 0.243, 0.0042, 4.0));
  for (int i = 0; i < 4; i++){
    vec2 t = X - HEAD[i].xy + vec2(sx, sy) * 0.002;
    float rr = HEAD[i].z;
    float core = smoothstep(1.25, 0.45, length(t) / rr + (billow - 0.47) * 1.6 + (fine - 0.47) * 0.8);
    big = max(big, core);
    tall = max(tall, core * (0.7 + 0.6 * fine));
    float au = t.x * 0.94 + t.y * 0.34, av = -t.x * 0.34 + t.y * 0.94;
    float an = smoothstep(1.0, 0.3, length(vec2((au - rr * 1.5) / (rr * 2.6), av / (rr * (0.7 + 0.5 * saturate(au / rr))))));
    cirr = max(cirr, an * saturate(0.6 + 1.8 * gfbm(vec3(au * 300.0, av * 1500.0, HEAD[i].w), 4)) * 0.75);
  }

  float cq = gfbm(vec3((X.x * 0.82 + X.y * 0.57) * 110.0, (-X.x * 0.57 + X.y * 0.82) * 300.0 + wx * 3.5, 11.0), 6);
  cirr = max(cirr, smoothstep(0.05, 0.4, cq) * smoothstep(0.49, 0.66, fbm(d * 13.0 + 2.0, 3)) * (0.15 + 0.85 * frag) * 0.4);

  float clear_ = saturate(blob(a, vec2(0.004, 0.108), vec2(0.038, 0.03), 0.3) + blob(a, vec2(0.038, 0.108), vec2(0.022, 0.018), 0.0));
  big *= 1.0 - 0.82 * clear_;
  cirr *= 1.0 - 0.6 * clear_;

  float meso = smoothstep(0.49, 0.68, fbm(d * 52.0 + vec3(7.0, 0.0, 0.0), 4) + (weather - 0.47) * 0.45);
  vec2 wv = rot2(0.55) * X;
  float street = smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(wv.y * 1650.0 + fbm(d * 80.0, 3) * 4.5));
  float keep = saturate(meso * (0.2 + 0.95 * street)) * (1.0 - stormReg);
  float coast = textureLod(uFields, uv, 0.0).a;
  float breeze = smoothstep(0.001, 0.005, coast) * smoothstep(0.03, 0.008, coast);
  keep = keep * (1.0 - 0.6 * smoothstep(-0.002, 0.004, coast)) + breeze * 0.4 * smoothstep(0.38, 0.6, weather) * (1.0 - stormReg);
  keep *= 1.0 - 0.5 * clear_;
  vec3 cd = d + vec3(wx, wy, -wx) * 0.01 + vec3(sx, sy, -sx) * 0.004;
  float n1 = fbm(cd * 560.0, 4);
  float n2 = fbm(vec3(wv.x * 950.0, wv.y * 1800.0, 5.0) + vec3(wx, wy, wx) * 3.0, 3);
  float n0 = fbm(cd * 210.0 + vec3(wx, wy, 0.0) * 4.0, 4);
  float lvl = 0.62 - 0.12 * keep - (n0 - 0.47) * 0.42;
  float heaps = smoothstep(lvl - 0.14, lvl + 0.2, n2 * 0.55 + n1 * 0.45 + (fine - 0.47) * 0.34) * smoothstep(0.36, 0.56, n1);
  float puffs = smoothstep(0.62, 0.95, heapsAt(Q * 2.1 + 0.3, fine) + 0.26 * (keep - 0.5) + 0.34 * (n0 - 0.47));
  heaps = max(heaps * 0.45, puffs);
  float clump = smoothstep(lvl - 0.05, lvl + 0.1, n1) * smoothstep(0.4, 0.62, n2);
  float cu = saturate(heaps * (0.3 + 0.55 * tex) + clump * 0.3) * smoothstep(0.02, 0.22, keep);
  cu *= smoothstep(0.0007, 0.0012, length(a - vec2(0.0042, 0.0556)));
  float veil = smoothstep(0.5, 0.72, fbm(d * 30.0 + vec3(wx, wy, 1.0) * 5.0, 5)) * (0.25 + 0.55 * tex) * (1.0 - clear_) * (1.0 - stormReg);
  float cover = max(max(big, cu * 0.45), veil * 0.3);
  {
    vec2 w0 = vec2(0.058, 0.108), wd = vec2(0.76, 0.65);
    vec2 rel = a - w0 + vec2(sx, sy) * 0.0016;
    float al = dot(rel, wd), sd = dot(rel, vec2(-wd.y, wd.x));
    if (al > -0.012 && al < 0.05 && abs(sd) < 0.016){
      cover *= 1.0 - 0.85 * smoothstep(0.014, 0.005, length(vec2(al - 0.008, sd * 1.6)));
      float wid = 0.0016 + max(al, 0.0) * 0.09;
      float me = sin(al * 560.0 - 1.4) * wid * 0.75 * smoothstep(0.002, 0.012, al);
      float wk = smoothstep(wid, wid * 0.25, abs(sd - me) + (fine - 0.47) * 0.002) * smoothstep(0.001, 0.005, al) * smoothstep(0.045, 0.02, al);
      float grains = smoothstep(0.4, 0.62, fbm(cd * 1700.0 + 11.0, 3));
      float cap = smoothstep(0.0021, 0.0006, length(rel - wd * 0.0012) + (billow - 0.47) * 0.002);
      cover = max(cover, max(wk * (0.25 + 0.75 * grains) * (0.5 + 0.7 * tex), cap * (0.45 + 0.5 * tex)));
    }
  }
  tall = max(tall, heaps * cu * 0.14);
  float gr = fbm(cd * 1500.0 + vec3(wx, wy, wx) * 8.0, 4);
  float crumb = smoothstep(0.34, 0.66, gr);
  cover = saturate(cover - (1.0 - crumb) * 0.1 * (1.0 - cover * 0.75) + (crumb - 0.5) * 0.08 * step(0.02, cover));
  cover *= smoothstep(0.0006, 0.0011, length(a - vec2(0.0042, 0.0556)));
  o = vec4(saturate(cover), billow * 0.45 + fine * 0.3 + gr * 0.25, saturate(cirr), saturate(tall));
}`;

  function buildRivers(field, W, H, OW, OH) {
    const n = W * H;
    const h = new Float32Array(n), level = new Float32Array(n), acc = new Float32Array(n);
    const recv = new Int32Array(n).fill(-1), order = new Int32Array(n), seen = new Uint8Array(n);
    const nrnd = FX.rng(4021), NW = (W >> 2) + 3, NH = (H >> 2) + 3;
    const lattice = new Float32Array(NW * NH);
    for (let i = 0; i < lattice.length; i++) lattice[i] = nrnd();
    const wobble = new Float32Array(n);
    for (let y = 0; y < H; y++) {
      const gy = y / 4, iy = gy | 0, fy = gy - iy, sy_ = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < W; x++) {
        const gx = x / 4, ix = gx | 0, fx = gx - ix, sx_ = fx * fx * (3 - 2 * fx), k = iy * NW + ix;
        wobble[y * W + x] = (lattice[k] * (1 - sx_) + lattice[k + 1] * sx_) * (1 - sy_) + (lattice[k + NW] * (1 - sx_) + lattice[k + NW + 1] * sx_) * sy_;
      }
    }
    for (let i = 0; i < n; i++) { h[i] = field[i * 4]; if (h[i] > 0.02) h[i] = Math.max(0.02, h[i] + (wobble[i] - 0.5) * 0.05); }
    const heap = new Int32Array(n + 1);
    let size = 0;
    const push = (c) => {
      let k = ++size;
      while (k > 1 && level[heap[k >> 1]] > level[c]) { heap[k] = heap[k >> 1]; k >>= 1; }
      heap[k] = c;
    };
    const pop = () => {
      const top = heap[1], last = heap[size--];
      let k = 1;
      while (k * 2 <= size) {
        let j = k * 2;
        if (j < size && level[heap[j + 1]] < level[heap[j]]) j++;
        if (level[heap[j]] >= level[last]) break;
        heap[k] = heap[j];
        k = j;
      }
      heap[k] = last;
      return top;
    };
    let done = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = y * W + x;
        if (h[c] <= 0 || x === 0 || y === 0 || x === W - 1 || y === H - 1) { seen[c] = 1; level[c] = h[c]; push(c); }
      }
    }
    for (let it = 0; it < n && size > 0; it++) {
      const c = pop();
      order[done++] = c;
      const cx = c % W, cy = (c / W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const m = y * W + x;
          if (seen[m]) continue;
          seen[m] = 1;
          recv[m] = c;
          level[m] = Math.max(h[m], level[c] + 1e-4 * Math.hypot(dx, dy) * (0.15 + 3.0 * wobble[m] * wobble[m]));
          push(m);
        }
      }
    }
    for (let y = 0; y < H; y++) {
      const th = 0.03 + (y + 0.5) / H * 0.27;
      const area = Math.sin(th);
      for (let x = 0; x < W; x++) {
        const c = y * W + x;
        acc[c] = h[c] > 0 ? area * (0.25 + 2.5 * Math.max(field[c * 4 + 1] - 0.38, 0)) : 0;
      }
    }
    for (let i = done - 1; i >= 0; i--) {
      const c = order[i], r = recv[c];
      if (r >= 0 && h[c] > 0) acc[r] += acc[c];
    }
    const rnd = FX.rng(977);
    const jx = new Float32Array(n), jy = new Float32Array(n);
    for (let i = 0; i < n; i++) { jx[i] = (rnd() - 0.5) * 0.85; jy[i] = (rnd() - 0.5) * 0.85; }
    const out = new Uint8Array(OW * OH * 4);
    const sx = OW / W, sy = OH / H;
    const stamp = (ax, ay, bx, by, radius, soft, chan, value) => {
      const pad = radius + soft;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad)), x1 = Math.min(OW - 1, Math.ceil(Math.max(ax, bx) + pad));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad)), y1 = Math.min(OH - 1, Math.ceil(Math.max(ay, by) + pad));
      const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy || 1;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const t = Math.min(1, Math.max(0, ((x + 0.5 - ax) * vx + (y + 0.5 - ay) * vy) / len2));
          const d = Math.hypot(x + 0.5 - ax - vx * t, y + 0.5 - ay - vy * t);
          const a = Math.min(1, Math.max(0, (pad - d) / Math.max(soft * 2, 1e-3))) * value;
          const k = (y * OW + x) * 4 + chan;
          if (a * 255 > out[k]) out[k] = a * 255;
        }
      }
    };
    const T = 2.6;
    for (let c = 0; c < n; c++) {
      const r = recv[c];
      if (r < 0 || h[c] <= 0) continue;
      const deep = level[c] - h[c];
      if (deep > 0.16) {
        const x = (c % W + 0.5) * sx, y = (((c / W) | 0) + 0.5) * sy;
        stamp(x, y, x + 0.01, y, 1.9, 0.8, 0, Math.min(1, 0.7 + deep));
        continue;
      }
      if (acc[c] < T * 0.12) continue;
      const cx = c % W, cy = (c / W) | 0, rx = r % W, ry = (r / W) | 0;
      const ax = (cx + 0.5 + jx[c]) * sx, ay = (cy + 0.5 + jy[c]) * sy;
      const bx = (rx + 0.5 + jx[r]) * sx, by = (ry + 0.5 + jy[r]) * sy;
      const q = Math.sqrt(acc[c] / T);
      if (acc[c] >= T) stamp(ax, ay, bx, by, Math.min(0.42 * q - 0.3, 1.8), 0.6, 0, Math.min(1, 0.4 + 0.22 * q));
      stamp(ax, ay, bx, by, Math.min(1.2 * q, 6.0), 1.4, 1, Math.min(1, 0.22 + 0.28 * q));
      if (h[r] <= 0 && acc[c] > T * 3) stamp(bx, by, bx + (bx - ax) * 3, by + (by - ay) * 3, Math.min(1.0 * q, 9.0), 6.0, 2, Math.min(1, 0.25 + 0.1 * q));
    }
    return out;
  }

  const NEB_SKY = `
const vec2 NEB_O = vec2(-8.0, 0.0);
const vec2 NEB_H = vec2(4.0, -2.0);
float gf(float x, float y, float z, int oct){ return gfbm(vec3(x, y, z), oct); }
vec2 flowAE(vec2 ae){ vec2 d = ae - NEB_O; return vec2(0.9135455 * d.x + 0.4067366 * d.y, -0.4067366 * d.x + 0.9135455 * d.y); }
vec2 warpAE(vec2 ae){
  vec2 st = flowAE(ae);
  float wx = gf(st.x * 0.07, st.y * 0.07, 3.1, 3) * 3.2 + gf(st.x * 0.35, st.y * 0.35, 6.3, 5) * 0.42;
  float wy = gf(st.x * 0.07, st.y * 0.07, 9.4, 3) * 3.2 + gf(st.x * 0.35, st.y * 0.35, 1.9, 5) * 0.42;
  float turn = gf(st.x * 0.06, st.y * 0.07, 41.0, 3) * 4.0;
  return st + vec2(wx, wy) + vec2(sin(turn), cos(turn)) * 0.55;
}
`;

  const NEB_DUST = `
#include <common>
#include <noise>
uniform vec2 uSize;
out vec4 o;
${NEB_SKY}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 ae = vec2(uv.x * 160.0 - 80.0, uv.y * 66.0 - 33.0);
  vec2 st = warpAE(ae);
  float s = st.x, t = st.y;
  float tc = 3.0 + 1.6 * sin(s * 0.09 + 0.7) + 3.0 * gf(s * 0.07, 0.5, 0.0, 3);
  float W = max(2.4 + 3.0 * gf(s * 0.11, 4.5, 0.0, 3), 0.7);
  float dist = abs(t - tc) + 2.2 * gf(s * 0.34, t * 0.55, 2.0, 7) + 0.45 * gf(ae.x * 1.4, ae.y * 1.4, 12.0, 5) + 0.08 * gf(ae.x * 4.0, ae.y * 4.0, 13.0, 3);
  float D1 = smoothstep(W, W * 0.4, dist) * smoothstep(36.0, 24.0, s) * smoothstep(-48.0, -38.0, s);
  D1 *= saturate(0.78 + 1.0 * gf(s * 0.21, t * 0.55, 5.0, 6));
  float r = 1.0 - abs(gnoise(vec3(s * 0.09, t * 0.30, 7.7)) + 0.3 * gnoise(vec3(s * 0.27, t * 0.9, 1.3)) + 0.3 * gf(s * 0.8, t * 1.8, 4.0, 4));
  float D2 = smoothstep(0.84, 0.99, r) * smoothstep(8.5, 3.0, abs(t - tc)) * 0.42;
  D2 *= smoothstep(-0.05, 0.3, gf(s * 0.14, t * 0.22, 8.0, 3));
  float wa = ae.x + gf(ae.x * 0.2, ae.y * 0.2, 4.0, 3) * 2.4 + gf(ae.x * 0.9, ae.y * 0.9, 14.0, 4) * 0.7;
  float we = ae.y + gf(ae.x * 0.2, ae.y * 0.2, 12.0, 3) * 2.4 + gf(ae.x * 0.9, ae.y * 0.9, 24.0, 4) * 0.7;
  float elw = -8.6 + 0.2 * wa + 3.2 * gf(wa * 0.10, we * 0.04, 2.2, 4) + 1.3 * gf(wa * 0.34, we * 0.45, 7.0, 5);
  float soft = 0.25 + 1.6 * smoothstep(-0.3, 0.35, gf(wa * 0.23, we * 0.23, 33.0, 4));
  float D3 = smoothstep(soft * 0.5, -soft * 0.9, we - elw) * smoothstep(-20.0, -10.0, wa) * smoothstep(21.0, 10.0, wa) * smoothstep(-9.0, -2.0, we - elw);
  D3 *= 0.45 + 0.6 * smoothstep(-0.35, 0.3, gf(wa * 0.27, we * 0.5, 3.0, 5));
  o = vec4(saturate(D1), saturate(D2), saturate(D3), 1.0);
}`;

  const DUST_T = `
#include <common>
uniform sampler2D uDust;
uniform vec2 uSize;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  float w = abs(uv.y - 0.5);
  float lon = uv.x * TAU, lat = sign(uv.y - 0.5) * (w < 0.4 ? w / 0.8 : 0.5 + (w - 0.4) / 0.2) * 0.5 * PI;
  vec3 rd = vec3(sin(lon) * cos(lat), sin(lat), cos(lon) * cos(lat));
  float front = smoothstep(100.0, 68.0, degrees(acos(clamp(-rd.z, -1.0, 1.0))));
  vec2 ae = vec2(degrees(atan(rd.x, -rd.z)), degrees(asin(clamp(rd.y, -1.0, 1.0))));
  vec3 D = textureLod(uDust, vec2((ae.x + 80.0) / 160.0, (ae.y + 33.0) / 66.0), 0.0).rgb;
  o = vec4(mix(1.0, exp(-(D.x * 2.8 + D.y * 1.7 + D.z * 3.2)), front));
}`;

  const NEB_BAKE = `
#include <common>
#include <noise>
uniform sampler2D uSrc, uDust;
uniform vec2 uSize;
out vec4 o;
${NEB_SKY}
float ridge(vec3 p){
  float s = 0.0, a = 0.55, prev = 1.0;
  for (int i = 0; i < 5; i++){
    float n = 1.0 - abs(gnoise(p));
    n = n * n * n;
    s += n * a * prev;
    prev = saturate(n * 1.6);
    p = p * 2.15 + vec3(3.1, 7.7, 1.9);
    a *= 0.56;
  }
  return s;
}
vec3 warpv(vec3 p){ return vec3(gfbm(p, 3), gfbm(p + vec3(5.2, 1.3, 9.1), 3), gfbm(p + vec3(2.7, 8.4, 3.3), 3)); }
vec3 dustAt(vec2 ae){ return textureLod(uDust, vec2((ae.x + 80.0) / 160.0, (ae.y + 33.0) / 66.0), 0.0).rgb; }
float dustSum(vec2 ae){ vec3 D = dustAt(ae); return saturate(D.x + D.y * 0.65 + D.z); }
float nebGas(vec2 st, vec2 c, vec2 r, float seed){
  float d = length((st - flowAE(c)) / r) + 0.88 * gf(st.x * 0.16, st.y * 0.26, seed, 4);
  d = max(d, 0.0);
  return exp(-d * d * 1.4);
}
float nebCloud(vec2 st, float seed, vec2 f){
  float n = gf(st.x * f.x, st.y * f.y, seed, 4);
  float p = gf(st.x * f.x * 3.0 + 0.8 * n, st.y * f.y * 3.0 + 0.8 * n, seed + 3.0, 4);
  float q = gf(st.x * f.x * 11.0 + 0.9 * p, st.y * f.y * 11.0 + 0.9 * p, seed + 5.0, 4);
  return smoothstep(-0.34, 0.5, n + 0.55 * p + 0.17 * q) * (0.7 + 0.9 * saturate(0.5 + 1.4 * p + 0.65 * q));
}
float nebFil(vec2 st, float seed, vec2 f){
  float m = smoothstep(-0.12, 0.34, gf(st.x * f.x * 1.6, st.y * f.y * 1.3, seed + 2.0, 3));
  if (m <= 0.0) return 0.0;
  float v = gnoise(vec3(st * f, seed)) + 0.35 * gnoise(vec3(st * f * vec2(2.9, 2.7), seed + 4.4)) + 0.3 * gf(st.x * f.x * 7.0, st.y * f.y * 7.0, seed + 8.0, 4);
  float r = saturate(1.0 - abs(v)), r2 = r * r, r4 = r2 * r2;
  return r4 * r4 * r2 * m;
}
vec3 nebFront(vec2 ae){
  vec2 st = warpAE(ae);
  float s = st.x, t = st.y, e;
  vec3 col = vec3(0.0);
  e = nebGas(st, vec2(-23.0, 6.5), vec2(17.0, 8.0), 11.0);
  if (e > 0.003) col += e * (nebCloud(st, 21.0, vec2(0.17, 0.25)) * vec3(0.006, 0.058, 0.1) + nebFil(st, 4.4, vec2(0.2, 0.46)) * vec3(0.012, 0.066, 0.086));
  e = nebGas(st, vec2(11.0, 3.5), vec2(14.0, 6.0), 23.0);
  if (e > 0.003) col += e * (nebCloud(st, 31.0, vec2(0.18, 0.28)) * vec3(0.11, 0.012, 0.022) + nebFil(st, 14.4, vec2(0.22, 0.52)) * vec3(0.088, 0.014, 0.02));
  e = nebGas(st, vec2(-1.0, -3.5), vec2(11.0, 4.5), 37.0);
  if (e > 0.003) col += e * (nebCloud(st, 41.0, vec2(0.19, 0.34)) * vec3(0.132, 0.05, 0.02) + nebFil(st, 24.4, vec2(0.22, 0.62)) * vec3(0.066, 0.031, 0.01));
  e = nebGas(st, vec2(-31.0, -3.0), vec2(9.0, 4.6), 51.0);
  if (e > 0.003) col += e * nebCloud(st, 53.0, vec2(0.2, 0.36)) * vec3(0.092, 0.03, 0.013);
  e = nebGas(st, vec2(30.0, 8.0), vec2(12.0, 6.0), 61.0);
  if (e > 0.003) col += e * (nebCloud(st, 67.0, vec2(0.16, 0.3)) * vec3(0.012, 0.022, 0.092) + nebFil(st, 34.4, vec2(0.18, 0.55)) * vec3(0.016, 0.012, 0.055));
  e = nebGas(st, vec2(22.0, -3.0), vec2(13.0, 5.5), 83.0);
  if (e > 0.003) col += e * (nebCloud(st, 84.0, vec2(0.17, 0.3)) * vec3(0.006, 0.02, 0.052) + nebFil(st, 85.0, vec2(0.2, 0.5)) * vec3(0.007, 0.024, 0.05));
  e = nebGas(st, vec2(38.0, -5.0), vec2(9.0, 5.0), 87.0);
  if (e > 0.003) col += e * nebCloud(st, 88.0, vec2(0.2, 0.36)) * vec3(0.034, 0.012, 0.016);
  e = nebGas(st, vec2(-4.0, 11.0), vec2(9.0, 4.0), 71.0);
  if (e > 0.003) col += e * nebCloud(st, 73.0, vec2(0.3, 0.45)) * vec3(0.045, 0.01, 0.04);
  vec2 hx = ae - NEB_H;
  vec2 hw = hx + vec2(gf(ae.x * 0.25, ae.y * 0.25, 71.0, 5), gf(ae.x * 0.25, ae.y * 0.25, 72.0, 5)) * 3.4
          + vec2(gf(ae.x * 0.9, ae.y * 0.9, 69.0, 4), gf(ae.x * 0.9, ae.y * 0.9, 70.0, 4)) * 0.45;
  float hr = length(vec2(hw.x / 1.6, hw.y));
  float mott = smoothstep(-0.25, 0.35, gf(hw.x * 0.36, hw.y * 0.5, 73.0, 6));
  float fine = saturate(0.5 + 1.5 * gf(hw.x * 1.3, hw.y * 1.7, 74.0, 5));
  float thr_ = nebFil(hw, 79.0, vec2(0.28, 0.4));
  col += exp(-sq(hr / 5.4)) * (0.22 + 0.95 * mott) * (0.65 + 0.7 * fine) * vec3(0.128, 0.041, 0.03);
  col += exp(-sq(hr / 2.9)) * (0.4 + mott * (0.35 + 0.35 * fine) + thr_ * 0.05) * vec3(0.165, 0.077, 0.047);
  col += exp(-sq(hr / 3.8)) * (0.35 + 0.8 * mott) * (0.4 + fine) * vec3(0.006, 0.06, 0.088);
  float glob = smoothstep(0.1, 0.24, gf(hx.x * 0.22 + 4.0, hx.y * 0.3, 75.0, 5) + 0.18 * gf(hw.x * 1.2, hw.y * 1.2, 76.0, 4));
  glob *= smoothstep(1.2, 3.0, hr);
  col *= 1.0 - 0.6 * glob * exp(-sq(hr / 6.0));
  {
    vec2 g = ae * 6.0;
    ivec2 id = ivec2(floor(g));
    vec3 h = hashI3(ivec3(id, 61)), h2 = hashI3(ivec3(id, 62));
    float dense = 0.07 + 0.66 * smoothstep(-0.05, 0.28, gf(ae.x * 0.12, ae.y * 0.16, 63.0, 4) + 0.45 * gf(ae.x * 0.5, ae.y * 0.6, 64.0, 4)) + 0.22 * exp(-sq((t - 1.0) / 9.0));
    if (h2.x < dense){
      vec2 d = (fract(g) - 0.2 - 0.6 * h.xy) / 6.0 * vec2(cos(radians(ae.y)), 1.0);
      col += mix(vec3(1.0, 0.75, 0.55), vec3(0.75, 0.85, 1.2), h2.y) * (0.006 + 0.3 * pow(h.z, 11.0)) * exp(-dot(d, d) / 0.0009);
    }
  }
  float bx = (t - 1.0 + 3.0 * gf(s * 0.05, t * 0.05, 90.0, 3)) / 9.0;
  col += exp(-bx * bx) * (0.35 + 1.3 * smoothstep(-0.3, 0.45, gf(s * 0.22, t * 0.3, 91.0, 6))) * vec3(0.011, 0.0098, 0.012);
  col += smoothstep(-0.2, 0.4, gf(s * 0.09, t * 0.12, 93.0, 5)) * vec3(0.003, 0.0044, 0.0095);

  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  if (lum > 0.004){
    vec2 ds = st * vec2(0.55, 1.25) + vec2(gf(st.x * 0.35, st.y * 0.6, 95.0, 3), gf(st.x * 0.35, st.y * 0.6, 96.0, 3)) * 1.7;
    float r1 = saturate(1.0 - abs(gnoise(vec3(ds, 97.0)) + 0.45 * gnoise(vec3(ds * 2.2 + 1.7, 98.0))));
    float where_ = smoothstep(-0.2, 0.25, gf(st.x * 0.28, st.y * 0.45, 94.0, 3));
    col *= mix(1.0, 0.93 + 0.2 * sq(sq(r1)), smoothstep(0.004, 0.05, lum) * (0.3 + 0.7 * where_));
  }
  vec3 D = dustAt(ae);
  float T = exp(-(D.x * 2.8 + D.y * 1.7 + D.z * 3.2));
  col *= T * vec3(1.0, 0.9, 0.8) + (1.0 - T) * vec3(0.02, 0.0, 0.0);
  col += (1.0 - T) * vec3(0.0055, 0.0032, 0.0078) * (0.5 + 1.0 * saturate(0.5 + gf(ae.x * 0.6, ae.y * 0.6, 58.0, 4)));
  {
    vec2 cw = ae + vec2(gf(ae.x * 0.16, ae.y * 0.16, 81.0, 4), gf(ae.x * 0.16, ae.y * 0.16, 82.0, 4)) * 5.0;
    vec2 rl = vec2(0.82 * cw.x - 0.57 * cw.y, 0.57 * cw.x + 0.82 * cw.y);
    float lace = 1.0 - abs(gnoise(vec3(rl.x * 0.16, rl.y * 0.42, 83.0)) + 0.35 * gf(rl.x * 0.6, rl.y * 1.3, 84.0, 5));
    lace = smoothstep(0.82, 0.98, lace) * smoothstep(-0.1, 0.2, gf(ae.x * 0.11, ae.y * 0.11, 85.0, 3));
    float knots = smoothstep(0.16, 0.24, gf(cw.x * 0.42, cw.y * 0.55, 86.0, 6) + 0.25 * gf(cw.x * 1.9, cw.y * 1.9, 87.0, 4));
    col *= 1.0 - 0.22 * max(lace * 0.7, knots * 0.9) * smoothstep(3.5, 8.0, hr);
  }
  vec2 dv = NEB_H - ae;
  float dl = length(dv) + 1e-3;
  vec2 u = dv / dl;
  float Dc = saturate(D.x + D.y * 0.65 + D.z);
  float rim = saturate((Dc - 0.5 * (dustSum(ae + u * 0.12) + dustSum(ae + u * 0.28))) * 1.5) * 0.5;
  float halo = saturate((Dc - dustSum(ae + u * 0.4)) * 1.1) * 0.13 + saturate((Dc - dustSum(ae + u * 1.1))) * 0.05;
  float att = exp(-dl / 17.0);
  float vary = 0.12 + 1.1 * smoothstep(-0.2, 0.4, gf(ae.x * 0.42, ae.y * 0.42, 55.0, 5));
  float crisp = 0.55 + 0.9 * saturate(0.5 + 1.6 * gf(ae.x * 3.1, ae.y * 3.1, 59.0, 4));
  col += (rim * 1.5 * crisp + halo) * vary * (vec3(0.6, 0.3, 0.095) * att + vec3(0.02, 0.058, 0.08) * (1.0 - att));
  float outg = saturate((dustSum(ae - u * 0.45) - Dc) * 1.3) * 0.55 + saturate(dustSum(ae - u * 1.2) - Dc) * 0.35;
  if (outg > 0.0){
    float streak = saturate(0.5 + 1.6 * gf(atan(-dv.y, -dv.x) * 22.0, dl * 0.4, 63.0, 4));
    col += outg * streak * att * vary * vec3(0.088, 0.042, 0.025);
  }
  float thin = Dc * (1.0 - Dc) * 1.5 + Dc * 0.16 * smoothstep(-0.2, 0.5, gf(ae.x * 0.3, ae.y * 0.3, 57.0, 5));
  col += thin * (vec3(0.02, 0.008, 0.004) * att + vec3(0.001, 0.0018, 0.0036));
  if (dot(hx, hx) < 120.0){
    for (int i = 0; i < 38; i++){
      vec3 h = hashI3(ivec3(i, 7, 41)), h2 = hashI3(ivec3(i, 9, 43));
      vec2 cen = i < 10 ? vec2(-0.9, 0.5) : i < 16 ? vec2(2.4, -0.7) : i < 21 ? vec2(-3.1, -1.3) : vec2(0.3, 0.1);
      float spread = i < 21 ? 0.9 : 5.0;
      vec2 d = hx - cen - (h.xy + h2.xy - 1.0) * spread * vec2(1.35, 0.9);
      float d2 = dot(d, d), b = 0.04 + 2.4 * pow(h.z, 7.0);
      col += (b * exp(-d2 / 0.0018) + b * 0.018 * exp(-d2 / 0.07)) * (h2.z < 0.7 ? vec3(0.72, 0.85, 1.0) : vec3(1.0, 0.82, 0.62)) * (1.0 - 0.8 * glob);
    }
  }
  return col;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  float w = abs(uv.y - 0.5);
  float lon = uv.x * TAU, lat = sign(uv.y - 0.5) * (w < 0.4 ? w / 0.8 : 0.5 + (w - 0.4) / 0.2) * 0.5 * PI;
  vec3 rd = vec3(sin(lon) * cos(lat), sin(lat), cos(lon) * cos(lat));
  float front = smoothstep(100.0, 68.0, degrees(acos(clamp(-rd.z, -1.0, 1.0))));
  vec3 c = vec3(0.0);
  if (front < 1.0){
    uv.y = lat / PI + 0.5;
    vec2 h = 0.5 / vec2(textureSize(uSrc, 0));
    c = 0.25 * (textureLod(uSrc, uv + h, 0.0).rgb + textureLod(uSrc, uv - h, 0.0).rgb + textureLod(uSrc, uv + vec2(h.x, -h.y), 0.0).rgb + textureLod(uSrc, uv + vec2(-h.x, h.y), 0.0).rgb);
    float gas = smoothstep(0.0025, 0.03, dot(c, vec3(0.3, 0.55, 0.15)));
    vec3 q = rd * 5.5 + warpv(rd * 3.1) * 1.15;
    float where_ = smoothstep(-0.08, 0.22, gfbm(q * 0.55 + 20.0, 3));
    float f = ridge(q * 1.6 + warpv(q * 1.7) * 0.32);
    c *= mix(1.0, 0.72 + 1.1 * f, gas * (0.35 + 0.65 * where_));
    c *= 1.0 + 0.4 * gfbm(q * 7.0, 4) * gas;
    float d = gfbm(q * 1.15 + 11.0, 5) + gfbm(q * 6.0, 3) * 0.2;
    c *= 1.0 - 0.7 * smoothstep(0.03, 0.24, d) * gas;
  }
  if (front > 0.0){
    vec2 ae = vec2(degrees(atan(rd.x, -rd.z)), degrees(asin(clamp(rd.y, -1.0, 1.0))));
    c = mix(c, nebFront(ae), front);
  }
  o = vec4(max(c, vec3(0.0)), 1.0);
}`;

  const PLANET_ENV = `
#include <common>
#include <noise>
#include <sky>
${PLANET_MAP}
uniform sampler2D uSurf, uGeo, uCloudTex;
uniform sampler2D uSurfCap, uGeoCap, uCloudCap;
uniform vec3 uPC; uniform float uPR;
uniform vec3 uPSunDir, uPSunCol;
uniform float uLoop, uStretch;
uniform vec3 uJumpDir;
uniform vec3 uWakeA, uWakeB, uWakeCol;
uniform vec3 uFlashP, uFlashCol;
uniform vec3 uRiftP, uRiftCol;
uniform vec3 uEvent;
uniform sampler2D uNeb, uDustT;
uniform vec2 uFlow;
const float HR = 3.4, HM = 1.15, ATOP = 24.0;
const vec3 BR = vec3(0.0031, 0.0072, 0.0176) * 1.6;
const float BM = 0.0053;
const vec2 FLOW_W = vec2(0.0067, 0.0144);
const vec3 GLINT = vec3(0.2706, 0.1908, -0.9436);

float chapman(float X, float h, float c){
  float s = sqrt(X + h);
  if (c >= 0.0) return s / (s * c + 1.0) * exp(-h);
  float x0 = sqrt(max(1.0 - c * c, 0.0)) * (X + h);
  float c0 = sqrt(x0);
  return 2.0 * c0 * exp(min(X - x0, 30.0)) - s / (1.0 - s * c) * exp(-h);
}
uniform float uMapRot;
vec3 litN(vec3 d){ return normalize(d * vec3(7.0, 1.0, 1.0)); }
float sunMu(vec3 d){ return dot(litN(d), uPSunDir); }
vec3 sunT(vec3 p){
  vec3 rp = p - uPC; float r = length(rp), mu = sunMu(rp / r), alt = max(r - uPR, 0.0);
  float odR = HR * chapman(uPR / HR, alt / HR, mu), odM = HM * chapman(uPR / HM, alt / HM, mu);
  float low = 1.0 + 3.5 * (1.0 - smoothstep(-0.02, 0.22, mu));
  return exp(-(BR * odR * low + BM * 1.1 * odM));
}
vec2 isphere(vec3 ro, vec3 rd, float rad){
  vec3 oc = ro - uPC; float b = dot(oc, rd);
  vec3 q = oc - b * rd; float h = rad * rad - dot(q, q);
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
vec3 scatter(vec3 ro, vec3 rd, float t0, float t1, out vec3 trans){
  const int N = 18;
  float mu = dot(rd, uPSunDir);
  float phR = 0.0597 * (1.0 + mu * mu);
  float g = 0.76, phM = 0.0796 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
  float odR = 0.0, odM = 0.0;
  vec3 sumR = vec3(0.0), sumM = vec3(0.0), sumA = vec3(0.0);
  float tc = clamp(dot(uPC - ro, rd), t0, t1);
  float prev = t0;
  for (int i = 1; i <= N; i++){
    float u = float(i) / float(N);
    float split = (tc - t0) / max(t1 - t0, 1e-3);
    float t;
    if (u <= split){ float k = 1.0 - u / max(split, 1e-3); t = tc - (tc - t0) * pow(k, 1.6); }
    else { float k = (u - split) / max(1.0 - split, 1e-3); t = tc + (t1 - tc) * pow(k, 1.6); }
    float ds = t - prev; float tm = 0.5 * (t + prev); prev = t;
    vec3 p = ro + rd * tm;
    float alt = max(length(p - uPC) - uPR, 0.0);
    float dR = exp(-alt / HR) * ds, dM = exp(-alt / HM) * ds;
    odR += dR; odM += dM;
    vec3 T = exp(-(BR * (odR - 0.5 * dR) + BM * 1.1 * (odM - 0.5 * dM)));
    vec3 S = sunT(p);
    sumR += dR * T * S; sumM += dM * T * S; sumA += dR * T * (0.25 + S);
  }
  trans = exp(-(BR * odR + BM * 1.1 * odM));
  vec3 col = uPSunCol * (BR * phR * sumR * 1.6 + BM * phM * sumM * 0.8);
  col += vec3(0.0035, 0.0065, 0.016) * BR * sumA * 2.0;
  col *= 1.0 + vec3(0.9, 0.45, 0.12) * pow(max(mu, 0.0), 4.0);
  return col;
}
float wedgeW(vec2 w){ vec2 m = min(w, 1.0 - w); return saturate(m.x / 0.035) * saturate(m.y / 0.055); }
vec4 deck(sampler2D tex, vec2 uv, vec2 flow, vec2 gx, vec2 gy){
  float p0 = fract(uLoop), p1 = fract(uLoop + 0.5);
  float w0 = smoothstep(0.43, 0.57, 1.0 - abs(2.0 * p0 - 1.0) + clamp((noiseT(vec3(uv * 9.0, 0.41)).b - 0.5) * 1.3, -0.37, 0.37));
  if (w0 <= 0.0) return textureGrad(tex, uv + flow * (p1 - 0.5), gx, gy);
  if (w0 >= 1.0) return textureGrad(tex, uv + flow * (p0 - 0.5), gx, gy);
  return mix(textureGrad(tex, uv + flow * (p1 - 0.5), gx, gy), textureGrad(tex, uv + flow * (p0 - 0.5), gx, gy), w0);
}
vec4 cloudsAt(vec3 dir, vec2 gx, vec2 gy){
  vec2 w = uvWedge(dir);
  float k = wedgeW(w);
  vec4 c = vec4(0.0);
  if (k > 0.0) c = deck(uCloudTex, w, FLOW_W, gx, gy);
  if (k < 1.0) c = mix(deck(uCloudCap, uvCap(dir), uFlow, gx * 0.4, gy * 0.4), c, k);
  return c;
}
float cloudAlpha(float c){ return smoothstep(0.05, 0.7, c); }
vec3 lineLight(vec3 p, vec3 n){
  vec3 ab = uWakeB - uWakeA; float h = clamp(dot(p - uWakeA, ab) / dot(ab, ab), 0.0, 1.0);
  vec3 L = uWakeA + ab * h - p; float d2 = dot(L, L) + 90.0;
  vec3 F = uFlashP - p; float f2 = dot(F, F) + 400.0;
  return uWakeCol * max(dot(n, L / sqrt(d2)), 0.0) / d2 + uFlashCol * max(dot(n, F / sqrt(f2)), 0.0) / f2;
}
${NEB_MAP}
vec3 eventAir(vec3 rd, vec3 trans){
  return uEvent * pow(max(dot(rd, uJumpDir), 0.0), 24.0) * (1.0 - trans);
}
vec3 deepSky(vec3 rd){
  vec2 uv = nebUV(rd);
  vec3 neb;
  float a = acos(clamp(dot(rd, uJumpDir), -1.0, 1.0));
  float pull = uStretch * (0.1 + 0.55 * smoothstep(0.02, 0.6, a)) * exp(-a * 0.8) * (1.0 - smoothstep(0.2, 0.34, a));
  if (pull > 0.001){
    vec3 sum = vec3(0.0); float wsum = 0.0;
    vec2 prev = uv;
    for (int i = 0; i <= 20; i++){
      float k = float(i) / 20.0, w = pow(max(1.0 - k, 0.0), 1.4) + 0.02;
      vec2 next = nebUV(normalize(mix(rd, uJumpDir, float(i + 1) / 20.0 * pull)));
      vec2 step_ = next - prev; step_.x -= floor(step_.x + 0.5);
      vec2 size = vec2(textureSize(uNeb, 0));
      vec2 acr = normalize(vec2(-step_.y * size.y, step_.x * size.x) + 1e-6) / size;
      vec3 c = textureGrad(uNeb, prev, step_ * 1.25, acr).rgb;
      float lw = w * (0.09 + dot(c, vec3(0.3, 0.55, 0.15)));
      sum += c * lw; wsum += lw;
      prev = next;
    }
    neb = sum / wsum;
  } else {
    neb = textureLod(uNeb, uv, 0.0).rgb;
  }
  float nl = dot(neb, vec3(0.3, 0.55, 0.15));
  neb *= 0.3 + 0.55 * nl / (nl + 0.07);
  return neb * (0.78 / (1.0 + nl * 1.6));
}
vec3 skyStars(vec3 rd){
  float a = acos(clamp(dot(rd, uJumpDir), -1.0, 1.0));
  float thick = 0.12 + 0.88 * textureLod(uDustT, nebUV(rd), 0.0).r;
  return fxStarField(rd) * 0.75 * thick * (1.0 - smoothstep(0.02, 0.15, uStretch) * (1.0 - smoothstep(0.3, 0.55, a)) * (0.45 + 0.5 * smoothstep(0.02, 0.2, a)));
}
float lampGrid(vec2 q, mat2 toPx, float cell, float keep, int seed){
  vec2 g = q / cell, i = floor(g);
  float v = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec3 h = hashI3(ivec3(ivec2(i) + ivec2(x, y), seed));
    if (h.z > keep) continue;
    vec2 px = toPx * ((i + vec2(float(x), float(y)) + 0.15 + 0.7 * h.xy) * cell - q);
    v += (0.3 + 1.4 * fract(h.z * 37.0)) * exp(-dot(px, px) * 1.6);
  }
  return v;
}
vec3 cityLights(vec2 q, vec2 qx, vec2 qy, float dens){
  float keep = smoothstep(0.02, 0.55, dens);
  if (keep <= 0.0) return vec3(0.0);
  mat2 J = mat2(qx, qy);
  float det = J[0][0] * J[1][1] - J[1][0] * J[0][1];
  float big = max(length(qx), length(qy));
  float v = 0.0;
  if (abs(det) > 1e-14){
    mat2 toPx = inverse(J);
    float c1 = 0.0007, c2 = 0.00024;
    float f1 = smoothstep(1.2, 2.6, c1 / big), f2 = smoothstep(1.2, 2.6, c2 / big);
    if (f1 > 0.0) v += lampGrid(q, toPx, c1, keep * 0.75, 71) * f1;
    if (f2 > 0.0) v += lampGrid(q, toPx, c2, keep * 0.55, 72) * 0.55 * f2;
    float perPx = abs(det);
    v += (1.0 - f1) * keep * 0.75 * min(1.9 * perPx / (c1 * c1), 0.55) + (1.0 - f2) * keep * 0.3 * min(1.9 * perPx / (c2 * c2), 0.4);
  }
  float warm = smoothstep(0.35, 0.65, noiseT(vec3(q * 37.0, 0.3)).b);
  return mix(vec3(1.0, 0.56, 0.2), vec3(1.0, 0.84, 0.6), warm) * v + vec3(1.0, 0.5, 0.16) * keep * keep * 0.05;
}
float cloudTop(vec4 c, float near){ return c.r * 0.3 + c.a * 0.7 + (c.g - 0.47) * 0.45 * min(c.r * 2.0, 1.0) + near; }
float heap(vec3 dir, float foot){
  float v = (noiseT(dir * 137.0 + vec3(0.0, 0.0, -uLoop)).r - 0.62) * 0.55 * saturate(1.7 - foot / 1.9);
  float f2 = saturate(1.7 - foot / 0.62);
  if (f2 > 0.0) v += (noiseT(dir * 463.0 + vec3(1.0, 0.0, -3.0) * uLoop).r - 0.62) * 0.42 * f2;
  float f3 = saturate(1.7 - foot / 0.21);
  if (f3 > 0.0) v += (noiseT(dir * 1501.0 + vec3(2.0, 0.0, -9.0) * uLoop).r - 0.62) * 0.26 * f3;
  return v;
}
float nearBillow(vec3 dir, float fine){
  float v = (noiseT(dir * 137.0 + vec3(0.0, 0.0, -uLoop)).r - 0.62) * 0.11;
  if (fine > 0.0) v += (noiseT(dir * 463.0 + vec3(1.0, 0.0, -3.0) * uLoop).b - 0.5) * 0.07 * fine;
  return v;
}
vec3 aurora(vec3 ro, vec3 rd, float tMax){
  vec2 h0 = isphere(ro, rd, uPR + 40.0);
  if (h0.y <= 0.0) return vec3(0.0);
  float t0 = max(h0.x, 0.0), t1 = min(h0.y, tMax);
  vec2 h1 = isphere(ro, rd, uPR + 17.0);
  if (h1.x > 0.0) t1 = min(t1, h1.x);
  if (t1 <= t0) return vec3(0.0);
  vec3 cp = ro + rd * max(-dot(ro - uPC, rd), 0.0) - uPC;
  float night = 1.0 - smoothstep(-0.2, 0.05, sunMu(normalize(cp)));
  if (night <= 0.0) return vec3(0.0);
  const vec3 POLE = vec3(-0.4210, 0.4610, -0.7817);
  vec3 e1 = normalize(cross(POLE, vec3(0.0, 1.0, 0.0))), e2 = cross(POLE, e1);
  vec3 acc = vec3(0.0);
  float dt = (t1 - t0) / 8.0;
  for (int i = 0; i < 8; i++){
    vec3 p = ro + rd * (t0 + dt * (float(i) + 0.5)) - uPC;
    float r = length(p), alt = r - uPR;
    vec3 n = p / r;
    float cang = dot(n, POLE);
    if (cang < 0.7 || cang > 0.865) continue;
    float ang = acos(cang);
    float phi = atan(dot(n, e2), dot(n, e1));
    vec2 ring = vec2(cos(phi), sin(phi));
    float wob = gnoise(vec3(ring * 5.0, uLoop * 0.0)) * 0.05 + gnoise(vec3(ring * 17.0, 3.0)) * 0.018;
    float band = exp(-sq((ang - 0.665 - wob) / 0.022));
    if (band < 0.01) continue;
    vec2 drift = vec2(cos(uLoop * TAU), sin(uLoop * TAU)) * 0.6;
    float rays = smoothstep(0.0, 0.6, gnoise(vec3(ring * 90.0 + drift, 7.0))) * 0.8 + 0.3;
    float low = smoothstep(17.0, 20.0, alt) * exp(-max(alt - 20.0, 0.0) / 7.0);
    vec3 tint = mix(vec3(0.02, 0.16, 0.07), vec3(0.09, 0.012, 0.03), smoothstep(22.0, 34.0, alt));
    acc += tint * band * rays * low * dt;
  }
  return acc * 0.013 * night;
}
vec3 stormLight(vec3 dc, float cover){
  vec3 sum = vec3(0.0);
  float tNow = uLoop * 12.0;
  for (int i = 0; i < 9; i++){
    float fi = float(i);
    float at = fi * 1.31 + 0.35;
    float dtm = tNow - at;
    if (dtm < 0.0 || dtm > 0.45) continue;
    vec3 h = hashI3(ivec3(i, 3, 91));
    vec2 ab = vec2(mix(-0.11, -0.045, h.x), mix(0.13, 0.215, h.y));
    vec3 c = normalize(vec3(tan(ab.x), 1.0, -tan(ab.y)));
    float ang = length(dc - c);
    float flick = exp(-dtm * 14.0) + 0.6 * exp(-abs(dtm - 0.13) * 30.0) + 0.35 * exp(-abs(dtm - 0.27) * 24.0);
    sum += vec3(0.5, 0.6, 0.95) * flick * (exp(-sq(ang / 0.0026)) * 0.5 + exp(-sq(ang / 0.009)) * 0.08) * (0.4 + 0.8 * h.z);
  }
  return sum * smoothstep(0.1, 0.6, cover);
}
uniform vec4 uLensAt;
uniform vec2 uLensAB;
uniform float uLensAmt;
vec3 bentRay(vec3 ro, vec3 rd){
  if (uLensAmt <= 0.0) return rd;
  vec4 c = uViewProj * vec4(ro + rd * 100.0, 1.0);
  if (c.w <= 0.0) return rd;
  vec2 half_ = vec2(0.5 * uViewport.x / uViewport.y, 0.5), at = c.xy / c.w * half_;
  vec2 e = uLensAt.zw, f = vec2(-e.y, e.x);
  vec2 q = vec2(dot(at - uLensAt.xy, e), dot(at - uLensAt.xy, f)) / uLensAB;
  float k0 = length(q), k1 = length(q / uLensAB);
  float d = k0 * (k0 - 1.0) / max(k1, 1e-4);
  float k = smoothstep(0.0, 0.19, d) * (1.0 - smoothstep(0.19, 0.42, d));
  if (k <= 0.0) return rd;
  float swell = 0.75 + 0.5 * vnoise(vec3(q / k0 * 1.7, uLoop * 30.0));
  vec2 m = normalize(q / uLensAB);
  at -= (e * m.x + f * m.y) * uLensAmt * swell * k;
  return rayDir((at / half_ * 0.5 + 0.5) * uViewport);
}
vec3 fxEnvironment(vec3 ro, vec3 rd, out float dist){
  dist = -1.0;
  rd = bentRay(ro, rd);
  vec2 ha = isphere(ro, rd, uPR + ATOP);
  vec2 hs = isphere(ro, rd, uPR);
  vec2 hc = isphere(ro, rd, uPR + 2.6);
  bool ground = hs.x > 0.0;
  float tg = ground ? hs.x : max(-dot(ro - uPC, rd), 0.0);
  vec3 p = ro + rd * tg;
  vec3 d = normalize(p - uPC);
  vec2 uvw = uvWedge(d);
  vec2 uvx = dFdx(uvw), uvy = dFdy(uvw);
  float tcl = hc.x > 0.0 ? hc.x : tg;
  vec3 pc = ro + rd * tcl;
  vec3 dc = normalize(pc - uPC);
  vec2 cuv = uvWedge(dc);
  vec2 cx = dFdx(cuv), cy = dFdy(cuv);
  vec2 abq = abOf(d), abx = dFdx(abq), aby = dFdy(abq);
  float footprint = length(fwidth(p));
  float cfoot = length(fwidth(pc));
  if (!ground){ uvx *= 0.02; uvy *= 0.02; }
  if (hc.x <= 0.0){ cx *= 0.02; cy *= 0.02; }

  vec3 col;
  float cityDens = 0.0;
  if (ground){
    dist = hs.x;
    float k = wedgeW(uvw);
    vec4 S = vec4(0.0), G = vec4(0.0);
    if (k > 0.0){ S = textureGrad(uSurf, uvw, uvx, uvy); G = textureGrad(uGeo, uvw, uvx, uvy); }
    if (k < 1.0){
      vec2 uc = uvCap(d);
      S = mix(textureGrad(uSurfCap, uc, uvx * 0.4, uvy * 0.4), S, k);
      G = mix(textureGrad(uGeoCap, uc, uvx * 0.4, uvy * 0.4), G, k);
    }
    cityDens = G.a;
    vec3 alb = S.rgb * S.rgb; float water = S.a;
    alb = mix(alb, mix(vec3(dot(alb, vec3(0.3, 0.6, 0.1))), alb, 0.62) * vec3(0.98, 1.0, 1.04), 1.0 - water);
    vec3 eph, eth; tangentsAt(d, eph, eth);
    vec2 sl = (G.rg * 2.0 - 1.0) / 0.8;
    float fade = saturate(1.0 - footprint / 0.8);
    float grain = (noiseT(d * 97.0).b - 0.5) * 0.6 + (noiseT(d * 241.0).g - 0.5) * 0.45;
    alb *= 1.0 + grain * (1.0 - water) * 0.4 * fade;
    sl += (vec2(noiseT(d * 131.0 + 0.31).b, noiseT(d * 131.0 + 0.77).b) - 0.5) * 0.5 * (1.0 - water) * fade;
    vec3 n = normalize(d - (eph * sl.x + eth * sl.y) * mix(2.3, 1.0, water));
    float mu = sunMu(d);
    n = normalize(n + litN(d) - d);
    vec3 T = sunT(p + d * 0.2);
    vec3 ps = normalize(p + uPSunDir * (2.7 / max(mu, 0.3)) - uPC);
    vec4 cs_ = cloudsAt(ps, cx * 2.0, cy * 2.0);
    vec4 cs2 = cloudsAt(normalize(p + uPSunDir * (1.35 / max(mu, 0.3)) - uPC), cx, cy);
    float cs = (1.0 - mix(0.74, 0.92, cs_.r) * cloudAlpha(cs_.r)) * (1.0 - 0.6 * cloudAlpha(cs2.r));
    float shadow = mix(1.0, G.b, smoothstep(-0.02, 0.04, mu));
    float ndl = max(dot(n, uPSunDir), 0.0) * smoothstep(-0.03, 0.05, mu);
    vec3 sun = uPSunCol * T * shadow * cs;
    vec3 sky = vec3(0.03, 0.065, 0.14) * smoothstep(-0.12, 0.25, mu) + vec3(0.0015, 0.0022, 0.0045);
    col = alb * (sun * ndl / PI + sky * (0.6 + 0.4 * dot(n, litN(d))));
    float dusk = smoothstep(-0.03, 0.03, mu) * (1.0 - smoothstep(0.1, 0.45, mu));
    col += alb * uPSunCol * mix(vec3(0.05, 0.016, 0.022), vec3(0.085, 0.038, 0.014), smoothstep(0.02, 0.2, mu)) * dusk * shadow * cs / (1.0 + 2.5 * max(dot(alb, vec3(0.3, 0.6, 0.1)) - 0.18, 0.0));
    float twi = smoothstep(-0.2, -0.02, mu) * (1.0 - smoothstep(0.1, 0.3, mu));
    col += alb * vec3(0.02, 0.012, 0.028) * twi;
    if (water > 0.01){
      vec3 e1 = normalize(cross(d, vec3(0.3, 0.0, 1.0))), e2 = cross(d, e1);
      vec3 wq = vec3(noiseT(d * 11.0).b, noiseT(d * 11.0 + 0.37).b, noiseT(d * 11.0 + 0.71).b) - 0.5;
      float wind = noiseT(d * 6.3 + wq * 0.5).b;
      float patch_ = noiseT(d * 19.0 + wq * 0.6).b;
      float s1f = saturate(1.8 - footprint / 2.6), s2f = saturate(1.8 - footprint / 1.4);
      float mid = mix(0.5, noiseT(d * 47.0 + wq * 0.7).b, s1f);
      float fine = mix(0.5, noiseT(d * 119.0 + wq * 0.8).g, s2f);
      float calm = smoothstep(0.52, 0.7, patch_ + (mid - 0.5) * 0.35);
      float rough = clamp(0.43 + 0.22 * (wind - 0.5) - 0.1 * calm + 0.06 * (mid - 0.5), 0.3, 0.55);
      vec3 wn = normalize(d + (e1 * (fine - 0.5) + e2 * (mid - 0.5)) * 0.03 * fade);
      vec3 v = -rd, h = normalize(v + GLINT);
      float NoH = saturate(dot(wn, h)), NoV = max(dot(wn, v), 0.05), NoL = max(dot(wn, GLINT), 0.0);
      float a2 = rough * rough * rough * rough; float dd = NoH * NoH * (a2 - 1.0) + 1.0;
      float D = a2 / (PI * dd * dd);
      float F = 0.02 + 0.98 * pow(1.0 - saturate(dot(v, h)), 5.0);
      float G1 = NoL / (NoL * (1.0 - rough * 0.5) + rough * 0.5);
      vec3 spec = uPSunCol * T * cs * D * F * G1 / (4.0 * NoV + 0.05) * smoothstep(-0.02, 0.05, mu) * 0.028 * vec3(1.0, 0.8, 0.52);
      spec *= (0.86 + 0.32 * calm) * (0.8 + 0.4 * smoothstep(0.3, 0.7, mid)) * (0.93 + 0.14 * fine);
      spec = spec / (1.0 + spec / 0.4) * 0.8;
      float rc = clamp(0.22 + 0.3 * (wind - 0.5) - 0.07 * calm + 0.1 * (mid - 0.5) + 0.05 * (fine - 0.5), 0.13, 0.36);
      float c2 = rc * rc * rc * rc, dc = NoH * NoH * (c2 - 1.0) + 1.0;
      float Gc = NoL / (NoL * (1.0 - rc * 0.5) + rc * 0.5);
      float slick = 1.0 - 0.55 * smoothstep(0.56, 0.74, noiseT(d * 33.0 + wq * 0.8).b) * s1f;
      vec3 core = uPSunCol * T * cs * (c2 / (PI * dc * dc)) * F * Gc / (4.0 * NoV + 0.05) * smoothstep(-0.02, 0.05, mu) * 0.036 * vec3(1.0, 0.84, 0.62) * slick * (0.3 + 1.3 * smoothstep(0.36, 0.64, fine)) * mix(1.0, 0.45 + 1.1 * smoothstep(0.34, 0.62, mid), s1f);
      spec += core / (1.0 + core / 1.0);
      float rh = clamp(rc * 0.56, 0.07, 0.19), h2 = rh * rh * rh * rh, dh = NoH * NoH * (h2 - 1.0) + 1.0;
      float swirl = smoothstep(0.36, 0.66, noiseT(d * 71.0 + wq * 0.8).b);
      vec3 hot = uPSunCol * T * cs * (h2 / (PI * dh * dh)) * F / (4.0 * NoV + 0.05) * NoL * smoothstep(-0.02, 0.05, mu) * 0.022 * vec3(1.0, 0.84, 0.62) * slick * mix(1.0, 0.4 + 1.15 * swirl, s1f) * mix(1.0, 0.55 + 0.9 * smoothstep(0.36, 0.64, fine), s2f);
      spec += hot / (1.0 + hot / 2.2);
      float Fv = 0.02 + 0.98 * pow(1.0 - saturate(dot(wn, v)), 5.0);
      vec3 refl = vec3(0.028, 0.084, 0.25) * smoothstep(-0.1, 0.3, mu) * Fv * (0.7 + 0.6 * smoothstep(0.35, 0.65, wind)) * mix(1.0, cs, 0.6);
      col *= (1.0 - 0.12 * calm * water) * mix(vec3(1.0), vec3(0.9, 1.08, 1.02), smoothstep(0.55, 0.75, noiseT(d * 31.0 + wq * 0.7).b) * water);
      col += (spec + refl) * water;
      vec3 Fv_ = uFlashP - p; float f2 = dot(Fv_, Fv_) + 400.0;
      vec3 Lf = Fv_ / sqrt(f2), hf = normalize(v + Lf);
      float Nh = saturate(dot(wn, hf)), df = Nh * Nh * (a2 - 1.0) + 1.0;
      col += uFlashCol / f2 * min(a2 / (PI * df * df), 40.0) * (0.02 + 0.98 * pow(1.0 - saturate(dot(v, hf)), 5.0)) * step(0.0, dot(d, Lf)) * water * 0.5;
    }
    float night = smoothstep(0.09, -0.03, mu);
    if (night > 0.0){
      float tw = 0.9 + 0.1 * sin(uLoop * TAU * 7.0 + hash13(floor(d * 2400.0)) * 40.0);
      col += night * (alb * vec3(0.085, 0.115, 0.2) + vec3(0.0042, 0.0085, 0.018));
      float lampsOn = smoothstep(-0.015, -0.1, mu);
      col += (cityLights(abq, abx, aby, cityDens) * 0.95 * tw + vec3(1.0, 0.55, 0.2) * pow(saturate(cityDens), 1.7) * 0.085) * lampsOn;
    }
    col += lineLight(p, d) * (alb * 2.0 + 0.04);
  } else {
    col = deepSky(rd);
  }
  float veiled = 0.0;

  if (hc.x > 0.0){
    vec4 C = cloudsAt(dc, cx, cy);
    float lump = mix(0.35, 1.25, smoothstep(0.36, 0.64, noiseT(dc * 27.0 + 0.31).b));
    float near = heap(dc, cfoot) * smoothstep(0.02, 0.2, C.r) * lump;
    float dens = saturate(C.r + near * mix(0.7, 0.5, smoothstep(0.35, 0.9, C.r)));
    float soft_ = saturate(cfoot / 1.6);
    float a = 1.0 - exp(-5.2 * pow(saturate((dens - 0.05) / 0.95), 1.7));
    a *= smoothstep(0.0, 0.05, abs(dot(rd, dc)));
    float cir = C.b * 0.8;
    if (a + cir > 0.001){
      float mu = sunMu(dc);
      vec3 eph, eth; tangentsAt(dc, eph, eth);
      vec3 toSun = eph * dot(uPSunDir, eph) + eth * dot(uPSunDir, eth);
      float low_ = clamp(0.34 / max(mu, 0.12), 1.0, 2.5);
      vec3 s1 = normalize(dc + toSun * max(0.0003, cfoot * 0.0011) * low_), s2 = normalize(dc + toSun * 0.0022 * low_);
      vec4 C1 = cloudsAt(s1, cx, cy), C2 = cloudsAt(s2, cx * 2.0, cy * 2.0);
      float H = cloudTop(C, near * 1.1), H1 = cloudTop(C1, heap(s1, cfoot) * smoothstep(0.02, 0.2, C1.r) * lump * 1.1), H2 = cloudTop(C2, 0.0);
      float face = clamp((H - H1) * mix(6.5, 12.0, soft_), -0.82, 0.9);
      float cast_ = exp(-max(H2 - H - 0.04, 0.0) * 6.0 - max(H1 - H - 0.03, 0.0) * 3.6);
      vec3 T = sunT(pc);
      float wrap = saturate((mu + 0.09) / 0.66);
      float silver = pow(saturate(dot(rd, uPSunDir)), 6.0);
      float body = (0.5 + 0.42 * smoothstep(0.3, 0.7, C.g) + 0.18 * C.a) * mix(0.55, 1.08, smoothstep(0.12, 0.75, dens)) * (1.0 + 1.1 * clamp(near, -0.45, 0.2));
      vec3 cl = uPSunCol * T * (wrap * body * (1.0 + face) * cast_ + silver * 0.4 * (1.0 - a)) * 0.15;
      cl /= 1.0 + 0.55 * max(dot(cl, vec3(0.3, 0.6, 0.1)) - 0.3, 0.0);
      cl += vec3(0.03, 0.055, 0.12) * smoothstep(-0.15, 0.3, mu) * (0.8 + 0.3 * smoothstep(0.3, 0.7, C.g)) + vec3(0.0022, 0.0032, 0.0065);
      float dusk = smoothstep(-0.03, 0.03, mu) * (1.0 - smoothstep(0.1, 0.45, mu));
      cl += uPSunCol * mix(vec3(0.032, 0.01, 0.015), vec3(0.052, 0.023, 0.008), smoothstep(0.02, 0.2, mu)) * dusk * (0.3 + 0.75 * C.g) * cast_ * (1.0 + 0.85 * face);
      float night = smoothstep(0.09, -0.03, mu);
      if (night > 0.0){
        vec3 toMoon = eph * -0.6 + eth * 0.8;
        vec4 Cm = cloudsAt(normalize(dc + toMoon * 0.0009), cx, cy);
        float mface = clamp((H - near * 1.1 - cloudTop(Cm, 0.0)) * 2.6 + near * 1.5, -0.5, 0.8);
        cl += vec3(0.011, 0.017, 0.033) * (0.75 + 0.4 * C.g) * (1.0 + 0.55 * mface) * night;
        cl += stormLight(dc, C.r) * night;
        vec4 G = textureGrad(uGeo, cuv, cx * 8.0, cy * 8.0);
        cl += vec3(1.0, 0.55, 0.22) * G.a * wedgeW(cuv) * night * 0.1;
      }
      cl += lineLight(pc, dc) * 0.9;
      vec3 cirCol = uPSunCol * T * wrap * 0.13 + vec3(0.03, 0.055, 0.12) * smoothstep(-0.15, 0.3, mu) + uPSunCol * vec3(0.026, 0.008, 0.013) * dusk + vec3(0.012, 0.018, 0.033) * night;
      col = mix(col, cl, a);
      col = mix(col, cirCol, cir * (1.0 - a * 0.6));
      veiled = 1.0 - (1.0 - a) * (1.0 - cir);
      if (!ground && a > 0.5) dist = hc.x;
    }
  }

  for (int i = 0; i < 2; i++){
    float hh = i == 0 ? 3.7 : 4.7;
    vec2 ht = isphere(ro, rd, uPR + hh);
    if (ht.x <= 0.0 || (ground && ht.x > hs.x)) continue;
    vec3 pt = ro + rd * ht.x, dt_ = normalize(pt - uPC);
    vec4 Ct = cloudsAt(dt_, cx, cy);
    float cov = smoothstep(i == 0 ? 0.5 : 0.68, i == 0 ? 0.75 : 0.95, Ct.a + nearBillow(dt_, 0.0) * 0.8) * smoothstep(0.03, 0.14, abs(dot(rd, dt_)));
    if (cov <= 0.001) continue;
    float mu = sunMu(dt_);
    vec3 eph, eth; tangentsAt(dt_, eph, eth);
    vec3 toSun = eph * dot(uPSunDir, eph) + eth * dot(uPSunDir, eth);
    vec4 C1 = cloudsAt(normalize(dt_ + toSun * 0.0009), cx, cy);
    float face = clamp((Ct.a - C1.a) * 2.4 + (Ct.g - C1.g) * 1.4, -0.55, 0.7);
    vec3 cl = uPSunCol * sunT(pt) * saturate((mu + 0.12) / 0.6) * (0.55 + 0.45 * Ct.g) * (1.0 + face) * (i == 0 ? 0.12 : 0.145);
    cl /= 1.0 + 0.55 * max(dot(cl, vec3(0.3, 0.6, 0.1)) - 0.3, 0.0);
    cl += vec3(0.03, 0.055, 0.12) * smoothstep(-0.15, 0.3, mu) + vec3(0.002, 0.003, 0.006) + vec3(0.019, 0.029, 0.054) * (0.4 + Ct.g) * smoothstep(0.09, -0.03, mu);
    cl += lineLight(pt, dt_) * 0.9;
    col = mix(col, cl, cov);
    veiled = 1.0 - (1.0 - veiled) * (1.0 - cov);
    if (!ground && cov > 0.5) dist = ht.x;
  }

  if (ground && uRiftCol.b > 0.001){
    vec3 rdir = normalize(normalize(uRiftP - ro) + vec3(0.0, -0.12, 0.0));
    vec3 side = normalize(cross(rdir, vec3(0.0, 1.0, 0.0))), dr = rd - rdir;
    float pool = exp(-sq(dot(dr, side) / 0.21) - sq(dr.y / 0.12));
    col += uRiftCol * pool * (0.005 + 0.3 * saturate(dot(col, vec3(0.3, 0.6, 0.1))));
  }

  if (ha.y > 0.0){
    float t0 = max(ha.x, 0.0), t1 = ground ? hs.x : ha.y;
    vec3 trans;
    vec3 air = scatter(ro, rd, t0, t1, trans);
    float glow_ = dot(air, vec3(0.25, 0.6, 0.15));
    if (!ground) col *= exp(-12.0 * glow_);
    col = col * trans + air + eventAir(rd, trans);
    if (!ground) col += skyStars(rd) * pow(trans, vec3(4.0)) * (1.0 - smoothstep(0.003, 0.03, glow_)) * (1.0 - veiled);
  } else if (!ground) col += skyStars(rd) * (1.0 - veiled);
  if (!ground){
    vec3 cp = ro + rd * max(-dot(ro - uPC, rd), 0.0) - uPC;
    float alt = length(cp) - uPR;
    if (alt < 26.0){
      float mu = sunMu(normalize(cp));
      float dusk = smoothstep(-0.12, 0.02, mu) * (1.0 - smoothstep(0.08, 0.35, mu));
      col += (exp(-sq((alt - 1.7) / 1.0)) * vec3(0.11, 0.042, 0.008) + exp(-sq((alt - 4.8) / 1.4)) * vec3(0.028, 0.007, 0.012)) * dusk;
      col += exp(-sq((alt - 10.0) / 1.6)) * vec3(0.0025, 0.0092, 0.0074) * (1.0 - smoothstep(-0.15, 0.12, mu));
    }
  }
  col += aurora(ro, rd, ground ? hs.x : 1e9);
  return col;
}
`;

  const BRAID_N = 512, BRAID_SPAN = 252.5;
  const WAKE_FS = `
#include <common>
#include <strata>
#include <noisetex>
#include <camera>
uniform sampler2D uSceneDepth;
uniform sampler2D uBraid;
uniform vec3 uA, uF, uE1, uE2;
uniform float uLen, uHead, uAge, uFade, uJit;
uniform int uSteps;
out vec4 o;
float sceneDist(vec2 uv){
  float z = textureLod(uSceneDepth, uv, 0.0).r;
  if (z >= 0.999999) return 1e9;
  return length(worldFromNdc(vec3(uv, z) * 2.0 - 1.0) - uCamPos);
}
vec3 ageColor(float a){
  vec3 c = mix(vec3(0.86, 0.93, 1.0), vec3(0.22, 0.5, 1.0), smoothstep(0.02, 0.32, a));
  c = mix(c, vec3(0.42, 0.22, 0.95), smoothstep(0.42, 0.95, a));
  return mix(c, vec3(0.17, 0.08, 0.44), smoothstep(1.1, 2.0, a));
}
vec4 braid(float row, float u){ return textureLod(uBraid, vec2((u * ${BRAID_N - 1}.0 + 0.5) / ${BRAID_N}.0, (row + 0.5) / 10.0), 0.0); }
vec3 wake(vec3 p, float soft){
  vec3 q = p - uA;
  float s = dot(q, uF);
  if (s < -2.5 || s > uHead) return vec3(0.0);
  vec2 xy = vec2(dot(q, uE1), dot(q, uE2));
  float u = sqrt((s + 2.5) / ${BRAID_SPAN.toFixed(1)});
  vec4 ax = braid(9.0, u);
  if (ax.w <= 0.002) return vec3(0.0);
  vec2 rel = xy - ax.xy;
  float R = ax.z, rho = length(rel) / R;
  if (rho > 2.5) return vec3(0.0);
  float age = max(uAge - s / uLen * 0.3, 0.0);
  vec2 bend = textureLod(uNoise, vec3(s * 0.057 - uAge * 0.03, rel * 0.37 + 0.21), 0.0).rg - 0.5;
  vec4 n = textureLod(uNoise, vec3(s * 0.093 - uAge * 0.33 + bend.x * 0.3, rel * 0.83 + bend * 1.5), 0.0);
  vec4 m = textureLod(uNoise, vec3(s * 0.14 - uAge * 0.6 + bend.y * 0.45, rel * 1.9 + bend * 2.2 + vec2(uAge * 0.07, -uAge * 0.12)), 0.0);
  float billow = mix(smoothstep(0.34, 0.66, m.b * 0.72 + m.g * 0.28), 0.5, smoothstep(9.0, 34.0, s));
  float fil = pow(saturate(1.0 - abs(n.b * 2.0 - 1.0) * 3.0), 3.0);
  vec2 fray = (m.ga - 0.45) * R * 0.34 + bend * R * 0.3;
  float young = exp(-age * 1.6);
  float hot = 0.0;
  vec3 gas = vec3(0.0);
  for (int k = 0; k < 9; k++){
    vec4 f = braid(float(k), u);
    if (f.w <= 0.003) continue;
    float z = f.z * (1.35 + 0.55 * m.a);
    float eff = sqrt(z * z + soft * soft);
    float d = length(xy + fray - f.xy) / eff;
    if (d > 4.5) continue;
    float g = exp(-d * d) * (f.z / eff);
    float halo = exp(-d * 0.95) * mix(0.2, 0.04, smoothstep(0.25, 0.9, age)) * (f.z / eff);
    float dk = f.w * (g * (0.08 + 0.45 * n.g * n.g + 1.8 * fil) + halo * 0.8) * (0.55 + 0.7 * billow);
    gas += dk * (k < 3 ? vec3(1.18, 0.98, 1.0) : k < 6 ? vec3(0.66, 1.18, 1.12) : vec3(1.05, 0.82, 1.0));
    hot += f.w * g * g * (k % 3 == 0 ? 1.0 : 0.35);
  }
  float body = 0.05 + mix(0.22, 0.46, smoothstep(0.6, 2.0, age)) * n.r * n.r * n.a * 1.6;
  body *= mix(1.0, 0.12, smoothstep(10.0, 55.0, s) * smoothstep(0.45, 1.6, age));
  float sheath = exp(-rho * rho * 1.15) * body * (0.1 + 1.75 * billow * billow) + fil * fil * exp(-rho * rho * 0.7) * n.a * 0.1;
  vec3 tint = ageColor(age * 0.8 + rho * 0.2);
  tint = mix(tint, vec3(0.42, 0.2, 0.95), smoothstep(0.45, 0.62, m.g) * 0.4 * smoothstep(0.3, 1.1, age + rho * 0.2));
  sheath *= mix(1.0, 0.1, smoothstep(0.3, 0.95, age)) * mix(0.3, 1.0, smoothstep(0.08, 0.4, age)) * 0.45;
  vec3 col = ageColor(age * 0.8 + rho * 0.15) * gas + tint * sheath + vec3(0.72, 0.86, 1.0) * hot * young * 0.2;
  return col * (1.0 - 0.55 * smoothstep(0.5, 1.05, age)) * ax.w * 3.0 / (R * 1.4 + 0.45);
}
void main(){
  vec2 frag = gl_FragCoord.xy;
  vec3 rd = rayDir(frag), ro = uCamPos;
  vec3 w0 = (ro - uA) - uF * dot(ro - uA, uF);
  vec3 vv = rd - uF * dot(rd, uF);
  float Rm = 2.6 + 1.6 * uAge;
  float a = dot(vv, vv), b = 2.0 * dot(w0, vv), c = dot(w0, w0) - Rm * Rm;
  float disc = b * b - 4.0 * a * c;
  if (disc <= 0.0 || a < 1e-7){ o = vec4(0.0); return; }
  float t0 = max((-b - sqrt(disc)) / (2.0 * a), 0.5), t1 = (-b + sqrt(disc)) / (2.0 * a);
  float s0 = dot(ro - uA, uF), ds = dot(rd, uF);
  if (abs(ds) > 1e-5){
    float ta = (-2.5 - s0) / ds, tb = (uHead - s0) / ds;
    t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb));
  }
  t1 = min(t1, sceneDist(frag / uViewport));
  if (t1 <= t0){ o = vec4(0.0); return; }
  float ratio = log(t1 / t0), across = sqrt(a);
  float j = fxStratum(frag, uJit);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < uSteps; i++){
    float t = t0 * exp(ratio * (float(i) + j) / float(uSteps));
    float dt = t * ratio / float(uSteps);
    acc += wake(ro + rd * t, dt * across * 0.3) * dt;
  }
  o = vec4(acc * uFade, 1.0);
}`;

  const COPY_ADD = `
uniform sampler2D uSrc;
uniform vec2 uViewport;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec2 t = 1.15 / vec2(textureSize(uSrc, 0));
  vec3 c = textureLod(uSrc, uv, 0.0).rgb * 4.0;
  c += (textureLod(uSrc, uv + vec2(t.x, 0.0), 0.0).rgb + textureLod(uSrc, uv - vec2(t.x, 0.0), 0.0).rgb + textureLod(uSrc, uv + vec2(0.0, t.y), 0.0).rgb + textureLod(uSrc, uv - vec2(0.0, t.y), 0.0).rgb) * 2.0;
  c += textureLod(uSrc, uv + t, 0.0).rgb + textureLod(uSrc, uv - t, 0.0).rgb + textureLod(uSrc, uv + vec2(t.x, -t.y), 0.0).rgb + textureLod(uSrc, uv + vec2(-t.x, t.y), 0.0).rgb;
  o = vec4(c / 16.0, 0.0);
}`;

  const PLUME_FS = `
#include <common>
#include <strata>
#include <noise>
#include <sdf>
#include <scenedepth>
uniform vec4 uPa[16];
uniform vec4 uPb[16];
uniform vec4 uPc[16];
uniform vec4 uPd[16];
uniform int uN;
uniform float uLoopT, uJit;
out vec4 o;
void main(){
  vec3 rd = rayDir(gl_FragCoord.xy), ro = uCamPos;
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  vec3 col = vec3(0.0);
  float j = fxStratum(gl_FragCoord.xy, uJit);
  for (int i = 0; i < uN; i++){
    vec3 A = uPa[i].xyz; float L = uPa[i].w; vec3 F = uPb[i].xyz; float R = uPb[i].w;
    float spread = uPd[i].x; int kind = int(uPd[i].w + 0.5);
    if (L <= 0.001) continue;
    float rmax = kind == 1 ? R * 3.6 : kind == 0 ? (R * 1.6 + L * spread * (1.0 + L * 0.05 / R)) * 2.1 : (R + L * spread) * 1.7;
    vec3 rs = raySegment(ro, rd, A - F * R, A + F * L);
    if (rs.x > rmax) continue;
    float across = max(length(cross(rd, F)), 0.12);
    float half_ = min(L + rmax, rmax / across * 1.2);
    float t0 = max(rs.y - half_, 0.0), t1 = min(rs.y + half_, sd);
    if (t1 <= t0) continue;
    const int N = 32;
    float tc = clamp(rs.y, t0, t1);
    float xc = clamp(dot(ro + rd * tc - A, F), 0.0, L);
    float wc_ = max((R * (0.7 + 0.4 * saturate(xc / (3.0 * R))) + xc * spread * (1.0 + xc * 0.05 / R)) / across, 0.04);
    float v0 = asinh((t0 - tc) / wc_), dv = (asinh((t1 - tc) / wc_) - v0) / float(N);
    float turbK = uPc[i].w;
    vec3 e1 = normalize(cross(F, abs(F.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), e2 = cross(F, e1);
    float gain = maxc(uPc[i].rgb);
    vec3 tint = uPc[i].rgb / max(gain, 1e-4);
    float seed = float(i) * 7.31;
    vec3 acc = vec3(0.0);
    for (int k = 0; k < N; k++){
      float v = v0 + (float(k) + j) * dv, ds = wc_ * cosh(v) * dv;
      vec3 p = ro + rd * (tc + wc_ * sinh(v));
      vec3 q = p - A; float x = dot(q, F);
      if (x < 0.0 || x > L) continue;
      float u = x / L; vec3 perp = q - F * x; float r = length(perp);
      if (kind == 1){
        float rr = R * (0.36 + 2.2 * u * sqrt(u));
        if (r < rr * 2.0){
          float ang = atan(dot(perp, e2), dot(perp, e1)) + 4.6 * sq(1.0 - u) + seed
                    + 2.4 * (vnoise(perp * (1.7 / rr) + vec3(seed, 0.0, u * 3.2 + uLoopT * 2.6)) - 0.5);
          vec2 cs = vec2(cos(ang), sin(ang)) * (1.0 + 0.45 * r / rr);
          float z = u * 2.6 + uLoopT * 2.4;
          float n = vnoise(vec3(cs * 3.6, z)), n2 = vnoise(vec3(cs * 8.5 + 7.0, z * 1.9 + uLoopT * 1.3));
          float fil = sq(saturate(1.0 - abs(n * 0.55 + n2 * 0.45 - 0.5) * 5.0));
          float gas = smoothstep(0.34, 0.76, n * 0.55 + n2 * 0.45);
          float shell = exp(-sq((r - rr * 0.62) / (rr * 0.55)));
          float near = exp(-u * 4.2);
          vec3 c = mix(vec3(0.34, 0.2, 1.0), uPc[i].rgb / max(gain, 1e-4), smoothstep(0.85, 0.3, u));
          c = mix(c, vec3(0.62, 0.95, 1.3), near * near);
          float clump = smoothstep(0.58, 0.8, vnoise(vec3(cs * 1.4 + 3.0, u * 5.5 + uLoopT * 6.0)));
          acc += c * gain * shell * (fil * 1.5 + gas * 0.35 + clump * 0.6) * (0.1 + 1.9 * near) * (1.0 - smoothstep(0.22 + 0.4 * n, 0.5 + 0.45 * n, u))
                 * smoothstep(0.0, 0.04, u) * turbK * ds / (rr * 1.35);
        }
        float bead = exp(-(dot(q, q) - 0.6 * x * x) / (R * R * 0.14));
        acc += vec3(0.8, 1.25, 1.9) * gain * bead * ds / (R * 0.55);
        continue;
      }
      if (kind == 2){
        float rr = R + x * spread;
        if (r > rr * 1.7) continue;
        float thin = sq(R / rr);
        vec3 flowQ = perp * (4.2 / rr) + F * (log(rr / R) * 1.5 - uLoopT * 19.0);
        float n = vnoise(flowQ), n2 = vnoise(flowQ * 2.7 + F * (-uLoopT * 26.0) + 5.0);
        float torn = smoothstep(0.28, 0.78, n * 0.62 + n2 * 0.38);
        float shred = mix(1.0, torn * 2.1, saturate(turbK * smoothstep(0.02, 0.35, u)));
        float body = exp(-sq(r / rr) * 5.0) * 1.15 + exp(-sq(r / rr) * 1.4) * 0.05;
        float fall = smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.45, 1.0, u));
        float soft = 0.05 + 0.12 * x;
        float gate = smoothstep(uPd[i].z - soft, uPd[i].z + soft, x) * (1.0 - smoothstep(uPd[i].y - soft, uPd[i].y + soft, x));
        acc += uPc[i].rgb * body * shred * fall * gate * thin * ds / (R * 1.6);
        continue;
      }
      float s = x / R;
      float rr = R * (0.6 + 0.5 * (1.0 - exp(-s / 3.0))) + x * spread * (1.0 + x * 0.05 / R);
      float axial = log(1.0 + x * spread / R * 1.6) / max(spread, 0.02) * 0.95;
      vec2 pl = vec2(dot(perp, e1), dot(perp, e2));
      float rl = length(pl);
      if (rl > rr * 2.4) continue;
      vec3 fq = vec3(pl / rr * 1.5 + seed, axial * 0.55 - uLoopT * 10.0);
      float n = vnoise(fq), n2 = vnoise(fq * 2.3 + vec3((n - 0.5) * 1.7, (n - 0.5) * 1.1, -uLoopT * 11.0));
      float turb = smoothstep(0.3, 0.7, n * 0.6 + n2 * 0.4);
      float fray = smoothstep(0.8, 4.0, s);
      float rn = rl / (rr * max(1.0 + (turb - 0.5) * 0.75 * fray, 0.3));
      float thread = vnoise(vec3(pl / max(rl, rr * 0.25) * 3.4 + seed * 1.7, axial * 0.16 - uLoopT * 23.0));
      float rope = vnoise(vec3(pl / max(rl, rr * 0.18) * 7.5 + seed * 3.1, axial * 0.3 - uLoopT * 31.0));
      float ropes = (0.16 + 2.7 * thread * thread) * (0.4 + 2.1 * rope * rope);
      float body = (exp(-rn * rn * 2.3) + 0.03 * exp(-rn * rn * 0.6)) * mix(1.0, ropes, smoothstep(0.4, 2.5, s));
      float fade = smoothstep(0.0, 0.5, s) * exp(-x / (L * 0.34)) * (1.0 - smoothstep(0.3 + 0.45 * (turb - 0.5), 1.0, u));
      float wisp = mix(1.0, 0.3 + 1.7 * turb * turb, smoothstep(0.02, 0.3, u));
      float flick = 1.0 + 0.05 * (sin(uLoopT * 103.0 - axial * 2.6 + seed) + sin(uLoopT * 71.0 - axial * 1.3 + seed * 2.3));
      vec3 hue = mix(vec3(0.5, 0.86, 1.05), vec3(0.08, 0.36, 1.1), smoothstep(1.0, 6.0, s));
      hue = mix(hue, vec3(0.045, 0.1, 0.4), smoothstep(0.2, 0.65, u + (turb - 0.5) * 0.45));
      hue *= mix(vec3(1.0), tint * 1.25, 0.3);
      float hard = max(gain - 0.6, 0.0);
      vec3 add = hue * body * wisp * fade * flick * sq(R * 1.1 / max(rr, R * (0.6 + 0.32 * min(hard, 1.0)))) * (1.25 - 0.12 * min(hard, 1.5));
      float wc = R * 0.3 + x * 0.022;
      float core = exp(-sq(rl / wc) * 1.6) * exp(-s / 4.2) * flick * smoothstep(0.0, 0.25, s) * (0.6 + 0.8 * thread);
      add += mix(vec3(0.4, 0.76, 1.25), vec3(0.92, 1.08, 1.3), exp(-s / 1.8)) * core * 1.6 / (1.0 + 0.35 * hard);
      add += vec3(0.62, 0.98, 1.4) * exp(-(rl * rl + sq(x - R * 0.6)) / (R * R * 0.5)) * 0.35 / (1.0 + 0.9 * hard);
      acc += add * gain * ds / (R * 1.4);
    }
    col += acc * mix(0.4, 1.0, smoothstep(0.12, 0.85, across));
  }
  o = vec4(col, 0.0);
}`;

  const FLARE_FS = `
#include <common>
#include <noise>
uniform vec2 uViewport, uPos, uAxis;
uniform float uCore, uStreak, uTail, uPunch;
uniform float uAfter, uClock;
uniform float uFocus;
uniform vec3 uMouth;
out vec4 o;
void main(){
  float k = uViewport.y / 720.0;
  vec2 p = (gl_FragCoord.xy - uPos) / k;
  float a = dot(p, uAxis), b = dot(p, vec2(-uAxis.y, uAxis.x));
  vec3 col = vec3(0.0);
  vec2 cs = mix(vec2(7.0, 2.6), vec2(18.0, 6.0), uPunch);
  col += vec3(1.0, 0.98, 1.0) * 16.0 * uCore * exp(-(sq(a / cs.x) + sq(b / cs.y)));
  col += vec3(0.45, 0.7, 1.0) * (0.55 + 0.5 * uPunch) * uCore * exp(-(sq(a / 46.0) + sq(b / 11.0)));
  float bx = abs(p.x), br = smoothstep(0.2, 0.75, vnoise(vec3(p.x * 0.055, 1.7, 0.3))) * (0.55 + 0.9 * vnoise(vec3(p.x * 0.17, 4.1, 0.9)));
  float bt = 1.0 - 0.7 * saturate(bx / 120.0);
  col += vec3(0.42, 0.64, 1.0) * uPunch * (0.25 + 0.75 * br) * (1.5 * exp(-sq(p.y / (1.15 * bt))) * exp(-bx / 48.0) + 0.2 * exp(-sq(p.y / (6.0 * bt))) * exp(-bx / 36.0)) * (1.0 - smoothstep(90.0, 150.0, bx));
  float r = length(p);
  col += vec3(0.6, 0.75, 1.0) * uPunch * 1.2 * (0.75 / (1.0 + sq(r / 24.0)) + 0.035 / (1.0 + sq(r / 230.0)));
  vec2 toC = (0.5 * uViewport - uPos) / k;
  for (int i = 0; i < 4; i++){
    float m = i == 0 ? 0.55 : i == 1 ? 1.32 : i == 2 ? 1.74 : 2.15;
    float size = i == 0 ? 11.0 : i == 1 ? 34.0 : i == 2 ? 16.0 : 52.0;
    vec2 g = abs(p - toC * m);
    float hex = max(g.x * 0.866 + g.y * 0.5, g.y) - size;
    vec3 tint = i == 0 ? vec3(0.5, 0.7, 1.0) : i == 1 ? vec3(0.45, 0.35, 1.0) : i == 2 ? vec3(0.35, 0.9, 0.8) : vec3(0.3, 0.45, 1.0);
    col += tint * uPunch * (i == 3 ? 0.012 : 0.022) * (1.0 - smoothstep(-0.45 * size, 0.15 * size, hex)) * (0.65 + 0.7 * smoothstep(-size, 0.0, hex)) * (0.8 + 0.4 * dot(p - toC * m, vec2(0.7, -0.7)) / size);
  }
  vec2 q = rot2(-0.62) * p;
  col += vec3(0.5, 0.45, 1.0) * uPunch * 0.45 * exp(-sq(q.y / 1.0)) * exp(-abs(q.x) / 40.0);
  float x = abs(p.x);
  float unev = 0.1 + 1.8 * smoothstep(0.15, 0.85, vnoise(vec3(p.x * 0.09, 3.7, 1.3)));
  float thick = mix(2.2, 0.45, saturate(x / 60.0));
  col += vec3(0.32, 0.55, 1.0) * uStreak * unev * (1.8 * exp(-sq(p.y / thick)) * exp(-x / 24.0) + 0.22 * exp(-sq(p.y / 4.5)) * exp(-x / 38.0)) * (1.0 - smoothstep(50.0, 100.0, x));
  float back = max(-a, 0.0), fwd = max(a, 0.0);
  col += vec3(0.6, 0.78, 1.0) * uTail * (1.1 * exp(-sq(b / mix(3.2, 1.4, saturate(back / 200.0)))) + 0.3 * exp(-sq(b / 10.0))) * exp(-back / 130.0) * exp(-fwd / 10.0);
  if (uAfter > 0.001 && abs(a) < 110.0 && abs(b) < 45.0){
    for (int i = 0; i < 3; i++){
      float fi = float(i);
      float off = (fi - 1.0) * 5.0 + (vnoise(vec3(a * 0.03 + fi * 7.0, uClock * 0.35, fi)) - 0.5) * 7.0 + (vnoise(vec3(a * 0.09 + fi * 3.0, uClock * 0.6, 4.0)) - 0.5) * 3.0;
      float wd = 2.2 + 4.0 * vnoise(vec3(a * 0.06, fi, 2.0));
      float env = exp(-sq((a + 16.0 - fi * 12.0) / (30.0 + fi * 7.0))) * smoothstep(0.34, 0.66, vnoise(vec3(a * 0.075 - uClock * 0.5, fi * 5.0, 1.0)));
      col += mix(vec3(0.2, 0.38, 1.3), vec3(0.62, 0.3, 1.2), fi * 0.5) * exp(-sq((b - off) / wd)) * env * uAfter * 0.17;
    }
    col += vec3(0.16, 0.26, 1.0) * uAfter * 0.07 * exp(-(sq((a + 10.0) / 42.0) + sq(b / 14.0))) * (1.0 - smoothstep(70.0, 108.0, abs(a)));
  }
  if (uFocus > 0.001){
    float rf = length(p * vec2(0.7, 1.5));
    float mot = 0.55 + 0.9 * vnoise(vec3(p * 0.028, uClock * 2.0));
    col += uFocus * (vec3(0.22, 0.42, 1.15) * mot * 0.3 / (1.0 + sq(rf / 30.0)) * (1.0 - smoothstep(70.0, 130.0, rf))
                     + vec3(0.6, 0.8, 1.2) * 0.06 * mot * exp(-sq((p.y + (mot - 1.0) * 3.0) / 2.6)) * exp(-abs(p.x) / 30.0));
  }
  if (uMouth.z > 0.001){
    vec2 mp = (gl_FragCoord.xy - uMouth.xy) / k;
    float mr = length(mp * vec2(1.0, 1.5));
    float mot = 0.4 + 1.2 * vnoise(vec3(mp * 0.035, uClock * 3.0));
    col += uMouth.z * vec3(0.28, 0.46, 1.2) * 0.22 * mot / (1.0 + sq(mr / 40.0)) * (1.0 - smoothstep(90.0, 160.0, mr));
  }
  o = vec4(col, 0.0);
}`;

  const TEAR_GLSL = `
uniform vec3 uE, uN, uR, uU;
uniform vec4 uTear[${TEAR_N}];
uniform vec2 uSpanW;
uniform float uClock;
vec2 tearWarp(vec2 h){
  vec2 broad = vec2(noiseT(vec3(h * 0.23 + 0.3, 0.17 + uClock * 0.11)).b, noiseT(vec3(h * 0.23 + 0.71, 0.59 - uClock * 0.09)).b);
  vec2 fine = vec2(noiseT(vec3(h * 0.81 + 0.61, 0.55 - uClock * 0.24)).b, noiseT(vec3(h * 0.81 + 0.13, 0.29 + uClock * 0.21)).b);
  return (broad - 0.5) * 1.5 + (fine - 0.5) * 0.32;
}
vec2 splits(float y){
  float g = (y - (uSpanW.x + 1.0)) / max(uSpanW.y - uSpanW.x - 5.4, 1.0);
  float j = noiseT(vec3(y * 0.45 + 0.2, 0.37, 0.91)).b - 0.5;
  float a = saturate(1.0 - abs(g - 0.74 + j * 0.3) / 0.16);
  float b = saturate(1.0 - abs(g - 0.22 - j * 0.3) / 0.19);
  float c = saturate(1.0 - abs(g - 0.04 + j * 0.2) / 0.08);
  return vec2(a * a * 0.75 + c * c * 0.4, b * b * 0.6) * max(1.0 + j * 0.8, 0.2);
}
vec2 torn(float y){
  float a = noiseT(vec3(y * 0.34 + 0.13, 0.27, 0.11)).b, b = noiseT(vec3(y * 0.7 + 0.61, 0.73, 0.42)).b, c = noiseT(vec3(y * 1.0 + 0.3, 0.11, 0.8)).b;
  float d = noiseT(vec3(y * 0.34 + 0.57, 0.91, 0.66)).b, e = noiseT(vec3(y * 0.7 + 0.19, 0.41, 0.23)).b, f = noiseT(vec3(y * 1.0 + 0.7, 0.57, 0.3)).b;
  return vec2(smoothstep(0.38, 0.68, a) * 0.5 + smoothstep(0.42, 0.7, b) * 0.09 + (c - 0.4) * 0.05,
              smoothstep(0.38, 0.68, d) * 0.5 + smoothstep(0.42, 0.7, e) * 0.09 + (f - 0.4) * 0.05);
}
float jag(float y, float seed){
  float i = floor(y);
  return mix(hash12(vec2(i, seed)), hash12(vec2(i + 1.0, seed)), y - i) - 0.5;
}
vec3 tearRaw(float w){
  float x = clamp((w - uSpanW.x) / (uSpanW.y - uSpanW.x), 0.0, 1.0) * ${TEAR_N - 1}.0;
  int i = min(int(x), ${TEAR_N - 2});
  return mix(uTear[i].xyz, uTear[i + 1].xyz, x - float(i));
}
vec3 tearAt(float w){
  float x = clamp((w - uSpanW.x) / (uSpanW.y - uSpanW.x), 0.0, 1.0) * ${TEAR_N - 1}.0;
  int i = min(int(x), ${TEAR_N - 2});
  vec3 T = mix(uTear[i].xyz, uTear[i + 1].xyz, x - float(i));
  vec2 bite = (max(torn(w), 0.0) + splits(w)) * max(saturate((T.y - T.x) * 0.9), 0.45 * smoothstep(0.05, 0.5, T.y - T.x)) * T.z;
  return vec3(T.x - bite.x, T.y + bite.y, T.z);
}`;
  const RIFT_FS = `
#include <common>
#include <strata>
#include <noise>
#include <noisetex>
#include <camera>
#include <scenedepth>
${TEAR_GLSL}
uniform vec4 uRipA[${RIPS.length}], uRipB[${RIPS.length}];
uniform float uOpening;
vec2 ripWarp(vec2 h){
  vec2 d = vec2(0.0);
  for (int i = 0; i < ${RIPS.length}; i++){
    vec2 a = (h - uRipA[i].xy - vec2(0.0, uRipB[i].z * (uClock - 8.6))) * uRipA[i].zw;
    d -= uRipB[i].xy * exp(-dot(a, a));
  }
  return d;
}
uniform vec2 uSpanU;
uniform vec4 uThroat;
uniform float uGlow, uLive, uOpen, uPx, uReach, uJit, uMeet, uShut;
uniform vec3 uAxis;
uniform vec4 uArc[4];
uniform sampler2D uCut;
uniform vec4 uCutBox;
uniform float uCutOn;
uniform vec3 uCome;
out vec4 o;

vec3 beyond(vec3 lo, vec3 ld){
  vec3 A = normalize(uAxis);
  vec3 E1 = normalize(cross(A, vec3(0.0, 1.0, 0.0))), E2 = cross(E1, A);
  vec2 hw = uThroat.zw * vec2(1.0, 0.8);
  vec3 rel0 = lo - vec3(uThroat.xy, 0.0);
  float dA = max(dot(ld, A), 0.15), s0 = dot(rel0, A);
  vec3 relE = rel0 - A * s0, ldL = ld - A * dot(ld, A);
  vec2 q0 = vec2(dot(relE, E1), dot(relE, E2)) / hw, qd = vec2(dot(ldL, E1), dot(ldL, E2)) / hw;
  vec2 Lq = vec2(-0.24, 0.2) + 0.08 * vec2(sin(uClock * 0.7), cos(uClock * 0.53));
  float jit = uFxStrata.z > 3.5 ? (mod(uFxStrata.y * 7.0, uFxStrata.z) + 0.5 + 0.4 * fract(uFxStrata.x * 0.381966)) / uFxStrata.z : fxStratum(gl_FragCoord.xy + 17.0, uJit);
  vec3 acc = vec3(0.0);
  float tr = 1.0;
  for (int i = 0; i < THROAT_N; i++){
    float u = (float(i) + jit) / float(THROAT_N);
    float s = 0.3 + 27.0 * u * sqrt(u);
    float ds = 40.5 * sqrt(u + 0.5 / float(THROAT_N)) / float(THROAT_N);
    float t = (s - s0) / dA;
    if (t < 0.0) continue;
    vec2 q = (q0 + qd * t) * (1.0 + s * 0.028);
    float flow = s + uClock * 2.2;
    vec3 P = vec3(q * 0.4, flow * 0.065);
    vec4 w = noiseT(P * 0.43 + 0.37);
    P += (w.gba - 0.5) * 0.3;
    vec2 off = Lq * smoothstep(2.0, 20.0, s) + 0.4 * vec2(sin(flow * 0.23), cos(flow * 0.19));
    float rr = length((q - off) * vec2(1.0, 0.8)) + (w.r - 0.74) * 3.2;
    float deep = smoothstep(0.0, 18.0, s), near = exp(-dot(q - Lq, q - Lq) * 0.7);
    float shell = smoothstep(0.15, 0.55, rr) * (1.0 - smoothstep(1.0, 1.6, rr)) * smoothstep(1.0, 4.0, s) * (1.0 - smoothstep(18.0, 26.0, s));
    if (shell > 0.0){
      vec4 nt = noiseT(vec3(q * 0.95 + w.gb * 0.45, flow * 0.05));
      float thread = sq(saturate(1.0 - abs(nt.b * 2.0 - 1.0) * 3.2)) * smoothstep(0.5, 0.78, nt.a) * shell;
      acc += tr * ds * thread * 0.12 * mix(vec3(0.05, 0.35, 1.3), vec3(0.8, 1.6, 2.8), near);
    }
    float wall = smoothstep(0.2, 1.05, rr);
    float thr = mix(0.86, 0.68, wall);
    vec4 nb = noiseT(P * vec3(2.6, 2.6, 1.0) + 0.21);
    float dens = saturate((noiseT(P).r - thr) * 7.0 - (0.5 - nb.g) * 1.2) * smoothstep(0.3, 2.0, s) * (1.0 - smoothstep(20.0, 27.0, s));
    if (s < 14.0) dens = saturate(dens - (0.6 - noiseT(P * vec3(5.3, 5.3, 1.3) + 0.57).g) * 1.1 * (1.0 - smoothstep(4.0, 14.0, s)) * (1.0 - 0.5 * dens));
    float bank = smoothstep(0.8, 0.92, w.r + 0.12 * (nb.a - 0.5)) * smoothstep(0.5, 1.4, s) * (1.0 - smoothstep(4.0, 8.0, s)) * smoothstep(0.35, 0.9, rr);
    dens = max(dens, bank);
    if (dens < 0.01) continue;
    float bk = bank / dens;
    vec2 lq = (Lq - q) * 0.4;
    float d1 = 0.35, d2 = 0.35;
    if (bk < 0.95){
      d1 = saturate((noiseT(P + vec3(lq * 0.3, 0.07)).r - thr + 0.03) * 6.0);
      d2 = s < 14.0 ? saturate((noiseT(P + vec3(lq * 0.8, 0.2)).r - thr + 0.04) * 6.0) : d1;
    }
    float lit = exp(-d1 * 3.0 - d2 * 2.5);
    vec3 amb = mix(vec3(0.002, 0.003, 0.018), vec3(0.004, 0.024, 0.15), deep);
    amb = mix(amb, vec3(0.06, 0.008, 0.2) * (0.2 + deep), smoothstep(0.55, 0.72, w.b) * 0.85);
    vec3 key = mix(vec3(0.006, 0.06, 0.42), vec3(0.13, 0.48, 1.35), near * (0.3 + 0.7 * deep)) * (lit * lit);
    amb *= 1.0 - 0.7 * bk;
    key *= 1.0 - 0.8 * bk;
    float al = 1.0 - exp(-dens * 0.8 * ds);
    acc += tr * al * (amb + key);
    tr *= 1.0 - al;
    if (tr < 0.025) break;
  }
  vec3 rel = rel0 + ld * max((44.0 - s0) / dA, 0.0);
  vec3 lat = rel - A * dot(rel, A);
  vec2 q = vec2(dot(lat, E1) / hw.x, dot(lat, E2) / hw.y) * 0.4;
  vec4 c1 = noiseT(vec3(q * 0.3 + vec2(uClock * 0.07, 0.0), uClock * 0.05));
  vec4 c2 = noiseT(vec3(q * 0.85 + (c1.gb - 0.5) * 0.9, uClock * 0.13));
  float mot = saturate((c1.r * 0.6 + c2.r * 0.4 - 0.66) * 4.0);
  vec2 dq = rot2(0.7) * (q - Lq) * vec2(0.7, 1.55) + (c1.gb - 0.5) * 0.55 + (c2.gb - 0.5) * 0.2;
  float g = dot(dq, dq) * 1.4;
  vec2 hq = rot2(0.7) * (q - Lq + (vec2(c2.b, c1.b) - 0.5) * 0.35) * vec2(0.85, 1.25);
  vec4 c3 = noiseT(vec3(q * 2.4 + (vec2(c2.b, c1.b) - 0.5) * 0.9, uClock * 0.29));
  float gh = dot(hq, hq), brk = smoothstep(0.38, 0.56, c2.b * 0.4 + c3.b * 0.6);
  vec3 heart = vec3(0.75, 1.7, 3.2) * exp(-gh * 13.0) * (0.25 + 2.0 * brk * brk) + vec3(0.06, 0.34, 1.2) * exp(-gh * 6.0);
  vec3 far = vec3(0.12, 0.36, 1.05) * exp(-g * 5.0) * (0.4 + 1.0 * mot)
           + vec3(0.015, 0.15, 0.68) * exp(-g * 1.2) * (0.3 + 1.0 * mot)
           + vec3(0.0045, 0.0105, 0.09) * (0.3 + 1.4 * mot)
           + heart * 1.8;
  vec3 mist = vec3(0.06, 0.34, 1.05) * exp(-g * 0.9) * (0.25 + 0.75 * mot) * (1.0 - tr) * 0.11;
  return acc + mist + tr * far;
}
float lipBill(vec3 q, float side){
  vec3 nc = q + vec3((1.0 - 2.0 * side) * uClock * 0.6, -0.14 * uClock, 0.07 * uClock);
  vec4 n = noiseT(nc * vec3(0.36, 0.34, 0.42) + vec3(0.13, 0.41, 0.77));
  float fine = noiseT(nc * 0.58 + vec3(0.31, 0.2, 0.5) + (n.gba - 0.5) * 0.3).r;
  return smoothstep(0.63, 0.85, n.r * 0.64 + fine * 0.36);
}
float lipShape(float d, float z, float W, float lift){
  float r = length(vec2(d - 0.02 - 0.34 * W, (z - lift * smoothstep(-0.15, 1.3, d)) * 1.2));
  return saturate(1.0 - r / W);
}
vec2 jagged(float y){
  return (noiseT(vec3(y * 0.3 + 0.83, uClock * 0.17, 0.41)).bg - vec2(0.5, 0.48)) * 1.5;
}
void lips(vec3 p, float crack, out vec3 em, out float ex){
  em = vec3(0.0); ex = 0.0;
  vec3 Tc = tearRaw(p.y);
  float dc = max(Tc.x - p.x, p.x - Tc.y);
  if (dc > 5.4 || dc < -3.8) return;
  p.xy += ripWarp(p.xy);
  vec3 T0 = tearRaw(p.y);
  float d0 = max(T0.x - p.x, p.x - T0.y);
  if (d0 > 3.6 || d0 < -2.0 || T0.z <= 0.002) return;
  vec3 w = noiseT(p * vec3(0.08, 0.066, 0.07) + vec3(0.31, -uClock * 0.09, uClock * 0.055)).gba - 0.5;
  vec3 q = p + w * vec3(1.9, 1.4, 1.1) * (0.3 + 0.7 * crack);
  vec3 T = tearRaw(q.y);
  if (T.z <= 0.002) return;
  float gap = T.y - T.x;
  vec2 broad = vec2(smoothstep(0.38, 0.68, noiseT(vec3(q.y * 0.34 + 0.13, 0.27, 0.11)).b), smoothstep(0.38, 0.68, noiseT(vec3(q.y * 0.34 + 0.57, 0.91, 0.66)).b)) * 0.3;
  vec2 bite = (broad + splits(q.y) + jagged(q.y)) * max(saturate(gap * 0.9), 0.45 * smoothstep(0.05, 0.5, gap)) * T.z;
  float dl = T.x - bite.x - q.x, dr = q.x - (T.y + bite.y), d = max(dl, dr), side = step(dl, dr);
  if (d > 2.7 || d < -1.3) return;
  vec4 M = noiseT(vec3(q.y * 0.13 + side * 0.47, uClock * 0.15, 0.29 + side * 0.31));
  float thick = smoothstep(0.34, 0.68, M.b + (M.a - 0.5) * 0.5);
  float present = smoothstep(0.36, 0.5, noiseT(vec3(q.y * 0.12 + side * 0.41, uClock * 0.065, 0.63 + side * 0.17)).b);
  float uh = (q.y - uThroat.y) / uThroat.w;
  float weight = side < 0.5 ? mix(0.04, 1.3, smoothstep(-0.2, 0.45, uh)) : mix(1.2, 0.12, smoothstep(-0.15, 0.45, uh));
  present *= saturate(weight);
  thick *= 0.12 + 0.88 * present;
  float grown = smoothstep(0.2, 0.92, uOpen);
  float crest = smoothstep(0.3, 0.8, uh);
  vec3 brk = vec3(0.0);
  if (crest > 0.0) brk = (noiseT(vec3(q.x * 0.2 + 0.63, q.y * 0.18 - uClock * 0.05, q.z * 0.16 + 0.29)).rgb - vec3(0.62, 0.5, 0.5)) * crest;
  float W = mix(0.05, 1.2, thick) * (0.22 + 0.78 * crack) * mix(0.55, 1.25, saturate(weight)) * mix(0.3, 1.0, grown) * (1.0 - 0.32 * crest) * clamp(1.0 + 1.6 * brk.b, 0.35, 1.2);
  float lift = smoothstep(0.42, 0.66, M.g) * 1.35 * crack * present * grown;
  float live = smoothstep(0.38, 0.62, noiseT(vec3(q.y * 0.21 + side * 0.53, uClock * 0.23, 0.35 + side * 0.2)).b) * (0.35 + 0.65 * present);
  float fade = T.z * smoothstep(uSpanW.x - 0.1, uSpanW.x + 1.3, p.y) * (1.0 - smoothstep(0.75, 1.35, uh + 1.1 * brk.r));
  float off = clamp(1.5 * brk.g, -0.45, 0.45) * grown;
  float shape = lipShape(d + off, q.z, W, lift);
  float zc = q.z - lift * smoothstep(-0.15, 1.3, d);
  float vn = noiseT(vec3(q.y * 0.07 + side * 0.61, uClock * 0.08, 0.17 + side * 0.4)).b - 0.5;
  float yv = q.y + 4.0 * vn;
  float out_ = max(d, 0.0);
  float fil = 0.0;
  if (d > -0.1 && d < 2.6){
    float bend = noiseT(vec3(d * 0.45 - uClock * 0.3, q.y * 0.23, side * 0.6 + 0.1)).b - 0.5;
    vec4 F = noiseT(vec3((d - uClock * 1.15) * 0.34 + side * 0.43 + w.x * 0.5, yv * 0.56 + w.y * 0.6 + bend * 1.8 + (side - 0.5) * d * d * 0.24, zc * 0.45 - bend * 1.4));
    fil = sq(saturate(1.0 - abs(F.b * 2.0 - 1.0) * 2.6)) * smoothstep(-0.1, 0.25, d) * exp(-out_ * 2.0) * exp(-sq(zc / 0.75))
        * smoothstep(0.62, 0.8, F.r) * (0.25 + 0.75 * thick) * crack * (1.0 - 0.75 * smoothstep(0.3, 0.8, (q.y - uThroat.y) / uThroat.w));
  }
  float dens = 0.0, light = 1.0;
  if (shape > 0.02){
    float bill = lipBill(q, side);
    dens = saturate((shape - (1.0 - bill) * 0.6) * 2.3) * 1.1;
    if (dens > 0.01){
      float bend_ = noiseT(vec3(d * 0.3, q.y * 0.27 + side * 0.31, q.z * 0.4)).b - 0.5;
      vec3 fq = vec3((d - uClock * 0.9) * 0.1 + side * 0.37, yv * 0.5 + bend_ * 0.9 - d * (0.22 + 1.1 * vn + 0.9 * crest), q.z * 0.26);
      float torn_ = smoothstep(-0.05, 0.09, noiseT(vec3(q.y * 0.11 + side * 0.29, uClock * 0.02, 0.55)).b - 0.5);
      dens *= mix(0.8, 0.2 + 1.35 * smoothstep(0.36, 0.66, noiseT(fq).g * 0.72 + noiseT(fq * 1.35 + 0.19).g * 0.28), 0.3 + 0.7 * max(torn_, crest));
    }
    if (dens > 0.01){
      vec3 L = vec3(mix(0.55, -0.55, side), 0.0, -0.3);
      vec3 q2 = q + L * 0.5;
      float d2 = d + off - 0.55 * 0.5;
      float s2 = lipShape(d2, q2.z, W, lift);
      float dens2 = s2 > 0.02 ? saturate((s2 - (1.0 - lipBill(q2, side)) * 0.6) * 2.6) : 0.0;
      light = exp(-dens2 * 2.1);
    }
  }
  float meet_ = crest * (1.0 - smoothstep(0.15, 1.6, gap));
  float tatter = 1.0;
  if (meet_ > 0.02){
    vec4 tn = noiseT(vec3(q.x * 1.4 + 0.2, q.y * 1.0 - uClock * 0.55, q.z * 1.1));
    tatter = smoothstep(0.45, 0.63, tn.b * 0.6 + tn.g * 0.4);
  }
  dens *= 1.0 - meet_ * (1.0 - tatter) * 0.9;
  if (grown < 0.999 && dens > 0.01)
    dens *= 1.0 - (1.0 - grown) * 0.82 * (1.0 - smoothstep(0.44, 0.62, noiseT(vec3(q.x * 2.3 + 0.3, q.y * 1.9 - uClock * 1.3, q.z * 2.0)).g));
  float inner = exp(-max(d + 0.1, 0.0) * 1.55);
  vec3 c = mix(vec3(0.07, 0.012, 0.24), vec3(0.012, 0.11, 0.66), smoothstep(0.05, 0.4, inner));
  c = mix(c, vec3(0.06, 0.55, 1.6), smoothstep(0.38, 0.82, inner));
  c = mix(c, vec3(0.8, 1.6, 2.9), smoothstep(0.72, 1.0, inner) * light * (0.25 + 0.75 * live));
  vec3 shade = mix(vec3(0.012, 0.004, 0.05), vec3(0.008, 0.03, 0.2), inner);
  em = (mix(shade, c, light * (0.3 + 0.7 * light)) * (0.55 + 0.75 * light) * (0.3 + 0.7 * live)) * dens * 1.75;
  float edge = exp(-sq((d - 0.02) / (0.11 + 0.08 * thick))) * exp(-sq(q.z / 0.22)) * sq(live) * smoothstep(0.68, 0.84, noiseT(vec3(q.y * 0.42 - uClock * 0.2, d * 0.5, side * 0.5 + 0.2)).r) * saturate(weight * 1.2);
  em += vec3(2.2, 3.3, 5.0) * edge * 0.75;
  vec3 sc = mix(vec3(0.3, 1.1, 2.6), vec3(0.05, 0.2, 1.1), smoothstep(0.1, 0.7, out_));
  sc = mix(sc, vec3(0.16, 0.04, 0.55), smoothstep(0.7, 1.8, out_));
  em += sc * fil * (0.2 + 0.8 * live) * 3.0;
  em *= fade * (1.0 - vec3(0.86, 0.78, 0.66) * crest) * (1.0 - 0.55 * meet_ * (1.0 - tatter));
  if (uShut > 0.01) em *= mix(1.0, 0.15 + 1.4 * smoothstep(0.45, 0.62, noiseT(vec3(q.y * 0.3 + side * 0.4, uClock * 0.3, 0.87)).b), smoothstep(0.0, 0.5, uShut));
  ex = (dens * 2.3 + fil * 0.6) * fade * (0.35 + 0.65 * crack) * (1.0 - 0.45 * crest);
  float early = 1.0 - 0.85 * smoothstep(-0.3, 0.2, uh) * (1.0 - smoothstep(0.1, 0.4, grown));
  em *= early; ex *= early;
}
vec3 seam(vec2 h, vec2 bite0){
  vec3 T = tearRaw(h.y);
  if (T.z <= 0.002) return vec3(0.0);
  float gap = T.y - T.x;
  vec2 bite = (bite0 + splits(h.y) + jagged(h.y)) * max(saturate(gap * 0.9), 0.45 * smoothstep(0.05, 0.5, gap)) * T.z;
  float dl = T.x - bite.x - h.x, dr = h.x - (T.y + bite.y), d = max(dl, dr), side = step(dl, dr);
  if (d > 0.6 || d < -0.6) return vec3(0.0);
  float e = h.y + side * 13.7;
  float br = smoothstep(0.44, 0.62, noiseT(vec3(e * 0.21, uClock * 0.27, 0.35 + side * 0.2)).b);
  vec4 k = noiseT(vec3(d * 0.8, e * 0.7 - uClock * 0.5, uClock * 0.31 + 0.2));
  float run = smoothstep(0.48, 0.68, noiseT(vec3(e * 0.57, uClock * 0.9, 0.71 + side * 0.13)).g);
  float line = exp(-sq((d - 0.03 - (k.g - 0.5) * 0.16) / (0.016 + 0.05 * k.r * k.r + 0.03 * run))) * smoothstep(0.4, 0.68, k.b);
  float skirt = exp(-abs(d + (k.a - 0.5) * 0.3) * 7.0) * (0.3 + 1.4 * smoothstep(0.35, 0.75, k.r));
  float cut_ = uShut > 0.0 ? mix(1.0, smoothstep(0.46, 0.62, noiseT(vec3(e * 0.36 + 0.41, uClock * 0.45, 0.13 + side * 0.31)).b), smoothstep(0.0, 0.45, uShut)) : 1.0;
  br *= cut_; skirt *= cut_ * (1.0 - 0.6 * uShut);
  return (vec3(1.5, 2.1, 3.1) * line * (0.03 + 0.97 * br * br) * (0.45 + 1.1 * run) + vec3(0.02, 0.2, 0.78) * exp(-abs(d) * 12.0) * br
          + vec3(0.045, 0.045, 0.42) * skirt * (0.35 + 0.65 * br))
       * T.z * smoothstep(uSpanW.x - 0.1, uSpanW.x + 1.3, h.y)
       * (1.0 - smoothstep(uSpanW.y - 5.2, uSpanW.y - 3.0, h.y) * smoothstep(0.04, 0.24, uOpen));
}
vec3 sheath(vec3 lo, vec3 ld, float sd){
  if (abs(ld.z) < 0.05) return vec3(0.0);
  float path = min(0.3 / abs(ld.z), 1.2);
  vec2 run = normalize(uCome.xy - ld.xy * (uCome.z / ld.z) + 1e-5);
  vec3 acc = vec3(0.0);
  for (int k = 0; k < 7; k++){
    float zk = float(k - 3) * 0.3;
    float t = (zk - lo.z) / ld.z;
    if (t < 0.0 || t > sd + 0.25) continue;
    vec3 p = lo + ld * t;
    vec4 w = noiseT(vec3(p.x * 0.2, p.y * 0.2 + uClock * 0.09, zk * 0.33 - uClock * 0.7));
    vec2 uv = (p.xy + (w.gb - 0.5) * 0.9 - uCutBox.xy) / uCutBox.zw;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) continue;
    float m = texture(uCut, uv).r;
    if (m < 0.01) continue;
    float al = dot(p.xy, run), ac = dot(p.xy, vec2(-run.y, run.x));
    float n1 = noiseT(vec3(ac * 0.8 + zk * 0.37 + (w.r - 0.5) * 0.3, al * 0.09 - uClock * 0.5, 0.5 + zk * 0.21)).b;
    float n2 = noiseT(vec3(ac * 1.6 + zk * 0.61 + (w.g - 0.5) * 0.4, al * 0.24 - uClock * 1.1, 0.21 + zk * 0.33)).b;
    float z = zk + (w.r - 0.5) * 0.9;
    float fil = smoothstep(0.46, 0.72, n1 * 0.62 + n2 * 0.38);
    float dens = m * exp(-sq(z / 0.55)) * (fil * fil * 1.15 + 0.14 * m * m);
    acc += mix(vec3(0.04, 0.32, 1.3), vec3(0.55, 1.25, 2.4), smoothstep(0.4, 1.3, dens)) * dens * path;
  }
  return acc * uCutOn * 0.065;
}
void main(){
  o = vec4(0.0);
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  vec3 lo = vec3(dot(ro - uE, uR), dot(ro - uE, uU), dot(ro - uE, uN));
  vec3 ld = vec3(dot(rd, uR), dot(rd, uU), dot(rd, uN));
  bool front = lo.z > 0.0;
  if (abs(lo.z) < 0.05 || (front ? ld.z > -0.004 : ld.z < 0.004)) return;
  float tp = -lo.z / ld.z;
  if (tp > 400.0) return;
  vec2 h0 = lo.xy + ld.xy * tp;
  float ta = (2.5 - lo.z) / ld.z, tb = (-0.95 - lo.z) / ld.z;
  float t0 = max(min(ta, tb), 0.0), t1 = max(max(ta, tb), 0.0);
  vec2 ha = lo.xy + ld.xy * t0, hb = lo.xy + ld.xy * t1, bmin = min(ha, hb), bmax = max(ha, hb);
  if (bmax.x < uSpanU.x - 3.6 || bmin.x > uSpanU.y + 3.6 || bmax.y < uSpanW.x - 1.6 || bmin.y > uSpanW.y + 1.6) return;
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  float jit = uFxStrata.z > 3.5 ? (mod(uFxStrata.y * 5.0, uFxStrata.z) + 0.5 + 0.4 * fract(uFxStrata.x * 0.618034)) / uFxStrata.z : fxStratum(gl_FragCoord.xy, uJit);
  vec2 hw = h0 + ripWarp(h0);
  vec2 bite0 = max(torn(hw.y), 0.0);
  float crack = smoothstep(0.3, 0.7, uReach);
  vec3 glow = vec3(0.0);
  float trF = 1.0;
  if (min(t1, sd) > t0){
    for (int k = 0; k < STEPS_F; k++){
      float u = (float(k) + jit) / float(STEPS_F);
      if (!front) u = 1.0 - u;
      float z = u < 0.4 ? mix(2.5, 0.6, u / 0.4) : u < 0.93 ? mix(0.6, -0.5, (u - 0.4) / 0.53) : mix(-0.5, -0.95, (u - 0.93) / 0.07);
      float dz = u < 0.4 ? 1.9 / 0.4 : u < 0.93 ? 1.1 / 0.53 : 0.45 / 0.07;
      float t = (z - lo.z) / ld.z;
      if (t < 0.0 || t > sd) continue;
      float ds = min(dz / (float(STEPS_F) * abs(ld.z)), 1.0);
      vec3 e; float x;
      lips(lo + ld * t, crack, e, x);
      glow += trF * e * ds;
      trF *= exp(-x * ds);
      if (trF < 0.02) break;
    }
  }
  vec2 bent = tearWarp(h0);
  if (tp < sd) glow += trF * seam(hw + bent * (0.3 + 0.12 * crack), bite0) * mix(1.5, mix(0.7, 0.07, smoothstep(0.3, 0.9, uOpen)), crack) * (1.0 + 2.2 * uMeet);
  if (crack < 0.999 && tp < sd){
    vec2 h = hw + bent * 0.42;
    vec3 T = tearAt(h.y);
    float dm = abs(h.x - 0.5 * (T.x + T.y));
    float leak = 0.2 + 0.8 * smoothstep(0.38, 0.72, noiseT(vec3(h.y * 0.45, uClock * 0.7, 0.2)).b);
    glow += (vec3(0.05, 0.04, 0.36) * exp(-dm / 0.4) + vec3(0.08, 0.36, 1.1) * exp(-dm / 0.08))
          * leak * T.z * (1.0 - crack) * smoothstep(uSpanW.x - 0.1, uSpanW.x + 1.3, h.y);
  }
  float arc = 0.0;
  for (int i = 0; i < 4; i++){
    if (uArc[i].z <= 0.0) continue;
    vec2 dv = h0 - uArc[i].xy;
    arc += uArc[i].z * exp(-dot(dv, dv) / (uArc[i].w * uArc[i].w));
  }
  if (tp < sd + 0.3) glow = glow * (1.0 + 1.1 * arc) + vec3(0.04, 0.16, 0.6) * arc * 0.18;
  vec3 deep = vec3(0.0);
  float a = 0.0;
  if (front && tp < sd + 0.05 && trF > 0.02){
    vec4 fray = noiseT(vec3(h0 * 0.9, uClock * 0.6));
    vec4 fray2 = noiseT(vec3(h0 * 1.2 + 0.4, uClock * 1.1));
    vec2 h = hw + bent * 0.55;
    vec3 T = tearAt(h.y);
    vec2 jg = jagged(h.y) * max(saturate((T.y - T.x) * 0.9), 0.45 * smoothstep(0.05, 0.5, T.y - T.x)) * T.z;
    float d0 = max(T.x - jg.x - h.x, h.x - T.y - jg.y) + (fray2.b - 0.5) * 0.6 + (noiseT(vec3(h0 * 2.1, uClock * 1.7)).b - 0.5) * 0.18;
    float ew = mix(0.16, 0.46, smoothstep(0.38, 0.66, fray.g));
    a = smoothstep(ew, -ew, d0 + 0.9 * (fray.b - 0.5)) * smoothstep(0.0, 0.25, T.z) * smoothstep(0.03, 0.8, uOpen) * smoothstep(0.2, 0.7, T.y - T.x);
    if (a > 0.01){
      vec2 out_ = normalize((h - uThroat.xy) / uThroat.zw + 1e-4);
      vec3 bld = normalize(ld + vec3(out_, 0.0) * exp(min(d0, 0.0) * 3.0) * 0.07);
      float seen = max(uLive, uOpening * smoothstep(0.1, 0.45, uOpen));
      deep = beyond(lo, bld) * (0.3 + 0.7 * seen) * (0.3 + 0.7 * smoothstep(0.0, uOpening > 0.5 ? 0.5 : 0.75, uOpen));
      deep *= 1.0 - 0.3 * smoothstep(-0.6, 0.05, d0);
    }
  }
  a *= 0.99;
  vec3 fire = uCutOn > 0.001 ? sheath(lo, ld, sd) : vec3(0.0);
  o = vec4(glow * uGlow + trF * deep * a + fire, 1.0 - trF * (1.0 - a));
}`;

  const WARP_DISTORT = `
#include <common>
#include <noise>
#include <camera>
uniform vec2 uPos;
uniform float uAmt, uLoopT;
uniform vec3 uPC;
uniform float uPR;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float asp = uViewport.x / uViewport.y;
  vec2 d = (uv - uPos) * vec2(asp, 1.0);
  float r = length(d);
  if (r > 0.34){ o = vec4(0.0); return; }
  vec2 dir = d / max(r, 1e-4);
  float n = vnoise(vec3(dir * 2.4 + 3.0, uLoopT * 1.6));
  float reach = 0.08 + 0.26 * vnoise(vec3(dir * 2.6, 7.0));
  float w = smoothstep(0.0, 0.11, r) * (1.0 - smoothstep(reach * 0.2, reach, r));
  vec2 off = dir / vec2(asp, 1.0) * uAmt * w * (n * 0.9 - 0.2);
  vec3 rdl = rayDir(gl_FragCoord.xy), Cp = uPC - uCamPos;
  off *= smoothstep(0.02, 0.085, acos(clamp(dot(rdl, normalize(Cp)), -1.0, 1.0)) - asin(clamp(uPR / length(Cp), 0.0, 1.0)));
  o = vec4(off, 0.0, 0.0);
}`;

  const LENS_DISTORT = `
#include <common>
#include <noise>
#include <camera>
#include <scenedepth>
uniform vec2 uPos, uAxis;
uniform float uK, uShim, uTime;
uniform vec3 uCapA[9], uCapB[9];
uniform vec3 uPC;
uniform float uPR;
out vec4 o;
void main(){
  o = vec4(0.0);
  vec2 uv = gl_FragCoord.xy / uViewport;
  float asp = uViewport.x / uViewport.y;
  vec2 d = (uv - uPos) * vec2(asp, 1.0);
  float along = dot(d, uAxis), across = dot(d, vec2(-uAxis.y, uAxis.x));
  float r2 = sq(along * 0.5) + across * across;
  if (r2 > 0.3) return;
  vec2 dir = d / max(length(d), 1e-5);
  float uneven = 0.7 + 0.6 * vnoise(vec3(dir * 1.9 + 3.1, uTime * 3.0));
  float rs = 0.2, rc = 0.11;
  vec2 off = -d * uK * uneven * (rs * rs) / (r2 + rc * rc) * (1.0 - smoothstep(0.16, 0.3, r2));
  vec3 q = vec3(d * 17.0, uTime * 30.0);
  float e = 0.35;
  float nx = vnoise(q + vec3(0.0, e, 0.0)) - vnoise(q - vec3(0.0, e, 0.0));
  float ny = vnoise(q + vec3(e, 0.0, 0.0)) - vnoise(q - vec3(e, 0.0, 0.0));
  off += vec2(nx, -ny) * uShim * exp(-sqrt(r2) / 0.14);
  off /= vec2(asp, 1.0);
  vec2 p = uv * vec2(asp, 1.0);
  float gap = 1e3;
  for (int i = 0; i < 9; i++){
    vec2 a = uCapA[i].xy, ab = uCapB[i].xy - a, ap = p - a;
    float h = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0);
    gap = min(gap, length(ap - ab * h) - mix(uCapA[i].z, uCapB[i].z, h));
  }
  off *= smoothstep(0.0, 0.1, gap);
  vec3 rdl = rayDir(gl_FragCoord.xy), Cp = uPC - uCamPos;
  off *= smoothstep(0.02, 0.085, acos(clamp(dot(rdl, normalize(Cp)), -1.0, 1.0)) - asin(clamp(uPR / length(Cp), 0.0, 1.0)));
  if (sceneDistance(uv) < 40.0) return;
  o = vec4(off, 0.0, 0.0);
}`;

  FX.worldItem('warpFleet', {
    order: 3,
    materials: () => ['warpPlate', 'warpFoil', 'warpMech'],
    create: (world, o) => ({
      draw(w, f) { o.hooks.draw(w, f); },
      drawShadow(w, f) { o.hooks.shadow(w, f); },
    }),
  });

  const chargeAt = (t) => {
    if (t < T_CHG || t >= T_ARR) return 0;
    let c = 0.04 * smoothstep(T_CHG, 1.6, t);
    for (const [a, b, share] of CHARGE_STEPS) c += share * 0.96 * FX.easeInOut(sat((t - a) / (b - a)));
    return Math.min(1, c);
  };
  const fillAt = (t) => {
    if (t < T_CHG || t >= T_ARR) return 0;
    let f = 0;
    for (const a of BANK_AT) f += sat((t - a) / BANK_LEN) / 3;
    return f;
  };
  const pulsePhase = (t) => {
    const u = Math.max(0, t - T_CHG), span = T_JUMP - T_CHG;
    return 0.9 * u + (5.2 * u * u * u) / (3 * span * span);
  };
  const thrustAt = (t) => {
    if (t >= T_ARR) return 0.16 + 0.12 * Math.exp(-Math.max(0, t - T_ARR - 1.0) * 2.0);
    return 0.16 + 0.11 * smoothstep(0.6, 2.6, t) + 0.14 * smoothstep(2.8, 5.4, t) + 0.6 * smoothstep(T_JUMP - 0.03, T_JUMP + 0.07, t);
  };
  const stretchAt = (t) => {
    const pre = 0.2 * smoothstep(1.7, T_JUMP, t);
    if (t < T_JUMP) return pre;
    if (t < 5.95) return lerp(0.2, 1.0, smoothstep(T_JUMP, 5.95, t));
    const v = Math.exp(-(t - 5.95) / 0.42);
    return v < 0.01 ? 0 : v;
  };
  const streakAt = (t) => {
    const S = stretchAt(t);
    if (t >= 5.95) return { geo: S > 0 ? 1 : 0, fade: S, drain: 0.94 * smoothstep(5.95, 6.6, t) };
    return { geo: S, fade: 1, drain: 0 };
  };
  const T_SHUT = T_ARR + 1.7;
  const STEPS_SHUT = [[T_ARR + 0.72, 0.12], [T_ARR + 0.92, 0.3], [T_ARR + 1.1, 0.5], [T_ARR + 1.28, 0.72], [T_ARR + 1.46, 1.0]];
  const STEPS_UP = [[6.9, 0.08], [7.08, 0.2], [7.26, 0.36], [7.42, 0.46], [7.55, 0.74], [7.74, 1.0]];
  const STEPS_DN = [[6.9, 0.08], [7.17, 0.15], [7.34, 0.4], [7.49, 0.56], [7.66, 0.82], [7.8, 1.0]];
  const STEPS_OPEN = [[T_ARR - 0.82, 0.06], [T_ARR - 0.66, 0.15], [T_ARR - 0.5, 0.3], [T_ARR - 0.36, 0.52], [T_ARR - 0.22, 0.76], [T_ARR - 0.1, 1.0]];
  const OPEN_RISE = 0.18;
  const burst = (t, steps, rise) => {
    let v = 0, prev = 0;
    for (const [at, lv] of steps) { v += (lv - prev) * smoothstep(at, at + rise, t); prev = lv; }
    return v;
  };
  const riftAt = (t) => {
    const on = smoothstep(T_RIFT, T_RIFT + 0.08, t) * (1 - smoothstep(T_SHUT - 0.02, T_SHUT + 0.04, t));
    const open = burst(t, STEPS_OPEN, OPEN_RISE) * (1 - burst(t, STEPS_SHUT, 0.2));
    const shrink = 1 - 0.88 * smoothstep(T_SHUT - 0.34, T_SHUT, t);
    const up = burst(t, STEPS_UP, 0.05) * shrink, dn = burst(t, STEPS_DN, 0.05) * shrink;
    let surge = 0;
    for (const [at] of STEPS_UP) if (t >= at) surge += 0.3 * Math.exp(-(t - at) / 0.05);
    for (const [at] of STEPS_DN) if (t >= at) surge += 0.3 * Math.exp(-(t - at) / 0.05);
    const glow = on * (0.55 + 0.45 * smoothstep(T_ARR - 0.7, T_ARR - 0.1, t)) * (0.92 + 0.08 * Math.sin(t * 43) * Math.sin(t * 17)) * (1 + 0.8 * surge)
      * (1 - 0.4 * smoothstep(T_SHUT - 0.4, T_SHUT - 0.1, t));
    const live = smoothstep(T_ARR - 0.45, T_ARR - 0.05, t) * (1 - smoothstep(T_ARR + 0.72, T_SHUT, t));
    return { on, open, reach: Math.max(up, dn), up, dn, glow, live };
  };
  const HEAT_N = 720;
  const heatTable = (() => {
    const T = new Float32Array(HEAT_N), a = 1 - Math.exp(-(DUR / HEAT_N) / 1.6), iArr = Math.round((T_ARR / DUR) * HEAT_N);
    let h = 0;
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < HEAT_N; i++) {
      const t = (i / HEAT_N) * DUR;
      if (i === iArr) h = 0.62;
      const power = thrustAt(t) + (t < T_ARR ? 0.3 * smoothstep(2.8, 5.4, t) : 0);
      const P = t >= T_ARR ? 0.02 : t < T_JUMP + 0.4 ? sat((power - 0.18) * 1.05 + 0.3 * sat((t - 0.2) / (T_FULL - 0.2))) : 0;
      h += (P - h) * a;
      T[i] = h;
    }
    return T;
  })();
  const bellHeat = (t) => {
    const x = (((t % DUR) + DUR) % DUR) / DUR * HEAT_N, i = Math.floor(x) % HEAT_N;
    return lerp(heatTable[i], heatTable[(i + 1) % HEAT_N], x - Math.floor(x));
  };
  const deployAt = (t, k) => (t < T_ARR ? 1 - smoothstep(4.25 + 0.12 * k, 4.95 + 0.12 * k, t) : FX.easeInOut(sat((t - 9.85 - 0.26 * (2 - k)) / 0.9)));
  const rollAt = (t) => 0.08 * smoothstep(0.42, 1.0, t) * (1 - smoothstep(1.05, 2.2, t)) - 0.065 * smoothstep(10.6, 11.0, t) * (1 - smoothstep(11.05, 11.95, t));
  const shipAt = (t) => {
    const tau = t - T_JUMP;
    const arriving = t >= T_ARR && t < T_ARR + ARR_DUR * 1.3;
    const arrT = t - T_ARR;
    const visible = t < T_GONE + 0.01 || t >= T_ARR;
    const w = (TAU * t) / DUR;
    let off = v3.add(v3.scale(UP, 0.055 * Math.sin(2 * w + 0.6)), v3.scale(PORT, 0.03 * Math.sin(3 * w + 2.0)));
    const shake = t < T_JUMP ? smoothstep(3.0, T_JUMP, t) : 0;
    if (shake > 0) off = v3.add(off, v3.scale([FX.noise1(t * 31, 1), FX.noise1(t * 27, 2), FX.noise1(t * 29, 3)], 0.016 * shake * shake));
    if (t < T_JUMP) for (const [a] of CHARGE_STEPS) {
      const u = t - a - 0.05;
      if (u > 0) off = v3.add(off, v3.scale(FWD, -0.05 * Math.exp(-u * 5) * Math.sin(u * 13) * (1 - smoothstep(0.7, 1.0, u))));
    }
    if (t >= T_ARR) off = v3.add(off, v3.scale(FWD, -0.2 * Math.exp(-Math.max(0, arrT - 0.2) / 0.35)));
    const ts = arrT - ARR_LAG - ARR_RUSH * 1.6;
    if (ts > 0 && t < DUR) off = v3.add(off, v3.scale(FWD, 0.07 * Math.exp(-ts * 2.6) * (1 - Math.cos(ts * 7.0)) * (1 - smoothstep(DUR - 0.8, DUR - 0.1, t))));
    const roll = rollAt(t), cr = Math.cos(roll), sr = Math.sin(roll);
    const port = v3.add(v3.scale(PORT, cr), v3.scale(UP, sr)), up = v3.sub(v3.scale(UP, cr), v3.scale(PORT, sr));
    return { pos: v3.add(S0, off), tau: visible && t < T_ARR ? tau : -1, arrT, arriving, visible, port, up };
  };

  const PUFFS = [
    [0.45, [-0.47, 0.2, 3.0], [-1, 0, 0], 0.22], [0.5, [0.9, 0.33, -2.62], [1, 0, 0], 0.2], [0.98, [-0.34, -0.38, 2.7], [0, -1, 0], 0.16],
    [1.35, [0.47, 0.2, 3.0], [1, 0, 0], 0.18], [1.4, [-0.9, 0.33, -2.62], [-1, 0, 0], 0.16],
    [1.82, [0.47, 0.2, 3.0], [1, 0.3, 0], 0.16], [1.86, [-0.47, 0.2, 3.0], [-1, 0.3, 0], 0.16],
    [3.4, [0.9, 0.33, -2.62], [1, 0, 0], 0.18], [3.44, [-0.9, 0.33, -2.62], [-1, 0, 0], 0.18],
    [4.3, [0.66, -0.3, -2.3], [0.5, -0.85, 0], 0.3], [4.42, [-0.66, -0.3, -2.3], [-0.5, -0.85, 0], 0.3],
    [9.8, [0.66, -0.3, -2.75], [0.5, -0.85, 0], 0.26], [9.95, [-0.66, -0.3, -2.75], [-0.5, -0.85, 0], 0.26],
    [10.62, [-0.47, 0.25, 3.0], [0, 1, 0], 0.2], [10.62, [0.47, 0.15, 3.0], [0, -1, 0], 0.2],
    [10.95, [-0.9, 0.38, -2.62], [-1, 0, 0], 0.18], [11.3, [0.34, -0.38, 2.7], [0, -1, 0], 0.14],
  ];

  FX.register({
    id: 'warp',
    title: 'Warp jump',
    order: 18,
    blurb: 'A starship jumps away from a planet and returns through a rift. Flashes.',
    pivot: S0.slice(),
    duration: DUR,
    simRate: 60,
    preroll: 0,
    taa: 0.8,
    ao: { radius: 0.3, strength: 0.9, contact: 0.3, reach: 0.25 },
    create(ctx) {
      const G = ctx.G, gl = G.gl;
      const hooks = {};
      const world = ctx.world({
        preset: 'space',
        shadowRadius: 7.2,
        shadowCenter: S0,
        sky: {
          sunDir: SHIP_SUN, sun: [5.2, 4.7, 4.1], disc: 0, stars: 1.0, nebula: 1.0, galaxy: 0.6, aureole: 0,
          galaxyAxis: [0.42, 0.86, 0.28], spaceSeed: 5, planet: null, exposure: 1.0,
        },
        warpFleet: { hooks },
      });

      const MAXT = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      const WW = Math.min(MAXT, ctx.pick({ low: 2048, medium: 3072, high: 4096, ultra: 4608 })), WH = (WW * 3) / 4;
      const CW = Math.min(MAXT, ctx.capture ? 4608 : ctx.pick({ low: 1536, medium: 2048, high: 3072, ultra: 3456 })), CH = (CW * 2) / 3;
      const CAP = 1024;
      const sliced = (prog, target, uniforms, w, h, rows) => {
        for (let y = 0; y < h; y += rows) {
          G.pass(prog, target, uniforms, { viewport: [0, y, w, Math.min(rows, h - y)] });
          G.finish();
        }
      };
      const fieldsProg = G.program(PLANET_FIELDS, { name: 'warp/planet-fields' });
      const shadeProg = G.program(PLANET_SHADE, { name: 'warp/planet-shade' });
      const cloudProg = G.program(CLOUDS_BAKE, { name: 'warp/planet-clouds' });
      let river;
      {
        const RW = 1024, RH = 768;
        const coarse = G.target(RW, RH, ['rgba32f'], { filter: 'nearest' });
        sliced(fieldsProg, coarse, { uSize: [RW, RH], uMapRot: MAP_ROT, uWedge: 1, uThMax: THMAX }, RW, RH, 96);
        const data = buildRivers(G.readFloat(coarse), RW, RH, RW * 2, RH * 2);
        G.destroyTarget(coarse);
        river = G.tex2D(RW * 2, RH * 2, { format: 'rgba8', data, filter: 'mipmap' });
        G.generateMipmap(river);
      }
      const bakeSet = (wedge, w, h, cw, ch) => {
        const fields = G.target(w, h, ['rgba16f'], { filter: 'linear' });
        sliced(fieldsProg, fields, { uSize: [w, h], uMapRot: MAP_ROT, uWedge: wedge, uThMax: THMAX }, w, h, 128);
        const surf = G.target(w, h, ['rgba8', 'rgba8'], { filter: 'mipmap' });
        sliced(shadeProg, surf, { uSize: [w, h], uMapRot: MAP_ROT, uWedge: wedge, uThMax: THMAX, uPR: PR, uFields: fields.colors[0], uRiver: river, uSunDir: P_SUN }, w, h, 128);
        const clouds = G.target(cw, ch, ['rgba8'], { filter: 'mipmap' });
        sliced(cloudProg, clouds, { uSize: [cw, ch], uWedge: wedge, uThMax: THMAX, uFields: fields.colors[0] }, cw, ch, 128);
        G.destroyTarget(fields);
        for (const t of [surf.colors[0], surf.colors[1], clouds.colors[0]]) {
          G.generateMipmap(t);
          gl.bindTexture(gl.TEXTURE_2D, t.tex);
          if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 16);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wedge ? gl.CLAMP_TO_EDGE : gl.MIRRORED_REPEAT);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wedge ? gl.CLAMP_TO_EDGE : gl.MIRRORED_REPEAT);
        }
        return { surf, clouds };
      };
      const sharp = bakeSet(1, WW, WH, CW, CH);
      const cap = bakeSet(0, CAP, CAP, CAP, CAP);
      G.destroyTexture(river);

      const NW = Math.min(MAXT, ctx.pick({ low: 4096, medium: 4096, high: 8192, ultra: 8192 }));
      const neb = G.target(NW, 2048, ['r11g11b10f'], { filter: 'mipmap', wrap: 'repeat' });
      const VW = 1024, VH = 512, veil = G.target(VW, VH, ['rgba16f'], { filter: 'linear', wrap: 'repeat' });
      {
        const DW = 3072, DH = 1280;
        const dust = G.target(DW, DH, ['rgba16f'], { filter: 'linear' });
        const dprog = G.program(NEB_DUST, { name: 'warp/sky-dust' });
        for (let y = 0; y < DH; y += 160) {
          G.pass(dprog, dust, { uSize: [DW, DH] }, { viewport: [0, y, DW, 160] });
          G.finish();
        }
        const prog = G.program(NEB_BAKE, { name: 'warp/sky-detail' });
        const src = world.uniforms().uWSpaceTex;
        for (let y = 0; y < 2048; y += 64) {
          G.pass(prog, neb, { uSrc: src, uDust: dust.colors[0], uSize: [NW, 2048] }, { viewport: [0, y, NW, 64] });
          G.finish();
        }
        const tprog = G.program(DUST_T, { name: 'warp/sky-dust-veil' });
        G.pass(tprog, veil, { uSize: [VW, VH], uDust: dust.colors[0] });
        G.finish();
        G.destroyTarget(dust);
        G.generateMipmap(neb.colors[0]);
        gl.bindTexture(gl.TEXTURE_2D, neb.colors[0].tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 16);
      }

      const ship = buildShip(4471);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, ship.verts, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 3], [2, 2, 6], [3, 2, 8], [4, 4, 10]].forEach(([loc, size, off]) => {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 56, off * 4);
      });
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ship.indices, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const indexCount = ship.indices.length;
      const aoTex = G.tex3D(ship.dim[0], ship.dim[1], ship.dim[2], { format: 'rgba8', data: ship.occ, filter: 'mipmap' });
      G.generateMipmap(aoTex);

      const shipProg = ctx.program(world.defines + SHIP_FS, { vs: SHIP_VS, name: 'warp/ship' });
      const shadowProg = ctx.program(SHADOW_FS, { vs: SHIP_VS, name: 'warp/ship-shadow' });
      const envProg = ctx.environment(PLANET_ENV, 'warp/planet');
      const wakeProg = ctx.program(WAKE_FS, { name: 'warp/wake' });
      const addProg = ctx.program(COPY_ADD, { name: 'warp/wake-composite' });
      const plumeProg = ctx.program(PLUME_FS, { name: 'warp/plumes' });
      const flareProg = ctx.program(FLARE_FS, { name: 'warp/flare' });
      const distProg = ctx.program(WARP_DISTORT, { name: 'warp/distort' });
      const riftProg = ctx.program(RIFT_FS, { name: 'warp/rift', defines: { STEPS_F: ctx.pick({ low: 28, medium: 40, high: 60, ultra: 80 }), THROAT_N: ctx.pick({ low: 26, medium: 36, high: 52, ultra: 72 }) } });
      const lensProg = ctx.program(LENS_DISTORT, { name: 'warp/lens' });
      const stars = ctx.segments(16384);
      const fxs = ctx.segments(8192);
      const STREAK_MAX = 2400, streakData = new Float32Array(STREAK_MAX * 12);
      let streakN = 0;
      const streakVao = gl.createVertexArray(), streakBuf = gl.createBuffer();
      gl.bindVertexArray(streakVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, streakBuf);
      gl.bufferData(gl.ARRAY_BUFFER, streakData.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 3; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16);
        gl.vertexAttribDivisor(i, 1);
      }
      gl.bindVertexArray(null);
      const streakProg = ctx.program(STREAK_FS, { vs: STREAK_VS, name: 'warp/streaks' });
      function drawStreaks(f) {
        if (!streakN) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, streakBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, streakData, 0, streakN * 12);
        G.bind(f.transparent());
        G.setState({ blend: 'add' });
        G.use(streakProg, { ...f.camera.uniforms(f.width, f.height), uPixelScale: f.camera.pixelScale, uSceneDepth: f.depth });
        gl.bindVertexArray(streakVao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, streakN);
        gl.bindVertexArray(null);
      }
      let wakeTarget = null;

      const basisMatrix = ({ port: a, up: b, pos: p }) => new Float32Array([a[0], a[1], a[2], 0, b[0], b[1], b[2], 0, FWD[0], FWD[1], FWD[2], 0, p[0], p[1], p[2], 1]);
      const toWorld = (st, l) => {
        const s = stretchJS(l[2], st.tau, st.arrT, st.arriving);
        const a = st.port, b = st.up;
        return [
          st.pos[0] + a[0] * l[0] + b[0] * l[1] + FWD[0] * (l[2] + s),
          st.pos[1] + a[1] * l[0] + b[1] * l[1] + FWD[1] * (l[2] + s),
          st.pos[2] + a[2] * l[0] + b[2] * l[1] + FWD[2] * (l[2] + s),
        ];
      };
      const dirToWorld = (st, l) => [
        st.port[0] * l[0] + st.up[0] * l[1] + FWD[0] * l[2],
        st.port[1] * l[0] + st.up[1] * l[1] + FWD[1] * l[2],
        st.port[2] * l[0] + st.up[2] * l[1] + FWD[2] * l[2],
      ];

      const rnd = FX.rng(90017);
      const NSTAR = ctx.pick({ low: 1700, medium: 2600, high: 3600, ultra: 4800 });
      const axis = v3.norm([0.42, 0.86, 0.28]);
      const JD = v3.norm(v3.sub(JP, EYE));
      const starList = [];
      const J1 = v3.norm(v3.cross(JD, [0, 1, 0])), J2 = v3.cross(J1, JD);
      const pushStar = (d, boost) => {
        const m = Math.pow(rnd(), 7);
        const k = rnd();
        const tint = k < 0.38 ? [0.68, 0.79, 1.0] : k < 0.7 ? [1.0, 0.98, 0.95] : k < 0.84 ? [1.0, 0.8, 0.58] : k < 0.93 ? [0.6, 0.72, 1.0] : [1.0, 0.91, 0.76];
        const b = (0.035 + 1.7 * m + 0.05 * rnd()) * boost, size = 0.5 + 0.8 * m, reach = 0.18 + 1.6 * Math.pow(rnd(), 1.6), ph = rnd() * TAU, f = 1 + Math.floor(rnd() * 5);
        const phi = Math.atan2(v3.dot(d, J2), v3.dot(d, J1));
        const stop = Math.max(0.15, 0.55 + 0.4 * FX.noise1(phi * 2.5, 3) + 0.12 * FX.noise1(phi * 9, 4));
        const clump = 0.32 + 1.25 * Math.max(0, FX.noise1(phi * 1.7, 8) + 0.35 * FX.noise1(phi * 6.3, 9));
        starList.push({ d, tint, b, size, reach, ph, f, stop, clump });
      };
      for (let i = 0; i < NSTAR; i++) {
        let d;
        if (i % 3 === 0) {
          const a = rnd() * TAU, e = (rnd() - rnd()) * 0.16;
          const t1 = v3.norm(v3.cross(axis, [0, 0, 1])), t2 = v3.cross(axis, t1);
          d = v3.norm(v3.add(v3.add(v3.scale(t1, Math.cos(a)), v3.scale(t2, Math.sin(a))), v3.scale(axis, e)));
        } else {
          const z = rnd() * 2 - 1, a = rnd() * TAU, s = Math.sqrt(1 - z * z);
          d = [Math.cos(a) * s, z, Math.sin(a) * s];
        }
        pushStar(d, 1);
      }
      for (let i = 0; i < NSTAR * 0.16; i++) {
        const a = rnd() * TAU, r = 0.04 + Math.sqrt(rnd()) * 0.5;
        const t1 = v3.norm(v3.cross(JD, [0, 1, 0])), t2 = v3.cross(t1, JD);
        pushStar(v3.norm(v3.add(JD, v3.add(v3.scale(t1, Math.cos(a) * r), v3.scale(t2, Math.sin(a) * r)))), 0.55);
      }

      {
        const T = G.readFloat(veil);
        for (const st_ of starList) {
          const d = st_.d, l = Math.asin(Math.max(-1, Math.min(1, d[1]))) / (Math.PI / 2), a = Math.abs(l);
          const u = fract(Math.atan2(d[0], d[2]) / TAU), v = 0.5 + Math.sign(l) * (a < 0.5 ? a * 0.8 : 0.4 + (a - 0.5) * 0.2);
          const x = Math.min(VW - 1, Math.floor(u * VW)), y = Math.max(0, Math.min(VH - 1, Math.floor(v * VH)));
          const t_ = T && T.length ? T[(y * VW + x) * 4] : 1;
          st_.b *= 0.12 + 0.88 * (Number.isFinite(t_) ? t_ : 1);
        }
      }

      const streaks = (() => {
        const r = FX.rng(5150), out = [], count = ctx.pick({ low: 220, medium: 320, high: 430, ultra: 560 });
        for (let i = 0; i < count; i++) {
          const ang = 0.05 + 0.85 * Math.pow(r(), 1.05);
          const phi = r() * TAU;
          const d = v3.norm(v3.add(JD, v3.scale(v3.add(v3.scale(J1, Math.cos(phi)), v3.scale(J2, Math.sin(phi))), Math.tan(ang))));
          const k = r();
          const tint = k < 0.55 ? [0.5, 0.7, 1.2] : k < 0.9 ? [0.9, 0.96, 1.1] : [1.12, 0.86, 0.68];
          const quarter = 0.2 + 1.5 * smoothstep(-0.3, 0.35, FX.noise1(phi * 2.3, 29));
          const near = Math.exp(-ang * ang * 9);
          const hollow = 0.03 + 0.09 * Math.max(0, 0.5 + FX.noise1(phi * 3.1, 17));
          out.push({ d, ang, near, hollow, tint, b: (0.006 + 2.6 * Math.pow(r(), 7)) * quarter * Math.exp(-ang * ang * 10), width: 0.12 + 0.75 * Math.pow(r(), 4), len: 0.25 + 1.7 * Math.pow(r(), 2.2), born: 0.09 * sat(ang / 0.8) + 0.07 * r() * r(), stop: 0.12 + 0.2 * r() });
        }
        return out;
      })();

      const starVis = (eye, d) => {
        const oc = v3.sub(eye, PC), b = v3.dot(oc, d);
        if (b >= 0) return 1;
        const h = Math.sqrt(Math.max(0, v3.dot(oc, oc) - b * b)) - PR;
        return h <= 0 ? 0 : smoothstep(5, 48, h);
      };

      function pushStars(f, t) {
        stars.clear();
        streakN = 0;
        const { geo, fade, drain } = streakAt(t), eye = f.camera.eye;
        const px = 430 / f.camera.pixelScale;
        const camUp = v3.cross(f.camera.right, f.camera.forward);
        const w = (TAU * t) / DUR;
        const preK = smoothstep(T_JUMP, T_JUMP + 0.14, t);
        for (const s of starList) {
          const d = s.d;
          if (v3.dot(d, f.camera.forward) < 0.5) continue;
          const vis = starVis(eye, d);
          if (vis <= 0.01) continue;
          const c = v3.dot(d, JD);
          const ang = Math.acos(Math.max(-1, Math.min(1, c)));
          let delta = 0;
          if (geo > 0.001) delta = Math.min(geo * s.reach * ((0.012 + 0.34 * Math.sin(Math.min(ang, 1.6))) * Math.exp(-ang * ang * 3.0) * 0.16 * (1 - preK) * (1 - smoothstep(0.22, 0.42, ang)) + 0.11 * preK * geo * Math.sin(Math.min(ang, 1.5))), ang * s.stop);
          const tw = 1 + 0.12 * Math.sin(s.f * 6 * w + s.ph);
          const give = geo > 0.001 ? 1 - 0.92 * preK * Math.min(1, fade * 1.4) * (1 - smoothstep(0.08, 0.3, ang)) : 1;
          const gain = s.b * vis * tw * give;
          if (gain <= 0.002) continue;
          const a = v3.add(eye, v3.scale(d, 430));
          let rest = 1;
          const drawnOut = t < 5.95 ? 1 : smoothstep(0.02, 0.6, fade);
          if (delta > 0.0004 && drawnOut > 0.01 && (preK > 0.5 || ang < 0.6)) {
            const side = v3.norm(v3.sub(JD, v3.scale(d, c)));
            const along = (u) => v3.add(eye, v3.scale(v3.add(v3.scale(d, Math.cos(delta * u)), v3.scale(side, Math.sin(delta * u))), 430));
            const gs = gain * drawnOut * (1 - 0.75 * smoothstep(0.45, 0.8, ang)), col = [lerp(s.tint[0], 0.55, 0.3) * gs, lerp(s.tint[1], 0.75, 0.3) * gs, lerp(s.tint[2], 1.15, 0.3) * gs];
            const thinK = 1 - 0.55 * preK;
            let prev = a, pr = 0.3;
            for (let j = 1; j <= 7; j++) {
              const u = j / 7, q = along(u), r = 0.3 + 0.7 * u, kk = (0.03 + 0.97 * Math.pow((j - 0.5) / 7, 1.6)) * thinK;
              stars.push(prev, q, s.size * px * pr * thinK, s.size * px * r * thinK, [col[0] * kk, col[1] * kk, col[2] * kk], 2.2);
              prev = q; pr = r;
            }
            rest = 1 - drawnOut;
          }
          if (rest > 0.01) {
            const g = gain * rest * 0.55, sz = s.size * px, col = [s.tint[0] * g, s.tint[1] * g, s.tint[2] * g], halo = s.b > 0.7 ? 5 : 0;
            stars.push(a, v3.add(a, v3.scale(f.camera.right, sz * 0.02)), sz, sz, col, halo);
            stars.push(a, v3.add(a, v3.scale(camUp, sz * 0.02)), sz, sz, col, halo);
          }
        }
        const since = t - (T_JUMP - 0.02);
        if (since <= 0 || geo <= 0.001) return;
        const pull = Math.pow(sat(geo), 1.5);
        for (const s of streaks) {
          const go = smoothstep(s.born, s.born + 0.05, since);
          if (go <= 0) continue;
          const vis = starVis(eye, s.d);
          if (vis <= 0.01) continue;
          const delta = Math.min(sat(pull * (1 + 1.4 * s.near)) * s.len * (0.02 + 0.55 * Math.sin(s.ang)) * (1 + 0.3 * s.near), s.ang * s.stop);
          if (delta < 0.0006) continue;
          const c = v3.dot(s.d, JD), side = v3.norm(v3.sub(JD, v3.scale(s.d, c)));
          const along = (u) => v3.add(eye, v3.scale(v3.add(v3.scale(s.d, Math.cos(delta * u)), v3.scale(side, Math.sin(delta * u))), 430));
          const lenPx = delta * f.camera.pixelScale;
          const g = s.b * vis * go * Math.pow(fade, 1.4) * Math.exp(-Math.max(0, since - 0.08) / 0.15) * 1.6 / (1 + lenPx / 420) * (0.25 + 0.75 * smoothstep(0.05, 0.5, pull * (1 + 2 * s.near))) * smoothstep(s.hollow * 0.5, s.hollow * 2.2, s.ang);
          const col = [s.tint[0] * g, s.tint[1] * g, s.tint[2] * g];
          const wide = s.width * px;
          const dr = drain * 0.6;
          if (streakN < STREAK_MAX) {
            const p0 = along(dr), p1 = along(1), o = streakN++ * 12;
            streakData.set([p0[0], p0[1], p0[2], wide, p1[0], p1[1], p1[2], 0, col[0], col[1], col[2], 0], o);
          }
        }
      }

      const arcPath = (a, b, coarse, fine, jag, bow, levels = 6) => {
        const rc = FX.rng(coarse), rf = FX.rng(fine);
        let pts = [a, b];
        let amp = v3.len(v3.sub(b, a)) * jag;
        for (let level = 0; level < levels; level++) {
          const r = level < 3 ? rc : rf;
          const next = [pts[0]];
          for (let i = 1; i < pts.length; i++) {
            const m = v3.scale(v3.add(pts[i - 1], pts[i]), 0.5);
            if (level === 0 && bow) { m[0] += bow[0]; m[1] += bow[1]; m[2] += bow[2]; }
            next.push([m[0] + (r() - 0.5) * amp, m[1] + (r() - 0.5) * amp, m[2] + (r() - 0.5) * amp], pts[i]);
          }
          pts = next;
          amp *= level < 2 ? 0.55 : 0.52;
        }
        return pts;
      };
      const drawArc = (w, width, k, seed, twigs = 9) => {
        const n = w.length - 1;
        let w0 = width * 0.7;
        for (let i = 1; i <= n; i++) {
          const u = i / n, taper = 0.6 + 1.5 * sq(Math.max(0, 1 - 2.2 * u)) + 0.6 * sq(Math.max(0, (u - 0.7) / 0.3));
          const w1 = width * taper * (0.32 + 1.15 * Math.abs(FX.noise1(i * 0.21, seed & 1023)));
          const m = sat(0.5 + 1.2 * FX.noise1(i * 0.13 + 3.7, (seed & 511) + 7));
          const q = k * (0.3 + 1.5 * m * m);
          fxs.push(w[i - 1], w[i], w0, w1, [3.4 * q, 3.7 * q, 6.2 * q], 1.6);
          if (i % 2 === 0) fxs.push(w[i - 2], w[i], w0 * 3.6, w1 * 3.6, [0.3 * q, 0.1 * q, 0.85 * q], 2);
          w0 = w1;
        }
        const r = FX.rng((seed * 7 + 3) >>> 0), L = v3.len(v3.sub(w[n], w[0]));
        for (let j = 0; j < twigs; j++) {
          const at = 1 + Math.floor(r() * (n - 3)), from = w[at], ahead = v3.norm(v3.sub(w[Math.min(n, at + 3)], from));
          const d = v3.norm(v3.add(ahead, v3.scale([r() - 0.5, r() - 0.5, r() - 0.5], 2.6)));
          const long = r() < 0.3 ? 2.2 : 1;
          const tw = arcPath(from, v3.add(from, v3.scale(d, L * (0.03 + 0.09 * r()) * long)), (seed + 71 * j) >>> 0, (seed * 13 + j) >>> 0, 0.46, null, 3);
          for (let i = 1; i < tw.length; i++) {
            const kk = k * 0.5 * (1 - 0.92 * (i / tw.length)) * (0.4 + r());
            fxs.push(tw[i - 1], tw[i], width * 0.34, width * 0.2, [1.8 * kk, 2.3 * kk, 5.8 * kk], 1);
          }
        }
      };
      const footpoint = (p, k, seed) => {
        const r = FX.rng(seed);
        const q = v3.add(p, [(r() - 0.5) * 0.02, (r() - 0.5) * 0.02, (r() - 0.5) * 0.02]);
        fxs.push(q, v3.add(q, [0.003, 0, 0]), 0.012 + 0.012 * r(), 0.012, [3.5 * k, 4.2 * k, 8.0 * k], 4);
      };
      const boltW = (a, b, seed, width, col, jag, bow = null, forks = 2, die = 0.8) => {
        const fine = seed * 7 + 1, len = v3.len(v3.sub(b, a));
        const pts = arcPath(a, b, seed, fine, jag * (0.45 + 0.55 * smoothstep(0.2, 1.4, len)), bow, len > 1.1 ? 5 : len > 0.5 ? 4 : 3);
        const n = pts.length - 1;
        for (let i = 1; i <= n; i++) {
          const u = (i - 0.5) / n, live = (0.4 + 1.3 * Math.abs(FX.noise1(i * 0.37 + seed * 0.13, 31))) * (1 - die * smoothstep(0.45, 1.0, u));
          const w = width * (0.35 + 0.68 * live) * (1.55 - 1.25 * u);
          const hard = col[2] * 0.12;
          fxs.push(pts[i - 1], pts[i], w, w, [(col[0] + hard) * live, (col[1] + hard * 0.6) * live, col[2] * live], 3);
          if (i % 2 === 0) fxs.push(pts[i - 2], pts[i], w * 4.0, w * 4.0, [col[0] * 0.07 * live, col[1] * 0.05 * live, col[2] * 0.12 * live], 2.5);
          if (i % 4 === 0) fxs.push(pts[i - 4], pts[i], width * 17, width * 17, [col[0] * 0.01 * live, col[1] * 0.009 * live, col[2] * 0.02 * live], 1);
        }
        const r = FX.rng(seed * 3 + 5);
        for (let j = 0; j < forks && len > 0.6; j++) {
          const at = 2 + Math.floor(r() * (n * 0.6)), from = pts[at], ahead = v3.norm(v3.sub(pts[Math.min(n, at + 4)], from));
          const d = v3.norm(v3.add(ahead, v3.scale([r() - 0.5, r() - 0.5, r() - 0.5], 1.8)));
          const tw = arcPath(from, v3.add(from, v3.scale(d, len * (0.1 + 0.22 * r()))), seed + 101 + j, fine + j, jag, null, 3);
          for (let i = 1; i < tw.length; i++) {
            const k = 0.55 * (1 - 0.85 * (i / tw.length));
            fxs.push(tw[i - 1], tw[i], width * 0.45, width * 0.4, [col[0] * k, col[1] * k, col[2] * k], 3);
          }
        }
      };

      const HW = [[-3.3, 0.7], [-2.95, 0.86], [-1.62, 0.84], [-1.38, 0.54], [0.18, 0.54], [0.46, 0.78], [1.85, 0.73], [2.25, 0.52], [3.55, 0.42], [4.3, 0.25], [4.72, 0.11]];
      const hullHalf = (z) => {
        let i = 0;
        while (i < HW.length - 2 && z > HW[i + 1][0]) i++;
        const [z0, w0] = HW[i], [z1, w1] = HW[i + 1];
        return lerp(w0, w1, sat((z - z0) / (z1 - z0)));
      };
      const onHull = (sx, z, v) => [sx * (hullHalf(z) + 0.004), lerp(-0.13, 0.1, v), z];
      const onRail = (sx, z, ang) => [sx * 1.75 + Math.cos(ang) * 0.352, 0.16 + Math.sin(ang) * 0.37, z];

      const arcList = [];
      let arcT = 0;
      function planArcs(t, charge) {
        arcList.length = 0;
        arcT = t;
        if (charge < 0.1 || t >= T_JUMP || breathAt(t) > 0.35) return;
        const strength = smoothstep(0.08, 0.95, charge);
        const fine = Math.floor(t * 480);
        for (let i = 0; i < 12; i++) {
          const x = (t + i * 0.0103) * 20, k = Math.floor(x), age = x - k;
          const r = FX.rng(k * 131 + i * 17 + 5);
          if (r() > 0.1 + 0.72 * strength * strength) continue;
          const sx = r() < 0.6 ? -1 : 1;
          const za = -3.4 + r() * 3.7;
          let kind = r();
          if (kind >= 0.8 && i !== 4) kind = 0.48 + (kind - 0.8);
          let a, b, jag = 0.24, bow = null;
          const inner = sx > 0 ? Math.PI : 0;
          if (kind < 0.48) {
            a = onRail(sx, za, inner + (r() - 0.5) * 1.6);
            b = onHull(sx, Math.max(-3.2, Math.min(2.2, za + (r() - 0.5) * 1.2)), r());
          } else if (kind < 0.8) {
            const ang = (r() < 0.6 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 1.6 + (sx > 0 ? -0.4 : 0.4);
            a = onRail(sx, za, ang);
            const z2 = Math.min(0.75, za + 0.5 + r() * 1.2);
            b = onRail(sx, z2, ang + (r() - 0.5) * 0.7);
            bow = [Math.cos(ang) * 0.16, Math.sin(ang) * 0.17, 0];
            jag = 0.17;
          } else {
            a = [sx * 0.02, 0, 4.75 + r() * 0.75];
            b = [sx * 1.75 - sx * (0.14 + r() * 0.05), 0.16 + (r() - 0.5) * 0.22, 0.81];
            bow = [sx * (0.3 + 0.3 * r()), 0.14 + 0.28 * r(), 0];
            jag = 0.34;
          }
          const flick = (1.25 - 0.75 * age) * (0.45 + 0.9 * Math.abs(FX.noise1(t * 190 + i * 7.3, 5))) * strength * (kind >= 0.8 ? 0.55 : 1);
          const forkAt = r() < 0.55 ? 0.3 + 0.4 * r() : -1;
          arcList.push({ a, b, jag, bow, coarse: k * 733 + i * 31, fine: fine * 977 + i * 13, flick, forkAt, sx });
        }
      }
      function pushArcs(st) {
        for (const q of arcList) {
          const pts = arcPath(q.a, q.b, q.coarse, q.fine, q.jag, q.bow);
          const w = pts.map((p) => toWorld(st, p));
          drawArc(w, 0.0105 * (0.9 + 0.45 * smoothstep(2.0, T_FULL, arcT)), q.flick * 1.5, q.coarse);
          footpoint(w[0], q.flick * 0.8, q.fine + 1);
          footpoint(w[w.length - 1], q.flick * 0.8, q.fine + 2);
          if (q.forkAt > 0) {
            const from = pts[Math.floor((pts.length - 1) * q.forkAt)], r = FX.rng(q.coarse * 3 + 11);
            const z = Math.max(-3.2, Math.min(2.2, from[2] + (r() - 0.5) * 1.4));
            const to = Math.abs(from[0]) < 1.25 ? onHull(q.sx, z, r()) : onRail(q.sx, z, (q.sx > 0 ? Math.PI : 0) + (r() - 0.5) * 2.2);
            if (v3.len(v3.sub(to, from)) < 1.25) {
              const br = arcPath(from, to, q.coarse * 5 + 3, q.fine * 3 + 1, 0.3).map((p) => toWorld(st, p));
              drawArc(br, 0.007, q.flick * 0.7, q.fine);
              footpoint(br[br.length - 1], q.flick * 0.45, q.fine + 3);
            }
          }
        }
      }

      const CORONA = [[0, 0, 5.52, 1.0], [0, 1.43, -2.35, 0.75], [1.95, 1.06, -4.0, 0.65], [-1.95, 1.06, -4.0, 0.65], [0.22, 1.21, -2.9, 0.55], [-0.22, 1.06, -2.82, 0.5]];
      function pushCorona(st, t, charge) {
        const k = smoothstep(0.35, 1.0, charge) * (1 - smoothstep(T_JUMP - 0.04, T_JUMP + 0.02, t)) * (1 - 0.7 * breathAt(t));
        if (k <= 0.01 || t >= T_JUMP + 0.1) return;
        const tick = Math.floor(t * 240);
        for (let i = 0; i < CORONA.length; i++) {
          const [x, y, z, amp] = CORONA[i];
          const root = toWorld(st, [x, y, z]);
          for (let j = 0; j < 4; j++) {
            const r = FX.rng(tick * 67 + i * 13 + j * 5 + 1);
            if (r() > 0.3 + 0.6 * k) continue;
            const dir = v3.norm([(r() - 0.5) * 1.4 + x * 0.3, r() * 1.2 + (y - 0.3) * 0.4, (r() - 0.5) * 1.4 + (z > 4 ? 0.9 : -0.2)]);
            const L = (0.04 + 0.22 * r() * r()) * amp * (0.5 + 0.5 * k);
            const tip = toWorld(st, [x + dir[0] * L, y + dir[1] * L, z + dir[2] * L]);
            const pts = arcPath(root, tip, tick * 31 + i * 7 + j, tick * 57 + j, 0.5, null, 3);
            const b = k * amp * (0.4 + 0.8 * r());
            for (let s = 1; s < pts.length; s++) {
              const taper = 1 - s / pts.length;
              fxs.push(pts[s - 1], pts[s], 0.0022 * taper + 0.0006, 0.002 * taper + 0.0004, [0.9 * b * taper, 0.55 * b * taper, 2.8 * b * taper], 3);
            }
          }
          fxs.push(root, v3.add(root, [0.003, 0, 0]), 0.018, 0.018, [0.25 * k * amp, 0.16 * k * amp, 0.9 * k * amp], 5);
        }
      }

      const fieldLines = (() => {
        const r = FX.rng(7001), out = [];
        for (const sx of [-1, 1]) for (let i = 0; i < 15; i++) {
          out.push({
            sx, a: ((i + 0.8 * r()) / 15) * TAU, R: (sx < 0 ? 0.7 : 0.55) + (sx < 0 ? 1.1 : 0.8) * Math.pow(r(), 0.8),
            L: 1.6 + 2.6 * r() * r(), ph: r(), rate: 0.75 + 0.5 * r(), lit: 0.55 + 0.75 * r() * r(), tw: 0.8 + 0.9 * r(), seed: Math.floor(r() * 997),
          });
        }
        return out;
      })();
      const phaseAt = (t) => { const u = Math.max(0, t - T_CHG); return 0.42 * u + 0.07 * u * u; };
      function pushIntake(st, t, charge) {
        if (t >= T_JUMP && t < T_ARR) return;
        const start = smoothstep(0.25, 1.3, t) * (t < T_ARR ? 1 : 0);
        if (charge <= 0.004 && start <= 0.01) return;
        const T_LAST = 5.22, late = Math.max(0, t - T_LAST);
        const flow = phaseAt(Math.min(t, T_LAST)) + 3.0 * late;
        const tail = sat(late / 0.25);
        const power = Math.min(1, charge * 1.5 + 0.5 * start) * (0.55 + 0.45 * Math.max(charge, 0.4 * start)) * (1 - 0.9 * breathAt(t));
        const onLine = (l, q) => {
          const k = 1 - sat(q), rad = 0.04 + l.R * Math.pow(k, 2.0);
          const u = q * 3.6 - flow * l.rate * 2.2;
          const ang = l.a + l.sx * (l.tw * q * q * 1.6 + 0.18 * FX.noise1(u * 0.6 + l.seed, 5));
          const wob = 0.05 * k * (0.4 + k) + 0.004;
          const jx = FX.noise1(u * 1.7 + l.seed * 0.37, 91) * wob, jy = FX.noise1(u * 1.7 + l.seed * 0.71, 92) * wob;
          return toWorld(st, [l.sx * 1.75 + Math.cos(ang) * rad + jx, 0.16 + Math.sin(ang) * rad + jy, 0.86 + l.L * Math.pow(k, 1.2)]);
        };
        if (power > 0.004) for (let li = 0; li < fieldLines.length; li++) {
          const l = fieldLines[li];
          const N = 22, q0 = 0.02 + 0.98 * tail;
          if (q0 >= 0.985) continue;
          let p0 = onLine(l, q0), prevB = 0, prevR = 0.012;
          const cyc = flow * l.rate * 0.85 + l.ph, kq = 0.12 + 0.95 * Math.pow(cyc - Math.floor(cyc), 2.1);
          for (let j = 1; j <= N; j++) {
            const q = q0 + (1 - q0) * (j / N), p1 = onLine(l, q);
            const env = smoothstep(q0, q0 + 0.55, q) * q * q * (1 - 0.45 * smoothstep(0.94, 1.0, q));
            const knot = Math.exp(-sq((q - kq) / (q < kq ? 0.3 : 0.1))) * smoothstep(q0, q0 + 0.25, q);
            const rag = 0.65 + 0.7 * Math.abs(FX.noise1(q * 5 - flow * l.rate * 3 + l.seed, 33));
            const b = power * l.lit * (env * 0.5 + 1.25 * knot * (0.2 + 0.8 * q)) * (0.6 + 0.4 * rag);
            const rad = (0.007 + 0.017 * q) * (0.85 + 0.35 * knot);
            const hot = smoothstep(0.45, 1.0, q);
            const col = [lerp(0.07, 0.42, hot), lerp(0.25, 0.95, hot), lerp(0.95, 1.8, hot)];
            if (b + prevB > 0.006) {
              const k = 0.5 * (b + prevB);
              fxs.push(p0, p1, prevR * 0.7, rad * 0.7, [col[0] * k * 0.4, col[1] * k * 0.4, col[2] * k * 0.4], 1.5);
              fxs.push(p0, p1, prevR * 5, rad * 5, [col[0] * k * 0.034, col[1] * k * 0.034, col[2] * k * 0.034], 0);
            }
            p0 = p1; prevB = b; prevR = rad;
          }
          for (let n = 0; n < 4; n++) {
            const seed = FX.rng(li * 977 + n * 131 + 5);
            const at = l.ph + flow * l.rate * 0.9 + (n + 0.8 * seed()) / 4, cyc = Math.floor(at), u = at - cyc;
            if (u < q0 || (late > 0 && cyc > Math.floor(l.ph + phaseAt(T_LAST) * l.rate * 0.9 + (n + 0.4) / 4))) continue;
            const g = FX.rng(cyc * 4099 + li * 131 + n * 7);
            const q = Math.pow(u, 1.35), w = dirToWorld(st, [(g() - 0.5) * 0.22 * (1 - q), (g() - 0.5) * 0.22 * (1 - q), (g() - 0.5) * 0.3]);
            const tw = Math.pow(0.5 + 0.5 * Math.sin(g() * 100 + t * (11 + 19 * g())), 4);
            const b = power * tw * smoothstep(0.05, 0.3, u) * (0.3 + 1.2 * q * q) * 0.35;
            if (b <= 0.01) continue;
            const p = v3.add(onLine(l, q), w), r = 0.0036 + 0.0046 * g() * g();
            fxs.push(p, v3.add(p, v3.scale(FWD, -0.012)), r, r, [0.5 * b, 0.8 * b, 1.5 * b], 2);
          }
        }
        const pool = Math.max(charge, 0.55 * fillAt(t) * start, 0.35 * start) * (1 - smoothstep(T_JUMP - 0.02, T_JUMP + 0.04, t)) * (1 - breathAt(t));
        const gulp = Math.exp(-sq((t - 5.475) / 0.035));
        if (pool > 0.01 || gulp > 0.02) for (const sx of [-1, 1]) {
          const a = toWorld(st, [sx * 1.75, 0.16, 0.9]);
          const w = pool * (0.86 + 0.09 * Math.sin(t * 29 + sx) + 0.08 * FX.noise1(t * 13 + sx, 61));
          fxs.push(a, toWorld(st, [sx * 1.75, 0.16, 1.02]), 0.17, 0.12, [0.03 * w, 0.095 * w, 0.36 * w], 0);
          fxs.push(toWorld(st, [sx * 1.75, 0.16, 0.92]), toWorld(st, [sx * 1.75, 0.16, 1.02]), 0.38, 0.3, [0.016 * w, 0.05 * w, 0.2 * w], 0);
          fxs.push(a, toWorld(st, [sx * 1.75, 0.16, 0.99]), 0.12, 0.095, [0.15 * w, 0.46 * w, 1.45 * w], 0);
          fxs.push(a, toWorld(st, [sx * 1.75, 0.16, 0.98]), 0.065, 0.045, [1.2 * w, 2.3 * w, 4.0 * w], 3);
          if (gulp > 0.02) fxs.push(a, toWorld(st, [sx * 1.75, 0.16, 1.05]), 0.14, 0.09, [0.9 * gulp, 1.9 * gulp, 4.2 * gulp], 4);
        }
        const k = smoothstep(0.18, 1, charge) * (0.7 + 0.3 * Math.sin(t * 47)) * (1 - smoothstep(T_JUMP, T_JUMP + 0.04, t));
        const tip = toWorld(st, [0, 0, 5.53]);
        fxs.push(tip, v3.add(tip, v3.scale(FWD, 0.02)), 0.016, 0.014, [0.5 * k, 1.0 * k, 3.0 * k], 10);
      }

      const SMEAR = [[0, 0.04, -4.05, 1.0], [1.75, 0.16, -4.22, 0.8], [-1.75, 0.16, -4.22, 0.8], [0.58, -0.3, -3.9, 0.5], [-0.58, -0.3, -3.9, 0.5]];
      function pushSmear(st, t, eye) {
        const tau = t - T_JUMP;
        if (tau < 0.04 || tau > 0.44) return;
        const was = shipAt(t - 1 / 30);
        for (const [x, y, z, w] of SMEAR) {
          const a = toWorld(was, [x, y, z]), b = toWorld(st, [x, y, z]);
          const k = w * smoothstep(0.12, 2.2, v3.len(v3.sub(b, a))) * smoothstep(0.2, 0.3, tau);
          if (k <= 0.01) continue;
          let prev = a;
          for (let j = 1; j <= 10; j++) {
            const h = j / 10, p = v3.lerp(a, b, h), px = v3.len(v3.sub(p, eye)) / 1000;
            const q = k * Math.pow(h - 0.05, 2.2);
            const r = Math.max(0.02 * w * h, 1.3 * px);
            fxs.push(prev, p, r, r, [0.3 * q, 0.62 * q, 1.6 * q], 3.5);
            prev = p;
          }
        }
      }

      const spray = Array.from({ length: ctx.pick({ low: 36, medium: 54, high: 80, ultra: 100 }) }, (_, i) => {
        const r = FX.rng(8800 + i * 17);
        const e = [[0, 0.04, -4.1], [0.58, -0.3, -3.95], [-0.58, -0.3, -3.95], [1.75, 0.16, -4.25], [-1.75, 0.16, -4.25]][Math.floor(r() * 5)];
        const from = [e[0] + (r() - 0.5) * 0.3, e[1] + (r() - 0.5) * 0.3, e[2] - r() * r() * 1.2];
        const speed = 2.5 + 22 * Math.pow(r(), 3), a = r() * TAU, cone = (0.08 + 0.5 * r() * r()) * speed;
        const v = [Math.cos(a) * cone + e[0] * 0.4, Math.sin(a) * cone + e[1] * 0.4, -speed];
        return { from, born: r() * r() * 0.14, v, life: 0.05 + 0.1 * r(), w: Math.pow(r(), 4), hot: r() };
      });
      function pushSpray(t) {
        const since = t - T_JUMP;
        if (since <= 0 || since > 0.4) return;
        const root = shipAt(T_JUMP);
        for (const s of spray) {
          const age = since - s.born;
          if (age <= 0 || age >= s.life) continue;
          const at = (a) => toWorld(root, [s.from[0] + s.v[0] * a, s.from[1] + s.v[1] * a, s.from[2] + s.v[2] * a]);
          const u = age / s.life, b = (1 - u) * (1 - u) * (0.25 + 4.0 * s.w);
          const c = s.hot < 0.7 ? [0.45 * b, 0.82 * b, 1.9 * b] : [1.2 * b, 1.25 * b, 1.6 * b];
          fxs.push(at(Math.max(0, age - 1 / 160)), at(age), 0.0008, 0.0018 + 0.012 * s.w, c, 3);
        }
      }

      const embers = Array.from({ length: ctx.pick({ low: 50, medium: 85, high: 130, ultra: 180 }) }, (_, i) => {
        const r = FX.rng(31007 + i * 7);
        const s = Math.pow(r(), 2.1) * 95 - 1.5;
        const a = r() * TAU, sp = 0.1 + Math.pow(r(), 3) * 2.6;
        return { s, a, sp, born: 0.02 + r() * 0.35, life: 0.35 + r() * r() * 2.2, w: Math.pow(r(), 5), tw: 14 + r() * 30, ph: r() * TAU, along: (r() - 0.35) * 2.2, hot: r() };
      });
      function pushEmbers(t) {
        const since = t - (T_JUMP + 0.12);
        if (since <= 0 || t > 7.45) return;
        const out = 1 - smoothstep(6.6, 7.45, t);
        for (const e of embers) {
          const age = since - e.born;
          if (age <= 0 || age >= e.life) continue;
          const ax = braidAt(9, Math.max(-2.4, e.s + 3)), ang = e.a + 0.55 * e.s;
          const cx = Math.cos(ang), cy = Math.sin(ang), r0 = 0.5 * ax[2];
          const pos = (q) => onWake(e.s + 3 + e.along * q, ax[0] + cx * (r0 + e.sp * q), ax[1] + cy * (r0 + e.sp * q));
          const u = age / e.life;
          const tw = 0.7 + 0.3 * Math.sin(age * e.tw + e.ph);
          const b = (1 - u) * (1 - u) * (1 - u) * tw * out * (0.8 + 9.0 * e.w);
          const cool = smoothstep(0.0, 0.7, u);
          const c = e.hot < 0.75 ? [lerp(0.6, 0.42, cool) * b, lerp(0.95, 0.3, cool) * b, lerp(1.7, 1.3, cool) * b] : [1.4 * b, lerp(1.3, 0.8, cool) * b, lerp(1.25, 0.7, cool) * b];
          const r = 0.0016 + 0.012 * e.w;
          fxs.push(pos(Math.max(0, age - 1 / 160)), pos(age), r * 0.7, r, c, 3);
        }
      }

      const braidData = new Float32Array(BRAID_N * 10 * 4);
      const braidTex = G.tex2D(BRAID_N, 10, { format: 'rgba16f', filter: 'linear' });
      const wakeA = v3.sub(S0, v3.scale(FWD, 3.0));
      const N1 = FX.noise1;
      function braidBuild(since, head, tail) {
        for (let i = 0; i < BRAID_N; i++) {
          const u = i / (BRAID_N - 1), s = -2.5 + BRAID_SPAN * u * u;
          const age = Math.max(since - (s / JDIST) * 0.3, 0);
          const far = smoothstep(12, 46, s);
          const R = (0.28 + 0.62 * age) * (0.9 + 0.22 * (1 - far) * N1(s * 0.21 - age * 0.3, 201)) * (1 + 0.5 * smoothstep(40, JDIST, s))
            * (1 - 0.5 * smoothstep(8, 45, s) * smoothstep(0.4, 1.4, age));
          const drift = 0.03 + 0.13 * age;
          const axX = drift * (Math.sin(s * 0.19 + age * 0.45 + 1) + 0.6 * N1(s * 0.33 + age * 0.3, 202)) + 0.26 * age * (1 - far) * N1(s * 0.37 + 11.0, 400);
          const axY = drift * (Math.sin(s * 0.17 + age * 0.4 + 4) + 0.6 * N1(s * 0.31 - age * 0.25, 203)) + 0.26 * age * (1 - far) * N1(s * 0.37 + 23.0, 401)
            + 0.3 * age * (1 - smoothstep(0, 30, s));
          const near = 1 - smoothstep(14, 40, s);
          const hole = lerp(smoothstep(-1.1 + 0.34 * age, -0.45 + 0.34 * age, N1(s * 0.23 - age * 0.4, 204) + 0.45 * near * N1(s * 0.71 - age * 0.9, 205)), 0.75, smoothstep(8, 24, s));
          const knots = smoothstep(-0.1, 0.55, N1(s * 0.62 - age * 0.25, 350) + 0.45 * near * N1(s * 1.7, 351));
          const env = hole * smoothstep(-2.5, 0.8, s)
            * (1 - smoothstep(0.22, 0.72, age) * (1 - smoothstep(1, 13, s)))
            * (1 - smoothstep(head - tail, head, s))
            * lerp(1, 0.07, smoothstep(8, 80, s) * smoothstep(0.1, 0.8, age))
            * lerp(1, 0.3 + 1.25 * knots, smoothstep(0.12, 0.75, age) * (1 - 0.6 * far))
            * (0.85 * Math.exp(-age * 2.4) + 0.75 * Math.exp(-age * 0.95));
          braidData.set([axX, axY, R, env], (9 * BRAID_N + i) * 4);
          const twist = 0.25 * s + 3.0 * (1 - Math.exp(-Math.max(s, 0) / 14)) + 1.4 * N1(s * 0.13 - age * 0.2, 206);
          const pinch = smoothstep(-0.45, 0.45, N1(s * 0.3 - age * 0.7, 207) + 0.35 * N1(s * 0.83 - age * 1.3, 208));
          for (let k = 0; k < 3; k++) {
            const ang = k * 2.0944 + twist + 0.9 * N1(s * 0.19 + age * 0.35, 210 + k);
            const coil = 1 - 0.8 * smoothstep(9, 30, s) - 0.55 * smoothstep(0.9, 2.0, age) * smoothstep(2, 9, s);
            const rho = R * (0.08 + 0.42 * pinch * (0.8 + 0.4 * N1(s * 0.37, 213 + k))) * Math.max(0.12, coil) * (1 - 0.7 * far);
            const turbX = (1 - 0.75 * far) * 0.4 * R * N1(s * 0.27 + age * 0.45, 216 + k) + near * 0.2 * R * N1(s * 0.95 + age * 1.3, 219 + k);
            const turbY = (1 - 0.75 * far) * 0.4 * R * N1(s * 0.27 + age * 0.45, 222 + k) + near * 0.2 * R * N1(s * 0.95 + age * 1.3, 225 + k);
            const cx = axX + Math.cos(ang) * rho + turbX, cy = axY + Math.sin(ang) * rho + turbY;
            for (let j = 0; j < 3; j++) {
              const id = k * 3 + j;
              const pa = j * 2.094 + s * 1.9 + 2.6 * N1(s * 0.55 + age * 0.8, 230 + id);
              const sr = R * (0.05 + 0.14 * Math.abs(N1(s * 0.43 - age * 0.8, 240 + id))) * (1 + 1.1 * age);
              const x = cx + Math.cos(pa) * sr;
              const y = cy + Math.sin(pa) * sr;
              const dn = N1(s * 0.17 - age * 0.55, 270 + id) + 0.55 * near * N1(s * 0.58 - age * 1.0, 280 + id);
              const th = -1.05 + 0.42 * Math.min(age, 3.0) + 0.55 * smoothstep(1.0, 2.2, age) + (j ? 0.14 : 0);
              const alive = smoothstep(th, th + 0.45, dn);
              const knot = near * Math.max(0, N1(s * 0.66 - age * 3.0, 290 + id));
              const chop = smoothstep(-1.25 + 0.95 * age, -0.75 + 0.95 * age, (1 - far) * N1(s * 1.25 - age * 1.1, 320 + id) + 0.35 * N1(s * 0.45, 330 + id) + 0.45);
              const fleck = 0.65 + 0.7 * lerp(Math.abs(N1(s * 1.9 - age * 4.0, 340 + id)), 0.5, far);
              const strength = [1.0, 0.55, 0.34][j] * alive * chop * fleck * (0.95 + 0.25 * knot * knot) * (1 + 1.0 * Math.exp(-age * 2.5) * (j ? 0 : 1));
              const tube = R * [0.085, 0.056, 0.042][j] * (0.3 + 0.7 * Math.sqrt(alive));
              braidData.set([x, y, tube, strength], (id * BRAID_N + i) * 4);
            }
          }
        }
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, braidTex.tex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BRAID_N, 10, gl.RGBA, gl.FLOAT, braidData);
      }
      const ageTint = (a) => {
        const stops = [[0, 0.86, 0.92, 1.0], [0.3, 0.24, 0.52, 1.0], [0.9, 0.42, 0.22, 0.95], [2.0, 0.16, 0.08, 0.42]];
        let i = 0;
        while (i < stops.length - 2 && a > stops[i + 1][0]) i++;
        const u = sat((a - stops[i][0]) / (stops[i + 1][0] - stops[i][0]));
        return [lerp(stops[i][1], stops[i + 1][1], u), lerp(stops[i][2], stops[i + 1][2], u), lerp(stops[i][3], stops[i + 1][3], u)];
      };
      const braidAt = (row, s) => {
        const u = Math.sqrt(Math.max(0, s + 2.5) / BRAID_SPAN) * (BRAID_N - 1);
        const i = Math.min(BRAID_N - 2, Math.floor(u)), f = u - i, a = (row * BRAID_N + i) * 4, b = a + 4;
        const d = braidData;
        return [d[a] + (d[b] - d[a]) * f, d[a + 1] + (d[b + 1] - d[a + 1]) * f, d[a + 2] + (d[b + 2] - d[a + 2]) * f, d[a + 3] + (d[b + 3] - d[a + 3]) * f];
      };
      const E1 = v3.norm(v3.cross(FWD, [0, 1, 0])), E2 = v3.cross(E1, FWD);
      const onWake = (s, x, y) => [
        wakeA[0] + FWD[0] * s + E1[0] * x + E2[0] * y,
        wakeA[1] + FWD[1] * s + E1[1] * x + E2[1] * y,
        wakeA[2] + FWD[2] * s + E1[2] * x + E2[2] * y,
      ];
      function pushWake(since, fade, head) {
        if (fade <= 0.001) return;
        const far = Math.min(head, 72), N = 380;
        for (let row = 0; row < 9; row++) {
          const j = row % 3;
          if (j === 2) continue;
          let prev = null, pw = 0, pk = 0;
          for (let i = 0; i <= N; i++) {
            const s = -1.6 + (far + 1.6) * Math.pow(i / N, 1.55);
            const [x, y, , str] = braidAt(row, s);
            const env = braidAt(9, s)[3];
            const age = Math.max(since - (s / JDIST) * 0.3, 0);
            const p = onWake(s, x, y);
            const k = fade * str * env * smoothstep(-1.6, 0.6, s) * (0.3 * Math.exp(-age * 1.1) + 0.22 * Math.exp(-age * 0.25)) * (1 - smoothstep(0.15, 0.7, age)) * 0.55 * smoothstep(0.18, 0.45, since);
            const w = (j === 0 ? 0.018 : 0.012) * (1 + 0.55 * Math.min(age, 2)) * (0.04 + 0.96 * sat(str * str * 1.6));
            if (prev && (k > 0.005 || pk > 0.005)) {
              const c = ageTint(age + (row % 3) * 0.12), m = 0.5 * (k + pk);
              fxs.push(prev, p, pw, w, [c[0] * m, c[1] * m, c[2] * m], 7);
            }
            prev = p;
            pw = w;
            pk = k;
          }
        }
      }

      const grit = Array.from({ length: 150 }, (_, i) => {
        const r = FX.rng(51100 + i * 3);
        const d = dirAzEl(-42 + r() * 84, -30 + r() * 34);
        const dist = 3.5 + Math.pow(r(), 1.5) * 26;
        return { p: v3.add(EYE, v3.scale(d, dist)), a: 0.15 + r() * 0.5, ph: r() * TAU, k: 1 + Math.floor(r() * 3), r: 0.0015 + Math.pow(r(), 4) * 0.006, ax: r() * TAU };
      });
      function pushGrit(t, eye) {
        const w = (TAU * t) / DUR;
        for (const g of grit) {
          const p = [g.p[0] + Math.sin(w + g.ph) * g.a * Math.cos(g.ax), g.p[1] + Math.sin(w * 2 + g.ph * 1.7) * g.a * 0.25, g.p[2] + Math.cos(w + g.ph) * g.a * Math.sin(g.ax)];
          const d = v3.norm(v3.sub(p, eye)), oc = v3.sub(eye, PC), bq = v3.dot(oc, d);
          const hq = bq * bq - (v3.dot(oc, oc) - PR * PR);
          const onPlanet = bq < 0 ? smoothstep(0, 4000, hq) : 0;
          if (onPlanet <= 0.001) continue;
          const glint = Math.pow(Math.max(0, Math.sin(w * g.k * 3 + g.ph * 3)), 24);
          const b = (0.03 + 0.4 * glint) * onPlanet;
          fxs.push(p, [p[0] + 0.004, p[1], p[2]], g.r, g.r, [0.75 * b, 0.85 * b, 1.0 * b], 0);
        }
      }

      function pushLamps(st, t, charge) {
        if (st.tau > 0.04) return;
        const blink = fract(t / 1.5) < 0.55 ? 1 : 0.25;
        const s = strobeAt(t);
        for (const [x, y, z, g] of LAMPS) {
          const out = Math.abs(x) > 1.5 ? [Math.sign(x) * 0.04, 0, 0] : [0, (y < 0 ? -1 : 1) * 0.035, 0];
          if (g === 5) {
            const p = toWorld(st, [x + out[0], y + out[1], z + out[2]]);
            if (!frameState.emerged(p)) continue;
            const chase = Math.pow(0.5 + 0.5 * Math.cos(TAU * (z * 0.42 + pulsePhase(t) * 0.55)), 8) * sat(charge * 4);
            let base = 0.42 * (1 - 0.6 * sat(charge * 3)), wake = 0;
            if (t > T_ARR) {
              base *= smoothstep(0, 0.08, (t - 9.35) / 0.75 - (4.4 - z) / 8.8);
              for (let k = 0; k < 3; k++) {
                const u = (t - 9.35 - k * 0.72) / 0.75;
                if (u > 0 && u < 1) wake += Math.exp(-(((z - lerp(4.4, -4.4, u)) * 1.15) ** 2));
              }
            }
            const r = (y > 0.3 && Math.abs(x) < 1.5 ? 0.005 : 0.008) + 0.016 * wake;
            fxs.push(p, v3.add(p, v3.scale(RIGHT, 0.002)), r, r, [base + 0.3 * chase + 1.5 * wake, base * 0.77 + 0.8 * chase + 3.0 * wake, base * 0.47 + 2.6 * chase + 5.0 * wake], 7 + 5 * wake);
            if (wake > 0.05) fxs.push(v3.add(p, v3.scale(FWD, -0.13)), v3.add(p, v3.scale(FWD, 0.13)), 0.035, 0.035, [0.04 * wake, 0.12 * wake, 0.3 * wake], 3);
            continue;
          }
          const p = toWorld(st, [x + out[0], y + out[1], z + out[2]]);
          if (!frameState.emerged(p)) continue;
          let c;
          if (g === 0) c = [1.7 * blink, 0.08 * blink, 0.04 * blink];
          else if (g === 1) c = [0.05 * blink, 1.6 * blink, 0.45 * blink];
          else if (g === 2) { if (s <= 0) continue; c = [3.0 * s, 3.0 * s, 3.3 * s]; }
          else if (g === 3) c = [0.5, 0.26, 0.08];
          else c = [0.08, 0.32, 0.6];
          const rl = y > 0.3 && Math.abs(x) < 1.5 && g !== 2 ? 0.0065 : 0.011;
          fxs.push(p, v3.add(p, v3.scale(RIGHT, 0.002)), rl, rl, c, g === 2 ? 12 : 7);
        }
        for (let s = 0; s < 12; s++) {
          const age = t - hoopTime(s);
          if (age <= 0 || age > 0.45 || t > T_JUMP) continue;
          const k = Math.exp(-age * 9) * smoothstep(0, 0.02, age);
          for (const sx of [-1, 1]) {
            const a = toWorld(st, [sx * 1.75 - 0.16, 0.16 + 0.4, HZ[s]]), b = toWorld(st, [sx * 1.75 + 0.16, 0.16 + 0.4, HZ[s]]);
            fxs.push(a, b, 0.012, 0.012, [0.55 * k, 1.15 * k, 3.0 * k], 9);
          }
        }
      }
      const tear = (() => {
        const FN = v3.dot(FWD, TN), pts = [];
        const o0 = v3.sub(S0, EXITP);
        let wmin = 1e9, wmax = -1e9;
        for (let i = 0; i < ship.verts.length; i += 14) {
          let x = ship.verts[i], y = ship.verts[i + 1];
          const g = ship.verts[i + 9];
          if (g > 49.5 && g < 55.5) { const o = v3.norm([(g < 52.5 ? 1 : -1) * 0.86, -0.52, 0]); x -= o[0] * 1.22; y -= o[1] * 1.22; }
          const b = [o0[0] + PORT[0] * x + UP[0] * y, o0[1] + PORT[1] * x + UP[1] * y, o0[2] + PORT[2] * x + UP[2] * y];
          const k = -v3.dot(b, TN) / FN;
          const p = [b[0] + FWD[0] * k, b[1] + FWD[1] * k, b[2] + FWD[2] * k];
          const u = v3.dot(p, TR), w = v3.dot(p, TU);
          pts.push(u, w);
          if (w < wmin) wmin = w;
          if (w > wmax) wmax = w;
        }
        const W0 = wmin - 1.0, W1 = wmax + 4.4, lo = new Float32Array(TEAR_N).fill(1e9), hi = new Float32Array(TEAR_N).fill(-1e9);
        for (let i = 0; i < pts.length; i += 2) {
          const k = Math.round(((pts[i + 1] - W0) / (W1 - W0)) * (TEAR_N - 1));
          if (pts[i] < lo[k]) lo[k] = pts[i];
          if (pts[i] > hi[k]) hi[k] = pts[i];
        }
        const L = new Float32Array(TEAR_N), H = new Float32Array(TEAR_N);
        const filled = [];
        for (let k = 0; k < TEAR_N; k++) {
          let a = 1e9, b = -1e9;
          for (let j = Math.max(0, k - 5); j <= Math.min(TEAR_N - 1, k + 5); j++) { a = Math.min(a, lo[j]); b = Math.max(b, hi[j]); }
          if (b > a) { L[k] = a; H[k] = b; filled.push(k); }
        }
        const first = filled[0], last = filled[filled.length - 1];
        const slope = ((L[last] + H[last]) - (L[first] + H[first])) / 2 / (last - first);
        for (let k = 0; k < TEAR_N; k++) {
          const near = k < first ? first : k > last ? last : -1;
          if (near < 0) continue;
          const c = (L[near] + H[near]) / 2 + (k > last ? (0.2 * (W1 - W0)) / (TEAR_N - 1) : slope) * (k - near), half = ((H[near] - L[near]) / 2) * Math.pow(Math.max(0, 1 - Math.abs(k - near) / (k > last ? 30 : 12)), 1.25);
          L[k] = c - half; H[k] = c + half;
        }
        const spread = (A, n, pick) => A.map((v, k) => { let e = v; for (let j = Math.max(0, k - n); j <= Math.min(TEAR_N - 1, k + n); j++) e = pick(e, A[j]); return e; });
        const soft = (A, sig) => A.map((_, k) => { let s = 0, n = 0; for (let j = Math.max(0, k - 3 * sig); j <= Math.min(TEAR_N - 1, k + 3 * sig); j++) { const g = Math.exp(-((j - k) ** 2) / (2 * sig * sig)); s += A[j] * g; n += g; } return s / n; });
        const sL = soft(spread(Array.from(L), 3, Math.min), 3), sH = soft(spread(Array.from(H), 3, Math.max), 3);
        const eL = soft(spread(sL, 15, Math.min), 7), eH = soft(spread(sH, 15, Math.max), 7);
        return { W0, W1, c0: wmin - 1.15, c1: wmax + 1.0, mid: (wmin + wmax) / 2, lo: soft(sL.map((v, k) => Math.min(v, lerp(v, eL[k], 0.72))), 3), hi: soft(sH.map((v, k) => Math.max(v, lerp(v, eH[k], 0.72))), 3), data: new Float32Array(TEAR_N * 4), span: [0, 0] };
      })();
      const throat = (() => {
        const x0 = Math.min(...tear.lo) - 1.35, x1 = Math.max(...tear.hi) + 0.85;
        return [(x0 + x1) / 2, (tear.c0 + tear.c1) / 2, ((x1 - x0) / 2) * 1.12 + 0.25, ((tear.c1 - tear.c0) / 2) * 1.06 + 0.25];
      })();
      const tunnelAxis = (() => {
        const c = cameraPose(T_ARR + 0.3), f = v3.norm(v3.sub(c.target, c.eye)), r = v3.norm(v3.cross(f, [0, 1, 0])), u = v3.cross(r, f);
        const d = v3.norm(v3.sub(v3.add(EXITP, v3.add(v3.scale(r, -1.15), v3.scale(u, 0.1))), c.eye));
        return [v3.dot(d, TR), v3.dot(d, TU), v3.dot(d, TN)];
      })();
      const arcLight = new Float32Array(16);

      const CMW = 48, CMH = 64;
      const cutMask = new Float32Array(CMW * CMH);
      const cutTex = G.tex2D(CMW, CMH, { format: 'r16f', filter: 'linear' });
      const hullPts = (() => {
        const out = [];
        for (let i = 0; i < ship.verts.length; i += 14 * 9) {
          const g = ship.verts[i + 9];
          if (g > 49.5 && g < 56.5) continue;
          out.push(ship.verts[i], ship.verts[i + 1], ship.verts[i + 2]);
        }
        return new Float32Array(out);
      })();
      let cutBox = [0, 0, 1, 1], cutOn = 0;
      function cutBuild(st, t) {
        cutOn = 0;
        if (!st.arriving || t - T_ARR > 0.95) return;
        const x0 = Math.min(...tear.lo) - 0.8, x1 = Math.max(...tear.hi) + 0.8, y0 = tear.c0 - 0.3, y1 = tear.c1 + 0.3;
        cutBox = [x0, y0, x1 - x0, y1 - y0];
        cutMask.fill(0);
        const du = (x1 - x0) / CMW, dv = (y1 - y0) / CMH;
        const o = v3.sub(st.pos, EXITP), lin = (A) => [v3.dot(A, o), v3.dot(A, st.port), v3.dot(A, st.up), v3.dot(A, FWD)];
        const N = lin(TN), U = lin(TR), V = lin(TU);
        let hits = 0;
        for (let i = 0; i < hullPts.length; i += 3) {
          const x = hullPts[i], y = hullPts[i + 1], z = hullPts[i + 2] + stretchJS(hullPts[i + 2], -1, st.arrT, true);
          const d = N[0] + N[1] * x + N[2] * y + N[3] * z;
          if (d < -0.8 || d > 0.8) continue;
          const gx = (U[0] + U[1] * x + U[2] * y + U[3] * z - x0) / du - 0.5, gy = (V[0] + V[1] * x + V[2] * y + V[3] * z - y0) / dv - 0.5;
          const wt = Math.exp(-(d * d) / 0.18);
          const ix = Math.round(gx), iy = Math.round(gy);
          for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
            const cx = ix + a, cy = iy + b;
            if (cx < 0 || cy < 0 || cx >= CMW || cy >= CMH) continue;
            const ex = (cx - gx) * du, ey = (cy - gy) * dv;
            cutMask[cy * CMW + cx] += wt * Math.exp(-(ex * ex + ey * ey) / 0.09);
          }
          hits++;
        }
        if (!hits) return;
        for (let i = 0; i < cutMask.length; i++) cutMask[i] = 1 - Math.exp(-cutMask[i] * 0.12);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, cutTex.tex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, CMW, CMH, gl.RED, gl.FLOAT, cutMask);
        cutOn = smoothstep(T_ARR + 0.03, T_ARR + 0.12, t) * (1 - smoothstep(T_ARR + 0.72, T_ARR + 0.92, t));
      }

      const cutTris = (() => {
        const idx = ship.indices, V = ship.verts, list = [];
        for (let i = 0; i < idx.length; i += 3) {
          const a = idx[i] * 14, b = idx[i + 1] * 14, c = idx[i + 2] * 14;
          const g = V[a + 9];
          if (g > 49.5 && g < 56.5) continue;
          list.push([Math.min(V[a + 2], V[b + 2], V[c + 2]), Math.max(V[a + 2], V[b + 2], V[c + 2]), a, b, c]);
        }
        list.sort((p, q) => p[0] - q[0]);
        const zlo = new Float32Array(list.length), zhi = new Float32Array(list.length), vi = new Int32Array(list.length * 3);
        let span = 0;
        list.forEach(([l, h, a, b, c], k) => { zlo[k] = l; zhi[k] = h; vi.set([a, b, c], k * 3); span = Math.max(span, h - l); });
        return { n: list.length, zlo, zhi, vi, span };
      })();
      const cutLines = ctx.segments(16384);
      const cutGlow = ctx.segments(2048);
      const stretchArr = (z, arrT) => stretchJS(z, -1, arrT, true);
      function pushCutContour(st, t, eye) {
        cutLines.clear();
        cutGlow.clear();
        if (!st.arriving) return 0;
        const u = t - T_ARR;
        const gain = smoothstep(0.02, 0.1, u) * (1 - smoothstep(0.68, 0.86, u));
        if (gain <= 0.003) return 0;
        const o = v3.sub(st.pos, EXITP), N0 = v3.dot(TN, o), N1 = v3.dot(TN, st.port), N2 = v3.dot(TN, st.up), N3 = v3.dot(TN, FWD);
        const V = ship.verts;
        const want = -N0 / N3, reach = (Math.abs(N1) * 2.2 + Math.abs(N2) * 1.6) / N3 + 0.2;
        const inv = (target) => { let lo = -6, hi = 7; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (m + stretchArr(m, st.arrT) < target) lo = m; else hi = m; } return lo; };
        const za = inv(want - reach), zb = inv(want + reach);
        let first = 0, last = cutTris.n;
        for (let lo = 0, hi = cutTris.n; lo < hi;) { const m = (lo + hi) >> 1; if (cutTris.zlo[m] < za - cutTris.span) { lo = m + 1; first = lo; } else hi = m; }
        for (let lo = first, hi = cutTris.n; lo < hi;) { const m = (lo + hi) >> 1; if (cutTris.zlo[m] <= zb) lo = m + 1; else { hi = m; } last = hi; }
        const P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], D = [0, 0, 0];
        const cross_ = (i, j) => {
          const k = D[i] / (D[i] - D[j]), x = P[i][0] + (P[j][0] - P[i][0]) * k, y = P[i][1] + (P[j][1] - P[i][1]) * k, z = P[i][2] + (P[j][2] - P[i][2]) * k;
          const w = [st.pos[0] + st.port[0] * x + st.up[0] * y + FWD[0] * z, st.pos[1] + st.port[1] * x + st.up[1] * y + FWD[1] * z, st.pos[2] + st.port[2] * x + st.up[2] * y + FWD[2] * z];
          const dx = eye[0] - w[0], dy = eye[1] - w[1], dz = eye[2] - w[2], l = 0.035 / Math.hypot(dx, dy, dz);
          w[0] += dx * l; w[1] += dy * l; w[2] += dz * l;
          return w;
        };
        let n = 0, run = 0;
        for (let k = first; k < last && k < cutTris.n; k++) {
          if (cutTris.zhi[k] < za) continue;
          for (let c = 0; c < 3; c++) {
            const a = cutTris.vi[k * 3 + c], z = V[a + 2] + stretchArr(V[a + 2], st.arrT);
            P[c][0] = V[a]; P[c][1] = V[a + 1]; P[c][2] = z;
            D[c] = N0 + N1 * V[a] + N2 * V[a + 1] + N3 * z;
          }
          const s0 = D[0] >= 0, s1 = D[1] >= 0, s2 = D[2] >= 0;
          if (s0 === s1 && s1 === s2) continue;
          const [i, j, l] = s0 !== s1 && s0 !== s2 ? [0, 1, 2] : s1 !== s0 && s1 !== s2 ? [1, 0, 2] : [2, 0, 1];
          const a = cross_(i, j), b = cross_(i, l);
          const q = smoothstep(-0.25, 0.35, FX.noise1(a[0] * 3.1 + a[1] * 2.3 + a[2] * 2.7 - t * 9, 87)) * (0.6 + 1.2 * Math.max(0, FX.noise1(a[0] * 7.7 - a[1] * 6.1 + t * 13, 88)));
          const e = gain * q;
          if (e < 0.02) continue;
          const r = 0.016 + 0.026 * Math.min(1, q * q);
          const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), w = Math.min(1, len / (1.6 * r));
          cutLines.push(a, b, r, r, [0.75 * e * w, 1.45 * e * w, 3.1 * e * w], 4);
          run += len;
          if (run > 0.11) { run -= 0.11; cutGlow.push(a, v3.add(a, v3.scale(TU, 0.01)), 0.3, 0.3, [0.02 * e, 0.07 * e, 0.3 * e], 1); }
          n++;
        }
        return n;
      }

      const cutSparks = (() => {
        const r = FX.rng(6600), out = [];
        const nv = Math.floor(ship.verts.length / 14), want = ctx.pick({ low: 90, medium: 150, high: 240, ultra: 320 });
        const dist = (p) => v3.dot(TN, v3.sub(p, EXITP));
        for (let tries = 0; out.length < want && tries < want * 4; tries++) {
          const i = Math.floor(r() * nv) * 14;
          const l = [ship.verts[i], ship.verts[i + 1], ship.verts[i + 2]];
          if (ship.verts[i + 9] > 49.5 && ship.verts[i + 9] < 56.5) continue;
          let t0 = -1;
          for (let t = T_ARR; t < T_ARR + ARR_DUR; t += 1 / 90) if (dist(toWorld(shipAt(t), l)) >= 0) { t0 = t; break; }
          if (t0 <= T_ARR + 0.01) continue;
          const p = toWorld(shipAt(t0), l), rel = v3.sub(p, EXITP);
          const u = v3.dot(rel, TR), w = v3.dot(rel, TU);
          const k = clampTear(w);
          const side = u < (tear.lo[k] + tear.hi[k]) / 2 ? -1 : 1;
          const vu = side * (0.6 + 9.0 * r() * r() * r()), vw = (r() - 0.5) * 3.0, vn = r() * r() * 7.0 - 0.6;
          out.push({ t0: t0 + r() * 0.03, p, v: [TR[0] * vu + TU[0] * vw + TN[0] * vn, TR[1] * vu + TU[1] * vw + TN[1] * vn, TR[2] * vu + TU[2] * vw + TN[2] * vn], life: 0.08 + r() * r() * 0.24, w: r() });
        }
        return out;
      })();
      function clampTear(w) { return Math.max(0, Math.min(TEAR_N - 1, Math.round(((w - tear.W0) / (tear.W1 - tear.W0)) * (TEAR_N - 1)))); }
      function pushCutSparks(t) {
        if (t < T_ARR || t > T_ARR + ARR_DUR + 0.5) return;
        for (const s of cutSparks) {
          const age = t - s.t0;
          if (age <= 0 || age >= s.life) continue;
          const pos = (a) => [s.p[0] + s.v[0] * a, s.p[1] + s.v[1] * a, s.p[2] + s.v[2] * a];
          const u = age / s.life, w3 = s.w * s.w * s.w, b = (1 - u) * (1 - u) * (0.9 + 5.0 * w3);
          const cool = smoothstep(0.1, 0.8, u);
          fxs.push(pos(Math.max(0, age - 1 / 170)), pos(age), 0.0009, 0.0022 + 0.008 * w3, [lerp(1.3, 0.55, cool) * b, lerp(1.6, 0.45, cool) * b, lerp(2.6, 1.8, cool) * b], 3);
        }
      }
      const jag = (x, s) => 0.5 * FX.noise1(x, s);
      const shard = (x, s) => { const i = Math.floor(x); return lerp(FX.noise1(i, s), FX.noise1(i + 1, s), x - i); };
      const bites = (seed) => {
        const r = FX.rng(seed);
        return Array.from({ length: 19 }, () => { const u = r(); return [r(), 0.09 + 0.75 * u * u * u, 0.03 + 0.55 * Math.pow(r(), 2.6), 0.08 + 0.84 * r(), (r() - 0.5) * 0.5]; });
      };
      const BL = bites(7001), BR_ = bites(7044);
      const spikes = (seed) => {
        const r = FX.rng(seed);
        return Array.from({ length: 7 }, (_, i) => [-0.08 + 1.16 * ((i + 0.1 + 0.8 * r()) / 7), 0.12 + 0.3 * r(), 0.25 + 2.1 * Math.pow(r(), 2.2), r() < 0.5 ? -0.55 : 0.55]);
      };
      const SL = spikes(7103), SR = spikes(7188);
      const spiked = (list, w) => {
        const Hc = tear.c1 - tear.c0;
        let most = 0;
        for (const [at, half, len, lean] of list) {
          const x = w - (tear.c0 + at * Hc), side = x < 0 ? half * (1 + lean) : half * (1 - lean);
          const v = 1 - Math.abs(x) / Math.max(side, 0.05);
          if (v > 0) most = Math.max(most, len * Math.pow(v, 1.7));
        }
        return most;
      };
      const bitten = (list, w, t) => {
        const H = tear.c1 - tear.c0;
        let most = 0, sum = 0;
        for (const [at, half, depth, peak, creep] of list) {
          const x = (w - (tear.c0 + at * H + creep * (t - 8))) / half;
          const v = 1 - Math.abs(x < peak * 2 - 1 ? (x - (peak * 2 - 1)) / (2 * peak) : (x - (peak * 2 - 1)) / (2 * (1 - peak)));
          if (v > 0) { const d = depth * v * v; most = Math.max(most, d); sum += d; }
        }
        return most + (sum - most) * 0.3 + jag(w * 6.3 + jag(w * 2.3, 71) * 2, 72) * 0.06;
      };
      const tearRow = (t, rf, k, out) => {
        const H = tear.W1 - tear.W0, w = tear.W0 + (H * k) / (TEAR_N - 1);
        const half = Math.max(0.04, w > tear.mid ? rf.up : rf.dn) * (w > tear.mid ? (tear.W1 - tear.mid) * 1.04 : (tear.mid - tear.W0) * 1.3);
        const e = 1 - ((w - tear.mid) / half) ** 2;
        const pres = smoothstep(0.0, 0.42, e) * (1 - 0.75 * smoothstep(0.7, 1, rf.open) * smoothstep(tear.c1 - 0.6, tear.c1 + 1.6, w));
        const mid = (tear.lo[k] + tear.hi[k]) / 2;
        const bend = -0.6 * Math.max(0, tear.c0 - w);
        const rough = jag(w * 1.7, 2) * 0.7 + jag(w * 5.2 + t * 0.7, 3) * 0.24;
        const crack = mid + 0.34 * (Math.min(w, tear.c1 - 1.0) - tear.mid) + bend + jag(w * 0.55 + 0.3, 1) * 1.3 + rough
          + (jag(w * 1.35 + 4.1, 5) * 1.5 + jag(w * 3.3, 6) * 0.6) * smoothstep(tear.c1 - 1.3, tear.c1 + 0.6, w);
        const from = Math.abs(w - SEED_W) / (0.5 * H);
        const o = sat(rf.open * 1.9 - 0.45 * from - 0.45 * (0.5 + jag(w * 0.85 + 2, 4)));
        const oo = (1 - (1 - o) * (1 - o) * (1 - o)) * smoothstep(0, 0.5, e);
        const ragL = 0.2 * Math.max(0, FX.noise1(w * 4.1 - t * 0.6, 11)) + 0.08 * Math.max(0, FX.noise1(w * 11.3, 13));
        const ragR = 0.2 * Math.max(0, FX.noise1(w * 4.1 + t * 0.6, 12)) + 0.08 * Math.max(0, FX.noise1(w * 11.3, 14));
        const taper = smoothstep(-0.2, 1.1, Math.min(w - tear.c0, tear.c1 - w));
        const tornEdge = (s0, o0) => 0.36 * Math.max(0, shard(w * 1.3 + o0, s0)) + 0.34 * Math.abs(shard(w * 2.9 + o0 * 1.7, s0 + 2)) + 0.17 * shard(w * 6.3 + o0, s0 + 4) + 0.09 * shard(w * 14.1, s0 + 6);
        const ml = Math.max(0.08, 0.14 + taper * (0.8 + tornEdge(41, 0.4) + bitten(BL, w, t) * 0.3 + 0.22 * Math.min(1.2, spiked(SL, w))) + ragL * 0.7);
        const fineR = 0.22 * Math.abs(shard(w * 4.6 + t * 0.9, 57)) + 0.12 * shard(w * 9.8 - t * 1.6, 59);
        const mr = Math.max(0.08, 0.14 + taper * (0.25 + tornEdge(52, 5.1) + fineR + bitten(BR_, w, t) * 0.3 + 0.22 * Math.min(1.2, spiked(SR, w))) + ragR * 0.7);
        const wlo = tear.c0 + 1.15, whi = tear.c1 - 1.0;
        const tip = Math.pow(smoothstep(whi + 4.2, whi - 0.7, w), 1.2) * smoothstep(wlo - 0.95, wlo + 0.7, w);
        const axis = mid + bend + rough * 0.6;
        const cw = 0.0015 + 0.022 * sq(Math.max(0, FX.noise1(w * 2.3 + 7.7, 19) + 0.35 * FX.noise1(w * 6.1, 23)));
        let l = lerp(crack - cw, lerp(axis - 0.005, tear.lo[k] - ml + bend, tip), oo), r = lerp(crack + cw, lerp(axis + 0.005, tear.hi[k] + mr + bend, tip), oo);
        const s = sat((t - (T_SHUT - 0.25)) / 0.25);
        if (s > 0) { const q = 1 - s * s; l = lerp(crack - 0.004, l, q); r = lerp(crack + 0.004, r, q); }
        out[0] = l; out[1] = r; out[2] = pres;
        return out;
      };
      const rowOut = [0, 0, 0];
      function tearBuild(t, rf) {
        let umin = 1e9, umax = -1e9;
        for (let k = 0; k < TEAR_N; k++) {
          const [l, r, pres] = tearRow(t, rf, k, rowOut);
          tear.data[k * 4] = l;
          tear.data[k * 4 + 1] = r;
          tear.data[k * 4 + 2] = pres;
          if (pres > 0.01) { umin = Math.min(umin, l); umax = Math.max(umax, r); }
        }
        tear.span = [umin < umax ? umin : 0, umin < umax ? umax : 0.1];
      }
      const rowOf = (w) => clampTear(w);
      const SEED_W = tear.mid + 0.12 * (tear.c1 - tear.c0);

      const LENS = (() => {
        const rf = riftAt(T_ARR + 0.4), row = [0, 0, 0], rows = [];
        let A = 0, cu = 0, cw = 0, uu = 0, uw = 0, ww = 0;
        for (let k = 0; k < TEAR_N; k += 3) {
          const w = tear.W0 + ((tear.W1 - tear.W0) * k) / (TEAR_N - 1), [l, r, pres] = tearRow(T_ARR + 0.4, rf, k, row);
          const half = (r - l) / 2, wt = pres * Math.max(half, 0.012);
          rows.push([(l + r) / 2, w, half, wt]); A += wt; cu += ((l + r) / 2) * wt; cw += w * wt;
        }
        cu /= A; cw /= A;
        for (const [u, w, half, wt] of rows) { uu += wt * ((u - cu) ** 2 + (half * half) / 3); uw += wt * (u - cu) * (w - cw); ww += wt * (w - cw) ** 2; }
        const th = 0.5 * Math.atan2((2 * uw) / A, (uu - ww) / A), mean = (uu + ww) / (2 * A), dif = Math.hypot((uu - ww) / (2 * A), uw / A);
        const up = Math.sin(th) < 0 ? -1 : 1, long = 2 * Math.sqrt(mean + dif), wide = 2 * Math.sqrt(Math.max(0, mean - dif));
        return { u: cu, w: cw, e: [up * Math.cos(th) * long, up * Math.sin(th) * long], f: [-up * Math.sin(th) * wide, up * Math.cos(th) * wide] };
      })();
      const lens = { at: [0, 0, 0, 1], ab: [1, 1], amt: 0 };
      function lensFit(cam, t, width, height) {
        const run = lerp(0.7, 1, smoothstep(T_RIFT - 0.2, T_ARR + 0.3, t));
        const gape = smoothstep(T_ARR - 1.1, T_ARR + 0.35, t), live = smoothstep(T_ARR - 0.8, T_ARR + 0.3, t), broad = lerp(0.55, 1, gape);
        const at = (a, b) => project(cam, onTear(LENS.u + LENS.e[0] * a + LENS.f[0] * b, LENS.w + LENS.e[1] * a + LENS.f[1] * b, 0), width, height);
        const c = at(0, 0), p = at(run, 0), q = at(0, broad);
        lens.amt = 0.038 * sat((0.02 * smoothstep(T_RIFT, T_ARR - 0.2, t) + 0.028 * (0.3 * live + 0.7 * gape)) / 0.048)
          * smoothstep(T_RIFT, T_RIFT + 0.4, t) * (1 - smoothstep(T_ARR + 0.45, T_SHUT + 0.35, t));
        if (!c || !p || !q) { lens.amt = 0; return; }
        const ax = (p[0] - c[0]) / height, ay = (p[1] - c[1]) / height, bx = (q[0] - c[0]) / height, by = (q[1] - c[1]) / height;
        const xx = ax * ax + bx * bx, xy = ax * ay + bx * by, yy = ay * ay + by * by;
        const th = 0.5 * Math.atan2(2 * xy, xx - yy), mean = (xx + yy) / 2, dif = Math.hypot((xx - yy) / 2, xy);
        const up = Math.sin(th) < 0 ? -1 : 1, long = Math.sqrt(mean + dif), wide = Math.sqrt(Math.max(0, mean - dif));
        lens.at = [(c[0] - width / 2) / height, (c[1] - height / 2) / height, up * Math.cos(th), up * Math.sin(th)];
        lens.ab = [Math.max(long, 0.03), Math.max(wide, 0.34 * long, 0.03)];
      }

      function pushBridges(t, rf) {
        if (rf.on <= 0.01 || rf.open < 0.03 || rf.open > 0.7 || t > T_ARR) return;
        const tick = Math.floor(t * 22), fine = Math.floor(t * 480);
        for (let i = 0; i < 6; i++) {
          const q = FX.rng(tick * 151 + i * 43 + 9);
          let w1 = 0, l1 = 0, p1 = 0;
          for (let tries = 0; tries < 5; tries++) {
            w1 = tear.mid + (-0.3 + 0.6 * q()) * (tear.c1 - tear.c0);
            const lp = tearLips(w1);
            l1 = lp[0];
            p1 = lp[2];
            if (p1 > 0.3 && lp[1] - lp[0] > 0.7 && lp[1] - lp[0] < 1.6) break;
            p1 = 0;
          }
          if (p1 <= 0) continue;
          const w2 = w1 + (q() - 0.5) * 1.3, [, r2, p2] = tearLips(w2), gap = r2 - l1;
          if (p2 < 0.3 || gap < 0.7 || gap > 1.6 || q() > 1.3 - gap / 2.0) continue;
          const a = onLip(l1, w1, t, (q() - 0.5) * 0.3), b = onLip(r2, w2, t, (q() - 0.5) * 0.3);
          const k = rf.glow * Math.min(p1, p2) * (0.3 + 0.6 * q()) * sat(1.3 - gap / 2.0) * (1 - smoothstep(0.45, 0.7, rf.open));
          const bow = v3.scale(TU, (q() - 0.5) * 0.5 * gap);
          drawArc(arcPath(a, b, tick * 97 + i * 7, tick * 41 + i, 0.26, bow), 0.0048, k * 1.3, tick + i, 2);
        }
      }

      const BRANCHES = (() => {
        const r = FX.rng(7902), out = [], H = tear.W1 - tear.W0;
        for (let i = 0; i < 26; i++) {
          const up = i % 2 ? 1 : -1;
          const frac = 0.04 + 0.9 * ((i >> 1) + r()) / 13;
          const w = tear.mid + up * frac * 0.93 * (up > 0 ? tear.W1 - tear.mid : tear.mid - tear.W0);
          const steps = up > 0 ? STEPS_UP : STEPS_DN;
          let born = steps[steps.length - 1][0];
          for (const [at, lv] of steps) if (lv >= frac) { born = at; break; }
          const b = { w, up, side: r() < 0.75 ? up : -up, born: Math.max(born, T_RIFT) + 0.03 * r(), len: 0.25 + 1.3 * Math.pow(r(), 2.2), ang: 0.6 + 0.75 * r(), seed: 5000 + i * 37, kids: [] };
          const nk = b.len > 0.8 ? 2 : b.len > 0.45 ? 1 : 0;
          for (let k = 0; k < nk; k++) b.kids.push({ at: 0.3 + 0.5 * r(), turn: (r() < 0.5 ? -1 : 1) * (0.5 + 0.6 * r()), len: b.len * (0.3 + 0.35 * r()), lag: 0.02 + 0.05 * r() });
          out.push(b);
        }
        return out;
      })();
      function pushBranches(t, rf) {
        if (rf.on <= 0.01 || t > T_ARR) return;
        const gone = 1 - smoothstep(T_ARR - 0.62, T_ARR - 0.3, t);
        if (gone <= 0.01) return;
        const run = (pts, w0, k) => {
          for (let i = 1; i < pts.length; i++) {
            const taper = Math.pow(1 - (i - 0.5) / pts.length, 1.3);
            fxs.push(pts[i - 1], pts[i], w0 * taper, w0 * 0.85 * taper, [0.6 * k * taper, 0.85 * k * taper, 3.0 * k * taper], 3);
          }
        };
        for (const b of BRANCHES) {
          const since = t - b.born;
          if (since <= 0) continue;
          const grow = smoothstep(0, 0.09, since), [l, r, pres] = tearLips(b.w);
          if (pres < 0.05) continue;
          const u0 = (l + r) / 2, L = b.len * grow;
          const end = [u0 + b.side * L * Math.cos(b.ang), b.w + b.up * L * Math.sin(b.ang)];
          const p0 = onLip(u0, b.w, t, 0), p1 = onLip(end[0], end[1], t, 0.18 * FX.noise1(b.w * 3, 9));
          const k = gone * (0.2 + 1.4 * Math.exp(-since / 0.07)) * (0.75 + 0.5 * Math.abs(FX.noise1(t * 90 + b.seed, 3)));
          const pts = arcPath(p0, p1, b.seed, b.seed * 3, 0.32, null, 4);
          run(pts, 0.0085, k);
          for (let j = 0; j < b.kids.length; j++) {
            const c = b.kids[j], cs = since - c.lag;
            if (cs <= 0) continue;
            const q = pts[Math.min(pts.length - 1, Math.round(c.at * (pts.length - 1)))];
            const ang = b.ang + c.turn, cl = c.len * smoothstep(0, 0.07, cs);
            const du = b.side * cl * Math.cos(ang), dw = b.up * cl * Math.sin(ang);
            const e = [q[0] + TR[0] * du + TU[0] * dw, q[1] + TR[1] * du + TU[1] * dw, q[2] + TR[2] * du + TU[2] * dw];
            run(arcPath(q, e, b.seed + 11 + j, b.seed * 5 + j, 0.34, null, 3), 0.005, k * 0.6);
          }
        }
      }
      const tearLips = (w) => {
        const x = sat((w - tear.W0) / (tear.W1 - tear.W0)) * (TEAR_N - 1), i = Math.min(TEAR_N - 2, Math.floor(x)), f = x - i, d = tear.data;
        return [lerp(d[i * 4], d[i * 4 + 4], f), lerp(d[i * 4 + 1], d[i * 4 + 5], f), lerp(d[i * 4 + 2], d[i * 4 + 6], f)];
      };
      const onTear = (u, w, n) => [
        EXITP[0] + TR[0] * u + TU[0] * w + TN[0] * n,
        EXITP[1] + TR[1] * u + TU[1] * w + TN[1] * n,
        EXITP[2] + TR[2] * u + TU[2] * w + TN[2] * n,
      ];
      const onLip = (u, w, t, n) => { const [x, y] = unrip(u, w, t); return onTear(x, y, n); };

      const T_PINCH = T_SHUT - 0.25;
      const PINCH = () => { const [l, r] = tearLips(tear.mid); return [(l + r) / 2, tear.mid]; };
      const MOTES_IN = Array.from({ length: ctx.pick({ low: 120, medium: 200, high: 300, ultra: 380 }) }, (_, i) => {
        const q = FX.rng(12007 + i * 41);
        return { a: q() * TAU, r0: 0.2 + 2.6 * Math.pow(q(), 1.7), n: (q() - 0.5) * 1.6, born: q() * 0.17, late: q() * 0.04, spin: (q() - 0.35) * 0.7, w: Math.pow(q(), 4), tall: 0.7 + 0.6 * q() };
      });
      const stepFlash = (t, steps) => { let s = 0; for (const [at] of steps) if (t >= at) s += Math.exp(-(t - at) / 0.06); return s; };
      function pushRiftArcs(t, rf) {
        const H = tear.W1 - tear.W0, halfUp = (tear.W1 - tear.mid) * rf.up, halfDn = (tear.mid - tear.W0) * rf.dn;
        const fine = Math.floor(t * 480);
        const since = t - (T_SHUT - 0.08);
        if (since > 0 && since < 0.75) {
          const seam = (f) => { const w = Math.max(tear.W0 + 0.2, Math.min(tear.W1 - 0.2, tear.mid + f * H * Math.max(0.25, rf.reach))), [l, r] = tearLips(w); return [(l + r) / 2, w]; };
          if (since < 0.34) {
            const k = smoothstep(0, 0.066, since) * (1 - since / 0.34) * (1 - since / 0.34), tk = Math.floor(t * 20);
            const F = [-0.42, -0.28, -0.12, 0.04, 0.17, 0.29, 0.4];
            for (let i = 0; i < F.length - 1; i++) {
              if (since <= i * 0.01) continue;
              const p = seam(F[i]), q = seam(F[i + 1]);
              boltW(onLip(p[0], p[1], t, 0), onLip(q[0], q[1], t, 0), tk * 19 + i, 0.004 + 0.007 * k, [2.2 * k, 3.4 * k, 7.5 * k], 0.24, null, 0);
            }
          }
          for (let i = 0; i < 84; i++) {
            const q = FX.rng(4400 + i * 53);
            const gust = i < 40 ? 1 : i < 56 ? 0 : 2;
            const [u0, w] = seam([-0.28, 0.04, 0.27][gust] + (q() - 0.5) * 0.12);
            const born = [0.06, 0.02, 0.11][gust] + q() * 0.07, age = since - born, life = 0.08 + q() * q() * 0.24;
            if (age <= 0 || age >= life) continue;
            const side = [1, -1, 1][gust] * (q() < 0.16 ? -1 : 1), fast = q(), speed = 0.7 + 11 * fast * fast * fast;
            const vu = side * speed, vw = (q() - 0.5) * 3.2 + (gust - 1) * 0.9, vn = (q() - 0.35) * 2.6;
            const off = side * (0.1 + 0.3 * q());
            const [x0, y0] = unrip(u0 + off, w, t);
            const pos = (a) => onTear(x0 + vu * a, y0 + vw * a, vn * a);
            const big = q() * q(), k = (1 - age / life) * (1 - age / life) * (0.5 + q()) * 2.4;
            fxs.push(pos(Math.max(0, age - 1 / 170)), pos(age), 0.0004, 0.002 + 0.012 * big * big, [1.1 * k, 1.9 * k, 4.2 * k], 4);
          }
        }
        const tin = t - T_PINCH;
        if (tin > 0 && t < T_SHUT + 0.05) {
          const [pu, pw] = unrip(...PINCH(), t);
          for (const m of MOTES_IN) {
            const arrive = 0.27 + m.late, s = (t - T_PINCH - m.born) / (arrive - m.born);
            if (s <= 0 || s >= 1) continue;
            const at = (x) => {
              const rr = m.r0 * (1 - x * x), ang = m.a + m.spin * x * x;
              return onTear(pu + Math.cos(ang) * rr * 0.75, pw + Math.sin(ang) * rr * m.tall, m.n * (1 - x * x));
            };
            const k = (0.18 + 1.6 * m.w) * smoothstep(0, 0.25, s) * (0.3 + 2.2 * s * s) * smoothstep(0.04, 0.55, s * s);
            fxs.push(at(Math.max(0, s - (1 / 380) / (arrive - m.born))), at(s), 0.0008 + 0.0015 * m.w, 0.002 + 0.006 * m.w, [0.55 * k, 0.75 * k, 2.1 * k], 3);
          }
        }
        if (t >= T_SHUT - 0.02 && t < T_SHUT + 0.45) {
          const [pu, pw] = unrip(...PINCH(), t), p = onTear(pu, pw, 0);
          const k = smoothstep(T_SHUT - 0.02, T_SHUT + 0.01, t) * Math.exp(-Math.max(0, t - T_SHUT - 0.01) / 0.11);
          fxs.push(p, v3.add(p, v3.scale(TU, 0.02)), 0.05 * k + 0.01, 0.04 * k + 0.01, [5 * k, 6.5 * k, 12 * k], 7);
          for (let i = 0; i < 5; i++) {
            const q = FX.rng(Math.floor(t * 20) * 71 + i * 9 + 2);
            if (q() > k) continue;
            const a = q() * TAU, len = 0.15 + 0.6 * q() * q();
            boltW(p, onTear(pu + Math.cos(a) * len, pw + Math.sin(a) * len, (q() - 0.5) * 0.3), Math.floor(t * 20) * 7 + i, 0.0022, [0.6 * k, 0.9 * k, 2.6 * k], 0.5);
          }
        }
        if (rf.on <= 0.01) return;
        const knot = smoothstep(T_RIFT, T_RIFT + 0.03, t) * (1 - smoothstep(T_RIFT + 0.22, T_RIFT + 0.5, t));
        if (knot > 0.01) {
          const span = 0.35 + 1.1 * sat((t - T_RIFT) / 0.25), tk = Math.floor(t * 20);
          const at = (dw) => { const [l, r] = tearLips(tear.mid + dw); return onLip((l + r) / 2, tear.mid + dw, t, 0); };
          for (let i = 0; i < 5; i++) {
            const q = FX.rng(tk * 113 + i * 19 + 7);
            const a0 = (q() - 0.45) * span * 1.5, a1 = a0 + 0.15 + (q() - 0.3) * 0.45 * span;
            const k = knot * (0.35 + q());
            boltW(at(a0), at(a1), tk * 17 + i, 0.0032, [1.2 * k, 1.8 * k, 4.8 * k], 0.24, null, 0);
          }
          const c = at(0.07 * span);
          fxs.push(c, v3.add(c, v3.scale(TU, 0.015)), 0.022, 0.018, [1.6 * knot, 2.2 * knot, 5.0 * knot], 7);
        }
        const running = smoothstep(T_RIFT + 0.05, T_RIFT + 0.2, t) * (1 - smoothstep(T_ARR - 0.45, T_ARR - 0.2, t));
        if (running > 0.01) {
          const tk = Math.floor(t * 20);
          for (const end of [-1, 1]) {
            const w = tear.mid + end * (end > 0 ? halfUp : halfDn) * 0.86;
            const [l, r] = tearLips(w);
            const [ru, rw] = unrip((l + r) / 2, w, t), root = onTear(ru, rw, 0);
            const flare = stepFlash(t, end > 0 ? STEPS_UP : STEPS_DN);
            for (let i = 0; i < 1; i++) {
              const q = FX.rng(tk * 59 + i * 17 + (end > 0 ? 3 : 0));
              if (q() > 0.6 + flare) continue;
              const len = (0.2 + q() * q() * 0.8) * (1 + 0.8 * Math.min(1, flare));
              const tip = onTear(ru + end * len * 0.26 + (q() - 0.5) * len * 0.2, rw + end * len * (0.5 + 0.6 * q()), (q() - 0.5) * len * 0.3);
              const k = running * (0.35 + 0.8 * q() + 1.4 * flare);
              boltW(root, tip, tk * 31 + i * 5 + end, i ? 0.0028 : 0.005, [1.0 * k, 1.7 * k, 4.6 * k], 0.26, null, 0);
            }
            const g = running * (0.4 + 1.2 * flare);
            fxs.push(root, v3.add(root, v3.scale(TU, end * 0.05)), 0.024, 0.006, [1.6 * g, 2.4 * g, 5.0 * g], 8);
          }
        }
        for (let i = 0; i < 56; i++) {
          const r = FX.rng(9100 + i * 37);
          const rate = 3.0 + 3.0 * r(), ph = t * rate + r();
          const cyc = Math.floor(ph), age = ph - cyc;
          const q = FX.rng(i * 613 + cyc * 71 + 5);
          const f = q() * 2 - 1;
          const w = tear.mid + f * (f > 0 ? halfUp : halfDn), side = q() < 0.5 ? -1 : 1;
          const lp = tearLips(w);
          const u = side < 0 ? lp[0] : lp[1];
          const fast = q(), vu = side * (0.25 + 3.2 * fast * fast * fast), vw = (q() - 0.5) * 1.6, vn = (q() - 0.45) * 1.2;
          const sec = age / rate;
          const [x0, y0] = unrip(u, w, t);
          const pos = (a) => onTear(x0 + vu * a, y0 + vw * a, vn * a);
          const k = rf.glow * lp[2] * (1 - age) * (1 - age) * (0.3 + 1.6 * q() * q());
          if (k > 0.01) fxs.push(pos(Math.max(0, sec - 1 / 150)), pos(sec), 0.0012, 0.003 + 0.007 * q() * q() * q(), [1.1 * k, 1.8 * k, 4.2 * k], 4);
        }
      }

      const ARC_HULL = [];
      for (let z = -4.1; z < 1.2; z += 0.55) for (const sx of [-1, 1]) ARC_HULL.push([sx * 2.05, 0.3, z], [sx * 1.75, 0.55, z]);
      for (let z = -3.1; z < 1.0; z += 0.6) ARC_HULL.push([0.78, 0.2, z], [-0.78, 0.2, z], [0, 0.72, z]);
      let riftArcs = [];
      function planRiftArcs(t, rf, st) {
        riftArcs = [];
        arcLight.fill(0);
        if (rf.on <= 0.01) return;
        const H = tear.c1 - tear.c0;
        const gain = rf.glow * smoothstep(0.3, 0.7, rf.reach) * smoothstep(0.35, 0.85, rf.open) * (1 - smoothstep(T_SHUT - 0.35, T_SHUT - 0.15, t));
        for (let i = 0; i < 8; i++) {
          const x = t * 18 + i * 0.37, tick = Math.floor(x), age = x - tick;
          const q = FX.rng(tick * 131 + i * 29 + 11);
          if (q() > 0.34 + 0.32 * Math.min(1, rf.glow)) continue;
          const side = q() < 0.5 ? 0 : 1, w1 = tear.c0 + H * (0.02 + 0.96 * q()), dw = (q() < 0.5 ? -1 : 1) * (0.4 + 2.0 * q());
          const w2 = w1 + dw < tear.c0 + 0.3 || w1 + dw > tear.c1 - 0.3 ? w1 - dw : w1 + dw;
          const L1 = tearLips(w1), L2 = tearLips(w2);
          if (L1[2] < 0.6 || L2[2] < 0.6) continue;
          const across = i % 4 === 3, u1 = L1[side], u2 = L2[across ? 1 - side : side], out = (side ? 1 : -1) * (0.12 + 0.35 * q());
          if (across && t < T_ARR + 0.15) continue;
          const [x1, y1] = unrip(u1, w1, t), [x2, y2] = unrip(u2, w2, t), a = onTear(x1, y1, 0.12 * (q() - 0.3)), b = onTear(x2, y2, 0.12 * (q() - 0.3));
          const k = gain * (0.45 + 0.75 * q()) * (1.25 - 0.7 * age) * (across ? 0.7 : 1);
          const bow = across ? v3.scale(TN, -(0.35 + 0.55 * q())) : v3.add(v3.scale(TR, out), v3.scale(TN, 0.18 * q()));
          if (k > 0.02) riftArcs.push({ a, b, bow, k, across, w: across ? 0.0048 : 0.0062, seed: tick * 97 + i * 7, uv: [(x1 + x2) / 2 + (across ? 0 : out * 0.5), (y1 + y2) / 2] });
        }
        const tether = smoothstep(T_ARR + 0.18, T_ARR + 0.26, t) * (1 - smoothstep(T_ARR + 0.72, T_ARR + 0.86, t));
        if (st.arriving && tether > 0.01) {
          const near = [];
          for (const l of ARC_HULL) { const p = toWorld(st, l), d = v3.dot(TN, v3.sub(p, EXITP)); if (d > 0.05 && d < 2.2) near.push(p); }
          for (let i = 0; i < 3 && near.length; i++) {
            const x = t * 22 + i * 0.29, tick = Math.floor(x), age = x - tick;
            const q = FX.rng(tick * 211 + i * 31 + 5);
            if (q() > 0.55) continue;
            const b = near[Math.floor(q() * near.length)], rel = v3.sub(b, EXITP);
            const w = v3.dot(rel, TU) + (q() - 0.5) * 2.4, L = tearLips(w);
            if (L[2] < 0.3) continue;
            const u = v3.dot(rel, TR) < (L[0] + L[1]) / 2 ? L[0] : L[1], uv = unrip(u, w, t), a = onTear(uv[0], uv[1], 0.05), len = v3.len(v3.sub(b, a));
            if (len > 3.4 || len < 0.4) continue;
            const k = tether * (0.6 + 0.8 * q()) * (1.25 - 0.6 * age);
            riftArcs.push({ a, b, bow: v3.scale(TN, 0.2 + 0.4 * q()), k, w: 0.0055, seed: tick * 89 + i * 13, uv, hull: true });
          }
        }
        riftArcs.slice().sort((p, q) => q.k - p.k).slice(0, 4).forEach((c, i) => arcLight.set([c.uv[0], c.uv[1], Math.min(1.5, c.k), 0.8], i * 4));
      }
      function drawRiftArcs() {
        for (const c of riftArcs) {
          const hue = c.hull ? [2.1, 2.9, 5.0] : [0.76, 1.33, 3.04];
          boltW(c.a, c.b, c.seed, c.w * (c.hull ? 1.1 : 1.0), [hue[0] * c.k, hue[1] * c.k, hue[2] * c.k], c.hull ? 0.46 : c.across ? 0.26 : 0.34, c.bow, c.hull ? 2 : c.across ? 0 : 1, c.hull ? 0.25 : 0.8);
          footpoint(c.a, (c.hull ? 0.4 : 0.12) * c.k, c.seed);
          if (c.hull) footpoint(c.b, 0.55 * c.k, c.seed + 1);
        }
      }

      const TRAIL_SRC = [[0, 0.04, -4.1, 1.0], [1.75, 0.16, -4.25, 0.85], [-1.75, 0.16, -4.25, 0.85], [0.58, -0.3, -3.95, 0.55], [-0.58, -0.3, -3.95, 0.55], [1.95, 1.0, -3.9, 0.4], [-1.95, 1.0, -3.9, 0.4], [1.75, 0.16, 0.95, 0.7, 1], [-1.75, 0.16, 0.95, 0.7, 1]];
      function pushArrivalTrail(st, t) {
        if (!st.arriving) return;
        const kAft = smoothstep(0.1, 0.22, st.arrT) * (1 - smoothstep(0.55, 1.25, st.arrT));
        const kNose = smoothstep(0.02, 0.12, st.arrT) * (1 - smoothstep(0.36, 0.72, st.arrT));
        if (kAft <= 0.01 && kNose <= 0.01) return;
        const c = cameraPose(T_ARR + 0.3), f = v3.norm(v3.sub(c.target, c.eye));
        const deep = v3.add(EXITP, v3.scale(v3.norm(v3.add(f, v3.scale(FWD, -0.6))), 3.0));
        let n = 0;
        for (const [x, y, z, w, nose] of TRAIL_SRC) {
          n++;
          const k = nose ? kNose : kAft;
          if (k <= 0.01) continue;
          const p = toWorld(st, [x, y, z]);
          if (!frameState.emerged(p)) continue;
          const mid = v3.add(p, v3.scale(FWD, -0.6 * v3.len(v3.sub(p, EXITP))));
          const at = (u) => v3.lerp(v3.lerp(p, mid, u), v3.lerp(mid, deep, u), u);
          let prev = p, prev2 = p, e2 = 0;
          for (let i = 1; i <= 16; i++) {
            const u = i / 16, sway = v3.add(v3.scale(TR, (FX.noise1(u * 2.2 - t * 4 + n * 1.9, 29) * 0.3 + FX.noise1(u * 6.5 - t * 9 + n * 4.1, 33) * 0.12) * u),
              v3.scale(TU, (FX.noise1(u * 2.2 - t * 4 + n * 2.3, 31) * 0.3 + FX.noise1(u * 6.1 - t * 9 + n * 5.3, 35) * 0.12) * u));
            const q = v3.add(at(u), sway);
            const flow = Math.max(0, 0.55 + 1.1 * FX.noise1(u * 7 - t * 11 + n * 3.7, 23));
            const e = k * w * flow * smoothstep(0, 0.12, u) * (1 - u) * (1 - u);
            const r0 = 0.06 + 0.32 * (u - 1 / 16), r1 = 0.06 + 0.32 * u;
            if (i % 2 === 0) {
              const em = 0.5 * (e + e2);
              fxs.push(prev2, q, r0 - 0.02, r1, [0.02 * em, 0.11 * em, 0.46 * em], 3.5);
              prev2 = q;
            }
            fxs.push(prev, q, r0 * 0.45, r1 * 0.45, [0.03 * e, 0.1 * e, 0.26 * e], 2);
            prev = q; e2 = e;
          }
          for (let j = 0; j < 2; j++) {
            const u = fract(j * 0.5 + t * 2.6 + n * 0.37), a = at(u), b = at(Math.max(0, u - 0.05));
            const e = k * w * (1 - u) * smoothstep(0.02, 0.15, u);
            fxs.push(a, b, 0.007, 0.002, [0.3 * e, 0.7 * e, 1.4 * e], 3);
          }
        }
      }

      const SEAM_ROWS = (() => {
        const tq = T_SHUT - 0.42, rf = { ...riftAt(tq), open: 0 }, out = [], row = [0, 0, 0];
        for (let k = 0; k < TEAR_N; k++) {
          const [l, r, pres] = tearRow(tq, rf, k, row);
          if (pres > 0.2) out.push([(l + r) / 2, tear.W0 + ((tear.W1 - tear.W0) * k) / (TEAR_N - 1), pres, (r - l) / 2]);
        }
        return out;
      })();
      const RESIDUE = (() => {
        const r = FX.rng(15031), out = [], n = ctx.pick({ low: 70, medium: 110, high: 170, ultra: 220 });
        for (let i = 0; i < n; i++) {
          const [u, w, pres, hw] = SEAM_ROWS[Math.floor(r() * SEAM_ROWS.length)];
          const u0 = u + (r() - 0.5) * (0.25 + hw * 0.8), w0 = w + (r() - 0.5) * 0.25;
          const born = T_SHUT - 0.3 + 0.5 * r() * r();
          const v = v3.add(v3.add(v3.scale(FWD, -(0.12 + 0.5 * r() * r())), v3.scale(TU, (r() - 0.5) * 0.2)), v3.add(v3.scale(TR, (r() - 0.5) * 0.3), v3.scale(TN, (r() - 0.5) * 0.3)));
          out.push({ u: u0, w: w0, born, v, life: Math.min(0.5 + 1.3 * r(), 11.45 - born), k: (0.25 + 1.5 * Math.pow(r(), 3)) * pres, a: r() * TAU, f: 7 + 16 * r() });
        }
        return out;
      })();
      const coolTint = (u) => (u < 0.35 ? v3.lerp([0.45, 0.65, 2.2], [0.75, 0.22, 1.25], u / 0.35) : v3.lerp([0.75, 0.22, 1.25], [0.9, 0.11, 0.05], sat((u - 0.35) / 0.45)));
      function pushResidue(st, t) {
        if (t < T_SHUT - 0.3 || t > T_SHUT + 1.75) return;
        for (const s of RESIDUE) {
          const age = t - s.born;
          if (age <= 0 || age >= s.life) continue;
          const u = age / s.life, p0 = onLip(s.u, s.w, s.born, 0);
          const at = (a) => v3.add(p0, v3.scale(s.v, a * (1 - 0.18 * a)));
          const c = coolTint(u), fade = smoothstep(0, 0.12, u) * (1 - u) * Math.sqrt(1 - u);
          const tw = 0.65 + 0.35 * Math.sin(s.f * t + s.a * 3);
          const k = 1.5 * s.k * fade * tw;
          if (k < 0.01) continue;
          fxs.push(at(Math.max(0, age - 0.02)), at(age), 0.002, 0.0045 + 0.004 * Math.min(1, s.k), [c[0] * k, c[1] * k, c[2] * k], 4);
        }
        if (st.visible) for (const [t0, dur, seed] of [[T_SHUT + 0.04, 0.2, 3], [T_SHUT + 0.55, 0.14, 11]]) {
          if (t < t0 || t > t0 + dur) continue;
          const q = FX.rng(Math.floor((t - t0) * 30) * 37 + seed), k = (1 - (t - t0) / dur) * (0.55 + 0.45 * q());
          const a = ARC_HULL[Math.floor(q() * ARC_HULL.length)], near = ARC_HULL.filter((l) => l !== a && v3.len(v3.sub(l, a)) > 0.45 && v3.len(v3.sub(l, a)) < 1.3);
          if (!near.length) continue;
          const b = near[Math.floor(q() * near.length)], wa = toWorld(st, a), wb = toWorld(st, b);
          boltW(wa, wb, Math.floor((t - t0) * 30) * 13 + seed, 0.0042, [1.5 * k, 2.2 * k, 5.2 * k], 0.42, dirToWorld(st, v3.scale(v3.norm([a[0], a[1], 0]), 0.22)), 1);
          footpoint(wa, 0.35 * k, seed);
          footpoint(wb, 0.3 * k, seed + 1);
        }
      }

      function pushBlade(t) {
        const tau = t - T_JUMP;
        const k = smoothstep(0.24, 0.38, tau) * (1 - smoothstep(0.5, 0.72, tau));
        if (k <= 0.003) return;
        const z = -4.2 + stretchJS(-4.2, tau, 0, false);
        const base = v3.add(shipAt(t).pos, v3.scale(UP, 0.05));
        const tail = v3.add(base, v3.scale(FWD, z));
        const N = 18;
        for (let i = 0; i < N; i++) {
          const u0 = i / N, u1 = (i + 1) / N;
          const a = v3.lerp(tail, JP, Math.pow(u0, 1.6)), b = v3.lerp(tail, JP, Math.pow(u1, 1.6));
          const r0 = 0.015 + 0.3 * (1 - u0) * (1 - u0) * smoothstep(0, 0.12, u0 + 0.03), r1 = 0.015 + 0.3 * (1 - u1) * (1 - u1);
          const f = k * (1 - 0.3 * u1);
          fxs.push(a, b, r0, r1, [0.34 * f, 0.62 * f, 1.7 * f], 3);
          fxs.push(a, b, r0 * 0.2, r1 * 0.2, [3.0 * f, 3.8 * f, 6.0 * f], 4);
        }
      }

      const arrHeatAt = (t) => (t < T_ARR ? 0 : smoothstep(T_ARR + 0.08, T_ARR + 0.25, t) * Math.exp(-Math.max(0, t - T_ARR - 0.7) / 0.65) * (1 - smoothstep(10.8, 11.6, t)));
      const WISPS = Array.from({ length: 9 }, (_, i) => {
        const r = FX.rng(15500 + i * 23);
        return { sx: i % 2 ? 1 : -1, z: i < 6 ? -4.2 : 0.8, born: 0.45 + 1.3 * r(), life: 0.7 + 0.8 * r(), a: r() * TAU, v: 0.25 + 0.4 * r(), seed: Math.floor(r() * 1000) };
      });
      function pushWisps(st, t) {
        const h = arrHeatAt(t);
        if (h <= 0.01 || t < T_ARR) return;
        for (const w of WISPS) {
          const age = t - T_ARR - w.born;
          if (age <= 0 || age >= w.life) continue;
          const at = (a) => toWorld(st, [w.sx * 1.75 + Math.cos(w.a) * (0.12 + w.v * a * 0.6) + 0.08 * FX.noise1(a * 5 + w.seed, 41), 0.16 + Math.sin(w.a) * (0.12 + w.v * a * 0.6) + 0.08 * FX.noise1(a * 5 + w.seed, 42), w.z - w.v * a * 1.6]);
          const k = h * Math.sin(Math.PI * age / w.life) * 0.55;
          for (let n = 1; n <= 5; n++) {
            const a1 = Math.max(0, age - 0.35) + Math.min(age, 0.35) * (n / 5);
            const a0 = Math.max(0, a1 - 0.025);
            const e = k * (n / 5);
            fxs.push(at(a0), at(a1), 0.008, 0.008, [0.22 * e, 0.14 * e, 0.6 * e], 2);
          }
        }
      }

      function strobeAt(t) {
        const u = fract(t / 1.5 + 0.18) * 1.5;
        return (u < 0.05 ? 1 : 0) + (u > 0.14 && u < 0.19 ? 1 : 0);
      }

      const la = new Float32Array(80), lb = new Float32Array(80), lc = new Float32Array(80);
      const tearLight = { a: [0, 0, 0], b: [0, 0, 0], col: [0, 0, 0] };
      const MOUTH_S = -EXIT + v3.dot(TN, UP) / v3.dot(TN, FWD);
      const mouthAt = (st) => (st.arriving ? smoothstep(0.08, 0.18, st.arrT) * (1 - smoothstep(0.45, 0.72, st.arrT)) : 0);
      function shipLights(t, charge, fill, thrust, arrFlash, rf, st) {
        la.fill(0); lb.fill(0); lc.fill(0);
        const set = (i, a, b, r, col) => { la.set([a[0], a[1], a[2], r], i * 4); lb.set([b[0], b[1], b[2], 0], i * 4); lc.set([col[0], col[1], col[2], 1], i * 4); };
        const e = 0.015 + thrust * thrust * 0.9;
        set(0, [0, 0.0, -4.75], [0, 0.0, -5.4], 0.35, [0.55 * e, 1.15 * e, 2.8 * e]);
        const reach = -0.0 - 3.6 * fill;
        const g = Math.max(charge, 0.85 * fill * (1 - smoothstep(T_JUMP, T_JUMP + 0.1, t))) * (0.62 + 0.25 * Math.sin(TAU * pulsePhase(t)));
        const br = breathAt(t);
        let surge = 0;
        for (const a of BANK_AT) { const since = t - a; if (since > 0 && t < T_JUMP) surge = Math.max(surge, smoothstep(0, 0.18, since) * Math.exp(-since * 2.2)); }
        const gs = g * (1 + 1.3 * surge);
        for (const [i, sx] of [[1, 1], [2, -1]]) set(i, [sx * 1.38, 0.5, 0.2], [sx * 1.38, 0.5, reach - 0.05], 0.1, [lerp(0.5 * gs, 0.55, br), lerp(1.3 * gs, 0.66, br), lerp(4.1 * gs, 0.95, br)]);
        set(3, [-0.2, 0.9, 0.42], [-0.2, 0.9, 0.42], 0.08, [0.05, 0.026, 0.008]);
        set(4, [-1.08, 0.42, -2.28], [-1.08, 0.42, -2.28], 0.08, [0.045, 0.024, 0.008]);
        set(5, [-0.78, 0.24, 2.34], [-0.78, 0.24, 2.34], 0.07, [0.03, 0.016, 0.005]);
        set(6, [0.2, 0.9, 0.42], [0.2, 0.9, 0.42], 0.08, [0.04, 0.022, 0.007]);
        const s = strobeAt(t);
        set(7, [0, 1.55, -2.33], [0, 1.55, -2.33], 0.05, [0.22 * s, 0.22 * s, 0.25 * s]);
        const h3 = Math.pow(bellHeat(t), 3);
        set(8, [-0.55, -0.18, -4.05], [0.55, -0.18, -4.05], 0.22, [0.5 * h3, 0.14 * h3, 0.025 * h3]);
        const draw = t < T_JUMP ? Math.max(smoothstep(0.12, 0.9, charge), 0.6 * smoothstep(0.25, 1.4, t)) * (1 - br) : 0;
        const fl = draw * (0.85 + 0.15 * Math.sin(t * 23) + 0.1 * Math.sin(t * 57));
        for (const [i, sx] of [[9, 1], [10, -1]]) set(i, [sx * 1.75, 0.16, 1.2], [sx * 1.75, 0.16, 1.2], 0.55, [0.55 * fl, 1.6 * fl, 5.0 * fl]);
        const mouthFl = fl + (t < T_JUMP ? 0.45 * smoothstep(0.25, 1.4, t) * (1 - br) : 0);
        for (const [i, sx] of [[16, 1], [17, -1]]) set(i, [sx * 2.2, 0.45, 1.3], [sx * 2.15, 0.4, 0.6], 0.3, [0.14 * mouthFl, 0.45 * mouthFl, 1.6 * mouthFl]);
        const jg = charge * charge * (1 - smoothstep(T_JUMP + 0.08, T_JUMP + 0.3, t));
        for (const [i, sx] of [[18, 1], [19, -1]]) set(i, [sx * 1.75, 0.16, -4.7], [sx * 1.75, 0.16, -5.9], 0.28, [0.09 * jg + 0.03 * e, 0.3 * jg + 0.08 * e, 1.05 * jg + 0.22 * e]);
        set(15, [1.85, 0.82, 2.2], [1.85, 0.74, -0.9], 0.45, [0.32 * fl, 1.0 * fl, 3.4 * fl]);
        if (arcList.length) {
          const hot = arcList.slice().sort((p, q) => q.flick - p.flick);
          for (let j = 0; j < Math.min(4, hot.length); j++) {
            const q = hot[j], k = q.flick;
            set(11 + j, v3.lerp(q.a, q.b, 0.15), v3.lerp(q.a, q.b, 0.85), 0.14, [0.13 * k, 0.11 * k, 0.5 * k]);
          }
        }
        const mk = mouthAt(st);
        if (mk > 0.001) {
          let z = -2;
          for (let i = 0; i < 4; i++) z = MOUTH_S - stretchJS(z, -1, st.arrT, true);
          set(15, [0, 0.0, z - 0.4], [0, 0.45, z - 0.4], 0.9, [0.06 * mk, 0.5 * mk, 2.0 * mk]);
        }
        const gather = arrFlash * (0.25 + 0.75 * smoothstep(0.0, 0.3, t - T_ARR)) * (1 - smoothstep(T_SHUT - 0.1, T_SHUT + 0.4, t));
        const open = rf.on * rf.open * Math.min(1.4, rf.glow);
        const w0 = tear.mid - 0.28 * (tear.c1 - tear.c0), w1 = tear.mid + 0.28 * (tear.c1 - tear.c0);
        const u = (w) => { const [l, r] = tearLips(w); return (l + r) / 2; };
        tearLight.a = onTear(u(w0), w0, -0.15);
        tearLight.b = onTear(u(w1), w1, -0.15);
        const dying = smoothstep(T_SHUT - 0.45, T_SHUT - 0.05, t) * Math.exp(-Math.max(0, t - T_SHUT) / 0.25);
        tearLight.col = [0.25 * open + 0.2 * gather + 0.12 * dying, 3.0 * open + 2.4 * gather + 0.9 * dying, 18 * open + 13 * gather + 4.5 * dying];
      }

      const pa = new Float32Array(64), pb = new Float32Array(64), pcol = new Float32Array(64), pdd = new Float32Array(64);
      function plumes(st, t, charge, thrust) {
        let n = 0;
        const add = (p, len, d, r, col, turb, spread, kind = 0, front = 0, tail = 0) => {
          if (n >= 16 || !frameState.emerged(p)) return;
          pa.set([p[0], p[1], p[2], len], n * 4);
          pb.set([d[0], d[1], d[2], r], n * 4);
          pcol.set([col[0], col[1], col[2], turb], n * 4);
          pdd.set([spread, front, tail, kind], n * 4);
          n++;
        };
        if (!st.visible) return 0;
        const at = (l) => toWorld(st, l);
        const gone = 1 - smoothstep(0.3, 0.42, st.tau), railEase = 1 - 0.32 * smoothstep(0.08, 0.2, st.tau);
        const drawn = st.tau > 0 ? stretchJS(5.8, st.tau, 0, false) - stretchJS(-4.2, st.tau, 0, false) : 0;
        const long = 1 + Math.min(1.1, drawn * 0.045), flare = 0.02 * smoothstep(0.05, 0.2, st.tau);
        const comet = st.tau > 0 ? 1 + 0.3 * Math.exp(-st.tau / 0.05) : 1;
        const surge = st.tau > 0 ? smoothstep(0, 0.012, st.tau) * (1 - smoothstep(0.035, 0.07, st.tau)) : 0;
        const back = dirToWorld(st, [0, 0, -1]);
        const k = thrust * gone;
        const flick = 1 + 0.08 * FX.noise1(t * 23, 7);
        const hot = Math.min(1.5, Math.max(0.06, 2.35 * k - 0.2) * (1 + 0.3 * surge)) * (1 - 0.35 * smoothstep(0.1, 0.3, st.tau));
        const wide = (len, R, tan) => lerp(tan, (R * 0.6) / len, surge);
        const lm = (0.4 + 2.3 * k) * flick * comet * long, ls = (0.3 + 1.5 * k) * flick * comet * long;
        const full = sat(k * 2.6), thin = lerp(0.5, 1, full), open = lerp(0.095, 0.11, full);
        const Lm = Math.max(lm * 1.3, 2.8), Ls = Math.max(ls * 1.3, 2.0), dim = lerp(0.8, 1, full);
        add(at([0, 0.04, -3.88]), Lm + 0.2, back, 0.22 * thin, [0.1 * hot * dim, 0.42 * hot * dim, 1.0 * hot * dim], 0.8, wide(Lm, 0.22, open + flare));
        for (const sx of [-1, 1]) add(at([sx * 0.58, -0.3, -3.76]), Ls + 0.15, back, 0.135 * thin, [0.09 * hot * dim, 0.38 * hot * dim, 0.95 * hot * dim], 0.8, wide(Ls, 0.135, open + 0.008 + flare));
        const g = charge * railEase, lr = (0.4 + 2.2 * g * g) * comet * long;
        for (const sx of [-1, 1]) add(at([sx * 1.75, 0.16, -4.22]), lr, back, 0.12, [(0.012 + 0.24 * g * g) * gone, (0.028 + 0.8 * g * g) * gone, (0.08 + 2.2 * g * g) * gone], 0.85, 0.095 + flare);
        if (st.arriving) {
          const brake = smoothstep(0.12, 0.2, st.arrT) * (1 - smoothstep(0.5, 1.0, st.arrT));
          if (brake > 0.01) {
            const puls = 0.65 + 0.35 * FX.noise1(t * 53, 9);
            for (const sx of [-1, 1]) add(at([sx * 0.47, 0.2, 3.1]), 1.7 + 0.9 * brake, dirToWorld(st, v3.norm([sx * 0.62, 0.1, 0.78])), 0.05, [0.07 * brake * puls, 0.1 * brake * puls, 0.22 * brake * puls], 0.95, 0.5);
          }
        }
        for (const [t0, p, d, dur] of PUFFS) {
          const u = t - t0;
          if (u <= 0 || u > dur + 0.14) continue;
          const V = 13, front = V * u, tail = V * Math.max(0, u - dur);
          add(at(p), Math.min(2.2, front + 0.2), dirToWorld(st, d), 0.05, [0.3, 0.35, 0.45], 0.9, 1.05, 2, front, tail);
          if (u < dur) add(at(p), 0.12, dirToWorld(st, d), 0.035, [0.7, 0.9, 1.4], 0.3, 0.6);
        }
        return n;
      }

      const HULL = [
        [[0, 0.05, -5.0], 1.0, [0, 0.05, 0.5], 1.0], [[0, 0.05, 0.5], 0.78, [0, 0, 5.75], 0.3],
        [[1.75, 0.16, -4.35], 0.68, [1.75, 0.16, 1.15], 0.66], [[-1.75, 0.16, -4.35], 0.68, [-1.75, 0.16, 1.15], 0.66],
        [[1.25, -0.7, -3.05], 0.7, [1.25, -0.7, -1.85], 0.7], [[-1.25, -0.7, -3.05], 0.7, [-1.25, -0.7, -1.85], 0.7],
        [[0, 0.9, -2.35], 0.5, [0, 1.15, 0.25], 0.4],
        [[1.85, 0.6, -4.0], 0.4, [1.95, 1.1, -4.1], 0.35], [[-1.85, 0.6, -4.0], 0.4, [-1.95, 1.1, -4.1], 0.35],
      ];
      const capA = new Float32Array(HULL.length * 3), capB = new Float32Array(HULL.length * 3);
      const hullOutline = (f, st) => {
        const m = f.camera.viewProj, k = f.camera.pixelScale / f.height;
        const end = (out, i, l, r) => {
          const p = toWorld(st, l), q = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
          const s = project(f.camera, p, f.width, f.height);
          out[i * 3] = s ? s[0] / f.height : -9; out[i * 3 + 1] = s ? s[1] / f.height : -9; out[i * 3 + 2] = s ? r * k / q : 0;
        };
        HULL.forEach(([a, ra, b, rb], i) => { end(capA, i, a, ra); end(capB, i, b, rb); });
      };
      const project = (cam, p, w, h) => {
        const m = cam.viewProj;
        const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
        const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
        const q = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
        if (q <= 0.01) return null;
        return [(x / q * 0.5 + 0.5) * w, (y / q * 0.5 + 0.5) * h];
      };

      const camera = (t) => {
        const { eye, target, fov } = cameraPose(t);
        const roll = 0.085;
        const fwd = v3.norm(v3.sub(target, eye));
        const right = v3.norm(v3.cross(fwd, [0, 1, 0]));
        const upv = v3.cross(right, fwd);
        const up = v3.add(v3.scale(upv, Math.cos(roll)), v3.scale(right, Math.sin(roll)));
        let kick = 0.12 * FX.pulse(t, T_JUMP + 0.13, 0.04, 0.3) + 0.008 * smoothstep(3.6, T_JUMP, t) * (t < T_JUMP ? 1 : 0) * (1 - breathAt(t)) + 0.035 * FX.pulse(t, T_ARR + 0.14, 0.08, 0.35);
        for (const [a] of CHARGE_STEPS) kick += 0.018 * FX.pulse(t, a + 0.08, 0.05, 0.18);
        if (kick <= 0) return { eye, target, up, fov };
        const reach = v3.len(v3.sub(target, eye)) * kick / 17;
        const jx = FX.noise1(t * 19, 11), jy = FX.noise1(t * 19, 12);
        return { eye, target: v3.add(target, v3.add(v3.scale(right, jx * reach), v3.scale(upv, jy * reach))), up, fov };
      };

      let frameState = null;
      hooks.shadow = (w) => {
        if (!frameState.st.visible) return;
        G.use(shadowProg, { ...frameState.u, uViewProj: w.shadow.vp });
        gl.bindVertexArray(vao);
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_INT, 0);
        gl.bindVertexArray(null);
      };
      const drawShip = (w, f) => {
        G.use(shipProg, {
          ...w.uniforms(), ...f.cameraUniforms(), ...frameState.u,
          uAO: aoTex, uAOMin: ship.min, uAOSize: ship.size,
          uSunDir: SHIP_SUN, uSunCol: w.look.sun,
          uPSurf: cap.surf.colors[0], uMapRot: MAP_ROT, uNeb: neb.colors[0],
          uPC: PC, uPR: PR, uThMax: THMAX, uPSunDir: P_SUN, uPSunCol: PSUN_COL,
        });
        gl.bindVertexArray(vao);
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_INT, 0);
        gl.bindVertexArray(null);
        G.setState({});
      };
      hooks.draw = (w, f) => {
        if (!frameState.st.visible) return;
        G.bind(f.scene);
        G.setState({ depthTest: true, depthWrite: true });
        drawShip(w, f);
      };

      return {
        reset() { world.reset(); },
        step() {},
        camera,
        motion(t) {
          const jump = smoothstep(5.45, 5.6, t) * (1 - smoothstep(5.98, 6.3, t));
          const arrive = smoothstep(7.95, 8.05, t) * (1 - smoothstep(8.85, 9.0, t));
          return jump + arrive > 0 ? { samples: 64, shutter: 0.5 - 0.36 * jump - 0.33 * arrive } : null;
        },
        render(f) {
          const t = f.time;
          const st = shipAt(t);
          const charge = chargeAt(t), fill = fillAt(t), thrust = thrustAt(t);
          const rf = riftAt(t);
          const arrFlash = 0.5 * rf.open + 0.55 * FX.pulse(t, T_ARR + 0.03, 0.12, 0.4);
          planArcs(t, charge);
          if (t > T_RIFT - 0.05 && t < T_SHUT + 0.75) { tearBuild(t, rf); lensFit(f.camera, t, f.width, f.height); }
          else lens.amt = 0;
          if (lens.amt > 0) {
            const home = cameraPose(t).eye;
            lens.amt *= 1 - smoothstep(0.03, 0.15, v3.len(v3.sub(f.camera.eye, home)) / v3.len(v3.sub(home, S0)));
          }
          shipLights(t, charge, fill, thrust, arrFlash, rf, st);
          planRiftArcs(t, rf, st);
          cutBuild(st, t);
          const model = basisMatrix(st);
          const rel = v3.sub(f.camera.eye, st.pos);
          const camL = [v3.dot(rel, st.port), v3.dot(rel, st.up), v3.dot(rel, FWD)];
          const jumping = st.tau > 0 ? smoothstep(0.0, 0.12, st.tau) : 0;
          const braking = st.arriving ? 0.6 * Math.pow(1 - sat((st.arrT - 0.54 * ARR_LAG) / ARR_RUSH), 2) + 0.12 * smoothstep(0.4, 0.55, st.arrT) * (1 - smoothstep(0.75, 1.15, st.arrT)) : 0;
          const clip = st.arriving ? [TN[0], TN[1], TN[2], -v3.dot(TN, EXITP)] : [0, 0, 0, 1];
          const slit = st.arriving ? 1 - smoothstep(0.34, 0.5, st.arrT) : 0;
          const fresh = st.arriving ? 1 - smoothstep(0.12, 0.3, st.arrT) : 0;
          const emerged = (p) => clip[0] * p[0] + clip[1] * p[1] + clip[2] * p[2] + clip[3] >= 0;
          frameState = {
            st, emerged,
            u: {
              uClip: clip, uSlit: slit, uFresh: fresh, uRag: [1.5 * slit, t], uNoise: ctx.noise.noise,
              uModel: model, uF: FWD, uJump: [st.tau, JDIST, Math.max(0, st.arrT), st.arriving ? 1 : 0],
              uShip: [charge, fill, pulsePhase(t), thrust], uState: [t, Math.max(jumping, braking), strobeAt(t), t >= T_ARR ? 0.55 * Math.exp(-(t - T_ARR) * 1.6) * (1 - smoothstep(DUR - 1.2, DUR - 0.2, t)) : 0],
              uLA: la, uLB: lb, uLC: lc, uCamL: camL, uBreath: breathAt(t),
              uBellHeat: bellHeat(t), uArrHeat: arrHeatAt(t), uTearA: tearLight.a, uTearB: tearLight.b, uTearCol: tearLight.col,
              uDeploy: [deployAt(t, 0), deployAt(t, 1), deployAt(t, 2)], uTurn: (TAU * t) / DUR + 0.6,
            },
          };
          world.shadowCenter = st.visible ? v3.add(st.pos, v3.scale(FWD, 0.4)) : S0;

          const since = t - (T_JUMP + 0.08);
          const wakeFade = since > 0 ? smoothstep(0, 0.12, since) * (1 - smoothstep(6.6, 7.5, t)) : 0;
          const tau = t - T_JUMP;
          const head = since > 0 ? (tau < 0.4 ? Math.max(0, Math.min(JDIST - 2, stretchJS(-4.2, tau, 0, false) - 1.7)) : JDIST + 1) : 0;
          const wk = wakeFade * (2.4 * Math.exp(-since * 2.2) + 0.5 * Math.exp(-since * 0.7));
          const wakeCol = since > 0 ? [300 * wk, 520 * wk, 1500 * wk] : [0, 0, 0];

          world.render(f, {
            environment: () => f.environment(envProg, {
              ...world.uniforms(), uSurf: sharp.surf.colors[0], uGeo: sharp.surf.colors[1], uCloudTex: sharp.clouds.colors[0], uMapRot: MAP_ROT,
              uSurfCap: cap.surf.colors[0], uGeoCap: cap.surf.colors[1], uCloudCap: cap.clouds.colors[0],
              uThMax: THMAX, uPC: PC, uPR: PR, uPSunDir: P_SUN, uPSunCol: PSUN_COL, uFlow: FLOW,
              uLoop: t / DUR, uStretch: stretchAt(t) * lerp(0.12, 0.48, smoothstep(T_JUMP + 0.05, T_JUMP + 0.35, t)) * (1 - smoothstep(5.98, 6.6, t)), uJumpDir: v3.norm(v3.sub(JP, f.camera.eye)),
              uWakeA: wakeA, uWakeB: v3.add(wakeA, v3.scale(FWD, Math.max(1, Math.min(head, 120)))), uWakeCol: wakeCol,
              uNeb: neb.colors[0], uDustT: veil.colors[0],
              uRiftP: EXITP, uRiftCol: v3.scale([0.05, 0.22, 0.95], rf.on * rf.glow * (0.15 * rf.reach + 0.85 * rf.open)
                + 0.4 * smoothstep(T_SHUT - 0.45, T_SHUT - 0.05, t) * Math.exp(-Math.max(0, t - T_SHUT) / 0.25)),
              uFlashP: arrFlash > 0.03 ? EXITP : JP,
              uFlashCol: arrFlash > 0.03 ? [900 * arrFlash, 3200 * arrFlash, 13000 * arrFlash] : v3.scale([3300, 5700, 14400], FX.pulse(t, T_JUMP + 0.42, 0.04, 0.3)),
              uEvent: v3.scale([0.3, 0.55, 1.5], smoothstep(-0.02, 0.012, t - T_JUMP - 0.4) * Math.exp(-Math.max(0, t - T_JUMP - 0.4) / 0.09)),
              uLensAt: lens.at, uLensAB: lens.ab, uLensAmt: lens.amt,
            }),
          });

          const hdr = f.transparent();
          pushStars(f, t);
          stars.draw(f, { soft: 1.0, haloGain: 0.05, minPx: 1.05 });
          drawStreaks(f);

          const tailLen = Math.max(2, head * 0.55 * smoothstep(0.3, 1.8, since));
          if (wakeFade > 0.001) {
            braidBuild(since, head, tailLen);
            const ww = Math.ceil(f.width / 2), hh = Math.ceil(f.height / 2);
            if (!wakeTarget || wakeTarget.w !== ww || wakeTarget.h !== hh) {
              G.destroyTarget(wakeTarget);
              wakeTarget = G.target(ww, hh, ['rgba16f']);
            }
            G.pass(wakeProg, wakeTarget, {
              ...f.camera.uniforms(ww, hh), uSceneDepth: f.depth, uNoise: ctx.noise.noise, uBraid: braidTex,
              uA: wakeA, uF: FWD, uE1: E1, uE2: E2, uLen: JDIST, uHead: head, uAge: since, uFade: wakeFade,
              uSteps: ctx.pick({ low: 40, medium: 56, high: 80, ultra: 112 }), uJit: f.capture ? f.noiseFrame : 0, uFxStrata: FX.strata,
            });
            G.pass(addProg, hdr, { uSrc: wakeTarget.colors[0], uViewport: [f.width, f.height] }, { blend: 'add' });
          }

          if (rf.on > 0.005) {
            f.overlay(riftProg, {
              uNoise: ctx.noise.noise, uE: EXITP, uN: TN, uR: TR, uU: TU, uTear: tear.data,
              uSpanW: [tear.W0, tear.W1], uSpanU: tear.span, uThroat: throat, uAxis: tunnelAxis, uArc: arcLight,
              uRipA: RIP_A, uRipB: RIP_B, uOpening: t < T_ARR ? 1 : 0,
              uOpen: rf.open, uGlow: rf.glow, uClock: t, uLive: rf.live, uPx: (2 * Math.tan(f.camera.fovy / 2)) / f.height,
              uMeet: Math.exp(-sq((t - (T_SHUT - 0.2)) / 0.14)), uShut: burst(t, STEPS_SHUT, 0.2),
              uReach: rf.reach, uCut: cutTex, uCutBox: cutBox, uCutOn: cutOn, uCome: [v3.dot(FWD, TR), v3.dot(FWD, TU), v3.dot(FWD, TN)],
              uJit: f.noiseFrame,
            }, 'premult');
          }

          const nPlume = plumes(st, t, charge, thrust);
          if (nPlume) f.overlay(plumeProg, { uPa: pa, uPb: pb, uPc: pcol, uPd: pdd, uN: nPlume, uLoopT: t, uJit: f.capture ? f.noiseFrame : 0 }, 'add');

          fxs.clear();
          pushGrit(t, f.camera.eye);
          if (st.visible) {
            pushArcs(st);
            pushCorona(st, t, charge);
            pushWisps(st, t);
            pushIntake(st, t, charge);
            pushLamps(st, t, charge);
            pushSmear(st, t, f.camera.eye);
          }
          pushSpray(t);
          pushBridges(t, rf);
          pushBranches(t, rf);
          pushCutSparks(t);
          pushEmbers(t);
          pushWake(since, wakeFade, head);
          pushBlade(t);
          pushRiftArcs(t, rf);
          if (rf.on > 0.01) drawRiftArcs();
          pushArrivalTrail(st, t);
          pushResidue(st, t);
          fxs.draw(f, { soft: 0.12, haloGain: 0.09, minPx: 0.8 });
          if (st.visible && pushCutContour(st, t, f.camera.eye)) {
            cutGlow.draw(f, { soft: 0.3, haloGain: 0.1, minPx: 0.8 });
            cutLines.draw(f, { soft: 0.08, haloGain: 0.12, minPx: 0.9 });
          }
          const fj = project(f.camera, JP, f.width, f.height);

          const fs = project(f.camera, S0, f.width, f.height);
          const tj = t - (T_JUMP + 0.4);
          let core = 0, streak = 0, tail = 0, punch = 0, after = 0, ax = [1, 0], mouthU = [0, 0, 0];
          if (fj && fs) {
            const d = [fj[0] - fs[0], fj[1] - fs[1]], al = Math.hypot(d[0], d[1]) || 1;
            ax = [d[0] / al, d[1] / al];
            if (tj > -0.12 && t < 8.4) {
              const rise = smoothstep(-0.12, 0.02, tj);
              core = rise * (Math.exp(-Math.max(0, tj) / 0.16) + 0.035 * Math.exp(-Math.max(0, tj) / 0.9) * (0.75 + 0.25 * Math.sin(t * 37))) * (1 - smoothstep(7.4, 8.3, t));
              streak = rise * Math.exp(-Math.max(0, tj) / 0.22) * (1 - smoothstep(0.3, 0.65, tj));
              tail = rise * Math.exp(-Math.max(0, tj) / 0.3);
              punch = smoothstep(-0.033, 0.0, tj) * Math.exp(-Math.max(0, tj) / 0.08);
            }
            after = smoothstep(6.0, 6.5, t) * (1 - smoothstep(6.8, 7.8, t));
          }
          const focus = (0.14 * smoothstep(3.6, T_JUMP, t) + 0.86 * smoothstep(T_JUMP - 0.02, T_JUMP + 0.3, t)) * (1 - smoothstep(T_JUMP + 0.38, T_JUMP + 0.55, t));
          const mk = mouthAt(st);
          if (mk > 0.001) {
            const m = project(f.camera, v3.add(S0, v3.scale(FWD, MOUTH_S)), f.width, f.height);
            if (m) mouthU = [m[0], m[1], 0.55 * mk * (0.93 + 0.07 * Math.sin(t * 37))];
          }
          if (core + streak + tail + punch + after + mouthU[2] + (fj ? focus : 0) > 0.002) {
            f.overlay(flareProg, { uViewport: [f.width, f.height], uPos: fj || [-1e4, -1e4], uAxis: ax, uCore: core, uStreak: streak, uTail: tail, uPunch: punch, uAfter: after, uClock: t, uMouth: mouthU, uFocus: fj ? focus : 0 }, 'add');
          }
          if (charge > 0.15 && t < T_JUMP + 0.16) {
            const fl = project(f.camera, v3.add(S0, v3.scale(FWD, 16.5)), f.width, f.height);
            if (fl && fj) {
              const snap = 0.45 * FX.easeOutExpo(sat((t - T_JUMP) / 0.15));
              const c = [lerp(fl[0], fj[0], snap) / f.width, lerp(fl[1], fj[1], snap) / f.height];
              const fa = project(f.camera, v3.add(S0, v3.scale(FWD, 22)), f.width, f.height) || fj;
              const ax = [fa[0] - fl[0], fa[1] - fl[1]], al = Math.hypot(ax[0], ax[1]) || 1;
              const k = 0.13 * charge * charge * (1 - smoothstep(0.02, 0.15, t - T_JUMP));
              const hold = smoothstep(5.37, 5.45, t) * (t < T_JUMP ? 1 : 0);
              if (k > 0.002) hullOutline(f, st);
              if (k > 0.002) f.distortion(lensProg, { uCapA: capA, uCapB: capB, uPC: PC, uPR: PR, uPos: c, uAxis: [ax[0] / al, ax[1] / al], uK: k, uShim: (3 / 1080) * charge * charge * (1 - 0.85 * hold), uTime: Math.min(t, 5.4) });
            }
          }

          const S = stretchAt(t);
          if (fj && S > 0.02 && t < 6.2) {
            const amt = (0.012 * smoothstep(0.02, 0.2, S) * S + 0.003 * smoothstep(0.02, 0.2, S)) * (1 - smoothstep(5.85, 6.05, t))
              + 0.016 * Math.exp(-sq((t - 5.64) / 0.07));
            f.distortion(distProg, { uPC: PC, uPR: PR, uPos: [fj[0] / f.width, fj[1] / f.height], uAmt: amt, uLoopT: t });
          }
        },
        look(t) {
          const dip = 0.16 * smoothstep(5.93, 5.99, t) * (1 - smoothstep(6.25, 6.9, t))
            + 0.07 * smoothstep(T_ARR + 0.02, T_ARR + 0.14, t) * (1 - smoothstep(T_ARR + 0.6, T_ARR + 1.2, t));
          const jumpGlow = FX.pulse(t, T_JUMP + 0.34, 0.14, 0.25);
          return {
            exposure: world.look.exposure * (1 - dip), bloom: 0.075 + 0.02 * jumpGlow, bloomRadius: 1.0,
            aberration: 0.0002 + 0.0005 * jumpGlow, vignette: 0.28, saturation: 1.04, contrast: 1.01,
            streak: lerp(0.05, 0.015, smoothstep(T_JUMP - 0.15, T_JUMP, t) * (1 - smoothstep(6.3, 6.8, t))), streakThreshold: 2.0, streakTint: [0.4, 0.6, 1.0],
            flash: [0, 0, 0],
          };
        },
      };
    },
  });
})();
