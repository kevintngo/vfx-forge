(() => {
  'use strict';
  const FX = window.FX;
  const { v3, smoothstep, sat, lerp, clamp } = FX;

  const D = 12;
  const TAU = Math.PI * 2;
  const EYE = [0, 4.9, 17];
  const BH = [5, 25.5, -82];
  const RS = 3.4;
  const R_IN = 2.7, R_OUT = 12.5;
  const NORMAL = v3.norm([0.13, 1, 0.41]);
  const toCam = v3.norm(v3.sub(EYE, BH));
  const E1 = v3.norm(v3.sub(toCam, v3.scale(NORMAL, v3.dot(toCam, NORMAL))));
  const E2 = v3.cross(NORMAL, E1);
  const radialAt = (th) => { const c = Math.cos(th), s = Math.sin(th); return [E1[0] * c + E2[0] * s, E1[1] * c + E2[1] * s, E1[2] * c + E2[2] * s]; };
  const diskPos = (r, th, h = 0) => {
    const c = Math.cos(th) * r, s = Math.sin(th) * r;
    return [BH[0] + E1[0] * c + E2[0] * s + NORMAL[0] * h, BH[1] + E1[1] * c + E2[1] * s + NORMAL[1] * h, BH[2] + E1[2] * c + E2[2] * s + NORMAL[2] * h];
  };
  const SUN = v3.norm([0.05, 0.22, -0.975]);
  const toHole = v3.norm(v3.sub(BH, [0, 0, -4]));
  const wrap = (t) => ((t % D) + D) % D;
  const bump = (t, a, b, c, d) => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
  const env = (t, a, b, c, d) => { const u = wrap(t); return Math.max(bump(u, a, b, c, d), bump(u + D, a, b, c, d), bump(u - D, a, b, c, d)); };
  const feedAt = (t) => env(t, 5.2, 7.2, 9.6, 12.9);
  const jetAt = (t) => env(t, 6.8, 6.86, 9.0, 10.45);
  const T_HIT = 5.3;
  const hitAt = (t) => env(t, T_HIT - 0.06, T_HIT + 0.06, T_HIT + 1.1, T_HIT + 2.0);
  const HIT_R = 26.4, HIT_TH = 1.43;
  const flashAt = (t) => smoothstep(TD + 0.03, TD + 0.12, t) * Math.exp(-Math.max(t - TD - 0.12, 0) / 0.42);
  const surgeAt = (t) => env(t, 1.2, 5.2, 8.4, 11.6);

  const TD = 3.8;
  const BODY_R = 7.2;
  const TAU_MIN = -7.6, TAU_MAX = 12.4;
  const pulseAt = (t) => env(t, TD + 0.03, TD + 0.12, TD + 0.22, TD + 0.85);
  const V_FAR = 3.8, V_TD = 8.5, V_T = 1.6;
  const bodyR = (tau) => { const u = Math.max(TD - tau, 0); return 35 + V_FAR * u + (V_TD - V_FAR) * V_T * (1 - Math.exp(-u / V_T)); };
  const bodyTh = (tau) => { const u = Math.max(TD - tau, 0); return -1.32 - 0.012 * Math.max(u - 1, 0); };
  const liftOf = (r) => 15 * smoothstep(21, 33, r);
  const centreOn = (tau) => { const r = bodyR(tau); return diskPos(r, bodyTh(tau), liftOf(r)); };
  const farAt = (tau) => { const x = -1 - tau; return x <= 0 ? 1 : 1 + 0.5 * x * x / (x + 0.7); };
  const centreAt = (tau) => {
    const f = farAt(tau);
    if (f === 1) return centreOn(tau);
    const c = centreOn(tau + 1.5 * (f - 1));
    return [EYE[0] + (c[0] - EYE[0]) * f, EYE[1] + (c[1] - EYE[1]) * f, EYE[2] + (c[2] - EYE[2]) * f];
  };
  const kAt = (tau) => (tau <= TD ? 1 + 0.13 * smoothstep(-6, 0.5, tau) + 0.12 * smoothstep(1.0, TD, tau) + 0.18 * smoothstep(TD - 1.5, TD, tau) : lerp(1.43, 1.1, smoothstep(0, 1.6, tau - TD)));
  const taperAt = (tau) => (tau <= TD ? 0.13 * smoothstep(-5, 0.5, tau) + 0.13 * smoothstep(1.2, TD, tau) : lerp(0.26, 0.1, smoothstep(0, 1.6, tau - TD)));
  const tidalAxis = (tau) => {
    const c = centreAt(tau), view = v3.norm(v3.sub(c, EYE)), a = v3.sub(c, BH);
    return v3.norm(v3.sub(a, v3.scale(view, v3.dot(a, view))));
  };
  const deform = (v, a, k, tap) => {
    const al = v3.dot(v, a), pe = v3.sub(v, v3.scale(a, al));
    const t = sat(-al / BODY_R), s = t * t * t * tap;
    return v3.add(v3.scale(a, al * k * (1 + 0.3 * s)), v3.scale(pe, (1 - 0.6 * s) * Math.pow(k, -0.12)));
  };

  const PATH_K = [[-0.2, 42.9, -0.855, 16.6], [0, 35, -1.32, 15], [0.2, 27.5, -0.855, 17.0], [0.35, 25.2, -0.5, 18.8],
    [0.45, 25.6, -0.11, 17.6], [0.55, 27.4, 0.38, 13.2], [0.62, 28.6, 0.75, 8.6], [0.69, 28.2, 1.09, 4.2],
    [0.76, 26.4, 1.43, 1.4], [0.84, 22.4, 1.83, 0.3], [1.0, 14.4, 2.5, 0], [1.2, 10.4, 3.3, 0], [1.5, 8.0, 4.4, 0], [1.9, 6.5, 5.8, 0]];
  const knotSpline = (u, c) => {
    let i = 1;
    while (i < PATH_K.length - 3 && u > PATH_K[i + 1][0]) i++;
    const a = PATH_K[i - 1], p = PATH_K[i], q = PATH_K[i + 1], b = PATH_K[i + 2];
    const d = q[0] - p[0], t = clamp((u - p[0]) / d, 0, 1), t2 = t * t, t3 = t2 * t;
    const m1 = (q[c] - a[c]) / (q[0] - a[0]) * d, m2 = (b[c] - p[c]) / (b[0] - p[0]) * d;
    return (2 * t3 - 3 * t2 + 1) * p[c] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * q[c] + (t3 - t2) * m2;
  };
  const rawPath = (u) => diskPos(knotSpline(u, 1), knotSpline(u, 2), knotSpline(u, 3));
  const P0 = rawPath(0), PD = v3.scale(v3.sub(rawPath(0.002), P0), 500);
  const pathAt = (u) => (u < 0 ? [P0[0] + PD[0] * u, P0[1] + PD[1] * u, P0[2] + PD[2] * u] : rawPath(u));
  const pathTan = (u) => v3.norm(v3.sub(pathAt(u + 0.004), pathAt(u - 0.004)));
  const PLEN = (() => {
    const t = [0];
    let a = rawPath(0);
    for (let i = 1; i <= 120; i++) { const b = rawPath(i / 100); t.push(t[i - 1] + v3.len(v3.sub(b, a))); a = b; }
    return t;
  })();
  const pathLen = (u) => {
    if (u <= 0) return u * v3.len(PD);
    const x = Math.min(u * 100, 119.999), i = Math.floor(x);
    return lerp(PLEN[i], PLEN[i + 1], x - i);
  };

  const CREEP = 0.45, RUSH = 0.42, PULL = 0.012;
  const V0 = V_TD / v3.len(PD);
  const along = (u0, s, rush) => {
    if (s <= 0) return u0;
    const x = RUSH * rush * s;
    return u0 + V0 * s + (u0 + CREEP) * (Math.exp(x) - 1 - x) + PULL * rush * s * s;
  };
  const shrinkAt = (du) => 1 - 0.56 * smoothstep(0.0, 0.6, du);
  const orbitAt = (u, spread, s) => {
    const c = pathAt(u), k = 1 + 0.2 * spread * smoothstep(0, 1.6, s);
    return [BH[0] + (c[0] - BH[0]) * k, BH[1] + (c[1] - BH[1]) * k, BH[2] + (c[2] - BH[2]) * k];
  };
  const pieceAt = (P, extra = {}) => {
    const u0 = clamp(v3.dot(v3.sub(P, P0), PD) / v3.dot(PD, PD), -0.25, 0.45);
    return { u0, W: v3.sub(P, pathAt(u0)), rush: 1, ...extra };
  };
  const BOW = 1.2;
  const bowAt = (u, ut) => BOW * Math.sin(Math.PI * clamp((u - ut) / Math.max(0.855 - ut, 0.1), 0, 1));
  const lift = (p, h) => [p[0], p[1] + h, p[2]];
  const qmul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  function hash3(x, y, z, s) {
    let v = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s + 1, 0x2545f491);
    v = Math.imul(v ^ (v >>> 13), 1103515245);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y, z, s) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    let fx = x - X, fy = y - Y, fz = z - Z;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const h = (i, j, k) => hash3(X + i, Y + j, Z + k, s);
    return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), fx), lerp(h(0, 1, 0), h(1, 1, 0), fx), fy),
      lerp(lerp(h(0, 0, 1), h(1, 0, 1), fx), lerp(h(0, 1, 1), h(1, 1, 1), fx), fy), fz) * 2 - 1;
  }
  const VHASH = `
float vhash(ivec3 c, int s){
  uint v = (uint(c.x) * 374761393u) ^ (uint(c.y) * 668265263u) ^ (uint(c.z) * 1274126177u) ^ (uint(s + 1) * 625341585u);
  v = (v ^ (v >> 13u)) * 1103515245u;
  return float(v ^ (v >> 16u)) * (1.0 / 4294967296.0);
}
float vn(vec3 p, int s){
  vec3 P = floor(p), f = p - P; f = f * f * (3.0 - 2.0 * f); ivec3 i = ivec3(P);
  return mix(mix(mix(vhash(i, s), vhash(i + ivec3(1, 0, 0), s), f.x), mix(vhash(i + ivec3(0, 1, 0), s), vhash(i + ivec3(1, 1, 0), s), f.x), f.y),
    mix(mix(vhash(i + ivec3(0, 0, 1), s), vhash(i + ivec3(1, 0, 1), s), f.x), mix(vhash(i + ivec3(0, 1, 1), s), vhash(i + ivec3(1, 1, 1), s), f.x), f.y), f.z) * 2.0 - 1.0;
}
`;
  function sphere(sub) {
    const t = (1 + Math.sqrt(5)) / 2;
    const verts = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v3.norm);
    let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const mids = new Map();
    const mid = (a, b) => {
      const key = a < b ? a * 1048576 + b : b * 1048576 + a;
      let i = mids.get(key);
      if (i === undefined) { i = verts.length; verts.push(v3.norm(v3.add(verts[a], verts[b]))); mids.set(key, i); }
      return i;
    };
    for (let s = 0; s < sub; s++) {
      const nf = [];
      for (const [a, b, c] of f) {
        const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      f = nf;
    }
    return { verts, faces: f };
  }
  function rockShape(seed, planes, rough, bevel = 0.07, lump = 0, cut = 1, octs = 4, grooves = 1) {
    const R = FX.rng(seed * 977 + 5);
    const cuts = [];
    for (let i = 0; i < planes; i++) {
      const z = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - z * z);
      cuts.push([s * Math.cos(a), z, s * Math.sin(a), (0.66 + R() * 0.3) * cut]);
    }
    return (n) => {
      let r = 1.05;
      for (const c of cuts) {
        const d = n[0] * c[0] + n[1] * c[1] + n[2] * c[2];
        if (d > 0.05) {
          const rr = c[3] / d;
          const h = sat(0.5 + 0.5 * (r - rr) / bevel);
          r = lerp(r, rr, h) - bevel * h * (1 - h);
        }
      }
      let a = 0.13 * rough, f = 1.7;
      for (let o = 0; o < octs; o++) { r += a * vnoise(n[0] * f, n[1] * f, n[2] * f, seed + o); a *= 0.52; f *= 2.3; }
      r -= 0.05 * grooves * rough * Math.max(0, 1 - Math.abs(vnoise(n[0] * 3.3, n[1] * 3.3, n[2] * 3.3, seed + 9)) * 7);
      if (lump) r += lump * (vnoise(n[0] * 2.3, n[1] * 2.3, n[2] * 2.3, seed + 17) + 1.4 * (0.25 - Math.abs(vnoise(n[0] * 3.1, n[1] * 3.1, n[2] * 3.1, seed + 23))));
      return r;
    };
  }
  function vertexNormals(pos, faces) {
    const nor = pos.map(() => [0, 0, 0]);
    const fn = faces.map(([a, b, c]) => {
      const A = pos[a], B = pos[b], C = pos[c];
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1;
      for (const i of [a, b, c]) { const n = nor[i]; n[0] += x; n[1] += y; n[2] += z; }
      return [x / l, y / l, z / l];
    });
    return { nor: nor.map(v3.norm), fn };
  }
  function rockGeometry(sub, radius, facet = 0.4) {
    const s = sphere(sub);
    const pos = s.verts.map((n) => v3.scale(n, radius(n)));
    const { nor, fn } = vertexNormals(pos, s.faces);
    const P = new Float32Array(s.faces.length * 9), N = new Float32Array(s.faces.length * 9);
    s.faces.forEach((f, k) => f.forEach((i, j) => {
      P.set(pos[i], k * 9 + j * 3);
      N.set(v3.norm(v3.add(v3.scale(nor[i], 1 - facet), v3.scale(fn[k], facet))), k * 9 + j * 3);
    }));
    const indices = new Uint32Array(s.faces.length * 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    return { positions: P, normals: N, indices };
  }
  const partOf = (n, seeds) => {
    const x = n[0], y = n[1], z = n[2];
    const wx = x + 0.13 * vnoise(x * 4, y * 4, z * 4, 31) + 0.032 * vnoise(x * 11, y * 11, z * 11, 34) + 0.018 * vnoise(x * 23, y * 23, z * 23, 37);
    const wy = y + 0.13 * vnoise(x * 4, y * 4, z * 4, 32) + 0.032 * vnoise(x * 11, y * 11, z * 11, 35) + 0.018 * vnoise(x * 23, y * 23, z * 23, 38);
    const wz = z + 0.13 * vnoise(x * 4, y * 4, z * 4, 33) + 0.032 * vnoise(x * 11, y * 11, z * 11, 36) + 0.018 * vnoise(x * 23, y * 23, z * 23, 39);
    let best = 0, bd = 9;
    for (let i = 0; i < seeds.length; i++) {
      const p = seeds[i].p, dx = wx - p[0], dy = wy - p[1], dz = wz - p[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - seeds[i].w;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  function moonletGeometry(radius, seeds, sub, trimmed) {
    const s = sphere(sub), F = s.faces, NF = F.length;
    const trim = [];
    const pos = s.verts.map((n) => { const p = v3.scale(n, radius(n)); trim.push(trimmed ? trimmed() : 0); return p; });
    const { nor, fn } = vertexNormals(pos, F);
    const part = F.map(([a, b, c]) => partOf(v3.norm(v3.add(v3.add(s.verts[a], s.verts[b]), s.verts[c])), seeds));

    const NE = (NF * 3) / 2, ea = new Int32Array(NE), eb = new Int32Array(NE), f0 = new Int32Array(NE), f1 = new Int32Array(NE);
    const adj = new Int32Array(NF * 3), used = new Uint8Array(NF), found = new Map();
    let ne = 0;
    for (let k = 0; k < NF; k++) {
      for (let j = 0; j < 3; j++) {
        const u = F[k][j], v = F[k][(j + 1) % 3], key = u < v ? u * 1048576 + v : v * 1048576 + u, e = found.get(key);
        if (e === undefined) { found.set(key, ne); ea[ne] = u; eb[ne] = v; f0[ne] = k; ne++; }
        else { f1[e] = k; const o = f0[e]; adj[k * 3 + used[k]++] = o; adj[o * 3 + used[o]++] = k; }
      }
    }

    const seen = new Uint8Array(NF), list = new Int32Array(NF);
    for (let pass = 0; pass < 3; pass++) {
      const groups = [], main = seeds.map(() => 0);
      let n = 0;
      seen.fill(0);
      for (let k = 0; k < NF; k++) {
        if (seen[k]) continue;
        const start = n;
        list[n++] = k; seen[k] = 1;
        for (let h = start; h < n; h++) for (let j = 0; j < 3; j++) { const q = adj[list[h] * 3 + j]; if (!seen[q] && part[q] === part[k]) { seen[q] = 1; list[n++] = q; } }
        groups.push([start, n]);
        main[part[k]] = Math.max(main[part[k]], n - start);
      }
      for (const [start, end] of groups) {
        const p = part[list[start]];
        if (end - start === main[p]) continue;
        const votes = new Array(seeds.length).fill(0);
        for (let h = start; h < end; h++) for (let j = 0; j < 3; j++) { const q = part[adj[list[h] * 3 + j]]; if (q !== p) votes[q]++; }
        let best = p, most = 0;
        votes.forEach((v, q) => { if (v > most) { most = v; best = q; } });
        for (let h = start; h < end; h++) part[list[h]] = best;
      }
    }

    const link = new Map();
    for (let e = 0; e < ne; e++) {
      if (part[f0[e]] === part[f1[e]]) continue;
      for (const [a, b] of [[ea[e], eb[e]], [eb[e], ea[e]]]) { const l = link.get(a); if (l) l.push(b); else link.set(a, [b]); }
    }
    for (let it = 0; it < 4; it++) {
      const moved = [];
      for (const [v, l] of link) if (l.length === 2) moved.push([v, v3.lerp(pos[v], v3.scale(v3.add(pos[l[0]], pos[l[1]]), 0.5), 0.6)]);
      for (const [v, q] of moved) pos[v] = q;
    }

    const sum = seeds.map(() => [0, 0, 0, 0]);
    F.forEach((f, k) => { for (const i of f) { const q = sum[part[k]], n = s.verts[i], t = trim[i]; q[0] += pos[i][0] + n[0] * t; q[1] += pos[i][1] + n[1] * t; q[2] += pos[i][2] + n[2] * t; q[3]++; } });
    const centre = sum.map((q, p) => (q[3] ? v3.scale([q[0] / q[3], q[1] / q[3], q[2] / q[3]], 0.78) : v3.scale(seeds[p].p, 0.6)));
    const dirs = centre.map(v3.norm), half = seeds.map(() => 0);
    F.forEach((f, k) => { const p = part[k]; for (const i of f) half[p] = Math.max(half[p], Math.acos(clamp(v3.dot(v3.norm(pos[i]), dirs[p]), -1, 1))); });
    const BLUNT = { 0: 0.56, 18: 0.66, 36: 0.66, 37: 0.58 };
    const SHALLOW = { 13: 0.85, 38: 0.72 };
    const apex = dirs.map((d, p) => v3.scale(d, radius(d) * (SHALLOW[p] || clamp(1 - 1.6 * half[p], BLUNT[p] || 0.32, 0.68))));

    const jag = (q, seed, amp) => {
      const x = q[0], y = q[1], z = q[2], o = [x, y, z];
      for (let k = 0; k < 3; k++) {
        o[k] += amp * (0.24 * vnoise(x * 1.6, y * 1.6, z * 1.6, seed + 13 + k) + 0.13 * vnoise(x * 3.1, y * 3.1, z * 3.1, seed + k)
          + 0.065 * vnoise(x * 7.5, y * 7.5, z * 7.5, seed + 5 + k) + 0.028 * vnoise(x * 17, y * 17, z * 17, seed + 9 + k));
      }
      return o;
    };
    const rings = new Map();
    const ring = (p, v, t, level) => {
      const key = (p * 16 + level) * 1048576 + v;
      let q = rings.get(key);
      if (q) return q;
      const rv = v3.len(pos[v]), tip = v3.len(apex[p]);
      const h = Math.sin(v * 12.9898 + level * 78.233) * 43758.5453;
      t += (h - Math.floor(h) - 0.5) * 0.11;
      const d = v3.norm(v3.lerp(dirs[p], v3.norm(pos[v]), 1 - (1 - t) * (1 - t)));
      q = jag(v3.scale(d, Math.min(lerp(tip, rv, t), rv - 0.3 * (1 - t))), 71, Math.min(1, 1.7 * (1 - t)));
      const len = v3.len(q);
      q = v3.scale(q, Math.min(1, (rv - 0.24 * (1 - t)) / len, (radius(v3.scale(q, 1 / len)) - 0.02 - 0.24 * (1 - t)) / len));
      rings.set(key, q);
      return q;
    };

    const DEPTHS = [0.87, 0.73, 0.59, 0.45, 0.31, 0.17];
    const cut = [];
    for (let e = 0; e < ne; e++) if (part[f0[e]] !== part[f1[e]]) cut.push(e);
    const PER = DEPTHS.length * 2 + 1, NW = cut.length * 2 * PER;
    const positions = new Float32Array((NF + NW) * 9), normals = new Float32Array((NF + NW) * 9);
    let at = 0;
    const put = (a, x, y, z, len) => {
      const l = len / (Math.sqrt(x * x + y * y + z * z) || 1);
      positions[at] = a[0]; positions[at + 1] = a[1]; positions[at + 2] = a[2];
      normals[at] = x * l; normals[at + 1] = y * l; normals[at + 2] = z * l;
      at += 3;
    };
    for (let k = 0; k < NF; k++) {
      for (const i of F[k]) put(pos[i], nor[i][0] * 0.6 + fn[k][0] * 0.4, nor[i][1] * 0.6 + fn[k][1] * 0.4, nor[i][2] * 0.6 + fn[k][2] * 0.4, 1 + part[k]);
    }

    const tris = new Array(NW * 3), broad = new Float32Array(NW * 3), slot = new Int32Array(NW * 3), owner = new Uint8Array(NW);
    let wide = [0, 0, 1];
    const slots = new Map(), acc = [];
    let nt = 0;
    const tri = (a, b, c, p) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      broad.set(wide, nt * 3);
      owner[nt] = p;
      const corner = (q, j) => {
        const key = ((p * 2048 + Math.round(q[0] * 400) + 1024) * 2048 + Math.round(q[1] * 400) + 1024) * 2048 + Math.round(q[2] * 400) + 1024;
        let i = slots.get(key);
        if (i === undefined) { i = acc.length; slots.set(key, i); acc.push(0, 0, 0); }
        acc[i] += nx; acc[i + 1] += ny; acc[i + 2] += nz;
        tris[nt * 3 + j] = q; slot[nt * 3 + j] = i;
      };
      corner(a, 0); corner(b, 1); corner(c, 2);
      nt++;
    };
    const faces = new Map(), flat = (p, a, b) => v3.cross(v3.sub(apex[p], pos[a]), v3.sub(pos[b], pos[a]));
    for (const e of cut) {
      for (let side = 0; side < 2; side++) {
        const p = part[side ? f1[e] : f0[e]], key = p * 64 + part[side ? f0[e] : f1[e]];
        faces.set(key, v3.add(faces.get(key) || [0, 0, 0], flat(p, side ? eb[e] : ea[e], side ? ea[e] : eb[e])));
      }
    }
    for (const e of cut) {
      for (let side = 0; side < 2; side++) {
        const p = part[side ? f1[e] : f0[e]], a = side ? eb[e] : ea[e], b = side ? ea[e] : eb[e];
        let A = pos[a], B = pos[b];
        wide = v3.norm(v3.add(v3.norm(faces.get(p * 64 + part[side ? f0[e] : f1[e]])), v3.scale(v3.norm(flat(p, a, b)), 0.2)));
        DEPTHS.forEach((t, level) => {
          const A1 = ring(p, a, t, level), B1 = ring(p, b, t, level);
          tri(A, A1, B, p); tri(B, A1, B1, p);
          A = A1; B = B1;
        });
        tri(A, apex[p], B, p);
      }
    }
    for (let i = 0; i < nt; i++) {
      for (let j = 0; j < 3; j++) {
        const h = slot[i * 3 + j], l = 0.35 / (Math.sqrt(acc[h] * acc[h] + acc[h + 1] * acc[h + 1] + acc[h + 2] * acc[h + 2]) || 1);
        put(tris[i * 3 + j], acc[h] * l + broad[i * 3] * 0.65, acc[h + 1] * l + broad[i * 3 + 1] * 0.65, acc[h + 2] * l + broad[i * 3 + 2] * 0.65, 101 + owner[i]);
      }
    }
    const indices = new Uint32Array(positions.length / 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    return { positions, normals, indices, centre };
  }

  const GAS_U0 = Math.log(2.55), GAS_U1 = Math.log(13.2);
  const GAS_BASE_FS = `
#include <common>
uniform int uSalt;
uniform vec2 uRes;
out vec4 o;
float pv(vec2 p, int per, int seed){
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  int x0 = int(mod(i.x, float(per))), x1 = int(mod(i.x + 1.0, float(per))), y = int(i.y) + 4096;
  float a = hashI3(ivec3(x0, y, seed)).x, b = hashI3(ivec3(x1, y, seed)).x;
  float c = hashI3(ivec3(x0, y + 1, seed)).x, d = hashI3(ivec3(x1, y + 1, seed)).x;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
vec4 gas(float s, float w, int salt){
  float churn = mix(0.9, 0.38, smoothstep(1.1, 2.1, w));
  vec2 wa = vec2(pv(vec2(s * 5.0, w * 5.0), 5, salt + 1), pv(vec2(s * 5.0, w * 5.0 + 0.37), 5, salt + 2)) - 0.5;
  vec2 wb = vec2(pv(vec2(s * 17.0, w * 13.0), 17, salt + 3), pv(vec2(s * 17.0, w * 13.0 + 0.61), 17, salt + 4)) - 0.5;
  vec2 wc = vec2(pv(vec2(s * 47.0, w * 36.0), 47, salt + 5), pv(vec2(s * 47.0, w * 36.0 + 0.13), 47, salt + 6)) - 0.5;
  float s1 = s + churn * (wa.x * 0.085 + wb.x * 0.034 + wc.x * 0.012);
  float w1 = w + churn * (wa.y * 0.135 + wb.y * 0.058 + wc.y * 0.022);
  float big = pv(vec2(s1 * 3.0, w1 * 2.6), 3, salt + 7) * 0.6 + pv(vec2(s1 * 8.0, w1 * 5.5), 8, salt + 8) * 0.4;
  float fil = pv(vec2(s1 * 10.0, w1 * 11.0), 10, salt + 9) * 0.44 + pv(vec2(s1 * 22.0, w1 * 26.0), 22, salt + 10) * 0.34
    + pv(vec2(s1 * 46.0, w1 * 58.0), 46, salt + 11) * 0.22;
  float billow = pv(vec2(s1 * 34.0, w1 * 17.0), 34, salt + 12) * 0.46 + pv(vec2(s1 * 82.0, w1 * 41.0), 82, salt + 13) * 0.33
    + pv(vec2(s1 * 202.0, w1 * 92.0), 202, salt + 14) * 0.21;
  float dust = pv(vec2(s1 * 7.0, w1 * 8.0), 7, salt + 15) * 0.65 + pv(vec2(s1 * 19.0, w1 * 21.0), 19, salt + 16) * 0.35;
  return vec4(big, fil, billow, dust);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  o = gas(uv.x, mix(${GAS_U0.toFixed(5)}, ${GAS_U1.toFixed(5)}, uv.y), uSalt);
}`;
  const GAS_FS = `
#include <common>
uniform float uT, uTurn;
uniform vec2 uRes;
uniform sampler2D uGasA, uGasB;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float lr = mix(${GAS_U0.toFixed(5)}, ${GAS_U1.toFixed(5)}, uv.y), r = exp(lr);
  float om = 4.6 * pow(r, -1.5) / TAU;
  float tph = fract(uT / 3.0), tph2 = fract(uT / 3.0 + 0.5);
  float wa = 1.0 - abs(2.0 * tph - 1.0);
  float base = uv.x - uTurn + lr * 0.42;
  vec4 A = textureLod(uGasA, vec2(base - om * (tph - 0.5) * 3.0, uv.y), 0.0);
  vec4 B = textureLod(uGasB, vec2(base - om * (tph2 - 0.5) * 3.0 + 0.37, uv.y), 0.0);
  float k = 1.0 / sqrt(wa * wa + (1.0 - wa) * (1.0 - wa));
  vec4 n = saturate(0.5 + (mix(B, A, wa) - 0.5) * k);
  float big = smoothstep(0.24, 0.76, n.x), fil = smoothstep(0.3, 0.72, n.y), billow = smoothstep(0.26, 0.74, n.z);
  float emit = (0.26 + 1.45 * big * big) * (0.42 + 1.2 * fil * fil) * (0.2 + 1.85 * billow * billow);
  float temp = saturate(0.5 + 0.55 * (billow - 0.5) + 0.45 * (fil - 0.5) + 0.3 * (big - 0.5));
  float dust = smoothstep(0.56, 0.8, n.w);
  float dens = (0.18 + 1.25 * big * big) * (0.35 + 1.3 * fil) * (0.7 + 0.6 * billow);
  const vec4 KNOT[9] = vec4[9](vec4(3.05, 0.07, 3.0, 1.0), vec4(3.3, 0.53, 3.0, 0.8), vec4(3.7, 0.81, 2.0, 1.0), vec4(4.1, 0.33, 2.0, 0.9),
    vec4(4.5, 0.95, 2.0, 0.7), vec4(5.0, 0.18, 2.0, 0.9), vec4(5.6, 0.67, 2.0, 0.7), vec4(3.5, 0.44, 2.0, 0.8), vec4(6.3, 0.03, 2.0, 0.55));
  float knot = 0.0;
  for (int i = 0; i < 9; i++){
    vec4 K = KNOT[i];
    float da = fract(uv.x - K.y - K.z * uT / 12.0 + 0.5) - 0.5;
    if (da > 0.04 || da < -0.22) continue;
    float lk = log(K.x) - 0.45 * min(da, 0.0);
    float sw = 0.032 + 0.14 * max(-da, 0.0);
    knot += K.w * (da > 0.0 ? exp(-sq(da / 0.011)) : exp(da / 0.048)) * exp(-sq((lr - lk) / sw));
  }
  knot *= 0.35 + 1.3 * billow;
  emit += 1.6 * knot;
  temp = saturate(temp + 0.35 * knot);
  dens += 0.5 * knot;
  o = vec4(emit, temp, dust, dens);
}`;

  const FAR_SOURCES = (() => {
    const R = FX.rng(4242), out = [];
    const tint = () => { const k = R(); return k < 0.35 ? [0.6, 0.74, 1.0] : k < 0.65 ? [0.95, 0.96, 1.0] : k < 0.86 ? [1.0, 0.86, 0.66] : [1.0, 0.62, 0.38]; };
    for (let i = 0; i < 34; i++) {
      const near = i < 9;
      const rad = near ? 0.012 + 0.05 * (i / 9) + 0.012 * R() : 0.07 + 0.27 * Math.pow(R(), 0.8);
      const a = i * 2.39996 + R() * 0.9;
      const bright = (near ? 0.11 : 0.5) * Math.min(0.25 + 1.9 * Math.pow(R(), 3), near ? 0.75 : 9);
      const c = tint();
      const sz_ = R();
      out.push([Math.cos(a) * rad, Math.sin(a) * rad * 0.85, 0.0007 + 0.0011 * sz_ * sz_, bright, ...c]);
    }
    return out;
  })();
  const HOLE_GLSL = (steps) => `
#include <sky>
#include <color>
uniform vec3 uBH, uE1, uE2, uN;
uniform float uRs, uFeed, uHit, uJet, uJetAge, uLoop, uTime, uNoiseFrame, uEinstein, uPix;
uniform vec4 uStream[12];
uniform vec2 uKnot;
uniform vec2 uHitAt;
uniform float uHitAge;
uniform vec4 uFlash;
uniform vec3 uArrive;

const mat3 TILT = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
vec3 coil(float q, float k, float z){ return TILT * vec3(cos(q) * k, sin(q) * k, z); }

uniform sampler2D uBHNeb;
uniform vec4 uNebPatch;
vec2 bhNebUV(vec3 d){
  vec2 ae = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));
  return (ae - uNebPatch.xz) / (uNebPatch.yw - uNebPatch.xz);
}
vec4 bhNebula(vec2 uv, vec2 ux, vec2 uy){
  float inside = smoothstep(0.0, 0.06, min(uv.x, 1.0 - uv.x)) * smoothstep(0.0, 0.08, min(uv.y, 1.0 - uv.y));
  return mix(vec4(0.006, 0.006, 0.014, 1.0), textureGrad(uBHNeb, uv, ux, uy), inside);
}

const int NFAR = ${FAR_SOURCES.length};
const vec4 FARS[NFAR] = vec4[NFAR](${FAR_SOURCES.map((f) => `vec4(${f.slice(0, 4).map((v) => v.toFixed(6)).join(', ')})`).join(', ')});
const vec3 FARC[NFAR] = vec3[NFAR](${FAR_SOURCES.map((f) => `vec3(${f.slice(4, 7).map((v) => v.toFixed(3)).join(', ')})`).join(', ')});
vec3 bhFar(vec2 sp, float px){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < NFAR; i++){
    vec4 f = FARS[i];
    vec2 d = sp - f.xy;
    float sz = max(f.z, 0.8 * px);
    float q = dot(d, d) / (sz * sz);
    if (q < 9.0) sum += FARC[i] * f.w * exp(-q) * sq(f.z / sz);
  }
  return sum;
}
vec3 bhGalaxy(vec2 sp){
  vec2 g = sp - vec2(-0.034, 0.043);
  if (dot(g, g) > 0.0036) return vec3(0.0);
  g = mat2(0.78, -0.62, 0.62, 0.78) * g;
  float gy = g.y - g.x * abs(g.x) * 3.0;
  float disc = exp(-sq(g.x / 0.022) - sq(gy / 0.0085));
  float lane = 1.0 - 0.55 * exp(-sq((gy - 0.0014) / 0.0015)) * smoothstep(0.002, 0.008, abs(g.x));
  float knots = 0.35 * smoothstep(0.3, 0.75, noiseT(vec3(vec2(g.x * 13.0, gy * 24.0) + 0.31, 0.3)).r);
  for (int k = 0; k < 9; k++){
    float fk = float(k);
    vec3 h = fract(vec3(0.618, 0.755, 0.569) * (fk * 1.7 + 0.37) * 5.3);
    vec2 c = vec2((fk - 4.0) * 0.0062 + (h.x - 0.5) * 0.004, (h.y - 0.5) * 0.0075);
    vec2 w = vec2(0.0022 + 0.0022 * h.z, 0.0014 + 0.0012 * h.x);
    knots += (0.3 + 0.9 * h.y * h.y) * exp(-dot((vec2(g.x, gy) - c) / w, (vec2(g.x, gy) - c) / w));
  }
  float core = exp(-dot(vec2(g.x, gy * 1.7), vec2(g.x, gy * 1.7)) / 0.000035);
  return (vec3(0.46, 0.6, 1.0) * disc * (0.04 + 1.5 * knots) * 0.075 + vec3(1.0, 0.74, 0.46) * core * 0.12) * lane;
}

float streamsAt(float r, float phi, float fw){
  float sum = 0.0;
  for (int i = 0; i < 12; i++){
    vec4 s = uStream[i];
    if (s.z <= 0.001) continue;
    float back = mod(s.y - phi + 0.35, TAU) - 0.35;
    float re = s.x + max(back, 0.0) * 0.52;
    float w0 = 0.17 + 0.13 * max(back, 0.0), w = sqrt(w0 * w0 + fw * fw);
    float dr = (r - re) / w;
    float along = back < 0.0 ? exp(-back * back * 38.0) : exp(-back / s.w) * (1.0 - smoothstep(4.4, 5.8, back));
    sum += s.z * exp(-dr * dr) * along * (w0 / w);
  }
  return sum;
}
float knotAt(float r, float phi, float r0, float a, float fw){
  float d = mod(phi - a - (r - r0) * 0.8 + PI, TAU) - PI;
  float w = sqrt(0.0576 + fw * fw);
  return exp(-sq((r - r0) / w) - sq(d / (d > 0.0 ? 0.42 : 1.5))) * (0.24 / w);
}

uniform sampler2D uGas;
vec4 diskAt(vec3 c, float r, vec3 dn, float soft, float dist, float squeeze, float twice, vec3 Dx, vec3 Dy){
  float phi = atan(c.z, c.x);
  float lr = log(max(r, 1.0));
  vec2 rh = c.xz / max(length(c.xz), 1e-3), dh = dn.xz / max(length(dn.xz), 1e-3);
  float radial = sq(dot(rh, dh));
  float slant = 1.0 / max(abs(dn.y), 0.08);
  float fp = uPix * dist;
  float drr = min(length(vec2(dot(c.xz, Dx.xz), dot(c.xz, Dy.xz))) / max(r, 1.0), 1.6);
  float fr = max(fp * mix(1.0, slant, radial) * squeeze, drr);
  float dp = max((1.8 + 1.2 * twice) * fp * mix(1.0, slant, radial), 1.1 * drr) / max(r, 1.0);
  float lrw = lr;
  if (soft > 0.02) lrw += soft * 0.1 * (vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 1.4, 1.7, lr * 1.8) + 51.3) - 0.5);
  if (soft > 0.02) lrw += soft * 0.085 * (1.0 - smoothstep(0.3, 0.7, dp * 14.0)) * (vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 1.0, 3.4, lr * 2.0) + 17.3) - 0.5)
    + soft * 0.035 * (1.0 - smoothstep(0.3, 0.7, dp * 21.0)) * (vnoise(coil(phi - uLoop * TAU * 1.0 + lr * 0.6, 9.0, lr * 2.0) + 5.9) - 0.5);
  float inv = 1.0 / max(dot(c.xz, c.xz), 1.0);
  float wr_ = (1.15 + 0.85 * soft + 1.4 * twice + 2.6 * soft * smoothstep(0.0, 0.2, dn.y) + 1.6 * smoothstep(0.035, 0.1, dp)) * inv / ${(GAS_U1 - GAS_U0).toFixed(5)};
  float wt_ = (1.0 + 0.3 * soft) * inv / TAU;
  float smear = 0.016 * smoothstep(5.8, 9.2, r) * (1.0 - soft);
  vec4 g = textureGrad(uGas, vec2(phi / TAU, (lrw - ${GAS_U0.toFixed(5)}) / ${(GAS_U1 - GAS_U0).toFixed(5)}),
    vec2((c.x * Dx.z - c.z * Dx.x) * wt_ + smear, dot(c.xz, Dx.xz) * wr_), vec2((c.x * Dy.z - c.z * Dy.x) * wt_, dot(c.xz, Dy.xz) * wr_));
  float edge = smoothstep(${(R_IN + 0.01).toFixed(2)} - 0.6 * fr, ${(R_IN + 0.15).toFixed(2)} + 0.6 * fr, r + (g.y - 0.5) * 0.13)
    * (1.0 - smoothstep(${(R_OUT - 6.5).toFixed(2)}, ${R_OUT.toFixed(2)}, r + (min(g.x, 1.2) - 0.5) * 0.5 + (min(g.w, 1.3) - 0.6) * 0.7 + (g.y - 0.5) * 1.3));

  edge = max(edge, 0.085 * smoothstep(${(R_IN - 0.5).toFixed(2)}, ${(R_IN + 0.05).toFixed(2)}, r) * (1.0 - smoothstep(5.5, 9.0, r))
    * (1.0 - smoothstep(1.1, 1.75, squeeze)));

  float fw = dp * r * 0.8;
  float st = streamsAt(r, phi + (g.y - 0.5) * 0.3, fw);
  st *= 0.3 + 1.4 * g.x;
  float kn = knotAt(r, phi + (g.y - 0.5) * 0.5, 3.7, uKnot.x, fw) + 0.6 * knotAt(r, phi + (g.y - 0.5) * 0.5, 5.9, uKnot.y, fw);
  kn *= 0.45 * smoothstep(0.35, 2.2, g.x) * (0.4 + g.x) * (1.0 - 0.85 * soft);
  float dh2 = mod(phi - uHitAt.y + 0.35, TAU) - 0.35;
  float lag = max(dh2, 0.0) / 1.05;
  float since = uHitAge - lag;
  float hw = 0.38 + 0.12 * max(dh2, 0.0);
  float rHit = uHitAt.x - 0.2 * max(dh2, 0.0) + (g.y - 0.5) * 0.7;
  float hit = smoothstep(-0.02, 0.07, since) * exp(-max(since - 0.7, 0.0) / 0.7) * (1.0 - smoothstep(2.2, 2.8, since)) * exp(-lag / 2.6) * (1.0 - smoothstep(2.6, 3.6, lag))
    * exp(-sq((r - rHit) / hw) - (dh2 < 0.0 ? sq(dh2 / 0.13) : 0.0)) * (0.35 + 1.3 * g.x);
  float hitHeat = exp(-lag / 0.4) * (0.35 + 0.65 * exp(-max(uHitAge - 0.6, 0.0) / 0.8));
  float da = mod(phi - uArrive.y + 0.35, TAU) - 0.35;
  float arr = uArrive.z <= 0.001 ? 0.0 : uArrive.z * exp(-sq((r - uArrive.x + 0.2 * max(da, 0.0) + (g.y - 0.5) * 0.9) / (0.45 + 0.3 * max(da, 0.0))))
    * (da < 0.0 ? exp(-sq(da / 0.25)) : exp(-da / 0.7)) * (0.25 + 1.1 * g.x);

  float beta = min(sqrt(0.5 / max(r - 1.0, 0.6)), 0.62);
  vec3 vdir = normalize(vec3(-c.z, 0.0, c.x));
  float mu = dot(vdir, -dn);
  float dop = sqrt(1.0 - beta * beta) / (1.0 - beta * mu);
  float grav = sqrt(max(1.0 - 1.0 / r, 0.05));
  float x = ${R_IN.toFixed(2)} / max(r, ${R_IN.toFixed(2)});
  float dust = g.z * smoothstep(3.6, 6.2, r) * (1.0 - min(st + kn + hit + arr, 1.0)) * max(1.0 - 1.6 * soft, 0.0);
  float beam = clamp(pow(dop, 3.0) * grav, 0.24, 1.85);
  float fed = 1.0 + 0.5 * uFeed * exp(-sq((r - 4.3) / 1.3));
  float base = (0.07 + 1.4 * pow(x, 2.1)) * beam * fed;
  base /= 1.0 + 0.6 * base * (1.0 - 0.4 * smoothstep(2.75, 3.7, r));
  float inten = base * g.x * 2.7;
  inten += (1.15 * st + 0.8 * kn) * (0.3 + 1.0 * x) + (2.0 + 4.0 * hitHeat) * hit + 0.9 * arr;
  inten *= 1.0 - 0.75 * dust;
  float wr = max(0.055, fr * 0.7);
  float rim = exp(-sq((r - ${(R_IN + 0.17).toFixed(2)} - (g.y - 0.5) * 0.18) / wr)) * (0.055 / wr) * (0.25 + 1.6 * g.x);
  inten += 0.55 * rim * beam * (1.0 - soft);
  if (soft > 0.05){
    float cl = (vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 2.4, 6.0, lr * 2.6) + 31.7) - 0.5) * (1.0 - smoothstep(0.25, 0.6, dp * 17.0))
      + 0.6 * (vnoise(coil(phi - uLoop * TAU * 1.0 + lr * 1.4, 13.0, lr * 3.4) + 2.9) - 0.5) * (1.0 - smoothstep(0.25, 0.6, dp * 22.0));
    inten *= max(1.0 + soft * 1.7 * cl, 0.15);
  }
  inten /= 1.0 + 0.34 * inten;
  inten += (0.7 + 2.3 * hitHeat) * hit;
  float wake_ = smoothstep(0.0, 0.3, since) * exp(-max(since - 1.6, 0.0) / 0.9) * step(0.0, dh2) * smoothstep(0.0, 0.25, dh2) * exp(-lag / 2.2)
    * exp(-sq((r - rHit + 0.85 - 0.08 * dh2) / 0.34));
  inten *= 1.0 - 0.6 * wake_;
  float gap_ = 0.0;
  if (soft < 0.95){
    float see_ = (1.0 - soft) * (1.0 - smoothstep(0.25, 0.6, dp * 3.0));
    float k1 = vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 3.2, 3.4, lr * 2.6) + 88.0);
    float k2 = vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 4.4, 7.5, lr * 3.2) + 47.0);
    float kc = smoothstep(0.3, 0.7, k1 * 0.6 + k2 * 0.4);
    inten *= mix(1.0, 0.36 + 0.86 * kc, see_);
    gap_ = see_ * (1.0 - kc);
  }
  inten *= mix(0.8, 1.0, smoothstep(2.9, 5.2, r));
  float kelvin = (1050.0 + 5300.0 * pow(x, 1.6) + 1700.0 * min(st, 1.2) + 800.0 * kn + 1900.0 * min(arr, 1.0))
    * mix(1.0, dop * grav * 1.12, 0.72);
  float blaze = smoothstep(0.55, 2.2, inten);
  float rush_ = clamp(sqrt(dop / sqrt(1.0 - beta * beta)), 1.0, 1.45);
  float boost = mix(1.0, rush_, blaze * smoothstep(${(R_IN + 0.15).toFixed(2)}, ${(R_IN + 0.6).toFixed(2)}, r));
  kelvin = (clamp(kelvin, 900.0, 4700.0 * boost) + 2300.0 * (g.y - 0.5)) * mix(0.72, 1.0, smoothstep(0.06, 0.9, g.x)) * (1.0 - 0.22 * dust);
  kelvin = max(kelvin, 900.0);
  kelvin = mix(kelvin, mix(2300.0, 8500.0, hitHeat) * mix(1.0, dop * grav * 1.12, 0.35), min(hit * 1.6, 1.0));
  kelvin = mix(kelvin, min(kelvin, 3200.0), soft * (1.0 - min(hit, 1.0)));
  kelvin = max(kelvin, mix(1900.0, 2350.0, smoothstep(0.0, 0.2, dn.y)) * soft);
  vec3 col = blackbodyColor(kelvin);
  col = max(mix(vec3(luma(col)), col, mix(1.34, 1.1, smoothstep(5.0, 7.2, r))), 0.0);
  col = mix(col, col * vec3(1.05, 0.8, 0.56), gap_ * 0.7);
  col = mix(col, luma(col) * vec3(0.9, 0.99, 1.25), 0.45 * blaze * smoothstep(1.04, 1.34, rush_) * (1.0 - min(hit, 1.0)) * (1.0 - soft)
    * smoothstep(${(R_IN + 0.2).toFixed(2)}, ${(R_IN + 0.75).toFixed(2)}, r));
  float under = smoothstep(0.0, 0.2, dn.y) * soft;
  col = mix(col, col * vec3(0.86, 0.65, 0.47), smoothstep(0.02, 0.25, 1.0 - dop) * (1.0 - min(hit, 1.0)) * (1.0 - 0.7 * under));
  float inEdge = smoothstep(${(R_IN - 0.1).toFixed(2)}, ${(R_IN + 0.4).toFixed(2)}, r) * (1.0 - smoothstep(${(R_OUT - 1.5).toFixed(2)}, ${(R_OUT + 0.4).toFixed(2)}, r));
  float tau = edge * (max(g.w, 0.62 * (1.0 - smoothstep(6.0, 11.0, r))) * mix(1.0, 0.16, smoothstep(3.0, 9.0, r)) + 0.1 * dust) + (st * 0.45 + kn * 0.25 + rim * 0.4 * (1.0 - soft) + hit + 0.35 * arr) * inEdge;
  tau = max(tau, (0.35 + 0.75 * smoothstep(0.1, 0.8, g.x)) * soft * inEdge * (1.0 - smoothstep(5.8, 8.8, r)));
  tau *= 1.0 - 0.94 * smoothstep(5.4, 9.0, r - 2.2 * (min(g.x, 1.4) - 0.6));
  tau *= (1.0 - twice * smoothstep(4.2, 8.6, r + 3.0 * (g.x - 0.5))) * (1.0 - under * smoothstep(3.5, 5.6, r + 2.0 * (g.x - 0.5)));
  if (soft > 0.02){
    float c1 = vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 2.6, 2.6, lr * 1.9) + 3.1);
    float c2 = mix(vnoise(coil(phi - uLoop * TAU * 1.0 + lr * 2.2, 6.5, lr * 2.0) + 9.7), 0.5, smoothstep(0.25, 0.6, dp * 16.0));
    float clump = smoothstep(0.26, 0.76, c1 * 0.6 + c2 * 0.4);
    inten *= mix(1.0, (0.1 + 1.75 * clump) * clamp(dop * dop, 0.45, 1.4) / (1.0 + 0.6 * inten), soft);
    col = mix(col, col * mix(vec3(1.06, 0.7, 0.42), vec3(1.0), clump), soft * 0.75);
    float c3 = mix(vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 1.5, 12.0, lr * 2.0) + 21.4), 0.5, smoothstep(0.25, 0.6, dp * 19.0));
    float c4 = mix(vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 1.0, 11.0, lr * 1.4) + 31.7), 0.5, smoothstep(0.25, 0.6, dp * 13.0));
    inten *= mix(1.0, (0.42 + 1.16 * smoothstep(0.3, 0.7, c3)) * (0.62 + 0.76 * smoothstep(0.25, 0.75, c4)), soft);
    float c5 = mix(vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 0.9, 8.0, lr * 0.7) + 41.3), 0.5, smoothstep(0.25, 0.6, dp * 8.0));
    inten *= mix(1.0, 0.4 + 1.2 * smoothstep(0.28, 0.72, c5), soft);
    if (twice > 0.0) inten *= (0.4 + 1.2 * smoothstep(0.3, 0.7, mix(vnoise(coil(phi - uLoop * TAU * 1.0 + lr * 0.5, 17.0, lr * 0.6) + 57.1), 0.5, smoothstep(0.25, 0.6, dp * 9.0))))
      * (0.12 + 0.95 * smoothstep(0.3, 0.72, vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 0.4, 3.2, lr * 0.5) + 77.7))) * (1.0 - 0.45 * smoothstep(3.2, 6.5, r));
    float c6 = mix(vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 2.6, 7.0, lr * 5.0) + 13.9), 0.5, smoothstep(0.25, 0.6, dp * 23.0));
    inten *= mix(1.0, 0.5 + 1.05 * smoothstep(0.28, 0.72, c6), soft);
    float torn_ = 0.12 + 1.5 * smoothstep(0.3, 0.72, mix(vnoise(coil(phi - uLoop * TAU * 2.0 + lr * 1.1, 6.5, lr * 1.3) + 63.5), 0.5, smoothstep(0.25, 0.6, dp * 8.5))) * (0.45 + 0.9 * g.y);
    inten = max(inten, base * mix(1.2, torn_, max(twice, under)) * soft);
    inten = mix(inten, base * (0.35 + 1.5 * min(g.x, 1.2)) * (1.0 - 0.45 * smoothstep(3.4, 6.5, r)), 0.68 * under);
    inten *= 1.0 - 0.22 * under - 0.55 * under * smoothstep(3.0, 4.8, r);
    inten *= 1.0 - 0.42 * soft * (1.0 - smoothstep(3.0, 4.6, r));
    inten *= 1.0 - 0.75 * soft * smoothstep(7.0, 10.5, r);
  }
  return vec4(col * inten, tau);
}

float bhFxKnotAt(float k, float d){
  float i = mod(k, 9.0);
  vec3 h = fract(sin(vec3(i * 12.9898 + 4.1, i * 78.233 + 1.7, i * 37.719 + 2.9)) * 43758.5453);
  float x = (d - 0.25 - 0.5 * h.x) / (0.17 + 0.14 * h.y * h.y);
  return exp(-x * x * (x > 0.0 ? 2.4 : 0.35)) * (0.2 + 1.2 * h.z * h.z)
    * smoothstep(-1.0, -0.6, d) * (1.0 - smoothstep(1.4, 1.8, d));
}
float bhFxKnot(float s){
  float i = floor(s), f = fract(s);
  return 0.905 * (bhFxKnotAt(i - 1.0, f + 1.0) + bhFxKnotAt(i, f) + bhFxKnotAt(i + 1.0, f - 1.0));
}
vec3 jetAt(vec3 p){
  float h = abs(p.y);
  if (h < 1.3 || h > 11.0) return vec3(0.0);
  float w = (0.09 + 0.11 * h) * (0.5 + 0.5 * smoothstep(1.7, 4.6, h));
  float rho = length(p.xz);
  if (rho > 3.2 * w + 0.09 * h + 0.14) return vec3(0.0);
  float side = sign(p.y);
  vec4 n = noiseT(vec3(p.xz * 0.9, h * 0.2 - uTime * 0.75 + side * 0.3));
  vec2 q = p.xz - (n.gb - 0.5) * (0.07 + h * 0.07);
  vec4 jn = noiseT(vec3(0.31, 0.57 + side * 0.2, h * 0.11 - uTime * 0.75));
  q += (jn.ar - 0.5) * 0.75 * smoothstep(1.6, 5.0, h);
  vec2 turb = noiseT(vec3(q * 2.2 + side * 0.7, h * 0.9 - uTime * 2.0)).rg - 0.5;
  vec2 qs = q + turb * w * 0.3;
  q += turb * w * 0.9;
  float ph = h * 2.3 - uTime * PI * 2.0 + side * 1.7 + (jn.g - 0.5) * 3.0;
  vec2 o = vec2(cos(ph), sin(ph)) * w * 0.62 * smoothstep(1.3, 2.6, h);
  float ph2 = h * 1.37 - uTime * PI * 1.5 + side * 0.6 + 2.2 + (jn.r - 0.5) * 4.0;
  vec2 o2 = vec2(cos(ph2), sin(ph2)) * w * 0.5 * smoothstep(1.3, 2.6, h);
  float wf = 0.64 * w;
  float d1 = dot(q - o, q - o) / (wf * wf), d2 = dot(q - o2, q - o2) / (wf * wf);
  float ks = h * 0.55 - uTime * 2.25 + side * 0.17;
  float kn = bhFxKnot(ks), kn2 = bhFxKnot(ks + 0.5);
  float core = exp(-dot(q, q) / (0.45 * w * w)) * (0.42 + 0.62 * kn);
  float fil = exp(-d1 * 3.4) * (0.55 + 0.35 * kn) + 0.7 * exp(-d2 * 3.4) * (0.45 + 0.3 * kn2);
  float fine = noiseT(vec3(q * (0.45 / w) + side * 0.37, h * 0.55 - uTime * 1.75)).r;
  float fine2 = noiseT(vec3(q * (1.25 / w) + side * 0.71, h * 0.85 - uTime * 3.0)).g;
  float beam_ = (core + fil * 0.75) * (0.12 + 1.25 * smoothstep(0.36, 0.68, fine) + 0.8 * smoothstep(0.45, 0.72, fine2)) * smoothstep(0.2, 0.75, n.r + 0.25);
  float dd = dot(q, q) / sq(w * 2.6);
  float body = beam_ * (0.25 + 1.5 * n.r * n.r) + exp(-dd) * 0.055 * (0.7 + 0.12 * kn) * (0.3 + 1.4 * fine * fine) * (0.5 + n.a);
  float spine = exp(-dot(qs, qs) / (0.09 * w * w + 0.006)) * (0.6 + 1.35 * kn) * (0.8 + 0.4 * fine2);
  body = body * 0.55 + spine * 2.2;
  float head = 2.0 + 20.0 * uJetAge;
  if (uJetAge < 0.6){
    float hr = h + 1.5 * rho * rho / w + (n.r - 0.5) * 1.6 + (n.g - 0.5) * 0.8;
    body *= smoothstep(head + 0.3, head - 0.9, hr) * (1.0 + 1.6 * exp(-sq((hr - head + 0.7) / 0.6)));
  }
  body += (0.7 + 2.2 * exp(-uJetAge * 4.0)) * exp(-sq((h - 1.75) / 0.42) - rho * rho / 0.07) * (0.6 + 0.8 * n.g) * (p.y < 0.0 ? 0.35 : 1.0);
  float fade = smoothstep(1.3, 2.2, h) * exp(-h * 0.12) * (1.0 - smoothstep(6.0, 11.0, h + (n.a - 0.5) * 3.0));
  if (p.y < 0.0) fade *= (1.0 - smoothstep(2.2, 3.8, h)) * 0.28;
  return mix(vec3(0.38, 0.56, 1.15), vec3(0.9, 0.93, 1.08), exp(-h * 0.3)) * body * fade * uJet * 0.54 / (0.12 + w);
}

vec4 hazeAt(vec3 c, float r, float h){
  float phi = atan(c.z, c.x), lr = log(r);
  float q = phi - uLoop * TAU * 2.0 + lr * 3.1 + h * 5.0;
  float n = vnoise(coil(q, 2.1, lr * 9.5 + h * 8.0));
  float m = vnoise(coil(q + (n - 0.5) * 0.3, 3.6, lr * 15.0 + h * 14.0) + 11.7);
  float d = smoothstep(0.42, 0.75, n) * smoothstep(0.3, 0.72, m) * smoothstep(3.3, 4.6, r) * (1.0 - smoothstep(6.4, 9.0, r));
  float x = ${R_IN.toFixed(2)} / r;
  vec3 col = blackbodyColor(1350.0 + 3200.0 * pow(x, 1.5)) * (0.14 + 1.2 * x * x) * (1.0 + 0.55 * clamp(-c.z / r, -1.0, 1.0));
  return vec4(col, d * 0.06);
}

vec3 bhStars(vec3 rd, vec3 jx, vec3 jy, float pix, vec2 tdir, float stretch){
  float a = dot(jx, jx), b = dot(jx, jy), c = dot(jy, jy);
  float det = max(a * c - b * b, 1e-16);
  float gain = clamp(pix * pix / sqrt(det), 0.35, 2.6);
  vec3 sum = vec3(0.0);
  for (int l = 0; l < 4; l++){
    float scale = l == 0 ? 52.0 : l == 1 ? 135.0 : l == 2 ? 290.0 : 440.0;
    float keep = l == 0 ? 0.95 : l == 1 ? 0.92 : l == 2 ? 0.86 : 0.85;
    vec3 p = rd * scale; ivec3 cell = ivec3(floor(p)); vec3 h = hashI3(cell + ivec3(l * 53 + 7, 11, 3));
    if (h.x < keep) continue;
    vec3 f = fract(p) - 0.5 - (h.yzx - 0.5) * 0.55;
    f -= rd * dot(f, rd);
    vec3 off = -f / scale;
    vec2 e = vec2(dot(off, jx), dot(off, jy));
    vec2 q = vec2(c * e.x - b * e.y, a * e.y - b * e.x) / det;
    float st = l < 2 ? stretch : min(stretch, 1.8);
    float qt = dot(q, tdir);
    vec2 qr = q - tdir * qt;
    vec3 h2 = hashI3(cell + ivec3(5, l + 19, 13));
    float mag = pow(h2.x, l == 0 ? 13.0 : l == 1 ? 10.0 : 7.0);
    float d2 = (dot(qr, qr) + qt * qt / (st * st)) / (0.56 * (0.74 + 1.2 * mag));
    float r = max(pix * scale * 0.85, 0.022);
    float I = (l == 0 ? 4.4 : l == 1 ? 1.45 : l == 2 ? 0.46 : 0.22) * (0.03 + mag);
    vec3 tint = h2.y < 0.16 ? vec3(0.6, 0.72, 1.0) : h2.y < 0.55 ? vec3(0.94, 0.95, 1.0) : h2.y < 0.84 ? vec3(1.0, 0.88, 0.72) : vec3(1.0, 0.64, 0.42);
    sum += tint * I * gain * exp(-d2) * min(1.0, sq(0.09 / r));
    if (l == 0 && mag > 0.55) sum += tint * I * 0.016 * exp(-d2 / 14.0);
  }
  return sum;
}
float bhLanes(vec3 d){
  vec3 U = vec3(0.8635, 0.502, 0.0502), V = vec3(0.503, -0.864, 0.0), W = vec3(0.043, 0.025, -0.999);
  vec3 q = vec3(dot(d, U) * 1.1, dot(d, V) * 9.0, dot(d, W) * 9.0);
  q += (noiseT(q * 0.21 + 0.71).gba - 0.5) * 1.5;
  float f = noiseT(q * 0.3 + 0.37).b, f2 = noiseT(q * 0.71 + 0.13).b, g = noiseT(q * 0.13 + vec3(0.13, 0.57, 0.91)).b;
  return smoothstep(0.5, 0.74, f * 0.75 + f2 * 0.25) * smoothstep(0.42, 0.62, g) * 0.7;
}
vec4 bhPlanet(vec3 rd){
  if (uWPlanet.w <= 0.0) return vec4(0.0);
  vec3 C = uWPlanet.xyz;
  if (dot(rd, C) < cos(uWPlanet.w * 1.7)) return vec4(0.0);
  vec4 clip = uViewProj * vec4(uCamPos + C * 100.0, 1.0);
  if (clip.w <= 0.0) return vec4(0.0);
  vec2 pc = (clip.xy / clip.w * 0.5 + 0.5) * uViewport;
  vec3 fwd = rayDir(uViewport * 0.5);
  float R = tan(uWPlanet.w) / uPix / pow(max(dot(C, fwd), 0.3), 1.2);
  vec2 q = (gl_FragCoord.xy - pc) / R;
  float r = length(q);
  vec3 e1 = normalize(cross(C, vec3(0.0, 1.0, 0.0))), e2 = cross(e1, C);
  vec3 H = normalize(uBH - uCamPos);
  vec3 side = normalize(H - C * dot(H, C));
  vec3 L = normalize(side + C * 0.34);
  vec2 n2 = q / max(r, 1e-3);
  float rimLit = smoothstep(-0.25, 0.8, dot(normalize(n2.x * e1 + n2.y * e2), side));
  vec3 air = (vec3(0.042, 0.04, 0.056) * rimLit * rimLit + vec3(0.0025, 0.004, 0.01)) * exp(-max(r - 1.0, 0.0) / 0.012);
  if (r > 1.0 + 0.5 / R) return vec4(air, 0.0);
  float z = sqrt(max(1.0 - min(r * r, 1.0), 0.0));
  vec3 N = normalize(q.x * e1 + q.y * e2 - C * z);
  vec3 A = normalize(uWPlanetRing.xyz), X = normalize(cross(A, vec3(0.0, 0.0, 1.0))), Z = cross(X, A);
  vec3 sp = vec3(dot(N, X), dot(N, A), dot(N, Z));
  vec3 wp = sp * vec3(3.6, 8.0, 3.6);
  vec3 w1 = vec3(gfbm(wp + 1.0, 5), gfbm(wp + 5.0, 5), gfbm(wp + 9.0, 5));
  vec3 wp2 = sp * vec3(10.0, 22.0, 10.0) + w1 * 2.2;
  vec3 w2 = vec3(gfbm(wp2 + 2.0, 4), gfbm(wp2 + 6.0, 4), gfbm(wp2 + 3.0, 4));
  float lat = sp.y + 0.05 * w1.y + 0.02 * w2.x + 0.012 * gfbm(sp * vec3(30.0, 60.0, 30.0) + w2 * 2.0, 3);
  float b1 = vnoise2(vec2(lat * 6.5 + 3.0, 2.0)), b2 = vnoise2(vec2(lat * 15.0 + 5.0, 7.0)), b3 = vnoise2(vec2(lat * 38.0, 3.0));
  vec3 cream = vec3(0.34, 0.3, 0.25), slate = vec3(0.12, 0.16, 0.21), deep = vec3(0.06, 0.058, 0.1), ochre = vec3(0.24, 0.14, 0.09);
  vec3 alb = mix(slate, cream, smoothstep(0.38, 0.7, b1 * 0.7 + b2 * 0.3 + 0.18 * w2.y));
  alb = mix(alb, ochre, smoothstep(0.5, 0.8, vnoise2(vec2(lat * 11.0 + 11.0, 4.0)) + 0.2 * w2.z) * 0.7);
  alb = mix(alb, deep, smoothstep(0.5, 0.95, abs(sp.y) + 0.14 * w1.x) * 0.85);
  alb *= 0.86 + 0.28 * b3;
  float streak = gfbm(sp * vec3(8.0, 38.0, 8.0) + w1 * 2.4 + w2 * 1.6, 5);
  float billow = gfbm(sp * vec3(20.0, 34.0, 20.0) + w2 * 3.2, 4);
  alb *= max(1.0 + 0.55 * streak + 0.35 * billow, 0.35);
  float NoL = dot(N, L), NoV = z;
  vec3 sunC = mix(vec3(1.5, 0.66, 0.34), vec3(1.55, 1.08, 0.72), smoothstep(0.0, 0.42, NoL));
  float relief = 1.0 - smoothstep(0.05, 0.55, NoL);
  float diff = smoothstep(-0.09, 0.25, NoL + relief * 0.055 * streak) * max((NoL * 0.82 + 0.18) * (1.0 + relief * 0.18 * billow), 0.0);
  vec3 col = alb * sunC * diff * (0.34 + 0.52 * pow(max(NoV, 0.0), 0.4));
  col += alb * vec3(0.012, 0.015, 0.026) * (0.55 + 0.45 * NoV) + vec3(0.0012, 0.0014, 0.0026);
  float rim = pow(1.0 - NoV, 3.0);
  col = mix(col, vec3(0.2, 0.19, 0.24) * smoothstep(-0.1, 0.5, NoL), rim * 0.34);
  col += vec3(0.12, 0.055, 0.016) * pow(1.0 - NoV, 1.6) * smoothstep(0.02, 0.5, NoL);
  float cover = saturate((1.0 - r) * R + 0.5);
  return vec4(col * cover + air * (1.0 - cover), cover);
}
vec3 holeColor(vec3 ro, vec3 rd){
  mat3 M = mat3(uE1, uN, uE2);
  vec3 p = (ro - uBH) / uRs * M, v = rd * M, eye = p;
  vec3 dRx = dFdx(rd) * M, dRy = dFdy(rd) * M;
  vec3 ax0 = normalize(uBH - ro), rt0 = normalize(cross(ax0, vec3(0.0, 1.0, 0.0)));
  float round_ = atan(dot(rd, cross(rt0, ax0)), dot(rd, rt0));
  vec3 off0 = rd - ax0 * dot(rd, ax0);
  float below = 1.0 - smoothstep(-0.5, 0.1, dot(off0, cross(rt0, ax0)) / max(length(off0), 1e-5));
  float along = -dot(p, v);
  vec3 cr = cross(p, v);
  float b = length(cr);
  float bw = fwidth(b);
  const float R = ${(R_OUT + 2.1).toFixed(2)};
  vec4 ridge = fxRidges(rd);
  vec3 acc = vec3(0.0);
  float tr = 1.0;
  bool caught = false;
  float gapSky = 1.0;
  if (b < ${(R_OUT + 1.3).toFixed(2)} && along > -R && ridge.a < 0.999){
    float t0 = max(along - sqrt(R * R - b * b), 0.0);
    p += v * t0;
    float h2 = b * b;
    vec3 dir = v;
    vec3 wx = dRx, wy = dRy, qx = dRx * t0, qy = dRy * t0;
    float h2x = 2.0 * dot(cr, cross(eye, dRx)), h2y = 2.0 * dot(cr, cross(eye, dRy));
    float jit = uFxStrata.z > 1.5 ? 0.5 + 0.5 * (fract(ign(gl_FragCoord.xy + 5.588238 * uFxStrata.x) + (uFxStrata.y + 0.5) / uFxStrata.z) - 0.5)
      : 0.5 + 0.5 * (ign(gl_FragCoord.xy + 5.588238 * mod(uNoiseFrame, 64.0)) - 0.5);
    float r = length(p);
    float s0 = clamp(0.09 * r, 0.05, 1.6) * 0.5 * 0.4;
    p += dir * s0; qx += wx * s0; qy += wy * s0;
    int crossed = 0;
    for (int i = 0; i < ${steps}; i++){
      r = length(p);
      if (r < 1.02){ caught = true; break; }
      if ((r > R && dot(p, dir) > 0.0) || tr < 0.01) break;
      float ds = clamp(0.11 * (r - 0.7) + 0.035 * max(r - 5.0, 0.0), 0.045, 2.1);
      float rc = length(p.xz);
      if (uJet > 0.001 && abs(p.y) < 11.0 && rc < 1.2 + 0.36 * abs(p.y)) ds = min(ds, 0.045 + rc * 0.2);
      vec3 acc0 = -1.5 * h2 * p / (r * r * r * r * r);
      vec3 mid = p + dir * ds * 0.5 + acc0 * ds * ds * 0.125;
      float rm = max(length(mid), 0.9);
      vec3 vm = dir + acc0 * ds * 0.5;
      vec3 p0 = p, d0 = dir;
      p += vm * ds;
      float k5 = -1.5 * ds / (rm * rm * rm * rm * rm);
      dir += h2 * mid * k5;
      vec3 qx0 = qx, qy0 = qy;
      {
        vec3 mx = qx + wx * ds * 0.5, my = qy + wy * ds * 0.5;
        float i2 = 5.0 / (rm * rm);
        vec3 tx = (h2x * mid + h2 * (mx - mid * (dot(mid, mx) * i2))) * k5, ty = (h2y * mid + h2 * (my - mid * (dot(mid, my) * i2))) * k5;
        qx += (wx + 0.5 * tx) * ds; qy += (wy + 0.5 * ty) * ds;
        wx += tx; wy += ty;
      }
      if (p0.y * p.y < 0.0){
        float u = p0.y / (p0.y - p.y), u2 = u * u, u3 = u2 * u;
        float yu = (2.0 * u3 - 3.0 * u2 + 1.0) * p0.y + (u3 - 2.0 * u2 + u) * d0.y * ds + (3.0 * u2 - 2.0 * u3) * p.y + (u3 - u2) * dir.y * ds;
        float dy = (6.0 * u2 - 6.0 * u) * (p0.y - p.y) + (3.0 * u2 - 4.0 * u + 1.0) * d0.y * ds + (3.0 * u2 - 2.0 * u) * dir.y * ds;
        u = clamp(u - yu / (abs(dy) > 1e-5 ? dy : 1e-5), 0.0, 1.0); u2 = u * u; u3 = u2 * u;
        vec3 c = (2.0 * u3 - 3.0 * u2 + 1.0) * p0 + (u3 - 2.0 * u2 + u) * d0 * ds + (3.0 * u2 - 2.0 * u3) * p + (u3 - u2) * dir * ds;
        float mc = length(c.xz);
        if (crossed == 0) gapSky = 1.0 - smoothstep(-0.2, 0.4, dot(c, v) / max(mc, 0.9)) * (1.0 - smoothstep(2.6, 3.2, mc)) * (1.0 - smoothstep(3.45, 3.9, b));
        if (mc > ${(R_IN - 0.4).toFixed(2)} && mc < ${(R_OUT + 0.6).toFixed(2)}){
          vec3 dn = normalize(vm);
          float straight = dot(dn, v);
          float soft = 1.0 - smoothstep(0.05, 0.96, straight);
          float squeeze = 1.0 + soft * (3.0 + 6.0 * (1.0 - smoothstep(2.7, 6.8, b))) + (crossed > 0 ? 3.0 : 0.0);
          float twisted = 1.0 - smoothstep(-0.8, -0.35, straight);
          float ringLight = (1.0 - smoothstep(-0.25, 0.55, straight)) * (1.0 - smoothstep(2.58, 2.72, b));
          float hug = mix(1.0, smoothstep(2.56, 2.68, b), smoothstep(-0.3, 0.4, dot(c, dn) / max(mc, 0.9)));
          float behind = smoothstep(-0.55, 0.55, dot(c, v)) * (1.0 - smoothstep(2.595 - 2.2 * bw, 2.62 + 2.2 * bw, b));
          float keep = (crossed < 2 ? 1.0 - 0.6 * twisted : 0.0) * (1.0 - 0.9 * ringLight) * hug * (1.0 - behind);
          if (crossed > 0) keep *= mix(0.85 * smoothstep(2.7, 2.93, b), 0.62 * smoothstep(2.6, 2.74, b) * exp(-max(b - 2.9, 0.0) / 0.23), below)
            * smoothstep(-0.45, 0.0, straight);
          if (straight < 0.3) keep *= mix(smoothstep(2.65, 2.8, b), 1.0, smoothstep(0.0, 0.3, straight));
          if (b < 2.66) keep *= mix(1.0 - smoothstep(-0.35, -0.1, dot(c, v) / max(mc, 0.9)), 1.0, smoothstep(2.56, 2.66, b));
          keep *= mix(1.0, smoothstep(2.62 - 0.03 * below, 3.08 - 0.3 * below, b), soft);
          if (keep > 0.004){
            float wrapped = (1.0 - smoothstep(0.62, 0.97, straight)) * smoothstep(-0.15, 0.45, dot(c, v) / max(mc, 0.9));
            float ny = dn.y < 0.0 ? min(dn.y, -0.08) : max(dn.y, 0.08);
            vec3 Px = mix(qx0, qx, u), Py = mix(qy0, qy, u);
            vec3 Dx = Px - dn * (Px.y / ny), Dy = Py - dn * (Py.y / ny);
            Dx *= min(1.0, 3.0 / max(length(Dx), 1e-5)); Dy *= min(1.0, 3.0 / max(length(Dy), 1e-5));
            vec4 d = diskAt(c, mc, dn, max(soft, 0.8 * wrapped), length(c - eye), squeeze, crossed > 0 ? 1.0 : 0.0, Dx, Dy);
            if (crossed > 0) d.rgb *= mix(vec3(1.0), vec3(1.0, 0.85, 0.7), below);
            float a = 1.0 - exp(-d.a / max(abs(dn.y), 0.12));
            if (soft > 0.02) d.rgb *= mix(1.0, 0.45 + 1.15 * smoothstep(0.3, 0.72, vnoise(coil(round_ - uLoop * TAU * 2.0 + b * 0.7, 6.0, b * 1.6) + 87.3)), soft);
            acc += tr * d.rgb * a * keep;
            tr *= 1.0 - a * (1.0 - behind) * min(1.0, keep * 1.6);
          }
        }
        crossed++;
      }
      if (abs(p0.y) < 2.0) for (int w = 0; w < 2; w++){
        float hy = w == 0 ? 0.23 : -0.19;
        if ((p0.y - hy) * (p.y - hy) < 0.0){
          vec3 c = mix(p0, p, (p0.y - hy) / (p0.y - p.y));
          float mc = length(c.xz);
          bool before = dot(c, v) < 0.0 && dot(vm, v) > 0.3 * length(vm);
          if (mc > 3.3 && mc < ${(R_OUT + 0.4).toFixed(2)} && (b > 2.7 || before)){
            vec4 hz = hazeAt(c, mc, hy);
            float a = (1.0 - exp(-hz.a / max(abs(vm.y) / max(length(vm), 1e-3), 0.14)))
              * (before ? mix(smoothstep(0.55, 0.85, -dot(c, v) / max(mc, 0.9)), 1.0, smoothstep(2.45, 2.85, b)) : smoothstep(2.7, 3.35, b));
            a *= smoothstep(0.8, 0.97, dot(normalize(vm), v));
            acc += tr * hz.rgb * a;
            tr *= 1.0 - 0.6 * a;
          }
        }
      }
      if (uJet > 0.001 && length(mid.xz) < 4.8) acc += tr * jetAt(mid + dir * ds * (jit - 0.5) * 0.35) * ds
        * smoothstep(4.1, 4.9, b) * smoothstep(0.9, 0.985, dot(normalize(dir), v));
    }
    if (length(p) < 3.0) caught = true;
  }
  if (b < 2.6 && along > 0.0) caught = true;

  vec3 axis = normalize(uBH - ro);
  float ct = clamp(dot(rd, axis), -1.0, 1.0);
  float theta = acos(ct);
  vec3 er = rd - axis * ct;
  float le = length(er);
  er = le > 1e-5 ? er / le : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(axis, vec3(0.0, 1.0, 0.0))), up2 = cross(right, axis);
  float thE = uEinstein * (1.0 + 0.1 * (vnoise(TILT * (er * 1.25) + vec3(2.1, 4.4, 6.6)) - 0.5));
  float free_ = uWPlanet.w > 0.0 ? smoothstep(1.02, 1.75, acos(clamp(dot(rd, uWPlanet.xyz), -1.0, 1.0)) / uWPlanet.w) : 1.0;
  float bend = thE * thE * theta / (theta * theta + 0.0016) * (1.0 - smoothstep(0.19, 0.68, theta)) * free_;
  float beta = theta - bend;
  vec3 src = axis * cos(beta) + er * sin(beta);
  src = normalize(mix(rd, src, step(1e-5, bend)));
  vec2 sp = vec2(dot(er, right), dot(er, up2)) * beta;
  float mirrored = smoothstep(0.0, 0.07, -beta);
  float betaN = theta - 0.38 * bend;
  vec3 srcN = normalize(mix(rd, axis * cos(betaN) + er * sin(betaN), step(1e-5, bend)));
  float mirroredN = smoothstep(0.0, 0.07, -betaN);
  vec2 nuv = bhNebUV(srcN);
  vec2 nux = dFdx(nuv) * (1.0 + 2.0 * mirroredN), nuy = dFdy(nuv) * (1.0 + 2.0 * mirroredN);
  vec3 jx = dFdx(src), jy = dFdy(src);
  float spix = clamp(0.5 * (length(dFdx(sp)) + length(dFdy(sp))), 1e-4, 4.0 * uPix);
  bool open_ = !caught && tr > 0.004;
  vec3 sky = vec3(0.0), stars = vec3(0.0);
  if (open_){
    vec4 neb = bhNebula(nuv, nux, nuy);
    float through = mix(0.12, 1.0, neb.a * neb.a);
    vec4 hc = uViewProj * vec4(uCamPos + axis * 100.0, 1.0);
    vec2 rv = gl_FragCoord.xy - (hc.xy / max(hc.w, 1e-3) * 0.5 + 0.5) * uViewport;
    vec2 tdir = vec2(-rv.y, rv.x) / max(length(rv), 1.0);
    float stretch = mix(1.0, clamp(theta / max(abs(beta), 0.02), 1.0, 1.35), smoothstep(0.006, 0.05, bend));
    stars = (bhStars(src, jx, jy, uPix, tdir, stretch) + bhFar(sp, spix) + bhGalaxy(sp)) * through;
    sky = fxSkyBase(srcN) + neb.rgb * (1.0 - 0.3 * mirroredN);
  }
  float hx = dot(rd, right), hy = dot(rd, up2);
  float deepen = mix(0.74, 1.0, smoothstep(0.07, 0.26, theta));
  sky *= deepen;
  stars *= deepen;
  vec4 pl = bhPlanet(rd);
  sky = sky * (1.0 - pl.a) + pl.rgb;
  stars *= 1.0 - pl.a;
  float deep = smoothstep(2.62, 3.7, b);
  if (deep < 1.0 && open_){ sky *= deep; stars *= mix(0.35, 1.0, deep); }
  float shadowCut = smoothstep(2.6 - 2.4 * bw, 2.6 + 3.6 * bw, b) * mix(0.015, 1.0, deep * deep) * mix(0.25, 1.0, gapSky);
  sky *= shadowCut;
  stars *= shadowCut;
  if (caught){ sky = vec3(0.0); stars = vec3(0.0); }
  vec3 col = acc + tr * (sky + stars / (1.0 + 22.0 * luma(acc)));
  float lipIn = smoothstep(2.6 - bw, 2.6 + bw, b) * step(0.0, along) * step(b, 3.5);
  if (lipIn > 0.0){
    float side = dot(er, right), top = dot(er, up2);
    float ang = atan(top, side);
    float appr = 1.0 - smoothstep(-0.75, 0.75, side);
    float lr = log(2.75) + max(b - 2.62, 0.0) * 1.35;
    vec4 g = textureGrad(uGas, vec2(ang / TAU + 0.31, (lr - ${GAS_U0.toFixed(5)}) / ${(GAS_U1 - GAS_U0).toFixed(5)}),
      vec2(3.0 * bw / (b * TAU), 0.0), vec2(0.0, 3.5 * bw / ${(GAS_U1 - GAS_U0).toFixed(5)}));
    float second = exp(-max(b - 2.8, 0.0) / 0.1) * smoothstep(2.68, 2.86, b) * (0.05 + 0.95 * smoothstep(0.7, 2.2, g.x));
    vec3 lipCol = mix(vec3(1.0, 0.34, 0.07), vec3(1.0, 0.77, 0.45), appr);
    float light = second * (0.0015 + 0.03 * appr * appr);
    col += tr * lipIn * lipCol * light * mix(0.65, 1.0, smoothstep(-0.5, 0.45, top)) * (1.0 + 0.3 * uFeed);
  }
  col += vec3(0.0035, 0.0022, 0.001) * (1.0 + 0.6 * uFeed) * exp(-sq(hx / 0.22) - sq(hy / 0.13)) * step(0.0, ct);
  col += vec3(0.05, 0.026, 0.011) * (1.0 + 0.8 * uFeed + 1.5 * uHit) * exp(-sq(hx / 0.36) - abs(hy - hx * 0.07) / 0.06)
    * smoothstep(0.092, 0.17, length(vec2(hx, hy))) * step(0.0, ct);
  if (uFlash.w > 0.004){
    float fa = acos(clamp(dot(rd, uFlash.xyz), -1.0, 1.0));
    col += vec3(1.0, 0.52, 0.2) * uFlash.w * (0.55 * exp(-sq(fa / 0.04)) + 0.11 * exp(-fa / 0.085));
  }
  if (ridge.a > 0.001){
    float sgn = clamp(dot(rd, right) / 0.15, -1.0, 1.0);
    float facing = exp(-sq(hx / 0.42)) * step(0.0, ct);
    vec2 q = vec2(atan(rd.x, -rd.z), rd.y * 1.7) * 9.0;
    q += (noiseT(vec3(q * 0.17, 0.31)).gb - 0.5) * 0.3 + (noiseT(vec3(q * 0.53, 0.62)).gb - 0.5) * 0.09;
    float slant_ = (noiseT(vec3(q.x * 0.11, 0.2, 0.74)).b - 0.5) * 1.3;
    vec2 w = vec2(q.x + q.y * slant_, q.y * 1.25);
    vec2 wa = w * vec2(0.55, 0.19), wf = w * vec2(1.7, 0.6);
    float r0 = abs(noiseT(vec3(wa, 0.57)).b - 0.5);
    float r1 = abs(noiseT(vec3(wa + vec2(0.016 * sgn, 0.0), 0.57)).b - 0.5), r2 = abs(noiseT(vec3(wa + vec2(0.0, 0.016), 0.57)).b - 0.5);
    float g0 = noiseT(vec3(wf, 0.13)).b;
    float g1 = noiseT(vec3(wf + vec2(0.03 * sgn, 0.0), 0.13)).b, g2 = noiseT(vec3(wf + vec2(0.0, 0.03), 0.13)).b;
    float lit = saturate(0.43 + (r1 - r0) * 6.0 + (r2 - r0) * 2.6 + (g1 - g0) * 2.2 + (g2 - g0) * 0.9);
    float bed = smoothstep(0.5, 0.62, noiseT(vec3(q.x * 0.08, rd.y * 38.0 + q.x * 0.03, 0.81)).b);
    float grit = noiseT(vec3(q * 1.9, 0.41)).b;
    vec3 rc = mix(ridge.rgb, vec3(0.019, 0.015, 0.024) * ridge.a, 0.12);
    rc *= (0.9 + 0.22 * lit) * (0.84 + 0.32 * grit) * (1.0 + 0.07 * bed);
    rc += vec3(0.02, 0.0098, 0.004) * facing * lit * lit * lit;
    rc += vec3(0.11, 0.055, 0.022) * uFlash.w * lit * lit * exp(-sq(hx / 0.6)) * ridge.a;
    float near_ = fxRidges(vec3(dot(rd.xz, vec2(-0.323, -0.946)), rd.y + 0.017, dot(rd.xz, vec2(0.946, -0.323))).xyz).a;
    rc *= mix(vec3(1.0), vec3(0.6, 0.58, 0.66), near_);
    float foot = exp(-max(rd.y - 0.005, 0.0) / 0.022);
    rc = mix(rc, vec3(0.018, 0.0135, 0.02) + vec3(0.03, 0.015, 0.006) * facing, foot * 0.3);
    col = mix(col, rc, ridge.a);
    float crest = saturate(ridge.a - fxRidges(rd + vec3(0.0, 0.0016, 0.0)).a);
    if (crest > 0.0) col += vec3(0.04, 0.02, 0.008) * crest * facing * facing * smoothstep(0.46, 0.72, noiseT(rd * 23.0).b) * (1.0 + 2.5 * uFlash.w);
  }
  return col;
}

vec3 fxEnvironment(vec3 ro, vec3 rd, out float dist){
  dist = -1.0;
  if (rd.y < -0.015) return fxSkyBase(rd);
  vec3 col = holeColor(ro, rd);
  if (rd.y < 0.0) col = mix(col, fxSkyBase(rd), smoothstep(0.0, 0.015, -rd.y));
  return col;
}
`;

  const QUAT = `
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
  const ROCK_VS = `
#include <camera>
${QUAT}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 iPos;
layout(location = 3) in vec4 iRot;
layout(location = 4) in vec4 iAxis;
layout(location = 5) in vec4 iMore;
layout(location = 6) in vec4 iScale;
out vec3 vPos, vLocal, vNor, vMore;
flat out vec4 vRot;
${VHASH}
float knob(vec3 p, int s){ return vn(p * 1.7, s) + 0.35 * vn(p * 3.3, s + 1); }
void main(){
  vec3 at = aPos, nrm = normalize(aNor), seen = iPos.xyz - vec3(${EYE.join(',')});
  float lumpy = 0.15 * smoothstep(40.0, 60.0, length(seen)) * smoothstep(0.08, 0.13, normalize(seen).y);
  if (lumpy > 0.0){
    int s = int(iMore.y * 997.0);
    float k = knob(aPos, s);
    const float e = 0.07;
    vec3 g = (vec3(knob(aPos + vec3(e, 0.0, 0.0), s), knob(aPos + vec3(0.0, e, 0.0), s), knob(aPos + vec3(0.0, 0.0, e), s)) - k) / e;
    at = aPos * (1.0 + lumpy * k);
    nrm = normalize(nrm - lumpy * (g - nrm * dot(g, nrm)));
  }
  vec3 local = at * iScale.xyz;
  vec3 q = qrot(iRot, local) * iPos.w;
  vec3 a = iAxis.xyz; float k = iAxis.w;
  q += a * dot(q, a) * (k - 1.0) - (q - a * dot(q, a)) * (1.0 - inversesqrt(k));
  vPos = iPos.xyz + q;
  vLocal = local * iPos.w + iMore.y * 17.0;
  vNor = normalize(nrm / iScale.xyz);
  vRot = iRot;
  vMore = vec3(iMore.x, iMore.z, iMore.y);
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`;
  const ROCK_FS = `
#include <worldlight>
#include <color>
${bhMatteGLSL()}
${QUAT}
uniform vec3 uBH, uDisk;
uniform float uRift;
in vec3 vPos, vLocal, vNor, vMore;
flat in vec4 vRot;
out vec4 o;
${VHASH}
vec4 rkFacet(vec3 p, out float gap){
  p += 0.7 * (noiseT(p * 0.31).gba - 0.5);
  ivec3 c = ivec3(floor(p - 0.5));
  float best = 9.0, next = 9.0;
  vec4 res = vec4(0.0);
  for (int i = 0; i < 8; i++){
    ivec3 g = c + ivec3(i & 1, (i >> 1) & 1, i >> 2);
    vec3 h = vec3(vhash(g, 61), vhash(g, 62), vhash(g, 63));
    vec3 d = vec3(g) + 0.2 + 0.6 * h - p;
    float q = dot(d, d);
    if (q < best){ next = best; best = q; res = vec4(h.zxy - 0.5, h.y); }
    else if (q < next) next = q;
  }
  gap = next - best;
  return res;
}
void main(){
  vec3 nl = normalize(vNor);
  vec3 ng = normalize(qrot(vRot, nl));
  vec3 lx = dFdx(vLocal), ly = dFdy(vLocal);
  Surface s = fxTriplanar(MAT_MOONROCK, vLocal, nl, 0.8, lx, ly);
  Surface s2 = fxTriplanar(MAT_BASALT, vLocal * 0.37 + 3.1, nl, 0.8, lx * 0.37, ly * 0.37);
  float m = 0.28 * smoothstep(0.45, 0.62, noiseT(vLocal * 0.41 + 0.2).b + 0.2 * (noiseT(vLocal * 1.3).b - 0.5));
  s2.albedo *= 2.2;
  s = fxBlend(s, s2, m);
  float fw = max(length(lx), length(ly));
  float keep1 = 1.0 - smoothstep(0.12, 0.3, fw), keep2 = 1.0 - smoothstep(0.04, 0.1, fw);
  float ga = 9.0, gb = 9.0;
  vec4 fa = keep1 > 0.0 ? rkFacet(vLocal * 2.1, ga) : vec4(0.0), fb = keep2 > 0.0 ? rkFacet(vLocal * 5.7 + 3.1, gb) : vec4(0.0);
  float g0 = 9.0, keep0 = 1.0 - smoothstep(0.35, 0.8, fw);
  vec4 f0 = keep0 > 0.0 ? rkFacet(vLocal * 0.85 + 7.3, g0) : vec4(0.0);
  vec3 brk = f0.xyz * 0.62 * keep0 + fa.xyz * 0.48 * keep1 + fb.xyz * 0.24 * keep2;
  s.n = normalize(s.n + brk - nl * dot(brk, nl));
  s.albedo *= (1.0 - 0.3 * keep1 * (1.0 - smoothstep(0.0, 0.09, ga))) * (1.0 - 0.18 * keep2 * (1.0 - smoothstep(0.0, 0.1, gb)))
    * (1.0 + 0.3 * fa.w * keep1 - 0.15 * keep1) * (1.0 + keep0 * (0.45 * f0.w - 0.22 - 0.25 * (1.0 - smoothstep(0.0, 0.07, g0))));
  float here_ = 1.0 - smoothstep(56.0, 80.0, length(vPos - uCamPos));
  if (here_ > 0.0){
    fxFracture(s, vLocal, nl, vec4(0.5, 0.21, 0.055, 0.012), 0.2, here_, qrot(vec4(-vRot.xyz, vRot.w), uWSunDir), lx, ly);
    s.albedo *= mix(vec3(1.0), vec3(0.5, 0.485, 0.49), here_);
  }
  vec3 bumped = normalize(qrot(vRot, s.n));
  s.n = dot(bumped, ng) > 0.1 ? bumped : ng;
  float tone = noiseT(vLocal * 0.31 + 0.4).r;
  s.albedo *= vec3(0.96, 0.93, 0.92) * (0.85 + 0.3 * tone);
  float dust = smoothstep(0.55, 1.05, ng.y + 0.5 * (s.height - 0.5) + (tone - 0.5) * 0.4) * vMore.y;
  s.albedo = mix(s.albedo, vec3(0.125, 0.122, 0.128) * (0.8 + 0.4 * s.height), dust);
  s.rough = 0.96;
  vec3 v = normalize(uCamPos - vPos);
  vec3 L = normalize(uBH - vPos);
  float far = smoothstep(14.0, 34.0, length(vPos - uCamPos));
  float sh = mix(fxSunShadow(vPos, ng), 1.0, far);
  vec3 col = bhGroundLight(s, vPos + ng * 0.7 + vec3(0.0, (s.height - 0.5) * 0.9, 0.0), v, sh * (1.0 - far));
  col += bhMatte(s.n, v, L, s.albedo) * uDisk * far * 1.5;
  col += s.albedo * vec3(0.1, 0.062, 0.036) * saturate(0.5 - 0.5 * ng.y) * (1.0 - far);
  float rz = vPos.z, rx = -1.9 - 0.055 * rz + 1.5 * sin(0.17 * rz + 0.6) + 0.7 * sin(0.43 * rz + 2.1) + 0.25 * sin(1.3 * rz);
  vec3 toSeam = vec3(rx, -1.8, rz) - vPos;
  float dSeam = length(toSeam) + 1e-4;
  col += s.albedo * vec3(3.0, 0.8, 0.12) * uRift * 2.6 * max(dot(s.n, toSeam / dSeam), 0.0) / (1.0 + dSeam * dSeam)
    * (1.0 - smoothstep(10.0, 17.0, rz)) * smoothstep(-62.0, -42.0, rz);
  float heat = vMore.x;
  if (heat > 0.001){
    float lead = smoothstep(-0.1, 0.8, dot(ng, L));
    float crust = smoothstep(0.4, 0.6, noiseT(vLocal * 0.23 + 0.4).b + 0.16 * (noiseT(vLocal * 0.9).b - 0.5) + 0.1 * (s.height - 0.5));
    vec3 w = vLocal * 0.55 + (noiseT(vLocal * 0.21).gba - 0.5) * 0.9;
    float a = noiseT(w * 0.37).b;
    float seam = (1.0 - smoothstep(0.0, 0.003 + 0.012 * heat * heat, abs(a - 0.5))) * smoothstep(0.4, 0.62, noiseT(vLocal * 0.09 + 0.7).b);
    float hot = smoothstep(0.3, 1.25, heat);
    float melt = (1.0 - crust) * lead * hot;
    float flow = 0.3 + 1.4 * smoothstep(0.42, 0.7, noiseT(vLocal * vec3(1.6, 0.35, 1.6) + 0.3).b);
    col *= 1.0 - 0.35 * melt;
    col += blackbodyColor(1150.0 + 750.0 * melt + 350.0 * heat * lead) * (melt * melt * flow * 1.2 + seam * heat * (0.2 + 1.1 * lead));
    col += blackbodyColor(2300.0) * (1.0 - abs(crust * 2.0 - 1.0)) * lead * smoothstep(0.6, 1.3, heat) * 0.55 * smoothstep(0.35, 0.8, s.height);
  }
  o = vec4(col, 1.0);
}`;

  const HOLE_DIST = v3.len(v3.sub(BH, EYE));
  const BH_FX_GLSL = `
uniform vec3 uN;
uniform vec4 uHole;
float bhFxHidden(vec3 p){
  vec3 a = p - uCamPos;
  float d = length(a), c = dot(a / d, uHole.xyz);
  if (c < ${Math.cos(2.75 * RS / HOLE_DIST).toFixed(6)}) return 1.0;
  float within = smoothstep(${Math.cos(2.75 * RS / HOLE_DIST).toFixed(6)}, ${Math.cos(2.45 * RS / HOLE_DIST).toFixed(6)}, c);
  if (within > 0.5 && d > uHole.w + 1.0) discard;
  return 1.0 - within * mix(0.85 * smoothstep(uHole.w * 0.45, uHole.w * 0.85, d), 1.0, smoothstep(uHole.w - 12.0, uHole.w + 1.0, d));
}
uniform vec3 uKey[3];
uniform vec3 uDisk;
vec3 bhFxToKey(vec3 p, vec3 v){
  return normalize(normalize(0.55 * normalize(uBH - p) + 0.3 * normalize(uKey[0] - p) + 0.15 * normalize(uKey[1] - p)) - 0.52 * v);
}
vec3 bhFxMatte(vec3 n, vec3 ng, vec3 v, vec3 l, vec3 albedo){
  float mu0 = saturate((dot(n, l) + 0.14) / 1.14) * mix(0.1, 1.0, smoothstep(-0.34, 0.3, dot(ng, l))), mu = max(dot(n, v), 0.4);
  return albedo / PI * mix(2.0 * mu0 / (mu0 + mu), 1.7 * mu0, 0.82) * (0.42 + 0.58 * saturate(0.5 + 0.5 * dot(l, v)));
}
vec3 bhFxKeyed(Surface s, vec3 ng, vec3 v, vec3 p){
  vec3 lit = vec3(0.0);
  vec3 nn = normalize(s.n + (s.n - ng) * 0.08);
  vec3 toBH = normalize(uBH - p);
  lit += bhFxMatte(nn, ng, v, normalize(toBH - 0.6 * v), s.albedo) * 0.66;
  lit += s.albedo / PI * 0.26 * sq(saturate(0.4 + 0.62 * dot(normalize(mix(ng, nn, 0.12)), normalize(toBH - 0.3 * v))));
  for (int i = 0; i < 3; i++){
    vec3 L = normalize(normalize(uKey[i] - p) - 0.62 * v);
    lit += bhFxMatte(nn, ng, v, L, s.albedo) * (i == 0 ? 0.3 : i == 1 ? 0.14 : 0.1);
  }
  vec3 a = p - uCamPos;
  float d = length(a), b = length(cross(a / d, uHole.xyz)) * uHole.w / ${RS.toFixed(2)};
  float backlit = (1.0 - smoothstep(5.0, 8.5, b)) * (1.0 - smoothstep(uHole.w - 4.0, uHole.w + 4.0, d));
  return lit * uDisk * vec3(1.03, 0.96, 0.9) * 4.4 * clamp(pow(40.0 / length(p - uBH), 0.8), 0.55, 0.92) * (1.0 - 0.7 * backlit);
}
vec3 bhFxWrap(vec3 p, vec3 ng, vec3 v){
  vec3 a = p - uCamPos;
  float d = length(a), c = dot(a / d, uHole.xyz), b = length(cross(a / d, uHole.xyz)) * uHole.w / ${RS.toFixed(2)};
  if (c < 0.9 || b < 2.6) return vec3(0.0);
  float rim = 1.0 - saturate(dot(ng, v));
  vec3 L = uBH - p;
  L = normalize(L - v * dot(L, v));
  float side = saturate(0.35 + 1.0 * dot(ng, L));
  return vec3(0.24, 0.13, 0.05) * (0.12 + 1.7 * rim * rim * rim * side) * exp(-sq((b - 4.6) / 2.4)) * smoothstep(30.0, 60.0, d);
}
vec3 bhFxRim(vec3 p, vec3 n, vec3 v, vec3 albedo){
  vec3 L = uBH - p;
  float dl = length(L);
  L /= dl;
  L -= v * dot(L, v);
  float ll = length(L);
  if (ll < 1e-3) return vec3(0.0);
  float edge = 1.0 - saturate(dot(n, v));
  return vec3(1.05, 0.5, 0.17) * (0.22 + 3.0 * albedo) * edge * edge * saturate(dot(n, L / ll) * 1.25 - 0.1)
    * min(1.0, sq(50.0 / dl)) * saturate(dl / 10.0 - 0.8);
}
vec3 bhFxImmerse(Surface s, vec3 p, vec3 ng, vec3 v){
  vec3 q = p - uBH;
  float h = dot(q, uN);
  vec3 radial = q - uN * h;
  float r = length(radial);
  radial /= max(r, 1e-3);
  float within = smoothstep(${(R_IN * RS * 0.8).toFixed(2)}, ${(R_IN * RS * 1.15).toFixed(2)}, r) * (1.0 - smoothstep(${(R_OUT * RS * 0.7).toFixed(2)}, ${(R_OUT * RS).toFixed(2)}, r));
  float near = exp(-sq(h / 6.5)) * within;
  if (near < 0.01) return vec3(0.0);
  float x = ${(R_IN * RS).toFixed(2)} / max(r, ${(R_IN * RS).toFixed(2)});
  vec3 tint = blackbodyColor(1300.0 + 2800.0 * pow(x, 1.6));
  float I = min(0.25 + 2.6 * x * x, 1.4);
  float above = smoothstep(-1.0, 1.0, h);
  float face = max(dot(ng, -uN), 0.0) * above + max(dot(ng, uN), 0.0) * (1.0 - above);
  float inner = max(dot(ng, -radial) * 0.95 + 0.05, 0.0);
  vec3 col = s.albedo * tint * I * (face * 0.85 + inner * 0.45) * near;
  float contact = exp(-sq((h + 1.6 * (s.height - 0.5) + 3.0 * (noiseT(p * 0.23 + 0.6).b - 0.5)) / 2.6)) * within;
  vec3 flow = cross(uN, radial);
  float wind = pow(max(dot(ng, -flow), 0.0), 3.0);
  col += blackbodyColor(2000.0) * wind * contact * 0.8 * (0.12 + 1.2 * smoothstep(0.4, 0.68, noiseT(p * 0.31 + 0.2).b) + 0.25 * s.height);
  return col;
}
`;
  const NPART = 46, NBOWL = 26;
  const BODY_VS = `
#include <common>
#include <camera>
${QUAT}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
uniform vec4 uShard[${NPART}];
uniform vec4 uSpin[${NPART}];
uniform vec4 uSpag[${NPART}];
uniform vec4 uCentre[${NPART}];
uniform vec4 uBodyRot;
uniform vec4 uAxis;
uniform float uTaper, uR, uOpen, uSep, uWorn;
uniform vec4 uPartC[${NPART}];
${VHASH}
out vec3 vPos, vLocal, vNorB, vNorW;
flat out vec4 vRot;
flat out float vWall, vHot, vFree, vRough;
vec3 deform(vec3 v){
  vec3 a = uAxis.xyz; float k = uAxis.w;
  float al = dot(v, a); vec3 pe = v - a * al;
  float t = saturate(-al / uR), s = t * t * t * uTaper;
  return a * (al * k * (1.0 + 0.3 * s)) + pe * (pow(k, -0.12) * (1.0 - 0.6 * s));
}
void main(){
  int code = int(floor(length(aNor) - 0.5));
  int part = code >= 100 ? code - 100 : code;
  vWall = code >= 100 ? 1.0 : 0.0;
  vFree = part == 34 ? 1.0 : 0.0;
  vRough = part == 38 || part == 40 ? 1.0 : 0.0;
  vec4 S = uShard[part], Q = uSpin[part], G = uSpag[part];
  vec3 at = aPos;
  if (uSep > 0.0 && (part == 1 || part == 13 || part == 21)){
    vec3 p = aPos * 4.5, q = aPos * 11.0;
    at += smoothstep(0.02, 0.3, uSep) * (0.045 * vec3(vn(p, 87), vn(p, 88), vn(p, 89)) + 0.018 * vec3(vn(q, 80), vn(q, 81), vn(q, 82)));
  }
  if (uSep > 0.0 && part == 1){
    float w = saturate(1.0 - length(aPos - vec3(-0.8, -0.42, 0.56)) / 0.45);
    at -= smoothstep(0.02, 0.3, uSep) * 0.14 * w * (1.0 + 0.4 * vn(aPos * 9.0, 83)) * (aPos - uCentre[1].xyz);
  }
  vec3 body = qrot(uBodyRot, at * uR);
  vec3 centre = qrot(uBodyRot, uCentre[part].xyz * uR);
  vec3 from = deform(body) - deform(centre);
  vec4 pc = uPartC[part];
  if (uWorn > 0.0 && pc.w > 0.0){
    vec3 mid = deform(qrot(uBodyRot, pc.xyz * uR)) - deform(centre), q = from - mid;
    float l = length(q) + 1e-5;
    vec3 d = q / l;
    float reach = pc.w * uR * (0.86 + 0.25 * vn(d * 2.2, 33) + 0.17 * vn(d * 5.5, 34));
    if (l > reach) from = mid + d * mix(l, reach + (l - reach) * 0.12, uWorn);
  }
  vec3 rel = qrot(Q, from) * S.w;
  float along = dot(rel, G.xyz);
  rel = G.xyz * along * G.w + (rel - G.xyz * along) * inversesqrt(G.w);
  vPos = S.xyz + rel;
  vLocal = aPos * uR;
  vHot = uCentre[part].w;
  vec3 nb = normalize(aNor);
  vNorB = nb;
  vec3 n = qrot(uBodyRot, nb);
  float an = dot(n, uAxis.xyz);
  vNorW = qrot(Q, normalize(uAxis.xyz * (an / uAxis.w) + (n - uAxis.xyz * an) * pow(uAxis.w, 0.12)));
  vec4 B = uBodyRot;
  vRot = vec4(Q.w * B.xyz + B.w * Q.xyz + cross(Q.xyz, B.xyz), Q.w * B.w - dot(Q.xyz, B.xyz));
  gl_Position = vWall > uOpen ? vec4(2.0, 2.0, 2.0, 1.0) : uViewProj * vec4(vPos, 1.0);
}`;
  const BODY_FS = `
#include <worldlight>
#include <color>
${QUAT}
${VHASH}
uniform vec3 uBH, uStrata;
uniform vec4 uSeeds[${NPART}];
uniform float uGroupOf[${NPART}];
uniform vec4 uBowls[${NBOWL}];
uniform vec4 uAxis;
uniform float uCrack, uR, uWall, uSep, uBurst, uFar;
in vec3 vPos, vLocal, vNorB, vNorW;
flat in vec4 vRot;
flat in float vWall, vHot, vFree, vRough;
out vec4 o;
${BH_FX_GLSL}
vec4 seams(vec3 n, vec3 pull){
  vec3 w = n + 0.13 * vec3(vn(n * 4.0, 31), vn(n * 4.0, 32), vn(n * 4.0, 33)) + 0.032 * vec3(vn(n * 11.0, 34), vn(n * 11.0, 35), vn(n * 11.0, 36))
    + 0.018 * vec3(vn(n * 23.0, 37), vn(n * 23.0, 38), vn(n * 23.0, 39));
  float d1 = 9.0, d2 = 9.0;
  int i1 = 0, i2 = 0;
  for (int i = 0; i < ${NPART}; i++){
    float d = length(w - uSeeds[i].xyz) - uSeeds[i].w;
    if (d < d1){ d2 = d1; i2 = i1; d1 = d; i1 = i; } else if (d < d2){ d2 = d; i2 = i; }
  }
  int big = (i1 < 6 ? 1 : 0) + (i2 < 6 ? 1 : 0);
  vec3 across = uSeeds[i1].xyz - uSeeds[i2].xyz;
  return vec4(d2 - d1, big == 2 ? 1.0 : big == 1 ? 0.6 : 0.3, abs(dot(across / max(length(across), 1e-4), pull)),
    uGroupOf[i1] != uGroupOf[i2] ? 1.0 : 0.0);
}
vec4 facet(vec3 p, out float gap){
  p += 0.9 * (noiseT(p * 0.31).gba - 0.5) + 0.4 * (noiseT(p * 0.87).brg - 0.5);
  ivec3 c = ivec3(floor(p - 0.5));
  float best = 9.0, next = 9.0;
  vec4 res = vec4(0.0);
  for (int i = 0; i < 8; i++){
    ivec3 g = c + ivec3(i & 1, (i >> 1) & 1, i >> 2);
    vec3 h = vec3(vhash(g, 51), vhash(g, 52), vhash(g, 53));
    vec3 d = vec3(g) + 0.2 + 0.6 * h - p;
    float q = dot(d, d);
    if (q < best){ next = best; best = q; res = vec4(h.zxy - 0.5, h.y); }
    else if (q < next) next = q;
  }
  gap = next - best;
  return res;
}
float boulders(vec3 p, float cell, float keep, int seed, out vec3 slope, out float tone){
  vec3 q = p / cell;
  ivec3 c = ivec3(floor(q - 0.5));
  float best = 0.0;
  slope = vec3(0.0); tone = 0.5;
  for (int i = 0; i < 8; i++){
    ivec3 g = c + ivec3(i & 1, (i >> 1) & 1, i >> 2);
    float h0 = vhash(g, seed);
    if (h0 > keep) continue;
    vec3 h = vec3(vhash(g, seed + 1), vhash(g, seed + 2), vhash(g, seed + 3));
    vec3 a = normalize(h.zxy - 0.5 + 1e-3), d = q - (vec3(g) + 0.25 + 0.5 * h);
    d -= a * dot(d, a) * 0.3;
    vec3 ad = abs(d);
    int m = ad.x > ad.y ? (ad.x > ad.z ? 0 : 2) : (ad.y > ad.z ? 1 : 2);
    float len = max(length(d), 1e-4), dist = mix(len, ad[m], 0.5);
    float k = h0 / keep, r = 0.16 + 0.32 * k * k * k;
    if (dist >= r) continue;
    float top = sqrt(r * r - dist * dist), cap = 0.6 * r;
    if (min(top, cap) > best){
      best = min(top, cap); tone = h.y;
      vec3 face = vec3(0.0); face[m] = sign(d[m]);
      vec3 grad = mix(d / len, face, 0.5);
      grad -= a * dot(grad, a) * 0.3;
      slope = top < cap ? -grad * min(dist / max(top, 1e-3), 2.6) : grad * -0.12 * dist / r;
    }
  }
  return best * cell;
}
void main(){
  vec3 n = normalize(vLocal);
  vec3 nb = normalize(vNorB), ng = normalize(vNorW);
  if (!gl_FrontFacing){ o = vec4(vec3(0.02, 0.012, 0.009) * bhFxHidden(vPos), 1.0); return; }
  float shade = bhFxHidden(vPos);
  vec3 lp = uCamPos + (vPos - uCamPos) / uFar;
  vec3 lx = dFdx(vLocal), ly = dFdy(vLocal);
  float fw = max(length(lx), length(ly));
  float fine1 = 1.0 - smoothstep(0.09, 0.2, fw), fine2 = 1.0 - smoothstep(0.035, 0.08, fw);
  Surface s = fxTriplanar(MAT_MOONROCK, vLocal, nb, 1.7, lx, ly);
  float grain = clamp(luma(s.albedo) / 0.145, 0.84, 1.16);
  float ga, gb;
  vec4 fa = facet(vLocal * 0.95, ga), fb = facet(vLocal * 2.7 + 11.3, gb);
  float gaw = max(fwidth(ga), 0.11);
  float ja = (1.0 - smoothstep(0.0, gaw, ga)) * (0.11 / gaw), jb = (1.0 - smoothstep(0.0, 0.11, gb)) * fine1;
  float wallTex = 1.0;
  float broke = vWall < 0.5 ? smoothstep(0.02, 0.3, max(uSep, vFree)) : 0.0;
  float board = vRough * broke * smoothstep(0.85, 1.0, uSep);
  vec3 tilt = fa.xyz * (vWall > 0.5 ? 1.7 : 0.4 + 0.75 * broke) + fb.xyz * (vWall > 0.5 ? 0.75 : 0.12 + 0.3 * broke) * fine1;
  vec3 p1 = uSeeds[1].xyz, tw = uSeeds[4].xyz - p1;
  tw = normalize(tw - p1 * dot(tw, p1));
  float far1 = length(n - p1), side1 = dot(n - p1, tw);
  float face1 = vWall < 0.5 ? 1.0 - smoothstep(0.42, 0.82, far1 + 0.12 * (noiseT(n * 2.3 + 0.4).b - 0.5)) : 0.0;
  float shut1 = (1.0 - smoothstep(-0.2, 0.02, side1)) * (1.0 - smoothstep(0.85, 1.15, far1));
  tilt += (fa.xyz * 0.45 + fb.xyz * 0.35 * fine1) * face1;
  float gBig;
  vec4 fBig = facet(vLocal * 0.3 + 7.1, gBig);
  tilt += fBig.xyz * (vWall < 0.5 ? 0.42 : 0.55);
  vec4 g1 = noiseT(vLocal * 1.05 + 0.3), g2 = noiseT(vLocal * 2.9 + 0.7);
  tilt += (g1.gba - 0.5) * (vWall > 0.5 ? 0.12 : 0.3) * fine1 + (g2.gba - 0.5) * 0.26 * fine2;
  if (vWall < 0.5){
    Surface k_ = s;
    k_.n = nb; k_.albedo = vec3(1.0);
    fxChips(k_, vLocal + 3.7, nb, 2.6, 1.0, lx, ly);
    fxChips(k_, vLocal * 1.03 + 11.9, nb, 0.95, 0.9, lx, ly);
    tilt += (k_.n - nb * dot(k_.n, nb)) * 1.15;
    grain *= clamp(k_.albedo.r, 0.6, 1.4);
  }
  if (board > 0.0) tilt += board * ((noiseT(vLocal * 1.3 + 3.7).gba - 0.5) * 1.8 + (noiseT(vLocal * 3.4 + 1.9).gba - 0.5) * 1.0 * fine1);
  tilt -= nb * dot(tilt, nb);
  s.n = normalize(ng + qrot(vRot, (s.n - nb) * (vWall > 0.5 ? 0.85 : 0.58) + tilt));
  s.rough = 0.95;
  float heat = vHot;
  vec3 emit = vec3(0.0);
  vec3 v = normalize(uCamPos - vPos);
  vec4 back = vec4(-vRot.xyz, vRot.w);
  vec3 keyB = qrot(back, bhFxToKey(lp, v));
  float pit = 0.0;
  float rock = 0.0;
  if (vWall < 0.5){
    float st = dot(n, uStrata) * 3.1 + 1.0 * (noiseT(n * 0.7 + 0.2).b - 0.5) + 0.22 * (noiseT(n * 2.4).b - 0.5);
    float bed = fract(st), id = floor(st);
    float h = fract(sin(id * 91.7 + 3.0) * 4375.5);
    vec3 pale = vec3(0.096, 0.09, 0.089), rust = vec3(0.085, 0.07, 0.064), slate = vec3(0.07, 0.068, 0.077);
    vec3 alb = h < 0.45 ? pale : h < 0.75 ? rust : slate;
    alb = mix(alb, pale, smoothstep(0.46, 0.66, noiseT(n * 0.6 + 0.6).b) * 0.14);
    alb *= 1.0 - 0.13 * (1.0 - smoothstep(0.02, 0.1, bed));
    alb = mix(alb, vec3(0.075, 0.069, 0.074), smoothstep(0.48, 0.66, noiseT(n * 0.55 + 0.45).b + 0.12 * (noiseT(n * 2.3).b - 0.5)) * 0.2);
    alb *= 1.0 + 0.2 * (g1.r - 0.5) * fine1 + 0.14 * (g2.a - 0.5) * fine2;
    alb *= (0.92 + 0.14 * smoothstep(0.42, 0.6, noiseT(n * 0.42 + 0.23).b + 0.2 * (noiseT(n * 1.3 + 0.71).b - 0.5) + 0.1 * (noiseT(n * 6.0).b - 0.5)))
      * (0.94 + 0.14 * fBig.w) * (1.0 - 0.2 * (1.0 - smoothstep(0.0, 0.07, gBig)))
      * (1.0 + 0.2 * (noiseT(vLocal * 0.62 + 5.1).b - 0.5) + 0.24 * (noiseT(vLocal * 1.7 + 2.2).r - 0.5) * fine1);
    vec3 bend = vec3(0.0);
    float inBig = 0.0;
    for (int i = 0; i < ${NBOWL}; i++){
      vec3 c = uBowls[i].xyz;
      vec3 off = n - c;
      float q = length(off) / uBowls[i].w;
      if (q > (i < 3 ? 2.6 : 2.0)) continue;
      q *= 1.0 + 0.45 * (noiseT(n * 2.6 + float(i) * 0.13).b - 0.5) + 0.2 * (noiseT(n * 7.0 + float(i) * 0.31).b - 0.5);
      alb *= 1.0 - 0.14 * (1.0 - smoothstep(0.66, 0.92, q));
      alb *= 1.0 + 0.2 * exp(-sq((q - 1.05) / 0.08));
      float u = saturate((q - 0.3) / 0.7);
      float slope = 0.62 * 6.0 * u * (1.0 - u) / 0.7 - 0.55 * exp(-sq((q - 1.05) / 0.1)) * (q - 1.05) * 3.0;
      vec3 tang = off - c * dot(off, c);
      float big_ = step(0.2, uBowls[i].w);
      float seen_ = smoothstep(5.0, 16.0, uBowls[i].w * uR / max(fw, 1e-4));
      bend += tang / max(length(tang), 1e-4) * slope * (1.0 + 0.25 * big_) * (0.35 + 0.65 * seen_);
      inBig = max(inBig, big_ * (1.0 - smoothstep(0.75, 1.05, q)));
      alb *= 1.0 + big_ * (0.3 * exp(-sq((q - 1.07) / 0.11)) + 0.08 * (1.0 - smoothstep(0.65, 0.9, q)));
      if (q < 1.0){
        float up = dot(keyB, c);
        vec3 lt = keyB - c * up;
        float lh = length(lt);
        lt /= max(lh, 1e-4);
        vec3 d = tang / uBowls[i].w;
        float al = dot(d, lt);
        float reach = -al + sqrt(max(al * al + 1.0 - dot(d, d), 0.0));
        float depth = 0.09 * (1.0 - smoothstep(0.3, 1.0, q)) * smoothstep(0.05, 0.17, uBowls[i].w);
        pit = max(pit, smoothstep(-0.26, 0.26, min(depth * lh / max(up, 0.05), 0.5 - 0.22 * big_) - reach) * smoothstep(1.02, 0.86, q) * (1.0 - 0.74 * big_) * seen_);
      }
      if (i < 3){
        vec3 t = normalize(cross(c, vec3(0.3, 0.9, 0.1))), w = cross(c, t);
        float th = atan(dot(n, w), dot(n, t));
        float ray = smoothstep(0.55, 0.74, noiseT(vec3(th * 0.8, float(i) * 0.31, 0.5)).b + 0.3 * (noiseT(n * 5.0).b - 0.5));
        alb = mix(alb, vec3(0.16, 0.148, 0.14), ray * exp(-max(q - 1.0, 0.0) * 0.8) * smoothstep(0.9, 1.3, q) * 0.18);
      }
    }
    float wob = noiseT(n * 1.1 + 0.6).b - 0.5, wob2 = noiseT(n * 3.3 + 0.2).b - 0.5;
    float seeG = 1.0 - smoothstep(0.05, 0.12, fw / uR * 8.0);
    for (int k = 0; k < 2; k++){
      vec3 ga = k == 0 ? vec3(0.73, -0.21, 0.65) : vec3(-0.34, 0.86, 0.37);
      float x = (dot(n, ga) + (wob * 0.11 + wob2 * 0.035) * (k == 0 ? 1.0 : -0.8)) * (k == 0 ? 6.3 : 4.1) + float(k) * 0.37;
      float cell = floor(x), f = fract(x) - 0.5;
      float here = step(0.55, fract(sin(cell * 71.3 + float(k) * 11.1) * 4375.5)) * smoothstep(0.52, 0.66, noiseT(n * (0.9 + float(k) * 0.4) + cell * 0.13).b)
        * smoothstep(0.42, 0.6, noiseT(n * 3.7 + cell * 0.41 + float(k) * 0.27).b) * seeG;
      if (here <= 0.0) continue;
      float wg = k == 0 ? 0.13 : 0.1, e = exp(-sq(f / wg)) * here;
      vec3 tg = ga - n * dot(n, ga);
      bend += tg / max(length(tg), 1e-4) * (2.0 * f / (wg * wg)) * e * 0.012;
      alb *= 1.0 - 0.14 * e;
    }
    float sc = dot(n, vec3(0.19, 0.9, -0.39)) + wob * 0.11 + wob2 * 0.04 - 0.16;
    float scarp = exp(-sq(sc / 0.04)) * smoothstep(0.4, 0.58, noiseT(n * 0.8 + 0.3).b);
    vec3 st_ = vec3(0.19, 0.9, -0.39) - n * dot(n, vec3(0.19, 0.9, -0.39));
    bend += st_ / max(length(st_), 1e-4) * scarp * (sc < 0.0 ? 0.3 : 0.75);
    alb *= 1.0 + 0.45 * scarp * smoothstep(-0.02, 0.03, sc);
    float ledge = exp(-sq((bed - 0.1) / 0.045)) * smoothstep(0.38, 0.6, noiseT(n * 1.6 + 0.8).b);
    vec3 up_ = uStrata - n * dot(n, uStrata);
    bend += up_ / max(length(up_), 1e-4) * ledge * 0.06;
    alb *= 1.0 + 0.04 * ledge;
    s.albedo = alb * grain * (0.93 + 0.14 * fa.w) * (1.0 - 0.07 * ja) * mix(1.0, (0.74 + 0.52 * fa.w) * (1.0 - 0.3 * ja), broke);
    s.albedo *= mix(1.0, (0.8 + 0.4 * fa.w) * (0.86 + 0.28 * fBig.w) * (1.0 - 0.2 * ja), face1);
    if (board > 0.0) s.albedo *= 1.0 - board * (0.2 + 0.34 * smoothstep(0.4, 0.62, noiseT(vLocal * 1.6 + 4.3).b)) * vec3(0.9, 1.0, 1.08);
    s.n = normalize(s.n - qrot(vRot, bend) * 0.32);
    float field = smoothstep(0.46, 0.6, noiseT(n * 1.05 + 0.17).b + 0.18 * (noiseT(n * 2.7 + 0.5).b - 0.5)) * (1.0 - 0.85 * inBig);
    vec3 lt = keyB - nb * dot(keyB, nb);
    float up = dot(keyB, nb), lh = max(length(lt), 1e-4);
    lt /= lh;
    float rise = max(up, 0.06) / lh;
    for (int oct = 0; oct < 3; oct++){
      float cell = oct == 0 ? 2.3 : oct == 1 ? 1.0 : 0.46;
      float keep = oct == 0 ? 0.3 : oct == 1 ? 0.5 : 0.66;
      float seen = 1.0 - smoothstep(cell * 0.16, cell * 0.42, fw);
      if (seen <= 0.0) continue;
      vec3 slope, unused; float tone, t2;
      float h = boulders(vLocal, cell, keep, 61 + oct * 7, slope, tone);
      float on = smoothstep(0.0, 0.03 * cell, h) * seen * mix(oct == 2 ? 0.7 : 0.4, 1.0, field);
      s.n = normalize(s.n - qrot(vRot, slope - nb * dot(slope, nb)) * (oct == 2 ? 0.11 : oct == 1 ? 0.11 : 0.16) * on);
      s.albedo *= mix(1.0, 0.87 + 0.26 * tone, on * (oct == 0 ? 0.8 : 0.65));
      if (oct < 2){
        float step1 = cell * 0.2;
        float there = boulders(vLocal + lt * step1, cell, keep, 61 + oct * 7, unused, t2);
        float amp = mix(0.05, 1.0, field) * (oct == 0 ? 1.0 : 0.45);
        rock = max(rock, smoothstep(-0.03 * cell, 0.11 * cell, there - h - step1 * rise) * seen * amp);
        if (oct == 0){
          float far = boulders(vLocal + lt * cell * 0.45, cell, keep, 61, unused, t2);
          rock = max(rock, smoothstep(-0.03 * cell, 0.11 * cell, far - h - cell * 0.45 * rise) * seen * amp);
        }
      }
    }
  } else {
    float depth = length(vLocal) / uR;
    float deepIn = 1.0 - smoothstep(0.66, 0.9, depth);
    s.albedo = mix(vec3(0.036, 0.029, 0.026), vec3(0.062, 0.046, 0.036), smoothstep(0.46, 0.52, noiseT(vLocal * 0.35).b)) * grain * (0.75 + 0.5 * noiseT(vLocal * 1.1).r);
    s.albedo *= (0.68 + 0.62 * fa.w) * (0.8 + 0.4 * fBig.w) * (1.0 - 0.5 * ja) * (1.0 - 0.35 * jb)
      * clamp(1.0 + 0.3 * (noiseT(vLocal * 0.55 + 3.1).b - 0.5) + 0.5 * (noiseT(vLocal * 1.6 + 1.3).r - 0.5), 0.7, 1.3);
    float gc;
    vec4 fc = facet(vLocal * 6.8 + 2.1, gc);
    float seeC = 1.0 - smoothstep(0.02, 0.06, fw);
    s.albedo *= mix(1.0, (0.7 + 0.6 * fc.w) * (1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.12, gc))), seeC);
    float gm;
    vec4 fm = facet(vLocal * 1.3 + 9.1, gm);
    float seeM = 1.0 - smoothstep(0.14, 0.34, fw);
    s.albedo *= mix(1.0, (0.72 + 0.56 * fm.w) * (1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.11, gm))), seeM);
    float gL;
    vec4 fL = facet(vLocal * 0.52 + 3.3, gL);
    vec3 tc = fc.xyz * 1.1 * seeC + fm.xyz * 1.8 * seeM + (noiseT(vLocal * 1.9).gba - 0.5) * 0.3 * fine1 + fL.xyz * 2.0;
    s.albedo *= (0.56 + 0.88 * fL.w) * (1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.1, gL)));
    vec3 bslope; float btone;
    float bh_ = boulders(vLocal + 3.7, 1.25, 0.55, 97, bslope, btone);
    float bon = smoothstep(0.0, 0.04, bh_) * (1.0 - smoothstep(0.2, 0.5, fw));
    s.albedo *= mix(1.0, 0.7 + 0.6 * btone, bon);
    tc -= bslope * 0.9 * bon;
    s.n = normalize(s.n + qrot(vRot, tc - nb * dot(tc, nb)));
    wallTex = mix(1.0, (0.65 + 0.7 * fm.w) * (0.8 + 0.4 * fa.w) * (1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.11, gm))) * (1.0 - 0.25 * ja), seeM);
    float wide;
    facet(vLocal * 0.45 + 5.7, wide);
    float some = smoothstep(0.5, 0.74, noiseT(vLocal * 0.11 + 0.8).r);
    float core = 1.0 - smoothstep(0.34, 0.66, depth);
    float gapGlow = (1.0 - smoothstep(0.004, 0.035, wide + 0.05 * (noiseT(vLocal * 0.9).b - 0.5))) * some * core;
    emit += blackbodyColor(1100.0 + 350.0 * gapGlow) * gapGlow * (0.4 + 0.8 * noiseT(vLocal * 2.2).r) * min(heat, 1.0) * uWall * 0.6;
    float patchHot = smoothstep(0.52, 0.74, noiseT(vLocal * 0.3 + 0.6).b + 0.14 * (noiseT(vLocal * 1.7).b - 0.5));
    float veins = 0.45 * ja * ja;
    float cracky = 0.12 + 0.7 * smoothstep(0.42, 0.62, fm.w) * smoothstep(0.02, 0.2, gm) + 2.2 * (1.0 - smoothstep(0.0, 0.1, gm));
    emit += blackbodyColor(1200.0 + 800.0 * patchHot * uBurst) * patchHot * uBurst * ((0.35 + 1.3 * veins) * (0.08 + 1.6 * core) + 0.9 * veins * (1.0 - core)) * mix(1.0, cracky, seeM);
    float gw;
    facet(vLocal * 0.66 + 13.1, gw);
    float wn = noiseT(vLocal * 0.23 + 2.9).b;
    float wideF = smoothstep(0.42, 0.66, noiseT(vLocal * 0.57 + 4.3).b);
    float lw = 0.014 + 0.05 * wideF, aw = max(fw * 0.75, lw);
    float fis = (1.0 - smoothstep(aw * 0.45, aw * 1.6, gw + 0.028 * fine1 * (noiseT(vLocal * 1.1).b - 0.5))) * min(1.0, 1.35 * lw / aw)
      * smoothstep(0.46, 0.66, wn) * (0.2 + 0.8 * deepIn);
    float fisHot = smoothstep(0.4, 0.7, noiseT(vLocal * 0.9 + 7.7).b);
    float cool_ = smoothstep(0.05, 0.6, uWall);
    emit += blackbodyColor(1150.0 + 650.0 * fis * (0.35 + 0.65 * fisHot) + 350.0 * wideF * fis) * fis * cool_ * (0.45 + 1.9 * fisHot * wideF) * 1.1;
    emit += blackbodyColor(1120.0) * (1.0 - smoothstep(0.02, 0.3, gw)) * smoothstep(0.44, 0.62, wn) * wideF * cool_ * 0.09;
  }
  if (vWall < 0.5 && uCrack > 0.001){
    vec3 pull = qrot(back, uAxis.xyz);
    vec4 sm = seams(n, pull);
    float rag = noiseT(n * 3.1 + 0.37).b, fray = noiseT(n * 9.0).b - 0.5 + 0.25 * (noiseT(n * 21.0 + 0.6).b - 0.5);
    float across = smoothstep(0.3, 0.75, sm.z);
    float cap = smoothstep(0.45, 0.78, abs(dot(n, pull)));
    float great = sm.w;
    float weight = max(max(sm.y * mix(0.12, 1.0, across) * (1.0 - 0.7 * cap), great * 0.8), smoothstep(0.85, 1.0, uCrack) * 0.22);
    float gap = sm.x + fray * 0.085;
    float open_ = saturate((rag - 0.6 + 0.32 * uCrack) * 5.0) * smoothstep(0.0, 0.5, uCrack) * weight;
    float w = 0.056 * open_ * (0.4 + 0.6 * uCrack) * (1.0 + 2.2 * max(uAxis.w - 1.0, 0.0)) * (0.1 + 2.0 * smoothstep(0.3, 0.72, noiseT(n * 2.9 + 0.8).b)) * mix(0.55, 1.45, great);
    float tg;
    facet(vLocal * 0.55 + pull * dot(vLocal, pull) * 1.1 + 3.7, tg);
    float hair = (1.0 - smoothstep(0.0, 0.03 + fw * 0.3, tg + fray * 0.05)) * smoothstep(0.54, 0.68, noiseT(n * 1.9 + 0.55).b)
      * smoothstep(0.55, 1.0, uCrack) * (1.0 - smoothstep(0.08, 0.16, fw)) * (1.0 - cap);
    s.albedo *= 1.0 - 0.3 * hair * saturate(0.04 / max(fw, 1e-4));
    if (w > 0.0004){
      float aa = fw / uR;
      float thin = saturate(1.3 * w / max(aa, 1e-5));
      float crack = (1.0 - smoothstep(max(w * 0.25 - aa, 0.0), w + aa, gap)) * thin;
      float lip = (1.0 - smoothstep(w, w * 3.2 + 0.02, gap)) * sqrt(thin);
      s.albedo *= 1.0 - 0.45 * lip - 0.5 * crack;
      s.ao *= 1.0 - 0.6 * crack;
      float lit = smoothstep(0.55, 0.74, noiseT(n * 2.2 + 0.31).b + 0.2 * (noiseT(n * 7.0).r - 0.5));
      float deep = sq(crack * crack) * smoothstep(0.025, 0.06, w);
      emit += mix(blackbodyColor(1300.0), blackbodyColor(2000.0), deep * lit) * deep * lit * smoothstep(0.65, 1.0, uCrack) * 0.6 * (1.0 - 0.92 * shut1);
    }
    float aa_ = fw / uR;
    float fat = smoothstep(0.38, 0.74, noiseT(n * 4.3 + 0.71).b + 0.2 * (noiseT(n * 13.0).r - 0.5));
    float veinW = (mix(0.003, 0.009, great) + 1.1 * aa_) * (0.08 + 3.0 * fat * fat);
    float torn = smoothstep(0.4, 0.78, sm.z);
    float gate = smoothstep(mix(0.57, 0.43, great), mix(0.73, 0.64, great), noiseT(n * 1.7 + 0.11).b + 0.24 * (noiseT(n * 6.0).r - 0.5)) * smoothstep(0.1, 0.45, uCrack);
    float vein = (1.0 - smoothstep(veinW * 0.25, veinW * 0.75 + 0.006, gap)) * gate
      * mix(0.18 * (0.3 + 0.7 * sm.y) * (0.15 + 0.85 * torn), 0.55 + 0.45 * torn, great);
    float lips = (1.0 - smoothstep(veinW + 0.006, veinW * 2.6 + 0.032, gap)) * gate * mix(0.35, 1.0, great) * smoothstep(0.3, 0.8, uCrack);
    vec3 w1_ = cross(p1, tw);
    float brk1 = smoothstep(0.35, 0.5, far1) * (1.0 - smoothstep(0.85, 1.05, far1))
      * max(smoothstep(-0.2, 0.15, dot(n - p1, w1_)), smoothstep(0.5, 0.64, noiseT(n * 2.1 + 0.61).g));
    vein *= 1.0 - 0.92 * brk1;
    lips *= 1.0 - 0.6 * brk1;
    float tb;
    facet(vLocal * 1.3 + 9.3, tb);
    float split_ = (1.0 - smoothstep(0.0, 0.016 + fw * 0.25, tb + fray * 0.03)) * (1.0 - smoothstep(0.015, 0.085, sm.x))
      * smoothstep(0.48, 0.66, noiseT(n * 3.1 + 0.2).b) * smoothstep(0.3, 0.75, uCrack) * torn * (1.0 - smoothstep(0.07, 0.15, fw)) * mix(0.3, 1.0, great);
    vein = max(vein, split_ * 0.55);
    float hotter = smoothstep(0.34, 0.72, noiseT(n * 3.7 + 0.53).b);
    float into = smoothstep(0.12, 0.55, dot(ng, v));
    float parted = smoothstep(0.04, 0.3, uSep);
    float ragged = mix(1.0, 0.08 + 1.2 * smoothstep(0.45, 0.65, noiseT(n * 2.9 + 0.19).b), parted) * (1.0 - 0.75 * parted);
    float open1 = 1.0 - 0.92 * shut1;
    vein *= ragged * open1;
    emit += blackbodyColor(1150.0 + 1150.0 * min(vein, 1.0) * hotter * (0.45 + 0.55 * fat)) * vein * into * (0.4 + 1.9 * hotter) * (0.6 + 1.4 * uCrack) * (1.0 + 0.5 * uBurst);
    float halo = great * gate * exp(-max(gap, 0.0) / (0.014 + 3.0 * veinW)) * fat * smoothstep(0.3, 0.9, uCrack) * into * (1.0 - parted) * (1.0 - 0.92 * brk1);
    emit += blackbodyColor(1200.0) * halo * (0.045 + 0.5 * s.albedo.r) * (0.5 + 1.1 * hotter) * open1;
    emit *= 1.0 - 0.85 * cap;
    s.albedo *= (1.0 - 0.5 * vein) * (1.0 - 0.5 * lips * (1.0 - min(vein, 1.0)));
    s.ao *= 1.0 - 0.45 * lips;
  }
  float fd = saturate(dot(s.n, vec3(-0.66, 0.5, 0.56)));
  vec3 col = (s.albedo * (vec3(0.11, 0.085, 0.17) * (0.65 + 0.35 * s.n.y) + vec3(0.09, 0.042, 0.018) * saturate(-s.n.y)
    + vec3(0.15, 0.2, 0.38) * fd * fd * fd) + vec3(0.0014, 0.0011, 0.0026)) * s.ao;
  col *= 1.0 - 0.52 * (1.0 - smoothstep(5.0, 8.5, length(cross(normalize(vPos - uCamPos), uHole.xyz)) * uHole.w / ${RS.toFixed(2)}));
  float keyShade = (1.0 - 0.22 * pit) * (1.0 - 0.2 * rock);
  float open2 = max(uSep, vFree);
  col *= 1.0 + 0.3 * open2;
  if (vWall > 0.5){ keyShade *= mix(0.03 + 0.09 * smoothstep(0.85, 1.0, length(vLocal) / uR), 0.66, open2); col *= mix(0.22, 0.6, open2) * mix(1.0, wallTex, 0.7); }
  col += bhFxKeyed(s, ng, v, lp) * keyShade * mix(0.6, 1.0, vWall > 0.5 ? 1.0 : s.ao);
  if (vWall > 0.5) col += s.albedo * vec3(0.12, 0.07, 0.085) * sq(saturate(0.35 + 0.9 * dot(s.n, vec3(0.2, 0.86, 0.47)))) * open2 * (0.35 + 1.3 * noiseT(vLocal * 2.1).r) * s.ao;
  vec3 a_ = lp - uCamPos;
  float dh_ = dot(lp - uBH, uN), dr_ = length(lp - uBH - uN * dh_);
  float deep_ = max(exp(-sq(dh_ / 5.5)) * (1.0 - smoothstep(40.0, 50.0, dr_)),
    (1.0 - smoothstep(2.7, 4.2, length(cross(normalize(a_), uHole.xyz)) * uHole.w / ${RS.toFixed(2)})) * (1.0 - smoothstep(uHole.w - 4.0, uHole.w + 6.0, length(a_))));
  col *= mix(vec3(1.0), vec3(0.6, 0.45, 0.33), deep_);
  vec3 behind = normalize(vec3(-0.5, 0.3, -0.8));
  col += vec3(0.16, 0.085, 0.22) * pow(1.0 - saturate(dot(s.n, v)), 2.6) * saturate(dot(ng, behind) * 0.8 + 0.3) * (vWall > 0.5 ? 0.1 : 0.42);
  if (heat > 0.5){
    vec3 L = normalize(uBH - lp);
    float lead = smoothstep(-0.1, 0.8, dot(ng, L));
    float crust = smoothstep(0.34, 0.55, noiseT(vLocal * 0.23 + 0.4).b + 0.16 * (noiseT(vLocal * 0.9).b - 0.5) + 0.03 * (s.height - 0.5));
    vec3 ax = qrot(back, uAxis.xyz);
    vec3 sp = vLocal - ax * dot(vLocal, ax) * 0.84;
    float flow = 0.2 + 1.6 * smoothstep(0.44, 0.72, noiseT(sp * 0.6 + 0.27).b);
    float hot = smoothstep(0.62, 1.3, heat);
    float melt = (1.0 - crust) * lead * hot * (vWall < 0.5 ? 1.0 : 0.5);
    col *= (1.0 - 0.35 * melt) * (1.0 - 0.6 * hot * crust);
    emit += blackbodyColor(1100.0 + 520.0 * melt + 180.0 * flow * hot) * melt * melt * flow * 0.8;
    emit += blackbodyColor(1700.0) * ((1.0 - abs(crust * 2.0 - 1.0)) * smoothstep(0.42, 0.62, noiseT(vLocal * 0.37 + 0.9).b) * 0.6 * (0.15 + 2.2 * (1.0 - smoothstep(0.0, 0.14, ga))) * mix(0.45, 1.0, fine1) + 0.12 * ja * ja) * lead * hot * 0.55;
  }
  vec3 ni = vWall > 0.5 ? normalize(mix(ng, s.n, 0.75)) : ng;
  vec3 od_ = normalize(lp - uCamPos) - uHole.xyz;
  float onDisk_ = (1.0 - smoothstep(0.6, 1.15, length(od_.xy / vec2(0.34, 0.1)))) * smoothstep(40.0, 58.0, length(lp - uCamPos)) * uSep;
  col *= 1.0 - 0.45 * onDisk_;
  col += (bhFxImmerse(s, lp, ni, v) * (1.0 - 0.75 * smoothstep(0.6, 1.2, heat)) * (1.0 - 0.75 * onDisk_) + bhFxWrap(lp, ni, v)) * wallTex;
  col += bhFxRim(lp, normalize(mix(ng, s.n, 0.55)), v, s.albedo) * mix(0.9, 1.0, max(uSep, vFree)) * (vWall > 0.5 ? 0.5 * wallTex : 1.0);
  if (face1 > 0.0){
    vec3 nn = normalize(s.n + (s.n - ng) * 0.9);
    float above = max(saturate(0.2 + 0.8 * dot(nn, normalize(vec3(-0.5, 0.66, 0.56)))), 0.2);
    float below = max(saturate(0.15 + 0.85 * dot(nn, normalize(vec3(0.6, -0.4, 0.55)))), 0.18);
    float patch1 = (0.6 + 0.8 * smoothstep(0.36, 0.64, noiseT(vLocal * 0.37 + 1.7).b)) * (0.75 + 0.5 * noiseT(vLocal * 1.3 + 0.4).r) * (1.0 - 0.45 * max(rock, pit));
    col += s.albedo * face1 * s.ao * patch1 * (vec3(0.27, 0.17, 0.34) * sq(above) + vec3(0.125, 0.068, 0.04) * sq(below) + vec3(0.04, 0.027, 0.045));
    col += s.albedo * face1 * vec3(0.5, 0.17, 0.04) * smoothstep(-0.2, 0.22, side1) * saturate(0.35 + 0.9 * dot(nn, qrot(vRot, tw))) * smoothstep(0.1, 0.8, uCrack);
  }
  if (vWall > 0.5) emit *= smoothstep(0.02, 0.42, abs(dot(ng, v)));
  o = vec4((max(col, vec3(0.0085, 0.0065, 0.0075)) + emit) * shade, 1.0);
}`;

  const TUBE_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 aP0;
layout(location = 3) in vec4 aP1;
layout(location = 4) in vec4 aT0;
layout(location = 5) in vec4 aT1;
layout(location = 6) in vec4 aC;
layout(location = 7) in vec4 aK;
uniform float uPix;
flat out vec4 vA, vB, vTa, vTb, vC, vK;
void main(){
  vA = aP0; vB = aP1; vTa = aT0; vTb = aT1; vC = aC; vK = aK;
  vec4 ca = uViewProj * vec4(aP0.xyz, 1.0), cb = uViewProj * vec4(aP1.xyz, 1.0);
  if (ca.w < 2.0 || cb.w < 2.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = (ca.xy / ca.w * 0.5 + 0.5) * uViewport, sb = (cb.xy / cb.w * 0.5 + 0.5) * uViewport;
  float r = 3.0 * max(aP0.w, aP1.w) * uPix / min(ca.w, cb.w) + 2.0;
  vec2 d = sb - sa; float l = length(d);
  vec2 ax = l > 1e-3 ? d / l : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  vec2 p = sa + ax * mix(-r, l + r, aPos.x * 0.5 + 0.5) + ay * aPos.y * r;
  gl_Position = vec4(p / uViewport * 2.0 - 1.0, 0.0, 1.0);
}`;
  const TUBE_FS = `
#include <common>
#include <camera>
#include <color>
#include <noisetex>
#include <scenedepth>
uniform float uTime, uGlow, uPix;
uniform vec3 uBH, uRef;
flat in vec4 vA, vB, vTa, vTb, vC, vK;
out vec4 o;
float erfA(float x){ float a = abs(x); float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108))); t *= t; t *= t; return sign(x) * (1.0 - 1.0 / t); }
void main(){
  vec3 O = uCamPos, D = rayDir(gl_FragCoord.xy);
  vec3 A = vA.xyz, E = vB.xyz - vA.xyz;
  float len = length(E);
  if (len < 1e-4) discard;
  E /= len;
  float t0 = 0.0, t1 = sceneDistance(gl_FragCoord.xy / uViewport);
  float overStone = t1 < 1e8 ? 0.14 : 1.0;
  float da = dot(D, vTa.xyz), ea = dot(O - A, vTa.xyz);
  if (abs(da) < 1e-5){ if (ea < 0.0) discard; }
  else { float tp = -ea / da; if (da > 0.0) t0 = max(t0, tp); else t1 = min(t1, tp); }
  float db = dot(D, vTb.xyz), eb = dot(O - vB.xyz, vTb.xyz);
  if (abs(db) < 1e-5){ if (eb >= 0.0) discard; }
  else { float tp = -eb / db; if (db > 0.0) t1 = min(t1, tp); else t0 = max(t0, tp); }
  if (t1 <= t0) discard;
  vec3 a = (O - A) - E * dot(O - A, E), b = D - E * dot(D, E);
  float bb = max(dot(b, b), 0.03), ab = dot(a, b), tc = -ab / bb;
  float tm = clamp(tc, t0, t1);
  vec3 xm = O + D * tm;
  float h = clamp(dot(xm - A, E) / len, 0.0, 1.0);
  float wt0 = mix(vA.w, vB.w, h), w = max(wt0, 1.35 * length(xm - O) / uPix);
  float q2 = max(dot(a, a) - ab * ab / bb, 0.0) / (w * w);
  if (q2 > 9.0) discard;
  float k = sqrt(bb) / w;
  float core = exp(-q2 * 1.6) * 0.886 * (erfA(k * 1.265 * (t1 - tc)) - erfA(k * 1.265 * (t0 - tc))) / (k * 1.265);
  float sheath = 0.22 * exp(-q2 * 0.3) * 0.886 * (erfA(k * 0.548 * (t1 - tc)) - erfA(k * 0.548 * (t0 - tc))) / (k * 0.548);
  float dens = mix(vC.z, vC.w, h);
  float od = overStone * dens * (core + sheath * (1.0 - smoothstep(2.0, 8.5, q2))) / w * (wt0 / w);
  if (od < 0.004) discard;
  float heat = mix(vC.x, vC.y, h), dust = mix(vK.x, vK.y, h), seed = vK.z;
  vec3 T = normalize(mix(vTa.xyz, vTb.xyz, h));
  vec3 n1 = normalize(cross(T, uRef)), n2 = cross(n1, T);
  float L = mix(vTa.w, vTb.w, h);
  float margin = 1.5 / k, mid = clamp(tc, t0 - margin, t1 + margin);
  float strand = 0.0, clump = 0.0, fine = 0.0;
  float pr = w * uPix / length(xm - O);
  float qf = min(0.8, 0.017 * pr), qc = min(0.34, 0.016 * pr);
  vec3 side = vec3(0.0);
  vec2 qm = vec2(0.0);
  float Lm = 0.0, lump = 0.0;
  for (int j = 0; j < 3; j++){
    float t = mid + (float(j) - 1.0) * 0.5 / k;
    vec3 x = O + D * t, p = x - A;
    float along = dot(p, E);
    p -= E * along;
    vec2 q = vec2(dot(p, n1), dot(p, n2)) / w;
    float Lx = L + dot(x - xm, T);
    vec4 m = noiseT(vec3(q * qc + seed * 5.0, Lx * 0.062 - uTime * 0.25));
    vec4 f = noiseT(vec3(q * qf + (m.gb - 0.5) * 0.6 * qf + seed, Lx * 0.016 - uTime * 0.25 + m.r * 0.1));
    float wt = j == 1 ? 0.5 : 0.25;
    strand += wt * smoothstep(0.52, 0.73, f.b);
    fine += wt * f.r;
    clump += wt * smoothstep(0.42, 0.74, m.r);
    if (j == 1){ side = p; qm = q; Lm = Lx; lump = m.r; }
  }
  vec3 sun = normalize(uBH - xm);
  float toward = noiseT(vec3((qm + vec2(dot(sun, n1), dot(sun, n2)) * 0.34) * qc + seed * 5.0, (Lm + dot(sun, T) * w * 0.34) * 0.062 - uTime * 0.25)).r;
  dust *= 1.0 - 0.9 * smoothstep(0.34, 0.7, heat);
  float dusty = smoothstep(0.3, 0.9, dust);
  float gas = od * mix(0.06 + 2.8 * strand + 0.1 * fine + 0.75 * clump, 0.02 + 2.0 * clump * clump + 1.3 * strand, dusty);
  if (gas < 0.003) discard;
  float lit = saturate(0.45 + 0.55 * dot(side / max(length(side), 1e-4), sun) + (lump - toward) * 2.6);
  float knot = 0.45 + 1.15 * clump;
  vec3 hot = blackbodyColor(1050.0 + 3200.0 * heat * (0.55 + 0.8 * strand) + 800.0 * smoothstep(0.75, 0.95, heat)) * (0.05 + 2.6 * heat * heat) * (0.15 + 1.9 * strand + 0.2 * fine) * knot * vK.w;
  hot = max(mix(vec3(luma(hot)), hot, 1.18), 0.0);
  vec3 grey = mix(vec3(0.009, 0.007, 0.011), vec3(0.17, 0.076, 0.03) * (0.85 + 0.35 * uGlow), lit * lit * lit);
  float alpha = 1.0 - exp(-gas * mix(0.7, 1.25, dust));
  vec3 col = mix(hot, grey + hot * 0.12, dust) * alpha + hot * min(gas, 2.0) * 0.12 * (1.0 - dust);
  o = vec4(col, alpha);
}`;

  const PUFF_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 aP;
layout(location = 3) in vec4 aS;
layout(location = 4) in vec4 aD;
uniform vec3 uCamRight, uCamUp;
out vec2 vUv;
out vec3 vWorld;
flat out vec4 vS;
flat out vec2 vLong;
void main(){
  vec2 d = vec2(dot(aD.xyz, uCamRight), dot(aD.xyz, uCamUp));
  float l = length(d);
  vec2 ax = l > 1e-3 ? d / l : vec2(0.0, 1.0), ay = vec2(-ax.y, ax.x);
  float k = 1.0 + (abs(aD.w) - 1.0) * clamp(l * 1.5, 0.0, 1.0);
  vec2 q = aPos.xy;
  vec2 off = ax * q.x * aP.w * k + ay * q.y * aP.w;
  vWorld = aP.xyz + uCamRight * off.x + uCamUp * off.y;
  vUv = q;
  vS = aS;
  vLong = vec2(k, aD.w < 0.0 ? 1.0 : 0.0);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;
  const PUFF_FS = `
#include <common>
#include <color>
#include <noisetex>
#include <scenedepth>
uniform vec3 uCamRight, uCamUp, uLightDir;
uniform float uGlow, uFlashP;
in vec2 vUv;
in vec3 vWorld;
flat in vec4 vS;
flat in vec2 vLong;
out vec4 o;
float lump(vec2 uv, float seed){
  uv += curlT(vec3(uv * 0.22 + seed * 5.0, seed * 2.0)).xy * 0.26 + curlT(vec3(uv * 0.5 + seed * 9.0, seed * 4.0)).xy * 0.05;
  vec4 n = noiseT(vec3(uv * 0.17 + seed * 7.0, seed * 3.0));
  vec4 m = noiseT(vec3(uv.x * 0.19 + seed * 3.0 + (n.g - 0.5) * 0.2, uv.y * 0.55 + (n.b - 0.5) * 0.3, seed * 9.0 + 0.2));
  float r = length(uv) + (n.b - 0.5) * 1.1 + (m.b - 0.5) * 0.75;
  return (1.0 - smoothstep(0.2, 0.95, r)) * smoothstep(0.3, 0.76, m.r * 0.58 + n.b * 0.42) * 1.2;
}
void main(){
  float d = lump(vUv, vS.x) * (1.0 - smoothstep(0.78, 1.0, length(vUv)));
  if (d < 0.01) discard;
  vec2 lp = vec2(dot(uLightDir, uCamRight), dot(uLightDir, uCamUp));
  float toward = lump(vUv + normalize(lp + 1e-5) * 0.3, vS.x);
  float lit = saturate(0.45 + (d - toward) * 0.8 + dot(vUv, normalize(lp + 1e-5)) * 0.3);
  float aloft = smoothstep(46.0, 72.0, length(vWorld - uCamPos));
  vec3 col = mix(mix(vec3(0.022, 0.022, 0.034), vec3(0.042, 0.027, 0.018), aloft),
    mix(vec3(0.27, 0.19, 0.14), vec3(0.3, 0.18, 0.1), aloft) * (0.8 + 0.5 * uGlow), lit * lit);
  col = mix(col, vec3(0.55, 0.2, 0.05), min(vS.w, 1.0) * saturate(0.6 - vUv.y) * 0.4);
  col += vec3(0.7, 0.33, 0.12) * uFlashP * aloft * (0.35 + 0.65 * lit);
  col += vec3(0.5, 0.25, 0.08) * aloft * pow(saturate(dot(normalize(vWorld - uCamPos), uLightDir)), 14.0) * (1.0 - 0.5 * d);
  col += blackbodyColor(1150.0 + 500.0 * min(vS.w, 2.0)) * max(vS.w - 0.9, 0.0) * d * d * d * 0.7;
  vec2 gq = vUv + curlT(vec3(vUv * 0.3 + vS.x * 3.0, vS.x * 7.0)).xy * 0.14;
  float grains = noiseT(vec3(gq * vec2(0.8, 1.2) + vS.x * 11.0, vS.x * 5.0)).a;
  float speck = noiseT(vec3(gq * 2.3 + vS.x * 17.0, vS.x * 13.0)).a;
  float clots = (0.15 + 1.75 * smoothstep(0.38, 0.72, grains)) * (0.4 + 1.2 * smoothstep(0.38, 0.68, speck));
  float wisps = 0.2 + 1.5 * smoothstep(0.36, 0.7, noiseT(vec3(gq * vec2(0.7, 0.9) + vS.x * 5.0, vS.x * 3.0)).b);
  float a = saturate(d * vS.y * mix(mix(clots, 0.8 * wisps, aloft), 0.3 + 0.65 * wisps, vLong.y));
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  a *= saturate((sd - length(vWorld - uCamPos)) / 0.8);
  o = vec4(col * a, a);
}`;

  const CHIP_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 aP;
layout(location = 3) in vec4 aT;
layout(location = 4) in vec4 aC;
uniform float uPix;
uniform vec3 uBH;
out vec2 vLocal;
flat out vec2 vLight;
flat out vec4 vCol;
flat out vec3 vShape;
flat out float vSeed;
out vec3 vWorld;
void main(){
  vec4 ch = uViewProj * vec4(aP.xyz, 1.0), ct = uViewProj * vec4(aT.xyz, 1.0);
  if (ch.w < 0.5 || ct.w < 0.5){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sh = (ch.xy / ch.w * 0.5 + 0.5) * uViewport, st = (ct.xy / ct.w * 0.5 + 0.5) * uViewport;
  float r = aP.w * uPix / ch.w, op = aT.w;
  if (r < 0.85){ op *= r / 0.85; r = 0.85; }
  vec2 d = sh - st; float len = length(d);
  vec2 ax = len > 1e-3 ? d / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  vec2 local = vec2(mix(-2.0 * r, len + 2.0 * r, aPos.x * 0.5 + 0.5), aPos.y * 2.0 * r);
  vec2 p = st + ax * local.x + ay * local.y;
  vSeed = fract(aP.w * 4373.17);
  vec4 cb = uViewProj * vec4(uBH, 1.0);
  vec2 ld = normalize((cb.xy / max(cb.w, 1.0) * 0.5 + 0.5) * uViewport - sh + 1e-3);
  vLight = vec2(dot(ld, ax), dot(ld, ay));
  vLocal = local; vCol = aC; vShape = vec3(r, len, op * (2.0 * r) / (2.0 * r + len * 0.35));
  vWorld = aP.xyz;
  gl_Position = vec4(p / uViewport * 2.0 - 1.0, 0.0, 1.0);
}`;
  const CHIP_FS = `
#include <common>
#include <noisetex>
#include <scenedepth>
flat in float vSeed;
in vec2 vLocal;
flat in vec2 vLight;
flat in vec4 vCol;
flat in vec3 vShape;
in vec3 vWorld;
out vec4 o;
void main(){
  if (vCol.a < -1.5){
    float len = max(vShape.y, 1.0), x = vLocal.x / len;
    float w = vShape.x * mix(0.7, 1.5, saturate(x));
    vec4 n = noiseT(vec3(x * 2.2 + vSeed * 13.0, vLocal.y / (vShape.x * 3.0) + vSeed * 3.0, vSeed * 7.0));
    vec4 m = noiseT(vec3(x * 5.5 + vSeed * 5.0, vLocal.y / (vShape.x * 1.6), vSeed * 3.0));
    float y = vLocal.y / w + ((n.g - 0.5) * 2.2 + (m.g - 0.5) * 1.0) * saturate(x + 0.25);
    float g = exp(-y * y * 2.4) * smoothstep(-0.02, 0.08, x) * (1.0 - smoothstep(0.45, 1.05, x + (n.r - 0.5) * 0.7));
    g *= 0.06 + 2.2 * smoothstep(0.48, 0.66, n.b * 0.6 + m.r * 0.4);
    vec3 col = mix(vCol.rgb, vCol.rgb * vec3(0.55, 0.2, 0.07), smoothstep(0.1, 0.8, x));
    o = vec4(col * g * vShape.z * (2.0 * vShape.x + 0.35 * vShape.y) / (2.0 * vShape.x), 0.0);
    return;
  }
  if (vCol.a < 0.0){
    vec2 u = vec2((vLocal.x - 0.5 * vShape.y) / (vShape.x + 0.25 * vShape.y), vLocal.y / vShape.x);
    float r = length(u);
    vec4 n = noiseT(vec3(u * 0.37 + vSeed * 7.0, r * 0.1 + vSeed));
    vec4 m = noiseT(vec3(u * 0.3 + (n.gb - 0.5) * 0.35 + vSeed * 3.0, vSeed * 5.0));
    float rr = r * (1.0 + 2.2 * (0.5 - n.b));
    float g = exp(-rr * rr * 1.5) * (0.1 + 1.9 * smoothstep(0.46, 0.72, m.r));
    g *= 1.0 - smoothstep(1.5, 1.95, r);
    o = vec4(mix(vCol.rgb * vec3(0.75, 0.34, 0.14), vCol.rgb, exp(-r * r * 3.5)) * g * vShape.z * (2.0 * vShape.x + 0.35 * vShape.y) / (2.0 * vShape.x), 0.0);
    return;
  }
  float dx = vLocal.x - clamp(vLocal.x, 0.0, vShape.y);
  if (vCol.a < 0.1){
    vec4 n = noiseT(vec3(vLocal / (vShape.x * 4.5) + vSeed * 7.0, vSeed * 3.0));
    float g = exp(-(dx * dx + vLocal.y * vLocal.y) / (vShape.x * vShape.x) * 1.3) * smoothstep(0.32, 0.68, n.b) * 1.7 * vShape.z;
    if (g < 0.003 || length(vWorld - uCamPos) > sceneDistance(gl_FragCoord.xy / uViewport)) discard;
    o = vec4(vCol.rgb * g, g * vCol.a * 9.0);
    return;
  }
  bool cold = vCol.a > 0.5;
  float taper = vShape.y > 0.5 ? mix(cold ? 0.85 : 0.18, 1.0, saturate(vLocal.x / vShape.y)) : 1.0;
  float wpx = vShape.x * taper, hold = max(wpx, 0.85);
  vec2 q = cold ? vec2((vLocal.x - 0.5 * vShape.y) / (hold + 0.5 * vShape.y), vLocal.y / hold) : vec2(dx, vLocal.y) / hold;
  float d = length(q);
  vec2 face = vec2(0.0);
  if (cold){
    d *= 0.62;
    for (int i = 0; i < 5; i++){
      float h = fract(vSeed * (7.31 + 3.17 * float(i)) + 0.37 * float(i));
      float an = vSeed * 43.0 + 1.2566 * float(i) + (h - 0.5) * 0.6;
      vec2 nf = vec2(cos(an), sin(an));
      float e = dot(q, nf) / (0.62 + 0.46 * fract(h * 13.7));
      if (e > d){ d = e; face = nf; }
    }
  }
  float a = (1.0 - (cold ? smoothstep(0.74, 1.08, d) : smoothstep(0.55, 1.15, d))) * vShape.z * (wpx / hold);
  if (!cold) a *= mix(1.0, 0.12 + 0.88 * sq(saturate(vLocal.x / max(vShape.y, 1e-3))), smoothstep(2.0, 7.0, vShape.y / hold)) * (1.0 + 0.45 * smoothstep(2.0, 7.0, vShape.y / hold));
  if (a < 0.004) discard;
  if (length(vWorld - uCamPos) > sceneDistance(gl_FragCoord.xy / uViewport)) discard;
  float shade = 1.0;
  if (cold){
    vec3 nn = normalize(vec3(face * smoothstep(0.2, 0.7, d) + q * 0.3, 0.7));
    shade = 0.2 + 1.2 * max(dot(nn, normalize(vec3(vLight, 0.15))), 0.0);
    shade *= 0.55 + 0.9 * noiseT(vec3(q * 0.22 + vSeed * 7.0, vSeed * 3.0)).b;
  }
  o = vec4((cold ? max(vCol.rgb * shade, vec3(0.012, 0.008, 0.0065)) : vCol.rgb * shade) * a, a * vCol.a);
}`;
  const GRAIN_VS = `
#include <camera>
#include <color>
#include <noisetex>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
uniform vec4 uPath[48];
uniform vec3 uOff, uHoleDir;
uniform float uHoleDist, uS, uOn, uPix;
out vec2 vLocal;
flat out vec2 vLight;
flat out vec4 vCol;
flat out vec3 vShape;
flat out float vSeed;
out vec3 vWorld;
vec4 pathAt(float u){
  float x = clamp((u + 0.3) / 1.32, 0.0, 1.0) * 47.0;
  int i = min(int(x), 46);
  return mix(uPath[i], uPath[i + 1], x - float(i));
}
vec3 place(float s, out float u, out vec3 outward){
  vec3 T0 = normalize(pathAt(aA.x + 0.02).xyz - pathAt(aA.x - 0.02).xyz);
  vec3 m1 = normalize(cross(T0, vec3(${NORMAL.join(',')}))), m2 = cross(m1, T0);
  vec3 from = pathAt(aA.x).xyz + (m1 * cos(aA.y) + m2 * sin(aA.y)) * aA.z * 0.42 - vec3(${P0.join(',')});
  float spread = clamp(dot(from, vec3(${tidalAxis(TD).join(',')})) / ${BODY_R.toFixed(2)}, -1.0, 1.0);
  float rush = aA.w * (1.0 - 0.35 * spread), x = ${RUSH} * rush * s;
  u = aA.x + ${V0.toFixed(6)} * s + (aA.x + ${CREEP}) * (exp(x) - 1.0 - x) + ${PULL} * rush * s * s;
  float du = u - aA.x;
  vec4 P = pathAt(u);
  P.xyz = vec3(${BH.join(',')}) + (P.xyz - vec3(${BH.join(',')})) * (1.0 + 0.2 * spread * smoothstep(0.0, 1.6, s));
  vec3 T = normalize(pathAt(u + 0.02).xyz - pathAt(u - 0.02).xyz);
  vec3 n1 = normalize(cross(T, vec3(${NORMAL.join(',')}))), n2 = cross(n1, T);
  float shrink = 1.0 - 0.72 * smoothstep(0.0, 0.55, du);
  float a = aA.y + aB.x * s;
  outward = n1 * cos(a) + n2 * sin(a);
  vec3 c = curlT(vec3(cos(aA.y) * aA.z * 0.09 + 0.13, sin(aA.y) * aA.z * 0.09, aA.x * 2.2 + s * 0.09));
  return P.xyz + outward * aA.z * shrink * (0.42 + 0.58 * (1.0 - exp(-3.0 * s))) + c * (0.35 + 1.5 * smoothstep(0.0, 0.45, du)) * (0.3 + shrink);
}
void main(){
  float u, ut;
  vec3 o, ot;
  vec3 head = place(uS, u, o);
  vec3 tail = place(max(uS - 0.012 - 0.026 * (1.0 - smoothstep(0.05, 0.19, aB.y)) - 0.05 * smoothstep(0.42, 0.78, u), 0.0), ut, ot);
  vec3 a = head - vec3(${EYE.join(',')});
  float d = length(a), ang = acos(clamp(dot(a, uHoleDir) / d, -1.0, 1.0));
  float vis = d > uHoleDist ? smoothstep(${(2.7 * RS).toFixed(2)} / uHoleDist, ${(4.2 * RS).toFixed(2)} / uHoleDist, ang) : 1.0;
  float op = uOn * vis * (1.0 - smoothstep(0.57, 0.77, u)) * step(-0.29, u) * mix(1.0, 0.12, smoothstep(1.7, 4.6, aA.z));
  op *= 1.0 - (1.0 - smoothstep(2.6, 3.3, ang * uHoleDist / ${RS.toFixed(2)})) * smoothstep(3.55, 4.15, uS);
  if (op < 0.02){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  head += uOff; tail += uOff;
  vec4 ch = uViewProj * vec4(head, 1.0), ct = uViewProj * vec4(tail, 1.0);
  if (ch.w < 0.5 || ct.w < 0.5){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float deep = smoothstep(0.42, 0.8, u), heat = deep * (0.45 + 0.55 * aB.z);
  vec3 L = normalize(vec3(${BH.join(',')}) + uOff - head);
  float lit = smoothstep(-0.6, 1.0, dot(o, L)) * smoothstep(0.25, 0.9, fract(aB.w * 7.31));
  float size = aB.y * (1.0 - 0.5 * smoothstep(0.45, 0.95, u)) * (1.0 - 0.25 * deep);
  float tone = fract(aB.w * 13.7);
  vec3 stone = tone < 0.38 ? vec3(0.52, 0.46, 0.46) : tone < 0.86 ? vec3(1.05, 0.78, 0.55) : vec3(1.2, 0.98, 0.76);
  vec3 col = stone * mix(vec3(0.02, 0.014, 0.012), vec3(0.19, 0.092, 0.038), lit * lit * lit) * (0.6 + 0.8 * fract(aB.w * 3.3))
    + blackbodyColor(1100.0 + 2100.0 * heat) * heat * heat * 2.1;
  float fwd = pow(saturate(dot(a / d, uHoleDir)), 26.0);
  col += vec3(0.22, 0.11, 0.04) * fwd * (1.0 - smoothstep(0.08, 0.22, size));
  op *= (0.55 + 0.7 * fract(aB.w * 5.31)) * mix(0.5, 1.0, smoothstep(0.05, 0.19, size));
  float onDisk = 1.0 - smoothstep(0.75, 1.15, length((a.xy / d - uHoleDir.xy) / vec2(0.36, 0.11)));
  op *= 1.0 - 0.8 * onDisk * (1.0 - deep);
  float occ = mix(1.0, 0.3, deep);
  if (aB.z > 0.82){
    col = mix(col, blackbodyColor(1350.0 + 1700.0 * heat) * (0.3 + 2.2 * heat * heat), deep);
    occ = mix(1.0, 0.15, deep); size *= 0.85;
  }
  vec2 sh = (ch.xy / ch.w * 0.5 + 0.5) * uViewport, st = (ct.xy / ct.w * 0.5 + 0.5) * uViewport;
  float r = size * uPix / ch.w;
  op *= smoothstep(0.1, 1.2, r);
  r = max(r, 0.8);
  vec2 dd = sh - st; float len = length(dd);
  vec2 ax = len > 1e-3 ? dd / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  vec2 local = vec2(mix(-2.0 * r, len + 2.0 * r, aPos.x * 0.5 + 0.5), aPos.y * 2.0 * r);
  vec2 p = st + ax * local.x + ay * local.y;
  vSeed = aB.w;
  vec4 cb = uViewProj * vec4(vec3(${BH.join(',')}) + uOff, 1.0);
  vec2 ld = normalize((cb.xy / max(cb.w, 1.0) * 0.5 + 0.5) * uViewport - sh + 1e-3);
  vLight = vec2(dot(ld, ax), dot(ld, ay));
  vLocal = local; vCol = vec4(col, occ); vShape = vec3(r, len, op * (2.0 * r) / (2.0 * r + len * 0.12));
  vWorld = head;
  gl_Position = vec4(p / uViewport * 2.0 - 1.0, 0.0, 1.0);
}`;

  const TEAR_VS = `
#include <camera>
#include <color>
#include <noisetex>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
uniform vec4 uPath[48];
uniform vec3 uOff, uHoleDir, uLead, uAxis;
uniform float uHoleDist, uTau, uTipU, uEndU, uPix;
out vec2 vLocal;
flat out vec2 vLight;
flat out vec4 vCol;
flat out vec3 vShape;
flat out float vSeed;
out vec3 vWorld;
vec4 pathAt(float u){
  float x = clamp((u + 0.3) / 1.32, 0.0, 1.0) * 47.0;
  int i = min(int(x), 46);
  return mix(uPath[i], uPath[i + 1], x - float(i));
}
vec3 place(float ph, float born, out float x, out vec3 side){
  x = ph * (0.38 + 0.62 * ph);
  float u = mix(uTipU, uEndU, x);
  vec3 T = normalize(pathAt(u + 0.015).xyz - pathAt(u - 0.015).xyz);
  vec3 n1 = normalize(cross(T, vec3(${NORMAL.join(',')}))), n2 = cross(n1, T);
  float keep = (1.0 - x) * (1.0 - x);
  float a = aA.z + born * 1.7 + x * 3.0;
  side = n1 * cos(a) + n2 * sin(a);
  float rim = ${BODY_R.toFixed(2)} * (0.08 + 0.5 * aB.w * aB.w), ra = aB.w * 41.7;
  vec3 face = (n1 * cos(ra) + n2 * sin(ra)) * rim + uAxis * rim * 0.55;
  vec3 sway = curlT(vec3(born * 0.23, 0.37, 0.53)) * 1.3 + curlT(vec3(born * 0.71 + 0.2, cos(aA.z) * aA.w * 0.12, sin(aA.z) * aA.w * 0.12)) * 0.7;
  float widen = (0.3 + 0.7 * smoothstep(0.0, 0.45, x)) * (1.0 - 0.6 * smoothstep(0.68, 1.0, x));
  return pathAt(u).xyz + vec3(0.0, ${BOW.toFixed(2)} * sin(PI * clamp((u - uTipU) / max(${(0.855).toFixed(3)} - uTipU, 0.1), 0.0, 1.0)), 0.0)
    + (uLead + face) * keep * keep + side * aA.w * widen
    + sway * smoothstep(0.04, 0.55, x) * (1.0 - 0.65 * smoothstep(0.7, 1.0, x));
}
void main(){
  float v = 0.48 + 0.34 * aA.y;
  float ph = fract(aA.x + uTau * v);
  float born = uTau - ph / v;
  float clot = smoothstep(0.43, 0.6, noiseT(vec3(born * 0.83, 0.13, 0.71)).b);
  float op = smoothstep(1.2, 1.9, born) * step(born, ${(TD + 0.1).toFixed(2)}) * (0.04 + 0.96 * clot);
  if (op < 0.02){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float x, xt;
  vec3 side, sdt;
  vec3 head = place(ph, born, x, side);
  float ember = step(0.42, fract(aB.z * 3.7));
  vec3 tail = place(max(ph - v / 210.0 - v * (0.028 + 0.03 * ember * fract(aB.y * 3.91)) * smoothstep(0.3, 0.75, x), 0.0), born, xt, sdt);
  vec3 a = head - vec3(${EYE.join(',')});
  float d = length(a), ang = acos(clamp(dot(a, uHoleDir) / d, -1.0, 1.0));
  if (d > uHoleDist) op *= smoothstep(${(2.7 * RS).toFixed(2)} / uHoleDist, ${(4.2 * RS).toFixed(2)} / uHoleDist, ang);
  op *= smoothstep(0.0, 0.03, ph) * (1.0 - smoothstep(0.42 + 0.1 * ember, 0.74, x));
  head += uOff; tail += uOff;
  vec4 ch = uViewProj * vec4(head, 1.0), ct = uViewProj * vec4(tail, 1.0);
  if (op < 0.01 || ch.w < 0.5 || ct.w < 0.5){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float heat = smoothstep(0.12, 0.6, x) * (0.6 + 0.4 * aB.z);
  vec3 L = normalize(vec3(${BH.join(',')}) + uOff - head);
  float lit = smoothstep(-0.7, 1.0, dot(side, L)) * (0.35 + 0.65 * fract(aB.y * 7.13));
  vec3 col = mix(vec3(0.05, 0.034, 0.028), vec3(0.3, 0.15, 0.064), lit * lit * lit) * (0.6 + 0.8 * aB.y)
    + blackbodyColor(1050.0 + 1500.0 * heat) * heat * heat * (0.5 + 1.5 * fract(aB.z * 9.7));
  float deep_ = 1.0 - smoothstep(19.0, 31.0, length(head - uOff - vec3(${BH.join(',')})));
  float glow_ = max(smoothstep(0.3, 0.6, x), deep_) * ember;
  col += blackbodyColor(1100.0 + 850.0 * glow_) * glow_ * glow_ * (0.4 + 1.3 * fract(aB.y * 5.7));
  float occ = 1.0 - 0.85 * smoothstep(0.1, 0.45, heat);
  float size = (0.008 + 0.06 * pow(aB.x, 4.0) + 0.3 * pow(aB.x, 12.0)) * (1.0 - 0.45 * smoothstep(0.5, 1.0, x)) * (1.0 - 0.7 * glow_) * (1.0 - 0.35 * smoothstep(0.2, 0.55, x));
  op *= 1.0 - 0.6 * glow_ * step(fract(aB.y * 9.13), 0.55);
  op *= 0.55 + 0.75 * fract(aB.w * 5.31);
  vec2 sh = (ch.xy / ch.w * 0.5 + 0.5) * uViewport, st = (ct.xy / ct.w * 0.5 + 0.5) * uViewport;
  float r = size * uPix / ch.w;
  if (r < 0.7){ op *= r / 0.7; r = 0.7; }
  vec2 dd = sh - st; float len = length(dd);
  vec2 ax = len > 1e-3 ? dd / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  vec2 local = vec2(mix(-2.0 * r, len + 2.0 * r, aPos.x * 0.5 + 0.5), aPos.y * 2.0 * r);
  vec2 p = st + ax * local.x + ay * local.y;
  vSeed = aB.y;
  vec4 cb = uViewProj * vec4(vec3(${BH.join(',')}) + uOff, 1.0);
  vec2 ld = normalize((cb.xy / max(cb.w, 1.0) * 0.5 + 0.5) * uViewport - sh + 1e-3);
  vLight = vec2(dot(ld, ax), dot(ld, ay));
  vLocal = local; vCol = vec4(col, occ); vShape = vec3(r, len, op * (2.0 * r) / (2.0 * r + len * 0.18));
  vWorld = head;
  gl_Position = vec4(p / uViewport * 2.0 - 1.0, 0.0, 1.0);
}`;

  const quadGeometry = () => ({
    positions: new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]),
    normals: new Float32Array(12),
    indices: new Uint16Array([0, 1, 2, 2, 1, 3]),
  });
  const NV = 10;
  const GRIT_UPDATE = `
uniform vec3 uVent[${NV}];
uniform vec3 uBH;
uniform float uT;
float env_(float t, float a, float b, float c, float d){ return smoothstep(a, b, t) * (1.0 - smoothstep(c, d, t)); }
float surge(float t){
  float u = mod(t, ${D.toFixed(1)});
  return max(env_(u, 1.2, 5.2, 8.4, 11.6), env_(u + ${D.toFixed(1)}, 1.2, 5.2, 8.4, 11.6));
}
vec3 path(vec4 hv, vec4 h2, vec3 base, float u){
  vec3 dir = normalize(uBH - base);
  float reach = 9.0 + 20.0 * hv.z * hv.z + 7.0 * (h2.x - 0.5);
  vec3 p = base + vec3((h2.x - 0.5) * 0.7, 0.0, (h2.y - 0.5) * 0.7);
  p += dir * reach * u * u * (0.45 + 0.55 * u) * (0.75 + 0.5 * h2.z);
  vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0))), up = cross(side, dir);
  float a = hv.y * TAU + floor(h2.y * 4.0) * 1.7 + (h2.z - 0.5) * 0.5;
  float wide = (0.3 + 0.9 * floor(h2.w * 3.0) / 3.0 + 0.25 * h2.w) * u;
  p += (side * sin(a) + up * cos(a)) * wide;
  return p;
}
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  vec4 h = vec4(u2f(pcg(uint(id) * 7u + 1u)), u2f(pcg(uint(id) * 7u + 2u)), u2f(pcg(uint(id) * 7u + 3u)), u2f(pcg(uint(id) * 7u + 4u)));
  vec4 h2 = vec4(u2f(pcg(uint(id) * 11u + 5u)), u2f(pcg(uint(id) * 11u + 6u)), u2f(pcg(uint(id) * 11u + 7u)), u2f(pcg(uint(id) * 11u + 8u)));
  int v = h.w < 0.8 ? int(h.x * 6.0) % 6 : int(h.x * ${NV}.0) % ${NV};
  float period = h.y < 0.5 ? 3.0 : 4.0;
  float u = fract(uT / period + h2.w + h.y);
  float born = uT - u * period;
  float gust = 0.55 + 0.45 * sin(TAU * born / ${D.toFixed(1)} * float(2 + v % 3) + float(v) * 2.4);
  float amount = (0.04 + 0.96 * surge(born)) * (0.2 + 0.8 * gust * gust);
  vec3 base = uVent[v];
  float uu = pow(u, 1.0 + h.w * 0.25);
  vec4 hv = vec4(u2f(pcg(uint(v) * 13u + 3u)), u2f(pcg(uint(v) * 13u + 5u)), u2f(pcg(uint(v) * 13u + 7u)), u2f(pcg(uint(v) * 13u + 9u)));
  pos = path(hv, h2, base, uu);
  vel = (path(hv, h2, base, min(uu + 0.02, 1.0)) - path(hv, h2, base, max(uu - 0.02, 0.0))) / (0.04 * period);
  age = 0.0; life = 1e6;
  data = vec4(u, step(h2.x * h2.x, amount), h2.z, h.w);
}`;
  const GRIT_LOOK = `
uniform float uGlow;
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = data.x;
  float fade = smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.62, 1.0, u)) * data.y;
  float big = pow(data.w, 5.0);
  size = 0.002 + 0.019 * big;
  stretch = 0.6 + 0.25 * u * (1.0 - big);
  alpha = fade * (0.42 + 0.4 * big) * (1.0 - smoothstep(2.5, 5.0, pos.y)) * (1.0 - smoothstep(18.0, 32.0, -pos.z));
  float ember = (1.0 - smoothstep(0.04, 0.34, u)) * step(0.45, data.z) * (1.0 - big);
  vec3 lit = mix(vec3(0.045, 0.036, 0.038), vec3(0.15, 0.085, 0.05), smoothstep(0.25, 0.9, u) * (0.25 + 0.75 * data.z));
  lit = mix(lit, mix(vec3(0.028, 0.022, 0.025), vec3(0.1, 0.056, 0.034), u), smoothstep(0.1, 0.4, big));
  color = lit * alpha * (0.7 + 0.6 * uGlow) + vec3(1.3, 0.36, 0.05) * ember * fade;
}`;

  function bhMatteGLSL() {
    return `
uniform sampler2D uBHShadow;
uniform vec3 uBHShadowMap;
float bhSunVis(vec3 p){
  vec2 uv = (p.xz - uBHShadowMap.xy) / max(uBHShadowMap.z, 1.0);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  vec2 h = textureLod(uBHShadow, uv, 0.0).xy;
  float soft = 0.45 + 0.05 * h.y;
  return smoothstep(h.x - soft, h.x + soft, p.y + 0.07);
}
vec3 bhMatte(vec3 n, vec3 v, vec3 l, vec3 albedo){
  float mu0 = max(dot(n, l), 0.0), mu = max(dot(n, v), mix(0.3, 0.15, smoothstep(0.6, 0.92, n.y)));
  return albedo / PI * (2.0 * mu0 / (mu0 + mu)) * (0.35 + 0.65 * saturate(0.5 + 0.5 * dot(l, v)));
}
float bhGrainOn = 1.0;
float bhGrainH(vec3 c){ return fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float bhGrainN(vec3 p){
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bhGrainH(i), bhGrainH(i + vec3(1, 0, 0)), f.x), mix(bhGrainH(i + vec3(0, 1, 0)), bhGrainH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(bhGrainH(i + vec3(0, 0, 1)), bhGrainH(i + vec3(1, 0, 1)), f.x), mix(bhGrainH(i + vec3(0, 1, 1)), bhGrainH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 bhGroundLight(Surface s, vec3 p, vec3 v, float shadow){
  float lit = shadow * bhSunVis(p) * gFxShade;
  float dist_ = length(p - uCamPos);
  float close_ = bhGrainOn * (1.0 - smoothstep(24.0, 44.0, dist_))
    * smoothstep(2.0, 4.5, abs(p.x + 1.9 + 0.055 * p.z - 1.5 * sin(0.17 * p.z + 0.6) - 0.7 * sin(0.43 * p.z + 2.1) - 0.25 * sin(1.3 * p.z)));
  if (close_ > 0.0){
    float g_ = 0.6 * (bhGrainN(p * 2.1) - 0.5) + 0.5 * (bhGrainN(p * 5.3 + 4.1) - 0.5)
      + 0.35 * (bhGrainN(p * 13.0 + 2.3) - 0.5) * (1.0 - smoothstep(11.0, 19.0, dist_));
    s.albedo *= 1.0 + close_ * 0.62 * g_;
  }
#ifdef BH_GEOM_N
  vec3 en = dot(bhGeomN, bhGeomN) > 0.5 ? bhGeomN : s.n;
#else
  vec3 en = s.n;
#endif
  float soft_ = mix(1.0, 0.3 + 0.7 * smoothstep(0.03, 0.5, min(dot(en, v), dot(s.n, v))), smoothstep(13.0, 34.0, length(p - uCamPos)) * (1.0 - 0.2 * smoothstep(0.88, 0.98, en.y)));
  float near_ = 1.0 - smoothstep(20.0, 60.0, length(p - uCamPos));
  vec3 col = bhMatte(s.n, v, uWSunDir, s.albedo) * uWSunColor * (2.55 + 1.7 * near_) * mix(1.0, s.ao, 0.35) * lit * soft_
    + s.albedo * mix(uWAmbGround, uWAmbSky, s.n.y * 0.5 + 0.5) * (1.0 + 0.45 * near_) * s.ao
    + s.albedo * mix(vec3(0.036, 0.046, 0.082), vec3(0.097, 0.11, 0.167), near_) * max(dot(s.n, vec3(-0.62, 0.48, 0.62)), 0.0) * s.ao;
  col += s.albedo * uWSunColor * vec3(0.052, 0.045, 0.04) * sq(saturate((dot(s.n, uWSunDir) + 0.7) / 1.7)) * s.ao * (0.4 + 0.6 * lit);
  col += s.albedo * vec3(0.07, 0.042, 0.022) * saturate(1.0 - s.n.y) * exp(-max(p.y, 0.0) / 18.0) * s.ao;
  for (int i = 0; i < 8; i++){
    vec4 C = uWPointCol[i];
    if (C.r + C.g + C.b <= 0.0) continue;
    vec3 L = uWPointPos[i].xyz - p; float d2 = dot(L, L) + sq(uWPointPos[i].w) + 1e-4;
    float farSky = step(2500.0, d2) * step(L.z, -0.6 * sqrt(d2));
    col += bhMatte(s.n, v, normalize(L), s.albedo) * C.rgb / d2 * mix(1.0, s.ao, 0.5) * mix(1.0, lit, farSky);
  }
  vec3 away = p - uCamPos; float dist = length(away); away /= max(dist, 1e-3);
  float edge = pow(1.0 - saturate(dot(en, v)), 5.0) * saturate(dot(en, uWSunDir) + 0.08) * (1.0 - smoothstep(0.72, 0.97, en.y));
  col += uWSunColor * vec3(0.0105, 0.0068, 0.003) * edge * smoothstep(18.0, 50.0, dist) * lit;
  col += s.albedo * vec3(0.075, 0.052, 0.052) * smoothstep(22.0, 70.0, dist) * saturate(1.0 - 0.6 * s.n.y) * s.ao;
  float veil = (1.0 - exp(-max(dist - 45.0, 0.0) / 130.0)) * (0.3 + 0.7 * exp(-max(p.y, 0.0) / 12.0));
  float fwd = pow(saturate(dot(away, uWSunDir)), 5.0);
  return mix(col, vec3(0.03, 0.027, 0.062) + vec3(0.145, 0.07, 0.024) * fwd * (uWSunColor.r / 4.1), veil * 0.2);
}
`;
  }

  const riftX = (z) => -1.9 - 0.055 * z + 1.5 * Math.sin(0.17 * z + 0.6) + 0.7 * Math.sin(0.43 * z + 2.1) + 0.25 * Math.sin(1.3 * z);
  const riftWb = (z) => 0.34 + 1.25 * (1 - smoothstep(-14, 12, z)) + 1.3 * (1 - smoothstep(-50, -12, z));
  const RIFT = `
float riftXg(float z){ return -1.9 - 0.055 * z + 1.5 * sin(0.17 * z + 0.6) + 0.7 * sin(0.43 * z + 2.1) + 0.25 * sin(1.3 * z); }
float riftWb(float z){ return 0.34 + 1.25 * (1.0 - smoothstep(-14.0, 12.0, z)) + 1.3 * (1.0 - smoothstep(-50.0, -12.0, z)); }
float riftD(vec2 p){ return abs(p.x - riftXg(p.y)) + 0.34 * tfbm(p * 0.85, 4); }
float riftW(vec2 p){ return riftWb(p.y) * (0.55 + 0.9 * saturate(0.5 + tfbm(vec2(p.y * 0.21, 5.0), 3))) * (1.0 - 0.72 * smoothstep(48.0, 130.0, -p.y)); }
float riftOn(vec2 p){ return (1.0 - smoothstep(11.0, 18.0, p.y)) * smoothstep(-215.0, -150.0, p.y); }
`;

  const CRATERS = [
    [-10.5, -15.5, 4.8, 1.35, 1.75], [12.8, -21, 5.6, 1.6, 2.0], [12.5, -46, 6.8, 1.8, 2.4], [-27, -44, 6.2, 1.7, 1.6],
    [7.8, 1.6, 1.8, 0.5, 0.26], [-7, -31, 2.4, 0.75, 0.6], [-13, -54, 3.4, 1.0, 1.0], [-16.5, 6, 2.6, 0.6, 0.3], [30, -10, 4.0, 1.0, 0.6], [29, -61, 5.0, 1.4, 1.3],
    [4, -72, 9.0, 1.9, 2.0], [-34, -68, 7.0, 1.6, 1.8],
  ];
  const g4 = (q) => `vec4(${q.map((v) => v.toFixed(3)).join(', ')})`;
  const CRATER_GLSL = `
const int NCR = ${CRATERS.length};
const vec4 CR[NCR] = vec4[NCR](${CRATERS.map((c) => g4(c.slice(0, 4))).join(', ')});
const float CRIM[NCR] = float[NCR](${CRATERS.map((c) => c[4].toFixed(3)).join(', ')});
float craterX(vec2 p, int i){
  float s = float(i) * 7.3;
  return length(p - CR[i].xy) / CR[i].z * (1.0 + 0.1 * tfbm(p * 0.4 + s, 4) + 0.018 * tfbm(p * 1.3 + s, 3));
}
float craterBroken(vec2 p, int i){ return smoothstep(-0.18, 0.3, tfbm(p * 0.55 + float(i) * 22.6, 3) + 0.08); }
vec3 crater1(vec2 p, vec2 c, float R, float deep){
  float d = length(p - c) / R;
  if (d > 1.9) return vec3(0.0);
  d *= 1.0 + 0.11 * tnoised(p * (1.6 / R) + c * 0.37).x + 0.04 * tnoised(p * (5.0 / R) + c).x;
  float rim = exp(-sq((d - 1.07) / (d < 1.07 ? 0.13 : 0.24)));
  rim *= 0.4 + 0.75 * smoothstep(-0.3, 0.35, tnoised(p * (0.9 / R) + c * 1.7).x);
  float fl = 1.0 - smoothstep(0.42, 1.02, d);
  return vec3(R * deep * (0.82 * rim - fl), fl, rim);
}
vec3 craterField(vec2 p){
  vec3 sum = vec3(0.0);
  vec2 i = floor(p / 23.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 cell = i + vec2(x, y);
    vec3 r = hashI3(ivec3(ivec2(cell), 17));
    vec2 c = (cell + 0.2 + 0.6 * r.xy) * 23.0;
    if (c.y > -50.0 && c.y < 30.0 && abs(c.x) < 46.0) continue;
    sum += crater1(p, c, mix(3.5, 12.0, r.z * r.z), 0.14);
  }
  i = floor(p / 8.5);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 cell = i + vec2(x, y);
    vec3 r = hashI3(ivec3(ivec2(cell), 41));
    if (r.z < 0.62) continue;
    vec2 c = (cell + 0.2 + 0.6 * r.xy) * 8.5;
    if (c.y > -9.0 && abs(c.x) < 15.0) continue;
    float q = fract(r.z * 37.0);
    sum += crater1(p, c, 0.7 + 2.0 * q * q, 0.14);
  }
  return sum;
}
`;

  const FISSURES = (() => {
    const R = FX.rng(5151), segs = [];
    const roots = [7.5, 3.5, 0.2, -3.5, -7.5, -12, -17, -23, -30, -37];
    const walk = (x, z, dx, dz, w, n) => {
      for (let j = 0; j < n; j++) {
        const turn = (R() - 0.5) * 1.35, c = Math.cos(turn), s = Math.sin(turn);
        [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
        const len = 0.45 + R() * 0.95, x1 = x + dx * len, z1 = z + dz * len;
        segs.push([x, z, x1, z1, w * (1 - j / n), w * (1 - (j + 1) / n)]);
        if (j > 0 && R() < 0.2) walk(x1, z1, -dz * (R() < 0.5 ? 1 : -1), dx, w * 0.45, 2);
        x = x1; z = z1;
      }
    };
    roots.forEach((z0, i) => {
      const z = z0 + (R() - 0.5) * 2, side = i % 2 ? 1 : -1;
      const a = (R() - 0.5) * 1.3;
      walk(riftX(z) + side * riftWb(z) * 0.55, z, side * Math.cos(a), Math.sin(a), 0.14 + 0.05 * R(), 4 + Math.floor(R() * 3));
    });
    return segs;
  })();
  const FISSURE_GLSL = `
const int NFS = ${FISSURES.length};
const vec4 FSEG[NFS] = vec4[NFS](${FISSURES.map((s) => g4(s.slice(0, 4))).join(', ')});
const vec2 FWID[NFS] = vec2[NFS](${FISSURES.map((s) => `vec2(${s[4].toFixed(3)}, ${s[5].toFixed(3)})`).join(', ')});
vec2 fissureAt(vec2 p){
  if (p.y > 14.0 || p.y < -44.0 || abs(p.x - riftXg(p.y)) > 9.0) return vec2(0.0);
  vec2 q = p + 0.17 * vec2(tfbm(p * 1.7 + 3.0, 3), tfbm(p * 1.7 + 8.0, 3));
  float core = 0.0, lip = 0.0;
  for (int i = 0; i < NFS; i++){
    vec2 a = FSEG[i].xy, ab = FSEG[i].zw - a;
    float h = saturate(dot(q - a, ab) / max(dot(ab, ab), 1e-4));
    float d = length(q - a - ab * h) - mix(FWID[i].x, FWID[i].y, h);
    core = max(core, 1.0 - smoothstep(-0.03, 0.015, d));
    lip = max(lip, 1.0 - smoothstep(0.0, 0.24, d));
  }
  return vec2(core, lip);
}
`;

  const HEIGHT = `
${RIFT}
${CRATER_GLSL}
${FISSURE_GLSL}
float bhBlocks(vec2 p){
  vec2 i = floor(p), f = fract(p), o1 = vec2(0.0);
  float d1 = 8.0, d2 = 8.0; vec3 r1 = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec3 r = hashI3(ivec3(ivec2(i) + ivec2(x, y), 57));
    vec2 o = vec2(x, y) + 0.12 + 0.76 * r.xy - f;
    float d = dot(o, o);
    if (d < d1){ d2 = d1; d1 = d; r1 = r; o1 = o; } else if (d < d2) d2 = d;
  }
  if (r1.z < 0.3) return 0.0;
  float a = r1.z * 40.0;
  float top = 0.25 + 0.75 * fract(r1.z * 13.0) - 0.9 * dot(o1, vec2(cos(a), sin(a)));
  return max(top, 0.0) * smoothstep(0.02, 0.14, sqrt(d2) - sqrt(d1));
}
float craters(vec2 p){
  float h = craterField(p).x;
  for (int i = 0; i < NCR; i++){
    vec4 c = CR[i];
    if (length(p - c.xy) > c.z * 2.4) continue;
    float x = craterX(p, i), rim = CRIM[i], s = float(i) * 7.3;
    float brk = craterBroken(p, i);
    float in_ = saturate((x - 0.55) / 0.53);
    h += -c.w * (1.0 - smoothstep(0.45, 1.05, x));
    float crest = x < 1.08 ? in_ * in_ * (3.0 - 2.0 * in_) : 0.62 * exp(-sq((x - 1.08) / 0.17)) + 0.38 / (1.0 + sq((x - 1.08) * 4.0));
    h += rim * 1.0 * crest * (0.7 + 0.4 * brk);
    float rubble = exp(-sq((x - 1.18) / 0.3)) * (0.45 + 0.55 * brk);
    if (rubble > 0.02){
      vec2 bq = p + 0.35 * vec2(tnoised(p * 0.9 + s).x, tnoised(p * 0.9 + s + 4.0).x);
      h += rubble * min(rim, 1.3) * (0.22 * bhBlocks(bq * 0.9 + s) + 0.13 * bhBlocks(bq * 2.3 + s * 3.0));
    }
    h += c.w * 0.05 * tfbm(p * 1.1 + s, 3) * (1.0 - smoothstep(0.5, 0.9, x));
    if (c.z > 4.4) h += c.w * 0.4 * exp(-sq(x / 0.17)) * (0.75 + 0.7 * tfbm(p * 0.9 + s, 3));
  }
  return h;
}
float pocks(vec2 p){
  vec2 q = p / 2.7, i = floor(q), f = fract(q);
  float h = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec3 r = hashI3(ivec3(ivec2(i) + ivec2(x, y), 91));
    if (r.z < 0.83) continue;
    vec2 d = vec2(x, y) + r.xy - f;
    float R = 0.05 + 0.2 * fract(r.z * 23.0) * fract(r.z * 23.0);
    float l = length(d * vec2(1.0, 0.8 + 0.4 * r.y)) * (1.0 + 0.45 * tnoised(p * 2.1).x) / R;
    float lip = smoothstep(-0.25, 0.25, tnoised(p * 3.3 + 7.0).x);
    h += R * 1.9 * (0.35 + 0.65 * fract(r.z * 71.0)) * (-0.36 * (1.0 - smoothstep(0.05, 1.05, l)) + 0.11 * exp(-sq((l - 1.15) / 0.3)) * lip);
  }
  return h;
}
float bhMassif(vec2 p, float h, vec2 c, vec2 axes, float turn, float top, float rag, float ledge, float lead){
  vec2 q = p - c;
  if (dot(q, q) > sq(max(axes.x, axes.y) * 2.4)) return h;
  q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q;
  vec2 wp = p + 12.0 * vec2(tnoised(p * 0.04 + 3.0).x, tnoised(p * 0.04 + 8.0).x);
  float d = length(q / axes) + 0.3 * tfbm(wp * 0.045 + 3.0, 4);
  if (d > 2.0) return h;
  float env = 1.0 - smoothstep(0.1, 1.5, d);
  vec2 rad = normalize(q / axes + 1e-5);
  float gull = tridge(rad * 4.6 + vec2(d * 0.9) + c * 0.11 + 1.1 * vec2(tnoised(p * 0.045 + 13.0).x, tnoised(p * 0.045 + 27.0).x), 4);
  float crag = tridge(wp * 0.048 + c * 0.01, 4);
  crag -= 0.75 * sq(max(crag - 0.6, 0.0));
  vec2 qs = (q / axes - vec2(-0.22, 0.05)) * 2.4;
  float m = top * (pow(env, 1.3) * (0.42 + 0.95 * rag * crag + lead * exp(-dot(qs, qs))) + 0.2 * (gull - 0.52) * smoothstep(0.0, 0.45, env)
    + 0.11 * pow(saturate((1.9 - d) / 0.9), 1.6));
  float bed = 2.4 + 1.2 * tnoised(p * 0.023 + 5.0).x;
  float lv = m / bed + 0.6 * tnoised(p * 0.05).x;
  m = mix(m, m + bed * (smoothstep(0.35, 0.8, fract(lv)) - fract(lv)), ledge * smoothstep(0.05, 0.3, env));
  return max(h, min(h, 3.0) + max(m, 0.0));
}
float fxHeight(vec2 p){
  float ring = tstage(p, 30.0, 140.0);
  float open_ = tstage(p, 5.0, 18.0);
  float h = 0.42 * tfbm(p * 0.11, 5) + 0.028 * tfbm(p * 0.85, 4);
  h += craters(p) + pocks(p);
  float m = terode(p * 0.045 + 5.0, 6) * 3.2;
  h += (floor(m) + smoothstep(0.62, 0.86, fract(m))) * 0.17 * open_ * (1.0 + 0.6 * smoothstep(14.0, 30.0, -p.y) * (1.0 - smoothstep(34.0, 52.0, -p.y))) * (1.0 - 0.55 * smoothstep(48.0, 80.0, -p.y));
  float d = riftD(p), w = riftW(p);
  h -= 2.5 * (1.0 - smoothstep(w * 0.62, w * 1.02, d)) * riftOn(p);
  h += 0.3 * exp(-sq((d - w - 0.3) / 0.45)) * (0.25 + 0.7 * tridge(p * 0.6, 3)) * riftOn(p);
  float lip = exp(-sq((d - w - 0.15) / 0.55)) * riftOn(p);
  if (lip > 0.02){
    vec2 bq = p + 0.3 * vec2(tnoised(p * 1.3).x, tnoised(p * 1.3 + 5.0).x);
    h += lip * (0.34 * bhBlocks(bq * 1.15) + 0.16 * bhBlocks(bq * 2.9 + 7.0) - 0.12);
  }
  h -= 0.24 * fissureAt(p).x * smoothstep(0.0, 0.3, d - w);
  float plain = smoothstep(24.0, 42.0, length(p - vec2(0.0, -8.0))) * (1.0 - smoothstep(100.0, 130.0, -p.y));
  if (plain > 0.0){
    vec2 wp = p + 11.0 * vec2(tnoised(p * 0.031).x, tnoised(p * 0.031 + 7.1).x);
    float wr = tridge(wp * 0.042 + 11.0, 5);
    float scarp = terode(p * 0.07 + 21.0, 4);
    float aside = mix(0.3, 1.0, smoothstep(8.0, 45.0, abs(p.x - 5.0)));
    h += plain * aside * (2.6 * smoothstep(0.52, 0.96, wr) * (0.65 + 0.7 * scarp) + 0.9 * smoothstep(0.42, 0.62, scarp));
  }
  float mount = ring * ring * smoothstep(40.0, 150.0, abs(p.x) + 30.0 + 20.0 * step(0.0, p.y));
  float crest_ = tridge(p * 0.012 + 2.0, 5);
  crest_ -= 0.6 * sq(max(crest_ - 0.6, 0.0));
  h += mount * (4.0 + 26.0 * crest_ + 7.0 * (terode(p * 0.055 + 9.0, 4) - 0.35));
  float back = smoothstep(105.0, 150.0, -p.y) * (1.0 - smoothstep(200.0, 240.0, -p.y)) * (0.55 + 0.45 * smoothstep(8.0, 45.0, abs(p.x - 5.0)));
  h += back * (15.0 * tridge(p * 0.03 + 4.0, 5) + 5.0 * (terode(p * 0.085 + 3.0, 4) - 0.4));
  h = bhMassif(p, h, vec2(-98.0, -156.0), vec2(54.0, 30.0), 0.3, 33.0, 1.0, 0.25, 0.12);
  h = bhMassif(p, h, vec2(118.0, -186.0), vec2(34.0, 24.0), -0.55, 25.0, 0.55, 0.5, 0.42);
  h = bhMassif(p, h, vec2(80.0, -150.0), vec2(20.0, 16.0), 0.9, 11.0, 0.85, 0.5, 0.0);
  return h;
}`;

  const DISPLACE = `
uniform float uHeave;
${VHASH}
float fxDisplace(vec2 p){
  if (p.y > 17.0 || p.y < -62.0 || uHeave <= 0.0) return 0.0;
  float x = p.x - (-1.9 - 0.055 * p.y + 1.5 * sin(0.17 * p.y + 0.6) + 0.7 * sin(0.43 * p.y + 2.1) + 0.25 * sin(1.3 * p.y));
  float ax = abs(x), side = x < 0.0 ? 0.0 : 1.0;
  float w = 0.34 + 1.25 * (1.0 - smoothstep(-14.0, 12.0, p.y)) + 1.3 * (1.0 - smoothstep(-50.0, -12.0, p.y));
  if (ax > w * 1.3 + 6.0) return 0.0;
  float on = (1.0 - smoothstep(10.0, 17.0, p.y)) * smoothstep(-62.0, -42.0, p.y) * (1.0 - 0.55 * smoothstep(-12.0, 3.0, p.y));
  float seg = p.y / 2.7 + side * 0.41 + 0.13 * sin(ax * 1.9 + p.y);
  int id = int(floor(seg)), sd = int(side);
  float r1 = vhash(ivec3(id, sd, 1), 977), r2 = vhash(ivec3(id, sd, 2), 977);
  float lip = w * 1.3 + 0.35;
  float hinge = lip + 2.4 + 2.8 * r2;
  float t = saturate((hinge - ax) / (hinge - lip - 0.7));
  float f = fract(seg);
  float gap = smoothstep(0.0, 0.07, min(f, 1.0 - f));
  float brokenEdge = 0.65 * smoothstep(lip - 0.08, lip + 0.1, ax) + 0.35 * smoothstep(lip + 0.36, lip + 0.48, ax);
  float up = uHeave * (0.12 + 0.44 * r1 * r1) * t * gap * brokenEdge;
  float gape = uHeave * 0.9 * smoothstep(w * 0.7, w * 1.05, ax) * (1.0 - smoothstep(lip - 0.3, lip + 0.12, ax));
  return (up - gape) * on;
}`;
  const heaveAt = (x, z, heave) => {
    if (z > 17 || z < -62 || heave <= 0) return 0;
    const dx = x - riftX(z), ax = Math.abs(dx), side = dx < 0 ? 0 : 1, w = riftWb(z);
    if (ax > w * 1.3 + 6.0) return 0;
    const on = (1 - smoothstep(10, 17, z)) * smoothstep(-62, -42, z) * (1 - 0.55 * smoothstep(-12, 3, z));
    const seg = z / 2.7 + side * 0.41 + 0.13 * Math.sin(ax * 1.9 + z), id = Math.floor(seg);
    const r1 = hash3(id, side, 1, 977), r2 = hash3(id, side, 2, 977), lip = w * 1.3 + 0.35, hinge = lip + 2.4 + 2.8 * r2;
    const t = sat((hinge - ax) / (hinge - lip - 0.7)), f = seg - id;
    const up = heave * (0.12 + 0.44 * r1 * r1) * t * smoothstep(0.0, 0.07, Math.min(f, 1 - f))
      * (0.65 * smoothstep(lip - 0.08, lip + 0.1, ax) + 0.35 * smoothstep(lip + 0.36, lip + 0.48, ax));
    const gape = heave * 0.9 * smoothstep(w * 0.7, w * 1.05, ax) * (1 - smoothstep(lip - 0.3, lip + 0.12, ax));
    return (up - gape) * on;
  };

  const GROUND_SPLAT = `
Surface bhTriplanar(int m, vec3 p, vec3 ng, float scale, vec3 dpdx, vec3 dpdy){
  float k = 1.0 / (uMatInfo[m].x * scale);
  vec3 w = pow(abs(ng), vec3(6.0)); w /= w.x + w.y + w.z;
  w = max(w - 0.02, 0.0); w /= w.x + w.y + w.z;
  float sx = ng.x < 0.0 ? -1.0 : 1.0, sz = ng.z < 0.0 ? 1.0 : -1.0;
  Surface r = Surface(vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0, 0.0);
  if (w.x > 0.0){
    Surface s = fxTile(m, vec2(p.z * sx, p.y) * k, vec2(dpdx.z * sx, dpdx.y) * k, vec2(dpdy.z * sx, dpdy.y) * k);
    r.albedo += s.albedo * w.x; r.height += s.height * w.x; r.rough += s.rough * w.x; r.ao += s.ao * w.x; r.metal += s.metal * w.x;
    r.n += vec3(s.n.z * ng.x, s.n.y + ng.y, s.n.x * sx + ng.z) * w.x;
  }
  if (w.y > 0.0){
    Surface s = fxTile(m, p.xz * k, dpdx.xz * k, dpdy.xz * k);
    r.albedo += s.albedo * w.y; r.height += s.height * w.y; r.rough += s.rough * w.y; r.ao += s.ao * w.y; r.metal += s.metal * w.y;
    r.n += vec3(s.n.x + ng.x, s.n.z * ng.y, s.n.y + ng.z) * w.y;
  }
  if (w.z > 0.0){
    Surface s = fxTile(m, vec2(p.x * sz + 0.37 / k, p.y) * k, vec2(dpdx.x * sz, dpdx.y) * k, vec2(dpdy.x * sz, dpdy.y) * k);
    r.albedo += s.albedo * w.z; r.height += s.height * w.z; r.rough += s.rough * w.z; r.ao += s.ao * w.z; r.metal += s.metal * w.z;
    r.n += vec3(s.n.x * sz + ng.x, s.n.y + ng.y, s.n.z * ng.z) * w.z;
  }
  r.n = normalize(r.n);
  return r;
}
Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
  Surface s = fxGround(LAYER_BASE, p, ng, uTScale.x, dpdx, dpdy);
  float flatness = smoothstep(uTCliff.x, uTCliff.y, ng.y + 0.09 * gfbm(p * 0.8, 3));
  if (flatness < 0.999) s = fxBlend(bhTriplanar(LAYER_CLIFF, p, ng, uTScale.z, dpdx, dpdy), s, flatness);
  return s;
}
`;

  const GROUND_MOD = `
#include <terrainnoise>
#include <noisetex>
#define BH_GEOM_N
vec3 bhGeomN = vec3(0.0);
uniform float uTime, uSurge;
uniform vec4 uFloat[11];
uniform float uFloatH[11];
${RIFT}
${CRATER_GLSL}
${FISSURE_GLSL}
vec4 bhPlates(vec2 q){
  vec2 g = q * vec2(1.6, 4.0 / 6.0), i = floor(g), f = fract(g), c1 = vec2(0.0);
  float d1 = 8.0, d2 = 8.0; vec3 h1 = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec3 h = hashI3(ivec3(int(i.x) + x, int(mod(i.y + float(y), 4.0)), 131));
    vec2 o = vec2(x, y) + 0.1 + 0.8 * h.xy - f;
    float d = dot(o, o);
    if (d < d1){ d2 = d1; d1 = d; c1 = o; h1 = h; } else if (d < d2) d2 = d;
  }
  float a = h1.z * 37.0;
  return vec4(sqrt(d2) - sqrt(d1), dot(-c1, vec2(cos(a), sin(a))), step(h1.z, 0.15), fract(h1.z * 11.0));
}
vec4 bhFacet(vec3 p){
  vec3 i = floor(p - 0.5), f = p - i, h1 = vec3(0.5);
  float d1 = 8.0, d2 = 8.0;
  for (int z = 0; z < 2; z++) for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++){
    vec3 h = hashI3(ivec3(i) + ivec3(x, y, z));
    vec3 o = vec3(x, y, z) + 0.15 + 0.7 * h - f;
    float d = dot(o, o);
    if (d < d1){ d2 = d1; d1 = d; h1 = h; } else if (d < d2) d2 = d;
  }
  return vec4(fract(h1 * 7.31) * 2.0 - 1.0, sqrt(d2) - sqrt(d1));
}
void fxGroundMod(inout Surface s, vec3 p, vec3 n, inout vec3 emission){
  bhGeomN = n;
  s.n = normalize(mix(s.n, n, max(0.55 * smoothstep(45.0, 120.0, length(p - uCamPos)), 0.55 * smoothstep(0.84, 0.97, n.y) * mix(0.45, 1.0, smoothstep(20.0, 42.0, length(p - uCamPos))))));
  vec2 q0 = p.xz * 0.034 + 0.75 * vec2(tfbm(p.xz * 0.075, 3), tfbm(p.xz * 0.075 + 11.0, 3));
  float maria = smoothstep(0.0, 0.14, tfbm(q0 + 4.0, 5));
  s.albedo *= mix(vec3(1.1, 1.09, 1.1), vec3(0.5, 0.53, 0.63), maria);
  vec2 dir = normalize(vec2(5.0, -82.0)), perp = vec2(-dir.y, dir.x);
  float al = dot(p.xz, dir), ac = dot(p.xz, perp), wig = tfbm(p.xz * 0.12, 3);
  float streak = smoothstep(0.1, 0.42, tfbm(vec2(ac * 0.36 + wig * 0.9, al * 0.03), 4)) * smoothstep(-0.1, 0.22, tfbm(p.xz * 0.05 + 7.0, 3));
  s.albedo *= 1.0 + streak * vec3(0.5, 0.55, 0.62) * smoothstep(0.84, 0.95, n.y);
  s.albedo *= 1.0 + 0.22 * gfbm(vec3(p.xz * 1.25, 8.0), 4);
  s.albedo *= 1.0 + 0.34 * gfbm(vec3(p.xz * 0.23 + 3.0, 1.0), 4) * smoothstep(0.8, 0.95, n.y);
  for (int i = 0; i < NCR; i++){
    if (length(p.xz - CR[i].xy) > CR[i].z * 2.2) continue;
    float x = craterX(p.xz, i);
    float brk = craterBroken(p.xz, i);
    vec2 rel = p.xz - CR[i].xy;
    float ang = atan(rel.y, rel.x);
    s.albedo *= 1.0 - 0.5 * (1.0 - smoothstep(0.45, 0.82, x));
    float slide = smoothstep(-0.2, 0.3, gfbm(vec3(ang * 9.0, x * 2.0, float(i) * 3.1), 3));
    s.albedo *= 1.0 + 0.45 * smoothstep(0.68, 0.9, x) * (1.0 - smoothstep(1.02, 1.14, x)) * (0.25 + 0.75 * slide);
    s.albedo *= 1.0 + 0.3 * exp(-sq((x - 1.1) / 0.13)) * brk * brk * smoothstep(0.8, 0.95, n.y);
    float ray = smoothstep(0.02, 0.34, gfbm(vec3(cos(ang) * 5.0, sin(ang) * 5.0, float(i) * 1.7), 4)) * (0.6 + 0.8 * gfbm(vec3(p.xz * 1.6, float(i)), 3));
    s.albedo *= 1.0 + 0.85 * max(ray, 0.0) * exp(-max(x - 1.15, 0.0) * 1.7) * smoothstep(1.05, 1.3, x);
  }
  vec3 cf = craterField(p.xz);
  s.albedo *= (1.0 - 0.3 * saturate(cf.y)) * (1.0 + 0.55 * saturate(cf.z) * smoothstep(-0.15, 0.25, tfbm(p.xz * 0.7 + 5.0, 3)));
  s.rough = max(s.rough, 0.92);
  s.albedo *= mix(0.72, 1.0, smoothstep(0.5, 0.86, n.y));
  vec3 dpx = dFdx(p), dpy = dFdy(p);
  float slope = 1.0 - smoothstep(0.7, 0.95, n.y);
  float dist = length(p - uCamPos);
  if (slope > 0.001){
    float far = smoothstep(24.0, 48.0, dist);
    vec3 squash = vec3(1.0, mix(1.0, 0.62, far), 1.0);
    vec3 qa = p * mix(0.16, 0.055, far) * squash, qb = p * mix(0.55, 0.17, far) * squash;
    vec3 g = vec3(0.0);
    const float e = 0.018;
    float ra = abs(noiseT(qa).b - 0.5), rb = abs(noiseT(qb).b - 0.5);
    g += vec3(abs(noiseT(qa + vec3(e, 0, 0)).b - 0.5) - ra, abs(noiseT(qa + vec3(0, e, 0)).b - 0.5) - ra, abs(noiseT(qa + vec3(0, 0, e)).b - 0.5) - ra) / e * mix(0.42, 0.11, far);
    g += vec3(abs(noiseT(qb + vec3(e, 0, 0)).b - 0.5) - rb, abs(noiseT(qb + vec3(0, e, 0)).b - 0.5) - rb, abs(noiseT(qb + vec3(0, 0, e)).b - 0.5) - rb) / e * mix(0.22, 0.028, far);
    g *= mix(1.0, 0.35 + 1.3 * smoothstep(0.35, 0.65, noiseT(p * 0.021).r), far);
    s.n = normalize(s.n - (g - dot(g, s.n) * s.n) * slope);
    s.albedo *= 1.0 - slope * mix(0.45, 0.22, far) * (1.0 - smoothstep(0.008, 0.05, ra));
    float bed = fract(dot(p, vec3(0.31, 0.93, 0.19)) * mix(0.8, 0.22, far) + 2.2 * noiseT(p * 0.05 + 0.4).r + 1.4 * noiseT(p * 0.017 + 0.2).g
      + 0.9 * noiseT(p * 0.13 + 0.8).b);
    float shown = 0.25 + 1.15 * smoothstep(0.38, 0.62, noiseT(p * vec3(0.045, 0.11, 0.045) + 0.55).b);
    s.albedo *= 1.0 + slope * shown * mix(0.45 * smoothstep(0.1, 0.3, bed) * (1.0 - smoothstep(0.55, 0.75, bed)) - 0.22,
      0.42 * smoothstep(0.1, 0.3, bed) * (1.0 - smoothstep(0.55, 0.75, bed)) - 0.2, far);
    if (far > 0.0){
      float run = gfbm(vec3(p.x * 0.55, p.y * 0.045, p.z * 0.55), 4) * (0.4 + 0.6 * smoothstep(0.4, 0.6, noiseT(vec3(p.x * 0.02, p.y * 0.2, p.z * 0.02) + 0.33).r));
      s.albedo *= 1.0 + slope * far * (0.2 * smoothstep(0.08, 0.35, run) - 0.1 * smoothstep(-0.05, -0.3, run));
      vec3 fq = p * vec3(0.085, 0.016, 0.085) + 0.3 * noiseT(p * 0.031).gba;
      float f0 = abs(noiseT(fq).b - 0.5), fx_ = abs(noiseT(fq + vec3(e, 0.0, 0.0)).b - 0.5), fz = abs(noiseT(fq + vec3(0.0, 0.0, e)).b - 0.5);
      float bench_ = smoothstep(0.36, 0.6, noiseT(vec3(p.y * 0.085, p.x * 0.012, p.z * 0.012) + 0.19).r);
      vec3 fg = vec3(fx_ - f0, 0.0, fz - f0) / e * 0.12 * bench_;
      s.n = normalize(s.n - (fg - dot(fg, s.n) * s.n) * slope * far);
      s.albedo *= 1.0 - slope * far * 0.13 * bench_ * (1.0 - smoothstep(0.008, 0.07, f0));
    }
    if (far < 0.999){
      float m = smoothstep(0.4, 0.62, noiseT(p * 0.11 + 0.3).b);
      s = fxBlend(s, bhTriplanar(MAT_MOONROCK, p, n, 0.8, dpx, dpy), slope * (1.0 - far) * m * 0.85);
    }
    s.rough = max(s.rough, 0.92);
  }
  float broke = 1.0 - smoothstep(0.76, 0.95, n.y);
  if (broke > 0.01){
    float near_ = 1.0 - smoothstep(30.0, 60.0, dist);
    if (near_ > 0.0){
      float inCrack = riftOn(p.xz) * (1.0 - smoothstep(0.0, 0.8, riftD(p.xz) - riftW(p.xz) - 0.62 * uHeave));
      fxFracture(s, p, n, vec4(1.9, 0.66, 0.24, 0.04), 0.3, broke * near_ * (1.0 - 0.35 * inCrack), uWSunDir, dpx, dpy);
    }
    float midw = smoothstep(30.0, 48.0, dist) * (1.0 - smoothstep(100.0, 150.0, dist));
    if (midw > 0.0){
      vec4 fc = bhFacet(p * vec3(0.62, 1.1, 0.62) + 1.1 * noiseT(p * 0.19).gba);
      s.n = normalize(s.n + fc.xyz * vec3(0.8, 0.45, 0.8) * broke * midw);
      s.albedo *= (1.0 - 0.4 * broke * midw * (1.0 - smoothstep(0.0, 0.12, fc.w))) * (1.0 + 0.3 * fc.x * broke * midw);
    }
    float farw = smoothstep(55.0, 90.0, dist);
    if (farw > 0.0){
      vec4 fc = bhFacet(p * vec3(0.23, 0.42, 0.23) + 1.4 * noiseT(p * 0.07).gba);
      s.n = normalize(s.n + fc.xyz * vec3(0.75, 0.35, 0.75) * broke * farw);
      s.albedo *= 1.0 - 0.35 * broke * farw * (1.0 - smoothstep(0.0, 0.12, fc.w));
    }
  }
  s.albedo = mix(s.albedo, vec3(0.075, 0.069, 0.07), 0.42 * broke * (1.0 - smoothstep(25.0, 45.0, dist)) * smoothstep(0.075, 0.17, luma(s.albedo)));
  float mid_ = smoothstep(20.0, 34.0, dist) * (1.0 - smoothstep(230.0, 340.0, dist)) * slope;
  if (mid_ > 0.01){
    vec3 wp = p + 2.4 * (noiseT(p * 0.11).gba - 0.5);
    float crag = smoothstep(0.54, 0.64, noiseT(wp * vec3(0.085, 0.2, 0.085) + 0.7).b + 0.3 * (noiseT(wp * 0.37).b - 0.5));
    float chute = smoothstep(0.56, 0.7, noiseT(vec3(wp.x * 0.29, wp.y * 0.035, wp.z * 0.29) + 0.15).b + 0.2 * (noiseT(wp * 0.71).b - 0.5))
      * (1.0 - 0.75 * smoothstep(80.0, 140.0, dist)) * (0.35 + 0.65 * smoothstep(0.42, 0.58, noiseT(vec3(wp.x * 0.05, wp.y * 0.21, wp.z * 0.05) + 0.6).b));
    s.albedo *= 1.0 - 0.22 * crag * mid_;
    s.albedo *= 1.0 + 0.27 * chute * (1.0 - crag) * mid_;
    float under_ = smoothstep(0.54, 0.64, noiseT((wp + vec3(0.0, 0.55, 0.0)) * vec3(0.085, 0.2, 0.085) + 0.7).b + 0.3 * (noiseT((wp + vec3(0.0, 0.55, 0.0)) * 0.37).b - 0.5));
    s.albedo *= 1.0 + 0.42 * saturate(crag - under_) * mid_;
    s.ao *= 1.0 - 0.45 * saturate(under_ - crag) * mid_;
  }
  s.albedo *= mix(1.0, mix(0.8, 1.25, smoothstep(0.55, 0.92, n.y)), smoothstep(60.0, 120.0, dist) * smoothstep(1.0, 5.0, p.y));
  s.albedo = mix(s.albedo, vec3(0.094, 0.087, 0.088) * mix(1.0, 0.72, maria), 0.45 * smoothstep(30.0, 110.0, dist));
  s.albedo = mix(s.albedo, vec3(0.07, 0.065, 0.085), smoothstep(70.0, 190.0, dist) * 0.1);
  float hill_ = smoothstep(35.0, 55.0, dist) * (1.0 - smoothstep(200.0, 300.0, dist)) * smoothstep(0.4, 2.0, p.y);
  if (hill_ > 0.01){
    vec4 fh = bhFacet(p * vec3(0.3, 1.15, 0.3) + 1.1 * noiseT(p * 0.11).gba);
    s.albedo *= 1.0 + hill_ * (0.36 * fh.x - 0.28 * (1.0 - smoothstep(0.0, 0.16, fh.w)));
    s.n = normalize(s.n + fh.xyz * vec3(0.5, 0.3, 0.5) * hill_);
  }
  float rd = riftD(p.xz), rw = riftW(p.xz) + 0.62 * uHeave, ron = riftOn(p.xz);
  if (ron > 0.0 && rd < rw + 1.6){
    vec3 gn = cross(dpx, dpy);
    float gnl = length(gn);
    if (gnl > 1e-12){
      gn /= gnl;
      if (dot(gn, uCamPos - p) < 0.0) gn = -gn;
      float steeper = (1.0 - smoothstep(rw + 0.8, rw + 1.6, rd)) * smoothstep(0.08, 0.3, n.y - gn.y) * ron;
      n = normalize(mix(n, gn, steeper));
      s.n = normalize(mix(s.n, gn, steeper * 0.7));
    }
  }
  for (int i = 0; i < 11; i++){
    vec4 f = uFloat[i];
    if (f.z <= 0.0) continue;
    float q = dot(p.xz - f.xy, p.xz - f.xy) / (f.z * f.z);
    if (q < 5.0){
      float k = f.w * exp(-q * 1.2);
      s.ao *= 1.0 - 0.75 * k;
      s.albedo *= 1.0 - 0.48 * k;
    }
    float H = uFloatH[i];
    vec2 e = (p.xz - f.xy - vec2(-0.12, 1.9) * H) / vec2(f.z * 0.75, f.z * 0.8 + 0.75 * H);
    float q2 = dot(e, e);
    if (q2 < 5.0){
      float k2 = sqrt(f.w) * exp(-q2 * q2 * 1.1);
      s.ao *= 1.0 - 0.52 * k2;
      s.albedo *= 1.0 - 0.64 * k2;
    }
  }
  vec2 fis = fissureAt(p.xz) * smoothstep(-0.1, 0.25, rd - rw);
  s.albedo *= 1.0 - 0.8 * fis.x - 0.35 * fis.y;
  s.ao *= 1.0 - 0.55 * fis.y;
  float hot = smoothstep(-0.2, 0.35, tfbm(p.xz * 3.1 + 2.0, 3));
  emission += mix(vec3(0.35, 0.05, 0.008), vec3(1.4, 0.45, 0.07), hot * hot) * fis.x * (0.25 + uSurge) * exp(-max(rd - rw, 0.0) / 2.2) * smoothstep(0.6, 0.85, n.y);
  if (ron > 0.0){
    float inside = (1.0 - smoothstep(rw * 0.72, rw * 1.04, rd)) * ron;
    float pull = 0.3 + 0.7 * uSurge;
    float zp = mix(15.0, -78.0, fract(uTime / 4.0));
    pull *= 1.0 + 1.8 * uSurge * exp(-sq((p.z - zp + 2.0 * tfbm(p.xz * 0.6, 3)) / 2.8));
    float shattered = (1.0 - smoothstep(rw * 1.0, rw + 1.0 + 0.5 * gfbm(vec3(p.xz * 1.7, 3.0), 4), rd)) * ron * (1.0 - inside);
    if (shattered > 0.001){
      s = fxBlend(s, bhTriplanar(MAT_MOONROCK, p, n, 0.7, dpx, dpy), shattered * 0.9);
      s.albedo *= 1.0 - 0.38 * shattered;
    }
    float face = (1.0 - smoothstep(0.55, 0.85, n.y)) * (1.0 - smoothstep(rw + 3.0, rw + 6.0, rd)) * ron * saturate(uHeave * 2.0) * (1.0 - inside);
    if (face > 0.001){
      s = fxBlend(s, bhTriplanar(MAT_MOONROCK, p, n, 0.9, dpx, dpy), face);
      s.albedo *= 1.0 - 0.3 * face;
    }
    if (inside > 0.001){
      float steep = (1.0 - smoothstep(0.5, 0.86, n.y)) * inside;
      if (steep > 0.001) s = fxBlend(s, bhTriplanar(MAT_MOONROCK, p, n, 0.85, dpx, dpy), steep);
      float fpw = length(abs(dpx) + abs(dpy));
      if (steep > 0.001) fxFracture(s, p + 31.0, n, vec4(1.05, 0.4, 0.2, 0.035), 0.25, steep, uWSunDir, dpx, dpy);
      vec3 toMelt = vec3(riftXg(p.z) - p.x, -2.3 - p.y, 0.0);
      toMelt /= length(toMelt) + 1e-3;
      float facing = mix(1.0, 1.7 * saturate(dot(s.n, toMelt) * 0.88 + 0.12), steep) * s.ao;
      float bed = fract(p.y * 0.95 + 0.9 * gfbm(p * vec3(0.55, 0.4, 0.55), 3) + 0.7 * gfbm(vec3(p.y * 2.1, p.z * 0.13, 5.0), 3));
      float ledge = smoothstep(0.08, 0.3, bed) * (1.0 - smoothstep(0.72, 0.95, bed));
      s.albedo *= mix(1.0, 0.86 + 0.24 * ledge, steep);
      float below = 1.0 - smoothstep(-1.5, -0.9, p.y);
      float seam2 = (1.0 - smoothstep(0.0, 0.11, bed)) * smoothstep(-0.12, 0.2, gfbm(p * vec3(1.7, 0.9, 1.7), 3)) * smoothstep(0.0, 0.35, gfbm(p * 0.9, 3));
      float core = (1.0 - smoothstep(rw * 0.2, rw * 0.85, rd)) * (1.0 - smoothstep(-1.6, -0.2, p.y));
      float flat_ = max(smoothstep(0.6, 0.9, n.y), 0.4 * smoothstep(-2.02, -2.2, p.y)) * (1.0 - smoothstep(-2.15, -1.7, p.y));
      float along = p.z + 0.5 * uTime, th = along * (TAU / 6.0);
      vec3 wq3 = vec3((p.x - riftXg(p.z)) * 1.4, cos(th) * 1.35, sin(th) * 1.35);
      vec2 wq = vec2(p.x - riftXg(p.z), along) + 0.55 * vec2(gfbm(wq3 + 2.0, 4), gfbm(wq3 + 9.0, 4));
      vec4 m = bhPlates(wq);
      float fp = length(vec2(length(dpx.xz * vec2(1.6, 0.67)), length(dpy.xz * vec2(1.6, 0.67))));
      float zone = gfbm(vec3(p.xz * 0.55, 1.0), 3);
      float gapW = 0.025 + 0.3 * smoothstep(-0.2, 0.35, zone + 0.35 * (m.w - 0.5));
      float molten = max((1.0 - smoothstep(gapW * 0.3 - fp, gapW + fp, m.x)) * min(1.0, (gapW + 0.05) / (gapW + 0.05 + 0.6 * fp)),
        m.z * smoothstep(-0.12, 0.22, zone));
      float raft = smoothstep(-0.16, 0.22, gfbm(vec3((p.x - riftXg(p.z)) * 1.7, cos(th) * 2.6, sin(th) * 2.6), 4));
      float chan = 1.0 - smoothstep(0.012, 0.075, abs(raft - 0.5));
      molten = mix(molten, 0.03 + 0.14 * raft * smoothstep(-0.2, 0.35, zone) + chan * (0.55 + 0.6 * smoothstep(-0.2, 0.35, zone)), smoothstep(0.12, 0.45, fp));
      float spin = uTime * (TAU / 4.0);
      float churn = gfbm(vec3(wq3.x * 2.1, wq3.y * 2.1 + 0.35 * cos(spin), wq3.z * 2.1 + 0.35 * sin(spin)), 4);
      float skin = smoothstep(0.0, 0.24, gfbm(vec3(wq * vec2(2.6, 1.4), 4.0), 4));
      float heat = molten * (0.72 + 0.75 * churn) * (1.0 - 0.68 * skin * (1.0 - smoothstep(0.1, 0.4, fp)));
      vec3 melt = vec3(1.1, 0.16, 0.008) * smoothstep(0.0, 0.45, heat) + vec3(1.7, 0.62, 0.06) * smoothstep(0.45, 0.95, heat)
        + vec3(1.4, 1.1, 0.5) * smoothstep(0.95, 1.25, heat);
      float hair = (1.0 - smoothstep(0.0, 0.035, abs(gfbm(vec3(wq * 3.3, 2.0), 3)))) * smoothstep(-0.05, 0.3, zone);
      melt += (1.0 - molten) * (vec3(0.2, 0.026, 0.004) * smoothstep(0.0, 0.5, m.y) + vec3(0.75, 0.14, 0.012) * hair * 0.5 + vec3(0.035, 0.006, 0.001));
      float deep = mix(0.04 * (1.0 - smoothstep(-2.1, -1.5, p.y)), 1.0, flat_);
      s.albedo *= 1.0 - 0.55 * inside;
      s.albedo *= 1.0 - 0.75 * core * (1.0 - molten);
      s.rough = mix(s.rough, 0.9, inside);
      float crev = 1.0 - smoothstep(0.3, 0.75, s.height);
      emission += (melt * core * deep * 1.92
        + vec3(1.5, 0.42, 0.055) * seam2 * 0.24 * crev * below * inside * (1.0 - core)) * pull * ron;
      float up = max(p.y + 2.35, 0.0);
      float under = 0.55 + 0.9 * saturate(0.35 - s.n.y);
      float patchy = 0.4 + 0.95 * smoothstep(-0.2, 0.2, gfbm(vec3(p.x * 1.3, p.y * 3.4, p.z * 1.3), 3));
      emission += vec3(0.34, 0.062, 0.006) * steep * exp(-up * 3.3) * under * (0.3 + 0.7 * ledge) * patchy * facing
        * (0.5 + 0.9 * smoothstep(0.2, 0.8, s.height)) * pull * ron * (1.0 - core * flat_) * mix(1.0, 0.6, smoothstep(24.0, 44.0, -p.z));
      float through = exp(-up * 4.2 - 1.2 * max(gfbm(p * vec3(1.1, 1.7, 1.1) + 7.0, 3), 0.0));
      emission += vec3(0.62, 0.12, 0.012) * through * mix(1.25, 0.35, smoothstep(0.25, 0.7, s.height)) * max(steep, inside * smoothstep(-1.5, -1.9, p.y)) * (1.0 - core * flat_) * pull * ron;
    }
    if (rd < rw + 3.0){
      vec3 toSeam = vec3(riftXg(p.z), -1.8, p.z) - p;
      float dSeam = length(toSeam) + 1e-4;
      emission += s.albedo * vec3(3.0, 0.8, 0.12) * (0.25 + uSurge) * max(dot(s.n, toSeam / dSeam), 0.0) / (1.0 + dSeam * dSeam)
        * (1.0 - smoothstep(0.35, 0.7, p.y)) * ron * s.ao * 2.2;
    }
    float grain = smoothstep(0.25, 0.85, s.height);
    float seep = smoothstep(-0.2, 0.3, gfbm(p * vec3(1.3, 2.6, 1.3) + 4.0, 3));
    float low = 1.0 - 0.65 * smoothstep(-0.2, 0.9, p.y);
    emission += vec3(0.072, 0.017, 0.003) * exp(-max(rd - rw, 0.0) * 2.5) * (1.0 - inside) * ron * pull * s.ao * (0.05 + 0.15 * grain + 0.75 * seep * seep * (1.0 - 0.7 * grain)) * low * (1.0 + 1.7 * (1.0 - smoothstep(-26.0, -6.0, p.z)));
  }
}
${bhMatteGLSL()}
#define fxWorldLight bhGroundLight
float bhSoftSun(vec3 p, vec3 n){ return fxSunShadow(p, n, 5.5); }
#define fxSunShadow bhSoftSun`;

  FX.defineMaterial('moonrock', {
    tile: 2.4, relief: 0.07,
    glsl: `
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  vec2 w = pwarp(uv, 4, 0.07, 11u);
  vec4 block = pcell(w, 4, 3u, 0.95), chip = pcell(pwarp(uv, 16, 0.02, 5u), 15, 7u, 0.9);
  float form = pfbm(uv, 3, 6, 31u), grain = pfbm(uv, 48, 4, 47u);
  float crack = 0.16 * smoothstep(0.05, 0.0, block.w) * smoothstep(0.3, 0.65, pvalue(uv, 9, 41u));
  float fine = 0.4 * smoothstep(0.07, 0.0, chip.w) * smoothstep(0.55, 0.8, pvalue(uv, 13, 43u));
  float facet = (block.z - 0.5) * 0.09 + (chip.z - 0.5) * 0.07;
  height = 0.55 + form * 0.45 + facet + grain * 0.07 - crack * 0.3 - fine * 0.1 + pridge(w, 8, 4, 19u) * 0.14 - 0.07;
  vec3 c = mix(vec3(0.128, 0.11, 0.096), vec3(0.232, 0.204, 0.176), smoothstep(-0.25, 0.35, form + facet));
  c = mix(c, vec3(0.168, 0.11, 0.072), smoothstep(0.08, 0.42, pfbm(uv, 5, 5, 61u)) * 0.3);
  vec4 sp = pcell(uv, 170, 71u, 1.0);
  c *= 0.85 + 0.3 * step(0.5, sp.z) * smoothstep(0.55, 0.2, sp.x) + 0.12 * grain;
  c *= 1.0 - 0.6 * crack - 0.3 * fine;
  albedo = c;
  rough = 0.86 - 0.08 * step(0.5, sp.z);
  ao = 1.0 - 0.5 * crack - 0.2 * fine;
}`,
  });

  FX.defineMaterial('moonregolith', {
    tile: 4.6, relief: 0.075,
    glsl: `
vec4 mstone(vec4 c, float keep, float r){
  if (c.z < keep) return vec4(0.0);
  float size = r * (0.55 + 0.75 * fract(c.z * 31.0));
  float inset = 0.03 + 0.17 * fract(c.z * 13.0);
  float round_ = 1.0 - smoothstep(size * 0.8, size * 1.1, c.x);
  float m = smoothstep(inset, inset + 0.035, c.w) * round_;
  float h = m * min(c.w - inset + 0.03, size * 0.45) * 1.6;
  float foot = (1.0 - m) * smoothstep(inset - 0.2, inset, c.w) * (1.0 - smoothstep(size, size * 1.6, c.x));
  return vec4(m, h, fract(c.z * 91.0), foot);
}
void material(vec2 uv, inout vec3 albedo, inout float rough, inout float height, inout float ao){
  float big = pfbm(uv, 3, 5, 3u), mid = pfbm(uv, 11, 4, 5u), fine = pfbm(uv, 64, 3, 7u);
  vec2 w1 = pwarp(uv, 17, 0.019, 9u), w2 = pwarp(uv, 70, 0.0055, 13u);
  float patchy = pvalue(uv, 7, 53u) - 0.5;
  vec4 a = mstone(pcell(w1, 6, 11u, 0.95), 0.83, 0.52), b = mstone(pcell(w1, 15, 17u, 1.0), 0.72 - patchy * 0.3, 0.5);
  vec4 c = mstone(pcell(w2, 38, 23u, 1.0), 0.76 - patchy * 0.3, 0.46), d = mstone(pcell(w2, 97, 29u, 1.0), 0.68 - patchy * 0.4, 0.46);
  float grit = pridge(uv, 46, 3, 61u);
  vec4 pit = pcell(uv, 9, 43u, 0.9); float q = pit.x / (0.16 + 0.2 * fract(pit.z * 7.0));
  float on = step(0.95, fract(pit.z * 13.0));
  float bowl = (1.0 - smoothstep(0.3, 1.0, q)) * on, lip = exp(-sq((q - 1.1) / 0.24)) * on * 0.5;
  float facet = pfbm(uv, 26, 3, 37u);
  vec4 p2 = pcell(uv, 31, 47u, 0.9), p3 = pcell(uv, 84, 59u, 0.9);
  float q2 = p2.x / (0.14 + 0.26 * fract(p2.z * 7.0)), q3 = p3.x / (0.16 + 0.24 * fract(p3.z * 7.0));
  float on2 = step(0.975, fract(p2.z * 13.0)) * smoothstep(-0.05, 0.25, patchy + mid), on3 = step(0.978, fract(p3.z * 13.0));
  float small = (1.0 - smoothstep(0.3, 1.0, q2)) * on2 + 0.5 * (1.0 - smoothstep(0.3, 1.0, q3)) * on3;
  float rims = exp(-sq((q2 - 1.1) / 0.28)) * on2 * 0.5 + exp(-sq((q3 - 1.1) / 0.3)) * on3 * 0.25;
  float dust = 0.36 + big * 0.26 + mid * 0.11 + fine * 0.045 + grit * 0.055 - bowl * 0.1 + lip * 0.04 - small * 0.04 + rims * 0.02;
  float rise = max(max(a.y * 0.8 + a.x * facet * 0.3, b.y * 0.46 + b.x * facet * 0.16), max(c.y * 0.17, d.y * 0.06));
  height = dust + rise;
  vec3 base = mix(vec3(0.092, 0.089, 0.091), vec3(0.162, 0.153, 0.147), smoothstep(-0.3, 0.35, big + mid * 0.5));
  base *= 0.82 + 0.3 * fine + 0.3 * grit + 0.07 * pvalue(uv, 230, 31u);
  base *= 1.0 - 0.22 * bowl - 0.1 * small; base += vec3(0.04, 0.038, 0.036) * lip + vec3(0.02) * rims;
  vec3 dark = vec3(0.064, 0.061, 0.063), pale = vec3(0.178, 0.168, 0.157);
  base = mix(base, mix(dark, pale, a.z) * (0.85 + 0.5 * facet + 0.3 * fine), a.x);
  base = mix(base, mix(dark, pale, b.z) * (0.85 + 0.45 * facet + 0.3 * fine), b.x * (1.0 - a.x));
  base = mix(base, mix(dark, pale, c.z), c.x * (1.0 - a.x) * (1.0 - b.x) * 0.85);
  base = mix(base, mix(dark, pale, d.z), d.x * (1.0 - a.x) * (1.0 - b.x) * 0.55);
  float shade = max(max(a.w, b.w * 0.85), max(c.w * 0.55, d.w * 0.3)) * (1.0 - a.x) * (1.0 - b.x);
  albedo = base * (1.0 - 0.3 * shade);
  rough = 0.95;
  ao = (1.0 - 0.42 * shade) * (1.0 - 0.3 * bowl);
}`,
  });

  const SHADOW_BAKE = `
#include <common>
uniform sampler2D uTNear, uTFar;
uniform vec3 uTNearMap, uTFarMap, uBHShadowMap, uBHSunDir;
uniform float uRes;
out vec4 o;
float texH(sampler2D s, vec3 m, vec2 xz){
  ivec2 size = textureSize(s, 0);
  vec2 t = (xz - m.xy) / m.z * vec2(size) - 0.5;
  ivec2 i = ivec2(floor(t)); vec2 f = t - vec2(i); ivec2 lim = size - 1;
  float a = texelFetch(s, clamp(i, ivec2(0), lim), 0).r, b = texelFetch(s, clamp(i + ivec2(1, 0), ivec2(0), lim), 0).r;
  float c = texelFetch(s, clamp(i + ivec2(0, 1), ivec2(0), lim), 0).r, d = texelFetch(s, clamp(i + ivec2(1, 1), ivec2(0), lim), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float ground(vec2 xz){
  vec2 q = abs((xz - uTNearMap.xy) / uTNearMap.z - 0.5) * 2.0;
  return max(q.x, q.y) < 0.9 ? texH(uTNear, uTNearMap, xz) : texH(uTFar, uTFarMap, xz);
}
void main(){
  vec2 p = uBHShadowMap.xy + gl_FragCoord.xy / uRes * uBHShadowMap.z;
  vec2 dir = normalize(uBHSunDir.xz);
  float rise = uBHSunDir.y / length(uBHSunDir.xz);
  float best = -1e3, at = 0.0, t = 0.3;
  for (int i = 0; i < 170; i++){
    float h = ground(p + dir * t) - t * rise;
    if (h > best){ best = h; at = t; }
    t = t * 1.02 + 0.22;
    if (t > 260.0) break;
  }
  o = vec4(best, at, 0.0, 1.0);
}`;

  const NEB_PATCH = [-100, 100, -16, 66].map((v) => (v * Math.PI) / 180);
  const NEB_FS = `
#include <noise>
uniform vec2 uSize;
uniform vec4 uPatch;
out vec4 o;
vec3 dirOf(float az, float el){ return vec3(cos(el) * sin(az), sin(el), -cos(el) * cos(az)); }
float ridged(vec3 p, int oct){
  float s = 0.0, a = 0.5, w = 1.0;
  for (int i = 0; i < oct; i++){ float n = 1.0 - abs(gnoise(p)); n *= n; s += a * n * w; w = saturate(n * 1.8); p = p * 2.02 + vec3(5.2, 1.3, 8.7); a *= 0.5; }
  return s;
}
float dustAt(float s, float q){
  float y = q + 0.05 * gfbm(vec3(s * 4.0, q * 8.0, 2.3), 4) + 0.012 * gfbm(vec3(s * 17.0, q * 34.0, 6.1), 3)
    + 0.0055 * gfbm(vec3(s * 62.0, q * 115.0, 1.4), 3);
  float wide = 0.008 + 0.022 * smoothstep(-0.2, 0.35, gfbm(vec3(s * 5.0, 1.0, 4.0), 3));
  float rift = exp(-sq((y + 0.034) / wide)) * smoothstep(-0.22, 0.22, gfbm(vec3(s * 7.0, y * 26.0, 4.0), 4));
  float fine = smoothstep(0.55, 0.8, ridged(vec3(s * 5.0, y * 24.0, 9.7), 4)) * exp(-sq(y / 0.14))
    * smoothstep(-0.2, 0.3, gfbm(vec3(s * 8.0, y * 13.0, 3.3), 3));
  return saturate(rift + fine * 0.8);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  float az = mix(uPatch.x, uPatch.y, uv.x), el = mix(uPatch.z, uPatch.w, uv.y);
  vec3 d = dirOf(az, el);
  vec3 P0 = dirOf(radians(3.0), radians(16.5)), P1 = dirOf(radians(-25.0), radians(27.5));
  vec3 T = normalize(P1 - P0 * dot(P0, P1)), N = cross(P0, T);
  float s = atan(dot(d, T), dot(d, P0)), q = asin(clamp(dot(d, N), -1.0, 1.0));
  vec3 wr = vec3(gfbm(d * 5.0 + 1.3, 5), gfbm(d * 5.0 + 4.7, 5), gfbm(d * 5.0 + 8.1, 5));
  float sw = s + 0.05 * wr.x, qw = q + 0.05 * wr.y + 0.01 * gfbm(d * 23.0, 3);
  vec3 col = mix(vec3(0.0044, 0.0058, 0.0128), vec3(0.0068, 0.0048, 0.0106), smoothstep(-0.25, 0.25, gfbm(d * 2.1 + 3.0, 4)));
  float band = exp(-sq(qw / 0.14));
  float clouds = smoothstep(-0.3, 0.4, gfbm(vec3(sw * 7.0, qw * 16.0, 5.0), 5));
  col += vec3(0.019, 0.017, 0.025) * band * (0.3 + 1.4 * clouds);
  float dens = smoothstep(-0.32, 0.42, gfbm(vec3(sw * 3.6, qw * 8.5, 1.7), 6));
  float tex = smoothstep(-0.28, 0.32, gfbm(vec3(sw * 15.0, qw * 32.0, 8.0), 4));
  float fil = pow(saturate(ridged(vec3(sw * 8.0 + 0.7 * wr.z, qw * 26.0, 3.0), 4) * 1.15), 3.0);
  float rose = exp(-sq((s - 0.4) / 0.24) - sq((qw - 0.035) / 0.1));
  float teal = exp(-sq((s + 0.36) / 0.27) - sq((qw + 0.02) / 0.12));
  float violet = exp(-sq(s / 0.22) - sq((qw - 0.01) / 0.085));
  float gold = exp(-sq((s - 0.5) / 0.085) - sq((qw + 0.0) / 0.04));
  float any_ = rose + teal + violet + 1e-4;
  vec3 gas = vec3(0.128, 0.052, 0.05) * rose + vec3(0.032, 0.07, 0.086) * teal + vec3(0.05, 0.048, 0.072) * violet;
  vec3 light = gas * (0.1 + 1.55 * dens * dens) * (0.55 + 0.9 * tex);
  light += mix(gas / any_, vec3(0.11, 0.095, 0.11), 0.4) * fil * saturate(any_ * 1.3) * (0.25 + dens) * 0.22;
  float knots = gfbm(d * 38.0 + wr * 2.4, 4), fine_ = gfbm(d * 95.0 + wr * 3.0 + 7.0, 3);
  light *= max(1.0 + (0.75 * knots + 0.45 * fine_) * (0.45 + dens), 0.25);
  light += vec3(0.2, 0.11, 0.045) * gold * (0.15 + 1.7 * dens * tex);
  float bank = exp(-sq(s / 0.36) - sq((qw + 0.085) / 0.07));
  light += (vec3(0.028, 0.052, 0.07) + vec3(0.046, 0.018, 0.024) * smoothstep(-0.25, 0.25, wr.x + 0.35 * knots)) * bank
    * (0.12 + 1.5 * dens * dens + 0.5 * fil) * (0.35 + 1.3 * tex);
  float outA = exp(-sq((az - 0.52) / 0.32) - sq((el - 0.42) / 0.2)), outB = exp(-sq((az + 0.5) / 0.3) - sq((el - 0.07) / 0.13));
  float wg = gfbm(d * 9.0 + wr * 1.6, 5), wisp = smoothstep(-0.2, 0.45, wg);
  float wispB = smoothstep(-0.45, 0.65, wg + 0.35 * knots);
  light += (vec3(0.009, 0.022, 0.048) * outA * (0.15 + 1.6 * wisp * wisp) + vec3(0.04, 0.019, 0.023) * outB * (0.25 + 1.3 * wispB * wispB))
    * (0.6 + 0.8 * tex);
  float reefR = exp(-sq((az - 0.3 + 0.08 * wr.x) / 0.17) - sq((el - 0.19 + 0.06 * wr.y) / 0.095));
  float reefL = exp(-sq((az + 0.2 + 0.07 * wr.y) / 0.13) - sq((el - 0.12 + 0.05 * wr.z) / 0.07));
  float reefT = smoothstep(-0.12, 0.4, gfbm(d * 12.0 + wr * 2.6 + 4.0, 5));
  float reefF = pow(saturate(ridged(d * 17.0 + wr * 1.8, 4) * 1.1), 3.0);
  light += (vec3(0.019, 0.05, 0.06) * (reefR + 0.7 * reefL)) * (0.12 + 1.7 * reefT * reefT) * (0.55 + 0.8 * tex)
    + vec3(0.056, 0.094, 0.1) * reefF * reefT * (reefR + 0.6 * reefL) * 0.6;
  float dust = dustAt(sw, qw);
  float rim = saturate((dust - dustAt(sw, qw - 0.0035)) * 2.5) * smoothstep(-0.12, 0.3, gfbm(vec3(sw * 21.0, qw * 36.0, 2.0), 3)) * 0.7;
  light = light * 1.4 * (1.0 - 0.86 * dust) + vec3(0.13, 0.062, 0.03) * rim * saturate(any_) * (0.25 + dens);
  float aboutHole = exp(-sq(az / 0.45) - sq((el - 0.17) / 0.17));
  light *= 1.0 + 0.75 * aboutHole;
  float heap = smoothstep(-0.05, 0.42, gfbm(vec3(sw * 9.0, qw * 17.0, 3.3) + wr * 1.4, 5));
  light += vec3(0.018, 0.046, 0.072) * heap * heap * (0.4 + 1.2 * tex) * exp(-sq((az - 0.02) / 0.34) - sq((el - 0.2) / 0.13));
  light += vec3(0.022, 0.027, 0.042) * exp(-sq(az / 0.55) - sq((el - 0.08) / 0.075)) * (0.35 + 1.3 * wisp) * (1.0 - 0.7 * dust);
  float voids = smoothstep(-0.2, 0.2, gfbm(d * 2.7 + wr * 0.9 + 11.0, 5) + 0.1 * knots);
  light *= 0.3 + 1.06 * voids;
  float crisp = smoothstep(0.62, 0.9, ridged(vec3(sw * 11.0 + 0.9 * wr.z, qw * 30.0 + 0.9 * wr.x, 5.0), 5));
  light += light * crisp * (0.9 * voids);
  vec3 toHole = dirOf(${Math.atan2(BH[0] - EYE[0], EYE[2] - BH[2]).toFixed(5)}, ${Math.asin((BH[1] - EYE[1]) / v3.len(v3.sub(BH, EYE))).toFixed(5)});
  float behind = acos(clamp(dot(d, toHole), -1.0, 1.0)) + 0.03 * gfbm(d * 19.0 + 2.0, 5) + 0.012 * gfbm(d * 57.0, 4);
  float cold = 1.0 - smoothstep(0.035, 0.085, behind);
  light *= 1.0 - 0.72 * cold;
  dust = max(dust, 0.75 * cold);
  float dk = ridged(vec3(sw * 5.5 + 1.1 * wr.z, qw * 12.0 + 1.1 * wr.x, 2.2), 5) + 0.42 * gfbm(d * 34.0 + wr * 2.0 + 3.0, 4)
    + 0.18 * gfbm(d * 110.0 + 5.0, 3);
  float patch_ = smoothstep(-0.12, 0.3, gfbm(d * 4.3 + wr * 0.6 + 17.0, 4));
  float cloud_ = smoothstep(0.5, 0.8, dk) * patch_;
  float fringe = smoothstep(0.4, 0.52, dk) * (1.0 - smoothstep(0.52, 0.66, dk)) * patch_;
  light *= 1.0 - 0.72 * cloud_;
  light += vec3(0.052, 0.027, 0.013) * fringe * (0.2 + 1.2 * dens) * saturate(any_ * 1.4 + bank + reefR);
  light += vec3(0.011, 0.006, 0.004) * cloud_ * saturate(any_ * 1.4 + bank + reefR) * (0.3 + tex);
  dust = max(dust, 0.6 * cloud_);
  col = col * (1.0 - 0.55 * dust) + light;
  float lum_ = dot(col, vec3(0.3, 0.52, 0.18));
  col = max(mix(vec3(lum_), col, 0.8), 0.0) * (0.2 + 0.72 * lum_ / (lum_ + 0.05));
  o = vec4(col, 1.0 - 0.92 * dust);
}`;

  function bhLunarWorld(G, world) {
    const t = world.terrain;
    if (!t || !t.near || !t.far) return;
    const res = 1024, map = [-140, -240, 280];
    const shadow = G.target(res, res, ['rg16f']);
    G.pass(G.program(SHADOW_BAKE, { name: 'blackhole/shadowbake' }), shadow, {
      uTNear: t.near.tex, uTFar: t.far.tex, uTNearMap: t.near.map, uTFarMap: t.far.map,
      uBHShadowMap: map, uBHSunDir: SUN, uRes: res,
    });
    const uniforms = world.uniforms.bind(world);
    world.uniforms = () => {
      const u = uniforms();
      u.uBHShadow = shadow.colors[0];
      u.uBHShadowMap = map;
      return u;
    };
    const kit = world._kit;
    if (kit && kit.progs && !(kit.programs && kit.programs.has('rock'))) {
      const compile = G.program, own = Object.prototype.hasOwnProperty.call(G, 'program');
      const light = `${bhMatteGLSL()}\n#define fxWorldLight bhGroundLight\n#define fxSunShadow(p, n) fxSunShadow(p, n, 5.5)\n`;
      const airless = [
        ['1.0 + 0.55 * m1 + 0.25 * m2', '1.0 + 0.28 * m1 + 0.18 * m2'],
        ['iron * 0.55', 'iron * 0.22'],
        ['pale * 0.45', 'pale * 0.12'],
        ['abs(vTint.a) * (0.25 + 0.75 * patchy)', 'abs(vTint.a) * (0.12 + 0.38 * patchy)'],
        ['kCover(s, vPos, ng,', '{ float lm_ = luma(s.albedo); if (lm_ > 0.095) s.albedo *= (0.095 + 0.25 * (lm_ - 0.095)) / lm_; }\n  kCover(s, vPos, ng,'],
      ];
      G.program = (fs, opts = {}) => {
        if (opts.name === 'rocks/draw' && /void\s+main\s*\(/.test(fs)) {
          try {
            const bare = airless.reduce((src, [a, b]) => src.replace(a, b), fs);
            return compile.call(G, bare.replace(/void\s+main\s*\(/, (m) => light + m), opts);
          } catch (e) { }
        }
        return compile.call(G, fs, opts);
      };
      try { kit.progs('rock'); } finally { if (own) G.program = compile; else delete G.program; }
    }
  }

  function bhStrewChips(world) {
    const rocks = world.rocks;
    if (!rocks || !rocks.add || !rocks.placed) return;
    const R = FX.rng(12011);
    const clear = (x, z, s) => Math.abs(x - riftX(z)) > riftWb(z) * 1.45 + 2.4 + s && z < 17;
    const chip = (x, z) => {
      const s = 0.03 + Math.pow(R(), 3) * 0.085;
      if (clear(x, z, s)) rocks.add(R() < 0.55 ? 'stone' : 'scree', { pos: [x, z], scale: s, sink: 0.3, lod: 1, tilt: 1.3,
        squash: [0.75 + R() * 0.5, 0.6 + R() * 0.65, 0.75 + R() * 0.5], tint: [1.34, 1.22, 1.1], apron: false, talus: false });
    };
    const feet = rocks.placed.slice();
    for (let i = 0; i < 150; i++) {
      const z = -30 - R() * 62, x = (R() - 0.5) * (44 + -z * 0.9), pick_ = R(), sc = 0.15 + Math.pow(pick_, 6) * 3.3;
      if (i % 3 !== 0 && pick_ < 0.8) continue;
      if (!clear(x, z, sc + 1.5) || CRATERS.some((c) => Math.hypot(x - c[0], z - c[1]) < c[2] * 1.05)) continue;
      const great = i % 4 !== 0 && sc > 1.2;
      rocks.add(i % 4 === 0 ? 'slab' : great ? 'boulder' : 'block', { pos: [x, z], scale: great ? sc * 0.8 : sc, variant: great ? (i % 2 ? 4 : 1) : undefined, sink: 0.3, tint: [1.34, 1.22, 1.1], apron: sc > 0.9 ? undefined : false, talus: sc > 1.2 ? undefined : false });
    }
    for (const q of feet) {
      if (q.scale < 0.45 || q.z < -34 || Math.abs(q.x) > 30) continue;
      const n = 4 + Math.floor(R() * 7);
      for (let k = 0; k < n; k++) {
        const a = R() * TAU, d = q.radius * (0.95 + R() * R() * 1.3);
        chip(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d);
      }
    }
    for (const [cx, cz, rad] of CRATERS) {
      if (cz < -45 || Math.abs(cx) > 30 || rad < 1.5) continue;
      for (let k = 0, n = Math.round(rad * 1.6); k < n; k++) {
        const a = R() * TAU, d = rad * (0.98 + R() * R() * 0.45), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        const s = 0.12 + Math.pow(R(), 2.2) * 0.5;
        if (clear(x, z, s)) rocks.add(k % 3 ? 'block' : 'scree', { pos: [x, z], scale: s, sink: 0.22, tint: [1.34, 1.22, 1.1], apron: false, talus: false });
      }
      for (let ray = 0; ray < 7; ray++) {
        const a = R() * TAU, len = 0.6 + R() * 1.4;
        for (let k = 0; k < 9; k++) {
          const d = rad * (1.1 + R() * len), da = (R() - 0.5) * 0.16;
          chip(cx + Math.cos(a + da) * d, cz + Math.sin(a + da) * d);
        }
      }
    }
  }

  FX.worldItem('singularityRocks', {
    order: 4,
    create: (world, o) => ({
      draw(w, f) { o.draw(w, f); },
      drawShadow(w, f) { o.shadow(w, f); },
    }),
  });

  FX.register({
    id: 'blackhole', title: 'Singularity', order: 17,
    blurb: 'A black hole tears a passing moonlet apart and splits the ground below.',
    duration: D, simRate: 60, preroll: 0.1, taa: 0.8,
    orbit: { yaw: [-0.45, 0.45], pitch: [0, 0.2], zoom: [0.3, 1.3], panX: [-0.3, 0.3], panY: [0, 0.15] },
    ao: { radius: 0.8, strength: 1, contact: 0.45, reach: 0.5 },
    create(ctx) {
      const G = ctx.G;
      const hooks = {};
      const lodFor = (x, z, s) => (s < 0.16 || s * 848 < 30 * Math.hypot(x - EYE[0], z - EYE[2]) ? 1 : undefined);
      const ejecta = [];
      {
        const R = FX.rng(8111);
        CRATERS.forEach(([cx, cz, rad], i) => {
          if (rad < 2.4) return;
          const n = Math.round(rad * 0.9);
          for (let k = 0; k < n; k++) {
            const a = R() * TAU, d = rad * (1.15 + R() * R() * 1.1), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
            if (Math.abs(x - riftX(z)) < riftWb(z) + 1.2) continue;
            if (CRATERS.some((c, j) => j !== i && Math.hypot(x - c[0], z - c[1]) < c[2] * 1.05)) continue;
            const scale = 0.18 + Math.pow(R(), 2.5) * 0.85;
            ejecta.push({ kind: ['block', 'slab', 'block', 'slab'][k % 4], pos: [x, z], scale, variant: (i + k) % 3, lod: lodFor(x, z, scale) });
          }
        });
      }
      const litter = [];
      {
        const R = FX.rng(6007);
        for (let g = 0; g < 64; g++) {
          const gx = (R() - 0.5) * 46, gz = 13 - R() * R() * 52, spread = 0.7 + R() * 2.6, n = 3 + Math.floor(R() * 8);
          for (let k = 0; k < n; k++) {
            const a = R() * TAU, d = R() * spread, x = gx + Math.cos(a) * d * 1.3, z = gz + Math.sin(a) * d;
            const scale = 0.035 + Math.pow(R(), 4.2) * 0.66;
            if (Math.abs(x - riftX(z)) < riftWb(z) * 1.3 + 2.6 + scale) continue;
            if (CRATERS.some((c) => Math.abs(Math.hypot(x - c[0], z - c[1]) - c[2] * 0.75) < c[2] * 0.55 && c[2] > 1.5 && scale > 0.12)) continue;
            if (CRATERS.some((c, j) => j < 3 && Math.hypot(x - c[0], z - c[1]) < c[2] * 1.3 && scale > 0.07)) continue;
            litter.push({ kind: scale < 0.11 ? 'scree' : k % 4 === 0 ? 'slab' : k % 4 === 3 ? 'stone' : 'block', pos: [x, z], scale, variant: (g + k) % 5, tint: [1.38, 1.27, 1.15], tilt: 0.45, sink: scale < 0.2 ? 0.48 : 0.36, lod: lodFor(x, z, scale), apron: scale > 0.28 ? undefined : false, talus: false });
          }
        }
      }
      for (const o of litter) if (Math.hypot(o.pos[0] - 14.52, o.pos[1] + 7.22) < 0.06) Object.assign(o, { kind: 'block', variant: 3, yaw: 0.6, scale: o.scale * 0.8, apron: false, talus: false });
      const world = ctx.world({
        preset: 'space', shadowRadius: 36, shadowCenter: [0, 0, -12], lightShadows: true,
        sky: {
          sunDir: SUN, sunAngle: 2.6, sun: [5.6, 3.05, 1.12], disc: 0, stars: 0, nebula: 0.7, galaxy: 0.7, aureole: 0,
          galaxyAxis: [0.55, -0.74, -0.38], spaceSeed: 5,
          top: [0.0012, 0.0015, 0.004], horizon: [0.0085, 0.0075, 0.013], below: [0.006, 0.005, 0.008],
          ambSky: [0.124, 0.158, 0.358], ambGround: [0.178, 0.106, 0.066], ridge: [0.085, 0.038, 0.0, 0.1], ridgeStyle: 'jagged', ridgeCol: [0.012, 0.0095, 0.015], ridgeAmb: [0.13, 0.145, 0.22], ridgeLit: 1.3,
          snow: 0, forest: 0, lakes: 0, plain: [0.07, 0.065, 0.075], plainB: [0.13, 0.11, 0.11], rockAlb: 0.6,
          fog: [0, 0.045, 0, 0.7], exposure: 1.2,
          planet: { dir: [0.48, 0.33, -0.8], radius: 0.12, ring: 0, axis: [0.34, 0.87, 0.36], a: [0.06, 0.13, 0.2], b: [0.3, 0.46, 0.55], c: [0.12, 0.08, 0.14], light: [-0.75, 0.05, -0.2] },
        },
        materials: ['moonrock', 'basalt', 'moonregolith'],
        terrain: {
          size: 500, inner: 34, center: [0, -10], grid: ctx.pick({ low: 320, medium: 448, high: 640, ultra: 1024 }), height: HEIGHT, displace: DISPLACE,
          layers: { base: 'moonregolith', cliff: 'moonrock' },
          cliff: [0.68, 0.86], scale: [1.0, 1, 2.6, 1], macro: 0.3, tint: [1.21, 1.15, 1.11],
          splat: GROUND_SPLAT, mod: GROUND_MOD, uniforms: { uSurge: 0, uHeave: 0, uFloat: new Float32Array(44), uFloatH: new Float32Array(11) },
        },
        rocks: {
          style: 'basalt', cover: null, dirtColor: [0.11, 0.1, 0.095], layout: 'none', stage: 8, seed: 21, tint: [1.36, 1.23, 1.1],
          avoid: CRATERS.filter((c) => c[2] > 1.5 && c[1] > -60).map((c) => [c[0], c[1], c[2] * 1.2]),
          place: [
            { kind: 'slab', pos: [-15.5, -4], scale: 2.6, variant: 1 }, { kind: 'block', pos: [-14.2, -2.4], scale: 1.3, variant: 3 }, { kind: 'block', pos: [-11.2, 2.4], scale: 2.1, variant: 2 },
            { kind: 'slab', pos: [-7.8, 5.6], scale: 0.85, variant: 1 }, { kind: 'slab', pos: [18, -11], scale: 3.1, variant: 2 },
            { kind: 'block', pos: [15.9, -9.4], scale: 1.4, variant: 4 }, { kind: 'block', pos: [20.2, -12.8], scale: 1.8, variant: 0 }, { kind: 'slab', pos: [16.6, -13.6], scale: 1.2, variant: 3 },
            { kind: 'block', pos: [14.9, 2.6], scale: 2.0, variant: 0 }, { kind: 'block', pos: [-18, -9], scale: 2.8, variant: 0 }, { kind: 'block', pos: [8.3, 5.4], scale: 0.7, variant: 2 },
            { kind: 'slab', pos: [-27, -33], scale: 4.2, variant: 0 }, { kind: 'outcrop', pos: [31, -38], scale: 5, variant: 1 },
            { kind: 'slab', pos: [-19, -30], scale: 2.7, variant: 2 }, { kind: 'boulder', pos: [-20.8, -28.4], scale: 1.2, variant: 4 }, { kind: 'block', pos: [-16.8, -31.6], scale: 1.0, variant: 4 }, { kind: 'slab', pos: [-9, -38], scale: 3.2, variant: 0 },
            { kind: 'outcrop', pos: [17, -37], scale: 2.3, variant: 1, yaw: 1.9 }, { kind: 'boulder', pos: [15.2, -35.8], scale: 1.05, variant: 4 }, { kind: 'boulder', pos: [6, -37], scale: 1.3, variant: 1 },
            { kind: 'slab', pos: [23, -21], scale: 2.4, variant: 2 }, { kind: 'boulder', pos: [-21, -52], scale: 2.6, variant: 1 },
            { kind: 'outcrop', pos: [-9, -58], scale: 4.2, variant: 1 }, { kind: 'boulder', pos: [19, -68], scale: 2.9, variant: 4 },
            { kind: 'slab', pos: [3, -79], scale: 5.5, variant: 1 }, { kind: 'block', pos: [-27, -23], scale: 2.6, variant: 3, yaw: 3.9 },
            { kind: 'boulder', pos: [-35, -96], scale: 4.9, variant: 4, tint: [0.92, 0.84, 0.8] }, { kind: 'boulder', pos: [42, -104], scale: 5.5, variant: 4, yaw: 2.35, tilt: 0.75, squash: [0.85, 0.72, 1.1], tint: [0.92, 0.84, 0.8] },
            ...ejecta, ...litter,
          ],
        },
        singularityRocks: { draw: (w, f) => hooks.draw(w, f), shadow: (w, f) => hooks.shadow(w, f) },
      });
      bhLunarWorld(G, world);
      {
        const clear = [];
        for (let z = 14; z > -70; z -= 1.2) clear.push([riftX(z), z, riftWb(z) * 1.45 + 1.8]);
        const n = (k) => Math.max(1, Math.round(k * 0.42)), st = 8;
        for (const q of [
          { kind: 'block', count: n(36), ring: [st + 0.5, 18], scale: [0.14, 0.6], cluster: 5 },
          { kind: 'slab', count: n(8), ring: [st + 4, 26], scale: [0.4, 1.1] },
          { kind: 'stone', count: n(46), ring: [st * 0.9, st + 17], scale: [0.08, 0.34], bias: 2.6, cluster: 3, spread: 2.5 },
          { kind: 'scree', count: n(300), ring: [st * 0.7, st + 13], scale: [0.022, 0.1], bias: 2.4, cluster: 9, spread: 7 },
        ]) world.rocks.scatter({ ...q, avoid: clear });
      }
      bhStrewChips(world);

      const rnd = FX.rng(90211);
      const quat = (axis, a) => { const s = Math.sin(a / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a / 2)]; };
      const qrot = (q, v) => {
        const t = v3.cross([q[0], q[1], q[2]], v);
        const u = [t[0] + q[3] * v[0], t[1] + q[3] * v[1], t[2] + q[3] * v[2]];
        const w = v3.cross([q[0], q[1], q[2]], u);
        return [v[0] + 2 * w[0], v[1] + 2 * w[1], v[2] + 2 * w[2]];
      };
      const randAxis = () => v3.norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
      const inBall = (R) => { let x, y, z; do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; } while (x * x + y * y + z * z > 1); return [x * R, y * R, z * R]; };

      const rockMeshes = [[67, 11, 0.66], [28, 10, 0.74], [41, 12, 0.72], [93, 15, 0.62], [153, 19, 0.95], [208, 22, 0.9]].map(([seed, planes, rough]) =>
        ctx.mesh(rockGeometry(4, rockShape(seed, planes, rough * 0.8, 0.014, 0.08, 0.86, 2, 0.3), 0.76), { attribs: [4, 4, 4, 4, 4], max: 96 }));
      rockMeshes.push(ctx.mesh(rockGeometry(4, rockShape(1201, 11, 0.45, 0.012, 0.03, 0.8, 2, 0.2), 0.85), { attribs: [4, 4, 4, 4, 4], max: 4 }));
      const smallMeshes = [5, 6, 7, 8, 9, 10].map((k) => ctx.mesh(rockGeometry(2, rockShape(k * 7 + 3, 9 + (k % 3) * 3, 0.9, 0.012), 0.88), { attribs: [4, 4, 4, 4, 4], max: 320 }));
      const floaters = [
        [-5.8, 3.6, 0.6, 2.0, 0.0, [1.2, 0.85, 0.95]], [6.8, 0.2, 0.95, 3.8, 0.5, [1, 1, 1]], [-6.8, -6.5, 0.9, 3.0, 0.9, [1.15, 0.9, 0.8]], [3.6, -11.5, 0.5, 5.0, 0.2, [1.15, 0.92, 1]], [14, -13, 1.7, 4.6, 0.7, [1.05, 0.85, 0.95]],
        [-5.8, -16, 0.7, 2.6, 1.2, [1, 1, 1]], [3.9, 7.0, 0.3, 1.5, 0.35, [1, 1, 1]], [-16.5, -14, 1.9, 9.2, 0.4, [1.1, 0.9, 1]], [10.5, -3.5, 0.45, 2.4, 1.0, [1.15, 0.85, 0.9]], [10.0, -20, 0.8, 9.5, 1.15, [1.05, 0.9, 0.75]], [-9.5, -1.0, 0.3, 4.6, 1.3, [1, 1, 1]],
      ].map(([x, z, size0, up0, delay, squash], i) => {
        const size = size0 * (size0 > 0.6 ? 0.55 : 0.8), tt = (EYE[2] - z) / (EYE[2] - BH[2]);
        const up = up0 * (Math.abs(x - lerp(EYE[0], BH[0], tt)) < 5 ? 0.6 : 0.85);
        return { x, z, size, up, delay, squash, y: world.heightAt(x, z), axis: randAxis(), ang: rnd() * 6, mesh: i === 4 || i === 1 ? 2 : i === 0 || i === 3 ? 6 : i === 7 ? 3 : i % 3, turn: i === 0 ? quat([0, 1, 0], 3.1) : null, seed: rnd() };
      });
      for (const f of floaters) {
        const k = f.seed;
        f.squash = [Math.min(f.squash[0] * (0.95 + 0.2 * ((k * 7.7) % 1)), 1.15), Math.max(f.squash[1] * (0.92 + 0.2 * ((k * 13.1) % 1)), 0.92), f.squash[2] * (0.85 + 0.25 * ((k * 3.3) % 1))];
      }
      const stones = [];
      for (let i = 0; i < 170; i++) {
        let x, z, host = null;
        if (i < 110) {
          host = floaters[i % floaters.length];
          const a = rnd() * 6.283, d = host.size * (0.8 + rnd() * 2.2);
          x = host.x + Math.cos(a) * d; z = host.z + Math.sin(a) * d;
          const seen = (px, pz) => (px - EYE[0]) / (EYE[2] - pz), aside = seen(x, z) - seen(host.x, host.z), least = 1.7 * host.size / (EYE[2] - host.z);
          if (Math.abs(aside) < least) x = EYE[0] + (seen(host.x, host.z) + (aside < 0 ? -least : least)) * (EYE[2] - z);
        } else { x = (rnd() - 0.5) * 30; z = 9 - rnd() * 28; }
        const size = 0.035 + Math.pow(rnd(), 3) * 0.19;
        stones.push({ x, z, size, y: world.heightAt(x, z), up: (0.2 + rnd() * rnd() * 3.2) * (host ? 1 : 0.5), delay: (host ? host.delay : 0) + rnd() * 1.4, lifts: rnd() < (host ? 0.75 : 0.3),
          axis: randAxis(), ang: rnd() * 6, mesh: i % 6, seed: rnd() });
      }
      for (let i = 0; i < 190; i++) {
        const z = 7.5 - 37 * Math.pow(rnd(), 1.2);
        const x = riftX(z) + (rnd() < 0.5 ? -1 : 1) * (riftWb(z) * (0.75 + 0.3 * rnd()) + Math.pow(rnd(), 2) * 0.9);
        const size = (0.035 + Math.pow(rnd(), 5) * 0.42) * (1 - 0.55 * smoothstep(1.0, 7.0, z));
        const sx = riftX(z) + Math.sign(x - riftX(z)) * Math.max(Math.abs(x - riftX(z)), 1.45 * riftWb(z) + 0.62 + size);
        stones.push({ x: sx, z, size, y: world.heightAt(sx, z), up: 0.3 + rnd() * rnd() * 2.6, delay: rnd() * 1.6, lifts: rnd() < 0.1,
          axis: randAxis(), ang: rnd() * 6, mesh: i % 6, seed: rnd() });
      }
      const slabs = [];
      [1.0, -3.5, -7.5, -12, -16.5, -21.5, -27, -33, -40, -46, -10, -30].forEach((z0, i) => {
        const z = z0 + (rnd() - 0.5) * 1.6, side = i % 2 ? 1 : -1;
        const size = (0.45 + rnd() * 0.45) * (1 + 1.0 * (1 - smoothstep(-40, 0, z)));
        const x = riftX(z) + side * (riftWb(z) + 0.45 + size * 0.9 + rnd() * 0.5);
        slabs.push({ x, z, side, size, y: world.heightAt(x, z), yaw: (rnd() - 0.5) * 1.1, tilt: 0.25 + rnd() * 0.55, rise: 0.25 + rnd() * 0.95, part: rnd(), mesh: i % 4, seed: rnd() });
      });
      {
        const R = FX.rng(30211);
        for (let i = 0; i < 16; i++) {
          const z = 3 - i * 2.9 - R() * 1.6, side = R() < 0.5 ? -1 : 1, size = 0.2 + R() * R() * 0.55;
          const x = riftX(z) + side * (riftWb(z) * 1.35 + 0.2 + size * 0.7 + R() * 0.7);
          slabs.push({ x, z, side, size, y: world.heightAt(x, z), yaw: (R() - 0.5) * 2.2, tilt: 0.1 + R() * 0.6, rise: 0.15 + R() * 0.55, part: R(), mesh: (i + 1) % 4, seed: R() });
        }
      }
      const leanOver = (q, seed) => {
        const [x, y, z, w] = q, ux = 2 * (x * y - w * z), uy = 1 - 2 * (x * x + z * z), uz = 2 * (y * z + w * x);
        const flat = smoothstep(0.55, 0.95, Math.abs(uy)), sd = uy < 0 ? -1 : 1;
        if (flat <= 0) return q;
        const dx = ux * sd + 0.3 * Math.cos(seed * 9), dz = uz * sd + 0.3 * Math.sin(seed * 9), l = Math.hypot(dx, dz) || 1;
        return qmul(quat([dz / l, 0, -dx / l], 0.62 * flat * smoothstep(0.02, 0.3, l)), q);
      };
      const reachUp = ([x, y, z, w], s) => Math.hypot(2 * (x * y + w * z) * s[0], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z - w * x) * s[2]);
      const NCHUNK = 30;
      const chunks = [];
      for (let i = 0; i < NCHUNK; i++) {
        let x, z;
        if (i % 3 !== 2) {
          z = -8 - rnd() * 38;
          x = riftX(z) + (rnd() - 0.5) * riftWb(z) * 1.6;
        } else {
          z = -12 - rnd() * 34;
          rnd();
          x = riftX(z) + (rnd() - 0.5) * riftWb(z) * 1.6;
        }
        const h = world.heightAt(x, z);
        const size = 0.45 + Math.pow(rnd(), 2.0) * 1.3;
        const e1 = rnd(), e2 = rnd();
        const t0 = ((i * 7) % NCHUNK + rnd() * 0.6) * D / NCHUNK, dur = 4.2 + rnd() * 2.0, axis = randAxis(), turn = (rnd() - 0.5) * 3, seed = rnd();
        const spin = (turn < 0 ? -1 : 1) * (0.45 + 0.55 * Math.abs(turn) / 1.5);
        const sq = [rnd(), rnd(), rnd()];
        const squash = [1.2 + sq[0] * 0.4, 0.6 + sq[1] * 0.2, 0.8 + sq[2] * 0.25];
        const slant = (seed * 37.3) % 1;
        const pose = qmul(quat([0, 1, 0], ((seed * 91.7) % 1) * TAU), quat([Math.cos(slant * TAU), 0, Math.sin(slant * TAU)], 0.5 + 0.4 * ((seed * 53.9) % 1)));
        const b1 = rnd(), b2 = rnd(), b3 = rnd(), b4 = rnd(), b5 = rnd(), b6 = rnd();
        const back = v3.norm(v3.sub(BH, EYE)), sd = i % 2 ? 1 : -1, a = (e1 - 0.5) * 2.2 + (sd > 0 ? 0 : Math.PI), rr = (1.6 + 0.6 * Math.sqrt(e2)) * RS;
        const side1 = v3.norm(v3.cross(back, [0, 1, 0])), up1 = v3.cross(side1, back);
        const out = v3.add(v3.scale(side1, Math.cos(a)), v3.scale(up1, Math.sin(a) * 0.7));
        const E = v3.add(v3.add(BH, v3.scale(back, 3 + 5 * b1)), v3.scale(out, rr));
        chunks.push({
          size, t0, dur, axis, spin, pose, mesh: i % 3, seed, squash, accel: 1.8 + 0.8 * b6,
          p0: [x, h - size * (0.13 + reachUp(leanOver(pose, seed), squash)), z], p1: [x + sd * (2 + 9 * b2), h + 6 + b3 * 12, z - 6 - b4 * 12],
          p2: v3.add(E, [out[0] * (14 + 14 * b5), out[1] * (6 + 8 * b5) - 3, 14 + b3 * 10]), p3: E,
        });
      }
      {
        const R = FX.rng(555);
        for (const c of chunks) {
          c.sats = [0, 1, 2, 3, 4].map((k) => {
            const d = v3.norm([(k % 2 ? 1 : -1) * (0.7 + 0.3 * R()), (R() - 0.5) * 0.4, (R() - 0.5) * 0.9]);
            return { d: v3.scale(d, c.size * (1.7 + 1.8 * R())), size: c.size * (0.12 + 0.26 * R() * R() + (k === 0 ? 0.1 : 0)),
              lag: 0.004 + 0.05 * R() * R(), axis: v3.norm([R() - 0.5, R() - 0.5, R() - 0.5]), spin: (R() - 0.5) * 4, mesh: (k + Math.floor(R() * 3)) % 6, seed: R(),
              squash: [0.75 + 0.6 * R(), 0.45 + 0.4 * R(), 0.6 + 0.6 * R()] };
          });
        }
      }
      const riders = [];
      {
        const R = FX.rng(8642);
        const KNOTS = [[0.05, 0.55], [0.13, 0.5], [0.31, 0.47], [0.36, 0.52], [0.66, 0.45]];
        for (let i = 0; i < 100; i++) {
          const loose = i % 4 === 0;
          const [at, v] = KNOTS[Math.floor(R() * R() * KNOTS.length + (loose ? 2 : 0)) % KNOTS.length];
          const spread = (R() - 0.5) * (R() + R()) * (loose ? 0.32 : 0.07);
          const big = R();
          riders.push({ h1: ((at + spread) % 1 + 1) % 1, v: v * (0.985 + 0.03 * R()), a0: R() * TAU, rim: 0.1 + 0.6 * R() * R(), rho: 0.15 + (loose ? 3.6 : 1.5) * R() * R(),
            size: 0.055 + 0.62 * Math.pow(big, 5) + (big > 0.985 ? 0.4 : 0), axis: v3.norm([R() - 0.5, R() - 0.5, R() - 0.5]), spin: (R() - 0.5) * 3, mesh: i % 6, seed: R(), squash: [0.7 + 0.7 * R(), 0.45 + 0.55 * R(), 0.6 + 0.7 * R()] });
        }
        for (const [at, sz, rho] of [[0.69, 1.75, 0.6], [0.745, 0.8, 1.9], [0.98, 1.05, 1.1]]) {
          riders.push({ h1: at, v: 0.23, a0: R() * TAU, rim: 0.2 + 0.2 * R(), rho, big: true,
            size: sz, axis: v3.norm([R() - 0.5, R() - 0.5, R() - 0.5]), spin: (R() - 0.5) * 1.1, mesh: Math.floor(R() * 6) % 6, seed: R(), squash: [1.0 + 0.25 * R(), 0.62 + 0.2 * R(), 0.75 + 0.3 * R()] });
        }
      }
      const chunkPos = (c, u, off) => {
        const w = Math.pow(sat(u), c.accel), a = 1 - w;
        const b0 = a * a * a, b1 = 3 * a * a * w, b2 = 3 * a * w * w, b3 = w * w * w;
        return [0, 1, 2].map((k) => b0 * c.p0[k] + b1 * c.p1[k] + b2 * (c.p2[k] + off[k] * 0.7) + b3 * (c.p3[k] + off[k]));
      };
      const liftAt = (t, delay) => {
        const u = wrap(t - delay);
        const one = (x) => (0.09 * smoothstep(1.6, 1.82, x) + 0.91 * smoothstep(2.05, 6.4, x) + 0.018 * Math.sin((x - 1.6) * 6.3) * smoothstep(1.8, 2.4, x) * (1 - smoothstep(3.0, 6.4, x))) * (1 - smoothstep(8.2, 10.8, x));
        return Math.max(one(u), one(u + D));
      };

      const offDisk = (pos, size) => {
        const d = v3.sub(pos, v3.add(EYE, skyOff)), l = v3.len(d);
        if (l < 30) return 1;
        const on = 1 - smoothstep(0.75, 1.15, Math.hypot((d[0] / l - HOLE_DIR[0]) / 0.36, (d[1] / l - HOLE_DIR[1]) / 0.11));
        return 1 - on * (1 - smoothstep(0.0058, 0.0126, size / l)) * smoothstep(30, 45, l);
      };
      const put = (counts, mesh, pos, size0, q, axis, k, heat, seed, dust, squash) => {
        const size = size0 * offDisk(pos, size0);
        if (size < 0.004) return;
        const n = counts.get(mesh) || 0;
        if (n >= mesh.max) return;
        mesh.data.set([pos[0], pos[1], pos[2], size, q[0], q[1], q[2], q[3], axis[0], axis[1], axis[2], k, heat, seed, dust, 0,
          squash ? squash[0] : 1, squash ? squash[1] : 1, squash ? squash[2] : 1, 0], n * mesh.stride);
        counts.set(mesh, n + 1);
      };
      const UP = [0, 1, 0];
      const putRocks = (t, heave, off) => {
        const counts = new Map();
        const w = TAU * wrap(t) / D;
        for (const f of floaters) {
          const l = liftAt(t, f.delay);
          const tremble = liftAt(t + 1.0, f.delay) * (1 - smoothstep(0.02, 0.25, l));
          const p = [
            f.x + toHole[0] * l * f.up * 0.45 + Math.sin(t * TAU * 6.5 + f.seed * 9) * 0.02 * tremble,
            f.y + heaveAt(f.x, f.z, heave) + f.size * 0.32 * f.squash[1] + l * f.up * (1 + 0.06 * Math.sin(w * 3 + f.seed * 7)),
            f.z + toHole[2] * l * f.up * 0.35,
          ];
          const shape = v3.norm([f.axis[0], f.axis[1] * 0.4, f.axis[2]]);
          const tumble = quat(f.axis, f.ang * (f.squash[1] < 1 ? 0.1 : 1) + l * 1.8 * (f.seed < 0.5 ? -1 : 1) * (0.6 + Math.abs(Math.sin(f.seed * 20))) + l * 0.25 * Math.sin(w * 2 + f.seed * 5));
          const rock_ = qmul(quat(v3.norm([f.axis[2], f.axis[0], -f.axis[1]]), l * (0.45 * Math.sin(w * 3 + f.seed * 11) + 0.2 * Math.sin(w * 7 + f.seed * 4))), f.turn ? qmul(f.turn, tumble) : tumble);
          put(counts, rockMeshes[f.size < 0.6 && f.size < 0.022 * (EYE[2] - f.z) ? f.mesh % 3 : f.mesh], p, f.size, rock_, shape, 0.92 + 0.22 * f.seed, 0, f.seed, 1 - 0.8 * smoothstep(0.0, 0.35, l), f.squash);
        }
        for (const s of stones) {
          const l = s.lifts ? liftAt(t, s.delay) : 0;
          const p = [s.x + toHole[0] * l * s.up * 0.8, s.y + heaveAt(s.x, s.z, heave) + s.size * 0.3 + l * l * s.up * 1.3, s.z + toHole[2] * l * s.up * 0.8];
          put(counts, s.size < 0.012 * (EYE[2] - s.z) ? smallMeshes[s.mesh] : rockMeshes[s.mesh % 3], p, s.size, quat(s.axis, s.ang + l * (3 + 5 * s.seed)), UP, 0.55 + 0.4 * s.seed, 0, s.seed, 1 - 0.5 * l,
            [0.65 + 0.7 * ((s.seed * 7.31) % 1), 0.45 + 0.6 * ((s.seed * 13.7) % 1), 0.7 + 0.65 * ((s.seed * 3.9) % 1)]);
        }
        const open = heave;
        for (const s of slabs) {
          const lift = heaveAt(s.x - s.side * 0.4, s.z, heave);
          const x = s.x + s.side * open * (0.35 + 0.75 * s.part);
          const pos = [x, s.y + lift * 0.8 + s.size * 0.1 + open * s.rise * 0.6, s.z];
          const tilt = s.side * (0.08 + open * s.tilt * 1.1 + 0.015 * Math.sin(TAU * wrap(t) / D * 11 + s.seed * 30) * open);
          const q1 = quat(UP, s.yaw), q2 = quat([0, 0, 1], tilt);
          const q = [
            q2[3] * q1[0] + q2[0] * q1[3] + q2[1] * q1[2] - q2[2] * q1[1],
            q2[3] * q1[1] - q2[0] * q1[2] + q2[1] * q1[3] + q2[2] * q1[0],
            q2[3] * q1[2] + q2[0] * q1[1] - q2[1] * q1[0] + q2[2] * q1[3],
            q2[3] * q1[3] - q2[0] * q1[0] - q2[1] * q1[1] - q2[2] * q1[2],
          ];
          put(counts, rockMeshes[s.mesh], pos, s.size, q, UP, 1, 0, s.seed, 0.8, [1.15, 0.55, 1.0]);
        }
        for (const c of chunks) {
          const u = wrap(t - c.t0) / c.dur;
          if (u >= 1) continue;
          const p = chunkPos(c, u, off);
          const next = chunkPos(c, u + 0.015, off);
          const vel = v3.norm(v3.sub(next, p));
          const stretch = 1 + 1.2 * smoothstep(0.55, 0.95, u);
          const heat = 0.2 * (1 - smoothstep(0.04, 0.26, u)) + 0.72 * smoothstep(0.7, 0.96, u);
          const dwindle = lerp(1, lerp(0.12, 1, smoothstep(3.0, 9.0, holeAngle(v3.sub(p, off)) * holeDist / RS)), smoothstep(40, 52, v3.len(v3.sub(p, EYE))));
          const speck = (at, sz) => { const far_ = v3.len(v3.sub(at, v3.add(EYE, off))); return lerp(1, smoothstep(0.0034, 0.0058, sz / far_), smoothstep(40, 52, far_)); };
          const seen0 = speck(p, c.size * dwindle);
          if (seen0 > 0.01) put(counts, rockMeshes[c.mesh], p, c.size * dwindle * seen0, leanOver(qmul(quat(c.axis, c.spin * (0.5 * u + u * u) * c.dur), c.pose), c.seed), vel, stretch, heat, c.seed, 0.12 * (1 - u), c.squash);
          for (const q of c.sats) {
            const us = Math.max(u - q.lag, 0), spread = 0.8 + 0.7 * us;
            const at = v3.add(chunkPos(c, us, off), v3.scale(q.d, spread));
            const seen = speck(at, q.size * dwindle);
            if (seen > 0.01) put(counts, smallMeshes[q.mesh], at, q.size * dwindle * seen, quat(q.axis, q.spin * u * c.dur), vel, stretch, heat * 0.8, q.seed, 0.1 * (1 - u), q.squash);
          }
        }
        return counts;
      };

      const seeds = [[1, 0.2, 0.1], [-1, -0.15, 0.25], [0.1, 1, -0.2], [-0.2, -1, -0.1], [0.15, 0.1, 1], [-0.1, 0.2, -1]]
        .map((d) => ({ p: v3.norm(v3.add(v3.norm(d), [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3])), w: 0.17 + rnd() * 0.17 }));
      for (let i = 0; i < 140 && seeds.length < NPART; i++) {
        const y = 1 - 2 * ((i * 0.618034) % 1), a = i * 2.39996, s = Math.sqrt(1 - y * y);
        const p = v3.norm([Math.cos(a) * s + (rnd() - 0.5) * 0.3, y + (rnd() - 0.5) * 0.3, Math.sin(a) * s + (rnd() - 0.5) * 0.3]);
        if (seeds.every((q, k) => v3.len(v3.sub(p, q.p)) > (k < 6 ? 0.55 : 0.2))) seeds.push({ p, w: 0 });
      }
      while (seeds.length < NPART) seeds.push({ p: randAxis(), w: 0 });
      const flats = [[0.62, 0.48, 0.62, 0.89], [-0.72, -0.2, 0.66, 0.94], [0.15, -0.93, -0.33, 0.9], [-0.35, 0.85, -0.38, 0.92],
        [0.1, 0.22, 0.97, 0.84], [-0.45, 0.72, 0.52, 0.86], [0.9, -0.28, -0.33, 0.95], [-0.78, -0.56, -0.28, 0.84]]
        .map((f) => [...v3.norm(f.slice(0, 3)), f[3]]);
      const boulderRng = FX.rng(7711);
      const boulders = [];
      for (let i = 0; i < 64; i++) {
        const y = boulderRng() * 2 - 1, a = boulderRng() * TAU, q = Math.sqrt(1 - y * y), c = [q * Math.cos(a), y, q * Math.sin(a)];
        const e = v3.norm(v3.cross(c, [boulderRng() - 0.5, boulderRng() - 0.5, boulderRng() - 0.5]));
        const w = 0.032 + 0.17 * Math.pow(boulderRng(), 4);
        boulders.push({ c, e, w, k: 0.45 + 0.4 * boulderRng(), h: w * (0.18 + 0.3 * boulderRng()) });
      }
      boulders[4].h = 0; boulders[16].h = 0;
      flats.push([...v3.norm([-0.92, 0.2, -0.34]), 1.02]);
      let cutBack = 0;
      const moonShape = (n) => {
        let r = 1 / Math.hypot(n[0] / 1.22, n[1] / 0.85, n[2] / 0.98);
        r += 0.085 * (0.3 - Math.abs(vnoise(n[0] * 2.1, n[1] * 2.1, n[2] * 2.1, 213)));
        r += 0.17 * vnoise(n[0] * 1.35, n[1] * 1.35, n[2] * 1.35, 201) + 0.085 * vnoise(n[0] * 2.7, n[1] * 2.7, n[2] * 2.7, 202);
        r += 0.065 * (Math.abs(vnoise(n[0] * 3.3, n[1] * 3.3, n[2] * 3.3, 214)) - 0.2) + 0.022 * (Math.abs(vnoise(n[0] * 8.3, n[1] * 8.3, n[2] * 8.3, 215)) - 0.2);
        cutBack = 0;
        for (const f of flats) {
          const d = n[0] * f[0] + n[1] * f[1] + n[2] * f[2];
          if (d > 0.3) {
            const rr = (f[3] + (f === flats[flats.length - 1] ? 0 : 0.075 * vnoise(n[0] * 3.1, n[1] * 3.1, n[2] * 3.1, 216))) / d, h = sat(0.5 + 0.5 * (r - rr) / 0.16), r0 = r;
            r = lerp(r, rr, h) - 0.16 * h * (1 - h);
            if (f === flats[flats.length - 1]) cutBack = r0 - r;
          }
        }
        const field = smoothstep(-0.08, 0.22, vnoise(n[0] * 1.7, n[1] * 1.7, n[2] * 1.7, 209));
        for (const b of boulders) {
          const dx = n[0] - b.c[0], dy = n[1] - b.c[1], dz = n[2] - b.c[2], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > 5 * b.w * b.w) continue;
          const al = dx * b.e[0] + dy * b.e[1] + dz * b.e[2];
          const q = Math.sqrt(Math.max(d2 - al * al * (1 - b.k * b.k), 0)) / b.w * (1 + 0.45 * vnoise(n[0] * 14, n[1] * 14, n[2] * 14, 206));
          if (q < 1) r += (0.85 + 5.0 * Math.max(0, b.w - 0.08)) * b.h * smoothstep(1.0, 0.55, q) * (0.9 + 0.3 * vnoise(n[0] * 17, n[1] * 17, n[2] * 17, 207)) * (0.12 + 0.95 * field);
        }
        r += (0.025 + 0.015 * field) * vnoise(n[0] * 6.5, n[1] * 6.5, n[2] * 6.5, 203) + (0.006 + 0.012 * field) * vnoise(n[0] * 15, n[1] * 15, n[2] * 15, 204)
          + (0.001 + 0.0025 * field) * vnoise(n[0] * 34, n[1] * 34, n[2] * 34, 205);
        const bed = (n[0] * 0.35 + n[1] * 0.82 - n[2] * 0.3 + 0.09 * vnoise(n[0] * 2.3, n[1] * 2.3, n[2] * 2.3, 210) + 0.035 * vnoise(n[0] * 7, n[1] * 7, n[2] * 7, 211)) * 5.3;
        const step_ = bed - Math.floor(bed);
        r += 0.008 * (smoothstep(0.0, 0.7, step_) - smoothstep(0.84, 1.0, step_) - 0.4) * smoothstep(-0.15, 0.2, vnoise(n[0] * 1.2, n[1] * 1.2, n[2] * 1.2, 212));
        return r;
      };
      const bowls = [];
      const qBreak = quat(v3.norm([0.3, 0.9, 0.2]), 0.7 + TD * 0.16);
      const bodyQuat = (tau) => qmul(quat(v3.norm([0.8, 0.45, 0.35]), -0.55 * (TD - Math.min(tau, TD))), qBreak);
      const tipDirs = [2.2, 2.8, 3.4].map((tau) => {
        const q = bodyQuat(tau);
        return qrot([-q[0], -q[1], -q[2], q[3]], v3.scale(tidalAxis(tau), -1));
      });
      const again = FX.rng(4242);
      const clear = (c, w) => tipDirs.every((t) => v3.dot(c, t) < Math.cos(0.7)) && bowls.every((b) => b.w <= 0.09 || v3.len(v3.sub(c, b.c)) >= 2 * (w + b.w));
      for (let i = 0; i < NBOWL; i++) {
        let c = i < 3 ? v3.norm([[-0.55, 0.35, 0.76], [0.2, -0.82, 0.5], [0.25, 0.3, -0.92]][i]) : randAxis();
        let w = i < 3 ? [0.31, 0.07, 0.34][i] : 0.022 + 0.07 * Math.pow(rnd(), 2) + 0.34 * Math.pow(rnd(), 9);
        if (i >= 3 && !clear(c, w)) {
          let k = 0;
          while (k < 40 && !clear(c, w)) { c = v3.norm([again() - 0.5, again() - 0.5, again() - 0.5]); k++; }
          if (!clear(c, w)) w = 0.06;
        }
        bowls.push({ c, w });
      }
      bowls[18].w = 0.045;
      bowls[3] = { c: v3.norm([0.72, 0.69, -0.12]), w: 0.37 };
      bowls.forEach((b, i) => { if (i !== 3 && b.w > 0.09 && v3.len(v3.sub(b.c, bowls[3].c)) < 2.2 * (b.w + bowls[3].w)) b.w = 0.06; });
      for (const [k, c, w] of [[5, [0.347, 0.787, 0.51], 0.13], [6, [0.665, 0.366, -0.651], 0.095]]) {
        bowls[k] = { c: v3.norm(c), w };
        bowls.forEach((b, i) => { if (i !== 3 && i !== 5 && i !== 6 && b.w > 0.09 && v3.len(v3.sub(b.c, bowls[k].c)) < 1.6 * (b.w + w)) b.w = 0.06; });
      }
      const radius = (n) => {
        let r = moonShape(n);
        const warp = 1 + 0.14 * vnoise(n[0] * 6, n[1] * 6, n[2] * 6, 4);
        for (const b of bowls) {
          const q = v3.len(v3.sub(n, b.c)) / b.w * warp;
          if (q < 1.6) r += b.w * ((b.w > 0.3 ? -0.07 : -0.12) * (1 - smoothstep(0.3, 1.0, q)) + (b.w > 0.3 ? 0.05 * (0.7 + vnoise(n[0] * 7, n[1] * 7, n[2] * 7, 17)) : 0.05 * Math.max(0, vnoise(n[0] * 9, n[1] * 9, n[2] * 9, 17))) * Math.exp(-Math.pow((q - 1.06) / 0.17, 2)));
        }
        return r;
      };
      const geo = moonletGeometry(radius, seeds, 6, () => cutBack);
      const body = ctx.mesh(geo, { attribs: [4], max: 1 });
      const partC = new Float32Array(NPART * 4);
      for (const [i, share] of [[0, 0.6], [35, 0.82], [36, 0.62], [37, 0.8]]) {
        const P = geo.positions, N = geo.normals, list = [];
        for (let o = 0; o < P.length; o += 3) {
          const code = Math.floor(Math.hypot(N[o], N[o + 1], N[o + 2]) - 0.5);
          if ((code >= 100 ? code - 100 : code) === i) list.push([P[o], P[o + 1], P[o + 2]]);
        }
        const c = v3.scale(list.reduce((a, q) => v3.add(a, q), [0, 0, 0]), 1 / Math.max(list.length, 1));
        const r = list.map((q) => v3.len(v3.sub(q, c))).sort((a, b) => a - b);
        partC.set([c[0], c[1], c[2], r[Math.floor(r.length * share)] || 0], i * 4);
      }
      const qTD = bodyQuat(TD), axisTD = tidalAxis(TD), cTD = centreAt(TD);
      const offsetOf = (local) => deform(qrot(qTD, v3.scale(local, BODY_R)), axisTD, kAt(TD), taperAt(TD));
      const PUSH = 0.4;
      const PART = 0.07;
      const GAP = 0.11;
      const groupOf = geo.centre.map((c) => {
        const d = v3.norm(c);
        let best = 0, bd = -9;
        for (let g = 0; g < 6; g++) { const q = v3.dot(d, seeds[g].p); if (q > bd) { bd = q; best = g; } }
        return best;
      });
      const massMid = [0, 1, 2, 3, 4, 5].map((g) => {
        let P = [0, 0, 0], n = 0;
        geo.centre.forEach((c, i) => { if (groupOf[i] === g) { P = v3.add(P, c); n++; } });
        return n ? v3.scale(P, 1 / n) : [0, 0, 0];
      });
      const partedAt = (o, axis, g, mid) => v3.add(o, v3.add(v3.scale(v3.norm(o), PUSH * g), v3.scale(axis, v3.dot(o, axis) * PART * g * g + v3.dot(mid, axis) * GAP * g * g)));
      const shardAt = geo.centre.map((c, i) => v3.add(cTD, partedAt(offsetOf(c), axisTD, 1, offsetOf(massMid[groupOf[i]]))));
      const beyond = (P) => clamp(v3.dot(v3.sub(P, cTD), axisTD) / (BODY_R * kAt(TD)), -1, 1);
      const sheared = (piece, P) => { piece.spread = beyond(P); piece.rush *= 1 - 0.35 * piece.spread; return piece; };
      const jit = (a) => [(rnd() - 0.5) * a, (rnd() - 0.5) * a, (rnd() - 0.5) * a];
      const groups = [0, 1, 2, 3, 4, 5].map((g) => {
        let P = [0, 0, 0], n = 0;
        shardAt.forEach((p, i) => { if (groupOf[i] === g) { P = v3.add(P, p); n++; } });
        P = n ? v3.scale(P, 1 / n) : cTD;
        const view = v3.norm(v3.sub(cTD, EYE));
        const rel_ = v3.add(v3.sub(P, cTD), [0, 1e-3, 0]), along_ = v3.dot(rel_, axisTD);
        let out = v3.norm(v3.add(v3.scale(axisTD, 2.6 * along_), v3.scale(v3.sub(rel_, v3.scale(axisTD, along_)), 0.3)));
        out = v3.norm(v3.sub(out, v3.scale(view, 0.5 * v3.dot(out, view))));
        const reach = clamp(v3.len(v3.sub(P, cTD)) / (0.6 * BODY_R), 0.3, 1.4);
        return { P, axis: randAxis(), spin: (g % 2 ? 1 : -1) * (0.45 + rnd() * 0.75), jolt: v3.add(v3.scale(out, (4.4 + rnd() * 3.0) * reach), jit(1.1)),
          rush: 0.74 + 0.52 * ((g * 0.618034 + 0.2) % 1), delay: 0.25 * ((g * 0.381966 + 0.1) % 1) };
      });
      const brittle = (g) => g === 2 || g === 3;
      const shards = geo.centre.map((c, i) => {
        const g = groups[groupOf[i]];
        const piece = pieceAt(shardAt[i], { c, g: groupOf[i], rel: v3.sub(shardAt[i], g.P), axis: randAxis(), spin: (rnd() - 0.5) * 2.2, jolt: jit(1.1), part: (i * 0.618034) % 1, rush: g.rush * (0.84 + 0.32 * rnd()) });
        if (brittle(piece.g)) piece.jolt = v3.add(piece.jolt, v3.scale(v3.norm([hash3(i, 1, 0, 91) - 0.5, hash3(i, 2, 0, 91) - 0.5, hash3(i, 3, 0, 91) - 0.5]), 3.2));
        return sheared(piece, shardAt[i]);
      });
      shards[34].kick = [2.8, 3.0, 0.4];
      const rubble = [];
      for (let i = 0; i < 420; i++) {
        const big = rnd() < 0.12, at = v3.add(cTD, offsetOf(inBall(0.95)));
        rubble.push(sheared(pieceAt(at, { size: (big ? 0.45 + rnd() * 0.65 : 0.045 + Math.pow(rnd(), 4) * 0.46), axis: randAxis(), spin: (rnd() - 0.5) * 6, mesh: i % 6, seed: rnd(),
          rush: 0.72 + rnd() * 0.58, jolt: jit(5.2), delay: 0.25 * ((i * 0.618034) % 1) }), at));
      }
      const fine = FX.rng(31337);
      for (let i = 0; i < 180; i++) {
        let x, y, z;
        for (let k = 0; k < 8; k++) { x = fine() * 2 - 1; y = fine() * 2 - 1; z = fine() * 2 - 1; if (x * x + y * y + z * z <= 1) break; }
        const at = v3.add(cTD, offsetOf(v3.scale([x, y, z], Math.min(0.95, 0.95 / Math.max(Math.hypot(x, y, z), 1e-3)))));
        rubble.push(sheared(pieceAt(at, { size: 0.035 + Math.pow(fine(), 4) * 0.32, axis: v3.norm([fine() - 0.5, fine() - 0.5, fine() - 0.5]), spin: (fine() - 0.5) * 8, mesh: i % 6, seed: fine(),
          rush: 0.66 + fine() * 0.74, jolt: [(fine() - 0.5) * 4.5, (fine() - 0.5) * 4.5, (fine() - 0.5) * 4.5], delay: 0.25 * fine() }), at));
      }
      rubble[239].turn = rubble[245].turn = 0.75;
      rubble[60].size = 0;
      const flakes = [];
      for (let i = 0; i < 80; i++) flakes.push({ t0: 1.3 + rnd() * 2.4, life: 1.2 + rnd() * 1.3, q: jit(1.1), size: 0.08 + Math.pow(rnd(), 3) * 0.42, axis: randAxis(), spin: (rnd() - 0.5) * 8, mesh: i % 6, seed: rnd() });
      const loose = FX.rng(2718);
      for (let i = 0; i < 100; i++) {
        flakes.push({ t0: 1.3 + loose() * 2.3, life: 1.6 + loose() * 1.2, q: [(loose() - 0.5) * 1.1, (loose() - 0.5) * 1.1, (loose() - 0.5) * 1.1],
          size: 0.09 + Math.pow(loose(), 4) * 0.85, axis: v3.norm([loose() - 0.5, loose() - 0.5, loose() - 0.5]), spin: (loose() - 0.5) * 5, mesh: i % 6, seed: loose() });
      }
      const flakeAt = (fl, tau) => {
        const rel = tau - fl.t0, c0 = centreAt(fl.t0), a = tidalAxis(fl.t0);
        const root = v3.add(c0, deform(v3.scale(v3.norm(v3.add(v3.scale(a, -0.6), v3.scale(fl.q, 2.2))), BODY_R * 1.08), a, kAt(fl.t0), taperAt(fl.t0)));
        const ride = v3.scale(v3.sub(centreAt(Math.min(tau, TD)), c0), Math.exp(-1.2 * rel));
        const stray = v3.scale([fl.q[0] - 0.1, fl.q[2], fl.q[1]], 1.1 * rel);
        const free = v3.add(v3.add(v3.add(root, ride), stray), v3.scale(a, -(2.2 * rel + 2.0 * rel * rel)));
        const x = clamp(rel * (0.22 + 0.2 * rel), 0, 1);
        const u0 = clamp(v3.dot(v3.sub(root, P0), PD) / v3.dot(PD, PD), 0.0, 0.5);
        const on = lift(v3.add(pathAt(lerp(u0, 0.86, x)), v3.scale(stray, 0.8 * (1 - x))), bowAt(lerp(u0, 0.86, x), u0));
        const w = smoothstep(0.05, 0.9, rel);
        return [lerp(free[0], on[0], w), lerp(free[1], on[1], w), lerp(free[2], on[2], w)];
      };

      flakes[35].size = 0;

      const holeDir = v3.sub(BH, EYE), holeDist = v3.len(holeDir);
      const holeAngle = (p) => {
        const a = v3.sub(p, EYE);
        return Math.acos(clamp(v3.dot(a, holeDir) / (v3.len(a) * holeDist), -1, 1));
      };
      const visAt = (p) => {
        if (v3.len(v3.sub(p, EYE)) <= holeDist) return 1;
        return smoothstep(2.7 * RS / holeDist, 4.2 * RS / holeDist, holeAngle(p));
      };

      const seedU = new Float32Array(NPART * 4), bowlU = new Float32Array(NBOWL * 4);
      seeds.forEach((s, i) => seedU.set([...s.p, s.w], i * 4));
      const groupU = Float32Array.from(groupOf);
      bowls.forEach((b, i) => bowlU.set([...b.c, b.w], i * 4));
      const strata = v3.norm([0.35, 0.82, -0.3]);
      const uShard = new Float32Array(NPART * 4), uSpin = new Float32Array(NPART * 4), uSpag = new Float32Array(NPART * 4), uCentre = new Float32Array(NPART * 4);
      const bodyProg = ctx.program(world.defines + BODY_FS, { vs: world.defines + BODY_VS, name: 'blackhole/moonlet' });
      const rep = (src, a, b) => { if (!src.includes(a)) throw new Error('blackhole: missing ' + a); return src.replace(a, b); };
      let DEBRIS_FS = rep(ROCK_FS, 'void main(){', BH_FX_GLSL + '\nvoid main(){');
      DEBRIS_FS = rep(DEBRIS_FS, 'o = vec4(col, 1.0);', 'col += s.albedo * uWSunColor * 0.07 * smoothstep(3.0, 8.0, vPos.y) * pow(1.0 - saturate(dot(ng, v)), 3.0) * saturate(dot(ng, uWSunDir) * 0.8 + 0.45) * mix(1.0, 0.3, smoothstep(28.0, 50.0, length(vPos - uCamPos)));\n  col += s.albedo * (uWSunColor * 0.06 * sq(1.0 - saturate(dot(ng, v))) * saturate(dot(ng, uWSunDir) * 0.8 + 0.6) + vec3(0.04, 0.023, 0.013) * saturate(0.7 - 0.6 * ng.y) * s.ao + vec3(0.044, 0.042, 0.068) * sq(saturate(dot(s.n, vec3(-0.66, 0.5, 0.56)))) * s.ao) * smoothstep(0.6, 2.2, vPos.y) * (1.0 - aloft) * mix(1.0, 0.45, smoothstep(18.0, 36.0, length(vPos - uCamPos)));\n  col *= mix(vec3(1.0), vec3(0.62, 0.46, 0.34), sunk_ * aloft);\n  float away_ = length(vPos - uCamPos);\n  vec3 dv_ = normalize(vPos - uCamPos) - uHole.xyz;\n  float onDisk_ = (1.0 - smoothstep(0.6, 1.15, length(dv_.xy / vec2(0.34, 0.1)))) * smoothstep(40.0, 58.0, away_);\n  col = (col * (1.0 - 0.75 * onDisk_) + bhFxImmerse(s, vPos, ng, v) * (1.0 - 0.45 * sunk_) * (1.0 - 0.8 * onDisk_) + bhFxWrap(vPos, ng, v) * (1.0 - 0.35 * sunk_) * mix(0.2, 1.0, aloft) * (0.2 + 1.3 * sq(saturate(0.45 + 0.8 * dot(ng, L))))) * bhFxHidden(vPos);\n  col *= mix(vec3(1.0), mix(vec3(0.62, 0.64, 0.74), vec3(1.12, 0.94, 0.8), fract(vMore.z * 7.9)) * (0.5 + 0.85 * fract(vMore.z * 31.7)), aloft * (1.0 - sunk_));\n  float lowFar_ = (1.0 - smoothstep(13.0, 19.0, vPos.y)) * smoothstep(55.0, 75.0, away_);\n  float inAir = (0.07 * smoothstep(14.0, 40.0, away_) * (1.0 - smoothstep(60.0, 80.0, away_)) + 0.4 * (1.0 - exp(-max(away_ - 45.0, 0.0) / 130.0)) * (0.3 + 0.7 * exp(-max(vPos.y, 0.0) / 12.0))) * smoothstep(2.0, 5.0, vPos.y);\n  col = mix(col, vec3(0.03, 0.027, 0.062) + vec3(0.19, 0.092, 0.032) * pow(saturate(dot(-v, uWSunDir)), 5.0) * (uWSunColor.r / 4.1), inAir);\n  float limb_ = 1.0 - saturate(dot(ng, v));\n  col += vec3(0.3, 0.13, 0.036) * onDisk_ * (1.3 * limb_ * limb_ * limb_ * limb_) * sq(saturate(0.35 + 0.75 * dot(ng, L))) * (0.6 + 0.8 * s.height);\n  vec3 nm_ = normalize(mix(ng, s.n, 0.6));\n  float lm_ = 1.0 - saturate(dot(nm_, v));\n  col += onDisk_ * (vec3(0.3, 0.12, 0.03) * lm_ * lm_ * saturate(0.5 + 0.5 * dot(nm_, L)) + s.albedo * vec3(0.72, 0.36, 0.14) * sq(saturate(0.45 + 0.6 * dot(nm_, vec3(-0.55, -0.7, 0.45)))) * (0.35 + 1.3 * s.height)) * mot_ * bhFxHidden(vPos);\n  o = vec4(col, 1.0);');
      DEBRIS_FS = rep(DEBRIS_FS, 'uniform vec3 uBH, uDisk;', 'uniform vec3 uBH;');
      DEBRIS_FS = rep(DEBRIS_FS, 'vec3 col = bhGroundLight(s, vPos + ng * 0.7 + vec3(0.0, (s.height - 0.5) * 0.9, 0.0), v, sh * (1.0 - far));',
        'bhGrainOn = 0.0;\n  float aloft = smoothstep(46.0, 72.0, length(vPos - uCamPos));\n  s.n = normalize(s.n + aloft * 1.3 * (noiseT(vLocal * 1.9 + 0.17).gba - 0.5));\n  s.albedo *= mix(vec3(1.0), mix(vec3(0.34, 0.33, 0.35), vec3(0.58, 0.46, 0.36), fract(vMore.z * 13.7)) * (0.5 + fract(vMore.z * 29.3)) * clamp(1.0 + 3.0 * (noiseT(vLocal * 0.05 + 0.31).r - 0.5), 0.6, 1.4), aloft);\n  vec3 col = bhGroundLight(s, vPos + ng * 0.7 + vec3(0.0, (s.height - 0.5) * 0.9, 0.0), v, sh * (1.0 - far)) * (1.0 - 0.8 * aloft);');
      DEBRIS_FS = rep(DEBRIS_FS, 'col += bhMatte(s.n, v, L, s.albedo) * uDisk * far * 1.5;',
        'float dh_ = dot(vPos - uBH, uN), dr_ = length(vPos - uBH - uN * dh_);\n  float sunk_ = exp(-sq(dh_ / 5.5)) * (1.0 - smoothstep(40.0, 50.0, dr_));\n  vec3 a_ = vPos - uCamPos;\n  sunk_ = max(sunk_, (1.0 - smoothstep(2.7, 4.2, length(cross(normalize(a_), uHole.xyz)) * uHole.w / ' + RS.toFixed(2) + ')) * (1.0 - smoothstep(uHole.w - 4.0, uHole.w + 6.0, length(a_))));\n  float mot_ = clamp(1.0 + 2.6 * (noiseT(vLocal * 0.45 + 2.3).b - 0.5), 0.35, 1.75);\n  col += (vec3(0.14, 0.066, 0.022) * sq(1.0 - saturate(dot(ng, v))) * sq(saturate(0.3 + 0.9 * dot(ng, L))) + vec3(0.03, 0.016, 0.01) * sq(saturate(0.4 + 0.7 * dot(s.n, L))) + vec3(0.012, 0.01, 0.018) * sq(saturate(0.35 + 0.75 * dot(s.n, vec3(-0.42, 0.74, 0.52))))  + vec3(0.004, 0.0025, 0.0032)) * mot_ * aloft * (1.0 - sunk_);\n  col += bhFxRim(vPos, normalize(mix(ng, s.n, 0.55)), v, s.albedo) * aloft * (1.0 - 0.7 * sunk_);\n  col += mix(bhMatte(s.n, v, L, s.albedo) * uDisk * far * 1.5,\n    bhFxKeyed(s, ng, v, vPos) * 0.56 * mix(0.45, 1.0, smoothstep(0.05, 0.55, dot(ng, v))) * (1.0 - 0.76 * sunk_) * mix(vec3(1.0), vec3(1.14, 0.72, 0.4), sunk_), aloft);\n'
        + '  float lit_ = saturate(0.3 + 0.9 * dot(s.n, L));\n  col += vec3(0.16, 0.066, 0.016) * sq(lit_) * (0.25 + 1.5 * sq(1.0 - saturate(dot(ng, v)))) * clamp(1.0 + 2.8 * (noiseT(vLocal * 0.45 + 2.3).b - 0.5), 0.2, 1.8) * (0.4 + 1.2 * s.height) * smoothstep(0.35, 0.65, vMore.x) * aloft * (1.0 - sunk_);');
      const rockProg = ctx.program(world.defines + DEBRIS_FS, { vs: ROCK_VS, name: 'blackhole/rocks' });
      const rockDepth = ctx.program('void main(){}', { vs: rep(ROCK_VS, 'gl_Position = uViewProj * vec4(vPos, 1.0);',
        'gl_Position = uViewProj * vec4(mix(iPos.xyz, vPos, 1.0 - smoothstep(2.6, 4.2, iPos.y - iPos.w)), 1.0);'), name: 'blackhole/rockdepth' });
      const HOLE_DIR = v3.norm(v3.sub(BH, EYE));
      const uKey = new Float32Array(9);
      const KEY_AT = [-Math.PI / 2, 0, Math.PI / 2].map((th) => diskPos(8 * RS, th, 0));
      let pixNow = 800;

      const ablating = [];
      const gatherWakes = (off) => {
        for (const a of ablating) {
          const hot_ = smoothstep(0.42, 0.66, a.u) * (1 - smoothstep(0.86, 1.05, a.u)) * visAt(a.p);
          if (hot_ > 0.04 && a.size > 0.12) {
            const T = pathTan(a.u), len = (0.9 + 2.0 * hot_) * (0.4 + a.size);
            chip(v3.sub(a.p, v3.scale(T, len)), a.p, off, 0.24 * a.size, 0.55 * hot_, 2.6, 1.0, 0.3, 0.2);
          }
          const q = v3.sub(a.p, BH), h = v3.dot(q, NORMAL), radial = v3.norm(v3.sub(q, v3.scale(NORMAL, h)));
          const contact = Math.exp(-h * h / 7) * smoothstep(0.66, 0.8, a.u) * (1 - smoothstep(1.0, 1.15, a.u)) * visAt(a.p);
          if (contact < 0.03) continue;
          const flow = v3.cross(NORMAL, radial), len = 0.5 + 1.3 * contact;
          chip(v3.add(a.p, v3.scale(flow, len)), a.p, off, 0.36 * a.size, 0.65 * contact, 3.6, 1.7, 0.62, 0.2);
        }
      };
      const drawMoonlet = (f, tau, off, uniforms) => {
        if (tau < TAU_MIN || tau > TAU_MAX) return;
        const intro = smoothstep(TAU_MIN, TAU_MIN + 1.2, tau);
        const tb = Math.min(tau, TD), axis = tidalAxis(tb), bq = bodyQuat(tb);
        const k = kAt(tau), tap = taperAt(tau), s = tau - TD;
        const centre = centreAt(tb);
        let any = false;
        for (let i = 0; i < NPART; i++) {
          const sh = shards[i];
          let p, size = 1, q = [0, 0, 0, 1], spag = [0, 1, 0], sk = 1, heat = 0.12 + 0.25 * smoothstep(2.2, TD + 0.2, tau);
          if (s <= 0) {
            const o = deform(qrot(bq, v3.scale(sh.c, BODY_R)), axis, k, tap);
            const mid = deform(qrot(bq, v3.scale(massMid[sh.g], BODY_R)), axis, k, tap);
            p = v3.add(centre, v3.scale(partedAt(o, axis, smoothstep(2.8, TD, tau), mid), intro));
          } else {
            const g = groups[sh.g], sd = Math.max(s - g.delay, 0), Rg = quat(g.axis, g.spin * sd);
            const turned = v3.sub(qrot(Rg, sh.rel), sh.rel);
            const r1 = 1 - Math.exp(-6.0 * sd), r2 = smoothstep(0, 1.3, sd);
            const u = along(sh.u0, s, sh.rush), du = u - sh.u0, sq = shrinkAt(du) * Math.exp(-0.06 * s);
            const c = orbitAt(u, sh.spread, s);
            const drift = r1 + 0.55 * Math.max(sd - 0.12, 0);
            p = [0, 1, 2].map((j) => c[j] + (sh.W[j] + turned[j] + g.jolt[j] * drift + sh.jolt[j] * r2 + (sh.kick ? sh.kick[j] * (1 - Math.exp(-9 * s)) : 0)) * sq);
            spag = pathTan(u);
            sk = 1 + 0.25 * smoothstep(0.03, 0.4, du) + 0.25 * smoothstep(0.44, 0.76, u);
            size = (1 - (0.3 + 0.25 * sh.part) * smoothstep(0.03, 0.55, du)) * (1 - 0.35 * smoothstep(0.38, 0.6, u)) * (1 - smoothstep(0.56 + 0.12 * sh.part, 0.8 + 0.12 * sh.part, u));
            q = qmul(Rg, quat(sh.axis, sh.spin * Math.max(sd - 0.45, 0)));
            if (sh.kick) { size *= 1 - 0.72 * smoothstep(0.0, 0.3, s); q = qmul(q, quat(sh.axis, 3.2 * s)); }
            if (brittle(sh.g)) { size *= 1 - (0.3 + 0.35 * sh.part) * smoothstep(0.0, 0.35, s); q = qmul(q, quat(sh.axis, sh.spin * 1.6 * s)); }
            if (i === 35) q = qmul(q, quat(sh.axis, 1.6 * smoothstep(0.75, 1.4, s)));
            heat += 0.38 * smoothstep(0.34, 0.6, u) + 0.62 * smoothstep(0.5, 0.82, u);
          }
          size *= intro * (1 - smoothstep(2.5, 3.2, s));
          if (size > 0.001) any = true;
          if (s > 0 && size > 0.05) ablating.push({ p, size, u: along(sh.u0, s, sh.rush) });
          uShard.set([p[0] + off[0], p[1] + off[1], p[2] + off[2], size], i * 4);
          uSpin.set(q, i * 4);
          uSpag.set([spag[0], spag[1], spag[2], sk], i * 4);
          uCentre.set([sh.c[0], sh.c[1], sh.c[2], heat], i * 4);
        }
        if (!any) return;
        const crack = s <= 0 ? smoothstep(1.2, TD, tau) : lerp(1.0, 0.0, smoothstep(0.1, 1.2, s));
        const wall = s <= 0 ? 0.55 * smoothstep(2.6, TD, tau) : lerp(0.55, 1.3, smoothstep(0, 0.3, s)) * lerp(1, 0.4, smoothstep(0.5, 2.4, s));
        body.draw(f, bodyProg, {
          ...uniforms, uShard, uSpin, uSpag, uCentre, uSeeds: seedU, uGroupOf: groupU, uBowls: bowlU, uStrata: strata,
          uAxis: [axis[0], axis[1], axis[2], k], uTaper: tap, uBodyRot: bq, uCrack: crack, uWall: wall, uSep: smoothstep(0.02, 0.8, s), uPartC: partC, uWorn: smoothstep(0.7, 1.25, s), uR: BODY_R, uOpen: tau > 2.0 ? 1 : 0,
          uBurst: s > -0.05 ? flashAt(tau) * 1.6 : 0, uFar: farAt(tau),
        }, 1, { cull: false });
      };

      const putRiders = (tau, off, counts) => {
        if (tau < -4.0 || tau > TD + 1.4) return;
        const tb = Math.min(tau, TD), axis = tidalAxis(tb);
        const tip = v3.add(centreAt(tb), deform(v3.scale(axis, -BODY_R * 0.9), axis, kAt(tb), taperAt(tb)));
        const ut = clamp(v3.dot(v3.sub(tip, P0), PD) / v3.dot(PD, PD), 0.0, 0.5);
        const ue = Math.min(ut + Math.max(0.17 + 0.41 * smoothstep(1.3, TD + 0.1, tau), 0.17 + (0.35 + 0.17 * (1 - smoothstep(0.5, 1.5, tau))) * smoothstep(-3.6, -1.2, tau)), 0.92);
        const lead = v3.sub(tip, pathAt(ut));
        const n1 = v3.norm(v3.cross(axis, NORMAL)), n2 = v3.cross(axis, n1);
        const on = smoothstep(-2.6, -0.8, tau) * (1 - smoothstep(TD - 0.1, TD + 0.5, tau));
        for (const r of riders) {
          const ph = (((r.h1 + tau * r.v) % 1) + 1) % 1;
          const x = Math.pow(ph, 2.3), u = lerp(ut, ue, x), rim = BODY_R * r.rim;
          const band = v3.add(v3.scale(n1, Math.cos(r.a0) * rim), v3.add(v3.scale(n2, Math.sin(r.a0) * rim), v3.scale(axis, rim * 0.6)));
          const p = lift(v3.add(beside(u, r.a0 + x * 1.5, r.rho * (0.18 + 0.6 * x + 1.3 * x * x)), v3.scale(v3.add(lead, band), (1 - x) * (1 - x))), bowAt(u, ut));
          const live = r.big ? smoothstep(-2.6, -0.8, tau) * (1 - smoothstep(TD + 0.3, TD + 1.4, tau)) * (1 - smoothstep(0.7, 0.96, ph)) : on * (1 - smoothstep(0.45, 0.72, ph));
          let size = r.size * live * smoothstep(0.02, 0.14, ph) * visAt(p) * smoothstep(2.9, 3.6, holeAngle(p) * holeDist / RS);
          size *= smoothstep(0.0, 0.14, size - 0.13 * smoothstep(0.15, 0.4, x));
          if (size < 0.03) continue;
          put(counts, r.big ? rockMeshes[r.mesh] : smallMeshes[r.mesh], v3.add(p, off), size, quat(r.axis, r.spin * tau + r.a0), pathTan(u), r.big ? 1 : 1.1, 0, r.seed, 0.1, r.squash);
        }
      };
      const putRubble = (tau, off, counts) => {
        if (tau > TAU_MAX) return;
        for (const fl of flakes) {
          const rel = tau - fl.t0;
          if (rel <= 0 || rel >= fl.life) continue;
          const p = flakeAt(fl, tau);
          const dir = v3.norm(v3.add(v3.sub(flakeAt(fl, tau + 0.08), p), [0, 1e-5, 0]));
          const size = fl.size * (0.3 + 0.7 * ((fl.seed * 5.17) % 1) ** 2) * smoothstep(0, 0.3, rel) * (1 - smoothstep(0.7, 1.0, rel / fl.life));
          const near_ = smoothstep(0.35, 1.0, rel);
          if (size > 0.02) put(counts, smallMeshes[fl.mesh], v3.add(p, off), Math.min(size * (fl.seed > 0.9 && fl.seed < 0.94 ? 1.8 : 1), lerp(1.0, fl.seed > 0.9 && fl.seed < 0.94 ? 0.62 : 0.3, near_)), quat(fl.axis, fl.spin * rel), dir, 1 + 0.2 * smoothstep(0.2, 1.4, rel), 0.22 + 0.85 * smoothstep(0.55, 1.8, rel), fl.seed, 0,
            [0.7 + 0.6 * ((fl.seed * 7.31) % 1), 0.5 + 0.55 * ((fl.seed * 13.7) % 1), 0.75 + 0.5 * ((fl.seed * 3.9) % 1)]);
        }
        const s = tau - TD;
        if (s <= -0.02) return;
        const se = Math.max(s, 0);
        for (const rb of rubble) {
          const u = along(rb.u0, se, rb.rush), du = u - rb.u0;
          if (u > 0.95) continue;
          const r1 = 1 - Math.exp(-3 * Math.max(se - rb.delay, 0));
          const sq = shrinkAt(du) * Math.exp(-0.06 * se), c = orbitAt(u, rb.spread, se);
          const p = [0, 1, 2].map((j) => c[j] + (rb.W[j] + rb.jolt[j] * r1) * sq);
          const size = rb.size * (0.55 + 1.0 * ((rb.seed * 7.73) % 1) ** 3) * smoothstep(-0.02, 0.2, s) * (1 - smoothstep(0.6, 0.86, u));
          if (size < 0.02) continue;
          const blocky = rb.size > 0.4;
          const rq = quat(rb.axis, rb.spin * se);
          put(counts, blocky ? rockMeshes[rb.mesh] : smallMeshes[rb.mesh], v3.add(p, off), size, rb.turn ? qmul(quat(v3.norm(v3.sub(p, EYE)), rb.turn), rq) : rq, pathTan(u), 1 + 0.18 * smoothstep(0.02, 0.46, du) + (blocky ? 0.2 : 0.6) * smoothstep(0.44, 0.8, u), 0.15 + 0.4 * smoothstep(0.34, 0.6, u) + 0.6 * smoothstep(0.52, 0.82, u), rb.seed, 0,
            [(blocky ? 0.8 : 0.6) + (blocky ? 0.45 : 0.75) * ((rb.seed * 7.31) % 1), (blocky ? 0.7 : 0.45) + (blocky ? 0.4 : 0.65) * ((rb.seed * 13.7) % 1), (blocky ? 0.8 : 0.7) + (blocky ? 0.4 : 0.6) * ((rb.seed * 3.9) % 1)]);
        }
      };

      const tubes = ctx.mesh(quadGeometry(), { attribs: [4, 4, 4, 4, 4, 4], max: 1600 });
      const segList = [];
      let tubeN = 0;
      const pushTube = (pts, seed, glow) => {
        const kept = [];
        for (let i = 0; i < pts.length; i++) {
          const q = kept[kept.length - 1];
          if (q && i < pts.length - 1 && v3.len(v3.sub(pts[i].p, q.p)) < 0.7 * pts[i].w) continue;
          kept.push(pts[i]);
        }
        const n = kept.length;
        if (n < 2) return;
        const tan = kept.map((q, i) => v3.norm(v3.add(v3.sub(kept[Math.min(i + 1, n - 1)].p, kept[Math.max(i - 1, 0)].p), [1e-7, 0, 0])));
        for (let i = 0; i + 1 < n; i++) if (kept[i].a > 0.004 || kept[i + 1].a > 0.004) segList.push({ A: kept[i], B: kept[i + 1], Ta: tan[i], Tb: tan[i + 1], seed, glow, d: 0 });
      };
      const flushTubes = (eye) => {
        for (const s of segList) s.d = (s.A.p[0] + s.B.p[0] - 2 * eye[0]) ** 2 + (s.A.p[1] + s.B.p[1] - 2 * eye[1]) ** 2 + (s.A.p[2] + s.B.p[2] - 2 * eye[2]) ** 2;
        segList.sort((a, b) => b.d - a.d);
        tubeN = 0;
        for (const { A, B, Ta, Tb, seed, glow } of segList) {
          if (tubeN >= tubes.max) break;
          tubes.data.set([A.p[0], A.p[1], A.p[2], A.w, B.p[0], B.p[1], B.p[2], B.w, Ta[0], Ta[1], Ta[2], A.L, Tb[0], Tb[1], Tb[2], B.L,
            A.heat, B.heat, A.a, B.a, A.dust, B.dust, seed, glow], tubeN++ * 24);
        }
        segList.length = 0;
      };
      const beside = (u, a, rho) => {
        const p = pathAt(u), T = pathTan(u), n1 = v3.norm(v3.cross(T, NORMAL)), n2 = v3.cross(n1, T), c = Math.cos(a) * rho, s = Math.sin(a) * rho;
        return [p[0] + n1[0] * c + n2[0] * s, p[1] + n1[1] * c + n2[1] * s, p[2] + n1[2] * c + n2[2] * s];
      };

      const BRAID = [
        { w: 1.0, amp: 0.0, ph: 0.0, heat: -0.05, a: 0.16, dust: -1, turns: 0.0, seed: 0.13, glow: 0.9, clot: 0.7 },
        { w: 0.36, amp: 0.8, ph: 0.4, heat: 0.22, a: 0.34, dust: 0.0, turns: 1.2, seed: 0.41, glow: 1.15, clot: 1 },
        { w: 0.3, amp: 1.2, ph: 2.7, heat: 0.24, a: 0.26, dust: 0.0, turns: 1.6, seed: 0.77, glow: 1.15, clot: 1 },
        { w: 0.45, amp: 0.65, ph: 3.6, heat: 0.12, a: 0.24, dust: 0.0, turns: 0.9, seed: 0.22, glow: 1.05, clot: 1 },
        { w: 0.34, amp: 1.5, ph: 5.3, heat: 0.14, a: 0.18, dust: 0.35, turns: 1.7, seed: 0.68, glow: 1.05, clot: 1 },
        { w: 0.62, amp: 1.6, ph: 4.3, heat: -0.2, a: 0.08, dust: 0.9, turns: 1.4, seed: 0.59, glow: 0.8, clot: 1 },
        { w: 0.42, amp: 2.3, ph: 1.4, heat: -0.25, a: 0.08, dust: 1.0, turns: 2.1, seed: 0.93, glow: 0.8, clot: 1 },
      ];
      const mainStream = (tau, off) => {
        const s = tau - TD;
        if (s < -0.2 || s > 4.9) return;
        const head = Math.min(1.02, along(0.34, Math.max(s, 0), 1.1)), tail = along(-0.22, Math.max(s, 0), 0.8) - 0.06;
        if (head - tail < 0.04) return;
        const on = smoothstep(-0.1, 0.6, s) * (1 - smoothstep(3.2, 4.4, s));
        const spin = (TAU * tau / D) * 5;
        for (const st of BRAID) {
          const pts = [];
          const N = 36 + Math.round(st.turns * 20);
          for (let j = 0; j <= N; j++) {
            const u = lerp(tail, head, j / N);
            const spread = lerp(1.5, 0.42, smoothstep(0.0, 0.7, u));
            const q = beside(u, st.ph + st.turns * TAU * u - spin, st.amp * spread);
            q[1] += 0.3 * spread * Math.sin(u * 23 + st.seed * 40 - spin * 2);
            const w = st.w * lerp(2.8, 0.8, smoothstep(0.02, 0.82, u)) * (0.7 + 0.3 * smoothstep(0, 0.14, head - u));
            const heat = clamp(0.95 * smoothstep(0.36, 0.76, u) + st.heat * smoothstep(0.26, 0.6, u), 0, 0.95);
            const dust = st.dust < 0 ? 1 - smoothstep(0.4, 0.75, u) : lerp(1, st.dust, smoothstep(0.45, 0.8, u)) * (1 - 0.5 * smoothstep(0.7, 0.95, u));
            const clot = lerp(1, 0.22 + 1.75 * smoothstep(-0.32, 0.5, vnoise(pathLen(u) * 0.27 - tau * 3.0, st.seed * 9, tau * 0.7, 5) + 0.65 * vnoise(pathLen(u) * 0.83 - tau * 9.2, st.seed * 3, tau * 1.1, 6)), st.clot);
            const veil_ = 0.4 - 0.18 * (1 - smoothstep(0.8, 2.0, s));
            const a = st.a * clot * on * (veil_ + (1 - veil_) * smoothstep(0.3, 0.65, u)) * smoothstep(0, 0.25, u - tail) * (1 - smoothstep(-0.2, 0.02, u - head)) * (1 - smoothstep(0.7, 0.88, u)) * visAt(q)
              * (st.dust > 0.5 ? 1 - smoothstep(0.46, 0.68, u) : 1);
            pts.push({ p: v3.add(q, off), w, heat, a, dust, L: pathLen(u) + st.seed * 30 });
          }
          for (let j = 0; j <= N; j++) {
            const along_ = v3.norm(v3.sub(pts[Math.min(j + 1, N)].p, pts[Math.max(j - 1, 0)].p));
            pts[j].a *= 1 - 0.55 * smoothstep(0.72, 0.9, Math.abs(v3.dot(along_, v3.norm(v3.sub(pts[j].p, EYE)))));
          }
          pushTube(pts, st.seed, st.glow);
        }
      };
      const precursor = (tau, off) => {
        if (tau < -4.0 || tau > TD + 1.7) return;
        const { ut, lead } = tipAt(tau);
        const reach = smoothstep(1.35, 2.8, tau);
        const ue = lerp(ut + 0.04 + 0.16 * (1 - smoothstep(1.0, 1.7, tau)), 0.855, reach * reach * (3 - 2 * reach) * 0.4 + 0.6 * reach);
        const on = smoothstep(1.45, 2.5, tau) * (1 - smoothstep(TD + 0.3, TD + 1.6, tau));
        for (const st of [{ amp: 0.7, w: 1.05, a: 0.1, seed: 0.31, glow: 0.9 }, { amp: 0.28, w: 0.42, a: 0.3, seed: 0.83, glow: 0.95 }]) {
          const pts = [];
          for (let j = 0; j <= 34; j++) {
            const x = j / 34, u = lerp(ut, ue, x), far = clamp((u - ut) / (0.855 - ut), 0, 1);
            const sway = [vnoise(u * 6 - tau * 1.1, st.seed * 7, 0.3, 11), vnoise(u * 6 - tau * 1.1, st.seed * 7, 5.3, 12), vnoise(u * 6 - tau * 1.1, st.seed * 7, 9.1, 13)];
            const q = lift(v3.add(v3.add(beside(u, x * 9 - (TAU * tau / D) * 8 + st.seed * 20, st.amp * x * (1 - 0.6 * x)), v3.scale(lead, (1 - x) ** 4)),
              v3.scale(sway, 1.5 * smoothstep(0.05, 0.4, far) * (1 - 0.6 * smoothstep(0.7, 1, far)))), bowAt(u, ut));
            const clot = lerp(0.3 + 1.5 * smoothstep(-0.2, 0.46, vnoise(pathLen(u) * 0.62 - tau * 6.0, st.seed * 9, tau * 0.8, 5)), 0.8, smoothstep(0.55, 0.82, far));
            pts.push({ p: v3.add(q, off), w: st.w * lerp(1.3, 0.5, smoothstep(0, 0.9, far)), heat: 0.06 + 0.7 * smoothstep(0.2, 0.85, far),
              a: st.a * on * clot * smoothstep(0, 0.05, x) * (1 - smoothstep(0.9, 1.0, x)) * (1 - smoothstep(0.42, 0.8, far)) * visAt(q), dust: 0.9 - 0.55 * smoothstep(0.2, 0.7, far), L: pathLen(u) + st.seed * 30 });
          }
          pushTube(pts, st.seed, st.glow);
        }
        const early = smoothstep(-3.6, -1.6, tau) * (1 - smoothstep(1.6, 2.6, tau));
        if (early > 0.01) {
          const pts = [];
          for (let j = 0; j <= 96; j++) {
            const x = j / 96, u = lerp(ut, 0.84, x), L = pathLen(u);
            const sway = [vnoise(u * 6 - tau * 1.1, 4.1, 0.3, 11), vnoise(u * 6 - tau * 1.1, 4.1, 5.3, 12), vnoise(u * 6 - tau * 1.1, 4.1, 9.1, 13)];
            const kink = [vnoise(L * 0.33 - tau * 2.6, 8.3, 0.7, 14), vnoise(L * 0.33 - tau * 2.6, 8.3, 4.7, 15), vnoise(L * 0.33 - tau * 2.6, 8.3, 8.9, 16)];
            const q = lift(v3.add(v3.add(beside(u, x * 9 - (TAU * tau / D) * 8 + 11.4, 0.55 * x * (1 - 0.6 * x)), v3.scale(lead, (1 - x) ** 4)),
              v3.add(v3.scale(sway, 1.5 * smoothstep(0.05, 0.4, x) * (1 - 0.6 * smoothstep(0.7, 1, x))), v3.scale(kink, 0.7 * smoothstep(0.0, 0.15, x) * (1 - 0.6 * smoothstep(0.7, 1, x))))), bowAt(u, ut));
            const clot = 0.55 + Math.min(0.9 * smoothstep(-0.2, 0.75, vnoise(L * 0.55 - tau * 5.0, 5.1, tau * 0.8, 5) + 0.7 * vnoise(L * 1.3 - tau * 10.0, 2.7, tau * 1.1, 6)), lerp(0.9, 0.3, smoothstep(0.3, 0.6, x)));
            pts.push({ p: v3.add(q, off), w: lerp(0.3, 0.13, smoothstep(0, 0.9, x)) * (1 + 0.35 * kink[1]), heat: 0.07 + 0.22 * smoothstep(0.3, 0.85, x),
              a: 0.12 * early * clot * smoothstep(0, 0.05, x) * (1 - smoothstep(0.55, 0.9, x)) * visAt(q) * smoothstep(2.65, 3.3, holeAngle(q) * holeDist / RS), dust: 0.85 - 0.3 * smoothstep(0.45, 0.85, x), L: L + 17 });
          }
          pushTube(pts, 0.57, 1.0);
        }
      };
      const streamers = [];
      for (let i = 0; i < 8; i++) streamers.push({ q: jit(1.5), t0: 1.4 + (i / 8) * 1.9 + rnd() * 0.2, len: 4 + rnd() * 6, w: 0.22 + rnd() * 0.4, seed: rnd() });
      const underStreamers = (tau, off) => {
        if (tau < 1.4 || tau > TD + 0.5) return;
        const tb = Math.min(tau, TD), c = centreAt(tb), axis = tidalAxis(tb);
        for (const m of streamers) {
          const g = smoothstep(m.t0 + 0.3, m.t0 + 1.2, tau) * (1 - smoothstep(TD - 0.1, TD + 0.45, tau));
          if (g <= 0.01) continue;
          const root = v3.add(c, deform(v3.scale(v3.norm(v3.add(v3.scale(axis, -0.75), m.q)), BODY_R * 0.9), axis, kAt(tb), taperAt(tb)));
          const aim = v3.norm(v3.sub(v3.norm(v3.sub(BH, root)), v3.scale(axis, 1.6))), sway = v3.norm(v3.cross(aim, NORMAL));
          const pts = [];
          for (let j = 0; j <= 10; j++) {
            const x = j / 10;
            const q = v3.add(v3.add(root, v3.scale(aim, m.len * g * x)), v3.scale(sway, Math.sin(x * 5 + m.seed * 9 - (TAU * tau / D) * 9) * 0.55 * x));
            const broken = 1.7 * smoothstep(-0.2, 0.35, vnoise(x * 5 - tau * 4, m.seed * 9, tau, 5));
            pts.push({ p: v3.add(q, off), w: m.w * (1.1 - 0.85 * x), heat: 0.26 - 0.18 * x, a: 0.6 * broken * smoothstep(0.6, 1.0, g) * Math.pow(1 - x, 1.3) * smoothstep(0, 0.1, x) * visAt(q), dust: 0.6 + 0.3 * x, L: x * m.len * g });
          }
          pushTube(pts, m.seed, 1.0);
        }
      };
      const inward = v3.norm(v3.sub(BH, cTD));
      const jets = [];
      const toEye = v3.norm(v3.sub(EYE, cTD));
      for (let i = 0; i < 16; i++) {
        const d = v3.norm(v3.add(v3.scale(axisTD, (i % 2 ? 1 : -1) * rnd() * 1.3), v3.norm(jit(1))));
        let o = offsetOf(v3.scale(d, 0.95));
        o = v3.sub(o, v3.scale(toEye, Math.min(v3.dot(o, toEye), 0) * 1.3));
        const h = rnd();
        const dir = v3.norm(v3.add(v3.norm(o), jit(0.35)));
        const drops = [];
        for (let k = 0; k < 34; k++) {
          const side = v3.norm(v3.cross(dir, v3.norm(jit(1))));
          drops.push({ far: 0.35 + 3.4 * Math.pow(rnd(), 1.5), side: v3.scale(side, 0.22 * rnd()), at: jit(0.9), r: 0.035 + 0.13 * Math.pow(rnd(), 3), hot: rnd() });
        }
        jets.push({ root: v3.add(cTD, o), dir, drops, len: 2 + 4.5 * h * h, w: 0.2 + 0.28 * rnd(), t0: TD - 0.02 + Math.pow(rnd(), 2) * 0.16, life: 0.34 + 0.34 * rnd() });
      }
      const cloud = [];
      for (let i = 0; i < 90; i++) {
        const at = v3.add(cTD, offsetOf(inBall(0.85)));
        cloud.push(sheared(pieceAt(at, { jolt: jit(3.6), rush: 0.8 + rnd() * 0.42, r: 0.6 + 1.2 * rnd() * rnd(), seed: rnd(), turn: rnd() * 6 }), at));
      }
      const puffs = ctx.mesh(quadGeometry(), { attribs: [4, 4, 4], max: 720 });
      const riftVents = [4.5, -2.5, -8, -14, -20, -27, -34].map((z, i) => ({ x: riftX(z) + (i % 2 ? 0.4 : -0.4), z, y: -0.4 }));
      const puffList = [];
      const jolts = [];
      {
        const R = FX.rng(2718);
        for (let k = 0; k < 70; k++) {
          const x = (R() - 0.5) * 34, z = 9 - R() * R() * 46;
          jolts.push({ x, z, y: world.heightAt(x, z), delay: 0.02 + R() * R() * 0.3, rise: 0.5 + R() * 1.0, size: 0.34 + R() * R() * 0.7, seed: R(), turn: R() * 6 });
        }
      }
      const gatherPuffs = (t, heave, eye, off) => {
        puffList.length = 0;
        for (const tau of [t, t - D, t + D]) {
          const s = tau - TD;
          if (s <= 0 || s > 2.8) continue;
          for (const q of jolts) {
            const age = s - q.delay;
            if (age <= 0 || age > 2.0 || Math.abs(q.x - riftX(q.z)) < riftWb(q.z)) continue;
            puffList.push({ p: [q.x + toHole[0] * age * age * 0.5, q.y + 0.14 + q.rise * (1 - Math.exp(-4 * age)) * 0.45 + q.rise * age * (1 - 0.2 * age) * 0.6, q.z + toHole[2] * age * age * 0.5], r: q.size * (0.9 + 0.9 * age), seed: q.seed,
              a: 0.15 * smoothstep(0, 0.06, age) * (1 - smoothstep(0.4, 2.0, age)), turn: q.turn, warm: 0.6 * (1 - smoothstep(0, 0.7, age)), dir: [1, 0, 0], long: -2.0 });
          }
        }
        riftVents.forEach((v, i) => {
          for (let k = 0; k < 11; k++) {
            const u = (t / 3 + i * 0.37 + k / 11) % 1, age = u * 3;
            const born = t - age;
            const str = (0.35 + 0.65 * surgeAt(born)) * (0.6 + 0.4 * Math.sin(TAU * born / D * 5 + i * 1.7));
            if (str < 0.02) continue;
            const h = hash3(i, k, 5, 3), h2 = hash3(i, k, 9, 3);
            const p = [v.x + (h - 0.5) * 1.3 + toHole[0] * age * age * 0.42, v.y + (0.8 + 0.9 * h2) * age + toHole[1] * age * age * 0.34, v.z + (h2 - 0.5) * 1.6 + toHole[2] * age * age * 0.42];
            const dir = v3.norm([toHole[0] * age * 0.84, 0.8 + 0.9 * h2 + toHole[1] * age * 0.68, toHole[2] * age * 0.84]);
            puffList.push({ p, r: 0.24 + 0.34 * age, seed: h, a: smoothstep(0, 0.35, age) * (1 - smoothstep(0.9, 2.3, age)) * str * (0.085 + 0.06 * smoothstep(4, -14, v.z)), turn: h2 * 6, warm: 1 - smoothstep(0, 1.6, age), dir, long: -2.1 });
          }
        });
        floaters.forEach((fl, i) => {
          const l = liftAt(t, fl.delay), rising = smoothstep(0.0, 0.12, liftAt(t + 0.35, fl.delay) - l);
          const floor = fl.y + heaveAt(fl.x, fl.z, heave);
          const hang = smoothstep(0.25, 0.85, l);
          if (hang > 0.01) for (let k = 0; k < 5; k++) {
            const h1 = hash3(i, k, 11, 81), h2 = hash3(i, k, 12, 81), h3 = hash3(i, k, 13, 81);
            const u = (((t * (2 + (k % 2)) / D + h3) % 1) + 1) % 1;
            puffList.push({ p: [fl.x + toHole[0] * l * fl.up * 0.45 + (h1 - 0.5) * fl.size * 3.0 + toHole[0] * u * 1.5, floor + 0.12 + 0.5 * u * u, fl.z + toHole[2] * l * fl.up * 0.35 + (h2 - 0.5) * fl.size * 2.6 + toHole[2] * u * 1.5],
              r: fl.size * (0.45 + 0.6 * u), seed: h2, a: 0.19 * hang * smoothstep(0, 0.2, u) * (1 - smoothstep(0.55, 1, u)), turn: h1 * 6, warm: 0.15, dir: [1, 0, 0], long: -2.2 });
          }
          const a = smoothstep(0.0, 0.08, l + 0.06 * rising) * (1 - smoothstep(0.25, 0.8, l)) * rising;
          if (a <= 0.01) return;
          for (let k = 0; k < 6; k++) {
            const h1 = hash3(i, k, 1, 81), h2 = hash3(i, k, 2, 81), h3 = hash3(i, k, 3, 81);
            const up = l * fl.up * h1 * 0.4;
            puffList.push({ p: [fl.x + (h2 - 0.5) * fl.size * 2.6 + toHole[0] * up * 0.4, floor + fl.size * 0.2 + up, fl.z + (h3 - 0.5) * fl.size * 2.6 + toHole[2] * up * 0.3],
              r: fl.size * (0.55 + 0.5 * h1), seed: h2, a: 0.08 * a, turn: h3 * 6, warm: 0, dir: v3.norm([toHole[0] * 0.4, 1, toHole[2] * 0.4]), long: 1.8 });
          }
        });
        for (let i = 0; i < chunks.length; i++) {
          const c = chunks[i];
          const lt = wrap(t - c.t0);
          if (lt > 2.0) continue;
          for (let k = 0; k < 6; k++) {
            const h = hash3(i, k, 1, 7), h2 = hash3(i, k, 2, 7), h3 = hash3(i, k, 3, 7);
            const base = [c.p0[0] + (h - 0.5) * c.size * 2.2, c.p0[1] + c.size * (1.0 + h3 * 0.6), c.p0[2] + (h2 - 0.5) * c.size * 2.2];
            const V = [(h - 0.5) * 3.0, 0.6 + 2.2 * h3, (h2 - 0.5) * 3.0];
            const p = [base[0] + V[0] * lt, base[1] + V[1] * lt - 0.35 * lt * lt, base[2] + V[2] * lt];
            puffList.push({ p, r: c.size * (0.36 + 0.34 * lt) * (0.7 + 0.6 * h2), seed: h3, a: smoothstep(0, 0.16, lt) * (1 - smoothstep(0.35, 1.5, lt)) * 0.22, turn: h * 6, warm: 1 - smoothstep(0, 0.7, lt), dir: v3.norm([V[0], V[1] - 0.7 * lt, V[2]]), long: 2.0 });
          }
        }
        for (let i = 0; i < chunks.length; i++) {
          const c = chunks[i], u = wrap(t - c.t0) / c.dur;
          if (u <= 0.02 || u >= 0.94) continue;
          const at = chunkPos(c, u, off), pace = v3.len(v3.sub(chunkPos(c, u + 0.01, off), at)) / 0.01;
          const near = 1 - smoothstep(30, 52, v3.len(v3.sub(at, eye)));
          if (near <= 0) continue;
          const gap = Math.min(0.0095, 0.8 * c.size / Math.max(pace, 1e-3));
          for (let j = 1; j <= 11; j++) {
            const uu = u - j * gap;
            if (uu <= 0) break;
            const h = hash3(i, j, 1, 13), h2 = hash3(i, j, 2, 13), h3 = hash3(i, j, 3, 13);
            const q = chunkPos(c, uu, off), ahead = chunkPos(c, uu + 0.01, off), loose = c.size * j * 0.34;
            const p = [q[0] + (h - 0.5) * loose, q[1] + (h2 - 0.5) * loose, q[2] + (h3 - 0.5) * loose];
            puffList.push({ p, r: c.size * (0.45 + 0.1 * j) * (0.7 + 0.6 * h3), seed: h, a: 0.065 * near * (1 - j / 12) * smoothstep(0.02, 0.16, uu) * (1 - smoothstep(0.62, 0.92, u)) * visAt(p), turn: h2 * 6, warm: smoothstep(0.66, 0.96, uu), dir: v3.norm(v3.sub(ahead, q)), long: 3.4 });
          }
        }
        for (const tau of [t, t - D, t + D]) {
          const s = tau - TD;
          if (s <= 0 || s > 2.8) continue;
          const r1 = 1 - Math.exp(-3 * s);
          for (const c of cloud) {
            const u = along(c.u0, s, c.rush), du = u - c.u0;
            if (u > 0.9) continue;
            const sq = shrinkAt(du), at = orbitAt(u, c.spread, s);
            const p = v3.add([0, 1, 2].map((j) => at[j] + (c.W[j] + c.jolt[j] * r1) * sq), off);
            const a = smoothstep(0, 0.5, s) * (1 - smoothstep(0.7, 2.2, s)) * (1 - smoothstep(0.7, 0.9, u)) * visAt(v3.sub(p, off)) * 0.12;
            const back = v3.add(p, v3.scale(v3.norm(v3.sub(p, eye)), 9.0));
            puffList.push({ p: back, r: c.r * (0.5 + 0.7 * (1 - Math.exp(-2 * s))) * (0.45 + 0.55 * sq), seed: c.seed, a, turn: c.turn, warm: 0, dir: pathTan(u), long: 2.2 });
          }
        }
        for (const q of puffList) q.d = v3.len(v3.sub(q.p, eye));
        puffList.sort((a, b) => b.d - a.d);
        let n = 0;
        for (const q of puffList) {
          if (n >= puffs.max) break;
          puffs.data.set([q.p[0], q.p[1], q.p[2], q.r, q.seed, q.a, q.turn, q.warm, q.dir[0], q.dir[1], q.dir[2], q.long], n++ * 12);
        }
        return n;
      };

      const chips = ctx.mesh(quadGeometry(), { attribs: [4, 4, 4], max: 8000 });
      let chipN = 0;
      const chip = (tail, head, off, r, op, cr, cg, cb, occ, keep) => {
        if (r < 0.1 && occ >= 0 && !keep) op *= smoothstep(2.7, 3.3, holeAngle(head) * holeDist / RS);
        if (r < 0.08 && !keep && cr < 1.0){
          const across = holeAngle(head) * holeDist / RS;
          if (across < 10) op *= 1 - 0.85 * (1 - smoothstep(8, 10, across)) * smoothstep(40, 60, v3.len(v3.sub(head, EYE))) * (1 - smoothstep(0.045, 0.08, r));
        }
        if (chipN >= chips.max || op < 0.008) return;
        chips.data.set([head[0] + off[0], head[1] + off[1], head[2] + off[2], r, tail[0] + off[0], tail[1] + off[1], tail[2] + off[2], op, cr, cg, cb, occ], chipN++ * 12);
      };
      const sparks = [];
      for (let i = 0; i < 620; i++) {
        const j = jets[i % jets.length];
        const dir = v3.norm(v3.add(j.dir, jit(i % 3 === 0 ? 1.4 : 0.45)));
        const speed = 5 + 34 * Math.pow(rnd(), 2.0);
        sparks.push({ at: v3.add(j.root, jit(2)), V: v3.scale(dir, speed), curl: v3.cross(dir, randAxis()), t0: TD - 0.05 + Math.pow(rnd(), 2.4) * 0.8, life: 0.4 + rnd() * 1.5,
          r: 0.02 + 0.16 * Math.pow(rnd(), 4), trail: 0.008 + 0.028 * (speed / 40) * (0.4 + rnd()) });
      }
      const lobes = [0, 1, 2, 3, 4].map((i) => v3.norm(v3.add(v3.scale(axisTD, i < 3 ? 0.9 : -0.8), randAxis())));
      const spray = [];
      for (let i = 0; i < 1500; i++) {
        const dir = v3.norm(v3.add(lobes[Math.floor(Math.pow(rnd(), 1.3) * 5)], jit(0.95)));
        const speed = 2 + 17 * Math.pow(rnd(), 1.6);
        spray.push({ at: v3.add(cTD, offsetOf(inBall(0.8))), V: v3.scale(dir, speed), curl: v3.cross(dir, randAxis()), t0: TD - 0.05 + rnd() * 0.35, life: 1.0 + rnd() * 2.4, r: 0.035 + 0.14 * Math.pow(rnd(), 3), trail: 0.01 + 0.035 * rnd(), tone: rnd() });
      }
      {
        const R = FX.rng(4242);
        for (let i = 0; i < spray.length; i++) {
          const e = spray[i], h = spray[i - (i % 14)];
          if (e === h || R() > 0.86) continue;
          const k = 0.9 + 0.2 * R();
          e.V = [h.V[0] * k + (R() - 0.5) * 1.1, h.V[1] * k + (R() - 0.5) * 1.1, h.V[2] * k + (R() - 0.5) * 1.1];
          e.at = [h.at[0] + (R() - 0.5) * 0.45, h.at[1] + (R() - 0.5) * 0.45, h.at[2] + (R() - 0.5) * 0.45];
          e.t0 = h.t0 + 0.03 * R();
          e.curl = h.curl;
        }
      }
      const flung = (e, s) => {
        const d = 0.3 * s + 0.42 * (1 - Math.exp(-4.5 * s)), g = 3.2 * s * s, c = 0.12 * s * s;
        return [e.at[0] + e.V[0] * d + inward[0] * g + e.curl[0] * c, e.at[1] + e.V[1] * d + inward[1] * g + e.curl[1] * c, e.at[2] + e.V[2] * d + inward[2] * g + e.curl[2] * c];
      };
      const NGRAIN = ctx.pick({ low: 3500, medium: 6000, high: 9000, ultra: 13000 });
      const grains = ctx.mesh(quadGeometry(), { attribs: [4, 4], max: NGRAIN });
      {
        const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd() * 0.999)) * Math.cos(TAU * rnd());
        const threads = [];
        for (let i = 0; i < 90; i++) threads.push({ u: -0.23 + 0.53 * Math.pow(rnd(), 1.3), a: rnd() * TAU, rho: 0.3 + 4.4 * Math.pow(rnd(), 1.2), turn: (rnd() - 0.3) * 2.4, rush: 0.7 + rnd() * 0.7 });
        for (let i = 0; i < NGRAIN; i++) {
          let u0, a, rho, turn, rush;
          if (rnd() < 0.8) {
            const h = threads[Math.floor(rnd() * threads.length)];
            u0 = h.u + gauss() * 0.028; a = h.a + gauss() * 0.07; rho = Math.abs(h.rho + gauss() * 0.11);
            turn = h.turn + gauss() * 0.04; rush = h.rush + gauss() * 0.022;
          } else {
            u0 = -0.25 + 0.56 * Math.pow(rnd(), 1.4); a = rnd() * TAU; rho = 0.6 + 6.4 * Math.pow(rnd(), 1.3);
            turn = (rnd() - 0.3) * 2.6; rush = 0.68 + rnd() * 0.78;
          }
          grains.data.set([Math.max(-0.25, Math.min(0.33, u0)), a, rho, rush, turn, Math.min(0.55, 0.036 * Math.pow(1 - rnd() * 0.999, -0.46)), rnd(), rnd()], i * 8);
        }
      }
      const NTEAR = ctx.pick({ low: 4000, medium: 8000, high: 12000, ultra: 16000 });
      const tear = ctx.mesh(quadGeometry(), { attribs: [4, 4], max: NTEAR });
      {
        const tr = FX.rng(5150);
        for (let i = 0; i < NTEAR; i++) {
          const core = tr() < 0.72;
          const rho = core ? 0.08 + 0.55 * Math.pow(tr(), 1.6) : 0.5 + 2.2 * Math.pow(tr(), 2.2);
          tear.data.set([tr(), tr(), tr() * TAU, rho, tr(), tr(), tr(), tr()], i * 8);
        }
      }
      const tearProg = ctx.program(CHIP_FS, { vs: TEAR_VS, name: 'blackhole/tear' });
      const tipAt = (tau) => {
        const tb = Math.min(tau, TD), axis = tidalAxis(tb);
        const tip = v3.add(centreAt(tb), deform(v3.scale(axis, -BODY_R * 0.92), axis, kAt(tb), taperAt(tb)));
        const ut = clamp(v3.dot(v3.sub(tip, P0), PD) / v3.dot(PD, PD), 0.0, 0.5);
        return { tip, axis, ut, lead: v3.sub(tip, pathAt(ut)) };
      };
      const pathU = new Float32Array(48 * 4);
      for (let i = 0; i < 48; i++) {
        const u = -0.3 + 1.32 * i / 47;
        pathU.set([...pathAt(u), pathLen(u)], i * 4);
      }
      const grainProg = ctx.program(CHIP_FS, { vs: GRAIN_VS, name: 'blackhole/grains' });
      const heads = [];
      for (let i = 0; i < 11; i++) heads.push({ t0: 5.7 + i * 0.42 + rnd() * 0.25, r0: HIT_R - rnd() * 1.8, th0: HIT_TH - 0.15 + rnd() * 0.4, om: 0.75 + rnd() * 0.4, k: 0.6 + rnd() * 0.55 });
      const headAt = (h, s) => [Math.max(h.r0 - 2.6 * s - 0.4 * s * s, 9.6), h.th0 + h.om * s + 0.2 * s * s];

      const splash = [];
      for (let i = 0; i < 700; i++) {
        const th = HIT_TH + (rnd() - 0.6) * 0.3, rad = radialAt(th), flow = v3.cross(NORMAL, rad);
        const fast = rnd();
        const up = (rnd() < 0.8 ? 1 : -0.5) * (7 + 60 * Math.pow(rnd(), 1.6)) * (1 - 0.45 * fast);
        const V = v3.add(v3.scale(flow, 4 + 38 * fast * fast), v3.add(v3.scale(NORMAL, up), v3.scale(rad, (rnd() - 0.3) * 12)));
        splash.push({ at: diskPos(HIT_R + (rnd() - 0.5) * 2.4, th, (rnd() - 0.5) * 0.4), V, t0: T_HIT - 0.04 + Math.pow(rnd(), 2.2) * 0.75, life: 0.45 + rnd() * 1.3, r: 0.04 + 0.3 * Math.pow(rnd(), 4), hot: rnd() });
      }
      const splashAt = (e, s) => {
        const d = 0.3 * s;
        const to = v3.norm(v3.sub(BH, e.at));
        return [0, 1, 2].map((i) => e.at[i] + e.V[i] * d - NORMAL[i] * 3.0 * s * s * Math.sign(v3.dot(e.V, NORMAL)) + to[i] * 3 * s * s);
      };
      const putSplash = (tau, off) => {
        const s0 = tau - T_HIT;
        if (s0 < -0.1 || s0 > 1.8) return;
        for (let i = 0; i < splash.length; i++) {
          const e = splash[i], s = tau - e.t0;
          if (s <= 0 || s >= e.life) continue;
          const age = s / e.life, b = splashAt(e, s), v = smoothstep(0, 0.04, s) * Math.pow(1 - age, 1.1) * visAt(b);
          if (v < 0.015) continue;
          const hot = (1 - age) * (0.45 + 0.55 * e.hot);
          chip(splashAt(e, Math.max(s - 0.075, 0)), b, off, e.r * 1.2, Math.min(1, v * 1.3) * smoothstep(2.7, 3.3, holeAngle(b) * holeDist / RS), 0.3 + 2.2 * hot * hot, 0.1 + 1.1 * hot * hot * hot, 0.03 + 0.5 * hot * hot * hot * hot, 0.2);
        }
      };

      const groundChips = (t, off, heave) => {
        const zero = [0, 0, 0];
        for (const tau of [t, t - D, t + D]) {
          const s = tau - TD;
          if (s <= 0 || s > 2.6) continue;
          jolts.forEach((q, i) => {
            for (let k = 0; k < 5; k++) {
              const h1 = hash3(i, k, 1, 67), h2 = hash3(i, k, 2, 67), h3 = hash3(i, k, 3, 67);
              const age = s - q.delay - 0.1 * h1;
              if (age <= 0) continue;
              const vy = 0.5 + 1.5 * h2, at = (a) => [q.x + (h1 - 0.5) * 2.2 + (h3 - 0.5) * a * 0.7, q.y + 0.05 + vy * a - 0.95 * a * a + 0.25 * a * a * h3, q.z + (h2 - 0.5) * 2.0 - a * a * 0.3];
              const head = at(age);
              if (head[1] < q.y + 0.02) continue;
              chip(at(Math.max(age - 0.02, 0)), head, zero, 0.018 + 0.05 * h3 * h3 * h3, smoothstep(0, 0.06, age) * 0.95, 0.07 + 0.05 * h2, 0.05 + 0.033 * h2, 0.042 + 0.025 * h2, 1.0, true);
            }
          });
        }
        floaters.forEach((fl, i) => {
          const l = liftAt(t, fl.delay);
          if (l < 0.04) return;
          const floor = fl.y + heaveAt(fl.x, fl.z, heave), y0 = floor + l * fl.up - fl.size * 0.4;
          const cx = fl.x + toHole[0] * l * fl.up * 0.45, cz = fl.z + toHole[2] * l * fl.up * 0.35;
          const thin = 0.75 * Math.hypot(cx - EYE[0], cz - EYE[2]) / pixNow;
          const faint = (1 - 0.7 * smoothstep(17, 27, Math.hypot(cx - EYE[0], cz - EYE[2]))) * (fl.size > 0.55 ? 1 : 0.55);
          for (let k = 0; k < 64; k++) {
            const h1 = hash3(i, k, 1, 57), h2 = hash3(i, k, 2, 57), h3 = hash3(i, k, 3, 57), h4 = hash3(i, k, 4, 57);
            const u = (((t * (3 + Math.floor(h1 * 4)) / D + h2) % 1) + 1) % 1, fall = (0.3 + 0.7 * h4) * Math.min(y0 - floor, 3.6);
            if (fall <= 0.05) continue;
            const wide = fl.size * (0.35 + 1.5 * hash3(i, k, 5, 57) ** 2);
            const at = (v) => [cx + (h3 - 0.5) * wide * (1.2 + 0.8 * v) + toHole[0] * v * v * 0.5, y0 - fall * Math.pow(v, 1.6), cz + (h4 - 0.5) * wide * (1.2 + 0.8 * v) + toHole[2] * v * v * 0.5];
            const a = smoothstep(0.04, 0.3, l) * smoothstep(0.0, 0.08, u) * (1 - smoothstep(0.6, 1.0, u)) * faint;
            if (a < 0.03) continue;
            const lit = 1.0 + 0.9 * h2 * h2;
            const grain = 0.008 + 0.07 * h3 * h3 * h3 * h3 * h3;
            chip(at(Math.max(u - 0.006 - 0.02 * h4 * h4, 0)), at(u), zero, Math.max(grain, thin * (0.6 + 0.4 * h1 % 1)), a * (0.55 + 0.4 * h3), (0.085 + 0.07 * h2) * lit, (0.058 + 0.044 * h2) * lit, (0.048 + 0.032 * h2) * lit, 1.0, true);
          }
        });
        riftVents.forEach((v, i) => {
          for (let k = 0; k < 70; k++) {
            const h1 = hash3(i, k, 1, 29), h2 = hash3(i, k, 2, 29), h3 = hash3(i, k, 3, 29), h4 = hash3(i, k, 4, 29);
            const life = 1.5 + 1.5 * h4, u = (t / 3 + h1) % 1, age = u * life;
            const str = surgeAt(wrap(t - u * 3 + 0.4));
            if (str < 0.03 || h2 > str) continue;
            const V = [(h2 - 0.5) * 3.2, 2.2 + 5.5 * h3 * h3, (h4 - 0.5) * 3.2];
            const at = (s) => [v.x + (h3 - 0.5) * 1.1 + V[0] * s + toHole[0] * s * s * 2.1, v.y + 0.5 + V[1] * s - 0.6 * s * s + toHole[1] * s * s * 1.2, v.z + (h1 - 0.5) * 2.0 + V[2] * s + toHole[2] * s * s * 2.1];
            const a = smoothstep(0, 0.1, age) * (1 - smoothstep(0.55, 1.0, u));
            if (a < 0.03) continue;
            const hot = h4 > 0.74 ? Math.max(0, 1 - age / 1.0) : 0;
            const r = 0.02 - 0.006 * smoothstep(0, 0.3, hot) + 0.05 * Math.pow(h2, 4), head = at(age);
            const dist = v3.len(v3.sub(head, EYE)), px = r * pixNow / dist;
            if (px < 0.45) continue;
            const overSky = r < 0.05 ? 1 - smoothstep(3.8, 5.2, head[1]) : 1;
            const pale = 1 + 1.6 * smoothstep(10, 28, dist);
            chip(at(Math.max(age - 0.005, 0)), head, zero, r, a * overSky * smoothstep(0.8, 1.7, px) * (1 - 0.93 * smoothstep(18, 40, dist)) * smoothstep(v.y + 1.4, v.y + 3.0, head[1]), (0.03 + 0.032 * h3) * pale + 2.2 * hot * hot, (0.019 + 0.02 * h3) * pale + 0.5 * hot * hot * hot, (0.016 + 0.015 * h3) * pale, 1.0 - 0.45 * smoothstep(0, 0.3, hot));
          }
        });
        for (let i = 0; i < chunks.length; i++) {
          const c = chunks[i], u = wrap(t - c.t0) / c.dur;
          if (u <= 0.02 || u >= 0.93) continue;
          for (let j = 0; j < 26; j++) {
            const h1 = hash3(i, j, 5, 31), h2 = hash3(i, j, 6, 31), h3 = hash3(i, j, 7, 31);
            const back = (j + h1) / 26 * 0.13, uu = u - back;
            if (uu <= 0) continue;
            const q = chunkPos(c, uu, off), loose = c.size * (0.6 + back * 16);
            const p = [q[0] + (h1 - 0.5) * loose, q[1] + (h2 - 0.5) * loose, q[2] + (h3 - 0.5) * loose];
            const tail = chunkPos(c, Math.max(uu - 0.0006, 0), off);
            const a = (1 - j / 26) * (1 - smoothstep(0.7, 0.93, u)) * smoothstep(0.02, 0.08, uu) * visAt(p) * (1 - smoothstep(20, 36, v3.len(v3.sub(p, EYE))));
            if (a < 0.02) continue;
            const hot = smoothstep(0.7, 0.95, uu);
            const rq = 0.022 + 0.085 * Math.pow(h3, 3), seen = rq < 0.05 && hot < 0.3 ? 1 - smoothstep(3.8, 5.2, p[1] - off[1]) : 1;
            if (a * seen < 0.02) continue;
            chip([tail[0] + (p[0] - q[0]), tail[1] + (p[1] - q[1]), tail[2] + (p[2] - q[2])], p, zero, rq, a * seen, 0.06 + 0.08 * h2 + 0.6 * hot, 0.045 + 0.06 * h2 + 0.15 * hot * hot, 0.05 + 0.045 * h2, 1.0);
          }
        }
      };
      const pullDroplets = (tau, off) => {
        const tb = Math.min(tau, TD), axis = tidalAxis(tb);
        const tip = v3.add(centreAt(tb), deform(v3.scale(axis, -BODY_R * 0.9), axis, kAt(tb), taperAt(tb)));
        const ut = clamp(v3.dot(v3.sub(tip, P0), PD) / v3.dot(PD, PD), 0.0, 0.5);
        const ue = Math.min(ut + Math.max(0.17 + 0.41 * smoothstep(1.3, TD + 0.1, tau), 0.17 + (0.35 + 0.17 * (1 - smoothstep(0.5, 1.5, tau))) * smoothstep(-3.6, -1.2, tau)), 0.92);
        const lead = v3.sub(tip, pathAt(ut));
        const n1 = v3.norm(v3.cross(axis, NORMAL)), n2 = v3.cross(axis, n1);
        const on = (0.72 * smoothstep(-4.0, -2.6, tau) + 0.28 * smoothstep(1.3, 2.5, tau)) * (1 - smoothstep(TD - 0.05, TD + 0.5, tau));
        for (let k = 0; k < 2400; k++) {
          const h1 = hash3(k, 1, 0, 41), h2 = hash3(k, 2, 0, 41), h3 = hash3(k, 3, 0, 41), h4 = hash3(k, 4, 0, 41);
          const v = 0.45 + 0.35 * h2, ph = (((h1 + tau * v) % 1) + 1) % 1, born = tau - ph / v;
          if (k >= 1500 + 400 * (1 - smoothstep(-2.0, 0.0, born)) - 800 * smoothstep(-0.5, 1.0, born) + 500 * smoothstep(1.0, TD - 0.5, born) || vnoise(k % 23 + 0.5, born * 3.5, 0.3, 43) < -0.05) continue;
          const a0 = h3 * TAU, rim = BODY_R * (0.15 + 0.55 * h4 * h4);
          const band = v3.add(v3.scale(n1, Math.cos(a0) * rim), v3.add(v3.scale(n2, Math.sin(a0) * rim), v3.scale(axis, rim * 0.6)));
          const at = (f) => {
            const x = Math.pow(Math.max(f, 0), 1.8), u = lerp(ut, ue, x);
            return lift(v3.add(beside(u, h3 * TAU + x * 1.5, (0.25 + 3.6 * h2 * h2 * h2) * (0.3 + 0.9 * x)), v3.add(v3.scale(lead, (1 - x) * (1 - x)), v3.scale(band, (1 - x) * (1 - x)))), bowAt(u, ut));
          };
          const isHot = hash3(k, 6, 0, 41) > 0.5;
          const p = at(ph);
          let a = on * smoothstep(0, 0.1, ph) * (1 - smoothstep(isHot ? 0.76 : 0.55, 1.0, ph)) * visAt(p);
          if (a < 0.02) continue;
          const lit = 0.38 + 0.56 * Math.pow(hash3(k, 5, 0, 41), 4);
          const early = 1 - smoothstep(-0.5, 1.0, born);
          const big = k % 71 === 5, dim = big ? 0.62 : 1;
          const hb = sat((30 - v3.len(v3.sub(p, BH))) / 11), heat = isHot ? hb * hb * (3 - 2 * hb) : 0;
          const glow = heat * heat * (0.35 + 2.0 * Math.pow(h2, 3));
          const tail = at(ph - 0.006 - (0.03 + 0.05 * h4) * heat - 0.03 * smoothstep(0.3, 0.7, ph));
          a *= smoothstep(2.85, 3.4, Math.min(holeAngle(p), holeAngle(tail)) * holeDist / RS);
          if (a < 0.02) continue;
          chip(tail, p, off, (0.014 + 0.055 * h4 * h4 * h4 + 0.2 * Math.pow(h4, 11) + (big ? 0.09 : 0) + (k % 97 === 11 ? 0.24 * (1 - 0.7 * ph) : 0)) * (1 + 0.55 * early) * (1 - 0.76 * heat) * (1 - 0.35 * smoothstep(0.45, 0.9, ph)), a * (0.9 + 0.1 * early),
            (0.25 + 0.09 * early) * lit * dim * (1 - heat) + 1.6 * glow, (0.17 + 0.06 * early) * lit * dim * (1 - heat) + 0.62 * glow, (0.12 + 0.04 * early) * lit * dim * (1 - heat) + 0.17 * glow, heat > 0.3 ? 0.45 : 1.0, true);
          const glare = sat((34 - v3.len(v3.sub(p, BH))) / 14);
          if (k % 23 === 3) chip(at(ph - 0.012 - 0.026 * h3), at(Math.min(ph + 0.008, 1)), off, (0.2 + 0.75 * h4 * h4) * (1 - 0.6 * glare), a * (0.075 + 0.07 * early) * (1 - 0.9 * glare), 0.2 + 0.16 * lit, 0.12 + 0.1 * lit, 0.08 + 0.06 * lit, 0.05, true);
        }
      };
      const farGrit = (tau, off) => {
        const on = smoothstep(1.4, 2.7, tau) * (1 - smoothstep(TD + 0.05, TD + 0.7, tau));
        if (on <= 0.01) return;
        const tb = Math.min(tau, TD), c = centreAt(tb), ax = tidalAxis(tb), side = v3.norm(v3.cross(ax, NORMAL)), up = v3.cross(side, ax);
        const root = v3.add(c, deform(v3.scale(ax, BODY_R * 0.85), ax, kAt(tb), taperAt(tb))), zero = [0, 0, 0];
        for (let k = 0; k < 160; k++) {
          const h1 = hash3(k, 1, 0, 71), h2 = hash3(k, 2, 0, 71), h3 = hash3(k, 3, 0, 71), h4 = hash3(k, 4, 0, 71);
          const x = (h1 + tau * (0.14 + 0.12 * h2)) % 1, d = 13 * x * (0.55 + 0.45 * x);
          const spread = 0.3 + 2.4 * x;
          const q = v3.add(root, v3.add(v3.scale(ax, d), v3.add(v3.scale(side, 2.4 * x * x + (h3 - 0.5) * spread), v3.scale(up, (h4 - 0.5) * spread))));
          const a = on * smoothstep(0, 0.08, x) * (1 - smoothstep(0.55, 1.0, x)) * visAt(q);
          if (a < 0.02) continue;
          const lit = 0.3 + 0.7 * h4 * h4;
          chip(v3.sub(q, v3.scale(ax, 0.12 + 0.3 * h3)), q, off, 0.022 + 0.1 * h2 * h2 * h2, 0.9 * a, 0.02 + 0.17 * lit, 0.012 + 0.1 * lit, 0.01 + 0.06 * lit, 1.0, true);
        }
      };
      const chunkTrails = (t, off) => {
        const zero = [0, 0, 0];
        chunks.forEach((c, i) => {
          const u = wrap(t - c.t0) / c.dur;
          if (u < 0.015 || u > 0.9) return;
          const fade = smoothstep(0.015, 0.08, u) * (1 - 0.45 * smoothstep(0.28, 0.45, u)) * (1 - smoothstep(0.62, 0.9, u));
          for (let k = 0; k < 14; k++) {
            const h1 = hash3(i, k, 1, 63), h2 = hash3(i, k, 2, 63), h3 = hash3(i, k, 3, 63);
            const ug = u - 0.01 - 0.09 * h1;
            if (ug <= 0) continue;
            const jit_ = [(h2 - 0.5) * c.size * 2.4, (h3 - 0.5) * c.size * 2.4 - c.size, (h1 - 0.5) * c.size * 2.4];
            const a0 = v3.add(chunkPos(c, ug, off), jit_), a1 = v3.add(chunkPos(c, ug - 0.002, off), jit_);
            chip(a1, a0, zero, c.size * (0.03 + 0.06 * h2 * h2), 0.85 * fade, 0.12 + 0.07 * h3, 0.08 + 0.048 * h3, 0.055 + 0.032 * h3, 1.0, true);
          }
        });
      };
      const gatherChips = (tau, off) => {
        if (tau > TD - 0.15 && tau < TD + 3.6) {
          for (const e of spray) {
            const s = tau - e.t0;
            if (s <= 0 || s >= e.life) continue;
            const b = flung(e, s), v = visAt(b) * smoothstep(0, 0.08, s) * (1 - smoothstep(0.55, 1.0, s / e.life));
            if (v < 0.02) continue;
            const lit = 0.25 + 0.75 * e.tone * e.tone;
            chip(flung(e, Math.max(s - 0.012, 0)), b, off, e.r * 1.05, v, 0.05 + 0.3 * lit, 0.036 + 0.17 * lit, 0.032 + 0.095 * lit, 1.0);
          }
        }
        if (tau > -4.0 && tau < TD + 0.5) pullDroplets(tau, off);
        for (const j of jets) {
          const sj = tau - j.t0;
          if (sj <= 0 || sj >= 1.3) continue;
          const at = (d, t) => {
            const out = j.len * d.far * t * 0.8;
            return [0, 1, 2].map((i) => j.root[i] + d.at[i] + (j.dir[i] + d.side[i] * 2) * out + inward[i] * 4 * t * t);
          };
          for (let k = 0; k < j.drops.length; k += 2) {
            const d = j.drops[k], age = sj / (0.45 + 0.8 * d.hot);
            if (age >= 1) continue;
            const b = at(d, sj), v = smoothstep(0, 0.06, sj) * (1 - age) * visAt(b);
            if (v < 0.02) continue;
            const hot = d.hot > 0.955 ? 0.55 * (1 - age) : 0, lit = 0.3 + 0.7 * d.hot;
            chip(at(d, Math.max(sj - 0.01, 0)), b, off, d.r * 0.9, Math.min(1, v * 1.5), 0.16 * lit + 2.4 * hot * hot, 0.1 * lit + 0.9 * hot * hot * hot, 0.07 * lit + 0.25 * hot * hot * hot, 1.0);
          }
        }
      };

      const stream = new Float32Array(48);
      const gatherStream = (t) => {
        stream.fill(0);
        let n = 0;
        const add = (r, th, strength, tail) => {
          if (strength < 0.004 || n >= 12) return;
          stream.set([r / RS, Math.atan2(Math.sin(th), Math.cos(th)), strength, tail], n++ * 4);
        };
        for (const tau of [t, t - D, t + D]) {
          const s = tau - TD;
          if (s > 1.6 && s < 8.1) {
            const k = smoothstep(1.6, 2.6, s) * (1 - smoothstep(6.4, 8.1, s));
            add(HIT_R - 0.3, HIT_TH + 0.15, 1.2 * k, 1.15);
            add(11.6, HIT_TH + 1.15, 1.0 * k, 0.9);
          }
          for (const h of heads) {
            const sh = tau - h.t0;
            if (sh <= -0.1 || sh > 3.4) continue;
            const [r, th] = headAt(h, Math.max(sh, 0));
            add(r, th, 1.6 * h.k * smoothstep(-0.1, 0.3, sh) * (1 - smoothstep(1.9, 3.4, sh)), 0.3 + 0.8 * Math.min(Math.max(sh, 0), 2.2));
          }
        }
        return stream;
      };

      const vents = new Float32Array(NV * 3);
      [[riftX(-4), -4], [riftX(-13), -13], [riftX(-22), -22], [8, -10], [-12, -19], [13, -22], [riftX(2), 2], [-6.6, -6], [2.4, -9.5], [riftX(-31), -31]].forEach(([x, z], i) => {
        vents.set([x, Math.max(world.heightAt(x, z), -0.6) + 0.03, z], i * 3);
      });
      const grit = ctx.particles({ count: ctx.pick({ low: 1200, medium: 1900, high: 2800, ultra: 4500 }), update: GRIT_UPDATE, look: GRIT_LOOK, blend: 'alpha', shutter: 1 / 120, soft: 0.04, hard: 0.3, minPx: 0.7 });
      const holeProg = ctx.environment(HOLE_GLSL(ctx.pick({ low: 110, medium: 160, high: 220, ultra: 300 })), 'blackhole/hole');
      const gasSize = ctx.pick({ low: [1024, 320], medium: [1280, 416], high: [1536, 512], ultra: [2304, 704] });
      const gas = G.target(gasSize[0], gasSize[1], ['rgba16f'], { filter: 'mipmap', wrap: 'repeat' });
      {
        const gl = G.gl;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, gas.colors[0].tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(G.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      }
      const sharpen = (tex) => {
        if (!G.aniso) return;
        const gl = G.gl;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex.tex);
        gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      };
      const gasProg = ctx.program(GAS_FS, { name: 'blackhole/gas' });
      const gasBase = ctx.program(GAS_BASE_FS, { name: 'blackhole/gas-base' });
      const gasSheets = [100, 200].map((salt) => {
        const sheet = G.target(gasSize[0], gasSize[1], ['rgba16f'], { filter: 'linear', wrap: 'repeat' });
        G.pass(gasBase, sheet, { uSalt: salt, uRes: gasSize });
        return sheet;
      });
      const drawGas = (t) => {
        const gl = G.gl;
        G.pass(gasProg, gas, { uT: t, uTurn: t / D, uRes: gasSize, uGasA: gasSheets[0].colors[0], uGasB: gasSheets[1].colors[0] });
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, gas.colors[0].tex);
        gl.generateMipmap(gl.TEXTURE_2D);
      };
      const nebSize = ctx.pick({ low: [1536, 704], medium: [2048, 944], high: [3072, 1408], ultra: [4096, 1888] });
      const neb = G.target(nebSize[0], nebSize[1], ['rgba16f'], { filter: 'mipmap' });
      G.pass(ctx.program(NEB_FS, { name: 'blackhole/nebula' }), neb, { uSize: nebSize, uPatch: NEB_PATCH });
      G.generateMipmap(neb.colors[0]);
      sharpen(neb.colors[0]);
      const tubeProg = ctx.program(TUBE_FS, { vs: TUBE_VS, name: 'blackhole/stream' });
      const puffProg = ctx.program(PUFF_FS, { vs: PUFF_VS, name: 'blackhole/puffs' });
      const chipProg = ctx.program(CHIP_FS, { vs: CHIP_VS, name: 'blackhole/chips' });
      const REF = v3.norm([0.37, 0.81, 0.45]);

      let now = 0, rockCounts = new Map(), skyOff = [0, 0, 0];
      hooks.shadow = (w) => {
        for (const m of [...rockMeshes, ...smallMeshes]) m.drawShadow(w.shadow, rockDepth, {}, Math.min(rockCounts.get(m) || 0, m.max));
      };
      hooks.draw = (w, f) => {
        const feed = feedAt(now);
        KEY_AT.forEach((p, i) => uKey.set(v3.add(p, skyOff), i * 3));
        const u = { ...w.uniforms(), uBH: v3.add(BH, skyOff), uDisk: v3.scale([3.4, 2.0, 1.0], 1 + 0.6 * feed + 0.2 * flashAt(wrap(now))), uRift: 0.45 + 0.75 * surgeAt(now),
          uKey, uN: NORMAL, uHole: [HOLE_DIR[0], HOLE_DIR[1], HOLE_DIR[2], HOLE_DIST] };
        for (const m of [...rockMeshes, ...smallMeshes]) m.draw(f, rockProg, u, rockCounts.get(m) || 0);
        const t = wrap(now);
        for (const tau of [t, t - D, t + D]) drawMoonlet(f, tau, skyOff, u);
      };

      const camera = (t) => {
        const w = TAU * wrap(t) / D;
        const pose = { eye: [EYE[0] + 0.9 * Math.sin(w), EYE[1] + 0.25 * Math.cos(w), EYE[2] - 0.8 * env(t, 3, 7.5, 8, 11.5)], target: [0.8 + 0.3 * Math.sin(w), 13.5, -40], fov: 46 };
        return pose;
      };

      return {
        reset() { grit.reset(); world.reset(); },
        step(t, dt) {
          grit.step(t, dt, { uVent: vents, uBH: BH, uT: wrap(t + dt) });
        },
        camera,
        render(f) {
          const t = wrap(f.time);
          now = f.time;
          skyOff = v3.sub(f.camera.eye, EYE);
          pixNow = f.camera.pixelScale;
          const BHo = v3.add(BH, skyOff);
          const feed = feedAt(t), jet = jetAt(t), surge = surgeAt(t), pulse = pulseAt(t);
          const heave = surge + 0.35 * pulse;
          const flicker = 1 + 0.04 * Math.sin(TAU * t / D * 17);
          const hit = hitAt(t);
          const flash = flashAt(t);
          const s = (1 + 0.15 * feed + 0.12 * hit) * flicker * (1 + 0.15 * flash);
          world.look.sun = [3.9 * s + 0.1 * jet, 2.2 * s + 0.2 * jet, 0.9 * s + 0.45 * jet];
          world.glow = [0.045 + 0.05 * feed, 0.025 + 0.022 * feed, 0.018 + 0.01 * feed, Math.atan2(SUN[0], SUN[2])];
          world.lights = [
            { pos: [-45, 30, 30], color: [105, 170, 345], radius: 4 },
          ];
          const pull = 0.3 + 0.7 * surge;
          for (const z of [-2, -18]) world.lights.push({ pos: [riftX(z), -2.2, z], color: [6 * pull, 1.5 * pull, 0.24 * pull], radius: 1.4 });
          if (hit > 0.001) {
            world.lights.push({ pos: v3.add(diskPos(HIT_R, HIT_TH, 0.6), skyOff), color: [1150 * hit, 680 * hit, 350 * hit], radius: 6 });
          }
          if (flash > 0.004) {
            world.lights.push({ pos: v3.add(centreAt(TD), skyOff), color: [20000 * flash, 11600 * flash, 5800 * flash], radius: 10, shadow: true, ground: true, shadowFar: 220, shadowNear: 4 });
          }
          const tu = world.terrain.uniforms;
          tu.uSurge = surge * (0.82 + 0.18 * Math.sin(TAU * t / D * 9)) + 0.5 * pulse;
          tu.uHeave = heave;
          floaters.forEach((fl, i) => {
            const l = liftAt(t, fl.delay), h = l * fl.up;
            tu.uFloat.set([fl.x + toHole[0] * l * fl.up * 0.45, fl.z + toHole[2] * l * fl.up * 0.35, fl.size * (1.45 + h * 0.2), 1 / (1 + h / (fl.size * 2.4))], i * 4);
            tu.uFloatH[i] = h + fl.size * 0.15;
          });

          drawGas(t);
          rockCounts = putRocks(t, heave, skyOff);
          for (const tau of [t, t - D, t + D]) { putRubble(tau, skyOff, rockCounts); putRiders(tau, skyOff, rockCounts); }
          ablating.length = 0;

          world.render(f, {
            environment: () => f.environment(holeProg, {
              ...world.uniforms(), uBH: BHo, uE1: E1, uE2: E2, uN: NORMAL, uRs: RS, uLoop: t / D,
              uFeed: feed, uJet: jet, uJetAge: wrap(t - 6.8), uHit: hitAt(t), uHitAt: [HIT_R / RS, HIT_TH], uHitAge: t - T_HIT,
              uEinstein: 0.17, uStream: gatherStream(t), uPix: 1 / f.camera.pixelScale,
              uKnot: [TAU * 3 * t / D + 0.7, TAU * 2 * t / D + 3.9], uGas: gas.colors[0],
              uFlash: [...v3.norm(v3.sub(centreAt(TD), EYE)), flash], uBHNeb: neb.colors[0], uNebPatch: NEB_PATCH,
              uArrive: [24.5 / RS, 1.35, 0.45 * smoothstep(2.45, 3.1, t) * (1 - smoothstep(5.0, 6.1, t))],
            }),
          });

          for (const tau of [t, t - D, t + D]) { precursor(tau, skyOff); underStreamers(tau, skyOff); mainStream(tau, skyOff); }
          flushTubes(f.camera.eye);
          const np = gatherPuffs(t, heave, f.camera.eye, skyOff);
          chipN = 0;
          groundChips(t, skyOff, heave);
          chunkTrails(t, skyOff);
          for (const tau of [t, t - D, t + D]) { farGrit(tau, skyOff); gatherChips(tau, skyOff); putSplash(tau, skyOff); }
          gatherWakes(skyOff);
          const over = { scene: f.transparent(), width: f.width, height: f.height, camera: f.camera };
          const fx = { uSceneDepth: f.depth, uNoise: ctx.noise.noise, uCurl: ctx.noise.curl, uTime: t };
          const glass = { depthTest: false, depthWrite: false, cull: false, blend: 'premult' };
          tubes.draw(over, tubeProg, { ...fx, uPix: f.camera.pixelScale, uBH: BHo, uRef: REF, uGlow: feed }, tubeN, glass);
          if (t > 1.2 && t < TD + 2.4) {
            const tp = tipAt(t);
            tear.draw(over, tearProg, { ...fx, uPix: f.camera.pixelScale, uPath: pathU, uOff: skyOff, uHoleDir: v3.norm(v3.sub(BH, EYE)), uHoleDist: v3.len(v3.sub(BH, EYE)),
              uTau: t, uTipU: tp.ut, uEndU: 0.855, uLead: tp.lead, uAxis: tp.axis }, NTEAR, glass);
          }
          for (const tau of [t, t - D, t + D]) {
            const sg = tau - TD;
            if (sg <= 0 || sg > 6.5) continue;
            const hd = v3.norm(v3.sub(BH, EYE));
            grains.draw(over, grainProg, { ...fx, uPix: f.camera.pixelScale, uPath: pathU, uOff: skyOff, uHoleDir: hd, uHoleDist: v3.len(v3.sub(BH, EYE)), uS: sg, uOn: smoothstep(0, 0.2, sg) * (1 - smoothstep(2.6, 4.2, sg)) }, NGRAIN, glass);
          }
          chips.draw(over, chipProg, { ...fx, uPix: f.camera.pixelScale, uBH: BHo }, chipN, glass);
          puffs.draw(over, puffProg, { ...fx, uCamRight: f.camera.right, uCamUp: f.camera.upVec, uLightDir: SUN, uGlow: feed, uFlashP: flashAt(t) }, np, glass);
          grit.draw(f, { uGlow: feed });
        },
        look(t) {
          const feed = feedAt(t), u = wrap(t);
          const flinch = 1 + 0.03 * bump(u, 3.74, 3.82, 3.9, 4.15) - 0.07 * bump(u, 4.0, 4.3, 4.7, 5.8);
          return { exposure: world.look.exposure * 1.09 * (1 - 0.1 * feed) * flinch, bloom: 0.065, bloomRadius: 1.0, aberration: 0.0, vignette: 0.32, saturation: 1.0, contrast: 1.03 };
        },
      };
    },
  });
})();
