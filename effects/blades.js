(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;
  const TAU = Math.PI * 2;
  const T = 12;
  const sstep = FX.smoothstep, clamp = FX.clamp, lerp = FX.lerp, sat = FX.sat;
  const norm = v3.norm, add = v3.add, sub = v3.sub, scl = v3.scale, dot = v3.dot, cross = v3.cross, len = v3.len;
  const wrapT = (t) => ((t % T) + T) % T;
  const rotAxis = (v, k, a) => {
    const c = Math.cos(a), s = Math.sin(a), kv = dot(k, v) * (1 - c), x = cross(k, v);
    return [v[0] * c + x[0] * s + k[0] * kv, v[1] * c + x[1] * s + k[1] * kv, v[2] * c + x[2] * s + k[2] * kv];
  };

  const SC = 1.22;
  const LB = 0.92 * SC;
  const BASE = 0.012 * SC;
  const reach = (s) => (BASE + s * LB) * SC;
  const SKIM_Y = 0.022 + 0.893 * reach(1);
  const COL = [[0.28, 0.76, 1.0], [1.0, 0.55, 0.15], [1.0, 0.22, 0.44]];
  const MOON = norm([0.36, 0.26, -0.9]);
  const SHADOW_DIR = MOON;
  const REFL_WIDE = 1.45;
  const REFL_DRAW = 1.0;

  const P1 = [0.02, 1.58, 0.35], P2 = [-0.45, 2.1, 0.12], P3 = [-0.62, 1.34, 0.65], P4 = [0.72, 1.98, 0.15], P5 = [0.0, 1.52, 0.55];
  const LOW = (P) => [P[0], P[1] - 0.26, P[2]];
  const P5B = add(P5, scl(norm([0.66, -0.66, 0.36]), 0.27));
  const CLASH = [
    { t: 2.45, p: P1, a: 0, b: 2, k: 0.85 },
    { t: 3.15, p: P2, a: 0, b: 2, k: 0.7 },
    { t: 4.35, p: P3, a: 1, b: 0, k: 0.9 },
    { t: 5.15, p: P4, a: 2, b: 1, k: 0.8 },
    { t: 6.75, p: P5, a: 1, b: 0, k: 1.45 },
  ];
  const CONTACTS = [...CLASH, { t: 6.75, p: P5B, a: 2, b: 0, k: 0.95 }];
  for (const c of CONTACTS) c.p = LOW(c.p);
  const SKIM = { t0: 5.55, t1: 5.95, sword: 1 };
  const halfW = (s) => {
    let w = lerp(0.0294, 0.0214, s) - 0.0014 * Math.sin(Math.PI * Math.min(s / 0.8, 1));
    if (s < 0.02) w = lerp(0.0246, w, s / 0.02);
    if (s > 0.86) w *= Math.max(1 - Math.pow((s - 0.86) / 0.14, 1.3), 0);
    return w;
  };
  const halfT = (s) => lerp(0.0056, 0.0035, s) * (s > 0.86 ? (1 - Math.pow((s - 0.86) / 0.14, 1.7)) * 0.85 + 0.15 : 1);

  const K = (t, p, d, f = [0, 0, 1], o = {}) => ({ t, p, d: norm(d), f: norm(f), ...o });
  const HIT = (t, s, d, f = [0, 0, 1]) => K(t, [0, 0, 0], d, f, { hit: s });
  const ARC = (t0, t1, C, axis, v0, ang, R, n, ease = (u) => u, rad = () => 1, trail = 0) => {
    const ax = norm(axis), a0 = norm(v0), out = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, dir = rotAxis(a0, ax, ang * ease(u));
      const lag = trail * sstep(0, 0.22, u) * (1 - sstep(0.8, 1, u));
      out.push(K(lerp(t0, t1, u), add(C, scl(dir, R * rad(u))), rotAxis(dir, ax, -Math.sign(ang) * lag), ax));
    }
    return out;
  };

  const GREAT = { t0: 7.24, t1: 7.72, C: [0, 1.0, -2.0], axis: norm([-0.2057, 0.7347, 0.6464]), v0: norm([-0.9631, -0.2697, 0]), R: 1.2, ang: -Math.PI, rad: (u) => 0.9 + 0.42 * u, trail: -0.62 };
  const greatEase = (u) => { const a = u * u * (3 - 2 * u); return lerp(u, a, 0.65); };

  const TRACKS = [
    [
      K(0.0, [-1.35, 1.92, 0.05], [0.6, -0.78, 0.08]),
      K(0.62, [-1.2, 1.93, 0.1], [0.92, -0.39, 0.04], [0, 0, 1], { soft: 0.4 }),
      K(0.84, [-1.14, 1.9, 0.11], [0.98, -0.18, 0.02], [0, 0, 1], { soft: 0.5 }),
      K(1.06, [-1.42, 1.93, 0.0], [0.55, -0.82, 0.12], [0, 0, 1], { soft: 0.4 }),
      K(1.24, [-1.62, 1.98, -0.02], [-0.45, -0.89, 0.0]),
      K(1.39, [-1.7, 2.08, -0.1], [-0.95, -0.05, -0.3], [0.3, 0, 1]),
      K(1.55, [-1.66, 2.02, -0.15], [-0.55, 0.78, -0.3], [0.35, 0.1, 1]),
      K(1.95, [-1.42, 1.84, 0.0], [-0.52, 0.85, -0.05]),
      K(2.2, [-1.22, 1.87, 0.2], [0.76, 0.65, 0.05]),
      HIT(2.45, 0.62, [0.86, 0.36, 0.36]),
      K(2.66, [-1.02, 1.5, 0.5], [0.42, 0.9, 0.08]),
      K(2.9, [-1.55, 2.2, 0.35], [-0.74, 0.67, 0.05]),
      K(3.02, [-1.35, 2.22, 0.28], [0.74, 0.66, 0.1]),
      HIT(3.15, 0.62, [0.8, -0.5, -0.34]),
      K(3.38, [-1.38, 2.32, -0.25], [0.9, -0.2, -0.38]),
      K(3.72, [-1.75, 1.7, -0.6], [-0.25, -0.45, -0.86], [1, 0.2, 0]),
      K(3.86, [-2.0, 2.05, -0.45], [-0.9, 0.35, -0.2]),
      K(4.0, [-1.72, 2.05, -0.1], [0.36, 0.5, 0.78]),
      K(4.19, [-1.25, 2.4, 0.25], [0.55, 0.2, 0.8]),
      HIT(4.35, 0.6, [0.35, -0.86, 0.36]),
      K(4.56, [-1.35, 2.12, 0.28], [-0.18, -0.95, 0.25]),
      K(4.95, [-1.55, 1.3, 0.15], [-0.7, 0.55, -0.45], [0, 1, 0]),
      K(5.3, [-1.95, 2.2, -0.75], [-0.3, 0.9, -0.3]),
      K(5.56, [-0.95, 2.56, -0.8], [0.62, 0.74, -0.25]),
      K(5.82, [0.42, 2.58, -0.55], [0.98, -0.05, 0.18]),
      K(6.02, [0.05, 2.46, -0.2], [0.2, -0.82, 0.55]),
      K(6.24, [-1.35, 2.08, 0.05], [-0.9, 0.3, 0.3]),
      K(6.5, [-1.6, 1.94, 0.45], [0.78, 0.62, 0.1]),
      K(6.63, [-1.3, 2.12, 0.5], [0.95, 0.25, 0.15]),
      HIT(6.75, 0.55, [0.66, -0.66, 0.36]),
      K(7.05, [-1.5, 1.61, -1.2], [-0.4, -0.85, 0.35]),
      ...ARC(GREAT.t0, GREAT.t1, GREAT.C, GREAT.axis, GREAT.v0, GREAT.ang, GREAT.R, 16, greatEase, GREAT.rad, GREAT.trail),
      K(7.93, [1.95, 1.28, -1.35], [0.62, -0.1, 0.78]),
      K(8.32, [1.72, 1.3, -1.0], [-0.32, 0.94, -0.08], [0, 0, 1], { soft: 0.4 }),
      K(8.82, [1.78, 1.3, -0.9], [-0.55, 0.82, 0.05], [0, 0, 1], { soft: 0.4 }),
      K(9.1, [0.1, 2.02, -0.45], [-0.99, 0.02, 0.1]),
      K(9.45, [-0.95, 1.6, 0.1], [0.36, -0.86, -0.36], [0.5, 0, 0.87]),
      K(10.3, [-1.0, 1.62, 0.06], [0.4, -0.85, -0.34], [0.5, 0, 0.87]),
      K(11.05, [-1.75, 2.12, -0.4], [0.2, -0.95, -0.22]),
      K(11.6, [-1.35, 1.93, 0.05], [0.6, -0.79, 0.08]),
    ],
    [
      K(0.0, [-0.45, 2.56, -0.55], [0.99, 0.12, -0.02], [0, 0.25, 1]),
      K(0.78, [-0.36, 2.42, -0.45], [0.34, -0.86, 0.38], [0.2, 0.2, 1], { soft: 0.4 }),
      K(0.98, [-0.34, 2.36, -0.42], [0.16, -0.91, 0.38], [0.2, 0.2, 1], { soft: 0.5 }),
      K(1.16, [-0.5, 2.62, -0.6], [0.98, 0.15, 0.0], [0, 0.25, 1], { soft: 0.4 }),
      K(1.55, [0.3, 2.75, -0.85], [0.75, 0.3, 0.55], [-0.2, 0.45, 0.9]),
      ...ARC(1.9, 3.02, [0.15, 1.98, -0.75], [0.12, 0.2, 1], [1, -0.1, 0], 3.9, 0.6, 12, (u) => u * u * (3 - 2 * u)),
      K(3.3, [-1.4, 1.85, 0.2], [-0.72, 0.2, 0.65]),
      K(3.47, [-1.35, 1.66, 1.75], [0.16, 0.18, 0.97], [0.11, -0.98, 0.18]),
      K(3.64, [-0.72, 1.62, 2.85], [0.95, -0.02, 0.3], [-0.45, -0.34, 0.82]),
      K(3.96, [0.66, 1.34, 2.45], [0.82, -0.35, -0.45], [0, 0.3, 1]),
      K(4.17, [1.2, 1.26, 1.65], [0.0, -0.25, -0.97], [1, 0, 0]),
      HIT(4.35, 0.6, [-0.85, 0.22, -0.48]),
      K(4.58, [0.35, 1.05, 1.05], [-0.35, 0.82, -0.45]),
      K(4.86, [1.35, 1.25, 0.75], [0.55, 0.55, -0.62], [0.45, 0.75, 0.3]),
      HIT(5.15, 0.6, [-0.4, 0.86, 0.34]),
      K(5.41, [1.5, 1.6, 0.5], [0.7, 0.05, 0.71]),
      K(SKIM.t0, [1.3, SKIM_Y, 1.15], [0.45, -0.893, 0.0]),
      K(5.75, [0.05, SKIM_Y - 0.012, 1.42], [0.45, -0.893, 0.02]),
      K(SKIM.t1, [-1.15, SKIM_Y + 0.008, 1.25], [0.42, -0.906, -0.04]),
      K(6.2, [-2.05, 1.5, 0.85], [-0.85, -0.45, -0.25], [0, 1, 0]),
      K(6.45, [-1.1, 0.92, 1.2], [-0.45, 0.78, -0.28]),
      HIT(6.75, 0.55, [0.55, 0.75, -0.37]),
      K(6.98, [-0.75, 1.3, 0.66], [-0.3, 0.92, 0.2]),
      K(7.42, [-1.55, 1.3, -1.6], [0.16, 0.98, -0.08]),
      K(8.12, [-1.6, 1.0, -1.0], [-0.34, 0.94, 0.06], [0.2, 0.2, 1], { soft: 0.4 }),
      K(8.85, [-1.82, 1.08, -0.8], [-0.22, 0.97, 0.08], [0.4, 0.1, 1], { soft: 0.4 }),
      K(9.45, [-0.34, 2.22, -1.05], [0.93, -0.3, -0.2], [0.05, -0.2, 0.98]),
      K(10.3, [-0.28, 2.26, -1.1], [0.94, -0.27, -0.2], [0.05, -0.2, 0.98]),
      K(11.05, [-0.12, 2.5, -1.08], [0.85, -0.45, -0.2], [0, 0.25, 1]),
      K(11.6, [-0.45, 2.56, -0.55], [0.99, 0.12, -0.02], [0, 0.25, 1]),
    ],
    [
      K(0.0, [1.42, 1.02, 0.3], [-0.5, 0.86, -0.06]),
      K(0.7, [1.25, 1.16, 0.3], [-0.92, 0.36, -0.15], [0, 0, 1], { soft: 0.4 }),
      K(0.92, [1.19, 1.21, 0.3], [-0.98, 0.14, -0.15], [0, 0, 1], { soft: 0.5 }),
      K(1.14, [1.5, 1.0, 0.3], [-0.52, 0.85, -0.05], [0, 0, 1], { soft: 0.4 }),
      K(1.55, [1.66, 1.56, 0.3], [0.65, 0.5, -0.57], [-0.25, 0.1, 1]),
      K(1.95, [1.4, 1.22, 0.45], [0.52, -0.6, -0.6]),
      K(2.2, [1.25, 0.95, 0.5], [0.25, 0.92, -0.2]),
      HIT(2.45, 0.62, [-0.66, 0.66, -0.36]),
      K(2.66, [1.1, 0.95, 0.52], [0.3, 0.95, 0.0]),
      K(2.9, [0.9, 1.15, 0.2], [0.7, 0.55, -0.45], [0, 1, 0]),
      K(3.02, [1.2, 1.2, 0.3], [0.1, 0.62, -0.78]),
      HIT(3.15, 0.6, [-0.2, 0.9, 0.38]),
      K(3.38, [0.55, 1.55, 0.05], [-0.2, 0.98, 0.1]),
      K(3.46, [-0.2, 1.62, -0.4], [0.08, 0.95, 0.3]),
      K(3.82, [1.65, 2.25, -1.1], [-0.75, 0.62, 0.25]),
      K(4.3, [0.45, 2.82, -1.15], [-0.97, -0.2, 0.1]),
      K(4.68, [-0.65, 2.62, -0.65], [-0.35, -0.92, 0.2]),
      K(4.8, [-0.45, 2.66, -0.35], [0.7, -0.5, 0.5]),
      K(4.93, [-0.2, 2.2, 0.15], [0.66, 0.73, 0.18]),
      HIT(5.15, 0.6, [0.8, -0.5, -0.34]),
      K(5.36, [0.92, 2.36, -0.35], [0.9, 0.42, -0.1]),
      K(5.66, [1.86, 1.95, -0.3], [0.45, -0.88, 0.2]),
      K(5.9, [1.55, 1.42, -0.55], [-0.72, -0.5, -0.48]),
      K(6.14, [2.05, 2.05, -0.3], [0.3, 0.94, -0.15]),
      K(6.4, [2.0, 1.45, 0.25], [0.8, 0.3, -0.5]),
      K(6.56, [2.1, 1.55, 0.45], [0.0, 0.92, -0.39]),
      HIT(6.75, 0.83, [-0.9, 0.22, -0.38]),
      K(6.98, [1.75, 1.5, 0.4], [-0.62, 0.78, 0.0]),
      K(7.42, [1.95, 1.35, -1.5], [-0.18, 0.98, -0.06]),
      K(7.95, [1.9, 2.22, -1.05], [-0.92, 0.36, 0.15], [0, 0.3, 1]),
      K(8.6, [1.25, 2.32, -1.15], [-0.99, -0.03, 0.12], [0, 0.6, 0.8], { soft: 0.4 }),
      K(9.0, [1.55, 2.05, -0.75], [-0.7, -0.7, -0.1], [-0.5, 0.3, 0.8]),
      K(9.45, [1.42, 1.72, 0.02], [-0.3, -0.9, -0.3], [-0.6, -0.1, 0.8]),
      K(10.3, [1.45, 1.76, -0.02], [-0.26, -0.92, -0.3], [-0.6, -0.1, 0.8]),
      K(11.05, [1.7, 1.6, -0.2], [-0.4, 0.52, -0.75]),
      K(11.6, [1.42, 1.02, 0.3], [-0.5, 0.86, -0.06]),
    ],
  ];

  const DY = -0.26;
  TRACKS.forEach((keys, i) => {
    for (const k of keys) {
      if (k.hit !== undefined) continue;
      const y = k.p[1] > 2.15 ? 2.15 + (k.p[1] - 2.15) * 0.45 : k.p[1];
      const low = i === SKIM.sword ? 1 - sstep(5.3, SKIM.t0, k.t) + sstep(SKIM.t1, 6.25, k.t) : 1;
      k.p = [k.p[0], y + DY * low, k.p[2]];
    }
  });
  const contactOf = (i, t) => CONTACTS.find((c) => c.t === t && c.a === i) || CONTACTS.find((c) => c.t === t && c.b === i);
  TRACKS.forEach((keys, i) => {
    for (const k of keys) if (k.hit !== undefined) k.p = sub(contactOf(i, k.t).p, scl(k.d, reach(k.hit)));
  });

  const hermite = (p0, m0, p1, m1, u, h) => {
    const u2 = u * u, u3 = u2 * u;
    const a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * h, c = -2 * u3 + 3 * u2, d = (u3 - u2) * h;
    return [a * p0[0] + b * m0[0] + c * p1[0] + d * m1[0], a * p0[1] + b * m0[1] + c * p1[1] + d * m1[1], a * p0[2] + b * m0[2] + c * p1[2] + d * m1[2]];
  };
  const tangents = (keys) => {
    keys.sort((a, b) => a.t - b.t);
    const n = keys.length;
    const at = (i) => { const j = ((i % n) + n) % n; return { k: keys[j], t: keys[j].t + Math.floor(i / n) * T }; };
    for (let i = 0; i < n; i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), h0 = b.t - a.t, h1 = c.t - b.t, k = b.k;
      if (k.rebound) continue;
      for (const key of ['p', 'd', 'f']) {
        const s0 = scl(sub(k[key], a.k[key]), 1 / h0), s1 = scl(sub(c.k[key], k[key]), 1 / h1);
        let mi = scl(add(scl(s0, h1), scl(s1, h0)), 1 / (h0 + h1)), mo = mi;
        if (k.hit !== undefined) { mi = scl(s0, key === 'p' ? 1.35 : 1.2); mo = k.out ? k.out[key] : mi; }
        if (k.soft !== undefined) { mi = scl(mi, k.soft); mo = scl(mo, k.soft); }
        k[key + 'In'] = mi; k[key + 'Out'] = mo;
      }
    }
  };
  TRACKS.forEach(tangents);

  function evalTrack(keys, t) {
    const n = keys.length, w = wrapT(t);
    let lo = -1, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (keys[m].t <= w) lo = m; else hi = m; }
    const k0 = keys[lo < 0 ? n - 1 : lo], k1 = keys[lo < 0 || lo === n - 1 ? 0 : lo + 1];
    let t0 = k0.t, t1 = k1.t;
    if (lo < 0) t0 -= T;
    if (lo === n - 1) t1 += T;
    const h = t1 - t0, u = h > 1e-6 ? (w - t0) / h : 0;
    return { p: hermite(k0.p, k0.pOut, k1.p, k1.pIn, u, h), d: hermite(k0.d, k0.dOut, k1.d, k1.dIn, u, h), f: hermite(k0.f, k0.fOut, k1.f, k1.fIn, u, h) };
  }

  const IDLE = [
    { x: [0.24, 3], y: [0.13, 6], z: [0.12, 3], lean: [0.26, 5], roll: [0.5, 4] },
    { x: [0.09, 2], y: [0.21, 5], z: [0.14, 4], lean: [0.2, 7], roll: [0.42, 6] },
    { x: [0.17, 6], y: [0.09, 3], z: [0.24, 6], lean: [0.42, 4], roll: [0.55, 3] },
  ];
  const idleAt = (w) => Math.max(sstep(8.9, 9.9, w), 1 - sstep(0.3, 0.72, w));

  const FLAT_HZ = 240, FLAT_N = T * FLAT_HZ;
  const flatsOf = (keys) => {
    const out = new Float32Array(FLAT_N * 3);
    let z = null;
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < FLAT_N; k++) {
        const s = evalTrack(keys, k / FLAT_HZ), y = norm(s.d);
        const pr = sub(s.f, scl(y, dot(s.f, y))), m = len(pr) / (len(s.f) || 1);
        if (!z) z = norm(pr);
        z = norm(sub(z, scl(y, dot(z, y))));
        if (m > 1e-3) {
          const want = norm(pr);
          const turn = Math.atan2(dot(cross(z, want), y), dot(z, want));
          const rate = 40 * sstep(0.12, 0.55, m);
          const step = Math.sign(turn) * Math.min(Math.abs(turn) * (1 - Math.exp(-rate / FLAT_HZ)), 13 / FLAT_HZ);
          z = norm(rotAxis(z, y, step));
        }
        out[k * 3] = z[0]; out[k * 3 + 1] = z[1]; out[k * 3 + 2] = z[2];
      }
    }
    return out;
  };
  let FLATS = TRACKS.map(flatsOf);
  function flatAt(i, w) {
    const x = wrapT(w) * FLAT_HZ, k = Math.floor(x), u = x - k, a = (k % FLAT_N) * 3, b = ((k + 1) % FLAT_N) * 3, F = FLATS[i];
    return [F[a] + (F[b] - F[a]) * u, F[a + 1] + (F[b + 1] - F[a + 1]) * u, F[a + 2] + (F[b + 2] - F[a + 2]) * u];
  }

  const hitKey = (i, t) => TRACKS[i].find((k) => k.hit !== undefined && k.t === t);
  const perpTo = (v, y) => sub(v, scl(y, dot(v, y)));
  const pointVel = (k, s, side = 'In') => add(k['p' + side], scl(perpTo(k['d' + side], k.d), reach(s)));
  const axesAt = (i, k) => { const y = k.d; const z = norm(perpTo(flatAt(i, k.t), y)); return { y, z, x: norm(cross(y, z)) }; };
  const fracOf = (k, P) => (dot(sub(P, k.p), k.d) / SC - BASE) / LB;
  const RECOIL_STRIKE = 0.28, RECOIL_STRUCK = 0.6, RECOIL_H = 0.12;
  const GROUPS = CLASH.map((c) => CONTACTS.filter((o) => o.t === c.t));
  for (const g of GROUPS) {
    const count = (i) => g.filter((c) => c.a === i || c.b === i).length;
    for (const c of g) {
      const ka = hitKey(c.a, c.t), kb = hitKey(c.b, c.t), A = axesAt(c.a, ka), B = axesAt(c.b, kb);
      c.sa = fracOf(ka, c.p); c.sb = fracOf(kb, c.p);
      let n = norm(cross(A.y, B.y));
      if (dot(sub(pointVel(ka, c.sa), pointVel(kb, c.sb)), n) > 0) n = scl(n, -1);
      const h = (s, F) => SC * (halfW(s) * Math.abs(dot(F.x, n)) + halfT(s) * Math.abs(dot(F.z, n)));
      c.n = n;
      c.gap = h(c.sa, A) + h(c.sb, B);
      const wa = count(c.a) > 1 ? 0 : count(c.b) > 1 ? 1 : 0.5;
      ka.p = add(ka.p, scl(n, c.gap * wa));
      kb.p = add(kb.p, scl(n, -c.gap * (1 - wa)));
    }
  }
  TRACKS.forEach(tangents);
  for (const g of GROUPS) {
    const dv = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], at = [], recoil = [];
    for (const c of g) {
      const ka = hitKey(c.a, c.t), kb = hitKey(c.b, c.t);
      const rel = sub(pointVel(ka, c.sa), pointVel(kb, c.sb)), u = Math.min(dot(rel, c.n), 0);
      const J = scl(c.n, -(1 + 0.45) * u / 2);
      const drag = scl(perpTo(rel, c.n), 0.05);
      dv[c.a] = add(dv[c.a], sub(J, drag)); dv[c.b] = add(dv[c.b], sub(drag, J));
      const aStrikes = len(pointVel(ka, c.sa)) >= len(pointVel(kb, c.sb));
      recoil[c.a] = Math.min(recoil[c.a] ?? 1, aStrikes ? RECOIL_STRIKE : RECOIL_STRUCK);
      recoil[c.b] = Math.min(recoil[c.b] ?? 1, aStrikes ? RECOIL_STRUCK : RECOIL_STRIKE);
      at[c.a] = at[c.a] ?? c.sa; at[c.b] = at[c.b] ?? c.sb;
    }
    for (let i = 0; i < 3; i++) {
      if (at[i] === undefined) continue;
      const k = hitKey(i, g[0].t), s = at[i];
      const R_ = recoil[i];
      let p = add(scl(k.pIn, -R_), scl(dv[i], 0.25)), d = add(scl(perpTo(k.dIn, k.d), -R_), scl(perpTo(dv[i], k.d), 0.25 / reach(s)));
      const tipIn = len(add(k.pIn, scl(perpTo(k.dIn, k.d), reach(1)))), tipOut = len(add(p, scl(d, reach(1))));
      const q = Math.min(1, (0.85 * tipIn) / Math.max(tipOut, 1e-3));
      k.out = { p: scl(p, q), d: scl(d, q), f: k.fIn };
    }
  }
  TRACKS.forEach((keys) => {
    for (const k of keys.filter((q) => q.hit !== undefined)) {
      for (let j = keys.length - 1; j >= 0; j--) if (keys[j].t > k.t && keys[j].t <= k.t + 0.24) keys.splice(j, 1);
      const h = RECOIL_H, v = k.out.p, w = k.out.d;
      keys.push({ t: k.t + h, p: add(k.p, scl(v, h * 0.6)), d: norm(add(k.d, scl(w, h * 0.6))), f: k.f, rebound: true,
        pIn: scl(v, 0.15), pOut: scl(v, 0.15), dIn: scl(w, 0.15), dOut: scl(w, 0.15), fIn: [0, 0, 0], fOut: [0, 0, 0] });
    }
    tangents(keys);
  });
  FLATS = TRACKS.map(flatsOf);

  const PLANT = [
    { i: 0, t: 9.34, tip: [-0.75, -0.095, -0.11], d: norm([0.36, -0.86, -0.36]) },
    null,
    { i: 2, t: 9.44, tip: [0.98, -0.095, -0.095], d: norm([-0.22, -0.93, -0.28]) },
  ];
  for (const q of PLANT) {
    if (!q) continue;
    q.y = q.d;
    q.z = norm(sub(flatAt(q.i, q.t), scl(q.y, dot(flatAt(q.i, q.t), q.y))));
    q.p = sub(q.tip, scl(q.y, reach(1)));
    q.in = add(q.tip, scl(q.y, q.tip[1] / -q.y[1]));
  }
  const plantAt = (i, w) => {
    const q = PLANT[i];
    if (!q) return 0;
    if (w >= q.t) return 1 - sstep(10.15, 10.75, w);
    const x = clamp((w - q.t + 0.32) / 0.32, 0, 1);
    return x * x;
  };

  function basePose(i, t) {
    const s = evalTrack(TRACKS[i], t);
    let y = norm(s.d), z = flatAt(i, t);
    z = norm(sub(z, scl(y, dot(z, y))));
    const w = wrapT(t), p = s.p, idle = idleAt(w), a = (w / T) * TAU, ph = i * 2.094;
    if (idle > 0) {
      const D = IDLE[i];
      p[0] += idle * D.x[0] * Math.cos(a * D.x[1] + ph);
      p[1] += idle * D.y[0] * Math.sin(a * D.y[1] + ph * 2);
      p[2] += idle * D.z[0] * Math.sin(a * D.z[1] + ph);
      const side = norm(cross(y, z));
      y = norm(add(y, add(scl(side, idle * D.lean[0] * Math.cos(a * D.lean[1] + ph)), scl(z, idle * D.lean[0] * Math.sin(a * D.lean[1] + ph)))));
      z = rotAxis(z, y, idle * D.roll[0] * Math.sin(a * D.roll[1] + ph));
      z = norm(sub(z, scl(y, dot(z, y))));
    }
    const rest = 1 - sstep(1.0, 1.6, w) * (1 - sstep(11.2, 11.9, w));
    p[1] += rest * 0.022 * Math.sin(a * 5 + i * 2.1);
    const k = plantAt(i, w);
    if (k > 0) {
      const q = PLANT[i];
      y = norm(add(scl(y, 1 - k), scl(q.y, k)));
      z = add(scl(z, 1 - k), scl(dot(z, q.z) < 0 ? scl(q.z, -1) : q.z, k));
      z = norm(sub(z, scl(y, dot(z, y))));
      return { p: add(scl(p, 1 - k), scl(q.p, k)), y, z };
    }
    return { p, y, z };
  }

  const SEP_HZ = 240, SEP_N = T * SEP_HZ;
  const SEG = { s: 0, t: 0, x: 0, y: 0, z: 0 };
  const segGap = (ax, ay, az, bx, by, bz, cx, cy, cz, ex, ey, ez) => {
    const rx = ax - cx, ry = ay - cy, rz = az - cz;
    const A = bx * bx + by * by + bz * bz, E = ex * ex + ey * ey + ez * ez, F = ex * rx + ey * ry + ez * rz;
    const C = bx * rx + by * ry + bz * rz, B = bx * ex + by * ey + bz * ez, den = A * E - B * B;
    let s = den > 1e-12 ? Math.min(1, Math.max(0, (B * F - C * E) / den)) : 0;
    let t = (B * s + F) / E;
    if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -C / A)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (B - C) / A)); }
    SEG.s = s; SEG.t = t;
    SEG.x = rx + bx * s - ex * t; SEG.y = ry + by * s - ey * t; SEG.z = rz + bz * s - ez * t;
    return Math.sqrt(SEG.x * SEG.x + SEG.y * SEG.y + SEG.z * SEG.z);
  };
  const SEP = (() => {
    const N = SEP_N, R0 = reach(0), RL = reach(1) - reach(0);
    const P = [0, 1, 2].map(() => new Float64Array(N * 3)), Y = [0, 1, 2].map(() => new Float64Array(N * 3));
    for (let i = 0; i < 3; i++) for (let k = 0; k < N; k++) { const q = basePose(i, k / SEP_HZ); P[i].set(q.p, k * 3); Y[i].set(q.y, k * 3); }
    const PAIRS = [[0, 1], [0, 2], [1, 2]], HILTS = [[0, 1], [1, 0], [0, 2], [2, 0], [1, 2], [2, 1]];
    const circ = (a) => { const d = Math.abs(a) % T; return Math.min(d, T - d); };
    const req = PAIRS.map(() => new Float32Array(N)), eq = PAIRS.map(() => new Uint8Array(N));
    const nrm = PAIRS.map(() => new Float32Array(N * 3)), side = PAIRS.map(() => new Int8Array(N));
    PAIRS.forEach(([i, j], q) => {
      const cs = CONTACTS.filter((c) => (c.a === i && c.b === j) || (c.a === j && c.b === i));
      for (let k = 0; k < N; k++) {
        const t = k / SEP_HZ, calm = idleAt(t);
        let r = 0.062 + 0.07 * calm;
        for (const c of cs) {
          const u = circ(t - c.t);
          r = Math.min(r, lerp(c.gap, r, sstep(1 / 240, 1 / 45, u)));
          if (u < 0.5 / 240) eq[q][k] = 1;
        }
        req[q][k] = r;
      }
      let prev = [0, 0, 1], last = 1;
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k < N; k++) {
        const a = k * 3;
        let n = cross([Y[i][a], Y[i][a + 1], Y[i][a + 2]], [Y[j][a], Y[j][a + 1], Y[j][a + 2]]);
        if (len(n) < 0.15) n = prev;
        n = norm(n);
        if (dot(n, prev) < 0) n = scl(n, -1);
        prev = n;
        const t = k / SEP_HZ, c = cs.find((o) => circ(t - o.t) < 0.1);
        const d = segGap(P[i][a] + Y[i][a] * R0, P[i][a + 1] + Y[i][a + 1] * R0, P[i][a + 2] + Y[i][a + 2] * R0, Y[i][a] * RL, Y[i][a + 1] * RL, Y[i][a + 2] * RL,
          P[j][a] + Y[j][a] * R0, P[j][a + 1] + Y[j][a + 1] * R0, P[j][a + 2] + Y[j][a + 2] * R0, Y[j][a] * RL, Y[j][a + 1] * RL, Y[j][a + 2] * RL);
        const delta = SEG.x * n[0] + SEG.y * n[1] + SEG.z * n[2];
        if (c) last = dot(n, c.n) * (c.a === i ? 1 : -1) >= 0 ? 1 : -1;
        else if (d > 0.22 && Math.abs(delta) > 0.04) last = delta >= 0 ? 1 : -1;
        nrm[q].set(n, a); side[q][k] = last;
      }
    });
    const hn = HILTS.map(() => new Float32Array(N * 3)), hs = HILTS.map(() => new Int8Array(N));
    HILTS.forEach(([i, j], q) => {
      const near = new Float32Array(N), delta = new Float32Array(N);
      let prev = [0, 0, 1];
      for (let k = 0; k < N; k++) {
        const a = k * 3;
        let n = cross([Y[i][a], Y[i][a + 1], Y[i][a + 2]], [Y[j][a], Y[j][a + 1], Y[j][a + 2]]);
        if (len(n) < 0.15) n = prev;
        n = norm(n);
        if (dot(n, prev) < 0) n = scl(n, -1);
        prev = n; hn[q].set(n, a);
        const d = segGap(P[i][a] + Y[i][a] * R0, P[i][a + 1] + Y[i][a + 1] * R0, P[i][a + 2] + Y[i][a + 2] * R0, Y[i][a] * RL, Y[i][a + 1] * RL, Y[i][a + 2] * RL,
          P[j][a] - Y[j][a] * 0.3, P[j][a + 1] - Y[j][a + 1] * 0.3, P[j][a + 2] - Y[j][a + 2] * 0.3, Y[j][a] * 0.32, Y[j][a + 1] * 0.32, Y[j][a + 2] * 0.32);
        near[k] = d < 0.22 ? 0.22 - d : 0;
        delta[k] = SEG.x * n[0] + SEG.y * n[1] + SEG.z * n[2];
      }
      const start = near.findIndex((v) => v === 0);
      for (let k0 = 0; k0 < N; ) {
        const k = (start + k0) % N;
        if (!near[k]) { k0++; continue; }
        let m = k0, sum = 0;
        while (m < N && near[(start + m) % N]) { const x = (start + m) % N; sum += delta[x] * near[x]; m++; }
        for (let u = k0; u < m; u++) hs[q][(start + u) % N] = sum >= 0 ? 1 : -1;
        k0 = m;
      }
    });
    const mob = [0, 1, 2].map((i) => {
      const m = new Float32Array(N);
      for (let k = 0; k < N; k++) {
        const t = k / SEP_HZ;
        let v = 1;
        if (i === 0) v *= 1 - 0.98 * sstep(7.12, 7.22, t) * (1 - sstep(7.75, 7.85, t));
        if (i === SKIM.sword) v *= 1 - 0.8 * sstep(SKIM.t0 - 0.12, SKIM.t0, t) * (1 - sstep(SKIM.t1, SKIM.t1 + 0.12, t));
        for (const c of CONTACTS) if (c.a === i || c.b === i) v *= 0.3 + 0.7 * sstep(0.0, 0.05, circ(t - c.t));
        m[k] = v + 0.001;
      }
      return m;
    });
    const off = [0, 1, 2].map(() => new Float64Array(N * 3)), push = [0, 1, 2].map(() => new Float64Array(N * 3));
    const held = new Float64Array(N * 3), KW = 14, kern = Array.from({ length: 2 * KW + 1 }, (_, i) => Math.exp(-((i - KW) * (i - KW)) / (2 * 6.5 * 6.5)));
    const kSum = kern.reduce((a, b) => a + b, 0);
    for (let it = 0; it < 90; it++) {
      for (const p of push) p.fill(0);
      let worst = 0;
      const give = (i, j, k, x, y, z, amt) => {
        const wa = mob[i][k], wb = mob[j][k], fa = (amt * wa) / (wa + wb), fb = (amt * wb) / (wa + wb), a = k * 3;
        push[i][a] += x * fa; push[i][a + 1] += y * fa; push[i][a + 2] += z * fa;
        push[j][a] -= x * fb; push[j][a + 1] -= y * fb; push[j][a + 2] -= z * fb;
      };
      for (let k = 0; k < N; k++) {
        const a = k * 3;
        const G = [0, 1, 2].map((i) => [P[i][a] + off[i][a], P[i][a + 1] + off[i][a + 1], P[i][a + 2] + off[i][a + 2]]);
        for (let q = 0; q < 3; q++) {
          const [i, j] = PAIRS[q];
          const d = segGap(G[i][0] + Y[i][a] * R0, G[i][1] + Y[i][a + 1] * R0, G[i][2] + Y[i][a + 2] * R0, Y[i][a] * RL, Y[i][a + 1] * RL, Y[i][a + 2] * RL,
            G[j][0] + Y[j][a] * R0, G[j][1] + Y[j][a + 1] * R0, G[j][2] + Y[j][a + 2] * R0, Y[j][a] * RL, Y[j][a + 1] * RL, Y[j][a + 2] * RL);
          const inner = SEG.s > 0.001 && SEG.s < 0.999 && SEG.t > 0.001 && SEG.t < 0.999;
          const sd = side[q][k], nx = nrm[q][a] * sd, ny = nrm[q][a + 1] * sd, nz = nrm[q][a + 2] * sd;
          const signed = inner || eq[q][k] ? SEG.x * nx + SEG.y * ny + SEG.z * nz : d;
          const need = req[q][k] - signed;
          if (need > 0.0005 || (eq[q][k] && need < -0.002)) {
            worst = Math.max(worst, Math.abs(need));
            if (inner || eq[q][k] || d < 0.008) give(i, j, k, nx, ny, nz, need);
            else give(i, j, k, SEG.x / d, SEG.y / d, SEG.z / d, need);
          }
        }
        for (let h = 0; h < HILTS.length; h++) {
          const [i, j] = HILTS[h];
          if (!hs[h][k]) continue;
          const d = segGap(G[i][0] + Y[i][a] * R0, G[i][1] + Y[i][a + 1] * R0, G[i][2] + Y[i][a + 2] * R0, Y[i][a] * RL, Y[i][a + 1] * RL, Y[i][a + 2] * RL,
            G[j][0] - Y[j][a] * 0.3, G[j][1] - Y[j][a + 1] * 0.3, G[j][2] - Y[j][a + 2] * 0.3, Y[j][a] * 0.32, Y[j][a + 1] * 0.32, Y[j][a + 2] * 0.32);
          const sd = hs[h][k], nx = hn[h][a] * sd, ny = hn[h][a + 1] * sd, nz = hn[h][a + 2] * sd;
          const inner = SEG.s > 0.001 && SEG.s < 0.999 && SEG.t > 0.001 && SEG.t < 0.999;
          const need = 0.09 - (inner ? SEG.x * nx + SEG.y * ny + SEG.z * nz : d);
          if (need > 0) {
            worst = Math.max(worst, need);
            if (inner || d < 0.008) give(i, j, k, nx, ny, nz, need);
            else give(i, j, k, SEG.x / d, SEG.y / d, SEG.z / d, need);
          }
        }
      }
      if (worst < 0.004) break;
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k < N; k++) {
          let best = 0, at = k;
          for (let m = -7; m <= 7; m++) {
            const q = (((k + m) % N) + N) % N, a = q * 3, v = push[i][a] * push[i][a] + push[i][a + 1] * push[i][a + 1] + push[i][a + 2] * push[i][a + 2];
            if (v > best) { best = v; at = q; }
          }
          held[k * 3] = push[i][at * 3]; held[k * 3 + 1] = push[i][at * 3 + 1]; held[k * 3 + 2] = push[i][at * 3 + 2];
        }
        for (let k = 0; k < N; k++) {
          let x = 0, y = 0, z = 0;
          for (let m = -KW; m <= KW; m++) { const a = (((k + m) % N) + N) % N * 3, w = kern[m + KW]; x += held[a] * w; y += held[a + 1] * w; z += held[a + 2] * w; }
          off[i][k * 3] += (x / kSum) * 0.7; off[i][k * 3 + 1] += (y / kSum) * 0.7; off[i][k * 3 + 2] += (z / kSum) * 0.7;
        }
      }
    }
    return off;
  })();

  const CUT_BACK = 601.75 / 60, HERO = 0;
  const DRIP = { t: 1.5, x: 0 };
  const STEEL_BLUR = 10.0;
  const STEEL_SHARE = 0.4;
  const BLOW_REACH = 0.004;
  const INSERT = (() => {
    const m = rotAxis(MOON, [0, 1, 0], 0.085), fwd = norm([m[0], m[1] - 0.03, m[2]]);
    const right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd);
    const eye = [-0.55, 2.2, 2.25], D = 4.2, C = add(eye, scl(fwd, D));
    const A = add(C, add(scl(right, -0.511), scl(up, -0.217))), B = add(A, add(add(scl(right, 0.186), scl(up, 0.075)), scl(fwd, 0.17)));
    const y = norm(sub(B, A)), back = scl(fwd, -1), z0 = norm(sub(back, scl(y, dot(back, y))));
    return { fwd, right, up, eye, C, y, z0, p0: sub(A, scl(y, reach(0))) };
  })();
  const insertPose = (u) => {
    const { y, z0, p0, up, right } = INSERT;
    const z1 = rotAxis(z0, y, 0.12 - 0.55 * sstep(0.0, 1.97, u) + 0.02 * Math.sin(u * 2.3));
    const x = norm(cross(y, z1)), z = cross(x, y);
    return { p: add(p0, add(scl(up, -0.02 + 0.018 * u), scl(right, 0.012 * u))), x, y, z };
  };
  DRIP.x = (insertPose(DRIP.t).x[1] > 0 ? -1 : 1) * 0.0165;

  const WAKE = [];
  const TURN = [{ i: 1, t: 4.72, a: -0.6 }];
  const rollAt = (i, w) => {
    let r = 0;
    for (const q of TURN) if (q.i === i) r += q.a * sstep(-0.24, -0.08, w - q.t) * (1 - sstep(0.12, 0.3, w - q.t));
    for (const q of WAKE) {
      const u = w - q.t;
      if (q.i === i && u > -0.5 && u < 0.5) r += sstep(-0.5, -0.2, u) * (1 - sstep(0.2, 0.5, u)) * (q.roll + q.rate * u);
    }
    return r;
  };

  function pose(i, t) {
    if (i === HERO && wrapT(t) >= CUT_BACK) return insertPose(wrapT(t) - CUT_BACK);
    const { p, y, z: z0 } = basePose(i, t);
    const x0 = wrapT(t) * SEP_HZ, k0 = Math.floor(x0), u = x0 - k0, a = (k0 % SEP_N) * 3, b = ((k0 + 1) % SEP_N) * 3, O = SEP[i];
    const w = wrapT(t), free = 1 - plantAt(i, w);
    p[0] += free * (O[a] + (O[b] - O[a]) * u); p[1] += free * (O[a + 1] + (O[b + 1] - O[a + 1]) * u); p[2] += free * (O[a + 2] + (O[b + 2] - O[a + 2]) * u);
    if (i === SKIM.sword) {
      const g = sstep(SKIM.t0 - 0.14, SKIM.t0, w) * (1 - sstep(SKIM.t1, SKIM.t1 + 0.12, w));
      if (g > 0) p[1] = lerp(p[1], 0.001 - y[1] * reach(1), g);
    }
    const low = p[1] + y[1] * reach(1), deep = -0.098 * (1 - free);
    if (low < deep) p[1] -= low - deep;
    const roll = rollAt(i, w);
    let z = roll ? rotAxis(z0, y, roll) : z0;
    const x = norm(cross(y, z));
    z = cross(x, y);
    return { p, x, y, z };
  }
  const along = (P, s) => add(P.p, scl(P.y, reach(s)));
  const bladeVel = (i, s, t, dt = 0.004) => scl(sub(along(pose(i, t), s), along(pose(i, t - dt), s)), 1 / dt);

  const CAM = [
    [0.0, -0.12, 4.15, 1.05, 0.0, 1.30, -0.25],
    [0.85, -0.07, 3.75, 0.97, 0.0, 1.36, -0.22],
    [1.7, -0.03, 3.95, 0.95, 0.02, 1.4, -0.2],
    [2.45, 0.08, 3.0, 0.7, -0.02, 1.4, 0.15],
    [3.55, -0.22, 4.75, 1.0, -0.1, 1.30, -0.2],
    [4.35, -0.6, 3.5, 0.72, -0.3, 1.2, 0.3],
    [5.15, -0.1, 3.0, 0.7, 0.35, 1.5, 0.15],
    [5.6, 0.12, 4.2, 1.05, 0.12, 1.05, 0.0],
    [6.25, 0.1, 4.45, 1.05, 0.1, 1.14, 0.0],
    [6.74, 0.05, 3.9, 0.9, 0.04, 1.22, 0.25],
    [6.92, 0.07, 3.0, 0.82, 0.02, 1.25, 0.42],
    [7.25, -0.18, 3.25, 1.45, 0.0, 1.55, -1.25],
    [7.62, -0.2, 3.2, 1.55, 0.0, 1.55, -1.6],
    [8.35, 0.02, 3.75, 0.82, 0.0, 1.22, -1.25],
    [9.25, -0.09, 3.9, 1.1, 0.05, 0.9, -0.85],
  ];

  const PATH = [...CAM.filter((r) => r[0] < CUT_BACK - 0.5), [CUT_BACK, -0.11, 3.78, 1.11, 0.04, 0.86, -0.85]];
  function cameraPose(t) {
    const w = wrapT(t);
    if (w >= CUT_BACK) return insertView(w - CUT_BACK);
    const n = PATH.length;
    let i = 0;
    for (let k = 0; k < n - 1; k++) if (PATH[k][0] <= w) i = k;
    const t0 = PATH[i][0], t1 = PATH[i + 1][0], h = t1 - t0, u = (w - t0) / h;
    const out = [];
    for (let c = 1; c <= 6; c++) {
      const slope = (j) => (PATH[j + 1][c] - PATH[j][c]) / (PATH[j + 1][0] - PATH[j][0]);
      const tangent = (j) => {
        if (j === 0) return slope(0) * 0.6;
        if (j === n - 1) return slope(n - 2) * 0.6;
        const d0 = slope(j - 1), d1 = slope(j);
        if (d0 * d1 <= 0) return 0;
        const h0 = PATH[j][0] - PATH[j - 1][0], h1 = PATH[j + 1][0] - PATH[j][0], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
        return (w1 + w2) / (w1 / d0 + w2 / d1);
      };
      const u2 = u * u, u3 = u2 * u;
      out.push((2 * u3 - 3 * u2 + 1) * PATH[i][c] + (u3 - 2 * u2 + u) * h * tangent(i) + (-2 * u3 + 3 * u2) * PATH[i + 1][c] + (u3 - u2) * h * tangent(i + 1));
    }
    const [yaw, R, ey, tx, ty, tz] = out;
    const eye = [tx + Math.sin(yaw) * R, ey, tz + Math.cos(yaw) * R];
    return { eye, target: [tx, ty, tz], fov: 44 };
  }
  function insertView(u) {
    const { eye, C, right, up } = INSERT;
    const e = sstep(-0.2, 2.2, u) * 2.0;
    const drift = add(scl(right, 0.03 * e), scl(up, 0.012 * e));
    return { eye: add(eye, scl(drift, 0.6)), target: add(C, drift), fov: 11.7 - 0.95 * u };
  }

  const FACET = 0.36;
  {
    const at = [1.02, 0.8, 1.2];
    for (let i = 0; i < 3; i++) {
      const P = pose(i, at[i]), mid = along(P, 0.5), v = norm(sub(cameraPose(at[i]).eye, mid));
      const h = norm(add(v, MOON)), want = norm(sub(h, scl(P.y, dot(h, P.y))));
      let roll = 9, sx = 1;
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const f = norm(add(scl(P.z, a), scl(P.x, b * FACET)));
        const r = Math.atan2(dot(cross(f, want), P.y), dot(f, want));
        if (Math.abs(r) < Math.abs(roll)) { roll = r; sx = b; }
      }
      WAKE.push({ i, t: at[i], roll, rate: -1.0, run: sx });
    }
    for (const u of [0.62, 1.66]) {
      const P = insertPose(u), v = norm(sub(insertView(u).eye, along(P, 0.55)));
      const z = dot(P.z, v) > 0 ? P.z : scl(P.z, -1), f = norm(add(z, scl(P.x, FACET)));
      WAKE.push({ i: HERO, t: CUT_BACK + u, roll: 0, rate: 0, mirror: norm(sub(scl(f, 2 * dot(f, v)), v)) });
    }
  }
  const SLASH_GLEAM = (() => {
    const P = pose(0, 7.47), v = norm(sub(cameraPose(7.47).eye, along(P, 0.55))), side = dot(P.z, v) > 0 ? P.z : scl(P.z, -1);
    const z = norm(add(side, scl(P.x, 0.17)));
    return norm(sub(scl(z, 2 * dot(z, v)), v));
  })();
  const gleamAt = (i, t) => (i === 0 ? sstep(7.24, 7.36, wrapT(t)) * (1 - sstep(7.68, 7.84, wrapT(t))) : 0);
  const runGlint = (i, t) => {
    const w = wrapT(t);
    if (i === HERO && w >= CUT_BACK) {
      const u = w - CUT_BACK - 0.62;
      return Math.abs(u) < 0.32 ? [0.5 + u * 2.0, 1, 0.11 * sstep(-0.32, -0.2, u) * (1 - sstep(0.2, 0.32, u))] : [0, 0, 0];
    }
    for (const q of WAKE) {
      const u = w - q.t;
      if (q.i === i && q.run && Math.abs(u) < 0.15) return [0.5 + u * 5.0, q.run, sstep(-0.15, -0.09, u) * (1 - sstep(0.09, 0.15, u))];
    }
    return [0, 0, 0];
  };
  const steelMoon = (i, t) => {
    const w = wrapT(t);
    const g = gleamAt(i, t);
    if (g > 0) return norm(v3.lerp(MOON, SLASH_GLEAM, g));
    for (const q of WAKE) {
      const u = Math.abs(w - q.t);
      if (q.i !== i || u >= 0.3 || q.run) continue;
      return norm(v3.lerp(MOON, q.mirror, 1 - sstep(0.14, 0.3, u)));
    }
    return MOON;
  };

  const slashY = (x, z, lean) => (GREAT.axis[1] * (GREAT.C[1] + DY) - GREAT.axis[0] * (x - GREAT.C[0]) - GREAT.axis[2] * (z - GREAT.C[2])) / (GREAT.axis[1] + GREAT.axis[0] * lean[0] + GREAT.axis[2] * lean[1]);
  const CUTS = [
    { x: -1.72, z: -2.92, r: 0.086, H: 5.0, lean: [-0.058, -0.022], fall: [-0.3, 0.95], hop: -0.07, sword: 0, age: 0.34 },
    { x: 0.2, z: -3.3, r: 0.061, H: 5.3, lean: [0.034, -0.05], fall: [0.3, 0.95], drop: [0.139, 0.99], knock: -0.31, sword: 1, age: 0.82 },
    { x: 1.74, z: -2.86, r: 0.097, H: 4.8, lean: [0.078, 0.012], fall: [0.86, 0.51], knock: -1.0, hop: -0.05, sword: 2, age: 0.12 },
  ];
  for (const c of CUTS) {
    c.hc = slashY(c.x, c.z, c.lean);
    c.axis = norm([c.lean[0], 1, c.lean[1]]);
    c.pivot = [c.x + c.lean[0] * c.hc, c.hc, c.z + c.lean[1] * c.hc];
    c.radius = c.r * (1 - 0.45 * Math.pow(c.hc / c.H, 1.6));
    c.tCut = 7.5;
    for (let k = 0; k <= 900; k++) {
      const t = 7.05 + k / 1000, hit = [0, 1, 2].find((i) => {
        const P = pose(i, t), a = along(P, 0), d = scl(P.y, reach(1) - reach(0));
        return segGap(a[0], a[1], a[2], d[0], d[1], d[2], c.x, 0, c.z, c.lean[0] * c.H, c.H, c.lean[1] * c.H) < c.radius + 0.004;
      });
      if (hit === undefined) continue;
      const P = pose(hit, t);
      c.tCut = t; c.blade = hit; c.s = (SEG.s * (reach(1) - reach(0)) + reach(0) - reach(0)) / (reach(1) - reach(0));
      c.touch = along(P, c.s);
      c.vel = bladeVel(hit, c.s, t, 0.004);
      break;
    }
    c.tSlide = c.tCut;
    c.sweep = norm(c.vel || cross(GREAT.axis, sub(c.pivot, [GREAT.C[0], GREAT.C[1] + DY, GREAT.C[2]])));
  }
  const CUT_T = CUTS.map((c) => c.tCut);
  const CUT_FAR = CUTS.map((c) => {
    const axis = norm([c.lean[0], 1, c.lean[1]]), U = norm(cross(axis, [0, 0, 1])), V = cross(axis, U);
    return Math.atan2(dot(c.sweep, V), dot(c.sweep, U));
  });

  const qmul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const qnorm = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
  const qrot = (q, v) => { const u = [q[0], q[1], q[2]], c1 = cross(u, v), c2 = cross(u, add(c1, scl(v, q[3]))); return add(v, scl(c2, 2)); };
  const qaxis = (a, th) => { const s = Math.sin(th / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(th / 2)]; };

  function simulateFall(c, heightAt, poles = []) {
    const L = c.H - c.hc, axis = c.axis.slice();
    const DT = 1 / 960, N = Math.round(3.6 / DT), REC = 8;
    const comL = L * 0.55;
    const Ip = (L * L) / 12 + 0.02, Ia = (c.r * c.r) / 2 + 0.002;
    let x = add(c.pivot, scl(axis, comL)), q = [0, 0, 0, 1], vel = [0, 0, 0], w = [0, 0, 0];
    const nCut = GREAT.axis, UP = [0, 1, 0];
    const down = norm(add([0, -1, 0], scl(nCut, nCut[1])));
    const side = norm(cross(nCut, down)), knock = c.knock || 0, hop = c.hop || 0, HOP = 0.07;
    const slideAcc = 9.81 * (Math.sqrt(1 - nCut[1] * nCut[1]) - 0.35 * nCut[1]);
    const slideEnd = Math.sqrt((2 * 2.3 * c.r / Math.hypot(down[0], down[2])) / slideAcc);
    const way = c.drop || c.fall;
    const fall = norm([way[0], 0, way[1]]);
    const lean = norm(cross(UP, fall));
    const TIP = 0.85;
    const own = { a: [c.x, 0, c.z], b: [c.x + c.lean[0] * c.hc, c.hc, c.z + c.lean[1] * c.hc], r: c.r };
    const stems = [own, ...poles];
    const out = [], hits = [], seen = new Set();
    const rim = Array.from({ length: 24 }, (_, i) => { const th = (i / 24) * Math.PI * 2, e = [Math.cos(th) * c.radius * 1.02, 0, Math.sin(th) * c.radius * 1.02]; return add(e, scl(axis, -dot(nCut, e) / dot(nCut, axis))); });
    const lift = (q_) => Math.max(0, ...rim.map((e) => 0.0015 - dot(nCut, qrot(q_, e))));
    let lifted = 0;
    const invI = (tau) => {
      const a = qrot(q, axis), along_ = dot(tau, a), perp = sub(tau, scl(a, along_));
      return add(scl(perp, 1 / Ip), scl(a, along_ / Ia));
    };
    const samples = [0, 0.14, 0.34, 0.56, 0.78, 1.0].map((f) => f * L - comL);
    for (let k = 0; k <= N; k++) {
      const t = k * DT;
      if (t < slideEnd) {
        const sd = 0.5 * slideAcc * t * t;
        const om = TIP * (0.3 + 0.5 * (t / slideEnd));
        q = qaxis(lean, TIP * (0.3 * t + 0.25 * t * t / slideEnd));
        w = scl(lean, om);
        const arm = qrot(q, scl(axis, comL));
        const skip = hop * (1 - Math.exp(-t / HOP));
        const rise = lift(q);
        x = add(add(add(add(c.pivot, scl(down, sd)), scl(side, knock * t + skip)), arm), scl(nCut, rise));
        vel = add(add(add(scl(down, slideAcc * t), scl(side, knock + (hop / HOP) * Math.exp(-t / HOP))), cross(w, arm)), scl(nCut, (rise - lifted) / DT));
        lifted = rise;
      } else {
        vel[1] -= 9.81 * DT;
        x = add(x, scl(vel, DT));
        const th = len(w) * DT;
        if (th > 1e-9) q = qnorm(qmul(qaxis(norm(w), th), q));
        if (t < slideEnd + 0.08) {
          const butt = sub(vel, cross(w, qrot(q, scl(axis, comL))));
          vel = sub(vel, scl([0, 0, butt[2] - side[2] * knock], 55 * DT));
        }
        const a = qrot(q, axis);
        const cs = [];
        for (let si = 0; si < samples.length; si++) {
          const rel = scl(a, samples[si]), P = add(x, rel), floor = heightAt(P[0], P[2]) + c.r;
          if (P[1] >= floor) continue;
          const vp = add(vel, cross(w, rel));
          if (!seen.has(si) && vp[1] < -0.8) { seen.add(si); hits.push({ t, p: [P[0], floor - c.r, P[2]], v: -vp[1], s: si }); }
          cs.push({ rel, n: UP, pen: floor - P[1], jn: 0, jt: [0, 0, 0], target: vp[1] < -1.5 ? -0.25 * vp[1] : 0, mu: 0.55 });
        }
        const foot = add(x, scl(a, -comL)), run = scl(a, L);
        for (const p of stems) {
          const e = sub(p.b, p.a);
          const d = segGap(foot[0], foot[1], foot[2], run[0], run[1], run[2], p.a[0], p.a[1], p.a[2], e[0], e[1], e[2]);
          const pen = c.r + p.r - d;
          if (pen <= 0 || d < 1e-5) continue;
          const nn = [SEG.x / d, SEG.y / d, SEG.z / d], rel = add(scl(a, SEG.s * L - comL), scl(nn, -c.r));
          const vp = add(vel, cross(w, rel));
          cs.push({ rel, n: nn, pen: Math.min(pen, 0.05), jn: 0, jt: [0, 0, 0], target: dot(vp, nn) < -1.5 ? -0.2 * dot(vp, nn) : 0, mu: 0.35 });
        }
        for (let it = 0; it < 10; it++) {
          for (const k_ of cs) {
            const n = k_.n;
            let vp = add(vel, cross(w, k_.rel));
            const rn = cross(k_.rel, n), kn = 1 + dot(cross(invI(rn), k_.rel), n);
            const nj = Math.max(k_.jn + (k_.target - dot(vp, n)) / kn, 0), dj = nj - k_.jn;
            k_.jn = nj;
            vel = add(vel, scl(n, dj));
            w = add(w, invI(cross(k_.rel, scl(n, dj))));
            vp = add(vel, cross(w, k_.rel));
            const vt = sub(vp, scl(n, dot(vp, n))), lt = len(vt);
            if (lt > 1e-6) {
              const tdir = scl(vt, -1 / lt), rt = cross(k_.rel, tdir), kt = 1 + dot(cross(invI(rt), k_.rel), tdir);
              let jt = add(k_.jt, scl(tdir, lt / kt));
              const lim = k_.mu * k_.jn, m = len(jt);
              if (m > lim) jt = scl(jt, lim / (m || 1));
              const d = sub(jt, k_.jt);
              k_.jt = jt;
              vel = add(vel, d);
              w = add(w, invI(cross(k_.rel, d)));
            }
          }
        }
        for (const k_ of cs) x = add(x, scl(k_.n, (k_.pen * 0.3) / Math.max(1, cs.length * 0.5)));
        const sail = scl(a, 0.86 * L - comL), drag = scl(add(vel, cross(w, sail)), -0.55 * DT);
        vel = add(vel, drag); w = add(w, invI(cross(sail, drag)));
        w = scl(w, 1 - (cs.length ? 0.9 : 0.25) * DT);
      }
      if (k % REC === 0) out.push({ piv: sub(x, qrot(q, scl(axis, comL))), q: q.slice() });
    }
    const rate = 1 / (DT * REC);
    return {
      hits,
      length: L,
      slideEnd,
      at(u) {
        const s = clamp(u * rate, 0, out.length - 1.001), i = Math.floor(s), f = s - i, a = out[i], b = out[i + 1];
        const sign = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3] < 0 ? -1 : 1;
        return { piv: v3.lerp(a.piv, b.piv, f), q: qnorm([0, 1, 2, 3].map((j) => a.q[j] + (b.q[j] * sign - a.q[j]) * f)) };
      },
    };
  }
  const sq = (x) => x * x;

  if (FX.defineMaterial) {
    FX.defineMaterial('bladeStone', {
      tile: 2.4, relief: 0.008,
      glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 3, 6, 101u), mid = pfbm(uv, 12, 5, 103u), fine = pfbm(uv, 64, 3, 105u);
  vec4 grain = pcell(uv, 210, 107u, 1.0);
  vec3 c = mix(vec3(0.062, 0.066, 0.076), vec3(0.155, 0.15, 0.148), smoothstep(-0.3, 0.35, big + mid * 0.6));
  c *= 0.78 + 0.4 * fract(grain.z * 13.0) * step(0.35, grain.x) + 0.25 * fine;
  c = mix(c, vec3(0.3, 0.31, 0.33), step(0.95, fract(grain.z * 7.0)) * smoothstep(0.45, 0.2, grain.x) * 0.45);
  vec4 v = pcell(pwarp(uv, 5, 0.12, 109u), 3, 111u, 1.0);
  float vein = smoothstep(0.012, 0.0, v.w) * smoothstep(0.42, 0.7, pvalue(uv, 7, 113u));
  c = mix(c, vec3(0.26, 0.25, 0.23), vein * 0.55);
  float lich = smoothstep(0.26, 0.4, pfbm(uv, 6, 6, 115u) + 0.3 * pfbm(uv, 40, 3, 117u));
  c = mix(c, vec3(0.13, 0.16, 0.11) * (0.8 + 0.6 * fine), lich * 0.6);
  vec4 pit = pcell(pwarp(uv, 40, 0.012, 121u), 46, 119u, 1.0);
  float hole = smoothstep(0.05 + 0.2 * fract(pit.z * 31.0), 0.02, pit.x) * step(0.9, pit.z) * smoothstep(-0.1, 0.25, mid);
  height = 0.62 + big * 0.18 + mid * 0.1 + fine * 0.05 - hole * 0.18 - vein * 0.04;
  albedo = c * (1.0 - 0.45 * hole);
  rough = 0.74 + 0.18 * lich - 0.12 * vein;
  ao = 1.0 - 0.45 * hole;
}`,
    });
    FX.defineMaterial('bambooLitter', {
      tile: 1.5, relief: 0.035,
      glsl: `
vec4 blade(vec2 uv, int f, uint seed, out float top){
  vec2 x = uv * float(f); ivec2 i = ivec2(floor(x)); vec2 t = fract(x);
  vec4 best = vec4(0.0); top = -1.0;
  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++){
    ivec2 g = ivec2(xx, yy); vec4 h = phash(pwrap(i + g, ivec2(f)), seed), h2 = phash(pwrap(i + g, ivec2(f)), seed + 101u);
    vec2 c = vec2(g) + h.xy - t; float a = h.z * TAU; vec2 d = vec2(cos(a), sin(a));
    float L = 1.35 * (0.7 + 0.6 * h.w);
    float u = dot(-c, d) / L + 0.5, v = dot(-c, vec2(-d.y, d.x));
    if (u < 0.0 || u > 1.0) continue;
    v += (h2.x - 0.5) * 0.22 * sin(u * PI);
    float w = 0.105 * pow(sin(pow(u, 0.75) * PI), 0.8) * (0.7 + 0.6 * h2.z);
    float k = 1.0 - abs(v) / max(w, 1e-4);
    float z = h2.y + u * 0.1;
    if (k > 0.0 && z > top){ top = z; best = vec4(saturate(k * 3.0), u, v / max(w, 1e-4), h2.w); }
  }
  return best;
}
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 3, 5, 3u);
  vec3 col = vec3(0.022, 0.017, 0.011) * (0.7 + 1.2 * pvalue(uv, 70, 5u));
  float h = 0.12 + 0.14 * pfbm(uv, 16, 4, 7u);
  for (int l = 0; l < 5; l++){
    float top;
    vec4 b = blade(uv + vec2(0.211, 0.377) * float(l), 8 + l, 60u + uint(l) * 9u, top);
    if (b.x <= 0.0) continue;
    float bh = 0.28 + 0.12 * float(l) + 0.08 * (1.0 - abs(b.z)) + 0.08 * big;
    if (bh < h) continue;
    vec3 leaf = b.w < 0.45 ? vec3(0.125, 0.105, 0.064) : b.w < 0.72 ? vec3(0.09, 0.07, 0.042) : b.w < 0.9 ? vec3(0.05, 0.042, 0.028) : vec3(0.05, 0.085, 0.03);
    leaf *= 0.7 + 0.55 * pvalue(uv, 90, 11u);
    float rib = smoothstep(0.12, 0.02, abs(b.z)) + 0.5 * smoothstep(0.75, 0.95, sin(b.z * 17.0));
    leaf = mix(leaf, leaf * 1.45 + 0.01, saturate(rib) * 0.55);
    col = mix(col, leaf, b.x);
    h = mix(h, bh, b.x);
  }
  albedo = col;
  height = h;
  rough = 0.72;
  ao = mix(0.4, 1.0, smoothstep(0.1, 0.75, h));
}`,
    });
  }

  class Geo {
    constructor() { this.p = []; this.n = []; this.d = []; this.i = []; }
    v(p, n, d = [0, 0, 0]) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.d.push(d[0], d[1], d[2]); return this.p.length / 3 - 1; }
    P(i) { return [this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]]; }
    N(i) { return [this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]]; }
    tri(a, b, c) {
      const g = cross(sub(this.P(b), this.P(a)), sub(this.P(c), this.P(a)));
      const n = add(add(this.N(a), this.N(b)), this.N(c));
      if (dot(g, n) >= 0) this.i.push(a, b, c);
      else this.i.push(a, c, b);
    }
    quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
    pack() {
      return { verts: [{ data: new Float32Array(this.p), size: 3 }, { data: new Float32Array(this.n), size: 3 }, { data: new Float32Array(this.d), size: 3 }], index: new Uint32Array(this.i) };
    }
  }

  class IMesh {
    constructor(G, geo, inst, max) {
      const gl = G.gl;
      this.G = G;
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      geo.verts.forEach((a, loc) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, a.data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, a.size, gl.FLOAT, false, 0, 0);
      });
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.index, gl.STATIC_DRAW);
      this.count = geo.index.length;
      this.stride = inst.reduce((a, b) => a + b, 0);
      this.max = Math.max(max, 1);
      this.data = new Float32Array(this.max * this.stride);
      this.n = 0;
      this.ibuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
      let off = 0;
      inst.forEach((size, k) => {
        const loc = geo.verts.length + k;
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, this.stride * 4, off * 4);
        gl.vertexAttribDivisor(loc, 1);
        off += size;
      });
      gl.bindVertexArray(null);
    }
    clear() { this.n = 0; }
    push(values) { if (this.n < this.max) this.data.set(values, this.n++ * this.stride); }
    upload() {
      const gl = this.G.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf);
      if (this.n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * this.stride);
    }
    draw(prog, uniforms) {
      if (!this.n) return;
      const gl = this.G.gl;
      this.G.use(prog, uniforms);
      gl.bindVertexArray(this.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0, this.n);
      gl.bindVertexArray(null);
    }
  }

  const GUARD_W = 0.058;
  const GUARD = [[0, 0.0085, -0.018], [0.14, 0.009, -0.0135], [0.34, 0.0062, -0.0112], [0.6, 0.0085, -0.0078], [0.8, 0.0145, -0.001], [0.93, 0.0228, 0.0085], [1, 0.021, 0.0165]];
  const guardAt = (a, col) => {
    let i = 0;
    while (i < GUARD.length - 2 && a > GUARD[i + 1][0]) i++;
    const u = clamp((a - GUARD[i][0]) / (GUARD[i + 1][0] - GUARD[i][0]), 0, 1);
    return lerp(GUARD[i][col], GUARD[i + 1][col], u);
  };
  const guardTop = (a) => guardAt(a, 1), guardBot = (a) => guardAt(a, 2);

  function swordGeometry(chips = [], seed = 1) {
    const g = new Geo(), rnd = FX.rng(seed * 31 + 7);
    const bites = [];
    for (const c of chips) {
      bites.push({ y: BASE + c.s * LB, side: c.side, w: 0.0035 + 0.003 * rnd(), d: 0.05 + 0.05 * rnd(), p: rnd() * TAU });
      if (rnd() < 0.5) bites.push({ y: BASE + c.s * LB + (rnd() < 0.5 ? -1 : 1) * (0.008 + 0.006 * rnd()), side: c.side, w: 0.002 + 0.002 * rnd(), d: 0.03 + 0.03 * rnd(), p: rnd() * TAU });
    }
    const ss = [];
    for (let i = 0; i <= 90; i++) ss.push(i < 90 ? (i / 90) * 0.86 + (i / 90 > 0.6 ? (i / 90 - 0.6) * 0.35 : 0) : 1);
    for (const q of bites) for (let k = -7; k <= 7; k++) ss.push(clamp((q.y - BASE) / LB + (k / 6) * (q.w / LB), 0.001, 0.999));
    ss.sort((a, b) => a - b);
    const bite = (y, side) => {
      let d = 0;
      for (const q of bites) {
        if (q.side !== side) continue;
        const u = Math.abs(y - q.y) / q.w;
        if (u < 1) d = Math.max(d, q.d * (1 - Math.pow(u, 1.6)) * (0.75 + 0.25 * Math.sin(u * 9 + q.p)));
      }
      return d;
    };
    const SEC = [[1, 0], [0.68, 0.6], [0.34, 0.72], [0.1, 0.8], [0, 1.0], [-0.1, 0.8], [-0.34, 0.72], [-0.68, 0.6], [-1, 0]];
    const pt = (j, s, side) => {
      const y = BASE + s * LB, edge = Math.abs(SEC[j][0]) === 1 ? bite(y, Math.sign(SEC[j][0])) : 0;
      return [SEC[j][0] * halfW(s) * (1 - edge), y, side * SEC[j][1] * halfT(s)];
    };
    for (const side of [1, -1]) {
      for (let j = 0; j + 1 < SEC.length; j++) {
        let prev = null;
        for (const s of ss) {
          const sc = Math.min(s, 0.9995);
          const a = pt(j, sc, side), b = pt(j + 1, sc, side);
          const a2 = pt(j, Math.max(sc - 0.004, 0), side), a3 = pt(j, Math.min(sc + 0.004, 0.9999), side);
          let n = norm(cross(sub(b, a), sub(a3, a2)));
          if (n[2] * side < 0) n = scl(n, -1);
          const va = g.v(a, n, [0, sc, SEC[j][0]]), vb = g.v(b, n, [0, sc, SEC[j + 1][0]]);
          if (prev) g.quad(prev[0], prev[1], vb, va);
          prev = [va, vb];
        }
      }
    }
    const loft = (outline, rows, part, at = (y, x) => y) => {
      const n = outline.length;
      for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < n; i++) {
        const [x0, z0] = outline[i], [x1, z1] = outline[(i + 1) % n];
        const [ya, ka, la] = rows[r], [yb, kb, lb] = rows[r + 1];
        const A = [x0 * ka, at(ya, x0 * ka), z0 * la], B = [x1 * ka, at(ya, x1 * ka), z1 * la];
        const C = [x1 * kb, at(yb, x1 * kb), z1 * lb], D = [x0 * kb, at(yb, x0 * kb), z0 * lb];
        let nn = norm(cross(sub(C, A), sub(D, B)));
        const mid = scl(add(add(A, B), add(C, D)), 0.25), out = [mid[0], 0, mid[2]];
        const cap = Math.abs(yb - ya) < 1e-6 ? [0, ya > rows[0][0] ? 1 : -1, 0] : null;
        if (dot(nn, cap || out) < 0) nn = scl(nn, -1);
        const v = [A, B, C, D].map((q, k) => g.v(q, nn, [part, i / n, q[1]]));
        g.quad(v[0], v[1], v[2], v[3]);
      }
    };
    {
      const us = [];
      for (let k = -20; k <= 20; k++) us.push(k / 20);
      const thick = (a) => 0.0108 * (1 - 0.5 * a * a) * (a < 0.3 ? 1.22 - 0.22 * sstep(0.18, 0.3, a) : 1) * (a > 0.97 ? 0.45 : 1);
      const ring = (u) => {
        const a = Math.abs(u), t = guardTop(a), b = guardBot(a), h = thick(a), c = Math.min(0.0032, (t - b) * 0.3);
        return [[t, 0], [t - c, h], [b + c, h], [b, 0], [b + c, -h], [t - c, -h]].map(([y, z]) => [u * GUARD_W, y, z]);
      };
      const rings = us.map(ring);
      for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < 6; i++) {
        const A = rings[r][i], B = rings[r][(i + 1) % 6], C = rings[r + 1][(i + 1) % 6], E = rings[r + 1][i];
        let nn = norm(cross(sub(C, A), sub(E, B)));
        const mid = scl(add(add(A, B), add(C, E)), 0.25), cy = (rings[r][0][1] + rings[r][3][1] + rings[r + 1][0][1] + rings[r + 1][3][1]) / 4;
        if (dot(nn, [0, mid[1] - cy, mid[2]]) < 0) nn = scl(nn, -1);
        const v = [A, B, C, E].map((q) => g.v(q, nn, [1, i / 6, q[1]]));
        g.quad(v[0], v[1], v[2], v[3]);
      }
      for (const [r, sgn] of [[0, -1], [rings.length - 1, 1]]) {
        const c = scl(rings[r].reduce((a, b) => add(a, b), [0, 0, 0]), 1 / 6), ci = g.v(c, [sgn, 0, 0], [1, 0, c[1]]);
        const vs = rings[r].map((q) => g.v(q, [sgn, 0, 0], [1, 0, q[1]]));
        for (let i = 0; i < 6; i++) g.tri(ci, vs[i], vs[(i + 1) % 6]);
      }
    }
    {
      const w = halfW(0.02), t = halfT(0.02), N = 48, E = 1.45;
      const ROWS = [[0.004, 1.1, 1.45], [0.0055, 1.14, 1.66], [0.0085, 1.1, 1.52], [0.018, 1.08, 1.45], [0.027, 1.065, 1.36], [0.031, 1.05, 1.26], [0.0345, 0.985, 1.0]];
      const se = (c) => Math.sign(c) * Math.pow(Math.abs(c), 2 / E);
      const grid = ROWS.map(([y, kx, kz]) => Array.from({ length: N }, (_, i) => {
        const a = (i / N) * TAU, x = se(Math.cos(a)) * w * kx, z = se(Math.sin(a)) * t * kz;
        return [x, y + (y > 0.02 ? 0.004 * Math.max(0, 1 - Math.abs(x) / (w * 1.1)) : 0), z];
      }));
      const vs = grid.map((row, r) => row.map((q, i) => {
        const du = sub(row[(i + 1) % N], row[(i + N - 1) % N]), dv = sub(grid[Math.min(r + 1, ROWS.length - 1)][i], grid[Math.max(r - 1, 0)][i]);
        let nn = norm(cross(du, dv));
        if (nn[0] * q[0] + nn[2] * q[2] < 0) nn = scl(nn, -1);
        return g.v(q, nn, [4, i / N, q[1]]);
      }));
      for (let r = 0; r + 1 < ROWS.length; r++) for (let i = 0; i < N; i++) g.quad(vs[r][i], vs[r][(i + 1) % N], vs[r + 1][(i + 1) % N], vs[r + 1][i]);
    }
    const tube = (y0, y1, rx, rz, rings, sides, part, waist) => {
      const vs = [];
      for (let k = 0; k <= rings; k++) {
        const u = k / rings, y = lerp(y0, y1, u), w = 1 - waist * Math.sin(u * Math.PI);
        for (let i = 0; i <= sides; i++) {
          const a = (i / sides) * TAU, c = Math.cos(a), s = Math.sin(a);
          vs.push(g.v([c * rx * w, y, s * rz * w], norm([c / rx, 0, s / rz]), [part, i / sides, y]));
        }
      }
      for (let k = 0; k < rings; k++) for (let i = 0; i < sides; i++) {
        const a = k * (sides + 1) + i;
        g.quad(vs[a], vs[a + 1], vs[a + sides + 2], vs[a + sides + 1]);
      }
    };
    {
      const rings = 150, sides = 48, y0 = -0.186, y1 = -0.016, vs = [];
      const radius = (th, y) => {
        const a = (th / TAU) * 6 + y * 46, b = (th / TAU) * 6 - y * 46;
        const cordAt = (x) => sstep(0.26, 0.42, Math.abs(x - Math.floor(x) - 0.5));
        return 1 - 0.085 * Math.sin(((y - y0) / (y1 - y0)) * Math.PI) + 0.09 * Math.max(cordAt(a), cordAt(b));
      };
      for (let k = 0; k <= rings; k++) {
        const y = lerp(y0, y1, k / rings);
        for (let i = 0; i <= sides; i++) {
          const th = (i / sides) * TAU, c = Math.cos(th), s = Math.sin(th), w = radius(th, y);
          vs.push(g.v([c * 0.0153 * w, y, s * 0.0116 * w], norm([c / 0.0153, 0, s / 0.0116]), [2, i / sides, y]));
        }
      }
      for (let k = 0; k < rings; k++) for (let i = 0; i < sides; i++) {
        const a = k * (sides + 1) + i;
        g.quad(vs[a], vs[a + 1], vs[a + sides + 2], vs[a + sides + 1]);
      }
    }
    const ROUND = Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * TAU), Math.sin((i / 24) * TAU)]);
    loft(ROUND, [[-0.022, 0.0162, 0.0126], [-0.0205, 0.018, 0.0144], [-0.019, 0.0172, 0.0136], [-0.015, 0.0186, 0.015], [-0.011, 0.0172, 0.0136], [-0.0095, 0.018, 0.0144], [-0.008, 0.0164, 0.0128]], 3);
    loft(ROUND, [[-0.198, 0.0164, 0.0128], [-0.1965, 0.0182, 0.0146], [-0.193, 0.0174, 0.0138], [-0.188, 0.0184, 0.0148], [-0.1855, 0.0174, 0.0138], [-0.184, 0.0158, 0.0122]], 3);
    loft(ROUND, [[-0.198, 0.0168, 0.012], [-0.203, 0.0142, 0.0104], [-0.208, 0.0196, 0.0118], [-0.214, 0.0262, 0.0146], [-0.222, 0.0284, 0.0158], [-0.2295, 0.0262, 0.0146], [-0.2335, 0.019, 0.011], [-0.2345, 0.0092, 0.0074], [-0.239, 0.0066, 0.0056], [-0.2405, 0.0001, 0.0001]], 3);
    return g.pack();
  }

  function addLeaf(g, root, dirL, up, L, W, droop, id, segs = 6) {
    const side = norm(cross(dirL, up));
    const nrm = norm(cross(side, dirL));
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const w = W * Math.pow(Math.max(Math.sin(Math.pow(u, 0.6) * Math.PI), 0), 0.95) * (1 - 0.3 * u);
      const c = add(add(root, scl(dirL, L * u)), [0, -droop * L * u * u, 0]);
      const bend = norm(add(dirL, [0, -2 * droop * u, 0]));
      let nn = norm(cross(side, bend));
      if (dot(nn, nrm) < 0) nn = scl(nn, -1);
      const lift = scl(nn, w * 0.28);
      const a = g.v(add(add(c, scl(side, -w / 2)), lift), norm(add(nn, scl(side, 0.45))), [u, -1, id]);
      const b = g.v(c, nn, [u, 0, id]);
      const d = g.v(add(add(c, scl(side, w / 2)), lift), norm(add(nn, scl(side, -0.45))), [u, 1, id]);
      if (prev) { g.quad(prev[0], prev[1], b, a); g.quad(prev[1], prev[2], d, b); }
      prev = [a, b, d];
    }
  }
  function sprayGeometry(seed, forks, perFan, segs, widen = 1) {
    const g = new Geo(), rnd = FX.rng(seed * 7919 + 5);
    const stalk = (pts, r0, r1) => {
      let prev = null;
      pts.forEach((c, i) => {
        const u = i / (pts.length - 1), r = lerp(r0, r1, u);
        const d = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
        const e = norm(cross(d, [0, 1, 0.013])), f = cross(d, e);
        const ring = [0, 1, 2].map((k) => { const t = (k / 3) * TAU; const n = add(scl(e, Math.cos(t)), scl(f, Math.sin(t))); return g.v(add(c, scl(n, r)), n, [u, 2, 0]); });
        if (prev) for (let k = 0; k < 3; k++) g.quad(prev[k], prev[(k + 1) % 3], ring[(k + 1) % 3], ring[k]);
        prev = ring;
      });
    };
    const knee = [0.085, 0.012, 0];
    stalk([[0, 0, 0], [0.045, 0.011, 0.003], knee], 0.0034, 0.0027);
    const total = forks * perFan;
    let leaf = 0;
    for (let f = 0; f < forks; f++) {
      const yaw = (f - (forks - 1) / 2) * (0.8 + rnd() * 0.35) + (rnd() - 0.5) * 0.35;
      const len = 0.08 + rnd() * 0.12, rise = 0.25 - rnd() * 0.55;
      const P = (u) => add(knee, [Math.cos(yaw) * len * u, len * (rise * u - 0.45 * u * u), Math.sin(yaw) * len * u]);
      stalk([P(0), P(0.5), P(1)], 0.0022, 0.0011);
      for (let i = 0; i < perFan; i++, leaf++) {
        const root = P(i === perFan - 1 ? 1 : 0.5 + 0.5 * rnd());
        const side = (i - (perFan - 1) / 2) / Math.max(perFan - 1, 1);
        const ly = yaw + side * 1.9 + (rnd() - 0.5) * 0.4, hang = 0.45 + rnd() * 0.75;
        const dirL = norm([Math.cos(ly) * Math.cos(hang), -Math.sin(hang), Math.sin(ly) * Math.cos(hang)]);
        const up0 = norm(sub([0, 1, 0], scl(dirL, dirL[1]))), sideV = norm(cross(dirL, up0));
        const roll = (rnd() - 0.5) * 1.5;
        const up = norm(add(scl(up0, Math.cos(roll)), scl(sideV, Math.sin(roll))));
        const L = 0.095 + rnd() * 0.075;
        addLeaf(g, root, dirL, up, L, (0.019 + rnd() * 0.009) * widen, 0.08 + rnd() * 0.24, (leaf + 1) / total, segs);
      }
    }
    return g.pack();
  }
  function leafGeometry() {
    const g = new Geo();
    addLeaf(g, [-0.5, 0, 0], [1, 0, 0], [0, 1, 0], 1.0, 0.13, 0.06, 0.5, 8);
    return g.pack();
  }

  function splinterGeometry() {
    const g = new Geo();
    const X = [-0.5, -0.3, 0.05, 0.34, 0.5], R = [0.08, 0.85, 1.0, 0.6, 0.02];
    const C = [[1.0, 0.0], [-0.45, 0.9], [-0.55, -0.8]];
    for (let f = 0; f < 3; f++) {
      const a = C[f], b = C[(f + 1) % 3];
      const n = norm([0, (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5]);
      let prev = null;
      for (let i = 0; i < X.length; i++) {
        const skew = i === 1 ? 0.04 : i === 3 ? -0.03 : 0;
        const va = g.v([X[i] + skew * a[0], a[0] * R[i], a[1] * R[i]], n, [i / (X.length - 1), 0, f]);
        const vb = g.v([X[i] + skew * b[0], b[0] * R[i], b[1] * R[i]], n, [i / (X.length - 1), 1, f]);
        if (prev) g.quad(prev[0], prev[1], vb, va);
        prev = [va, vb];
      }
    }
    return g.pack();
  }

  function culmGeometry(sides, rings, internodes) {
    const g = { p: [], n: [], d: [], i: [] };
    let row = 0;
    const push = (i, f, s) => {
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * TAU;
        g.p.push(Math.cos(a), s, Math.sin(a));
        g.n.push(i, f, k / sides);
      }
      row++;
    };
    for (let i = 0; i < internodes; i++) for (const [f, s] of rings) push(i, f, s);
    push(internodes, 0, rings[0][1]);
    for (let r = 0; r < row - 1; r++) for (let k = 0; k < sides; k++) {
      const a = r * (sides + 1) + k, b = a + 1, c = a + sides + 2, d = a + sides + 1;
      g.i.push(a, c, b, a, d, c);
    }
    return { verts: [{ data: new Float32Array(g.p), size: 3 }, { data: new Float32Array(g.n), size: 3 }], index: new Uint32Array(g.i) };
  }

  const MOON_AZ = Math.atan2(MOON[0], -MOON[2]);
  const MATES = [[-2.7, -3.45, 0.041, 6.4, [-0.085, 0.03], 0.97], [2.72, -3.34, 0.036, 5.6, [0.11, -0.045], 0.62], [-1.18, -4.78, 0.032, 4.6, [0.07, -0.09], 1.35],
    [0.55, -4.95, 0.047, 7.4, [-0.055, -0.035], 0.9], [-2.36, -3.86, 0.027, 3.9, [-0.12, -0.02], 0.2], [2.3, -4.62, 0.055, 8.2, [0.06, -0.02], 0.45]];

  const FEET = [[2.72, 0.95, 0.082, 0.25, [0.9, 0.436], 0.034], [3.85, 0.7, 0.064, 0.21, [0.6, 0.8], 0.03]];

  const OCCLUDERS = [[-2.34, 1.62, 0.07], [-2.62, 1.1, 0.027], [2.72, 0.95, 0.082], [-3.55, 1.35, 0.058], [-4.45, 0.25, 0.026], [-4.18, 0.05, 0.072],
    [3.85, 0.7, 0.064], [4.55, 2.1, 0.03], [-5.35, -2.3, 0.082], [5.15, -2.9, 0.036], [5.55, -2.6, 0.074], [-3.7, -5.0, 0.076], [-3.45, -5.2, 0.022],
    [4.3, -5.35, 0.05], [-1.3, -6.5, 0.046], ...CUTS.map((k) => [k.x, k.z, k.r]), ...MATES.map((m) => [m[0], m[1], m[2]])];

  const BOULDERS = [
    ['boulder', 1, 5.75, -4.95, 0.98, 0.9, 0.5, 0.08], ['boulder', 3, 4.98, -4.05, 0.5, 0.86, 2.3, 0.14], ['block', 0, 6.45, -3.55, 0.56, 0.95, 0.2, 0.3], ['boulder', 4, 4.72, -5.5, 0.36, 0.75, 4.0, 0.1],
    ['boulder', 0, -5.75, -4.95, 0.56, 0.66, 1.1, 0.06], ['boulder', 5, -5.2, -3.35, 0.27, 0.7, 3.2, 0.2], ['boulder', 2, -5.05, -1.05, 0.33, 0.72, 0.7, 0.16], ['boulder', 1, -5.7, 0.75, 0.26, 0.7, 5.1, 0.2],
    ['boulder', 2, 4.3, -8.0, 0.72, 0.6, 0.3, 0.08], ['boulder', 3, -4.3, -7.7, 0.64, 0.68, 4.4, 0.1], ['boulder', 4, -2.5, -7.25, 0.46, 0.7, 1.9, 0.12], ['boulder', 5, 2.9, -6.6, 0.42, 0.72, 5.6, 0.1],
    ['boulder', 0, -1.95, -6.45, 0.3, 0.75, 2.8, 0.2], ['boulder', 1, 1.75, -5.55, 0.24, 0.72, 0.9, 0.2], ['boulder', 5, 5.65, 0.15, 0.44, 0.76, 2.1, 0.14], ['boulder', 3, 5.3, -4.55, 0.24, 0.8, 1.0, 0.3],
    ['boulder', 2, -4.95, 2.6, 0.34, 0.7, 0.4, 0.15], ['boulder', 4, -2.85, 3.2, 0.15, 0.7, 2.4, 0.2], ['boulder', 3, 3.2, 2.6, 0.22, 0.72, 4.9, 0.2],
  ];
  function litterGeometry(kind) {
    const g = new Geo();
    if (kind === 3) {
      const N = 8, M = 6;
      let prev = null;
      for (let i = 0; i <= N; i++) {
        const u = i / N, R = 0.11 * (1 - 0.55 * u) + 0.01, open = 2.2 + 1.2 * Math.sin(u * 2.6);
        const row = [];
        for (let k = 0; k <= M; k++) {
          const v = k / M * 2 - 1, a = v * open;
          const x = u - 0.5, y = R * (1 - Math.cos(a)) * 0.8 + 0.06 * u * u * u, z = R * Math.sin(a);
          row.push(g.v([x, y, z], norm([0.0, Math.cos(a), -Math.sin(a)]), [u, v, 3]));
        }
        if (prev) for (let k = 0; k < M; k++) g.quad(prev[k], prev[k + 1], row[k + 1], row[k]);
        prev = row;
      }
      return g.pack();
    }
    const N = 7;
    const curl = [0.07, 0.24, 0.03][kind], cup = [0.22, 0.3, 0.7][kind], sway = [0.03, -0.05, 0.06][kind];
    const prof = (u) => [u - 0.5, curl * Math.pow(Math.abs(u - 0.5) * 2, 2.4) + 0.012 * Math.sin(u * 9 + kind), sway * Math.sin(u * 3.1)];
    let prev = null;
    for (let i = 0; i <= N; i++) {
      const u = i / N, w = 0.068 * Math.pow(Math.max(Math.sin(Math.pow(u, 0.75) * Math.PI), 0), 0.8) + 0.002;
      const c = prof(u), t = norm(sub(prof(u + 0.02), prof(u - 0.02)));
      const nn = norm(cross([0, 0, 1], t));
      const row = [-1, 0, 1].map((v) => g.v([c[0], c[1] + Math.abs(v) * w * cup, c[2] + v * w], norm(add(nn, [0, 0, -v * cup * 0.9])), [u, v, kind]));
      if (prev) { g.quad(prev[0], prev[1], row[1], row[0]); g.quad(prev[1], prev[2], row[2], row[1]); }
      prev = row;
    }
    return g.pack();
  }
  function litterPlan(ground, bases) {
    const rnd = FX.rng(5521), out = [[], [], [], []];
    const gauss = () => { const a = Math.sqrt(-2 * Math.log(1 - rnd() * 0.999)), b = rnd() * TAU; return [a * Math.cos(b), a * Math.sin(b)]; };
    const inStone = (x, z) => BOULDERS.some(([, , bx, bz, s_]) => Math.hypot(x - bx, z - bz) < s_ * 0.82) || bases.some(([bx, bz, r]) => Math.hypot(x - bx, z - bz) < r * 1.1);
    const put = (x, z, lift, size, kind, tilt, pale = 0) => {
      if (inStone(x, z)) return;
      const yaw = rnd() * TAU, tx = (rnd() - 0.5) * tilt, tz = (rnd() - 0.5) * tilt;
      let q = qmul(qaxis([0, 1, 0], yaw), qmul(qaxis([0, 0, 1], tz), qaxis([1, 0, 0], tx)));
      if (kind < 3 && rnd() < 0.22) q = qmul(q, qaxis([1, 0, 0], Math.PI));
      out[kind].push([x, ground(x, z) + lift, z, size, ...q, rnd(), pale, 0, 0]);
    };
    const leafKind = () => { const r = rnd(); return r < 0.45 ? 0 : r < 0.72 ? 1 : 2; };
    const drift = (cx, cz, n, sig, lift, sizeK = 1, pale = 0) => {
      for (let i = 0; i < n; i++) {
        const [a, b] = gauss(), x = cx + a * sig, z = cz + b * sig * 0.7;
        const near_ = Math.exp(-(a * a + b * b) * 0.5);
        put(x, z, 0.004 + lift * near_ * rnd() + 0.008 * rnd(), (0.09 + rnd() * 0.07) * sizeK, leafKind(), 0.25 + 0.7 * near_, pale);
      }
    };
    for (let i = 0; i < 340; i++) drift((rnd() - 0.5) * 14, -4.55 - rnd() * rnd() * 4.5, 14 + Math.floor(rnd() * 34), 0.1 + rnd() * 0.32, 0.05);
    for (let i = 0; i < 230; i++) {
      const side = rnd() < 0.4;
      const x = side ? (rnd() < 0.5 ? -1 : 1) * (4.7 + rnd() * 6) : (rnd() - 0.5) * 24;
      const z = side ? -5 + rnd() * 11 : -8 - rnd() * 8;
      drift(x, z, 10 + Math.floor(rnd() * 24), 0.14 + rnd() * 0.5, 0.04, 1.15);
    }
    for (const [, , bx, bz, s_] of BOULDERS) for (let i = 0; i < 4; i++) { const a = rnd() * TAU; drift(bx + Math.cos(a) * s_ * 1.05, bz + Math.abs(Math.sin(a)) * s_ * 0.9, 16, 0.12, 0.06); }
    for (const [bx, bz, r] of bases) drift(bx + (rnd() - 0.5) * 0.3, bz - 0.12 - rnd() * 0.14, 46, 0.17, 0.05);
    for (let i = 0; i < 800; i++) put((rnd() - 0.5) * 9.4, -4.55 - rnd() * rnd() * 0.22, 0.004 + rnd() * 0.035, 0.085 + rnd() * 0.07, leafKind(), 0.9);
    for (let i = 0; i < 64; i++) {
      const left = rnd() < 0.5;
      drift((left ? -1 : 1) * (3.5 + rnd() * 1.0), -4.0 + rnd() * 7.5, 6 + Math.floor(rnd() * 16), 0.09 + rnd() * 0.16, 0.012, 0.95, 0.6);
    }
    for (let i = 0; i < 26; i++) drift((rnd() - 0.5) * 8, -3.95 + rnd() * rnd() * 0.8, 5 + Math.floor(rnd() * 12), 0.08 + rnd() * 0.14, 0.01, 0.95, 0.5);
    for (let i = 0; i < 380; i++) put((rnd() - 0.5) * 8.6, -3.6 + rnd() * 7.6, 0.003, 0.08 + rnd() * 0.09, leafKind(), 0.12, 1);
    for (let i = 0; i < 34; i++) drift((rnd() - 0.5) * 7.4, -2.6 + rnd() * 5.6, 3 + Math.floor(rnd() * 9), 0.05 + rnd() * 0.09, 0.008, 1.0, 1);
    for (let i = 0; i < 260; i++) {
      const x = (rnd() - 0.5) * 16, z = -4.55 - rnd() * rnd() * 8;
      put(x, z, 0.012 + rnd() * 0.02, 0.18 + rnd() * 0.2, 3, 0.45);
    }
    return out;
  }

  function lichenGeometry(seed) {
    const g = new Geo(), rnd = FX.rng(seed * 977 + 3), S = 14;
    const lobe = Array.from({ length: S }, () => 0.68 + rnd() * 0.5);
    const c = g.v([0, 0.05, 0], [0, 1, 0], [0, 0, 0]);
    const ring = (rr, y, h) => Array.from({ length: S }, (_, k) => {
      const a = (k / S) * TAU, r = rr * (h > 0.9 ? lobe[k] : 0.5 + 0.5 * lobe[k]);
      return g.v([Math.cos(a) * r, y, Math.sin(a) * r], [0, 1, 0], [h, k / S, 0]);
    });
    const a = ring(0.56, 0.04, 0.55), b = ring(1.0, -0.02, 1.0);
    for (let k = 0; k < S; k++) { const j = (k + 1) % S; g.tri(c, a[k], a[j]); g.quad(a[k], b[k], b[j], a[j]); }
    return g.pack();
  }
  function lichenPlan(rocks) {
    const rnd = FX.rng(8803), out = [[], []];
    for (const r of rocks) {
      if (!r.big || r.scale < 0.2 || !FX.rockGeometry) continue;
      const g = FX.rockGeometry(r.kind, r.variant, 0), d = r.data, s = d[3], q = [d[4], d[5], d[6], d[7]], sq = [d[8], d[9], d[10]];
      const P = g.positions, N = g.normals, pts = [];
      for (let i = 0; i < P.length; i += 3) {
        const n = norm(qrot(q, [N[i] / sq[0], N[i + 1] / sq[1], N[i + 2] / sq[2]]));
        if (n[1] < -0.05) continue;
        pts.push([add(qrot(q, [P[i] * sq[0] * s, P[i + 1] * sq[1] * s, P[i + 2] * sq[2] * s]), [d[0], d[1], d[2]]), n]);
      }
      if (pts.length < 20) continue;
      const colonies = Math.round(3 + r.scale * 9);
      for (let c = 0; c < colonies; c++) {
        const [cp] = pts[Math.floor(rnd() * pts.length)];
        const spread = 0.03 + rnd() * 0.13 * Math.min(1, r.scale * 1.3);
        const near_ = pts.filter(([p]) => Math.abs(p[0] - cp[0]) < spread && Math.hypot(p[0] - cp[0], p[1] - cp[1], p[2] - cp[2]) < spread);
        const tone = rnd(), count = 2 + Math.floor(rnd() * 9);
        for (let k = 0; k < count && near_.length; k++) {
          const [p, n] = near_[Math.floor(rnd() * near_.length)];
          const size = 0.012 + 0.04 * rnd() * rnd() * Math.min(1, r.scale * 1.4);
          const ax = norm([n[2], 0.0001, -n[0]]), ang = Math.acos(clamp(n[1], -1, 1));
          const qn = qmul(qaxis(ax, ang), qaxis([0, 1, 0], rnd() * TAU));
          const at = add(p, scl(n, 0.004 + size * 0.03));
          out[Math.floor(rnd() * 2)].push([at[0], at[1], at[2], size, ...qn, rnd(), tone, 0, 0]);
        }
      }
    }
    return out;
  }

  function mossGeometry(seed) {
    const g = new Geo(), rnd = FX.rng(seed * 131 + 7);
    const R = 4, S = 9, lumps = [];
    for (let i = 0; i < 7; i++) lumps.push([rnd() * TAU, 0.15 + rnd() * 1.25, 0.2 + rnd() * 0.45]);
    const at = (i, k) => {
      const el = (i / R) * (Math.PI / 2 + 0.3) - 0.3, az = (k / S) * TAU;
      const d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
      let r = 1;
      for (const [a, e, s] of lumps) r += s * Math.pow(Math.max(0, d[0] * Math.cos(e) * Math.cos(a) + d[1] * Math.sin(e) + d[2] * Math.cos(e) * Math.sin(a)), 10);
      return [d[0] * r, d[1] * r * 0.4, d[2] * r];
    };
    const grid = [];
    for (let i = 0; i <= R; i++) {
      grid.push(Array.from({ length: S }, (_, k) => {
        const p = at(i, k);
        return g.v(p, norm([p[0], p[1] * 5.0 + 0.02, p[2]]), [Math.max(p[1] / 0.4, 0), k / S, 0]);
      }));
    }
    for (let i = 0; i < R; i++) for (let k = 0; k < S; k++) g.quad(grid[i][k], grid[i][(k + 1) % S], grid[i + 1][(k + 1) % S], grid[i + 1][k]);
    return g.pack();
  }
  function mossPlan(rocks) {
    const rnd = FX.rng(6173), out = [[], [], []];
    for (const r of rocks) {
      if (!r.big || r.scale < 0.2 || !FX.rockGeometry) continue;
      const g = FX.rockGeometry(r.kind, r.variant, 0), d = r.data, s = d[3], q = [d[4], d[5], d[6], d[7]], sq = [d[8], d[9], d[10]];
      const P = g.positions, N = g.normals, pts = [];
      for (let i = 0; i < P.length; i += 3) {
        const n = norm(qrot(q, [N[i] / sq[0], N[i + 1] / sq[1], N[i + 2] / sq[2]]));
        if (n[1] < 0.52) continue;
        pts.push([add(qrot(q, [P[i] * sq[0] * s, P[i + 1] * sq[1] * s, P[i + 2] * sq[2] * s]), [d[0], d[1], d[2]]), n]);
      }
      if (pts.length < 20) continue;
      const colonies = Math.round(4 + r.scale * 12);
      for (let c = 0; c < colonies; c++) {
        const [cp] = pts[Math.floor(rnd() * pts.length)];
        const spread = 0.04 + rnd() * rnd() * 0.22 * Math.min(1, r.scale * 1.3);
        const near_ = pts.filter(([p]) => Math.abs(p[0] - cp[0]) < spread && Math.hypot(p[0] - cp[0], p[1] - cp[1], p[2] - cp[2]) < spread);
        const tone = rnd(), count = 6 + Math.floor(rnd() * 46 * Math.min(1, r.scale * 1.2) * (spread / 0.2 + 0.3));
        for (let k = 0; k < count && near_.length; k++) {
          const [p, n] = near_[Math.floor(rnd() * near_.length)];
          const middle = 1 - Math.hypot(p[0] - cp[0], p[1] - cp[1], p[2] - cp[2]) / spread;
          const size = 0.014 + 0.03 * rnd() * rnd() + 0.034 * middle * rnd();
          const ax = norm([n[2], 0.0001, -n[0]]), ang = Math.acos(clamp(n[1], -1, 1));
          const qn = qmul(qaxis(ax, ang), qaxis([0, 1, 0], rnd() * TAU));
          const at = add(p, scl(n, -size * 0.16));
          out[Math.floor(rnd() * 3)].push([at[0], at[1], at[2], size, ...qn, rnd(), tone, 0, 0]);
        }
      }
    }
    return out;
  }

  function sheathGeometry() {
    const g = new Geo(), A = 18, V = 9;
    const grid = [];
    for (let j = 0; j <= V; j++) {
      grid.push(Array.from({ length: A + 1 }, (_, k) => g.v([-2.45 + 4.9 * (k / A), j / V, 0], [1, 0, 0], [k / A, j / V, 0])));
    }
    for (let j = 0; j < V; j++) for (let k = 0; k < A; k++) g.quad(grid[j][k], grid[j][k + 1], grid[j + 1][k + 1], grid[j + 1][k]);
    return g.pack();
  }
  const hashI3x = (a, b, c) => {
    let x = (Math.imul(a, 1664525) + 1013904223) >>> 0, y = (Math.imul(b, 1664525) + 1013904223) >>> 0, z = (Math.imul(c, 1664525) + 1013904223) >>> 0;
    x = (x + Math.imul(y, z)) >>> 0; y = (y + Math.imul(z, x)) >>> 0; z = (z + Math.imul(x, y)) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0; y = (y ^ (y >>> 16)) >>> 0; z = (z ^ (z >>> 16)) >>> 0;
    return ((x + Math.imul(y, z)) >>> 8) / 16777216;
  };
  function sheathPlan(culms, ground) {
    const rnd = FX.rng(3319), out = [];
    for (const c of culms) {
      if (c.lod !== 0 || c.nearK) continue;
      const grow = (i) => i - 3 * (1 - Math.exp(-i / 4)), N = c.H / c.L;
      for (let i = 1; i < 30; i++) {
        const u = (grow(i) * N / grow(N) + (hashI3x(i, Math.trunc(Math.fround(Math.fround(c.seed) * 13)), 7) - 0.5) * 0.22) * c.L;
        if (u > Math.min(c.H * 0.5, 4.0)) break;
        if (rnd() > (u < 1.4 ? 0.34 : 0.16)) continue;
        const x = u / c.H, arch = x ** 4;
        const r = c.r * (1 - 0.45 * Math.pow(x, 1.6)) * lerp(1, 0.17, sstep(0.56, 1, x));
        const len_ = c.L * (0.9 + rnd() * 0.85);
        out.push([c.x + c.lean[0] * u + c.bend[0] * arch, ground(c.x, c.z) - 0.05 + u, c.z + c.lean[1] * u + c.bend[1] * arch, r,
          c.lean[0], c.lean[1], rnd() * TAU, len_, c.seed, u, rnd(), 0]);
      }
    }
    return out;
  }

  function bedGeometry(bases, gy, feet = []) {
    const g = new Geo(), rnd = FX.rng(3307);
    const tab = Array.from({ length: 256 }, () => rnd());
    const vn2 = (x, z) => {
      const i = Math.floor(x), k = Math.floor(z), fx = x - i, fz = z - k, h = (a, b) => tab[((a * 157 + b * 113) % 256 + 256) % 256];
      const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
      return lerp(lerp(h(i, k), h(i + 1, k), u), lerp(h(i, k + 1), h(i + 1, k + 1), u), v);
    };
    const up = [0, 1, 0];
    const tube = (pts, radii, sides, part, seed) => {
      let prev = null;
      for (let k = 0; k < pts.length; k++) {
        const t = norm(sub(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]));
        const a = norm(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : up)), b = cross(t, a);
        const ring = [];
        for (let i = 0; i <= sides; i++) {
          const th = (i / sides) * TAU, n = add(scl(a, Math.cos(th)), scl(b, Math.sin(th)));
          ring.push(g.v(add(pts[k], scl(n, radii[k])), n, [part, k / (pts.length - 1), seed]));
        }
        if (prev) for (let i = 0; i < sides; i++) g.quad(prev[i], prev[i + 1], ring[i + 1], ring[i]);
        prev = ring;
      }
    };

    const stone = (c, q, outline, T, bev, sink, seed, worn = 1) => {
      const P = (p) => add(c, qrot(q, p)), N = (n) => norm(qrot(q, n));
      const pts = [];
      for (let i = 0; i < outline.length; i++) {
        const a = outline[i], b = outline[(i + 1) % outline.length];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(2, Math.ceil(L / 0.045));
        for (let k = 0; k < m; k++) {
          const u = k / m, x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u), l = Math.hypot(x, z) || 1;
          const jag = 1 + (rnd() - 0.5) * (k ? 0.02 : 0.008) * worn / l - (rnd() > 0.92 ? (0.012 + 0.022 * rnd()) * worn / l : 0);
          pts.push([x * jag, z * jag]);
        }
      }
      const n = pts.length;
      const inset = pts.map(([x, z]) => { const l = Math.hypot(x, z) || 1, k = 1 - (bev * (0.7 + 0.8 * rnd())) / l; return [x * k, z * k]; });
      const top = (x, z) => T + ((vn2(x * 22 + seed * 40, z * 22) - 0.5) * 0.012 + (vn2(x * 7 + seed * 9, z * 7) - 0.5) * 0.016) * worn;
      const mid = inset.map(([x, z]) => [x * 0.55, z * 0.55]);
      const centre = g.v(P([0, top(0, 0), 0]), N(up), [4, 1, seed]);
      const ringM = mid.map(([x, z]) => g.v(P([x, top(x, z), z]), N([0, 1, 0]), [4, 0.6, seed]));
      const ringI = inset.map(([x, z]) => { const l = Math.hypot(x, z) || 1; return g.v(P([x, top(x, z), z]), N([x / l * 0.22, 1, z / l * 0.22]), [4, 0.15, seed]); });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        g.tri(centre, ringM[i], ringM[j]);
        g.quad(ringM[i], ringI[i], ringI[j], ringM[j]);
        const t0 = [inset[i][0], top(...inset[i]), inset[i][1]], t1 = [inset[j][0], top(...inset[j]), inset[j][1]];
        const e0 = [pts[i][0], T - bev * 0.8, pts[i][1]], e1 = [pts[j][0], T - bev * 0.8, pts[j][1]];
        const b0 = [pts[i][0] * 1.02, -sink, pts[i][1] * 1.02], b1 = [pts[j][0] * 1.02, -sink, pts[j][1] * 1.02];
        const face = (a, b, c_, d) => {
          let nn = norm(cross(sub(b, a), sub(d, a)));
          if (dot(nn, [a[0] + b[0], 0.3 * T, a[2] + b[2]]) < 0) nn = scl(nn, -1);
          const ids = [a, b, c_, d].map((p, k) => g.v(P(p), N(nn), [4, k < 2 ? 0.1 : 0, seed]));
          g.quad(...ids);
        };
        face(t0, t1, e1, e0);
        face(e0, e1, b1, b0);
      }
    };

    const ico = (() => {
      const t = (1 + Math.sqrt(5)) / 2;
      const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
      let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      const mids = new Map(), midOf = (a, b) => {
        const key = a < b ? a * 1000 + b : b * 1000 + a;
        if (!mids.has(key)) { mids.set(key, V.length); V.push(norm(add(V[a], V[b]))); }
        return mids.get(key);
      };
      F = F.flatMap(([a, b, c]) => { const ab = midOf(a, b), bc = midOf(b, c), ca = midOf(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
      return { V, F };
    })();
    const pebble = (c, size, seed) => {
      const sc = [size * (0.8 + 0.6 * rnd()), size * (0.45 + 0.3 * rnd()), size * (0.8 + 0.6 * rnd())], q = qaxis(up, rnd() * TAU);
      const ids = ico.V.map((v, i) => {
        const k = 0.82 + 0.36 * rnd();
        return g.v(add(c, qrot(q, [v[0] * sc[0] * k, v[1] * sc[1] * k, v[2] * sc[2] * k])), norm(qrot(q, [v[0] / sc[0], v[1] / sc[1], v[2] / sc[2]])), [5, v[1] * 0.5 + 0.5, seed]);
      });
      for (const [a, b, d] of ico.F) g.tri(ids[a], ids[b], ids[d]);
    };

    const leaf = (a, b, c, d, seed, along_) => {
      let n = norm(cross(sub(c, a), sub(d, b)));
      if (n[1] < 0) n = scl(n, -1);
      const ids = [a, b, c, d].map((p, k) => g.v(p, n, [6, k === 0 ? 0 : k === 2 ? 1 : along_, seed]));
      g.quad(...ids);
    };
    const frond = (base, dir, L, rise, seed) => {
      const side = [-dir[2], 0, dir[0]];
      const P = (u) => add(base, [dir[0] * L * 0.85 * u, L * (rise * u - rise * 0.7 * u * u), dir[2] * L * 0.85 * u]);
      tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(P), [0.0042, 0.0036, 0.003, 0.0023, 0.0016, 0.0008], 4, 6, seed);
      for (let k = 0; k < 13; k++) {
        const u = 0.12 + 0.86 * (k / 12), at = P(u), tg = norm(sub(P(u + 0.02), P(u - 0.02)));
        const l = L * 0.22 * (1 - u * 0.72) * (0.85 + 0.3 * rnd()) + 0.01;
        for (const s_ of [-1, 1]) {
          const d = norm(add(add(scl(side, s_), scl(tg, 0.55)), [0, -0.18 - 0.3 * rnd(), 0]));
          leaf(at, add(at, add(scl(d, l * 0.42), scl(tg, l * 0.14))), add(at, add(scl(d, l), [0, -l * 0.12, 0])), add(at, add(scl(d, l * 0.42), scl(tg, -l * 0.12))), seed, 0.5);
        }
      }
    };
    const tuft = (base, count, h, seed) => {
      for (let i = 0; i < count; i++) {
        const a = rnd() * TAU, dir = [Math.cos(a), 0, Math.sin(a)], side = [-dir[2], 0, dir[0]], H = h * (0.5 + 0.7 * rnd()), lean = 0.25 + 0.75 * rnd();
        const root = add(base, [(rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.04]), wd = 0.0028 + 0.0022 * rnd();
        const P = (u) => add(root, [dir[0] * H * lean * u * u, H * (u - 0.35 * lean * u * u), dir[2] * H * lean * u * u]);
        let prev = null;
        for (let k = 0; k <= 5; k++) {
          const u = k / 5, w = wd * (1 - u * 0.92), at = P(u), n = norm(cross(side, sub(P(u + 0.05), P(u - 0.05))));
          const row = [g.v(add(at, scl(side, -w)), n[1] < 0 ? scl(n, -1) : n, [7, u, seed]), g.v(add(at, scl(side, w)), n[1] < 0 ? scl(n, -1) : n, [7, u, seed])];
          if (prev) g.quad(prev[0], prev[1], row[1], row[0]);
          prev = row;
        }
      }
    };

    const pockets = [[bases[0], 0.29, [0.87, 0.5], 0.05], [bases[1], 0.24, [0.6, -0.8], 0.04], [bases[2], 0.33, [0.95, -0.31], 0.052],
      [bases[3], 0.3, [0.8, -0.6], 0.04], [bases[4], 0.24, [0.7, 0.71], 0.036]];
    const heave = ([[x, z], R, ax, H]) => {
      const y0 = gy(x, z), A = R * 1.22, B = R * 0.82, NA = 56, NR = 11;
      const ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
      const k_ = (th) => 1 + 0.17 * Math.sin(3 * th + ph[0]) + 0.11 * Math.sin(5 * th + ph[1]) + 0.07 * Math.sin(11 * th + ph[2]);
      const at = (i, j) => {
        const th = (i / NA) * TAU, s_ = j / NR, k = k_(th);
        const u = Math.cos(th) * A * s_ * k, v = Math.sin(th) * B * s_ * k;
        const px = x + ax[0] * u - ax[1] * v, pz = z + ax[1] * u + ax[0] * v;
        const dome = Math.pow(Math.max(1 - s_ * s_, 0), 1.3);
        const lump = (vn2(px * 21, pz * 21) - 0.4) * 0.03 + (vn2(px * 63, pz * 63) - 0.5) * 0.012;
        return [px, y0 + H * dome + lump * Math.sqrt(Math.max(1 - s_ * s_, 0)) - 0.009 * s_ * s_, pz];
      };
      let prev = null;
      for (let j = 0; j <= NR; j++) {
        const row = [];
        for (let i = 0; i <= NA; i++) {
          const p = at(i, j);
          const du = sub(at(i + 1, j || 0.5), at(i - 1, j || 0.5)), dv = sub(at(i, j + 1), at(i, Math.max(j - 1, 0)));
          let nn = norm(cross(dv, du));
          if (nn[1] < 0) nn = scl(nn, -1);
          if (j === 0) nn = up;
          row.push(g.v(p, nn, [3, j / NR, R]));
        }
        if (prev) for (let i = 0; i < NA; i++) g.quad(prev[i], prev[i + 1], row[i + 1], row[i]);
        prev = row;
      }
      const n = R > 0.28 ? 2 : 1, th0 = rnd() * TAU;
      for (let f = 0; f < n; f++) {
        const th = th0 + (f / n) * TAU + (rnd() - 0.5) * 0.7, k = k_(th) * (1.06 + 0.14 * rnd());
        const u = Math.cos(th) * A * k, v = Math.sin(th) * B * k;
        const px = x + ax[0] * u - ax[1] * v, pz = z + ax[1] * u + ax[0] * v;
        const dir = norm([px - x, 0, pz - z]), w = 0.17 + 0.17 * rnd(), d = 0.13 + 0.11 * rnd();
        const q = qmul(qaxis([dir[2], 0, -dir[0]], 0.1 + 0.38 * rnd() * rnd() + (f === 1 ? 0.2 : 0)), qmul(qaxis(dir, (rnd() - 0.5) * 0.18), qaxis(up, Math.atan2(dir[0], dir[2]) + (rnd() - 0.5) * 0.5)));
        const o = [[-w * 0.5, -d * 0.5 * (0.7 + 0.5 * rnd())], [w * 0.5 * (0.6 + 0.5 * rnd()), -d * 0.5], [w * 0.55, d * 0.5 * (0.2 + 0.8 * rnd())], [w * 0.1 * rnd(), d * 0.6], [-w * 0.45 * (0.8 + 0.4 * rnd()), d * 0.42]];
        stone([px, y0 + 0.006, pz], q, o, 0.04 + 0.022 * rnd(), 0.013, 0.025, rnd(), 1.5);
      }
      for (let i = 0; i < 26; i++) {
        const th = rnd() * TAU, s_ = 0.35 + 0.95 * rnd(), k = k_(th);
        const u = Math.cos(th) * A * s_ * k, v = Math.sin(th) * B * s_ * k;
        const px = x + ax[0] * u - ax[1] * v, pz = z + ax[1] * u + ax[0] * v;
        const dome = Math.pow(Math.max(1 - s_ * s_, 0), 1.3);
        pebble([px, y0 + H * dome + 0.002, pz], 0.006 + 0.022 * rnd() * rnd() * rnd() + 0.004 * rnd(), rnd());
      }
      for (let i = 0; i < 1; i++) {
        const a = Math.PI * (1.06 + 0.88 * (i + 0.5 * rnd()) / 1.4), dir = [Math.cos(a), 0, Math.sin(a)];
        const d = 0.07 + 0.13 * rnd();
        frond([x + dir[0] * d, y0 + 0.02, z + dir[2] * d * 0.7], dir, (0.2 + 0.2 * rnd()) * (R / 0.3), 0.95 + 0.7 * rnd(), rnd());
      }
      for (let i = 0; i < 2; i++) {
        const a = rnd() * TAU, d = 0.1 + 0.16 * rnd();
        tuft([x + Math.cos(a) * d * 1.2, y0 + 0.012, z + Math.sin(a) * d * 0.7], 11, 0.05 + 0.1 * rnd(), rnd());
      }
    };
    pockets.forEach(heave);

    const gaps = [0.45, -2.62, 2.95];
    const wander = (x) => (vn2(x * 0.85 + 3.1, 2.7) - 0.5) * 0.5 + (vn2(x * 2.6, 9.1) - 0.5) * 0.14;
    for (let x = -4.55; x <= 4.5; ) {
      const len_ = 0.2 + rnd() * rnd() * 0.56, cx = x + len_ * 0.5;
      const gap = gaps.some((g_) => Math.abs(cx - g_) < 0.26);
      const cz = -4.36 + wander(cx) + (rnd() - 0.5) * 0.07;
      if (!gap) {
        const wd = 0.17 + 0.17 * rnd(), H = 0.05 + rnd() * rnd() * 0.24 + (rnd() > 0.86 ? 0.07 : 0);
        const out_ = rnd() > 0.83;
        const pz = cz + (out_ ? 0.18 + 0.3 * rnd() : 0);
        const q = qmul(qaxis(norm([rnd() - 0.5, 0, rnd() - 0.5]), (rnd() - 0.5) * (out_ ? 1.0 : 0.3)), qaxis(up, (rnd() - 0.5) * (out_ ? 1.4 : 0.32)));
        const hl = len_ * 0.5, hw = wd * 0.5;
        const o = [[-hl * (0.9 + 0.1 * rnd()), -hw * (0.7 + 0.35 * rnd())], [hl * (0.2 - 0.4 * rnd()), -hw * (0.85 + 0.3 * rnd())], [hl * (0.86 + 0.14 * rnd()), -hw * (0.75 + 0.3 * rnd())],
          [hl, hw * (0.3 + 0.5 * rnd())], [hl * (0.3 + 0.4 * rnd()), hw], [-hl * (0.75 + 0.2 * rnd()), hw * (0.8 + 0.25 * rnd())], [-hl, hw * (0.2 - 0.6 * rnd())]];
        stone([cx, gy(cx, pz) - 0.018, pz], q, o, H, 0.022 + 0.022 * rnd(), 0.05, rnd(), 3.4);
        for (let i = 0; i < 5; i++) { const px = cx + (rnd() - 0.5) * len_, pz2 = pz + hw + 0.02 + rnd() * rnd() * 0.3; pebble([px, gy(px, pz2) + 0.004, pz2], 0.007 + 0.022 * rnd() * rnd(), rnd()); }
        if (rnd() < 0.55) tuft([cx + len_ * 0.5 + 0.015, gy(cx, cz), cz + (rnd() - 0.5) * wd], 13, 0.05 + 0.1 * rnd(), rnd());
      } else {
        for (let i = 0; i < 18; i++) { const px = cx + (rnd() - 0.5) * len_ * 1.2, pz2 = cz - 0.1 + rnd() * rnd() * 0.55; pebble([px, gy(px, pz2) + 0.002, pz2], 0.008 + 0.028 * rnd() * rnd(), rnd()); }
        for (let i = 0; i < 2 + Math.floor(rnd() * 2); i++) {
          const x0 = cx + (rnd() - 0.5) * len_, x1 = x0 + (rnd() - 0.5) * 0.45, reachZ = 0.25 + rnd() * 0.4;
          const pts = [0, 0.25, 0.5, 0.75, 1].map((u) => { const px = lerp(x0, x1, u) + Math.sin(u * 7 + i * 2) * 0.035, pz2 = cz - 0.14 + u * reachZ; return [px, gy(px, pz2) + 0.026 * (1 - u) * (1 - u) + 0.004 + 0.012 * Math.sin(u * Math.PI), pz2]; });
          tube(pts, [0.022, 0.018, 0.013, 0.008, 0.003], 7, 1, rnd());
        }
      }
      x += len_ * (0.94 + 0.1 * rnd()) + 0.01;
    }

    const footOf = ([x, z, r]) => {
      const y0 = gy(x, z);
      const rows = [[-0.02, 1.6], [0.035, 1.42], [0.07, 1.2], [0.11, 1.08], [0.18, 0.99]];
      const lump = Array.from({ length: 29 }, () => 0.86 + 0.3 * rnd());
      lump[28] = lump[0];
      let prev = null;
      rows.forEach(([y, k], j) => {
        const ring = lump.map((l, i) => {
          const th = (i / 28) * TAU, c = Math.cos(th), sn = Math.sin(th), rr = r * k * lerp(l, 1, j / (rows.length - 1));
          return g.v([x + c * rr, y0 + y, z + sn * rr], norm([c, j < 2 ? 1.0 : 0.4, sn]), [0, j / 4, i / 28]);
        });
        if (prev) for (let i = 0; i < 28; i++) g.quad(prev[i], prev[i + 1], ring[i + 1], ring[i]);
        prev = ring;
      });
      const n = 10 + Math.floor(rnd() * 5);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + (rnd() - 0.5) * 0.7, L = 0.06 + rnd() * rnd() * 0.34, bend = (rnd() - 0.5) * 1.1, th = (0.009 + rnd() * 0.013) * clamp(r / 0.07, 0.6, 1.3);
        const pts = [], radii = [];
        for (let k = 0; k <= 7; k++) {
          const u = k / 7, aa = a + bend * u * u, d = r * 0.95 + L * u;
          pts.push([x + Math.cos(aa) * d, y0 + lerp(0.075 + th * 2, 0.004, Math.pow(u, 0.5)) + 0.012 * Math.sin(u * 9 + i), z + Math.sin(aa) * d]);
          radii.push(th * (1 - 0.82 * u));
        }
        tube(pts, radii, 7, 1, i / n);
      }
      for (let i = 0; i < 9; i++) {
        const a = rnd() * TAU, d = r + 0.04 + rnd() * rnd() * 0.5, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
        const yaw = rnd() * TAU, len_ = 0.13 + rnd() * 0.2, wd = 0.024 + rnd() * 0.026, curl = 0.01 + rnd() * rnd() * 0.06, seed = rnd();
        const ax = [Math.cos(yaw), 0, Math.sin(yaw)], sd = [-ax[2], 0, ax[0]];
        let prevRow = null;
        for (let k = 0; k <= 8; k++) {
          const u = k / 8, w_ = wd * Math.pow(Math.max(Math.sin(Math.PI * (0.12 + 0.88 * u)), 0), 0.8) * (1 - 0.35 * u);
          const lift = 0.01 + 0.03 * Math.max(1 - (d - r) / 0.2, 0) + curl * u * u * u + 0.004 * Math.sin(u * 11 + seed * 9);
          const row = [-1, 0, 1].map((v) => {
            const q = add([cx, y0 + lift + Math.abs(v) * w_ * 0.45, cz], add(scl(ax, (u - 0.5) * len_), scl(sd, v * w_)));
            return g.v(q, norm(add([0, 1, 0], scl(sd, -v * 0.8))), [2, u, seed + (v + 1) * 0.001]);
          });
          if (prevRow) { g.quad(prevRow[0], prevRow[1], row[1], row[0]); g.quad(prevRow[1], prevRow[2], row[2], row[1]); }
          prevRow = row;
        }
      }
    };
    bases.forEach(footOf);
    for (const f of feet) { heave([f, f[3], f[4], f[5]]); footOf(f); }
    return g.pack();
  }

  function fernMask(x, z) {
    if (BOULDERS.some(([, , bx, bz, s_]) => { const d = Math.hypot(x - bx, z - bz); return d > s_ * 0.9 && d < s_ + 0.75; }) && !(Math.abs(x) < 4.5 && z > -4.3)) return 1;
    if (z > -5.0 || z < -20 || Math.abs(x) > 14) return 0;
    const cx = Math.floor(x / 1.8), cz = Math.floor(z / 1.8), rnd = FX.rng(((cx + 57) * 7919 + (cz + 91) * 104729) >>> 0);
    const wedge = Math.abs(Math.atan2(x, 4.3 - z) - Math.atan2(MOON[0], -MOON[2])) < 0.3;
    if (rnd() > (wedge ? 0.12 : 0.34)) return 0;
    const px = (cx + 0.2 + 0.6 * rnd()) * 1.8, pz = (cz + 0.2 + 0.6 * rnd()) * 1.8;
    return Math.hypot(x - px, z - pz) < 0.3 + 0.35 * rnd() ? 0.9 : 0;
  }
  function rockPlan() {
    const rnd = FX.rng(8123), list = [];
    for (const [kind, variant, x, z, scale, sy, yaw, tilt] of BOULDERS) {
      list.push({ kind, variant, pos: [x, z], scale, yaw, tilt, sink: 0.27, squash: [1.02 + 0.12 * rnd(), sy, 0.92 + 0.14 * rnd()] });
      const n = scale > 0.4 ? 14 : scale > 0.25 ? 7 : 3, a0 = 0.7 + rnd() * 1.7;
      for (let i = 0; i < n; i++) {
        const a = a0 + (rnd() - 0.5) * (i % 3 === 0 ? 3.4 : 1.2), d = scale * (0.88 + rnd() * rnd() * 0.9);
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.85;
        list.push(i % 4 === 0 ? { kind: 'stone', pos: [px, pz], scale: 0.045 + rnd() * 0.09, sink: 0.34 } : { kind: 'scree', pos: [px, pz], scale: 0.05 + rnd() * rnd() * 0.18 });
      }
    }
    return list;
  }

  function buildGrove() {
    const rnd = FX.rng(20260911);
    const culms = [], sprays = [], fallen = [];
    const inTerrace = (x, z) => Math.max(Math.abs(x) - 4.75, z - 6.0, -z - 4.55) < 0;
    const cell = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
    const patch = (x, z) => {
      const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      return lerp(lerp(cell(i, j), cell(i + 1, j), su), lerp(cell(i, j + 1), cell(i + 1, j + 1), su), sv);
    };
    const addCulm = (x, z, r, H, L, lean, age, lod, bend) => {
      const a = rnd() * TAU, m = bend ?? (0.3 + rnd() * rnd() * 1.5) * sstep(3.5, 7.5, H);
      culms.push({ x, z, r, H, L, lean, age, seed: rnd() * 100, lod, bend: [Math.cos(a) * m, Math.sin(a) * m] });
    };
    const addSpray = (c, u, az, pitch, scale, cut = 0) => {
      const arch = Math.pow(u / c.H, 4), drop = Math.hypot(c.bend[0], c.bend[1]) * 0.32 * arch * (u / c.H);
      const bx = c.x + c.lean[0] * u + c.bend[0] * arch + Math.cos(az) * c.r * (1 - 0.6 * (u / c.H)), bz = c.z + c.lean[1] * u + c.bend[1] * arch - Math.sin(az) * c.r * (1 - 0.6 * (u / c.H));
      const qy = qaxis([0, 1, 0], az), qp = qaxis([0, 0, 1], pitch), qr = qaxis([1, 0, 0], (rnd() - 0.5) * 0.7);
      const q = qmul(qy, qmul(qp, qr));
      const wk = c.cut ? sstep(0.66, 1, u / c.H) : 0, fall = c.cut ? norm([CUTS[c.cut - 1].fall[0], 0, CUTS[c.cut - 1].fall[1]]) : [0, 0, 0];
      sprays.push({ p: [bx + fall[0] * wk * wk * 0.55, u - drop - wk * wk * wk * 0.15, bz + fall[2] * wk * wk * 0.55], q, s: scale, seed: rnd(), cut, u, c, lod: c.lod });
    };
    const mh = Math.hypot(MOON[0], MOON[2]), mx = MOON[0] / mh, mz = MOON[2] / mh;
    const underMoon = (x, z, pad = 0, near = -4.3) => {
      if (z > near) return false;
      const off = -x * mz + z * mx, d = x * mx + z * mz;
      return off > 0.73 - pad - 0.024 * Math.max(d, 0) && off < 1.37 + pad + 0.024 * Math.max(d, 0) && d < 44;
    };
    const wedge = (x, z) => {
      const dx = x, dz = z - 4.3, r = Math.hypot(dx, dz), d = Math.abs(Math.atan2(dx, -dz) - MOON_AZ);
      return r > 14.5 && d < 0.3 - 0.9 / r ? d : -1;
    };
    const stem = (x, z, lean, kind, lod) => {
      if (inTerrace(x, z) || underMoon(x, z)) return;
      const open_ = wedge(x, z);
      if (open_ >= 0 && (open_ < 0.09 || (kind !== 1 && rnd() < 0.86) || (kind === 1 && rnd() < 0.5))) return;
      const young = kind === 1 || rnd() < 0.12, lot = rnd();
      const r = kind === 0 ? 0.062 + rnd() * 0.05 : kind === 1 ? 0.012 + rnd() * 0.013 : lod === 2 ? 0.022 + rnd() * rnd() * 0.09 : 0.016 + rnd() * rnd() * 0.074;
      const H = kind === 0 ? 9.5 + rnd() * 4 : kind === 1 ? 2.6 + rnd() * 3.4 : lod === 2 ? 6 + rnd() * 7 : 5.2 + rnd() * 6;
      const age = lot < 0.08 ? 1.2 + rnd() * 0.3 : lot < 0.24 ? 0.9 + rnd() * 0.1 : young ? 0.03 + rnd() * 0.22 : 0.25 + rnd() * 0.6;
      addCulm(x, z, r, H, 0.24 + rnd() * 0.2 + (kind === 0 ? 0.08 : 0), lean, age, lod, kind === 1 ? 0.2 + rnd() * 0.9 : undefined);
    };
    const clump = (cx, cz) => {
      const d = Math.hypot(cx, cz);
      const lod = d < 11.5 ? 0 : d < 22 ? 1 : 2;
      const pickK = rnd();
      const kind = pickK < 0.17 ? 0 : pickK < 0.37 ? 1 : 2;
      const count = kind === 0 ? 1 : kind === 1 ? 2 + Math.floor(rnd() * 4) : lod === 2 ? 1 + Math.floor(rnd() * 3) : 2 + Math.floor(rnd() * rnd() * 7);
      const spread = 0.12 + rnd() * 0.45, tiltA = (rnd() - 0.5) * 0.11, tiltB = (rnd() - 0.5) * 0.07;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + rnd() * 1.4, rr = i === 0 ? 0 : spread * (0.3 + rnd() * 0.9);
        const fan = i ? 0.03 + 0.11 * rnd() * rnd() + (kind === 1 ? 0.03 : 0) : 0.025 * rnd();
        stem(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, [Math.cos(a) * fan + tiltA, Math.sin(a) * fan + tiltB], kind, lod);
      }
    };
    const centres = [];
    for (let tries = 0; tries < 9000 && centres.length < 300; tries++) {
      const x = (rnd() - 0.5) * 62, z = -34 + rnd() * 50;
      if (inTerrace(x, z) || inTerrace(x * 0.93, z * 0.93)) continue;
      if (z > -4.6 && z < 8 && Math.abs(x) < 0.72 * (6.4 - z) + 0.6) continue;
      const dense = patch(x * 0.19 + 7, z * 0.19 + 3);
      if (z >= 7 && rnd() > 0.35) continue;
      if (z < -7.5 && dense < 0.36) continue;
      const gap = lerp(3.4, 1.05, sstep(0.3, 0.72, dense)) * (z > -12 ? 1.0 : 1.12);
      if (centres.some(([px, pz]) => (px - x) * (px - x) + (pz - z) * (pz - z) < gap * gap)) continue;
      centres.push([x, z]);
      clump(x, z);
    }
    for (let i = 0; i < 14; i++) {
      const x = (rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 9), z = -5.2 - rnd() * 10, side = x > 0 ? -1 : 1;
      if (underMoon(x, z) || wedge(x, z) >= 0) continue;
      addCulm(x, z, 0.022 + rnd() * 0.024, 4 + rnd() * 4, 0.32 + rnd() * 0.1, [side * (0.12 + rnd() * 0.3), (rnd() - 0.5) * 0.14], 0.82 + rnd() * 0.18, 0, 0.05);
    }
    const groves = (n, x0, xw, z0, zd, each, spread, rBase, rRand, H0, Hr, lean) => {
      for (let g = 0; g < n; g++) {
        const cx = x0 + (g + rnd()) / n * xw, cz = z0 - rnd() * zd, tilt = (rnd() - 0.5) * lean, m = Math.floor(each * (0.35 + 1.3 * rnd()));
        for (let i = 0; i < m; i++) {
          const x = cx + (rnd() - 0.5) * spread * (0.4 + rnd()), z = cz + (rnd() - 0.5) * spread;
          if (underMoon(x, z, 0.12) || wedge(x, z) >= 0) continue;
          addCulm(x, z, rBase + rnd() * rnd() * rRand, H0 + rnd() * Hr, 0.4, [tilt + (x - cx) * 0.05 + (rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.08], rnd(), 2);
        }
      }
    };
    groves(46, -46, 92, -30, 22, 10, 2.6, 0.03, 0.11, 7, 7, 0.22);
    groves(34, -65, 130, -50, 26, 11, 4.2, 0.08, 0.15, 8, 8, 0.16);
    for (const [x, z, r, H, age, lx, lz] of [[-3.55, 1.35, 0.058, 8.4, 0.45, -0.035, 0.01], [-4.45, 0.25, 0.026, 7.6, 0.1, 0.05, 0.0], [-4.18, 0.05, 0.072, 10.4, 0.7, -0.02, -0.01],
      [3.85, 0.7, 0.064, 9.1, 0.75, 0.03, 0.0], [4.55, 2.1, 0.03, 7.0, 0.2, -0.045, 0.01], [-5.35, -2.3, 0.082, 9.6, 0.6, 0.0, 0.0], [5.15, -2.9, 0.036, 8.1, 0.15, 0.055, 0.0],
      [5.55, -2.6, 0.074, 10.6, 0.55, 0.01, -0.01], [-3.7, -5.0, 0.076, 9.4, 0.35, -0.04, 0.0], [-3.45, -5.2, 0.022, 4.2, 0.08, 0.075, 0.02], [4.3, -5.35, 0.05, 8.8, 0.8, 0.045, -0.01], [-1.3, -6.5, 0.046, 9.9, 0.55, -0.062, 0.0]]) {
      addCulm(x, z, r, H, 0.3 + rnd() * 0.12, [lx + (rnd() - 0.5) * 0.008, lz + (rnd() - 0.5) * 0.008], age, 0);
    }
    for (const [x, z, r, H, age, lx, az, hs] of [[-2.34, 1.62, 0.07, 9.0, 0.86, -0.02, 0.15, [1.92, 2.2, 2.45, 2.75]], [-2.62, 1.1, 0.027, 6.2, 0.2, 0.06, -0.35, [1.65, 2.05]],
      [2.72, 0.95, 0.082, 10.0, 0.5, 0.018, Math.PI - 0.25, [2.05, 2.35, 2.65, 2.95]]]) {
      addCulm(x, z, r, H, 0.34, [lx, 0.0], age, 0, 0.1);
      const c = culms[culms.length - 1];
      c.nearK = 1;
      hs.forEach((u, k) => { addSpray(c, u, az + (rnd() - 0.5) * 1.1, -0.35 + rnd() * 0.45, 0.62 + rnd() * 0.4); if (k % 2 === 0) addSpray(c, u + 0.12, az + Math.PI * (0.6 + rnd() * 0.8), rnd() * 0.3, 0.5 + rnd() * 0.3); });
    }
    for (let i = 0; i < 52; i++) {
      const back = i < 34;
      const x = back ? (rnd() - 0.5) * 16 : (rnd() < 0.5 ? -1 : 1) * (5.0 + rnd() * 3.5);
      const z = back ? -5.0 - rnd() * rnd() * 7 : -4 + rnd() * 7.5;
      const yaw = (back ? (rnd() < 0.5 ? 0.7 : -0.7) : Math.PI / 2 + (rnd() < 0.5 ? 0.65 : -0.65)) + (rnd() - 0.5) * 0.9 + (rnd() < 0.5 ? 0 : Math.PI);
      const len = 0.7 + rnd() * rnd() * 2.6, r = 0.028 + rnd() * rnd() * 0.038;
      const lift = rnd() < 0.08 ? 0.12 + rnd() * 0.22 : rnd() * rnd() * 0.07, age = 0.78 + rnd() * 0.22, seed = rnd() * 100;
      const clear_ = [0, 0.25, 0.5, 0.75, 1].every((u) => {
        const px = x + Math.cos(yaw) * len * u, pz = z + Math.sin(yaw) * len * u;
        return !inTerrace(px, pz) && wedge(px, pz) < 0 && !BOULDERS.some(([, , bx, bz, s_]) => Math.hypot(px - bx, pz - bz) < s_ * 1.15 + 0.12);
      });
      if (clear_) fallen.push({ x, z, r, len, yaw, lift, age, seed });
    }
    for (const c of culms) {
      const n = Math.round((c.lod === 0 ? 46 : c.lod === 1 ? 26 : 13) * (0.55 + rnd() * 0.75) * Math.min(1, c.H / 7));
      const start = Math.max(Math.min(c.H * 0.7, c.lod === 0 ? 1.4 + rnd() * 3.2 : c.H * (0.24 + rnd() * 0.34)), c.nearK ? 3.0 : 0);
      for (let i = 0; i < n; i++) {
        const u = lerp(start, c.H, Math.pow((i + rnd() * 0.8) / n, c.lod === 0 ? 0.8 : 0.62));
        if (u > c.H - 0.05) continue;
        const scale = (c.lod === 0 ? 0.92 : c.lod === 1 ? 1.12 : 1.3) * (0.82 + rnd() * 0.36) * (1 - 0.3 * sstep(c.H - 1.5, c.H, u)) * (c.r < 0.03 ? 0.82 : 1);
        addSpray(c, u, rnd() * TAU, -0.3 + rnd() * 0.7, scale);
      }
    }
    for (const c of culms) {
      if (c.lod !== 0 || c.nearK || rnd() > 0.4) continue;
      const u = 0.6 + rnd() * 1.6;
      addSpray(c, u, rnd() * TAU, 0.1 + rnd() * 0.5, 0.62 + rnd() * 0.35);
      if (rnd() < 0.6) addSpray(c, u + 0.3 + rnd() * 0.3, rnd() * TAU, rnd() * 0.5, 0.58 + rnd() * 0.35);
    }
    const cutCulms = CUTS.map((k, i) => ({ x: k.x, z: k.z, r: k.r, H: k.H, L: 0.36, lean: k.lean, age: k.age, seed: 7.3 + i * 13.1, lod: 0, cut: i + 1, bend: [0, 0] }));
    const cutSprays = [];
    for (const c of cutCulms) {
      const k = CUTS[c.cut - 1];
      for (let i = 0; i < 46; i++) {
        const u = lerp(k.hc + 0.25, c.H, (i + rnd() * 0.6) / 46);
        const before = sprays.length;
        addSpray(c, Math.min(u, c.H - 0.05), rnd() * TAU, -0.2 + rnd() * 0.6, 0.68 + rnd() * 0.42, c.cut);
        const twig = sprays.splice(before, 1)[0];
        twig.swing = c.cut === 2 && i === 45;
        const aside = c.cut === 3 ? { 0: -60, 3: 90, 33: 60 }[i] : c.cut === 2 && i === 5 ? -40 : 0;
        if (aside) twig.q = qmul(qaxis([0, 1, 0], (aside * Math.PI) / 180), twig.q);
        cutSprays.push(twig);
      }
      const before = sprays.length;
      addSpray(c, 0.55 + rnd() * 0.4, rnd() * TAU, 0.3, 0.45, c.cut);
      cutSprays.push(sprays.splice(before, 1)[0]);
    }
    MATES.forEach(([x, z, r, H, lean, age], i) => {
      addCulm(x, z, r, H, 0.3 + 0.02 * i, lean, age, 0, 0.3 + 0.2 * i);
      const c = culms[culms.length - 1];
      for (let k = 0; k < (age > 1 ? 3 : 16); k++) addSpray(c, lerp(1.7, H - 0.1, (k + rnd() * 0.7) / 16), rnd() * TAU, -0.2 + rnd() * 0.6, 0.6 + rnd() * 0.4);
    });
    for (const [x, z, r] of [...CUTS.map((k) => [k.x, k.z, k.r]), ...MATES]) {
      const n = 9 + Math.floor(rnd() * 5);
      for (let k = 0; k < n; k++) {
        const az = rnd() * TAU, d = r + 0.02 + rnd() * rnd() * 0.3;
        addSpray({ x: x + Math.cos(az) * d, z: z - Math.sin(az) * d, r: 0.004, H: 6, lean: [0, 0], bend: [0, 0], lod: 0 },
          0.01 + rnd() * 0.05, az + (rnd() - 0.5) * 1.2, 0.35 + rnd() * 0.95, 0.24 + rnd() * rnd() * 0.42);
      }
    }
    for (const c of cutCulms) {
      for (let i = 0; i < 9; i++) {
        const before = sprays.length;
        const crown = i < 3;
        addSpray(c, c.H - 0.04 - (crown ? 0.04 * i : rnd() * 0.5), rnd() * TAU, crown ? 1.05 + 0.18 * i : 0.2 + rnd() * 0.8, (crown ? 0.42 : 0.5) + rnd() * 0.36, c.cut);
        cutSprays.push(sprays.splice(before, 1)[0]);
      }
    }
    const first = culms.length;
    for (let g = 0; g < 34; g++) {
      const cx = (rnd() - 0.5) * 56, cz = 9 + rnd() * 20;
      for (let k = 2 + Math.floor(rnd() * 3); k > 0; k--)
        addCulm(cx + (rnd() - 0.5) * 1.4, cz + (rnd() - 0.5) * 1.4, 0.02 + rnd() * rnd() * 0.07, 6 + rnd() * 6, 0.24 + rnd() * 0.2, [(rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.1], 0.25 + rnd() * 0.6, 1);
    }
    for (const c of culms.slice(first)) for (let i = 0, n = 9 + Math.floor(rnd() * 7); i < n; i++)
      addSpray(c, lerp(c.H * 0.35, c.H - 0.1, (i + rnd()) / n), rnd() * TAU, -0.3 + rnd() * 0.7, 1.12 * (0.82 + rnd() * 0.36));
    for (const c of culms.slice(first)) c.back = true;
    const clear = (s_) => {
      const [bx, u, bz] = s_.p, d = bx * mx + bz * mz + 4.5;
      return !(underMoon(bx, bz, 0.3 * s_.s, -1.5) && Math.abs(u - (1.0 + d * (MOON[1] / mh))) < 0.35 * s_.s + 0.028 * d);
    };
    return { culms, sprays: sprays.filter(clear), cutCulms, cutSprays: cutSprays.filter(clear), fallen };
  }

  const VCOMMON = `
#include <common>
#include <noise>
#include <camera>
uniform float uTime;
uniform vec3 uMoonDir;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
uniform float uGust;
vec3 sway(float u, float seed){
  float w = TAU / ${T.toFixed(1)};
  float k = sq(u / 5.0) * (0.035 + 0.06 * uGust);
  return vec3(sin(uTime * w * 3.0 + seed) + 0.4 * sin(uTime * w * 7.0 + seed * 2.3) + uGust * sin(uTime * w * 19.0 + seed), 0.0,
              cos(uTime * w * 2.0 + seed * 1.7) + 0.3 * sin(uTime * w * 9.0 + seed)) * k;
}
uniform vec4 uCutPivot[4];
uniform vec4 uCutQuat[4];
uniform vec3 uCutPos[4];
uniform vec4 uCutState[4];
uniform vec4 uSwayW;
uniform vec4 uCutFlex[4];
uniform vec4 uCutSettle;
uniform vec4 uCutLag[4];
float calmAt(vec3 p){ return mix(1.0, 0.22, smoothstep(8.0, 20.0, length(p.xz - uCamPos.xz))); }
`;
  const COMMON = `
#include <worldlight>
` + VCOMMON + `
vec3 fillLight(vec3 albedo, vec3 n){
  return albedo * mix(vec3(0.022, 0.031, 0.03), vec3(0.04, 0.072, 0.11), n.y * 0.5 + 0.5);
}
`;

  const CULM_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aData;
layout(location = 2) in vec4 aBase;
layout(location = 3) in vec4 aShape;
layout(location = 4) in vec4 aMisc;
layout(location = 5) in vec2 aBend;
const vec2 WHIP[3] = vec2[3](${CUTS.map((k) => { const l = Math.hypot(k.fall[0], k.fall[1]); return `vec2(${(k.fall[0] / l).toFixed(4)}, ${(k.fall[1] / l).toFixed(4)})`; }).join(', ')});
out vec3 vWorld, vN, vRest, vAxis;
out vec4 vCoord;
flat out vec4 vMisc;
flat out float vL;
out float vNode;
float grow(float i){ return i - 3.0 * (1.0 - exp(-i / 4.0)); }
float node(float i){ float N = aShape.x / aShape.y; return (grow(i) * N / grow(N) + (hashI3(ivec3(int(i), int(aMisc.x * 13.0), 7)).x - 0.5) * 0.22 * step(0.5, i)) * aShape.y; }
void main(){
  float i = aData.x, f = aData.y;
  float u = mix(node(i), node(i + 1.0), f);
  float over = step(aShape.x, u);
  u = min(u, aShape.x);
  int cut = int(aMisc.z + 0.5), part = int(aMisc.w + 0.5);
  if (part == 4){
    float L = aShape.x, seed = aMisc.x;
    float nEnd = max(1.0, floor(L / aShape.y + 0.5)), k = L / node(nEnd);
    float raw = mix(node(i), node(i + 1.0), f) * k, l = min(raw, L), x = l / L;
    bool beyond = raw > L + 0.0005, first = i < 0.5 && f < 0.001;
    vec3 d = normalize(vec3(cos(aShape.z), aShape.w / L, sin(aShape.z)));
    vec3 s1 = normalize(cross(d, vec3(0.0, 1.0, 0.0))), s2 = cross(s1, d);
    float th = aData.z * TAU, fib = hashI3(ivec3(int(fract(aData.z) * 8.0 + 0.5) % 8, int(seed * 91.0), 5)).x;
    float ends = (1.0 - smoothstep(0.0, 0.12, l)) - (1.0 - smoothstep(0.0, 0.12, L - l));
    float lj = l - (fib * fib) * 0.17 * ends;
    float bow = (fract(seed * 3.71) - 0.5) * 0.17 * L, sag = -0.03 * L * fract(seed * 5.13);
    vec3 dirv = s1 * aPos.x + s2 * aPos.z;
    float nodeAz = hashI3(ivec3(int(i), int(seed * 57.0), 9)).x;
    float stub = f < 0.001 && nodeAz < 0.55 ? smoothstep(0.8, 0.99, cos(th - nodeAz * 22.0)) : 0.0;
    float r = aBase.w * mix(1.1, 0.62, x) * mix(aPos.y, 1.0, step(L, raw)) * (1.0 + 1.5 * stub);
    if (beyond || first) r *= 0.06;
    vec3 p = aBase.xyz + d * lj + s1 * bow * sin(PI * x) + vec3(0.0, sag * sin(PI * x) + stub * aBase.w * 0.9, 0.0) + dirv * r;
    vWorld = p; vRest = p; vN = normalize(dirv + d * (first ? -2.5 : beyond ? 2.5 : 0.0));
    vCoord = vec4(th, 0.6 + l, f, r); vMisc = aMisc; vL = (node(i + 1.0) - node(i)) * k; vNode = i + f; vAxis = d;
    gl_Position = uViewProj * vec4(p, 1.0);
    return;
  }
  float front = 1e3;
  if (part == 3){ front = uCutState[cut].z; u = min(u, front); }
  float x = u / aShape.x;
  float taper = (1.0 - 0.45 * pow(x, 1.6)) * mix(1.0, 0.17, smoothstep(0.56, 1.0, x));
  if (cut > 0) taper *= 1.0 - 0.45 * smoothstep(aShape.x - 1.0, aShape.x - 0.1, u);
  float r = aBase.w * taper * mix(aPos.y, 1.0, over);
  r *= smoothstep(0.5, 1.3, length(aBase.xz + aShape.zw * clamp(abs(uCamPos.y), 0.0, aShape.x) - uCamPos.xz));
  if (u >= aShape.x) r *= 0.3;
  if (part == 3){
    float tip = saturate((front - u) / 0.75);
    r *= (0.42 + 0.58 * pow(tip, 0.6) + 0.22 * sin(tip * PI) * fract((front - u) * 7.0) * step(tip, 0.99)) * (0.25 + 0.75 * sqrt(saturate((front - u) / 0.09)));
  }
  vec3 dirv = vec3(aPos.x, 0.0, aPos.z);
  float arch = x * x * x * x;
  vec3 p = vec3(aBase.x + aShape.z * u + aBend.x * arch, aBase.y + u - length(aBend) * 0.32 * arch * x, aBase.z + aShape.w * u + aBend.y * arch) + dirv * r;
  if (cut > 0){
    float wk = smoothstep(0.66, 1.0, x);
    vec2 fall = WHIP[cut - 1];
    p += vec3(fall.x * wk * wk * 0.55, -wk * wk * wk * 0.15, fall.y * wk * wk * 0.55);
  }
  vec3 rest = p;
  vec3 n = normalize(dirv + vec3(0.0, (1.0 - aPos.y) * 2.0, 0.0));
  vAxis = vec3(0.0, 1.0, 0.0);
  if (part == 2){
    vec4 q = uCutQuat[cut];
    float hk = clamp((u - uCutPivot[cut].w) / uCutFlex[cut].w, 0.0, 1.0);
    p = uCutPos[cut] + qrot(q, rest - uCutPivot[cut].xyz) + sway(u, aMisc.x) * uSwayW[cut - 1] + uCutFlex[cut].xyz * hk * hk;
    n = qrot(q, n);
    vAxis = qrot(q, vAxis);
    float cy = p.y - n.y * r, down_ = uCutSettle[cut - 1], floor_ = r + 0.006;
    cy = mix(cy, max(cy, floor_), down_ * smoothstep(0.5, 0.6, x));
    p.y = mix(cy, floor_, down_ * smoothstep(0.6, 0.9, x)) + n.y * r;
  } else p += sway(u, aMisc.x) * calmAt(p);
  vWorld = p; vN = n; vRest = rest;
  vCoord = vec4(aData.z * TAU, u, f, r);
  vMisc = aMisc;
  vL = node(i + 1.0) - node(i);
  vNode = i + f;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

  const ROOT_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aData;
layout(location = 3) in vec4 aUnused;
out vec3 vWorld, vN, vData;
void main(){
  vWorld = aPos; vN = aNor; vData = aData;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;
  const BED_DEPTH_FS = `
in vec3 vWorld, vN, vData;
void main(){}`;
  const ROOT_FS = COMMON + `
in vec3 vWorld, vN, vData;
out vec4 o;
void main(){
  int part = int(vData.x + 0.5);
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float u = vData.y, seed = vData.z;
  vec3 dpdx = dFdx(vWorld), dpdy = dFdy(vWorld);
  Surface s = Surface(vec3(0.0), n, 0.5, 0.7, 1.0, 0.0);
  float through = 0.0;
  if (part == 2){
    s.albedo = mix(vec3(0.2, 0.135, 0.062), vec3(0.085, 0.055, 0.028), smoothstep(0.3, 0.75, vnoise(vec3(vWorld.xz * 23.0, floor(seed * 37.0)))));
    s.albedo *= 0.8 + 0.35 * sin(seed * 6000.0 + vnoise(vec3(vWorld.xz * 60.0, 1.0)) * 9.0);
    s.albedo = mix(s.albedo, vec3(0.03, 0.018, 0.01), smoothstep(0.66, 0.82, vnoise(vec3(vWorld.xz * 140.0, 3.0))));
    s.rough = 0.85;
  } else if (part == 3){
    s = fxTriplanar(MAT_BAMBOOLITTER, vWorld + vec3(seed * 9.0, 0.0, seed * 5.0), n, 0.62, dpdx, dpdy);
    float soil = smoothstep(0.56, 0.3, s.height);
    s.albedo = mix(s.albedo * 1.1, vec3(0.038, 0.027, 0.017) * (0.5 + 1.4 * vnoise(vWorld * 95.0)), soil * 0.8);
    Surface m = fxTriplanar(MAT_MOSS, vWorld, n, 0.45, dpdx, dpdy);
    float mk = smoothstep(-0.02, 0.22, gfbm(vec3(vWorld.xz * 8.0, 3.0), 4) + 0.3 * (u - 0.62));
    s = fxBlend(s, m, mk * 0.95);
    s.albedo *= 1.0 - 0.35 * smoothstep(0.75, 1.0, u);
    s.ao *= 0.75 + 0.25 * smoothstep(0.0, 0.3, u);
  } else if (part == 4){
    vec3 q = vWorld + vec3(seed * 7.31, seed * 2.1, seed * 3.17);
    s = fxTriplanar(MAT_BLADESTONE, q, n, 0.62, dpdx, dpdy);
    s.albedo *= (0.55 + 0.35 * fract(seed * 13.7)) * mix(vec3(0.92, 1.0, 1.1), vec3(1.04, 1.0, 0.94), step(0.6, fract(seed * 7.3)));
    s.albedo *= 1.0 + 0.45 * smoothstep(0.02, 0.1, u) * (1.0 - smoothstep(0.1, 0.2, u));
    Surface m = fxTriplanar(MAT_MOSS, vWorld, n, 0.4, dpdx, dpdy);
    float mk = smoothstep(-0.04, 0.16, gfbm(vec3(vWorld.xz * 6.5 + seed * 11.0, 8.0), 4) + 0.12 * gnoise(vec3(vWorld.xz * 31.0, 2.0))
      + 0.1 + 0.34 * (n.y - 0.75) - 0.1 * u);
    s = fxBlend(s, m, mk);
    float foot = 1.0 - smoothstep(0.004, 0.045, vWorld.y + 0.012 * gnoise(vWorld * 40.0));
    s.albedo *= 1.0 - 0.5 * foot;
    s.rough = max(s.rough, 0.88);
    s.albedo *= 0.8;
    s.ao *= 1.0 - 0.35 * foot;
  } else if (part == 5){
    s = fxTriplanar(MAT_ROCK, vWorld * 1.7 + seed * 13.0, n, 0.3, dpdx * 1.7, dpdy * 1.7);
    s.albedo *= (0.22 + 0.4 * fract(seed * 7.0)) * vec3(0.95, 1.0, 1.08);
    s.rough = 0.9;
    s.ao *= 0.45 + 0.55 * u;
  } else if (part == 6 || part == 7){
    vec3 base = part == 6 ? mix(vec3(0.025, 0.075, 0.018), vec3(0.085, 0.14, 0.028), fract(seed * 5.0)) : mix(vec3(0.045, 0.085, 0.022), vec3(0.17, 0.15, 0.05), smoothstep(0.55, 1.0, u + fract(seed * 3.0) - 0.45));
    s.albedo = base * (0.75 + 0.5 * vnoise(vWorld * 120.0)) * (part == 7 ? 0.45 + 0.75 * u : 1.0);
    s.rough = 0.55; through = 1.0;
    s.ao = part == 7 ? 0.45 + 0.55 * u : 0.55 + 0.45 * smoothstep(0.0, 0.09, vWorld.y);
  } else {
    float grain = vnoise(vWorld * vec3(90.0, 40.0, 90.0)), patch_ = vnoise(vWorld * 17.0 + 5.0);
    s.albedo = mix(vec3(0.075, 0.052, 0.026), vec3(0.17, 0.125, 0.055), grain * 0.7 + 0.3 * patch_);
    if (part == 0){
      s.albedo = mix(s.albedo, vec3(0.062, 0.08, 0.055), smoothstep(0.06, 0.16, vWorld.y) * 0.85);
      s.albedo *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.006, abs(vWorld.y - 0.085)));
      s.albedo *= 1.0 + 1.1 * smoothstep(0.7, 0.9, vnoise(vWorld * 85.0)) * step(vWorld.y, 0.1);
    }
    s.ao = 0.45 + 0.55 * smoothstep(0.0, 0.09, vWorld.y);
    float moss = smoothstep(0.42, 0.68, vnoise(vWorld * 26.0) + 0.35 * (n.y - 0.6)) * (1.0 - smoothstep(0.08, 0.16, vWorld.y));
    s.albedo = mix(s.albedo, vec3(0.022, 0.052, 0.01) * (0.6 + 0.9 * vnoise(vWorld * 190.0)), moss);
    s.rough = mix(0.78, 0.92, moss);
  }
  vec3 nn = normalize(mix(s.n, n, 0.15));
  s.n = nn;
  float sh = fxSunShadow(vWorld + n * 0.008, n);
  vec3 col = fxWorldLight(s, vWorld, v, sh) + fillLight(s.albedo, nn) * (part >= 6 ? 1.6 : 1.0);
  col += through * s.albedo * uWSunColor * pow(saturate(dot(-v, uMoonDir) * 0.5 + 0.5), 4.0) * 0.16 * sh;
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const CHIP_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 aAt;
layout(location = 3) in vec4 aQuat;
layout(location = 4) in vec4 aParam;
out vec3 vWorld, vN, vLocal;
out float vSeed;
void main(){
  vec3 q = aPos * vec3(1.0, aParam.x, 1.0), nn = aNor / vec3(1.0, aParam.x, 1.0);
  vec3 p = aAt.xyz + qrot(aQuat, q * aAt.w);
  vWorld = p; vN = qrot(aQuat, nn); vLocal = aPos; vSeed = aParam.y;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;
  const CHIP_FS = COMMON + `
in vec3 vWorld, vN, vLocal;
in float vSeed;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld), n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float grain = vnoise(vLocal * 4.0 + vSeed * 31.0) * 0.6 + vnoise(vLocal * 13.0 + vSeed * 7.0) * 0.4;
  float fresh = 1.0 - smoothstep(0.55, 0.9, n.y);
  vec3 rough_ = vec3(vnoise(vLocal * 9.0 + 3.0), vnoise(vLocal * 9.0 + 7.0), vnoise(vLocal * 9.0 + 11.0)) - 0.5;
  Surface s = Surface(vec3(0.0), normalize(n + rough_ * 0.5), 0.5, 0.75, 1.0, 0.0);
  s.albedo = mix(vec3(0.05, 0.054, 0.06), vec3(0.15, 0.142, 0.128), smoothstep(0.35, 0.75, grain) * (0.4 + 0.6 * fresh)) * (0.8 + 0.4 * fract(vSeed * 17.3));
  s.rough = 0.92;
  s.ao = 0.25 + 0.75 * smoothstep(-0.004, 0.03, vWorld.y);
  float sh = fxSunShadow(vWorld + n * 0.006, n);
  vec3 col = fxWorldLight(s, vWorld, v, sh) + fillLight(s.albedo, n) * 2.2;
  col /= 1.0 + 4.0 * max(dot(col, vec3(0.2126, 0.7152, 0.0722)) - 0.05, 0.0);
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const LITTER_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aData;
layout(location = 3) in vec4 aAt;
layout(location = 4) in vec4 aQuat;
layout(location = 5) in vec4 aMisc;
out vec3 vWorld, vN, vData;
flat out float vSeed, vPale;
void main(){
  vec3 q = aPos, nn = aNor;
  if (aData.z < 2.5){
    q.z *= 0.6 + 0.95 * fract(aMisc.x * 7.31);
    float tw = (fract(aMisc.x * 3.77) - 0.5) * 1.7 * q.x, ct = cos(tw), st = sin(tw);
    q.yz = vec2(q.y * ct - q.z * st, q.y * st + q.z * ct);
    nn.yz = vec2(nn.y * ct - nn.z * st, nn.y * st + nn.z * ct);
    q.z += 0.13 * (fract(aMisc.x * 5.93) - 0.5) * sin(q.x * 6.0 + aMisc.x * 31.0);
    q.y += 0.3 * (fract(aMisc.x * 9.37) - 0.5) * q.x * q.x + abs(q.z) * 0.8 * fract(aMisc.x * 2.53);
  }
  vec3 p = aAt.xyz + qrot(aQuat, q * aAt.w);
  vWorld = p; vN = qrot(aQuat, nn); vData = aData; vSeed = aMisc.x; vPale = aMisc.y;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;
  const LITTER_FS = COMMON + `
in vec3 vWorld, vN, vData;
flat in float vSeed, vPale;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float u = vData.x, a = vData.y, kind = vData.z;
  float h = fract(vSeed * 13.71);
  if (kind < 2.5){
    float ragged = vnoise(vec3(u * 13.0, a * 1.3, vSeed * 37.0));
    if (abs(a) > 0.62 + 0.55 * ragged || (u > 0.82 && fract(vSeed * 19.3) < 0.3 && abs(a - 0.1) < (u - 0.82) * 3.0)) discard;
  }
  vec3 alb = h < 0.3 ? vec3(0.17, 0.125, 0.064) : h < 0.46 ? vec3(0.14, 0.094, 0.045) : h < 0.74 ? vec3(0.07, 0.045, 0.022) : h < 0.86 ? vec3(0.22, 0.19, 0.115) : h < 0.93 ? vec3(0.068, 0.056, 0.026) : vec3(0.022, 0.017, 0.012);
  if (kind < 2.5) alb = mix(alb, mix(vec3(0.15, 0.14, 0.105), vec3(0.11, 0.088, 0.052), step(0.55, fract(vSeed * 29.1))), vPale * step(fract(vSeed * 47.7), 0.6) * 0.8);
  alb *= (0.6 + 0.75 * fract(vSeed * 71.3)) * 0.72;
  alb *= 1.0 - 0.45 * smoothstep(0.55, 0.8, vnoise(vec3(u * 7.0, a * 1.6, vSeed * 53.0)));
  float grain = vnoise(vec3(u * 90.0, a * 11.0, vSeed * 40.0));
  alb *= 0.82 + 0.36 * grain;
  float spot = smoothstep(0.62, 0.82, vnoise(vec3(vWorld.xz * 160.0, vSeed * 9.0)));
  alb = mix(alb, vec3(0.022, 0.014, 0.008), spot * 0.7);
  if (kind > 2.5){
    alb = mix(vec3(0.16, 0.11, 0.055), vec3(0.08, 0.05, 0.028), smoothstep(0.3, 0.7, vnoise(vec3(a * 6.0, u * 3.0, vSeed * 17.0))));
    alb *= 0.8 + 0.35 * sin(a * 46.0 + vnoise(vec3(u * 8.0, a * 3.0, 1.0)) * 4.0);
    alb = mix(alb, vec3(0.02, 0.012, 0.007), smoothstep(0.64, 0.8, vnoise(vec3(u * 40.0, a * 21.0, vSeed * 3.0))));
  } else {
    float mid = 1.0 - smoothstep(0.0, 0.16, abs(a));
    alb = mix(alb, alb * 1.55 + 0.012, mid * 0.6);
    alb *= 0.92 + 0.12 * step(0.5, fract(abs(a) * 4.2));
  }
  float rough = 0.9 + 0.1 * grain;
  float ao = 0.46 + 0.54 * smoothstep(0.0, 0.032, vWorld.y - 0.001 + 0.015 * grain);
  float sh = fxSunShadow(vWorld + n * 0.006, n);
  vec3 col = fxWorldLight(Surface(alb, n, 0.5, rough, ao, 0.0), vWorld, v, sh) + fillLight(alb, n) * ao * 1.5;
  col += alb * uWSunColor * pow(saturate(dot(-v, uMoonDir) * 0.5 + 0.5), 6.0) * 0.07 * sh;
  col += alb * uWSunColor * vPale * 0.03 * sh * saturate(n.y);
  float warm_ = saturate((col.r - col.g * 1.15) / max(col.r, 1e-5) * 2.0);
  col = mix(col, vec3(1.14, 0.98, 0.7) * dot(col, vec3(0.2126, 0.7152, 0.0722)), 0.6 * warm_) * (1.0 - 0.25 * warm_);
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const MOSS_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aData;
layout(location = 3) in vec4 aAt;
layout(location = 4) in vec4 aQuat;
layout(location = 5) in vec4 aMisc;
out vec3 vWorld, vN;
out float vH;
flat out vec2 vMisc;
void main(){
  vec3 p = aAt.xyz + qrot(aQuat, aPos * aAt.w);
  vWorld = p; vN = qrot(aQuat, aNor); vH = aData.x; vMisc = aMisc.xy;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;
  const MOSS_FS = COMMON + `
in vec3 vWorld, vN;
in float vH;
flat in vec2 vMisc;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 ng = normalize(vN);
  vec3 q = vWorld * 210.0;
  vec3 pile = vec3(vnoise(q), vnoise(q + 17.3), vnoise(q + 41.7)) - 0.5;
  vec3 n = normalize(ng + pile * 1.7);
  float nv = dot(n, v);
  if (nv < 0.08) n = normalize(n + v * (0.08 - nv));
  float tone = vMisc.y, tip = smoothstep(0.35, 0.95, vH + pile.x * 0.8);
  vec3 alb = (tone < 0.45 ? vec3(0.015, 0.037, 0.007) : tone < 0.8 ? vec3(0.029, 0.05, 0.006) : vec3(0.01, 0.033, 0.015)) * 0.72;
  alb = mix(alb, alb * vec3(2.1, 1.9, 1.1) + vec3(0.01, 0.008, 0.0), tip * 0.75);
  alb *= 0.7 + 0.6 * vnoise(vWorld * 90.0 + vMisc.x * 9.0);
  float ao = 0.3 + 0.7 * smoothstep(-0.05, 0.7, vH + pile.y * 0.3);
  float sh = fxSunShadow(vWorld + ng * 0.02, ng);
  vec3 col = fxWorldLight(Surface(alb, n, 0.5, 0.93, ao, 0.0), vWorld, v, sh) + fillLight(alb, n) * ao * 1.3;
  float fuzz = pow(1.0 - saturate(dot(ng, v)), 2.5);
  col += alb * fuzz * (uWSunColor * (0.35 + 0.65 * sh) * 0.55 + vec3(0.03, 0.06, 0.12));
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const LICHEN_FS = COMMON + `
in vec3 vWorld, vN;
in float vH;
flat in vec2 vMisc;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 ng = normalize(vN);
  if (dot(ng, v) < 0.0) ng = -ng;
  float fray = vnoise(vWorld * 150.0 + vMisc.x * 7.0);
  if (vH > 0.55 + 0.62 * fray) discard;
  float t = vMisc.y;
  vec3 alb = (t < 0.55 ? vec3(0.22, 0.28, 0.2) : t < 0.85 ? vec3(0.33, 0.35, 0.32) : vec3(0.3, 0.19, 0.045)) * 0.55;
  alb *= 0.7 + 0.6 * vnoise(vWorld * 55.0);
  alb *= 1.0 + 0.3 * smoothstep(0.45, 0.8, vH);
  alb = mix(alb, vec3(0.012), step(0.74, vnoise(vWorld * 330.0)) * (1.0 - smoothstep(0.35, 0.6, vH)) * 0.8);
  vec3 q = vWorld * 190.0;
  vec3 n = normalize(ng + (vec3(vnoise(q), vnoise(q + 5.0), vnoise(q + 11.0)) - 0.5) * 0.9);
  float sh = fxSunShadow(vWorld + ng * 0.02, ng);
  vec3 col = fxWorldLight(Surface(alb, n, 0.5, 0.95, 0.9, 0.0), vWorld, v, sh) + fillLight(alb, n) * 1.2;
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const SHEATH_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aData;
layout(location = 3) in vec4 aAt;
layout(location = 4) in vec4 aDir;
layout(location = 5) in vec4 aMisc;
out vec3 vWorld, vN;
out vec2 vUv;
out float vA;
flat out vec2 vSeed;
void main(){
  float a = aPos.x, v = aPos.y, own = aMisc.z;
  vA = a;
  float peak = (fract(own * 5.3) - 0.5) * 2.4;
  float top = 0.56 + 0.44 * smoothstep(1.7, 0.0, abs(a - peak)) + 0.07 * sin(a * 11.0 + own * 40.0) + 0.04 * sin(a * 23.0 + own * 9.0);
  float h = v * mix(1.0, top, v);
  float curl = smoothstep(0.62, 1.0, v);
  float open_ = smoothstep(2.45, 0.6, abs(a - peak));
  float rk = 1.06 + 0.04 * (a + 2.45) / 4.9 + curl * curl * open_ * (0.12 + 0.55 * fract(own * 3.1));
  float th = a + aDir.z;
  vec3 radial = vec3(cos(th), 0.0, sin(th));
  vec3 p = aAt.xyz + (vec3(aDir.x, 1.0, aDir.y) * (h * aDir.w) + radial * aAt.w * rk - vec3(0.0, curl * curl * open_ * 0.16 * aDir.w, 0.0)) * smoothstep(0.5, 1.3, length(aAt.xz - uCamPos.xz));
  p += sway(aMisc.y + h * aDir.w, aMisc.x) * calmAt(p);
  vWorld = p; vN = normalize(radial + vec3(0.0, curl * open_ * 0.9, 0.0)); vUv = vec2(a * aAt.w, v * aDir.w); vSeed = vec2(own, v);
  gl_Position = uViewProj * vec4(p, 1.0);
}`;
  const SHEATH_FS = COMMON + `
in vec3 vWorld, vN;
in vec2 vUv;
in float vA;
flat in vec2 vSeed;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  bool inside = dot(n, v) < 0.0;
  if (inside) n = -n;
  float own = vSeed.x, vv = vSeed.y;
  float fray = vnoise(vec3(vv * 26.0, own * 9.0, vA > 0.0 ? 1.0 : 5.0));
  if (abs(vA) > 2.45 - 0.34 * fray * fray) discard;
  if (vv > 0.985 - 0.2 * smoothstep(0.35, 0.75, vnoise(vec3(vA * 9.0, own * 7.0, 3.0))) * step(0.6, vv)) discard;
  float splitA = (fract(own * 3.7) - 0.5) * 2.2 + 0.22 * (vnoise(vec3(vv * 7.0, own * 13.0, 2.0)) - 0.5);
  float gapW = 0.16 * smoothstep(0.3, 1.0, vv) * step(0.3, fract(own * 11.3));
  float off_ = abs(vA - splitA);
  if (off_ < gapW) discard;
  float rib = sin(vA * 34.0 + 2.5 * vnoise(vec3(vA * 6.0, own, 1.0))) * saturate(1.5 - 34.0 * fwidth(vA) * 0.5);
  n = normalize(n + normalize(cross(vec3(0.0, 1.0, 0.0), n)) * rib * 0.45);
  float vein = vnoise(vec3(vUv.x * 700.0, vUv.y * 9.0, own * 30.0));
  vec3 alb = mix(vec3(0.08, 0.056, 0.026), vec3(0.17, 0.128, 0.064), smoothstep(0.25, 0.75, vnoise(vec3(vUv.x * 40.0, vUv.y * 5.0, own * 17.0))));
  alb *= 0.72 + 0.56 * vein;
  alb = mix(alb, vec3(0.03, 0.018, 0.009), smoothstep(0.66, 0.84, vnoise(vec3(vUv * 190.0, own * 7.0))) * (inside ? 0.2 : 0.6));
  if (inside) alb = alb * 1.35 + vec3(0.02, 0.014, 0.006);
  vec3 g = vec3(vnoise(vec3(vUv.x * 420.0, vUv.y * 12.0, 1.0)) - 0.5, 0.0, vnoise(vec3(vUv.x * 420.0, vUv.y * 12.0, 7.0)) - 0.5);
  n = normalize(n + g * 0.35);
  if (dot(n, v) < 0.06) n = normalize(n + v * (0.06 - dot(n, v)));
  float ao = inside ? 0.35 + 0.65 * smoothstep(0.0, 0.8, vUv.y * 6.0) : 0.6 + 0.4 * smoothstep(0.0, 0.05, vUv.y);
  float sh = fxSunShadow(vWorld + n * 0.01, n);
  vec3 col = fxWorldLight(Surface(alb, n, 0.5, inside ? 0.55 : 0.75, ao, 0.0), vWorld, v, sh) + fillLight(alb, n) * ao;
  col += alb * uWSunColor * pow(saturate(dot(-v, uMoonDir)), 3.0) * 0.22 * sh;
  col *= (0.88 + 0.12 * rib) * (1.0 - 0.45 * (1.0 - smoothstep(gapW, gapW + 0.12, off_)) * step(0.001, gapW));
  float hi = max(col.r, max(col.g, col.b));
  if (hi > 0.062) col *= (0.062 + (hi - 0.062) * 0.2) / hi;
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const SPLINTER_LINE = `
float splinterLine(float a, float seed){
  int k = int(seed / 2.1 + 0.5) - 1;
  float far_ = k <= 0 ? ${CUT_FAR[0].toFixed(4)} : k == 1 ? ${CUT_FAR[1].toFixed(4)} : ${CUT_FAR[2].toFixed(4)};
  float d = atan(sin(a - far_), cos(a - far_));
  float tongue = 0.042 * pow(max(1.0 - abs(d) / 0.62, 0.0), 1.7) * (0.9 + 0.2 * sin(a * 17.0 + seed));
  float d2 = atan(sin(a - far_ - 2.35), cos(a - far_ - 2.35)), d3 = atan(sin(a - far_ + 1.4), cos(a - far_ + 1.4));
  tongue += 0.019 * pow(max(1.0 - abs(d2) / 0.34, 0.0), 1.4) + 0.012 * pow(max(1.0 - abs(d3) / 0.2, 0.0), 1.2);
  for (int i = 0; i < 6; i++){
    float ai = seed * 1.7 + float(i) * 1.13 + 0.4 * sin(float(i) * 7.3 + seed);
    float di = atan(sin(a - ai), cos(a - ai));
    tongue += (0.006 + 0.008 * fract(sin(float(i) * 12.9 + seed * 4.1) * 43.7)) * pow(max(1.0 - abs(di) / 0.11, 0.0), 1.3);
  }
  float fibre = 0.0048 * sin(29.0 * a + seed) * sin(47.0 * a + seed * 2.7) + 0.0018 * sin(83.0 * a + seed * 5.0);
  return 0.0025 * sin(a + seed) + fibre + tongue;
}
`;
  const CULM_FS = COMMON + SPLINTER_LINE + `
in vec3 vWorld, vN, vRest, vAxis;
in vec4 vCoord;
flat in vec4 vMisc;
flat in float vL;
in float vNode;
uniform float uInsert;
out vec4 o;
void main(){
  int cut = int(vMisc.z + 0.5), part = int(vMisc.w + 0.5);
  float u = vCoord.y, th = vCoord.x, f = vCoord.z, seed = vMisc.x, age = vMisc.y;
  float nodeI = floor(vNode + 0.001);
  vec3 glow = vec3(0.0);
  if (cut > 0){
    float s = dot(vec3(${GREAT.axis.map((x) => x.toFixed(5)).join(', ')}), vRest - uCutPivot[cut].xyz);
    float torn = s - splinterLine(-th, float(cut) * 2.1) * (vCoord.w / 0.08) * ${GREAT.axis[1].toFixed(5)};
    if (part == 1 && torn > 0.0) discard;
    if (part >= 2 && torn < 0.0) discard;
  }
  float c = th * vCoord.w;
  vec3 young = vec3(0.055, 0.13, 0.028), mature = vec3(0.12, 0.16, 0.042), old = vec3(0.2, 0.165, 0.055);
  vec3 alb = age < 0.5 ? mix(young, mature, age * 2.0) : mix(mature, old, min((age - 0.5) * 2.0, 1.0));
  if (age > 1.05) alb = mix(vec3(0.17, 0.135, 0.085), vec3(0.075, 0.065, 0.05), smoothstep(0.35, 0.7, vnoise(vec3(th * 5.0, u * 2.3, seed + 9.0))));
  float streak = vnoise(vec3(th * 17.0, u * 1.4, seed)), fine = vnoise(vec3(th * 71.0, u * 11.0, seed + 3.0));
  alb *= 0.78 + 0.34 * streak + 0.14 * fine;
  float nearK = 1.0 - smoothstep(10.0, 20.0, length(uCamPos - vWorld));
  alb *= 1.0 + nearK * (0.3 * hash11(nodeI + seed) - 0.15);
  float fw_ = fwidth(th);
  float fib = mix(0.5, vnoise(vec3(th * 7.0, u * 0.7, seed + 17.0)), saturate(1.5 - fw_ * 7.0) * nearK);
  float fib2 = mix(0.5, vnoise(vec3(th * 38.0, u * 2.2, seed + 29.0)), saturate(1.5 - fw_ * 36.0) * nearK);
  alb *= (0.74 + 0.52 * fib) * (0.84 + 0.32 * fib2);
  float mott = mix(0.5, vnoise(vec3(th * 11.0, u * 8.0, seed + 33.0)), saturate(1.5 - fw_ * 12.0) * nearK);
  float pore = mix(0.5, vnoise(vec3(th * 50.0, u * 55.0, seed + 5.0)), saturate(1.5 - fw_ * 55.0) * nearK);
  alb *= (0.8 + 0.4 * mott) * (0.88 + 0.24 * pore);
  alb = mix(alb, vec3(0.13, 0.12, 0.05), smoothstep(0.62, 0.8, vnoise(vec3(th * 3.0, u * 1.9, seed + 44.0))) * age * 0.55 * nearK);
  float warm = vnoise(vec3(u * 0.95, seed * 1.7, th * 0.5));
  alb *= mix(vec3(1.0), vec3(1.5, 1.12, 0.55), smoothstep(0.52, 0.8, warm) * 0.8);
  alb *= 1.0 - 0.34 * smoothstep(0.48, 0.24, warm);
  float blotch = smoothstep(0.55, 0.72, vnoise(vec3(th * 2.3, u * 3.1, seed + 9.0)) + 0.25 * vnoise(vec3(th * 9.0, u * 13.0, seed)));
  alb = mix(alb, vec3(0.055, 0.04, 0.022), blotch * smoothstep(0.55, 0.9, age) * 0.8);
  float lichen = smoothstep(0.6, 0.76, vnoise(vec3(th * 4.0, u * 4.5, seed + 21.0)) + 0.3 * vnoise(vec3(th * 19.0, u * 23.0, seed)) - 0.1);
  alb = mix(alb, vec3(0.2, 0.24, 0.17), lichen * smoothstep(0.3, 0.8, age) * 0.75);
  alb *= 1.0 - 0.45 * smoothstep(0.8, 0.92, vnoise(vec3(th * 60.0, u * 90.0, seed)));
  float patchA = vnoise(vec3(th * 2.1 + seed, u * 4.6, seed * 3.0 + 71.0)), patchB = vnoise(vec3(th * 4.3, u * 9.5, seed + 83.0));
  alb *= mix(1.0, 0.45 + 1.15 * smoothstep(0.2, 0.8, patchA * 0.65 + patchB * 0.35), 0.7 * nearK);
  alb = mix(alb, vec3(0.17, 0.2, 0.15), smoothstep(0.66, 0.78, patchB) * smoothstep(0.35, 0.65, patchA) * 0.55 * nearK * smoothstep(0.1, 0.7, age));
  float nodeV = hash11(floor(vNode + 0.5) * 13.0 + seed * 5.0);
  float scar = (1.0 - smoothstep(0.0, 0.018 + 0.03 * nodeV, f + 0.012 * (vnoise(vec3(th * 9.0, nodeI, seed)) - 0.5) * nearK)) * nearK;
  float fallen_ = cut > 0 && part == 2 ? min(uCutSettle[cut - 1], 1.0) : 0.0;
  float ring = smoothstep(0.018, 0.03, f) * (1.0 - smoothstep(0.045, 0.07, f)) * nearK * (1.0 - 0.8 * fallen_);
  float bloom_ = smoothstep(0.86, 0.95, f) * (1.0 - smoothstep(0.985, 1.0, f)) * (0.5 + 0.5 * vnoise(vec3(th * 30.0, u * 40.0, seed))) * nearK * (1.0 - 0.85 * fallen_);
  alb = mix(alb, vec3(0.05, 0.035, 0.015), scar * 0.85);
  float nodeK = hash11(floor(vNode + 0.5) * 7.0 + seed);
  alb = mix(alb, vec3(0.2, 0.19, 0.1), ring * (0.06 + 0.4 * nodeK * nodeK * nodeK));
  alb = mix(alb, vec3(0.3, 0.37, 0.31), bloom_ * (1.0 - age * 0.55) * 0.86 * smoothstep(0.05, 0.6, hash11(nodeI * 5.0 + seed * 2.0))
    * smoothstep(0.25, 0.7, vnoise(vec3(th * 3.0, nodeI, seed))));
  float downed = 0.0;
  if (cut > 0 && part >= 2){
    downed = min(uCutSettle[cut - 1], 1.0);
    alb = mix(alb, vec3(0.035, 0.028, 0.012), smoothstep(0.6, 0.76, vnoise(vRest * vec3(16.0, 4.5, 16.0))) * 0.75);
    alb *= 1.0 - 0.55 * smoothstep(0.86, 0.95, vnoise(vec3(th * 9.0, u * 1.1, seed + 40.0))) * saturate(1.5 - fw_ * 9.0);
    alb = mix(alb, vec3(0.19, 0.15, 0.048), smoothstep(0.52, 0.76, vnoise(vec3(th * 1.7, u * 2.6, seed + 91.0))) * 0.7);
    float husk = step(0.45, hash11(nodeI * 3.0 + seed)) * (1.0 - smoothstep(0.12, 0.36, f + 0.18 * (vnoise(vec3(th * 4.0, u * 9.0, seed)) - 0.5)));
    alb = mix(alb, vec3(0.16, 0.11, 0.05) * (0.6 + 0.8 * vnoise(vec3(th * 40.0, u * 5.0, seed))), husk * 0.85);
    alb = mix(alb, vec3(0.028, 0.022, 0.013), smoothstep(0.5, 0.72, vnoise(vRest * vec3(11.0, 17.0, 11.0) + 5.0)) * 0.75 * downed);
    alb *= mix(1.0, 0.74, downed);
  }
  if (cut > 0 && part == 1){
    float depth = -dot(vec3(${GREAT.axis.map((x) => x.toFixed(5)).join(', ')}), vRest - uCutPivot[cut].xyz) / ${GREAT.axis[1].toFixed(5)};
    for (int k = 0; k < 2; k++){
      float fk = float(k), th0 = hash11(float(cut) * 3.1 + fk * 7.7) * TAU, len_ = k == 0 ? 0.34 : 0.13;
      float wander = (vnoise(vec3(u * 23.0, float(cut) + fk, 3.0)) - 0.5) * 0.05 + (vnoise(vec3(u * 90.0, fk, float(cut))) - 0.5) * 0.012;
      float da = (mod(th - th0 + PI, TAU) - PI) * vCoord.w + wander * 0.35;
      float wid = (0.0035 - 0.0016 * fk) * (1.0 - smoothstep(0.0, len_, depth));
      float aa = max(fwidth(da), 1e-4), on = step(0.0, depth) * step(depth, len_);
      float gap = saturate((wid - abs(da)) / aa + 0.5) * on, lip = exp(-sq((da - wid - 0.0018) / 0.0016)) * on;
      alb = mix(alb, vec3(0.012, 0.009, 0.004), gap);
      alb = mix(alb, vec3(0.3, 0.25, 0.12), lip * (1.0 - smoothstep(0.2 * len_, len_, depth)) * 0.8);
    }
    float scrape = smoothstep(0.55, 0.8, vnoise(vec3(th * 11.0, u * 60.0, float(cut)))) * (1.0 - smoothstep(0.0, 0.05, depth));
    alb = mix(alb, vec3(0.22, 0.2, 0.09), scrape * 0.75);
  }
  if (cut > 0 && part == 2){
    float depth = dot(vec3(${GREAT.axis.map((x) => x.toFixed(5)).join(', ')}), vRest - uCutPivot[cut].xyz) / ${GREAT.axis[1].toFixed(5)};
    float lipw = 0.006 + 0.022 * smoothstep(0.35, 0.8, vnoise(vec3(th * 9.0, float(cut) * 5.0, 1.0))) * (0.4 + 0.6 * vnoise(vec3(th * 31.0, float(cut), 4.0)));
    float lip = 1.0 - smoothstep(lipw * 0.6, lipw, depth);
    alb = mix(alb, vec3(0.25, 0.21, 0.095) * (0.65 + 0.7 * vnoise(vec3(th * 40.0, u * 60.0, float(cut)))), lip);
  }
  alb *= 1.0 - 0.5 * smoothstep(0.94, 0.972, f) * (1.0 - smoothstep(0.988, 1.0, f)) * nearK;
  if (part < 3){
    float ni = nodeI;
    float dA = (mod(th - (hash11(seed * 11.0) * TAU + mod(ni, 2.0) * PI) + PI, TAU) - PI) * vCoord.w, dU = f * vL - 0.024;
    float bud = length(vec2(dA / 0.011, dU / 0.021));
    float has = step(hash11(ni * 7.0 + seed * 3.0), 0.78) * nearK;
    alb = mix(alb, vec3(0.2, 0.17, 0.08), (1.0 - smoothstep(1.0, 1.45, bud)) * has * 0.7);
    alb = mix(alb, vec3(0.035, 0.022, 0.01), (1.0 - smoothstep(0.55, 0.95, bud)) * has);
  }
  if (part < 3 || part == 5){
    float film_ = vnoise(vec3(th * 1.6, u * 2.3, seed + 131.0)) * 0.6 + vnoise(vec3(th * 5.3, u * 8.7, seed + 137.0)) * 0.4;
    float rubbed = smoothstep(0.5, 0.74, vnoise(vec3(th * 13.0, u * 0.9, seed + 139.0)) * 0.7 + vnoise(vec3(th * 41.0, u * 3.1, seed + 149.0)) * 0.3);
    float under = f * f * f * (0.35 + 0.65 * vnoise(vec3(th * 7.0, nodeI * 3.0, seed + 151.0)));
    float waxy = saturate((smoothstep(0.34, 0.66, film_) * 0.42 + 0.75 * under) * (1.0 - 0.8 * rubbed)) * (1.0 - 0.45 * age) * (1.0 - downed);
    alb = mix(alb, vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.94, 1.02, 0.96), 0.24);
    alb = mix(alb, vec3(0.16, 0.205, 0.175), 0.55 * waxy * nearK);
    float soot = smoothstep(0.52, 0.72, vnoise(vec3(th * 8.0, u * 17.0, seed + 157.0)) * 0.5 + vnoise(vec3(th * 29.0, u * 53.0, seed + 163.0)) * 0.34 + 0.2 * smoothstep(0.25, 0.0, f) + 0.12 * age);
    alb *= 1.0 - 0.62 * soot * nearK;
  }
  alb *= 1.0 - 0.55 * exp(-max(u, 0.0) * 4.0);
  if (part == 3){
    float tipD = uCutState[cut].z - u, husk = smoothstep(1.3, 0.3, tipD), lap = fract(tipD * 7.0);
    vec3 sheath = mix(vec3(0.06, 0.062, 0.02), vec3(0.14, 0.092, 0.042), vnoise(vec3(th * 5.0, u * 2.5, seed + 4.0)));
    sheath *= 0.7 + 0.6 * vnoise(vec3(th * 55.0, u * 4.0, seed));
    sheath = mix(sheath, vec3(0.022, 0.013, 0.007), smoothstep(0.6, 0.8, vnoise(vec3(th * 23.0, u * 31.0, seed + 12.0))));
    alb = mix(alb, sheath, husk * 0.92);
    alb *= 1.0 - 0.55 * smoothstep(0.82, 1.0, lap) * husk;
  }
  float deadMoss = 0.0;
  if (part == 4){
    vec3 nw = normalize(vN);
    alb = mix(vec3(0.24, 0.175, 0.07), vec3(0.11, 0.115, 0.034), smoothstep(0.42, 0.72, vnoise(vec3(th * 1.3, u * 2.1, seed + 2.0))));
    alb *= 0.7 + 0.6 * vnoise(vec3(th * 26.0, u * 2.0, seed + 3.0));
    alb = mix(alb, vec3(0.32, 0.28, 0.18), smoothstep(0.6, 0.82, vnoise(vec3(th * 3.0, u * 7.0, seed + 57.0))) * 0.6);
    float rot = vnoise(vec3(th * 2.0, u * 5.0, seed + 31.0)) + 0.35 * vnoise(vec3(th * 11.0, u * 23.0, seed));
    alb = mix(alb, vec3(0.028, 0.019, 0.01), smoothstep(0.72, 0.95, rot) * 0.9);
    alb *= 1.0 - 0.5 * smoothstep(0.78, 0.9, vnoise(vec3(th * 37.0, u * 71.0, seed)));
    float split = smoothstep(0.84, 0.95, vnoise(vec3(th * 7.0 + vnoise(vec3(u * 7.0, seed, 1.0)) * 0.9, u * 0.7, seed + 77.0)));
    alb *= 1.0 - 0.88 * split;
    alb *= 1.0 - 0.7 * scar;
    deadMoss = smoothstep(0.42, 0.62, vnoise(vWorld * 6.0 + 3.0) * 0.7 + 0.3 * vnoise(vWorld * 37.0) + 0.45 * (nw.y - 0.55)) * smoothstep(0.05, 0.6, nw.y);
    vec3 moss = mix(vec3(0.016, 0.038, 0.007), vec3(0.048, 0.075, 0.011), vnoise(vWorld * 55.0)) * (0.55 + 0.9 * vnoise(vWorld * 170.0));
    alb = mix(alb, moss, deadMoss);
    alb *= mix(0.42, 1.0, smoothstep(-0.65, 0.35, nw.y));
  }
  vec3 n = normalize(vN);
  vec3 tang = normalize(cross(vec3(0.0, 1.0, 0.0), n));
  n = normalize(n + tang * ((vnoise(vec3(th * 40.0, u * 2.0, seed)) - 0.5) * 0.22 + (fib - 0.5) * 0.3));
  float bulge = (f - 0.032) / 0.024;
  n = normalize(n + vec3(0.0, bulge * exp(-bulge * bulge) * (0.8 + 1.6 * nodeV) * nearK, 0.0));
  vec3 v = normalize(uCamPos - vWorld);
  float dist = length(uCamPos - vWorld);
  n = normalize(mix(n, normalize(vN), smoothstep(5.0, 12.0, dist)));
  n = normalize(n + v * max(0.12 - dot(n, v), 0.0) * 1.3);
  float rough = mix(0.56, 0.84, saturate(lichen * age + bloom_ + scar + 0.6 * smoothstep(0.35, 0.65, mott)));
  float bead = 0.0, glintK = 0.0;
  {
    vec2 bq = vec2(c, u) / 0.014;
    vec3 bh = hashI3(ivec3(ivec2(floor(bq)), int(seed * 57.0) + 3));
    float fp = max(fwidth(u), fwidth(vCoord.w * th)) / 0.014;
    if ((part < 2 || downed > 0.6) && bh.z < 0.065 && dist < 6.0){
      float br = 0.1 + 2.0 * bh.z;
      vec2 dq = fract(bq) - (0.25 + 0.5 * bh.xy);
      dq.y *= 0.8;
      bead = (1.0 - smoothstep(br - fp * 0.6, br + fp * 0.6, length(dq))) * saturate(1.4 - fp * 2.2);
      vec3 tU = normalize(cross(vAxis, n)), h_ = normalize(v + uMoonDir);
      vec2 at = vec2(dot(h_, tU), dot(h_, vAxis)) * br * 0.6;
      glintK = bead * (1.0 - smoothstep(0.0, max(fp * 1.4, br * 0.35), length(dq - at))) * step(bh.z, 0.014) * (1.0 - smoothstep(2.6, 4.5, dist));
    }
  }
  alb *= 1.0 - 0.3 * bead;
  rough = mix(rough, 0.12, bead * 0.8);
  if (part == 4) rough = 0.93;
  float patchW = downed > 0.0 ? smoothstep(0.34, 0.66, vnoise(vec3(th * 3.0, u * 6.0, seed + 71.0))) : 0.0;
  float grime = downed > 0.0 ? smoothstep(0.42, 0.62, vnoise(vec3(th * 4.0, u * 11.0, seed + 19.0)) * 0.7 + 0.3 * vnoise(vec3(th * 17.0, u * 43.0, seed))) : 0.0;
  rough = mix(rough, 0.38 + 0.48 * patchW, downed);
  n = normalize(n + tang * (vnoise(vec3(th * 110.0, u * 3.0, seed + 8.0)) - 0.5) * 0.42 * downed * saturate(1.5 - fw_ * 110.0));
  rough = mix(rough, 0.92, smoothstep(7.0, 17.0, dist));
  rough = max(rough, 0.96 * smoothstep(0.72, 0.25, dot(n, v)));
  Surface s = Surface(alb, n, 0.5, rough, mix(0.65, 1.0, smoothstep(0.02, 0.16, f) * (1.0 - smoothstep(0.93, 1.0, f) * 0.5)), 0.0);
  float sh = fxSunShadow(vWorld, n) * (1.0 - smoothstep(16.0, 30.0, dist));
  vec3 col = (fxWorldLight(s, vWorld, v, sh) + fillLight(alb, n)) * (1.0 - 0.5 * uInsert);
  col *= mix(0.68, 1.2, smoothstep(-0.95, 0.45, dot(normalize(vN), normalize(vec3(uMoonDir.x, 0.12, uMoonDir.z)))));
  col *= 1.0 - 0.45 * (1.0 - smoothstep(0.02, 0.45, abs(dot(normalize(vN), v))));
  float side = 1.0 - saturate(dot(n, normalize(v - vAxis * dot(v, vAxis) + 1e-4)));
  float rim = smoothstep(0.1, 0.7, side) * (1.0 - smoothstep(0.7, 0.97, side)) * saturate(dot(n, uMoonDir) + 0.55)
    * (0.35 + 1.0 * smoothstep(0.3, 0.7, vnoise(vec3(u * 3.7, th * 2.0, seed + 61.0))));
  float thin = smoothstep(0.12, 0.45, length(fwidth(normalize(vN))));
  col += uWSunColor * vec3(0.45, 0.75, 0.78) * rim * (part == 4 ? 0.016 + 0.022 * deadMoss : 0.105) * sh * (1.0 - 0.8 * smoothstep(9.0, 18.0, dist)) * (1.0 - 0.85 * thin);
  if (part < 3){
    vec3 nw_ = normalize(vN);
    vec3 across = normalize(cross(vAxis, v));
    float x_ = dot(nw_, across);
    float wax = smoothstep(0.3, 0.7, vnoise(vec3(th * 2.0, u * 5.0, seed + 101.0)));
    float sheen = exp(-sq((x_ - 0.42 * sign(dot(uMoonDir, across)) + 0.12 * (wax - 0.5)) / 0.22)) * (0.55 + 0.9 * patchA) * (0.3 + 1.25 * wax) * (1.0 - 0.85 * downed * grime);
    col += vec3(0.014, 0.028, 0.05) * sheen * (1.0 - 0.7 * smoothstep(9.0, 20.0, dist)) * (1.0 - 0.6 * thin) * (1.0 - scar) * mix(0.5, 1.0, sh);
  }
  col += uWSunColor * glintK * 0.16 * (0.3 + 0.7 * sh);
  if (part == 2) col += vec3(0.045, 0.075, 0.135) * pow(side, 3.0) * (0.35 + 0.65 * saturate(n.y + 0.5)) * (1.0 - downed * (0.3 + 0.6 * grime));
  col += glow;
  if (part == 5) col = col * 0.92 + vec3(0.0016, 0.0034, 0.0052) + vec3(0.018, 0.034, 0.066) * pow(side, 4.0) * saturate(dot(n, uMoonDir) + 0.6);
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const CULM_DEPTH_FS = `
in vec3 vWorld, vN, vRest;
in vec4 vCoord;
flat in vec4 vMisc;
flat in float vL;
uniform vec4 uCutPivot[4];
uniform vec4 uCutState[4];
void main(){
  int cut = int(vMisc.z + 0.5), part = int(vMisc.w + 0.5);
  if (cut > 0){
    float s = dot(vec3(${GREAT.axis.map((x) => x.toFixed(5)).join(', ')}), vRest - uCutPivot[cut].xyz);
    if ((part == 1 && s > 0.0) || (part >= 2 && s < 0.0)) discard;
    if (part == 2 && uCutState[cut].y > 0.5) discard;
  }
}`;

  const SPRAY_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aData;
layout(location = 3) in vec4 aAt;
layout(location = 4) in vec4 aQuat;
layout(location = 5) in vec4 aMisc;
out vec3 vWorld, vN, vData;
flat out vec4 vMisc;
void main(){
  int cut = int(aMisc.z + 0.5);
  float scale = aAt.w * smoothstep(0.5, 1.3, length(aAt.xz - uCamPos.xz));
  float w = TAU / ${T.toFixed(1)};
  float flutter = sin(uTime * w * (23.0 + floor(aData.z * 7.0)) + aData.z * 17.0 + aMisc.x * 9.0) * (0.5 + 2.5 * uGust);
  vec3 local = aPos, localN = aNor;
  if (aData.y < 1.5) local.y += flutter * 0.004 * aData.x * (1.0 - smoothstep(6.0, 11.0, length(aAt.xyz - uCamPos)));
  bool above = cut > 0 && aMisc.y > uCutPivot[cut].w;
  vec4 S = cut > 0 ? uCutState[cut] : vec4(0.0);
  {
    float along = dot(aAt.xz, vec2(0.944, 0.330));
    float gustWave = 0.55 + 0.45 * sin(uTime * w * 5.0 - along * 0.55) * sin(uTime * w * 2.0 - along * 0.23 + 1.7);
    float h1 = fract(aMisc.x * 7.31), h2 = fract(aMisc.x * 13.7);
    float calm = (1.0 - 0.45 * smoothstep(10.0, 40.0, length(aAt.xyz - uCamPos))) * (above && S.x > 0.5 ? 1.0 - uCutSettle[cut - 1] : 1.0);
    float roll = (0.045 + 0.085 * h2) * (0.35 + gustWave * (0.75 + 1.3 * uGust)) * calm * sin(uTime * w * (19.0 + floor(h1 * 28.0)) + aMisc.x * 41.0 - along * 1.3);
    float nod = 0.035 * (0.35 + gustWave + 1.2 * uGust) * calm * sin(uTime * w * (18.0 + floor(h2 * 13.0)) + aMisc.x * 17.0 - along * 1.1);
    float cr = cos(roll), sr = sin(roll), cn = cos(nod), sn = sin(nod);
    local.yz = mat2(cr, sr, -sr, cr) * local.yz; localN.yz = mat2(cr, sr, -sr, cr) * localN.yz;
    local.xy = mat2(cn, sn, -sn, cn) * local.xy; localN.xy = mat2(cn, sn, -sn, cn) * localN.xy;
  }
  float diss = 0.0;
  if (above){
    if (S.x > 1.5) scale *= smoothstep(aMisc.y, aMisc.y + 0.5, S.z);
    else if (S.x > 0.5){
      float kk = 0.75 * clamp((aMisc.y - uCutPivot[cut].w) / 3.4, 0.0, 1.0) + 0.25 * fract(sin(aData.z * 91.7 + aMisc.x * 13.1) * 437.5);
      diss = S.y > 0.0 ? smoothstep(kk - 0.03, kk + 0.16, S.y * 1.2 - 0.06) : 0.0;
      scale *= 1.0 - diss;
    }
  }
  vec3 p = aAt.xyz + qrot(aQuat, local * scale);
  vec3 n = qrot(aQuat, localN);
  if (above && S.x > 0.5 && S.x < 1.5){
    vec4 q = uCutQuat[cut], ql = uCutLag[cut];
    if (dot(q, ql) < 0.0) ql = -ql;
    float tr = saturate(aData.x * 1.2);
    vec4 qm = normalize(mix(q, ql, tr));
    vec3 arm_ = p - aAt.xyz;
    if (fract(aMisc.z) > 0.1){
      float sw_ = -0.3 * smoothstep(${CUTS[1].tCut.toFixed(3)}, ${(CUTS[1].tCut + 0.6).toFixed(3)}, mod(uTime, ${T.toFixed(1)}));
      mat2 m_ = mat2(cos(sw_), -sin(sw_), sin(sw_), cos(sw_));
      arm_.xz = m_ * arm_.xz; n.xz = m_ * n.xz;
    }
    vec3 blade_ = qrot(qm, arm_);
    n = qrot(qm, n);
    if (aData.y < 1.5){
      float turn_ = (fract(sin(aData.z * 311.7 + aMisc.x * 67.3) * 9431.7) - 0.5) * 3.0 * smoothstep(0.3, 1.0, uCutSettle[cut - 1]);
      float ct = cos(turn_), st = sin(turn_);
      blade_.xz = vec2(ct * blade_.x - st * blade_.z, st * blade_.x + ct * blade_.z);
      n.xz = vec2(ct * n.x - st * n.z, st * n.x + ct * n.z);
    }
    p = uCutPos[cut] + qrot(q, aAt.xyz - uCutPivot[cut].xyz) + blade_;
    float hk = clamp((aMisc.y - uCutPivot[cut].w) / uCutFlex[cut].w, 0.0, 1.0);
    p += uCutFlex[cut].xyz * hk * hk * (1.0 + 0.35 * tr) + sway(aMisc.y, aMisc.w) * uSwayW[cut - 1];
    float hs = fract(sin(aMisc.x * 91.3 + 4.1) * 4375.5), hl = fract(sin(aData.z * 127.1 + aMisc.x * 31.7) * 4375.5);
    float lie = 0.006 + 0.03 * fract(aMisc.x * 7.3 + aData.z * 5.7) * (0.35 + tr) + smoothstep(0.65, 1.0, hs) * 0.07 * tr + 0.012 * hl;
    if (aData.y < 1.5 && hl < 0.36) p.xz += (vec2(fract(hl * 17.3), fract(hl * 57.1)) - 0.5) * 0.6 * smoothstep(0.35, 1.0, uCutSettle[cut - 1]) * (0.3 + aData.x * 0.0);
    p.y -= max(p.y - lie, 0.0) * 0.92 * uCutSettle[cut - 1];
    if (p.y < lie){
      p.y = lie + (lie - p.y) * 0.035;
      n = normalize(mix(n, vec3(0.0, n.y < 0.0 ? -1.0 : 1.0, 0.0), 0.5));
    }
  } else p += sway(aMisc.y, aMisc.w) * calmAt(p);
  vWorld = p; vN = n; vData = aData;
  vMisc = vec4(aMisc.x, above && S.x > 0.5 ? min(uCutSettle[cut - 1], 1.0) : 0.0, scale, 0.0);
  gl_Position = uViewProj * vec4(p, 1.0);
  if (scale <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

  const LEAF_COLOR = `
uniform float uInsert;
vec3 leafColor(vec3 data, float seed, float matte, vec3 n, vec3 v, vec3 p, float shadow){
  float u = data.x, a = data.y, id = data.z;
  if (a > 1.5) return vec3(0.0);
  float h = fract(seed * 7.13 + id * 3.77);
  vec3 alb = mix(vec3(0.035, 0.085, 0.02), vec3(0.1, 0.17, 0.035), h);
  alb = mix(alb, vec3(0.16, 0.175, 0.055), step(0.84, fract(h * 9.7)) * 0.85);
  if (fract(seed * 17.3) < 0.07) alb = mix(vec3(0.14, 0.12, 0.065), vec3(0.08, 0.066, 0.036), h);
  alb = mix(alb, vec3(0.17, 0.13, 0.05), smoothstep(0.86, 1.0, u) * step(0.6, fract(h * 5.3)));
  float mid = 1.0 - smoothstep(0.03, 0.12, abs(a));
  float veins = 0.5 + 0.5 * sin(abs(a) * 22.0);
  alb *= 0.9 + 0.18 * veins * (1.0 - mid);
  float h2 = fract(seed * 3.31 + id * 11.13);
  alb *= 0.55 + 1.0 * h2 * h2 + 0.12 * h2;
  alb = mix(alb, alb * 1.7 + 0.015, mid * 0.6);
  alb = mix(alb, vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), 0.24);
  alb *= vec3(0.6, 0.74, 0.95);
  alb = mix(alb, vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), 0.4 * uInsert);
  Surface s = Surface(alb, n, 0.5, max(matte, mix(0.65, 0.88, smoothstep(7.0, 17.0, length(uCamPos - p)))), 1.0, 0.0);
  vec3 col = (fxWorldLight(s, p, v, shadow) + fillLight(alb, n)) * (1.0 - 0.68 * uInsert);
  float mc = saturate(dot(-v, uMoonDir));
  float back = pow(mc, 4.0) * 0.28 + pow(mc, 60.0) * 0.45 + 0.04;
  col += vec3(0.24, 0.45, 0.34) * alb * uWSunColor * back * saturate(-dot(n, uMoonDir) * 0.7 + 0.45) * shadow * 0.55;
  float graze = 1.0 - saturate(dot(n, v));
  col += vec3(0.04, 0.07, 0.13) * graze * graze * graze * step(0.68, fract(h2 * 7.7)) * (0.45 + 0.55 * shadow) * smoothstep(0.0, 0.3, a + 0.6);
  col += vec3(0.05, 0.085, 0.15) * uInsert * smoothstep(0.72, 0.98, abs(a)) * pow(saturate(dot(-v, uMoonDir)), 8.0) * step(0.45, fract(h2 * 3.1));
  return col;
}
`;

  const SPRAY_FS = COMMON + LEAF_COLOR + `
in vec3 vWorld, vN, vData;
flat in vec4 vMisc;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  if (vData.y > 1.5 && distance(uCamPos, vWorld) > 8.5) discard;
  float sh = fxSunShadow(vWorld + n * 0.01, n);
  vec3 col = vData.y > 1.5 ? min(fxWorldLight(Surface(vec3(0.07, 0.08, 0.03), n, 0.5, 0.9, 1.0, 0.0), vWorld, v, sh), vec3(0.2)) : leafColor(vData, vMisc.x, vMisc.w, n, v, vWorld, sh);
  col *= mix(vec3(1.0), vec3(0.55, 0.52, 0.5), vMisc.y);
  if (vMisc.w > 0.5) col += vec3(0.008, 0.015, 0.03);
  if (vData.y <= 1.5) col *= 0.7 + 0.42 * smoothstep(-0.2, 0.2, vData.y);
  float hi = max(col.r, max(col.g, col.b));
  float top_ = mix(0.13, 0.05, vMisc.y);
  if (hi > top_) col *= (top_ + (hi - top_) * 0.22) / hi;
  float warm_ = saturate((col.r - col.g) / max(col.r, 1e-5) * 2.6);
  col = mix(col, vec3(1.05, 1.0, 0.74) * dot(col, vec3(0.2126, 0.7152, 0.0722)), 0.75 * warm_) * (1.0 - 0.25 * warm_);
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const LEAFDEPTH_FS = `
in vec3 vWorld, vN, vData;
flat in vec4 vMisc;
void main(){}`;

  const LEAF_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aData;
layout(location = 3) in vec4 aAt;
layout(location = 4) in vec4 aQuat;
layout(location = 5) in vec4 aMisc;
out vec3 vWorld, vN, vData;
flat out vec4 vMisc;
void main(){
  float lens = mix(0.45, 1.0, smoothstep(1.6, 4.4, distance(uCamPos, aAt.xyz)));
  vec3 q = aPos, nn = aNor;
  if (aMisc.z != 0.0 && (aData.x - 0.5) * aMisc.z <= 0.0) {
    q = vec3(0.0016 * abs(aData.y), -0.015 + 0.02725 * abs(aData.y), 0.04874 * aData.y);
    nn = normalize(vec3(0.0599, 0.998, -0.45 * aData.y));
  }
  q.z *= 0.6 + 0.85 * fract(aMisc.x * 9.13);
  float tw = (fract(aMisc.x * 4.71) - 0.5) * 2.4 * q.x, ct = cos(tw), st = sin(tw);
  q.yz = vec2(q.y * ct - q.z * st, q.y * st + q.z * ct);
  nn.yz = vec2(nn.y * ct - nn.z * st, nn.y * st + nn.z * ct);
  q.y += 0.55 * (fract(aMisc.x * 2.37) - 0.4) * q.x * q.x;
  q.y += abs(q.z) * (0.2 + 1.1 * fract(aMisc.x * 3.31));
  q.z += 0.14 * (fract(aMisc.x * 6.13) - 0.5) * sin(q.x * 5.0 + aMisc.x * 23.0);
  float tip_ = max(q.x - 0.1, 0.0);
  q.y += (fract(aMisc.x * 8.71) - 0.45) * 2.6 * tip_ * tip_ * tip_ * 4.0;
  vec3 p = aAt.xyz + qrot(aQuat, q * aAt.w * lens * sqrt(saturate(1.0 + min(aMisc.y, 0.0))));
  vWorld = p; vN = qrot(aQuat, nn); vData = aData;
  vMisc = vec4(aMisc.x, max(aMisc.y, 0.0), 1.0, 0.92);
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

  const SPLINTER_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aData;
layout(location = 3) in vec4 aAt;
layout(location = 4) in vec4 aQuat;
layout(location = 5) in vec4 aMisc;
out vec3 vWorld, vN, vData;
flat out vec4 vMisc;
void main(){
  vec3 p = aAt.xyz + qrot(aQuat, vec3(aPos.x * aAt.w, aPos.yz * aMisc.x));
  vWorld = p; vN = qrot(aQuat, normalize(vec3(aNor.x / max(aAt.w, 1e-3), aNor.yz / max(aMisc.x, 1e-4)))); vData = aData; vMisc = aMisc;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;
  const SPLINTER_FS = COMMON + `
in vec3 vWorld, vN, vData;
flat in vec4 vMisc;
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vWorld), n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float fibre = vnoise(vec3(vData.x * 5.0, (vData.y + vData.z) * 9.0, vMisc.z * 37.0));
  vec3 alb = mix(vec3(0.17, 0.14, 0.064), vec3(0.46, 0.39, 0.2), fibre * 0.8 + 0.2 * vMisc.y);
  alb *= 1.0 - 0.35 * smoothstep(0.7, 0.9, vnoise(vec3(vData.x * 40.0, vData.y * 3.0, vMisc.z * 11.0)));
  if (vMisc.w > 0.5 && vData.z < 0.5) alb = vec3(0.07, 0.15, 0.04) * (0.8 + 0.5 * fibre);
  float sh = fxSunShadow(vWorld + n * 0.01, n);
  vec3 col = fxWorldLight(Surface(alb, n, 0.5, 0.55, 1.0, 0.0), vWorld, v, sh) + fillLight(alb, n) * 1.4;
  col += alb * uWSunColor * pow(saturate(dot(-v, uMoonDir)), 3.0) * 0.12;
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const SHEET_VS = `
#include <common>
#include <noise>
#include <camera>
uniform float uTime;
uniform vec4 uSheetA[3];
uniform vec4 uSheetB[3];
out vec3 vWorld;
out vec3 vQ;
void main(){
  int q = gl_VertexID / 6, k = gl_VertexID % 6;
  int cx[6] = int[6](0, 1, 1, 0, 1, 0), cy[6] = int[6](0, 0, 1, 0, 1, 1);
  int cut = q / 640;
  float id = float(q);
  float h1 = hash11(id * 1.37), h2 = hash11(id * 2.11 + 3.0), h3 = hash11(id * 5.3 + 1.0);
  float h4 = hash11(id * 7.7 + 9.0), h5 = hash11(id * 3.1 + 4.0), h6 = hash11(id * 0.73 + 2.0);
  vec3 A = uSheetA[cut].xyz, B = uSheetB[cut].xyz;
  float str = uSheetB[cut].w;
  vec3 run = B - A, side = normalize(cross(run, vec3(0.0, 1.0, 0.0)) + 1e-4) * (h5 < 0.5 ? 1.0 : -1.0);
  float s = clamp(h6 < 0.8 ? h1 : 0.75 + 0.4 * h1, 0.0, 1.12);
  vec3 p0 = A + run * s + side * (0.02 + 0.06 * h2) + vec3(0.0, 0.012, 0.0);
  float up = (0.55 + 2.0 * h3 * h3) * (0.55 + 0.55 * str);
  vec3 vel = vec3(0.0, up, 0.0) + side * (0.2 + 1.5 * h4 * h4 * h4 + 0.4 * h2) * str + run * (h2 - 0.5) * 0.18;
  float born = uSheetA[cut].w + 0.05 * h5 * h5;
  float tau = uTime - born, life = 0.28 + 0.3 * h6;
  float a = max(tau, 0.0), b = max(tau + 1.0 / 120.0, 0.0);
  vec3 g = vec3(0.0, -9.81, 0.0);
  vec3 pa = p0 + vel * a + 0.5 * g * a * a, pb = p0 + vel * b + 0.5 * g * b * b;
  bool dead = tau + 1.0 / 120.0 < 0.0 || tau > life || pa.y < 0.004;
  vec4 ca = uViewProj * vec4(pa, 1.0), cb = uViewProj * vec4(pb, 1.0), cu = uViewProj * vec4(pa + vec3(0.0, 0.01, 0.0), 1.0);
  if (dead || ca.w < 0.1 || cb.w < 0.1){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vWorld = pa; vQ = vec3(0.0); return; }
  vec2 sa = ca.xy / ca.w * 0.5 * uViewport, sb = cb.xy / cb.w * 0.5 * uViewport;
  float ppm = length(cu.xy / cu.w * 0.5 * uViewport - sa) * 100.0;
  float rad = (0.0004 + 0.0021 * h4 * h4 * h4 * h4) * ppm, half_ = max(rad, 0.55);
  vec2 d = sb - sa;
  float len = length(d);
  vec2 ax = len > 0.3 ? d / len : vec2(0.0, 1.0), ay = vec2(-ax.y, ax.x);
  vec2 off = ax * (cy[k] == 0 ? -half_ : half_) + ay * (cx[k] == 0 ? -half_ : half_);
  vec4 c = cy[k] == 0 ? ca : cb;
  c.xy += off / (0.5 * uViewport) * c.w;
  gl_Position = c;
  vWorld = cy[k] == 0 ? pa : pb;
  float fade = smoothstep(0.0, 0.02, tau + 1.0 / 120.0) * (1.0 - smoothstep(0.6 * life, life, tau));
  float cover = min(rad / half_, 1.0) * clamp(2.2 * half_ / (len + 2.0 * half_), 0.28, 1.0);
  vQ = vec3(float(cx[k]) * 2.0 - 1.0, float(cy[k]), cover * fade * (0.3 + 0.7 * smoothstep(0.6, 4.0, len)));
}`;
  const SHEET_FS = `
#include <common>
#include <noise>
#include <scenedepth>
uniform vec3 uMoonDir;
in vec3 vWorld, vQ;
out vec4 o;
void main(){
  float a = vQ.z * (1.0 - smoothstep(0.55, 1.0, abs(vQ.x)));
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  a *= saturate((sd - length(vWorld - uCamPos)) / 0.05 + 0.5);
  if (a <= 0.003) discard;
  vec3 v = normalize(uCamPos - vWorld);
  float back = pow(saturate(dot(-v, uMoonDir)), 6.0);
  a *= smoothstep(0.0, 0.25, vQ.y) * (1.0 - smoothstep(0.75, 1.0, vQ.y)) * 1.35;
  vec3 col = vec3(0.06, 0.1, 0.19) + vec3(0.44, 0.58, 0.9) * back * 0.55;
  o = vec4(col * a, a * 0.75);
}`;

  const CAP_VS = VCOMMON + SPLINTER_LINE + `
uniform vec4 uCapAxis;
uniform vec4 uCapInfo;
out vec3 vWorld, vN;
out vec3 vRing;
out vec2 vLocal;
void main(){
  if (gl_VertexID >= 600){
    int j = (gl_VertexID - 600) / 6, k = (gl_VertexID - 600) % 6;
    int cut = int(uCapInfo.x + 0.5);
    float side = uCapInfo.y;
    vec3 h = hashI3(ivec3(j, cut * 7 + int(side), 91));
    float far_ = cut == 1 ? ${CUT_FAR[0].toFixed(4)} : cut == 2 ? ${CUT_FAR[1].toFixed(4)} : ${CUT_FAR[2].toFixed(4)};
    float a = far_ + (j < 3 ? (float(j) - 1.0) * 0.34 + (h.x - 0.5) * 0.12 : j < 15 ? (h.x - 0.5) * 2.1 : (float(j - 15) + h.x * 1.7) / 25.0 * TAU);
    float near_ = exp(-sq(atan(sin(a - far_), cos(a - far_)) / 0.8));
    float len_ = (j < 3 ? (j == 1 ? 0.05 + 0.02 * h.y : 0.02 + 0.025 * h.y) : j < 15 ? 0.008 + 0.03 * near_ * h.y + 0.008 * h.z : h.z < 0.55 ? 0.0 : 0.004 + 0.014 * h.y * h.y) * (side > 0.5 ? 0.75 : 1.0);
    float wide = j < 15 ? (0.06 + 0.1 * h.z) * (0.6 + 0.6 * near_) * (j < 3 ? 2.4 : 1.0) : h.z < 0.55 ? 0.0 : 0.018 + 0.03 * h.z;
    int lv = k == 2 || k == 4 ? 1 : k == 5 ? 2 : 0;
    float da = k == 0 || k == 3 ? -wide : k == 1 ? wide : k == 5 ? -wide * 0.15 : wide * 0.3;
    float aa = a + da;
    vec3 axis = normalize(uCapAxis.xyz);
    vec3 U = normalize(cross(axis, vec3(0.0, 0.0, 1.0))), V = cross(axis, U);
    vec3 radial = U * cos(aa) + V * sin(aa);
    vec3 n = vec3(${GREAT.axis.map((x) => x.toFixed(5)).join(', ')});
    vec3 e = radial * 0.97 * uCapAxis.w;
    vec3 p = uCutPivot[cut].xyz + e - axis * dot(e, n) / dot(axis, n) + axis * splinterLine(a, float(cut) * 2.1) * (uCapAxis.w / 0.08);
    float up = lv == 0 ? -0.006 : lv == 1 ? len_ * 0.55 : len_;
    p += axis * up * (side > 0.5 ? -1.0 : 1.0) + radial * up * up * (0.6 + 1.6 * h.y);
    vec3 nn = radial;
    if (side > 0.5){
      vec4 q = uCutQuat[cut];
      p = uCutPos[cut] + qrot(q, p - uCutPivot[cut].xyz) + sway(uCutPivot[cut].w, 7.3 + float(cut - 1) * 13.1) * uSwayW[cut - 1];
      nn = qrot(q, nn);
    } else p += sway(uCutPivot[cut].w, 7.3 + float(cut - 1) * 13.1);
    vWorld = p; vN = nn;
    vRing = vec3(3.0, a, float(lv) * 0.5);
    vLocal = vec2(h.y, h.z);
    gl_Position = uViewProj * vec4(p, 1.0);
    return;
  }
  int seg = gl_VertexID / 15, k = gl_VertexID % 15;
  int ri[15] = int[15](0, 0, 1, 0, 1, 1,   1, 1, 2, 1, 2, 2,   2, 2, 3);
  int ai[15] = int[15](0, 1, 1, 0, 1, 0,   0, 1, 1, 0, 1, 0,   0, 1, 0);
  int region = k < 6 ? 0 : k < 12 ? 1 : 2;
  float a = float(seg + ai[k]) / 40.0 * TAU;
  int r_ = ri[k];
  int cut = int(uCapInfo.x + 0.5);
  float side = uCapInfo.y;
  float wall = 0.76 + 0.052 * sin(a + float(cut) * 2.3) + 0.022 * sin(a * 3.0 + float(cut) * 5.1);
  float rr = r_ == 0 ? 1.0 : r_ == 1 ? wall : r_ == 2 ? wall - 0.035 : 0.0;
  vec3 axis = normalize(uCapAxis.xyz);
  vec3 U = normalize(cross(axis, vec3(0.0, 0.0, 1.0))), V = cross(axis, U);
  vec3 radial = U * cos(a) + V * sin(a);
  vec3 e = radial * rr * uCapAxis.w;
  vec3 n = vec3(${GREAT.axis.map((x) => x.toFixed(5)).join(', ')});
  vec3 p = uCutPivot[cut].xyz + e - axis * dot(e, n) / dot(axis, n);
  float depth = r_ >= 2 ? 1.0 : 0.0;
  if (r_ >= 2) p += axis * (side > 0.5 ? 0.055 : -0.055);
  else p += axis * splinterLine(a, float(cut) * 2.1) * (uCapAxis.w / 0.08);
  vec3 nn = region == 0 ? n : region == 1 ? -radial : axis;
  if (side > 0.5){
    vec4 q = uCutQuat[cut];
    p = uCutPos[cut] + qrot(q, p - uCutPivot[cut].xyz) + sway(uCutPivot[cut].w, 7.3 + float(cut - 1) * 13.1) * uSwayW[cut - 1];
    nn = qrot(q, region == 1 ? nn : -nn);
  } else p += sway(uCutPivot[cut].w, 7.3 + float(cut - 1) * 13.1);
  vWorld = p; vN = nn;
  vRing = vec3(float(region), a, region == 0 ? 0.0 : region == 1 ? depth : 1.0);
  vLocal = vec2(cos(a), sin(a)) * rr;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;
  const CAP_FS = COMMON + `
uniform vec4 uCapInfo;
in vec3 vWorld, vN, vRing;
in vec2 vLocal;
out vec4 o;
void main(){
  int cut = int(uCapInfo.x + 0.5), region = int(vRing.x + 0.5);
  float r = length(vLocal), a = vRing.y, seed = float(cut) * 7.7 + uCapInfo.y * 3.1;
  vec3 alb;
  float rough = 0.45, ao = 1.0;
  if (region == 3){
    bool back = dot(vN, uCamPos - vWorld) > 0.0;
    alb = back ? vec3(0.055, 0.09, 0.022) : vec3(0.27, 0.215, 0.11) * (0.45 + 1.1 * vnoise(vec3(vRing.y * 160.0, vRing.z * 2.0, seed)));
    alb *= 0.55 + 0.45 * vRing.z;
    rough = 0.6;
  } else if (region == 0){
    vec2 q = vLocal * vec2(46.0);
    vec2 id = floor(q), h = hash22(id + seed);
    float dots = smoothstep(0.3, 0.12, length(fract(q) - 0.5 - (h - 0.5) * 0.5)) * step(0.25, h.x + (r - 0.8) * 2.5);
    alb = vec3(0.5, 0.42, 0.23) * (0.82 + 0.36 * vnoise2(vLocal * 9.0 + seed)) * (0.66 + 0.68 * vnoise2(vec2(cos(a), sin(a)) * 1.6 + seed * 2.0));
    alb = mix(alb, vec3(0.13, 0.085, 0.032), dots * 0.7);
    alb *= 0.85 + 0.3 * vnoise(vec3(a * 40.0, r * 6.0, seed));
    vec2 ca = vec2(cos(a), sin(a));
    alb *= 0.66 + 0.42 * smoothstep(0.3, 0.72, vnoise2(ca * 2.3 + seed)) + 0.14 * vnoise2(ca * 9.0 - seed);
    alb = mix(alb, vec3(0.07, 0.048, 0.018), smoothstep(0.62, 0.85, vnoise2(vLocal * 5.0 + seed * 3.0)) * 0.7);
    if (r > 0.93 + 0.05 * vnoise2(ca * 6.0 + seed)) alb = vec3(0.05, 0.095, 0.022) * (0.6 + 0.8 * vnoise(vec3(a * 30.0, 1.0, seed)));
  } else if (region == 1){
    float streak = vnoise(vec3(a * 70.0, vRing.z * 3.0, seed));
    alb = vec3(0.33, 0.27, 0.14) * (0.55 + 0.75 * streak) * (0.85 + 0.3 * vnoise(vec3(a * 190.0, vRing.z * 11.0, seed + 2.0)));
    ao = 1.0 - 0.82 * smoothstep(0.0, 0.9, vRing.z);
    rough = 0.55;
  } else {
    alb = vec3(0.2, 0.165, 0.085) * (0.6 + 0.7 * vnoise2(vLocal * 13.0 + seed)) * (0.75 + 0.25 * r);
    ao = 0.2 + 0.12 * (1.0 - r);
    rough = 0.8;
  }
  vec3 n = normalize(vN), v = normalize(uCamPos - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  n = normalize(n + 0.12 * (vec3(vnoise(vWorld * 260.0), vnoise(vWorld * 260.0 + 7.0), vnoise(vWorld * 260.0 + 13.0)) - 0.5));
  float sh = fxSunShadow(vWorld, n) * ao;
  vec3 col = fxWorldLight(Surface(alb, n, 0.5, rough, ao, 0.0), vWorld, v, sh) + fillLight(alb, n) * 2.0 * ao;
  if (region == 0) col += alb * uWAmbSky * 1.6;
  if (region == 3) col += vec3(0.5, 0.41, 0.22) * uWSunColor * pow(saturate(dot(-v, uMoonDir)), 4.0) * (0.3 + 0.7 * vRing.z) * 0.32;
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;

  const SWORD_VS = VCOMMON + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aData;
uniform mat4 uModel;
uniform float uBend;
uniform mat4 uModelNext;
out vec3 vWorld, vN, vLocal, vData;
out float vSweep;
void main(){
  vec3 p = aPos, n = aNor;
  float s = clamp((aPos.y - ${BASE.toFixed(6)}) / ${LB.toFixed(6)}, 0.0, 1.0);
  float d = s - 0.5;
  p.z += uBend * (-0.61 + 8.7 * d * d - 9.0 * d * d * d * d) / ${SC.toFixed(4)};
  float slope = s > 0.0 && s < 1.0 ? uBend * (17.4 * d - 36.0 * d * d * d) / ${(LB * SC).toFixed(6)} : 0.0;
  n.y -= slope * n.z;
  vec4 w = uModel * vec4(p, 1.0);
  vWorld = w.xyz; vN = mat3(uModel) * n; vLocal = aPos; vData = aData;
  gl_Position = uViewProj * w;
  vec4 w1 = uViewProj * (uModelNext * vec4(p, 1.0));
  vSweep = length((w1.xy / max(w1.w, 0.1) - gl_Position.xy / max(gl_Position.w, 0.1)) * uViewport);
}`;
  const SWORD_DEPTH_FS = `
in vec3 vWorld, vN, vLocal, vData;
void main(){}`;
  const SWORD_FS = COMMON + `
uniform mat4 uModel;
uniform vec3 uSilk;
uniform vec3 uSteelMoon;
uniform float uGleam;
uniform float uRun;
uniform vec3 uRunGlint;
uniform vec4 uNick[2];
in vec3 vWorld, vN, vLocal, vData;
in float vSweep;
out vec4 o;
float gVar = 0.0, gThin = 1.0, gMoonK = 1.0;
const vec3 KEY_DIR = normalize(vec3(-0.46, 0.45, 0.76));
vec2 guardRim(float a){
  vec2 r = vec2(${GUARD[0][1].toFixed(5)}, ${GUARD[0][2].toFixed(5)});
  ${GUARD.slice(1).map((g, i) => `r = mix(r, vec2(${g[1].toFixed(5)}, ${g[2].toFixed(5)}), saturate((a - ${GUARD[i][0].toFixed(3)}) / ${(g[0] - GUARD[i][0]).toFixed(3)}));`).join('\n  ')}
  return r;
}
vec3 env(vec3 r, float rough, float sh){
  vec3 o_ = vWorld - vec3(0.0, 1.4, -0.6);
  float b_ = dot(o_, r);
  vec3 e = normalize(o_ + r * (-b_ + sqrt(max(b_ * b_ - dot(o_, o_) + 14.0, 0.0))));
  float y = e.y, az = atan(e.x, e.z), blur = min(rough * 2.0, 1.0);
  vec2 hz = normalize(e.xz + 1e-5), mz = normalize(uSteelMoon.xz);
  float toMoon = max(dot(hz, mz), 0.0), away = max(-dot(hz, mz), 0.0);
  vec3 mist = vec3(0.05, 0.095, 0.18) + vec3(0.2, 0.33, 0.56) * pow(toMoon, 4.0) + vec3(0.05, 0.08, 0.14) * toMoon;
  float band = exp(-sq((y - 0.08) / (0.085 + rough * 0.4)));
  vec3 low = vec3(0.007, 0.012, 0.021) + vec3(0.11, 0.17, 0.3) * pow(toMoon, 20.0) * smoothstep(-0.55, -0.1, y);
  float clump = vnoise(e * 7.0 + 3.0) * 0.6 + vnoise(e * 19.0) * 0.4;
  float crown = smoothstep(0.42, 0.6, clump) * (1.0 - smoothstep(0.74, 0.96, y)) * (1.0 - blur * 0.6);
  vec3 high = mix(vec3(0.032, 0.06, 0.13), vec3(0.05, 0.095, 0.21), smoothstep(0.1, 0.8, y));
  high = mix(high, vec3(0.004, 0.009, 0.012), crown * smoothstep(0.08, 0.3, y));
  float over_ = smoothstep(0.12, 0.35, y) * (1.0 - 0.6 * blur) * (0.4 + 0.6 * gThin);
  float tops = smoothstep(0.66, 0.73, vnoise(vec3(e.x * 9.0 + y * 4.0, y * 1.3, e.z * 9.0 - y * 3.0)));
  float lf1 = vnoise(vec3((e.x + e.y * 0.7) * 34.0, (e.x * 0.7 - e.y) * 7.0, e.z * 21.0));
  float lf2 = vnoise(vec3((e.z - e.y * 0.8) * 31.0, (e.z * 0.8 + e.y) * 6.5, e.x * 23.0 + 9.0));
  float leaf = smoothstep(0.69 - blur * 0.1, 0.76 + blur * 0.1, max(lf1, lf2)) * smoothstep(0.35, 0.6, clump);
  high = mix(high, vec3(0.004, 0.016, 0.012), max(tops * 0.85, leaf) * over_);
  vec3 c = mix(low, high, smoothstep(-0.028, 0.01, y)) + mist * band * 1.15;
  float st = vnoise(e * vec3(15.0, 1.1, 15.0)) * 0.66 + mix(0.5, vnoise(e * vec3(43.0, 2.6, 43.0) + 5.0), gThin) * 0.34;
  float upright = (1.0 - smoothstep(0.5, 0.85, y)) * smoothstep(-0.34, -0.13, y);
  float stems = smoothstep(0.615 - blur * 0.05, 0.66 + blur * 0.12, st) * upright;
  c = mix(c, vec3(0.006, 0.012, 0.017) + mist * 0.14 * band, stems * (1.0 - 0.7 * blur) * (1.0 - away));
  float lit = smoothstep(0.47, 0.64, st + 0.25 * (clump - 0.5));
  vec3 back = mix(vec3(0.006, 0.013, 0.019), vec3(0.11, 0.2, 0.2), lit) + mist * band * 0.3;
  c = mix(c, back, away * upright * (0.88 - 0.5 * blur));
  float mu = max(dot(r, uSteelMoon), 0.0);
  float p0 = mix(3000.0, 90.0, blur), p1 = min(p0, 2.0 / max(gVar, 1e-4));
  c += vec3(1.0, 1.26, 1.78) * gMoonK * (sh * (pow(mu, p1) * mix(uRun >= 0.0 ? 7.0 : 24.0, 1.6, blur) * ((p1 + 1.0) / (p0 + 1.0)) + pow(mu, 36.0) * 0.2) + uGleam * pow(mu, 22.0) * 0.3);
  return c;
}
void main(){
  if (uCamPos.y < 0.0 && vWorld.y < 0.0) discard;
  int part = int(vData.x + 0.5);
  vec3 v = normalize(uCamPos - vWorld);
  vec3 n = normalize(vN);
  vec3 alb = vec3(0.0); float rough = 0.3; vec3 f0 = vec3(0.04); float metal = 0.0, ao = 1.0;
  float run = 0.0, smear = 0.0, face = 1.0;
  float rimA = 0.0, rimSide = 1.0, rimS = 0.0, rimW = 0.01;
  float hamon = 0.0, lens_ = 0.0;
  float wetGlint = 0.0;
  float turn = length(fwidth(normalize(vN))), px = length(fwidth(vLocal));
  float fwx = fwidth(vLocal.x), fwy = fwidth(vLocal.y);
  vec3 lx = normalize(mat3(uModel) * vec3(1.0, 0.0, 0.0)), ly = normalize(mat3(uModel) * vec3(0.0, 1.0, 0.0)), lz = normalize(mat3(uModel) * vec3(0.0, 0.0, 1.0));
  if (part == 0){
    float s = vData.y, x = vLocal.x, y = vLocal.y, xr = vData.z;
    float a = abs(xr), sx = xr < 0.0 ? -1.0 : 1.0, fw = max(fwidth(xr), 0.01);
    rimA = a; rimSide = sx; rimS = s; rimW = fw;
    metal = 1.0;
    gMoonK = mix(1.0, (0.14 + 0.8 * exp(-sq((s - 0.66) / 0.22))) * (sx > 0.0 ? 1.0 : 0.22) * (0.45 + 0.55 * smoothstep(0.62, 0.18, a)), uGleam);
    gMoonK *= mix(1.0, 0.18 + 0.82 * exp(-sq((s - uRunGlint.x) / 0.09)), saturate(uRunGlint.z) * step(0.0, -uRun));
    float inBevel = smoothstep(0.66 - fw, 0.66 + fw, a);
    run = uRunGlint.z * exp(-sq((s - uRunGlint.x) / 0.07)) * (sx == uRunGlint.y ? 1.0 : 0.2) * (1.0 - 0.7 * inBevel);
    smear = smoothstep(1.2, 3.5, vSweep * fw);
    float tx = mix(0.36, 0.5, inBevel) * smoothstep(0.0, fw * 1.6, a) * (1.0 - 0.8 * smear);
    float fuller = smoothstep(0.08, 0.17 + fw, a) * (1.0 - smoothstep(0.22 - fw, 0.33, a)) * (1.0 - smoothstep(0.66, 0.82, s)) * (1.0 - smear);
    tx = mix(tx, 0.08, fuller * saturate(1.6 - 5.0 * fw));
    face = dot(n, lz) < 0.0 ? -1.0 : 1.0;
    n = normalize(mix(lz * face + lx * sx * tx, lx * sx + lz * face * 0.35, smoothstep(0.965 - fw, 1.0, a) * (1.0 - smear)));
    float ridge = 1.0 - smoothstep(0.0, 2.0 * fw, a), foot = 1.0 - smoothstep(fw, 2.5 * fw, abs(a - 0.66));
    turn = mix(max(0.2 * max(ridge, foot), 0.8 * smoothstep(0.965 - 2.0 * fw, 0.965 - fw, a)), 0.24, smear);
    float wide_ = saturate(1.5 - 5.0 * fw);
    n = normalize(n + lx * (vnoise(vec3(y * 9.0, face, 3.0)) - 0.5) * 0.22 * wide_ * (1.0 - smoothstep(0.0, fw * 2.0, a)) * (1.0 - smear));
    float tw = 0.34 * (s - 0.5) + 0.012 * sin(s * 13.0 + 1.3) + (vnoise(vec3(s * 21.0, face, 17.0)) - 0.5) * 0.03;
    n = n * cos(tw) + cross(ly, n) * sin(tw) + ly * dot(ly, n) * (1.0 - cos(tw));
    n = normalize(n + ly * ((vnoise(vec3(y * 23.0, sx, 29.0)) - 0.5) * 0.03
      + (vnoise(vec3(y * 71.0, sx, 31.0)) - 0.5) * 0.012 * saturate(1.2 - 4.0 * fwidth(y * 71.0))));
    float grind = (vnoise(vec3(x * 2600.0, y * 14.0, 1.0)) - 0.5) * saturate(1.5 - fwidth(x * 2600.0));
    n = normalize(n + lx * grind * 0.05 + ly * (vnoise(vec3(x * 40.0, y * 9.0, 5.0)) - 0.5) * 0.014);
    float mott = vnoise(vec3(x * 90.0, y * 16.0, 4.0));
    f0 = vec3(0.58, 0.595, 0.62) * (0.88 + 0.18 * mott);
    rough = 0.05 + 0.035 * mott + 0.07 * smoothstep(0.55, 0.85, vnoise(vec3(x * 55.0, y * 6.0, 21.0))) + 0.035 * inBevel;
    float fold = sin(y * 150.0 + 9.0 * vnoise(vec3(x * 110.0, y * 14.0, 7.0)) + x * 500.0);
    f0 *= 1.0 + (uRun >= 0.0 ? 0.1 : 0.045) * fold * (1.0 - inBevel) * saturate(1.5 - 2.4 * fwidth(x * 500.0));
    {
      float hl = 0.5 + 0.1 * (vnoise(vec3(y * 46.0, sx, 9.0)) - 0.5) + 0.05 * (vnoise(vec3(y * 170.0, sx, 11.0)) - 0.5);
      float nioi = exp(-sq((a - hl) / (0.022 + fw))) * (0.6 + 0.4 * vnoise(vec3(x * 900.0, y * 260.0, 13.0)));
      if (uRun >= 0.0){
        f0 = mix(f0, vec3(0.67, 0.69, 0.73), 0.45 * smoothstep(hl - fw, hl + fw, a) * (1.0 - inBevel));
        hamon = exp(-sq((a - hl) / (0.012 + 0.8 * fw))) * (0.5 + 0.5 * vnoise(vec3(x * 900.0, y * 260.0, 13.0)));
        f0 = mix(f0, vec3(0.88, 0.9, 0.95), 0.7 * hamon);
      } else f0 = mix(f0, vec3(0.66, 0.68, 0.72), 0.7 * (1.0 - smear) * saturate(1.6 - 7.0 * fw) * (0.22 * smoothstep(hl - fw, hl + fw, a) * (1.0 - inBevel) + 0.45 * nioi));
      rough += 0.05 * smoothstep(hl - fw, hl + fw, a) * (1.0 - inBevel) + 0.14 * nioi;
    }
    float burr = 0.0;
    for (int i = 0; i < 4; i++){
      vec2 nk = i == 0 ? uNick[0].xy : i == 1 ? uNick[0].zw : i == 2 ? uNick[1].xy : uNick[1].zw;
      if (nk.y == 0.0 || sx != nk.y) continue;
      burr = max(burr, exp(-sq((s - nk.x) / 0.0055)) * smoothstep(0.78, 0.97, a));
    }
    rough = mix(rough, 0.4, burr);
    f0 = mix(f0, vec3(0.74, 0.75, 0.77), burr * 0.6);
    n = normalize(n + burr * (lx * (vnoise(vec3(y * 900.0, sx, 2.0)) - 0.5) + ly * (vnoise(vec3(y * 1100.0, sx, 7.0)) - 0.5)) * 1.2);
    vec2 bq = vec2(x, y) / 0.0046, bi = floor(bq);
    vec2 h = hash22(bi + 17.0);
    if (h.x < 0.026 && a < 0.62){
      vec2 off = bq - bi - 0.5 - (vec2(hash12(bi + 3.0), h.y) - 0.5) * 0.4;
      float br = 0.12 + 0.24 * h.y * h.y * h.y, d = length(off) / br;
      float aab = 0.5 * (fwx + fwy) / (0.0046 * br);
      float bead = (1.0 - smoothstep(0.8 - aab, 1.0 + aab, d)) * saturate(2.4 - fwy / 0.0011) * (1.0 - smear);
      if (bead > 0.0){
        vec3 dome = normalize(lz * face * sqrt(max(1.0 - d * d * 0.8, 0.05)) + (lx * off.x + ly * off.y) / br);
        n = normalize(mix(n, dome, bead * 0.3));
        rough = mix(rough, 0.08, bead);
        vec2 g_ = normalize(vec2(dot(uSteelMoon, lx), dot(uSteelMoon, ly)) + 1e-4), o_ = off / br;
        wetGlint = max(wetGlint, bead * exp(-dot(o_ - g_ * 0.45, o_ - g_ * 0.45) / 0.055));
        f0 *= 1.0 - 0.12 * bead * smoothstep(0.2, 0.9, dot(o_, -g_)) * smoothstep(0.4, 0.9, d);
      }
    }
    if (uRun >= 0.0 && a < 0.92){
      for (int i = 0; i < 2; i++){
        if (i == 0 && uRun > ${DRIP.t.toFixed(3)}) continue;
        float x0 = i == 0 ? mix(-0.0088, ${DRIP.x.toFixed(5)}, smoothstep(${(DRIP.t - 0.45).toFixed(3)}, ${DRIP.t.toFixed(3)}, uRun)) : 0.0079, r = i == 0 ? 0.0052 : 0.0036;
        float y0 = ${BASE.toFixed(6)} + (i == 0 ? 0.69 : 0.45) * ${LB.toFixed(6)};
        float yr = y0 - (i == 0 ? 0.022 * uRun + 0.03 * uRun * uRun : 0.014 * uRun);
        float wob = 0.0008 * sin(y * 170.0 + float(i) * 2.0);
        vec2 off = vec2(x - x0 - wob, (y - yr) / (y > yr ? 2.1 : 1.0));
        float d = length(off) / r, aaD = 0.5 * (fwx + fwy) / r + 0.08;
        float bead = 1.0 - smoothstep(1.0 - aaD, 1.0 + aaD, d);
        float track = step(yr, y) * step(y, y0) * (1.0 - smoothstep(r * 0.3, r * 0.55, abs(x - x0 - wob)));
        rough = mix(rough, 0.035, track);
        f0 *= 1.0 - 0.1 * track;
        float cell = floor(y / 0.012), hc = hash12(vec2(cell, float(i) + 5.0)), cyc = (cell + 0.3 + 0.4 * hc) * 0.012;
        if (cyc > yr + 0.009 && cyc < y0){
          vec2 cf = vec2(x - x0 - 0.0008 * sin(cyc * 170.0 + float(i) * 2.0) - (hc - 0.5) * 0.0022, y - cyc) / (0.0006 + 0.0008 * hc);
          float cr = (1.0 - smoothstep(0.7, 1.1, length(cf))) * saturate(2.4 - fwy / 0.0011);
          if (cr > 0.0){ n = normalize(mix(n, normalize(lz * face * 0.7 + lx * cf.x + ly * cf.y), cr * 0.55)); rough = mix(rough, 0.04, cr); }
        }
        if (bead > 0.0){
          vec3 dome = normalize(lz * face * sqrt(max(1.0 - d * d * 0.82, 0.05)) + (lx * off.x + ly * off.y) / r);
          n = normalize(mix(n, dome, bead * 0.42));
          rough = mix(rough, 0.05, bead);
          vec2 g_ = normalize(vec2(dot(uSteelMoon, lx), dot(uSteelMoon, ly)) + 1e-4), o_ = off / r;
          wetGlint = max(wetGlint, bead * exp(-dot(o_ - g_ * 0.45, o_ - g_ * 0.45) / 0.05));
          f0 *= 1.0 - 0.18 * bead * smoothstep(0.2, 0.9, dot(o_, -g_)) * smoothstep(0.4, 0.9, d);
          f0 *= 1.0 - 0.6 * bead * smoothstep(0.62, 0.95, d);
          lens_ = max(lens_, bead * exp(-dot(o_ + g_ * 0.42, o_ + g_ * 0.42) / 0.09));
        }
      }
    }
  } else if (part == 4){
    metal = 1.0;
    float grime = mix(0.5, vnoise(vLocal * 150.0) * 0.7 + vnoise(vLocal * 520.0) * 0.3, saturate(1.5 - 600.0 * px));
    f0 = mix(vec3(0.27, 0.19, 0.095), vec3(0.15, 0.107, 0.056), smoothstep(0.3, 0.75, grime));
    f0 *= 0.55 + 0.45 * smoothstep(0.004, 0.022, vData.z);
    float lips = max(1.0 - smoothstep(0.0006, 0.002, abs(vData.z - 0.0045)), 1.0 - smoothstep(0.0006, 0.002, abs(vData.z - 0.0335)));
    f0 = mix(f0, vec3(0.48, 0.36, 0.2), lips * 0.55);
    rough = 0.24 + 0.1 * grime;
    float chase = max(1.0 - smoothstep(0.0004, 0.0004 + fwy, abs(vData.z - 0.0125)), 1.0 - smoothstep(0.0004, 0.0004 + fwy, abs(vData.z - 0.0245))) * saturate(1.5 - 900.0 * px);
    f0 *= 1.0 - 0.55 * chase;
    rough = mix(rough, 0.42, chase);
    float th_ = atan(vLocal.z * 3.0, vLocal.x);
    float scroll = abs(vnoise(vec3(th_ * 6.0, vData.z * 420.0, 2.0)) - 0.5);
    float cut_ = (1.0 - smoothstep(0.02, 0.07, scroll)) * step(0.014, vData.z) * step(vData.z, 0.023) * saturate(1.5 - 700.0 * px);
    f0 *= 1.0 - 0.45 * cut_;
    rough = mix(rough, 0.45, cut_);
  } else if (part == 1 || part == 3){
    metal = 1.0;
    float grime = vnoise(vLocal * 55.0 + 3.0) * 0.7 + mix(0.5, vnoise(vLocal * 190.0), saturate(1.5 - 330.0 * px)) * 0.3;
    float rub = smoothstep(0.55, 0.85, vnoise(vLocal * 60.0 + 11.0));
    f0 = mix(vec3(0.3, 0.215, 0.105), vec3(0.17, 0.122, 0.065), smoothstep(0.3, 0.7, grime));
    f0 = mix(f0, vec3(0.055, 0.085, 0.07), smoothstep(0.7, 0.9, vnoise(vLocal * 70.0 + 9.0)) * 0.5);
    f0 = mix(f0, vec3(0.46, 0.35, 0.19), rub * 0.4);
    rough = 0.25 + 0.16 * grime;
    float aa = max(fwy, 1e-4);
    if (part == 1){
      float a = abs(vLocal.x) / ${GUARD_W.toFixed(4)};
      vec2 rim = guardRim(a);
      float d = min(rim.x - vLocal.y, vLocal.y - rim.y);
      f0 = mix(f0, vec3(0.48, 0.36, 0.2), (1.0 - smoothstep(0.0009, 0.0024, d)) * 0.5);
      f0 *= 1.0 - 0.5 * (1.0 - smoothstep(0.00045, 0.00045 + aa, abs(d - 0.0046))) * step(a, 0.93);
    } else {
      f0 = mix(f0, vec3(0.48, 0.36, 0.2), (1.0 - smoothstep(0.001, 0.004, abs(vLocal.y + 0.222))) * 0.45);
      f0 *= 1.0 - 0.5 * max(1.0 - smoothstep(0.0005, 0.0005 + aa, abs(vLocal.y + 0.2105)), 1.0 - smoothstep(0.0005, 0.0005 + aa, abs(vLocal.y + 0.2262)));
    }
    n = normalize(n + (vec3(vnoise(vLocal * 260.0), vnoise(vLocal * 260.0 + 7.0), vnoise(vLocal * 260.0 + 13.0)) - 0.5) * 0.04 * saturate(1.5 - 520.0 * px));
  } else {
    float th = vData.y * TAU, y = vData.z;
    float a = th / TAU * 6.0 + y * 46.0, b = th / TAU * 6.0 - y * 46.0;
    float fa = 46.0 * px, far = saturate(2.0 * fa - 0.5);
    float wa = smoothstep(0.28 - fa, 0.4 + fa, abs(fract(a) - 0.5)), wb = smoothstep(0.28 - fa, 0.4 + fa, abs(fract(b) - 0.5));
    float cord = mix(max(wa, wb), 0.7, far);
    vec3 skin = vec3(0.062, 0.056, 0.048) * (0.6 + 0.8 * mix(0.5, vnoise(vLocal * 800.0), saturate(1.5 - 1600.0 * px)));
    alb = mix(skin, uSilk, cord);
    rough = mix(0.62, 0.78, cord);
    ao = 0.6 + 0.4 * cord;
    float da = sign(fract(a) - 0.5) * wa, db = sign(fract(b) - 0.5) * wb;
    n = normalize(n + (lx * (da + db) * 0.11 + ly * (da - db) * 0.26) * (1.0 - far));
  }
  if (dot(n, v) < 0.02) n = normalize(n + v * (0.02 - dot(n, v)) * 1.05);
  rough = max(rough, min(0.5, turn * 0.55));
  float sh = fxSunShadow(vWorld, n);
  gVar = turn * turn; gThin = saturate(1.5 - 300.0 * px) * (1.0 - smoothstep(1.0, 4.0, vSweep * 0.25));
  vec3 col = vec3(0.0);
  if (metal > 0.5){
    float NoV = max(dot(n, v), 1e-3);
    vec3 F = f0 + (1.0 - f0) * pow(1.0 - NoV, 5.0) * 0.55;
    vec3 r = reflect(-v, n);
    float shm = mix(0.25, 1.0, sh);
    if (part == 0){
      float spread = 0.006 + rough * 0.06;
      vec3 r1 = reflect(-v, normalize(mix(n + lx * spread, lz * face + lx * 0.3, smear)));
      vec3 r2 = reflect(-v, normalize(mix(n - lx * spread, lz * face - lx * 0.3, smear)));
      col = (env(r, rough, shm) * 0.5 * (1.0 - smear) + (env(r1, rough, shm) + env(r2, rough, shm)) * (0.25 + 0.25 * smear)) * F;
      col += vec3(0.1, 0.14, 0.23) * uGleam * (rimSide > 0.0 ? 1.0 : 0.3) * (0.3 + 0.7 * smoothstep(0.1, 0.6, rimA))
        * (0.1 + 0.9 * exp(-sq((rimS - 0.68) / 0.24))) * (0.75 + 0.5 * vnoise(vec3(rimS * 23.0, rimSide, 1.0)));
      float lk = clamp(dot(lx * rimSide, KEY_DIR) * 3.0 + 0.25 * sin(rimS * 7.0 + 1.0), -1.0, 1.0);
      float pass_ = vnoise(vec3(rimS * 5.5 + (rimSide > 0.0 ? 0.0 : 3.7), rimSide * 5.0, 2.0));
      col *= mix(1.0, max(0.14, 1.0 + 1.05 * lk * (1.0 - 0.6 * smoothstep(0.62, 0.7, rimA))) * (0.55 + 0.9 * smoothstep(0.2, 0.85, pass_)), 1.0 - 0.8 * smear);
      col *= mix(1.0, rimSide * dot(lx, KEY_DIR) > 0.0 ? 1.25 : 0.72, (1.0 - smear) * (1.0 - smoothstep(0.6, 0.7, rimA)));
      col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.97, 1.0, 1.05), col, 0.42) * 1.15;
      float ridgeL = (1.0 - smoothstep(0.35 * rimW, 1.5 * rimW, rimA)) * (0.25 + 0.75 * smoothstep(0.15, 0.85, vnoise(vec3(rimS * 4.5, face, 5.0))));
      col += vec3(0.5, 0.57, 0.72) * 0.1 * ridgeL * min(1.0, 0.12 / rimW) * shm * (1.0 - smear);
      col += vec3(0.5, 0.6, 0.82) * 0.045 * hamon * shm;
      col *= 1.0 - 0.34 * smoothstep(0.9 - rimW, 0.985 - 0.5 * rimW, rimA) * (1.0 - smear);
    } else {
      gMoonK = 0.3;
      col = env(r, max(rough, 0.35 * uGleam), shm) * F * ao * 0.8 * (1.0 - 0.65 * uGleam);
    }
    for (int i = 0; i < 8; i++){
      vec4 C = uWPointCol[i];
      if (C.r + C.g + C.b <= 0.0) continue;
      vec3 L = uWPointPos[i].xyz - vWorld; float w = uWPointPos[i].w, d2 = max(dot(L, L), i < 2 ? 0.3 : 0.05) + w * w;
      float wide = i < 2 ? sqrt(saturate(rough * rough + w / (4.0 * sqrt(d2)))) : max(sqrt(saturate(rough * rough + w / (40.0 * sqrt(d2)))), part == 0 ? 0.14 : 0.55);
      col += shadeGGX(n, v, normalize(L), vec3(0.0), wide, f0) * C.rgb / d2 * (i < 2 ? 0.45 : part == 0 ? 0.27 * (1.0 - 0.85 * smear) : 0.022);
    }
    col += vec3(0.45, 0.58, 0.85) * wetGlint * (1.0 - smear) * mix(0.35, 1.0, sh);
    col += vec3(0.16, 0.23, 0.38) * lens_ * (1.0 - smear);
    col += f0 * vec3(0.01, 0.018, 0.033) + F * vec3(1.0, 1.26, 1.78) * run * 4.2;
    if (part == 0){
      vec3 toM = uSteelMoon - v * dot(uSteelMoon, v), side_ = lx * rimSide - v * dot(lx * rimSide, v);
      float facing = saturate(dot(normalize(side_ + 1e-5), normalize(toM + 1e-5)));
      float back = saturate(0.35 - dot(v, uSteelMoon));
      float bw = clamp(rimW, 0.07, 0.4);
      float line = smoothstep(1.0 - 3.2 * bw, 1.0 - 1.7 * bw, rimA) * (1.0 - smoothstep(1.0 - 1.3 * bw, 1.0 - 0.1 * bw, rimA)) * min(1.0, 0.13 / bw)
        * (0.3 + 0.7 * smoothstep(0.2, 0.85, vnoise(vec3(rimS * 4.0, rimSide * 3.0, 2.0)))) * (0.45 + 0.55 * saturate(1.5 - 5.0 * rimW));
      col += vec3(0.42, 0.5, 0.68) * line * facing * facing * back * mix(0.55, 1.0, sh) * (1.0 - 0.9 * smear);
    }
  } else {
    Surface sf = Surface(alb, n, 0.5, rough, ao, 0.0);
    col = fxSunLight(sf, v, uWSunDir, uWSunColor) * sh + fxAmbient(sf, v, uWAmbSky, uWAmbGround) + fillLight(alb, n) * 2.0;
    for (int i = 0; i < 8; i++){
      vec4 C = uWPointCol[i];
      if (C.r + C.g + C.b <= 0.0) continue;
      vec3 L = uWPointPos[i].xyz - vWorld; float w = uWPointPos[i].w, d2 = max(dot(L, L), 0.12) + w * w;
      col += shadeGGX(n, v, normalize(L), alb, rough, vec3(0.04)) * C.rgb / d2 * 0.16;
    }
  }
  col /= 1.0 + 0.1 * max(col.r, max(col.g, col.b));
  if (uCamPos.y < 0.0) col *= 2.2;
  o = vec4(fxAtmos(col, uCamPos, vWorld), 1.0);
}`;
  const SWEEP_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aAS;
out vec3 vWorld;
out vec2 vAS;
void main(){ vWorld = aPos; vAS = aAS; gl_Position = uViewProj * vec4(aPos, 1.0); }`;
  const SWEEP_FS = COMMON + `
in vec3 vWorld;
in vec2 vAS;
out vec4 o;
void main(){
  vec3 col = mix(vec3(0.11, 0.17, 0.3), vec3(0.3, 0.42, 0.62), smoothstep(0.45, 1.0, vAS.y));
  o = vec4(fxAtmos(col, uCamPos, vWorld) * vAS.x, vAS.x * 0.6);
}`;

  const TASSEL_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aTan;
layout(location = 2) in vec3 aSide;
layout(location = 3) in vec4 aInfo;
out vec3 vWorld, vT;
out vec4 vInfo;
out float vCover;
void main(){
  vec4 c0 = uViewProj * vec4(aPos, 1.0), c1 = uViewProj * vec4(aPos + aSide * 0.01, 1.0);
  float pxPerM = length((c1.xy / c1.w - c0.xy / c0.w) * 0.5 * uViewport) * 100.0;
  float wide = max(aInfo.z, 0.5 / max(pxPerM, 1.0));
  vCover = min(aInfo.z / wide, 1.0);
  vec3 p = aPos + aSide * aInfo.x * wide;
  vWorld = p; vT = aTan; vInfo = aInfo;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;
  const TASSEL_FS = COMMON + `
uniform vec3 uGlowA, uGlowB, uGlowC;
in vec3 vWorld, vT;
in vec4 vInfo;
in float vCover;
out vec4 o;
void main(){
  vec3 t = normalize(vT), v = normalize(uCamPos - vWorld);
  int sw = int(vInfo.w + 0.5);
  bool knot = sw >= 10;
  if (knot) sw -= 10;
  float tid = knot ? 0.0 : floor((vInfo.w - float(sw)) / 0.009 + 0.5);
  vec3 alb = (sw == 0 ? uGlowA : sw == 1 ? uGlowB : uGlowC) * (0.65 + 0.7 * vnoise2(vec2(vInfo.x * 3.0 + float(sw), vInfo.y * 60.0)));
  alb *= knot ? 1.15 : 0.45 + 1.25 * hash11(tid * 3.7 + float(sw) * 11.0);
  if (knot) alb *= 0.6 + 0.5 * step(0.0, sin(vInfo.y * 420.0 + vInfo.x * 4.0));
  vec3 H = normalize(uWSunDir + v);
  float sh = fxSunShadow(vWorld, v);
  float spec = pow(sqrt(max(1.0 - sq(dot(t, H)), 0.0)), 60.0), diff = sqrt(max(1.0 - sq(dot(t, uWSunDir)), 0.0));
  vec3 col = uWSunColor * sh * (alb * diff * 0.24 + spec * 0.022) + alb * uWAmbSky * 1.7;
  for (int i = 0; i < 8; i++){
    vec4 C = uWPointCol[i];
    if (C.r + C.g + C.b <= 0.0) continue;
    vec3 L = uWPointPos[i].xyz - vWorld; float d2 = dot(L, L) + 0.35;
    vec3 l = normalize(L), h = normalize(l + v);
    col += min(C.rgb / d2, vec3(4.0)) * (alb * sqrt(max(1.0 - sq(dot(t, l)), 0.0)) * 0.07 + pow(sqrt(max(1.0 - sq(dot(t, h)), 0.0)), 40.0) * 0.003);
  }
  if (vCover < 0.05) discard;
  o = vec4(fxAtmos(col, uCamPos, vWorld) * vCover, vCover);
}`;

  const PAVING = `
float fxCourse(float k){ return k * 0.66 + 0.3 * (hashI3(ivec3(int(k), 1, 57)).x - 0.5); }
float fxJoint(float j, float k, float W, float off, float zm){
  vec3 h = hashI3(ivec3(int(j), int(k), 58));
  return j * W - off + (h.x - 0.5) * W * 0.62 + (h.y - 0.5) * 0.55 * zm;
}
float fxSlab(vec2 p, out vec3 id, out vec2 edgeDir){
  vec2 w = p + 0.07 * vec2(gnoise(vec3(p * 0.75, 3.0)), gnoise(vec3(p * 0.75, 8.0))) + 0.022 * vec2(gnoise(vec3(p * 3.7, 1.0)), gnoise(vec3(p * 3.7, 6.0)));
  float k = floor(w.y / 0.66);
  if (w.y < fxCourse(k)) k -= 1.0; else if (w.y >= fxCourse(k + 1.0)) k += 1.0;
  float z0 = fxCourse(k), z1 = fxCourse(k + 1.0), zm = w.y - 0.5 * (z0 + z1);
  vec3 hr = hashI3(ivec3(int(k), 3, 57));
  float W = 0.62 + 0.78 * hr.x, off = hr.y * 3.0;
  float j = floor((w.x + off) / W);
  if (w.x < fxJoint(j, k, W, off, zm)) j -= 1.0; else if (w.x >= fxJoint(j + 1.0, k, W, off, zm)) j += 1.0;
  float dx0 = w.x - fxJoint(j, k, W, off, zm), dx1 = fxJoint(j + 1.0, k, W, off, zm) - w.x, dz0 = w.y - z0, dz1 = z1 - w.y;
  float dx = min(dx0, dx1), dz = min(dz0, dz1);
  vec2 sg = vec2(dx0 < dx1 ? -1.0 : 1.0, dz0 < dz1 ? -1.0 : 1.0);
  id = hashI3(ivec3(int(j), int(k), 43));
  float R = 0.025 + 0.09 * id.y * id.y;
  vec2 a = max(vec2(R - dx, R - dz), 0.0);
  float edge; vec2 en;
  if (a.x > 0.0 && a.y > 0.0){ edge = R - length(a); en = normalize(a * sg); }
  else if (dx < dz){ edge = dx; en = vec2(sg.x, 0.0); }
  else { edge = dz; en = vec2(0.0, sg.y); }
  edgeDir = en;
  float chip = 0.011 * gnoise(vec3(p * 9.0, 1.0)) + 0.006 * gnoise(vec3(p * 31.0, 5.0)) + 0.055 * max(gnoise(vec3(p * 3.3, 12.0)) - 0.32, 0.0);
  return edge - chip - 0.004;
}
float fxPocket(vec2 q, vec2 c, float R, vec2 ax){
  vec2 d = q - c;
  d = vec2(dot(d, ax), dot(d, vec2(-ax.y, ax.x)));
  return length(d * vec2(0.66, 1.3)) - R;
}
float fxSeam(vec2 q, vec2 a, vec2 b, float w){ vec2 pa = q - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - w; }
float fxBed(vec2 p){
  if (p.x > 2.0 && p.x < 4.7 && p.y > -0.4 && p.y < 2.1){
    vec2 a = p + 0.3 * vec2(gfbm(vec3(p * 2.2, 31.0), 3), gfbm(vec3(p * 2.2, 47.0), 3));
    return min(${FEET.map((f) => `fxPocket(a, vec2(${f[0].toFixed(3)}, ${f[1].toFixed(3)}), ${f[3].toFixed(3)}, vec2(${f[4].map((v) => v.toFixed(3)).join(', ')}))`).join(', ')}) + 0.045 * gnoise(vec3(p * 12.0, 3.0)) + 0.02 * gnoise(vec3(p * 37.0, 5.0));
  }
  if (p.y > -1.7 || abs(p.x) > 4.6) return 1.0;
  vec2 q = p + 0.3 * vec2(gfbm(vec3(p * 2.2, 31.0), 3), gfbm(vec3(p * 2.2, 47.0), 3)) + 0.05 * vec2(gnoise(vec3(p * 10.0, 1.0)), gnoise(vec3(p * 10.0, 2.0)));
  float d = fxPocket(q, vec2(-1.72, -2.92), 0.29, vec2(0.87, 0.5));
  d = min(d, fxPocket(q, vec2(0.2, -3.3), 0.24, vec2(0.6, -0.8)));
  d = min(d, fxPocket(q, vec2(1.74, -2.86), 0.33, vec2(0.95, -0.31)));
  d = min(d, fxPocket(q, vec2(-2.7, -3.45), 0.3, vec2(0.8, -0.6)));
  d = min(d, fxPocket(q, vec2(2.72, -3.34), 0.24, vec2(0.7, 0.71)));
  d = min(d, fxSeam(q, vec2(-3.7, -3.95), vec2(-2.7, -3.42), 0.07));
  d = min(d, fxSeam(q, vec2(-2.7, -3.45), vec2(-1.75, -2.95), 0.045));
  d = min(d, fxSeam(q, vec2(-1.7, -2.93), vec2(-0.62, -3.55), 0.03));
  d = min(d, fxSeam(q, vec2(-0.62, -3.55), vec2(0.2, -3.3), 0.055));
  d = min(d, fxSeam(q, vec2(0.2, -3.32), vec2(0.45, -4.3), 0.07));
  d = min(d, fxSeam(q, vec2(1.74, -2.86), vec2(2.72, -3.34), 0.05));
  d = min(d, fxSeam(q, vec2(2.72, -3.34), vec2(3.6, -4.2), 0.08));
  return d + 0.045 * gnoise(vec3(p * 12.0, 3.0)) + 0.02 * gnoise(vec3(p * 37.0, 5.0));
}
float fxPaved(vec2 p){
  float d = max(abs(p.x) - 4.55, max(p.y - 6.4, -p.y - 4.15));
  d += 0.55 * gfbm(vec3(p * 0.8, 2.0), 4) + 0.2 * gfbm(vec3(p * 3.1, 6.0), 3);
  return (1.0 - smoothstep(-0.25, 0.12, d)) * smoothstep(-0.008, 0.008, fxBed(p));
}
`;

  const SPLAT = PAVING + `
float fxFace(vec2 q, vec3 id, float fw){
  vec2 r = q + id.zx * 11.0;
  float bed = gfbm(vec3(r * 2.7, 51.0), 4), h = 0.0042 * smoothstep(-0.02, 0.012 + fw * 2.0, bed) + 0.003 * smoothstep(0.15, 0.175 + fw * 2.0, bed);
  float hole = gnoise(vec3(r * 21.0, 41.0)) + 0.35 * gnoise(vec3(r * 57.0, 13.0));
  h -= 0.0042 * smoothstep(0.3, 0.5, hole) * smoothstep(-0.25, 0.2, gfbm(vec3(r * 1.7, 23.0), 2));
  h += 0.0034 * gnoise(vec3(r * 15.0, 7.0));
  h += 0.0019 * gnoise(vec3(r * 39.0, 9.0)) * saturate(1.7 - fw * 39.0);
  h += 0.0008 * gnoise(vec3(r * 97.0, 11.0)) * saturate(1.7 - fw * 97.0);
  return h;
}
Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  Surface s = fxGround(LAYER_BASE, p, ng, 1.0, dpdx, dpdy);
  float mossK = smoothstep(-0.05, 0.2, gfbm(vec3(p.xz * 0.6, 4.0), 5));
  if (mossK > 0.001) s = fxBlend(s, fxGround(LAYER_PATCH, p, ng, 0.9, dpdx, dpdy), mossK * 0.9);
  float paved = fxPaved(p.xz);
  s.albedo *= mix(vec3(1.45, 1.05, 0.66), vec3(1.0), saturate(paved + mossK * 0.6));
  if (paved > 0.001){
    vec3 id; vec2 dir;
    float d = fxSlab(p.xz, id, dir);
    vec3 q = p; q.xz += id.xy * 17.0;
    Surface c = fxGround(LAYER_PEAK, q, ng, 1.0, dpdx, dpdy);
    c.albedo *= (0.45 + 1.05 * id.z) * mix(vec3(0.9, 1.0, 1.12), vec3(1.17, 1.0, 0.84), step(0.55, id.x));
    c.albedo *= mix(vec3(1.0), vec3(1.34, 1.02, 0.72), smoothstep(0.04, 0.34, gfbm(vec3(p.xz * 1.7 + id.yz * 7.0, 12.0), 4)) * step(0.62, id.y) * 0.85);
    c.albedo *= 1.0 + 0.55 * smoothstep(0.18, 0.42, gfbm(vec3(p.xz * 5.5, 31.0), 3)) * smoothstep(0.0, 0.25, gfbm(vec3(p.xz * 0.9, 17.0), 3));
    float bev = 1.0 - smoothstep(0.004, 0.045, d);
    c.n = normalize(c.n + vec3(dir.x, 0.0, dir.y) * bev * 0.5 + vec3(id.x - 0.5, 0.0, id.y - 0.5) * 0.16);
    c.height += (id.z - 0.5) * 0.22 - bev * 0.12;
    float fwS = 0.35 * (length(dpdx.xz) + length(dpdy.xz)) * (uFxStrata.z > 1.5 ? 0.5 : 1.0);
    vec2 eS = vec2(max(0.0028, fwS), 0.0);
    float h0 = fxFace(p.xz, id, fwS), hx = fxFace(p.xz + eS.xy, id, fwS), hz = fxFace(p.xz + eS.yx, id, fwS);
    float faceK = smoothstep(0.004, 0.03, d);
    c.n = normalize(c.n - vec3(hx - h0, 0.0, hz - h0) / eS.x * 0.85 * faceK);
    c.albedo *= clamp(1.0 + 62.0 * (h0 - 0.0028), 0.45, 1.5);
    c.height += (h0 - 0.0028) * 26.0 * faceK;
    c.rough = mix(c.rough, max(c.rough, 0.82), bev);
    c.albedo *= 1.0 + 0.3 * smoothstep(0.045, 0.02, d) * smoothstep(0.008, 0.02, d);
    if (id.y > 0.8){
      float cr = abs(gfbm(vec3((p.xz + id.zx * 9.0) * 1.3, 4.0), 4));
      float line_ = (1.0 - smoothstep(0.004, 0.016, cr)) * smoothstep(0.02, 0.2, gfbm(vec3((p.xz + id.xz * 5.0) * 2.3, 21.0), 3));
      c.albedo *= 1.0 - 0.6 * line_;
      c.height -= 0.25 * line_;
    }
    float patchM = smoothstep(0.02, 0.3, gfbm(vec3(p.xz * 0.45 + 7.0, 2.0), 4));
    float creep = smoothstep(0.08, 0.28, gfbm(vec3(p.xz * 2.6, 8.0), 4) + 0.36 * (1.0 - smoothstep(0.0, 0.11, d)) - 0.2) * patchM;
    Surface m = fxGround(LAYER_PATCH, p, ng, 0.55, dpdx, dpdy);
    c = fxBlend(c, m, creep * 0.9);
    float joint = 1.0 - smoothstep(0.002, 0.014, d);
    Surface j = fxLerp(s, m, patchM * 0.7);
    j.albedo = mix(vec3(0.012, 0.009, 0.006), j.albedo * 0.4, patchM); j.height = 0.1; j.rough = 0.85;
    c = fxLerp(c, j, joint);
    s = fxLerp(s, c, paved);
    s.n = normalize(s.n);
  }
  float bedD = fxBed(p.xz);
  if (bedD < 0.09){
    float inBed = 1.0 - smoothstep(-0.012, 0.004, bedD);
    s.albedo *= 1.0 - 0.35 * inBed;
    Surface m = fxGround(LAYER_PATCH, p, ng, 0.8, dpdx, dpdy);
    s = fxBlend(s, m, inBed * smoothstep(-0.1, 0.25, gfbm(vec3(p.xz * 4.0, 17.0), 3)) * 0.85);
    float lipE = exp(-sq((bedD - 0.001) / 0.012)), brow = exp(-sq((bedD - 0.03) / 0.018));
    s.albedo *= (1.0 - 0.6 * lipE) * (1.0 + 0.35 * brow * step(0.0, bedD));
    vec2 gradD = vec2(fxBed(p.xz + vec2(0.015, 0.0)) - bedD, fxBed(p.xz + vec2(0.0, 0.015)) - bedD);
    s.n = normalize(s.n - vec3(gradD.x, 0.0, gradD.y) * (lipE * 60.0));
    s.height = mix(s.height, 0.2, lipE);
  }
  if (paved > 0.3 || bedD < 0.02){
    float drifts = smoothstep(0.1, 0.45, gfbm(vec3(p.xz * 0.85, 13.0), 4));
    float keep = 0.025 + 0.55 * drifts * (0.3 + 0.7 * smoothstep(2.4, 4.3, abs(p.x) + 0.35 * abs(p.z)));
    if (bedD < 0.2) keep += 0.4 * (1.0 - smoothstep(0.0, 0.2, bedD));
    vec2 base = floor(p.xz / 0.2 - 0.5);
    float aaq = abs(dpdx.x) + abs(dpdy.x) + abs(dpdx.z) + abs(dpdy.z) + 0.0006;
    for (int jj = 0; jj < 2; jj++) for (int ii = 0; ii < 2; ii++){
      vec2 cell = base + vec2(float(ii), float(jj));
      vec3 h = hashI3(ivec3(ivec2(cell), 71));
      if (h.x > keep) continue;
      vec3 h2 = hashI3(ivec3(ivec2(cell), 97));
      vec2 q = p.xz - (cell + h2.xy) * 0.2;
      float a = h.y * TAU;
      q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
      float u = q.x / 0.15 + 0.5;
      if (u <= 0.0 || u >= 1.0) continue;
      float wd = 0.0095 * pow(max(sin(pow(u, 0.75) * PI), 0.0), 0.8) * (0.8 + 0.5 * h.z);
      float m = smoothstep(wd + aaq, wd - aaq, abs(q.y - 0.014 * (h2.z - 0.5) * sin(u * PI)));
      if (m > 0.0){
        vec3 lc = h.z < 0.5 ? vec3(0.1, 0.078, 0.042) : h.z < 0.85 ? vec3(0.064, 0.048, 0.027) : vec3(0.04, 0.056, 0.022);
        lc *= (0.75 + 0.5 * vnoise2(q * 190.0)) * (1.0 + 0.5 * smoothstep(0.002, 0.0, abs(q.y)));
        s.albedo = mix(s.albedo, lc, m);
        s.rough = mix(s.rough, 0.86, m);
        s.height = mix(s.height, 0.85, m);
        s.n = normalize(mix(s.n, ng, m * 0.6));
        s.ao = mix(s.ao, 1.0, m);
      }
    }
  }
  return s;
}`;

  const GROUND_MOD = `
uniform float uTime;
uniform sampler2D uRefl;
uniform float uReflOn;
uniform vec4 uScarS[10];
uniform vec4 uScarK[10];
uniform float uScarFade;
uniform vec4 uBladeA[3], uBladeB[3];
uniform vec4 uTrP[24];
uniform vec3 uTrC[3];
uniform vec4 uOcc[24];
uniform vec4 uFlashP[2];
uniform vec3 uFlashI[2];
uniform vec4 uPlant[2];
uniform vec4 uLandA[3];
uniform float uLandT[3];
float fxJag(float x, float seed){ float i = floor(x); return mix(hash11(i * 7.31 + seed), hash11((i + 1.0) * 7.31 + seed), x - i) - 0.5; }
float fxSplit(float t, float k, float fi){
  return (0.05 * fxJag(t * 11.0, k * 13.0 + fi * 29.0) + 0.022 * fxJag(t * 31.0, k * 5.0 + fi * 3.0 + 1.3)) * smoothstep(0.0, 0.07, t);
}
float fxGroundShadow(vec3 p){ return 1.0 - smoothstep(20.0, 38.0, length(p.xz)); }
void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){
  float paved = fxPaved(p.xz);
  float d = 1.0; vec3 id = vec3(0.5); vec2 dir = vec2(0.0);
  if (paved > 0.001) d = fxSlab(p.xz, id, dir);
  vec2 w = p.xz + 0.3 * vec2(gfbm(vec3(p.xz * 0.9, 1.0), 4), gfbm(vec3(p.xz * 0.9, 7.0), 4));
  float low = gfbm(vec3(w * 0.6, 3.0), 3) + 0.22 * gfbm(vec3(w * 2.1, 5.0), 3) + (0.5 - id.z) * 0.22 - (s.height - 0.6) * 0.34
    + 0.022 * gnoise(vec3(p.xz * 13.0, 4.0)) + 0.014 * gnoise(vec3(p.xz * 37.0, 8.0)) + 0.008 * gnoise(vec3(p.xz * 90.0, 2.0)) - 0.11;
  low += 0.17 * max(1.0 - smoothstep(0.65, 1.15, length((p.xz - vec2(-0.78, 0.35)) * vec2(2.2, 1.0))),
    1.0 - smoothstep(0.65, 1.15, length((p.xz - vec2(0.9, 0.35)) * vec2(2.4, 1.1))));
  low += 0.13 * max(1.0 - smoothstep(0.6, 1.05, length((p.xz - vec2(-0.72, 0.45)) * vec2(3.0, 1.35))),
    1.0 - smoothstep(0.6, 1.05, length((p.xz - vec2(0.93, 0.45)) * vec2(3.0, 1.35))));
  float foot = max(length(fwidth(p.xz)), 1e-4);
  for (int i = 0; i < 2; i++) if (uPlant[i].z > 0.0) low -= 0.25 * (1.0 - smoothstep(0.022, 0.05, length(p.xz - uPlant[i].xy)));
  float aaW = clamp(fwidth(low), 0.002, 0.05);
  float puddle = smoothstep(-aaW - 0.034, aaW + 0.026, low) * paved;
  float fringe = smoothstep(-0.13, -0.004, low) * (1.0 - puddle) * paved;
  float shallow = smoothstep(0.0, 0.07, low);
  puddle = max(puddle, (1.0 - smoothstep(0.002, 0.012, d)) * paved * smoothstep(0.0, 0.22, gfbm(vec3(p.xz * 0.7, 9.0), 3)));
  float near_ = 1.0 - smoothstep(5.5, 11.0, length(p.xz - vec2(0.0, 0.5)) + 1.5 * gfbm(vec3(p.xz * 0.5, 2.0), 3));
  float farK = smoothstep(14.0, 34.0, length(p.xz));
  float mold = (1.0 - paved) * smoothstep(4.8, 7.5, length(p.xz));
  if (mold > 0.0){
    float l1 = (vnoise(vec3(p.xz * 1.9, 3.0)) - 0.5) * saturate(1.6 - length(fwidth(p.xz * 1.9)));
    float l2 = (vnoise(vec3(p.xz * 6.3, 8.0)) - 0.5) * saturate(1.4 - length(fwidth(p.xz * 6.3)));
    s.albedo *= mix(1.0, 0.46 * (1.0 + 1.3 * l1 + 0.9 * l2), mold);
  }
  s.albedo = mix(s.albedo, vec3(0.008, 0.014, 0.012) * (0.6 + 0.8 * vnoise(p * 0.35)), farK);
  s.n = normalize(mix(s.n, n, farK));
  float damp = saturate(0.66 + 1.3 * gfbm(vec3(p.xz * 0.8, 11.0), 3)) * mix(0.35, 1.0, paved) * near_;
  s.rough = max(s.rough, 0.9 * (1.0 - near_));
  s.rough = max(s.rough, 0.95 * (1.0 - smoothstep(0.2, 0.8, paved)));
  s.albedo *= mix(1.0, 0.66, damp) * (1.0 - 0.34 * fringe);
  s.rough = mix(s.rough, max(s.rough, 0.86), damp);
  s.rough = mix(s.rough, 0.6, fringe * 0.6);
  s.n = normalize(s.n + vec3(gnoise(vec3(p.xz * 19.0, 2.0)), 0.0, gnoise(vec3(p.xz * 19.0, 9.0))) * 0.07 * paved * (1.0 - puddle));
  s.ao *= 1.0 - 0.3 * damp * paved;
  if (puddle > 0.0){
    s.albedo *= mix(1.0, mix(0.55, 0.36, shallow), puddle);
    s.rough = mix(s.rough, 0.8, puddle);
    s.n = normalize(mix(s.n, n, puddle));
    s.ao = mix(s.ao, 1.0, puddle);
  }
  float scar = 0.0, broken_ = 0.0, edge_ = 0.0;
  vec2 dpx = dFdx(p.xz), dpy = dFdy(p.xz);
  for (int i = 0; i < 2; i++){
    if (uPlant[i].z <= 0.0) continue;
    vec2 q = p.xz - uPlant[i].xy;
    float r = length(q);
    if (r > 0.62) continue;
    float ang = atan(q.y, q.x), fi = float(i);
    float pit = 1.0 - smoothstep(0.022, 0.03 + 0.04 * vnoise(vec3(ang * 3.0, fi * 4.0, 1.0)), r);
    float crack = 0.0, lip = 0.0; vec2 side_ = vec2(0.0);
    for (int k = 0; k < 9; k++){
      float fk = float(k), hk = hash11(fk * 7.1 + fi * 13.0 + 2.0);
      int m = k < 6 ? k : (k - 6) * 2;
      const float SPLIT[12] = float[](3.42, 0.5, 2.0, -1.0, -2.35, 1.35, -0.55, 2.6, 1.2, -2.1, 0.45, 1.95);
      float a0 = SPLIT[i * 6 + m] + (hash11(float(m) * 5.3 + fi) - 0.5) * 0.14;
      vec2 from = vec2(0.0);
      if (k >= 6){
        float at_ = 0.07 + 0.06 * hk;
        from = vec2(cos(a0), sin(a0)) * at_ + vec2(sin(a0), -cos(a0)) * fxSplit(at_, float(m), fi);
        a0 += (hk > 0.5 ? 0.75 : -0.75);
      }
      float reach_ = k == 0 ? 0.56 : k == 1 ? 0.47 : k == 2 ? 0.33 : k == 3 ? 0.27 : k < 6 ? 0.1 + 0.26 * hash11(fk * 3.7 + fi * 5.0 + 9.0) : 0.08 + 0.12 * hk;
      vec2 dir = vec2(cos(a0), sin(a0)), nor = vec2(-dir.y, dir.x);
      vec2 qq = q - from;
      float t_ = dot(qq, dir);
      if (t_ < 0.0 || t_ > reach_) continue;
      float off = dot(qq, nor) + fxSplit(t_, fk, fi) + 0.004 * gnoise(vec3(t_ * 120.0, fk, fi + 5.0));
      float fw = max(abs(dot(dpx, nor)) + abs(dot(dpy, nor)), 1e-4) * 0.7;
      float left = 1.0 - t_ / reach_, wid = (k < 6 ? 0.0145 : 0.0075) * left * sqrt(left) + 0.0012;
      float line = (1.0 - smoothstep(wid - fw, wid + fw, abs(off))) * smoothstep(0.0, 0.25, left);
      crack = max(crack, line);
      float l_ = exp(-sq((off - wid - 0.005) / (0.0035 + fw * 0.6))) * left * (0.25 + 0.75 * smoothstep(0.3, 0.62, vnoise(vec3(t_ * 30.0, fk, 8.0 + fi))));
      if (l_ > lip){ lip = l_; side_ = nor; }
    }
    float dust = (1.0 - smoothstep(0.02, 0.17, r)) * smoothstep(0.5, 0.74, vnoise(vec3(q * 55.0, 3.0 + fi)) * 0.7 + vnoise(vec3(q * 160.0, 1.0)) * 0.3);
    float heave = (1.0 - smoothstep(0.03, 0.11, r)) * smoothstep(0.42, 0.7, vnoise(vec3(q * 26.0, 5.0 + fi)));
    vec2 out_ = q / max(r, 1e-4);
    s.albedo = mix(s.albedo, vec3(0.22, 0.205, 0.18), max(dust * 0.75, lip * 0.85) * (1.0 - pit));
    s.albedo *= 1.0 - 0.95 * max(pit, crack);
    s.rough = mix(s.rough, 0.86, max(max(pit, dust), heave));
    s.n = normalize(s.n + vec3(out_.x, 0.0, out_.y) * heave * (1.4 - 2.0 * step(0.62, vnoise(vec3(q * 40.0, 9.0)))) * (1.0 - pit)
      + vec3(side_.x, 0.0, side_.y) * lip * 1.25);
    s.ao *= 1.0 - 0.75 * max(pit, crack);
    emission *= 1.0 - 0.9 * max(pit, crack);
    scar = max(scar, max(pit, crack));
    broken_ = max(broken_, max(lip, max(heave * 0.8, dust * 0.45)) * (1.0 - max(pit, crack)));
    edge_ = max(edge_, lip * (1.0 - max(pit, crack)));
  }
  vec3 v = normalize(uCamPos - p);
  if (paved > 0.001){
    vec3 glare = shadeGGX(s.n, v, uWSunDir, vec3(0.0), max(s.rough, 0.045), vec3(0.04)) * uWSunColor * mix(1.0, s.ao, 0.35);
    emission -= glare * mix(0.24, 1.0, puddle) * paved * fxSunShadow(p, n) * fxGroundShadow(p);
  }
  emission += s.albedo * vec3(0.033, 0.051, 0.076) * s.ao * paved * (1.0 - puddle);
  vec3 rn = normalize(mix(s.n, n, 0.6 + 0.4 * puddle));
  float a = uTime * TAU / ${T.toFixed(1)};
  vec2 drift = vec2(cos(a), sin(a)) * 1.4;
  vec2 stir = vec2(gnoise(vec3(p.xz * vec2(3.0, 5.0) + drift, 1.0)), gnoise(vec3(p.xz * vec2(3.0, 5.0) - drift, 5.0)));
  float shiver = 0.0;
  for (int i = 0; i < 3; i++){
    float u_ = uLandT[i];
    if (u_ < 0.0 || u_ > 1.8) continue;
    vec2 pa = p.xz - uLandA[i].xy, ba = uLandA[i].zw - uLandA[i].xy;
    float h_ = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float d_ = length(pa - ba * h_) + 0.12 * gnoise(vec3(p.xz * 7.0, float(i) * 3.0));
    shiver = max(shiver, exp(-sq(d_ / (0.1 + 0.2 * min(u_, 0.6)))) * exp(-u_ / 0.55));
  }
  vec2 slosh = vec2(gnoise(vec3(p.xz * vec2(19.0, 23.0) + drift * 9.0, 3.0)), gnoise(vec3(p.xz * vec2(23.0, 19.0) - drift * 9.0, 7.0)));
  rn = normalize(rn + vec3(stir.x, 0.0, stir.y) * 0.0018 + vec3(slosh.x, 0.0, slosh.y) * 0.05 * shiver);
  float NoV = saturate(dot(rn, v));
  float F = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);
  float gloss = mix(0.35 * damp * (1.0 - smoothstep(0.2, 0.7, s.rough)) + 0.08 * fringe, 1.0, puddle);
  if (gloss > 0.004){
    vec3 r = reflect(-v, rn); r.y = max(r.y, 0.015);
    vec3 rc = vec3(0.0); float cover = 0.0;
    if (uReflOn > 0.5){
      vec2 uv = gl_FragCoord.xy / uViewport;
      uv.y = 1.0 - uv.y;
      vec2 bend = (rn.xz - n.xz);
      uv += vec2(bend.x, bend.y * 2.0) * 0.2;
      uv = 0.5 + (uv - 0.5) / ${REFL_WIDE.toFixed(3)};
      float lod = mix(1.0 + 2.2 * s.rough, 0.7, puddle);
      vec2 tap_ = exp2(lod) * 0.6 / vec2(textureSize(uRefl, 0));
      vec4 R = 0.25 * (textureLod(uRefl, uv + tap_, lod) + textureLod(uRefl, uv - tap_, lod)
        + textureLod(uRefl, uv + vec2(tap_.x, -tap_.y), lod) + textureLod(uRefl, uv - vec2(tap_.x, -tap_.y), lod));
      rc = R.rgb; cover = saturate(R.a);
    }
    rc += min(fxSky(r), vec3(0.2)) * (1.0 - cover);
    float mu = max(dot(r, uWSunDir), 0.0);
    rc += uWSunColor * pow(mu, 220.0) * 0.02 * (1.0 - cover);
    vec3 seen = rc * min(F * 1.12 + 0.03, 1.0) * gloss * mix(0.8 + 0.2 * smoothstep(0.35, 0.7, s.height + 0.25 * gnoise(vec3(p.xz * 23.0, 2.0))), 1.0, puddle);
    seen /= 1.0 + 0.9 * max(dot(seen, vec3(0.3, 0.6, 0.1)) - 0.3, 0.0);
    emission += seen;
    float mR = 0.019 * uWSkyD.z;
    vec2 wig = vec2(gnoise(vec3(p.xz * vec2(7.0, 9.0) + drift, 9.0)), gnoise(vec3(p.xz * vec2(9.0, 7.0) - drift, 13.0)))
      + 0.5 * vec2(gnoise(vec3(p.xz * 23.0 + drift * 2.0, 4.0)), gnoise(vec3(p.xz * 23.0 - drift * 2.0, 6.0)));
    vec3 rr = normalize(r + vec3(wig.x * 0.008, wig.y * 0.016, 0.0));
    vec3 mside = normalize(cross(uWSunDir, vec3(0.0, 1.0, 0.0))), mup = cross(mside, uWSunDir);
    float gx = dot(rr - uWSunDir, mside) / mR, gy = dot(rr - uWSunDir, mup) / mR;
    float glint = step(0.5, dot(rr, uWSunDir)) * (exp(-pow(gx * gx + gy * gy * 0.2, 1.6))
      + 0.13 * exp(-gx * gx * 0.8 - gy * gy * 0.025) * (0.5 + vnoise(vec3(p.xz * 31.0, 1.0) + vec3(drift * 3.0, 0.0))));
    glint *= 0.55 + 0.45 * smoothstep(0.3, 0.65, vnoise(vec3(p.xz * 13.0, 5.0) + vec3(drift * 2.0, 0.0)));
    vec3 moonC = mix(uWSunColor, vec3(dot(uWSunColor, vec3(0.2126, 0.7152, 0.0722))), 0.65) * 0.7 * uWSkyA.x;
    emission += moonC * glint * (1.0 - cover) * min(F * 2.2 + 0.1, 1.0) * gloss * mix(0.35, 1.0, puddle);
    s.albedo *= 1.0 - F * gloss;
  }
  if (uReflOn > 0.5 && damp * paved * (1.0 - puddle) > 0.05){
    vec2 uv = vec2(gl_FragCoord.x, uViewport.y - gl_FragCoord.y) / uViewport;
    uv = 0.5 + (uv + (rn.xz - n.xz) * vec2(0.2, 0.4) - 0.5) / ${REFL_WIDE.toFixed(3)};
    vec4 R = textureLod(uRefl, uv, 1.6);
    float sheen = smoothstep(0.3, 0.6, vnoise(vec3(p.xz * 2.3, 4.0)));
    vec3 back = reflect(-v, rn); back.y = max(back.y, 0.04);
    vec3 film = (R.rgb + min(fxSkyBase(normalize(back)), vec3(0.2)) * (1.0 - saturate(R.a))) * F * (0.9 + 1.5 * sheen) * damp * paved * (1.0 - puddle) * (1.0 - fringe * 0.5);
    emission += film / (1.0 + 2.0 * max(dot(film, vec3(0.3, 0.6, 0.1)) - 0.12, 0.0));
  }
  if (uReflOn > 0.5 && damp * paved > 0.01){
    vec2 uv = vec2(gl_FragCoord.x, uViewport.y - gl_FragCoord.y) / uViewport;
    vec2 tilt = rn.xz - n.xz;
    uv += tilt * vec2(0.14, 0.3);
    float spread = 0.0052 * (0.85 + 0.3 * vnoise(p * 9.0));
    float ragged = gnoise(vec3(p.xz * vec2(5.0, 3.0), 3.0)) * 0.33;
    vec3 hot = vec3(0.0);
    float wob = (vnoise(vec3(p.x * 5.0, p.z * 17.0, 2.0) + vec3(drift * 0.9, 0.0)) - 0.5) * 2.0;
    float lodS = log2(max(spread / ${REFL_WIDE.toFixed(3)} * uViewport.y * 0.5, 1.0)) + mix(1.9, 1.4, puddle);
    for (int k = -2; k <= 36; k++){
      float fk = float(k), wk = k < 0 ? 0.6 : exp(-fk * 0.0625);
      vec2 q = 0.5 + (uv + vec2(ragged * (0.006 + 0.0008 * fk) + wob * min(0.0025 + 0.0006 * fk, 0.012), fk * spread) - 0.5) / ${REFL_WIDE.toFixed(3)};
      vec3 t = textureLod(uRefl, q, lodS).rgb;
      hot += max(t - 0.11, 0.0) * wk;
    }
    emission += hot * 0.03 * (0.25 + 2.4 * F) * damp * paved * (1.0 - puddle);
  }
  float bsh = 0.0;
  for (int i = 0; i < 3; i++){
    vec3 A = uBladeA[i].xyz, d2 = uBladeB[i].xyz - A;
    if (uBladeA[i].w < 0.5 || paved <= 0.001) continue;
    vec3 rv = p - A;
    float e = dot(d2, d2), f = dot(d2, rv), c = dot(uWSunDir, rv), b = dot(uWSunDir, d2), den = max(e - b * b, 1e-6);
    float tau = max((b * f - c * e) / den, 0.0), u = clamp((b * tau + f) / e, 0.0, 1.0);
    tau = max(b * u - c, 0.0);
    float miss = length(p + uWSunDir * tau - (A + d2 * u));
    float w = u < 0.2 ? 0.026 : 0.045 * (1.0 - smoothstep(0.88, 1.0, u)) + 0.003, pen = 0.004 + tau * 0.0048;
    bsh = max(bsh, (1.0 - smoothstep(w - pen, w + pen, miss)) * min(1.0, w * 2.0 / (w + pen)));
  }
  s.albedo *= 1.0 - 0.6 * bsh;
  emission *= 1.0 - 0.6 * bsh * (1.0 - puddle);
  const float LANDR[3] = float[3](${CUTS.map((k) => k.r.toFixed(4)).join(', ')});
  float seat = 0.0;
  for (int i = 0; i < 3; i++){
    if (uLandT[i] < 0.0) continue;
    vec2 pa = p.xz - uLandA[i].xy, ba = uLandA[i].zw - uLandA[i].xy;
    float h_ = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0), r_ = LANDR[i] * (1.0 - 0.55 * h_);
    float d_ = max(length(pa - ba * h_) - 0.75 * r_, 0.0);
    seat = max(seat, exp(-sq(d_ / (0.75 * r_))) * smoothstep(0.0, 0.25, uLandT[i]));
  }
  s.albedo *= 1.0 - 0.6 * seat;
  emission *= 1.0 - 0.6 * seat;
  emission = emission * (1.0 - 0.85 * scar) + (vec3(0.021, 0.034, 0.056) * broken_ + vec3(0.01, 0.016, 0.027) * edge_ * (1.0 - 0.5 * puddle)) * (1.0 - 0.4 * bsh);
  float best = 1e3, bestAge = 0.0;
  for (int i = 0; i < 10; i++){
    vec4 K = uScarK[i];
    if (K.w < 0.0) continue;
    vec4 S = uScarS[i];
    vec2 pa = p.xz - S.xy, ba = S.zw - S.xy;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float dist = length(pa - ba * h + vec2(gnoise(vec3(p.xz * 9.0, 2.0)), gnoise(vec3(p.xz * 9.0, 9.0))) * 0.005);
    if (dist < best){ best = dist; bestAge = K.w; }
  }
  float aaBest = max(fwidth(best), 1e-4);
  if (best < 0.03 && uScarFade > 0.0){
    float wid = 0.0046 * (0.7 + 0.9 * smoothstep(-0.3, 0.4, gnoise(vec3(p.xz * 23.0, 6.0)))) * (1.0 + 0.4 * exp(-bestAge * 14.0));
    float line = saturate((wid - best) / aaBest + 0.5) * smoothstep(-0.38, 0.05, gnoise(vec3(p.xz * 14.0, 12.0)));
    float grain = 0.6 + 0.8 * vnoise(p * 260.0);
    float fresh = exp(-bestAge * 4.0) + 1.5 * exp(-bestAge * 30.0);
    float k = line * uScarFade;
    s.albedo = mix(s.albedo, s.albedo * 1.25 + vec3(0.03, 0.033, 0.04) * (1.0 + 1.8 * fresh) * grain, k);
    s.rough = mix(s.rough, min(s.rough + 0.25, 0.9), k);
    emission *= 1.0 - 0.75 * k;
  }
  for (int j = 0; j < 2; j++){
    vec3 C = uFlashI[j];
    if (C.r + C.g + C.b <= 0.0) continue;
    vec3 L = uFlashP[j].xyz - p;
    float vis = 1.0;
    for (int i = 0; i < 24; i++){
      vec4 O = uOcc[i];
      if (O.z <= 0.0) continue;
      vec2 ab = uFlashP[j].xz - p.xz;
      float t = dot(O.xy - p.xz, ab) / max(dot(ab, ab), 1e-4);
      if (t <= 0.0 || t >= 0.97) continue;
      float miss = length(O.xy - p.xz - ab * t), soft = 0.012 + 0.09 * t;
      vis *= smoothstep(O.z - soft, O.z + soft, miss);
    }
    vis *= mix(1.0, 0.5 * exp(-max(length(L) - 1.2, 0.0) / 0.9), smoothstep(0.3, 0.9, uFlashP[j].y));
    if (vis >= 0.999) continue;
    float wr = uFlashP[j].w, d2 = dot(L, L) + wr * wr + 1e-4;
    float wide = sqrt(saturate(s.rough * s.rough + wr / (2.0 * sqrt(d2))));
    emission -= shadeGGX(s.n, v, normalize(L), s.albedo * (1.0 - s.metal), wide, mix(vec3(0.04), s.albedo, s.metal)) * C / d2 * mix(1.0, s.ao, 0.5) * (1.0 - vis);
  }
}
`;

  const VISTA_VS = `
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.999998, 1.0); }`;
  const VISTA_FS = `
#include <common>
#include <noise>
#include <camera>
#include <sky>
uniform float uTime;
out vec4 o;
const vec2 VC = vec2(0.0, 4.3);
const float MAZ = ${Math.atan2(MOON[0], -MOON[2]).toFixed(4)};

float pvalue2(vec2 p, vec2 per){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  ivec2 a = ivec2(mod(i, per)), b = ivec2(mod(i + 1.0, per));
  return mix(mix(hashI3(ivec3(a.x, a.y, 31)).x, hashI3(ivec3(b.x, a.y, 31)).x, u.x), mix(hashI3(ivec3(a.x, b.y, 31)).x, hashI3(ivec3(b.x, b.y, 31)).x, u.x), u.y);
}
vec2 ringHit(vec3 rd, float D){
  vec2 p = uCamPos.xz - VC;
  float a = dot(rd.xz, rd.xz), b = dot(p, rd.xz), c = dot(p, p) - D * D;
  float t = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-5);
  vec3 q = uCamPos + rd * t;
  float az = atan(q.x - VC.x, -(q.z - VC.y)) - MAZ;
  return vec2(atan(sin(az), cos(az)) * D, q.y);
}
float fb4(vec2 p){ return fbm2(p, 4) / 0.94; }
float relief(vec2 q){
  float a = fb4(vec2(q.x * 0.072, q.y * 0.016));
  float b = fb4(vec2(q.x * 0.23 + a * 1.2, q.y * 0.055));
  float c = vnoise2(vec2(q.x * 0.75 + b * 0.9, q.y * 0.34));
  return a * 1.1 + b * 0.6 + c * 0.2 + 0.09 * vnoise2(q * vec2(2.3, 1.7));
}
vec3 cliff(vec2 q, vec3 dark, float e, float side){
  float h0 = relief(q), hx = relief(q + vec2(e * 2.0, 0.0)), hy = relief(q + vec2(0.0, e));
  float flank = clamp((hx - h0) * sign(side) * 2.2, -1.0, 1.0), top_ = clamp((h0 - hy) * 3.0, -1.0, 1.0);
  vec3 c = dark * (0.45 + 0.9 * h0) * (1.0 - 0.5 * max(-flank, 0.0) - 0.35 * max(-top_, 0.0));
  c += dark * (0.95 * max(flank, 0.0) + 0.75 * max(top_, 0.0));
  float wq = q.x + 1.2 * vnoise2(vec2(q.y * 0.13, q.x * 0.05)) + 0.5 * vnoise2(q * 0.6);
  float fis = smoothstep(0.9, 0.99, 1.0 - abs(2.0 * vnoise2(vec2(wq * 0.21, q.y * 0.035)) - 1.0));
  c *= 1.0 - 0.35 * fis * smoothstep(0.3, 0.7, vnoise2(q * vec2(0.09, 0.12) + 4.0));
  c *= 0.78 + 0.44 * fb4(q * vec2(0.19, 0.13) + 3.0);
  c += dark * 0.3 * smoothstep(0.55, 0.9, vnoise2(vec2(wq * 0.7, q.y * 0.25))) * max(flank, 0.0);
  float veg = smoothstep(0.5, 0.64, fb4(vec2(q.x * 0.15, q.y * 0.2) + 7.0)) * smoothstep(-0.1, 0.35, top_ + fb4(vec2(q.x * 0.6, q.y * 0.45)) - 0.5);
  return mix(c, dark * vec3(0.35, 0.75, 0.45) * (0.3 + 1.3 * vnoise2(q * vec2(1.7, 1.4))), veg * 0.95);
}
float topA(float s){
  float e = fb4(vec2(s * 0.11, 2.0)) - 0.5;
  float x = s + 3.0 * e;
  float h = -60.0;
  h = max(h, mix(-60.0, 9.0 + 3.0 * (fb4(vec2(s * 0.07, 5.0)) - 0.5) + 1.6 * e, smoothstep(-55.0, -50.5, x) * (1.0 - smoothstep(-19.5, -17.0, x))));
  h = max(h, mix(-60.0, 3.2 + 3.0 * e, smoothstep(-25.0, -21.0, x) * (1.0 - smoothstep(-10.0, -7.5, x))));
  h = max(h, mix(-60.0, 4.0 + 9.0 * e, smoothstep(44.0, 49.0, x)));
  return h;
}
float topB(float s){
  float e = fb4(vec2(s * 0.032, 8.0)) - 0.5;
  float h = -6.0 + 16.0 * fb4(vec2(s * 0.02, 19.0));
  float x = s + 16.0 * e;
  float w1 = smoothstep(14.0, 24.0, x) * (1.0 - smoothstep(150.0, 185.0, x));
  float jag = 7.0 * (vnoise2(vec2(s * 0.11, 61.0)) - 0.5) * smoothstep(4.0, 10.0, abs(s - 33.0)) + 3.0 * (vnoise2(vec2(s * 0.37, 67.0)) - 0.5)
    - 15.0 * (1.0 - smoothstep(16.0, 31.0, x));
  h = max(h, mix(-60.0, 41.0 + 20.0 * e + 8.0 * smoothstep(66.0, 72.0, x) - 5.0 * smoothstep(100.0, 103.0, x) + jag, w1));
  float w2 = smoothstep(-160.0, -140.0, x);
  h = max(h, mix(-60.0, 30.0 + 18.0 * e + 6.0 * smoothstep(-110.0, -104.0, x) - 46.0 * smoothstep(-92.0, -30.0, x), w2));
  h -= 3.5 * exp(-sq((s - 33.0) / 3.0));
  return h;
}
float ridged(float s, float k, float seed){ return 1.0 - abs(2.0 * vnoise2(vec2(s * k, seed)) - 1.0); }
float spurs(vec2 p, float seed){
  float a = 1.0 - abs(2.0 * vnoise2(p + seed) - 1.0);
  float b = 1.0 - abs(2.0 * vnoise2(p * 2.3 + seed * 2.0 + 7.0) - 1.0);
  float c = 1.0 - abs(2.0 * vnoise2(p * 5.1 + seed * 3.0 + 3.0) - 1.0);
  return a * a * 0.62 + a * b * 0.28 + b * c * 0.14;
}
vec2 folds(vec2 q, float depth_, float k, float seed){
  float side = q.x < 0.0 ? -1.0 : 1.0;
  vec2 p = vec2(q.x + side * depth_ * 0.4, depth_ * 0.7) * k;
  p += 1.3 * (vec2(vnoise2(p * 0.8 + seed), vnoise2(p * 0.8 + seed + 31.0)) - 0.5) + 0.45 * (vec2(vnoise2(p * 2.7 + 5.0), vnoise2(p * 2.7 + 9.0)) - 0.5);
  float g = (spurs(p, seed) - spurs(p + vec2(0.09, 0.0), seed)) * -side * 6.0;
  g *= (0.25 + 1.3 * smoothstep(0.3, 0.75, vnoise2(vec2(q.x * k * 0.45, seed + 9.0)))) * smoothstep(0.0, 1.5 / (k * 40.0), depth_);
  return vec2(saturate(g), saturate(-g));
}
float topC(float s){
  return 18.0 + 40.0 * ridged(s, 0.0055, 3.0) + 22.0 * ridged(s, 0.014, 5.5) + 7.0 * ridged(s, 0.045, 8.5) + 2.5 * ridged(s, 0.13, 12.5)
    + 36.0 * smoothstep(90.0, 320.0, abs(s - 40.0));
}
float crowns(float s, float k){
  float c = fb4(vec2(s * 0.45 * k, 11.0)), d = vnoise2(vec2(s * 1.7 * k, 4.0));
  return (2.6 * max(c - 0.42, 0.0) * 1.6 + 0.75 * sqrt(saturate(d * 1.4 - 0.3)) * smoothstep(0.35, 0.6, c)) / k;
}
void over(inout vec4 acc, vec3 c, float k);
float band(vec2 p, float e0, float tilt, float h, float seed, vec2 drift){
  float u = p.x + drift.x * 0.014;
  float wob = (fb4(vec2(u * 3.1 + seed, drift.y * 0.35)) - 0.5) * h * 2.4;
  float y = (p.y - e0 - tilt * u - wob) / h;
  if (abs(y) > 2.4) return 0.0;
  float lumps = fb4(vec2(u * 14.0 + seed * 7.0 + drift.x * 0.3, p.y * 62.0 + drift.y * 0.3));
  float heads = fb4(vec2(u * 46.0 - seed * 3.0 + lumps * 2.0, p.y * 105.0 + drift.y * 0.5));
  float streak = vnoise2(vec2(u * 20.0 - seed, p.y * 170.0 + u * 24.0));
  float body = 0.95 - y * y * 0.85 + (lumps - 0.5) * 2.4 + (heads - 0.5) * 1.3 + (streak - 0.5) * 0.18;
  float breaks = smoothstep(0.34, 0.64, vnoise2(vec2(u * 2.2 + seed * 3.0, 4.0 + drift.y * 0.25)));
  return smoothstep(-0.05, 1.25, body) * breaks;
}
void cloudBands(inout vec4 acc, vec3 rd, vec2 drift){
  vec3 m = normalize(uWSunDir);
  float az = mod(atan(rd.x, -rd.z) - MAZ + PI, TAU) - PI, el = asin(clamp(rd.y, -1.0, 1.0));
  vec2 p = vec2(az, el), toMoon = normalize(vec2(-az, asin(m.y) - el) + 1e-4);
  float cosM = clamp(dot(rd, m), -1.0, 1.0);
  float near_ = pow(saturate(cosM), 14.0), wide = pow(saturate(cosM), 3.0);
  float keep = (1.0 - 0.94 * (1.0 - smoothstep(0.034, 0.075, acos(cosM)))) * (1.0 - smoothstep(2.3, 3.0, abs(az)));
  vec3 sky = fxSkyBase(rd);
  vec3 silver = mix(vec3(0.07, 0.11, 0.22), vec3(0.3, 0.36, 0.46), near_) * (0.45 + 0.55 * wide + 0.9 * near_);
  float curl = fb4(vec2(az * 7.0 - el * 3.0, el * 22.0 + drift.y * 0.2));
  float wisp = smoothstep(0.52, 0.86, fb4(vec2(az * 3.1 + el * 7.0 + curl * 1.4 + drift.x * 0.12, el * 30.0 - az * 4.0 + curl * 2.2))) * smoothstep(0.2, 0.32, el);
  wisp *= 0.5 + 1.0 * smoothstep(0.35, 0.7, fb4(vec2(az * 17.0 + curl * 3.0, el * 64.0)));
  over(acc, sky * 0.8 + silver * 0.3, saturate(wisp * 0.32) * keep);
  const vec4 B[4] = vec4[4](vec4(0.39, 0.035, 0.032, 1.3), vec4(0.318, -0.05, 0.022, 8.1), vec4(0.196, 0.028, 0.025, 4.7), vec4(0.112, -0.012, 0.023, 12.9));
  for (int i = 0; i < 4; i++){
    float d = band(p, B[i].x, B[i].y, B[i].z, B[i].w, drift);
    if (d <= 0.0) continue;
    float d2 = band(p + toMoon * B[i].z * 0.6, B[i].x, B[i].y, B[i].z, B[i].w, drift);
    float edge = saturate(d - d2), thin = 1.0 - d;
    vec3 col = mix(sky * 0.7, vec3(0.018, 0.03, 0.068), 0.6) * (0.8 + 0.45 * vnoise2(p * vec2(26.0, 90.0)));
    col += silver * (edge * 0.9 + thin * thin * 0.22 + near_ * 0.16) * (i == 3 ? 0.24 : i == 2 ? 0.48 : 1.0);
    over(acc, col, d * (i == 3 ? 0.56 : i == 2 ? 0.74 : 0.84) * keep);
  }
  if (mod(uTime, ${T.toFixed(1)}) >= ${CUT_BACK.toFixed(5)}){
    float dm = el - asin(m.y), bend = 0.006 * sin(az * 11.0 + 1.0) + 0.004 * sin(az * 29.0);
    float w_ = exp(-sq((dm + 0.019 + bend) / 0.0042)) + 0.75 * exp(-sq((dm - 0.034 - bend * 1.6) / 0.0035)) + 0.6 * exp(-sq((dm + 0.052 - bend) / 0.008));
    float tex = smoothstep(0.34, 0.74, fb4(vec2(az * 26.0 + curl * 2.0 + drift.x * 0.6, el * 210.0 - az * 30.0)));
    float fibre = fb4(vec2(az * 80.0 + curl * 4.0 + drift.x, el * 620.0 - az * 95.0 + tex * 2.0));
    float a_ = saturate(w_ * (0.08 + 1.1 * tex) * (0.45 + 1.1 * fibre)) * smoothstep(0.0, 0.14, abs(az + 0.05));
    float angM = acos(clamp(cosM, -1.0, 1.0));
    float onDisc = 1.0 - smoothstep(0.016, 0.022, angM);
    vec3 lit = (silver * 0.95 + sky * 0.5) * (0.22 + 0.78 * exp(-sq(angM / 0.11)));
    over(acc, mix(max(lit, sky * 1.12), vec3(0.05, 0.075, 0.13), onDisc), a_ * mix(0.55, 0.3, onDisc));
  }
}
float roof_(vec2 q, float y0, float w, float h){
  float ax = abs(q.x);
  float eave = y0 + 0.55 * pow(min(ax / w, 1.0), 4.0);
  float half_ = w - max(q.y - eave, 0.0) * (w * 0.66 / h);
  return max(max(ax - half_, eave - q.y), q.y - (y0 + h + 0.55 * pow(min(ax / w, 1.0), 4.0)));
}
float pavilion(vec2 q){
  q /= 0.8;
  float d = max(abs(q.x) - 3.3, abs(q.y - 0.15) - 0.3);
  d = min(d, max(abs(q.x) - 2.2, abs(q.y - 1.7) - 1.35));
  d = min(d, roof_(q, 2.85, 3.9, 1.15));
  d = min(d, max(abs(q.x) - 1.55, abs(q.y - 4.65) - 0.75));
  d = min(d, roof_(q, 5.25, 2.75, 1.45));
  d = min(d, max(abs(q.x) - 0.11 - 0.14 * step(abs(q.y - 7.15), 0.16), abs(q.y - 7.3) - 0.55));
  return d * 0.8;
}
float towerGlow(vec2 q){
  q /= 0.8;
  float dp = min(abs(abs(q.x) - 0.7), abs(abs(q.x) - 2.1));
  float rail = smoothstep(0.06, 0.02, abs(q.y - 1.05)) + step(q.y, 1.05) * smoothstep(0.06, 0.02, abs(fract(q.x * 2.3) - 0.5));
  float low = smoothstep(2.2, 2.0, abs(q.x)) * smoothstep(0.45, 0.62, q.y) * smoothstep(2.85, 2.2, q.y)
    * smoothstep(0.1, 0.22, dp) * (1.0 - 0.8 * saturate(rail)) * (0.42 + 0.28 * smoothstep(1.3, 2.3, q.y))
    * (0.75 + 0.5 * vnoise2(q * vec2(1.3, 0.9) + 3.0)) * (q.x < -0.7 ? 0.55 : q.x < 0.7 ? 1.0 : 0.76);
  float up = smoothstep(1.3, 1.18, abs(q.x)) * smoothstep(4.25, 4.38, q.y) * smoothstep(5.02, 4.9, q.y)
    * (0.35 + 0.65 * smoothstep(0.08, 0.2, abs(fract(q.x * 1.9 + 0.5) - 0.5)));
  return max(low, up);
}
float pine(vec2 q, float lean, float seed){
  q.x -= lean * q.y * (1.0 - 0.07 * q.y);
  float n = (vnoise2(q * 2.1 + seed) - 0.5) * 0.9 + (vnoise2(q * 5.3 - seed) - 0.5) * 0.5;
  float d = max(abs(q.x - 0.16 * sin(q.y * 1.6 + seed)) - (0.26 - 0.03 * q.y), abs(q.y - 1.9) - 2.4);
  d = min(d, (length((q - vec2(-1.3, 2.5)) * vec2(1.0, 3.7)) - 1.7 + n) * 0.27);
  d = min(d, (length((q - vec2(1.1, 3.55)) * vec2(1.0, 3.5)) - 2.1 + n) * 0.28);
  d = min(d, (length((q - vec2(-0.3, 4.5)) * vec2(1.0, 3.1)) - 1.6 + n) * 0.32);
  return d;
}
float karst(vec2 q, out float side_, out float above){
  const vec4 K[5] = vec4[5](vec4(-69.0, 5.5, 17.0, 0.7), vec4(-88.0, 8.5, 11.0, -1.0), vec4(-110.0, 7.0, 23.0, 1.6), vec4(-137.0, 12.0, 13.5, -0.8), vec4(-172.0, 17.0, 21.0, 2.0));
  float best = 1e3; side_ = 0.0; above = 0.0;
  for (int i = 0; i < 5; i++){
    vec4 k = K[i];
    float x0 = q.x - k.x;
    if (abs(x0) > k.y * 2.2 || q.y > k.z + 9.0) continue;
    float yy = clamp(q.y / k.z, 0.0, 1.0), fi = float(i);
    float off_ = x0 / k.y - (fract(fi * 0.618 + 0.3) - 0.5);
    float crest = k.z + 4.0 * (vnoise2(vec2(x0 * 0.3 + fi * 3.0, 2.0)) - 0.55) + 1.4 * (vnoise2(vec2(x0 * 0.95, fi + 4.0)) - 0.5)
      - 0.32 * k.z * min(abs(off_) * (off_ > 0.0 ? 0.9 : 0.45), 1.0);
    float free_ = smoothstep(-0.5, 4.5, crest - q.y);
    float wob = (1.8 * (vnoise2(vec2(q.y * 0.16, fi * 7.0 + sign(x0) * 3.0)) - 0.5) + 1.5 * (vnoise2(q * vec2(0.45, 0.62) + fi * 5.0) - 0.5)
      + 0.9 * (vnoise2(q * vec2(1.1, 1.5) + 3.0) - 0.5) + 0.45 * (vnoise2(q * 3.1) - 0.5)) * free_;
    float half_ = k.y * (1.32 - 0.62 * yy) + wob;
    float x = x0 - k.w * yy * yy + 0.6 * wob;
    float u = x / max(half_, 0.5);
    float crown = 0.7 * crowns(q.x * 2.3 + fi * 31.0, 1.0);
    float d = max(abs(x) - half_, q.y - crest - crown);
    float sx_ = k.y * (fract(fi * 0.618 + 0.3) - 0.5);
    d = min(d, pine(vec2(x0 - sx_, q.y - (k.z - 1.2)) / 0.85, fi < 2.5 ? 0.12 : -0.14, fi * 4.0 + 1.0) * 0.85);
    if (i == 2 || i == 3) d = min(d, pine(vec2(x0 - sx_ + (i == 2 ? 3.4 : -5.0), q.y - (k.z - 3.4)) / 0.62, i == 2 ? 0.2 : -0.22, fi * 9.0 + 2.0) * 0.62);
    if (d < best){ best = d; side_ = u; above = crest - q.y; }
  }
  return best;
}
void over(inout vec4 acc, vec3 c, float k){ acc = vec4(acc.rgb * (1.0 - k) + c * k, acc.a * (1.0 - k) + k); }
void rank(inout vec4 acc, vec3 rd, float D, float L, float amp, float y0, float seed, vec3 mist, vec3 skyH, float m2, vec2 drift){
  vec2 q = ringHit(rd, D);
  float s = q.x / L + drift.x * 0.6;
  float a = vnoise2(vec2(s, seed + drift.y * 0.7)), b = vnoise2(vec2(s * 2.7 + 3.0, seed + 7.0 - drift.y)), c = vnoise2(vec2(s * 7.3, seed + 13.0 + drift.x));
  float head = abs(a * 2.0 - 1.0) + 0.42 * abs(b * 2.0 - 1.0) + 0.13 * abs(c * 2.0 - 1.0);
  float top = y0 + amp * (head - 0.55);
  float soft = 0.16 + D * (0.003 + 0.85 / uViewport.y);
  float tear = vnoise2(vec2(q.x * 0.21 + drift.x * 3.0, q.y * 0.9 + seed)) - 0.5;
  float k = smoothstep(-soft, soft * 1.6, top + tear * soft * 2.5 - q.y);
  if (k <= 0.0) return;
  float under = max(top - q.y, 0.0) / (amp * 0.75 + 0.3);
  float inner = vnoise2(vec2(q.x / L * 2.2 + drift.x, q.y * 1.3 - seed)) * 0.6 + vnoise2(vec2(q.x / L * 6.0, q.y * 3.0 + drift.y * 2.0)) * 0.4;
  vec3 col = mist * (0.34 + 0.24 * inner);
  col += mist * exp(-under * 2.6) * (0.28 + 0.78 * m2) * smoothstep(0.1, 0.75, head * (0.6 + 0.8 * inner));
  col = mix(col, skyH * 1.15, smoothstep(60.0, 420.0, D) * 0.34);
  over(acc, col, k * 0.97);
}
void main(){
  vec3 rd = rayDir(gl_FragCoord.xy);
  if (rd.y > 0.75 || rd.y < -0.3) discard;
  float pix = 0.82 / uViewport.y;
  vec2 hd = normalize(rd.xz), md = normalize(uWSunDir.xz);
  float toward = saturate(dot(hd, md)), m2 = pow(toward, 6.0), m1 = pow(toward, 2.0);
  float w = TAU / ${T.toFixed(1)};
  vec2 drift = vec2(cos(uTime * w), sin(uTime * w)) * 0.35;
  vec3 skyH = fxSkyBase(normalize(vec3(rd.x, 0.035, rd.z)));
  vec3 mist = mix(vec3(0.012, 0.043, 0.112), vec3(0.12, 0.2, 0.355), m2) + vec3(0.012, 0.019, 0.03) * m1;
  vec4 acc = vec4(0.0);

  if (rd.y > 0.03 && mod(uTime, ${T.toFixed(1)}) >= ${CUT_BACK.toFixed(5)}){
    float away = 1.0 - pow(saturate(dot(rd, normalize(uWSunDir))), 380.0);
    over(acc, vec3(0.002, 0.008, 0.045), 0.66 * smoothstep(0.0, 0.2, asin(rd.y)) * away);
  }
  if (rd.y > 0.03) cloudBands(acc, rd, drift);

  if (rd.y < 0.28){
    vec2 q = ringHit(rd, 900.0);
    float fw_ = max(900.0 * pix, 0.5);
    float top = topC(q.x) + 0.3 * crowns(q.x, 1.0);
    float k = smoothstep(-fw_, fw_, top - q.y);
    if (k > 0.0){
      float flute = vnoise2(vec2(q.x * 0.035, q.y * 0.008)) - 0.5;
      float ridge = vnoise2(vec2(q.x * 0.012 + q.y * 0.02, q.y * 0.011)) - 0.5;
      vec3 c = mix(fxSkyBase(rd), vec3(0.006, 0.016, 0.055), 0.45) * (1.0 + 0.35 * flute + 0.5 * ridge);
      c += vec3(0.02, 0.035, 0.08) * exp(-max(top - q.y, 0.0) / 2.0) * m2 * smoothstep(0.4, 0.7, vnoise2(vec2(q.x * 0.03, 3.0)));
      vec2 fo = folds(q, top - q.y, 0.016, 41.0);
      c *= 1.0 - 0.34 * fo.y;
      c += vec3(0.011, 0.022, 0.05) * fo.x * (0.5 + 0.9 * m1) * smoothstep(0.2, 0.7, vnoise2(q * vec2(0.03, 0.07) + 5.0));
      c += vec3(0.01, 0.017, 0.033) * smoothstep(3.0 * fw_, 0.0, top - q.y) * m1 * smoothstep(0.35, 0.75, vnoise2(vec2(q.x * 0.02, 7.0)));
      over(acc, c, k);
    }
    float mt = 12.0 + 30.0 * (fb4(vec2(q.x * 0.006, 7.0) + drift * 0.4) - 0.5) + 13.0 * (fb4(vec2(q.x * 0.022, q.y * 0.07) - drift) - 0.5);
    float km = 1.0 - smoothstep(mt - 20.0, mt + 22.0, q.y);
    over(acc, mist * (0.66 + 0.5 * fb4(vec2(q.x * 0.012, q.y * 0.05) + drift)), km * 0.76);
  }
  if (rd.y > 0.03 && rd.y < 0.18 && mod(uTime, ${T.toFixed(1)}) >= ${CUT_BACK.toFixed(5)}){
    for (int i = 0; i < 2; i++){
      float D_ = i == 0 ? 640.0 : 470.0, fi = float(i);
      vec2 q_ = ringHit(rd, D_);
      float fw2 = max(D_ * pix, 0.3);
      float crest = uCamPos.y + D_ * ((i == 0 ? 0.146 : 0.133) + 0.016 * (ridged(q_.x, 0.012 + 0.004 * fi, 71.0 + fi * 6.0) - 0.62)
        + 0.005 * (ridged(q_.x, 0.047, 77.0 + fi) - 0.5)) + 0.7 * crowns(q_.x, 1.0);
      float k_ = smoothstep(-fw2, fw2, crest - q_.y);
      if (k_ <= 0.0) continue;
      vec3 c = mix(vec3(0.004, 0.012, 0.038), mist * 0.5, i == 0 ? 0.3 : 0.08);
      float level = uCamPos.y + D_ * ((i == 0 ? 0.136 : 0.1235) + 0.006 * (fb4(vec2(q_.x * 0.018, q_.y * 0.11 + fi * 9.0) + drift) - 0.5));
      c = mix(c, mist * 0.62, 0.72 * smoothstep(level + D_ * 0.005, level - D_ * 0.005, q_.y));
      over(acc, c, k_);
    }
  }

  if (rd.y < 0.2){
    vec2 q = ringHit(rd, 580.0);
    float fw_ = max(580.0 * pix, 0.35);
    float top = 4.0 + 22.0 * ridged(q.x, 0.009, 21.0) + 12.0 * ridged(q.x, 0.026, 27.5) + 5.0 * ridged(q.x, 0.08, 33.5) + 0.5 * crowns(q.x, 1.0);
    float k = smoothstep(-fw_, fw_, top - q.y);
    if (k > 0.0){
      float spur = vnoise2(vec2((q.x + (top - q.y) * 1.3) * 0.045, q.y * 0.02)) - 0.5;
      vec3 c = mix(fxSkyBase(rd) * 0.6, vec3(0.004, 0.012, 0.042), 0.5) * (1.0 + 0.6 * spur);
      vec2 fo = folds(q, top - q.y, 0.03, 53.0);
      c *= 1.0 - 0.45 * fo.y;
      c += vec3(0.01, 0.02, 0.046) * fo.x * (0.4 + 1.0 * m1) * smoothstep(0.25, 0.65, vnoise2(q * vec2(0.05, 0.12) + 9.0));
      c *= 1.0 - 0.35 * smoothstep(0.55, 0.75, fb4(vec2(q.x * 0.06, q.y * 0.11) + 13.0)) * smoothstep(1.0, 5.0, top - q.y);
      c += vec3(0.015, 0.028, 0.065) * exp(-max(top - q.y, 0.0) / 1.2) * m2;
      c += vec3(0.007, 0.012, 0.026) * smoothstep(2.5 * fw_, 0.0, top - q.y) * (0.25 + 0.75 * m1) * smoothstep(0.4, 0.8, vnoise2(vec2(q.x * 0.035, 17.0)));
      over(acc, c, k);
    }
    float mt = 1.0 + 9.0 * (fb4(vec2(q.x * 0.012, 29.0) + drift * 0.6) - 0.5) + 4.0 * (fb4(vec2(q.x * 0.05, q.y * 0.2) - drift) - 0.5);
    float km = 1.0 - smoothstep(mt - 6.0, mt + 8.0, q.y);
    over(acc, mist * (0.7 + 0.4 * fb4(vec2(q.x * 0.02, q.y * 0.08) + drift)), km * 0.75);
  }

  if (rd.y < 0.01) rank(acc, rd, 430.0, 34.0, 4.2, -3.6, 3.0, mist, skyH, m2, drift);

  if (rd.y < 0.28){
    vec2 q = ringHit(rd, 330.0);
    float fw_ = max(330.0 * pix, 0.2);
    float yj = vnoise2(vec2(q.y * 0.11, 3.0)) - 0.5;
    float s = q.x + 5.0 * yj;
    float base = topB(s);
    float crown = crowns(s, 1.0) * smoothstep(0.0, 8.0, base);
    float k = smoothstep(-fw_, fw_, base + crown - q.y);
    if (k > 0.0){
      float above = base - q.y;
      vec3 stone = mix(vec3(0.0028, 0.0068, 0.0185), vec3(0.0068, 0.0145, 0.037), m1);
      vec3 rock = cliff(vec2(s, q.y), stone, 1.0, s);
      float bw = s * 0.105 + 1.7 * fb4(vec2(s * 0.03, q.y * 0.045)) + 0.25 * fb4(vec2(s * 0.2, q.y * 0.16));
      float butt = vnoise2(vec2(bw, 5.0)), lee = vnoise2(vec2(bw + 0.22, 5.0));
      rock = max(stone + (rock - stone) * 1.35, vec3(0.0)) * (0.5 + 1.0 * smoothstep(0.4, 0.6, butt));
      rock += stone * 1.5 * saturate((lee - butt) * sign(s) * 3.0) * smoothstep(1.0, 6.0, above);
      float st_ = q.y * 0.11 + 1.3 * vnoise2(vec2(s * 0.028, 3.0)) + 0.35 * vnoise2(vec2(s * 0.13, 9.0));
      float band_ = fract(st_), own_ = smoothstep(0.35, 0.6, vnoise2(vec2(s * 0.07 + floor(st_) * 7.3, 15.0))) * smoothstep(2.0, 7.0, above);
      rock *= 1.0 - 0.2 * own_ * smoothstep(0.55, 0.85, band_) * smoothstep(0.3, 0.6, vnoise2(q * 0.23));
      rock += stone * 0.6 * own_ * smoothstep(0.82, 0.9, band_) * (1.0 - smoothstep(0.9, 0.99, band_)) * smoothstep(0.35, 0.7, vnoise2(q * 0.7));
      rock = mix(rock, vec3(0.004, 0.016, 0.022), own_ * smoothstep(0.78, 0.9, band_ + 0.25 * (vnoise2(q * 1.1) - 0.5)) * smoothstep(0.55, 0.72, vnoise2(q * vec2(0.34, 0.3) + 5.0)));
      float wood_ = smoothstep(0.55, 0.64, 0.62 * fb4(vec2(s * 0.075, q.y * 0.12 + 31.0)) + 0.26 * vnoise2(vec2(bw * 2.3, q.y * 0.085))
        + 0.2 * vnoise2(q * vec2(0.55, 1.05)) - 0.04 * smoothstep(0.35, 0.65, butt)) * smoothstep(1.5, 5.0, above);
      rock = mix(rock, vec3(0.0016, 0.0052, 0.0118) * (0.8 + 0.6 * vnoise2(q * 1.7)), wood_ * 0.88);
      rock = mix(rock, vec3(0.008, 0.022, 0.036), smoothstep(0.8, -0.8, above));
      rock += vec3(0.036, 0.056, 0.112) * exp(-max(base + crown - q.y, 0.0) / 1.3) * (0.12 + 0.88 * m2) * smoothstep(0.42, 0.75, vnoise2(vec2(s * 0.31, 9.0))) * (0.4 + 0.6 * vnoise2(q * 1.3));
      rock *= 1.0 - 0.4 * exp(-sq((q.x - 33.0 + 1.5 * (vnoise2(vec2(q.y * 0.13, 1.0)) - 0.5)) / 4.5)) * step(0.0, above);
      rock = mix(rock, skyH * 1.05, 0.07);
      vec2 ST[9] = vec2[9](vec2(39.0, -2.0), vec2(49.5, 4.0), vec2(40.5, 10.0), vec2(48.0, 14.0), vec2(39.5, 20.0), vec2(50.0, 25.5), vec2(42.0, 30.5), vec2(48.5, 35.0), vec2(45.0, 39.5));
      float up_ = (topB(45.0) - 0.6 + 2.0) / 41.5;
      for (int i = 1; i < 9; i++) ST[i].y = (ST[i].y + 2.0) * up_ - 2.0;
      for (int i = 0; i < 8; i++){
        vec2 a = ST[i], b = ST[i + 1], ab = b - a;
        float h_ = clamp(dot(q - a, ab) / dot(ab, ab), 0.0, 1.0);
        float dl = length(q - a - ab * h_);
        rock += vec3(0.016, 0.026, 0.05) * smoothstep(0.55 + fw_, 0.15, dl) * smoothstep(0.35, 0.6, vnoise2(q * 0.8));
      }
      over(acc, rock, k);
      for (int i = 0; i < 14; i++){
        vec3 h_ = hashI3(ivec3(i, 47, 5));
        if (h_.z < 0.22) continue;
        float u_ = clamp((float(i) + 0.9 * h_.x) * 0.57, 0.0, 7.999);
        int m = int(u_);
        vec2 lp = mix(ST[m], ST[m + 1], fract(u_)) + vec2((h_.y - 0.5) * 1.8, 0.5 + 0.8 * fract(h_.x * 7.0));
        float dd = length(q - lp), size = 0.13 + 0.36 * h_.y * h_.y, lum = 0.3 + 1.0 * sq(fract(h_.z * 5.0));
        float flick = 0.85 + 0.15 * sin(uTime * w * (23.0 + float(i % 3) * 7.0) + float(i) * 2.1);
        vec2 sq_ = q - lp;
        over(acc, vec3(0.34, 0.13, 0.035) * flick * lum, 0.55 * smoothstep(0.05, -0.25, sq_.y) * exp(-sq(sq_.x / (0.3 - 0.7 * min(sq_.y, 0.0))) - sq((sq_.y + 0.4) / 0.32)));
        over(acc, vec3(1.3, 0.56, 0.14) * flick * lum, smoothstep(size + fw_, size * 0.3, dd) * 0.92);
        over(acc, vec3(0.45, 0.17, 0.045) * flick * lum, exp(-dd * dd * 1.4) * 0.16);
      }
    }
    {
      vec2 tc = vec2(45.0, topB(45.0) - 0.6), tq = (q - tc) / 1.35;
      vec2 bq = q - tc;
      float half_ = 3.4 - 0.42 * bq.y + 1.6 * (vnoise2(vec2(bq.y * 0.5, 3.0)) - 0.5);
      float kb = smoothstep(fw_, -fw_, max(abs(bq.x) - half_, max(bq.y - 0.1 - 0.8 * (vnoise2(vec2(bq.x * 0.9, 1.0)) - 0.5) * step(3.0, abs(bq.x)), -12.0 - bq.y)));
      if (kb > 0.0){
        vec3 base_ = cliff(q * 1.3 + 7.0, mix(vec3(0.0024, 0.0075, 0.024), vec3(0.0058, 0.016, 0.048), m1), 1.0, 1.0) + vec3(0.016, 0.028, 0.058) * smoothstep(-0.9, 0.2, bq.y) * (0.25 + 0.75 * m2);
        over(acc, base_, kb * smoothstep(-12.0, -5.0, bq.y));
      }
      float pd = pavilion(tq) * 1.35;
      float kt = smoothstep(fw_, -fw_, pd);
      if (kt > 0.0){
        vec3 wood = vec3(0.003, 0.006, 0.016) + vec3(0.035, 0.056, 0.11) * smoothstep(-0.02, 0.1, pavilion(tq + vec2(0.1, 0.3))) * step(3.0, tq.y) * (0.3 + 0.7 * m2);
        wood = mix(wood, vec3(1.3, 0.62, 0.18), towerGlow(tq));
        over(acc, wood, kt);
      }
      {
        vec2 sq2 = tq / 0.8;
        float lift_ = (sq2.x - 2.2) * 0.16;
        float ds = max(abs(sq2.x - 2.85) - 0.65, abs(sq2.y - 1.75 - lift_) - 1.35);
        ds = min(ds, max(max(sq2.x - 4.9, 2.2 - sq2.x), max(sq2.y - (3.95 + lift_ - max(sq2.x - 3.3, 0.0) * 0.5), 2.9 + lift_ - sq2.y)));
        ds = min(ds, max(max(sq2.x - 3.5, 2.6 - sq2.x), max(sq2.y - (6.55 - (sq2.x - 2.6) * 0.8), 5.4 + lift_ - sq2.y)));
        float ks = smoothstep(fw_, -fw_, ds * 0.8 * 1.35);
        if (ks > 0.0){
          float slot = smoothstep(0.2, 0.14, abs(sq2.x - 2.9)) * smoothstep(0.8, 1.0, sq2.y - lift_) * smoothstep(2.3, 2.1, sq2.y - lift_);
          vec3 side2 = mix(vec3(0.0022, 0.0045, 0.012), vec3(0.6, 0.27, 0.07), slot * 0.75);
          over(acc, side2, ks * (1.0 - kt));
        }
      }
      vec2 gq = (tq - vec2(0.0, 1.8)) * vec2(0.35, 0.5);
      over(acc, vec3(0.45, 0.19, 0.055), exp(-dot(gq, gq)) * 0.14);
    }
    float lip = topB(33.0) + 0.6;
    if (q.y < lip && abs(q.x - 33.0) < 14.0){
      float drop = lip - q.y;
      float cx = 33.0 + 0.2 * sin(drop * 0.13) + 0.45 * smoothstep(9.5, 13.5, drop) - 0.25 * smoothstep(23.0, 26.5, drop);
      float ledge = exp(-sq((drop - 11.8) / 1.1)) + exp(-sq((drop - 25.0) / 1.3));
      float half_ = 0.55 + drop * 0.028 + 0.5 * ledge;
      float fz = drop * 0.45 - uTime * 30.0 / ${T.toFixed(1)};
      half_ *= 0.7 + 0.6 * pvalue2(vec2(q.x * 0.7, fz), vec2(64.0, 30.0));
      float x = (q.x - cx) / half_;
      float fy = drop * 0.22 - uTime * 22.0 / ${T.toFixed(1)};
      float streak = 0.6 * pvalue2(vec2(q.x * 2.6, fy), vec2(64.0, 22.0)) + 0.4 * pvalue2(vec2(q.x * 6.0, fy * 2.0), vec2(64.0, 44.0));
      float body = exp(-x * x * 1.8) * smoothstep(0.0, 2.5, drop);
      float strand = smoothstep(0.24, 0.62, pvalue2(vec2(q.x * 1.5 + 0.6 * sin(drop * 0.21), drop * 0.085), vec2(64.0, 64.0)));
      strand = mix(1.0, 0.4 + 0.85 * strand, smoothstep(3.0, 8.0, drop) * (1.0 - ledge * 0.7));
      float bead = pvalue2(vec2(q.x * 9.0, fy * 3.5), vec2(64.0, 77.0));
      float side_ = 0.0;
      for (int i = 0; i < 2; i++){
        float fi = float(i), from = 9.0 + 12.0 * fi;
        float cx2 = cx + (i == 0 ? -1.0 : 1.0) * (1.1 + 0.11 * max(drop - from, 0.0)) + 0.3 * sin(drop * 0.29 + fi * 2.0);
        float th = (q.x - cx2) / (0.2 + 0.016 * max(drop - from, 0.0));
        side_ = max(side_, exp(-th * th) * smoothstep(from, from + 2.0, drop) * smoothstep(from + 16.0, from + 9.0, drop));
      }
      side_ *= 0.55 + 0.6 * pvalue2(vec2(q.x * 4.0, fy * 2.5), vec2(64.0, 55.0));
      float ribbon = saturate(body * strand * (0.28 + 0.6 * smoothstep(0.4, 0.8, streak) + 0.45 * smoothstep(0.62, 0.9, bead) + 0.25 * ledge) + side_ * 0.6);
      vec3 water = mix(vec3(0.05, 0.1, 0.2), vec3(0.24, 0.36, 0.58), saturate(smoothstep(0.35, 0.8, streak) * 0.65 + smoothstep(0.6, 0.95, bead) * 0.6 + 0.15 * m2 + 0.3 * ledge));
      over(acc, water, ribbon * 0.82);
      float veil = exp(-sq((q.x - cx - 0.35 * sin(drop * 0.17)) / (0.9 + 0.17 * max(drop - 14.0, 0.0)))) * smoothstep(13.0, 27.0, drop)
        * (0.45 + 0.75 * pvalue2(vec2(q.x * 0.8, drop * 0.2 - uTime * 30.0 / ${T.toFixed(1)}), vec2(64.0, 30.0)));
      over(acc, mix(mist * 1.25, water, 0.4), saturate(veil * 0.75));
    }
    float mt = -3.5 + 15.0 * (fb4(vec2(q.x * 0.022, 13.0) + drift) - 0.5) + 6.0 * (fb4(vec2(q.x * 0.08, q.y * 0.22) - drift * 2.0) - 0.5);
    float km = 1.0 - smoothstep(mt - 7.0, mt + 7.5, q.y);
    float spray = exp(-sq((q.x - 34.0) / 11.0) - sq((q.y - mt - 6.0) / 7.0)) * (0.6 + 0.8 * fb4(vec2(q.x * 0.2, q.y * 0.2) + drift * 4.0));
    float wisp = exp(-sq((q.y - 15.0 - 7.0 * fb4(vec2(q.x * 0.017, 2.0) + drift)) / 3.6)) * smoothstep(0.45, 0.72, fb4(vec2(q.x * 0.045, q.y * 0.16) + drift * 3.0));
    over(acc, mist * (0.8 + 0.4 * fb4(vec2(q.x * 0.03, q.y * 0.11) + drift)), saturate(km * 0.8 + spray * 0.7 + wisp * 0.45));
    float ptop = 17.0 + 10.0 * (fb4(vec2(q.x * 0.05, 31.0) + drift * 1.5) - 0.5) + 7.0 * (fb4(vec2(q.x * 0.11, q.y * 0.14) - drift * 2.0) - 0.5);
    float pk = (1.0 - smoothstep(ptop - 7.0, ptop + 5.0, q.y)) * exp(-sq((q.x + 68.0) / 36.0));
    if (pk > 0.0) over(acc, mist * (0.92 + 0.5 * fb4(vec2(q.x * 0.04, q.y * 0.16) + drift * 2.5)), pk * 0.88);
  }

  if (rd.y < 0.01){
    rank(acc, rd, 250.0, 21.0, 3.2, -3.4, 11.0, mist, skyH, m2, drift);
    rank(acc, rd, 165.0, 15.0, 2.6, -3.3, 19.0, mist, skyH, m2, drift);
  }

  if (rd.y < 0.28){
    vec2 q = ringHit(rd, 135.0);
    float fw_ = max(135.0 * pix, 0.08);
    float yj = vnoise2(vec2(q.y * 0.26, 9.0)) - 0.5;
    float s = q.x + 2.6 * yj;
    float kside, kup;
    float kd = karst(q, kside, kup);
    float kk = smoothstep(fw_, -fw_, kd);
    if (kk > 0.0){
      vec3 stone = mix(vec3(0.0017, 0.0052, 0.017), vec3(0.0042, 0.0112, 0.033), m1);
      vec3 rock = max(stone + (cliff(vec2(q.x, q.y) * 2.4 + 31.0, stone, 1.0, -1.0) - stone) * 1.6, stone * 0.25);
      float rib = q.x * 0.34 + 1.6 * vnoise2(vec2(q.x * 0.11, q.y * 0.09)) + 0.5 * vnoise2(q * vec2(0.5, 0.2));
      float rs_ = vnoise2(vec2(rib + 0.24, 7.0)) - vnoise2(vec2(rib, 7.0));
      rock *= 1.0 + clamp(rs_ * 2.6, -0.45, 0.9);
      rock *= 1.0 + 1.1 * smoothstep(0.15, 0.95, kside) * (0.3 + 0.7 * smoothstep(0.35, 0.65, vnoise2(q * vec2(0.6, 0.35)))) - 0.25 * smoothstep(0.1, -0.8, kside);
      rock = mix(rock, vec3(0.0016, 0.0065, 0.011), smoothstep(1.2, -0.4, kup));
      rock += vec3(0.14, 0.21, 0.36) * (0.25 + 0.75 * m2) * 0.22 * smoothstep(-0.7, 0.0, kd) * smoothstep(0.5, 0.95, kside) * smoothstep(0.35, 0.7, vnoise2(vec2(q.y * 0.7, 5.0)));
      over(acc, rock, kk);
    }
    float base = topA(s);
    float crown = 0.62 * crowns(s * 1.6, 1.0) * smoothstep(-6.0, 0.0, base) * smoothstep(4.5, 8.5, abs(q.x + 29.0));
    float k = smoothstep(-fw_, fw_, base + crown - q.y);
    float py = topA(-29.0) - 0.2;
    float pd = pavilion(vec2(q.x + 29.0, q.y - py));
    float kp = smoothstep(fw_ * 1.5, -fw_ * 1.5, pd);
    vec3 rim = vec3(0.14, 0.21, 0.36) * (0.25 + 0.75 * m2);
    if (k > 0.0){
      vec3 rock = cliff(vec2(s, q.y) * 2.4, mix(vec3(0.0013, 0.004, 0.013), vec3(0.0034, 0.009, 0.027), m1), 1.0, s);
      rock += vec3(0.04, 0.016, 0.004) * exp(-length(vec2((q.x + 29.0) * 0.34, (q.y - py) * 0.9))) * step(q.y, py + 0.1) * smoothstep(0.35, 0.75, vnoise2(q * vec2(0.9, 2.4)));
      rock = mix(rock, vec3(0.002, 0.007, 0.013), smoothstep(0.6, -0.6, base - q.y));
      float flank = (topA(s + 0.3) - topA(s - 0.3)) / 0.6;
      rock += rim * exp(-max(base + crown - q.y, 0.0) / 0.45) * 0.34 * smoothstep(0.42, 0.72, vnoise2(vec2(s * 0.9, 2.0))) * (1.0 - smoothstep(0.8, 2.5, abs(flank)));
      over(acc, rock, k);
    }
    vec2 tq = vec2(q.x + 29.0, q.y - py);
    vec2 lq = (tq - vec2(0.0, 1.5)) * vec2(0.45, 0.6);
    float lamp = exp(-dot(lq, lq) * 1.1);
    over(acc, vec3(0.55, 0.24, 0.07), lamp * 0.18);
    if (kp > 0.0){
      vec3 wood = vec3(0.004, 0.0055, 0.011) + rim * 0.55 * smoothstep(-0.02, 0.06, pavilion(tq + vec2(0.1, 0.2))) * step(2.6, tq.y);
      wood += vec3(0.05, 0.02, 0.006) * lamp;
      float gw = towerGlow(tq);
      wood = mix(wood, vec3(1.25, 0.6, 0.17) * (0.75 + 0.5 * vnoise2(tq * 2.3)), gw);
      over(acc, wood, kp);
    }
    for (int i = 0; i < 5; i++){
      if (i == 2) continue;
      vec3 h_ = hashI3(ivec3(i, 53, 9));
      vec2 lp = vec2(-29.0 + 3.0 + float(i) * 1.25 + (h_.x - 0.5) * 1.4, py - 0.5 - float(i) * 0.78 + (h_.y - 0.5) * 0.9);
      if (i == 4) lp += vec2(-0.55, -1.35);
      float size = (0.14 + 0.16 * h_.z) * (i == 0 ? 1.25 : i == 1 ? 0.75 : i == 3 ? 1.0 : 0.62);
      float lum = i == 0 ? 1.0 : i == 1 ? 0.7 : i == 3 ? 0.9 : 0.55;
      vec2 sq_ = q - lp;
      float dd = length(sq_), seen_ = i == 3 ? smoothstep(-fw_, fw_, dot(sq_, vec2(-0.45, 0.9)) + 0.02) : 1.0;
      over(acc, vec3(0.34, 0.13, 0.035) * lum, 0.6 * smoothstep(0.02, -0.2, sq_.y) * exp(-sq(sq_.x / (0.25 - 0.7 * min(sq_.y, 0.0))) - sq((sq_.y + 0.34) / 0.28)));
      over(acc, vec3(1.25, 0.55, 0.14) * lum * (0.85 + 0.3 * h_.y), smoothstep(size + fw_, size * 0.3, dd) * 0.92 * seen_);
      over(acc, vec3(0.55, 0.22, 0.055) * lum, exp(-dd * dd * 2.4) * 0.16);
    }
    float pa = pine(vec2(q.x + 36.6, q.y - topA(-36.6) + 0.5) / 1.15, -0.1, 3.0) * 1.15;
    float kt = smoothstep(fw_, -fw_, pa);
    if (kt > 0.0){
      vec3 leafC = vec3(0.0012, 0.005, 0.009) + rim * 0.22 * smoothstep(0.3, 0.0, -pa) * smoothstep(0.35, 0.7, vnoise2(q * 2.6));
      over(acc, leafC, kt);
    }
    float hz = exp(-sq((q.x + 29.0) / 16.0) - sq((q.y - py - 2.0) / 7.0)) * (0.7 + 0.6 * fb4(vec2(q.x * 0.12, q.y * 0.4) + drift * 2.0));
    over(acc, skyH * 1.05, saturate(hz * 0.16) * step(0.001, kp + kt + k));
    float mt = -1.4 + 4.6 * (fb4(vec2(q.x * 0.05, 21.0) + drift * 1.3) - 0.5);
    float km = 1.0 - smoothstep(mt - 2.0, mt + 3.6, q.y);
    over(acc, mist * (0.62 + 0.5 * fb4(vec2(q.x * 0.08, q.y * 0.3) + drift * 2.0)), km * 0.92);
  }

  if (rd.y < 0.0){
    rank(acc, rd, 108.0, 11.0, 2.1, -3.0, 29.0, mist * 0.95, skyH, m2, drift);
    rank(acc, rd, 74.0, 8.5, 1.7, -2.7, 37.0, mist * 0.86, skyH, m2, drift);
    rank(acc, rd, 50.0, 6.5, 1.4, -2.4, 43.0, mist * 0.76, skyH, m2, drift);
  }
  if (acc.a <= 0.002) discard;
  o = vec4(acc.rgb, acc.a);
}`;

  const MIST_FS = `
#include <common>
#include <noise>
#include <camera>
#include <shadowmap>
uniform sampler2D uSceneDepth;
uniform vec3 uMoonDir, uMoonCol, uAmb;
uniform vec4 uLP[8], uLC[8];
uniform vec4 uPuff[6];
uniform float uPuffK[6];
uniform vec3 uDrift;
out vec4 o;
float density(vec3 p){
  float h = max(p.y, 0.0);
  float farK = smoothstep(9.0, 20.0, length(p.xz));
  float n = vnoise(p * vec3(0.55, mix(1.2, 0.45, farK), 0.55) + uDrift) * 0.65 + mix(vnoise(p * vec3(1.8, 2.6, 1.8) - uDrift * 1.6), 0.5, farK) * 0.35;
  float away = smoothstep(2.8, 9.0, length(p.xz * vec2(0.9, 1.0) - vec2(0.0, -0.5)));
  float d = exp(-h / 0.4) * smoothstep(0.5, 0.78, n) * (0.04 + 0.11 * away);
  d += 0.0017 * exp(-h / 7.0) * (0.5 + n);
  d += 0.017 * away * exp(-h / 2.0) * smoothstep(0.35, 0.75, n);
  d += 0.0068 * exp(-h / 4.0) * smoothstep(5.0, 9.0, length(p.xz - vec2(0.0, 1.0))) * (0.55 + 0.9 * n);
  float bank = exp(-sq((p.z + 7.4 + 1.2 * (n - 0.5) * 4.0) / 0.9)) * 0.055 + exp(-sq((p.z + 13.5 + 2.0 * (n - 0.5) * 4.0) / 1.7)) * 0.062 + exp(-sq((p.z + 24.0 + 3.0 * (n - 0.5) * 4.0) / 3.5)) * 0.045;
  d += bank * exp(-max(h - 0.7, 0.0) / 1.9) * (0.3 + 1.1 * smoothstep(0.3, 0.72, n));
  d *= 1.0 - 0.6 * smoothstep(3.0, 0.5, p.z) * 0.0 - 0.55 * (1.0 - smoothstep(3.0, 4.6, max(abs(p.x), p.z + 0.5)));
  vec2 oq = p.xz - vec2(0.0, 4.3);
  d *= smoothstep(-5.0, -0.6, p.y);
  d *= 1.0 - 0.9 * (1.0 - smoothstep(0.22, 0.48, abs(atan(oq.x, -oq.y) - ${Math.atan2(MOON[0], -MOON[2]).toFixed(4)}))) * smoothstep(10.0, 19.0, length(oq));
  for (int i = 0; i < 6; i++){
    if (uPuffK[i] <= 0.0) continue;
    vec3 q = (p - uPuff[i].xyz) * vec3(1.0, 1.7, 1.0);
    float r = uPuff[i].w;
    float l = length(q);
    if (l > r * 1.8) continue;
    float lump = vnoise(p * 4.6 + uDrift * 3.0) * 0.62 + vnoise(p * 11.0) * 0.38;
    d += uPuffK[i] * smoothstep(1.15, 0.45, l / r + (lump - 0.5) * 2.6) * smoothstep(0.18, 0.75, lump) * 1.5;
  }
  return d;
}
float moonVis(vec3 p){
  vec4 c = uShadowVP * vec4(p, 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0))) || q.z > 1.0) return 1.0;
  return texture(uShadowMap, vec3(q.xy, q.z - 0.0015));
}
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 rd = rayDir(gl_FragCoord.xy);
  float z = textureLod(uSceneDepth, uv, 0.0).r;
  float dist = z >= 0.999999 ? 55.0 : length(worldFromNdc(vec3(uv, z) * 2.0 - 1.0) - uCamPos);
  float tmax = min(dist, 38.0);
  const int N = 44;
  float j = fxStratum(gl_FragCoord.xy, 0.0);
  float mu = dot(rd, uMoonDir);
  const float g = 0.62;
  float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.16 + 0.05;
  vec3 sc = vec3(0.0);
  float tr = 1.0, prev = 0.0;
  for (int i = 1; i <= N; i++){
    float f = float(i) / float(N);
    float t = tmax * pow(f, 1.45);
    float dt = t - prev;
    vec3 p = uCamPos + rd * (prev + dt * j);
    prev = t;
    float d = density(p);
    if (d <= 1e-4) continue;
    vec3 L = uMoonCol * phase * moonVis(p) + uAmb;
    for (int k = 0; k < 8; k++){
      if (uLC[k].r + uLC[k].g + uLC[k].b <= 0.0) continue;
      vec3 dl = uLP[k].xyz - p;
      L += uLC[k].rgb / (dot(dl, dl) + 0.45) * 0.045;
    }
    float a = 1.0 - exp(-d * dt);
    sc += tr * a * L;
    tr *= 1.0 - a;
    if (tr < 0.02) break;
  }
  o = vec4(sc, 1.0 - tr);
}`;
  const MIST_UP_FS = `
#include <common>
#include <noise>
#include <camera>
#include <strata>
uniform sampler2D uMist, uSceneDepth;
uniform vec3 uMoonDir;
uniform float uInsert;
out vec4 o;
float lin(float z){ float n = 0.05, f = 500.0; return 2.0 * n * f / (f + n - (z * 2.0 - 1.0) * (f - n)); }
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float dc = lin(textureLod(uSceneDepth, uv, 0.0).r);
  ivec2 size = textureSize(uMist, 0);
  vec2 st = uv * vec2(size) - 0.5;
  vec2 f = fract(st); ivec2 i0 = ivec2(floor(st));
  vec4 sum = vec4(0.0); float ws = 0.0;
  for (int k = 0; k < 4; k++){
    ivec2 off = ivec2(k & 1, k >> 1);
    ivec2 q = clamp(i0 + off, ivec2(0), size - 1);
    float d = lin(textureLod(uSceneDepth, (vec2(q) + 0.5) / vec2(size), 0.0).r);
    float w = (off.x == 1 ? f.x : 1.0 - f.x) * (off.y == 1 ? f.y : 1.0 - f.y);
    w *= 1.0 / (0.02 + abs(d - dc) / max(dc, 0.5));
    float reach = min(1.0, pow(max(dc, 0.3) / max(d, 0.3), 1.5));
    sum += texelFetch(uMist, q, 0) * w * reach; ws += w;
  }
  o = sum / max(ws, 1e-5);
  float ang = acos(clamp(dot(rayDir(gl_FragCoord.xy), uMoonDir), -1.0, 1.0));
  vec3 hc = mix(vec3(1.0, 0.86, 0.66), vec3(0.62, 0.74, 1.0), smoothstep(0.022, 0.11, ang));
  hc = mix(hc, vec3(0.2, 0.38, 1.0), smoothstep(0.1, 0.34, ang));
  vec3 hd_ = rayDir(gl_FragCoord.xy);
  float wisps = vnoise(vec3(hd_.x * 24.0, hd_.y * 85.0 + hd_.x * 9.0, hd_.z * 24.0)) * 0.65 + vnoise(vec3(hd_.x * 57.0, hd_.y * 160.0, hd_.z * 57.0)) * 0.35;
  float halo = 0.042 * exp(-max(ang - 0.017, 0.0) / 0.022) + (0.01 * exp(-ang / 0.085) + 0.0028 * exp(-ang / 0.28)) * (1.0 - 0.6 * uInsert);
  halo *= (0.55 + 0.9 * smoothstep(0.2, 0.8, wisps)) * (0.98 + 0.04 * fxStratum(gl_FragCoord.xy, 5.0));
  o.rgb += hc * halo * smoothstep(12.0, 34.0, dc);
  vec4 m = uViewProj * vec4(uCamPos + uMoonDir * 100.0, 1.0);
  if (m.w > 0.0 && ang < 1.1){
    vec2 muv = m.xy / m.w * 0.5 + 0.5;
    const int NS = 56;
    vec2 step_ = (muv - uv) / float(NS);
    float jit = fxStratum(gl_FragCoord.xy, 3.0);
    float acc = 0.0, wsum = 0.0, decay = 1.0;
    for (int i = 0; i < NS; i++){
      vec2 q = uv + step_ * (float(i) + jit);
      float inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
      float deep = mix(1.0, smoothstep(9.0, 22.0, lin(textureLod(uSceneDepth, q, 0.0).r)), inside);
      acc += deep * decay; wsum += decay; decay *= 0.965;
    }
    acc /= wsum;
    float shaft = exp(-ang / 0.3) * acc * acc * smoothstep(2.5, 9.0, dc);
    o.rgb += mix(vec3(0.55, 0.7, 1.0), hc, 0.35) * shaft * 0.038;
  }
}`;

  FX.register({
    id: 'blades',
    title: 'Blade dance',
    order: 20,
    blurb: 'Three swords fight on their own in a moonlit bamboo grove: steel meets steel, sparks skip across the wet paving, and one great slash drops three culms into the puddles.',
    duration: T,
    simRate: 60,
    lens: { radius: 0.017 },
    preroll: 2,
    taa: 0.8,
    create(ctx) {
      const G = ctx.G, gl = G.gl;

      const world = ctx.world({
        preset: 'night', shadowRadius: 20, shadowCenter: [0, 0, -6],
        sky: {
          sunDir: MOON, sun: [1.5, 1.76, 2.42], top: [0.0024, 0.0037, 0.0165], horizon: [0.0095, 0.031, 0.052], below: [0.003, 0.005, 0.009],
          ambSky: [0.07, 0.122, 0.198], ambGround: [0.024, 0.03, 0.038], disc: 0.42, clouds: 0, cirrus: 0, moonSize: 0.96, galaxy: 0.3, stars: 0.1,
          ridge: [0.19, 0.085, 0.016, 0.55], ridgeStyle: 'mountains', ridgeCol: [0.004, 0.01, 0.028], fog: [0.01, 0.17, 0, 0.8], exposure: 1.36, lakes: 0, forest: 0.8, wood: [0.006, 0.014, 0.022],
        },
        terrain: {
          size: 300, inner: 22, grid: ctx.pick({ low: 192, medium: 256, high: 320, ultra: 448 }),
          height: `float fxHeight(vec2 p){
  float d = max(abs(p.x) - 5.0, max(p.y - 6.8, -p.y - 4.6)) + 0.7 * tfbm(p * 0.55, 3);
  float out_ = smoothstep(0.0, 2.0, d);
  float mound = out_ * (0.12 + 0.42 * max(tfbm(p * 0.22 + 3.0, 4), -0.2) + 0.05 * tfbm(p * 1.7, 3));
  vec2 q = p - vec2(0.0, 4.3);
  float r = length(q);
  float open_ = 1.0 - smoothstep(0.24, 0.5, abs(atan(q.x, -q.y) - ${Math.atan2(MOON[0], -MOON[2]).toFixed(4)}));
  float far = tstage(p, 38.0, 115.0) * (12.0 + 5.0 * tfbm(p * 0.011, 3));
  far += smoothstep(24.0, 50.0, r) * (6.0 * tridge(p * 0.05, 4) + 1.6 * tridge(p * 0.2, 3) - 1.5);
  return mound + far * (1.0 - open_) - open_ * 34.0 * smoothstep(19.0, 40.0, r);
}`,
          layers: { base: 'bambooLitter', patch: 'moss', cliff: 'rock', peak: 'bladeStone' },
          macro: 0.2, splat: SPLAT, mod: GROUND_MOD,
          uniforms: { uRefl: null, uReflOn: 0, uScarS: new Float32Array(40), uScarK: new Float32Array(40), uScarFade: 0, uBladeA: new Float32Array(12), uBladeB: new Float32Array(12), uTrP: new Float32Array(96), uTrC: new Float32Array(9),
            uOcc: new Float32Array(96), uFlashP: new Float32Array(8), uFlashI: new Float32Array(6), uPlant: new Float32Array(8), uLandA: new Float32Array(12), uLandT: new Float32Array(3) },
        },
        rocks: {
          style: 'granite', cover: 'moss', coverAmount: 0.66, wet: 0.34, tint: [1.12, 1.16, 1.2], strata: 0.22, layout: 'none', talus: false,
          place: rockPlan(),
        },
        plants: { set: { fern: 0.8, broadleaf: 0.04 }, tint: [0.48, 0.58, 0.8], mask: fernMask, radius: 24, maxDist: 30, seed: 5 },
        grass: {
          species: 'meadow', density: 0.34, height: 0.2, width: 0.9, follow: false, sparse: 0.0, radius: 20, clearing: 0,
          mask: (x, z) => {
            if (Math.abs(z + 4.36) < 0.24 && Math.abs(x) < 4.6) return FX.noise1(x * 2.3, 5) > 0.1 ? 1 : 0;
            if (Math.abs(Math.abs(x) - 4.6) < 0.2 && z > -4.2 && z < 2.5) return 0.6;
            if ([...CUTS.map((k) => [k.x, k.z]), ...MATES].some(([px, pz]) => { const q = Math.hypot(x - px, (z - pz) * 1.4); return q > 0.13 && q < 0.3; })) return 0.4;
            return BOULDERS.some(([, , bx, bz, s_]) => { const q = Math.hypot(x - bx, z - bz); return q > s_ * 0.95 && q < s_ * 1.5; }) ? 0.5 : 0;
          },
          colors: { root: [0.01, 0.02, 0.006], mid: [0.03, 0.07, 0.018], tip: [0.09, 0.15, 0.04] },
        },
      });

      const mossProg = ctx.program(MOSS_FS, { vs: MOSS_VS, name: 'blades/moss' });
      const mossMeshes = mossPlan(world.rocks ? world.rocks.placed : []).map((list, k) => {
        const m = new IMesh(G, mossGeometry(k + 1), [4, 4, 4], Math.max(list.length, 1));
        for (const it of list) m.push(it);
        m.upload();
        return m;
      });
      const lichenProg = ctx.program(LICHEN_FS, { vs: MOSS_VS, name: 'blades/lichen' });
      const lichenMeshes = lichenPlan(world.rocks ? world.rocks.placed : []).map((list, k) => {
        const m = new IMesh(G, lichenGeometry(k + 1), [4, 4, 4], Math.max(list.length, 1));
        for (const it of list) m.push(it);
        m.upload();
        return m;
      });
      world.items.push({
        draw: (w, f) => {
          G.bind(f.scene);
          G.setState({ depthTest: true, depthWrite: true });
          const u = { ...f.camera.uniforms(f.width, f.height), ...w.uniforms(), uTime: f.time, uMoonDir: MOON };
          for (const m of lichenMeshes) m.draw(lichenProg, u);
          for (const m of mossMeshes) m.draw(mossProg, u);
        },
      });
      const vistaProg = ctx.program(VISTA_FS, { vs: VISTA_VS, name: 'blades/vista' });
      const drawVista = (f) => G.pass(vistaProg, f.scene, { ...f.camera.uniforms(f.width, f.height), ...world.uniforms(), uTime: f.time }, { depthTest: true, depthWrite: false, blend: 'premult' });

      const P = (fs, vs, name) => ctx.program(world.defines + fs, { vs: world.defines + vs, name: 'blades/' + name });
      const culmProg = P(CULM_FS, CULM_VS, 'culm');
      const culmDepth = P(CULM_DEPTH_FS, CULM_VS, 'culm-depth');
      const sprayProg = P(SPRAY_FS, SPRAY_VS, 'spray');
      const sprayDepth = P(LEAFDEPTH_FS, SPRAY_VS, 'spray-depth');
      const leafProg = P(SPRAY_FS, LEAF_VS, 'leaf');
      const capProg = P(CAP_FS, CAP_VS, 'cap');
      const swordProg = P(SWORD_FS, SWORD_VS, 'sword');
      const swordDepth = P(SWORD_DEPTH_FS, SWORD_VS, 'sword-depth');
      const tasselProg = P(TASSEL_FS, TASSEL_VS, 'tassel');
      const splinterProg = P(SPLINTER_FS, SPLINTER_VS, 'splinter');
      const sheetProg = ctx.program(SHEET_FS, { vs: SHEET_VS, name: 'blades/sheet' });
      const rootProg = P(ROOT_FS, ROOT_VS, 'root'), rootDepth = P(BED_DEPTH_FS, ROOT_VS, 'root-depth');
      const chipProg = P(CHIP_FS, CHIP_VS, 'chip');
      const chipSets = PLANT.map((q, k) => {
        if (!q) return null;
        const rnd = FX.rng(331 + k), out = [], thrust = norm([q.d[0], 0, q.d[2]]);
        for (let j = 0; j < 7; j++) {
          const a = Math.atan2(thrust[2], thrust[0]) + (j === 0 ? 0.35 : j === 1 ? -2.5 : ((j - 1.4 + rnd() * 0.6) / 5) * TAU);
          const r = j < 2 ? 0.052 : 0.045 + 0.05 * rnd(), dir = [Math.cos(a), 0, Math.sin(a)];
          const size = j < 2 ? 0.074 - 0.012 * j : 0.022 + 0.026 * rnd(), tilt = j < 2 ? 0.6 : 0.12 + 0.4 * rnd();
          const axis = [dir[2], 0, -dir[0]];
          const at = [q.in[0] + dir[0] * r, size * (j < 2 ? 0.26 : 0.08), q.in[2] + dir[2] * r];
          out.push([...at, size, ...qmul(qaxis(axis, tilt), qaxis([0, 1, 0], rnd() * TAU)), j < 2 ? 0.7 : 0.6 + 0.3 * rnd(), rnd(), 0, 0]);
        }
        for (let j = 0; j < 46; j++) {
          const a = rnd() * TAU, r = 0.05 + 0.3 * Math.pow(rnd(), 1.8), dir = norm(add([Math.cos(a), 0, Math.sin(a)], scl(thrust, 0.7 * rnd())));
          const size = 0.0022 + 0.0085 * Math.pow(rnd(), 3);
          out.push([q.in[0] + dir[0] * r, size * 0.3, q.in[2] + dir[2] * r, size, ...qmul(qaxis([0, 1, 0], rnd() * TAU), qaxis([1, 0, 0], (rnd() - 0.5) * 0.6)), 0.55 + 0.4 * rnd(), rnd(), 0, 0]);
        }
        return out;
      });
      const shardGeo = (() => {
        const g = new Geo(), rnd = FX.rng(911);
        const n = 6, rim = Array.from({ length: n }, (_, i) => {
          const a = ((i + rnd() * 0.7) / n) * TAU, r = 0.55 + 0.45 * rnd();
          return [Math.cos(a) * r, Math.sin(a) * r];
        });
        const top = rim.map(([x, z]) => [x * 0.82, 0.22 + 0.16 * rnd() + 0.12 * x, z * 0.82]), bot = rim.map(([x, z]) => [x, -0.3, z]);
        const face = (pts) => {
          let nn = norm(cross(sub(pts[1], pts[0]), sub(pts[pts.length - 1], pts[0])));
          const mid = pts.reduce((a, p) => add(a, scl(p, 1 / pts.length)), [0, 0, 0]);
          if (dot(nn, mid) < 0) nn = scl(nn, -1);
          const ids = pts.map((p) => g.v(p, nn, [0, 0, 0]));
          for (let k = 1; k + 1 < ids.length; k++) g.tri(ids[0], ids[k], ids[k + 1]);
        };
        face(top);
        for (let i = 0; i < n; i++) face([top[i], top[(i + 1) % n], bot[(i + 1) % n], bot[i]]);
        const m = g.pack();
        return { verts: m.verts.slice(0, 2), index: m.index };
      })();
      const chipMesh = new IMesh(G, shardGeo, [4, 4, 4], 128);
      const fillChips = (w) => {
        chipMesh.clear();
        PLANT.forEach((q, k) => { if (q && w >= q.t && w < CUT_BACK) for (const c of chipSets[k]) chipMesh.push(c); });
        chipMesh.upload();
      };
      const rootMesh = new IMesh(G, bedGeometry([...CUTS.map((k) => [k.x, k.z, k.r]), ...MATES], (x, z) => world.heightAt(x, z), FEET), [4], 1);
      rootMesh.push([0, 0, 0, 0]);
      rootMesh.upload();
      const litterProg = P(LITTER_FS, LITTER_VS, 'litter');
      const litterMeshes = litterPlan((x, z) => world.heightAt(x, z), [...CUTS.map((k) => [k.x, k.z, k.r]), ...MATES]).map((list, k) => {
        const m = new IMesh(G, litterGeometry(k), [4, 4, 4], list.length);
        for (const it of list) m.push(it);
        m.upload();
        return m;
      });
      const mistProg = ctx.program(MIST_FS, { name: 'blades/mist' });
      const mistUp = ctx.program(MIST_UP_FS, { name: 'blades/mist-up' });
      const emptyVao = gl.createVertexArray();

      const grove = buildGrove();
      const ground = (x, z) => world.heightAt(x, z);
      const culmGeo = [
        culmGeometry(14, [[0.0, 1.07], [0.018, 1.13], [0.048, 0.975], [0.3, 1.0], [0.7, 0.995], [0.945, 1.008], [0.978, 1.035]], 32),
        culmGeometry(8, [[0.0, 1.08], [0.045, 0.985], [0.5, 1.0], [0.965, 1.03]], 32),
        culmGeometry(5, [[0.0, 1.05], [0.06, 0.98]], 14),
      ];
      const culmMesh = [0, 1, 2].map((lod) => {
        const list = grove.culms.filter((c) => c.lod === lod && !c.back);
        const m = new IMesh(G, culmGeo[lod], [4, 4, 4, 2], list.length);
        for (const c of list) {
          const L = lod === 2 ? c.H / 13 : c.L;
          m.push([c.x, ground(c.x, c.z) - 0.05, c.z, c.r, c.H, L, c.lean[0], c.lean[1], c.seed, c.age, 0, c.nearK ? 5 : 0, c.bend[0], c.bend[1]]);
        }
        m.upload();
        return m;
      });
      const backCulms = grove.culms.filter((c) => c.back), backSprays = grove.sprays.filter((s) => s.c.back);
      const backCulmMesh = new IMesh(G, culmGeo[1], [4, 4, 4, 2], Math.max(backCulms.length, 1));
      for (const c of backCulms) backCulmMesh.push([c.x, ground(c.x, c.z) - 0.05, c.z, c.r, c.H, c.L, c.lean[0], c.lean[1], c.seed, c.age, 0, 0, c.bend[0], c.bend[1]]);
      backCulmMesh.upload();
      const fallenMesh = new IMesh(G, culmGeo[1], [4, 4, 4, 2], grove.fallen.length);
      for (const c of grove.fallen) {
        const x1 = c.x + Math.cos(c.yaw) * c.len, z1 = c.z + Math.sin(c.yaw) * c.len;
        const y0 = ground(c.x, c.z) + c.r * 0.3, y1 = ground(x1, z1) + c.r * 0.3 + c.lift;
        fallenMesh.push([c.x, y0, c.z, c.r, c.len, 0.3, c.yaw, y1 - y0, c.seed, c.age, 0, 4, 0, 0]);
      }
      fallenMesh.upload();
      const sheathProg = P(SHEATH_FS, SHEATH_VS, 'sheath');
      const sheathList = sheathPlan(grove.culms, ground);
      const sheathMesh = new IMesh(G, sheathGeometry(), [4, 4, 4], Math.max(sheathList.length, 1));
      for (const it of sheathList) sheathMesh.push(it);
      sheathMesh.upload();
      const cutMesh = new IMesh(G, culmGeo[0], [4, 4, 4, 2], 9);
      const sprayGeo = [sprayGeometry(1, 3, 5, 6), sprayGeometry(2, 2, 6, 6), sprayGeometry(3, 3, 4, 3, 1.3), sprayGeometry(4, 2, 4, 2, 1.75),
        sprayGeometry(5, 3, 4, 5), sprayGeometry(6, 1, 6, 5)];
      const sprayMesh = [];
      const addSprays = (list, geo) => {
        const m = new IMesh(G, geo, [4, 4, 4], list.length);
        for (const s of list) m.push([s.p[0], ground(s.c.x, s.c.z) + s.p[1], s.p[2], s.s, ...s.q, s.seed, s.u, s.cut + (s.swing ? 0.25 : 0), s.c.seed]);
        m.upload();
        sprayMesh.push(m);
        return m;
      };
      const nearPick = (a, b) => grove.sprays.filter((s) => s.lod === 0 && s.seed >= a && s.seed < b);
      const nearA = nearPick(0, 0.3), nearB = nearPick(0.3, 0.56), nearC = nearPick(0.56, 0.82), nearD = nearPick(0.82, 1.01);
      const midS = grove.sprays.filter((s) => s.lod === 1 && !s.c.back), farS = grove.sprays.filter((s) => s.lod === 2);
      addSprays(nearA, sprayGeo[0]);
      addSprays(nearB, sprayGeo[1]);
      addSprays(midS, sprayGeo[2]);
      addSprays(farS, sprayGeo[3]);
      const cutSprayMesh = addSprays(grove.cutSprays, sprayGeo[1]);
      const backSprayMesh = new IMesh(G, sprayGeo[2], [4, 4, 4], Math.max(backSprays.length, 1));
      for (const s of backSprays) backSprayMesh.push([s.p[0], ground(s.c.x, s.c.z) + s.p[1], s.p[2], s.s, ...s.q, s.seed, s.u, s.cut, s.c.seed]);
      backSprayMesh.upload();
      const nearSprayMeshes = [sprayMesh[0], sprayMesh[1], sprayMesh[2], cutSprayMesh, addSprays(nearC, sprayGeo[4]), addSprays(nearD, sprayGeo[5])];
      if (world.shadow) { G.destroyTexture(world.shadow.depth); world.shadow = ctx.shadowMap({ size: 2048 }); }

      const leafMesh = new IMesh(G, leafGeometry(), [4, 4, 4], 1300);
      const swordMesh = new IMesh(G, swordGeometry(), [4], 1);
      swordMesh.push([0, 0, 0, 0]);
      swordMesh.upload();

      const poleAt = (k, h) => { const g = ground(k.x, k.z), bow = Math.pow(h / k.H, 2.6); return [k.x + k.lean[0] * h + (k.bend ? k.bend[0] * bow : 0), g + h, k.z + k.lean[1] * h + (k.bend ? k.bend[1] * bow : 0)]; };
      const falls = CUTS.map((c) => {
        const near = grove.culms.filter((k) => { const d = Math.hypot(k.x - c.x, k.z - c.z); return d > 0.1 && d < 4.2; })
          .map((k) => ({ a: poleAt(k, 0), b: poleAt(k, Math.min(k.H, 3.6)), r: k.r }));
        const stumps = CUTS.filter((o) => o !== c).map((o) => ({ a: poleAt(o, 0), b: poleAt(o, o.hc), r: o.r }));
        return simulateFall(c, ground, [...near, ...stumps]);
      });
      const lands = falls.map((f, i) => {
        const c = CUTS[i];
        const main = f.hits.reduce((a, b) => (b.v > a.v ? b : a), { t: 0.8, v: 3, s: 4, p: c.pivot });
        const tf = f.at(main.t + 0.03);
        const A = tf.piv, B = add(tf.piv, qrot(tf.q, scl(c.axis, f.length)));
        return { u: main.t, t: c.tSlide + main.t, v: main.v, a: [A[0], ground(A[0], A[2]), A[2]], b: [B[0], ground(B[0], B[2]), B[2]] };
      });
      const IMPACTS = [];
      falls.forEach((f, i) => f.hits.forEach((h) => IMPACTS.push({ t: CUTS[i].tSlide + h.t, p: h.p, v: h.v, i })));
      IMPACTS.sort((a, b) => b.v - a.v);
      const bigHits = [];
      for (const h of IMPACTS) if (bigHits.length < 7 && bigHits.every((o) => len(sub(o.p, h.p)) > 0.6 || Math.abs(o.t - h.t) > 0.2)) bigHits.push(h);
      bigHits.sort((a, b) => a.t - b.t);

      const ROLL = [0, 0, 2.9];
      const cutU = { uCutPivot: new Float32Array(16), uCutQuat: new Float32Array(16), uCutPos: new Float32Array(12), uCutState: new Float32Array(16), uSwayW: new Float32Array(4), uCutFlex: new Float32Array(16), uCutLag: new Float32Array(16), uCutSettle: new Float32Array(4) };
      CUTS.forEach((c, i) => cutU.uCutPivot.set([...c.pivot, c.hc], (i + 1) * 4));
      const cutState = (t) => {
        cutMesh.clear();
        const pieces = [], w = wrapT(t);
        CUTS.forEach((c, i) => {
          const j = i + 1;
          const severed = w >= c.tCut && w < CUT_BACK;
          const age_ = severed ? Math.max(w - c.tSlide, 0) : 0;
          const tf = { ...falls[i].at(age_) };
          let lag = falls[i].at(Math.max(age_ - 0.075, 0));
          const prev = falls[i].at(Math.max(age_ - 1 / 60, 0));
          const rollQ = (a_) => (ROLL[i] ? qaxis(c.axis, ROLL[i] * sstep(0.05, lands[i].u + 0.2, a_)) : null);
          if (severed && ROLL[i]) { tf.q = qmul(tf.q, rollQ(age_)); lag = { ...lag, q: qmul(lag.q, rollQ(Math.max(age_ - 0.075, 0))) }; }
          const k_ = severed ? w - c.tCut : -1;
          if (k_ > 0) { const slip = 0.018 * (1 - Math.exp(-k_ * 60)), h_ = [c.sweep[0], 0, c.sweep[2]]; tf.piv = add(tf.piv, scl(sub(h_, scl(GREAT.axis, Math.min(0, dot(h_, GREAT.axis)))), slip)); }
          let lagQ = lag.q;
          if (k_ > 0 && k_ < 0.7) {
            const kick = qaxis(norm(cross([0, 1, 0], c.sweep)), 0.06 * Math.exp(-k_ * 7) * Math.sin(k_ * 34));
            tf.q = qmul(kick, tf.q);
            lagQ = qmul(qaxis(norm(cross([0, 1, 0], c.sweep)), 0.07 * Math.exp(-Math.max(k_ - 0.07, 0) * 7) * Math.sin(Math.max(k_ - 0.07, 0) * 34)), lagQ);
          }
          const tipOf = (g) => add(g.piv, qrot(g.q, scl(c.axis, falls[i].length)));
          let flex = scl(sub(tipOf(tf), tipOf(prev)), -60 * 0.028);
          const fm = len(flex);
          if (fm > 0.3) flex = scl(flex, 0.3 / fm);
          const ul = age_ - lands[i].u;
          if (ul > 0) flex = add(flex, [0, Math.min(0.14, lands[i].v * 0.024) * Math.exp(-ul * 6.5) * Math.sin(ul * 31), 0]);
          cutU.uCutQuat.set(tf.q, j * 4);
          cutU.uCutPos.set(tf.piv, j * 3);
          cutU.uCutFlex.set([flex[0], flex[1], flex[2], falls[i].length], j * 4);
          cutU.uCutLag.set(lagQ, j * 4);
          cutU.uCutState.set([severed ? 1 : 0, 0, 0, 0], j * 4);
          cutU.uCutSettle[i] = severed ? 1.35 * sstep(lands[i].u - 0.05, lands[i].u + 0.55, age_) : 0;
          cutU.uSwayW[i] = severed ? 1 - sstep(c.tCut, c.tSlide + 0.3, w) : 1;
          const row = [c.x, ground(c.x, c.z) - 0.05, c.z, c.r, c.H, 0.36, c.lean[0], c.lean[1], 7.3 + i * 13.1, c.age];
          if (!severed) cutMesh.push([...row, j, 0, 0, 0]);
          else { cutMesh.push([...row, j, 1, 0, 0]); cutMesh.push([...row, j, 2, 0, 0]); }
          pieces.push({ c, tf, severed });
        });
        cutMesh.upload();
        return pieces;
      };

      const nlerp = (a, b, k) => {
        const sg = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
        const q = a.map((v, i) => v * (1 - k) + b[i] * sg * k), m = Math.hypot(...q) || 1;
        return q.map((v) => v / m);
      };

      const drift = (() => {
        const rnd = FX.rng(4242);
        const list = [];
        for (let i = 0; i < 230; i++) {
          const front = i < 70;
          list.push({
            x: (rnd() - 0.5) * (front ? 7 : 13), z: front ? -1.5 + rnd() * 5.5 : -7 + rnd() * 7, y0: 3.4 + rnd() * 3.6, fall: 4.5 + rnd() * 3.0,
            phase: rnd(), ax: 0.1 + rnd() * 0.3, az: 0.08 + rnd() * 0.25, f1: 3 + Math.floor(rnd() * 5), f2: 4 + Math.floor(rnd() * 6),
            spin: 2 + Math.floor(rnd() * 7), seed: rnd(), len: 0.11 + rnd() * 0.075, o1: rnd() * TAU, o2: rnd() * TAU,
          });
        }
        return list;
      })();
      const lying = (() => {
        const rnd = FX.rng(777);
        const list = [];
        while (list.length < 150) {
          const x = (rnd() - 0.5) * 10.5, z = -4.6 + rnd() * 9;
          if (Math.abs(x) < 2.2 && z > -1.5 && rnd() < 0.7) continue;
          list.push({ p: [x, ground(x, z) + 0.009, z], q: qmul(qaxis([0, 1, 0], rnd() * TAU), qaxis([1, 0, 0], (rnd() - 0.5) * 0.3)), len: 0.11 + rnd() * 0.08, seed: rnd() });
        }
        return list;
      })();
      const struck = (() => {
        const rnd = FX.rng(1313);
        const list = [];
        const burst = (t0, p, n, spread, up, push = [0, 0, 0]) => {
          for (let i = 0; i < n; i++) {
            const a = rnd() * TAU, s = (0.25 + rnd() * rnd()) * spread, q = 0.3 + rnd();
            list.push({
              t0: t0 + rnd() * 0.08, p: [p[0] + (rnd() - 0.5) * 0.4, p[1] + (rnd() - 0.5) * 0.3, p[2] + (rnd() - 0.5) * 0.4],
              v: [Math.cos(a) * s + push[0] * q, up * (0.3 + rnd()) + push[1] * q, Math.sin(a) * s + push[2] * q], f: 1.5 + rnd() * 2.5, o: rnd() * TAU,
              axis: norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), w: 4 + rnd() * 9, seed: rnd(), len: 0.09 + rnd() * 0.08, k: 1.6 + rnd() * 1.6,
            });
          }
        };
        CUTS.forEach((c) => {
          burst(c.tCut, [c.pivot[0], c.hc + 0.3, c.pivot[2] + 0.1], 5, 0.8, 0.5, scl(c.sweep, 1.2));
          burst(c.tSlide + 0.2, [c.pivot[0], c.hc + 1.6, c.pivot[2]], 14, 1.1, 0.5);
        });
        bigHits.forEach((h) => burst(h.t, [h.p[0], h.p[1] + 0.12, h.p[2]], 9, 1.6, 1.3));
        CUTS.forEach((c) => { burst(c.tCut + 0.06, [c.x - 0.4, 3.5, c.z - 0.3], 16, 0.9, 0.2); burst(c.tCut + 0.16, [c.x + 0.5, 4.2, c.z + 0.4], 12, 1.1, 0.15); });
        CUTS.forEach((c, i) => burst(c.tCut + 0.55 + 0.15 * i, [c.x + c.fall[0] * 0.5, 2.1, c.z + c.fall[1] * 0.9], 7, 0.55, 0.12));
        CUTS.forEach((c, i) => burst(c.tCut + 1.35 + 0.12 * i, [c.x + c.fall[0] * 0.25, 2.5, c.z + 0.3 + c.fall[1] * 0.5], 6, 0.45, 0.08));
        return list;
      })();
      const splinterMesh = new IMesh(G, splinterGeometry(), [4, 4, 4], 800);
      const splinters = (() => {
        const rnd = FX.rng(5150);
        const list = [];
        CUTS.forEach((c, ci) => {
          const side = norm(cross(c.sweep, [0, 1, 0]));
          for (let i = 0; i < 48; i++) {
            const strip = i < 3;
            const dir = norm(add(add(scl(c.sweep, 1.0 + 0.9 * rnd()), scl(side, (rnd() - 0.5) * 0.7)), [0, -0.3 + rnd() * 0.85, (rnd() - 0.4) * 0.35]));
            const sp = (strip ? 0.9 : 1.0) + (strip ? 1.4 : 3.6) * rnd() * rnd();
            const a = rnd() * TAU, rr = Math.sqrt(rnd()) * c.radius;
            const p = [c.pivot[0] + Math.cos(a) * rr, c.hc + (rnd() - 0.5) * 0.12, c.pivot[2] + Math.sin(a) * rr];
            list.push({
              t0: c.tCut + rnd() * 0.035, p, v: scl(dir, sp), drag: strip ? 2.2 : 0.7 + 1.3 * rnd(),
              axis: norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), w: (strip ? 5 : 9) + rnd() * 22, o: rnd() * TAU,
              len: strip ? 0.1 + 0.09 * rnd() : 0.026 + 0.07 * rnd() * rnd(), wid: strip ? 0.007 + 0.004 * rnd() : 0.0038 + 0.0052 * rnd() * rnd(),
              tone: rnd(), seed: rnd(), peel: strip || rnd() < 0.34 ? 1 : 0,
            });
          }
        });
        return list;
      })();
      const splinterPath = (l, u) => {
        const k = l.drag, e = (1 - Math.exp(-k * u)) / k, vt = -9.8 / k;
        return [l.p[0] + l.v[0] * e, l.p[1] + (l.v[1] - vt) * e + vt * u, l.p[2] + l.v[2] * e];
      };
      const arcAt = (a, u, k) => { const e = (1 - Math.exp(-k * u)) / k, vt = -9.8 / k; return [a.p[0] + a.v[0] * e, a.p[1] + (a.v[1] - vt) * e + vt * u, a.p[2] + a.v[2] * e]; };
      const arcVel = (a, u, k) => { const d = Math.exp(-k * u), vt = -9.8 / k; return [a.v[0] * d, (a.v[1] - vt) * d + vt, a.v[2] * d]; };
      for (const l of splinters) {
        const arcs = [{ t: 0, p: l.p, v: l.v }];
        let a = arcs[0], u = 0, skid = null;
        for (let k = 0; k < 900 && !skid; k++) {
          u += 0.005;
          const x = arcAt(a, u - a.t, l.drag);
          if (x[1] > 0.6) continue;
          const floor = ground(x[0], x[2]) + l.wid;
          if (x[1] > floor) continue;
          const v = arcVel(a, u - a.t, l.drag), p = [x[0], floor, x[2]];
          if (arcs.length < 2 && v[1] < -1.0) { a = { t: u, p, v: [v[0] * 0.5, -v[1] * 0.28, v[2] * 0.5] }; arcs.push(a); }
          else skid = { t: u, p, v: [v[0] * 0.45, 0, v[2] * 0.45] };
        }
        l.arcs = arcs;
        l.skid = skid || { t: u, p: arcAt(a, u - a.t, l.drag), v: [0, 0, 0] };
      }
      const fillSplinters = (t) => {
        splinterMesh.clear();
        const w = wrapT(t);
        for (const l of splinters) {
          if (w < l.t0 || w >= CUT_BACK) continue;
          const u = w - l.t0;
          let x, y, z, flat = 0, spun = u;
          if (u < l.skid.t) {
            const second = l.arcs.length > 1 && u >= l.arcs[1].t, a = second ? l.arcs[1] : l.arcs[0];
            [x, y, z] = arcAt(a, u - a.t, l.drag);
            if (second) flat = 1 - sstep(0.0, 0.08, y - l.skid.p[1]);
          } else {
            const d = (1 - Math.exp(-9 * (u - l.skid.t))) / 9;
            x = l.skid.p[0] + l.skid.v[0] * d; y = l.skid.p[1]; z = l.skid.p[2] + l.skid.v[2] * d;
            flat = 1; spun = l.skid.t;
          }
          const q = nlerp(qmul(qaxis(l.axis, l.w * spun), qaxis([0, 1, 0], l.o)), qaxis([0, 1, 0], l.o + l.w * l.skid.t * 0.3), flat);
          splinterMesh.push([x, y, z, l.len, ...q, l.wid, l.tone, l.seed, l.peel]);
        }
        splinterMesh.upload();
      };

      const swayAt = (l, a) => [l.x + Math.sin(a * l.f1 + l.o1) * l.ax, l.z + Math.cos(a * l.f2 + l.o2) * l.az];
      for (const l of drift) {
        l.fall = Math.max(l.fall, l.y0 + 0.6);
        let sHit = 2;
        for (let k = 0; k <= 400; k++) {
          const s = k / 400, a = (((s - l.phase) % 1) + 1) % 1 * TAU, [x, z] = swayAt(l, a);
          if (l.y0 - s * l.fall <= ground(x, z) + 0.012) { sHit = s; break; }
        }
        l.sHit = sHit;
        if (sHit <= 1) {
          const a = (((sHit - l.phase) % 1) + 1) % 1 * TAU, [x, z] = swayAt(l, a);
          l.rest = { x, z, y: ground(x, z) + 0.012, tumble: a * l.spin + l.o2 };
        }
      }
      const struckPath = (l, u) => {
        const k = l.k, e = (1 - Math.exp(-k * u)) / k;
        const vt = 0.55, sw = sstep(0.2, 0.8, u);
        return [l.p[0] + l.v[0] * e + Math.sin(u * l.f * 2 + l.o) * 0.12 * sw, l.p[1] + l.v[1] * e - vt * (u - e), l.p[2] + l.v[2] * e + Math.cos(u * l.f * 1.6 + l.o) * 0.1 * sw];
      };
      for (const l of struck) {
        let uHit = 14;
        for (let u = 0; u < 14; u += 0.01) {
          const [x, y, z] = struckPath(l, u);
          if (y <= ground(x, z) + 0.01) { uHit = u; break; }
        }
        l.uHit = uHit;
        const a = struckPath(l, Math.max(uHit - 0.04, 0)), b = struckPath(l, uHit);
        l.slip = [(b[0] - a[0]) * 6, (b[2] - a[2]) * 6];
      }
      const fillLeaves = (t) => {
        leafMesh.clear();
        const w = wrapT(t);
        for (const l of drift) {
          const s = (w / T + l.phase) % 1;
          const a = (w / T) * TAU;
          const landed = s >= l.sHit;
          let x, y, z, tumble;
          if (landed) { ({ x, y, z, tumble } = l.rest); }
          else { [x, z] = swayAt(l, a); y = l.y0 - s * l.fall; tumble = a * l.spin + l.o2; }
          const flat = landed ? 1 : 1 - sstep(0.0, 0.3, y - ground(x, z) - 0.012);
          const tilt = lerp(Math.sin(a * l.f2 * 2 + l.o1) * 0.9, 0.08, flat);
          const turn = (((1 - l.phase) % 1) + 1) % 1 * T;
          if (l.rest && turn < CUT_BACK && w >= turn && w < CUT_BACK) leafMesh.push([l.rest.x, l.rest.y, l.rest.z, l.len, ...qmul(qaxis([0, 1, 0], l.rest.tumble), qaxis([1, 0, 0], 0.08)), l.seed, 0, 0, 0]);
          const fade = sstep(0, 0.02, s);
          if (fade <= 0.01) continue;
          const q = qmul(qaxis([0, 1, 0], tumble), qmul(qaxis([1, 0, 0], tilt), qaxis([0, 0, 1], tilt * 0.6 * (1 - flat))));
          leafMesh.push([x, y, z, l.len, ...q, l.seed, -(1 - fade), 0, 0]);
        }
        for (const l of lying) leafMesh.push([...l.p, l.len, ...l.q, l.seed, 0, 0, 0]);
        for (const l of struck) {
          if (w < l.t0 || w >= CUT_BACK) continue;
          const u = Math.min(w - l.t0, l.uHit);
          let [x, y0, z] = struckPath(l, u);
          if (w - l.t0 > l.uHit) { const d = (1 - Math.exp(-7 * (w - l.t0 - l.uHit))) / 7; x += l.slip[0] * d; z += l.slip[1] * d; }
          const floor = ground(x, z) + 0.01, y = Math.max(y0, floor);
          const flat = 1 - sstep(0.0, 0.3, y - floor);
          const q = nlerp(qmul(qaxis(l.axis, l.w * u), qaxis([0, 1, 0], l.o)), qmul(qaxis([0, 1, 0], l.o), qaxis([1, 0, 0], 0.07)), flat);
          leafMesh.push([x, y, z, l.len, ...q, l.seed, 0, 0, 0]);
        }
        if (w >= CUT_BACK) {
          const u = w - CUT_BACK, um = 1.12, s0 = 0.86;
          const P = insertPose(um), up_ = P.x[1] > 0 ? P.x : scl(P.x, -1), E = add(along(P, s0), scl(up_, halfW(s0) * SC + 0.014));
          const front = scl(P.z, dot(P.z, INSERT.fwd) < 0 ? 1 : -1);
          const rib_ = (yaw) => norm(add(add(scl(P.y, Math.cos(yaw)), scl(front, Math.sin(yaw))), scl(up_, -0.55)));
          const lay = (yaw, roll) => {
            const a = rib_(yaw), n = qrot(qaxis(a, roll), norm(sub(scl(a, dot(up_, a)), up_)));
            const q1 = qaxis(norm(cross([1, 0, 0], a)), Math.acos(clamp(a[0], -1, 1))), y1 = qrot(q1, [0, 1, 0]);
            return qmul(qaxis(a, Math.atan2(dot(cross(y1, n), a), dot(y1, n))), q1);
          };
          const place = (d) => add(E, [0.045 * Math.sin(d * 4.6), 0.36 * d + 0.012 * Math.sin(d * 11), 0]);
          const attitude = (d) => lay(0.63 + 0.4 * Math.sin(d * 6.1), 1.4 + 0.3 * Math.sin(d * 3.7));
          if (u < um) {
            const d = um - u;
            leafMesh.push([...place(d), 0.17, ...attitude(d), 0.37, 0, 0, 0]);
          } else {
            const d = u - um, h = 1e-4, q0 = attitude(0), q1 = attitude(h), rib = rib_(0.63);
            const vel = scl(sub(place(0), place(h)), 1 / h);
            const dq = qmul(q0, [-q1[0], -q1[1], -q1[2], q1[3]]);
            const spin = scl(dq.slice(0, 3), (dq[3] < 0 ? -2 : 2) / h);
            for (const [s_, off, right, lift, run, drift, fall, drag, beat, dip, roll, tumble, damp] of [
              [1, 0.12, 0.1, 0.06, 0.03, 0, 0.58, 2.5, 9, 6.9, 1.7, -2.5, 2],
              [-1, 0.143, 0.1, 0.205, 0.14, 0.058, 0.75, 3.7, 11, 10, -2.7, 4.7, 1]]) {
              const half = [s_ * 0.037, -0.004, 0], mid = qrot(q0, half);
              const push = add(add(scl(front, s_ * off), scl(INSERT.right, right)), add([0, lift, 0], scl(P.y, run)));
              const v0 = add(add(vel, cross(spin, mid)), push), end = [drift * INSERT.right[0], -fall, drift * INSERT.right[2]];
              const g = (1 - Math.exp(-drag * d)) / drag;
              const apart = add(scl(front, s_ * 0.008 * (1 - Math.exp(-60 * d))), scl(INSERT.right, s_ * 0.007 * (1 - Math.exp(-6 * d)) * Math.sin(d * beat)));
              const c = add(add(add(E, mid), add(scl(end, d), scl(sub(v0, end), g))), apart);
              const turn = add(add(spin, scl(norm(cross(scl(rib, s_), [0, -1, 0])), dip)), add(scl(rib, s_ * roll), scl(front, tumble)));
              const q = qmul(qaxis(norm(turn), len(turn) * (1 - Math.exp(-damp * d)) / damp), q0);
              leafMesh.push([...sub(c, qrot(q, half)), 0.17, ...q, 0.37, 0, s_, 0]);
            }
          }
        }
        leafMesh.upload();
      };

      const NODES = 14, CORD = 0.135, FINE = 40, STRIPS = 1 + FINE;
      const pommel = (i, t) => { const p = pose(i, t); return add(p.p, scl(p.y, -0.238 * SC)); };
      const tassels = [];
      const hang = (i, t) => {
        const a = pommel(i, t);
        tassels[i] = Array.from({ length: NODES }, (_, n) => { const p = [a[0], a[1] - (n / (NODES - 1)) * CORD, a[2]]; return { p, q: p.slice() }; });
      };
      const resetTassels = (t) => { for (let i = 0; i < 3; i++) hang(i, t); };
      const tie = (A, B, L, wa) => {
        const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], d = Math.hypot(dx, dy, dz) || 1e-6, c = (d - L) / d;
        A[0] += dx * c * wa; A[1] += dy * c * wa; A[2] += dz * c * wa;
        B[0] -= dx * c * (1 - wa); B[1] -= dy * c * (1 - wa); B[2] -= dz * c * (1 - wa);
      };
      const stepTassels = (t, dt) => {
        const SUB = 4, h = dt / SUB, w = (wrapT(t) / T) * TAU, seg = CORD / (NODES - 1);
        for (let i = 0; i < 3; i++) {
          if (len(sub(pommel(i, t + dt), tassels[i][0].p)) > 0.6) hang(i, t + dt);
          const P = tassels[i];
          for (let s = 1; s <= SUB; s++) {
            const a = pommel(i, t + h * s), rv = sub(a, P[0].p);
            const rest = 1 - sstep(0.4, 1.6, len(rv) / h), damp = lerp(0.974, 0.905, rest);
            const shock = CONTACTS.some((c) => (c.a === i || c.b === i) && t + h * s > c.t && t + h * s < c.t + 0.09) ? 0.16 : 0.025;
            const lateral = PLANT[i] && t + h * s > PLANT[i].t && t + h * s < PLANT[i].t + 0.2 ? 0.12 : shock;
            for (let n = 1; n < NODES; n++) {
              const N = P[n];
              let vx = (N.p[0] - N.q[0]) * damp, vy = (N.p[1] - N.q[1]) * lerp(0.974, 0.982, rest), vz = (N.p[2] - N.q[2]) * damp;
              vx += (rv[0] - vx) * lateral; vy += (rv[1] - vy) * shock; vz += (rv[2] - vz) * lateral;
              N.q = N.p;
              const wind = 0.5 * Math.sin(w * 9 + n * 0.4 + i * 2) * (n / NODES);
              N.p = [N.p[0] + vx + wind * h * h, N.p[1] + vy - 9.8 * h * h, N.p[2] + vz + 0.35 * Math.cos(w * 7 + i) * h * h];
            }
            P[0].q = P[0].p; P[0].p = a;
            for (let it = 0; it < 6; it++) {
              for (let n = 0; n + 1 < NODES; n++) tie(P[n].p, P[n + 1].p, seg, n === 0 ? 0 : 0.5);
              for (let n = 1; n < NODES; n++) {
                const R = P[0].p, N = P[n].p, up = N[1] - R[1], reach_ = Math.hypot(N[0] - R[0], up, N[2] - R[2]);
                if (up > 0.2 * reach_) N[1] = R[1] + 0.2 * reach_;
              }
              for (let n = 0; n + 2 < NODES; n++) {
                const A = P[n].p, B = P[n + 2].p;
                if (Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) < 1.8 * seg) tie(A, B, 1.8 * seg, n === 0 ? 0 : 0.5);
              }
              for (const [gap, keep] of [[6, 0.9], [NODES - 1, 0.83]]) {
                for (let n = 0; n + gap < NODES; n++) {
                  const A = P[n].p, B = P[n + gap].p, L = keep * gap * seg;
                  if (Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) < L) tie(A, B, L, n === 0 ? 0 : 0.5);
                }
              }
            }
            for (let n = 0; n + 1 < NODES; n++) {
              const A = P[n].p, B = P[n + 1].p, dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], d = Math.hypot(dx, dy, dz);
              if (d > seg * 1.02) { const k = (seg * 1.02) / d; B[0] = A[0] + dx * k; B[1] = A[1] + dy * k; B[2] = A[2] + dz * k; }
            }
            for (let n = 1; n < NODES; n++) if (P[n].p[1] < 0.04) P[n].p[1] = 0.04;
          }
        }
      };
      const threads = (() => {
        const rnd = FX.rng(99);
        return Array.from({ length: FINE }, (_, k) => ({ a: k * 2.39996, r: Math.sqrt((k + 0.5) / FINE), len: 0.62 + 0.38 * rnd(), wave: rnd() * TAU }));
      })();
      const DYES = [[0.022, 0.031, 0.074], [0.085, 0.042, 0.006], [0.028, 0.008, 0.028]];
      const tasselVerts = new Float32Array(3 * STRIPS * NODES * 2 * 13);
      const tasselIndex = [];
      for (let q = 0; q < 3 * STRIPS; q++) for (let n = 0; n + 1 < NODES; n++) { const b = (q * NODES + n) * 2; tasselIndex.push(b, b + 1, b + 3, b, b + 3, b + 2); }
      const ribbonVao = (data, layout, index) => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
        const stride = layout.reduce((a, b) => a + b, 0) * 4;
        let off = 0;
        layout.forEach((size, loc) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off * 4); off += size; });
        const ib = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        return { vao, buf, data, count: index.length };
      };
      const tasselBuf = ribbonVao(tasselVerts, [3, 3, 3, 4], tasselIndex);
      const KNOT = [0.0052, 0.0136, 0.0122, 0.0056];
      const fillTassels = (lags, eye) => {
        let o = 0;
        for (let i = 0; i < 3; i++) {
          const k4 = lags[i] * 240;
          const pts = tassels[i].map((N) => [N.p[0] + (N.p[0] - N.q[0]) * k4, N.p[1] + (N.p[1] - N.q[1]) * k4, N.p[2] + (N.p[2] - N.q[2]) * k4]);
          const tan = pts.map((_, n) => norm(sub(pts[Math.min(n + 1, NODES - 1)], pts[Math.max(n - 1, 0)])));
          let e1 = norm(cross(tan[0], [0.31, 0.12, 0.94]));
          const frame = tan.map((tn) => { e1 = norm(sub(e1, scl(tn, dot(e1, tn)))); return [e1, cross(tn, e1)]; });
          const strip = (at, wide, sw) => {
            let prev = null;
            for (let n = 0; n < NODES; n++) {
              const [p, tn, s01] = at(n);
              let side = norm(cross(tn, sub(eye, p)));
              if (prev && dot(side, prev) < 0) side = scl(side, -1);
              prev = side;
              for (const e of [-1, 1]) { tasselVerts.set([p[0], p[1], p[2], tn[0], tn[1], tn[2], side[0], side[1], side[2], e, s01, wide(n), sw], o); o += 13; }
            }
          };
          strip((n) => { const m = Math.min(n, 3); return [pts[m], tan[m], m / (NODES - 1)]; }, (n) => KNOT[n] || 0, i + 10);
          for (const [k, th] of threads.entries()) {
            strip((n) => {
              const s01 = n / (NODES - 1), at = 3 + s01 * (NODES - 4) * th.len, m = Math.min(Math.floor(at), NODES - 2), f = at - m;
              const [a1, a2] = frame[m], spread = (0.0032 + 0.017 * sstep(0, 0.75, s01)) * th.r, wave = 0.0032 * s01 * Math.sin(s01 * 9 + th.wave);
              const here = v3.lerp(pts[m], pts[m + 1], f);
              return [add(here, add(scl(a1, Math.cos(th.a) * spread + wave), scl(a2, Math.sin(th.a) * spread))), tan[m], s01];
            }, (n) => 0.00095 * (1 - 0.5 * sstep(0.75, 1.0, n / (NODES - 1))), i + k * 0.009);
          }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, tasselBuf.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, tasselVerts);
      };
      const drawStrip = (buf, prog, uniforms) => {
        G.use(prog, uniforms);
        gl.bindVertexArray(buf.vao);
        gl.drawElements(gl.TRIANGLES, buf.count, gl.UNSIGNED_INT, 0);
        gl.bindVertexArray(null);
      };

      const lines = ctx.segments(8192);
      const reflLines = ctx.segments(8192);
      const fillReflLines = () => {
        const n = lines.n, d = reflLines.data;
        d.set(lines.data.subarray(0, n * 12));
        for (let i = 0; i < n * 12; i += 12) {
          if (d[i + 3] >= 0.01) continue;
          const k = Math.min(1, REFL_SPECK / Math.max(d[i + 8], d[i + 9], d[i + 10], 1e-6));
          d[i + 8] *= k; d[i + 9] *= k; d[i + 10] *= k;
        }
        reflLines.n = n;
      };
      const EXPOSE = 1 / 120, SPARK_EXPOSE = 1 / 72, SPARK_B = 700, SPARK_PEAK = 19, DROP_GAIN = 0.95, REFL_SPECK = 3.0;
      const flyAt = (a, u, k) => { const e = (1 - Math.exp(-k * u)) / k, vt = -9.81 / k; return [a.p[0] + a.v[0] * e, a.p[1] + (a.v[1] - vt) * e + vt * u, a.p[2] + a.v[2] * e]; };
      const flyVel = (a, u, k) => { const d = Math.exp(-k * u), vt = -9.81 / k; return [a.v[0] * d, (a.v[1] - vt) * d + vt, a.v[2] * d]; };
      const flecks = [];
      const fleck = (kind, t0, p, v, size, life, drag, bounces) => {
        const arcs = [{ t: 0, p, v }];
        let a = arcs[0];
        for (let u = 1 / 120; u < life; u += 1 / 120) {
          const x = flyAt(a, u - a.t, drag);
          if (x[1] > 0.5) continue;
          const floor = ground(x[0], x[2]) + 0.002;
          if (x[1] >= floor) continue;
          const vv = flyVel(a, u - a.t, drag);
          if (vv[1] >= 0) continue;
          if (bounces-- <= 0) { life = u; break; }
          if (kind === 0) life = Math.min(life, u + (size > 0.0012 ? 0.22 : 0.09));
          a = { t: u, p: [x[0], floor, x[2]], v: [vv[0] * 0.55, -vv[1] * 0.3, vv[2] * 0.55] };
          arcs.push(a);
        }
        flecks.push({ kind, t0, life, arcs, size, drag });
      };
      const fleckAt = (f, u) => { let a = f.arcs[0]; for (const b of f.arcs) if (b.t <= u) a = b; return flyAt(a, u - a.t, f.drag); };

      const crossAt = (c, t) => {
        const P = pose(c.a, t), Q = pose(c.b, t), a = along(P, 0), d = scl(P.y, reach(1) - reach(0)), b = along(Q, 0), e = scl(Q.y, reach(1) - reach(0));
        segGap(a[0], a[1], a[2], d[0], d[1], d[2], b[0], b[1], b[2], e[0], e[1], e[2]);
        return scl(add(add(a, scl(d, SEG.s)), add(b, scl(e, SEG.t))), 0.5);
      };
      const BLOWS = CONTACTS.map((c) => ({
        ...c, at: scl(add(along(pose(c.a, c.t), c.sa), along(pose(c.b, c.t), c.sb)), 0.5),
        va: bladeVel(c.a, c.sa, c.t, 0.006), vb: bladeVel(c.b, c.sb, c.t, 0.006), great: c.t === 6.75,
        drag: [0, 1, 2, 3].map((k) => sub(crossAt(c, c.t + 0.007 * k), crossAt(c, c.t))),
        second: c.t === 6.75 && c.a === 2,
      }));
      const dragged = (b, u) => {
        const x = clamp(u / 0.007, 0, 3), k = Math.min(Math.floor(x), 2), m = x - k;
        return add(scl(b.drag[k], 1 - m), scl(b.drag[k + 1], m));
      };
      const rs = FX.rng(2024);
      const spread3 = (k) => [(rs() - 0.5) * k, (rs() - 0.5) * k, (rs() - 0.5) * k];
      const flashes = [];
      const rf = FX.rng(911);
      const pops = [];
      const HOT = Array.from({ length: 77 }, (_, i) => {
        const c = [610e-9, 549e-9, 468e-9].map((l) => (Math.exp(1.4388e-2 / (l * 6500)) - 1) / (Math.exp(1.4388e-2 / (l * (1150 + 25 * i))) - 1));
        const m = Math.max(...c);
        return c.map((x) => x / m);
      });
      const hotColor = (K) => { const x = clamp((K - 1150) / 25, 0, 75.999), i = Math.floor(x); return v3.lerp(HOT[i], HOT[i + 1], x - i); };
      const gauss = () => Math.sqrt(-2 * Math.log(1 - rs() * 0.999999)) * Math.cos(TAU * rs());
      const jitter3 = (k) => [gauss() * k, gauss() * k, gauss() * k];
      const spark = (t0, p, v, size, life, K0, bounces = 2, burst = 0) => {
        fleck(0, t0, p, v, size, life, 0.0014 / size, bounces);
        const f = flecks[flecks.length - 1];
        f.K0 = K0;
        f.lum = clamp(Math.exp(gauss() * 0.5), 0.35, 2.6);
        if (rs() >= burst) return f;
        const u = f.life * (0.4 + 0.4 * rs());
        const q = fleckAt(f, u), vel = scl(sub(q, fleckAt(f, u - 0.003)), 1 / 0.003), sp = len(vel);
        if (sp < 0.8 || q[1] < 0.05) return f;
        f.life = u;
        pops.push({ t0: t0 + u, p: q, s: size });
        for (let c = 0, n = 3 + Math.floor(rs() * 3); c < n; c++) {
          const side = norm(cross(vel, jitter3(1)));
          const vv = add(scl(vel, 0.3 + 0.4 * rs()), scl(side, sp * (0.3 + 0.45 * rs())));
          fleck(0, t0 + u, q, vv, size * 0.66, 0.04 + 0.05 * rs(), 0.0014 / (size * 0.66), 0);
          const g = flecks[flecks.length - 1];
          g.K0 = 2300 + 300 * rs(); g.lum = 1.1;
        }
        return f;
      };
      for (const b of BLOWS) {
        const rel = sub(b.va, b.vb), slide = sub(rel, scl(b.n, dot(rel, b.n)));
        let tang = len(slide) > 0.3 ? norm(slide) : norm(cross(b.n, [0, 1, 0]));
        if (tang[1] > 0.35) tang = scl(tang, -1);
        const carry = scl(add(b.va, b.vb), 0.16), face = norm(b.n);
        const flat = (j) => sub(j, scl(face, dot(j, face) * 0.7));
        const jet = norm(add(add(tang, scl(carry, 0.06)), [0, -0.4, 0]));
        const back = norm(add(scl(tang, -1), [0, 0.1, 0]));
        const amount = Math.min(b.k, 1.3) * (b.second ? 0.6 : 1);
        const count = Math.round((b.great ? 88 : 96) * amount);
        const along_ = (k) => scl(tang, (rs() - 0.5) * k);
        for (let j = 0; j < count; j++) {
          const main = rs() < 0.82;
          const fat = rs() < 0.11;
          const speed = clamp((b.great ? 4.6 : 4.2) * Math.exp(gauss() * 0.85), b.great ? 1.3 : 1.1, b.great ? 15.0 : 14.0) * (main ? 1 : 0.6) * (fat ? 0.6 : 1);
          const d = norm(add(main ? jet : back, flat(jitter3(main ? (b.great ? 0.52 : 0.4) : 0.5))));
          const delay = b.great ? -0.012 + 0.1 * Math.pow(rs(), 1.8) : 0.0004 + 0.011 * Math.pow(rs(), 1.6);
          const size = fat ? 0.0017 + 0.0014 * rs() : 0.0003 + 0.0011 * Math.pow(rs(), 2.6);
          const life = Math.min((b.great ? 0.08 : 0.09) + 300 * size * (0.45 + 1.1 * rs()), 0.035 + 0.07 * speed);
          spark(b.t + delay, add(add(add(b.at, delay < 0 ? scl(carry, delay * 0.5) : dragged(b, delay)), along_(b.great ? 0.09 : 0.06)), jitter3(0.004)),
            add(scl(d, speed), scl(carry, 0.2)), size, life, 1900 + 700 * Math.pow(rs(), 1.6), 2, size > 0.0004 ? 0.5 : 0);
        }
        for (let j = 0, m = Math.round((b.great ? 24 : 36) * amount); j < m; j++) {
          const d = norm(add(rs() < 0.84 ? jet : back, flat(jitter3(b.great ? 0.4 : 0.42))));
          const size = 0.00022 + 0.0006 * Math.pow(rs(), 2);
          spark(b.t + (b.great ? -0.01 + 0.012 * rs() : 0.0012 * rs()), add(add(b.at, along_(0.05)), jitter3(0.005)), scl(d, b.great ? 2.0 + 11 * Math.pow(rs(), 2.0) : 3.0 + 13 * Math.pow(rs(), 1.6)),
            size, 0.05 + 0.11 * rs(), 2450 + 500 * rs(), 1, 0.18);
        }
        for (let j = 0, m = Math.round(11 * amount); j < m; j++) {
          const d = norm(add(add([tang[0] * 0.7, -0.75 - 0.35 * rs(), tang[2] * 0.7], scl(back, rs() < 0.25 ? 1.2 : 0)), jitter3(0.24)));
          spark(b.t + 0.001 + 0.012 * rs(), add(add(b.at, along_(0.05)), jitter3(0.006)), scl(d, 3.5 + 4.5 * rs()), 0.0012 + 0.0012 * rs(), 0.45 + 0.4 * rs(), 2250 + 350 * rs(), 3, 0.25);
        }
        for (let j = 0; j < 20; j++) {
          const d = norm(add([0, -0.45, 0], add(scl(tang, rs() < 0.72 ? 0.8 : -0.6), flat(jitter3(0.4)))));
          const late = 0.005 + 0.016 * rs();
          const f = spark(b.t + late, add(add(add(b.at, dragged(b, late)), along_(0.05)), jitter3(0.008)), add(scl(d, 0.7 + 3.1 * rs()), scl(carry, 0.25)), 0.001 + 0.0007 * rs(), 0.75 + 0.45 * rs(), 1900 + 350 * rs(), 2, 0);
          f.lum = Math.min(f.lum * 1.15, 2.6);
          if (f.arcs.length > 1 && rs() < 0.7) {
            const hit = f.arcs[1];
            for (let c = 0; c < 3; c++) {
              const a = rs() * TAU, out = 0.3 + 0.9 * rs();
              fleck(0, f.t0 + hit.t, hit.p, [Math.cos(a) * out, 0.5 + 0.8 * rs(), Math.sin(a) * out], 0.00035 + 0.0002 * rs(), 0.04 + 0.06 * rs(), 3.0, 1);
              flecks[flecks.length - 1].K0 = 1900;
            }
          }
        }
        const eye = cameraPose(b.t).eye, view = norm(sub(eye, b.at));
        const flatTo = (d) => norm(sub(d, scl(view, dot(d, view))));
        const a1 = flatTo(tang), a2 = flatTo(cross(view, tang));
        const rays = Array.from({ length: 2 + (rf() < 0.6 ? 1 : 0) }, (_, k) => {
          const th = [0, Math.PI, Math.PI * (rf() < 0.5 ? 0.45 : -0.4)][k] + (rf() - 0.5) * 0.9;
          return [add(scl(a1, Math.cos(th)), scl(a2, Math.sin(th))), (k === 0 ? 0.11 : 0.045) + 0.055 * rf(), 0.3 + 0.5 * rf() + (k === 0 ? 0.3 : 0)];
        });
        flashes.push({ t0: b.t + (b.second ? 0.014 : 0), k: Math.min(b.k, 1.2) * (b.second ? 0.35 : 1), p: add(b.at, scl(view, 0.055)),
          ax: a1, len: 0.018 + 0.016 * rf(), r: b.great && !b.second ? 0.0115 : 0.0095, rays });
        for (const [i, s] of [[b.a, b.sa], [b.b, b.sb]]) {
          const P = pose(i, b.t);
          for (let j = 0; j < (b.great ? 34 : 24); j++) {
            const at = clamp(s + (rs() - 0.5) * 0.4, 0.03, 0.96);
            const off = scl(P.z, (rs() < 0.5 ? -1 : 1) * (0.7 + 2.8 * rs() * rs()));
            const v = add(add(scl(bladeVel(i, at, b.t, 0.006), 0.18), off), spread3(0.9));
            fleck(1, b.t + 0.008 * rs(), add(along(P, at), scl(P.x, (rs() - 0.5) * 0.035)), v, 0.0006 + 0.001 * rs() * rs(), 0.7, 1.6, 0);
          }
        }
      }
      for (const q of PLANT) {
        if (!q) continue;
        for (let j = 0; j < 26; j++) {
          const a = rs() * TAU, out = 0.2 + 1.1 * rs() * rs();
          fleck(1, q.t + 0.012 * rs(), [q.in[0] + 0.012 * Math.cos(a), 0.006, q.in[2] + 0.012 * Math.sin(a)], [Math.cos(a) * out, 0.35 + 1.5 * rs() * rs(), Math.sin(a) * out], 0.0006 + 0.001 * rs() * rs(), 0.4, 1.4, 0);
          flecks[flecks.length - 1].gain = 1.0;
        }
        for (let j = 0; j < 16; j++) {
          const a = rs() * TAU, out = 1.6 + 3.0 * rs();
          fleck(0, q.t + 0.004 * rs(), [q.in[0], 0.006, q.in[2]], [Math.cos(a) * out, 0.8 + 2.0 * rs(), Math.sin(a) * out], 0.0003 + 0.0004 * rs(), 0.015 + 0.035 * rs(), 1.4, 1);
          flecks[flecks.length - 1].K0 = 2400;
        }
      }
      for (let j = 0; j < 280; j++) {
        const ts = lerp(SKIM.t0, SKIM.t1, (j + rs()) / 280), p = along(pose(SKIM.sword, ts), 1), vel = bladeVel(SKIM.sword, 1, ts, 0.004);
        let v = add(scl(vel, rs() < 0.75 ? 0.3 + 0.55 * rs() : -0.15 - 0.3 * rs()), [(rs() - 0.5) * 1.4, 1.0 + 3.0 * Math.pow(rs(), 1.5), (rs() - 0.5) * 1.4]);
        if (rs() < 0.14) v = scl(v, 1.8 + 0.7 * rs());
        fleck(0, ts, [p[0], 0.006, p[2]], v, 0.00045 / Math.sqrt(0.15 + 0.85 * rs()), 0.09 + 0.3 * rs() * rs(), 1.2, 2);
        flecks[flecks.length - 1].K0 = 2080 + 340 * rs() * rs();
      }
      for (let j = 0; j < 260; j++) {
        const ts = lerp(SKIM.t0, SKIM.t1 - 0.01, (j + rs()) / 260), p = along(pose(SKIM.sword, ts), 0.985), vel = bladeVel(SKIM.sword, 1, ts, 0.004);
        const side = norm(cross(vel, [0, 1, 0])), flank = (rs() < 0.5 ? -1 : 1) * (0.25 + 1.2 * rs());
        const v = add(add(scl(vel, 0.1 + 0.22 * rs()), scl(side, flank)), [0, 0.6 + 1.9 * rs() * rs(), 0]);
        fleck(1, ts, [p[0], 0.005, p[2]], v, 0.0008 + 0.0014 * rs() * rs(), 0.6, 1.4, 0);
      }
      for (const c of CUTS) {
        for (let j = 0; j < 64; j++) {
          const a = rs() * TAU, p = [c.pivot[0] + Math.cos(a) * c.radius, c.hc + (rs() - 0.5) * 0.2, c.pivot[2] + Math.sin(a) * c.radius];
          const sp = 0.8 + 4.5 * rs() * rs();
          fleck(2, c.tCut + 0.012 * rs(), p, add(scl(c.sweep, sp), [(rs() - 0.5) * 0.5, -0.2 + 0.75 * rs(), (rs() - 0.5) * 0.5]), 0.0005 + 0.0012 * rs() * rs() * rs(), 0.34, 2.4, 0);
        }
        for (let j = 0; j < 14; j++) {
          const h = 0.15 + 1.5 * rs(), p = [c.pivot[0] + c.lean[0] * h + (rs() - 0.5) * 0.1, c.hc + h, c.pivot[2] + c.lean[1] * h + (rs() - 0.5) * 0.1];
          fleck(2, c.tCut + 0.01 + 0.05 * rs(), p, add(scl(c.sweep, 0.2 + 1.2 * rs() * rs()), spread3(0.6)), 0.0005 + 0.001 * rs() * rs(), 0.3, 2.4, 0);
          flecks[flecks.length - 1].gain = 0.5;
        }
      }
      for (const c of CUTS) for (let j = 0; j < 30; j++) {
        const p = [c.x + (rs() - 0.5) * 1.3, c.hc + 0.5 + 1.9 * rs(), c.z + (rs() - 0.5) * 0.9];
        fleck(1, c.tCut + 0.02 + 0.3 * rs(), p, add(scl(c.sweep, 1.5 * rs() * rs()), spread3(0.5)), 0.0009 + 0.0012 * rs() * rs(), 1.3, 2.0, 0);
        flecks[flecks.length - 1].gain = 0.45;
      }
      for (let j = 0; j < 110; j++) {
        fleck(1, 6.76 + 0.4 * rs(), [-2.6 + 5.2 * rs(), 2.6 + 0.8 * rs(), -3.5 + 0.5 * rs()], spread3(0.4), 0.0008 + 0.0008 * rs(), 1.4, 2.0, 0);
        flecks[flecks.length - 1].gain = 0.45;
      }
      {
        const P = insertPose(DRIP.t), yr = BASE + 0.69 * LB - (0.022 * DRIP.t + 0.03 * DRIP.t * DRIP.t);
        fleck(1, CUT_BACK + DRIP.t, add(add(P.p, scl(P.y, yr)), scl(P.x, DRIP.x * 1.15)), [0, -0.12, 0], 0.0032, 0.42, 0.4, 0);
      }
      for (const h of bigHits) for (let j = 0; j < 30; j++) {
        const a = rs() * TAU, out = 0.4 + 1.8 * rs() * rs();
        fleck(1, h.t + 0.03 * rs(), [h.p[0], 0.01, h.p[2]], [Math.cos(a) * out, 0.5 + 1.9 * rs() * rs() * Math.min(1.3, h.v / 4), Math.sin(a) * out], 0.0008 + 0.0016 * rs() * rs(), 0.26, 1.4, 0);
        flecks[flecks.length - 1].gain = 0.2;
      }
      const fillFlecks = (t, camera) => {
        const eye = camera.eye, ps = camera.pixelScale;
        lines.clear();
        const w = wrapT(t), warm = [];
        for (const b of BLOWS) if (w >= b.t && w < b.t + 0.3) warm.push({ at: b.at, e: b.k * Math.exp(-(w - b.t) * 11) });
        for (const f of flecks) {
          const hot = f.kind === 0;
          const u0 = w - f.t0, u1 = u0 + (hot ? SPARK_EXPOSE : f.kind === 2 ? 2.4 * EXPOSE : EXPOSE);
          if (u1 <= 0 || u0 >= f.life) continue;
          if (hot) {
            const ua = Math.max(u0, 0), ub = Math.min(u1, f.life), age = clamp(ub / f.life, 0, 1);
            const K = lerp(f.K0 || 2000, 1180, Math.pow(age, 0.55)), glow = Math.min(Math.pow(K / 2000, 5), 5) * (1 - sstep(0.85, 1.0, age));
            const p = [0, 1, 2, 3, 4].map((k) => fleckAt(f, lerp(ua, ub, k / 4)));
            const L = len(sub(p[1], p[0])) + len(sub(p[2], p[1])) + len(sub(p[3], p[2])) + len(sub(p[4], p[3]));
            const onScreen = Math.min(1, (f.size * ps) / Math.max(len(sub(p[4], eye)), 0.2));
            const lived = sat((ub - ua) / SPARK_EXPOSE);
            const I = lived * (f.lum ?? 1) * Math.min((SPARK_B * glow * 2 * f.size) / (L + 2 * f.size), (SPARK_PEAK * glow) / onScreen);
            for (let k = 0; k < 4; k++) {
              const h = k / 3, q = I * (0.25 + 1.45 * h * h), c = hotColor(K - 260 * (1 - h));
              lines.push(p[k], p[k + 1], f.size * (0.55 + 0.55 * h), f.size * (0.7 + 0.55 * h), [c[0] * q, c[1] * q, c[2] * q], 0);
            }
          } else {
            const a = fleckAt(f, Math.max(u0, 0)), b = fleckAt(f, Math.min(u1, f.life)), L = len(sub(b, a));
            const mid = scl(add(a, b), 0.5), back = Math.pow(Math.max(dot(norm(sub(mid, eye)), MOON), 0), 5);
            let fl = 0;
            for (const q of warm) { const d = sub(mid, q.at); fl += q.e / (0.3 + dot(d, d)); }
            const g = (f.size * 7919.3) % 1, cut = f.kind === 2;
            const fade = cut ? 1 - sstep(0.5, 1, Math.max(u0, 0) / f.life) : 1;
            const I = (DROP_GAIN * (f.gain ?? 1) * fade * (cut ? 1.6 : 0.8) * (0.07 + 1.2 * g * g * g * g)) / (1 + 5 * L), c = ((cut ? 0.6 : 0.2) + 1.5 * back) * I;
            lines.push(a, b, f.size * 0.45, f.size, [0.48 * c + 1.1 * fl * I, 0.66 * c + 0.56 * fl * I, 1.0 * c + 0.2 * fl * I], 0);
          }
        }
        for (const s of pops) {
          const u = w - s.t0;
          if (u < -EXPOSE || u > 0.006) continue;
          const I = 4.5 * Math.exp(-Math.max(u, 0) / 0.006);
          lines.push(s.p, add(s.p, [0.0015, 0.001, 0]), s.s * 2.4, s.s * 2.4, [I, I * 0.72, I * 0.4], 0);
        }
        for (const s of flashes) {
          const u = w - s.t0;
          if (u < -EXPOSE || u > 0.018) continue;
          const I = s.k * Math.exp(-Math.max(u, 0) / 0.0065);
          const a = add(s.p, scl(s.ax, -0.5 * s.len)), b = add(s.p, scl(s.ax, 0.5 * s.len));
          lines.push(a, b, s.r * 0.5, s.r * 0.95, [48 * I, 37 * I, 23 * I], 0);
          lines.push(a, b, s.r * 1.8, s.r * 1.8, [0.7 * I, 0.38 * I, 0.16 * I], 0);
          for (const [d, reach_, g] of s.rays) lines.push(s.p, add(s.p, scl(d, reach_ * (0.6 + 0.4 * sat(u / 0.008)))), s.r * 0.28, 0.0003, [13 * I * g, 9 * I * g, 4.5 * I * g], 0);
        }
      };

      const sheetA = new Float32Array(12), sheetB = new Float32Array(12);
      lands.forEach((l, i) => { sheetA.set([...l.a, l.t], i * 4); sheetB.set([...l.b, Math.min(1.1, l.v / 7)], i * 4); });
      const skimPts = Array.from({ length: 11 }, (_, k) => {
        const t = lerp(SKIM.t0, SKIM.t1, k / 10), p = along(pose(SKIM.sword, t), 1.0);
        return { p: [p[0], 0.0, p[2]], t };
      });

      const flashAt = (t) => {
        let k = 0, at = P5, col = [1.0, 0.52, 0.2];
        for (const b of BLOWS) {
          const u = wrapT(t) - b.t;
          if (u < 0 || u > 0.5) continue;
          const e = b.k * Math.exp(-u * 11);
          if (e > k) { k = e; at = b.at; }
        }
        return { k, at, col };
      };
      const lightsFor = (t, ts = [t, t, t]) => {
        const w = wrapT(t);
        const state = [0, 1, 2].map((i) => ({ p: pose(i, ts[i]) }));
        const L = [];
        for (const b of BLOWS) {
          const u = w - b.t;
          if (u < 0 || u > 0.4) continue;
          L.push({ pos: add(b.at, [0, 0.03, 0.07]), color: scl([1.0, 0.55, 0.24], 7.5 * b.k * Math.exp(-u * 14) * (0.8 + 0.2 * sstep(0.0, 0.02, u))), radius: 0.45 });
        }
        if (w > SKIM.t0 && w < SKIM.t1 + 0.08) {
          const tip = along(pose(SKIM.sword, Math.min(w, SKIM.t1)), 1.0);
          L.push({ pos: [tip[0], 0.14, tip[2]], color: scl([1.0, 0.52, 0.2], 0.38 * sstep(SKIM.t0, SKIM.t0 + 0.05, w) * (1 - sstep(SKIM.t1 - 0.01, SKIM.t1 + 0.08, w))), radius: 0.25 });
        }
        const ev = L.splice(6, L.length - 6), tips = L.filter((l, i) => i % 2 === 0), wakes = L.filter((l, i) => i % 2 === 1);
        const lit = (l) => Math.max(...l.color) > 0.02;
        const lights = [{ pos: [-6.5, 3.6, 3.2], color: [0, 0, 0], radius: 2.5, fill: true },
          { pos: [2.7, 1.7, -4.3], color: [0, 0, 0], radius: 1.7, fill: true },
          ...ev.filter(lit), ...tips, ...wakes.filter(lit)];
        return { lights: lights.slice(0, 8), state };
      };

      const swordModel = (p) => new Float32Array([p.x[0] * SC, p.x[1] * SC, p.x[2] * SC, 0, p.y[0] * SC, p.y[1] * SC, p.y[2] * SC, 0, p.z[0] * SC, p.z[1] * SC, p.z[2] * SC, 0, p.p[0], p.p[1], p.p[2], 1]);
      const gustAt = (t) => {
        const w = wrapT(t);
        let g = 0;
        for (const c of CLASH) if (w > c.t) g += 0.25 * c.k * Math.exp(-(w - c.t) * 2.5);
        if (w > 7.3) g += 1.1 * Math.exp(-(w - 7.3) * 1.3) * sstep(7.3, 7.6, w);
        return Math.min(g, 1.3);
      };

      const mirror = new FX.Camera();
      let refl = null, mist = null, farDepth = null;
      const ensureTargets = (w, h) => {
        const rw = Math.max(2, Math.ceil(w / 2)), rh = Math.max(2, Math.ceil(h / 2));
        if (!refl || refl.w !== rw || refl.h !== rh) {
          if (refl) { G.destroyTarget(refl); G.destroyTarget(mist); }
          const tex = G.tex2D(rw, rh, { format: 'rgba16f', filter: 'mipmap' });
          const depth = G.tex2D(rw, rh, { format: 'depth32f' });
          refl = G.fbo([tex], depth);
          refl.tex = tex;
          mist = G.target(rw, rh, ['rgba16f']);
        }
        if (!farDepth) farDepth = G.tex2D(1, 1, { format: 'r32f', filter: 'nearest', data: new Float32Array([1]) });
      };
      const mirrorWorld = (f, rw, rh) => {
        const frame = { ...f, camera: mirror, scene: refl, hdr: refl, depth: farDepth, width: rw, height: rh };
        const tu = world.terrain.uniforms, kept = tu.uRefl, keptOn = tu.uReflOn;
        tu.uRefl = farDepth; tu.uReflOn = 0;
        for (const it of world.items) if (it !== world.terrain) it.draw(world, frame);
        tu.uRefl = kept; tu.uReflOn = keptOn;
        drawVista(frame);
      };

      const nickList = [0, 1, 2].map(() => []);
      for (const c of CONTACTS) {
        for (const [i, s, n] of [[c.a, c.sa, scl(c.n, -1)], [c.b, c.sb, c.n]]) {
          const P = pose(i, c.t);
          if (s > 0.05 && s < 0.95) nickList[i].push({ s: Math.min(s, 0.9), side: dot(n, P.x) < 0 ? -1 : 1 });
        }
      }
      const nicks = nickList.map((list) => { const a = new Float32Array(8); list.slice(0, 4).forEach((h, j) => a.set([h.s, h.side], j * 2)); return a; });
      const bladeMeshes = nickList.map((list, i) => {
        const m = new IMesh(G, swordGeometry(list, 40 + i), [4], 1);
        m.push([0, 0, 0, 0]);
        m.upload();
        return m;
      });
      const bendAt = (i, t) => {
        const w = wrapT(t);
        let b = 0;
        for (const c of CONTACTS) {
          if (c.a !== i && c.b !== i) continue;
          const u = w - c.t;
          if (u > 0 && u < 1.6) b += 0.028 * c.k * Math.exp(-u / 0.28) * Math.sin(TAU * 22 * u) * (c.a === i ? 1 : -1);
        }
        const q = PLANT[i], v = q ? w - q.t : -1;
        if (v > 0 && v < 0.9) b += 0.016 * Math.exp(-v / 0.16) * Math.sin(TAU * 15 * v);
        return b;
      };

      const SW_R = 5, SW_S = 11, SW_H = 1 / 45;
      const sweepData = new Float32Array(3 * SW_R * SW_S * 5), sweepIndex = [];
      for (let i = 0; i < 3; i++) for (let r = 0; r + 1 < SW_R; r++) for (let j = 0; j + 1 < SW_S; j++) {
        const a = (i * SW_R + r) * SW_S + j, b = a + SW_S;
        sweepIndex.push(a, a + 1, b + 1, a, b + 1, b);
      }
      const sweepBuf = ribbonVao(sweepData, [3, 2], sweepIndex);
      const sweepProg = ctx.program(SWEEP_FS, { vs: SWEEP_VS, name: 'blades/sweep' });
      const fillSweep = (t) => {
        const w = wrapT(t), seam = w < SW_H || (w >= CUT_BACK && w < CUT_BACK + SW_H);
        let o = 0;
        for (let i = 0; i < 3; i++) {
          const P = Array.from({ length: SW_R }, (_, r) => pose(i, t - (r * SW_H) / (SW_R - 1)));
          for (let r = 0; r < SW_R; r++) for (let j = 0; j < SW_S; j++) {
            const sj = 0.06 + (0.94 * j) / (SW_S - 1), q = along(P[r], sj);
            const moved = len(sub(along(P[SW_R - 1], sj), along(P[0], sj)));
            const solid = seam ? 0 : 0.24 * Math.pow(1 - r / (SW_R - 1), 1.6) * sstep(0.05, 0.3, moved) * (0.3 + 0.7 * sj) * sstep(0.06, 0.3, sj) * (1 - sstep(0.8, 1.0, sj));
            sweepData.set([q[0], q[1], q[2], solid, sj], o);
            o += 5;
          }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, sweepBuf.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, sweepData);
      };
      const drawSwords = (view, u, st) => {
        const base = { ...view, ...u };
        const insert = st.w >= CUT_BACK;
        G.setState({ depthTest: true, depthWrite: true, cull: true });
        for (let i = 0; i < 3; i++) {
          if (insert && i !== HERO) continue;
          const model = swordModel(st.sw[i].p), ts = st.ts[i];
          bladeMeshes[i].draw(swordProg, { ...base, uModel: model, uModelNext: swordModel(pose(i, ts + st.span[i])), uSilk: scl(DYES[i], 0.7), uSteelMoon: steelMoon(i, ts), uGleam: gleamAt(i, ts), uRunGlint: runGlint(i, ts), uNick: nicks[i], uBend: bendAt(i, ts), uRun: insert ? st.w - CUT_BACK : -1 });
        }
        if (!insert) {
          G.setState({ depthTest: true, depthWrite: true, blend: 'premult' });
          drawStrip(tasselBuf, tasselProg, { ...base, uGlowA: DYES[0], uGlowB: DYES[1], uGlowC: DYES[2] });
          if (st.live) {
            G.setState({ depthTest: true, depthWrite: false, blend: 'premult' });
            drawStrip(sweepBuf, sweepProg, base);
          }
        }
        G.setState({ depthTest: true, depthWrite: true });
      };

      const drawSolids = (f, view, u, st, { lods = 3, swords = true } = {}) => {
        const base = { ...view, ...u, uInsert: st.w >= CUT_BACK ? 1 : 0 };
        G.setState({ depthTest: true, depthWrite: true });
        if (view.uCamPos[1] > 0) for (const m of litterMeshes) m.draw(litterProg, base);
        sheathMesh.draw(sheathProg, base);
        G.setState({ depthTest: true, depthWrite: true, cull: true });
        for (let lod = 0; lod < lods; lod++) culmMesh[lod].draw(culmProg, base);
        if (st.live && lods > 2) backCulmMesh.draw(culmProg, base);
        fallenMesh.draw(culmProg, base);
        cutMesh.draw(culmProg, base);
        G.setState({ depthTest: true, depthWrite: true });
        for (let k = 0; k < sprayMesh.length; k++) if (lods > 2 || sprayMesh[k] !== sprayMesh[3]) sprayMesh[k].draw(sprayProg, base);
        if (st.live && lods > 2) backSprayMesh.draw(sprayProg, base);
        leafMesh.draw(leafProg, base);
        splinterMesh.draw(splinterProg, base);
        rootMesh.draw(rootProg, base);
        chipMesh.draw(chipProg, base);
        G.setState({ depthTest: true, depthWrite: true, cull: false });
        for (let i = 0; i < 3; i++) {
          const s = st.pieces[i];
          if (!s.severed) continue;
          const c = s.c, axis = norm([c.lean[0], 1, c.lean[1]]);
          const eh = clamp(Math.abs(view.uCamPos[1]), 0, c.hc), near_ = sstep(0.5, 1.3, Math.hypot(c.x + c.lean[0] * eh - view.uCamPos[0], c.z + c.lean[1] * eh - view.uCamPos[2]));
          if (near_ <= 0) continue;
          for (const side of [0, 1]) {
            G.use(capProg, { ...base, uCapAxis: [...axis, c.radius * near_], uCapInfo: [i + 1, side, 0, 0] });
            gl.bindVertexArray(emptyVao);
            gl.drawArrays(gl.TRIANGLES, 0, 40 * 15 + 40 * 6);
          }
        }
        G.setState({ depthTest: true, depthWrite: true, cull: true });
        gl.bindVertexArray(null);
        if (swords) drawSwords(view, u, st);
      };

      const drawShadows = (f, u, st) => {
        world.shadow.fit(FX.sunDisc(SHADOW_DIR, world.look.sunAngle), world.shadowCenter, world.shadowRadius);
        world.shadow.begin();
        for (const it of world.items) it.drawShadow?.(world, f);
        const view = { uViewProj: world.shadow.vp, uCamPos: f.camera.eye, uViewport: [world.shadow.size, world.shadow.size], ...u };
        G.setState({ depthTest: true, depthWrite: true });
        culmMesh[0].draw(culmDepth, view);
        culmMesh[1].draw(culmDepth, view);
        culmMesh[2].draw(culmDepth, view);
        fallenMesh.draw(culmDepth, view);
        cutMesh.draw(culmDepth, view);
        for (const m of nearSprayMeshes) m.draw(sprayDepth, view);
        rootMesh.draw(rootDepth, view);
        for (let i = 0; i < 3; i++) swordMesh.draw(swordDepth, { ...view, uModel: swordModel(st.sw[i].p) });
        world.shadow.end();
      };

      const reset = () => {
        resetTassels(-2);
        world.reset();
      };

      const puffPos = new Float32Array(24), puffK = new Float32Array(6);
      const fillPuffs = (w) => {
        puffPos.fill(0); puffK.fill(0);
        if (w >= CUT_BACK) return;
        lands.forEach((l, i) => {
          const u = w - l.t;
          if (u < 0 || u > 1.6) return;
          const s = Math.min(1.1, l.v / 7), grow = 1 - Math.exp(-u * 4);
          [0.4, 0.78].forEach((along_, k) => {
            const c = v3.lerp(l.a, l.b, along_), j = i * 2 + k;
            puffPos.set([c[0], c[1] + 0.06 + 0.14 * grow, c[2] + 0.1 * grow, 0.14 + 0.3 * grow], j * 4);
            puffK[j] = 0.55 * s * sstep(0, 0.06, u) * Math.exp(-u / 0.42);
          });
        });
      };

      reset();
      let lastInsert = false;

      const probe = new FX.Camera();
      let steelSeen = null;
      const steelExposure = (t0, open, width) => {
        if (steelSeen && steelSeen.t0 === t0 && steelSeen.open === open && steelSeen.width === width) return steelSeen.out;
        const height = (width * 9) / 16;
        const screen = (u, i) => {
          probe.set(cameraPose(u));
          probe.update(width, height);
          const m = probe.viewProj, P = pose(i, u);
          return [P.p, along(P, 0), along(P, 0.5), along(P, 1)].map((p) => {
            const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
            return w > 0.05 ? [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w) * 0.5 * width, ((m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w) * 0.5 * height] : null;
          });
        };
        const inFrame = (q) => Math.abs(q[0]) < 0.55 * width && Math.abs(q[1]) < 0.55 * height;
        const out = [0, 1, 2].map((i) => {
          const blow = CONTACTS.find((c) => (c.a === i || c.b === i) && c.t > t0 - BLOW_REACH && c.t < t0 + open);
          const times = blow && blow.t > t0 ? [t0, blow.t, t0 + open] : [t0, t0 + open];
          const shots = times.map((u) => screen(u, i));
          let sweep = 0;
          for (let k = 0; k < 4; k++) {
            let d = 0;
            for (let j = 1; j < shots.length; j++) {
              const a = shots[j - 1][k], b = shots[j][k];
              if (a && b && (inFrame(a) || inFrame(b))) d += Math.hypot(b[0] - a[0], b[1] - a[1]);
            }
            sweep = Math.max(sweep, d);
          }
          const cut = i === 0 ? sstep(7.2, 7.28, wrapT(t0)) * (1 - sstep(7.76, 7.84, wrapT(t0))) : 0;
          const share = clamp((lerp(STEEL_BLUR, 5, cut) * width) / 1280 / Math.max(sweep, 1e-3), lerp(STEEL_SHARE, 0.2, cut), 1);
          return { c: blow ? Math.max(blow.t, t0) : t0 + 0.5 * open, span: open * share, blur: sweep * share };
        });
        steelSeen = { t0, open, width, out };
        return out;
      };

      return {
        reset,
        step(t, dt) {
          world.step(t, dt);
          stepTassels(t, dt);
        },

        camera(t) {
          const w = wrapT(t);
          if (w >= CUT_BACK) return cameraPose(t);
          let amp = 0;
          for (const c of CONTACTS) if (w > c.t) amp += 0.014 * c.k * c.k * Math.exp(-(w - c.t) * 12);
          for (const h of bigHits.slice(0, 4)) if (w > h.t) amp += 0.014 * Math.min(1, h.v / 4) * Math.exp(-(w - h.t) * 7);
          let push = [0, 0, 0];
          for (const c of CUTS) if (w > c.tCut) {
            const u = w - c.tCut;
            amp += 0.015 * Math.exp(-u * 10);
            push = add(push, scl(c.sweep, 0.04 * (1 - Math.exp(-u * 60)) * Math.exp(-u * 9)));
          }
          const pose = cameraPose(t);
          pose.target = add(pose.target, push);
          return FX.shake(pose, t, amp, 26, 5);
        },

        render(f) {
          const t = f.time;
          ensureTargets(f.width, f.height);
          let tsw = [t, t, t], spans = [1 / 240, 1 / 240, 1 / 240], tsilk = [t, t, t];
          if (f.capture && f.samples > 1) {
            const u = (f.sample + 0.5) / f.samples, open = (t - f.frameTime) / u;
            const expo = steelExposure(f.frameTime, open, f.width);
            const v = 2 * u - 1, off = 0.5 * Math.sign(v) * Math.pow(Math.abs(v), 1.6);
            tsw = expo.map((e) => e.c + e.span * off);
            tsilk = expo.map((e) => e.c + 0.5 * e.span * off);
            spans = expo.map((e) => e.span);
          }
          const { lights, state: sw } = lightsFor(t, tsw);
          const insert = wrapT(t) >= CUT_BACK;
          if (insert !== lastInsert && f.post) f.post.hasHistory = false;
          lastInsert = insert;
          world.lights = lights;
          world.time = t;
          if (world.veg) {
            const g = gustAt(t);
            world.veg.wind = { dir: [1, 0.35], strength: 0.35 + 0.8 * g, gust: 0.7 + g };
          }
          const pieces = cutState(t);
          fillLeaves(t);
          fillSplinters(t);
          fillTassels(tsilk.map((x) => x - f.frameTime), f.camera.eye);
          fillChips(wrapT(f.frameTime));
          fillFlecks(f.frameTime, f.camera);
          fillReflLines();
          fillPuffs(wrapT(f.frameTime));
          const st = { sw, pieces, w: wrapT(t), ts: tsw, span: spans, live: !f.capture };
          if (st.live) fillSweep(t);
          const u = { ...world.uniforms(), uTime: t, uMoonDir: MOON, uGust: gustAt(t), ...cutU };
          drawShadows(f, u, st);

          const rw = refl.w, rh = refl.h;
          mirror.set({ eye: [f.camera.eye[0], -f.camera.eye[1], f.camera.eye[2]], target: [f.camera.target[0], -f.camera.target[1], f.camera.target[2]], fov: 2 * Math.atan(Math.tan((f.camera.fov * Math.PI) / 360) * REFL_WIDE) * 180 / Math.PI });
          mirror.update(rw, rh);
          G.clear(refl, [0, 0, 0, 0], 1.0);
          G.bind(refl);
          const mview = mirror.uniforms(rw, rh);
          const mu = { ...u, ...world.uniforms(), uTime: t, uMoonDir: MOON, uGust: u.uGust, ...cutU };
          drawSolids({ camera: mirror }, mview, mu, st, { lods: 2, swords: false });
          mirrorWorld(f, rw, rh);
          mirror.viewProj = FX.mat4.mul(mirror.viewProj, [1, 0, 0, 0, 0, REFL_DRAW, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
          const lview = mirror.uniforms(rw, rh);
          drawSwords(lview, mu, st);
          const fake = { transparent: () => refl, camera: mirror, width: rw, height: rh, depth: farDepth, time: t };
          reflLines.draw(fake, { soft: 0.05, haloGain: 0, minPx: 1.25 });
          G.setState({});
          G.generateMipmap(refl.tex);

          const tu = world.terrain.uniforms;
          const w = wrapT(t);
          tu.uRefl = refl.tex;
          tu.uReflOn = 1;
          for (let k = 0; k < 10; k++) {
            const a = skimPts[k], b = skimPts[k + 1];
            tu.uScarS.set([a.p[0], a.p[2], b.p[0], b.p[2]], k * 4);
            const age = w - b.t;
            tu.uScarK.set([0, 0, 0, age < 0 ? -1 : age], k * 4);
          }
          tu.uScarFade = w < CUT_BACK ? 1 : 0;
          PLANT.filter(Boolean).forEach((q, k) => tu.uPlant.set([q.tip[0], q.tip[2], w >= q.t && w < CUT_BACK ? 1 : 0, 0], k * 4));
          lands.forEach((l, k) => { tu.uLandA.set([l.a[0], l.a[2], l.b[0], l.b[2]], k * 4); tu.uLandT[k] = w >= l.t && w < CUT_BACK ? w - l.t : -1; });
          for (let i = 0; i < 3; i++) {
            const P = st.sw[i].p, a = along(P, -0.24), b = along(P, 1);
            tu.uBladeA.set([...a, w < CUT_BACK ? 1 : 0], i * 4);
            tu.uBladeB.set([...b, 0], i * 4);
          }
          OCCLUDERS.forEach((o, k) => tu.uOcc.set([o[0], o[1], o[2], 0], k * 4));
          tu.uFlashI.fill(0);
          lights.filter((l) => !l.fill).slice(0, 2).forEach((l, k) => { tu.uFlashP.set([...l.pos, l.radius], k * 4); tu.uFlashI.set(l.color, k * 3); });

          world.lights = lights;
          world.drawSky(f);
          world.drawItems(f);
          G.bind(f.scene);
          drawSolids(f, f.camera.uniforms(f.width, f.height), u, st);
          drawVista(f);
          G.setState({});

          const lp = new Float32Array(32), lc = new Float32Array(32);
          lights.filter((l) => !l.fill).slice(0, 7).forEach((l, i) => { lp.set([...l.pos, 0], i * 4); lc.set([...l.color, 0], i * 4); });
          const a = (wrapT(t) / T) * TAU;
          G.pass(mistProg, mist, {
            ...f.camera.uniforms(mist.w, mist.h), ...world.shadow.uniforms(), uSceneDepth: f.depth, uMoonDir: MOON, uMoonCol: [0.245, 0.425, 0.69], uAmb: [0.007, 0.021, 0.04],
            uLP: lp, uLC: lc, uPuff: puffPos, uPuffK: puffK, uDrift: [Math.cos(a) * 0.9, 0.0, Math.sin(a) * 0.9],
          });
          f.overlay(mistUp, { ...f.camera.uniforms(f.width, f.height), uMist: mist.colors[0], uSceneDepth: f.depth, uMoonDir: MOON, uFxStrata: FX.strata, uInsert: wrapT(t) >= CUT_BACK ? 1 : 0 }, 'premult');

          const hdr = f.transparent();
          G.bind(hdr);
          if (lands.some((l) => w > l.t - 0.02 && w < l.t + 0.66) && w < CUT_BACK) {
            G.setState({ blend: 'premult' });
            G.use(sheetProg, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uMoonDir: MOON, uTime: wrapT(f.frameTime), uSheetA: sheetA, uSheetB: sheetB });
            gl.bindVertexArray(emptyVao);
            gl.drawArrays(gl.TRIANGLES, 0, 3 * 640 * 6);
            gl.bindVertexArray(null);
          }
          G.setState({});
          lines.draw(f, { soft: 0.05, haloGain: 0, minPx: 0.7 });
        },

        motion(t, width = 1920) {
          const blur = Math.max(...steelExposure(t, 0.5 / 60, width).map((e) => e.blur));
          return { samples: FX.clamp(Math.ceil((3 * blur) / 16) * 16, 64, 96) };
        },
        look(t) {
          const fl = flashAt(t).k;
          const k = Math.min(fl, 1.3);
          const w = wrapT(t);
          const struckLight = w > CUT_T[0] ? Math.exp(-Math.max(0, w - CUT_T[0] - 0.08) * 5) * sstep(CUT_T[0], CUT_T[0] + 0.12, w) : 0;
          return {
            exposure: world.look.exposure * 1.13 * (1 - 0.07 * k) * (1 + 0.06 * struckLight),
            tonemap: 'film',
            bloom: 0.055 + 0.018 * k,
            bloomRadius: 0.95,
            streak: 0.015 + 0.028 * k,
            streakThreshold: 2.4,
            streakTint: [0.6, 0.75, 1.0],
            saturation: 1.0,
            contrast: 1.0,
            lift: [0.001, 0.0022, 0.006],
            gain: [1.035, 1.0, 0.99],
            vignette: 0.34,
            aberration: 0.0003 + 0.0004 * Math.max(0, k - 0.3),
          };
        },
      };
    },
  });
})();
