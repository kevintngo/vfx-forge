(() => {
  'use strict';
  const FX = window.FX;
  const { v3 } = FX;
  const add = v3.add, sub = v3.sub, mul = v3.scale, dot = v3.dot, cross = v3.cross, norm = v3.norm;
  const S = FX.smoothstep, clamp = FX.clamp, lerp = FX.lerp;
  const TAU = Math.PI * 2;

  const DUR = 11.5;
  const T = {
    pulse: 0.1, charge: 0.45, ignite: 2.0, build0: 2.45, build1: 5.9, lock: 6.2, land: 6.6,
    clamp: 7.3, status: 7.45,
    recall: 8.05, dis0: 8.55, dis1: 10.15, implode: 10.3,
  };
  const DECK_Y = 0.34, PLAT_Y = 0.25, HOVER = 0.22;
  const CRATE_HALF = 0.625;
  const CRATE_REST = PLAT_Y + CRATE_HALF;
  const HEAD_Y = 3.77;
  const HEAD_DY = HEAD_Y - 4.19;
  const DOOR = { x0: -0.6, x1: 6.5, h: 6.2, z: -10 };
  const FRONT_Z = 14, GATE = { x0: -6.6, x1: 7.6, h: 6.3 };
  const SUN = norm([0.36, 0.17, -0.92]);
  const LENS = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) LENS.push([-0.8 + 0.32 * i, -0.54 + 0.36 * j]);
  const LENS_RANK = LENS.map((p, k) => [Math.hypot(p[0], p[1] * 1.2) + k * 1e-4, k]).sort((a, b) => a[0] - b[0]).map((e, r) => [e[1], r]).sort((a, b) => a[0] - b[0]).map((e) => e[1] / LENS.length);
  const LENS_ON = (k) => 0.7 + 0.85 * LENS_RANK[k];
  const COIL = [[-1.86, -1.3], [1.86, -1.3], [-1.86, 1.3], [1.86, 1.3]];

  const STRIDE = 14;
  const rx = (v, a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
  const ry = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
  const rz = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
  const frame = (o = [0, 0, 0], yaw = 0, tx = 0, tz = 0) => {
    const r = (v) => ry(rx(rz(v, tz), tx), yaw);
    return { o, x: r([1, 0, 0]), y: r([0, 1, 0]), z: r([0, 0, 1]) };
  };
  const ID = frame();
  const apply = (F, p) => [F.o[0] + F.x[0] * p[0] + F.y[0] * p[1] + F.z[0] * p[2], F.o[1] + F.x[1] * p[0] + F.y[1] * p[1] + F.z[1] * p[2], F.o[2] + F.x[2] * p[0] + F.y[2] * p[1] + F.z[2] * p[2]];
  const applyN = (F, n) => [F.x[0] * n[0] + F.y[0] * n[1] + F.z[0] * n[2], F.x[1] * n[0] + F.y[1] * n[1] + F.z[1] * n[2], F.x[2] * n[0] + F.y[2] * n[1] + F.z[2] * n[2]];
  const HUGE = [1e3, 1e3, 1e3];

  class Geo {
    constructor() { this.d = []; }
    vert(v) {
      this.d.push(v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], v.l[0], v.l[1], v.l[2], v.h[0], v.h[1], v.h[2], v.m, v.i);
    }
    tri(a, b, c) {
      const g = cross(sub(b.p, a.p), sub(c.p, a.p));
      if (dot(g, a.n) + dot(g, b.n) + dot(g, c.n) < 0) { const t = b; b = c; c = t; }
      this.vert(a); this.vert(b); this.vert(c);
    }
    quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
    get count() { return this.d.length / STRIDE; }
  }

  function box(geo, F, c, h, r, m, i = 0) {
    const least = Math.min(h[0], h[1], h[2]);
    r = r < 0.4 * least ? r * 0.55 : Math.min(r, least * 0.9);
    const V = (p, n) => ({ p: apply(F, [c[0] + p[0], c[1] + p[1], c[2] + p[2]]), n: applyN(F, n), l: p, h, m, i });
    const P = (a, va, b, vb, w, vw) => { const p = [0, 0, 0]; p[a] = va; p[b] = vb; p[w] = vw; return p; };
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, w = (a + 2) % 3, hu = h[u] - r, hw = h[w] - r;
      for (const s of [-1, 1]) {
        const n = [0, 0, 0]; n[a] = s;
        geo.quad(V(P(a, s * h[a], u, -hu, w, -hw), n), V(P(a, s * h[a], u, hu, w, -hw), n), V(P(a, s * h[a], u, hu, w, hw), n), V(P(a, s * h[a], u, -hu, w, hw), n));
      }
    }
    if (r <= 0) return;
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, w = (a + 2) % 3, hw = h[w] - r;
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        const na = [0, 0, 0]; na[a] = sa;
        const nb = [0, 0, 0]; nb[b] = sb;
        const pa = (sw) => P(a, sa * h[a], b, sb * (h[b] - r), w, sw * hw);
        const pb = (sw) => P(a, sa * (h[a] - r), b, sb * h[b], w, sw * hw);
        geo.quad(V(pa(-1), na), V(pa(1), na), V(pb(1), nb), V(pb(-1), nb));
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      geo.tri(V([sx * h[0], sy * (h[1] - r), sz * (h[2] - r)], [sx, 0, 0]),
        V([sx * (h[0] - r), sy * h[1], sz * (h[2] - r)], [0, sy, 0]),
        V([sx * (h[0] - r), sy * (h[1] - r), sz * h[2]], [0, 0, sz]));
    }
  }

  function cyl(geo, F, c, axis, rad, hl, sides, r, m, i = 0, caps = 3) {
    const u = (axis + 2) % 3, w = (axis + 1) % 3;
    r = Math.min(r, rad * 0.5, hl * 0.8);
    const H = [1e3, hl, rad];
    const V = (ang, radius, along, nr, na) => {
      const p = [0, 0, 0]; p[u] = Math.cos(ang) * radius; p[w] = Math.sin(ang) * radius; p[axis] = along;
      const n = [0, 0, 0]; n[u] = Math.cos(ang) * nr; n[w] = Math.sin(ang) * nr; n[axis] = na;
      return { p: apply(F, add(c, p)), n: applyN(F, n), l: [ang * rad, along, radius], h: H, m, i };
    };
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * TAU, a1 = ((k + 1) / sides) * TAU;
      geo.quad(V(a0, rad, -hl + r, 1, 0), V(a1, rad, -hl + r, 1, 0), V(a1, rad, hl - r, 1, 0), V(a0, rad, hl - r, 1, 0));
      for (const s of [-1, 1]) {
        if (!(caps & (s > 0 ? 2 : 1))) continue;
        if (r > 0) geo.quad(V(a0, rad, s * (hl - r), 0.7, s * 0.7), V(a1, rad, s * (hl - r), 0.7, s * 0.7), V(a1, rad - r, s * hl, 0, s), V(a0, rad - r, s * hl, 0, s));
        geo.tri(V(a0, rad - r, s * hl, 0, s), V(a1, rad - r, s * hl, 0, s), V(a0, 0, s * hl, 0, s));
      }
    }
  }

  function duct(geo, F, c, ro, ri, hl, sides, m, i = 0) {
    const V = (a, r, y, n) => {
      const p = [Math.cos(a) * r, y, Math.sin(a) * r];
      return { p: apply(F, add(c, p)), n: applyN(F, n), l: [a * r, y, r], h: [1e3, hl, ro], m, i };
    };
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * TAU, a1 = ((k + 1) / sides) * TAU;
      const n0 = [Math.cos(a0), 0, Math.sin(a0)], n1 = [Math.cos(a1), 0, Math.sin(a1)];
      geo.quad(V(a0, ro, -hl, n0), V(a1, ro, -hl, n1), V(a1, ro, hl, n1), V(a0, ro, hl, n0));
      geo.quad(V(a0, ri, -hl, mul(n0, -1)), V(a1, ri, -hl, mul(n1, -1)), V(a1, ri, hl, mul(n1, -1)), V(a0, ri, hl, mul(n0, -1)));
      for (const s of [-1, 1]) geo.quad(V(a0, ri, s * hl, [0, s, 0]), V(a1, ri, s * hl, [0, s, 0]), V(a1, ro, s * hl, [0, s, 0]), V(a0, ro, s * hl, [0, s, 0]));
    }
  }

  function spline(ctrl, per) {
    const out = [];
    const P = (k) => ctrl[clamp(k, 0, ctrl.length - 1)];
    for (let k = 0; k + 1 < ctrl.length; k++) {
      const a = P(k - 1), b = P(k), c = P(k + 1), d = P(k + 2);
      for (let j = 0; j < per; j++) {
        const t = j / per, t2 = t * t, t3 = t2 * t;
        out.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
      }
    }
    out.push(ctrl[ctrl.length - 1]);
    return out;
  }

  function tube(geo, pts, rad, sides, m, i = 0) {
    const n = pts.length;
    const tan = pts.map((p, k) => norm(sub(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)])));
    let nr = norm(cross(tan[0], Math.abs(tan[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const rings = [];
    let s = 0;
    for (let k = 0; k < n; k++) {
      if (k) s += v3.len(sub(pts[k], pts[k - 1]));
      nr = norm(sub(nr, mul(tan[k], dot(nr, tan[k]))));
      const bn = cross(tan[k], nr), ring = [];
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * TAU, d = add(mul(nr, Math.cos(a)), mul(bn, Math.sin(a)));
        ring.push({ p: add(pts[k], mul(d, rad)), n: d, l: [s, a * rad, 0], h: HUGE, m, i });
      }
      rings.push(ring);
    }
    for (let k = 0; k + 1 < n; k++) for (let j = 0; j < sides; j++) geo.quad(rings[k][j], rings[k + 1][j], rings[k + 1][j + 1], rings[k][j + 1]);
  }

  function cone(geo, c, rad, len, sides, m, i = 0) {
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * TAU, a1 = ((k + 1) / sides) * TAU, am = (a0 + a1) / 2;
      const V = (p, a) => ({ p, n: norm([Math.cos(a) * len, -rad, Math.sin(a) * len]), l: [a * rad, p[1] - c[1], 0], h: HUGE, m, i });
      geo.tri(V([c[0] + Math.cos(a0) * rad, c[1], c[2] + Math.sin(a0) * rad], a0),
        V([c[0] + Math.cos(a1) * rad, c[1], c[2] + Math.sin(a1) * rad], a1), V([c[0], c[1] - len, c[2]], am));
    }
  }

  function icicles(geo, a, b, n, len, rad, seed) {
    const R = FX.rng(seed * 7919 + n), want = Math.round(n * 0.86);
    for (let k = 0; k < want;) {
      const at = R(), m = 1 + Math.floor(R() * R() * 9), spread = (0.4 + R()) * Math.sqrt(m) * 0.6 / n, tall = 0.35 + 0.65 * R();
      for (let i = 0; i < m && k < want; i++, k++) {
        const off = R() * 2 - 1, u = clamp(at + off * spread, 0, 1);
        const h = clamp(tall * (1 - 0.55 * Math.abs(off)) * (0.45 + 0.75 * R()), 0, 1), l = len * (0.1 + 0.9 * h * h * h);
        cone(geo, [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], rad * (0.4 + 0.8 * h) * (0.75 + 0.5 * R()), l, 5, M.ICE, h);
      }
    }
  }

  function poly(geo, pts, n, m, i = 0, ua = 0, va = 2) {
    const V = (p) => ({ p, n, l: [p[ua], p[va], 0], h: HUGE, m, i });
    for (let k = 1; k + 1 < pts.length; k++) geo.tri(V(pts[0]), V(pts[k]), V(pts[k + 1]));
  }
  const rect = (geo, x0, x1, z0, z1, y, m, i = 0) => poly(geo, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, 1, 0], m, i);

  const M = { STEEL: 0, WALL: 1, DECK: 2, HAZARD: 3, RUBBER: 4, COPPER: 5, EMIT: 6, CRATE: 7, ARMOR: 8, BRUSH: 9, WOOD: 10, DRUM: 11, CONT: 12, PANEL: 13, GLASS: 14, DOOR: 15, ROOF: 16, PLAT: 17, SHAFT: 18, SNOW: 19, ICE: 20 };
  const E = { LAMP: 0, BEACON: 1, STRIP: 2, LENS: 3, STATUS: 4, BOOTH: 5, COIL: 6, SHAFT: 7, LED: 8, DOORLAMP: 9, RUNWAY: 10, BED: 11, HEADLED: 12, NAVR: 13, NAVG: 14, STROBE: 15, HOLD: 16, TAXI: 17 };
  const em = (geo, F, c, h, r, ch, part = 0) => box(geo, F, c, h, r, M.EMIT, ch + part * 0.99);

  function ibeam(geo, F, c, len, axis, i) {
    const h = (a, b, cc) => { const v = [0, 0, 0]; v[axis] = a; v[(axis + 1) % 3] = b; v[(axis + 2) % 3] = cc; return v; };
    box(geo, F, c, h(len / 2, 0.018, 0.11), 0.006, M.STEEL, i);
    box(geo, F, add(c, h(0, 0, 0.11)), h(len / 2, 0.1, 0.016), 0.006, M.STEEL, i);
    box(geo, F, add(c, h(0, 0, -0.11)), h(len / 2, 0.1, 0.016), 0.006, M.STEEL, i);
  }

  function buildShell(geo) {
    const Wn = (pts, n, m, ua, va, i = 0) => poly(geo, pts, n, m, i, ua, va);
    const z = DOOR.z;
    Wn([[-11, 0, z], [DOOR.x0, 0, z], [DOOR.x0, 8.6, z], [-11, 8.6, z]], [0, 0, 1], M.WALL, 0, 1);
    Wn([[DOOR.x0, DOOR.h, z], [DOOR.x1, DOOR.h, z], [DOOR.x1, 8.6, z], [DOOR.x0, 8.6, z]], [0, 0, 1], M.WALL, 0, 1);
    Wn([[DOOR.x1, 0, z], [12, 0, z], [12, 8.6, z], [DOOR.x1, 8.6, z]], [0, 0, 1], M.WALL, 0, 1);
    for (const [za, zb, y0] of [[z, -9, 0], [-9, -3, 4.2], [-3, 14, 0]]) Wn([[-11, y0, za], [-11, y0, zb], [-11, 8.6, zb], [-11, 8.6, za]], [1, 0, 0], M.WALL, 2, 1, 1);
    Wn([[12, 0, z], [12, 0, 14], [12, 8.6, 14], [12, 8.6, z]], [-1, 0, 0], M.WALL, 2, 1, 2);
    Wn([[-11, 8.6, z], [12, 8.6, z], [12, 8.6, 14], [-11, 8.6, 14]], [0, -1, 0], M.ROOF, 0, 2);
    for (const x of [-10.86, -7.9, -0.82, 6.72, 11.86]) ibeam(geo, ID, [x, 4.3, z + 0.14], 8.6, 1, 0.3);
    for (const cz of [-2, 2, 6, 10]) ibeam(geo, frame([-10.86, 0, cz], Math.PI / 2), [0, 4.3, 0], 8.6, 1, 0.5);
    for (const cz of [-6, -2, 2, 6]) ibeam(geo, frame([11.86, 0, cz], Math.PI / 2), [0, 4.3, 0], 8.6, 1, 0.7);
  }

  function buildRoofSteel(geo) {
    for (const tz of [-8.7, -4.5, -0.95, 0.95, 5.2]) {
      const y0 = 6.85, y1 = 7.85;
      box(geo, ID, [0.5, y0, tz], [11.5, 0.07, 0.07], 0.02, M.STEEL, 0.2);
      box(geo, ID, [0.5, y1, tz], [11.5, 0.07, 0.07], 0.02, M.STEEL, 0.4);
      for (let x = -10.4, k = 0; x < 11.5; x += 1.5, k++) {
        box(geo, ID, [x, (y0 + y1) / 2, tz], [0.035, (y1 - y0) / 2, 0.035], 0.008, M.STEEL, 0.6);
        const a = [x, k % 2 ? y1 : y0, tz], b = [x + 1.5, k % 2 ? y0 : y1, tz];
        if (x + 1.5 < 11.6) tube(geo, [a, b], 0.032, 6, M.STEEL, 0.8);
      }
    }
    for (const x of [-6.2, 6.4]) box(geo, ID, [x, 8.22, 2], [0.09, 0.16, 12], 0.02, M.STEEL, 0.1);
    box(geo, ID, [-7.4, 7.3, 2], [0.45, 0.36, 12], 0.08, M.PANEL, 0.3);
    for (let cz = -9; cz < 13; cz += 2.2) box(geo, ID, [-7.4, 7.3, cz], [0.49, 0.4, 0.05], 0.02, M.STEEL, 0.5);
  }

  function buildFront(geo) {
    const z = FRONT_Z, mid = (GATE.x0 + GATE.x1) / 2, half = (GATE.x1 - GATE.x0) / 2;
    const Wn = (x0, x1, y0, i) => poly(geo, [[x0, y0, z], [x1, y0, z], [x1, 8.6, z], [x0, 8.6, z]], [0, 0, -1], M.WALL, i, 0, 1);
    Wn(-11, GATE.x0, 0, 3);
    Wn(GATE.x1, 12, 0, 4);
    Wn(GATE.x0, GATE.x1, GATE.h, 5);
    for (const x of [GATE.x0, GATE.x1]) {
      const out = x < mid ? -1 : 1;
      ibeam(geo, ID, [x + out * 0.2, 4.3, z - 0.13], 8.6, 1, 0.3);
      box(geo, ID, [x + out * 0.02, GATE.h / 2, z - 0.09], [0.06, GATE.h / 2, 0.09], 0.02, M.ARMOR, 0.2);
      box(geo, ID, [x + out * 0.24, 0.7, z - 0.27], [0.2, 0.7, 0.012], 0.004, M.HAZARD, 0.2);
      cyl(geo, ID, [x - out * 0.14, 0.45, z - 0.45], 1, 0.09, 0.45, 12, 0.02, M.HAZARD, 0.4);
    }
    box(geo, ID, [mid, GATE.h + 0.11, z - 0.14], [half + 0.34, 0.11, 0.13], 0.03, M.STEEL, 0.45);
    cyl(geo, ID, [mid, GATE.h + 0.62, z - 0.42], 0, 0.34, half - 0.05, 22, 0.02, M.DOOR, 0.3);
    for (let x = GATE.x0 + 0.5; x < GATE.x1; x += 1.6) cyl(geo, ID, [x, GATE.h + 0.62, z - 0.42], 0, 0.36, 0.035, 22, 0.008, M.STEEL, 0.4);
    box(geo, ID, [GATE.x1 + 0.32, GATE.h + 0.62, z - 0.42], [0.24, 0.26, 0.26], 0.06, M.PANEL, 0.4);
    for (const x of [-3.6, 0.5, 4.6]) {
      box(geo, ID, [x, GATE.h - 0.07, z - 0.3], [0.3, 0.07, 0.11], 0.025, M.ARMOR, 0.3);
      em(geo, ID, [x, GATE.h - 0.145, z - 0.3], [0.24, 0.006, 0.07], 0.003, E.LAMP);
    }
    for (const [x, y, w, hh] of [[-9.2, 1.5, 0.45, 0.62], [-8.1, 1.25, 0.3, 0.4], [9.6, 1.4, 0.5, 0.55]]) {
      box(geo, ID, [x, y, z - 0.12], [w, hh, 0.11], 0.025, M.PANEL, 0.3 + x * 0.01);
      box(geo, ID, [x, y + hh * 0.3, z - 0.24], [w * 0.5, 0.05, 0.008], 0.003, M.HAZARD, 0.2);
    }
    for (const [y, r, m] of [[2.6, 0.08, M.PANEL], [2.9, 0.055, M.DRUM]]) {
      tube(geo, [[-10.9, y, z - 0.14], [GATE.x0 - 0.45, y, z - 0.14]], r, 8, m, 1.3);
      tube(geo, [[GATE.x1 + 0.45, y, z - 0.14], [11.9, y, z - 0.14]], r, 8, m, 1.3);
    }
    box(geo, ID, [0.5, 0.004, z + 0.06], [11.5, 0.012, 0.26], 0.006, M.DECK, 0.7);
  }

  function buildApron(geo) {
    for (const [x, z, yaw, half, info] of [[-8.4, 17.2, 0.3, [0.5, 0.42, 0.5], 0.2], [-7.2, 17.9, -0.15, [0.4, 0.34, 0.4], 0.6], [9.6, 19.4, -0.5, [0.55, 0.46, 0.55], 0.4]]) {
      pallet(geo, [x, 0, z], yaw);
      woodCrate(geo, [x, 0.137, z], half, yaw, info);
    }
    woodCrate(geo, [-8.35, 0.977, 17.25], [0.32, 0.26, 0.32], 0.7, 0.9);
    for (const [x, z, i] of [[-6.2, 16.3, 0.05], [-5.6, 16.6, 0.3], [8.4, 17.0, 0.55], [8.95, 16.6, 0.8], [8.75, 17.55, 0.3]]) barrel(geo, [x, 0, z], i, x * 2);
    for (const [x, z] of [[-10.5, 23.5], [11.5, 25.0]]) {
      box(geo, ID, [x, 0.14, z], [0.34, 0.14, 0.34], 0.06, M.ARMOR, 0.3);
      cyl(geo, ID, [x, 3.0, z], 1, 0.085, 2.9, 10, 0.012, M.STEEL, 0.4);
      for (const y of [1.2, 2.6, 4.0]) cyl(geo, ID, [x, y, z], 1, 0.11, 0.05, 10, 0.012, M.BRUSH, 0.3);
      box(geo, ID, [x, 6.02, z], [0.62, 0.11, 0.17], 0.04, M.ARMOR, 0.3);
      for (const dx of [-0.36, 0, 0.36]) em(geo, ID, [x + dx, 6.0, z - 0.175], [0.14, 0.08, 0.008], 0.004, E.RUNWAY, 0.5);
    }
  }

  function buildDoor(geo) {
    const zf = DOOR.z + 0.16;
    for (const x of [DOOR.x0 - 0.16, DOOR.x1 + 0.16]) {
      box(geo, ID, [x, 3.15, DOOR.z + 0.05], [0.16, 3.15, 0.2], 0.035, M.STEEL, 0.15);
      box(geo, ID, [x, 0.75, zf + 0.1], [0.165, 0.75, 0.01], 0.004, M.HAZARD, 0.2);
      for (let y = 1.9; y < 6; y += 0.9) box(geo, ID, [x, y, zf + 0.1], [0.11, 0.05, 0.015], 0.008, M.STEEL, 0.35);
    }
    for (let y = 0.55, k = 0; y < 6.1; y += 0.46 + 0.17 * hash3(k, 5, 61), k++) {
      box(geo, ID, [DOOR.x0 + 0.022, y, DOOR.z + 0.09 - 0.12 * hash3(k, 6, 61)], [0.022, 0.035 + 0.05 * hash3(k, 7, 61), 0.06 + 0.04 * hash3(k, 8, 61)], 0.01, M.STEEL, 0.15);
    }
    tube(geo, [[DOOR.x0 + 0.03, 0.1, DOOR.z - 0.03], [DOOR.x0 + 0.03, 4.4, DOOR.z - 0.03], [DOOR.x0 + 0.03, 4.6, DOOR.z + 0.02], [DOOR.x0 + 0.03, 6.2, DOOR.z + 0.02]], 0.028, 8, M.RUBBER, 0.3);
    box(geo, ID, [2.95, DOOR.h + 0.22, DOOR.z + 0.14], [10.6, 0.14, 0.13], 0.03, M.STEEL, 0.45);
    box(geo, ID, [2.95, DOOR.h + 0.5, DOOR.z + 0.08], [10.6, 0.08, 0.09], 0.02, M.ARMOR, 0.5);
    for (const [cx, hw, id] of [[-2.43, 1.8, 0.1], [8.33, 1.8, 0.6]]) {
      box(geo, ID, [cx, 3.13, zf], [hw, 3.11, 0.055], 0.02, M.DOOR, id);
      for (let y = 0.95; y < 6.1; y += 0.86) box(geo, ID, [cx, y, zf + 0.065], [hw - 0.12, 0.045, 0.02], 0.014, M.DOOR, id);
      for (const ex of [-hw + 0.08, 0, hw - 0.08]) box(geo, ID, [cx + ex, 3.13, zf + 0.07], [0.07, 3.1, 0.026], 0.012, M.STEEL, id);
      box(geo, ID, [cx, 0.26, zf + 0.1], [hw, 0.22, 0.012], 0.006, M.HAZARD, id);
      for (let x = -hw + 0.6; x < hw; x += 1.7) {
        box(geo, ID, [cx + x, DOOR.h + 0.02, zf + 0.04], [0.07, 0.16, 0.05], 0.015, M.STEEL, id);
        cyl(geo, ID, [cx + x, DOOR.h + 0.18, zf + 0.08], 2, 0.085, 0.035, 14, 0.01, M.STEEL, id);
        cyl(geo, ID, [cx + x, DOOR.h + 0.18, zf + 0.118], 2, 0.026, 0.006, 6, 0.002, M.BRUSH, id);
      }
    }
    const mid = (DOOR.x0 + DOOR.x1) / 2, hw = (DOOR.x1 - DOOR.x0) / 2 + 0.05;
    box(geo, ID, [mid, DOOR.h - 0.37, DOOR.z - 0.1], [hw, 0.456, 0.02], 0.012, M.DOOR, 0.95);
    box(geo, frame([mid, DOOR.h - 0.9, DOOR.z - 0.1], 0, 0, 0.006), [0, 0, 0], [hw, 0.055, 0.05], 0.02, M.ARMOR, 0.3);
    for (const x of [DOOR.x0 + 0.5, mid, DOOR.x1 - 0.5]) box(geo, ID, [x, DOOR.h - 0.9, DOOR.z - 0.045], [0.12, 0.04, 0.008], 0.004, M.HAZARD, 3.0);
    icicles(geo, [DOOR.x0 + 0.06, DOOR.h - 0.95, DOOR.z - 0.085], [DOOR.x1 - 0.06, DOOR.h - 0.95, DOOR.z - 0.085], 80, 0.46, 0.022, 3);
    icicles(geo, [DOOR.x0 + 0.02, DOOR.h - 0.96, DOOR.z - 0.11], [DOOR.x0 + 1.3, DOOR.h - 0.96, DOOR.z - 0.11], 18, 0.8, 0.032, 9);
    box(geo, ID, [2.95, 0.004, DOOR.z + 0.2], [8.6, 0.007, 0.06], 0.003, M.DECK, 0.4);
    for (const z of [DOOR.z + 0.34, DOOR.z + 0.6]) box(geo, ID, [2.95, 0.006, z], [3.62, 0.008, 0.022], 0.004, M.ARMOR, 0.3);
    for (let x = DOOR.x0 + 0.06; x < DOOR.x1; x += 0.085) box(geo, ID, [x, 0.008, DOOR.z + 0.47], [0.016, 0.006, 0.11], 0, M.STEEL, 0.5);
    box(geo, ID, [DOOR.x0 - 0.42, 2.4, DOOR.z + 0.2], [0.09, 0.16, 0.06], 0.02, M.ARMOR, 0.2);
    em(geo, ID, [DOOR.x0 - 0.42, 2.46, DOOR.z + 0.265], [0.035, 0.035, 0.008], 0.008, E.DOORLAMP);
    box(geo, ID, [DOOR.x0 - 0.42, 2.0, DOOR.z + 0.2], [0.07, 0.12, 0.05], 0.015, M.PANEL, 0.3);
  }

  function lampHousing(geo, pos, dir) {
    const yaw = Math.atan2(dir[0], dir[2]), pitch = -Math.asin(dir[1]);
    const F = frame(pos, yaw, pitch);
    box(geo, F, [0, 0, -0.05], [0.3, 0.14, 0.14], 0.045, M.ARMOR, 0.3);
    box(geo, F, [0, 0, 0.1], [0.33, 0.17, 0.02], 0.012, M.STEEL, 0.4);
    em(geo, F, [0, 0, 0.123], [0.27, 0.12, 0.006], 0.004, E.LAMP);
    box(geo, F, [0, 0.19, 0.13], [0.34, 0.018, 0.17], 0.008, M.ARMOR, 0.6);
    tube(geo, [apply(F, [0, -0.05, -0.18]), add(pos, [-dir[0] * 0.4, 0.12, -dir[2] * 0.4])], 0.035, 8, M.STEEL, 0.2);
  }

  function buildLamps(geo, lamps) {
    for (const L of lamps) lampHousing(geo, L.pos, L.dir);
    box(geo, ID, [7.25, 4.5, DOOR.z + 0.12], [0.2, 0.05, 0.12], 0.015, M.STEEL, 0.2);
    cyl(geo, ID, [7.25, 4.58, DOOR.z + 0.14], 1, 0.11, 0.035, 14, 0.01, M.ARMOR, 0.3);
    cyl(geo, ID, [7.25, 4.68, DOOR.z + 0.14], 1, 0.085, 0.07, 14, 0.035, M.EMIT, E.BEACON);
    cyl(geo, ID, [7.25, 4.765, DOOR.z + 0.14], 1, 0.095, 0.018, 14, 0.008, M.ARMOR, 0.5);
  }

  function buildStair(geo, y) {
    const za = DOOR.z + 1.19, zb = DOOR.z + 1.95, zm = (za + zb) / 2, hw = (zb - za) / 2;
    const xt = -5.25, xf = -9.35, run = xt - xf, n = 16, ang = Math.atan2(y, run), len = Math.hypot(run, y);
    box(geo, ID, [-4.86, y, (DOOR.z + 1.15 + zb) / 2], [0.41, 0.035, (zb - DOOR.z - 1.15) / 2], 0.01, M.DECK, 0.7);
    for (const x of [-5.22, -4.49]) cyl(geo, ID, [x, y / 2, zb - 0.05], 1, 0.045, y / 2, 10, 0.01, M.STEEL, 0.4);
    for (const z of [za, zb]) box(geo, frame([(xt + xf) / 2, y / 2 - 0.02, z], 0, 0, ang), [0, 0, 0], [len / 2 + 0.05, 0.11, 0.018], 0.006, M.STEEL, 0.3);
    for (let k = 0; k < n; k++) {
      const x = xf + (k + 0.5) * run / n, ty = (k + 1) * y / n;
      box(geo, ID, [x, ty - 0.016, zm], [run / n / 2 + 0.015, 0.016, hw - 0.02], 0.006, M.DECK, 0.3 + (k % 3) * 0.2);
      box(geo, ID, [x + run / n / 2, ty - 0.02, zm], [0.012, 0.022, hw - 0.02], 0.004, M.HAZARD, 3.0);
    }
    const rail = (u, h) => [xf + run * u, y * u + h, zb - 0.01];
    for (const u of [0.02, 0.35, 0.68, 1.0]) tube(geo, [rail(u, -0.05), rail(u, 1.0)], 0.024, 8, M.BRUSH, 0.3);
    tube(geo, [rail(0, 1.0), rail(1.0, 1.0), [-4.46, y + 1.0, zb - 0.01]], 0.028, 8, M.BRUSH, 0.1);
    tube(geo, [rail(0, 0.52), rail(1.0, 0.52), [-4.46, y + 0.52, zb - 0.01]], 0.022, 8, M.BRUSH, 0.1);
    cyl(geo, ID, [-4.46, y + 0.5, zb - 0.01], 1, 0.024, 0.5, 8, 0.006, M.BRUSH, 0.3);
    tube(geo, [[-4.46, y + 1.0, zb - 0.01], [-4.46, y + 1.0, DOOR.z + 1.1]], 0.026, 8, M.BRUSH, 0.1);
  }

  function buildGallery(geo) {
    const y = 3.5, x0 = -11, x1 = -4.45, zi = DOOR.z, zo = DOOR.z + 1.15;
    buildStair(geo, y);
    box(geo, ID, [x1 + 0.005, y + 0.09, (zi + zo) / 2], [0.012, 0.09, (zo - zi) / 2], 0.004, M.STEEL, 0.4);
    const dx = -9.0, dz = DOOR.z + 0.1;
    box(geo, ID, [dx, y + 1.1, dz - 0.03], [0.56, 1.1, 0.05], 0.015, M.STEEL, 0.25);
    box(geo, ID, [dx, y + 1.07, dz + 0.035], [0.47, 1.03, 0.02], 0.008, M.DOOR, 0.3);
    em(geo, ID, [dx + 0.06, y + 1.55, dz + 0.058], [0.16, 0.22, 0.004], 0.002, E.BOOTH);
    for (const [u, v, hu, hv] of [[0, 0.24, 0.2, 0.016], [0, -0.24, 0.2, 0.016], [-0.18, 0, 0.016, 0.25], [0.18, 0, 0.016, 0.25], [0, 0, 0.16, 0.004], [0.0, 0, 0.004, 0.22]])
      box(geo, ID, [dx + 0.06 + u, y + 1.55 + v, dz + 0.066], [hu, hv, 0.006], 0.002, M.ARMOR, 0.3);
    box(geo, ID, [dx - 0.34, y + 1.05, dz + 0.072], [0.05, 0.012, 0.018], 0.006, M.BRUSH, 0.2);
    box(geo, ID, [dx, y + 0.18, dz + 0.06], [0.44, 0.13, 0.004], 0.002, M.BRUSH, 0.6);
    for (const v of [0.45, 1.75]) cyl(geo, ID, [dx + 0.49, y + v, dz + 0.05], 1, 0.016, 0.07, 8, 0.003, M.BRUSH, 0.3);
    box(geo, ID, [(x0 + x1) / 2, y, (zi + zo) / 2], [(x1 - x0) / 2, 0.035, (zo - zi) / 2], 0.01, M.DECK, 0.7);
    box(geo, ID, [(x0 + x1) / 2, y - 0.06, zo], [(x1 - x0) / 2, 0.08, 0.035], 0.012, M.STEEL, 0.2);
    for (let x = x0 + 0.5; x <= x1; x += 1.55) {
      tube(geo, [[x, y - 0.95, zi + 0.05], [x, y - 0.08, zo - 0.12]], 0.04, 6, M.STEEL, 0.4);
      cyl(geo, ID, [x, y + 0.55, zo - 0.05], 1, 0.028, 0.53, 8, 0.008, M.STEEL, 0.6);
    }
    cyl(geo, ID, [x1 - 0.02, y + 0.55, zo - 0.05], 1, 0.028, 0.53, 8, 0.008, M.STEEL, 0.6);
    for (const ry_ of [y + 1.07, y + 0.56]) tube(geo, [[x0, ry_, zo - 0.05], [x1, ry_, zo - 0.05]], 0.026, 8, M.BRUSH, 0.1);
    tube(geo, [[x1 - 0.02, y + 1.07, zi], [x1 - 0.02, y + 1.07, zo - 0.05]], 0.026, 8, M.BRUSH, 0.1);
    box(geo, ID, [(x0 + x1) / 2, y + 0.09, zo - 0.03], [(x1 - x0) / 2, 0.05, 0.012], 0.004, M.HAZARD, 0.6);
    const bx = -6.25, by = 4.8, bz = DOOR.z + 0.12;
    box(geo, ID, [bx, by, bz - 0.04], [1.75, 0.86, 0.06], 0.02, M.STEEL, 0.3);
    em(geo, ID, [bx, by + 0.02, bz + 0.025], [1.58, 0.7, 0.008], 0.004, E.BOOTH);
    for (const dx of [-1.62, -0.54, 0.54, 1.62]) box(geo, ID, [bx + dx, by + 0.02, bz + 0.05], [0.045, 0.74, 0.035], 0.014, M.ARMOR, 0.2);
    for (const dy of [0.74, -0.7]) box(geo, ID, [bx, by + dy, bz + 0.05], [1.68, 0.05, 0.045], 0.016, M.ARMOR, 0.2);
    box(geo, ID, [bx, by + 0.98, bz + 0.12], [1.85, 0.05, 0.22], 0.015, M.PANEL, 0.4);
    box(geo, ID, [-5.95, 6.05, DOOR.z + 0.2], [4.95, 0.05, 0.18], 0.015, M.STEEL, 0.2);
    box(geo, ID, [-10.78, 4.6, 2], [0.18, 0.05, 12], 0.015, M.STEEL, 0.2);
    for (const [py, pr, c] of [[2.2, 0.09, M.PANEL], [2.52, 0.065, M.DRUM], [2.8, 0.05, M.BRUSH]]) {
      const k0 = -9.5 - (2.8 - py) * 0.25, k1 = -2.5 + (2.8 - py) * 0.25, b = 0.16;
      const back = c !== M.DRUM;
      if (back) tube(geo, [[-10.72, py, DOOR.z + 0.05], [-10.72, py, k0 - b], [-10.72, py - 0.04, k0 - 0.07], [-10.72, py - b, k0], [-10.72, 0.0, k0]], pr, 10, c, 1.3);
      tube(geo, [[-10.72, 0.0, k1], [-10.72, py - b, k1], [-10.72, py - 0.04, k1 + 0.07], [-10.72, py, k1 + b], [-10.72, py, 14]], pr, 10, c, 1.3);
      for (const z of back ? [k0, k1] : [k1]) cyl(geo, ID, [-10.72, 0.02, z], 1, pr * 1.6, 0.02, 14, 0.008, M.ARMOR, 0.3);
      for (let z = -1; z < 14; z += 2.0) {
        box(geo, ID, [-10.82, py, z], [0.12, pr + 0.03, 0.035], 0.008, M.STEEL, 0.3);
        cyl(geo, ID, [-10.72, py, z + 0.55], 2, pr * 1.3, 0.04, 12, 0.012, M.STEEL, 0.6);
      }
    }
    tube(geo, spline([[7.9, 0, DOOR.z + 0.2], [7.9, 4, DOOR.z + 0.2], [8.0, 7.2, DOOR.z + 0.25], [8.6, 7.9, DOOR.z + 0.3], [12, 8.0, DOOR.z + 0.3]], 8), 0.14, 12, M.PANEL, 0.2);
    for (let y2 = 0.6; y2 < 7; y2 += 1.3) cyl(geo, ID, [7.92, y2, DOOR.z + 0.2], 1, 0.17, 0.035, 14, 0.012, M.STEEL, 0.4);
    const C = frame([-5.85, 0, -3.3], 0.62);
    box(geo, C, [0, 1.0, 0], [0.62, 0.92, 0.34], 0.035, M.PANEL, 0.75);
    box(geo, C, [0, 0.05, 0], [0.66, 0.05, 0.38], 0.015, M.ARMOR, 0.2);
    box(geo, C, [0.0, 1.055, 0.346], [0.57, 0.815, 0.013], 0.008, M.PANEL, 0.3);
    box(geo, C, [0.0, 0.225, 0.352], [0.57, 0.012, 0.006], 0.003, M.ARMOR, 0.3);
    for (const y of [0.44, 1.07, 1.66]) {
      cyl(geo, C, [-0.585, y, 0.366], 1, 0.019, 0.075, 10, 0.004, M.BRUSH, 0.3);
      box(geo, C, [-0.555, y, 0.362], [0.022, 0.05, 0.003], 0.001, M.BRUSH, 0.5);
    }
    cyl(geo, C, [0.47, 1.03, 0.368], 2, 0.036, 0.01, 14, 0.004, M.BRUSH, 0.2);
    cyl(geo, C, [0.47, 1.03, 0.388], 2, 0.012, 0.018, 8, 0.003, M.BRUSH, 0.4);
    box(geo, C, [0.47, 1.0, 0.41], [0.013, 0.072, 0.012], 0.006, M.ARMOR, 0.6);
    for (let k = 0; k < 4; k++) {
      cyl(geo, C, [0.47, 1.68 - k * 0.082, 0.362], 2, 0.025, 0.006, 12, 0.002, M.ARMOR, 0.3);
      em(geo, C, [0.47, 1.68 - k * 0.082, 0.37], [0.012, 0.012, 0.006], 0.01, E.LED, 0.11 + k * 0.23);
    }
    box(geo, C, [-0.2, 1.56, 0.361], [0.135, 0.125, 0.003], 0.002, M.HAZARD, 2.75);
    {
      const O = apply(C, [0, 0, 0]), n = norm(sub(apply(C, [0, 0, 1]), O));
      const bolt = [[-0.09, 0.33], [0.095, 0.33], [0.035, 0.11], [0.235, 0.11], [-0.082, -0.262], [-0.122, -0.252], [-0.06, -0.025], [-0.235, -0.025]];
      const Q = (i) => apply(C, [-0.2 + bolt[i][0] * 0.37, 1.55 + bolt[i][1] * 0.37, 0.3652]);
      for (const [i, j, k] of [[0, 1, 2], [0, 2, 6], [0, 6, 7], [2, 3, 4], [2, 4, 5], [2, 5, 6]]) poly(geo, [Q(i), Q(j), Q(k)], n, M.RUBBER, 0.2, 2, 1);
    }
    box(geo, C, [-0.26, 0.55, 0.357], [0.22, 0.17, 0.004], 0.002, M.ARMOR, 0.6);
    for (let k = 0; k < 7; k++) box(geo, frame(apply(C, [-0.26, 0.42 + k * 0.043, 0.368]), 0.62, -0.55), [0, 0, 0], [0.19, 0.004, 0.016], 0.002, M.PANEL, 0.25 + k * 0.02);
    box(geo, C, [0.24, 0.66, 0.362], [0.088, 0.095, 0.006], 0.003, M.HAZARD, 2.75);
    cyl(geo, C, [0.24, 0.66, 0.38], 2, 0.05, 0.014, 18, 0.006, M.DRUM, 0.26);
    box(geo, C, [0.24, 0.66, 0.402], [0.014, 0.056, 0.014], 0.006, M.DRUM, 0.3);
    for (const dx of [-0.4, -0.15, 0.12, 0.4]) {
      cyl(geo, C, [dx, 0.155, 0.355], 2, 0.055, 0.016, 12, 0.006, M.ARMOR, 0.2);
      cyl(geo, C, [dx, 0.155, 0.384], 2, 0.042, 0.018, 8, 0.004, M.BRUSH, 0.5);
    }
    box(geo, C, [0, 1.99, 0], [0.64, 0.05, 0.36], 0.015, M.ARMOR, 0.6);
    for (const dx of [-0.35, -0.1, 0.15]) {
      tube(geo, spline([apply(C, [dx, 2.0, 0]), apply(C, [dx, 2.8, -0.05]), [-7.4 + dx, 4.0, -6.4], [-8.2 + dx, 5.6, -9.6], [-8.2 + dx, 6.0, -9.7]], 8), 0.04, 8, M.STEEL, 0.3);
    }
  }

  function container(geo, pos, yaw, info, len = 1.25, hy = 0.62, hz = 0.62) {
    const F = frame(pos, yaw);
    const hx = len, pitch = hy > 1 ? 0.28 : 0.19, rw = hy > 1 ? 0.07 : 0.045;
    box(geo, F, [0, hy, 0], [hx - 0.06, hy - 0.06, hz - 0.06], 0.02, M.CONT, info);
    for (let x = -hx + 0.2; x < hx - 0.1; x += pitch) for (const z of [-hz + 0.045, hz - 0.045]) box(geo, F, [x, hy, z], [rw, hy - 0.1, 0.03], 0.016, M.CONT, info);
    for (let z = -hz + 0.2; z < hz - 0.1; z += pitch) for (const x of [-hx + 0.045]) box(geo, F, [x, hy, z], [0.03, hy - 0.1, rw], 0.016, M.CONT, info);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(geo, F, [sx * (hx - 0.045), hy, sz * (hz - 0.045)], [0.055, hy, 0.055], 0.012, M.ARMOR, info);
    for (const y of [0.055, 2 * hy - 0.055]) {
      for (const sz of [-1, 1]) box(geo, F, [0, y, sz * (hz - 0.045)], [hx - 0.08, 0.055, 0.052], 0.012, M.ARMOR, info);
      for (const sx of [-1, 1]) box(geo, F, [sx * (hx - 0.045), y, 0], [0.052, 0.055, hz - 0.08], 0.012, M.ARMOR, info);
    }
    for (const z of [-0.48 * hz, 0.48 * hz]) {
      tube(geo, [apply(F, [hx - 0.03, 0.08, z]), apply(F, [hx - 0.03, 2 * hy - 0.08, z])], 0.022, 6, M.BRUSH, 0.3);
      box(geo, F, [hx - 0.01, hy, z + 0.09], [0.012, 0.022, 0.11], 0.006, M.BRUSH, 0.4);
    }
    box(geo, F, [hx - 0.025, 0.66 * hy, -0.25 * hz], [0.006, 0.075 * hy, 0.12 * hz], 0.003, M.ARMOR, info);
  }
  const YARD_BOXES = [
    [17, -38, -0.55, 0.05, 2], [19.5, -30, 1.2, 0.3, 1], [-7, -36.5, 0.25, 0.55, 1], [-9.5, -46, 0.62, 0.3, 1], [23, -52, 0.4, 0.55, 1],
    [-4.5, -52, 1.35, 0.05, 1], [-13.5, 27, 0.35, 0.05, 2], [-8, 33, 1.42, 0.3, 1], [14.5, 31, -0.3, 0.55, 2], [18.5, 23, 1.25, 0.05, 1],
  ];
  function buildFreight(geo) {
    YARD_BOXES.forEach(([x, z, yaw, info, stack], i) => {
      for (let k = 0; k < stack; k++) {
        const j = k ? (hash3(i, k, 41) - 0.5) * 0.14 : 0;
        container(geo, [x + j * 2, 0.02 + k * 2.6, z - j], yaw + j * 0.6, k ? [0.3, 0.55, 0.8][(i + k) % 3] : info, 3.02, 1.29, 1.2);
      }
    });
  }

  function barrel(geo, pos, info, yaw = 0) {
    const F = frame(pos, yaw);
    cyl(geo, F, [0, 0.44, 0], 1, 0.29, 0.44, 20, 0.02, M.DRUM, info);
    for (const y of [0.021, 0.3, 0.59, 0.855]) cyl(geo, F, [0, y, 0], 1, 0.303, 0.021, 20, 0.008, M.DRUM, info, 3);
    cyl(geo, F, [0.12, 0.9, 0.05], 1, 0.038, 0.012, 10, 0.004, M.BRUSH, 0.3);
    cyl(geo, F, [-0.1, 0.895, -0.08], 1, 0.022, 0.008, 8, 0.002, M.BRUSH, 0.6);
  }

  function woodCrate(geo, pos, half, yaw, info) {
    const F = frame(pos, yaw);
    const [hx, hy, hz] = half;
    box(geo, F, [0, hy, 0], [hx - 0.025, hy - 0.025, hz - 0.025], 0.008, M.WOOD, info);
    const bar = (c, h) => box(geo, F, c, h, 0.008, M.WOOD, info + 0.31);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar([sx * (hx - 0.03), hy, sz * (hz - 0.03)], [0.034, hy, 0.034]);
    for (const y of [0.035, 2 * hy - 0.035]) {
      for (const sz of [-1, 1]) bar([0, y, sz * (hz - 0.012)], [hx, 0.035, 0.014]);
      for (const sx of [-1, 1]) bar([sx * (hx - 0.012), y, 0], [0.014, 0.035, hz]);
    }
    for (const sz of [-1, 1]) {
      const a = apply(F, [-hx + 0.06, 0.07, sz * (hz - 0.002)]), b = apply(F, [hx - 0.06, 2 * hy - 0.07, sz * (hz - 0.002)]);
      tube(geo, [a, b], 0.018, 4, M.WOOD, info + 0.62);
    }
    for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) box(geo, F, [sx * (hx - 0.02), sy ? 2 * hy - 0.035 : 0.035, sz * (hz - 0.02)], [0.036, 0.036, 0.036], 0.006, M.ARMOR, 0.3);
  }

  function pallet(geo, pos, yaw) {
    const F = frame(pos, yaw);
    for (let k = -3; k <= 3; k++) box(geo, F, [k * 0.17, 0.125, 0], [0.065, 0.012, 0.6], 0.004, M.WOOD, 0.1 + k * 0.07);
    for (const z of [-0.54, 0, 0.54]) {
      for (const x of [-0.54, 0, 0.54]) box(geo, F, [x, 0.065, z], [0.065, 0.048, 0.055], 0.006, M.WOOD, 0.5);
      box(geo, F, [0, 0.012, z], [0.6, 0.012, 0.055], 0.004, M.WOOD, 0.8);
    }
  }

  function hardCase(geo, F, h, info) {
    const [hx, hy, hz] = h;
    box(geo, F, [0, 0, 0], h, 0.028, M.CONT, info);
    box(geo, F, [0, hy * 0.42, 0], [hx + 0.005, 0.008, hz + 0.005], 0.003, M.RUBBER, 0.3);
    for (const sz of [-1, 1]) for (const k of [-0.58, -0.2, 0.2, 0.58]) box(geo, F, [k * hx, -hy * 0.25, sz * (hz + 0.006)], [0.016, hy * 0.6, 0.008], 0.006, M.CONT, info);
    for (const sx of [-1, 1]) for (const k of [-0.45, 0.45]) box(geo, F, [sx * (hx + 0.006), -hy * 0.2, k * hz], [0.008, hy * 0.62, 0.016], 0.006, M.CONT, info);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
      box(geo, F, [sx * (hx - 0.022), sy * (hy - 0.022), sz * (hz - 0.022)], [0.034, 0.034, 0.034], 0.012, M.ARMOR, 0.3);
    for (const k of [-0.55, 0.55]) {
      box(geo, F, [k * hx, hy * 0.42, hz + 0.016], [0.026, 0.038, 0.01], 0.006, M.BRUSH, 0.3);
      box(geo, F, [k * hx, hy * 0.42 - 0.016, hz + 0.028], [0.018, 0.012, 0.006], 0.003, M.ARMOR, 0.4);
    }
    tube(geo, [apply(F, [-0.08, hy * 0.2, hz + 0.008]), apply(F, [-0.06, hy * 0.08, hz + 0.045]), apply(F, [0.06, hy * 0.08, hz + 0.045]), apply(F, [0.08, hy * 0.2, hz + 0.008])], 0.011, 8, M.RUBBER, 0.4);
    box(geo, F, [0, -hy * 0.48, hz + 0.0155], [hx * 0.78, 0.028, 0.0018], 0.001, M.PANEL, 0.2);
    for (const [k, w] of [[-0.62, 0.035], [-0.42, 0.014], [-0.33, 0.014], [-0.2, 0.024], [0.3, 0.05], [0.52, 0.012], [0.6, 0.02]])
      box(geo, F, [k * hx, -hy * 0.48, hz + 0.0185], [w, 0.017, 0.0008], 0.0004, M.ARMOR, 0.2);
  }

  function cart(geo, pos, yaw) {
    const F = frame(pos, yaw);
    box(geo, F, [0, 0.34, 0], [0.72, 0.045, 0.42], 0.015, M.ARMOR, 0.4);
    box(geo, F, [0, 0.39, 0], [0.68, 0.008, 0.38], 0.003, M.DECK, 0.3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cyl(geo, F, [sx * 0.55, 0.13, sz * 0.36], 2, 0.122, 0.05, 24, 0.018, M.RUBBER, 0.2);
      for (let k = 0; k < 26; k++) {
        const a = (k / 26) * TAU, W = frame(apply(F, [sx * 0.55, 0.13, sz * 0.36]), yaw, 0, a);
        box(geo, W, [0, 0.1185, 0], [0.01, 0.005, 0.043], 0.002, M.RUBBER, 0.5);
      }
      cyl(geo, F, [sx * 0.55, 0.13, sz * 0.412], 2, 0.078, 0.006, 20, 0.003, M.STEEL, 0.4);
      cyl(geo, F, [sx * 0.55, 0.13, sz * 0.42], 2, 0.04, 0.01, 14, 0.004, M.BRUSH, 0.2);
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.4; cyl(geo, F, [sx * 0.55 + Math.cos(a) * 0.056, 0.13 + Math.sin(a) * 0.056, sz * 0.421], 2, 0.009, 0.006, 6, 0.002, M.BRUSH, 0.6); }
      box(geo, F, [sx * 0.55, 0.25, sz * 0.36], [0.09, 0.05, 0.035], 0.01, M.STEEL, 0.4);
    }
    tube(geo, spline([apply(F, [-0.7, 0.36, -0.3]), apply(F, [-0.86, 0.9, -0.3]), apply(F, [-0.9, 0.93, 0]), apply(F, [-0.86, 0.9, 0.3]), apply(F, [-0.7, 0.36, 0.3])], 6), 0.022, 8, M.BRUSH, 0.2);
    const top = 0.398;
    hardCase(geo, frame(apply(F, [-0.24, top + 0.17, -0.03]), yaw + 0.12), [0.31, 0.17, 0.25], 0.55);
    hardCase(geo, frame(apply(F, [0.37, top + 0.12, 0.05]), yaw - 0.09), [0.24, 0.12, 0.29], 0.8);
    hardCase(geo, frame(apply(F, [-0.2, top + 0.34 + 0.085, 0.0]), yaw - 0.2), [0.2, 0.085, 0.16], 0.1);
    const S = frame(apply(F, [0.37, top, 0.05]), yaw - 0.09);
    for (const [c, h] of [[[0.1, 0.247, 0], [0.028, 0.004, 0.3]], [[0.1, 0.125, 0.298], [0.028, 0.122, 0.004]], [[0.1, 0.125, -0.298], [0.028, 0.122, 0.004]]])
      box(geo, S, c, h, 0.002, M.DRUM, 0.3);
    box(geo, S, [0.1, 0.258, 0.08], [0.036, 0.012, 0.05], 0.006, M.BRUSH, 0.2);
  }

  function farHangar(geo, pos, yaw) {
    const F = frame(pos, yaw);
    box(geo, F, [0, 2.4, 0], [7.5, 2.4, 5.0], 0.12, M.WALL, 0.55);
    for (const s of [-1, 1]) {
      const R = frame(apply(F, [0, 5.35, s * 2.5]), yaw);
      const n = 9;
      for (let k = 0; k < n; k++) box(geo, R, [0, 0.55 - (k + 0.5) / n * 1.1, s * ((k + 0.5) / n * 5.2 - 2.6)], [7.7, 0.075, 0.31], 0.03, M.ARMOR, 0.2 + k * 0.05);
    }
    box(geo, F, [0, 5.98, 0], [7.75, 0.09, 0.28], 0.05, M.PANEL, 0.8);
    box(geo, F, [-1.2, 1.75, 5.02], [2.6, 1.75, 0.05], 0.02, M.ARMOR, 0.2);
    em(geo, F, [0.95, 1.62, 5.08], [0.34, 1.55, 0.015], 0.01, E.LAMP, 0.4);
    box(geo, F, [-1.55, 1.75, 5.1], [2.1, 1.75, 0.04], 0.02, M.DOOR, 0.45);
    for (let x = -6.4; x <= 6.41; x += 2.56) box(geo, F, [x, 2.4, 5.06], [0.09, 2.4, 0.06], 0.02, M.STEEL, 0.4);
    for (const x of [3.6, 5.3]) em(geo, F, [x, 3.3, 5.05], [0.42, 0.22, 0.02], 0.012, E.HOLD, 0.5);
    for (let k = 0; k < 5; k++) box(geo, F, [-5.8 + k * 0.3, 0.45 + (k % 2) * 0.2, 5.5], [0.13, 0.45 + (k % 2) * 0.2, 0.13], 0.05, M.DRUM, 0.2 + k * 0.13);
    for (let k = -3; k <= 3; k++) box(geo, F, [k * 2.15, 4.98 + 0.05 * hash3(k + 3, 1, 21), 5.02], [1.14, 0.13 + 0.07 * hash3(k + 3, 2, 21), 0.3], 0.12, M.SNOW, 0);
    icicles(geo, apply(F, [-7.5, 4.82, 5.2]), apply(F, [7.5, 4.82, 5.2]), 40, 0.8, 0.06, 23);
    for (const x of [-6.4, 2.6, 6.6]) box(geo, F, [x, 0.08, 5.55], [1.1, 0.3, 0.55], 0.28, M.SNOW, 0);
  }

  function placeScaled(geo, src, F, k) {
    const d = src.d, grow = (v) => (v < 999 ? v * k : v);
    for (let o = 0; o < d.length; o += STRIDE) {
      const p = apply(F, [d[o] * k, d[o + 1] * k, d[o + 2] * k]), n = applyN(F, [d[o + 3], d[o + 4], d[o + 5]]);
      geo.d.push(p[0], p[1], p[2], n[0], n[1], n[2], d[o + 6] * k, d[o + 7] * k, d[o + 8] * k, grow(d[o + 9]), grow(d[o + 10]), grow(d[o + 11]), d[o + 12], d[o + 13]);
    }
  }

  function mainHangar(geo, pos, yaw) {
    const F = frame(pos, yaw);
    const W = 20, D = 11, EAVE = 9.2, RISE = 4.6;
    const arcY = (x) => EAVE + RISE * Math.sqrt(Math.max(0, 1 - (x / (W + 0.3)) ** 2));
    box(geo, F, [0, EAVE / 2, -D], [W, EAVE / 2, 0.2], 0.05, M.WALL, 0.4);
    for (const sx of [-1, 1]) box(geo, F, [sx * W, EAVE / 2, 0], [0.2, EAVE / 2, D], 0.05, M.WALL, 0.4);
    box(geo, F, [-14.5, EAVE / 2, D], [5.5, EAVE / 2, 0.2], 0.05, M.WALL, 0.6);
    box(geo, F, [13.5, EAVE / 2, D], [6.5, EAVE / 2, 0.2], 0.05, M.WALL, 0.6);
    box(geo, F, [-1, 9.85, D], [8.0, 0.65, 0.2], 0.05, M.WALL, 0.6);
    for (let x = -W + 0.5; x < W; x += 1.0) {
      const top = arcY(x);
      box(geo, F, [x, (EAVE + top) / 2, D], [0.52, (top - EAVE) / 2 + 0.02, 0.16], 0.03, M.WALL, 0.7);
    }
    for (const x of [-20, -16, -12, 8, 12, 16, 20]) box(geo, F, [x, EAVE / 2, D + 0.3], [0.24, EAVE / 2, 0.14], 0.04, M.STEEL, 0.5);
    for (const [x0, x1] of [[-20, -9.2], [7.2, 20]]) for (const y of [2.9, 6.1]) box(geo, F, [(x0 + x1) / 2, y, D + 0.27], [(x1 - x0) / 2, 0.11, 0.09], 0.03, M.ARMOR, 0.3 + 0.2 * (y > 4));
    for (const x of [-18.3, -9.4, 9.6, 18.6]) {
      tube(geo, [apply(F, [x, EAVE - 0.1, D + 0.5]), apply(F, [x, 0.5, D + 0.5]), apply(F, [x + 0.45, 0.12, D + 0.75])], 0.16, 6, M.BRUSH, 0.4);
    }
    for (const [x, y, hw] of [[-13.2, 10.9, 1.2], [-5.6, 12.1, 0.9], [9.4, 11.6, 1.4]]) {
      box(geo, F, [x, y, D + 0.2], [hw, 0.55, 0.06], 0.02, M.ARMOR, 0.2);
      for (let k = -2; k <= 2; k++) box(geo, F, [x, y + k * 0.2, D + 0.29], [hw - 0.08, 0.035, 0.04], 0.01, M.STEEL, 0.5);
    }
    for (let x = -18; x <= 18; x += 4) { const top = arcY(x) - 0.4; if (top > EAVE + 0.6) box(geo, F, [x, (EAVE + top) / 2, D + 0.2], [0.09, (top - EAVE) / 2, 0.05], 0.02, M.STEEL, 0.4); }
    for (let z = -D; z <= D; z += 5.5) for (const sx of [-1, 1]) box(geo, F, [sx * (W + 0.26), EAVE / 2, z], [0.1, EAVE / 2, 0.2], 0.04, M.STEEL, 0.5);
    box(geo, F, [0, EAVE + 0.05, D + 0.3], [W + 0.4, 0.14, 0.14], 0.04, M.STEEL, 0.3);
    const N = 22;
    for (let i = 0; i < N; i++) {
      const x0 = -W - 0.5 + (i / N) * (2 * W + 1), x1 = -W - 0.5 + ((i + 1) / N) * (2 * W + 1);
      const y0 = arcY(Math.min(Math.abs(x0), W) * Math.sign(x0)), y1 = arcY(Math.min(Math.abs(x1), W) * Math.sign(x1));
      const R = frame(apply(F, [(x0 + x1) / 2, (y0 + y1) / 2 + 0.12, 0]), yaw, 0, Math.atan2(y1 - y0, x1 - x0));
      box(geo, R, [0, 0, 0], [Math.hypot(x1 - x0, y1 - y0) / 2 + 0.08, 0.1, D + 0.6], 0.04, M.ARMOR, 0.3 + (i % 3) * 0.1);
      const sl = Math.hypot(x1 - x0, y1 - y0) / 2;
      if (hash3(i, 5, 12) > 0.22) box(geo, R, [(hash3(i, 7, 12) - 0.5) * 0.5, 0.19 + 0.05 * hash3(i, 3, 12), D + 0.36], [sl * (0.55 + 0.6 * hash3(i, 9, 12)), 0.1 + 0.2 * hash3(i, 1, 12) * hash3(i, 11, 12), 0.34], 0.12, M.SNOW, 0);
      for (let k = 0; k < 2; k++) if (hash3(i, k, 14) > 0.5) box(geo, R, [(hash3(i, k, 15) - 0.5) * 1.6 * sl, 0.14, (hash3(i, k, 16) * 2 - 1) * D * 0.7 + D * 0.2],
        [sl * (0.5 + 0.7 * hash3(i, k, 17)), 0.05 + 0.08 * hash3(i, k, 18), 1.2 + 2.6 * hash3(i, k, 19)], 0.3, M.SNOW, 0);
      for (let z = -D + 0.5; z < D; z += 2.6) box(geo, R, [0, 0.14, z], [sl + 0.08, 0.05, 0.05], 0.015, M.STEEL, 0.5);
    }
    icicles(geo, apply(F, [-W, EAVE - 0.08, D + 0.42]), apply(F, [W, EAVE - 0.08, D + 0.42]), 110, 1.1, 0.07, 31);
    for (let x = -W + 1.2; x < W; x += 2.7) {
      if (x > -10 && x < 8) continue;
      box(geo, F, [x, 0.1, D + 0.75], [1.5, 0.22 + 0.25 * hash3(Math.round(x), 2, 13), 0.62], 0.3, M.SNOW, 0);
    }
    for (const x of [-9, 0, 9]) box(geo, F, [x, arcY(x) + 0.55, 0], [0.7, 0.32, 1.4], 0.12, M.PANEL, 0.3);
    box(geo, F, [-5, 4.6, D + 0.3], [4.0, 4.6, 0.1], 0.03, M.DOOR, 0.45);
    box(geo, F, [10.9, 4.6, D + 0.52], [3.9, 4.6, 0.1], 0.03, M.DOOR, 0.45);
    for (let x = -8.4; x < -1.2; x += 1.15) box(geo, F, [x, 4.6, D + 0.43], [0.06, 4.5, 0.04], 0.02, M.STEEL, 0.6);
    for (let x = 7.5; x < 14.4; x += 1.15) box(geo, F, [x, 4.6, D + 0.65], [0.06, 4.5, 0.04], 0.02, M.STEEL, 0.6);
    box(geo, F, [1.5, 9.35, D + 0.5], [13.6, 0.14, 0.2], 0.04, M.ARMOR, 0.3);
    box(geo, F, [-0.9, 0.55, D + 0.3], [0.08, 0.55, 0.08], 0.02, M.HAZARD, 0.4);
    box(geo, F, [3.0, 4.4, -D + 0.5], [8.5, 4.4, 0.04], 0.01, M.WALL, 0.93);
    box(geo, F, [-1.6, 2.0, -D + 0.7], [1.3, 2.0, 0.12], 0.02, M.DOOR, 0.6);
    em(geo, F, [8.4, 2.2, -D + 0.6], [0.85, 0.5, 0.02], 0.01, E.HOLD, 0.5);
    for (const x of [7.85, 8.4, 8.95]) box(geo, F, [x, 2.2, -D + 0.64], [0.03, 0.5, 0.012], 0.004, M.STEEL, 0.4);
    for (let i = 0; i < 5; i++) {
      const x = -3.6 + i * 2.9 + 0.4 * hash3(i, 1, 81), z = -D + 2.2 + 1.3 * hash3(i, 2, 81);
      for (let y = 1.1; y < 5.2; y += 1.3) box(geo, F, [x + 0.6, y, z], [0.75, 0.05, 0.45], 0.01, M.ARMOR, 0.4);
      for (const s of [-0.1, 1.3]) box(geo, F, [x + s, 2.6, z], [0.05, 2.6, 0.45], 0.01, M.ARMOR, 0.3);
      for (let k = 0; k < 3; k++) if (hash3(i, k, 82) > 0.3) box(geo, F, [x + 0.35 + 0.4 * hash3(i, k, 83), 1.5 + k * 1.3, z], [0.3 + 0.15 * hash3(i, k, 84), 0.3 + 0.12 * hash3(i, k, 85), 0.35], 0.05, M.ARMOR, hash3(i, k, 86));
    }
    box(geo, F, [-1.2, 2.2, -2.5], [3.2, 0.95, 1.5], 0.7, M.ARMOR, 0.5);
    box(geo, F, [1.9, 2.45, -2.5], [0.9, 0.55, 0.9], 0.45, M.ARMOR, 0.5);
    box(geo, frame(apply(F, [-3.6, 3.4, -2.5]), yaw, 0, 0.55), [0, 0, 0], [0.12, 1.2, 0.9], 0.08, M.ARMOR, 0.5);
    for (const x of [-3.0, 0.6]) for (const z of [-3.5, -1.5]) box(geo, F, [x, 0.65, z], [0.09, 0.65, 0.09], 0.03, M.STEEL, 0.3);
    for (let x = -3.4; x <= 9.4; x += 1.6) {
      box(geo, F, [x, 9.15, D - 4.0], [0.04, 0.5, 0.04], 0, M.STEEL, 0.4);
      tube(geo, [apply(F, [x, 8.65, D - 4.0]), apply(F, [x + 1.6, 9.65, D - 4.0])], 0.05, 4, M.STEEL, 0.5);
    }
    for (const y of [8.65, 9.65]) box(geo, F, [3.0, y, D - 4.0], [6.5, 0.07, 0.07], 0, M.STEEL, 0.4);
    box(geo, F, [3.0, 5.7, D - 5.0], [6.4, 0.14, 0.45], 0.03, M.ARMOR, 0.4);
    for (let x = -3; x <= 9; x += 0.95) box(geo, F, [x, 6.25, D - 4.6], [0.035, 0.45, 0.035], 0.01, M.ARMOR, 0.4);
    box(geo, F, [3.0, 6.72, D - 4.6], [6.4, 0.045, 0.045], 0.01, M.ARMOR, 0.4);
    for (let i = 0; i < 4; i++) {
      const x = -2.4 + i * 1.05;
      for (let y = 0.9; y < 4.2; y += 1.0) box(geo, F, [x + 0.5, y, D - 4.8], [0.55, 0.05, 0.4], 0.01, M.STEEL, 0.4);
      box(geo, F, [x, 2.05, D - 4.8], [0.05, 2.05, 0.4], 0.01, M.STEEL, 0.4);
      for (let k = 0; k < 3; k++) if (hash3(i, k, 77) > 0.35) box(geo, F, [x + 0.3 + 0.35 * hash3(i, k, 78), 1.2 + k, D - 4.75], [0.25, 0.22 + 0.1 * hash3(i, k, 79), 0.3], 0.04, M.DRUM, hash3(i, k, 80));
    }
    box(geo, F, [4.8, 1.35, D - 3.6], [2.3, 1.05, 1.5], 0.6, M.ARMOR, 0.6);
    box(geo, F, [5.6, 2.65, D - 3.6], [1.0, 0.35, 0.8], 0.3, M.ARMOR, 0.6);
    for (const x of [3.2, 6.4]) box(geo, F, [x, 0.2, D - 3.6], [0.18, 0.2, 1.3], 0.05, M.RUBBER, 0.2);
    for (const x of [-1.5, 3, 7.5]) {
      box(geo, F, [x, 8.45, D - 2.5], [0.34, 0.14, 0.34], 0.1, M.ARMOR, 0.4);
      em(geo, F, [x, 8.29, D - 2.5], [0.22, 0.02, 0.22], 0.01, E.LAMP, 0.2);
    }
    for (const [x0, x1] of [[-19, -10], [15, 19]]) for (let x = x0, i = 0; x <= x1; x += 1.75, i++) {
      box(geo, F, [x, 7.6, D + 0.22], [0.58, 0.4, 0.03], 0.01, M.STEEL, 0.3);
      if (hash3(i, x0, 91) > 0.3) em(geo, F, [x, 7.6, D + 0.26], [0.48, 0.31, 0.012], 0.006, E.HOLD, 0.5);
      else box(geo, F, [x, 7.6, D + 0.26], [0.48, 0.31, 0.012], 0.006, M.GLASS, 0.2);
      box(geo, F, [x, 7.6, D + 0.29], [0.03, 0.31, 0.012], 0.004, M.STEEL, 0.3);
    }
    for (const x of [-7.6, -2.3, 4.6]) {
      box(geo, F, [x, 10.5, D + 0.62], [0.42, 0.1, 0.28], 0.05, M.ARMOR, 0.3);
      em(geo, F, [x, 10.4, D + 0.97], [0.34, 0.09, 0.03], 0.012, E.LAMP, 0.2);
      box(geo, F, [x, 10.66, D + 0.3], [0.05, 0.05, 0.3], 0.015, M.STEEL, 0.3);
    }
    for (const [cx, cy, hx, hy] of [[0, 1.6, 1.0, 0.22], [0, 0, 0.9, 0.22], [0, -1.6, 1.0, 0.22], [0.82, 0.8, 0.22, 0.62], [0.82, -0.8, 0.22, 0.62]])
      box(geo, F, [-15.2 + cx, 3.9 + cy, D + 0.23], [hx, hy, 0.012], 0.005, M.PANEL, 0.2);
    box(geo, F, [23.4, 2.0, 2.0], [3.2, 2.0, 5.0], 0.08, M.WALL, 0.7);
    const L = frame(apply(F, [23.4, 4.35, 2.0]), yaw, 0, -0.18);
    box(geo, L, [0, 0, 0], [3.5, 0.09, 5.3], 0.04, M.ARMOR, 0.5);
    em(geo, F, [22.6, 2.3, 7.03], [0.7, 0.45, 0.02], 0.01, E.HOLD, 0.5);
    box(geo, F, [25.0, 1.15, 7.04], [0.55, 1.15, 0.02], 0.01, M.DOOR, 0.45);
    for (let y = 0.4; y < 10.4; y += 0.42) box(geo, F, [-20.45, y, D - 0.4], [0.03, 0.025, 0.28], 0.008, M.STEEL, 0.2);
  }

  function mast(geo, pos, h, yaw) {
    const F = frame(pos, yaw), seg = 5;
    for (let k = 0; k < seg; k++) cyl(geo, F, [0, (k + 0.5) * h / seg, 0], 1, 0.26 - 0.13 * k / seg, h / seg / 2 + 0.02, 10, 0.03, M.STEEL, 0.4, 0);
    box(geo, F, [0, 0.18, 0], [0.5, 0.18, 0.5], 0.06, M.ARMOR, 0.3);
    duct(geo, F, [0, h - 1.25, 0], 0.8, 0.62, 0.05, 16, M.ARMOR, 0.3);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; box(geo, F, [Math.cos(a) * 0.76, h - 0.72, Math.sin(a) * 0.76], [0.035, 0.5, 0.035], 0.01, M.ARMOR, 0.3); }
    duct(geo, F, [0, h - 0.22, 0], 0.8, 0.72, 0.035, 16, M.ARMOR, 0.3);
    box(geo, F, [0, h + 0.1, 0], [1.75, 0.09, 0.09], 0.025, M.STEEL, 0.4);
    for (const x of [-1.55, -0.55, 0.55, 1.55]) {
      const L = frame(apply(F, [x, h - 0.08, 0.14]), yaw, 0.62, 0);
      box(geo, L, [0, 0, 0], [0.34, 0.2, 0.18], 0.06, M.ARMOR, 0.4);
      em(geo, L, [0, 0, 0.19], [0.25, 0.13, 0.012], 0.006, E.LAMP, 0.3);
    }
    em(geo, F, [0, h + 0.45, 0], [0.07, 0.1, 0.07], 0.03, E.NAVR);
  }

  function pipeStack(geo, pos, yaw) {
    const F = frame(pos, yaw), r = 0.4, L = 3.1;
    [[-0.84, 0, 0.84], [-0.42, 0.42], [0]].forEach((row, k) => row.forEach((z, j) => {
      const y = 0.16 + r + k * r * 1.74, x = (hash3(k, j, 55) - 0.5) * 0.3;
      cyl(geo, F, [x, y, z], 0, r, L, 20, 0.035, M.ARMOR, 0.2 + 0.23 * ((j + k) % 3));
      for (const s of [-1, 1]) cyl(geo, F, [x + s * (L + 0.004), y, z], 0, r * 0.74, 0.006, 18, 0.002, M.RUBBER, 0.3);
    }));
    for (const x of [-2.1, 0, 2.1]) box(geo, F, [x, 0.08, 0], [0.11, 0.08, 1.4], 0.025, M.WOOD, 0.3);
    for (const x of [-2.3, 2.3]) tube(geo, [apply(F, [x, 0.16, -1.29]), apply(F, [x, 0.95, -1.24]), apply(F, [x, 2.14, 0]), apply(F, [x, 0.95, 1.24]), apply(F, [x, 0.16, 1.29])], 0.03, 6, M.BRUSH, 0.3);
  }

  function fenceRun(geo, a, b) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(len / 2.6));
    const yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u;
      const lean = (hash3(i, Math.round(a[0]), 63) - 0.5) * 0.14;
      box(geo, frame([x, 0, z], yaw, 0, lean), [0, 0.62, 0], [0.075, 0.62, 0.075], 0.02, M.WOOD, 0.4 + 0.5 * hash3(i, 2, 64));
      pts.push([x - Math.sin(lean) * 1.0 * Math.cos(yaw), z + Math.sin(lean) * 1.0 * Math.sin(yaw)]);
    }
    for (let i = 0; i < n; i++) for (const y of [0.58, 1.05]) tube(geo, [[pts[i][0], y, pts[i][1]], [pts[i + 1][0], y - 0.02, pts[i + 1][1]]], 0.045, 5, M.WOOD, 0.7);
  }

  function lampPost(geo, pos, yaw) {
    const F = frame(pos, yaw);
    cyl(geo, F, [0, 2.3, 0], 1, 0.09, 2.3, 8, 0.02, M.STEEL, 0.4);
    box(geo, F, [0, 0.12, 0], [0.2, 0.12, 0.2], 0.05, M.ARMOR, 0.3);
    box(geo, F, [-0.35, 4.55, 0], [0.4, 0.05, 0.05], 0.015, M.STEEL, 0.4);
    box(geo, F, [-0.72, 4.5, 0], [0.22, 0.09, 0.16], 0.05, M.ARMOR, 0.3);
    em(geo, F, [-0.72, 4.4, 0], [0.17, 0.025, 0.11], 0.008, E.LAMP, 0.3);
  }

  function shed(geo, pos, yaw) {
    const F = frame(pos, yaw);
    box(geo, F, [0, 1.3, 0], [2.6, 1.3, 1.7], 0.06, M.WALL, 0.7);
    for (const s of [-1, 1]) {
      const R = frame(apply(F, [0, 2.95, s * 0.92]), yaw, s * 0.45, 0);
      box(geo, R, [0, 0, 0], [2.85, 0.07, 1.08], 0.03, M.ARMOR, 0.35);
    }
    for (let k = 0; k < 4; k++) box(geo, F, [0, 2.72 + k * 0.14, 0], [2.6, 0.075, 1.55 - k * 0.4], 0.01, M.WALL, 0.5);
    em(geo, F, [-1.1, 1.45, 1.72], [0.55, 0.38, 0.012], 0.006, E.HOLD, 0.5);
    box(geo, F, [-1.1, 1.45, 1.735], [0.03, 0.38, 0.008], 0.003, M.STEEL, 0.3);
    box(geo, F, [1.2, 0.98, 1.72], [0.48, 0.98, 0.02], 0.01, M.DOOR, 0.45);
    em(geo, F, [1.2, 2.14, 1.76], [0.09, 0.05, 0.05], 0.02, E.LAMP, 0.3);
    cyl(geo, F, [1.9, 3.35, -0.4], 1, 0.09, 0.4, 10, 0.02, M.STEEL, 0.3);
  }

  function stencil(geo, F, c, str, s) {
    const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
    const P = { a: [0, 1, 0.42, 0.11], g: [0, 0, 0.42, 0.11], d: [0, -1, 0.42, 0.11], b: [0.36, 0.5, 0.11, 0.44], c: [0.36, -0.5, 0.11, 0.44], e: [-0.36, -0.5, 0.11, 0.44], f: [-0.36, 0.5, 0.11, 0.44] };
    [...str].forEach((ch, i) => {
      const off = (i - (str.length - 1) / 2) * 1.2 * s;
      for (const k of SEG[ch]) { const [u, v, hu, hv] = P[k]; box(geo, F, [c[0] + off + u * s, c[1] + v * s, c[2]], [hu * s, hv * s, 0.006], 0.002, M.PANEL, 0.2); }
    });
  }

  function isoBox(geo, pos, yaw, info, num) {
    const hx = 3.02, hy = 1.29, hz = 1.2;
    container(geo, pos, yaw, info, hx, hy, hz);
    const F = frame(pos, yaw);
    for (const sx of [-1, 1]) for (const y of [0.09, 2 * hy - 0.09]) for (const sz of [-1, 1])
      box(geo, F, [sx * (hx - 0.06), y, sz * (hz - 0.05)], [0.09, 0.09, 0.075], 0.02, M.ARMOR, 0.3);
    box(geo, F, [hx + 0.006, hy, 0], [0.008, hy - 0.12, 0.014], 0.004, M.RUBBER, 0.3);
    for (const z of [-0.78 * hz, -0.18 * hz, 0.18 * hz, 0.78 * hz]) {
      tube(geo, [apply(F, [hx + 0.03, 0.1, z]), apply(F, [hx + 0.03, 2 * hy - 0.1, z])], 0.024, 6, M.BRUSH, 0.3);
      for (const y of [0.16, 2 * hy - 0.16]) box(geo, F, [hx + 0.02, y, z], [0.02, 0.05, 0.07], 0.01, M.STEEL, 0.4);
    }
    for (const z of [-0.5 * hz, 0.5 * hz]) box(geo, F, [hx + 0.05, 1.1, z + 0.1], [0.012, 0.025, 0.13], 0.008, M.BRUSH, 0.4);
    box(geo, F, [-0.9, 1.78, hz + 0.012], [1.25, 0.34, 0.004], 0.002, M.CONT, info + 0.25);
    stencil(geo, F, [-0.9, 1.78, hz + 0.02], num, 0.27);
    box(geo, F, [1.6, 0.62, hz + 0.012], [0.42, 0.2, 0.004], 0.002, M.PANEL, 0.4);
    box(geo, F, [1.6, 0.62, hz + 0.018], [0.34, 0.03, 0.003], 0.001, M.ARMOR, 0.3);
  }

  function buildFarYard(geo) {
    isoBox(geo, [-3.3, 0.02, -31.5], -1.05, 0.3, '418');
    isoBox(geo, [-3.42, 2.62, -31.35], -1.12, 0.05, '207');
    const top = frame([-3.42, 5.2, -31.35], -1.12);
    for (const [x, z, hxs, hzs, h] of [[-1.3, 0.05, 1.55, 1.12, 0.11], [0.9, -0.1, 1.4, 1.0, 0.085], [2.2, 0.2, 0.7, 0.8, 0.13], [-2.5, -0.2, 0.55, 0.85, 0.15]])
      box(geo, top, [x, h * 0.6, z], [hxs, h, hzs], h * 0.95, M.SNOW, 0);
    icicles(geo, apply(top, [-2.9, -0.02, 1.21]), apply(top, [2.9, -0.02, 1.21]), 40, 0.5, 0.03, 41);
    for (let i = 0; i < 110; i++) {
      const side = i % 2 ? 8.9 : -2.0, z = -13.2 - 30 * Math.pow(hash3(i, 1, 301), 1.3);
      const x = side + (hash3(i, 2, 301) - 0.5) * 1.5;
      const s = 0.05 + 0.2 * Math.pow(hash3(i, 3, 301), 2.5);
      const y = 0.06 + 0.46 * Math.exp(-((x - side) * (x - side)) / 0.6) * (0.4 + 0.6 * hash3(i, 4, 301));
      const F = frame([x, y, z], hash3(i, 5, 301) * TAU, (hash3(i, 6, 301) - 0.5) * 1.3, (hash3(i, 7, 301) - 0.5) * 1.3);
      box(geo, F, [0, 0, 0], [s, s * (0.45 + 0.4 * hash3(i, 8, 301)), s * (0.6 + 0.6 * hash3(i, 9, 301))], s * 0.12, M.SNOW, 0);
    }
    const craft = new Geo();
    buildCraft(craft, [0, 0, 0], 0);
    const K = 2.4, C = frame([15.2, 0, -64], 0.78);
    placeScaled(geo, craft, C, K);
    for (const x of [-1.5, 1.45]) for (const sz of [-1, 1]) {
      const foot = apply(C, [x * K * 1.04, 0.1, sz * 1.42 * K]), knee = apply(C, [x * K, 0.55 * K, sz * 1.2 * K]), hip = apply(C, [x * K * 0.96, 1.25 * K, sz * 0.9 * K]);
      tube(geo, [hip, knee], 0.24, 8, M.ARMOR, 0.3);
      tube(geo, [knee, foot], 0.15, 8, M.BRUSH, 0.5);
      cyl(geo, frame(foot, 0.78), [0, -0.04, 0], 1, 0.55, 0.1, 12, 0.03, M.ARMOR, 0.3);
    }
    const R = frame(apply(C, [-2.24 * K, 0.98 * K, 0]), 0.78, 0, 0.62);
    for (let k = 0; k < 8; k++) box(geo, R, [-(0.09 + k * 0.135) * K, 0.05 * K, 0], [0.05, 0.03, 0.54 * K], 0.012, M.ARMOR, 0.4);
    const E2 = frame(apply(C, [-3.37 * K, 0.165 * K, 0]), 0.78, 0, 0.62);
    box(geo, E2, [0, 0, 0], [0.75, 0.05, 0.56 * K], 0.02, M.DECK, 0.4);
    for (const x of [-1.45, 1.15]) for (const sz of [-1, 1]) box(geo, C, [x * K, 0.07, sz * 0.98 * K], [0.42, 0.07, 0.34], 0.05, M.ARMOR, 0.4);
    mainHangar(geo, [-6, 0, -137], 0.04);
    farHangar(geo, [-18, 0, -84], 0.36);
    farHangar(geo, [31, 0, -100], -0.45);
    mast(geo, [-0.6, 0, -72], 15.5, 0.25);
    mast(geo, [20.8, 0, -100], 17.5, -0.3);
    pipeStack(geo, [18.6, 0, -37], 0.52);
    shed(geo, [-9.5, 0, -63], 0.42);
    for (const [x, z] of [[14.6, -29], [15.3, -47], [16.2, -66], [17.4, -86]]) lampPost(geo, [x, 0, z], 0);
    fenceRun(geo, [-34, -78], [-9, -88]);
    fenceRun(geo, [19, -70], [40, -84]);
    for (let k = 0; k < 3; k++) box(geo, frame([3.6, 0, -52], 0.5), [0, 0.14 + k * 0.28, 0], [1.4 - k * 0.2, 0.13, 0.55], 0.03, M.WOOD, 0.3 + k * 0.2);
    for (const [x, z, i] of [[5.6, -51.6, 0.3], [6.2, -52.3, 0.55], [5.9, -50.9, 0.05], [15.8, -55, 0.3], [16.4, -54.4, 0.55]]) barrel(geo, [x, 0, z], i, x);
  }

  function buildYard(geo) {
    const wheel = (F, c, r, w) => {
      cyl(geo, F, c, 2, r, w, 22, 0.05, M.RUBBER, 0.2);
      const out = (d) => [c[0], c[1], c[2] + Math.sign(c[2]) * (w + d)];
      cyl(geo, F, out(0.006), 2, r * 0.6, 0.012, 18, 0.006, M.PANEL, 0.3);
      cyl(geo, F, out(0.02), 2, r * 0.4, 0.008, 14, 0.003, M.ARMOR, 0.3);
      cyl(geo, F, out(0.032), 2, r * 0.17, 0.018, 10, 0.006, M.BRUSH, 0.3);
    };
    const B = frame([2.5, 0, -21.2], 0.34);
    box(geo, B, [0, 0.56, 0], [1.42, 0.08, 0.5], 0.03, M.ARMOR, 0.4);
    for (const x of [-0.95, -0.28]) for (const z of [-0.62, 0.62]) wheel(B, [x, 0.31, z], 0.31, 0.11);
    for (const x of [-0.95, -0.28]) box(geo, B, [x, 0.66, 0], [0.34, 0.03, 0.72], 0.012, M.STEEL, 0.3);
    cyl(geo, B, [-0.12, 1.2, 0], 0, 0.56, 1.14, 26, 0.16, M.DRUM, 0.75);
    for (const x of [-0.86, 0.62]) cyl(geo, B, [x, 1.2, 0], 0, 0.575, 0.04, 26, 0.012, M.STEEL, 0.4);
    box(geo, B, [-0.12, 0.72, 0], [1.0, 0.1, 0.4], 0.04, M.STEEL, 0.5);
    cyl(geo, B, [-0.4, 1.77, 0], 1, 0.17, 0.05, 18, 0.02, M.BRUSH, 0.3);
    box(geo, B, [0.2, 1.75, 0], [0.34, 0.025, 0.16], 0.01, M.ARMOR, 0.2);
    for (const z of [-0.578, 0.578]) box(geo, B, [-0.12, 1.2, z], [0.26, 0.17, 0.006], 0.003, M.HAZARD, 0.4);
    cyl(geo, B, [0.55, 1.78, 0.05], 1, 0.065, 0.05, 14, 0.008, M.STEEL, 0.3);
    cyl(geo, B, [0.55, 1.85, 0.05], 1, 0.09, 0.022, 14, 0.01, M.ARMOR, 0.3);
    box(geo, B, [0.66, 1.86, 0.05], [0.04, 0.012, 0.02], 0.004, M.BRUSH, 0.4);
    box(geo, B, [1.28, 0.92, 0], [0.22, 0.28, 0.38], 0.05, M.PANEL, 0.4);
    for (let k = 0; k < 3; k++) cyl(geo, B, [1.52, 0.92, 0], 0, 0.2 - k * 0.04, 0.012, 16, 0.004, M.RUBBER, 0.3);
    tube(geo, [apply(B, [1.4, 0.56, -0.3]), apply(B, [2.15, 0.34, 0]), apply(B, [1.4, 0.56, 0.3])], 0.035, 8, M.STEEL, 0.4);
    cyl(geo, B, [1.95, 0.2, 0], 2, 0.13, 0.05, 14, 0.018, M.RUBBER, 0.2);
    const P = frame([5.3, 0, -16.4], -0.52);
    box(geo, P, [0, 0.72, 0], [0.78, 0.4, 0.46], 0.07, M.PANEL, 0.62);
    box(geo, P, [0, 1.14, 0], [0.7, 0.03, 0.4], 0.012, M.ARMOR, 0.4);
    box(geo, P, [0, 0.3, 0], [0.82, 0.05, 0.44], 0.02, M.ARMOR, 0.3);
    box(geo, P, [-0.3, 0.71, 0.462], [0.37, 0.25, 0.008], 0.004, M.RUBBER, 0.3);
    for (let k = 0; k < 4; k++) box(geo, P, [-0.3, 0.54 + k * 0.112, 0.476], [0.34, 0.03, 0.014], 0.01, M.PANEL, 0.62);
    box(geo, P, [0.42, 0.78, 0.47], [0.22, 0.2, 0.012], 0.006, M.STEEL, 0.5);
    for (let k = 0; k < 5; k++) em(geo, P, [0.3 + k * 0.06, 0.88, 0.486], [0.014, 0.014, 0.004], 0.003, E.LED, 0.13 * k + 0.1);
    cyl(geo, P, [-0.52, 1.26, -0.2], 1, 0.055, 0.1, 12, 0.012, M.STEEL, 0.3);
    cyl(geo, P, [-0.52, 1.355, -0.2], 1, 0.068, 0.014, 12, 0.005, M.ARMOR, 0.3);
    cyl(geo, P, [0.5, 1.21, 0.2], 1, 0.05, 0.05, 12, 0.008, M.ARMOR, 0.3);
    cyl(geo, P, [0.5, 1.31, 0.2], 1, 0.045, 0.05, 12, 0.03, M.EMIT, E.BEACON);
    box(geo, P, [0, 0.96, -0.47], [0.6, 0.06, 0.008], 0.003, M.HAZARD, 0.4);
    for (const x of [-0.55, 0.55]) for (const z of [-0.5, 0.5]) wheel(P, [x, 0.22, z], 0.22, 0.07);
    tube(geo, spline([apply(P, [0.8, 0.36, 0]), apply(P, [1.15, 0.5, 0]), apply(P, [1.5, 0.62, 0])], 5), 0.028, 8, M.STEEL, 0.4);
    tube(geo, spline([apply(P, [0.0, 0.62, 0.47]), apply(P, [0.05, 0.12, 0.8]), [5.6, 0.04, -17.9], [6.0, 0.045, -18.9], [4.9, 0.04, -20.0], [3.95, 0.5, -20.7]], 10), 0.035, 8, M.RUBBER, 0.3);
    for (const [x, z, yaw, h, i] of [[0.35, -15.6, 0.3, [0.46, 0.36, 0.46], 0.25], [1.45, -16.2, -0.22, [0.38, 0.27, 0.42], 0.7], [8.1, -22.5, 0.6, [0.55, 0.45, 0.55], 0.5]]) {
      pallet(geo, [x, 0, z], yaw);
      woodCrate(geo, [x, 0.137, z], h, yaw + 0.06, i);
    }
    woodCrate(geo, [0.38, 0.86, -15.58], [0.3, 0.2, 0.3], 0.75, 0.9);
    barrel(geo, [2.2, 0, -15.7], 0.35, 1.2);
  }

  function buildDressing(geo) {
    container(geo, [-9.5, 0, 0.55], 1.52, 0.3);
    container(geo, [-9.45, 1.26, 0.5], 1.58, 0.05, 1.0);
    container(geo, [-8.9, 0, -9.38], 0.02, 0.8, 1.1, 0.62, 0.45);
    container(geo, [9.0, 0, -7.9], -0.2, 0.8);
    container(geo, [9.1, 1.26, -7.95], -0.14, 0.05, 1.0);
    container(geo, [10.4, 0, -4.9], 1.4, 0.3);
    for (const [x, z, i, turn] of [[-7.2, -1.2, 0.1, 0.75], [-6.62, -0.8, 0.3, 0.15], [-7.3, -0.45, 0.8, 2.6], [6.0, -6.9, 0.55, 1.1], [6.55, -6.45, 0.8, -0.4]]) barrel(geo, [x, 0, z], i, turn);
    woodCrate(geo, [-7.6, 0, 1.3], [0.48, 0.42, 0.48], 0.25, 0.1);
    woodCrate(geo, [-7.5, 0.84, 1.25], [0.34, 0.26, 0.34], -0.3, 0.5);
    woodCrate(geo, [-8.6, 0, 2.6], [0.42, 0.34, 0.42], 1.1, 0.8);
    pallet(geo, [3.8, 0, 2.2], 0.42);
    woodCrate(geo, [3.62, 0.137, 2.24], [0.36, 0.3, 0.38], 0.42, 0.33);
    woodCrate(geo, [4.26, 0.137, 2.02], [0.24, 0.21, 0.3], 0.2, 0.71);
    barrel(geo, [4.5, 0, 1.0], 0.05, 1.3);
    cart(geo, [-2.85, 0, 3.55], 0.72);
    const coil = [];
    for (let k = 0; k <= 72; k++) {
      const a = (k / 24) * TAU, r = 0.33 + 0.035 * Math.sin(a * 0.37 + 1.1) + 0.02 * Math.sin(a * 1.7);
      coil.push([-3.5 + Math.cos(a) * r + 0.05 * Math.sin(k * 0.11), 0.022 + 0.018 * (k / 72) + 0.004 * Math.sin(a * 3), 0.62 + Math.sin(a) * r * 0.92]);
    }
    tube(geo, coil, 0.022, 7, M.HAZARD, 3.0);
    tube(geo, spline([coil[coil.length - 1], [-3.62, 0.026, 0.14], [-4.5, 0.022, -0.62], [-5.35, 0.022, -0.4], [-6.0, 0.022, 0.1], [-6.9, 0.022, 0.45], [-8.1, 0.022, 0.4], [-9.3, 0.022, 0.1]], 9), 0.022, 7, M.HAZARD, 3.0);
    cyl(geo, ID, [-3.17, 0.03, 0.62], 2, 0.03, 0.06, 10, 0.008, M.BRUSH, 0.3);
    const gully = frame([2.95, 0, 0.25], 0.42);
    box(geo, gully, [0, 0.004, 0], [0.34, 0.006, 0.17], 0.003, M.ARMOR, 0.5);
    for (let k = -4; k <= 4; k++) box(geo, gully, [k * 0.068, 0.011, 0], [0.016, 0.004, 0.13], 0.002, M.STEEL, 0.3);
    for (const sz of [-1, 1]) box(geo, gully, [0, 0.01, sz * 0.158], [0.34, 0.006, 0.014], 0.003, M.STEEL, 0.3);
    pallet(geo, [8.0, 0, -3.0], -0.3);
    woodCrate(geo, [8.0, 0.137, -3.0], [0.55, 0.45, 0.55], -0.3, 0.2);
  }

  function buildCraft(geo, pos, yaw) {
    const F = frame(pos, yaw);
    const sub_ = (c, y2 = 0, tz = 0) => frame(apply(F, c), yaw + y2, 0, tz);
    box(geo, F, [0, 1.62, 0], [2.2, 0.72, 1.02], 0.42, M.CONT, 0.05);
    box(geo, F, [2.3, 1.46, 0], [0.62, 0.48, 0.8], 0.34, M.PANEL, 0.3);
    box(geo, F, [2.86, 1.34, 0], [0.22, 0.24, 0.46], 0.16, M.ARMOR, 0.4);
    box(geo, F, [-0.3, 2.4, 0], [1.4, 0.18, 0.62], 0.14, M.PANEL, 0.6);
    box(geo, F, [0.1, 0.92, 0], [1.9, 0.1, 0.82], 0.07, M.ARMOR, 0.2);
    for (const sz of [-1, 1]) {
      box(geo, F, [0.2, 1.62, sz * 1.03], [1.5, 0.1, 0.02], 0.01, M.HAZARD, 0.4);
      box(geo, F, [-1.2, 1.95, sz * 1.04], [0.45, 0.2, 0.025], 0.015, M.ARMOR, 0.6);
      box(geo, F, [-0.2, 2.18, sz * 1.45], [0.62, 0.09, 0.5], 0.06, M.PANEL, 0.4);
      const P = frame(apply(F, [-0.2, 2.25, sz * 2.45]), yaw, 0, 0.62);
      duct(geo, P, [0, 0, 0], 0.84, 0.68, 0.24, 36, M.CONT, 0.05);
      duct(geo, P, [0, 0.245, 0], 0.85, 0.74, 0.02, 36, M.ARMOR, 0.3);
      duct(geo, P, [0, -0.245, 0], 0.85, 0.74, 0.02, 36, M.ARMOR, 0.3);
      cyl(geo, P, [0, 0.05, 0], 1, 0.16, 0.14, 14, 0.04, M.BRUSH, 0.2);
      for (let k = 0; k < 5; k++) {
        const a = k * (TAU / 5) + sz * 0.4;
        const B = { o: apply(P, [0, 0.05, 0]), x: applyN(P, [Math.cos(a), 0, -Math.sin(a)]), y: applyN(P, [0, 1, 0]), z: applyN(P, [Math.sin(a), 0, Math.cos(a)]) };
        box(geo, B, [0.42, 0, 0], [0.3, 0.02, 0.1], 0.006, M.ARMOR, 0.5);
      }
      for (let k = 0; k < 3; k++) {
        const a = k * (TAU / 3);
        const B = { o: apply(P, [0, -0.12, 0]), x: applyN(P, [Math.cos(a), 0, -Math.sin(a)]), y: applyN(P, [0, 1, 0]), z: applyN(P, [Math.sin(a), 0, Math.cos(a)]) };
        box(geo, B, [0.4, 0, 0], [0.38, 0.025, 0.035], 0.008, M.STEEL, 0.5);
      }
      em(geo, F, [-0.2, 2.24, sz * 3.3], [0.06, 0.05, 0.03], 0.015, sz > 0 ? E.NAVG : E.NAVR);
      const T1 = sub_([-2.95, 2.45, sz * 0.66], 0, 0);
      const T2 = frame(T1.o, yaw, sz * 0.42, 0);
      box(geo, T2, [0, 0.3, 0], [0.34, 0.55, 0.045], 0.03, M.CONT, 0.05);
      box(geo, T2, [-0.05, 0.82, 0], [0.36, 0.05, 0.055], 0.02, M.ARMOR, 0.4);
      tube(geo, spline([apply(F, [-1.7, 0.12, sz * 0.98]), apply(F, [1.4, 0.12, sz * 0.98]), apply(F, [1.9, 0.3, sz * 0.96])], 8), 0.075, 10, M.STEEL, 0.3);
      for (const x of [-1.1, 0.9]) tube(geo, [apply(F, [x, 1.0, sz * 0.72]), apply(F, [x - 0.12, 0.14, sz * 0.98])], 0.06, 8, M.BRUSH, 0.3);
    }
    for (const sz of [-1, 1]) {
      box(geo, F, [0.95, 1.86, sz * 1.035], [0.34, 0.17, 0.012], 0.01, M.GLASS, 0.2);
      box(geo, F, [0.95, 1.86, sz * 1.03], [0.38, 0.21, 0.01], 0.008, M.ARMOR, 0.6);
      cyl(geo, F, [-2.2, 2.2, sz * 0.5], 0, 0.17, 0.14, 18, 0.03, M.ARMOR, 0.3);
      cyl(geo, F, [-2.36, 2.2, sz * 0.5], 0, 0.11, 0.02, 18, 0.006, M.RUBBER, 0.2);
      for (let k = 0; k < 4; k++) box(geo, F, [-0.9 + k * 0.42, 1.2, sz * 1.04], [0.14, 0.12, 0.012], 0.008, M.ARMOR, 0.2 + k * 0.1);
    }
    cyl(geo, F, [1.35, 2.75, 0], 1, 0.02, 0.3, 8, 0.004, M.STEEL, 0.2);
    box(geo, F, [-2.55, 1.95, 0], [0.75, 0.2, 0.26], 0.12, M.PANEL, 0.3);
    box(geo, F, [-2.95, 2.36, 0], [0.3, 0.06, 0.75], 0.03, M.ARMOR, 0.3);
    em(geo, F, [-3.33, 2.0, 0], [0.04, 0.05, 0.05], 0.02, E.STROBE);
    box(geo, F, [-2.205, 1.38, 0], [0.012, 0.36, 0.58], 0.004, M.RUBBER, 0.1);
    em(geo, F, [-2.222, 1.71, 0], [0.006, 0.016, 0.44], 0.003, E.HOLD);
    for (const sz of [-1, 1]) em(geo, F, [-2.222, 1.42, sz * 0.53], [0.006, 0.2, 0.012], 0.003, E.HOLD);
    for (const sz of [-1, 1]) box(geo, F, [-2.23, 1.4, sz * 0.62], [0.03, 0.42, 0.05], 0.012, M.ARMOR, 0.5);
    for (const [y, z, h, w] of [[1.15, -0.24, 0.115, 0.235], [1.405, -0.24, 0.115, 0.235], [1.12, 0.28, 0.085, 0.215]]) {
      box(geo, F, [-2.25, y, z], [0.02, h, w], 0.012, M.ARMOR, 0.3);
      box(geo, F, [-2.272, y, z], [0.004, 0.014, w - 0.012], 0.003, M.STEEL, 0.5);
    }
    for (const y of [1.6]) box(geo, F, [-2.235, y, 0], [0.012, 0.018, 0.56], 0.004, M.STEEL, 0.5);
    box(geo, F, [-2.23, 1.8, 0], [0.03, 0.05, 0.66], 0.012, M.ARMOR, 0.5);
    const R = frame(apply(F, [-2.24, 0.98, 0]), yaw, 0, 0.62);
    box(geo, R, [-0.55, 0, 0], [0.55, 0.035, 0.58], 0.015, M.DECK, 0.4);
    cyl(geo, F, [2.55, 0.86, 0], 1, 0.2, 0.12, 16, 0.07, M.ARMOR, 0.2);
    cyl(geo, F, [2.72, 0.84, 0], 0, 0.07, 0.04, 12, 0.02, M.GLASS, 0.2);
    em(geo, F, [3.09, 1.36, 0.28], [0.012, 0.045, 0.07], 0.004, E.DOORLAMP);
    em(geo, F, [3.09, 1.36, -0.28], [0.012, 0.045, 0.07], 0.004, E.DOORLAMP);
  }

  function buildWallFittings(geo) {
    const x = -10.9;
    box(geo, ID, [x + 0.08, 1.45, -1.55], [0.09, 0.55, 0.36], 0.03, M.DRUM, 0.3);
    box(geo, ID, [x + 0.18, 1.55, -1.55], [0.012, 0.3, 0.26], 0.008, M.GLASS, 0.2);
    box(geo, ID, [x + 0.19, 1.05, -1.55], [0.008, 0.035, 0.3], 0.004, M.PANEL, 0.5);
    cyl(geo, ID, [x + 0.14, 1.38, -0.55], 0, 0.36, 0.015, 28, 0.006, M.DRUM, 0.3);
    cyl(geo, ID, [x + 0.3, 1.38, -0.55], 0, 0.36, 0.015, 28, 0.006, M.DRUM, 0.3);
    cyl(geo, ID, [x + 0.22, 1.38, -0.55], 0, 0.27, 0.07, 28, 0.03, M.RUBBER, 0.6);
    cyl(geo, ID, [x + 0.34, 1.38, -0.55], 0, 0.07, 0.03, 12, 0.01, M.BRUSH, 0.4);
    for (let k = 0; k < 5; k++) box(geo, frame([x + 0.31, 1.38, -0.55], 0, k * (TAU / 5) + 0.3), [0, 0.19, 0], [0.008, 0.15, 0.024], 0.006, M.BRUSH, 0.3);
    tube(geo, spline([[x + 0.22, 1.12, -0.42], [x + 0.22, 0.6, -0.2], [x + 0.25, 0.14, -0.5], [x + 0.6, 0.05, -0.9]], 8), 0.035, 8, M.RUBBER, 0.3);
    for (const [y, z, h, i] of [[3.5, -2.4, 0.28, 0.2]]) {
      box(geo, ID, [x + 0.09, y, z], [0.1, h, h * 0.8], 0.025, M.PANEL, i);
      box(geo, ID, [x + 0.2, y + h * 0.3, z], [0.012, h * 0.28, h * 0.5], 0.006, M.ARMOR, i);
      em(geo, ID, [x + 0.215, y - h * 0.55, z + h * 0.35], [0.005, 0.02, 0.02], 0.004, E.LED, i);
      for (const dz of [-h * 0.4, h * 0.35]) tube(geo, [[x + 0.07, y + h, z + dz], [x + 0.07, 4.56, z + dz]], 0.022, 6, M.STEEL, 0.4);
      tube(geo, [[x + 0.07, y - h, z], [x + 0.07, 0.3, z]], 0.026, 6, M.STEEL, 0.5);
    }
    box(geo, ID, [x + 0.05, 2.98, -2.35], [0.05, 0.14, 0.24], 0.03, M.ARMOR, 0.4);
    em(geo, ID, [x + 0.11, 2.98, -2.35], [0.015, 0.075, 0.15], 0.015, E.LAMP, 0.6);
    for (const [dy, dz, hy, hz] of [[0.1, 0, 0.026, 0.19], [-0.1, 0, 0.026, 0.19], [0, 0.17, 0.08, 0.026], [0, -0.17, 0.08, 0.026]]) box(geo, ID, [x + 0.125, 2.98 + dy, -2.35 + dz], [0.022, hy, hz], 0.008, M.ARMOR, 0.6);
    box(geo, ID, [x + 0.05, 4.2, -0.2], [0.05, 0.09, 0.72], 0.025, M.PANEL, 0.3);
    em(geo, ID, [x + 0.11, 4.19, -0.2], [0.014, 0.036, 0.65], 0.012, E.HEADLED, 0.7);
    const SY = 5.19;
    const tri = (dx, s, m, i) => poly(geo, [[x + dx, SY + s * 0.62, -6.9], [x + dx, SY - s * 0.36, -6.9 - s * 0.6], [x + dx, SY - s * 0.36, -6.9 + s * 0.6]], [1, 0, 0], m, i, 2, 1);
    tri(0.03, 1.23, M.ARMOR, 0.2);
    tri(0.034, 1.06, M.HAZARD, 2.75);
    const bolt = [[-0.09, 0.33], [0.095, 0.33], [0.035, 0.11], [0.235, 0.11], [-0.082, -0.262], [-0.122, -0.252], [-0.06, -0.025], [-0.235, -0.025]];
    const B = (q) => [x + 0.038, SY + q[1], -6.9 - q[0]];
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 6], [0, 6, 7], [2, 3, 4], [2, 4, 5], [2, 5, 6]]) poly(geo, [B(bolt[i]), B(bolt[j]), B(bolt[k])], [1, 0, 0], M.RUBBER, 0.2, 2, 1);
  }

  function buildRack(geo, xc, z0, z1, seed) {
    const R = FX.rng(seed), bays = Math.round((z1 - z0) / 2.3), w = (z1 - z0) / bays;
    for (let k = 0; k <= bays; k++) {
      const z = z0 + k * w;
      for (const dx of [-0.48, 0.48]) {
        box(geo, ID, [xc + dx, 2.15, z], [0.042, 2.15, 0.042], 0.012, M.DRUM, 1.3);
        box(geo, ID, [xc + dx, 0.012, z], [0.09, 0.012, 0.09], 0.004, M.ARMOR, 0.3);
      }
      for (const y of [0.5, 2.2, 3.9]) box(geo, ID, [xc, y, z], [0.46, 0.022, 0.022], 0.006, M.STEEL, 0.4);
    }
    for (let k = 0; k < bays; k++) {
      const za = z0 + k * w, zb = za + w, mid = (za + zb) / 2;
      tube(geo, [[xc - Math.sign(xc) * -0.5, 0.2, za], [xc + Math.sign(xc) * 0.5, 4.0, zb]], 0.014, 5, M.STEEL, 0.3);
      for (const [y, top] of [[0.13, false], [1.5, false], [2.9, false]]) {
        for (const dx of [-0.48, 0.48]) box(geo, ID, [xc + dx, y, mid], [0.032, 0.055, w / 2 - 0.04], 0.012, M.DRUM, 1.3);
        for (let i = -2; i <= 2; i++) box(geo, ID, [xc + i * 0.19, y + 0.064, mid], [0.085, 0.012, w / 2 - 0.05], 0.004, M.WOOD, 0.1 + 0.13 * (i + 2));
        const base = y + 0.078;
        let z = za + 0.12;
        while (z < zb - 0.35) {
          const pick = R(), room = zb - 0.1 - z, yaw = (R() - 0.5) * 0.22, x = xc + (R() - 0.5) * 0.12;
          if (pick < 0.34) {
            const hz = Math.min(0.24 + 0.22 * R(), room / 2), hx = 0.26 + 0.17 * R(), hy = 0.2 + 0.25 * R();
            woodCrate(geo, [x, base, z + hz], [hx, hy, hz], yaw, R());
            z += hz * 2 + 0.08;
          } else if (pick < 0.62) {
            const hz = Math.min(0.2 + 0.16 * R(), room / 2), hy = 0.11 + 0.1 * R(), yb = base + hy;
            hardCase(geo, frame([x, yb, z + hz], Math.PI / 2 * -Math.sign(xc) + yaw), [hz, hy, 0.25 + 0.1 * R()], [0.55, 0.8, 0.1, 0.3][Math.floor(R() * 4)]);
            if (R() < 0.45) hardCase(geo, frame([x, base + hy * 2 + 0.085, z + hz], Math.PI / 2 * -Math.sign(xc) + yaw * 2), [hz * 0.75, 0.085, 0.2], [0.55, 0.8, 0.1][Math.floor(R() * 3)]);
            z += hz * 2 + 0.09;
          } else if (pick < 0.8 && room > 0.62) {
            barrel(geo, [x, base, z + 0.31], [0.05, 0.3, 0.55, 0.8][Math.floor(R() * 4)], R() * 6);
            z += 0.66;
          } else z += 0.2 + 0.45 * R();
        }
      }
    }
  }

  function pendant(geo, p, roof) {
    cyl(geo, ID, [p[0], p[1] + 0.16, p[2]], 1, 0.34, 0.1, 18, 0.05, M.ARMOR, 0.4, 2);
    cyl(geo, ID, [p[0], p[1] + 0.33, p[2]], 1, 0.19, 0.09, 14, 0.06, M.ARMOR, 0.3);
    em(geo, ID, [p[0], p[1] + 0.052, p[2]], [0.2, 0.008, 0.2], 0.006, E.RUNWAY, 0.62);
    box(geo, ID, [p[0], (p[1] + 0.42 + roof) / 2, p[2]], [0.022, (roof - p[1] - 0.42) / 2, 0.022], 0.006, M.ARMOR, 0.5);
  }

  function idlePad(geo, pos, yaw, roof) {
    const F = frame(pos, yaw);
    box(geo, F, [0, 0.17, 0], [1.65, 0.17, 1.15], 0.1, M.ARMOR, 0.5);
    box(geo, F, [0, 0.08, 0], [1.72, 0.055, 1.22], 0.012, M.HAZARD, 0.4);
    box(geo, F, [0, 0.345, 0], [1.12, 0.012, 0.74], 0.006, M.DECK, 0.3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cyl(geo, F, [sx * 1.4, 0.55, sz * 0.9], 1, 0.11, 0.22, 14, 0.03, M.BRUSH, 0.4);
      for (let k = 0; k < 3; k++) cyl(geo, F, [sx * 1.4, 0.44 + k * 0.12, sz * 0.9], 1, 0.15, 0.028, 16, 0.012, M.COPPER, 0.4);
      tube(geo, [apply(F, [sx * 1.3, 3.62, sz * 0.85]), apply(F, [sx * 0.9, roof - 1.6, sz * 0.6])], 0.025, 5, M.STEEL, 0.3);
    }
    box(geo, F, [0, 3.62, 0], [1.55, 0.2, 1.08], 0.09, M.STEEL, 0.3);
    box(geo, F, [0, 3.86, 0], [1.1, 0.08, 0.72], 0.05, M.PANEL, 0.6);
    for (let k = -5; k <= 5; k++) box(geo, F, [k * 0.25, 3.38, 0], [0.05, 0.05, 0.92], 0.012, M.ARMOR, 0.3);
    em(geo, F, [1.5, 3.62, 1.09], [0.035, 0.035, 0.008], 0.006, E.DOORLAMP);
    cyl(geo, F, [2.2, 0.55, 1.0], 1, 0.045, 0.55, 8, 0.01, M.STEEL, 0.4);
    box(geo, F, [2.2, 1.18, 1.0], [0.16, 0.13, 0.09], 0.03, M.PANEL, 0.7);
    em(geo, F, [2.14, 1.19, 1.095], [0.045, 0.03, 0.004], 0.003, E.STRIP);
  }

  function paintedDigits(geo, x, y, z, str, s) {
    const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
    const P = { a: [0, 1, 0.52, 0.12], g: [0, 0, 0.52, 0.12], d: [0, -1, 0.52, 0.12], b: [0.46, 0.5, 0.12, 0.46], c: [0.46, -0.5, 0.12, 0.46], e: [-0.46, -0.5, 0.12, 0.46], f: [-0.46, 0.5, 0.12, 0.46] };
    [...str].forEach((ch, i) => {
      const off = (i - (str.length - 1) / 2) * 1.5 * s;
      for (const k of SEG[ch]) { const [u, v, hu, hv] = P[k]; box(geo, ID, [x, y + v * s, z - (off + u * s)], [0.012, hv * s, hu * s], 0.004, M.PANEL, 0.2); }
    });
  }

  function farRack(geo, xc, z0, z1, seed) {
    const R = FX.rng(seed), bays = Math.round((z1 - z0) / 2.3), w = (z1 - z0) / bays;
    for (let k = 0; k <= bays; k++) for (const dx of [-0.48, 0.48]) box(geo, ID, [xc + dx, 2.15, z0 + k * w], [0.045, 2.15, 0.045], 0, M.DRUM, 1.3);
    for (let k = 0; k < bays; k++) for (const y of [0.13, 1.5, 2.9]) {
      const za = z0 + k * w, mid = za + w / 2;
      for (const dx of [-0.48, 0.48]) box(geo, ID, [xc + dx, y, mid], [0.032, 0.055, w / 2], 0, M.DRUM, 1.3);
      box(geo, ID, [xc, y + 0.07, mid], [0.46, 0.015, w / 2 - 0.05], 0, M.WOOD, 0.4);
      for (let z = za + 0.1; z < za + w - 0.45;) {
        const hz = 0.2 + 0.25 * R(), hy = 0.16 + 0.32 * R(), pick = R();
        if (pick < 0.78) box(geo, ID, [xc + (R() - 0.5) * 0.1, y + 0.085 + hy, z + hz], [0.34, hy, hz], 0.04, pick < 0.4 ? M.WOOD : pick < 0.6 ? M.CONT : M.PANEL, R());
        z += hz * 2 + 0.08 + R() * 0.2;
      }
    }
  }

  function buildBay(geo) {
    const X0 = -35, X1 = -11, Z0 = -40, Z1 = 2, roof = 8.0;
    const wall = (pts, n, ua, va, i) => poly(geo, pts, n, M.WALL, i, ua, va);
    wall([[X0, 0, Z0], [X0, 0, Z1], [X0, roof, Z1], [X0, roof, Z0]], [1, 0, 0], 2, 1, 0.4);
    wall([[X0, 0, Z0], [X1, 0, Z0], [X1, roof, Z0], [X0, roof, Z0]], [0, 0, 1], 0, 1, 0.55);
    wall([[X0, 0, Z1], [X1, 0, Z1], [X1, roof, Z1], [X0, roof, Z1]], [0, 0, -1], 0, 1, 0.7);
    wall([[X1, 0, Z0], [X1, 0, DOOR.z], [X1, roof + 0.6, DOOR.z], [X1, roof + 0.6, Z0]], [-1, 0, 0], 2, 1, 0.3);
    poly(geo, [[X0, roof, Z0], [X1, roof, Z0], [X1, roof, Z1], [X0, roof, Z1]], [0, -1, 0], M.ROOF, 0, 0, 2);
    box(geo, ID, [-11.0, 4.34, -6], [0.24, 0.16, 3.25], 0.03, M.STEEL, 0.45);
    for (const z of [-9.14, -2.86]) {
      ibeam(geo, frame([-11.0, 0, z], Math.PI / 2), [0, 2.1, 0], 4.2, 1, 0.3);
      box(geo, ID, [-10.82, 0.62, z], [0.012, 0.62, 0.14], 0.004, M.HAZARD, 0.2);
      cyl(geo, ID, [-10.55, 0.42, z + (z < -6 ? 0.3 : -0.3)], 1, 0.09, 0.42, 12, 0.02, M.HAZARD, 0.4);
    }
    for (const x of [-17, -23, -29]) {
      for (const z of x === -17 ? [] : x === -23 ? [-18] : [-18, -30]) {
        ibeam(geo, frame([x, 0, z], Math.PI / 2), [0, 3.1, 0], 6.2, 1, 0.5);
        box(geo, ID, [x, 0.55, z], [0.17, 0.55, 0.17], 0.03, M.HAZARD, 0.4);
      }
      box(geo, ID, [x, 6.2, (Z0 + Z1) / 2], [0.08, 0.08, (Z1 - Z0) / 2], 0.02, M.STEEL, 0.2);
      box(geo, ID, [x, 7.15, (Z0 + Z1) / 2], [0.08, 0.08, (Z1 - Z0) / 2], 0.02, M.STEEL, 0.4);
      for (let z = Z0 + 0.6, k = 0; z < Z1 - 1.4; z += 1.4, k++) {
        box(geo, ID, [x, 6.68, z], [0.035, 0.48, 0.035], 0.008, M.STEEL, 0.6);
        tube(geo, [[x, k % 2 ? 7.15 : 6.2, z], [x, k % 2 ? 6.2 : 7.15, z + 1.4]], 0.035, 5, M.STEEL, 0.8);
      }
    }
    for (const x of [X0 + 0.14]) for (let z = -36; z <= 0; z += 6) ibeam(geo, frame([x, 0, z], Math.PI / 2), [0, 4.0, 0], 8.0, 1, 0.5);
    for (const L of BAY_LAMPS) pendant(geo, L, roof);
    idlePad(geo, [-19.6, 0, -10.4], 0.62, roof);
    idlePad(geo, [-26.0, 0, -17.6], 0.62, roof);
    idlePad(geo, [-31.6, 0, -25.4], 0.55, roof);
    const fa = [-15.2, -4.6], fb = [-27.5, -25.0], len = Math.hypot(fb[0] - fa[0], fb[1] - fa[1]), dir = [(fb[0] - fa[0]) / len, (fb[1] - fa[1]) / len];
    const at = (u, y) => [fa[0] + dir[0] * u, y, fa[1] + dir[1] * u];
    for (let u = 0; u <= len; u += 0.36) box(geo, ID, at(u, 1.04), [0.016, 0.96, 0.016], 0.004, M.STEEL, 0.3);
    for (let u = 0; u <= len + 0.1; u += 2.9) box(geo, ID, at(u, 1.08), [0.055, 1.08, 0.055], 0.012, M.HAZARD, 3.0);
    for (const y of [0.16, 1.98]) tube(geo, [at(0, y), at(len, y)], 0.035, 6, M.STEEL, 0.5);
    for (const z of [-3.5, -37.0]) box(geo, ID, [(X0 + X1) / 2, 5.72, z], [(X1 - X0) / 2, 0.14, 0.12], 0.03, M.STEEL, 0.4);
    for (const dx of [-0.42, 0.42]) box(geo, ID, [-21.6 + dx, 5.42, -20.25], [0.1, 0.24, 16.7], 0.03, M.HAZARD, 3.0);
    for (const z of [-3.5, -37.0]) box(geo, ID, [-21.6, 5.44, z], [0.72, 0.2, 0.34], 0.05, M.ARMOR, 0.4);
    box(geo, ID, [-21.6, 5.82, -13.6], [0.6, 0.18, 0.55], 0.07, M.PANEL, 0.5);
    for (const dz of [-0.14, 0.14]) box(geo, ID, [-21.6, 4.32, -13.6 + dz], [0.014, 1.2, 0.014], 0.004, M.BRUSH, 0.4);
    box(geo, ID, [-21.6, 2.95, -13.6], [0.16, 0.22, 0.26], 0.08, M.HAZARD, 3.0);
    tube(geo, spline([[-21.6, 2.73, -13.6], [-21.6, 2.45, -13.6], [-21.6, 2.3, -13.47], [-21.6, 2.4, -13.36], [-21.6, 2.52, -13.4]], 6), 0.035, 8, M.BRUSH, 0.2);
    farRack(geo, -34.1, -36.5, -20.0, 733);
    paintedDigits(geo, X0 + 0.02, 6.05, -28.6, '02', 0.85);
    box(geo, ID, [X0 + 0.015, 4.55, -28.6], [0.008, 0.09, 2.2], 0.002, M.HAZARD, 3.0);
    for (const [x, z, i] of [[-13.2, -9.4, 0.05], [-13.8, -9.0, 0.3], [-12.9, -10.4, 0.55]]) barrel(geo, [x, 0, z], i, x * 2);
  }

  function cableRuns() {
    const C = frame([-5.85, 0, -3.3], 0.62);
    const s = (dx) => apply(C, [dx, 0.06, 0.52]), g = (dx) => apply(C, [dx, 0.155, 0.39]);
    const slack = ([ctrl, r, id], n) => {
      const out = [ctrl[0]];
      for (let i = 1; i < ctrl.length; i++) {
        const a = ctrl[i - 1], b = ctrl[i];
        if (a[1] < 0.06 && b[1] < 0.06) {
          const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, k = (hash3(n, i, 7, 331) - 0.5) * 0.24 * Math.min(l, 1.2);
          out.push([(a[0] + b[0]) / 2 - (dz / l) * k, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + (dx / l) * k]);
        }
        out.push(b);
      }
      return [out, r, id];
    };
    return [
      [[g(-0.4), s(-0.4), [-4.9, 0.045, -2.2], [-3.7, 0.045, -1.95], [-3.0, 0.045, -1.35], [-2.55, 0.1, -1.02], [-2.3, 0.19, -0.95]], 0.043, 1.1],
      [[g(-0.15), s(-0.15), [-4.6, 0.045, -2.75], [-3.6, 0.045, -2.55], [-2.9, 0.045, -1.7], [-2.55, 0.1, -0.66], [-2.3, 0.19, -0.6]], 0.043, 1.35],
      [[g(0.12), s(0.12), [-4.7, 0.045, -1.7], [-4.2, 0.045, -0.8], [-3.2, 0.045, -0.55], [-2.55, 0.1, -0.28], [-2.3, 0.19, -0.25]], 0.035, 1.6],
      [[g(0.4), s(0.4), [-4.3, 0.035, -2.9], [-2.4, 0.035, -3.3], [-1.2, 0.035, -2.4], [-0.9, 0.12, -1.85], [-0.9, 0.2, -1.7]], 0.026, 1.85],
      [[[5.6, 0.05, -3.4], [4.6, 0.045, -2.5], [3.3, 0.045, -1.9], [2.85, 0.045, -1.0], [2.55, 0.1, -0.85], [2.3, 0.19, -0.82]], 0.043, 1.2],
      [[[5.7, 0.05, -3.15], [4.9, 0.045, -1.9], [3.9, 0.045, -1.0], [3.0, 0.045, -0.4], [2.55, 0.1, -0.42], [2.3, 0.19, -0.45]], 0.035, 1.5],
      [[[-5.8, 0.03, 4.6], [-4.4, 0.03, 4.0], [-3.9, 0.03, 4.9], [-2.6, 0.03, 5.2], [-1.6, 0.03, 6.4]], 0.026, 0.5],
    ].map(slack);
  }
  function cableShadeGLSL() {
    let body = '';
    for (const [ctrl, r] of cableRuns()) {
      const pts = spline(ctrl, 3);
      const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[2]), f = (v) => v.toFixed(3);
      body += `  if (q.x > ${f(Math.min(...xs) - 0.3)} && q.x < ${f(Math.max(...xs) + 0.3)} && q.y > ${f(Math.min(...zs) - 0.3)} && q.y < ${f(Math.max(...zs) + 0.3)}){\n    float d = 9.0;\n`;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], gap = Math.max(0, (a[1] + b[1]) / 2 - r);
        if (gap > 0.09) continue;
        body += `    d = min(d, line2(q, vec2(${f(a[0])}, ${f(a[2])}), vec2(${f(b[0])}, ${f(b[2])})) + ${f(gap * 1.4)});\n`;
      }
      body += `    k *= mix(0.3, 1.0, smoothstep(${f(r * 0.45)}, ${f(r * 1.7)}, d)) * mix(0.72, 1.0, smoothstep(${f(r)}, ${f(r + 0.17)}, d));\n  }\n`;
    }
    return `float cableShade(vec2 q){\n  float k = 1.0;\n${body}  return k;\n}`;
  }

  function buildCables(geo) {
    for (const [ctrl, r, id] of cableRuns()) tube(geo, spline(ctrl, 10), r, 8, M.RUBBER, id);
    box(geo, ID, [5.75, 0.035, -3.3], [0.34, 0.035, 0.34], 0.015, M.ARMOR, 0.3);
    box(geo, ID, [5.75, 0.075, -3.3], [0.27, 0.008, 0.27], 0.004, M.HAZARD, 0.3);
    for (const [x, z] of [[-2.3, -0.95], [-2.3, -0.6], [-2.3, -0.25], [2.3, -0.82], [2.3, -0.45]]) {
      const F = ID;
      cyl(geo, F, [x + Math.sign(x) * 0.02, 0.19, z], 0, 0.07, 0.09, 12, 0.014, M.BRUSH, 0.4);
      cyl(geo, F, [x + Math.sign(x) * 0.1, 0.19, z], 0, 0.058, 0.025, 12, 0.008, M.ARMOR, 0.2);
    }
  }

  const PAD_OUT = [[1.7, 1.75], [2.3, 1.15], [2.3, -1.15], [1.7, -1.75], [-1.7, -1.75], [-2.3, -1.15], [-2.3, 1.15], [-1.7, 1.75]];
  const HOLE = { x: 1.16, z: 0.91 };

  function buildPad(geo) {
    const P = PAD_OUT;
    const grow = (p, k) => [p[0] + Math.sign(p[0]) * k, p[1] + Math.sign(p[1]) * k];
    for (let e = 0; e < 8; e++) {
      const a = P[e], b = P[(e + 1) % 8];
      const a0 = grow(a, 0.09), b0 = grow(b, 0.09), a1 = grow(a, 0.005), b1 = grow(b, 0.005), a2 = grow(a, -0.013), b2 = grow(b, -0.013);
      const out = norm([b[1] - a[1], 0, -(b[0] - a[0])]);
      const mid = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2];
      const n = dot(out, mid) < 0 ? mul(out, -1) : out;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const skirtM = e === 7 || e === 1 || e === 5 || e === 3 ? M.HAZARD : M.ARMOR;
      const q = (p0, p1, p2, p3, nn, m, y0, y1, info = 0.2 + e * 0.1) => {
        const V = (p, v) => ({ p, n: nn, l: [((p[0] - mid[0]) * (b[0] - a[0]) + (p[2] - mid[2]) * (b[1] - a[1])) / len, v, 0], h: [len / 2 + 0.05, (y1 - y0) / 2, 0.1], m, i: info });
        geo.quad(V(p0, -(y1 - y0) / 2), V(p1, -(y1 - y0) / 2), V(p2, (y1 - y0) / 2), V(p3, (y1 - y0) / 2));
      };
      q([a0[0], 0.02, a0[1]], [b0[0], 0.02, b0[1]], [b1[0], 0.322, b1[1]], [a1[0], 0.322, a1[1]], norm([n[0], 0.28, n[2]]), skirtM, 0.02, 0.322);
      q([a1[0], 0.322, a1[1]], [b1[0], 0.322, b1[1]], [b2[0], DECK_Y, b2[1]], [a2[0], DECK_Y, a2[1]], norm([n[0], 1.0, n[2]]), M.ARMOR, 0, 0.026, 5.2 + e * 0.1);
      q([a0[0], 0, a0[1]], [b0[0], 0, b0[1]], [b0[0], 0.02, b0[1]], [a0[0], 0.02, a0[1]], n, M.ARMOR, 0, 0.02);
    }
    const Q = P.map((p) => grow(p, -0.013)).map((p) => [p[0], DECK_Y, p[1]]);
    const A = [HOLE.x, DECK_Y, HOLE.z], B = [HOLE.x, DECK_Y, -HOLE.z], C = [-HOLE.x, DECK_Y, -HOLE.z], D = [-HOLE.x, DECK_Y, HOLE.z];
    const up = [0, 1, 0];
    for (const f of [[Q[0], Q[1], A], [Q[1], Q[2], B, A], [Q[2], Q[3], B], [Q[3], Q[4], C, B], [Q[4], Q[5], C], [Q[5], Q[6], D, C], [Q[6], Q[7], D], [Q[7], Q[0], A, D]]) poly(geo, f, up, M.DECK, 0.1, 0, 2);
    for (const [x, z, hx, hz] of [[0, HOLE.z + 0.035, HOLE.x + 0.07, 0.035], [0, -HOLE.z - 0.035, HOLE.x + 0.07, 0.035], [HOLE.x + 0.035, 0, 0.035, HOLE.z], [-HOLE.x - 0.035, 0, 0.035, HOLE.z]]) {
      box(geo, ID, [x, DECK_Y - 0.004, z], [hx, 0.014, hz], 0.009, M.BRUSH, 0.6);
    }
    const strip = (x, z, hx, hz, part) => {
      box(geo, ID, [x, DECK_Y + 0.004, z], [hx + 0.035, 0.008, hz + 0.035], 0.006, M.ARMOR, 0.3);
      em(geo, ID, [x, DECK_Y + 0.014, z], [hx, 0.004, hz], 0.003, E.STRIP, part);
    };
    strip(-1.42, 0, 0.038, 0.74, 0.1);
    strip(1.42, 0, 0.038, 0.74, 0.3);
    strip(-1.68, 0, 0.026, 0.6, 0.0);
    strip(1.68, 0, 0.026, 0.6, 0.4);
    strip(0, 1.24, 0.82, 0.036, 0.6);
    strip(0, -1.24, 0.82, 0.036, 0.8);
    for (let x = -1.5; x <= 1.51; x += 0.25) for (const z of [-1.58, -1.02, 1.02, 1.58]) cyl(geo, ID, [x, DECK_Y + 0.006, z], 1, 0.022, 0.008, 8, 0.004, M.BRUSH, 0.2);
    for (let z = -0.95; z <= 0.96; z += 0.19) for (const x of [-2.12, 2.12]) cyl(geo, ID, [x, DECK_Y + 0.006, z], 1, 0.02, 0.008, 8, 0.004, M.BRUSH, 0.4);
    for (const x of [-0.7, 0.45]) for (let k = 0; k < 5; k++) box(geo, ID, [x + 0.02 + k * 0.08, DECK_Y + 0.006, 1.49], [0.022, 0.006, 0.13], 0.004, M.ARMOR, 0.3);
    box(geo, ID, [-0.05, DECK_Y + 0.006, 1.48], [0.19, 0.006, 0.135], 0.004, M.BRUSH, 0.55);
    for (const x of [-0.22, 0.12]) for (const z of [1.365, 1.595]) cyl(geo, ID, [x, DECK_Y + 0.013, z], 1, 0.011, 0.004, 8, 0.003, M.ARMOR, 0.2);
    for (let r = 0; r < 5; r++) {
      const z = 1.4 + r * 0.036;
      let x = -0.2;
      for (let k = 0; x < (r === 0 ? 0.0 : 0.09); k++) {
        const w = 0.006 + 0.022 * hash3(r, k, 71);
        box(geo, ID, [x + w, DECK_Y + 0.0128, z], [w, 0.0006, r === 0 ? 0.009 : 0.005], 0, M.RUBBER, 0.5);
        x += w * 2 + 0.008 + (hash3(r, k, 72) < 0.2 ? 0.02 : 0);
      }
    }
    box(geo, ID, [0.07, DECK_Y + 0.0128, 1.4], [0.035, 0.0006, 0.016], 0, M.HAZARD, 3.0);
    box(geo, ID, [-1.9, DECK_Y + 0.005, 0.62], [0.17, 0.006, 0.22], 0.004, M.ARMOR, 0.5);
    box(geo, ID, [1.9, DECK_Y + 0.005, -0.62], [0.17, 0.006, 0.22], 0.004, M.ARMOR, 0.5);
    for (const [x, z] of COIL.slice(1)) coilMount(geo, frame([x, DECK_Y, z], Math.atan2(z, -x)));
    const sx = HOLE.x + 0.01, sz = HOLE.z + 0.01, y0 = -2.2, y1 = DECK_Y - 0.01;
    const wall = (pts, n, ua) => poly(geo, pts, n, M.SHAFT, 0.3, ua, 1);
    wall([[-sx, y0, -sz], [sx, y0, -sz], [sx, y1, -sz], [-sx, y1, -sz]], [0, 0, 1], 0);
    wall([[-sx, y0, sz], [sx, y0, sz], [sx, y1, sz], [-sx, y1, sz]], [0, 0, -1], 0);
    wall([[-sx, y0, -sz], [-sx, y0, sz], [-sx, y1, sz], [-sx, y1, -sz]], [1, 0, 0], 2);
    wall([[sx, y0, -sz], [sx, y0, sz], [sx, y1, sz], [sx, y1, -sz]], [-1, 0, 0], 2);
    rect(geo, -sx, sx, -sz, sz, y0, M.SHAFT, 0.1);
    for (const y of [-0.12, -0.75, -1.5]) {
      for (const s of [-1, 1]) {
        em(geo, ID, [s * (sx - 0.012), y, 0], [0.006, 0.025, sz - 0.18], 0.003, E.SHAFT);
        box(geo, ID, [0, y - 0.3, s * (sz - 0.03)], [sx - 0.02, 0.035, 0.03], 0.01, M.STEEL, 0.4);
      }
      for (const x of [-0.6, 0, 0.6]) em(geo, ID, [x, y - 0.05, -sz + 0.012], [0.18, 0.022, 0.006], 0.003, E.SHAFT);
    }
    for (const x of [-sx + 0.05, sx - 0.05]) for (const z of [-sz + 0.05, sz - 0.05]) box(geo, ID, [x, -1.0, z], [0.04, 1.2, 0.04], 0.012, M.BRUSH, 0.3);
  }

  function buildHead(out) {
    const geo = new Geo();
    box(geo, ID, [0, 4.66, 0], [1.42, 0.24, 1.12], 0.09, M.PANEL, 0.45);
    for (const s of [-1, 1]) {
      box(geo, ID, [0, 4.72, s * 1.135], [1.28, 0.055, 0.016], 0.008, M.BRUSH, 0.2 + 0.1 * s);
      for (let x = -1.0; x <= 1.01; x += 0.5) box(geo, ID, [x, 4.565, s * 1.13], [0.19, 0.028, 0.012], 0.006, M.ARMOR, 0.6);
      for (let x = -1.0; x <= 1.01; x += 0.5) em(geo, ID, [x, 4.565, s * 1.145], [0.15, 0.007, 0.003], 0.002, E.HEADLED, 0.5 + x * 0.3);
      for (let k = 0; k < 9; k++) em(geo, ID, [-1.12 + k * 0.28, 4.82, s * 1.13], [0.016, 0.012, 0.004], 0.003, E.LED, k * 0.11 + 0.2);
    }
    box(geo, ID, [0, 4.95, 0], [1.1, 0.07, 0.86], 0.035, M.PANEL, 0.35);
    box(geo, ID, [0, 4.39, 0], [1.2, 0.045, 0.92], 0.02, M.STEEL, 0.55);
    box(geo, ID, [0, 4.33, 0], [1.02, 0.02, 0.76], 0.008, M.ARMOR, 0.25);
    for (const s of [-1, 1]) {
      box(geo, ID, [s * 1.12, 4.31, 0], [0.09, 0.05, 0.9], 0.028, M.STEEL, 0.2);
      box(geo, ID, [0, 4.31, s * 0.84], [1.06, 0.05, 0.09], 0.028, M.STEEL, 0.3);
      for (let z = -0.6; z <= 0.61; z += 0.3) em(geo, ID, [s * 1.12, 4.258, z], [0.022, 0.006, 0.05], 0.004, E.HEADLED, 0.1 + z * 0.1);
      for (let x = -0.75; x <= 0.76; x += 0.3) em(geo, ID, [x, 4.258, s * 0.84], [0.05, 0.006, 0.022], 0.004, E.HEADLED, 0.5 + x * 0.1);
    }
    const RS = FX.rng(2718);
    for (let k = 0; k < LENS.length; k++) {
      const [x, z] = LENS[k];
      const g = Math.abs(x) < 0.2 && Math.abs(z) < 0.2 ? 1.2 : 1;
      cyl(geo, ID, [x, 4.275, z], 1, 0.092 * g, 0.045, 20, 0.014, M.BRUSH, 0.3);
      cyl(geo, ID, [x, 4.228, z], 1, 0.072 * g, 0.012, 20, 0.008, M.ARMOR, 0.3);
      cyl(geo, ID, [x, 4.214, z], 1, 0.046 * g, 0.012, 20, 0.008, M.EMIT, E.LENS + LENS_RANK[k] * 0.99);
      const a0 = RS() * TAU;
      for (let s = 0; s < 3; s++) {
        const a = a0 + (s / 3) * TAU;
        cyl(geo, ID, [x + Math.cos(a) * 0.082 * g, 4.227, z + Math.sin(a) * 0.082 * g], 1, 0.0095 * g, 0.005, 8, 0.003, M.ARMOR, 0.2);
      }
    }
    for (let x = -1.2; x <= 1.21; x += 0.1) for (const s of [-1, 1]) box(geo, ID, [x, 4.68, s * 1.17], [0.018, 0.2, 0.07], 0.007, M.STEEL, 0.3 + x * 0.1);
    for (const s of [-1, 1]) {
      box(geo, ID, [s * 1.55, 4.64, 0], [0.13, 0.17, 0.62], 0.05, M.PANEL, 0.6);
      for (let z = -0.4; z <= 0.41; z += 0.2) box(geo, ID, [s * 1.69, 4.64, z], [0.012, 0.12, 0.05], 0.006, M.ARMOR, 0.4);
      em(geo, ID, [s * 1.683, 4.52, 0.52], [0.006, 0.022, 0.022], 0.004, E.HEADLED, 0.8);
      box(geo, ID, [s * 1.0, 4.66, 1.13], [0.3, 0.09, 0.02], 0.008, M.HAZARD, 0.4);
    }
    for (const s of [-1, 1]) {
      for (const z of [-0.74, 0.74]) {
        box(geo, ID, [s * 1.74, 4.19, z], [0.62, 0.017, 0.03], 0.008, M.BRUSH, 0.3);
        box(geo, ID, [s * 1.17, 4.232, z], [0.045, 0.04, 0.05], 0.012, M.ARMOR, 0.4);
        box(geo, ID, [s * 2.37, 4.19, z], [0.035, 0.038, 0.045], 0.01, M.HAZARD, 0.4);
        tube(geo, [[s * 2.3, 4.2, z], [s * 1.66, 4.55, z * 0.8]], 0.022, 6, M.STEEL, 0.4);
      }
      box(geo, ID, [s * 2.35, 4.208, 0], [0.022, 0.02, 0.76], 0.007, M.STEEL, 0.5);
      cyl(geo, ID, [s * 1.5, 4.2, 0], 0, 0.035, 0.36, 12, 0.008, M.ARMOR, 0.5);
    }
    for (const x of [-0.62, 0.62]) {
      box(geo, ID, [x, 5.035, -0.4], [0.3, 0.024, 0.27], 0.012, M.ARMOR, 0.3);
      for (let k = -4; k <= 4; k++) box(geo, ID, [x, 5.064, -0.4 + k * 0.052], [0.255, 0.008, 0.012], 0.004, M.STEEL, 0.2 + k * 0.03);
    }
    box(geo, ID, [0.02, 5.032, 0.06], [0.24, 0.012, 0.19], 0.008, M.PANEL, 0.7);
    tube(geo, [[-0.1, 5.04, 0.18], [-0.07, 5.075, 0.18], [0.11, 5.075, 0.18], [0.14, 5.04, 0.18]], 0.012, 8, M.BRUSH, 0.3);
    for (const [x, z, w, h, d, i] of [[-0.66, 0.46, 0.2, 0.09, 0.15, 0.3], [0.56, 0.5, 0.15, 0.07, 0.12, 0.8], [0.9, 0.12, 0.09, 0.05, 0.19, 0.5], [0.0, -0.55, 0.11, 0.06, 0.2, 0.2]]) {
      box(geo, ID, [x, 5.02 + h, z], [w, h, d], 0.022, M.PANEL, i);
      box(geo, ID, [x, 5.024 + h * 2, z], [w * 0.8, 0.006, d * 0.8], 0.003, M.ARMOR, i);
    }
    tube(geo, spline([[-0.46, 5.08, 0.46], [-0.2, 5.06, 0.62], [0.2, 5.06, 0.66], [0.41, 5.07, 0.5]], 7), 0.028, 8, M.RUBBER, 0.3);
    tube(geo, spline([[-0.66, 5.08, 0.31], [-0.5, 5.05, 0.08], [-0.24, 5.05, -0.12], [-0.08, 5.06, -0.4]], 7), 0.022, 8, M.COPPER, 0.6);
    tube(geo, [[0.71, 5.06, 0.45], [0.9, 5.06, 0.31]], 0.022, 8, M.RUBBER, 0.6);
    for (const x of [-1.02, 1.02]) for (const z of [-0.78, -0.26, 0.26, 0.78]) cyl(geo, ID, [x, 5.028, z], 1, 0.03, 0.012, 8, 0.004, M.BRUSH, 0.4);
    box(geo, ID, [0, 5.024, 0.8], [0.9, 0.006, 0.045], 0.003, M.HAZARD, 0.4);
    for (let k = 0; k < geo.d.length; k += STRIDE) geo.d[k + 1] += HEAD_DY;
    const Y = (y) => y + HEAD_DY;
    for (const [x, z] of [[-1.36, 0.95], [1.38, 0.9], [-1.36, -0.95]]) {
      tube(geo, [[x * 0.85, Y(4.36), z * 0.88], [x, Y(4.4), z]], 0.022, 8, M.STEEL, 0.4);
      cyl(geo, ID, [x, (Y(4.4) + 3.84) / 2, z], 1, 0.013, (Y(4.4) - 3.84) / 2, 10, 0.003, M.BRUSH, 0.3);
      for (let k = 0; k < 3; k++) cyl(geo, ID, [x, Y(4.375) - k * 0.026, z], 1, 0.034 - k * 0.004, 0.008, 14, 0.006, M.PANEL, 0.2);
      cyl(geo, ID, [x, 3.81, z], 1, 0.032, 0.03, 14, 0.022, M.BRUSH, 0.1);
    }
    for (const [x, z] of [[-1.15, -0.88], [1.15, -0.88], [-1.15, 0.88], [1.15, 0.88]]) {
      tube(out, [[x, Y(4.9), z], [x * 1.05, 6.85, z * 1.06]], 0.065, 10, M.STEEL, 0.3);
      cyl(geo, ID, [x, Y(4.99), z], 1, 0.11, 0.05, 12, 0.014, M.BRUSH, 0.3);
      cyl(out, ID, [x * 1.02, 5.45, z * 1.02], 1, 0.085, 0.09, 12, 0.014, M.ARMOR, 0.6);
    }
    for (const s of [-1, 1]) {
      tube(out, [[-1.17, 4.75, s * 0.9], [1.19, 6.5, s * 0.93]], 0.03, 6, M.STEEL, 0.5);
      tube(out, [[1.17, 4.75, s * 0.9], [-1.19, 6.5, s * 0.93]], 0.03, 6, M.STEEL, 0.5);
    }
    for (const [x0, z0, x1, z1, id] of [[-0.6, 0.2, -2.6, 0.95, 0.2], [-0.45, 0.05, -2.3, 0.95, 0.5], [0.55, -0.1, 2.5, -0.95, 0.7], [0.4, 0.3, 2.2, 0.95, 0.9]]) {
      tube(out, spline([[x0, Y(5.0), z0], [x0 * 1.3, 5.45, z0 * 1.2], [(x0 + x1) / 2, 5.5, (z0 + z1) / 2], [x1 * 0.9, 6.4, z1], [x1, 6.9, z1]], 9), 0.055, 8, M.RUBBER, id);
    }
    return geo;
  }

  function shutterGeo(side) {
    const g = new Geo();
    box(g, ID, [side * 0.53, 4.155 + HEAD_DY, 0], [0.53, 0.016, 0.78], 0.008, M.ARMOR, 0.2);
    for (let x = 0.1; x < 1.0; x += 0.16) box(g, ID, [side * x, 4.135 + HEAD_DY, 0], [0.02, 0.006, 0.74], 0.003, M.STEEL, 0.4);
    box(g, ID, [side * 0.035, 4.135 + HEAD_DY, 0], [0.028, 0.012, 0.78], 0.005, M.HAZARD, 0.2);
    for (const x of [0.14, 0.9]) for (const z of [-0.74, 0.74]) box(g, ID, [side * x, 4.186 + HEAD_DY, z], [0.055, 0.018, 0.046], 0.008, M.STEEL, 0.6);
    cyl(g, ID, [side * 0.5, 4.2 + HEAD_DY, 0], 0, 0.018, 0.46, 10, 0.004, M.BRUSH, 0.2);
    return g;
  }

  function platformTop(g, cx, hx) {
    box(g, ID, [cx, -0.028, 0], [hx - 0.004, 0.028, HOLE.z - 0.006], 0.007, M.PLAT, 0.2);
  }
  function platformGeo() {
    const g = new Geo();
    box(g, ID, [0, -0.062, 0], [HOLE.x - 0.015, 0.035, HOLE.z - 0.015], 0.012, M.ARMOR, 0.3);
    platformTop(g, 0, HOLE.x - 0.008);
    for (const x of [-0.66, 0.66]) for (const z of [-0.46, 0.46]) cyl(g, ID, [x, 0.007, z], 1, 0.088, 0.007, 20, 0.005, M.STEEL, 0.35);
    for (const s of [-1, 1]) {
      box(g, ID, [s * (HOLE.x - 0.09), -0.14, 0], [0.04, 0.05, HOLE.z - 0.04], 0.012, M.STEEL, 0.4);
      for (const z of [-0.6, 0.6]) box(g, ID, [s * (HOLE.x - 0.035), -0.16, z], [0.022, 0.09, 0.09], 0.01, M.BRUSH, 0.3);
    }
    tube(g, [[-0.6, -0.1, -0.5], [-0.6, -2.0, -0.5]], 0.07, 10, M.BRUSH, 0.1);
    tube(g, [[0.6, -0.1, 0.5], [0.6, -2.0, 0.5]], 0.07, 10, M.BRUSH, 0.1);
    return g;
  }
  function postGeo() {
    const g = new Geo();
    for (const x of [-0.66, 0.66]) for (const z of [-0.46, 0.46]) {
      cyl(g, ID, [x, -0.012, z], 1, 0.066, 0.012, 18, 0.005, M.RUBBER, 0.5);
      cyl(g, ID, [x, -0.036, z], 1, 0.078, 0.012, 18, 0.005, M.ARMOR, 0.4);
      cyl(g, ID, [x, -0.074, z], 1, 0.046, 0.026, 16, 0.006, M.STEEL, 0.4);
      cyl(g, ID, [x, -0.42, z], 1, 0.033, 0.33, 16, 0.004, M.BRUSH, 0.25);
    }
    return g;
  }
  function clampGeo(side) {
    const g = new Geo();
    const x = side * 1.07;
    box(g, ID, [x, 0.05, 0], [0.045, 0.045, 0.62], 0.012, M.STEEL, 0.3);
    for (const z of [-0.5, 0.5]) {
      box(g, ID, [x - side * 0.075, 0.065, z], [0.05, 0.035, 0.07], 0.01, M.HAZARD, 0.6);
      box(g, ID, [x + side * 0.02, 0.02, z], [0.07, 0.02, 0.11], 0.008, M.ARMOR, 0.3);
    }
    return g;
  }
  function coilMount(geo, F) {
    box(geo, F, [0, 0.03, 0], [0.19, 0.03, 0.17], 0.02, M.ARMOR, 0.7);
    for (const sz of [-1, 1]) box(geo, F, [0, 0.12, sz * 0.12], [0.07, 0.1, 0.022], 0.012, M.STEEL, 0.4);
    cyl(geo, F, [0, 0.16, 0], 2, 0.028, 0.15, 10, 0.006, M.BRUSH, 0.3);
    box(geo, F, [-0.15, 0.09, 0], [0.05, 0.06, 0.1], 0.012, M.PANEL, 0.5);
    em(geo, F, [-0.202, 0.1, 0], [0.004, 0.014, 0.05], 0.003, E.HEADLED, 0.2);
  }
  function coilGeo(broad = false) {
    const g = new Geo();
    if (broad) {
      cyl(g, ID, [-0.025, 0, 0], 0, 0.085, 0.155, 18, 0.02, M.ARMOR, 0.4);
      cyl(g, ID, [0.2375, 0, 0], 0, 0.074, 0.1175, 24, 0.004, M.COPPER, 0.5);
      for (const x of [0.145, 0.25, 0.355]) cyl(g, ID, [x, 0, 0], 0, 0.099, 0.014, 24, 0.005, M.ARMOR, 7.5);
      cyl(g, ID, [0.395, 0, 0], 0, 0.056, 0.03, 14, 0.008, M.ARMOR, 7.5);
    } else {
      cyl(g, ID, [0.02, 0, 0], 0, 0.085, 0.2, 18, 0.02, M.ARMOR, 0.4);
      cyl(g, ID, [0.25, 0, 0], 0, 0.074, 0.13, 18, 0.004, M.COPPER, 0.5);
      for (const x of [0.135, 0.19, 0.25, 0.31, 0.365]) cyl(g, ID, [x, 0, 0], 0, 0.102, 0.009, 20, 0.004, M.BRUSH, 0.3);
      cyl(g, ID, [0.4, 0, 0], 0, 0.06, 0.025, 14, 0.008, M.ARMOR, 0.6);
    }
    cyl(g, ID, [0.47, 0, 0], 0, 0.02, 0.05, 10, 0.005, M.BRUSH, 0.4);
    cyl(g, ID, [0.535, 0, 0], 0, 0.034, 0.022, 14, 0.016, M.BRUSH, 0.45);
    cyl(g, ID, [-0.21, 0, 0], 0, 0.05, 0.035, 12, 0.012, M.BRUSH, 0.2);
    return g;
  }

  const CRATE = (() => {
    const list = [];
    const B = (c, h, r, m, i = 0.5) => list.push({ c, h, r, m, i });
    for (const z of [-0.46, 0.46]) {
      B([0, -0.575, z], [0.93, 0.05, 0.085], 0.022, M.ARMOR, 0.2);
      for (const x of [-0.66, 0, 0.66]) B([x, -0.515, z], [0.09, 0.022, 0.07], 0.008, M.ARMOR, 0.6);
    }
    B([0, -0.015, 0], [0.875, 0.475, 0.62], 0.075, M.CRATE, 0.1);
    for (const y of [-0.455, 0.45]) B([0, y, 0], [0.905, 0.045, 0.65], 0.018, M.ARMOR, 0.3 + y);
    for (const x of [-0.89, 0.89]) for (const z of [-0.635, 0.635]) {
      for (const y of [-0.45, 0.45]) B([x, y, z], [0.085, 0.085, 0.085], 0.026, M.ARMOR, 0.7);
      B([x * 0.985, 0, z * 0.985], [0.05, 0.4, 0.05], 0.014, M.ARMOR, 0.9);
    }
    for (const x of [-0.58, 0.58]) for (const z of [-0.64, 0.64]) {
      B([x, -0.01, z], [0.045, 0.39, 0.022], 0.012, M.ARMOR, 0.55);
      for (const y of [-0.33, 0.31]) B([x, y, z * 1.028], [0.016, 0.016, 0.006], 0.004, M.BRUSH, 0.4);
    }
    for (const x of [-0.89, 0.89]) for (const z of [-0.27, 0.27]) B([x, -0.01, z], [0.022, 0.39, 0.045], 0.012, M.ARMOR, 0.45);
    for (const s of [-1, 1]) {
      B([s * 0.93, 0.13, 0], [0.012, 0.018, 0.15], 0.006, M.BRUSH, 0.2);
      for (const z of [-0.14, 0.14]) B([s * 0.905, 0.13, z], [0.03, 0.022, 0.016], 0.005, M.ARMOR, 0.4);
    }
    B([0, 0.02, 0.632], [0.4, 0.27, 0.022], 0.012, M.ARMOR, 0.55);
    B([0, 0.02, 0.652], [0.355, 0.225, 0.008], 0.005, M.PANEL, 0.25);
    B([0.035, -0.072, 0.6615], [0.178, 0.084, 0.0035], 0.002, M.ARMOR, 0.3);
    B([0.035, -0.072, 0.6635], [0.168, 0.074, 0.0035], 0.002, M.BRUSH, 0.55);
    for (const x of [-0.117, 0.187]) for (const y of [-0.131, -0.013]) B([x, y, 0.6672], [0.0075, 0.0075, 0.0028], 0.0025, M.ARMOR, 0.2);
    const R = FX.rng(3301);
    for (let r = 0; r < 4; r++) {
      const y = -0.022 - r * 0.031;
      let x = -0.098;
      for (let k = 0; x < (r === 0 ? 0.07 : 0.155); k++) {
        const w = 0.0035 + 0.012 * R();
        B([x + w, y, 0.6671], [w, r === 0 ? 0.0075 : 0.0042, 0.0008], 0, M.RUBBER, 0.5);
        x += w * 2 + 0.006 + (R() < 0.2 ? 0.018 : 0);
      }
    }
    B([0.138, -0.028, 0.6671], [0.026, 0.012, 0.0009], 0, M.HAZARD, 3.0);
    for (const x of [-0.31, 0.31]) for (const y of [-0.17, 0.21]) B([x, y, 0.662], [0.014, 0.014, 0.007], 0.004, M.BRUSH, 0.5);
    for (const x of [-0.22, 0.22]) {
      B([x, 0.293, 0.652], [0.062, 0.016, 0.02], 0.009, M.BRUSH, 0.6);
      B([x, 0.262, 0.664], [0.044, 0.022, 0.006], 0.002, M.ARMOR, 0.2);
      B([x, -0.248, 0.668], [0.038, 0.042, 0.012], 0.006, M.BRUSH, 0.45);
      B([x, -0.292, 0.676], [0.024, 0.016, 0.012], 0.005, M.ARMOR, 0.3);
    }
    B([0, 0.525, 0], [0.56, 0.02, 0.41], 0.014, M.PANEL, 0.65);
    for (const x of [-0.31, 0.31]) {
      B([x, 0.562, 0], [0.038, 0.018, 0.44], 0.01, M.ARMOR, 0.15);
      for (const z of [-0.46, 0.46]) B([x, 0.53, z], [0.05, 0.04, 0.026], 0.008, M.BRUSH, 0.35);
    }
    for (const x of [-0.72, 0.72]) {
      B([x, 0.558, 0], [0.018, 0.016, 0.2], 0.007, M.BRUSH, 0.75);
      for (const z of [-0.18, 0.18]) B([x, 0.522, z], [0.024, 0.028, 0.02], 0.006, M.ARMOR, 0.25);
    }
    for (let z = -0.28; z <= 0.29; z += 0.14) B([0, 0.55, z], [0.17, 0.006, 0.022], 0.003, M.ARMOR, 0.45);
    return list;
  })();
  const CRATE_LIGHTS = [[-0.22, 0.125, 0.662], [-0.13, 0.125, 0.662], [-0.04, 0.125, 0.662]];

  function crateGeo() {
    const g = new Geo();
    for (const b of CRATE) box(g, ID, b.c, b.h, b.r, b.m, b.i);
    for (const [k, p] of CRATE_LIGHTS.entries()) em(g, ID, p, [0.026, 0.018, 0.008], 0.006, E.STATUS, k * 0.3);
    return g;
  }

  const VG = { min: [-1.0, -0.7, -0.8], cell: 0.05, n: [40, 28, 32] };
  const AT0 = T.build0 + 0.14, AT1 = T.lock - 0.13;
  const hash3 = (i, j, k, s = 0) => {
    let v = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 1274126177) ^ Math.imul(s + 7, 0x2545f491);
    v = Math.imul(v ^ (v >>> 13), 1103515245);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
  const sdBox = (p, c, h) => {
    const q = [Math.abs(p[0] - c[0]) - h[0], Math.abs(p[1] - c[1]) - h[1], Math.abs(p[2] - c[2]) - h[2]];
    return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0);
  };

  function splitPieces() {
    const R = FX.rng(4471);
    const seams = [0, 1, 2].map((a) => [...new Set(CRATE.flatMap((b) => [b.c[a] - b.h[a], b.c[a] + b.h[a]]).map((v) => Math.round((v - VG.min[a]) / VG.cell)))]);
    const pieces = [];
    const cut = (lo, hi, depth) => {
      const size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
      const a = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2;
      const sorted = size.slice().sort((x, y) => y - x);
      const shard = sorted[0] <= 7 && sorted[1] <= 2;
      if (depth > 24 || size[a] <= 1 || (size[a] <= 4 && (size[a] <= 2 || R() < 0.55)) || (shard && R() < 0.75)) { pieces.push({ lo, hi }); return; }
      const mid = lo[a] + size[a] * (0.3 + 0.4 * R());
      let best = null, bd = 1e9;
      for (const s of seams[a]) if (s > lo[a] && s < hi[a] && Math.abs(s - mid) < bd) { bd = Math.abs(s - mid); best = s; }
      const at = best !== null && bd < 3 && R() < 0.7 ? best : Math.round(clamp(mid, lo[a] + 1, hi[a] - 1));
      const h1 = hi.slice(), l2 = lo.slice();
      h1[a] = at; l2[a] = at;
      cut(lo, h1, depth + 1);
      cut(l2, hi, depth + 1);
    };
    cut([0, 0, 0], VG.n.slice(), 0);
    return pieces;
  }

  function buildVoxels() {
    const [nx, ny, nz] = VG.n, c = VG.cell;
    const arrive = new Float32Array(nx * ny * nz), dist = new Float32Array(nx * ny * nz);
    const centre = (i, j, k) => [VG.min[0] + (i + 0.5) * c, VG.min[1] + (j + 0.5) * c, VG.min[2] + (k + 0.5) * c];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = centre(i, j, k);
      let d = 1e9;
      for (const b of CRATE) d = Math.min(d, sdBox(p, b.c, b.h));
      dist[i + nx * (j + ny * k)] = d;
    }
    const pieces = splitPieces();
    const pieceOf = new Int32Array(nx * ny * nz);
    let lo = 1e9, hi = -1e9;
    pieces.forEach((pc, id) => {
      pc.id = id;
      pc.c = [0, 1, 2].map((a) => VG.min[a] + (pc.lo[a] + pc.hi[a]) * 0.5 * c);
      pc.half = [0, 1, 2].map((a) => (pc.hi[a] - pc.lo[a]) * 0.5 * c);
      pc.surface = false;
      for (let k = pc.lo[2]; k < pc.hi[2]; k++) for (let j = pc.lo[1]; j < pc.hi[1]; j++) for (let i = pc.lo[0]; i < pc.hi[0]; i++) {
        const at = i + nx * (j + ny * k);
        pieceOf[at] = id;
        if (Math.abs(dist[at]) < c * 0.87) pc.surface = true;
      }
      const p = pc.c;
      const y01 = clamp((p[1] + 0.65) / 1.2, 0, 1);
      const post = Math.abs(p[0]) > 0.78 && Math.abs(p[2]) > 0.48;
      pc.raw = 0.86 * y01 + 0.022 * hash3(id, 3, 5, 21) - (post ? 0.04 : 0);
      if (pc.surface) { lo = Math.min(lo, pc.raw); hi = Math.max(hi, pc.raw); }
    });
    for (const pc of pieces) {
      pc.t = lerp(AT0, AT1, clamp((pc.raw - lo) / (hi - lo), 0, 1));
      pc.td = departAt(pc.t);
      pc.h = [hash3(pc.id, 1, 2, 31), hash3(pc.id, 3, 4, 33), hash3(pc.id, 5, 6, 35)];
    }
    const surf = [];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = centre(i, j, k), at = i + nx * (j + ny * k), d = dist[at];
      const t = pieces[pieceOf[at]].t;
      arrive[at] = d > c * 0.75 ? -t : t;
      if (d > -c * 0.8 && d < c * 0.45) surf.push({ p, t, td: departAt(t), i, j, k, h1: hash3(i, j, k, 1), h2: hash3(i, j, k, 2), h3: hash3(i, j, k, 4), h4: hash3(i, j, k, 5), h5: hash3(i, j, k, 9) });
    }
    surf.sort((a, b) => a.t - b.t);
    return { arrive, surf, pieces, pieceOf };
  }

  const TSTRIDE = STRIDE + 11;
  const SHARD_MUTE = [271, 275, 313, 495, 505, 766, 894, 1082, 1090, 1132, 1229, 1436, 1457, 1594, 1620, 1644, 1668, 1676, 2079];
  function shardGeo(vox) {
    const out = [];
    const flies = (pc) => pc.surface && pc.h[2] < 0.52 && Math.max(pc.half[0], pc.half[1], pc.half[2]) >= 0.05;
    const skinAt = (c, a, s) => {
      const p = c.slice(); p[a] = s * 1.2;
      for (let i = 0; i < 120 && s * p[a] > 0; i++) {
        let d = 1e9, hit = null;
        for (const b of CRATE) { const v = sdBox(p, b.c, b.h); if (v < d) { d = v; hit = b; } }
        if (d < 0.002) return { p, m: hit.m, b: hit };
        p[a] -= s * Math.max(d, 0.002);
      }
      return null;
    };
    const R = FX.rng(6151);
    for (const pc of vox.pieces) {
      if (!flies(pc)) continue;
      const q = [pc.c[0] / 0.97, pc.c[1] / 0.6, pc.c[2] / 0.7], m = q.map(Math.abs);
      const a = m[0] > m[1] && m[0] > m[2] ? 0 : m[1] > m[2] ? 1 : 2, s = Math.sign(q[a]) || 1;
      const skin = skinAt(pc.c, a, s);
      if (!skin || (skin.m !== M.CRATE && pc.h[2] > 0.11)) continue;
      const u = (a + 1) % 3, w = (a + 2) % 3;
      const frameStub = skin.m !== M.CRATE && skin.m !== M.PANEL;
      const k0 = R(), big = clamp(Math.max(pc.half[u], pc.half[w]) * (0.85 + 1.1 * k0 * k0), 0.04, 0.115);
      const at = (du, dw, dn) => { const p = skin.p.slice(); p[u] += du; p[w] += dw; p[a] += s * dn; return p; };
      const thick = frameStub ? 0.024 + 0.01 * R() : 0.016 + 0.011 * R();
      const reach = big * 1.75;
      let center = at(0, 0, -thick / 2);
      let tail = [center[0], center[1], center[2], pc.t, pc.td, pc.h[0], pc.h[1], pc.h[2], pc.half[0], pc.half[1], pc.half[2]];
      const mute = SHARD_MUTE.includes(pc.id);
      const tri = (P, N, edge, kind) => {
        if (!mute) for (let i = 0; i < 3; i++) out.push(...P[i], ...(Array.isArray(N[0]) ? N[i] : N), edge[i], kind, 0, reach, reach, thick, skin.m, 0, ...tail);
      };
      const face = (P, ref) => {
        let n = norm(cross(sub(P[1], P[0]), sub(P[2], P[0])));
        if (dot(n, [0, 1, 2].map((k) => (P[0][k] + P[1][k] + P[2][k]) / 3 - ref[k])) < 0) n = mul(n, -1);
        return n;
      };
      if (frameStub) {
        const long = skin.b.h[w] > skin.b.h[u] ? 1 : 0, ax = long ? w : u, cx = long ? u : w;
        const wide = Math.min(0.03 + 0.014 * R(), 2 * skin.b.h[cx]), half = Math.max(0.035, Math.min(0.095, big * 1.4, skin.b.h[ax]));
        const room = Math.max(skin.b.h[ax] - half, 0), shift = clamp(skin.p[ax] - skin.b.c[ax], -room, room) + skin.b.c[ax] - skin.p[ax];
        const P = (along, across, depth) => (long ? at(across, along + shift, depth) : at(along + shift, across, depth));
        const bend = [0, 1, 2, 3].map((i) => [(R() - 0.5) * (i === 0 || i === 3 ? 0.07 : 0.025), (R() - 0.5) * 0.05]);
        const sec = [-1, -0.33, 0.33, 1].map((e, i) => [[-1, 0], [1, 0], [1, -1], [-1, -1]].map(([x, y]) =>
          P(e * half + (R() - 0.5) * (i === 0 || i === 3 ? 0.035 : 0.01), x * wide / 2 + bend[i][0], y * thick + bend[i][1])));
        center = P(0, 0, -thick / 2);
        tail = [...center, ...tail.slice(3)];
        for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) {
          const j = (k + 1) % 4, A = sec[i][k], B = sec[i][j], C = sec[i + 1][j], D = sec[i + 1][k];
          const ref = [0, 1, 2].map((x) => (sec[i].reduce((v, p) => v + p[x], 0) + sec[i + 1].reduce((v, p) => v + p[x], 0)) / 8);
          tri([A, B, C], face([A, B, C], ref), [0.4, 0.4, 0.4], 0);
          tri([A, C, D], face([A, C, D], ref), [0.4, 0.4, 0.4], 0);
        }
        for (const i of [0, 3]) {
          const mid = [0, 1, 2].map((x) => sec[i].reduce((v, p) => v + p[x], 0) / 4);
          const tip = add(mid, mul(norm(sub(mid, center)), 0.012 + 0.03 * R()));
          for (let k = 0; k < 4; k++) { const T_ = [tip, sec[i][k], sec[i][(k + 1) % 4]]; tri(T_, face(T_, center), [0.6, 1, 1], 1); }
        }
        continue;
      }
      const N = 13 + Math.floor(R() * 6), rot = R() * TAU, cr = Math.cos(rot), sr = Math.sin(rot);
      const la = 1.2 + 0.55 * R(), lb = la / (1.9 + 1.2 * R());
      const bite = Math.floor(R() * N), bite2 = R() < 0.45 ? (bite + 4 + Math.floor(R() * (N - 8))) % N : -1;
      const cAng = (R() - 0.5) * 1.2, bend = (R() < 0.5 ? -1 : 1) * (0.2 + 0.55 * R()), curl = (R() - 0.5) * 0.35;
      const lift = (du, dw) => {
        const x = du * cr + dw * sr, y = -du * sr + dw * cr, f = x * Math.cos(cAng) + y * Math.sin(cAng);
        return Math.max(f - 0.1 * big, 0) * Math.tan(bend) + curl * (y * y) / big;
      };
      const ring = [];
      let drift = 0;
      for (let k = 0; k < N; k++) {
        const ang = ((k + (R() - 0.5) * 0.8) / N) * TAU;
        drift = clamp(drift + (R() - 0.5) * 0.4, -0.28, 0.28);
        const rr = k === bite || k === bite2 ? 0.24 + 0.24 * R() : 0.86 + drift + (R() - 0.5) * 0.5;
        const x = Math.cos(ang) * big * la * rr, y = Math.sin(ang) * big * lb * rr;
        ring.push([x * cr - y * sr, x * sr + y * cr]);
      }
      const F = (d) => at(d[0], d[1], lift(d[0], d[1])), B = (d) => at(d[0], d[1], lift(d[0], d[1]) - thick);
      const up = [0, 0, 0]; up[a] = s;
      for (let k = 0; k < N; k++) {
        const d = ring[k], e = ring[(k + 1) % N];
        const P = [F([0, 0]), F(d), F(e)], Q = [B([0, 0]), B(e), B(d)];
        let n = norm(cross(sub(P[1], P[0]), sub(P[2], P[0])));
        if (dot(n, up) < 0) n = mul(n, -1);
        tri(P, n, [0, 1, 1], 0);
        tri(Q, mul(n, -1), [0, 1, 1], 2);
        const q0 = [F(d), B(d), B(e)], q1 = [F(d), B(e), F(e)];
        tri(q0, face(q0, center), [1, 0.6, 0.6], 1);
        tri(q1, face(q1, center), [1, 0.6, 1], 1);
      }
    }
    return { d: out, count: out.length / TSTRIDE };
  }

  const MSTRIDE = 12;
  function matterPoints(n) {
    const faces = [];
    let total = 0;
    for (const b of CRATE) for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      if (a === 1 && s < 0 && b.c[1] < -0.3) continue;
      const u = (a + 1) % 3, w = (a + 2) % 3, area = 4 * b.h[u] * b.h[w];
      total += area;
      faces.push({ b, a, s, u, w, top: total });
    }
    const R = FX.rng(8812), out = new Float32Array(n * MSTRIDE);
    let got = 0;
    for (let tries = 0; got < n && tries < n * 6; tries++) {
      const pick = R() * total;
      let lo = 0, hi = faces.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (faces[m].top < pick) lo = m + 1; else hi = m; }
      const f = faces[lo], p = f.b.c.slice(), nr = [0, 0, 0];
      p[f.a] += f.s * f.b.h[f.a];
      p[f.u] += (R() * 2 - 1) * f.b.h[f.u];
      p[f.w] += (R() * 2 - 1) * f.b.h[f.w];
      nr[f.a] = f.s;
      const q = [p[0] + nr[0] * 0.006, p[1] + nr[1] * 0.006, p[2] + nr[2] * 0.006];
      if (CRATE.some((o) => o !== f.b && sdBox(q, o.c, o.h) < 0)) continue;
      const li = clamp(Math.round((p[0] + 0.8) / 0.32 + (R() - 0.5) * 1.1), 0, 5), lj = clamp(Math.round((p[2] + 0.54) / 0.36 + (R() - 0.5) * 1.1), 0, 3);
      out.set([p[0], p[1], p[2], f.b.m, nr[0], nr[1], nr[2], R(), R(), R(), R(), li + lj * 6], got++ * MSTRIDE);
    }
    return { d: out.subarray(0, got * MSTRIDE), count: got };
  }
  const BT0 = T.build0 - 0.5, BT1 = T.lock + 0.14;
  const disEase = (u) => 0.45 * u + 0.55 * u * u * (3 - 2 * u);
  const buildT = (t) => {
    if (t < T.dis0) return t;
    const u = clamp((t - T.dis0) / (T.dis1 - T.dis0), 0, 1);
    return lerp(BT1, BT0, disEase(u)) - 0.9 * S(0.83, 0.97, u);
  };
  function departAt(a) {
    const want = clamp((BT1 - a) / (BT1 - BT0), 0, 1);
    let lo = 0, hi = 1;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (disEase(m) < want) lo = m; else hi = m; }
    return T.dis0 + (T.dis1 - T.dis0) * lo;
  }
  const frontY = (t) => -0.65 + 1.2 * clamp(((buildT(t) - AT0) / (AT1 - AT0) * 1.12 - 0.13) / 0.86, 0, 1);
  const hoverAmt = (t) => { const u = clamp((t - T.lock - 0.14) / (T.land - T.lock - 0.14), 0, 1); return 1 - u * u; };
  const liftAmt = (t) => S(T.recall + 0.12, T.recall + 0.62, t);
  const resid = (t) => { const d = (t - T.dis1 + DUR) % DUR; return d < 3.6 ? S(0, 0.25, d) * Math.exp(-d / 1.25) * (1 - S(2.6, 3.6, d)) : 0; };
  const CRACKLE = [[10.64, 1], [10.97, 2], [11.22, 0], [11.4, 3], [0.17, 1], [0.52, 2], [0.86, 0]];
  const CRACKLE_LIFE = 0.17;
  const crackleEnd = (i) => { const c = COIL[CRACKLE[i][1]]; return [c[0] * (0.62 + 0.16 * hash3(i, 91, 5)), DECK_Y + 0.008, c[1] * (0.5 + 0.4 * hash3(i, 93, 5))]; };
  const thud = (t) => (t > T.land && t < T.land + 0.9 ? Math.exp(-(t - T.land) * 6) * Math.abs(Math.sin((t - T.land) * 15)) : 0)
    - 0.16 * S(T.recall + 0.1, T.recall + 0.24, t) * (1 - S(T.recall + 0.5, T.recall + 1.3, t));
  const jolt = (t, k = 0) => { const a = t - T.land - 0.008 * k; return a > 0 && a < 0.7 ? Math.exp(-a * 8) * Math.sin(a * (44 + 7 * k)) : 0; };
  const headKick = (t) => { const a = t - T.implode; return a > 0 && a < 0.8 ? Math.exp(-a * 9) * Math.sin(a * 44) : 0; };
  const rock = (t) => {
    const u = t - T.land;
    if (u < 0) return 0.03 * S(-0.16, -0.01, u);
    return u < 0.8 ? 0.03 * Math.exp(-u * 7) * Math.cos(u * 21) : 0;
  };
  const hop = (t) => (t > T.land && t < T.land + 0.6 ? 0.045 * Math.exp(-(t - T.land) * 9) * Math.abs(Math.sin((t - T.land) * 19)) : 0);
  const cargoMat = (t) => {
    const a = rock(t), y = crateY(t);
    if (Math.abs(a) < 1e-5) return translate(0, y, 0);
    const P = a > 0 ? [-0.93, -CRATE_HALF, 0.66] : [0.93, -CRATE_HALF, -0.66];
    const k = [0.578, 0, 0.816], c = Math.cos(a), s = Math.sin(a), q = 1 - c;
    const R = [c + k[0] * k[0] * q, k[1] * k[0] * q + k[2] * s, k[2] * k[0] * q - k[1] * s,
      k[0] * k[1] * q - k[2] * s, c + k[1] * k[1] * q, k[2] * k[1] * q + k[0] * s,
      k[0] * k[2] * q + k[1] * s, k[1] * k[2] * q - k[0] * s, c + k[2] * k[2] * q];
    const tx = P[0] - (R[0] * P[0] + R[3] * P[1] + R[6] * P[2]), ty = y + P[1] - (R[1] * P[0] + R[4] * P[1] + R[7] * P[2]), tz = P[2] - (R[2] * P[0] + R[5] * P[1] + R[8] * P[2]);
    return new Float32Array([R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, tx, ty, tz, 1]);
  };
  function crateY(t) {
    const h = t < T.recall ? hoverAmt(t) : liftAmt(t);
    return CRATE_REST + HOVER * h - 0.04 * thud(t) + hop(t);
  }
  const crateOn = (t) => t >= T.build0 - 0.5 && t < T.implode + 0.06;
  const POST_LOW = PLAT_Y - 0.035;
  function postTop(t) {
    const high = CRATE_REST + HOVER - CRATE_HALF;
    if (t < T.lock) return lerp(POST_LOW, high, act(t, T.charge + 0.2, 0.9));
    if (t < T.recall) return lerp(crateY(t) - CRATE_HALF, POST_LOW, S(T.land + 0.06, T.land + 0.28, t));
    const under = t < T.recall + 0.12 ? lerp(POST_LOW, PLAT_Y, S(T.recall, T.recall + 0.1, t)) : t < T.recall + 0.7 ? crateY(t) - CRATE_HALF : high;
    return lerp(under, POST_LOW, S(T.implode + 0.05, T.implode + 0.35, t));
  }
  const liftField = (t) => (crateOn(t) ? clamp((crateY(t) - CRATE_REST) / HOVER, 0, 1.15) * (1 - S(T.implode - 0.12, T.implode + 0.04, t)) : 0);
  function act(t, t0, dur) {
    const u = t - t0, acc = 0.1;
    if (u <= 0) return 0;
    if (u < dur) return (u < acc ? u * u / (2 * acc) : u - acc / 2) / (dur - acc / 2);
    const a = u - dur;
    return a < 0.13 ? 1 + 0.018 * Math.exp(-9 * a) * Math.sin(75 * a) * (1 - S(0.08, 0.13, a)) : 1;
  }
  const COIL_LAG = [0, 0.09, 0.14, 0.05];
  const clampIn = (t) => act(t, T.clamp, 0.35) - act(t, T.recall, 0.22) + 0.07 * jolt(t, 2);
  const SCAN0 = T.ignite - 1.1, SCAN1 = T.ignite - 0.06;
  const gather = (t) => (t > T.recall && t < T.implode + 0.3 ? S(T.dis1 - 0.36, T.dis1 - 0.04, t) : 0);
  const scanAmt = (t) => S(SCAN0 - 0.08, SCAN0 + 0.07, t) * (1 - S(SCAN1 - 0.02, SCAN1 + 0.1, t));
  const scanX = (t) => { const u = clamp((t - SCAN0) / (SCAN1 - SCAN0), 0, 1) * 2; const k = u < 1 ? u : 2 - u; return -1.08 + 2.16 * (k * k * (3 - 2 * k)); };
  const recallOn = (t) => S(T.recall, T.recall + 0.45, t) * (1 - S(T.implode - 0.02, T.implode + 0.14, t));
  const coilTilt = (t, k = 0) => {
    const l = COIL_LAG[k];
    return act(t, T.charge - 0.15 + l, 1.0) - act(t, T.lock + 0.55 + l, 0.9) + act(t, T.recall - 0.12 + l, 0.52) - act(t, T.implode + 0.2 + l, 0.62);
  };
  const shutterOpen = (t) => act(t, 0.2, 0.6) - act(t, T.implode + 0.45, 0.6);
  const charge = (t) => Math.max(S(T.charge, T.ignite, t) * (1 - S(T.lock + 0.15, T.lock + 0.9, t)), recallOn(t));
  const column = (t) => Math.max(t < T.ignite || t > T.lock + 0.5 ? 0 : S(T.ignite, T.ignite + 0.16, t) * (1 - S(T.lock, T.lock + 0.32, t)), recallOn(t));
  const intake = (t) => (t >= T.lock ? 0 : S(T.lock - 0.32, T.lock - 0.04, t));
  const dimK = (t) => (t < T.lock ? intake(t) : 1 - S(T.lock, T.lock + 0.45, t));
  const suck = (t) => S(T.dis1 - 0.12, T.implode, t) * (1 - S(T.implode, T.implode + 0.12, t));
  const squeeze = (t) => (t >= T.lock ? Math.max(Math.exp(-(t - T.lock) * 5), suck(t)) : intake(t));
  const lampLevel = (t) => {
    const dim = Math.max(S(T.ignite - 1.0, T.ignite, t) * (1 - S(T.lock + 0.3, T.lock + 1.4, t)),
      S(T.recall, T.recall + 0.5, t) * (1 - S(T.implode + 0.2, T.implode + 0.9, t)));
    let flick = 0;
    for (const [a, k] of [[T.ignite + 0.02, 0.3], [T.lock + 0.05, 0.16], [T.implode + 0.03, 0.3]]) if (t > a) flick += k * S(0, 0.02, t - a) * Math.exp(-(t - a) / 0.08);
    return (1 - 0.34 * dim) * (1 - flick) * (1 - 0.5 * dimK(t));
  };
  const flashAt = (t) => (t < T.lock ? 0 : Math.exp(-(t - T.lock) * 13)) + 0.45 * (t < T.ignite ? 0 : Math.exp(-(t - T.ignite) * 14))
    + 0.45 * (t < T.implode ? 0 : Math.exp(-(t - T.implode) * 14));
  function colBot(t) {
    if (t < T.lock) return lerp(HEAD_Y, 0.27, S(T.ignite, T.ignite + 0.08, t));
    if (t < T.recall) return lerp(0.27, HEAD_Y, S(T.lock, T.lock + 0.32, t));
    return t < T.implode - 0.22 ? lerp(HEAD_Y, 0.27, S(T.recall, T.recall + 0.45, t)) : lerp(0.27, HEAD_Y - 0.35, S(T.implode - 0.22, T.implode + 0.05, t));
  }
  const builtFraction = (surf, t) => {
    let lo = 0, hi = surf.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (surf[mid].t <= t) lo = mid + 1; else hi = mid; }
    return lo / surf.length;
  };
  const coilYaw = (k, t) => Math.atan2(COIL[k][1], -COIL[k][0]) + (k === 0 ? 0.55 + 0.58 * (1 - clamp(coilTilt(t, k) * 1.25, 0, 1)) : 0);
  function coilPose(k, t) {
    const [x, z] = COIL[k];
    const yaw = coilYaw(k, t);
    const rest = k === 0 ? 0.02 : -0.04;
    const tilt = rest + (0.58 - rest) * coilTilt(t, k) + 0.05 * jolt(t, k);
    return frame([x, DECK_Y + 0.16, z], yaw, 0, tilt);
  }
  const coilTip = (k, t) => apply(coilPose(k, t), [0.57, 0, 0]);
  const modelMat = (F) => new Float32Array([F.x[0], F.x[1], F.x[2], 0, F.y[0], F.y[1], F.y[2], 0, F.z[0], F.z[1], F.z[2], 0, F.o[0], F.o[1], F.o[2], 1]);
  const translate = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const IDENT = translate(0, 0, 0);
  const BAY_LAMPS = [[-14.6, 4.9, -7.6], [-19.6, 4.9, -14.4], [-25.2, 4.9, -20.6], [-31.4, 4.9, -27.2], [-18.0, 4.9, -23.8]];
  FX.glsl.tpLight = `
#include <worldlight>
#include <sdf>
uniform vec4 uLampP[4], uLampC[4], uLampD[4];
uniform vec4 uPtP[16], uPtC[16];
uniform int uPtOccl;
uniform vec4 uSegA[12], uSegB[12], uSegC[12];
uniform int uSegN;
uniform vec4 uOccP[22], uOccH[22];
uniform vec3 uColI;
uniform vec3 uAmbS, uAmbG, uDoorA;
uniform vec3 uTpSun;
uniform float uLampLvl;
uniform vec3 uTpSunCol;
float tpSunCut = 1.0;
bool tpOwnCase = false;
uniform vec3 uAmbOutS, uAmbOutG;
uniform sampler2DShadow uYardMap;
uniform mat4 uYardVP;

float tpYardShadow(vec3 p, vec3 n){
  vec4 c = uYardVP * vec4(p + n * 0.09, 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0))) || q.z > 1.0) return 1.0;
  float a = ign(gl_FragCoord.xy) * TAU + 2.399963 * uFxStrata.y, s = 0.0;
  for (int i = 0; i < 8; i++){
    float r = sqrt((float(i) + 0.5) / 8.0), th = float(i) * 2.399963 + a;
    s += texture(uYardMap, vec3(q.xy + vec2(cos(th), sin(th)) * r * (1.8 / 2048.0), q.z - 0.0005));
  }
  return s / 8.0;
}
uniform vec4 uFoot;

float tpDoorGate(vec3 p){
  if (p.z < ${DOOR.z.toFixed(2)} + 0.02) return 1.0;
  float s = (${DOOR.z.toFixed(2)} - p.z) / uTpSun.z;
  vec3 q = p + uTpSun * s;
  return smoothstep(-0.07, 0.07, q.x - (${DOOR.x0.toFixed(2)})) * smoothstep(-0.07, 0.07, ${DOOR.x1.toFixed(2)} - q.x)
       * smoothstep(-0.07, 0.07, ${DOOR.h.toFixed(2)} - q.y);
}
float tpOcclude(vec3 p, vec3 lp, float lr){
  vec3 d = lp - p; float len = length(d); d /= len;
  float vis = 1.0;
  int last = dot(p.xz, p.xz) < 30.0 ? 22 : 18;
  for (int i = 0; i < last; i++){
    vec4 H = uOccH[i];
    if (H.w <= 0.001) continue;
    vec4 C = uOccP[i];
    vec3 q = p - C.xyz, dd = d;
    float cs = cos(C.w), sn = sin(C.w);
    q.xz = mat2(cs, sn, -sn, cs) * q.xz; dd.xz = mat2(cs, sn, -sn, cs) * dd.xz;
    float t = clamp(dot(-q, dd), 0.0, len);
    if (length(q + dd * t) > length(H.xyz) + lr) continue;
    for (int k = 0; k < 3; k++){ vec3 x = q + dd * t; t = clamp(dot(clamp(x, -H.xyz, H.xyz) - q, dd), 0.0, len); }
    vec3 x = q + dd * t;
    float dist = length(x - clamp(x, -H.xyz, H.xyz));
    float w = lr * t / len + 0.006;
    vis *= 1.0 - H.w * (1.0 - smoothstep(0.0, w, dist));
    if (vis < 0.01) break;
  }
  return vis;
}
float tpPlinth(vec3 p, vec3 lp){
  if (p.y > ${DECK_Y} - 0.01 || lp.y < ${DECK_Y} + 0.01) return 1.0;
  float k = (${DECK_Y} - p.y) / (lp.y - p.y);
  vec2 x = abs(mix(p.xz, lp.xz, k));
  float d = max(max(x.x - 2.3, x.y - 1.75), (x.x + x.y - 3.45) * 0.7071);
  return smoothstep(-0.03 - 0.1 * k, 0.03 + 0.1 * k, d);
}
float tpSkirt(vec3 p, vec3 lp){ return p.y > 0.03 ? 1.0 : tpPlinth(p, lp); }
float tpWalls(vec3 p, vec3 lp){
  if (p.x < -11.02){
    if (lp.x <= -11.0) return 1.0;
    vec3 q = mix(p, lp, (-11.0 - p.x) / (lp.x - p.x));
    return smoothstep(-0.12, 0.12, q.z + 9.0) * smoothstep(-0.12, 0.12, -3.0 - q.z) * smoothstep(-0.12, 0.12, 4.2 - q.y);
  }
  if (p.z < ${(DOOR.z - 0.05).toFixed(2)} && lp.z > p.z + 0.01){
    vec3 q = mix(p, lp, clamp((${DOOR.z.toFixed(2)} - p.z) / (lp.z - p.z), 0.0, 1.0));
    return smoothstep(-0.12, 0.12, q.x - (${DOOR.x0.toFixed(2)})) * smoothstep(-0.12, 0.12, ${DOOR.x1.toFixed(2)} - q.x) * smoothstep(-0.12, 0.12, ${DOOR.h.toFixed(2)} - q.y);
  }
  return 1.0;
}
vec3 tpLine(Surface s, vec3 p, vec3 v, vec3 a, vec3 b, vec3 col, float rad){
  vec3 L0 = a - p, Ld = b - a;
  float len2 = max(dot(Ld, Ld), 1e-6);
  vec3 Lc = L0 + Ld * clamp(-dot(L0, Ld) / len2, 0.0, 1.0);
  float d2 = dot(Lc, Lc) + rad * rad;
  vec3 r = reflect(-v, s.n);
  float rd = dot(r, Ld);
  vec3 Ls = L0 + Ld * clamp((dot(r, L0) * rd - dot(L0, Ld)) / max(len2 - rd * rd, 1e-4), 0.0, 1.0);
  float s2 = dot(Ls, Ls) + rad * rad;
  vec3 ld = Lc / sqrt(d2), ls = Ls / sqrt(s2);
  vec3 f0 = mix(vec3(0.04), s.albedo, s.metal);
  vec3 col2 = s.albedo * (1.0 - s.metal) / PI * max(dot(s.n, ld), 0.0) / d2;
  float NoL = dot(s.n, ls);
  if (NoL > 0.0){
    vec3 h = normalize(v + ls);
    float NoV = max(dot(s.n, v), 1e-4), NoH = saturate(dot(s.n, h)), VoH = saturate(dot(v, h));
    float wide = sqrt(saturate(s.rough * s.rough + rad / (2.2 * sqrt(s2)) + 0.012 * len2 / s2));
    float al = max(wide * wide, 0.003);
    col2 += D_GGX(NoH, al) * V_Smith(NoV, NoL, al) * F_Schlick(VoH, f0) * NoL / s2;
  }
  return col2 * col;
}
vec3 tpPoint(Surface s, vec3 p, vec3 v, vec3 lp, vec3 col, float rad){
  vec3 L = lp - p; float d2 = dot(L, L) + rad * rad;
  float wide = sqrt(saturate(s.rough * s.rough + rad / (2.2 * sqrt(d2))));
  vec3 f0 = mix(vec3(0.04), s.albedo, s.metal);
  return shadeGGX(s.n, v, normalize(L), s.albedo * (1.0 - s.metal), max(wide, 0.05), f0) * col / d2;
}
float tpSeg2(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float tpBar(float d, float r, float s){ return 1.0 - smoothstep(r - s, r + s, d); }
float tpRig(vec3 p, vec3 lp){
  float vis = 1.0;
  if (p.z < -8.86 && p.x < -3.0 && p.x > -12.5){
    float k = (-8.4 - p.z) / (lp.z - p.z);
    vec2 q = mix(p.xy, lp.xy, k);
    float s = 0.012 + 0.02 * k * length(lp - p);
    if (q.x > -9.6 && q.x < -4.3 && q.y < 4.8){
      float u = (q.x + 9.35) / 4.1;
      float along = step(0.0, u) * step(u, 1.0);
      float str = tpBar(abs(q.y - 3.5 * u + 0.02), 0.13, s) * along;
      float tread = tpBar(abs(q.y - (floor(u * 16.0) + 1.0) * 0.21875 + 0.02), 0.03, s) * along;
      float rail = max(tpBar(tpSeg2(q, vec2(-9.35, 1.0), vec2(-5.25, 4.5)), 0.028, s), tpBar(tpSeg2(q, vec2(-9.35, 0.52), vec2(-5.25, 4.02)), 0.022, s));
      rail = max(rail, tpBar(tpSeg2(q, vec2(-5.25, 4.5), vec2(-4.46, 4.5)), 0.028, s));
      for (int i = 0; i < 4; i++){
        float pu = i == 0 ? 0.02 : i == 1 ? 0.35 : i == 2 ? 0.68 : 1.0;
        float px = -9.35 + 4.1 * pu, py = 3.5 * pu;
        rail = max(rail, tpBar(tpSeg2(q, vec2(px, py - 0.05), vec2(px, py + 1.0)), 0.024, s));
      }
      float legs = max(tpBar(abs(q.x + 5.22), 0.045, s), tpBar(abs(q.x + 4.49), 0.045, s)) * step(q.y, 3.45);
      vis *= 1.0 - max(str, max(tread * 0.75, max(rail, legs)));
    }
  }
  if (p.z < -8.95 && p.x < -3.0 && p.x > -12.5){
    float k = (-8.9 - p.z) / (lp.z - p.z);
    vec2 q = mix(p.xy, lp.xy, k);
    float s = 0.01 + 0.02 * k * length(lp - p);
    float on = step(-11.0, q.x) * (1.0 - smoothstep(-4.45 - s, -4.45 + s, q.x));
    if (on > 0.0){
      float deck = tpBar(abs(q.y - 3.47), 0.07, s);
      float rails = max(tpBar(abs(q.y - 4.57), 0.026, s), tpBar(abs(q.y - 4.06), 0.026, s));
      float post = tpBar(abs(fract((q.x + 10.5) / 1.55 + 0.5) - 0.5) * 1.55, 0.028, s) * step(3.5, q.y) * step(q.y, 4.58);
      vis *= 1.0 - on * max(deck, max(rails, post));
    }
  }
  return vis;
}
vec3 tpLight(Surface s, vec3 p, vec3 v, vec3 ng){
  vec3 po = p + ng * 0.02;
  float outside = 1.0 - smoothstep(${(DOOR.z - 1.2).toFixed(2)}, ${(DOOR.z - 0.1).toFixed(2)}, p.z);
  float bay = step(p.x, -11.02) * step(-42.5, p.z) * step(p.z, 2.5) * step(p.y, 9.0);
  outside *= 1.0 - bay;
  float gate = tpDoorGate(p) * (1.0 - bay);
  vec3 col = vec3(0.0);
  if (gate > 0.001 && dot(s.n, uTpSun) > 0.0){
    float shade = p.z < ${(DOOR.z - 0.6).toFixed(2)} ? tpYardShadow(p, ng) : fxSunShadow(p, ng, 2.0);
    col += fxSunLight(s, v, uTpSun, uTpSunCol) * gate * shade * tpSunCut;
  }
  col += fxAmbient(s, v, mix(uAmbS, uAmbOutS, outside), mix(uAmbG, uAmbOutG, outside));
  float indoor = (1.0 - outside) * (1.0 - bay);
  float doorK = exp(-max(length(p - vec3(2.9, 2.5, ${DOOR.z.toFixed(1)})) - 2.0, 0.0) * 0.16);
  col += s.albedo * (1.0 - s.metal) * uDoorA * max(dot(s.n, normalize(vec3(0.12, 0.2, -1.0))) * 0.85 + 0.15, 0.0) * doorK * s.ao * (1.0 - bay);
  col += s.albedo * (1.0 - s.metal * 0.6) * vec3(0.05, 0.066, 0.12) * max(dot(s.n, vec3(0.35, 0.5, 0.79)), 0.0) * s.ao * indoor;
  col += s.albedo * (1.0 - s.metal * 0.4) * vec3(0.1, 0.084, 0.08) * saturate(0.6 - 0.6 * s.n.y) * sqrt(s.ao) * indoor;
  col += s.albedo * (1.0 - s.metal * 0.5) * vec3(0.05, 0.09, 0.18) * max(dot(s.n, normalize(vec3(0.72, 0.22, -0.62))), 0.0) * smoothstep(-2.5, -8.0, p.x) * s.ao * indoor;
  if (indoor > 0.001){
    col += tpPoint(s, p, v, vec3(-10.35, 2.95, -2.35), vec3(3.0, 1.85, 0.8) * (0.4 + 0.6 * uLampLvl), 0.3) * s.ao * indoor * tpSkirt(p, vec3(-10.35, 2.95, -2.35));
    col += tpPoint(s, p, v, vec3(-10.3, 4.05, -0.2), vec3(2.0, 2.8, 3.8) * (0.4 + 0.6 * uLampLvl), 0.6) * s.ao * indoor * tpSkirt(p, vec3(-10.3, 4.05, -0.2));
    col += tpPoint(s, p, v, vec3(7.4, 3.9, 4.4), vec3(4.2, 2.6, 1.25) * uLampLvl, 0.5) * s.ao * indoor * tpSkirt(p, vec3(7.4, 3.9, 4.4));
    col += tpPoint(s, p, v, vec3(5.5, 2.4, 4.5), vec3(1.8, 1.1, 0.55) * (0.35 + 0.65 * uLampLvl), 0.45) * s.ao * indoor * tpSkirt(p, vec3(5.5, 2.4, 4.5));
    col += tpPoint(s, p, v, vec3(-6.0, 4.2, 6.5), vec3(1.6, 2.5, 4.4), 1.2) * s.ao * indoor * tpSkirt(p, vec3(-6.0, 4.2, 6.5));
  }
  if (bay > 0.5){
    const vec3 bayL[${BAY_LAMPS.length}] = vec3[](${BAY_LAMPS.map((l) => `vec3(${l.map((x) => x.toFixed(2)).join(', ')})`).join(', ')});
    col += s.albedo * (1.0 - s.metal * 0.6) * mix(vec3(0.02, 0.022, 0.032), vec3(0.045, 0.055, 0.095), s.n.y * 0.5 + 0.5) * s.ao;
    for (int i = 0; i < ${BAY_LAMPS.length}; i++){
      vec3 d = bayL[i] - p; float len = length(d);
      float cone = smoothstep(0.12, 0.72, d.y / len);
      col += tpPoint(s, p, v, bayL[i], vec3(15.0, 10.3, 5.9) * (0.06 + 0.94 * cone), 0.22) * mix(1.0, s.ao, 0.6);
    }
  }
  for (int i = 0; i < 4; i++){
    vec3 L = uLampP[i].xyz - p; float len = length(L);
    float cone = smoothstep(uLampD[i].w, uLampD[i].w + 0.3, dot(-L / len, uLampD[i].xyz));
    if (cone <= 0.0) continue;
    col += tpPoint(s, p, v, uLampP[i].xyz, uLampC[i].rgb, uLampP[i].w) * cone * mix(1.0, s.ao, 0.6) * tpSkirt(p, uLampP[i].xyz);
  }
  float gap = uFoot.z - p.y;
  if (uFoot.w > 0.0 && gap > -0.02){
    gap = max(gap, 0.0);
    vec2 q = abs(p.xz) - uFoot.xy;
    float past = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    col *= 1.0 - 0.72 * uFoot.w * (1.0 - smoothstep(-0.12 - 0.5 * gap, 0.1 + 0.8 * gap, past)) * exp(-0.6 * gap);
  }
  if (uColI.r + uColI.g + uColI.b > 0.001){
    col += tpPoint(s, p, v, vec3(0.0, 0.72, 0.0), uColI * 0.24, 0.55) * tpOcclude(po, vec3(0.0, 0.72, 0.0), 0.5) * tpPlinth(p, vec3(0.0, 0.72, 0.0)) * tpWalls(p, vec3(0.0, 0.72, 0.0)) * tpRig(p, vec3(0.0, 0.72, 0.0)) * mix(1.0, s.ao, 0.5);
    col += tpPoint(s, p, v, vec3(0.0, 2.05, 0.0), uColI * 0.52, 0.55) * tpOcclude(po, vec3(0.0, 2.05, 0.0), 0.45) * tpPlinth(p, vec3(0.0, 2.05, 0.0)) * tpWalls(p, vec3(0.0, 2.05, 0.0)) * tpRig(p, vec3(0.0, 2.05, 0.0)) * mix(1.0, s.ao, 0.5);
    col += tpPoint(s, p, v, vec3(0.0, 3.3, 0.0), uColI * 0.42, 0.55) * (tpOwnCase || p.y > 3.55 || dot(p.xz, p.xz) > 64.0 ? 1.0 : tpOcclude(po, vec3(0.0, 3.3, 0.0), 0.45)) * tpWalls(p, vec3(0.0, 3.3, 0.0)) * tpRig(p, vec3(0.0, 3.3, 0.0)) * mix(1.0, s.ao, 0.5);
  }
  for (int i = 0; i < 16; i++){
    if (uPtC[i].r + uPtC[i].g + uPtC[i].b <= 0.0) continue;
    float vis = tpPlinth(p, uPtP[i].xyz) * tpWalls(p, uPtP[i].xyz);
    if ((uPtOccl & (1 << i)) != 0) vis *= tpOcclude(po, uPtP[i].xyz, uPtP[i].w * 0.5);
    col += tpPoint(s, p, v, uPtP[i].xyz, uPtC[i].rgb, uPtP[i].w) * vis * mix(1.0, s.ao, 0.5);
  }
  for (int i = 0; i < uSegN; i++){
    vec3 mid = 0.5 * (uSegA[i].xyz + uSegB[i].xyz);
    vec3 dm = mid - p; float d2 = dot(dm, dm), R2 = uSegB[i].w * uSegB[i].w;
    if (d2 >= R2) continue;
    float vis = tpPlinth(p, mid) * tpWalls(p, mid) * (1.0 - smoothstep(0.4 * R2, R2, d2));
    if (uSegC[i].a > 0.001) vis *= mix(1.0, tpOcclude(po, mid, 0.4), uSegC[i].a);
    col += tpLine(s, p, v, uSegA[i].xyz, uSegB[i].xyz, uSegC[i].rgb, uSegA[i].w) * vis * mix(1.0, s.ao, 0.5);
  }
  return col;
}
float tpGlow(vec3 ro, vec3 rd, float tmax, vec3 lp, float rad){
  vec3 q = lp - ro; float b = dot(q, rd);
  float h = sqrt(max(dot(q, q) - b * b, 0.0) + rad * rad);
  return (atan((tmax - b) / h) - atan(-b / h)) / h;
}
`;

  FX.glsl.tpMat = `
uniform highp sampler3D uArrive;
uniform float uBuildT;
float tpCell(ivec3 i){ return abs(texelFetch(uArrive, clamp(i, ivec3(0), textureSize(uArrive, 0) - 1), 0).r); }
float tpLeaving = 0.0;
float tpArrive(vec3 p, float mat){
  vec3 g = (p - vec3(${VG.min.join(', ')})) / ${VG.cell} - 0.5;
  g += (vec3(vnoise(p * 8.0), vnoise(p * 8.0 + 19.1), vnoise(p * 8.0 + 37.7)) - 0.5) * 2.2;
  ivec3 i = ivec3(floor(g));
  vec3 f = clamp((g - floor(g) - 0.5) * 1.7 + 0.5, 0.0, 1.0);
  float a = mix(mix(mix(tpCell(i), tpCell(i + ivec3(1, 0, 0)), f.x), mix(tpCell(i + ivec3(0, 1, 0)), tpCell(i + ivec3(1, 1, 0)), f.x), f.y),
    mix(mix(tpCell(i + ivec3(0, 0, 1)), tpCell(i + ivec3(1, 0, 1)), f.x), mix(tpCell(i + ivec3(0, 1, 1)), tpCell(i + ivec3(1, 1, 1)), f.x), f.y), f.z);
  int m = int(mat + 0.5);
  a += m == ${M.ARMOR} ? -0.035 * (1.0 - tpLeaving) : m == ${M.BRUSH} ? -0.02 * (1.0 - tpLeaving) : m == ${M.PANEL} ? 0.018 : m == ${M.EMIT} ? 0.03 : 0.0;
  if (tpLeaving > 0.5 && abs(p.x) > 0.78 && abs(p.z) > 0.48) a += 0.045;
  a += (vnoise(p * 17.0 + 3.0) - 0.5) * 0.05 + (vnoise(p * 47.0 + 11.0) - 0.5) * 0.02;
  return a;
}
float tpShardArrive2(vec3 p, float mat, out float border, out vec3 q2, out float j2){
  vec3 s = vec3(10.0, 29.0, 10.0), g = p * s;
  ivec3 b = ivec3(floor(g - 0.5));
  float f1 = 9.0, f2 = 9.0;
  vec3 c1 = g, h1 = vec3(0.5), c2 = g, h2 = vec3(0.5);
  for (int k = 0; k < 8; k++){
    ivec3 c = b + ivec3(k & 1, (k >> 1) & 1, k >> 2);
    vec3 h = hashI3(c + 71), q = vec3(c) + 0.5 + (h - 0.5) * 0.95;
    float d = dot(q - g, q - g);
    if (d < f1){ f2 = f1; c2 = c1; h2 = h1; f1 = d; c1 = q; h1 = h; } else if (d < f2){ f2 = d; c2 = q; h2 = h; }
  }
  border = sqrt(f2) - sqrt(f1);
  q2 = c2 / s; j2 = 0.022 * (h2.z - 0.5);
  return tpArrive(c1 / s, mat) + 0.022 * (h1.z - 0.5);
}
float tpShardArrive(vec3 p, float mat, out float border){
  vec3 q2; float j2;
  return tpShardArrive2(p, mat, border, q2, j2);
}
vec3 tpFront(float age, float k, vec3 p, float t){
  float a = max(age, 0.0) / k;
  if (a > 2.2) return vec3(0.0);
  float hot = exp(-a * a / 0.0036), warm = exp(-a / 0.11), ember = exp(-a / 0.2);
  float sput = smoothstep(0.28, 0.72, vnoise(p * 27.0 + vec3(0.0, t * 17.0, 0.0)) * 0.7 + 0.3 * vnoise(p * 71.0 - vec3(t * 23.0, 0.0, 0.0)));
  return vec3(0.6, 3.6, 7.4) * hot * (0.14 + 1.1 * sput) + vec3(0.03, 0.55, 1.05) * warm * (0.35 + 0.65 * sput) * (1.0 - hot)
    + vec3(0.26, 0.07, 0.006) * ember * (1.0 - warm);
}
`;

  FX.glsl.tpPath = `
vec3 tpFeed(vec3 L, vec3 p, vec3 n, float u, float h){
  float s = u * u * (3.0 - 2.0 * u), m = 1.0 - s;
  vec3 c1 = L + vec3(0.0, -0.55 - 0.45 * h, 0.0);
  vec3 c2 = p + n * (0.14 + 0.2 * h) + vec3(0.0, 0.2 + 0.22 * h, 0.0);
  vec3 q = m * m * m * L + 3.0 * m * m * s * c1 + 3.0 * m * s * s * c2 + s * s * s * p;
  float a = -(2.1 + 1.2 * (h - 0.5)) * pow(m, 1.6);
  q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
  return q;
}
vec3 tpDraw(vec3 p, vec3 L, vec3 n, float u, float h){
  float s = u * u * (0.55 + 0.45 * u), m = 1.0 - s;
  vec3 c1 = p + n * (0.14 + 0.22 * h) + vec3(0.0, 0.16 + 0.2 * h, 0.0);
  vec3 c2 = L + vec3(0.0, -0.55 - 0.35 * h, 0.0);
  vec3 q = m * m * m * p + 3.0 * m * m * s * c1 + 3.0 * m * s * s * c2 + s * s * s * L;
  float a = 4.0 * s * m * (0.55 + 0.75 * h);
  q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
  float pop = (1.0 - exp(-u * 5.0)) * (1.0 - s);
  q += (n * (0.09 + 0.16 * h) + vec3(0.0, 0.1 + 0.3 * h * h, 0.0) + vec3(0.0, 0.5, 0.0) * u * u) * pop;
  return q;
}
float tpDepart(float a){
  float want = clamp((${BT1.toFixed(4)} - a) / ${(BT1 - BT0).toFixed(4)}, 0.0, 1.0);
  float lo = 0.0, hi = 1.0;
  for (int i = 0; i < 14; i++){ float m = 0.5 * (lo + hi); if (0.45 * m + 0.55 * m * m * (3.0 - 2.0 * m) < want) lo = m; else hi = m; }
  return ${T.dis0.toFixed(4)} + ${(T.dis1 - T.dis0).toFixed(4)} * lo;
}
`;

  const CRATE_VS = `
#include <common>
#include <camera>
#include <tpPath>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec3 aLoc;
layout(location = 3) in vec3 aHalf;
layout(location = 4) in float aMat;
layout(location = 5) in float aInfo;
layout(location = 6) in vec4 aTile;
layout(location = 7) in vec4 aGo;
layout(location = 8) in vec3 aSize;
uniform mat4 uModel;
uniform float uT, uHeadY;
uniform float uSmear;
out vec3 vPos, vNrm, vObj, vObjN, vLoc;
flat out vec3 vHalf, vSize;
flat out float vMat, vInfo;
flat out vec4 vTile;
flat out vec2 vFly;
vec3 spin(vec3 v, vec3 k, float a){ float c = cos(a); return v * c + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - c); }
void main(){
  vec3 c = aTile.xyz, q0 = c / vec3(0.97, 0.6, 0.7), m = abs(q0);
  vec3 face = m.x > m.y && m.x > m.z ? vec3(sign(q0.x), 0.0, 0.0) : m.y > m.z ? vec3(0.0, sign(q0.y), 0.0) : vec3(0.0, 0.0, sign(q0.z));
  float h1 = aGo.y, h2 = aGo.z, h3 = fract(aGo.w * 3.3);
  vec3 L = vec3(clamp(floor((c.x + 0.8) / 0.32 + h2 * 1.2 - 0.1), 0.0, 5.0) * 0.32 - 0.8, uHeadY - 0.02, clamp(floor((c.z + 0.54) / 0.36 + h3), 0.0, 3.0) * 0.36 - 0.54);
  bool back = uT >= ${T.dis0.toFixed(3)};
  float dur = back ? min(0.34 + 0.2 * h1, max(0.16, ${(T.implode + 0.03).toFixed(3)} - aGo.x)) : 0.3 + 0.2 * h1;
  float u = back ? (uT - aGo.x) / dur : 1.0 + (uT - aTile.w) / dur;
  vec3 p = aPos, n = aNrm;
  bool show = u > (back ? 0.0 : 0.64) && u < 1.0;
  if (show){
    vec3 at = back ? tpDraw(c, L, face, u, h1) : tpFeed(L, c, face, u, h1);
    vec3 next = back ? tpDraw(c, L, face, u + 0.02, h1) : tpFeed(L, c, face, u + 0.02, h1);
    vec3 stray = (vec3(h2, h3, fract(h1 * 7.0)) - 0.5) * 0.26;
    at += stray * sin(3.14159 * u); next += stray * sin(3.14159 * min(u + 0.02, 1.0));
    vec3 vel = (next - at) / (0.02 * dur);
    float away = back ? u : 1.0 - u;
    float turn = back ? smoothstep(0.0, 0.3, u) : 1.0 - smoothstep(0.7, 0.99, u);
    vec3 ax = normalize(vec3(h1 - 0.5, h2 - 0.15, h3 - 0.5) + 1e-3);
    float ang = turn * ((h3 - 0.5) * 3.4 + (h2 - 0.5) * 7.0 * away);
    float yaw = turn * (fract(h1 * 13.7) - 0.5) * 3.8;
    vec3 up = vec3(0.0, 1.0, 0.0);
    float grow = back ? 1.0 : smoothstep(0.64, 0.9, u);
    vec3 q = spin(spin(aPos - c, ax, ang), up, yaw) * (back ? mix(1.0, 0.35, u * u) : mix(0.16, 1.0, smoothstep(0.12, 0.88, u))) * grow;
    float sp = length(vel);
    float light = back ? smoothstep(0.2, 0.75, u) : 1.0 - smoothstep(0.3, 0.8, u);
    if (sp > 1e-3){
      vec3 d = vel / sp;
      q += d * dot(q, d) * mix(clamp(sp * 0.02, 0.0, 0.08), clamp(sp * 0.06, 0.0, 0.3), light);
      q += d * sign(dot(q, d)) * min(0.6 * sp * uSmear, 0.05);
    }
    p = at + q;
    n = spin(spin(aNrm, ax, ang), up, yaw);
  }
  vec4 w = uModel * vec4(p, 1.0);
  vPos = w.xyz; vObj = aPos; vObjN = aNrm; vNrm = mat3(uModel) * n;
  vLoc = aLoc; vHalf = aHalf; vSize = aSize; vMat = aMat; vInfo = aInfo;
  vTile = aTile; vFly = vec2(u, back ? 1.0 : 0.0);
  gl_Position = show ? uViewProj * w : vec4(2.0, 2.0, 2.0, 1.0);
}`;

  const PIECE_FS = `
#include <common>
#include <camera>
#include <noise>
uniform float uClipY, uT;
uniform vec3 uTpSun;
in vec3 vPos, vNrm, vObj, vObjN, vLoc;
flat in vec3 vHalf, vSize;
flat in float vMat;
flat in vec4 vTile;
flat in vec2 vFly;
out vec4 o;
void main(){
  if (vPos.y < uClipY) discard;
  float u = vFly.x;
  bool back = vFly.y > 0.5;
  float gone = back ? smoothstep(0.3, 0.82, u) : 0.0;
  float px = length(fwidth(vObj));
  float nz = mix(vnoise(vObj * 17.0 + vTile.xyz * 17.0), 0.5, smoothstep(0.3, 0.65, px * 17.0));
  vec3 way = normalize(hash33(vTile.xyz * 31.0 + 5.0) - 0.5);
  float side = clamp(dot(vObj - vTile.xyz, way) / vHalf.x, -1.0, 1.0);
  float cut = 0.66 + 0.5 * side + 0.28 * (nz - 0.5) - gone * 1.34;
  float cutW = fwidth(cut);
  if (cut < 0.0) discard;
  float rim = gone > 0.002 ? exp(-cut / max(0.04, cutW)) * min(1.0, 0.08 / max(cutW, 1e-4)) : 0.0;
  vec3 n = normalize(vNrm), v = normalize(uCamPos - vPos);
  float dk = 1.0 - smoothstep(0.15, 0.45, px * 26.0);
  n = normalize(n + 0.42 * dk * (vec3(vnoise(vObj * 26.0), vnoise(vObj * 26.0 + 7.1), vnoise(vObj * 26.0 + 13.3)) - 0.5));
  if (dot(n, v) < 0.0) n = -n;
  vec3 dn = fwidth(n);
  float turnPx = dot(dn, dn);
  int kind = int(vLoc.y + 0.5), m = int(vMat + 0.5);
  vec3 alb; float gloss, metal;
  if (kind == 0){
    alb = m == ${M.CRATE} ? vec3(0.52, 0.118, 0.009) * (0.78 + 0.36 * vnoise(vObj * 13.0 + 4.0)) : m == ${M.PANEL} ? vec3(0.12, 0.128, 0.145) : vec3(0.1, 0.112, 0.136);
    float chip = smoothstep(0.8, 0.96, vLoc.x + 0.7 * (vnoise(vObj * 31.0) - 0.5) * (1.0 - smoothstep(0.3, 0.65, px * 31.0)));
    float scratch = smoothstep(0.76, 0.86, vnoise(vec3(dot(vObj, vec3(0.8, 0.6, 0.1)) * 140.0, dot(vObj, vec3(-0.6, 0.8, 0.2)) * 9.0, vObj.z * 70.0)))
      * (1.0 - smoothstep(0.3, 0.8, px * 140.0));
    chip = max(chip, 0.75 * scratch);
    metal = m == ${M.CRATE} ? chip * 0.8 : 0.55;
    if (m == ${M.CRATE}) alb = mix(alb, vec3(0.13, 0.135, 0.15), chip);
    gloss = 40.0;
  } else if (kind == 2){
    alb = vec3(0.09, 0.092, 0.098) * (0.75 + 0.5 * mix(vnoise(vObj * 23.0), 0.5, smoothstep(0.3, 0.65, px * 23.0)));
    alb = mix(alb, vec3(0.17, 0.165, 0.155), smoothstep(0.58, 0.8, vnoise(vec3(vObj.x * 55.0, vObj.y * 11.0, vObj.z * 34.0) + 2.0)) * (1.0 - smoothstep(0.3, 0.8, px * 55.0)) * 0.85);
    metal = 0.12; gloss = 12.0;
  } else {
    alb = vec3(0.066, 0.07, 0.082) + vec3(0.1) * mix(smoothstep(0.6, 0.88, vnoise(vObj * 60.0)), 0.16, smoothstep(0.12, 0.36, px * 60.0));
    metal = 0.45; gloss = 16.0;
  }
  alb *= (0.8 + 0.4 * mix(vnoise(vObj * 19.0), 0.5, smoothstep(0.3, 0.65, px * 19.0))) * (1.0 - 0.45 * dk * smoothstep(0.5, 0.8, vnoise(vObj * vec3(38.0, 9.0, 38.0) + 3.0)));
  if (kind != 1){
    vec3 rel = vObj - vTile.xyz;
    float ru = dot(rel, way), rv = dot(rel, normalize(cross(way, normalize(vObjN) + 1e-3)));
    float lod = 1.0 - smoothstep(0.4, 0.9, px * 90.0);
    float ribK = exp(-sq((ru - 0.01) / 0.007)) - 1.2 * exp(-sq((ru + 0.006) / 0.007));
    alb *= max(0.0, 1.0 + 0.6 * ribK * lod);
    float stud = smoothstep(0.009, 0.006, length(vec2(ru - 0.032, (fract(rv / 0.04 + 0.5) - 0.5) * 0.04)));
    alb = mix(alb, vec3(0.045, 0.05, 0.062), stud * lod);
  }
  vec3 Lc = normalize(vec3(-vPos.x * 0.8, 1.2, -vPos.z * 0.8));
  vec3 Lk = normalize(vec3(0.75, 3.32, 1.75) - vPos);
  vec3 lit = alb * (vec3(0.14, 0.17, 0.24) + vec3(0.55, 1.0, 1.3) * max(dot(n, Lc), 0.0) + vec3(1.2, 1.08, 0.98) * max(dot(n, Lk), 0.0)
    + vec3(1.6, 0.76, 0.34) * max(dot(n, uTpSun), 0.0));
  vec3 F0 = mix(vec3(0.04), alb * 2.0 + 0.1, metal);
  gloss /= 1.0 + gloss * min(turnPx, 0.2);
  lit += F0 * (vec3(0.7, 1.45, 1.9) * pow(max(dot(n, normalize(Lc + v)), 0.0), gloss) + vec3(0.9, 0.86, 0.8) * pow(max(dot(n, normalize(Lk + v)), 0.0), gloss)
    + vec3(1.8, 0.9, 0.4) * pow(max(dot(n, normalize(uTpSun + v)), 0.0), gloss) * step(0.0, dot(n, uTpSun))) * (gloss + 8.0) / 44.0;
  vec3 rf = reflect(-v, n);
  vec3 env = mix(vec3(0.05, 0.05, 0.062), vec3(0.11, 0.21, 0.34), smoothstep(-0.35, 0.55, rf.y))
    + vec3(0.3, 0.85, 1.25) * pow(max(dot(rf, Lc), 0.0), 7.0) + vec3(1.3, 0.62, 0.26) * pow(max(dot(rf, uTpSun), 0.0), 5.0);
  lit += F0 * env * (0.35 + 0.9 * metal) * (0.65 + 1.3 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0));
  float top = max(lit.r, max(lit.g, lit.b));
  if (top > 0.7) lit *= (0.7 + (top - 0.7) / (1.0 + 2.0 * (top - 0.7))) / top;
  float fresh = back ? 1.0 - smoothstep(0.0, 0.22, u) : smoothstep(0.7, 1.0, u);
  float spot = mix(smoothstep(0.55, 0.82, vnoise(vObj * 27.0 + vec3(0.0, uT * 6.0, 0.0))), 0.17, smoothstep(0.3, 0.65, px * 27.0));
  float hotK = (kind == 1 ? 0.4 : 0.08) * spot * (0.12 + 0.88 * fresh);
  float born = back ? 1.0 - smoothstep(0.02, 0.22, u) : 0.4 * smoothstep(0.86, 0.99, u);
  float lip = kind == 1 ? 0.04 + 0.35 * spot : 0.45 * smoothstep(0.92, 0.99, vLoc.x) * (0.3 + 0.7 * spot);
  vec3 heat = mix(vec3(1.5, 0.36, 0.035), back ? vec3(2.6, 1.25, 0.45) : vec3(1.3, 3.4, 5.4), born * born * born * born) * lip * born * (0.55 + 0.45 * spot) * (back ? 0.6 : 1.0);
  float raw = back ? 0.0 : 1.0 - smoothstep(0.76, 0.98, u);
  float edgeLip = kind == 1 ? 0.55 : smoothstep(0.6, 1.0, vLoc.x);
  lit = lit * (1.0 - 0.35 * raw) + vec3(0.03, 0.5, 1.1) * edgeLip * (0.25 + 0.9 * spot) * raw * 0.6;
  lit += vec3(0.02, 0.11, 0.18) * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.0) + vec3(0.08, 0.5, 0.85) * smoothstep(0.86, 1.0, vLoc.x) * (kind == 1 ? 0.0 : back ? 0.03 : 0.14);
  o = vec4(lit + vec3(0.08, 0.85, 1.5) * (rim * 1.4 + hotK) + heat, 1.0);
}`;

  const MESH_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec3 aLoc;
layout(location = 3) in vec3 aHalf;
layout(location = 4) in float aMat;
layout(location = 5) in float aInfo;
uniform mat4 uModel;
out vec3 vPos, vNrm, vObj, vObjN, vLoc;
flat out vec3 vHalf;
flat out float vMat, vInfo;
flat out vec4 vTile;
flat out vec2 vFly;
void main(){
  vec4 w = uModel * vec4(aPos, 1.0);
  vPos = w.xyz; vObj = aPos; vObjN = aNrm; vNrm = mat3(uModel) * aNrm;
  vLoc = aLoc; vHalf = aHalf; vMat = aMat; vInfo = aInfo;
  vTile = vec4(0.0); vFly = vec2(1.0, 0.0);
  gl_Position = uViewProj * w;
}`;

  const MATTER_VS = `
#include <common>
#include <camera>
#include <noise>
#include <tpMat>
#include <tpPath>
layout(location = 0) in vec4 aP;
layout(location = 1) in vec4 aN;
layout(location = 2) in vec4 aS;
uniform mat4 uModel;
uniform float uT, uHeadY, uShutter, uPixelScale, uGain, uGather;
uniform vec4 uRopeA[9], uRopeB[9], uRopeC[9], uRopeD[9];
out vec2 vLocal;
flat out float vLen, vRad, vDist;
flat out vec3 vCol;
vec3 tpRope(vec3 p, int k, float u, vec3 j){
  vec3 A = uRopeA[k].xyz, B = uRopeB[k].xyz, C = uRopeC[k].xyz, D = uRopeD[k].xyz;
  if (u < 0.3){
    float v = u / 0.3;
    v = v * v * (2.0 - v);
    vec3 q = mix(p, A + j * 0.1, v);
    q.y += 0.5 * v * (1.0 - v) * (0.1 + j.x * j.x);
    return q;
  }
  float w = (u - 0.3) / 0.7, s = w * (0.45 + 0.55 * w), m = 1.0 - s;
  vec3 q = m * m * m * A + 3.0 * m * m * s * B + 3.0 * m * s * s * C + s * s * s * D;
  float tw = s * (2.0 - s) * 2.3 + s * 1.15 * (uT - ${T.recall.toFixed(3)}), cs = cos(tw), sn = sin(tw);
  q.xz = mat2(cs, sn, -sn, cs) * q.xz * (1.0 - 0.42 * smoothstep(0.0, 1.0, s));
  q.xz *= 1.0 - 0.84 * uGather * smoothstep(0.0, 0.25, s);
  float fk = float(k);
  vec2 wob = vec2(vnoise(vec3(s * 7.0 - uT * 2.6, fk * 3.1, j.x * 1.7)), vnoise(vec3(s * 7.0 - uT * 2.6, fk * 5.7 + 4.0, j.z * 1.7))) - 0.5;
  q.xz += wob * 0.28 * smoothstep(0.0, 0.2, s) * (1.0 - smoothstep(0.82, 1.0, s));
  vec3 g = q * 1.7 - vec3(0.0, uT * 1.4, 0.0);
  vec3 eddy = vec3(vnoise(g), vnoise(g + 17.3), vnoise(g + 31.9)) - 0.5;
  float open_ = smoothstep(0.0, 0.3, s) * (1.0 - 0.75 * smoothstep(0.75, 1.0, s));
  return q + (eddy * 0.36 + j * vec3(0.34, 0.5, 0.34)) * open_ + j * 0.08;
}
vec3 tpFall(vec3 L, vec3 p, vec3 n, float u, float h){
  float s = u * u * (3.0 - 2.0 * u), m = 1.0 - s;
  vec3 c1 = L + vec3(0.0, -0.55 - 0.45 * h, 0.0), c2 = p + n * (0.14 + 0.2 * h) + vec3(0.0, 0.2 + 0.22 * h, 0.0);
  vec3 q = m * m * m * L + 3.0 * m * m * s * c1 + 3.0 * m * s * s * c2 + s * s * s * p;
  float a = -(0.75 + 0.6 * (h - 0.5)) * pow(m, 1.6);
  q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
  return q;
}
void main(){
  vec3 p = aP.xyz, n = aN.xyz;
  float h1 = aN.w, h2 = aS.x, h3 = aS.y, h4 = aS.z;
  int li = int(aS.w + 0.5);
  vec3 L = vec3(-0.8 + 0.32 * float(li % 6) + (h2 - 0.5) * 0.025, uHeadY - 0.02, -0.54 + 0.36 * float(li / 6) + (h3 - 0.5) * 0.025);
  float lane = fract(hash11(float(li) * 7.31 + 0.7) + (h4 - 0.5) * 0.12);
  vec3 a = vec3(0.0), b = vec3(0.0);
  float bright = 0.0, white = 0.0, thick = 1.0;
  bool world = false;
  float cellEdge;
  float at = tpShardArrive(p, aP.w, cellEdge);
  if (uT < ${T.dis0.toFixed(3)}){
    float dur = 0.34 + 0.34 * h1;
    float u = 1.0 + (uT - at) / dur;
    if (u > 0.0 && u < 1.0){
      float u0 = max(u - uShutter / dur, 0.0);
      a = tpFall(L, p, n, u, lane);
      b = tpFall(L, p, n, u0, lane);
      vec3 qa = a * 2.9 + vec3(0.0, uT * 1.7, 0.0), qb = b * 2.9 + vec3(0.0, uT * 1.7, 0.0);
      vec3 ea = vec3(vnoise(qa), vnoise(qa + 17.3), vnoise(qa + 31.9)) - 0.5, eb = vec3(vnoise(qb), vnoise(qb + 17.3), vnoise(qb + 31.9)) - 0.5;
      a += ea * 0.16 * sin(3.14159 * u);
      b += eb * 0.16 * sin(3.14159 * u0);
      vec3 sp2 = p * 4.0 - vec3(uT * 2.1, 0.0, 0.0);
      vec3 eddy = vec3(vnoise(sp2), vnoise(sp2 + 5.1), vnoise(sp2 + 9.7)) - 0.5;
      a += eddy * 0.13 * sin(3.14159 * u);
      b += eddy * 0.13 * sin(3.14159 * u0);
      float burst = smoothstep(0.4, 0.7, vnoise(vec3(float(li) * 3.7, (at - dur) * 5.0, 0.5)));
      float clump = smoothstep(0.5, 0.78, vnoise(vec3(float(li) * 5.3 + 2.0, (at - dur) * 14.0, 1.5)));
      bright = smoothstep(0.0, 0.15, u) * ((0.012 + 0.07 * burst + 0.42 * clump * (0.35 + 0.65 * burst)) * mix(0.26, 1.0, smoothstep(0.55, 0.92, u)) + (0.4 + 0.25 * burst) * smoothstep(0.76, 1.0, u));
      white = 0.3 * smoothstep(0.85, 1.0, u) + 0.12 * clump * burst;
      thick = 1.0 + 1.3 * step(0.9, h2) * clump;
    } else if (u >= 1.0 && h2 < 0.14){
      float s = uT - at, life = 0.12 + 0.22 * h3, s0 = max(s - uShutter, 0.0);
      if (s < life){
        vec3 v = n * (0.2 + 0.55 * h4) + vec3((h3 - 0.5) * 0.7, 0.1 + 0.45 * h1, (h1 - 0.5) * 0.7);
        a = p + v * s - vec3(0.0, 2.8 * s * s, 0.0);
        b = p + v * s0 - vec3(0.0, 2.8 * s0 * s0, 0.0);
        bright = (1.0 - s / life) * 0.9;
      }
    }
  } else {
    float td = tpDepart(at);
    float dur = min(0.34 + 0.24 * h1, max(0.15, ${(T.implode + 0.04).toFixed(3)} - td));
    float u = (uT - td) / dur;
    if (u > 0.0 && u < 1.0){
      vec3 pw = (uModel * vec4(p, 1.0)).xyz, cell = floor(p * 5.5);
      int k = 0;
      float best = 1e9;
      for (int i = 0; i < 9; i++){
        float d = length(pw.xz - 1.15 * uRopeD[i].xz) - 0.45 * uRopeA[i].w + 0.7 * hash13(cell + float(i) * 7.31);
        if (d < best){ best = d; k = i; }
      }
      vec3 j = vec3(fract(h2 * 61.7), h3, h4) - 0.5;
      a = tpRope(pw, k, u, j);
      b = tpRope(pw, k, max(u - uShutter / dur, 0.0), j);
      world = true;
      float near_ = 0.12 + 0.88 * smoothstep(-0.25, 0.7, dot(a.xz, uCamPos.xz) / max(length(a.xz) * length(uCamPos.xz), 1e-3));
      float knot = smoothstep(0.45, 0.75, vnoise(vec3(float(k) * 4.1 + 0.3, td * 13.0, 0.5)));
      bright = h2 < 0.83 ? 0.0 : (0.42 - 0.23 * smoothstep(0.0, 0.35, u)) * (1.0 - smoothstep(0.82, 1.0, u)) * (0.15 + 1.4 * knot) * near_;
      white = 0.55 * (1.0 - smoothstep(0.0, 0.05, u)) + 0.3 * knot * step(0.9, h2);
      thick = 1.0 + 1.5 * step(0.92, h2) * knot;
    } else if (u <= 0.0 && u > -0.25 && h2 > 0.93){
      a = p + n * 0.006; b = a; bright = 0.6 * (1.0 + u / 0.25) * step(0.5, fract(uT * 23.0 + h3 * 7.0));
      white = 1.0;
    }
  }
  if (bright <= 0.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 tint = mix(vec3(0.07, 0.72, 1.35), vec3(1.2, 1.8, 2.2), max(white, step(0.975, h3)));
  float lu = uT < ${T.dis0.toFixed(3)} ? clamp(1.0 + (uT - at) / (0.34 + 0.34 * h1), 0.0, 1.0) : clamp((uT - tpDepart(at)) / 0.4, 0.0, 1.0);
  float matter = uT < ${T.dis0.toFixed(3)} ? smoothstep(0.72, 0.97, lu) : 1.0 - smoothstep(0.05, 0.5, lu);
  tint = mix(tint, int(aP.w + 0.5) == ${M.CRATE} ? vec3(2.4, 0.85, 0.08) : vec3(0.45, 0.62, 0.85), matter * step(h3, 0.975));
  vec4 wa = world ? vec4(a, 1.0) : uModel * vec4(a, 1.0), wb = world ? vec4(b, 1.0) : uModel * vec4(b, 1.0);
  vec4 ca = uViewProj * wa, cb = uViewProj * wb;
  if (ca.w < 0.05 || cb.w < 0.05){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = (ca.xy / ca.w * 0.5 + 0.5) * uViewport, sb = (cb.xy / cb.w * 0.5 + 0.5) * uViewport;
  float r = (0.0015 + 0.0022 * h2 * h2) * thick * uPixelScale / ca.w, energy = 1.0;
  if (r < 0.62){ energy = r / 0.62; r = 0.62; }
  vec2 d = sa - sb;
  float len = length(d);
  vec2 ax = len > 1e-3 ? d / len : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
  energy *= clamp((2.0 * r + 5.0) / (len + 2.0 * r + 2.0), 0.3, 1.0);
  float ext = r * 2.2 + 1.0;
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec2 local = vec2(mix(-ext, len + ext, corner.x), mix(-ext, ext, corner.y));
  vec2 q = sb + ax * local.x + ay * local.y;
  vLocal = local; vLen = len; vRad = r; vDist = length(wa.xyz - uCamPos);
  vCol = tint * bright * energy * uGain * (0.35 + 1.4 * h1 * h1);
  gl_Position = vec4((q / uViewport * 2.0 - 1.0) * ca.w, ca.z, ca.w);
}`;
  const MATTER_FS = `
#include <common>
#include <camera>
#include <scenedepth>
in vec2 vLocal;
flat in float vLen, vRad, vDist;
flat in vec3 vCol;
out vec4 o;
void main(){
  float h = clamp(vLocal.x / max(vLen, 1e-3), 0.0, 1.0);
  float d = length(vec2(vLocal.x - h * vLen, vLocal.y));
  float k = exp(-sq(d * 1.265 / vRad)) * mix(0.55, 1.0, h);
  if (k < 0.004) discard;
  float sd = sceneDistance(gl_FragCoord.xy / uViewport);
  o = vec4(vCol * k * smoothstep(-0.012, 0.012, sd - vDist), 0.0);
}`;

  const HOLO_FS = `
#include <common>
#include <camera>
#include <scenedepth>
#include <noise>
uniform float uReach, uScanX, uHold, uT;
in vec3 vPos, vNrm, vObj, vObjN, vLoc;
flat in vec3 vHalf;
out vec4 o;
void main(){
  float rag = vnoise(vec3(vObj.yz * 23.0, uT * 7.0)) - 0.5;
  float d = uReach + 0.02 * rag - vObj.x;
  float ds = vObj.x - uScanX + 0.015 * rag;
  if (d < -0.012 && abs(ds) > 0.06) discard;
  if (length(vPos - uCamPos) > sceneDistance(gl_FragCoord.xy / uViewport) + 0.02) discard;
  vec3 n = normalize(vNrm), v = normalize(uCamPos - vPos);
  float slab = exp(-sq(ds / 0.02));
  float after = smoothstep(0.015, 0.05, d) * (0.07 + 0.93 * exp(-abs(ds) * 4.5));
  float pts = 0.0;
  for (int k = 0; k < 2; k++){
    vec3 g = (vObj + vec3(0.0071, 0.0093, 0.0057) * float(k)) * (k == 0 ? 41.0 : 67.0), cell = floor(g);
    vec3 j = fract(g) - 0.5 - (hash33(cell + float(k) * 19.0) - 0.5) * 0.72;
    j -= n * dot(j, n);
    float pw = length(fwidth(g)), r = 0.07 + 0.26 * pw, h = hash13(cell + 3.0 + float(k) * 7.0);
    pts += exp(-dot(j, j) / (r * r)) * step(0.76, h) * (0.25 + 1.75 * sq(fract(h * 37.0)));
  }
  float facing = 0.3 + 0.7 * abs(dot(n, v));
  float shade = 0.35 + 0.65 * vnoise(vObj * vec3(19.0, 41.0, 19.0) - vec3(0.0, uT * 2.0, 0.0));
  float band = 0.55 + 0.45 * vnoise2(vec2(vObj.y * 37.0, uT * 9.0));
  float gy = vObj.y * 27.0, line = exp(-sq((fract(gy) - 0.5) / 0.17));
  pts *= 0.22 + 2.1 * mix(line, 0.3, smoothstep(0.3, 0.6, fwidth(gy)));
  float fwl = fwidth(gy) + 1e-4;
  float contour = (1.0 - smoothstep(0.04, 0.04 + 1.4 * fwl, abs(fract(gy) - 0.5)))
    * smoothstep(0.34, 0.62, vnoise(vec3((vObj.x + vObj.z) * 7.0, floor(gy) * 3.7, uT * 4.0))) * (1.0 - smoothstep(0.3, 0.6, fwl));
  vec3 q3 = max(vHalf - abs(vLoc), 0.0);
  float e2 = q3.x + q3.y + q3.z - min(q3.x, min(q3.y, q3.z)) - max(q3.x, max(q3.y, q3.z));
  float wire = (1.0 - smoothstep(0.0, 1.5 * fwidth(e2) + 0.001, e2 - 0.0015)) * (0.55 + 0.45 * vnoise(vObj * 9.0 + vec3(0.0, uT * 3.0, 0.0)));
  o = vec4(vec3(0.03, 0.5, 0.86) * (slab * 0.09 * shade * band * facing + after * (0.002 + 0.085 * pts * shade)) * uHold, 0.0);
}`;

  const DEPTH_FS = `
void main(){}`;
  const CRATE_DEPTH_FS = `
#include <common>
#include <noise>
#include <tpMat>
in vec3 vObj;
flat in float vMat;
uniform float uT;
void main(){ float edge; tpLeaving = step(${(T.dis0 - 0.1).toFixed(3)}, uT); if (uBuildT - tpShardArrive(vObj, vMat, edge) < 0.0) discard; }`;
  const MESH_FS = `
#include <tpLight>
#include <noise>
#include <tpMat>
uniform mat4 uModel;
uniform float uT;
uniform vec4 uEm[20];
uniform float uFrost, uClipY, uPulse, uStripFill, uLockAge, uDeckFrost, uLensSeq, uFrac, uResid;
uniform float uWrap, uGlowS, uEdgeK;
uniform vec4 uMarks[10];
uniform vec2 uCaseAO;
uniform float uLift;
uniform vec2 uScan;
uniform int uDissolve;
in vec3 vPos, vNrm, vObj, vObjN, vLoc;
flat in vec3 vHalf;
flat in float vMat, vInfo;
out vec4 o;

float edgeDist(vec3 l, vec3 h){
  vec3 d = h - abs(l);
  return d.x + d.y + d.z - min(d.x, min(d.y, d.z)) - max(d.x, max(d.y, d.z));
}
float tpSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float tpBar(vec2 p, vec2 a, vec2 b){ return tpSeg(p, a, b) - 0.075; }
float tpArcBar(vec2 p, vec2 c, float r, float a0, float a1){
  vec2 q = p - c;
  float am = 0.5 * (a0 + a1), ha = 0.5 * (a1 - a0);
  float da = mod(atan(q.y, q.x) - am + 3.14159265, 6.2831853) - 3.14159265;
  if (abs(da) <= ha) return abs(length(q) - r) - 0.075;
  return min(length(q - r * vec2(cos(a0), sin(a0))), length(q - r * vec2(cos(a1), sin(a1)))) - 0.075;
}
float tp0(vec2 p){
  vec2 q = abs(p) - vec2(0.23, 0.5) + 0.2;
  float r = abs(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.2) - 0.08;
  return max(r, 0.035 - abs(p.x));
}
float tp1(vec2 p){
  float r = min(tpBar(p, vec2(0.06, 0.52), vec2(0.06, -0.52)), tpBar(p, vec2(0.06, 0.52), vec2(-0.17, 0.3)));
  return min(r, tpBar(p, vec2(-0.17, -0.52), vec2(0.27, -0.52)));
}
float tp2(vec2 p){
  float r = tpArcBar(p, vec2(0.0, 0.28), 0.24, -0.5, 2.85);
  r = min(r, tpBar(p, vec2(0.21, 0.165), vec2(-0.23, -0.52)));
  return min(r, tpBar(p, vec2(-0.23, -0.52), vec2(0.26, -0.52)));
}
float tp4(vec2 p){
  float r = min(tpBar(p, vec2(0.13, 0.52), vec2(-0.27, -0.16)), tpBar(p, vec2(-0.27, -0.16), vec2(0.28, -0.16)));
  float stem = max(tpBar(p, vec2(0.13, 0.52), vec2(0.13, -0.52)), -max(abs(p.x - 0.13) - 0.1, abs(p.y + 0.05) - 0.03));
  return min(r, stem);
}
float tp5(vec2 p){
  float r = min(tpBar(p, vec2(0.23, 0.52), vec2(-0.2, 0.52)), tpBar(p, vec2(-0.2, 0.52), vec2(-0.2, 0.04)));
  return min(r, tpArcBar(p, vec2(-0.02, -0.21), 0.27, -2.44, 2.27));
}
float tpDigit(vec2 p, int d){
  if (d == 0) return tp0(p);
  if (d == 1) return tp1(p);
  if (d == 2) return tp2(p);
  if (d == 4) return tp4(p);
  if (d == 5) return tp5(p);
  const int bits[10] = int[10](63, 6, 91, 79, 102, 109, 125, 7, 127, 111);
  int b = bits[d];
  float r = 1e3;
  if ((b & 1) != 0) r = min(r, tpSeg(p, vec2(-0.2, 0.52), vec2(0.2, 0.52)));
  if ((b & 2) != 0) r = min(r, tpSeg(p, vec2(0.28, 0.43), vec2(0.28, 0.08)));
  if ((b & 4) != 0) r = min(r, tpSeg(p, vec2(0.28, -0.08), vec2(0.28, -0.43)));
  if ((b & 8) != 0) r = min(r, tpSeg(p, vec2(-0.2, -0.52), vec2(0.2, -0.52)));
  if ((b & 16) != 0) r = min(r, tpSeg(p, vec2(-0.28, -0.08), vec2(-0.28, -0.43)));
  if ((b & 32) != 0) r = min(r, tpSeg(p, vec2(-0.28, 0.43), vec2(-0.28, 0.08)));
  if ((b & 64) != 0) r = min(r, tpSeg(p, vec2(-0.17, 0.0), vec2(0.17, 0.0)));
  return r - 0.075;
}
float tpNumber(vec2 p, int a, int b){
  if (abs(p.y) > 0.8 || abs(p.x) > 1.0) return 1e3;
  return min(tpDigit(p + vec2(0.43, 0.0), a), tpDigit(p - vec2(0.43, 0.0), b));
}
float digit7(vec2 q){
  float top = sdBox(vec3(q - vec2(0.0, 0.85), 0.0), vec3(0.55, 0.14, 1.0));
  vec2 a = vec2(0.42, 0.8), b = vec2(-0.16, -0.96), pa = q - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return min(top, length(pa - ba * h) - 0.14);
}
struct Paint { vec3 col; float rough; float wear; };
void tpPaint(inout Surface s, vec3 col, float rough, float metalRough, float wear, vec3 obj, Surface rs){
  float ed = edgeDist(vLoc, vHalf);
  float n = gnoise(obj * 14.0) * 0.55 + gnoise(obj * 47.0) * 0.35;
  float thin = smoothstep(0.012, 0.075, min(vHalf.x, min(vHalf.y, vHalf.z)));
  float band = 0.22 + 0.78 * thin;
  float chip = smoothstep(0.011 * band, 0.0015 * band, ed + (n * 0.02 - 0.004) * band) * step(0.001, wear) * (0.35 + 0.65 * thin);
  chip *= smoothstep(-0.12, 0.3, gnoise(obj * 2.3 + 23.0) + 0.45 * gnoise(obj * 7.9 + 5.0));
  float spot = smoothstep(0.62 - 0.12 * wear, 0.69 - 0.12 * wear, gnoise(obj * 4.3 + 11.0) * 0.9 + 0.45 * gnoise(obj * 19.0)) * wear;
  spot *= 1.0 - smoothstep(0.02, 0.09, ed);
  float sc = smoothstep(0.82, 0.9, vnoise2(vec2(obj.x * 3.0 + obj.z * 2.0, obj.y * 90.0))) * smoothstep(0.45, 0.75, vnoise(obj * 5.0)) * wear;
  if (uDissolve == 1){
    float fine = gnoise(obj * 63.0) * 0.5 + gnoise(obj * 131.0) * 0.3;
    chip *= smoothstep(-0.06, 0.3, gnoise(obj * 5.1 + 5.0) + 0.5 * gnoise(obj * 13.0) + 0.3 * fine);
    chip *= smoothstep(-0.5, 0.1, fine + 0.6 * gnoise(obj * 29.0));
    spot *= smoothstep(-0.2, 0.25, fine + gnoise(obj * 27.0) * 0.7);
  }
  float k = saturate(max(chip * min(wear * 1.5, 1.0), spot));
  float tone = 0.86 + 0.28 * vnoise(obj * 2.3 + 4.0);
  vec3 bare = mix(vec3(0.28, 0.27, 0.26), rs.albedo * 1.4, smoothstep(0.0, 0.4, gnoise(obj * 6.0 + 2.0)));
  float core = uDissolve == 1 ? smoothstep(0.55, 0.95, k) : k;
  vec3 under = uDissolve == 1 ? mix(vec3(0.075, 0.042, 0.028), bare * 0.75, core) : bare;
  float cover = uDissolve == 1 ? smoothstep(0.05, 0.4, k) : k;
  s.albedo = mix(col * tone * (0.82 + 0.36 * rs.height), under, cover);
  s.albedo = mix(s.albedo, s.albedo * 1.7 + 0.02, sc * 0.6);
  s.rough = mix(rough + (vnoise(obj * 9.0) - 0.5) * 0.18, uDissolve == 1 ? mix(0.72, metalRough + 0.08, core) : metalRough, cover);
  s.metal = core * (uDissolve == 1 ? 0.8 : 0.9);
}

float frostIce(vec3 p, float cover){
  if (cover <= 0.0) return 0.0;
  float n1 = pow(1.0 - abs(gnoise(p * 38.0)), 6.0), n2 = pow(1.0 - abs(gnoise(p.zxy * 27.0 + 13.0)), 6.0);
  float needle = mix(max(n1, n2 * 0.85), 0.24, smoothstep(0.12, 0.45, length(fwidth(p)) * 27.0));
  return saturate(cover * (0.18 + 1.15 * needle) + smoothstep(0.75, 1.0, cover) * 0.3);
}
void material(int m, inout Surface s, inout vec3 emis, vec3 ng, vec3 obj, vec3 dpx, vec3 dpy){
  float id = vInfo;
  vec3 off = vec3(id * 13.7, id * 7.3, id * 3.9);
  Surface rs = fxTriplanar(MAT_RUST, obj + off, ng, 1.0, dpx, dpy);
  s = Surface(vec3(0.1), ng, 0.5, 0.6, 1.0, 0.0);
  s.n = normalize(mix(ng, rs.n, 0.22));
  if (m == ${M.STEEL}){
    tpPaint(s, vec3(0.052, 0.058, 0.068), 0.5, 0.34, 0.75, obj + off, rs);
    float rust = smoothstep(0.28, 0.52, gnoise(obj * 1.3) + 0.35 * gnoise(obj * 5.0));
    s.albedo = mix(s.albedo, rs.albedo * 0.7, rust * 0.6);
    s.rough = mix(s.rough, 0.85, rust * 0.6);
    if (abs(id - 0.15) < 0.004){
      float flake = smoothstep(-0.1, 0.35, gnoise(vPos * vec3(9.0, 3.5, 9.0)) + 0.6 * gnoise(vPos * vec3(31.0, 13.0, 31.0)));
      s.albedo = mix(s.albedo * 0.7, rs.albedo * 0.45, flake);
      s.rough = max(s.rough, 0.78); s.metal *= 0.25;
      float patchy = smoothstep(-0.2, 0.3, gnoise(vPos * vec3(1.3, 1.9, 1.3) + 7.0) + 0.45 * gnoise(vPos * vec3(3.1, 5.3, 3.1)));
      s.albedo *= 0.35 + 0.8 * patchy;
    }
    if (abs(vPos.z - (${DOOR.z.toFixed(2)})) < 0.4 && vPos.x > ${(DOOR.x0 - 0.35).toFixed(2)} && vPos.x < ${(DOOR.x1 + 0.35).toFixed(2)}){
      float reach = max(smoothstep(4.0, ${(DOOR.h + 0.1).toFixed(2)}, vPos.y), smoothstep(0.55, 0.0, vPos.y) * 0.8);
      float rime = smoothstep(0.62, 0.95, reach + 0.55 * gnoise(vPos * vec3(11.0, 4.0, 11.0)) + 0.3 * gnoise(vPos * 37.0));
      s.albedo = mix(s.albedo, vec3(0.3, 0.34, 0.42), rime * 0.8); s.rough = mix(s.rough, 0.8, rime); s.metal *= 1.0 - rime;
    }
  } else if (m == ${M.WALL}){
    float u = vLoc.x, y = vPos.y;
    float fwu = max(fwidth(u), fwidth(y)) + 1e-5;
    float column = floor(u / 1.15);
    vec2 cell = vec2(u / 1.15, (y - 1.3) / 3.4 + hash11(column * 7.7 + id * 31.0));
    vec2 f = fract(cell), idc = floor(cell);
    vec3 h = hashI3(ivec3(ivec2(idc) + 50, int(id * 7.0)));
    float rib = fract(u / 0.2 + h.y * 0.7 + 0.15);
    float prof = smoothstep(0.0, 0.14, rib) - smoothstep(0.36, 0.5, rib) - smoothstep(0.5, 0.64, rib) + smoothstep(0.86, 1.0, rib);
    float slope = (smoothstep(0.0, 0.14, rib) * (1.0 - smoothstep(0.0, 0.14, rib)) - smoothstep(0.36, 0.5, rib) * (1.0 - smoothstep(0.36, 0.5, rib))) * 4.0;
    vec3 tangent = normalize(cross(vec3(0.0, 1.0, 0.0), ng) + vec3(1e-5, 0.0, 0.0));
    float upper = step(1.3, y);
    slope *= 1.0 - smoothstep(0.014, 0.05, fwu);
    s.n = normalize(s.n + tangent * slope * 0.55 * upper);
    s.n = normalize(s.n + (tangent * gnoise(vec3(u * 1.1, y * 0.8, h.z * 9.0)) * 0.13
      + vec3(0.0, gnoise(vec3(u * 0.9, y * 1.9, h.z * 5.0 + 3.0)) * 0.16, 0.0)
      + tangent * smoothstep(0.45, 0.8, gnoise(vec3(u * 3.7, y * 4.3, h.x * 4.0))) * 0.3) * upper);
    float seam = (1.0 - smoothstep(0.004, 0.009 + fwu, min(min(f.x, 1.0 - f.x) * 1.15 * 1.6, min(f.y, 1.0 - f.y) * 3.4))) * min(1.0, 0.014 / fwu) * 0.75;
    vec3 col = mix(vec3(0.115, 0.13, 0.15), vec3(0.175, 0.176, 0.176), step(0.7, h.x)) * (0.78 + 0.36 * h.y);
    col *= 0.74 + 0.5 * smoothstep(-0.32, 0.36, gnoise(vec3(u * 0.31, y * 0.24, id * 9.0 + 2.0)) + 0.4 * gnoise(vec3(u * 0.9, y * 0.55, id * 5.0)));
    float bloomF = 0.45 + 2.2 * fract(h.y * 9.1);
    col *= 0.92 + 0.08 * prof;
    vec3 dado = vec3(0.045, 0.062, 0.06);
    col = mix(dado, col, upper);
    float band = 1.0 - smoothstep(0.07, 0.078, abs(y - 1.3));
    col = mix(col, vec3(0.36, 0.22, 0.02), band);
    float sheet = fract(h.x * 5.3 + h.y * 3.1);
    if (upper > 0.5 && sheet < 0.15) col = col * 1.45 + 0.015;
    else if (upper > 0.5 && sheet > 0.83) col = mix(col, vec3(0.1, 0.062, 0.042), smoothstep(-0.25, 0.45, gnoise(vec3(u * 2.1, y * 2.6, h.x * 9.0) * bloomF) + 0.5 * gnoise(vec3(u * 7.0, y * 7.0, 2.0) * bloomF)) * 0.8);
    float streak = smoothstep(0.55, 0.85, vnoise2(vec2(u * 13.0, y * 0.9))) * smoothstep(0.0, 1.0, f.y) * upper;
    col *= 1.0 - 0.45 * streak;
    col *= 1.0 - 0.45 * smoothstep(0.55, 0.0, y + 0.25 * gnoise(vPos * 1.7));
    float grime = smoothstep(0.85, 0.05, y + 0.3 * gnoise(vPos * vec3(2.3, 1.1, 2.3)) + 0.14 * gnoise(vPos * 9.0));
    col = mix(col, vec3(0.05, 0.038, 0.028), 0.6 * grime);
    tpPaint(s, col, 0.55, 0.4, 0.35, obj, rs);
    s.rough = clamp(s.rough + (h.z - 0.5) * 0.34 + 0.25 * grime, 0.12, 1.0);
    s.albedo *= 1.0 - 0.75 * seam;
    s.ao = 1.0 - 0.5 * seam - 0.2 * (1.0 - prof) * upper;
    vec2 bolt = (min(f, 1.0 - f) - vec2(0.05, 0.018)) * vec2(1.15, 3.4);
    float bm = (1.0 - smoothstep(0.014, 0.02, length(bolt))) * (1.0 - smoothstep(0.012, 0.028, fwu));
    s.albedo = mix(s.albedo, vec3(0.3), bm); s.metal = max(s.metal, bm * 0.8);
    float sx = (fract(u / 0.4 + 0.25) - 0.5) * 0.4, sid = floor(u / 0.4 + 0.25);
    float screw = (1.0 - smoothstep(0.01, 0.015, length(vec2(sx, min(f.y, 1.0 - f.y) * 3.4 - 0.05)))) * upper * (1.0 - smoothstep(0.01, 0.022, fwu));
    s.albedo = mix(s.albedo, vec3(0.26, 0.26, 0.25), screw); s.metal = max(s.metal, screw * 0.7);
    float dn = (1.0 - f.y) * 3.4 - 0.05;
    float weeps = step(0.66, hash12(vec2(sid, idc.y * 7.0 + floor(id * 31.0))));
    float run = weeps * upper * step(0.0, dn) * exp(-dn * 2.4) * (1.0 - smoothstep(0.004, 0.014 + 0.018 * vnoise2(vec2(sid * 3.1, y * 8.0)), abs(sx + 0.009 * gnoise(vec3(sid, y * 7.0, 1.0)))));
    s.albedo = mix(s.albedo, vec3(0.17, 0.055, 0.012), saturate(run * 1.2));
    s.rough = mix(s.rough, 0.8, run);
    vec2 dq = (f - vec2(0.3 + 0.4 * h.y, 0.25 + 0.5 * h.x)) * vec2(1.15, 3.4);
    float clearNum = 1.0 - step(0.7, ng.x) * step(min(abs(vPos.z + 4.0), abs(vPos.z - 0.1)), 0.85) * step(abs(y - 5.55), 0.9);
    float dent = exp(-dot(dq, dq) * 16.0) * step(0.4, h.x) * upper * clearNum;
    s.n = normalize(s.n + (tangent * dq.x + vec3(0.0, dq.y, 0.0)) * dent * 2.6);
    if (h.z > 0.55 && upper > 0.5 && clearNum > 0.5){
      vec2 hw = vec2(0.22 + 0.2 * fract(h.z * 13.0), 0.19 + 0.3 * fract(h.z * 29.0));
      vec2 q = (f - vec2(0.44 + 0.12 * h.x, 0.3 + 0.4 * h.y)) * vec2(1.15, 3.4);
      vec2 d = abs(q + 0.008 * vec2(gnoise(vec3(q.y * 9.0, h.x * 20.0, 1.0)), gnoise(vec3(q.x * 9.0, h.y * 20.0, 4.0)))) - hw * (1.0 + 0.03 * gnoise(vec3(q * 2.5, h.z * 9.0)));
      float e = max(d.x, d.y);
      float inside = 1.0 - smoothstep(-0.003, 0.003, e);
      float kind = fract(h.z * 7.0);
      vec3 pcol = kind < 0.4 ? vec3(0.2, 0.21, 0.21) : kind < 0.7 ? vec3(0.19, 0.082, 0.04) : vec3(0.075, 0.125, 0.135);
      pcol *= 0.72 + 0.56 * vnoise(vec3(q * 8.0, h.x * 30.0));
      float scuff = smoothstep(0.05, 0.5, gnoise(vec3(q * 3.1, h.y * 9.0)));
      float streaked = step(0.7, ng.z) * step(vPos.z, -9.9) * step(abs(column + 9.0), 0.5) * step(abs(y - 2.7), 0.7);
      scuff = mix(scuff, 0.5 * smoothstep(0.0, 0.55, gnoise(vec3(q.x * 19.0, q.y * 1.7, 3.0))), streaked);
      s.albedo = mix(s.albedo, mix(pcol, rs.albedo, scuff), inside);
      s.n = normalize(mix(s.n, ng, inside * 0.85));
      s.rough = mix(s.rough, 0.44, inside);
      float top = inside * smoothstep(0.012, 0.0, -e) * step(d.x, d.y) * step(0.0, q.y);
      float bot = inside * smoothstep(0.012, 0.0, -e) * step(d.x, d.y) * step(q.y, 0.0);
      s.n = normalize(s.n + vec3(0.0, 1.0, 0.0) * (top * 0.9 - bot * 0.6));
      s.albedo *= 1.0 - 0.55 * (1.0 - inside) * smoothstep(0.022, 0.0, e) * step(q.y, -hw.y * 0.9);
      vec2 bq = vec2((fract(q.x / 0.11 + 0.5) - 0.5) * 0.11, abs(q.y) - (hw.y - 0.038));
      float pb = (1.0 - smoothstep(0.01, 0.015, length(bq))) * step(abs(q.x), hw.x - 0.03);
      s.albedo = mix(s.albedo, vec3(0.3, 0.29, 0.27), pb * inside); s.metal = max(s.metal, pb * inside * 0.8);
      float below = smoothstep(0.01, -0.02, q.y + hw.y) * (1.0 - smoothstep(hw.x - 0.07, hw.x, abs(q.x)));
      float run = smoothstep(0.42, 0.86, vnoise2(vec2(q.x * 37.0 + h.x * 9.0, q.y * 1.4))) * exp(min(q.y + hw.y, 0.0) * 2.0);
      s.albedo = mix(s.albedo, vec3(0.17, 0.055, 0.012), below * run * 0.85);
    }
    float num = 1e3;
    if (ng.x > 0.7){
      num = min(tpNumber(vec2(-(vPos.z + 4.0), y - 5.45) / 0.7, 0, 4), tpNumber(vec2(-(vPos.z - 0.1), y - 5.45) / 0.7, 0, 5));
    } else if (ng.z > 0.7 && vPos.x < -4.0 && vPos.z < 0.0){
      num = tpNumber(vec2(vPos.x + 7.0, y - 5.6) / 0.62, 1, 2);
    }
    if (num < 0.05){
      float wear = smoothstep(0.08, 0.5, gnoise(vPos * 6.0) + 0.3 * gnoise(vPos * 14.0 + 3.0));
      float aa = max(0.006, 1.1 * fwu);
      float paint = (1.0 - smoothstep(-aa, aa, num)) * (1.0 - 0.75 * wear);
      s.albedo = mix(s.albedo, vec3(0.42, 0.4, 0.33), paint);
      s.rough = mix(s.rough, 0.6, paint); s.metal *= 1.0 - paint;
    }
    if (vPos.z < -100.0 && abs(id - 0.93) > 0.004){
      float bay = floor((vPos.x + 44.0) / 4.0);
      s.albedo *= 0.66 + 0.7 * hash11(bay * 7.31 + 3.0) * (0.8 + 0.4 * hash11(floor(vPos.y / 3.1) * 5.7 + bay));
    }
    if (abs(id - 0.93) < 0.004){
      float pool = 0.0;
      for (int k = 0; k < 3; k++){
        float dx = vLoc.x + 5.2 - 5.2 * float(k), dn = max(8.3 - y, 0.0), w = 0.55 + 0.3 * dn;
        pool += exp(-dx * dx / (w * w)) * smoothstep(0.3, 1.6, dn) * exp(-dn * 0.12);
      }
      emis += s.albedo * vec3(1.0, 0.68, 0.34) * (pool * 7.5 + 0.7);
    }
  } else if (m == ${M.ROOF}){
    float rib = fract(vLoc.x / 0.5);
    s.n = normalize(ng + vec3((smoothstep(0.0, 0.12, rib) - smoothstep(0.12, 0.24, rib)) * 0.5, 0.0, 0.0));
    s.albedo = vec3(0.07, 0.072, 0.078) * (0.8 + 0.4 * vnoise(obj * 0.7));
    s.rough = 0.6; s.metal = 0.4;
    float sky = step(fract((vLoc.x + 3.1) / 5.5), 0.13) * step(0.09, fract(vPos.z / 2.4));
    if (sky > 0.5){ emis += vec3(0.018, 0.026, 0.062) * (0.7 + 0.6 * vnoise(vPos * 3.0)); s.albedo = vec3(0.01); s.rough = 0.1; }
  } else if (m == ${M.SNOW}){
    s.albedo = vec3(0.54, 0.6, 0.72) * (0.9 + 0.16 * vnoise(vPos * 9.0));
    s.rough = 0.68; s.metal = 0.0; s.ao = 0.85 + 0.15 * smoothstep(-0.4, 0.4, ng.y);
    s.n = normalize(ng + 0.3 * vec3(gnoise(vPos * 7.0), gnoise(vPos * 7.0 + 3.0), gnoise(vPos * 7.0 + 7.0)));
  } else if (m == ${M.ICE}){
    s.albedo = vec3(0.22, 0.32, 0.42); s.rough = 0.05; s.metal = 0.0; s.n = ng;
    vec3 V = normalize(uCamPos - vPos);
    float back = pow(max(dot(-V, uTpSun), 0.0), 6.0), rim = 1.0 - abs(dot(ng, V));
    emis += uTpSunCol * back * (0.008 + 0.035 * rim * rim) + vec3(0.012, 0.022, 0.05) * rim;
  } else if (m == ${M.DECK}){
    Surface mp = fxTriplanar(MAT_METALPLATE, obj + vec3(0.37, 0.0, 0.21), ng, 0.62, dpx, dpy);
    s.albedo = vec3(0.12, 0.128, 0.14) * (0.6 + 1.4 * mp.albedo.g);
    s.rough = 0.36 + 0.3 * mp.rough; s.metal = 0.75; s.ao = mp.ao; s.n = normalize(mix(s.n, mp.n, 0.6));
    vec2 g = obj.xz * 11.0; vec2 c = floor(g); vec2 f = fract(g) - 0.5;
    float flip = mod(c.x + c.y, 2.0);
    vec2 r = flip > 0.5 ? vec2(f.x + f.y, f.x - f.y) : vec2(f.x - f.y, f.x + f.y);
    r *= 0.7071;
    float tread = 1.0 - smoothstep(0.06, 0.11, length(vec2(max(abs(r.x) - 0.24, 0.0), r.y)));
    float area = step(1.02, abs(obj.z)) + step(1.75, abs(obj.x));
    area = min(area, 1.0) * step(0.5, ng.y);
    s.n = normalize(s.n + vec3(r.y * 3.0, 0.0, -r.x * 0.6) * tread * area * 0.5);
    s.albedo *= 1.0 + 0.5 * tread * area;
    float wear = smoothstep(0.1, 0.5, gnoise(obj * 1.8 + 3.0) + 0.4 * gnoise(obj * 7.0));
    s.albedo = mix(s.albedo, s.albedo * 1.5 + 0.03, wear * 0.6);
    s.rough = mix(s.rough, 0.24, wear * 0.7);
    float grime = smoothstep(0.0, 0.45, gnoise(obj * 2.6 + 19.0) + 0.3 * gnoise(obj * 9.0));
    s.albedo *= 1.0 - 0.45 * grime; s.rough = mix(s.rough, 0.75, grime * 0.5);
  } else if (m == ${M.HAZARD}){
    float st = fract((vLoc.x + vLoc.y + vLoc.z) * 2.6 + id);
    float y = smoothstep(0.47, 0.5, st) - smoothstep(0.97, 1.0, st);
    vec3 col = id > 2.5 ? vec3(0.55, 0.31, 0.018) : mix(vec3(0.022, 0.022, 0.024), vec3(0.55, 0.31, 0.018), y);
    tpPaint(s, col, 0.48, 0.35, 0.8, obj + off, rs);
    s.albedo *= 0.72 + 0.4 * vnoise(obj * 7.0);
    float worn = smoothstep(0.08, 0.5, gnoise(obj * 8.0) + 0.55 * gnoise(obj * 27.0));
    s.albedo = mix(s.albedo, rs.albedo * 0.9 + 0.01, worn * step(2.5, id) * 0.8);
    s.rough = mix(s.rough, 0.7, worn);
    if (id < 2.5) emis += vec3(0.0022, 0.0025, 0.0034) * (1.0 - smoothstep(0.3, 0.7, abs(ng.y))) * (0.6 + 0.8 * vnoise(obj * 5.0));
    if (abs(id - 2.75) < 0.004){
      s.albedo = col * (0.88 + 0.16 * vnoise(obj * 1.6 + 2.0));
      s.rough = 0.5; s.metal = 0.0;
    }
  } else if (m == ${M.RUBBER}){
    s.albedo = vec3(0.022, 0.023, 0.026) * (0.7 + 0.8 * vnoise(obj * 21.0));
    s.rough = 0.5 + 0.2 * vnoise(obj * 4.0);
    float ridge = fract(vLoc.x * 26.0);
    s.n = normalize(s.n + ng * 0.0);
    s.albedo *= 0.85 + 0.3 * smoothstep(0.0, 0.3, ridge) * smoothstep(0.7, 0.4, ridge);
    if (vInfo >= 1.0 && uPulse > 0.0){
      float x = fract(vLoc.x * 0.55 - uT * 1.7 + vInfo * 3.7);
      float bead = exp(-sq((x - 0.5) * 16.0)) + 0.2 * exp(-sq((x - 0.42) * 8.0));
      float nv = abs(dot(normalize(vNrm), normalize(uCamPos - vPos)));
      emis += vec3(0.08, 0.52, 0.85) * bead * uPulse * (0.04 + 0.96 * nv * nv * nv * nv) * 0.17;
    }
  } else if (m == ${M.COPPER}){
    float w = fract(vLoc.y * 75.0);
    s.n = normalize(s.n + ng * 0.0);
    float fine = smoothstep(0.3, 0.75, fwidth(vLoc.y * 75.0));
    float turn = mix(smoothstep(0.0, 0.35, w) * smoothstep(1.0, 0.65, w), 0.65, fine);
    s.albedo = vec3(0.5, 0.25, 0.13) * (0.55 + 0.55 * turn) * (0.75 + 0.5 * vnoise(obj * 17.0));
    s.rough = 0.3; s.metal = 1.0; s.ao = 0.55 + 0.45 * mix(smoothstep(0.0, 0.3, w) * smoothstep(1.0, 0.7, w), 0.7, fine);
  } else if (m == ${M.EMIT}){
    int ch = int(floor(vInfo));
    float part = fract(vInfo);
    vec3 c = uEm[ch].rgb;
    float k = 1.0;
    if (ch == ${E.STRIP}){
      float u = vHalf.x > vHalf.z ? vLoc.x / vHalf.x : vLoc.z / vHalf.z;
      float fill = smoothstep(uStripFill, uStripFill - 0.08, abs(u) * 0.55 + part * 0.45);
      float flow = 0.62 + 0.38 * smoothstep(0.55, 1.0, sin(abs(u) * 16.0 + uT * 9.0));
      float seg = smoothstep(0.02, 0.07, fract(u * 6.0)) * smoothstep(0.98, 0.93, fract(u * 6.0));
      k = (0.015 + fill * flow) * (0.45 + 0.55 * seg);
    } else if (ch == ${E.LENS}){
      float on = smoothstep(-0.004, 0.012, uLensSeq - part);
      k = (0.75 + 0.25 * sin(uT * ${(TAU * 23 / DUR).toFixed(5)} + part * 39.0)) * mix(0.05, 1.0, on) + on * 2.2 * exp(-max(uLensSeq - part, 0.0) * 14.0);
      float rr = vLoc.z / vHalf.z;
      float fr = fwidth(rr);
      k *= 0.36 + 2.1 * exp(-12.0 * rr * rr);
      k *= 1.0 - 0.55 * (1.0 - smoothstep(0.05, 0.11 + fr, abs(rr - 0.56)));
      k *= 1.0 + 0.45 * (1.0 - smoothstep(0.03, 0.08 + fr, abs(rr - 0.76)));
      float uu = hash11(part * 91.0 + 0.7);
      k *= 0.78 + 0.44 * uu;
      c *= mix(vec3(1.1, 1.0, 0.92), vec3(0.9, 0.98, 1.08), fract(uu * 7.0));
    } else if (ch == ${E.LAMP}){
      vec2 lr = vLoc.xy / max(vHalf.xy, vec2(1e-3));
      k = vHalf.z < min(vHalf.x, vHalf.y) && vPos.z > ${DOOR.z.toFixed(2)} ? 0.16 + 1.3 * exp(-2.6 * dot(lr, lr)) : 1.0;
    } else if (ch == ${E.LED}){
      float h = fract(part * 7.31 + 0.13);
      float on = step(0.45, fract(uT * floor(4.0 + h * 9.0) / ${DUR.toFixed(1)} + h));
      c = h > 0.6 ? vec3(2.0, 0.9, 0.08) : vec3(0.1, 1.6, 0.5);
      k = 0.08 + on;
    } else if (ch == ${E.RUNWAY} || ch == ${E.TAXI}){
      k = part * part * 1.7;
    } else if (ch == ${E.BOOTH}){
      vec3 rd = normalize(vPos - uCamPos);
      vec3 hb = vec3(max(vHalf.x, 0.25), max(vHalf.y, 0.3), 1.35), p0 = vec3(vLoc.xy, 0.0);
      float tz = hb.z / max(-rd.z, 1e-3);
      float tx = abs(rd.x) > 1e-4 ? ((rd.x > 0.0 ? hb.x : -hb.x) - p0.x) / rd.x : 1e9;
      float ty = abs(rd.y) > 1e-4 ? ((rd.y > 0.0 ? hb.y : -hb.y) - p0.y) / rd.y : 1e9;
      float t = min(tz, min(tx, ty));
      vec3 h = p0 + rd * t;
      vec2 p = h.xy;
      float fwx = fwidth(vLoc.x) + 1e-4;
      vec3 room;
      if (t == tz){
        float wash = (0.1 + 0.42 * smoothstep(-0.4, 0.68, p.y)) * (1.0 - 0.45 * smoothstep(0.7, 1.55, abs(p.x)));
        room = c * wash;
        float bay = floor(p.x * 2.4 + 0.3), shelf = floor(p.y * 4.6);
        float rack = step(0.08, fract(p.x * 2.4 + 0.3)) * step(p.y, 0.34) * step(p.x, -0.35);
        float binder = step(0.14, fract(p.x * 14.0 + shelf * 0.37)) * step(0.18, fract(p.y * 4.6)) * step(fract(p.y * 4.6), 0.82);
        vec3 spine = mix(vec3(0.1, 0.16, 0.35), vec3(0.45, 0.12, 0.08), step(0.6, hash12(vec2(floor(p.x * 14.0), shelf + bay))));
        room = mix(room, c * 0.05 + binder * mix(spine, vec3(0.5, 0.48, 0.4), 0.3) * wash * 0.55, rack);
        float door = step(abs(p.x - 1.02), 0.2) * step(p.y, 0.4);
        room = mix(room, c * (1.5 - 1.1 * smoothstep(-0.5, 0.45, p.y)) * (0.7 + 0.3 * step(0.02, abs(p.x - 1.02))), door);
        float plan = step(abs(p.x - 0.55), 0.17) * step(abs(p.y - 0.2), 0.14);
        room = mix(room, c * 0.9 * (1.0 - 0.45 * step(0.82, fract(p.y * 27.0)) * step(abs(p.x - 0.55), 0.13)), plan);
        float screen = step(abs(p.y + 0.05), 0.09) * step(abs(fract(p.x * 3.3) - 0.5), 0.36) * step(abs(p.x - 0.05), 0.33);
        room = mix(room, vec3(0.04, 0.3, 0.52) * (0.5 + 0.5 * step(0.35, fract(p.y * 24.0 + floor(p.x * 3.3) * 0.4))) * (0.85 + 0.15 * sin(uT * ${(TAU * 3 / DUR).toFixed(5)} + p.x * 9.0)), screen);
      } else if (t == ty && rd.y > 0.0){
        float panel = step(abs(fract(h.z * 1.35 + 0.15) - 0.5), 0.09) * step(abs(fract(h.x * 1.1) - 0.5), 0.3);
        float near_ = 0.6 + 0.4 * smoothstep(-1.35, 0.0, h.z);
        room = c * (0.14 * near_ + 4.2 * panel);
      } else if (t == ty){
        room = c * (0.03 + 0.05 * smoothstep(-1.35, 0.0, h.z));
      } else {
        room = c * (0.09 + 0.2 * smoothstep(-0.5, 0.7, h.y)) * (0.75 + 0.25 * step(0.05, fract(h.z * 2.3))) * (0.6 + 0.4 * smoothstep(-1.35, -0.2, h.z));
      }
      float td = 0.45 / max(-rd.z, 1e-3);
      vec3 dh = p0 + rd * td;
      if (td < t && dh.y < -hb.y * 0.38 && abs(dh.x) < hb.x - 0.18){
        float top = step(-hb.y * 0.47, dh.y);
        float mon = step(abs(fract(dh.x * 1.6 + 0.1) - 0.5), 0.3) * step(-hb.y * 0.36, dh.y);
        room = mix(c * 0.06, c * 0.75, top) + mon * vec3(0.02, 0.3, 0.5);
      }
      float drop = max(step(vLoc.x, -0.57) * step(-0.12, vLoc.y), step(0.57, vLoc.x) * step(0.28, vLoc.y));
      if (drop > 0.5){
        float sy = vLoc.y * 11.0, slat = fract(sy), fwy = fwidth(sy) + 1e-4;
        float cover = mix(smoothstep(0.0, fwy, slat) * (1.0 - smoothstep(0.6, 0.6 + fwy, slat)), 0.6, smoothstep(0.35, 0.7, fwy));
        room = mix(room, c * (0.11 + 0.22 * smoothstep(0.38, 0.6, slat) * (1.0 - smoothstep(0.35, 0.7, fwy))), cover * 0.92);
      }
      float fres = 0.04 + 0.96 * pow(1.0 - saturate(-rd.z), 5.0);
      room = room * (1.0 - fres) + fres * vec3(0.3, 0.33, 0.45) + vec3(0.012, 0.014, 0.02) * smoothstep(0.45, 0.85, vnoise2(vec2(vLoc.x * 1.3 + vLoc.y * 2.2, vLoc.y * 9.0)));
      c = room;
    } else if (ch == ${E.HEADLED}){
      k = 0.8 + 0.2 * sin(uT * ${(TAU * 9 / DUR).toFixed(5)} + part * 30.0);
    } else if (ch == ${E.BEACON}){
      float a = atan(vPos.x - 7.25, vPos.z - (${(DOOR.z + 0.14).toFixed(2)}));
      k = 0.12 + 2.2 * pow(saturate(0.5 + 0.5 * cos(a - uT * ${(TAU * 13 / DUR).toFixed(5)})), 10.0);
    }
    emis += c * k;
    s.albedo = vec3(0.02); s.rough = 0.15; s.n = ng;
  } else if (m == ${M.CRATE}){
    vec3 col = vec3(0.55, 0.14, 0.01);
    float side = step(abs(ng.y), 0.5);
    float band = (1.0 - smoothstep(0.052, 0.056, abs(obj.y - 0.3))) * side;
    col = mix(col, vec3(0.6, 0.56, 0.45), band);
    float pin = (1.0 - smoothstep(0.009, 0.012, abs(obj.y - 0.215))) * side;
    col = mix(col, vec3(0.6, 0.56, 0.45), pin);
    float ch = step(0.5, fract((obj.x - abs(obj.y + 0.27) * 1.1) * 4.5)) * step(abs(obj.y + 0.27), 0.085) * step(0.34, abs(obj.x)) * step(abs(obj.x), 0.54) * side;
    col = mix(col, vec3(0.025, 0.025, 0.028), ch);
    vec2 q = (obj.xy - vec2(0.645, 0.11)) / 0.021;
    if (obj.z > 0.5 && q.x > 0.0 && q.x < 9.0 && q.y > 0.0 && q.y < 3.0){
      float bit = step(0.45, hash12(floor(q) + 7.0)) * step(0.15, fract(q.x)) * step(0.2, fract(q.y));
      col = mix(col, vec3(0.04), bit * 0.9);
    }
    vec2 ar = obj.xy - vec2(0.737, -0.012);
    if (obj.z > 0.5 && abs(ar.x) < 0.09 && abs(ar.y) < 0.08){
      float ax = abs(abs(ar.x) - 0.04);
      float head = ar.y > 0.008 && ar.y < 0.058 ? ax - (0.058 - ar.y) * 0.62 : 1.0;
      float stem = ar.y > -0.046 && ar.y <= 0.008 ? ax - 0.0095 : 1.0;
      float foot = max(abs(ar.y + 0.062) - 0.007, abs(ar.x) - 0.07);
      col = mix(col, vec3(0.035), 1.0 - smoothstep(-0.0015, 0.0015, min(min(head, stem), foot)));
    }
    vec2 pl = (obj.xy - vec2(-0.73, 0.06)) / 0.092;
    if (obj.z > 0.5 && abs(pl.x) + abs(pl.y) < 1.0){
      col = abs(pl.x) + abs(pl.y) > 0.86 ? vec3(0.03) : vec3(0.66, 0.5, 0.02);
      float zig = min(tpSeg(pl, vec2(0.14, 0.52), vec2(-0.13, -0.01)), min(tpSeg(pl, vec2(-0.13, -0.01), vec2(0.13, 0.03)), tpSeg(pl, vec2(0.13, 0.03), vec2(-0.14, -0.52))));
      col = mix(col, vec3(0.03), 1.0 - smoothstep(0.07, 0.1, zig));
    }
    tpPaint(s, col, 0.4, 0.3, 0.32, obj, rs);
    float fz = step(0.6, abs(obj.z)), fx = step(0.85, abs(obj.x));
    float bx = min(abs(abs(obj.x) - 0.58) - 0.045, 0.827 - abs(obj.x));
    float bz = min(abs(abs(obj.z) - 0.27) - 0.045, 0.575 - abs(obj.z));
    float beside = fz * exp(-max(bx, 0.0) * 30.0) + fx * exp(-max(bz, 0.0) * 30.0);
    float scuff = beside * smoothstep(0.45, 0.75, vnoise2(vec2((obj.x + obj.z) * 55.0, obj.y * 6.0)));
    float foot = (1.0 - smoothstep(-0.4, -0.3, obj.y + 0.03 * gnoise(obj * 11.0)))
               * smoothstep(0.52, 0.8, vnoise2(vec2((obj.x + obj.z) * 13.0, obj.y * 95.0))) * smoothstep(-0.2, 0.25, gnoise(obj * 31.0));
    float fork = smoothstep(0.8, 0.9, vnoise2(vec2((obj.x + obj.z) * 4.0, obj.y * 70.0))) * (1.0 - smoothstep(-0.32, -0.16, obj.y));
    float wr = saturate(max(scuff, max(foot, fork))) * side;
    float steel = smoothstep(0.6, 0.95, wr);
    s.albedo = mix(mix(s.albedo, vec3(0.11, 0.072, 0.05), wr * 0.85), vec3(0.34, 0.32, 0.29), steel);
    s.metal = mix(s.metal, 0.85, steel); s.rough = mix(s.rough, 0.42, steel);
    s.albedo = mix(s.albedo, vec3(0.3, 0.24, 0.17), (1.0 - side) * 0.35);
    s.rough = max(s.rough, mix(s.rough, 0.68, fx * side));
    if (uDissolve == 1) s.albedo *= mix(vec3(1.0), vec3(0.74, 0.66, 0.72), fx * side);
    float grime = smoothstep(-0.2, -0.55, obj.y + 0.12 * gnoise(obj * 4.0));
    s.albedo *= 1.0 - 0.5 * grime; s.rough = mix(s.rough, 0.75, grime * 0.6);
  } else if (m == ${M.ARMOR}){
    tpPaint(s, vec3(0.038, 0.043, 0.053), 0.42, 0.26, 0.9, obj + off, rs);
    s.metal = max(s.metal, 0.25);
    if (id > 4.9 && id < 6.5){
      float rubbed = smoothstep(-0.12, 0.34, gnoise(vPos * vec3(2.6, 7.0, 2.6)) + 0.45 * gnoise(vPos * 17.0) + 0.2 * gnoise(vPos * 61.0));
      s.albedo = mix(vec3(0.03, 0.033, 0.04), vec3(0.25, 0.24, 0.225) * (0.7 + 0.6 * vnoise(vPos * 37.0)), rubbed * 0.85);
      s.rough = mix(0.74, 0.4, rubbed); s.metal = 0.85 * rubbed;
    }
    if (abs(id - 7.5) < 0.004){
      s.albedo = vec3(0.042, 0.048, 0.06) * (0.85 + 0.3 * vnoise(obj * 9.0));
      s.rough = 0.48; s.metal = 0.55; s.ao = 0.85;
    }
  } else if (m == ${M.BRUSH}){
    float br = vnoise2(vec2((obj.x + obj.z) * 160.0, obj.y * 7.0 + obj.z * 3.0));
    s.albedo = vec3(0.4, 0.41, 0.43) * (0.75 + 0.4 * br) * (0.7 + 0.5 * rs.height);
    s.rough = 0.26 + 0.16 * br + 0.25 * smoothstep(0.0, 0.4, gnoise(obj * 3.0));
    s.metal = 1.0;
  } else if (m == ${M.WOOD}){
    Surface w = fxTriplanar(MAT_PLANKS, obj + off, ng, 0.55, dpx, dpy);
    s = w;
    s.albedo *= vec3(0.95, 0.9, 0.82) * (1.0 + 0.55 * hash11(floor(vInfo * 9.0) + 1.0));
    if (fract(vInfo) > 0.28) s.albedo *= 0.8;
    s.albedo *= 1.0 - 0.35 * smoothstep(0.012, 0.0, edgeDist(vLoc, vHalf) - 0.006);
  } else if (m == ${M.DRUM} || m == ${M.CONT}){
    int k = int(floor(fract(vInfo) * 4.0 + 0.001));
    vec3 col = k == 0 ? vec3(0.028, 0.085, 0.19) : k == 1 ? vec3(0.24, 0.042, 0.022) : k == 2 ? vec3(0.085, 0.1, 0.038) : vec3(0.24, 0.25, 0.25);
    if (vInfo > 1.0) col = vec3(0.3, 0.07, 0.03);
    tpPaint(s, col, 0.42, 0.45, 0.65, obj + off, rs);
    float run = smoothstep(0.6, 0.85, vnoise2(vec2((obj.x + obj.z) * 17.0, obj.y * 1.6))) * smoothstep(0.35, 0.65, vnoise(obj * 2.0 + off));
    s.albedo = mix(s.albedo, rs.albedo * vec3(0.8, 0.6, 0.45), run * 0.75);
    s.rough = mix(s.rough, 0.85, run * 0.7);
    float low = smoothstep(0.35, 0.0, vPos.y + 0.18 * gnoise(obj * 5.0));
    s.albedo *= 1.0 - 0.4 * low;
    if (m == ${M.DRUM} && abs(vHalf.y - 1.14) < 0.004 && abs(vHalf.z - 0.56) < 0.004){
      float around = (mod(vLoc.x / 0.56 + 3.14159, TAU) - 3.14159) * 0.56;
      float along = vLoc.y;
      vec2 np = vec2(along - 0.49, around + 0.02) / 0.24;
      float num = tpNumber(np, 2, 7);
      float aa = max(0.01, fwidth(along) / 0.24);
      float fig = (1.0 - smoothstep(-aa, aa, num)) * (1.0 - 0.6 * smoothstep(0.1, 0.45, gnoise(vPos * 9.0)));
      s.albedo = mix(s.albedo, vec3(0.035, 0.04, 0.05), fig);
      float under = smoothstep(0.02, -0.3, around) * (1.0 - smoothstep(0.0, 0.11, abs(abs(along) - 0.74) - 0.03));
      float wet = under * smoothstep(0.42, 0.75, vnoise2(vec2(along * 38.0, around * 2.5)));
      s.albedo = mix(s.albedo, vec3(0.13, 0.05, 0.018), wet * 0.85);
      float cap = exp(-sq((along - 0.67) / 0.09)) * smoothstep(0.3, 0.75, around) * smoothstep(0.35, 0.7, vnoise2(vec2(along * 26.0, around * 3.0)));
      s.albedo *= 1.0 - 0.55 * cap;
      s.rough = mix(s.rough, 0.8, max(wet, cap));
    }
    if (m == ${M.CONT} && vHalf.x > 0.9 && vLoc.x > vHalf.x - 0.003){
      float hh = vHalf.y + 0.06, sc = 0.13 * hh;
      vec2 a = vec2(-vLoc.z, vLoc.y - 0.52 * hh) / sc, b = vec2(-vLoc.z, vLoc.y - 0.28 * hh) / (0.62 * sc);
      float d = min(min(tpNumber(a + vec2(1.1, 0.0), 4, 1), tpNumber(a - vec2(1.1, 0.0), 5, 2)) * sc,
                    min(tpNumber(b + vec2(1.1, 0.0), 2, 0), tpNumber(b - vec2(1.1, 0.0), 4, 5)) * 0.62 * sc);
      float aa = max(0.004, fwidth(vLoc.z));
      float fig = (1.0 - smoothstep(-aa, aa, d)) * (1.0 - 0.7 * smoothstep(0.1, 0.45, gnoise(vPos * 7.0)));
      s.albedo = mix(s.albedo, vec3(0.4, 0.4, 0.37), 0.85 * fig);
    }
    if (m == ${M.DRUM} && abs(vHalf.y - 0.44) < 0.004 && abs(vHalf.z - 0.29) < 0.004){
      float a = mod(vLoc.x / 0.29, TAU), y = vLoc.y, seed = hash11(floor(vInfo * 97.0) + floor(vHalf.z * 10.0));
      float u = (mod(a - 1.1 + 3.14159, TAU) - 3.14159) * 0.29;
      float dm = abs(u) + abs(y - 0.04);
      float dia = 1.0 - smoothstep(0.098, 0.102, dm), rim = dia * smoothstep(0.08, 0.084, dm);
      vec3 label = seed > 0.5 ? vec3(0.5, 0.33, 0.02) : vec3(0.45, 0.46, 0.45);
      s.albedo = mix(s.albedo, mix(label, vec3(0.02), max(rim, step(abs(u), 0.012) * step(abs(y - 0.055), 0.03) + step(length(vec2(u, y - 0.0)), 0.012))), dia * 0.92);
      vec2 g = vec2(u / 0.026, (y + 0.16) / 0.045);
      float chars = step(abs(u), 0.14) * step(abs(y + 0.16), 0.022) * step(0.14, fract(g.x)) * step(fract(g.x), 0.8)
        * step(0.35, hash12(floor(vec2(g.x, g.y * 2.0)) + vec2(floor(g.y * 3.0), seed * 37.0)));
      s.albedo = mix(s.albedo, vec3(0.42, 0.42, 0.38), chars * 0.8);
      for (int k = 0; k < 3 && abs(ng.y) < 0.5; k++){
        float fk = float(k);
        vec2 dq = vec2((mod(a - TAU * hash11(seed * 31.0 + fk) + 3.14159, TAU) - 3.14159) * 0.29, y - (hash11(seed * 17.0 + fk * 3.0) - 0.5) * 0.6);
        float dent = exp(-dot(dq, dq) / 0.0028);
        s.n = normalize(s.n + (normalize(cross(vec3(0.0, 1.0, 0.0), ng)) * dq.x + vec3(0.0, dq.y, 0.0)) * dent * 9.0);
      }
      float drip = smoothstep(0.62, 0.8, vnoise2(vec2(a * 9.0 + seed * 40.0, 2.0))) * smoothstep(0.44 - 0.1 - 0.45 * vnoise2(vec2(a * 3.0, seed * 9.0)), 0.44, y);
      s.albedo = mix(s.albedo, vec3(0.012, 0.009, 0.006), drip * 0.85); s.rough = mix(s.rough, 0.12, drip);
    }
  } else if (m == ${M.PANEL}){
    tpPaint(s, vec3(0.33, 0.33, 0.31), 0.45, 0.35, uDissolve == 1 ? 0.18 : 0.55, obj + off, rs);
    if (uDissolve == 1 && ng.y > 0.6) s.albedo = mix(s.albedo, vec3(0.3, 0.24, 0.17), 0.35);
    s.albedo *= 1.0 - 0.35 * smoothstep(0.55, 0.85, vnoise2(vec2((obj.x + obj.z) * 9.0, obj.y * 1.2)));
    if (uDissolve == 1 && obj.z > 0.65){
      vec2 lb = (obj.xy - vec2(0.155, 0.12)) / vec2(0.12, 0.062);
      if (max(abs(lb.x), abs(lb.y)) < 1.0){
        float bars = step(0.5, hash11(floor(lb.x * 34.0) + 3.0)) * step(abs(lb.x), 0.82) * step(-0.35, lb.y) * step(lb.y, 0.72);
        float digits = step(0.45, hash12(floor(vec2(lb.x * 13.0, 0.0)) + 9.0)) * step(abs(lb.y + 0.66), 0.13) * step(abs(lb.x), 0.82) * step(0.18, fract(lb.x * 13.0));
        s.albedo = mix(vec3(0.55, 0.56, 0.52), vec3(0.02), max(bars, digits));
        s.rough = 0.35; s.metal = 0.0;
      }
    }
  } else if (m == ${M.GLASS}){
    s.albedo = vec3(0.008); s.rough = 0.05; s.n = ng;
  } else if (m == ${M.DOOR}){
    vec3 col = vec3(0.07, 0.098, 0.118) * (0.85 + 0.3 * hash11(floor((vPos.y - 0.5) / 0.86) + id * 9.0));
    col *= 1.0 - 0.3 * smoothstep(0.5, 0.85, vnoise2(vec2(vPos.x * 11.0, vPos.y * 0.7)));
    bool curtain = abs(vInfo - 0.95) < 0.004;
    float su = (vPos.y - ${(DOOR.h + 0.086).toFixed(3)}) / 0.13;
    if (curtain) col *= 0.9 + 0.2 * hash11(floor(su) + 3.0);
    tpPaint(s, col, 0.48, 0.38, curtain ? 0.05 : 0.6, obj, rs);
    float scuff = smoothstep(1.5, 0.3, vPos.y) * smoothstep(0.0, 0.5, gnoise(obj * vec3(2.0, 9.0, 2.0)));
    s.albedo *= 1.0 - 0.4 * scuff;
    if (curtain){
      float fw = fwidth(su) + 1e-4, f = fract(su), keep = 1.0 - smoothstep(0.22, 0.55, fw);
      s.n = normalize(s.n + vec3(0.0, 0.42 * sin(TAU * f) * keep, 0.0));
      s.albedo *= 1.0 - 0.5 * keep * (1.0 - smoothstep(0.05, 0.05 + 1.3 * fw, min(f, 1.0 - f)));
      s.rough = max(s.rough, 0.55);
    }
  } else if (m == ${M.PLAT}){
    vec2 p = obj.xz;
    Surface mp = fxTriplanar(MAT_METALPLATE, vec3(p.x, 0.0, p.y) * 1.3, vec3(0.0, 1.0, 0.0), 0.5, dpx * 1.3, dpy * 1.3);
    s.albedo = vec3(0.085, 0.092, 0.104) * (0.65 + 1.2 * mp.albedo.g);
    s.rough = 0.46 + 0.36 * mp.rough; s.metal = 0.72; s.n = normalize(mix(ng, mp.n, 0.45)); s.ao = 1.0;
    vec2 a = abs(p);
    float edge = max(a.x - 1.04, a.y - 0.8);
    float line = 1.0 - smoothstep(0.012, 0.018, abs(edge));
    vec2 seat = a - vec2(0.78, 0.46);
    float br = max(seat.x, seat.y);
    float bracket = (1.0 - smoothstep(0.016, 0.022, abs(br - 0.1))) * step(-0.02, min(seat.x, seat.y));
    float wear = smoothstep(0.3, 0.55, gnoise(vec3(p * 6.0, 1.0)) + 0.4 * gnoise(vec3(p * 23.0, 2.0)));
    s.albedo = mix(s.albedo, vec3(0.45, 0.27, 0.02), max(line, bracket) * (1.0 - 0.7 * wear));
    s.metal *= 1.0 - max(line, bracket) * (1.0 - wear);
    float scuff = smoothstep(0.0, 0.6, gnoise(vec3(p.x * 3.0, p.y * 14.0, 4.0)));
    s.albedo *= 1.0 - 0.25 * scuff;
    float seam = 1.0 - smoothstep(0.004, 0.008, min(abs(fract(p.x * 1.72 + 0.5) - 0.5) / 1.72, abs(fract(p.y * 2.2 + 0.5) - 0.5) / 2.2));
    s.albedo *= 1.0 - 0.6 * seam;
    if (uScan.y > 0.0){
      float d = p.x - uScan.x;
      float on = step(abs(p.y), 0.86);
      emis += vec3(0.12, 1.5, 2.3) * (exp(-sq(d / 0.016)) * 2.2 + exp(-sq(d / 0.13)) * 0.22) * uScan.y * on;
    }
    vec2 g = p / 0.15;
    vec2 gl = abs(fract(g) - 0.5);
    vec2 fw = fwidth(g);
    float grid = max(1.0 - smoothstep(0.0, 1.3 * fw.x + 0.012, 0.5 - gl.x), 1.0 - smoothstep(0.0, 1.3 * fw.y + 0.012, 0.5 - gl.y));
    float inside = smoothstep(0.02, -0.06, max(a.x - 0.98, a.y - 0.74));
    float scorch = smoothstep(0.02, 0.5, gnoise(vec3(p * 2.3, 9.0)) + 0.55 * gnoise(vec3(p * 7.7, 4.0))) * inside;
    s.albedo *= (1.0 - 0.45 * grid * inside) * (1.0 - 0.42 * scorch);
    s.rough = mix(mix(s.rough, 0.85, grid * inside * 0.6), 0.9, scorch * 0.6);
    if (uEm[${E.BED}].g > 0.001){
      vec2 e = a / vec2(0.98, 0.74);
      float fadeG = smoothstep(1.12, 0.25, max(e.x, e.y) + 0.55 * gnoise(vec3(p * 2.7, uT * 0.5)));
      float slat = 1.0 - smoothstep(0.0, 1.3 * fw.y + 0.02, 0.5 - gl.y);
      float flow = 0.3 + 0.7 * vnoise(vec3(p.x * 2.2 - uT * 0.9, floor(g.y + 0.5) * 7.3, uT * 0.4));
      float bx = max(a.x / 0.94, a.y / 0.7) + 0.2 * gnoise(vec3(p * 4.2, uT * 0.7 + 5.0));
      float pool = exp(-bx * bx * 2.4) * (0.2 + 0.8 * uFrac) * (0.6 + 0.8 * vnoise(vec3(p * 9.0, uT * 1.7)));
      float each = 0.15 + 1.7 * fract(sin(floor(g.y + 0.5) * 12.9898) * 43758.5453);
      float seen = smoothstep(0.08, 0.5, normalize(uCamPos - vPos).y);
      emis += uEm[${E.BED}].rgb * inside * (slat * 0.1 * each * seen * fadeG * flow * (1.0 - 0.7 * scorch) + pool * 0.24);
    }
    if (uResid > 0.003){
      float br = gfbm(vec3(p.x * 9.0, p.y * 23.0, 11.0), 3) + 0.5 * gnoise(vec3(p.x * 31.0, p.y * 41.0, 3.0));
      float dz = abs(a.y - 0.46 + 0.014 * gnoise(vec3(p.x * 6.0, sign(p.y) * 3.0, 1.0)) + 0.009 * gnoise(vec3(p.x * 27.0, p.y * 27.0, 4.0)));
      float run = smoothstep(0.95, 0.86, a.x + 0.05 * br);
      float k = saturate(uResid * 1.5 - 0.3 * (0.5 + br));
      float width = 0.016 + 0.056 * k * (1.0 + 0.6 * br);
      float blot = smoothstep(-0.34, 0.4, gnoise(vec3(p.x * 5.3, sign(p.y) * 7.0, 2.0)) + 0.55 * gnoise(vec3(p.x * 15.0, p.y * 33.0, 8.0)) + 0.5 * k - 0.24);
      float strip = (1.0 - smoothstep(width * 0.2, width, dz)) * run;
      float heat = saturate(k * (0.3 + 0.7 * blot) * (1.0 - 0.5 * smoothstep(0.0, width, dz)));
      vec3 glow = mix(vec3(0.42, 0.016, 0.002), vec3(1.5, 0.42, 0.045), smoothstep(0.28, 0.82, heat));
      emis += glow * strip * heat * (0.45 + 2.0 * blot) * (0.55 + 0.9 * vnoise(vec3(p * 41.0, 5.0))) * 1.7;
      s.albedo *= 1.0 - 0.35 * strip;
    }
  } else if (m == ${M.SHAFT}){
    float rib = fract(vPos.y / 0.24);
    float along = vLoc.x;
    s.albedo = vec3(0.05, 0.055, 0.062) * (0.7 + 0.6 * rs.height);
    s.rough = 0.45; s.metal = 0.6;
    s.n = normalize(ng + vec3(0.0, (smoothstep(0.0, 0.15, rib) - smoothstep(0.85, 1.0, rib) - 0.5 * step(0.15, rib) * step(rib, 0.85)) * 0.4, 0.0));
    s.albedo *= 1.0 - 0.7 * (1.0 - smoothstep(0.008, 0.016, abs(fract(along * 1.6) - 0.5) / 1.6));
    s.ao = smoothstep(-2.4, 0.2, vPos.y) * 0.8 + 0.2;
  }
}

void main(){
  vec3 dpx = dFdx(vObj), dpy = dFdy(vObj);
  int m = int(vMat + 0.5);
  vec3 ngo = normalize(vObjN);
  if (vPos.y < uClipY) discard;
  float age = 100.0, glowAge = 100.0, facetRim = 0.0, frontEdge = 1.0;
  if (uDissolve == 1){
    float border, j2;
    vec3 q2;
    tpLeaving = step(${(T.dis0 - 0.1).toFixed(3)}, uT);
    float arrive = tpShardArrive2(vObj, vMat, border, q2, j2);
    age = uBuildT - arrive;
    if (age < 0.0) discard;
    glowAge = min(age, mix(8.0, ${BT1.toFixed(3)} - arrive, uGlowS));
    float bw = fwidth(border) + 1e-4;
    float open = step(uBuildT, tpArrive(q2, vMat) + j2);
    float seam = open * (1.0 - smoothstep(0.03, 0.085 + 1.3 * bw, border));
    frontEdge = 0.07 + 0.93 * seam;
    facetRim = (seam + open * 0.12 * exp(-border / (0.16 + bw))) * (0.55 + 0.45 * vnoise(vObj * 31.0 + vec3(0.0, uT * 9.0, 0.0)))
      * exp(-glowAge / 0.075);
    if (!gl_FrontFacing){
      vec3 ni = -normalize(mat3(uModel) * ngo);
      float along = abs(ngo.x) > 0.5 ? vObj.z : vObj.x;
      float rib = 1.0 - smoothstep(0.016, 0.022, abs(fract(along / 0.29 + 0.5) - 0.5) * 0.29);
      float ribSide = smoothstep(0.022, 0.03, abs(fract(along / 0.29 + 0.5) - 0.5) * 0.29);
      float up = smoothstep(-0.62, 0.5, vObj.y);
      float grime = 0.75 + 0.5 * vnoise(vObj * 9.0) * (0.6 + 0.4 * vnoise(vObj * 31.0));
      vec3 lit = vec3(0.014, 0.018, 0.026) + (vec3(0.018, 0.085, 0.14) + uColI * 0.006) * up * up * (0.45 + 0.55 * saturate(0.5 + 0.8 * ni.y))
        + vec3(0.075, 0.042, 0.018) * max(dot(ni, normalize(vec3(0.35, 0.3, -1.0))), 0.0);
      lit += (vec3(0.022, 0.11, 0.19) + uColI * 0.005) * saturate(ni.y);
      float ao = 0.35 + 0.65 * smoothstep(-0.62, -0.1, vObj.y);
      vec3 inside = lit * max(ao, 0.8 * saturate(ni.y)) * grime * (1.0 + 0.9 * rib) * mix(0.72, 1.0, ribSide);
      o = vec4(inside + tpFront(glowAge, uEdgeK, vObj, uT) * 0.3 * (1.0 - 0.5 * uGlowS) + vec3(0.04, 0.55, 1.05) * facetRim * 0.4 * (1.0 - 0.8 * uGlowS), 1.0);
      return;
    }
  } else if (!gl_FrontFacing) ngo = -ngo;
  Surface s; vec3 emis = vec3(0.0);
  material(m, s, emis, ngo, vObj, dpx, dpy);
  vec3 ng = normalize(mat3(uModel) * ngo);
  s.n = normalize(mat3(uModel) * s.n);
  if (uDissolve == 0 && vPos.z < ${(DOOR.z - 0.6).toFixed(2)} && m != ${M.EMIT} && m != ${M.GLASS} && m != ${M.DECK} && m != ${M.SNOW} && m != ${M.ICE}){
    float sn = smoothstep(0.55, 0.86, ng.y + 0.2 * gnoise(vPos * 3.3) + 0.12 * gnoise(vPos * 11.0));
    float side = 1.0 - sn;
    float streak = smoothstep(0.42, 0.82, vnoise2(vec2((vPos.x + vPos.z) * 4.6, vPos.y * 0.8)));
    float blot = smoothstep(0.02, 0.5, gnoise(vPos * 1.6) + 0.45 * gnoise(vPos * 6.1));
    s.albedo *= 1.0 - side * (0.34 * streak + 0.3 * blot);
    s.albedo = mix(s.albedo, s.albedo * vec3(1.3, 0.66, 0.42), side * streak * smoothstep(0.05, 0.45, gnoise(vPos * 2.6 + 7.0)));
    s.albedo *= 1.0 - side * 0.4 * smoothstep(0.85, 0.05, vPos.y);
    s.albedo = mix(s.albedo, vec3(0.5, 0.55, 0.66) * (0.86 + 0.28 * vnoise(vPos * 7.0)), sn);
    s.rough = mix(s.rough, 0.7, sn); s.metal *= 1.0 - sn;
    s.n = normalize(mix(s.n, ng + 0.22 * vec3(gnoise(vPos * 9.0), 0.0, gnoise(vPos * 9.0 + 5.0)), sn));
    vec3 ex = vPos - vec3(4.95, 1.33, -16.83);
    float soot = (1.0 - smoothstep(0.1, 0.42, length(ex * vec3(1.0, 1.4, 1.0)) + 0.1 * gnoise(vPos * 13.0)));
    s.albedo *= 1.0 - 0.82 * soot; s.rough = mix(s.rough, 0.8, soot);
  }
  if ((m == ${M.DECK} || m == ${M.PLAT}) && ng.y > 0.7){
    if (uDeckFrost > 0.001){
      vec2 q = abs(vPos.xz) - vec2(0.94, 0.68);
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      float nz = gfbm(vec3(vPos.xz * 2.3, 5.0), 4) * 1.5 + gfbm(vec3(vPos.xz * 9.0, 9.0), 3) * 0.6;
      float fr = smoothstep(0.0, 0.45, uDeckFrost * 0.75 - d * 0.9 + nz - 0.22) * smoothstep(-0.45, -0.05, d);
      float ice = frostIce(vec3(vPos.x, 0.0, vPos.z), fr);
      ice = saturate(ice + exp(-sq((d - 0.22) / 0.035)) * uDeckFrost * smoothstep(-0.2, 0.5, nz + 0.2) * 0.7);
      vec3 np = vPos * 38.0;
      s.n = normalize(s.n + vec3(gnoise(np), gnoise(np + 11.3), gnoise(np + 23.1)) * 0.38 * ice);
      s.albedo = mix(s.albedo, vec3(0.3, 0.4, 0.53) * (0.78 + 0.44 * vnoise(vPos * 17.0)), ice * 0.66);
      s.rough = mix(s.rough, 0.5 + 0.22 * vnoise(vPos * 31.0), ice); s.metal *= 1.0 - ice;
    }
    for (int i = 0; i < 10; i++){
      vec4 K = uMarks[i];
      if (K.z + K.w <= 0.0) continue;
      vec2 r = vPos.xz - K.xy;
      float wide = max(K.w, 1.0), wk = min(K.w, 1.0);
      if (dot(r, r) > 0.04 * wide * wide) continue;
      float d = length(r) * max(1.0 + 0.8 * gnoise(vec3(r * 34.0, float(i))), 0.4);
      float pit = 1.0 - smoothstep(0.015, 0.075, d / wide);
      s.albedo *= 1.0 - 0.8 * pit * wk;
      s.albedo *= 1.0 - 0.6 * (1.0 - smoothstep(0.03, 0.16, d / wide + 0.035 * gnoise(vec3(r * 19.0, float(i) + 7.0)))) * wk;
      s.rough = mix(s.rough, 0.85, pit * wk);
      float bite = exp(-sq(d / 0.007));
      float lip = (1.0 - smoothstep(0.006, 0.034, d + 0.016 * gnoise(vec3(r * 85.0, float(i) * 3.0))))
        * smoothstep(0.25, 0.7, vnoise(vec3(r * 110.0, uT * 7.0 + float(i))));
      float bead = smoothstep(0.78, 0.86, vnoise2(r * 75.0 + float(i) * 3.1)) * (1.0 - smoothstep(0.02, 0.075, d));
      emis += (vec3(4.2, 2.8, 1.4) * bite + vec3(2.3, 0.6, 0.08) * lip + vec3(1.7, 0.42, 0.05) * bead) * K.z;
    }
  }
  if (m != ${M.DECK} && m != ${M.PLAT} && m != ${M.SHAFT}) s.ao *= mix(0.5, 1.0, smoothstep(0.0, 0.55, vPos.y + 0.12 * ng.y));
  if (uDissolve == 1){
    if (uFrost > 0.001){
      float fn = gnoise(vObj * 7.0) * 0.6 + gnoise(vObj * 23.0) * 0.35;
      vec3 q3 = vHalf - abs(vLoc);
      float mid = edgeDist(vLoc, vHalf), far = max(q3.x, max(q3.y, q3.z));
      float ed = max(mid - (m == ${M.CRATE} ? 0.072 : 0.008), 0.0);
      float up = smoothstep(0.35, 0.8, ng.y);
      float corner = exp(-length(vec2(ed, max(far - 0.09, 0.0))) * 7.0);
      float wide = abs(ngo.x) > 0.6 ? min(vHalf.y, vHalf.z) : abs(ngo.y) > 0.6 ? min(vHalf.x, vHalf.z) : min(vHalf.x, vHalf.y);
      float steel = m == ${M.CRATE} || m == ${M.PANEL} ? 1.0 : 1.2;
      float reach = uFrost * min(0.022 + 0.085 * up, wide * 0.24) * steel * (1.0 + 2.0 * corner) * max(1.0 + 1.1 * fn, 0.25) + 0.001;
      float grow = 1.0 - smoothstep(reach * 0.3, reach * 1.25, ed);
      float rime = smoothstep(0.007, 0.001, ed + 0.008 * fn) * smoothstep(0.2, 0.75, uFrost + 0.25 * fn) * smoothstep(-0.25, 0.3, fn);
      float ice = max(frostIce(vObj, grow * 0.7), rime * 0.78);
      float needles = pow(1.0 - abs(gnoise(vObj * vec3(31.0, 31.0, 47.0) + 5.0)), 5.0);
      needles = mix(needles, 0.17, smoothstep(0.15, 0.5, length(fwidth(vObj)) * 40.0));
      ice = max(ice, up * smoothstep(0.15, 0.75, uFrost) * (0.035 + 0.36 * needles * smoothstep(-0.25, 0.45, fn) * (0.12 + 0.88 * exp(-ed * 6.0))));
      ice = max(ice, frostIce(vObj, smoothstep(-0.12, -0.5, vObj.y) * uFrost * 0.45 * smoothstep(-0.15, 0.45, fn + 0.15)));
      ice *= 1.0 - 0.7 * step(0.64, vObj.z) * (1.0 - smoothstep(0.34, 0.4, abs(vObj.x)));
      vec3 np = vObj * 36.0;
      float crisp = 1.0 - smoothstep(0.12, 0.45, length(fwidth(np)) * 0.6);
      s.n = normalize(s.n + vec3(gnoise(np), gnoise(np + 11.3), gnoise(np + 23.1)) * 0.3 * ice * crisp);
      s.albedo = mix(s.albedo, vec3(0.5, 0.6, 0.74) * (0.82 + 0.36 * vnoise(vObj * 47.0)), min(ice * 0.82, 0.62));
      s.rough = mix(s.rough, 0.42 + 0.2 * vnoise(vObj * 29.0), ice); s.metal *= 1.0 - 0.7 * ice;
      vec3 gp = vObj * 150.0;
      float gfw = length(fwidth(gp));
      emis += vec3(0.55, 0.72, 0.95) * smoothstep(0.3, 0.7, ice) * step(0.987, hash13(floor(gp))) * (1.0 - smoothstep(0.8, 2.2, gfw)) * 0.8;
    }
  }
  vec3 v = normalize(uCamPos - vPos);
  float caseShade = 0.0;
  if (uDissolve == 0 && uCaseAO.y > 0.0){
    float gap = uCaseAO.x - vPos.y;
    vec2 q = abs(vPos.xz) - vec2(0.98, 0.73);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float soft = 0.045 + max(gap, 0.0) * 0.5;
    caseShade = uCaseAO.y * (1.0 - smoothstep(-soft, soft * 1.3, d)) * exp(-max(gap, 0.0) * 0.6)
      * (1.0 - smoothstep(0.02, 0.2, -gap)) * saturate(0.3 + ng.y);
  }
  if (m == ${M.PLAT}) emis *= 1.0 - 0.78 * caseShade;
  if (uScan.y > 0.0 && uDissolve == 0 && m != ${M.PLAT} && ng.y > 0.35 && abs(vPos.x) < 1.2){
    float h = (vPos.y - 0.27) / (${HEAD_Y.toFixed(2)} - 0.27);
    if (h > -0.05 && h < 1.0 && abs(vPos.z) < mix(0.87, 0.035, h)){
      float d = vPos.x - uScan.x;
      emis += vec3(0.12, 1.5, 2.3) * (exp(-sq(d / 0.012)) * 2.0 + exp(-sq(d / 0.08)) * 0.12) * uScan.y * smoothstep(0.35, 0.8, ng.y);
    }
  }
  if (m == ${M.PLAT} && uLift > 0.001 && ng.y > 0.7){
    float bx = max(abs(vObj.x) / 0.93, abs(vObj.z) / 0.68) + 0.05 * gnoise(vec3(vObj.xz * 7.0, uT * 3.0));
    float rim = smoothstep(0.68, 0.97, bx) * (1.0 - smoothstep(0.99, 1.18, bx));
    vec2 gl = abs(fract(vObj.xz / 0.15) - 0.5);
    float slot = 1.0 - smoothstep(0.02, 0.09 + fwidth(vObj.x) * 6.0, min(0.5 - gl.x, 0.5 - gl.y));
    float crawl = 0.4 + 1.2 * vnoise(vec3(vObj.x * 4.5, vObj.z * 4.5, uT * 7.0));
    emis += vec3(0.035, 0.6, 1.08) * (rim * (0.07 + 0.62 * slot) + 0.018 * (1.0 - smoothstep(0.6, 1.1, bx))) * crawl * crawl * 0.8 * uLift * (1.0 - 0.55 * caseShade);
  }
  if (uDissolve == 1 && m == ${M.CRATE} && abs(ngo.x) > 0.6) tpSunCut = 0.42;
  tpOwnCase = uDissolve == 1;
  if (uDissolve == 1){
    float arris = smoothstep(0.004, 0.1, 1.0 - max(abs(ngo.x), max(abs(ngo.y), abs(ngo.z))));
    s.rough = mix(s.rough, 0.86, arris * (0.45 + 0.55 * smoothstep(0.38, 0.62, vnoise(vObj * 5.0 + 2.0))));
  }
  vec3 col = tpLight(s, vPos, v, ng) * (1.0 - 0.88 * caseShade) + emis;
  if (vPos.z < ${(DOOR.z - 0.6).toFixed(2)}) col = fxAtmos(col, uCamPos, vPos);
  if (uDissolve == 1){
    float chamfer = smoothstep(0.004, 0.1, 1.0 - max(abs(ngo.x), max(abs(ngo.y), abs(ngo.z))));
    float fres = pow(1.0 - saturate(dot(s.n, v)), 3.0);
    float upFace = saturate(0.5 + 0.8 * s.n.y);
    float run = smoothstep(0.42, 0.78, vnoise(vObj * 3.3 + 5.0)) * (0.55 + 0.9 * vnoise(vObj * 11.0));
    float toward = saturate(1.6 * dot(s.n, normalize(vec3(0.0, 3.0, 0.0) - vPos)));
    col += vec3(0.04, 0.4, 0.68) * (fres * 0.04 + chamfer * 0.34 * fres * run * toward) * mix(0.15, 1.1, upFace * upFace) * uWrap;
    col += vec3(0.012, 0.22, 0.4) * smoothstep(-0.44, -0.63, vObj.y) * (0.03 + 0.9 * saturate(-ng.y)) * uLift
      * (0.08 + 1.3 * smoothstep(0.4, 0.66, vnoise(vObj * vec3(8.0, 3.0, 13.0) + 2.0)));
    col += tpFront(glowAge, uEdgeK, vObj, uT) * frontEdge * (0.45 - 0.33 * uGlowS) + vec3(0.05, 0.72, 1.6) * facetRim * (1.0 - 0.92 * uGlowS);
    if (uGlowS > 0.0 && glowAge < 0.9){
      float band = exp(-glowAge / 0.14) * smoothstep(0.54, 0.8, vnoise(vObj * 13.0 + vec3(0.0, uT * 2.5, 0.0)) * 0.7 + 0.3 * vnoise(vObj * 41.0));
      col += vec3(0.012, 0.2, 0.38) * band * uGlowS;
    }
    if (uLockAge > -0.05 && uLockAge < 1.6){
      float frame_ = max(step(0.82, abs(vObj.x)) * step(0.55, abs(vObj.z)), 1.0 - step(0.06, abs(abs(vObj.y) - 0.45)));
      float seam = exp(-edgeDist(vLoc, vHalf) / 0.0065) * smoothstep(0.45, 0.72, vnoise(vObj * 6.3 + 3.0) * 0.7 + 0.3 * vnoise(vObj * 23.0)) * frame_;
      float warm = smoothstep(-0.05, 0.04, uLockAge) * exp(-max(uLockAge, 0.0) * 2.8) * (1.0 - smoothstep(1.2, 1.6, uLockAge));
      col += mix(vec3(1.0, 0.27, 0.015), vec3(1.9, 0.75, 0.08), seam * warm) * seam * warm * 0.6;
    }
    if (uLockAge > 0.0 && uLockAge < 0.75){
      float ed = edgeDist(vLoc, vHalf);
      float strip = smoothstep(0.56, 0.74, vnoise(vObj * 4.1 + 17.0) * 0.72 + 0.28 * vnoise(vObj * 19.0 + vec3(0.0, uLockAge * 7.0, 0.0)));
      vec3 rimTint = mix(vec3(0.36, 1.35, 2.05), vec3(1.25, 0.46, 0.07), smoothstep(0.04, 0.32, uLockAge));
      col += rimTint * chamfer * strip * exp(-uLockAge * 7.0) * (1.0 - smoothstep(0.45, 0.6, uLockAge)) * upFace * (m == ${M.ARMOR} ? 0.24 : 0.14);
      float patchy = smoothstep(0.46, 0.8, vnoise(vObj * 2.9 + vec3(0.0, uLockAge, 0.0)));
      float needle = frostIce(vObj * 1.3 + 7.0, 0.55) * exp(-ed / 0.035);
      vec3 heatTint = mix(vec3(0.6, 1.0, 1.3), vec3(1.3, 0.48, 0.08), smoothstep(0.03, 0.24, uLockAge));
      col += heatTint * exp(-uLockAge * 6.5) * (patchy * (0.012 + 0.07 * s.albedo.r) + needle * 0.09);
    }
  }
  o = vec4(col, 1.0);
}`;

  const FLOOR_FS = `
#include <tpLight>
uniform sampler2D uRefl;
uniform float uT, uDeckFrost;
uniform vec4 uScorch[4];
in vec3 vPos;
out vec4 o;

float line2(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float digit7(vec2 q){
  float top = max(abs(q.x) - 0.55, abs(q.y - 0.85) - 0.15);
  return min(top, line2(q, vec2(0.42, 0.8), vec2(-0.16, -0.96)) - 0.15);
}
float aaBand(float d, float w){ float fw = fwidth(d) + 1e-4; return 1.0 - smoothstep(w - fw, w + fw, abs(d)); }
${cableShadeGLSL()}

void main(){
  vec3 p = vPos, ng = vec3(0.0, 1.0, 0.0);
  vec3 dpx = dFdx(p), dpy = dFdy(p);
  Surface s = fxGround(MAT_CONCRETE, p, ng, 1.3, dpx, dpy);
  vec2 q = p.xz;
  float m1 = gfbm(vec3(q * 0.31, 1.0), 4), m2 = gfbm(vec3(q * 1.45, 4.0), 4), m3 = gfbm(vec3(q * 6.0, 2.0), 3);
  float m0 = gfbm(vec3(q * 0.13 + 7.0, 3.0), 3);
  float pits = saturate((1.0 - s.ao) / 0.6) * (1.0 - smoothstep(0.08, 0.34, gfbm(vec3(q * 2.2, 91.0), 3)));
  s.albedo /= 1.0 - 0.2 * pits; s.ao = mix(s.ao, 1.0, 0.45 * pits);
  s.albedo = mix(vec3(0.215, 0.208, 0.196), s.albedo, 0.62 + 0.33 * smoothstep(-0.2, 0.3, m2));
  s.albedo *= 0.56 + 0.3 * m1 + 0.12 * m2 + 0.16 * m0;
  s.albedo *= vec3(0.96, 0.99, 1.04);
  float rough = 0.2 + 0.2 * smoothstep(-0.25, 0.35, m1 + 0.5 * m2) + 0.26 * smoothstep(-0.12, 0.3, m0 + 0.35 * m2) + 0.1 * m3;
  s.n = normalize(mix(ng, s.n, 0.1));
  float gfw = length(fwidth(q));
  float gk = 1.0 - smoothstep(0.006, 0.022, gfw), gk2 = 1.0 - smoothstep(0.02, 0.06, gfw);
  float ag = vnoise2(q * 61.0 + 3.0), ag2 = vnoise2(q * 23.0 + 17.0);
  float stones = 1.0 + gk * 0.6 * (smoothstep(0.66, 0.86, ag) - smoothstep(0.34, 0.14, ag)) + gk2 * 0.22 * (ag2 - 0.5);
  s.albedo *= stones;
  rough = clamp(rough + gk * 0.26 * (ag - 0.5) + gk2 * 0.2 * (vnoise2(q * 9.0 + 5.0) - 0.45), 0.02, 1.0);
  s.n = normalize(s.n + gk * 0.02 * vec3(gnoise(vec3(q * 41.0, 3.0)), 0.0, gnoise(vec3(q * 41.0, 9.0))));
  s.n = normalize(s.n + vec3(gnoise(vec3(q * 0.9, 13.0)) + 0.8 * gnoise(vec3(q * 3.1, 19.0)), 0.0, gnoise(vec3(q * 0.9, 23.0)) + 0.8 * gnoise(vec3(q * 3.1, 29.0))) * 0.009);
  float h0 = vnoise2(q * 27.0 + 7.0), hx = vnoise2(q * 27.0 + vec2(7.35, 7.0)), hz = vnoise2(q * 27.0 + vec2(7.0, 7.35));
  float gk3 = 1.0 - smoothstep(0.012, 0.035, gfw);
  s.n = normalize(s.n + gk3 * 0.05 * vec3(h0 - hx, 0.0, h0 - hz) * smoothstep(0.35, 0.75, vnoise2(q * 2.3 + 1.0)));
  float pit = gk3 * smoothstep(0.73, 0.9, h0);
  s.albedo *= 1.0 - 0.3 * pit;
  rough = clamp(rough + 0.2 * pit, 0.02, 1.0);
  float grain = max(stones * (1.0 - 0.3 * pit), 0.3);
  vec2 sg = (q - vec2(1.7, 1.1)) / 3.6;
  vec2 sf = abs(fract(sg) - 0.5);
  float joint = max(aaBand((0.5 - sf.x) * 3.6, 0.008), aaBand((0.5 - sf.y) * 3.6, 0.008));
  vec3 slabId = hashI3(ivec3(ivec2(floor(sg)) + 40, 5));
  s.albedo *= 0.86 + 0.28 * slabId.x;
  s.albedo *= 1.0 - 0.7 * joint; s.ao *= 1.0 - 0.45 * joint; rough = mix(rough, 0.85, joint);
  float cfw = length(fwidth(q)) * 0.55 + 1e-5;
  float run = smoothstep(0.0, 0.3, gfbm(vec3(q * 0.45, 51.0), 3) + 0.12), crack = 0.0;
  if (run > 0.001){
    vec2 cq = q + 0.45 * vec2(gfbm(vec3(q * 0.8, 31.0), 2), gfbm(vec3(q * 0.8, 37.0), 2)) + 0.05 * vec2(gnoise(vec3(q * 7.0, 41.0)), gnoise(vec3(q * 7.0, 43.0)))
      + 0.014 * vec2(gnoise(vec3(q * 31.0, 45.0)), gnoise(vec3(q * 31.0, 49.0)));
    vec3 wc = worley2(cq * 0.52);
    float cwide = (0.0025 + 0.01 * smoothstep(0.1, 0.55, gfbm(vec3(q * 1.1, 47.0), 2))) * (0.25 + 1.5 * vnoise2(q * 11.0));
    float band = wc.y - wc.x;
    crack = (1.0 - smoothstep(cwide, cwide + cfw, band)) * run * min(1.0, 0.012 / cfw + 0.35);
    float spall = (1.0 - smoothstep(cwide * 2.0, cwide * 4.0 + cfw, band)) * (1.0 - crack) * run * smoothstep(0.45, 0.75, vnoise2(q * 19.0 + 3.0));
    s.albedo = mix(s.albedo, s.albedo * 1.28 + 0.008, spall * 0.7); rough = mix(rough, 0.75, spall * 0.6);
  }
  float cdeep = 0.22 + 0.4 * smoothstep(-0.25, 0.3, gfbm(vec3(q * 2.7, 53.0), 2));
  s.albedo *= 1.0 - cdeep * crack; s.ao *= 1.0 - 0.3 * crack; rough = mix(rough, 0.8, crack);

  float chips = smoothstep(0.14, 0.42, gfbm(vec3(q * 2.6, 9.0), 4) + 0.35 * m3);
  float paintW = 0.0; vec3 paint = vec3(0.0);
  vec2 a = abs(q);
  float oct = max(max(a.x - 3.25, a.y - 2.65), (a.x + a.y - 5.0) * 0.7071);
  float border = aaBand(oct, 0.11);
  if (border > 0.001){
    float st = step(0.5, fract((q.x + q.y) * 2.1));
    paint = mix(vec3(0.02), vec3(0.46, 0.28, 0.015), st); paintW = max(paintW, border);
  }
  float inner = aaBand(oct + 0.22, 0.018);
  if (inner > paintW){ paint = vec3(0.46, 0.28, 0.015); paintW = inner; }
  vec2 da = vec2(0.35, -2.75), db = vec2(2.95, -10.0);
  vec2 dir = normalize(db - da), side = vec2(-dir.y, dir.x);
  float lane = max(aaBand(line2(q, da - side * 1.35, db - side * 1.35), 0.055), aaBand(line2(q, da + side * 1.35, db + side * 1.35), 0.055));
  if (lane > paintW){ paint = vec3(0.46, 0.28, 0.015); paintW = lane; }
  float along = dot(q - da, dir), across = dot(q - da, side);
  float arrow = step(abs(fract(along / 2.2) - 0.5), 0.16) * step(abs(across), 0.34 - (fract(along / 2.2) - 0.34) * 1.0) * step(0.8, along) * step(along, 6.4);
  float chevron = arrow * (1.0 - step(abs(across), 0.34 - (fract(along / 2.2) - 0.34) - 0.16));
  if (chevron > paintW){ paint = vec3(0.5, 0.48, 0.42); paintW = chevron * 0.85; }
  float stop = step(abs(q.y + 8.75), 0.1) * step(abs(q.x - 2.9), 2.6);
  if (stop > paintW){ paint = vec3(0.55, 0.54, 0.5); paintW = stop; }
  vec2 dq = mat2(0.921, -0.39, 0.39, 0.921) * (q - vec2(4.5, -0.9));
  float num = 1.0 - smoothstep(-0.008, 0.008, digit7(vec2(dq.x, -dq.y) / 0.62) * 0.62);
  if (num > paintW){ paint = vec3(0.5, 0.48, 0.42); paintW = num; }
  float walk = aaBand(q.x + 6.7, 0.05) * step(0.45, fract(q.y * 1.1));
  if (walk > paintW){ paint = vec3(0.1, 0.3, 0.16); paintW = walk; }
  float flake = paintW > 0.001 ? smoothstep(0.1, 0.3, gfbm(vec3(q * 13.0, 61.0), 2) + 0.5 * gfbm(vec3(q * 1.7, 63.0), 2)) : 0.0;
  paintW *= (1.0 - 0.85 * chips) * (1.0 - 0.75 * flake);
  s.albedo = mix(s.albedo, paint * (0.8 + 0.4 * s.height) * (0.75 + 0.35 * smoothstep(-0.3, 0.3, m2)), paintW);
  rough = mix(rough, 0.45, paintW);

  float tyre = 0.0;
  for (int i = 0; i < 2; i++){
    float x = q.x - (1.9 + 1.15 * float(i) + 0.035 * sq(q.y + 3.0) - 0.22 * q.y);
    if (abs(x) < 0.17 && q.y < 5.5) tyre = max(tyre, (1.0 - smoothstep(0.11, 0.17, abs(x))) * smoothstep(-0.25, 0.3, gfbm(vec3(q * vec2(11.0, 1.4), 3.0 + float(i)), 3)));
  }
  s.albedo *= 1.0 - 0.45 * tyre; rough = mix(rough, 0.3, tyre * 0.5);
  float polish = (1.0 - smoothstep(0.25, 0.75, abs(abs(across) - 0.72) + 0.3 * m2)) * step(0.4, along) * step(along, 7.5);
  rough -= 0.08 * polish;
  float drag = 0.0;
  if (a.x < 4.2 && a.y < 3.6){
    vec4 D[5] = vec4[](vec4(2.5, 1.2, 3.9, 2.3), vec4(2.45, 1.45, 3.7, 2.75), vec4(-2.6, 0.9, -3.8, 2.2), vec4(0.9, 2.15, 1.5, 3.5), vec4(-1.3, 2.1, -1.0, 3.2));
    for (int i = 0; i < 5; i++){
      vec2 bend = 0.09 * vec2(gnoise(vec3(q * 1.7, float(i) * 3.0)), gnoise(vec3(q * 1.7, float(i) * 3.0 + 9.0)));
      float d = line2(q + bend, D[i].xy, D[i].zw);
      drag = max(drag, (1.0 - smoothstep(0.004, 0.011 + cfw, d)) * smoothstep(0.25, 0.7, vnoise2(q * 6.0 + float(i) * 7.0)));
    }
  }
  s.albedo *= 1.0 + 0.35 * drag; rough = mix(rough, 0.6, drag * 0.7);
  vec2 wq = q + 0.6 * vec2(gfbm(vec3(q * 0.9, 21.0), 3), gfbm(vec3(q * 0.9, 27.0), 3));
  float oil = smoothstep(0.27, 0.42, gfbm(vec3(wq * 0.62, 8.0), 5));
  vec3 slick[4] = vec3[](vec3(-6.5, -0.35, 0.6), vec3(5.0, -5.3, 0.55), vec3(-2.35, 2.75, 0.4), vec3(3.55, 0.75, 0.34));
  for (int i = 0; i < 4; i++){
    vec2 r = q - slick[i].xy;
    float d = length(r * vec2(1.0, 1.25)) / slick[i].z;
    if (d > 2.6) continue;
    oil = max(oil, 1.0 - smoothstep(0.55, 1.05, d + 0.9 * gfbm(vec3(q * 4.3, float(i) * 7.0), 4)));
    oil = max(oil, smoothstep(0.68, 0.8, vnoise2(q * 17.0 + float(i) * 5.0)) * (1.0 - smoothstep(1.0, 2.4, d)) * 0.8);
  }
  s.albedo *= 1.0 - 0.55 * oil; rough = mix(rough, 0.09, oil);
  float scr = smoothstep(0.8, 0.92, vnoise2(vec2(dot(q, vec2(0.8, 0.6)) * 70.0, dot(q, vec2(-0.6, 0.8)) * 1.7))) * smoothstep(0.5, 0.8, vnoise2(q * 0.8));
  s.albedo *= 1.0 + 0.45 * scr; rough = mix(rough, 0.5, scr * 0.5);
  float wallD = min(min(q.x + 11.0, 12.0 - q.x), q.y + 10.0);
  float dust = wallD < 2.0 ? smoothstep(1.3, 0.1, wallD + 0.6 * gfbm(vec3(q * 2.0, 2.0), 3)) : 0.0;
  s.albedo = mix(s.albedo, vec3(0.11, 0.09, 0.07), dust * 0.55); rough = mix(rough, 0.8, dust);
  float wetZone = smoothstep(-3.6, -8.4, q.y) * smoothstep(-1.7, 0.6, q.x) * smoothstep(8.6, 5.6, q.x);
  float lie = wetZone > 0.001 ? gfbm(vec3(wq * vec2(0.42, 0.6), 33.0), 5) + 0.42 * wetZone - 0.25 : -1.0;
  float water = smoothstep(0.03, 0.062, lie);
  float soaked = smoothstep(-0.09, 0.03, lie);
  s.albedo *= (1.0 - 0.32 * soaked) * (1.0 - 0.3 * water); rough = mix(mix(rough, min(rough, 0.3), soaked), 0.02, water);
  float zin = q.y - (${DOOR.z.toFixed(2)});
  float snowT = 0.0, slush = 0.0;
  if (zin > 0.0 && zin < 4.5 && abs(q.x - ${((DOOR.x0 + DOOR.x1) / 2).toFixed(2)}) < 3.8){
    float inDoor = smoothstep(3.75, 3.1, abs(q.x - ${((DOOR.x0 + DOOR.x1) / 2).toFixed(2)}));
    float reach = 0.3 + 1.1 * max(gfbm(vec3(q.x * 0.8, 3.0, 5.0), 3) + 0.3, 0.0) + 0.7 * exp(-sq((q.x - 0.5) / 0.9));
    float edge = zin - reach + 0.5 * gfbm(vec3(q * 2.3, 71.0), 3) + 0.12 * gfbm(vec3(q * 11.0, 73.0), 2);
    float crumbs = smoothstep(0.55, 0.7, vnoise2(q * 9.0) * 0.6 + vnoise2(q * 23.0) * 0.45) * (1.0 - smoothstep(0.0, 0.75, edge));
    snowT = inDoor * max(1.0 - smoothstep(-0.28, 0.02, edge), crumbs * 0.9);
    slush = inDoor * (1.0 - smoothstep(0.02, 0.6, edge)) * (1.0 - snowT);
  }
  float tug = 0.0;
  if (zin > 0.0 && zin < 9.0 && q.x > -3.7 && q.x < 7.3){
    for (int i = 0; i < 2; i++){
      float cx = i == 0 ? 2.0 - 0.06 * zin * zin : 4.25 + 0.05 * zin + 0.022 * zin * zin;
      for (int k = -1; k <= 1; k += 2){
        float d = abs(q.x - cx - float(k) * 0.52);
        if (d > 0.125) continue;
        float tread = 0.5 + 0.5 * step(0.42, fract((q.y + d * 1.3) * 5.5));
        tug = max(tug, (1.0 - smoothstep(0.085, 0.125, d)) * tread * smoothstep(8.6 - 2.4 * float(i), 0.6, zin)
          * smoothstep(-0.3, 0.2, gfbm(vec3(q * vec2(6.0, 1.2), 81.0 + float(i)), 3)));
      }
    }
  }
  snowT *= 1.0 - 0.85 * tug;
  water = max(water * (1.0 - snowT), slush * 0.8);
  s.albedo *= (1.0 - 0.42 * slush) * (1.0 - 0.55 * tug);
  rough = mix(rough, 0.05, max(slush, tug * 0.85));
  s.albedo = mix(s.albedo, vec3(0.5, 0.56, 0.68) * (0.82 + 0.36 * vnoise2(q * 37.0)) * (0.92 + 0.16 * vnoise2(q * 7.0)), snowT);
  rough = mix(rough, 0.72, snowT);
  if (snowT > 0.0) s.n = normalize(mix(s.n, ng + 0.4 * vec3(gnoise(vec3(q * 9.0, 1.0)), 0.0, gnoise(vec3(q * 9.0, 9.0))), snowT));
  float padW = max(max(abs(q.x) - 2.38, abs(q.y) - 1.83), (abs(q.x) + abs(q.y) - 3.55) * 0.7071);
  if (padW < 0.95 && padW > -0.1){
    float film = (1.0 - smoothstep(0.04, 0.42 + 0.5 * gfbm(vec3(q * 2.1, 61.0), 3), padW)) * smoothstep(-0.2, 0.16, gfbm(vec3(q * 1.3, 67.0), 3) + 0.04);
    water = max(water, 0.8 * film); s.albedo *= 1.0 - 0.32 * film; rough = mix(rough, 0.035, film);
  }
  s.n = normalize(mix(s.n, ng, water));
  s.albedo /= mix(1.0, grain, max(water, smoothstep(0.27, 0.15, rough)));
  if (uDeckFrost > 0.001){
    vec2 e = max(abs(q) - vec2(2.3, 1.75), 0.0);
    float d = length(e);
    float nz = gfbm(vec3(q * 1.1, 13.0), 4) * 1.7 + gfbm(vec3(q * 5.0, 17.0), 3) * 0.6;
    float damp = smoothstep(0.0, 0.25, uDeckFrost * 0.55 - d * 0.75 + nz - 0.2) * step(d, 1.6);
    s.albedo *= 1.0 - 0.3 * damp; rough = mix(rough, 0.05, damp * 0.8);
  }
  vec3 ember = vec3(0.0);
  for (int i = 0; i < 4; i++){
    vec4 K = uScorch[i];
    if (K.z + K.w <= 0.001) continue;
    vec2 r = q - K.xy;
    if (dot(r, r) > 1.3) continue;
    vec2 dir = normalize(K.xy), a = vec2(dot(r, dir), dot(r, vec2(-dir.y, dir.x)));
    vec2 w = a + 0.22 * vec2(gfbm(vec3(a * 4.3, float(i) * 3.0), 3), gfbm(vec3(a * 4.3 + 7.0, float(i) * 3.0), 3));
    float body = length(vec2(w.x / (w.x > 0.0 ? 0.34 : 0.13), w.y / 0.15)) + 0.8 * gfbm(vec3(w * vec2(8.0, 14.0), 2.0 + float(i)), 4);
    float blot = 1.0 - smoothstep(0.45, 1.05, body);
    float streak = (1.0 - smoothstep(0.02, 0.2, abs(gnoise(vec3(w.y * 17.0, a.x * 2.1, float(i) * 5.0 + 0.5)))))
      * smoothstep(0.04, 0.22, a.x) * (1.0 - smoothstep(0.38, 0.82, a.x + 0.25 * gnoise(vec3(w.y * 9.0, 1.0, float(i))))) * (1.0 - smoothstep(0.08, 0.22, abs(w.y)));
    float speck = smoothstep(0.76, 0.9, vnoise2(r * 31.0 + float(i) * 9.0)) * (1.0 - smoothstep(0.2, 0.75, length(vec2(a.x * 0.55 - 0.1, a.y * 1.4))));
    float soot = max(max(blot, streak * 0.75), speck * 0.6) * K.w;
    s.albedo *= 1.0 - 0.82 * soot; rough = mix(rough, 0.8, soot);
    if (K.z > 0.004 && body < 1.0){
      vec2 g = r * 27.0 + 0.3 * vec2(gnoise(vec3(r * 40.0, 1.0)), gnoise(vec3(r * 40.0, 9.0)));
      float fw = length(fwidth(r * 27.0)) + 1e-4;
      vec3 wv = worley2(g + float(i) * 13.7);
      float fiss = (1.0 - smoothstep(0.03, 0.09 + fw, wv.y - wv.x)) * min(1.0, 0.45 / (0.3 + fw));
      float heart = 1.0 - smoothstep(0.1, 0.9, body);
      ember += vec3(2.1, 0.5, 0.06) * K.z * heart * (fiss * heart * (0.12 + 1.3 * smoothstep(0.38, 0.74, vnoise2(r * 11.0))) + 0.14 * heart * vnoise2(r * 23.0));
    }
  }
  s.rough = clamp(rough, 0.02, 1.0); s.metal = 0.0;

  float ao = 1.0;
  for (int i = 0; i < 18; i++){
    vec4 H = uOccH[i];
    if (H.w <= 0.001) continue;
    vec4 C = uOccP[i];
    vec3 r = p - C.xyz;
    float cs = cos(C.w), sn = sin(C.w);
    r.xz = mat2(cs, sn, -sn, cs) * r.xz;
    float d = sdBox(r, H.xyz);
    if (H.x < 0.3 && H.z < 0.3){
      float rd_ = length(r.xz) - H.x - 0.02;
      ao *= mix(0.3, 1.0, smoothstep(-0.02, 0.11, rd_)) * mix(0.68, 1.0, smoothstep(0.0, 0.42, rd_));
    } else ao *= 1.0 - 0.55 * H.w * (1.0 - smoothstep(-0.05, 0.55, d));
  }
  ao *= mix(0.55, 1.0, smoothstep(0.0, 1.6, wallD));
  ao *= cableShade(q);
  float padD = max(max(a.x - 2.38, a.y - 1.83), (a.x + a.y - 3.55) * 0.7071);
  ao *= mix(0.38, 1.0, smoothstep(-0.02, 0.24, padD)) * mix(0.78, 1.0, smoothstep(0.08, 0.85, padD));
  s.ao *= ao;

  vec3 v = normalize(uCamPos - p);
  vec3 col = tpLight(s, p, v, ng) + ember;
  float NoV = max(dot(s.n, v), 0.03);
  float F = 0.035 + (max(1.0 - s.rough, 0.035) - 0.035) * pow(1.0 - NoV, 5.0);
  vec2 uv = gl_FragCoord.xy / uViewport + s.n.xz * vec2(0.05, 0.03) * (1.0 - water);
  float lod = s.rough * 7.5 - 0.3;
  vec2 px = exp2(max(lod, 0.0)) / vec2(textureSize(uRefl, 0));
  vec3 refl = textureLod(uRefl, uv, lod).rgb * 0.36;
  refl += textureLod(uRefl, uv + px * vec2(0.7, 0.45), lod).rgb * 0.16 + textureLod(uRefl, uv - px * vec2(0.7, 0.45), lod).rgb * 0.16;
  refl += textureLod(uRefl, uv + px * vec2(-0.4, 0.9), lod).rgb * 0.16 + textureLod(uRefl, uv - px * vec2(-0.4, 0.9), lod).rgb * 0.16;
  float gloss = sq(1.0 - s.rough);
  float reflK = mix(F * 0.62, F, water) * mix(mix(0.35, 1.0, gloss), 1.0, water) * mix(1.0, ao, 0.6);
  col = col * (1.0 - reflK * 0.5) + refl * reflK;
  if (uColI.g > 0.001){
    vec3 r = reflect(-v, s.n); r.y = max(r.y, 0.02); r = normalize(r);
    float g = tpGlow(p, r, 14.0, vec3(0.0, 0.8, 0.0), 0.35) + tpGlow(p, r, 14.0, vec3(0.0, 1.8, 0.0), 0.45) + tpGlow(p, r, 14.0, vec3(0.0, 2.7, 0.0), 0.5);
    col += uColI * g * F * gloss * 0.011;
  }
  o = vec4(col, 1.0);
}`;

  const FLOOR_VS = `
#include <camera>
layout(location = 0) in vec3 aPos;
out vec3 vPos;
void main(){ vPos = aPos; gl_Position = uViewProj * vec4(aPos, 1.0); }`;

  const HAZE_FS = `
#include <scenedepth>
#include <noise>
#include <noisetex>
#include <sdf>
#include <shadowmap>
const vec3 BAY_L[${BAY_LAMPS.length}] = vec3[](${BAY_LAMPS.map((l) => `vec3(${l.map((x) => x.toFixed(2)).join(', ')})`).join(', ')});
float shaftLit(vec3 p){
  vec4 c = uShadowVP * vec4(p, 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0))) || q.z > 1.0) return 1.0;
  return texture(uShadowMap, vec3(q.xy, q.z - uShadowInfo.z * 2.0));
}
uniform vec4 uLampP[4], uLampC[4], uLampD[4];
uniform vec4 uPtP[16], uPtC[16];
uniform vec4 uSegA[12], uSegB[12], uSegC[12];
uniform int uSegN, uSegGlow;
uniform vec3 uColI;
uniform vec3 uTpSun, uSunCol;
uniform float uT, uFrame;
uniform float uColOn, uColTop, uColBot, uSqueeze, uFlow, uPool, uTwist, uSnatch, uPop;
uniform float uShaftK;
uniform vec4 uStrand[5];
uniform float uStrandK, uStrandDir, uStrandPinch, uStrandFunnel, uStrandW;
uniform float uFold;
uniform vec2 uScan;
uniform float uLens;
uniform float uAfter, uAge;
uniform vec4 uCargo;
uniform vec4 uPuff[12], uPuffC[12];
uniform int uPuffN;
out vec4 o;

float tpGlow(vec3 ro, vec3 rd, float tmax, vec3 lp, float rad){
  vec3 q = lp - ro; float b = dot(q, rd);
  float h = sqrt(max(dot(q, q) - b * b, 0.0) + rad * rad);
  return (atan((tmax - b) / h) - atan(-b / h)) / h;
}
float gate(vec3 p){
  float s = (${DOOR.z.toFixed(2)} - p.z) / uTpSun.z;
  vec3 q = p + uTpSun * s;
  return smoothstep(-0.12, 0.12, q.x - (${DOOR.x0.toFixed(2)})) * smoothstep(-0.12, 0.12, ${DOOR.x1.toFixed(2)} - q.x)
       * smoothstep(-0.12, 0.12, ${DOOR.h.toFixed(2)} - q.y) * step(0.0, q.y);
}
float tpSteamBase(vec3 d){ return (noiseT(d * 0.36).r - 0.745) * 2.9 + (noiseT(d * 0.98 + 0.37).g - 0.478) * 1.25; }
float tpSteam(vec3 d, float e){ return e < 0.02 ? 0.0 : smoothstep(0.0, 0.44, tpSteamBase(d) + (noiseT(d * 2.9 + 0.71).g - 0.478) * 0.85 + e * 0.8 - 0.44); }
float tpSteamShade(vec3 d, float e){ return smoothstep(0.0, 0.44, tpSteamBase(d) + e * 0.8 - 0.44); }
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float far = min(sceneDistance(uv), 34.0);
  float tw = rd.z < -1e-4 ? (${DOOR.z.toFixed(2)} - ro.z) / rd.z : 1e9;
  float tin = min(far, max(tw, 0.0));
  float jit = ign(gl_FragCoord.xy + 5.588238 * uFrame);
  vec3 col = vec3(0.0);
  float mu = dot(rd, uTpSun);
  float ph = min(0.25 + 0.75 * (1.0 - 0.36) / pow(1.36 - 1.2 * mu, 1.5) * 0.25, 0.8);
  float ds = tin / 26.0, lit = -1.0;
  for (int i = 0; i < 26; i++){
    vec3 p = ro + rd * ((float(i) + jit) * ds);
    float g = gate(p);
    if (g <= 0.0) continue;
    float w = uT * ${(TAU / DUR).toFixed(6)};
    float dust = 0.01 + 1.6 * smoothstep(0.36, 0.8, vnoise(p * 0.75 + vec3(cos(w), sin(w), sin(2.0 * w)) * 0.3)) * (0.55 + 0.9 * vnoise(p * 2.7 - vec3(sin(w), cos(2.0 * w), cos(w)) * 0.45));
    if (lit < 0.0 || (i & 1) == 0) lit = shaftLit(p);
    col += uSunCol * g * lit * dust * ds * ph * uShaftK;
  }
  if (rd.x < -1e-3){
    float ta = (-11.0 - ro.x) / rd.x;
    vec3 pa = ro + rd * ta;
    float dist = sceneDistance(uv);
    if (pa.z < -3.0 && pa.z > -9.0 && pa.y < 4.2 && dist > ta){
      float tb = min(dist, 60.0);
      for (int i = 0; i < ${BAY_LAMPS.length}; i++){
        vec3 q = BAY_L[i] - ro; float b = dot(q, rd), h = sqrt(max(dot(q, q) - b * b, 0.0) + 0.36);
        float g = (atan((tb - b) / h) - atan((ta - b) / h)) / h;
        vec3 c = ro + rd * clamp(b, ta, tb) - BAY_L[i];
        float under = -c.y / max(length(c), 1e-3);
        col += vec3(1.0, 0.77, 0.5) * g * (0.06 + smoothstep(0.35, 0.95, under)) * 0.0135;
      }
      col += vec3(0.007, 0.012, 0.028) * (1.0 - exp(-(tb - ta) * 0.05));
    }
  }
  for (int i = 0; i < 4; i++){
    vec3 lp = uLampP[i].xyz;
    vec3 q = lp - ro; float b = clamp(dot(q, rd), 0.0, tin);
    vec3 c = ro + rd * b - lp;
    float cone = smoothstep(uLampD[i].w - 0.12, 1.0, dot(normalize(c + uLampD[i].xyz * 0.35), uLampD[i].xyz));
    col += uLampC[i].rgb * tpGlow(ro, rd, tin, lp + uLampD[i].xyz * 0.5, 0.55) * cone * 0.0012;
  }
  for (int i = 0; i < 16; i++){
    if (uPtC[i].r + uPtC[i].g + uPtC[i].b <= 0.0) continue;
    col += uPtC[i].rgb * uPtC[i].a * tpGlow(ro, rd, tin, uPtP[i].xyz, max(uPtP[i].w, 0.12)) * 0.0018;
  }
  for (int i = 0; i < uSegGlow; i++){
    vec3 a = uSegA[i].xyz, b = uSegB[i].xyz;
    float g = 0.0;
    for (int k = 0; k < 3; k++) g += tpGlow(ro, rd, tin, mix(a, b, (float(k) + 0.5) / 3.0), 0.28);
    col += uSegC[i].rgb * g * 0.0003;
  }
  if (uPop > 0.001){
    vec3 hp = vec3(0.0, ${(HEAD_Y - 0.25).toFixed(2)}, 0.0);
    float along = dot(hp - ro, rd), off2 = along < tin ? dot(hp - ro - rd * along, hp - ro - rd * along) : 1e3;
    col += vec3(0.55, 0.8, 1.0) * uPop * (2.2 * exp(-off2 / 0.008) + 0.22 * exp(-off2 / 0.08) + 0.02 * exp(-off2 / 0.7));
  }
  if (uColI.g > 0.001){
    float g = 0.0;
    for (int k = 0; k < 5; k++) g += tpGlow(ro, rd, tin, vec3(0.0, 0.6 + 0.7 * float(k), 0.0), 0.62);
    float axisD = length(ro.xz - rd.xz * (dot(ro.xz, rd.xz) / max(dot(rd.xz, rd.xz), 1e-4)));
    col += uColI * g * 0.0001 * exp(-max(axisD - 1.2, 0.0) / 0.8);
  }
  vec3 hit = abs(ro + rd * far - uCargo.xyz) - vec3(0.985, 0.6, 0.74);
  float onCase = uCargo.w * (1.0 - smoothstep(-0.015, 0.07, max(hit.x, max(hit.y, hit.z))));
  col *= 1.0 - 0.6 * onCase;
  if (uLens > 0.001){
    float yTop = uColTop - 0.03;
    vec3 shaft = vec3(0.0);
    float dd = max(dot(rd.xz, rd.xz), 0.02);
    for (int i = 0; i < 24; i++){
      vec2 l0 = vec2(-0.8 + 0.32 * float(i % 6), -0.54 + 0.36 * float(i / 6));
      float tc = -dot(ro.xz - l0, rd.xz) / dd;
      vec2 l = l0 * (1.0 - 0.55 * clamp((yTop - ro.y - rd.y * tc) / (yTop - 0.27), 0.0, 1.0));
      tc = -dot(ro.xz - l, rd.xz) / dd;
      if (tc < 0.0 || tc > far) continue;
      vec3 p = ro + rd * tc;
      if (p.y < uColBot - 0.02 || p.y > yTop) continue;
      float h = clamp((yTop - p.y) / (yTop - 0.27), 0.0, 1.0);
      float sig = mix(0.036, 0.13, h) * (1.0 - 0.4 * uSqueeze) * (0.6 + 0.85 * hash11(float(i) * 3.17 + 1.0));
      float dist = length(p.xz - l);
      if (dist > sig * 2.8) continue;
      float g = exp(-sq(dist / sig)) * 1.7724 / sqrt(dd) * (0.05 / sig);
      float fl = 1.0 + 0.16 * (vnoise2(vec2(uT * 9.0 + float(i) * 5.7, float(i) * 1.3)) - 0.5);
      float n1 = vnoise(vec3(l * 17.0 + 3.0, p.y * 1.1 + uFlow * 2.2 + float(i)));
      float murk = vnoise(vec3(p.x * 9.0, p.y * 5.0 + uFlow * 4.0, p.z * 9.0));
      float run = (0.45 + 1.0 * smoothstep(0.3, 0.8, n1)) * fl * (0.4 + 1.2 * hash11(float(i) * 5.3 + 2.0)) * (0.35 + 1.45 * murk * murk * 1.6);
      run *= 0.18 + 1.6 * smoothstep(0.46, 0.7, vnoise(vec3(float(i) * 3.7, uT * 5.0 + float(i) * 0.37, 0.5)));
      float fade = smoothstep(uColBot - 0.02, uColBot + 0.2, p.y) * (0.12 + 0.88 * exp(-h * 3.2)) + (0.5 + 2.0 * uPool) * exp(-sq((p.y - 0.3) / 0.1))
        * (1.0 - 0.8 * uCargo.w * step(p.y, uCargo.y - 0.56) * (1.0 - smoothstep(-0.08, 0.12, max(abs(p.x) - 0.93, abs(p.z) - 0.66))));
      shaft += vec3(0.07, 0.56, 0.9) * g * run * fade;
    }
    col += shaft * 0.009 * uLens * (1.0 - 0.72 * onCase);
  }
  float veil = 0.0;
  float vort = uStrandDir < 0.0 ? 1.0 : 0.0;
  if (uColOn > 0.001 || uAfter > 0.001){
    vec3 mn = vec3(-1.55, 0.25, -1.3), mx = vec3(1.55, ${HEAD_Y.toFixed(2)}, 1.3);
    vec3 ir = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
    vec3 t0 = (mn - ro) * ir, t1 = (mx - ro) * ir;
    vec3 lo = min(t0, t1), hi = max(t0, t1);
    float ta = max(max(lo.x, max(lo.y, lo.z)), 0.0), tb = min(min(hi.x, min(hi.y, hi.z)), far);
    if (tb > ta){
      float st = (tb - ta) / 40.0;
      float squeeze = (1.0 - 0.55 * uSqueeze) * (1.0 - 0.9 * uSnatch);
      vec3 sum = vec3(0.0), sum2 = vec3(0.0);
      float through = 1.0, through2 = 1.0;
      for (int i = 0; i < 40; i++){
        vec3 p = ro + rd * (ta + (float(i) + jit) * st);
        if (uAfter > 0.001){
          float grow = 1.0 + uAge * 0.9;
          float ra = length(p.xz / vec2(1.05, 0.85)) / (0.7 * grow);
          if (ra < 1.2 && p.y < 2.3 + uAge * 1.6){
            vec3 cw = p * vec3(0.62, 0.52, 0.62) - vec3(0.0, uAge * 0.8, 0.0);
            cw += (noiseT(cw * 0.45 + 0.2).bga - 0.5) * 0.8;
            float env = 1.0 - smoothstep(0.3, 1.2, ra);
            float high = 1.0 - smoothstep(1.5 + uAge, 2.3 + uAge * 1.6, p.y);
            float dens = tpSteam(cw * 1.9, env * 0.95 - 0.12 - 0.22 * uAge) * high * smoothstep(0.3, 0.62, p.y) * 1.3;
            if (dens > 0.001){
              float lit = gate(p) * shaftLit(p) * exp(-2.4 * tpSteamShade(cw * 1.9 + uTpSun * 0.35, env));
              vec3 em = vec3(0.05, 0.25, 0.4) * exp(-uAge * 2.5) * (0.35 + exp(-max(p.y - 0.34, 0.0) * 1.1)) + vec3(0.1, 0.11, 0.14) + uSunCol * lit * ph * 0.75;
              sum2 += through2 * em * dens * st * 1.25;
              through2 *= exp(-dens * 1.6 * st);
            }
          }
        }
        float v = smoothstep(uColBot - 0.05, uColBot + 0.25, p.y) * smoothstep(uColTop + 0.02, uColTop - 0.22, p.y);
        if (v <= 0.0 || uColOn <= 0.001) continue;
        vec3 wound = vec3(0.0);
        if (uStrandK > 0.001){
          float n1 = vnoise(vec3(p.x * 3.1, p.y * 2.3 + uStrandDir * uT * 2.8, p.z * 3.1)) - 0.5;
          float n2 = vnoise(vec3(p.x * 8.3 + 11.0, p.y * 6.1 + uStrandDir * uT * 6.3, p.z * 8.3)) - 0.5;
          vec2 pe = p.xz / vec2(1.1, 0.85);
          float R = length(pe) + 0.34 * n1 + 0.16 * n2;
          float A = atan(pe.y, pe.x) + 1.5 * n1 + 0.7 * n2;
          float low = exp(-max(p.y - 0.3, 0.0) * 5.0);
          float narrow = (1.0 - 0.5 * smoothstep(1.7, ${HEAD_Y.toFixed(2)}, p.y)) * (1.0 - 0.4 * uStrandFunnel * smoothstep(0.3, 3.2, p.y));
          float soft = 0.0, hot = 0.0;
          float limb = 0.3 + 0.7 * smoothstep(0.0, 0.75, abs(dot(normalize(rd.xz), p.xz / max(length(p.xz), 1e-3))));
          for (int j = 0; j < 5; j++){
            vec4 H = uStrand[j];
            float rj = H.y * uStrandPinch * narrow + 0.16 * low;
            float da = A - (H.x + 3.1 * uT + H.z * p.y);
            da -= 6.2831853 * floor(da / 6.2831853 + 0.5);
            float w = (0.05 + 0.055 * (n2 + 0.5)) * (1.0 + 0.5 * low) * uStrandW;
            float d2 = sq(R - rj) + sq(rj * da) / (1.0 + sq(H.z * rj));
            if (d2 > w * w * 5.0) continue;
            float q = fract(uStrandDir * p.y * 0.55 + uT * 1.1 + H.x * 0.83);
            float swell = 0.08 + 1.6 * smoothstep(0.0, 0.08, q) * exp(-q * 4.0);
            float g = exp(-d2 / (w * w)) * swell * H.w * limb;
            soft += g;
            hot += g * exp(-d2 / (0.14 * w * w));
          }
          wound = (vec3(0.04, 0.34, 0.6) * soft + vec3(0.14, 0.62, 0.9) * hot * 0.5) * uStrandK;
        }
        vec2 dn = p.xz / max(length(p.xz), 1e-3);
        float fk = 0.5 * exp(-max(uColTop - p.y, 0.0) * 6.0) + exp(-max(p.y - 0.3, 0.0) * 5.5);
        float flare = fk < 0.025 ? 1.0 : 1.0 + (0.2 + 1.2 * vnoise(vec3(dn * 1.8, uT * 2.1))) * fk;
        float waist = 1.0 - 0.42 * smoothstep(1.6, ${HEAD_Y.toFixed(2)}, p.y);
        float loose = smoothstep(0.35, 1.0, p.y) * smoothstep(${HEAD_Y.toFixed(2)}, ${(HEAD_Y - 0.7).toFixed(2)}, p.y);
        float wy = p.y * 1.7 + uFlow * 2.4;
        vec2 q = p.xz - (vec2(vnoise(vec3(wy, 0.7, uT * 1.3)), vnoise(vec3(wy, 7.3, uT * 1.3))) - 0.5) * 0.34 * loose * squeeze;
        float rr = length(q / vec2(0.95, 0.78)) / (flare * squeeze * waist);
        if (rr > 1.25) continue;
        float a = -p.y * (1.3 + 1.7 * vort) - uT * (2.0 + 2.8 * vort) + vort * rr * 2.2, ca = cos(a), sa = sin(a);
        float fit = 1.0 / max(waist * (0.35 + 0.65 * squeeze), 0.2);
        vec3 d = vec3((ca * q.x - sa * q.y) * fit, p.y * 0.72 + uFlow * (1.25 - 0.2 * vort), (sa * q.x + ca * q.y) * fit);
        d += (noiseT(d * 0.21 + 0.3).bga - 0.5) * 0.95;
        float env = 1.0 - smoothstep(0.12, 1.12, rr);
        float rest = env * (0.42 * exp(-max(p.y - max(uColBot, 0.3), 0.0) * 2.4) + 0.2 * exp(-(uColTop - p.y) * 2.5));
        float dens = tpSteam(d, env + rest + vort * 0.12 * sin(3.0 * atan(d.z, d.x + 1e-5) + rr * 5.0));
        float lightIn = 1.0 / (1.0 + sq(rr / 0.3));
        float heart = exp(-sq(length(q) / (0.075 * waist * (0.5 + 0.5 * squeeze))));
        float knot = smoothstep(0.4, 0.82, vnoise(vec3(p.y * 6.5 + uFlow * 11.0, uT * 9.0, 2.0)));
        float foot = exp(-max(p.y - 0.3, 0.0) * 3.2);
        foot *= 1.0 - 0.8 * uCargo.w * step(p.y, uCargo.y - 0.56) * (1.0 - smoothstep(-0.08, 0.12, max(abs(p.x) - 0.93, abs(p.z) - 0.66)));
        vec3 em = vec3(0.45, 0.92, 1.1) * heart * (0.3 + 2.6 * knot)
          + vec3(0.03, 0.22, 0.34) * env * env * 0.07
          + vec3(0.06, 0.5, 0.62) * foot * env * (0.2 + 1.6 * uPool + 0.9 * dens) * 0.8
          + wound * (0.12 + 1.1 * dens);
        if (dens > 0.004){
          vec2 in2 = -q / max(length(q), 1e-3);
          vec3 dIn = vec3((ca * in2.x - sa * in2.y) * fit, 0.0, (sa * in2.x + ca * in2.y) * fit);
          vec3 dSun = vec3((ca * uTpSun.x - sa * uTpSun.z) * fit, uTpSun.y * 0.72, (sa * uTpSun.x + ca * uTpSun.z) * fit);
          float up = uColTop - p.y, hh = clamp(up / (uColTop - 0.27), 0.0, 1.0);
          float tUp = exp(-2.1 * tpSteamShade(d + vec3(0.0, 0.19, 0.0), env));
          float tIn = exp(-2.3 * tpSteamShade(d + dIn * min(0.24, 0.6 * length(q)), min(env * 1.2, 1.0)));
          float lee = smoothstep(-0.5, 0.55, -dot(q, uTpSun.xz));
          float sunIn = gate(p) * shaftLit(p);
          float tSun = sunIn > 0.0 ? sunIn * exp(-1.7 * tpSteamShade(d + dSun * 0.15, env) - 1.5 * tpSteamShade(d + dSun * 0.4, env) - 1.5 * lee * env) : 0.0;
          vec2 lg = (p.xz / (1.0 - 0.55 * hh) + vec2(0.8, 0.54)) / vec2(0.32, 0.36);
          vec2 lq = (lg - clamp(floor(lg + 0.5), vec2(0.0), vec2(5.0, 3.0))) * vec2(0.32, 0.36);
          float beam = mix(1.0, 0.25 + 2.4 * exp(-dot(lq, lq) / (0.0095 + 0.03 * hh)), exp(-up * 0.5));
          em += dens * 1.5 * (vec3(0.05, 0.46, 0.8) * (0.16 + 2.3 * exp(-up * 0.95)) * tUp * beam
            + vec3(0.17, 0.74, 1.06) * 3.1 * lightIn * tIn
            + vec3(0.05, 0.44, 0.62) * 0.5 * exp(-max(p.y - 0.3, 0.0) * 1.5)
            + uSunCol * ph * 1.25 * tSun
            + vec3(0.034, 0.043, 0.068));
        }
        sum += through * em * v * st;
        through *= exp(-dens * 3.1 * v * st);
      }
      float over = 1.0 - 0.7 * smoothstep(0.68, 0.97, abs(rd.y));
      col += sum * uColOn * 0.86 * over * (1.0 - 0.72 * onCase) * (1.0 + 2.2 * uSnatch) * (1.0 + 0.35 * vort);
      col += sum2 * uAfter * (1.0 - 0.7 * onCase);
      veil = (1.0 - through) * clamp(uColOn * 1.4, 0.0, 1.0) * over * (1.0 - onCase) * 0.78;
      veil = 1.0 - (1.0 - veil) * (1.0 - (1.0 - through2) * uAfter * 0.75 * (1.0 - 0.8 * onCase));
    }
  }
  for (int i = 0; i < uPuffN; i++){
    vec3 c = uPuff[i].xyz; float r = uPuff[i].w;
    float tc = dot(c - ro, rd);
    if (tc < 0.0) continue;
    vec3 q = (ro + rd * tc - c) / r;
    float d = length(q * vec3(1.0, 1.5, 1.0));
    if (d > 1.7) continue;
    float n = vnoise(q * 2.4 + float(i) * 7.1) * 0.65 + 0.35 * vnoise(q * 6.5 - vec3(0.0, uT * 0.9, 0.0));
    float dens = exp(-d * d * (2.1 - 1.7 * n)) * smoothstep(0.2, 0.78, n) * 1.5;
    col += uPuffC[i].rgb * dens * smoothstep(-0.6 * r, 0.6 * r, far - tc);
  }
  if (uScan.y > 0.0 && abs(rd.x) > 1e-4){
    float t = (uScan.x - ro.x) / rd.x;
    if (t > 0.0 && t < far + 0.02){
      vec3 p = ro + rd * t;
      float h = (p.y - 0.27) / (${HEAD_Y.toFixed(2)} - 0.27);
      float half_ = mix(0.86, 0.035, h), az = abs(p.z);
      if (h > 0.0 && h < 1.0 && az < half_ + 0.02){
        float inside = 1.0 - smoothstep(half_ - 0.01, half_ + 0.004, az);
        float edge = exp(-sq((az - half_) / 0.008));
        float ang = atan(p.z, ${(HEAD_Y + 0.02).toFixed(2)} - p.y);
        float ray = vnoise2(vec2(ang * 46.0, uT * 2.3 + uScan.x * 5.0));
        float rays = 0.35 + 1.6 * ray * ray;
        float spread = 0.42 / (half_ + 0.11);
        vec2 g = vec2(p.z * 55.0, p.y * 55.0 - uT * 1.5);
        float glint = step(0.996, hash13(vec3(floor(g), 3.0))) * smoothstep(0.45, 0.15, length(fract(g) - 0.5));
        col += vec3(0.05, 0.5, 0.8) * uScan.y * (inside * (0.07 * rays + 0.6 * glint) + edge * 0.06) * spread / max(abs(rd.x), 0.45);
      }
    }
  }
  o = vec4(col, veil);
}`;

  const UPSAMPLE_FS = `
#include <scenedepth>
uniform sampler2D uSrc;
uniform vec2 uLowRes;
uniform float uTent;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  float d0 = min(sceneDistance(uv), 60.0);
  vec2 lp = uv * uLowRes - 0.5;
  vec2 b = floor(lp), f = lp - b;
  vec4 sum = vec4(0.0); float wt = 0.0;
  if (uTent > 0.5){
    vec2 c = floor(lp + 0.5);
    for (int k = 0; k < 9; k++){
      vec2 off = vec2(k % 3, k / 3) - 1.0;
      vec2 tc = clamp(c + off, vec2(0.0), uLowRes - 1.0);
      float d = min(sceneDistance((tc + 0.5) / uLowRes), 60.0);
      vec2 r = max(1.0 - abs(c + off - lp) / 1.6, 0.0);
      float w = r.x * r.y / (1.0 + 40.0 * abs(d - d0) / max(min(d, d0), 0.1)) + 1e-5;
      sum += texelFetch(uSrc, ivec2(tc), 0) * w; wt += w;
    }
  } else for (int k = 0; k < 4; k++){
    vec2 off = vec2(k & 1, k >> 1);
    vec2 tc = clamp(b + off, vec2(0.0), uLowRes - 1.0);
    float d = min(sceneDistance((tc + 0.5) / uLowRes), 60.0);
    float w = mix(1.0 - f.x, f.x, off.x) * mix(1.0 - f.y, f.y, off.y);
    w *= 1.0 / (1.0 + 40.0 * abs(d - d0) / max(min(d, d0), 0.1));
    w += 1e-5;
    sum += texelFetch(uSrc, ivec2(tc), 0) * w; wt += w;
  }
  o = sum / wt;
}`;

  const HAZE_DISTORT_FS = `
#include <scenedepth>
#include <noise>
#include <sdf>
uniform float uHeat, uT, uFog, uFront;
uniform vec3 uCrate;
uniform vec4 uArcA[3], uArcB[3];
uniform vec4 uCargo;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uViewport;
  vec3 ro = uCamPos, rd = rayDir(gl_FragCoord.xy);
  float sd = sceneDistance(uv);
  vec3 h = raySegment(ro, rd, vec3(0.0, 0.5, 0.0), vec3(0.0, ${(HEAD_Y - 0.1).toFixed(2)}, 0.0));
  float amt = uHeat * smoothstep(0.9, 0.45, h.x) * step(h.y + 0.5, sd) * (1.0 - smoothstep(2.0, 6.0, sd - h.y));
  float py = (ro + rd * h.y).y;
  amt *= 0.35 + 0.95 * smoothstep(uFront - 0.1, uFront + 0.3, py) * smoothstep(uFront + 1.9, uFront + 0.5, py);
  vec3 hit = abs(ro + rd * sd - uCargo.xyz) - vec3(0.985, 0.6, 0.74);
  amt *= 1.0 - 0.8 * uCargo.w * (1.0 - smoothstep(-0.015, 0.07, max(hit.x, max(hit.y, hit.z))));
  for (int i = 0; i < 3; i++){
    if (uArcA[i].w <= 0.0) continue;
    vec3 ha = raySegment(ro, rd, uArcA[i].xyz, uArcB[i].xyz);
    amt += uArcA[i].w * smoothstep(0.24, 0.03, ha.x) * step(ha.y - 0.15, sd);
  }
  vec3 h2 = raySegment(ro, rd, uCrate + vec3(0.0, 0.9, 0.0), uCrate + vec3(0.0, 1.9, 0.0));
  amt += 0.33 * uFog * smoothstep(1.1, 0.2, h2.x) * step(h2.y - 1.0, sd) * smoothstep(0.0, 0.5, (ro + rd * h2.y).y - uCrate.y);
  if (amt <= 0.0){ o = vec4(0.0); return; }
  vec3 p = ro + rd * h.y;
  vec2 q = vec2(dot(p.xz, vec2(0.92, -0.39)), p.y);
  float n1 = vnoise2(q * vec2(9.0, 4.5) + vec2(0.0, -uT * 7.0)), n2 = vnoise2(q * vec2(8.0, 4.0) + vec2(31.0, -uT * 5.5));
  float n3 = vnoise2(q * vec2(23.0, 11.0) + vec2(5.0, -uT * 13.0));
  o = vec4((vec2(n1, n2) - 0.5 + (n3 - 0.5) * 0.5) * amt * 0.0019, 0.0, 0.0);
}`;

  const AIR_VS = `
#include <camera>
uniform float uT;
uniform vec3 uSteam;
out vec2 vUV;
flat out vec3 vK;
out vec3 vW;
float h1(float n){ return fract(sin(n * 91.3458 + 1.7) * 47453.5453); }
void main(){
  int id = gl_InstanceID;
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float fi = float(id), w = uT * ${(TAU / DUR).toFixed(6)}, alpha, kind;
  vec3 pos, ax, ay;
  if (id < 36){
    float ph = fract(fi / 36.0 + uT * 4.0 / ${DUR.toFixed(1)}), age = ph * ${(DUR / 4).toFixed(4)};
    pos = uSteam + vec3(0.42, 0.0, 0.3) * age * age * 0.45 + vec3(0.0, age * (0.85 - 0.11 * age), 0.0)
        + vec3(sin(w * 7.0 + fi * 2.4), sin(w * 5.0 + fi), cos(w * 6.0 + fi * 1.7)) * 0.17 * age;
    float size = (0.05 + 0.27 * age) * (0.6 + 0.8 * h1(fi));
    vec3 toCam = normalize(uCamPos - pos);
    ax = normalize(cross(vec3(0.0, 1.0, 0.0), toCam)) * size; ay = normalize(cross(toCam, ax)) * size;
    alpha = smoothstep(0.0, 0.1, ph) * pow(1.0 - ph, 1.3) * 0.19; kind = 0.0;
  } else if (id < 126){
    float k = fi - 36.0, cyc = 2.0 + floor(h1(k) * 2.0), ph = fract(h1(k + 0.7) + uT * cyc / ${DUR.toFixed(1)});
    float len = 0.7 + 1.5 * h1(k + 0.3);
    vec3 dir = normalize(vec3(1.0, 0.0, 0.28));
    pos = vec3(mix(-8.0, 17.0, h1(k + 0.1)), 0.07 + 0.2 * h1(k + 0.5) * h1(k + 0.5), mix(-12.5, -62.0, h1(k + 0.2) * h1(k + 0.2)))
        + dir * (ph - 0.5) * 5.5 + vec3(0.0, 0.05 * sin(w * 9.0 + k), 0.12 * sin(w * 4.0 + k * 3.0));
    ax = dir * len * 0.5; ay = vec3(0.0, 0.035 + 0.06 * h1(k + 0.9), 0.0);
    alpha = sin(3.14159 * ph) * (0.25 + 0.3 * h1(k + 0.4)); kind = 1.0;
  } else {
    float k = fi - 126.0, cyc = 1.0 + floor(h1(k + 0.6) * 2.0), fall = fract(h1(k) - uT * cyc / ${DUR.toFixed(1)});
    pos = vec3(mix(-0.55, 6.45, h1(k + 0.2)) + 0.35 * sin(w * 2.0 + k) + 0.6 * (1.0 - fall), 6.3 * fall,
      -10.45 - 6.0 * h1(k + 0.4) * h1(k + 0.4) + 0.25 * cos(w * 3.0 + k * 2.0));
    vec3 vel = vec3(-0.6 * cyc * 0.3, -6.3 * cyc / ${DUR.toFixed(1)}, 0.0);
    vec3 toCam = normalize(uCamPos - pos);
    float size = 0.004 + 0.024 * pow(h1(k + 0.8), 3.0);
    ax = normalize(cross(vel, toCam)) * size; ay = normalize(vel) * (size + length(vel) * 0.012);
    alpha = (0.2 + 0.6 * h1(k + 0.9)) * smoothstep(0.0, 0.05, fall) * (0.011 / max(size, 0.011)); kind = 2.0;
  }
  vUV = c; vK = vec3(kind, h1(fi + 3.0), alpha);
  vW = pos + ax * c.x + ay * c.y;
  gl_Position = uViewProj * vec4(vW, 1.0);
}`;
  const AIR_FS = `
#include <camera>
#include <noise>
uniform vec3 uTpSun, uSunCol;
uniform vec3 uSteam;
uniform float uT;
in vec2 vUV;
flat in vec3 vK;
in vec3 vW;
out vec4 o;
void main(){
  float mu = max(dot(normalize(vW - uCamPos), uTpSun), 0.0), r = length(vUV);
  vec3 col; float a = vK.z;
  if (vK.x < 0.5){
    float n = fbm2(vUV * 1.7 + vK.y * 17.0 + vec2(0.0, -vK.y * 3.0), 4);
    a *= smoothstep(1.0, 0.25, r + 1.7 * (n - 0.45));
    col = mix(vec3(0.13, 0.17, 0.31), uSunCol * 0.3, 0.2 + 0.8 * pow(mu, 5.0)) * (0.75 + 0.55 * n)
        + vec3(0.9, 0.5, 0.2) * 0.35 * exp(-length(vW - uSteam) * 2.2);
  } else if (vK.x < 1.5){
    float n = vnoise2(vec2(vUV.x * 3.2, vUV.y * 7.0) + vK.y * 31.0);
    a *= pow(max(1.0 - abs(vUV.x), 0.0), 0.8) * max(1.0 - vUV.y * vUV.y, 0.0) * smoothstep(0.3, 0.8, n);
    col = mix(vec3(0.24, 0.3, 0.48), uSunCol * 0.45, pow(mu, 6.0));
  } else {
    a *= exp(-2.8 * r * r);
    col = mix(vec3(0.34, 0.4, 0.55), uSunCol * 0.7, pow(mu, 3.0));
  }
  if (a <= 0.002) discard;
  o = vec4(col * a, a);
}`;

  const MOTE_UPDATE = `
uniform float uCharge, uColumn, uAfter;
uniform vec3 uTips[4];
uniform int uN0, uN1;
void fxUpdate(int id, float t, float dt, inout vec3 pos, inout float age, inout vec3 vel, inout float life, inout vec4 data){
  if (id < uN0){
    if (life > 0.0 && age < life){
      vec3 target = vec3(0.0, 0.8 + data.x * 1.6, 0.0);
      vec3 d = target - pos;
      vec3 tang = normalize(cross(vec3(0.0, 1.0, 0.0), d) + 1e-5);
      vel += (normalize(d) * (4.0 + 6.0 * data.y) + tang * (1.0 + 3.0 * data.z) + curlT(pos * 1.2 + data.w) * 10.0) * dt;
      vel *= exp(-1.8 * dt);
      pos += vel * dt;
      pos.y = max(pos.y, 0.015);
      if (length(d.xz) < 0.28) life = 0.0;
      return;
    }
    life = 0.0;
    vec4 r = rnd4(id, uStepIndex);
    if (uCharge > 0.0 && r.w < dt * 1.3 * uCharge){
      vec4 q = rnd4(id, uStepIndex + 503);
      if (r.x < 0.45) pos = uTips[int(min(q.x * 4.0, 3.0))] + (q.yzw - 0.5) * 0.08;
      else if (r.x < 0.7) pos = mix(q.x < 0.5 ? vec3(-4.3, 0.1, -1.9) : vec3(4.2, 0.1, -1.85), q.x < 0.5 ? vec3(-2.4, 0.2, -0.65) : vec3(2.4, 0.2, -0.6), q.y) + vec3(0.0, 0.05, 0.0);
      else {
        float s = q.x * 2.0 - 1.0, side = q.y < 0.5 ? -1.0 : 1.0;
        pos = q.z < 0.55 ? vec3(s * 1.16, 0.36, side * 0.93) : vec3(side * 1.19, 0.36, s * 0.91);
      }
      data = rnd4(id, uStepIndex + 911);
      life = 0.45 + 0.9 * data.z; age = 0.0; vel = (q.yzw - 0.5) * 0.6 + vec3(0.0, 0.3, 0.0);
    }
  } else if (id < uN1){
    if (life > 0.0 && age < life){
      if (uAfter > 0.5){
        bool light_ = data.x > 0.6;
        vel *= exp(-(light_ ? 1.3 : 2.6) * dt);
        vel.y -= (light_ ? 2.4 : 5.5) * dt;
        life = min(life, age + (light_ ? 0.18 + 0.4 * data.y : 0.16));
      } else {
        float rad_ = max(length(pos.xz), 0.2);
        vec2 want = vec2(-pos.z, pos.x) / rad_ * (0.7 + 1.5 * data.z) - pos.xz * 0.35;
        vel.xz = mix(vel.xz, want, 1.0 - exp(-7.0 * dt));
      }
      pos += vel * dt;
      if (pos.y > ${(HEAD_Y - 0.08).toFixed(2)} || pos.y < 0.3) life = 0.0;
      return;
    }
    life = 0.0;
    vec4 r = rnd4(id, uStepIndex);
    if (uColumn > 0.0 && r.w < dt * 3.0 * uColumn){
      data = rnd4(id, uStepIndex + 17);
      pos = vec3((r.x * 2.0 - 1.0) * 0.98, 0.3 + 3.1 * r.y * r.y, (r.z * 2.0 - 1.0) * 0.74);
      vel = vec3(0.0, 0.35 + 1.6 * data.x * data.x, 0.0);
      life = 0.25 + 0.7 * data.y; age = 0.0;
    }
  } else {
    vec4 r = rnd4(id, 1), r2 = rnd4(id, 2);
    float w = TAU * t / ${DUR.toFixed(1)};
    vec3 base = vec3(-3.5 + r.x * 9.5, 1.0 + 3.4 * r.y, -9.0 + 14.0 * r.z);
    pos = base + vec3(sin(w * (1.0 + floor(r2.x * 2.0)) + r.w * TAU), sin(w * 2.0 + r2.y * TAU) * 0.5, cos(w + r2.z * TAU)) * (0.18 + 0.22 * r2.w);
    vel = vec3(0.0); age = 0.5; life = 1.0; data = r;
  }
}`;
  const MOTE_LOOK = `
uniform vec3 uColI, uTpSun;
uniform int uN0, uN1;
float gate(vec3 p){
  float s = (${DOOR.z.toFixed(2)} - p.z) / uTpSun.z;
  vec3 q = p + uTpSun * s;
  return step(${DOOR.x0.toFixed(2)}, q.x) * step(q.x, ${DOOR.x1.toFixed(2)}) * step(q.y, ${DOOR.h.toFixed(2)}) * step(0.0, q.y);
}
void fxLook(int id, float t, vec3 pos, vec3 vel, float age, float life, vec4 data, inout vec3 color, inout float size, inout float stretch, inout float alpha){
  float u = age / life;
  float fade = smoothstep(0.0, 0.15, u) * smoothstep(1.0, 0.6, u);
  float big = data.z * data.z * data.z;
  if (id < uN0){
    color = mix(vec3(0.12, 0.6, 0.9), vec3(0.5, 0.9, 1.0), data.w * data.w) * (0.08 + 0.5 * data.w * data.w) * fade;
    size = 0.0022 + 0.007 * big; stretch = 1.1;
  } else if (id < uN1){
    float tail = smoothstep(0.0, 0.12, life - age);
    color = mix(vec3(0.15, 0.9, 1.4), vec3(1.6, 1.9, 2.0), step(0.93, data.w)) * (0.25 + 2.3 * data.z * data.z * data.z) * fade * tail;
    size = (0.0014 + 0.0075 * big * big) * (0.4 + 0.6 * tail); stretch = 0.25 + 0.7 * data.y * data.y * data.y;
  } else {
    float sun = gate(pos);
    vec3 d = pos - vec3(0.0, clamp(pos.y, 0.5, 4.0), 0.0);
    vec3 lit = uColI * 0.005 / (0.8 + dot(d, d));
    color = vec3(0.14, 0.068, 0.028) * sun * (0.2 + data.w * data.w) + lit * 0.7;
    size = 0.0016 + 0.0022 * data.y * data.y; stretch = 1.0;
  }
}`;

  const VAPOUR_SOURCE = `
#include <sdf>
#include <noise>
uniform vec3 uCrate;
uniform float uShed, uBurst, uDraw, uVent, uCreep, uClamp, uSnatch, uSmoke;
uniform vec4 uFeet[3];
void fxSource(vec3 p, float t, float dt, vec3 vel, inout vec4 s, inout vec3 addVel, inout float expand){
  vec3 q = p - uCrate;
  vec2 ap = abs(p.xz);
  bool overBed = ap.x < 1.16 && ap.y < 0.91;
  if (ap.x < 2.3 && ap.y < 1.75 && ap.x + ap.y < 3.55 && p.y < (overBed ? 0.25 : 0.335)){
    addVel.y += max(-vel.y, 0.0);
    s.z *= 1.0 - 2.5 * dt;
  }
  if ((ap.x > 2.28 || ap.y > 1.73 || ap.x + ap.y > 3.4) && p.y > 0.05 && s.z > 0.004){
    vec2 away = normalize(p.xz * vec2(0.8, 1.15) + 1e-4);
    addVel.y -= 2.0 * dt;
    addVel.xz += away * 0.5 * dt;
  }
  for (int i = 0; i < 4; i++){
    vec3 c = vec3((i & 1) == 0 ? -1.86 : 1.86, 0.55, i < 2 ? -1.3 : 1.3);
    float d = length((p - c) / vec3(0.45, 0.32, 0.28));
    if (d < 1.0) s.z *= 1.0 - min(8.0 * dt * (1.0 - d), 0.6);
  }
  if (uClamp > 0.0 && abs(abs(p.x) - 1.0) < 0.3 && p.y < 0.65 && abs(p.z) < 0.5) s.z *= 1.0 - 5.0 * dt * uClamp;
  if (uShed > 0.0){
    vec2 b = abs(q.xz) - vec2(0.9, 0.66);
    float d2 = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0);
    if (p.y > 0.33 && p.y < 0.5 && d2 > -0.06 && d2 < 0.16){
      float n = smoothstep(0.3, 0.75, vnoise(vec3(p.x * 3.6, t * 1.1, p.z * 3.6))) * (0.3 + 1.4 * vnoise(vec3(p.x * 9.0, t * 2.3 + 5.0, p.z * 9.0)));
      s.z += uShed * n * 0.24 * dt;
      addVel.xz += normalize(q.xz + 1e-4) * 1.4 * dt * n;
    }
    vec2 lip = abs(p.xz) - vec2(1.12, 0.87);
    float d3 = length(max(lip, 0.0)) + min(max(lip.x, lip.y), 0.0);
    if (p.y > 0.3 && p.y < 0.47 && abs(d3) < 0.09){
      float g = smoothstep(0.44, 0.7, vnoise(vec3(p.x * 2.1 + 11.0, t * 0.5, p.z * 2.1))) * (0.2 + 1.6 * vnoise(vec3(p.x * 7.0, t * 1.9, p.z * 7.0)));
      s.z += uShed * g * 0.25 * dt;
      vec2 out_ = normalize(p.xz * vec2(0.8, 1.15) + 1e-4);
      addVel += vec3(out_.x * 2.6, -0.6, out_.y * 2.6) * dt * g;
    }
    float d = sdBox(q, vec3(0.92, 0.56, 0.66));
    if (d > 0.0 && d < 0.1){
      float n = smoothstep(0.45, 0.78, vnoise(p * 5.0 + vec3(0.0, t * 1.4, 7.0))) * smoothstep(0.3, 0.68, vnoise(p * 1.7 + vec3(t * 0.7, 0.0, 0.0)));
      float low = smoothstep(0.35, -0.45, q.y);
      s.z += uShed * n * (0.02 + 0.8 * low * low) * dt;
      addVel += (vec3(q.x, 0.0, q.z) * 1.4 + vec3(0.0, -2.4, 0.0)) * dt * n * 2.2;
    }
  }
  if (uCreep > 0.0 && p.y < 0.75 && s.z > 0.01){
    vec2 away = normalize(p.xz * vec2(0.8, 1.15) + 1e-4);
    float tongue = 0.25 + 1.5 * smoothstep(0.35, 0.75, vnoise(vec3(p.x * 1.9, t * 0.25, p.z * 1.9)));
    addVel.xz += away * uCreep * tongue * dt * smoothstep(0.75, 0.3, p.y);
  }
  if (uBurst > 0.0){
    for (int i = 0; i < 6; i++){
      vec3 c = i == 0 ? vec3(-1.08, 0.36, 0.7) : i == 1 ? vec3(1.1, 0.36, 0.62) : i == 2 ? vec3(0.8, 0.34, -0.7) : i == 3 ? vec3(-0.9, 0.34, -0.5) : i == 4 ? vec3(0.1, 0.34, 0.78) : vec3(-0.25, 0.34, -0.75);
      bool hard = i < 2;
      float k = i == 0 ? 1.5 : i == 1 ? 1.15 : i == 2 ? 0.35 : i == 3 ? 0.6 : i == 4 ? 0.3 : 0.25;
      float rad = hard ? 0.15 : 0.2;
      float d = length((p - c) / vec3(1.0, 0.7, 1.0));
      if (d < rad){
        float w = smoothstep(rad, 0.04, d) * uBurst * k;
        s.z += w * (hard ? 17.0 : 8.0) * dt * (0.3 + 1.4 * vnoise(p * 13.0 + t * 9.0));
        vec3 dir = i == 0 ? vec3(-1.0, -0.05, 0.55) : i == 1 ? vec3(1.0, -0.05, 0.72) : vec3(c.x * 1.1, -0.03, c.z * 1.5);
        float a = (vnoise(vec3(float(i) * 7.3, t * 9.0, 1.0)) - 0.5) * 0.55;
        dir.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * dir.xz;
        addVel += normalize(dir) * w * (hard ? 165.0 : 50.0) * dt;
      }
    }
  }
  if (uVent > 0.0){
    for (int i = 0; i < 2; i++){
      vec3 c = i == 0 ? vec3(-2.42, 0.17, 0.62) : vec3(2.42, 0.17, 0.3);
      float d = length(p - c);
      if (d < 0.17){
        float w = smoothstep(0.17, 0.04, d) * uVent;
        s.z += w * 9.0 * dt * (0.2 + 1.6 * vnoise(p * 9.0 + t * 4.0));
        addVel += vec3(sign(c.x) * 1.0, -0.05, 0.25) * w * 40.0 * dt;
      }
    }
  }
  if (uSmoke > 0.0 && p.y > 0.25 && p.y < 0.34){
    if (abs(p.x) < 0.9 && abs(abs(p.z) - 0.46) < 0.065){
      float n = smoothstep(0.56, 0.8, vnoise(vec3(p.x * 5.0, t * 1.2, p.z * 11.0))) * smoothstep(0.35, 0.65, vnoise(vec3(p.x * 2.0 + 9.0, t * 0.6, 0.0)));
      s.z += uSmoke * n * 4.5 * dt;
      addVel += vec3(vnoise(vec3(p.x * 7.0, t * 1.7, 2.0)) - 0.5, 2.2, vnoise(vec3(p.z * 7.0, t * 1.7, 5.0)) - 0.5) * dt * n;
    }
  }
  for (int i = 0; i < 3; i++){
    if (uFeet[i].w <= 0.0) continue;
    float d = length((p - uFeet[i].xyz) * vec3(1.0, 1.6, 1.0));
    if (d < 0.085){
      float w = smoothstep(0.085, 0.02, d) * uFeet[i].w;
      s.z += w * 2.4 * dt * (0.4 + 1.2 * vnoise(p * 23.0 + t * 3.0));
      addVel.y += w * 2.6 * dt;
    }
  }
  if (uSnatch > 0.0){
    float r2 = dot(p.xz, p.xz);
    addVel.xz -= p.xz * 11.0 * exp(-r2 / 2.0) * uSnatch * dt;
    addVel.y += 24.0 * exp(-r2 / 0.7) * uSnatch * dt;
  }
  if (uDraw > 0.0){
    float d = length(vec3(p.x / 2.2, (p.y - 0.3) / 0.9, p.z / 1.8));
    float w = smoothstep(1.3, 0.4, d) * uDraw;
    addVel += (vec3(-p.x, -0.8, -p.z) * 8.0 + vec3(-p.z, 0.0, p.x) * 3.5) * w * dt;
    if (length(p.xz) < 1.05 && p.y < 1.2) addVel.y += 7.0 * w * dt * smoothstep(1.05, 0.3, length(p.xz));
    s.z *= 1.0 - 2.4 * w * dt * smoothstep(1.2, 0.2, length(p.xz));
  }
}`;
  const VAPOUR_MEDIUM = `
uniform float uDensity;
uniform vec3 uGlow;
void fxMedium(vec4 s, vec3 p, float n, out float sigmaT, out vec3 albedo, out vec3 emission){
  sigmaT = uDensity * s.z;
  albedo = mix(vec3(0.62, 0.73, 0.88), vec3(0.86, 0.75, 0.64), smoothstep(0.4, -2.2, p.z - 0.5 * p.x));
  float near = exp(-max(length(p.xz * vec2(0.8, 1.0)) - 1.0, 0.0) * 1.6);
  emission = uGlow * sigmaT * exp(-max(p.y - 0.3, 0.0) / 0.45) * near;
}`;

  function uploadShards(G, sg) {
    const gl = G.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sg.d), gl.STATIC_DRAW);
    let off = 0;
    [3, 3, 3, 3, 1, 1, 4, 4, 3].forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, TSTRIDE * 4, off * 4);
      off += size;
    });
    gl.bindVertexArray(null);
    return { vao, count: sg.count };
  }

  function uploadMatter(G, mp) {
    const gl = G.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, mp.d, gl.STATIC_DRAW);
    for (let a = 0; a < 3; a++) {
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 4, gl.FLOAT, false, MSTRIDE * 4, a * 16);
      gl.vertexAttribDivisor(a, 1);
    }
    gl.bindVertexArray(null);
    return { vao, count: mp.count };
  }
  function upload(G, geo) {
    const gl = G.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.d), gl.STATIC_DRAW);
    let off = 0;
    [3, 3, 3, 3, 1, 1].forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, off * 4);
      off += size;
    });
    gl.bindVertexArray(null);
    return { vao, count: geo.count };
  }

  FX.register({
    id: 'teleport',
    title: 'Teleport',
    order: 19,
    blurb: 'A sealed cargo crate is written into being on a pad in a dusk-lit hangar: a column of twisting light, a crisp burning edge and forked arcs, then a heavy landing in cold vapor before it is taken apart and sent back.',
    duration: DUR,
    simRate: 60,
    taa: 0.8,
    lens: { radius: 0.007, focus: () => [0, 1.1, 0] },
    orbit: { zoom: [0.3, 1.3], pitch: [-0.2, 0.75] },
    pivot: [0, 0.9, 0],
    ao: { radius: 0.6, strength: 1, contact: 0.4, reach: 0.4 },
    create(ctx) {
      const G = ctx.G, gl = G.gl;
      const q = ctx.quality;

      const SUN_SURF = [11.5, 5.7, 2.7], TREE_SUN = [3.4, 1.7, 0.85], AMB_OUT_S = [0.068, 0.092, 0.142], AMB_OUT_G = [0.064, 0.048, 0.048];

      const hooks = { draw: null, shadow: null };
      FX.worldItem('teleportBay', {
        order: -1,
        materials: () => ['concrete', 'metalplate', 'rust', 'planks'],
        create: () => ({ drawShadow: (w, f) => hooks.shadow(w, f), draw: (w, f) => hooks.draw(w, f) }),
      });
      const world = ctx.world({
        preset: 'dusk', shadowCenter: [0, 0, -2], shadowRadius: 20,
        sky: {
          sunDir: SUN, sun: [2.45, 1.12, 0.52], disc: 1, drift: 0.05, emberFall: 10.0, clouds: 0.46, cloudType: 'stratocu', cirrus: 0.6, stars: 0,
          air: { haze: 1.5, warm: 0.9, elevation: 2.0, albedo: 0.7, gain: 0.34, tint: [1.02, 0.98, 1.02] }, weather: { kind: 'stratocu', cover: 0.44, seed: 7, high: 0.35 },
          cloudSunY: -0.06, aureole: 0.85, band: [0.012, 0.004, 0.03], belt: 0.55,
          ridge: [0.2, 0.05, 0.012, 0.5], ridgeSeed: 8, snow: 0.95, ambSky: AMB_OUT_S, ambGround: AMB_OUT_G,
          top: [0.004, 0.02, 0.14], horizon: [0.05, 0.1, 0.34], sunHorizon: [1.05, 0.4, 0.07], fog: [0.0011, 0.09, 0, 0.7],
          plain: [0.4, 0.43, 0.5], plainB: [0.2, 0.21, 0.24], wood: [0.018, 0.026, 0.03], forest: 0.55, lakes: 0,
        },
        teleportBay: {},
        terrain: {
          size: 500, inner: 34, center: [0, -8],
          height: `float fxHeight(vec2 p){
            float inX = step(-11.05, p.x) * step(p.x, 12.05);
            float hall = inX * smoothstep(${(DOOR.z - 0.35).toFixed(2)}, ${(DOOR.z - 0.02).toFixed(2)}, p.y) * step(p.y, ${FRONT_Z.toFixed(2)});
            hall = max(hall, step(-35.3, p.x) * step(p.x, -11.0) * step(-40.3, p.y) * step(p.y, 2.3));
            float far = smoothstep(46.0, 120.0, length(p - vec2(0.0, -10.0)));
            float land = far * (1.4 * tfbm(p * 0.03, 5) + 9.0 * smoothstep(90.0, 230.0, length(p)) * terode(p * 0.012 + 3.0, 7));
            vec2 hp = abs(p - vec2(-6.0, -134.0)) - vec2(23.0, 17.0);
            float site = length(max(hp, 0.0)) + min(max(hp.x, hp.y), 0.0);
            land *= smoothstep(0.0, 16.0, site);
            float wob = 0.9 * tfbm(p * 0.21, 3), lump = clamp(0.75 + 1.3 * tfbm(p * 1.15, 4), 0.08, 1.5);
            float dl = p.x + 2.0 - wob, dr = p.x - 8.9 - wob;
            float run = smoothstep(-11.2, -13.8, p.y) * smoothstep(-46.0, -37.0, p.y);
            float bank = (exp(-dl * dl / 0.75) + exp(-dr * dr / 1.2)) * run * lump * 0.66;
            float open_ = smoothstep(-33.0, -45.0, p.y) * smoothstep(3.0, 9.0, abs(p.x - 4.0 - 0.06 * p.y));
            bank += max(tfbm(p * vec2(0.09, 0.17), 4) + 0.08, 0.0) * 2.6 * open_;
            float bw = 1.6 * tfbm(p * 0.13 + 11.0, 4), lumpW = clamp(0.55 + 1.8 * tfbm(p * 0.62 + 23.0, 4), 0.0, 1.7);
            float wl = p.x + 6.8 - bw - 0.015 * (p.y + 20.0), wr = p.x - 17.6 - bw + 0.02 * (p.y + 20.0);
            float runW = smoothstep(-23.0, -30.0, p.y) * smoothstep(-106.0, -96.0, p.y);
            bank += (exp(-wl * wl / 1.5) * 1.1 + exp(-wr * wr / 2.4) * 0.95) * lumpW * runW;
            float sill = exp(-sq(p.y + 10.75 + 0.25 * wob) / 0.22) * (smoothstep(-1.1, -2.0, p.x) + smoothstep(7.3, 8.3, p.x)) * step(-13.0, p.x) * step(p.x, 15.0);
            bank += sill * lump * 0.42;
            vec4 D[9] = vec4[](vec4(-4.9, -31.2, 1.7, 0.4), vec4(-2.6, -33.4, 1.3, 0.28), vec4(-0.4, -15.7, 0.6, 0.15), vec4(7.2, -22.5, 0.8, 0.2),
              vec4(3.9, -16.6, 0.75, 0.13), vec4(0.9, -21.6, 1.1, 0.18), vec4(12.0, -43.2, 1.6, 0.34), vec4(-12.4, -63.2, 2.6, 0.55), vec4(12.4, -63.6, 2.8, 0.42));
            for (int i = 0; i < 9; i++){
              vec2 r = (p - D[i].xy) * vec2(0.75, 1.35) / D[i].z;
              bank += D[i].w * exp(-dot(r, r)) * (0.55 + 0.45 * lump);
            }
            vec2 sa = vec2(8.5, -40.0), sb = vec2(15.6, -64.0), sp = p - sa, sd = sb - sa;
            float stand = length(sp - sd * clamp(dot(sp, sd) / dot(sd, sd), 0.0, 1.0));
            bank *= 0.12 + 0.88 * smoothstep(4.5, 8.0, stand);
            bank *= 0.15 + 0.85 * smoothstep(-3.0, 5.0, site);
            return mix(land - 0.015 + bank, -6.0, hall);
          }`,
          layers: { base: 'asphalt', patch: 'snow', cliff: 'rock' },
          cliff: [0.6, 0.8], scale: [1.4, 1.2, 3, 1], wet: 0, macro: 0.16,
          splat: `Surface fxSplat(vec3 p, vec3 ng, vec3 dpdx, vec3 dpdy){
            vec2 x = p.xz;
            float fw = length(fwidth(x)) + 1e-4;
            Surface s = fxGround(LAYER_BASE, p, ng, 1.4, dpdx, dpdy);
            vec2 sg = x / 4.0 + vec2(0.13, 0.41), f = fract(sg);
            vec3 h = hashI3(ivec3(ivec2(floor(sg)) + 90, 7));
            s.albedo = mix(s.albedo, vec3(luma(s.albedo)), 0.7) * (1.5 + 0.8 * h.x) + 0.01;
            s.rough = mix(s.rough, 0.7, 0.6);
            float jd = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 4.0;
            float joint = (1.0 - smoothstep(0.022, 0.022 + fw, jd)) * (0.65 + 0.35 * h.y);
            vec2 warp = vec2(gfbm(vec3(x * 0.5, 2.0), 3), gfbm(vec3(x * 0.5, 6.0), 3));
            float cr = abs(gnoise(vec3(x * 0.55 + 1.5 * warp, 5.0)));
            float crack = (1.0 - smoothstep(0.004, 0.004 + fwidth(cr), cr)) * step(0.4, h.z);
            s.albedo *= 1.0 - 0.65 * max(joint, crack);
            float tr = 0.0;
            for (int i = 0; i < 2; i++){
              float side = i == 0 ? -1.0 : 1.0;
              float cx = x.y < 0.0 ? 2.9 + 0.006 * sq(x.y + 10.0) : 0.6 - 0.007 * sq(x.y - 14.0);
              float d = abs(x.x - cx - side * 1.2 + 0.5 * gfbm(vec3(x * 0.07, 3.0), 3));
              tr = max(tr, (1.0 - smoothstep(0.16, 0.25, d)) * smoothstep(-0.32, 0.2, gfbm(vec3(x * vec2(9.0, 1.3), 4.0 + side), 3)));
            }
            tr *= step(x.y, -10.3) + step(14.2, x.y);
            float t2x = 1.6 + 0.045 * (-10.0 - x.y) + 1.8 * sin(x.y * 0.052) + 0.35 * gfbm(vec3(x * 0.11, 9.0), 3);
            for (int i = 0; i < 2; i++){
              float d = abs(x.x - t2x - (i == 0 ? -0.95 : 0.95));
              float tread = 0.55 + 0.45 * smoothstep(0.35, 0.65, fract((x.y + d * 0.9) * 2.6));
              tr = max(tr, (1.0 - smoothstep(0.2, 0.32 + fw, d)) * mix(tread, 0.77, smoothstep(0.08, 0.3, fw)) * step(x.y, -12.0) * step(-112.0, x.y));
            }
            vec2 a = vec2(2.9, -10.0), dir = normalize(vec2(0.04, -1.0));
            float across = dot(x - a, vec2(-dir.y, dir.x)), along = dot(x - a, dir);
            float line = (1.0 - smoothstep(0.08, 0.08 + fw, abs(across))) + (1.0 - smoothstep(0.07, 0.07 + fw, abs(abs(across) - 2.6))) * step(0.45, fract(along / 2.4));
            line *= step(0.0, along);
            float lz = -10.0 - x.y;
            if (lz > 0.0 && lz < 7.0){
              float ease = smoothstep(0.0, 7.0, lz);
              line += (1.0 - smoothstep(0.055, 0.055 + fw, abs(x.x - mix(1.62, 0.3, ease)))) + (1.0 - smoothstep(0.055, 0.055 + fw, abs(x.x - mix(4.28, 5.5, ease))));
            }
            vec2 g = x - vec2(0.5, 18.5);
            float box_ = max(abs(g.x) - 5.2, abs(g.y) - 2.6);
            line += 1.0 - smoothstep(0.09, 0.09 + fw, abs(box_));
            line += step(box_, -0.45) * step(0.72, fract((g.x + g.y) * 0.62)) * step(abs(g.x), 4.4) * step(abs(g.y), 1.9) * 0.8;
            line += (1.0 - smoothstep(0.08, 0.08 + fw, abs(g.x))) * step(3.4, g.y) * step(x.y, 46.0) * step(0.4, fract(x.y / 3.0));
            float flaked = 1.0 - smoothstep(0.05, 0.35, gfbm(vec3(x * 2.1, 5.0), 4));
            s.albedo = mix(s.albedo, vec3(0.5, 0.32, 0.025), saturate(line) * (0.35 + 0.65 * flaked));
            vec2 rag = vec2(gfbm(vec3(x * 0.09, 3.0), 4), gfbm(vec3(x * 0.11, 8.0), 4));
            float field = max(smoothstep(17.0, 25.0, abs(x.x - 1.5) + 13.0 * rag.x), smoothstep(-44.0, -54.0, x.y + 15.0 * rag.y));
            field = max(field, smoothstep(38.0, 48.0, x.y + 14.0 * rag.x));
            float drift = gfbm(vec3(x * vec2(0.2, 0.52) + rag * 3.0, 11.0), 5) + 0.38 * gfbm(vec3(x * 1.8, 4.0), 4);
            float wall = max(0.0, max(-11.4 - x.x, x.x - 12.4)) ;
            float bank = step(-10.5, x.y) * step(x.y, 14.5) * exp(-wall * 0.6) * step(0.001, wall);
            float snow = max(smoothstep(0.13, 0.36, drift), field);
            snow = max(snow, smoothstep(0.035, 0.16, p.y + 0.05 * gfbm(vec3(x * 3.0, 1.0), 3)));
            snow = max(snow, joint * smoothstep(-0.12, 0.18, drift));
            snow = max(snow, smoothstep(0.2, 0.5, bank + drift * 0.6));
            snow *= 1.0 - 0.9 * tr * (1.0 - field);
            if (snow > 0.001){
              Surface sn = fxGround(LAYER_PATCH, p, ng, 0.85, dpdx, dpdy);
              sn.albedo *= 0.78;
              s = fxBlend(s, sn, snow);
              float near_ = 1.0 - smoothstep(55.0, 90.0, length(x - vec2(1.0, -10.0)));
              float grime = snow * near_ * (1.0 - smoothstep(0.12, 0.6, p.y)) * smoothstep(-0.12, 0.32, gfbm(vec3(x * 1.6, p.y * 8.0), 4));
              s.albedo = mix(s.albedo, s.albedo * vec3(0.56, 0.48, 0.42), grime);
              float grit = snow * near_ * smoothstep(0.66, 0.82, vnoise2(x * 8.0 + 3.0)) * (1.0 - smoothstep(0.05, 0.14, fw)) * smoothstep(-0.2, 0.25, gfbm(vec3(x * 0.4, 7.0), 3));
              s.albedo *= 1.0 - 0.45 * grit;
            }
            s.albedo *= 1.0 - 0.66 * tr * (1.0 - 0.4 * snow);
            s.rough = mix(s.rough, 0.14, tr * (1.0 - snow) * smoothstep(-0.05, 0.25, gfbm(vec3(x * 0.4, 21.0), 3)));
            float zone = max(smoothstep(-19.0, -11.0, x.y) * step(x.y, -10.0), smoothstep(22.0, 15.0, x.y) * step(14.0, x.y));
            float wet = smoothstep(0.04, 0.16, gfbm(vec3(x * 0.55 + rag * 2.0, 33.0), 5) + 0.3 * zone - 0.32) * step(0.001, zone) * (1.0 - snow);
            float pool = smoothstep(0.17, 0.26, gfbm(vec3(x * vec2(0.19, 0.3) + rag * 1.3, 57.0), 4)) * step(x.y, -13.0) * smoothstep(-58.0, -40.0, x.y) * (1.0 - snow);
            wet = max(wet, pool);
            s.albedo *= 1.0 - 0.55 * wet;
            s.rough = mix(s.rough, 0.045, wet);
            s.n = normalize(mix(s.n, ng, wet));
            return s;
          }`,
        },
        trees: {
          species: { spruce: 1 }, snow: 0.7, saplings: false, center: [0, -8], inner: 58, radius: 165, spacing: 5.2,
          coverage: 0.5, shadows: false, corridor: { from: [3, -10], to: [11, -230], width: 12 },
          avoid: [[6, -114, 30], [-6, -137, 31], [15, -64, 15], [-18, -84, 13], [31, -100, 13], [-9.5, -63, 7], [-1, -72, 5], [20.8, -100, 5], [-21, -83, 16], [30, -77, 13]],
        },
        rocks: {
          style: 'granite', layout: 'none', stage: 30, cover: 'snow', coverAmount: 0.75,
          place: [
            { kind: 'boulder', pos: [-18, -44], scale: 2.4, variant: 1 }, { kind: 'outcrop', pos: [26, -62], scale: 4.2, variant: 2 },
            { kind: 'boulder', pos: [19, -40], scale: 1.6, variant: 3 }, { kind: 'outcrop', pos: [-30, -78], scale: 5, variant: 1 },
            { kind: 'boulder', pos: [-21, 30], scale: 1.9, variant: 2 }, { kind: 'boulder', pos: [-24, 33.5], scale: 1.1, variant: 3 },
            { kind: 'outcrop', pos: [30, 44], scale: 3.6, variant: 1 }, { kind: 'boulder', pos: [23, 37], scale: 1.3, variant: 0 },
            { kind: 'outcrop', pos: [-34, 58], scale: 4.4, variant: 2 }, { kind: 'boulder', pos: [4, 62], scale: 2.2, variant: 1 },
          ],
        },
        props: {
          stage: 4, cover: 'snow', coverAmount: 0.55, emit: 0, wet: 0.3,
          place: [
            { kind: 'barrier', pos: [8.4, -18], yaw: 1.3, count: 3, style: 'hazard' }, { kind: 'barrier', pos: [-1.6, -22], yaw: 0.2, count: 3, style: 'plain' },
            { kind: 'barrel', pos: [7.6, -13.6], type: 'steel', count: 4, color: 'orange' }, { kind: 'crate', pos: [-0.4, -14.4], yaw: 0.5, stack: 2, variant: 1 },
            { kind: 'barrier', pos: [9.5, -34], yaw: 1.45, count: 3, style: 'plain' },
            { kind: 'tank', pos: [6, 39], yaw: 1.5, type: 'horizontal', color: 'green' }, { kind: 'barrier', pos: [-4.8, 25], yaw: 0.15, count: 3, style: 'hazard' },
            { kind: 'barrier', pos: [7.4, 28], yaw: -0.2, count: 3, style: 'plain' }, { kind: 'barrel', pos: [-11.5, 18.5], type: 'steel', count: 3, color: 'blue' },
          ],
        },
      });

      const yard = ctx.shadowMap();
      let yardBaked = false;
      const bakeYard = (f) => {
        if (yardBaked) return;
        yardBaked = true;
        const keep = world.shadow;
        yard.fit(SUN, [1, 0, -78], 70);
        yard.info[2] = 0.00035;
        world.shadow = yard;
        yard.begin();
        for (const it of world.items) it.drawShadow?.(world, f);
        yard.end();
        world.shadow = keep;
      };
      const airProg = G.program(AIR_FS, { vs: AIR_VS, name: 'teleport/yard-air' });
      const steamAt = apply(frame([5.3, 0, -16.4], -0.52), [-0.52, 1.36, -0.2]);
      const drawAir = (f, sun) => {
        G.bind(f.scene);
        G.setState({ depthTest: true, depthWrite: false, blend: 'premult' });
        G.use(airProg, { ...f.camera.uniforms(f.width, f.height), uT: f.time, uSteam: steamAt, uTpSun: SUN, uSunCol: sun });
        gl.bindVertexArray(G.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 126 + 70);
        G.setState({});
      };
      world.drawItems = (f) => {
        const L = world.look, keep = [world.shadow, L.sun, L.ambSky, L.ambGround, L.aureole, L.ridgeLit];
        const indoor = world.shadow;
        L.ambSky = AMB_OUT_S; L.ambGround = AMB_OUT_G; L.aureole = 0.3;
        for (const it of [...world.items.filter((i) => !i.late), ...world.items.filter((i) => i.late)]) {
          world.shadow = it === world.teleportBay ? indoor : yard;
          L.sun = it === world.trees ? TREE_SUN : SUN_SURF;
          L.ridgeLit = (keep[5] ?? 1) * keep[1][0] / L.sun[0];
          it.draw(world, f);
        }
        [world.shadow, L.sun, L.ambSky, L.ambGround, L.aureole, L.ridgeLit] = keep;
        drawAir(f, L.sun);
      };

      const lamps = [
        { pos: [-9.5, 5.5, -9.55], dir: norm([0.3, -0.78, 0.55]), power: [15, 9.5, 4.6] },
        { pos: [-2.45, 6.95, -9.6], dir: norm([0.12, -0.82, 0.56]), power: [17, 11, 5.2] },
        { pos: [-10.5, 5.4, -1.2], dir: norm([0.8, -0.6, -0.05]), power: [13, 8.4, 4.2] },
        { pos: [8.3, 6.5, -9.6], dir: norm([-0.34, -0.8, 0.5]), power: [14, 9, 4.6] },
      ];
      const stat = new Geo();
      buildShell(stat);
      buildDoor(stat);
      buildLamps(stat, lamps);
      buildGallery(stat);
      buildWallFittings(stat);
      buildDressing(stat);
      buildRack(stat, -10.1, 3.1, 10.0, 517);
      buildRack(stat, 11.15, -0.9, 6.0, 1291);
      buildBay(stat);
      buildCables(stat);
      buildPad(stat);
      const headGeo = buildHead(stat);
      buildFarYard(stat);
      for (let k = 0; k < 9; k++) for (const s of [-1, 1]) {
        const h = hash3(k, s + 2, 31), h2 = hash3(k, s + 2, 33);
        const z = -13 - k * 4.2 + (h - 0.5) * 1.9, x = 2.9 + (z + 10) * -0.04 + s * 3.1 + (h2 - 0.5) * 0.6;
        box(stat, ID, [x, 0.02, z], [0.085, 0.02, 0.085], 0.015, M.ARMOR, 0.3);
        box(stat, ID, [x, 0.15, z], [0.022, 0.12, 0.022], 0.018, M.STEEL, 0.4);
        box(stat, ID, [x, 0.275, z], [0.05, 0.014, 0.05], 0.012, M.ARMOR, 0.3);
        em(stat, ID, [x, 0.33, z], [0.042, 0.045, 0.042], 0.038, E.TAXI, h2 < 0.24 ? 0.12 : 0.6 + 0.35 * h);
      }
      buildYard(stat);
      buildApron(stat);
      buildFreight(stat);
      const staticMesh = upload(G, stat);
      const headMesh = upload(G, headGeo);
      const roof = new Geo();
      buildRoofSteel(roof);
      const roofMesh = upload(G, roof);
      const front = new Geo();
      buildFront(front);
      const frontMesh = upload(G, front);
      const shutters = [upload(G, shutterGeo(-1)), upload(G, shutterGeo(1))];
      const platform = upload(G, platformGeo());
      const posts = upload(G, postGeo());
      const clamps = [upload(G, clampGeo(-1)), upload(G, clampGeo(1))];
      const coil = upload(G, coilGeo()), farCoil = upload(G, coilGeo(true));
      const farMount = upload(G, (() => { const g = new Geo(); coilMount(g, ID); return g; })());
      const floorG = new Geo();
      rect(floorG, -11, -HOLE.x, DOOR.z, 14, 0, 0);
      rect(floorG, HOLE.x, 12, DOOR.z, 14, 0, 0);
      rect(floorG, -HOLE.x, HOLE.x, DOOR.z, -HOLE.z, 0, 0);
      rect(floorG, -HOLE.x, HOLE.x, HOLE.z, 14, 0, 0);
      rect(floorG, -35, -11, -40, 2, 0, 0);
      const floorMesh = upload(G, floorG);

      const vox = buildVoxels();
      const skin = crateGeo();
      const shell = upload(G, skin);
      const shards = uploadShards(G, shardGeo(vox));
      const arriveTex = G.tex3D(VG.n[0], VG.n[1], VG.n[2], { format: 'r32f', filter: 'nearest', data: vox.arrive });
      const matter = uploadMatter(G, matterPoints(ctx.pick({ low: 14000, medium: 24000, high: 36000, ultra: 50000 })));

      const defs = world.defines;
      const meshProg = ctx.program(defs + MESH_FS, { vs: MESH_VS, name: 'teleport/mesh' });
      const holoProg = ctx.program(HOLO_FS, { vs: MESH_VS, name: 'teleport/holo' });
      const depthProg = ctx.program(DEPTH_FS, { vs: MESH_VS, name: 'teleport/depth' });
      const pieceProg = ctx.program(PIECE_FS, { vs: CRATE_VS, name: 'teleport/pieces' });
      const crateDepthProg = ctx.program(CRATE_DEPTH_FS, { vs: MESH_VS, name: 'teleport/case-depth' });
      const matterProg = ctx.program(MATTER_FS, { vs: MATTER_VS, name: 'teleport/matter' });
      const floorProg = ctx.program(defs + FLOOR_FS, { vs: FLOOR_VS, name: 'teleport/floor' });
      const hazeProg = ctx.program(HAZE_FS, { name: 'teleport/haze' });
      const upProg = ctx.program(UPSAMPLE_FS, { name: 'teleport/upsample' });
      const heatProg = ctx.program(HAZE_DISTORT_FS, { name: 'teleport/heat' });

      const n0 = ctx.pick({ low: 300, medium: 500, high: 750, ultra: 1100 });
      const n1 = n0 + ctx.pick({ low: 300, medium: 500, high: 800, ultra: 1200 });
      const moteCount = n1 + ctx.pick({ low: 250, medium: 400, high: 600, ultra: 900 });
      const motes = ctx.particles({ count: moteCount, update: MOTE_UPDATE, look: MOTE_LOOK, shutter: 1 / 110, soft: 0.05, minPx: 0.75, occlusion: 0 });
      const lines = ctx.segments(6144);
      const arcs = ctx.segments(6144);
      const sparkSeg = ctx.segments(3072);
      const ribbons = ctx.segments(3072);

      const size = ctx.pick({ low: [72, 24, 56], medium: [96, 32, 72], high: [112, 40, 88], ultra: [136, 48, 104] });
      const voxelSize = 6 / size[0];
      const fluid = ctx.fluid({
        size, voxel: voxelSize, min: [-3, 0, -size[2] * voxelSize / 2], floor: true,
        source: VAPOUR_SOURCE, medium: VAPOUR_MEDIUM,
        params: { buoyancy: 0, weight: 13, vorticity: 2.0, turbulence: 0.36, turbFreq: 2.6, turbScroll: 0.4, damping: 0.3, maxSpeed: 5, smokeDissipation: 0.26, restPeriod: 1.3 },
      });
      const vol = ctx.volume(fluid, {
        medium: { uDensity: 2.9, uGlow: [0, 0, 0] },
        params: {
          sunDir: SUN, sunColor: [0.3, 0.36, 0.44], skyColor: [0.085, 0.11, 0.17], groundColor: [0.05, 0.042, 0.038],
          g1: 0.45, g2: -0.15, detailScale: 2.2, detail: 0.4, erodeRef: 0.8, warp: 0.035, stepVoxels: 1.1, resolution: 0.75, densityCut: 0.004, temporal: 0.85,
        },
      });

      let rt = null, sizeW = 0, sizeH = 0;
      const resize = (w, h) => {
        if (w === sizeW && h === sizeH) return;
        if (rt) {
          G.gl.deleteFramebuffer(rt.refl.fb); G.fbos.delete(rt.refl);
          G.gl.deleteFramebuffer(rt.reflColor.fb); G.fbos.delete(rt.reflColor);
          G.destroyTexture(rt.color); G.destroyTexture(rt.depth);
          G.destroyTarget(rt.haze);
        }
        sizeW = w; sizeH = h;
        const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
        const color = G.tex2D(hw, hh, { format: 'rgba16f', filter: 'mipmap' });
        const depth = G.tex2D(hw, hh, { format: 'depth32f' });
        rt = { color, depth, refl: G.fbo([color], depth), reflColor: G.fbo([color]), haze: G.target(hw, hh, ['rgba16f']), hw, hh };
        rt.reflColor.tex = color;
      };

      const em4 = new Float32Array(80);
      const lampP = new Float32Array(16), lampC = new Float32Array(16), lampD = new Float32Array(16);
      const ptP = new Float32Array(64), ptC = new Float32Array(64);
      const segA = new Float32Array(48), segB = new Float32Array(48), segC = new Float32Array(48);
      const occP = new Float32Array(88), occH = new Float32Array(88);
      lamps.forEach((l, i) => {
        lampP.set([...l.pos, 0.35], i * 4);
        lampD.set([...l.dir, i === 2 ? 0.3 : 0.42], i * 4);
      });
      const STATIC_OCC = [
        [[-9.48, 1.26, 0.53], 1.54, [1.2, 1.26, 0.62]],
        [[-13.3, 0.6, -9.6], 0.0, [0.8, 0.6, 0.9]],
        [[-5.85, 1.0, -3.3], 0.62, [0.62, 1.0, 0.34]],
        [[-7.2, 0.44, -1.2], 0.0, [0.29, 0.44, 0.29]],
        [[-7.6, 0.55, 1.3], 0.25, [0.48, 0.55, 0.48]],
        [[9.0, 1.26, -7.9], -0.2, [1.2, 1.26, 0.62]],
        [[3.8, 0.34, 2.2], 0.42, [0.66, 0.34, 0.52]],
        [[4.5, 0.45, 1.0], 0.0, [0.27, 0.45, 0.27]],
        [[-2.85, 0.45, 3.55], 0.72, [0.74, 0.28, 0.44]],
        [[6.0, 0.44, -6.9], 0.0, [0.29, 0.44, 0.29]],
        [[8.0, 0.55, -3.0], -0.3, [0.55, 0.55, 0.55]],
        [[-6.62, 0.44, -0.8], 0.0, [0.29, 0.44, 0.29]],
        [[-7.3, 0.44, -0.45], 0.0, [0.29, 0.44, 0.29]],
        [[6.55, 0.44, -6.45], 0.0, [0.29, 0.44, 0.29]],
        [[-10.1, 0.3, 6.55], 0.0, [0.52, 0.3, 3.45]],
        [[11.15, 0.3, 2.55], 0.0, [0.52, 0.3, 3.45]],
      ];
      STATIC_OCC.forEach(([c, yaw, h], i) => { occP.set([...c, yaw], i * 4); occH.set([...h, 1], i * 4); });

      const pulseAt = (t, ch) => (0.45 + 0.55 * ch) * Math.max(S(T.pulse, T.pulse + 0.4, t) * (1 - S(T.lock + 0.1, T.lock + 0.8, t)), S(T.recall - 0.1, T.recall + 0.3, t) * (1 - S(T.implode + 0.2, T.implode + 0.7, t)));

      const state = (t) => {
        const col = column(t), ch = charge(t), lamp = lampLevel(t), flash = flashAt(t), inK = intake(t), dk = dimK(t);
        const flick = 1 + 0.02 * FX.noise1(t * 23, 5) + 0.012 * FX.noise1(t * 61, 9);
        const frac = builtFraction(vox.surf, buildT(t));
        const snatch = S(T.implode - 0.12, T.implode - 0.01, t) * (t < T.implode + 0.3 ? 1 : 0);
        const colLight = t < T.implode - 0.02 ? col : t < T.implode + 0.8 ? (1 - S(T.implode + 0.5, T.implode + 0.8, t)) * Math.exp(-Math.max(t - T.implode, 0) / 0.15) : 0;
        const kick = t >= T.ignite && t < T.ignite + 0.5 ? S(0, 0.012, t - T.ignite) * Math.exp(-(t - T.ignite) * 16) : 0;
        const colK = colLight * flick * (t < T.dis0 ? 0.6 + 0.4 * frac : 0.85) * (1 - 0.68 * dk) + 1.3 * kick;
        const cy = crateY(t);
        const status = t < T.status || t > T.recall;
        const lampsOut = 1 - S(T.dis0 - 0.25, T.dis0 - 0.05, t);
        const lens = 0.06 + S(0.6, 0.9, t) * (1 - S(T.implode + 0.5, T.implode + 1.1, t)) * 0.3 + ch * 0.35 + col * 0.85 + 0.35 * Math.exp(-Math.max(t - T.lock - 0.3, 0) * 0.9) * S(T.lock, T.lock + 0.2, t);
        const set = (i, r, g, b) => em4.set([r, g, b, 0], i * 4);
        set(E.LAMP, 6.5 * lamp, 4.2 * lamp, 2.2 * lamp);
        const beacon = S(0.05, 0.3, t) * (1 - S(T.implode + 0.6, DUR - 0.12, t));
        set(E.BEACON, 2.8 * beacon + 0.06, 1.15 * beacon + 0.025, 0.12 * beacon);
        const strip = S(0.1, 0.55, t) * Math.max(1 - S(T.lock + 0.9, T.lock + 2.0, t), S(T.recall, T.recall + 0.4, t) * (1 - S(T.implode + 0.5, DUR - 0.15, t)));
        const la = t - T.land, blink = la < 0 || la > 0.3 ? 1 : la < 0.06 || (la > 0.13 && la < 0.19) ? 2.6 : 0.12;
        set(E.STRIP, 0.08 * strip * blink + 0.004, 0.95 * strip * blink + 0.02, 1.35 * strip * blink + 0.03);
        const ha = t - T.implode, heat = ha < 0 ? 0 : S(0, 0.25, ha) * Math.exp(-ha / 0.5) * (1 - S(0.85, 1.12, ha));
        const lc = lens * (1 - 0.9 * S(0, 0.04, ha) * (1 - S(0.5, 1.1, ha)));
        set(E.LENS, 0.5 * lc + 7.0 * heat, 2.3 * lc + 2.0 * heat * heat + 0.25 * heat, 3.1 * lc + 0.3 * heat * heat * heat);
        set(E.STATUS, (status ? 2.4 : 0.08) * lampsOut, (status ? 0.09 : 2.1) * lampsOut, (status ? 0.04 : 0.6) * lampsOut);
        set(E.BOOTH, 0.34, 0.22, 0.11);
        set(E.SHAFT, 0.1, 0.05, 0.01);
        set(E.DOORLAMP, 0.08, 1.4, 0.45);
        set(E.RUNWAY, 3.4, 2.4, 1.1);
        set(E.TAXI, 0.16, 0.6, 4.6);
        const bedK = 1 - 0.7 * S(T.lock - 0.05, T.lock + 0.2, t) * (1 - S(T.recall, T.recall + 0.2, t));
        set(E.BED, 0.06 * col * bedK, (0.55 * col + 0.05 * ch * (1 - col)) * bedK, (0.8 * col + 0.08 * ch * (1 - col)) * bedK);
        set(E.HEADLED, 0.1 + 0.25 * ch, 0.7 + 1.3 * ch, 0.85 + 1.7 * ch);
        set(E.HOLD, 0.55, 0.32, 0.12);
        set(E.NAVR, 3.0, 0.12, 0.06);
        set(E.NAVG, 0.08, 2.6, 0.5);
        const strobe = Math.pow(Math.max(0, Math.cos((TAU * 9 * t) / DUR)), 40);
        set(E.STROBE, 0.1 + 5 * strobe, 0.1 + 5 * strobe, 0.12 + 5.5 * strobe);

        for (let i = 0; i < 4; i++) {
          const p = lamps[i].power;
          lampC.set([p[0] * lamp, p[1] * lamp, p[2] * lamp, 0], i * 4);
        }
        const colI = [2.7 * colK, 11.2 * colK, 15.7 * colK];
        ptP.fill(0); ptC.fill(0);
        let occl = 0;
        const pt = (i, p, r, c, haze = 1, shade = false) => { ptP.set([p[0], p[1], p[2], r], i * 4); ptC.set([c[0], c[1], c[2], haze], i * 4); if (shade) occl |= 1 << i; };
        let nSeg = 0;
        const seg = (a, b, r, c, reach, shade = 0) => {
          if (nSeg >= 12 || c[0] + c[1] + c[2] <= 0.003) return;
          segA.set([a[0], a[1], a[2], r], nSeg * 4); segB.set([b[0], b[1], b[2], reach], nSeg * 4); segC.set([c[0], c[1], c[2], shade], nSeg * 4); nSeg++;
        };
        if (ch > 0.01) {
          const a = coilTip(0, t), b = coilTip(1, t), c = coilTip(2, t), d = coilTip(3, t);
          const k = ch * (0.9 + 0.2 * FX.noise1(t * 7, 2));
          pt(0, [(a[0] + c[0]) / 2 + 0.1, (a[1] + c[1]) / 2 + 0.12, 0], 0.35, [0.14 * k, 0.75 * k, 1.1 * k]);
          pt(1, [(b[0] + d[0]) / 2 - 0.1, (b[1] + d[1]) / 2 + 0.12, 0], 0.35, [0.14 * k, 0.75 * k, 1.1 * k]);
        }
        const key = S(T.build0 - 0.15, T.build0 + 0.35, t) * (1 - S(T.recall + 0.6, T.implode, t)) * (1 - 0.35 * dk);
        if (key > 0.01) {
          pt(2, [0.75, HEAD_Y - 0.45, 1.75], 0.5, [2.4 * key, 2.15 * key, 2.0 * key], 0.025);
          pt(8, [0.1, 0.46, 1.45], 0.35, [0.12 * key, 0.11 * key, 0.1 * key], 0.025);
        }
        if (t >= T.implode) {
          const k = Math.exp(-(t - T.implode) * 9);
          if (k > 0.01) pt(3, [0, HEAD_Y - 0.4, 0.3], 1.5, [17 * k, 42 * k, 56 * k], 0.05, true);
        } else {
          const lk = t >= T.lock ? S(0, 0.012, t - T.lock) * Math.exp(-(t - T.lock) / 0.15) : 0;
          if (lk > 0.004) pt(3, [0.3, cy + 1.7, 1.45], 0.55, [5.2 * lk, 7.6 * lk, 9.6 * lk], 0.04, true);
          else if (flash > 0.01) pt(3, [0, cy + 1.35, 0.15], 0.9, [4.5 * flash, 11 * flash, 14.5 * flash], 0.12);
        }
        const lu = t >= T.lock ? Math.exp(-(t - T.lock) * 9) : 0;
        if (lu > 0.01) pt(4, [0, cy - 0.74, 0.3], 0.3, [0.8 * lu, 3.0 * lu, 4.3 * lu], 0.2);
        if (beacon > 0.01) {
          const a = (t * TAU * 13) / DUR;
          pt(5, [7.25 + Math.sin(a) * 0.35, 4.68, DOOR.z + 0.14 + Math.abs(Math.cos(a)) * 0.35], 0.12, [2.6 * beacon, 1.05 * beacon, 0.1 * beacon]);
        }
        const after = S(T.lock, T.lock + 0.2, t) * Math.exp(-Math.max(t - T.lock - 0.2, 0) * 1.4);
        if (after > 0.02) pt(6, [0, 0.6, 1.35], 0.4, [0.12 * after, 0.6 * after, 0.85 * after], 0.4);
        pt(7, [0, 0.55, 0], 0.4, [0.02 * ch, 0.4 * ch * (1 - col), 0.55 * ch * (1 - col)]);
        const lensC = [em4[E.LENS * 4], em4[E.LENS * 4 + 1], em4[E.LENS * 4 + 2]];
        pt(9, [-0.55, HEAD_Y - 0.3, 0.15], 0.5, mul(lensC, 0.32), 0.02);
        pt(10, [0.55, HEAD_Y - 0.3, 0.15], 0.5, mul(lensC, 0.32), 0.02);
        if (t > T.implode) {
          const u = t - T.implode, k = S(0, 0.05, u) * Math.exp(-u * 3.2);
          if (k > 0.01) pt(11, [0, lerp(HEAD_Y - 0.45, 0.9, S(0, 0.75, u)), 0.2], 0.45, [6.0 * k, 3.0 * k, 1.1 * k], 0.06);
        }
        const ld = S(T.land - 0.02, T.land + 0.05, t) * Math.exp(-Math.max(t - T.land - 0.05, 0) * 11);
        if (ld > 0.01) {
          const cool = S(T.land + 0.02, T.land + 0.3, t);
          const c = [lerp(1.5, 0.8, cool) * ld, lerp(0.85, 0.22, cool) * ld, lerp(0.34, 0.04, cool) * ld];
          pt(12, [-1.02, 0.33, 0.74], 0.12, c, 0.1);
          pt(13, [1.02, 0.33, -0.72], 0.12, c, 0.1);
        }
        for (let i = 0; i < CRACKLE.length; i++) {
          const u = ((t - CRACKLE[i][0] + DUR) % DUR) / CRACKLE_LIFE;
          if (u >= 1) continue;
          const e = crackleEnd(i), k = (1 - u * u) * (0.6 + 0.4 * FX.noise1(t * 23, 9));
          pt(4, [e[0], e[1] + 0.16, e[2]], 0.18, [0.22 * k, 0.9 * k, 1.35 * k], 0.15);
        }

        for (let k = 0; k < BIG.length; k++) {
          const B = BIG[k], u = t - B.t;
          if (u < -0.036 || u > 0.5) continue;
          const b = coilTip(B.k, t);
          if (u < 0) {
            const full = boltPath(B.a, b, FX.rng(k * 1931 + 7), 0.26, 1), m = clamp(1 + u / 0.036, 0.08, 1) * (full.length - 1);
            for (let i = 0; i < m; i++) seg(full[i], full[i].map((v, q) => lerp(v, full[i + 1][q], Math.min(1, m - i))), 0.09, [0.12, 0.22, 0.4], 6, 0);
            continue;
          }
          const e = S(0, 0.012, u) * Math.exp(-u * 10);
          if (e < 0.02) continue;
          const path = boltPath(B.a, b, FX.rng(k * 1931 + 7), 0.26, 1);
          for (let i = 0; i + 1 < path.length; i++) seg(path[i], path[i + 1], 0.09, [1.25 * e, 2.65 * e, 3.9 * e], 9, S(0.05, 0.25, e));
          pt(12 + (k & 1), add(b, [0, 0.12, 0]), 0.1, [2.2 * e, 5.0 * e, 7.0 * e], 0.15);
          if (u < 0.1) pt(3, add(path[Math.floor(path.length / 2)], [0, 0, 0.12]), 0.14, [1.9 * e, 4.2 * e, 6.0 * e], 0.05, true);
        }
        const nGlow = nSeg;
        if (t > T.charge && t < T.implode + 0.3) {
          const acc = [0, 0, 0, 0].map(() => [0, 0, 0, 0]);
          const si0 = Math.floor(t / SLOT);
          for (let si = si0; si > si0 - 8; si--) for (let n = 0; n < 3; n++) {
            const A = arcSpec(si, n);
            if (!A || t <= A.ts) continue;
            const u = t - A.ts, w = A.power * S(0, 0.12, u) * Math.exp(-Math.max(u - 0.12, 0) / 0.13), a = acc[A.k];
            a[0] += w * A.b[0]; a[1] += w * A.b[1]; a[2] += w * A.b[2]; a[3] += w;
          }
          acc.forEach((a, k) => {
            if (a[3] < 0.03) return;
            const I = Math.min(1.5, a[3]) * 0.3;
            const from = coilTip(k, t);
            let to = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
            if (crateOn(t)) {
              let s0 = 0, s1 = 1;
              [1.2, 0.9, 0.93].forEach((half, i) => {
                const mid = i === 1 ? cy : 0, d = to[i] - from[i];
                if (Math.abs(d) < 1e-6) { if (Math.abs(from[i] - mid) > half) s1 = -1; return; }
                const u = (mid - half - from[i]) / d, v = (mid + half - from[i]) / d;
                s0 = Math.max(s0, Math.min(u, v)); s1 = Math.min(s1, Math.max(u, v));
              });
              if (s0 <= s1) to = to.map((v, i) => from[i] + (v - from[i]) * s0);
            }
            seg(from, to, 0.1, [0.5 * I, 2.1 * I, 3.1 * I], 9);
          });
        }
        if (t > T.charge && t < T.implode) {
          let n = 0;
          for (const A of arcList(t)) {
            if (n >= 2) break;
            const I = A.power * (1 - A.age * 0.65) * (0.7 + 0.55 * FX.noise1(t * 34 + A.seed * 3.1, 23));
            const out = A.onCrate ? norm(sub(A.b, [0, cy, 0])) : [0, 1, 0];
            pt(14 + n, add(A.b, mul(out, A.onCrate ? 0.2 : 0.1)), 0.07, mul([0.34 * I, 1.5 * I, 2.3 * I], A.onCrate ? 1.7 : 1), 0.04);
            n++;
          }
        }
        const strp = [em4[E.STRIP * 4] * 0.022, em4[E.STRIP * 4 + 1] * 0.022, em4[E.STRIP * 4 + 2] * 0.022];
        for (const s of [-1, 1]) seg([s * 1.55, DECK_Y + 0.035, -0.7], [s * 1.55, DECK_Y + 0.035, 0.7], 0.09, strp, 4.5);
        for (const s of [-1, 1]) seg([-0.8, DECK_Y + 0.035, s * 1.24], [0.8, DECK_Y + 0.035, s * 1.24], 0.09, strp, 4.5);
        const pu = pulseAt(t, ch);
        seg([-4.5, 0.11, -1.9], [-2.45, 0.19, -0.7], 0.1, [0.004 * pu, 0.05 * pu, 0.075 * pu], 3.5);
        seg([4.4, 0.11, -1.85], [2.45, 0.19, -0.65], 0.1, [0.004 * pu, 0.05 * pu, 0.075 * pu], 3.5);

        const solid = crateOn(t) ? Math.min(1, frac * 1.15) : 0;
        const iC = STATIC_OCC.length * 4;
        occP.set([0, cy - 0.02, 0, 0], iC);
        occH.set([0.9, 0.58, 0.64, solid], iC);
        occP.set([0, 4.6 + HEAD_DY, 0, 0], iC + 4);
        occH.set([1.45, 0.36, 1.15, 1], iC + 4);
        for (let k = 0; k < 4; k++) {
          const F = coilPose(k, t), c = apply(F, [0.17, 0, 0]);
          occP.set([c[0], c[1], c[2], Math.atan2(-F.x[2], F.x[0])], iC + 8 + k * 4);
          occH.set([0.24, 0.06 + 0.07 * coilTilt(t, k), 0.06, 0.85], iC + 8 + k * 4);
        }
        const body = col * (t < T.recall ? 0.3 + 0.7 * frac : 0.43) * (1 - 0.62 * dk) * flick * (1 - S(T.implode - 0.004, T.implode + 0.022, t));
        const cargo = crateOn(t) ? Math.min(1, frac * 1.5) : 0;
        return { t, col, body, colK, colI, ch, lamp, flash, frac, cy, lens, intake: inK, squeeze: squeeze(t), snatch, cargo, occl, nSeg, nGlow, solid };
      };
      const baseU = (f, st) => ({
        uTime: st.t, uT: st.t, uTpSun: SUN,
        uLampP: lampP, uLampC: lampC, uLampD: lampD, uPtP: ptP, uPtC: ptC, uOccP: occP, uOccH: occH,
        uFoot: [0.9, 0.64, st.cy - CRATE_HALF, st.solid],
        uColI: st.colI, uAmbS: [0.058 + 0.02 * st.lamp, 0.09, 0.182], uAmbG: [0.054 + 0.016 * st.lamp, 0.044, 0.045],
        uDoorA: [0.122, 0.086, 0.098], uTpSunCol: SUN_SURF, uAmbOutS: AMB_OUT_S, uAmbOutG: AMB_OUT_G, uYardMap: yard.depth, uYardVP: yard.vp, uEm: em4, uArrive: arriveTex, uBuildT: buildT(st.t),
        uFrost: S(T.lock - 0.3, T.land + 0.35, st.t) * (1 - S(T.lock + 1.3, T.recall + 0.3, st.t)),
        uPulse: pulseAt(st.t, st.ch), uPtOccl: st.occl, uSegA: segA, uSegB: segB, uSegC: segC, uSegN: st.nSeg,
        uStripFill: S(0.15, 1.8, st.t) * (1 - S(T.implode + 0.6, DUR - 0.2, st.t)) * 1.15,
        uLensSeq: st.t < T.implode ? clamp((st.t - 0.7) / 0.85, -0.1, 1.4) : 1.4 - 1.5 * S(T.implode + 0.25, T.implode + 0.95, st.t), uScan: [scanX(st.t), scanAmt(st.t)],
        uDissolve: 0, uClipY: -1e3, uLampLvl: st.lamp,
        uLockAge: st.t - T.lock,
        uDeckFrost: S(T.lock - 0.4, T.land + 1.2, st.t) * (1 - S(T.implode - 0.3, DUR - 0.12, st.t)), uMarks: marks,
        uCaseAO: [st.cy - 0.625, crateOn(st.t) ? Math.min(1, st.frac * 4) : 0],
        uLift: 0.7 * liftField(st.t) * S(0.0, 0.06, st.frac),
        uFrac: st.frac,
        uResid: resid(st.t),
        uWrap: 0.34 * st.body, uGlowS: S(T.recall, T.dis0, st.t), uEdgeK: st.t < T.recall ? 1 : 0.5,
      });

      const drawGeo = (prog, mesh, uniforms) => {
        G.use(prog, uniforms);
        gl.bindVertexArray(mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      };
      const drawSet = (prog, U, t, withFront = true, withRoof = true) => {
        drawGeo(prog, staticMesh, { ...U, uModel: IDENT });
        if (withRoof) drawGeo(prog, roofMesh, { ...U, uModel: IDENT });
        if (withFront) drawGeo(prog, frontMesh, { ...U, uModel: IDENT });
        const hy = 0.025 * headKick(t);
        drawGeo(prog, headMesh, { ...U, uModel: translate(0, hy, 0) });
        shutters.forEach((m, i) => drawGeo(prog, m, { ...U, uModel: translate((i ? 1 : -1) * 1.2 * shutterOpen(t - (i && t < T.implode ? 0.06 : 0)), hy, 0) }));
        const py = PLAT_Y - 0.046 * thud(t);
        drawGeo(prog, platform, { ...U, uModel: translate(0, py, 0) });
        drawGeo(prog, posts, { ...U, uModel: translate(0, postTop(t), 0) });
        const ci = clampIn(t) * 0.085;
        clamps.forEach((m, i) => drawGeo(prog, m, { ...U, uModel: translate((i ? -1 : 1) * ci, py, 0) }));
        for (let k = 0; k < 4; k++) drawGeo(prog, k ? coil : farCoil, { ...U, uModel: modelMat(coilPose(k, t)) });
        drawGeo(prog, farMount, { ...U, uModel: modelMat(frame([COIL[0][0], DECK_Y, COIL[0][1]], coilYaw(0, t))) });
      };
      const drawCrate = (prog, U, t) => {
        if (!crateOn(t)) return;
        drawGeo(prog, shell, { ...U, uModel: cargoMat(t), uDissolve: 1, uT: t });
      };

      hooks.shadow = (w, f) => {
        const U = { uViewProj: w.shadow.vp };
        drawSet(depthProg, U, f.time);
        drawCrate(crateDepthProg, { ...U, uArrive: arriveTex, uBuildT: buildT(f.time) }, f.time);
        gl.bindVertexArray(null);
      };

      let frameU = null;
      hooks.draw = (w, f) => {
        const U = { ...w.uniforms(), ...frameU, ...f.camera.uniforms(f.width, f.height) };
        G.bind(f.scene);
        G.setState({ depthTest: true, depthWrite: true, cull: true });
        drawSet(meshProg, U, f.time, true, f.camera.eye[1] < 6.5);
        G.setState({ depthTest: true, depthWrite: true, cull: false });
        drawCrate(meshProg, U, f.time);
        G.setState({ depthTest: true, depthWrite: true, cull: true });
        drawGeo(floorProg, floorMesh, { ...U, uRefl: rt.color, uScorch: scorch });
        gl.bindVertexArray(null);
        G.setState({});
      };

      const DRAWS = [[1, 0.95, 0.9, 0.0], [4, 0.5, -0.6, 0.09], [6, 1.2, 0.45, 0.17], [9, 0.65, -1.15, 0.04], [11, 0.4, 0.8, 0.25],
        [14, 1.0, -0.35, 0.13], [17, 0.55, 1.25, 0.31], [19, 0.8, -0.85, 0.21], [20, 0.35, 0.3, 0.1]];
      const STREAM_SLOT = 0.24;
      const feedCache = new Map();
      const frontCell = (li, slot) => {
        const key = slot * 32 + li;
        let got = feedCache.get(key);
        if (got) return got;
        const b = buildT(clamp(slot * STREAM_SLOT, T.build0 + 0.15, T.dis1));
        const rnd = FX.rng(slot * 131 + li * 17 + 3);
        const [lx, lz] = LENS[li], n = vox.surf.length;
        let lo = 0, hi = n;
        while (lo < hi) { const m = (lo + hi) >> 1; if (vox.surf[m].t < b) lo = m + 1; else hi = m; }
        let best = 1e9;
        for (let k = 0; k < 28; k++) {
          const v = vox.surf[clamp(lo - 1 - Math.floor(rnd() * 170), 0, n - 1)];
          const s = Math.hypot(v.p[0] - 1.1 * lx, v.p[2] - 1.1 * lz) + 0.45 * rnd() - 0.25 * v.p[2] - 0.15 * v.p[0];
          if (s < best) { best = s; got = v.p; }
        }
        feedCache.set(key, got);
        return got;
      };
      const streamShape = (t, j, [li, w, bow], cy) => {
        const tk = t / STREAM_SLOT + j * 0.37, slot = Math.floor(tk), m = S(0.0, 1.0, tk - slot);
        const A = frontCell(li, slot), B = frontCell(li, slot + 1);
        const dst = [lerp(A[0], B[0], m), cy + lerp(A[1], B[1], m), lerp(A[2], B[2], m)];
        dst[1] = Math.min(dst[1], cy + frontY(t) + 0.05);
        const [lx, lz] = LENS[li];
        if (t > T.recall) { dst[0] = lerp(dst[0], 1.05 * lx, 0.65); dst[2] = lerp(dst[2], lz, 0.65); }
        const sway = 0.12 * Math.sin(t * (1.7 + 0.31 * j) + j * 2.6);
        const c1 = [dst[0] + bow * 0.13 + sway * 0.5, dst[1] + 0.42 + 0.12 * w, dst[2] + 0.1 + 0.12 * Math.abs(bow)];
        const c2 = [lx + bow * 0.2 + sway, HEAD_Y - 0.62 - 0.25 * w, lz - bow * 0.09];
        return { dst, c1, c2, src: [lx, HEAD_Y - 0.02, lz] };
      };
      const ropeA = new Float32Array(36), ropeB = new Float32Array(36), ropeC = new Float32Array(36), ropeD = new Float32Array(36);
      const shapeRopes = (st) => {
        if (st.t < T.recall) return;
        DRAWS.forEach((e, j) => {
          const P = streamShape(st.t, j, e, st.cy);
          ropeA.set([...P.dst, e[1]], j * 4);
          ropeB.set(P.c1, j * 4);
          ropeC.set(P.c2, j * 4);
          ropeD.set(P.src, j * 4);
        });
      };
      const funnel = (p, s, t) => {
        const tw = s * (2 - s) * 2.3 + s * 1.15 * (t - T.recall), c = Math.cos(tw), n = Math.sin(tw), k = 1 - 0.42 * S(0, 1, s);
        const x = p[0], z = p[2];
        p[0] = (c * x - n * z) * k; p[2] = (n * x + c * z) * k;
      };
      const buildRibbons = (st, eye) => {
        ribbons.clear();
        const t = st.t;
        if (t <= T.recall) return;
        const ex = eye[0], ez = eye[2], el = Math.hypot(ex, ez) || 1;
        const cv = recallOn(t), late = gather(t), bot = colBot(t), cyNow = st.cy;
        if (cv <= 0.001) return;
        DRAWS.forEach(([, w, , delay], j) => {
          const on = cv * S(T.recall + 0.06 + delay, T.recall + 0.24 + delay, t);
          if (on <= 0.001) return;
          const { dst, c1, c2, src } = streamShape(t, j, DRAWS[j], cyNow);
          for (let g = 0, n = Math.round(24 + 30 * w); g < n; g++) {
            const h1 = hash3(j, g, 91), h2 = hash3(j, g, 93), h3 = hash3(j, g, 97), h4 = hash3(j, g, 101);
            const s = (h1 + t * (0.8 + 0.2 * h2)) % 1, s2 = Math.max(0, s - 0.003 - 0.006 * h3);
            const rad = (0.07 + 0.25 * Math.sin(Math.PI * s)) * Math.sqrt(h4) * (1 + 1.1 * late) * (1 - 0.6 * late);
            const off = [Math.cos(TAU * h3) * rad, (h2 - 0.5) * 0.34, Math.sin(TAU * h3) * rad];
            const at = (a) => {
              const q = 1 - a, p = [0, 0, 0];
              for (let k = 0; k < 3; k++) p[k] = q * q * q * dst[k] + 3 * q * q * a * c1[k] + 3 * q * a * a * c2[k] + a * a * a * src[k];
              funnel(p, a, t);
              if (late > 0) { const gk = 1 - 0.84 * late * S(0, 0.25, a); p[0] *= gk; p[2] *= gk; }
              const amp = S(0, 0.3, a) * (1 - 0.75 * S(0.75, 1, a)) * 0.32, gy = p[1] * 1.7 - t * 1.4;
              const ex_ = FX.noise1(p[0] * 1.7 + gy * 1.3 + p[2] * 0.4, 31) * 0.5, ey_ = FX.noise1(p[1] * 1.1 + p[2] * 1.7 - t * 1.2, 37) * 0.5, ez_ = FX.noise1(p[2] * 1.7 + gy * 0.9 - p[0] * 0.6, 41) * 0.5;
              p[0] += off[0] + ex_ * amp; p[1] += off[1] + ey_ * amp * 0.6; p[2] += off[2] + ez_ * amp;
              return p;
            };
            const p = at(s);
            if (p[1] < bot) continue;
            const l = Math.hypot(p[0], p[2]) || 1;
            const face = 0.12 + 0.88 * S(-0.25, 0.7, (p[0] * ex + p[2] * ez) / (l * el));
            const knot = S(0.1, 0.7, FX.noise1((s - t * 0.9) * 7.0 + j * 3.7, 53) * 0.5 + 0.5);
            const c = on * (0.35 + 0.65 * w) * face * S(0, 0.07, s) * (1 - 0.6 * S(0.86, 1.0, s)) * (0.06 + 0.95 * h3 * h3 * h3) * (1 - 0.45 * late) * (0.11 + 0.8 * knot);
            if (c < 0.01) continue;
            const r = 0.0013 + 0.0028 * h4 * h4;
            ribbons.push(at(s2), p, r * 0.5, r, [0.17 * c, 0.95 * c, 1.46 * c], 2);
          }
        });
      };
      const piecesAt = (t) => crateOn(t) && !(t > T.lock + 0.02 && t < T.dis0);
      const pieceUniforms = (cam, w, h, t, clipY, samples = 1) => ({ ...cam.uniforms(w, h), uModel: cargoMat(t), uT: t, uHeadY: HEAD_Y - crateY(t), uTpSun: SUN, uClipY: clipY,
        uSmear: samples > 1 ? 1 / (120 * samples) : 0 });
      const drawPieces = (f, t) => {
        if (!piecesAt(t)) return;
        f.opaque(() => {
          drawGeo(pieceProg, shards, pieceUniforms(f.camera, f.width, f.height, t, -1e3, f.samples));
          gl.bindVertexArray(null);
        });
      };

      const drawMatter = (f, st, full) => {
        const t = st.t;
        if (!crateOn(t) || (t > T.lock + 0.3 && t < T.dis0 - 0.3)) return;
        G.bind(f.transparent());
        G.setState({ blend: 'add', cull: false });
        G.use(matterProg, {
          ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uModel: cargoMat(t), uT: t, uHeadY: HEAD_Y - crateY(t),
          uShutter: full.samples > 1 ? 1.6 / (120 * full.samples) : 1 / 140, uPixelScale: f.camera.pixelScale,
          uGain: (1 - 0.9 * gather(t)) * (1 - S(T.implode - 0.02, T.implode + 0.04, t)),
          uArrive: arriveTex, uBuildT: buildT(t),
          uRopeA: ropeA, uRopeB: ropeB, uRopeC: ropeC, uRopeD: ropeD, uGather: gather(t),
        });
        gl.bindVertexArray(matter.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, matter.count);
        gl.bindVertexArray(null);
        G.setState({});
      };

      const drawHolo = (f, t) => {
        if (t <= SCAN0 || t >= T.ignite + 0.9) return;
        const reach = t < (SCAN0 + SCAN1) / 2 ? scanX(t) : 1.2;
        const hold = (t < SCAN1 ? 1 : Math.exp(-(t - SCAN1) * 13)) * (0.9 + 0.1 * FX.noise1(t * 31, 6));
        const slab = t < SCAN1 + 0.05 ? scanX(t) : -9;
        G.bind(f.transparent());
        G.setState({ blend: 'add', cull: true });
        const cyc = CRATE_REST + HOVER;
        drawGeo(holoProg, shell, { ...f.camera.uniforms(f.width, f.height), uSceneDepth: f.depth, uModel: translate(0, cyc, 0), uReach: reach, uScanX: slab, uHold: hold, uT: t });
        gl.bindVertexArray(null);
        G.setState({});
      };

      const NBEAM = 7, BEAM_STEP = 0.2;
      const beamCache = new Map();
      const camF = norm([-2.72, 0.06, -6.45]), camR = norm(cross(camF, [0, 1, 0])), camU = cross(camR, camF);
      const onScreen = (p) => { const q = sub(p, [2.6, 1.72, 6.45]), z = dot(q, camF); return [dot(q, camR) / z, dot(q, camU) / z]; };
      const beamTarget = (k, slot) => {
        const key = slot * 16 + k;
        let got = beamCache.get(key);
        if (got) return got;
        const ts = (slot - k / NBEAM) * BEAM_STEP;
        const rnd = FX.rng(slot * 97 + k * 13 + 7);
        const xk = -0.8 + 1.6 * ((k + 0.5) / NBEAM);
        let p = null, onCrate = false;
        if (ts > T.build0 + 0.02) {
          const hi = Math.floor(builtFraction(vox.surf, Math.min(ts, AT1 + 0.1)) * vox.surf.length);
          let best = 1e9;
          for (let i = 0; i < 14; i++) {
            const c = vox.surf[Math.max(0, hi - 1 - Math.floor(rnd() * 130))];
            if (!c) break;
            const score = Math.abs(c.p[0] - xk) + 0.35 * rnd() - 0.3 * c.p[1];
            if (score < best) { best = score; p = [c.p[0], CRATE_REST + HOVER + c.p[1], c.p[2]]; onCrate = true; }
          }
        }
        if (!p) p = [xk + (rnd() - 0.5) * 0.35, PLAT_Y + 0.006, (rnd() - 0.5) * 1.2];
        const side = xk < -0.25 ? 1 : xk > 0.25 ? -1 : hash3(k, 17, 3) < 0.5 ? -1 : 1;
        const want = side * (0.22 + 0.2 * hash3(k, 23, 3)), tp = onScreen(p);
        let best = 1e9, li = 0;
        for (let j = 0; j < LENS.length; j++) {
          const q = onScreen([LENS[j][0], HEAD_Y, LENS[j][1]]);
          const sc = Math.abs((q[0] - tp[0]) / Math.max(q[1] - tp[1], 0.08) - want) + 0.08 * rnd();
          if (sc < best) { best = sc; li = j; }
        }
        got = { p, onCrate, l: LENS[li] };
        beamCache.set(key, got);
        return got;
      };
      const buildImplosion = (t) => {
        const t1 = T.implode, goal = [0, HEAD_Y - 0.24, 0];
        if (t < t1 - 0.3 || t > t1 + 0.22) return;
        for (let i = 0; i < 14; i++) {
          const h1 = hash3(i, 61, 9), h2 = hash3(i, 67, 9), h3 = hash3(i, 71, 9), h4 = hash3(i, 73, 9);
          const t0 = t1 - 0.3 + 0.2 * h1, u = (t - t0) / (t1 + 0.01 - t0);
          if (u <= 0 || u >= 1.1) continue;
          const a = TAU * h2, el = -1.35 + 1.45 * h3, R0 = 0.4 + 0.7 * h4;
          const from = [Math.cos(a) * Math.cos(el) * R0, goal[1] + Math.sin(el) * R0 * 1.3, Math.sin(a) * Math.cos(el) * R0];
          const at = (s) => {
            const k = Math.pow(1 - s, 1.4), tw = (2.6 + (h1 - 0.5) * 3.0) * s;
            const x = from[0] * k, z = from[2] * k;
            return [x * Math.cos(tw) - z * Math.sin(tw), lerp(from[1], goal[1], Math.pow(s, 0.8)), x * Math.sin(tw) + z * Math.cos(tw)];
          };
          const head = Math.min(1, u * u * (2.0 - u)), tail = Math.max(0, head - 0.42);
          const fade = u > 1 ? Math.max(0, 1 - (u - 1) * 10) : 1;
          for (let g = 0, n = i < 6 ? 34 : 18; g < n; g++) {
            const ha = hash3(i, g, 111), hb = hash3(i, g, 113), hc = hash3(i, g, 117), hd = hash3(i, g, 119);
            const lag = Math.pow(ha, 1.5), s = head - (head - tail) * lag * 1.15;
            if (s <= 0.004) continue;
            const spread = (0.025 + 0.14 * lag) * (1 - 0.75 * s);
            const off = [(hb - 0.5) * spread, (hc - 0.5) * spread, (hd - 0.5) * spread];
            const c = (i < 6 ? 0.66 : 0.48) * (1 - 0.65 * lag) * (0.2 + 1.0 * hd * hd) * fade;
            const r = (i < 6 ? 0.0052 : 0.0032) * (0.55 + 0.9 * hc * hc) * (1 - 0.45 * lag);
            lines.push(add(at(Math.max(0, s - 0.012 - 0.022 * hb)), off), add(at(s), off), r * 0.45, r, [0.3 * c, 1.85 * c, 2.8 * c], 3);
          }
        }
        const g = t < t1 ? S(t1 - 0.2, t1, t) : Math.exp(-(t - t1) * 16);
        if (g > 0.01) lines.push([0, goal[1] + 0.012, 0], [0, goal[1] - 0.012, 0], 0.008 + 0.018 * g, 0.008 + 0.018 * g, [2.2 * g, 4.6 * g, 5.6 * g], 6);
      };
      const beamSeg = (a, b, r, c, sheath) => {
        lines.push(a, b, r, r, c, 3);
        if (sheath > 0) lines.push(a, b, r * 6.5, r * 6.5, [c[0] * sheath * 0.45, c[1] * sheath * 0.6, c[2] * sheath * 0.6], 0);
      };
      const buildFilaments = (st) => {
        lines.clear();
        const t = st.t;
        for (let k = 0; k < LENS.length; k++) {
          const a = t - LENS_ON(k);
          if (a < 0 || a > 0.4 || t > 3.2) continue;
          const g = Math.exp(-a * 11);
          const [lx, lz] = LENS[k];
          lines.push([lx - 0.03, HEAD_Y - 0.012, lz], [lx + 0.03, HEAD_Y - 0.012, lz], 0.006, 0.006, [0.5 * g, 2.4 * g, 3.4 * g], 5);
        }
        const sa = scanAmt(t);
        if (sa > 0) {
          const x = scanX(t);
          for (const z of [-0.84, 0.84]) lines.push([x, PLAT_Y + 0.008, z], [x, PLAT_Y + 0.012, z], 0.016, 0.016, [0.9 * sa, 2.4 * sa, 3.0 * sa], 3);
          let prev = null;
          for (let i = 0; i <= 18; i++) {
            const z = -0.86 + (1.72 * i) / 18, w = 0.55 + 0.45 * FX.noise1(i * 0.9 + t * 23, 17);
            const p = [x + 0.012 * FX.noise1(i * 1.7 + t * 31, 18), PLAT_Y + 0.006, z];
            if (prev) lines.push(prev, p, 0.0045 * (0.6 + w), 0.0045 * (0.6 + w), [0.35 * sa * w * 1.3, 2.4 * sa * w * 1.3, 3.4 * sa * w * 1.3], 5);
            prev = p;
          }
        }
        const cyc = CRATE_REST + HOVER;
        if (t > SCAN0 && t < T.ignite + 0.9) {
          const reach = t < (SCAN0 + SCAN1) / 2 ? scanX(t) : 1.08;
          const hold = t < SCAN1 ? 1 : Math.exp(-(t - SCAN1) * 2.6);
          const bed = PLAT_Y + 0.009;
          for (const [cx, cz] of [[-0.93, -0.69], [0.93, -0.69], [0.93, 0.69], [-0.93, 0.69]]) {
            if (cx > reach) continue;
            const k = hold * (0.75 + 0.25 * FX.noise1(t * 13 + cx * 3 + cz, 12));
            lines.push([cx, bed, cz], [cx - Math.sign(cx) * 0.19, bed, cz], 0.0042, 0.0016, [0.14 * k, 1.1 * k, 1.6 * k], 3);
            lines.push([cx, bed, cz], [cx, bed, cz - Math.sign(cz) * 0.15], 0.0042, 0.0016, [0.14 * k, 1.1 * k, 1.6 * k], 3);
          }
        }
        buildImplosion(t);
        if (t < T.ignite - 0.02 || t > T.lock + 0.05) return;
        const gone = S(T.lock - 0.32, T.lock - 0.04, t);
        for (let k = 0; k < NBEAM; k++) {
          const h = hash3(k, 3, 7), h2 = hash3(k, 9, 1);
          const down = clamp((t - T.ignite - 0.2 * h) / 0.24, 0, 1);
          const fadeK = 1 - S(0.0, 0.55 + 0.35 * h2, gone);
          if (down < 1 || fadeK <= 0) continue;
          const tk = t / BEAM_STEP + k / NBEAM;
          const slot = Math.floor(tk), m = S(0, 1, tk - slot);
          const A = beamTarget(k, slot), B = beamTarget(k, slot + 1);
          if (!A.onCrate) continue;
          const p = [lerp(A.p[0], B.p[0], m), lerp(A.p[1], B.p[1], m) + cyc - (CRATE_REST + HOVER) + 0.004, lerp(A.p[2], B.p[2], m)];
          const duty = 0.25 + 0.75 * S(-0.1, 0.45, FX.noise1(t * 7.3 + k * 4.1, 33));
          const hot = (0.55 + 0.45 * h2) * (0.6 + 0.4 * FX.noise1(t * 53 + k * 7, 26)) * duty * fadeK;
          lines.push(p, [p[0], p[1] + 0.002, p[2]], 0.0075, 0.0075, [0.45 * hot, 1.55 * hot, 2.2 * hot], 5);
        }
        if (t > T.lock - 0.34 && t < T.lock + 0.04) {
          for (let i = 0; i < 12; i++) {
            const thick = i < 5;
            const h1 = hash3(i, 41, 5), h2 = hash3(i, 43, 5), h3 = hash3(i, 47, 5), h4 = hash3(i, 53, 5);
            const h5 = hash3(i, 59, 5), h6 = hash3(i, 61, 5), h7 = hash3(i, 67, 5);
            const t0 = T.lock - 0.33 + 0.17 * h1, dur = Math.max(0.1, T.lock + 0.01 - t0 - 0.06 * h4);
            const u = (t - t0) / dur;
            if (u <= 0 || u >= 1.3) continue;
            const goal = h5 < 0.45 ? [(h6 - 0.5) * 1.6, cyc + 0.66, (h7 - 0.5) * 1.1]
              : h5 < 0.75 ? [(h6 - 0.5) * 1.7, cyc + 0.05 + 0.5 * h7, 0.74]
                : [(h6 < 0.5 ? -1 : 1) * 0.99, cyc + 0.05 + 0.5 * h7, (h2 - 0.5) * 1.1];
            const fade = u > 1 ? Math.max(0, 1 - (u - 1) * 3.4) : 1;
            const since = t - (t0 + 0.92 * dur);
            if (since > 0 && since < 0.32) {
              const out = h5 < 0.45 ? [0, 1, 0] : h5 < 0.75 ? [0, 0, 1] : [Math.sign(goal[0]), 0, 0];
              const e1 = h5 < 0.45 ? [1, 0, 0] : h5 < 0.75 ? [1, 0, 0] : [0, 0, 1], e2 = cross(out, e1);
              for (let q = 0, n = thick ? 11 : 5; q < n; q++) {
                const g1 = hash3(i, q, 37), g2 = hash3(i, q, 41), g3 = hash3(i, q, 43), g4 = hash3(i, q, 45);
                const a = since - 0.05 * g4, life = 0.1 + 0.17 * g3;
                if (a <= 0 || a >= life) continue;
                const aq = TAU * g1, sp = 0.35 + 1.25 * g2 * g2, up = 0.25 + 0.9 * g3;
                const v = [0, 1, 2].map((j) => (e1[j] * Math.cos(aq) + e2[j] * Math.sin(aq)) * sp + out[j] * sp * up * 0.6);
                const at2 = (x) => [goal[0] + v[0] * x, goal[1] + v[1] * x - 4.9 * x * x, goal[2] + v[2] * x];
                const c = (1 - a / life) * (0.5 + 0.7 * g4) * fade;
                lines.push(at2(Math.max(0, a - 0.009)), at2(a), 0.0012, 0.0027, [1.0 * c, 2.6 * c, 3.5 * c], 3);
              }
            }
          }
        }
      };
      const jag = (pts, disp, rnd, levels) => {
        for (let l = 0; l < levels; l++) {
          const next = [pts[0]];
          for (let i = 0; i + 1 < pts.length; i++) {
            const p = pts[i], q = pts[i + 1], d = norm(sub(q, p));
            const u = norm(cross(d, Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])), w = cross(d, u);
            const a = (rnd() - 0.5) * disp, b = (rnd() - 0.5) * disp, c = (rnd() - 0.5) * disp * 0.2;
            next.push([(p[0] + q[0]) / 2 + u[0] * a + w[0] * b + d[0] * c, (p[1] + q[1]) / 2 + u[1] * a + w[1] * b + d[1] * c, (p[2] + q[2]) / 2 + u[2] * a + w[2] * b + d[2] * c], q);
          }
          pts = next;
          disp *= 0.54;
        }
        return { pts, disp };
      };
      const boltPath = (a, b, rnd, rough, levels, fineRnd = null, fine = 0, lastRnd = null, last = 0) => {
        let r = jag([a, b], v3.len(sub(b, a)) * rough, rnd, levels);
        if (fine) r = jag(r.pts, r.disp, fineRnd, fine);
        if (last) r = jag(r.pts, r.disp * 1.15, lastRnd, last);
        return r.pts;
      };
      const floorAt = (x, z) => { const ax = Math.abs(x), az = Math.abs(z); return ax < 2.28 && az < 1.73 && ax + az < 3.4 ? (ax < 1.16 && az < 0.91 ? 0.262 : 0.353) : 0.012; };
      const ground = (pts) => {
        const n = pts.length - 1;
        for (let i = 1; i <= n; i++) {
          const p = pts[i], f = floorAt(p[0], p[2]) + 0.006;
          if (p[1] >= f) continue;
          pts[i] = [p[0], f, p[2]];
          if (i > n * 0.6) return pts.slice(0, i + 1);
        }
        return pts;
      };
      const pushArc = (pts, r0, r1, c, halo, sheath, seed = 0, great = false) => {
        const n = pts.length - 1;
        if (n < 1) return;
        const wid = (i) => lerp(r0, r1, i / n) * (0.4 + 1.3 * clamp(0.5 + 0.9 * FX.noise1(i * 0.83 + seed * 0.37, 57), 0, 1))
          * (0.45 + 1.1 * clamp(0.5 + 1.2 * FX.noise1(i * 0.13 + seed * 0.91, 59), 0, 1));
        const even = wid;
        const shaped = great ? (i) => lerp(r0, r1, i / n) * clamp(even(i) / Math.max(lerp(r0, r1, i / n), 1e-6), 0.5, 1.8) * (0.3 + 0.7 * S(0, 0.07, i / n)) * (0.25 + 0.75 * S(0, 0.08, 1 - i / n)) : even;
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n, ends = Math.exp(-u * 9) + Math.exp(-(1 - u) * 9);
          const k = (1 - 0.3 * (i / n)) * (0.45 + 0.9 * clamp(0.5 + 1.1 * FX.noise1(i * 0.29 + seed * 0.53, 58), 0, 1) + 0.6 * ends)
            * (0.3 + 1.2 * clamp(0.5 + 1.3 * FX.noise1(i * 0.085 + seed * 1.37, 60), 0, 1));
          arcs.push(pts[i], pts[i + 1], shaped(i), shaped(i + 1), [c[0] * k, c[1] * k, c[2] * k], halo);
        }
        for (let i = 2; i < n - 1; i += 1) {
          if (hash3(i, seed | 0, 3) > 0.09) continue;
          const bw = r0 * (1.0 + 0.45 * hash3(i, seed | 0, 4)), bk = 0.12 + 0.24 * hash3(i, seed | 0, 5);
          arcs.push(pts[i], [pts[i][0], pts[i][1] + 0.0006, pts[i][2]], bw, bw, [c[0] * bk, c[1] * bk, c[2] * bk], 3);
        }
        if (sheath > 0) {
          const step = Math.max(1, Math.round(n / 14)), g = sheath * (c[2] / 9);
          for (let i = 0; i < n; i += step) arcs.push(pts[i], pts[Math.min(n, i + step)], r0 * 8, r0 * 8, [0.48 * g, 0.56 * g, 2.1 * g], 0);
        }
      };
      const keepOff = (pts, sx, cy, tail = 1) => {
        for (let i = 1; i < pts.length - tail; i++) {
          const p = pts[i];
          if (p[1] < cy - 0.72 || p[1] > cy + 0.68 || Math.abs(p[2]) > 1.05) continue;
          if (p[0] * sx < 0.95) pts[i] = [sx * (0.95 + 0.25 * (0.95 - p[0] * sx)), p[1], p[2]];
        }
        return pts;
      };
      const squirm = (pts, amp, t, seed) => {
        const n = pts.length - 1;
        for (let i = 1; i < n; i++) {
          const k = amp * Math.min(1, Math.min(i, n - i) / 4);
          for (let q = 0; q < 3; q++) pts[i][q] += k * FX.noise1(i * 0.61 + t * 14 + q * 7.3, seed + q * 31);
        }
        return pts;
      };
      const HOT = [3.6, 5.2, 7.6];
      const pushBolt = (a, b, rnd, I, width, levels, forks, t = 0, seed = 0, bow = 0, beat = Math.floor(t * 45), guard = null) => {
        const coarse = Math.min(3, levels), finest = levels >= 7 ? 1 : 0;
        let pts = boltPath(a, b, rnd, guard ? 0.3 : 0.42, coarse, FX.rng(seed * 977 + beat * 13 + 5), levels - coarse);
        const n = pts.length - 1;
        if (bow > 0) for (let i = 1; i < n; i++) pts[i][1] += bow * Math.sin(Math.PI * i / n);
        pts = squirm(pts, 0.011, t, seed);
        if (guard) keepOff(pts, guard[0], guard[1]);
        pts = ground(pts);
        pushArc(pts, 0.0058 * width, 0.0016 * width, [HOT[0] * I, HOT[1] * I, HOT[2] * I], 5, 0.07, seed + beat);
        const len = v3.len(sub(b, a)), main = norm(sub(b, a));
        for (let f = 0; f < forks; f++) {
          if (pts.length < 12) break;
          const at = 3 + Math.floor(((f + 0.3 + 0.5 * rnd()) / forks) * (pts.length - 9));
          const from = pts[Math.min(at, pts.length - 2)];
          const l1 = len * (0.14 + 0.3 * rnd());
          const d = norm([main[0] * 0.55 + (rnd() - 0.5) * 1.5, main[1] * 0.55 + (rnd() - 0.6) * 1.2, main[2] * 0.55 + (rnd() - 0.5) * 1.5]);
          const end = add(from, mul(d, l1));
          end[1] = Math.max(end[1], floorAt(end[0], end[2]) + 0.006);
          let fp = squirm(boltPath(from, end, rnd, 0.46, 2, FX.rng(seed * 61 + f * 7 + beat * 17), 2 + finest), 0.009, t, seed + 101 + f);
          if (guard) keepOff(fp, guard[0], guard[1], 0);
          fp = ground(fp);
          pushArc(fp, 0.0026 * width, 0.0005, [1.3 * I, 2.0 * I, 3.6 * I], 4, 0, seed + f);
          for (let q = 0; q < 2; q++) {
            if (rnd() > 0.6 || fp.length < 8) continue;
            const from2 = fp[2 + Math.floor(rnd() * (fp.length - 5))];
            const end2 = add(from2, [(rnd() - 0.5) * l1 * 0.8, (rnd() - 0.55) * l1 * 0.7, (rnd() - 0.5) * l1 * 0.8]);
            end2[1] = Math.max(end2[1], floorAt(end2[0], end2[2]) + 0.006);
            pushArc(squirm(boltPath(from2, end2, rnd, 0.5, 3 + finest), 0.006, t, seed + 211 + q), 0.0015 * width, 0.0004, [0.6 * I, 1.0 * I, 2.4 * I], 3, 0, seed + q);
          }
        }
        return pts;
      };
      const SLOT = 1 / 14;
      const arcSpec = (si, n) => {
        const ts = (si + hash3(si, n, 7, 3)) * SLOT;
        const rnd = FX.rng(si * 31 + n * 977 + 12345);
        const phase = ts < T.build0 ? 'charge' : ts < T.lock ? 'build' : ts < T.recall ? 'after' : 'recall';
        const chance = phase === 'charge' ? 0.5 * S(T.charge + 0.3, T.ignite - 0.05, ts) : phase === 'build' ? 0.18 + 0.6 * builtFraction(vox.surf, ts)
          : phase === 'after' ? (ts < T.lock + 0.35 ? 0.9 : 0.12 * Math.exp(-(ts - T.lock) * 0.9)) : 0.55 * recallOn(ts);
        if (ts < 0 || rnd() > chance) return null;
        const life = SLOT * (0.8 + 1.6 * rnd());
        const k = Math.floor(rnd() * 4);
        const [cx, cz] = COIL[k];
        let b = null, onDeck = false, onCrate = false;
        if ((phase === 'build' || (phase === 'recall' && ts > T.dis0 && crateOn(ts))) && rnd() < 0.75) {
          const hi = Math.floor(builtFraction(vox.surf, buildT(ts)) * vox.surf.length), sx = Math.sign(cx), top = vox.surf[Math.max(0, hi - 1)];
          for (let tries = 0; tries < 12 && !b && top; tries++) {
            const r = rnd(), sz = rnd() < (Math.sign(cz) > 0 ? 0.8 : 0.35) ? 1 : -1;
            const q = r < 0.4 ? [sx * 0.975, rnd() < 0.55 ? 0.5 : -0.45, sz * 0.72] : r < 0.8 ? [sx * 0.93, -0.38 + 0.74 * rnd(), sz * 0.678] : [sx * 0.91, 0.46, (rnd() - 0.5) * 1.0];
            if (q[1] < top.p[1] + 0.04) { b = [q[0], CRATE_REST + HOVER + q[1], q[2]]; onCrate = true; }
          }
        }
        if (!b) { b = [cx * (0.62 + 0.18 * rnd()), DECK_Y + 0.008, cz * (0.3 + 0.6 * rnd())]; onDeck = true; }
        return { ts, life, k, b, onDeck, onCrate, seed: si * 7 + n + 1, power: phase === 'charge' ? 0.7 : phase === 'build' ? 1.0 : 0.8 };
      };
      const BIG = [
        { t: 3.094, n: 3, a: [-1.36, HEAD_Y + 0.04, 0.95], k: 2 },
        { t: 4.34, n: 2, a: [1.38, HEAD_Y + 0.04, 0.9], k: 3 },
        { t: 5.46, n: 2, a: [-1.36, HEAD_Y + 0.04, -0.95], k: 0 },
      ].map((B) => ({ ...B, b: coilTip(B.k, B.t) }));
      const STROKES = [[0, 1.0], [0.062, 0.68], [0.14, 0.45]];
      const bigAt = (B, t) => {
        const u = t - B.t;
        if (u < -0.036 || u > 0.34) return { I: 0, k: 0, lead: 1 };
        if (u < 0) return { I: 0.16, k: 0, lead: clamp(1 + u / 0.036, 0.08, 1) };
        let I = 0.09 * Math.exp(-u / 0.11), k = 0;
        STROKES.forEach(([s, a], j) => { const d = u - s; if (j < B.n && d >= 0) { const e = a * Math.exp(-d / 0.019); if (e > I) { I = e; k = j; } } });
        return { I, k, lead: 1 };
      };
      const STRANDS = new Float32Array([0.0, 0.93, 2.0, 1.0, 2.25, 0.62, 2.9, 0.8, 4.15, 1.04, 1.6, 0.85, 1.2, 0.34, 3.6, 0.55, 5.35, 0.78, 2.4, 0.7]);
      const strandState = (t, st) => {
        const recall = t > T.recall;
        const on = recall ? recallOn(t) * S(T.recall + 0.1, T.recall + 0.45, t) * (1 - 0.55 * gather(t))
          : column(t) * S(T.ignite + 0.05, T.ignite + 0.4, t) * (t < T.lock ? 1 - 0.55 * st.intake : 0.45 * Math.exp(-(t - T.lock) * 12));
        return { uStrandK: (recall ? 1.15 : 2.2) * on, uStrandDir: recall ? -1 : 1, uStrandFunnel: recall ? 1 : 0, uStrandPinch: (1 - 0.45 * (recall ? gather(t) : st.squeeze)) * (1 - 0.9 * st.snatch), uStrandW: recall ? 1.6 - 0.9 * st.snatch : 1.5, uFold: recall ? 0 : 1,
          uSnatch: st.snatch, uPop: t >= T.implode && t < T.implode + 0.2 ? (t < T.implode + 0.034 ? 1 : 0.25 * Math.exp(-(t - T.implode - 0.034) / 0.03)) : 0 };
      };
      const arcA = new Float32Array(12), arcB = new Float32Array(12);
      const SEAL = [[2, [-0.975, 0.5, 0.72]], [3, [0.975, 0.5, 0.72]]], SEAL_T = T.lock - 0.07, SEAL_LIFE = 0.16;
      const arcList = (t) => {
        const out = [], seal = t >= SEAL_T && t < SEAL_T + SEAL_LIFE;
        for (let back = 0; back < 4; back++) {
          const si = Math.floor(t / SLOT) - back;
          for (let n = 0; n < 3; n++) {
            const A = arcSpec(si, n);
            if (A && t >= A.ts && t <= A.ts + A.life && !(seal && (A.k === 2 || A.k === 3))) out.push({ ...A, a: coilTip(A.k, t), age: (t - A.ts) / A.life });
          }
        }
        if (seal) SEAL.forEach(([k, q], i) => out.unshift({ ts: SEAL_T, life: SEAL_LIFE, k, b: [q[0], CRATE_REST + HOVER + q[1], q[2]], onDeck: false, onCrate: true,
          seed: 9001 + i * 17, power: 1.15, a: coilTip(k, t), age: (t - SEAL_T) / SEAL_LIFE }));
        return out;
      };
      const marks = new Float32Array(40);
      const scorch = new Float32Array(16);
      const buildMarks = (t) => {
        marks.fill(0);
        scorch.fill(0);
        const fade = 1 - S(T.implode, DUR - 0.08, t);
        const first = T.charge + 0.3;
        if (t < first || t > DUR) return;
        let count = 0;
        for (const [, to, delay] of SPITS) if (typeof to !== 'number' && t > T.lock + delay) marks.set([to[0], to[2], Math.exp(-(t - T.lock - delay) * 2.4) * fade, fade], count++ * 4);
        for (const [x, z, lag, big] of [[-0.99, 0.79, 0.0, 1.9], [1.03, 0.72, 0.02, 1.7], [0.37, 0.83, 0.05, 1.2], [-0.44, 0.86, 0.03, 1.4]]) if (t > T.lock + lag) marks.set([x, z, Math.exp(-(t - T.lock - lag) * 2.4) * fade, big * fade], count++ * 4);
        for (let si = Math.floor(t / SLOT); si >= Math.floor(first / SLOT) && count < 10; si--) {
          for (let n = 0; n < 3 && count < 10; n++) {
            const A = arcSpec(si, n);
            if (!A || !A.onDeck || A.ts > t) continue;
            if (SPITS.some(([, to, delay, life]) => to === A.k && A.ts - T.lock - delay >= 0 && A.ts - T.lock - delay <= life)) continue;
            marks.set([A.b[0], A.b[2], Math.exp(-(t - A.ts) * 3.2) * fade, 0.85 * fade], count++ * 4);
          }
        }
      };
      const brush = (p, dir, I, len, seed, t, hairs = 4) => {
        const rnd = FX.rng(seed * 131 + Math.floor(t * 30) * 7);
        const d0 = norm(dir);
        for (let h = 0; h < hairs; h++) {
          const d = norm([d0[0] + (rnd() - 0.5) * 1.6, d0[1] + (rnd() - 0.5) * 1.6, d0[2] + (rnd() - 0.5) * 1.6]);
          const l = len * (0.3 + 0.7 * rnd() * rnd());
          pushArc(boltPath(p, add(p, mul(d, l)), rnd, 0.55, 3), 0.0016, 0.0003, [1.0 * I, 0.95 * I, 3.0 * I], 3, 0, seed + h);
        }
      };
      const buildArcs = (st) => {
        arcs.clear();
        const t = st.t;
        for (const A of arcList(t)) {
          if (SPITS.some(([, to, delay, life]) => to === A.k && t - T.lock - delay >= 0 && t - T.lock - delay <= life)) continue;
          const rnd = FX.rng(A.seed * 7919);
          const I = A.power * (1 - A.age * 0.65) * (0.82 + 0.28 * FX.noise1(t * 34 + A.seed * 3.1, 23));
          const path = pushBolt(A.a, A.b, rnd, I, 0.85, 6, 2 + Math.floor(rnd() * 2), t, A.seed * 13, (A.onCrate ? 0.05 : 0.08 + 0.2 * hash3(A.seed, 1, 5)) * A.age * A.age, Math.floor((t - A.ts) * 45),
            crateOn(t) ? [Math.sign(COIL[A.k][0]), st.cy] : null);
          const end = path[path.length - 1];
          arcs.push(A.a, add(A.a, [0, 0.001, 0]), 0.016, 0.016, [2.0 * I, 3.0 * I, 4.5 * I], 4);
          arcs.push(end, add(end, [0, 0.001, 0]), 0.011, 0.011, [2.2 * I, 3.1 * I, 4.4 * I], 4);
          if (A.onCrate && crateOn(t)) {
            arcs.push(end, add(end, [0, 0.001, 0]), 0.016, 0.016, [1.3 * I, 2.1 * I, 3.1 * I], 5);
            const sx = Math.sign(end[0]), cr = FX.rng(A.seed * 3571 + Math.floor((t - A.ts) * 45));
            for (let f = 0; f < 3; f++) {
              const to = [end[0] + sx * 0.004, end[1] + (cr() - 0.62) * 0.26, end[2] + (cr() - 0.5) * 0.26];
              pushArc(boltPath([end[0] + sx * 0.004, end[1], end[2]], to, cr, 0.5, 3), 0.0017, 0.0003, [0.9 * I, 1.7 * I, 3.0 * I], 3, 0, A.seed + f);
            }
          }
        }
        for (let k = 0; k < BIG.length; k++) {
          const B = BIG[k], G1 = bigAt(B, t);
          if (G1.I <= 0) continue;
          const b = coilTip(B.k, t), L = v3.len(sub(b, B.a)), rnd = FX.rng(k * 1931 + 7);
          const beat = G1.k * 101 + Math.floor(Math.max(t - B.t, 0) * 45);
          if (G1.lead < 1) {
            const full = boltPath(B.a, b, rnd, 0.26, 6);
            const m = Math.max(2, Math.floor(full.length * G1.lead));
            pushArc(full.slice(0, m), 0.0021, 0.0011, [0.5, 0.68, 1.6], 3, 0.03, k);
            const tip = full[m - 1];
            arcs.push(tip, add(tip, [0, 0.001, 0]), 0.012, 0.012, [0.7, 1.0, 2.2], 4);
            continue;
          }
          const I = G1.I, coarse = boltPath(B.a, b, rnd, 0.26, 3);
          let main = null;
          for (const [w, wid, spread, s] of [[1.0, 0.92, 1.0, 0], [0.4, 0.55, 1.7, 1], [0.24, 0.42, 2.6, 2]]) {
            const pts = jag(coarse.map((p) => p.slice()), L * 0.26 * 0.157 * spread, FX.rng(k * 977 + beat * 13 + 5 + s * 7919), 3).pts;
            squirm(pts, 0.008 + 0.004 * s, t, k * 57 + 5 + s * 31);
            const c = 0.82 * I * w;
            pushArc(pts, 0.0046 * wid, 0.0019 * wid, [HOT[0] * c, HOT[1] * c, HOT[2] * c], 3, s ? 0 : 0.035, k * 57 + s * 13 + beat, true);
            if (!s) main = pts;
          }
          const br = FX.rng(k * 419 + 3 + beat * 7);
          for (let f = 0; f < 4; f++) {
            const from = main[4 + Math.floor(br() * (main.length - 12))];
            const out = [from[0], 0, from[2]], l = Math.hypot(out[0], out[2]) || 1;
            const d = norm([out[0] / l + (br() - 0.5) * 1.6, -0.5 - br(), out[2] / l + (br() - 0.5) * 1.6]);
            pushArc(boltPath(from, add(from, mul(d, 0.12 + 0.32 * br() * br())), br, 0.55, 4), 0.0015, 0.0002, [0.9 * I, 1.3 * I, 2.8 * I], 3, 0, k * 31 + f);
          }
          arcs.push(b, add(b, [0, 0.001, 0]), 0.018, 0.018, [1.5 * I, 2.2 * I, 3.4 * I], 5);
          arcs.push(B.a, add(B.a, [0, 0.001, 0]), 0.016, 0.016, [1.6 * I, 2.4 * I, 3.6 * I], 5);
        }
        buildCrawl(st);
        if (st.ch > 0.02) {
          const k = st.ch * (t < T.ignite ? 1 : 0.6);
          for (let i = 0; i < 4; i++) {
            const tip = coilTip(i, t), aim = [-tip[0], 0.5, -tip[2]];
            const I = k * (0.55 + 0.6 * FX.noise1(t * 13 + i * 7.7, 71));
            if (I > 0.05) brush(tip, aim, I, 0.05 + 0.09 * k, 40 + i, t);
          }
          for (let i = 0; i < BIG.length; i++) {
            const I = k * S(T.charge + 0.5, T.ignite, t) * (0.5 + 0.7 * FX.noise1(t * 11 + i * 3.1, 73)) * (t > BIG[i].t - 0.3 && t < BIG[i].t ? 1.8 : 1) * (t > BIG[i].t ? 0.45 : 1);
            if (I > 0.05) brush(BIG[i].a, [BIG[i].a[0] * 0.5, -1, BIG[i].a[2] * 0.5], I, 0.06 + 0.08 * k, 50 + i, t, 5);
          }
        }
        if (st.ch > 0.3 && t < T.implode) {
          for (let c = 0; c < 3; c++) {
            const step = 0.036 + 0.014 * c, beat = Math.floor((t + c * 0.31) / step);
            const rnd = FX.rng(beat * 17 + c * 911 + 3);
            if (rnd() > 0.55 * st.ch) continue;
            const i = Math.floor(rnd() * 6), j = Math.floor(rnd() * 4);
            const horiz = rnd() < 0.55;
            const a = LENS[i + j * 6], b = horiz ? LENS[Math.min(5, i + 1) + j * 6] : LENS[i + Math.min(3, j + 1) * 6];
            if (a === b) continue;
            const from = [a[0], HEAD_Y - 0.02, a[1]], to = [b[0], HEAD_Y - 0.02, b[1]];
            const pts = boltPath(from, to, rnd, 0.38, 4);
            for (let q = 1; q < pts.length - 1; q++) pts[q][1] = Math.min(pts[q][1], HEAD_Y - 0.02) - 0.035 * Math.sin(Math.PI * q / (pts.length - 1));
            const I = 0.5 + 0.4 * rnd();
            pushArc(pts, 0.0028, 0.0018, [1.8 * I, 2.6 * I, 4.6 * I], 4, 0.05, beat);
          }
        }
        for (let i = 0; i < CRACKLE.length; i++) {
          const u = ((t - CRACKLE[i][0] + DUR) % DUR) / CRACKLE_LIFE;
          if (u >= 1) continue;
          const rnd = FX.rng(i * 517 + 3);
          const end = crackleEnd(i), I = (0.62 + 0.3 * FX.noise1(t * 40 + i * 5.3, 29)) * (1 - u * u);
          pushBolt(coilTip(CRACKLE[i][1], t), end, rnd, I, 0.55, 5, 2, t, i * 41 + 9, 0.06 * u * u);
          arcs.push(end, add(end, [0, 0.001, 0]), 0.01, 0.01, [2.0 * I, 3.0 * I, 4.4 * I], 4);
        }
        const ign = t - T.ignite;
        if (ign >= 0 && ign < 0.09) {
          const I = S(0, 0.006, ign) * Math.exp(-Math.max(ign - 0.025, 0) / 0.026);
          const end = [-0.14, PLAT_Y + 0.012, 0.12];
          pushBolt([0.04, HEAD_Y - 0.03, 0.02], end, FX.rng(4099), I, 1.25, 6, 3, t, 4099, 0);
          arcs.push(end, [end[0], end[1] + 0.002, end[2]], 0.024 * I, 0.024 * I, [4.0 * I, 6.5 * I, 10.0 * I], 5);
        }
        const ns = (t - (T.implode - 0.11)) / 0.13;
        if (ns > 0 && ns < 1) {
          const top = HEAD_Y - 0.02, foot = PLAT_Y + 0.02;
          const low = lerp(foot, top, S(0.846, 1.0, ns)), high = top;
          const I = S(0, 0.15, ns);
          const rnd = FX.rng(911 + Math.floor(t * 45) * 7);
          const pts = boltPath([0, low, 0], [0.004, high, 0], rnd, 0.17, 4, FX.rng(313 + Math.floor(t * 500)), 2);
          pushArc(pts, 0.0024 * I, 0.0058 * I, [1.6 * I, 4.0 * I, 5.4 * I], 5, 0.06, Math.floor(t * 45));
          const two = boltPath([0.05, low + 0.1, -0.03], [-0.02, high, 0.02], FX.rng(517 + Math.floor(t * 45) * 11), 0.26, 4, FX.rng(29 + Math.floor(t * 500)), 2);
          pushArc(two, 0.0012 * I, 0.0026 * I, [0.8 * I, 2.0 * I, 3.2 * I], 4, 0.04, Math.floor(t * 45) + 3);
          for (let i = 3; i < pts.length - 3; i += 4) {
            if (hash3(i, Math.floor(t * 60), 9) > 0.5) continue;
            const q = FX.rng(i * 71 + Math.floor(t * 60)), ang = TAU * q(), len = 0.07 + 0.2 * q() * q();
            const end = [pts[i][0] + Math.cos(ang) * len, pts[i][1] - len * (0.4 + q()), pts[i][2] + Math.sin(ang) * len];
            pushArc(boltPath(pts[i], end, q, 0.5, 3), 0.0018 * I, 0.0004, [0.8 * I, 2.2 * I, 3.6 * I], 3, 0, i);
          }
          arcs.push([0, top - 0.02, 0], [0, top - 0.019, 0], 0.02 * I, 0.02 * I, [3.0 * I, 5.0 * I, 7.0 * I], 5);
        }
        const home = S(T.implode - 0.14, T.implode - 0.02, t) * (t < T.implode ? 1 : Math.exp(-(t - T.implode) * 13));
        if (home > 0.04) {
          const goal = [0, HEAD_Y - 0.24, 0];
          const near = [...LENS].sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
          [0, 2, 3, 5, 6, 9, 11].forEach((li, k) => {
            const rnd = FX.rng(k * 911 + 7 + Math.floor(t * 30) * 131), l = near[li];
            if (rnd() < 0.25) return;
            const pts = boltPath(goal, [l[0], HEAD_Y - 0.05, l[1]], rnd, 0.26, 4);
            const I = home * (0.55 + 0.6 * rnd());
            pushArc(pts, 0.0042, 0.0014, [2.4 * I, 3.6 * I, 5.6 * I], 4, 0.05, k + 17);
          });
        }
        const ia = t - T.implode;
        if (ia > 0 && ia < 0.55) {
          for (let k = 0; k < 6; k++) {
            const t0 = 0.035 * k * hash3(k, 80, 3), life = 0.2 + 0.3 * hash3(k, 81, 3), u = (ia - t0) / life;
            if (u <= 0 || u >= 1) continue;
            const l = LENS[Math.floor(hash3(k, 82, 3) * LENS.length)];
            const a = TAU * hash3(k, 83, 3), len = 0.1 + 0.2 * hash3(k, 84, 3), walk = 0.09 * u * (hash3(k, 85, 3) < 0.5 ? -1 : 1);
            const from = [l[0] + Math.cos(a + 1.6) * walk, HEAD_Y - 0.012, l[1] + Math.sin(a + 1.6) * walk];
            const to = [from[0] + Math.cos(a) * len, HEAD_Y - 0.012, from[2] + Math.sin(a) * len];
            const rnd = FX.rng(k * 733 + 11 + Math.floor(t * 30) * 97);
            const pts = boltPath(from, to, rnd, 0.55, 4);
            const peak = 0.2 + 0.6 * hash3(k, 87, 3);
            for (let i = 1; i < pts.length - 1; i++) {
              const u = i / (pts.length - 1), tri = u < peak ? u / peak : (1 - u) / (1 - peak);
              pts[i][1] = HEAD_Y - 0.012 - (0.008 + 0.02 * hash3(k, 86, 3)) * tri + 0.6 * (pts[i][1] - HEAD_Y + 0.012);
            }
            const I = (1 - u * u) * (0.7 + 0.45 * FX.noise1(t * 37 + k * 9.1, 31));
            pushArc(pts, 0.0032, 0.0018, [2.2 * I, 3.2 * I, 5.0 * I], 4, 0.06, k);
          }
        }
      };
      const SPITS = [
        [[0.97, 0.56, 0.72], 1, 0.004, 0.17, 0.8],
        [[-0.97, -0.56, 0.72], [-1.62, DECK_Y + 0.008, 0.92], 0.07, 0.14, 0.62],
        [[-0.97, 0.56, -0.7], 2, 0.21, 0.13, 0.55],
      ];
      const TUFTS = [
        [[0.98, 0.57, 0.73], [0.6, 0.7, 0.4], 0.0], [[-0.42, 0.565, 0.73], [-0.2, 0.9, 0.5], 0.05], [[0.55, -0.56, 0.73], [0.3, -0.5, 0.8], 0.03],
        [[-0.98, 0.3, 0.74], [-0.8, 0.2, 0.55], 0.12], [[0.42, 0.565, 0.73], [0.25, 0.8, 0.55], 0.17], [[0.99, -0.55, -0.4], [0.9, -0.3, -0.2], 0.22],
        [[-0.6, -0.56, 0.73], [-0.3, -0.4, 0.85], 0.3], [[0.98, 0.12, 0.74], [0.75, 0.1, 0.65], 0.36],
      ];
      const buildCrawl = (st) => {
        const t = st.t;
        if (t < T.lock || t > T.lock + 0.62) return;
        const cy = st.cy;
        for (let k = 0; k < SPITS.length; k++) {
          const [p, to, delay, life, width] = SPITS[k];
          const age = t - T.lock - delay;
          if (age < 0 || age > life) continue;
          const from = [p[0], cy + p[1], p[2]];
          const end = typeof to === 'number' ? coilTip(to, t) : to;
          const rnd = FX.rng(k * 887 + 31);
          const I = (1 - S(0.55 * life, life, age)) * (0.85 + 0.3 * FX.noise1(t * 43 + k * 5.1, 37));
          pushBolt(from, end, rnd, I, width, 6, 2, t, k * 77 + 3, 0, Math.floor(t * 45), [Math.sign(p[0]), cy]);
          arcs.push(from, add(from, [0, 0.001, 0]), 0.014, 0.014, [1.0 * I, 2.2 * I, 3.0 * I], 5);
          arcs.push(end, add(end, [0, 0.001, 0]), 0.012, 0.012, [0.8 * I, 1.8 * I, 2.6 * I], 5);
        }
        for (let k = 0; k < TUFTS.length; k++) {
          const [p, dir, delay] = TUFTS[k];
          const age = t - T.lock - delay;
          if (age < 0 || age > 0.2) continue;
          const from = [p[0], cy + p[1], p[2]];
          const I = (1 - S(0.08, 0.2, age)) * (0.7 + 0.5 * FX.noise1(t * 57 + k * 3.7, 39));
          const beat = Math.floor(t * 40);
          const rnd = FX.rng(k * 331 + beat * 7);
          const d0 = norm(dir);
          for (let h = 0; h < 4; h++) {
            const d = norm([d0[0] + (rnd() - 0.5) * 1.4, d0[1] + (rnd() - 0.5) * 1.4, d0[2] + (rnd() - 0.5) * 1.4]);
            const l = 0.028 + 0.055 * rnd() * rnd();
            const hair = boltPath(from, add(from, mul(d, l)), rnd, 0.5, 2);
            pushArc(hair, 0.0024, 0.0005, [0.5 * I, 1.35 * I, 2.2 * I], 4, 0);
          }
          arcs.push(from, add(from, [0, 0.001, 0]), 0.008, 0.008, [0.7 * I, 1.6 * I, 2.4 * I], 4);
        }
      };

      const sparkList = [];
      const flightAt = (p, v, k, g, s) => { const e = (1 - Math.exp(-k * s)) / k; return [p[0] + v[0] * e, p[1] - (g / k) * s + (v[1] + g / k) * e, p[2] + v[2] * e]; };
      const velAt = (v, k, g, s) => { const e = Math.exp(-k * s); return [v[0] * e, -(g / k) + (v[1] + g / k) * e, v[2] * e]; };
      const addSpark = (tb, p, v, life, kind, r, drag, bright) => {
        const g = kind === 2 ? 0.9 : kind === 1 && tb >= T.implode ? 9.8 : 7.5;
        const sp = { tb, p, v, life: Math.min(life, DUR - 0.02 - tb), kind, r, drag, g, bright, th: 1e9, p1: null, v1: null };
        if (kind !== 2) {
          for (let s = 1 / 90; s < sp.life; s += 1 / 90) {
            const q = flightAt(p, v, drag, g, s), f = floorAt(q[0], q[2]);
            const vv = velAt(v, drag, g, s);
            if (q[1] < f && vv[1] < 0) { sp.th = s; sp.p1 = [q[0], f + 0.002, q[2]]; sp.v1 = [vv[0] * 0.62, -vv[1] * 0.34, vv[2] * 0.62]; break; }
          }
        }
        sparkList.push(sp);
      };
      const spray = (tb, from, dir, spread, vmin, vmax, n, lmin, lmax, kind, rnd, drag = 1.4) => {
        for (let i = 0; i < n; i++) {
          const u = rnd() * 2 - 1, a = rnd() * TAU, q = Math.sqrt(1 - u * u);
          const d = norm([dir[0] + q * Math.cos(a) * spread, dir[1] + u * spread, dir[2] + q * Math.sin(a) * spread]);
          const r2 = rnd(), sp = vmin + (vmax - vmin) * r2 * r2;
          addSpark(tb + rnd() * 0.06, from.slice(), mul(d, sp), lmin + (lmax - lmin) * Math.pow(rnd(), 1.8), kind,
            kind === 2 ? 0.002 + 0.0022 * rnd() * rnd() : 0.0026 + 0.0055 * rnd() * rnd() * rnd(), drag * (0.6 + 0.9 * rnd()), 0.45 + 1.0 * rnd() * rnd());
        }
      };
      const faceNormal = (p) => {
        const q = [p[0] / 0.9, (p[1] - (CRATE_REST + HOVER)) / 0.55, p[2] / 0.65], a = q.map(Math.abs);
        return a[0] > a[1] && a[0] > a[2] ? [Math.sign(q[0]), 0, 0] : a[1] > a[2] ? [0, Math.sign(q[1]), 0] : [0, 0, Math.sign(q[2])];
      };
      {
        const rnd = FX.rng(90125);
        for (let si = 0; si < Math.ceil(DUR / SLOT); si++) for (let n = 0; n < 3; n++) {
          const A = arcSpec(si, n);
          if (!A || rnd() > 0.65) continue;
          const nrm = A.onDeck ? [0, 1, 0] : faceNormal(A.b);
          spray(A.ts, add(A.b, mul(nrm, 0.012)), nrm, 0.8, 0.5, 2.6, 3 + Math.floor(rnd() * 5), 0.14, 0.55, 0, rnd);
        }
        for (const B of BIG) {
          spray(B.t, add(B.b, [0, 0.02, 0]), [0, 0.8, 0], 1.1, 0.6, 3.6, 16, 0.18, 0.5, 1, rnd);
          spray(B.t + 0.052, add(B.b, [0, 0.02, 0]), [0, 0.8, 0], 1.2, 0.8, 3.0, 9, 0.08, 0.24, 0, rnd);
        }
        [44, 68, 56, 32].forEach((n, k) => {
          const tip = coilTip(k, T.lock);
          spray(T.lock + 0.012 * k, tip, norm([-tip[0] * 0.7, 0.55, -tip[2] * 0.6]), 0.55, 1.0, 5.8, n, 0.18, 0.95, 0, rnd);
        });
        [[-1, 1, 34], [1, 1, 40], [1, -1, 18], [-1, -1, 22]].forEach(([sx, sz, n]) => {
          spray(T.lock + 0.004, [sx * 0.95, CRATE_REST + HOVER - 0.56, sz * 0.7], norm([sx, -0.28, sz * 0.7]), 0.5, 1.2, 4.6, n, 0.16, 0.6, 0, rnd);
        });
        [[-1.0, 0.7, 17, 1.0], [1.0, 0.68, 10, 0.75], [0.98, -0.7, 5, 0.55], [-0.98, -0.68, 12, 0.85]].forEach(([x, z, n, k]) => {
          const from = [x, PLAT_Y + 0.03, z];
          const d = norm([Math.sign(x), 0.34, Math.sign(z) * 0.65]);
          spray(T.land, from, d, 0.55, 1.0, 4.8 * k, n, 0.08, 0.4, 1, rnd);
          spray(T.land + 0.012, from, d, 0.85, 0.3, 2.4 * k, Math.floor(n * 1.4), 0.22, 0.5, 2, rnd, 3.0);
          spray(T.land, from, norm([Math.sign(x), 0.12, Math.sign(z) * 0.5]), 0.2, 3.0, 8.0 * k, Math.floor(n * 0.6), 0.08, 0.24, 1, rnd, 2.2);
          spray(T.land, [x * 0.97, PLAT_Y + 0.02, z * 0.97], norm([Math.sign(x), 0.1, Math.sign(z) * 0.75]), 0.1, 3.5, 7.0 * k, Math.floor(6 * k), 0.1, 0.3, 2, rnd, 6.5);
        });
        for (const [from, dir, n] of [[[-1.08, 0.37, 0.7], norm([-1.0, 0.12, 0.55]), 12], [[1.1, 0.37, 0.62], norm([1.0, 0.08, 0.72]), 9]])
          for (let b = 0; b < 4; b++) spray(T.land + b * 0.06, from, dir, 0.13, 2.2, 6.5 - b, n, 0.2, 0.45, 2, rnd, 4.2);
        for (let i = 0; i < 26; i++) {
          const x = (rnd() * 2 - 1) * 0.86, z = (rnd() * 2 - 1) * 0.6, rim = Math.max(Math.abs(x) / 0.86, Math.abs(z) / 0.6);
          spray(T.land + 0.01 * rnd(), [x, CRATE_REST + 0.59, z], [x * 0.3, 1, z * 0.3], 0.5, 0.15, 0.3 + 0.7 * rim, 1, 0.2, 0.5, 2, rnd, 4.0);
          const a = rnd() * TAU, rr = 0.3 + 0.8 * rnd();
          spray(T.recall + 0.12 + 0.2 * rnd(), [Math.cos(a) * rr * 1.2, PLAT_Y + 0.02, Math.sin(a) * rr * 0.8], [-Math.cos(a) * 0.3, 1, -Math.sin(a) * 0.3], 0.25, 0.4, 1.4, 1, 0.25, 0.5, 2, rnd, 2.0);
        }
        for (const x of [-1, 1]) spray(T.clamp + 0.33, [x * 0.95, PLAT_Y + 0.05, 0.2 * x], [x * 0.6, 0.8, 0], 0.7, 0.4, 2.0, 7, 0.1, 0.35, 1, rnd);
        for (let i = 0; i < 9; i++) {
          const li = [2, 7, 9, 10, 13, 14, 16, 20, 4][i];
          const [lx, lz] = LENS[li], n = 3 + Math.floor(12 * rnd() * rnd()), tb = T.implode + 0.18 * rnd() * (i < 3 ? 0.2 : 1);
          for (let k = 0; k < n; k++) {
            const a = rnd() * TAU, dy = -0.08 - 0.88 * rnd() * rnd(), q = Math.sqrt(Math.max(1 - dy * dy, 0));
            const fast = rnd(), v = 1.6 + (3.2 + 3.0 * rnd()) * fast * fast, at = 0.04 + 0.03 * rnd();
            const born = tb + 0.11 * rnd() * rnd(), from = [lx + Math.cos(a) * at, HEAD_Y - 0.06 - 0.02 * rnd(), lz + Math.sin(a) * at];
            const life = 0.36 + 0.5 * Math.pow(rnd(), 1.4), rad = 0.0028 + 0.0062 * rnd() * rnd() * rnd(), drag = 0.6 * (0.6 + 0.9 * rnd()), bright = 0.45 + 1.0 * rnd() * rnd();
            const big = hash3(i, k, 6);
            if (hash3(i, k, 5) < 0.5) continue;
            addSpark(born, from, mul(norm([Math.cos(a) * q, dy, Math.sin(a) * q]), v), life * (0.6 + 0.9 * big * big), 1,
              rad * (0.7 + 0.9 * big * big), drag, bright * (0.5 + 1.3 * big * big));
          }
        }
        for (let i = 0; i < 7; i++) {
          const [lx, lz] = LENS[Math.floor(rnd() * LENS.length)];
          addSpark(T.implode + 0.2 * rnd(), [lx, HEAD_Y - 0.08, lz], [(rnd() - 0.5) * 1.4, -0.4 - 1.2 * rnd(), (rnd() - 0.5) * 1.4], 0.9 + 0.3 * rnd(), 1, 0.0052 + 0.0022 * rnd(), 0.25, 1.4);
        }
        for (let k = 0; k < NBEAM; k++) {
          for (let slot = Math.floor((T.ignite + 0.2) / BEAM_STEP); slot <= Math.floor((T.lock - 0.35) / BEAM_STEP); slot++) {
            const ts = (slot - k / NBEAM) * BEAM_STEP;
            if (ts < T.ignite + 0.25 || ts > T.lock - 0.36) continue;
            const A = beamTarget(k, slot), B = beamTarget(k, slot + 1);
            for (let j = 0; j < 2; j++) {
              const tb = ts + (j + 0.5 * rnd()) * BEAM_STEP * 0.5, m = S(0, 1, (tb - ts) / BEAM_STEP);
              const p = [lerp(A.p[0], B.p[0], m), lerp(A.p[1], B.p[1], m), lerp(A.p[2], B.p[2], m)];
              const count = 3 + Math.floor(rnd() * 3);
              for (let q = 0; q < count; q++) {
                const a = rnd() * TAU, el = -0.1 + 0.7 * rnd(), v = 0.5 + 1.5 * rnd();
                addSpark(tb + 0.02 * rnd(), p.slice(), [Math.cos(a) * Math.cos(el) * v, Math.sin(el) * v, Math.sin(a) * Math.cos(el) * v], 0.1 + 0.25 * rnd(), 0, 0.0018 + 0.0014 * rnd(), 1.2, 0.5 + 0.6 * rnd());
              }
            }
          }
        }
      }
      {
        const r3 = FX.rng(2207);
        for (let k = 0; k < 16; k++) {
          const side = k % 4, u = r3() * 2 - 1;
          const p = side === 0 ? [u * 1.1, DECK_Y + 0.012, 0.92] : side === 1 ? [u * 1.1, DECK_Y + 0.012, -0.92] : side === 2 ? [1.17, DECK_Y + 0.012, u * 0.86] : [-1.17, DECK_Y + 0.012, u * 0.86];
          spray(T.ignite + 0.012 + 0.04 * r3(), p, norm([p[0] * 0.55, 0.8, p[2] * 0.55]), 0.6, 0.3, 0.6 + 1.6 * r3(), 4 + Math.floor(5 * r3()), 0.2, 0.5, 2, r3, 3.0);
          if (k % 3 === 0) spray(T.ignite + 0.02 * r3(), [-0.14 + 0.1 * u, PLAT_Y + 0.02, 0.12], norm([p[0], 0.7, p[2]]), 0.7, 1.0, 3.4, 5, 0.14, 0.42, 1, r3);
        }
        const r4 = FX.rng(7771);
        for (let k = 0; k < 16; k++) {
          const side = k % 2 ? 1 : -1, x = -0.9 + 1.8 * r4();
          spray(T.land + 0.012 * r4(), [x, PLAT_Y + 0.018, side * 0.57], norm([x * 0.3 + 0.3 * (r4() - 0.5), 0.07, side]), 0.16, 1.0, 1.4 + 3.6 * r4() * r4(), 3 + Math.floor(9 * r4() * r4()), 0.16, 0.42, 2, r4, 5.0);
        }
      }
      sparkList.sort((a, b) => a.tb - b.tb);
      const puffP = new Float32Array(48), puffC = new Float32Array(48);
      let puffN = 0;
      const puff = (p, r, c) => {
        if (puffN >= 12 || c[0] + c[1] + c[2] < 0.002) return;
        puffP.set([p[0], p[1], p[2], r], puffN * 4);
        puffC.set([c[0], c[1], c[2], 0], puffN * 4);
        puffN++;
      };
      const buildPuffs = (t) => {
        puffN = 0;
        const ka = t - T.lock;
        if (ka > 0 && ka < 0.9) [[-1.72, 1.45, 0.0, 1.0], [1.9, -0.9, 0.035, 0.6], [0.55, 1.68, 0.02, 0.8], [-2.05, -0.55, 0.06, 0.5], [1.45, 1.55, 0.085, 0.65]].forEach(([x, z, lag, k], i) => {
          const a = ka - lag;
          if (a <= 0) return;
          const out = 1 - Math.exp(-a * 6), d = S(0, 0.035, a) * Math.exp(-a / 0.3) * k;
          puff([x * (1 + 0.14 * out * (1 + 0.3 * Math.sin(i * 7.3))), DECK_Y + 0.03 + 0.14 * out, z * (1 + 0.12 * out)], 0.045 + 0.17 * out * (0.7 + 0.5 * k), [0.085 * d, 0.1 * d, 0.12 * d]);
        });
        const la = t - T.land;
        if (la > 0 && la < 1.3) {
          [[-1.0, 0.72, 1.0], [1.0, 0.68, 0.8], [0.98, -0.72, 0.55], [-0.98, -0.68, 0.75]].forEach(([x, z, k], i) => {
            const a = la - 0.012 * i;
            if (a <= 0) return;
            const out = 1 - Math.exp(-a * 5.5), d = S(0, 0.04, a) * Math.exp(-a / 0.4) * k, warm = Math.exp(-a * 7);
            puff([x * (1 + 0.3 * out), PLAT_Y + 0.07 + 0.1 * out, z * (1 + 0.3 * out)], 0.08 + 0.24 * out, [(0.07 + 0.09 * warm) * d, (0.056 + 0.045 * warm) * d, (0.05 + 0.02 * warm) * d]);
          });
        }
        for (const B of BIG) {
          const a = t - B.t;
          if (a <= 0 || a > 1.6) continue;
          const d = S(0, 0.05, a) * Math.exp(-a / 0.5) * (1 - S(1.2, 1.6, a)), hot = Math.exp(-a * 9);
          puff([B.b[0] * (1 + 0.03 * a), B.b[1] + 0.02 + 0.28 * Math.pow(a, 0.7), B.b[2] * (1 + 0.04 * a)], 0.04 + 0.16 * Math.sqrt(a), [(0.04 + 0.14 * hot) * d, (0.044 + 0.07 * hot) * d, (0.055 + 0.06 * hot) * d]);
        }
        const ca = t - T.clamp - 0.35;
        if (ca > 0 && ca < 0.7) for (const x of [-1, 1]) {
          const d = S(0, 0.03, ca) * Math.exp(-ca / 0.22) * 0.5;
          puff([x * (0.95 + 0.1 * ca), PLAT_Y + 0.1, 0.2 * x], 0.05 + 0.14 * ca, [0.07 * d, 0.058 * d, 0.052 * d]);
        }
        const ia = t - T.implode;
        if (ia > 0 && ia < 1.2) COIL.forEach(([x, z], i) => {
          const a = ia - [0.0, 0.05, 0.02, 0.09][i];
          if (a <= 0) return;
          const k = [1.0, 0.62, 0.8, 0.5][i], d = S(0, 0.05, a) * Math.exp(-a / 0.32) * k;
          puff([x * (1.02 + 0.04 * a), DECK_Y + 0.08 + 0.22 * (1 - Math.exp(-a * 3.5)) - 0.05 * a * a, z * (1.02 + 0.07 * a) + 0.03 * (i - 1.5) * a],
            0.05 + 0.12 * Math.sqrt(a) * (0.75 + 0.3 * k), [0.075 * d, 0.066 * d, 0.058 * d]);
        });
        const ra = t - T.dis1;
        if (ra > 0 && ra < 1.35) for (let i = 0; i < 6; i++) {
          const a = ra - 0.085 * i;
          if (a <= 0) continue;
          const side = i % 2 ? 1 : -1, x = -0.72 + 0.28 * i + 0.08 * Math.sin(i * 7.1);
          const d = S(0, 0.14, a) * Math.exp(-a / 0.5) * (1 - S(1.05, 1.35, ra));
          puff([x + 0.05 * Math.sin(a * 3.4 + i * 2.1), PLAT_Y + 0.05 + 0.3 * Math.pow(a, 0.75), side * 0.45 + 0.05 * a], 0.035 + 0.09 * Math.sqrt(a), [0.07 * d, 0.072 * d, 0.078 * d]);
        }
      };

      const buildSparks = (t, sh) => {
        sparkSeg.clear();
        let lo = 0, hi = sparkList.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (sparkList[m].tb < t - 1.4) lo = m + 1; else hi = m; }
        for (let i = lo; i < sparkList.length && sparkList[i].tb <= t; i++) {
          const s = sparkList[i], age = t - s.tb;
          if (age >= s.life) continue;
          const at = (a) => (a < s.th ? flightAt(s.p, s.v, s.drag, s.g, a) : flightAt(s.p1, s.v1, s.drag, s.g, a - s.th));
          const u = age / s.life;
          let c;
          if (s.kind === 2) {
            const k = (1 - S(0.45, 1, u)) * S(0, 0.04, age) * s.bright * 0.14;
            c = [0.6 * k, 0.82 * k, 1.05 * k];
          } else {
            const hot = s.kind === 0 ? [3.2, 4.4, 5.4] : [6.0, 3.8, 1.5];
            const w = S(0.08, 0.38, u), o = S(0.34, 0.8, u), k = s.bright * (1 - S(0.72, 1, u));
            c = [lerp(lerp(hot[0], 4.2, w), 2.2, o) * k, lerp(lerp(hot[1], 2.0, w), 0.48, o) * k, lerp(lerp(hot[2], 0.55, w), 0.07, o) * k];
          }
          const heavy = clamp((s.r - 0.0026) / 0.0055, 0, 1);
          const molten = s.kind === 1 && s.tb >= T.implode;
          const len = Math.min(molten ? 1 / 42 : 1 / 60, sh * (s.kind === 2 ? 1.6 : (molten ? 4.6 : 1) * (0.8 + 1.4 * heavy)));
          const e = clamp(Math.sqrt((1 / 160) / len), 0.6, 1.25);
          const head = at(age), mid = at(Math.max(0, age - len * 0.55)), tail = at(Math.max(0, age - len));
          const hotter = molten ? 2.0 - 1.7 * S(0.22, 0.75, u) : 1, thin = molten ? 0.72 : 1, tip = molten ? 0.68 : 0.3;
          const ce = [c[0] * e * hotter, c[1] * e * hotter, c[2] * e * hotter];
          sparkSeg.push(mid, head, s.r * 0.75 * thin, s.r * 0.9 * thin, ce, s.kind === 2 ? 0 : 3);
          sparkSeg.push(tail, mid, s.r * tip * thin, s.r * 0.75 * thin, [ce[0] * 0.75, ce[1] * 0.68, ce[2] * 0.6], 0);
        }
      };
      const mirrorPass = (f, st, U) => {
        const cam = f.camera;
        const M4 = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
        const vpR = FX.mat4.mul(cam.viewProj, M4);
        const eyeR = [cam.eye[0], -cam.eye[1], cam.eye[2]];
        const invR = FX.mat4.invert(vpR);
        const mcam = {
          uniforms: (w, h) => ({ uViewProj: vpR, uInvViewProj: invR, uCamPos: eyeR, uViewport: [w, h] }),
          pixelScale: cam.pixelScale * (rt.hh / f.height),
          viewProj: vpR, eye: eyeR,
        };
        G.clear(rt.refl, [0, 0, 0, 1], 1.0);
        G.pass(world.skyProg, rt.refl, { ...world.uniforms(), ...mcam.uniforms(rt.hw, rt.hh), uTime: st.t }, { depthTest: true, depthWrite: true, depthFunc: 'always' });
        const MU = { ...world.uniforms(), ...U, ...mcam.uniforms(rt.hw, rt.hh), uClipY: 0.004 };
        G.bind(rt.refl);
        G.setState({ depthTest: true, depthWrite: true, cull: false });
        drawSet(meshProg, MU, st.t, cam.eye[2] < FRONT_Z - 0.1);
        drawCrate(meshProg, MU, st.t);
        if (piecesAt(st.t)) drawGeo(pieceProg, shards, pieceUniforms(mcam, rt.hw, rt.hh, st.t, 0.004));
        gl.bindVertexArray(null);
        G.setState({});
        const fr = { transparent: () => rt.reflColor, camera: mcam, width: rt.hw, height: rt.hh, time: st.t, depth: rt.depth, clipY: 0.004 };
        ribbons.draw(fr, { soft: 0.06, haloGain: 0.07 });
        lines.draw(fr, { soft: 0.05, haloGain: 0.08 });
        arcs.draw(fr, { soft: 0.05, haloGain: 0.08 });
        sparkSeg.draw(fr, { soft: 0.03, haloGain: 0.04 });
        G.generateMipmap(rt.color);
      };

      return {
        fluid,
        reset() {
          world.reset();
          motes.reset();
          fluid.reset();
          vol.reset();
        },
        step(t, dt) {
          world.step(t, dt);
          const ch = charge(t), col = column(t);
          const tips = new Float32Array(12);
          for (let k = 0; k < 4; k++) tips.set(coilTip(k, t), k * 3);
          motes.step(t, dt, {
            uCharge: S(T.charge + 0.05, T.ignite - 0.4, t) * (1 - S(T.ignite + 0.3, T.ignite + 0.8, t)), uColumn: col * (t < T.lock ? 1 : 0), uN0: n0, uN1: n1,
            uAfter: t >= T.lock && t < T.recall ? 1 : 0, uTips: tips,
          });
          const shed = S(T.lock - 0.6, T.lock + 0.3, t) * (1 - S(T.lock + 1.9, T.recall + 0.2, t));
          const burst = t >= T.land && t < T.land + 0.18 ? Math.min(1, 1.5 * (1 - (t - T.land) / 0.18)) : 0;
          const vent = S(T.land + 0.35, T.land + 0.55, t) * (1 - S(T.lock + 1.6, T.lock + 2.2, t));
          const draw = S(T.recall + 0.2, T.recall + 0.8, t) * (1 - S(T.implode, T.implode + 0.3, t));
          fluid.params.smokeDissipation = t < T.recall + 0.55 ? 0.62 : t < T.implode ? 2.0 : t < T.implode + 0.22 ? 6.0 : t < 11.2 ? 0.8 : 5.0;
          fluid.params.weight = t < T.implode + 0.2 ? 13 : -0.8;
          const feet = new Float32Array(12);
          for (let i = 0; i < 3; i++) {
            const a = t - CRACKLE[i][0];
            if (a > 0 && a < 0.5) feet.set([...crackleEnd(i), 1 - a / 0.5], i * 4);
          }
          const clampThin = S(T.clamp - 0.05, T.clamp + 0.05, t) * (1 - S(T.clamp + 0.25, T.clamp + 0.35, t));
          fluid.step(t, dt, { uCrate: [0, crateY(t), 0], uShed: shed * 9.0, uBurst: burst, uVent: vent, uDraw: draw, uCreep: 5.5 * shed * (1 - draw), uClamp: clampThin, uSnatch: S(T.implode - 0.16, T.implode - 0.08, t) * (1 - S(T.implode + 0.08, T.implode + 0.2, t)),
            uSmoke: resid(t) * S(T.implode + 0.15, T.implode + 0.35, t) * (1 - S(11.1, 11.25, t)), uFeet: feet });
        },
        camera(t) {
          const push = S(0.6, T.build1, t) - S(T.lock + 1.3, DUR - 0.05, t);
          const w = (TAU * t) / DUR;
          const target = [-0.12, 1.78 - 0.2 * push, 0];
          const base = [2.6, 1.86, 6.45];
          let d = sub(base, [-0.12, 1.92, 0]);
          d = mul(d, 1 - 0.08 * push);
          d = ry(d, 0.028 * Math.sin(w) - 0.03 * push);
          const eye = add(target, d);
          const blow = (t0, a, decay, w_) => (t <= t0 ? 0 : a * Math.exp(-(t - t0) * decay) * Math.sin((t - t0) * w_));
          const dy = blow(T.land, -0.015, 9, 37) + blow(T.implode, 0.014, 10, 41);
          eye[1] += dy; target[1] += dy;
          target[1] += blow(T.lock, -0.036, 9, 24);
          let pose = { eye, target, fov: 46 };
          const shudder = (t0, a, decay) => (t <= t0 ? 0 : a * S(t0, t0 + 0.05, t) * Math.exp(-(t - t0) * decay));
          const amp = shudder(T.ignite + 0.01, 0.006, 6) + shudder(T.lock, 0.006, 9) + shudder(T.land, 0.008, 7.5)
            + shudder(T.implode, 0.008, 8) + 0.0006 * column(t);
          const tremor = [0, 1, 2].map((k) => FX.noise1(t * 12, 7 + k) * amp * 0.6);
          return { ...pose, target: add(pose.target, tremor) };
        },
        render(f) {
          const t = f.time;
          resize(f.width, f.height);
          const st = state(t);
          frameU = baseU(f, st);
          shapeRopes(st);
          buildRibbons(st, f.camera.eye);
          buildFilaments(st);
          const ft = f.frameTime ?? t;
          buildArcs({ t: ft, ch: charge(ft), cy: crateY(ft) });
          buildSparks(t, f.samples > 1 ? 1 / 240 : 1 / 110);
          buildPuffs(t);
          buildMarks(t);
          world.lights = st.colI[1] > 0.02 ? [{ pos: [0, 2.2, 0], color: mul(st.colI, 0.6), radius: 0.8 }] : [];
          world.lights.push({ pos: [6.5, 6.6, DOOR.z - 2.5], color: [9 * st.lamp, 6 * st.lamp, 3 * st.lamp], radius: 0.4 });
          bakeYard(f);

          world.render(f, {
            environment: () => {
              mirrorPass(f, st, frameU);
              world.drawSky(f);
            },
          });

          drawPieces(f, t);

          vol.medium.uGlow = v3.add([0.004, 0.02, 0.03], mul([0.02, 0.16, 0.22], Math.exp(-Math.max(t - T.land, 0) * 1.3) * S(T.lock, T.land, t)));
          vol.params.sunColor = v3.add([0.52, 0.46, 0.43], mul(st.colI, 0.02));
          vol.params.skyColor = [0.08 + 0.04 * st.lamp, 0.125 + 0.04 * st.lamp, 0.22 + 0.05 * st.lamp];
          if (t > T.lock - 0.6 && t < 11.46) f.volume(vol);

          G.pass(hazeProg, rt.haze, {
            ...f.camera.uniforms(rt.hw, rt.hh), uSceneDepth: f.depth, uT: t, uFrame: f.noiseFrame, uNoise: ctx.noise.noise,
            uLampP: lampP, uLampC: lampC, uLampD: lampD, uPtP: ptP, uPtC: ptC, uColI: st.colI,
            uTpSun: SUN, uSunCol: world.look.sun,
            uShaftK: 0.0028, ...world.shadow.uniforms(), uFxStrata: FX.strata,
            uScan: [scanX(t), scanAmt(t)], uLens: st.body * (t < T.recall ? 1 - S(T.lock - 0.16, T.lock + 0.04, t) : 1), uAfter: S(T.lock - 0.02, T.lock + 0.1, t) * (1 - S(T.lock + 0.2, T.lock + 0.85, t)), uAge: Math.max(t - T.lock, 0), uStrand: STRANDS, ...strandState(t, st), uColOn: st.body, uSqueeze: st.squeeze, uColTop: HEAD_Y, uColBot: colBot(t), uFlow: t < T.dis0 - 0.6 ? t : 2 * T.recall - t, uTwist: t < T.recall ? 1 : -1,
            uPool: t > T.ignite + 0.07 ? Math.exp(-(t - T.ignite - 0.07) * 5) : 0, uSegA: segA, uSegB: segB, uSegC: segC, uSegN: st.nSeg, uSegGlow: st.nGlow,
            uCargo: [0, st.cy - 0.02, 0, st.cargo], uPuff: puffP, uPuffC: puffC, uPuffN: puffN,
          });
          f.overlay(upProg, { uSrc: rt.haze.tex, uLowRes: [rt.hw, rt.hh], uTent: f.samples > 1 ? 0 : 1 }, 'premult');

          drawHolo(f, t);
          drawMatter(f, st, f);
          ribbons.draw(f, { soft: 0.06, haloGain: 0.085 });
          sparkSeg.draw(f, { soft: 0.02, haloGain: 0.045, minPx: 0.7 });
          motes.opts.shutter = f.samples > 1 ? 1 / 120 : 1 / 110;
          motes.draw(f, { uColI: st.colI, uTpSun: SUN, uN0: n0, uN1: n1 });
          lines.draw(f, { soft: 0.03, haloGain: 0.07 });
          arcs.draw(f, { soft: 0.04, haloGain: 0.075 });

          const heat = 0.3 * st.ch + 0.75 * st.col;
          const fog = S(T.lock, T.land, t) * (1 - S(T.recall, T.recall + 1.0, t)) * 0.5;
          if (heat + fog > 0.001) {
            arcA.fill(0); arcB.fill(0);
            arcList(t).slice(0, 3).forEach((A, i) => { arcA.set([...A.a, 0.8 * (1 - A.age)], i * 4); arcB.set([...A.b, 0], i * 4); });
            f.distortion(heatProg, { uHeat: heat, uT: t, uFog: fog, uFront: CRATE_REST + HOVER - 0.62 + 1.25 * st.frac, uCrate: [0, st.cy - 0.4, 0], uArcA: arcA, uArcB: arcB, uCargo: [0, st.cy - 0.02, 0, st.cargo] });
          }
        },
        motion(t) {
          return (t > 2.4 && t < 6.0) || (t > 8.5 && t < 10.3) ? { samples: 32 } : null;
        },
        look() {
          return {
            exposure: 1.3,
            tonemap: 'film',
            saturation: 1.0,
            contrast: 1.0,
            lift: [0.02, 0.023, 0.029],
            vignette: 0.3,
            aberration: 0.00022,
            bloom: 0.046,
            bloomRadius: 0.7,
            bloomThreshold: 1.0,
            streak: 0.012,
            streakThreshold: 5.0,
            streakTint: [0.3, 0.65, 1.0],
          };
        },
        stats() {
          return { cells: vox.surf.length, grains: matter.count, tris: Math.round((staticMesh.count + shell.count + shards.count) / 3) };
        },
      };
    },
  });
})();
